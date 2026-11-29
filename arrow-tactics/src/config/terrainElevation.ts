import { TILE, type ObstacleDef } from './constants';
import { cellKey } from './mapDef';
import { bumpLevelsAt, bumpMaxLevels, type TerrainBumpsDef } from './terrainBumps';

/**
 * Relief 2.5D du terrain (2026-10-28) : une ALTITUDE par case, jamais
 * d'empilement. Module pur (aucune dependance a Three.js ni au DOM) partage
 * par la simulation (falaises, voir computeCliffObstacles), le rendu
 * (hauteur de surface, faces de falaise, raycast) et l'editeur (pinceaux
 * Surelever / Abaisser, regles de pose). Pentes et coins ne se posent jamais
 * a la main : la sculpture les deduit des hauteurs logiques.
 *
 * Une case est soit PLATE au niveau `level` (0..TERRAIN_LEVEL_MAX), soit une
 * PENTE qui monte de `level` (bord bas) a `level + 1` (bord haut, du cote
 * `slope`). Deux cases voisines communiquent si leur arete commune a la meme
 * hauteur aux deux extremites ; sinon l'arete est une FALAISE,
 * infranchissable a pied (la ligne de tir, elle, reste 2D : voir
 * computeCliffObstacles).
 */

/**
 * HAUTEUR DU RELIEF (integration du chantier G84, 2026-11-27, decision d'Antoine) : un niveau vaut 2,2 fois sa hauteur
 * d'avant (TERRAIN_ELEVATION_STEP). Purement geometrique : les niveaux, les pentes, les falaises et les trajets ne
 * changent pas, seules les hauteurs monde sont multipliees ; meme valeur dans la page, le Worker de generation et les
 * tests Node. `?hauteur=1` ou `?hauteur=1.5` : anciennes amplitudes, pour comparer (panneau d'essai), lues UNE fois
 * dans l'adresse de la page.
 */
const DEFAULT_RELIEF_HEIGHT = 2.2;
const ESSAI_ADRESSE = ((): URLSearchParams | null => {
  try {
    return typeof location === 'undefined' ? null : new URLSearchParams(location.search);
  } catch {
    return null;
  }
})();
export const ESSAI_HAUTEUR_RELIEF = ((): number => {
  const v = Number(ESSAI_ADRESSE?.get('hauteur') ?? DEFAULT_RELIEF_HEIGHT);
  return Number.isFinite(v) && v >= 0.5 && v <= 4 ? v : DEFAULT_RELIEF_HEIGHT;
})();

/** Hauteur monde d'un niveau de relief. */
export const TERRAIN_ELEVATION_STEP = TILE * 0.5 * ESSAI_HAUTEUR_RELIEF;
export const TERRAIN_LEVEL_MIN = 0;
/** Niveau maximal : 6 depuis l'integration du chantier G84 (3 avant ; 6 sous `?essai` pendant la recherche). Le monde
 *  genere reste entre 0 et 3 ; la valeur regle la teinte des hauts plateaux (render/terrainCells.ts, reliefTint : au-dela
 *  de deux niveaux la teinte ne monte presque plus, comme dans la reference validee), la limite des pinceaux de
 *  l'editeur et les niveaux acceptes au chargement d'une carte. Constante : aucune lecture d'adresse. */
export const TERRAIN_LEVEL_MAX = 6;

/** Direction de MONTEE d'une pente. N = -Z (haut de l'ecran en vue de jeu),
 *  S = +Z, E = +X, W = -X. */
export type SlopeDirection = 'N' | 'E' | 'S' | 'W';

/** Les quatre directions, dans le sens horaire vu du dessus. */
export const SLOPE_DIRECTIONS: readonly SlopeDirection[] = ['N', 'E', 'S', 'W'];

export const SLOPE_DIRECTION_VECTORS: Readonly<Record<SlopeDirection, { dx: number; dz: number }>> = {
  N: { dx: 0, dz: -1 },
  E: { dx: 1, dz: 0 },
  S: { dx: 0, dz: 1 },
  W: { dx: -1, dz: 0 },
};

export const OPPOSITE_SLOPE_DIRECTION: Readonly<Record<SlopeDirection, SlopeDirection>> = { N: 'S', E: 'W', S: 'N', W: 'E' };

/** Pente de COIN : un seul coin de la case est haut (niveau + 1), les trois
 *  autres bas. 'SE' = coin haut au sud-est, etc. Raccorde deux pentes
 *  cardinales perpendiculaires (coin d'un plateau). */
export type CornerSlopeDirection = 'NE' | 'NW' | 'SE' | 'SW';
export const CORNER_SLOPE_DIRECTIONS: readonly CornerSlopeDirection[] = ['NE', 'SE', 'SW', 'NW'];

/** Pente de coin INTERIEURE (angle concave d'un plateau) : trois coins
 *  hauts, un seul coin BAS, qui donne son nom ('SEi' = coin sud-est bas).
 *  Produite par la sculpture (sculptRelief) au creux d'une forme en L : sans elle, la case
 *  a 3 coins hauts n'aurait aucune forme sans falaise. */
export type ConcaveCornerSlopeDirection = 'NEi' | 'NWi' | 'SEi' | 'SWi';
export const CONCAVE_CORNER_SLOPE_DIRECTIONS: readonly ConcaveCornerSlopeDirection[] = ['NEi', 'SEi', 'SWi', 'NWi'];

/** Forme d'une case inclinee : pente cardinale, pente de coin (un coin haut)
 *  ou pente de coin interieure (un coin bas). */
