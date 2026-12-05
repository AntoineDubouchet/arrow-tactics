import { cellKey, resolveMapCells, type MapDef } from '../config/mapDef';
import type { OrientedBox } from '../core/orientedBox';
import type { CartographicPathField } from '../render/pathMask';
import { GROUND_TEXTURES, groundMatiere } from '../config/groundSurfaces';
import { biomeGroundAt, biomeGroundField } from '../config/biomeGround';
import { isFishSchoolObstacle, isSmallDeposit, resourceNodeCells, resourceOfObstacle } from '../config/resourceNodes';
import { obstacleCenter } from '../config/constants';
import { resolveMapHeightField } from '../config/terrainElevation';
import { SLOT_ICON_PATHS } from './slotIcons';
import { HUD_COMPACT_BELOW } from './hudDefaultLayout';
import { ambiance } from '../render/ambiance';

/**
 * MINIMAP (2026-11-20, premiere version, demande d'Antoine ; DISQUE, ZOOM et ALERTES le 2026-11-23, finition du
 * HUD V1 ; CONTENU REDESSINE le 2026-11-24, G71 : carte tactique) : carte du monde en bas a droite, dans un disque
 * a contour dore, nord toujours en haut. Canvas 2D, aucune vue 3D.
 *
 * Quatre couches, toutes dessinees avec la MEME transformation monde -> disque (MinimapView : centre et rayon de
 * vue en cases) :
 *  - FOND CARTOGRAPHIQUE (cache) : une image de BASE_PX pixels par case (3 a 8 selon la taille du monde), calculee
 *    UNE fois par carte (renderBase). Chaque pixel interpole les quatre cases qui l'entourent : les limites entre
 *    herbe, terre battue (chemins), sable, roche et eau suivent des courbes continues, sans marches d'escalier ;
 *    l'eau a une rive claire, les chemins un fin lisere ; le RELIEF est suggere par une clarte qui monte avec le
 *    niveau et par un ombrage des pentes (lumiere du nord-ouest) ; les FORETS sont des masses (cases d'arbres
 *    fondues entre elles, lisiere sombre, interieur nuance). Mise a jour LOCALE quand un arbre est abattu
 *    (resourceDepleted) : seules les cases voisines sont recalculees ;
 *  - BROUILLARD : la grille de visibilite de jeu (etat par case : inexplore, explore hors vision, visible), relue
 *    au plus toutes les FOG_REFRESH_MS, dans une image d'un pixel par case posee par-dessus le fond avec lissage.
 *    Inexplore : noir ; explore hors vision : assombri ; visible : clair. Les transitions sont adoucies DANS le
 *    terrain connu seulement : le noir couvre toujours entierement une case inexploree (il deborde d'une demi-case
 *    sur le terrain connu), rien du terrain inconnu ne transparait ;
 *  - SYMBOLES : gisements de pierre (roche grise) et d'or (pepite doree), plus petits pour les petits gisements,
 *    buissons de baies (baie rouge), camps neutres decouverts (tente rouge, grise une fois nettoye) : seulement sur
 *    une case deja exploree, retires quand la source est epuisee ;
 *  - REPERES : Hotel de ville (blason bleu cerne de blanc), Heros (losange dore), batiments et unites du joueur
 *    (bleu / cyan), ennemis (rouge orange) SEULEMENT sur une case visible a l'instant (l'appelant filtre avec la
 *    visibilite de jeu), cadre de la zone vue par la camera (geometrie exacte, trait discret), ALERTES, repere du
 *    nord ; redessines au plus toutes les DOTS_REFRESH_MS (a chaque image pendant un glisser ou une alerte).
 * DENSITE : unites et symboles proches a l'ecran sont regroupes (un repere plus gros pour un groupe) ; les
 * symboles retrecissent en vue eloignee.
 *
 * ZOOM (molette au-dessus du disque, boutons « + » et « − ») : paliers ZOOM_RADII (rayon de vue en cases) puis
 * le monde entier. Vue de depart : ZOOM_DEFAULT_RADIUS autour de la camera (le village et ses abords au
 * lancement) ; le choix du joueur est garde ensuite. En vue rapprochee, le disque suit le point vise par la
 * camera principale (borne pour rester dans le monde) ; au palier du monde, il est fixe sur le centre du monde.
 * Pendant un clic-glisser, la vue est FIGEE (celle qui etait dessinee a l'appui) : la carte ne bouge pas sous le
 * pointeur, la destination reste juste.
 *
 * ALERTES (alert) : un allie touche pulse brievement (ALERT_MS) a sa position ; les coups suivants a moins de
 * ALERT_ZONE cases d'une alerte de moins de ALERT_COOLDOWN_MS sont regroupes avec elle. Hors du disque : fleche au
 * bord, dans sa direction. Un clic sur une alerte centre la camera sur le lieu signale (onNavigate), sans
 * selection. Seule la position de l'allie est montree (rien de l'attaquant). Videes au changement de carte.
 *
 * Boutons de zoom accoles (« − » puis « + ») dans une pastille au-dessus du disque (2026-11-23).
 *
 * Interaction : clic gauche et glisser dans le disque deplacent la camera (onNavigate) ; rien d'autre (ni
 * selection, ni ordre). Les coins de la boite hors du disque ne sont pas a la minimap : ils laissent passer vers le
 * jeu (pointer-events, ui/hud.css). Disque et boutons arretent tous leurs evenements : rien n'atteint le monde.
 * Maj (calage du HUD, ui/hudLayout.ts) : pas de navigation.
 *
 * Interface seulement : aucune regle de jeu, lecture seule de ce que l'appelant fournit.
 */

/** Etats de la grille du brouillard (memes valeurs que render/fogOfWar.ts, que l'interface n'importe pas). */
const FOG_EXPLORED = 1;
const FOG_VISIBLE = 2;

/** Contour dore du disque (.minimap-disc, ui/hud.css) : 2 x 3 px. */
const MINIMAP_FRAME_PX = 6;
/** Place reservee au-dessus du disque pour les boutons de zoom (.minimap-zoom-bar, ui/hud.css : 28 px et 6 px d'ecart). */
const MINIMAP_ZOOM_BAR_PX = 34;

const FOG_REFRESH_MS = 200;
const DOTS_REFRESH_MS = 100;
/** Pendant une alerte : environ 30 images par seconde pour la pulsation. */
const ALERT_REFRESH_MS = 33;

/** Paliers rapproches (rayon de vue en cases, du centre au bord du disque), PROVISOIRES ; le dernier palier est
 *  toujours le monde entier. Un palier proche du rayon du monde est omis (petites cartes). */
export const MINIMAP_ZOOM_RADII = [12, 24, 36, 48, 80, 130] as const;
/** Vue de depart (PROVISOIRE ; 48 avant le 2026-11-24, et le monde entier sur une petite carte, ou le village
 *  n'occupait qu'un quart du disque) : l'enceinte (rayon 15) et la zone exploree au depart (22) remplissent la
 *  plus grande partie du disque. Palier absent (carte minuscule) : le plus proche en dessous, sinon le monde. */
export const MINIMAP_ZOOM_DEFAULT_RADIUS = 36;

/** Alertes (PROVISOIRES) : duree de la pulsation, temps mort d'une zone, rayon de regroupement (cases). */
export const MINIMAP_ALERT_MS = 3000;
export const MINIMAP_ALERT_COOLDOWN_MS = 5000;
export const MINIMAP_ALERT_ZONE = 10;

/** Classes de sol du fond (indice dans GROUND_RGB). */
const G_GRASS = 0;
const G_DIRT = 1;
const G_SAND = 2;
const G_MINERAL = 3;
const G_VOLCANO = 4;
const G_LAVA = 5;
const G_WATER = 6;
/** Gue (G83) : eau peu profonde praticable, plus claire que l'eau (passage reperable sur la carte). */
const G_FORD = 7;
const GROUND_COUNT = 8;
/** Couleurs du fond (carte tactique : herbe douce, terre battue claire, eau franche). */
// Les essais d'ambiance peuvent fournir leur palette pour le sol et la forêt.
const MINIMAP_AMBIANCE = ambiance()?.minimap;
const GROUND_RGB: readonly (readonly [number, number, number])[] = [
  MINIMAP_AMBIANCE?.grass ?? [119, 144, 96],
  MINIMAP_AMBIANCE?.dirt ?? [199, 171, 126],
  MINIMAP_AMBIANCE?.sand ?? [208, 190, 136],
  MINIMAP_AMBIANCE?.mineral ?? [142, 150, 144],
  MINIMAP_AMBIANCE?.volcano ?? [86, 62, 58],
  [216, 100, 44],
  [42, 94, 125],
  [152, 195, 175],
];
const WATER_SHALLOW: readonly [number, number, number] = [105, 166, 176];
const FOREST_EDGE: readonly [number, number, number] = MINIMAP_AMBIANCE?.forestEdge ?? [40, 65, 53];
const FOREST_RGB: readonly [number, number, number] = MINIMAP_AMBIANCE?.forest ?? [51, 91, 67];
const FOREST_CORE: readonly [number, number, number] = MINIMAP_AMBIANCE?.forestCore ?? [78, 113, 76];
const VOID_RGB: readonly [number, number, number] = [6, 7, 10];
/** Opacite (0..255) du voile d'une case exploree hors de la vision. */
const EXPLORED_ALPHA = 138;
/** Seuil d'un champ de classe de sol adouci (softField) : au-dela, le pixel est de cette classe. Sous 0,5 : un
 *  chemin large d'une seule case garde environ sa largeur. */
const CLASS_THRESHOLD = 0.4;
/** Seuil du champ de foret (voir forestSoft) au-dela duquel un pixel est de la foret. */
const FOREST_THRESHOLD = 0.3;

/** `fish` : banc de poissons (2026-12-04), source de nourriture sur l'eau, petit poisson bleu clair. */
export type MinimapSourceKind = 'stone' | 'gold' | 'food' | 'fish';

/** Source reperee par un symbole : `id` = indice du decor (id de la source dans la simulation). */
export interface MinimapSource {
  id: number;
  x: number;
  z: number;
  kind: MinimapSourceKind;
  small: boolean;
}

