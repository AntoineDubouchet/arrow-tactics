import * as THREE from 'three';
import type { WallSegment } from '../core/wallLine';
import { surfaceY } from './terrainSurface';
import { applyContactShading } from './contactMap';
import { buildTorch } from './fireProps';
import { ESSAI_ETAT, ESSAI_G84, surEssai } from './essaiG84';
import { ESSAI_PIEUX_INCLINES_REACH } from '../data/walls';
import { buildRampartView, disposeRampartView, wallModelFor, type RampartViewOptions } from './wallModels';

/**
 * Rendu PROCEDURAL de la Palissade V2 (2026-11-02) : aucun asset adapte dans
 * le depot (les murs KayKit sont des remparts de pierre a 120°), donc un
 * module simple, stylise et repetable, genere a la volee :
 *
 * - segment : rangee de pieux tailles en pointe (hauteurs legerement
 *   variees, deterministes), deux traverses cote interieur, un poteau plus
 *   massif a chaque extremite ;
 * - porte (refaite le 2026-11-05, demande d'Antoine) : deux montants un peu
 *   plus hauts, DESSUS OUVERT (ni linteau ni arche), deux vrais vantaux
 *   gauche / droite de pieux pointus plus courts, deux traverses et une
 *   echarpe cote interieur, chacun construit dans son propre sens (aucune
 *   face miroir, volumes reels corrects de l'interieur, de l'exterieur et de
 *   cote) ; noeuds `palisade_door_left` / `palisade_door_right`, pivots
 *   sur les gonds, animes par BuildingView.setDoorOpenness. Meme famille
 *   visuelle que les segments voisins : une ouverture fonctionnelle dans la
 *   palissade.
 *
 * Un segment = un seul mesh (geometrie fusionnee, couleurs par sommet) : un
 * appel de dessin par segment, une porte = trois. Les pieux suivent le
 * relief (chaque pieu pose a la hauteur du sol sous lui). Deux segments
 * voisins partagent leur poteau d'extremite (meme position, meme hauteur :
 * superposition exacte, jonction propre sans piece de coin).
 *
 * Remplacable : seul ce fichier connait l'apparence ; la simulation et
 * l'orchestration ne voient que des segments A -> B.
 */

const STAKE_RADIUS = 0.085;
const STAKE_SPACING = 0.17;
const STAKE_HEIGHT = 1.05;
const POST_RADIUS = 0.13;
const POST_HEIGHT = 1.3;
/** Porte nettement plus haute que le mur (2026-11-06, demande d'Antoine : on ne la
 *  distinguait pas ; 1,42 et 0,95 avant). Rendu seulement. */
const GATE_POST_HEIGHT = 2.2;
/** Torches des montants de porte (2026-11-08, render/fireProps.ts, EN COURS DE VALIDATION) : base du
 *  manche a TORCH_HEIGHT sur la face INTERIEURE du montant (-Z local, le cote defendu : celui des
 *  traverses, pour toute porte, camp de depart ou construite), inclinee de TORCH_TILT vers
 *  l'interieur ; sommet des flammes ~2,05, sous le haut du montant. Rendu seulement. Les lumieres,
 *  elles, sont un reservoir partage (render/warmLights.ts). */
const TORCH_HEIGHT = 1.0;
const TORCH_TILT = 0.3;
/** Vantail : pieux un peu plus fins que ceux du mur. */
const LEAF_STAKE_RADIUS = 0.07;
const LEAF_STAKE_HEIGHT = 1.6;
const WOOD = new THREE.Color(0x9a6a3a);
const WOOD_DARK = new THREE.Color(0x6e4826);
const WOOD_TIP = new THREE.Color(0xc89a62);
const WOOD_POST = new THREE.Color(0x7d5530);

/** Petit hachage deterministe d'une position (variations de hauteur). */
function hash01(x: number, z: number): number {
  let h = Math.imul(Math.round(x * 97) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.round(z * 89), 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x27d4eb2f);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Accumulateur de primitives fusionnees en une geometrie a couleurs par sommet. */
class MergedGeometry {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];

  add(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, color: THREE.Color): void {
    const g = (geometry.index ? geometry.toNonIndexed() : geometry).applyMatrix4(matrix);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      this.positions.push(p.getX(i), p.getY(i), p.getZ(i));
      this.normals.push(n.getX(i), n.getY(i), n.getZ(i));
      this.colors.push(color.r, color.g, color.b);
    }
    g.dispose();
    geometry.dispose();
  }

  /** ESSAI (rondins bruts) : triangle a plat, normale tournee a l'oppose du point `inside`. */
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, inside: THREE.Vector3): void {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.lengthSq() < 1e-14) return;
    n.normalize();
    const flip = n.dot(new THREE.Vector3().addVectors(a, b).add(c).multiplyScalar(1 / 3).sub(inside)) < 0;
    if (flip) n.negate();
    for (const p of flip ? [a, c, b] : [a, b, c]) {
      this.positions.push(p.x, p.y, p.z);
      this.normals.push(n.x, n.y, n.z);
      this.colors.push(color.r, color.g, color.b);
    }
  }

  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: THREE.Color, inside: THREE.Vector3): void {
    this.tri(a, b, c, color, inside);
    this.tri(a, c, d, color, inside);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    return g;
  }
}

function woodMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true });
  // Ombre de contact et voile de brume (render/contactMap.ts, rendu officiel 2026-11-07).
  applyContactShading(material);
  return material;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();

/** Pieu pointu debout en (x, y, z) local, de hauteur `h`. */
function addStake(out: MergedGeometry, x: number, y: number, z: number, radius: number, h: number, color: THREE.Color, tip: THREE.Color): void {
  const tipH = radius * 2.2;
  out.add(new THREE.CylinderGeometry(radius, radius * 1.05, h - tipH, 7), m4.compose(new THREE.Vector3(x, y + (h - tipH) / 2, z), q.identity(), new THREE.Vector3(1, 1, 1)), color);
  out.add(new THREE.ConeGeometry(radius, tipH, 7), m4.compose(new THREE.Vector3(x, y + h - tipH / 2, z), q.identity(), new THREE.Vector3(1, 1, 1)), tip);
}

