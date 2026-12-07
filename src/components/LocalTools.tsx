import { useEffect, useRef, useState } from 'react';
import {
  availabilityLabel,
  runChromePrompt,
  SUPPORTED_LANGUAGES,
  translateLocalText,
  type ChromeAiCapabilities,
  type SupportedLanguage,
} from '../lib/chrome-ai';
import {
  DOCUMENT_LIMIT,
  formatRagContext,
  MAX_AUDIO_BYTES,
  QUESTION_LIMIT,
  SPECIALISTS,
  SPEECH_MODELS,
} from '../lib/local-tools';
import type { SpecialistEvent, SpecialistKind, SpecialistRequest, SpeechModelKey } from '../lib/local-tools';
import { readAudio } from '../lib/read-audio';

type ToolTab = SpecialistKind | 'translate' | 'chrome-prompt';

type Props = {
  blocked: boolean;
  generatorLoaded: boolean;
  webGpuF16: boolean;
  chromeAi: ChromeAiCapabilities | null;
  onStart: () => boolean;
  onEnd: () => void;
  insert: (text: string) => void;
};

export default function LocalTools({ blocked, generatorLoaded, webGpuF16, chromeAi, onStart, onEnd, insert }: Props) {
  const [tab, setTab] = useState<ToolTab>('search');
  const [speechModel, setSpeechModel] = useState<SpeechModelKey>('whisper-base-cpu');
  const [document, setDocument] = useState('');
  const [query, setQuery] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sourceText, setSourceText] = useState('');
  const [sourceLang, setSourceLang] = useState<SupportedLanguage | 'auto'>('auto');
  const [targetLang, setTargetLang] = useState<SupportedLanguage>('en');
  const [translation, setTranslation] = useState<{ text: string; source: string; target: string; confidence: number | null; elapsedMs: number } | null>(null);
  const [chromePromptInput, setChromePromptInput] = useState('');
  const [chromePromptOutput, setChromePromptOutput] = useState('');
  const [chromePromptMetrics, setChromePromptMetrics] = useState<{ ttftMs: number | null; totalMs: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<Extract<SpecialistEvent, { type: 'matches' | 'transcript' }> | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const holdsSession = useRef(false);
  const jobRef = useRef<AbortController | null>(null);
  useEffect(() => () => { jobRef.current?.abort(); workerRef.current?.terminate(); }, []);

  const isSpecialist = tab === 'search' || tab === 'speech';
  const activeSpeechSpec = SPEECH_MODELS[speechModel];
  const spec = tab === 'search' ? SPECIALISTS.search : tab === 'speech' ? activeSpeechSpec : null;
  const speechUnavailable = tab === 'speech' && activeSpeechSpec.requiresWebGpuF16 && !webGpuF16;

  function clearResult() {
    setResult(null);
    setTranslation(null);
    setChromePromptOutput('');
    setChromePromptMetrics(null);
    setStatus('');
  }
  function finish() {
    jobRef.current?.abort(); jobRef.current = null;
    workerRef.current?.terminate(); workerRef.current = null;
    setBusy(false);
    if (holdsSession.current) { holdsSession.current = false; onEnd(); }
  }
  async function loadTextFile(selected: File | null) {
    if (!selected) return;
    try {
      const text = await selected.text();
      if (text.length > DOCUMENT_LIMIT) {
        setStatus(`O arquivo tem ${text.length.toLocaleString('pt-BR')} caracteres. O limite é ${DOCUMENT_LIMIT.toLocaleString('pt-BR')}.`);
      } else {
        setStatus(`Arquivo "${selected.name}" carregado (${text.length.toLocaleString('pt-BR')} caracteres).`);
      }
      setDocument(text);
      setResult(null);
    } catch {
      setStatus('Não foi possível ler o arquivo de texto selecionado.');
    }
  }
  async function run() {
    if (jobRef.current || blocked) return;
    const job = new AbortController();
    jobRef.current = job;
    clearResult(); setBusy(true);
    try {
      if (tab === 'translate') {
        setStatus('Executando tradução local via Chrome Built-in AI…');
        const translated = await translateLocalText({
          text: sourceText,
          sourceLanguage: sourceLang,
          targetLanguage: targetLang,
          signal: job.signal,
          onProgress: (percent) => setStatus(`Baixando pacote de idioma no navegador (${percent}%)…`),
        });
        if (job.signal.aborted) return;
        setTranslation({
          text: translated.translatedText,
          source: translated.sourceLanguage,
          target: translated.targetLanguage,
          confidence: translated.confidence,
          elapsedMs: translated.elapsedMs,
        });
        const confText = translated.confidence !== null ? ` (confiança ${Math.round(translated.confidence * 100)}%)` : '';
        setStatus(`Traduzido localmente (${translated.sourceLanguage} → ${translated.targetLanguage}${confText}) em ${(translated.elapsedMs / 1000).toFixed(2)} s.`);
        finish();
        return;
      }

      if (tab === 'chrome-prompt') {
        setStatus('Iniciando sessão local na Prompt API do navegador (Gemini Nano)…');
        const output = await runChromePrompt({
          systemPrompt: 'Responda em português brasileiro de forma clara, direta e concisa.',
          userPrompt: chromePromptInput,
          signal: job.signal,
          onProgress: (percent) => setStatus(`Preparando modelo integrado do Chrome (${percent}%)…`),
          onDelta: (_delta, accumulated) => setChromePromptOutput(accumulated),
        });
        if (job.signal.aborted) return;
        setChromePromptOutput(output.text);
        setChromePromptMetrics({ ttftMs: output.ttftMs, totalMs: output.totalMs });
        const ttftLabel = output.ttftMs !== null ? `${(output.ttftMs / 1000).toFixed(2)} s` : 'N/D';
        setStatus(`Prompt API concluída. Primeiro trecho em ${ttftLabel}; total ${(output.totalMs / 1000).toFixed(2)} s.`);
        finish();
        return;
      }

      let request: SpecialistRequest;
      if (tab === 'speech') {
        if (!file) throw new Error('Escolha um arquivo de áudio.');
        if (speechUnavailable) throw new Error('Whisper Large v3 Turbo requer WebGPU com shader-f16 nesta máquina. Escolha Whisper base (CPU).');
        setStatus('Preparando o áudio neste aparelho…');
        request = { kind: tab, audio: await readAudio(file, job.signal), speechModel };
      } else { request = { kind: tab, document, query }; }
      if (job.signal.aborted) return;
      if (!onStart()) throw new Error('Aguarde a operação do modelo de conversa e tente novamente.');
      holdsSession.current = true;
      const worker = new Worker(new URL('../worker/specialist.worker.ts', import.meta.url), { type: 'module' });
      workerRef.current = worker;
      worker.onmessage = ({ data }: MessageEvent<SpecialistEvent>) => {
        if (job.signal.aborted) return;
        if (data.type === 'progress') { setStatus(data.message); return; }
        if (data.type === 'error') setStatus(`A ferramenta encontrou um erro. ${data.message}`);
        else {
          setResult(data);
          setStatus(data.type === 'matches' ? `Busca concluída em ${data.passages} trechos.` : data.text ? 'Confira a transcrição, em especial nomes, números e datas, antes de inseri-la na mensagem.' : 'Nenhuma fala reconhecida.');
        }
        finish();
      };
      worker.onerror = () => {
        if (job.signal.aborted) return;
        setStatus('A ferramenta parou. Confira a conexão com os arquivos do modelo e tente novamente.'); finish();
      };
      setStatus(`Carregando ${spec!.name} do cache ou da rede…`);
      worker.postMessage(request, request.kind === 'speech' ? [request.audio.buffer] : []);
    } catch (error) {
      if (job.signal.aborted) return;
      setStatus(error instanceof Error ? error.message : 'Não foi possível iniciar a ferramenta.'); finish();
    }
  }

  function switchTab(next: ToolTab) {
    if (busy || tab === next) return;
    setTab(next);
    if (next !== 'speech') setFile(null);
    clearResult();
  }

  return <details className="local-tools panel" id="ferramentas">
    <summary>Ferramentas locais · RAG, Áudio e IA Nativa do Navegador</summary>
    <div className="tools-content">
      <div className="segmented" role="group" aria-label="Escolher ferramenta">
        <button type="button" disabled={busy} aria-pressed={tab === 'search'} className={tab === 'search' ? 'selected' : ''} onClick={() => switchTab('search')}>Buscar em documento (RAG)</button>
        <button type="button" disabled={busy} aria-pressed={tab === 'speech'} className={tab === 'speech' ? 'selected' : ''} onClick={() => switchTab('speech')}>Transcrever áudio</button>
        <button type="button" disabled={busy} aria-pressed={tab === 'translate'} className={tab === 'translate' ? 'selected' : ''} onClick={() => switchTab('translate')}>Tradutor nativo (Chrome AI)</button>
        <button type="button" disabled={busy} aria-pressed={tab === 'chrome-prompt'} className={tab === 'chrome-prompt' ? 'selected' : ''} onClick={() => switchTab('chrome-prompt')}>Prompt API (Chrome AI)</button>
      </div>

      {!isSpecialist && (
        <div className="chrome-ai-badges" aria-label="Disponibilidade das APIs nativas do navegador">
          <span className={`chrome-pill is-${chromeAi?.prompt ?? 'unavailable'}`}>Prompt API: {availabilityLabel(chromeAi?.prompt ?? 'unavailable')}</span>
          <span className={`chrome-pill is-${chromeAi?.languageDetector ?? 'unavailable'}`}>LanguageDetector: {availabilityLabel(chromeAi?.languageDetector ?? 'unavailable')}</span>
          <span className={`chrome-pill is-${chromeAi?.translator ?? 'unavailable'}`}>Translator: {availabilityLabel(chromeAi?.translator ?? 'unavailable')}</span>
          <span className={`chrome-pill is-${chromeAi?.summarizer ?? 'unavailable'}`}>Summarizer: {availabilityLabel(chromeAi?.summarizer ?? 'unavailable')}</span>
        </div>
      )}

      <p>
        {tab === 'search'
          ? 'Cole um texto ou carregue um arquivo .txt/.md e faça uma pergunta. O E5 classifica até três trechos por similaridade cosseno para montar contexto RAG local.'
          : tab === 'speech'
            ? 'Transcrição experimental com Whisper. Escolha um áudio em português de até 30 segundos e 8 MiB. Confira nomes, números e datas no texto reconhecido.'
            : tab === 'translate'
              ? 'Usa as APIs nativas LanguageDetector e Translator do Chrome (sem download ONNX e sem liberar o modelo WebGPU carregado).'
              : 'Testa a window.LanguageModel (Gemini Nano integrada ao Chrome) para comparar latência e experiência zero-download com os modelos WebGPU do catálogo.'}
      </p>

      <form onSubmit={event => { event.preventDefault(); void run(); }}>
        {tab === 'search' && <>
          <label htmlFor="source-file">Carregar arquivo de texto (opcional) <small>.txt ou .md</small></label>
          <input id="source-file" type="file" accept=".txt,.md,text/plain,text/markdown" disabled={busy} onChange={e => void loadTextFile(e.target.files?.[0] ?? null)} />
          <label htmlFor="source-document">Documento <small>Até 24.000 caracteres</small></label>
          <textarea id="source-document" rows={4} value={document} disabled={busy} onChange={e => { setDocument(e.target.value); clearResult(); }} required />
          <label htmlFor="source-question">Pergunta sobre o documento</label>
          <input id="source-question" value={query} disabled={busy} onChange={e => { setQuery(e.target.value); clearResult(); }} required />
        </>}

        {tab === 'speech' && <>
          <label htmlFor="speech-model">Motor de transcrição</label>
          <select id="speech-model" value={speechModel} disabled={busy} onChange={e => { setSpeechModel(e.target.value as SpeechModelKey); clearResult(); }}>
            <option value="whisper-base-cpu">Whisper base · CPU WASM (~80 MB)</option>
            <option value="whisper-turbo-webgpu">Whisper Large v3 Turbo · WebGPU q4f16 (~568 MB, experimental)</option>
          </select>
          <label htmlFor="source-audio">Arquivo de áudio <small>WAV, MP3 ou formato compatível com seu navegador</small></label>
          <input id="source-audio" type="file" accept="audio/*" disabled={busy} onChange={e => { setFile(e.target.files?.[0] ?? null); clearResult(); }} />
        </>}

        {tab === 'translate' && <>
          <div className="translate-grid">
            <div>
              <label htmlFor="source-lang">Idioma de origem</label>
              <select id="source-lang" value={sourceLang} disabled={busy} onChange={e => setSourceLang(e.target.value as SupportedLanguage | 'auto')}>
                <option value="auto">Detectar automaticamente</option>
                {SUPPORTED_LANGUAGES.map(lang => <option key={lang.code} value={lang.code}>{lang.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="target-lang">Traduzir para</label>
              <select id="target-lang" value={targetLang} disabled={busy} onChange={e => setTargetLang(e.target.value as SupportedLanguage)}>
                {SUPPORTED_LANGUAGES.map(lang => <option key={lang.code} value={lang.code}>{lang.label}</option>)}
              </select>
            </div>
          </div>
          <label htmlFor="translate-input">Texto para traduzir localmente</label>
          <textarea id="translate-input" rows={3} value={sourceText} disabled={busy} placeholder="Cole ou escreva um trecho em português, inglês ou espanhol…" onChange={e => { setSourceText(e.target.value); clearResult(); }} required />
        </>}

        {tab === 'chrome-prompt' && <>
          <label htmlFor="chrome-prompt-input">Prompt para Chrome Built-in Prompt API</label>
          <textarea id="chrome-prompt-input" rows={3} value={chromePromptInput} disabled={busy} placeholder="Ex.: Explique em 3 frases a diferença entre quantização 1-bit e 4-bit." onChange={e => { setChromePromptInput(e.target.value); clearResult(); }} required />
        </>}

        {spec ? (
          <p className="tool-source"><a href={`https://huggingface.co/${spec.id}/tree/${spec.revision}`} target="_blank" rel="noreferrer">{spec.name}</a> · Primeiro uso ≈ {spec.downloadMB} MB · Execução local em {tab === 'speech' && activeSpeechSpec.device === 'webgpu' ? 'WebGPU (q4f16)' : 'CPU (WASM)'}. O conteúdo fica neste aparelho.</p>
        ) : (
          <p className="tool-source"><a href="https://developer.chrome.com/docs/ai/built-in-apis" target="_blank" rel="noreferrer">Chrome Built-in AI APIs</a> · Execução nativa no navegador, sem chave de API e sem encerrar o modelo WebGPU carregado.</p>
        )}

        {isSpecialist && generatorLoaded && <p>Ao iniciar, o modelo de conversa será liberado. Seu histórico e rascunho ficam nesta sessão.</p>}
        {speechUnavailable && <p role="status">Whisper Large v3 Turbo exige WebGPU com shader-f16, indisponível neste navegador. Use Whisper base (CPU).</p>}
        {tab === 'speech' && file && (!file.size || file.size > MAX_AUDIO_BYTES) && <p role="status">Escolha um arquivo de áudio com conteúdo e até 8 MiB.</p>}
        {blocked && <p>Aguarde a operação do modelo de conversa.</p>}
        {tab === 'search' && (document.length > DOCUMENT_LIMIT || query.length > QUESTION_LIMIT) && <p role="status">Use até 24.000 caracteres no documento e 512 na pergunta.</p>}

        {busy ? <button type="button" className="button-outline" onClick={event => { event.preventDefault(); finish(); setStatus('Operação cancelada.'); }}>Cancelar ferramenta</button>
          : <button type="submit" className="button-outline" disabled={blocked || (
            tab === 'search' ? !document.trim() || !query.trim() || document.length > DOCUMENT_LIMIT || query.length > QUESTION_LIMIT
              : tab === 'speech' ? speechUnavailable || !file || !file.size || file.size > MAX_AUDIO_BYTES
                : tab === 'translate' ? !sourceText.trim() || chromeAi?.translator === 'unavailable'
                  : !chromePromptInput.trim() || chromeAi?.prompt === 'unavailable'
          )}>
            {tab === 'search' ? 'Buscar trechos' : tab === 'speech' ? 'Transcrever em português' : tab === 'translate' ? 'Traduzir localmente' : 'Executar na Prompt API'}
          </button>}
      </form>

      <p role="status" className="tool-status">{status}</p>

      {result?.type === 'matches' && <>
        <div className="rag-bulk-action">
          <button type="button" className="button-quiet" disabled={blocked || !result.matches.length} onClick={() => insert(formatRagContext(query, result.matches))}>
            Inserir top-{result.matches.length} trechos como contexto RAG
          </button>
        </div>
        <ol className="tool-matches">{result.matches.map((match, index) => <li key={index}>
          <strong>Parágrafo {match.paragraph} · similaridade {Math.round(Math.max(0, Math.min(1, match.score)) * 100)}%</strong>
          <blockquote>{match.text}</blockquote>
          <button type="button" className="button-quiet" disabled={blocked} onClick={() => insert(`${query.trim()}\n\nTrecho do documento (parágrafo ${match.paragraph}):\n${match.text}`)}>Inserir pergunta e trecho na mensagem</button>
        </li>)}</ol>
      </>}

      {result?.type === 'transcript' && <div className="tool-transcript">
        <label htmlFor="tool-transcript">Transcrição editável</label>
        <textarea id="tool-transcript" rows={3} value={result.text} onChange={e => setResult({ ...result, text: e.target.value })} />
        <button type="button" className="button-quiet" disabled={blocked || !result.text.trim()} onClick={() => insert(result.text.trim())}>Inserir transcrição na mensagem</button>
      </div>}

      {translation && <div className="tool-transcript">
        <label htmlFor="tool-translation">Tradução local ({translation.source} → {translation.target})</label>
        <textarea id="tool-translation" rows={3} value={translation.text} onChange={e => setTranslation({ ...translation, text: e.target.value })} />
        <button type="button" className="button-quiet" disabled={blocked || !translation.text.trim()} onClick={() => insert(translation.text.trim())}>Inserir tradução na mensagem</button>
      </div>}

      {chromePromptOutput && <div className="tool-transcript">
        <label htmlFor="chrome-prompt-output">
          Resposta da Chrome Built-in Prompt API
          {chromePromptMetrics && <small> · TTFT {chromePromptMetrics.ttftMs !== null ? `${(chromePromptMetrics.ttftMs / 1000).toFixed(2)} s` : 'N/D'} · Total {(chromePromptMetrics.totalMs / 1000).toFixed(2)} s</small>}
        </label>
        <textarea id="chrome-prompt-output" rows={4} value={chromePromptOutput} readOnly />
        <button type="button" className="button-quiet" disabled={blocked || !chromePromptOutput.trim()} onClick={() => insert(chromePromptOutput.trim())}>Inserir resposta no compositor</button>
      </div>}
    </div>
  </details>;
}
