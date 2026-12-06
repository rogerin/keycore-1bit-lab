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
import type { ChatMessage, Phase, WorkerCommand, WorkerEvent } from '../types.ts';

export const MAX_CONTEXT_TOKENS = 2048;
export const DEFAULT_MAX_NEW_TOKENS = 256;
export const MAX_NEW_TOKENS = 512;

// Use a local Worker interface so this module does not add WebWorker globals to
// the React project's DOM type environment.
type WorkerScope = {
  isSecureContext: boolean;
  navigator: {
    gpu?: {
      requestAdapter: () => Promise<{
        info?: { vendor?: string; architecture?: string; description?: string; device?: string };
        features: { has: (name: string) => boolean };
      } | null>;
    };
  };
  postMessage: (event: WorkerEvent) => void;
  addEventListener: (type: 'message', listener: (event: MessageEvent<WorkerCommand>) => void) => void;
};

const scope = globalThis as unknown as WorkerScope;
const post = (event: WorkerEvent) => scope.postMessage(event);
const phase = (value: Phase, detail?: string, requestId?: string) =>
  post({ type: 'phase', phase: value, detail, requestId });

// Downloads are public model/runtime assets only. No inference endpoint exists.
env.allowLocalModels = false;
env.useBrowserCache = true;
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
let loadingModelKey: ModelKey | null = null;
let loadTask: Promise<void> | null = null;
let disposeTask: Promise<void> | null = null;
let lastLoadMs = 0;
let activeRun: { requestId: string; stopRequested: boolean } | null = null;
let deferredAction: 'reset' | 'dispose' | null = null;
const stoppingCriteria = new InterruptableStoppingCriteria();

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function reportError(error: unknown, requestId?: string) {
  const message = errorMessage(error);
  phase('error', message, requestId);
  post({ type: 'error', message, requestId });
}

async function checkWebGpu(): Promise<{ supported: boolean; shaderF16: boolean }> {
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
    post({ type: 'capability', supported: true, shaderF16, adapter: description || 'Adaptador WebGPU disponível' });
    return { supported: true, shaderF16 };
  } catch (error) {
    post({ type: 'capability', supported: false, shaderF16: false, reason: errorMessage(error) });
    return { supported: false, shaderF16: false };
  }
}

function announceReady() {
  if (!generator || !loadedModel) return;
  post({
    type: 'ready',
    modelKey: loadedModel.key,
    loadMs: lastLoadMs,
    modelId: loadedModel.modelId,
    revision: loadedModel.revision,
    runtimeVersion: env.version,
    dtype: loadedModel.dtype,
  });
  phase('ready', `${loadedModel.name} pronto. A próxima resposta será calculada neste dispositivo.`);
}

async function disposeTensors(tensors: (Tensor | undefined)[]) {
  const results = await Promise.allSettled(
    [...new Set(tensors)].filter((tensor): tensor is Tensor => tensor instanceof Tensor)
      .map((tensor) => Promise.resolve().then(() => tensor.dispose())),
  );
  // Releasing an already lost GPU can itself fail. Preserve the primary error.
  for (const result of results) {
    if (result.status === 'rejected') console.warn('Falha ao liberar tensor:', result.reason);
  }
}

async function warmUp(candidate: TextGenerationPipeline) {
  const inputs = candidate.tokenizer('Olá');
  const cache = new DynamicCache();
  let output: Tensor | null = null;
  try {
    const generated = await candidate.model.generate({
      ...inputs,
      max_new_tokens: 1,
      do_sample: false,
      return_dict_in_generate: false,
      past_key_values: cache,
    });
    if (generated instanceof Tensor) output = generated;
  } finally {
    await cache.dispose().catch(() => undefined);
    await disposeTensors([inputs.input_ids, inputs.attention_mask, inputs.token_type_ids, output ?? undefined]);
  }
}

