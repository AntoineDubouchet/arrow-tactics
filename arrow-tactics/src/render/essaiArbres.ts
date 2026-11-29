import * as THREE from 'three';
import { ESSAI_ETAT, ESSAI_G84, surEssai } from './essaiG84';

/**
 * ESSAI (recherche, passe « herbe et arbres » du 2026-11-26, demande d'Antoine) : DEUX PROPOSITIONS pour enrichir les
 * arbres A PARTIR DES MODELES ACTUELS (aucun modele remplace). Rendu seulement : emprise, collision, coupe et
 * ressources ne changent pas. Etat `arbres` : 0 les modeles du jeu ; 1 « etages » ; 2 « details ». A chaud.
 *
 *  1. ETAGES (silhouette). Feuillu : trois ou quatre couronnes basses, larges et aplaties, qui DEBORDENT de la cime
 *     (plus sombres : la ramure se lit sur plusieurs niveaux), une couronne haute plus claire qui depasse le sommet,
 *     deux branches visibles. Sapin : une jupe de branches sombre ENTRE deux etages du modele (deux fois plus
 *     d'etages, tons alternes) et quelques rameaux qui depassent du cone (contour moins regulier).
 *  2. DETAILS (localises). Feuillu : grappes de feuilles claires posees sur la cime du cote du soleil, fines lianes
 *     qui pendent du bord de la cime, lierre qui monte le long du tronc. Sapin : pousses claires au bout des branches
 *     de chaque etage, lierre au pied.
 *
 * Les ajouts SUIVENT LA FORME du modele : son PROFIL (rayon du feuillage par angle et par hauteur, bas du feuillage,
 * bords d'etage, axe du tronc) est mesure une fois par modele, par lancer de rayons sur le premier clone. Aucun volume
 * de feuillage ne descend plus bas que le feuillage du modele : seuls le lierre (colle au tronc) et de fines lianes
 * (un dixieme de case de large) pendent dessous. Ce qu'on voit sous la cime ne change donc presque pas.
 *
 * Cout : UN maillage par arbre et par proposition (geometrie fusionnee par modele : 2 variantes d'etages, 4 de details,
 * une par quart de tour du cote du soleil), enfant du clone : le decor instancie (render/decorInstancing.ts) le range
 * avec l'arbre (brouillard de guerre, coupe, morceaux, frustum culling). Teintes par couleur de sommet (facteur de la
 * couleur du feuillage ; les branches portent le rapport bois / feuillage) sur une copie du materiau du feuillage par
 * proposition : la bascule ne fait que montrer ou cacher ces deux materiaux.
 * Deterministe : tirages derives du nom du modele et de la position de l'arbre (la suite d'aspect du plateau n'est
 * jamais lue).
 */
type Tone = readonly [number, number, number];
const sansIndex = (g: THREE.BufferGeometry): THREE.BufferGeometry => (g.index ? g.toNonIndexed() : g);
const blob = sansIndex(new THREE.IcosahedronGeometry(1, 0));
const tier = sansIndex(new THREE.ConeGeometry(1, 1, 7, 1, true));
const cluster = sansIndex(new THREE.OctahedronGeometry(1, 0));
const branch = sansIndex(new THREE.CylinderGeometry(0.6, 1, 1, 5, 1, true));
const gris = (t: number): Tone => [t, t, t];

