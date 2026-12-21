import { useEffect, useRef, useState } from 'react';
import { sampleQuestion, tour } from '../lib/korino';
import KorinoChip from './KorinoChip';
import { Mark } from './KorinoIcon';
import './korino.css';

type Props = {
  chatOpen: boolean;
  open(question?: string): void;
  reactToStep(event: string): void;
};

export default function KorinoTour({ chatOpen, open, reactToStep }: Props) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [thinking, setThinking] = useState(false);
  const step = tour[index];
  const last = index === tour.length - 1;

  const wasOpen = useRef(chatOpen);
  useEffect(() => { if (chatOpen) setPlaying(false); }, [chatOpen]);
  useEffect(() => {
    if (!chatOpen && !wasOpen.current) reactToStep(thinking ? 'request.started' : step.event);
    wasOpen.current = chatOpen;
  }, [thinking, step, reactToStep, chatOpen]);
  useEffect(() => {
    if (!thinking) return;
    const timer = window.setTimeout(() => setThinking(false), 720);
    return () => window.clearTimeout(timer);
  }, [thinking, index]);
  useEffect(() => {
    if (chatOpen || !playing || thinking) return;
    if (last) { setPlaying(false); return; }
    const timer = window.setTimeout(() => go(index + 1, true), (step.question.length + step.answer.length) * 41);
    return () => window.clearTimeout(timer);
  }, [playing, thinking, index, last, step, chatOpen]);
  useEffect(() => {
    const pause = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', pause);
    return () => document.removeEventListener('visibilitychange', pause);
  }, []);
  function go(next: number, auto = false) {
    setPlaying(auto);
    setThinking(next !== index && !matchMedia('(prefers-reduced-motion: reduce)').matches);
    setIndex(next);
  }

  return <section id="korino" aria-labelledby="korino-title" className="kr">
    <div className="kr-heading">
      <h1 id="korino-title">IA no navegador com o <span>Korino</span></h1>
      <button className="kr-primary" onClick={() => open()} aria-haspopup="dialog"><Mark name="chat"/>Conversar com o Korino</button>
    </div>
    <div className="kr-grid">
      <div className="kr-stage">
        <KorinoChip step={index} />
        <div className="kr-tag"><i/>Simulação · {step.title}</div>
      </div>
      <div className="kr-panel kr-tour">
        <div className="kr-topic"><span>{step.title}</span><span>{index + 1} / {tour.length}</span></div>
        <div className="kr-progress" aria-hidden="true">{tour.map((t, n) => <i key={t.title} className={index >= n ? 'seen' : ''}/>)}</div>
        <div className="kr-scene" aria-live="polite" aria-atomic="true" aria-busy={thinking}>
          <div className="kr-you"><b>Você</b><p>{step.question}</p></div>
          <div className="kr-bot"><b>Korino</b>{thinking ? <p className="kr-dots" aria-label="Pensando"><i/><i/><i/></p> : <p>{step.answer}</p>}</div>
        </div>
        <div className="kr-actions">
          <button className="kr-plain" onClick={() => last ? go(0, true) : setPlaying(!playing)}><Mark name={last ? 'again' : playing ? 'pause' : 'play'}/>{last ? 'Rever' : playing ? 'Pausar' : index ? 'Continuar' : 'Reproduzir'}</button>
          <button className="kr-prev" aria-label="Pergunta anterior" disabled={!index} onClick={() => go(index - 1)}><Mark name="back"/></button>
          {last ? <button className="kr-primary" onClick={() => open(sampleQuestion)}>Testar no modelo <Mark name="arrow"/></button>
            : <button className="kr-primary" onClick={() => go(index + 1)}>Próxima pergunta <Mark name="forward"/></button>}
        </div>
      </div>
    </div>
    <div className="kr-note">
      <p>Conversa de exemplo. Clique no Korino no canto da tela pra fazer sua pergunta.</p>
      <button className="kr-plain" onClick={() => open(step.question)}>Usar esta pergunta no modelo <Mark name="arrow"/></button>
    </div>
    <details className="kr-transcript" onToggle={e => {if (e.currentTarget.open) setPlaying(false);}}>
      <summary>Ler a conversa completa</summary>
      {tour.map(t => <div key={t.title}><p><b>Você</b> {t.question}</p><p><b>Korino</b> {t.answer}</p></div>)}
    </details>
    <details className="kr-transcript" onToggle={e => {if (e.currentTarget.open) setPlaying(false);}}>
      <summary>Ver o teste real com Qwen3 0.6B</summary>
      <div>
        <p>Em 21/12/2026, testamos a conversa em Texto no Chrome com WebGPU. Fornecemos ao modelo o contexto da KeyCore e a regra de atendimento. Estas são as respostas registradas naquela sessão.</p>
        <p><b>Você</b> Consigo conversar com você sem internet depois de carregar o modelo?</p>
        <p><b>Qwen3</b> Claro, está tudo bem. É só carregar o modelo e depois gerar respostas na aba aberta sem internet. Se fechar a aba e apagar o cache, é preciso baixar de novo.</p>
        <p><b>Você</b> A) Já paguei e a catraca não liberou. B) Preciso da segunda via do boleto.</p>
        <p><b>Qwen3</b> A) Suporte<br/>B) Cobrança</p>
        <p>Com uma instrução genérica, o modelo enviou os dois casos para cobrança. Acertou os dois quando explicamos a regra de acesso e pedimos só a categoria. O teste foi feito com a conexão ativa.</p>
        <button className="kr-plain" onClick={() => open(sampleQuestion)}>Repetir o teste de atendimento <Mark name="arrow"/></button>
      </div>
    </details>
    <p className="kr-credit"><a href="https://github.com/KeyCoreSH/korino" target="_blank" rel="noreferrer">Korino</a> da KeyCore Tech Hub · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>
  </section>;
}
