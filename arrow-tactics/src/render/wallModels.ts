import * as THREE from 'three';
import { wallLength, type WallSegment } from '../core/wallLine';
import { piecesAtLevel, type BuildingModel, type BuildingPiece, type RampartHinge } from '../data/buildingModels';
import { DEFAULT_WALL_TYPE, WALL_TYPES } from '../data/walls';
import { atelierModelOf, atelierShownLevel, atelierVisualLevel, onAtelierLevelChange } from './buildingAtelier';
import { buildingMaterial, geometryFingerprint, mergedPiecesGeometry } from './buildingKit';
import { applyContactShading } from './contactMap';
import { buildTorch } from './fireProps';
import { surfaceY } from './terrainSurface';

/**
 * REMPARTS D'ATELIER (2026-11-29, demande d'Antoine : palissade et porte validees, dix niveaux chacune). Une piece de
 * mur du jeu (segment ou porte d'une ligne A -> B, core/wallLine.ts) est habillee par le modele d'atelier de son TYPE
 * (`palisade`, `palisade_gate` : data/walls.ts) quand ce modele porte un `moduleRempart` (data/buildingModels.ts), au
 * lieu du rendu procedural de render/palisade.ts — modele valide en survie normale, brouillon ou essai dans l'apercu
 * `batiments=atelier`, comme les batiments (render/buildingAtelier.ts). Rendu seulement : la simulation ne voit que des
 * segments.
 *
 * Repere de vue : celui de render/palisade.ts (groupe au milieu de A B, a la hauteur du sol ; X de A vers B ; Z normale
 * gauche du segment), pour que les pieux defensifs, l'apercu de pose et le chantier s'y posent comme avant.
 *  - EXTERIEUR : la face exterieure du modele est tournee hors du camp (`outward`, core/wallLine.ts wallOutwardSide :
 *    +1 = normale gauche) ; sinon le modele fait un demi-tour (une rotation, jamais un miroir : les battants s'ouvrent
 *    toujours du meme cote du modele).
 *  - LONGUEUR : la porte prend un module, etire ou resserre le long de X ; un segment de L cases en prend m, le nombre
 *    qui deforme le moins (L / (m x longueur nominale) au plus pres de 1, au sens du rapport), chacun etire d'autant.
 *    Jamais en hauteur : pieux et assises de pierre gardent leur hauteur d'une piece a ses voisines.
 *  - RACCORDS EN ONGLET : a une extremite partagee avec UNE autre piece vivante, la piece est cisaillee (x' = x + z t,
 *    t interpole d'un bout a l'autre) pour que sa face de bout suive la bissectrice de l'angle ; deux voisines s'y
 *    rejoignent sans fente ni recouvrement, quel que soit l'angle (pans de l'enceinte, ligne tracee a la main). Une
 *    porte n'est jamais cisaillee : ses piliers recouvrent ses raccords. Une piece qui apparait met a jour les onglets
 *    de ses voisines (geometries refaites en place).
 *  - SOL : chaque sommet suit le relief le long de l'axe (enfonce de SINK) ; le dessous des pieces du pied descend
 *    jusqu'au sol le plus bas sous lui (pente en travers du mur).
 *  - BATTANTS (`articulations`) : les pieces de chaque battant (prefixe d'identifiant) forment un groupe pose sur son
 *    gond, au nom du noeud du fichier (`palisade_door_left` / `_right`), angle d'ouverture du fichier en
 *    userData.doorOpenAngle : BuildingView.setDoorOpenness les anime (render/buildingView.ts). Rigides (aucun suivi du
 *    sol), poses au sol le plus bas sous les gonds. Ils tournent sur le PIVOT DU FICHIER, comme dans l'atelier :
 *    l'assemblage (montant d'appui, rive du battant, gond) est dans le modele (correction du 2026-11-29).
 *  - TORCHES de la porte (render/fireProps.ts), comme la porte procedurale : une par bout, sur la face INTERIEURE du
 *    cadre a la hauteur des torches (profondeur lue dans la geometrie du niveau montre), inclinees vers le camp.
 * NIVEAU VISUEL : celui des batiments d'atelier (1 en survie normale ; panneau de l'apercu, commun a tous) ; un
 * changement de niveau refait les geometries en place (maillages, groupes et materiaux gardes : BuildingView reste
 * valable, battants ouverts restent ouverts).
 */

