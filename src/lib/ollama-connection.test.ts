import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { EXAMPLE, hasOllamaModel, runMedicalApi } from './medicine.ts';
import { loadOllama } from './ollama-load.ts';
import { CHAT_ROUTE, OLLAMA_ORIGIN, ollamaPort, ollamaOrigin, requestOllama } from './ollama-connection.ts';

const signal = new AbortController().signal;

test('all Ollama routes stay on loopback and use the supported browser address space', async () => {
  for (const path of ['/v1/models', '/api/pull', '/api/generate', CHAT_ROUTE] as const) {
    let calls = 0;
    await requestOllama(path, signal, async (url, options) => {
      calls++;
      assert.equal(String(url), 'http://127.0.0.1:11434' + path);
      assert.equal(options.mode, 'cors');
      assert.equal(options.targetAddressSpace, 'loopback');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'error');
      assert.equal(options.referrerPolicy, 'no-referrer');
      assert.equal(options.headers?.Authorization, undefined);
      return new Response();
    }, { body: path === '/v1/models' ? undefined : '{}' });
    assert.equal(calls, 1);
  }
});

test('a browser rejecting the loopback enum still sends just one POST without the hint', async t => {
  const Native = globalThis.Request;
  globalThis.Request = class extends Native {
    constructor(input, options) {
      if (options?.targetAddressSpace) throw new TypeError('unknown enum');
      super(input, options);
    }
  };
  t.after(() => { globalThis.Request = Native; });
  let calls = 0;
  await requestOllama(CHAT_ROUTE, signal, async (_url, options) => {
    calls++;
    assert.equal(options.targetAddressSpace, undefined);
    assert.equal(options.method, 'POST');
    return new Response();
  }, { body: '{}' });
  assert.equal(calls, 1);
});

test('denied permission, failed connection, timeout and cancellation have different results', async t => {
  const failed = async () => { throw new TypeError('private exception'); };
  const original = Object.getOwnPropertyDescriptor(navigator, 'permissions');
  t.after(() => {
    if (original) Object.defineProperty(navigator, 'permissions', original);
    else delete navigator.permissions;
  });
  const queries = [];
  const permissions = { query: async ({ name }) => { queries.push(name); return { state: 'denied' }; } };
  Object.defineProperty(navigator, 'permissions', { value: permissions, configurable: true });
  await assert.rejects(hasOllamaModel('e4b', signal, failed), /navegador bloqueou/);
  assert.deepEqual(queries, ['loopback-network']);
  permissions.query = async () => { throw new TypeError('unknown permission'); };
  await assert.rejects(hasOllamaModel('e4b', signal, failed), /Abrir API local/);
  const job = new AbortController();
  await assert.rejects(hasOllamaModel('moe', job.signal, async () => {
    job.abort(new DOMException('timeout', 'TimeoutError')); return failed();
  }), /não respondeu a tempo/);
  await assert.rejects(hasOllamaModel('moe', AbortSignal.abort(), failed), { name: 'AbortError' });
});

test('failed catalog lookup never starts an installation or leaks provider errors', async () => {
  for (const status of [401, 403, 500]) {
    const paths = [];
    await assert.rejects(loadOllama('moe', signal, () => {}, async url => {
      paths.push(url.pathname);
      return new Response('sensitive', { status });
    }), error => error.message.includes('HTTP ' + status) && !error.message.includes('sensitive'));
    assert.deepEqual(paths, ['/v1/models']);
  }
});

