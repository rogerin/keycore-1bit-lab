import {
  DynamicCache,
  env,
  InterruptableStoppingCriteria,
  pipeline,
  Tensor,
  TextStreamer,
  type TextGenerationPipeline,
} from '@huggingface/transformers';
import { GenerationMetricsTracker } from '../lib/metrics.ts';
import { getModel, type ModelKey, type ModelSpec } from '../lib/models.ts';
import { getContextLimits, MIN_CONTEXT_TOKENS, type CapacityHints, type ContextLimits } from '../lib/context-limits.ts';
import type { ChatMessage, Phase, RunResult, WorkerCommand, WorkerEvent } from '../types.ts';

// Use a local Worker interface so this module does not add WebWorker globals to
// the React project's DOM type environment.
type WorkerScope = {
  isSecureContext: boolean;
  navigator: {
    deviceMemory?: number;
    gpu?: {
      requestAdapter: () => Promise<{
        info?: { vendor?: string; architecture?: string; description?: string; device?: string };
        features: { has: (name: string) => boolean };
        limits?: BufferLimits;
      } | null>;
    };
  };
  postMessage: (event: WorkerEvent) => void;
  addEventListener: (type: 'message', listener: (event: MessageEvent<WorkerCommand>) => void) => void;
};

const scope = globalThis as unknown as WorkerScope;
const post = (event: WorkerEvent) => {
  // Once a runtime fails, only its final recovery event may reach the UI.
  // A late native GPU operation must not mark an invalid session ready again.
  if (runtimeFailure || recoveryReported) return;
  scope.postMessage(event);
};
const phase = (value: Phase, detail?: string, requestId?: string) => {
  if (runtimeFailure) return;
  currentPhase = value;
  post({ type: 'phase', phase: value, detail, requestId });
};

// Downloads are public model/runtime assets only. No inference endpoint exists.
env.allowLocalModels = false;
// A local HTML file can have WebGPU but no Cache Storage. In that case
// leave the model in memory for this session without requiring a cache.
try { env.useBrowserCache = typeof caches !== 'undefined'; }
catch { env.useBrowserCache = false; }
env.useWasmCache = true;
env.cacheKey = 'keycore-1bit-lab-model-v1';
if (env.backends.onnx.wasm) {
  // GitHub Pages does not supply the isolation headers needed by WASM threads.
  // WebGPU runs inside our dedicated Worker, not ORT's incompatible proxy.
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.proxy = false;
}

let generator: TextGenerationPipeline | null = null;
let loadedModel: ModelSpec | null = null;
let loadedLimits: ContextLimits | null = null;
let loadingModelKey: ModelKey | null = null;
let loadTask: Promise<void> | null = null;
let disposeTask: Promise<void> | null = null;
let lastLoadMs = 0;
type ActiveGeneration = { requestId: string; stopRequested: boolean; inputTokens: number | null; outputTokens: number; generation?: RunResult['generation'] };
let activeRun: ActiveGeneration | null = null;
let deferredAction: 'reset' | 'dispose' | null = null;
const stoppingCriteria = new InterruptableStoppingCriteria();
let currentPhase: Phase = 'idle';
type RuntimeFailure = {
  error: unknown;
  code: string;
  phase: Phase;
  model: ModelSpec | null;
  inputTokens: number | null;
  outputTokens: number;
  generation?: RunResult['generation'];
  cleanupErrors: string[];
  pendingNativeCall: boolean;
};
let runtimeFailure: RuntimeFailure | null = null;
let recoveryReported = false;
let retiredPipeline: TextGenerationPipeline | null = null;
const releasedPipelines = new WeakSet<TextGenerationPipeline>();
type DeviceWatch = { subscribe: (listener: (error: unknown) => void) => () => void; stop: () => void };
let deviceWatch: DeviceWatch | null = null;
type BufferLimits = Pick<CapacityHints, 'maxBufferSize' | 'maxStorageBufferBindingSize'>;
type RuntimeDevice = {
  limits?: BufferLimits;
  lost: Promise<{ reason?: string; message?: string }>;
  addEventListener?: (type: 'uncapturederror', listener: (event: { error?: unknown }) => void) => void;
  removeEventListener?: (type: 'uncapturederror', listener: (event: { error?: unknown }) => void) => void;
};
type RunResources = {
  cache: DynamicCache;
  inputs: { input_ids: Tensor; attention_mask: Tensor; token_type_ids?: Tensor } | null;
  output: Tensor | null;
  pending: boolean;
  abandoned: boolean;
};

