import * as THREE from 'three';
import { FACTION_PALETTES, LOCAL_PLAYER_COLOR, type FactionColor } from '../config/factions';
import { piecesAtLevel, viseeAtLevel, type BuildingModel, type BuildingPiece, type PieceMatter } from '../data/buildingModels';
import { buildTorch, disposeFireProp } from './fireProps';

/**
 * CONSTRUCTEUR DES BATIMENTS D'ATELIER (2026-11-28, demande d'Antoine ; data/buildingModels.ts) : le meme pour le
 * jeu (render/buildingAtelier.ts) et pour l'atelier de batiments (src/buildingWorkshop). Chaque piece est une forme
 * GENEREE, sans asset, dans la famille de la palissade en rondins bruts (render/palisade.ts) : futs a sept pans
 * irreguliers, bois taille a la hache en bout, couleurs par sommet, facettes a plat. Un seul materiau (couleurs par
 * sommet) pour toutes les pieces d'un batiment.
 *
 * QUINZE FORMES (data/buildingModels.ts, PIECE_KINDS). Les huit premieres (2026-11-28, premiere passe) : rondin,
 * pieu, poutre, planche, pan de toiture en rangs, pierre en bloc, tonneau, toile. Sept de plus a la reprise des
 * modeles du meme jour : demi-rondin (face fendue vers le haut), contrefiche (jambe de force aux bouts coupes
 * d'aplomb et a plat), pan de planches posees a clin (bouts inegaux qui debordent), pan de bardeaux irreguliers,
 * pierre de calage en coin, pierre plate, pierre ronde. Reperes de cotes, pris a la palissade : pieux de 0,14 a
 * 0,22 case de diametre, poteaux de 0,30, traverses de 0,17.
 *
 * Deux assemblages des MEMES geometries de pieces (pieceGeometry) :
 *  - jeu : pieces fusionnees en un maillage (`corps`), plus un maillage par partie mobile (`tourelle`, Baliste), pose
 *    sur l'ancre `visee` ; un appel de dessin par batiment ;
 *  - atelier (`separe`) : un maillage par piece, pose a sa position et a sa rotation, pour la selection et les
 *    poignees.
 * Deterministe : les irregularites viennent de la graine de la piece (aucun Math.random).
 */

interface Palette {
  /** Tons du corps de la piece. */
  corps: readonly number[];
  /** Tons du bois coupe (bouts, pointes, face ecorcee) ou de l'accent. */
  coupe: readonly number[];
}

/** Teintes des matieres (sombres et un peu eteintes : village bati avec les moyens du bord). */
const PALETTES: Record<PieceMatter, Palette> = {
  ecorce: { corps: [0x6b4a2c, 0x5a3d24, 0x7a5633, 0x66503a], coupe: [0xd6ae76, 0xbd9255] },
  bois: { corps: [0x8f6337, 0x7f5730, 0x9a6d3d, 0x86603a], coupe: [0xc79f68, 0xb38a55] },
  'bois-clair': { corps: [0xb98f5a, 0xc89a62, 0xa98350, 0xbd9255], coupe: [0xd6ae76, 0xcaa46c] },
  'bois-sombre': { corps: [0x4e3520, 0x43301e, 0x5a3f27, 0x4a3524], coupe: [0x7a5633, 0x6b4a2c] },
  // Planches vieillies : tons inegaux, du brun moyen au brun clair, pour qu'une toiture de planches se lise planche
  // par planche, au soleil comme a l'ombre (reprise des modeles, 2026-11-28). Reste chaud : un bois trop gris
  // devient de l'ardoise dans l'ombre froide du jeu.
  'bois-gris': { corps: [0xb08a5c, 0x94714a, 0xc29c6c, 0x7c5f40], coupe: [0xd6b582, 0xc4a06c] },
  chaume: { corps: [0x857647, 0x76683c, 0x685c36, 0x8f8050], coupe: [0x5c5130, 0x6a5d38] },
  pierre: { corps: [0x6c6d72, 0x7b7c80, 0x5e5f66, 0x74757a], coupe: [0x8a8b90, 0x55565c] },
  toile: { corps: [0x4a3f3a, 0x574841, 0x3d3532, 0x51443c], coupe: [0x352e2b, 0x2e2826] },
  'toile-rouge': { corps: [0x6e2a22, 0x7d3127, 0x5a221c, 0x742c23], coupe: [0x4a1c17, 0x3e1713] },
  // Toile de faction : palette de la faction du proprietaire, choisie a la construction (factionClothPalette) ; celle-ci
  // n'est que le repli (joueur local, Bleu).
  'toile-faction': factionClothPalette(LOCAL_PLAYER_COLOR),
  fer: { corps: [0x3a3d42, 0x4a4e55, 0x2e3035, 0x42454b], coupe: [0x5a5e66, 0x26282c] },
  corde: { corps: [0x8a7550, 0x7a6644, 0x94805a, 0x6e5c3e], coupe: [0x5e4f34, 0x6a5a3c] },
  // Champ de la Maison (2026-11-30) : terre labouree (brun chaud, plus sombre que les chemins) et plants (vert des
  // buissons a baies, un peu eteint).
  terre: { corps: [0x5c4130, 0x684a36, 0x523a2a, 0x6e5038], coupe: [0x43301f, 0x4b3624] },
  feuillage: { corps: [0x45632f, 0x4f7036, 0x3c5729, 0x58793c], coupe: [0x324a22, 0x3a5427] },
};

/** Faction des toiles de faction quand aucune n'est donnee : le joueur local (Bleu). */
export const DEFAULT_BUILDING_FACTION: FactionColor = LOCAL_PLAYER_COLOR;

/** Palette d'une toile de faction (2026-11-28, version 3 des modeles) : tons du corps entre la couleur secondaire et
 *  la couleur principale du camp (config/factions.ts, source unique des couleurs), un peu eteints comme les autres
 *  toiles (bannieres du village, pas des aplats vifs) ; bords et revers dans la couleur secondaire assombrie. Une
 *  palette par camp : le meme modele sert a toutes les factions. */
