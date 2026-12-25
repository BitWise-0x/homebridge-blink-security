import dgram from 'dgram';
import type { AddressInfo } from 'net';
import type { IncomingHttpHeaders } from 'http';
import type { Logger } from 'homebridge';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MediaStreamTrack,
  RTCPeerConnection,
  RTCRtpCodecParameters,
  RtpHeader,
  RtpPacket,
} from 'werift';
import { WebSocketServer, type WebSocket } from 'ws';

import { describeSdp, WebRtcStream } from '../webrtc.js';

interface Message {
  dialog_id: string;
  method: string;
  body: Record<string, unknown>;
}

type Reply = (method: string, body?: Record<string, unknown>) => void;

const DEVICE_ID = 123456789;
const H264_PARAMETERS =
  'packetization-mode=1;profile-level-id=640032;sprop-parameter-sets=Z2QA,aO48';

/** Blink's signalling server and the camera behind it. */
class FakeCamera {
  readonly messages: Message[] = [];
  headers: IncomingHttpHeaders = {};
  status = 0;
  connections = 0;
  sendsAudio = false;
  /** Packets of video before the first audio, 10 ms apart. */
  audioAfter = Infinity;
  audioPackets = 0;
  onOffer?: (reply: Reply) => void;
  reply?: Reply;
  replyTo?: (dialog: string, method: string) => void;
  h264Parameters = H264_PARAMETERS;
  private server!: WebSocketServer;
  private peer?: RTCPeerConnection;
  private timer?: ReturnType<typeof setInterval>;

  async listen(): Promise<void> {
    this.server = new WebSocketServer({
      host: '127.0.0.1',
      port: 0,
      verifyClient: (_info, done) => done(!this.status, this.status),
    });
    this.server.on('connection', (socket, request) => {
      this.headers = request.headers;
      this.connections++;
      socket.on('message', raw => {
        const message = JSON.parse(String(raw)) as Message;
        this.messages.push(message);
        if (message.method === 'live_view') {
          void this.answer(socket, message);
        }
      });
    });
    await new Promise(resolve => this.server.once('listening', resolve));
  }

