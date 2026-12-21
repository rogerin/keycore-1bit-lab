import { useId, useRef } from 'react';
import { version } from '../../package.json';
import { releases } from '../lib/releases';
import './lab-version.css';

const [current, ...previous] = releases;
const shortDate = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
});

function ReleaseDate({ date }: { date: string }) {
  return <time dateTime={date}>{shortDate.format(new Date(date))}</time>;
}

function Chevron() {
  return <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none">
    <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

export default function LabVersion() {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  return <>
    <button type="button" className="lab-version" aria-haspopup="dialog" aria-controls={id}
      aria-label={'IA Lab v' + version + ' · O que mudou?'} title="O que mudou nesta versão?"
      onClick={() => dialog.current?.showModal()}>
      <strong>v{version}</strong><span>O que mudou?</span><Chevron />
    </button>
    <dialog className="lab-releases" id={id} ref={dialog} aria-labelledby={id + '-title'}
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      onKeyDown={e => {
        // Escape belongs to the topmost dialog. Keep the underlying chat open.
        if (e.key === 'Escape') e.stopPropagation();
      }}>
      <div className="lab-release-body">
        <div className="lab-release-heading">
          <div><p>KeyCore IA Lab</p><h2 id={id + '-title'}>O que mudou?</h2></div>
          <button type="button" aria-label="Fechar histórico de versões" onClick={() => dialog.current?.close()}>
            <svg aria-hidden="true" width="19" height="19" viewBox="0 0 20 20" fill="none">
              <path d="M5 5l10 10M5 15 15 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="lab-release-scroll" tabIndex={0} role="region" aria-label="Histórico de versões">
          <article>
            <div className="lab-current"><strong>v{version} · Atual</strong><ReleaseDate date={current.date}/></div>
            <h3>{current.title}</h3>
            <ul>{current.changes.map(text => <li key={text}>{text}</li>)}</ul>
          </article>
          <h3 className="lab-previous">Versões anteriores</h3>
          {previous.map(entry => <details key={entry.version}>
            <summary>
              <strong>v{entry.version}</strong><span>{entry.title}</span>
              <ReleaseDate date={entry.date}/><Chevron/>
            </summary>
            {entry.changes.map(text => <p key={text}>{text}</p>)}
          </details>)}
        </div>
      </div>
    </dialog>
  </>;
}
