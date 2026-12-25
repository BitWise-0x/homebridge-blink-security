import { spawn, type ChildProcess } from 'child_process';
import { writeFile, unlink } from 'fs/promises';
import { networkInterfaces, tmpdir } from 'os';
import { join } from 'path';
import type {
  CameraController,
  CameraStreamingDelegate,
  HAP,
  Logger,
  PrepareStreamCallback,
  PrepareStreamRequest,
  PrepareStreamResponse,
  SnapshotRequest,
  SnapshotRequestCallback,
  StreamingRequest,
  StreamRequestCallback,
  AudioInfo,
  VideoInfo,
} from 'homebridge';

import { getDefaultIpAddress, reservePorts } from '@homebridge/camera-utils';

import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const pathToFfmpeg: string = require('ffmpeg-for-homebridge');

// Shared by every path that re-encodes live video for HomeKit.
const H264_LIVE_ENCODER = [
  '-c:v',
  'libx264',
  '-preset',
  'ultrafast',
  '-tune',
  'zerolatency',
  '-pix_fmt',
  'yuv420p',
  '-profile:v',
  'baseline',
];

import type { BlinkCamera } from '../devices/camera.js';
import { LIVE_VIEW_PENDING } from '../devices/index.js';
import { ImmiTunnel, RtspToH264Proxy } from '../lib/proxy.js';
import {
  maskStreamSecrets,
  rtpLocalAddress,
  rtpOutputUrl,
  selectStreamAddress,
} from '../lib/streamAddress.js';
import { logSafe, sleep, streamHost } from '../lib/utils.js';
import { describeError } from '../lib/client.js';
import type { SignallingEndpoint, WebRtcStream } from '../lib/webrtc.js';

interface SessionInfo {
  address: string;
  /** Set only when ffmpeg must bind RTP to a non-default-route address. */
  localAddress?: string;
  videoPort: number;
  videoCryptoSuite: number;
  videoSRTP: Buffer;
  videoSSRC: number;
  audioPort: number;
  audioCryptoSuite: number;
  audioSRTP: Buffer;
  audioSSRC: number;
}

interface ProxySession {
  path?: string;
  protocol?: string;
  host?: string;
  listenPort?: number;
  proxyServer?: ImmiTunnel | RtspToH264Proxy | WebRtcStream;
  isImmi?: boolean;
  isRtsp?: boolean;
  isWebRtc?: boolean;
}

/** What Blink answered a live view request with. */
type LiveViewSource = string | SignallingEndpoint;

/** The session a live view is opened for, and whether it still wants one. */
interface Opening {
  sessionID: string;
  wanted: () => boolean;
}

function sourceHost(source: LiveViewSource): string {
  return streamHost(typeof source === 'string' ? source : source.url);
}

/**
 * PlatformAccessory objects that already carry a camera controller.
 *
 * Deliberately process-local and NOT stored on `accessory.context`: context is
 * serialized to Homebridge's accessory cache and restored on boot, so a
 * persisted flag would make every camera skip controller setup after the first
 * restart, leaving it with no live view or snapshots.
 */
export const CONFIGURED_ACCESSORIES = new WeakSet<object>();

