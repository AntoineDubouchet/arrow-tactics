/**
 * Ressources (2026-11-02, cargo economique du 2026-11-03) : deux categories.
 *
 * - Ressources TRANSPORTEES (bois, pierre, or extrait d'un gisement, nourriture
 *   cueillie a un buisson de baies depuis le 2026-11-22, G64) : dans
 *   le cargo d'une unite economique (ResourceCargo, jamais une case de
 *   l'inventaire RPG), deposees a un point de collecte : alors seulement
 *   elles entrent dans le stock de la run (seul utilisable pour payer).
 * - MONNAIE (or) : appartient directement au joueur (RunState.gold). Mine :
 *   credit immediat. Plus aucun tas d'or au sol (ennemis, camps, barils :
 *   retires le 2026-11-23, G69 et G70).
 *
 * Valeurs PROVISOIRES.
 */

/** Outils de recolte (2026-11-02 ; regle du 2026-11-05, G37 tranchee) : la
 *  hache (bois) et la pioche (pierre ET or des gisements) sont des OUTILS DE
 *  DEPART, a tout le camp des le debut, sans batiment
 *  (STARTING_HARVEST_TOOLS). Aucun batiment ne debloque plus d'outil (l'ancienne
 *  pioche de prospecteur de la Forge a ete retiree) ; World.harvestPermissions
 *  reste le point generique ou un futur outil se brancherait. */
export type HarvestTool = 'axe' | 'pickaxe';

export const HARVEST_TOOLS: Readonly<Record<HarvestTool, { name: string }>> = {
  axe: { name: 'Hache de bûcheron' },
  pickaxe: { name: 'Pioche de mineur' },
};

/** Outils que tout camp possede des le debut d'une partie : bois, pierre et
 *  or recoltables sans aucun batiment. */
export const STARTING_HARVEST_TOOLS: readonly HarvestTool[] = ['axe', 'pickaxe'];

/** Ressource d'une source du monde (arbre, gisement, buisson de baies). */
export type HarvestResource = 'wood' | 'stone' | 'gold' | 'food';

/** Geste de travail a une source : couper (hache), miner (pioche), cueillir (mains nues, G64). */
export type HarvestGesture = 'chop' | 'mine' | 'forage';

/** Sources de ressources du monde (« harvest nodes ») : arbres (bois), gros
 *  gisements de pierre et d'or, meme logique — quantite finie decomptee a
 *  chaque unite (World.resourceNodeAmounts), outil requis, geste, nom
 *  affiche ; a 0 : source retiree, cases liberees (World.depleteResourceNode).
 *  Toute unite extraite va dans le cargo (cargoResourceOf). PROVISOIRE. */
export interface HarvestNodeKind {
  /** Nom affiche a la selection (« Arbre — 75 bois »). */
  name: string;
  /** Unite affichee (« bois », « pierre », « or »). */
  unit: string;
  /** Quantite totale d'une source. */
  amount: number;
  /** Secondes par unite extraite par un Villageois au contact (le Heros :
   *  x HERO_HARVEST_FACTOR, data/hero.ts). Rythme visuel : voir
   *  HARVEST_STROKES_PER_UNIT. 2026-11-05, PROVISOIRE. */
  seconds: number;
  /** Outil requis (HARVEST_TOOLS, tous de depart) ; null : aucun (cueillette des baies, G64). */
  tool: HarvestTool | null;
  /** Geste au contact (HeroState.working). */
  working: HarvestGesture;
}

