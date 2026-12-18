import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawnSync } from 'node:child_process';
import { createLiveServer } from '../../scripts/live-server.mjs';

const origin = 'https://rogerin.github.io';
const token = 'a'.repeat(40);
const apiKey = 'test-only-private-value';
const offer = 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
const answer = offer.replace(' 111', ' 109');
const headers = { Origin: origin, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
const post = { method: 'POST', headers, body: JSON.stringify({ sdp: offer }) };
const success = () => Response.json({
  session: { id: 'private' }, transport: { type: 'webrtc', sdp: answer },
}, { status: 201 });

async function serve(t: TestContext, fetchImpl: typeof fetch, options = {}) {
  const server = createLiveServer({ apiKey, token, fetchImpl, ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); });
  return 'http://127.0.0.1:' + server.address().port + '/session';
}

test('Live accepts only fixed WebRTC settings and returns only the SDP answer', async t => {
  let captured;
  const url = await serve(t, async (url, init) => {
    captured = { url, ...init };
    return success();
  });
  const res = await fetch(url, post);
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('access-control-allow-origin'), origin);
  assert.deepEqual(await res.json(), { sdp: answer });
  assert.equal(captured.url, 'https://api.openai.com/v1/live/sessions');
  assert.equal(captured.method, 'POST');
  assert.equal(captured.redirect, 'error');
  assert.equal(captured.headers.Authorization, 'Bearer ' + apiKey);
  const { session, transport } = JSON.parse(captured.body);
  assert.deepEqual(transport, { type: 'webrtc', sdp: offer });
  assert.equal(session.model, 'gpt-live-1.2');
  assert.equal(session.store, false);
  assert.deepEqual(session.client.data_channel.allowed_client_events, ['session.close', 'session.commentary.append', 'session.instructions.append']);
  assert.equal(session.audio.output.voice, 'bossa');
  assert.deepEqual(session.delegation, { type: 'client' });
});

test('Live preflight permits Pages and local development, never forwards other origins or bad tokens', async t => {
  let attempts = 0;
  const url = await serve(t, async () => { attempts++; return success(); });
  for (const Origin of [origin, 'http://localhost:5173', 'http://127.0.0.1:4173']) {
    const res = await fetch(url, { method: 'OPTIONS', headers: {
      Origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Private-Network': 'true',
    } });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), Origin);
    assert.equal(res.headers.get('access-control-allow-private-network'), 'true');
    assert.equal(res.headers.get('access-control-allow-methods'), 'POST');
    assert.match(res.headers.get('access-control-allow-headers'), /Authorization/);
  }
  for (const Origin of ['null', '', 'https://rogerin.github.io.example.org', 'http://localhost:9000']) {
    const res = await fetch(url, { ...post, headers: { ...headers, Origin } });
    assert.equal(res.status, 403);
    assert.equal(res.headers.has('access-control-allow-origin'), false);
  }
  for (const Authorization of ['', 'Bearer ' + 'b'.repeat(40), 'Bearer ' + apiKey]) {
    assert.equal((await fetch(url, { ...post, headers: { ...headers, Authorization } })).status, 401);
  }
  assert.equal((await fetch(url, { headers })).status, 405);
  assert.equal((await fetch(url + '?token=' + token, post)).status, 404);
  assert.equal(attempts, 0);
});

test('Live rejects invalid, oversized or extended offers before contacting the provider', async t => {
  let attempts = 0;
  const url = await serve(t, async () => { attempts++; return success(); });
  for (const body of ['', '{', 'null', '{"sdp": 123}', '{"sdp":"garbage"}',
    JSON.stringify({ sdp: offer, session: { model: 'other' } })]) {
    assert.equal((await fetch(url, { ...post, body })).status, 400);
  }
  assert.equal((await fetch(url, { ...post, headers: { ...headers, 'Content-Type': 'text/plain' } })).status, 415);
  const body = 'x'.repeat(65537);
  assert.equal((await fetch(url, { ...post, body })).status, 413);
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(Buffer.from(body)); controller.close(); },
  });
  assert.equal((await fetch(url, { ...post, body: stream, duplex: 'half' })).status, 413);
  assert.equal(attempts, 0);
});

test('Live bounds session starts even across different forwarded addresses', async t => {
  let calls = 0;
  const url = await serve(t, async () => { calls++; return success(); });
  for (let i = 0; i < 6; i++) assert.equal((await fetch(url, post)).status, 201);
  const limited = await fetch(url, { ...post, headers: { ...headers, 'X-Forwarded-For': '192.0.2.1' } });
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  assert.equal(calls, 6);
});

test('Live never exposes provider errors, credentials or malformed responses', async t => {
  const results = [
    () => new Response(apiKey, { status: 403 }),
    () => new Response(apiKey, { status: 429 }),
    () => Response.json({ transport: { type: 'webrtc', sdp: apiKey } }),
    () => { throw new Error(apiKey); },
  ];
  const url = await serve(t, async () => results.shift()!());
  for (const status of [502, 429, 502, 502]) {
    const res = await fetch(url, post);
    assert.equal(res.status, status);
    const { error } = await res.json();
    assert.ok(error && !error.includes(apiKey));
  }
});

test('Live cancels timed out and abandoned connections without repeating a POST', { timeout: 5000 }, async t => {
  let calls = 0;
  const pending = Promise.withResolvers<void>();
  const abandoned = Promise.withResolvers<void>();
  const url = await serve(t, async (_url, { signal }) => {
    const count = ++calls;
    if (count === 2) pending.resolve();
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => {
      if (count === 2 && signal.reason.name === 'AbortError') abandoned.resolve();
      reject(signal.reason);
    }));
  }, { timeoutMs: 150 });
  assert.equal((await fetch(url, post)).status, 504);
  const controller = new AbortController();
  const request = fetch(url, { ...post, signal: controller.signal });
  await pending.promise;
  controller.abort();
  await assert.rejects(request, { name: 'AbortError' });
  await abandoned.promise;
  assert.equal(calls, 2);
});

test('Live configuration does not expose a key or enable a public service by default', async t => {
  for (const overrides of [{ token: 'short' }, { token, apiKey: token }, { apiKey: '' },
    { origins: ['*'] }, { origins: ['http://example.org'] }]) {
    assert.throws(() => createLiveServer({ apiKey, token, ...overrides }));
  }
  const remote = 'https://lab.example.org';
  const url = await serve(t, async () => success(), { origins: [remote] });
  assert.equal((await fetch(url, post)).status, 403);
  assert.equal((await fetch(url, { ...post, headers: { ...headers, Origin: remote } })).status, 201);
  const cli = spawnSync(process.execPath, ['scripts/live-server.mjs'], {
    env: { LIVE_HOST: '0.0.0.0', OPENAI_API_KEY: apiKey }, timeout: 3000, encoding: 'utf8',
  });
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /LIVE_TOKEN/);
  assert.ok(!cli.stderr.includes(apiKey));
});
