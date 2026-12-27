import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'events';
import { PassThrough, Writable } from 'stream';

const spawned = vi.hoisted(
  () =>
    ({
      calls: [] as { args: string[]; child: FakeChild }[],
    }) as { calls: { args: string[]; child: FakeChild }[] }
);

class FakeChild extends EventEmitter {
  stderr = new EventEmitter();
  // A real Writable so the IMMI path's dataStream.pipe(child.stdin) works.
  input = '';
  stdin = new Writable({
    write: (chunk, _encoding, done) => {
      this.input += String(chunk);
      done();
    },
  });

  killed = false;

  kill = vi.fn(() => {
    this.killed = true;
    return true;
  });
}

vi.mock('child_process', () => ({
  spawn: vi.fn((_cmd: string, args: string[]) => {
    const child = new FakeChild();
    spawned.calls.push({ args, child });
    return child;
  }),
}));

vi.mock('@homebridge/camera-utils', () => ({
  getDefaultIpAddress: vi.fn(),
  reservePorts: vi.fn().mockResolvedValue([50000]),
}));

vi.mock('../../lib/utils.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../lib/utils.js')>()),
  sleep: vi.fn().mockResolvedValue(undefined),
}));

import { BlinkCameraDelegate } from '../cameraDelegate.js';
import type { BlinkCamera } from '../../devices/camera.js';
import type { HAP, Logger } from 'homebridge';

interface Internals {
  proxySessions: Map<
    string,
    {
      isRtsp?: boolean;
      isImmi?: boolean;
      isWebRtc?: boolean;
      listenPort?: number;
      proxyServer?: unknown;
    }
  >;
  pendingSessions: Map<string, unknown>;
  sessionInfoCache: Map<string, unknown>;
  ongoingSessions: Map<string, FakeChild>;
  audioDisabledSessions: Set<string>;
  noAudioStreamSessions: Set<string>;
  noAudioUntil: number;
  retryingSessions: Set<string>;
  streamRetries: Map<string, number>;
  startStream: (id: string, v: unknown, a: unknown) => Promise<void>;
  retryStream: ReturnType<typeof vi.fn>;
  controller?: { forceStopStreamingSession: ReturnType<typeof vi.fn> };
}

const hap = {
  SRTPCryptoSuites: { AES_CM_128_HMAC_SHA1_80: 0 },
} as unknown as HAP;

const VIDEO = {
  width: 640,
  height: 360,
  fps: 30,
  max_bit_rate: 132,
  mtu: 1378,
  pt: 99,
};
const AUDIO = { sample_rate: 16, max_bit_rate: 24, channel: 1, pt: 110 };

function sessionInfo() {
  return {
    address: '10.0.1.27',
    videoPort: 54182,
    videoCryptoSuite: 1, // not AES_CM_128 -> plain rtp, keeps args short
    videoSRTP: Buffer.alloc(30),
    videoSSRC: 1,
    audioPort: 54184,
    audioCryptoSuite: 1,
    audioSRTP: Buffer.alloc(30),
    audioSSRC: 2,
  };
}

function makeDelegate(audioEnabled: boolean) {
  const camera = { name: 'Closet' } as unknown as BlinkCamera;
  const log = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  } as unknown as Logger;
  const delegate = new BlinkCameraDelegate(
    camera,
    log,
    hap,
    true,
    audioEnabled,
    true
  );
  const internals = delegate as unknown as Internals;
  internals.controller = { forceStopStreamingSession: vi.fn() };
  internals.retryStream = vi.fn().mockResolvedValue(undefined);
  return { internals, log };
}

function primeRtspSession(internals: Internals, id = 's1') {
  internals.pendingSessions.set(id, sessionInfo());
  internals.proxySessions.set(id, {
    isRtsp: true,
    listenPort: 11137,
    proxyServer: { stop: vi.fn().mockResolvedValue(undefined) },
  });
}

function primeImmiSession(internals: Internals, id = 's1') {
  internals.pendingSessions.set(id, sessionInfo());
  internals.proxySessions.set(id, {
    isImmi: true,
    proxyServer: {
      isAlive: true,
      dataStream: new PassThrough(),
      stop: vi.fn().mockResolvedValue(undefined),
    },
  });
}

