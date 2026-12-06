import { MAX_AUDIO_BYTES, MAX_AUDIO_SECONDS, SAMPLE_RATE } from './local-tools';

export async function readAudio(file: File, signal: AbortSignal): Promise<Float32Array> {
  if (!file.size || file.size > MAX_AUDIO_BYTES) throw new Error('Escolha um arquivo de áudio de até 8 MiB.');
  signal.throwIfAborted();
  // Read duration before decoding compressed audio into memory.
  const url = URL.createObjectURL(file);
  const player = document.createElement('audio');
  let abort: (() => void) | undefined;
  try {
    const duration = await new Promise<number>((resolve, reject) => {
      abort = () => reject(new DOMException('Cancelado', 'AbortError'));
      signal.addEventListener('abort', abort, { once: true });
      player.onloadedmetadata = () => resolve(player.duration);
      player.onerror = () => reject(new Error('Formato de áudio incompatível. Experimente um arquivo WAV ou MP3.'));
      player.preload = 'metadata';
      player.src = url;
    });
    if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_AUDIO_SECONDS)
      throw new Error('Escolha um áudio de até 30 segundos com duração conhecida.');
  } finally {
    if (abort) signal.removeEventListener('abort', abort);
    player.onloadedmetadata = null; player.onerror = null;
    player.removeAttribute('src'); player.load(); URL.revokeObjectURL(url);
  }
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const decoded = await context.decodeAudioData(await file.arrayBuffer());
  signal.throwIfAborted();
  if (!decoded.length || decoded.length > SAMPLE_RATE * MAX_AUDIO_SECONDS) throw new Error('O áudio decodificado excede o limite de 30 segundos.');
  const mono = new Float32Array(decoded.length);
  for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
    const samples = decoded.getChannelData(ch);
    for (let i = 0; i < mono.length; i++) mono[i] += samples[i] / decoded.numberOfChannels;
  }
  if (!mono.some(sample => Math.abs(sample) > 0.0001)) throw new Error('O arquivo contém apenas silêncio.');
  return mono;
}