function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message;
  return String(error);
}

class RequestValidationError extends Error {
  code: string;
  detail: string;
  constructor(message: string, code: string, detail: Record<string, unknown>) {
    super(message);
    this.name = 'RequestValidationError';
    this.code = code;
    this.detail = JSON.stringify(detail, null, 2);
  }
}

function reportError(error: unknown, requestId?: string, context: { modelKey?: ModelKey; inputTokens?: number } = {}) {
  const message = errorMessage(error);
  const errorPhase = currentPhase;
  phase('error', message, requestId);
  post({
    type: 'error', message, requestId, phase: errorPhase,
    modelKey: context.modelKey ?? loadedModel?.key ?? loadingModelKey ?? undefined,
    inputTokens: context.inputTokens,
    code: error instanceof RequestValidationError ? error.code : undefined,
    detail: error instanceof RequestValidationError ? error.detail : undefined,
  });
}

function stopWatchingDevice() {
  deviceWatch?.stop();
  deviceWatch = null;
}

function invalidateRuntime(error: unknown, code: string, model: ModelSpec | null = loadedModel) {
  if (!runtimeFailure) {
    runtimeFailure = {
      error, code, model, phase: currentPhase,
      inputTokens: activeRun?.inputTokens ?? null,
      outputTokens: activeRun?.outputTokens ?? 0,
      generation: activeRun?.generation,
      cleanupErrors: [], pendingNativeCall: false,
    };
  }
  retiredPipeline ??= generator;
  generator = null;
  loadedModel = null;
  loadedLimits = null;
  lastLoadMs = 0;
  deferredAction = null;
  stoppingCriteria.interrupt();
  stopWatchingDevice();
  return runtimeFailure;
}

function throwIfRuntimeFailed() {
  if (runtimeFailure) throw runtimeFailure.error;
}

function reportRecovery(requestId?: string) {
  if (!runtimeFailure || recoveryReported) return;
  const fault = runtimeFailure;
  const error = fault.error;
  const detail = JSON.stringify({
    code: fault.code,
    phase: fault.phase,
    inputTokens: fault.inputTokens,
    outputTokens: fault.outputTokens,
    generation: fault.generation,
    model: fault.model ? {
      key: fault.model.key, id: fault.model.modelId,
      revision: fault.model.revision, dtype: fault.model.dtype, maxInputTokens: fault.model.maxInputTokens,
    } : null,
    runtimeVersion: env.version,
    onnxRuntimeVersion: env.backends.onnx.versions?.web ?? null,
    error: { name: error instanceof Error ? error.name : 'Error', message: errorMessage(error), stack: error instanceof Error ? error.stack : undefined },
    cleanupErrors: fault.cleanupErrors,
    pendingNativeCall: fault.pendingNativeCall,
    at: new Date().toISOString(),
  }, null, 2);
  recoveryReported = true;
  scope.postMessage({
    type: 'error', requestId, code: fault.code, detail, recovery: 'reload-worker',
    phase: fault.phase, modelKey: fault.model?.key, inputTokens: fault.inputTokens ?? undefined,
    message: 'O motor local interrompeu esta operação e precisa ser reiniciado. Sua mensagem e os resultados da sessão foram preservados.',
  });
}