/** Volumes fusionnes en une geometrie a facettes (positions, couleurs ; normales calculees a la fin). */
class Volumes {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly t = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  add(geometry: THREE.BufferGeometry, tone: Tone, px: number, py: number, pz: number, sx: number, sy: number, sz: number, ry = 0, rz = 0): void {
    this.m.compose(this.t.set(px, py, pz), this.q.setFromEuler(this.e.set(0, ry, rz)), this.s.set(sx, sy, sz));
    const p = geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      this.v.fromBufferAttribute(p, i).applyMatrix4(this.m);
      this.pos.push(this.v.x, this.v.y, this.v.z);
      this.col.push(tone[0], tone[1], tone[2]);
    }
  }
  build(): THREE.BufferGeometry | null {
    if (this.pos.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

function hash(x: number, z: number, k: number): number {
  let h = Math.imul(Math.round(x * 131) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.round(z * 113) + k * 7919, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x27d4eb2f);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Materiau du feuillage (le plus vert) et du tronc (le plus brun) du clone. */
function materiaux(tree: THREE.Object3D): { leaf: THREE.Material | null; wood: THREE.Material | null } {
  let leaf: THREE.Material | null = null, wood: THREE.Material | null = null;
  let bestLeaf = -Infinity, bestWood = -Infinity;
  tree.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const c = (m as THREE.MeshStandardMaterial).color;
      if (!c) continue;
      const green = c.g - Math.max(c.r, c.b * 0.9), brown = c.r - c.g;
      if (green > bestLeaf) { bestLeaf = green; leaf = m; }
      if (brown > bestWood) { bestWood = brown; wood = m; }
    }
  });
  return { leaf, wood };
}

/** PROFIL d'un modele, en parts de R (demi-largeur du clone) et de H (sa hauteur). */
const PA = 12, PT = 30;
interface Profil {
  /** Rayon du modele autour de l'axe du tronc, par tranche de hauteur (PT) puis par angle (PA) ; 0 : rien. */
  rad: Float32Array;
  /** Rayon moyen par tranche. */
  mean: Float32Array;
  /** Plus grand rayon moyen (le feuillage). */
  rmax: number;
  /** Part de la hauteur ou commence le feuillage. */
  base: number;
  /** Bords d'etage (maxima locaux du rayon moyen : le bas de chaque etage d'un sapin), tranches de bas en haut. */
  rims: number[];
  /** Cime PLEINE : a sa tranche la plus large, le feuillage fait le tour du tronc (faux : blocs separes). */
  plein: boolean;
  /** Axe et rayon du tronc. */
  tx: number;
  tz: number;
  trunk: number;
}
const caster = new THREE.Raycaster();
function profil(tree: THREE.Object3D, box: THREE.Box3, H: number, R: number): Profil {
  tree.updateMatrixWorld(true);
  // Axe du tronc : sommets du pied (moins de 12 % de la hauteur).
  const low = new THREE.Box3();
  const v = new THREE.Vector3();
  tree.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (v.y < box.min.y + H * 0.12) low.expandByPoint(v);
    }
  });
  const none = low.isEmpty();
  const tx = none ? 0 : (low.min.x + low.max.x) / 2, tz = none ? 0 : (low.min.z + low.max.z) / 2;
  const trunk = none ? 0.1 * R : Math.max(low.max.x - low.min.x, low.max.z - low.min.z) * 0.4;
  const rad = new Float32Array(PA * PT), mean = new Float32Array(PT);
  const origin = new THREE.Vector3(), dir = new THREE.Vector3();
  caster.far = R * 3;
  for (let ti = 0; ti < PT; ti++) {
    const y = box.min.y + ((ti + 0.5) / PT) * H;
    for (let ai = 0; ai < PA; ai++) {
      const a = (ai / PA) * Math.PI * 2;
      origin.set(tx + Math.cos(a) * R * 3, y, tz + Math.sin(a) * R * 3);
      dir.set(-Math.cos(a), 0, -Math.sin(a));
      caster.set(origin, dir);
      const hit = caster.intersectObject(tree, true)[0];
      const r = hit ? Math.max(0, 3 - hit.distance / R) : 0;
      rad[ti * PA + ai] = r;
      mean[ti] = mean[ti]! + r / PA;
    }
  }
  let rmax = 0;
  for (let ti = 0; ti < PT; ti++) rmax = Math.max(rmax, mean[ti]!);
  let base = 0;
  while (base < PT - 1 && mean[base]! < rmax * 0.45) base++;
  let wide = 0;
  for (let ti = 0; ti < PT; ti++) if (mean[ti]! > mean[wide]!) wide = ti;
  let least = Infinity;
  for (let ai = 0; ai < PA; ai++) least = Math.min(least, rad[wide * PA + ai]!);
  const plein = least > rmax * 0.6;
  const rims: number[] = [];
  for (let ti = Math.max(1, base); ti < PT - 1; ti++) if (mean[ti]! > mean[ti - 1]! + 0.05 && mean[ti]! >= mean[ti + 1]! && mean[ti]! > rmax * 0.25) rims.push(ti);
  // Tronc : rayon moyen le plus fin entre 30 % et 80 % de la hauteur sous le feuillage (pas l'empattement du pied).
  let fin = Infinity;
  for (let ti = Math.floor(base * 0.3); ti <= Math.floor(base * 0.8); ti++) if (mean[ti]! > 0.01) fin = Math.min(fin, mean[ti]!);
  return { rad, mean, rmax, base: base / PT, rims, tx: tx / R, tz: tz / R, trunk: Number.isFinite(fin) ? fin : trunk / R, plein };
}
const tranche = (t: number): number => Math.min(PT - 1, Math.max(0, Math.floor(t * PT)));
const rayonDe = (p: Profil, a: number, t: number): number => p.rad[tranche(t) * PA + (((Math.round((a / (Math.PI * 2)) * PA) % PA) + PA) % PA)]!;

