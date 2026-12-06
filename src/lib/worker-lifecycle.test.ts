import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';
import { GenerationMetricsTracker } from './metrics.ts';
import { getModel, type ModelKey } from './models.ts';
import * as contextLimits from './context-limits.ts';
import type { CapacityHints } from './context-limits.ts';
import type { ChatMessage, WorkerCommand, WorkerEvent } from '../types.ts';

// Exercise the real Worker message handler with controlled native boundaries.
// These tests validate lifecycle/recovery behavior, not GPU inference quality.
const compiledWorker = transpileModule(
  readFileSync(new URL('../worker/inference.worker.ts', import.meta.url), 'utf8'),
  { compilerOptions: { target: ScriptTarget.ES2022, module: ModuleKind.CommonJS } },
).outputText;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function createWorkerHarness(settings: {
  inputTokens?: number;
  shaderF16?: boolean;
  hints?: CapacityHints;
  runtimeLimits?: Pick<CapacityHints, 'maxBufferSize' | 'maxStorageBufferBindingSize'>;
  runBehavior?: 'success' | 'reject' | 'hang';
  failWarmup?: boolean;
  failCacheDisposal?: boolean;
  destroyDeviceOnDispose?: boolean;
  aliasCacheOwners?: boolean;
  loseDeviceOnReady?: boolean;
} = {}) {
  const events: WorkerEvent[] = [];
  const releaseOrder: string[] = [];
  const tensors: FakeTensor[] = [];
  const lost = deferred<{ reason: string; message: string }>();
  const heldRun = deferred<void>();
  const errorListeners = new Set<(event: { error: unknown }) => void>();
  const device = {
    limits: settings.runtimeLimits,
    lost: lost.promise,
    addEventListener: (_type: string, listener: (event: { error: unknown }) => void) => errorListeners.add(listener),
    removeEventListener: (_type: string, listener: (event: { error: unknown }) => void) => errorListeners.delete(listener),
  };
  let listener!: (event: { data: WorkerCommand }) => void;
  let generateCalls = 0;
  let pipelineCalls = 0;
  let pipelineDisposals = 0;
  let inputTokens = settings.inputTokens ?? 4;
  let runCount = 0;
  const waiters: Array<{ match: (event: WorkerEvent) => boolean; resolve: (event: WorkerEvent) => void }> = [];

  class FakeTensor {
    ort_tensor: { location: string; releases: number; fail: boolean };
    dims: number[];
    label: string;
    constructor(label: string, count = 1, gpu = false, fail = false, owner?: FakeTensor['ort_tensor']) {
      this.label = label;
      this.dims = [1, count];
      this.ort_tensor = owner ?? { location: gpu ? 'gpu-buffer' : 'cpu', releases: 0, fail };
      tensors.push(this);
    }
    get location() { return this.ort_tensor.location; }
    dispose() {
      this.ort_tensor.releases += 1;
      releaseOrder.push(this.label);
      if (this.ort_tensor.fail) throw new Error(`Cannot release ${this.label}`);
      this.ort_tensor.location = 'none';
    }
  }
  class FakeCache {}
  class FakeStoppingCriteria {
    interrupted = false;
    reset() { this.interrupted = false; }
    interrupt() { this.interrupted = true; }
  }
  type StreamOptions = { callback_function: (text: string) => void; token_callback_function: (ids: bigint[]) => void };
  class FakeStreamer {
    options: StreamOptions;
    constructor(_tokenizer: unknown, options: StreamOptions) { this.options = options; }
  }
  type GenerationOptions = {
    past_key_values: Record<string, FakeTensor>;
    streamer?: FakeStreamer;
    do_sample: boolean;
  };
  const makeInputs = (prefix: string, count: number) => ({
    input_ids: new FakeTensor(`${prefix}-ids`, count),
    attention_mask: new FakeTensor(`${prefix}-mask`, count),
  });
  const templateCalls: { messages: ChatMessage[]; options: Record<string, boolean> }[] = [];
  const tokenizer = Object.assign(
    () => makeInputs('warmup', 2),
    { apply_chat_template: (messages: ChatMessage[], options: Record<string, boolean>) => {
      templateCalls.push({ messages, options });
      return options.return_tensor ? makeInputs(`run-${runCount + 1}`, inputTokens) : Array(inputTokens).fill(0);
    } },
  );
  const candidate = {
    tokenizer,
    model: {
      async generate(options: GenerationOptions) {
        generateCalls += 1;
        assert.equal(options.do_sample, false);
        const warmup = !options.streamer;
        const prefix = warmup ? 'warmup' : `run-${++runCount}`;
        const key = new FakeTensor(`${prefix}-key`, 1, true, !warmup && settings.failCacheDisposal);
        options.past_key_values['past_key_values.0.key'] = key;
        options.past_key_values['past_key_values.0.value'] = new FakeTensor(
          `${prefix}-value`, 1, true, false, settings.aliasCacheOwners ? key.ort_tensor : undefined,
        );
        if (warmup && settings.failWarmup) throw new Error('OrtRun warmup failed');
        if (!warmup && settings.runBehavior === 'reject') {
          throw new Error('failed to call OrtRun: BufferManager::Download map async was not successful');
        }
        if (!warmup && settings.runBehavior === 'hang') await heldRun.promise;
        if (options.streamer) {
          options.streamer.options.token_callback_function([101n]);
          options.streamer.options.callback_function('Resposta');
          await Promise.resolve();
          options.streamer.options.token_callback_function([102n]);
          options.streamer.options.callback_function(' local');
        }
        return new FakeTensor(`${prefix}-output`);
      },
    },
    async dispose() {
      pipelineDisposals += 1;
      releaseOrder.push('pipeline');
      if (settings.destroyDeviceOnDispose) lost.resolve({ reason: 'destroyed', message: 'intentional release' });
    },
  };
  const transformers = {
    DynamicCache: FakeCache,
    Tensor: FakeTensor,
    TextStreamer: FakeStreamer,
    InterruptableStoppingCriteria: FakeStoppingCriteria,
    env: { version: '4.3.2', backends: { onnx: { wasm: {}, webgpu: { device }, versions: { web: 'test-runtime' } } } },
    pipeline: async () => { pipelineCalls += 1; return candidate; },
  };
  runInNewContext(compiledWorker, {
    exports: {}, Error, console, performance,
    isSecureContext: true,
    navigator: {
      deviceMemory: settings.hints?.deviceMemoryGiB,
      gpu: { requestAdapter: async () => ({ limits: settings.hints, features: { has: () => settings.shaderF16 ?? true }, info: { description: 'Test adapter' } }) },
    },
    addEventListener: (_type: string, callback: typeof listener) => { listener = callback; },
    postMessage: (event: WorkerEvent) => {
      events.push(event);
      if (event.type === 'ready' && settings.loseDeviceOnReady) lost.resolve({ reason: 'unknown', message: 'loss at load completion' });
      for (const waiter of [...waiters]) {
        if (waiter.match(event)) { waiters.splice(waiters.indexOf(waiter), 1); waiter.resolve(event); }
      }
    },
    require: (name: string) => {
      if (name === '@huggingface/transformers') return transformers;
      if (name.endsWith('/metrics.ts')) return { GenerationMetricsTracker };
      if (name.endsWith('/models.ts')) return { getModel };
      if (name.endsWith('/context-limits.ts')) return contextLimits;
      throw new Error(`Unexpected dependency ${name}`);
    },
  }, { filename: 'inference.worker.ts' });
  function send(command: WorkerCommand) {
    // Real postMessage delivers another task, after current microtasks finish.
    void nextTurn().then(() => listener({ data: command }));
  }
  async function waitFor<T extends WorkerEvent['type']>(type: T, extra: (event: Extract<WorkerEvent, { type: T }>) => boolean = () => true) {
    const match = (event: WorkerEvent) => event.type === type && extra(event as Extract<WorkerEvent, { type: T }>);
    const existing = events.find(match);
    if (existing) return existing as Extract<WorkerEvent, { type: T }>;
    return new Promise<Extract<WorkerEvent, { type: T }>>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`Worker did not emit ${type}`)), 2000);
      waiters.push({ match, resolve: (event) => { clearTimeout(timeout); resolve(event as Extract<WorkerEvent, { type: T }>); } });
    });
  }
  return {
    events, tensors, templateCalls, releaseOrder, send, waitFor,
    get generateCalls() { return generateCalls; },
    get pipelineCalls() { return pipelineCalls; },
    get pipelineDisposals() { return pipelineDisposals; },
    setInputTokens: (count: number) => { inputTokens = count; },
    loseDevice: () => lost.resolve({ reason: 'unknown', message: 'device lost during inference' }),
    releaseHeldRun: () => heldRun.resolve(),
    async load(modelKey: ModelKey = 'bonsai-1.7b') {
      send({ type: 'load', modelKey });
      return waitFor('ready', (event) => event.modelKey === modelKey);
    },
    generate(requestId: string, modelKey: ModelKey = 'bonsai-1.7b', maxNewTokens = 256, contextLimit = 2048) {
      send({ type: 'generate', modelKey, requestId, messages: [{ role: 'user', content: 'Olá' }], maxNewTokens, contextLimit });
    },
  };
}

