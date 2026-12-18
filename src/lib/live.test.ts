import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveClock, Transcript, gatewayConfig, liveCost, replyGap, roundTrip, timeLabel } from './live-metrics.ts';
import { exchange } from './live-transport.ts';

test('WebRTC startup counts once. Video adds only the time shared', () => {
  assert.equal(liveCost(0, 0, false), 0);
  assert.equal(liveCost(0, 0, true), 0.0125);
  assert.equal(liveCost(10, 0, true), 0.0125);
  assert.equal(liveCost(90, 0, true), 0.075);
  assert.equal(liveCost(120, 60, true), 0.12);
  assert.equal(liveCost(60, 60, true), 0.07);
  assert.equal(timeLabel(120.9), '02:00');
});

test('Camera to screen is continuous, while stopping and resuming excludes gaps', () => {
  const c = new LiveClock();
  c.start(5000);
  c.video(true, 15000);
  c.video(true, 30000);
  c.video(false, 55000);
  c.video(false, 60000);
  c.video(true, 105000);
  assert.deepEqual(c.read(125000), { seconds: 120, videoSeconds: 60, cost: 0.12 });
});

test('Usage snapshots replace the local estimate and final usage is definitive', () => {
  const c = new LiveClock();
  c.start(0);
  c.usage(10, 11000);
  c.usage(18, 18000);
  assert.equal(c.read(19000).seconds, 19);
  assert.equal(c.usage(NaN, 19000), false);
  assert.equal(c.usage(-1, 19000), false);
  assert.equal(c.read(20000).seconds, 20);
  c.usage(19.25, 21000);
  assert.equal(c.read(21000).seconds, 19.25);
});

test('Transcript preserves concurrent speech, repeated words and out-of-order deltas', () => {
  const t = new Transcript();
  const add = (event_id: string, start_ms: number, delta: string, input = true) =>
    t.add({ type: input ? 'session.input_transcript.delta' : 'session.output_transcript.delta',
      event_id, start_ms, end_ms: start_ms + 200, delta });
  add('1', 1000, 'Sim');
  add('3', 1200, ' sim');
  add('2', 1100, 'Certo', false);
  add('3', 1200, ' sim');
  add('4', 1350, '.', false);
  add('5', 3400, 'Voltei.');
  add('6', 3810, 'Olá!', false);
  assert.deepEqual(t.lines().map(row => row.text), ['Sim sim', 'Certo.', 'Voltei.', 'Olá!']);
  const rows = t.lines();
  assert.equal(replyGap(rows[0], rows[1]), null);
  assert.equal(replyGap(rows[2], rows[3]), 210);
  assert.equal(replyGap(undefined, rows[0]), null);
  assert.equal(add('7', -42, 'Ignored'), undefined);
  assert.equal(t.add({ type: 'session.usage.updated' }), undefined);
});

test('RTT uses the selected ICE pair, distinguishes zero and missing measurements', () => {
  const report = new Map();
  assert.equal(roundTrip(report), null);
  const pair = { type: 'candidate-pair', state: 'succeeded', nominated: true };
  report.set('old', { ...pair, id: 'old', currentRoundTripTime: 0.100 });
  report.set('transport', { type: 'transport', selectedCandidatePairId: 'current' });
  assert.equal(roundTrip(report), null);
  report.set('current', { ...pair, id: 'current', currentRoundTripTime: 0.0176 });
  assert.equal(roundTrip(report), 18);
  report.get('current').currentRoundTripTime = 0;
  assert.equal(roundTrip(report), 0);
});

test('Gateway requires a server token, HTTPS or loopback and no URL credentials', () => {
  const key = 't'.repeat(40);
  const url = 'http://127.0.0.1:8787';
  assert.deepEqual(gatewayConfig(url, key), { url: url + '/session', token: key, local: true });
  assert.equal(gatewayConfig('https://live.example.org/', key).local, false);
  for (const input of ['http://remote.example', 'https://user@example.org', url + '?a=b',
    url + '/example', url + '#key', 'http://127.0.0.1.example.org', 'file:///etc']) {
    assert.throws(() => gatewayConfig(input, key));
  }
  for (const token of ['sk-' + key, '', 'short', key + ' ']) assert.throws(() => gatewayConfig(url, token));
});

test('Browser sends only the SDP, forbids redirects and never retries a failed POST', async t => {
  const config = gatewayConfig('https://live.example.org', 'z'.repeat(40));
  const signal = new AbortController().signal;
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, opts: RequestInit) => {
    assert.equal(url, config.url);
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.cache, 'no-store');
    assert.equal(opts.credentials, 'omit');
    assert.equal(new Headers(opts.headers).get('authorization'), 'Bearer ' + config.token);
    assert.deepEqual(JSON.parse(String(opts.body)), { sdp: 'offer' });
    return Response.json({ error: 'Sem acesso' }, { status: 401 });
  });
  await assert.rejects(exchange(config, 'offer', signal), /Sem acesso/);
  assert.equal(mock.mock.callCount(), 1);
  mock.mock.mockImplementation(async () => Response.json({ sdp: 'v=0\r\n' }, { status: 201 }));
  assert.equal(await exchange(config, 'offer', signal), 'v=0\r\n');
});
