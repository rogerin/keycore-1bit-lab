import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { version as appVersion } from '../../package.json';
import { guideReply, suggestions } from '../lib/korino-guide';
import { MODELS, getModel, type ModelKey } from '../lib/models';
import { sampleQuestion } from '../lib/korino';
import type { ExperimentProps } from './useExperiment';
import type { Area } from './LabModes';
import { exportJson } from '../lib/export-json';
import { useKorinoChat, type Turn } from './useKorinoChat';
import KorinoAvatar from './KorinoAvatar';
import KorinoTour from './KorinoTour';
import { Mark } from './KorinoIcon';
import './korino-dock.css';

const intros: Record<Area, string> = {
  korino: 'Bora testar uma IA que roda no seu navegador?',
  texto: 'Quer escolher um modelo ou comparar a velocidade das respostas?',
  imagem: 'Bora descobrir o que o modelo enxerga numa foto?',
  video: 'Quer ver como eu separo um vídeo em quadros?',
  medicina: 'Posso te guiar pelos testes do MedGemma. Use só exemplos fictícios.',
  'gpt-live': 'Quer conhecer a demo de voz, câmera e tela?',
};
const areaName: Record<Area, string> = {
  korino: 'IA local', texto: 'Texto', imagem: 'Imagem', video: 'Vídeo', medicina: 'Medicina', 'gpt-live': 'GPT-Live',
};
type GuideTurn = ReturnType<typeof guideReply> & { question: string; area: Area; pending: boolean };
type Mode = 'guide' | 'model';
const gestures = ['Acena', 'Me dá um abraço', 'Ativa o turbo', 'Tira um cochilo'];
const number = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const dots = <span className="kr-dots" role="status" aria-label="Korino está pensando"><i/><i/><i/></span>;

function ModelTrace({ turn }: { turn: Turn }) {
  if (turn.stopped || turn.pending || !turn.metrics) return null;
  const { question, model, plan, raw, answer, source, warning, generation, metrics, requestId } = turn;
  function download() {
    exportJson('korino-teste-' + requestId + '.json', {
      schema: 'korino-test-v1', appVersion, requestId, question, model, runtime: 'webgpu',
      assisted: plan.assisted, messages: plan.messages, generation, metrics,
      raw, answer, source, warning, format: plan.format,
    });
  }
  return <>
    <small className="kc-source">{source}</small>
    {warning && <p className="kc-error">{warning}</p>}
    <small className="kc-metrics">{metrics.outputTokens} tokens do modelo{metrics.ttftMs != null && ' · Início em ' + number(metrics.ttftMs) + ' ms'}{metrics.decodeTps != null && ' · ' + number(metrics.decodeTps) + ' tokens/s'}</small>
    <details className="kc-trace">
      <summary>Ver saída original e teste</summary>
      <p>{raw}</p>
      <small>IA Lab v{appVersion} · {plan.assisted ? 'Com apoio local' : 'Só modelo'}</small>
      <small>{plan.messages.length / 2 - 1} turnos anteriores enviados</small>
      <small>O arquivo inclui o prompt completo e o histórico enviado ao modelo.</small>
      <button className="kc-link" onClick={download}>Baixar registro JSON</button>
    </details>
  </>;
}

