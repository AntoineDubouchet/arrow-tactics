import { classifyCellFromCornerLevels, type TerrainElevationCellDef } from '../terrainElevation';
import { BUMP_REACH, bumpHillAt, type TerrainBumpHill, type TerrainBumpsDef } from '../terrainBumps';
import { fbm, hash2, quantiles, smoothstep, valueNoise } from './proceduralNoise';
import { ACCESS_MIN_WIDTH, RELIEF_START, type ReliefAccess, type ReliefPlateau, type ReliefResult } from './proceduralRelief';

/**
 * ESSAI (recherche, passe « relief » du 2026-11-25, demande d'Antoine : « de vraies collines et de vrais
 * escarpements ») : relief de la Survie procedurale a DEUX TYPES DE TERRAIN. Option de monde `relief=collines`
 * (config/essaiMonde.ts) ; sans elle, le generateur de reference (proceduralRelief.ts) est seul appele. Meme resultat
 * (ReliefResult), plus les collines : le reste de la generation (eau, forets, couloirs, camps) ne change pas.
 * Valeurs PROVISOIRES.
 *
 *  1. ESCARPEMENTS (grille de niveaux) : les MEMES massifs que la reference (meme bruit, memes seuils : memes lieux),
 *     mais
 *     - un troisieme niveau au coeur des plus hauts ;
 *     - par longues sections (bruit lent), la corniche qui separait les niveaux disparait : le niveau 2 ou 3 vient
 *       jusqu'au bord, la falaise fait alors deux ou trois niveaux d'un seul tenant. Hauteur de paroi et ligne de crete
 *       varient le long du massif, au lieu d'une marche d'un niveau partout.
 *  2. COLLINES LISSES (config/terrainBumps.ts) : buttes isolees dans les basses terres, larges de 9 a 15 cases de
 *     rayon et hautes de 2,5 a 5,5 niveaux, avec un pied, un versant et une crete ; un cote raide, un cote doux ;
 *     parfois une epaule. Ce sont des BOSSES ajoutees aux sommets de la grille : aucune case n'y change de niveau,
 *     aucune falaise, tout reste praticable. (Premier essai, abandonne : collines en anneaux de rampes de la grille ;
 *     les versants en diagonale y redevenaient des marches, et un versant doux n'y existait pas.)
 *  3. VERSANTS des massifs : meme principe que la reference (sommets de grille « doux » ou « falaise »), avec une
 *     regle de plus : une pente ne raccorde que deux niveaux VOISINS. La ou trois niveaux se touchent, ou a un ecart
 *     de deux niveaux, c'est une falaise (jamais de rampe qui s'arrete au pied d'une marche).
 *  4. ACCES : comme la reference (acces larges, aucune region isolee), pour tous les niveaux ; une region que seules
 *     des falaises de deux niveaux ou plus entourent recoit une corniche taillee dans son bord (un niveau plus bas),
 *     puis une pente. Dernier recours : region ramenee au niveau de sa voisine.
 * Pur et deterministe (bruits de proceduralNoise.ts, aucun tirage RNG).
 */
export const RELIEF_MAX_LEVEL = 3;

const RELIEF_EDGE_MARGIN = 6;
const RELIEF_FADE = 14;
const RELIEF_SCALE = 36;
const RELIEF_WARP = 14;
const RELIEF_SHARE_MIN = 0.14;
const RELIEF_SHARE_MAX = 0.24;
const HIGH_SHARE = 0.3;
/** Part du niveau 2 au niveau 3. */
const TOP_SHARE = 0.42;
const SHAPE_RADIUS = 2;
const MIN_PLATEAU_CELLS = 70;
const MIN_BASIN_CELLS = 70;
const MIN_TOP_CELLS = 40;
const MIN_PEAK_CELLS = 26;
const MIN_HOLE_CELLS = 150;
const LEDGE = 3;
const GENTLE_SCALE = 22;
const GENTLE_THRESHOLD = 0.52;
/** Escarpements : longueur d'onde du bruit (cases), seuil (part des pourtours sans corniche), biais vers la falaise. */
const SCARP_SCALE = 44;
const SCARP_THRESHOLD = 0.5;
const SCARP_GENTLE_THRESHOLD = 0.36;
/** Largeur maximale (cases) de corniche qu'un niveau superieur absorbe dans une section d'escarpement. */
const SCARP_REACH = 5;
const ACCESS_PER_PERIMETER = 110;
/** Plateau trop petit pour exiger un acces large (replat, miette de corniche) : il doit seulement etre accessible. */
const MIN_ACCESS_CELLS = 30;
const ACCESS_SPAN = 3.2;
/** Collines : pas du semis (cases), part des sites gardes, distance minimale au camp au-dela du debut du relief. */
const HILL_STEP = 30;
const HILL_KEEP = 0.9;
const HILL_CAMP_GAP = 4;
/** Rayon moyen (cases) ; hauteur de la crete en niveaux PAR CASE de rayon ; marge libre autour de l'emprise (cases). */
const HILL_RADIUS = [9, 15] as const;
const HILL_SLOPE = [0.28, 0.38] as const;
const HILL_MARGIN = 3;
/** Hauteur (niveaux) au centre d'une case a partir de laquelle elle compte comme « sur une colline » (ni eau, ni camp). */
const HILL_CELL_MIN = 0.12;

/**
 * PASSE « FINITION 4194 » (2026-11-26, demande d'Antoine : « selon la graine, soit une colline aux pentes progressives
 * et franchissables, soit une montagne rocheuse avec quelques grands escarpements bien dessines ; concentre les
 * ruptures de pente pour eviter les series de petits gradins ») : parametres par CARACTERE du relief
 * (config/essaiMonde.ts, caractereRelief). Valeurs PROVISOIRES.
 *  - `4194` : ceux du build 4194, a l'identique (collines lisses ET escarpements, corniches de LEDGE cases).
 *  - `montagne` : massifs moins nombreux et plus grands ; dans les sections d'escarpement (la majorite du pourtour),
 *    le niveau superieur absorbe toute la corniche : parois de deux ou trois niveaux d'un seul tenant. Ailleurs, des
 *    terrasses LARGES (ledge) raccordees par des pentes ; toute corniche plus etroite que `terrasseMin` rejoint le niveau
 *    du dessus, tout morceau de moins de `morceauMin` cases disparait. Acces plus frequents et plus larges ; peu de
 *    collines lisses (contreforts).
 *  - `colline` : aucun massif ; des collines lisses plus nombreuses et plus amples (pentes progressives, tout est
 *    praticable). La cascade y garde son promontoire, bati sur terrain plat.
 */
