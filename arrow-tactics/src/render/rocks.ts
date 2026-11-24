import * as THREE from 'three';
import { obstacleCenter, TILE, type ObstacleDef } from '../config/constants';
import { depositModelWidth, depositYaw } from '../config/resourceNodes';
import { cloneScaledTo, type EnvironmentAssets } from './assetLibrary';
import { applyContactShading } from './contactMap';

/** Modele du gros gisement (2026-11-02, demande d'Antoine : « Rocher E » du
 *  catalogue Nature de l'editeur). */
export const DEPOSIT_ROCK_MODEL = 'kaykit_rock_single_E';

// Largeur du rocher : config/resourceNodes.ts, depositModelWidth (2026-11-24, G72 : rochers agrandis de 30 %,
// normal 2,47 cases pour un 2 x 2, petit 1,56 case ; la meme valeur fixe l'encombrement : collision des deux bouts, emplacements, anneaux). Le
// rocher ENTIER est mis a l'echelle : eclats, filons et pepites du gisement d'or (geometries dans le repere du
// modele) grandissent avec lui, leur composition ne change pas.

/**
 * Habillage du GISEMENT D'OR (passe visuelle du 2026-11-23, demande d'Antoine). Le rocher KayKit reste le coeur du
 * gisement (meme famille que le gisement de pierre) ; ce qui le distingue est ajoute autour et dessus :
 *  - SILHOUETTE : trois eclats de roche sombre, dresses et inclines contre le rocher : le contour devient dentele,
 *    different du galet rond du gisement de pierre, reconnaissable de loin ;
 *  - MATIERE : ces eclats sont plus sombres et plus froids que le rocher : l'or s'en detache ;
 *  - OR (reparti le 2026-11-23, retour d'Antoine) : quelques PETITS amas irreguliers de pepites aplaties, de tailles
 *    variees — un au sommet, decentre (toujours visible de la camera), d'autres sur des faces differentes, dans les
 *    interstices au pied des eclats — un FILON fin en zigzag ; matiere doree claire, peu metallique et legerement
 *    emissive : elle reste jaune a l'ombre du rocher et sous la brume ;
 *  - POSE AU SOL : deux ou trois petits groupes de pepites et des eclats de roche au pied, dans l'emprise.
 *
 * Rendu : tout l'or d'un gisement tient dans UNE geometrie fusionnee (couleurs par sommet), tous les eclats dans
 * une autre ; trois variantes, calculees une fois dans le repere du modele puis PARTAGEES par tous les gisements
 * (echelle et orientation de chaque gisement s'appliquent par-dessus). Deux materiaux en tout. Un gisement =
 * le rocher + 2 maillages instanciables, contre une quinzaine de maillages a geometrie unique avant.
 * Emprise, quantites, collisions et generation : inchangees (ce fichier ne dessine que le modele).
 */
const GOLD_VARIANTS = 3;
const GOLD_BRIGHT = new THREE.Color(0xffd84f);
const GOLD_MID = new THREE.Color(0xf2b62e);
const GOLD_DEEP = new THREE.Color(0xc4841a);
const SHARD_DARK = new THREE.Color(0x55535d);
const SHARD_MID = new THREE.Color(0x73717b);
const SHARD_LIGHT = new THREE.Color(0x9a98a2);

const goldMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.38, emissive: 0x5c3c00, flatShading: true });
const shardMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.95, flatShading: true });
// Ombre de contact et voile de brume (render/contactMap.ts, rendu officiel 2026-11-07).
applyContactShading(goldMaterial);
applyContactShading(shardMaterial);

/** Geometries d'une variante, dans le repere LOCAL du modele du rocher. */
const goldVariants = new Map<number, { gold: THREE.BufferGeometry; shards: THREE.BufferGeometry }>();

/** Petit hachage deterministe (aspect stable d'une variante). */
function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface MeshBuffers { positions: number[]; colors: number[] }

/** Ajoute une geometrie (non indexee) transformee, coloree par sommet. */
function append(out: MeshBuffers, source: THREE.BufferGeometry, matrix: THREE.Matrix4, color: (y: number) => THREE.Color): void {
  const position = source.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const c = color(v.y);
    v.applyMatrix4(matrix);
    out.positions.push(v.x, v.y, v.z);
    out.colors.push(c.r, c.g, c.b);
  }
}

function toGeometry(buffers: MeshBuffers, toLocal: THREE.Matrix4): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(buffers.colors, 3));
  geometry.applyMatrix4(toLocal);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