test('successful repeated runs release cache/input/output owners before completion and keep streaming metrics', async () => {
  const worker = createWorkerHarness({ aliasCacheOwners: true });
  await worker.load();
  for (const id of ['first', 'second', 'third']) {
    worker.generate(id);
    const complete = await worker.waitFor('complete', (event) => event.requestId === id);
    assert.equal(complete.text, 'Resposta local');
    assert.equal(complete.metrics.outputTokens, 2);
    assert.equal(complete.stopped, false);
    for (const tensor of worker.tensors) assert.equal(tensor.ort_tensor.releases, 1, tensor.label);
  }
  assert.equal(worker.pipelineCalls, 1);
  assert.equal(worker.pipelineDisposals, 0);
});

test('OrtRun rejection retires the runtime and never reuses it after the terminal recovery event', async () => {
  const worker = createWorkerHarness({ runBehavior: 'reject' });
  await worker.load();
  worker.generate('failed');
  const error = await worker.waitFor('error', (event) => event.requestId === 'failed');
  assert.equal(error.recovery, 'reload-worker');
  assert.equal(error.code, 'MODEL_EXECUTION_FAILED');
  assert.equal(error.phase, 'prefill');
  assert.equal(error.inputTokens, 4);
  assert.match(JSON.parse(error.detail!).error.message, /map async/);
  assert.equal(worker.pipelineDisposals, 1);
  for (const tensor of worker.tensors) assert.equal(tensor.ort_tensor.releases, 1, tensor.label);
  const terminalLength = worker.events.length;
  worker.generate('must-not-run');
  worker.send({ type: 'load', modelKey: 'qwen3-0.6b' });
  worker.send({ type: 'reset' });
  await nextTurn(); await nextTurn();
  assert.equal(worker.generateCalls, 2);
  assert.equal(worker.pipelineCalls, 1);
  assert.equal(worker.events.length, terminalLength);
});

