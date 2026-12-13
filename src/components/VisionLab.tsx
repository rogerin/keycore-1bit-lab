import { useEffect, useState } from 'react';
import { readFrames, readPhoto } from '../lib/media';
import { MAX_FRAMES, VISION_MODELS, type Frame, type FrameResult, type VisionEvent, type VisionRequest, type VisionTask } from '../lib/vision';
import { type ExperimentProps, runWorker, useExperiment } from './useExperiment';

function Preview({ file, video }: { file: File; video: boolean }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (!src) return null;
  return video ? <video src={src} controls playsInline preload="metadata" aria-label="Prévia do vídeo local" />
    : <img src={src} alt="Prévia da imagem local" />;
}

const percent = (score: number) => Math.round(score * 1000) / 10 + '%';
const timestamp = (time: number) => time.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' s';

export default function VisionLab(props: ExperimentProps & { video: boolean; insert: (text: string) => void }) {
  const { video } = props;
  const { run, running, stop } = useExperiment(props);
  const [file, setFile] = useState<File | null>(null);
  const [task, setTask] = useState<VisionTask>('detect');
  const [threshold, setThreshold] = useState(0.5);
  const [economy, setEconomy] = useState(video);
  const [count, setCount] = useState(4);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [frames, setFrames] = useState<Frame[]>([]);
  const [results, setResults] = useState<FrameResult[]>([]);
  const [index, setIndex] = useState(0);
  const spec = VISION_MODELS[task];
  const frame = frames[index];
  const current = results[index];
  const complete = !running && frames.length > 0 && frames.length === results.length && !error;
  function reset() {
    setResults([]); setFrames([]); setIndex(0); setStatus(''); setError('');
  }
  function choose(selected: File | null) {
    reset();
    setFile(null);
    if (!selected) return;
    if (!selected.size || selected.size > (video ? 100 : 12) * 2 ** 20 ||
        !(video ? selected.type.startsWith('video/') : ['image/jpeg', 'image/png', 'image/webp'].includes(selected.type))) {
      setError('Confira o formato e o limite de tamanho do arquivo.');
      return;
    }
    setFile(selected);
  }
  function analyze() {
    if (!file) return;
    reset();
    void run(async signal => {
      setStatus(video ? 'Extraindo os quadros no aparelho…' : 'Preparando a imagem…');
      const source = video ? await readFrames(file, count, signal) : [await readPhoto(file)];
      signal.throwIfAborted();
      setFrames(source);
      setStatus(`Preparando ${spec.name}…`);
      const start = performance.now();
      await runWorker<VisionEvent>(new Worker(new URL('../worker/vision.worker.ts', import.meta.url), { type: 'module' }),
        { frames: source, task, threshold, economy } satisfies VisionRequest, signal, event => {
          if (event.type === 'progress') setStatus(event.message);
          if (event.type === 'frame') setResults(previous => [...previous, event.result]);
          return event.type === 'complete';
        }, 'O modelo de visão não concluiu a análise. Confira a conexão com o Hugging Face, o suporte a WASM e a memória disponível.');
      if (!signal.aborted) setStatus(`Concluído em ${timestamp((performance.now() - start) / 1000)}, incluindo a carga do modelo.`);
    }, message => { setStatus(''); setError(message); });
  }
  function insert() {
    const lines = results.map(({ predictions }, i) => {
      const labels = predictions.map(p => `${p.label} (${percent(p.score)})`).join(', ');
      return (video ? timestamp(frames[i].seconds) + ' · ' : '') + (labels || 'Nenhuma detecção acima do limiar');
    });
    props.insert(`Resuma em português os resultados de ${spec.name} para ${video ? 'quadros isolados de um vídeo' : 'uma imagem'}. Use somente os rótulos abaixo e destaque as incertezas.\n${lines.join('\n')}`);
  }
  return <section className="experiment" aria-labelledby="vision-title">
    <div className="section-heading">
      <div><span className="section-index">VISÃO COMPUTACIONAL / CPU LOCAL</span>
        <h2 id="vision-title">{video ? 'O que aparece ao longo do vídeo?' : 'O que há na imagem?'}</h2></div>
      <a className="model-source" href={`https://huggingface.co/${spec.id}/tree/${spec.revision}`} target="_blank" rel="noreferrer">Modelo ↗</a>
    </div>
    <p className="catalog-intro">{video ? 'O navegador analisa quadros em intervalos regulares. A amostra pode perder eventos e não interpreta movimento ou áudio.' : 'Localize objetos com caixas ou compare as três classes mais prováveis para a foto inteira.'} O arquivo permanece no aparelho.</p>
    <div className="experiment-grid">
      <div className="panel settings">
        <fieldset disabled={running}>
          <legend>Preparar análise</legend>
          <label>{video ? 'Vídeo de até 2 min e 100 MiB' : 'JPEG, PNG ou WebP de até 12 MiB'}
            <input type="file" accept={video ? 'video/*' : 'image/jpeg,image/png,image/webp'} onChange={e => choose(e.target.files?.[0] ?? null)} />
          </label>
          <label>Modelo de visão
            <select value={task} onChange={e => { reset(); setTask(e.target.value as VisionTask); }}>
              <option value="detect">YOLOS Tiny · Detectar objetos</option>
              <option value="classify">ResNet-18 · Classificar a cena</option>
            </select>
          </label>
          <p>~{spec.mb} MB de pesos quantizados · CPU / WASM · 1 thread. O primeiro uso também baixa o runtime.</p>
          {video && <label>Quadros por vídeo · {count}
            <input type="range" min="1" max={MAX_FRAMES} value={count} onChange={e => { reset(); setCount(e.target.valueAsNumber); }} />
          </label>}
          {task === 'detect' && <label>Resolução do detector
            <select value={economy ? 'eco' : 'full'} onChange={e => { reset(); setEconomy(e.target.value === 'eco'); }}>
              <option value="eco">Econômica · Até 512 px no lado maior</option>
              <option value="full">Original do modelo · Até 1.333 px</option>
            </select>
            <p>O modo econômico reduz o trabalho da CPU e pode perder objetos pequenos.</p>
          </label>}
          {task === 'detect' && <label>Confiança mínima · {percent(threshold)}
            <input type="range" min="0.1" max="0.95" step="0.05" value={threshold} onChange={e => { reset(); setThreshold(e.target.valueAsNumber); }} />
          </label>}
        </fieldset>
        {props.generatorLoaded && <p>A análise libera o modelo de conversa da memória e mantém o histórico.</p>}
        {props.blocked && !running && <p>Aguarde a operação em curso no laboratório de texto.</p>}
        {running ? <button className="button-outline" onClick={() => { stop(); reset(); setStatus('Análise cancelada.'); }}>Cancelar análise</button>
          : <button className="catalog-load" disabled={!file || props.blocked} onClick={analyze}>{video ? 'Analisar vídeo' : 'Analisar imagem'}</button>}
        <p role="status" className={error ? 'feedback-error' : ''}>{error || status || 'O download começa ao iniciar a análise.'}</p>
        {complete && <button className="button-outline" onClick={insert}>Levar rótulos ao chat de texto ↗</button>}
      </div>
      <div className="panel settings vision-panel">
        <h3>{frame ? (video ? `Quadro ${index + 1} · ${timestamp(frame.seconds)}` : 'Imagem analisada') : 'Prévia local'}</h3>
        {!file ? <div className="empty-preview">
          <svg viewBox="0 0 96 72" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M6 21V6h16M74 6h16v15M6 51v15h16M74 66h16V51" />
            {video ? <path d="M40 23v26l22-13z" /> : <><circle cx="36" cy="27" r="5"/><path d="m19 52 15-11 8 6 16-17 18 22H19Z" /></>}
          </svg>
          <p>{video ? 'Escolha um vídeo para visualizar os quadros.' : 'Escolha uma foto para começar.'}</p>
        </div> : !frame ? <Preview file={file} video={video} /> : <>
          <div className="viewfinder" style={{ maxWidth: 360 * frame.width / frame.height }}>
            <img src={frame.preview} alt={`Quadro ${index + 1} do arquivo local`} />
            {current?.predictions.map(({ box }, i) => box && <span className="bounding-box" key={i} aria-hidden="true"
              style={{ left: percent(box.xmin), top: percent(box.ymin), width: percent(box.xmax - box.xmin), height: percent(box.ymax - box.ymin) }}><b>{i + 1}</b></span>)}
          </div>
          {video && <div className="film-strip" role="group" aria-label="Quadros amostrados">
            {frames.map((f, i) => <button key={i} aria-pressed={i === index} onClick={() => setIndex(i)}>
              <img src={f.preview} alt={`Quadro ${i + 1}`} />{timestamp(f.seconds)}
            </button>)}
          </div>}
          {current && <>
            <p>{spec.name} · {Math.round(current.inferenceMs)} ms neste quadro · Rótulos originais em inglês</p>
            {current.predictions.length === 0 ? <p>Nenhum objeto atingiu o limiar. Ajuste a confiança mínima e repita a análise.</p>
              : <ol className="predictions">{current.predictions.map((p, i) => <li key={i}><span>{p.label}</span>
                <meter min={0} max={1} value={p.score} aria-label={p.label} /><b>{percent(p.score)}</b>
              </li>)}</ol>}
            <p>{task === 'detect' ? 'Até 12 detecções por quadro.' : 'Três classes por quadro.'} A pontuação indica a confiança do modelo e pode estar errada.</p>
          </>}
        </>}
      </div>
    </div>
  </section>;
}
