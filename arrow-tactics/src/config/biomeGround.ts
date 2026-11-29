import { biomeDef, BIOMES, type BiomeDef, type BiomeGroundLayer } from '../data/biomes';
import { transitionCoord, transitionWeights } from './essaiBiomes';
import { isLiquidWaterSurface, type GroundTextureId } from './groundSurfaces';
import { computeMapCellBounds, resolveMapCells, type MapDef } from './mapDef';
import { fbm, smoothstep, valueNoise } from './maps/proceduralNoise';

/**
 * SOL NATUREL D'UN BIOME (2026-11-24, G83 ; data/biomes.ts) : poids des couches de matieres de chaque case de la
 * carte, calcules depuis la carte elle-meme (graine, arbres, eau), sans aucune case peinte en plus. Pur et
 * deterministe : la meme carte donne le meme sol dans la partie, l'apercu de l'editeur et la minimap.
 * Lu par le rendu (render/groundDemo.ts : texture des poids, une valeur par case, lue en lineaire avec un bord
 * irregulier) et par la minimap (classe de sol dominante). Les cases PEINTES gardent leur surface.
 */
export interface BiomeGroundField {
  biome: BiomeDef;
  /** Coin (cases) et taille de la grille. */
  minX: number;
  minZ: number;
  width: number;
  height: number;
  /** RGBA par case : poids des couches 1 a 3 (0 a 255) ; A : densite des touffes d'herbe (0 a 255 pour 0 a 2). */
  data: Uint8Array;
  /** Matieres : base puis couches 1 a 3. */
  layers: GroundTextureId[];
}

/** Rayon (cases) du voisinage ou se comptent les arbres (couches `woods` et `open`). */
const TREE_REACH = 3;

/** Distance (cases, chanfrein) a la case source la plus proche, grille w x h. */
function distanceField(w: number, h: number, src: Uint8Array): Float32Array {
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = src[i] ? 0 : 1e9;
  const D2 = Math.SQRT2;
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const i = z * w + x;
    let v = d[i]!;
    if (x > 0) v = Math.min(v, d[i - 1]! + 1);
    if (z > 0) { v = Math.min(v, d[i - w]! + 1); if (x > 0) v = Math.min(v, d[i - w - 1]! + D2); if (x < w - 1) v = Math.min(v, d[i - w + 1]! + D2); }
    d[i] = v;
  }
  for (let z = h - 1; z >= 0; z--) for (let x = w - 1; x >= 0; x--) {
    const i = z * w + x;
    let v = d[i]!;
    if (x < w - 1) v = Math.min(v, d[i + 1]! + 1);
    if (z < h - 1) { v = Math.min(v, d[i + w]! + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1]! + D2); if (x > 0) v = Math.min(v, d[i + w - 1]! + D2); }
    d[i] = v;
  }
  return d;
}

/** Poids (0 a 1) d'une couche a la case (x, z). */
function layerWeight(layer: BiomeGroundLayer, seed: number, x: number, z: number, waterDist: number, trees: number): number {
  const f = layer.field;
  const rough = layer.rough ? (valueNoise(seed + 7919, x / 2.6, z / 2.6) - 0.5) * layer.rough : 0;
  let v: number;
  if (f.kind === 'noise') v = smoothstep(f.from, f.to, fbm(seed + f.salt * 977, x / f.scale, z / f.scale) + rough);
  else if (f.kind === 'bank') v = 1 - smoothstep(f.full, f.range, waterDist - rough * 4);
  else if (f.kind === 'woods') v = smoothstep(f.from, f.full, trees + rough * 6);
  // ESSAI (transition entre biomes) : la limite de la region est morcelee par plaques (bruit de 14 cases), puis
  // par le bruit fin commun : le sol change par taches qui se rarefient, jamais par une ligne.
  else if (f.kind === 'region') v = smoothstep(f.from, f.to, f.side * transitionCoord(seed, x, z) + (fbm(seed + 917, x / 14, z / 14) - 0.5) * 0.9 + rough * 1.6);
  else v = 1 - smoothstep(f.full, f.to, trees + rough * 6);
  return v * (layer.strength ?? 1);
}