test('one failing tensor release does not skip other releases or announce completion', async () => {
  const worker = createWorkerHarness({ failCacheDisposal: true });
  await worker.load();
  worker.generate('cleanup-failed');
  const error = await worker.waitFor('error', (event) => event.requestId === 'cleanup-failed');
  assert.equal(error.code, 'RESOURCE_CLEANUP_FAILED');
  assert.equal(error.recovery, 'reload-worker');
  assert.equal(JSON.parse(error.detail!).cleanupErrors.length, 1);
  for (const tensor of worker.tensors) assert.equal(tensor.ort_tensor.releases, 1, tensor.label);
  assert.equal(worker.pipelineDisposals, 1);
  assert.equal(worker.events.some((event) => event.type === 'complete'), false);
});

test('context validation rejects before OrtRun and leaves the loaded model usable', async () => {
  const worker = createWorkerHarness({ inputTokens: 1800 });
  await worker.load();
  worker.generate('too-long', 'bonsai-1.7b', 512);
  const error = await worker.waitFor('error', (event) => event.requestId === 'too-long');
  assert.equal(error.code, 'CONTEXT_LIMIT');
  assert.equal(error.recovery, undefined);
  assert.equal(error.inputTokens, 1800);
  assert.equal(worker.generateCalls, 1);
  assert.equal(worker.pipelineDisposals, 0);
  worker.setInputTokens(4);
  worker.generate('shorter');
  await worker.waitFor('complete', (event) => event.requestId === 'shorter');
  assert.equal(worker.pipelineCalls, 1);
});