/** Or et eclats de la variante `variant`, calcules sur `rock` (rocher pose a l'origine, deja mis a l'echelle et
 *  oriente) puis ramenes dans son repere local : valables pour tout autre clone du meme modele. */
function buildGoldVariant(rock: THREE.Object3D, variant: number): { gold: THREE.BufferGeometry; shards: THREE.BufferGeometry } {
  rock.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(rock);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const meshes: THREE.Mesh[] = [];
  rock.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  const raycaster = new THREE.Raycaster();
  const rand = seeded(7919 * (variant + 1));
  const R = Math.max(size.x, size.z) / 2;
  const H = size.y;
  const ground = box.min.y;
  const gold: MeshBuffers = { positions: [], colors: [] };
  const shards: MeshBuffers = { positions: [], colors: [] };
  const crystal = new THREE.OctahedronGeometry(1, 0).toNonIndexed();
  const nugget = new THREE.IcosahedronGeometry(1, 0).toNonIndexed();
  const spire = new THREE.CylinderGeometry(0.5, 1, 1, 5, 1).toNonIndexed();
  const tint = new THREE.Color();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);

  /** Point de la paroi vu depuis l'exterieur a l'azimut `a` et a la hauteur relative `h`, avec sa normale. */
  const onFlank = (a: number, h: number): { point: THREE.Vector3; normal: THREE.Vector3 } | null => {
    const y = ground + H * h;
    const from = new THREE.Vector3(center.x + Math.cos(a) * R * 2.2, y, center.z + Math.sin(a) * R * 2.2);
    raycaster.set(from, new THREE.Vector3(center.x, y, center.z).sub(from).normalize());
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (!hit) return null;
    const normal = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(Math.cos(a), 0.3, Math.sin(a)).normalize();
    return { point: hit.point.clone(), normal };
  };
  /** Point du dessus du rocher a la verticale de (x, z). */
  const onTop = (x: number, z: number): { point: THREE.Vector3; normal: THREE.Vector3 } | null => {
    raycaster.set(new THREE.Vector3(x, ground + H * 3, z), new THREE.Vector3(0, -1, 0));
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (!hit) return null;
    return { point: hit.point.clone(), normal: hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : UP.clone() };
  };
  const goldTone = (bias: number) => (y: number): THREE.Color => {
    // Pointe claire, base plus profonde : chaque cristal a du volume sous la lumiere.
    const k = Math.min(1, Math.max(0, y * 0.5 + 0.5)) * 0.7 + bias * 0.3;
    return k < 0.5 ? tint.copy(GOLD_DEEP).lerp(GOLD_MID, k / 0.5) : tint.copy(GOLD_MID).lerp(GOLD_BRIGHT, (k - 0.5) / 0.5);
  };
  /** Amas dore pose sur la roche : `count` pepites trapues serrees autour du point (une plus grosse au centre),
   *  et, si `crystals` > 0, autant de cristaux courts qui en sortent. */
  const cluster = (at: { point: THREE.Vector3; normal: THREE.Vector3 }, scale: number, count: number, crystals = 0): void => {
    const t1 = new THREE.Vector3().crossVectors(at.normal, Math.abs(at.normal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
    const t2 = new THREE.Vector3().crossVectors(at.normal, t1);
    // Amas IRREGULIER (2026-11-23) : pepites de tailles variees, ecartees inegalement, APLATIES contre la roche
    // (hauteur 0,55 a 0,7 de leur largeur, le long de la normale) : elles affleurent au lieu de former un tas.
    const basis = new THREE.Matrix4().makeBasis(t1, at.normal, t2);
    const flat = new THREE.Quaternion().setFromRotationMatrix(basis);
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * Math.PI * 2 + rand() * 1.4;
      const spread = i === 0 ? rand() * 0.25 : 0.55 + rand() * 0.6;
      const size = scale * (i === 0 ? 0.5 + rand() * 0.12 : 0.22 + rand() * 0.24);
      const at2 = at.point.clone().addScaledVector(t1, Math.cos(a) * spread * scale * 0.6).addScaledVector(t2, Math.sin(a) * spread * scale * 0.6).addScaledVector(at.normal, size * 0.26);
      const twist = new THREE.Quaternion().setFromAxisAngle(UP, rand() * 6.28);
      m.compose(at2, flat.clone().multiply(twist), new THREE.Vector3(size * (0.9 + rand() * 0.25), size * (0.55 + rand() * 0.15), size * (0.8 + rand() * 0.25)));
      append(gold, nugget, m, goldTone(0.45 + rand() * 0.55));
    }
    for (let i = 0; i < crystals; i++) {
      const a = (i / crystals) * Math.PI * 2 + rand() * 2;
      const dir = at.normal.clone().addScaledVector(t1, Math.cos(a) * 0.5).addScaledVector(t2, Math.sin(a) * 0.5).normalize();
      const length = scale * (0.8 + rand() * 0.35);
      const width = length * (0.42 + rand() * 0.12);
      // A demi enfonce dans l'amas : la pointe depasse.
      m.compose(at.point.clone().addScaledVector(dir, length * 0.35), q.setFromUnitVectors(UP, dir), new THREE.Vector3(width, length, width));
      append(gold, crystal, m, goldTone(0.5 + rand() * 0.5));
    }
  };

  // REPARTITION (2026-11-23, retour d'Antoine : pepites trop grosses et trop regroupees au centre) : la roche reprend
  // la silhouette ; l'or est reparti en quelques petits amas irreguliers, de tailles variees, sur les differentes
  // faces, dans les interstices au pied des eclats et au pied du rocher. Moins de pepites qu'avant (~32 contre ~45).
  const turn = rand() * Math.PI * 2;
  // Sommet : un petit amas DECENTRE (toujours visible de la camera), sans tas central.
  const summit = onTop(center.x + Math.cos(turn) * R * 0.22, center.z + Math.sin(turn) * R * 0.22);
  if (summit) cluster(summit, R * 0.26, 5, 1);
  // Dessus : deux amas plus petits, sur d'autres faces superieures (eclairees, visibles de la camera).
  for (const [da, r, k, n] of [[2.4, 0.5, 0.19, 3], [-2.1, 0.55, 0.17, 3]] as const) {
    const hit = onTop(center.x + Math.cos(turn + da) * R * r, center.z + Math.sin(turn + da) * R * r);
    if (hit) cluster(hit, R * k, n);
  }
  // Flanc : une grappe a mi-hauteur.
  {
    const hit = onFlank(turn + 1.2 + (rand() - 0.5) * 0.4, 0.42 + rand() * 0.15);
    if (hit) cluster(hit, R * 0.18, 3);
  }
  // Un filon fin qui descend une face en zigzag.
  {
    const a0 = turn + Math.PI * 0.75 + (rand() - 0.5) * 0.5;
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      const hit = onFlank(a0 + (s % 2 === 0 ? -0.08 : 0.08) + s * 0.03, 0.2 + (s / (steps - 1)) * 0.45);
      if (!hit) continue;
      const along = new THREE.Vector3().crossVectors(hit.normal, new THREE.Vector3(Math.cos(a0 + Math.PI / 2), 0, Math.sin(a0 + Math.PI / 2))).normalize();
      const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(along, hit.normal).normalize(), hit.normal, along);
      const w = R * (0.075 + rand() * 0.025);
      m.compose(hit.point.clone().addScaledVector(hit.normal, w * 0.2), q.setFromRotationMatrix(basis), new THREE.Vector3(w, w * 0.4, w * 1.6));
      append(gold, nugget, m, goldTone(0.4 + rand() * 0.6));
    }
  }
  // Interstices : un petit amas bas sur la paroi, au droit de chaque eclat (la ou l'eclat touche le rocher).
  for (let i = 0; i < 3; i++) {
    const a = turn + Math.PI / 3 + (i / 3) * Math.PI * 2 + 0.35 + (rand() - 0.5) * 0.2;
    const hit = onFlank(a, 0.12 + rand() * 0.1);
    if (hit) cluster(hit, R * (0.12 + rand() * 0.05), i === 1 ? 2 : 3);
  }
  // Pied du rocher : deux ou trois petits groupes de deux ou trois pepites, tailles variees (dans l'emprise).
  const groups = 2 + Math.floor(rand() * 2);
  for (let g = 0; g < groups; g++) {
    const a = turn + 0.9 + (g / groups) * Math.PI * 2 + rand() * 0.6;
    const d = R * (0.8 + rand() * 0.12);
    const n = 2 + Math.floor(rand() * 2);
    for (let i = 0; i < n; i++) {
      const aa = a + (rand() - 0.5) * 0.25;
      const dd = d + (rand() - 0.5) * R * 0.12;
      const s = R * (0.05 + rand() * 0.045);
      m.compose(new THREE.Vector3(center.x + Math.cos(aa) * dd, ground + s * 0.3, center.z + Math.sin(aa) * dd), q.setFromEuler(new THREE.Euler(0, rand() * 6.28, (rand() - 0.5) * 0.4)), new THREE.Vector3(s * 1.3, s * 0.6, s));
      append(gold, nugget, m, goldTone(rand()));
    }
  }

  // Eclats de roche sombre, dresses contre le rocher.
  const shardTone = (y: number): THREE.Color => {
    const k = Math.min(1, Math.max(0, y + 0.5));
    return k < 0.6 ? tint.copy(SHARD_DARK).lerp(SHARD_MID, k / 0.6) : tint.copy(SHARD_MID).lerp(SHARD_LIGHT, (k - 0.6) / 0.4);
  };
  for (let i = 0; i < 3; i++) {
    const a = turn + Math.PI / 3 + (i / 3) * Math.PI * 2 + (rand() - 0.5) * 0.5;
    const d = R * (0.5 + rand() * 0.2);
    const height = H * (0.55 + rand() * 0.3);
    const width = R * (0.26 + rand() * 0.08);
    // Incline vers l'exterieur.
    const dir = new THREE.Vector3(Math.cos(a) * 0.28, 1, Math.sin(a) * 0.28).normalize();
    const foot = new THREE.Vector3(center.x + Math.cos(a) * d, ground - height * 0.08, center.z + Math.sin(a) * d);
    m.compose(foot.addScaledVector(dir, height / 2), q.setFromUnitVectors(UP, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rand() * 6.28)), new THREE.Vector3(width, height, width * (0.7 + rand() * 0.3)));
    append(shards, spire, m, shardTone);
  }
  // Eclats tombes au pied.
  for (let i = 0; i < 5; i++) {
    const a = turn + 0.5 + (i / 5) * Math.PI * 2 + rand() * 0.8;
    const d = R * (0.86 + rand() * 0.12);
    const s = R * (0.05 + rand() * 0.04);
    m.compose(new THREE.Vector3(center.x + Math.cos(a) * d, ground + s * 0.3, center.z + Math.sin(a) * d), q.setFromEuler(new THREE.Euler(0, rand() * 6, 0)), new THREE.Vector3(s * 1.5, s * 0.55, s));
    append(shards, nugget, m, shardTone);
  }
  crystal.dispose();
  nugget.dispose();
  spire.dispose();
  const toLocal = new THREE.Matrix4().copy(rock.matrixWorld).invert();
  return { gold: toGeometry(gold, toLocal), shards: toGeometry(shards, toLocal) };
}