async function releaseFailedPipeline(candidate: TextGenerationPipeline | null, pending = false) {
  if (!runtimeFailure) return;
  runtimeFailure.pendingNativeCall ||= pending;
  // If device loss leaves OrtRun unresolved, freeing its WASM session while it
  // is running risks use-after-free. The recovery event makes the UI terminate
  // this Worker instead. No further commands or late output are accepted here.
  const pipelineToRelease = candidate ?? retiredPipeline;
  if (!pipelineToRelease || runtimeFailure.pendingNativeCall || releasedPipelines.has(pipelineToRelease)) return;
  releasedPipelines.add(pipelineToRelease);
  if (retiredPipeline === pipelineToRelease) retiredPipeline = null;
  try {
    await pipelineToRelease.dispose();
  } catch (error) {
    runtimeFailure.cleanupErrors.push(errorMessage(error));
  }
}

async function observeRuntimeDevice(model: ModelSpec) {
  const flags = env.backends.onnx.webgpu as unknown as { device?: RuntimeDevice | Promise<RuntimeDevice> } | undefined;
  const device = await flags?.device;
  if (!device?.lost) return device?.limits;
  stopWatchingDevice();
  let stopped = false;
  const failureListeners = new Set<(error: unknown) => void>();
  const fail = (error: unknown, code: string) => {
    if (stopped || runtimeFailure) return;
    const currentGenerator = generator;
    const pendingListeners = [...failureListeners];
    invalidateRuntime(error, code, model);
    for (const listener of pendingListeners) listener(error);
    if (!activeRun && !loadTask && !disposeTask) {
      void releaseFailedPipeline(currentGenerator).then(() => reportRecovery());
    }
  };
  const onError = (event: { error?: unknown }) => fail(event.error ?? new Error('Erro WebGPU sem detalhes.'), 'GPU_UNCAPTURED_ERROR');
  device.addEventListener?.('uncapturederror', onError);
  deviceWatch = {
    subscribe: (listener) => {
      failureListeners.add(listener);
      return () => { failureListeners.delete(listener); };
    },
    stop: () => { stopped = true; failureListeners.clear(); device.removeEventListener?.('uncapturederror', onError); },
  };
  void device.lost.then((info) => {
    fail(new Error(`WebGPU device lost: ${info.reason || 'unknown'}. ${info.message || ''}`), 'GPU_DEVICE_LOST');
  }, (error: unknown) => fail(error, 'GPU_DEVICE_LOST'));
  return device.limits;
}

function createRunResources(): RunResources {
  return { cache: new DynamicCache(), inputs: null, output: null, pending: false, abandoned: false };
}

async function executeModel(candidate: TextGenerationPipeline, options: Parameters<TextGenerationPipeline['model']['generate']>[0], resources: RunResources) {
  if (runtimeFailure) throw runtimeFailure.error;
  const watch = deviceWatch;
  resources.pending = true;
  const execution = Promise.resolve().then(() => candidate.model.generate(options)).then((output) => {
    if (output instanceof Tensor) resources.output = output;
    return output;
  }).finally(() => { resources.pending = false; });
  // This is a real device-failure signal, not a speculative inference timeout.
  // Racing it also lets a lost GPU recover when the native call never settles.
  if (!watch) return execution;
  let unsubscribe = () => {};
  const failed = new Promise<never>((_resolve, reject) => { unsubscribe = watch.subscribe(reject); });
  try {
    return await Promise.race([execution, failed]);
  } finally {
    // A healthy long-lived device must not retain one pending failure handler
    // for every completed generation.
    unsubscribe();
  }
}