export type SlopeShape = SlopeDirection | CornerSlopeDirection | ConcaveCornerSlopeDirection;
export const SLOPE_SHAPES: readonly SlopeShape[] = [...SLOPE_DIRECTIONS, ...CORNER_SLOPE_DIRECTIONS, ...CONCAVE_CORNER_SLOPE_DIRECTIONS];

/** Pente de coin, exterieure (un coin haut) ou interieure (un coin bas). */
export type CornerShape = CornerSlopeDirection | ConcaveCornerSlopeDirection;

export function isCornerSlope(shape: SlopeShape | null | undefined): shape is CornerSlopeDirection {
  return shape === 'NE' || shape === 'NW' || shape === 'SE' || shape === 'SW';
}

export function isConcaveCornerSlope(shape: SlopeShape | null | undefined): shape is ConcaveCornerSlopeDirection {
  return shape === 'NEi' || shape === 'NWi' || shape === 'SEi' || shape === 'SWi';
}

/** Coin « different » d'une pente de coin (seul haut, ou seul bas) : 'NE'
 *  pour NE comme pour NEi. */
export function cornerOfShape(shape: CornerShape): CornerSlopeDirection {
  return shape.slice(0, 2) as CornerSlopeDirection;
}

/** Altitude d'une case dans MapDef.elevationCells. Sparse : une case absente
 *  est plate au niveau 0 ; une entree plate de niveau 0 n'est jamais
 *  ecrite. */
export interface TerrainElevationCellDef {
  x: number;
  z: number;
  /** Niveau plat, ou niveau du bord BAS d'une pente. */
  level: number;
  /** Present = pente montant de `level` a `level + 1` : cardinale (vers
   *  cette direction) ou de coin (seul ce coin est haut). */
  slope?: SlopeShape;
}

/** Hauteurs (monde) des 4 coins d'une case, dans l'ordre (x0,z0), (x1,z0),
 *  (x0,z1), (x1,z1) — x0 = x, x1 = x + 1 — soit NW, NE, SW, SE (N = -Z).
 *  SOURCE DE VERITE geometrique de toute case. */
export type CellCornerHeights = readonly [number, number, number, number];

const FLAT_ZERO: CellCornerHeights = [0, 0, 0, 0];

/** Hauteurs des coins (NW, NE, SW, SE) d'une case de niveau `level`,
 *  plate, en pente cardinale ou en pente de coin. ESSAI (passe « rivieres, relief et pieux ») : `low` et `high`,
 *  hauteurs des niveaux `level` et `level + 1` d'une carte dont les niveaux sont rehausses (TerrainHeightField). */
export function cornerHeightsOf(level: number, slope: SlopeShape | null | undefined, low = level * TERRAIN_ELEVATION_STEP, high = (level + 1) * TERRAIN_ELEVATION_STEP): CellCornerHeights {
  switch (slope) {
    case 'E':
      return [low, high, low, high];
    case 'W':
      return [high, low, high, low];
    case 'S':
      return [low, low, high, high];
    case 'N':
      return [high, high, low, low];
    case 'NW':
      return [high, low, low, low];
    case 'NE':
      return [low, high, low, low];
    case 'SW':
      return [low, low, high, low];
    case 'SE':
      return [low, low, low, high];
    case 'NWi':
      return [low, high, high, high];
    case 'NEi':
      return [high, low, high, high];
    case 'SWi':
      return [high, high, low, high];
    case 'SEi':
      return [high, high, high, low];
    default:
      return [low, low, low, low];
  }
}

/** Diagonale NW ↔ SE : case dont le coin « different » (seul haut ou seul
 *  bas) est NW ou SE ; toutes les autres formes utilisent NE ↔ SW. */
function usesNwSeDiagonal(slope: SlopeShape | null | undefined): boolean {
  return slope === 'NW' || slope === 'SE' || slope === 'NWi' || slope === 'SEi';
}

const CORNER_NAMES = ['NW', 'NE', 'SW', 'SE'] as const;

/**
 * Forme d'une case d'apres les NIVEAUX de ses 4 coins (NW, NE, SW, SE) :
 * plate, pente cardinale (deux coins hauts voisins), pente de coin (un coin
 * haut), pente de coin interieure (un coin bas). 'saddle' : deux coins hauts
 * en diagonale (aucune forme). null : ecart de plus d'un niveau. PRIMITIVE
 * UNIQUE de la sculpture de relief (sculptRelief) ; inverse de cornerHeightsOf.
 */
export function classifyCellFromCornerLevels(levels: readonly [number, number, number, number]): { level: number; slope?: SlopeShape } | 'saddle' | null {
  const min = Math.min(...levels);
  const max = Math.max(...levels);
  if (max === min) return { level: min };
  if (max - min > 1) return null;
  const high = levels.map((l, i) => (l === max ? i : -1)).filter((i) => i >= 0);
  if (high.length === 1) return { level: min, slope: CORNER_NAMES[high[0]!] as CornerSlopeDirection };
  if (high.length === 3) {
    const low = [0, 1, 2, 3].find((i) => levels[i] === min)!;
    return { level: min, slope: `${CORNER_NAMES[low]}i` as ConcaveCornerSlopeDirection };
  }
  const key = high.join('');
  const cardinal: Record<string, SlopeDirection> = { '01': 'N', '23': 'S', '02': 'W', '13': 'E' };
  return cardinal[key] ? { level: min, slope: cardinal[key] } : 'saddle';
}

/** Deux triangles d'une case, en indices de coins (0 NW, 1 NE, 2 SW, 3 SE).
 *  Diagonale NE ↔ SW par defaut ; NW ↔ SE pour une pente de coin dont le
 *  coin haut est NW ou SE, pour que la diagonale relie toujours le coin
 *  exterieur bas au coin interieur haut (les deux triangles portent la
 *  pente). Une case plate ou en pente cardinale est plane : la diagonale n'y
 *  change rien. SOURCE UNIQUE du mesh (render/terrainCells.ts, overlays) ET
 *  de la hauteur gameplay (heightAt) : la surface jouee est exactement la
 *  surface rendue. */