/** Sol naturel de la carte (null : pas de biome, environnement de reference). */
export function biomeGroundField(map: MapDef): BiomeGroundField | null {
  const biome = biomeDef(map.generator?.biome);
  if (!biome) return null;
  const seed = map.generator?.seed ?? 0;
  const cells = resolveMapCells(map);
  const b = computeMapCellBounds([...cells]);
  const minX = b.minX, minZ = b.minZ;
  const W = b.maxX - b.minX + 1, H = b.maxZ - b.minZ + 1;
  const at = (x: number, z: number) => (z - minZ) * W + (x - minX);
  // Eau (et gues) : distance de chaque case.
  const wet = new Uint8Array(W * H);
  for (const s of map.surfaceCells ?? []) if (isLiquidWaterSurface(s.surface) && s.x >= minX && s.z >= minZ && s.x - minX < W && s.z - minZ < H) wet[at(s.x, s.z)] = 1;
  const waterDist = distanceField(W, H, wet);
  // Arbres : nombre dans un carre de 2 x TREE_REACH + 1 cases (somme glissante).
  const tree = new Uint16Array(W * H);
  for (const o of map.obstacles) {
    if (o.kind !== 'tree') continue;
    const x = Math.floor(o.x ?? o.cornerX ?? 0), z = Math.floor(o.z ?? o.cornerZ ?? 0);
    if (x >= minX && z >= minZ && x - minX < W && z - minZ < H) tree[at(x, z)]!++;
  }
  const rowSum = new Uint16Array(W * H);
  for (let z = 0; z < H; z++) {
    let s = 0;
    for (let x = -TREE_REACH; x < W; x++) {
      if (x + TREE_REACH < W) s += tree[z * W + x + TREE_REACH]!;
      if (x - TREE_REACH - 1 >= 0) s -= tree[z * W + x - TREE_REACH - 1]!;
      if (x >= 0) rowSum[z * W + x] = s;
    }
  }
  const treeCount = new Uint16Array(W * H);
  for (let x = 0; x < W; x++) {
    let s = 0;
    for (let z = -TREE_REACH; z < H; z++) {
      if (z + TREE_REACH < H) s += rowSum[(z + TREE_REACH) * W + x]!;
      if (z - TREE_REACH - 1 >= 0) s -= rowSum[(z - TREE_REACH - 1) * W + x]!;
      if (z >= 0) treeCount[z * W + x] = s;
    }
  }
  const data = new Uint8Array(W * H * 4);
  const layers = biome.layers.slice(0, 3);
  for (const c of cells) {
    const i = at(c.x, c.z);
    const wd = waterDist[i]!, tc = treeCount[i]!;
    for (let k = 0; k < layers.length; k++) data[i * 4 + k] = Math.round(Math.min(1, Math.max(0, layerWeight(layers[k]!, seed, c.x, c.z, wd, tc))) * 255);
    // Touffes : densite du biome ; desert : pres de l'eau seulement.
    const only = biome.tufts.waterOnly;
    let tufts = biome.tufts.density * (only ? 0.15 + 0.85 * (1 - smoothstep(only * 0.5, only, wd)) : 1);
    // ESSAI (transition entre biomes) : densite des trois biomes, selon la region.
    if (biome.id === 'transition') { const w = transitionWeights(seed, c.x, c.z); tufts = w.foret * BIOMES.foret.tufts.density + w.clairiere * BIOMES.clairiere.tufts.density + w.aride * BIOMES.aride.tufts.density; }
    data[i * 4 + 3] = Math.round(Math.min(2, tufts) * 127.5);
  }
  return { biome, minX, minZ, width: W, height: H, data, layers: [biome.base, ...layers.map((l) => l.matiere)] };
}

/** Matiere dominante de la case (x, z) (minimap), ou null hors de la grille. */
export function biomeGroundAt(field: BiomeGroundField, x: number, z: number): GroundTextureId | null {
  const cx = x - field.minX, cz = z - field.minZ;
  if (cx < 0 || cz < 0 || cx >= field.width || cz >= field.height) return null;
  const o = (cz * field.width + cx) * 4;
  // Couches posees dans l'ordre : la derniere au-dessus de la moitie l'emporte.
  let layer = field.layers[0]!;
  for (let k = 0; k < field.layers.length - 1; k++) if (field.data[o + k]! >= 128) layer = field.layers[k + 1]!;
  return layer;
}

/** Densite des touffes d'herbe de la case (1 : reference), 1 sans champ. */
export function biomeTuftDensity(field: BiomeGroundField | null, x: number, z: number): number {
  if (!field) return 1;
  const cx = x - field.minX, cz = z - field.minZ;
  if (cx < 0 || cz < 0 || cx >= field.width || cz >= field.height) return 1;
  return field.data[(cz * field.width + cx) * 4 + 3]! / 127.5;
}