const eligibleHints = { deviceMemoryGiB: 8, maxBufferSize: 1024 ** 3, maxStorageBufferBindingSize: 1024 ** 3 };

test('ternary preflight blocks an unsupported GPU or cold-start budget before downloading', async () => {
  const noF16 = createWorkerHarness({ hints: eligibleHints, shaderF16: false });
  const smallRam = createWorkerHarness({ hints: { ...eligibleHints, deviceMemoryGiB: 2.5 } });
  for (const worker of [noF16, smallRam]) {
    worker.send({ type: 'load', modelKey: 'ternary-bonsai-1.7b' });
    const error = await worker.waitFor('error');
    assert.match(error.message, worker === noF16 ? /q2f16.*shader-f16/ : /carga inicial/);
    assert.equal(error.recovery, undefined);
    assert.equal(worker.pipelineCalls, 0);
  }
});

test('preview and generation apply the same full chat template and a 4096 window admits 2923 + 256', async () => {
  const worker = createWorkerHarness({ inputTokens: 2923, hints: eligibleHints });
  const modelKey = 'qwen3-0.6b';
  const ready = await worker.load(modelKey);
  assert.equal(ready.limits.maxContextTokens, 4096);
  const messages: ChatMessage[] = [
    { role: 'system', content: 'Responda em português.' },
    { role: 'user', content: 'Primeira pergunta' },
    { role: 'assistant', content: 'Primeira resposta' },
    { role: 'user', content: 'Próxima pergunta' },
  ];
  const before = worker.tensors.length;
  worker.send({ type: 'count', previewId: 'draft', modelKey, messages });
  const preview = await worker.waitFor('counted');
  assert.equal(preview.previewId, 'draft');
  assert.equal(preview.inputTokens, 2923);
  assert.equal(worker.tensors.length, before);
  assert.equal(worker.generateCalls, 1); // warmup only
  const options = { modelKey, messages, maxNewTokens: 256 };
  worker.send({ type: 'generate', requestId: 'small', contextLimit: 2048, ...options });
  const error = await worker.waitFor('error');
  assert.equal(error.code, 'CONTEXT_LIMIT');
  assert.equal(error.recovery, undefined);
  worker.send({ type: 'generate', requestId: 'larger', contextLimit: 4096, ...options });
  const complete = await worker.waitFor('complete');
  assert.equal(complete.metrics.inputTokens, preview.inputTokens);
  assert.equal(complete.generation.contextLimit, 4096);
  assert.equal(complete.generation.maxNewTokens, 256);
  assert.equal(complete.generation.maxInputTokens, 3840);
  assert.equal(complete.generation.limits?.maxContextTokens, 4096);
  assert.equal(worker.templateCalls.length, 3);
  for (const call of worker.templateCalls) {
    assert.deepEqual(call.messages, messages);
    assert.equal(call.options.tokenize, true);
    assert.equal(call.options.add_generation_prompt, true);
    assert.equal(call.options.truncation, false);
    assert.equal(call.options.enable_thinking, false);
  }
  assert.equal(worker.generateCalls, 2);
  // Generation independently counts the actual message even after a valid preview.
  worker.setInputTokens(3841);
  worker.send({ type: 'generate', requestId: 'one-over', contextLimit: 4096, ...options });
  assert.equal((await worker.waitFor('error', event => event.requestId === 'one-over')).inputTokens, 3841);
  assert.equal(worker.generateCalls, 2);
  worker.setInputTokens(3840);
  worker.send({ type: 'generate', requestId: 'exact-boundary', contextLimit: 4096, ...options });
  await worker.waitFor('complete', event => event.requestId === 'exact-boundary');
});

