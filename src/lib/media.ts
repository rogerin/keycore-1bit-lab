import { fitSize, sampleTimes, type Frame } from './vision';

function snapshot(source: CanvasImageSource, w: number, h: number, seconds: number, max: number): Frame {
  const { width, height } = fitSize(w, h, max);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador não permite preparar a imagem.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  // Re-encode pixels only. Visible text, marks and faces are NOT anonymized.
  return { preview: canvas.toDataURL('image/jpeg', 0.92), width, height, seconds };
}

export async function readPhoto(file: File, max = 960) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 12 * 2 ** 20)
    throw new Error('Escolha uma imagem JPEG, PNG ou WebP de até 12 MiB.');
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode().catch(() => { throw new Error('Imagem inválida ou não suportada.'); });
    return snapshot(image, image.naturalWidth, image.naturalHeight, 0, max);
  } finally { URL.revokeObjectURL(url); }
}

function waitVideo(video: HTMLVideoElement, event: 'loadedmetadata' | 'seeked', signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(fail, 15000);
    function cleanup() {
      window.clearTimeout(timer);
      video.removeEventListener('error', fail);
      video.removeEventListener(event, done);
      signal.removeEventListener('abort', fail);
    }
    function fail() { cleanup(); reject(new Error('Não foi possível ler o vídeo. Tente um MP4/H.264 curto.')); }
    function done() { cleanup(); resolve(); }
    video.addEventListener('error', fail);
    video.addEventListener(event, done);
    signal.addEventListener('abort', fail);
  });
}

export async function readFrames(file: File, count: number, signal: AbortSignal) {
  if (!file.type.startsWith('video/') || !file.size || file.size > 100 * 2 ** 20)
    throw new Error('Escolha um vídeo local de até 100 MiB.');
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const metadata = waitVideo(video, 'loadedmetadata', signal);
    video.src = url;
    await metadata;
    const frames: Frame[] = [];
    for (const time of sampleTimes(video.duration, count)) {
      const ready = waitVideo(video, 'seeked', signal);
      video.currentTime = time;
      await ready;
      signal.throwIfAborted();
      frames.push(snapshot(video, video.videoWidth, video.videoHeight, video.currentTime, 768));
    }
    return frames;
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
