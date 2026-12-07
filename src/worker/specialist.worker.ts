import { env, pipeline } from '@huggingface/transformers';
import type { FeatureExtractionPipeline, ProgressInfo } from '@huggingface/transformers';
import { closestPassages, MAX_AUDIO_SECONDS, SAMPLE_RATE, SPECIALISTS, SPEECH_MODELS, splitPassages, validateSearch } from '../lib/local-tools';
import type { SpecialistEvent, SpecialistRequest } from '../lib/local-tools';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.useWasmCache = true;
env.cacheKey = 'keycore-1bit-lab-model-v1';
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.proxy = false;
}

function publish(event: SpecialistEvent) { self.postMessage(event); }

async function embed(model: FeatureExtractionPipeline, text: string): Promise<Float32Array> {
  const tensor = await model(text, { pooling: 'mean', normalize: true });
  try {
    return new Float32Array(tensor.data as Float32Array);
  } finally { tensor.dispose(); }
}

async function run(request: SpecialistRequest): Promise<SpecialistEvent> {
  const speechSpec = request.kind === 'speech' ? SPEECH_MODELS[request.speechModel ?? 'whisper-base-cpu'] : null;
  const spec = speechSpec ?? SPECIALISTS.search;
  let lastMB = -1;
  function progress_callback(info: ProgressInfo) {
    if (info.status !== 'progress_total' || !info.total) return;
    const mb = Math.floor(info.loaded / 1e6);
    if (mb === lastMB) return;
    lastMB = mb;
    publish({ type: 'progress', message: `Carregando ${spec.name}… ${mb} / ${Math.ceil(info.total / 1e6)} MB` });
  }
  if (request.kind === 'search') {
    const options = { device: 'wasm', dtype: 'int8', revision: spec.revision, progress_callback } as const;
    validateSearch(request.document, request.query);
    const model = await pipeline('feature-extraction', spec.id, options);
    try {
      const tokenLength = (text: string) => model.tokenizer.encode(text).length;
      const query = 'query: ' + request.query.trim();
      if (tokenLength(query) > 512) throw new Error('Encurte a pergunta para caber nos 512 tokens do E5.');
      const passages = splitPassages(request.document, tokenLength);
      const queryVector = await embed(model, query);
      const vectors: Float32Array[] = [];
      for (const [i, passage] of passages.entries()) {
        publish({ type: 'progress', message: `Comparando trecho ${i + 1} de ${passages.length}…` });
        vectors.push(await embed(model, 'passage: ' + passage.text));
      }
      return { type: 'matches', matches: closestPassages(passages, vectors, queryVector), passages: passages.length };
    } finally { await model.dispose(); }
  }
  if (!(request.audio instanceof Float32Array) || !request.audio.length || request.audio.length > MAX_AUDIO_SECONDS * SAMPLE_RATE)
    throw new Error('Escolha um áudio de até 30 segundos.');
  const speechOptions = {
    device: speechSpec!.device,
    dtype: speechSpec!.dtype,
    revision: speechSpec!.revision,
    progress_callback,
  } as const;
  const model = await pipeline('automatic-speech-recognition', speechSpec!.id, speechOptions);
  try {
    publish({ type: 'progress', message: `Transcrevendo o áudio em português (${speechSpec!.device === 'webgpu' ? 'WebGPU' : 'CPU'})…` });
    const result = await model(request.audio, { language: 'portuguese', task: 'transcribe', do_sample: false, max_new_tokens: 224 });
    return { type: 'transcript', text: result.text.trim() };
  } finally { await model.dispose(); }
}

// One task per Worker. Closing it from the UI also cancels pending downloads
// and native work and frees WASM memory before another model can start.
self.addEventListener('message', async ({ data }: MessageEvent<SpecialistRequest>) => {
  try { publish(await run(data)); }
  catch (error) { publish({ type: 'error', message: error instanceof Error ? error.message : 'Falha no processamento local.' }); }
}, { once: true });
