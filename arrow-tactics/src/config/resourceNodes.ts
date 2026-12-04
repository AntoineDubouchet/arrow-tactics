import { obstacleBounds, obstacleCenter, type ObstacleBounds, type ObstacleDef } from './constants';
import { FISH_SCHOOL } from '../data/resources';

/**
 * Sources de ressources (2026-11-01, direction Hero RTS) : les DECORS de la
 * carte exploitables. Un arbre donne du bois, un rocher (gros gisement) de la
 * pierre, un rocher marque `ore: 'gold'` de l'or, un buisson de baies
 * (`propModel: 'berry_bush'`, 2026-11-22, G64) de la nourriture. Quantite finie pour toutes
 * (HARVEST_NODE_KINDS, data/resources.ts, decomptee par la simulation).
 * Le buisson de baies bloque sa case comme un arbre et la libere epuise.
 *
 * BLOQUANTES (2026-11-02) : les cases d'un arbre ET d'un gros gisement
 * (pierre, or) bloquent les unites terrestres et la construction
 * (resourceNodeCells). Epuisee, la source libere ses cases (gravats ou
 * souche non bloquants). PROVISOIRE.
 */
/** Ressources du STOCK de la ville hors or (RunState.resources) : bois, pierre et, depuis le 2026-11-22
 *  (G64, demande d'Antoine), nourriture. Toutes deposees a un point de collecte avant de compter. */
export type ResourceKind = 'wood' | 'stone' | 'food';
export const RESOURCE_KINDS: readonly ResourceKind[] = ['food', 'wood', 'stone'];
export const RESOURCE_LABELS: Readonly<Record<ResourceKind, string>> = { food: 'Nourriture', wood: 'Bois', stone: 'Pierre' };

/** Matiere d'un ancien petit tas de carte (MapDef.resourcePiles, OBSOLETE depuis G69) : bois ou pierre. */
export type PileMaterial = 'wood' | 'stone';

/** Ressource d'une source du monde (meme liste que data/resources.ts,
 *  HarvestResource) : l'or y est une monnaie, pas une ressource portee.
 *  `food` : buisson de baies (2026-11-22, G64). */
export type NodeResource = 'wood' | 'stone' | 'gold' | 'food';

/** Modele de jeu du buisson de baies (2026-11-22, G64) : un decor `kind: 'prop'` portant ce `propModel` est une
 *  source de nourriture (render/props.ts le dessine : buisson Kenney et baies). Seul critere, partout. */
export const BERRY_BUSH_PROP_MODEL = 'berry_bush';

export function isBerryBushPropModel(model: string | undefined): boolean {
  return model === BERRY_BUSH_PROP_MODEL;
}

/** Modele de jeu du BANC DE POISSONS (2026-12-04, demande d'Antoine) : un decor `kind: 'prop'` portant ce `propModel`,
 *  pose au centre d'une case d'eau, est une source de nourriture « Banc de poissons » (data/resources.ts FISH_SCHOOL :
 *  nom, reserve, rythme ; render/fishSchools.ts le dessine). Seul critere, partout. */
export const FISH_SCHOOL_PROP_MODEL = 'fish_school';

export function isFishSchoolPropModel(model: string | undefined): boolean {
  return model === FISH_SCHOOL_PROP_MODEL;
}

/** TAILLE DU ROCHER d'un gisement (2026-11-24, G72 : agrandi de 30 %, decision d'Antoine) — regle unique du rendu
 *  (render/rocks.ts) et de son encombrement (depositEndCaps). Largeur du rocher, en cases :
 *  normal = emprise x DEPOSIT_WIDTH_RATIO x DEPOSIT_MODEL_SCALE (2,47 cases pour un 2 x 2 ; 1,9 avant) ;
 *  petit = SMALL_DEPOSIT_WIDTH x DEPOSIT_MODEL_SCALE (1,56 case pour sa case ; 1,2 avant). PROVISOIRE. */
export const DEPOSIT_MODEL_SCALE = 1.3;
export const DEPOSIT_WIDTH_RATIO = 0.95;
export const SMALL_DEPOSIT_WIDTH = 1.2;
/** Largeur (cases) du rocher d'un gisement, hors echelle propre du decor (`scale`). */
export function depositModelWidth(o: Pick<ObstacleDef, 'kind' | 'deposit' | 'tilesX' | 'tilesZ'>): number {
  return (isSmallDeposit(o) ? SMALL_DEPOSIT_WIDTH : Math.min(o.tilesX, o.tilesZ) * DEPOSIT_WIDTH_RATIO) * DEPOSIT_MODEL_SCALE;
}

