import { env, pipeline, RawImage, type ProgressInfo } from '@huggingface/transformers';
import { topPredictions, VISION_MODELS, type VisionEvent, type VisionRequest } from '../lib/vision';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.useWasmCache = true;
env.cacheKey = 'keycore-1bit-lab-model-v1';
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.proxy = false;
}
const send = (event: VisionEvent) => self.postMessage(event);
const progress = (message: string) => send({ type: 'progress', message });

async function run({ frames, task, threshold, economy }: VisionRequest) {
  const spec = VISION_MODELS[task];
  const options = {
    revision: spec.revision, device: 'wasm', dtype: 'q8',
    progress_callback: (info: ProgressInfo) => {
      if (info.status === 'progress_total' && info.total)
        progress(`Carregando ${spec.name} · ${Math.round(100 * info.loaded / info.total)}%`);
    },
  } as const;
  const detector = task === 'detect' ? await pipeline('object-detection', spec.id, options) : null;
  const classifier = task === 'classify' ? await pipeline('image-classification', spec.id, options) : null;
  try {
    if (economy && detector?.processor?.image_processor)
      detector.processor.image_processor.size = { shortest_edge: 320, longest_edge: 512 };
    // Decode and infer one frame at a time, using the same model for the entire clip.
    for (const [index, frame] of frames.entries()) {
      progress(`Analisando quadro ${index + 1} de ${frames.length}…`);
      const image = await RawImage.fromBlob(await (await fetch(frame.preview)).blob());
      const start = performance.now();
      const items = detector ? await detector(image, { percentage: true, threshold }) : await classifier!(image, { top_k: 3 });
      send({ type: 'frame', result: { predictions: topPredictions(items), inferenceMs: performance.now() - start } });
    }
  } finally { await (detector ?? classifier)?.dispose(); }
  send({ type: 'complete' });
}

self.addEventListener('message', ({ data }: MessageEvent<VisionRequest>) => {
  void run(data).catch(() => send({ type: 'error' }));
}, { once: true });
