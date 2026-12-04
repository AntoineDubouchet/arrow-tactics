import { Rng } from '../../core/rng';
import type { ObstacleDef } from '../constants';
import type { SurfaceCellDef } from '../groundSurfaces';
import { CAMP_CLEAR_RADIUS, type MapCampDef, type MapDef, type TerrainCellDef } from '../mapDef';
import { DEFAULT_STARTING_BASE_PRESET, getStartingBasePreset, inGateApproach, reservedContainsCell, startingBaseGrow, startingBaseReservedAt, startingBaseRotationFor } from '../startingBase';
import { BERRY_BUSH_PROP_MODEL, FISH_SCHOOL_PROP_MODEL } from '../resourceNodes';
import type { TerritoryCell } from '../territory';
import { fbm, hash2, quantiles, smoothstep, valueNoise } from './proceduralNoise';
import { carvePath, corridorLinks, createRouter } from './proceduralPaths';
import { generateRelief, RELIEF_START } from './proceduralRelief';
import { generateReliefCollines } from './proceduralReliefCollines';
import { caractereRelief, essaiMonde, essaiMondeQuery, type EssaiMonde } from '../essaiMonde';
import type { BuildingPlans } from '../buildingPlans';
import { placeCascade } from './essaiCascade';
import { chamfer, generateWater } from './proceduralWater';
import { placeFishSchools } from './proceduralFish';
import { BIOME_IDS, BIOME_TRANSITION, BIOMES, biomeChoice, biomeDef, type BiomeChoice, type BiomeDef } from '../../data/biomes';
import { transitionWeights } from '../essaiBiomes';

/**
 * Carte de Survie PROCEDURALE (2026-11-01, direction Hero RTS) : disque de
 * 96 x 96 cases, Heros et Baliste au centre, plaine centrale plate et seche,
 * monde de plus en plus sauvage en s'eloignant (forets, relief, mares,
 * gisements, petits tas de bois et de pierre a ramasser). Deterministe :
 * une meme graine donne exactement la meme carte (aucun Math.random).
 * 2026-11-02 : arbres BLOQUANTS (toute zone praticable reliee au camp) et tas
 * de ressources trois fois plus rares.
 *
 * Regles « monde naturel » (2026-11-18, PROVISOIRES jusqu'a l'essai d'Antoine), a toutes les
 * tailles :
 *  - RELIEF en massifs (proceduralRelief.ts) : collines etendues, vallees, plateaux larges sur deux
 *    niveaux, versants doux ou falaises le long des grandes formes, aucune forme fine ; chaque
 *    plateau a un acces d'au moins 4 aretes praticables ;
 *  - FORETS a deux echelles : part boisee tiree par graine (FOREST_SHARE_*), champ regional et
 *    local en quatre classes (prairie, arbres espaces, bois moyen, foret dense), lisieres en degrade,
 *    clairieres ; seuls les goulets de la foret dense sont combles ;
 *  - COULOIRS (proceduralPaths.ts) : reseau degage qui relie les sorties du camp, des points de
 *    region, les acces des plateaux et les camps neutres, trace selon le terrain, largeur variable ;
 *  - GISEMENTS partout (plaines, bois, plateaux accessibles), tires uniformement sur la surface,
 *    avec un degagement local sans falaise.
 *
 * Valeurs PROVISOIRES (rayons, densites, nombres), voir
 * docs/DESIGN_DECISIONS.md G6 et G55. 2026-11-02 : camp neutre (placeCamps,
 * data/camps.ts), hors de la zone exploree au depart.
 */
export const PROCEDURAL_MAP_SIZE = 96;

/** Rayon (cases) du disque de la carte de reference, depuis le centre de la Baliste. */
const MAP_RADIUS = 46.5;

/**
 * Taille du monde (2026-11-18, essai « grand monde », taille x20 validee par Antoine) :
 * `area` multiplie la SURFACE de la carte de reference (1 : disque de rayon 46,5 dans 96 x 96,
 * 6 785 cases). Le rayon suit la racine carree, arrondi a la demi-case ; la grille garde la meme
 * marge (1,5 case), cote pair. Le camp de depart et ses abords (plaine, anneau des vagues, portes,
 * or et tas proches, deux camps a 31-38 cases) ne changent pas ; le reste du monde garde la densite
 * de la reference (voir generateSurvivalMap). Main.ts : `?worldArea=N`.
 */
export interface SurvivalWorldOptions {
  area?: number;
  /** ESSAI (recherche) : options de monde de l'essai (config/essaiMonde.ts). Absent : le monde du jeu. */
  essai?: EssaiMonde;
  /** Richesse du monde (2026-11-18, G56) : paliers 1 a 5 (RICHNESS_LABELS), absent = 3. */
  wood?: number;
  stone?: number;
  gold?: number;
  /** Biome (2026-11-24, G83, data/biomes.ts) : un biome, `auto` (tire de la graine par une suite dediee) ; absent :
   *  environnement de reference G79. */
  biome?: BiomeChoice;
  /** Chargement visible (2026-11-18) : appele au debut de chaque etape de la generation, dans l'ordre
   *  de SURVIVAL_GEN_STEPS. Sans effet sur la carte produite. */
  onStep?: (step: SurvivalGenStep) => void;
  /** BATIMENTS D'ATELIER (2026-11-28, G85) : plans au sol des batiments a cour (config/buildingPlans.ts), notes tels
   *  quels dans la carte (MapDef.startingBase.plans). Rien d'autre de la generation ne les lit. */
  plans?: BuildingPlans;
}

/** Etapes de la generation, dans l'ordre (chargement visible : l'ecran de chargement les nomme et
 *  avance d'une etape terminee a la suivante). */
export const SURVIVAL_GEN_STEPS = ['shape', 'relief', 'water', 'forests', 'paths', 'camps', 'deposits', 'trees', 'shapeForests', 'piles', 'finish'] as const;
export type SurvivalGenStep = (typeof SURVIVAL_GEN_STEPS)[number];

/**
 * Format standard des nouveaux mondes de Survie (2026-11-18, DESIGN_DECISIONS.md G55, valide par
 * Antoine) : multiplicateur de surface ×20 (disque de rayon 208 dans 420 × 420). Lu par l'adresse
 * normale du jeu (sans `?worldArea`) et par l'apercu de survie de l'editeur. Un parametre explicite
 * (`?worldArea=1` : carte de reference 96 × 96) reste prioritaire. Le generateur lui-meme garde 1 quand
 * `area` est absent : les metadonnees d'une carte enregistree sans `area` decrivent la reference.
 */
export const SURVIVAL_STANDARD_AREA = 20;

/**
 * Richesse du monde en bois, pierre et or (2026-11-18, G56 ; coefficients valides par Antoine
 * apres essai dans l'apercu, valeurs de reference ; equilibrage d'une partie complete a evaluer) : trois paliers
 * independants de 1 (Tres faible) a 5 (Tres forte) ; absent ou invalide = 3 (Moyenne).
 *  - bois : la probabilite d'arbre de chaque case est multipliee par WOOD_FACTORS (plafond
 *    TREE_CHANCE_MAX) : memes regions boisees, memes clairieres, plus ou moins d'arbres ;
 *  - pierre, or : nombre de gisements tires = densite de reference (STONE_DEPOSITS_REF,
 *    GOLD_DEPOSITS_REF pour la carte de reference, meme densite dans un grand monde) x facteur.
 * Quantite par source inchangee (data/resources.ts). Hors reglage (minimum jouable) : le camp de
 * depart et ses sources garanties, l'or proche, les petits tas, la zone du camp et ses sorties.
 * Un palier ne deplace rien d'autre : relief, eau, regions boisees, couloirs, camps neutres, or
 * proche et rotation du camp sont decides avant les arbres et les gisements, sans les lire ; chaque
 * ressource a sa propre suite aleatoire (un palier plus haut garde les sources du palier plus bas
 * et en ajoute).
 */
export const RICHNESS_LABELS = ['Très faible', 'Faible', 'Moyenne', 'Forte', 'Très forte'] as const;
export const RICHNESS_DEFAULT = 3;
export const WOOD_FACTORS = [0.35, 0.65, 1, 1.5, 2.2] as const;
export const STONE_FACTORS = [0.4, 0.7, 1, 1.6, 2.6] as const;
export const GOLD_FACTORS = [0.35, 0.65, 1, 1.5, 2.2] as const;
/** Gisements tires pour la carte de reference au palier moyen (pierre : 26 avant le 2026-11-18,
 *  soit le palier Tres forte ; or : inchange). */
export const STONE_DEPOSITS_REF = 10;
export const GOLD_DEPOSITS_REF = 6;
const TREE_CHANCE_MAX = 0.9;
/** Palier valide (entier de 1 a 5) ; absent, non numerique ou hors bornes : RICHNESS_DEFAULT. */
export function richnessLevel(v: unknown): number {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= RICHNESS_LABELS.length ? n : RICHNESS_DEFAULT;
}
/** Reglages du monde genere : paliers de richesse (G56) et, depuis le 2026-11-24 (G83), biome (absent : reference).
 *  `plans` (G85) : plans au sol des batiments a cour, joints par l'orchestration (main.ts), jamais lus de l'adresse. */
export interface SurvivalRichness { wood: number; stone: number; gold: number; biome?: BiomeChoice; essai?: EssaiMonde; plans?: BuildingPlans }
export function survivalRichness(o: { wood?: unknown; stone?: unknown; gold?: unknown; biome?: unknown; biomeAuto?: unknown; monde?: unknown; essai?: unknown } = {}): SurvivalRichness {
  // Carte enregistree avec un biome tire de la graine (`biomeAuto`) : meme reglage, `auto`.
  const biome = o.biomeAuto === true ? 'auto' : biomeChoice(o.biome);
  // ESSAI (recherche) : options de monde de l'essai, lues de l'adresse ou d'une carte generee (config/essaiMonde.ts).
  const essai = essaiMonde(o);
  return { wood: richnessLevel(o.wood), stone: richnessLevel(o.stone), gold: richnessLevel(o.gold), ...(biome ? { biome } : {}), ...(essai ? { essai } : {}) };
}
/** Parametres de lien de jeu (`wood=4&stone=2&biome=foret`), paliers moyens et biome de reference omis ; '' sinon. */
export function richnessQuery(r: SurvivalRichness): string {
  const parts = (['wood', 'stone', 'gold'] as const).filter((k) => r[k] !== RICHNESS_DEFAULT).map((k) => `${k}=${r[k]}`);
  if (r.biome) parts.push(`biome=${r.biome}`);
  if (r.essai) parts.push(essaiMondeQuery(r.essai));
  return parts.join('&');
}
export const SURVIVAL_WORLD_AREA_MAX = 32;
export function survivalWorldDims(area = 1): { area: number; radius: number; size: number } {
  const a = Number.isFinite(area) ? Math.min(SURVIVAL_WORLD_AREA_MAX, Math.max(1, area)) : 1;
  const radius = Math.round(MAP_RADIUS * Math.sqrt(a) * 2) / 2;
  return { area: a, radius, size: 2 * Math.ceil(radius + 1.5) };
}
/** ESSAI (recherche, camp agrandi : option de monde `camp`) : preset du camp de depart de la generation EN COURS et
 *  croissance du rayon de son enceinte (config/startingBase.ts, startingBaseGrow). Les rayons du monde lies au camp
 *  (ci-dessous, declares `let`) sont reposes au debut de chaque generation : valeur de reference + croissance.
 *  Sans l'option : preset par defaut, croissance 0, donc exactement les valeurs d'origine. */
let startPresetId: string = DEFAULT_STARTING_BASE_PRESET;
let campGrow = 0;
/** Plaine centrale garantie : sans relief, eau, arbre ni rocher. */
let CLEAR_RADIUS = 11;
/** Eau (2026-11-24, G83, proceduralWater.ts) : aucune case d'eau a moins de ce rayon (cases) du camp : plaine,
 *  anneau des vagues (18-26) et abords constructibles (18-30) restent secs. PROVISOIRE. */
let WATER_CLEAR_RADIUS = 31;
/** Grands mondes (rayon >= 90) : l'eau commence plus loin, l'anneau des buissons de baies proches (27 a 40 cases, G64)
 *  reste sec et libre. PROVISOIRE. */
let WATER_CLEAR_RADIUS_LARGE = 38;
/** Bosquets garantis d'un biome pauvre en arbres (data/biomes.ts `groves`) : anneau (cases) autour du camp. */
let GROVE_RING: readonly [number, number] = [26, 45];
/** Territoire du joueur (pose des batiments et de l'armee). */
const TERRITORY_RADIUS = 8;
/** Anneau des apparitions ennemies (main.ts, computeEnemyWavePlan) : sans
 *  colline ni eau, pour qu'un groupe trouve toujours ses cases. */
/** Inchange au 2026-11-05 malgre l'enceinte de rayon 15 (zone reservee 17) :
 *  les vagues apparaissent a ~7 cases des murs (11,5 avant) ; a revoir avec
 *  les Vagues V2 (un anneau a 26 deplacait collines et mares de 3 graines
 *  sur 12 et cassait leurs garanties d'acces). */
export const ENEMY_SPAWN_RING_RADIUS = 22;
const SPAWN_RING_CLEARANCE = 4;
/** Poche praticable isolee par les arbres : comblee en dessous de cette
 *  taille (cases), reliee au camp par un couloir au-dela. */
const POCKET_FILL = 8;

/** Forets (2026-11-18, PROVISOIRE) : part du monde boisee (arbres espaces a foret dense), tiree par
 *  graine dans [MIN ; MAX] ; parts de cette surface au moins en bois moyen et en foret dense. */
const FOREST_SHARE_MIN = 0.15;
const FOREST_SHARE_MAX = 0.75;
const FOREST_MEDIUM_PART = 0.64;
const FOREST_DENSE_PART = 0.34;
/** Coeur de la foret dense (part de la classe dense) : seuls ses goulets sont combles (massif
 *  plein) ; ailleurs, y compris au bord de la foret dense, un goulet est elargi (lisiere irreguliere). */
