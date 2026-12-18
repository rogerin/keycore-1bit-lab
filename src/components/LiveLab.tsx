import { useEffect, useRef, useState } from 'react';
import { LiveCall, initialCall } from '../lib/live-call';
import { gatewayConfig, replyGap, timeLabel } from '../lib/live-metrics';
import { LiveWave } from './LiveWave';
import './live.css';

const icons = {
  mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
  camera: 'M4 5h10q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM16 10l6-4v12l-6-4',
  screen: 'M8 17H4q-2 0-2-2V5q0-2 2-2h16q2 0 2 2v10q0 2-2 2h-4M12 19V8m-4 4 4-4 4 4M7 21h10',
  phone: 'M6 3H3q-1 0-1 2a18 18 0 0 0 17 17q2 0 2-1v-4q0-1-1-1.3l-4-1-2.7 2a15 15 0 0 1-6.1-6L9 8 7.6 4Q7.3 3 6 3Z',
  end: 'M2 16v-4c2-6 18-6 20 0v4h-5l-1-3a18 18 0 0 0-8 0l-1 3z',
  notes: 'M5 3h14q2 0 2 2v11q0 2-2 2h-9l-6 4V5q0-2 1-2ZM8 8h9M8 13h6',
  copy: 'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5q0-2-2-2H5q-2 0-2 2v8q0 2 2 2',
  check: 'm4 12 5 5 11-11',
  timer: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l4 2',
  network: 'M2 12h5l3-8 4 16 3-8h5',
  cost: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM15 8.5c-1-1.7-6-1.7-6 1.3 0 3.1 6 1.3 6 4.4 0 3-5 3-6 1.3M12 6v1.4m0 9.2V18',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m4 4v3',
  wave: 'M2 10v4M6 6v12M10 3v18M14 8v8M18 5v14M22 10v4',
};
function Glyph({ name, off, size = 19 }: { name: keyof typeof icons; off?: boolean; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]} />{off && <path d="M2 2l20 20" />}
  </svg>;
}

const guide = 'https://github.com/rogerin/keycore-1bit-lab/blob/main/docs/GPT-LIVE.md';
const local = 'http://127.0.0.1:8787';

