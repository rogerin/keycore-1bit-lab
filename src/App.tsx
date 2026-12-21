import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { version as APP_VERSION } from '../package.json';
import LabModes, { currentArea } from './components/LabModes';
import VisionLab from './components/VisionLab';
import MedicineLab from './components/MedicineLab';
import SessionComparison from './components/SessionComparison';
import './components/experiments.css';
import LocalTools from './components/LocalTools';
import PipelineScene from './components/PipelineScene';
import WebMcpPanel from './components/WebMcpPanel';
import { probeChromeAi, type ChromeAiCapabilities } from './lib/chrome-ai';
import { buildLabWebMcpTools, registerLabWebMcp, type LabWebMcpHandlers } from './lib/webmcp';
import { tasks, benchmarkCases, evaluateOutput } from './lib/tasks';
import { DEFAULT_MODEL_KEY, getModel, MODELS, type ModelKey, type ModelSpec } from './lib/models';
import { DEFAULT_CONTEXT_TOKENS, DEFAULT_MAX_NEW_TOKENS, getContextLimits, MIN_CONTEXT_TOKENS, type ContextLimits } from './lib/context-limits';
import { CONTEXT_SLIDER_STEP, explainContextOverflow } from './lib/context-feedback';
import type { ChatMessage, Phase, RunResult, TaskMode, WorkerCommand, WorkerEvent } from './types';

const KorinoLab = lazy(() => import('./components/KorinoLab'));
const LiveLab = lazy(() => import('./components/LiveLab'));

const baseStages = [
  { title: 'Seu texto entra', label: 'ENTRADA', description: 'A mensagem e as instruções da tarefa compõem o contexto. Na execução local, esse conteúdo é enviado ao Worker do navegador.' },
  { title: 'O texto vira tokens', label: 'TOKENIZAÇÃO', description: 'O tokenizador transforma o contexto em IDs numéricos. Um token pode representar uma palavra, parte dela ou pontuação.' },
  { title: 'O contexto é processado', label: 'PREFILL', description: 'O modelo processa os tokens de entrada e prepara o contexto para gerar a resposta. Esse é o trabalho que antecede o primeiro token.' },
  { title: 'Pesos compactos entram em ação', label: 'PESOS COMPACTOS', description: 'A GPU executa as operações com os pesos compactados do modelo. Os elementos desta cena ilustram a estrutura; não mostram ativações internas medidas.' },
  { title: 'Um token de cada vez', label: 'GERAÇÃO', description: 'O modelo produz IDs de tokens em sequência. No modo ao vivo, cada novo token é contado pelo runtime e aciona a visualização.' },
  { title: 'A resposta aparece', label: 'SAÍDA', description: 'Os tokens são convertidos em texto e chegam ao chat em streaming. Os resultados podem ser avaliados e exportados no próprio aparelho.' },
];
const phaseLabels: Record<Phase, string> = {
  idle: 'Aguardando modelo', checking: 'Verificando GPU', download: 'Baixando arquivos',
  initializing: 'Preparando modelo', ready: 'Modelo pronto', tokenizing: 'Tokenizando entrada',
  prefill: 'Processando contexto', decoding: 'Gerando tokens', complete: 'Resposta concluída',
  stopped: 'Geração interrompida', error: 'Atenção necessária',
};
const metadataFor = (spec: ModelSpec): RunResult['model'] => ({ key: spec.key, id: spec.modelId, revision: spec.revision, runtimeVersion: '4.3.2', dtype: spec.dtype });
const weightBits: Record<ModelSpec['dtype'], string> = { q1: '1 bit', q2f16: '2 bits', q4f16: '4 bits' };
const initialModel = metadataFor(getModel(DEFAULT_MODEL_KEY));
const exampleFragments = ['Explique', ' como', ' funciona', ' uma', ' IA', ' local', '.'];
type ChatItem = { id: string; role: 'user' | 'assistant'; content: string; pending?: boolean; failed?: boolean };
type LogLevel = 'info' | 'warning' | 'error';
type LogItem = { id: number; time: string; text: string; level: LogLevel };
type DiagnosticEvent = { at: string; level: LogLevel; message: string; modelKey: ModelKey; workerEpoch: number; code?: string; detail?: string; phase?: Phase; inputTokens?: number; contextLimit?: number; maxNewTokens?: number };
type DiagnosticMetadata = Partial<Pick<DiagnosticEvent, 'level' | 'code' | 'detail' | 'phase' | 'modelKey' | 'inputTokens' | 'contextLimit' | 'maxNewTokens'>>;
type RecoveryPlan = { modelKey: ModelKey; origin: 'automatic' | 'manual'; stage: 'checking' | 'loading' };
type ActiveRun = Pick<RunResult, 'id' | 'input' | 'mode' | 'model' | 'messages' | 'generation' | 'visualizationEnabled' | 'caseId'>;
type Theme = 'light' | 'dark';
const THEME_STORAGE_KEY = 'keycore-ia-lab-theme';
type CountRequest = { previewId: string; messages: ChatMessage[]; modelKey: ModelKey };
type CountResult = { request: CountRequest; event: Extract<WorkerEvent, { type: 'counted' | 'count-error' }> };