export type CellTriangles = readonly [readonly [number, number, number], readonly [number, number, number]];
const TRIANGLES_NE_SW: CellTriangles = [[0, 2, 1], [1, 2, 3]];
const TRIANGLES_NW_SE: CellTriangles = [[0, 2, 3], [0, 3, 1]];

export function cellTriangles(slope: SlopeShape | null | undefined): CellTriangles {
  return usesNwSeDiagonal(slope) ? TRIANGLES_NW_SE : TRIANGLES_NE_SW;
}

/** Hauteur au point (fx, fz) ∈ [0, 1]² d'une case aux coins `h`, sur SA
 *  triangulation (cellTriangles) : interpolation lineaire dans le triangle
 *  qui contient le point, jamais bilineaire. */
export function surfaceHeightInCell(h: CellCornerHeights, slope: SlopeShape | null | undefined, fx: number, fz: number): number {
  if (usesNwSeDiagonal(slope)) {
    // Diagonale NW (0,0) ↔ SE (1,1).
    return fz >= fx ? h[0] + (h[3] - h[2]) * fx + (h[2] - h[0]) * fz : h[0] + (h[1] - h[0]) * fx + (h[3] - h[1]) * fz;
  }
  // Diagonale NE (1,0) ↔ SW (0,1).
  return fx + fz <= 1 ? h[0] + (h[1] - h[0]) * fx + (h[2] - h[0]) * fz : h[3] + (h[2] - h[3]) * (1 - fx) + (h[1] - h[3]) * (1 - fz);
}

/** Indices (dans CellCornerHeights) des deux coins de l'arete d'une case du
 *  cote `dir`, ordonnes par coordonnee croissante le long de l'arete — la
 *  meme paire de coins physiques que l'arete opposee de la case voisine. */
export const EDGE_CORNERS: Readonly<Record<SlopeDirection, readonly [number, number]>> = {
  N: [0, 1],
  S: [2, 3],
  W: [0, 2],
  E: [1, 3],
};

/**
 * Champ de hauteur resolu d'une carte : lookup O(1) par case. Construit une
 * fois par carte (voir resolveMapHeightField) ; une carte sans relief donne
 * un champ vide dont toutes les requetes valent 0, au cout d'un test.
 */
export class TerrainHeightField {
  private readonly cells = new Map<string, TerrainElevationCellDef>();
  /** ESSAI (recherche, config/terrainBumps.ts) : collines lisses, hauteur continue ajoutee aux SOMMETS de la grille
   *  (le meme decalage pour les cases qui partagent un sommet : aretes et falaises inchangees). null : aucune. */
  private readonly bumps: TerrainBumpsDef | null;
  private readonly bumpMemo = new Map<number, number>();
  private readonly cornerMemo = new Map<number, CellCornerHeights>();
  /** ESSAI (passe « rivieres, relief et pieux », TerrainBumpsDef.rehausse) : hauteur supplementaire de chaque niveau, en
   *  pas de relief (grandes parois rehaussees). null : un pas par niveau, comme le jeu. Strictement croissante avec le
   *  niveau : deux aretes ont la meme hauteur si et seulement si leurs niveaux sont egaux (passages et falaises de la
   *  simulation inchanges, edgeMatches). */
  private readonly rehausse: readonly number[] | null;

  constructor(entries: readonly TerrainElevationCellDef[] | undefined, bumps: TerrainBumpsDef | null = null) {
    for (const e of entries ?? []) {
      if (e.level === 0 && !e.slope) continue;
      this.cells.set(cellKey(e.x, e.z), e);
    }
    this.bumps = bumps && bumps.hills.length > 0 ? bumps : null;
    this.rehausse = bumps?.rehausse && bumps.rehausse.some((v) => v !== 0) ? bumps.rehausse : null;
  }

  /** ESSAI : les niveaux de la carte sont rehausses (TerrainBumpsDef.rehausse). */
  get hasRehausse(): boolean {
    return this.rehausse !== null;
  }

  /** Hauteur (monde) du niveau `level` : `level` pas, plus la rehausse de la carte (ESSAI). */
  levelHeight(level: number): number {
    return (level + (this.rehausse?.[level] ?? 0)) * TERRAIN_ELEVATION_STEP;
  }

  /** Coins d'une case (sans les collines lisses), niveaux rehausses compris. */
  private coins(level: number, slope: SlopeShape | null | undefined): CellCornerHeights {
    return this.rehausse ? cornerHeightsOf(level, slope, this.levelHeight(level), this.levelHeight(level + 1)) : cornerHeightsOf(level, slope);
  }

  /** Aucun relief : toutes les hauteurs valent 0. */
  get isFlat(): boolean {
    return this.cells.size === 0 && !this.bumps;
  }

  /** ESSAI : la carte porte des collines lisses. */
  get hasBumps(): boolean {
    return this.bumps !== null;
  }

  /** Majorant de l'altitude de la surface (depart de la marche du pointage, render/terrainSurface.ts). */
  get maxHeight(): number {
    return (TERRAIN_LEVEL_MAX + (this.rehausse ? Math.max(0, ...this.rehausse) : 0) + (this.bumps ? bumpMaxLevels(this.bumps) : 0)) * TERRAIN_ELEVATION_STEP;
  }

