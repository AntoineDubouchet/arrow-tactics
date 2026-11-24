import * as THREE from 'three';
import { ambiance } from './ambiance';
import { groundDemoMode } from './groundDemo';
import { JOIN, shapeDistance, shapesBounds, smoothUnion, type DirtShape } from '../data/settlementShapes';

/**
 * MASQUE CONTINU DES CHEMINS (2026-11-29, G77 ; ambiance d'essai `?ambiance=sousbois-nuit`, render/ambiance.ts
 * `pathMask`). La terre battue du village (data/villagePaths.ts) et des constructions (render/settlementGround.ts) est
 * decrite par des formes continues ; la carte en garde une version EN CASES (MapDef.surfaceCells), lue par la
 * minimap, l'editeur et le rendu officiel. Une case est peinte si son centre est dans la forme : sur un chemin d'une
 * case de large, ce passage a la grille fait alterner une et deux cases (et plus aux jonctions), d'ou des chemins
 * qui gonflent et retrecissent.
 *
 * Ici, l'HABILLAGE ne lit plus ces cases : les cases de chemin sont dessinees en herbe et le shader de l'herbe
 * (render/groundLook.ts, define GROUND_PATHMASK) y peint la terre d'apres une DISTANCE SIGNEE aux formes, stockee
 * dans une texture (TEXELS points par case, interpolation lineaire) : bord net et regulier, independant de la taille
 * des cases. Les abords y sont compacts (style SETTLEMENT_MASK_STYLE). Grille de construction et de navigation,
 * donnees de la carte et minimap inchangees. Sans `pathMask` dans l'ambiance : rien n'est active.
 * Gamme de sols (G80, render/groundDemo.ts, `?matieres=gamme`) : actif aussi de jour (`ambiance=sousbois`), pour
 * comparer chaque matiere avec les memes chemins de nuit et de jour.
 */
const ACTIVE = ambiance()?.pathMask === true || groundDemoMode() === 'gamme';
/** Points d'echantillonnage par case, et distance encodee (cases, +/-RANGE). */
const TEXELS = 4;
const RANGE = 1.5;
const MAX_SIZE = 2048;
/** Paquets (cases) pour ne calculer que les formes proches d'un point. */
const BUCKET = 4;

export function pathMaskActive(): boolean {
  return ACTIVE;
}

const empty = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
empty.needsUpdate = true;

/** Uniformes partages par tous les materiaux d'herbe (render/groundLook.ts). */
export const pathMaskUniforms = {
  pathMaskTex: { value: empty as THREE.Texture },
  /** Coin (monde) de la texture et inverse de sa taille (monde). */
  pathMaskRect: { value: new THREE.Vector4(0, 0, 0, 0) },
  pathMaskOn: { value: 0 },
};

let villageShapes: DirtShape[] = [];
let settlementShapes: DirtShape[] = [];
let hiddenVillage = new Set<string>();
let hiddenSettlement = new Set<string>();

/** Cases de chemin de la carte dessinees en herbe (le masque y peint la terre). */
export function pathMaskHidden(): (key: string) => boolean {
  return (key) => hiddenVillage.has(key) || hiddenSettlement.has(key);
}

/** Formes du village (camp de depart) et cases de la carte qu'elles remplacent : a chaque nouveau plateau. */
export function setVillagePathMask(shapes: DirtShape[], hiddenCells: Iterable<string>): void {
  if (!ACTIVE) return;
  villageShapes = shapes;
  settlementShapes = [];
  hiddenVillage = new Set(hiddenCells);
  hiddenSettlement = new Set();
  rebuild();
}

/** Formes des constructions du joueur et cases qu'elles remplacent (a chaque repeinte). */
export function setSettlementPathMask(shapes: DirtShape[], hiddenCells: Iterable<string>): void {
  if (!ACTIVE) return;
  settlementShapes = shapes;
  hiddenSettlement = new Set(hiddenCells);
  rebuild();
}

/** Mesures (tests, diagnostic). */
export const pathMaskStats = { builds: 0, lastMs: 0, width: 0, height: 0 };

function rebuild(): void {
  const t0 = performance.now();
  const shapes = [...villageShapes, ...settlementShapes];
  if (shapes.length === 0) {
    pathMaskUniforms.pathMaskOn.value = 0;
    return;
  }
  const b = shapesBounds(shapes, RANGE + JOIN + 1);
  const w = Math.min(MAX_SIZE, Math.ceil((b.maxX - b.minX) * TEXELS));
  const h = Math.min(MAX_SIZE, Math.ceil((b.maxZ - b.minZ) * TEXELS));
  const sx = (b.maxX - b.minX) / w, sz = (b.maxZ - b.minZ) / h;
  // Paquets : chaque forme dans les paquets que touche sa boite (elargie de la portee utile), ordre d'origine.
  const bw = Math.ceil((b.maxX - b.minX) / BUCKET), bh = Math.ceil((b.maxZ - b.minZ) / BUCKET);
  const buckets: number[][] = Array.from({ length: bw * bh }, () => []);
  shapes.forEach((s, i) => {
    const r = shapesBounds([s], RANGE + JOIN);
    for (let z = Math.max(0, Math.floor((r.minZ - b.minZ) / BUCKET)); z <= Math.min(bh - 1, Math.floor((r.maxZ - b.minZ) / BUCKET)); z++) {
      for (let x = Math.max(0, Math.floor((r.minX - b.minX) / BUCKET)); x <= Math.min(bw - 1, Math.floor((r.maxX - b.minX) / BUCKET)); x++) buckets[z * bw + x]!.push(i);
    }
  });
  const data = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    const pz = b.minZ + (j + 0.5) * sz;
    for (let i = 0; i < w; i++) {
      const px = b.minX + (i + 0.5) * sx;
      const list = buckets[Math.min(bh - 1, Math.floor((pz - b.minZ) / BUCKET)) * bw + Math.min(bw - 1, Math.floor((px - b.minX) / BUCKET))]!;
      let d = Infinity;
      for (const k of list) {
        const e = shapeDistance(shapes[k]!, px, pz);
        d = d === Infinity ? e : smoothUnion(d, e, JOIN);
      }
      const v = d === Infinity ? 1 : Math.max(0, Math.min(1, d / RANGE * 0.5 + 0.5));
      data[j * w + i] = Math.round(v * 255);
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  const old = pathMaskUniforms.pathMaskTex.value;
  pathMaskUniforms.pathMaskTex.value = tex;
  if (old !== empty) old.dispose();
  pathMaskUniforms.pathMaskRect.value.set(b.minX, b.minZ, 1 / (b.maxX - b.minX), 1 / (b.maxZ - b.minZ));
  pathMaskUniforms.pathMaskOn.value = 1;
  pathMaskStats.builds++;
  pathMaskStats.lastMs = performance.now() - t0;
  pathMaskStats.width = w;
  pathMaskStats.height = h;
}

/** Distance encodee (cases) : constantes reprises par le shader. */
export const PATH_MASK_RANGE = RANGE;