function savedTheme(): Theme {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function Icon({ name, size = 18 }: { name: 'arrow' | 'external' | 'play' | 'pause' | 'next' | 'download' | 'reset' | 'github' | 'bolt' | 'stop' | 'check' | 'layers' | 'sun' | 'moon'; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    external: <path d="M6 18 18 6M6 6h12v12" />,
    play: <path d="m8 5 11 7-11 7Z" />,
    pause: <><path d="M8 5v14M16 5v14" /></>,
    next: <><path d="m6 5 10 7-10 7ZM19 5v14" /></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M5 16v5h14v-5" /></>,
    reset: <><path d="M3 10a9 9 0 1 1 2 8M3 4v6h6" /></>,
    github: <><path d="M9 19c-4 1-4-2-6-2m12 4v-3c0-1 .1-1.5-.5-2 3-.3 6-1.5 6-6a5 5 0 0 0-1.5-3.5 4.7 4.7 0 0 0-.1-3.5S17.7 2.6 15 4a13 13 0 0 0-6 0C6.3 2.6 5.1 3 5.1 3A4.7 4.7 0 0 0 5 6.5 5 5 0 0 0 3.5 10c0 4.5 3 5.7 6 6-.6.5-.5 1-.5 2v3" /></>,
    bolt: <path d="m13 2-9 12h7l-1 8 10-13h-7z" />,
    stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
    check: <path d="m5 12 4 4L19 6" />,
    layers: <><path d="m12 3 10 5-10 5L2 8Z M2 12l10 5 10-5M2 16l10 5 10-5" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
    moon: <path d="M20.9 13.2A9 9 0 0 1 10.8 3.1 9 9 0 1 0 20.9 13.2Z" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const number = (value: number | null | undefined, digits = 1) => value == null || !Number.isFinite(value) ? 'N/D' : value.toLocaleString('pt-BR', { maximumFractionDigits: digits });
function exportJson(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function App() {
  const [area, setArea] = useState(currentArea);
  const [theme, setTheme] = useState<Theme>(savedTheme);
  const [chromeAi, setChromeAi] = useState<ChromeAiCapabilities | null>(null);
  const [webMcpState, setWebMcpState] = useState<{ supported: boolean; registeredNames: string[] }>({ supported: false, registeredNames: [] });
  const specialistLock = useRef(false);
  const [medicalGpu, setMedicalGpu] = useState(false);
  const [specialistActive, setSpecialistActive] = useState(false);
  const [workerEpoch, setWorkerEpoch] = useState(0);
  const [recoveryNeeded, setRecoveryNeeded] = useState(false);
  const [recoveryStage, setRecoveryStage] = useState<'idle' | 'checking' | 'loading' | 'manual'>('idle');
  const [phase, setPhase] = useState<Phase>('idle');
  const [capability, setCapability] = useState<Extract<WorkerEvent, { type: 'capability' }> | null>(null);
  const [selectedKey, setSelectedKey] = useState<ModelKey>(DEFAULT_MODEL_KEY);
  const [loadedKey, setLoadedKey] = useState<ModelKey | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ loaded: 0, total: 0, file: '' });
  const [loadMs, setLoadMs] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [errorDetail, setErrorDetail] = useState<{ code?: string; detail?: string } | null>(null);
  const [fatalError, setFatalError] = useState(false);
  const [model, setModel] = useState(initialModel);
  const [mode, setMode] = useState<TaskMode>('chat');
  const [input, setInput] = useState('');
  const [chat, setChat] = useState<ChatItem[]>([]);
  const [tokens, setTokens] = useState<number[]>([]);
  const [live, setLive] = useState({ count: 0, ttft: null as number | null, tps: null as number | null, elapsed: 0 });
  const [runs, setRuns] = useState<RunResult[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [didactic, setDidactic] = useState(true);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [visualizationEnabled, setVisualizationEnabled] = useState(true);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [requestedContext, setRequestedContext] = useState(DEFAULT_CONTEXT_TOKENS);
  const [requestedOutput, setRequestedOutput] = useState(DEFAULT_MAX_NEW_TOKENS);
  const [loadedLimits, setLoadedLimits] = useState<ContextLimits | null>(null);
  const [countResult, setCountResult] = useState<CountResult | null>(null);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const countRequestRef = useRef<CountRequest | null>(null);
  const [selectedCase, setSelectedCase] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const activeRef = useRef<ActiveRun | null>(null);
  const failuresRef = useRef<Array<ActiveRun & { message: string; at: string; code?: string; detail?: string; phase?: Phase; inputTokens?: number }>>([]);
  const diagnosticEventsRef = useRef<DiagnosticEvent[]>([]);
  const diagnosticErrorsRef = useRef<Array<DiagnosticEvent & { model: RunResult['model'] }>>([]);
  const workerGenerationRef = useRef(0);
  const recoveryPlanRef = useRef<RecoveryPlan | null>(null);
  const automaticRecoveryUsedRef = useRef(false);
  const phaseRef = useRef<Phase>('idle');
  const attemptsRef = useRef(0);
  const modelRef = useRef(initialModel);
  const selectedKeyRef = useRef<ModelKey>(DEFAULT_MODEL_KEY);
  const loadedKeyRef = useRef<ModelKey | null>(null);
  const loadingKeyRef = useRef<ModelKey | null>(null);
  const modelLoadsRef = useRef<Array<{ model: RunResult['model']; loadMs: number; loadedAt: string }>>([]);
  const chatEnd = useRef<HTMLDivElement>(null);
  const logId = useRef(0);
  const reducedMotion = useRef(typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const addLog = useCallback((text: string, metadata: DiagnosticMetadata = {}) => {
    const now = new Date();
    const level = metadata.level ?? 'info';
    const item = { id: ++logId.current, time: now.toLocaleTimeString('pt-BR'), text, level };
    setLogs(previous => [item, ...previous].slice(0, 30));
    const spec = MODELS.find(item => item.key === metadata.modelKey) ?? MODELS.find(item => item.key === selectedKeyRef.current) ?? MODELS[0];
    const event: DiagnosticEvent = { ...metadata, at: now.toISOString(), level, message: text, modelKey: spec.key, workerEpoch: workerGenerationRef.current, phase: metadata.phase ?? phaseRef.current };
    diagnosticEventsRef.current = [...diagnosticEventsRef.current, event].slice(-250);
    if (level === 'error') diagnosticErrorsRef.current = [...diagnosticErrorsRef.current, { ...event, model: metadataFor(spec) }].slice(-50);
  }, []);
  const send = useCallback((command: WorkerCommand) => workerRef.current?.postMessage(command), []);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b1220' : '#ffffff');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Theme selection still works for this session when browser storage is blocked.
    }
  }, [theme]);

  useEffect(() => {
    // Keep per-token timings in the Worker. Coalesce React updates so a fast
    // decoder doesn't force a full render for each ID and text fragment.
    let timer = 0;
    let pendingIds: number[] = [];
    let latestToken: Extract<WorkerEvent, { type: 'token' }> | null = null;
    let delta = '';
    function flush() {
      window.clearTimeout(timer);
      timer = 0;
      const token = latestToken;
      const ids = pendingIds;
      const textDelta = delta;
      const requestId = activeRef.current?.id;
      pendingIds = []; latestToken = null; delta = '';
      if (!requestId) return;
      if (token) {
        setTokens(previous => [...previous, ...ids].slice(-16));
        setLive({ count: token.generatedTokens, ttft: token.ttftMs, tps: token.decodeTps, elapsed: token.elapsedMs });
      }
      if (textDelta) setChat(previous => previous.map(item => item.id === requestId ? { ...item, content: item.content + textDelta } : item));
    }
    const worker = new Worker(new URL('./worker/inference.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = ({ data: event }: MessageEvent<WorkerEvent>) => {
      if (workerRef.current !== worker) return;
      if ('requestId' in event && event.requestId && event.requestId !== activeRef.current?.id) return;
      switch (event.type) {
        case 'counted':
        case 'count-error': {
          const request = countRequestRef.current;
          if (request && request.previewId === event.previewId && request.modelKey === event.modelKey) {
            setCountResult({ request, event });
          }
          break;
        }
        case 'capability':
          setCapability(event);
          addLog(event.supported ? `Validador: WebGPU disponível; FP16 ${event.shaderF16 ? 'disponível' : 'indisponível'}.` : event.reason || 'Validador: WebGPU indisponível neste navegador.', { level: event.supported ? 'info' : 'warning', code: event.supported ? 'GPU_CAPABILITY_OK' : 'GPU_UNAVAILABLE' });
          break;
        case 'phase':
          phaseRef.current = event.phase;
          setPhase(event.phase);
          addLog(event.detail || phaseLabels[event.phase]);
          break;
        case 'progress':
          setProgress({ loaded: event.loaded, total: event.total, file: event.file || '' });
          break;
        case 'ready': {
          if (event.modelKey !== selectedKeyRef.current || event.modelKey !== loadingKeyRef.current) {
            addLog('Validador: um evento de modelo pronto foi descartado porque não corresponde à carga solicitada.', { level: 'warning', code: 'STALE_READY_EVENT', modelKey: event.modelKey });
            break;
          }
          const recovered = recoveryPlanRef.current?.modelKey === event.modelKey;
          phaseRef.current = 'ready';
          const info: RunResult['model'] = { key: event.modelKey, id: event.modelId, revision: event.revision, runtimeVersion: event.runtimeVersion, dtype: event.dtype };
          modelRef.current = info; loadedKeyRef.current = event.modelKey; loadingKeyRef.current = null;
          setModel(info); setLoadedKey(event.modelKey); setLoadedLimits(event.limits); setLoading(false); setPhase('ready'); setLoadMs(event.loadMs);
          recoveryPlanRef.current = null;
          setRecoveryNeeded(false); setRecoveryStage('idle'); setError(''); setErrorDetail(null);
          modelLoadsRef.current.push({ model: info, loadMs: event.loadMs, loadedAt: new Date().toISOString() });
          addLog(`Validador: ${getModel(event.modelKey).name} pronto na variante ${event.dtype}.`, { code: 'MODEL_READY' });
          if (recovered) addLog('Recuperação concluída. A conversa foi preservada; a próxima geração aguarda seu envio.', { code: 'RECOVERY_SUCCEEDED' });
          break;
        }
        case 'token':
        case 'text':
          if (event.type === 'token') {
            pendingIds.push(event.tokenId); latestToken = event;
          } else delta += event.textDelta;
          if (!timer) timer = window.setTimeout(flush, 50);
          break;
        case 'complete': {
          flush();
          const active = activeRef.current;
          if (!active) break;
          setChat(previous => previous.map(item => item.id === event.requestId ? { ...item, content: event.text, pending: false } : item));
          setLive({ count: event.metrics.outputTokens, ttft: event.metrics.ttftMs, tps: event.metrics.decodeTps, elapsed: event.metrics.totalMs });
          setRuns(previous => [{ ...active, generation: event.generation, output: event.text, metrics: event.metrics, stopped: event.stopped }, ...previous].slice(0, 100));
          setSelectedRunId(event.requestId);
          if (active.mode === 'chat' && event.text) setHistory(previous => [...previous, { role: 'user', content: active.input }, { role: 'assistant', content: event.text }]);
          setBusy(false); setPhase(event.stopped ? 'stopped' : 'complete');
          if (!event.stopped) automaticRecoveryUsedRef.current = false;
          addLog(`${event.stopped ? 'Interrompido' : 'Concluído'}: ${event.metrics.outputTokens} tokens gerados em ${number(event.metrics.totalMs / 1000)} s.`);
          activeRef.current = null;
          break;
        }
        case 'error': {
          flush();
          const failedRun = activeRef.current;
          const attemptedRecovery = recoveryPlanRef.current;
          loadingKeyRef.current = null;
          setError(event.message); setLoading(false); setBusy(false); setPhase('error');
          setErrorDetail({ code: event.code, detail: event.detail });
          setSelectedRunId(null); setLive({ count: 0, ttft: null, tps: null, elapsed: 0 });
          if (failedRun) {
            failuresRef.current.push({ ...failedRun, message: event.message, at: new Date().toISOString(), code: event.code, detail: event.detail, phase: event.phase, inputTokens: event.inputTokens });
            setInput(previous => previous || failedRun.input);
          }
          setChat(previous => previous.map(item => item.pending ? { ...item, pending: false, failed: true, content: item.content || 'A geração não foi concluída. Veja o diagnóstico nos eventos.' } : item));
          addLog(event.message, { level: 'error', code: event.code ?? 'RUNTIME_ERROR', detail: event.detail, phase: event.phase, modelKey: event.modelKey, inputTokens: event.inputTokens, contextLimit: failedRun?.generation.contextLimit, maxNewTokens: failedRun?.generation.maxNewTokens });
          activeRef.current = null;
          if (event.recovery === 'reload-worker') {
            if (!automaticRecoveryUsedRef.current) beginRecovery('automatic', selectedKeyRef.current);
            else {
              retireWorker(); recoveryPlanRef.current = null;
              setRecoveryNeeded(true); setRecoveryStage('manual');
              addLog('A tentativa automática foi interrompida após a nova falha. Use Recarregar modelo para tentar manualmente.', { level: 'warning', code: 'RECOVERY_BUDGET_EXHAUSTED' });
            }
          } else if (attemptedRecovery) {
            recoveryPlanRef.current = null; setRecoveryNeeded(true); setRecoveryStage('manual');
            addLog('O recarregamento não foi concluído. A recuperação automática parou e a tentativa manual continua disponível.', { level: 'warning', code: 'RECOVERY_LOAD_FAILED' });
          }
          break;
        }
      }
    };
    worker.onerror = () => {
      if (workerRef.current !== worker) return;
      flush();
      setError('Não foi possível iniciar o motor de IA. Recarregue a página e confira a conexão com os arquivos do aplicativo.');
      setErrorDetail({ code: 'WORKER_FATAL' });
      loadingKeyRef.current = null; loadedKeyRef.current = null;
      setLoading(false); setBusy(false); setLoadedKey(null); setFatalError(true); setPhase('error'); setSelectedRunId(null);
      recoveryPlanRef.current = null; setRecoveryStage('manual');
      setLive({ count: 0, ttft: null, tps: null, elapsed: 0 });
      setChat(previous => previous.map(item => item.pending ? { ...item, pending: false, failed: true, content: item.content || 'O motor foi interrompido. Recarregue a página para tentar novamente.' } : item));
      if (activeRef.current) failuresRef.current.push({ ...activeRef.current, message: 'Falha fatal do Worker', at: new Date().toISOString() });
      addLog('O Worker foi interrompido. Recarregue a aplicação para reiniciar o motor.', { level: 'error', code: 'WORKER_FATAL' });
      activeRef.current = null; worker.terminate(); workerRef.current = null;
    };
    worker.postMessage({ type: 'check' } satisfies WorkerCommand);
    return () => {
      window.clearTimeout(timer);
      worker.onmessage = null; worker.onerror = null; worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
    };
  }, [addLog, workerEpoch]);

  useEffect(() => {
    const navigate = () => {
      setArea(currentArea());
      if (['#texto', '#korino', '#imagem', '#video', '#medicina', '#gpt-live'].includes(location.hash)) window.scrollTo({ top: 0, behavior: 'instant' });
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  useLayoutEffect(() => {
    if (area === 'texto' && ['#laboratorio', '#experimento', '#resultados', '#pipeline'].includes(location.hash))
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [area]);
  useEffect(() => {
    if (!playing || !didactic || area !== 'texto') return;
    const panel = document.getElementById('pipeline');
    if (!panel) return;
    let timer = 0;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearInterval(timer);
      if (entry.isIntersecting) timer = window.setInterval(() => {
        if (!document.hidden) setStep(value => (value + 1) % baseStages.length);
      }, 2300);
    });
    observer.observe(panel);
    return () => { observer.disconnect(); window.clearInterval(timer); };
  }, [playing, didactic, area]);
  useEffect(() => {
    if (chat.length > 0) chatEnd.current?.scrollIntoView({ behavior: 'auto', block: 'nearest' });
  }, [chat]);

  const task = tasks.find(item => item.id === mode)!;
  const selectedModel = getModel(selectedKey);
  const loaded = loadedKey === selectedKey;
  const limits = loaded && loadedLimits ? loadedLimits : getContextLimits(selectedModel, capability?.hints);
  const contextLimit = Math.min(requestedContext, limits.maxContextTokens);
  const outputCeiling = Math.max(0, Math.min(limits.maxOutputTokens, contextLimit - 1));
  const maxNewTokens = Math.min(requestedOutput, outputCeiling);
  const maxInputTokens = Math.min(limits.maxInputTokens ?? contextLimit, contextLimit - maxNewTokens);
  const text = input.trim();
  const messages = useMemo<ChatMessage[]>(() => [
    { role: 'system', content: task.systemPrompt },
    ...(mode === 'chat' ? history : []),
    { role: 'user', content: text },
  ], [task.systemPrompt, mode, history, text]);

  useEffect(() => {
    setCountResult(null);
    if (!loaded || busy || !text) return;
    const request = { previewId: crypto.randomUUID(), modelKey: selectedKey, messages };
    countRequestRef.current = request;
    const timer = window.setTimeout(() => send({ type: 'count', ...request }), 160);
    return () => {
      window.clearTimeout(timer);
      countRequestRef.current = null;
    };
  }, [loaded, busy, text, selectedKey, messages, workerEpoch, send]);

  // Match the exact draft even between render and effect cleanup, when an old
  // count can arrive after the user has already edited the message or history.
  const preview = loaded && countResult?.request.messages === messages && countResult.request.modelKey === selectedKey
    ? countResult.event : null;
  const inputTokens = preview?.type === 'counted' ? preview.inputTokens : null;
  const remaining = inputTokens === null ? null : contextLimit - maxNewTokens - inputTokens;
  const exceedsPrefill = inputTokens !== null && limits.maxInputTokens !== undefined && inputTokens > limits.maxInputTokens;
  const canSubmit = loaded && !busy && !!text && maxNewTokens > 0 && inputTokens !== null && inputTokens <= maxInputTokens;
  const weightsLabel = `Pesos de ${weightBits[selectedModel.dtype]}`;
  const stages = baseStages.map((stage, index) => index === 3 ? {
    ...stage,
    label: weightsLabel.toUpperCase(),
    description: `A GPU usa os pesos de ${selectedModel.name} na variante ${selectedModel.quantizationLabel}. Eles são carregados antes da conversa e reutilizados durante o contexto e a geração. A cena é ilustrativa, sem ativações internas medidas.`,
  } : stage);
  const filteredCases = benchmarkCases.filter(item => item.mode === mode);
  const percent = progress.total > 0 ? Math.min(100, (progress.loaded / progress.total) * 100) : 0;
  const last = runs.find(run => run.id === selectedRunId);
  const evaluation = last && !last.stopped ? evaluateOutput(last.mode, last.output, last.input) : null;
  const actualStep = phase === 'tokenizing' ? 1 : phase === 'prefill' ? 2 : phase === 'download' || phase === 'initializing' ? 3 : phase === 'decoding' ? 4 : phase === 'complete' || phase === 'stopped' ? 5 : -1;
  const visibleStep = didactic ? step : actualStep;

  function unavailableReason(spec: ModelSpec) {
    if (specialistActive || specialistLock.current) return 'Aguarde a ferramenta local ou cancele a operação.';
    if (fatalError) return 'Recarregue a aplicação para reiniciar o motor.';
    if (recoveryStage === 'manual' && workerRef.current === null) return 'O motor está parado. Use Recarregar modelo para tentar novamente.';
    if (capability === null) return 'Verificando compatibilidade com a GPU…';
    if (!capability.supported) return 'Execução indisponível: este navegador não disponibilizou WebGPU.';
    if (spec.requiresShaderF16 && !capability.shaderF16) return 'Este modelo requer shader-f16, indisponível nesta GPU.';
    const profile = getContextLimits(spec, capability.hints);
    if (profile.maxContextTokens < MIN_CONTEXT_TOKENS) return `${profile.reason} Tente outro modelo ou um aparelho com mais memória.`;
    return '';
  }
  function retireWorker() {
    const worker = workerRef.current;
    if (worker) { worker.onmessage = null; worker.onerror = null; worker.terminate(); }
    workerRef.current = null; loadedKeyRef.current = null; loadingKeyRef.current = null;
    setLoadedKey(null); setLoading(false); setLoadMs(null); setTokens([]); setCapability(null);
    setProgress({ loaded: 0, total: 0, file: '' });
  }
  function beginRecovery(origin: RecoveryPlan['origin'], modelKey: ModelKey) {
    retireWorker();
    automaticRecoveryUsedRef.current = origin === 'automatic';
    recoveryPlanRef.current = { modelKey, origin, stage: 'checking' };
    setRecoveryNeeded(true); setRecoveryStage('checking'); setPhase('checking');
    phaseRef.current = 'checking';
    workerGenerationRef.current += 1;
    setWorkerEpoch(workerGenerationRef.current);
    addLog(origin === 'automatic'
      ? `Recuperação automática 1 de 1: reiniciando o motor para ${getModel(modelKey).name}. A geração não será repetida.`
      : `Recuperação manual solicitada para ${getModel(modelKey).name}. Verificando o novo motor.`,
    { code: origin === 'automatic' ? 'RECOVERY_STARTED' : 'MANUAL_RECOVERY_STARTED', modelKey });
  }
  function recoverManually() {
    if (specialistLock.current || activeRef.current || loadingKeyRef.current || recoveryPlanRef.current || fatalError) return;
    beginRecovery('manual', selectedKeyRef.current);
  }
  function resetConversationView() {
    setHistory([]); setChat([]); setTokens([]); setSelectedRunId(null);
    setLive({ count: 0, ttft: null, tps: null, elapsed: 0 });
  }
  function selectModel(key: ModelKey, disposePrevious = true) {
    if (loadingKeyRef.current || activeRef.current || loading || busy) return false;
    if (key === selectedKeyRef.current) return true;
    if (recoveryPlanRef.current) {
      recoveryPlanRef.current = null; setRecoveryStage('idle'); setRecoveryNeeded(false);
      addLog('Recuperação cancelada: outro modelo foi selecionado. O carregamento aguarda uma nova ação.', { code: 'RECOVERY_SELECTION_CHANGED' });
    }
    automaticRecoveryUsedRef.current = false;
    const previousLoaded = loadedKeyRef.current;
    selectedKeyRef.current = key; loadedKeyRef.current = null;
    setRequestedContext(DEFAULT_CONTEXT_TOKENS); setRequestedOutput(DEFAULT_MAX_NEW_TOKENS);
    setSelectedKey(key); setLoadedKey(null); setLoadMs(null); setError(''); setErrorDetail(null);
    setProgress({ loaded: 0, total: 0, file: '' }); resetConversationView();
    const info = metadataFor(getModel(key)); modelRef.current = info; setModel(info);
    if (disposePrevious && previousLoaded) send({ type: 'dispose' });
    setPhase('idle');
    addLog(`${getModel(key).name} selecionado. A conversa foi reiniciada; os resultados anteriores continuam no JSON.`);
    return true;
  }
  function loadModel(key: ModelKey = selectedKeyRef.current, options: { preserveConversation?: boolean; recovery?: boolean } = {}) {
    if (loadingKeyRef.current || activeRef.current || loading || busy || loadedKeyRef.current === key || unavailableReason(getModel(key))) return false;
    if (options.preserveConversation) {
      if (key !== selectedKeyRef.current) return false;
    } else if (!selectModel(key, false)) return false;
    if (!options.recovery) {
      automaticRecoveryUsedRef.current = false; recoveryPlanRef.current = null;
      setRecoveryNeeded(false); setRecoveryStage('idle');
    }
    loadingKeyRef.current = key; loadedKeyRef.current = null;
    setLoadedKey(null); setLoading(true); setLoadMs(null); setError(''); setErrorDetail(null); setPhase('download');
    setProgress({ loaded: 0, total: 0, file: '' }); setDidactic(false); setPlaying(false);
    addLog(`Baixar e carregar: ${getModel(key).name}, variante ${getModel(key).dtype}. O navegador pode reutilizar arquivos do cache.`);
    send({ type: 'load', modelKey: key });
    return true;
  }
  function releaseModel() {
    if (loadingKeyRef.current || activeRef.current || loading || busy) return;
    loadedKeyRef.current = null; setLoadedKey(null); setLoadMs(null); setError(''); setErrorDetail(null); resetConversationView();
    send({ type: 'dispose' }); setPhase('idle');
    addLog('Modelo liberado da memória. O cache de arquivos é administrado pelo navegador.');
  }
  function startSpecialist() {
    if (specialistLock.current || loadingKeyRef.current || activeRef.current || recoveryPlanRef.current) return false;
    specialistLock.current = true;
    setSpecialistActive(true);
    // Terminating the generation Worker also covers a previous async dispose.
    // History and draft belong to React and survive the model hand-off.
    retireWorker();
    setFatalError(false); setRecoveryNeeded(false); setRecoveryStage('idle');
    setError(''); setErrorDetail(null); setLoadedLimits(null);
    setPhase('idle'); phaseRef.current = 'idle';
    setWorkerEpoch(++workerGenerationRef.current);
    return true;
  }
  function insertFromTool(content: string) {
    setInput(previous => previous.trim() ? previous + '\n\n' + content : content);
    setSelectedCase('');
    document.getElementById('prompt')?.focus();
  }
  function changeTask(value: TaskMode) {
    if (busy) return;
    setMode(value); setSelectedCase(''); setInput(''); setChat([]); setHistory([]);
    setSelectedRunId(null); setLive({ count: 0, ttft: null, tps: null, elapsed: 0 }); setTokens([]);
    send({ type: 'reset' });
  }
  function submit() {
    if (!canSubmit || loadingKeyRef.current || activeRef.current || loadedKeyRef.current !== selectedKeyRef.current) return;
    const requestId = crypto.randomUUID();
    activeRef.current = { id: requestId, input: text, mode, model: { ...modelRef.current }, messages, generation: { maxNewTokens, doSample: false, contextLimit, maxInputTokens, limits, enableThinking: selectedModel.enableThinking ?? false }, visualizationEnabled, caseId: benchmarkCases.find(item => item.mode === mode && item.input === text)?.id ?? null };
    attemptsRef.current += 1;
    setSelectedRunId(null);
    setBusy(true); setError(''); setErrorDetail(null); setTokens([]); setLive({ count: 0, ttft: null, tps: null, elapsed: 0 });
    setDidactic(false); setPlaying(false); setInput('');
    setChat(previous => [...(mode === 'chat' ? previous : []), { id: `${requestId}-user`, role: 'user', content: text }, { id: requestId, role: 'assistant', content: '', pending: true }]);
    addLog(`Envio local com ${number(inputTokens)} tokens de entrada e ${number(maxNewTokens)} de saída reservada para um contexto de ${number(contextLimit)}.`,
      { code: 'GENERATION_SUBMITTED', inputTokens: inputTokens ?? undefined, maxNewTokens, contextLimit });
    send({ type: 'generate', modelKey: selectedKeyRef.current, requestId, messages, contextLimit, maxNewTokens });
  }
  function clearChat() {
    if (busy || loading) return;
    setHistory([]); setChat([]); setTokens([]); setError(''); setErrorDetail(null); send({ type: 'reset' });
    setSelectedRunId(null); setLive({ count: 0, ttft: null, tps: null, elapsed: 0 });
    setPhase(loaded ? 'ready' : 'idle'); addLog('Conversa limpa. O próximo contexto começa vazio.');
  }
  function exportResults() {
    exportJson(`keycore-1bit-resultados-${new Date().toISOString().slice(0, 10)}.json`, {
      appVersion: APP_VERSION, exportedAt: new Date().toISOString(), selectedModel: metadataFor(selectedModel), activeModel: loaded ? model : null,
      environment: { userAgent: navigator.userAgent, adapter: capability?.adapter || 'Não informado pelo navegador', webgpu: capability?.supported ?? null, shaderF16: capability?.shaderF16 ?? null },
      modelLoads: modelLoadsRef.current, measurements: 'Eventos reais do runtime. Memória total da GPU não medida. Tempos incluem o contexto de cada execução. Cada resultado registra seu próprio modelo e configuração.',
      formulas: { decodeTps: '(N - 1) / ((ultimoTokenMs - primeiroTokenMs) / 1000), N >= 2' },
      attemptsInSession: attemptsRef.current, failedAttempts: failuresRef.current, retainedRunsLimit: 100,
      runs: runs.map(run => ({ ...run, evaluation: run.stopped ? { label: 'Interrompido', pass: null } : evaluateOutput(run.mode, run.output, run.input) })),
    });
  }
  function buildDiagnosticsSnapshot() {
    const at = new Date().toISOString();
    return {
      schemaVersion: 1, appVersion: APP_VERSION, exportedAt: at,
      runtime: { name: 'Transformers.js', version: model.runtimeVersion, backend: 'webgpu', workerEpoch: workerGenerationRef.current },
      selectedModel: { ...metadataFor(selectedModel), contextLimit, maxNewTokens, maxInputTokens, limits },
      loadedModel: loadedKeyRef.current ? modelRef.current : null,
      capability: capability ? { supported: capability.supported, shaderF16: capability.shaderF16, adapter: capability.adapter, reason: capability.reason, hints: capability.hints } : null,
      chromeBuiltInAi: chromeAi,
      webmcp: { supported: webMcpState.supported, registeredTools: webMcpState.registeredNames },
      environment: { userAgent: navigator.userAgent, secureContext: window.isSecureContext },
      state: { phase, loading, busy, recoveryNeeded, recoveryStage },
      recovery: { automaticAttemptsPerIncident: 1, automaticAttemptUsed: automaticRecoveryUsedRef.current, pendingModelKey: recoveryPlanRef.current?.modelKey ?? null },
      retainedEventsLimit: 250, retainedErrorsLimit: 50,
      errors: diagnosticErrorsRef.current, events: diagnosticEventsRef.current,
      privacy: 'Diagnóstico exportado localmente, sem textos de prompts ou respostas. Nenhum envio remoto foi realizado.',
    };
  }
  function exportDiagnostics() {
    const snapshot = buildDiagnosticsSnapshot();
    exportJson(`keycore-ia-diagnostico-${snapshot.exportedAt.replace(/[:.]/g, '-')}.json`, snapshot);
  }

  const webMcpHandlersRef = useRef<LabWebMcpHandlers>({
    getLabStatus: () => ({}),
    selectModel: (modelKey) => ({ ok: false, message: 'Inicializando…', selectedModel: modelKey }),
    prepareTaskPrompt: ({ mode: m = 'chat' }) => ({ ok: false, message: 'Inicializando…', mode: m, promptLength: 0 }),
    getSessionResults: () => ({ total: 0, runs: [] }),
    getDiagnosticsSnapshot: () => ({}),
  });
  webMcpHandlersRef.current = {
    getLabStatus: () => ({
      appVersion: APP_VERSION,
      phase,
      selectedModel: selectedKey,
      loadedModel: loadedKey,
      loading,
      busy,
      taskMode: mode,
      webgpu: capability ? { supported: capability.supported, shaderF16: capability.shaderF16, adapter: capability.adapter ?? null } : null,
      chromeBuiltInAi: chromeAi,
      webmcp: { supported: webMcpState.supported, registeredTools: webMcpState.registeredNames.length },
      sessionRuns: runs.length,
    }),
    selectModel: (modelKey) => {
      const ok = selectModel(modelKey);
      return {
        ok,
        selectedModel: selectedKeyRef.current,
        message: ok ? `Modelo ${getModel(modelKey).name} selecionado.` : 'Não foi possível trocar de modelo durante uma operação ativa.',
      };
    },
    prepareTaskPrompt: ({ mode: nextMode, caseId, prompt }) => {
      if (busy) return { ok: false, message: 'Aguarde a geração em andamento.', mode, promptLength: input.length };
      let targetMode = nextMode ?? mode;
      let targetText = prompt ?? '';
      if (caseId) {
        const found = benchmarkCases.find((item) => item.id === caseId);
        if (!found) return { ok: false, message: `Caso sintético não encontrado: ${caseId}.`, mode: targetMode, promptLength: input.length };
        targetMode = found.mode;
        targetText = found.input;
        setSelectedCase(found.id);
      } else {
        setSelectedCase('');
      }
      if (targetMode !== mode) changeTask(targetMode);
      if (targetText) setInput(targetText);
      return { ok: true, message: 'Rascunho preparado no laboratório para revisão.', mode: targetMode, promptLength: targetText.length };
    },
    getSessionResults: () => ({
      total: runs.length,
      runs: runs.map((run) => ({
        id: run.id,
        mode: run.mode,
        modelKey: run.model.key,
        dtype: run.model.dtype,
        stopped: run.stopped,
        metrics: run.metrics,
        evaluation: run.stopped ? { label: 'Interrompido', pass: null } : evaluateOutput(run.mode, run.output, run.input),
      })),
    }),
    getDiagnosticsSnapshot: () => buildDiagnosticsSnapshot(),
  };

  const webMcpTools = useMemo(() => buildLabWebMcpTools({
    getLabStatus: () => webMcpHandlersRef.current.getLabStatus(),
    selectModel: (modelKey) => webMcpHandlersRef.current.selectModel(modelKey),
    prepareTaskPrompt: (params) => webMcpHandlersRef.current.prepareTaskPrompt(params),
    getSessionResults: () => webMcpHandlersRef.current.getSessionResults(),
    getDiagnosticsSnapshot: () => webMcpHandlersRef.current.getDiagnosticsSnapshot(),
  }), []);

  useEffect(() => {
    let active = true;
    void probeChromeAi().then((capabilities) => {
      if (!active) return;
      setChromeAi(capabilities);
      const readyApis = Object.entries(capabilities).filter(([, status]) => status !== 'unavailable').map(([name]) => name);
      if (readyApis.length > 0) {
        addLog(`IA nativa do navegador detectada: ${readyApis.join(', ')}.`, { code: 'CHROME_AI_DETECTED' });
      }
    });
    return () => { active = false; };
  }, [addLog]);

  useEffect(() => {
    const registration = registerLabWebMcp(webMcpTools);
    setWebMcpState({ supported: registration.supported, registeredNames: registration.registeredNames });
    if (registration.supported) {
      addLog(`WebMCP ativo: ${registration.registeredNames.length} ferramentas registradas em navigator.modelContext.`, { code: 'WEBMCP_REGISTERED' });
    }
    return () => registration.dispose();
  }, [webMcpTools, addLog]);

  useEffect(() => {
    const plan = recoveryPlanRef.current;
    if (!plan || plan.stage !== 'checking' || capability === null) return;
    if (plan.modelKey !== selectedKeyRef.current) {
      recoveryPlanRef.current = null; setRecoveryStage('idle'); setRecoveryNeeded(false);
      addLog('Recuperação cancelada porque a seleção de modelo mudou.', { code: 'RECOVERY_SELECTION_CHANGED' });
      return;
    }
    const spec = getModel(plan.modelKey);
    if (!capability.supported || (spec.requiresShaderF16 && !capability.shaderF16)) {
      recoveryPlanRef.current = null; setRecoveryStage('manual');
      addLog('Validador: a GPU não atende à seleção atual. O recarregamento automático foi interrompido.', { level: 'warning', code: 'RECOVERY_GPU_UNAVAILABLE' });
      return;
    }
    plan.stage = 'loading'; setRecoveryStage('loading');
    addLog(`Validador: GPU compatível. Recarregando ${spec.name} e preservando a conversa.`, { code: 'RECOVERY_MODEL_LOADING' });
    if (!loadModel(plan.modelKey, { preserveConversation: true, recovery: true })) {
      recoveryPlanRef.current = null; setRecoveryStage('manual');
      addLog('O validador bloqueou o recarregamento. A tentativa manual permanece disponível.', { level: 'warning', code: 'RECOVERY_LOAD_BLOCKED' });
    }
  }, [capability, selectedKey, workerEpoch, addLog]);

  const experiments = {
    blocked: busy || loading || specialistActive || recoveryStage === 'checking' || recoveryStage === 'loading',
    generatorLoaded: loaded,
    onStart: startSpecialist,
    onEnd: () => { specialistLock.current = false; setSpecialistActive(false); },
  };
  return <>
    <a className="skip-link" href={area === 'texto' ? '#laboratorio' : '#' + area}>Ir para o laboratório</a>
    <header className="topbar">
      <a className="brand" href="#inicio" aria-label="KeyCore IA Lab, início">
        <img src={theme === 'dark' ? './brand/keycore-logo-dark.png' : './brand/keycore-logo.png'} alt="KeyCore" width={theme === 'dark' ? 384 : 256} height={theme === 'dark' ? 121 : 81} />
        <span className="brand-divider" aria-hidden="true" />
        <span className="brand-sub">IA Lab</span>
      </a>
      {area === 'texto' ? <nav aria-label="Navegação principal">
        <a href="#laboratorio">Modelos</a>
        <a href="#experimento">Laboratório</a>
        <a href="#resultados">Resultados</a>
      </nav> : <nav aria-label="Navegação principal"><a href="#texto">Voltar aos modelos de texto</a></nav>}
      <div className="header-links">
        <a className="institutional-link" href="https://keycore.com.br" target="_blank" rel="noreferrer">Conheça a KeyCore <Icon name="external" size={12} /></a>
        <div className="theme-switch" role="group" aria-label="Tema da interface">
          <button type="button" aria-label="Ativar tema claro" aria-pressed={theme === 'light'} title="Tema claro" onClick={() => setTheme('light')}><Icon name="sun" size={15} /><span>Claro</span></button>
          <button type="button" aria-label="Ativar tema escuro" aria-pressed={theme === 'dark'} title="Tema escuro" onClick={() => setTheme('dark')}><Icon name="moon" size={15} /><span>Escuro</span></button>
        </div>
        <a className="github-link" href="https://github.com/rogerin/keycore-1bit-lab" aria-label="GitHub do projeto" target="_blank" rel="noreferrer"><Icon name="github" size={18} /><span>GitHub</span></a>
      </div>
    </header>

    <main id="inicio">
      {area !== 'gpt-live' && area !== 'korino' && <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">UM EXPERIMENTO KEYCORE</p>
          <h1 id="hero-title"><span>IA local.</span> No seu navegador.</h1>
          <p>Compare modelos de texto, explore imagens e vídeos ou teste Medicina e GPT-Live-1.2.</p>
        </div>
        <div className="hero-note"><Icon name="bolt" size={19} /><span>Texto, imagem e vídeo rodam no aparelho.<br /><strong>GPT-Live usa a nuvem no modo OpenAI.</strong></span></div>
      </section>}

      <LabModes area={area} />
      <Suspense fallback={area === 'korino' ? <p role="status">Abrindo a conversa…</p> : null}>
        <KorinoLab {...experiments} area={area} medicalGpu={medicalGpu} />
      </Suspense>
      {area === 'gpt-live' && <Suspense fallback={<p role="status">Abrindo o laboratório de voz…</p>}><LiveLab /></Suspense>}
      {area === 'medicina' && <div id="medicina"><MedicineLab {...experiments} onGpuResident={setMedicalGpu} webgpu={capability?.supported} /></div>}
      {(area === 'imagem' || area === 'video') && <div id={area}><VisionLab key={area} video={area === 'video'} {...experiments}
        insert={content => {
          if (mode !== 'chat') changeTask('chat');
          insertFromTool(content);
          window.location.hash = 'experimento';
          requestAnimationFrame(() => document.getElementById('prompt')?.focus());
        }} /></div>}

      <div hidden={area !== 'texto'}>
      <section id="laboratorio" className="model-catalog" aria-labelledby="models-title">
        <div className="section-heading catalog-heading">
          <div><span className="section-index">01 / ESCOLHA</span><h2 id="models-title">Um modelo para começar.</h2></div>
          <span className="catalog-count">{MODELS.length} modelos <span aria-hidden="true">·</span> 1 ativo por vez</span>
        </div>
        <p className="catalog-intro">O botão baixa os arquivos e prepara o modelo. Ao trocar, você começa uma nova conversa e mantém os resultados da sessão para exportar.</p>
        <div className="catalog-grid" role="group" aria-label="Escolha e carregue um modelo">
          {MODELS.map(spec => {
            const isSelected = spec.key === selectedKey;
            const isLoaded = spec.key === loadedKey;
            const isLoading = loading && isSelected;
            const reason = unavailableReason(spec);
            return <article key={spec.key} className={`catalog-card${isSelected ? ' is-selected' : ''}${isLoaded ? ' is-loaded' : ''}`}>
              <label className="catalog-select">
                <input type="radio" name="local-model" value={spec.key} checked={isSelected} disabled={busy || loading} onChange={() => selectModel(spec.key)} />
                <strong>{spec.name}</strong>
                <span className={`catalog-format${spec.dtype === 'q1' ? ' is-binary' : ''}`}>{weightBits[spec.dtype]}</span>
              </label>
              <div className="catalog-stats"><span><strong>~{spec.downloadMB} MB</strong> de download</span><span>{spec.parameters} parâmetros</span></div>
              <p className="catalog-description">{spec.experimental && <strong className="experimental-label">Experimental · </strong>}{spec.description}</p>
              <p className="catalog-fit"><span>Para explorar</span>{spec.bestFor}</p>
              <div className="catalog-actions">
                <button className={`catalog-load${isLoaded ? ' is-loaded' : ''}`} aria-label={isLoaded ? `${spec.name} carregado` : `Baixar e carregar ${spec.name}`} disabled={busy || loading || isLoaded || Boolean(reason)} onClick={() => loadModel(spec.key)}><Icon name={isLoaded ? 'check' : 'download'} size={17} />{isLoaded ? 'Carregado nesta sessão' : isLoading ? 'Baixando e preparando…' : 'Baixar e carregar'}</button>
                <p className={`catalog-compatibility${reason && capability !== null ? ' is-unavailable' : ''}`}>{reason || (isLoaded ? 'Ativo na memória deste aparelho' : spec.requiresShaderF16 ? 'GPU compatível com FP16 detectada' : 'Execução local via WebGPU')}</p>
                <div className="catalog-links"><a href={spec.filesUrl} target="_blank" rel="noreferrer">Ver arquivos do modelo <Icon name="external" size={12} /></a><a href={spec.sourceUrl} target="_blank" rel="noreferrer" aria-label={`Ficha de ${spec.name}`}>Ficha <Icon name="external" size={12} /></a></div>
              </div>
              <details className="catalog-details"><summary>Arquivos e licença</summary><p>{spec.note}</p><p>Licença: {spec.license}. O download automático inclui tokenizador e configurações; baixar somente o grafo ONNX não é suficiente.</p></details>
            </article>;
          })}
        </div>
        <p className="catalog-footnote">O download começa no seu clique e pode reutilizar o cache do navegador. Os tamanhos são estimativas, sem o runtime, e não representam uso de RAM ou GPU.</p>
      </section>

      <LocalTools blocked={busy || loading || recoveryStage === 'checking' || recoveryStage === 'loading'}
        generatorLoaded={loaded} webGpuF16={Boolean(capability?.supported && capability?.shaderF16)} chromeAi={chromeAi} onStart={startSpecialist} onEnd={() => { specialistLock.current = false; setSpecialistActive(false); }}
        insert={insertFromTool} />
      <WebMcpPanel supported={webMcpState.supported} registeredNames={webMcpState.registeredNames} tools={webMcpTools} />
      <section className="model-toolbar" aria-label="Estado do modelo">
        <div className="engine-status">
          <span className={`status-orb ${loaded ? 'ready' : loading ? 'loading' : ''}`} aria-hidden="true"><Icon name="bolt" size={20} /></span>
          <div><strong>{phaseLabels[phase]}</strong><span>{capability === null ? 'Verificando compatibilidade…' : unavailableReason(selectedModel) || 'WebGPU disponível. O desempenho depende do aparelho.'}</span></div>
        </div>
        <div className="model-actions"><span className="engine-model-chip">{selectedModel.name}<small>{selectedModel.quantizationLabel}</small></span>{loaded && <button className="button-quiet" disabled={busy || loading} onClick={releaseModel}>Liberar modelo</button>}</div>
        {loading && <div className="download-progress"><div className="progress-copy"><span>{phase === 'initializing' ? 'Inicializando o modelo e preparando a GPU' : 'Carregando arquivos do modelo'}</span><span>{progress.total ? `${number(progress.loaded / 1e6)} / ${number(progress.total / 1e6)} MB` : 'Preparando download'}</span></div><progress value={percent} max="100" aria-label="Progresso de carregamento" /></div>}
      </section>
      {(error || fatalError || recoveryNeeded || capability?.supported === false) && <div className="notice" role="status">
        <strong>{recoveryStage === 'checking' || recoveryStage === 'loading' ? 'Recuperando o modelo' : error || fatalError || recoveryNeeded ? 'O experimento precisa de atenção' : 'Este navegador não disponibilizou uma GPU compatível'}</strong>
        <p>{error || (fatalError ? 'O motor de IA foi interrompido. Recarregue a aplicação para reiniciá-lo.' : recoveryNeeded ? 'Sua seleção, conversa e resultados foram preservados. A geração não será repetida automaticamente.' : capability?.reason) || 'Use um navegador com WebGPU em HTTPS. A busca em documentos e a transcrição usam a CPU e continuam disponíveis.'}</p>
        {recoveryNeeded && !fatalError && <div className="recovery-actions">
          <p>{recoveryStage === 'checking' ? 'Verificando a GPU no novo motor antes de recarregar o mesmo modelo…' : recoveryStage === 'loading' ? `Recarregando ${selectedModel.name}. Seu texto continuará disponível para um novo envio.` : 'A recuperação automática parou. Ajuste o navegador ou tente recarregar o modelo manualmente.'}</p>
          <button className="button-outline" disabled={specialistActive || loading || busy || recoveryStage === 'checking' || recoveryStage === 'loading'} onClick={recoverManually}><Icon name="reset" size={15} />Recarregar modelo</button>
        </div>}
        {errorDetail && <details className="error-details"><summary>Detalhes técnicos {errorDetail.code && <code>{errorDetail.code}</code>}</summary><pre>{errorDetail.detail || 'O código e os eventos desta falha estão disponíveis no diagnóstico.'}</pre></details>}
        <div className="notice-actions">
          {fatalError && <button className="button-outline" onClick={() => window.location.reload()}>Recarregar aplicação <Icon name="reset" size={15} /></button>}
          <button className="button-outline" onClick={exportDiagnostics}><Icon name="download" size={15} />Exportar diagnóstico</button>
        </div>
      </div>}


      <div id="experimento" className="lab-grid">
        <section className="panel chat-panel" aria-labelledby="chat-title">
          <div className="panel-heading"><div><span className="section-index">02 / EXPERIMENTE</span><h2 id="chat-title">O que vamos testar?</h2></div><button className="icon-button" title="Limpar conversa" aria-label="Limpar conversa" disabled={busy || loading || !chat.length} onClick={clearChat}><Icon name="reset" /></button></div>
          <div className="task-tabs" role="group" aria-label="Tipo de tarefa">{tasks.map(item => <button key={item.id} className={mode === item.id ? 'active' : ''} aria-pressed={mode === item.id} disabled={busy} onClick={() => changeTask(item.id)}>{item.title}</button>)}</div>
          <p className="task-description">{task.description}</p>
          <label className="case-picker"><span>Teste guiado</span><select value={selectedCase} disabled={busy} onChange={event => { const id = event.target.value; setSelectedCase(id); const test = benchmarkCases.find(item => item.id === id); if (test) setInput(test.input); }}><option value="">Escolher um exemplo em português</option>{filteredCases.map((item, index) => <option value={item.id} key={item.id}>{index + 1}. {item.input.slice(0, 65)}{item.input.length > 65 ? '…' : ''}</option>)}</select></label>
          <div className="chat-feed" aria-label="Conversa" aria-busy={busy}>
            {chat.length === 0 && <div className="chat-empty"><div className="empty-glyph"><Icon name="layers" size={25} /></div><h3>Sua próxima ideia<br />começa com uma pergunta.</h3><p>Carregue um modelo para gerar respostas.<br />Você já pode explorar o passo a passo ao lado.</p><button className="example-button" onClick={() => setInput(task.example)}>Usar um exemplo <Icon name="arrow" size={16} /></button></div>}
            {chat.map(item => <div key={item.id} className={`message message-${item.role}`}><span className="message-author">{item.role === 'user' ? 'Você' : `${selectedModel.name} · local`}</span>{item.failed && <span className="message-failed">Geração não concluída</span>}<div className="message-content">{item.content || (item.pending ? <span className="thinking"><i /><i /><i /> Processando no seu aparelho</span> : 'Nenhum texto gerado.')}{item.pending && item.content && <span className="cursor" />}</div></div>)}
            <div ref={chatEnd} />
          </div>
          <form className="composer" onSubmit={event => { event.preventDefault(); submit(); }}>
            <label htmlFor="prompt" className="sr-only">Mensagem para o modelo</label>
            <textarea id="prompt" value={input} aria-describedby="token-balance" disabled={busy} placeholder={loaded ? 'Escreva sua mensagem…' : 'Prepare sua mensagem. Depois, carregue um modelo para começar.'} onChange={event => { setInput(event.target.value); setSelectedCase(''); }} onKeyDown={event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); submit(); } }} />
            <fieldset className="token-controls" disabled={busy || !contextLimit}>
              <legend>Limites de geração em tokens</legend>
              <div className="token-sliders">
                <div>
                  <div className="slider-heading"><label htmlFor="context-limit">Contexto total</label><strong>{number(contextLimit)}</strong></div>
                  <input id="context-limit" type="range" min={Math.min(MIN_CONTEXT_TOKENS, limits.maxContextTokens)} max={limits.maxContextTokens} step={CONTEXT_SLIDER_STEP} value={contextLimit} onChange={event => setRequestedContext(event.currentTarget.valueAsNumber)} aria-valuetext={`${number(contextLimit)} tokens de contexto`} aria-describedby="token-ceiling token-balance" />
                </div>
                <div>
                  <div className="slider-heading"><label htmlFor="output-limit">Reserva de saída</label><strong>{number(maxNewTokens)}</strong></div>
                  <input id="output-limit" type="range" min={Math.min(1, outputCeiling)} max={outputCeiling} value={maxNewTokens} onChange={event => setRequestedOutput(event.currentTarget.valueAsNumber)} aria-valuetext={`${number(maxNewTokens)} tokens de saída`} aria-describedby="token-balance" />
                </div>
              </div>
              <p id="token-balance" className={`token-balance${exceedsPrefill || (remaining !== null && remaining < 0) || preview?.type === 'count-error' ? ' over-limit' : ''}`} role="status">
                {busy ? 'Geração em andamento com os limites selecionados.'
                  : !limits.maxContextTokens ? `${limits.reason} Tente outro modelo ou um aparelho com mais memória.`
                  : !loaded ? 'Carregue o modelo para contar os tokens da sua entrada.'
                  : !text ? 'Escreva para contar a mensagem, as instruções, o histórico e o template do modelo.'
                  : preview?.type === 'count-error' ? preview.message
                  : inputTokens === null ? 'Contando os tokens da entrada completa…'
                  : <><strong>{number(inputTokens)} de entrada + {number(maxNewTokens)} de saída = {number(inputTokens + maxNewTokens)} tokens.</strong>{' '}
                    {exceedsPrefill ? `A entrada excede o teto de ${number(limits.maxInputTokens)} tokens. Encurte a conversa ou troque de modelo.`
                      : remaining !== null && remaining < 0 ? explainContextOverflow(inputTokens, maxNewTokens, contextLimit, limits.maxContextTokens)
                      : `Restam ${number(remaining)} tokens no contexto.`}</>}
              </p>
              {selectedModel.maxInputTokens && contextLimit > 0 && <p className="token-policy">{selectedModel.name} processa toda a entrada de uma vez e pode esgotar a memória da GPU. A proteção limita a entrada completa a {number(limits.maxInputTokens)} tokens, mesmo ao aumentar o contexto.</p>}
              {contextLimit > DEFAULT_CONTEXT_TOKENS && <p className="token-warning">Contexto experimental. A memória disponível pode variar e a geração pode falhar.</p>}
              <details className="token-policy">
                <summary id="token-ceiling">Teto {loaded ? 'desta sessão' : 'estimado'} de {number(limits.maxContextTokens)} tokens</summary>
                <p>{limits.reason} A configuração de {selectedModel.name} admite até {number(limits.modelContextTokens)} tokens.</p>
                <p>A entrada inclui as instruções, o histórico da conversa, a mensagem e o template do modelo. A reserva limita quantos tokens podem ser gerados.</p>
              </details>
            </fieldset>
            <div className="composer-bottom"><span>{busy ? 'Geração local em andamento' : 'Ctrl / ⌘ + Enter para enviar'}</span>{busy ? <button type="button" className="send-button stop" onClick={() => send({ type: 'stop' })}><Icon name="stop" size={16} />Interromper</button> : <button type="submit" className="send-button" disabled={!canSubmit} aria-label="Gerar resposta">Gerar <Icon name="arrow" size={16} /></button>}</div>
          </form>
          <p className="session-note">A conversa fica apenas nesta sessão. Os downloads iniciais usam a rede.</p>
        </section>

        <section id="pipeline" className="panel pipeline-panel" aria-labelledby="pipeline-title">
          <div className="panel-heading"><div><span className="section-index">03 / ACOMPANHE</span><h2 id="pipeline-title">Do texto à resposta.</h2></div><span className="three-badge">Visualização 3D</span></div>
          <div className="pipeline-controls"><div className="segmented" role="group" aria-label="Modo da visualização"><button className={didactic ? 'selected' : ''} aria-pressed={didactic} onClick={() => { setDidactic(true); setPlaying(false); }}>Passo a passo</button><button className={!didactic ? 'selected' : ''} aria-pressed={!didactic} onClick={() => { setDidactic(false); setPlaying(false); }}>Ao vivo {busy && <i />}</button></div><span className={`mode-caption ${didactic ? '' : 'live'}`}>{didactic ? 'Modo didático' : 'Eventos reais'}</span></div>
          <div className="visual-toggle"><label><input type="checkbox" checked={visualizationEnabled} disabled={busy} onChange={event => setVisualizationEnabled(event.target.checked)} /> Cena 3D ativa</label><span>Desative para medir com menos renderização</span></div>
          {visualizationEnabled && area === 'texto' ? <PipelineScene tps={live.tps} onSelect={index => { setDidactic(true); setPlaying(false); setStep(index); }} phase={phase} tokenCount={live.count} progress={percent} didactic={didactic} step={step} weightsLabel={weightsLabel} theme={theme} reducedMotion={reducedMotion.current || (didactic && !playing)} /> : <div className="visual-disabled"><Icon name="layers" size={32} /><strong>Renderização 3D desativada</strong><span>As etapas e métricas continuam funcionando.</span></div>}
          <div className="step-track" aria-label="Etapas do pipeline">{stages.map((stage, index) => <button key={stage.label} className={visibleStep === index ? 'current' : ''} aria-label={`Etapa ${index + 1}: ${stage.title}`} aria-current={visibleStep === index ? 'step' : undefined} onClick={() => { setDidactic(true); setPlaying(false); setStep(index); }}><span>{String(index + 1).padStart(2, '0')}</span></button>)}</div>
          <div className="stage-explanation" aria-live="polite" aria-atomic="true"><div><span className="stage-number">{visibleStep < 0 ? '·' : String(visibleStep + 1).padStart(2, '0')}</span><h3>{!didactic && loading ? 'Preparando o modelo' : visibleStep < 0 ? 'Aguardando uma execução' : stages[visibleStep].title}</h3></div><p>{!didactic && loading ? `Os arquivos de ${selectedModel.name} são baixados ou recuperados do cache. Depois, o runtime prepara a GPU. Ainda não há geração de resposta.` : visibleStep < 0 ? 'Carregue um modelo e envie uma mensagem para acompanhar os eventos reais. Você também pode explorar a explicação passo a passo.' : stages[visibleStep].description}</p></div>
          {didactic && <div className="step-buttons"><button className="button-quiet" onClick={() => setPlaying(value => !value)}><Icon name={playing ? 'pause' : 'play'} size={16} />{playing ? 'Pausar' : 'Reproduzir'}</button><button className="button-quiet next-step" onClick={() => { setPlaying(false); setStep(value => (value + 1) % stages.length); }}>Próxima etapa <Icon name="next" size={16} /></button></div>}
          <p className="pipeline-note">{didactic ? 'Ilustração didática. Este modo não executa o modelo nem produz métricas.' : 'O destaque acompanha eventos reais. A estrutura 3D é ilustrativa.'}</p>
          <details className="token-details">
            <summary>Tokens e detalhes do fluxo <span>{didactic ? 'Ilustração' : `${live.count} tokens`}</span></summary>
            <div className="token-strip"><div><span>{didactic ? 'Fragmentos ilustrativos' : 'Últimos IDs de tokens gerados'}</span><small>{didactic ? 'Não são uma tokenização real' : `${live.count} tokens na execução`}</small></div><div className="token-items">{didactic ? exampleFragments.slice(0, step >= 4 ? 7 : step >= 1 ? 4 : 1).map((fragment, index) => <span key={index} className={step >= 4 ? 'token-active' : ''}>{fragment}</span>) : tokens.length ? tokens.map((token, index) => <span key={`${index}-${token}`} className={index === tokens.length - 1 ? 'token-active' : ''}>{token}</span>) : <span className="token-placeholder">Os tokens aparecerão durante a geração real.</span>}</div></div>
            <p className="visual-disclosure">As conexões e partículas ilustram o fluxo. O modo ao vivo acompanha eventos de alto nível; não exibe ativações de neurônios nem valores de atenção.</p>
          </details>
        </section>
      </div>

      <section id="resultados" className="results-section" aria-labelledby="results-title">
        <div className="section-heading results-heading"><div><span className="section-index">04 / COMPARE</span><h2 id="results-title">Resultados da sessão.</h2></div><button className="button-outline" onClick={exportResults} disabled={!runs.length && !failuresRef.current.length}><Icon name="download" size={17} />Exportar JSON {runs.length > 0 && <span className="count-badge">{runs.length}</span>}</button></div>
        <p className="result-context">{busy ? `Métricas da execução em andamento com ${selectedModel.name}.` : last ? `${getModel(last.model.key).name} · ${tasks.find(item => item.id === last.mode)?.title.toLowerCase()}, concluído às ${new Date(last.metrics.completedAt).toLocaleTimeString('pt-BR')}. ${last.visualizationEnabled ? 'Cena 3D ativa.' : 'Cena 3D desativada.'}` : `Nenhuma execução selecionada. O modo didático não gera métricas.${runs.length ? ` ${runs.length} resultado(s) desta sessão preservado(s) na exportação.` : ''}`}</p>
        <div className="metric-grid">
          <div className="metric-card"><span>Primeiro token</span><strong>{live.ttft == null ? 'N/D' : number(live.ttft / 1000, 2)}<small>{live.ttft == null ? '' : 's'}</small></strong><p>Envio da geração até o primeiro token</p></div>
          <div className="metric-card"><span>Velocidade de geração</span><strong>{number(live.tps)}<small>{live.tps == null ? '' : 'tok/s'}</small></strong><p>Intervalo entre o primeiro e o último token</p></div>
          <div className="metric-card"><span>Tokens gerados</span><strong>{live.count || (last ? '0' : 'N/D')}<small>{live.count ? 'tokens' : ''}</small></strong><p>Contagem de IDs emitidos pelo modelo</p></div>
          <div className="metric-card"><span>Tempo total</span><strong>{live.elapsed ? number(live.elapsed / 1000, 2) : 'N/D'}<small>{live.elapsed ? 's' : ''}</small></strong><p>Da geração até a conclusão ou interrupção</p></div>
        </div>
        <SessionComparison runs={runs} />
        <div className="details-grid">
          <section className="panel evaluation-panel">
            <div className="minor-heading"><h3>Qualidade da resposta</h3><span className={evaluation?.pass === true ? 'quality-pass' : evaluation?.pass === false ? 'quality-fail' : 'quality-pending'}>{last?.stopped ? 'Interrompido' : evaluation?.pass === true ? 'Passou no teste' : evaluation?.pass === false ? 'Revisar saída original' : 'A avaliar'}</span></div>
            {evaluation ? <>
              <p>{evaluation.normalized && <strong>Saída original · </strong>}{evaluation.label}</p>
              <ul>{evaluation.details.map((detail, index) => <li key={index}>{detail}</li>)}</ul>
              {evaluation.normalized?.transformation === 'remove_outer_code_fence' && <div className="normalized-result">
                <h4>Após remover os marcadores Markdown</h4>
                <p>{evaluation.normalized.label}</p>
                <ul>{evaluation.normalized.details.map((detail, index) => <li key={index}>{detail}</li>)}</ul>
                {evaluation.normalized.value && <pre aria-label="JSON após remover marcadores Markdown">{JSON.stringify(evaluation.normalized.value, null, 2)}</pre>}
              </div>}
            </> : <p>Execute um teste guiado para verificar classificação ou extração. Resumos e conversa têm critérios de revisão humana. Nenhum resultado foi presumido.</p>}
            <div className="evaluation-footer">{benchmarkCases.length} casos sintéticos em português. Respostas livres exigem revisão.</div>
          </section>
          <section className="panel events-panel"><div className="minor-heading"><h3>Validador e eventos</h3><button className="diagnostic-export" onClick={exportDiagnostics}><Icon name="download" size={14} />Exportar diagnóstico</button></div><ol>{logs.length ? logs.slice(0, 5).map(log => <li key={log.id} className={`event-${log.level}`}><time>{log.time}</time><span>{log.text}</span></li>) : <li><span>Aguardando o primeiro evento.</span></li>}</ol></section>
        </div>
        <button className="advanced-toggle" aria-expanded={showDetails} onClick={() => setShowDetails(value => !value)}>{showDetails ? 'Ocultar' : 'Ver'} detalhes técnicos e limites <span aria-hidden="true">{showDetails ? '−' : '+'}</span></button>
        {showDetails && <section className="advanced-panel">
          <div><h3>Modelo selecionado e execução</h3><dl>
            <dt>Modelo</dt><dd>{model.id}</dd>
            <dt>Revisão</dt><dd>{model.revision.slice(0, 12)}</dd>
            <dt>Motor</dt><dd>Transformers.js {model.runtimeVersion} · WebGPU · {model.dtype}</dd>
            <dt>Estado</dt><dd>{loaded ? 'Carregado na memória' : loading ? 'Carregando arquivos e inicializando' : 'Selecionado, ainda não carregado'}</dd>
            <dt>Carregamento total</dt><dd>{loadMs === null ? 'Ainda não medido' : `${number(loadMs / 1000)} s (inclui inicialização)`}</dd>
            <dt>Contexto selecionado</dt><dd>{number(contextLimit)} tokens, com {number(maxNewTokens)} reservados para a saída</dd>
            <dt>Teto de entrada</dt><dd>{number(maxInputTokens)} tokens com os ajustes atuais</dd>
            <dt>Reserva estimada</dt><dd>{number(limits.loadReserveBytes / 2 ** 20)} MiB na carga inicial e {number(limits.sessionReserveBytes / 2 ** 20)} MiB para pesos e motor em uso</dd>
            <dt>Orçamento de memória</dt><dd>{number(limits.kvBudgetBytes / 2 ** 20)} MiB estimados para cache KV e atenção</dd>
            <dt>RAM / VRAM livre</dt><dd>Medição indisponível nesta PoC</dd>
          </dl></div>
          <div><h3>Geração e interpretação</h3>
            {last && <p>Na execução exibida, o Worker contou {number(last.metrics.inputTokens)} tokens de entrada e gerou {number(last.metrics.outputTokens)}. O contexto era de {number(last.generation.contextLimit)} tokens e a reserva de saída era de {number(last.generation.maxNewTokens)}.</p>}
            <p>A velocidade usa (N − 1) dividido pelo intervalo entre o primeiro e o último token. O modo thinking fica desativado nos modelos que oferecem essa opção.</p>
            <p>Um modelo fica ativo por vez. O cache do navegador pode guardar arquivos de vários modelos, mas carregar e liberar a memória são operações separadas. Reabrir toda a aplicação offline ainda não é uma capacidade validada.</p>
          </div>
        </section>}
      </section>
      </div>
    </main>

    <footer>
      <a className="footer-brand" href="https://keycore.com.br" target="_blank" rel="noreferrer">Uma iniciativa <strong>KeyCore.</strong></a>
      <p>Execução local por padrão. Código público.</p>
      <a href="https://github.com/rogerin/keycore-1bit-lab" target="_blank" rel="noreferrer">Explorar o projeto <Icon name="arrow" size={16} /></a>
    </footer>
  </>;
}