  /** ESSAI : hauteur (monde) de la bosse au sommet de grille (vx, vz) ; 0 sans collines lisses. */
  bumpAt(vx: number, vz: number): number {
    if (!this.bumps) return 0;
    const key = (vx + 4096) * 8192 + (vz + 4096);
    let b = this.bumpMemo.get(key);
    if (b === undefined) {
      b = bumpLevelsAt(this.bumps, vx, vz) * TERRAIN_ELEVATION_STEP;
      this.bumpMemo.set(key, b);
    }
    return b;
  }

  /** ESSAI : ecart (monde) entre la plus haute et la plus basse bosse aux sommets du rectangle (emprise d'un
   *  batiment) ; 0 sans collines lisses. */
  bumpSpanOver(minX: number, maxX: number, minZ: number, maxZ: number): number {
    if (!this.bumps) return 0;
    let lo = Infinity, hi = -Infinity;
    for (let vz = Math.floor(minZ); vz <= Math.ceil(maxZ); vz++) {
      for (let vx = Math.floor(minX); vx <= Math.ceil(maxX); vx++) {
        const b = this.bumpAt(vx, vz);
        if (b < lo) lo = b;
        if (b > hi) hi = b;
      }
    }
    return hi - lo;
  }

  entryAt(cx: number, cz: number): TerrainElevationCellDef | undefined {
    return this.cells.get(cellKey(cx, cz));
  }

  /** Niveau de la case (bord bas pour une pente). */
  levelAt(cx: number, cz: number): number {
    return this.entryAt(cx, cz)?.level ?? 0;
  }

  slopeAt(cx: number, cz: number): SlopeShape | null {
    return this.entryAt(cx, cz)?.slope ?? null;
  }

  /** Hauteurs des coins selon la seule grille de niveaux (sans les collines lisses) : sculpture de l'editeur. */
  latticeCornerHeights(cx: number, cz: number): CellCornerHeights {
    const e = this.entryAt(cx, cz);
    return e ? cornerHeightsOf(e.level, e.slope) : FLAT_ZERO;
  }

  cornerHeights(cx: number, cz: number): CellCornerHeights {
    const e = this.entryAt(cx, cz);
    const base = e ? this.coins(e.level, e.slope) : FLAT_ZERO;
    if (!this.bumps) return base;
    const key = (cx + 4096) * 8192 + (cz + 4096);
    const known = this.cornerMemo.get(key);
    if (known) return known;
    const b0 = this.bumpAt(cx, cz), b1 = this.bumpAt(cx + 1, cz), b2 = this.bumpAt(cx, cz + 1), b3 = this.bumpAt(cx + 1, cz + 1);
    const out: CellCornerHeights = b0 === 0 && b1 === 0 && b2 === 0 && b3 === 0 ? base : [base[0] + b0, base[1] + b1, base[2] + b2, base[3] + b3];
    this.cornerMemo.set(key, out);
    return out;
  }

  /** Hauteur de la surface au point (x, z), exactement celle du mesh :
   *  meme triangulation (surfaceHeightInCell). Constante sur une case
   *  plate, lineaire sur une pente cardinale, sur deux plans pour une pente
   *  de coin. Case absente (trou) : 0. */
  heightAt(x: number, z: number): number {
    if (this.cells.size === 0 && !this.bumps) return 0;
    const cx = Math.floor(x);
    const cz = Math.floor(z);
    const e = this.entryAt(cx, cz);
    if (this.bumps) {
      // Collines lisses : la case n'est plus forcement plane, meme « plate » ; toujours sa triangulation.
      const h = this.cornerHeights(cx, cz);
      return h[0] === h[1] && h[0] === h[2] && h[0] === h[3] ? h[0] : surfaceHeightInCell(h, e?.slope, x - cx, z - cz);
    }
    if (!e) return 0;
    if (!e.slope) return this.rehausse ? this.levelHeight(e.level) : e.level * TERRAIN_ELEVATION_STEP;
    return surfaceHeightInCell(this.coins(e.level, e.slope), e.slope, x - cx, z - cz);
  }

  /** Profil de l'arete commune entre la case (cx, cz) et sa voisine du cote
   *  `dir` : hauteurs de CETTE case puis de la voisine aux deux extremites
   *  de l'arete, ordonnees par coordonnee croissante le long de l'arete.
   *  SOURCE UNIQUE de la continuite du terrain (rendu des flancs,
   *  falaises de la simulation, pathfinding, regles de l'editeur) : aucun
   *  cas particulier « cote de pente », tout decoule des coins. */
  edgeProfile(cx: number, cz: number, dir: SlopeDirection): { own: [number, number]; other: [number, number] } {
    const v = SLOPE_DIRECTION_VECTORS[dir];
    const own = this.cornerHeights(cx, cz);
    const other = this.cornerHeights(cx + v.dx, cz + v.dz);
    const [a0, a1] = EDGE_CORNERS[dir];
    const [b0, b1] = EDGE_CORNERS[OPPOSITE_SLOPE_DIRECTION[dir]];
    return { own: [own[a0]!, own[a1]!], other: [other[b0]!, other[b1]!] };
  }

  /** Vrai si l'arete commune entre la case (cx, cz) et sa voisine du cote
   *  `dir` a la meme hauteur aux deux extremites (passage a pied) : plat ↔
   *  plat au meme niveau, haut / bas d'une pente ↔ plateau, deux pentes
   *  paralleles cote a cote… */
  edgeMatches(cx: number, cz: number, dir: SlopeDirection): boolean {
    const { own, other } = this.edgeProfile(cx, cz, dir);
    return own[0] === other[0] && own[1] === other[1];
  }

