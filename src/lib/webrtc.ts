import crypto from 'crypto';
import dgram from 'dgram';
import WebSocket from 'ws';
import type { Logger } from 'homebridge';
import {
  type MediaStreamTrack,
  RTCPeerConnection,
  RTCRtpCodecParameters,
  RtpHeader,
  RtpPacket,
} from 'werift';

import { reservePorts } from '@homebridge/camera-utils';

import { logSafe, sleep, withTimeout } from './utils.js';

const HANDSHAKE_TIMEOUT_MS = 5_000;
const ANSWER_TIMEOUT_MS = 12_000;
const FIRST_VIDEO_MS = 10_000;
// Audio has started up to half a second after the video.
const FIRST_AUDIO_MS = 2_000;
// HomeKit can prepare a view and never start or stop it, and pings would keep
// the camera streaming.
const UNUSED_MS = 30_000;
const MAX_MESSAGE_BYTES = 256 * 1024;
// A stream that goes quiet for this long is over: ffmpeg reads UDP, which has
// no end of file.
const VIDEO_STALL_MS = 10_000;
const DEFAULT_PING_SECONDS = 10;
const KEYFRAME_INTERVAL_MS = 4_000;
const MAX_QUEUED_CANDIDATES = 64;
const MAX_HELD_BYTES = 8 * 1024 * 1024;
const PORT_POLL_MS = 25;
const PORTS_OPEN_MS = 3_000;
const WINDOWS_PORTS_OPEN_MS = 500;
// Held packets go out in batches: ffmpeg's socket buffer is small.
const DRAIN_PACKETS = 32;
const DRAIN_INTERVAL_MS = 5;
// Blink can miss a close message when the socket closes right behind it, and
// then keeps the camera busy for up to 27 s.
const CLOSE_LINGER_MS = 2_000;
// Blink's close code for a session that reached its full length.
const SESSION_OVER_CODE = 10;

const VIDEO_PAYLOAD_TYPE = 96;
const AUDIO_PAYLOAD_TYPE = 111;
const H264_IDR = 5;
const H264_SPS = 7;
const H264_STAP_A = 24;
const H264_FU_A = 28;
// 20 ms of silence, and its length on Opus's 48 kHz RTP clock.
const OPUS_SILENCE = Buffer.from([0xf8, 0xff, 0xfe]);
const OPUS_SILENCE_MS = 20;
const OPUS_SILENCE_TICKS = 960;
// An RTCP receiver report about nothing, which ffmpeg ignores.
const EMPTY_RTCP = Buffer.from([0x80, 0xc9, 0, 1, 0, 0, 0, 0]);

/** Where and as whom to signal. */
export interface SignallingEndpoint {
  url: string;
  headers: Record<string, string>;
  deviceId: number;
}

export interface WebRtcStreamOptions {
  audio: boolean;
  name: string;
  log: Logger;
}

interface HeldPacket {
  kind: 'audio' | 'video';
  packet: RtpPacket;
  at: number;
}

interface SignallingMessage {
  dialog_id?: string;
  method: string;
  body: Record<string, unknown>;
}

