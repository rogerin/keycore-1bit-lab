import { useEffect, useRef, type RefObject } from 'react';
import type { LiveCall } from '../lib/live-call';

export function LiveWave({ call, active }: { call: RefObject<LiveCall | null>; active: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, last = 0, volume = 0, phase = 0;
    function paint(context: CanvasRenderingContext2D, time: number) {
      const scale = Math.min(devicePixelRatio, 2);
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      if (el.width !== Math.round(w * scale) || el.height !== Math.round(h * scale)) {
        el.width = Math.round(w * scale);
        el.height = Math.round(h * scale);
      }
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, w, h);
      context.globalCompositeOperation = 'lighter';
      const gradient = context.createLinearGradient(0, 0, w, 0);
      for (const [pos, color] of [[0, '#f038bd00'], [.16, '#f333b7'], [.4, '#c364ff'],
        [.59, '#6a79ff'], [.82, '#14d4ef'], [1, '#37cee900']] as const) gradient.addColorStop(pos, color);
      context.strokeStyle = gradient;
      const amplitude = h * (.30 + .14 * Math.min(1, volume * 4));
      // Draw fine continuous traces through a slowly turning ribbon.
      for (let band = 0; band < 2; band++) {
        for (let i = 0; i < 38; i++) {
          const p = (i / 37) * 2 - 1;
          context.globalAlpha = .11 + .19 * Math.abs(p) ** 3;
          context.lineWidth = i === 0 || i === 37 ? 1.05 : .65;
          context.beginPath();
          for (let x = 0; x < w + 4; x += 3) {
            const t = x / w;
            const k = t * Math.PI;
            const sway = Math.sin(3 * k + time) * .4;
            const axis = Math.sin(5.4 * k + time * .85 + 1.6 + band * 2.9 + sway + p * .97);
            const twist = Math.cos(3.1 * k - time * .78 + band * 1.3);
            const swell = .64 + .36 * Math.sin(4 * k + time + band * 3.6);
            const y = Math.sin(k) ** 2 * ((axis * .85 + p * twist * .51) * swell + .14 * Math.sin(k * 8 + p + time));
            context.lineTo(x, h * .5 + y * amplitude);
          }
          context.stroke();
        }
      }
    }
    function draw(stamp: number) {
      if (!reduce.matches && !document.hidden) frame = requestAnimationFrame(draw);
      if (stamp && stamp - last < (active ? 34 : 64)) return;
      volume = Math.max(call.current?.level() ?? 0, volume * .82);
      phase += Math.min(100, stamp - last) * (active ? .0011 + volume * .002 : .00036);
      last = stamp;
      paint(ctx!, phase);
    }
    const redraw = () => { cancelAnimationFrame(frame); last = 0; draw(0); };
    const observer = new ResizeObserver(redraw);
    observer.observe(el);
    reduce.addEventListener('change', redraw);
    document.addEventListener('visibilitychange', redraw);
    return () => {
      observer.disconnect();
      reduce.removeEventListener('change', redraw);
      document.removeEventListener('visibilitychange', redraw);
      cancelAnimationFrame(frame);
    };
  }, [active, call]);
  return <canvas ref={canvas} className="lc-wave" aria-hidden="true" />;
}
