import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';
import { BUNDLE, inspectCache, noSpace, noStorage, removeCache } from './medgemma-cache.ts';
import { acquireModel, ModelFileError, openDownload, verifyStream } from './medgemma-download.ts';
import { loadOllama, readPull } from './ollama-load.ts';
import type { BrowserEvent, BrowserRequest } from './medicine.ts';

const fixture = new TextEncoder().encode('synthetic sample');
const digest = { size: fixture.length, sha256: createHash('sha256').update(fixture).digest('hex') };
const chunks = (...values: Uint8Array[]) => new ReadableStream({
  start(controller) { values.forEach(value => controller.enqueue(value)); controller.close(); },
});

test('browser download targets only the pinned litert-community file, without cookies or token in the URL', async () => {
  let requests = 0;
  const body = await openDownload(' hf_sample ', async (url, init) => {
    requests++;
    assert.match(url, /^https:\/\/huggingface\.co\/litert-community\/medgemma-2-e4b-it-litert-lm\/resolve\/[a-f0-9]{40}\/medgemma-2-e4b-it\.litertlm$/);
    assert.equal(init?.credentials, 'omit');
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.referrerPolicy, 'no-referrer');
    assert.equal(init?.headers?.Authorization, 'Bearer hf_sample');
    assert.equal(init?.body, undefined);
    return new Response(fixture);
  });
  assert.equal(requests, 1);
  assert.deepEqual(await new Response(body).bytes(), fixture);
});

test('missing access or provider errors never echo response bodies or credentials', async () => {
  await assert.rejects(openDownload('', async () => assert.fail('unexpected download')), /token/);
  for (const status of [401, 403, 206, 404, 429, 503]) {
    await assert.rejects(openDownload('hf_private', async () => new Response('private', { status })),
      e => e instanceof ModelFileError && !e.message.includes('private') && (status > 403 || status === 206 || /termos/.test(e.message)));
  }
  await assert.rejects(openDownload('hf_private', async () => { throw new Error('private'); }), /Sem conexão/);
});

test('file is saved only after incremental SHA-256 and byte count match', async () => {
  const calls: string[] = [];
  const target = { write: async value => { calls.push('write ' + value.byteLength); }, close: async () => { calls.push('close'); }, abort: async () => { calls.push('abort'); } };
  const progress: number[] = [];
  await verifyStream(chunks(fixture.slice(0, 4), fixture.slice(4)), n => progress.push(n), target, digest);
  assert.deepEqual(calls, ['write 4', 'write 12', 'close']);
  assert.deepEqual(progress, [digest.size]);
  for (const [data, reason] of [[fixture.slice(2), /incompleto/], [new Uint8Array(17), /excede/], [new Uint8Array(16), /SHA-256/]]) {
    calls.length = 0;
    await assert.rejects(verifyStream(chunks(data), () => {}, target, digest), reason);
    assert.equal(calls.at(-1), 'abort');
    assert.ok(!calls.includes('close'));
  }
  calls.length = 0;
  await assert.rejects(verifyStream(chunks(fixture), () => {}, {
    ...target, write: async () => { throw new DOMException('', 'QuotaExceededError'); },
  }, digest), { name: 'QuotaExceededError' });
  assert.deepEqual(calls, ['abort']);
});

test('cache probe handles blocked storage, low quota, previously saved file and exact removal', async t => {
  t.after(() => { delete globalThis.FileSystemFileHandle; });
  globalThis.FileSystemFileHandle = class { createWritable() {} };
  let size = 0;
  const names = new Set();
  const storage = {
    estimate: async () => ({ quota: BUNDLE.size, usage: 1 }),
    getDirectory: async () => ({
      getFileHandle: async (name, options) => {
        assert.equal(options.create, false);
        names.add(name);
        return { getFile: async () => ({ size }) };
      },
      removeEntry: async name => { names.add(name); size = 0; },
    }),
  };
  assert.equal((await inspectCache({})).issue, noStorage);
  assert.equal((await inspectCache(storage)).issue, noSpace);
  size = BUNDLE.size;
  assert.deepEqual(await inspectCache(storage), { cached: true });
  await removeCache(storage);
  assert.equal(names.size, 1);
  assert.equal(size, 0);
});

test('a verified download reopens from the browser cache without another Hub request', async t => {
  const original = { ...BUNDLE };
  const parts = [];
  let stored: File | undefined;
  Object.assign(BUNDLE, digest);
  const handle = {
    createWritable: async () => ({
      write: async bytes => { parts.push(bytes); },
      close: async () => { stored = new File(parts, 'model.litertlm'); },
      abort: async () => { parts.length = 0; },
    }),
    getFile: async () => stored,
  };
  const storage = { getDirectory: async () => ({ getFileHandle: async () => handle }) };
  Object.defineProperty(navigator, 'storage', { value: storage, configurable: true });
  t.after(() => { delete navigator.storage; Object.assign(BUNDLE, original); });
  const network = t.mock.method(globalThis, 'fetch', async () => new Response(fixture));
  await acquireModel({ kind: 'download', token: 'hf_test' }, () => {});
  assert.equal((await inspectCache()).cached, true);
  const file = await acquireModel({ kind: 'cache' }, () => {});
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), fixture);
  assert.equal(network.mock.callCount(), 1);
});