/** Traverse horizontale (boite) de x0 a x1, a la hauteur y, decalee en z. */
function addRail(out: MergedGeometry, x0: number, y0: number, x1: number, y1: number, z: number, thickness: number, color: THREE.Color): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const angle = Math.atan2(y1 - y0, x1 - x0);
  out.add(new THREE.BoxGeometry(len, thickness, thickness * 0.8), m4.compose(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, z), q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle), new THREE.Vector3(1, 1, 1)), color);
}

/** Repere d'un segment : groupe pose au milieu, axe X local de A vers B,
 *  hauteur du sol au milieu ; `groundAt(t)` = hauteur locale du sol au
 *  point de parametre t (0 en A, 1 en B). */
function segmentFrame(s: WallSegment): { group: THREE.Group; length: number; groundAt: (t: number) => number } {
  const length = Math.hypot(s.bx - s.ax, s.bz - s.az);
  const mx = (s.ax + s.bx) / 2;
  const mz = (s.az + s.bz) / 2;
  const baseY = surfaceY(mx, mz);
  const group = new THREE.Group();
  group.position.set(mx, baseY, mz);
  group.rotation.y = -Math.atan2(s.bz - s.az, s.bx - s.ax);
  return { group, length, groundAt: (t) => surfaceY(s.ax + (s.bx - s.ax) * t, s.az + (s.bz - s.az) * t) - baseY };
}

/** Position monde (x, z) des deux torches d'une porte A -> B (meme repere que buildPalisadeGate : une torche par
 *  montant, face interieure). ESSAI (suite de G84, render/warmLights.ts) : la lumiere d'une porte retrouve la graine
 *  de ses flammes. */
export function gateTorchPositions(s: WallSegment): [{ x: number; z: number }, { x: number; z: number }] {
  const length = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
  const ux = (s.bx - s.ax) / length, uz = (s.bz - s.az) / length;
  const mx = (s.ax + s.bx) / 2, mz = (s.az + s.bz) / 2;
  const lz = -(POST_RADIUS + 0.01);
  const at = (lx: number) => ({ x: mx + lx * ux - lz * uz, z: mz + lx * uz + lz * ux });
  return [at(-length / 2), at(length / 2)];
}

/** Poteau d'extremite (meme position et meme hauteur pour les deux segments
 *  qui partagent ce point). */
function addPost(out: MergedGeometry, localX: number, ground: number, worldX: number, worldZ: number, height: number): void {
  const h = height * (0.96 + 0.08 * hash01(worldX, worldZ));
  addStake(out, localX, ground - 0.05, 0, POST_RADIUS, h + 0.05, WOOD_POST, WOOD_TIP);
}

/** Segment de palissade de A a B (rendu complet). */
export function buildPalisadeSegment(s: WallSegment): THREE.Group {
  const { group, length, groundAt } = segmentFrame(s);
  const out = new MergedGeometry();
  const half = length / 2;
  const inner = Math.max(0, length - 2 * POST_RADIUS);
  const count = Math.max(1, Math.round(inner / STAKE_SPACING));
  for (let i = 0; i < count; i++) {
    const t = (POST_RADIUS + (inner * (i + 0.5)) / count) / length;
    const x = -half + t * length;
    const wx = s.ax + (s.bx - s.ax) * t;
    const wz = s.az + (s.bz - s.az) * t;
    const h = STAKE_HEIGHT * (0.9 + 0.18 * hash01(wx, wz));
    const tint = WOOD.clone().lerp(WOOD_DARK, 0.35 * hash01(wz, wx));
    addStake(out, x, groundAt(t) - 0.05, 0, STAKE_RADIUS, h + 0.05, tint, WOOD_TIP);
  }
  // Traverses cote interieur (-Z local), suivent le sol d'un bout a l'autre.
  for (const y of [0.32, 0.72]) addRail(out, -half, groundAt(0) + y, half, groundAt(1) + y, -STAKE_RADIUS - 0.03, 0.07, WOOD_DARK);
  addPost(out, -half, groundAt(0), s.ax, s.az, POST_HEIGHT);
  addPost(out, half, groundAt(1), s.bx, s.bz, POST_HEIGHT);
  const mesh = new THREE.Mesh(out.build(), woodMaterial());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  // ESSAI (`?essai`, etat `palissade`) : la meme piece en rondins bruts, montree a la place du temoin.
  if (ESSAI_G84) {
    const rough = buildRoughSegment(s, length, groundAt);
    group.add(rough);
    essaiTemoins.add(mesh);
    essaiRondins.add(rough);
    essaiPalissadeSuit();
  }
  return group;
}

/** Vantail de porte : rangee de pieux pointus (volumes reels, corrects des
 *  deux cotes), deux traverses et une echarpe cote interieur (-Z local,
 *  comme les traverses des segments) ; pivot sur le gond (x = 0), s'etend
 *  dans le sens `dir` (+1 : vers +X, vantail gauche ; -1 : vers -X, vantail
 *  droit) sur `width` — deux vrais vantaux, aucune face miroir. */
function buildDoorLeaf(width: number, name: string, dir: 1 | -1): THREE.Group {
  const out = new MergedGeometry();
  const count = Math.max(2, Math.round(width / STAKE_SPACING));
  const step = width / count;
  for (let i = 0; i < count; i++) {
    const x = dir * (step * (i + 0.5));
    const h = LEAF_STAKE_HEIGHT * (0.94 + 0.1 * ((i * 5) % 4) / 4);
    const tint = WOOD.clone().lerp(WOOD_DARK, 0.1 + 0.25 * ((i * 7) % 3) / 3);
    addStake(out, x, 0, 0, LEAF_STAKE_RADIUS, h, tint, WOOD_TIP);
  }
  const inner = -LEAF_STAKE_RADIUS - 0.03;
  for (const y of [0.295, 0.675]) addRail(out, dir * 0.03, y * LEAF_STAKE_HEIGHT, dir * (width - 0.03), y * LEAF_STAKE_HEIGHT, inner, 0.065, WOOD_DARK);
  addRail(out, dir * 0.06, 0.23 * LEAF_STAKE_HEIGHT, dir * (width - 0.06), 0.76 * LEAF_STAKE_HEIGHT, inner - 0.005, 0.055, WOOD_DARK);
  const mesh = new THREE.Mesh(out.build(), woodMaterial());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const leaf = new THREE.Group();
  leaf.name = name;
  leaf.add(mesh);
  return leaf;
}