export function factionClothPalette(color: FactionColor): Palette {
  const { primary, secondary } = FACTION_PALETTES[color] ?? FACTION_PALETTES[LOCAL_PLAYER_COLOR];
  const mix = (t: number, gain: number): number => {
    const a = new THREE.Color(secondary), b = new THREE.Color(primary);
    return a.lerp(b, t).multiplyScalar(gain).getHex();
  };
  return { corps: [mix(0.35, 0.85), mix(0.55, 0.85), mix(0.2, 0.85), mix(0.45, 0.85)], coupe: [mix(0, 0.75), mix(0, 0.6)] };
}

/** Tirages deterministes d'une piece (mulberry32). */
function tirages(seed: number): () => number {
  let s = (seed | 0) ^ 0x9e3779b9;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h | 0;
}

/** Triangles a plat (positions, normales, couleurs) dans le repere de la piece. */
class Facettes {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];
  private readonly n = new THREE.Vector3();
  private readonly u = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly g = new THREE.Vector3();

  /** Triangle dont la normale s'ecarte du point `dedans`. */
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, dedans: THREE.Vector3): void {
    this.n.crossVectors(this.u.subVectors(b, a), this.v.subVectors(c, a));
    if (this.n.lengthSq() < 1e-16) return;
    this.n.normalize();
    const flip = this.n.dot(this.g.addVectors(a, b).add(c).multiplyScalar(1 / 3).sub(dedans)) < 0;
    if (flip) this.n.negate();
    for (const p of flip ? [a, c, b] : [a, b, c]) {
      this.positions.push(p.x, p.y, p.z);
      this.normals.push(this.n.x, this.n.y, this.n.z);
      this.colors.push(color.r, color.g, color.b);
    }
  }

  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: THREE.Color, dedans: THREE.Vector3): void {
    this.tri(a, b, c, color, dedans);
    this.tri(a, c, d, color, dedans);
  }

  /** Ajoute les triangles d'une autre liste, transformes par `m`. */
  append(other: Facettes, m: THREE.Matrix4): void {
    const p = new THREE.Vector3();
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < other.positions.length; i += 3) {
      p.set(other.positions[i]!, other.positions[i + 1]!, other.positions[i + 2]!).applyMatrix4(m);
      this.positions.push(p.x, p.y, p.z);
      p.set(other.normals[i]!, other.normals[i + 1]!, other.normals[i + 2]!).applyMatrix3(nm).normalize();
      this.normals.push(p.x, p.y, p.z);
      this.colors.push(other.colors[i]!, other.colors[i + 1]!, other.colors[i + 2]!);
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    return g;
  }
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Ton d'une palette, eclairci ou assombri d'un facteur. */
function ton(list: readonly number[], pick: number, gain: number): THREE.Color {
  return new THREE.Color(list[Math.floor(pick * list.length) % list.length]!).multiplyScalar(gain);
}

/** Rondin brut debout (axe Y), pieds et tete a pans irreguliers ; `pointe` : tete taillee a la hache. */
function rondin(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number, pointe: boolean): void {
  const N = 7;
  const rx = t[0] / 2, rz = t[2] / 2, L = t[1];
  const a0 = r() * Math.PI * 2;
  const tipH = pointe ? Math.min(L * 0.45, Math.max(rx, rz) * 3.2) : 0;
  const y0 = -L / 2, y1 = L / 2 - tipH;
  const slant = pointe ? 0 : Math.min(rx, rz) * 0.5 * (r() - 0.5);
  const bark = Math.floor(r() * pal.corps.length);
  const bottom: THREE.Vector3[] = [], top: THREE.Vector3[] = [];
  for (let k = 0; k < N; k++) {
    const a = a0 + (k / N) * Math.PI * 2;
    const j = 0.93 + 0.14 * r();
    bottom.push(V(Math.cos(a) * rx * 1.06 * j, y0, Math.sin(a) * rz * 1.06 * j));
    top.push(V(Math.cos(a) * rx * j * 0.97, y1 + slant * Math.cos(a - a0) + (r() - 0.5) * 0.02, Math.sin(a) * rz * j * 0.97));
  }
  const axis = V(0, (y0 + y1) / 2, 0);
  const peel = Math.floor(r() * N * 3);
  for (let k = 0; k < N; k++) {
    const n = (k + 1) % N;
    const gain = 0.84 + 0.3 * r();
    const color = k === peel ? ton(pal.coupe, 0.99, 0.8 + 0.15 * gain) : new THREE.Color(pal.corps[bark]!).multiplyScalar(gain);
    out.quad(bottom[k]!, bottom[n]!, top[n]!, top[k]!, color, axis);
  }
  const foot = V(0, y0, 0);
  for (let k = 0; k < N; k++) out.tri(bottom[k]!, bottom[(k + 1) % N]!, foot, ton(pal.coupe, 0.99, 0.62 + 0.12 * r()), axis);
  if (pointe) {
    const off = Math.min(rx, rz) * 0.4;
    const apex = V(Math.cos(a0 + 1.3) * off, L / 2, Math.sin(a0 + 1.3) * off);
    for (let k = 0; k < N; k++) out.tri(top[k]!, top[(k + 1) % N]!, apex, ton(pal.coupe, (k % 2) * 0.5, 0.9 + 0.2 * r()), axis);
  } else {
    const head = V(0, y1, 0);
    for (let k = 0; k < N; k++) out.tri(top[k]!, top[(k + 1) % N]!, head, ton(pal.coupe, 0.01, 0.8 + 0.18 * r()), axis);
  }
}

/** Bois equarri couche le long de X : boite aux aretes un peu irregulieres, bouts en bois coupe. */
function poutre(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number, gauchi: number): void {
  const hx = t[0] / 2, hy = t[1] / 2, hz = t[2] / 2;
  const j = Math.min(hy, hz) * 0.14;
  const c: THREE.Vector3[] = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) c.push(V(sx * hx, sy * hy + (r() - 0.5) * j + sx * (r() - 0.5) * gauchi, sz * hz + (r() - 0.5) * j));
  const o = V(0, 0, 0);
  const pick = r();
  const face = (i: number, k: number, l: number, m: number, cut: boolean): void => out.quad(c[i]!, c[k]!, c[l]!, c[m]!, cut ? ton(pal.coupe, r(), 0.85 + 0.2 * r()) : ton(pal.corps, pick, 0.84 + 0.28 * r()), o);
  face(0, 1, 3, 2, true); // -X
  face(4, 5, 7, 6, true); // +X
  face(0, 1, 5, 4, false); // -Y
  face(2, 3, 7, 6, false); // +Y
  face(0, 2, 6, 4, false); // -Z
  face(1, 3, 7, 5, false); // +Z
}

