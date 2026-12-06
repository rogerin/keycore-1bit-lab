import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';
import { GenerationMetricsTracker } from './metrics.ts';
import { getModel, type ModelKey } from './models.ts';
import type { WorkerCommand, WorkerEvent } from '../types.ts';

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
  const tokenizer = Object.assign(
    () => makeInputs('warmup', 2),
    { apply_chat_template: () => makeInputs(`run-${runCount + 1}`, inputTokens) },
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
    navigator: { gpu: { requestAdapter: async () => ({ features: { has: () => true }, info: { description: 'Test adapter' } }) } },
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
    events, tensors, releaseOrder, send, waitFor,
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
    generate(requestId: string, modelKey: ModelKey = 'bonsai-1.7b', maxNewTokens = 256) {
      send({ type: 'generate', modelKey, requestId, messages: [{ role: 'user', content: 'Olá' }], maxNewTokens });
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