/** Porte de palissade occupant le segment A -> B : deux montants, dessus
 *  ouvert, deux vantaux (fermes ; BuildingView.setDoorOpenness les fait
 *  pivoter sur leur gond, chacun dans son sens). */
export function buildPalisadeGate(s: WallSegment): THREE.Group {
  const { group, length, groundAt } = segmentFrame(s);
  const half = length / 2;
  const frame = new MergedGeometry();
  addPost(frame, -half, groundAt(0), s.ax, s.az, GATE_POST_HEIGHT);
  addPost(frame, half, groundAt(1), s.bx, s.bz, GATE_POST_HEIGHT);
  const frameMesh = new THREE.Mesh(frame.build(), woodMaterial());
  frameMesh.castShadow = true;
  frameMesh.receiveShadow = true;
  group.add(frameMesh);
  const ground = Math.min(groundAt(0), groundAt(1));
  const leafWidth = Math.max(0.2, half - POST_RADIUS - 0.03);
  const left = buildDoorLeaf(leafWidth, 'palisade_door_left', 1);
  left.position.set(-half + POST_RADIUS + 0.01, ground - 0.03, 0);
  const right = buildDoorLeaf(leafWidth, 'palisade_door_right', -1);
  right.position.set(half - POST_RADIUS - 0.01, ground - 0.03, 0);
  group.add(left, right);
  // ESSAI (`?essai`, etat `palissade`) : montants et vantaux en rondins bruts, 30 % plus hauts. Memes pivots : les
  // vantaux d'essai portent le meme suffixe de nom, BuildingView les anime avec les autres.
  if (ESSAI_G84) {
    const rough = new MergedGeometry();
    for (const [lx, t, wx, wz] of [[-half, 0, s.ax, s.az], [half, 1, s.bx, s.bz]] as const) addLog(rough, lx, groundAt(t) - 0.05, 0, POST_RADIUS * 1.2, GATE_POST_HEIGHT * ESSAI_HAUT * (0.96 + 0.08 * hash01(wx, wz)) + 0.05, wx * 5.3, wz * 4.1, 0, 0);
    const roughFrame = new THREE.Mesh(rough.build(), woodMaterial());
    roughFrame.name = 'essai_palisade_frame';
    roughFrame.castShadow = true;
    roughFrame.receiveShadow = true;
    const roughLeft = buildRoughLeaf(leafWidth, 'essai_palisade_door_left', 1, s.ax * 3.1 + s.az);
    roughLeft.position.copy(left.position);
    const roughRight = buildRoughLeaf(leafWidth, 'essai_palisade_door_right', -1, s.bx * 3.1 + s.bz);
    roughRight.position.copy(right.position);
    group.add(roughFrame, roughLeft, roughRight);
    for (const o of [frameMesh, left, right]) essaiTemoins.add(o);
    for (const o of [roughFrame, roughLeft, roughRight]) essaiRondins.add(o);
    essaiPalissadeSuit();
  }
  // Torches : une par montant, dans un sous-groupe (pas un mesh direct du cadre : BuildingView et
  // porte-jeu.cjs comptent le cadre), fixees a la face interieure du poteau (-Z local, cote des
  // traverses), inclinees vers l'interieur du camp.
  const torches = new THREE.Group();
  torches.name = 'palisade_torches';
  for (const [x, g] of [[-half, groundAt(0)], [half, groundAt(1)]] as const) {
    const torch = buildTorch().group;
    torch.position.set(x, g + TORCH_HEIGHT, -(POST_RADIUS + 0.01));
    torch.rotation.x = -TORCH_TILT;
    torches.add(torch);
    // ESSAI (rondins bruts, 30 % plus hauts) : la torche monte avec les vantaux, sa flamme reste au-dessus d'eux.
    if (ESSAI_G84) { essaiTorches.add({ torch, y: g + TORCH_HEIGHT }); torch.position.y = g + TORCH_HEIGHT + (ESSAI_ETAT.palissade === 1 ? ESSAI_TORCHE : 0); }
  }
  group.add(torches);
  return group;
}

// --- Pieux defensifs (2026-11-24, G72, data/walls.ts WALL_SPIKES) ----------------------------------------------
// Deux rangs de pieux taillés, plantes au pied du mur et inclines vers l'EXTERIEUR du camp (cote `side` de l'axe
// local Z : +1 = normale gauche du segment A -> B, core/wallLine.ts wallOutwardSide — le meme cote que la zone de
// degats de la simulation). Leurs pointes arrivent a SPIKE_REACH de l'axe du mur : la zone dangereuse est la place
// qu'ils occupent. Une geometrie fusionnee par piece, UN materiau partage par tous les pieux (meme programme que
// le bois des palissades : aucun shader nouveau a la premiere amelioration). Rendu seulement.
const SPIKE_SPACING = 0.36;
const SPIKE_RADIUS = 0.05;
const SPIKE_BASE_OFFSET = 0.14;
/** Rang haut (long, releve) et rang bas (court, plus couche), decales d'un demi-pas. */
const SPIKE_ROWS = [
  { length: 0.78, tilt: 0.6, shift: 0 },
  { length: 0.56, tilt: 0.32, shift: 0.5 },
] as const;
const SPIKE_WOOD = new THREE.Color(0x5e3f22);
const SPIKE_TIP = new THREE.Color(0xd9b98a);
const UP_Y = new THREE.Vector3(0, 1, 0);
let spikeMaterial: THREE.MeshStandardMaterial | null = null;