/** Donnees cartographiques d'une carte (une fois par carte, jamais modifiees : la minimap copie ce qui change). */
export interface MinimapTerrain {
  /** Coin (monde) de la case (0, 0) et taille en cases. */
  minX: number;
  minZ: number;
  width: number;
  height: number;
  /** 1 si la case appartient a la carte. */
  inside: Uint8Array;
  /** Classe de sol par case (G_*). */
  ground: Uint8Array;
  /** Niveau de relief par case. */
  level: Float32Array;
  /** Nuance lente du sol par case (0..1) et grain des frondaisons (0..1) : textures discretes du fond. */
  tone: Float32Array;
  grain: Float32Array;
  /** 1 : case d'un arbre debout a la creation de la carte. */
  forest: Uint8Array;
  /** Cases (indices) de chaque arbre, par id de source : retirees du fond quand il est abattu. */
  treeCells: Map<number, number[]>;
  canopies: { id: number; x: number; z: number; r: number }[];
  waterfalls: NonNullable<MapDef['waterfalls']>;
  /** Gisements et buissons de baies (symboles). */
  sources: MinimapSource[];
}

/** Grille de visibilite de jeu (structure de render/fogOfWar.ts FogOfWar). */
export interface MinimapFog {
  readonly state: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly minX: number;
  readonly minZ: number;
}

export type MinimapDotKind = 'hero' | 'townhall' | 'building' | 'wall' | 'unit' | 'worker' | 'enemy' | 'enemyBuilding';

/** Symbole d'un batiment allie aux deux paliers rapproches (2026-12-05) : batiments militaires, defenses, Moulin (reserve,
 *  le Moulin n'est pas encore dans le jeu). */
export type BuildingMark = 'swords' | 'shield' | 'mill';

export interface MinimapDot {
  x: number;
  z: number;
  kind: MinimapDotKind;
  /** Piece de mur : son segment reel (monde). Trace d'un trait continu ; absent : un point. */
  line?: { ax: number; az: number; bx: number; bz: number };
  doorOpen?: boolean;
  plots?: readonly OrientedBox[];
  mark?: BuildingMark;
}

/** Camp neutre DECOUVERT (l'appelant ne fournit jamais un camp inconnu du joueur). */
export interface MinimapCamp {
  x: number;
  z: number;
  cleared: boolean;
}

/** Ce que la minimap dessine a un instant : fourni par l'appelant quand un dessin est du. */
export interface MinimapFrame {
  fog: MinimapFog | null;
  dots: readonly MinimapDot[];
  paths?: CartographicPathField | null;
  /** Camps neutres decouverts (symbole) ; absent : aucun. */
  camps?: readonly MinimapCamp[];
  /** Quadrilatere du sol vu par la camera (4 coins monde, dans l'ordre), ou null. */
  view: readonly { x: number; z: number }[] | null;
  /** Point vise par la camera principale (centre de la vue rapprochee), ou null. */
  focus: { x: number; z: number } | null;
}

/** Transformation monde -> disque : centre (monde) et rayon de vue (cases, du centre au bord du disque). */
export interface MinimapView {
  cx: number;
  cz: number;
  r: number;
}

interface MinimapAlert {
  x: number;
  z: number;
  /** Instant (ms, temps de l'interface) de la pulsation. */
  at: number;
}

/** Classe de sol d'une surface peinte, par categorie de texture (config/groundSurfaces.ts) ; -1 : inconnue. */
function surfaceClass(surface: string): number {
  if (surface === 'lave') return G_LAVA;
  if (surface === 'sable') return G_SAND;
  // Matieres (G82) : classe declaree par la matiere (herbes, terres dominantes, sables).
  const matiere = groundMatiere(surface);
  if (matiere) return matiere.minimap === 'sand' ? G_SAND : matiere.minimap === 'dirt' ? G_DIRT : G_GRASS;
  const category = GROUND_TEXTURES.find((t) => t.id === surface)?.category;
  if (category === 'eau') return G_WATER;
  if (category === 'gue') return G_FORD;
  if (category === 'terre' || category === 'mixte' || category === 'experimental') return G_DIRT;
  if (category === 'mineral') return G_MINERAL;
  if (category === 'volcan') return G_VOLCANO;
  return category === 'herbe' ? G_GRASS : -1;
}

/** Hachage entier -> [0, 1) (textures du fond : stable, sans Math.random). */
function hash01(x: number, z: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) % 65536) / 65536;
}

/** Bruit de valeur lisse (periode `period` cases) en un point. */
function valueNoise(x: number, z: number, period: number): number {
  const u = x / period, v = z / period;
  const iu = Math.floor(u), iv = Math.floor(v);
  const fu = u - iu, fv = v - iv;
  const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
  const a = hash01(iu, iv), b = hash01(iu + 1, iv), c = hash01(iu, iv + 1), d = hash01(iu + 1, iv + 1);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}

/** Donnees cartographiques d'une carte (une fois par carte) : sol et surfaces peintes par classe, relief, cases
 *  d'arbres, sources a symbole. Etat de la carte a sa creation ; la minimap tient a jour ce qui change en partie. */
export function buildMinimapTerrain(map: MapDef, pathCells?: ReadonlySet<string>): MinimapTerrain {
  const cells = resolveMapCells(map);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const c of cells) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.z < minZ) minZ = c.z;
    if (c.z > maxZ) maxZ = c.z;
  }
  if (!Number.isFinite(minX)) { minX = 0; maxX = 0; minZ = 0; maxZ = 0; }
  const width = maxX - minX + 1;
  const height = maxZ - minZ + 1;
  const n = width * height;
  const inside = new Uint8Array(n);
  const ground = new Uint8Array(n);
  const level = new Float32Array(n);
  const tone = new Float32Array(n);
  const grain = new Float32Array(n);
  const forest = new Uint8Array(n);
  const at = (x: number, z: number): number => {
    const cx = x - minX, cz = z - minZ;
    return cx < 0 || cz < 0 || cx >= width || cz >= height ? -1 : cz * width + cx;
  };
  const field = resolveMapHeightField(map);
  // Sol naturel d'un biome (G83, config/biomeGround.ts) : classe de la matiere dominante de chaque case non peinte.
  const natural = biomeGroundField(map);
  for (const c of cells) {
    const i = at(c.x, c.z);
    inside[i] = 1;
    const nat = natural ? biomeGroundAt(natural, c.x, c.z) : null;
    ground[i] = nat ? surfaceClass(nat) : c.terrain === 'dirt' ? G_DIRT : G_GRASS;
    level[i] = field.levelAt(c.x, c.z);
    tone[i] = 0.65 * valueNoise(c.x, c.z, 5.3) + 0.35 * valueNoise(c.x + 91, c.z - 37, 2.1);
    grain[i] = hash01(c.x * 3 + 7, c.z * 5 - 11);
  }
  for (const s of map.surfaceCells ?? []) {
    if (pathCells?.has(cellKey(s.x, s.z)) && surfaceClass(s.surface) === G_DIRT) continue;
    const i = at(s.x, s.z);
    const cls = surfaceClass(s.surface);
    if (i >= 0 && inside[i] && cls >= 0) ground[i] = cls;
  }
  const treeCells = new Map<number, number[]>();
  const canopies: MinimapTerrain['canopies'] = [];
  const sources: MinimapSource[] = [];
  map.obstacles.forEach((o, id) => {
    const resource = resourceOfObstacle(o);
    if (!resource) return;
    if (resource === 'wood') {
      const list: number[] = [];
      for (const c of resourceNodeCells(o)) {
        const i = at(c.x, c.z);
        if (i >= 0 && inside[i]) { forest[i] = 1; list.push(i); }
      }
      if (list.length > 0) {
        treeCells.set(id, list);
        const c = obstacleCenter(o);
        canopies.push({ id, x: c.x, z: c.z, r: Math.min(1.15, 0.12 + Math.min(o.tilesX, o.tilesZ) * 0.45) });
      }
      return;
    }
    const c = obstacleCenter(o);
    sources.push({ id, x: c.x, z: c.z, kind: isFishSchoolObstacle(o) ? 'fish' : resource, small: isSmallDeposit(o) });
  });
  return { minX, minZ, width, height, inside, ground, level, tone, grain, forest, treeCells, canopies, waterfalls: map.waterfalls ?? [], sources };
}

/**
 * Champ adouci d'une grandeur par case : `own` x la case elle-meme + (1 - own) x la moyenne ponderee de son
 * voisinage 3 x 3 (bords repetes). C'est ce qui arrondit les contours du fond : une limite en escalier devient
 * une pente reguliere, que le seuil coupe en ligne continue.
 */
function softField(src: ArrayLike<number>, width: number, height: number, own: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let z = 0; z < height; z++) {
    const zu = Math.max(0, z - 1) * width, zm = z * width, zd = Math.min(height - 1, z + 1) * width;
    for (let x = 0; x < width; x++) {
      const xl = Math.max(0, x - 1), xr = Math.min(width - 1, x + 1);
      const sum = src[zu + xl]! + 2 * src[zu + x]! + src[zu + xr]! + 2 * src[zm + xl]! + 4 * src[zm + x]! + 2 * src[zm + xr]! + src[zd + xl]! + 2 * src[zd + x]! + src[zd + xr]!;
      out[zm + x] = own * src[zm + x]! + (1 - own) * (sum / 16);
    }
  }
  return out;
}

/** Diametre (px CSS) du disque de la minimap pour une fenetre : au plus 26 % de la hauteur, 20 % de la largeur
 *  (contour deduit) et 240 px, au moins 96 px. */
export function minimapSize(viewportWidth: number, viewportHeight: number): number {
  // HUD V1 (2026-11-22) : la barre Construire occupe l'espace entre le bloc Heros et la minimap (ui/hud.css).
  void HUD_COMPACT_BELOW;
  return Math.round(Math.max(96, Math.min(viewportWidth * 0.2 - MINIMAP_FRAME_PX, viewportHeight * 0.26, 240)));
}

/** Pixels du fond par case pour un monde de `cells` cases de cote : 8 pour une petite carte, 3 au moins pour un
 *  tres grand monde (image de 2 048 px de cote au plus). */
export function minimapBasePixels(cells: number): number {
  return Math.max(3, Math.min(8, Math.floor(2048 / Math.max(1, cells))));
}