describe('RTSP live view audio', () => {
  beforeEach(() => {
    spawned.calls = [];
  });

  it('keeps SRTP keys and addresses out of the log', async () => {
    const { internals, log } = makeDelegate(true);
    primeRtspSession(internals);
    const videoSRTP = Buffer.alloc(30, 7);
    const audioSRTP = Buffer.alloc(30, 9);
    internals.pendingSessions.set('s1', {
      ...sessionInfo(),
      localAddress: '10.0.1.5',
      videoCryptoSuite: 0,
      audioCryptoSuite: 0,
      videoSRTP,
      audioSRTP,
    });

    await internals.startStream('s1', VIDEO, AUDIO);
    const { args, child } = spawned.calls[0];
    child.stderr.emit(
      'data',
      Buffer.from('Error opening output srtp://10.0.1.27:54182?rtcpport=54182')
    );

    // ffmpeg itself gets the real values.
    expect(args).toContain(videoSRTP.toString('base64'));
    expect(args.join(' ')).toContain('srtp://10.0.1.27:54182');
    const lines = vi.mocked(log.debug).mock.calls.flat().join('\n');
    expect(lines).toContain('srtp://x:54182?rtcpport=54182');
    expect(lines).toContain('srtp://x:54184?rtcpport=54184');
    expect(lines).not.toContain(videoSRTP.toString('base64'));
    expect(lines).not.toContain(audioSRTP.toString('base64'));
    expect(lines).not.toContain('10.0.1.');
  });

  it('maps and guards the audio output when audio is enabled', async () => {
    const { internals } = makeDelegate(true);
    primeRtspSession(internals);

    await internals.startStream('s1', VIDEO, AUDIO);

    const args = spawned.calls[0].args.join(' ');
    expect(args).toContain('tcp://localhost:11137');
    // audio mapped, and guarded with -vn so a missing PID can't back-fill video
    expect(args).toContain('-map 0:a:0? -vn -sn -dn');
    expect(args).toContain('libfdk_aac');
    expect(args).toContain('aac_eld');
  });

  it('omits audio when audio is disabled', async () => {
    const { internals } = makeDelegate(false);
    primeRtspSession(internals);

    await internals.startStream('s1', VIDEO, AUDIO);

    const args = spawned.calls[0].args.join(' ');
    expect(args).not.toContain('0:a:0?');
    expect(args).not.toContain('libfdk_aac');
  });

  it('recovers video-only when the stream has no audio PID', async () => {
    const { internals, log } = makeDelegate(true);
    primeRtspSession(internals);

    await internals.startStream('s1', VIDEO, AUDIO);
    const { child } = spawned.calls[0];

    // ffmpeg aborts at init: the -vn audio output has no stream.
    child.stderr.emit(
      'data',
      Buffer.from(
        '[out#1/rtp] Output file does not contain any stream\n' +
          'Error opening output file rtp://10.0.1.27:54184.'
      )
    );
    child.emit('close', 234, null);

    expect(internals.noAudioUntil).toBeGreaterThan(Date.now());
    expect(internals.retryStream).toHaveBeenCalledWith('s1', VIDEO, AUDIO);
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining('No audio stream')
    );
  });

  it('decides on close even when exit fires before the stderr chunk', async () => {
    const { internals } = makeDelegate(true);
    primeRtspSession(internals);

    await internals.startStream('s1', VIDEO, AUDIO);
    const { child } = spawned.calls[0];

    // Worst-case ordering: exit before the final stderr chunk, then close.
    child.emit('exit', 234, null);
    child.stderr.emit(
      'data',
      Buffer.from('[out#1/rtp] Output file does not contain any stream')
    );
    child.emit('close', 234, null);

    expect(internals.retryStream).toHaveBeenCalledWith('s1', VIDEO, AUDIO);
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();
  });

  it('skips audio for later sessions while the no-audio hold is active', async () => {
    const { internals } = makeDelegate(true);
    internals.noAudioUntil = Date.now() + 60_000;
    primeRtspSession(internals, 's2');

    await internals.startStream('s2', VIDEO, AUDIO);

    const args = spawned.calls[0].args.join(' ');
    expect(args).not.toContain('0:a:0?');
  });

  it('retries 0-channel audio video-only without forceStop', async () => {
    const { internals } = makeDelegate(true);
    primeRtspSession(internals);

    await internals.startStream('s1', VIDEO, AUDIO);
    const { child } = spawned.calls[0];

    child.stderr.emit(
      'data',
      Buffer.from('Stream #0:1: Audio: aac, 0 channels')
    );
    // restartWithoutAudio runs on the microtask queue from the stderr handler.
    await Promise.resolve();

    expect(internals.audioDisabledSessions.has('s1')).toBe(true);
    // RTSP 0-channel recovers via retryStream (fresh liveview + proxy), not the
    // IMMI in-place restart, so no second ffmpeg is spawned here.
    expect(internals.retryStream).toHaveBeenCalledWith('s1', VIDEO, AUDIO);
    expect(spawned.calls).toHaveLength(1);
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();
  });
});