/** Pieux le long de l'axe X local, de x0 a x1, pied a la hauteur groundAt(x). */
function buildSpikeRow(x0: number, x1: number, side: 1 | -1, groundAt: (x: number) => number, seedX: number, seedZ: number): THREE.Mesh {
  const out = new MergedGeometry();
  const span = Math.max(0, x1 - x0);
  const count = Math.max(1, Math.round(span / SPIKE_SPACING));
  const dir = new THREE.Vector3();
  const rot = new THREE.Quaternion();
  const at = new THREE.Vector3();
  SPIKE_ROWS.forEach((row, r) => {
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5 + row.shift) / count;
      if (t >= 1) continue;
      const x = x0 + span * t;
      const k = hash01(seedX + x * 3.1 + r * 17, seedZ - x * 1.7);
      const length = row.length * (0.9 + 0.2 * k);
      const tilt = row.tilt + (k - 0.5) * 0.16;
      const yaw = (hash01(seedZ + x * 2.3, seedX + r * 5) - 0.5) * 0.3;
      dir.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), side * Math.cos(yaw) * Math.cos(tilt)).normalize();
      rot.setFromUnitVectors(UP_Y, dir);
      const y = groundAt(x) - 0.04;
      const z = side * SPIKE_BASE_OFFSET;
      const shaft = length * 0.68;
      out.add(new THREE.CylinderGeometry(SPIKE_RADIUS * 0.78, SPIKE_RADIUS, shaft, 6), m4.compose(at.set(x, y, z).addScaledVector(dir, shaft / 2), rot, new THREE.Vector3(1, 1, 1)), SPIKE_WOOD.clone().lerp(WOOD_DARK, 0.5 * k));
      out.add(new THREE.ConeGeometry(SPIKE_RADIUS * 0.78, length - shaft, 6), m4.compose(at.set(x, y, z).addScaledVector(dir, shaft + (length - shaft) / 2), rot, new THREE.Vector3(1, 1, 1)), SPIKE_TIP);
    }
  });
  spikeMaterial ??= woodMaterial();
  const mesh = new THREE.Mesh(out.build(), spikeMaterial);
  mesh.name = 'palisade_spikes';
  mesh.userData['sharedMaterial'] = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Pieux d'un SEGMENT de palissade, dans le repere de sa vue (buildPalisadeSegment) : a ajouter a son groupe.
 *  `portes` (ESSAI, pieux allonges) : bouts A et B du segment qui touchent une porte (passage laisse degage). */
export function buildPalisadeSegmentSpikes(s: WallSegment, side: 1 | -1, portes?: { a: boolean; b: boolean }): THREE.Mesh {
  const { length, groundAt } = segmentFrame(s);
  const half = length / 2;
  const inset = Math.min(0.12, half * 0.4);
  const mesh = buildSpikeRow(-half + inset, half - inset, side, (x) => groundAt((x + half) / Math.max(length, 1e-6)), s.ax + s.bx, s.az + s.bz);
  // ESSAI (`?essai`, etat `pieuxVaries`) : les memes pieux, moins nombreux et varies. Enfant du maillage temoin : c'est
  // le TRACE du temoin qui est vide quand la version variee est montree (un parent cache masquerait son enfant).
  if (ESSAI_G84) {
    const varied = buildVariedSpikes(-half + inset, half - inset, side, (x) => groundAt((x + half) / Math.max(length, 1e-6)), s.ax + s.bx, s.az + s.bz);
    mesh.add(varied);
    essaiPieuxTemoins.add(mesh);
    essaiPieuxVaries.add(varied);
    // Passe « finition 4194 » (etat `pieuxLongs`) : pieux allonges et completes.
    const longs = buildLongSpikes(-half + 0.05, half - 0.05, side, (x) => groundAt((x + half) / Math.max(length, 1e-6)), s.ax + s.bx, s.az + s.bz, portes);
    mesh.add(longs);
    essaiPieuxLongs.add(longs);
    // Passe « rivieres, relief et pieux » (etat `pieuxInclines`) : pieux inclines, meme repartition.
    const inclines = buildLongSpikes(-half + 0.05, half - 0.05, side, (x) => groundAt((x + half) / Math.max(length, 1e-6)), s.ax + s.bx, s.az + s.bz, portes, true);
    mesh.add(inclines);
    essaiPieuxInclines.add(inclines);
    essaiPalissadeSuit();
  }
  return mesh;
}

/** Pieux d'une PORTE : un maillage par vantail, dans le repere du vantail (il tourne avec lui : porte ouverte,
 *  les pieux suivent le battant et degagent le passage). Ajoute aux vantaux de `gateView` (buildPalisadeGate) ;
 *  renvoie les maillages crees. */
