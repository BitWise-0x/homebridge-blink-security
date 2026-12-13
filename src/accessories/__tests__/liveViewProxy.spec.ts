import { describe, it, expect, vi, beforeEach } from 'vitest';

const proxies = vi.hoisted(() => ({
  started: [] as string[],
  stopped: 0,
  onStart: undefined as (() => void) | undefined,
}));

vi.mock('../../lib/proxy.js', () => {
  class ImmiTunnel {
    start = vi.fn(async () => {
      proxies.started.push('immi');
    });

    stop = vi.fn().mockResolvedValue(undefined);
  }
  class RtspToH264Proxy {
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

import { BlinkCameraDelegate } from '../cameraDelegate.js';
import type { BlinkCamera } from '../../devices/camera.js';
import type { HAP, Logger } from 'homebridge';

interface Internals {
  proxySessions: Map<string, { isImmi?: boolean; isRtsp?: boolean }>;
  sessionInfoCache: Map<string, unknown>;
  openLiveViewProxy: (url: string) => Promise<unknown>;
  retryStream: (id: string, v: unknown, a: unknown) => Promise<void>;
  startStream: (id: string, v: unknown, a: unknown) => Promise<void>;
  controller?: { forceStopStreamingSession: ReturnType<typeof vi.fn> };
  destroyed: boolean;
}

function makeDelegate(liveViewURL?: string) {
  const camera = {
    name: 'Closet',
    getLiveViewURL: vi.fn().mockResolvedValue(liveViewURL),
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
  return { internals, log };
}

describe('BlinkCameraDelegate live view proxies', () => {
  beforeEach(() => {
    proxies.started = [];
    proxies.stopped = 0;
    proxies.onStart = undefined;
  });

  it('opens an IMMI tunnel for an immis URL', async () => {
    const { internals } = makeDelegate();
    const proxy = await internals.openLiveViewProxy(
      'immis://relay.example:443/CONN__IMDS_SERIAL0123456789?client_id=7'
    );
    expect(proxy).toMatchObject({ isImmi: true, host: 'relay.example' });
    expect(proxies.started).toEqual(['immi']);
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
    proxies.onStart = undefined;
  });

  it('opens nothing when HomeKit already stopped the session', async () => {
    const { internals } = makeDelegate('rtsps://relay.example:443/stream');

    await internals.retryStream('s1', {}, {});

    expect(proxies.started).toEqual([]);
    expect(internals.proxySessions.has('s1')).toBe(false);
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
    proxies.onStart = undefined;
  });

  function prepare(liveViewURL: string | undefined) {
    const getThumbnail = vi.fn().mockResolvedValue(Buffer.from('jpeg'));
    const camera = {
      name: 'Closet',
      getThumbnail,
      getLiveViewURL: vi.fn(async () => {
        internals.destroyed = true;
        return liveViewURL;
      }),
    } as unknown as BlinkCamera;
    const log = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    } as unknown as Logger;
    const hap = {
      CameraController: { generateSynchronisationSource: () => 1 },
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
    const key = Buffer.alloc(16);
    const request = {
      sessionID: 's1',
      addressVersion: 'ipv6',
      targetAddress: '::1',
      video: { port: 1, srtpCryptoSuite: 0, srtp_key: key, srtp_salt: key },
      audio: { port: 2, srtpCryptoSuite: 0, srtp_key: key, srtp_salt: key },
    };
    const callback = vi.fn();
    const run = () =>
      delegate.prepareStream(request as never, callback as never);
    return { internals, getThumbnail, callback, run };
  }

  it('stops a proxy that opened after the accessory was torn down', async () => {
    const { internals, callback, run } = prepare(
      'rtsps://relay.example:443/stream'
    );
    await run();
    expect(proxies.stopped).toBe(1);
    expect(internals.proxySessions.get('s1')).toEqual({ path: undefined });
    expect(callback).toHaveBeenCalledOnce();
  });

  it('writes no snapshot fallback after the accessory was torn down', async () => {
    const { getThumbnail, callback, run } = prepare(undefined);
    await run();
    expect(getThumbnail).not.toHaveBeenCalled();
    expect(callback).toHaveBeenCalledOnce();
  });
});