describe('IMMI live view audio', () => {
  beforeEach(() => {
    spawned.calls = [];
  });

  it('maps and guards audio over the stdin pipe', async () => {
    const { internals } = makeDelegate(true);
    primeImmiSession(internals);

    await internals.startStream('s1', VIDEO, AUDIO);

    const args = spawned.calls[0].args.join(' ');
    expect(args).toContain('pipe:0');
    expect(args).toContain('-map 0:a:0? -vn -sn -dn');
    expect(args).toContain('libfdk_aac');
  });

  it('restarts 0-channel audio in place without retryStream', async () => {
    const { internals, log } = makeDelegate(true);
    primeImmiSession(internals);

    await internals.startStream('s1', VIDEO, AUDIO);
    const { child } = spawned.calls[0];

    child.stderr.emit(
      'data',
      Buffer.from('Stream #0:1: Audio: aac, 0 channels')
    );
    // restartWithoutAudio re-enters the real startStream (startStream is not
    // mocked here), so a second ffmpeg is spawned from the same live tunnel.
    await Promise.resolve();
    await Promise.resolve();

    expect(internals.audioDisabledSessions.has('s1')).toBe(true);
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining('Audio unavailable')
    );
    expect(internals.retryStream).not.toHaveBeenCalled();
    expect(spawned.calls.length).toBe(2);
    // The in-place restart drops audio: the second ffmpeg is video-only.
    expect(spawned.calls[1].args.join(' ')).not.toContain('0:a:0?');
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();
  });
});

describe('IMMI tunnel closed before the stream starts', () => {
  beforeEach(() => {
    spawned.calls = [];
  });

  function primeClosedTunnel(internals: Internals) {
    primeImmiSession(internals);
    (
      internals.proxySessions.get('s1')!.proxyServer as { isAlive: boolean }
    ).isAlive = false;
  }

  it('asks Blink for a new stream, then gives up after the retries', async () => {
    const { internals } = makeDelegate(true);
    for (let attempt = 1; attempt <= 2; attempt++) {
      primeClosedTunnel(internals);
      await internals.startStream('s1', VIDEO, AUDIO);
      expect(internals.retryStream).toHaveBeenCalledTimes(attempt);
      expect(internals.sessionInfoCache.has('s1')).toBe(true);
    }
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();

    primeClosedTunnel(internals);
    await internals.startStream('s1', VIDEO, AUDIO);
    expect(internals.retryStream).toHaveBeenCalledTimes(2);
    expect(
      internals.controller!.forceStopStreamingSession
    ).toHaveBeenCalledWith('s1');
  });

  it('stops retrying a tunnel that keeps closing under ffmpeg', async () => {
    const { internals } = makeDelegate(true);
    for (let attempt = 0; attempt < 3; attempt++) {
      primeImmiSession(internals);
      await internals.startStream('s1', VIDEO, AUDIO);
      const { child } = spawned.calls[spawned.calls.length - 1];
      (
        internals.proxySessions.get('s1')!.proxyServer as { isAlive: boolean }
      ).isAlive = false;
      child.stderr.emit(
        'data',
        Buffer.from('Stream #0:1: Audio: aac, 0 channels')
      );
      await vi.waitFor(() => expect(child.kill).toHaveBeenCalled());
      await vi.waitFor(() =>
        expect(spawned.calls[spawned.calls.length - 1].child).not.toBe(child)
      );
      // the replaced ffmpeg reports its SIGKILL after the retry was counted
      child.emit('close', null, 'SIGKILL');
    }
    expect(internals.retryStream).toHaveBeenCalledTimes(2);
    expect(
      internals.controller!.forceStopStreamingSession
    ).toHaveBeenCalledWith('s1');
  });

  it('keeps audio for the retry when ffmpeg saw none on a closed tunnel', async () => {
    const { internals, log } = makeDelegate(true);
    primeImmiSession(internals);
    await internals.startStream('s1', VIDEO, AUDIO);
    const proxy = internals.proxySessions.get('s1')!.proxyServer as {
      isAlive: boolean;
    };
    proxy.isAlive = false;

    spawned.calls[0].child.stderr.emit(
      'data',
      Buffer.from('Stream #0:1: Audio: aac, 0 channels')
    );
    await vi.waitFor(() =>
      expect(internals.retryStream).toHaveBeenCalledWith('s1', VIDEO, AUDIO)
    );
    expect(internals.audioDisabledSessions.has('s1')).toBe(false);
    expect(log.warn).not.toHaveBeenCalledWith(
      expect.stringContaining('Audio unavailable')
    );
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();
  });
});

