import * as THREE from 'three';
import { ambiance } from './ambiance';
import { AMBIANCE_TINTED_MATERIALS } from './assetLibrary';

/** Proposition d'essai `?ambiance=` (render/ambiance.ts, `thumbnailLift`) : feuillages recolores eclaircis dans les
 *  vignettes seulement (eclairage de presentation) ; 1 sans ambiance. */
const THUMBNAIL_LIFT = ambiance()?.thumbnailLift ?? 1;

/**
 * Vignettes du HUD (2026-11-22, HUD V1) : image fixe (PNG en data URL) du VRAI modele d'un batiment, d'une unite
 * ou d'une ressource du jeu, pour la fiche contextuelle, la barre Construire et les lignes de recrutement. Le
 * joueur doit reconnaitre ce qu'il selectionne, construit ou recrute.
 *
 * Meme principe que render/toonThumbnail.ts (portraits) : un petit renderer hors ecran, cree pour une file de rendus
 * et libere des que la file est vide (aucun contexte WebGL garde en plus du jeu), UNE image par cle (type et
 * variante visuelle), mise en cache pour toute la session. Depuis le 2026-11-23, tout le catalogue est PREPARE au
 * lancement d'une partie, derriere l'ecran de chargement (prepareHudThumbnails, main.ts) : une selection ne cree
 * plus de moteur de rendu et ne compile plus rien (avant : ~0,5 s de gel au premier clic sur un type). Aucune scene animee, aucun monde de Survie : le modele est construit seul par la
 * fabrique fournie (les memes fonctions que le jeu), cadre automatiquement sur sa boite englobante, eclaire par
 * deux lumieres fixes, vu de trois quarts, sur fond transparent.
 *
 * Les materiaux du modele sont CLONES pour le rendu (un clone perd les greffes de shader du jeu : ombre de
 * contact, brume, reperes), puis liberes : le modele du jeu et ses materiaux partages ne sont jamais modifies.
 */
export interface ThumbnailOptions {
  /** Cote de l'image en pixels CSS (rendue a 2x). */
  size?: number;
  /** Direction de vue (du modele vers la camera), avant normalisation. Defaut : trois quarts face, plongeant. */
  view?: readonly [number, number, number];
  /** Marge autour du modele (1 = au ras de sa sphere englobante). */
  margin?: number;
  /** Vrai : le modele est rendu avec ses PROPRES materiaux (unites : materiau par instance, qui porte la teinte
   *  du camp ; un clone la perdrait). Ils sont liberes apres le rendu. Faux (defaut) : materiaux clones. */
  ownMaterials?: boolean;
}

/** Une vignette a produire : cle de cache (type et variante visuelle), fabrique du modele, options de rendu. */
export interface ThumbnailSpec {
  key: string;
  factory: () => THREE.Object3D | null;
  options?: ThumbnailOptions;
}

const DEFAULT_SIZE = 96;
const DEFAULT_VIEW: readonly [number, number, number] = [0.62, 0.72, 1];

let renderer: THREE.WebGLRenderer | null = null;
let queue: Promise<unknown> = Promise.resolve();
let pending = 0;
/** Cle -> image prete, ou null (en cours, ou modele indisponible). */
const ready = new Map<string, string | null>();
/** Images DEJA DECODEES (gardees en memoire) des vignettes preparees : un premier affichage ne decode plus rien. */
const decoded = new Map<string, HTMLImageElement>();

/** Compteurs (tests, diagnostic) : rendus faits, temps de rendu cumule, moteurs de rendu crees, rendus demandes
 *  par l'interface hors preparation (une vignette manquante au moment d'un affichage). */
export const hudThumbnailStats = { renders: 0, renderMs: 0, contexts: 0, onDemand: 0 };

/** Rend la main au navigateur environ toutes les YIELD_MS de rendus : l'ecran de chargement reste anime pendant la
 *  preparation, sans attendre une tache par vignette. */
const YIELD_MS = 25;
let lastYield = 0;
const yieldFrame = (): Promise<void> | void => {
  if (performance.now() - lastYield < YIELD_MS) return;
  return new Promise((resolve) => setTimeout(() => {
    lastYield = performance.now();
    resolve();
  }, 0));
};

function enqueue(spec: ThumbnailSpec): void {
  ready.set(spec.key, null);
  pending++;
  queue = queue
    .then(yieldFrame)
    .then(() => {
      const model = spec.factory();
      if (model) ready.set(spec.key, render(model, spec.options ?? {}));
    })
    .catch(() => undefined)
    .finally(() => {
      if (--pending === 0) release();
    });
}