// Quantites (2026-11-05, decision d'Antoine, valeurs PROVISOIRES de
// confort : 75 / 250 / 250, contre 20 / 40 / 25 avant) : SEULE source de
// verite pour les sources persistantes (arbres, gros gisements), lue par la
// simulation (World.setMap), le generateur, le camp de depart et l'editeur.
// 2026-11-24 (G71, decision d'Antoine) : gisement NORMAL 3 500 pierre / 5 000 or (250 / 250 avant) ; PETIT
// gisement (ObstacleDef.deposit) 1 500 / 2 500 : DEPOSIT_AMOUNTS et harvestNodeCapacity ci-dessous. `amount` reste
// la capacite d'une source NORMALE. Vitesses, cargo et couts inchanges.
// Temps par unite (2026-11-05, passe economie, PROVISOIRE ; 1,5 s pour tout
// avant) : bois 2 s, pierre 2,5 s, or 3 s (le minage est plus lent que la
// coupe, l'or un peu plus que la pierre sans gonfler les reserves) ; avec
// un cargo de 10, un Villageois reste 20 s a un arbre, 25 s a la pierre et
// 30 s a l'or avant de rentrer. La cadence de la pioche suit la ressource
// travaillee (rendu, HARVEST_STROKES_PER_UNIT).
export const HARVEST_NODE_KINDS: Readonly<Record<HarvestResource, HarvestNodeKind>> = {
  // 2026-11-24 (G72, decision d'Antoine) : 250 bois par arbre, quelle que soit son apparence (75 avant). 2026-12-05
  // (decision d'Antoine, avec les grands chenes) : 450.
  wood: { name: 'Arbre', unit: 'bois', amount: 450, seconds: 2, tool: 'axe', working: 'chop' },
  stone: { name: 'Gisement de pierre', unit: 'pierre', amount: 3500, seconds: 2.5, tool: 'pickaxe', working: 'mine' },
  // Or (2026-11-02) : transporte comme le reste (minedGold) depuis le
  // 2026-11-03. Pioche ordinaire depuis le 2026-11-05 (plus de Forge requise).
  gold: { name: 'Gisement d’or', unit: 'or', amount: 5000, seconds: 3, tool: 'pickaxe', working: 'mine' },
  // Buisson de baies (2026-11-22, G64, demande d'Antoine ; valeurs PROVISOIRES) : 100 nourriture par buisson,
  // 2 s par unite comme le bois (un cargo de 10 en 20 s), sans outil, geste de cueillette accroupi. Source
  // finie, sans repousse ni ferme dans cette passe.
  // 2026-11-24 (G72, decision d'Antoine) : 350 nourriture par buisson (100 avant).
  food: { name: 'Buisson de baies', unit: 'nourriture', amount: 350, seconds: 2, tool: null, working: 'forage' },
};

/** Capacites des gisements par TAILLE (2026-11-24, G71, valeurs demandees par Antoine) : normal (2 x 2, 3 x 3) et
 *  petit (1 x 1, ObstacleDef.deposit = 'small'). Reserves finies. */
export const DEPOSIT_AMOUNTS = {
  stone: { normal: HARVEST_NODE_KINDS.stone.amount, small: 1500 },
  gold: { normal: HARVEST_NODE_KINDS.gold.amount, small: 2500 },
} as const;

/** Ce qui decide de la reserve et du nom d'une source (config/resourceNodes.ts, ResourceNode). */
export interface HarvestSourceLike {
  resource: HarvestResource;
  size?: 'small';
  amount?: number;
  /** Nom propre (champ d'une Ferme, 2026-11-30) ; absent : nom du type. */
  name?: string;
}

/** Reserve INITIALE d'une source : quantite personnalisee de la carte, sinon celle de sa taille (petit gisement),
 *  sinon celle de son type. REGLE UNIQUE : simulation (World.setMap), fiche, etiquette, editeur, apercu. */
export function harvestNodeCapacity(source: HarvestSourceLike): number {
  if (source.amount !== undefined) return source.amount;
  if (source.size === 'small' && (source.resource === 'stone' || source.resource === 'gold')) return DEPOSIT_AMOUNTS[source.resource].small;
  return HARVEST_NODE_KINDS[source.resource].amount;
}

/** Nom affiche d'une source (« Gisement d’or », « Petit gisement d’or »). */
export function harvestNodeName(source: HarvestSourceLike): string {
  if (source.name) return source.name;
  const name = HARVEST_NODE_KINDS[source.resource].name;
  return source.size === 'small' && (source.resource === 'stone' || source.resource === 'gold') ? `Petit ${name.charAt(0).toLowerCase()}${name.slice(1)}` : name;
}

/** Nourriture d'un buisson de baies. PROVISOIRE. */
export const BERRY_BUSH_FOOD_AMOUNT = HARVEST_NODE_KINDS.food.amount;

/** BANC DE POISSONS (2026-12-04, demande d'Antoine : « une nouvelle façon de farm de la nourriture, les bancs de
 *  poissons ») : source de NOURRITURE posee sur une case d'eau profonde d'une riviere (config/resourceNodes.ts
 *  FISH_SCHOOL_PROP_MODEL, config/maps/proceduralFish.ts). Pres du bord, un Villageois le pêche depuis la case de
 *  terre voisine ; au centre de la riviere, aucun emplacement a pied : reserve aux futurs navires. Valeurs
 *  PROVISOIRES : 500 nourriture (buisson de baies : 350), 2,5 s par unite (un cargo de 10 en 25 s ; baies : 2 s) ; geste
 *  de cueillette en attendant un geste de pêche ; source finie, sans reapparition. */
export const FISH_SCHOOL = { name: 'Banc de poissons', amount: 500, seconds: 2.5 } as const;

