const modes = [
  { id: 'texto', label: 'Texto', hint: 'Conversar e comparar', path: 'M4 5h16v12H9l-5 4V5ZM8 9h8M8 13h5' },
  { id: 'korino', label: 'Korino', hint: 'IA em conversa', path: 'M12 3v3M10 3h4M5 7h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7l-5 3v-3H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM8 11v2m8-2v2M10 15h4' },
  { id: 'imagem', label: 'Imagem', hint: 'Detectar e classificar', path: 'M3 4h18v16H3zM3 17l5-5 4 4 4-6 5 7M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z' },
  { id: 'video', label: 'Vídeo', hint: 'Analisar quadros', path: 'M3 5h13v14H3zM16 10l5-3v10l-5-3' },
  { id: 'medicina', label: 'Medicina', hint: 'Testar MedGemma 2', path: 'M2 12h5l3-8 4 16 3-8h5' },
  { id: 'gpt-live', label: 'GPT-Live-1.2', hint: 'Voz, câmera e tela', path: 'M3 10v4M7.5 6v12M12 2v20M16.5 7v10M21 10v4' },
] as const;
export type Area = typeof modes[number]['id'];
export function currentArea(): Area {
  return modes.find(mode => location.hash === '#' + mode.id)?.id ?? 'texto';
}
export default function LabModes({ area }: { area: Area }) {
  return <nav className="lab-modes" aria-label="Áreas do laboratório">
    {modes.map(m => <a key={m.id} href={'#' + m.id} aria-current={area === m.id ? 'page' : undefined}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={m.path} /></svg>
      <span>{m.label}<small>{m.hint}</small></span>
    </a>)}
  </nav>;
}