test('worker rejects forged limits, fractional and non-finite values before tokenization', async () => {
  const worker = createWorkerHarness();
  const ready = await worker.load();
  assert.equal(ready.limits.maxContextTokens, 2048);
  const cases = [
    [4096, 128, 'DEVICE_CONTEXT_LIMIT'], [2047.5, 128, 'DEVICE_CONTEXT_LIMIT'],
    [255, 1, 'DEVICE_CONTEXT_LIMIT'], [NaN, 64, 'DEVICE_CONTEXT_LIMIT'],
    [2048, 513, 'OUTPUT_LIMIT'], [256, 256, 'OUTPUT_LIMIT'], [2048, 0, 'OUTPUT_LIMIT'],
    [2048, 128.5, 'OUTPUT_LIMIT'], [2048, Infinity, 'OUTPUT_LIMIT'],
  ] as const;
  for (const [context, output, code] of cases) {
    const requestId = `invalid-${context}-${output}`;
    worker.generate(requestId, 'bonsai-1.7b', output, context);
    const error = await worker.waitFor('error', event => event.requestId === requestId);
    assert.equal(error.code, code);
    assert.equal(error.recovery, undefined);
  }
  assert.equal(worker.templateCalls.length, 0);
  assert.equal(worker.generateCalls, 1);
});

test('ready and worker validation use the smaller actual runtime device limits', async () => {
  const runtimeLimits = { maxBufferSize: 64 * 1024 ** 2, maxStorageBufferBindingSize: 64 * 1024 ** 2 };
  const worker = createWorkerHarness({ hints: eligibleHints, runtimeLimits });
  const modelKey = 'qwen2.5-0.5b';
  const ready = await worker.load(modelKey);
  const expected = contextLimits.getContextLimits(getModel(modelKey), { ...eligibleHints, ...runtimeLimits });
  assert.equal(ready.limits.maxInputTokens, expected.maxInputTokens);
  assert.ok(expected.maxInputTokens! < 512);
  worker.setInputTokens(expected.maxInputTokens! + 1);
  worker.generate('runtime-guard', modelKey);
  const error = await worker.waitFor('error');
  assert.equal(error.code, 'MODEL_INPUT_LIMIT');
  assert.equal(JSON.parse(error.detail!).maxInputTokens, expected.maxInputTokens);
  assert.equal(worker.generateCalls, 1);
});

test('insufficient adapter or runtime budget blocks inference without triggering recovery', async () => {
  const adapter = createWorkerHarness({ hints: { ...eligibleHints, deviceMemoryGiB: 1 } });
  const runtime = createWorkerHarness({
    hints: eligibleHints, runtimeLimits: { maxBufferSize: 1024, maxStorageBufferBindingSize: 1024 },
    destroyDeviceOnDispose: true,
  });
  for (const worker of [adapter, runtime]) {
    worker.send({ type: 'load', modelKey: 'qwen3-0.6b' });
    const error = await worker.waitFor('error');
    assert.equal(error.code, 'DEVICE_CONTEXT_LIMIT');
    assert.equal(error.recovery, undefined);
    assert.equal(worker.generateCalls, 0);
    assert.equal(worker.events.some(event => event.type === 'ready'), false);
  }
  assert.equal(adapter.pipelineCalls, 0);
  assert.equal(runtime.pipelineDisposals, 1);
});

test('invalid previews stay outside generation state and do not dispatch model calls', async () => {
  const worker = createWorkerHarness();
  await worker.load();
  const before = worker.events.length;
  worker.send({ type: 'count', previewId: 'stale-model', modelKey: 'qwen3-0.6b', messages: [{ role: 'user', content: 'Olá' }] });
  await worker.waitFor('count-error', event => event.previewId === 'stale-model');
  worker.send({ type: 'count', previewId: 'invalid', modelKey: 'bonsai-1.7b', messages: [] });
  await worker.waitFor('count-error', event => event.previewId === 'invalid');
  assert.deepEqual(worker.events.slice(before).map(event => event.type), ['count-error', 'count-error']);
  assert.equal(worker.generateCalls, 1);
});

