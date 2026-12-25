import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../client.js', async importOriginal => {
  class MockBlinkClient {
    get = vi.fn();
    post = vi.fn();
    getUrl = vi.fn();
    getBinary = vi.fn();
    baseURL = 'https://rest-prod.immedia-semi.com';
  }
  return {
    ...(await importOriginal<typeof import('../client.js')>()),
    BlinkClient: MockBlinkClient,
  };
});

vi.mock('../utils.js', () => {
  class MockExponentialBackoff {
    private _attempt = 0;

    constructor(
      private baseMs = 1000,
      private maxMs = 120000,
      private factor = 2
    ) {}

    get delayMs() {
      return Math.min(
        this.baseMs * Math.pow(this.factor, this._attempt),
        this.maxMs
      );
    }

    async wait() {
      this._attempt++;
    }

    increment() {
      this._attempt++;
    }

    reset() {
      this._attempt = 0;
    }

    get attempt() {
      return this._attempt;
    }
  }
  return {
    sleep: vi.fn(() => Promise.resolve()),
    ExponentialBackoff: MockExponentialBackoff,
    logSafe: (text: string) => text,
  };
});

import { BlinkApi, MEDIA_REFUSED_STATUSES } from '../api.js';
import { BlinkHttpError } from '../client.js';
import type { BlinkAuthClient } from '../auth.js';
import type { Logger } from 'homebridge';

function makeAuthClient(): BlinkAuthClient {
  return {
    isAuthenticated: true,
    getAccessToken: vi.fn().mockResolvedValue('token'),
    refreshTokens: vi.fn(),
    session: {
      accountId: 123,
      regionHost: 'https://rest-prod.immedia-semi.com',
    },
  } as unknown as BlinkAuthClient;
}

function makeLogger(): Logger {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  } as unknown as Logger;
}

