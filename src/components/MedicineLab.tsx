import { useEffect, useRef, useState } from 'react';
import { readPhoto } from '../lib/media';
import {
  checkOllama, EXAMPLE, LOCAL_API, MED_MODELS, prepareCase, runMedicalApi, TASKS,
  type MedicalAnswer, type Provider, type Variant,
} from '../lib/medicine';
import { MedicalLoader } from './MedicalLoader';
import { useMedicalModel } from './useMedicalModel';
import { useExperiment, type ExperimentProps } from './useExperiment';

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

export default function MedicineLab(props: ExperimentProps & { webgpu?: boolean }) {
  const { running, run, stop } = useExperiment(props);
  const model = useMedicalModel(run);
  const [preference, setPreference] = useState<Provider>('browser');
  const [variant, setVariant] = useState<Variant>('e4b');
  const [task, setTask] = useState<keyof typeof TASKS>('summary');
  const [notes, setNotes] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [deployment, setDeployment] = useState<string>(MED_MODELS.e4b.hf);
  const [synthetic, setSynthetic] = useState(false);
  const [allowRemote, setAllowRemote] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<(MedicalAnswer & { ms: number }) | null>(null);
  const [resetId, setResetId] = useState(0);
  const provider = preference === 'browser' && variant === 'moe' ? 'ollama' : preference;
  const browser = provider === 'browser';
  const remote = provider === 'huggingface' || provider === 'vertex';
  const spec = MED_MODELS[variant];
  const unavailable = browser && !model.ready;
  function invalidate() {
    setResult(null); setError(''); setStatus(''); setAllowRemote(false);
  }
  function clear() {
    stop(); model.release(); invalidate(); setNotes(''); setImage(null);
    setSynthetic(false); setToken(''); setUrl(''); setDeployment(spec.hf); setResetId(n => n + 1);
  }
  function switchVariant(next: Variant) {
    clear(); setVariant(next); setDeployment(MED_MODELS[next].hf);
  }
  function switchProvider(next: Provider) {
    clear(); setPreference(next);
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
        const answer = await model.exchange({ type: 'generate', ...prepareCase(input) }, signal, setStatus);
        if (answer) finish(answer);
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
          <legend>Escolha o modelo</legend>
          <div className="medical-options">
            {(['e4b', 'moe'] as const).map(key => <label key={key} className={'medical-option' + (key === variant ? ' selected' : '')}>
              <input type="radio" name="medical-model" checked={variant === key} onChange={() => switchVariant(key)} />
              <span><strong>{key === 'e4b' ? 'E4B' : '26B MoE'}</strong>
                <small>{key === 'e4b' ? 'Texto e imagem' : 'Texto'}</small>
                {!remote && <small>{key === 'e4b' && preference === 'browser' ? 'Navegador' : 'Ollama'}</small>}
              </span>
            </label>)}
          </div>
          <label>Ambiente
            <select value={provider} onChange={e => switchProvider(e.target.value as Provider)}>
              {variant === 'e4b' && <option value="browser">LiteRT-LM · Neste navegador</option>}
              <option value="ollama">Ollama · Neste computador</option>
              <option value="huggingface">Hugging Face · Nuvem</option>
              <option value="vertex">Vertex AI · Nuvem</option>
            </select>
          </label>
          {variant === 'moe' && <p>O 26B exige mais memória. Para carregar no próprio navegador, selecione o E4B.</p>}
        </fieldset>
        {!remote && <MedicalLoader key={resetId} browser={browser} variant={variant} webgpu={props.webgpu}
          model={model} blocked={props.blocked || running} cancel={() => { stop(); model.release(); }} />}
        <fieldset disabled={running}>
          {provider === 'ollama' && <details className="setup-help">
            <summary>Verificar instalação ou configurar o Ollama</summary>
            <p>O serviço deve estar neste aparelho. Para instalar o modelo pelo Terminal, use</p>
            <code>ollama pull {spec.ollama}</code>
            <p>API local</p><code>{LOCAL_API}</code>
            <OllamaCheck key={variant} variant={variant} />
            <p>No Mac, para autorizar o GitHub Pages, configure a origem abaixo no Terminal, encerre o Ollama e abra o app novamente. Autorize o acesso à rede local se solicitado.</p>
            <code>launchctl setenv OLLAMA_ORIGINS "{window.location.origin}"</code>
            <p>A permissão vale para toda a origem. Para removê-la, execute <b>launchctl unsetenv OLLAMA_ORIGINS</b> e reinicie o aplicativo.</p>
          </details>}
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
          <p>Trocar de modelo ou ambiente apaga o caso, os anexos e a resposta.</p>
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
          {running && !model.step ? <button className="button-outline" onClick={() => { stop(); setStatus('Teste cancelado neste navegador.'); }}>Cancelar</button>
            : <button className="catalog-load" disabled={running || props.blocked || !synthetic || !notes.trim() || unavailable || (remote && (!url.trim() || !deployment.trim() || !allowRemote))} onClick={submit}>
              {remote ? 'Enviar ao provedor' : 'Executar teste local'}
            </button>}
          <button className="button-quiet" onClick={clear}>Limpar sessão</button>
        </div>
        <p role="status" className={error ? 'feedback-error' : ''}>{error || status || (unavailable ? 'Carregue o E4B para executar o teste.' : 'Caso isolado do chat, das exportações e do WebMCP.')}</p>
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