const FOREST_CORE_PART = 0.75;
/** Traversees : bois (classe moyenne ou dense) d'au moins CROSSING_MIN cases traverses d'un bord a
 *  l'autre par un couloir selon leur grand axe, et aussi selon l'axe perpendiculaire au-dela de
 *  CROSSING_TWICE cases. */
const CROSSING_MIN = 160;
const CROSSING_TWICE = 900;
/** Probabilite d'un arbre par case selon la classe (interpolee entre les classes : lisieres en degrade). */
const TREE_CHANCE = { open: 0.006, sparse: 0.08, medium: 0.26, dense: 0.48, core: 0.62 } as const;
/** Largeur (valeur du champ) du degrade prairie -> arbres espaces, et seuil des clairieres. */
const FOREST_EDGE_FADE = 0.04;
const CLEARING_THRESHOLD = 0.75;
/** Couloirs (2026-11-18, PROVISOIRE) : pas de la grille des points de region (cases), longueur
 *  maximale d'un lien du reseau, demi-largeurs (cases) d'un couloir (variable le long du trace) et
 *  d'un lien de camp neutre. */
const REGION_NODE_STEP = 44;
const CORRIDOR_MAX_LINK = 72;
const CORRIDOR_HALF_MIN = 1.4;
const CORRIDOR_HALF_MAX = 2.6;
const CAMP_LINK_HALF = 1.6;

/** Secteurs d'apparition d'une vague sur l'anneau (choix d'Antoine,
 *  2026-11-01 : direction qui tourne a chaque vague, angle d'or) : celui de
 *  la vague d'abord, puis 11 secteurs de repli de plus en plus eloignes
 *  (2026-11-02 : la simulation garde le premier qui a assez de cases reliees
 *  au camp, sim/systems/enemyReinforcements.ts). Zones de 9 x 9 cases. */
export function ringSpawnSectors(waveNumber: number, center: { x: number; z: number }, grow = 0): { x: number; z: number; zone: { minX: number; maxX: number; minZ: number; maxZ: number } }[] {
  const base = (waveNumber - 1) * 2.399963 - Math.PI / 2;
  return [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((k) => {
    const angle = base + (k * Math.PI * 2) / 12;
    const x = Math.floor(center.x + Math.cos(angle) * (ENEMY_SPAWN_RING_RADIUS + grow)) + 0.5;
    const z = Math.floor(center.z + Math.sin(angle) * (ENEMY_SPAWN_RING_RADIUS + grow)) + 0.5;
    return { x, z, zone: { minX: x - 4.5, maxX: x + 4.5, minZ: z - 4.5, maxZ: z + 4.5 } };
  });
}

/** Pas (cases) entre deux anneaux de zones candidates (waveSpawnZones) : plus petit qu'une zone
 *  (9 cases), deux anneaux voisins se recouvrent. */
export const WAVE_SPAWN_RADIUS_STEP = 3;

/**
 * Zones candidates d'apparition d'une vague quand les ennemis ne doivent naitre que sur des cases
 * JAMAIS EXPLOREES (2026-11-20, demande d'Antoine ; sim/systems/enemyReinforcements.ts,
 * `unexploredOnly`) : les 12 secteurs de ringSpawnSectors, repris sur des anneaux de plus en plus
 * larges autour du camp, de ENEMY_SPAWN_RING_RADIUS au coin le plus lointain de la carte
 * (`halfW`, `halfH` : demi-dimensions du plateau), par pas de WAVE_SPAWN_RADIUS_STEP. Ordre : anneau
 * par anneau (le plus proche d'abord), et sur un anneau la direction de la vague puis ses voisines.
 * La simulation garde la premiere zone qui offre assez de cases jamais explorees et reliees au camp :
 * la zone noire accessible la plus proche du camp, de preference dans la direction de la vague.
 * Liste bornee (centres hors de la carte ecartes), deterministe.
 */
export function waveSpawnZones(waveNumber: number, center: { x: number; z: number }, halfW: number, halfH: number, grow = 0): { x: number; z: number; zone: { minX: number; maxX: number; minZ: number; maxZ: number } }[] {
  const base = (waveNumber - 1) * 2.399963 - Math.PI / 2;
  const maxRadius = Math.hypot(halfW + Math.abs(center.x), halfH + Math.abs(center.z));
  const out: { x: number; z: number; zone: { minX: number; maxX: number; minZ: number; maxZ: number } }[] = [];
  // `grow` (essai, camp agrandi) : croissance du rayon de l'enceinte (config/startingBase.ts, startingBaseGrow).
  for (let radius = ENEMY_SPAWN_RING_RADIUS + grow; radius <= maxRadius; radius += WAVE_SPAWN_RADIUS_STEP) {
    for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
      const angle = base + (k * Math.PI * 2) / 12;
      const x = Math.floor(center.x + Math.cos(angle) * radius) + 0.5;
      const z = Math.floor(center.z + Math.sin(angle) * radius) + 0.5;
      if (Math.abs(x) > halfW || Math.abs(z) > halfH) continue;
      out.push({ x, z, zone: { minX: x - 4.5, maxX: x + 4.5, minZ: z - 4.5, maxZ: z + 4.5 } });
    }
  }
  return out;
}

/** Arbres Kenney (meme melange que le pinceau Foret « Mixte » de l'editeur). */
const TREE_MODELS = ['tree_default', 'tree_oak', 'tree_detailed', 'tree_fat', 'tree_pineDefaultA', 'tree_pineRoundA', 'tree_pineTallA', 'tree_cone'];
/** Petits decors (echelles de l'arene officielle). */
const PROPS: readonly { model: string; scale: number }[] = [
  { model: 'plant_bush', scale: 0.4 },
  { model: 'plant_bushDetailed', scale: 0.6 },
  { model: 'plant_flatShort', scale: 0.28 },
  { model: 'flower_purpleA', scale: 0.18 },
  { model: 'flower_yellowA', scale: 0.18 },
  { model: 'stump_round', scale: 0.37 },
];

/** Abords de l'eau de la reference G79 (2026-11-24, G83) : ceux de la clairiere (roseaux, nenuphars). */
const SHORE_REFERENCE = BIOMES.clairiere.shore;
/** Gues (G83) : part des cases qui recoivent une pierre plate affleurante (decor traversable). PROVISOIRE. */
const FORD_STONES = 0.3;
const FORD_STONE_MODELS = ['rock_smallFlatA', 'rock_smallFlatB', 'rock_smallFlatC'] as const;

/** Decor tire selon les poids de la liste (`u` dans [0 ; 1[). */
function pickDecor<T extends { weight: number }>(list: readonly T[], u: number): T {
  const total = list.reduce((s, d) => s + d.weight, 0);
  let t = u * total;
  for (const d of list) {
    t -= d.weight;
    if (t < 0) return d;
  }
  return list[list.length - 1]!;
}

/** Part des gisements du monde tires en PETITS gisements (2026-11-24, G71, PROVISOIRE : environ un tiers). */
const SMALL_DEPOSIT_SHARE = 1 / 3;
/** Tirages des anciens petits tas d'une carte (G50) : ne servent plus qu'a reserver leurs cases (G69). */
const PILE_DRAWS = { nearWood: 10, nearStone: 6, farWood: 16, farStone: 13 } as const;

/** Buissons de baies (2026-11-22, G64, PROVISOIRE) : buissons par groupe, groupes proches du camp (anneau
 *  [nearMin ; nearMax] cases), groupes disperses de la carte de reference (anneau [nearMin ; rayon - 3],
 *  multiplies comme les tas lointains dans un grand monde), ecart minimal entre deux centres de groupe. */
export const BERRY_GROUP_SIZE = { min: 5, max: 7 } as const;
export const BERRY_GROUPS = { near: 3, nearMin: 27, nearMax: 40, farRef: 3 } as const;
const BERRY_GROUP_SPACING = 12;
const BERRY_DIRS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Distance (cases) du centre de la case (x, z) au centre de la Baliste. */
function centerDistance(x: number, z: number): number {
  return Math.hypot(x, z);
}

/** Cases d'une carte en cours de generation (cles `x,z`) ; pas entre cases voisines lus sur le
 *  relief (aretes raccordees, proceduralRelief.ts), grille (z + demi-cote) x cote + (x + demi-cote). */
interface NavCells {
  /** Cote de la grille de generation (cases). */
  size: number;
  inMap: ReadonlySet<string>;
  water: ReadonlySet<string>;
  passE: Uint8Array;
  passS: Uint8Array;
  trees: ReadonlySet<string>;
}

/** Meme carte en grille (index (z + demi-cote) x cote + (x + demi-cote)),
 *  pour les passes de mise en forme des forets. */
interface NavGrid {
  size: number;
  half: number;
  inMap: Uint8Array;
  water: Uint8Array;
  passE: Uint8Array;
  passS: Uint8Array;
  tree: Uint8Array;
}

function toNavGrid(n: NavCells): NavGrid {
  const size = n.size, half = size / 2;
  const g: NavGrid = { size, half, inMap: new Uint8Array(size * size), water: new Uint8Array(size * size), passE: n.passE, passS: n.passS, tree: new Uint8Array(size * size) };
  const index = (k: string) => {
    const [x, z] = k.split(',').map(Number) as [number, number];
    return (z + half) * size + (x + half);
  };
  for (const k of n.inMap) g.inMap[index(k)] = 1;
  for (const k of n.water) g.water[index(k)] = 1;
  for (const k of n.trees) g.tree[index(k)] = 1;
  return g;
}

/** Les quatre voisins d'une case (bord de grille : -1). */
function neighbors(g: NavGrid, i: number): [number, number, number, number] {
  const x = i % g.size;
  return [x + 1 < g.size ? i + 1 : -1, x > 0 ? i - 1 : -1, i + g.size < g.size * g.size ? i + g.size : -1, i >= g.size ? i - g.size : -1];
}

/** Pas a pied de la case `a` vers sa voisine `b`, arbres ignores : sur la
 *  carte, sans eau, par une arete raccordee (meme niveau, pente, jamais une
 *  falaise ; config/terrainElevation.ts, comme la simulation). */
function stepAllowed(g: NavGrid, a: number, b: number): boolean {
  if (b < 0 || !g.inMap[b] || g.water[b]) return false;
  const d = b - a;
  if (d === 1) return g.passE[a] === 1;
  if (d === -1) return g.passE[b] === 1;
  if (d === g.size) return g.passS[a] === 1;
  return g.passS[b] === 1;
}

