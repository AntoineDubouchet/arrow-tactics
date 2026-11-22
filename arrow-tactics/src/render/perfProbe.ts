import * as THREE from 'three';
import type { Loop } from '../core/loop';
import { InstancedDecor } from './decorInstancing';
import { FogOfWar } from './fogOfWar';
import type { Renderer } from './renderer';

/**
 * SONDE DE PERFORMANCE (2026-11-21, chantier performance des grandes cartes ; outil de diagnostic).
 *
 * Installee seulement avec `?perf` dans l'adresse (main.ts) ; sans ce parametre, rien de ce fichier ne
 * s'execute et le jeu est inchange. Elle ne modifie aucune regle, aucun rendu, aucune donnee : elle
 * enveloppe quelques methodes pour les chronometrer et expose `window.arrowPerf` (console, scripts de
 * mesure : tests/perf/README.md).
 *
 * Par image (tampons pre-alloues, aucune allocation pendant l'enregistrement) :
 *  - intervalle entre deux images (debut du premier rappel de la boucle d'une image au suivant) ;
 *  - temps CPU EXCLUSIF par section (une section imbriquee est retiree de sa parente) : pas de
 *    simulation (`sim` = World.step, `step` = reste du pas dans main.ts), methodes chronometrees passees
 *    par main.ts (HUD, minimap, vues des unites...), `renderer` (Renderer.render hors appels WebGL), et
 *    chaque appel WebGL : `gl.shadow` (carte d'ombre), `gl.scene` (scene principale), `gl.overlay`
 *    (reperes prioritaires), `gl.clouds` (nappes demi-resolution), `gl.composite` (composition du
 *    brouillard) ; `frame` = le reste du rappel de rendu de main.ts. Ce sont des temps d'APPEL cote CPU
 *    (encodage des commandes), pas des temps GPU ;
 *  - appels de dessin et triangles de l'image COMPLETE (renderer.info sans remise a zero entre les
 *    passes), par section WebGL ;
 *  - temps GPU par section WebGL, option `gpu` (EXT_disjoint_timer_query_webgl2), lus quelques images
 *    plus tard ; une image marquee « disjointe » par le pilote est ecartee.
 * Hors du JavaScript (styles, mise en page, peinture du DOM, ramasse-miettes, composition) : rien ici ;
 * l'intervalle entre images les contient, une trace du navigateur les detaille (tests/perf).
 */

export function perfProbeRequested(): boolean {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).has('perf');
}

/** Methode d'instance a chronometrer (section CPU exclusive). */
export interface PerfTimedMethod {
  object: object;
  method: string;
  section: string;
}

export interface PerfProbeTargets {
  renderer: Renderer;
  loop: Loop;
  /** World de la partie (instance unique) : `step` est chronometre ; expose tel quel pour les scenarios. */
  world: { step(dt: number): void };
  timed: PerfTimedMethod[];
  /** Acces de lecture pour les scenarios de mesure (plateau, carte, brouillard...). */
  handles: Record<string, () => unknown>;
}

interface StartOptions {
  gpu?: boolean;
}

const CAPACITY = 36000;
const GL_LABELS = ['gl.shadow', 'gl.scene', 'gl.overlay', 'gl.clouds', 'gl.composite'] as const;

type AnyFn = (...args: unknown[]) => unknown;

