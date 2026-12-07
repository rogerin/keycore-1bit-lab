import test from 'node:test';
import assert from 'node:assert/strict';
import { closestPassages, DOCUMENT_LIMIT, formatRagContext, SPEECH_MODELS, splitPassages, validateSearch } from './local-tools.ts';

test('rejects missing or oversized search input rather than trimming the source to fit', () => {
  assert.throws(() => validateSearch('   ', 'pergunta'));
  assert.throws(() => validateSearch('fonte', '\n'));
  assert.throws(() => validateSearch('a'.repeat(DOCUMENT_LIMIT + 1), 'q'));
  assert.throws(() => validateSearch('fonte', 'a'.repeat(513)));
  assert.doesNotThrow(() => validateSearch('á'.repeat(DOCUMENT_LIMIT), 'q'));
});

test('splits paragraphs within the model token budget, including prefix and special tokens', () => {
  const source = 'Abertura.\r\n\r\n' + ('💡'.repeat(8) + ' caminho ').repeat(90) + '\nEncerramento.';
  const tokenLength = (text: string) => Array.from(text).length * 4 + 2;
  const passages = splitPassages(source, tokenLength);
  assert.deepEqual(passages[0], { paragraph: 1, text: 'Abertura.' });
  assert.equal(passages.at(-1)?.paragraph, 3);
  assert.ok(passages.length > 3);
  assert.ok(passages.every(p => tokenLength('passage: ' + p.text) <= 512));
  assert.equal(passages.map(p => p.text.replace(/\s/g, '')).join(''), source.replace(/\s/g, ''));
  assert.throws(() => splitPassages(('parágrafo\n').repeat(101), tokenLength), /100 trechos/);
});

test('ranks unit vectors by similarity, returning three excerpts with their original paragraph', () => {
  const passages = ['um', 'dois', 'três', 'quatro'].map((text, i) => ({ paragraph: i + 1, text }));
  const vectors = [[-1,0], [0,1], [.8,.6], [1,0]].map(v => Float32Array.from(v));
  const matches = closestPassages(passages, vectors, Float32Array.of(1, 0));
  assert.deepEqual(matches.map(m => m.text), ['quatro', 'três', 'dois']);
  assert.deepEqual(matches.map(m => m.paragraph), [4,3,2]);
});

test('formatRagContext builds a structured multi-excerpt prompt with similarity percentages', () => {
  const formatted = formatRagContext('Qual o prazo?', [
    { paragraph: 2, text: 'O prazo de entrega é 15 dias úteis.', score: 0.874 },
    { paragraph: 5, text: 'Pagamentos confirmados até 17h.', score: 0.612 },
  ]);
  assert.match(formatted, /Pergunta:\nQual o prazo\?/);
  assert.match(formatted, /\[Trecho 1 · Parágrafo 2 · Similaridade 87%\]/);
  assert.match(formatted, /\[Trecho 2 · Parágrafo 5 · Similaridade 61%\]/);
  assert.equal(formatRagContext('   ', []), '');
});

test('SPEECH_MODELS defines pinned CPU and WebGPU Whisper variants', () => {
  assert.equal(SPEECH_MODELS['whisper-base-cpu'].device, 'wasm');
  assert.equal(SPEECH_MODELS['whisper-base-cpu'].requiresWebGpuF16, false);
  assert.equal(SPEECH_MODELS['whisper-turbo-webgpu'].device, 'webgpu');
  assert.equal(SPEECH_MODELS['whisper-turbo-webgpu'].dtype, 'q4f16');
  assert.equal(SPEECH_MODELS['whisper-turbo-webgpu'].requiresWebGpuF16, true);
  assert.match(SPEECH_MODELS['whisper-turbo-webgpu'].revision, /^[0-9a-f]{40}$/);
});