describe('ffmpeg exit on an IMMI stream', () => {
  beforeEach(() => {
    spawned.calls = [];
  });

  it('asks Blink for a new stream when the relay ends it cleanly', async () => {
    const { internals } = makeDelegate(true);
    primeImmiSession(internals);
    await internals.startStream('s1', VIDEO, AUDIO);

    spawned.calls[0].child.emit('close', 0, null);
    expect(internals.retryStream).toHaveBeenCalledWith('s1', VIDEO, AUDIO);
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();
  });

  it('asks Blink for a new stream when the relay ends it before video', async () => {
    const { internals } = makeDelegate(true);
    primeImmiSession(internals);
    await internals.startStream('s1', VIDEO, AUDIO);

    const child = spawned.calls[0].child;
    child.stderr.emit('data', Buffer.from("Stream map '' matches no streams."));
    child.stderr.emit(
      'data',
      Buffer.from('Error opening output files: Invalid argument')
    );
    child.emit('close', 234, null);
    expect(internals.retryStream).toHaveBeenCalledWith('s1', VIDEO, AUDIO);
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();
  });

  it('stops a stream ffmpeg rejects for any other reason', async () => {
    const { internals, log } = makeDelegate(true);
    primeImmiSession(internals);
    await internals.startStream('s1', VIDEO, AUDIO);

    spawned.calls[0].child.emit('close', 234, null);
    expect(internals.retryStream).not.toHaveBeenCalled();
    expect(
      internals.controller!.forceStopStreamingSession
    ).toHaveBeenCalledWith('s1');
    expect(log.error).toHaveBeenCalledWith(
      expect.stringContaining('code: 234')
    );
  });

  it('stops a stream that keeps ending before video', async () => {
    const { internals } = makeDelegate(true);
    primeImmiSession(internals);
    await internals.startStream('s1', VIDEO, AUDIO);
    internals.streamRetries.set('s1', 2);

    const child = spawned.calls[0].child;
    child.stderr.emit('data', Buffer.from("Stream map '' matches no streams."));
    child.emit('close', 234, null);
    expect(internals.retryStream).not.toHaveBeenCalled();
    expect(
      internals.controller!.forceStopStreamingSession
    ).toHaveBeenCalledWith('s1');
  });

  it('forgets a missing video stream once that ffmpeg has closed', async () => {
    const { internals } = makeDelegate(true);
    primeImmiSession(internals);
    await internals.startStream('s1', VIDEO, AUDIO);

    const child = spawned.calls[0].child;
    child.stderr.emit('data', Buffer.from("Stream map '' matches no streams."));
    child.emit('close', null, 'SIGKILL');
    child.emit('close', 234, null);
    expect(internals.retryStream).not.toHaveBeenCalled();
  });

  it('takes no second retry slot while a retry is already running', async () => {
    const { internals } = makeDelegate(true);
    primeImmiSession(internals);
    await internals.startStream('s1', VIDEO, AUDIO);
    (
      internals as unknown as { retryingSessions: Set<string> }
    ).retryingSessions.add('s1');

    spawned.calls[0].child.emit('close', 0, null);
    expect(internals.retryStream).not.toHaveBeenCalled();
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();
  });

  it('does nothing when HomeKit already stopped the session', async () => {
    const { internals, log } = makeDelegate(true);
    primeImmiSession(internals);
    await internals.startStream('s1', VIDEO, AUDIO);
    internals.sessionInfoCache.delete('s1');

    spawned.calls[0].child.emit('close', 0, null);
    expect(internals.retryStream).not.toHaveBeenCalled();
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();
    expect(log.error).not.toHaveBeenCalled();
  });
});