export default function LiveLab() {
  const video = useRef<HTMLVideoElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const call = useRef<LiveCall | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const password = useRef<HTMLInputElement>(null);
  const [state, set] = useState(initialCall);
  const [demo, setDemo] = useState(true);
  const [origin, setOrigin] = useState(local);
  const [copied, setCopied] = useState('');
  const copyReset = useRef(0);
  const { phase, source, mic, lines, error } = state;
  const active = phase === 'active';
  const busy = active || phase === 'closing' || phase === 'connecting';
  const canShare = !!navigator.mediaDevices?.getDisplayMedia;
  const canCapture = !!navigator.mediaDevices?.getUserMedia;
  const status = {
    idle: 'Pronto para iniciar', connecting: 'Conectando…', active: demo ? 'Demo local' : 'Ao vivo',
    closing: 'Finalizando…', ended: 'Sessão encerrada',
  }[phase];
  useEffect(() => {
    const exit = () => { call.current?.dispose(); call.current = null; };
    window.addEventListener('pagehide', exit);
    return () => {
      window.removeEventListener('pagehide', exit);
      clearTimeout(copyReset.current);
      exit();
    };
  }, []);
  useEffect(() => {
    const el = log.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [lines]);
  function changeMode(next: boolean) {
    if (busy || next === demo) return;
    set(initialCall);
    setDemo(next);
    setCopied('');
  }
  function start() {
    if (call.current || busy) return;
    let gateway;
    try {
      if (!demo) gateway = gatewayConfig(origin.trim(), password.current!.value.trim());
    } catch (err) {
      set(s => ({ ...s, error: (err as Error).message }));
      password.current?.focus();
      return;
    }
    if (password.current) password.current.value = '';
    follow.current = true;
    setCopied('');
    const current = new LiveCall(video.current!, audio.current!, next => {
      if (call.current !== current) return;
      if (next.phase === 'ended') call.current = null;
      set(next);
    });
    call.current = current;
    void current.start(gateway);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(lines.map(l => '[' + timeLabel(l.start / 1000) + '] ' + l.who + '  ' + l.text).join('\n'));
      setCopied('Copiado');
    } catch { setCopied('Selecione o texto para copiar'); }
    clearTimeout(copyReset.current);
    copyReset.current = window.setTimeout(() => setCopied(''), 2500);
  }
  const amount = state.cost.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  const controls = [
    { key: 'mic', label: 'Microfone', on: mic, supported: canCapture, title: mic ? 'Silenciar microfone' : 'Ativar microfone' },
    { key: 'camera', label: 'Câmera', on: source === 'camera', supported: canCapture, title: source === 'camera' ? 'Parar câmera' : 'Ligar câmera' },
    { key: 'screen', label: 'Tela', on: source === 'screen', supported: canShare, title: source === 'screen' ? 'Parar de compartilhar' : 'Compartilhar tela' },
  ] as const;
  return <section className="lc" id="gpt-live" aria-labelledby="lc-title">
    <div className="lc-heading">
      <div>
        <h1 id="lc-title">GPT-Live-1.2</h1>
        <p>{demo ? 'Teste os controles em uma chamada simulada de 30 segundos.' : 'Converse em português e compartilhe sua câmera ou tela com a OpenAI.'}</p>
      </div>
      <div className="lc-selector" role="group" aria-label="Modo da sessão">
        <button disabled={busy} aria-pressed={demo} onClick={() => changeMode(true)}>Demonstração</button>
        <button disabled={busy} aria-pressed={!demo} onClick={() => changeMode(false)}>OpenAI</button>
      </div>
    </div>

    {!demo && !busy && <div className="lc-setup">
      <div>
        <h2><Glyph name="lock" size={16} /> Servidor de sessão</h2>
        <p>Na pasta do projeto, execute <code>npm run live:server</code>. Insira a chave da OpenAI só no terminal. A chamada usa créditos da API. <a href={guide} target="_blank" rel="noreferrer">Ver guia ↗</a></p>
      </div>
      <label>Endereço do servidor<input type="url" spellCheck={false} value={origin} onChange={e => setOrigin(e.target.value)} /></label>
      <label>Token do servidor<input ref={password} type="password" autoComplete="off" placeholder="Cole o token gerado no terminal"
        onKeyDown={e => { if (e.key === 'Enter') start(); }} /></label>
    </div>}
    {error && <p role="alert" className="lc-error">{error}</p>}
    <div className="lc-grid">
      <div className="lc-stage">
        <div className="lc-display">
          <video muted playsInline autoPlay ref={video} hidden={!source} aria-label="Prévia do que está sendo compartilhado" />
          <audio ref={audio} autoPlay />
          {!source && <LiveWave call={call} active={active} />}
          <div className="lc-overlay">
            <span className="lc-status" role="status"><i data-phase={phase} />{status}</span>
            <span>{source ? (source === 'camera' ? 'Câmera' : 'Tela') + (demo ? ' local' : ' em transmissão') : state.previewOnly ? 'Prévia' : 'WebRTC'}</span>
          </div>
          {state.blockedAudio && <button className="lc-listen" onClick={() => void call.current?.listen()}>Ouvir áudio</button>}
        </div>
        <div className="lc-bar">
          <div className="lc-media">
            {controls.map(c => <button key={c.key} data-live={c.key} aria-pressed={c.on}
              aria-label={c.title} title={c.supported ? c.title : 'Indisponível neste navegador'}
              disabled={!active || !c.supported || state.pending || (c.key !== 'mic' && !state.videoAccepted)}
              onClick={() => c.key === 'mic' ? void call.current?.mute() : void call.current?.share(c.key)}>
              <Glyph name={c.key} off={!c.on && c.key !== 'screen'} />{c.label}
            </button>)}
          </div>
          <button className="lc-action" data-busy={busy} disabled={phase === 'closing'}
            onClick={() => busy ? call.current?.stop() : start()}>
            <Glyph name={busy ? 'end' : 'phone'} size={18} />
            {busy ? (phase === 'connecting' ? 'Cancelar' : phase === 'closing' ? 'Encerrando' : 'Encerrar') : demo ? 'Iniciar demo' : 'Iniciar chamada'}
          </button>
        </div>
      </div>
      <section className="lc-transcript" aria-label="Transcrição da sessão">
        <div className="lc-log-head">
          <h2><Glyph name="notes" />Transcrição</h2>
          <button title="Copiar transcrição" aria-label="Copiar transcrição" onClick={copy} disabled={!lines.length}>
            <span role="status">{copied}</span><Glyph name={copied === 'Copiado' ? 'check' : 'copy'} size={17} />
          </button>
        </div>
        <div className="lc-log" data-live="transcript" ref={log} role="log" tabIndex={0}
          onScroll={e => { const el = e.currentTarget; follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; }}>
          {!lines.length ? <div className="lc-empty">
            <div><Glyph name="wave" size={26} /></div>
            <strong>{active ? 'Ouvindo a conversa' : 'A conversa aparece aqui'}</strong>
            <p>{demo ? 'A demo usa falas de exemplo. Para transcrever sua voz, escolha OpenAI.' : 'Fale após a conexão. Você verá suas falas e as respostas da IA em tempo real.'}</p>
          </div> : lines.map((line, i) => {
            const gap = replyGap(lines[i - 1], line);
            return <div className="lc-line" key={i}>
              <div><b data-ai={line.who === 'GPT-Live'}>{line.who}</b><time>{timeLabel(line.start / 1000)}</time>
                {gap !== null && <span title="Pausa entre as falas na transcrição">+{gap} ms</span>}
              </div>
              <p>{line.text}</p>
            </div>;
          })}
        </div>
        <div className="lc-log-foot"><span>Português (BR)</span><span>{demo ? 'Roteiro simulado' : 'Bossa · OpenAI'}</span></div>
      </section>
    </div>
    <div className="lc-summary">
      {([
        ['timer', 'Duração', timeLabel(state.seconds), ''],
        ['network', 'Latência (RTT)', state.rtt === null ? '···' : String(state.rtt), 'ms'],
        ['camera', 'Tempo com vídeo', timeLabel(state.videoSeconds), ''],
        ['cost', demo ? 'Custo simulado' : 'Custo estimado', 'US$ ' + amount, ''],
      ] as const).map(([icon, label, value, unit]) => <div key={label}>
        <span><Glyph name={icon} size={16} />{label}</span><strong>{value} <small>{unit}</small></strong>
      </div>)}
    </div>
    <div className="lc-extra">
      <div>
        {state.message && <p role="status">{state.message}</p>}
        {!canShare && <p>Este navegador não permite compartilhar tela. Para testar essa opção, use um navegador de computador compatível.</p>}
        <p>{demo ? 'Sem cobrança. A mídia fica nesta aba. A voz de exemplo depende de uma voz local em português.' :
          'Ao iniciar, você envia áudio e a imagem que ativar à OpenAI. A API cobra por uso, inclusive com o microfone silenciado.'}</p>
        {state.confirmed && !demo && <p>Duração final recebida da OpenAI. O tempo de vídeo é medido no navegador.</p>}
      </div>
      <details><summary>Como calculamos as métricas</summary>
        <p>RTT mede a ida e a volta dos dados na rede. Na demo, a conexão é entre dois pontos nesta aba e pode marcar 0 ms. Três pontos indicam que ainda não há amostra. O intervalo em ms ao lado de cada resposta estima a pausa entre falas pelos horários da transcrição. Na demo, as pausas seguem o roteiro.</p>
        <p>US$ 0,05/min de áudio ativo e mais US$ 0,02/min com câmera ou tela. Os 15 segundos de inicialização já contam na duração. Valores estimados, sem ferramentas ou modelos adicionais. <a href="https://developers.openai.com/api/docs/guides/voice-latency-cost?api=live" target="_blank" rel="noreferrer">Ver tarifas ↗</a></p>
      </details>
    </div>
  </section>;
}
