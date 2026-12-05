import * as THREE from 'three';
import type { FactionColor } from '../config/factions';
import { Rng } from '../core/rng';
import { PIECE_KINDS, type BuildingPiece, type PieceKind } from '../data/buildingModels';
import { buildingMaterial, mergedPiecesGeometry } from './buildingKit';
import { smokeTexture } from './buildingDamageFx';
import { applyContactShading } from './contactMap';
import { surfaceY } from './terrainSurface';

/**
 * DEBRIS D'UN BATIMENT DETRUIT (2026-12-05, demande et choix d'Antoine : « qu'il laisse derriere lui des debris [...]
 * jusqu'a reconstruction par-dessus » ; ses propres pieces, jusqu'a ce qu'on construise dessus). Rendu seulement : la
 * simulation a deja libere les cases ; les debris ne bloquent rien et ne se recoltent pas.
 *
 * Un TAS par batiment, fait des pieces de SON modele d'atelier au rang montre (render/buildingKit.ts : memes rondins,
 * poutres, pierres, pans de toit, toiles de faction), fusionne en une geometrie :
 *  - SOUCHES : une partie des pieces posees au sol reste en place, les poteaux coupes bas (0,15 a 0,45 de leur
 *    hauteur), les pierres de fondation telles quelles : l'emprise du batiment reste lisible ;
 *  - TAS : d'autres pieces, raccourcies (cassees), couchees au hasard dans l'emprise, plus hautes au centre ; les pans
 *    de toit restent un peu dresses.
 * Nombre de pieces selon la surface (14 a 90, 4,5 par case). Un batiment sans modele d'atelier (camps ennemis, modeles achetes) laisse
 * un tas commun de rondins, poutres, planches et pierres a sa taille. Couleurs du modele assombries (bois noirci) ;
 * ombre de contact et brume comme tout batiment. Tirages deterministes (graine de la position).
 *
 * RECONSTRUCTION : un batiment ou une piece de mur pose ensuite efface les pieces du tas couvertes par son emprise
 * (clearInside) ; le reste du tas demeure.
 *
 * INCENDIE (2026-12-05, demande d'Antoine : « un petit peu de fumee qui sort des debris [...] un truc tres leger a deux
 * trois endroits sur le debris. Rajoute egalement en dessous une petite couche sombre pour simuler un peu l'incendie ») :
 *  - SOL BRULE : sous chaque tas, une tache de suie irreguliere (charbon, cendre, bord roussi), translucide, drapee sur
 *    le relief, un peu plus large que l'emprise ; quatre dessins tires une fois, orientes au hasard par tas ;
 *  - FUMEE : 1 a 3 filets selon la taille du tas (piece de mur 1, Maison 2, plus grand 3), poses sur les pieces les
 *    plus hautes ; une volute grise tres pale toutes les 0,9 a 1,7 s, qui monte lentement et se dissipe en ~4 s ;
 *    meme vent et meme texture que la fumee des batiments endommages, assombrie la nuit. Elle dure tant que le tas
 *    est la (un filet recouvert par une reconstruction s'eteint). Temps de l'ecran, fige en pause (dt = 0).
 */
export interface DebrisSource {
  /** Pieces du modele au rang montre (repere du modele : origine au centre de l'emprise, entree vers +Z) ; vide : tas
   *  commun. */
  pieces: readonly BuildingPiece[];
  /** Demi-emprise (cases, repere du modele). */
  halfX: number;
  halfZ: number;
  faction: FactionColor;
  /** Repere du batiment dans le monde : centre au sol, lacet (rotation.y). */
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Piece de mur : etirement de l'axe X (longueur reelle / longueur nominale du module). */
  stretchX?: number;
}

interface Heap {
  mesh: THREE.Mesh;
  pieces: BuildingPiece[];
  /** Centre de chaque piece dans le monde (x, z). */
  centers: { x: number; z: number }[];
  faction: FactionColor;
  /** Sol brule sous le tas. */
  scorch: THREE.Mesh;
  /** Filets de fumee (monde). */
  vents: Vent[];
  /** Tirages des volutes de ce tas. */
  random: () => number;
}

/** Controle (arrowInspection.debris) : un element par tas, plus le nombre de volutes vivantes. */
export type DebrisInspection = { x: number; z: number; pieces: number; filets: number; solBrule: { largeur: number; profondeur: number } }[] & { volutes?: number };