async function checkWebGpu(): Promise<{ supported: boolean; shaderF16: boolean; hints?: CapacityHints }> {
  try {
    if (!scope.isSecureContext) {
      throw new Error('WebGPU requer HTTPS ou localhost. Abra a versão publicada em HTTPS.');
    }
    const adapter = await scope.navigator.gpu?.requestAdapter();
    if (!adapter) {
      throw new Error('Nenhum adaptador WebGPU disponível. Use um navegador compatível com aceleração de hardware.');
    }
    const info = adapter.info;
    const description = info
      ? [info.vendor, info.architecture, info.description].filter(Boolean).join(' · ')
      : '';
    const shaderF16 = adapter.features.has('shader-f16');
    const hints: CapacityHints = {
      deviceMemoryGiB: scope.navigator.deviceMemory,
      maxBufferSize: adapter.limits?.maxBufferSize,
      maxStorageBufferBindingSize: adapter.limits?.maxStorageBufferBindingSize,
    };
    post({ type: 'capability', supported: true, shaderF16, hints, adapter: description || 'Adaptador WebGPU disponível' });
    return { supported: true, shaderF16, hints };
  } catch (error) {
    post({ type: 'capability', supported: false, shaderF16: false, reason: errorMessage(error) });
    return { supported: false, shaderF16: false };
  }
}

function announceReady() {
  if (!generator || !loadedModel || !loadedLimits) return;
  post({
    type: 'ready',
    modelKey: loadedModel.key,
    loadMs: lastLoadMs,
    modelId: loadedModel.modelId,
    revision: loadedModel.revision,
    runtimeVersion: env.version,
    dtype: loadedModel.dtype,
    limits: loadedLimits,
  });
  phase('ready', `${loadedModel.name} pronto. A próxima resposta será calculada neste dispositivo.`);
}

async function disposeTensors(tensors: (Tensor | undefined)[]) {
  // Different Transformers wrappers can refer to the same ORT tensor. Release
  // the actual owner once, and attempt every release even if one fails.
  const owners = new Map<unknown, Tensor>();
  for (const tensor of tensors) {
    if (tensor instanceof Tensor) owners.set(tensor.ort_tensor, tensor);
  }
  const results = await Promise.allSettled(
    [...owners.values()].map((tensor) => Promise.resolve().then(() => tensor.dispose())),
  );
  return results.flatMap((result) => result.status === 'rejected' ? [errorMessage(result.reason)] : []);
}

async function releaseRunResources(resources: RunResources) {
  if (resources.pending) {
    resources.abandoned = true;
    return [];
  }
  const tensors = Object.values(resources.cache);
  for (const key of Object.keys(resources.cache)) delete resources.cache[key];
  const inputs = resources.inputs;
  const errors = await disposeTensors([
    ...tensors, inputs?.input_ids, inputs?.attention_mask,
    inputs?.token_type_ids, resources.output ?? undefined,
  ]);
  resources.inputs = null;
  resources.output = null;
  return errors;
}

async function warmUp(candidate: TextGenerationPipeline, model: ModelSpec, resources: RunResources) {
  resources.inputs = candidate.tokenizer('Olá');
  try {
    await executeModel(candidate, {
      ...resources.inputs,
      max_new_tokens: 1,
      do_sample: false,
      return_dict_in_generate: false,
      past_key_values: resources.cache,
    }, resources);
  } catch (error) {
    invalidateRuntime(error, 'MODEL_WARMUP_FAILED', model);
    throw error;
  } finally {
    const cleanupErrors = await releaseRunResources(resources);
    if (cleanupErrors.length) {
      const fault = invalidateRuntime(new Error('Não foi possível liberar todos os tensores do aquecimento.'), 'RESOURCE_CLEANUP_FAILED', model);
      fault.cleanupErrors.push(...cleanupErrors);
    }
  }
  if (runtimeFailure) throw runtimeFailure.error;
}