export class Minimap {
  readonly root: HTMLElement;
  /** Disque (contour dore, contenu decoupe en cercle) : seule zone de navigation. */
  private readonly disc: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly zoomIn: HTMLButtonElement;
  private readonly zoomOut: HTMLButtonElement;
  // Silhouettes en coordonnées 0..24. Les lames et le bouclier viennent de l'inventaire du jeu.
  private readonly symbols: Record<BuildingMark, Path2D> = {
    swords: new Path2D(SLOT_ICON_PATHS.mainHand),
    shield: new Path2D(SLOT_ICON_PATHS.shield),
    mill: new Path2D('M10 10 L3 7 4 3 12 8 12 11 16 3 20 4 16 12 13 12 21 16 20 20 12 16 12 13 8 21 4 20 8 12 11 12 Z'),
  };
  /** Fond cartographique en cache : BASE_PX pixels par case. */
  private readonly base: HTMLCanvasElement;
  private readonly baseCtx: CanvasRenderingContext2D;
  private basePx = 1;
  private readonly pathsCanvas = document.createElement('canvas');
  private lastPaths: CartographicPathField | null = null;
  /** Brouillard : un pixel par case (noir opaque, voile sombre ou transparent), lisse au dessin. */
  private readonly fogCanvas: HTMLCanvasElement;
  private readonly fogCtx: CanvasRenderingContext2D;
  private fogImage: ImageData | null = null;
  private terrain: MinimapTerrain | null = null;
  /** Cases d'arbres debout (copie modifiable de MinimapTerrain.forest) et champ de foret adouci. */
  private forest: Uint8Array = new Uint8Array(0);
  private forestSoft: Float32Array = new Float32Array(0);
  /** Champs adoucis du fond (softField) : appartenance a la carte, niveau du relief, part de chaque classe de sol
   *  presente (hors herbe, qui est le fond). */
  private insideSoft: Float32Array = new Float32Array(0);
  private levelSoft: Float32Array = new Float32Array(0);
  private classFields: { cls: number; field: Float32Array }[] = [];
  /** Voile du brouillard par case avant adoucissement (0..255). */
  private fogBase: Uint8Array = new Uint8Array(0);
  /** Sources epuisees (ids) : plus de symbole. */
  private readonly depleted = new Set<number>();
  /** Centre et rayon du monde (cases), pour le palier du monde et les bornes du suivi. */
  private world = { cx: 0, cz: 0, r: 1 };
  /** Rayons de vue des paliers (du plus proche au monde entier) et palier courant. */
  private levels: number[] = [1];
  private level = 0;
  /** Transformation du dernier dessin (ce que le joueur voit), null avant le premier. */
  private view: MinimapView | null = null;
  /** Vue figee pendant un clic-glisser. */
  private frozen: MinimapView | null = null;
  private alerts: MinimapAlert[] = [];
  /** Position dessinee (px du canvas) des alertes en cours, pour le clic. */
  private alertSpots: { x: number; z: number; px: number; pz: number }[] = [];
  /** Dernier etat de brouillard lu par case (255 : jamais lu). */
  private shown: Uint8Array = new Uint8Array(0);
  /** Etendue des cases a recalculer par ligne (brouillard). */
  private rowMin: Int32Array = new Int32Array(0);
  private rowMax: Int32Array = new Int32Array(0);
  private fogAt = -Infinity;
  private dotsAt = -Infinity;
  private dragging = false;
  private wheelSum = 0;
  private wheelAt = 0;
  private size = 0;
  /** Mesures du dernier travail (ms) et compteurs, pour les tests et le diagnostic. */
  readonly stats = { fogMs: 0, fogChanged: 0, drawMs: 0, fogRuns: 0, draws: 0, alerts: 0, terrainBuilds: 0, baseMs: 0, basePx: 0, baseUpdates: 0, symbols: 0, groups: 0 };

  constructor(
    private readonly frame: () => MinimapFrame,
    private readonly onNavigate: (x: number, z: number) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'minimap';
    this.disc = document.createElement('div');
    this.disc.className = 'minimap-disc';
    this.disc.title = 'Minimap : clic ou glisser pour déplacer la caméra ; molette : zoom de la minimap';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'minimap-canvas';
    this.ctx = this.canvas.getContext('2d')!;
    this.base = document.createElement('canvas');
    this.baseCtx = this.base.getContext('2d')!;
    this.fogCanvas = document.createElement('canvas');
    this.fogCtx = this.fogCanvas.getContext('2d')!;
    this.disc.appendChild(this.canvas);
    const button = (cls: string, text: string): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `minimap-zoom ${cls}`;
      b.textContent = text;
      return b;
    };
    this.zoomIn = button('minimap-zoom--in', '+');
    this.zoomOut = button('minimap-zoom--out', '−');
    this.zoomIn.addEventListener('click', () => this.zoomBy(-1));
    this.zoomOut.addEventListener('click', () => this.zoomBy(1));
    // Boutons accoles (2026-11-23, demande d'Antoine) : « − » puis « + », une petite pastille horizontale au-dessus du
    // disque, hors de la carte ; sa place est reservee dans le HUD (layout : --hud-minimap).
    const zoomBar = document.createElement('div');
    zoomBar.className = 'minimap-zoom-bar';
    zoomBar.append(this.zoomOut, this.zoomIn);
    this.root.append(zoomBar, this.disc);
    document.body.appendChild(this.root);
    this.root.hidden = true;

