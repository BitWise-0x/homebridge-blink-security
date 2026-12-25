import { afterEach, describe, it, expect, vi } from 'vitest';
import { BlinkCamera } from '../index.js';
import { LOCAL_STORAGE_SOURCE } from '../localStorage.js';
import type { HomescreenCamera } from '../base.js';
import { BlinkHttpError } from '../../lib/client.js';

type Blink = ConstructorParameters<typeof BlinkCamera>[1];

function makeCamera(type: string, isOwlDevice = false): BlinkCamera {
  const data: HomescreenCamera = {
    id: 915774,
    network_id: 682119,
    name: 'Floodlight',
    serial: 'TEST0001',
    fw_version: '1.0.0',
    type,
    enabled: true,
    thumbnail: '',
    status: 'online',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
  return new BlinkCamera(data, {} as Blink, isOwlDevice);
}

describe('BlinkCamera device-type classification', () => {
  // Regressions for issues #40 (superior/Wired Floodlight) and #51
  // (chickadee/Mini 2K+): owl-family devices must route motion enable through
  // the owl config endpoint rather than the legacy camera path, which 404s.
  // Membership in the homescreen `owls` array is the ONLY signal for that
  // routing — every one of these models is delivered in that array.
  it('treats owl-array members as minis regardless of codename', () => {
    expect(makeCamera('superior', true).isCameraMini).toBe(true);
    expect(makeCamera('owl', true).isCameraMini).toBe(true);
    expect(makeCamera('hawk', true).isCameraMini).toBe(true);
    expect(makeCamera('chickadee', true).isCameraMini).toBe(true);
  });

  // A brand-new hardware revision reports an unrecognized bird codename. It
  // must still route correctly on array membership alone — this is what
  // stopped #40/#51 from recurring for every future model.
  it('treats any owl-array member as a mini, even with an unknown codename', () => {
    expect(makeCamera('somefuturebird', true).isCameraMini).toBe(true);
  });

  it('does not treat a regular camera as a mini', () => {
    expect(makeCamera('camera').isCameraMini).toBe(false);
  });

  // The inverse of the #40/#51 lesson: a hardcoded codename must never
  // override the authoritative array. If Blink ever ships a known owl
  // codename in the plain `cameras` array, routing it to owl endpoints
  // would 404 exactly the way the original bug did.
  it('does not force a known codename onto owl endpoints outside the owls array', () => {
    expect(makeCamera('superior', false).isCameraMini).toBe(false);
    expect(makeCamera('chickadee', false).isCameraMini).toBe(false);
  });

  it('does not treat an unknown codename as a mini unless it is an owl-array member', () => {
    expect(makeCamera('catalina', false).isCameraMini).toBe(false);
  });
});

describe('BlinkCamera.getMotionDetected with local storage events', () => {
  // Regression for issue #55: local-storage clips don't bump the homescreen
  // updated_at, so the staleness gate must also consider the local media
  // timestamp or manifest-sourced motion is silently suppressed.
  const staleIso = '2026-01-01T00:00:00Z';

  function makeArmedCamera(
    localMediaTimestamp: number,
    clipCreatedAt = localMediaTimestamp,
    armedAt = Date.now() - 60 * 60 * 1000,
    networkOverrides: { armed?: boolean; disarmedAt?: number } = {}
  ): {
    camera: BlinkCamera;
    getCameraLastMotion: ReturnType<typeof vi.fn>;
  } {
    const data: HomescreenCamera = {
      id: 42,
      network_id: 100,
      name: 'Front Door',
      serial: 'TEST0042',
      fw_version: '1.0.0',
      type: 'camera',
      enabled: true,
      thumbnail: '',
      status: 'online',
      created_at: staleIso,
      updated_at: staleIso,
    };
    const network = {
      armed: true,
      updatedAt: Date.parse(staleIso),
      armedAt,
      disarmedAt: 0,
      ...networkOverrides,
    };
    const getCameraLastMotion = vi.fn().mockResolvedValue({
      created_at: new Date(clipCreatedAt).toISOString(),
      source: LOCAL_STORAGE_SOURCE,
      device_id: 42,
      network_id: 100,
    });
    const blink = {
      networks: new Map([[100, network]]),
      getCameraLastMotion,
      getLocalMediaTimestamp: vi.fn().mockReturnValue(localMediaTimestamp),
      log: { debug: vi.fn() },
    } as unknown as Blink;
    return { camera: new BlinkCamera(data, blink), getCameraLastMotion };
  }

  it('fires for a fresh local clip despite a stale homescreen updated_at', async () => {
    const { camera } = makeArmedCamera(Date.now() - 5 * 1000);
    await expect(camera.getMotionDetected()).resolves.toBe(true);
  });

  it('does not fire for a local clip older than the trigger decay', async () => {
    const { camera } = makeArmedCamera(Date.now() - 10 * 60 * 1000);
    await expect(camera.getMotionDetected()).resolves.toBe(false);
  });

  // A clip's created_at is its recording START time; recording length plus
  // manifest lag plus poll cadence can put it past the 90s decay before the
  // plugin ever sees it. Freshness must follow discovery, not recording.
  it('fires for a just-discovered clip whose recording started long ago', async () => {
    const { camera } = makeArmedCamera(
      Date.now() - 5 * 1000, // discovered 5s ago
      Date.now() - 5 * 60 * 1000 // recording started 5 minutes ago
    );
    await expect(camera.getMotionDetected()).resolves.toBe(true);
  });

  // The homescreen's updated_at tracks device check-ins, not recordings, and
  // for battery cameras it can lag minutes behind a clip. Gating motion on it
  // dropped genuinely fresh events: the Blink app notified instantly while
  // HomeKit stayed silent.
  it('fires for a fresh clip even when the homescreen updated_at is stale', async () => {
    const { camera } = makeArmedCamera(
      0, // no local media
      Date.now() - 3 * 1000 // cloud clip recorded 3s ago
    );
    await expect(camera.getMotionDetected()).resolves.toBe(true);
  });

  // The armed gate must compare the EVENT time to the arm instant. Gating on
  // the current time is always satisfied once armed and suppresses nothing.
  it('does not fire for an event recorded well before the network was armed', async () => {
    // Discovered just now (so the decay window is open) but recorded long
    // before arming, and beyond the ARMED_DELAY grace period.
    const { camera } = makeArmedCamera(
      Date.now() - 5 * 1000,
      Date.now() - 5 * 1000,
      Date.now() + 10 * 60 * 1000
    );
    await expect(camera.getMotionDetected()).resolves.toBe(false);
  });

  it('fires for an event just inside the pre-arm grace window', async () => {
    const armedAt = Date.now();
    const { camera } = makeArmedCamera(
      armedAt - 10 * 1000,
      armedAt - 10 * 1000,
      armedAt
    );
    await expect(camera.getMotionDetected()).resolves.toBe(true);
  });

  // Recording plus upload takes longer than a quick arm/trigger/disarm
  // cycle, so a clip recorded while armed routinely surfaces only after the
  // disarm. The Blink app notifies for those; suppressing them on the
  // current armed state alone silently lost the event.
  describe('clips surfacing after a disarm', () => {
    it('fires for a clip recorded while armed that surfaced after disarm', async () => {
      const now = Date.now();
      const { camera } = makeArmedCamera(0, now - 20 * 1000, now - 60 * 1000, {
        armed: false,
        disarmedAt: now - 10 * 1000,
      });
      await expect(camera.getMotionDetected()).resolves.toBe(true);
    });

    // Local-storage clips take the longest to surface (manifest lag on top
    // of recording), so their discovery is routinely post-disarm. The
    // disarm bound must compare the RECORDING time; the discovery time is
    // after the disarm by definition here.
    it('fires for a local clip recorded while armed but discovered after disarm', async () => {
      const now = Date.now();
      const { camera } = makeArmedCamera(
        now - 5 * 1000, // discovered post-disarm
        now - 30 * 1000, // recorded while armed
        now - 60 * 1000,
        { armed: false, disarmedAt: now - 10 * 1000 }
      );
      await expect(camera.getMotionDetected()).resolves.toBe(true);
    });

    it('does not fire for a clip recorded after the disarm', async () => {
      const now = Date.now();
      const { camera } = makeArmedCamera(0, now - 5 * 1000, now - 60 * 1000, {
        armed: false,
        disarmedAt: now - 10 * 1000,
      });
      await expect(camera.getMotionDetected()).resolves.toBe(false);
    });

    it('does not fire while disarmed when no disarm instant was recorded', async () => {
      const { camera } = makeArmedCamera(0, Date.now() - 5 * 1000, 0, {
        armed: false,
        disarmedAt: 0,
      });
      await expect(camera.getMotionDetected()).resolves.toBe(false);
    });

    it('does not fire for a pre-disarm clip once the decay window closes', async () => {
      const now = Date.now();
      const { camera } = makeArmedCamera(
        0,
        now - 10 * 60 * 1000,
        now - 20 * 60 * 1000,
        { armed: false, disarmedAt: now - 9 * 60 * 1000 }
      );
      await expect(camera.getMotionDetected()).resolves.toBe(false);
    });
  });
});

describe('BlinkCamera.getMotionDetected with motion pushes', () => {
  function makePushCamera(
    network: { armed: boolean; armedAt: number; disarmedAt: number },
    clip?: string
  ): { camera: BlinkCamera; onMotion: ReturnType<typeof vi.fn> } {
    const data: HomescreenCamera = {
      id: 42,
      network_id: 100,
      name: 'Front Door',
      serial: 'TEST0042',
      fw_version: '1.0.0',
      type: 'camera',
      enabled: true,
      thumbnail: '',
      status: 'online',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    const blink = {
      networks: new Map([[100, network]]),
      getCameraLastMotion: vi
        .fn()
        .mockResolvedValue(
          clip
            ? { created_at: clip, device_id: 42, network_id: 100 }
            : undefined
        ),
      getLocalMediaTimestamp: vi.fn().mockReturnValue(0),
      log: { debug: vi.fn() },
    } as unknown as Blink;
    const camera = new BlinkCamera(data, blink);
    const onMotion = vi.fn();
    camera.onMotion = onMotion;
    return { camera, onMotion };
  }

  const armed = () => ({
    armed: true,
    armedAt: Date.now() - 60 * 60 * 1000,
    disarmedAt: 0,
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('fires for a push before any clip has uploaded', async () => {
    const { camera, onMotion } = makePushCamera(armed());
    expect(camera.notifyMotion(Date.now() - 2000)).toBe(true);
    expect(onMotion).toHaveBeenCalledTimes(1);
    await expect(camera.getMotionDetected()).resolves.toBe(true);
  });

  it('keeps firing when an older clip is the newest media', async () => {
    const { camera } = makePushCamera(
      armed(),
      new Date(Date.now() - 10 * 60 * 1000).toISOString()
    );
    camera.notifyMotion();
    await expect(camera.getMotionDetected()).resolves.toBe(true);
  });

  it('ignores a stale push', () => {
    const { camera, onMotion } = makePushCamera(armed());
    expect(camera.notifyMotion(Date.now() - 10 * 60 * 1000)).toBe(false);
    expect(onMotion).not.toHaveBeenCalled();
  });

  it('stops firing once the decay window closes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { camera } = makePushCamera(armed());
    camera.notifyMotion();
    vi.setSystemTime(Date.now() + 91 * 1000);
    await expect(camera.getMotionDetected()).resolves.toBe(false);
  });

  it('does not hold motion on for a push stamped in the future', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { camera } = makePushCamera(armed());
    camera.notifyMotion(Date.now() + 24 * 60 * 60 * 1000);
    vi.setSystemTime(Date.now() + 91 * 1000);
    await expect(camera.getMotionDetected()).resolves.toBe(false);
  });

  it('does not fire for a delayed push that predates arming', async () => {
    const { camera } = makePushCamera({
      armed: true,
      armedAt: Date.now() - 5 * 1000,
      disarmedAt: 0,
    });
    expect(camera.notifyMotion(Date.now() - 80 * 1000)).toBe(true);
    await expect(camera.getMotionDetected()).resolves.toBe(false);
  });

  it('fires for motion before a disarm that the push reports after it', async () => {
    const now = Date.now();
    const { camera } = makePushCamera({
      armed: false,
      armedAt: now - 60 * 1000,
      disarmedAt: now - 1000,
    });
    camera.notifyMotion(now - 3000);
    await expect(camera.getMotionDetected()).resolves.toBe(true);
  });

  it('keeps the newer push when an older one arrives late', async () => {
    const { camera } = makePushCamera({
      armed: true,
      armedAt: Date.now() - 5 * 1000,
      disarmedAt: 0,
    });
    camera.notifyMotion(Date.now() - 1000);
    camera.notifyMotion(Date.now() - 80 * 1000);
    await expect(camera.getMotionDetected()).resolves.toBe(true);
  });

  it('does not fire while disarmed', async () => {
    const { camera } = makePushCamera({
      armed: false,
      armedAt: 0,
      disarmedAt: 0,
    });
    camera.notifyMotion();
    await expect(camera.getMotionDetected()).resolves.toBe(false);
  });

  it('does not fire for a push received after the disarm', async () => {
    const now = Date.now();
    const { camera } = makePushCamera({
      armed: false,
      armedAt: now - 60 * 1000,
      disarmedAt: now - 10 * 1000,
    });
    camera.notifyMotion();
    await expect(camera.getMotionDetected()).resolves.toBe(false);
  });

  it('fires for a push received while armed after a quick disarm', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const network = armed();
    const { camera } = makePushCamera(network);
    camera.notifyMotion();
    vi.setSystemTime(Date.now() + 5 * 1000);
    network.armed = false;
    network.disarmedAt = Date.now() - 1000;
    await expect(camera.getMotionDetected()).resolves.toBe(true);
  });
});

describe('BlinkCamera.getThumbnail', () => {
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

  function makeThumbCamera(thumbnail: string): {
    camera: BlinkCamera;
    getBinary: ReturnType<typeof vi.fn>;
  } {
    const data: HomescreenCamera = {
      id: 42,
      network_id: 100,
      name: 'Patio',
      serial: 'TEST0042',
      fw_version: '1.0.0',
      type: 'xt',
      enabled: true,
      thumbnail,
      status: 'online',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    const getBinary = vi.fn();
    const blink = {
      api: { getBinary },
      log: { debug: vi.fn() },
    } as unknown as Blink;
    return { camera: new BlinkCamera(data, blink), getBinary };
  }

  function nextUrl(camera: BlinkCamera, url: string): void {
    camera.data = { ...camera.data, thumbnail: url };
  }

  it('serves and caches a fetched JPEG', async () => {
    const { camera, getBinary } = makeThumbCamera('/thumb.jpg?ts=1');
    getBinary.mockResolvedValue(JPEG);
    await expect(camera.getThumbnail()).resolves.toBe(JPEG);
    await expect(camera.getThumbnail()).resolves.toBe(JPEG);
    expect(getBinary).toHaveBeenCalledOnce();
  });

  // Regression for issue #84: right after a capture, Blink can publish the
  // new thumbnail URL before it serves the image there. Whatever comes back
  // instead must not replace the last good image in the Home app.
  it('keeps the last good image when a new URL fails to fetch', async () => {
    const { camera, getBinary } = makeThumbCamera('/thumb.jpg?ts=1');
    getBinary.mockResolvedValueOnce(JPEG);
    await camera.getThumbnail();

    nextUrl(camera, '/thumb.jpg?ts=2');
    getBinary.mockRejectedValueOnce(new Error('GET /thumb.jpg?ts=2 (404)'));
    await expect(camera.getThumbnail()).resolves.toBe(JPEG);
  });

  it('keeps the last good image when a new URL returns something other than a JPEG', async () => {
    const { camera, getBinary } = makeThumbCamera('/thumb.jpg?ts=1');
    getBinary.mockResolvedValueOnce(JPEG);
    await camera.getThumbnail();

    nextUrl(camera, '/thumb.jpg?ts=2');
    getBinary.mockResolvedValueOnce(Buffer.from('{"message":"not ready"}'));
    await expect(camera.getThumbnail()).resolves.toBe(JPEG);
    getBinary.mockResolvedValueOnce(Buffer.alloc(0));
    await expect(camera.getThumbnail()).resolves.toBe(JPEG);
  });

  it('retries a URL that returned a bad body instead of caching it', async () => {
    const { camera, getBinary } = makeThumbCamera('/thumb.jpg?ts=2');
    const fresh = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x20]);
    getBinary.mockResolvedValueOnce(Buffer.alloc(0));
    getBinary.mockResolvedValueOnce(fresh);
    await expect(camera.getThumbnail()).resolves.toBeUndefined();
    await expect(camera.getThumbnail()).resolves.toBe(fresh);
  });

  it('keeps the last good image after the thumbnail cache is cleared', async () => {
    const { camera, getBinary } = makeThumbCamera('/thumb.jpg?ts=1');
    getBinary.mockResolvedValueOnce(JPEG);
    await camera.getThumbnail();
    camera.clearThumbnailCache();

    getBinary.mockRejectedValueOnce(new Error('GET /thumb.jpg?ts=1 (404)'));
    await expect(camera.getThumbnail()).resolves.toBe(JPEG);
    // The 404 blanked the URL until the next poll; still the last good image.
    await expect(camera.getThumbnail()).resolves.toBe(JPEG);
  });

  it('serves nothing in privacy mode, even with a last good image', async () => {
    const { camera, getBinary } = makeThumbCamera('/thumb.jpg?ts=1');
    getBinary.mockResolvedValueOnce(JPEG);
    await camera.getThumbnail();
    camera.privacyMode = true;
    await expect(camera.getThumbnail()).resolves.toBeUndefined();
  });
});

