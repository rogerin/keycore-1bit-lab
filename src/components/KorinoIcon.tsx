const symbols = {
  smile: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM8 14a4.6 4.6 0 0 0 8 0M9 9v1m6-1v1',
  chat: 'M20 15a3 3 0 0 1-3 3H9l-5 4V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3zM8 9h8m-8 4h5',
  minus: 'M5 12h14', close: 'M6 6l12 12M6 18 18 6',
  stop: 'M6 6h12v12H6z',
  play: 'M7 4v16l13-8z', pause: 'M8 5v14M16 5v14',
  back: 'M15 5l-7 7 7 7', forward: 'M9 5l7 7-7 7',
  again: 'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  arrow: 'M4 12h16m-7-7 7 7-7 7', send: 'M12 20V4m-7 7 7-7 7 7',
  file: 'M4 17v4h16v-4M12 3v13m-6-6 6 6 6-6',
  chip: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3',
};
export function Mark({ name }: {name: keyof typeof symbols}) {
  return <svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill={name === 'play' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={name === 'pause' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round"><path d={symbols[name]}/></svg>;
}