test('a local server sees catalog, warmup and one synthetic case only in that order', async t => {
  const calls = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    calls.push([req.method, req.url, Buffer.concat(chunks).toString()]);
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/v1/models') res.end(JSON.stringify({ data: [{ id: 'medgemma2:e4b' }] }));
    else if (req.url === '/api/generate') res.end(JSON.stringify({ done: true }));
    else res.end(JSON.stringify({ choices: [{ message: { content: 'OK' } }] }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const request = (url, init) => {
    const target = new URL(url);
    assert.equal(target.origin, OLLAMA_ORIGIN);
    target.port = String(server.address().port);
    return fetch(target, init);
  };
  await loadOllama('e4b', signal, () => {}, request);
  const result = await runMedicalApi({ notes: EXAMPLE, task: 'summary', variant: 'e4b', synthetic: true },
    { provider: 'ollama', allowRemote: false, deployment: '', url: '', token: '' }, signal, request);
  assert.equal(result.text, 'OK');
  assert.deepEqual(calls.map(([method, path]) => [method, path]), [
    ['GET', '/v1/models'], ['POST', '/api/generate'], ['POST', '/v1/chat/completions'],
  ]);
  assert.equal(calls[0][2], '');
  assert.equal(JSON.parse(calls[1][2]).prompt, '');
  assert.equal(JSON.parse(calls[2][2]).messages[1].content, EXAMPLE);
});

test('the selector only permits the two fixed loopback addresses', () => {
  assert.equal(ollamaOrigin(ollamaPort('11435')), 'http://127.0.0.1:11435');
  for (const value of [null, '11434', '11436', '11435@somewhere.test', 'https://other.test', '11435/foo', '//other.test']) {
    assert.equal(ollamaOrigin(ollamaPort(value)), OLLAMA_ORIGIN);
    assert.equal(ollamaOrigin(value), OLLAMA_ORIGIN);
  }
});

test('the temporary session uses the chosen port for catalog, download, warmup and a single chat', async () => {
  const routes = [];
  const request = async (url, init) => {
    const route = new URL(url);
    assert.equal(route.origin, 'http://127.0.0.1:11435');
    assert.equal(init.headers?.Authorization, undefined);
    assert.equal(init.mode, 'cors');
    routes.push(route.pathname);
    if (route.pathname === '/v1/models') return Response.json({ data: [] });
    if (route.pathname === '/api/pull') return new Response('{"status":"success"}');
    if (route.pathname === '/api/generate') return Response.json({ done: true });
    return Response.json({ choices: [{ message: { content: 'ok' } }] });
  };
  await loadOllama('e4b', signal, () => {}, request, 11435);
  await runMedicalApi({ task: 'summary', notes: EXAMPLE, variant: 'e4b', synthetic: true },
    { provider: 'ollama', port: 11435, token: 'unused', deployment: '', url: 'https://untrusted.invalid', allowRemote: false },
    signal, request);
  assert.deepEqual(routes, ['/v1/models', '/api/pull', '/api/generate', CHAT_ROUTE]);
});

test('an opaque HEAD is diagnostic only, never a successful catalog lookup or a reason to download', async () => {
  const calls = [];
  await assert.rejects(loadOllama('e4b', signal, () => {}, async (url, options) => {
    calls.push([String(url), options]);
    if (options.mode === 'cors') throw new TypeError('Failed to fetch');
    return { type: 'opaque' };
  }, 11435), /porta 11435 respondeu.*OLLAMA_ORIGINS/);
  assert.deepEqual(calls.map(([url]) => url), ['http://127.0.0.1:11435/v1/models', 'http://127.0.0.1:11435/']);
  const head = calls[1][1];
  assert.equal(head.method, 'HEAD');
  assert.equal(head.mode, 'no-cors');
  assert.equal(head.credentials, 'omit');
  assert.equal(head.redirect, 'error');
  assert.equal(head.body, undefined);
  assert.equal(head.headers, undefined);
});

test('a pending permission or failed POST never triggers a second request', async t => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'permissions');
  t.after(() => {
    if (original) Object.defineProperty(navigator, 'permissions', original);
    else delete navigator.permissions;
  });
  let state = 'prompt';
  Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query: async () => ({ state }) } });
  const methods = [];
  const failed = async (_url, init) => { methods.push(init.method ?? 'GET'); throw new TypeError(); };
  await assert.rejects(hasOllamaModel('e4b', signal, failed), /pendente/);
  state = 'granted';
  await assert.rejects(requestOllama(CHAT_ROUTE, signal, failed, { body: '{}' }), /porta 11434/);
  assert.deepEqual(methods, ['GET', 'POST']);
});

test('changing sessions while checking the port cancels the diagnostic', async () => {
  const job = new AbortController();
  await assert.rejects(hasOllamaModel('e4b', job.signal, async (_url, init) => {
    if (init.method === 'HEAD') {
      job.abort();
      assert.equal(init.signal.aborted, true);
      return { type: 'opaque' };
    }
    throw new TypeError();
  }), { name: 'AbortError' });
});