/** 1. ETAGES : la geometrie des volumes d'un modele (unites du premier clone : cases). */
function etages(p: Profil, conifer: boolean, H: number, R: number, bois: Tone, rnd: (k: number) => number): THREE.BufferGeometry | null {
  const v = new Volumes();
  const Rc = p.rmax * R, ox = p.tx * R, oz = p.tz * R;
  const rayon = (a: number, t: number): number => rayonDe(p, a, t) * R;
  const a0 = rnd(1) * Math.PI * 2;
  if (conifer) {
    const rims = p.rims;
    if (rims.length >= 2) {
      // Une jupe sombre ENTRE deux etages du modele, presque aussi large que celui du dessous : deux fois plus d'etages.
      for (let k = 0; k + 1 < rims.length; k++) {
        const t0 = (rims[k]! + 0.5) / PT, t1 = (rims[k + 1]! + 0.5) / PT;
        const r = p.mean[rims[k]!]! * R * (0.88 + 0.1 * rnd(3 + k));
        v.add(tier, gris(0.78), ox, ((t0 + t1) / 2) * H, oz, r, (t1 - t0) * H * 0.7, r, a0 + k * 0.9, (rnd(6 + k) - 0.5) * 0.1);
      }
    } else {
      // Cone lisse (aucun etage dans le modele) : trois jupes qui debordent, tons alternes.
      for (let k = 0; k < 3; k++) {
        const t = p.base + (1 - p.base) * (0.18 + 0.26 * k);
        const r = Math.max(Rc * 0.3, p.mean[tranche(t)]! * R * 1.3 + Rc * 0.06);
        v.add(tier, gris(k % 2 === 0 ? 0.8 : 1.08), ox, t * H + H * 0.075, oz, r, H * 0.15, r, a0 + k * 0.9, (rnd(6 + k) - 0.5) * 0.1);
      }
    }
    // Rameaux qui depassent du cone, pointe vers l'exterieur et un peu vers le bas : contour moins regulier.
    const boughs = 4 + Math.floor(rnd(9) * 3);
    for (let k = 0; k < boughs; k++) {
      const a = a0 + (k / boughs) * Math.PI * 2 + (rnd(12 + k) - 0.5) * 0.8;
      const t = rims.length > 0 ? (rims[Math.floor(rnd(40 + k) * rims.length)]! + 0.5) / PT : p.base + (1 - p.base) * 0.55 * rnd(40 + k);
      const d = rayon(a, t);
      if (d < Rc * 0.2) continue;
      const len = Rc * (0.36 + 0.2 * rnd(50 + k));
      const c = d * 0.8 + len * 0.3;
      v.add(tier, gris(0.92), ox + Math.cos(a) * c, t * H + len * 0.24, oz + Math.sin(a) * c, len * 0.36, len, len * 0.36, -a, -(Math.PI / 2 + 0.25));
    }
  } else {
    // TROIS ETAGES, lus a la silhouette (une marche a chaque etage) et a la valeur (sombre en bas, clair en haut).
    const span = 1 - p.base;
    // Etage BAS : quatre ou cinq couronnes sombres et aplaties qui sortent de SOUS la cime (elles depassent son plus
    // grand rayon), dans son ombre ; jamais plus bas que le feuillage du modele ; rien du cote ou la cime manque.
    const n = 4 + (rnd(2) < 0.5 ? 0 : 1);
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * Math.PI * 2 + (rnd(3 + k) - 0.5) * 0.6;
      if (rayon(a, p.base + span * 0.3) < Rc * 0.4) continue;
      const r = Rc * (0.4 + 0.12 * rnd(30 + k));
      const half = r * 0.55;
      const d = Rc * (0.72 + 0.1 * rnd(40 + k));
      v.add(blob, gris(0.74), ox + Math.cos(a) * d, p.base * H + half + span * H * 0.06 * rnd(20 + k), oz + Math.sin(a) * d, r, half, r, a);
    }
    // Etage HAUT : un dome un peu plus clair, plus etroit que la cime, qui arrondit et depasse son sommet (une marche
    // dans la silhouette, pas une boule posee dessus). Absent des modeles a blocs separes, qui ont deja leurs etages,
    // et des sommets PLATS (cime en cube : un dome y lirait comme un couvercle).
    if (p.plein && p.mean[PT - 2]! < p.rmax * 0.55) {
      const rt = Rc * (0.62 + 0.08 * rnd(8));
      v.add(blob, gris(1.07), ox + Math.cos(a0) * Rc * 0.12, H - rt * 0.34, oz + Math.sin(a0) * Rc * 0.12, rt, rt * 0.78, rt, a0);
    }
    // Trois branches visibles SOUS la cime, du tronc vers le dessous du feuillage.
    for (let k = 0; k < 3; k++) {
      const a = a0 + 0.6 + k * 2.1 + (rnd(60 + k) - 0.5) * 0.5;
      const y0 = p.base * H * (0.52 + 0.14 * rnd(64 + k)), y1 = (p.base + span * 0.1) * H;
      const d = Math.min(Rc * 0.62, Math.max(Rc * 0.3, rayon(a, p.base + span * 0.12) * 0.7));
      const len = Math.hypot(d, y1 - y0), w = Math.max(0.035, p.trunk * R * 0.45);
      v.add(branch, bois, ox + Math.cos(a) * d * 0.5, (y0 + y1) / 2, oz + Math.sin(a) * d * 0.5, w, len, w, -a, -Math.atan2(d, y1 - y0));
    }
  }
  return v.build();
}

