import { useCallback, useEffect, useRef, useState } from 'react';
import PipelineScene from './components/PipelineScene';
import { tasks, benchmarkCases, evaluateOutput } from './lib/tasks';
import { DEFAULT_MODEL_KEY, getModel, MODELS, type ModelKey, type ModelSpec } from './lib/models';
import type { ChatMessage, Phase, RunResult, TaskMode, WorkerCommand, WorkerEvent } from './types';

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
const initialModel = metadataFor(getModel(DEFAULT_MODEL_KEY));
const exampleFragments = ['Explique', ' como', ' funciona', ' uma', ' IA', ' local', '.'];
type ChatItem = { id: string; role: 'user' | 'assistant'; content: string; pending?: boolean };
type LogItem = { id: number; time: string; text: string };
type ActiveRun = Pick<RunResult, 'id' | 'input' | 'mode' | 'model' | 'messages' | 'generation' | 'visualizationEnabled' | 'caseId'>;

function Icon({ name, size = 18 }: { name: 'arrow' | 'play' | 'pause' | 'next' | 'download' | 'reset' | 'github' | 'bolt' | 'stop' | 'check' | 'layers'; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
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
  const [phase, setPhase] = useState<Phase>('idle');
  const [capability, setCapability] = useState<Extract<WorkerEvent, { type: 'capability' }> | null>(null);
  const [selectedKey, setSelectedKey] = useState<ModelKey>(DEFAULT_MODEL_KEY);
  const [loadedKey, setLoadedKey] = useState<ModelKey | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ loaded: 0, total: 0, file: '' });
  const [loadMs, setLoadMs] = useState<number | null>(null);
  const [error, setError] = useState('');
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
  const [maxTokens, setMaxTokens] = useState(256);
  const [selectedCase, setSelectedCase] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const activeRef = useRef<ActiveRun | null>(null);
  const failuresRef = useRef<Array<ActiveRun & { message: string; at: string }>>([]);
  const attemptsRef = useRef(0);
  const modelRef = useRef(initialModel);
  const selectedKeyRef = useRef<ModelKey>(DEFAULT_MODEL_KEY);
  const loadedKeyRef = useRef<ModelKey | null>(null);
  const loadingKeyRef = useRef<ModelKey | null>(null);
  const modelLoadsRef = useRef<Array<{ model: RunResult['model']; loadMs: number; loadedAt: string }>>([]);
  const historyRef = useRef<ChatMessage[]>([]);
  const chatEnd = useRef<HTMLDivElement>(null);
  const logId = useRef(0);
  const reducedMotion = useRef(typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const addLog = useCallback((text: string) => {
    const item = { id: ++logId.current, time: new Date().toLocaleTimeString('pt-BR'), text };
    setLogs(previous => [item, ...previous].slice(0, 30));
  }, []);
  const send = useCallback((command: WorkerCommand) => workerRef.current?.postMessage(command), []);

  useEffect(() => {
    const worker = new Worker(new URL('./worker/inference.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = ({ data: event }: MessageEvent<WorkerEvent>) => {
      if ('requestId' in event && event.requestId && event.requestId !== activeRef.current?.id) return;
      switch (event.type) {
        case 'capability':
          setCapability(event);
          addLog(event.supported ? 'Adaptador WebGPU disponível. O modelo ainda precisa ser carregado.' : event.reason || 'WebGPU indisponível neste navegador.');
          break;
        case 'phase':
          setPhase(event.phase);
          addLog(event.detail || phaseLabels[event.phase]);
          break;
        case 'progress':
          setProgress({ loaded: event.loaded, total: event.total, file: event.file || '' });
          break;
        case 'ready': {
          if (event.modelKey !== selectedKeyRef.current || event.modelKey !== loadingKeyRef.current) break;
          const info: RunResult['model'] = { key: event.modelKey, id: event.modelId, revision: event.revision, runtimeVersion: event.runtimeVersion, dtype: event.dtype };
          modelRef.current = info; loadedKeyRef.current = event.modelKey; loadingKeyRef.current = null;
          setModel(info); setLoadedKey(event.modelKey); setLoading(false); setPhase('ready'); setLoadMs(event.loadMs);
          modelLoadsRef.current.push({ model: info, loadMs: event.loadMs, loadedAt: new Date().toISOString() });
          addLog(`${getModel(event.modelKey).name} carregado. A próxima mensagem será processada neste aparelho.`);
          break;
        }
        case 'token':
          setTokens(previous => [...previous.slice(-15), event.tokenId]);
          setLive({ count: event.generatedTokens, ttft: event.ttftMs, tps: event.decodeTps, elapsed: event.elapsedMs });
          break;
        case 'text':
          setChat(previous => previous.map(item => item.id === event.requestId ? { ...item, content: item.content + event.textDelta } : item));
          break;
        case 'complete': {
          const active = activeRef.current;
          if (!active) break;
          setChat(previous => previous.map(item => item.id === event.requestId ? { ...item, content: event.text, pending: false } : item));
          setLive({ count: event.metrics.outputTokens, ttft: event.metrics.ttftMs, tps: event.metrics.decodeTps, elapsed: event.metrics.totalMs });
          setRuns(previous => [{ ...active, output: event.text, metrics: event.metrics, stopped: event.stopped }, ...previous].slice(0, 100));
          setSelectedRunId(event.requestId);
          if (active.mode === 'chat' && event.text) historyRef.current.push({ role: 'user', content: active.input }, { role: 'assistant', content: event.text });
          setBusy(false); setPhase(event.stopped ? 'stopped' : 'complete');
          addLog(`${event.stopped ? 'Interrompido' : 'Concluído'}: ${event.metrics.outputTokens} tokens gerados em ${number(event.metrics.totalMs / 1000)} s.`);
          activeRef.current = null;
          break;
        }
        case 'error':
          loadingKeyRef.current = null;
          setError(event.message); setLoading(false); setBusy(false); setPhase('error');
          setSelectedRunId(null); setLive({ count: 0, ttft: null, tps: null, elapsed: 0 });
          if (activeRef.current) failuresRef.current.push({ ...activeRef.current, message: event.message, at: new Date().toISOString() });
          setChat(previous => previous.map(item => item.pending ? { ...item, pending: false, content: item.content || 'A geração não foi concluída. Veja o aviso acima.' } : item));
          addLog(event.message); activeRef.current = null;
          break;
      }
    };
    worker.onerror = () => {
      setError('Não foi possível iniciar o motor de IA. Recarregue a página e confira a conexão com os arquivos do aplicativo.');
      loadingKeyRef.current = null; loadedKeyRef.current = null;
      setLoading(false); setBusy(false); setLoadedKey(null); setFatalError(true); setPhase('error'); setSelectedRunId(null);
      setLive({ count: 0, ttft: null, tps: null, elapsed: 0 });
      setChat(previous => previous.map(item => item.pending ? { ...item, pending: false, content: item.content || 'O motor foi interrompido. Recarregue a página para tentar novamente.' } : item));
      if (activeRef.current) failuresRef.current.push({ ...activeRef.current, message: 'Falha fatal do Worker', at: new Date().toISOString() });
      activeRef.current = null; worker.terminate(); workerRef.current = null;
    };
    worker.postMessage({ type: 'check' } satisfies WorkerCommand);
    return () => { worker.terminate(); workerRef.current = null; };
  }, [addLog]);

  useEffect(() => {
    if (!playing || !didactic) return;
    const id = setInterval(() => setStep(value => (value + 1) % baseStages.length), 2300);
    return () => clearInterval(id);
  }, [playing, didactic]);
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: 'auto', block: 'nearest' }); }, [chat]);

  const task = tasks.find(item => item.id === mode)!;
  const selectedModel = getModel(selectedKey);
  const loaded = loadedKey === selectedKey;
  const weightsLabel = selectedModel.dtype === 'q1' ? 'Pesos de 1 bit' : 'Pesos de 4 bits';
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
    if (fatalError) return 'Recarregue a aplicação para reiniciar o motor.';
    if (capability === null) return 'Verificando compatibilidade com a GPU…';
    if (!capability.supported) return 'Execução indisponível: este navegador não disponibilizou WebGPU.';
    if (spec.requiresShaderF16 && !capability.shaderF16) return 'Este modelo requer shader-f16, indisponível nesta GPU.';
    return '';
  }
  function resetConversationView() {
    historyRef.current = []; setChat([]); setTokens([]); setSelectedRunId(null);
    setLive({ count: 0, ttft: null, tps: null, elapsed: 0 });
  }
  function selectModel(key: ModelKey, disposePrevious = true) {
    if (loadingKeyRef.current || activeRef.current || loading || busy) return false;
    if (key === selectedKeyRef.current) return true;
    const previousLoaded = loadedKeyRef.current;
    selectedKeyRef.current = key; loadedKeyRef.current = null;
    setSelectedKey(key); setLoadedKey(null); setLoadMs(null); setError('');
    setProgress({ loaded: 0, total: 0, file: '' }); resetConversationView();
    const info = metadataFor(getModel(key)); modelRef.current = info; setModel(info);
    if (disposePrevious && previousLoaded) send({ type: 'dispose' });
    setPhase('idle');
    addLog(`${getModel(key).name} selecionado. A conversa foi reiniciada; os resultados anteriores continuam no JSON.`);
    return true;
  }
  function loadModel(key: ModelKey = selectedKeyRef.current) {
    if (loadingKeyRef.current || activeRef.current || loading || busy || loadedKeyRef.current === key || unavailableReason(getModel(key))) return;
    if (!selectModel(key, false)) return;
    loadingKeyRef.current = key; loadedKeyRef.current = null;
    setLoadedKey(null); setLoading(true); setLoadMs(null); setError(''); setPhase('download');
    setProgress({ loaded: 0, total: 0, file: '' }); setDidactic(false); setPlaying(false);
    addLog(`Baixar e carregar: ${getModel(key).name}, variante ${getModel(key).dtype}. O navegador pode reutilizar arquivos do cache.`);
    send({ type: 'load', modelKey: key });
  }
  function releaseModel() {
    if (loadingKeyRef.current || activeRef.current || loading || busy) return;
    loadedKeyRef.current = null; setLoadedKey(null); setLoadMs(null); setError(''); resetConversationView();
    send({ type: 'dispose' }); setPhase('idle');
    addLog('Modelo liberado da memória. O cache de arquivos é administrado pelo navegador.');
  }
  function changeTask(value: TaskMode) {
    if (busy) return;
    setMode(value); setSelectedCase(''); setInput(''); setChat([]); historyRef.current = [];
    setSelectedRunId(null); setLive({ count: 0, ttft: null, tps: null, elapsed: 0 }); setTokens([]);
    send({ type: 'reset' });
  }
  function submit() {
    const text = input.trim();
    if (!text || !loaded || busy || loadingKeyRef.current || activeRef.current || loadedKeyRef.current !== selectedKeyRef.current || text.length > 12000) return;
    const requestId = crypto.randomUUID();
    const messages: ChatMessage[] = [{ role: 'system', content: task.systemPrompt }, ...(mode === 'chat' ? historyRef.current : []), { role: 'user', content: text }];
    activeRef.current = { id: requestId, input: text, mode, model: { ...modelRef.current }, messages, generation: { maxNewTokens: maxTokens, doSample: false, contextLimit: 2048, enableThinking: selectedModel.enableThinking ?? false }, visualizationEnabled, caseId: benchmarkCases.find(item => item.mode === mode && item.input === text)?.id ?? null };
    attemptsRef.current += 1;
    setSelectedRunId(null);
    setBusy(true); setError(''); setTokens([]); setLive({ count: 0, ttft: null, tps: null, elapsed: 0 });
    setDidactic(false); setPlaying(false); setInput('');
    setChat(previous => [...(mode === 'chat' ? previous : []), { id: `${requestId}-user`, role: 'user', content: text }, { id: requestId, role: 'assistant', content: '', pending: true }]);
    addLog('Mensagem enviada ao Worker local.');
    send({ type: 'generate', modelKey: selectedKeyRef.current, requestId, messages, maxNewTokens: maxTokens });
  }
  function clearChat() {
    if (busy || loading) return;
    historyRef.current = []; setChat([]); setTokens([]); setError(''); send({ type: 'reset' });
    setSelectedRunId(null); setLive({ count: 0, ttft: null, tps: null, elapsed: 0 });
    setPhase(loaded ? 'ready' : 'idle'); addLog('Conversa limpa. O próximo contexto começa vazio.');
  }
  function exportResults() {
    exportJson(`keycore-1bit-resultados-${new Date().toISOString().slice(0, 10)}.json`, {
      appVersion: '0.2.0', exportedAt: new Date().toISOString(), selectedModel: metadataFor(selectedModel), activeModel: loaded ? model : null,
      environment: { userAgent: navigator.userAgent, adapter: capability?.adapter || 'Não informado pelo navegador', webgpu: capability?.supported ?? null, shaderF16: capability?.shaderF16 ?? null },
      modelLoads: modelLoadsRef.current, measurements: 'Eventos reais do runtime. Memória total da GPU não medida. Tempos incluem o contexto de cada execução. Cada resultado registra seu próprio modelo e configuração.',
      formulas: { decodeTps: '(N - 1) / ((ultimoTokenMs - primeiroTokenMs) / 1000), N >= 2' },
      attemptsInSession: attemptsRef.current, failedAttempts: failuresRef.current, retainedRunsLimit: 100,
      runs: runs.map(run => ({ ...run, evaluation: run.stopped ? { label: 'Interrompido', pass: null } : evaluateOutput(run.mode, run.output, run.input) })),
    });
  }

  return <>
    <div className="ambient ambient-one" aria-hidden="true" /><div className="ambient ambient-two" aria-hidden="true" />
    <header className="topbar">
      <a className="brand" href="#inicio" aria-label="KeyCore 1-Bit Lab, início"><span className="brand-symbol">K<span /></span><span>keycore<span className="brand-sub">1-BIT LAB</span></span></a>
      <nav aria-label="Navegação principal"><a href="#laboratorio">Laboratório</a><a href="#pipeline">Pipeline</a><a href="#resultados">Resultados</a></nav>
      <a className="github-link" href="https://github.com/rogerin/keycore-1bit-lab" target="_blank" rel="noreferrer"><Icon name="github" /><span>GitHub</span><span className="external-arrow">↗</span></a>
    </header>
    <main id="inicio">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <div className="eyebrow"><span className="small-line" /> EXPERIMENTO 001 <span className="subtle-dot">/</span> IA NO SEU APARELHO</div>
          <h1 id="hero-title">Inteligência local.<br /><span>Por dentro do processo.</span></h1>
          <p>Escolha uma IA compacta, carregue no navegador e acompanhe o caminho do texto até a resposta. Um laboratório aberto para experimentar, visualizar e comparar.</p>
          <div className="hero-links"><a className="text-link" href="#laboratorio">Começar experimento <Icon name="arrow" /></a><span className="quiet">Sem conta. Sem chave de API.</span></div>
        </div>
        <div className="model-facts" aria-label={`Modelo selecionado: ${selectedModel.name}`}>
          <div><span className="fact-kicker">MODELO SELECIONADO</span><strong>{selectedModel.family} <em>{selectedModel.parameters}</em></strong><span>{selectedModel.quantizationLabel} · {loaded ? 'carregado nesta sessão' : 'pronto para explorar'}</span></div>
          <div className="fact-row"><span><b>~{selectedModel.downloadMB}<span> MB</span></b><small>arquivos do modelo</small></span><span><b>{selectedModel.dtype === 'q1' ? '1' : '4'}<span> {selectedModel.dtype === 'q1' ? 'bit' : 'bits'}</span></b><small>{selectedModel.dtype === 'q1' ? 'pesos, mais escalas' : 'pesos + uso de FP16'}</small></span></div>
          <div className="local-note"><span className="status-dot" /> Inferência no navegador</div>
        </div>
      </section>

      <section id="laboratorio" className="model-catalog" aria-labelledby="models-title">
        <div className="catalog-heading"><div><span className="section-index">SEU LABORATÓRIO, SUA ESCOLHA</span><h2 id="models-title">Comece pelo modelo.</h2></div><span className="catalog-count">03 MODELOS <span>·</span> 01 ATIVO POR VEZ</span></div>
        <p className="catalog-intro">Um clique baixa os arquivos necessários e prepara a IA no seu aparelho. A troca de modelo inicia uma nova conversa; os resultados de cada modelo ficam disponíveis na exportação.</p>
        <div className="catalog-grid" role="group" aria-label="Escolha e carregue um modelo">
          {MODELS.map(spec => {
            const isSelected = spec.key === selectedKey;
            const isLoaded = spec.key === loadedKey;
            const isLoading = loading && isSelected;
            const reason = unavailableReason(spec);
            return <article key={spec.key} className={`catalog-card${isSelected ? ' is-selected' : ''}${isLoaded ? ' is-loaded' : ''}`}>
              <label className="catalog-select">
                <input type="radio" name="local-model" value={spec.key} checked={isSelected} disabled={busy || loading} onChange={() => selectModel(spec.key)} />
                <span><span className="catalog-family">{spec.dtype === 'q1' ? 'O EXPERIMENTO ORIGINAL' : 'COMPARE OUTRA ABORDAGEM'}</span><strong>{spec.name}</strong></span>
                <span className={`catalog-format${spec.dtype === 'q1' ? ' is-binary' : ''}`}>{spec.dtype === 'q1' ? '1 BIT' : '4 BITS'}</span>
              </label>
              <div className="catalog-stats"><span><strong>~{spec.downloadMB} MB</strong> download</span><span>{spec.parameters} parâmetros</span></div>
              <p className="catalog-description">{spec.description}</p>
              <p className="catalog-fit"><span>EXPLORE</span>{spec.bestFor}</p>
              <div className="catalog-actions">
                <button className={`catalog-load${isLoaded ? ' is-loaded' : ''}`} aria-label={isLoaded ? `${spec.name} carregado` : `Baixar e carregar ${spec.name}`} disabled={busy || loading || isLoaded || Boolean(reason)} onClick={() => loadModel(spec.key)}><Icon name={isLoaded ? 'check' : 'download'} size={16} />{isLoaded ? 'Carregado nesta sessão' : isLoading ? 'Baixando e preparando…' : 'Baixar e carregar'}</button>
                <span className={`catalog-compatibility${reason && capability !== null ? ' is-unavailable' : ''}`}>{reason || (isLoaded ? 'Ativo na memória deste aparelho' : spec.requiresShaderF16 ? 'GPU compatível com FP16 detectada' : 'Execução local via WebGPU')}</span>
                <div className="catalog-links"><a href={spec.filesUrl} target="_blank" rel="noreferrer">Ver arquivos do modelo <span aria-hidden="true">↗</span></a><a href={spec.sourceUrl} target="_blank" rel="noreferrer" aria-label={`Ficha de ${spec.name}`}>Ficha <span aria-hidden="true">↗</span></a></div>
              </div>
              <details className="catalog-details"><summary>Sobre os arquivos e a licença</summary><p>{spec.note}</p><p>Licença: {spec.license}. O download automático inclui tokenizador e configurações; baixar somente o grafo ONNX não é suficiente.</p></details>
            </article>;
          })}
        </div>
        <p className="catalog-footnote"><span aria-hidden="true" />Nenhum modelo é baixado antes do seu clique. O navegador pode reutilizar arquivos em cache. Os tamanhos são estimativas de download, sem o runtime, e não representam uso de RAM ou GPU.</p>
      </section>

      <section className="model-toolbar" aria-label="Estado do modelo">
        <div className="engine-status"><span className={`status-orb ${loaded ? 'ready' : loading ? 'loading' : ''}`}><Icon name="bolt" size={22} /></span><div><strong>{phaseLabels[phase]}</strong><span>{capability === null ? 'Verificando compatibilidade…' : unavailableReason(selectedModel) || 'WebGPU disponível · o desempenho depende do aparelho'}</span></div></div>
        <div className="model-actions">
          <span className="engine-model-chip">{selectedModel.name}<small>{selectedModel.quantizationLabel}</small></span>
          {loaded && <button className="button-quiet" disabled={busy || loading} onClick={releaseModel}>Liberar modelo</button>}
        </div>
        {loading && <div className="download-progress"><div className="progress-copy"><span>{phase === 'initializing' ? 'Inicializando o modelo e preparando a GPU' : 'Carregando arquivos do modelo'}</span><span>{progress.total ? `${number(progress.loaded / 1e6)} / ${number(progress.total / 1e6)} MB` : 'Preparando download'}</span></div><progress value={percent} max="100" aria-label="Progresso de carregamento" /></div>}
      </section>
      {(error || fatalError || capability?.supported === false) && <div className="notice" role="status"><strong>{error || fatalError ? 'O experimento precisa de atenção' : 'Este navegador não disponibilizou uma GPU compatível'}</strong><p>{error || (fatalError ? 'O motor de IA foi interrompido. Recarregue a aplicação para reiniciá-lo.' : capability?.reason) || 'Use um navegador com WebGPU em HTTPS. Você pode continuar explorando o pipeline didático.'}</p>{fatalError && <button className="button-quiet" onClick={() => window.location.reload()}>Recarregar aplicação <Icon name="reset" size={14} /></button>}</div>}

      <div className="lab-grid">
        <section className="panel chat-panel" aria-labelledby="chat-title">
          <div className="panel-heading"><div><span className="section-index">01 / EXPERIMENTE</span><h2 id="chat-title">O que vamos testar?</h2></div><button className="icon-button" title="Limpar conversa" aria-label="Limpar conversa" disabled={busy || loading || !chat.length} onClick={clearChat}><Icon name="reset" /></button></div>
          <div className="task-tabs" role="group" aria-label="Tipo de tarefa">{tasks.map(item => <button key={item.id} className={mode === item.id ? 'active' : ''} disabled={busy} onClick={() => changeTask(item.id)}>{item.title}</button>)}</div>
          <p className="task-description">{task.description}</p>
          <label className="case-picker"><span>Teste guiado</span><select value={selectedCase} disabled={busy} onChange={event => { const id = event.target.value; setSelectedCase(id); const test = benchmarkCases.find(item => item.id === id); if (test) setInput(test.input); }}><option value="">Escolher um exemplo em português</option>{filteredCases.map((item, index) => <option value={item.id} key={item.id}>{index + 1}. {item.input.slice(0, 65)}{item.input.length > 65 ? '…' : ''}</option>)}</select></label>
          <div className="chat-feed" aria-label="Conversa" aria-busy={busy}>
            {chat.length === 0 && <div className="chat-empty"><div className="empty-glyph"><Icon name="layers" size={30} /></div><h3>Uma ideia. Alguns tokens.<br />Tudo acontece aqui.</h3><p>Carregue o modelo para gerar respostas reais.<br />O pipeline didático funciona desde já.</p><button className="example-button" onClick={() => setInput(task.example)}><span>Experimentar um exemplo</span><Icon name="arrow" size={16} /></button></div>}
            {chat.map(item => <div key={item.id} className={`message message-${item.role}`}><span className="message-author">{item.role === 'user' ? 'VOCÊ' : `${selectedModel.name.toUpperCase()} · LOCAL`}</span><div className="message-content">{item.content || (item.pending ? <span className="thinking"><i /><i /><i /> Processando no seu aparelho</span> : 'Nenhum texto gerado.')}{item.pending && item.content && <span className="cursor" />}</div></div>)}
            <div ref={chatEnd} />
          </div>
          <form className="composer" onSubmit={event => { event.preventDefault(); submit(); }}><label htmlFor="prompt" className="sr-only">Mensagem para o modelo</label><textarea id="prompt" value={input} maxLength={12000} disabled={busy} placeholder={loaded ? 'Escreva sua mensagem…' : 'Prepare sua mensagem e carregue o modelo para começar…'} onChange={event => { setInput(event.target.value); setSelectedCase(''); }} onKeyDown={event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); submit(); } }} /><div className="composer-bottom"><span>{busy ? 'Geração local em andamento' : 'Ctrl / ⌘ + Enter para enviar'}</span>{busy ? <button type="button" className="send-button stop" onClick={() => send({ type: 'stop' })}><Icon name="stop" size={16} />Interromper</button> : <button type="submit" className="send-button" disabled={!loaded || !input.trim()} aria-label="Gerar resposta">Gerar <Icon name="arrow" size={16} /></button>}</div></form>
          <div className="session-note">Conversa guardada apenas nesta sessão. Downloads iniciais usam a rede.</div>
        </section>

        <section id="pipeline" className="panel pipeline-panel" aria-labelledby="pipeline-title">
          <div className="panel-heading"><div><span className="section-index">02 / VISUALIZE</span><h2 id="pipeline-title">Do texto à resposta</h2></div><span className="three-badge">THREE.JS <span>3D</span></span></div>
          <div className="pipeline-controls"><div className="segmented" role="group" aria-label="Modo da visualização"><button className={didactic ? 'selected' : ''} onClick={() => { setDidactic(true); setPlaying(false); }}>Passo a passo</button><button className={!didactic ? 'selected' : ''} onClick={() => { setDidactic(false); setPlaying(false); }}>Ao vivo {busy && <i />}</button></div><span className={`mode-caption ${didactic ? '' : 'live'}`}>{didactic ? 'EXPLICAÇÃO DIDÁTICA' : 'EVENTOS DO RUNTIME'}</span></div>
          <div className="visual-toggle"><label><input type="checkbox" checked={visualizationEnabled} disabled={busy} onChange={event => setVisualizationEnabled(event.target.checked)} /> Cena 3D ativa</label><span>Desative para medir com menos renderização</span></div>
          {visualizationEnabled ? <PipelineScene phase={phase} tokenCount={live.count} progress={percent} didactic={didactic} step={step} weightsLabel={weightsLabel} reducedMotion={reducedMotion.current || (didactic && !playing)} /> : <div className="visual-disabled"><Icon name="layers" size={36} /><strong>Renderização 3D desativada</strong><span>As etapas e métricas continuam funcionando.</span></div>}
          <div className="step-track" aria-label="Etapas do pipeline">{stages.map((stage, index) => <button key={stage.label} className={visibleStep === index ? 'current' : ''} aria-label={`Etapa ${index + 1}: ${stage.title}`} aria-current={visibleStep === index ? 'step' : undefined} onClick={() => { setDidactic(true); setPlaying(false); setStep(index); }}><span>{String(index + 1).padStart(2, '0')}</span></button>)}</div>
          <div className="stage-explanation"><div><span className="stage-number">{visibleStep < 0 ? '·' : String(visibleStep + 1).padStart(2, '0')}</span><h3>{visibleStep < 0 ? 'Aguardando uma execução' : stages[visibleStep].title}</h3></div><p>{visibleStep < 0 ? 'Ao carregar o modelo e enviar uma mensagem, as etapas disponíveis serão destacadas pelos eventos reais. Você também pode explorar a explicação passo a passo.' : stages[visibleStep].description}</p></div>
          {didactic && <div className="step-buttons"><button className="button-quiet" onClick={() => setPlaying(value => !value)}><Icon name={playing ? 'pause' : 'play'} size={15} />{playing ? 'Pausar explicação' : 'Reproduzir explicação'}</button><button className="button-quiet next-step" onClick={() => { setPlaying(false); setStep(value => (value + 1) % stages.length); }}>Próxima etapa <Icon name="next" size={15} /></button></div>}
          <div className="token-strip"><div><span>{didactic ? 'FRAGMENTOS ILUSTRATIVOS' : 'ÚLTIMOS IDs DE TOKENS GERADOS'}</span><small>{didactic ? 'Não são uma tokenização real' : `${live.count} tokens na execução`}</small></div><div className="token-items">{didactic ? exampleFragments.slice(0, step >= 4 ? 7 : step >= 1 ? 4 : 1).map((fragment, index) => <span key={index} className={step >= 4 ? 'token-active' : ''}>{fragment}</span>) : tokens.length ? tokens.map((token, index) => <span key={`${index}-${token}`} className={index === tokens.length - 1 ? 'token-active' : ''}>{token}</span>) : <span className="token-placeholder">Os tokens aparecerão durante a geração real.</span>}</div></div>
          <p className="visual-disclosure">As conexões e partículas ilustram o fluxo. O modo ao vivo acompanha eventos de alto nível; não exibe ativações de neurônios nem valores de atenção.</p>
        </section>
      </div>

      <section id="resultados" className="results-section" aria-labelledby="results-title">
        <div className="results-heading"><div><span className="section-index">03 / ENTENDA</span><h2 id="results-title">Cada execução, um resultado.</h2></div><button className="button-outline" onClick={exportResults} disabled={!runs.length && !failuresRef.current.length}><Icon name="download" size={16} />Exportar JSON {runs.length > 0 && <span className="count-badge">{runs.length}</span>}</button></div>
        <p className="result-context">{busy ? `Métricas da execução em andamento com ${selectedModel.name}.` : last ? `${getModel(last.model.key).name} · ${tasks.find(item => item.id === last.mode)?.title.toLowerCase()}, concluído às ${new Date(last.metrics.completedAt).toLocaleTimeString('pt-BR')}. ${last.visualizationEnabled ? 'Cena 3D ativa.' : 'Cena 3D desativada.'}` : `Nenhuma execução selecionada. O modo didático não gera métricas.${runs.length ? ` ${runs.length} resultado(s) desta sessão preservado(s) na exportação.` : ''}`}</p>
        <div className="metric-grid">
          <div className="metric-card"><span>PRIMEIRO TOKEN</span><strong>{live.ttft == null ? 'N/D' : number(live.ttft / 1000, 2)}<small>{live.ttft == null ? '' : 's'}</small></strong><p>Envio da geração até o primeiro token</p></div>
          <div className="metric-card"><span>VELOCIDADE DE GERAÇÃO</span><strong>{number(live.tps)}<small>{live.tps == null ? '' : 'tok/s'}</small></strong><p>Intervalo entre o primeiro e o último token</p></div>
          <div className="metric-card"><span>TOKENS GERADOS</span><strong>{live.count || (last ? '0' : 'N/D')}<small>{live.count ? 'tokens' : ''}</small></strong><p>Contagem de IDs emitidos pelo modelo</p></div>
          <div className="metric-card"><span>TEMPO TOTAL</span><strong>{live.elapsed ? number(live.elapsed / 1000, 2) : 'N/D'}<small>{live.elapsed ? 's' : ''}</small></strong><p>Da geração até a conclusão ou interrupção</p></div>
        </div>
        <div className="details-grid"><section className="panel evaluation-panel"><div className="minor-heading"><h3>Qualidade da resposta</h3><span className={evaluation?.pass === true ? 'quality-pass' : evaluation?.pass === false ? 'quality-fail' : 'quality-pending'}>{last?.stopped ? 'INTERROMPIDO' : evaluation?.pass === true ? 'PASSOU NO TESTE' : evaluation?.pass === false ? 'REVISAR' : 'A AVALIAR'}</span></div>{evaluation ? <><p>{evaluation.label}</p><ul>{evaluation.details.map((detail, index) => <li key={index}>{detail}</li>)}</ul></> : <p>Execute um teste guiado para verificar classificação ou extração. Resumos e conversa têm critérios de revisão humana. Nenhum resultado foi presumido.</p>}<div className="evaluation-footer">40 casos sintéticos em português · respostas livres exigem revisão</div></section><section className="panel events-panel"><div className="minor-heading"><h3>Diário do experimento</h3><span className="quiet">Eventos reais</span></div><ol>{logs.length ? logs.slice(0, 5).map(log => <li key={log.id}><time>{log.time}</time><span>{log.text}</span></li>) : <li><span>Aguardando o primeiro evento.</span></li>}</ol></section></div>
        <button className="advanced-toggle" aria-expanded={showDetails} onClick={() => setShowDetails(value => !value)}>{showDetails ? 'Ocultar' : 'Ver'} detalhes técnicos e limites <span>{showDetails ? '−' : '+'}</span></button>
        {showDetails && <section className="advanced-panel"><div><h3>Modelo selecionado e execução</h3><dl><dt>Modelo</dt><dd>{model.id}</dd><dt>Revisão</dt><dd>{model.revision.slice(0, 12)}</dd><dt>Motor</dt><dd>Transformers.js {model.runtimeVersion} · WebGPU · {model.dtype}</dd><dt>Estado</dt><dd>{loaded ? 'Carregado na memória' : loading ? 'Carregando arquivos e inicializando' : 'Selecionado, ainda não carregado'}</dd><dt>Carregamento total</dt><dd>{loadMs === null ? 'Ainda não medido' : `${number(loadMs / 1000)} s (inclui inicialização)`}</dd><dt>Tokens de entrada</dt><dd>{last?.metrics.inputTokens ?? 'Disponível ao concluir uma geração'}</dd><dt>RAM / VRAM total</dt><dd>Medição indisponível nesta PoC</dd></dl></div><div><h3>Geração e interpretação</h3><label className="token-limit">Limite de saída<select value={maxTokens} disabled={busy} onChange={event => setMaxTokens(Number(event.target.value))}><option value={128}>128 tokens</option><option value={256}>256 tokens</option><option value={512}>512 tokens</option></select></label><p>Contexto limitado a 2.048 tokens, incluindo entrada e limite de saída. A velocidade usa (N − 1) dividido pelo intervalo entre o primeiro e o último token. O modo thinking fica desativado nos modelos que oferecem essa opção.</p><p>Um modelo fica ativo por vez. O cache do navegador pode guardar arquivos de vários modelos, mas carregar e liberar a memória são operações separadas. Reabrir toda a aplicação offline ainda não é uma capacidade validada.</p></div></section>}
      </section>
      <section className="about-strip"><div><Icon name="layers" size={24} /><span>Uma prova de conceito.<br /><strong>Um ponto de partida para construir.</strong></span></div><p>Explore os limites, registre os resultados e descubra onde a IA local faz sentido. Código público, exemplos sintéticos e métricas verificáveis.</p><a href="https://github.com/rogerin/keycore-1bit-lab" target="_blank" rel="noreferrer">Explorar projeto <Icon name="arrow" size={18} /></a></section>
    </main>
    <footer><a className="footer-brand" href="https://keycore.com.br" target="_blank" rel="noreferrer">KeyCore Tech Hub <span>· Tecnologia que devolve tempo</span></a><span>Modelos abertos · Transformers.js · Three.js</span></footer>
  </>;
}