  /** Niveau commun si TOUTES les cases couvertes par le rectangle sont
   *  plates au meme niveau (emprise d'un batiment), sinon null. */
  flatLevelOver(minX: number, maxX: number, minZ: number, maxZ: number): number | null {
    let level: number | null = null;
    for (let cz = Math.floor(minZ); cz < maxZ; cz++) {
      for (let cx = Math.floor(minX); cx < maxX; cx++) {
        const e = this.entryAt(cx, cz);
        if (e?.slope) return null;
        const l = e?.level ?? 0;
        if (level === null) level = l;
        else if (level !== l) return null;
      }
    }
    return level ?? 0;
  }
}

export const FLAT_TERRAIN = new TerrainHeightField(undefined);

const fieldCache = new WeakMap<object, TerrainHeightField>();

/** Champ de hauteur d'une carte, mis en cache par reference du tableau
 *  `elevationCells` (une carte sans relief rend FLAT_TERRAIN). ESSAI : avec ses collines lisses
 *  (`elevationBumps`, config/terrainBumps.ts), qui accompagnent toujours le meme tableau. */
export function resolveMapHeightField(map: { elevationCells?: readonly TerrainElevationCellDef[]; elevationBumps?: TerrainBumpsDef }): TerrainHeightField {
  const entries = map.elevationCells;
  const bumps = map.elevationBumps && map.elevationBumps.hills.length > 0 ? map.elevationBumps : null;
  if ((!entries || entries.length === 0) && !bumps) return FLAT_TERRAIN;
  const owner: object = entries && entries.length > 0 ? entries : bumps!;
  let field = fieldCache.get(owner);
  if (!field) {
    field = new TerrainHeightField(entries, bumps);
    fieldCache.set(owner, field);
  }
  return field;
}

/** Tailles des pinceaux de relief : 1×1 (une case logique) ou 4×4 (coeur
 *  logique 2×2 et couronne de transitions). */
export type ReliefBrushSize = 1 | 4;
export const RELIEF_BRUSH_SIZES: readonly ReliefBrushSize[] = [1, 4];

/** Cote du coeur LOGIQUE d'un pinceau (cases dont la hauteur voulue
 *  change) : 1 pour le 1×1, 2 pour le 4×4. */
export function reliefBrushCoreSide(size: ReliefBrushSize): number {
  return size === 1 ? 1 : size - 2;
}

/** Case nord-ouest du coeur d'un pinceau pose pres de (x, z) : coeur pair
 *  centre sur l'intersection de grille la plus proche, coeur impair sur la
 *  case sous le curseur. */
export function reliefBrushOrigin(size: ReliefBrushSize, x: number, z: number): { x: number; z: number } {
  const side = reliefBrushCoreSide(size);
  if (side % 2 === 0) return { x: Math.round(x) - side / 2, z: Math.round(z) - side / 2 };
  return { x: Math.floor(x) - (side - 1) / 2, z: Math.floor(z) - (side - 1) / 2 };
}

/** Cases (cle "x,z") du coeur logique d'un pinceau dont la case nord-ouest
 *  est (originX, originZ). */
export function reliefBrushCore(size: ReliefBrushSize, originX: number, originZ: number): string[] {
  const side = reliefBrushCoreSide(size);
  const keys: string[] = [];
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) keys.push(cellKey(originX + i, originZ + j));
  return keys;
}

/** Sens d'une sculpture de relief : +1 (Surelever) ou -1 (Abaisser). */
export type ReliefDelta = 1 | -1;

/**
 * Hauteurs LOGIQUES des cases (pinceaux Surelever / Abaisser), en niveaux,
 * cle "x,z" de la case ; case absente = 0. SOURCE DE VERITE de la
 * sculpture : le designer ajoute ou retire des couches a des cases, le rendu
 * canonique (renderReliefLogic) en deduit plateaux, pentes et coins.
 */
export type ReliefLogic = ReadonlyMap<string, number>;

/** Sommets (dx, dz) d'une case dans l'ordre des coins NW, NE, SW, SE. */
const CORNER_VERTEX_OFFSETS = [[0, 0], [1, 0], [0, 1], [1, 1]] as const;
const NEIGHBOR_OFFSETS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

const parseKey = (key: string): [number, number] => key.split(',').map(Number) as [number, number];
const byZThenX = (a: string, b: string): number => { const [ax, az] = parseKey(a); const [bx, bz] = parseKey(b); return az - bz || ax - bx; };
const cornerLevelsOf = (field: TerrainHeightField, cx: number, cz: number): number[] => field.latticeCornerHeights(cx, cz).map((h) => Math.round(h / TERRAIN_ELEVATION_STEP));

/** Hauteur logique deduite d'un relief existant (carte sans donnee
 *  logique, ou case sans entree enregistree) : le niveau d'une case plate,
 *  le bas d'une pente (une transition appartient d'abord a la region basse,
 *  comme au pied d'une butte). Un relief produit par la sculpture se redonne
 *  ainsi lui-meme, sauf exceptions enregistrees (MapDef.reliefLogic). */
export function deriveReliefLogic(field: TerrainHeightField, cells: readonly { x: number; z: number }[]): Map<string, number> {
  const logic = new Map<string, number>();
  if (field.isFlat) return logic;
  for (const c of cells) {
    const level = Math.min(...cornerLevelsOf(field, c.x, c.z));
    if (level > 0) logic.set(cellKey(c.x, c.z), level);
  }
  return logic;
}

/** Surface canonique d'un champ logique (voir renderReliefLogic). */
export interface RenderedRelief {
  /** Hauteur reelle (niveaux) du sommet (vx, vz). */
  vertexLevel(vx: number, vz: number): number;
  /** Cases (cles) dont une liaison diagonale (selle) a ete comblee. */
  saddles: ReadonlySet<string>;
}