interface Caractere {
  massifs: boolean;
  scale: number;
  share: readonly [number, number];
  high: number;
  top: number;
  ledge: number;
  scarpThreshold: number;
  scarpGentle: number;
  scarpReach: number;
  gentle: number;
  accessPerPerimeter: number;
  accessSpan: number;
  hillStep: number;
  hillKeep: number;
  hillRadius: readonly [number, number];
  hillSlope: readonly [number, number];
  terrasseMin: number;
  morceauMin: number;
}
const CARACTERES: Record<'colline' | 'montagne' | '4194', Caractere> = {
  '4194': {
    massifs: true, scale: RELIEF_SCALE, share: [RELIEF_SHARE_MIN, RELIEF_SHARE_MAX], high: HIGH_SHARE, top: TOP_SHARE, ledge: LEDGE,
    scarpThreshold: SCARP_THRESHOLD, scarpGentle: SCARP_GENTLE_THRESHOLD, scarpReach: SCARP_REACH, gentle: GENTLE_THRESHOLD,
    accessPerPerimeter: ACCESS_PER_PERIMETER, accessSpan: ACCESS_SPAN, hillStep: HILL_STEP, hillKeep: HILL_KEEP, hillRadius: HILL_RADIUS,
    hillSlope: HILL_SLOPE, terrasseMin: 0, morceauMin: 0,
  },
  montagne: {
    massifs: true, scale: 52, share: [0.15, 0.22], high: 0.45, top: 0.5, ledge: 7,
    scarpThreshold: 0.42, scarpGentle: 0.22, scarpReach: 9, gentle: 0.64,
    accessPerPerimeter: 45, accessSpan: 4.2, hillStep: 30, hillKeep: 0.9, hillRadius: [9, 14],
    hillSlope: [0.24, 0.32], terrasseMin: 4, morceauMin: 24,
  },
  colline: {
    massifs: false, scale: RELIEF_SCALE, share: [RELIEF_SHARE_MIN, RELIEF_SHARE_MAX], high: HIGH_SHARE, top: TOP_SHARE, ledge: LEDGE,
    scarpThreshold: SCARP_THRESHOLD, scarpGentle: SCARP_GENTLE_THRESHOLD, scarpReach: SCARP_REACH, gentle: 0.8,
    accessPerPerimeter: 70, accessSpan: 4.2, hillStep: 25, hillKeep: 1, hillRadius: [10, 18],
    hillSlope: [0.24, 0.34], terrasseMin: 0, morceauMin: 0,
  },
};
/** PASSE « RIVIERES, RELIEF ET PIEUX » (2026-11-27, demande d'Antoine : « les collines sont validees ; fais-en
 *  apparaitre regulierement dans la generation, avec des pentes franchissables ») : la montagne seme ses collines lisses
 *  comme les autres cartes (pas de 30 cases, neuf sites sur dix, versants un peu plus doux). Les parametres des builds
 *  4195 et 4196 restent ici (`monde=...,relief4196`). Colline et 4194 : inchanges. */
const CARACTERES_4196: Record<'colline' | 'montagne' | '4194', Caractere> = {
  ...CARACTERES,
  montagne: { ...CARACTERES.montagne, hillStep: 34, hillKeep: 0.35, hillRadius: [9, 13], hillSlope: [0.26, 0.34] },
};
/** Meme passe (« rehausse legerement les grandes parois ; garde leur contour continu et des passages assez larges pour
 *  une armee ») : hauteur supplementaire de chaque NIVEAU, en pas de relief (TerrainBumpsDef.rehausse, indice =
 *  niveau) ; montagne et colline de cette passe (ni 4194, ni 4196). Paroi de 0 a 3 niveaux : 3,55 pas (+18 %) ; de 0 a
 *  2 : 2,25 (+12 %). Rampes entre les niveaux 1 et 2, 2 et 3 : un peu plus raides (1,25 et 1,3 pas). La grille des
 *  niveaux ne change pas : contours, passages et falaises de la simulation sont ceux d'avant. PROVISOIRE. */
const REHAUSSE = [0, 0, 0.25, 0.55, 0.85, 1.15, 1.45];

/** Promontoire de la cascade d'essai : demi-largeur et profondeur du bloc (cases) ; distance au camp (minimale,
 *  maximale, preferee). */
const CASCADE_HALF = 3;
const CASCADE_DEPTH = 9;
const CASCADE_NEAR = 46;
const CASCADE_FAR = 150;
const CASCADE_IDEAL = 75;

function discOffsets(r: number): [number, number][] {
  const out: [number, number][] = [];
  const rr = (r + 0.5) * (r + 0.5);
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dz * dz <= rr) out.push([dx, dz]);
  return out;
}

/** Site de la cascade d'essai prepare par le relief (grille : case de la levre, direction de la chute). */
export interface ReliefCascadeSite {
  x: number;
  z: number;
  dx: number;
  dz: number;
  /** Niveau du promontoire et longueur du ruisseau (de la source a la levre, cases). */
  level: number;
  stream: number;
}

export interface ReliefCollinesResult extends ReliefResult {
  /** ESSAI (`monde=cascade`) : promontoire prepare pour la cascade, ou null (aucun bord de plateau assez degage). */
  cascade: ReliefCascadeSite | null;
  /** Collines lisses (MapDef.elevationBumps). */
  bumps: TerrainBumpsDef;
  /** 1 : case sur une colline lisse (ni eau, ni camp neutre, ni gisement). */
  bumpCells: Uint8Array;
  /** Cases par niveau logique (indice = niveau). */
  byLevel: number[];
  /** Corniches taillees pour desenclaver une region. */
  carved: number;
}

