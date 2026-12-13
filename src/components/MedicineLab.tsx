import { useEffect, useRef, useState } from 'react';
import { readPhoto } from '../lib/media';
import {
  checkOllama, EXAMPLE, LITERT_FILE, LITERT_URL, LOCAL_API, MED_MODELS, prepareCase, runMedicalApi, TASKS,
  type BrowserEvent, type BrowserRequest, type MedicalAnswer, type Provider, type Variant,
} from '../lib/medicine';
import { runWorker, useExperiment, type ExperimentProps } from './useExperiment';

function OllamaCheck({ variant }: { variant: Variant }) {
  const [message, setMessage] = useState('');
  const probe = useRef<AbortController | null>(null);
  useEffect(() => () => probe.current?.abort(), []);
  async function check() {
    if (probe.current) return;
    const job = new AbortController();
    probe.current = job;
    setMessage('Verificando o serviço local…');
    try {
      const response = await checkOllama(variant, AbortSignal.any([job.signal, AbortSignal.timeout(8000)]));
      if (!job.signal.aborted) setMessage(response);
    } catch (error) {
      if (!job.signal.aborted) setMessage(error instanceof Error ? error.message : 'Falha de conexão.');
    } finally { probe.current = null; }
  }
  return <>
    <button type="button" className="button-outline" onClick={check}>Verificar instalação local</button>
    {message && <p role="status">{message}</p>}
  </>;
}