/** Cases praticables (sans arbre) reliees a la case du camp (0, 0). */
function reachableGrid(g: NavGrid): Uint8Array {
  const seen = new Uint8Array(g.size * g.size);
  const start = g.half * g.size + g.half;
  const queue = [start];
  seen[start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]!;
    for (const j of neighbors(g, i)) {
      if (j < 0 || seen[j] || g.tree[j] || !stepAllowed(g, i, j)) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  return seen;
}

/** Cases praticables reliees au camp (cles `x,z`). */
function reachableCells(n: NavCells): Set<string> {
  const g = toNavGrid(n);
  const seen = reachableGrid(g);
  const out = new Set<string>();
  for (let i = 0; i < seen.length; i++) if (seen[i]) out.add(`${(i % g.size) - g.half},${Math.floor(i / g.size) - g.half}`);
  return out;
}

/**
 * Mise en forme des forets (arbres bloquants, 2026-11-02), en place sur
 * `trees` et `keepClear`, deterministe :
 *  1. goulets d'une case : entre deux cases praticables voisines, un mur de
 *     chaque cote (arbre, eau, hors carte ou falaise) laisse moins de
 *     deux cases a un corps large. Dans une foret dense (`forestArea`), les deux
 *     cases sont comblees (massif plein) ; ailleurs (bois moyens, arbres
 *     espaces, sentier ou couloir `keepClear`), un arbre voisin est retire ;
 *  2. connexite : une poche praticable non reliee au camp est comblee si elle
 *     est petite, sinon reliee par un couloir de deux cases (arbres retires
 *     le long du plus court chemin a travers la foret).
 * Repete jusqu'a stabilite (bornee).
 */
function shapeForests(n: NavCells & { seed: number; trees: Set<string>; forestArea: ReadonlySet<string>; keepClear: Set<string> }): void {
  const g = toNavGrid(n);
  const size = g.size, half = g.half;
  const forest = new Uint8Array(size * size);
  const clear = new Uint8Array(size * size);
  const index = (k: string) => {
    const [x, z] = k.split(',').map(Number) as [number, number];
    return (z + half) * size + (x + half);
  };
  for (const k of n.forestArea) forest[index(k)] = 1;
  for (const k of n.keepClear) clear[index(k)] = 1;
  const cellsInMap: number[] = [];
  for (let i = 0; i < g.inMap.length; i++) if (g.inMap[i]) cellsInMap.push(i);
  const free = (i: number) => i >= 0 && g.inMap[i] === 1 && g.water[i] === 0 && g.tree[i] === 0;
  const hashOf = (i: number) => hash2(n.seed + 131, (i % size) - half, Math.floor(i / size) - half);
  // Cases a reexaminer (2026-11-18, grand monde : 96 balayages complets au plus coutaient ~4 s sur
  // 420 x 420). L'examen d'une case `a` ne lit les arbres que de son voisinage 3 x 3 (a, b = sa
  // voisine est ou sud, et leurs cotes) : une case dont ce voisinage n'a pas change depuis son
  // dernier examen rendrait la meme decision (aucune action), elle est sautee. Meme ordre, memes
  // decisions, meme carte qu'un balayage complet.
  const dirty = new Uint8Array(size * size);
  const AROUND = [-size - 1, -size, -size + 1, -1, 0, 1, size - 1, size, size + 1];
  const setTree = (i: number, v: 0 | 1) => {
    g.tree[i] = v;
    for (const o of AROUND) {
      const k = i + o;
      if (k >= 0 && k < dirty.length) dirty[k] = 1;
    }
  };

  for (let round = 0; round < 8; round++) {
    let changed = false;
    // 1. Goulets.
    dirty.fill(1);
    for (let pass = 0; pass < 12; pass++) {
      let passChanged = false;
      for (const a of cellsInMap) {
        if (!dirty[a]) continue;
        dirty[a] = 0;
        if (!free(a)) continue;
        const [east, , south] = neighbors(g, a);
        for (const [b, perp] of [[east, size], [south, 1]] as const) {
          if (!free(b) || !stepAllowed(g, a, b)) continue;
          // Cotes du passage entre a et b (perpendiculaires au pas). Un mur
          // est toute case ou l'on ne peut pas poser le pied depuis le
          // passage : arbre, eau, bord, falaise (2026-11-04, KI-65 : flanc d'une
          // rampe compris ; la grille A* ne connait pas le rayon des corps).
          const wall = (i: number, from: number) => !free(i) || !stepAllowed(g, from, i);
          const sides = [a - perp, b - perp, a + perp, b + perp];
          if (!(wall(sides[0]!, a) || wall(sides[1]!, b)) || !(wall(sides[2]!, a) || wall(sides[3]!, b))) continue;
          if (!clear[a] && !clear[b] && forest[a] && forest[b]) {
            setTree(a, 1);
            setTree(b, 1);
            passChanged = true;
            break;
          }
          // Elargir : retirer un arbre des cotes (ordre fixe, departage par hachage).
          const candidates = sides.filter((i) => i >= 0 && g.tree[i] === 1).sort((p, q) => hashOf(q) - hashOf(p));
          if (candidates.length === 0) continue;
          setTree(candidates[0]!, 0);
          passChanged = true;
        }
      }
      if (!passChanged) break;
      changed = true;
    }
    // 2. Connexite : poches praticables non reliees au camp.
    const reached = reachableGrid(g);
    const seen = Uint8Array.from(reached);
    for (const start of cellsInMap) {
      if (seen[start] || !free(start)) continue;
      const pocket = [start];
      seen[start] = 1;
      for (let head = 0; head < pocket.length; head++) {
        const i = pocket[head]!;
        for (const j of neighbors(g, i)) {
          if (j < 0 || seen[j] || !free(j) || !stepAllowed(g, i, j)) continue;
          seen[j] = 1;
          pocket.push(j);
        }
      }
      if (pocket.length < POCKET_FILL && !pocket.some((i) => clear[i])) {
        for (const i of pocket) g.tree[i] = 1;
        changed = true;
      } else if (carveCorridor(g, pocket, reached, clear)) changed = true;
    }
    if (!changed) break;
  }

  n.trees.clear();
  for (let i = 0; i < g.tree.length; i++) {
    const k = `${(i % size) - half},${Math.floor(i / size) - half}`;
    if (g.tree[i]) n.trees.add(k);
    if (clear[i]) n.keepClear.add(k);
  }
}

/** Couloir de deux cases d'une poche vers les cases reliees au camp : plus
 *  court chemin a travers les arbres (une case d'arbre coute 1, Dijkstra a
 *  seaux), puis arbres retires sur le chemin et sur une case voisine,
 *  perpendiculaire a chaque pas ; cases du couloir gardees degagees. */
function carveCorridor(g: NavGrid, pocket: readonly number[], reached: Uint8Array, clear: Uint8Array): boolean {
  const cost = new Int32Array(g.size * g.size).fill(-1);
  const from = new Int32Array(g.size * g.size).fill(-1);
  for (const i of pocket) cost[i] = 0;
  let goal = -1;
  const buckets: number[][] = [[...pocket]];
  for (let d = 0; d < buckets.length && goal < 0; d++) {
    const bucket = buckets[d];
    if (!bucket) continue;
    for (let n = 0; n < bucket.length; n++) {
      const i = bucket[n]!;
      if (cost[i]! < d) continue;
      if (reached[i]) {
        goal = i;
        break;
      }
      for (const j of neighbors(g, i)) {
        if (j < 0 || !stepAllowed(g, i, j)) continue;
        const nd = d + g.tree[j]!;
        if (cost[j]! >= 0 && nd >= cost[j]!) continue;
        cost[j] = nd;
        from[j] = i;
        (buckets[nd] ??= []).push(j);
      }
    }
  }
  if (goal < 0) return false;
  let carved = false;
  for (let i = goal; i >= 0; i = from[i]!) {
    const prev = from[i]!;
    const widen = prev >= 0 && Math.abs(prev - i) === 1 ? i + g.size : i + 1;
    for (const c of [i, widen]) {
      if (c < 0 || c >= g.tree.length || !g.inMap[c]) continue;
      if (g.tree[c]) {
        g.tree[c] = 0;
        carved = true;
      }
      clear[c] = 1;
    }
  }
  return carved;
}

export function generateSurvivalMap(seed: number, options: SurvivalWorldOptions = {}): MapDef {
  const step = options.onStep ?? (() => undefined);
  step('shape');
  // Taille du monde (2026-11-18, PROVISOIRE) : rayon et grille ; a la taille de reference, MAP_RADIUS
  // et PROCEDURAL_MAP_SIZE exactement. `grow` : cases ajoutees au rayon. `ringScale` : rapport des
  // surfaces d'un anneau [dMin ; dMaxRef + grow] et de l'anneau de reference [dMin ; dMaxRef] ; les
  // nombres d'elements repartis dans le monde exterieur (mares, gisements, tas lointains) et leurs
  // tentatives en sont multiplies : meme densite qu'a la reference.
  const world = survivalWorldDims(options.area);
  const richness = survivalRichness(options);
  // ESSAI (camp agrandi) : preset et rayons du monde de CETTE generation (voir startPresetId).
  // Passe « finition 4194 » : `camp` = la place du village (preset `grand-camp`), `camp4194` = le grand camp du build 4194.
  // `village` (2026-11-28, batiments d'atelier) : l'Hotel de ville bati autour du feu, au centre (preset `village`).
  startPresetId = richness.essai?.camp === 'grand' ? (richness.essai.campVersion === '4194' ? 'grand-camp-4194' : richness.essai.campVersion === 'village' ? 'village' : 'grand-camp') : DEFAULT_STARTING_BASE_PRESET;
  campGrow = startingBaseGrow(startPresetId);
  CLEAR_RADIUS = 11 + campGrow;
  WATER_CLEAR_RADIUS = 31 + campGrow;
  WATER_CLEAR_RADIUS_LARGE = 38 + campGrow;
  GROVE_RING = [26 + campGrow, 45 + campGrow];
  const woodFactor = WOOD_FACTORS[richness.wood - 1]!;
  /** Suite aleatoire propre a un usage (gisements d'or, de pierre, remplacements, chaque tas) :
   *  un palier de richesse ne decale aucun autre tirage. */
  const stream = (salt: number, n = 0) => new Rng((Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35) ^ Math.imul(n + 1, 0x27d4eb2f)) >>> 0);
  const R = world.radius;
  const SIZE = world.size;
  const half = SIZE / 2;
  const N = SIZE * SIZE;
  const grow = R - MAP_RADIUS;
  const ringScale = (dMin: number, dMaxRef: number) => ((dMaxRef + grow) ** 2 - dMin * dMin) / (dMaxRef * dMaxRef - dMin * dMin);
  const scaled = (n: number, s: number) => Math.round(n * s);
  const key = (x: number, z: number) => `${x},${z}`;
  const inGrid = (x: number, z: number) => x >= -half && x < half && z >= -half && z < half;
  const idx = (x: number, z: number) => (z + half) * SIZE + (x + half);
  // Biome (2026-11-24, G83, data/biomes.ts) : choisi, ou tire de la graine par une suite dediee (`auto`, aucun autre
  // tirage decale) ; absent : reference G79 (generation d'avant les biomes, eau comprise).
  const biomeId = options.biome === 'auto' ? BIOME_IDS[Math.floor(stream(950).next() * BIOME_IDS.length)]! : options.biome;
  // ESSAI (recherche, `monde=biomes`) : transition foret -> clairiere -> plaine seche (config/essaiBiomes.ts). Le
  // biome choisi est alors ignore. `regionBiome` : biome d'une case, tire selon les poids de sa region (essences et
  // decors) ; `regionWoods` : multiplicateur de la probabilite d'arbre (bois serres a l'ouest, rares a l'est).
  const transition = richness.essai?.biomes === 'transition';
  const biome = transition ? BIOME_TRANSITION : biomeDef(biomeId);
  const regionBiome = (x: number, z: number): BiomeDef => {
    const w = transitionWeights(seed, x, z);
    const u = hash2(seed + 57, x, z);
    return u < w.foret ? BIOMES.foret : u < w.foret + w.clairiere ? BIOMES.clairiere : BIOMES.aride;
  };
  const regionWoods = (x: number, z: number): { factor: number; floor: number } => {
    const w = transitionWeights(seed, x, z);
    return { factor: w.foret * 1.9 + w.clairiere * 1 + w.aride * 0.3, floor: w.foret * 0.2 };
  };

  // ---- Forme : disque de cases.
  const cells: TerrainCellDef[] = [];
  const inMap = new Set<string>();
  const inMapGrid = new Uint8Array(N);
  for (let z = -half; z < half; z++) {
    for (let x = -half; x < half; x++) {
      const d = centerDistance(x, z);
      if (d > R) continue;
      // Terre battue par plaques, seulement dans le monde exterieur (reference ; un biome porte sa terre dans ses sols).
      const dirt = (!biome || biome.dirtPatches) && d > CLEAR_RADIUS + 3 && fbm(seed + 7, x / 7, z / 7) > 0.72;
      cells.push({ x, z, terrain: dirt ? 'dirt' : 'grass' });
      inMap.add(key(x, z));
      inMapGrid[idx(x, z)] = 1;
    }
  }
  const inSpawnRing = (d: number) => Math.abs(d - ENEMY_SPAWN_RING_RADIUS - campGrow) < SPAWN_RING_CLEARANCE;
  // Camp de depart (2026-11-04, config/startingBase.ts) : son emprise
  // complete (disque : enceinte + marge, meme pour toute rotation) reste
  // degagee : ni relief, ni mare, ni arbre, ni gisement, ni tas, ni decor.
  const startOrigin = { x: 0.5, z: 0.5 };
  const startZone = startingBaseReservedAt(startOrigin, startPresetId);
  const inStartZone = (x: number, z: number) => reservedContainsCell(startZone, x, z);
  /** Arbres, decors et petits tas : une case et demie de marge en plus,
   *  pour que l'editeur puisse deplacer le Depart d'une ou deux cases sans
   *  que son emprise ne touche la foret (2026-11-05, G46). */
  const startZoneWide = { ...startZone, radius: startZone.radius + 1.5 };
  const nearStartZone = (x: number, z: number) => reservedContainsCell(startZoneWide, x, z);
  // Couloirs des 4 portes du camp (2026-11-06, G48) : sans arbre ni gisement sur
  // quelques cases, chaque sortie reste lisible. Memes cases pour toute rotation.
  const startRadius = getStartingBasePreset(startPresetId).enclosure.radius;
  const onGateApproach = (x: number, z: number) => inGateApproach(x - Math.floor(startOrigin.x), z - Math.floor(startOrigin.z), startRadius, GATE_APPROACH_HALF_WIDTH, startRadius + GATE_APPROACH_LENGTH);

  step('relief');
  // ---- Relief (2026-11-18, proceduralRelief.ts) : massifs a deux niveaux, versants doux ou
  // falaises, acces larges garantis ; rien a moins de RELIEF_START (27) cases du centre.
  // ESSAI (recherche, `relief=collines`) : collines et escarpements, jusqu'a cinq niveaux (proceduralReliefCollines.ts).
  const essai = options.essai;
  // Passe « finition 4194 » : caractere du relief selon la graine (collines ou montagne rocheuse), ou impose.
  const collines = essai?.relief === 'collines' ? generateReliefCollines(seed, SIZE, inMapGrid, R, { cascade: essai.cascade === true, start: RELIEF_START + campGrow, caractere: caractereRelief(seed, essai), ...(essai.reliefVersion ? { version: essai.reliefVersion } : {}) }) : null;
  const relief = collines ?? generateRelief(seed, SIZE, inMapGrid, R, RELIEF_START + campGrow);
  const elevationCells = relief.entries;
  // ESSAI : collines lisses (config/terrainBumps.ts). Leurs cases restent plates pour la grille de niveaux ; la
  // generation les traite comme une pente : ni eau, ni camp neutre, ni gisement a flanc de colline, moins d'arbres.
  const bumpCells = collines && collines.bumps.hills.length > 0 ? collines.bumpCells : null;
  const reliefFlat = bumpCells ? relief.flat.map((f, i) => (bumpCells[i] && f === 0 ? -1 : f)) : relief.flat;
  /** Niveau d'une case plate, -1 pour une pente, -2 hors carte. */
  const flatAt = (x: number, z: number): number => (inGrid(x, z) && inMapGrid[idx(x, z)] ? reliefFlat[idx(x, z)]! : -2);
  const isSlope = (x: number, z: number) => flatAt(x, z) === -1;
  /** Pas praticable entre deux cases voisines (aretes raccordees). */
  const passBetween = (a: number, b: number): boolean => (b === a + 1 ? relief.passE[a] === 1 : b === a - 1 ? relief.passE[b] === 1 : b === a + SIZE ? relief.passS[a] === 1 : relief.passS[b] === 1);
  /** Cases en relief (niveau >= 1 ou pente) : ni camp neutre, ni or proche, ni mare. */
  const reliefCells = new Set<string>();
  for (const e of elevationCells) reliefCells.add(key(e.x, e.z));
  // Abords des acces larges des plateaux : jamais d'arbre, de gisement ni de decor (deux cases sous
  // la pente, trois sur le plateau, sur toute la largeur de l'acces).
  const accessClear = new Set<string>();
  for (const p of relief.plateaus) {
    for (const a of p.accesses) {
      const ux = a.highX - a.lowX, uz = a.highZ - a.lowZ;
      const px = Math.abs(uz), pz = Math.abs(ux);
      const span = Math.floor(a.width / 2) + 1;
      for (let t = -span; t <= span; t++) {
        for (let s = -2; s <= 3; s++) {
          const x = a.lowX + ux * s + px * t, z = a.lowZ + uz * s + pz * t;
          if (inMap.has(key(x, z))) accessClear.add(key(x, z));
        }
      }
    }
  }

  step('water');
  // ---- EAU (2026-11-24, G83, refonte : config/maps/proceduralWater.ts) : lacs a rives irregulieres, rivieres et
  // fleuves qui suivent les basses terres, gues praticables, toute terre reliee au camp ; jamais a moins de
  // WATER_CLEAR_RADIUS cases du camp ni contre un relief. Avant : mares rondes de 1,4 a 3 cases de rayon.
  //  - `water` : eau PROFONDE (infranchissable, surface `eau`) : lue par la navigation de la generation ;
  //  - `fords` : GUES (surface `eau-gue`) : praticables, mais jamais d'arbre, de gisement, de baies, de decor ni de
  //    camp ; `wet` (les deux) sert a toutes ces regles de pose.
  const waterGen = generateWater({ seed, size: SIZE, radius: R, inMap: inMapGrid, flat: reliefFlat, passE: relief.passE, passS: relief.passS, clearRadius: R >= 90 ? WATER_CLEAR_RADIUS_LARGE : WATER_CLEAR_RADIUS, ...(biome ? { params: biome.water } : {}) });
  // ESSAI (recherche, `monde=cascade`) : site d'essai d'une cascade, pose avant tout ce qui lit l'eau (forets, camps,
  // gisements et decors evitent alors le ruisseau, le bassin et l'emissaire).
  const cascade = essai?.cascade ? placeCascade({ seed, size: SIZE, inMap: inMapGrid, flat: reliefFlat, passE: relief.passE, passS: relief.passS, water: waterGen.water, ford: waterGen.ford, rivers: waterGen.rivers, site: collines?.cascade ?? null }) : null;
  const water = new Set<string>();
  const fords = new Set<string>();
  const surfaceCells: SurfaceCellDef[] = [];
  for (let i = 0; i < N; i++) {
    if (!waterGen.water[i] && !waterGen.ford[i]) continue;
    const x = (i % SIZE) - half, z = Math.floor(i / SIZE) - half;
    if (!inMapGrid[i]) continue;
    (waterGen.water[i] ? water : fords).add(key(x, z));
    surfaceCells.push({ x, z, surface: waterGen.water[i] ? 'eau' : 'eau-gue' });
  }
  const wet = new Set<string>([...water, ...fords]);
  // Distance (cases) a l'eau la plus proche (gues compris) : arbres d'oasis, decors des rives.
  const wetGrid = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (waterGen.water[i] || waterGen.ford[i]) wetGrid[i] = 1;
  const waterDist = chamfer(SIZE, wetGrid);

  step('forests');
  // ---- Densite des forets (2026-11-18) : champ boise = bois locaux (~26 cases) + regions
  // (~70 cases) + irregularite des lisieres (~6 cases). Seuils par quantiles : la part boisee de la
  // graine, dont FOREST_MEDIUM_PART au moins en bois moyen et FOREST_DENSE_PART en foret dense.
  // Probabilite d'arbre interpolee entre les classes (lisieres progressivement plus clairsemees),
  // clairieres dans les bois, abords du camp plus degages, anneau des vagues et versants allegés.
  // Biome (G83) : sa part boisee et ses multiplicateurs de probabilite par classe de foret.
  const shareMin = biome ? biome.forest.shareMin : FOREST_SHARE_MIN;
  const shareMax = biome ? biome.forest.shareMax : FOREST_SHARE_MAX;
  const chanceK = biome ? biome.forest.chance : ([1, 1, 1, 1, 1] as const);
  const forestShare = shareMin + (shareMax - shareMin) * hash2(seed + 601, 0, 0);
  const wood = new Float32Array(N);
  const woodSample: number[] = [];
  for (const c of cells) {
    const v = 0.5 * fbm(seed + 31, c.x / 30, c.z / 30) + 0.5 * fbm(seed + 223, c.x / 80, c.z / 80) + 0.14 * (fbm(seed + 37, c.x / 6, c.z / 6) - 0.5);
    wood[idx(c.x, c.z)] = v;
    if (centerDistance(c.x, c.z) > CLEAR_RADIUS + 6 && !wet.has(key(c.x, c.z))) woodSample.push(v);
  }
  const [tSparse, tMedium, tDense, tCore, tTop] = quantiles(woodSample, [1 - forestShare, 1 - forestShare * FOREST_MEDIUM_PART, 1 - forestShare * FOREST_DENSE_PART, 1 - forestShare * FOREST_DENSE_PART * FOREST_CORE_PART, 0.995]) as [number, number, number, number, number];
  const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));
  const treeChance = new Float32Array(N);
  const dense = new Uint8Array(N);
  for (const c of cells) {
    const i = idx(c.x, c.z), w = wood[i]!, d = centerDistance(c.x, c.z);
    let p: number;
    const T = TREE_CHANCE, K = chanceK;
    if (w < tSparse - FOREST_EDGE_FADE) p = T.open * K[0];
    else if (w < tSparse) p = lerp(T.open * K[0], T.sparse * K[1], (w - tSparse + FOREST_EDGE_FADE) / FOREST_EDGE_FADE);
    else if (w < tMedium) p = lerp(T.sparse * K[1], T.medium * K[2], (w - tSparse) / Math.max(1e-6, tMedium - tSparse));
    else if (w < tDense) p = lerp(T.medium * K[2], T.dense * K[3], (w - tMedium) / Math.max(1e-6, tDense - tMedium));
    else p = lerp(T.dense * K[3], T.core * K[4], (w - tDense) / Math.max(1e-6, tTop - tDense));
    if (w >= tCore) dense[i] = 1;
    if (w >= tSparse && fbm(seed + 611, c.x / 9, c.z / 9) > CLEARING_THRESHOLD) p *= 0.08;
    // Oasis (biome `waterTrees`, G83) : arbres pres de l'eau, quelle que soit la classe de foret.
    if (biome?.waterTrees && waterDist[i]! >= 1) p = Math.max(p, biome.waterTrees.chance * (1 - smoothstep(1.5, biome.waterTrees.range, waterDist[i]!)));
    // ESSAI (transition entre biomes) : densite des bois selon la region ; cote foret, un fond boise partout.
    if (transition) { const rw = regionWoods(c.x, c.z); p = Math.min(0.7, Math.max(p * rw.factor, rw.floor * (0.5 + fbm(seed + 919, c.x / 7, c.z / 7)))); }
    p *= 0.3 + 0.7 * smoothstep(CLEAR_RADIUS + 2, CLEAR_RADIUS + 22, d);
    if (inSpawnRing(d)) p *= 0.35;
    if (reliefFlat[i] === -1) p *= 0.5;
    treeChance[i] = p;
  }

  step('paths');
  // ---- Couloirs (2026-11-18, proceduralPaths.ts) : reseau degage reliant les sorties des 4
  // portes, des points de region (grille de REGION_NODE_STEP cases, decalee par la graine) et les
  // acces des plateaux. Trace au plus court sur un cout qui suit le paysage (foret, versants, abords
  // de falaise, d'eau et du bord, bruit lent qui fait serpenter), jamais a travers une falaise ni
  // dans la zone du camp ; largeur variable (CORRIDOR_HALF_MIN a _MAX) ; cases sans arbre ni gisement.
  const nearWall = new Uint8Array(N);
  const walk = new Uint8Array(N);
  const routeCost = new Float32Array(N);
  for (const c of cells) {
    const i = idx(c.x, c.z);
    if (water.has(key(c.x, c.z))) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const x = c.x + dx, z = c.z + dz;
      if (!inGrid(x, z) || !inMapGrid[idx(x, z)] || water.has(key(x, z)) || ((dx === 0 || dz === 0) && !passBetween(i, idx(x, z)))) nearWall[i] = 1;
    }
    if (inStartZone(c.x, c.z)) continue;
    walk[i] = 1;
    routeCost[i] = 1 + 2 * treeChance[i]! + 0.7 * fbm(seed + 631, c.x / 16, c.z / 16) + (relief.flat[i] === -1 ? 0.4 : 0) + nearWall[i]! * 3;
  }
  const router = createRouter({ size: SIZE, walk, passE: relief.passE, passS: relief.passS, cost: routeCost });
  const corridor = new Uint8Array(N);
  const markCorridor = (j: number) => { if (inMapGrid[j] && walk[j]) corridor[j] = 1; };
  const corridorHalf = (id: number) => (s: number) => CORRIDOR_HALF_MIN + (CORRIDOR_HALF_MAX - CORRIDOR_HALF_MIN) * valueNoise(seed + 641, s / 13, id * 3.7);
  /** Case praticable la plus proche (anneaux carres), plate de preference. */
  const nearestWalk = (px: number, pz: number, r: number): { x: number; z: number } | null => {
    let slope: { x: number; z: number } | null = null;
    for (let k = 0; k <= r; k++) {
      for (let dz = -k; dz <= k; dz++) {
        for (let dx = -k; dx <= k; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue;
          const x = Math.round(px) + dx, z = Math.round(pz) + dz;
          if (!inGrid(x, z) || !walk[idx(x, z)]) continue;
          if (relief.flat[idx(x, z)] !== -1) return { x, z };
          slope ??= { x, z };
        }
      }
    }
    return slope;
  };
  const gateReach = startRadius + GATE_APPROACH_LENGTH + 1;
  const nodes: { x: number; z: number }[] = [];
  for (const [x, z] of [[gateReach, 0], [-gateReach - 1, 0], [0, gateReach], [0, -gateReach - 1]] as const) {
    const n = nearestWalk(x, z, 3);
    if (n) nodes.push(n);
  }
  {
    const ox = hash2(seed + 651, 0, 0) * REGION_NODE_STEP, oz = hash2(seed + 653, 0, 0) * REGION_NODE_STEP;
    const span = Math.ceil(R / REGION_NODE_STEP) + 1;
    for (let gz = -span; gz <= span; gz++) {
      for (let gx = -span; gx <= span; gx++) {
        const px = gx * REGION_NODE_STEP + ox + (hash2(seed + 655, gx, gz) - 0.5) * REGION_NODE_STEP * 0.6;
        const pz = gz * REGION_NODE_STEP + oz + (hash2(seed + 657, gx, gz) - 0.5) * REGION_NODE_STEP * 0.6;
        const d = Math.hypot(px, pz);
        if (d < 36 || d > R - 8) continue;
        const n = nearestWalk(px, pz, 6);
        if (n) nodes.push(n);
      }
    }
  }
  corridorLinks(nodes, CORRIDOR_MAX_LINK).forEach(([a, b], id) => {
    const path = router.route(idx(nodes[a]!.x, nodes[a]!.z), idx(nodes[b]!.x, nodes[b]!.z));
    if (path) carvePath(SIZE, path, corridorHalf(id), markCorridor);
  });
  // Plateaux : couloir du haut de leur acces le plus proche du camp jusqu'au reseau.
  relief.plateaus.forEach((p, n) => {
    if (p.accesses.length === 0) return;
    const a = [...p.accesses].sort((u, w) => Math.hypot(u.lowX, u.lowZ) - Math.hypot(w.lowX, w.lowZ))[0]!;
    const ux = a.highX - a.lowX, uz = a.highZ - a.lowZ;
    const top = flatAt(a.highX + ux * 2, a.highZ + uz * 2) === p.level ? { x: a.highX + ux * 2, z: a.highZ + uz * 2 } : { x: a.highX, z: a.highZ };
    const path = router.route(idx(top.x, top.z), -1, corridor, 900);
    if (path) carvePath(SIZE, path, corridorHalf(1000 + n), markCorridor);
  });
  // Traversees des bois : chaque bois (classe moyenne ou dense, cases reliees) d'au moins
  // CROSSING_MIN cases est traverse d'un bord a l'autre selon son grand axe (et l'axe perpendiculaire
  // au-dela de CROSSING_TWICE cases), d'une case praticable hors du bois a l'autre ; trace ou les
  // arbres coutent peu (le couloir passe a travers le bois au lieu de le contourner).
  {
    const woods = new Uint8Array(N);
    for (const c of cells) { const i = idx(c.x, c.z); if (walk[i] && wood[i]! >= tMedium) woods[i] = 1; }
    const crossCost = new Float32Array(N);
    for (let i = 0; i < N; i++) if (walk[i]) crossCost[i] = 1 + 0.3 * treeChance[i]! + 0.5 * fbm(seed + 633, (i % SIZE) / 12, Math.floor(i / SIZE) / 12) + nearWall[i]! * 3;
    const crosser = createRouter({ size: SIZE, walk, passE: relief.passE, passS: relief.passS, cost: crossCost });
    const label = new Int32Array(N);
    let crossings = 0;
    for (let s = 0; s < N; s++) {
      if (!woods[s] || label[s]) continue;
      const comp = [s];
      label[s] = s + 1;
      for (let h = 0; h < comp.length; h++) {
        const i = comp[h]!;
        const x = i % SIZE;
        for (const j of [x + 1 < SIZE ? i + 1 : -1, x > 0 ? i - 1 : -1, i + SIZE, i - SIZE]) {
          if (j < 0 || j >= N || !woods[j] || label[j]) continue;
          label[j] = s + 1;
          comp.push(j);
        }
      }
      if (comp.length < CROSSING_MIN) continue;
      // Grand axe (covariance), extremites du bois le long de chaque axe retenu.
      let mx = 0, mz = 0;
      for (const i of comp) { mx += i % SIZE; mz += Math.floor(i / SIZE); }
      mx /= comp.length;
      mz /= comp.length;
      let sxx = 0, szz = 0, sxz = 0;
      for (const i of comp) { const dx = (i % SIZE) - mx, dz = Math.floor(i / SIZE) - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
      const theta = 0.5 * Math.atan2(2 * sxz, sxx - szz);
      const axes = comp.length >= CROSSING_TWICE ? [theta, theta + Math.PI / 2] : [theta];
      for (const t of axes) {
        const ax = Math.cos(t), az = Math.sin(t);
        let lo = Infinity, hi = -Infinity;
        for (const i of comp) {
          // Bande centrale du bois (a moins de 6 cases de l'axe) : extremites en face l'une de l'autre.
          const dx = (i % SIZE) - mx, dz = Math.floor(i / SIZE) - mz;
          if (Math.abs(-az * dx + ax * dz) > 6) continue;
          const u = ax * dx + az * dz;
          lo = Math.min(lo, u);
          hi = Math.max(hi, u);
        }
        if (!(hi > lo)) continue;
        const end = (u: number) => nearestWalk(mx + ax * u - half, mz + az * u - half, 5);
        const a = end(lo - 4), b = end(hi + 4);
        if (!a || !b) continue;
        const path = crosser.route(idx(a.x, a.z), idx(b.x, b.z), undefined, 6 * (hi - lo + 20));
        if (path) { carvePath(SIZE, path, corridorHalf(2000 + crossings), markCorridor); crossings++; }
      }
    }
  }

  step('camps');
  // ---- Camps neutres (2026-11-02 ; avant les arbres et les gisements depuis le 2026-11-18, G56 :
  // un palier de richesse ne les deplace pas). Sites choisis sur le relief, l'eau et la densite
  // de foret de reference ; lies au reseau par un couloir (plus court chemin vers un couloir, jamais
  // une falaise ni l'eau) ; clairiere et abords (CAMP_RADIUS + 2,5) sans arbre, gisement ni tas tire.
  const camps = placeCampSites(seed, { inMap, water: wet, flatAt, step: (x, z, dx, dz) => inGrid(x + dx, z + dz) && passBetween(idx(x, z), idx(x + dx, z + dz)), accessClear, treeChance: (x, z) => (inGrid(x, z) ? treeChance[idx(x, z)]! : 0) }, R);
  const campZone = new Set<string>();
  {
    const goal = Uint8Array.from(corridor);
    for (const camp of camps) {
      const cx = Math.floor(camp.x), cz = Math.floor(camp.z);
      for (let z = cz - 6; z <= cz + 6; z++) for (let x = cx - 6; x <= cx + 6; x++) if (Math.hypot(x - cx, z - cz) <= CAMP_RADIUS + 2.5 && inMap.has(key(x, z))) campZone.add(key(x, z));
      const path = router.route(idx(cx, cz), -1, goal, 700);
      if (path) carvePath(SIZE, path, () => CAMP_LINK_HALF, markCorridor);
    }
  }

  // ---- Cases gardees sans arbre ni gisement, connues avant tout tirage de ressource : zone du
  // camp de depart, couloirs des portes, couloirs, abords des acces, camps neutres.
  const obstacles: ObstacleDef[] = [];
  const occupied = new Set<string>();
  const blockedForDecor = (x: number, z: number) => wet.has(key(x, z)) || isSlope(x, z) || accessClear.has(key(x, z));
  const trees = new Set<string>();
  const forestArea = new Set<string>();
  const keepClear = new Set<string>();
  for (const c of cells) {
    const k = key(c.x, c.z), i = idx(c.x, c.z);
    if (centerDistance(c.x, c.z) <= CLEAR_RADIUS || wet.has(k)) continue;
    if (nearStartZone(c.x, c.z) || onGateApproach(c.x, c.z)) { keepClear.add(k); continue; }
    if (dense[i]) forestArea.add(k);
    if (corridor[i] || accessClear.has(k) || campZone.has(k)) keepClear.add(k);
  }
  // Gues (G83) : passages gardes degages (jamais combles par la mise en forme des forets).
  for (const k of fords) keepClear.add(k);
  /** Arbre du tirage de reference (palier moyen, avant mise en forme) : sert aux choix qui ne
   *  doivent pas dependre du palier de bois (or proche, rotation du camp). */
  const staticClear = new Set(keepClear);
  const refTree = (x: number, z: number): boolean => inGrid(x, z) && inMapGrid[idx(x, z)] === 1 && centerDistance(x, z) > CLEAR_RADIUS && !wet.has(key(x, z)) && !staticClear.has(key(x, z)) && hash2(seed + 41, x, z) < treeChance[idx(x, z)]!;
  const depositCells = new Set<string>();

  step('deposits');
  // ---- Or proche garanti (2026-11-05, G46, config/startingBase.ts
  // nearbyGold) : un second gisement d'or, hors de l'enceinte mais dans la
  // vision initiale de la Baliste, jamais devant une porte (hors de +- 25°
  // autour des 4 axes, G48), sur 4 x 4 cases (gisement 2 x 2 + anneau d'une case) et, a deux cases,
  // ni eau, ni relief (jamais un passage d'une case, KI-65). Angle de depart tire de la graine,
  // puis balayage par pas de 10° ; emplacement hors couloir de preference, avec le moins d'arbres
  // du tirage de reference. 2026-11-18 (G56) : pose AVANT les arbres et les gisements (minimum
  // jouable, hors reglage de richesse) ; ses deux cases d'abords restent sans arbre.
  let nearGold: ObstacleDef | null = null;
  {
    const preset = getStartingBasePreset(startPresetId);
    const D = preset.nearbyGold.distance;
    const baseAngle = hash2(seed + 131, 0, 0) * Math.PI * 2;
    const corner = (a: number) => ({ x: Math.round(Math.cos(a) * D + startOrigin.x) - 1, z: Math.round(Math.sin(a) * D + startOrigin.z) - 1 });
    const cellsOf = (x: number, z: number, ring: number) => { const out: [number, number][] = []; for (let dz = -ring; dz <= 1 + ring; dz++) for (let dx = -ring; dx <= 1 + ring; dx++) out.push([x + dx, z + dz]); return out; };
    const ground = ([x, z]: [number, number]) => inMap.has(key(x, z)) && !wet.has(key(x, z)) && !reliefCells.has(key(x, z));
    let best: { x: number; z: number; score: number } | null = null;
    for (let i = 0; i < 36; i++) {
      const a = baseAngle + (i * Math.PI) / 18;
      if (Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) > NEAR_GOLD_GATE_COS) continue; // devant une porte
      const { x, z } = corner(a);
      const block = cellsOf(x, z, 1);
      if (!cellsOf(x, z, 2).every(ground)) continue;
      const score = block.filter(([bx, bz]) => refTree(bx, bz)).length + (block.some(([bx, bz]) => corridor[idx(bx, bz)]) ? 100 : 0);
      if (best && score >= best.score) continue;
      best = { x, z, score };
      if (score === 0) break;
    }
    if (best) {
      const { x, z } = best;
      nearGold = { kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: x, cornerZ: z, ore: 'gold' };
      for (const [cx, cz] of cellsOf(x, z, 0)) depositCells.add(key(cx, cz));
      for (const [cx, cz] of cellsOf(x, z, 2)) if (!depositCells.has(key(cx, cz))) keepClear.add(key(cx, cz));
    }
  }

  // ---- Arbres BLOQUANTS (2026-11-02, demande d'Antoine : la case d'un
  // arbre bloque les unites terrestres), tires selon la densite des forets, mais :
  //  - les COULOIRS, les abords des acces de plateau, la zone du camp et les
  //    couloirs des portes restent sans arbre ;
  //  - un GOULET d'une case (un corps large n'y passe pas) est comble dans
  //    une foret dense (massifs pleins) et elargi ailleurs (un arbre retire) ;
  //  - une poche praticable isolee est comblee (moins de POCKET_FILL cases)
  //    ou reliee au camp par un COULOIR de deux cases : jamais de mur
  //    infranchissable accidentel (eau, relief et arbres pris en compte).
  //  Depuis le 2026-11-18 (G56) : tires APRES les gisements (qui ne lisent plus les arbres), avec
  //  la probabilite de la case multipliee par le facteur du palier de bois.
  const nav = { size: SIZE, inMap, passE: relief.passE, passS: relief.passS };
  // Gros gisements 2 x 2 (2026-11-02 : BLOQUANTS, comme les arbres).
  // KI-65 (corrige le 2026-11-04) : la grille A* ne connait pas le rayon des
  // corps ; les gisements sont places AVANT la mise en forme finale des forets,
  // qui les voit comme des obstacles fixes (goulets elargis, poches reliees).
  // Regles du 2026-11-18 (« partout ») : tirage uniforme sur la surface de
  // l'anneau ; plaines, clairieres, bois et plateaux accessibles :
  //  - le gisement et son anneau d'une case sont plats, au meme niveau (un
  //    plateau convient), et l'anneau reste degage (on atteint toujours le
  //    gisement) ; leurs arbres sont retires ;
  //  - deux cases autour : dans la carte, sans eau ni autre gisement, sans
  //    aucune falaise entre elles (jamais un passage d'une case contre un
  //    relief) ;
  //  - jamais sur un couloir, l'abord d'un acces, un sentier (keepClear), la
  //    zone du camp de depart ni l'anneau des vagues.
  // Un candidat refuse est deplace localement (spirale deterministe jusqu'a
  // 4 cases) avant d'etre abandonne. Or (plus loin du camp), puis pierre : nombres selon les
  // paliers de richesse (G56), chacun sur sa propre suite aleatoire ; l'or ne lit pas la pierre.
  // Valeurs PROVISOIRES.
  const solid = (x: number, z: number) => !inGrid(x, z) || !inMapGrid[idx(x, z)] || wet.has(key(x, z)) || depositCells.has(key(x, z));
  const depositFits = (x: number, z: number, dMin: number, dMax: number): boolean => {
    const d = Math.hypot(x + 1, z + 1);
    if (d < dMin || d > dMax || inSpawnRing(d)) return false;
    const own = [[x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]] as const;
    if (own.some(([cx, cz]) => keepClear.has(key(cx, cz)) || inStartZone(cx, cz))) return false;
    const lv = flatAt(x, z);
    if (lv < 0) return false;
    for (let dz = -2; dz <= 3; dz++) {
      for (let dx = -2; dx <= 3; dx++) {
        const cx = x + dx, cz = z + dz;
        if (solid(cx, cz)) return false;
        if (dx >= -1 && dx <= 2 && dz >= -1 && dz <= 2 && flatAt(cx, cz) !== lv) return false;
        const i = idx(cx, cz);
        if ((dx < 3 && relief.passE[i] !== 1) || (dz < 3 && relief.passS[i] !== 1)) return false;
      }
    }
    return true;
  };
  const NEAR_OFFSETS: [number, number][] = [];
  for (let r = 1; r <= 4; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r) NEAR_OFFSETS.push([dx, dz]);
  const rockDefs: ObstacleDef[] = [];
  const placeDeposit = (draw: Rng, dMin: number, dMax: number, ore?: 'gold'): boolean => {
    const a = draw.next() * Math.PI * 2;
    const d = Math.sqrt(dMin * dMin + draw.next() * (dMax * dMax - dMin * dMin));
    const x0 = Math.round(Math.cos(a) * d), z0 = Math.round(Math.sin(a) * d);
    const spot = [[0, 0] as [number, number], ...NEAR_OFFSETS].map(([dx, dz]) => ({ x: x0 + dx, z: z0 + dz })).find((p) => depositFits(p.x, p.z, dMin, dMax));
    if (!spot) return false;
    const { x, z } = spot;
    rockDefs.push({ kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: x, cornerZ: z, ...(ore ? { ore } : {}) });
    for (const k of [key(x, z), key(x + 1, z), key(x, z + 1), key(x + 1, z + 1)]) depositCells.add(k);
    // Emprise et anneau d'une case : arbres retires ; anneau jamais comble par la passe suivante.
    for (let dz = -1; dz <= 2; dz++) {
      for (let dx = -1; dx <= 2; dx++) {
        const k = key(x + dx, z + dz);
        if (trees.delete(k)) occupied.delete(k);
        if (!depositCells.has(k)) keepClear.add(k);
      }
    }
    return true;
  };
  {
    const goldTarget = scaled(GOLD_DEPOSITS_REF * GOLD_FACTORS[richness.gold - 1]!, ringScale(CLEAR_RADIUS + 14, MAP_RADIUS - 4));
    const goldDraw = stream(1);
    for (let attempt = 0, n = 0; attempt < goldTarget * 40 && n < goldTarget; attempt++) if (placeDeposit(goldDraw, CLEAR_RADIUS + 14, R - 4, 'gold')) n++;
    const stoneTarget = scaled(STONE_DEPOSITS_REF * STONE_FACTORS[richness.stone - 1]!, ringScale(CLEAR_RADIUS + 5, MAP_RADIUS - 3));
    const stoneDraw = stream(2);
    for (let attempt = 0, n = 0; attempt < stoneTarget * 40 && n < stoneTarget; attempt++) if (placeDeposit(stoneDraw, CLEAR_RADIUS + 5, R - 3)) n++;
  }
  step('trees');
  // Arbres : tirage par case (hachage fixe : un palier de bois plus haut garde les arbres du
  // palier plus bas), hors cases gardees degagees et gisements.
  for (const c of cells) {
    const k = key(c.x, c.z);
    if (centerDistance(c.x, c.z) <= CLEAR_RADIUS || wet.has(k) || keepClear.has(k) || depositCells.has(k)) continue;
    if (hash2(seed + 41, c.x, c.z) < Math.min(TREE_CHANCE_MAX, treeChance[idx(c.x, c.z)]! * woodFactor)) trees.add(k);
  }
  // Bosquets GARANTIS d'un biome pauvre en arbres (2026-11-24, G83, data/biomes.ts `groves` : plaine aride, desert) :
  // `count` amas irreguliers d'environ `size` arbres a GROVE_RING cases du camp, directions reparties a partir d'un
  // angle tire de la graine, chacun sur sa propre suite aleatoire ; jamais sur l'eau, un gue, un couloir, un abord
  // d'acces, un gisement, une pente ni dans l'anneau des vagues. Demarrage jouable : du bois proche du camp. Hors
  // palier de richesse (minimum jouable). PROVISOIRE.
  if (biome && biome.groves.count > 0) {
    const turn = hash2(seed + 671, 0, 0) * Math.PI * 2;
    const okCell = (x: number, z: number) => {
      const k = key(x, z);
      return inMap.has(k) && !wet.has(k) && !keepClear.has(k) && !depositCells.has(k) && flatAt(x, z) >= 0 && !inSpawnRing(centerDistance(x, z)) && !nearStartZone(x, z) && centerDistance(x, z) > CLEAR_RADIUS + 6;
    };
    for (let g = 0; g < biome.groves.count; g++) {
      const draw = stream(8, g);
      for (let attempt = 0; attempt < 60; attempt++) {
        const a = turn + (g * 2 * Math.PI) / biome.groves.count + (draw.next() - 0.5) * 1.2;
        const d = GROVE_RING[0] + draw.next() * (GROVE_RING[1] - GROVE_RING[0]);
        const x0 = Math.floor(Math.cos(a) * d), z0 = Math.floor(Math.sin(a) * d);
        if (!okCell(x0, z0)) continue;
        const blob: [number, number][] = [[x0, z0]];
        const seen = new Set([key(x0, z0)]);
        for (let t = 0; t < biome.groves.size * 8 && blob.length < biome.groves.size; t++) {
          const [bx, bz] = blob[Math.floor(draw.next() * blob.length)]!;
          const x = bx + Math.round((draw.next() - 0.5) * 3), z = bz + Math.round((draw.next() - 0.5) * 3);
          if (seen.has(key(x, z)) || Math.hypot(x - x0, z - z0) > 4.5 || !okCell(x, z)) continue;
          seen.add(key(x, z));
          blob.push([x, z]);
        }
        if (blob.length < Math.ceil(biome.groves.size * 0.7)) continue;
        for (const [x, z] of blob) trees.add(key(x, z));
        break;
      }
    }
  }
  // Mise en forme : gisements = obstacles fixes (comme l'eau : jamais
  // retires, jamais traverses par un couloir).
  step('shapeForests');
  shapeForests({ ...nav, seed, water: new Set([...water, ...depositCells]), trees, forestArea, keepClear });
  // Zigzags d'une case (2026-11-05, G46) : un pas orthogonal entre deux cases
  // libres dont aucun cote n'est libre sur les deux cases (arbres en
  // quinconce) ne laisse passer qu'un corps de rayon <= 0,5 : le Heros (0,6)
  // s'y coince entre les deux arbres (graine 2). Un arbre d'un des cotes est
  // retire, trois passes. Un cote derriere une falaise n'est pas libre.
  {
    // Grilles (2026-11-18, grand monde : memes tests qu'avec les ensembles de cles, dans le meme
    // ordre ; grille bordee d'une case, hors carte = non libre).
    const W = SIZE + 2, off = half + 1;
    const at = (x: number, z: number) => (z + off) * W + (x + off);
    const ground = new Uint8Array(W * W);
    const treeAt = new Uint8Array(W * W);
    for (const c of cells) {
      const k = key(c.x, c.z);
      if (!water.has(k) && !depositCells.has(k)) ground[at(c.x, c.z)] = 1;
      if (trees.has(k)) treeAt[at(c.x, c.z)] = 1;
    }
    const freeCell = (x: number, z: number): boolean => { const i = at(x, z); return ground[i] === 1 && treeAt[i] === 0; };
    const reach = (x: number, z: number, tx: number, tz: number): boolean => freeCell(tx, tz) && passBetween(idx(x, z), idx(tx, tz));
    for (let pass = 0; pass < 3; pass++) {
      let widened = 0;
      for (const c of cells) {
        if (!freeCell(c.x, c.z)) continue;
        for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
          if (!reach(c.x, c.z, c.x + dx, c.z + dz)) continue;
          const sx = dz, sz = dx;
          const sides = [[c.x - sx, c.z - sz], [c.x + dx - sx, c.z + dz - sz], [c.x + sx, c.z + sz], [c.x + dx + sx, c.z + dz + sz]] as const;
          const leftFree = reach(c.x, c.z, sides[0][0], sides[0][1]) && reach(c.x + dx, c.z + dz, sides[1][0], sides[1][1]);
          const rightFree = reach(c.x, c.z, sides[2][0], sides[2][1]) && reach(c.x + dx, c.z + dz, sides[3][0], sides[3][1]);
          if (leftFree || rightFree) continue;
          const side = sides.find(([x, z]) => treeAt[at(x, z)] === 1);
          if (!side) continue;
          const tree = key(side[0], side[1]);
          treeAt[at(side[0], side[1])] = 0;
          trees.delete(tree);
          keepClear.add(tree);
          widened++;
        }
      }
      if (widened === 0) break;
    }
  }
  for (const k of trees) occupied.add(k);
  obstacles.push(...rockDefs);
  if (nearGold) obstacles.push(nearGold);
  for (const k of depositCells) occupied.add(k);
  // Cases praticables reliees au camp, calculees sur la carte telle qu'elle
  // sera jouee (2026-11-04 : arbres ET gisements bloquants ; avant : avant
  // les gisements) : tas de ressources, abords des camps neutres.
  let reached = reachableCells({ ...nav, water, trees: new Set([...trees, ...depositCells]) });
  // Gisements injoignables (2026-11-05, G46) : un gisement dont aucune case
  // de l'anneau n'est reliee au camp (enferme par une mare, un relief ou
  // la foret) est retire et repose ailleurs, jusqu'a trois passes ; la
  // carte jouee garantit l'acces a chaque gisement.
  const ringCells = (r: ObstacleDef): string[] => { const out: string[] = []; for (let dz = -1; dz <= 2; dz++) for (let dx = -1; dx <= 2; dx++) if (dx === -1 || dx === 2 || dz === -1 || dz === 2) out.push(key(r.cornerX! + dx, r.cornerZ! + dz)); return out; };
  const spareDraw = stream(3);
  for (let pass = 0; pass < 3; pass++) {
    const stuck = rockDefs.filter((r) => !ringCells(r).some((k) => reached.has(k)));
    if (stuck.length === 0) break;
    for (const r of stuck) {
      rockDefs.splice(rockDefs.indexOf(r), 1);
      obstacles.splice(obstacles.indexOf(r), 1);
      for (let dz = 0; dz <= 1; dz++) for (let dx = 0; dx <= 1; dx++) { const k = key(r.cornerX! + dx, r.cornerZ! + dz); depositCells.delete(k); occupied.delete(k); }
    }
    for (const r of stuck) {
      const before = rockDefs.length;
      for (let attempt = 0; attempt < 200 && rockDefs.length === before; attempt++) placeDeposit(spareDraw, r.ore ? CLEAR_RADIUS + 14 : CLEAR_RADIUS + 5, R - (r.ore ? 4 : 3), r.ore);
      if (rockDefs.length > before) { const n = rockDefs[rockDefs.length - 1]!; obstacles.push(n); for (let dz = 0; dz <= 1; dz++) for (let dx = 0; dx <= 1; dx++) occupied.add(key(n.cornerX! + dx, n.cornerZ! + dz)); }
    }
    reached = reachableCells({ ...nav, water, trees: new Set([...trees, ...depositCells]) });
  }
  /** Cases des petits decors (lues par les buissons de baies, G64 : jamais sur un decor). */
  const propCells = new Set<string>();
  for (const c of cells) {
    const d = centerDistance(c.x, c.z);
    if (d <= 3 || blockedForDecor(c.x, c.z) || occupied.has(key(c.x, c.z)) || nearStartZone(c.x, c.z)) continue;
    // Clairiere d'un camp neutre : sans petit decor.
    if (camps.some((camp) => Math.hypot(c.x + 0.5 - camp.x, c.z + 0.5 - camp.z) <= CAMP_RADIUS + 1)) continue;
    // Biome (G83) : ses decors et leur densite ; reference : les decors d'avant, memes tirages.
    // ESSAI (transition entre biomes) : decors du biome de la case.
    const decorBiome = transition ? regionBiome(c.x, c.z) : biome;
    if (hash2(seed + 71, c.x, c.z) >= (decorBiome ? decorBiome.decorDensity : 0.035)) continue;
    const prop = decorBiome ? pickDecor(decorBiome.decor, hash2(seed + 73, c.x, c.z)) : PROPS[Math.floor(hash2(seed + 73, c.x, c.z) * PROPS.length)]!;
    obstacles.push({ kind: 'prop', tilesX: 1, tilesZ: 1, propModel: prop.model, scale: prop.scale, x: c.x + 0.3 + hash2(seed + 79, c.x, c.z) * 0.4, z: c.z + 0.3 + hash2(seed + 83, c.x, c.z) * 0.4 });
    propCells.add(key(c.x, c.z));
  }
  // ---- ABORDS DE L'EAU (2026-11-24, G83) : roseaux sur les cases de terre qui touchent l'eau (hors couloirs, camps,
  // zone du camp, decors et ressources), nenuphars sur l'eau des lacs pres de la rive ; decors traversables, tires
  // par hachage de la case (aucune suite decalee). Biome : ses decors et densites ; reference : ceux de la clairiere.
  {
    const shore = biome ? biome.shore : SHORE_REFERENCE;
    const landSrc = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (inMapGrid[i] && !waterGen.water[i]) landSrc[i] = 1;
    const landDist = shore.lilies > 0 ? chamfer(SIZE, landSrc) : null;
    for (const c of cells) {
      const k = key(c.x, c.z), i = idx(c.x, c.z);
      if (fords.has(k)) {
        // Gue : quelques pierres plates affleurantes (decor traversable), pour que le passage se lise de loin.
        if (hash2(seed + 699, c.x, c.z) >= FORD_STONES) continue;
        const stone = FORD_STONE_MODELS[Math.floor(hash2(seed + 701, c.x, c.z) * FORD_STONE_MODELS.length)]!;
        obstacles.push({ kind: 'prop', tilesX: 1, tilesZ: 1, propModel: stone, scale: 0.45 + hash2(seed + 703, c.x, c.z) * 0.2, x: c.x + 0.2 + hash2(seed + 705, c.x, c.z) * 0.6, z: c.z + 0.2 + hash2(seed + 707, c.x, c.z) * 0.6 });
        continue;
      }
      if (wet.has(k)) {
        if (!landDist || !waterGen.lake[i] || landDist[i]! < 1.2 || landDist[i]! > 3.5 || hash2(seed + 691, c.x, c.z) >= shore.lilies) continue;
        const lily = hash2(seed + 693, c.x, c.z) < 0.5 ? 'kaykit_waterlily_A' : 'kaykit_waterlily_B';
        obstacles.push({ kind: 'prop', tilesX: 1, tilesZ: 1, propModel: lily, scale: 0.55, x: c.x + 0.25 + hash2(seed + 695, c.x, c.z) * 0.5, z: c.z + 0.25 + hash2(seed + 697, c.x, c.z) * 0.5 });
        continue;
      }
      if (waterDist[i]! > 1.5 || occupied.has(k) || propCells.has(k) || keepClear.has(k) || campZone.has(k) || nearStartZone(c.x, c.z) || isSlope(c.x, c.z)) continue;
      // Entree d'un gue laissee lisible.
      if ([key(c.x + 1, c.z), key(c.x - 1, c.z), key(c.x, c.z + 1), key(c.x, c.z - 1)].some((n) => fords.has(n))) continue;
      if (hash2(seed + 681, c.x, c.z) >= shore.density) continue;
      const reed = pickDecor(shore.decor, hash2(seed + 683, c.x, c.z));
      obstacles.push({ kind: 'prop', tilesX: 1, tilesZ: 1, propModel: reed.model, scale: reed.scale, x: c.x + 0.2 + hash2(seed + 685, c.x, c.z) * 0.6, z: c.z + 0.2 + hash2(seed + 687, c.x, c.z) * 0.6 });
      propCells.add(k);
    }
  }

  step('piles');
  // ---- PETITS TAS DE BOIS ET DE PIERRE RETIRES (2026-11-23, G69, decision d'Antoine : ramassage peu agreable) : la
  // carte n'en pose plus aucun. Leurs CASES sont encore calculees, exactement comme avant (memes suites aleatoires,
  // memes refus), et restent reservees (`pileCells`) : les buissons de baies, tires ensuite sur les cases encore
  // libres, tombent aux memes places qu'avant pour une meme graine. Rien d'autre ne lit ces cases. Rappel de
  // l'ancien tirage : des tas proches (9 a 18 cases) jusqu'aux budgets PILE_DRAWS, puis des tas disperses (grand
  // monde : memes densites), puis deux cases a cote de chaque camp neutre.
  const pileCells = new Set<string>();
  let pileCount = 0;
  /** Reserve la case d'un ancien tas ; renvoie la quantite qu'il aurait eue (elle borne les tirages proches). */
  const reservePileCell = (dMin: number, dMax: number, minAmount: number | undefined): number => {
    // Une suite aleatoire par tas (G56) : un tas refuse ici ou la (arbre, gisement) ne decale pas les suivants.
    const rng = stream(4, pileCount++);
    for (let attempt = 0; attempt < 80; attempt++) {
      const a = rng.next() * Math.PI * 2;
      const d = dMin + rng.next() * (dMax - dMin);
      const x = Math.floor(Math.cos(a) * d), z = Math.floor(Math.sin(a) * d);
      const k = key(x, z);
      if (!reached.has(k) || isSlope(x, z) || occupied.has(k) || pileCells.has(k) || nearStartZone(x, z) || campZone.has(k)) continue;
      const far = d > 24;
      const amount = minAmount !== undefined ? minAmount + Math.floor(rng.next() * 2) : (far ? 2 : 1) + Math.floor(rng.next() * 3);
      pileCells.add(k);
      return amount;
    }
    return 0;
  };
  for (let wood = 0, i = 0; wood < PILE_DRAWS.nearWood && i < 8; i++) wood += reservePileCell(9, 18, 3);
  for (let stone = 0, i = 0; stone < PILE_DRAWS.nearStone && i < 8; i++) stone += reservePileCell(9, 18, 3);
  const pileScale = ringScale(12, MAP_RADIUS - 1.5);
  for (let i = 0; i < scaled(PILE_DRAWS.farWood, pileScale); i++) reservePileCell(12, R - 1.5, undefined);
  for (let i = 0; i < scaled(PILE_DRAWS.farStone, pileScale); i++) reservePileCell(12, R - 1.5, undefined);
  for (const camp of camps) {
    const cx = Math.floor(camp.x), cz = Math.floor(camp.z);
    const ring: [number, number][] = [];
    for (let z = cz - 7; z <= cz + 7; z++) for (let x = cx - 7; x <= cx + 7; x++) { const d = Math.hypot(x - cx, z - cz); if (d > CAMP_RADIUS + 0.5 && d <= CAMP_RADIUS + 3 && reached.has(key(x, z)) && !occupied.has(key(x, z)) && !pileCells.has(key(x, z)) && flatAt(x, z) >= 0) ring.push([x, z]); }
    ring.sort((u, v) => hash2(seed + 149, u[0], u[1]) - hash2(seed + 149, v[0], v[1]));
    for (const cell of ring.slice(0, 2)) pileCells.add(key(cell[0], cell[1]));
  }

  // ---- Buissons de baies (2026-11-22, G64, demande d'Antoine ; valeurs PROVISOIRES) : groupes de
  // BERRY_GROUP_SIZE buissons 1 x 1 (sources de nourriture bloquantes, comme un arbre), poses EN DERNIER sur
  // des cases encore libres, chaque groupe sur sa propre suite aleatoire : relief, eau, forets, gisements, tas,
  // decors, camps neutres et rotation du camp d'une graine restent exactement les memes qu'avant les baies.
  // Un groupe : amas irregulier tire autour d'une case (5 x 5 cases au plus, sans encoche d'une case ni buisson
  // enferme), sur des
  // cases reliees au camp, plates, hors couloirs, abords d'acces, sentiers des portes, camps neutres, anneau
  // des vagues, zone du camp, tas et decors ; deux cases autour de chaque buisson sans arbre, gisement, eau,
  // camp ni falaise (aucun passage d'une case cree, KI-65) ; centres a BERRY_GROUP_SPACING cases au moins.
  // BERRY_GROUPS.near groupes « autour du camp » (27 a 40 cases, trois directions tirees de la graine, juste
  // au-dela de l'anneau des vagues), puis des groupes disperses (meme densite a toutes les tailles, comme
  // les tas lointains). Hors reglage de richesse. Le groupe garanti dans l'enceinte vient du camp de depart
  // (config/startingBase.ts). Ajoutes a la liste des obstacles apres les arbres (indices des autres inchanges).
  const berryCells: [number, number][] = [];
  {
    const taken = new Set<string>();
    const centers: { x: number; z: number }[] = [];
    const bushOk = (x: number, z: number): boolean => {
      const k = key(x, z);
      return inMap.has(k) && reached.has(k) && flatAt(x, z) >= 0 && !wet.has(k) && !occupied.has(k) && !pileCells.has(k) && !propCells.has(k) && !keepClear.has(k) && !campZone.has(k) && !taken.has(k) && !nearStartZone(x, z) && !inSpawnRing(centerDistance(x, z));
    };
    const clearAround = (blob: readonly [number, number][], blobKeys: ReadonlySet<string>): boolean => {
      for (const [bx, bz] of blob) {
        for (let dz = -2; dz <= 2; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            const x = bx + dx, z = bz + dz, k = key(x, z);
            if (blobKeys.has(k)) continue;
            if (!inMap.has(k) || wet.has(k) || occupied.has(k) || taken.has(k) || campZone.has(k) || nearStartZone(x, z)) return false;
            if (dx < 2 && (!inGrid(x + 1, z) || !passBetween(idx(x, z), idx(x + 1, z)))) return false;
            if (dz < 2 && (!inGrid(x, z + 1) || !passBetween(idx(x, z), idx(x, z + 1)))) return false;
          }
        }
      }
      // Encoche (case libre entre trois buissons) ou buisson enferme par quatre autres : rejetes, l'amas reste
      // lisible et chaque buisson a un emplacement de travail des le depart.
      for (const [bx, bz] of blob) {
        if (BERRY_DIRS.every(([ex, ez]) => blobKeys.has(key(bx + ex, bz + ez)))) return false;
        for (const [dx, dz] of BERRY_DIRS) {
          const x = bx + dx, z = bz + dz;
          if (blobKeys.has(key(x, z))) continue;
          if (BERRY_DIRS.filter(([ex, ez]) => blobKeys.has(key(x + ex, z + ez))).length >= 3) return false;
        }
      }
      return true;
    };
    const tryGroup = (rng: Rng, a: number, d: number): boolean => {
      const x0 = Math.floor(Math.cos(a) * d), z0 = Math.floor(Math.sin(a) * d);
      if (centers.some((c) => Math.hypot(c.x - x0, c.z - z0) < BERRY_GROUP_SPACING) || !bushOk(x0, z0)) return false;
      const size = BERRY_GROUP_SIZE.min + Math.floor(rng.next() * (BERRY_GROUP_SIZE.max - BERRY_GROUP_SIZE.min + 1));
      const blob: [number, number][] = [[x0, z0]];
      const blobKeys = new Set([key(x0, z0)]);
      for (let t = 0; t < 40 && blob.length < size; t++) {
        const [bx, bz] = blob[Math.floor(rng.next() * blob.length)]!;
        const [dx, dz] = BERRY_DIRS[Math.floor(rng.next() * BERRY_DIRS.length)]!;
        const x = bx + dx, z = bz + dz, k = key(x, z);
        if (blobKeys.has(k) || Math.abs(x - x0) > 2 || Math.abs(z - z0) > 2 || !bushOk(x, z)) continue;
        blob.push([x, z]);
        blobKeys.add(k);
      }
      if (blob.length < BERRY_GROUP_SIZE.min || !clearAround(blob, blobKeys)) return false;
      for (const k of blobKeys) taken.add(k);
      centers.push({ x: x0, z: z0 });
      berryCells.push(...blob);
      return true;
    };
    const ring = (rng: Rng, dMin: number, dMax: number) => Math.sqrt(dMin * dMin + rng.next() * (dMax * dMax - dMin * dMin));
    const nearTurn = hash2(seed + 661, 0, 0) * Math.PI * 2;
    for (let g = 0; g < BERRY_GROUPS.near; g++) {
      const rng = stream(6, g);
      let placed = false;
      for (let attempt = 0; attempt < 80 && !placed; attempt++) placed = tryGroup(rng, nearTurn + (g * 2 * Math.PI) / BERRY_GROUPS.near + (rng.next() - 0.5) * (Math.PI / 2), ring(rng, BERRY_GROUPS.nearMin, BERRY_GROUPS.nearMax));
      // Direction sans place : n'importe ou dans l'anneau proche, puis un peu plus loin.
      for (let attempt = 0; attempt < 80 && !placed; attempt++) placed = tryGroup(rng, rng.next() * Math.PI * 2, ring(rng, BERRY_GROUPS.nearMin, Math.min(R - 3, BERRY_GROUPS.nearMax + 8)));
      // G83 : l'eau (lacs et rivieres des 38 cases) et ses abords prennent de la place pres du camp ; essais en plus,
      // memes regles (sans effet sur une graine dont le groupe est deja pose : meme suite).
      for (let attempt = 0; attempt < 320 && !placed; attempt++) placed = tryGroup(rng, rng.next() * Math.PI * 2, ring(rng, BERRY_GROUPS.nearMin, Math.min(R - 3, BERRY_GROUPS.nearMax + 8)));
    }
    const farGroups = scaled(BERRY_GROUPS.farRef, ringScale(BERRY_GROUPS.nearMin, MAP_RADIUS - 3));
    for (let g = 0; g < farGroups; g++) {
      const rng = stream(7, g);
      for (let attempt = 0; attempt < 40; attempt++) if (tryGroup(rng, rng.next() * Math.PI * 2, ring(rng, BERRY_GROUPS.nearMin, R - 3))) break;
    }
  }

  step('finish');
  // ---- Camp de depart : cour tournee vers le cote le plus degage (cases dans la carte, sans eau,
  // relief ni gisement, sans arbre du tirage de reference : independant du palier de bois).
  const startRotation = startingBaseRotationFor(startOrigin, startPresetId, (x, z) => {
    const k = key(x, z);
    return inMap.has(k) && !wet.has(k) && !reliefCells.has(k) && !depositCells.has(k) && !refTree(x, z);
  });

  // ---- Arbres de la carte jouee.
  for (const c of cells) {
    if (!trees.has(key(c.x, c.z))) continue;
    const a = hash2(seed + 43, c.x, c.z) * Math.PI * 2;
    const r = 0.15 + hash2(seed + 47, c.x, c.z) * 0.2;
    obstacles.push({
      kind: 'tree',
      tilesX: 1,
      tilesZ: 1,
      // Biome (G83) : ses essences et leurs poids ; reference : le melange d'avant, memes tirages.
      treeModel: biome ? pickDecor((transition ? regionBiome(c.x, c.z) : biome).trees, hash2(seed + 53, c.x, c.z)).model : TREE_MODELS[Math.floor(hash2(seed + 53, c.x, c.z) * TREE_MODELS.length)]!,
      x: c.x + 0.5 + Math.cos(a) * r,
      z: c.z + 0.5 + Math.sin(a) * r,
      rotationY: hash2(seed + 59, c.x, c.z) * Math.PI * 2,
      scale: 0.9 + hash2(seed + 61, c.x, c.z) * 0.25,
    });
  }
  // ---- Buissons de baies (G64), apres les arbres : centres de case (cases bloquees exactes).
  for (const [x, z] of berryCells) obstacles.push({ kind: 'prop', tilesX: 1, tilesZ: 1, propModel: BERRY_BUSH_PROP_MODEL, x: x + 0.5, z: z + 0.5 });

  // ---- PETITS GISEMENTS (2026-11-24, G71, repartition PROVISOIRE) : environ un tiers des gisements tires dans le
  // monde (jamais ceux du camp de depart ni l'or proche garanti, qui restent normaux) deviennent de petits
  // gisements d'une case. Decide EN DERNIER, par un hachage de la position du gisement (suite independante de
  // tous les autres tirages) : emplacements, nombre (curseurs de richesse), arbres, baies, relief et camps sont
  // exactement ceux d'avant ; les quatre cases reservees restent reservees pendant la generation, le petit
  // gisement occupe la premiere (meme coin : son emplacement d'origine reste lisible dans la carte, et les deux
  // cases libres garanties autour de l'emplacement le restent autour de lui).
  for (const r of rockDefs) {
    if (hash2(seed + 211, r.cornerX!, r.cornerZ!) >= SMALL_DEPOSIT_SHARE) continue;
    r.tilesX = 1;
    r.tilesZ = 1;
    r.deposit = 'small';
  }

  // ---- BANCS DE POISSONS (2026-12-04, demande d'Antoine, config/maps/proceduralFish.ts) : le long des rivieres, pres
  // d'une rive praticable (pêche des Villageois) ou au centre (futurs navires). Tires par hachage, ajoutes EN DERNIER a
  // la liste des obstacles : indices et decors d'avant inchanges, la carte d'une graine garde tout le reste.
  {
    const berrySet = new Set(berryCells.map(([x, z]) => key(x, z)));
    const standOk = (x: number, z: number): boolean => {
      const k = key(x, z);
      return inMap.has(k) && reached.has(k) && !wet.has(k) && !occupied.has(k) && !trees.has(k) && !berrySet.has(k);
    };
    for (const f of placeFishSchools({ seed, size: SIZE, inMap: inMapGrid, water: waterGen.water, ford: waterGen.ford, lake: waterGen.lake, rivers: waterGen.rivers, standOk })) {
      obstacles.push({ kind: 'prop', tilesX: 1, tilesZ: 1, propModel: FISH_SCHOOL_PROP_MODEL, x: f.x + 0.5, z: f.z + 0.5 });
    }
  }

  // ---- Territoire du joueur : disque central.
  const territory: TerritoryCell[] = cells.filter((c) => centerDistance(c.x, c.z) <= TERRITORY_RADIUS).map((c) => ({ x: c.x, z: c.z, team: 'player' }));

  return {
    name: `Survie procédurale (graine ${seed}${world.area === 1 ? '' : `, monde ×${world.area}`}${biome ? `, ${biome.label.toLowerCase()}` : ''})`,
    version: 1,
    width: SIZE,
    height: SIZE,
    cells,
    obstacles,
    playerUnits: [],
    enemyUnits: [],
    ballista: { ...startOrigin },
    startingBase: { preset: startPresetId, rotation: startRotation, ...(options.plans ? { plans: options.plans } : {}) },
    territory,
    elevationCells,
    ...(collines && (collines.bumps.hills.length > 0 || collines.bumps.rehausse) ? { elevationBumps: collines.bumps } : {}),
    surfaceCells,
    camps,
    generator: { kind: 'survival-procedural', seed, ...(world.area === 1 ? {} : { area: world.area }), ...(richness.wood === RICHNESS_DEFAULT ? {} : { wood: richness.wood }), ...(richness.stone === RICHNESS_DEFAULT ? {} : { stone: richness.stone }), ...(richness.gold === RICHNESS_DEFAULT ? {} : { gold: richness.gold }), ...(biome ? { biome: biome.id, ...(options.biome === 'auto' ? { biomeAuto: true as const } : {}) } : {}), ...(essai ? { essai } : {}) },
    // Cours d'eau (G83) : trace des rivieres pour le rendu du courant.
    ...(waterGen.rivers.length > 0 ? { rivers: waterGen.rivers } : {}),
    ...(cascade ? { waterfalls: [cascade] } : {}),
    survivalRules: 'hero-rts',
  };
}