/** Pan de toiture a plat (largeur X, rampant Z, bas de pente en +Z) : rangs qui se recouvrent, bord bas dechire. */
function toit(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number): void {
  const hx = t[0] / 2, hy = t[1] / 2, hz = t[2] / 2;
  const rangs = Math.min(8, Math.max(2, Math.round(t[2] / 0.3)));
  const cols = Math.min(8, Math.max(2, Math.round(t[0] / 0.38)));
  const o = V(0, -hy * 3, 0);
  const pas = t[2] / rangs;
  for (let k = 0; k < rangs; k++) {
    const zA = -hz + k * pas;
    const zB = Math.min(hz, zA + pas * 1.22);
    const lift = k === rangs - 1 ? 0 : 0.0;
    for (let i = 0; i < cols; i++) {
      const x0 = -hx + (i / cols) * t[0], x1 = -hx + ((i + 1) / cols) * t[0];
      const zb0 = zB + (k === rangs - 1 ? (r() - 0.35) * pas * 0.3 : (r() - 0.5) * pas * 0.16);
      const zb1 = zB + (k === rangs - 1 ? (r() - 0.35) * pas * 0.3 : (r() - 0.5) * pas * 0.16);
      const yA = hy * 0.3 + lift, yB = hy * (0.9 + 0.3 * r());
      const color = ton(pal.corps, r(), 0.8 + 0.34 * r());
      const a = V(x0, yA, zA), b = V(x1, yA, zA), c2 = V(x1, yB, zb1), d = V(x0, yB, zb0);
      out.quad(a, b, c2, d, color, o);
      // Tranche du rang (bas de pente) et joues aux deux bords du pan.
      out.quad(d, c2, V(x1, -hy, zb1), V(x0, -hy, zb0), ton(pal.coupe, r(), 0.9 + 0.2 * r()), V((x0 + x1) / 2, 0, zA));
      if (i === 0) out.quad(a, d, V(x0, -hy, zb0), V(x0, -hy, zA), ton(pal.coupe, r(), 0.95), V(0, 0, (zA + zB) / 2));
      if (i === cols - 1) out.quad(b, c2, V(x1, -hy, zb1), V(x1, -hy, zA), ton(pal.coupe, r(), 0.95), V(0, 0, (zA + zB) / 2));
    }
  }
  // Dessous et tranche haute.
  out.quad(V(-hx, -hy, -hz), V(hx, -hy, -hz), V(hx, -hy, hz), V(-hx, -hy, hz), ton(pal.coupe, 0.6, 0.7), V(0, hy, 0));
  out.quad(V(-hx, -hy, -hz), V(hx, -hy, -hz), V(hx, hy * 0.3, -hz), V(-hx, hy * 0.3, -hz), ton(pal.coupe, 0.2, 0.85), V(0, 0, 0));
}

/** Bloc de pierre degrossi : coins un peu rentres et inegaux, faces a peine bombees (un moellon, pas un galet). */
function pierre(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number): void {
  const h = [t[0] / 2, t[1] / 2, t[2] / 2] as const;
  const corner = (sx: number, sy: number, sz: number): THREE.Vector3 => V(sx * h[0] * (0.8 + 0.18 * r()), sy * h[1] * (0.82 + 0.16 * r()), sz * h[2] * (0.8 + 0.18 * r()));
  const c: THREE.Vector3[] = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) c.push(corner(sx, sy, sz));
  const o = V(0, 0, 0);
  const faces: [number, number, number, number, THREE.Vector3][] = [
    [0, 1, 3, 2, V(-h[0], 0, 0)], [4, 5, 7, 6, V(h[0], 0, 0)],
    [0, 1, 5, 4, V(0, -h[1], 0)], [2, 3, 7, 6, V(0, h[1], 0)],
    [0, 2, 6, 4, V(0, 0, -h[2])], [1, 3, 7, 5, V(0, 0, h[2])],
  ];
  for (const [i, k, l, m, mid] of faces) {
    const top = mid.clone().multiplyScalar(0.9 + 0.08 * r()).add(V((r() - 0.5) * h[0] * 0.24, (r() - 0.5) * h[1] * 0.24, (r() - 0.5) * h[2] * 0.24));
    const ring = [c[i]!, c[k]!, c[l]!, c[m]!];
    // Une teinte par face, a peine nuancee d'un eclat a l'autre : le bloc se lit d'abord par ses six faces.
    const base = ton(pal.corps, r(), 0.84 + 0.26 * r());
    for (let q = 0; q < 4; q++) out.tri(ring[q]!, ring[(q + 1) % 4]!, top, base.clone().multiplyScalar(0.95 + 0.1 * r()), o);
  }
}

/** Rondin fendu, couche le long de X : face fendue (bois clair) vers +Y, dos d'ecorce arrondi dessous, bouts coupes un
 *  peu de biais. Seuil, banc, marche, plancher. */
function demiRondin(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number): void {
  const K = 4;
  const hx = t[0] / 2, hy = t[1] / 2, rz = t[2] / 2;
  const bark = Math.floor(r() * pal.corps.length);
  const ring = (x: number): THREE.Vector3[] => {
    const pts: THREE.Vector3[] = [];
    const slant = (r() - 0.5) * Math.min(rz, t[1]) * 0.5;
    for (let k = 0; k <= K; k++) {
      const a = (k / K) * Math.PI;
      const j = k === 0 || k === K ? 1 : 0.92 + 0.14 * r();
      pts.push(V(x + slant * Math.cos(a), hy - Math.sin(a) * t[1] * j, Math.cos(a) * rz * (0.96 + 0.08 * r())));
    }
    return pts;
  };
  const a = ring(-hx), b = ring(hx);
  const o = V(0, 0, 0);
  for (let k = 0; k < K; k++) out.quad(a[k]!, a[k + 1]!, b[k + 1]!, b[k]!, new THREE.Color(pal.corps[bark]!).multiplyScalar(0.84 + 0.3 * r()), o);
  // Face fendue : deux bandes de bois clair, le fil du bois.
  const ma = a[0]!.clone().lerp(a[K]!, 0.5 + (r() - 0.5) * 0.3), mb = b[0]!.clone().lerp(b[K]!, 0.5 + (r() - 0.5) * 0.3);
  out.quad(a[0]!, ma, mb, b[0]!, ton(pal.coupe, 0.01, 0.9 + 0.14 * r()), o);
  out.quad(ma, a[K]!, b[K]!, mb, ton(pal.coupe, 0.99, 0.9 + 0.14 * r()), o);
  for (const end of [a, b]) {
    const c = end[0]!.clone().lerp(end[K]!, 0.5);
    for (let k = 0; k < K; k++) out.tri(end[k]!, end[k + 1]!, c, ton(pal.coupe, 0.99, 0.62 + 0.14 * r()), o);
  }
}

