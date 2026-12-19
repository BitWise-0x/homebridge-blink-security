import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'events';
import net from 'net';

class FakeTlsSocket extends EventEmitter {
  destroyed = false;
  write = vi.fn();
  pipe = vi.fn((dest: unknown) => dest);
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

import {
  ImmiTunnel,
  RtspToH264Proxy,
  buildImmiConnectionHeader,
  immiKeepAlive,
  patOffset,
} from '../proxy.js';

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

function tsPacket(pid: number, start = false): Buffer {
  const p = Buffer.alloc(188, 0xff);
  p[0] = 0x47;
  p[1] = (start ? 0x40 : 0) | ((pid >> 8) & 0x1f);
  p[2] = pid & 0xff;
  p[3] = 0x10;
  return p;
}

function interleaved(...packets: Buffer[]): Buffer {
  const rtp = Buffer.concat([
    Buffer.from([0x80, 33, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1]),
    ...packets,
  ]);
  const head = Buffer.from([0x24, 0, 0, 0]);
  head.writeUInt16BE(rtp.length, 2);
  return Buffer.concat([head, rtp]);
}

interface HoldInternals {
  _consumeRtpFrames: (buf: Buffer, n: number, client?: unknown) => unknown;
  _flushHeld: (socket: { write: (b: Buffer) => void }) => void;
}

describe('patOffset', () => {
  it('finds a PAT packet after other packets', () => {
    expect(patOffset(Buffer.concat([tsPacket(256), tsPacket(0, true)]))).toBe(
      188
    );
  });

  it('ignores a PID 0 continuation and other PIDs', () => {
    expect(patOffset(Buffer.concat([tsPacket(0), tsPacket(256, true)]))).toBe(
      -1
    );
  });
});

describe('RtspToH264Proxy pre-connect hold', () => {
  function heldAfter(frames: Buffer[]): Buffer {
    const proxy = new RtspToH264Proxy(0, 'host', '/p', '127.0.0.1', 443);
    const internals = proxy as unknown as HoldInternals;
    for (const f of frames) internals._consumeRtpFrames(f, 0, undefined);
    const written: Buffer[] = [];
    internals._flushHeld({ write: b => written.push(b) });
    return Buffer.concat(written);
  }

  it('hands ffmpeg the stream from the latest PAT', () => {
    const out = heldAfter([
      interleaved(tsPacket(256)),
      interleaved(tsPacket(0, true), tsPacket(4095, true)),
      interleaved(tsPacket(256, true)),
      interleaved(tsPacket(256), tsPacket(0, true)),
      interleaved(tsPacket(4095, true)),
    ]);
    expect(patOffset(out)).toBe(0);
    expect(out.length).toBe(2 * 188);
  });

  it('holds nothing before the first PAT', () => {
    expect(
      heldAfter([interleaved(tsPacket(256)), interleaved(tsPacket(257))]).length
    ).toBe(0);
  });
});

function rtspResponses(): Buffer {
  const sdp =
    'v=0\r\nm=video 0 RTP/AVP 33\r\na=rtpmap:33 MP2T/90000\r\na=control:trackID=1\r\n';
  const ok = (cseq: number, body = '') =>
    `RTSP/1.0 200 OK\r\nCSeq: ${cseq}\r\nContent-Length: ${body.length}\r\n\r\n${body}`;
  return Buffer.from(ok(1) + ok(2, sdp) + ok(3) + ok(4));
}

async function negotiated(frames: Buffer[]) {
  const proxy = new RtspToH264Proxy(0, 'relay.example', '/stream', '127.0.0.1');
  const started = proxy.start();
  await new Promise(r => setTimeout(r, 0));
  const tlsSocket = sockets.last as FakeTlsSocket;
  tlsSocket.emit('data', Buffer.concat([rtspResponses(), ...frames]));
  await started;
  const port = (
    (
      proxy as unknown as { _server: net.Server }
    )._server.address() as net.AddressInfo
  ).port;
  return { proxy, tlsSocket, port };
}

function readFrom(port: number) {
  const chunks: Buffer[] = [];
  const client = net.connect(port, '127.0.0.1');
  client.on('data', d => chunks.push(d));
  const ended = new Promise<void>(r => client.on('end', () => r()));
  const connected = new Promise<void>(r => client.on('connect', () => r()));
  return { client, chunks, ended, connected };
}

describe('RtspToH264Proxy connect flush', () => {
  it('sends ffmpeg the held stream from the PAT, then live data, in order', async () => {
    const { proxy, tlsSocket, port } = await negotiated([
      interleaved(tsPacket(256)),
      interleaved(tsPacket(0, true), tsPacket(4095, true)),
      interleaved(tsPacket(256, true)),
    ]);
    const reader = readFrom(port);
    await reader.connected;
    await new Promise(r => setTimeout(r, 20));
    tlsSocket.emit('data', interleaved(tsPacket(257, true)));
    await new Promise(r => setTimeout(r, 20));

    const out = Buffer.concat(reader.chunks);
    const pids = [];
    for (let o = 0; o + 188 <= out.length; o += 188) {
      pids.push(((out[o + 1] & 0x1f) << 8) | out[o + 2]);
    }
    expect(pids).toEqual([0, 4095, 256, 257]);
    reader.client.destroy();
    await proxy.stop();
  });

  it('ends the ffmpeg socket after the hold when upstream has closed', async () => {
    const { proxy, tlsSocket, port } = await negotiated([
      interleaved(tsPacket(0, true)),
    ]);
    tlsSocket.destroyed = true;
    const reader = readFrom(port);
    await reader.ended;

    expect(Buffer.concat(reader.chunks).length).toBe(188);
    await proxy.stop();
  });
});

describe('RtspToH264Proxy hold limits', () => {
  function fresh() {
    const proxy = new RtspToH264Proxy(0, 'host', '/p', '127.0.0.1', 443);
    return { proxy, internals: proxy as unknown as HoldInternals };
  }

  function flushed(internals: HoldInternals): number {
    let n = 0;
    internals._flushHeld({ write: b => (n += b.length) });
    return n;
  }

  it('drops the hold when it outgrows the cap without a new PAT', () => {
    const { internals } = fresh();
    internals._consumeRtpFrames(interleaved(tsPacket(0, true)), 0, undefined);
    const big = interleaved(
      ...Array.from({ length: 348 }, () => tsPacket(256))
    );
    for (let i = 0; i < 130; i++)
      internals._consumeRtpFrames(big, 0, undefined);

    expect(flushed(internals)).toBe(0);
  });

  it('clears the hold on stop', async () => {
    const { proxy, internals } = fresh();
    internals._consumeRtpFrames(interleaved(tsPacket(0, true)), 0, undefined);
    await proxy.stop();

    expect(flushed(internals)).toBe(0);
  });
});

describe('buildImmiConnectionHeader', () => {
  it('writes the liveview token into the 64-byte token field', () => {
    const header = buildImmiConnectionHeader(7, 'CONN', 'SERIAL', 'tok123');
    expect(header.length).toBe(122);
    expect(header.readUInt32BE(30)).toBe(64);
    expect(header.subarray(34, 40).toString('utf-8')).toBe('tok123');
    expect(header.subarray(40, 98).every(b => b === 0)).toBe(true);
    expect(header.readUInt32BE(98)).toBe(16);
  });

  it('leaves the token field zeroed without a token', () => {
    const header = buildImmiConnectionHeader(7, 'CONN', 'SERIAL');
    expect(header.subarray(34, 98).every(b => b === 0)).toBe(true);
  });

  it('keeps an oversized token inside its field', () => {
    const header = buildImmiConnectionHeader(7, 'CONN', 'S', 'x'.repeat(80));
    expect(header.subarray(34, 98).toString('utf-8')).toBe('x'.repeat(64));
    expect(header.readUInt32BE(98)).toBe(16);
  });
});

describe('immiKeepAlive', () => {
  it('carries its sequence number', () => {
    const frame = immiKeepAlive(3);
    expect([...frame]).toEqual([0x0a, 0, 0, 0, 3, 0, 0, 0, 0]);
  });
});

describe('ImmiTunnel handshake', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends a keep-alive right after the header, then rising ones', async () => {
    const tunnel = new ImmiTunnel(0, 'relay.example', '127.0.0.1', 8560, 7);
    await tunnel.start();
    const socket = sockets.last as FakeTlsSocket;
    const writes = () => socket.write.mock.calls.map(([b]) => b as Buffer);

    expect(writes()[0]).toHaveLength(122);
    expect(writes()[1]).toEqual(immiKeepAlive(1));
    expect(writes()[2]?.[0]).toBe(0x12);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(writes()).toContainEqual(immiKeepAlive(2));
    await tunnel.stop();
  });

  const videoFrame = () => {
    const payload = Buffer.alloc(188, 0x47);
    const header = Buffer.alloc(9);
    header.writeUInt32BE(payload.length, 5);
    return Buffer.concat([header, payload]);
  };

  it('ends a session whose relay sends no video', async () => {
    const tunnel = new ImmiTunnel(0, 'relay.example', '127.0.0.1', 8560, 7);
    await tunnel.start();
    const socket = sockets.last as FakeTlsSocket;
    const ended = vi.fn();
    tunnel.dataStream!.on('end', ended).resume();

    await vi.advanceTimersByTimeAsync(9_999);
    expect(socket.destroy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(socket.destroy).toHaveBeenCalledOnce();
    expect(tunnel.isAlive).toBe(false);
    expect(ended).toHaveBeenCalledOnce();
    await tunnel.stop();
  });

  it('keeps a session whose relay sent video', async () => {
    const tunnel = new ImmiTunnel(0, 'relay.example', '127.0.0.1', 8560, 7);
    await tunnel.start();
    const socket = sockets.last as FakeTlsSocket;
    tunnel.dataStream!.resume();
    tunnel.dataStream!.write(videoFrame());

    await vi.advanceTimersByTimeAsync(30_000);
    expect(socket.destroy).not.toHaveBeenCalled();
    expect(tunnel.isAlive).toBe(true);
    await tunnel.stop();
  });

  it('leaves a session alone once it is stopped or closed', async () => {
    const stopped = new ImmiTunnel(0, 'relay.example', '127.0.0.1', 8560, 7);
    await stopped.start();
    const stoppedSocket = sockets.last as FakeTlsSocket;
    await stopped.stop();
    stoppedSocket.destroy.mockClear();

    const closed = new ImmiTunnel(0, 'relay.example', '127.0.0.1', 8560, 7);
    await closed.start();
    const closedSocket = sockets.last as FakeTlsSocket;
    closedSocket.emit('close');

    await vi.advanceTimersByTimeAsync(30_000);
    expect(stoppedSocket.destroy).not.toHaveBeenCalled();
    expect(closedSocket.destroy).not.toHaveBeenCalled();
    await closed.stop();
  });
});
