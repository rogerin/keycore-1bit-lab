import { useEffect, useRef, useState } from 'react';

export type ExperimentProps = {
  blocked: boolean;
  generatorLoaded: boolean;
  onStart: () => boolean;
  onEnd: () => void;
};

// Single owner for model memory. Switching tabs cancels decoding, model
// loading and fetches. A stale promise cannot end the next operation.
export function useExperiment({ onStart, onEnd }: ExperimentProps) {
  const current = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);

  function stop() {
    if (!current.current) return;
    current.current.abort();
    current.current = null;
    setRunning(false);
    onEnd();
  }
  useEffect(() => () => stop(), []);

  async function run(work: (signal: AbortSignal) => Promise<void>, fail: (message: string) => void) {
    if (current.current || !onStart()) {
      fail('Aguarde a operação em andamento.');
      return;
    }
    const job = new AbortController();
    current.current = job;
    setRunning(true);
    try { await work(job.signal); }
    catch (error) {
      if (!job.signal.aborted) fail(error instanceof Error ? error.message : 'A operação falhou.');
    } finally { if (current.current === job) stop(); }
  }
  return { run, running, stop };
}

export function runWorker<T>(worker: Worker, data: unknown, signal: AbortSignal, onEvent: (event: T) => boolean, failure: string) {
  return new Promise<void>((resolve, reject) => {
    const abort = () => { worker.terminate(); reject(signal.reason); };
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    worker.onerror = () => reject(new Error(failure));
    worker.onmessage = ({ data }) => {
      if (signal.aborted) return;
      if (data.type === 'error') reject(new Error(failure));
      else if (onEvent(data)) resolve();
    };
    worker.postMessage(data);
  }).finally(() => worker.terminate());
}