interface Vent {
  x: number;
  y: number;
  z: number;
  /** Secondes avant la prochaine volute. */
  wait: number;
}

interface Puff {
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size0: number;
  size1: number;
  alpha: number;
}

/** Teinte multipliee aux couleurs du modele : bois noirci, pierre salie. PROVISOIRE. */
const CHARRED = new THREE.Color(0.58, 0.54, 0.5);
/** Pieces jamais reprises dans un tas (lumieres et feux). */
const SKIPPED: ReadonlySet<string> = new Set(['lueur', 'torche']);
/** Pieces qui peuvent rester debout, coupees (souches). */
const POSTS: ReadonlySet<string> = new Set(['rondin', 'pieu']);
const STONES: ReadonlySet<string> = new Set(['pierre', 'pierre-cale', 'pierre-plate', 'pierre-ronde']);
/** Tas commun : types et poids. */
const GENERIC: readonly [PieceKind, number][] = [['rondin', 3], ['poutre', 3], ['planche', 3], ['pierre', 2], ['pierre-plate', 1], ['toit-planches', 1], ['demi-rondin', 1]];

const Y = new THREE.Vector3(0, 1, 0);
const DEG = 180 / Math.PI;

/** Sol brule : marge autour de l'emprise, pas du drape sur le relief, hauteur au-dessus du sol. PROVISOIRE. */
const SCORCH_MARGIN = 0.7;
const SCORCH_STEP = 0.5;
const SCORCH_LIFT = 0.04;
/** Dessins de suie differents (tires une fois). */
const SCORCH_VARIANTS = 4;
/** Fumee : intervalle entre deux volutes d'un filet (s), opacite de pointe, couleurs jour et nuit. PROVISOIRE. */
const VENT_INTERVAL = [0.9, 1.7] as const;
const PUFF_ALPHA = 0.3;
const SMOKE_DAY = new THREE.Color(0xcac5be);
const SMOKE_NIGHT = new THREE.Color(0x676b74);
/** Volutes vivantes au plus, tous tas confondus. */
const MAX_PUFFS = 150;

export class BuildingDebris {
  readonly group = new THREE.Group();
  private readonly heaps: Heap[] = [];
  private readonly material: THREE.MeshStandardMaterial;
  private readonly scorchMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly puffs: Puff[] = [];
  /** Volutes eteintes, reprises par les suivantes. */
  private readonly spare: THREE.Sprite[] = [];
  private readonly smokeColor = SMOKE_DAY.clone();

  constructor() {
    this.group.name = 'building-debris';
    this.material = buildingMaterial();
    this.material.color.copy(CHARRED);
    applyContactShading(this.material);
  }

  /** Pose le tas d'un batiment detruit. */
  spawn(src: DebrisSource): void {
    const rng = new Rng(seedOf(src.x, src.z));
    const r = () => rng.next();
    const pieces = heapPieces(src, r);
    if (pieces.length === 0) return;
    const mesh = new THREE.Mesh(mergedPiecesGeometry(pieces, src.faction), this.material);
    mesh.position.set(src.x, src.y, src.z);
    mesh.rotation.y = src.yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'debris';
    this.group.add(mesh);
    const c = Math.cos(src.yaw), s = Math.sin(src.yaw);
    const centers = pieces.map((p) => ({ x: src.x + p.position[0] * c + p.position[2] * s, z: src.z - p.position[0] * s + p.position[2] * c }));
    // Sol brule.
    const scorch = new THREE.Mesh(scorchGeometry(src, r), this.scorchMaterial(Math.floor(r() * SCORCH_VARIANTS)));
    scorch.position.copy(mesh.position);
    scorch.rotation.y = src.yaw;
    scorch.receiveShadow = true;
    scorch.name = 'debris-sol-brule';
    this.group.add(scorch);
    // Filets de fumee : 1 pour un tas etroit (piece de mur), 2 pour un batiment, 3 au-dela de 9 cases ; sur les pieces
    // les plus hautes (un peu de hasard), ecartees de 0,8 case au plus (moins sur un petit tas).
    const area = 4 * Math.max(0.4, src.halfX) * Math.max(0.3, src.halfZ);
    const count = Math.min(src.halfX, src.halfZ) < 0.5 ? 1 : area < 9 ? 2 : 3;
    const ranked = pieces.map((p) => ({ p, score: p.position[1] + p.taille[1] / 2 + r() * 0.5 })).sort((a, b) => b.score - a.score);
    const vents: Vent[] = [];
    const gap = Math.min(0.8, 0.15 + 0.5 * Math.min(src.halfX, src.halfZ));
    for (const { p } of ranked) {
      if (vents.length >= count) break;
      const x = src.x + p.position[0] * c + p.position[2] * s, z = src.z - p.position[0] * s + p.position[2] * c;
      if (vents.some((v) => Math.hypot(v.x - x, v.z - z) < gap)) continue;
      vents.push({ x, y: src.y + p.position[1] + 0.1, z, wait: r() * VENT_INTERVAL[1] });
    }
    this.heaps.push({ mesh, pieces, centers, faction: src.faction, scorch, vents, random: r });
  }