/** Jambe de force : barreau en biais dans sa boite, du pied (en bas, cote -X) a la tete (en haut, cote +X). Le pied
 *  est coupe d'aplomb (il s'appuie contre un poteau), la tete a plat (elle se glisse sous une poutre). Portee X,
 *  montee Y ; la section du barreau est sa profondeur Z. */
function contrefiche(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number): void {
  const hx = t[0] / 2, hy = t[1] / 2, hz = t[2] / 2;
  const e = t[2];
  const angle = Math.atan2(t[1], t[0]);
  const pied = Math.min(e / Math.max(Math.cos(angle), 0.2), t[1] * 0.85);
  const tete = Math.min(e / Math.max(Math.sin(angle), 0.2), t[0] * 0.85);
  const j = e * 0.07;
  const P = (x: number, y: number, z: number): THREE.Vector3 => V(x + (r() - 0.5) * j, y + (r() - 0.5) * j, z + (r() - 0.5) * j);
  // Profil : A (pied bas), D (tete, bout), C (tete, debut de la coupe), B (pied haut).
  const profil = (z: number): THREE.Vector3[] => [P(-hx, -hy, z), P(hx, hy, z), P(hx - tete, hy, z), P(-hx, -hy + pied, z)];
  const f = profil(hz), b = profil(-hz);
  const o = V(-tete / 4, pied / 4, 0);
  const pick = r();
  const corps = (): THREE.Color => ton(pal.corps, pick, 0.84 + 0.28 * r());
  out.quad(f[0]!, f[1]!, f[2]!, f[3]!, corps(), o);
  out.quad(b[0]!, b[1]!, b[2]!, b[3]!, corps(), o);
  out.quad(f[0]!, f[1]!, b[1]!, b[0]!, corps(), o);
  out.quad(f[3]!, f[2]!, b[2]!, b[3]!, corps(), o);
  out.quad(f[0]!, f[3]!, b[3]!, b[0]!, ton(pal.coupe, r(), 0.85 + 0.2 * r()), o);
  out.quad(f[1]!, f[2]!, b[2]!, b[1]!, ton(pal.coupe, r(), 0.85 + 0.2 * r()), o);
}

/** Pan de planches couchees le long de X, posees a clin (chaque planche couvre le haut de celle du dessous : son bord
 *  bas est releve, d'ou une marche par planche). Bouts inegaux qui debordent sur les cotes, largeurs de ton
 *  differentes, quelques planches en deux morceaux sur un pan large. Bas de pente vers +Z. */
function toitPlanches(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number): void {
  const hx = t[0] / 2, hy = t[1] / 2, hz = t[2] / 2;
  const rangs = Math.min(12, Math.max(2, Math.round(t[2] / 0.27)));
  const pas = t[2] / rangs;
  const ep = Math.max(0.015, t[1] * 0.5);
  const leve = t[1] - ep;
  const deborde = Math.min(0.14, t[0] * 0.075);
  const planche = (x0: number, x1: number, zA: number, zB0: number, zB1: number, gain: number): void => {
    const y0 = -hy + (r() - 0.5) * ep * 0.2;
    // Huit coins : bord haut (zA) pose sur le pan, bord bas (zB) releve de `leve`.
    const c = (x: number, bas: boolean, dessus: boolean): THREE.Vector3 => V(x, y0 + (bas ? leve : 0) + (dessus ? ep : 0), bas ? (x === x0 ? zB0 : zB1) : zA);
    const o = V((x0 + x1) / 2, y0 + (leve + ep) / 2, (zA + (zB0 + zB1) / 2) / 2);
    // Une planche sur six est plus neuve : bois de coupe, plus clair.
    const teinte = r() < 0.17 ? ton(pal.coupe, r(), gain * 0.86) : ton(pal.corps, r(), gain);
    out.quad(c(x0, false, true), c(x1, false, true), c(x1, true, true), c(x0, true, true), teinte, o);
    out.quad(c(x0, false, false), c(x1, false, false), c(x1, true, false), c(x0, true, false), teinte.clone().multiplyScalar(0.62), o);
    // Chant du bord bas : la marche, dans l'ombre.
    out.quad(c(x0, true, false), c(x1, true, false), c(x1, true, true), c(x0, true, true), teinte.clone().multiplyScalar(0.55), o);
    out.quad(c(x0, false, false), c(x1, false, false), c(x1, false, true), c(x0, false, true), teinte.clone().multiplyScalar(0.7), o);
    // Bouts sciés : bois de coupe.
    for (const x of [x0, x1]) out.quad(c(x, false, false), c(x, true, false), c(x, true, true), c(x, false, true), ton(pal.coupe, r(), 0.78 + 0.2 * r()), o);
  };
  for (let k = 0; k < rangs; k++) {
    const zA = -hz + k * pas;
    const zB = k === rangs - 1 ? hz : zA + pas * 1.2;
    const biais = pas * 0.07;
    const zB0 = zB + (r() - 0.5) * biais, zB1 = zB + (r() - 0.5) * biais;
    // Bouts inegaux ; une planche sur cinq est nettement plus longue d'un cote.
    const x0 = -hx - deborde * (r() * 1.25 - 0.25 + (r() < 0.2 ? 0.8 : 0)), x1 = hx + deborde * (r() * 1.25 - 0.25 + (r() < 0.2 ? 0.8 : 0));
    const gain = 0.7 + 0.46 * r();
    if (t[0] > 1.5 && r() < 0.42) {
      // Deux morceaux bout a bout, a peine disjoints.
      const xs = x0 + (x1 - x0) * (0.3 + 0.4 * r());
      planche(x0, xs - 0.008, zA, zB0, (zB0 + zB1) / 2, gain);
      planche(xs + 0.008, x1, zA, (zB0 + zB1) / 2 + (r() - 0.5) * biais, zB1, 0.74 + 0.4 * r());
    } else planche(x0, x1, zA, zB0, zB1, gain);
  }
}