/** Couloir d'une porte du camp de depart (2026-11-06, G48) : demi-largeur et
 *  longueur au-dela du rayon de l'enceinte (cases). PROVISOIRE. */
const GATE_APPROACH_HALF_WIDTH = 2;
const GATE_APPROACH_LENGTH = 10;
/** Or proche : cosinus de l'ecart minimal aux axes des portes (25°). */
const NEAR_GOLD_GATE_COS = Math.cos((25 * Math.PI) / 180);

/** Camps a placer, dans l'ordre (type de camp data/camps.ts, anneau de
 *  distance au centre en cases). Au-dela de la zone exploree au depart
 *  (INITIAL_EXPLORED_RADIUS 22) et de l'anneau des vagues, loin du bord ;
 *  PROVISOIRE : un petit camp, un grand camp. */
const CAMP_SITES: readonly { kind: string; dMin: number; dMax: number; level: number }[] = [
  { kind: 'raiders_small', dMin: 31, dMax: 38, level: 1 },
  { kind: 'raiders_large', dMin: 33, dMax: 38, level: 1 },
];

/** Niveau d'unite des gardes d'un camp genere (2026-11-02), ecrit dans la
 *  carte (MapCampDef.level, meme format qu'une carte dessinee). Point
 *  d'entree de la future difficulte procedurale (tier, distance, type de
 *  zone) ; PROVISOIRE : niveau fixe du site, 1 partout (carte et equilibrage
 *  inchanges). Aucune formule definitive. */
