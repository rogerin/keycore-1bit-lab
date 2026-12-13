import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Phase } from '../types';
import './pipeline-scene.css';

type PipelineSceneProps = {
  phase: Phase;
  tokenCount: number;
  /** Download progress from 0 to 100. */
  progress: number;
  didactic: boolean;
  step: number;
  reducedMotion?: boolean;
  weightsLabel?: string;
  theme?: 'light' | 'dark';
  tps: number | null;
  onSelect: (index: number) => void;
};

const PALETTES = {
  light: { node: 0x334155, magenta: 0xa800a3, cyan: 0x1096c6, base: 0xe2e8f0, activeBase: 0xcbd5e1, outline: 0x94a3b8, track: 0x94a3b8, weightTrack: 0xd9a2d6, gridOpacity: 0.38, ambient: 1.8 },
  dark: { node: 0x94a3b8, magenta: 0xdf72d9, cyan: 0x42b6d8, base: 0x192538, activeBase: 0x25354b, outline: 0x475569, track: 0x41546f, weightTrack: 0x6e3e73, gridOpacity: 0.12, ambient: 1.5 },
};

const STAGES = [
  { title: 'Texto', short: 'Sua instrução', description: 'A instrução e o histórico formam a entrada do modelo.' },
  { title: 'Tokens', short: 'Texto em números', description: 'O tokenizador transforma o texto em IDs que o modelo pode processar.' },
  { title: 'Contexto', short: 'Leitura inicial', description: 'O modelo processa os tokens de entrada para preparar a geração. Essa etapa é chamada de prefill.' },
  { title: 'Pesos compactos', short: 'Modelo compacto', description: 'Os pesos são carregados antes da conversa e reutilizados nos cálculos de contexto e geração.' },
  { title: 'Geração', short: 'Um token por vez', description: 'O modelo produz novos tokens em sequência. Na execução real, os pulsos acompanham os tokens emitidos.' },
  { title: 'Resposta', short: 'De volta ao texto', description: 'Os tokens gerados são convertidos em texto e exibidos na conversa.' },
] as const;

const PHASE_STAGE: Record<Phase, number> = {
  idle: -1,
  checking: -1,
  download: 3,
  initializing: 3,
  ready: -1,
  tokenizing: 1,
  prefill: 2,
  decoding: 4,
  complete: 5,
  stopped: 5,
  error: -1,
};

const POSITIONS = [
  [-2.65, 0, -1.35],
  [0, 0, -1.35],
  [2.65, 0, -1.35],
  [2.65, 0, 1.55],
  [0, 0, 1.55],
  [-2.65, 0, 1.55],
] as const;

function currentStage(props: PipelineSceneProps) {
  return props.didactic ? Math.min(5, Math.max(0, Math.floor(props.step))) : PHASE_STAGE[props.phase];
}

