import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { LiveCall, initialCall } from './live-call.ts';
import { gatewayConfig } from './live-metrics.ts';

// Stub only native browser and HTTP boundaries. No key or microphone required.
function client(t: TestContext) {
  const sent: { type: string; delegation_id?: string }[] = [];
  const channel = {
    readyState: 'open',
    onmessage: null as null | ((message: { data: string }) => void),
    send: (content: string) => sent.push(JSON.parse(content)),
    close() { this.readyState = 'closed'; },
  };
  const emit = (data: object) => channel.onmessage?.({ data: JSON.stringify(data) });
  const track = () => ({ enabled: true, readyState: 'live', stop() { this.readyState = 'ended'; } });
  const mic = track(), camera = track(), screen = track();
  const devices = {
    getUserMedia: async () => ({ getAudioTracks: () => [mic], getVideoTracks: () => [camera] }),
    getDisplayMedia: async () => ({ getVideoTracks: () => [screen] }),
  };
  const order: string[] = [];
  class Peer {
    iceGatheringState = 'complete';
    localDescription = { sdp: 'v=0\r\na=candidate:test\r\n' };
    addTrack() { order.push('mic'); }
    addTransceiver(kind: string, options: { direction: string }) {
      order.push(kind, options.direction);
      return { currentDirection: 'sendonly', sender: { replaceTrack: async () => {} } };
    }
    createDataChannel(name: string) { order.push(name); return channel; }
    async createOffer() { order.push('offer'); return this.localDescription; }
    async setLocalDescription() {}
    async setRemoteDescription() { emit({ type: 'session.started' }); }
    close() {}
  }
  for (const [key, value] of Object.entries({
    window: globalThis, isSecureContext: true, navigator: { mediaDevices: devices },
    RTCPeerConnection: Peer, MediaStream: class {},
  })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (before) Object.defineProperty(globalThis, key, before);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  t.mock.method(globalThis, 'fetch', async () => Response.json({ sdp: 'v=0\r\n' }));
  let state = initialCall;
  const call = new LiveCall({} as HTMLVideoElement, { pause() {} } as HTMLAudioElement, s => { state = s; });
  return { call, state: () => state, sent, emit, order, mic, camera, screen, channel };
}

const gateway = gatewayConfig('http://127.0.0.1:8787', 't'.repeat(40));

test('Live negotiates once, switches input and drains usage before releasing the connection', async t => {
  const { call, state, sent, emit, order, mic, camera, screen, channel } = client(t);
  try {
    await call.start(gateway);
    assert.equal(state().phase, 'active');
    assert.deepEqual(order, ['mic', 'video', 'sendonly', 'oai-events', 'offer']);
    assert.equal(sent.length, 0);
    await call.mute();
    assert.equal(mic.enabled, false);
    await call.share('camera');
    assert.equal(state().source, 'camera');
    await call.share('screen');
    assert.equal(camera.readyState, 'ended');
    assert.equal(state().source, 'screen');
    emit({ type: 'session.delegation.created', delegation: { target: 'client', id: 'task' } });
    assert.equal(sent.at(-1)?.delegation_id, 'task');
    emit({ type: 'session.usage.updated', usage: { seconds: 17 } });
    call.stop();
    call.stop();
    assert.equal(sent.filter(e => e.type === 'session.close').length, 1);
    assert.equal(screen.readyState, 'ended');
    assert.equal(channel.readyState, 'open');
    emit({ type: 'session.output_transcript.delta', start_ms: 1000, end_ms: 1200, delta: 'Até logo' });
    emit({ type: 'session.closed', usage: { seconds: 18 } });
    emit({ type: 'session.closed', usage: { seconds: 999 } });
    assert.equal(state().seconds, 18);
    assert.equal(state().lines[0].text, 'Até logo');
    assert.equal(state().confirmed, true);
    assert.equal(channel.readyState, 'closed');
    assert.equal(mic.readyState, 'ended');
  } finally { call.dispose(); }
});

test('Abrupt departure releases media and does not claim a confirmed duration', async t => {
  const { call, state, sent, mic, camera } = client(t);
  try {
    await call.start(gateway);
    await call.share('camera');
  } finally { call.dispose(); }
  call.dispose();
  assert.equal(mic.readyState, 'ended');
  assert.equal(camera.readyState, 'ended');
  assert.equal(state().confirmed, false);
  assert.equal(sent.filter(e => e.type === 'session.close').length, 1);
});
