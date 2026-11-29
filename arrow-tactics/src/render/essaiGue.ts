import * as THREE from 'three';
import { isLiquidWaterSurface, isWaterSurface } from '../config/groundSurfaces';
import { cellKey, type MapDef } from '../config/mapDef';
import { applyContactShading } from './contactMap';
import type { InstancedDecor } from './decorInstancing';
import { ESSAI_ETAT, ESSAI_G84, surEssai } from './essaiG84';
import type { WaterField } from './waterField';

/**
 * ESSAI G84 : GUE REDESSINE, partie « objets » (le fond, les remous et les acces sont dessines par les shaders :
 * render/waterField.ts E2_MAP et render/essaiSols.ts). Purement visuel et deterministe (hachage de la position et de
 * la graine de la carte) : ni MapDef, ni la simulation, ni la navigation ne changent ; le passage reste exactement
 * les cases de gue de la carte.
 *
 * PIERRES : les dalles plates du temoin (decors `rock_smallFlat*` de la carte) sont MASQUEES tant que le gue d'essai
 * est actif, et remplacees par des pierres rondes de tailles variees posees dans l'eau PROFONDE, juste a l'amont et
 * a l'aval du passage : elles bordent le gue des deux cotes (on lit sa largeur) et laissent la voie libre aux unites.
 * Quelques galets a peine emerges ponctuent le haut-fond. Une seule geometrie, un InstancedMesh par plateau.
 *
 * OBJETS DANS L'EAU : pierres, roseaux et nenuphars sont inscrits dans le champ auxiliaire de l'eau (ronds calmes sur
 * les lacs, sillage dans le courant).
 */