/**
 * ENCOMBREMENT DU ROCHER d'un gisement agrandi (2026-11-25). Mesure du modele (« Rocher E », x1,30) : 2,47 x 1,76
 * cases pour un gisement 2 x 2, 1,56 x 1,11 pour un petit. Il ne tient dans ses cases sous aucune orientation ;
 * pose DROIT (grand axe le long de X ou de Z), il n'en deborde que par ses deux BOUTS, de 0,23 case (0,28 pour un
 * petit), sur la partie centrale du cote. Regle unique, lue par le rendu et la simulation :
 *  - ORIENTATION (depositYaw) : grand axe aligne sur X ou Z, choisi par un hachage de la position (stable), ou par
 *    la rotation enregistree de la carte ramenee au quart de tour le plus proche ;
 *  - COLLISION : aux cases du gisement s'ajoutent deux boites, une par bout (depositEndCaps), de la profondeur du
 *    debord. Le volume principal du rocher est ainsi entierement dans la collision ; restent dehors quelques
 *    centiemes de case d'aretes (moins de 0,07) ;
 *  - NAVIGATION (sim/pathfinding.ts) : une case qui borde un bout et dont la suite est bouchee est fermee ;
 *  - EMPLACEMENTS DE TRAVAIL (sim/harvestStands.ts) : ecartes d'autant devant les deux bouts ;
 *  - ANNEAUX (main.ts) : agrandis de la meme marge.
 * Les coins du gisement gardent leur degagement d'origine : un corps passe en diagonale comme avant.
 * Une marge UNIFORME sur les quatre cotes a ete essayee et retiree : elle fermait le passage en diagonale entre le
 * coin d'un gisement et un arbre voisin a un corps de rayon 0,6 (1,13 case d'ecart pour 1,2 de large).
 */
/** Part du debord du rocher prise comme profondeur de collision (aretes laissees dehors). */
const DEPOSIT_PAD_SHARE = 1;
/** Demi-longueur d'un bout de collision, rapportee a la largeur du rocher (mesure : le debord occupe la partie
 *  centrale du cote, de -0,41 a +0,68 case pour un 2 x 2). */
const DEPOSIT_CAP_HALF_LENGTH = 0.32;

/** Axe du grand cote du rocher d'un gisement : 'x' ou 'z'. Deterministe (position), ou rotation de la carte. */
export function depositAxis(o: ObstacleDef): 'x' | 'z' {
  if (o.rotationY !== undefined) return Math.abs(Math.sin(o.rotationY)) > Math.SQRT1_2 ? 'z' : 'x';
  const c = obstacleCenter(o);
  return (depositHash(c.x, c.z) & 1) === 0 ? 'x' : 'z';
}

/** Orientation (radians, autour de l'axe vertical) du rocher d'un gisement : un quart de tour exact. */
export function depositYaw(o: ObstacleDef): number {
  const base = depositAxis(o) === 'x' ? 0 : Math.PI / 2;
  const c = obstacleCenter(o);
  const flip = o.rotationY !== undefined ? Math.cos(o.rotationY - base) < 0 : (depositHash(c.x, c.z) & 2) !== 0;
  return base + (flip ? Math.PI : 0);
}

