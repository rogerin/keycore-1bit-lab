import { useEffect, useRef, useState } from 'react';
import { DOCUMENT_LIMIT, MAX_AUDIO_BYTES, QUESTION_LIMIT, SPECIALISTS } from '../lib/local-tools';
import type { SpecialistEvent, SpecialistKind, SpecialistRequest } from '../lib/local-tools';
import { readAudio } from '../lib/read-audio';

type Props = {
  blocked: boolean;
  generatorLoaded: boolean;
  onStart: () => boolean;
  onEnd: () => void;
  insert: (text: string) => void;
};

export default function LocalTools({ blocked, generatorLoaded, onStart, onEnd, insert }: Props) {
  const [kind, setKind] = useState<SpecialistKind>('search');
  const [document, setDocument] = useState('');
  const [query, setQuery] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<Extract<SpecialistEvent, { type: 'matches' | 'transcript' }> | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const holdsSession = useRef(false);
  const jobRef = useRef<AbortController | null>(null);
  useEffect(() => () => { jobRef.current?.abort(); workerRef.current?.terminate(); }, []);
  const spec = SPECIALISTS[kind];

  function clearResult() { setResult(null); setStatus(''); }
  function finish() {
    jobRef.current?.abort(); jobRef.current = null;
    workerRef.current?.terminate(); workerRef.current = null;
    setBusy(false);
    if (holdsSession.current) { holdsSession.current = false; onEnd(); }
  }
  async function run() {
    if (jobRef.current || blocked) return;
    const job = new AbortController();
    jobRef.current = job;
    clearResult(); setBusy(true);
    try {
      let request: SpecialistRequest;
      if (kind === 'speech') {
        if (!file) throw new Error('Escolha um arquivo de áudio.');
        setStatus('Preparando o áudio neste aparelho…');
        request = { kind, audio: await readAudio(file, job.signal) };
      } else { request = { kind, document, query }; }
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
      setStatus(`Carregando ${spec.name} do cache ou da rede…`);
      worker.postMessage(request, request.kind === 'speech' ? [request.audio.buffer] : []);
    } catch (error) {
      if (job.signal.aborted) return;
      setStatus(error instanceof Error ? error.message : 'Não foi possível iniciar a ferramenta.'); finish();
    }
  }
  return <details className="local-tools panel" id="ferramentas">
    <summary>Ferramentas para documentos e áudio</summary>
    <div className="tools-content">
      <div className="segmented" role="group" aria-label="Escolher ferramenta">
        <button type="button" disabled={busy} aria-pressed={kind === 'search'} className={kind === 'search' ? 'selected' : ''} onClick={() => { if (kind !== 'search') { setKind('search'); setFile(null); clearResult(); } }}>Buscar em documento</button>
        <button type="button" disabled={busy} aria-pressed={kind === 'speech'} className={kind === 'speech' ? 'selected' : ''} onClick={() => { if (kind !== 'speech') { setKind('speech'); clearResult(); } }}>Transcrever áudio</button>
      </div>
      <p>{kind === 'search' ? 'Cole um documento e faça uma pergunta. O E5 encontra até três trechos relacionados e mostra o parágrafo de origem.' : 'Transcrição experimental com Whisper. Escolha um áudio em português de até 30 segundos e 8 MiB. Confira nomes, números e datas no texto reconhecido.'}</p>
      <form onSubmit={event => { event.preventDefault(); void run(); }}>
        {kind === 'search' ? <>
          <label htmlFor="source-document">Documento <small>Até 24.000 caracteres</small></label>
          <textarea id="source-document" rows={4} value={document} disabled={busy} onChange={e => { setDocument(e.target.value); clearResult(); }} required />
          <label htmlFor="source-question">Pergunta sobre o documento</label>
          <input id="source-question" value={query} disabled={busy} onChange={e => { setQuery(e.target.value); clearResult(); }} required />
        </> : <>
          <label htmlFor="source-audio">Arquivo de áudio <small>WAV, MP3 ou formato compatível com seu navegador</small></label>
          <input id="source-audio" type="file" accept="audio/*" disabled={busy} onChange={e => { setFile(e.target.files?.[0] ?? null); clearResult(); }} />
        </>}
        <p className="tool-source"><a href={`https://huggingface.co/${spec.id}/tree/${spec.revision}`} target="_blank" rel="noreferrer">{spec.name}</a> · Primeiro uso ≈ {spec.downloadMB} MB · Execução local na CPU. O conteúdo fica neste aparelho.</p>
        {generatorLoaded && <p>Ao iniciar, o modelo de conversa será liberado. Seu histórico e rascunho ficam nesta sessão.</p>}
        {kind === 'speech' && file && (!file.size || file.size > MAX_AUDIO_BYTES) && <p role="status">Escolha um arquivo de áudio com conteúdo e até 8 MiB.</p>}
        {blocked && <p>Aguarde a operação do modelo de conversa.</p>}
        {kind === 'search' && (document.length > DOCUMENT_LIMIT || query.length > QUESTION_LIMIT) && <p role="status">Use até 24.000 caracteres no documento e 512 na pergunta.</p>}
        {busy ? <button type="button" className="button-outline" onClick={event => { event.preventDefault(); finish(); setStatus('Operação cancelada.'); }}>Cancelar ferramenta</button>
          : <button type="submit" className="button-outline" disabled={blocked || (kind === 'search' ? !document.trim() || !query.trim() || document.length > DOCUMENT_LIMIT || query.length > QUESTION_LIMIT : !file || !file.size || file.size > MAX_AUDIO_BYTES)}>{kind === 'search' ? 'Buscar trechos' : 'Transcrever em português'}</button>}
      </form>
      <p role="status" className="tool-status">{status}</p>
      {result?.type === 'matches' && <ol className="tool-matches">{result.matches.map((match, index) => <li key={index}>
        <strong>Parágrafo {match.paragraph}</strong><blockquote>{match.text}</blockquote>
        <button type="button" className="button-quiet" disabled={blocked} onClick={() => insert(`${query.trim()}\n\nTrecho do documento (parágrafo ${match.paragraph}):\n${match.text}`)}>Inserir pergunta e trecho na mensagem</button>
      </li>)}</ol>}
      {result?.type === 'transcript' && <div className="tool-transcript">
        <label htmlFor="tool-transcript">Transcrição editável</label>
        <textarea id="tool-transcript" rows={3} value={result.text} onChange={e => setResult({ ...result, text: e.target.value })} />
        <button type="button" className="button-quiet" disabled={blocked || !result.text.trim()} onClick={() => insert(result.text.trim())}>Inserir transcrição na mensagem</button>
      </div>}
    </div>
  </details>;
}