/** Enfoncement du pied dans le sol (comme les pieux de la palissade procedurale). */
const SINK = 0.05;
/** Sommets du pied : ceux du modele au plus a cette hauteur. */
const FOOT_Y = 0.05;
/** Cisaillement maximal d'un onglet (angle tres aigu : petite fente plutot qu'une piece deformee a l'extreme). */
const MITER_MAX = 2.5;
/** Extremites communes a moins de cette distance (cases) : jonction. */
const JOINT_EPS = 0.02;
/** Torches de la porte : hauteur et inclinaison (render/palisade.ts). */
const TORCH_HEIGHT = 1.0;
const TORCH_TILT = 0.3;
/** Pas des echantillons du sol le long de l'axe (cases). */
const GROUND_STEP = 0.05;
/** Repere de pose (segment quasi nul : poteau sous le curseur) : montre sur cette longueur. */
const MARKER_LENGTH = 0.5;

export interface RampartViewOptions {
  /** Famille de murs (data/walls.ts) ; palissade par defaut. */
  wallType?: string;
  /** Cote exterieur du camp (wallOutwardSide) ; +1 par defaut (normale gauche du segment). */
  outward?: 1 | -1;
  /** Piece vivante du jeu : prend part aux onglets de ses voisines, et les siens suivent leurs apparitions. */
  live?: boolean;
  /** Apercu de pose : onglets calcules avec les pieces vivantes deja posees. */
  joints?: boolean;
}

/** Modele de rempart du type de piece (segment ou porte de la famille `wallType`), ou null : rendu procedural. */
export function wallModelFor(gate: boolean, wallType: string = DEFAULT_WALL_TYPE): BuildingModel | null {
  const type = WALL_TYPES[wallType];
  if (!type) return null;
  const model = atelierModelOf(gate ? type.gateBuildingId : type.segmentBuildingId);
  return model?.moduleRempart ? model : null;
}

// --- Morceaux du modele a un niveau (repere du modele), calcules une fois ---------------------------------------------

interface Parts {
  /** Cadre fixe (toutes les pieces hors battants). */
  fixe: THREE.BufferGeometry;
  /** `mid` : milieu de l'epaisseur du battant a ce niveau (z du modele), ou se posent ses pieux defensifs. */
  battants: { hinge: RampartHinge; geometry: THREE.BufferGeometry; mid: number }[];
  /** Profondeur (z du modele) des torches au bout -X puis au bout +X : contre la face interieure du cadre. */
  torches: [number, number];
}
const partsCache = new WeakMap<BuildingModel, Map<number, Parts>>();

function partsOf(model: BuildingModel, level: number): Parts {
  let byLevel = partsCache.get(model);
  if (!byLevel) partsCache.set(model, (byLevel = new Map()));
  const cached = byLevel.get(level);
  if (cached) return cached;
  const rempart = model.moduleRempart!;
  const hinges = rempart.articulations;
  const pieces = piecesAtLevel(model, level);
  const leafOf = (p: BuildingPiece): RampartHinge | undefined => hinges.find((h) => p.id.startsWith(h.prefixePieces));
  const fixe = mergedPiecesGeometry(pieces.filter((p) => !leafOf(p)));
  const battants = hinges.map((hinge) => {
    const geometry = mergedPiecesGeometry(pieces.filter((p) => leafOf(p) === hinge));
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    return { hinge, geometry, mid: box && !box.isEmpty() ? (box.min.z + box.max.z) / 2 : hinge.pivot[2] };
  });
  const inner = rempart.exterieur === '+Z' ? -1 : 1;
  const half = rempart.longueurNominale / 2;
  const parts: Parts = { fixe, battants, torches: [torchDepth(fixe, -half, inner), torchDepth(fixe, half, inner)] };
  byLevel.set(level, parts);
  return parts;
}

/** z (repere du modele) d'une torche au bout x0 : un peu en avant de la face interieure du cadre a la hauteur des
 *  torches ; sans rien a cet endroit, la profondeur de la porte procedurale. */
function torchDepth(g: THREE.BufferGeometry, x0: number, inner: 1 | -1): number {
  const p = g.getAttribute('position');
  let best = -Infinity;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getX(i) - x0) > 0.16 || Math.abs(p.getY(i) - TORCH_HEIGHT) > 0.3) continue;
    best = Math.max(best, p.getZ(i) * inner);
  }
  return inner * (Number.isFinite(best) ? Math.max(0.09, best + 0.02) : 0.14);
}

