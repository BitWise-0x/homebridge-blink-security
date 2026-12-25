import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const proxies = vi.hoisted(() => ({
  started: [] as string[],
  stopped: 0,
  ports: [] as number[],
  clientIds: [] as number[],
  tokens: [] as string[],
  onStart: undefined as (() => void) | undefined,
}));

vi.mock('../../lib/proxy.js', () => {
  class ImmiTunnel {
    constructor(...args: unknown[]) {
      proxies.ports.push(args[3] as number);
      proxies.clientIds.push(args[4] as number);
      proxies.tokens.push(args[7] as string);
    }

    start = vi.fn(async () => {
      proxies.started.push('immi');
    });

    stop = vi.fn().mockResolvedValue(undefined);
  }
  class RtspToH264Proxy {
    constructor(...args: unknown[]) {
      proxies.ports.push(args[4] as number);
    }

    start = vi.fn(async () => {
      proxies.started.push('rtsp');
      proxies.onStart?.();
    });

    stop = vi.fn(async () => {
      proxies.stopped++;
    });
  }
  return { ImmiTunnel, RtspToH264Proxy };
});

vi.mock('@homebridge/camera-utils', () => ({
  getDefaultIpAddress: vi.fn(),
  reservePorts: vi.fn().mockResolvedValue([50000]),
}));

vi.mock('../../lib/utils.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../lib/utils.js')>()),
  sleep: vi.fn().mockResolvedValue(undefined),
}));

const webRtc = vi.hoisted(() => ({
  streams: [] as {
    stop: ReturnType<typeof vi.fn>;
    options: { audio: boolean };
    endedAt?: number;
  }[],
  fail: false,
  failures: [] as string[],
  failCode: 27,
  hang: false,
}));

vi.mock('../../lib/webrtc.js', () => ({
  WebRtcStream: class {
    private abort?: (err: Error) => void;
    endedAt?: number;

    stop = vi.fn(async () => {
      this.endedAt = Date.now();
      this.abort?.(new Error('stopped'));
    });

    constructor(
      readonly endpoint: unknown,
      readonly options: { audio: boolean }
    ) {
      webRtc.streams.push(this);
    }

    async start(): Promise<void> {
      const failure = webRtc.failures.shift();
      if (failure) {
        this.endedAt = Date.now();
        throw new Error(failure);
      }
      if (webRtc.fail) {
        this.endedAt = Date.now();
        throw new Error(`closed by Blink (code ${webRtc.failCode})`);
      }
      if (webRtc.hang) {
        await new Promise((_resolve, reject) => {
          this.abort = reject;
        });
      }
    }
  },
}));

import { BlinkCameraDelegate } from '../cameraDelegate.js';
import { sleep } from '../../lib/utils.js';
import type { BlinkCamera } from '../../devices/camera.js';
import { LIVE_VIEW_PENDING } from '../../devices/index.js';
import type { HAP, Logger } from 'homebridge';

interface Internals {
  proxySessions: Map<
    string,
    { isImmi?: boolean; isRtsp?: boolean; isWebRtc?: boolean }
  >;
  ongoingSessions: Map<string, unknown>;
  sessionInfoCache: Map<string, unknown>;
  sessionOpens: Map<string, Promise<void>>;
  streamStartTimes: Map<string, number>;
  openLiveViewProxy: (url: string) => Promise<unknown>;
  retryStream: (id: string, v: unknown, a: unknown) => Promise<void>;
  startStream: (id: string, v: unknown, a: unknown) => Promise<void>;
  stopStream: (id: string) => Promise<void>;
  forceStop: (id: string) => void;
  shutdown: () => Promise<void>;
  handleStreamRequest: (request: unknown, callback: unknown) => Promise<void>;
  openSessionSource: (id: string, placeholder: object) => Promise<void>;
  controller?: { forceStopStreamingSession: ReturnType<typeof vi.fn> };
  destroyed: boolean;
  webRtcViews: Set<unknown>;
}

const RMS_TEST_URL =
  'immis://1-2-3-4.123456789012.us-east-1.prod.rms.blink.amazon.dev:8560/CONN-ABCD__IMDS_123456789';

