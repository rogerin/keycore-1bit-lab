import type { gatewayConfig } from './live-metrics.ts';

export type Gateway = ReturnType<typeof gatewayConfig>;

export async function localSdp(peer: RTCPeerConnection, description: RTCSessionDescriptionInit, signal: AbortSignal) {
  await peer.setLocalDescription(description);
  signal.throwIfAborted();
  if (peer.iceGatheringState !== 'complete') {
    await new Promise<void>((resolve, reject) => {
      const done = (error?: Error) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
        peer.removeEventListener('icegatheringstatechange', check);
        if (error) reject(error); else resolve();
      };
      const cancel = () => done(signal.reason);
      const check = () => { if (peer.iceGatheringState === 'complete') done(); };
      const timer = setTimeout(() => done(new Error('Tempo esgotado ao negociar a rede WebRTC.')), 10000);
      peer.addEventListener('icegatheringstatechange', check);
      signal.addEventListener('abort', cancel);
      check();
    });
  }
  const sdp = peer.localDescription?.sdp;
  if (!sdp) throw new Error('O navegador não gerou a descrição WebRTC.');
  return sdp;
}

export async function exchange(gateway: Gateway, sdp: string, signal: AbortSignal) {
  const options: RequestInit & { targetAddressSpace?: 'loopback' } = {
    method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + gateway.token },
    body: JSON.stringify({ sdp }), signal,
  };
  if (gateway.local) {
    options.targetAddressSpace = 'loopback';
    try { new Request(gateway.url, options); } catch { delete options.targetAddressSpace; }
  }
  let response: Response;
  try { response = await fetch(gateway.url, options); }
  catch {
    throw new Error(gateway.local
      ? 'Não foi possível acessar o servidor local. Inicie o script neste computador e permita o acesso à rede local ou abra o laboratório em localhost.'
      : 'Confira o endereço HTTPS, a conexão e a origem permitida no servidor.');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const message = typeof result?.error === 'string' && result.error.length < 180 ? result.error : '';
    throw new Error(message || 'Falha no servidor de sessão (HTTP ' + response.status + ').');
  }
  if (typeof result?.sdp !== 'string' || !result.sdp.startsWith('v=0')) throw new Error('Resposta WebRTC inválida.');
  return result.sdp as string;
}

// Two peers in this tab, no signaling server, no Internet ICE servers.
// The example lines and timestamps are scripted. Transport and media are real.
const script: [number, 'input' | 'output', string][] = [
  [0.5, 'input', 'Quero testar uma placa. O que preciso mostrar?'],
  [3.6, 'output', 'Mostre a placa inteira e depois aproxime a câmera da etiqueta.'],
  [8.1, 'input', 'E se eu quiser mostrar um erro no código?'],
  [11.2, 'output', 'Use Tela e selecione só a janela do editor. Oculte chaves e dados pessoais.'],
  [17.2, 'input', 'Posso desligar o vídeo e continuar falando?'],
  [20.3, 'output', 'Sim. Desative a câmera ou a tela. A conversa continua por áudio.'],
];

export function runExample(send: (event: object) => void, signal: AbortSignal) {
  const timers: number[] = [];
  const later = (run: () => void, ms: number) => timers.push(window.setTimeout(run, ms));
  const speech = window.speechSynthesis;
  let speaking = false;
  const clear = () => {
    timers.forEach(id => clearTimeout(id));
    if (speaking) speech?.cancel();
  };
  signal.addEventListener('abort', clear, { once: true });
  send({ type: 'session.started' });
  const at = performance.now();
  const close = () => {
    clear();
    send({ type: 'session.closed', usage: { seconds: (performance.now() - at) / 1000 } });
  };
  for (const [offset, side, text] of script) {
    if (side === 'output') later(() => {
      const voice = speech?.getVoices().find(v => v.localService && /^pt[-_]BR$/i.test(v.lang));
      if (!voice) return;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      speaking = true;
      speech.speak(utterance);
    }, offset * 1000);
    const phrases = text.match(/\s*\S+/g) ?? [];
    phrases.forEach((delta, index) => {
      const ms = offset * 1000 + index * 180;
      later(() => send({ type: 'session.' + side + '_transcript.delta', delta, start_ms: ms, end_ms: ms + 175 }), ms);
    });
  }
  later(close, 30000);
  return close;
}

export async function exampleAnswer(peer: RTCPeerConnection, sdp: string, signal: AbortSignal) {
  peer.ondatachannel = ({ channel }) => {
    const start = () => {
      if (signal.aborted) return;
      const close = runExample(event => {
        if (channel.readyState === 'open') channel.send(JSON.stringify(event));
      }, signal);
      channel.onmessage = ({ data }) => { if (JSON.parse(data).type === 'session.close') close(); };
    };
    if (channel.readyState === 'open') start();
    else channel.onopen = start;
  };
  await peer.setRemoteDescription({ type: 'offer', sdp });
  return localSdp(peer, await peer.createAnswer(), signal);
}