async function loadModel(modelKey: ModelKey) {
  if (runtimeFailure) return;
  // Validate against the bundled catalog. Never fetch arbitrary model IDs sent
  // through messages from the UI.
  const model = getModel(modelKey);
  if (activeRun) {
    post({ type: 'error', message: 'Aguarde a geração terminar antes de carregar o modelo.' });
    return;
  }
  if (loadTask) {
    if (loadingModelKey === modelKey) return loadTask;
    post({ type: 'error', message: 'Um modelo ainda está carregando. Aguarde antes de escolher outro.' });
    return;
  }
  if (generator && loadedModel?.key === modelKey && !disposeTask) {
    announceReady();
    return;
  }

  // Revoke the previous loaded state synchronously, before any await. Only one
  // pipeline may occupy memory and generation must never use the old model
  // while a new selection is loading or fails its capability check.
  const previousGenerator = generator;
  stopWatchingDevice();
  generator = null;
  loadedModel = null;
  loadedLimits = null;
  loadingModelKey = modelKey;
  lastLoadMs = 0;

  loadTask = (async () => {
    if (disposeTask) await disposeTask;
    if (previousGenerator) {
      phase('initializing', 'Liberando o modelo anterior antes de carregar a nova seleção.');
      try {
        await previousGenerator.dispose();
      } catch (error) {
        invalidateRuntime(error, 'MODEL_DISPOSE_FAILED', model);
        throw error;
      }
    }
    stoppingCriteria.reset();
    phase('checking', 'Verificando acesso à GPU do navegador.');
    const capability = await checkWebGpu();
    if (!capability.supported) {
      throw new Error('Este navegador não disponibilizou uma GPU compatível. A inferência local não foi iniciada.');
    }
    if (model.requiresShaderF16 && !capability.shaderF16) {
      throw new Error(`${model.name} usa ${model.dtype} e requer o recurso shader-f16. Esta GPU não o disponibiliza. Escolha Bonsai 1.7B (q1) ou use outro dispositivo compatível.`);
    }
    const adapterLimits = getContextLimits(model, capability.hints);
    if (adapterLimits.maxContextTokens < MIN_CONTEXT_TOKENS) {
      throw new RequestValidationError(adapterLimits.reason, 'DEVICE_CONTEXT_LIMIT', { modelKey, limits: adapterLimits });
    }
    const startedAt = performance.now();
    let candidate: TextGenerationPipeline | null = null;
    const warmResources = createRunResources();
    try {
      phase('download', `Carregando ${model.name} (${model.dtype}). O cache do navegador será usado quando disponível.`);
      candidate = await pipeline('text-generation', model.modelId, {
        device: 'webgpu',
        dtype: model.dtype,
        revision: model.revision,
        progress_callback: (info) => {
          if (info.status === 'progress_total') {
            post({ type: 'progress', loaded: info.loaded, total: info.total });
          }
        },
      });
      const deviceLimits = await observeRuntimeDevice(model);
      // ORT's requested GPUDevice can expose smaller limits than its adapter.
      const limits = getContextLimits(model, {
        ...capability.hints,
        maxBufferSize: deviceLimits?.maxBufferSize ?? capability.hints?.maxBufferSize,
        maxStorageBufferBindingSize: deviceLimits?.maxStorageBufferBindingSize ?? capability.hints?.maxStorageBufferBindingSize,
      });
      if (limits.maxContextTokens < MIN_CONTEXT_TOKENS) {
        stopWatchingDevice();
        const unsupported = candidate;
        candidate = null;
        await unsupported.dispose();
        throw new RequestValidationError('O dispositivo usado pelo motor não comporta o contexto mínimo deste modelo.', 'DEVICE_CONTEXT_LIMIT', { modelKey, limits });
      }
      phase('initializing', 'Inicializando a sessão WebGPU e aquecendo os kernels com um token.');
      await warmUp(candidate, model, warmResources);
      throwIfRuntimeFailed();
      generator = candidate;
      loadedModel = model;
      loadedLimits = limits;
      candidate = null;
      lastLoadMs = performance.now() - startedAt;
      if (deferredAction !== 'dispose') announceReady();
    } catch (error) {
      if (error instanceof RequestValidationError) throw error;
      invalidateRuntime(error, 'MODEL_LOAD_FAILED', model);
      await releaseFailedPipeline(candidate, warmResources.pending || warmResources.abandoned);
      throw error;
    }
  })();

  try {
    await loadTask;
  } catch (error) {
    if (runtimeFailure) reportRecovery();
    else reportError(error);
  } finally {
    loadTask = null;
    loadingModelKey = null;
    if (runtimeFailure) {
      // Device loss can arrive just after warmup/ready, before this load task
      // settles. That boundary must still invalidate the candidate and report.
      await releaseFailedPipeline(null);
      reportRecovery();
    } else await applyDeferredAction();
  }
}

