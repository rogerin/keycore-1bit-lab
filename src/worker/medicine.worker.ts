import { Backend, Engine, loadLiteRtLm } from '@litert-lm/core';
import type { BrowserEvent, BrowserRequest, MedicalAnswer } from '../lib/medicine';

const send = (message: BrowserEvent) => self.postMessage(message);

async function generate({ assets, file, prompt, system, image }: BrowserRequest): Promise<MedicalAnswer> {
  send({ type: 'status', status: 'Preparando o LiteRT-LM no navegador…' });
  await loadLiteRtLm(assets);
  send({ type: 'status', status: 'Lendo o E4B do disco e preparando a GPU…' });
  const engine = await Engine.create({
    model: file,
    backend: Backend.GPU,
    visionBackend: image ? Backend.GPU : undefined,
    mainExecutorSettings: { maxNumTokens: 4096, maxNumImages: image ? 1 : 0 },
  });
  try {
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
      if (!text?.trim()) throw new Error('Empty answer');
      return { text: text.trim(), truncated: answer.finish_reason === 'max_tokens' };
    } finally { await conversation.delete(); }
  } finally { await engine.delete(); }
}

self.addEventListener('message', ({ data }: MessageEvent<BrowserRequest>) => {
  void generate(data).then(answer => send({ type: 'answer', answer })).catch(() => send({ type: 'error' }));
}, { once: true });