const WEBRTC_BUSY = /\(code 41\b/;
const WEBRTC_UNANSWERED = /^(WebRTC answer|Opening handshake has) timed out/;
const RMS_RELAY = /^immis:\/\/[^/]+\.rms\.blink\.amazon\.dev[:/]/;

export class BlinkCameraDelegate implements CameraStreamingDelegate {
  private readonly blinkCamera: BlinkCamera;
  private readonly log: Logger;
  private readonly hap: HAP;
  private readonly liveViewEnabled: boolean;
  private readonly audioEnabled: boolean;
  private readonly audioFilter: string;
  private readonly liveViewTranscode: boolean;
  private readonly streamAddress: string;
  private readonly hideRoutineLogs: boolean;
  controller?: CameraController;
  private pendingSessions = new Map<string, SessionInfo>();
  private proxySessions = new Map<string, ProxySession>();
  private sessionOpens = new Map<string, Promise<void>>();
  // WebRTC streams still starting, which can take Blink half a minute.
  private openingStreams = new Map<string, WebRtcStream>();
  // Sessions that asked Blink for a live view, reported to it until they stop.
  private liveViewSessions = new Set<string>();
  private rmsRelayWarned = false;
  // After an RMS relay answer, a new live view request only wakes the camera
  // and collides (409) with Blink's still-open session, so snapshots are
  // served without asking until that session ends.
  private rmsHoldUntil = 0;
  private webRtcFailures = 0;
  // Views that kept the camera, for when the last of them ended.
  private webRtcViews = new Set<WebRtcStream>();
  private ongoingSessions = new Map<string, ChildProcess>();
  private streamTimeouts = new Map<string, ReturnType<typeof setTimeout>>();
  private streamStartTimes = new Map<string, number>();
  private streamRetries = new Map<string, number>();
  private retryingSessions = new Set<string>();
  private sessionInfoCache = new Map<string, SessionInfo>();
  private outputErrorSessions = new Set<string>();
  private audioDisabledSessions = new Set<string>();
  private noAudioStreamSessions = new Set<string>();
  private noVideoStreamSessions = new Set<string>();
  // Camera-level, not per session: an MPEG-TS that carries no audio PID fails
  // the same way on every live view, so once seen we stop mapping audio for
  // this camera and spare each later session a failed spawn plus a second
  // Blink liveview command. Held for a window rather than for good, so a
  // camera that gains audio (Audio Streaming re-enabled in the Blink app) is
  // re-probed without a Homebridge restart.
  private noAudioUntil = 0;
  private static readonly NO_AUDIO_HOLD_MS = 10 * 60 * 1000;
  // Blink's liveview session length when its answer omits `duration`.
  private static readonly DEFAULT_LIVEVIEW_SECONDS = 300;
  private static readonly MAX_WEBRTC_FAILURES = 3;
  // After a WebRTC view a camera can refuse or ignore the next one for up to
  // 27 s, measured on an XT.
  private static readonly WEBRTC_RELEASE_MS = 30_000;
  private static readonly WEBRTC_RETRY_MS = 1_500;
  private lastForcedRefresh = 0;
  // Set by shutdown(). Async stream paths check it after every suspension
  // point so a retry parked in a sleep cannot resurrect ffmpeg children or
  // proxy servers on an accessory that has already been torn down.
  private destroyed = false;

  // 0 is ffmpeg ending cleanly because the IMMI stream on its stdin ended.
  private static readonly RETRYABLE_FFMPEG_CODES = new Set([0, 251, 187]);
  private static readonly MAX_STREAM_RETRIES = 2;
  private static readonly RETRY_DELAY_MS = 2000;

  constructor(
    blinkCamera: BlinkCamera,
    log: Logger,
    hap: HAP,
    liveViewEnabled = true,
    audioEnabled = false,
    hideRoutineLogs = false,
    audioFilter = '',
    streamAddress = '',
    liveViewTranscode = false
  ) {
    this.blinkCamera = blinkCamera;
    this.log = log;
    this.hap = hap;
    this.liveViewEnabled = liveViewEnabled;
    this.audioEnabled = audioEnabled;
    this.hideRoutineLogs = hideRoutineLogs;
    this.audioFilter = audioFilter;
    this.streamAddress = streamAddress;
    this.liveViewTranscode = liveViewTranscode;
  }

  async handleSnapshotRequest(
    request: SnapshotRequest,
    callback: SnapshotRequestCallback
  ): Promise<void> {
    this.log.debug(
      `${this.blinkCamera.name} - handleSnapshotRequest(${request.width}x${request.height})`
    );

    try {
      const bytes = await this.blinkCamera.getThumbnail();
      const size = bytes ? bytes.length : 0;
      if (size === 0) {
        const url = this.blinkCamera.thumbnail;
        this.log.warn(
          `${this.blinkCamera.name} - Snapshot: 0 bytes (${request.width}x${request.height}), ${url ? `URL: ${url}` : 'no thumbnail URL'}`
        );
      } else {
        this.log.debug(
          `${this.blinkCamera.name} - Snapshot served (cached): ${size} bytes (${request.width}x${request.height})`
        );
      }
      callback(undefined, bytes ?? Buffer.alloc(0));

      // Refresh thumbnail in background for next request
      // Force when empty, but rate-limit to once per 5 minutes to avoid 409 conflicts
      const shouldForce =
        size === 0 && Date.now() - this.lastForcedRefresh > 300_000;
      if (shouldForce) {
        this.lastForcedRefresh = Date.now();
      }
      this.blinkCamera
        .refreshThumbnail(shouldForce)
        .catch(e =>
          this.log.error(`${this.blinkCamera.name} - Refresh error:`, e)
        );
    } catch (err) {
      this.log.error(`${this.blinkCamera.name} - Snapshot error:`, err);
      // Return empty buffer instead of error — returning an error causes HomeKit to mark the accessory as unresponsive
      callback(undefined, Buffer.alloc(0));
    }
  }

  async prepareStream(
    request: PrepareStreamRequest,
    callback: PrepareStreamCallback
  ): Promise<void> {
    this.log.debug(`${this.blinkCamera.name} - prepareStream()`);

    const videoSSRC = this.hap.CameraController.generateSynchronisationSource();
    const audioSSRC = this.hap.CameraController.generateSynchronisationSource();
    const ipv6 = request.addressVersion === 'ipv6';
    const defaultAddress = await getDefaultIpAddress(ipv6);
    const selected = ipv6
      ? undefined
      : selectStreamAddress(
          request.targetAddress,
          networkInterfaces(),
          this.streamAddress,
          defaultAddress
        );
    const sourceAddress = selected?.address ?? defaultAddress;
    const localAddress = ipv6
      ? undefined
      : rtpLocalAddress(sourceAddress, defaultAddress);
    if (localAddress && !this.hideRoutineLogs) {
      this.log.info(
        `${this.blinkCamera.name} - LiveView source ${localAddress} (${selected?.reason}); default route is ${defaultAddress}`
      );
    }
    const sessionInfo: SessionInfo = {
      address: request.targetAddress,
      localAddress,
      videoPort: request.video.port,
      videoCryptoSuite: request.video.srtpCryptoSuite,
      videoSRTP: Buffer.concat([
        request.video.srtp_key,
        request.video.srtp_salt,
      ]),
      videoSSRC,
      audioPort: request.audio.port,
      audioCryptoSuite: request.audio.srtpCryptoSuite,
      audioSRTP: Buffer.concat([
        request.audio.srtp_key,
        request.audio.srtp_salt,
      ]),
      audioSSRC,
    };

    const audioResponse = request.audio
      ? {
          port: request.audio.port,
          ssrc: audioSSRC,
          srtp_key: request.audio.srtp_key,
          srtp_salt: request.audio.srtp_salt,
        }
      : undefined;

    const response: PrepareStreamResponse = {
      addressOverride: sourceAddress,
      video: {
        port: request.video.port,
        ssrc: videoSSRC,
        srtp_key: request.video.srtp_key,
        srtp_salt: request.video.srtp_salt,
      },
      audio: audioResponse,
    };

    this.pendingSessions.set(request.sessionID, sessionInfo);
    const placeholder: ProxySession = { path: undefined };
    this.proxySessions.set(request.sessionID, placeholder);

    // Blink can take longer to hand out a liveview than HAP waits for this
    // write (9 s), so the source opens in the background and startStream
    // waits for it.
    this.sessionOpens.set(
      request.sessionID,
      this.openSessionSource(request.sessionID, placeholder)
    );
    callback(undefined, response);
  }

  private async openSessionSource(
    sessionID: string,
    placeholder: ProxySession
  ): Promise<void> {
    let source: LiveViewSource | undefined;
    const rmsHold =
      !this.blinkCamera.prefersWebRtc && Date.now() < this.rmsHoldUntil;
    if (this.liveViewEnabled && !rmsHold) {
      this.liveViewSessions.add(sessionID);
      this.blinkCamera.blink.liveViewStarted(
        this.liveViewKey(sessionID),
        LIVE_VIEW_PENDING
      );
      source = await this.requestLiveView('LiveView request failed');
    }

    if (source) {
      this.log.debug(
        `${this.blinkCamera.name} - LiveView: ${sourceHost(source)}`
      );
    } else if (rmsHold) {
      this.log.debug(
        `${this.blinkCamera.name} - LiveView: RMS relay hold, serving the snapshot`
      );
    } else {
      this.log.warn(`${this.blinkCamera.name} - LiveView: unavailable`);
    }

    const wanted = () => this.ownsSession(sessionID, placeholder);
    const proxy = source
      ? await this.openLiveViewProxy(source, { sessionID, wanted })
      : undefined;
    // HomeKit may have stopped the session, or the accessory been torn down,
    // while the stream was requested; nothing would ever stop a proxy stored
    // now.
    if (!wanted()) {
      await proxy?.proxyServer?.stop().catch(() => undefined);
      return;
    }
    if (proxy) {
      this.proxySessions.set(sessionID, proxy);
    } else {
      // No live view — save thumbnail to temp file as static fallback
      try {
        const thumbnail = await this.blinkCamera.getThumbnail();
        if (
          thumbnail &&
          thumbnail.length > 0 &&
          this.ownsSession(sessionID, placeholder)
        ) {
          const tmpPath = join(tmpdir(), `blink-snapshot-${sessionID}.jpg`);
          await writeFile(tmpPath, thumbnail);
          if (this.ownsSession(sessionID, placeholder)) {
            this.proxySessions.set(sessionID, { path: tmpPath });
          } else {
            unlink(tmpPath).catch(() => {});
          }
        }
      } catch (err) {
        this.log.warn(
          `${this.blinkCamera.name} - Thumbnail fallback failed: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  }

  private async requestLiveView(
    failure: string
  ): Promise<LiveViewSource | undefined> {
    const noSignIn = (cause: unknown) => {
      this.log.warn(
        `${this.blinkCamera.name} - LiveView: no WebRTC sign-in: ${describeError(cause)}`
      );
      return undefined;
    };
    if (this.blinkCamera.prefersWebRtc) {
      const endpoint = await this.blinkCamera
        .signallingEndpoint()
        .catch(noSignIn);
      // A liveview request now would only collide with the open relay session.
      if (endpoint || Date.now() < this.rmsHoldUntil) {
        return endpoint;
      }
    }
    try {
      return await this.blinkCamera.getLiveViewURL(30);
    } catch (err) {
      const endpoint = await this.blinkCamera
        .webRtcEndpoint(err)
        .catch(noSignIn);
      if (!endpoint) {
        this.log.warn(
          `${this.blinkCamera.name} - ${failure}: ${describeError(err)}`
        );
      }
      return endpoint;
    }
  }

  private ownsSession(sessionID: string, placeholder: ProxySession): boolean {
    return !this.destroyed && this.proxySessions.get(sessionID) === placeholder;
  }

  async handleStreamRequest(
    request: StreamingRequest,
    callback: StreamRequestCallback
  ): Promise<void> {
    this.log.debug(`${this.blinkCamera.name} - handleStreamRequest()`);

    if (request.type === this.hap.StreamRequestTypes.START) {
      // startStream may still be waiting on Blink for the liveview; HAP
      // times this write out at 9 s.
      callback();
      if (this.liveViewSessions.has(request.sessionID)) {
        this.blinkCamera.blink.liveViewStarted(
          this.liveViewKey(request.sessionID)
        );
      }
      await this.startStream(request.sessionID, request.video, request.audio);
      return;
    } else if (request.type === this.hap.StreamRequestTypes.RECONFIGURE) {
      const v = request.video;
      if (!this.hideRoutineLogs) {
        this.log.info(
          `${this.blinkCamera.name} - LiveView RECONFIGURE` +
            ` (${v.width}x${v.height}, ${v.fps} fps, ${v.max_bit_rate} kbps)`
        );
      }
      // Acknowledge reconfigure — we can't change the Blink stream parameters
      // mid-stream, but acknowledging prevents HomeKit from killing the stream.
    } else if (request.type === this.hap.StreamRequestTypes.STOP) {
      await this.stopStream(request.sessionID);
    }
    callback();
  }

  private async startStream(
    sessionID: string,
    video: VideoInfo,
    audio: AudioInfo
  ): Promise<void> {
    const opening = this.sessionOpens.get(sessionID);
    if (opening) {
      this.sessionOpens.delete(sessionID);
      await opening;
      // Stopped by HomeKit or torn down while the liveview opened.
      if (this.destroyed || !this.proxySessions.has(sessionID)) {
        this.pendingSessions.delete(sessionID);
        return;
      }
    }

    const sessionInfo = this.pendingSessions.get(sessionID);
    if (!sessionInfo) {
      return;
    }

    const rtspProxy = this.proxySessions.get(sessionID);

    // No valid video source — can't start stream
    if (!rtspProxy?.proxyServer && !rtspProxy?.path) {
      this.log.warn(
        `${this.blinkCamera.name} - No video source available, cannot start stream`
      );
      this.pendingSessions.delete(sessionID);
      this.forceStop(sessionID);
      return;
    }

    const payloadType = video.pt;
    const maxBitrate = video.max_bit_rate;
    const address = sessionInfo.address;
    const videoPort = sessionInfo.videoPort;
    const videoSRTP = sessionInfo.videoSRTP.toString('base64');

    const phase = this.audioDisabledSessions.has(sessionID)
      ? 'RESTART (video-only)'
      : 'START';
    if (!this.hideRoutineLogs) {
      this.log.info(
        `${this.blinkCamera.name} - LiveView ${phase} (${video.width}x${video.height}, ${video.fps} fps, ${maxBitrate} kbps)`
      );
    }

    const ffmpegArgs: string[] = [];

    const webRtc = rtspProxy?.isWebRtc
      ? (rtspProxy.proxyServer as WebRtcStream)
      : undefined;

    // IMMI and RTSP XT streams both carry audio inside the MPEG-TS; the static
    // fallback has none. Audio output is opt-in via config because some camera
    // privacy settings send malformed audio metadata (0 channels) that stalls
    // the ffmpeg pipeline, and some XT units have no microphone at all. A
    // session that hit 0-channel audio is marked audio-disabled for its own
    // duration; a camera whose TS has no audio stream is marked for good.
    const hasAudio =
      this.audioEnabled &&
      !this.audioDisabledSessions.has(sessionID) &&
      Date.now() >= this.noAudioUntil &&
      !!rtspProxy?.proxyServer &&
      (!webRtc || webRtc.hasAudio);

    if ((rtspProxy?.isImmi && rtspProxy.proxyServer) || webRtc) {
      // IMMI protocol — MPEG-TS input from local tunnel; WebRTC — RTP on
      // local ports, described by the SDP on stdin
      ffmpegArgs.push(
        '-hide_banner',
        '-loglevel',
        'warning',
        // A 2K view joined between keyframes outruns the smaller limits, and
        // ffmpeg exits without a picture size.
        ...(webRtc
          ? [
              '-analyzeduration',
              '5000000',
              '-probesize',
              '5000000',
              '-fpsprobesize',
              '0',
            ]
          : ['-analyzeduration', '2000000', '-probesize', '262144']),
        '-fflags',
        '+genpts+discardcorrupt',
        '-err_detect',
        'ignore_err',
        '-flags',
        'low_delay',
        ...(webRtc
          ? [
              '-protocol_whitelist',
              'pipe,udp,rtp',
              '-f',
              'sdp',
              '-localaddr',
              '127.0.0.1',
              // ffmpeg's own Opus decoder crackles on 60 ms packets.
              ...(hasAudio ? ['-c:a', 'libopus'] : []),
            ]
          : ['-f', 'mpegts']),
        '-i',
        'pipe:0',
        '-map',
        '0:v'
      );
      if (this.liveViewTranscode) {
        // Re-encode instead of passing the camera's H.264 through: Blink
        // cameras send sparse keyframes and their own bitrate, so after any
        // packet loss HomeKit stalls (spinner) until the next keyframe and
        // ignores the bitrate/resolution it negotiated. Re-encoding gives a
        // keyframe every 2s at the size and bitrate HomeKit asked for.
        // Bitrate caps rather than the CRF the RTSP path uses: honoring the
        // budget HomeKit negotiated is the point here, and the forced
        // keyframes keep the capped encoder from stalling on a scene change.
        ffmpegArgs.push(
          ...H264_LIVE_ENCODER,
          '-vf',
          `scale=${video.width}:${video.height}:force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2`,
          // Keep the camera's own frame rate (Blink sends fewer than the 30
          // fps HomeKit asks for); duplicating frames would only split the
          // small bitrate budget across copies. Keyframes are time-based so
          // they stay 2s apart whatever the source rate.
          '-fps_mode',
          'passthrough',
          '-force_key_frames',
          'expr:gte(t,n_forced*2)',
          '-sc_threshold',
          '0',
          '-b:v',
          `${maxBitrate}k`,
          '-maxrate',
          `${maxBitrate}k`,
          '-bufsize',
          `${2 * maxBitrate}k`
        );
      } else {
        ffmpegArgs.push('-vcodec', 'copy');
        if (webRtc) {
          // HomeKit needs the parameter sets with every keyframe; a camera
          // may send them only once.
          ffmpegArgs.push('-bsf:v', 'dump_extra=freq=keyframe');
        }
      }
      ffmpegArgs.push('-sn', '-dn');
    } else if (rtspProxy?.isRtsp && rtspProxy.proxyServer) {
      // RTSPS via RTSP-to-MPEGTS proxy — the proxy handles RTSP negotiation,
      // strips interleaved framing and RTP headers, serves raw MPEG-TS over TCP.
      // Re-encode with libx264 to smooth bursty frame delivery from Blink XT
      // and produce immediate keyframes (source has a 3-5s keyframe interval).
      // Use CRF for consistent quality instead of bitrate caps that starve the encoder.
      ffmpegArgs.push(
        '-hide_banner',
        '-loglevel',
        'warning',
        '-analyzeduration',
        '0',
        '-probesize',
        '131072',
        '-fflags',
        '+nobuffer+discardcorrupt',
        '-flags',
        'low_delay',
        '-f',
        'mpegts',
        '-i',
        `tcp://localhost:${rtspProxy.listenPort}`,
        '-fps_mode',
        'passthrough',
        '-map',
        '0:v',
        ...H264_LIVE_ENCODER,
        '-crf',
        '23',
        '-g',
        '30',
        '-sn',
        '-dn'
      );
    } else {
      ffmpegArgs.push(
        '-hide_banner',
        '-loglevel',
        'warning',
        '-loop',
        '1',
        '-framerate',
        '1',
        '-re',
        '-f',
        'image2',
        '-i',
        rtspProxy?.path ?? '',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-pix_fmt',
        'yuv420p',
        '-profile:v',
        'baseline',
        '-s',
        `${video.width}x${video.height}`,
        '-g',
        '300',
        '-r',
        '10',
        '-an',
        '-sn',
        '-dn',
        '-b:v',
        `${maxBitrate}k`,
        '-bufsize',
        `${2 * maxBitrate}k`,
        '-maxrate',
        `${maxBitrate}k`
      );
    }

    ffmpegArgs.push('-payload_type', String(payloadType), '-f', 'rtp');

    let targetProtocol = 'rtp';
    if (
      sessionInfo.videoCryptoSuite ===
      this.hap.SRTPCryptoSuites.AES_CM_128_HMAC_SHA1_80
    ) {
      ffmpegArgs.push(
        '-ssrc',
        String(sessionInfo.videoSSRC),
        '-srtp_out_suite',
        'AES_CM_128_HMAC_SHA1_80',
        '-srtp_out_params',
        videoSRTP
      );
      targetProtocol = 'srtp';
    }

    ffmpegArgs.push(
      rtpOutputUrl(
        targetProtocol,
        address,
        videoPort,
        video.mtu,
        sessionInfo.localAddress
      )
    );

    // Audio output — transcode AAC from camera to OPUS for HomeKit
    if (hasAudio) {
      const audioSRTP = sessionInfo.audioSRTP.toString('base64');
      const audioPort = sessionInfo.audioPort;

      // -vn guards the optional audio map: when 0:a:0? matches nothing (a TS
      // with no audio PID), ffmpeg would otherwise back-fill this output with
      // the video stream, try to re-encode it as audio, and kill the whole
      // process. With -vn the output has no stream and ffmpeg fails at init
      // with "does not contain any stream", which startStream detects.
      ffmpegArgs.push('-map', '0:a:0?', '-vn', '-sn', '-dn');

      // Optional user-supplied ffmpeg audio filtergraph (e.g. a volume
      // boost). Applied before the encoder so aac_eld output is unchanged.
      if (this.audioFilter) {
        ffmpegArgs.push('-af', this.audioFilter);
      }

      ffmpegArgs.push(
        '-codec:a',
        'libfdk_aac',
        '-profile:a',
        'aac_eld',
        '-flags',
        '+global_header',
        '-ar',
        `${audio.sample_rate}k`,
        '-b:a',
        `${audio.max_bit_rate}k`,
        '-ac',
        String(audio.channel),
        '-payload_type',
        String(audio.pt),
        '-f',
        'rtp'
      );

      let audioProtocol = 'rtp';
      if (
        sessionInfo.audioCryptoSuite ===
        this.hap.SRTPCryptoSuites.AES_CM_128_HMAC_SHA1_80
      ) {
        ffmpegArgs.push(
          '-ssrc',
          String(sessionInfo.audioSSRC),
          '-srtp_out_suite',
          'AES_CM_128_HMAC_SHA1_80',
          '-srtp_out_params',
          audioSRTP
        );
        audioProtocol = 'srtp';
      }

      ffmpegArgs.push(
        rtpOutputUrl(
          audioProtocol,
          address,
          audioPort,
          188,
          sessionInfo.localAddress
        )
      );
    }

    this.log.debug(
      `${this.blinkCamera.name} - ffmpeg ${maskStreamSecrets(ffmpegArgs.join(' '))}`
    );

    const ffmpegVideo = spawn(pathToFfmpeg || 'ffmpeg', ffmpegArgs, {
      env: process.env,
    });

    // For IMMI streams: pipe the stripped MPEG-TS to FFmpeg's stdin.
    // This avoids the TCP seekability issue where FFmpeg's MPEG-TS demuxer
    // treats TCP as non-seekable and skips audio PMT scanning.
    if (rtspProxy?.isImmi && rtspProxy.proxyServer) {
      const tunnel = rtspProxy.proxyServer as ImmiTunnel;
      if (!tunnel.isAlive) {
        ffmpegVideo.kill('SIGKILL');
        // Blink drops a stream opened while it is still closing the camera's
        // previous session; a new request gets a working one.
        this.sessionInfoCache.set(sessionID, sessionInfo);
        this.retryOrStop(
          sessionID,
          video,
          audio,
          'IMMI tunnel closed before stream start'
        );
        return;
      }
      tunnel.dataStream?.pipe(ffmpegVideo.stdin!);
      ffmpegVideo.stdin?.on('error', () => {
        // EPIPE expected when FFmpeg exits before stream ends
      });
    }

    if (webRtc) {
      if (!webRtc.isAlive) {
        ffmpegVideo.kill('SIGKILL');
        this.sessionInfoCache.set(sessionID, sessionInfo);
        this.retryOrStop(
          sessionID,
          video,
          audio,
          'WebRTC session closed before stream start'
        );
        return;
      }
      webRtc.onEnded = (reason, timeUp) => {
        if (!this.sessionInfoCache.has(sessionID) || this.destroyed) {
          return;
        }
        if (timeUp) {
          this.log.info(
            `${this.blinkCamera.name} - LiveView reached Blink's time limit, stopping`
          );
          this.forceStop(sessionID);
          return;
        }
        this.retryOrStop(sessionID, video, audio, `LiveView lost: ${reason}`);
      };
      ffmpegVideo.stdin?.on('error', () => {
        // EPIPE expected when FFmpeg exits before it reads the SDP
      });
      ffmpegVideo.stdin?.end(webRtc.inputSdp);
      webRtc.forward();
    }

    this.ongoingSessions.set(sessionID, ffmpegVideo);
    this.streamStartTimes.set(sessionID, Date.now());
    this.sessionInfoCache.set(sessionID, sessionInfo);
    this.pendingSessions.delete(sessionID);

    // Auto-kill stream after 5 minutes to prevent orphaned processes
    const MAX_STREAM_MS = 5 * 60 * 1000;
    this.streamTimeouts.set(
      sessionID,
      setTimeout(() => {
        this.log.warn(
          `${this.blinkCamera.name} - Stream timeout (${MAX_STREAM_MS / 1000}s), stopping`
        );
        ffmpegVideo.kill('SIGKILL');
        this.forceStop(sessionID);
      }, MAX_STREAM_MS)
    );

    let zeroChannelAudioHandled = false;
    ffmpegVideo.stderr?.on('data', (data: Buffer) => {
      const msg = String(data).trim();
      this.log.debug(
        `${this.blinkCamera.name} - ffmpeg: ${maskStreamSecrets(msg)}`
      );
      // A TS with no audio PID leaves the -vn audio output with no stream, so
      // ffmpeg aborts at init with "does not contain any stream" (and an
      // accompanying "Error opening output"). This is not a bind failure: it
      // means this camera has no audio, so recover video-only and remember it.
      // Checked before the bind-failure branch so that line is not misread.
      if (hasAudio && msg.includes('does not contain any stream')) {
        this.noAudioStreamSessions.add(sessionID);
      } else if (msg.includes('matches no streams')) {
        // The input ended before ffmpeg found its video stream.
        this.noVideoStreamSessions.add(sessionID);
      } else if (
        msg.includes('bind failed') ||
        msg.includes('Error opening output')
      ) {
        this.outputErrorSessions.add(sessionID);
      }
      if (
        !zeroChannelAudioHandled &&
        hasAudio &&
        msg.includes('Audio:') &&
        msg.includes('0 channels')
      ) {
        zeroChannelAudioHandled = true;
        this.log.warn(
          `${this.blinkCamera.name} - Audio unavailable, restarting Live View without audio. Enable Audio Streaming in the Blink app (Device Settings → Privacy) to use audio.`
        );
        this.restartWithoutAudio(sessionID, video, audio).catch(err =>
          this.log.error(
            `${this.blinkCamera.name} - Audio-disable restart failed: ${err}`
          )
        );
      }
    });

    ffmpegVideo.on('error', error => {
      this.log.error(
        `${this.blinkCamera.name} - Failed to start ffmpeg: ${error.message}`
      );
    });

    // 'close' rather than 'exit': it fires after stderr has drained, so the
    // no-audio and output-error flags the stderr handler sets are in place
    // before this decides. 'exit' can fire before the final stderr chunk.
    ffmpegVideo.on('close', (code, signal) => {
      const timeout = this.streamTimeouts.get(sessionID);
      if (timeout) {
        clearTimeout(timeout);
        this.streamTimeouts.delete(sessionID);
      }
      this.log.debug(`${this.blinkCamera.name} - ffmpeg ${signal}`);
      const noVideo = this.noVideoStreamSessions.delete(sessionID);

      // No audio PID in the stream: ffmpeg aborted at init. Re-run the live
      // view video-only, via retryStream so a fresh Blink liveview URL and
      // proxy are opened (killing this ffmpeg has already closed the proxy's
      // upstream). Does not consume a retry slot, and the camera-level flag
      // keeps every later session from mapping audio and hitting this again.
      if (this.noAudioStreamSessions.has(sessionID)) {
        this.noAudioStreamSessions.delete(sessionID);
        this.outputErrorSessions.delete(sessionID);
        this.noAudioUntil = Date.now() + BlinkCameraDelegate.NO_AUDIO_HOLD_MS;
        this.log.warn(
          `${this.blinkCamera.name} - No audio stream, restarting Live View without audio.`
        );
        this.retryStream(sessionID, video, audio).catch(err =>
          this.log.error(
            `${this.blinkCamera.name} - No-audio restart failed: ${err}`
          )
        );
        return;
      }

      if (code !== null && code !== 255) {
        // HomeKit stopped the session: this ffmpeg ended with its proxy.
        if (!this.sessionInfoCache.has(sessionID)) {
          return;
        }
        // Its stderr already started one for this failure.
        if (this.retryingSessions.has(sessionID)) {
          return;
        }
        const retries = this.streamRetries.get(sessionID) ?? 0;
        const isOutputError = this.outputErrorSessions.has(sessionID);
        this.outputErrorSessions.delete(sessionID);
        const isRetryable =
          retries < BlinkCameraDelegate.MAX_STREAM_RETRIES &&
          (noVideo ||
            (BlinkCameraDelegate.RETRYABLE_FFMPEG_CODES.has(code) &&
              !isOutputError));

        if (isRetryable) {
          this.streamRetries.set(sessionID, retries + 1);
          this.log.warn(
            `${this.blinkCamera.name} - LiveView lost (code ${code}), retrying (${retries + 1}/${BlinkCameraDelegate.MAX_STREAM_RETRIES})...`
          );
          this.retryStream(sessionID, video, audio).catch(err =>
            this.log.error(`${this.blinkCamera.name} - Retry failed: ${err}`)
          );
        } else {
          this.streamRetries.delete(sessionID);
          this.log.error(
            `${this.blinkCamera.name} - LiveView ERROR: ${signal} with code: ${code}`
          );
          this.forceStop(sessionID);
        }
      } else if (
        webRtc &&
        this.ongoingSessions.get(sessionID) === ffmpegVideo
      ) {
        // Killed from outside: the delegate forgets an ffmpeg it stops. The
        // stream would keep the camera awake with nothing reading it.
        this.retryOrStop(sessionID, video, audio, 'LiveView lost: ffmpeg died');
      } else if (signal !== 'SIGKILL') {
        // SIGKILL is this delegate replacing or stopping the process; a
        // replacement keeps counting the session's retries.
        this.streamRetries.delete(sessionID);
      }
    });
  }

  /** Open a lost live view again, or end the session once retries run out. */
  private retryOrStop(
    sessionID: string,
    video: VideoInfo,
    audio: AudioInfo,
    message: string
  ): void {
    if (this.retryingSessions.has(sessionID)) {
      return;
    }
    const retries = this.streamRetries.get(sessionID) ?? 0;
    if (retries < BlinkCameraDelegate.MAX_STREAM_RETRIES) {
      this.streamRetries.set(sessionID, retries + 1);
      this.log.warn(
        `${this.blinkCamera.name} - ${message}, retrying (${retries + 1}/${BlinkCameraDelegate.MAX_STREAM_RETRIES})...`
      );
      this.retryStream(sessionID, video, audio).catch(err =>
        this.log.error(`${this.blinkCamera.name} - Retry failed: ${err}`)
      );
      return;
    }
    this.log.warn(`${this.blinkCamera.name} - ${message}, aborting`);
    this.forceStop(sessionID);
  }

  /**
   * Respawn ffmpeg without audio mapping while keeping the IMMI tunnel alive.
   * Used when the camera sends 0-channel audio metadata (audio disabled in
   * Blink privacy settings), which would otherwise stall the encoder and
   * block video delivery to HomeKit.
   *
   * Only the IMMI path can restart in place: it feeds ffmpeg from a live
   * stdin pipe that survives the ffmpeg swap. On the RTSP path, killing ffmpeg
   * closes the proxy's upstream TLS, and a WebRTC stream's ports belong to
   * the ffmpeg it started with, so recovery needs a fresh liveview and proxy,
   * which is what retryStream does.
   */
  private async restartWithoutAudio(
    sessionID: string,
    video: VideoInfo,
    audio: AudioInfo
  ): Promise<void> {
    this.audioDisabledSessions.add(sessionID);

    const current = this.proxySessions.get(sessionID);
    if (current?.isRtsp || current?.isWebRtc) {
      await this.retryStream(sessionID, video, audio);
      return;
    }

    // Unpipe the IMMI stripper from the old ffmpeg stdin so it's ready to
    // feed the replacement ffmpeg. Then kill the stalled ffmpeg — its exit
    // handler will run but with SIGKILL/null code it just clears the retry
    // counter and does nothing else.
    const proxy = this.proxySessions.get(sessionID);
    const tunnel =
      proxy?.isImmi && proxy.proxyServer
        ? (proxy.proxyServer as ImmiTunnel)
        : undefined;
    if (tunnel && !tunnel.isAlive) {
      // ffmpeg found no audio parameters because the relay closed the stream
      // early, not because the camera sends none.
      this.audioDisabledSessions.delete(sessionID);
    }
    const oldFfmpeg = this.ongoingSessions.get(sessionID);
    if (oldFfmpeg) {
      if (tunnel?.dataStream && oldFfmpeg.stdin) {
        tunnel.dataStream.unpipe(oldFfmpeg.stdin);
      }
      if (!oldFfmpeg.killed) {
        oldFfmpeg.kill('SIGKILL');
      }
    }
    this.ongoingSessions.delete(sessionID);

    // Clear the auto-kill timeout from the old session; startStream sets a new one.
    const timeout = this.streamTimeouts.get(sessionID);
    if (timeout) {
      clearTimeout(timeout);
      this.streamTimeouts.delete(sessionID);
    }

    // Restore sessionInfo so startStream can re-use it, then re-enter.
    // The proxySessions entry (tunnel) is preserved, so the new ffmpeg will
    // pipe from the same live IMMI stripper.
    const sessionInfo = this.sessionInfoCache.get(sessionID);
    if (!sessionInfo) {
      this.log.warn(
        `${this.blinkCamera.name} - Audio-disable restart: session info missing, giving up`
      );
      this.forceStop(sessionID);
      return;
    }
    this.pendingSessions.set(sessionID, sessionInfo);

    await this.startStream(sessionID, video, audio);
  }

  private liveViewKey(sessionID: string): string {
    return `${this.blinkCamera.cameraID}:${sessionID}`;
  }

  /** End a session from this side. HomeKit sends no stop for it. */
  private forceStop(sessionID: string): void {
    this.controller?.forceStopStreamingSession(sessionID);
    this.streamRetries.delete(sessionID);
    const session = this.proxySessions.get(sessionID);
    if (session?.isWebRtc) {
      // Its ffmpeg reads UDP, so it would outlive the stream.
      this.proxySessions.delete(sessionID);
      session.proxyServer
        ?.stop()
        .catch((err: unknown) =>
          this.log.debug(
            `${this.blinkCamera.name} - Error stopping WebRTC: ${err}`
          )
        );
      this.ongoingSessions.get(sessionID)?.kill('SIGKILL');
      this.ongoingSessions.delete(sessionID);
    }
    if (this.liveViewSessions.delete(sessionID)) {
      this.blinkCamera.blink.liveViewEnded(this.liveViewKey(sessionID));
    }
  }

  private async stopStream(sessionID: string): Promise<void> {
    this.sessionOpens.delete(sessionID);
    this.streamRetries.delete(sessionID);
    this.sessionInfoCache.delete(sessionID);
    this.outputErrorSessions.delete(sessionID);
    this.audioDisabledSessions.delete(sessionID);
    this.noAudioStreamSessions.delete(sessionID);
    this.noVideoStreamSessions.delete(sessionID);
    const startTime = this.streamStartTimes.get(sessionID);
    this.streamStartTimes.delete(sessionID);
    // HomeKit also stops sessions it prepared and never started.
    if (startTime && !this.hideRoutineLogs) {
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      this.log.info(
        `${this.blinkCamera.name} - LiveView STOP (streamed ${elapsed}s)`
      );
    }

    const timeout = this.streamTimeouts.get(sessionID);
    if (timeout) {
      clearTimeout(timeout);
      this.streamTimeouts.delete(sessionID);
    }

    // Check if this was a real live view before cleanup deletes the session
    const session = this.proxySessions.get(sessionID);
    const hadLiveView = session?.proxyServer !== undefined;
    // Blink refuses new thumbnails to the cameras that stream over WebRTC.
    const takesThumbnails =
      !session?.isWebRtc || this.blinkCamera.prefersWebRtc;

    // Clean up temp snapshot file if it exists
    const tmpPath = join(tmpdir(), `blink-snapshot-${sessionID}.jpg`);
    unlink(tmpPath).catch(() => {});

    // Released before the await: a liveview still opening checks this entry
    // to learn the session is gone and stops its own proxy.
    const rtspProxy = this.proxySessions.get(sessionID);
    this.proxySessions.delete(sessionID);
    void this.openingStreams.get(sessionID)?.stop();
    try {
      await rtspProxy?.proxyServer?.stop();
    } catch (e) {
      this.log.error(`${this.blinkCamera.name} - ERROR:`, e);
    }

    if (this.ongoingSessions.has(sessionID)) {
      try {
        const ffmpegProcess = this.ongoingSessions.get(sessionID);
        ffmpegProcess?.kill('SIGKILL');
      } catch (e) {
        this.log.error(
          `${this.blinkCamera.name} - Error terminating video process:`,
          e
        );
      }
      this.ongoingSessions.delete(sessionID);
    }

    // After a real live view the camera is owed a fresh thumbnail, so the
    // Home app shows a recent image instead of a stale one. Blink sends it
    // once no live view is running.
    // Skip for: image-fallback streams and if a forced refresh already
    // happened recently (avoid 409s).
    const shouldRefresh =
      hadLiveView &&
      takesThumbnails &&
      Date.now() - this.lastForcedRefresh > 300_000;

    if (shouldRefresh) {
      this.lastForcedRefresh = Date.now();
    }
    if (this.liveViewSessions.delete(sessionID)) {
      this.blinkCamera.blink.liveViewEnded(
        this.liveViewKey(sessionID),
        shouldRefresh ? this.blinkCamera : undefined
      );
    }
  }

  /**
   * Release everything this delegate owns. Called when the accessory is
   * removed from HomeKit: without it, ffmpeg children keep running and proxy
   * servers keep holding their ports with nothing left to own them.
   */
  async shutdown(): Promise<void> {
    this.destroyed = true;
    this.openingStreams.forEach(stream => void stream.stop());

    for (const [sessionID, timeout] of this.streamTimeouts) {
      clearTimeout(timeout);
      this.streamTimeouts.delete(sessionID);
    }

    for (const [sessionID, session] of this.proxySessions) {
      try {
        await session.proxyServer?.stop();
      } catch (e) {
        this.log.debug(
          `${this.blinkCamera.name} - Error stopping proxy on shutdown: ${e}`
        );
      }
      this.proxySessions.delete(sessionID);
    }

    for (const [sessionID, ffmpegProcess] of this.ongoingSessions) {
      try {
        ffmpegProcess?.kill('SIGKILL');
      } catch (e) {
        this.log.debug(
          `${this.blinkCamera.name} - Error killing stream on shutdown: ${e}`
        );
      }
      this.ongoingSessions.delete(sessionID);
    }

    this.pendingSessions.clear();
    this.sessionOpens.clear();
    for (const sessionID of this.liveViewSessions) {
      this.blinkCamera.blink.liveViewEnded(this.liveViewKey(sessionID));
    }
    this.liveViewSessions.clear();
    this.streamStartTimes.clear();
    this.streamRetries.clear();
    this.retryingSessions.clear();
    this.sessionInfoCache.clear();
    this.outputErrorSessions.clear();
    this.audioDisabledSessions.clear();
    this.noAudioStreamSessions.clear();
    this.noVideoStreamSessions.clear();
  }

  private async retryStream(
    sessionID: string,
    video: VideoInfo,
    audio: AudioInfo
  ): Promise<void> {
    // ffmpeg's stderr and its exit can each ask for a retry of one failure.
    if (this.retryingSessions.has(sessionID)) {
      return;
    }
    this.retryingSessions.add(sessionID);
    let reopened: boolean;
    try {
      reopened = await this.reopenLiveView(sessionID);
    } finally {
      this.retryingSessions.delete(sessionID);
    }
    if (reopened) {
      await this.startStream(sessionID, video, audio);
    }
  }

  /** Replace a session's proxy with one on a new liveview; false gives up. */
  private async reopenLiveView(sessionID: string): Promise<boolean> {
    // Clean up old proxy and ffmpeg process
    const oldProxy = this.proxySessions.get(sessionID);
    try {
      await oldProxy?.proxyServer?.stop();
    } catch {
      // ignore cleanup errors
    }
    const oldFfmpeg = this.ongoingSessions.get(sessionID);
    if (oldFfmpeg && !oldFfmpeg.killed) {
      oldFfmpeg.kill('SIGKILL');
    }
    this.ongoingSessions.delete(sessionID);

    await sleep(BlinkCameraDelegate.RETRY_DELAY_MS);
    if (this.destroyed) {
      return false;
    }
    // HomeKit stopped the session during the wait; a liveview requested now
    // would open a Blink session nobody watches.
    if (!this.sessionInfoCache.has(sessionID)) {
      this.streamRetries.delete(sessionID);
      return false;
    }

    const source = await this.requestLiveView('Retry: LiveView request failed');

    // The liveview request is another suspension point; the accessory may
    // have been torn down while it was in flight.
    if (this.destroyed) {
      return false;
    }

    // HomeKit may have stopped the session meanwhile; a proxy opened for it
    // would have no owner.
    const sessionInfo = this.sessionInfoCache.get(sessionID);
    if (!sessionInfo) {
      this.log.warn(
        `${this.blinkCamera.name} - Retry: session info missing, giving up`
      );
      this.streamRetries.delete(sessionID);
      this.forceStop(sessionID);
      return false;
    }

    if (source) {
      this.liveViewSessions.add(sessionID);
      this.blinkCamera.blink.liveViewStarted(this.liveViewKey(sessionID));
    }
    const wanted = () =>
      !this.destroyed && this.sessionInfoCache.has(sessionID);
    const proxy = source
      ? await this.openLiveViewProxy(source, { sessionID, wanted })
      : undefined;
    if (!proxy || !wanted()) {
      await proxy?.proxyServer?.stop().catch(() => undefined);
      if (!proxy && wanted()) {
        this.log.warn(
          `${this.blinkCamera.name} - Retry: no usable LiveView URL returned, giving up`
        );
      }
      this.streamRetries.delete(sessionID);
      this.forceStop(sessionID);
      return false;
    }
    this.proxySessions.set(sessionID, proxy);

    this.log.debug(
      `${this.blinkCamera.name} - LiveView: ${streamHost(`${proxy.protocol}://${proxy.host}`)}`
    );

    // Restore sessionInfo from cache so startStream can access it
    this.pendingSessions.set(sessionID, sessionInfo);
    return true;
  }

  /**
   * Open the local proxy for a live view: WebRTC, or a liveview URL for IMMI
   * (MPEG-TS over TLS) or RTSPS. Any other scheme gets no proxy, so the
   * caller serves the snapshot.
   */
  private async openLiveViewProxy(
    source: LiveViewSource,
    opening: Opening
  ): Promise<ProxySession | undefined> {
    try {
      return typeof source === 'string'
        ? await this.openProxyFor(source)
        : await this.openWebRtc(source, opening);
    } catch (err) {
      this.log.warn(
        `${this.blinkCamera.name} - LiveView: could not open ${sourceHost(source)}: ${describeError(err)}`
      );
      return undefined;
    }
  }

  /** Open a WebRTC view, waiting for the camera to be done with the last. */
  private async openWebRtc(
    endpoint: SignallingEndpoint,
    opening: Opening
  ): Promise<ProxySession | undefined> {
    let next: SignallingEndpoint | undefined = endpoint;
    let waiting = false;
    for (;;) {
      try {
        return await this.startWebRtc(next, opening);
      } catch (err) {
        const reason = describeError(err);
        const mayRelease =
          WEBRTC_BUSY.test(reason) || WEBRTC_UNANSWERED.test(reason);
        if (mayRelease && this.webRtcJustEnded()) {
          if (!waiting) {
            waiting = true;
            this.log.info(
              `${this.blinkCamera.name} - LiveView: camera still busy with the last view, trying again`
            );
          }
          await sleep(BlinkCameraDelegate.WEBRTC_RETRY_MS);
          if (!opening.wanted()) {
            return undefined;
          }
          // Without one, Blink's refusal is the error to report.
          next = await this.blinkCamera
            .signallingEndpoint()
            .catch(() => undefined);
          if (next) {
            continue;
          }
        }
        this.countWebRtcFailure(err);
        throw err;
      }
    }
  }

  private forgetReleasedViews(): void {
    const since = Date.now() - BlinkCameraDelegate.WEBRTC_RELEASE_MS;
    for (const view of this.webRtcViews) {
      if (view.endedAt !== undefined && view.endedAt <= since) {
        this.webRtcViews.delete(view);
      }
    }
  }

  private webRtcJustEnded(): boolean {
    this.forgetReleasedViews();
    return [...this.webRtcViews].some(view => view.endedAt !== undefined);
  }

  private async startWebRtc(
    endpoint: SignallingEndpoint,
    { sessionID, wanted }: Opening
  ): Promise<ProxySession | undefined> {
    // Loaded on demand: few cameras stream over WebRTC and the library is
    // large enough to slow every start.
    const { WebRtcStream } = await import('../lib/webrtc.js');
    if (!wanted()) {
      return undefined;
    }
    this.forgetReleasedViews();
    const proxyServer = new WebRtcStream(endpoint, {
      audio: this.audioEnabled,
      name: this.blinkCamera.name,
      log: this.log,
    });
    this.openingStreams.set(sessionID, proxyServer);
    try {
      await proxyServer.start();
      this.webRtcViews.add(proxyServer);
    } catch (err) {
      if (!wanted()) {
        this.webRtcViews.add(proxyServer);
        return undefined;
      }
      throw err;
    } finally {
      this.openingStreams.delete(sessionID);
    }
    this.webRtcFailures = 0;
    const { protocol, host } = new URL(endpoint.url);
    return {
      protocol: protocol.replace(':', ''),
      host,
      proxyServer,
      isWebRtc: true,
    };
  }

  /** Ask Blink for a stream address again once WebRTC keeps failing. */
  private countWebRtcFailure(err: unknown): void {
    // Blink refuses WebRTC while an unused relay session is open or someone
    // watches in the Blink app.
    if (
      Date.now() < this.rmsHoldUntil ||
      WEBRTC_BUSY.test(describeError(err))
    ) {
      return;
    }
    if (++this.webRtcFailures >= BlinkCameraDelegate.MAX_WEBRTC_FAILURES) {
      this.webRtcFailures = 0;
      this.blinkCamera.prefersWebRtc = false;
    }
  }

  private async openProxyFor(
    liveViewURL: string
  ): Promise<ProxySession | undefined> {
    // Read before any await: a later liveview answer replaces it.
    const token = this.blinkCamera.liveViewToken ?? '';
    const urlRegex = /([a-z]+):\/\/([^:/]+)(?::([0-9]+))?(\/.*)/;
    const match = urlRegex.exec(liveViewURL);
    const tlsPort = match?.[3] ? Number(match[3]) : 443;
    if (RMS_RELAY.test(liveViewURL)) {
      // Blink's RMS relays close the IMMI session right after the handshake.
      const sessionSeconds =
        this.blinkCamera.liveViewDuration ??
        BlinkCameraDelegate.DEFAULT_LIVEVIEW_SECONDS;
      this.rmsHoldUntil = Date.now() + sessionSeconds * 1000;
      this.blinkCamera.prefersWebRtc = true;
      if (this.blinkCamera.prefersWebRtc) {
        this.log.info(
          `${this.blinkCamera.name} - LiveView: switching to WebRTC. Live views show a snapshot until Blink's ${sessionSeconds}s relay session ends`
        );
        return undefined;
      }
      const message = `${this.blinkCamera.name} - LiveView: Blink sent an RMS relay stream (not supported yet), serving snapshots until its ${sessionSeconds}s session ends`;
      if (this.rmsRelayWarned) {
        this.log.debug(message);
      } else {
        this.rmsRelayWarned = true;
        this.log.warn(message);
      }
      return undefined;
    }
    if (match && liveViewURL.startsWith('immis')) {
      const [, protocol, host, , path] = match;
      // URL format: immis://HOST:443/CONNECTION_ID__IMDS_SERIAL?client_id=CAMERA_ID
      const pathWithoutQuery = path.split('?')[0].replace(/^\//, '');
      const connectionId = pathWithoutQuery.replace(/__.*$/, '');
      const imdsMatch = pathWithoutQuery.match(/__IMDS_(.+)$/);
      const serial = imdsMatch ? imdsMatch[1].substring(0, 16) : '';
      const clientIdParam = new URL(
        liveViewURL.replace('immis://', 'https://')
      ).searchParams.get('client_id');
      const clientId = clientIdParam ? parseInt(clientIdParam, 10) : 0;
      const [listenPort] = await reservePorts({ count: 1 });
      const proxyServer = await this.createImmiTunnel(
        listenPort,
        host,
        tlsPort,
        clientId,
        connectionId,
        serial,
        token
      );
      return { protocol, host, path, listenPort, proxyServer, isImmi: true };
    }
    if (match && liveViewURL.startsWith('rtsp')) {
      // The RTSPS proxy handles RTSP negotiation and serves MPEG-TS over
      // local TCP.
      const [, protocol, host, , path] = match;
      const [listenPort] = await reservePorts({ count: 1 });
      const proxyServer = new RtspToH264Proxy(
        listenPort,
        host,
        path,
        '0.0.0.0',
        tlsPort,
        this.log
      );
      // start() can fail after the TLS socket is open.
      await proxyServer.start().catch(async (err: unknown) => {
        await proxyServer.stop().catch(() => undefined);
        throw err;
      });
      return { protocol, host, path, listenPort, proxyServer, isRtsp: true };
    }
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(liveViewURL)?.[1] ?? 'unknown';
    this.log.warn(
      `${this.blinkCamera.name} - LiveView: unsupported stream type "${logSafe(scheme)}"`
    );
    return undefined;
  }

  private async createImmiTunnel(
    listenPort: number,
    targetHost: string,
    tlsPort: number,
    clientId: number,
    connectionId: string,
    serial: string,
    token: string
  ): Promise<ImmiTunnel> {
    const proxyServer = new ImmiTunnel(
      listenPort,
      targetHost,
      '0.0.0.0',
      tlsPort,
      clientId,
      connectionId,
      serial,
      token,
      this.log
    );
    await proxyServer.start();
    return proxyServer;
  }
}