/** A conceptual topology. Its highlighted stages use observable runtime events. */
export default function PipelineScene(props: PipelineSceneProps) {
  const { phase, tokenCount, progress, didactic, step, reducedMotion = false, weightsLabel = 'Pesos compactos', theme = 'light' } = props;
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<Array<HTMLLIElement | null>>([]);
  const latest = useRef(props);
  const invalidateRef = useRef<() => void>(() => undefined);
  const [fallback, setFallback] = useState(false);
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);
  latest.current = { ...props, theme, reducedMotion: reducedMotion || systemReducedMotion };
  const active = currentStage(props);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setSystemReducedMotion(query.matches);
    const onChange = () => setSystemReducedMotion(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    invalidateRef.current();
  }, [phase, tokenCount, progress, didactic, step, reducedMotion, systemReducedMotion, theme]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const mount = canvasRef.current;
    if (!viewport || !mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      setFallback(true);
      return;
    }
    setFallback(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setClearColor(0xf8fafc, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-5, 5, 3.3, -3.3, 0.1, 40);
    camera.position.set(0, 8, 7.5);
    camera.lookAt(0, 0, 0.15);

    const board = new THREE.Group();
    scene.add(board);
    let sceneTheme = latest.current.theme ?? 'light';
    let palette = PALETTES[sceneTheme];
    const ambient = new THREE.AmbientLight(0xffffff, palette.ambient);
    scene.add(ambient);
    const light = new THREE.DirectionalLight(0xffffff, 2.4);
    light.position.set(-3, 7, 4);
    scene.add(light);
    const rim = new THREE.DirectionalLight(0x1096c6, 1.2);
    rim.position.set(4, 2, -4);
    scene.add(rim);

    const grid = new THREE.GridHelper(15, 35, 0xcbd5e1, 0xe2e8f0);
    grid.position.y = -0.42;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = palette.gridOpacity;
    board.add(grid);

    const outlineMaterial = new THREE.LineBasicMaterial({ color: palette.outline, transparent: true, opacity: 0.45 });
    const nodeMaterials: THREE.MeshStandardMaterial[] = [];
    const ringMaterials: THREE.MeshBasicMaterial[] = [];
    const icons: THREE.Group[] = [];
    const rings: THREE.Mesh[] = [];
    const pedestals: THREE.Mesh[] = [];
    const geometry = {
      base: new THREE.CylinderGeometry(0.66, 0.7, 0.1, 40),
      ring: new THREE.TorusGeometry(0.71, 0.012, 6, 56),
      card: new THREE.BoxGeometry(0.63, 0.075, 0.47),
      token: new THREE.BoxGeometry(0.19, 0.19, 0.19),
      bit: new THREE.BoxGeometry(0.105, 0.12, 0.105),
      orbit: new THREE.TorusGeometry(0.36, 0.024, 6, 36),
      core: new THREE.IcosahedronGeometry(0.27, 0),
      output: new THREE.BoxGeometry(0.6, 0.055, 0.1),
    };

    const addMesh = <M extends THREE.Material,>(group: THREE.Group, shape: THREE.BufferGeometry, material: M, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(shape, material);
      mesh.position.set(x, y, z);
      group.add(mesh);
      return mesh;
    };

    POSITIONS.forEach((position, index) => {
      const group = new THREE.Group();
      group.position.set(position[0], position[1], position[2]);
      board.add(group);
      const accent = index === 3 ? palette.magenta : index === 4 ? palette.cyan : palette.node;
      const material = new THREE.MeshStandardMaterial({
        color: accent, roughness: 0.5, metalness: 0.2,
        emissive: accent, emissiveIntensity: 0.06,
      });
      nodeMaterials.push(material);
      const baseMaterial = new THREE.MeshStandardMaterial({ color: palette.base, roughness: 0.7, metalness: 0.12 });
      const pedestal = addMesh(group, geometry.base, baseMaterial, 0, -0.2);
      pedestals.push(pedestal);
      const ringMaterial = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.38 });
      ringMaterials.push(ringMaterial);
      const ring = addMesh(group, geometry.ring, ringMaterial, 0, -0.135);
      ring.rotation.x = Math.PI / 2;
      rings.push(ring);

      const icon = new THREE.Group();
      icon.position.y = 0.1;
      group.add(icon);
      icons.push(icon);
      if (index === 0) {
        for (let i = 0; i < 3; i++) {
          const card = addMesh(icon, geometry.card, material, (i - 1) * 0.065, i * 0.12, (i - 1) * 0.065);
          card.rotation.y = -0.22;
        }
      } else if (index === 1) {
        for (let i = 0; i < 6; i++) addMesh(icon, geometry.token, material, (i % 3 - 1) * 0.25, i < 3 ? 0.04 : 0.27, i < 3 ? 0.04 : -0.08);
      } else if (index === 2) {
        addMesh(icon, geometry.core, material, 0, 0.18);
        const firstOrbit = addMesh(icon, geometry.orbit, material, 0, 0.18);
        firstOrbit.rotation.x = 0.8;
        const secondOrbit = addMesh(icon, geometry.orbit, material, 0, 0.18);
        secondOrbit.rotation.set(-0.6, 0.55, 0.6);
      } else if (index === 3) {
        const bits = new THREE.InstancedMesh(geometry.bit, material, 49);
        const matrix = new THREE.Matrix4();
        for (let i = 0; i < 49; i++) {
          const x = i % 7 - 3;
          const z = Math.floor(i / 7) - 3;
          matrix.makeTranslation(x * 0.135, ((i * 7 + Math.floor(i / 3)) % 3) * 0.07 + 0.09, z * 0.135);
          bits.setMatrixAt(i, matrix);
        }
        bits.instanceMatrix.needsUpdate = true;
        icon.add(bits);
      } else if (index === 4) {
        const core = addMesh(icon, geometry.core, material, 0, 0.2);
        core.scale.setScalar(1.2);
        const orbit = addMesh(icon, geometry.orbit, material, 0, 0.2);
        orbit.scale.setScalar(1.25);
        orbit.rotation.set(0.35, -0.4, 0.45);
      } else {
        for (let i = 0; i < 4; i++) {
          const line = addMesh(icon, geometry.output, material, i === 3 ? -0.11 : 0, 0.08 + i * 0.06, i * 0.16 - 0.22);
          if (i === 3) line.scale.x = 0.65;
        }
      }
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geometry.base), outlineMaterial);
      outline.position.y = -0.2;
      group.add(outline);
    });

    // Weights feed both prefill and decoding; they are not downloaded per token.
    const connections: Array<[number, number]> = [[0, 1], [1, 2], [2, 4], [3, 2], [3, 4], [4, 5]];
    // One draw call for all signal trails, regardless of token rate.
    const particleGeometry = new THREE.SphereGeometry(0.055, 8, 6);
    const trailLength = 8;
    const particles = new THREE.InstancedMesh(particleGeometry, new THREE.MeshBasicMaterial(),
      connections.length * 2 * trailLength);
    particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    particles.frustumCulled = false;
    board.add(particles);
    const transform = new THREE.Matrix4();
    const point = new THREE.Vector3();
    const color = new THREE.Color();
    const halo = addMesh(board, geometry.ring, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
    halo.rotation.x = Math.PI / 2;
    halo.visible = false;
    const tracks = connections.map(([from, to], edgeIndex) => {
      const start = new THREE.Vector3(...POSITIONS[from]);
      const end = new THREE.Vector3(...POSITIONS[to]);
      const direction = end.clone().sub(start).normalize();
      start.addScaledVector(direction, 0.73).setY(-0.12);
      end.addScaledVector(direction, -0.73).setY(-0.12);
      const midpoint = start.clone().lerp(end, 0.5);
      midpoint.y += from === 2 && to === 4 ? 0.32 : 0.06;
      const curve = new THREE.QuadraticBezierCurve3(start, midpoint, end);
      const trackMaterial = new THREE.LineBasicMaterial({ color: from === 3 ? palette.weightTrack : palette.track, transparent: true, opacity: 0.8 });
      const track = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(40)), trackMaterial);
      board.add(track);
      return { from, to, curve, trackMaterial, edgeIndex };
    });

    // Recolor the existing scene. A theme change must not recreate GPU contexts.
    const applyTheme = (nextTheme: 'light' | 'dark') => {
      sceneTheme = nextTheme;
      palette = PALETTES[nextTheme];
      ambient.intensity = palette.ambient;
      (grid.material as THREE.Material).opacity = palette.gridOpacity;
      outlineMaterial.color.setHex(palette.outline);
      nodeMaterials.forEach((material, index) => {
        const accent = index === 3 ? palette.magenta : index === 4 ? palette.cyan : palette.node;
        material.color.setHex(accent);
        material.emissive.setHex(accent);
        ringMaterials[index].color.setHex(accent);
      });
      tracks.forEach(({ from, trackMaterial }) => {
        trackMaterial.color.setHex(from === 3 ? palette.weightTrack : palette.track);
      });
    };

    let width = 0;
    let height = 0;
    let frame = 0;
    let visible = false;
    let lastRender = 0;
    let lastToken = latest.current.tokenCount;
    let lastTokenAt = -1000;
    let stopped = false;
    let clock = 0;
    function schedule() {
      if (!stopped && visible && !document.hidden && !frame) frame = window.requestAnimationFrame(render);
    }
    function updateVisibility() {
      window.cancelAnimationFrame(frame);
      frame = 0;
      lastRender = 0;
      schedule();
    }
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updateVisibility();
    });
    visibility.observe(viewport);
    document.addEventListener('visibilitychange', updateVisibility);

    const positionLabels = () => {
      POSITIONS.forEach((position, index) => {
        const projected = new THREE.Vector3(position[0], -0.42, position[2] + 0.44).project(camera);
        const label = labelsRef.current[index];
        if (label) {
          label.style.left = `${(projected.x * 0.5 + 0.5) * width}px`;
          label.style.top = `${(-projected.y * 0.5 + 0.5) * height}px`;
        }
      });
    };

    const resize = () => {
      width = viewport.clientWidth;
      height = viewport.clientHeight;
      if (!width || !height) return;
      const aspect = width / height;
      const halfHeight = Math.max(2.95, 3.9 / aspect);
      camera.left = -halfHeight * aspect;
      camera.right = halfHeight * aspect;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      renderer.setSize(width, height, false);
      positionLabels();
      schedule();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(viewport);
    resize();
    invalidateRef.current = schedule;

    const onContextLost = (event: Event) => {
      event.preventDefault();
      stopped = true;
      window.cancelAnimationFrame(frame);
      setFallback(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    function render(now: number) {
      frame = 0;
      if (stopped || !visible || document.hidden || !width || !height) return;
      const state = latest.current;
      const selected = currentStage(state);
      const moving = !state.reducedMotion && (state.didactic || ['download', 'initializing', 'tokenizing', 'prefill', 'decoding'].includes(state.phase));
      const interval = state.phase === 'decoding' && !state.didactic ? 1000 / 12 : 1000 / 30;
      if (moving) {
        schedule();
        if (lastRender && now - lastRender < interval - 1) return;
        clock += Math.min(100, now - lastRender) * 0.001;
      }
      if ((state.theme ?? 'light') !== sceneTheme) applyTheme(state.theme ?? 'light');
      lastRender = now;
      if (state.tokenCount !== lastToken) {
        lastTokenAt = now;
        lastToken = state.tokenCount;
      }
      const time = clock;
      const isLoading = !state.didactic && state.phase === 'download';
      const rate = !state.didactic && state.phase === 'decoding' ? Math.min(1, (state.tps ?? 0) / 100) : 0;
      halo.visible = selected >= 0;
      if (selected >= 0) {
        const wave = moving ? (time * 0.8) % 1 : 0.35;
        halo.position.set(POSITIONS[selected][0], -0.12, POSITIONS[selected][2]);
        halo.material.color.setHex(selected === 3 ? palette.magenta : palette.cyan);
        halo.material.opacity = isLoading ? 0.85 : 0.7 * (1 - wave);
        halo.scale.setScalar(1.04 + wave * 0.32);
      }
      const tokenPulse = state.reducedMotion ? 0 : Math.max(0, 1 - (now - lastTokenAt) / 260);
      nodeMaterials.forEach((material, index) => {
        const isActive = index === selected;
        const pulse = isActive && moving ? (Math.sin(time * 2.5) + 1) * 0.08 : 0;
        material.emissiveIntensity = isActive ? 0.2 + pulse + (index === 4 ? tokenPulse * 0.18 : 0) : 0.03;
        ringMaterials[index].opacity = isActive ? 0.9 : 0.2;
        rings[index].scale.setScalar(isActive ? 1.02 + pulse * 0.2 : 1);
        (pedestals[index].material as THREE.MeshStandardMaterial).color.setHex(isActive ? palette.activeBase : palette.base);
        icons[index].position.y = 0.1 + (isActive && moving ? Math.sin(time * 1.8) * 0.035 : 0);
        if (index === 2 || index === 4) icons[index].rotation.y = isActive ? time * 0.45 : 0.15;
        if (index === 3) {
          const bits = icons[index].children[0] as THREE.InstancedMesh;
          bits.count = isLoading ? Math.ceil(49 * Math.min(100, Math.max(0, state.progress)) / 100) : 49;
        }
        if (index === 1) icons[index].children.forEach((block, i) => {
          block.position.y = (i < 3 ? 0.04 : 0.27) + (isActive && moving ? Math.sin(time * 4 - i) * 0.065 : 0);
        });
        if (index === 4) icons[index].scale.setScalar(1 + (isActive ? tokenPulse * 0.12 : 0));
      });
      let emitted = 0;
      tracks.forEach(({ from, to, curve, trackMaterial, edgeIndex }) => {
        const flow = selected >= 0 && (
          (state.didactic && (to === selected || from === selected)) ||
          (!state.didactic && state.phase === 'prefill' && to === 2) ||
          (!state.didactic && state.phase === 'decoding' && (to === 4 || from === 4)) ||
          (!state.didactic && state.phase === 'tokenizing' && to === 1) ||
          (!state.didactic && state.phase === 'initializing' && from === 3) ||
          (!state.didactic && state.phase === 'complete' && to === 5)
        );
        trackMaterial.opacity = flow ? 1 : 0.45;
        if (!flow) return;
        color.setHex(from === 3 ? palette.magenta : palette.cyan);
        for (let head = 0; head < 2; head++) {
          const phase = moving ? (time * (0.46 + rate * 0.36) + head * 0.5 + edgeIndex * 0.13) % 1 : 0.36 + 0.42 * head;
          for (let i = 0; i < trailLength; i++) {
            const along = phase - i * 0.024;
            if (along < 0) break;
            curve.getPointAt(along, point);
            const size = (1 - i / trailLength) * (from === 4 ? 1 + tokenPulse * 0.55 : 1);
            particles.setMatrixAt(emitted, transform.makeScale(size, size, size).setPosition(point));
            particles.setColorAt(emitted++, color);
          }
        }
      });
      particles.count = emitted;
      particles.instanceMatrix.needsUpdate = true;
      if (particles.instanceColor) particles.instanceColor.needsUpdate = true;
      renderer.render(scene, camera);
    }

    return () => {
      stopped = true;
      invalidateRef.current = () => undefined;
      observer.disconnect();
      visibility.disconnect();
      document.removeEventListener('visibilitychange', updateVisibility);
      window.cancelAnimationFrame(frame);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse((object) => {
        if (object instanceof THREE.InstancedMesh) object.dispose();
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          geometries.add(object.geometry);
          const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
          objectMaterials.forEach((material) => materials.add(material));
        }
      });
      Object.values(geometry).forEach((item) => geometries.add(item));
      geometries.add(particleGeometry);
      geometries.forEach((item) => item.dispose());
      materials.forEach((item) => item.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  const phaseDescriptions: Partial<Record<Phase, string>> = {
    checking: 'Verificando se o navegador oferece um adaptador WebGPU para executar o modelo.',
    download: 'Carregando os arquivos do modelo. Os pesos serão reutilizados nas próximas gerações.',
    initializing: 'Preparando o modelo e o runtime na GPU antes de iniciar a conversa.',
    ready: 'Modelo pronto. Envie uma mensagem para acompanhar as etapas da geração.',
    stopped: 'Geração interrompida. Os tokens já emitidos permanecem disponíveis na conversa.',
    error: 'O pipeline foi interrompido. Consulte a mensagem do modelo para saber como continuar.',
  };
  const description = !didactic && phaseDescriptions[phase]
    ? phaseDescriptions[phase]
    : active >= 0 ? STAGES[active].description
      : 'Explore as etapas ou carregue o modelo para acompanhar uma execução real.';

  return (
    <figure className={`pipeline-scene${fallback ? ' pipeline-scene--fallback' : ''}`} data-theme={theme} aria-label="Visualização do pipeline de IA">
      <div className="pipeline-scene__viewport" ref={viewportRef}>
        <div className="pipeline-scene__ambient" aria-hidden="true" />
        <div className="pipeline-scene__meta">
          <span className={`pipeline-scene__mode${didactic ? ' is-didactic' : ''}`}>
            <span aria-hidden="true" />{didactic ? 'MODO DIDÁTICO' : 'EVENTOS DO MODELO'}
          </span>
          <span className="pipeline-scene__renderer">{!didactic && tokenCount > 0 ? `${tokenCount} tokens${props.tps !== null ? ' · ' + props.tps.toFixed(1) + ' tok/s' : ''}` : fallback ? 'MAPA 2D' : 'THREE.JS / 3D'}</span>
        </div>
        <div ref={canvasRef} className="pipeline-scene__canvas" aria-hidden="true" />
        <ol className="pipeline-scene__labels">
          {STAGES.map((stage, index) => (
            <li
              key={stage.title}
              ref={(element) => { labelsRef.current[index] = element; }}
              className={`pipeline-scene__label${active === index ? ' is-active' : ''}${index === 3 ? ' is-weights' : ''}`}
              aria-current={active === index ? 'step' : undefined}
            >
              <button className="pipeline-scene__pick" type="button" onClick={() => props.onSelect(index)}
                aria-label={`Explorar etapa ${index + 1}, ${stage.title}`} />
              <span className="pipeline-scene__index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <span className="pipeline-scene__node-copy"><strong>{index === 3 ? weightsLabel : stage.title}</strong><small>{stage.short}</small></span>
            </li>
          ))}
        </ol>
        {!didactic && phase === 'download' && (
          <div className="pipeline-scene__download" role="progressbar" aria-label="Carregamento do modelo" aria-valuenow={Math.min(100, Math.max(0, progress))} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
          </div>
        )}
      </div>
      <figcaption className="pipeline-scene__caption">
        <div className="pipeline-scene__explanation" aria-live="polite" aria-atomic="true">
          <span className="pipeline-scene__caption-dot" aria-hidden="true" />
          <p>{description}</p>
        </div>
        <span className="pipeline-scene__disclaimer">
          {didactic
            ? 'Ilustração conceitual. Este modo não executa o modelo nem produz métricas.'
            : 'O destaque segue eventos do runtime. A geometria ilustra o processo, sem mostrar ativações internas.'}
        </span>
      </figcaption>
    </figure>
  );
}