function validateMessages(messages: ChatMessage[]) {
  if (!Array.isArray(messages) || messages.length === 0 ||
    messages.some((message) => !message || !['system', 'user', 'assistant'].includes(message.role)
      || typeof message.content !== 'string')) {
    throw new Error('Envie pelo menos uma mensagem de texto válida.');
  }
  if (!messages.some((message) => message.role === 'user' && message.content.trim())) {
    throw new Error('Digite uma mensagem antes de gerar.');
  }
  // Bound work before tokenization as well as the exact token budget below.
  if (messages.reduce((length, message) => length + message.content.length, 0) > 32_768) {
    throw new Error('A conversa está muito longa para esta PoC. Reduza o texto ou inicie uma nova conversa.');
  }
}

function templateOptions(model: ModelSpec) {
  return {
    add_generation_prompt: true,
    tokenize: true,
    truncation: false,
    enable_thinking: model.enableThinking ?? false,
  } as const;
}

function countDraft(command: Extract<WorkerCommand, { type: 'count' }>) {
  const { modelKey, previewId, messages } = command;
  try {
    if (!generator || !loadedModel || loadedModel.key !== modelKey || activeRun || loadTask || disposeTask) {
      throw new Error('A contagem requer o modelo selecionado carregado e ocioso.');
    }
    validateMessages(messages);
    // Same rendered chat and tokenization as generation. Plain IDs avoid
    // allocating tensors and never touch an inference session for a preview.
    const ids = generator.tokenizer.apply_chat_template(messages, {
      ...templateOptions(loadedModel), return_tensor: false, return_dict: false,
    });
    post({ type: 'counted', modelKey, previewId, inputTokens: ids.length });
  } catch (error) {
    post({ type: 'count-error', modelKey, previewId, message: errorMessage(error) });
  }
}