describe('BlinkApi', () => {
  let api: BlinkApi;
  let log: Logger;

  beforeEach(() => {
    vi.clearAllMocks();
    log = makeLogger();
    api = new BlinkApi(makeAuthClient(), log);
  });

  describe('lock', () => {
    it('deduplicates concurrent calls with same name', async () => {
      const fn = vi.fn(async () => {
        return 'result';
      });

      const [r1, r2] = await Promise.all([
        api.lock('test-lock', fn),
        api.lock('test-lock', fn),
      ]);

      expect(r1).toBe('result');
      expect(r2).toBe('result');
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it('runs different names independently', async () => {
      const fn1 = vi.fn(async () => 'a');
      const fn2 = vi.fn(async () => 'b');

      const [r1, r2] = await Promise.all([
        api.lock('lock-1', fn1),
        api.lock('lock-2', fn2),
      ]);

      expect(r1).toBe('a');
      expect(r2).toBe('b');
      expect(fn1).toHaveBeenCalledTimes(1);
      expect(fn2).toHaveBeenCalledTimes(1);
    });

    it('cleans up lock after completion', async () => {
      const fn = vi.fn(async () => 'result');
      await api.lock('test', fn);

      // Second call should execute again since lock was cleaned up
      await api.lock('test', fn);
      expect(fn).toHaveBeenCalledTimes(2);
    });
  });

  describe('command', () => {
    it('retries on busy 409', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      let callIdx = 0;
      const fn = vi.fn(async () => {
        callIdx++;
        if (callIdx === 1) {
          return { message: 'Device is busy' };
        }
        return { id: 42, command_id: 42 };
      });

      // Mock getCommand for commandWait
      mockGet.mockResolvedValue({ complete: true, status_msg: 'done' });

      const result = await api.command(100, fn, 60);
      expect(fn).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ complete: true, status_msg: 'done' });
    });

    it('does not retry a refusal whose reason mentions busy', async () => {
      const fn = vi.fn(async () => {
        throw new BlinkHttpError('POST /x (400)', 400, 'Camera busy');
      });

      const result = await api.command(100, fn, 60);
      expect(result).toBeUndefined();
      expect(fn).toHaveBeenCalledOnce();
    });

    it('propagates non-busy errors', async () => {
      const fn = vi.fn(async () => {
        throw new Error('404 Not Found');
      });

      const result = await api.command(100, fn, 60);
      expect(result).toBeUndefined();
    });
  });

  describe('commandWait', () => {
    it('polls getCommand until complete', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet
        .mockResolvedValueOnce({ complete: false })
        .mockResolvedValueOnce({ complete: false })
        .mockResolvedValueOnce({ complete: true, status_msg: 'done' });

      const result = await api.commandWait(100, 42, 30);
      expect(result).toEqual({ complete: true, status_msg: 'done' });
      expect(mockGet).toHaveBeenCalledTimes(3);
    });

    it('returns undefined for undefined commandID', async () => {
      const result = await api.commandWait(100, undefined, 30);
      expect(result).toBeUndefined();
    });

    it('times out and calls deleteCommand', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      const mockPost = api.client.post as ReturnType<typeof vi.fn>;

      // Always return incomplete
      mockGet.mockResolvedValue({ complete: false });
      mockPost.mockResolvedValue({});

      // Use a very short timeout
      const { sleep } = await import('../utils.js');

      // Mock Date.now to simulate time passing
      const realNow = Date.now;
      let mockTime = realNow();
      Date.now = vi.fn(() => mockTime);

      // After first getCommand + sleep, advance time past timeout
      (sleep as ReturnType<typeof vi.fn>).mockImplementation(async () => {
        mockTime += 60000; // advance 60s each sleep
      });

      await api.commandWait(100, 42, 1);
      expect(mockPost).toHaveBeenCalled(); // deleteCommand was called

      Date.now = realNow;
    });
  });

  describe('API method path templates', () => {
    it('getAccountHomescreen uses correct path', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockResolvedValue({ networks: [] });

      await api.getAccountHomescreen();
      expect(mockGet).toHaveBeenCalledWith(
        '/api/v4/accounts/{accountID}/homescreen',
        30
      );
    });

    it('armNetwork uses correct path', async () => {
      const mockPost = api.client.post as ReturnType<typeof vi.fn>;
      mockPost.mockResolvedValue({ id: 1 });

      await api.armNetwork(5);
      expect(mockPost).toHaveBeenCalledWith(
        '/api/v1/accounts/{accountID}/networks/5/state/arm'
      );
    });

    it('getCameraLiveView uses correct path', async () => {
      const mockPost = api.client.post as ReturnType<typeof vi.fn>;
      mockPost.mockResolvedValue({ server: 'rtsp://...' });

      await api.getCameraLiveView(10, 20);
      expect(mockPost).toHaveBeenCalledWith(
        '/api/v6/accounts/{accountID}/networks/10/cameras/20/liveview',
        { intent: 'liveview', motion_event_start_time: null }
      );
    });

    it('disarmNetwork uses correct path', async () => {
      const mockPost = api.client.post as ReturnType<typeof vi.fn>;
      mockPost.mockResolvedValue({ id: 1 });

      await api.disarmNetwork(7);
      expect(mockPost).toHaveBeenCalledWith(
        '/api/v1/accounts/{accountID}/networks/7/state/disarm'
      );
    });

    it('requestLocalStorageManifest uses correct path', async () => {
      const mockPost = api.client.post as ReturnType<typeof vi.fn>;
      mockPost.mockResolvedValue({ id: 1 });

      await api.requestLocalStorageManifest(10, 555);
      expect(mockPost).toHaveBeenCalledWith(
        '/api/v1/accounts/{accountID}/networks/10/sync_modules/555/local_storage/manifest/request'
      );
    });

    it('getLocalStorageManifest uses correct path and no cache', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockResolvedValue({ clips: [] });

      await api.getLocalStorageManifest(10, 555, 77);
      expect(mockGet).toHaveBeenCalledWith(
        '/api/v1/accounts/{accountID}/networks/10/sync_modules/555/local_storage/manifest/request/77',
        0
      );
    });
  });

  describe('getMediaChange', () => {
    const host = 'https://rest-prod.immedia-semi.com';

    it('reuses a refused media list for maxTTL', async () => {
      vi.useFakeTimers();
      try {
        const mockGet = api.client.get as ReturnType<typeof vi.fn>;
        mockGet.mockRejectedValue(new BlinkHttpError('refused', 403));

        await expect(api.getMediaChange(15)).rejects.toThrow('refused');
        await expect(api.getMediaChange(15)).rejects.toThrow('refused');
        expect(mockGet).toHaveBeenCalledOnce();

        vi.advanceTimersByTime(15_000);
        mockGet.mockResolvedValue({ media: [] });
        await expect(api.getMediaChange(15)).resolves.toMatchObject({
          media: [],
        });
        expect(mockGet).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it('re-requests a media list that failed for another reason', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockRejectedValue(new BlinkHttpError('down', 503));

      await expect(api.getMediaChange(15)).rejects.toThrow('down');
      await expect(api.getMediaChange(15)).rejects.toThrow('down');
      expect(mockGet).toHaveBeenCalledTimes(2);
    });

    function entry(fields: Record<string, unknown>) {
      return {
        id: 1,
        created_at: '2026-12-13T19:16:07+00:00',
        updated_at: '2026-12-13T19:16:07+00:00',
        device_id: 5,
        network_id: 7,
        device: 'owl',
        source: 'pir',
        ...fields,
      };
    }

    it('asks the v4 media list for the last 24 hours, stable per minute', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-13T19:16:42.123Z'));
      try {
        const mockGet = api.client.get as ReturnType<typeof vi.fn>;
        mockGet.mockResolvedValue({ media: [] });

        await api.getMediaChange(15);
        expect(mockGet).toHaveBeenCalledWith(
          '/api/v4/accounts/{accountID}/media?start_time=2026-12-12T19%3A16%3A00%2B0000',
          15,
          MEDIA_REFUSED_STATUSES
        );
      } finally {
        vi.useRealTimers();
      }
    });

    it('reduces URLs on the API host to their path', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockResolvedValue({
        media: [
          entry({
            thumbnail: `${host}/api/v2/accounts/1/media/9/thumbnail/contents`,
            media: `${host}/api/v2/accounts/1/media/9/video/contents`,
          }),
        ],
      });

      const res = await api.getMediaChange();
      expect(res.media[0].thumbnail).toBe(
        '/api/v2/accounts/1/media/9/thumbnail/contents'
      );
      expect(res.media[0].media).toBe(
        '/api/v2/accounts/1/media/9/video/contents'
      );
      expect(res.media[0].source).toBe('pir');
    });

    it('keeps the query of a URL on the API host', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockResolvedValue({
        media: [
          entry({ thumbnail: `${host}:443/api/v3/thumb.jpg?ts=1&ext=` }),
          entry({
            id: 2,
            thumbnail: `https://user@rest-prod.immedia-semi.com/a`,
          }),
        ],
      });

      const res = await api.getMediaChange();
      expect(res.media[0].thumbnail).toBe('/api/v3/thumb.jpg?ts=1&ext=');
      expect(res.media[1].thumbnail).toBe('/a');
    });

    it('keeps paths as they are', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockResolvedValue({
        media: [entry({ thumbnail: '/api/v3/media/thumb.jpg?ts=1' })],
      });

      const res = await api.getMediaChange();
      expect(res.media[0].thumbnail).toBe('/api/v3/media/thumb.jpg?ts=1');
      expect(res.media[0].media).toBeUndefined();
    });

    it('drops URLs that would send the token to another host', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockResolvedValue({
        media: [
          entry({
            thumbnail: 'https://elsewhere.example.com/thumb.jpg',
            media: '//elsewhere.example.com/clip.mp4',
          }),
          entry({
            id: 2,
            thumbnail: 'http://rest-prod.immedia-semi.com/thumb.jpg',
            media: 'not a url',
          }),
          entry({
            id: 3,
            thumbnail: `${host}:8443/thumb.jpg`,
            media: 42,
          }),
        ],
      });

      const res = await api.getMediaChange();
      expect(res.media).toHaveLength(3);
      for (const m of res.media) {
        expect(m.thumbnail).toBe('');
        expect(m.media).toBeUndefined();
      }
    });

    it('logs each ignored media host once', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockResolvedValue({
        media: [
          entry({ thumbnail: 'https://cdn.example.com/a.jpg' }),
          entry({ id: 2, thumbnail: 'https://cdn.example.com/b.jpg' }),
        ],
      });

      await api.getMediaChange();
      await api.getMediaChange();
      const lines = (log.debug as ReturnType<typeof vi.fn>).mock.calls.filter(
        ([line]) =>
          String(line).startsWith('Media URL on cdn.example.com ignored')
      );
      expect(lines).toHaveLength(1);
    });

    it('skips entries that are not objects', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockResolvedValue({ media: [null, 'x', entry({})] });

      const res = await api.getMediaChange();
      expect(res.media).toHaveLength(1);
    });

    it('answers an empty list when Blink sends no media array', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockResolvedValue({});

      const res = await api.getMediaChange();
      expect(res.media).toEqual([]);
    });
  });

  describe('updateNetworkLvSave fallback', () => {
    it('tries 3 endpoints and succeeds on last', async () => {
      const mockPost = api.client.post as ReturnType<typeof vi.fn>;
      mockPost
        .mockRejectedValueOnce(new Error('fail 1'))
        .mockRejectedValueOnce(new Error('fail 2'))
        .mockResolvedValueOnce({ id: 1 });

      const result = await api.updateNetworkLvSave(5, true);
      expect(result).toEqual({ id: 1 });
      expect(mockPost).toHaveBeenCalledTimes(3);
    });

    it('throws after all 3 attempts fail', async () => {
      const mockPost = api.client.post as ReturnType<typeof vi.fn>;
      mockPost
        .mockRejectedValueOnce(new Error('fail 1'))
        .mockRejectedValueOnce(new Error('fail 2'))
        .mockRejectedValueOnce(new Error('fail 3'));

      await expect(api.updateNetworkLvSave(5, true)).rejects.toThrow(
        'Failed to update lv_save'
      );
    });

    it('returns on first successful attempt', async () => {
      const mockPost = api.client.post as ReturnType<typeof vi.fn>;
      mockPost.mockResolvedValueOnce({ id: 1 });

      const result = await api.updateNetworkLvSave(5, false);
      expect(result).toEqual({ id: 1 });
      expect(mockPost).toHaveBeenCalledTimes(1);
    });
  });

  describe('probeDoorbellConfig', () => {
    it('returns the config of a doorbell', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockResolvedValueOnce({ name: 'Front Doorbell' });

      await expect(api.probeDoorbellConfig(100, 99)).resolves.toEqual({
        name: 'Front Doorbell',
      });
    });

    it.each([400, 404])(
      'resolves undefined when Blink answers %i',
      async status => {
        const mockGet = api.client.get as ReturnType<typeof vi.fn>;
        mockGet.mockRejectedValueOnce(new BlinkHttpError('refused', status));

        await expect(api.probeDoorbellConfig(100, 99)).resolves.toBeUndefined();
      }
    );

    it('rejects on a failure that says nothing about the device', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockRejectedValueOnce(new BlinkHttpError('down', 503));

      await expect(api.probeDoorbellConfig(100, 99)).rejects.toThrow('down');
    });

    it('rejects a response that is not an object', async () => {
      const mockGet = api.client.get as ReturnType<typeof vi.fn>;
      mockGet.mockResolvedValueOnce('');

      await expect(api.probeDoorbellConfig(100, 99)).rejects.toThrow(
        'not an object'
      );
    });
  });
});