/**
 * Vignette de la cle `key`, ou null tant qu'elle n'est pas prete (ou si le modele manque). Toutes les vignettes de
 * l'interface sont normalement PREPAREES au lancement d'une partie (prepareHudThumbnails) : cet appel ne fait alors
 * que lire le cache. Une cle absente (cas imprevu) est encore rendue a la demande, en file, et comptee
 * (hudThumbnailStats.onDemand).
 */
export function hudThumbnail(key: string, factory: () => THREE.Object3D | null, options: ThumbnailOptions = {}): string | null {
  const cached = ready.get(key);
  if (cached !== undefined) return cached;
  hudThumbnailStats.onDemand++;
  enqueue({ key, factory, options });
  return null;
}

/**
 * PREPARATION (2026-11-23, gel des premieres selections) : produit, derriere l'ecran de chargement, toutes les
 * vignettes du catalogue `specs` qui ne sont pas deja en cache, puis DECODE leurs images, jusqu'a ce qu'elles
 * soient pretes a l'affichage. Une seule fois par cle pour la session : une nouvelle partie ne refait que les
 * cles nouvelles (par exemple une ressource propre a une carte). Un seul moteur de rendu auxiliaire, cree au
 * premier rendu, libere des que la file est vide ; aucun rendu continu. `onProgress` : part faite (0 a 1).
 */
export async function prepareHudThumbnails(specs: readonly ThumbnailSpec[], onProgress?: (fraction: number) => void): Promise<{ added: number; ms: number }> {
  const t0 = performance.now();
  const missing = specs.filter((s) => !ready.has(s.key));
  let done = 0;
  for (const spec of missing) {
    enqueue(spec);
    queue = queue.then(() => onProgress?.(++done / Math.max(1, missing.length)));
  }
  await queue;
  await Promise.all(specs.map((s) => {
    const url = ready.get(s.key);
    if (!url || decoded.has(s.key)) return undefined;
    const img = new Image();
    img.src = url;
    decoded.set(s.key, img);
    return img.decode().catch(() => undefined);
  }));
  return { added: missing.length, ms: performance.now() - t0 };
}

function render(model: THREE.Object3D, options: ThumbnailOptions): string {
  const size = options.size ?? DEFAULT_SIZE;
  const t0 = performance.now();
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(2);
    hudThumbnailStats.contexts++;
  }
  renderer.setSize(size, size, false);

  // Pose de repos d'un modele anime (unites) : garde de combat, un peu entree dans le clip.
  const actions = model.userData['riggedActions'] as Record<string, THREE.AnimationAction> | undefined;
  const mixer = model.userData['riggedMixer'] as THREE.AnimationMixer | undefined;
  if (actions && mixer) {
    actions['idle']?.stop();
    (actions['combatIdle'] ?? actions['idle'])?.play();
    mixer.update(0.4);
  }
  // Materiaux propres au rendu de la vignette.
  const clones: THREE.Material[] = [];
  const originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    if (options.ownMaterials) {
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) clones.push(m);
      return;
    }
    originals.set(mesh, mesh.material);
    const clone = (m: THREE.Material): THREE.Material => {
      const c = m.clone();
      if (THUMBNAIL_LIFT !== 1 && AMBIANCE_TINTED_MATERIALS.has(c.name) && 'color' in c) (c as THREE.MeshStandardMaterial).color.multiplyScalar(THUMBNAIL_LIFT);
      clones.push(c);
      return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(clone) : clone(mesh.material);
  });

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7a705f, 2.1));
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.6);
  sun.position.set(-1.6, 3.2, 2.4);
  scene.add(sun);
  scene.add(model);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 0.05) * (options.margin ?? 1.02);
  const camera = new THREE.OrthographicCamera(-radius, radius, radius, -radius, 0.01, radius * 40);
  const view = options.view ?? DEFAULT_VIEW;
  const dir = new THREE.Vector3(view[0], view[1], view[2]).normalize();
  camera.position.copy(sphere.center).addScaledVector(dir, radius * 12);
  camera.lookAt(sphere.center);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');

  scene.remove(model);
  for (const [mesh, material] of originals) mesh.material = material;
  for (const c of clones) c.dispose();
  if (mixer) {
    mixer.stopAllAction();
    mixer.uncacheRoot(mixer.getRoot());
  }
  hudThumbnailStats.renders++;
  hudThumbnailStats.renderMs += performance.now() - t0;
  return url;
}

function release(): void {
  renderer?.dispose();
  renderer?.forceContextLoss();
  renderer = null;
}