/**
 * RENDU CANONIQUE de la sculpture : surface ne dependant QUE des hauteurs
 * logiques des cases `logic` et des cases existantes `cells` (jamais de
 * l'historique des traits).
 *
 * 1. Regions : cases voisines (4-connexite) de meme hauteur logique. Une
 *    region qui touche le vide (bord de carte, trou) est de profondeur 0 ;
 *    une region enclavee a la profondeur de sa voisine la plus proche du
 *    vide, plus un. Priorite d'une region : profondeur, puis hauteur.
 * 2. Chaque sommet prend la hauteur de la case la plus prioritaire qui le
 *    touche : une region enclavee garde son plat jusqu'a son bord, les
 *    transitions vont dans la region qui l'entoure — une butte dans la
 *    plaine (pentes au pied), un creux dans un plateau (pentes sur le
 *    pourtour) ; a egalite (deux regions qui touchent le bord), la plus
 *    haute garde son plat.
 * 3. Une case a plus d'un niveau d'ecart rapproche ses sommets les moins
 *    prioritaires du sommet le plus prioritaire (deux anneaux autour d'un
 *    sommet 2 pose sur du 0, ou d'un creux de deux niveaux) ; une selle
 *    (deux coins opposes de meme hauteur, l'autre paire differente) aligne
 *    la paire la moins prioritaire sur l'autre : liaison diagonale comblee,
 *    entre buttes comme entre creux.
 *
 * Le vide n'impose rien : un plateau colle au bord se termine par la face
 * verticale du bord. Pur et deterministe (ordre trie).
 */
export function renderReliefLogic(logic: ReliefLogic, cells: readonly { x: number; z: number }[]): RenderedRelief {
  const present = new Set(cells.map((c) => cellKey(c.x, c.z)));
  const levelOf = (key: string): number => logic.get(key) ?? 0;
  const sorted = [...cells].sort((a, b) => a.z - b.z || a.x - b.x);
  // 1. Regions (4-connexite, meme hauteur) et profondeur depuis le vide.
  const region = new Map<string, number>();
  const regionTouchesVoid: boolean[] = [];
  const regionNeighbors: Set<number>[] = [];
  for (const c of sorted) {
    const start = cellKey(c.x, c.z);
    if (region.has(start)) continue;
    const id = regionTouchesVoid.length;
    regionTouchesVoid.push(false);
    regionNeighbors.push(new Set());
    const level = levelOf(start);
    const stack = [start];
    region.set(start, id);
    while (stack.length > 0) {
      const [x, z] = parseKey(stack.pop()!);
      for (const [dx, dz] of NEIGHBOR_OFFSETS) {
        const key = cellKey(x + dx, z + dz);
        if (!present.has(key)) { regionTouchesVoid[id] = true; continue; }
        if (region.has(key) || levelOf(key) !== level) continue;
        region.set(key, id);
        stack.push(key);
      }
    }
  }
  for (const c of sorted) {
    const id = region.get(cellKey(c.x, c.z))!;
    for (const [dx, dz] of NEIGHBOR_OFFSETS) {
      const other = region.get(cellKey(c.x + dx, c.z + dz));
      if (other !== undefined && other !== id) regionNeighbors[id]!.add(other);
    }
  }
  const depth: number[] = regionTouchesVoid.map((v) => (v ? 0 : Infinity));
  const queue = depth.map((d, i) => (d === 0 ? i : -1)).filter((i) => i >= 0);
  for (let q = 0; q < queue.length; q++) {
    const id = queue[q]!;
    for (const n of [...regionNeighbors[id]!].sort((a, b) => a - b)) {
      if (depth[n] !== Infinity) continue;
      depth[n] = depth[id]! + 1;
      queue.push(n);
    }
  }
  const rankOf = (key: string): number => {
    const d = depth[region.get(key)!]!;
    return (d === Infinity ? 0 : d) * (TERRAIN_LEVEL_MAX + 1) + levelOf(key);
  };
  // 2. Hauteur de chaque sommet : la case la plus prioritaire qui le touche.
  const vertexLevel = new Map<string, number>();
  const vertexRank = new Map<string, number>();
  for (const c of sorted) {
    const key = cellKey(c.x, c.z);
    const rank = rankOf(key);
    for (const [dx, dz] of CORNER_VERTEX_OFFSETS) {
      const v = cellKey(c.x + dx, c.z + dz);
      if ((vertexRank.get(v) ?? -1) >= rank) continue;
      vertexRank.set(v, rank);
      vertexLevel.set(v, levelOf(key));
    }
  }
  // 3. Ecarts de plus d'un niveau et selles, jusqu'a stabilite.
  const saddles = new Set<string>();
  const set = (v: string, level: number, rank: number): boolean => {
    if (vertexLevel.get(v) === level) return false;
    vertexLevel.set(v, level);
    vertexRank.set(v, rank);
    return true;
  };
  for (let pass = 0; pass < 64; pass++) {
    let changed = false;
    for (const c of sorted) {
      const vs = CORNER_VERTEX_OFFSETS.map(([dx, dz]) => cellKey(c.x + dx, c.z + dz));
      const h = vs.map((v) => vertexLevel.get(v) ?? 0);
      const r = vs.map((v) => vertexRank.get(v) ?? 0);
      const min = Math.min(...h);
      const max = Math.max(...h);
      const top = Math.max(...r);
      const anchor = h[r.indexOf(top)]!;
      if (max - min > 1) {
        // Sommets moins prioritaires ramenes a un niveau de l'ancre ; si
        // cela ne suffit pas (ancres en conflit), les plus bas remontent.
        let moved = false;
        vs.forEach((v, i) => {
          if (r[i]! >= top) return;
          const next = Math.min(anchor + 1, Math.max(anchor - 1, h[i]!));
          if (next !== h[i]) moved = set(v, next, top - 0.5) || moved;
        });
        if (!moved) vs.forEach((v, i) => { if (h[i]! < max - 1) moved = set(v, max - 1, r[i]!) || moved; });
        changed = moved || changed;
        continue;
      }
      if (classifyCellFromCornerLevels(h as [number, number, number, number]) !== 'saddle') continue;
      // Selle : paires diagonales NW-SE (0, 3) et NE-SW (1, 2).
      const rankA = Math.max(r[0]!, r[3]!);
      const rankB = Math.max(r[1]!, r[2]!);
      const [winners, losers] = rankA > rankB ? [[0, 3], [1, 2]] : rankB > rankA ? [[1, 2], [0, 3]] : h[0]! > h[1]! ? [[0, 3], [1, 2]] : [[1, 2], [0, 3]];
      const level = h[winners[0]!]!;
      const rank = Math.max(r[winners[0]!]!, r[winners[1]!]!) - 0.5;
      for (const i of losers) changed = set(vs[i]!, level, rank) || changed;
      saddles.add(cellKey(c.x, c.z));
    }
    if (!changed) break;
  }
  return { vertexLevel: (vx, vz) => vertexLevel.get(cellKey(vx, vz)) ?? 0, saddles };
}

