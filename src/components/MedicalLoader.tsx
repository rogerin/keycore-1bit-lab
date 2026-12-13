import { useEffect, useState } from 'react';
import { HUB, LITERT_URL, inspectCache, removeCache, type CacheInfo } from '../lib/medgemma-cache';
import { MED_MODELS, type Variant } from '../lib/medicine';
import type { useMedicalModel } from './useMedicalModel';

type Props = {
  browser: boolean;
  variant: Variant;
  webgpu?: boolean;
  blocked: boolean;
  model: ReturnType<typeof useMedicalModel>;
  cancel: () => void;
  resetError: () => void;
};
const mb = (bytes: number) => Math.floor(bytes / 1e6).toLocaleString('pt-BR');

export function MedicalLoader({ browser, variant, webgpu, blocked, model, cancel, resetError }: Props) {
  const [cache, setCache] = useState<CacheInfo | null>(null);
  const [manual, setManual] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [token, setToken] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const { ready, step, failure, connection } = model;
  const localFile = browser && (manual || Boolean(cache?.issue));
  const download = browser && !localFile && !cache?.cached;
  const unavailable = browser && (!webgpu || !cache || (localFile && !file));
  const percent = step?.total ? Math.min(100, Math.floor((step.loaded ?? 0) * 100 / step.total)) : undefined;

  useEffect(() => {
    if (!browser) return;
    let active = true;
    void inspectCache().then(value => { if (active) setCache(value); });
    return () => { active = false; };
  }, [browser, model.cacheVersion]);

  function start() {
    setError('');
    if (download && !token.trim()) {
      setError('Para o primeiro download, informe o token de leitura do Hugging Face.');
      return;
    }
    resetError();
    if (!browser) model.load(variant);
    else if (localFile && file) model.load('e4b', { kind: 'file', file });
    else if (download) model.load('e4b', { kind: 'download', token: token.trim() });
    else model.load('e4b', { kind: 'cache' });
    setToken('');
  }

  async function forget() {
    if (!window.confirm('Remover os 4,69 GB do E4B salvos neste navegador?')) return;
    setDeleting(true); setError(''); model.release();
    try { await removeCache(); setCache(await inspectCache()); }
    catch { setError('Não foi possível remover a cópia. Feche outras abas do laboratório e tente de novo.'); }
    finally { setDeleting(false); }
  }

  return <div className="medical-loader">
    {!step && !ready && (browser ? <>
      <div className="load-spec"><strong>4,69 GB · 4 bits</strong><span>{cache?.cached ? 'Salvo no navegador' : 'WebGPU'}</span></div>
      {webgpu === false ? <p className="feedback-error">WebGPU indisponível neste navegador. Tente outro aparelho compatível ou use o Ollama no computador.</p>
        : webgpu === undefined || !cache ? <p>Verificando GPU e armazenamento…</p>
        : <>
          {cache.issue && <p className="feedback-error">{cache.issue}</p>}
          {download && <>
            <p>No primeiro download, <a className="model-source" href={HUB} target="_blank" rel="noreferrer">revise os termos e libere o E4B ↗</a> no Hugging Face. Prefira Wi-Fi e mantenha a aba aberta.</p>
            <label>Token de leitura do Hugging Face
              <input type="password" autoComplete="off" spellCheck={false} autoCapitalize="off" placeholder="hf_…" value={token}
                onChange={e => { setToken(e.target.value); setError(''); }} />
            </label>
            <p><a className="model-source" href="https://huggingface.co/settings/tokens" target="_blank" rel="noreferrer">Criar token ↗</a> com acesso a este modelo. O laboratório não salva o token. O caso é processado no aparelho.</p>
          </>}
          {localFile && <>
            <p>Use o <a className="model-source" href={LITERT_URL} target="_blank" rel="noreferrer">arquivo oficial do E4B ↗</a>. Ele será lido do aparelho, sem envio e sem criar outra cópia.</p>
            <label>Arquivo .litertlm
              <input type="file" accept=".litertlm" onChange={e => { setFile(e.target.files?.[0] ?? null); setError(''); }} />
            </label>
          </>}
          {!download && !localFile && <p>A cópia local está disponível. Você pode carregar o E4B sem repetir o download ou informar o token.</p>}
          <p>Em celulares, a memória pode ser insuficiente mesmo com espaço livre.</p>
        </>}
    </> : <>
      <div className="load-spec"><strong>{variant === 'moe' ? '18 a 19 GB' : '6,6 a 7,5 GB'}</strong><span>Ollama local</span></div>
      <p>Permita o acesso local se o navegador solicitar. O teste verifica o catálogo neste computador, sem enviar o relato nem baixar modelos.</p>
      <button type="button" className="button-outline" disabled={blocked || connection === 'checking'}
        onClick={() => { resetError(); void model.check(variant); }}>
        {connection === 'checking' ? 'Verificando o Ollama…' : 'Testar conexão com o Ollama'}
      </button>
      {connection === 'installed' && <p role="status" className="ollama-ok">Conectado. {MED_MODELS[variant].ollama} instalado. Você já pode executar o teste.</p>}
      {connection === 'missing' && <p role="status">Conectado. Clique em Baixar e carregar para instalar {MED_MODELS[variant].ollama}.</p>}
      {connection === 'idle' && !failure && <p>Baixar e carregar usa a cópia instalada ou inicia o download se necessário.</p>}
    </>)}
    {step ? <>
      <div className="download-progress">
        <div className="progress-copy"><span role="status">{step.status}</span><strong>{percent === undefined ? '' : percent + '%'}</strong></div>
        <progress value={percent} max="100" aria-label="Progresso de carregamento do MedGemma" />
        {step.total && <p>{mb(step.loaded ?? 0)} de {mb(step.total)} MB</p>}
      </div>
      <button type="button" className="button-outline" onClick={cancel}>Cancelar carregamento</button>
    </> : <>
      <button type="button" className={'catalog-load' + (ready ? ' is-loaded' : '')}
        disabled={blocked || ready || unavailable || deleting || connection === 'checking'} onClick={start}>
        <svg width="17" height="17" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d={ready ? 'M4 12l5 5L20 6' : 'M12 3v12m-5-5 5 5 5-5M5 16v5h14v-5'} />
        </svg>
        {ready ? browser ? 'Carregado nesta sessão' : 'Carregado no Ollama' : connection === 'installed' ? 'Carregar modelo instalado' : !browser || download ? 'Baixar e carregar' : localFile ? 'Carregar arquivo local' : 'Carregar do navegador'}
      </button>
      {ready && <p role="status">{browser ? 'E4B ativo na memória. Use o mesmo modelo em outros testes.' : 'Modelo preparado. O Ollama gerencia a memória após 5 minutos de inatividade.'}</p>}
      {browser && ready && <button className="button-quiet" disabled={blocked} onClick={model.release}>Liberar memória</button>}
      {browser && webgpu && cache && !ready && !cache.issue && !cache.cached &&
        <button className="button-quiet" disabled={blocked} onClick={() => {
          setManual(!manual); setToken(''); setError(''); setFile(null); model.release();
        }}>{manual ? 'Voltar ao download direto' : 'Já tenho o arquivo .litertlm'}</button>}
      {browser && cache?.cached && !ready &&
        <button className="button-quiet" disabled={blocked || deleting} onClick={forget}>Remover do navegador · 4,69 GB</button>}
    </>}
    {(error || failure) && <p role="alert" className="feedback-error">{error || failure}</p>}
  </div>;
}