/** Pan de bardeaux irreguliers : rangs decales, largeurs et longueurs inegales, bas de rang dechiquete, un ton par
 *  bardeau. Bas de pente vers +Z. */
function toitBardeaux(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number): void {
  const hx = t[0] / 2, hy = t[1] / 2, hz = t[2] / 2;
  const rangs = Math.min(10, Math.max(2, Math.round(t[2] / 0.3)));
  const pas = t[2] / rangs;
  const large = Math.min(0.36, Math.max(0.16, t[0] / Math.max(2, Math.round(t[0] / 0.27))));
  const yA = -hy + t[1] * 0.3;
  for (let k = 0; k < rangs; k++) {
    const zA = -hz + k * pas;
    // Largeurs inegales, joints decales d'un rang a l'autre.
    const bords = [-hx];
    while (bords[bords.length - 1]! < hx) {
      let suivant = bords[bords.length - 1]! + large * (0.55 + 0.95 * r()) * (bords.length === 1 && k % 2 === 1 ? 0.55 : 1);
      if (hx - suivant < large * 0.4) suivant = hx;
      bords.push(suivant);
    }
    for (let i = 0; i < bords.length - 1; i++) {
      const x0 = bords[i]! + (i === 0 ? -r() * 0.03 : 0.006), x1 = bords[i + 1]! - (i === bords.length - 2 ? -r() * 0.03 : 0.006);
      const longueur = pas * (1.14 + 0.32 * r());
      const limite = hz + pas * (k === rangs - 1 ? 0.16 * r() : 0);
      const zB0 = Math.min(zA + longueur + (r() - 0.5) * pas * 0.12, k === rangs - 1 ? limite : hz), zB1 = Math.min(zA + longueur + (r() - 0.5) * pas * 0.12, k === rangs - 1 ? limite : hz);
      const yB = -hy + t[1] * (0.72 + 0.28 * r());
      const o = V((x0 + x1) / 2, -hy - t[2], zA + pas * 0.5);
      const teinte = ton(pal.corps, r(), 0.72 + 0.44 * r());
      const a = V(x0, yA, zA), b = V(x1, yA, zA), c = V(x1, yB, zB1), d = V(x0, yB, zB0);
      out.quad(a, b, c, d, teinte, o);
      // Chant du bas (la tranche, dans l'ombre) et joues.
      out.quad(d, c, V(x1, -hy, zB1), V(x0, -hy, zB0), ton(pal.coupe, r(), 0.6 + 0.16 * r()), V((x0 + x1) / 2, 0, zA));
      out.tri(a, d, V(x0, -hy, zB0), teinte.clone().multiplyScalar(0.7), V((x0 + x1) / 2, 0, (zA + zB0) / 2));
      out.tri(b, c, V(x1, -hy, zB1), teinte.clone().multiplyScalar(0.7), V((x0 + x1) / 2, 0, (zA + zB1) / 2));
    }
  }
  // Dessous et tranche haute.
  out.quad(V(-hx, -hy, -hz), V(hx, -hy, -hz), V(hx, -hy, hz), V(-hx, -hy, hz), ton(pal.coupe, 0.6, 0.6), V(0, hy, 0));
  out.quad(V(-hx, -hy, -hz), V(hx, -hy, -hz), V(hx, yA, -hz), V(-hx, yA, -hz), ton(pal.coupe, 0.2, 0.8), V(0, 0, 0));
}

/** Faces d'un polyedre a huit coins (ordre de `pierre`) : un eventail par face, une teinte par face. */
function facesDeBloc(out: Facettes, c: readonly THREE.Vector3[], pal: Palette, r: () => number, o: THREE.Vector3, bombe: number): void {
  const faces: [number, number, number, number][] = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];
  for (const [i, k, l, m] of faces) {
    const ring = [c[i]!, c[k]!, c[l]!, c[m]!];
    const centre = ring[0]!.clone().add(ring[1]!).add(ring[2]!).add(ring[3]!).multiplyScalar(0.25);
    const top = centre.clone().add(centre.clone().sub(o).multiplyScalar(bombe * (0.4 + 0.6 * r())));
    const base = ton(pal.corps, r(), 0.84 + 0.26 * r());
    for (let q = 0; q < 4; q++) out.tri(ring[q]!, ring[(q + 1) % 4]!, top, base.clone().multiplyScalar(0.95 + 0.1 * r()), o);
  }
}

/** Pierre de calage : un coin. Assise a plat, dessus en pente, epaisse du cote -X, mince du cote +X. */
function pierreCale(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number): void {
  const h = [t[0] / 2, t[1] / 2, t[2] / 2] as const;
  const mince = 0.2 + 0.16 * r();
  const c: THREE.Vector3[] = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const dessus = sy > 0;
    const y = dessus ? (sx < 0 ? h[1] * (0.86 + 0.14 * r()) : -h[1] + t[1] * mince * (0.8 + 0.4 * r())) : -h[1];
    c.push(V(sx * h[0] * (dessus ? 0.76 + 0.18 * r() : 0.88 + 0.12 * r()), y, sz * h[2] * (dessus ? 0.74 + 0.2 * r() : 0.86 + 0.14 * r())));
  }
  facesDeBloc(out, c, pal, r, V(-h[0] * 0.25, -h[1] * 0.55, 0), 0.07);
}