/** Secondes par unite pour un geste de travail quand la ressource n'est pas
 *  connue (rendu, repli) : hache = bois, pioche = pierre, cueillette = baies ; avec la source de
 *  l'ordre, le rendu prend HARVEST_NODE_KINDS[resource].seconds. */
export function harvestSecondsOfWork(working: HarvestGesture): number {
  return working === 'chop' ? HARVEST_NODE_KINDS.wood.seconds : working === 'forage' ? HARVEST_NODE_KINDS.food.seconds : HARVEST_NODE_KINDS.stone.seconds;
}
/** Coups d'outil joues par unite extraite (rendu) : deux coups de la duree
 *  naturelle du clip par unite, plutot qu'un seul coup au ralenti. */
export const HARVEST_STROKES_PER_UNIT = 2;

/** Bois total d'un arbre (arbre isole ou bosquet). PROVISOIRE. */
export const TREE_WOOD_AMOUNT = HARVEST_NODE_KINDS.wood.amount;
/** Pierre totale d'un gros gisement. PROVISOIRE. */
export const STONE_DEPOSIT_AMOUNT = HARVEST_NODE_KINDS.stone.amount;
/** Or total d'un gisement d'or. PROVISOIRE. */
export const GOLD_DEPOSIT_AMOUNT = HARVEST_NODE_KINDS.gold.amount;

/** Outils disponibles pour un camp (World.harvestPermissions). */
export interface HarvestPermissions {
  tools: readonly HarvestTool[];
}

export const NO_HARVEST_TOOLS: HarvestPermissions = { tools: [] };

/** Permissions d'un camp sans aucun batiment : les outils de depart. Valeur
 *  par defaut de World.harvestPermissions (essais, outils internes). */
export const STARTING_HARVEST_PERMISSIONS: HarvestPermissions = { tools: STARTING_HARVEST_TOOLS };

/** Vrai si les outils disponibles permettent d'exploiter la source
 *  `resource` : regle unique (simulation, clics, Heros, Villageois). */
export function canHarvestResource(permissions: HarvestPermissions, resource: HarvestResource): boolean {
  const tool = HARVEST_NODE_KINDS[resource].tool;
  return tool === null || permissions.tools.includes(tool);
}

// --- Cargo economique (2026-11-03) -------------------------------------------

/** Ressources TRANSPORTEES (jamais dans l'inventaire RPG) : bois, pierre,
 *  or EXTRAIT d'un gisement (`minedGold`) et nourriture cueillie (`food`, G64). L'or de butin (monstres, coffres,
 *  barils, recompenses) n'en fait pas partie : monnaie directe. Ordre : celui des egalites (depot, evenements) ;
 *  la nourriture en dernier, l'ordre des trois premieres reste celui d'avant. */
export type CargoResource = 'wood' | 'stone' | 'minedGold' | 'food';
export const CARGO_RESOURCES: readonly CargoResource[] = ['wood', 'stone', 'minedGold', 'food'];

/** Sac de ressources d'une unite economique (Heros, Villageois) : compteurs
 *  et capacite TOTALE (toutes ressources confondues). Aucun InventorySlot. */
export interface ResourceCargo {
  wood: number;
  stone: number;
  minedGold: number;
  food: number;
  capacity: number;
}

/** Capacites PROVISOIRES, centralisees. */
// Cargo (2026-11-05, passe economie, PROVISOIRE ; Villageois 5 avant) : 10
// pour les deux, un Villageois rentre toutes les 20 a 25 s de travail au
// lieu de 7,5 s (mesure : trajets divises par deux, rendement conserve).
export const CARGO_CAPACITY = { hero: 10, villageois: 10 } as const;

export function createCargo(capacity: number): ResourceCargo {
  return { wood: 0, stone: 0, minedGold: 0, food: 0, capacity };
}

export function cargoTotal(c: Pick<ResourceCargo, 'wood' | 'stone' | 'minedGold' | 'food'>): number {
  return c.wood + c.stone + c.minedGold + c.food;
}

export function cargoRoom(c: ResourceCargo): number {
  return Math.max(0, c.capacity - cargoTotal(c));
}

/** Ressource de cargo produite par une source (or de gisement -> or extrait). */
export function cargoResourceOf(resource: HarvestResource): CargoResource {
  return resource === 'gold' ? 'minedGold' : resource;
}

/** Noms affiches des ressources de cargo (fiches). */
export const CARGO_LABELS: Readonly<Record<CargoResource, string>> = { wood: 'Bois', stone: 'Pierre', minedGold: 'Or', food: 'Nourriture' };