/** Nombre de modules d'un segment de longueur L : celui dont l'etirement L / (m x n) est le plus pres de 1 en
 *  rapport (seuil entre m et m + 1 : moyenne geometrique). */
function moduleCount(L: number, n: number): number {
  let m = Math.max(1, Math.floor(L / n + 1e-9));
  if (L / (m * n) > Math.sqrt((m + 1) / m)) m++;
  return m;
}

// --- Vues -------------------------------------------------------------------------------------------------------------

interface RampartView {
  group: THREE.Group;
  model: BuildingModel;
  /** Segment montre (repere de pose agrandi : MARKER_LENGTH). */
  s: WallSegment;
  gate: boolean;
  outward: 1 | -1;
  live: boolean;
  /** Onglets (cisaillement t) au bout A et au bout B. */
  miterA: number;
  miterB: number;
  level: number;
  fixed: THREE.Mesh;
  leaves: { hinge: RampartHinge; group: THREE.Group; mesh: THREE.Mesh }[];
  torches: THREE.Object3D[];
  /** Adaptation courante (controles). */
  modules: number;
  stretch: number;
  flip: 1 | -1;
}

const views = new Set<RampartView>();

/** Vue d'une piece de mur habillee par le modele `model` (voir l'en-tete). */
export function buildRampartView(model: BuildingModel, segment: WallSegment, gate: boolean, options: RampartViewOptions = {}): THREE.Group {
  const s = markerSegment(segment);
  const mx = (s.ax + s.bx) / 2;
  const mz = (s.az + s.bz) / 2;
  const group = new THREE.Group();
  group.name = `rempart_${model.id}`;
  group.position.set(mx, surfaceY(mx, mz), mz);
  group.rotation.y = -Math.atan2(s.bz - s.az, s.bx - s.ax);
  const material = buildingMaterial();
  // Ombre de contact et voile de brume, comme le bois de la palissade procedurale (render/contactMap.ts).
  applyContactShading(material);
  const shadow = (mesh: THREE.Mesh): THREE.Mesh => { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; };
  const fixed = shadow(new THREE.Mesh(new THREE.BufferGeometry(), material));
  fixed.name = 'rempart_cadre';
  group.add(fixed);
  const view: RampartView = { group, model, s, gate, outward: options.outward ?? 1, live: options.live === true, miterA: 0, miterB: 0, level: atelierShownLevel(model), fixed, leaves: [], torches: [], modules: 1, stretch: 1, flip: 1 };
  for (const hinge of gate ? model.moduleRempart!.articulations : []) {
    const leaf = new THREE.Group();
    leaf.name = hinge.noeud;
    // Ouverture complete du fichier (radians, sens de Three.js) : BuildingView.setDoorOpenness.
    leaf.userData['doorOpenAngle'] = (hinge.rotationYDegres * Math.PI) / 180;
    const mesh = shadow(new THREE.Mesh(new THREE.BufferGeometry(), material));
    mesh.name = 'rempart_battant';
    leaf.add(mesh);
    group.add(leaf);
    view.leaves.push({ hinge, group: leaf, mesh });
  }
  if (gate) {
    // Torches : dans un sous-groupe, comme la porte procedurale (BuildingView et les controles comptent le cadre).
    const torches = new THREE.Group();
    torches.name = 'palisade_torches';
    for (let i = 0; i < 2; i++) {
      const torch = buildTorch().group;
      torches.add(torch);
      view.torches.push(torch);
    }
    group.add(torches);
  }
  group.userData['rempart'] = view;
  if (view.live || options.joints) {
    view.miterA = miterAt(view, 'a');
    view.miterB = miterAt(view, 'b');
  }
  views.add(view);
  rebuild(view);
  if (view.live) refreshNeighbours(view);
  return group;
}

/** Vue d'un rempart d'atelier abandonnee (render/palisade.ts, disposeWallPieceView) : retiree des onglets et des
 *  changements de niveau. Ses voisines gardent leurs onglets (un bout de breche reste taille). */
export function disposeRampartView(root: THREE.Object3D): void {
  root.traverse((o) => {
    const view = o.userData['rempart'] as RampartView | undefined;
    if (view) views.delete(view);
  });
}

