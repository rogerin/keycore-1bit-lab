import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  detectSourceLanguage,
  normalizeAvailability,
  probeChromeAi,
  runChromePrompt,
  translateLocalText,
  type ChromeAiGlobal,
} from './chrome-ai.ts';

test('normalizeAvailability maps modern and legacy Chrome AI states safely', () => {
  assert.equal(normalizeAvailability('available'), 'available');
  assert.equal(normalizeAvailability('readily'), 'available');
  assert.equal(normalizeAvailability('downloadable'), 'downloadable');
  assert.equal(normalizeAvailability('after-download'), 'downloadable');
  assert.equal(normalizeAvailability('downloading'), 'downloading');
  assert.equal(normalizeAvailability('no'), 'unavailable');
  assert.equal(normalizeAvailability(undefined), 'unavailable');
});

test('probeChromeAi reports unavailable gracefully when browser lacks Built-in AI APIs', async () => {
  const result = await probeChromeAi({});
  assert.deepEqual(result, {
    prompt: 'unavailable',
    languageDetector: 'unavailable',
    translator: 'unavailable',
    summarizer: 'unavailable',
  });
});

test('probeChromeAi inspects each API independently and tolerates individual errors', async () => {
  const env: ChromeAiGlobal = {
    LanguageModel: { availability: async () => 'available', create: async () => ({ prompt: async () => '' }) },
    LanguageDetector: { availability: async () => 'downloadable', create: async () => ({ detect: async () => [] }) },
    Translator: { availability: async () => { throw new Error('blocked'); }, create: async () => ({ translate: async () => '' }) },
    Summarizer: { availability: async () => 'downloading', create: async () => ({ summarize: async () => '' }) },
  };
  const result = await probeChromeAi(env);
  assert.deepEqual(result, {
    prompt: 'available',
    languageDetector: 'downloadable',
    translator: 'unavailable',
    summarizer: 'downloading',
  });
});

test('translateLocalText detects source language, translates, and destroys instances on completion', async () => {
  let detectorDestroyed = 0;
  let translatorDestroyed = 0;
  const env: ChromeAiGlobal = {
    LanguageDetector: {
      create: async () => ({
        detect: async () => [{ detectedLanguage: 'en-US', confidence: 0.96 }],
        destroy: () => { detectorDestroyed += 1; },
      }),
    },
    Translator: {
      create: async ({ sourceLanguage, targetLanguage }) => {
        assert.equal(sourceLanguage, 'en');
        assert.equal(targetLanguage, 'pt');
        return {
          translate: async (text) => `PT:${text}`,
          destroy: () => { translatorDestroyed += 1; },
        };
      },
    },
  };
  const output = await translateLocalText({ text: 'Hello local AI', sourceLanguage: 'auto', targetLanguage: 'pt' }, env);
  assert.equal(output.sourceLanguage, 'en');
  assert.equal(output.targetLanguage, 'pt');
  assert.equal(output.confidence, 0.96);
  assert.equal(output.translatedText, 'PT:Hello local AI');
  assert.equal(detectorDestroyed, 1);
  assert.equal(translatorDestroyed, 1);
});

test('translateLocalText short-circuits without creating Translator when source matches target', async () => {
  let translatorCreated = 0;
  const env: ChromeAiGlobal = {
    Translator: {
      create: async () => {
        translatorCreated += 1;
        return { translate: async (value) => value };
      },
    },
  };
  const output = await translateLocalText({ text: 'Texto em português', sourceLanguage: 'pt', targetLanguage: 'pt' }, env);
  assert.equal(output.translatedText, 'Texto em português');
  assert.equal(translatorCreated, 0);
});

test('detectSourceLanguage destroys detector even when detect rejects', async () => {
  let destroyed = 0;
  const env: ChromeAiGlobal = {
    LanguageDetector: {
      create: async () => ({
        detect: async () => { throw new Error('detector failure'); },
        destroy: () => { destroyed += 1; },
      }),
    },
  };
  await assert.rejects(() => detectSourceLanguage('Olá', {}, env), /detector failure/);
  assert.equal(destroyed, 1);
});

test('runChromePrompt streams chunks, measures latency, and destroys session', async () => {
  let destroyed = 0;
  const deltas: string[] = [];
  const env: ChromeAiGlobal = {
    LanguageModel: {
      create: async () => ({
        prompt: async () => 'fallback',
        promptStreaming: async function* () {
          yield 'IA ';
          yield 'local';
        },
        destroy: () => { destroyed += 1; },
      }),
    },
  };
  const result = await runChromePrompt({
    systemPrompt: 'Responda curto.',
    userPrompt: 'Oi',
    onDelta: (delta) => deltas.push(delta),
  }, env);
  assert.equal(result.text, 'IA local');
  assert.deepEqual(deltas, ['IA ', 'local']);
  assert.equal(typeof result.ttftMs, 'number');
  assert.equal(destroyed, 1);
});