test('local copies and manual import never fetch, and recheck the pinned digest', async t => {
  const wrong = new File([fixture], 'medgemma-2-e4b-it.litertlm');
  const fake = { size: BUNDLE.size, stream: () => chunks(fixture) };
  const storage = { getDirectory: async () => ({ getFileHandle: async () => ({ getFile: async () => fake }) }) };
  Object.defineProperty(navigator, 'storage', { value: storage, configurable: true });
  t.after(() => { delete navigator.storage; });
  const network = t.mock.method(globalThis, 'fetch');
  await assert.rejects(acquireModel({ kind: 'file', file: wrong }, () => {}), /4,69 GB/);
  await assert.rejects(acquireModel({ kind: 'cache' }, () => {}), /incompleto/);
  assert.equal(network.mock.callCount(), 0);
});

test('Ollama reuses installed tags and pulls missing tags locally before warming without a prompt', async () => {
  for (const [key, tag] of [['e4b', 'medgemma2:e4b'], ['moe', 'medgemma2:26b']]) {
    for (const installed of [false, true]) {
      const paths = [];
      const steps = [];
      await loadOllama(key, new AbortController().signal, step => steps.push(step), async (url, init) => {
        assert.equal(url.origin, 'http://127.0.0.1:11434');
        assert.equal(init.redirect, 'error');
        assert.equal(init.credentials, 'omit');
        assert.equal(init.headers?.Authorization, undefined);
        paths.push(url.pathname);
        if (url.pathname === '/v1/models') return Response.json({ data: installed ? [{ id: tag }] : [] });
        const params = JSON.parse(init.body);
        if (url.pathname === '/api/pull') {
          assert.deepEqual(params, { model: tag, stream: true });
          const data = new TextEncoder().encode('{"status":"pulling","total":50,"completed":10}\n{"status":"success"}');
          return new Response(chunks(data.slice(0, 17), data.slice(17)));
        }
        assert.deepEqual(params, { model: tag, stream: false, prompt: '', keep_alive: '5m' });
        return Response.json({ done: true });
      });
      assert.deepEqual(paths, installed ? ['/v1/models', '/api/generate'] : ['/v1/models', '/api/pull', '/api/generate']);
      assert.equal(steps.some(step => step.loaded === 10 && step.total === 50), !installed);
    }
  }
});

test('interrupted, aborted and failed Ollama pulls never report a successful load', async () => {
  for (const payload of ['{"status":"pulling"}', '{"error":"private"}', 'not-json']) {
    await assert.rejects(readPull(new Response(payload).body!, () => {}), error => !error.message.includes('private'));
  }
  let count = 0;
  await assert.rejects(loadOllama('moe', AbortSignal.abort(), () => {}, async () => {
    count++;
    return Response.json({ data: [] });
  }), { name: 'AbortError' });
  assert.equal(count, 0);
});

test('medical worker prepares once, isolates repeated cases and activates vision only when needed', async () => {
  const events: BrowserEvent[] = [];
  const engines = [];
  const conversations = [];
  let downloads = 0;
  let releases = 0;
  let handle: (event: { data: BrowserRequest }) => Promise<void>;
  const file = new File([fixture], 'fake.litertlm');
  const engine = {
    delete: async () => { releases++; },
    createConversation: async config => {
      const item = { config, deleted: false };
      conversations.push(item);
      return {
        sendMessage: async payload => { item.payload = payload; return { content: 'test' }; },
        delete: async () => { item.deleted = true; },
      };
    },
  };
  const self = {
    postMessage: message => events.push(message),
    addEventListener: (_name, fn) => { handle = fn; },
  };
  const code = transpileModule(readFileSync(new URL('../worker/medicine.worker.ts', import.meta.url), 'utf8'),
    { compilerOptions: { target: ScriptTarget.ES2022, module: ModuleKind.CommonJS } }).outputText;
  runInNewContext(code, { self, exports: {}, URL, fetch, require: name => {
    if (name === '@litert-lm/core') return {
      Backend: { GPU: 'webgpu' },
      Engine: { create: async options => { engines.push(options); return engine; } },
      loadLiteRtLm: async assets => assert.equal(self.Module.locateFile('engine.wasm'), assets + 'engine.wasm'),
    };
    if (name === '../lib/medgemma-download') return {
      ModelFileError, acquireModel: async () => { downloads++; return file; },
    };
    throw new Error(name);
  } });
  await handle!({ data: { type: 'load', source: { kind: 'download', token: 'hf_test' }, assets: 'https://example.test/lab/litert/' } });
  assert.equal(events.at(-1)?.type, 'ready');
  for (const prompt of ['one', 'two', 'three']) {
    await handle!({ data: { type: 'generate', system: 'test', prompt, image: prompt === 'three' ? 'data:image/jpeg;base64,AA==' : undefined } });
    assert.equal(events.at(-1)?.type, 'answer');
  }
  assert.equal(downloads, 1);
  assert.equal(engines.length, 2);
  assert.equal(engines[0].model, file);
  assert.equal(engines[0].visionBackend, undefined);
  assert.equal(engines[1].visionBackend, 'webgpu');
  assert.equal(releases, 1);
  assert.equal(conversations.length, 3);
  assert.ok(conversations.every(item => item.deleted));
  assert.equal(conversations[1].payload, 'two');
  assert.ok(!JSON.stringify(events).includes('hf_test'));
});