function hash(x: number, z: number, salt: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

interface Pierre { x: number; z: number; r: number; tint: number; mousse: boolean; rot: number }

let geometry: THREE.BufferGeometry | null = null;
let material: THREE.MeshLambertMaterial | null = null;

/** Pierre low-poly : icosaedre aplati, sommets decales (deterministe), bas assombri (ligne d'eau mouillee). */
function pierreGeometry(): THREE.BufferGeometry {
  if (geometry) return geometry;
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  // Sommets partages : meme decalage pour une meme position (pas de fente entre les faces).
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 0.82 + 0.36 * hash(Math.round(x * 97), Math.round(z * 89) + Math.round(y * 83) * 7, 5);
    pos.setXYZ(i, x * k, y * k * 0.62, z * k);
  }
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = THREE.MathUtils.lerp(0.5, 1, THREE.MathUtils.smoothstep(pos.getY(i), 0.02, 0.3));
    colors.set([c, c, c], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  geometry = g;
  return g;
}

function pierreMaterial(): THREE.MeshLambertMaterial {
  if (material) return material;
  material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  material.color.setRGB(0.36, 0.35, 0.33, THREE.LinearSRGBColorSpace);
  applyContactShading(material);
  return material;
}

interface EssaiPlateau { stones: THREE.InstancedMesh | null; decor: InstancedDecor | null; dalles: Set<string>; water: WaterField; base: { x: number; z: number; r: number; dalle?: boolean }[]; pierres: Pierre[] }
const plateaux = new WeakMap<WaterField, EssaiPlateau>();
let actif: EssaiPlateau | null = null;

const rk = (x: number, z: number) => `${Math.round(x * 4)},${Math.round(z * 4)}`;

/** Montre ou cache les pierres d'essai et les dalles du temoin du plateau actif, et met a jour le champ des objets. */
function appliquer(): void {
  const p = actif;
  if (!p) return;
  const on = ESSAI_ETAT.gue;
  if (p.stones) p.stones.visible = on;
  p.decor?.setMasked((x, z) => p.dalles.has(rk(x, z)), on);
  // SUITE DE G84 (ecume animee) : une dalle masquee ne fait plus d'ecume (G84 teste : elle en faisait encore).
  const base = on && ESSAI_ETAT.ecume ? p.base.filter((o) => !o.dalle) : p.base;
  p.water.stampObjects(on ? [...base, ...p.pierres.filter((s) => s.r > 0.2).map((s) => ({ x: s.x, z: s.z, r: s.r * 0.85 }))] : p.base);
}
if (ESSAI_G84) surEssai(appliquer);

/** Plateau devenu actif (render/waterField.ts setActiveWaterField). */
export function essaiEauActive(field: WaterField | null): void {
  actif = field ? plateaux.get(field) ?? null : null;
  appliquer();
}

/** Prepare l'essai pour un plateau : pierres du gue (groupe renvoye, a ajouter au plateau) et objets dans l'eau. */
export function essaiPlateau(map: MapDef, water: WaterField, decor: InstancedDecor | null): THREE.Group {
  const group = new THREE.Group();
  group.name = 'essai-g84';
  const seed = map.generator?.seed ?? 1;
  const ford = new Set<string>(), deep = new Set<string>();
  for (const s of map.surfaceCells ?? []) {
    if (!isLiquidWaterSurface(s.surface)) continue;
    (isWaterSurface(s.surface) ? deep : ford).add(cellKey(s.x, s.z));
  }
  // Objets du temoin poses dans l'eau ; dalles plates des gues (a masquer quand le gue d'essai est actif).
  const base: { x: number; z: number; r: number; dalle?: boolean }[] = [];
  const dalles = new Set<string>();
  for (const o of map.obstacles) {
    if (o.kind !== 'prop' || o.x === undefined || o.z === undefined) continue;
    const k = cellKey(Math.floor(o.x), Math.floor(o.z));
    const model = o.propModel ?? '';
    if (model.startsWith('rock_smallFlat') && ford.has(k)) { dalles.add(rk(o.x, o.z)); base.push({ x: o.x, z: o.z, r: 0.28, dalle: true }); }
    else if (model.startsWith('kaykit_waterlily') && (deep.has(k) || ford.has(k))) base.push({ x: o.x, z: o.z, r: 0.26 });
    else if (model.startsWith('kaykit_waterplant') && (deep.has(k) || ford.has(k))) base.push({ x: o.x, z: o.z, r: 0.12 });
  }
  // Pierres d'essai : dans l'eau profonde qui borde le gue (amont et aval), et quelques galets sur le haut-fond.
  const pierres: Pierre[] = [];
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  for (const s of map.surfaceCells ?? []) {
    if (isLiquidWaterSurface(s.surface) && !isWaterSurface(s.surface)) {
      for (const [dx, dz] of N4) {
        if (!deep.has(cellKey(s.x + dx, s.z + dz))) continue;
        const h = hash(s.x * 2 + dx, s.z * 2 + dz, seed + 11);
        if (h > 0.78) continue;
        const big = hash(s.x + dx * 3, s.z + dz * 3, seed + 13) < 0.22;
        const r = big ? 0.42 + 0.2 * hash(s.x, s.z + dx, seed + 17) : 0.2 + 0.2 * hash(s.x + dz, s.z, seed + 19);
        const along = (hash(s.x + dx, s.z + dz, seed + 23) - 0.5) * 0.7;
        const out = 0.72 + 0.28 * hash(s.x - dx, s.z - dz, seed + 29) + (big ? 0.15 : 0);
        pierres.push({ x: s.x + 0.5 + dx * out + (dx === 0 ? along : 0), z: s.z + 0.5 + dz * out + (dz === 0 ? along : 0), r, tint: 0.82 + 0.3 * hash(s.x, s.z, seed + 31 + dx * 3 + dz), mousse: hash(s.x * 3 + dx, s.z * 3 + dz, seed + 37) < 0.18, rot: hash(s.x + dx * 5, s.z + dz * 5, seed + 41) * Math.PI * 2 });
      }
      if (hash(s.x, s.z, seed + 43) < 0.2) pierres.push({ x: s.x + 0.2 + 0.6 * hash(s.x, s.z, seed + 47), z: s.z + 0.2 + 0.6 * hash(s.x, s.z, seed + 53), r: 0.09 + 0.08 * hash(s.x, s.z, seed + 59), tint: 0.9 + 0.25 * hash(s.x, s.z, seed + 61), mousse: false, rot: hash(s.x, s.z, seed + 67) * 6.283 });
    }
  }
  let stones: THREE.InstancedMesh | null = null;
  if (pierres.length > 0) {
    stones = new THREE.InstancedMesh(pierreGeometry(), pierreMaterial(), pierres.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    pierres.forEach((s, i) => {
      q.setFromAxisAngle(up, s.rot);
      const sx = s.r * (0.9 + 0.3 * hash(i, 3, seed + 71)), sz = s.r * (0.9 + 0.3 * hash(i, 7, seed + 73));
      m.compose(new THREE.Vector3(s.x, s.r * 0.06, s.z), q, new THREE.Vector3(sx, s.r * (0.85 + 0.4 * hash(i, 11, seed + 79)), sz));
      stones!.setMatrixAt(i, m);
      if (s.mousse) c.setRGB(0.62 * s.tint, 0.84 * s.tint, 0.5 * s.tint, THREE.LinearSRGBColorSpace);
      else c.setRGB(s.tint, s.tint * 0.98, s.tint * 0.94, THREE.LinearSRGBColorSpace);
      stones!.setColorAt(i, c);
    });
    stones.instanceMatrix.needsUpdate = true;
    if (stones.instanceColor) stones.instanceColor.needsUpdate = true;
    stones.castShadow = true;
    stones.receiveShadow = true;
    stones.visible = false;
    stones.computeBoundingSphere();
    stones.computeBoundingBox();
    group.add(stones);
  }
  plateaux.set(water, { stones, decor, dalles, water, base, pierres });
  return group;
}