async function loadModel(modelKey: ModelKey) {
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
  generator = null;
  loadedModel = null;
  loadingModelKey = modelKey;
  lastLoadMs = 0;

  loadTask = (async () => {
    if (disposeTask) await disposeTask;
    if (previousGenerator) {
      phase('initializing', 'Liberando o modelo anterior antes de carregar a nova seleção.');
      await previousGenerator.dispose();
    }
    stoppingCriteria.reset();
    phase('checking', 'Verificando acesso à GPU do navegador.');
    const capability = await checkWebGpu();
    if (!capability.supported) {
      throw new Error('Este navegador não disponibilizou uma GPU compatível. A inferência local não foi iniciada.');
    }
    if (model.requiresShaderF16 && !capability.shaderF16) {
      throw new Error(`${model.name} usa q4f16 e requer o recurso shader-f16. Esta GPU não o disponibiliza. Escolha Bonsai 1.7B (q1) ou use outro dispositivo compatível.`);
    }
    const startedAt = performance.now();
    let candidate: TextGenerationPipeline | null = null;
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
      phase('initializing', 'Inicializando a sessão WebGPU e aquecendo os kernels com um token.');
      await warmUp(candidate);
      generator = candidate;
      loadedModel = model;
      candidate = null;
      lastLoadMs = performance.now() - startedAt;
      if (deferredAction !== 'dispose') announceReady();
    } catch (error) {
      if (candidate) await candidate.dispose().catch(() => undefined);
      throw error;
    }
  })();

  try {
    await loadTask;
  } catch (error) {
    reportError(error);
  } finally {
    loadTask = null;
    loadingModelKey = null;
    await applyDeferredAction();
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

async function generate(command: Extract<WorkerCommand, { type: 'generate' }>) {
  if (activeRun || loadTask || disposeTask) {
    post({ type: 'error', requestId: command.requestId, message: 'Já existe uma operação em andamento. Aguarde ou pare a geração atual.' });
    return;
  }
  const currentGenerator = generator;
  const currentModel = loadedModel;
  if (!currentGenerator || !currentModel) {
    reportError(new Error('Carregue o modelo antes de iniciar a geração.'), command.requestId);
    return;
  }
  if (command.modelKey !== currentModel.key) {
    reportError(new Error('O modelo selecionado não corresponde ao carregado. Carregue a seleção atual antes de gerar.'), command.requestId);
    return;
  }

  const run = { requestId: command.requestId, stopRequested: false };
  activeRun = run;
  stoppingCriteria.reset();
  const startedAt = performance.now();
  const cache = new DynamicCache();
  let inputs: { input_ids: Tensor; attention_mask: Tensor; token_type_ids?: Tensor } | null = null;
  let output: Tensor | null = null;
  let text = '';
  let finalEvent: Extract<WorkerEvent, { type: 'complete' }> | null = null;
  let runError: unknown = null;
  try {
    validateMessages(command.messages);
    const maxNewTokens = command.maxNewTokens ?? DEFAULT_MAX_NEW_TOKENS;
    if (!Number.isInteger(maxNewTokens) || maxNewTokens < 1 || maxNewTokens > MAX_NEW_TOKENS) {
      throw new Error(`Escolha entre 1 e ${MAX_NEW_TOKENS} tokens de saída.`);
    }

    phase('tokenizing', 'Aplicando o template da conversa e contando os tokens reais.', run.requestId);
    inputs = currentGenerator.tokenizer.apply_chat_template(command.messages, {
      add_generation_prompt: true,
      tokenize: true,
      return_dict: true,
      return_tensor: true,
      truncation: false,
      // The Qwen3 template consumes this option at render time. It inserts an
      // empty thinking block, avoiding an invisible reasoning budget. Other
      // templates simply ignore additional context variables.
      ...{ enable_thinking: currentModel.enableThinking ?? false },
    });
    const inputTokens = inputs.input_ids.dims.at(-1) ?? 0;
    if (inputTokens + maxNewTokens > MAX_CONTEXT_TOKENS) {
      throw new Error(`A entrada tem ${inputTokens} tokens e a saída reserva ${maxNewTokens}. O limite desta PoC é ${MAX_CONTEXT_TOKENS} no total. Reduza o texto ou o limite da resposta.`);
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
    const generated = await currentGenerator.model.generate({
      ...inputs,
      max_new_tokens: maxNewTokens,
      do_sample: false,
      return_dict_in_generate: false,
      streamer,
      stopping_criteria: stoppingCriteria,
      past_key_values: cache,
    });
    if (generated instanceof Tensor) output = generated;
    const result = metrics.finish(performance.now());
    finalEvent = { type: 'complete', requestId: run.requestId, text, metrics: result, stopped: run.stopRequested };
  } catch (error) {
    runError = error;
  } finally {
    // Cache belongs only to this run. The next run re-tokenizes its supplied
    // messages, so token counts and the displayed history always agree.
    await cache.dispose().catch(() => undefined);
    if (inputs) await disposeTensors([inputs.input_ids, inputs.attention_mask, inputs.token_type_ids]);
    await disposeTensors([output ?? undefined]);
    activeRun = null;
    // A completed event is permission for the UI/benchmark runner to submit
    // another run, so emit it only after GPU cleanup and unlocking the Worker.
    if (runError !== null) reportError(runError, run.requestId);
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
  if (disposeTask) return disposeTask;
  const currentGenerator = generator;
  generator = null;
  loadedModel = null;
  disposeTask = (async () => {
    if (currentGenerator) await currentGenerator.dispose();
    lastLoadMs = 0;
    phase('idle', 'Modelo liberado da memória. Os arquivos baixados continuam no cache do navegador.');
  })();
  try {
    await disposeTask;
  } catch (error) {
    reportError(error);
  } finally {
    disposeTask = null;
  }
}

async function applyDeferredAction() {
  if (activeRun || loadTask || disposeTask || !deferredAction) return;
  const action = deferredAction;
  deferredAction = null;
  stoppingCriteria.reset();
  if (action === 'dispose') await disposeModel();
  else phase(generator ? 'ready' : 'idle', 'Contexto da conversa limpo.');
}

scope.addEventListener('message', ({ data }) => {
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