  get url(): string {
    return `ws://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  methods(): string[] {
    return this.messages.map(message => message.method);
  }

  pause(): void {
    clearInterval(this.timer);
  }

  async close(): Promise<void> {
    this.pause();
    await this.peer?.close();
    this.server.clients.forEach(client => client.terminate());
    this.server.close();
  }

  private async answer(socket: WebSocket, request: Message): Promise<void> {
    const reply: Reply = (method, body = {}) =>
      socket.send(
        JSON.stringify({
          dialog_id: request.dialog_id,
          method,
          body: { doorbot_id: DEVICE_ID, session_id: 'session-1', ...body },
        })
      );
    this.reply = reply;
    this.replyTo = (dialog_id, method) =>
      socket.send(JSON.stringify({ dialog_id, method, body: {} }));
    if (this.onOffer) {
      this.onOffer(reply);
      return;
    }
    reply('session_created');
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
          }),
        ],
        video: [
          new RTCRtpCodecParameters({
            mimeType: 'video/H264',
            clockRate: 90000,
          }),
        ],
      },
    });
    this.peer = peer;
    await peer.setRemoteDescription({
      type: 'offer',
      sdp: String(request.body.sdp),
    });
    const [audio, video] = peer.getTransceivers();
    const audioTrack = new MediaStreamTrack({ kind: 'audio' });
    const videoTrack = new MediaStreamTrack({ kind: 'video' });
    await audio.sender.replaceTrack(audioTrack);
    await video.sender.replaceTrack(videoTrack);
    audio.setDirection('sendrecv');
    video.setDirection('sendonly');
    await peer.setLocalDescription(await peer.createAnswer());
    const sdp = peer.localDescription!.sdp.replace(
      'a=rtpmap:96 H264/90000',
      `a=rtpmap:96 H264/90000\r\na=fmtp:96 ${this.h264Parameters}`
    );
    reply('sdp', { type: 'answer', sdp });

    let sequence = 0;
    this.timer = setInterval(() => {
      if (peer.connectionState !== 'connected') {
        return;
      }
      sequence++;
      videoTrack.writeRtp(packet(sequence, 3000, 'video'));
      if (this.sendsAudio || sequence > this.audioAfter) {
        this.audioPackets++;
        audioTrack.writeRtp(packet(sequence, 960, 'audio'));
      }
    }, 10);
  }
}

function packet(sequence: number, step: number, text: string): RtpPacket {
  return new RtpPacket(
    new RtpHeader({
      sequenceNumber: sequence,
      timestamp: sequence * step,
      payloadType: 100,
    }),
    Buffer.from(text)
  );
}

describe('WebRtcStream', () => {
  let camera: FakeCamera;
  let stream: WebRtcStream;
  let debug: ReturnType<typeof vi.fn>;

  function open(audio = false): WebRtcStream {
    stream = new WebRtcStream(
      {
        url: camera.url,
        headers: { 'X-Sig-Client-ID': 'client-1' },
        deviceId: DEVICE_ID,
      },
      { audio, name: 'Pan', log: { debug } as unknown as Logger }
    );
    return stream;
  }

  beforeEach(async () => {
    debug = vi.fn();
    camera = new FakeCamera();
    await camera.listen();
  });

  afterEach(async () => {
    await stream.stop();
    await camera.close();
  });

  it('asks for the camera and starts once its video arrives', async () => {
    await open().start();

    expect(stream.isAlive).toBe(true);
    expect(camera.headers['x-sig-client-id']).toBe('client-1');
    const [request] = camera.messages;
    expect(request.method).toBe('live_view');
    expect(request.body).toMatchObject({
      doorbot_id: DEVICE_ID,
      stream_options: { video_enabled: true, audio_enabled: false },
    });
    // The offer Blink answers: audio first, one bundle, candidates included.
    const sdp = String(request.body.sdp);
    expect(describeSdp(sdp)).toBe(
      'audio sendrecv opus/48000/2; video recvonly H264/90000'
    );
    expect(sdp).toMatch(/^a=group:BUNDLE \S+ \S+\r?$/m);
    expect(sdp).toMatch(/^a=candidate:/m);
  });

  it('forwards RTP to the ports its SDP names', async () => {
    camera.sendsAudio = true;
    await open(true).start();
    const sdp = stream.inputSdp;
    expect(sdp).toContain(`a=fmtp:96 ${H264_PARAMETERS}\r\n`);

    const received = await Promise.all(
      (['video', 'audio'] as const).map(async kind => {
        const [, port, payloadType] = new RegExp(
          `^m=${kind} (\\d+) RTP/AVP (\\d+)\\r$`,
          'm'
        ).exec(sdp)!;
        const socket = dgram.createSocket('udp4');
        await new Promise<void>(resolve =>
          socket.bind(Number(port), '127.0.0.1', resolve)
        );
        stream.forward();
        const data = await new Promise<Buffer>(resolve =>
          socket.once('message', resolve)
        );
        socket.close();
        const rtp = RtpPacket.deSerialize(data);
        expect(rtp.header.payloadType).toBe(Number(payloadType));
        return rtp.payload.toString();
      })
    );
    expect(received).toEqual(['video', 'audio']);
  });

  it('drops H.264 parameters it does not expect', async () => {
    camera.h264Parameters = 'packetization-mode=1;x="file:/etc/passwd"';
    await open().start();
    expect(stream.inputSdp).toContain('a=fmtp:96 packetization-mode=1\r\n');
    expect(stream.inputSdp).not.toContain('file');
  });

  it('announces no audio when the camera sends none', async () => {
    await open(true).start();
    expect(stream.hasAudio).toBe(false);
    expect(stream.inputSdp).not.toContain('m=audio');
  });

  it('reports a session Blink closes', async () => {
    await open().start();
    const ended = new Promise<string>(resolve => {
      stream.onEnded = resolve;
    });
    camera.reply!('close', { reason: { code: 6, text: 'timeout' } });

    await expect(ended).resolves.toBe('closed by Blink (code 6, timeout)');
    expect(stream.isAlive).toBe(false);
  });

  it('closes its session on stop without reporting an end', async () => {
    await open().start();
    stream.onEnded = vi.fn();
    await stream.stop();

    await vi.waitFor(() => expect(camera.methods()).toContain('close'));
    expect(camera.messages.at(-1)!.body.session_id).toBe('session-1');
    expect(stream.onEnded).not.toHaveBeenCalled();
  });

  it('ends a stream that nobody starts', async () => {
    const timeout = vi.spyOn(globalThis, 'setTimeout');
    await open().start();
    const unused = timeout.mock.calls.filter(call => call[1] === 30_000).at(-1);
    timeout.mockRestore();
    (unused![0] as () => void)();

    await vi.waitFor(() => expect(camera.methods()).toContain('close'));
    expect(stream.isAlive).toBe(false);
  });

  it('refuses an oversized message', async () => {
    await open().start();
    const ended = new Promise<string>(resolve => {
      stream.onEnded = resolve;
    });
    camera.reply!('notification', { text: 'x'.repeat(300 * 1024) });
    await expect(ended).resolves.toMatch(/^signalling closed/);
  });

  it('ends when the video stops', async () => {
    const timeout = vi.spyOn(globalThis, 'setTimeout');
    await open().start();
    const ended = new Promise<string>(resolve => {
      stream.onEnded = resolve;
    });
    camera.pause();
    const stall = timeout.mock.calls.filter(call => call[1] === 10_000).at(-1);
    timeout.mockRestore();
    (stall![0] as () => void)();
    await expect(ended).resolves.toBe('video stopped');
  });

  it('keeps a stream that is in use', async () => {
    const timeout = vi.spyOn(globalThis, 'setTimeout');
    const clear = vi.spyOn(globalThis, 'clearTimeout');
    await open().start();
    const index = timeout.mock.calls.map(call => call[1]).lastIndexOf(30_000);
    const unused = timeout.mock.results[index].value as unknown;
    stream.forward();
    expect(clear.mock.calls.flat()).toContain(unused);
    timeout.mockRestore();
    clear.mockRestore();
  });

  it('activates the session once video arrives', async () => {
    await open().start();
    await vi.waitFor(() =>
      expect(camera.methods()).toContain('activate_session')
    );
    const sent = camera.messages.filter(m => m.method === 'activate_session');
    expect(sent.map(m => m.body)).toEqual([
      { doorbot_id: DEVICE_ID, session_id: 'session-1' },
    ]);
  });

  it('does not activate a session without video', async () => {
    camera.onOffer = reply => reply('close', { reason: { code: 1 } });
    await expect(open().start()).rejects.toThrow('code 1');
    expect(camera.methods()).not.toContain('activate_session');
  });

  it('logs the video profile and what Blink says about the stream', async () => {
    await open().start();
    camera.reply!('stream_info', {
      transcoding: true,
      transcoding_reason: 'codec_mismatch',
    });
    camera.reply!('notification', { text: 'camera 123456789 busy' });
    await vi.waitFor(() =>
      expect(debug.mock.calls.flat().join('\n')).toContain('notification')
    );
    const lines = debug.mock.calls.flat().join('\n');
    expect(lines).toContain('packetization-mode=1 profile-level-id=640032');
    expect(lines).toContain(
      ', transcoding true, transcoding_reason codec_mismatch'
    );
    expect(lines).toContain(', text camera x busy');
  });

  it('extends a session Blink is about to end', async () => {
    await open().start();
    camera.reply!('stream_duration_warning', { warning_timeout: 10 });
    await vi.waitFor(() =>
      expect(camera.methods()).toContain('extend_stream_duration')
    );
    expect(camera.messages.at(-1)!.body).toEqual({
      doorbot_id: DEVICE_ID,
      session_id: 'session-1',
    });
  });

  it.each([
    [10, true],
    [6, false],
  ])('reports close code %i with timeUp %s', async (code, timeUp) => {
    await open().start();
    const ended = new Promise<boolean>(resolve => {
      stream.onEnded = (_reason, up) => resolve(up);
    });
    camera.reply!('close', { reason: { code, text: 'answered_timeout' } });
    await expect(ended).resolves.toBe(timeUp);
  });

  it('waits for audio that starts after the video', async () => {
    camera.audioAfter = 80;
    await open(true).start();
    expect(stream.hasAudio).toBe(true);
    // The first packet ends the wait; the full two seconds send over 100.
    expect(camera.audioPackets).toBeLessThan(50);
  });

  it('answers a ping', async () => {
    await open().start();
    camera.reply!('ping');
    await vi.waitFor(() => expect(camera.methods()).toContain('pong'));
  });

  it('ignores messages of another session', async () => {
    await open().start();
    camera.reply!('close', { session_id: 'other' });
    camera.replyTo!('other dialog', 'close');
    camera.reply!('ping');
    await vi.waitFor(() => expect(camera.methods()).toContain('pong'));
    expect(stream.isAlive).toBe(true);
  });

  it('fails with the reason Blink closes with, IDs left out', async () => {
    camera.onOffer = reply =>
      reply('close', {
        reason: {
          code: 27,
          text: `no device ${DEVICE_ID} at 10.0.0.7:8443 or fe80::1:2`,
        },
      });
    await expect(open().start()).rejects.toThrow(
      'closed by Blink (code 27, no device x at x or x)'
    );
  });

  it('handles a huge close reason at once', async () => {
    camera.onOffer = reply =>
      reply('close', { reason: { code: 1, text: 'a'.repeat(200 * 1024) } });
    const started = Date.now();
    await expect(open().start()).rejects.toThrow('code 1');
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('leaves the address out of a connection error', async () => {
    const { url } = camera;
    await camera.close();
    stream = new WebRtcStream(
      { url, headers: {}, deviceId: DEVICE_ID },
      { audio: false, name: 'Pan', log: { debug } as unknown as Logger }
    );
    const err = await stream.start().catch((cause: Error) => cause);
    expect((err as Error).message).toBe('connect ECONNREFUSED x');
  });

  it('fails when the answer has no video', async () => {
    camera.onOffer = reply =>
      reply('sdp', {
        type: 'answer',
        sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 0 UDP/TLS/RTP/SAVPF 96\r\n',
      });
    await expect(open().start()).rejects.toThrow('the answer has no video');
  });

  it('fails with the status of a refused handshake', async () => {
    camera.status = 401;
    await expect(open().start()).rejects.toThrow('signalling refused (401)');
  });

  it('never connects when stopped at once', async () => {
    const started = open().start();
    await stream.stop();
    await expect(started).rejects.toThrow('stopped while connecting');
    expect(camera.connections).toBe(0);
  });

  it('asks for nothing when stopped before its offer is ready', async () => {
    const internals = open() as unknown as {
      createOffer: () => Promise<string>;
      socket?: { readyState: number };
    };
    vi.spyOn(internals, 'createOffer').mockImplementation(async () => {
      await vi.waitFor(() => expect(internals.socket?.readyState).toBe(1));
      await stream.stop();
      return '';
    });
    await expect(stream.start()).rejects.toThrow('stopped while connecting');
    expect(camera.methods()).toEqual([]);
  });

  it.each([
    ['a session ID', '3f2b9c1e-8a4d-4c6f-9b1a-7e5d2c8f0a11'],
    ['a token', 'eyJhbGciOi1.eyJzdWIiOi2.c2lnbmF0dXJl'],
    ['a serial number', 'G8V1-AB00-1234-C5D6'],
    ['a MAC address', '3c-a0-70-aa-bb-cc'],
  ])('leaves %s out of a close reason', async (_what, secret) => {
    camera.onOffer = reply =>
      reply('close', { reason: { code: 1, text: `bad ${secret} here` } });
    await expect(open().start()).rejects.toThrow(
      'closed by Blink (code 1, bad x here)'
    );
  });

  it('fails a start that is stopped before the answer', async () => {
    camera.onOffer = () => void stream.stop();
    await expect(open().start()).rejects.toThrow('stopped while starting');
  });

  it('keeps addresses, IDs and keys out of the log', async () => {
    await open().start();
    await stream.stop();
    const text = debug.mock.calls.flat().join('\n');
    expect(text).toContain('answer: audio');
    expect(text).not.toMatch(/candidate|ice-|fingerprint|(\d+\.){3}\d+/);
    expect(text).not.toContain(String(DEVICE_ID));
    expect(text).not.toContain('session-1');
  });
});