function makeDelegate(liveViewURL?: string, signals = false) {
  let prefersWebRtc = false;
  const camera = {
    get prefersWebRtc() {
      return prefersWebRtc && signals;
    },
    set prefersWebRtc(value: boolean) {
      prefersWebRtc = value;
    },
    signallingEndpoint: vi.fn().mockResolvedValue({
      url: 'wss://signalling.example/ws',
      headers: {},
      deviceId: 4711,
    }),
    name: 'Closet',
    getLiveViewURL: vi.fn().mockResolvedValue(liveViewURL),
    webRtcEndpoint: vi.fn().mockResolvedValue(undefined),
    getThumbnail: vi.fn().mockResolvedValue(undefined),
    cameraID: 7,
    blink: { liveViewStarted: vi.fn(), liveViewEnded: vi.fn() },
  } as unknown as BlinkCamera;
  const log = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  } as unknown as Logger;
  const delegate = new BlinkCameraDelegate(
    camera,
    log,
    {} as unknown as HAP,
    true,
    false,
    true
  );
  const internals = delegate as unknown as Internals;
  internals.startStream = vi.fn().mockResolvedValue(undefined);
  internals.controller = { forceStopStreamingSession: vi.fn() };
  return { internals, log, camera };
}

describe('BlinkCameraDelegate live view proxies', () => {
  beforeEach(() => {
    proxies.started = [];
    proxies.stopped = 0;
    proxies.ports = [];
    proxies.clientIds = [];
    proxies.tokens = [];
    proxies.onStart = undefined;
  });

  it('opens an IMMI tunnel for an immis URL', async () => {
    const { internals } = makeDelegate();
    const proxy = await internals.openLiveViewProxy(
      'immis://relay.example:443/CONN__IMDS_SERIAL0123456789?client_id=7'
    );
    expect(proxy).toMatchObject({ isImmi: true, host: 'relay.example' });
    expect(proxies.started).toEqual(['immi']);
    expect(proxies.ports).toEqual([443]);
  });

  it('connects to the port in the liveview URL', async () => {
    const { internals } = makeDelegate();
    await internals.openLiveViewProxy(
      'immis://relay.example:8560/CONN__IMDS_SERIAL0123456789?client_id=7'
    );
    await internals.openLiveViewProxy('rtsps://relay.example:8443/stream');
    await internals.openLiveViewProxy(
      'immis://relay.example/CONN__IMDS_SERIAL0123456789?client_id=7'
    );
    expect(proxies.ports).toEqual([8560, 8443, 443]);
  });

  it('sends client ID 0 when the immis URL has none', async () => {
    const { internals } = makeDelegate();
    await internals.openLiveViewProxy(
      'immis://relay.example:443/CONN__IMDS_SERIAL0123456789?client_id=7'
    );
    await internals.openLiveViewProxy(
      'immis://relay.example:8560/CONN__IMDS_SERIAL0123456789'
    );
    expect(proxies.clientIds).toEqual([7, 0]);
  });

  it("skips live view requests until the RMS relay's session ends", async () => {
    vi.useFakeTimers();
    try {
      const { internals, camera } = makeDelegate(RMS_TEST_URL);
      camera.liveViewDuration = 300;
      const open = async (id: string) => {
        const placeholder = {};
        internals.proxySessions.set(id, placeholder);
        await internals.openSessionSource(id, placeholder);
      };

      await open('s1');
      await open('s2');
      expect(camera.getLiveViewURL).toHaveBeenCalledOnce();

      vi.advanceTimersByTime(299_000);
      await open('s3');
      expect(camera.getLiveViewURL).toHaveBeenCalledOnce();

      vi.advanceTimersByTime(1_000);
      await open('s4');
      expect(camera.getLiveViewURL).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('serves the snapshot for an RMS relay without connecting', async () => {
    const { internals, log } = makeDelegate();
    const url = RMS_TEST_URL;
    await expect(internals.openLiveViewProxy(url)).resolves.toBeUndefined();
    await expect(internals.openLiveViewProxy(url)).resolves.toBeUndefined();
    expect(proxies.started).toEqual([]);
    expect(log.warn).toHaveBeenCalledOnce();
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining('RMS relay stream (not supported yet)')
    );
  });

  it('sends the liveview token from the latest answer', async () => {
    const { internals, camera } = makeDelegate();
    await internals.openLiveViewProxy(
      'immis://relay.example:8560/CONN__IMDS_SERIAL0123456789'
    );
    camera.liveViewToken = 'tok123';
    await internals.openLiveViewProxy(
      'immis://relay.example:8560/CONN__IMDS_SERIAL0123456789'
    );
    expect(proxies.tokens).toEqual(['', 'tok123']);
  });

  it('opens an RTSP proxy for an rtsps URL', async () => {
    const { internals } = makeDelegate();
    const proxy = await internals.openLiveViewProxy(
      'rtsps://relay.example:443/stream'
    );
    expect(proxy).toMatchObject({ isRtsp: true, host: 'relay.example' });
    expect(proxies.started).toEqual(['rtsp']);
  });

  it('falls back to the snapshot for any other stream type', async () => {
    const { internals, log } = makeDelegate();
    const proxy = await internals.openLiveViewProxy(
      'https://relay.example/stream.m3u8'
    );
    expect(proxy).toBeUndefined();
    expect(proxies.started).toEqual([]);
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining('unsupported stream type "https"')
    );
  });

  it('retries an RTSP stream through the same proxy setup', async () => {
    const { internals } = makeDelegate('rtsps://relay.example:443/stream');
    internals.sessionInfoCache.set('s1', {});

    await internals.retryStream('s1', {}, {});

    expect(internals.proxySessions.get('s1')).toMatchObject({ isRtsp: true });
    expect(internals.startStream).toHaveBeenCalledOnce();
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();
  });

  it('gives up a retry when Blink returns no usable stream', async () => {
    const { internals } = makeDelegate('https://relay.example/stream.m3u8');
    internals.sessionInfoCache.set('s1', {});

    await internals.retryStream('s1', {}, {});

    expect(internals.proxySessions.has('s1')).toBe(false);
    expect(internals.startStream).not.toHaveBeenCalled();
    expect(
      internals.controller!.forceStopStreamingSession
    ).toHaveBeenCalledWith('s1');
  });
});

describe('BlinkCameraDelegate stream retry ownership', () => {
  beforeEach(() => {
    proxies.started = [];
    proxies.stopped = 0;
    proxies.ports = [];
    proxies.clientIds = [];
    proxies.tokens = [];
    proxies.onStart = undefined;
  });

  it('opens nothing when HomeKit already stopped the session', async () => {
    const { internals, camera } = makeDelegate(
      'rtsps://relay.example:443/stream'
    );

    await internals.retryStream('s1', {}, {});

    expect(camera.getLiveViewURL).not.toHaveBeenCalled();
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();
    expect(proxies.started).toEqual([]);
    expect(internals.proxySessions.has('s1')).toBe(false);
  });

  it('reports the retried session as a running live view', async () => {
    const { internals, camera } = makeDelegate(
      'rtsps://relay.example:443/stream'
    );
    internals.sessionInfoCache.set('s1', {});

    await internals.retryStream('s1', {}, {});
    const blink = (
      camera as unknown as { blink: Record<string, ReturnType<typeof vi.fn>> }
    ).blink;
    expect(blink.liveViewStarted).toHaveBeenCalledWith('7:s1');

    await internals.stopStream('s1');
    expect(blink.liveViewEnded).toHaveBeenCalledOnce();
  });

  it('runs one retry at a time for a session', async () => {
    const { internals, camera } = makeDelegate(
      'rtsps://relay.example:443/stream'
    );
    internals.sessionInfoCache.set('s1', {});

    await Promise.all([
      internals.retryStream('s1', {}, {}),
      internals.retryStream('s1', {}, {}),
    ]);
    expect(camera.getLiveViewURL).toHaveBeenCalledOnce();
    expect(internals.startStream).toHaveBeenCalledOnce();

    await internals.retryStream('s1', {}, {});
    expect(camera.getLiveViewURL).toHaveBeenCalledTimes(2);
  });

  it('stops a proxy that opened while the session went away', async () => {
    const { internals } = makeDelegate('rtsps://relay.example:443/stream');
    internals.sessionInfoCache.set('s1', {});
    proxies.onStart = () => internals.sessionInfoCache.delete('s1');

    await internals.retryStream('s1', {}, {});

    expect(proxies.stopped).toBe(1);
    expect(internals.proxySessions.has('s1')).toBe(false);
    expect(internals.startStream).not.toHaveBeenCalled();
  });

  it('stops a proxy that opened while the accessory was torn down', async () => {
    const { internals } = makeDelegate('rtsps://relay.example:443/stream');
    internals.sessionInfoCache.set('s1', {});
    proxies.onStart = () => {
      internals.destroyed = true;
    };

    await internals.retryStream('s1', {}, {});

    expect(proxies.stopped).toBe(1);
    expect(internals.proxySessions.has('s1')).toBe(false);
  });

  it('serves the snapshot when the proxy cannot open', async () => {
    const { internals, log } = makeDelegate();
    proxies.onStart = () => {
      throw new Error('connect ECONNREFUSED');
    };

    await expect(
      internals.openLiveViewProxy('rtsps://relay.example:443/stream')
    ).resolves.toBeUndefined();
    expect(proxies.stopped).toBe(1);
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining(
        'could not open rtsps://relay.example:443: connect ECONNREFUSED'
      )
    );
  });
});