/** Segment quasi nul (repere de pose sous le curseur) : agrandi a MARKER_LENGTH autour de son milieu. */
function markerSegment(s: WallSegment): WallSegment {
  const L = wallLength(s);
  if (L >= MARKER_LENGTH / 2) return s;
  const ux = L > 1e-6 ? (s.bx - s.ax) / L : 1;
  const uz = L > 1e-6 ? (s.bz - s.az) / L : 0;
  const mx = (s.ax + s.bx) / 2, mz = (s.az + s.bz) / 2, h = MARKER_LENGTH / 2;
  return { ax: mx - ux * h, az: mz - uz * h, bx: mx + ux * h, bz: mz + uz * h };
}

const near = (x: number, z: number, px: number, pz: number): boolean => Math.hypot(x - px, z - pz) < JOINT_EPS;

/** Onglet (cisaillement t) d'une piece au bout `end`, d'apres l'UNIQUE piece vivante qui partage ce bout (sinon 0 :
 *  bout libre, porte, ou carrefour de plus de deux pieces). */
function miterAt(view: RampartView, end: 'a' | 'b'): number {
  if (view.gate) return 0;
  const s = view.s;
  const px = end === 'a' ? s.ax : s.bx, pz = end === 'a' ? s.az : s.bz;
  const others = [...views].filter((o) => o !== view && o.live && (near(o.s.ax, o.s.az, px, pz) || near(o.s.bx, o.s.bz, px, pz)));
  if (others.length !== 1) return 0;
  const o = others[0]!.s;
  const L = wallLength(s), Lo = wallLength(o);
  if (L < 1e-6 || Lo < 1e-6) return 0;
  const ux = (s.bx - s.ax) / L, uz = (s.bz - s.az) / L;
  const nx = -uz, nz = ux;
  // e : sens de la piece vers la jonction ; f : sens de la voisine depuis la jonction.
  const ex = end === 'b' ? ux : -ux, ez = end === 'b' ? uz : -uz;
  const fromA = near(o.ax, o.az, px, pz);
  const fx = (fromA ? o.bx - o.ax : o.ax - o.bx) / Lo, fz = (fromA ? o.bz - o.az : o.az - o.bz) / Lo;
  const cx = ex + fx, cz = ez + fz;
  const c = Math.hypot(cx, cz);
  if (c < 1e-6) return 0;
  // Face de bout : perpendiculaire au sens moyen (bissectrice de l'angle), x' = x + z t dans le repere de la piece.
  const wx = -cz / c, wz = cx / c;
  const wn = wx * nx + wz * nz;
  if (Math.abs(wn) < 1e-6) return 0;
  return Math.max(-MITER_MAX, Math.min(MITER_MAX, (wx * ux + wz * uz) / wn));
}

/** Une piece vivante vient d'apparaitre : ses voisines refont leurs onglets si besoin. */
function refreshNeighbours(view: RampartView): void {
  const s = view.s;
  for (const o of views) {
    if (o === view || !o.live || o.gate) continue;
    const touches = near(o.s.ax, o.s.az, s.ax, s.az) || near(o.s.ax, o.s.az, s.bx, s.bz) || near(o.s.bx, o.s.bz, s.ax, s.az) || near(o.s.bx, o.s.bz, s.bx, s.bz);
    if (!touches) continue;
    const a = miterAt(o, 'a'), b = miterAt(o, 'b');
    if (Math.abs(a - o.miterA) < 1e-6 && Math.abs(b - o.miterB) < 1e-6) continue;
    o.miterA = a;
    o.miterB = b;
    rebuild(o);
  }
}

