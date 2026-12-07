export type ChromeAiAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable';

export type ChromeAiCapabilities = {
  prompt: ChromeAiAvailability;
  languageDetector: ChromeAiAvailability;
  translator: ChromeAiAvailability;
  summarizer: ChromeAiAvailability;
};

export type SupportedLanguage = 'pt' | 'en' | 'es';

export const SUPPORTED_LANGUAGES: ReadonlyArray<{ code: SupportedLanguage; label: string }> = [
  { code: 'pt', label: 'Português (pt)' },
  { code: 'en', label: 'Inglês (en)' },
  { code: 'es', label: 'Espanhol (es)' },
];

type DownloadProgressEvent = { loaded?: number; total?: number };
type DownloadMonitor = {
  addEventListener: (type: 'downloadprogress', listener: (event: DownloadProgressEvent) => void) => void;
};

type LanguageModelSession = {
  promptStreaming?: (input: string, options?: { signal?: AbortSignal }) => AsyncIterable<string>;
  prompt: (input: string, options?: { signal?: AbortSignal }) => Promise<string>;
  destroy?: () => void;
};

type LanguageDetectorInstance = {
  detect: (input: string) => Promise<Array<{ detectedLanguage: string; confidence?: number }>>;
  destroy?: () => void;
};

type TranslatorInstance = {
  translate: (input: string) => Promise<string>;
  destroy?: () => void;
};

type SummarizerInstance = {
  summarize: (input: string) => Promise<string>;
  destroy?: () => void;
};