/** Pierre plate : dalle au contour irregulier (six ou sept cotes), dessus un peu plus etroit que l'assise. */
function pierrePlate(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number): void {
  const hx = t[0] / 2, hy = t[1] / 2, hz = t[2] / 2;
  const N = 6 + Math.floor(r() * 2);
  const a0 = r() * Math.PI * 2;
  const bas: THREE.Vector3[] = [], haut: THREE.Vector3[] = [];
  for (let k = 0; k < N; k++) {
    const a = a0 + ((k + (r() - 0.5) * 0.5) / N) * Math.PI * 2;
    const rayon = 0.8 + 0.2 * r(), retrait = 0.8 + 0.12 * r();
    bas.push(V(Math.cos(a) * hx * rayon, -hy, Math.sin(a) * hz * rayon));
    haut.push(V(Math.cos(a) * hx * rayon * retrait, hy * (0.7 + 0.3 * r()), Math.sin(a) * hz * rayon * retrait));
  }
  const o = V(0, 0, 0);
  const milieu = V((r() - 0.5) * hx * 0.3, hy, (r() - 0.5) * hz * 0.3);
  const dessus = ton(pal.corps, r(), 0.96 + 0.14 * r());
  for (let k = 0; k < N; k++) {
    const n = (k + 1) % N;
    out.quad(bas[k]!, bas[n]!, haut[n]!, haut[k]!, ton(pal.corps, r(), 0.74 + 0.22 * r()), o);
    out.tri(haut[k]!, haut[n]!, milieu, dessus.clone().multiplyScalar(0.94 + 0.12 * r()), o);
    out.tri(bas[k]!, bas[n]!, V(0, -hy, 0), ton(pal.coupe, 0.99, 0.8), o);
  }
}

/** Pierre ronde : grosse pierre arrondie a base plate (ventre large, epaule rentree, sommet decentre). */
function pierreRonde(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number): void {
  const hx = t[0] / 2, hy = t[1] / 2, hz = t[2] / 2;
  const N = 6;
  const a0 = r() * Math.PI * 2;
  const niveaux: [number, number][] = [[-hy, 0.7], [-hy + t[1] * 0.36, 1], [-hy + t[1] * 0.76, 0.66]];
  const anneaux = niveaux.map(([y, k], n) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) {
      const a = a0 + ((i + n * 0.5 + (r() - 0.5) * 0.3) / N) * Math.PI * 2;
      const j = k * (0.88 + 0.16 * r());
      pts.push(V(Math.cos(a) * hx * j, y + (n === 0 ? 0 : (r() - 0.5) * t[1] * 0.08), Math.sin(a) * hz * j));
    }
    return pts;
  });
  const o = V(0, -hy * 0.2, 0);
  const sommet = V((r() - 0.5) * hx * 0.4, hy, (r() - 0.5) * hz * 0.4);
  const teinte = (): THREE.Color => ton(pal.corps, r(), 0.8 + 0.3 * r());
  for (let i = 0; i < N; i++) {
    const n = (i + 1) % N;
    out.tri(anneaux[0]![i]!, anneaux[0]![n]!, V(0, -hy, 0), ton(pal.coupe, 0.99, 0.75), o);
    // Les anneaux sont decales d'un demi-pas : deux triangles par cote, en quinconce.
    out.tri(anneaux[0]![i]!, anneaux[0]![n]!, anneaux[1]![i]!, teinte(), o);
    out.tri(anneaux[0]![n]!, anneaux[1]![n]!, anneaux[1]![i]!, teinte(), o);
    out.tri(anneaux[1]![i]!, anneaux[1]![n]!, anneaux[2]![i]!, teinte(), o);
    out.tri(anneaux[1]![n]!, anneaux[2]![n]!, anneaux[2]![i]!, teinte(), o);
    out.tri(anneaux[2]![i]!, anneaux[2]![n]!, sommet, teinte().multiplyScalar(1.06), o);
  }
}

/** Tonneau debout : huit douves bombees, deux cercles sombres. */
function tonneau(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number): void {
  const N = 8;
  const rx = t[0] / 2, rz = t[2] / 2, hy = t[1] / 2;
  const levels: [number, number][] = [[-hy, 0.84], [-hy * 0.36, 1], [hy * 0.36, 1], [hy, 0.84]];
  const ring = (y: number, k: number, grow = 1): THREE.Vector3[] => {
    const out2: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; out2.push(V(Math.cos(a) * rx * k * grow, y, Math.sin(a) * rz * k * grow)); }
    return out2;
  };
  const rings = levels.map(([y, k]) => ring(y, k));
  const o = V(0, 0, 0);
  const tons = Array.from({ length: N }, () => ton(pal.corps, r(), 0.82 + 0.3 * r()));
  for (let s = 0; s < 3; s++) for (let i = 0; i < N; i++) out.quad(rings[s]![i]!, rings[s]![(i + 1) % N]!, rings[s + 1]![(i + 1) % N]!, rings[s + 1]![i]!, tons[i]!, o);
  for (const [y, sign] of [[-hy, -1], [hy, 1]] as const) {
    const cap = V(0, y - sign * hy * 0.06, 0);
    const rim = sign > 0 ? rings[3]! : rings[0]!;
    for (let i = 0; i < N; i++) out.tri(rim[i]!, rim[(i + 1) % N]!, cap, ton(pal.coupe, 0.5, 0.7 + 0.1 * r()), V(0, y - sign * hy, 0));
  }
  const fer = PALETTES.fer;
  for (const y of [-hy * 0.5, hy * 0.5]) {
    const lo = ring(y - hy * 0.07, 0.975, 1.04), hi = ring(y + hy * 0.07, 0.975, 1.04);
    for (let i = 0; i < N; i++) out.quad(lo[i]!, lo[(i + 1) % N]!, hi[(i + 1) % N]!, hi[i]!, ton(fer.corps, 0.3, 0.9 + 0.2 * r()), o);
  }
}

/** Toile qui pend du bord haut : plis doux, bas dechire ; les deux faces sont dessinees. */
function toile(out: Facettes, t: readonly [number, number, number], pal: Palette, r: () => number): void {
  const hx = t[0] / 2, hy = t[1] / 2;
  const cols = Math.min(8, Math.max(3, Math.round(t[0] / 0.16)));
  const rows = 3;
  const phase = r() * 6.28;
  const depth = Math.max(t[2], 0.02) * 1.6;
  const bas: number[] = [];
  for (let i = 0; i <= cols; i++) bas.push(-hy + r() * t[1] * 0.16 + (i % 2 === 0 ? 0 : t[1] * 0.07));
  const at = (i: number, j: number): THREE.Vector3 => {
    const x = -hx + (i / cols) * t[0];
    const top = hy;
    const y = top + (bas[i]! - top) * (j / rows);
    return V(x, y, Math.sin(i * 1.7 + phase) * depth * (j / rows));
  };
  const front = V(0, 0, 10), back = V(0, 0, -10);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      const color = ton(pal.corps, r(), 0.82 + 0.3 * r());
      out.quad(a, b, c, d, color, back);
      out.quad(a, b, c, d, color.clone().multiplyScalar(0.8), front);
    }
  }
}