export default function KorinoLab({ area = 'korino', medicalGpu = false, ...props }: ExperimentProps & { area?: Area; medicalGpu?: boolean }) {
  const blocked = props.blocked || medicalGpu;
  const chat = useKorinoChat({ ...props, blocked });
  const model = getModel(chat.key);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('guide');
  const guide = mode === 'guide';
  const [drafts, setDrafts] = useState({ guide: '', model: '' });
  const [turns, setTurns] = useState<GuideTurn[]>([]);
  const [unread, setUnread] = useState(false);
  const [hello, setHello] = useState(true);
  const [hover, setHover] = useState(false);
  const [sleep, setSleep] = useState(false);
  const [pose, setPose] = useState({ event: 'session.opened', id: 0 });
  const [typing, setTyping] = useState(false);
  const [gesturesOpen, setGesturesOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);
  function hoverIn() {
    window.clearTimeout(hoverTimer.current);
    setHover(true);
  }
  function hoverOut() {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setHover(false), 220);
  }
  const follow = useRef(true);
  const field = useRef<HTMLTextAreaElement>(null);
  const areaRef = useRef(area);
  const latest = turns.at(-1);
  const local = chat.items.at(-1);
  const waiting = guide ? Boolean(latest?.pending) : chat.busy;
  const working = waiting || chat.loading;
  const wasWaiting = useRef(false);
  const hasMessages = guide ? turns.length > 0 : chat.items.length > 0;
  const showOptions = guide || chat.ready;
  const wave = useCallback((event: string) => setPose(p => ({ event, id: p.id + 1 })), []);

  // Use a single avatar and a single model session, even when the panel is hidden.
  useEffect(() => {
    if (pose.event === 'agent.ready') return;
    const id = window.setTimeout(() => setPose(p => ({ ...p, event: 'agent.ready' })), 3800);
    return () => window.clearTimeout(id);
  }, [pose]);
  useEffect(() => {
    if (!hello) return;
    const id = window.setTimeout(() => setHello(false), 7200);
    return () => window.clearTimeout(id);
  }, [hello]);
  useEffect(() => {
    if (areaRef.current === area) return;
    areaRef.current = area;
    wave('input.needed');
  }, [area, wave]);
  useEffect(() => {
    if (open || working || hover || unread || pose.event !== 'agent.ready') {
      setSleep(false);
      return;
    }
    const timer = window.setTimeout(() => setSleep(true), 45000);
    return () => window.clearTimeout(timer);
  }, [open, working, hover, unread, pose]);
  useEffect(() => {
    if (!sleep) return;
    const wake = () => { setSleep(false); wave('input.needed'); };
    window.addEventListener('pointermove', wake, { once: true });
    window.addEventListener('keydown', wake, { once: true });
    return () => {
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('keydown', wake);
    };
  }, [sleep, wave]);
  useEffect(() => {
    if (!latest?.pending) return;
    const finish = () => {
      setTurns(prev => prev.map(item => item === latest ? { ...item, pending: false } : item));
      wave(latest.event);
    };
    const timer = window.setTimeout(finish, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 550);
    return () => window.clearTimeout(timer);
  }, [latest, wave]);
  useEffect(() => {
    if (wasWaiting.current && !waiting && (guide || (local?.answer && !local.stopped))) {
      if (!open) setUnread(true);
      if (!guide) wave('idea.exploring');
    }
    wasWaiting.current = waiting;
  }, [waiting, open, guide, local, wave]);

  const minimize = useCallback(() => {
    setGesturesOpen(false); setOpen(false); setHover(false); setTyping(false); setHello(false);
    launcher.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) minimize();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, minimize]);

  // Keep the composer above the on-screen keyboard on phones.
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const root = dock.current;
    if (!open || !viewport || !root) return;
    const resize = () => {
      root.style.setProperty('--kc-visible', viewport.height + 'px');
      root.style.setProperty('--kc-keyboard', Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + 'px');
    };
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
      root.style.removeProperty('--kc-visible');
      root.style.removeProperty('--kc-keyboard');
    };
  }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const target = matchMedia('(pointer: fine)').matches ? field.current : panel.current;
    target?.focus({ preventScroll: true });
    follow.current = true;
  }, [open, mode]);
  useLayoutEffect(() => {
    const el = feed.current;
    if (open && el && follow.current) el.scrollTop = el.scrollHeight;
  }, [open, mode, latest, local, area, chat.error, chat.ready]);

  function show(question?: string) {
    setOpen(true); setUnread(false); setHello(false); setHover(false); setSleep(false);
    if (question && !working) {
      setGesturesOpen(false); setMode('model');
      setDrafts(previous => ({ ...previous, model: question }));
    }
    wave('session.opened');
    if (open) field.current?.focus({ preventScroll: true });
  }
  function selectMode(next: Mode) {
    if (next === mode || working) return;
    setTyping(false);
    setGesturesOpen(false); setMode(next);
    wave(next === 'model' ? 'model.explaining' : 'input.needed');
  }
  function draft(text: string) {
    setDrafts(old => ({ ...old, [mode]: text }));
  }
  function send(value = drafts[mode]) {
    const question = value.trim();
    if (!question || working || !showOptions) return;
    follow.current = true;
    setTyping(false);
    setGesturesOpen(false);
    if (guide) {
      const reply = guideReply(question, area, latest?.area === area ? latest.topic : undefined);
      setTurns(old => [...old, { ...reply, question, area, pending: true }]);
    } else {
      chat.ask(question);
    }
    if (value === drafts[mode]) draft('');
    field.current?.focus({ preventScroll: true });
  }
  function clear() {
    if (working) return;
    setGesturesOpen(false);
    if (guide) setTurns([]); else chat.clear();
    draft('');
    wave('agent.ready');
    field.current?.focus({ preventScroll: true });
  }

  const responding = !guide && local?.pending && local.answer;
  const activity = !guide && chat.error ? 'task.failed' : responding ? 'model.explaining' : working ? 'request.started'
    : sleep ? 'session.sleep' : typing || hover ? 'input.needed' : pose.event;
  const prompt = unread ? 'Minha resposta chegou!' : working ? 'Tô pensando…' : chat.error && !guide
    ? 'Vamos conferir o modelo?' : hello ? 'Oi! Sou o Korino.' : 'Bora conversar?';
  const busyLabel = chat.loading ? 'Carregando…' : responding ? 'Respondendo…' : 'Pensando…';
  const label = working ? busyLabel : guide ? 'Guia · ' + areaName[area] : model.name;
  const options = guide ? suggestions(area) : ['Como funciona a IA local?', 'Posso desligar o Wi-Fi?', 'Teste da catraca'];
  const bubble = !open && (hello || hover || unread || working);

  return <>
    {area === 'korino' && <KorinoTour open={show} chatOpen={open} reactToStep={wave} />}
    {area !== 'korino' && (chat.ready || chat.loading) && <div className="kc-resident">
      <span>Korino · {model.name} · {chat.loading ? 'Carregando' : chat.busy ? 'Gerando resposta' : 'Em memória'}</span>
      <button onClick={() => show()}>Abrir chat</button>
      <button onClick={chat.release} disabled={chat.busy}>{chat.loading ? 'Cancelar carga' : 'Liberar modelo'}</button>
    </div>}
    <div ref={dock} className="kc-dock" data-open={open} data-sleep={sleep}>
      <div ref={panel} className="kc-chat" role="dialog" id="korino-chat" aria-labelledby="korino-name" hidden={!open} tabIndex={-1}>
        <div className="kc-header">
          <div><strong id="korino-name">Korino</strong><span>{label}</span></div>
          <button type="button" className="kc-icon" title="Limpar conversa" aria-label="Limpar conversa do Korino" disabled={working || !hasMessages} onClick={clear}><Mark name="again"/></button>
          <button type="button" className="kc-icon" title="Minimizar (Esc)" aria-label="Minimizar conversa" onClick={minimize}><Mark name="minus"/></button>
        </div>
        <div className="kc-modes" role="group" aria-label="Modo de conversa do Korino">
          <button aria-pressed={guide} disabled={working} onClick={() => selectMode('guide')}><Mark name="chat"/>Guia</button>
          <button aria-pressed={!guide} disabled={working} onClick={() => selectMode('model')}><Mark name="chip"/>Modelo local</button>
        </div>
        <div className="kc-log" ref={feed} role="log" aria-label="Conversa com o Korino" tabIndex={0}
          onScroll={e => { const el = e.currentTarget; follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 50; }}>
          {guide ? <>
            <p className="kc-answer">Opa! Sou o Korino, da KeyCore. {intros[area]}</p>
            {turns.map((m, index) => <div key={index}>
              <p className="kc-question">{m.question}</p>
              <div className="kc-answer">{m.pending ? dots : m.text}</div>
            </div>)}
          </> : <>
            {chat.items.map((m, i) => <div key={i}>
              <p className="kc-question">{m.question}</p>
              <div className="kc-answer">{m.answer || (m.pending ? dots : 'Sem resposta.')}</div>
              {m.stopped ? <button className="kc-link" disabled={chat.busy} onClick={() => show(m.question)}>Revisar pergunta</button> :
                <ModelTrace turn={m}/>}
            </div>)}
            {!chat.ready && <div className="kc-setup">
              <p>Escolha um modelo para gerar respostas no seu navegador com WebGPU. O primeiro carregamento usa a internet.</p>
              <small>O apoio local confere contas simples, capitais da UE e formatos. Também ajuda na triagem de acesso. Desmarque para testar só o modelo.</small>
              <select aria-label="Modelo de texto do Korino" disabled={chat.loading} value={chat.key} onChange={e => chat.select(e.target.value as ModelKey)}>
                {MODELS.map(m => <option value={m.key} key={m.key}>{m.name} · {m.downloadMB} MB</option>)}
              </select>
              {props.generatorLoaded && <small>A carga libera da memória o modelo da seção Texto.</small>}
              {chat.items.length > 0 && <small>Trocar de modelo limpa a conversa local.</small>}
              <button className="kc-load" disabled={!chat.loading && blocked} onClick={chat.loading ? chat.release : chat.load}>
                {chat.loading ? 'Cancelar carga' : <><Mark name="file"/>Baixar e carregar</>}
              </button>
              {!chat.loading && blocked && <small>{medicalGpu
                ? 'Use “Liberar memória” em Medicina para carregar outro modelo.'
                : 'Aguarde o fim da operação em outra área.'}</small>}
            </div>}
            {chat.error && <p className="kc-error" role="alert">{chat.error}</p>}
          </>}
          {showOptions && (!hasMessages || (guide && !waiting && latest?.area !== area)) && <div className="kc-suggestions">
            {options.map((text, index) => <button key={text} onClick={() => send(!guide && index === 2 ? sampleQuestion : text)}>{text}<Mark name="arrow"/></button>)}
          </div>}
        </div>
        <div className="kc-bottom">
          {!guide && <div role="status" className="kc-info">
            {working ? <span>{chat.status}</span> : <label className="kc-assisted">
              <input type="checkbox" checked={chat.assisted} onChange={e => chat.setAssisted(e.target.checked)} />
              Apoio local
            </label>}
            {chat.ready && <button className="kc-link" disabled={chat.busy} onClick={chat.release}>Liberar modelo</button>}
          </div>}
          {guide && gesturesOpen && <div id="kc-gestures" className="kc-gestures" role="group" aria-label="Pedir um gesto ao Korino">
            {gestures.map(command => <button key={command} onClick={() => send(command)}>{command}</button>)}
          </div>}
          <form className="kc-form" onSubmit={e => { e.preventDefault(); send(); }}>
            {guide && <button type="button" className="kc-smile" title="Pedir um gesto" aria-label="Pedir um gesto ao Korino"
              aria-expanded={gesturesOpen} aria-controls={gesturesOpen ? 'kc-gestures' : undefined} disabled={working}
              onClick={() => setGesturesOpen(value => !value)}><Mark name="smile"/></button>}
            <textarea ref={field} rows={1} value={drafts[mode]} aria-label="Pergunta para o Korino"
              onChange={e => {draft(e.target.value); setTyping(!!e.target.value.trim());}}
              onFocus={() => setTyping(!!drafts[mode].trim())} onBlur={() => setTyping(false)}
              onKeyDown={e => {if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }}}
              placeholder={guide ? 'Pergunte ao Korino…' : chat.ready ? 'Escreva sua pergunta…' : 'Prepare sua pergunta…'}/>
            {chat.busy ? <button type="button" title="Interromper" aria-label="Interromper resposta" onClick={chat.stop}><Mark name="stop"/></button> :
              <button type="submit" title="Enviar" aria-label="Enviar pergunta" disabled={working || !showOptions || !drafts[mode].trim()}><Mark name="send"/></button>}
          </form>
          <small>{guide ? 'Guia com respostas prontas · Sem download' : chat.assisted ? 'Consulte a saída original abaixo de cada resposta.' : 'Só modelo · Respostas sem correção local.'}</small>
        </div>
      </div>
      {bubble && <div className="kc-hint" onPointerEnter={e => {if (e.pointerType === 'mouse') hoverIn();}} onPointerLeave={hoverOut}>
        <button className="kc-hello" onClick={() => show()}>{prompt}{!working && <small>{unread ? 'Ver resposta' : 'Abrir conversa'} <Mark name="arrow"/></small>}</button>
        {!working && <button aria-label="Dispensar balão" className="kc-hide" onClick={() => {setHello(false); setUnread(false); setHover(false);}}><Mark name="close"/></button>}
      </div>}
      <button className="kc-launcher" ref={launcher} aria-controls="korino-chat" aria-expanded={open} aria-haspopup="dialog"
        aria-label={open ? 'Minimizar chat do Korino' : unread ? 'Abrir chat do Korino, nova resposta' : 'Abrir chat do Korino'}
        onPointerEnter={e => {if (!open && e.pointerType === 'mouse') hoverIn();}} onPointerLeave={hoverOut}
        onClick={() => open ? minimize() : show()}>
        <KorinoAvatar floating event={activity} turn={mode + '-' + (guide ? turns.length : chat.items.length) + '-' + pose.id} />
        <span className="kc-badge" aria-hidden="true">{unread ? '1' : <Mark name="chat"/>}</span>
      </button>
      <span className="sr-only" role="status">{unread && 'Korino respondeu. Abra o chat para ler.'}</span>
    </div>
  </>;
}