async function generate(command: Extract<WorkerCommand, { type: 'generate' }>) {
  if (runtimeFailure) return;
  if (activeRun || loadTask || disposeTask) {
    post({ type: 'error', requestId: command.requestId, message: 'Já existe uma operação em andamento. Aguarde ou pare a geração atual.' });
    return;
  }
  const currentGenerator = generator;
  const currentModel = loadedModel;
  const limits = loadedLimits;
  if (!currentGenerator || !currentModel || !limits) {
    reportError(new Error('Carregue o modelo antes de iniciar a geração.'), command.requestId);
    return;
  }
  if (command.modelKey !== currentModel.key) {
    reportError(new Error('O modelo selecionado não corresponde ao carregado. Carregue a seleção atual antes de gerar.'), command.requestId);
    return;
  }

  const run: ActiveGeneration = { requestId: command.requestId, stopRequested: false, inputTokens: null, outputTokens: 0 };
  activeRun = run;
  stoppingCriteria.reset();
  const startedAt = performance.now();
  const resources = createRunResources();
  let modelExecutionStarted = false;
  let text = '';
  let finalEvent: Extract<WorkerEvent, { type: 'complete' }> | null = null;
  let runError: unknown = null;
  try {
    validateMessages(command.messages);
    const { contextLimit, maxNewTokens } = command;
    const selection = { modelKey: currentModel.key, contextLimit, maxNewTokens, limits };
    if (!Number.isSafeInteger(contextLimit) || contextLimit < MIN_CONTEXT_TOKENS || contextLimit > limits.maxContextTokens) {
      throw new RequestValidationError(
        `Escolha um contexto total de ${MIN_CONTEXT_TOKENS} a ${limits.maxContextTokens} tokens para este modelo neste aparelho.`,
        'DEVICE_CONTEXT_LIMIT', selection,
      );
    }
    const outputCeiling = Math.min(limits.maxOutputTokens, contextLimit - 1);
    if (!Number.isSafeInteger(maxNewTokens) || maxNewTokens < 1 || maxNewTokens > outputCeiling) {
      throw new RequestValidationError(`Escolha entre 1 e ${outputCeiling} tokens de saída.`, 'OUTPUT_LIMIT', selection);
    }
    run.generation = {
      contextLimit, maxNewTokens, doSample: false, limits,
      maxInputTokens: Math.min(limits.maxInputTokens ?? contextLimit, contextLimit - maxNewTokens),
      enableThinking: currentModel.enableThinking ?? false,
    };

    phase('tokenizing', 'Aplicando o template da conversa e contando os tokens reais.', run.requestId);
    const inputs = currentGenerator.tokenizer.apply_chat_template(command.messages, {
      ...templateOptions(currentModel),
      return_dict: true,
      return_tensor: true,
    });
    resources.inputs = inputs;
    const inputTokens = inputs.input_ids.dims.at(-1) ?? 0;
    run.inputTokens = inputTokens;
    if (limits.maxInputTokens !== undefined && inputTokens > limits.maxInputTokens) {
      throw new RequestValidationError(
        `A entrada tem ${inputTokens} tokens. O limite de prefill de ${currentModel.name} neste aparelho é ${limits.maxInputTokens} tokens de entrada, incluindo instruções e histórico. Reduza a conversa ou escolha outro modelo.`,
        'MODEL_INPUT_LIMIT',
        { ...selection, modelId: currentModel.modelId, inputTokens, maxInputTokens: limits.maxInputTokens, policy: 'conservative-full-prefill-logits-guard' },
      );
    }
    if (inputTokens + maxNewTokens > contextLimit) {
      throw new RequestValidationError(
        `A entrada tem ${inputTokens} tokens e a reserva de saída é ${maxNewTokens}, somando ${inputTokens + maxNewTokens}. O contexto selecionado é ${contextLimit}. Reduza a entrada ou a reserva de saída.${contextLimit < limits.maxContextTokens ? ' Você também pode aumentar o contexto total.' : ''}`,
        'CONTEXT_LIMIT', { ...selection, inputTokens },
      );
    }

    const metrics = new GenerationMetricsTracker(startedAt, inputTokens);
    let isDecoding = false;
    const streamer = new TextStreamer(currentGenerator.tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: (textDelta) => {
        if (!textDelta) return;
        text += textDelta;
        post({ type: 'text', requestId: run.requestId, textDelta });
      },
      token_callback_function: (tokenIds) => {
        const at = performance.now();
        if (!isDecoding && tokenIds.length > 0) {
          isDecoding = true;
          phase('decoding', 'Gerando tokens na GPU local.', run.requestId);
        }
        // Count generated IDs, including EOS. Text chunks can contain many
        // tokens and special tokens can produce no visible text at all.
        for (const id of tokenIds) {
          const progress = metrics.recordToken(at);
          run.outputTokens = progress.generatedTokens;
          post({
            type: 'token',
            requestId: run.requestId,
            tokenId: Number(id),
            generatedTokens: progress.generatedTokens,
            ttftMs: progress.ttftMs ?? 0,
            decodeTps: progress.decodeTps,
            elapsedMs: progress.elapsedMs,
          });
        }
      },
    });

    phase('prefill', `Processando ${inputTokens} tokens de entrada antes do primeiro token de saída.`, run.requestId);
    modelExecutionStarted = true;
    await executeModel(currentGenerator, {
      ...inputs,
      max_new_tokens: maxNewTokens,
      do_sample: false,
      return_dict_in_generate: false,
      streamer,
      stopping_criteria: stoppingCriteria,
      past_key_values: resources.cache,
    }, resources);
    const result = metrics.finish(performance.now());
    finalEvent = { type: 'complete', requestId: run.requestId, text, metrics: result, stopped: run.stopRequested, generation: run.generation };
  } catch (error) {
    runError = error;
    // Transformers.js 4.3.2 chains web inference promises without recovering a
    // rejected chain. A fresh pipeline in the same Worker cannot repair it.
    // Validation errors before model.generate do not poison that runtime.
    if (modelExecutionStarted) invalidateRuntime(error, 'MODEL_EXECUTION_FAILED', currentModel);
  } finally {
    // Cache belongs only to this run. The next run re-tokenizes its supplied
    // messages, so token counts and the displayed history always agree.
    const cleanupErrors = await releaseRunResources(resources);
    if (cleanupErrors.length) {
      const fault = invalidateRuntime(new Error('Não foi possível liberar todos os tensores da execução.'), 'RESOURCE_CLEANUP_FAILED', currentModel);
      fault.cleanupErrors.push(...cleanupErrors);
    }
    if (runtimeFailure) await releaseFailedPipeline(currentGenerator, resources.pending || resources.abandoned);
    activeRun = null;
    // A completed event is permission for the UI/benchmark runner to submit
    // another run, so emit it only after GPU cleanup and unlocking the Worker.
    if (runtimeFailure) reportRecovery(run.requestId);
    else if (runError !== null) reportError(runError, run.requestId, { modelKey: currentModel.key, inputTokens: run.inputTokens ?? undefined });
    else if (finalEvent) {
      phase(finalEvent.stopped ? 'stopped' : 'complete',
        finalEvent.stopped ? 'Geração interrompida. O texto já gerado foi preservado.' : 'Geração local concluída.',
        run.requestId);
      post(finalEvent);
    }
    await applyDeferredAction();
  }
}