export function addPalisadeGateSpikes(gateView: THREE.Object3D, s: WallSegment, side: 1 | -1): THREE.Mesh[] {
  const half = Math.hypot(s.bx - s.ax, s.bz - s.az) / 2;
  const width = Math.max(0.2, half - POST_RADIUS - 0.03);
  const meshes: THREE.Mesh[] = [];
  // Vantaux releves d'abord, pieux ajoutes ensuite (un parcours ne modifie pas l'arbre qu'il visite).
  for (const leaf of collectDoorLeaves(gateView)) {
    // Battant d'un rempart d'atelier (render/wallModels.ts, 2026-11-29) : sens et largeur lus sur le battant (repere de
    // son gond) ; porte procedurale : gauche vers +X, droite vers -X, largeur des vantaux.
    const dir = leaf.userData['leafDir'] as number | undefined;
    const span = (leaf.userData['leafWidth'] as number | undefined) ?? width;
    const towardPlusX = dir !== undefined ? dir > 0 : /_door_left$/.test(leaf.name);
    const mesh = towardPlusX ? buildSpikeRow(0.04, span - 0.02, side, () => 0.03, s.ax, s.az) : buildSpikeRow(-(span - 0.02), -0.04, side, () => 0.03, s.bx, s.bz);
    // Rempart d'atelier (render/wallModels.ts) : gond au dos du battant ; la rangee se pose au milieu de son epaisseur.
    mesh.position.z = (leaf.userData['leafDepth'] as number | undefined) ?? 0;
    // ESSAI (suite de G84, etat `piques`) : ces piques pivotent avec le vantail ; la bascule les cache (celles des
    // troncons fixes, de part et d'autre de la porte, restent).
    if (ESSAI_G84) { piquesDesVantaux.add(mesh); mesh.visible = !ESSAI_ETAT.piques; }
    leaf.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

function collectDoorLeaves(view: THREE.Object3D): THREE.Object3D[] {
  const leaves: THREE.Object3D[] = [];
  view.traverse((o) => {
    if (/_door_(left|right)$/.test(o.name)) leaves.push(o);
  });
  return leaves;
}

/** Retire les pieux d'une vue de mur (segment ou porte) et libere leurs geometries (materiau partage garde). */
export function removePalisadeSpikes(view: THREE.Object3D): void {
  const found: THREE.Object3D[] = [];
  view.traverse((o) => {
    if (o.name === 'palisade_spikes') found.push(o);
  });
  for (const o of found) {
    o.parent?.remove(o);
    (o as THREE.Mesh).geometry.dispose();
    piquesDesVantaux.delete(o as THREE.Mesh);
    essaiPieuxTemoins.delete(o);
    essaiPieuxVaries.delete(o);
    essaiPieuxLongs.delete(o);
    essaiPieuxInclines.delete(o);
  }
}

/** ESSAI (suite de G84) : piques posees sur des vantaux de porte, montrees ou cachees par l'etat `piques`. */
const piquesDesVantaux = new Set<THREE.Mesh>();
if (ESSAI_G84) surEssai(() => { for (const m of piquesDesVantaux) m.visible = !ESSAI_ETAT.piques; });


// --- ESSAI (recherche, passe « palissades et portes » du 2026-11-26, demande d'Antoine) ---------------------------
// RONDINS BRUTS, +30 % de hauteur. Seuls ces modeles changent ; rendu seulement (la simulation ne voit que des
// segments A -> B). Chaque piece porte ses DEUX versions (temoin et rondins) : l'etat `palissade` montre l'une ou
// l'autre a chaud, au meme cadrage. Rien n'est construit sans `?essai`.
//  - Rondin : fut a sept pans de diametre, de hauteur et d'aplomb varies (taille a la main) ; ecorce sombre, un pan
//    parfois ecorce (bois clair) ; tete taillee a la hache en pointe decalee (bois clair, deux tons par facette), ou
//    coupee en biais, ou emoussee. Les tetes claires se lisent au zoom habituel.
//  - Pieux defensifs (etat `pieux`) : sur les troncons FIXES seulement (les vantaux gardent la correction `piques`),
//    moins nombreux, espacement, longueur, inclinaison et orientation varies, quelques trouees.
const ESSAI_HAUT = 1.3;
const BARKS = [new THREE.Color(0x6b4a2c), new THREE.Color(0x5a3d24), new THREE.Color(0x7a5633), new THREE.Color(0x66503a)];
const HEWN = [new THREE.Color(0xd6ae76), new THREE.Color(0xbd9255)];
const PEELED = new THREE.Color(0xb98f5a);
const essaiTemoins = new Set<THREE.Object3D>();
const essaiRondins = new Set<THREE.Object3D>();
const essaiPieuxTemoins = new Set<THREE.Object3D>();
const essaiPieuxVaries = new Set<THREE.Object3D>();
const essaiPieuxLongs = new Set<THREE.Object3D>();
const essaiPieuxInclines = new Set<THREE.Object3D>();
/** Torches des portes : hauteur du temoin, relevee de ESSAI_TORCHE avec les rondins. */
const essaiTorches = new Set<{ torch: THREE.Object3D; y: number }>();
const ESSAI_TORCHE = 0.5;
function essaiPalissadeSuit(): void {
  const rondins = ESSAI_ETAT.palissade === 1;
  for (const o of essaiTemoins) o.visible = !rondins;
  for (const o of essaiRondins) o.visible = rondins;
  for (const t of essaiTorches) t.torch.position.y = t.y + (rondins ? ESSAI_TORCHE : 0);
  const inclines = ESSAI_ETAT.pieuxInclines;
  const longs = ESSAI_ETAT.pieuxLongs && !inclines;
  for (const o of essaiPieuxTemoins) (o as THREE.Mesh).geometry.setDrawRange(0, ESSAI_ETAT.pieuxVaries || longs || inclines ? 0 : Infinity);
  for (const o of essaiPieuxVaries) o.visible = ESSAI_ETAT.pieuxVaries && !longs && !inclines;
  for (const o of essaiPieuxLongs) o.visible = longs;
  for (const o of essaiPieuxInclines) o.visible = inclines;
}
if (ESSAI_G84) surEssai(essaiPalissadeSuit);

/** Hachage a plusieurs tirages : k-ieme valeur dans [0, 1) pour une graine. */
function tirage(seedX: number, seedZ: number, k: number): number {
  return hash01(seedX + k * 7.31, seedZ - k * 3.17);
}

/**
 * Rondin brut debout, pied en (x, y, z) local. `rx`, `rz` : aplomb (radians, autour du pied).
 * Sommets en repere du rondin, puis penches et poses.
 */
function addLog(out: MergedGeometry, x: number, y: number, z: number, radius: number, h: number, seedX: number, seedZ: number, rx: number, rz: number): void {
  const N = 7;
  const a0 = tirage(seedX, seedZ, 1) * Math.PI * 2;
  const kind = tirage(seedX, seedZ, 2);
  const taper = radius * (kind < 0.55 ? 3.4 : kind < 0.85 ? 1.6 : 1.9);
  const body = Math.max(0.2, h - taper);
  const bark = BARKS[Math.floor(tirage(seedX, seedZ, 3) * BARKS.length)]!;
  const cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
  const place = (px: number, py: number, pz: number): THREE.Vector3 => {
    // Aplomb : rotation autour de X puis de Z, au pied.
    const y1 = py * cx - pz * sx, z1 = py * sx + pz * cx;
    const x2 = px * cz - y1 * sz, y2 = px * sz + y1 * cz;
    return new THREE.Vector3(x + x2, y + y2, z + z1);
  };
  const bottom: THREE.Vector3[] = [], top: THREE.Vector3[] = [];
  const slant = kind >= 0.55 && kind < 0.85 ? radius * 1.5 : 0;
  for (let k = 0; k < N; k++) {
    const a = a0 + (k / N) * Math.PI * 2;
    const j = 0.94 + 0.12 * tirage(seedX + k, seedZ, 4);
    bottom.push(place(Math.cos(a) * radius * 1.08 * j, 0, Math.sin(a) * radius * 1.08 * j));
    top.push(place(Math.cos(a) * radius * j, body + slant * Math.cos(a - a0) + (tirage(seedX, seedZ + k, 5) - 0.5) * 0.04, Math.sin(a) * radius * j));
  }
  const axis = place(0, body * 0.5, 0);
  const peel = Math.floor(tirage(seedX, seedZ, 6) * N * 3.2);
  for (let k = 0; k < N; k++) {
    const n = (k + 1) % N;
    const tone = 0.84 + 0.3 * tirage(seedX + k * 3, seedZ + 1, 7);
    const color = k === peel ? PEELED.clone().multiplyScalar(0.9 + 0.2 * tone) : bark.clone().multiplyScalar(tone);
    out.quad(bottom[k]!, bottom[n]!, top[n]!, top[k]!, color, axis);
  }
  if (kind < 0.55) {
    // Pointe taillee a la hache : sommet decale, facettes de bois clair a deux tons.
    const off = radius * 0.45;
    const apex = place(Math.cos(a0 + 1.3) * off, h, Math.sin(a0 + 1.3) * off);
    for (let k = 0; k < N; k++) out.tri(top[k]!, top[(k + 1) % N]!, apex, HEWN[k % 2]!.clone().multiplyScalar(0.9 + 0.2 * tirage(seedX, seedZ + k, 8)), axis);
  } else if (kind < 0.85) {
    // Coupe en biais : face plane de bois clair (coeur un peu plus sombre).
    const center = place(0, body, 0);
    for (let k = 0; k < N; k++) out.tri(top[k]!, top[(k + 1) % N]!, center, HEWN[0]!.clone().multiplyScalar(0.82 + 0.16 * tirage(seedX, seedZ + k, 9)), axis);
  } else {
    // Tete emoussee : pointe courte, bois use.
    const apex = place(0, body + taper * 0.55, 0);
    for (let k = 0; k < N; k++) out.tri(top[k]!, top[(k + 1) % N]!, apex, HEWN[1]!.clone().multiplyScalar(0.72 + 0.14 * (k % 2)), axis);
  }
}

/** Segment en rondins bruts (meme repere que buildPalisadeSegment). */
function buildRoughSegment(s: WallSegment, length: number, groundAt: (t: number) => number): THREE.Mesh {
  const out = new MergedGeometry();
  const half = length / 2;
  const post = POST_RADIUS * 1.15;
  const inner = Math.max(0, length - 2 * post);
  // Rondins poses bout a bout : rayons tires, puis ramenes a la longueur du troncon.
  const radii: number[] = [];
  let sum = 0;
  for (let i = 0; sum < inner && i < 400; i++) {
    const r = STAKE_RADIUS * (0.82 + 0.5 * tirage(s.ax + s.bx + i * 1.7, s.az + s.bz - i * 0.9, 1));
    radii.push(r);
    sum += r * 1.9;
  }
  const scale = radii.length > 0 ? inner / sum : 1;
  let at = post;
  radii.forEach((r0, i) => {
    const r = r0 * Math.min(1.15, Math.max(0.85, scale));
    const w = r0 * 1.9 * scale;
    const t = (at + w / 2) / length;
    at += w;
    const wx = s.ax + (s.bx - s.ax) * t, wz = s.az + (s.bz - s.az) * t;
    const h = STAKE_HEIGHT * ESSAI_HAUT * (0.86 + 0.28 * tirage(wx, wz, 2));
    addLog(out, -half + t * length, groundAt(t) - 0.05, (tirage(wx, wz, 3) - 0.5) * 0.03, r, h + 0.05, wx * 3.1 + i, wz * 2.7, (tirage(wx, wz, 4) - 0.5) * 0.1, (tirage(wx, wz, 5) - 0.5) * 0.09);
  });
  // Deux traverses brutes cote interieur.
  for (const yy of [0.34, 0.8]) addRail(out, -half, groundAt(0) + yy * ESSAI_HAUT, half, groundAt(1) + yy * ESSAI_HAUT, -STAKE_RADIUS - 0.045, 0.085, WOOD_DARK);
  for (const [lx, t, wx, wz] of [[-half, 0, s.ax, s.az], [half, 1, s.bx, s.bz]] as const) {
    const h = POST_HEIGHT * ESSAI_HAUT * (0.96 + 0.08 * hash01(wx, wz));
    addLog(out, lx, groundAt(t) - 0.05, 0, post, h + 0.05, wx * 5.3, wz * 4.1, 0, 0);
  }
  const mesh = new THREE.Mesh(out.build(), woodMaterial());
  mesh.name = 'essai_palisade_segment';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Vantail en rondins bruts (meme pivot et meme sens que buildDoorLeaf). */
function buildRoughLeaf(width: number, name: string, dir: 1 | -1, seed: number): THREE.Group {
  const out = new MergedGeometry();
  const H = LEAF_STAKE_HEIGHT * ESSAI_HAUT;
  const count = Math.max(2, Math.round(width / (STAKE_SPACING * 1.08)));
  const step = width / count;
  for (let i = 0; i < count; i++) {
    const r = LEAF_STAKE_RADIUS * (0.9 + 0.3 * tirage(seed + i, dir, 1));
    addLog(out, dir * (step * (i + 0.5)), 0, 0, r, H * (0.9 + 0.16 * tirage(seed + i, dir, 2)), seed * 3.3 + i, dir * 1.7 + i, (tirage(seed + i, dir, 3) - 0.5) * 0.05, (tirage(seed + i, dir, 4) - 0.5) * 0.05);
  }
  const inner = -LEAF_STAKE_RADIUS - 0.04;
  for (const yy of [0.28, 0.68]) addRail(out, dir * 0.03, yy * H, dir * (width - 0.03), yy * H, inner, 0.08, WOOD_DARK);
  addRail(out, dir * 0.06, 0.22 * H, dir * (width - 0.06), 0.74 * H, inner - 0.006, 0.065, WOOD_DARK);
  const mesh = new THREE.Mesh(out.build(), woodMaterial());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const leaf = new THREE.Group();
  leaf.name = name;
  leaf.add(mesh);
  return leaf;
}

/** Pieux VARIES d'un troncon fixe : moins nombreux, espacement, longueur, inclinaison et orientation tires. */
function buildVariedSpikes(x0: number, x1: number, side: 1 | -1, groundAt: (x: number) => number, seedX: number, seedZ: number): THREE.Mesh {
  const out = new MergedGeometry();
  const span = Math.max(0, x1 - x0);
  const count = Math.max(1, Math.round(span / 0.5));
  const dir = new THREE.Vector3();
  const rot = new THREE.Quaternion();
  const at = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const a = tirage(seedX + i * 2.3, seedZ, 1);
    // Trouees : un emplacement sur six reste vide.
    if (a < 0.16) continue;
    const x = x0 + span * ((i + 0.2 + 0.6 * tirage(seedX + i, seedZ, 2)) / count);
    const twin = tirage(seedX + i, seedZ, 3) < 0.3 ? 2 : 1;
    for (let n = 0; n < twin; n++) {
      const k = tirage(seedX + i * 1.9 + n * 11, seedZ - i, 4);
      const length = (n === 0 ? 0.62 : 0.44) * (0.8 + 0.6 * k);
      const tilt = (n === 0 ? 0.3 : 0.2) + 0.5 * tirage(seedX + i + n * 5, seedZ, 5);
      const yaw = (tirage(seedZ + i * 2.1 + n, seedX, 6) - 0.5) * 1.05;
      const radius = SPIKE_RADIUS * (0.85 + 0.5 * tirage(seedX - i, seedZ + n, 7));
      dir.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), side * Math.cos(yaw) * Math.cos(tilt)).normalize();
      rot.setFromUnitVectors(UP_Y, dir);
      const px = x + n * 0.13, y = groundAt(px) - 0.04, z = side * (SPIKE_BASE_OFFSET + n * 0.1);
      const shaft = length * 0.66;
      out.add(new THREE.CylinderGeometry(radius * 0.76, radius, shaft, 6), m4.compose(at.set(px, y, z).addScaledVector(dir, shaft / 2), rot, new THREE.Vector3(1, 1, 1)), SPIKE_WOOD.clone().lerp(WOOD_DARK, 0.6 * k));
      out.add(new THREE.ConeGeometry(radius * 0.76, length - shaft, 6), m4.compose(at.set(px, y, z).addScaledVector(dir, shaft + (length - shaft) / 2), rot, new THREE.Vector3(1, 1, 1)), SPIKE_TIP);
    }
  }
  spikeMaterial ??= woodMaterial();
  const mesh = new THREE.Mesh(out.build(), spikeMaterial);
  mesh.name = 'palisade_spikes';
  mesh.userData['sharedMaterial'] = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * ESSAI (passe « finition 4194 », etat `pieuxLongs`, demande d'Antoine : « allonge les pieux vers l'exterieur pour que
 * leurs pointes se voient au zoom normal ; ajoute-en dans les portions clairsemees ») : pieux d'un troncon fixe.
 *  - Espacement naturel sans trouee : pas tires entre 0,27 et 0,44 case, parfois un pieu double.
 *  - Plus longs (0,85 a 1,3 case) et plus redresses (50 a 62 degres), plus epais. Constat de la premiere version (32
 *    a 50 degres) : sur le mur face a la camera (inclinaison 28 degres), un pieu dresse vers l'exterieur a cet angle
 *    pointe presque vers l'objectif et se voit en raccourci. La POINTE s'arrete entre 0,6 et 0,78 case de l'axe du
 *    mur : la zone de degats de la simulation (sim/systems/wallSpikes.ts, data/walls.ts WALL_SPIKES) va jusqu'a 0,78 ;
 *    la longueur gagnee l'est donc en hauteur.
 *  - Bout qui touche une porte (`portes`) : une demi-case degagee, pieux penches a l'ecart du passage.
 * Rendu seulement. PROVISOIRE.
 *
 * `inclines` (passe « rivieres, relief et pieux », etat `pieuxInclines`, demande d'Antoine : « les pieux pointent trop
 * vers le ciel et leur bois se detache de celui de la palissade ; incline-les davantage vers l'exterieur, allonge-les
 * pour que les pointes ressortent au zoom habituel, reprends les teintes du bois de la palissade, garde la
 * repartition ») : MEME REPARTITION (memes tirages : positions, pieux doubles, degagement des portes), mais
 *  - plus couches : 33 a 43 degres au-dessus de l'horizontale (50 a 62 avant) : de profil (murs est et ouest, murs en
 *    biais : la plus grande partie de l'enceinte), de nettes diagonales penchees vers l'exterieur. Le mur tourne vers la
 *    camera reste le cas difficile : un pieu dirige vers l'exterieur y pointe vers l'objectif (camera a 28 degres) et se
 *    voit en raccourci, quelle que soit son inclinaison. Essais ecartes : 25-35 degres (presque dans l'axe : moignons
 *    clairs au pied du mur) ; 14-22 degres (bois coupe pose au pied du mur, piquets couches de profil) ;
 *  - CROISES : penches tour a tour a gauche et a droite (18 a 30 degres), un pieu double forme une croix ; vus de face
 *    (mur tourne vers la camera, ou un pieu dirige vers l'exterieur pointe vers l'objectif), ils dessinent des diagonales ;
 *  - plus longs (1 a 1,7 case) : pointes entre ESSAI_PIEUX_INCLINES_REACH - 0,08 et ESSAI_PIEUX_INCLINES_REACH de l'axe
 *    du mur ; la zone de degats de l'essai va jusque-la (main.ts, syncWallSpikesRule) ;
 *  - bois des rondins de la palissade (ecorce BARKS, pointe taillee HEWN) au lieu du bois sombre et de la pointe claire.
 */
function buildLongSpikes(x0: number, x1: number, side: 1 | -1, groundAt: (x: number) => number, seedX: number, seedZ: number, portes?: { a: boolean; b: boolean }, inclines = false): THREE.Mesh {
  const out = new MergedGeometry();
  const dir = new THREE.Vector3();
  const rot = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const DEGAGE = 0.5;
  const start = x0 + (portes?.a ? DEGAGE : 0);
  const stop = x1 - (portes?.b ? DEGAGE : 0);
  let x = start + 0.04 + 0.1 * tirage(seedX, seedZ, 11);
  for (let i = 0; x <= stop && i < 400; i++) {
    const twin = tirage(seedX + i * 1.3, seedZ + i * 2.3, 13) < 0.22 ? 2 : 1;
    for (let n = 0; n < twin; n++) {
      const s = seedX + i * 1.9 + n * 11;
      const reach = inclines ? ESSAI_PIEUX_INCLINES_REACH - 0.08 * tirage(s, seedZ - i, 14) : 0.6 + 0.18 * tirage(s, seedZ - i, 14);
      const tilt = inclines ? 0.58 + 0.17 * tirage(s, seedZ, 15) : 0.87 + 0.21 * tirage(s, seedZ, 15);
      const base = SPIKE_BASE_OFFSET - 0.03 + 0.06 * tirage(seedZ + i, s, 16) + n * 0.08;
      let yaw = inclines ? ((i + n) % 2 === 0 ? 1 : -1) * (0.31 + 0.21 * tirage(seedZ + i * 2.1 + n, seedX, 17)) : (tirage(seedZ + i * 2.1 + n, seedX, 17) - 0.5) * 0.6;
      // Pres d'une porte : penche a l'ecart du passage (vers l'interieur du troncon).
      if (portes?.a && x - x0 < 1.1) yaw = 0.12 + Math.abs(yaw) * 0.7;
      if (portes?.b && x1 - x < 1.1) yaw = -0.12 - Math.abs(yaw) * 0.7;
      const length = inclines
        ? Math.min(1.7, Math.max(1, (reach - base) / Math.max(0.3, Math.cos(tilt) * Math.cos(yaw))))
        : Math.min(1.3, Math.max(0.85, (reach - base) / Math.max(0.3, Math.cos(tilt) * Math.cos(yaw))));
      const radius = SPIKE_RADIUS * ((inclines ? 1.6 : 1.3) + 0.5 * tirage(seedX - i, seedZ + n, 18));
      dir.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), side * Math.cos(yaw) * Math.cos(tilt)).normalize();
      rot.setFromUnitVectors(UP_Y, dir);
      const px = x + n * 0.12, y = groundAt(px) - 0.05, z = side * base;
      const shaft = length * (inclines ? 0.72 : 0.6);
      const k = tirage(s, seedZ + 3, 19);
      // Bois : celui des pieux du jeu (fut sombre, pointe claire), ou celui des rondins de la palissade (inclines).
      const wood = inclines ? BARKS[Math.floor(k * BARKS.length)]!.clone().multiplyScalar(0.84 + 0.3 * tirage(s, seedZ + 5, 21)) : SPIKE_WOOD.clone().lerp(WOOD_DARK, 0.55 * k);
      const tip = inclines ? HEWN[(i + n) % 2]!.clone().multiplyScalar(0.9 + 0.2 * tirage(s, seedZ + 7, 22)) : SPIKE_TIP;
      out.add(new THREE.CylinderGeometry(radius * 0.8, radius, shaft, 6), m4.compose(at.set(px, y, z).addScaledVector(dir, shaft / 2), rot, new THREE.Vector3(1, 1, 1)), wood);
      out.add(new THREE.ConeGeometry(radius * 0.8, length - shaft, 6), m4.compose(at.set(px, y, z).addScaledVector(dir, shaft + (length - shaft) / 2), rot, new THREE.Vector3(1, 1, 1)), tip);
    }
    x += 0.27 + 0.17 * tirage(seedX + i * 3.1, seedZ - i, 20);
  }
  spikeMaterial ??= woodMaterial();
  const mesh = new THREE.Mesh(out.build(), spikeMaterial);
  mesh.name = 'palisade_spikes';
  mesh.userData['sharedMaterial'] = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Piece d'un mur (segment ou porte) : rendu de jeu, editeur et apercu (pose, chantier, piece batie). Le modele
 *  d'atelier valide du type de la piece l'habille quand il existe (2026-11-29, palissade et porte d'Antoine :
 *  render/wallModels.ts) ; sinon, rendu procedural de ce fichier. `options` : cote exterieur du camp, piece vivante
 *  (onglets avec ses voisines), apercu de pose. */
