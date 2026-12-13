import { useEffect, useRef, useState } from 'react';
import { hasOllamaModel, type BrowserEvent, type BrowserRequest, type MedicalAnswer, type Variant } from '../lib/medicine';
import { BUNDLE, type ModelSource } from '../lib/medgemma-cache';
import { loadOllama, type LoadStep } from '../lib/ollama-load';
import type { OllamaPort } from '../lib/ollama-connection';
import type { useExperiment } from './useExperiment';

type Run = ReturnType<typeof useExperiment>['run'];

export function useMedicalModel(run: Run, port: OllamaPort) {
  const worker = useRef<Worker | null>(null);
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<LoadStep | null>(null);
  const [failure, setFailure] = useState('');
  const [cacheVersion, setCacheVersion] = useState(0);
  const probe = useRef<AbortController | null>(null);
  const [connection, setConnection] = useState<'idle' | 'checking' | 'installed' | 'missing'>('idle');
  useEffect(() => () => { worker.current?.terminate(); probe.current?.abort(); }, []);

  function release() {
    probe.current?.abort(); probe.current = null;
    setConnection('idle');
    worker.current?.terminate();
    worker.current = null;
    setReady(false); setStep(null); setFailure('');
  }

  // The read-only probe never includes a case or evicts the text model.
  async function check(variant: Variant) {
    if (probe.current || step || ready) return;
    const job = new AbortController();
    probe.current = job;
    setConnection('checking'); setFailure('');
    try {
      const signal = AbortSignal.any([job.signal, AbortSignal.timeout(20000)]);
      const installed = await hasOllamaModel(variant, signal, fetch, port);
      if (probe.current === job) setConnection(installed ? 'installed' : 'missing');
    } catch (error) {
      if (probe.current === job) {
        setConnection('idle');
        setFailure(error instanceof Error ? error.message : 'Não foi possível consultar o Ollama.');
      }
    } finally { if (probe.current === job) probe.current = null; }
  }

  function exchange(request: BrowserRequest, signal: AbortSignal, status: (value: string) => void) {
    return new Promise<MedicalAnswer | undefined>((resolve, reject) => {
      signal.throwIfAborted();
      const current = worker.current;
      if (!current) return reject(new Error('Carregue o E4B antes de executar o teste.'));
      const abort = () => fail(signal.reason);
      const crash = () => fail(new Error('O motor foi interrompido. Confira a memória disponível e recarregue o E4B.'));
      const cleanup = () => {
        signal.removeEventListener('abort', abort);
        current.onmessage = null;
        current.onerror = current.onmessageerror = () => {
          if (current === worker.current) { release(); setFailure('O motor parou. Recarregue o modelo.'); }
        };
      };
      function fail(reason: unknown) {
        cleanup();
        if (current === worker.current) release();
        reject(reason);
      }
      signal.addEventListener('abort', abort, { once: true });
      current.onerror = current.onmessageerror = crash;
      current.onmessage = ({ data }: MessageEvent<BrowserEvent>) => {
        if (signal.aborted || current !== worker.current) return;
        switch (data.type) {
          case 'progress': setStep(prev => ({ status: prev?.status ?? '', loaded: data.loaded, total: BUNDLE.size })); break;
          case 'status': status(data.status); break;
          case 'error': fail(new Error(data.message)); break;
          case 'cached': setCacheVersion(n => n + 1); break;
          case 'ready': cleanup(); resolve(undefined); break;
          case 'answer': cleanup(); resolve(data.answer); break;
        }
      };
      try { current.postMessage(request); } catch { crash(); }
    });
  }

  function load(variant: Variant, source?: ModelSource) {
    void run(async signal => {
      release();
      setStep({ status: 'Preparando o modelo…' });
      if (source) {
        worker.current = new Worker(new URL('../worker/medicine.worker.ts', import.meta.url), { type: 'module' });
        const assets = new URL('./litert-0.20.1/', document.baseURI).href;
        await exchange({ type: 'load', source, assets }, signal, status => setStep({ status }));
      } else {
        await loadOllama(variant, signal, update => { if (!signal.aborted) setStep(update); }, fetch, port);
      }
      signal.throwIfAborted();
      setReady(true); setStep(null);
    }, message => {
      release(); setFailure(message); setCacheVersion(n => n + 1);
    });
  }
  return { ready, step, failure, release, load, exchange, cacheVersion, check, connection };
}
