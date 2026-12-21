import { useEffect, useRef, useState } from 'react';
import poster from '../assets/korino.png?inline';

type Props = { event: string; turn: string | number; floating?: boolean };
type Emit = (event: string) => boolean;
type Director = { begin(): Emit; cancel(): void; dispose(): void };
type Avatar = {
  setView(yaw: number, pitch: number): void;
  setPaused(paused: boolean): void;
  dispose(): void;
};
type SDK = {
  mount(canvas: HTMLCanvasElement, options: {
    interactive: false; background: null; quality: 'low'; fps: number; pixelRatio: number;
  }): Avatar;
  createDirector(avatar: Avatar): Director;
};

// The SDK still uses the original technical name. Standalone demos can embed it.
let loading: Promise<SDK | undefined> | undefined;
function loadSDK() {
  const host = window as Window & { Corino?: SDK };
  if (host.Corino) return Promise.resolve(host.Corino);
  if (!loading) {
    loading = new Promise<SDK | undefined>((resolve) => {
      const script = document.createElement('script');
      script.src = './korino/corino.min.js';
      script.onload = script.onerror = () => {
        script.remove();
        loading = undefined;
        resolve(host.Corino);
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

// Only adjust the camera. The director owns the character's pose throughout the turn.
function followPointer(surface: HTMLCanvasElement, avatar: Avatar) {
  let frame = 0, idle = 0, last = 0;
  let yaw = 0, pitch = 0, targetYaw = 0, targetPitch = 0;
  let pointer: { x: number; y: number } | undefined;
  const limit = (value: number) => Math.max(-1, Math.min(1, value));

  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(update);
  }

  function update(now: number) {
    frame = 0;
    if (pointer) {
      const rect = surface.getBoundingClientRect();
      // setView moves the camera, so the character turns in the opposite direction.
      targetYaw = 15 * limit((rect.left + rect.width / 2 - pointer.x) / Math.max(200, innerWidth * 0.6));
      targetPitch = 10 * limit((pointer.y - rect.top - rect.height / 2) / Math.max(160, innerHeight * 0.6));
      pointer = undefined;
      window.clearTimeout(idle);
      idle = window.setTimeout(() => {
        targetYaw = targetPitch = 0;
        schedule();
      }, 1800);
    }
    const step = 1 - Math.exp(-(last ? now - last : 16) / 90);
    const settled = Math.max(Math.abs(targetYaw - yaw), Math.abs(targetPitch - pitch)) < 0.08;
    yaw = settled ? targetYaw : yaw + (targetYaw - yaw) * step;
    pitch = settled ? targetPitch : pitch + (targetPitch - pitch) * step;
    avatar.setView(yaw, pitch);
    last = settled ? 0 : now;
    if (!settled) schedule();
  }

  function move(event: PointerEvent) {
    if (document.hidden || event.pointerType === 'touch') return;
    pointer = { x: event.clientX, y: event.clientY };
    schedule();
  }

  function stop() {
    cancelAnimationFrame(frame);
    window.clearTimeout(idle);
    frame = last = yaw = pitch = targetYaw = targetPitch = 0;
    pointer = undefined;
  }

  function visibility() {
    if (document.hidden) stop();
    else avatar.setView(0, 0);
    avatar.setPaused(document.hidden);
  }

  if (document.hidden) visibility();
  window.addEventListener('pointermove', move, { passive: true });
  document.addEventListener('visibilitychange', visibility);
  return () => {
    stop();
    window.removeEventListener('pointermove', move);
    document.removeEventListener('visibilitychange', visibility);
  };
}

export default function KorinoAvatar({ event, turn, floating = false }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const emit = useRef<Emit | undefined>(undefined);
  const [director, setDirector] = useState<Director>();

  useEffect(() => {
    const surface = canvas.current!;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let closed = false;
    let avatar: Avatar | undefined;
    let controller: Director | undefined;
    let stopFollowing: (() => void) | undefined;

    function dispose() {
      stopFollowing?.();
      stopFollowing = undefined;
      controller?.dispose();
      avatar?.dispose();
      controller = avatar = undefined;
    }

    function showPoster() {
      dispose();
      setDirector(undefined);
    }

    async function sync() {
      if (motion.matches) return showPoster();
      try {
        const sdk = await loadSDK();
        if (closed || motion.matches || !sdk || avatar) return;
        if (!surface.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true })) return;
        avatar = sdk.mount(surface, {
          interactive: false, background: null, quality: 'low', fps: floating ? 20 : 24,
          pixelRatio: Math.min(1.5, window.devicePixelRatio || 1),
        });
        controller = sdk.createDirector(avatar);
        if (floating) stopFollowing = followPointer(surface, avatar);
        setDirector(controller);
      } catch {
        if (!closed) showPoster();
      }
    }

    motion.addEventListener('change', sync);
    surface.addEventListener('webglcontextlost', showPoster);
    surface.addEventListener('webglcontextrestored', sync);
    void sync();
    return () => {
      closed = true;
      motion.removeEventListener('change', sync);
      surface.removeEventListener('webglcontextlost', showPoster);
      surface.removeEventListener('webglcontextrestored', sync);
      dispose();
    };
  }, [floating]);

  useEffect(() => {
    emit.current = director?.begin();
    return () => director?.cancel();
  }, [director, turn]);

  useEffect(() => {
    emit.current?.(event);
  }, [director, turn, event]);

  return (
    <div className="korino-avatar" data-floating={floating || undefined} aria-hidden="true">
      <canvas ref={canvas} style={{ visibility: director ? 'visible' : 'hidden' }} />
      {!director && <img src={poster} alt="" />}
    </div>
  );
}