  /** A chaque image : volutes des filets. `dt` en secondes d'ecran (0 en pause : tout se fige), `night` : facteur de
   *  nuit (0 jour, 1 nuit), qui assombrit la fumee. */
  tick(dt: number, night = 0): void {
    if (dt <= 0) return;
    this.smokeColor.lerpColors(SMOKE_DAY, SMOKE_NIGHT, night);
    const alpha = PUFF_ALPHA * (1 - 0.25 * night);
    for (const heap of this.heaps) {
      const r = heap.random;
      for (const v of heap.vents) {
        v.wait -= dt;
        while (v.wait <= 0) {
          v.wait += VENT_INTERVAL[0] + r() * (VENT_INTERVAL[1] - VENT_INTERVAL[0]);
          if (this.puffs.length >= MAX_PUFFS) continue;
          // Meme vent que la fumee des batiments endommages (+X), en plus lent.
          this.spawnPuff(v.x + (r() - 0.5) * 0.2, v.y, v.z + (r() - 0.5) * 0.2, alpha, 0.07 + (r() - 0.5) * 0.06, 0.28 + r() * 0.14, (r() - 0.5) * 0.06, 3.4 + r() * 1.4, 0.22 + r() * 0.1, 0.95 + r() * 0.35, r);
        }
      }
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]!;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        this.group.remove(p.sprite);
        this.spare.push(p.sprite);
        this.puffs.splice(i, 1);
        continue;
      }
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt * (1 - t * 0.5);
      p.sprite.position.z += p.vz * dt;
      p.sprite.scale.setScalar(p.size0 + (p.size1 - p.size0) * Math.sqrt(t));
      p.sprite.material.color.copy(this.smokeColor);
      // Apparition douce, disparition lente.
      p.sprite.material.opacity = p.alpha * Math.min(1, t * 4) * (1 - t);
    }
  }

  private spawnPuff(x: number, y: number, z: number, alpha: number, vx: number, vy: number, vz: number, life: number, size0: number, size1: number, r: () => number): THREE.Sprite {
    const sprite = this.spare.pop() ?? new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTexture(), transparent: true, opacity: 0, depthWrite: false }));
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(size0);
    sprite.material.rotation = r() * Math.PI * 2;
    sprite.material.color.copy(this.smokeColor);
    sprite.material.opacity = 0;
    sprite.name = 'debris-fumee';
    this.group.add(sprite);
    this.puffs.push({ sprite, vx, vy, vz, age: 0, life, size0, size1, alpha });
    return sprite;
  }

  /** Materiau du sol brule (un par dessin, meme programme). */
  private scorchMaterial(k: number): THREE.MeshStandardMaterial {
    let m = this.scorchMaterials[k];
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        map: scorchTexture(k),
        transparent: true,
        depthWrite: false,
        roughness: 1,
        metalness: 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -64,
      });
      // Ombre de contact et voile de brume, comme le sol qu'elle recouvre.
      applyContactShading(m);
      this.scorchMaterials[k] = m;
    }
    return m;
  }

  private removeHeap(i: number): void {
    const heap = this.heaps[i]!;
    this.group.remove(heap.mesh, heap.scorch);
    heap.mesh.geometry.dispose();
    heap.scorch.geometry.dispose();
    this.heaps.splice(i, 1);
  }

  /** Efface les pieces des tas dont le centre tombe dans le rectangle (monde), agrandi de `margin` : un batiment pose
   *  par-dessus. Renvoie le nombre de pieces retirees. */
  clearInside(minX: number, maxX: number, minZ: number, maxZ: number, margin = 0.25): number {
    let removed = 0;
    const inside = (x: number, z: number) => x >= minX - margin && x <= maxX + margin && z >= minZ - margin && z <= maxZ + margin;
    for (let i = this.heaps.length - 1; i >= 0; i--) {
      const heap = this.heaps[i]!;
      const keep: number[] = [];
      heap.centers.forEach((p, k) => {
        if (inside(p.x, p.z)) removed++;
        else keep.push(k);
      });
      if (keep.length === heap.pieces.length) continue;
      if (keep.length < 3) {
        removed += keep.length;
        this.removeHeap(i);
        continue;
      }
      heap.mesh.geometry.dispose();
      heap.pieces = keep.map((k) => heap.pieces[k]!);
      heap.centers = keep.map((k) => heap.centers[k]!);
      heap.mesh.geometry = mergedPiecesGeometry(heap.pieces, heap.faction);
      // Un filet recouvert par la construction s'eteint ; le sol brule reste sous ce qui demeure du tas.
      heap.vents = heap.vents.filter((v) => !inside(v.x, v.z));
    }
    return removed;
  }

  /** Nouvelle partie : plus aucun tas ni volute. */
  clear(): void {
    for (let i = this.heaps.length - 1; i >= 0; i--) this.removeHeap(i);
    for (const p of this.puffs) {
      this.group.remove(p.sprite);
      this.spare.push(p.sprite);
    }
    this.puffs.length = 0;
  }

  /** Prechauffage (ecran de chargement) : un petit tas, son sol brule et une volute poses sous le point donne, le temps
   *  des premieres images ; le premier batiment detruit de la partie ne compile aucun programme. Renvoie le retrait. */
  exposeForShaderWarmup(x: number, y: number, z: number): () => void {
    const before = this.heaps.length;
    this.spawn({ pieces: [], halfX: 0.6, halfZ: 0.6, faction: 'neutral', x, y: y - 0.05, z, yaw: 0 });
    const added = this.heaps.slice(before);
    const puff = this.spawnPuff(x, y + 0.5, z, 0.01, 0, 0, 0, 1e9, 0.3, 0.3, () => 0.5);
    puff.material.opacity = 0.01;
    return () => {
      for (const heap of added) {
        const i = this.heaps.indexOf(heap);
        if (i >= 0) this.removeHeap(i);
      }
      const k = this.puffs.findIndex((p) => p.sprite === puff);
      if (k >= 0) {
        this.group.remove(puff);
        this.spare.push(puff);
        this.puffs.splice(k, 1);
      }
    };
  }

  /** Controle : tas presents (centre, pieces, filets de fumee, cases du sol brule) et volutes vivantes. */
  inspect(): DebrisInspection {
    const out: DebrisInspection = this.heaps.map((h) => {
      h.scorch.geometry.computeBoundingBox();
      const b = h.scorch.geometry.boundingBox!;
      return { x: +h.mesh.position.x.toFixed(2), z: +h.mesh.position.z.toFixed(2), pieces: h.pieces.length, filets: h.vents.length, solBrule: { largeur: +(b.max.x - b.min.x).toFixed(2), profondeur: +(b.max.z - b.min.z).toFixed(2) } };
    });
    out.volutes = this.puffs.length;
    return out;
  }
}