/** Habille `rock` (rocher seul, sans parent, pose a l'origine) en gisement d'or : variante tiree de `seed`. */
function addGoldOre(rock: THREE.Object3D, seed: number): void {
  const variant = seed % GOLD_VARIANTS;
  let parts = goldVariants.get(variant);
  if (!parts) {
    parts = buildGoldVariant(rock, variant);
    goldVariants.set(variant, parts);
  }
  const shards = new THREE.Mesh(parts.shards, shardMaterial);
  shards.castShadow = true;
  shards.receiveShadow = true;
  const gold = new THREE.Mesh(parts.gold, goldMaterial);
  gold.castShadow = true;
  rock.add(shards, gold);
}

/**
 * Gros gisement (`kind: 'rock'`, 2026-11-02) : le « Rocher E » KayKit,
 * calé sur l'emprise (depositModelWidth), orientation fixée par la graine
 * d'aspect ou `rotationY`. Gisement d'or (`ore: 'gold'`) : même rocher, habillé
 * d'éclats de roche sombre, de cristaux, de filons et de pépites dorés
 * (procéduraux, aucun asset dédié : addGoldOre).
 */
export function createRock(def: ObstacleDef, assets: EnvironmentAssets, random: () => number): THREE.Group {
  const { x: centerX, z: centerZ } = obstacleCenter(def);
  const prototype = assets.propsByName[DEPOSIT_ROCK_MODEL];
  const root = new THREE.Group();
  if (!prototype) throw new Error(`Rocher inconnu : ${DEPOSIT_ROCK_MODEL}`);
  const rock = cloneScaledTo(prototype, depositModelWidth(def) * TILE * (def.scale ?? 1), 'width');
  // Orientation : un quart de tour exact, regle de config/resourceNodes.ts (2026-11-25) — la collision du rocher
  // (deux bouts qui depassent de ses cases) suppose le grand axe aligne sur X ou Z. `random` n'est plus lu.
  void random;
  const yaw = depositYaw(def);
  rock.rotation.y = yaw;
  root.add(rock);
  if (def.ore === 'gold') addGoldOre(rock, Math.round(centerX * 73 + centerZ * 131) >>> 0);
  root.position.set(centerX, 0, centerZ);
  return root;
}
