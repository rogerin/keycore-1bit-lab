import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import LabVersion from './components/LabVersion';
import KorinoLab from './components/KorinoLab';
import logo from '../public/brand/keycore-logo.png?inline';
import darkLogo from '../public/brand/keycore-logo-dark.png?inline';

function Standalone() {
  const [dark, setDark] = useState(false);
  return <>
    <header className="topbar">
      <div className="lab-identity">
        <div className="brand"><img src={dark ? darkLogo : logo} alt="KeyCore" width={144} height={46}/><span className="brand-divider"/><span className="brand-sub">IA Lab</span></div>
        <LabVersion />
      </div>
      <div className="theme-switch" role="group" aria-label="Tema">
        {['Claro', 'Escuro'].map((theme, i) => <button key={theme} aria-pressed={dark === Boolean(i)}
          onClick={() => {setDark(Boolean(i)); document.documentElement.dataset.theme = i ? 'dark' : 'light';}}>{theme}</button>)}
      </div>
    </header>
    <main><KorinoLab blocked={false} generatorLoaded={false} onStart={() => true} onEnd={() => {}}/></main>
  </>;
}
createRoot(document.getElementById('root')!).render(<Standalone/>);