/** Sol brule d'un tas : grille drapee sur le relief (repere du batiment, pose comme le tas), emprise + SCORCH_MARGIN,
 *  dessin de suie oriente au hasard (8 orientations : echanges et miroirs des coordonnees de texture). */
function scorchGeometry(src: DebrisSource, r: () => number): THREE.BufferGeometry {
  const hx = Math.max(0.4, src.halfX) + SCORCH_MARGIN;
  const hz = Math.max(0.3, src.halfZ) + SCORCH_MARGIN;
  const nx = Math.max(4, Math.ceil((2 * hx) / SCORCH_STEP)), nz = Math.max(4, Math.ceil((2 * hz) / SCORCH_STEP));
  const orient = Math.floor(r() * 8);
  const c = Math.cos(src.yaw), s = Math.sin(src.yaw);
  const positions: number[] = [], uvs: number[] = [], index: number[] = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / nz;
      const lx = -hx + 2 * hx * u, lz = -hz + 2 * hz * v;
      const wx = src.x + lx * c + lz * s, wz = src.z - lx * s + lz * c;
      positions.push(lx, surfaceY(wx, wz) - src.y + SCORCH_LIFT, lz);
      let tu = u, tv = v;
      if (orient & 4) [tu, tv] = [tv, tu];
      if (orient & 1) tu = 1 - tu;
      if (orient & 2) tv = 1 - tv;
      uvs.push(tu, tv);
    }
  }
  const row = nx + 1;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * row + i, b = a + row, d = b + 1, e = a + 1;
      // Faces vers le haut (+Y).
      index.push(a, b, e, e, b, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const scorchTextures: THREE.Texture[] = [];

/** Dessin de suie `k` (tire une fois, graine fixe) : tache au contour irregulier, charbon et cendre melanges par un
 *  bruit, bord roussi brun, opacite 0 au bord a ~0,85 au coeur. */
function scorchTexture(k: number): THREE.Texture {
  const cached = scorchTextures[k];
  if (cached) return cached;
  const S = 128;
  const rng = new Rng(0x5c0c4 + k * 7919);
  const r = () => rng.next();
  const lattice = (n: number) => {
    const v = Array.from({ length: n * n }, r);
    return (x: number, y: number) => {
      const fx = x * n, fy = y * n;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (i: number, j: number) => v[(((j % n) + n) % n) * n + (((i % n) + n) % n)]!;
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
      const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
      return top + (bottom - top) * sy;
    };
  };
  const n1 = lattice(6), n2 = lattice(17), n3 = lattice(40);
  const harmonics = [2, 3, 5, 7].map((h, i) => ({ h, a: [0.07, 0.06, 0.035, 0.02][i]!, p: r() * Math.PI * 2 }));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S, v = (y + 0.5) / S;
      const dx = u - 0.5, dy = v - 0.5;
      const d = Math.hypot(dx, dy) / 0.5;
      const th = Math.atan2(dy, dx);
      let edge = 0.8 + (n2(u, v) - 0.5) * 0.22;
      for (const { h, a, p } of harmonics) edge += a * Math.sin(h * th + p);
      const inside = 1 - smooth(edge - 0.22, edge, d);
      if (inside <= 0) continue;
      const big = n1(u, v), fine = n3(u, v);
      // Charbon (sombre) ou cendre (gris) selon le bruit ; bord roussi.
      const coal = smooth(0.25, 0.6, big * 0.7 + fine * 0.3);
      const rim = smooth(0.7, 1, d / edge);
      let R = 62 + (16 - 62) * coal, G = 57 + (13 - 57) * coal, B = 52 + (11 - 52) * coal;
      R += (58 - R) * rim * 0.6;
      G += (40 - G) * rim * 0.6;
      B += (24 - B) * rim * 0.6;
      const o = (y * S + x) * 4;
      img.data[o] = R;
      img.data[o + 1] = G;
      img.data[o + 2] = B;
      img.data[o + 3] = 255 * inside * (0.62 + 0.24 * coal + 0.14 * (fine - 0.5)) * (1 - 0.25 * rim);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  scorchTextures[k] = tex;
  return tex;
}

function seedOf(x: number, z: number): number {
  let h = Math.imul(Math.round(x * 64) ^ 0x2545f491, 0x9e3779b1) ^ Math.imul(Math.round(z * 64) + 0x6a09e667, 0x85ebca6b);
  h ^= h >>> 15;
  return Math.imul(h, 0xc2b2ae35) >>> 0;
}

/** Bas d'une piece (rotation ignoree : pieces debout ou couchees a plat). */
function bottomOf(p: BuildingPiece): number {
  return p.position[1] - p.taille[1] / 2;
}

function heapPieces(src: DebrisSource, r: () => number): BuildingPiece[] {
  const sx = src.stretchX ?? 1;
  const hx = Math.max(0.4, src.halfX), hz = Math.max(0.3, src.halfZ);
  const area = 4 * hx * hz;
  const target = Math.round(Math.min(90, Math.max(14, area * 4.5)));
  const usable = src.pieces.filter((p) => !SKIPPED.has(p.type) && p.partie !== 'tourelle');
  const pool = usable.length > 0 ? usable : genericPieces(hx, hz, target, r);
  const out: BuildingPiece[] = [];
  const used = new Set<BuildingPiece>();
  const id = () => `debris-${out.length}`;
  // 1. Souches et fondations, a leur place.
  for (const p of pool) {
    if (out.length >= target * 0.4) break;
    if (bottomOf(p) > 0.3 || r() > 0.55) continue;
    const standing = p.taille[1] >= Math.max(p.taille[0], p.taille[2]) && Math.abs(p.rotation[0]) < 30 && Math.abs(p.rotation[2]) < 30;
    if (standing && POSTS.has(p.type)) {
      const h = p.taille[1] * (0.15 + r() * 0.3);
      out.push({ ...p, id: id(), type: 'rondin', taille: [p.taille[0], h, p.taille[2]], position: [p.position[0] * sx, bottomOf(p) + h / 2, p.position[2]], rotation: [p.rotation[0] + (r() - 0.5) * 16, p.rotation[1], p.rotation[2] + (r() - 0.5) * 16] });
      used.add(p);
    } else if (STONES.has(p.type)) {
      out.push({ ...p, id: id(), position: [p.position[0] * sx, p.position[1], p.position[2]] });
      used.add(p);
    }
  }
  // 2. Tas : pieces cassees, couchees dans l'emprise, plus haut au centre.
  const heapHeight = Math.min(1.4, Math.max(0.35, 0.3 + 0.14 * Math.sqrt(area)));
  const longest = 1.2 * Math.max(hx, hz);
  const candidates = pool.filter((p) => !used.has(p));
  const weights = candidates.map((p) => Math.sqrt(p.taille[0] * p.taille[1] * p.taille[2]) + 0.05);
  const q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), yaw = new THREE.Quaternion(), e = new THREE.Euler();
  for (let guard = 0; out.length < target && candidates.length > 0 && guard < 400; guard++) {
    const p = candidates[pickWeighted(weights, r)]!;
    const t: [number, number, number] = [p.taille[0], p.taille[1], p.taille[2]];
    const li = t[1] >= t[0] && t[1] >= t[2] ? 1 : t[0] >= t[2] ? 0 : 2;
    t[li] = Math.min(t[li] * (0.45 + r() * 0.5), 2.4, longest);
    // Couchee : une piece debout (longueur en Y) bascule sur X ; puis inclinaison et lacet au hasard.
    q.identity();
    if (li === 1) q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    const roof = p.type.startsWith('toit');
    tilt.setFromEuler(e.set((r() - 0.5) * (roof ? 1.1 : 0.45), 0, (r() - 0.5) * (roof ? 1.1 : 0.45)));
    yaw.setFromAxisAngle(Y, r() * Math.PI * 2);
    q.premultiply(tilt).premultiply(yaw);
    e.setFromQuaternion(q, 'XYZ');
    const a = r() * Math.PI * 2, u = Math.pow(r(), 0.6);
    const thick = Math.min(t[0], t[1], t[2]) / 2;
    const rise = heapHeight * (1 - u * u) * (0.35 + 0.65 * r());
    out.push({ ...p, id: id(), taille: t, rotation: [e.x * DEG, e.y * DEG, e.z * DEG], position: [Math.cos(a) * u * hx * 0.95, thick + rise, Math.sin(a) * u * hz * 0.95] });
  }
  return out;
}

function pickWeighted(weights: readonly number[], r: () => number): number {
  let total = 0;
  for (const w of weights) total += w;
  let x = r() * total;
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i]!;
    if (x <= 0) return i;
  }
  return weights.length - 1;
}

/** Tas commun (batiment sans modele d'atelier) : pieces des types de GENERIC, tailles de depart de l'atelier. */
function genericPieces(hx: number, hz: number, count: number, r: () => number): BuildingPiece[] {
  const weights = GENERIC.map(([, w]) => w);
  const out: BuildingPiece[] = [];
  for (let i = 0; i < count; i++) {
    const kind = GENERIC[pickWeighted(weights, r)]![0];
    const def = PIECE_KINDS[kind];
    const k = 0.8 + r() * 0.5;
    out.push({ id: `commun-${i}`, type: kind, matiere: def.matiere, taille: [def.taille[0] * k, def.taille[1] * k, def.taille[2] * k], position: [(r() - 0.5) * hx, 1, (r() - 0.5) * hz], rotation: [0, 0, 0], niveau: 1, graine: Math.floor(r() * 1e6) });
  }
  return out;
}