/** Palettes des toiles de faction deja calculees. */
const factionPalettes = new Map<FactionColor, Palette>();

/** Palette d'une piece : sa matiere ; une toile de faction prend celle de la faction `faction`. */
function paletteOf(piece: BuildingPiece, faction: FactionColor): Palette {
  if (piece.matiere !== 'toile-faction') return PALETTES[piece.matiere] ?? PALETTES.bois;
  let pal = factionPalettes.get(faction);
  if (!pal) factionPalettes.set(faction, (pal = factionClothPalette(faction)));
  return pal;
}

/** Triangles d'une piece dans SON repere (centre a l'origine, sans position ni rotation). `faction` : couleur des
 *  toiles de faction. */
function pieceFacettes(piece: BuildingPiece, faction: FactionColor = DEFAULT_BUILDING_FACTION): Facettes {
  const out = new Facettes();
  const pal = paletteOf(piece, faction);
  const r = tirages((piece.graine ?? 0) * 7919 + hashText(piece.id));
  const t = piece.taille;
  switch (piece.type) {
    case 'rondin': rondin(out, t, pal, r, false); break;
    case 'pieu': rondin(out, t, pal, r, true); break;
    case 'poutre': poutre(out, t, pal, r, 0); break;
    case 'planche': poutre(out, t, pal, r, Math.min(t[1] * 0.5, 0.02)); break;
    case 'demi-rondin': demiRondin(out, t, pal, r); break;
    case 'contrefiche': contrefiche(out, t, pal, r); break;
    case 'toit': toit(out, t, pal, r); break;
    case 'toit-planches': toitPlanches(out, t, pal, r); break;
    case 'toit-bardeaux': toitBardeaux(out, t, pal, r); break;
    case 'pierre': pierre(out, t, pal, r); break;
    case 'pierre-cale': pierreCale(out, t, pal, r); break;
    case 'pierre-plate': pierrePlate(out, t, pal, r); break;
    case 'pierre-ronde': pierreRonde(out, t, pal, r); break;
    case 'tonneau': tonneau(out, t, pal, r); break;
    case 'toile': toile(out, t, pal, r); break;
    // Torche a vrai feu (2026-12-01) : aucune geometrie fusionnee, la torche du jeu est posee a sa place (torchOf).
    case 'torche': break;
  }
  return out;
}

/** Taille de depart d'une torche (data/buildingModels.ts PIECE_KINDS.torche) : celle de la torche des portes. */
const TORCH_SIZE: readonly [number, number, number] = [0.14, 1.05, 0.14];

/** Torche a vrai feu d'une piece `torche` (2026-12-01) : la torche des portes de palissade (render/fireProps.ts,
 *  flammes animees dans le shader), a l'echelle de la piece, centree sur l'origine de la piece (le manche descend
 *  d'une demi-hauteur). Chaque maillage porte `pieceId` (selection dans l'atelier). A poser dans le repere de la piece. */
function torchOf(piece: BuildingPiece): THREE.Group {
  const holder = new THREE.Group();
  holder.name = 'atelier_torche';
  const torch = buildTorch().group;
  torch.scale.set(piece.taille[0] / TORCH_SIZE[0], piece.taille[1] / TORCH_SIZE[1], piece.taille[2] / TORCH_SIZE[2]);
  torch.position.y = -piece.taille[1] / 2;
  holder.add(torch);
  holder.traverse((o) => { o.userData['pieceId'] = piece.id; });
  return holder;
}

/** Torches a vrai feu du modele au niveau `level`, chacune a la position et a la rotation de sa piece, rangees sous
 *  `torches` (vide d'abord). */
function placeTorches(torches: THREE.Group, tourelle: THREE.Group | null, model: BuildingModel, level: number): void {
  for (const child of [...torches.children]) { torches.remove(child); disposeFireProp(child); }
  if (tourelle) for (const child of [...tourelle.children]) if (child.name === 'atelier_torche') { tourelle.remove(child); disposeFireProp(child); }
  for (const piece of piecesAtLevel(model, level)) {
    if (piece.type !== 'torche') continue;
    const t = torchOf(piece);
    t.position.set(piece.position[0], piece.position[1], piece.position[2]);
    t.rotation.set(piece.rotation[0] * DEG, piece.rotation[1] * DEG, piece.rotation[2] * DEG, 'XYZ');
    (piece.partie === 'tourelle' && tourelle ? tourelle : torches).add(t);
  }
}

/** Geometrie d'une piece dans son repere (atelier : un maillage par piece). */
export function pieceGeometry(piece: BuildingPiece, faction: FactionColor = DEFAULT_BUILDING_FACTION): THREE.BufferGeometry {
  return pieceFacettes(piece, faction).geometry();
}

const DEG = Math.PI / 180;
const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
const UN = new THREE.Vector3(1, 1, 1);

/** Matrice (position, rotation) d'une piece dans le repere de son modele ou de sa tourelle. */
export function pieceMatrix(piece: BuildingPiece, target = new THREE.Matrix4()): THREE.Matrix4 {
  euler.set(piece.rotation[0] * DEG, piece.rotation[1] * DEG, piece.rotation[2] * DEG, 'XYZ');
  return target.compose(new THREE.Vector3(piece.position[0], piece.position[1], piece.position[2]), quat.setFromEuler(euler), UN);
}

/** Materiau commun des pieces : couleurs par sommet, facettes a plat (comme la palissade). Le jeu y ajoute l'ombre
 *  de contact et la brume par BuildingView (render/buildingView.ts), comme pour tout batiment. */
export function buildingMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true });
}

export interface BuiltBuilding {
  /** Racine, dans le repere du modele (origine au centre de l'emprise, entree vers +Z). */
  group: THREE.Group;
  /** Jeu : pieces fixes fusionnees. Atelier : null. */
  corps: THREE.Mesh | null;
  /** Partie mobile (Baliste), posee sur l'ancre `visee` ; null si le modele n'en a pas. Avant de la tourelle : -Z. */
  tourelle: THREE.Group | null;
  /** Jeu : maillage fusionne de la tourelle. */
  tourelleMesh: THREE.Mesh | null;
  /** Atelier : un maillage par piece presente (userData.pieceId). */
  pieces: Map<string, THREE.Mesh>;
  /** Jeu : torches a vrai feu des pieces `torche` (2026-12-01), refaites a chaque niveau ; null dans l'atelier. */
  torches: THREE.Group | null;
  /** Couleur des toiles de faction de cette construction (gardee pour les reconstructions). */
  faction: FactionColor;
}

