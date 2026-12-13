// Fixed loopback addresses only. Never accept a host or arbitrary port from a link.
export type OllamaPort = 11434 | 11435;
export const OLLAMA_ORIGIN = 'http://127.0.0.1:11434';
export const CHAT_ROUTE = '/v1/chat/completions';
export const LOCAL_API = OLLAMA_ORIGIN + CHAT_ROUTE;
type OllamaRoute = '/v1/models' | '/api/pull' | '/api/generate' | typeof CHAT_ROUTE;

export function ollamaPort(value: string | null): OllamaPort {
  return value === '11435' ? 11435 : 11434;
}

export function ollamaOrigin(port?: OllamaPort) {
  return port === 11435 ? 'http://127.0.0.1:11435' : OLLAMA_ORIGIN;
}

type LocalOptions = RequestInit & { targetAddressSpace?: 'loopback' };
function loopbackOptions(): LocalOptions {
  const options: LocalOptions = { targetAddressSpace: 'loopback' };
  // Some implementations recognize the field but reject the newer enum.
  // Detect this without sending a request. Never retry a POST automatically.
  try { new Request(OLLAMA_ORIGIN, options); return options; }
  catch { return {}; }
}

async function permission(): Promise<PermissionState | 'unknown'> {
  // Older Chrome releases use one permission for LAN and loopback.
  for (const name of ['loopback-network', 'local-network-access']) {
    try {
      const result = await navigator.permissions.query({ name } as PermissionDescriptor);
      return result.state;
    } catch { /* Unsupported permission name or Permissions API. */ }
  }
  return 'unknown';
}

// After a failed catalog GET, a bodyless HEAD can distinguish a responding
// port from a completely unreachable one. An opaque response has no readable
// status or data and is never proof of an Ollama connection.
async function portResponded(origin: string, signal: AbortSignal, request: typeof fetch) {
  try {
    const response = await request(new URL('/', origin), {
      ...loopbackOptions(), method: 'HEAD', mode: 'no-cors', credentials: 'omit',
      redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(2500)]),
    });
    return response.type === 'opaque';
  } catch { return false; }
}

export async function requestOllama(route: OllamaRoute, signal: AbortSignal, request = fetch,
  { body, port = 11434 }: { body?: string; port?: OllamaPort } = {}) {
  signal.throwIfAborted();
  const origin = ollamaOrigin(port);
  const url = route === CHAT_ROUTE ? origin + CHAT_ROUTE : new URL(route, origin);
  const options: LocalOptions = {
    ...loopbackOptions(), mode: 'cors', credentials: 'omit', redirect: 'error',
    cache: 'no-store', referrerPolicy: 'no-referrer', signal,
    ...(body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }),
  };
  let response: Response;
  try {
    response = await request(url, options);
  } catch {
    if (signal.aborted && signal.reason?.name === 'TimeoutError')
      throw new Error('O Ollama não respondeu a tempo. Confira o aplicativo e a solicitação de permissão no navegador.');
    signal.throwIfAborted();
    const access = await permission();
    signal.throwIfAborted();
    if (access === 'denied')
      throw new Error('O navegador bloqueou a conexão local. Nas permissões deste site, permita o acesso a este computador ou à rede local e teste novamente.');
    if (access === 'prompt')
      throw new Error('A permissão de acesso local está pendente. Abra o site em uma aba do navegador, teste a conexão e clique em Permitir.');
    if (route === '/v1/models' && body === undefined) {
      const reached = await portResponded(origin, signal, request);
      signal.throwIfAborted();
      if (reached) throw new Error(`A porta ${port} respondeu, mas o site não conseguiu ler o catálogo. Confira se o Ollama autorizou a origem em OLLAMA_ORIGINS.`);
    }
    throw new Error(`Não foi possível acessar a porta ${port}. Use Abrir API local neste computador e confira as instruções abaixo.`);
  }
  if (response.status === 403)
    throw new Error('Ollama HTTP 403. Confira se OLLAMA_ORIGINS inclui a origem deste site.');
  if (response.status === 401)
    throw new Error(`Ollama HTTP 401. Confira se a porta ${port} pertence ao Ollama local.`);
  return response;
}