export default function MedicineLab(props: ExperimentProps & { webgpu: boolean }) {
  const { running, run, stop } = useExperiment(props);
  const [provider, setProvider] = useState<Provider>('ollama');
  const [variant, setVariant] = useState<Variant>('e4b');
  const [task, setTask] = useState<keyof typeof TASKS>('summary');
  const [notes, setNotes] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [deployment, setDeployment] = useState<string>(MED_MODELS.e4b.hf);
  const [synthetic, setSynthetic] = useState(false);
  const [allowRemote, setAllowRemote] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<(MedicalAnswer & { ms: number }) | null>(null);
  const [resetId, setResetId] = useState(0);
  const browser = provider === 'browser';
  const remote = provider === 'huggingface' || provider === 'vertex';
  const spec = MED_MODELS[variant];
  const unavailable = browser && (!props.webgpu || !file);
  function invalidate() {
    setResult(null); setError(''); setStatus(''); setAllowRemote(false);
  }
  function clear() {
    stop(); invalidate(); setNotes(''); setImage(null); setFile(null);
    setSynthetic(false); setToken(''); setUrl(''); setDeployment(spec.hf); setResetId(n => n + 1);
  }
  function switchVariant(next: Variant) {
    invalidate(); setVariant(next); setDeployment(MED_MODELS[next].hf);
    setImage(null); setSynthetic(false);
  }
  function switchProvider(next: Provider) {
    clear(); setProvider(next);
    if (next === 'browser') switchVariant('e4b');
  }
  function submit() {
    setResult(null); setError(''); setStatus('Preparando o caso…');
    void run(async signal => {
      const start = performance.now();
      const photo = image ? (await readPhoto(image, 1024)).preview : undefined;
      signal.throwIfAborted();
      const input = { task, variant, synthetic, notes, image: photo };
      function finish(answer: MedicalAnswer) {
        if (signal.aborted) return;
        setResult({ ...answer, ms: performance.now() - start }); setStatus('');
      }
      if (provider === 'browser') {
        if (!file || file.size !== 4692606976 || variant !== 'e4b')
          throw new Error('Selecione o arquivo E4B da revisão indicada. O tamanho do arquivo não confere.');
        const data: BrowserRequest = {
          ...prepareCase(input), file, assets: new URL('./litert-0.20.1/', document.baseURI).href,
        };
        await runWorker<BrowserEvent>(new Worker(new URL('../worker/medicine.worker.ts', import.meta.url), { type: 'module' }),
          data, signal, event => {
            if (event.type === 'status') setStatus(event.status);
            if (event.type === 'answer') finish(event.answer);
            return event.type === 'answer';
          }, 'O LiteRT-LM não concluiu o teste. Confira o arquivo, a memória livre e a compatibilidade WebGPU. Tente o Ollama local.');
      } else {
        setStatus(remote ? 'Aguardando o endpoint autorizado…' : 'Aguardando o Ollama local…');
        setAllowRemote(false);
        const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(180000)]);
        try {
          finish(await runMedicalApi(input, { provider, url, token, deployment, allowRemote }, requestSignal));
        } catch (cause) {
          if (requestSignal.aborted && !signal.aborted) throw new Error('Tempo esgotado após 3 minutos. Confira a implantação ou a memória disponível.');
          throw cause;
        }
      }
    }, message => { setError(message); setStatus(''); });
  }
  return <section className="experiment" aria-labelledby="medicine-title">
    <div className="section-heading">
      <div><span className="section-index">MEDICINA / EXPERIMENTAL</span><h2 id="medicine-title">Consultas simuladas com MedGemma 2</h2></div>
      <a className="model-source" href={`https://huggingface.co/${spec.hf}`} target="_blank" rel="noreferrer">Ficha e termos ↗</a>
    </div>
    <p className="catalog-intro">Use somente casos fictícios e imagens sintéticas. O modelo pode inventar informações. Sem validação clínica, este teste não deve orientar diagnóstico ou tratamento.</p>
    <div className="experiment-grid">
      <div className="panel settings">
        <fieldset disabled={running}>
          <legend>Onde executar</legend>
          <label>Ambiente
            <select value={provider} onChange={e => switchProvider(e.target.value as Provider)}>
              <option value="ollama">Ollama · Neste computador</option>
              <option value="browser">LiteRT-LM · Neste navegador</option>
              <option value="huggingface">Hugging Face · Nuvem</option>
              <option value="vertex">Vertex AI · Nuvem</option>
            </select>
          </label>
          <label>Modelo
            <select disabled={browser} value={variant} onChange={e => switchVariant(e.target.value as Variant)}>
              <option value="e4b">{MED_MODELS.e4b.label}</option>
              <option value="moe">{MED_MODELS.moe.label}</option>
            </select>
          </label>
          {variant === 'moe' && <p>Perfil de texto para máquinas com mais memória. O modelo ativa parte dos parâmetros por token, mas exige espaço para os pesos completos.</p>}
          {provider === 'ollama' && <div className="setup-help">
            <h3>Preparar o Ollama</h3>
            <p>Instale o modelo no computador em que abriu esta página.</p>
            <code>ollama pull {spec.ollama}</code>
            <p>API local</p><code>{LOCAL_API}</code>
            <OllamaCheck key={variant} variant={variant} />
            <details><summary>Conectar a partir do GitHub Pages</summary>
              <p>No Mac, configure a origem abaixo no Terminal, encerre o Ollama e abra o app novamente. Autorize o acesso à rede local se solicitado.</p>
              <code>launchctl setenv OLLAMA_ORIGINS "{window.location.origin}"</code>
              <p>A permissão vale para toda a origem. Para removê-la, execute <b>launchctl unsetenv OLLAMA_ORIGINS</b> e reinicie o Ollama.</p>
            </details>
          </div>}
          {browser && <>
            <p>Prévia WebGPU. Baixe o <a className="model-source" href={LITERT_URL} target="_blank" rel="noreferrer">E4B de 4 bits ↗</a> após revisar os termos. O navegador lê o arquivo de 4,69 GB do disco em cada execução.</p>
            <label>{LITERT_FILE}<input key={resetId} type="file" accept=".litertlm" onChange={e => { invalidate(); setFile(e.target.files?.[0] ?? null); }} /></label>
            {!running && !props.webgpu && <p className="feedback-error">WebGPU indisponível neste navegador. Use um aparelho compatível ou selecione Ollama.</p>}
          </>}
          {remote && <>
            <p>Requer uma implantação do MedGemma 2 compatível com Chat Completions e CORS. O provedor pode registrar e cobrar o processamento.</p>
            <label>URL completa do endpoint
              <input type="url" autoComplete="off" value={url} placeholder="https://…/chat/completions" onChange={e => { invalidate(); setUrl(e.target.value); setToken(''); }} />
            </label>
            <label>Modelo na implantação
              <input type="text" value={deployment} onChange={e => { invalidate(); setDeployment(e.target.value); }} />
            </label>
            <label>Token temporário do provedor
              <input type="password" autoComplete="off" value={token} placeholder="Bearer opcional, sem o prefixo" onChange={e => { invalidate(); setToken(e.target.value); }} />
            </label>
            <p>Confira o endereço antes de inserir o token. Ele fica em memória e é apagado ao limpar ou sair desta área.</p>
          </>}
          <p>Ao trocar de ambiente, o laboratório apaga o caso, os anexos e a resposta.</p>
        </fieldset>
      </div>
      <div className="panel settings">
        <fieldset disabled={running}>
          <legend>Simular atendimento</legend>
          <label>Objetivo<select value={task} onChange={e => { invalidate(); setTask(e.target.value as keyof typeof TASKS); }}>
            {Object.entries(TASKS).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
          </select></label>
          <div className="case-head"><label htmlFor="case-notes">Relato fictício</label>
            <button className="button-quiet" onClick={() => { invalidate(); setNotes(EXAMPLE); setSynthetic(false); }}>Usar exemplo</button>
          </div>
          <textarea id="case-notes" maxLength={4000} value={notes} autoComplete="off" spellCheck={false} rows={5}
            placeholder="Descreva uma situação inventada, sem dados de pacientes."
            onChange={e => { invalidate(); setNotes(e.target.value); setSynthetic(false); }} />
          {variant === 'e4b' && <label>Imagem sintética opcional · JPEG, PNG ou WebP até 12 MiB
            <input key={resetId} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { invalidate(); setImage(e.target.files?.[0] ?? null); setSynthetic(false); }} />
          </label>}
          {image && <p>A imagem será convertida em JPEG de até 1.024 px. Marcas e textos visíveis permanecem.</p>}
          <label className="consent"><input type="checkbox" checked={synthetic} onChange={e => setSynthetic(e.target.checked)} />Confirmo que todo o material é fictício e não contém dados de pacientes.</label>
          {remote && <label className="consent cloud-warning"><input type="checkbox" checked={allowRemote} onChange={e => setAllowRemote(e.target.checked)} />
            Autorizo enviar este caso{image ? ' e a imagem' : ''} à nuvem em {url || 'um endpoint a configurar'}.</label>}
        </fieldset>
        {props.generatorLoaded && <p>Ao iniciar, o laboratório libera o modelo de conversa da memória.</p>}
        {props.blocked && !running && <p>Aguarde a operação em curso no laboratório de texto.</p>}
        <div className="experiment-actions">
          {running ? <button className="button-outline" onClick={() => { stop(); setStatus('Teste cancelado neste navegador.'); }}>Cancelar</button>
            : <button className="catalog-load" disabled={props.blocked || !synthetic || !notes.trim() || unavailable || (remote && (!url.trim() || !deployment.trim() || !allowRemote))} onClick={submit}>
              {remote ? 'Enviar ao provedor' : 'Executar teste local'}
            </button>}
          <button className="button-quiet" onClick={clear}>Limpar tudo</button>
        </div>
        <p role="status" className={error ? 'feedback-error' : ''}>{error || status || 'Caso isolado do chat, das exportações e do WebMCP.'}</p>
        {result && <div className="medical-answer">
          <h3>Rascunho para revisão</h3>
          <p>{spec.label} · {(result.ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} s no total {result.tokens !== undefined && ` · ${result.tokens} tokens segundo a API`}</p>
          {result.truncated && <p className="feedback-error">Resposta interrompida pelo limite de tokens.</p>}
          <div>{result.text}</div>
        </div>}
      </div>
    </div>
  </section>;
}