describe('BlinkCameraDelegate prepareStream teardown', () => {
  beforeEach(() => {
    proxies.started = [];
    proxies.stopped = 0;
    proxies.ports = [];
    proxies.clientIds = [];
    proxies.tokens = [];
    proxies.onStart = undefined;
  });

  function prepare(
    liveViewURL: string | undefined,
    getLiveViewURL?: () => Promise<string | undefined>
  ) {
    const getThumbnail = vi.fn().mockResolvedValue(Buffer.from('jpeg'));
    const blink = { liveViewStarted: vi.fn(), liveViewEnded: vi.fn() };
    const camera = {
      name: 'Closet',
      getThumbnail,
      cameraID: 7,
      blink,
      getLiveViewURL: vi.fn(
        getLiveViewURL ??
          (async () => {
            internals.destroyed = true;
            return liveViewURL;
          })
      ),
    } as unknown as BlinkCamera;
    const log = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    } as unknown as Logger;
    const hap = {
      CameraController: { generateSynchronisationSource: () => 1 },
      StreamRequestTypes: { START: 'start', RECONFIGURE: 'r', STOP: 's' },
    } as unknown as HAP;
    const delegate = new BlinkCameraDelegate(
      camera,
      log,
      hap,
      true,
      false,
      true
    );
    const internals = delegate as unknown as Internals;
    internals.controller = { forceStopStreamingSession: vi.fn() };
    const key = Buffer.alloc(16);
    const request = {
      sessionID: 's1',
      addressVersion: 'ipv6',
      targetAddress: '::1',
      video: { port: 1, srtpCryptoSuite: 0, srtp_key: key, srtp_salt: key },
      audio: { port: 2, srtpCryptoSuite: 0, srtp_key: key, srtp_salt: key },
    };
    const callback = vi.fn();
    const run = async () => {
      await delegate.prepareStream(request as never, callback as never);
      return { opening: internals.sessionOpens.get('s1') };
    };
    return { internals, getThumbnail, callback, run, log, blink, camera };
  }

  it('stops a proxy that opened after the accessory was torn down', async () => {
    const { internals, callback, run } = prepare(
      'rtsps://relay.example:443/stream'
    );
    await (
      await run()
    ).opening;
    expect(proxies.stopped).toBe(1);
    expect(internals.proxySessions.get('s1')).toEqual({ path: undefined });
    expect(callback).toHaveBeenCalledOnce();
  });

  it('writes no snapshot fallback after the accessory was torn down', async () => {
    const { getThumbnail, callback, run } = prepare(undefined);
    await (
      await run()
    ).opening;
    expect(getThumbnail).not.toHaveBeenCalled();
    expect(callback).toHaveBeenCalledOnce();
  });

  it('answers HomeKit before Blink returns the liveview', async () => {
    let answer!: (url: string) => void;
    const { internals, callback, run } = prepare(
      undefined,
      () => new Promise(resolve => (answer = resolve))
    );
    const { opening } = await run();
    expect(callback).toHaveBeenCalledOnce();
    expect(proxies.started).toEqual([]);

    answer('rtsps://relay.example:443/stream');
    await opening;
    expect(internals.proxySessions.get('s1')).toMatchObject({ isRtsp: true });
  });

  it('stops a proxy that opened after HomeKit stopped the session', async () => {
    let answer!: (url: string) => void;
    const { internals, log, run } = prepare(
      undefined,
      () => new Promise(resolve => (answer = resolve))
    );
    const { opening } = await run();
    const starting = internals.startStream('s1', {}, {});
    await internals.stopStream('s1');

    answer('rtsps://relay.example:443/stream');
    await opening;
    await starting;
    expect(proxies.started).toEqual(['rtsp']);
    expect(proxies.stopped).toBe(1);
    expect(internals.proxySessions.has('s1')).toBe(false);
    expect(
      internals.controller!.forceStopStreamingSession
    ).not.toHaveBeenCalled();
    expect(log.warn).not.toHaveBeenCalledWith(
      expect.stringContaining('No video source')
    );
  });

  it('reports a live view to Blink until it stops, owing a thumbnail', async () => {
    const { internals, run, blink, camera } = prepare(
      undefined,
      async () => 'rtsps://relay.example:443/stream'
    );
    await (
      await run()
    ).opening;
    expect(blink.liveViewStarted).toHaveBeenCalledWith(
      '7:s1',
      LIVE_VIEW_PENDING
    );
    expect(blink.liveViewEnded).not.toHaveBeenCalled();

    internals.startStream = vi.fn().mockResolvedValue(undefined);
    await internals.handleStreamRequest(
      { sessionID: 's1', type: 'start', video: {}, audio: {} },
      vi.fn()
    );
    expect(blink.liveViewStarted).toHaveBeenLastCalledWith('7:s1');

    await internals.stopStream('s1');
    expect(blink.liveViewEnded).toHaveBeenCalledWith('7:s1', camera);
    await internals.stopStream('s1');
    expect(blink.liveViewEnded).toHaveBeenCalledOnce();
  });

  it('reports the end of a session it stops itself', async () => {
    const { internals, run, blink } = prepare(
      undefined,
      async () => 'rtsps://relay.example:443/stream'
    );
    await (
      await run()
    ).opening;
    internals.forceStop('s1');
    internals.forceStop('s1');
    expect(
      internals.controller!.forceStopStreamingSession
    ).toHaveBeenCalledTimes(2);
    expect(blink.liveViewEnded).toHaveBeenCalledOnce();
    expect(blink.liveViewEnded).toHaveBeenCalledWith('7:s1');
  });

  it('reports the end of sessions still open at shutdown', async () => {
    const { internals, run, blink } = prepare(
      undefined,
      async () => 'rtsps://relay.example:443/stream'
    );
    await (
      await run()
    ).opening;
    await internals.shutdown();
    expect(blink.liveViewEnded).toHaveBeenCalledWith('7:s1');
    await internals.shutdown();
    expect(blink.liveViewEnded).toHaveBeenCalledOnce();
  });

  it('owes no thumbnail after a snapshot stream', async () => {
    const { internals, run, blink } = prepare(undefined, async () => undefined);
    await (
      await run()
    ).opening;
    await internals.stopStream('s1');
    expect(blink.liveViewEnded).toHaveBeenCalledWith('7:s1', undefined);
  });

  it('releases the session before awaiting its proxy stop', async () => {
    const { internals, run } = prepare(undefined, () => new Promise(() => {}));
    await run();
    const stopping = internals.stopStream('s1');
    expect(internals.proxySessions.has('s1')).toBe(false);
    await stopping;
  });
});

