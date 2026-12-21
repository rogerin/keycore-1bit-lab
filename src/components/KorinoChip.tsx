import { useId } from 'react';

// Coordinates on one quadrant of the circuit board, before mirroring.
const traces = [
  'M21 69 70 97h34l36 20',
  'M40 59 87 85h40l36 20h36',
  'M59 49 94 68h33l49 27',
  'M78 38 111 56h43l51 28h27',
  'M97 28 143 53h35l39 21',
  'M116 18 156 40h36l44 24',
  'M134 7 170 27h46',
] as const;
const pads = [[140, 117], [199, 105], [176, 95], [232, 84], [217, 74], [236, 64], [216, 27]];
const nodes = [[-50, 0], [-17, -25], [23, -19], [50, 0], [17, 25], [-23, 19]];
const leads = Array.from({ length: 13 }, (_, i) => {
  const x = 15 + i * 9.5;
  return `M${x} ${(146 - x) * .55 - 9}l7 4v7l9 5`;
}).join(' ');

export default function KorinoChip({ step }: { step: number }) {
  const prefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const id = (name: string) => `chip-${prefix}-${name}`;
  const paint = (name: string) => `url(#${id(name)})`;

  // Each layer has a rounded diamond top and a separate vertical bevel.
  const slab = (width: number, y: number, depth: number, face: string, edge: string) => {
    const h = width * .55;
    const lip = `Q${-width} 1.5 ${8-width} 5 L-8 ${h-3} Q0 ${h+1} 8 ${h-3} L${width-8} 5 Q${width} 1.5 ${width} 0`;
    return (
      <g transform={`translate(0 ${y})`}>
        <path d={`M${-width} 0v${depth}q0 1.5 8 5L-8 ${h+depth-3}q8 4 16 0L${width-8} ${depth+5}q8-3.5 8-5V0Z`}
          fill={paint(edge)} stroke={paint('rim')} strokeWidth=".9" />
        <path d={`M${-width} 0${lip} Q${width} -1.5 ${width-8} -5 L8 ${3-h} Q0 ${-h-1} -8 ${3-h} L${8-width} -5 Q${-width} -1.5 ${-width} 0Z`}
          fill={paint(face)} stroke={paint('rim')} strokeWidth="1.55" />
      </g>
    );
  };

  return (
    <svg viewBox="0 0 500 370" aria-hidden="true" focusable="false" fill="none" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <style>{`
          @keyframes kr-chip-flow { to { stroke-dashoffset: -112; } }
          @media (prefers-reduced-motion: no-preference) {
            .kr-chip-pulse { animation: kr-chip-flow 3.2s linear infinite; }
          }
        `}</style>
        <linearGradient id={id('rim')}>
          <stop stopColor="#ff91ec" /><stop offset=".25" stopColor="#b298ff" />
          <stop offset=".5" stopColor="#ecfaff" /><stop offset=".78" stopColor="#68d5ff" />
          <stop offset="1" stopColor="#89fffe" />
        </linearGradient>
        <linearGradient id={id('base')} x2=".9" y2="1">
          <stop stopColor="#602d85" /><stop offset=".45" stopColor="#161736" />
          <stop offset="1" stopColor="#094d72" />
        </linearGradient>
        <linearGradient id={id('edge')}>
          <stop stopColor="#b359c7" /><stop offset=".07" stopColor="#522568" />
          <stop offset=".47" stopColor="#22234b" /><stop offset=".5" stopColor="#6464ae" />
          <stop offset=".53" stopColor="#1d2867" /><stop offset=".94" stopColor="#095277" />
          <stop offset="1" stopColor="#53cff9" />
        </linearGradient>
        <linearGradient id={id('light')}>
          <stop stopColor="#ffc2f2" /><stop offset=".12" stopColor="#fe68e8" />
          <stop offset=".46" stopColor="#765fff" /><stop offset=".51" stopColor="#cecaff" />
          <stop offset=".85" stopColor="#00c6f7" /><stop offset="1" stopColor="#8ffbff" />
        </linearGradient>
        <linearGradient id={id('glass')} x1="0" y1="0" x2=".95" y2=".65">
          <stop stopColor="#db77ee" /><stop offset=".29" stopColor="#733ace" />
          <stop offset=".58" stopColor="#3932a0" /><stop offset=".82" stopColor="#154e92" />
          <stop offset="1" stopColor="#28a0c6" />
        </linearGradient>
        <radialGradient id={id('bloom')}>
          <stop stopColor="#6f7eff" stopOpacity=".84" /><stop offset=".7" stopColor="#585cf6" stopOpacity=".2" />
          <stop offset="1" stopColor="#556cff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('reflection')} x1="0" y1="0" x2=".74" y2="1">
          <stop stopColor="#fbefff" stopOpacity=".44" />
          <stop offset="1" stopColor="#acdeff" stopOpacity="0" />
        </linearGradient>
        {['#bd3dff', '#00cfff'].map((color, i) => (
          <radialGradient key={color} id={id(`halo${i}`)}>
            <stop stopColor={color} stopOpacity=".38" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </radialGradient>
        ))}
        <pattern id={id('mesh')} width="24" height="13.2" patternUnits="userSpaceOnUse">
          <path d="M0 6.6 12 0l12 6.6-12 6.6Z" stroke="#dce2ff" strokeOpacity=".16" strokeWidth=".8" />
        </pattern>
      </defs>

      <g transform="translate(250 197)">
        <ellipse rx="224" ry="128" fill={paint('bloom')} opacity=".46" />
        <ellipse cx="-106" cy="-14" rx="130" ry="107" fill={paint('halo0')} />
        <ellipse cx="106" cy="-14" rx="130" ry="107" fill={paint('halo1')} />
        {['#fc79df', '#a58cff', '#5ef3ff', '#77aaff'].map((color, quadrant) => (
          <g key={color} transform={`scale(${quadrant < 2 ? -1 : 1} ${quadrant % 2 ? 1 : -1})`} stroke={color}>
            {traces.map((line, i) => {
              const active = (i + quadrant * 2 + step) % 4 === 0;
              return (
                <g key={line} opacity={active ? 1 : .46}>
                  <path d={line} strokeWidth={active ? 1.7 : 1} />
                  {active && (
                    <path className="kr-chip-pulse" d={line} pathLength={100} stroke="#e8fcff" strokeWidth="2.8"
                      strokeDasharray="8 104" style={{ animationDelay: `-${(i + quadrant * 3) * .23}s` }} />
                  )}
                  <circle cx={pads[i][0]} cy={pads[i][1]} r={active ? 3.4 : 2.5} fill={active ? color : '#142143'} strokeWidth="1.4" />
                  {active && <circle cx={pads[i][0]} cy={pads[i][1]} r="8" fill={color} fillOpacity=".15" stroke="none" />}
                </g>
              );
            })}
          </g>
        ))}
        {slab(146, -16, 15, 'base', 'edge')}
        {[-1, 1].map((side) => (
          <g key={side} transform={`scale(${side} 1)`}>
            <path d={leads} stroke="#07112a" strokeWidth="6.4" />
            <path d={leads} stroke={side < 0 ? '#c3a0ed' : '#6cbbe2'} strokeWidth="4.3" />
            <path d={leads} transform="translate(0 -1.3)" stroke="#edfcff" strokeWidth="1.3" />
          </g>
        ))}
        {slab(133, -26, 7, 'base', 'light')}
        <path d="M-121-24 -5 40Q0 43 5 40L121-24" stroke={paint('rim')} strokeWidth="2" />
        {slab(124, -47, 14, 'glass', 'edge')}
        <g transform="translate(0 -47)">
          <path d="M-120 0 0-66 62-32-67 32Z" fill={paint('reflection')} />
          <path d="M-118 6 -5 68Q0 71 5 68L118 6" stroke={paint('rim')} strokeWidth=".8" opacity=".74" />
          <path d="M-116 0 0-63 116 0 0 63Z" fill={paint('mesh')} />
          <path d="M-107 0 0-58 107 0 0 58Z" stroke={paint('rim')} strokeOpacity=".55" strokeWidth="1.3" />
          <path d="M-86 -13 -108 0l22 13M86 13 108 0 86-13M-17 49 0 58 17 49M-17-49 0-58 17-49"
            stroke="#effbff" strokeOpacity=".86" strokeWidth="2.5" />
          <ellipse rx="95" ry="50" fill={paint('bloom')} />
          <path d="M-50 0 -17-25 23-19 50 0 17 25 -23 19Z M-50 0H50M-17-25 0 0 17 25M23-19 0 0-23 19"
            stroke="#fff" strokeWidth="2.7" />
          {nodes.map(([x, y], i) => (
            <g key={x}>
              {step === i && <circle cx={x} cy={y} r="10" stroke="#bdfaff" strokeWidth="1.5" />}
              <circle cx={x} cy={y} r="5.5" fill="#fff" />
            </g>
          ))}
          <circle r="10" fill="#fff" />
          <circle r="4.5" fill="#4f50c5" />
        </g>
      </g>
    </svg>
  );
}