export function buildWallPieceView(s: WallSegment, gate: boolean, options: RampartViewOptions = {}): THREE.Group {
  const model = wallModelFor(gate, options.wallType);
  if (model) return buildRampartView(model, s, gate, options);
  return gate ? buildPalisadeGate(s) : buildPalisadeSegment(s);
}

/** Apercu de pose : memes pieces, teintees vert (valide) ou rouge
 *  (invalide), translucides. */
export function tintWallGhost(view: THREE.Object3D, valid: boolean): void {
  const color = new THREE.Color(valid ? 0x7ee08a : 0xff6b6b);
  view.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false });
    mesh.material = mat;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
  });
}

/** Libere ce qu'une vue de mur possede en propre (geometries et materiaux
 *  generes ; rien n'est partage avec un cache d'assets). */
export function disposeWallPieceView(view: THREE.Object3D): void {
  // Rempart d'atelier : retire des onglets et des changements de niveau (render/wallModels.ts).
  disposeRampartView(view);
  view.traverse((o) => {
    essaiTemoins.delete(o);
    essaiRondins.delete(o);
    essaiPieuxTemoins.delete(o);
    essaiPieuxVaries.delete(o);
    essaiPieuxLongs.delete(o);
    essaiPieuxInclines.delete(o);
    for (const t of essaiTorches) if (t.torch === o) essaiTorches.delete(t);
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    // Torches : materiaux partages par tous les feux (render/fireProps.ts), jamais liberes ici.
    if (mesh.userData['sharedMaterial']) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) m.dispose();
  });
}