describe('BlinkCameraDelegate stream start', () => {
  it('answers HomeKit before the stream has started', async () => {
    const delegate = new BlinkCameraDelegate(
      { name: 'Closet' } as unknown as BlinkCamera,
      { debug: vi.fn() } as unknown as Logger,
      {
        StreamRequestTypes: { START: 'start', RECONFIGURE: 'r', STOP: 's' },
      } as unknown as HAP
    );
    const internals = delegate as unknown as Internals;
    internals.startStream = vi.fn(() => new Promise<void>(() => {}));
    const callback = vi.fn();

    void delegate.handleStreamRequest(
      { sessionID: 's1', type: 'start', video: {}, audio: {} } as never,
      callback as never
    );
    await Promise.resolve();

    expect(internals.startStream).toHaveBeenCalledOnce();
    expect(callback).toHaveBeenCalledOnce();
  });
});

describe('BlinkCameraDelegate WebRTC live view', () => {
  const refusal = new Error('POST /liveview (409)');

  function makeWebRtcDelegate() {
    const made = makeDelegate();
    const camera = made.camera as unknown as {
      getLiveViewURL: ReturnType<typeof vi.fn>;
      webRtcEndpoint: ReturnType<typeof vi.fn>;
      blink: Record<string, ReturnType<typeof vi.fn>>;
    };
    camera.getLiveViewURL.mockRejectedValue(refusal);
    camera.webRtcEndpoint.mockResolvedValue({
      url: 'wss://signalling.example/ws',
      headers: {},
      deviceId: 4711,
    });
    const open = async () => {
      const placeholder = {};
      made.internals.proxySessions.set('s1', placeholder);
      await made.internals.openSessionSource('s1', placeholder);
    };
    return { ...made, camera, open };
  }

  beforeEach(() => {
    webRtc.streams = [];
    webRtc.fail = false;
    webRtc.failures = [];
    webRtc.failCode = 27;
    webRtc.hang = false;
  });

  it('opens when Blink refuses the camera a stream address', async () => {
    const { internals, camera, log, open } = makeWebRtcDelegate();
    await open();
    expect(camera.webRtcEndpoint).toHaveBeenCalledWith(refusal);
    expect(internals.proxySessions.get('s1')).toMatchObject({
      isWebRtc: true,
      host: 'signalling.example',
    });
    expect(log.warn).not.toHaveBeenCalled();
  });

  it('serves the snapshot when the stream does not start', async () => {
    webRtc.fail = true;
    const { internals, log, open } = makeWebRtcDelegate();
    await open();
    expect(internals.proxySessions.get('s1')).toEqual({});
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining('closed by Blink (code 27)')
    );
  });

  describe('for a camera Blink moved to an RMS relay', () => {
    function makeRelayDelegate() {
      const made = makeDelegate(RMS_TEST_URL, true);
      made.camera.liveViewDuration = 300;
      const open = async () => {
        const placeholder = {};
        made.internals.proxySessions.set('s1', placeholder);
        await made.internals.openSessionSource('s1', placeholder);
        return made.internals.proxySessions.get('s1');
      };
      return { ...made, open };
    }

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('streams the next view over WebRTC, without a request', async () => {
      const { camera, log, open } = makeRelayDelegate();
      await expect(open()).resolves.toEqual({});
      expect(camera.prefersWebRtc).toBe(true);
      expect(log.warn).not.toHaveBeenCalled();

      await expect(open()).resolves.toMatchObject({ isWebRtc: true });
      expect(camera.getLiveViewURL).toHaveBeenCalledOnce();
    });

    it('keeps WebRTC while the unused relay session blocks it', async () => {
      const { camera, open } = makeRelayDelegate();
      await open();
      webRtc.fail = true;
      for (let i = 0; i < 5; i++) {
        await open();
      }
      expect(camera.prefersWebRtc).toBe(true);
      expect(camera.getLiveViewURL).toHaveBeenCalledOnce();
    });

    it('asks for a stream address again once WebRTC keeps failing', async () => {
      const { camera, open } = makeRelayDelegate();
      await open();
      vi.setSystemTime(Date.now() + 300_000);
      webRtc.fail = true;
      await open();
      await open();
      webRtc.fail = false;
      await open();
      webRtc.fail = true;
      await open();
      await open();
      expect(camera.prefersWebRtc).toBe(true);
      await open();
      expect(camera.prefersWebRtc).toBe(false);

      await open();
      expect(camera.getLiveViewURL).toHaveBeenCalledTimes(2);
    });

    it('keeps WebRTC while the camera is watched elsewhere', async () => {
      const { camera, open } = makeRelayDelegate();
      camera.prefersWebRtc = true;
      webRtc.fail = true;
      webRtc.failCode = 41;
      for (let i = 0; i < 4; i++) {
        await open();
      }
      expect(camera.prefersWebRtc).toBe(true);
      expect(camera.getLiveViewURL).not.toHaveBeenCalled();
    });

    describe('opened again right after a view', () => {
      const BUSY = 'closed by Blink (code 41, 307)';
      const UNANSWERED = 'WebRTC answer timed out after 12000ms';

      async function makeClosedView() {
        const made = makeRelayDelegate();
        made.camera.prefersWebRtc = true;
        vi.mocked(sleep).mockImplementation(async ms => {
          vi.setSystemTime(Date.now() + ms);
        });
        await made.open();
        await made.internals.stopStream('s1');
        webRtc.streams = [];
        return made;
      }

      afterEach(() => {
        vi.mocked(sleep).mockReset().mockResolvedValue(undefined);
      });

      it('waits for the camera to be free', async () => {
        const { camera, log, open } = await makeClosedView();
        vi.mocked(camera.signallingEndpoint).mockClear();
        webRtc.failures = [
          BUSY,
          UNANSWERED,
          'Opening handshake has timed out',
          BUSY,
        ];
        await expect(open()).resolves.toMatchObject({ isWebRtc: true });
        expect(webRtc.streams).toHaveLength(5);
        expect(camera.signallingEndpoint).toHaveBeenCalledTimes(5);
        expect(log.info).toHaveBeenCalledWith(
          expect.stringContaining('still busy')
        );
        expect(log.warn).not.toHaveBeenCalled();
      });

      it('shows the snapshot when it stays busy for 30 s', async () => {
        const { camera, log, open } = await makeClosedView();
        webRtc.fail = true;
        webRtc.failCode = 41;
        await expect(open()).resolves.toEqual({});
        expect(webRtc.streams).toHaveLength(21);
        expect(log.warn).toHaveBeenCalledWith(
          expect.stringContaining('code 41')
        );
        expect(camera.prefersWebRtc).toBe(true);
      });

      it('stops waiting when HomeKit stops the view', async () => {
        const { internals, camera, log, open } = await makeClosedView();
        vi.mocked(camera.signallingEndpoint).mockClear();
        webRtc.fail = true;
        webRtc.failCode = 41;
        vi.mocked(sleep).mockImplementation(async () => {
          internals.proxySessions.delete('s1');
        });
        await open();
        expect(webRtc.streams).toHaveLength(1);
        expect(camera.signallingEndpoint).toHaveBeenCalledOnce();
        expect(log.warn).not.toHaveBeenCalled();
      });

      it("reports Blink's refusal when the sign-in fails", async () => {
        const { camera, log, open } = await makeClosedView();
        const endpoint = await camera.signallingEndpoint();
        vi.mocked(camera.signallingEndpoint)
          .mockResolvedValueOnce(endpoint)
          .mockRejectedValueOnce(new Error('no token'));
        webRtc.failures = [BUSY];
        await expect(open()).resolves.toEqual({});
        expect(log.warn).toHaveBeenCalledWith(
          expect.stringContaining('code 41')
        );
      });

      it('waits for a view that ends while the next one opens', async () => {
        const made = makeRelayDelegate();
        made.camera.prefersWebRtc = true;
        await made.open();
        const [last] = webRtc.streams;
        webRtc.failures = [BUSY];
        made.camera.signallingEndpoint = vi.fn(async () => {
          last.endedAt = Date.now();
          return {
            url: 'wss://signalling.example/ws',
            headers: {},
            deviceId: 1,
          };
        });
        await expect(made.open()).resolves.toMatchObject({ isWebRtc: true });
        expect(webRtc.streams).toHaveLength(3);
      });

      it('waits for a view HomeKit stopped while it was opening', async () => {
        const made = makeRelayDelegate();
        made.camera.prefersWebRtc = true;
        webRtc.hang = true;
        const opening = made.open();
        await vi.waitFor(() => expect(webRtc.streams).toHaveLength(1));
        await made.internals.stopStream('s1');
        await opening;
        webRtc.hang = false;
        webRtc.failures = [BUSY];
        await expect(made.open()).resolves.toMatchObject({ isWebRtc: true });
        expect(webRtc.streams).toHaveLength(3);
      });

      it('does not wait after a view that was never answered', async () => {
        const { open } = makeRelayDelegate();
        webRtc.failures = [UNANSWERED, UNANSWERED];
        await open();
        await open();
        await open();
        expect(webRtc.streams).toHaveLength(2);
      });

      it('does not wait for any other failure', async () => {
        const { open } = await makeClosedView();
        webRtc.failures = ['the answer has no video'];
        await expect(open()).resolves.toEqual({});
        expect(webRtc.streams).toHaveLength(1);
      });

      it('does not wait once the last view is 30 s old', async () => {
        const { open } = await makeClosedView();
        vi.setSystemTime(Date.now() + 30_000);
        webRtc.failures = [BUSY];
        await expect(open()).resolves.toEqual({});
        // Nor does a refused view make the next one wait.
        webRtc.failures = [BUSY];
        await expect(open()).resolves.toEqual({});
        expect(webRtc.streams).toHaveLength(2);
      });

      it('forgets the views the camera has released', async () => {
        const { internals, open } = await makeClosedView();
        for (let i = 0; i < 5; i++) {
          vi.setSystemTime(Date.now() + 30_000);
          await open();
          await internals.stopStream('s1');
        }
        expect([...internals.webRtcViews]).toEqual(webRtc.streams.slice(-1));
      });
    });

    it('requests no liveview during the relay session', async () => {
      const { camera, open } = makeRelayDelegate();
      await open();
      vi.mocked(camera.signallingEndpoint).mockRejectedValue(new Error('no'));
      await open();
      expect(camera.getLiveViewURL).toHaveBeenCalledOnce();

      vi.setSystemTime(Date.now() + 300_000);
      await open();
      expect(camera.getLiveViewURL).toHaveBeenCalledTimes(2);
    });

    it('refreshes the thumbnail after a view', async () => {
      const { internals, camera, open } = makeRelayDelegate();
      camera.prefersWebRtc = true;
      await open();
      internals.streamStartTimes.set('s1', Date.now());
      await internals.stopStream('s1');
      expect(camera.blink.liveViewEnded).toHaveBeenCalledWith('7:s1', camera);
    });
  });

  it('reopens on retry', async () => {
    const { internals } = makeWebRtcDelegate();
    internals.sessionInfoCache.set('s1', {});
    await internals.retryStream('s1', {}, {});
    expect(internals.proxySessions.get('s1')).toMatchObject({ isWebRtc: true });
    expect(internals.startStream).toHaveBeenCalledOnce();
  });

  it.each(['stopStream', 'shutdown'] as const)(
    'aborts a stream that is still starting on %s',
    async end => {
      webRtc.hang = true;
      const { internals, log, open } = makeWebRtcDelegate();
      const opening = open();
      await vi.waitFor(() => expect(webRtc.streams).toHaveLength(1));

      await internals[end]('s1');
      await opening;

      expect(webRtc.streams[0].stop).toHaveBeenCalled();
      expect(internals.proxySessions.has('s1')).toBe(false);
      expect(log.warn).not.toHaveBeenCalled();
    }
  );

  it('aborts a retry that is still starting when HomeKit stops', async () => {
    webRtc.hang = true;
    const { internals, log } = makeWebRtcDelegate();
    internals.sessionInfoCache.set('s1', {});
    const retry = internals.retryStream('s1', {}, {});
    await vi.waitFor(() => expect(webRtc.streams).toHaveLength(1));

    await internals.stopStream('s1');
    await retry;

    expect(webRtc.streams[0].stop).toHaveBeenCalled();
    expect(internals.startStream).not.toHaveBeenCalled();
    expect(log.warn).not.toHaveBeenCalled();
  });

  it('signals nothing for a view stopped during the request', async () => {
    const { internals, camera, open } = makeWebRtcDelegate();
    camera.webRtcEndpoint.mockImplementation(async () => {
      await internals.stopStream('s1');
      return { url: 'wss://signalling.example/ws', headers: {}, deviceId: 1 };
    });
    await open();
    expect(webRtc.streams).toHaveLength(0);
  });

  it('stops the stream and its ffmpeg when the plugin ends the view', async () => {
    const { internals, open } = makeWebRtcDelegate();
    await open();
    const kill = vi.fn();
    internals.ongoingSessions.set('s1', { kill });
    internals.forceStop('s1');
    expect(webRtc.streams[0].stop).toHaveBeenCalledOnce();
    expect(kill).toHaveBeenCalledWith('SIGKILL');
    expect(internals.proxySessions.has('s1')).toBe(false);
  });

  it('asks for no thumbnail after a view, which Blink would refuse', async () => {
    const { internals, camera, open } = makeWebRtcDelegate();
    await open();
    await internals.stopStream('s1');
    expect(webRtc.streams[0].stop).toHaveBeenCalledOnce();
    expect(camera.blink.liveViewEnded).toHaveBeenCalledWith('7:s1', undefined);
  });
});

describe('BlinkCameraDelegate stop log', () => {
  function makeLoggingDelegate() {
    const log = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    } as unknown as Logger;
    const delegate = new BlinkCameraDelegate(
      { name: 'Closet' } as unknown as BlinkCamera,
      log,
      {} as unknown as HAP
    );
    return { internals: delegate as unknown as Internals, log };
  }

  it('logs the stop of a started stream with its length', async () => {
    const { internals, log } = makeLoggingDelegate();
    internals.streamStartTimes.set('s1', Date.now() - 4200);
    await internals.stopStream('s1');
    expect(log.info).toHaveBeenCalledWith(
      expect.stringMatching(/^Closet - LiveView STOP \(streamed 4\.\ds\)$/)
    );
  });

  it('logs no stop for a session that never started', async () => {
    const { internals, log } = makeLoggingDelegate();
    await internals.stopStream('s1');
    expect(log.info).not.toHaveBeenCalled();
  });
});