describe('WebRTC live view', () => {
  beforeEach(() => {
    spawned.calls = [];
  });

  function primeWebRtc(audio: boolean, stream: object = {}) {
    const made = makeDelegate(audio);
    const proxyServer = {
      isAlive: true,
      hasAudio: false,
      inputSdp: 'v=0',
      forward: vi.fn(),
      stop: vi.fn().mockResolvedValue(undefined),
      onEnded: undefined as
        ((reason: string, timeUp: boolean) => void) | undefined,
      ...stream,
    };
    made.internals.pendingSessions.set('s1', sessionInfo());
    made.internals.proxySessions.set('s1', { isWebRtc: true, proxyServer });
    return { ...made, proxyServer };
  }

  it('feeds ffmpeg the SDP, then the media', async () => {
    const { internals, proxyServer } = primeWebRtc(false);
    await internals.startStream('s1', VIDEO, AUDIO);

    const { args, child } = spawned.calls[0];
    const line = args.join(' ');
    // Only this host may send to the ports ffmpeg opens.
    expect(line).toContain('-f sdp -localaddr 127.0.0.1 -i pipe:0');
    // Enough to reach the next keyframe of a 2K stream joined between two.
    expect(line).toContain(
      '-analyzeduration 5000000 -probesize 5000000 -fpsprobesize 0'
    );
    expect(line).toContain('-vcodec copy -bsf:v dump_extra=freq=keyframe');
    expect(child.stdin.writableEnded).toBe(true);
    expect(child.input).toBe('v=0');
    expect(proxyServer.forward).toHaveBeenCalledOnce();
  });

  it('maps audio only when the camera sends some', async () => {
    const silent = primeWebRtc(true);
    await silent.internals.startStream('s1', VIDEO, AUDIO);
    expect(spawned.calls[0].args).not.toContain('0:a:0?');

    const talking = primeWebRtc(true, { hasAudio: true });
    await talking.internals.startStream('s1', VIDEO, AUDIO);
    expect(spawned.calls[1].args).toContain('0:a:0?');
    expect(spawned.calls[1].args.join(' ')).toContain('-c:a libopus -i pipe:0');
  });

  it("ends the view, without a retry, at Blink's time limit", async () => {
    const { internals, proxyServer } = primeWebRtc(false);
    const forceStop = vi.fn();
    Object.assign(internals, { forceStop });
    await internals.startStream('s1', VIDEO, AUDIO);
    proxyServer.onEnded!('closed by Blink', true);
    expect(forceStop).toHaveBeenCalledWith('s1');
    expect(internals.retryStream).not.toHaveBeenCalled();
  });

  it('retries a stream that ended before HomeKit started it', async () => {
    const { internals, proxyServer } = primeWebRtc(false, { isAlive: false });
    await internals.startStream('s1', VIDEO, AUDIO);
    expect(spawned.calls[0].child.kill).toHaveBeenCalledWith('SIGKILL');
    expect(internals.retryStream).toHaveBeenCalledOnce();
    expect(proxyServer.forward).not.toHaveBeenCalled();
  });

  it('retries an ended stream twice, then ends the view', async () => {
    const { internals, proxyServer } = primeWebRtc(false);
    await internals.startStream('s1', VIDEO, AUDIO);
    for (let i = 0; i < 3; i++) {
      proxyServer.onEnded!('closed by Blink', false);
    }
    expect(internals.retryStream).toHaveBeenCalledTimes(2);
    expect(
      internals.controller!.forceStopStreamingSession
    ).toHaveBeenCalledOnce();
    expect(proxyServer.stop).toHaveBeenCalledOnce();
  });

  it('counts one retry for an end reported during a retry', async () => {
    const { internals, proxyServer } = primeWebRtc(false);
    await internals.startStream('s1', VIDEO, AUDIO);
    internals.retryingSessions.add('s1');
    proxyServer.onEnded!('closed by Blink', false);
    expect(internals.retryStream).not.toHaveBeenCalled();
    expect(internals.streamRetries.has('s1')).toBe(false);
  });

  it.each([
    [null, 'SIGSEGV'],
    [null, 'SIGKILL'],
    [255, null],
  ])('retries when ffmpeg dies (%s, %s)', async (code, signal) => {
    const { internals } = primeWebRtc(false);
    await internals.startStream('s1', VIDEO, AUDIO);
    spawned.calls[0].child.emit('close', code, signal);
    expect(internals.retryStream).toHaveBeenCalledOnce();
  });

  it('does not retry an ffmpeg the delegate stopped', async () => {
    const { internals } = primeWebRtc(false);
    await internals.startStream('s1', VIDEO, AUDIO);
    internals.ongoingSessions.delete('s1');
    spawned.calls[0].child.emit('close', null, 'SIGKILL');
    expect(internals.retryStream).not.toHaveBeenCalled();
  });
});