/** 2. DETAILS : la geometrie d'un modele pour un cote du soleil donne (`sun`, angle dans le repere du modele). */
function details(p: Profil, conifer: boolean, H: number, R: number, sun: number, rnd: (k: number) => number): THREE.BufferGeometry | null {
  const v = new Volumes();
  const Rc = p.rmax * R, ox = p.tx * R, oz = p.tz * R;
  const rayon = (a: number, t: number): number => rayonDe(p, a, t) * R;
  const a0 = rnd(1) * Math.PI * 2;
  if (conifer) {
    // Pousses claires au bout des branches : autour du bord de chaque etage.
    const levels = p.rims.length > 0 ? p.rims.map((ti) => (ti + 0.5) / PT) : [0.2, 0.45, 0.7].map((f) => p.base + (1 - p.base) * f);
    levels.forEach((t, li) => {
      const tips = 3 + (rnd(20 + li) < 0.5 ? 1 : 0);
      for (let k = 0; k < tips; k++) {
        const a = a0 + li * 1.7 + (k / tips) * Math.PI * 2 + (rnd(30 + li * 5 + k) - 0.5) * 0.7;
        const d = rayon(a, t);
        if (d < Rc * 0.15) continue;
        v.add(cluster, gris(1.32), ox + Math.cos(a) * d, t * H + Rc * 0.1, oz + Math.sin(a) * d, Rc * 0.2, Rc * 0.1, Rc * 0.2, a);
      }
    });
  } else {
    // Deux grappes de trois feuilles claires posees SUR la cime, du cote du soleil.
    for (let g = 0; g < 2; g++) {
      const ga = sun + (rnd(40 + g) - 0.5) * 2.0;
      const gt = p.base + (1 - p.base) * (0.5 + 0.38 * rnd(50 + g));
      for (let k = 0; k < 3; k++) {
        const a = ga + (k - 1) * 0.42 + (rnd(100 + g * 3 + k) - 0.5) * 0.2;
        const t = Math.min(0.97, gt + (rnd(110 + g * 3 + k) - 0.5) * 0.1 * (1 - p.base));
        const d = rayon(a, t);
        if (d < Rc * 0.2) continue;
        v.add(cluster, gris(1.3), ox + Math.cos(a) * d, t * H, oz + Math.sin(a) * d, Rc * 0.22, Rc * 0.11, Rc * 0.22, a);
      }
    }
    // Fines lianes qui pendent du bord de la cime : quatre petites feuilles claires en chapelet (lisibles sur le
    // dessous sombre de la cime), un vingtieme du rayon de la cime de large.
    const lianes = 3 + (rnd(70) < 0.5 ? 0 : 1);
    for (let k = 0; k < lianes; k++) {
      const a = a0 + (k / lianes) * Math.PI * 2 + (rnd(72 + k) - 0.5) * 0.9;
      const d = rayon(a, p.base + 0.06) * 0.92;
      if (d < Rc * 0.25) continue;
      const n = 3 + (rnd(76 + k) < 0.5 ? 0 : 1);
      for (let j = 0; j < n; j++) {
        const w = Rc * (0.055 - 0.006 * j);
        v.add(cluster, gris(j % 2 === 0 ? 1.18 : 0.96), ox + Math.cos(a) * d, p.base * H + Rc * (0.04 - 0.13 * j), oz + Math.sin(a) * d, w, Rc * 0.06, w, a + j * 1.3);
      }
    }
  }
  // Lierre qui monte en spirale le long du tronc, du pied jusque sous le feuillage (deux tons) : chaque feuille est
  // posee SUR le tronc (rayon mesure a sa hauteur et a son angle : tronc penche ou evase compris).
  const trunk = Math.max(0.05, p.trunk * R);
  const top = Math.min(p.base * H * 0.94, 2.2);
  if (top > 0.75) {
    const ivy = 7 + Math.floor(rnd(80) * 4);
    for (let k = 0; k < ivy; k++) {
      const a = a0 + k * 1.25;
      const y = 0.3 + (k / (ivy - 1)) * (top - 0.3);
      const d = rayon(a, y / H);
      if (d <= 0 || d > trunk * 3) continue;
      const w = Math.min(0.2, trunk * (1.5 + 0.6 * rnd(90 + k)));
      v.add(cluster, gris(k % 2 === 0 ? 0.74 : 1.02), ox + Math.cos(a) * (d + w * 0.25), y, oz + Math.sin(a) * (d + w * 0.25), w, w * 0.85, w, a);
    }
  }
  return v.build();
}

