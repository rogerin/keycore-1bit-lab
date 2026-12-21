import { useEffect, useRef, useState } from 'react';
import TextWorker from '../worker/inference.worker.ts?worker';
import { DEFAULT_MAX_NEW_TOKENS } from '../lib/context-limits';
import { getModel, type ModelKey } from '../lib/models';
import { needsReview, planReply, reviewReply, type ReplyPlan } from '../lib/korino-response';
import type { Metrics, RunResult, WorkerCommand, WorkerEvent } from '../types';
import type { ExperimentProps } from './useExperiment';

type Ready = Extract<WorkerEvent, {type: 'ready'}>;
export type Turn = {
  plan: ReplyPlan;
  model: RunResult['model'];
  requestId: string;
  generation?: RunResult['generation'];
  raw?: string;
  source?: string;
  warning?: string;
  question: string;
  answer: string;
  pending: boolean;
  stopped?: boolean;
  metrics?: Metrics;
};

type Session = {
  worker: Worker;
  unlock: () => void;
  ready?: Ready;
  requestId?: string;
  stopping?: boolean;
};

const idle = 'Escolha um modelo para conversar neste aparelho.';
const crash = 'O navegador interrompeu o motor local. Confira a memória disponível e carregue o modelo de novo.';

export function useKorinoChat(props: ExperimentProps) {
  const session = useRef<Session | null>(null);
  const sequence = useRef(0);
  const [key, setKey] = useState<ModelKey>('qwen3-0.6b');
  const [stage, setStage] = useState<'idle' | 'loading' | 'ready' | 'generating'>('idle');
  const [status, setStatus] = useState(idle);
  const [error, setError] = useState('');
  const [assisted, setAssisted] = useState(true);
  const [items, setItems] = useState<Turn[]>([]);

  function close() {
    const current = session.current;
    if (!current) return;
    session.current = null;
    current.worker.terminate();
    current.unlock();
  }
  useEffect(() => close, []);

  function updateTurn(change: (turn: Turn) => Turn) {
    setItems(previous => previous.map(turn => turn.pending ? change(turn) : turn));
  }

  function release() {
    close();
    setStage('idle');
    setStatus(idle);
    setError('');
    updateTurn(turn => ({ ...turn, pending: false, stopped: true }));
  }

  function select(next: ModelKey) {
    if (next === key) return;
    release();
    setItems([]);
    setKey(next);
  }

  // Input validation leaves the model usable. A failed runtime must be replaced.
  function fail(message: string, fatal = true) {
    const current = session.current;
    if (fatal || !current?.ready) release();
    else {
      current.requestId = undefined;
      setStage('ready');
      setStatus('Modelo pronto. Tente outra pergunta.');
      updateTurn(turn => ({ ...turn, pending: false, stopped: true }));
    }
    setError(message);
  }

  function send(command: WorkerCommand) {
    try { session.current?.worker.postMessage(command); }
    catch { fail(crash); }
  }

  function load() {
    if (session.current) return;
    if (props.blocked || !props.onStart()) {
      setError('Aguarde o fim da operação em andamento.');
      return;
    }
    let worker: Worker;
    try { worker = new TextWorker(); }
    catch { props.onEnd(); fail(crash); return; }
    const current: Session = { worker, unlock: props.onEnd };
    session.current = current;
    setStage('loading');
    setError('');
    setStatus('Verificando o WebGPU…');
    worker.onerror = worker.onmessageerror = () => {
      if (session.current === current) fail(crash);
    };
    worker.onmessage = ({ data }: MessageEvent<WorkerEvent>) => {
      if (session.current !== current) return;
      if ('requestId' in data && data.requestId && data.requestId !== current.requestId) return;
      if ('modelKey' in data && data.modelKey && data.modelKey !== key) return;
      switch (data.type) {
        case 'capability':
          if (!data.supported) fail(data.reason || 'WebGPU indisponível neste navegador.');
          break;
        case 'progress':
          if (!current.ready) {
            const progress = data.total > 0 ? Math.min(100, Math.floor(data.loaded * 100 / data.total)) + '%'
              : Math.round(data.loaded / 1e6) + ' MB';
            setStatus(`Carregando ${getModel(key).name} · ${progress}`);
          }
          break;
        case 'phase':
          if (data.detail && data.phase !== 'error' && !current.stopping) setStatus(data.detail);
          break;
        case 'ready':
          current.ready = data;
          setStage('ready');
          setStatus(`${getModel(key).name} pronto.`);
          break;
        case 'text':
          // A draft can contain incorrect numbers or malformed JSON. Show it only
          // in the raw trace after review. Ordinary responses still stream.
          updateTurn(turn => needsReview(turn.plan) ? turn : { ...turn, answer: turn.answer + data.textDelta });
          break;
        case 'complete': {
          current.requestId = undefined;
          current.stopping = false;
          setStage('ready');
          const empty = !data.text.trim();
          if (empty && !data.stopped) setError('O modelo não gerou texto. Tente reformular a pergunta.');
          setStatus(data.stopped ? 'Resposta interrompida.' : 'Modelo pronto.');
          updateTurn(turn => {
            const stopped = data.stopped || empty;
            const result = stopped ? { answer: data.text } : reviewReply(turn.plan, data.text);
            return { ...turn, ...result, raw: data.text, pending: false, stopped,
              metrics: data.metrics, generation: data.generation };
          });
          break;
        }
        case 'error':
          if (data.code === 'MODEL_LOAD_FAILED') fail('Falha ao carregar o modelo. Confira a conexão e a memória disponível e tente de novo.');
          else fail(data.message, !data.requestId || data.recovery === 'reload-worker');
          break;
      }
    };
    send({ type: 'load', modelKey: key });
  }

  function ask(input: string) {
    const current = session.current;
    const question = input.trim();
    if (!question || !current?.ready || current.requestId) return;
    const plan = planReply(getModel(key), items, question, assisted);
    const { modelId: id, revision, runtimeVersion, dtype, limits } = current.ready;
    const { maxContextTokens, maxOutputTokens } = limits;
    const requestId = String(++sequence.current);
    current.requestId = requestId;
    current.stopping = false;
    setStage('generating');
    setError('');
    setStatus('Korino está pensando…');
    setItems(previous => [...previous, { question, answer: '', pending: true,
      plan, requestId, model: { key, id, revision, runtimeVersion, dtype } }]);
    // The Worker validates the entire prompt with this model's actual tokenizer.
    send({ type: 'generate', modelKey: key, requestId, messages: plan.messages, contextLimit: maxContextTokens,
      maxNewTokens: Math.min(DEFAULT_MAX_NEW_TOKENS, maxOutputTokens, Math.floor(maxContextTokens / 3)) });
  }

  function stop() {
    const current = session.current;
    if (!current?.requestId || current.stopping) return;
    current.stopping = true;
    setStatus('Interrompendo a resposta…');
    send({ type: 'stop' });
  }

  function clear() {
    if (session.current?.requestId) return;
    setItems([]);
    setError('');
    if (session.current?.ready) setStatus('Modelo pronto.');
  }

  return { key, select, load, release, assisted, setAssisted, ready: stage === 'ready' || stage === 'generating',
    loading: stage === 'loading', busy: stage === 'generating', status, error, items, ask, stop, clear };
}
