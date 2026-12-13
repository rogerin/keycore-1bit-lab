import { hasOllamaModel, LOCAL_API, MED_MODELS, type Variant } from './medicine.ts';

export type LoadStep = { status: string; loaded?: number; total?: number };

// The local server reports NDJSON per layer, not an aggregate percentage.
export async function readPull(stream: ReadableStream<Uint8Array<ArrayBuffer>>, report: (step: LoadStep) => void) {
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
  let pending = '';
  let success = false;
  function consume(line: string) {
    if (!line.trim()) return;
    let entry;
    try { entry = JSON.parse(line); } catch { throw new Error('Resposta inválida do Ollama.'); }
    if (!entry || entry.error) throw new Error('O Ollama não conseguiu baixar o modelo. Confira a versão, a rede e o espaço disponível.');
    if (entry.status === 'success') success = true;
    else if (Number.isSafeInteger(entry.total) && entry.total > 0 && Number.isSafeInteger(entry.completed)) {
      report({ status: 'Baixando camada no Ollama…', loaded: entry.completed, total: entry.total });
    } else report({ status: 'Preparando arquivos no Ollama…' });
  }
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (pending + value).split('\n');
      pending = lines.pop()!;
      if (pending.length > 65536) throw new Error('Resposta inválida do Ollama.');
      lines.forEach(consume);
    }
    consume(pending);
    if (!success) throw new Error('Download interrompido. Tente novamente para continuar no Ollama.');
  } finally { await reader.cancel().catch(() => {}); }
}

export async function loadOllama(variant: Variant, signal: AbortSignal, report: (step: LoadStep) => void, request = fetch) {
  signal.throwIfAborted();
  const model = MED_MODELS[variant].ollama;
  const local = async (route: 'pull' | 'generate', body: object) => {
    signal.throwIfAborted();
    const response = await request(new URL('/api/' + route, LOCAL_API), {
      method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
      redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      body: JSON.stringify({ model, ...body }),
    }).catch(() => { throw new Error('Sem conexão. Confira o Ollama e as permissões de acesso local.'); });
    if (!response.ok) throw new Error('Ollama HTTP ' + response.status + '. Confira a versão, a origem e a memória disponível.');
    return response;
  };
  report({ status: 'Verificando a instalação local…' });
  if (!await hasOllamaModel(variant, AbortSignal.any([signal, AbortSignal.timeout(10000)]), request)) {
    report({ status: 'Iniciando o download no Ollama…' });
    const response = await local('pull', { stream: true });
    if (!response.body) throw new Error('Ollama não informou o progresso.');
    await readPull(response.body, report);
  }
  report({ status: 'Carregando o modelo na memória…' });
  const response = await local('generate', { prompt: '', stream: false, keep_alive: '5m' });
  const info = await response.json().catch(() => null);
  if (!info?.done || info.error) throw new Error('O Ollama não confirmou o carregamento.');
}
