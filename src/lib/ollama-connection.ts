// One loopback origin for the catalog, pull, warm-up and Chat Completions.
// Never derive the server, headers or credentials from a cloud connection.
export const OLLAMA_ORIGIN = 'http://127.0.0.1:11434';
export const CHAT_ROUTE = '/v1/chat/completions';
export const LOCAL_API = OLLAMA_ORIGIN + CHAT_ROUTE;
type OllamaRoute = '/v1/models' | '/api/pull' | '/api/generate' | typeof CHAT_ROUTE;

type LocalOptions = RequestInit & { targetAddressSpace?: 'loopback' };
function loopbackOptions(): LocalOptions {
  const options: LocalOptions = { targetAddressSpace: 'loopback' };
  // Some implementations recognize the field but reject the newer enum.
  // Detect this without sending a request. Never retry a POST automatically.
  try { new Request(OLLAMA_ORIGIN, options); return options; }
  catch { return {}; }
}

async function denied() {
  // Older Chrome releases use one permission for LAN and loopback.
  for (const name of ['loopback-network', 'local-network-access']) {
    try {
      const result = await navigator.permissions.query({ name } as PermissionDescriptor);
      return result.state === 'denied';
    } catch { /* Unsupported permission name or Permissions API. */ }
  }
  return false;
}

export async function requestOllama(route: OllamaRoute, signal: AbortSignal, request = fetch, body?: string) {
  signal.throwIfAborted();
  const url = route === CHAT_ROUTE ? LOCAL_API : new URL(route, OLLAMA_ORIGIN);
  const options: LocalOptions = {
    ...loopbackOptions(), mode: 'cors', credentials: 'omit', redirect: 'error',
    cache: 'no-store', referrerPolicy: 'no-referrer', signal,
    ...(body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }),
  };
  let response: Response;
  try {
    response = await request(url, options);
  } catch {
    if (signal.aborted) {
      if (signal.reason?.name === 'TimeoutError')
        throw new Error('O Ollama não respondeu a tempo. Confira o aplicativo e a solicitação de permissão no navegador.');
      signal.throwIfAborted();
    }
    if (await denied())
      throw new Error('O navegador bloqueou a conexão local. Nas permissões deste site, permita o acesso à rede local e teste novamente.');
    throw new Error('Sem acesso ao Ollama neste aparelho. Abra o aplicativo e teste o link Abrir API local. Se ela abrir, confira a permissão do site e a origem autorizada.');
  }
  if (response.status === 403)
    throw new Error('Ollama HTTP 403. A origem pode estar bloqueada. Use a versão local ou confira OLLAMA_ORIGINS.');
  if (response.status === 401)
    throw new Error('Ollama HTTP 401. Confira se a porta 11434 pertence ao Ollama local.');
  return response;
}