/** Geometries de la vue (cadre, battants) et torches au niveau visuel courant. */
function rebuild(view: RampartView): void {
  const rempart = view.model.moduleRempart!;
  // Rang des murs (2026-11-30) : niveau du TYPE de la piece (segment ou porte), sinon niveau commun.
  const level = atelierShownLevel(view.model);
  view.level = level;
  const parts = partsOf(view.model, level);
  const s = view.s;
  const L = wallLength(s);
  const nominal = rempart.longueurNominale;
  const m = view.gate ? 1 : moduleCount(L, nominal);
  const k = L / (m * nominal);
  const flip = (view.outward * (rempart.exterieur === '+Z' ? 1 : -1)) as 1 | -1;
  view.modules = m;
  view.stretch = k;
  view.flip = flip;
  const ux = (s.bx - s.ax) / L, uz = (s.bz - s.az) / L;
  const nx = -uz, nz = ux;
  const mx = (s.ax + s.bx) / 2, mz = (s.az + s.bz) / 2;
  const baseY = view.group.position.y;
  const groundAt = (x: number, z: number): number => surfaceY(mx + x * ux + z * nx, mz + x * uz + z * nz) - baseY;
  // Sol le long de l'axe, echantillonne (pieces qui depassent les bouts comprises : piliers de la porte).
  const x0 = -L / 2 - 2, samples = Math.ceil((L + 4) / GROUND_STEP) + 1;
  const axis = new Float32Array(samples);
  for (let i = 0; i < samples; i++) axis[i] = groundAt(x0 + i * GROUND_STEP, 0);
  const axisGround = (x: number): number => {
    const f = Math.min(samples - 1.001, Math.max(0, (x - x0) / GROUND_STEP));
    const i = Math.floor(f);
    return axis[i]! + (axis[i + 1]! - axis[i]!) * (f - i);
  };
  const tA = view.gate ? 0 : view.miterA, tB = view.gate ? 0 : view.miterB;
  const shear = (x: number): number => tA + ((tB - tA) * (x + L / 2)) / L;

  // Cadre fixe : modules repetes, etires le long de X, cisailles aux onglets, poses sur le sol.
  const src = parts.fixe;
  const sp = src.getAttribute('position'), sc = src.getAttribute('color'), sn = src.getAttribute('normal');
  const count = sp.count * m;
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), nor = new Float32Array(count * 3);
  for (let i = 0; i < m; i++) {
    const offset = nominal * (i - (m - 1) / 2);
    for (let v = 0; v < sp.count; v++) {
      const x1 = flip * sp.getX(v), y = sp.getY(v), z1 = flip * sp.getZ(v);
      const x2 = (x1 + offset) * k;
      const x3 = x2 + z1 * shear(x2);
      let g = axisGround(x3);
      if (y <= FOOT_Y) g = Math.min(g, groundAt(x3, z1));
      const o = (i * sp.count + v) * 3;
      pos[o] = x3; pos[o + 1] = y + g - SINK; pos[o + 2] = z1;
      col[o] = sc.getX(v); col[o + 1] = sc.getY(v); col[o + 2] = sc.getZ(v);
      nor[o] = flip * sn.getX(v); nor[o + 1] = sn.getY(v); nor[o + 2] = flip * sn.getZ(v);
    }
  }
  setGeometry(view.fixed, pos, nor, col);

  // Battants : rigides, chacun dans son groupe pose sur le pivot du fichier, au sol le plus bas sous les gonds.
  let leafGround = Infinity;
  for (const leaf of view.leaves) leafGround = Math.min(leafGround, axisGround(flip * leaf.hinge.pivot[0] * k));
  for (const leaf of view.leaves) {
    const part = parts.battants.find((b) => b.hinge === leaf.hinge)!;
    const g = part.geometry;
    const p = leaf.hinge.pivot;
    const px = flip * p[0] * k, pz = flip * p[2];
    const lp = g.getAttribute('position'), lc = g.getAttribute('color'), ln = g.getAttribute('normal');
    const lpos = new Float32Array(lp.count * 3), lcol = new Float32Array(lp.count * 3), lnor = new Float32Array(lp.count * 3);
    let reach = 0, side = 0;
    for (let v = 0; v < lp.count; v++) {
      const x = flip * lp.getX(v) * k - px, y = lp.getY(v) - p[1], z = flip * lp.getZ(v) - pz;
      const o = v * 3;
      lpos[o] = x; lpos[o + 1] = y; lpos[o + 2] = z;
      lcol[o] = lc.getX(v); lcol[o + 1] = lc.getY(v); lcol[o + 2] = lc.getZ(v);
      lnor[o] = flip * ln.getX(v); lnor[o + 1] = ln.getY(v); lnor[o + 2] = flip * ln.getZ(v);
      reach = Math.max(reach, Math.abs(x));
      side += x;
    }
    setGeometry(leaf.mesh, lpos, lnor, lcol);
    leaf.group.position.set(px, (Number.isFinite(leafGround) ? leafGround : 0) + p[1] - SINK, pz);
    // Sens (le long de X de la vue) et largeur du battant : pieux defensifs poses dessus (render/palisade.ts).
    leaf.group.userData['leafDir'] = side >= 0 ? 1 : -1;
    leaf.group.userData['leafWidth'] = reach;
    // Profondeur (Z de la vue) du milieu de l'epaisseur du battant depuis son gond : ses pieux defensifs s'y posent, sur
    // le battant quel que soit le gond ; ceux deja poses suivent un changement de niveau.
    const depth = flip * (part.mid - p[2]);
    leaf.group.userData['leafDepth'] = depth;
    for (const child of leaf.group.children) if (child.name === 'palisade_spikes') child.position.z = depth;
  }

  // Torches : un bout chacune, contre la face interieure du cadre, inclinees vers le camp.
  view.torches.forEach((torch, i) => {
    const x = flip * (i === 0 ? -nominal / 2 : nominal / 2) * k;
    torch.position.set(x, axisGround(x) + TORCH_HEIGHT, flip * parts.torches[i === 0 ? 0 : 1]);
    torch.rotation.x = -TORCH_TILT * view.outward;
  });
}