/** GABARIT d'un modele : hauteur du premier clone (unite des geometries), geometries et materiaux des deux propositions. */
interface Gabarit {
  H: number;
  /** Demi-largeur du premier clone et profil mesure (sondes). */
  R: number;
  profil: Profil;
  etages: (THREE.BufferGeometry | null)[];
  details: (THREE.BufferGeometry | null)[];
  materials: [THREE.Material, THREE.Material];
}
const gabarits = new Map<string, Gabarit | null>();
const copies: THREE.Material[][] = [[], []];
function copie(source: THREE.Material, proposition: 1 | 2): THREE.Material {
  const m = source.clone();
  m.vertexColors = true;
  m.visible = ESSAI_ETAT.arbres === proposition;
  copies[proposition - 1]!.push(m);
  return m;
}
if (ESSAI_G84) surEssai(() => { copies.forEach((list, i) => { for (const m of list) m.visible = ESSAI_ETAT.arbres === i + 1; }); });

function construire(model: string, tree: THREE.Object3D, box: THREE.Box3, H: number): Gabarit | null {
  const R = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
  if (!(R > 0.1)) return null;
  const { leaf, wood } = materiaux(tree);
  // Feuillage peint par une texture (atlas) : sa couleur ne se lit pas dans le materiau, aucun ajout.
  if (!leaf || (leaf as THREE.MeshStandardMaterial).map) return null;
  const p = profil(tree, box, H, R);
  const conifer = /pine|cone/.test(model);
  const lc = (leaf as THREE.MeshStandardMaterial).color, wc = wood ? (wood as THREE.MeshStandardMaterial).color : null;
  const ratio = (w: number, l: number): number => Math.min(20, w / Math.max(1e-3, l));
  const bois: Tone = wc ? [ratio(wc.r, lc.r), ratio(wc.g, lc.g), ratio(wc.b, lc.b)] : [0.6, 0.45, 0.35];
  let seed = 7;
  for (const c of model) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) | 0;
  const rnd = (variante: number) => (k: number): number => hash(seed % 9973, variante * 101 + 17, k);
  return {
    H,
    R,
    profil: p,
    etages: [0, 1].map((n) => etages(p, conifer, H, R, bois, rnd(n))),
    details: [0, 1, 2, 3].map((n) => details(p, conifer, H, R, (n * Math.PI) / 2, rnd(10 + n))),
    materials: [copie(leaf, 1), copie(leaf, 2)],
  };
}