function generatedCampLevel(site: (typeof CAMP_SITES)[number]): number {
  return site.level;
}
/** Rayon de la clairiere d'un camp (cases, config/mapDef.ts), et ecart
 *  minimal entre camps generes. */
const CAMP_RADIUS = CAMP_CLEAR_RADIUS;
const CAMP_SPACING = 20;
/** Camps lointains du grand monde (2026-11-18, PROVISOIRE) : types en alternance, niveau, rayon de
 *  recherche d'une clairiere autour de leur point. */
const OUTER_CAMP_KINDS = ['raiders_small', 'raiders_large'] as const;
const OUTER_CAMP_LEVEL = 1;
const OUTER_CAMP_SEARCH = 9;
/** Camps a ajouter au-dela du disque de reference : total proportionnel a la surface (2 camps pour
 *  la reference), moins les camps de reference. 0 a la taille de reference. */
function outerCampCount(mapRadius: number): number {
  return Math.max(0, Math.round(2 * (mapRadius / MAP_RADIUS) ** 2) - CAMP_SITES.length);
}

interface CampGrid {
  inMap: ReadonlySet<string>;
  water: ReadonlySet<string>;
  /** Niveau d'une case plate, -1 pour une pente, -2 hors carte (2026-11-18 : un camp peut
   *  occuper un plateau, toute sa clairiere au meme niveau). */
  flatAt: (x: number, z: number) => number;
  /** Pas praticable de la case (x, z) vers sa voisine est (1, 0) ou sud (0, 1) : arete raccordee (aucune falaise). */
  step: (x: number, z: number, dx: 0 | 1, dz: 0 | 1) => boolean;
  /** Abords des acces des plateaux. */
  accessClear: ReadonlySet<string>;
  /** Probabilite d'arbre de reference de la case (palier moyen de bois). */
  treeChance: (x: number, z: number) => number;
}