test('Qwen2.5 prefill guard rejects 513 tokens without truncation or restart and accepts the 512 boundary', async () => {
  const worker = createWorkerHarness({ inputTokens: 513 });
  await worker.load('qwen2.5-0.5b');
  worker.generate('over-limit', 'qwen2.5-0.5b');
  const error = await worker.waitFor('error', (event) => event.requestId === 'over-limit');
  assert.equal(error.code, 'MODEL_INPUT_LIMIT');
  assert.equal(error.recovery, undefined);
  assert.equal(error.modelKey, 'qwen2.5-0.5b');
  assert.equal(error.inputTokens, 513);
  assert.equal(JSON.parse(error.detail!).maxInputTokens, 512);
  assert.equal(worker.generateCalls, 1);
  worker.setInputTokens(512);
  worker.generate('at-limit', 'qwen2.5-0.5b');
  const complete = await worker.waitFor('complete', (event) => event.requestId === 'at-limit');
  assert.equal(complete.metrics.inputTokens, 512);
  assert.equal(worker.pipelineCalls, 1);
});

test('device loss can retire a hung native call without freeing an in-flight session or emitting late output', async () => {
  const worker = createWorkerHarness({ runBehavior: 'hang' });
  await worker.load();
  worker.generate('device-lost');
  await worker.waitFor('phase', (event) => event.requestId === 'device-lost' && event.phase === 'prefill');
  await nextTurn();
  worker.loseDevice();
  const error = await worker.waitFor('error', (event) => event.requestId === 'device-lost');
  assert.equal(error.code, 'GPU_DEVICE_LOST');
  assert.equal(error.recovery, 'reload-worker');
  assert.equal(JSON.parse(error.detail!).pendingNativeCall, true);
  assert.equal(worker.pipelineDisposals, 0);
  const terminalLength = worker.events.length;
  worker.releaseHeldRun();
  await nextTurn(); await nextTurn();
  assert.equal(worker.events.length, terminalLength);
  const replacement = createWorkerHarness();
  await replacement.load();
  replacement.generate('recovered');
  await replacement.waitFor('complete', (event) => event.requestId === 'recovered');
});

test('warmup failure releases owned tensors and candidate pipeline without reporting ready', async () => {
  const worker = createWorkerHarness({ failWarmup: true });
  worker.send({ type: 'load', modelKey: 'bonsai-1.7b' });
  const error = await worker.waitFor('error');
  assert.equal(error.code, 'MODEL_WARMUP_FAILED');
  assert.equal(error.recovery, 'reload-worker');
  assert.equal(worker.pipelineDisposals, 1);
  for (const tensor of worker.tensors) assert.equal(tensor.ort_tensor.releases, 1, tensor.label);
  assert.equal(worker.events.some((event) => event.type === 'ready'), false);
});

test('intentional model disposal does not report its destroyed GPUDevice as a runtime failure', async () => {
  const worker = createWorkerHarness({ destroyDeviceOnDispose: true });
  await worker.load();
  worker.send({ type: 'dispose' });
  await worker.waitFor('phase', (event) => event.phase === 'idle');
  await nextTurn();
  assert.equal(worker.pipelineDisposals, 1);
  assert.equal(worker.events.some((event) => event.type === 'error'), false);
});

test('device loss at the ready boundary still reports recovery and retires the loaded pipeline once', async () => {
  const worker = createWorkerHarness({ loseDeviceOnReady: true });
  worker.send({ type: 'load', modelKey: 'bonsai-1.7b' });
  const error = await worker.waitFor('error');
  assert.equal(error.code, 'GPU_DEVICE_LOST');
  assert.equal(error.recovery, 'reload-worker');
  assert.equal(worker.pipelineDisposals, 1);
  await nextTurn();
  assert.equal(worker.events.filter((event) => event.type === 'error').length, 1);
  assert.equal(worker.events.at(-1)?.type, 'error');
});