/** Resultat d'une sculpture (voir sculptRelief). */
export interface ReliefSculpt {
  /** Champ logique apres le trait. */
  logic: Map<string, number>;
  /** Vrai si le champ logique change (faux : tout le coeur est a la limite). */
  logicChanged: boolean;
  /** Nouvelle definition de chaque case dont la surface change, triees par
   *  z puis x. */
  cells: TerrainElevationCellDef[];
  /** Cases (cles "x,z") de `cells` comblees par une liaison diagonale. */
  bridged: string[];
  /** Premiere case qui devrait changer mais ne le peut pas (case
   *  verrouillee), ou null. Le vide (hors carte, trou) n'est jamais une
   *  contrainte. */
  blocked: { x: number; z: number; reason: 'locked' } | null;
}

/** Ce que la sculpture lit de la carte. */
export interface ReliefSculptContext {
  /** Champ logique et surface canonique au DEBUT du trait. */
  logic: ReliefLogic;
  rendered: RenderedRelief;
  /** Relief enregistre au debut du trait. */
  field: TerrainHeightField;
  /** Cases existantes de la carte. */
  cells: readonly { x: number; z: number }[];
  hasCell: (cx: number, cz: number) => boolean;
  isLocked: (cx: number, cz: number) => boolean;
}

/**
 * SCULPTURE (pinceaux Surelever +1 / Abaisser -1, 1×1 et 4×4) : un seul
 * moteur. Chaque case `painted` (cles "x,z" ; seules les cases existantes
 * comptent, le vide est ignore) gagne ou perd UNE couche logique par rapport au debut du trait
 * (borne TERRAIN_LEVEL_MIN..MAX) ; la surface est le rendu canonique du
 * nouveau champ (renderReliefLogic). Seules les cases dont ce rendu change
 * sont recalculees (une falaise ancienne a distance n'est jamais touchee) ;
 * chacune doit etre libre (`isLocked` faux). Le vide (hors carte, trou)
 * n'impose rien : un relief s'y arrete par une face verticale, sans
 * transition ni donnee dans le vide. Reversible : le
 * trait inverse sur les memes cases redonne le meme champ logique, donc le
 * meme terrain.
 */
export function sculptRelief(ctx: ReliefSculptContext, painted: ReadonlySet<string>, delta: ReliefDelta): ReliefSculpt {
  const logic = new Map(ctx.logic);
  let logicChanged = false;
  for (const key of [...painted].sort(byZThenX)) {
    const [cx, cz] = parseKey(key);
    if (!ctx.hasCell(cx, cz)) continue;
    const before = ctx.logic.get(key) ?? 0;
    const after = Math.min(TERRAIN_LEVEL_MAX, Math.max(TERRAIN_LEVEL_MIN, before + delta));
    if (after === before) continue;
    logicChanged = true;
    if (after === 0) logic.delete(key);
    else logic.set(key, after);
  }
  if (!logicChanged) return { logic, logicChanged, cells: [], bridged: [], blocked: null };
  const rendered = renderReliefLogic(logic, ctx.cells);
  const cells: TerrainElevationCellDef[] = [];
  let blocked: ReliefSculpt['blocked'] = null;
  for (const c of [...ctx.cells].sort((a, b) => a.z - b.z || a.x - b.x)) {
    const corners = CORNER_VERTEX_OFFSETS.map(([dx, dz]) => rendered.vertexLevel(c.x + dx, c.z + dz));
    const previous = CORNER_VERTEX_OFFSETS.map(([dx, dz]) => ctx.rendered.vertexLevel(c.x + dx, c.z + dz));
    if (corners.every((l, i) => l === previous[i])) continue;
    const shape = classifyCellFromCornerLevels(corners as [number, number, number, number]);
    if (!shape || shape === 'saddle') continue;
    const stored = ctx.field.entryAt(c.x, c.z);
    if ((stored?.level ?? 0) === shape.level && (stored?.slope ?? undefined) === shape.slope) continue;
    if (ctx.isLocked(c.x, c.z)) blocked ??= { x: c.x, z: c.z, reason: 'locked' };
    cells.push({ x: c.x, z: c.z, ...shape });
  }
  const output = new Set(cells.map((c) => cellKey(c.x, c.z)));
  return { logic, logicChanged, cells, bridged: [...rendered.saddles].filter((key) => output.has(key)).sort(byZThenX), blocked };
}

