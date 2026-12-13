export const VISION_MODELS = {
  detect: { id: 'Xenova/yolos-tiny', revision: '4c9a10a995f309a4183e74e0f5e9963418e7462d', name: 'YOLOS Tiny', mb: 10 },
  classify: { id: 'Xenova/resnet-18', revision: '549a3007ab1a7a2a4d3af94c287ebbb27f8f65c5', name: 'ResNet-18', mb: 12 },
} as const;
export type VisionTask = keyof typeof VISION_MODELS;
export type Prediction = {
  label: string;
  score: number;
  box?: { xmin: number; xmax: number; ymin: number; ymax: number };
};
export type Frame = { preview: string; width: number; height: number; seconds: number };
export type FrameResult = { predictions: Prediction[]; inferenceMs: number };
export type VisionRequest = { frames: Frame[]; task: VisionTask; threshold: number; economy: boolean };
export type VisionEvent =
  | { type: 'progress'; message: string }
  | { type: 'frame'; result: FrameResult }
  | { type: 'complete' }
  | { type: 'error' };

export const MAX_FRAMES = 8;
export const MAX_DURATION = 120;

export function sampleTimes(duration: number, count: number) {
  if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_DURATION)
    throw new Error('Use um vídeo com duração de até 2 minutos.');
  if (!Number.isInteger(count) || count < 1 || count > MAX_FRAMES)
    throw new Error('Escolha de 1 a 8 quadros.');
  // Midpoints avoid both a black first frame and seeking to end-of-stream.
  return Array.from({ length: count }, (_, i) => (i + 0.5) * duration / count);
}

export function fitSize(width: number, height: number, longest: number) {
  if (![width, height, longest].every(n => Number.isFinite(n) && n > 0))
    throw new Error('Não foi possível ler as dimensões do arquivo.');
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
export function topPredictions(items: Prediction[]) {
  return items.filter(p => Number.isFinite(p.score) && p.label && p.label !== 'N/A')
    .map(p => {
      if (!p.box) return p;
      const { xmin, ymin, xmax, ymax } = p.box;
      return { ...p, box: { xmin: clamp(xmin), ymin: clamp(ymin), xmax: clamp(xmax), ymax: clamp(ymax) } };
    })
    .filter(({ box }) => !box || (box.xmin < box.xmax && box.ymin < box.ymax))
    .sort((a, b) => b.score - a.score).slice(0, 12);
}
