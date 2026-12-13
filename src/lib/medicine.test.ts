import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { checkOllama, endpointFor, EXAMPLE, LOCAL_API, MED_MODELS, prepareCase, runMedicalApi, type Connection, type MedicalCase } from './medicine.ts';

const example: MedicalCase = { notes: EXAMPLE, task: 'summary', synthetic: true, variant: 'e4b' };
const photo = 'data:image/jpeg;base64,AA==';
const local: Connection = { provider: 'ollama', url: 'https://untrusted.invalid', token: 'unused', deployment: 'override', allowRemote: false };
const remote: Connection = { ...local, provider: 'huggingface', url: 'https://test.us-east-1.aws.endpoints.huggingface.cloud/v1/chat/completions', deployment: MED_MODELS.e4b.hf, allowRemote: true };
const signal = new AbortController().signal;

test('local E4B sends one synthetic image to a loopback Chat Completions server without cloud credentials', async t => {
  let payload, auth, method, route;
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    payload = JSON.parse(Buffer.concat(chunks).toString());
    auth = req.headers.authorization;
    method = req.method; route = req.url;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: '  exemplo de teste  ' }, finish_reason: 'stop' }], usage: { completion_tokens: 8 } }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const answer = await runMedicalApi({ ...example, image: photo }, local, signal, (url, init) => {
    assert.equal(url, LOCAL_API);
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.cache, 'no-store');
    return fetch(LOCAL_API.replace('11434', String(server.address().port)), init);
  });
  assert.equal(method, 'POST');
  assert.equal(route, '/v1/chat/completions');
  assert.equal(auth, undefined);
  assert.equal(payload.model, 'medgemma2:e4b');
  assert.equal(payload.messages.length, 2);
  assert.deepEqual(payload.messages[1].content, [{ type: 'image_url', image_url: { url: photo } }, { type: 'text', text: EXAMPLE }]);
  assert.deepEqual(answer, { text: 'exemplo de teste', truncated: false, tokens: 8 });
});

test('26B is text-only in this lab and never attaches a previous image', async () => {
  assert.throws(() => prepareCase({ ...example, variant: 'moe', image: photo }), /E4B/);
  const response = await runMedicalApi({ ...example, variant: 'moe' }, local, signal, async (_url, init) => {
    const data = JSON.parse(init.body);
    assert.equal(data.model, 'medgemma2:26b');
    assert.equal(data.messages[1].content, EXAMPLE);
    return Response.json({ choices: [{ message: { content: 'teste' }, finish_reason: 'length' }] });
  });
  assert.ok(response.truncated);
  assert.equal(response.tokens, undefined);
});

test('refuse non-synthetic or oversized cases, external images and unconfirmed cloud requests before fetch', async () => {
  let count = 0;
  const fetcher = async () => { count++; return new Response(); };
  for (const changes of [{ synthetic: false }, { notes: ' ' }, { notes: 'a'.repeat(4001) }, { image: 'https://untrusted.invalid' }])
    await assert.rejects(runMedicalApi({ ...example, ...changes }, local, signal, fetcher));
  await assert.rejects(runMedicalApi(example, { ...remote, allowRemote: false }, signal, fetcher), /nuvem/);
  assert.equal(count, 0);
});

test('cloud credentials only reach the selected provider over HTTPS and never follow redirects', async () => {
  for (const url of [
    remote.url.replace('https:', 'http:'), remote.url.replace('cloud/', 'cloud.untrusted.invalid/'),
    remote.url + '?key=1', remote.url + '#x', remote.url.replace('test.', 'user:key@test.'), remote.url.replace('chat/completions', 'models'),
  ]) assert.throws(() => endpointFor({ ...remote, url }));
  assert.throws(() => endpointFor({ ...remote, provider: 'vertex' }));
  for (const config of [remote, { ...remote, provider: 'vertex', url: 'https://us-central1-aiplatform.googleapis.com/v1/projects/test/locations/us-central1/endpoints/123/chat/completions' }]) {
    await runMedicalApi(example, config, signal, async (url, init) => {
      assert.equal(url, config.url);
      assert.equal(init.headers.Authorization, 'Bearer unused');
      assert.equal(init.redirect, 'error');
      assert.equal(init.referrerPolicy, 'no-referrer');
      assert.equal(JSON.parse(init.body).model, MED_MODELS.e4b.hf);
      return Response.json({ choices: [{ message: { content: 'OK' } }] });
    });
  }
});

test('failure responses do not echo data, credentials, or hidden reasoning', async () => {
  for (const code of [400, 401, 403, 404, 429, 500, 200]) {
    await assert.rejects(runMedicalApi(example, remote, signal, async () => new Response('private-marker', { status: code })), error => !error.message.includes('private-marker'));
  }
  await assert.rejects(runMedicalApi(example, remote, signal, async () => Response.json({ choices: [{ message: { reasoning: 'private-marker' } }] })), /texto final/);
  await assert.rejects(runMedicalApi(example, local, AbortSignal.abort(), async () => { throw new Error(); }), { name: 'AbortError' });
});

test('installation check reads the local catalog only, never a case or a cloud model', async () => {
  const catalog = async (url, init) => {
    assert.equal(url.href, 'http://127.0.0.1:11434/v1/models');
    assert.equal(init.body, undefined);
    assert.equal(init.credentials, 'omit');
    return Response.json({ data: [{ id: 'medgemma2:e4b' }] });
  };
  assert.match(await checkOllama('e4b', signal, catalog), /instalado/);
  assert.match(await checkOllama('moe', signal, catalog), /Instale medgemma2:26b/);
  await assert.rejects(checkOllama('moe', signal, async () => new Response('secret', { status: 403 })), /HTTP 403/);
});