/** Arbres attendus (probabilites de reference) au plus dans la clairiere d'un camp, sauf dernier repli (4 arbres
 *  reels au plus avant le 2026-11-18). */
const CAMP_MAX_TREES = 7;

/**
 * Sites des camps neutres (2026-11-02) : pour chaque type de CAMP_SITES, la meilleure
 * clairiere d'un anneau (48 directions, depart tourne par la graine, sans
 * tirer dans la RNG de la carte) : cases dans la carte, sans eau ni abords d'acces, au meme
 * niveau plat (plaine ou plateau), peu boisees. Le camp est ecrit comme un objet semantique
 * (type, centre, niveau, dos tourne vers l'exterieur de la carte) : decor, coffre, postes et
 * barils en derivent (data/campLayout.ts).
 * 2026-11-18 (G56) : choisis AVANT les arbres, les gisements et les tas, sur la densite de foret
 * de reference (arbres attendus) au lieu des arbres tires : un palier de richesse ne deplace
 * aucun camp. Le generateur garde ensuite la clairiere et ses abords sans arbre, gisement ni tas
 * tire, et relie le camp au reseau de couloirs.
 */
function placeCampSites(seed: number, g: CampGrid, mapRadius: number): MapCampDef[] {
  const camps: MapCampDef[] = [];
  const disc = (cx: number, cz: number, rMin: number, rMax: number): [number, number][] => {
    const out: [number, number][] = [];
    for (let z = Math.floor(cz - rMax); z <= Math.ceil(cz + rMax); z++) {
      for (let x = Math.floor(cx - rMax); x <= Math.ceil(cx + rMax); x++) {
        const d = Math.hypot(x - cx, z - cz);
        if (d > rMin && d <= rMax) out.push([x, z]);
      }
    }
    return out;
  };
  const key = (x: number, z: number) => `${x},${z}`;
  /** Clairiere candidate en (cx, cz) : base du score (arbres attendus dans la clairiere x 4 +
   *  autour), ou null si refusee.
   *  `strict` (2026-11-04, KI-65) : abords (2,5 cases) sans eau, vide, falaise ni abord d'acces
   *  (un baril du camp, bloquant, n'y laisse jamais un passage d'une case contre une falaise ;
   *  une pente praticable est admise) ; `gateAxes` : jamais dans l'axe d'une porte du camp de
   *  depart (G48 ; sans objet pour les camps lointains). `abords` : repli intermediaire, au moins
   *  ni eau, ni vide, ni falaise (graine 2024 : barils contre une mare). */
  const clearing = (cx: number, cz: number, strict: boolean, gateAxes: boolean, abords = false): number | null => {
    if (strict && gateAxes && Math.min(Math.abs(cx), Math.abs(cz)) < CAMP_RADIUS + GATE_APPROACH_HALF_WIDTH) return null;
    // Centres de case des deux cotes (2026-11-04 : la comparaison coin / centre
    // laissait deux camps a 19,6 cases).
    if (camps.some((c) => Math.hypot(c.x - (cx + 0.5), c.z - (cz + 0.5)) < CAMP_SPACING)) return null;
    const lv = g.flatAt(cx, cz);
    if (lv < 0) return null;
    let treesIn = 0;
    for (const [x, z] of disc(cx, cz, -1, CAMP_RADIUS)) {
      const k = key(x, z);
      if (!g.inMap.has(k) || g.water.has(k) || g.flatAt(x, z) !== lv || g.accessClear.has(k)) return null;
      treesIn += g.treeChance(x, z);
    }
    if ((strict || abords) && treesIn > CAMP_MAX_TREES) return null;
    if (strict || abords) {
      const ring = disc(cx, cz, CAMP_RADIUS, CAMP_RADIUS + 2.5);
      if (ring.some(([x, z]) => !g.inMap.has(key(x, z)) || g.water.has(key(x, z)))) return null;
      if (strict && ring.some(([x, z]) => g.accessClear.has(key(x, z)))) return null;
      const near = new Set(disc(cx, cz, -1, CAMP_RADIUS + 2.5).map(([x, z]) => key(x, z)));
      for (const k of near) {
        const [x, z] = k.split(',').map(Number) as [number, number];
        if ((near.has(key(x + 1, z)) && !g.step(x, z, 1, 0)) || (near.has(key(x, z + 1)) && !g.step(x, z, 0, 1))) return null;
      }
    }
    let open = 0;
    let ringTrees = 0;
    for (const [x, z] of disc(cx, cz, CAMP_RADIUS, CAMP_RADIUS + 2)) {
      ringTrees += g.treeChance(x, z);
      if (g.inMap.has(key(x, z)) && !g.water.has(key(x, z)) && g.flatAt(x, z) >= -1) open++;
    }
    if (open < 12) return null;
    return treesIn * 4 + ringTrees;
  };
  /** Meilleure clairiere de l'anneau [dMin ; dMax] (`dirs` directions, pas de `step` cases). */
  const search = (site: (typeof CAMP_SITES)[number], dMin: number, dMax: number, strict: boolean, dirs = 48, step = 1.5, abords = false): { cx: number; cz: number } | null => {
    let best: { cx: number; cz: number } | null = null;
    let bestScore = Infinity;
    const turn = hash2(seed + 131, 0, 0) * Math.PI * 2;
    for (let i = 0; i < dirs; i++) {
      const a = turn + (i / dirs) * Math.PI * 2;
      for (let d = dMin; d <= dMax; d += step) {
        const cx = Math.round(Math.cos(a) * d), cz = Math.round(Math.sin(a) * d);
        const base = clearing(cx, cz, strict, true, abords);
        if (base === null) continue;
        const score = base + Math.abs(d - (site.dMin + site.dMax) / 2) * 0.3 + hash2(seed + 137, cx, cz) * 0.5;
        if (score < bestScore) {
          bestScore = score;
          best = { cx, cz };
        }
      }
    }
    return best;
  };
  /** Meilleure clairiere a moins de OUTER_CAMP_SEARCH cases du point (px, pz) (cases parcourues
   *  dans un ordre fixe ; score : base, ecart au point, departage par hachage). */
  const searchNear = (px: number, pz: number, strict: boolean, abords = false): { cx: number; cz: number } | null => {
    let best: { cx: number; cz: number } | null = null;
    let bestScore = Infinity;
    for (let cz = Math.floor(pz - OUTER_CAMP_SEARCH); cz <= Math.ceil(pz + OUTER_CAMP_SEARCH); cz++) {
      for (let cx = Math.floor(px - OUTER_CAMP_SEARCH); cx <= Math.ceil(px + OUTER_CAMP_SEARCH); cx++) {
        const off = Math.hypot(cx + 0.5 - px, cz + 0.5 - pz);
        if (off > OUTER_CAMP_SEARCH) continue;
        const base = clearing(cx, cz, strict, false, abords);
        if (base === null) continue;
        const score = base + off * 0.3 + hash2(seed + 137, cx, cz) * 0.5;
        if (score < bestScore) {
          bestScore = score;
          best = { cx, cz };
        }
      }
    }
    return best;
  };
  // Dos du camp vers l'exterieur de la carte (on arrive par l'avant, cote
  // Baliste) : meme repere que le decor derive (data/campLayout.ts).
  const commit = (kind: string, level: number, best: { cx: number; cz: number }): void => {
    const C = { x: best.cx + 0.5, z: best.cz + 0.5 };
    camps.push({ kind, x: C.x, z: C.z, level, facing: Math.atan2(C.z, C.x) });
  };
  // Site strict, puis anneau elargi vers l'exterieur seulement (jamais dans la zone exploree au
  // depart, jamais a moins de 4 cases du bord), puis replis (meme nombre de camps).
  // ESSAI (camp agrandi) : l'anneau des deux premiers camps recule avec l'enceinte.
  for (const site of CAMP_SITES.map((s) => ({ ...s, dMin: s.dMin + campGrow, dMax: s.dMax + campGrow }))) {
    const best = search(site, site.dMin, site.dMax, true) ?? search(site, site.dMin, Math.min(site.dMax + 3, mapRadius - CAMP_RADIUS - 5), true, 96, 0.75) ?? search(site, site.dMin, site.dMax, false, 48, 1.5, true) ?? search(site, site.dMin, site.dMax, false);
    if (best) commit(site.kind, generatedCampLevel(site), best);
  }
  // Grand monde (2026-11-18, PROVISOIRE) : camps supplementaires des deux types existants, en
  // alternance, au-dela du disque de reference ; nombre total = meme densite que la reference
  // (2 camps pour son disque). Points repartis uniformement sur l'anneau (spirale a angle d'or,
  // depart tourne par la graine), chacun pris dans la meilleure clairiere a OUTER_CAMP_SEARCH
  // cases, memes regles que les camps de reference (stricte, puis repli) ; un point sans clairiere
  // est abandonne. Niveau 1 comme les camps de reference : aucune difficulte par distance.
  const outer = outerCampCount(mapRadius);
  const rIn = MAP_RADIUS, rOut = mapRadius - CAMP_RADIUS - 5;
  const outerTurn = hash2(seed + 151, 0, 0) * Math.PI * 2;
  for (let i = 0; i < outer; i++) {
    const r = Math.sqrt(rIn * rIn + ((i + 0.5) / outer) * (rOut * rOut - rIn * rIn));
    const a = outerTurn + i * 2.399963;
    const px = Math.cos(a) * r, pz = Math.sin(a) * r;
    const best = searchNear(px, pz, true) ?? searchNear(px, pz, false, true) ?? searchNear(px, pz, false);
    if (best) commit(OUTER_CAMP_KINDS[i % OUTER_CAMP_KINDS.length]!, OUTER_CAMP_LEVEL, best);
  }
  return camps;
}