function depositHash(x: number, z: number): number {
  let h = Math.imul(Math.round(x * 2), 0x27d4eb2d) ^ Math.imul(Math.round(z * 2), 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

/** Profondeur (cases) dont le rocher deborde de ses cases a chacun de ses deux bouts ; 0 pour toute autre source.
 *  2 x 2 : 0,23 ; petit : 0,28 ; 3 x 3 : 0,35. */
export function depositBodyPad(o: Pick<ObstacleDef, 'kind' | 'deposit' | 'tilesX' | 'tilesZ' | 'scale'>): number {
  if (o.kind !== 'rock') return 0;
  const overflow = (depositModelWidth(o) * (o.scale ?? 1) - Math.min(o.tilesX, o.tilesZ)) / 2;
  return Math.max(0, Math.round(overflow * DEPOSIT_PAD_SHARE * 100) / 100);
}

/** Bout de collision d'un gisement : boite (monde) et direction vers l'exterieur. */
export interface DepositEndCap extends ObstacleBounds {
  dx: -1 | 0 | 1;
  dz: -1 | 0 | 1;
}

/** Les deux bouts de collision du rocher (vide pour un decor qui n'est pas un gisement, ou sans debord). */
export function depositEndCaps(o: ObstacleDef): DepositEndCap[] {
  const pad = depositBodyPad(o);
  if (pad <= 0) return [];
  const b = obstacleBounds(o);
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const reach = DEPOSIT_CAP_HALF_LENGTH * depositModelWidth(o) * (o.scale ?? 1);
  if (depositAxis(o) === 'x') {
    const h = Math.min((b.maxZ - b.minZ) / 2, reach);
    return [
      { minX: b.minX - pad, maxX: b.minX, minZ: cz - h, maxZ: cz + h, dx: -1, dz: 0 },
      { minX: b.maxX, maxX: b.maxX + pad, minZ: cz - h, maxZ: cz + h, dx: 1, dz: 0 },
    ];
  }
  const h = Math.min((b.maxX - b.minX) / 2, reach);
  return [
    { minX: cx - h, maxX: cx + h, minZ: b.minZ - pad, maxZ: b.minZ, dx: 0, dz: -1 },
    { minX: cx - h, maxX: cx + h, minZ: b.maxZ, maxZ: b.maxZ + pad, dx: 0, dz: 1 },
  ];
}

/** Emprise d'une source : rectangle de ses cases bloquees ; pour un gisement agrandi, profondeur de ses deux bouts
 *  et axe sur lequel ils se trouvent (`padAxis` = 'x' : bouts a l'ouest et a l'est). */
export interface ResourceBlock extends ObstacleBounds {
  pad?: number;
  padAxis?: 'x' | 'z';
}

/** Source exploitable : `id` = indice du decor dans la liste des obstacles de
 *  la carte (stable pour une carte donnee), centre et ressource. `block` :
 *  rectangle des cases bloquees (la recolte se mesure jusqu'a lui, l'unite
 *  ne pouvant plus y entrer). */
export interface ResourceNode {
  id: number;
  x: number;
  z: number;
  resource: NodeResource;
  block?: ResourceBlock;
  /** Petit gisement (ObstacleDef.deposit, 2026-11-24, G71) ; absent : taille normale. */
  size?: 'small';
  /** Quantite initiale personnalisee par la carte (ObstacleDef.resourceAmount) ; absente : capacite du type. */
  amount?: number;
  /** Champ d'une Ferme (2026-11-30, ESSAI) : recolteurs au plus en meme temps, secondes par unite (au lieu de
   *  HARVEST_NODE_KINDS), nom affiche. Absents : regles du type de source. */
  maxWorkers?: number;
  secondsPerUnit?: number;
  name?: string;
}

/** Vrai pour un PETIT gisement (rocher marque `deposit: 'small'`). */
export function isSmallDeposit(o: Pick<ObstacleDef, 'kind' | 'deposit'>): boolean {
  return o.kind === 'rock' && o.deposit === 'small';
}

/** OBSOLETE (2026-11-23, G69) : entree d'un ancien petit tas de carte (MapDef.resourcePiles), ignoree au
 *  chargement. Garde pour le format des anciennes cartes. */
export interface ResourcePileDef {
  x: number;
  z: number;
  resource: PileMaterial;
  amount: number;
}

/** Props KayKit qui sont des arbres debout (pas les souches). */
export function isTreePropModel(model: string | undefined): boolean {
  return model === 'kaykit_tree_single_A' || model === 'kaykit_tree_single_B';
}

/** Batiments-decors qui sont des bosquets d'arbres. */
export function isTreeBuildingModel(model: string | undefined): boolean {
  return model !== undefined && model.startsWith('neutral_trees_');
}

/** Ressource d'un decor : bois (arbre Kenney, arbre isole KayKit, bosquet),
 *  pierre (rocher), or (rocher `ore: 'gold'`), nourriture (buisson de baies, G64 ; banc de poissons, 2026-12-04),
 *  sinon null. */
export function resourceOfObstacle(o: ObstacleDef): NodeResource | null {
  if (o.kind === 'tree' || (o.kind === 'prop' && isTreePropModel(o.propModel)) || (o.kind === 'building' && isTreeBuildingModel(o.buildingModel))) return 'wood';
  if (o.kind === 'rock') return o.ore === 'gold' ? 'gold' : 'stone';
  if (o.kind === 'prop' && (isBerryBushPropModel(o.propModel) || isFishSchoolPropModel(o.propModel))) return 'food';
  return null;
}

/** Vrai pour un banc de poissons (decor `fish_school`). */
export function isFishSchoolObstacle(o: Pick<ObstacleDef, 'kind' | 'propModel'> | undefined): boolean {
  return o?.kind === 'prop' && isFishSchoolPropModel(o.propModel);
}

/** Source de ressource debout (arbre, gros gisement) : ses cases bloquent
 *  les unites terrestres et la construction (2026-11-02). */
export function isBlockingResourceNode(o: ObstacleDef): boolean {
  return resourceOfObstacle(o) !== null;
}

/** Cases bloquees par une source : celles dont le centre est dans l'emprise
 *  du decor (tilesX x tilesZ cases autour de son centre ; un arbre 1 x 1 : la
 *  case qui contient son centre ; un bosquet ou un gisement 2 x 2 : ses
 *  quatre cases). REGLE UNIQUE : simulation (World.setMap), recolte,
 *  construction, generateur de carte. */
export function resourceNodeCells(o: ObstacleDef): { x: number; z: number }[] {
  const b = obstacleBounds(o);
  const cells: { x: number; z: number }[] = [];
  for (let z = Math.ceil(b.minZ - 0.5); z < Math.ceil(b.maxZ - 0.5); z++) {
    for (let x = Math.ceil(b.minX - 0.5); x < Math.ceil(b.maxX - 0.5); x++) cells.push({ x, z });
  }
  return cells;
}

/** Cases bloquees par les sources d'une liste de decors (cles `x,z`, format
 *  de cellKey), en cache par tableau. REGLE UNIQUE : deplacement
 *  (World.setMap) et construction (main.ts, buildingPlacementWorld). Une
 *  source epuisee : la retirer de la liste. */
const resourceCellsCache = new WeakMap<readonly ObstacleDef[], ReadonlySet<string>>();

export function resourceNodeCellKeys(obstacles: readonly ObstacleDef[]): ReadonlySet<string> {
  let cells = resourceCellsCache.get(obstacles);
  if (!cells) {
    const keys = new Set<string>();
    for (const o of obstacles) {
      if (!isBlockingResourceNode(o)) continue;
      for (const c of resourceNodeCells(o)) keys.add(`${c.x},${c.z}`);
    }
    cells = keys;
    resourceCellsCache.set(obstacles, cells);
  }
  return cells;
}

/** Sources de ressources d'une liste de decors (MapDef.obstacles), dans
 *  l'ordre de la liste. */
export function resourceNodesOf(obstacles: readonly ObstacleDef[]): ResourceNode[] {
  const nodes: ResourceNode[] = [];
  obstacles.forEach((o, id) => {
    const resource = resourceOfObstacle(o);
    if (!resource) return;
    const c = obstacleCenter(o);
    const node: ResourceNode = { id, x: c.x, z: c.z, resource };
    if (isSmallDeposit(o)) node.size = 'small';
    // Banc de poissons (2026-12-04) : son nom, sa reserve et son rythme (data/resources.ts FISH_SCHOOL).
    if (isFishSchoolObstacle(o)) {
      node.name = FISH_SCHOOL.name;
      node.amount = FISH_SCHOOL.amount;
      node.secondsPerUnit = FISH_SCHOOL.seconds;
    }
    if (typeof o.resourceAmount === 'number' && Number.isFinite(o.resourceAmount) && o.resourceAmount >= 1) node.amount = Math.floor(o.resourceAmount);
    const cells = resourceNodeCells(o);
    if (cells.length > 0) {
      node.block = {
        minX: Math.min(...cells.map((p) => p.x)),
        maxX: Math.max(...cells.map((p) => p.x)) + 1,
        minZ: Math.min(...cells.map((p) => p.z)),
        maxZ: Math.max(...cells.map((p) => p.z)) + 1,
      };
      const pad = depositBodyPad(o);
      if (pad > 0) {
        node.block.pad = pad;
        node.block.padAxis = depositAxis(o);
      }
    }
    nodes.push(node);
  });
  return nodes;
}