function parseMessage(raw: string): SignallingMessage | undefined {
  let message: unknown;
  try {
    message = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (typeof message !== 'object' || message === null) {
    return undefined;
  }
  const { dialog_id, method, body } = message as Record<string, unknown>;
  if (
    typeof method !== 'string' ||
    typeof body !== 'object' ||
    body === null ||
    Array.isArray(body)
  ) {
    return undefined;
  }
  return {
    dialog_id: typeof dialog_id === 'string' ? dialog_id : undefined,
    method,
    body: body as Record<string, unknown>,
  };
}

/** The m= sections of an SDP, each starting with its m= line. */
function mediaSections(sdp: string): string[] {
  return sdp
    .split(/\r?\n(?=m=)/)
    .slice(1)
    .map(section => section.trim());
}

/** Text from outside, without the IDs and addresses people should not post. */
function redact(text: string): string {
  return logSafe(
    text
      .slice(0, 1_000)
      .replace(/[\da-f]*:[\da-f]*:[\da-f:.]*/gi, 'x')
      .replace(/\d[\d.:]{4,}/g, 'x')
      .replace(/\b(?=[\w.-]*\d)[\w.-]{12,}/g, 'x'),
    200
  );
}

function errorText(err: unknown): string {
  return redact(err instanceof Error ? err.message : String(err));
}

/** Media, directions, codecs and H.264 profile of an SDP: safe to post. */
export function describeSdp(sdp: string): string {
  return mediaSections(sdp)
    .map(section => {
      const kind = /^m=(\w+) (\d+)/.exec(section);
      const direction = /^a=(sendrecv|sendonly|recvonly|inactive)\r?$/m.exec(
        section
      );
      const codecs = [...section.matchAll(/^a=rtpmap:\d+ ([\w./-]+)/gm)];
      const names = codecs.map(codec => codec[1]).join(',');
      const h264 = [
        ...section.matchAll(
          /\b(?:profile-level-id=[\da-f]{6}|packetization-mode=\d)\b/gi
        ),
      ].map(parameter => ` ${parameter[0]}`);
      const state = kind?.[2] === '0' ? 'rejected' : direction?.[1];
      return `${kind?.[1] ?? 'unknown'} ${state ?? 'sendrecv'} ${names}${h264.join('')}`;
    })
    .join('; ');
}

function sendsVideo(sdp: string): boolean {
  const section = mediaSections(sdp).find(s => s.startsWith('m=video '));
  return (
    section !== undefined &&
    !section.startsWith('m=video 0 ') &&
    !/^a=(recvonly|inactive)\r?$/m.test(section)
  );
}

/** The H.264 parameters of an answer, which can carry its parameter sets. */
function h264Parameters(sdp: string): string | undefined {
  const section = mediaSections(sdp).find(s => s.startsWith('m=video '));
  const payloadType = /^a=rtpmap:(\d+) H264\//im.exec(section ?? '')?.[1];
  const prefix = `a=fmtp:${payloadType} `;
  const parameters = section
    ?.split(/\r?\n/)
    .find(line => line.startsWith(prefix))
    ?.slice(prefix.length);
  return /^[\w=;,+/ -]+$/.exec(parameters ?? '')?.[0];
}

/** Whether an H.264 RTP payload carries the first bytes of a keyframe. */
export function startsKeyframe(payload: Buffer): boolean {
  const isKey = (header: number) =>
    (header & 0x1f) === H264_SPS || (header & 0x1f) === H264_IDR;
  switch (payload[0] & 0x1f) {
    case H264_STAP_A:
      for (
        let o = 1;
        o + 2 < payload.length;
        o += 2 + payload.readUInt16BE(o)
      ) {
        if (isKey(payload[o + 2])) {
          return true;
        }
      }
      return false;
    case H264_FU_A:
      return (payload[1] & 0x80) !== 0 && isKey(payload[1]);
    default:
      return isKey(payload[0]);
  }
}

/**
 * Whether a local UDP port is closed, which it answers with an error. macOS
 * reports only some of those to a socket that is used again.
 */
async function refusesPackets(port: number): Promise<boolean> {
  const probe = dgram.createSocket('udp4');
  let refused = false;
  probe.on('error', () => {
    refused = true;
  });
  try {
    await new Promise<void>(resolve => {
      probe.once('error', () => resolve());
      probe.connect(port, '127.0.0.1', () => resolve());
    });
    probe.send(EMPTY_RTCP, err => {
      refused ||= Boolean(err);
    });
    await sleep(PORT_POLL_MS);
    // A busy process runs the timer first; let the answer in.
    await new Promise(resolve => setImmediate(resolve));
    return refused;
  } finally {
    probe.close();
  }
}

/**
 * Silence for the time between the first video and the first audio: ffmpeg
 * starts both at zero, whenever they arrived.
 */
function leadingSilence(held: HeldPacket[]): HeldPacket[] {
  const audio = held.find(({ kind }) => kind === 'audio');
  const video = held.find(({ kind }) => kind === 'video');
  if (!audio || !video) {
    return [];
  }
  const count = Math.round((audio.at - video.at) / OPUS_SILENCE_MS);
  const { sequenceNumber, timestamp, ssrc } = audio.packet.header;
  return Array.from({ length: Math.max(0, count) }, (_, i) => ({
    kind: 'audio',
    at: video.at,
    packet: new RtpPacket(
      new RtpHeader({
        ssrc,
        sequenceNumber: (sequenceNumber - count + i) & 0xffff,
        timestamp: (timestamp - (count - i) * OPUS_SILENCE_TICKS) >>> 0,
      }),
      OPUS_SILENCE
    ),
  }));
}

/**
 * A camera's WebRTC live view, handed to ffmpeg as RTP on local UDP ports.
 *
 * Call start(), spawn ffmpeg with `inputSdp` on its stdin, then forward().
 * `onEnded` reports a session that ended on its own, never one stop() ended;
 * `timeUp` means it ran as long as Blink allows.
 */
export class WebRtcStream {
  onEnded?: (reason: string, timeUp: boolean) => void;

  private readonly endpoint: SignallingEndpoint;
  private readonly audio: boolean;
  private readonly name: string;
  private readonly log: Logger;
  private readonly dialogId = crypto.randomUUID();
  private readonly riid = crypto.randomBytes(16).toString('hex');

  private socket?: WebSocket;
  private peer?: RTCPeerConnection;
  private udp?: dgram.Socket;
  private sessionId?: string;
  private answer?: string;
  private pendingCandidates: Record<string, unknown>[] = [];
  // What start() is waiting for: the answer, then the first video.
  private waiting?: {
    resolve: () => void;
    reject: (err: Error) => void;
  };

  private pingSeconds = DEFAULT_PING_SECONDS;
  private pingTimer?: ReturnType<typeof setInterval>;
  private videoTimer?: ReturnType<typeof setTimeout>;
  private unusedTimer?: ReturnType<typeof setTimeout>;
  private keyframeTimers: ReturnType<typeof setTimeout>[] = [];
  private requestKeyframe?: () => void;
  private videoPort = 0;
  private audioPort = 0;
  // Media from the last keyframe on, until ffmpeg can take it: the next
  // keyframe is seconds away and the camera ignores requests for one.
  private held: HeldPacket[] = [];
  private heldBytes = 0;
  private heldFrom?: number;
  private flow: 'holding' | 'draining' | 'live' = 'holding';
  private startedAt = 0;
  private videoPackets = 0;
  private audioPackets = 0;
  private sendsAudio = false;
  private started = false;
  private ended = false;
  /** When the session ended, on either side. */
  endedAt?: number;

  constructor(endpoint: SignallingEndpoint, options: WebRtcStreamOptions) {
    this.endpoint = endpoint;
    this.audio = options.audio;
    this.name = options.name;
    this.log = options.log;
  }

  get isAlive(): boolean {
    return this.started && !this.ended;
  }

  /**
   * Whether audio was arriving when start() resolved. ffmpeg holds the video
   * back for an audio stream that is announced but never sent.
   */
  get hasAudio(): boolean {
    return this.sendsAudio;
  }

  /** The SDP ffmpeg reads the forwarded RTP with. */
  get inputSdp(): string {
    const parameters = h264Parameters(this.answer ?? '');
    const lines = [
      'v=0',
      'o=- 0 0 IN IP4 127.0.0.1',
      's=-',
      'c=IN IP4 127.0.0.1',
      't=0 0',
      `m=video ${this.videoPort} RTP/AVP ${VIDEO_PAYLOAD_TYPE}`,
      `a=rtpmap:${VIDEO_PAYLOAD_TYPE} H264/90000`,
      `a=fmtp:${VIDEO_PAYLOAD_TYPE} ${parameters ?? 'packetization-mode=1'}`,
    ];
    if (this.hasAudio) {
      lines.push(
        `m=audio ${this.audioPort} RTP/AVP ${AUDIO_PAYLOAD_TYPE}`,
        `a=rtpmap:${AUDIO_PAYLOAD_TYPE} opus/48000/2`
      );
    }
    return lines.join('\r\n') + '\r\n';
  }

  /** Negotiate the stream; resolves once the camera sends video. */
  async start(): Promise<void> {
    this.startedAt = Date.now();
    try {
      // ffmpeg takes each port and the next one up, for RTCP.
      [this.videoPort] = await reservePorts({ count: 2 });
      [this.audioPort] = await reservePorts({ count: 2 });
      if (this.ended) {
        throw new Error('stopped while connecting');
      }
      const [offer, socket] = await Promise.all([
        this.createOffer(),
        this.connect(),
      ]);
      if (this.ended) {
        throw new Error('stopped while connecting');
      }
      const answered = this.waitFor('WebRTC answer', ANSWER_TIMEOUT_MS);
      socket.on('message', raw => this.onMessage(String(raw)));
      socket.on('close', code => this.end(`signalling closed (${code})`));
      this.send('live_view', {
        sdp: offer,
        stream_options: { video_enabled: true, audio_enabled: this.audio },
      });
      await answered;
      if (this.videoPackets === 0) {
        await this.waitFor('WebRTC video', FIRST_VIDEO_MS);
      }
      // Ring's clients, whose signalling this is, send it to stay connected.
      this.send('activate_session', {});
      if (this.audio && this.audioPackets === 0) {
        // A camera without audio still streams; an ended session is caught
        // below.
        await this.waitFor('WebRTC audio', FIRST_AUDIO_MS).catch(
          () => undefined
        );
      }
      if (this.ended) {
        throw new Error('ended while starting');
      }
    } catch (err) {
      await this.stop();
      throw new Error(errorText(err), { cause: err });
    }
    this.sendsAudio = this.audio && this.audioPackets > 0;
    this.started = true;
    this.unusedTimer = setTimeout(() => this.end('never used'), UNUSED_MS);
  }

  private waitFor(label: string, ms: number): Promise<void> {
    return withTimeout(
      new Promise<void>((resolve, reject) => {
        this.waiting = { resolve, reject };
      }),
      ms,
      label
    );
  }

  /** Start sending media to ffmpeg, which must already be running. */
  forward(): void {
    clearTimeout(this.unusedTimer);
    void this.waitForPorts()
      .catch((err: unknown) =>
        this.log.debug(`${this.name} - WebRTC: port check: ${errorText(err)}`)
      )
      .then(() => {
        this.flow = 'draining';
        this.held.unshift(...leadingSilence(this.held));
        this.drain();
      });
    this.keyframeTimers = [
      ...[250, 1_000, 2_000].map(ms =>
        setTimeout(() => this.requestKeyframe?.(), ms)
      ),
      setInterval(() => this.requestKeyframe?.(), KEYFRAME_INTERVAL_MS),
    ];
  }

  async stop(): Promise<void> {
    if (this.ended) {
      return;
    }
    this.ended = true;
    this.endedAt = Date.now();
    this.held = [];
    this.waiting?.reject(new Error('stopped while starting'));
    clearInterval(this.pingTimer);
    clearTimeout(this.videoTimer);
    clearTimeout(this.unusedTimer);
    this.keyframeTimers.forEach(timer => clearTimeout(timer));
    if (this.sessionId) {
      this.send('close', { reason: { code: 0, text: '' } });
      setTimeout(() => this.socket?.close(), CLOSE_LINGER_MS).unref();
    } else {
      this.socket?.close();
    }
    this.udp?.close();
    this.log.debug(
      `${this.name} - WebRTC: stopped after ${this.elapsed}, ` +
        `${this.videoPackets} video and ${this.audioPackets} audio packets`
    );
    try {
      await this.peer?.close();
    } catch (err) {
      this.log.debug(`${this.name} - WebRTC: close failed: ${errorText(err)}`);
    }
  }

  private get elapsed(): string {
    return `${((Date.now() - this.startedAt) / 1000).toFixed(1)}s`;
  }

  /** The far side ended the session, or it stopped delivering. */
  private end(reason: string, timeUp = false): void {
    if (this.ended) {
      return;
    }
    this.log.debug(`${this.name} - WebRTC: ${reason} after ${this.elapsed}`);
    this.waiting?.reject(new Error(reason));
    void this.stop();
    if (this.started) {
      this.onEnded?.(reason, timeUp);
    }
  }

  private async createOffer(): Promise<string> {
    const peer = new RTCPeerConnection({
      iceServers: [],
      iceUseDefaultStunServer: false,
      iceGatheringCompletion: 'blocking',
      bundlePolicy: 'max-bundle',
      codecs: {
        audio: [
          new RTCRtpCodecParameters({
            mimeType: 'audio/opus',
            clockRate: 48000,
            channels: 2,
            payloadType: AUDIO_PAYLOAD_TYPE,
          }),
        ],
        video: [
          new RTCRtpCodecParameters({
            mimeType: 'video/H264',
            clockRate: 90000,
            payloadType: VIDEO_PAYLOAD_TYPE,
            rtcpFeedback: [
              { type: 'nack' },
              { type: 'nack', parameter: 'pli' },
              { type: 'ccm', parameter: 'fir' },
            ],
          }),
        ],
      },
    });
    this.peer = peer;
    this.udp = dgram.createSocket('udp4');
    this.udp.on('error', err =>
      this.end(`local RTP socket: ${errorText(err)}`)
    );

    // Audio comes first in the offers Blink's cameras answer.
    const audio = peer.addTransceiver('audio', { direction: 'sendrecv' });
    const video = peer.addTransceiver('video', { direction: 'recvonly' });
    audio.onTrack.subscribe(track => this.forwardTrack(track, 'audio'));
    video.onTrack.subscribe(track => {
      this.requestKeyframe = () => {
        if (track.ssrc !== undefined) {
          video.receiver
            .sendRtcpPLI(track.ssrc)
            .catch((err: unknown) =>
              this.log.debug(
                `${this.name} - WebRTC: keyframe request: ${errorText(err)}`
              )
            );
        }
      };
      this.forwardTrack(track, 'video');
    });
    peer.connectionStateChange.subscribe(state => {
      this.log.debug(
        `${this.name} - WebRTC: connection ${state} at ${this.elapsed}`
      );
      if (state === 'failed' || state === 'closed') {
        this.end(`connection ${state}`);
      }
    });

    await peer.setLocalDescription(await peer.createOffer());
    const sdp = peer.localDescription?.sdp;
    if (!sdp) {
      throw new Error('no WebRTC offer');
    }
    return sdp;
  }

  private forwardTrack(track: MediaStreamTrack, kind: 'audio' | 'video'): void {
    track.onReceiveRtp.subscribe(packet => {
      if (this.ended) {
        return;
      }
      if (kind === 'video') {
        if (this.videoPackets++ === 0) {
          this.log.debug(
            `${this.name} - WebRTC: first video packet at ${this.elapsed}`
          );
          this.waiting?.resolve();
        }
        this.watchVideo();
      } else if (this.audioPackets++ === 0 && this.videoPackets > 0) {
        this.waiting?.resolve();
      }
      if (this.flow === 'live') {
        this.sendRtp(kind, packet);
      } else {
        this.hold({ kind, packet, at: Date.now() });
      }
    });
  }

  private sendRtp(kind: 'audio' | 'video', packet: RtpPacket): void {
    const video = kind === 'video';
    packet.header.payloadType = video ? VIDEO_PAYLOAD_TYPE : AUDIO_PAYLOAD_TYPE;
    this.udp?.send(
      packet.serialize(),
      video ? this.videoPort : this.audioPort,
      '127.0.0.1',
      // A packet the host drops is a packet lost, not the end of the view.
      () => undefined
    );
  }

  private hold(item: HeldPacket): void {
    if (this.flow === 'holding') {
      const { header, payload } = item.packet;
      if (
        item.kind === 'video' &&
        header.timestamp !== this.heldFrom &&
        startsKeyframe(payload)
      ) {
        this.held = [];
        this.heldBytes = 0;
        this.heldFrom = header.timestamp;
      } else if (this.held.length === 0) {
        // Nothing before the first keyframe is decodable.
        return;
      }
      this.heldBytes += payload.length;
      if (this.heldBytes > MAX_HELD_BYTES) {
        this.held = [];
        return;
      }
    }
    this.held.push(item);
  }

  private drain(): void {
    if (this.ended) {
      return;
    }
    this.held
      .splice(0, DRAIN_PACKETS)
      .forEach(({ kind, packet }) => this.sendRtp(kind, packet));
    if (this.held.length > 0) {
      setTimeout(() => this.drain(), DRAIN_INTERVAL_MS);
    } else {
      this.flow = 'live';
    }
  }

  /**
   * Wait until ffmpeg has opened its ports, the RTCP port of its last stream
   * being the last of them.
   */
  private async waitForPorts(): Promise<void> {
    if (process.platform === 'win32') {
      // Node may not report a closed port there.
      await sleep(WINDOWS_PORTS_OPEN_MS);
      return;
    }
    const port = (this.hasAudio ? this.audioPort : this.videoPort) + 1;
    const deadline = Date.now() + PORTS_OPEN_MS;
    while (
      !this.ended &&
      Date.now() < deadline &&
      (await refusesPackets(port))
    ) {
      // Each try takes PORT_POLL_MS.
    }
  }

  private watchVideo(): void {
    clearTimeout(this.videoTimer);
    this.videoTimer = setTimeout(
      () => this.end('video stopped'),
      VIDEO_STALL_MS
    );
  }

  private connect(): Promise<WebSocket> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(this.endpoint.url, {
        headers: this.endpoint.headers,
        handshakeTimeout: HANDSHAKE_TIMEOUT_MS,
        perMessageDeflate: false,
        maxPayload: MAX_MESSAGE_BYTES,
      });
      this.socket = socket;
      socket.once('open', () => resolve(socket));
      socket.once('unexpected-response', (_request, response) => {
        response.resume();
        reject(new Error(`signalling refused (${response.statusCode})`));
        socket.terminate();
      });
      // Stays attached: a later error must not crash the process, and the
      // close event that follows it ends the session.
      socket.on('error', err => {
        this.log.debug(`${this.name} - WebRTC: signalling: ${errorText(err)}`);
        reject(new Error(errorText(err)));
      });
    });
  }

  private send(method: string, body: Record<string, unknown>): void {
    if (this.socket?.readyState !== WebSocket.OPEN) {
      return;
    }
    this.socket.send(
      JSON.stringify({
        dialog_id: this.dialogId,
        riid: this.riid,
        method,
        body: {
          doorbot_id: this.endpoint.deviceId,
          ...(this.sessionId ? { session_id: this.sessionId } : {}),
          ...body,
        },
      })
    );
  }

  private onMessage(raw: string): void {
    const message = parseMessage(raw);
    if (this.ended || !message) {
      return;
    }
    const { method, body } = message;
    const session = body.session_id;
    if (
      (message.dialog_id !== undefined &&
        message.dialog_id !== this.dialogId) ||
      (this.sessionId &&
        typeof session === 'string' &&
        session !== this.sessionId)
    ) {
      return;
    }
    if (method !== 'ice' && method !== 'pong') {
      this.log.debug(
        `${this.name} - WebRTC: ${redact(method)} at ${this.elapsed}` +
          messageDetails(body)
      );
    }
    if (!this.sessionId && typeof session === 'string' && session) {
      this.sessionId = session;
      this.schedulePing();
    }

    switch (method) {
      case 'session_created':
      case 'session_started':
        this.readPingInterval(body.session_info);
        break;
      case 'sdp':
        if (body.type === 'answer' && typeof body.sdp === 'string') {
          void this.acceptAnswer(body.sdp);
        }
        break;
      case 'ice':
        this.addCandidate(body);
        break;
      case 'ping':
        this.send('pong', {});
        break;
      case 'stream_duration_warning':
        // Unanswered, it ends the session ten seconds later.
        this.send('extend_stream_duration', {});
        break;
      case 'close':
        this.end(
          `closed by Blink (${closeReason(body.reason)})`,
          (body.reason as { code?: unknown } | undefined)?.code ===
            SESSION_OVER_CODE
        );
        break;
    }
  }

  private async acceptAnswer(sdp: string): Promise<void> {
    if (this.answer !== undefined) {
      return;
    }
    this.log.debug(
      `${this.name} - WebRTC: answer: ${logSafe(describeSdp(sdp), 200)}`
    );
    try {
      if (!sendsVideo(sdp)) {
        throw new Error('the answer has no video');
      }
      await this.peer?.setRemoteDescription({ type: 'answer', sdp });
    } catch (err) {
      this.end(`answer refused: ${errorText(err)}`);
      return;
    }
    if (this.ended) {
      return;
    }
    this.answer = sdp;
    this.pendingCandidates.splice(0).forEach(body => this.addCandidate(body));
    this.waiting?.resolve();
  }

  private addCandidate(body: Record<string, unknown>): void {
    if (typeof body.ice !== 'string' || typeof body.mlineindex !== 'number') {
      return;
    }
    if (this.answer === undefined) {
      if (this.pendingCandidates.length < MAX_QUEUED_CANDIDATES) {
        this.pendingCandidates.push(body);
      }
      return;
    }
    this.peer
      ?.addIceCandidate({
        candidate: body.ice,
        sdpMLineIndex: body.mlineindex,
      })
      .catch((err: unknown) =>
        this.log.debug(
          `${this.name} - WebRTC: candidate refused: ${errorText(err)}`
        )
      );
  }

  private readPingInterval(info: unknown): void {
    const seconds = (info as { ping_interval?: unknown } | undefined)
      ?.ping_interval;
    if (
      typeof seconds === 'number' &&
      seconds >= 1 &&
      seconds <= 60 &&
      seconds !== this.pingSeconds
    ) {
      this.pingSeconds = seconds;
      this.schedulePing();
    }
  }

  private schedulePing(): void {
    clearInterval(this.pingTimer);
    this.pingTimer = setInterval(
      () => this.send('ping', {}),
      this.pingSeconds * 1000
    );
  }
}

/** What a message says about the stream, in fields that hold no IDs. */
function messageDetails(body: Record<string, unknown>): string {
  return ['text', 'transcoding', 'transcoding_reason']
    .filter(key => ['string', 'boolean'].includes(typeof body[key]))
    .map(key => `, ${key} ${redact(String(body[key]))}`)
    .join('');
}

function closeReason(reason: unknown): string {
  const { code, text } = (reason ?? {}) as { code?: unknown; text?: unknown };
  return [
    typeof code === 'number' ? `code ${code}` : 'no code',
    typeof text === 'string' ? redact(text) : '',
  ]
    .filter(Boolean)
    .join(', ');
}