    this.disc.addEventListener('pointerdown', (event) => {
      // Rien d'un clic sur la minimap ne doit atteindre le jeu derriere elle.
      event.stopPropagation();
      if (event.button !== 0 || event.shiftKey || !this.terrain || !this.view) return;
      const p = this.canvasPoint(event);
      const half = this.canvas.width / 2;
      // Hors du disque (contour compris) : pas une position de la carte.
      if (Math.hypot(p.x - half, p.z - half) > half + MINIMAP_FRAME_PX * this.dpr()) return;
      event.preventDefault();
      const alert = this.alertSpots.find((a) => Math.hypot(a.px - p.x, a.pz - p.z) <= 11 * this.dpr());
      if (alert) {
        this.onNavigate(alert.x, alert.z);
        return;
      }
      this.frozen = this.view;
      this.dragging = true;
      this.disc.setPointerCapture(event.pointerId);
      this.navigate(event);
    });
    this.disc.addEventListener('pointermove', (event) => {
      if (!this.dragging) return;
      event.stopPropagation();
      this.navigate(event);
    });
    const end = (event: PointerEvent): void => {
      if (!this.dragging) return;
      this.dragging = false;
      this.frozen = null;
      this.dotsAt = -Infinity;
      if (this.disc.hasPointerCapture(event.pointerId)) this.disc.releasePointerCapture(event.pointerId);
    };
    this.disc.addEventListener('pointerup', end);
    this.disc.addEventListener('pointercancel', end);
    // Molette : zoom de la minimap seulement (jamais celui de la camera). Une encoche (~100) = un palier ; les
    // petits pas d'un pave tactile s'additionnent.
    this.disc.addEventListener('wheel', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (this.dragging) return;
      const now = performance.now();
      if (now - this.wheelAt > 300) this.wheelSum = 0;
      this.wheelAt = now;
      this.wheelSum += event.deltaY;
      if (Math.abs(this.wheelSum) < 50) return;
      this.zoomBy(this.wheelSum < 0 ? -1 : 1);
      this.wheelSum = 0;
    }, { passive: false });
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel'] as const) this.root.addEventListener(type, (event) => event.stopPropagation());
    window.addEventListener('blur', () => {
      this.dragging = false;
      this.frozen = null;
    });
    window.addEventListener('resize', () => this.layout());
    this.layout();
    this.refreshButtons();
  }

  /** Carte en cours (null : aucune carte, minimap vide). Nouvelle carte : fond cartographique calcule (une fois),
   *  vue de depart, alertes videes, sources toutes debout. */
  setTerrain(terrain: MinimapTerrain | null): void {
    this.terrain = terrain;
    this.lastPaths = null;
    this.fogAt = -Infinity;
    this.dotsAt = -Infinity;
    this.view = null;
    this.frozen = null;
    this.dragging = false;
    this.depleted.clear();
    this.clearAlerts();
    if (!terrain) {
      this.fogImage = null;
      this.refreshButtons();
      return;
    }
    this.stats.terrainBuilds++;
    const { width, height } = terrain;
    // Fond : arbres debout (copie), champ de foret, puis toute l'image.
    this.forest = terrain.forest.slice();
    this.forestSoft = new Float32Array(width * height);
    this.softenForest(0, 0, width, height);
    this.insideSoft = softField(terrain.inside, width, height, 0.3);
    this.levelSoft = softField(terrain.level, width, height, 0.2);
    this.classFields = [];
    const present = new Uint8Array(GROUND_COUNT);
    for (let i = 0; i < terrain.ground.length; i++) if (terrain.inside[i]) present[terrain.ground[i]!] = 1;
    for (let cls = 0; cls < GROUND_COUNT; cls++) {
      if (cls === G_GRASS || !present[cls]) continue;
      const mask = new Uint8Array(width * height);
      for (let i = 0; i < mask.length; i++) mask[i] = terrain.inside[i] && terrain.ground[i] === cls ? 1 : 0;
      this.classFields.push({ cls, field: softField(mask, width, height, 0.3) });
    }
    this.basePx = minimapBasePixels(Math.max(width, height));
    this.base.width = width * this.basePx;
    this.base.height = height * this.basePx;
    const t0 = performance.now();
    this.renderBase(0, 0, width, height);
    this.stats.baseMs = performance.now() - t0;
    this.stats.basePx = this.basePx;
    this.stats.baseUpdates = 0;
    // Brouillard : tout noir avant la premiere lecture.
    this.fogCanvas.width = width;
    this.fogCanvas.height = height;
    this.fogImage = this.fogCtx.createImageData(width, height);
    const data = this.fogImage.data;
    for (let i = 0; i < data.length; i += 4) { data[i] = VOID_RGB[0]; data[i + 1] = VOID_RGB[1]; data[i + 2] = VOID_RGB[2]; data[i + 3] = 255; }
    this.fogCtx.putImageData(this.fogImage, 0, 0);
    this.shown = new Uint8Array(width * height).fill(255);
    this.fogBase = new Uint8Array(width * height).fill(255);
    this.rowMin = new Int32Array(height);
    this.rowMax = new Int32Array(height);
    // Monde : centre de la boite, rayon jusqu'au coin le plus eloigne d'une case de la carte.
    const cx = terrain.minX + width / 2;
    const cz = terrain.minZ + height / 2;
    let r2 = 1;
    for (let z = 0; z < height; z++) {
      for (let x = 0; x < width; x++) {
        if (!terrain.inside[z * width + x]) continue;
        const dx = Math.max(Math.abs(terrain.minX + x - cx), Math.abs(terrain.minX + x + 1 - cx));
        const dz = Math.max(Math.abs(terrain.minZ + z - cz), Math.abs(terrain.minZ + z + 1 - cz));
        if (dx * dx + dz * dz > r2) r2 = dx * dx + dz * dz;
      }
    }
    const worldR = Math.sqrt(r2);
    this.world = { cx, cz, r: worldR };
    this.levels = [...MINIMAP_ZOOM_RADII.filter((r) => r < worldR * 0.85), worldR];
    // Vue de depart : le palier du village ; absent : le palier rapproche le plus proche en dessous, sinon le monde.
    let start = -1;
    for (let i = 0; i < this.levels.length - 1; i++) if (this.levels[i]! <= MINIMAP_ZOOM_DEFAULT_RADIUS) start = i;
    this.level = start >= 0 ? start : this.levels.length - 1;
    this.refreshButtons();
    this.layout();
  }

  /** Source epuisee (id de la source dans la simulation) : un arbre quitte le fond (mise a jour locale de la foret),
   *  un gisement ou un buisson perd son symbole. Sans effet pour un id inconnu ou deja traite. */
  resourceDepleted(id: number): void {
    const t = this.terrain;
    if (!t || this.depleted.has(id)) return;
    this.depleted.add(id);
    this.dotsAt = -Infinity;
    const cells = t.treeCells.get(id);
    if (!cells) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const i of cells) {
      this.forest[i] = 0;
      const x = i % t.width, z = Math.floor(i / t.width);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    // Le champ adouci change a une case des arbres retires ; le fond, interpole, a deux cases.
    this.softenForest(x0 - 1, z0 - 1, x1 + 2, z1 + 2);
    this.renderBase(x0 - 2, z0 - 2, x1 + 3, z1 + 3);
    this.stats.baseUpdates++;
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    if (visible) {
      this.fogAt = -Infinity;
      this.dotsAt = -Infinity;
    } else {
      this.dragging = false;
      this.frozen = null;
      this.clearAlerts();
    }
  }

  isDragging(): boolean {
    return this.dragging;
  }

  /** Allie touche en (x, z) (degats reellement subis) : nouvelle alerte, sauf si une alerte de moins de
   *  MINIMAP_ALERT_COOLDOWN_MS est a moins de MINIMAP_ALERT_ZONE cases (coups regroupes). */
  alert(x: number, z: number, now: number = performance.now()): void {
    if (this.root.hidden || !this.terrain) return;
    this.alerts = this.alerts.filter((a) => now - a.at < MINIMAP_ALERT_COOLDOWN_MS);
    if (this.alerts.some((a) => Math.hypot(a.x - x, a.z - z) <= MINIMAP_ALERT_ZONE)) return;
    this.alerts.push({ x, z, at: now });
    this.stats.alerts++;
    this.dotsAt = -Infinity;
  }

  /** Palier de zoom : rayon de vue (cases), index, nombre de paliers, monde entier ou non. Pour les tests. */
  zoomState(): { radius: number; level: number; levels: number[]; world: boolean } {
    return { radius: this.levels[this.level]!, level: this.level, levels: [...this.levels], world: this.level === this.levels.length - 1 };
  }

  /** Point ecran (client) ou est dessine le point monde (x, z), d'apres le dernier dessin. Pour les tests. */
  clientOf(x: number, z: number): { x: number; y: number } | null {
    const p = this.canvasOf(x, z);
    if (!p) return null;
    const rect = this.canvas.getBoundingClientRect();
    return { x: rect.left + (p.x / this.canvas.width) * rect.width, y: rect.top + (p.z / this.canvas.height) * rect.height };
  }

  /** Pixel du canvas ou est dessine le point monde (x, z), d'apres le dernier dessin. Pour les tests. */
  canvasOf(x: number, z: number): { x: number; z: number } | null {
    const v = this.view;
    if (!v) return null;
    const half = this.canvas.width / 2;
    const s = half / v.r;
    return { x: half + (x - v.cx) * s, z: half + (z - v.cz) * s };
  }

  /** A appeler chaque image : ne travaille que si un rafraichissement est du. */
  update(now: number): void {
    if (this.root.hidden || !this.terrain) return;
    const animating = this.alerts.some((a) => now - a.at < MINIMAP_ALERT_MS);
    const dotsDue = this.dragging || now - this.dotsAt >= (animating ? ALERT_REFRESH_MS : DOTS_REFRESH_MS);
    if (!dotsDue) return;
    const frame = this.frame();
    if (now - this.fogAt >= FOG_REFRESH_MS) {
      this.fogAt = now;
      this.refreshFog(frame.fog);
    }
    this.dotsAt = now;
    this.draw(frame, now);
  }

  private dpr(): number {
    return this.canvas.width / Math.max(1, this.size);
  }

  private clearAlerts(): void {
    this.alerts = [];
    this.alertSpots = [];
  }

  /** Palier suivant (+1 : plus large) ou precedent (-1 : plus proche), dans les bornes ; rien pendant un glisser. */
  private zoomBy(step: number): void {
    if (this.dragging || !this.terrain) return;
    const level = Math.min(this.levels.length - 1, Math.max(0, this.level + step));
    if (level === this.level) return;
    this.level = level;
    this.dotsAt = -Infinity;
    this.refreshButtons();
  }

  private refreshButtons(): void {
    const closest = this.level <= 0;
    const widest = this.level >= this.levels.length - 1;
    this.zoomIn.disabled = !this.terrain || closest;
    this.zoomOut.disabled = !this.terrain || widest;
    this.zoomIn.title = closest ? 'Minimap : vue la plus rapprochée' : 'Rapprocher la minimap (molette vers le haut sur la minimap) — la caméra ne bouge pas';
    this.zoomOut.title = widest ? 'Minimap : monde entier affiché' : 'Éloigner la minimap, jusqu’au monde entier (molette vers le bas) — la caméra ne bouge pas';
  }

  /** Vue a dessiner : palier courant ; en vue rapprochee, centree sur le point vise par la camera, bornee pour
   *  que le disque reste dans le monde ; au palier du monde, centre du monde. */
  private viewFor(frame: MinimapFrame): MinimapView {
    const r = this.levels[this.level]!;
    const w = this.world;
    if (this.level === this.levels.length - 1 || !frame.focus) return { cx: w.cx, cz: w.cz, r };
    const dx = frame.focus.x - w.cx;
    const dz = frame.focus.z - w.cz;
    const d = Math.hypot(dx, dz);
    const max = Math.max(0, w.r - r);
    const k = d > max && d > 0 ? max / d : 1;
    return { cx: w.cx + dx * k, cz: w.cz + dz * k, r };
  }

  /** Taille selon la fenetre ; le canvas suit la densite de pixels de l'ecran (jusqu'a 3). */
  private layout(): void {
    const size = minimapSize(innerWidth, innerHeight);
    this.size = size;
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;
    // Place reellement prise par la minimap (contour compris), pour les voisins du HUD V1 (ui/hud.css) : la barre
    // Construire s'arrete avant elle, la fiche contextuelle ne descend pas dessus.
    document.documentElement.style.setProperty('--hud-right', `${size + MINIMAP_FRAME_PX + 28}px`);
    document.documentElement.style.setProperty('--hud-minimap', `${size + MINIMAP_FRAME_PX + MINIMAP_ZOOM_BAR_PX}px`);
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(size * dpr);
    this.canvas.height = Math.round(size * dpr);
    this.dotsAt = -Infinity;
  }

  /** Pixel du canvas sous le pointeur (meme si le bloc est mis a l'echelle par le calage du HUD). */
  private canvasPoint(event: PointerEvent): { x: number; z: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * this.canvas.width,
      z: ((event.clientY - rect.top) / Math.max(1, rect.height)) * this.canvas.height,
    };
  }

  /** Point monde sous le curseur, avec la vue figee du glisser ; hors du disque : ramene sur son bord. */
  private navigate(event: PointerEvent): void {
    const v = this.frozen ?? this.view;
    if (!this.terrain || !v) return;
    const p = this.canvasPoint(event);
    const half = this.canvas.width / 2;
    let dx = p.x - half;
    let dz = p.z - half;
    const d = Math.hypot(dx, dz);
    if (d > half) {
      dx *= half / d;
      dz *= half / d;
    }
    const s = half / v.r;
    this.onNavigate(v.cx + dx / s, v.cz + dz / s);
  }

  /**
   * Champ de foret adouci des cases [x0, x1[ x [z0, z1[ : moitie la case elle-meme, moitie la moyenne ponderee de
   * son voisinage 3 x 3. Un arbre isole reste un petit rond ; une case vide entouree d'arbres est comblee : des
   * arbres proches forment une MASSE.
   */
  private softenForest(x0: number, z0: number, x1: number, z1: number): void {
    const t = this.terrain!;
    const { width, height } = t;
    const f = this.forest;
    const xa = Math.max(0, x0), xb = Math.min(width, x1), za = Math.max(0, z0), zb = Math.min(height, z1);
    for (let z = za; z < zb; z++) {
      for (let x = xa; x < xb; x++) {
        let sum = 0;
        for (let dz = -1; dz <= 1; dz++) {
          const zz = z + dz;
          if (zz < 0 || zz >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= width) continue;
            sum += f[zz * width + xx]! * (dx === 0 ? 2 : 1) * (dz === 0 ? 2 : 1);
          }
        }
        this.forestSoft[z * width + x] = 0.5 * f[z * width + x]! + 0.5 * (sum / 16);
      }
    }
  }

  /**
   * Dessine le fond cartographique des cases [x0, x1[ x [z0, z1[ (bornees a la carte) dans l'image en cache.
   * Chaque pixel interpole (bilineaire) des champs ADOUCIS par case (softField : la case et son voisinage) : part
   * de chaque classe de sol, appartenance a la carte, niveau du relief, foret. Un contour est la ligne ou un champ
   * franchit son seuil : une courbe continue, sans les marches des cases (un chemin en escalier devient une
   * diagonale, un angle s'arrondit), fondue sur un pixel et demi. Rien d'aleatoire : memes donnees, meme image.
   */
  private renderBase(x0: number, z0: number, x1: number, z1: number): void {
    const t = this.terrain!;
    const { width, height, tone, grain } = t;
    const soft = this.forestSoft;
    const land = this.insideSoft;
    const level = this.levelSoft;
    const classes = this.classFields;
    const K = this.basePx;
    const xa = Math.max(0, x0), xb = Math.min(width, x1), za = Math.max(0, z0), zb = Math.min(height, z1);
    if (xb <= xa || zb <= za) return;
    const W = (xb - xa) * K;
    // Indices et poids horizontaux de chaque colonne de pixels.
    const ix0 = new Int32Array(W), ix1 = new Int32Array(W);
    const fx = new Float32Array(W);
    for (let p = 0; p < W; p++) {
      const g = xa + (p + 0.5) / K - 0.5;
      const i = Math.floor(g);
      fx[p] = g - i;
      ix0[p] = Math.min(width - 1, Math.max(0, i));
      ix1[p] = Math.min(width - 1, Math.max(0, i + 1));
    }
    // Pente (par pixel) de la transition d'un contour : un champ adouci varie d'environ 0,4 par case.
    const aa = K * 1.7;
    const grass = GROUND_RGB[G_GRASS]!;
    const BAND = 48;
    for (let band = za; band < zb; band += BAND) {
      const bandEnd = Math.min(zb, band + BAND);
      const H = (bandEnd - band) * K;
      const image = this.baseCtx.createImageData(W, H);
      const data = image.data;
      for (let q = 0; q < H; q++) {
        const g = band + (q + 0.5) / K - 0.5;
        const iz = Math.floor(g);
        const fz = g - iz;
        const r0 = Math.min(height - 1, Math.max(0, iz)) * width;
        const r1 = Math.min(height - 1, Math.max(0, iz + 1)) * width;
        let o = q * W * 4;
        for (let p = 0; p < W; p++, o += 4) {
          const a = fx[p]!;
          const i00 = r0 + ix0[p]!, i10 = r0 + ix1[p]!, i01 = r1 + ix0[p]!, i11 = r1 + ix1[p]!;
          const w00 = (1 - a) * (1 - fz), w10 = a * (1 - fz), w01 = (1 - a) * fz, w11 = a * fz;
          const cov = land[i00]! * w00 + land[i10]! * w10 + land[i01]! * w01 + land[i11]! * w11;
          if (cov < 0.3) {
            data[o] = VOID_RGB[0]; data[o + 1] = VOID_RGB[1]; data[o + 2] = VOID_RGB[2]; data[o + 3] = 255;
            continue;
          }
          // Classes de sol posees sur l'herbe : les deux plus presentes en ce point.
          let c1 = -1, c2 = -1, p1 = 0, p2 = 0, water = 0, dirt = 0;
          for (let c = 0; c < classes.length; c++) {
            const f = classes[c]!.field;
            const v = f[i00]! * w00 + f[i10]! * w10 + f[i01]! * w01 + f[i11]! * w11;
            const cls = classes[c]!.cls;
            if (cls === G_WATER) water = v;
            else if (cls === G_DIRT) dirt = v;
            if (v > p1) { c2 = c1; p2 = p1; c1 = cls; p1 = v; }
            else if (v > p2) { c2 = cls; p2 = v; }
          }
          let r = grass[0], gr = grass[1], b = grass[2];
          if (c2 >= 0 && p2 > CLASS_THRESHOLD - 0.3) {
            const k = Math.min(1, Math.max(0, (p2 - CLASS_THRESHOLD) * aa + 0.5));
            const col = GROUND_RGB[c2]!;
            r += (col[0] - r) * k; gr += (col[1] - gr) * k; b += (col[2] - b) * k;
          }
          let top = 0;
          if (c1 >= 0 && p1 > CLASS_THRESHOLD - 0.3) {
            top = Math.min(Math.min(1, Math.max(0, (p1 - CLASS_THRESHOLD) * aa + 0.5)), Math.min(1, Math.max(0, (p1 - p2) * aa * 0.5 + 0.5)));
            const col = GROUND_RGB[c1]!;
            r += (col[0] - r) * top; gr += (col[1] - gr) * top; b += (col[2] - b) * top;
          }
          const toneAt = tone[i00]! * w00 + tone[i10]! * w10 + tone[i01]! * w01 + tone[i11]! * w11;
          const inWater = c1 === G_WATER ? top : 0;
          if (inWater > 0.5) {
            // Rive claire : l'eau s'eclaircit vers son bord.
            const k = Math.min(1, Math.max(0, (CLASS_THRESHOLD + 0.38 - water) / 0.38));
            r += (WATER_SHALLOW[0] - r) * k; gr += (WATER_SHALLOW[1] - gr) * k; b += (WATER_SHALLOW[2] - b) * k;
          } else {
            // Nuance lente du sol (herbe surtout), berge assombrie au bord de l'eau, fin lisere le long d'un chemin.
            const onGrass = 1 - top;
            let m = 0.95 + 0.10 * toneAt + onGrass * (-0.06 + 0.12 * toneAt);
            if (water > 0.1) m *= 1 - 0.32 * Math.min(1, (water - 0.1) / (CLASS_THRESHOLD - 0.1));
            if (c1 !== G_DIRT || top < 0.5) { if (dirt > 0.16) m *= 1 - 0.17 * Math.min(1, (dirt - 0.16) / (CLASS_THRESHOLD - 0.16)); }
            r *= m; gr *= m; b *= m;
          }
          // Relief : niveau interpole (clarte) et pente vers le sud-est (ombrage, lumiere du nord-ouest).
          const l00 = level[i00]!, l10 = level[i10]!, l01 = level[i01]!, l11 = level[i11]!;
          const lv = l00 * w00 + l10 * w10 + l01 * w01 + l11 * w11;
          const dx = (1 - fz) * (l10 - l00) + fz * (l11 - l01);
          const dz = (1 - a) * (l01 - l00) + a * (l11 - l10);
          let light = 1 + 0.055 * lv + Math.min(0.19, Math.max(-0.27, (dx + dz) * 0.35));
          if (c1 === G_FORD && top > 0.5) {
            // Galets en quinconce dans le gué. Leur taille reste identique lors d'une repeinte locale.
            const wx = xa + (p + 0.5) / K, wz = band + (q + 0.5) / K;
            const row = Math.floor(wz / 1.65), u = wx / 2.15 + (row & 1) * 0.5;
            const ex = (u - Math.floor(u) - 0.5) * 2.15, ez = wz - (row + 0.5) * 1.65;
            const pebble = Math.max(0, Math.min(1, (1 - (ex * ex * 4.8 + ez * ez * 16)) * 1.8)) * top;
            r += (217 - r) * pebble; gr += (218 - gr) * pebble; b += (172 - b) * pebble;
          }
          if (inWater > 0.5 || c1 === G_FORD) light = 1;
          else if (Math.abs(dx) + Math.abs(dz) > 0.09) {
            // Une ligne à mi-hauteur de chaque gradin, estompée selon la pente et la résolution du fond.
            const width = Math.min(0.23, (Math.abs(dx) + Math.abs(dz)) * (0.20 + 0.5 / K));
            const contour = Math.max(0, 1 - Math.abs(lv - Math.floor(lv) - 0.5) / width);
            light *= 1 - 0.26 * contour;
          }
          // Foret : masse sombre, lisiere plus sombre encore, interieur nuance par le grain des frondaisons.
          const f = soft[i00]! * w00 + soft[i10]! * w10 + soft[i01]! * w01 + soft[i11]! * w11;
          if (f > FOREST_THRESHOLD - 0.1) {
            const k = Math.min(1, Math.max(0, (f - FOREST_THRESHOLD) * aa * 1.3 + 0.5));
            const core = Math.min(1, Math.max(0, (f - 0.42) / 0.4));
            const rim = Math.min(1, core * 2.5);
            const canopyLight = (soft[i11]! - soft[i00]!) * 0.16;
            const shade = 0.84 + canopyLight + 0.32 * (grain[i00]! * w00 + grain[i10]! * w10 + grain[i01]! * w01 + grain[i11]! * w11);
            const fr = (FOREST_EDGE[0] + (FOREST_RGB[0] - FOREST_EDGE[0]) * rim + (FOREST_CORE[0] - FOREST_RGB[0]) * core) * shade;
            const fg = (FOREST_EDGE[1] + (FOREST_RGB[1] - FOREST_EDGE[1]) * rim + (FOREST_CORE[1] - FOREST_RGB[1]) * core) * shade;
            const fb = (FOREST_EDGE[2] + (FOREST_RGB[2] - FOREST_EDGE[2]) * rim + (FOREST_CORE[2] - FOREST_RGB[2]) * core) * shade;
            r += (fr - r) * k; gr += (fg - gr) * k; b += (fb - b) * k;
            light = 1 + (light - 1) * (1 - 0.4 * k);
          }
          r *= light; gr *= light; b *= light;
          // Bord du monde : fondu vers le vide.
          const edge = Math.min(1, Math.max(0, (cov - 0.5) * aa + 0.5));
          data[o] = VOID_RGB[0] + (Math.min(255, r) - VOID_RGB[0]) * edge;
          data[o + 1] = VOID_RGB[1] + (Math.min(255, gr) - VOID_RGB[1]) * edge;
          data[o + 2] = VOID_RGB[2] + (Math.min(255, b) - VOID_RGB[2]) * edge;
          data[o + 3] = 255;
        }
      }
      this.baseCtx.putImageData(image, xa * K, band * K);
    }
    this.drawTerrainMarks(xa, za, xb, zb);
  }

  /** Traits d'encre sur le fond en cache, toujours sous le brouillard. Une coupe d'arbre ne repeint que sa zone. */
  private drawTerrainMarks(x0: number, z0: number, x1: number, z1: number): void {
    const t = this.terrain!;
    const ctx = this.baseCtx, k = this.basePx;
    const near = (x: number, z: number, pad: number): boolean =>
      x + pad >= t.minX + x0 && x - pad <= t.minX + x1 && z + pad >= t.minZ + z0 && z - pad <= t.minZ + z1;
    ctx.save();
    ctx.setTransform(k, 0, 0, k, -t.minX * k, -t.minZ * k);
    ctx.beginPath(); ctx.rect(t.minX + x0, t.minZ + z0, x1 - x0, z1 - z0); ctx.clip();
    // Deux facettes pour une cime. Dans une futaie dense, leurs pointes dessinent la lisière.
    ctx.beginPath();
    for (const { id, x, z, r } of t.canopies) {
      if (this.depleted.has(id) || !near(x, z, r * 2)) continue;
      ctx.moveTo(x, z - r); ctx.lineTo(x + r, z - 0.13 * r); ctx.lineTo(x + 0.48 * r, z + r);
      ctx.lineTo(x - 0.68 * r, z + 0.62 * r); ctx.lineTo(x - r, z - 0.15 * r); ctx.closePath();
    }
    ctx.fillStyle = 'rgba(25,58,44,0.70)'; ctx.fill();
    ctx.beginPath();
    for (const { id, x, z, r } of t.canopies) {
      if (this.depleted.has(id) || !near(x, z, r * 2)) continue;
      ctx.moveTo(x, z - r); ctx.lineTo(x + 0.40 * r, z - 0.33 * r);
      ctx.lineTo(x - 0.52 * r, z + 0.32 * r); ctx.lineTo(x - r, z - 0.15 * r); ctx.closePath();
    }
    ctx.fillStyle = 'rgba(173,197,137,0.56)'; ctx.fill();
    ctx.lineCap = 'round';
    for (const fall of t.waterfalls) {
      const { x, z, dx, dz } = fall;
      if (!near(x, z, fall.width + 2)) continue;
      const half = Math.min(2, fall.width * 0.45);
      ctx.beginPath();
      ctx.moveTo(x - dz * half, z + dx * half); ctx.lineTo(x + dz * half, z - dx * half);
      for (const offset of [-0.75 * half, 0, 0.75 * half]) {
        const fx = x + dz * offset, fz = z - dx * offset, drop = offset === 0 ? 1.35 : 0.90;
        ctx.moveTo(fx, fz); ctx.lineTo(fx + dx * drop, fz + dz * drop);
      }
      ctx.strokeStyle = '#376c77'; ctx.lineWidth = 0.60; ctx.stroke();
      ctx.strokeStyle = '#d7e8d8'; ctx.lineWidth = 0.28; ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Brouillard : relit la grille de jeu ; seules les lignes touchees par un changement sont recalculees.
   * Deux temps. (1) Voile de chaque case (fogBase) : noir opaque si elle est inexploree OU voisine d'une case
   * inexploree de la carte, voile sombre si elle est exploree hors vision, rien si elle est visible.
   * (2) Adoucissement (moyenne ponderee 3 x 3) ecrit dans l'image, SANS jamais eclaircir une case noire : une case
   * inexploree et ses huit voisines restent a 255, donc tout le carre de la case inexploree reste noir une fois
   * l'image lissee au dessin. Le fondu se fait entierement DANS le terrain connu (il commence une case apres la
   * limite), jamais sur du terrain inconnu.
   */
  private refreshFog(fog: MinimapFog | null): void {
    const t = this.terrain;
    const image = this.fogImage;
    if (!t || !image) return;
    const t0 = performance.now();
    const { inside, width, height } = t;
    const shown = this.shown;
    const rowMin = this.rowMin, rowMax = this.rowMax;
    rowMin.fill(width);
    rowMax.fill(-1);
    let changed = 0;
    for (let z = 0; z < height; z++) {
      // Ligne de la grille du brouillard correspondante (hors grille : inexplore).
      const fz = fog ? z + t.minZ - fog.minZ : -1;
      const rowOk = fog !== null && fz >= 0 && fz < fog.height;
      const fogRow = rowOk ? fz * fog!.width + (t.minX - fog!.minX) : 0;
      for (let x = 0; x < width; x++) {
        const i = z * width + x;
        let state = 0;
        if (!fog) state = FOG_VISIBLE;
        else if (rowOk) {
          const fxi = x + t.minX - fog.minX;
          if (fxi >= 0 && fxi < fog.width) state = fog.state[fogRow + x]!;
        }
        if (!inside[i]) state = 0;
        if (shown[i] === state) continue;
        shown[i] = state;
        changed++;
        if (x < rowMin[z]!) rowMin[z] = x;
        if (x > rowMax[z]!) rowMax[z] = x;
      }
    }
    if (changed > 0) {
      const base = this.fogBase;
      const data = image.data;
      /** Etendue [a, b] des colonnes a refaire sur la ligne z, a `reach` cases d'un changement ; b < 0 : rien. */
      const span = (z: number, reach: number): [number, number] => {
        let a = width, b = -1;
        for (let dz = -reach; dz <= reach; dz++) {
          const zz = z + dz;
          if (zz < 0 || zz >= height || rowMax[zz]! < 0) continue;
          if (rowMin[zz]! < a) a = rowMin[zz]!;
          if (rowMax[zz]! > b) b = rowMax[zz]!;
        }
        return b < 0 ? [0, -1] : [Math.max(0, a - reach), Math.min(width - 1, b + reach)];
      };
      // (1) Le voile d'une case depend des etats a deux cases (debord d'une, bord de la carte une de plus).
      for (let z = 0; z < height; z++) {
        const [a, b] = span(z, 2);
        for (let x = a; x <= b; x++) base[z * width + x] = this.fogAlpha(x, z);
      }
      // (2) Adoucissement : une case de plus.
      let y0 = height, y1 = -1, xMin = width, xMax = -1;
      for (let z = 0; z < height; z++) {
        const [a, b] = span(z, 3);
        if (b < a) continue;
        if (z < y0) y0 = z;
        if (z > y1) y1 = z;
        if (a < xMin) xMin = a;
        if (b > xMax) xMax = b;
        const zu = Math.max(0, z - 1) * width, zm = z * width, zd = Math.min(height - 1, z + 1) * width;
        for (let x = a; x <= b; x++) {
          const xl = Math.max(0, x - 1), xr = Math.min(width - 1, x + 1);
          const sum = base[zu + xl]! + 2 * base[zu + x]! + base[zu + xr]! + 2 * base[zm + xl]! + 4 * base[zm + x]! + 2 * base[zm + xr]! + base[zd + xl]! + 2 * base[zd + x]! + base[zd + xr]!;
          data[(zm + x) * 4 + 3] = base[zm + x] === 255 ? 255 : sum / 16;
        }
      }
      if (y1 >= y0) this.fogCtx.putImageData(image, 0, 0, xMin, y0, xMax - xMin + 1, y1 - y0 + 1);
    }
    this.stats.fogMs = performance.now() - t0;
    this.stats.fogChanged = changed;
    this.stats.fogRuns++;
  }

  /** Voile (0..255, avant adoucissement) d'une case DE LA CARTE d'apres son etat et celui de ses huit voisines
   *  de la carte. */
  private landFogAlpha(x: number, z: number): number {
    const t = this.terrain!;
    const { width, height, inside } = t;
    const shown = this.shown;
    const state = shown[z * width + x]!;
    if (state === 0 || state === 255) return 255;
    for (let dz = -1; dz <= 1; dz++) {
      const zz = z + dz;
      if (zz < 0 || zz >= height) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx;
        if (xx < 0 || xx >= width) continue;
        const j = zz * width + xx;
        if (inside[j] && (shown[j] === 0 || shown[j] === 255)) return 255;
      }
    }
    return state === FOG_VISIBLE ? 0 : EXPLORED_ALPHA;
  }

  /** Voile d'une case : celui de la carte, ou, hors de la carte, le plus faible de ses voisines de la carte (le
   *  bord du monde connu n'est pas assombri par le vide ; loin de la carte : noir). */
  private fogAlpha(x: number, z: number): number {
    const t = this.terrain!;
    const { width, height, inside } = t;
    if (inside[z * width + x]) return this.landFogAlpha(x, z);
    let best = 255;
    for (let dz = -1; dz <= 1; dz++) {
      const zz = z + dz;
      if (zz < 0 || zz >= height) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx;
        if (xx < 0 || xx >= width || !inside[zz * width + xx]) continue;
        const a = this.landFogAlpha(xx, zz);
        if (a < best) best = a;
      }
    }
    return best;
  }

  /** Vrai si la case du point monde (x, z) est deja exploree ET montree par la carte (symboles : jamais sur du
   *  terrain inconnu, ni sur la bande noire qui deborde d'une case sur le terrain connu : un symbole n'apparait
   *  qu'avec le terrain qui le porte). */
  private knownAt(x: number, z: number): boolean {
    const t = this.terrain!;
    const cx = Math.floor(x) - t.minX, cz = Math.floor(z) - t.minZ;
    if (cx < 0 || cz < 0 || cx >= t.width || cz >= t.height) return false;
    const s = this.shown[cz * t.width + cx]!;
    if (this.fogBase[cz * t.width + cx] === 255) return false;
    return s === FOG_EXPLORED || s === FOG_VISIBLE;
  }

  /** Ne repeint que lorsque le sol publie un nouveau tracé (pose ou destruction). */
  private cachePaths(field: CartographicPathField, terrain: MinimapTerrain): void {
    if (this.lastPaths === field) return;
    const scale = Math.min(4, 768 / Math.max(field.width, field.height));
    const canvas = this.pathsCanvas;
    canvas.width = Math.max(1, Math.ceil(field.width * scale));
    canvas.height = Math.max(1, Math.ceil(field.height * scale));
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(canvas.width, canvas.height);
    const soil = GROUND_RGB[G_DIRT]!;
    for (let y = 0; y < canvas.height; y++) {
      const v = (y + 0.5) / canvas.height;
      const gz = Math.floor(field.minZ + v * field.height) - terrain.minZ;
      if (gz < 0 || gz >= terrain.height) continue;
      const sy = Math.max(0, v * field.h - 0.5);
      const row = Math.floor(sy) * field.w;
      const nextRow = Math.min(row + field.w, (field.h - 1) * field.w);
      const fy = sy - Math.floor(sy);
      for (let x = 0; x < canvas.width; x++) {
        const u = (x + 0.5) / canvas.width;
        const gx = Math.floor(field.minX + u * field.width) - terrain.minX;
        const cell = gz * terrain.width + gx;
        if (gx < 0 || gx >= terrain.width || !terrain.inside[cell]) continue;
        const ground = terrain.ground[cell];
        if (ground === G_WATER || ground === G_FORD || ground === G_LAVA) continue;
        const sx = Math.max(0, u * field.w - 0.5);
        const ix = Math.floor(sx), ix1 = Math.min(ix + 1, field.w - 1);
        const fx = sx - ix;
        const a = field.data[4 * (row + ix)]! * (1 - fx) + field.data[4 * (row + ix1)]! * fx;
        const b = field.data[4 * (nextRow + ix)]! * (1 - fx) + field.data[4 * (nextRow + ix1)]! * fx;
        const depth = field.edgeByte - (a + (b - a) * fy);
        if (depth < -12) continue;
        const shade = 0.76 + 0.24 * Math.min(1, Math.max(0, depth / 28));
        const p = (y * canvas.width + x) * 4;
        image.data[p] = soil[0] * shade;
        image.data[p + 1] = soil[1] * shade;
        image.data[p + 2] = soil[2] * shade;
        image.data[p + 3] = 255 * Math.min(1, (depth + 12) / 24);
      }
    }
    ctx.putImageData(image, 0, 0);
    this.lastPaths = field;
  }

  private draw(frame: MinimapFrame, now: number): void {
    const t = this.terrain;
    if (!t) return;
    const t0 = performance.now();
    // Pendant un glisser : la vue de l'appui, inchangee.
    const v = this.frozen ?? this.viewFor(frame);
    this.view = v;
    const ctx = this.ctx;
    const W = this.canvas.width;
    const half = W / 2;
    const s = half / v.r;
    const px = (x: number): number => half + (x - v.cx) * s;
    const pz = (z: number): number => half + (z - v.cz) * s;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, W);
    ctx.save();
    // Tout le contenu est decoupe dans le disque : rien dans les coins.
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#06070a';
    ctx.fillRect(0, 0, W, W);
    // Fond en cache puis brouillard : seule la partie vue par le disque (aucun recalcul au zoom ni au deplacement).
    const x0 = Math.max(t.minX, v.cx - v.r), x1 = Math.min(t.minX + t.width, v.cx + v.r);
    const z0 = Math.max(t.minZ, v.cz - v.r), z1 = Math.min(t.minZ + t.height, v.cz + v.r);
    if (x1 > x0 && z1 > z0) {
      const K = this.basePx;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.base, (x0 - t.minX) * K, (z0 - t.minZ) * K, (x1 - x0) * K, (z1 - z0) * K, px(x0), pz(z0), (x1 - x0) * s, (z1 - z0) * s);
      const paths = frame.paths;
      if (paths && paths.minX < x1 && paths.minX + paths.width > x0 && paths.minZ < z1 && paths.minZ + paths.height > z0) {
        this.cachePaths(paths, t);
        ctx.drawImage(this.pathsCanvas, px(paths.minX), pz(paths.minZ), paths.width * s, paths.height * s);
      }
      ctx.drawImage(this.fogCanvas, x0 - t.minX, z0 - t.minZ, x1 - x0, z1 - z0, px(x0), pz(z0), (x1 - x0) * s, (z1 - z0) * s);
    }
    const dpr = this.dpr();
    const unit = dpr * (this.size / 200);
    // Vue eloignee : symboles et reperes retrecissent (0,6 au plus loin), pour garder la carte lisible.
    const far = Math.min(1, Math.max(0.6, 0.55 + 0.45 * (s / dpr) / 3.2));
    const margin = 7 * unit;
    const off = (x: number, z: number): boolean => Math.abs(px(x) - half) > half + margin || Math.abs(pz(z) - half) > half + margin;

    // --- Symboles des ressources connues et des camps decouverts.
    let symbols = 0;
    const cell = 6.5 * unit * far;
    const taken = new Set<number>();
    const bucket = (kind: number, x: number, z: number): boolean => {
      // Un symbole par type et par pave d'ecran : des sources voisines n'empilent pas leurs symboles.
      const key = kind * 4_000_000 + Math.floor(pz(z) / cell) * 2000 + Math.floor(px(x) / cell);
      if (taken.has(key)) return false;
      taken.add(key);
      return true;
    };
    for (const src of t.sources) {
      if (this.depleted.has(src.id) || off(src.x, src.z) || (frame.fog && !this.knownAt(src.x, src.z))) continue;
      if (!bucket(src.kind === 'stone' ? 1 : src.kind === 'gold' ? 2 : src.kind === 'fish' ? 4 : 3, src.x, src.z)) continue;
      const k = unit * far * (src.small ? 0.7 : 1);
      if (src.kind === 'stone') this.drawStone(px(src.x), pz(src.z), 3.6 * k, unit);
      else if (src.kind === 'gold') this.drawGold(px(src.x), pz(src.z), 3.1 * k, unit);
      else if (src.kind === 'fish') this.drawFish(px(src.x), pz(src.z), 2.4 * unit * far, unit);
      else this.drawBerry(px(src.x), pz(src.z), 1.9 * unit * far, unit);
      symbols++;
    }
    for (const camp of frame.camps ?? []) {
      if (off(camp.x, camp.z)) continue;
      this.drawCamp(px(camp.x), pz(camp.z), 4.4 * unit * Math.max(0.75, far), unit, camp.cleared);
      symbols++;
    }
    this.stats.symbols = symbols;

    // --- Reperes. Du moins important au plus important : murs, batiments, unites, ennemis, Hotel de ville, Heros.
    const square = (x: number, z: number, h: number, fill: string, stroke: string): void => {
      ctx.fillStyle = fill;
      ctx.fillRect(px(x) - h, pz(z) - h, h * 2, h * 2);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(1, 0.7 * unit);
      ctx.strokeRect(px(x) - h, pz(z) - h, h * 2, h * 2);
    };
    // Bois sur fond d'encre. Les portes interrompent la ligne à leurs deux vrais montants.
    ctx.lineCap = 'round';
    ctx.fillStyle = '#665136';
    const wallWidth = Math.min(2.5 * unit, Math.max(1.35 * unit, s * 0.7));
    ctx.beginPath();
    for (const d of frame.dots) {
      if (d.kind !== 'wall' || d.doorOpen !== undefined) continue;
      if (d.line) { ctx.moveTo(px(d.line.ax), pz(d.line.az)); ctx.lineTo(px(d.line.bx), pz(d.line.bz)); }
      else { const h = Math.min(1.3 * unit, Math.max(0.7 * unit, s * 0.5)); ctx.fillRect(px(d.x) - h, pz(d.z) - h, h * 2, h * 2); }
    }
    ctx.strokeStyle = '#423a2b';
    ctx.lineWidth = wallWidth;
    ctx.stroke();
    ctx.strokeStyle = '#c9ac75';
    ctx.lineWidth = wallWidth * 0.44;
    ctx.stroke();
    ctx.lineCap = 'butt';
    for (const d of frame.dots) {
      if (d.doorOpen === undefined || !d.line) continue;
      const { ax, az, bx, bz } = d.line;
      const length = Math.hypot(bx - ax, bz - az);
      if (!length) continue;
      const tick = Math.min(2.9 * unit, Math.max(1.5 * unit, 0.8 * s));
      const nx = (az - bz) * tick / length, nz = (bx - ax) * tick / length;
      ctx.beginPath();
      if (!d.doorOpen) { ctx.moveTo(px(ax), pz(az)); ctx.lineTo(px(bx), pz(bz)); }
      ctx.moveTo(px(ax) - nx, pz(az) - nz); ctx.lineTo(px(ax) + nx, pz(az) + nz);
      ctx.moveTo(px(bx) - nx, pz(bz) - nz); ctx.lineTo(px(bx) + nx, pz(bz) + nz);
      ctx.strokeStyle = '#40321f'; ctx.lineWidth = 2.45 * unit * far; ctx.stroke();
      ctx.strokeStyle = '#ffdb91'; ctx.lineWidth = 1.15 * unit * far; ctx.stroke();
    }
    for (const d of frame.dots) {
      if ((d.kind !== 'building' && d.kind !== 'townhall') || off(d.x, d.z)) continue;
      if (s >= 1.65 * unit && d.plots?.length) {
        let largest = d.plots[0]!;
        for (const plot of d.plots) {
          if (plot.halfW * plot.halfD > largest.halfW * largest.halfD) largest = plot;
          const hw = plot.halfW * s, hd = plot.halfD * s;
          ctx.save();
          ctx.transform(plot.cos, -plot.sin, plot.sin, plot.cos, px(plot.x), pz(plot.z));
          ctx.fillStyle = '#477fb2'; ctx.fillRect(-hw, -hd, 2 * hw, 2 * hd);
          ctx.fillStyle = '#81b8de'; ctx.fillRect(-hw, -hd, 2 * hw, hd);
          ctx.strokeStyle = '#233447'; ctx.lineWidth = Math.max(0.8 * unit, 1);
          ctx.strokeRect(-hw, -hd, 2 * hw, 2 * hd);
          ctx.restore();
        }
        if (d.kind === 'building' && d.mark && v.r <= 24) {
          const diameter = Math.min(20 * unit, 1.65 * s * Math.min(largest.halfW, largest.halfD));
          if (diameter >= 7 * dpr) this.drawBuildingMark(d.mark, px(largest.x), pz(largest.z), diameter);
        }
      } else if (d.kind === 'building') {
        square(d.x, d.z, Math.min(2.6 * unit, Math.max(1.7 * unit * far, s * 0.9)), '#65a4de', '#233447');
      }
    }
    // Unites : regroupees par pave d'ecran (une armee serree = un repere plus gros, pas un amas illisible).
    let groups = 0;
    const cluster = (kind: MinimapDotKind, fill: string, stroke: string, radius: number): void => {
      const size = 4.6 * unit * far;
      const sums = new Map<number, [number, number, number]>();
      for (const d of frame.dots) {
        if (d.kind !== kind || off(d.x, d.z)) continue;
        const x = px(d.x), z = pz(d.z);
        const key = Math.floor(z / size) * 4000 + Math.floor(x / size);
        const g = sums.get(key);
        if (g) { g[0] += x; g[1] += z; g[2]++; }
        else sums.set(key, [x, z, 1]);
      }
      for (const [gx, gz, n] of sums.values()) {
        const r = radius * Math.min(2, 1 + 0.32 * Math.log2(n));
        ctx.beginPath();
        if (kind === 'unit') {
          const x = gx / n, z = gz / n;
          ctx.moveTo(x, z - r); ctx.lineTo(x + r, z); ctx.lineTo(x, z + r); ctx.lineTo(x - r, z); ctx.closePath();
        } else ctx.arc(gx / n, gz / n, r, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = Math.max(1, 0.6 * unit);
        ctx.strokeStyle = stroke;
        ctx.stroke();
        groups++;
      }
    };
    cluster('worker', '#b2ecf2', '#1b3d43', 1.7 * unit * far);
    cluster('unit', '#83d7ff', '#142c43', 2.3 * unit * far);
    for (const d of frame.dots) if (d.kind === 'enemyBuilding' && !off(d.x, d.z)) square(d.x, d.z, 2.1 * unit * far, '#d2432f', '#2a0a08');
    cluster('enemy', '#ff5a3c', '#3a0a04', 1.8 * unit * far);
    this.stats.groups = groups;
    for (const d of frame.dots) if (d.kind === 'townhall' && !off(d.x, d.z)) this.drawTownhall(px(d.x), pz(d.z), 4.6 * unit * Math.max(0.8, far), unit);
    for (const d of frame.dots) {
      if (d.kind !== 'hero' || off(d.x, d.z)) continue;
      // Heros : losange dore cerne de sombre.
      const r = 4.2 * unit * Math.max(0.8, far);
      const x = px(d.x), z = pz(d.z);
      ctx.beginPath(); ctx.moveTo(x, z - r); ctx.lineTo(x + r, z); ctx.lineTo(x, z + r); ctx.lineTo(x - r, z); ctx.closePath();
      ctx.fillStyle = '#ffd24a'; ctx.fill();
      ctx.strokeStyle = '#1a1206'; ctx.lineWidth = Math.max(1, unit); ctx.stroke();
    }
    // Zone cadree par la camera : geometrie exacte, trait fin et discret.
    if (frame.view && frame.view.length >= 3) {
      ctx.beginPath();
      frame.view.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p.x), pz(p.z)) : ctx.lineTo(px(p.x), pz(p.z))));
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(1.5, 1.5 * unit);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.stroke();
      ctx.lineWidth = Math.max(1, 0.75 * unit);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.stroke();
    }
    this.drawAlerts(now, px, pz, half, unit);
    // Bord du disque legerement assombri (la carte s'efface sous le contour dore), puis repere du nord.
    const rim = ctx.createRadialGradient(half, half, half * 0.82, half, half, half);
    rim.addColorStop(0, 'rgba(4, 6, 12, 0)');
    rim.addColorStop(1, 'rgba(4, 6, 12, 0.42)');
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, W, W);
    this.drawNorth(half, unit);
    ctx.restore();
    this.stats.drawMs = performance.now() - t0;
    this.stats.draws++;
  }

  /** Gisement de pierre : petit rocher gris a facette claire. */
  private drawStone(x: number, z: number, r: number, unit: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x - r, z + r * 0.7); ctx.lineTo(x - r * 0.45, z - r * 0.75); ctx.lineTo(x + r * 0.3, z - r * 0.45); ctx.lineTo(x + r, z + r * 0.7);
    ctx.closePath();
    ctx.fillStyle = '#c9ccd2';
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, 0.7 * unit);
    ctx.strokeStyle = '#22252b';
    ctx.stroke();
  }

  /** Gisement d'or : pepite ronde doree, reflet clair. */
  private drawGold(x: number, z: number, r: number, unit: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.arc(x, z, r, 0, Math.PI * 2);
    ctx.fillStyle = '#f6c945';
    ctx.fill();
    ctx.lineWidth = Math.max(1, 0.7 * unit);
    ctx.strokeStyle = '#4a3206';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - r * 0.3, z - r * 0.3, r * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3b8';
    ctx.fill();
  }

  /** Banc de poissons (2026-12-04) : petit poisson bleu clair (corps ovale et queue), cerne sombre, lisible sur l'eau. */
  private drawFish(x: number, z: number, r: number, unit: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.ellipse(x - r * 0.15, z, r, r * 0.55, 0, 0, Math.PI * 2);
    ctx.moveTo(x + r * 0.7, z);
    ctx.lineTo(x + r * 1.35, z - r * 0.6);
    ctx.lineTo(x + r * 1.35, z + r * 0.6);
    ctx.closePath();
    ctx.fillStyle = '#bfe8f5';
    ctx.fill();
    ctx.lineWidth = Math.max(1, 0.55 * unit);
    ctx.strokeStyle = '#0d3140';
    ctx.stroke();
  }

  /** Buisson de baies : petite baie rouge. */
  private drawBerry(x: number, z: number, r: number, unit: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.arc(x, z, r, 0, Math.PI * 2);
    ctx.fillStyle = '#e0395e';
    ctx.fill();
    ctx.lineWidth = Math.max(1, 0.55 * unit);
    ctx.strokeStyle = '#3d0a18';
    ctx.stroke();
  }

  /** Camp neutre decouvert : tente (triangle a ouverture sombre), rouge tant qu'il est defendu, grise une fois
   *  nettoye. */
  private drawCamp(x: number, z: number, r: number, unit: number, cleared: boolean): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x, z - r); ctx.lineTo(x + r, z + r * 0.75); ctx.lineTo(x - r, z + r * 0.75);
    ctx.closePath();
    ctx.fillStyle = cleared ? '#8d939b' : '#c2311f';
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, 0.9 * unit);
    ctx.strokeStyle = cleared ? '#1c1f24' : '#2a0704';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, z - r * 0.1); ctx.lineTo(x + r * 0.32, z + r * 0.75); ctx.lineTo(x - r * 0.32, z + r * 0.75);
    ctx.closePath();
    ctx.fillStyle = cleared ? '#2c3037' : '#3a0c06';
    ctx.fill();
  }

  /** Un seul symbole par bâtiment, orienté vers le nord et contenu dans son toit. */
  private drawBuildingMark(mark: BuildingMark, x: number, y: number, size: number): void {
    const ctx = this.ctx, shape = this.symbols[mark];
    ctx.save();
    ctx.translate(x - size / 2, y - size / 2);
    ctx.scale(size / 24, size / 24);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = '#172d3a';
    ctx.fillStyle = mark === 'shield' ? '#f6d69d' : '#fff1cb';
    ctx.stroke(shape); ctx.fill(shape);
    if (mark === 'swords') {
      ctx.translate(24, 0); ctx.scale(-1, 1);
      ctx.fillStyle = '#f2f7f5';
      ctx.stroke(shape); ctx.fill(shape);
    }
    ctx.restore();
  }

  /** Hotel de ville : blason bleu en forme de maison, cerne de blanc puis de sombre, porte claire. */
  private drawTownhall(x: number, z: number, r: number, unit: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x - r, z + r * 0.9); ctx.lineTo(x - r, z - r * 0.15); ctx.lineTo(x, z - r); ctx.lineTo(x + r, z - r * 0.15); ctx.lineTo(x + r, z + r * 0.9);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, 2.6 * unit);
    ctx.strokeStyle = '#0a1530';
    ctx.stroke();
    ctx.fillStyle = '#2f6fe0';
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, 1.1 * unit);
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - r * 0.24, z + r * 0.2, r * 0.48, r * 0.7);
  }

  /** Repere du nord : petite fleche doree et « N », en haut du disque. */
  private drawNorth(half: number, unit: number): void {
    const ctx = this.ctx;
    const top = 5.5 * unit;
    const w = 3.1 * unit;
    ctx.beginPath();
    ctx.moveTo(half, top); ctx.lineTo(half + w, top + 5.2 * unit); ctx.lineTo(half, top + 3.9 * unit); ctx.lineTo(half - w, top + 5.2 * unit);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, 1.8 * unit);
    ctx.strokeStyle = 'rgba(8, 11, 19, 0.9)';
    ctx.stroke();
    ctx.fillStyle = '#f2cf78';
    ctx.fill();
    ctx.font = `700 ${Math.round(8.5 * unit)}px Georgia, 'Times New Roman', serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = Math.max(2, 2 * unit);
    ctx.strokeText('N', half, top + 6.4 * unit);
    ctx.fillText('N', half, top + 6.4 * unit);
  }

  /** Alertes en cours : anneaux orange qui s'elargissent a la position de l'allie touche ; hors du disque, fleche
   *  au bord dans sa direction. Retient leur position dessinee pour le clic. */
  private drawAlerts(now: number, px: (x: number) => number, pz: (z: number) => number, half: number, unit: number): void {
    const ctx = this.ctx;
    this.alertSpots = [];
    for (const a of this.alerts) {
      const age = now - a.at;
      if (age < 0 || age >= MINIMAP_ALERT_MS) continue;
      const k = age / MINIMAP_ALERT_MS;
      const fade = 1 - k * k;
      let x = px(a.x);
      let z = pz(a.z);
      const dx = x - half;
      const dz = z - half;
      const d = Math.hypot(dx, dz);
      const edge = half - 8 * unit;
      if (d > edge) {
        // Hors du disque (ou contre son bord) : fleche pulsante sur le bord, pointee vers le lieu.
        const ux = dx / d, uz = dz / d;
        x = half + ux * edge;
        z = half + uz * edge;
        const pulse = 0.55 + 0.45 * Math.abs(Math.sin(age / 180));
        const r = 6.5 * unit;
        ctx.beginPath();
        ctx.moveTo(x + ux * r, z + uz * r);
        ctx.lineTo(x - ux * r * 0.6 - uz * r * 0.85, z - uz * r * 0.6 + ux * r * 0.85);
        ctx.lineTo(x - ux * r * 0.6 + uz * r * 0.85, z - uz * r * 0.6 - ux * r * 0.85);
        ctx.closePath();
        ctx.globalAlpha = fade * pulse;
        ctx.fillStyle = '#ff6a2a';
        ctx.fill();
        ctx.lineWidth = Math.max(1, unit);
        ctx.strokeStyle = '#2a0a04';
        ctx.stroke();
      } else {
        // Deux anneaux decales qui s'elargissent, et un point fixe au lieu touche.
        for (const offset of [0, 0.5]) {
          const p = (k * 3 + offset) % 1;
          ctx.globalAlpha = fade * (1 - p);
          ctx.beginPath();
          ctx.arc(x, z, (3 + 13 * p) * unit, 0, Math.PI * 2);
          ctx.lineWidth = Math.max(1.5, 1.6 * unit);
          ctx.strokeStyle = '#ff5a1f';
          ctx.stroke();
        }
        ctx.globalAlpha = fade;
        ctx.beginPath();
        ctx.arc(x, z, 2.2 * unit, 0, Math.PI * 2);
        ctx.fillStyle = '#ffb02e';
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      this.alertSpots.push({ x: a.x, z: a.z, px: x, pz: z });
    }
  }
}