function setGeometry(mesh: THREE.Mesh, pos: Float32Array, nor: Float32Array, col: Float32Array): void {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  mesh.geometry.dispose();
  mesh.geometry = g;
}

function attached(o: THREE.Object3D): boolean {
  let p: THREE.Object3D = o;
  while (p.parent) p = p.parent;
  return (p as THREE.Scene).isScene === true;
}

// Niveau visuel change (panneau de l'apercu) : toutes les pieces en scene suivent ; les vues detachees (vignettes,
// apercus jetes) sont oubliees.
onAtelierLevelChange(() => {
  for (const view of [...views]) {
    if (!attached(view.group)) { views.delete(view); continue; }
    // Rang d'un autre type (Forge, Maison...) : rien a refaire pour cette piece (2026-11-30).
    if (atelierShownLevel(view.model) === view.level) continue;
    rebuild(view);
  }
});

// Console de controle (lecture seule), comme arrowBatiments : pieces de mur habillees en scene et leur adaptation ;
// empreinte des morceaux d'un modele a un niveau (comparee hors navigateur au fichier).
if (typeof window !== 'undefined') {
  (window as unknown as { arrowRemparts: object }).arrowRemparts = {
    etat: () => ({
      niveau: atelierVisualLevel(),
      modeles: { segment: wallModelFor(false)?.id ?? null, porte: wallModelFor(true)?.id ?? null },
      vues: [...views].filter((v) => attached(v.group)).map((v) => ({
        porte: v.gate,
        vivante: v.live,
        a: [+v.s.ax.toFixed(3), +v.s.az.toFixed(3)],
        b: [+v.s.bx.toFixed(3), +v.s.bz.toFixed(3)],
        longueur: +wallLength(v.s).toFixed(3),
        modules: v.modules,
        etirement: +v.stretch.toFixed(3),
        retourne: v.flip === -1,
        onglets: [+v.miterA.toFixed(3), +v.miterB.toFixed(3)],
        niveau: v.level,
        visible: v.group.visible,
        // Opacite du cadre : 1 batie ; moins sur un chantier (BuildingView) ou un apercu de pose (render/palisade.ts).
        opacite: +(((v.fixed.material as THREE.Material).opacity ?? 1)).toFixed(2),
        pieux: (() => { let n = 0; v.group.traverse((q) => { if (q.name === 'palisade_spikes' && q.visible) n++; }); return n; })(),
        // Gond de chaque battant (repere du modele) : le pivot du fichier.
        battants: v.leaves.map((l) => ({ noeud: l.group.name, angle: +l.group.rotation.y.toFixed(3), ouvertureComplete: +(l.group.userData['doorOpenAngle'] as number).toFixed(4), gond: [l.hinge.pivot[0], l.hinge.pivot[2]] })),
        torches: v.torches.length,
        sommets: (v.fixed.geometry.getAttribute('position')?.count ?? 0) + v.leaves.reduce((n, l) => n + (l.mesh.geometry.getAttribute('position')?.count ?? 0), 0),
      })),
    }),
    empreinte: (porte: boolean, niveau: number): string | null => {
      const model = wallModelFor(porte);
      if (!model) return null;
      const p = partsOf(model, niveau);
      return geometryFingerprint([p.fixe, ...p.battants.map((b) => b.geometry)]);
    },
  };
}

/** Empreinte des morceaux (cadre puis battants) d'un modele de rempart a un niveau : controle hors navigateur. */
export function rampartPartsFingerprint(model: BuildingModel, level: number): string {
  const p = partsOf(model, level);
  return geometryFingerprint([p.fixe, ...p.battants.map((b) => b.geometry)]);
}
