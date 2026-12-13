import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'events';

class FakeTlsSocket extends EventEmitter {
  destroyed = false;
  write = vi.fn();
  end = vi.fn();
  destroy = vi.fn(() => {
    this.destroyed = true;
  });
}

const sockets = vi.hoisted(() => ({ last: undefined as unknown }));

vi.mock('tls', () => ({
  default: {
    connect: vi.fn(() => {
      const socket = new FakeTlsSocket();
      sockets.last = socket;
      queueMicrotask(() => socket.emit('secureConnect'));
      return socket;
    }),
  },
}));

import { RtspToH264Proxy } from '../proxy.js';

describe('RtspToH264Proxy failed start', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function startAndFail() {
    const proxy = new RtspToH264Proxy(0, 'relay.example', '/stream');
    const started = proxy.start().catch((err: Error) => err);
    await vi.advanceTimersByTimeAsync(1);
    const socket = sockets.last as FakeTlsSocket;
    expect(socket.write).toHaveBeenCalledWith(
      expect.stringContaining('OPTIONS')
    );
    return { proxy, socket, started };
  }

  it('handles a socket error during negotiation', async () => {
    const { socket, started } = await startAndFail();

    expect(() => socket.emit('error', new Error('write EPROTO'))).not.toThrow();

    await vi.advanceTimersByTimeAsync(20_000);
    await expect(started).resolves.toHaveProperty(
      'message',
      'RTSP DESCRIBE timeout'
    );
  });

  it('destroys the TLS socket on stop', async () => {
    const { proxy, started } = await startAndFail();
    await vi.advanceTimersByTimeAsync(20_000);
    await started;

    await proxy.stop();

    expect((sockets.last as FakeTlsSocket).destroy).toHaveBeenCalledOnce();
  });
});