export function generateReliefCollines(seed: number, size: number, inMap: Uint8Array, radius: number, options: { cascade?: boolean; start?: number; caractere?: 'colline' | 'montagne' | '4194'; version?: '4196' } = {}): ReliefCollinesResult {
  /** Distance au centre ou le relief commence (camp agrandi : RELIEF_START + croissance de l'enceinte). */
  const START = options.start ?? RELIEF_START;
  /** Caractere du relief (passe « finition 4194 ») ; absent : celui du build 4194. */
  const P = (options.version === '4196' ? CARACTERES_4196 : CARACTERES)[options.caractere ?? '4194'];
  const half = size / 2;
  const N = size * size;
  const V = size + 1;
  const xOf = (i: number) => (i % size) - half;
  const zOf = (i: number) => Math.floor(i / size) - half;

  const erode = (mask: Uint8Array, offs: [number, number][], voidIn: boolean): Uint8Array => {
    const out = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (!mask[i]) continue;
      const x = i % size, z = (i - x) / size;
      let ok = 1;
      for (const [dx, dz] of offs) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= size || nz >= size || !inMap[nz * size + nx]) {
          if (voidIn) continue;
          ok = 0;
          break;
        }
        if (!mask[nz * size + nx]) { ok = 0; break; }
      }
      out[i] = ok;
    }
    return out;
  };
  const dilate = (mask: Uint8Array, offs: [number, number][]): Uint8Array => {
    const out = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (!mask[i]) continue;
      const x = i % size, z = (i - x) / size;
      for (const [dx, dz] of offs) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
        const j = nz * size + nx;
        if (inMap[j]) out[j] = 1;
      }
    }
    return out;
  };
  const components = (mask: Uint8Array): { label: Int32Array; sizes: number[] } => {
    const label = new Int32Array(N);
    const sizes = [0];
    const queue = new Int32Array(N);
    for (let s = 0; s < N; s++) {
      if (!mask[s] || label[s]) continue;
      const id = sizes.length;
      let tail = 0;
      queue[tail++] = s;
      label[s] = id;
      for (let head = 0; head < tail; head++) {
        const i = queue[head]!;
        const x = i % size;
        for (const j of [x + 1 < size ? i + 1 : -1, x > 0 ? i - 1 : -1, i + size < N ? i + size : -1, i >= size ? i - size : -1]) {
          if (j < 0 || !mask[j] || label[j]) continue;
          label[j] = id;
          queue[tail++] = j;
        }
      }
      sizes.push(tail);
    }
    return { label, sizes };
  };

  // ---- 1. Massifs : memes champ, seuils et formes que la reference (memes lieux), puis escarpements.
  const m = new Float32Array(N);
  const allowed = new Uint8Array(N);
  const sample: number[] = [];
  const near: number[] = [];
  for (let i = 0; i < N; i++) {
    if (!inMap[i]) continue;
    const x = xOf(i), z = zOf(i);
    const d = Math.hypot(x, z);
    if (d < START || d > radius - RELIEF_EDGE_MARGIN) continue;
    allowed[i] = 1;
    const wx = (fbm(seed + 501, x / 40, z / 40) - 0.5) * 2 * RELIEF_WARP;
    const wz = (fbm(seed + 503, x / 40, z / 40) - 0.5) * 2 * RELIEF_WARP;
    const px = (x + wx) / P.scale, pz = (z + wz) / P.scale;
    let v = 0.55 * valueNoise(seed + 511, px, pz) + 0.3 * valueNoise(seed + 513, px * 2.03, pz * 2.03) + 0.15 * valueNoise(seed + 517, px * 4.1, pz * 4.1);
    v += 0.3 * (valueNoise(seed + 519, x / 110, z / 110) - 0.5);
    v -= 0.6 * (1 - smoothstep(START, START + RELIEF_FADE, d));
    m[i] = v;
    (d >= START + RELIEF_FADE ? sample : near).push(v);
  }
  const share = P.share[0] + (P.share[1] - P.share[0]) * hash2(seed + 523, 0, 0);
  const pool = sample.length >= 400 ? sample : [...sample, ...near];
  const [t1, t2, t3] = quantiles(pool, [1 - share, 1 - share * P.high, 1 - share * P.high * P.top]) as [number, number, number];

  const disc = discOffsets(SHAPE_RADIUS);
  let a1: Uint8Array = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (allowed[i] && m[i]! > t1) a1[i] = 1;
  for (let k = 0; k < 2; k++) {
    const opened = dilate(erode(a1, disc, true), disc);
    let low: Uint8Array = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (inMap[i] && !(opened[i] && allowed[i])) low[i] = 1;
    low = dilate(erode(low, disc, false), disc);
    a1 = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (inMap[i] && allowed[i] && !low[i]) a1[i] = 1;
  }
  {
    const { label, sizes } = components(a1);
    for (let i = 0; i < N; i++) if (a1[i] && sizes[label[i]!]! < MIN_PLATEAU_CELLS) a1[i] = 0;
    const lowMask = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (inMap[i] && !a1[i]) lowMask[i] = 1;
    const lc = components(lowMask);
    const centerLabel = lc.label[half * size + half]!;
    for (let i = 0; i < N; i++) if (lowMask[i] && lc.label[i] !== centerLabel && lc.sizes[lc.label[i]!]! < MIN_BASIN_CELLS && allowed[i]) a1[i] = 1;
  }
  /** Section d'escarpement : la corniche disparait (bruit lent, memes sections pour tous les niveaux). */
  const scarp = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (a1[i] && fbm(seed + 561, xOf(i) / SCARP_SCALE, zOf(i) / SCARP_SCALE) > P.scarpThreshold) scarp[i] = 1;
  /** Niveau superieur dans `base` : coeur a LEDGE cases du bord (terrasses, comme la reference) ; ouverture ; petits
   *  sommets retires. Puis, dans les sections d'escarpement, il GAGNE la corniche qui le separe du bord (jusqu'a
   *  SCARP_REACH cases) : la ou elle etait etroite, la paroi fait un niveau de plus d'un seul tenant. */
  const upper = (base: Uint8Array, threshold: number, minCells: number): Uint8Array => {
    const core = erode(base, discOffsets(P.ledge), true);
    let up: Uint8Array = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (core[i] && m[i]! > threshold) up[i] = 1;
    const opened = dilate(erode(up, disc, true), disc);
    up = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (opened[i] && base[i]) up[i] = 1;
    const { label, sizes } = components(up);
    for (let i = 0; i < N; i++) if (up[i] && sizes[label[i]!]! < minCells) up[i] = 0;
    // Croissance vers le bord, case par case (4 voisines), dans les sections d'escarpement seulement.
    let front: number[] = [];
    for (let i = 0; i < N; i++) if (up[i]) front.push(i);
    for (let step = 0; step < P.scarpReach && front.length > 0; step++) {
      const next: number[] = [];
      for (const i of front) {
        const x = i % size;
        for (const j of [x + 1 < size ? i + 1 : -1, x > 0 ? i - 1 : -1, i + size < N ? i + size : -1, i >= size ? i - size : -1]) {
          if (j < 0 || up[j] || !base[j] || !scarp[j]) continue;
          up[j] = 1;
          next.push(j);
        }
      }
      front = next;
    }
    return up;
  };
  const a2 = upper(a1, t2, MIN_TOP_CELLS);
  {
    // Creux de niveau 1 enfermes dans le niveau 2 : petits, combles (comme la reference).
    const only1 = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (a1[i] && !a2[i]) only1[i] = 1;
    const { label, sizes } = components(only1);
    const open = new Uint8Array(sizes.length);
    for (let i = 0; i < N; i++) {
      if (!only1[i]) continue;
      const x = i % size;
      for (const j of [x + 1 < size ? i + 1 : -1, x > 0 ? i - 1 : -1, i + size < N ? i + size : -1, i >= size ? i - size : -1]) if (j < 0 || !inMap[j] || !a1[j]) open[label[i]!] = 1;
    }
    for (let i = 0; i < N; i++) if (only1[i] && !open[label[i]!] && sizes[label[i]!]! < MIN_HOLE_CELLS) a2[i] = 1;
  }
  const a3 = upper(a2, t3, MIN_PEAK_CELLS);
  const level = new Uint8Array(N);
  for (let i = 0; i < N; i++) level[i] = a1[i]! + a2[i]! + a3[i]!;
  // ---- 1 ter. Passe « finition 4194 ». COLLINE : aucun massif (les collines lisses font le relief). MONTAGNE : les
  // corniches etroites rejoignent le niveau du dessus (la denivellation se concentre en une paroi), puis les petits
  // morceaux d'un niveau rejoignent le niveau du dessous (ni marche isolee, ni dent).
  if (!P.massifs) level.fill(0);
  if (P.terrasseMin > 0) {
    const voisins = (i: number): number[] => { const x = i % size; return [x + 1 < size ? i + 1 : -1, x > 0 ? i - 1 : -1, i + size < N ? i + size : -1, i >= size ? i - size : -1]; };
    /** Distance (cases, 4 voisines) de chaque case de niveau L a la plus proche case voisine qui verifie `source`. */
    const distance = (L: number, source: (j: number) => boolean): Int32Array => {
      const d = new Int32Array(N).fill(-1);
      const queue: number[] = [];
      for (let i = 0; i < N; i++) {
        if (!inMap[i] || level[i] !== L) continue;
        if (voisins(i).some((j) => j >= 0 && inMap[j] && source(j))) { d[i] = 1; queue.push(i); }
      }
      for (let h = 0; h < queue.length; h++) {
        const i = queue[h]!;
        for (const j of voisins(i)) if (j >= 0 && inMap[j] && level[j] === L && d[j]! < 0) { d[j] = d[i]! + 1; queue.push(j); }
      }
      return d;
    };
    for (const L of [2, 1, 2]) {
      const bas = distance(L, (j) => level[j]! < L);
      const haut = distance(L, (j) => level[j]! > L);
      for (let i = 0; i < N; i++) if (level[i] === L && bas[i]! > 0 && haut[i]! > 0 && bas[i]! + haut[i]! - 1 <= P.terrasseMin) level[i] = L + 1;
    }
    // Ni chaussee ni crete de moins de trois cases (constat, graine 5 : une chaussee d'une case entre deux falaises etait
    // le seul passage d'un detour ; un groupe s'y bloquait) : ouverture de chaque niveau (la partie mince descend d'un
    // niveau), puis fermeture (un canyon de moins de trois cases se comble). Deux tours.
    const un = discOffsets(1);
    for (let tour = 0; tour < 2; tour++) {
      for (let L = RELIEF_MAX_LEVEL; L >= 1; L--) {
        const mask = new Uint8Array(N);
        for (let i = 0; i < N; i++) if (inMap[i] && level[i]! >= L) mask[i] = 1;
        const ouvert = dilate(erode(mask, un, true), un);
        for (let i = 0; i < N; i++) if (mask[i] && !ouvert[i] && level[i] === L) level[i] = L - 1;
      }
      for (let L = 1; L <= RELIEF_MAX_LEVEL; L++) {
        const mask = new Uint8Array(N);
        for (let i = 0; i < N; i++) if (inMap[i] && level[i]! >= L) mask[i] = 1;
        const ferme = erode(dilate(mask, un), un, true);
        for (let i = 0; i < N; i++) if (!mask[i] && ferme[i] && allowed[i] && level[i] === L - 1) level[i] = L;
      }
    }
    for (let L = RELIEF_MAX_LEVEL; L >= 1; L--) {
      const mask = new Uint8Array(N);
      for (let i = 0; i < N; i++) if (inMap[i] && level[i] === L) mask[i] = 1;
      const { label, sizes } = components(mask);
      for (let i = 0; i < N; i++) if (mask[i] && sizes[label[i]!]! < P.morceauMin) level[i] = L - 1;
    }
  }

  // ---- 1 bis. ESSAI (`monde=cascade`) : PROMONTOIRE de la cascade. L'eau generee ne monte sur aucun relief, et aucune
  // falaise naturelle de deux niveaux n'est assez droite et degagee : le relief prepare donc le site. Au bord d'un
  // plateau (niveau 1 ou plus), face aux basses terres (au sud de preference : la falaise fait face a la camera de depart),
  // un bloc de CASCADE_WIDE x CASCADE_DEPTH cases monte au niveau 3 ; derriere lui, une marche de niveau 2 sur deux
  // rangs. Devant et sur les cotes : falaises (deux ou trois niveaux d'ecart) ; a l'arriere : deux rampes (3 vers 2,
  // 2 vers 1), posees plus bas avec les versants. La chute fait donc TROIS niveaux.
  const reserved = new Uint8Array(N);
  let cascade: ReliefCascadeSite | null = null;
  if (options.cascade) {
    const lv = (x: number, z: number): number => (x < 0 || z < 0 || x >= size || z >= size || !inMap[z * size + x] ? -1 : level[z * size + x]!);
    let bestScore = -Infinity;
    for (let i = 0; i < N; i++) {
      if (level[i]! < 1) continue;
      const x = i % size, z = (i - x) / size;
      const d = Math.hypot(x - half, z - half);
      if (d < CASCADE_NEAR || d > CASCADE_FAR) continue;
      for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
        if (lv(x + dx, z + dz) !== 0) continue;
        const tx = -dz, tz = dx;
        let ok = true;
        // Bord droit sur toute la largeur du bloc ; plateau de niveau 1 derriere (bloc, marche, marge) ; basses terres
        // libres devant (bassin, emissaire).
        for (let t = -CASCADE_HALF - 1; t <= CASCADE_HALF + 1 && ok; t++) if (lv(x + tx * t, z + tz * t) < 1 || lv(x + tx * t + dx, z + tz * t + dz) !== 0) ok = false;
        for (let k = 0; k <= CASCADE_DEPTH + 4 && ok; k++) for (let t = -CASCADE_HALF - 2; t <= CASCADE_HALF + 2 && ok; t++) if (lv(x - dx * k + tx * t, z - dz * k + tz * t) < 1) ok = false;
        for (let k = 1; k <= 12 && ok; k++) for (let t = -CASCADE_HALF - 3; t <= CASCADE_HALF + 3 && ok; t++) { const q = (z + dz * k + tz * t) * size + x + dx * k + tx * t; if (lv(x + dx * k + tx * t, z + dz * k + tz * t) !== 0 || !allowed[q]) ok = false; }
        if (!ok) continue;
        const score = (dz === 1 ? 30 : dz === 0 ? 12 : 0) - Math.abs(d - CASCADE_IDEAL) * 0.35 + hash2(seed + 901, x, z) * 2;
        if (score > bestScore) { bestScore = score; cascade = { x, z, dx, dz, level: 3, stream: CASCADE_DEPTH - 3 }; }
      }
    }
    if (!cascade && !P.massifs) {
      // COLLINE (passe « finition 4194 ») : aucun plateau ou poser le promontoire. Il est bati sur terrain plat : site
      // a la meme distance du camp, levre face au sud de preference, bloc de niveau 3, marche de niveau 2 sur deux
      // rangs et replat de niveau 1 sur trois rangs derriere (rampes 3 -> 2 -> 1, puis versant vers les basses terres).
      for (let i = 0; i < N; i++) {
        if (!allowed[i]) continue;
        const x = i % size, z = (i - x) / size;
        const d = Math.hypot(x - half, z - half);
        if (d < CASCADE_NEAR || d > CASCADE_FAR || (x + z) % 3 !== 0) continue;
        for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
          const tx = -dz, tz = dx;
          let ok = true;
          for (let k = -14; k <= CASCADE_DEPTH + 6 && ok; k++) {
            for (let t = -CASCADE_HALF - 4; t <= CASCADE_HALF + 4 && ok; t++) {
              const gx = x - dx * k + tx * t, gz = z - dz * k + tz * t;
              if (gx < 0 || gz < 0 || gx >= size || gz >= size || !inMap[gz * size + gx] || !allowed[gz * size + gx]) ok = false;
            }
          }
          if (!ok) continue;
          const score = (dz === 1 ? 30 : dz === 0 ? 12 : 0) - Math.abs(d - CASCADE_IDEAL) * 0.35 + hash2(seed + 901, x, z) * 2;
          if (score > bestScore) { bestScore = score; cascade = { x, z, dx, dz, level: 3, stream: CASCADE_DEPTH - 3 }; }
        }
      }
      if (cascade) {
        const { x, z, dx, dz } = cascade as ReliefCascadeSite;
        const tx = -dz, tz = dx;
        for (let k = CASCADE_DEPTH + 2; k < CASCADE_DEPTH + 5; k++) for (let t = -CASCADE_HALF - 1; t <= CASCADE_HALF + 1; t++) level[(z - dz * k + tz * t) * size + x - dx * k + tx * t] = 1;
      }
    }
    if (cascade) {
      const { x, z, dx, dz } = cascade;
      const tx = -dz, tz = dx;
      for (let k = 0; k < CASCADE_DEPTH + 2; k++) for (let t = -CASCADE_HALF; t <= CASCADE_HALF; t++) { const q = (z - dz * k + tz * t) * size + x - dx * k + tx * t; level[q] = k < CASCADE_DEPTH ? 3 : Math.max(2, level[q]!); }
      // Bassin et emissaire : aucune colline devant le promontoire.
      for (let k = -1; k <= 16; k++) for (let t = -CASCADE_HALF - 4; t <= CASCADE_HALF + 4; t++) { const gx = x + dx * k + tx * t, gz = z + dz * k + tz * t; if (gx >= 0 && gz >= 0 && gx < size && gz < size) reserved[gz * size + gx] = 1; }
    }
  }

  // ---- 2. Collines LISSES (config/terrainBumps.ts) : semis deterministe dans les basses terres, loin du camp, du bord
  // et des massifs. Aucune case de la grille ne change de niveau : la colline est une bosse ajoutee aux sommets.
  const hills: TerrainBumpHill[] = [];
  const bumpCells = new Uint8Array(N);
  {
    const taken = new Uint8Array(N);
    /** Emprise de la colline `hill`, avec HILL_MARGIN cases de marge : toute dans les basses terres libres (aucun massif,
     *  aucune autre colline, assez loin du camp) ? Rend ses cases, sinon null. `stride` > 1 : sondage grossier (une
     *  case sur `stride`), pour ecarter vite un site occupe. */
    const footprint = (hill: TerrainBumpHill, stride: number): number[] | null => {
      const big = { ...hill, r: hill.r + HILL_MARGIN };
      const reach = Math.ceil(big.r * BUMP_REACH);
      const out: number[] = [];
      for (let dz = -reach; dz <= reach; dz += stride) {
        for (let dx = -reach; dx <= reach; dx += stride) {
          if (dx * dx + dz * dz > reach * reach) continue;
          const x = hill.x + dx, z = hill.z + dz;
          if (bumpHillAt(big, x + 0.5, z + 0.5) <= 0) continue;
          const ix = x + half, iz = z + half;
          if (ix < 0 || iz < 0 || ix >= size || iz >= size) return null;
          const i = iz * size + ix;
          if (!inMap[i] || !allowed[i] || level[i]! > 0 || taken[i] || reserved[i] || Math.hypot(x, z) < START + HILL_CAMP_GAP) return null;
          out.push(i);
        }
      }
      return out;
    };
    const span = Math.ceil(radius / P.hillStep) + 1;
    for (let gz = -span; gz <= span; gz++) {
      for (let gx = -span; gx <= span; gx++) {
        if (hash2(seed + 571, gx, gz) > P.hillKeep) continue;
        const r0 = P.hillRadius[0] + (P.hillRadius[1] - P.hillRadius[0]) * hash2(seed + 577, gx, gz);
        // Jusqu'a six essais par site : la position tiree puis une position voisine, au rayon tire puis plus petit.
        for (let attempt = 0; attempt < 6; attempt++) {
          const shift = attempt < 3 ? 0 : 40;
          const cx = Math.round((gx + 0.5 + (hash2(seed + 573 + shift, gx, gz) - 0.5) * 0.7) * P.hillStep);
          const cz = Math.round((gz + 0.5 + (hash2(seed + 575 + shift, gx, gz) - 0.5) * 0.7) * P.hillStep);
          const r = r0 * [1, 0.88, 0.76][attempt % 3]!;
          if (r < P.hillRadius[0] * 0.8 || Math.hypot(cx, cz) + r > radius - RELIEF_EDGE_MARGIN) continue;
          const hill: TerrainBumpHill = {
            x: cx,
            z: cz,
            r: +r.toFixed(1),
            h: +(r * (P.hillSlope[0] + (P.hillSlope[1] - P.hillSlope[0]) * hash2(seed + 578, gx, gz))).toFixed(2),
            a: +(hash2(seed + 579, gx, gz) * Math.PI * 2).toFixed(3),
            e: +(0.9 + 0.4 * hash2(seed + 581, gx, gz)).toFixed(2),
            p: +(1.7 + 0.9 * hash2(seed + 583, gx, gz)).toFixed(2),
            l: hash2(seed + 585, gx, gz) < 0.55 ? +((hash2(seed + 587, gx, gz) < 0.5 ? -1 : 1) * (0.5 + 0.25 * hash2(seed + 589, gx, gz))).toFixed(2) : 0,
            s: seed + 600 + hills.length * 13,
          };
          if (!footprint(hill, 3)) continue;
          const inside = footprint(hill, 1);
          if (!inside) continue;
          hills.push(hill);
          for (const i of inside) {
            taken[i] = 1;
            if (bumpHillAt(hill, xOf(i) + 0.5, zOf(i) + 0.5) > HILL_CELL_MIN) bumpCells[i] = 1;
          }
          break;
        }
      }
    }
  }

  // ---- 3. Versants : sommets doux ou falaise.
  const maxA = new Int8Array(V * V);
  const minA = new Int8Array(V * V);
  const around = () => {
    maxA.fill(-1);
    minA.fill(99);
    for (let i = 0; i < N; i++) {
      if (!inMap[i]) continue;
      const x = i % size, z = (i - x) / size, b = z * V + x, L = level[i]!;
      for (const v of [b, b + 1, b + V, b + V + 1]) {
        if (L > maxA[v]!) maxA[v] = L;
        if (L < minA[v]!) minA[v] = L;
      }
    }
  };
  around();
  const gNoise = new Float32Array(V * V);
  const gentle = new Uint8Array(V * V);
  const locked = new Uint8Array(V * V);
  for (let v = 0; v < V * V; v++) {
    const vx = (v % V) - half, vz = Math.floor(v / V) - half;
    gNoise[v] = fbm(seed + 531, vx / GENTLE_SCALE, vz / GENTLE_SCALE);
    // Section d'escarpement : la falaise l'emporte plus souvent (seuil du « doux » abaisse).
    const inScarp = fbm(seed + 561, vx / SCARP_SCALE, vz / SCARP_SCALE) > P.scarpThreshold;
    gentle[v] = gNoise[v]! < (inScarp ? P.scarpGentle : P.gentle) ? 1 : 0;
  }
  // Promontoire de la cascade : rampes a l'arriere (du bloc a la marche, de la marche au plateau), sur la largeur du
  // bloc ; partout ailleurs sur son pourtour l'ecart est de deux ou trois niveaux : falaise d'office.
  if (cascade) {
    const { x, z, dx, dz } = cascade;
    const tx = -dz, tz = dx;
    /** Sommets de l'arete arriere de la rangee k (entre la rangee k et la rangee k + 1), sur la largeur du bloc. */
    const back = (k: number): number[] => {
      const out: number[] = [];
      for (let t = -CASCADE_HALF; t <= CASCADE_HALF; t++) {
        const cx = x - dx * k + tx * t, cz = z - dz * k + tz * t;
        const b = cz * V + cx;
        // Arete de la case (cx, cz) du cote oppose a la chute.
        const [p, q] = dx === 1 ? [b, b + V] : dx === -1 ? [b + 1, b + V + 1] : dz === 1 ? [b, b + 1] : [b + V, b + V + 1];
        out.push(p, q);
      }
      return out;
    };
    for (const v of [...back(CASCADE_DEPTH - 1), ...back(CASCADE_DEPTH + 1)]) { gentle[v] = 1; locked[v] = 1; }
  }
  const cornerLv = new Uint8Array(N * 4);
  const flat = new Int8Array(N);
  const passE = new Uint8Array(N);
  const passS = new Uint8Array(N);
  let entries: TerrainElevationCellDef[] = [];
  /** Sommet haut d'une pente : doux, et il ne raccorde que deux niveaux voisins (celui de la case et le suivant). */
  const high = (i: number, v: number) => (gentle[v] && maxA[v] === level[i]! + 1 && minA[v]! >= level[i]! ? 1 : 0);
  const lowAround = (i: number, b: number) => { const L = level[i]!; return maxA[b]! <= L && maxA[b + 1]! <= L && maxA[b + V]! <= L && maxA[b + V + 1]! <= L; };
  const shape = () => {
    for (let round = 0; round < 40; round++) {
      let changed = false;
      for (let i = 0; i < N; i++) {
        if (!inMap[i]) continue;
        const x = i % size, b = ((i - x) / size) * V + x;
        if (lowAround(i, b)) continue;
        const h0 = high(i, b), h1 = high(i, b + 1), h2 = high(i, b + V), h3 = high(i, b + V + 1);
        let p = -1, q = -1;
        if (h0 && h3 && !h1 && !h2) { p = b; q = b + V + 1; } else if (h1 && h2 && !h0 && !h3) { p = b + 1; q = b + V; }
        if (p < 0) continue;
        const pick = locked[p] && !locked[q] ? q : locked[q] && !locked[p] ? p : gNoise[p]! >= gNoise[q]! ? p : q;
        gentle[pick] = 0;
        locked[pick] = 0;
        changed = true;
      }
      if (!changed) break;
    }
    entries = [];
    for (let i = 0; i < N; i++) {
      if (!inMap[i]) continue;
      const x = i % size, b = ((i - x) / size) * V + x, L = level[i]!;
      if (lowAround(i, b)) {
        cornerLv[i * 4] = cornerLv[i * 4 + 1] = cornerLv[i * 4 + 2] = cornerLv[i * 4 + 3] = L;
        flat[i] = L;
        if (L > 0) entries.push({ x: xOf(i), z: zOf(i), level: L });
        continue;
      }
      const lv: [number, number, number, number] = [L + high(i, b), L + high(i, b + 1), L + high(i, b + V), L + high(i, b + V + 1)];
      let c = classifyCellFromCornerLevels(lv);
      if (c === null || c === 'saddle') {
        lv.fill(L);
        c = { level: L };
      }
      for (let k = 0; k < 4; k++) cornerLv[i * 4 + k] = lv[k]!;
      flat[i] = c.slope ? -1 : c.level;
      if (c.level > 0 || c.slope) entries.push(c.slope ? { x: xOf(i), z: zOf(i), level: c.level, slope: c.slope } : { x: xOf(i), z: zOf(i), level: c.level });
    }
    for (let i = 0; i < N; i++) {
      passE[i] = 0;
      passS[i] = 0;
      if (!inMap[i]) continue;
      const x = i % size;
      if (x + 1 < size && inMap[i + 1] && cornerLv[i * 4 + 1] === cornerLv[(i + 1) * 4] && cornerLv[i * 4 + 3] === cornerLv[(i + 1) * 4 + 2]) passE[i] = 1;
      if (i + size < N && inMap[i + size] && cornerLv[i * 4 + 2] === cornerLv[(i + size) * 4] && cornerLv[i * 4 + 3] === cornerLv[(i + size) * 4 + 1]) passS[i] = 1;
    }
  };
  const pass = (a: number, b: number): boolean => (b === a + 1 ? passE[a] === 1 : b === a - 1 ? passE[b] === 1 : b === a + size ? passS[a] === 1 : passS[b] === 1);
  /** Arete commune de deux cases voisines PROPRE : a ses deux sommets, seuls deux niveaux voisins se touchent (une
   *  pente peut s'y poser ; ailleurs trois niveaux se rencontrent et tout reste falaise). */
  const cleanEdge = (a: number, b: number): boolean => {
    const x = a % size, v = ((a - x) / size) * V + x;
    const [p, q] = b === a + 1 ? [v + 1, v + V + 1] : b === a - 1 ? [v, v + V] : b === a + size ? [v + V, v + V + 1] : [v, v + 1];
    return maxA[p]! - minA[p]! === 1 && maxA[q]! - minA[q]! === 1;
  };
  const nb4 = [0, 0, 0, 0];
  const neighbors4 = (i: number): number[] => { const x = i % size; nb4[0] = x + 1 < size ? i + 1 : -1; nb4[1] = x > 0 ? i - 1 : -1; nb4[2] = i + size < N ? i + size : -1; nb4[3] = i >= size ? i - size : -1; return nb4; };

  // ---- 4. Acces.
  let forcedAccesses = 0;
  let flattened = 0;
  let carved = 0;
  const force = (a: number, b: number) => {
    const H = Math.max(level[a]!, level[b]!);
    const mx = (xOf(a) + xOf(b)) / 2 + 0.5, mz = (zOf(a) + zOf(b)) / 2 + 0.5;
    for (let vz = Math.floor(mz - P.accessSpan); vz <= Math.ceil(mz + P.accessSpan); vz++) {
      for (let vx = Math.floor(mx - P.accessSpan); vx <= Math.ceil(mx + P.accessSpan); vx++) {
        if (Math.hypot(vx - mx, vz - mz) > P.accessSpan) continue;
        const ix = vx + half, iz = vz + half;
        if (ix < 0 || iz < 0 || ix >= V || iz >= V) continue;
        const v = iz * V + ix;
        if (maxA[v] === H && minA[v] === H - 1) { gentle[v] = 1; locked[v] = 1; }
      }
    }
    forcedAccesses++;
  };
  /** Corniche : les cases du niveau de `a` a moins de 2,6 cases de lui descendent (ou montent) d'un niveau vers celui
   *  de `b` : le bord de la region touche alors un niveau voisin, qu'une pente pourra raccorder. */
  const carve = (a: number, b: number) => {
    const L = level[a]!;
    const to = level[b]! < L ? L - 1 : L + 1;
    const ax = a % size, az = (a - ax) / size;
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (dx * dx + dz * dz > 6.8) continue;
        const x = ax + dx, z = az + dz;
        if (x < 0 || z < 0 || x >= size || z >= size) continue;
        const i = z * size + x;
        if (inMap[i] && level[i] === L) level[i] = to;
      }
    }
    carved++;
  };
  /** Aretes deja forcees (case x 4 + direction) : jamais reprises, la suivante est essayee au tour d'apres. */
  const tried = new Set<number>();
  const analyse = (): { plateaus: ReliefPlateau[]; deficits: [number, number][]; isolated: [number, number][]; stuck: [number, number][] } => {
    const region = new Int32Array(N);
    const queue = new Int32Array(N);
    let regions = 0;
    for (let s = 0; s < N; s++) {
      if (!inMap[s] || region[s]) continue;
      regions++;
      let tail = 0;
      queue[tail++] = s;
      region[s] = regions;
      for (let h = 0; h < tail; h++) {
        const i = queue[h]!;
        for (const j of neighbors4(i)) {
          if (j < 0 || !inMap[j] || region[j] || !pass(i, j)) continue;
          region[j] = regions;
          queue[tail++] = j;
        }
      }
    }
    const mainRegion = region[half * size + half]!;
    let top = 0;
    for (let i = 0; i < N; i++) if (level[i]! > top) top = level[i]!;
    const members: number[][] = [];
    for (let lv = 1; lv <= top; lv++) {
      const plat = new Uint8Array(N);
      for (let i = 0; i < N; i++) if (inMap[i] && level[i] === lv && flat[i] === lv) plat[i] = 1;
      const pl = components(plat);
      const list: number[][] = pl.sizes.map(() => []);
      for (let i = 0; i < N; i++) if (pl.label[i]) list[pl.label[i]!]!.push(i);
      members.push(...list.slice(1));
    }
    const deficits: [number, number][] = [];
    const ledges: [number, number][] = [];
    const plateaus: ReliefPlateau[] = [];
    for (const cells of members) {
      const L = level[cells[0]!]!;
      if (cells.length < MIN_ACCESS_CELLS) continue;
      let lowerSide = false;
      for (const p of cells) {
        for (const q of neighbors4(p)) if (q >= 0 && inMap[q] && level[q]! < L) { lowerSide = true; break; }
        if (lowerSide) break;
      }
      const other = (q: number) => (lowerSide ? level[q]! < L : level[q]! > L);
      let perimeter = 0;
      const edges = new Map<number, { p: number; q: number; dir: number }>();
      for (const p of cells) {
        neighbors4(p).forEach((q, dir) => {
          if (q < 0 || !inMap[q] || !other(q)) return;
          perimeter++;
          if (pass(p, q)) edges.set(p * 4 + dir, { p, q, dir });
        });
      }
      const seen = new Set<number>();
      const wide: ReliefAccess[] = [];
      const ends = (e: { p: number; dir: number }): [number, number] => {
        const x = e.p % size, b = ((e.p - x) / size) * V + x;
        return e.dir === 0 ? [b + 1, b + V + 1] : e.dir === 1 ? [b, b + V] : e.dir === 2 ? [b + V, b + V + 1] : [b, b + 1];
      };
      const midOf = (e: { p: number; dir: number }): [number, number] => {
        const x = xOf(e.p), z = zOf(e.p);
        return e.dir === 0 ? [x + 1, z + 0.5] : e.dir === 1 ? [x, z + 0.5] : e.dir === 2 ? [x + 0.5, z + 1] : [x + 0.5, z];
      };
      const byVertex = new Map<number, number[]>();
      for (const [k, e] of edges) for (const v of ends(e)) { const l = byVertex.get(v); if (l) l.push(k); else byVertex.set(v, [k]); }
      const minWidth = ACCESS_MIN_WIDTH;
      for (const [k0, e0] of edges) {
        if (seen.has(k0)) continue;
        const chain = [e0];
        const stack = [k0];
        seen.add(k0);
        while (stack.length > 0) {
          const e = edges.get(stack.pop()!)!;
          for (const v of ends(e)) for (const k of byVertex.get(v)!) if (!seen.has(k)) { seen.add(k); stack.push(k); chain.push(edges.get(k)!); }
        }
        const far = (from: [number, number]) => { let best = chain[0]!, d = -1; for (const e of chain) { const [mx, mz] = midOf(e); const dd = Math.hypot(mx - from[0], mz - from[1]); if (dd > d) { d = dd; best = e; } } return { e: best, d }; };
        const a = far(midOf(chain[0]!)).e;
        const { e: b, d: span } = far(midOf(a));
        const width = span + 1;
        if (width < minWidth) continue;
        const [ax, az] = midOf(a), [bx, bz] = midOf(b);
        const cmx = (ax + bx) / 2, cmz = (az + bz) / 2;
        let mid = chain[0]!, md = Infinity;
        for (const e of chain) { const [mx, mz] = midOf(e); const dd = Math.hypot(mx - cmx, mz - cmz); if (dd < md) { md = dd; mid = e; } }
        const [lo, hi] = lowerSide ? [mid.q, mid.p] : [mid.p, mid.q];
        wide.push({ lowX: xOf(lo), lowZ: zOf(lo), highX: xOf(hi), highZ: zOf(hi), width: +width.toFixed(1) });
      }
      let cx = 0, cz = 0;
      for (const i of cells) { cx += xOf(i); cz += zOf(i); }
      plateaus.push({ level: L, cells: cells.length, cx: cx / cells.length, cz: cz / cells.length, accesses: wide });
      if (perimeter === 0 || wide.length >= Math.max(1, Math.round(perimeter / P.accessPerPerimeter))) continue;
      // Arete a forcer : propre, vers le niveau voisin, pas encore essayee ; d'abord cote camp, puis loin des acces.
      // A defaut : arete ou tailler une corniche (plus petit ecart de niveau, cote camp).
      let best: [number, number] | null = null;
      let bestKey = -1;
      let bestScore = Infinity;
      let ledge: [number, number] | null = null;
      let ledgeScore = Infinity;
      for (const p of cells) {
        neighbors4(p).forEach((q, dir) => {
          if (q < 0 || !inMap[q] || !other(q)) return;
          const qx = xOf(q), qz = zOf(q);
          const score = (wide.length === 0 ? Math.hypot(qx, qz) : -Math.min(...wide.map((w) => Math.hypot(w.lowX - qx, w.lowZ - qz)))) + hash2(seed + 541, qx, qz) * 0.5;
          const gap = Math.abs(level[q]! - L);
          if (gap === 1 && cleanEdge(p, q)) {
            if (!tried.has(p * 4 + dir) && score < bestScore) { bestScore = score; best = [p, q]; bestKey = p * 4 + dir; }
          } else if (score + gap * 1000 < ledgeScore) { ledgeScore = score + gap * 1000; ledge = [p, q]; }
        });
      }
      if (best) { deficits.push(best); tried.add(bestKey); } else if (ledge && wide.length === 0) ledges.push(ledge);
    }
    // Regions isolees par des falaises : arete vers une region voisine d'un niveau d'ecart, la plus proche du camp ;
    // a defaut (falaises de deux niveaux ou plus tout autour), arete du plus petit ecart : corniche a tailler.
    const isolated = new Map<number, [number, number]>();
    const isoScore = new Map<number, number>();
    const stuck = new Map<number, [number, number]>();
    const stuckScore = new Map<number, number>();
    for (let i = 0; i < N; i++) {
      if (!inMap[i] || region[i] === mainRegion) continue;
      for (const j of neighbors4(i)) {
        if (j < 0 || !inMap[j] || region[j] === region[i]) continue;
        const gap = Math.abs(level[i]! - level[j]!);
        if (gap === 0) continue;
        const s = Math.hypot(xOf(j), zOf(j)) + hash2(seed + 547, xOf(j), zOf(j)) * 0.5;
        if (gap === 1 && cleanEdge(i, j)) {
          if (s < (isoScore.get(region[i]!) ?? Infinity)) { isoScore.set(region[i]!, s); isolated.set(region[i]!, [i, j]); }
        } else if (s + gap * 1000 < (stuckScore.get(region[i]!) ?? Infinity)) { stuckScore.set(region[i]!, s + gap * 1000); stuck.set(region[i]!, [i, j]); }
      }
    }
    for (const r of isolated.keys()) stuck.delete(r);
    return { plateaus, deficits, isolated: [...isolated.values()], stuck: [...stuck.values(), ...ledges] };
  };
  shape();
  let state = analyse();
  for (let round = 0; round < 40 && (state.deficits.length > 0 || state.isolated.length > 0 || state.stuck.length > 0); round++) {
    if (round < 34) {
      for (const [a, b] of [...state.deficits, ...state.isolated]) force(a, b);
      if (state.stuck.length > 0) {
        for (const [a, b] of state.stuck) carve(a, b);
        around();
      }
    } else {
      // Dernier recours : region encore isolee -> niveau de sa voisine.
      const regionOf = (start: number): number[] => {
        const out = [start];
        const seen = new Uint8Array(N);
        seen[start] = 1;
        for (let h = 0; h < out.length; h++) for (const j of neighbors4(out[h]!)) if (j >= 0 && inMap[j] && !seen[j] && pass(out[h]!, j)) { seen[j] = 1; out.push(j); }
        return out;
      };
      for (const [a, b] of [...state.isolated, ...state.stuck]) {
        const target = level[b]!;
        for (const i of regionOf(a)) level[i] = target;
        flattened++;
      }
      around();
    }
    shape();
    state = analyse();
  }
  const byLevel: number[] = [];
  for (let i = 0; i < N; i++) if (inMap[i]) byLevel[level[i]!] = (byLevel[level[i]!] ?? 0) + 1;
  return { level, flat, passE, passS, entries, plateaus: state.plateaus, share, forcedAccesses, flattened, unresolved: state.deficits.length + state.isolated.length + state.stuck.length, bumps: { hills, ...(options.version !== '4196' && options.caractere && options.caractere !== '4194' ? { rehausse: REHAUSSE } : {}) }, bumpCells, byLevel, carved, cascade };
}