export function installPerfProbe(targets: PerfProbeTargets): void {
  const webgl = targets.renderer.renderer;
  const gl = webgl.getContext() as WebGL2RenderingContext;
  const info = webgl.info;
  info.autoReset = false;

  // --- Sections -----------------------------------------------------------------------------------
  // `fog` : FogOfWar.update (grille du brouillard affiche) ; `decorReveal` : InstancedDecor.reveal (decors
  // reveles par l'exploration, une image sur six) ; prototypes : valables pour chaque partie.
  const labels: string[] = ['frame', 'step', 'sim', 'renderer', 'fog', 'decorReveal', ...GL_LABELS];
  for (const t of targets.timed) if (!labels.includes(t.section)) labels.push(t.section);
  const index = new Map(labels.map((l, i) => [l, i]));
  const L = labels.length;
  const glIndex = new Set(GL_LABELS.map((l) => index.get(l)!));

  // Accumulateurs de l'image en cours.
  const curCpu = new Float64Array(L);
  const curCalls = new Float64Array(L);
  const curTris = new Float64Array(L);
  // Tampons d'enregistrement.
  const recInterval = new Float32Array(CAPACITY);
  const recStart = new Float64Array(CAPACITY);
  const recCpuTotal = new Float32Array(CAPACITY);
  const recSteps = new Uint8Array(CAPACITY);
  const recCalls = new Float32Array(CAPACITY);
  const recTris = new Float32Array(CAPACITY);
  const recCpu = labels.map(() => new Float32Array(CAPACITY));
  const recSecCalls = labels.map(() => new Float32Array(CAPACITY));
  const recGpu = labels.map(() => new Float32Array(CAPACITY));
  const recGpuState = new Uint8Array(CAPACITY); // 0 : sans mesure, 1 : en attente, 2 : complet, 3 : disjoint

  let recording = false;
  let gpuOn = false;
  let frames = 0;
  let inFrame = false;
  let frameStart = 0;
  let lastFrameStart = -1;
  let steps = 0;
  let recordStartedAt = 0;
  let longTasks: { start: number; duration: number }[] = [];

  // Pile des sections : temps exclusif = temps passe au sommet de la pile.
  const stack = new Int32Array(64);
  let depth = 0;
  let lastMark = 0;
  let lastCalls = 0;
  let lastTris = 0;
  const mark = (now: number): void => {
    if (depth > 0) {
      const top = stack[depth - 1]!;
      curCpu[top] = curCpu[top]! + (now - lastMark);
      const calls = info.render.calls;
      const tris = info.render.triangles;
      curCalls[top] = curCalls[top]! + (calls - lastCalls);
      curTris[top] = curTris[top]! + (tris - lastTris);
      lastCalls = calls;
      lastTris = tris;
    }
    lastMark = now;
  };

  // --- GPU (option) -------------------------------------------------------------------------------
  const timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  const pool: WebGLQuery[] = [];
  const pending: { query: WebGLQuery; label: number; frame: number }[] = [];
  let activeQuery: { query: WebGLQuery; label: number; frame: number } | null = null;
  const switchGpu = (label: number | null): void => {
    if (!gpuOn || !timerExt) return;
    if (activeQuery) {
      gl.endQuery(timerExt.TIME_ELAPSED_EXT);
      pending.push(activeQuery);
      activeQuery = null;
    }
    if (label === null || !recording || frames >= CAPACITY) return;
    const query = pool.pop() ?? gl.createQuery();
    if (!query) return;
    gl.beginQuery(timerExt.TIME_ELAPSED_EXT, query);
    activeQuery = { query, label, frame: frames };
    if (recGpuState[frames] === 0) recGpuState[frames] = 1;
  };
  const pollGpu = (): void => {
    if (!timerExt || pending.length === 0) return;
    const disjoint = gl.getParameter(timerExt.GPU_DISJOINT_EXT) as boolean;
    while (pending.length > 0) {
      const p = pending[0]!;
      if (!disjoint && !(gl.getQueryParameter(p.query, gl.QUERY_RESULT_AVAILABLE) as boolean)) break;
      pending.shift();
      if (disjoint) recGpuState[p.frame] = 3;
      else {
        const ns = gl.getQueryParameter(p.query, gl.QUERY_RESULT) as number;
        recGpu[p.label]![p.frame] = recGpu[p.label]![p.frame]! + ns / 1e6;
      }
      pool.push(p.query);
    }
  };

  const enter = (label: number): void => {
    const now = performance.now();
    mark(now);
    stack[depth++] = label;
    if (glIndex.has(label)) switchGpu(label);
  };
  const leave = (): void => {
    const now = performance.now();
    mark(now);
    const left = stack[--depth]!;
    if (glIndex.has(left)) {
      const parent = depth > 0 ? stack[depth - 1]! : -1;
      switchGpu(glIndex.has(parent) ? parent : null);
    }
  };

  // --- Bornes de l'image ----------------------------------------------------------------------------
  const frameBegin = (now: number): void => {
    inFrame = true;
    frameStart = now;
    steps = 0;
    curCpu.fill(0);
    curCalls.fill(0);
    curTris.fill(0);
    info.reset();
    lastCalls = 0;
    lastTris = 0;
    pollGpu();
  };
  const frameEnd = (): void => {
    const now = performance.now();
    inFrame = false;
    // Enregistrement borne a CAPACITY images (~10 min a 60 images/s), dans l'ordre.
    if (recording && frames < CAPACITY) {
      const i = frames;
      recStart[i] = frameStart;
      recInterval[i] = lastFrameStart < 0 ? 0 : frameStart - lastFrameStart;
      recCpuTotal[i] = now - frameStart;
      recSteps[i] = steps;
      recCalls[i] = info.render.calls;
      recTris[i] = info.render.triangles;
      for (let k = 0; k < L; k++) {
        recCpu[k]![i] = curCpu[k]!;
        recSecCalls[k]![i] = curCalls[k]!;
      }
      frames++;
    }
    lastFrameStart = frameStart;
  };

  // --- Enveloppes -----------------------------------------------------------------------------------
  const wrap = (object: object, method: string, label: number): void => {
    const host = object as Record<string, AnyFn>;
    const original = host[method];
    if (typeof original !== 'function') return;
    host[method] = function (this: unknown, ...args: unknown[]) {
      enter(label);
      try {
        return original.apply(this, args);
      } finally {
        leave();
      }
    };
  };
  const loopFields = targets.loop as unknown as { onStep: (dt: number) => void; onRender: (alpha: number) => void };
  const onStep = loopFields.onStep;
  const onRender = loopFields.onRender;
  const stepLabel = index.get('step')!;
  const frameLabel = index.get('frame')!;
  loopFields.onStep = (dt: number) => {
    if (!inFrame) frameBegin(performance.now());
    steps++;
    enter(stepLabel);
    try {
      onStep(dt);
    } finally {
      leave();
    }
  };
  loopFields.onRender = (alpha: number) => {
    if (!inFrame) frameBegin(performance.now());
    enter(frameLabel);
    try {
      onRender(alpha);
    } finally {
      leave();
      frameEnd();
    }
  };
  wrap(targets.world, 'step', index.get('sim')!);
  wrap(targets.renderer, 'render', index.get('renderer')!);
  wrap(FogOfWar.prototype, 'update', index.get('fog')!);
  wrap(InstancedDecor.prototype, 'reveal', index.get('decorReveal')!);
  for (const t of targets.timed) wrap(t.object, t.method, index.get(t.section)!);

  // Appels WebGL : etiquette selon la scene, la cible et les couches de la camera.
  const mainScene = targets.renderer.scene;
  const glRender = webgl.render.bind(webgl);
  const sceneLabel = index.get('gl.scene')!;
  const overlayLabel = index.get('gl.overlay')!;
  const cloudsLabel = index.get('gl.clouds')!;
  const compositeLabel = index.get('gl.composite')!;
  webgl.render = (scene: THREE.Object3D, camera: THREE.Camera) => {
    const label = scene === mainScene ? (camera.layers.mask === 2 ? overlayLabel : sceneLabel) : webgl.getRenderTarget() ? cloudsLabel : compositeLabel;
    enter(label);
    try {
      glRender(scene, camera);
    } finally {
      leave();
    }
  };
  const shadowMap = webgl.shadowMap as unknown as { render: AnyFn };
  const shadowRender = shadowMap.render.bind(webgl.shadowMap);
  const shadowLabel = index.get('gl.shadow')!;
  shadowMap.render = (...args: unknown[]) => {
    enter(shadowLabel);
    try {
      return shadowRender(...args);
    } finally {
      leave();
    }
  };

  let longTaskObserver: PerformanceObserver | null = null;
  try {
    longTaskObserver = new PerformanceObserver((list) => {
      if (!recording) return;
      for (const e of list.getEntries()) longTasks.push({ start: e.startTime, duration: e.duration });
    });
    longTaskObserver.observe({ type: 'longtask', buffered: false });
  } catch {
    longTaskObserver = null;
  }

  // --- Lecture -------------------------------------------------------------------------------------
  const quantile = (values: number[], q: number): number => {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))]!;
  };
  const round = (v: number, d = 2): number => Math.round(v * 10 ** d) / 10 ** d;
  const memory = (): Record<string, number | null> => {
    const m = (performance as unknown as { memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
    return {
      jsHeapUsedMB: m ? round(m.usedJSHeapSize / 2 ** 20, 1) : null,
      jsHeapTotalMB: m ? round(m.totalJSHeapSize / 2 ** 20, 1) : null,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? null,
    };
  };
  const summary = (): Record<string, unknown> => {
    const n = Math.min(frames, CAPACITY);
    const range = Array.from({ length: n }, (_, i) => i);
    const intervals = range.map((i) => recInterval[i]!).filter((v) => v > 0);
    const durationS = n > 1 ? (recStart[n - 1]! - recStart[0]!) / 1000 : 0;
    const stat = (values: number[]) => ({ med: round(quantile(values, 0.5)), p95: round(quantile(values, 0.95)), p99: round(quantile(values, 0.99)), max: round(values.reduce((m, v) => Math.max(m, v), 0)), mean: round(values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0) });
    const sections: Record<string, unknown> = {};
    for (let k = 0; k < L; k++) {
      const cpu = range.map((i) => recCpu[k]![i]!);
      const calls = range.map((i) => recSecCalls[k]![i]!);
      if (cpu.every((v) => v === 0) && calls.every((v) => v === 0)) continue;
      const entry: Record<string, unknown> = { cpu: stat(cpu) };
      if (glIndex.has(k)) entry['calls'] = { med: round(quantile(calls, 0.5), 0), max: calls.reduce((m, v) => Math.max(m, v), 0) };
      if (glIndex.has(k)) {
        const gpu = range.filter((i) => recGpuState[i] === 1 || recGpuState[i] === 2).map((i) => recGpu[k]![i]!);
        if (gpu.some((v) => v > 0)) entry['gpu'] = stat(gpu);
      }
      sections[labels[k]!] = entry;
    }
    const gpuFrames = range.filter((i) => recGpuState[i] === 1 || recGpuState[i] === 2);
    const gpuTotals = gpuFrames.map((i) => GL_LABELS.reduce((s, l) => s + recGpu[index.get(l)!]![i]!, 0)).filter((v) => v > 0);
    const longest = [...range].sort((a, b) => recInterval[b]! - recInterval[a]!).slice(0, 8).map((i) => {
      const parts: Record<string, number> = {};
      for (let k = 0; k < L; k++) if (recCpu[k]![i]! >= 1) parts[labels[k]!] = round(recCpu[k]![i]!, 1);
      return { atS: round((recStart[i]! - recordStartedAt) / 1000, 2), intervalMs: round(recInterval[i]!, 1), cpuMs: round(recCpuTotal[i]!, 1), steps: recSteps[i]!, parts };
    });
    const simPerStep = range.filter((i) => recSteps[i]! > 0).map((i) => recCpu[index.get('sim')!]![i]! / recSteps[i]!);
    return {
      frames: n,
      durationS: round(durationS, 1),
      fps: durationS > 0 ? round((n - 1) / durationS, 1) : 0,
      intervalMs: stat(intervals),
      over: { '20ms': intervals.filter((v) => v > 20).length, '33ms': intervals.filter((v) => v > 33.4).length, '50ms': intervals.filter((v) => v > 50).length, '100ms': intervals.filter((v) => v > 100).length, '250ms': intervals.filter((v) => v > 250).length },
      cpuFrameMs: stat(range.map((i) => recCpuTotal[i]!)),
      stepsPerFrame: round(range.reduce((s, i) => s + recSteps[i]!, 0) / Math.max(n, 1), 2),
      simMsPerStep: stat(simPerStep),
      drawCalls: stat(range.map((i) => recCalls[i]!)),
      trianglesK: stat(range.map((i) => recTris[i]! / 1000)),
      gpuMs: gpuTotals.length ? { ...stat(gpuTotals), frames: gpuTotals.length, disjoint: range.filter((i) => recGpuState[i] === 3).length } : null,
      sections,
      longest,
      longTasks: { count: longTasks.length, totalMs: round(longTasks.reduce((s, t) => s + t.duration, 0), 0), maxMs: round(longTasks.reduce((m, t) => Math.max(m, t.duration), 0), 0) },
      memory: memory(),
    };
  };

  /** Inventaire de la scene (hors enregistrement : parcours complet). Octets : ESTIMATIONS a partir des
   *  tableaux CPU des geometries et des tailles des textures ; la memoire reelle du pilote n'est pas lisible. */
  const inventory = (): Record<string, unknown> => {
    const scene = targets.renderer.scene;
    let objects = 0, visibleObjects = 0, meshes = 0, visibleMeshes = 0, instanced = 0, visibleInstanced = 0, instances = 0, skinned = 0, visibleSkinned = 0, lights = 0, shadowCasters = 0;
    const geometries = new Set<THREE.BufferGeometry>();
    const textures = new Set<THREE.Texture>();
    const materials = new Set<THREE.Material>();
    let instanceBytes = 0;
    const visit = (o: THREE.Object3D, shown: boolean): void => {
      objects++;
      const vis = shown && o.visible;
      if (vis) visibleObjects++;
      const mesh = o as THREE.Mesh;
      if ((o as THREE.Light).isLight) lights++;
      if (mesh.isMesh) {
        meshes++;
        if (vis) visibleMeshes++;
        if (vis && mesh.castShadow) shadowCasters++;
        geometries.add(mesh.geometry);
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          materials.add(m);
          for (const v of Object.values(m as unknown as Record<string, unknown>)) if (v instanceof THREE.Texture) textures.add(v);
        }
        const im = o as THREE.InstancedMesh;
        if (im.isInstancedMesh) {
          instanced++;
          if (vis) visibleInstanced++;
          instances += im.count;
          instanceBytes += im.instanceMatrix.array.byteLength;
        }
        if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
          skinned++;
          if (vis) visibleSkinned++;
        }
      }
      for (const c of o.children) visit(c, vis);
    };
    visit(scene, true);
    let geometryBytes = 0;
    let vertices = 0;
    for (const g of geometries) {
      for (const a of Object.values(g.attributes)) geometryBytes += (a as THREE.BufferAttribute).array?.byteLength ?? 0;
      if (g.index) geometryBytes += g.index.array.byteLength;
      vertices += g.attributes['position']?.count ?? 0;
    }
    let textureBytes = 0;
    for (const t of textures) {
      const img = t.image as { width?: number; height?: number } | null;
      if (img?.width && img.height) textureBytes += img.width * img.height * 4 * (t.generateMipmaps ? 4 / 3 : 1);
    }
    const size = webgl.getDrawingBufferSize(new THREE.Vector2());
    const mb = (v: number): number => round(v / 2 ** 20, 1);
    return {
      objects, visibleObjects, meshes, visibleMeshes, instanced, visibleInstanced, instances, skinned, visibleSkinned, lights, shadowCasters,
      uniqueGeometries: geometries.size, uniqueMaterials: materials.size, uniqueTextures: textures.size, vertices,
      estimatedMB: {
        geometries: mb(geometryBytes),
        instanceMatrices: mb(instanceBytes),
        textures: mb(textureBytes),
        // Cible de la scene : couleur HalfFloat RGBA x 4 echantillons + profondeur 4 echantillons, puis resolution
        // (couleur 8 o + profondeur 4 o) ; carte d'ombre : couleur RGBA8 + profondeur 32 bits (8 o par texel).
        sceneTarget: mb(size.x * size.y * (4 * (8 + 4) + 8 + 4)),
        cloudTarget: mb(Math.ceil(size.x / 2) * Math.ceil(size.y / 2) * 8),
        canvasMsaa: mb(size.x * size.y * 4 * (4 + 4)),
        shadowMap: mb(2048 * 2048 * 8),
      },
      memory: memory(),
    };
  };

  const display = (): Record<string, unknown> => {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const size = webgl.getDrawingBufferSize(new THREE.Vector2());
    return {
      gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      contextAttributes: gl.getContextAttributes(),
      timerQuery: timerExt !== null,
      devicePixelRatio: window.devicePixelRatio,
      rendererPixelRatio: webgl.getPixelRatio(),
      window: { inner: [window.innerWidth, window.innerHeight], outer: [window.outerWidth, window.outerHeight], screen: [screen.width, screen.height] },
      drawingBuffer: [size.x, size.y],
      canvasCss: [webgl.domElement.clientWidth, webgl.domElement.clientHeight],
      visibility: document.visibilityState,
      focus: document.hasFocus(),
      webdriver: (navigator as unknown as { webdriver?: boolean }).webdriver ?? null,
      hardwareConcurrency: navigator.hardwareConcurrency,
      userAgent: navigator.userAgent,
    };
  };

  (window as unknown as Record<string, unknown>)['arrowPerf'] = {
    start: (options: StartOptions = {}) => {
      frames = 0;
      longTasks = [];
      lastFrameStart = -1;
      gpuOn = (options.gpu ?? false) && timerExt !== null;
      recGpuState.fill(0);
      for (const g of recGpu) g.fill(0);
      pending.length = 0;
      recordStartedAt = performance.now();
      recording = true;
      return { gpu: gpuOn };
    },
    stop: () => {
      recording = false;
      switchGpu(null);
      return summary();
    },
    summary,
    recording: () => recording,
    /** Intervalles et temps CPU bruts des images enregistrees (histogrammes, comparaisons). */
    raw: () => {
      const n = Math.min(frames, CAPACITY);
      return { intervals: Array.from(recInterval.subarray(0, n), (v) => round(v, 2)), cpu: Array.from(recCpuTotal.subarray(0, n), (v) => round(v, 2)), steps: Array.from(recSteps.subarray(0, n)), calls: Array.from(recCalls.subarray(0, n)) };
    },
    inventory,
    display,
    memory,
    fps: () => targets.loop.fps,
    renderer: targets.renderer,
    loop: targets.loop,
    world: targets.world,
    ...Object.fromEntries(Object.entries(targets.handles).map(([k, f]) => [k, f])),
  };
}