function stopGeneration() {
  if (!activeRun) return;
  activeRun.stopRequested = true;
  stoppingCriteria.interrupt();
}

async function disposeModel() {
  if (runtimeFailure) return;
  if (disposeTask) return disposeTask;
  const currentGenerator = generator;
  const currentModel = loadedModel;
  // Intentional release may destroy ORT's GPUDevice. It is not device loss
  // that should trigger recovery or cancel the next selected model's load.
  stopWatchingDevice();
  generator = null;
  loadedModel = null;
  loadedLimits = null;
  disposeTask = (async () => {
    if (currentGenerator) await currentGenerator.dispose();
    lastLoadMs = 0;
    phase('idle', 'Modelo liberado da memória. O navegador pode reutilizar os arquivos em cache.');
  })();
  try {
    await disposeTask;
  } catch (error) {
    invalidateRuntime(error, 'MODEL_DISPOSE_FAILED', currentModel);
    reportRecovery();
  } finally {
    disposeTask = null;
  }
}

async function applyDeferredAction() {
  if (runtimeFailure) return;
  if (activeRun || loadTask || disposeTask || !deferredAction) return;
  const action = deferredAction;
  deferredAction = null;
  stoppingCriteria.reset();
  if (action === 'dispose') await disposeModel();
  else phase(generator ? 'ready' : 'idle', 'Contexto da conversa limpo.');
}

scope.addEventListener('message', ({ data }) => {
  if (runtimeFailure) return;
  switch (data.type) {
    case 'check':
      if (!activeRun && !loadTask && !disposeTask) phase('checking', 'Verificando WebGPU.');
      void checkWebGpu().then(() => {
        if (!activeRun && !loadTask && !disposeTask) phase(generator ? 'ready' : 'idle');
      });
      break;
    case 'load':
      void loadModel(data.modelKey).catch((error) => reportError(error));
      break;
    case 'count':
      countDraft(data);
      break;
    case 'generate':
      void generate(data).catch((error) => reportError(error, data.requestId));
      break;
    case 'stop':
      stopGeneration();
      break;
    case 'reset':
      deferredAction ??= 'reset';
      stopGeneration();
      void applyDeferredAction();
      break;
    case 'dispose':
      deferredAction = 'dispose';
      stopGeneration();
      void applyDeferredAction();
      break;
  }
});