describe('BlinkCamera.getLiveViewURL', () => {
  function makeLiveCamera(response: unknown) {
    const log = { debug: vi.fn(), warn: vi.fn() };
    const blink = {
      getCameraLiveView: vi.fn().mockResolvedValue(response),
      log,
    } as unknown as Blink;
    const camera = new BlinkCamera(
      {
        id: 42,
        network_id: 100,
        name: 'Pan-Tilt',
        serial: 'TEST0042',
        fw_version: '1.0.0',
        type: 'dunlin',
        enabled: true,
        thumbnail: '',
        status: 'online',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      blink,
      true
    );
    return { camera, log };
  }

  it("keeps only the latest answer's liveview token", async () => {
    const { camera } = makeLiveCamera({
      server: 'immis://h/x',
      liveview_token: 'tok123',
    });
    await camera.getLiveViewURL();
    expect(camera.liveViewToken).toBe('tok123');

    const blink = camera.blink as unknown as {
      getCameraLiveView: ReturnType<typeof vi.fn>;
    };
    blink.getCameraLiveView.mockResolvedValue({ server: 'immis://h/y' });
    await camera.getLiveViewURL();
    expect(camera.liveViewToken).toBeUndefined();
  });

  it("keeps the answer's session duration", async () => {
    const { camera } = makeLiveCamera({ server: 'immis://h/x', duration: 300 });
    await camera.getLiveViewURL();
    expect(camera.liveViewDuration).toBe(300);
  });

  it('returns the stream address', async () => {
    const { camera, log } = makeLiveCamera({ server: 'immis://h/x' });
    await expect(camera.getLiveViewURL()).resolves.toBe('immis://h/x');
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("logs Blink's reason when it answers without a stream", async () => {
    const { camera, log } = makeLiveCamera({
      message: 'Mini is offline',
      code: 1929,
    });
    await expect(camera.getLiveViewURL()).resolves.toBeUndefined();
    expect(log.warn).toHaveBeenCalledWith(
      'Blink Pan-Tilt - LiveView refused by Blink: Mini is offline, code 1929'
    );
  });
});

describe('BlinkCamera.webRtcEndpoint', () => {
  const refusal = (code?: number) =>
    new BlinkHttpError('POST /liveview (409)', 409, '', code);

  function makeRingCamera(ringDeviceId?: number) {
    const getSignallingEndpoint = vi.fn(async (deviceId: number) => ({
      url: 'wss://signalling.example/ws',
      headers: {},
      deviceId,
    }));
    const camera = makeCamera('dunlin', true);
    camera.data.ring_device_id = ringDeviceId;
    Object.assign(camera.blink, { api: { getSignallingEndpoint } });
    return { camera, getSignallingEndpoint };
  }

  it('remembers a WebRTC camera in its context', () => {
    const { camera } = makeRingCamera(4711);
    expect(camera.prefersWebRtc).toBe(false);
    camera.prefersWebRtc = true;
    expect(camera.context.webRtc).toBe(true);

    const { camera: restored } = makeRingCamera(4711);
    restored.context = { webRtc: true };
    expect(restored.prefersWebRtc).toBe(true);
  });

  it('prefers no WebRTC without a Ring ID', () => {
    const { camera } = makeRingCamera(undefined);
    camera.prefersWebRtc = true;
    expect(camera.prefersWebRtc).toBe(false);
  });

  it("signals to the camera's Ring ID when Blink calls it offline", async () => {
    const { camera } = makeRingCamera(4711);
    await expect(camera.webRtcEndpoint(refusal(1929))).resolves.toMatchObject({
      deviceId: 4711,
    });
  });

  it.each([
    ['another refusal', 4711, refusal(307)],
    ['a refusal without a code', 4711, refusal()],
    ['a network error', 4711, new Error('timeout')],
    ['a camera without a Ring ID', undefined, refusal(1929)],
    ['a camera that is offline', 4711, refusal(1929), 'offline'],
  ])(
    'does not signal for %s',
    async (_case, ringDeviceId, err, status = 'online') => {
      const { camera, getSignallingEndpoint } = makeRingCamera(ringDeviceId);
      camera.data.status = status;
      await expect(camera.webRtcEndpoint(err)).resolves.toBeUndefined();
      expect(getSignallingEndpoint).not.toHaveBeenCalled();
    }
  );
});