function mergedGeometries(model: BuildingModel, level: number, faction: FactionColor): { corps: THREE.BufferGeometry; tourelle: THREE.BufferGeometry } {
  const corps = new Facettes(), tourelle = new Facettes();
  const m = new THREE.Matrix4();
  for (const piece of piecesAtLevel(model, level)) (piece.partie === 'tourelle' ? tourelle : corps).append(pieceFacettes(piece, faction), pieceMatrix(piece, m));
  return { corps: corps.geometry(), tourelle: tourelle.geometry() };
}

/** Pieces `pieces` fusionnees en une geometrie, dans le repere du modele : morceaux d'une piece de mur (cadre fixe et
 *  battants d'une porte, render/wallModels.ts), que le jeu adapte ensuite a chaque segment. */
export function mergedPiecesGeometry(pieces: readonly BuildingPiece[], faction: FactionColor = DEFAULT_BUILDING_FACTION): THREE.BufferGeometry {
  const out = new Facettes();
  const m = new THREE.Matrix4();
  for (const piece of pieces) out.append(pieceFacettes(piece, faction), pieceMatrix(piece, m));
  return out.geometry();
}

/** Empreinte (FNV-1a, huit chiffres hexadecimaux) des positions et des couleurs de geometries : deux constructions
 *  identiques ont la meme. Controle seulement (atelier et apercu du camp montrent-ils bien le meme modele ?). */
export function geometryFingerprint(geometries: readonly (THREE.BufferGeometry | null | undefined)[]): string {
  let h = 0x811c9dc5;
  for (const g of geometries) {
    if (!g) continue;
    for (const name of ['position', 'color'] as const) {
      const a = g.getAttribute(name) as THREE.BufferAttribute | undefined;
      if (!a) continue;
      const data = a.array as Float32Array;
      const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i]!, 16777619);
    }
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Empreinte de la construction du jeu (pieces fusionnees) d'un modele a un niveau, toiles de faction de la couleur
 *  `faction`. */
export function buildingFingerprint(model: BuildingModel, level: number, faction: FactionColor = DEFAULT_BUILDING_FACTION): string {
  const g = mergedGeometries(model, level, faction);
  const out = geometryFingerprint([g.corps, g.tourelle]);
  g.corps.dispose();
  g.tourelle.dispose();
  return out;
}

/** Construit le modele au niveau donne. `separe` : un maillage par piece (atelier), sinon pieces fusionnees (jeu).
 *  `faction` : couleur des toiles de faction (jeu : faction du proprietaire ; atelier : couleur d'apercu), Bleu par
 *  defaut. */
export function buildBuildingModel(model: BuildingModel, level: number, options: { separe?: boolean; faction?: FactionColor } = {}): BuiltBuilding {
  const faction = options.faction ?? DEFAULT_BUILDING_FACTION;
  const group = new THREE.Group();
  group.name = `atelier_${model.id}`;
  const material = buildingMaterial();
  const hasTurret = !!model.ancres.visee || model.pieces.some((p) => p.partie === 'tourelle');
  let tourelle: THREE.Group | null = null;
  if (hasTurret) {
    tourelle = new THREE.Group();
    tourelle.name = 'atelier_tourelle';
    const v = viseeAtLevel(model, level) ?? { x: 0, y: 0, z: 0 };
    tourelle.position.set(v.x, v.y, v.z);
    group.add(tourelle);
  }
  const shadow = (mesh: THREE.Mesh): THREE.Mesh => { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; };
  const built: BuiltBuilding = { group, corps: null, tourelle, tourelleMesh: null, pieces: new Map(), torches: null, faction };
  if (options.separe) {
    for (const piece of piecesAtLevel(model, level)) {
      const mesh = shadow(new THREE.Mesh(pieceGeometry(piece, faction), material));
      mesh.userData['pieceId'] = piece.id;
      // Torche a vrai feu (2026-12-01) : maillage vide, la torche du jeu en enfant (selectionnable).
      if (piece.type === 'torche') mesh.add(torchOf(piece));
      mesh.position.set(piece.position[0], piece.position[1], piece.position[2]);
      mesh.rotation.set(piece.rotation[0] * DEG, piece.rotation[1] * DEG, piece.rotation[2] * DEG, 'XYZ');
      (piece.partie === 'tourelle' && tourelle ? tourelle : group).add(mesh);
      built.pieces.set(piece.id, mesh);
    }
    return built;
  }
  const g = mergedGeometries(model, level, faction);
  built.corps = shadow(new THREE.Mesh(g.corps, material));
  built.corps.name = 'atelier_corps';
  group.add(built.corps);
  if (tourelle) {
    built.tourelleMesh = shadow(new THREE.Mesh(g.tourelle, material));
    built.tourelleMesh.name = 'atelier_tourelle_corps';
    tourelle.add(built.tourelleMesh);
  } else g.tourelle.dispose();
  // Torches a vrai feu (2026-12-01) : posees a la place de leurs pieces.
  built.torches = new THREE.Group();
  built.torches.name = 'atelier_torches';
  group.add(built.torches);
  placeTorches(built.torches, tourelle, model, level);
  return built;
}

/** Jeu : reconstruit les geometries d'un batiment deja pose (autre niveau, modele modifie) sans toucher a ses
 *  maillages ni a leurs materiaux (clones par BuildingView). Toiles de faction : la couleur de sa construction. */
export function rebuildBuildingModel(built: BuiltBuilding, model: BuildingModel, level: number): void {
  if (!built.corps) return;
  const g = mergedGeometries(model, level, built.faction);
  built.corps.geometry.dispose();
  built.corps.geometry = g.corps;
  if (built.tourelleMesh) {
    built.tourelleMesh.geometry.dispose();
    built.tourelleMesh.geometry = g.tourelle;
  } else g.tourelle.dispose();
  const v = viseeAtLevel(model, level);
  if (built.tourelle && v) built.tourelle.position.set(v.x, v.y, v.z);
  // Torches a vrai feu du nouveau niveau (2026-12-01).
  if (built.torches) placeTorches(built.torches, built.tourelle, model, level);
}