/** Seuil de blocage d'un flanc, en FRACTION DE NIVEAU (valide
 *  provisoirement par Antoine) : deux profils d'arete incompatibles ne
 *  bloquent la COLLISION que la ou leur ecart de hauteur atteint un quart
 *  de niveau. Le long du flanc d'une pente posee contre un plat, l'ecart
 *  croit de 0 (pied) a un niveau (sommet) : la falaise de collision commence
 *  au quart de l'arete, aucun mur invisible au coin d'entree de la rampe.
 *  Le pathfinding, lui, bloque toujours l'arete entiere. */
export const SLOPE_SIDE_BLOCK_THRESHOLD = 0.25;

/** SLOPE_SIDE_BLOCK_THRESHOLD en hauteur monde. */
export const CLIFF_GAP_TOLERANCE = TERRAIN_ELEVATION_STEP * SLOPE_SIDE_BLOCK_THRESHOLD;

/** Demi-epaisseur (cases) d'un obstacle de falaise, centre sur l'arete :
 *  NULLE, la falaise est un segment. Une pente d'une case de large garde
 *  ainsi toute sa largeur (1 case) — exactement le diametre d'un Fantassin
 *  (rayon 0,5) ; la moindre epaisseur le bloquait a l'entree. La collision
 *  cercle / segment reste exacte (resolveObstacleCollisions). */
export const CLIFF_HALF_THICKNESS = 0;

/**
 * Falaises de la carte, en obstacles synthetiques SANS EPAISSEUR sur chaque
 * arete dont les profils ne se raccordent pas (edgeMatches faux) entre deux
 * cases EXISTANTES (une case absente est deja un obstacle de vide, voir
 * World.setMap). Le segment couvre la partie de l'arete ou l'ecart de
 * hauteur atteint CLIFF_GAP_TOLERANCE (l'ecart est lineaire le long de
 * l'arete : rien a retirer entre deux plats, le quart bas retire au pied
 * d'un flanc de pente). Les segments alignes et contigus sont fusionnes.
 * `terrainCliff` : la grille A* les lit comme des aretes bloquees, pas comme
 * des cases (voir sim/pathfinding.ts) ; `blocksShots: false` : la ligne de
 * tir reste 2D. Ordre deterministe (lignes et segments tries).
 */
export function computeCliffObstacles(field: TerrainHeightField, hasCell: (cx: number, cz: number) => boolean, cells: readonly { x: number; z: number }[]): ObstacleDef[] {
  if (field.isFlat) return [];
  // Aretes verticales (ligne x = cx + 1, entre (cx, cz) et (cx + 1, cz)) et
  // horizontales (ligne z = cz + 1), regroupees par ligne en intervalles
  // [debut, fin] le long de la ligne.
  const vertical = new Map<number, [number, number][]>();
  const horizontal = new Map<number, [number, number][]>();
  const add = (lines: Map<number, [number, number][]>, line: number, start: number, profile: { own: [number, number]; other: [number, number] }) => {
    for (const [t0, t1] of cliffSpans(profile.own[0] - profile.other[0], profile.own[1] - profile.other[1])) {
      lines.set(line, [...(lines.get(line) ?? []), [start + t0, start + t1]]);
    }
  };
  for (const c of cells) {
    if (hasCell(c.x + 1, c.z) && !field.edgeMatches(c.x, c.z, 'E')) add(vertical, c.x + 1, c.z, field.edgeProfile(c.x, c.z, 'E'));
    if (hasCell(c.x, c.z + 1) && !field.edgeMatches(c.x, c.z, 'S')) add(horizontal, c.z + 1, c.x, field.edgeProfile(c.x, c.z, 'S'));
  }
  const obstacles: ObstacleDef[] = [];
  const thickness = CLIFF_HALF_THICKNESS * 2;
  const runs = (spans: [number, number][]): [number, number][] => {
    const sorted = [...spans].sort((a, b) => a[0] - b[0]);
    const out: [number, number][] = [];
    for (const [from, to] of sorted) {
      const last = out[out.length - 1];
      if (last && last[1] === from) last[1] = to;
      else out.push([from, to]);
    }
    return out;
  };
  for (const line of [...vertical.keys()].sort((a, b) => a - b)) {
    for (const [from, to] of runs(vertical.get(line)!)) {
      obstacles.push({ kind: 'rock', terrainCliff: true, blocksShots: false, x: line, z: (from + to) / 2, tilesX: thickness, tilesZ: to - from });
    }
  }
  for (const line of [...horizontal.keys()].sort((a, b) => a - b)) {
    for (const [from, to] of runs(horizontal.get(line)!)) {
      obstacles.push({ kind: 'rock', terrainCliff: true, blocksShots: false, x: (from + to) / 2, z: line, tilesX: to - from, tilesZ: thickness });
    }
  }
  return obstacles;
}

/** Parties [t0, t1] de [0, 1] le long d'une arete ou l'ecart de hauteur,
 *  lineaire de d0 (debut) a d1 (fin), vaut au moins CLIFF_GAP_TOLERANCE en
 *  valeur absolue (au plus deux parties, si l'ecart change de signe). */
function cliffSpans(d0: number, d1: number): [number, number][] {
  const spans: [number, number][] = [];
  for (const sign of [1, -1]) {
    const a = sign * d0 - CLIFF_GAP_TOLERANCE;
    const b = sign * d1 - CLIFF_GAP_TOLERANCE;
    if (a < 0 && b < 0) continue;
    if (a >= 0 && b >= 0) spans.push([0, 1]);
    else if (a >= 0) spans.push([0, a / (a - b)]);
    else spans.push([a / (a - b), 1]);
  }
  return spans.filter(([t0, t1]) => t1 - t0 > 1e-9).sort((x, y) => x[0] - y[0]);
}