export type ChromeAiGlobal = {
  LanguageModel?: {
    availability?: (options?: Record<string, unknown>) => Promise<string>;
    create: (options?: {
      initialPrompts?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      signal?: AbortSignal;
      monitor?: (monitor: DownloadMonitor) => void;
    }) => Promise<LanguageModelSession>;
  };
  LanguageDetector?: {
    availability?: () => Promise<string>;
    create: (options?: {
      signal?: AbortSignal;
      monitor?: (monitor: DownloadMonitor) => void;
    }) => Promise<LanguageDetectorInstance>;
  };
  Translator?: {
    availability?: (options: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
    create: (options: {
      sourceLanguage: string;
      targetLanguage: string;
      signal?: AbortSignal;
      monitor?: (monitor: DownloadMonitor) => void;
    }) => Promise<TranslatorInstance>;
  };
  Summarizer?: {
    availability?: (options?: Record<string, unknown>) => Promise<string>;
    create: (options?: {
      type?: 'key-points' | 'tldr' | 'teaser' | 'headline';
      format?: 'plain-text' | 'markdown';
      length?: 'short' | 'medium' | 'long';
      signal?: AbortSignal;
      monitor?: (monitor: DownloadMonitor) => void;
    }) => Promise<SummarizerInstance>;
  };
};

export function normalizeAvailability(raw: unknown): ChromeAiAvailability {
  if (raw === 'available' || raw === 'readily') return 'available';
  if (raw === 'downloadable' || raw === 'after-download') return 'downloadable';
  if (raw === 'downloading') return 'downloading';
  return 'unavailable';
}

export function availabilityLabel(status: ChromeAiAvailability): string {
  switch (status) {
    case 'available': return 'Pronto no navegador';
    case 'downloadable': return 'Baixável pelo Chrome';
    case 'downloading': return 'Baixando no Chrome';
    default: return 'Indisponível';
  }
}

export async function probeChromeAi(
  env: ChromeAiGlobal = globalThis as unknown as ChromeAiGlobal,
): Promise<ChromeAiCapabilities> {
  const safeCheck = async (fn?: () => Promise<string>): Promise<ChromeAiAvailability> => {
    if (!fn) return 'unavailable';
    try {
      return normalizeAvailability(await fn());
    } catch {
      return 'unavailable';
    }
  };

  const [prompt, languageDetector, translator, summarizer] = await Promise.all([
    safeCheck(env.LanguageModel?.availability ? () => env.LanguageModel!.availability!() : undefined),
    safeCheck(env.LanguageDetector?.availability ? () => env.LanguageDetector!.availability!() : undefined),
    safeCheck(
      env.Translator?.availability
        ? () => env.Translator!.availability!({ sourceLanguage: 'pt', targetLanguage: 'en' })
        : undefined,
    ),
    safeCheck(env.Summarizer?.availability ? () => env.Summarizer!.availability!() : undefined),
  ]);

  return { prompt, languageDetector, translator, summarizer };
}

function attachMonitor(onProgress?: (percent: number) => void) {
  if (!onProgress) return undefined;
  return (monitor: DownloadMonitor) => {
    monitor.addEventListener('downloadprogress', (event) => {
      const loaded = typeof event.loaded === 'number' ? event.loaded : 0;
      const total = typeof event.total === 'number' && event.total > 0 ? event.total : 1;
      const ratio = loaded <= 1 && total === 1 ? loaded : loaded / total;
      onProgress(Math.max(0, Math.min(100, Math.round(ratio * 100))));
    });
  };
}

export async function detectSourceLanguage(
  text: string,
  options: { signal?: AbortSignal; onProgress?: (percent: number) => void } = {},
  env: ChromeAiGlobal = globalThis as unknown as ChromeAiGlobal,
): Promise<{ language: string; confidence: number | null }> {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Informe um texto para detectar o idioma.');
  if (!env.LanguageDetector) {
    throw new Error('LanguageDetector API indisponível neste navegador.');
  }
  const detector = await env.LanguageDetector.create({
    signal: options.signal,
    monitor: attachMonitor(options.onProgress),
  });
  try {
    const results = await detector.detect(trimmed);
    const best = results[0];
    if (!best?.detectedLanguage) {
      throw new Error('Não foi possível identificar o idioma do texto.');
    }
    return {
      language: best.detectedLanguage.split('-')[0].toLowerCase(),
      confidence: typeof best.confidence === 'number' ? best.confidence : null,
    };
  } finally {
    detector.destroy?.();
  }
}

export async function translateLocalText(
  params: {
    text: string;
    sourceLanguage: SupportedLanguage | 'auto';
    targetLanguage: SupportedLanguage;
    signal?: AbortSignal;
    onProgress?: (percent: number) => void;
  },
  env: ChromeAiGlobal = globalThis as unknown as ChromeAiGlobal,
): Promise<{ translatedText: string; sourceLanguage: string; targetLanguage: SupportedLanguage; confidence: number | null; elapsedMs: number }> {
  const trimmed = params.text.trim();
  if (!trimmed) throw new Error('Informe um texto para traduzir.');
  if (!env.Translator) {
    throw new Error('Translator API indisponível neste navegador. Use Chrome 138+ com IA integrada habilitada.');
  }
  const startedAt = performance.now();
  let resolvedSource: string = params.sourceLanguage;
  let confidence: number | null = null;

  if (resolvedSource === 'auto') {
    const detected = await detectSourceLanguage(trimmed, { signal: params.signal, onProgress: params.onProgress }, env);
    resolvedSource = detected.language;
    confidence = detected.confidence;
  }

  if (resolvedSource === params.targetLanguage) {
    return {
      translatedText: trimmed,
      sourceLanguage: resolvedSource,
      targetLanguage: params.targetLanguage,
      confidence,
      elapsedMs: Math.max(0, performance.now() - startedAt),
    };
  }

  const translator = await env.Translator.create({
    sourceLanguage: resolvedSource,
    targetLanguage: params.targetLanguage,
    signal: params.signal,
    monitor: attachMonitor(params.onProgress),
  });
  try {
    const translatedText = await translator.translate(trimmed);
    return {
      translatedText,
      sourceLanguage: resolvedSource,
      targetLanguage: params.targetLanguage,
      confidence,
      elapsedMs: Math.max(0, performance.now() - startedAt),
    };
  } finally {
    translator.destroy?.();
  }
}

export async function runChromePrompt(
  params: {
    systemPrompt?: string;
    userPrompt: string;
    signal?: AbortSignal;
    onDelta?: (delta: string, accumulated: string) => void;
    onProgress?: (percent: number) => void;
  },
  env: ChromeAiGlobal = globalThis as unknown as ChromeAiGlobal,
): Promise<{ text: string; ttftMs: number | null; totalMs: number }> {
  const prompt = params.userPrompt.trim();
  if (!prompt) throw new Error('Digite uma mensagem para testar a Prompt API nativa.');
  if (!env.LanguageModel) {
    throw new Error('Prompt API (window.LanguageModel) indisponível neste navegador.');
  }

  const startedAt = performance.now();
  let ttftMs: number | null = null;
  let accumulated = '';

  const session = await env.LanguageModel.create({
    initialPrompts: params.systemPrompt ? [{ role: 'system', content: params.systemPrompt }] : undefined,
    signal: params.signal,
    monitor: attachMonitor(params.onProgress),
  });

  try {
    if (typeof session.promptStreaming === 'function') {
      const stream = session.promptStreaming(prompt, { signal: params.signal });
      for await (const chunk of stream) {
        if (!chunk) continue;
        if (ttftMs === null) ttftMs = Math.max(0, performance.now() - startedAt);
        // Handle both incremental deltas and cumulative chunks defensively.
        const delta = accumulated && chunk.startsWith(accumulated) ? chunk.slice(accumulated.length) : chunk;
        accumulated += delta;
        if (delta) params.onDelta?.(delta, accumulated);
      }
    } else {
      const text = await session.prompt(prompt, { signal: params.signal });
      ttftMs = Math.max(0, performance.now() - startedAt);
      accumulated = text;
      if (text) params.onDelta?.(text, accumulated);
    }
    return {
      text: accumulated,
      ttftMs,
      totalMs: Math.max(0, performance.now() - startedAt),
    };
  } finally {
    session.destroy?.();
  }
}
