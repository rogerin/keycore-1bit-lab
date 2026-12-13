import { Backend, Engine, loadLiteRtLm } from '@litert-lm/core';
import { acquireModel, ModelFileError } from '../lib/medgemma-download';
import type { BrowserEvent, BrowserRequest, MedicalAnswer } from '../lib/medicine';

const send = (message: BrowserEvent) => self.postMessage(message);
let engine: Engine | undefined;
let model: File;
let hasVision = false;

async function prepareEngine(vision: boolean) {
  send({ type: 'status', status: vision ? 'Ativando o encoder de imagem…' : 'Preparando o E4B na GPU…' });
  await engine?.delete();
  engine = await Engine.create({
    model, backend: Backend.GPU,
    visionBackend: vision ? Backend.GPU : undefined,
    mainExecutorSettings: { maxNumTokens: 4096, maxNumImages: vision ? 1 : 0 },
  });
  hasVision = vision;
}

async function load({ assets, source }: Extract<BrowserRequest, { type: 'load' }>) {
  send({ type: 'status', status: source.kind === 'download' ? 'Baixando e verificando o E4B…' : 'Verificando o arquivo local…' });
  model = await acquireModel(source, loaded => send({ type: 'progress', loaded }));
  if (source.kind === 'download') send({ type: 'cached' });
  send({ type: 'status', status: 'Iniciando o LiteRT-LM…' });
  // A module worker has no document.currentScript. Resolve the WASM next
  // to its versioned loader, not inside Vite's hashed /assets directory.
  Object.assign(self, { Module: { locateFile: (name: string) => new URL(name, assets).href } });
  await loadLiteRtLm(assets);
  await prepareEngine(false);
  send({ type: 'ready' });
}

async function generate({ prompt, system, image }: Extract<BrowserRequest, { type: 'generate' }>): Promise<MedicalAnswer> {
  if (!engine) throw new Error();
  if (image && !hasVision) await prepareEngine(true);
  // Keep the weights, never the case or the conversation.
  const conversation = await engine.createConversation({
    preface: { messages: [{ role: 'system', content: system }], extra_context: { enable_thinking: false } },
    sessionConfig: { maxOutputTokens: 768, samplerParams: { temperature: 0.1 } },
  });
  try {
    send({ type: 'status', status: 'Gerando o rascunho no aparelho…' });
    const answer = await conversation.sendMessage(image ? { role: 'user', content: [
      { type: 'image', data: await (await fetch(image)).blob() }, { type: 'text', text: prompt },
    ] } : prompt);
    const text = typeof answer.content === 'string' ? answer.content
      : answer.content?.map(p => p.type === 'text' ? p.text : '').join('');
    if (!text?.trim()) throw new Error();
    return { text: text.trim(), truncated: answer.finish_reason === 'max_tokens' };
  } finally { await conversation.delete(); }
}

self.addEventListener('message', async ({ data }: MessageEvent<BrowserRequest>) => {
  try {
    if (data.type === 'load') await load(data);
    else send({ type: 'answer', answer: await generate(data) });
  } catch (error) {
    send({ type: 'error', message: error instanceof ModelFileError ? error.message :
      'O LiteRT-LM não concluiu a operação. Confira a memória livre, o WebGPU e o tamanho do caso ou use o Ollama local.' });
  }
});
