export const SPECIALISTS = {
  search: { name: 'Multilingual E5 small', id: 'Xenova/multilingual-e5-small', revision: '761b726dd34fb83930e26aab4e9ac3899aa1fa78', downloadMB: 136 },
  speech: { name: 'Whisper base', id: 'onnx-community/whisper-base', revision: '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c', downloadMB: 80 },
} as const;

export const DOCUMENT_LIMIT = 24000;
export const QUESTION_LIMIT = 512;
export const SAMPLE_RATE = 16000;
export const MAX_AUDIO_SECONDS = 30;
export const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
export type SpecialistKind = keyof typeof SPECIALISTS;
export type SpecialistRequest =
  | { kind: 'search'; document: string; query: string }
  | { kind: 'speech'; audio: Float32Array };
export type Passage = { paragraph: number; text: string };
export type Match = Passage & { score: number };
export type SpecialistEvent =
  | { type: 'progress'; message: string }
  | { type: 'matches'; matches: Match[]; passages: number }
  | { type: 'transcript'; text: string }
  | { type: 'error'; message: string };

export function validateSearch(document: string, query: string) {
  if (!document.trim() || !query.trim()) throw new Error('Informe o documento e a pergunta.');
  if (document.length > DOCUMENT_LIMIT || query.length > QUESTION_LIMIT)
    throw new Error('Use até 24.000 caracteres no documento e 512 na pergunta.');
}

// Preserve source paragraphs and split long passages before embedding. Count
// the "passage:" prefix and special tokens with the actual E5 tokenizer.
export function splitPassages(document: string, tokenLength: (value: string) => number): Passage[] {
  const result: Passage[] = [];
  function append(text: string, paragraph: number) {
    if (!text) return;
    if (text.length <= 750 && tokenLength('passage: ' + text) <= 512) {
      if (result.length >= 100) throw new Error('O documento excedeu 100 trechos. Divida-o em partes para pesquisar.');
      result.push({ paragraph, text });
      return;
    }
    const chars = Array.from(text);
    const middle = Math.floor(chars.length / 2);
    let cut = middle;
    for (let i = middle; i < Math.min(chars.length - 1, middle + 80); i++) {
      if (/\s/u.test(chars[i])) { cut = i; break; }
    }
    append(chars.slice(0, cut).join('').trim(), paragraph);
    append(chars.slice(cut).join('').trim(), paragraph);
  }
  const paragraphs = document.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  paragraphs.forEach((line, index) => append(line, index + 1));
  return result;
}

export function closestPassages(passages: Passage[], vectors: Float32Array[], query: Float32Array): Match[] {
  return passages.map((passage, index) => {
    let score = 0;
    for (let d = 0; d < query.length; d++) score += query[d] * vectors[index][d];
    return { ...passage, score };
  }).sort((a, b) => b.score - a.score).slice(0, 3);
}