/** Profil mesure d'un modele deja rencontre (sondes et mesures). */
export const essaiArbresGabarits = gabarits;

/** Ajoute au clone `tree` (deja mis a l'echelle, centre sur l'origine, PAS encore tourne ; `rotationY` : la rotation
 *  qu'il va recevoir) un maillage par proposition. */
export function essaiArbre(tree: THREE.Group, model: string, x: number, z: number, rotationY: number): void {
  if (!ESSAI_G84 || !model || /palm|cut|stump/.test(model)) return;
  const box = new THREE.Box3().setFromObject(tree);
  const H = box.max.y - box.min.y;
  if (!(H > 0.5)) return;
  let g = gabarits.get(model);
  if (g === undefined) {
    g = construire(model, tree, box, H);
    gabarits.set(model, g);
  }
  if (!g) return;
  const s = tree.scale.x || 1;
  const pose = (geometry: THREE.BufferGeometry | null | undefined, material: THREE.Material, shadow: boolean): void => {
    if (!geometry) return;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'essai-arbre';
    mesh.scale.setScalar(H / g!.H / s);
    mesh.position.set(-tree.position.x / s, (box.min.y - tree.position.y) / s, -tree.position.z / s);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    tree.add(mesh);
  };
  pose(g.etages[Math.floor(hash(x, z, 5) * g.etages.length)], g.materials[0], true);
  // Cote du soleil (nord-ouest : -x, +z) dans le repere du modele, au quart de tour pres.
  const sun = Math.atan2(0.64, -0.77) + rotationY;
  pose(g.details[((Math.round(sun / (Math.PI / 2)) % 4) + 4) % 4], g.materials[1], false);
}
