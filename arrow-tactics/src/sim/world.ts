import { BOARD_H, BOARD_W, blockingPartsOf, isBlockingMapObstacle, obstacleBounds, obstacleCenter, OBSTACLES, TILE, type ObstacleDef } from '../config/constants';
import { ExplorationGrid, WAVE_SPAWN_UNEXPLORED_MARGIN } from './exploration';
import { visionRadiusOf } from './vision';
import { buildCellIndex, cellKey, computeMapCellBounds, resolveMapCells, type MapBounds, type MapDef } from '../config/mapDef';
import { waterCellKeys } from '../config/groundSurfaces';
import { depositEndCaps, isBlockingResourceNode, resourceNodeCellKeys, resourceNodeCells, resourceNodesOf, type ResourceNode } from '../config/resourceNodes';
import { computeCliffObstacles, resolveMapHeightField } from '../config/terrainElevation';
import { Rng, randomSeed } from '../core/rng';
import { BUILDINGS, fieldPlotBox, getBuilding, type BuildingDef } from '../data/buildings';
import { orientedBoxBounds } from '../core/orientedBox';
import { getUnit, withEffectiveMoveSpeed, type UnitStats } from '../data/units';
import { NO_EQUIPMENT_BONUS, type BuildingAttackOverride, type ConstructionState, type Entity, type HeroEquipmentBonus, type ProductionOrder, type RallyPoint, type Team, type TownResearchOrder } from './entity';
import { CONSTRUCTION_START_HP_FRACTION, heroStatsForLevel } from '../data/hero';
import { areAllied } from './relations';
import { ENEMY_LOOT_TABLES, LOOT_TABLES, rollLoot } from '../data/loot';
import { applyInventoryAction, createHeroInventory, resolveEquipmentBonus, type HeroInventory, type InventoryAction } from './inventory';
import { CARGO_CAPACITY, createCargo, STARTING_HARVEST_PERMISSIONS, type HarvestPermissions } from '../data/resources';
import type { NodeResource } from '../config/resourceNodes';
import { campClearSystem, campSystem, isChestLocked, type CampEvent, type CampSpec, type CampState, type Chest, type LootDropEvent } from './systems/camps';
import { canReachSite, heroDeathSystem, heroRespawnSystem, heroSpellSystem, heroWhirlwindSystem, heroWorkSystem, interruptHeroSpells, refreshHeroStats, type HeroEvent, type HeroWorkContext, type ItemDrop } from './systems/hero';
import { loseCargoOnDeath, type CargoEvent } from './systems/cargo';
import { rallyHarvestNode, workerSystem } from './systems/workers';
import { createTownProgress, depositTownXpSystem, gainTownXp, isBuildingUnlocked, townXpSystem, type TownEvent, type TownProgress } from './town';
import { DEFAULT_HERO_ID, heroKit, type HeroKit } from '../data/heroes';
import { DEFAULT_UNIT_LEVEL, normalizeUnitLevel } from '../data/unitLevels';
import { canHarvestResource, harvestNodeCapacity } from '../data/resources';
import { applyCommands, canGather, resetNavigation, resolveOrders, type CommandResult, type OrderEndEvent, type PlayerCommand } from './orders';
import {
  createPlayerArrowState,
  fireArrowVolley,
  stepPlayerArrow,
  type ArrowShotSpec,
  type PlayerArrowEvent,
  type PlayerArrowState,
} from './playerArrow';
import { abilitySystem, type AbilityEvent, type BlastProjectile } from './systems/abilities';
import { buildingProductionSystem, tickPassiveProduction, tickProductionOrders, tickTownResearch, type PassiveProductionSpec, type ProductionSpawnEvent, type ProductionUpgradeEvent } from './systems/buildingProduction';
import { PRODUCTION_QUEUE_MAX } from '../data/production';
import { buildingAttackSystem, type BuildingAttackEvent, type BuildingProjectile } from './systems/buildingAttack';
import { combatSystem, type CombatEvent } from './systems/combat';
import { deathSystem } from './systems/death';
import { doorDemandSystem, doorSystem } from './systems/doors';
import { wallSpikeSystem, type WallSpikeParams } from './systems/wallSpikes';
import { localDefenseSystem } from './systems/localDefense';
import { segmentWallLine, wallLength, wallSegmentObstacle, type WallSegment } from '../core/wallLine';
import { getWallType, wallPieceBuildTime, wallPieceMaxHp } from '../data/walls';
import {
  createEnemyReinforcementState,
  pendingEnemyGroupCount,
  stepEnemyReinforcements,
  type EnemyReinforcementPlan,
  type EnemyReinforcementSpawn,
  type EnemyReinforcementState,
} from './systems/enemyReinforcements';
import { movementSystem, type PathFailure } from './systems/movement';
import { harvestStandCapacity } from './harvestStands';
import { cachedPathGrid, isReachable, reachableTiles } from './pathfinding';
import { obstaclesForUnit, terrainObstacles } from './geometry';
import { targetingSystem } from './systems/targeting';

/**
 * Cases d'une grille en obstacles synthetiques FUSIONNES par rangee
 * (2026-11-02, KI-40) : les cases contigues d'une meme rangee (z) satisfaisant
 * `isCell` deviennent un seul rectangle (meme union, donc memes cases
 * bloquees et memes trajets, mais bien moins d'obstacles a parcourir par la
 * collision et la ligne droite). Ordre deterministe : rangees par z croissant,
 * puis x croissant. Regle UNIQUE du vide, de l'eau et des arbres.
 */
function rowSpanObstacles(bounds: MapBounds, isCell: (x: number, z: number) => boolean, make: (cornerX: number, cornerZ: number, tilesX: number) => ObstacleDef): ObstacleDef[] {
  const out: ObstacleDef[] = [];
  for (let z = bounds.minZ; z < bounds.maxZ; z++) {
    for (let x = bounds.minX; x < bounds.maxX; x++) {
      if (!isCell(x, z)) continue;
      let end = x + 1;
      while (end < bounds.maxX && isCell(end, z)) end++;
      out.push(make(x, z, end - x));
      x = end - 1;
    }
  }
  return out;
}

/**
 * Cellules "vides" (absentes de la map) a l'interieur d'une emprise donnee —
 * synthetisees comme des obstacles COLLIDABLES factices (jamais rendus,
 * jamais presents dans `map.obstacles` — uniquement injectes dans
 * `World.obstacles`, voir World.setMap) : reutilise ainsi TEL QUEL tout le
 * pipeline de collision/ligne de tir/pathfinding deja existant sans lui
 * apprendre la notion de "cellule" — un trou dans la map bloque exactement
 * comme un rocher, gratuitement. `kind: 'rock'` choisi arbitrairement (valeur
 * jamais lue pour le rendu, ces obstacles ne sortent jamais de
 * World.obstacles, qui n'est lu que par la simulation). Fusionnees par
 * rangee depuis le 2026-11-02 (rowSpanObstacles) : ~2 050 cases 1 x 1 de la
 * carte generee -> 174 rectangles.
 */
function computeVoidObstacles(cellIndex: Map<string, unknown>, bounds: MapBounds): ObstacleDef[] {
  return rowSpanObstacles(bounds, (x, z) => !cellIndex.has(cellKey(x, z)), (cornerX, cornerZ, tilesX) => ({ kind: 'rock', cornerX, cornerZ, tilesX, tilesZ: 1 }));
}

/**
 * Cases d'eau (MapDef.surfaceCells, voir isWaterSurface) en obstacles
 * synthetiques `terrainWater`, transparents aux tirs : meme principe que
 * computeVoidObstacles, meme fusion par rangee.
 */
function computeWaterObstacles(water: ReadonlySet<string>, cellIndex: Map<string, unknown>, bounds: MapBounds): ObstacleDef[] {
  if (water.size === 0) return [];
  return rowSpanObstacles(
    bounds,
    (x, z) => water.has(cellKey(x, z)) && cellIndex.has(cellKey(x, z)),
    (cornerX, cornerZ, tilesX) => ({ kind: 'rock', cornerX, cornerZ, tilesX, tilesZ: 1, terrainWater: true, blocksShots: false }),
  );
}

/**
 * Sources de ressources debout de la carte (arbres, bosquets, gros gisements
 * de pierre et d'or) en obstacles synthetiques `terrainResource` (arbres :
 * 2026-11-02 ; gisements : 2026-11-02, remplace KI-41) : chaque case d'une
 * source (resourceNodeCellKeys) bloque le deplacement et les trajets des
 * unites terrestres, jamais les tirs. Le decor reste rendu tel quel
 * (map.obstacles). Cases hors carte ou d'eau ignorees (deja bloquees). Meme
 * fusion par rangee.
 */
function computeResourceObstacles(obstacles: readonly ObstacleDef[], water: ReadonlySet<string>, cellIndex: Map<string, unknown>, bounds: MapBounds): ObstacleDef[] {
  const cells = resourceNodeCellKeys(obstacles);
  if (cells.size === 0) return [];
  const blocks = rowSpanObstacles(
    bounds,
    (x, z) => cells.has(cellKey(x, z)) && cellIndex.has(cellKey(x, z)) && !water.has(cellKey(x, z)),
    (cornerX, cornerZ, tilesX): ObstacleDef => ({ kind: 'tree', cornerX, cornerZ, tilesX, tilesZ: 1, terrainResource: true, blocksShots: false }),
  );
  // Bouts de collision des gisements (2026-11-25 ; rochers agrandis de 30 %, G72) : le rocher deborde de ses cases
  // par ses deux bouts (config/resourceNodes.ts, depositEndCaps) ; une petite boite par bout arrete les corps. La
  // grille de deplacement ne ferme que la case qui borde un bout quand la suite est bouchee (sim/pathfinding.ts) ;
  // jamais les tirs. Ils disparaissent avec le gisement epuise.
  for (const o of obstacles) {
    if (o.kind !== 'rock' || !isBlockingResourceNode(o)) continue;
    const c = obstacleCenter(o);
    if (!cellIndex.has(cellKey(Math.floor(c.x - 1e-6), Math.floor(c.z - 1e-6)))) continue;
    for (const cap of depositEndCaps(o)) {
      blocks.push({ kind: 'rock', x: (cap.minX + cap.maxX) / 2, z: (cap.minZ + cap.maxZ) / 2, tilesX: cap.maxX - cap.minX, tilesZ: cap.maxZ - cap.minZ, terrainResource: true, blocksShots: false, bodyPad: { dx: cap.dx, dz: cap.dz } });
    }
  }
  return blocks;
}

/**
 * Le monde de simulation. Il ne connait rien du rendu : aucun import de Three.js
 * ne doit jamais apparaitre dans ce dossier. C'est cette frontiere qui nous
 * permettra plus tard de simuler des batailles sans affichage.
 */
/** Ids des sources de champ des Fermes (2026-11-30, ESSAI) : FARM_NODE_ID_BASE + id du batiment, hors des ids des
 *  sources de la carte (indices de ses obstacles). */
export const FARM_NODE_ID_BASE = 1_000_000;

export class World {
  entities: Entity[] = [];
  tick = 0;
  time = 0;
  /** Graine du tour en cours, affichee en debug pour pouvoir rejouer une bataille precise. */
  seed: number;
  /** Evenements de combat du dernier step (touche/rate). Vide et repeuple a chaque tick. */
  combatEvents: CombatEvent[] = [];
  /** Evenements de capacites du dernier step (debut/impact de charge...).
   *  Vide et repeuple a chaque tick, voir sim/systems/abilities.ts. */
  abilityEvents: AbilityEvent[] = [];
  /** Projectiles de zone EN VOL (Boule de feu du Mage...) — persiste d'un
   *  tick a l'autre (contrairement a abilityEvents), INDEPENDANT du cycle de
   *  vie de leur lanceur : doit survivre a sa mort (voir CLAUDE.md, point
   *  18/19 de la demande sur le Mage). Voir sim/systems/abilities.ts,
   *  BlastProjectile/advanceBlasts. */
  blasts: BlastProjectile[] = [];
  /** Fleche du joueur : cooldown + vols en cours, voir sim/playerArrow.ts. */
  playerArrow: PlayerArrowState = createPlayerArrowState();
  /** Fleches des batiments defensifs (Tour) EN VOL — voir
   *  sim/systems/buildingAttack.ts. Persistent d'un tick a l'autre. */
  buildingProjectiles: BuildingProjectile[] = [];
  /** Tirs et impacts des batiments defensifs au dernier step — vide et
   *  repeuple a chaque tick, comme combatEvents. */
  buildingAttackEvents: BuildingAttackEvent[] = [];
  private nextBuildingProjectileId = 1;
  /** Evenements de resolution d'impact du dernier step (touche/rate) — 0 a N
   *  (2026-08-14, generalise de "PlayerArrowEvent | null" : talent
   *  "Mitraillette" peut faire resoudre plusieurs carreaux le meme tick, ou
   *  a des ticks differents si leurs vols ont des durees differentes). Vide
   *  si aucun trait ne vient de terminer son vol ce tick. */
  playerArrowEvents: PlayerArrowEvent[] = [];
  /** Unites sorties des files de production au dernier step (Caserne,
   *  Auberge...) — vide et repeuple a chaque tick, comme combatEvents.
   *  Voir sim/systems/buildingProduction.ts — consomme par main.ts pour
   *  appeler le vrai World.spawn avec les stats effectives (sim/ ne les
   *  connait pas). */
  productionSpawnEvents: ProductionSpawnEvent[] = [];
  /** Ameliorations terminees dans une file de production pendant ce pas
   *  (sim/systems/buildingProduction.ts) : le niveau est applique par
   *  l'orchestration. */
  productionUpgradeEvents: ProductionUpgradeEvent[] = [];
  /** Prochain id de commande de production (World.queueProduction, World.queueTownResearch). */
  private nextProductionOrderId = 1;
  /**
   * RECHERCHES DE LA VILLE (2026-11-25) : recherches GLOBALES a la partie, portees par le monde et non par la file
   * d'un batiment (pieux defensifs ; data/technologies.ts, `town`). Chacune avance a chaque pas, sans attendre ni
   * occuper aucune file de production ; la destruction d'un batiment, y compris celui d'ou elle a ete lancee, ne
   * la touche pas. Terminee : World.productionUpgradeEvents (kind 'townResearch'). `techId` est opaque pour la
   * simulation ; cout, remboursement et effet restent a l'orchestration. Videe par clear() (nouvelle partie).
   */
  townResearch: TownResearchOrder[] = [];
  /** Evenements du Heros du dernier step (niveau suivi, mort, resurrection,
   *  recolte, chantier termine), voir sim/systems/hero.ts. */
  heroEvents: HeroEvent[] = [];
  /** Progression de la ville du joueur pour la partie (2026-11-21, G63, sim/town.ts) : experience et
   *  niveau, partages par tous ses Heros ; remise a zero par clear() (nouvelle partie). */
  town: TownProgress = createTownProgress();
  /** Unites deposees par les Villageois pas encore converties en XP de ville (2026-11-30, depositTownXpSystem). */
  private depositXpRemainder = 0;
  /** Evenements de la ville du dernier step (experience gagnee, montees de niveau). */
  townEvents: TownEvent[] = [];
  /** Sources de ressources de la carte (decors exploitables par le Heros,
   *  config/resourceNodes.ts), par id. */
  resourceNodes: ReadonlyMap<number, ResourceNode> = new Map();
  /** Champs de Maison cultives (2026-11-30, BuildingDef.fieldPlot) : ids des batiments. */
  private readonly cultivatedFields = new Set<number>();
  /** Quantite restante de chaque source (id -> quantite) : bois d'un arbre,
   *  pierre d'un gros gisement (data/resources.ts, HARVEST_NODE_KINDS) au
   *  chargement de la carte, decomptee par la recolte (2026-11-02). */
  readonly resourceNodeAmounts = new Map<number, number>();
  /** Sources epuisees (arbres abattus, gisements vides), id de source : plus
   *  d'obstacle, cases constructibles ; vide au chargement d'une carte. */
  readonly depletedResourceNodes = new Set<number>();
  /** Cases encore occupees par une source debout (arbre, gros gisement ;
   *  cles cellKey) : deplacement (obstacles `terrainResource`) et
   *  construction (main.ts). */
  resourceCells: ReadonlySet<string> = new Set();
  /** Sources epuisees pendant ce pas : ressource, position et cases liberees
   *  (rendu : souche a la place d'un arbre, gravats a la place d'un gisement). */
  resourceDepletedEvents: { nodeId: number; resource: NodeResource; x: number; z: number; cells: { x: number; z: number }[] }[] = [];
  /** Donnees de la carte pour recalculer les obstacles des sources. */
  private resourceContext: { obstacles: readonly ObstacleDef[]; water: ReadonlySet<string>; cellIndex: Map<string, unknown>; bounds: MapBounds } | null = null;
  /** Sources arrivees a 0 pendant le pas en cours (travail du Heros, des
   *  Villageois). */
  private depletedThisStep: number[] = [];
  /** Or extrait d'un gisement pendant ce pas (monnaie, 2026-11-02) : credite
   *  par l'orchestration (RunState.gold), jamais mis dans un sac. */
  /** Cargo economique (2026-11-03, sim/systems/cargo.ts) : depots au point
   *  de collecte, cargo plein sans point, cargo perdu a la mort ; lus par
   *  l'orchestration apres chaque pas. */
  cargoEvents: CargoEvent[] = [];
  // Tas de ressources au sol : RETIRES (2026-11-23, G69 puis G70). Plus aucun tas de carte (MapDef.resourcePiles,
  // ignore), d'ennemi, de camp nettoye ni de baril ; le mecanisme (World.resourcePiles, dropGold, dropResource,
  // ordre pickup) est supprime. Le butin d'equipement (itemDrops) reste.
  /** Items au sol (butin, 2026-11-02), indice = id ; vides a chaque carte. */
  itemDrops: ItemDrop[] = [];
  /** Camps neutres (sim/systems/camps.ts, World.addCamp), indice = id. */
  camps: CampState[] = [];
  /** Coffres (camps, plus tard coffres isoles), indice = id. */
  chests: Chest[] = [];
  /** Evenements des camps du dernier pas (alerte, nettoyage). */
  campEvents: CampEvent[] = [];
  /** Entites touchees au dernier pas (2026-11-23, alertes de la minimap) : degats reellement encaisses
   *  (Entity.damageTaken, toutes sources, applyDamageToEntity), releves juste avant la defense locale qui les remet
   *  a zero. Lecture seule pour l'interface : aucune regle ne s'en sert. Vide et repeuple a chaque pas. */
  damageEvents: { entityId: number; amount: number }[] = [];
  /** Pieux defensifs des murs (2026-11-24, G72, sim/systems/wallSpikes.ts) : parametres deja resolus, fournis par
   *  l'orchestration quand l'amelioration est acquise ; null : aucun pieu. Remis a null a chaque carte. */
  wallSpikes: WallSpikeParams | null = null;
  /** Facteur de vitesse de marche des Heros, par camp (2026-11-29, rang de l'Ecurie) : deja resolu, fourni par
   *  l'orchestration (setHeroMoveSpeedFactor) ; absent = 1. Donne aux Heros presents et a ceux qui apparaissent
   *  ensuite (spawnHero). Remis a zero a chaque carte. */
  private heroMoveSpeedFactors = new Map<Team, number>();
  /** Facteur de vitesse du geste de recolte des Villageois, par camp (2026-11-30, rang de l'Hotel de ville) : deja
   *  resolu par l'orchestration (setWorkerHarvestSpeedFactor) ; absent = 1. Jamais le Heros. Remis a zero a chaque
   *  carte. */
  private workerHarvestSpeedFactors = new Map<Team, number>();
  /** Places de population par batiment bati, par type (2026-11-30, rang de la Maison) : valeurs deja resolues
   *  (setPopulationBonuses) qui remplacent BuildingDef.populationBonus ; null = regle des donnees. Remis a null a
   *  chaque carte. Lu par la production et par le HUD (data/population.ts). */
  populationBonuses: Readonly<Record<string, number>> | null = null;
  /** Production PASSIVE du joueur par type de batiment (2026-12-05) : unites et durees deja resolues
   *  (setPassiveProduction, run/rankEffects.ts) ; null = aucune (tests, mode test). Remis a null a chaque carte. */
  private passiveProductionSpecs: Readonly<Record<string, PassiveProductionSpec>> | null = null;
  /** Facteur de PV des pieces de mur, par camp et famille de murs (`team:wallType`, 2026-11-30, rang de la
   *  palissade) : deja resolu (setWallHpFactor) ; absent = 1. Remis a zero a chaque carte. */
  private wallHpFactors = new Map<string, number>();
  /** Cases de vision ajoutees aux batiments de chaque camp (2026-11-30, rangs de la Tour) : deja resolues
   *  (setBuildingVisionBonus) ; absent = 0. Donnees aux batiments presents et a ceux qui apparaissent ensuite. Remis
   *  a zero a chaque carte. */
  private buildingVisionBonuses = new Map<Team, number>();
  /** Items tombes au sol au dernier pas (coffre, ennemi abattu). */
  lootEvents: LootDropEvent[] = [];
  /** Outils de recolte deja RESOLUS par l'orchestration (run/
   *  harvestPermissions.ts) : la simulation ne sait pas d'ou ils viennent
   *  (outils de depart, Forge). Par defaut : les outils de depart (hache et
   *  pioche, 2026-11-04). */
  harvestPermissions: HarvestPermissions = STARTING_HARVEST_PERMISSIONS;
  /** Visibilite du camp du joueur, deja RESOLUE par l'orchestration depuis
   *  le brouillard de guerre du jeu (main.ts, avant chaque pas) : la
   *  simulation ne sait pas d'ou elle vient. null = tout visible (aucun
   *  brouillard : tests, « Tester le scénario »). Lue par l'autonomie des
   *  Villageois (2026-11-05). */
  visibility: ((x: number, z: number) => boolean) | null = null;
  /** Renforts ennemis de la vague en cours (mini-vagues du Mode survie),
   *  null hors Mode survie (« Tester le scénario ») — voir
   *  sim/systems/enemyReinforcements.ts. */
  enemyReinforcements: EnemyReinforcementState | null = null;
  /** Renforts des vagues PRECEDENTES qui ont encore des groupes a faire entrer (2026-11-30 : vagues en file
   *  d'attente, la suivante peut partir avant la fin de la precedente) ; avances au meme pas que la vague en
   *  cours, retires une fois tous leurs groupes apparus. */
  private earlierReinforcements: EnemyReinforcementState[] = [];
  /** Ennemis a faire apparaitre au dernier step (un groupe entier), vide
   *  sinon. Consomme par main.ts, qui appelle World.spawn avec les stats de
   *  la vague. */
  enemyReinforcementSpawns: EnemyReinforcementSpawn[] = [];
  /** Resultats des commandes appliquees au debut du dernier step (voir
   *  issueCommand, sim/orders.ts). Vide et repeuple a chaque tick, comme
   *  combatEvents. */
  commandResults: CommandResult[] = [];
  /** But de marche des vagues (2026-11-02, Survie sur carte generee : la
   *  Baliste) : une unite ennemie en assaut sans cible s'y rend par le
   *  terrain (sim/systems/movement.ts, marchToGoal) ; ses apparitions
   *  n'utilisent que des cases reliees a ce point. null : marche neutre
   *  historique. Pose par l'appelant, remis a null par clear(). */
  assaultGoal: { x: number; z: number } | null = null;
  /** Diagnostics du pas (developpement) : unites de vague sans aucun chemin
   *  vers le camp, groupe de renfort sans case reliee au camp. */
  pathFailures: PathFailure[] = [];
  blockedReinforcementGroup: number | null = null;
  /** Memoire d'exploration du camp du joueur (sim/exploration.ts, 2026-11-20) : cases deja vues par
   *  une de ses entites, ou explorees d'avance (exploreDisc). Remise a zero par setMap et clear. */
  exploration: ExplorationGrid = new ExplorationGrid(BOARD_W, BOARD_H);
  /** Derniere marque d'exploration par entite (case et rayon). */
  private readonly exploredFrom = new Map<number, string>();
  /** Cases reliees au but (en cache par liste d'obstacles et but). */
  private reachCache: { obstacles: ObstacleDef[]; goal: string; test: (x: number, z: number) => boolean } | null = null;
  /** Ordres manuels termines pendant le dernier step (arrivee, cible perdue,
   *  inaccessible, aucun progres) — voir sim/orders.ts, OrderEndEvent. Vide
   *  et repeuple a chaque tick. Permet a l'interface de signaler un echec. */
  orderEvents: OrderEndEvent[] = [];
  /** Defense locale des batiments (2026-11-08, sim/systems/localDefense.ts) :
   *  temps de simulation de la derniere alerte par batiment (id), pour le
   *  temps mort LOCAL_DEFENSE_ALERT_COOLDOWN. */
  private readonly defenseAlerts = new Map<number, number>();
  /** Obstacles et dimensions du plateau actuellement charge (voir setMap) —
   *  distinct de l'etat de bataille : clear() ne les reinitialise PAS, changer
   *  de map ne doit pas forcement passer par la remise a zero d'une bataille
   *  en cours. Par defaut, la map codee en dur historique (voir
   *  config/mapDef.ts) — premiere etape du chantier editeur de maps.
   *  FILTRE aux obstacles BLOQUANTS uniquement (voir isBlockingMapObstacle,
   *  2026-10-28) : les decors (purement visuels) ne font jamais partie de
   *  cette liste, donc aucun systeme de simulation (mouvement, ligne de
   *  tir, pathfinding, capacites) n'a besoin de connaitre `kind` — c'est la
   *  liste elle-meme qui est deja la bonne. */
  obstacles: ObstacleDef[] = OBSTACLES.filter(isBlockingMapObstacle);
  boardWidth: number = BOARD_W;
  boardHeight: number = BOARD_H;

  private rng: Rng;
  private nextId = 1;
  /** Index par id (2026-08-13, chantier optimisation) — les entites ne sont
   *  JAMAIS retirees de `entities` (mortes = alive:false, voir spawn/deathSystem),
   *  donc cette Map n'a besoin d'etre alimentee qu'a la creation (spawn) : pas
   *  de reconstruction par tick necessaire. Remplace les `entities.find(e =>
   *  e.id === x)` lineaires cote rendu (main.ts) par un lookup O(1) — mesure
   *  utile a mesure que le nombre d'evenements de combat par tick grandit
   *  avec la taille des vagues. */
  private readonly entityById = new Map<number, Entity>();

  /** Empreinte-obstacle d'un bâtiment gameplay SPAWNÉ (Mine, Baliste — voir
   *  spawnBuilding), mappée par id d'entité — sert UNIQUEMENT à la retirer de
   *  `this.obstacles` au moment précis de sa destruction (voir step(),
   *  releaseDeadBuildingFootprints : "mettre à jour navigation/occupancy
   *  IMMÉDIATEMENT à destruction", demande explicite d'Antoine). Vide pour
   *  toute bataille sans bâtiment gameplay détruit — coût nul dans ce cas. */
  private readonly buildingFootprints = new Map<number, ObstacleDef>();

  /** Cases d'eau (cellKey) de la carte chargee (World.setMap) : refus des
   *  destinations sur l'eau (sim/orders.ts, applyCommands). */
  private waterCells: ReadonlySet<string> = new Set();

  /** Commandes du joueur en attente, appliquees au debut du prochain step. */
  private commandQueue: PlayerCommand[] = [];
  /** Dernier numero de deplacement commun attribue (sim/orders.ts, UnitOrder.group). */
  private moveGroupSeq = 0;
  /** Changements d'equipement des Heros, appliques au debut du prochain pas. */
  private equipmentQueue: { entityId: number; bonus: HeroEquipmentBonus }[] = [];
  private inventoryQueue: { entityId: number; action: InventoryAction }[] = [];
  private rallyQueue: { entityId: number; point: { x: number; z: number; nodeId?: number } | null }[] = [];

  constructor(seed: number = randomSeed()) {
    this.seed = seed;
    this.rng = new Rng(seed);
  }

  /**
   * Charge une map : obstacles + dimensions du plateau, lus par step()
   * ensuite. N'affecte pas les entites deja en jeu — a appeler avant de
   * peupler une nouvelle bataille (voir main.ts). Filtre les decors (voir
   * isBlockingMapObstacle) — le RENDU, lui, continue de lire `map.obstacles`
   * non filtre (voir render/board.ts) : un decor reste visible, juste sans
   * collision cote simulation.
   *
   * 2026-08-16 (chantier map irreguliere) : `boardWidth`/`boardHeight` ne
   * sont plus lus directement depuis `map.width`/`map.height`, mais DERIVES
   * de l'emprise REELLE des cellules de terrain (voir
   * config/mapDef.ts, resolveMapCells/computeMapCellBounds) — un "PADDING"
   * symetrique autour de l'origine englobe cette emprise (potentiellement
   * asymetrique si des cellules ont ete ajoutees au-dela du rectangle
   * d'origine, voir Part AK) SANS avoir a reecrire movementSystem/
   * abilitySystem/sim/pathfinding.ts en coordonnees asymetriques — ces
   * systemes continuent de lire un simple boardWidth/boardHeight symetrique,
   * inchange dans sa forme. Pour une map RECTANGULAIRE classique (toutes les
   * maps actuelles), l'emprise est deja symetrique : ce padding ne change
   * RIEN, boardWidth/boardHeight retombent exactement sur map.width/height.
   *
   * Chaque case ABSENTE de l'emprise PADDEE devient un obstacle "vide"
   * synthetique (voir computeVoidObstacles), injecte dans `this.obstacles`
   * au meme titre qu'un rocher — TOUT le pipeline de collision/ligne de
   * tir/pathfinding deja existant (resolveObstacleCollisions,
   * findBlockingObstacle, buildPathGrid...) traite donc un "trou" dans la
   * map exactement comme un obstacle physique, sans qu'aucun de ces systemes
   * n'ait besoin d'apprendre la notion de cellule.
   */
  setMap(map: MapDef): void {
    const cells = resolveMapCells(map);
    const bounds = computeMapCellBounds(cells);
    const cellIndex = buildCellIndex(cells);

    const paddedHalfW = Math.max(Math.abs(bounds.minX), Math.abs(bounds.maxX), 1);
    const paddedHalfH = Math.max(Math.abs(bounds.minZ), Math.abs(bounds.maxZ), 1);
    this.boardWidth = paddedHalfW * 2;
    this.boardHeight = paddedHalfH * 2;
    // Memoire d'exploration a la taille de la carte (remise a zero : nouvelle carte).
    this.exploration = new ExplorationGrid(this.boardWidth, this.boardHeight);
    this.exploredFrom.clear();

    const paddedBounds: MapBounds = { minX: -paddedHalfW, maxX: paddedHalfW, minZ: -paddedHalfH, maxZ: paddedHalfH };
    // Relief (config/terrainElevation.ts) : chaque arete entre deux niveaux
    // devient une falaise fine, infranchissable a pied mais pas aux tirs.
    // Carte plate : aucune falaise, liste identique a avant le relief.
    const cliffs = computeCliffObstacles(resolveMapHeightField(map), (x, z) => cellIndex.has(cellKey(x, z)), cells);
    // Decors exclus (isBlockingMapObstacle) : purement visuels, ignores par
    // toute la simulation ; seuls les « Obstacles / structures » restent.
    // Eau (2026-11-01) : infranchissable a pied, transparente aux tirs.
    // Arbres (2026-11-02) : leurs cases aussi (computeTreeObstacles).
    this.resourceNodes = new Map(resourceNodesOf(map.obstacles).map((n) => [n.id, n]));
    this.resourceNodeAmounts.clear();
    // Reserve initiale : quantite de la carte, sinon taille du gisement, sinon type (data/resources.ts, G71).
    for (const n of this.resourceNodes.values()) this.resourceNodeAmounts.set(n.id, harvestNodeCapacity(n));
    this.depletedResourceNodes.clear();
    this.wallSpikes = null;
    this.heroMoveSpeedFactors.clear();
    this.workerHarvestSpeedFactors.clear();
    this.populationBonuses = null;
    this.passiveProductionSpecs = null;
    this.wallHpFactors.clear();
    this.buildingVisionBonuses.clear();
    // Petits tas d'une ancienne carte (MapDef.resourcePiles) : obsoletes, ignores (2026-11-23, G69).
    this.itemDrops = [];
    this.camps = [];
    this.chests = [];
    this.waterCells = waterCellKeys(map.surfaceCells);
    const water = computeWaterObstacles(this.waterCells, cellIndex, paddedBounds);
    const sources = computeResourceObstacles(map.obstacles, this.waterCells, cellIndex, paddedBounds);
    this.obstacles = [...map.obstacles.filter(isBlockingMapObstacle), ...computeVoidObstacles(cellIndex, paddedBounds), ...cliffs, ...water, ...sources];
    this.resourceContext = { obstacles: map.obstacles, water: this.waterCells, cellIndex, bounds: paddedBounds };
    this.resourceCells = resourceNodeCellKeys(map.obstacles);
  }

  /**
   * Source epuisee (arbre abattu, gisement de pierre ou d'or vide,
   * 2026-11-02) : plus de ressource, ses cases ne bloquent plus (sauf celles
   * d'une autre source debout) et redeviennent constructibles. Les obstacles
   * des sources sont recalcules et `this.obstacles` remplace : grille de
   * pathfinding, collisions et cases reliees au camp suivent des le pas
   * suivant (caches par tableau). Volontaire : vider un gisement ou abattre
   * une foret peut ouvrir un chemin, aux vagues aussi. Evenement pour le
   * rendu (souche, gravats).
   */
  depleteResourceNode(nodeId: number): void {
    const ctx = this.resourceContext;
    const node = this.resourceNodes.get(nodeId);
    const source = ctx?.obstacles[nodeId];
    if (!ctx || !node || !source || this.depletedResourceNodes.has(nodeId)) return;
    this.depletedResourceNodes.add(nodeId);
    this.resourceNodeAmounts.set(nodeId, 0);
    const standing = ctx.obstacles.filter((_, i) => !this.depletedResourceNodes.has(i));
    const sources = computeResourceObstacles(standing, ctx.water, ctx.cellIndex, ctx.bounds);
    this.obstacles = [...this.obstacles.filter((o) => !o.terrainResource), ...sources];
    const before = this.resourceCells;
    this.resourceCells = resourceNodeCellKeys(standing);
    const cells = resourceNodeCells(source).filter((c) => before.has(cellKey(c.x, c.z)) && !this.resourceCells.has(cellKey(c.x, c.z)));
    this.resourceDepletedEvents.push({ nodeId, resource: node.resource, x: node.x, z: node.z, cells });
  }

  /** Vrai si le point (x, z) est sur une case d'eau de la carte chargee. */
  isWaterAt(x: number, z: number): boolean {
    return this.waterCells.size > 0 && this.waterCells.has(cellKey(Math.floor(x), Math.floor(z)));
  }

  /** `hp` optionnel : par defaut pleins PV (`def.stats.maxHp`), mais la
   *  phase de placement passe les PV ACTUELS d'une unite survivante d'une
   *  vague precedente (voir run/runState.ts, OwnedUnit.hp — confirme par
   *  Antoine : une unite blessee reste blessee tant qu'elle n'est pas
   *  soignee en boutique, elle ne doit pas reapparaitre a pleins PV).
   *  `statOverrides` optionnel : patch applique PAR-DESSUS les stats de base
   *  (voir Entity.stats, "pipeline base -> talents -> achats -> buffs") — la
   *  simulation ne sait pas POURQUOI une stat differe de la base (talent
   *  permanent, achat de run...), elle recoit juste le nombre final. Utilise
   *  pour l'instant par le talent "Réflexes de vétéran" (voir main.ts).
   *  `abilityDamageBonus` optionnel (defaut 0) : voir Entity.abilityDamageBonus
   *  — meme principe que statOverrides, mais pour le damage d'une CAPACITE
   *  (Boule de feu du Mage...) plutot qu'une UnitStats classique (2026-08-13,
   *  boutique d'amelioration permanente — voir run/playerUnitStats.ts).
   *  `tauntShieldBonus` optionnel (defaut 0) : voir Entity.tauntShieldBonus —
   *  meme principe, bonus PERMANENT du JOUEUR sur le bouclier gagne par
   *  ennemi provoque (Sentinelle, 2026-08-14 — voir
   *  run/playerUnitStats.ts), toujours 0 pour un ennemi. */
  spawn(
    unitId: string,
    team: Team,
    x: number,
    z: number,
    hp?: number,
    statOverrides?: Partial<UnitStats>,
    abilityDamageBonus = 0,
    tauntShieldBonus = 0,
  ): Entity {
    const def = getUnit(unitId);
    const entity: Entity = {
      id: this.nextId++,
      team,
      unitId,
      // Niveau 1 par defaut ; l'appelant pose le niveau resolu (carte,
      // amelioration, vague) juste apres, voir data/unitLevels.ts.
      level: DEFAULT_UNIT_LEVEL,
      x,
      z,
      prevX: x,
      prevZ: z,
      // 2026-08-13, correctif "PV vides malgre l'amelioration ennemie par
      // vague" : quand `hp` est omis, repli sur le maxHp DEJA PATCHE par
      // statOverrides (s'il en fournit un) plutot que le maxHp de BASE —
      // sinon une unite (joueur EN TEST via setupTestBattle, ou ENNEMI via
      // enemyStatOverrides) dont statOverrides.maxHp a ete augmente
      // apparaissait avec des PV ACTUELS a l'ancien plafond, donc des pips
      // vides des le spawn malgre des PV pleins. Sans effet sur les spawns
      // qui passent deja `hp` explicitement (ex. survivants de placement,
      // qui gerent eux-memes leurs PV actuels).
      hp: hp ?? statOverrides?.maxHp ?? def.stats.maxHp,
      alive: true,
      damageTaken: 0,
      targetId: null,
      order: { type: 'assault' },
      orderProgressTimer: 0,
      orderProgressRef: Number.POSITIVE_INFINITY,
      attackTimer: 0,
      pendingAttack: null,
      sidestepTimer: 0,
      sidestepX: 0,
      sidestepZ: 0,
      fireStand: null,
      workApproach: null,
      unreachableTargets: [],
      steerX: null,
      steerZ: null,
      path: null,
      pathGoalTileX: null,
      pathGoalTileZ: null,
      routeCarry: null,
      stuckCheckX: x,
      stuckCheckZ: z,
      stuckTimer: 0,
      orbitCheckDist: 0,
      orbitTimer: 0,
      orbitCheckTargetId: null,
      unstickTimer: 0,
      unstickSideX: 0,
      unstickSideZ: 0,
      // Vitesse effective (x1,4, data/units.ts) sur la vitesse finale.
      stats: withEffectiveMoveSpeed({ ...def.stats, ...statOverrides }),
      abilityCooldowns: {},
      dash: null,
      cast: null,
      onHit: null,
      campGuard: null,
      huntZone: null,
      // Butin a la mort (data/loot.ts) : par type d'ennemi.
      lootTableId: team === 'enemy' ? ENEMY_LOOT_TABLES[unitId] ?? null : null,
      lootPending: team === 'enemy',
      destructible: null,
      rally: null,
      abilityDamageBonus,
      rootTimer: 0,
      stunTimer: 0,
      tauntTimer: 0,
      tauntSourceId: null,
      spikeCooldown: 0,
      shield: 0,
      shieldTimer: 0,
      tauntShieldBonus,
      neutralProgressZ: z,
      neutralStuckTimer: 0,
      hero: null,
      worker: def.worker ? { working: null, workTimer: 0, repairJob: null, idleSeconds: 0, autoRetryIn: 0, autoNodeId: null, autoWorked: false } : null,
      // Cargo economique : Villageois des sa creation ; Heros dans spawnHero.
      cargo: def.worker ? { ...createCargo(CARGO_CAPACITY.villageois), returnTo: null, auto: false } : null,
      construction: null,
      isBuilding: false,
      // Une unite normale compte TOUJOURS pour la survie de sa faction —
      // jamais configurable (voir Entity.countsForDefeat).
      countsForDefeat: true,
      // Une unite normale n'a jamais de footprint de collision propre (voir
      // Entity.footprintObstacle, seul spawnBuilding en pose un).
      footprintObstacle: null,
      // Une unite normale ne produit jamais rien (voir
      // Entity.productionQueue).
      productionQueue: [],
      productionOrders: [],
      productionWaitingForPopulation: false,
      productionPausedForPopulation: false,
      passiveProduction: null,
      buildingAttack: null,
      wall: null,
    };
    this.entities.push(entity);
    this.entityById.set(entity.id, entity);
    return entity;
  }

  /**
   * Spawn d'un BATIMENT GAMEPLAY (Mine, Baliste — 2026-08-16, voir
   * data/buildings.ts) : contrairement a spawn() ci-dessus, ne passe JAMAIS
   * par getUnit()/data/units.ts — un batiment n'est pas une unite (pas de
   * deplacement ; un batiment defensif tire via `buildingAttack`, jamais via
   * le ciblage ou le combat des unites), voir BuildingDef pour le detail des
   * champs consommes. `stats` est construit
   * directement ici avec des valeurs neutres (aggroRange=0 garantit qu'il ne
   * verrouille jamais de cible lui-meme, moveSpeed=0 combine au filtre
   * `isBuilding` de movementSystem garantit l'immobilite) — targetingSystem/
   * combatSystem/deathSystem restent, eux, entierement GENERIQUES : un
   * batiment est cible et endommage exactement comme une unite, sans le
   * moindre `if` special dans ces systemes.
   *
   * `footprint` optionnel : si fourni, injecte immediatement cette empreinte
   * dans `this.obstacles` (bloque mouvement/ligne de tir/pathfinding comme
   * n'importe quel obstacle) ET retient l'association id -> obstacle pour la
   * retirer automatiquement des que le batiment meurt (voir
   * releaseDeadBuildingFootprints) — sans ca, detruire une Mine laisserait
   * sa case bloquee pour toujours malgre l'Entity morte.
   */
  /**
   * `maxHpOverride` (2026-08-16, amelioration permanente "+10 PV/niveau" de
   * la Baliste — voir run/ballistaUpgradeEffects.ts, effectiveBallistaMaxHp) :
   * plafond de PV REELLEMENT applique, `def.maxHp` restant la valeur de BASE
   * inchangee (jamais mutee) — absent/undefined pour tout batiment sans
   * amelioration de PV (la Mine aujourd'hui). Meme motif exact que
   * World.spawn(), `statOverrides.maxHp` : `hp` retombe sur ce plafond
   * EFFECTIF (jamais `def.maxHp` seul) quand il est omis, pour qu'un
   * batiment ameliore apparaisse toujours a PLEINS PV effectifs plutot que
   * blesse des le spawn (meme classe de bug que "je commence a 5/9" deja
   * corrigee pour les unites, voir CLAUDE.md).
   */
  /**
   * Un batiment apparait sans aucune unite a produire : la production passe
   * uniquement par sa file temps reel (queueProduction), payee par le joueur
   * (2026-11-04 ; l'ancien quota gratuit de debut de manche, BuildingDef
   * .production, a ete retire).
   */
  spawnBuilding(
    def: BuildingDef,
    team: Team,
    x: number,
    z: number,
    footprint?: ObstacleDef,
    hp?: number,
    maxHpOverride?: number,
    /** Attaque effective (Tour : rang du type), deja resolue ; absente : valeurs de base des donnees. */
    attackOverride?: BuildingAttackOverride,
    /** Chantier (Entity.construction) : avancement et duree, ou absent
     *  (batiment construit). */
    construction?: ConstructionState,
  ): Entity {
    // Niveau de ville requis (2026-11-21, G63) : un chantier du joueur d'un batiment encore verrouille
    // n'est jamais cree. L'interface verifie avant tout paiement (canStartConstruction) : ce cas est une
    // erreur de programmation, pas un refus de jeu.
    if (construction && !this.canStartConstruction(team, def.id)) throw new Error(`Chantier refusé : ${def.id} demande le niveau de ville ${def.requiredTownLevel}`);
    const effectiveMaxHp = maxHpOverride ?? def.maxHp;
    const entity: Entity = {
      id: this.nextId++,
      team,
      unitId: def.id,
      level: DEFAULT_UNIT_LEVEL,
      x,
      z,
      prevX: x,
      prevZ: z,
      hp: hp ?? effectiveMaxHp,
      alive: true,
      damageTaken: 0,
      targetId: null,
      // Un batiment n'est jamais commandable (voir sim/orders.ts,
      // isCommandable) : cette valeur par defaut n'est jamais modifiee.
      order: { type: 'assault' },
      orderProgressTimer: 0,
      orderProgressRef: Number.POSITIVE_INFINITY,
      attackTimer: 0,
      pendingAttack: null,
      sidestepTimer: 0,
      sidestepX: 0,
      sidestepZ: 0,
      fireStand: null,
      workApproach: null,
      unreachableTargets: [],
      steerX: null,
      steerZ: null,
      path: null,
      pathGoalTileX: null,
      pathGoalTileZ: null,
      routeCarry: null,
      stuckCheckX: x,
      stuckCheckZ: z,
      stuckTimer: 0,
      orbitCheckDist: 0,
      orbitTimer: 0,
      orbitCheckTargetId: null,
      unstickTimer: 0,
      unstickSideX: 0,
      unstickSideZ: 0,
      stats: {
        maxHp: effectiveMaxHp,
        damage: 0,
        attackRange: 0,
        // 0 = ne verrouille JAMAIS de cible lui-meme (targetingSystem,
        // findNearestEnemy commence a bestDist=aggroRange, donc aucune
        // distance >= 0 ne peut jamais faire mieux) — un batiment ne "joue"
        // pas, il encaisse. Rien ne l'empeche en revanche d'ETRE la cible
        // d'un ennemi (targetingSystem ne discrimine jamais par type,
        // seulement par equipe/distance/portee).
        aggroRange: 0,
        moveSpeed: 0,
        attackCooldown: Number.POSITIVE_INFINITY,
        missChance: 0,
        dodgeChance: 0,
        radius: def.radius,
        canAttackWhileMoving: false,
      },
      abilityCooldowns: {},
      dash: null,
      cast: null,
      onHit: null,
      campGuard: null,
      huntZone: null,
      lootTableId: null,
      lootPending: false,
      destructible: null,
      rally: null,
      abilityDamageBonus: 0,
      rootTimer: 0,
      stunTimer: 0,
      tauntTimer: 0,
      tauntSourceId: null,
      spikeCooldown: 0,
      shield: 0,
      shieldTimer: 0,
      tauntShieldBonus: 0,
      neutralProgressZ: z,
      neutralStuckTimer: 0,
      hero: null,
      worker: null,
      cargo: null,
      construction: construction ? { ...construction } : null,
      isBuilding: true,
      // Un chantier ne compte jamais pour la defaite (sim/systems/hero.ts).
      countsForDefeat: construction ? false : def.countsForDefeat,
      // Meme reference que celle poussee dans this.obstacles juste en
      // dessous (jamais une copie) — voir Entity.footprintObstacle pour le
      // correctif que ca permet (un batiment ne bloque plus sa propre ligne
      // de tir/poursuite vers lui-meme).
      footprintObstacle: footprint ?? null,
      // Unites terminees en attente de sortie (voir Entity.productionQueue) :
      // aucune a l'apparition, seule la file temps reel en ajoute.
      productionQueue: [],
      productionOrders: [],
      productionWaitingForPopulation: false,
      productionPausedForPopulation: false,
      // Production passive (2026-12-05) : compteur a zero ; il ne part qu'une fois le chantier termine.
      passiveProduction: { elapsed: 0, next: 0, paused: false },
      // Batiment defensif (Tour) : attaque EFFECTIVE du rang du type
      // (attackOverride : degats, recharge, fleches par salve), base sinon.
      // Premier tir des qu'une cible est a portee.
      buildingAttack: def.attack
        ? {
            damage: attackOverride?.damage ?? def.attack.damage,
            rangeTiles: def.attack.rangeTiles,
            cooldownSeconds: attackOverride?.cooldownSeconds ?? def.attack.cooldownSeconds,
            projectileSpeed: def.attack.projectileSpeed,
            arrows: attackOverride?.arrows ?? 1,
            // Salve etalee, degats degressifs, tir non guide (2026-12-04) : valeurs de base du type, sans rang.
            speedJitter: def.attack.projectileSpeedJitter ?? 0,
            shotDelay: def.attack.volleyShotDelaySeconds ?? 0,
            shotDelayJitter: def.attack.volleyShotDelayJitterSeconds ?? 0,
            damageFactor: def.attack.volleyDamageFactor ?? 1,
            aimSpread: def.attack.aimSpreadTiles ?? null,
            volley: null,
            timer: 0,
            targetId: null,
          }
        : null,
      // Piece de mur V2 : renseignee par spawnWallPiece.
      wall: null,
      // Vision des batiments du camp (rangs de la Tour), deja resolue.
      visionBonus: this.buildingVisionBonuses.get(team) ?? 0,
    };
    this.entities.push(entity);
    this.entityById.set(entity.id, entity);
    if (footprint) {
      // Nouveau tableau (jamais une mutation en place) : les bornes des
      // obstacles sont mises en cache par identite de tableau (sim/geometry.ts,
      // KI-01). Batiment a cour (ObstacleDef.court, G85) : ses pieces seules,
      // la cour reste praticable.
      this.obstacles = [...this.obstacles, ...blockingPartsOf(footprint)];
      this.buildingFootprints.set(entity.id, footprint);
    }
    return entity;
  }

  /** Prochain identifiant de ligne de mur (Entity.wall.lineId). */
  private nextWallLineId = 1;

  /** Pose une ligne de mur V2 de A a B (data/walls.ts, core/wallLine.ts) :
   *  segments internes egaux, chacun une entite (PV selon sa longueur,
   *  emprise en capsule), dans l'ordre depuis A. `gates` : rangs des
   *  segments poses en porte. `construction` : chaque piece est un chantier
   *  (le Heros les bâtit, de A vers B) ; sinon elles sont bâties (cartes).
   *  `openGates` : portes bâties posees ouvertes. */
  spawnWallLine(team: Team, wallType: string, line: WallSegment, opts: { construction?: boolean; gates?: readonly number[]; openGates?: boolean } = {}): Entity[] {
    const type = getWallType(wallType);
    // Chantier de mur : tout ou rien (aucune piece creee si l'une est verrouillee, spawnBuilding).
    if (opts.construction && (!this.canStartConstruction(team, type.segmentBuildingId) || ((opts.gates?.length ?? 0) > 0 && !this.canStartConstruction(team, type.gateBuildingId)))) {
      throw new Error(`Chantier refusé : ${wallType} demande un niveau de ville supérieur`);
    }
    const lineId = this.nextWallLineId++;
    return segmentWallLine(line, type.segmentLength).map((s, index) => this.spawnWallPiece(team, wallType, lineId, index, s, opts.gates?.includes(index) === true, opts.construction === true, opts.openGates === true));
  }

  /** Piece d'une ligne de mur : segment ou porte, chantier ou bâtie. */
  private spawnWallPiece(team: Team, wallType: string, lineId: number, index: number, s: WallSegment, gate: boolean, construction: boolean, open: boolean): Entity {
    const type = getWallType(wallType);
    const role = gate ? 'gate' : 'segment';
    const def = getBuilding(gate ? type.gateBuildingId : type.segmentBuildingId);
    const length = wallLength(s);
    // Rang de la famille de murs (2026-11-30) : +15 % de PV par rang, facteur deja resolu (setWallHpFactor).
    const maxHp = Math.max(1, Math.round(wallPieceMaxHp(type, role, length) * (this.wallHpFactors.get(`${team}:${wallType}`) ?? 1)));
    const site = construction ? { progress: 0, buildTime: wallPieceBuildTime(type, role, length) } : undefined;
    const hp = construction ? Math.max(1, Math.round(maxHp * CONSTRUCTION_START_HP_FRACTION)) : maxHp;
    const footprint = wallSegmentObstacle(s, type.halfWidth);
    // Porte : son etat est partage par l'entite et son emprise (toujours
    // dans World.obstacles ; ouverte, elle ne laisse passer que les allies).
    const opened = gate && open && !construction;
    const door = gate ? { owner: team, open: opened, wantOpen: opened, built: !construction, locked: false } : null;
    if (door) footprint.door = door;
    const e = this.spawnBuilding(def, team, (s.ax + s.bx) / 2, (s.az + s.bz) / 2, footprint, hp, maxHp, undefined, site);
    e.wall = { wallType, lineId, index, ax: s.ax, az: s.az, bx: s.bx, bz: s.bz, door };
    return e;
  }

  /** Remplace le segment `entityId` (bati ou chantier) par une PORTE de
   *  meme geometrie, en chantier (porte de palissade, pose en jeu). Le
   *  segment quitte la partie sans etre "detruit" (aucun PV a 0) ; renvoie
   *  la porte, ou null si `entityId` n'est pas un segment vivant. */
  replaceWallSegmentWithGate(entityId: number): Entity | null {
    const old = this.entityById.get(entityId);
    if (!old || !old.alive || !old.wall || old.wall.door) return null;
    // Porte encore verrouillee par le niveau de la ville : le segment reste.
    if (!this.canStartConstruction(old.team, getWallType(old.wall.wallType).gateBuildingId)) return null;
    const w = old.wall;
    old.alive = false;
    this.releaseDeadBuildingFootprints();
    return this.spawnWallPiece(old.team, w.wallType, w.lineId, w.index, w, true, true, false);
  }

  /** Porte : etat voulu par le camp `issuer` (allie du proprietaire,
   *  sim/relations.ts), applique au prochain pas (sim/systems/doors.ts ; une
   *  fermeture attend que l'ouverture soit libre). Faux si `entityId` n'est
   *  pas une porte vivante de ce camp ou d'un allie. */
  setDoorWanted(entityId: number, open: boolean, issuer: Team): boolean {
    const e = this.entityById.get(entityId);
    const door = e?.wall?.door;
    if (!e || !door || !e.alive || !areAllied(issuer, door.owner)) return false;
    door.wantOpen = open;
    return true;
  }

  /** Porte verrouillee fermee (`locked` vrai) ou remise en mode automatique
   *  (faux), par le camp `issuer` allie du proprietaire (2026-11-08, decision
   *  d'Antoine ; sim/systems/doors.ts). Verrouillee : fermeture demandee
   *  (appliquee des que l'ouverture est libre), plus d'ouverture
   *  automatique, et la porte bloque aussi ses allies (sim/relations.ts) :
   *  les listes d'obstacles par camp et les grilles A* sont renouvelees.
   *  Faux si `entityId` n'est pas une porte vivante de ce camp ou d'un allie. */
  setDoorLocked(entityId: number, locked: boolean, issuer: Team): boolean {
    const e = this.entityById.get(entityId);
    const door = e?.wall?.door;
    if (!e || !door || !e.alive || !areAllied(issuer, door.owner)) return false;
    if (door.locked === locked) return true;
    door.locked = locked;
    if (locked) door.wantOpen = false;
    this.refreshDoorPassages();
    return true;
  }

  /** Une porte s'est ouverte ou fermee : NOUVEAU tableau d'obstacles (meme
   *  contenu), pour que les listes par camp, leurs bornes et les grilles A*,
   *  en cache par identite de tableau (sim/geometry.ts, KI-01), suivent son
   *  etat. */
  private refreshDoorPassages(): void {
    this.obstacles = [...this.obstacles];
  }

  /** Lookup O(1) par id — voir `entityById`. `undefined` si l'id n'existe
   *  pas (ne devrait arriver que pour un id perime d'une bataille precedente,
   *  jamais en cours de bataille reelle). */
  getById(id: number): Entity | undefined {
    return this.entityById.get(id);
  }

  /** Retire du pipeline de collision/ligne de tir/pathfinding l'empreinte de
   *  tout batiment gameplay qui vient de mourir CE tick (voir spawnBuilding) —
   *  appelee juste apres deathSystem dans step(). O(batiments gameplay
   *  encore trackes), jamais O(obstacles) : `buildingFootprints` ne contient
   *  jamais que les quelques batiments gameplay reellement spawnes (0-2
   *  aujourd'hui), pas les dizaines d'obstacles de decor. */
  private releaseDeadBuildingFootprints(): void {
    if (this.buildingFootprints.size === 0) return;
    const released = new Set<ObstacleDef>();
    for (const [id, obstacle] of this.buildingFootprints) {
      const entity = this.entityById.get(id);
      if (!entity || entity.alive) continue;
      for (const part of blockingPartsOf(obstacle)) released.add(part);
      this.buildingFootprints.delete(id);
    }
    // Nouveau tableau plutot qu'un splice : un tableau modifie en place
    // garderait ses bornes en cache (sim/geometry.ts), et l'emprise d'un
    // batiment detruit continuerait de bloquer le deplacement (KI-01).
    if (released.size > 0) this.obstacles = this.obstacles.filter((o) => !released.has(o));
  }

  /** Nombre d'entites VIVANTES d'une equipe qui COMPTENT pour sa survie
   *  (voir Entity.countsForDefeat) — source UNIQUE de la condition de
   *  victoire/defaite (voir main.ts, run/runState.ts applyBattleOutcome) :
   *  une unite compte toujours, un batiment gameplay selon sa BuildingDef.
   *  Distinct de countAlive() ci-dessous (compte BRUT, utilise par le
   *  panneau de debug — y voir un batiment gameplay est deja l'info utile
   *  la, pas besoin d'y filtrer). */
  /** Heros (data/hero.ts) du camp `team` : fiche du niveau, progression de
   *  la run (XP, niveau, morts, sac, mana). `hp` : PV actuels, pleins par
   *  defaut. `kit` : mana et sorts deja resolus (data/heroes.ts, heroKit) ;
   *  mana plein par defaut. */
  spawnHero(team: Team, x: number, z: number, progress: { xp: number; level: number; deaths: number; inventory?: HeroInventory; mana?: number }, hp?: number, kit: HeroKit = heroKit(DEFAULT_HERO_ID), equipment?: HeroEquipmentBonus): Entity {
    const inventory = progress.inventory ?? createHeroInventory();
    // Bonus des items portes (sim/inventory.ts), sauf bonus impose (essais).
    equipment ??= progress.inventory ? resolveEquipmentBonus(inventory) : NO_EQUIPMENT_BONUS;
    const e = this.spawn('hero', team, x, z, hp, heroStatsForLevel(progress.level));
    e.level = normalizeUnitLevel(progress.level);
    e.cargo = { ...createCargo(CARGO_CAPACITY.hero), returnTo: null, auto: false };
    e.hero = {
      xp: progress.xp,
      level: progress.level,
      deaths: progress.deaths,
      respawnTimer: 0,
      working: null,
      workTimer: 0,
      inventory,
      repairJob: null,
      heroId: kit.heroId,
      mana: Math.min(kit.maxMana, progress.mana ?? kit.maxMana),
      maxMana: kit.maxMana,
      manaRegen: kit.manaRegen,
      visionRadius: kit.visionRadius,
      spells: kit.spells,
      spellCast: null,
      whirlwind: null,
      pendingWhirlwind: null,
      spellCooldowns: {},
      baseMaxMana: kit.maxMana,
      baseManaRegen: kit.manaRegen,
      equipment: { ...equipment },
      moveSpeedFactor: this.heroMoveSpeedFactors.get(team) ?? 1,
    };
    // Equipement porte des l'apparition, ou marche acceleree (Ecurie) : stats finales (meme proportion).
    if (e.hero.moveSpeedFactor !== 1 || Object.values(equipment).some((v) => (Array.isArray(v) ? v.length > 0 : v !== 0))) refreshHeroStats(e, 'ratio');
    return e;
  }

  /** Facteur de vitesse du geste de recolte des Villageois du camp `team` (2026-11-30, rang de l'Hotel de ville,
   *  run/rankEffects.ts), deja resolu par l'orchestration ; lu a chaque geste (sim/systems/cargo.ts). */
  setWorkerHarvestSpeedFactor(team: Team, factor: number): void {
    this.workerHarvestSpeedFactors.set(team, factor);
  }

  /** Places de population par batiment bati, par type (2026-11-30, rang de la Maison), deja resolues : remplacent
   *  BuildingDef.populationBonus pour ces types (data/population.ts). */
  setPopulationBonuses(bonuses: Readonly<Record<string, number>>): void {
    this.populationBonuses = { ...bonuses };
  }

  /** Production PASSIVE des batiments du joueur, par type (2026-12-05), deja resolue : unites a tour de role et duree
   *  de chacune (sim/systems/buildingProduction.ts tickPassiveProduction). Les compteurs en cours sont gardes. */
  setPassiveProduction(specs: Readonly<Record<string, PassiveProductionSpec>>): void {
    this.passiveProductionSpecs = Object.fromEntries(Object.entries(specs).map(([id, s]) => [id, { units: s.units.map((u) => ({ ...u })) }]));
  }

  /** Production passive resolue (lecture : fiche, HUD, controles) ; null sans production passive. */
  get passiveProduction(): Readonly<Record<string, PassiveProductionSpec>> | null {
    return this.passiveProductionSpecs;
  }

  /** Facteur de PV des pieces de mur `wallType` du camp `team` (2026-11-30, rang de la palissade : +15 % par rang),
   *  deja resolu : retenu pour les pieces a venir et applique aux pieces vivantes (segments et portes, chantiers
   *  compris) : PV max = PV de la piece selon sa longueur x facteur, PV actuels augmentes du meme ecart (convention
   *  des batiments). Sans effet si le facteur ne change pas. */
  setWallHpFactor(team: Team, wallType: string, factor: number): void {
    const key = `${team}:${wallType}`;
    if ((this.wallHpFactors.get(key) ?? 1) === factor) return;
    this.wallHpFactors.set(key, factor);
    const type = getWallType(wallType);
    for (const e of this.entities) {
      if (!e.alive || e.team !== team || !e.wall || e.wall.wallType !== wallType) continue;
      const base = wallPieceMaxHp(type, e.wall.door ? 'gate' : 'segment', wallLength(e.wall));
      const maxHp = Math.max(1, Math.round(base * factor));
      const delta = maxHp - e.stats.maxHp;
      e.stats = { ...e.stats, maxHp };
      e.hp = Math.min(maxHp, e.hp + Math.max(0, delta));
    }
  }

  /** Facteur de vitesse de marche des Heros du camp `team` (2026-11-29, rang de l'Ecurie, run/moveSpeedBonus.ts),
   *  deja resolu par l'orchestration : retenu pour les Heros a venir et applique aux Heros presents, morts compris
   *  (stats recalculees d'un bloc, PV et mana inchanges). Sans effet si le facteur ne change pas. */
  setHeroMoveSpeedFactor(team: Team, factor: number): void {
    if ((this.heroMoveSpeedFactors.get(team) ?? 1) === factor) return;
    this.heroMoveSpeedFactors.set(team, factor);
    for (const e of this.entities) {
      if (e.team !== team || !e.hero || e.hero.moveSpeedFactor === factor) continue;
      e.hero.moveSpeedFactor = factor;
      refreshHeroStats(e, 'ratio');
    }
  }

  /** Heros recrute ou cree pour le joueur (2026-11-21, G63) : au niveau et a l'experience ACTUELS de la
   *  ville (World.town), sans mort, sac vide, mana plein ; ses etats (PV, mana, sorts, recharges, sac,
   *  morts) lui sont propres. `kit` : Heros a creer (data/heroes.ts, heroKit). */
  recruitHero(team: Team, x: number, z: number, kit: HeroKit = heroKit(DEFAULT_HERO_ID), inventory?: HeroInventory): Entity {
    return this.spawnHero(team, x, z, { xp: this.town.xp, level: this.town.level, deaths: 0, ...(inventory ? { inventory } : {}) }, undefined, kit);
  }

  /** Niveau de ville requis (2026-11-21, G63, BuildingDef.requiredTownLevel) : vrai si le camp `team` peut
   *  commencer un chantier de `buildingId` a ce pas. Seul le camp du joueur a une ville. */
  canStartConstruction(team: Team, buildingId: string): boolean {
    return team !== 'player' || isBuildingUnlocked(this.town, buildingId);
  }

  /** Experience ajoutee a la ville hors d'une mort (outils, tests) : memes montees de niveau, suivies par
   *  tous les Heros du joueur. Le jeu n'a pas d'autre source que townXpSystem. */
  addTownXp(amount: number): void {
    gainTownXp(this.town, this.entities, amount, null, this.heroEvents, this.townEvents);
  }

  /** Pose un item au sol (butin d'un ennemi, d'un coffre, d'un camp ; sac
   *  plein). Renvoie son id. Deterministe : ordre d'appel. */
  dropItem(itemId: string, x: number, z: number): number {
    const id = this.itemDrops.length;
    this.itemDrops.push({ id, x, z, itemId, taken: false });
    return id;
  }

  /** Camp neutre (2026-11-02) : gardes de l'equipe adverse a leurs postes
   *  (ordre Garde, hors du compte de fin de vague, lies au camp) et son
   *  coffre, verrouille tant qu'ils vivent. Deterministe : ordre d'appel. */
  addCamp(spec: CampSpec): CampState {
    const camp: CampState = {
      id: this.camps.length,
      kind: spec.kind,
      x: spec.x,
      z: spec.z,
      detectRadius: spec.detectRadius,
      leashRadius: spec.leashRadius,
      regenPerSecond: spec.regenPerSecond,
      guardIds: [],
      state: 'active',
      alerted: false,
    };
    for (const g of spec.guards) {
      const e = this.spawn(g.unitId, 'enemy', g.x, g.z);
      e.level = normalizeUnitLevel(g.level);
      e.order = { type: 'guard' };
      e.countsForDefeat = false;
      e.campGuard = { campId: camp.id, postX: g.x, postZ: g.z, returning: false, lastHp: e.hp, calm: true };
      camp.guardIds.push(e.id);
    }
    this.camps.push(camp);
    if (spec.chest) this.chests.push({ id: this.chests.length, x: spec.chest.x, z: spec.chest.z, rotationY: spec.chest.rotationY, campId: camp.id, lootTableId: spec.chest.lootTableId, opened: false });
    return camp;
  }

  /** Ouvre un coffre : tirage de sa table avec la RNG du monde, item pose
   *  devant lui. Une seule fois. */
  private lootChest(chest: Chest): { itemId: string | null; dropId: number | null } {
    chest.opened = true;
    const table = LOOT_TABLES[chest.lootTableId];
    const itemId = table ? rollLoot(table, () => this.rng.next()) : null;
    if (!itemId) return { itemId: null, dropId: null };
    const dropId = this.dropItem(itemId, chest.x + Math.sin(chest.rotationY) * 0.9, chest.z + Math.cos(chest.rotationY) * 0.9);
    this.lootEvents.push({ source: 'chest', sourceId: chest.id, itemId, dropId });
    return { itemId, dropId };
  }

  /** Apres les morts du pas, une fois par ennemi tombe (ordre des
   *  entites, RNG du monde) : sa table de butin (item pose a cote). Plus
   *  d'or au sol (2026-11-23, G69) : aucun tirage, aucun credit. Un baril
   *  detruit ne lache plus rien (G70 : ni tirage, ni tas, ni credit). */
  private rollDeathLoot(): void {
    for (const e of this.entities) {
      if (e.alive || !e.lootPending) continue;
      e.lootPending = false;
      const table = e.lootTableId ? LOOT_TABLES[e.lootTableId] : undefined;
      e.lootTableId = null;
      const itemId = table ? rollLoot(table, () => this.rng.next()) : null;
      if (itemId) this.lootEvents.push({ source: 'enemy', sourceId: e.id, itemId, dropId: this.dropItem(itemId, e.x, e.z) });
    }
  }

  /** Action de l'interface sur l'inventaire d'un Heros (deplacer, equiper,
   *  retirer, ajouter) : appliquee au debut du prochain pas fixe, dans
   *  l'ordre d'appel ; une action impossible est ignoree. */
  queueInventoryAction(entityId: number, action: InventoryAction): void {
    this.inventoryQueue.push({ entityId, action: { ...action } });
  }

  /** Point de ralliement d'un batiment allie producteur (null : retire),
   *  applique au debut du prochain pas fixe, dans l'ordre d'appel. */
  queueRallyPoint(entityId: number, point: { x: number; z: number; nodeId?: number } | null): void {
    this.rallyQueue.push({ entityId, point: point ? { x: point.x, z: point.z, ...(point.nodeId !== undefined ? { nodeId: point.nodeId } : {}) } : null });
  }

  /**
   * Sortie d'une unite produite dont le batiment a un ralliement pose sur une SOURCE (2026-11-23, RallyPoint.node,
   * `rally` : la copie de l'evenement de production) : une unite CAPABLE DE RECOLTER (sim/orders.ts, canGather :
   * Villageois, Heros) recoit directement un ordre de RECOLTE (source du ralliement, sinon voisine du meme type :
   * sim/systems/workers.ts, rallyHarvestNode), sans passer par une commande du joueur (aucun CommandResult, donc
   * aucun retour visuel d'ordre) ni attendre une autonomie. Seulement pour un ralliement explicitement pose sur une
   * ressource : aucune autonomie nouvelle pour les Heros (leur ordre de recolte suit les regles d'un ordre manuel).
   * Ce n'est pas une source « choisie seule » (autoNodeId) : source sans place -> report vers une voisine du meme
   * type, source inaccessible -> abandon signale une fois, puis l'autonomie reprend (regles des ordres de
   * recolte, movementSystem). Faux : aucun ordre donne (unite incapable de recolter, aucune source) — l'appelant
   * garde alors le deplacement vers le point de ralliement.
   */
  orderRallyHarvest(entityId: number, rally: RallyPoint): boolean {
    const e = this.entityById.get(entityId);
    if (!e || !e.alive || !canGather(e) || !rally.node) return false;
    const nodeId = rallyHarvestNode(e, { x: rally.x, z: rally.z, node: rally.node }, this.entities, this.heroWork());
    if (nodeId === null) return false;
    // Source voisine (celle du drapeau est epuisee) : les reports suivants restent autour du drapeau.
    e.order = nodeId === rally.node.id ? { type: 'harvest', nodeId } : { type: 'harvest', nodeId, redirectFrom: { x: rally.x, z: rally.z } };
    if (e.cargo) {
      e.cargo.returnTo = null;
      e.cargo.auto = false;
    }
    resetNavigation(e);
    return true;
  }

  /** Objet neutre destructible (baril) sur la case de (x, z) : une case
   *  bloquante, aucune attaque, jamais cible automatiquement, hors du compte
   *  de fin de vague. Deterministe : ordre d'appel. */
  addDestructible(kind: string, x: number, z: number): Entity {
    const def = getBuilding(kind);
    const cx = Math.floor(x) + 0.5;
    const cz = Math.floor(z) + 0.5;
    const footprint: ObstacleDef = { kind: 'building', tilesX: def.footprintTilesX ?? 1, tilesZ: def.footprintTilesZ ?? 1, x: cx, z: cz };
    const e = this.spawnBuilding(def, 'enemy', cx, cz, footprint);
    e.destructible = kind;
    e.countsForDefeat = false;
    // Aucun butin a sa destruction (2026-11-23, G70) : ni tirage, ni tas au sol.
    e.lootPending = false;
    return e;
  }

  /** Equipement d'un Heros change (bonus deja resolus) : applique au debut
   *  du prochain pas fixe, dans l'ordre d'appel (deterministe). */
  queueHeroEquipment(entityId: number, bonus: HeroEquipmentBonus): void {
    this.equipmentQueue.push({ entityId, bonus: { ...bonus } });
  }

  /** File de production temps reel (2026-11-02) : ajoute en fin de file du
   *  batiment `entityId` une unite, son amelioration ou une recherche
   *  (2026-11-05, `techId` opaque pour la simulation), `seconds` s de
   *  simulation, apres les commandes deja en file. Renvoie l'id de la
   *  commande, ou null si refusee : pas un batiment vivant et bati du joueur,
   *  ou file pleine (PRODUCTION_QUEUE_MAX). Cout, unites autorisees,
   *  amelioration ou recherche unique restent a l'orchestration. */
  queueProduction(entityId: number, order: { kind: 'unit'; unitId: string } | { kind: 'upgrade' } | { kind: 'research'; techId: string }, seconds: number): number | null {
    const e = this.entityById.get(entityId);
    if (!e || !e.alive || !e.isBuilding || e.construction || e.team !== 'player' || e.productionOrders.length >= PRODUCTION_QUEUE_MAX) return null;
    const id = this.nextProductionOrderId++;
    if (order.kind === 'unit') e.productionOrders.push({ id, kind: 'unit', unitId: order.unitId, remaining: seconds, total: seconds });
    else if (order.kind === 'upgrade') e.productionOrders.push({ id, kind: 'upgrade', remaining: seconds, total: seconds });
    else e.productionOrders.push({ id, kind: 'research', techId: order.techId, remaining: seconds, total: seconds });
    return id;
  }

  /** Reapplique a une UNITE vivante des stats effectives recalculees par
   *  l'orchestration (2026-11-05 : technologies et niveaux de producteurs,
   *  retroactifs) — meme forme que World.spawn (patch par-dessus la base,
   *  vitesse effective), la simulation ne sait pas D'OU viennent ces
   *  nombres. PV actuels a la MEME FRACTION du maximum (10 / 20 -> 11 / 22,
   *  comme l'equipement du Heros), jamais au-dessus du nouveau maximum.
   *  Jamais pour le Heros (refreshHeroStats) ni un batiment. */
  applyUnitStats(entity: Entity, statOverrides: Partial<UnitStats> | undefined, abilityDamageBonus = 0, tauntShieldBonus = 0): void {
    if (entity.hero || entity.isBuilding) return;
    const def = getUnit(entity.unitId);
    const prevMaxHp = entity.stats.maxHp;
    entity.stats = withEffectiveMoveSpeed({ ...def.stats, ...statOverrides });
    const maxHp = entity.stats.maxHp;
    if (maxHp !== prevMaxHp) entity.hp = prevMaxHp > 0 ? Math.min(maxHp, Math.round((entity.hp * maxHp) / prevMaxHp)) : maxHp;
    entity.abilityDamageBonus = abilityDamageBonus;
    entity.tauntShieldBonus = tauntShieldBonus;
  }

  /** Reapplique a un BATIMENT vivant ses PV max et, s'il attaque, ses degats
   *  (niveau du batiment, Baliste amelioree). PV actuels augmentes du MEME
   *  ECART que le maximum : les PV manquants restent les memes (convention
   *  des batiments), jamais au-dessus du nouveau maximum. */
  applyBuildingStats(entity: Entity, maxHp: number, attack?: BuildingAttackOverride | null): void {
    if (!entity.isBuilding) return;
    const delta = maxHp - entity.stats.maxHp;
    entity.stats = { ...entity.stats, maxHp };
    entity.hp = Math.min(maxHp, entity.hp + Math.max(0, delta));
    // Attaque du nouveau rang (Tour) : degats, recharge et fleches ; le tir en cours garde son delai restant.
    if (attack && entity.buildingAttack) entity.buildingAttack = { ...entity.buildingAttack, damage: attack.damage, cooldownSeconds: attack.cooldownSeconds, arrows: attack.arrows };
  }

  /** Cases de vision ajoutees aux batiments du camp `team` (2026-11-30, rangs de la Tour : +2 par rang), deja
   *  resolues : retenues pour les batiments a venir et appliquees aux batiments presents (murs, chantiers compris :
   *  un chantier garde sa vision propre tant qu'il n'est pas termine, voir visionRadiusOf). */
  setBuildingVisionBonus(team: Team, cases: number): void {
    this.buildingVisionBonuses.set(team, cases);
    for (const e of this.entities) if (e.isBuilding && e.team === team && !e.destructible) e.visionBonus = cases;
  }

  /** Recherche de la ville (World.townResearch) : `techId` pendant `seconds` s de simulation. Renvoie l'id de la
   *  commande, ou null si cette recherche est deja en cours (une seule par `techId` : deux demandes au meme pas
   *  n'en lancent qu'une). */
  queueTownResearch(techId: string, seconds: number): number | null {
    if (this.townResearch.some((o) => o.techId === techId)) return null;
    const id = this.nextProductionOrderId++;
    this.townResearch.push({ id, kind: 'research', techId, remaining: seconds, total: seconds });
    return id;
  }

  /** Annule la recherche de la ville `orderId` ; la renvoie, ou null si elle n'y est plus (terminee, deja annulee). */
  cancelTownResearch(orderId: number): TownResearchOrder | null {
    const index = this.townResearch.findIndex((o) => o.id === orderId);
    return index < 0 ? null : this.townResearch.splice(index, 1)[0]!;
  }

  /** Annule la commande `orderId` de la file du batiment `entityId` (la
   *  suivante prend sa place) ; la renvoie, ou null si elle n'y est plus. */
  cancelProduction(entityId: number, orderId: number): ProductionOrder | null {
    const e = this.entityById.get(entityId);
    const index = e ? e.productionOrders.findIndex((o) => o.id === orderId) : -1;
    if (!e || index < 0) return null;
    return e.productionOrders.splice(index, 1)[0]!;
  }

  /** Source de nourriture du champ cultive d'une Maison (2026-11-30), ou undefined. */
  farmNodeOf(buildingId: number): ResourceNode | undefined {
    return this.resourceNodes.get(FARM_NODE_ID_BASE + buildingId);
  }

  /** Cultive la parcelle du batiment `entityId` (2026-11-30, champ de la Maison, BuildingDef.fieldPlot) : bati et
   *  vivant ; sa source de nourriture apparait au pas suivant (syncFarmNodes). Prix et rang : verifies par
   *  l'orchestration. false sans parcelle, chantier, batiment mort ou champ deja cultive. */
  cultivateField(entityId: number): boolean {
    const e = this.entityById.get(entityId);
    if (!e || !e.alive || !e.isBuilding || e.construction || !BUILDINGS[e.unitId]?.fieldPlot || this.cultivatedFields.has(entityId)) return false;
    this.cultivatedFields.add(entityId);
    return true;
  }

  /** Vrai si le champ du batiment `entityId` est cultive. */
  isFieldCultivated(entityId: number): boolean {
    return this.cultivatedFields.has(entityId);
  }

  /** Champs des Maisons (2026-11-30 ; essai Ferme avant) : une source de nourriture SANS LIMITE (aucune quantite
   *  enregistree : inepuisable, voir cargo.ts) par champ cultive d'un batiment bati et vivant, d'id FARM_NODE_ID_BASE +
   *  id du batiment, sur sa parcelle (derriere lui, praticable : les recolteurs se tiennent sur son pourtour) ;
   *  retiree quand le batiment disparait. */
  private syncFarmNodes(): void {
    const add: ResourceNode[] = [];
    const remove: number[] = [];
    for (const id of this.resourceNodes.keys()) {
      if (id < FARM_NODE_ID_BASE) continue;
      const b = this.entityById.get(id - FARM_NODE_ID_BASE);
      if (!b || !b.alive) remove.push(id);
    }
    for (const e of this.entities) {
      if (!e.alive || !e.isBuilding || e.construction || !this.cultivatedFields.has(e.id)) continue;
      const plot = BUILDINGS[e.unitId]?.fieldPlot;
      if (!plot || this.resourceNodes.has(FARM_NODE_ID_BASE + e.id)) continue;
      // Orientation du batiment : celle de son emprise (rectangle oriente).
      const fp = e.footprintObstacle?.footprint;
      const rotationY = fp && !Array.isArray(fp) && 'cos' in fp ? Math.atan2(fp.sin, fp.cos) : 0;
      const box = fieldPlotBox(e.unitId, e.x, e.z, rotationY);
      if (!box) continue;
      const b = orientedBoxBounds(box);
      add.push({ id: FARM_NODE_ID_BASE + e.id, x: box.x, z: box.z, resource: 'food', block: { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ }, maxWorkers: plot.maxWorkers, secondsPerUnit: plot.secondsPerUnit, name: 'Champ de la Maison' });
    }
    if (add.length === 0 && remove.length === 0) return;
    const next = new Map(this.resourceNodes);
    for (const id of remove) {
      next.delete(id);
      this.resourceNodeAmounts.delete(id);
    }
    for (const n of add) next.set(n.id, n);
    this.resourceNodes = next;
  }

  /** Contexte du travail du Heros (sources et tas). */
  private heroWork(): HeroWorkContext {
    return {
      nodes: this.resourceNodes,
      nodeAmounts: this.resourceNodeAmounts,
      depleted: this.depletedThisStep,
      canHarvest: (resource) => canHarvestResource(this.harvestPermissions, resource),
      isVisible: (x, z) => this.visibility === null || this.visibility(x, z),
      drops: this.itemDrops,
      chests: this.chests,
      chestLocked: (chest) => isChestLocked(chest, this.camps),
      openChest: (chest) => this.lootChest(chest),
      canReachSite: (e, site) => canReachSite(e, site, obstaclesForUnit(this.obstacles, e, e.stats.canTraverseWater === true), this.boardWidth, this.boardHeight),
      workerHarvestSpeed: (team) => this.workerHarvestSpeedFactors.get(team) ?? 1,
      harvestStandCapacity: (e, nodeId) => {
        const node = this.resourceNodes.get(nodeId);
        const box = node?.block;
        if (!box) return node?.maxWorkers ?? Infinity;
        const obstacles = obstaclesForUnit(this.obstacles, e, e.stats.canTraverseWater === true);
        const places = harvestStandCapacity(box, e.stats.radius, obstacles, cachedPathGrid(obstacles, this.boardWidth, this.boardHeight));
        // Champ d'une Ferme : plafond de recolteurs (ResourceNode.maxWorkers).
        return Math.min(places, node.maxWorkers ?? Infinity);
      },
    };
  }

  /** Point de resurrection d'un Heros : pres de la Baliste vivante de son
   *  camp (premier emplacement libre d'obstacle, d'eau et, depuis le 2026-11-21
   *  (plusieurs Heros), de tout autre Heros debout ; ordre fixe), ou null si
   *  elle est detruite. */
  private heroSpawnPoint(hero: Entity): { x: number; z: number } | null {
    // Point de retour (2026-12-01, decision d'Antoine : l'Hotel de ville est desormais le coeur du camp) : l'Hotel de
    // ville debout ; a defaut (camp sans Hotel de ville, « Tester le scénario »), la Baliste.
    const heart = this.entities.find((e) => e.alive && e.team === hero.team && e.unitId === 'townhall' && !e.construction)
      ?? this.entities.find((e) => e.alive && e.team === hero.team && e.unitId === 'ballista');
    if (!heart) return null;
    const d = heart.stats.radius + hero.stats.radius + 0.4;
    const halfW = (this.boardWidth * TILE) / 2 - hero.stats.radius;
    const halfH = (this.boardHeight * TILE) / 2 - hero.stats.radius;
    const free = (x: number, z: number): boolean =>
      Math.abs(x) <= halfW && Math.abs(z) <= halfH && !this.isWaterAt(x, z) && !this.obstacles.some((o) => {
        const b = obstacleBounds(o);
        return x > b.minX - hero.stats.radius && x < b.maxX + hero.stats.radius && z > b.minZ - hero.stats.radius && z < b.maxZ + hero.stats.radius;
      }) && !this.entities.some((o) => o !== hero && o.alive && o.hero !== null && Math.hypot(o.x - x, o.z - z) < o.stats.radius + hero.stats.radius);
    // Batiment a cour (Hotel de ville du camp, G85) : le Heros reparait au point d'apparition des recrues, dans la cour.
    const courtSpawn = heart.footprintObstacle?.court?.spawn;
    if (courtSpawn && free(courtSpawn.x, courtSpawn.z)) return { x: courtSpawn.x, z: courtSpawn.z };
    for (const ring of [1, 1.6, 2.4]) {
      for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
        const len = Math.hypot(dx, dz);
        const x = heart.x + (dx / len) * d * ring;
        const z = heart.z + (dz / len) * d * ring;
        if (free(x, z)) return { x, z };
      }
    }
    return { x: heart.x, z: heart.z + d };
  }

  /** Defaite (2026-11-02, decision d'Antoine) : la Baliste du camp, coeur de
   *  la base, est detruite — que le Heros soit vivant ou mort (il ne revient
   *  que tant qu'elle tient, heroSpawnPoint). Faux pour un camp sans Baliste. */
  isBaseLost(team: Team): boolean {
    // CONDITION DE DEFAITE (2026-12-01, decision d'Antoine) : l'Hotel de ville (la Baliste avant, qui devient un
    // batiment constructible) ; un camp sans Hotel de ville (« Tester le scénario ») garde l'ancienne regle.
    const heart = this.entities.some((e) => e.team === team && e.unitId === 'townhall') ? 'townhall' : 'ballista';
    let had = false;
    for (const e of this.entities) {
      if (e.team !== team || e.unitId !== heart) continue;
      if (e.alive) return false;
      had = true;
    }
    return had;
  }

  countCombatants(team: Team): number {
    let n = 0;
    for (const e of this.entities) if (e.alive && e.team === team && e.countsForDefeat) n++;
    return n;
  }

  /** Demarre les renforts ennemis de la vague : le premier groupe est du
   *  immediatement et ses apparitions sont renvoyees a l'appelant, qui doit
   *  les creer avant le premier step ; les suivants arrivent pendant les
   *  steps (enemyReinforcementSpawns). */
  startEnemyReinforcements(plan: EnemyReinforcementPlan): EnemyReinforcementSpawn[] {
    // Vague precedente pas encore entree en entier : ses groupes restants arrivent quand meme (file d'attente).
    if (this.enemyReinforcements && pendingEnemyGroupCount(this.enemyReinforcements) > 0) this.earlierReinforcements.push(this.enemyReinforcements);
    this.enemyReinforcements = createEnemyReinforcementState(plan, this.tick);
    return stepEnemyReinforcements(this.enemyReinforcements, this.tick, this.entities, this.obstacles, this.reachableFromGoal(), this.neverExplored);
  }

  /** Explore d'avance un disque pour le camp du joueur (abords du camp au lancement d'une run, meme
   *  disque que le brouillard du rendu) : memoire d'exploration de la simulation (sim/exploration.ts). */
  exploreDisc(x: number, z: number, radius: number): void {
    this.exploration.markDisc(x, z, radius);
  }

  /** Case jamais exploree par le joueur, marge comprise (apparition des vagues). */
  private readonly neverExplored = (x: number, z: number): boolean => this.exploration.isUnexploredAround(x, z, WAVE_SPAWN_UNEXPLORED_MARGIN);

  /** Un pas d'exploration : chaque entite vivante du joueur explore son disque de vision, seulement
   *  quand sa case ou son rayon a change depuis sa derniere marque. */
  private updateExploration(): void {
    for (const e of this.entities) {
      if (!e.alive || e.team !== 'player') continue;
      const radius = visionRadiusOf(e);
      const key = `${Math.floor(e.x)},${Math.floor(e.z)},${radius}`;
      if (this.exploredFrom.get(e.id) === key) continue;
      this.exploredFrom.set(e.id, key);
      this.exploration.markDisc(e.x, e.z, radius);
    }
  }

  /** Groupes ennemis pas encore apparus (0 sans renforts). */
  pendingEnemyGroups(): number {
    let pending = this.enemyReinforcements ? pendingEnemyGroupCount(this.enemyReinforcements) : 0;
    for (const s of this.earlierReinforcements) pending += pendingEnemyGroupCount(s);
    return pending;
  }

  /** Vrai quand tous les ennemis prevus ont ete crees : condition de la
   *  victoire, avec l'absence d'ennemi vivant. */
  allEnemyGroupsSpawned(): boolean {
    return this.pendingEnemyGroups() === 0;
  }

  clear(seed: number = randomSeed()): void {
    this.entities.length = 0;
    this.entityById.clear();
    this.tick = 0;
    this.time = 0;
    this.combatEvents = [];
    this.abilityEvents = [];
    this.damageEvents = [];
    this.blasts = [];
    this.playerArrow = createPlayerArrowState();
    this.playerArrowEvents = [];
    this.buildingProjectiles = [];
    this.buildingAttackEvents = [];
    this.nextBuildingProjectileId = 1;
    this.productionSpawnEvents = [];
    this.productionUpgradeEvents = [];
    this.townResearch = [];
    this.resourceDepletedEvents = [];
    this.enemyReinforcements = null;
    this.earlierReinforcements = [];
    this.enemyReinforcementSpawns = [];
    this.assaultGoal = null;
    this.pathFailures = [];
    this.blockedReinforcementGroup = null;
    this.equipmentQueue = [];
    this.inventoryQueue = [];
    this.rallyQueue = [];
    this.camps = [];
    this.chests = [];
    this.campEvents = [];
    this.lootEvents = [];
    this.reachCache = null;
    this.exploration = new ExplorationGrid(this.boardWidth, this.boardHeight);
    this.exploredFrom.clear();
    this.commandQueue = [];
    this.moveGroupSeq = 0;
    this.commandResults = [];
    this.orderEvents = [];
    this.defenseAlerts.clear();
    this.buildingFootprints.clear();
    // Nouvelle partie : la ville repart du niveau 1 (G63).
    this.town = createTownProgress();
    this.depositXpRemainder = 0;
    this.townEvents = [];
    this.seed = seed;
    this.rng = new Rng(seed);
  }

  /** Tente de tirer une VOLEE de 1 a N carreaux de la fleche du joueur (voir
   *  sim/playerArrow.ts, ArrowShotSpec) sous un seul cooldown partage ;
   *  renvoie false sans effet si le cooldown n'est pas ecoule ou si des
   *  carreaux d'une volee precedente sont encore en vol. Generalise depuis
   *  fireArrowAt (2026-08-14, talent "Mitraillette" — voir main.ts,
   *  buildBallistaVolleyShots) : le cas normal (pas de Mitraillette) reste
   *  un appel avec un tableau a 1 seul element, comportement identique a
   *  avant. `cooldown`/`speed` optionnels : valeurs EFFECTIVES (deja
   *  modifiees par d'eventuels talents, voir main.ts) — fireArrowVolley()
   *  retombe sur les constantes de base si omis. */
  fireArrowVolley(shots: ArrowShotSpec[], cooldown?: number, speed?: number, shooterId = 0): boolean {
    return fireArrowVolley(this.playerArrow, shots, cooldown, speed, shooterId);
  }

  /** Met une commande du joueur en file (voir sim/orders.ts). Elle n'est pas
   *  appliquee tout de suite mais au debut du prochain step, comme tout
   *  changement d'etat de la simulation. La liste d'ids est copiee :
   *  l'appelant peut modifier sa propre selection ensuite sans effet. */
  issueCommand(command: PlayerCommand): void {
    this.commandQueue.push({ ...command, entityIds: [...command.entityIds] });
  }

  step(dt: number): void {
    for (const e of this.entities) {
      e.prevX = e.x;
      e.prevZ = e.z;
    }
    // Champs des Fermes (2026-11-30, ESSAI) : source creee a la fin du chantier, retiree avec le batiment.
    this.syncFarmNodes();
    const hasHero = this.entities.some((e) => e.hero);
    // Vivants au debut du pas : morts du pas (experience de la ville, mort des Heros, cargo perdu).
    const aliveBefore = new Set(this.entities.filter((e) => e.alive).map((e) => e.id));
    this.heroEvents = [];
    this.townEvents = [];
    this.resourceDepletedEvents = [];
    this.cargoEvents = [];

    // Ordres manuels (sim/orders.ts) : appliques a une frontiere de pas fixe,
    // jamais au moment de l'evenement d'entree. Une unite sans ordre manuel
    // (`assault`) garde exactement son comportement d'avant.
    const lookup = (id: number): Entity | undefined => this.entityById.get(id);
    this.commandResults = applyCommands(
      this.commandQueue,
      lookup,
      {
        halfW: (this.boardWidth * TILE) / 2,
        halfH: (this.boardHeight * TILE) / 2,
      },
      (x, z) => this.isWaterAt(x, z),
      {
        node: (id) => {
          const node = this.resourceNodes.get(id);
          // Arbre epuise : plus rien a couper.
          if (!node || (this.resourceNodeAmounts.get(id) ?? 1) <= 0) return 'missing';
          return canHarvestResource(this.harvestPermissions, node.resource) ? 'ok' : 'locked';
        },
        hasDrop: (id) => this.itemDrops[id]?.taken === false,
        chest: (id) => {
          const chest = this.chests[id];
          if (!chest || chest.opened) return 'missing';
          return isChestLocked(chest, this.camps) ? 'locked' : 'ok';
        },
        // Point de collecte bati (BuildingDef.dropOff, 2026-11-03).
        isDepot: (entity) => entity.isBuilding && entity.construction === null && (getBuilding(entity.unitId).dropOff?.length ?? 0) > 0,
      },
      () => ++this.moveGroupSeq,
    );
    this.commandQueue = [];
    this.orderEvents = [];
    resolveOrders(this.entities, lookup, this.orderEvents);
    // Equipement des Heros (bonus resolus, file du pas) : stats finales
    // recalculees, jamais cumulees.
    for (const change of this.equipmentQueue) {
      const hero = this.entityById.get(change.entityId);
      if (!hero?.hero) continue;
      hero.hero.equipment = change.bonus;
      refreshHeroStats(hero, 'ratio');
    }
    this.equipmentQueue = [];
    // Inventaire (interface) : deplacer, equiper, retirer ; bonus d'equipement
    // recalcules d'un bloc si les items portes changent.
    for (const change of this.inventoryQueue) {
      const hero = this.entityById.get(change.entityId);
      if (!hero?.hero) continue;
      const next = applyInventoryAction(hero.hero.inventory, change.action, hero.hero.heroId);
      if (!next) continue;
      // Emplacements ET niveaux : le meme item a un autre niveau change les bonus.
      const worn = (inv: HeroInventory): string => JSON.stringify([inv.equipped, inv.equippedLevels ?? {}]);
      const equippedChanged = worn(next) !== worn(hero.hero.inventory);
      hero.hero.inventory = next;
      if (equippedChanged) {
        hero.hero.equipment = resolveEquipmentBonus(next);
        refreshHeroStats(hero, 'ratio');
      }
    }
    this.inventoryQueue = [];
    // Points de ralliement : batiment vivant du joueur qui produit des unites.
    for (const r of this.rallyQueue) {
      const b = this.entityById.get(r.entityId);
      // Tout batiment producteur (file temps reel : Caserne, Auberge,
      // Sanctuaire, Eglise, Ecurie...). 2026-11-04 : la regle lisait l'ancien
      // quota par manche (BuildingDef.production), que seuls la Caserne et le
      // Camp d'archerie avaient — le ralliement des autres producteurs etait
      // refuse en silence.
      if (!(b?.alive && b.isBuilding && b.team === 'player' && getBuilding(b.unitId).recruitmentUnlock)) continue;
      // Ralliement sur une source (2026-11-23) : encore exploitable -> le drapeau se pose sur elle (son centre)
      // et la memorise ; sinon (epuisee entre le clic et le pas) : simple point du terrain.
      const node = r.point?.nodeId !== undefined ? this.resourceNodes.get(r.point.nodeId) : undefined;
      if (r.point && node && (this.resourceNodeAmounts.get(node.id) ?? 1) > 0) b.rally = { x: node.x, z: node.z, node: { id: node.id, resource: node.resource } };
      else b.rally = r.point ? { x: r.point.x, z: r.point.z } : null;
    }
    this.rallyQueue = [];
    // Sorts des Heros : un nouvel ordre (ou la mort, une Provocation) annule
    // l'incantation AVANT qu'abilitySystem ne puisse donner son effet.
    if (hasHero) interruptHeroSpells(this.entities, this.heroEvents);

    // Camps neutres : alerte, zones de chasse, retours au poste (avant le ciblage).
    this.campEvents = [];
    this.lootEvents = [];
    campSystem(this.camps, this.entities, this.entityById, dt, this.campEvents);
    targetingSystem(this.entities, dt);
    // Portes des murs V2 : ouverture / fermeture demandee, avant tout deplacement.
    doorSystem(this.entities, (door) => getWallType(door.wall!.wallType).halfWidth, () => this.refreshDoorPassages());
    // Avant movementSystem : une charge qui vient de se declencher (ou qui se
    // poursuit) doit controler entierement x/z ce tick — movementSystem se
    // contente ensuite de l'ignorer (voir son garde-fou `if (e.dash) continue`).
    // this.time = temps ecoule AVANT ce tick (l'incrementation a lieu en fin
    // de step(), voir plus bas) — sert de "battleElapsedTime" au verrou
    // initial de Provocation (2026-08-14, voir sim/systems/abilities.ts).
    this.abilityEvents = abilitySystem(this.entities, dt, this.obstacles, this.boardWidth, this.boardHeight, this.blasts, this.time);
    if (hasHero) heroSpellSystem(this.entities, this.abilityEvents, dt, this.heroEvents);
    this.pathFailures = [];
    movementSystem(this.entities, dt, this.obstacles, this.boardWidth, this.boardHeight, this.orderEvents, this.heroWork(), this.assaultGoal ? { goal: this.assaultGoal, failures: this.pathFailures } : null);
    doorDemandSystem(this.entities);
    // Tourbillon (2026-11-03) : frappes a la position du pas, AVANT le travail
    // (un Tourbillon lance pendant ce pas ne compte pas ce pas).
    if (hasHero) heroWhirlwindSystem(this.entities, dt, this.heroEvents);
    if (hasHero) heroWorkSystem(this.entities, this.heroWork(), dt, this.heroEvents, this.cargoEvents);
    if (this.entities.some((e) => e.worker)) workerSystem(this.entities, this.heroWork(), dt, this.cargoEvents, this.heroEvents);
    // Sources epuisees pendant ce pas : retirees (arbre abattu : passage
    // ouvert des le pas suivant).
    if (this.depletedThisStep.length > 0) {
      for (const id of this.depletedThisStep) this.depleteResourceNode(id);
      this.depletedThisStep.length = 0;
    }
    this.combatEvents = combatSystem(this.entities, dt, this.rng, this.obstacles);
    this.buildingAttackEvents = buildingAttackSystem(this.entities, lookup, this.buildingProjectiles, dt, () => this.nextBuildingProjectileId++, () => this.rng.next());
    this.playerArrowEvents = stepPlayerArrow(this.playerArrow, dt, this.entities);
    // Pieux defensifs des murs : apres les deplacements du pas, avant le releve des degats et les morts.
    if (this.wallSpikes) wallSpikeSystem(this.entities, this.wallSpikes, dt);
    // Defense locale des batiments (2026-11-08) : apres toutes les sources de
    // degats du pas (capacites, combat, Tour, fleche), avant les morts ; les
    // ordres `defend` donnes ici agissent au pas suivant.
    this.damageEvents = [];
    for (const e of this.entities) if (e.damageTaken > 0) this.damageEvents.push({ entityId: e.id, amount: e.damageTaken });
    localDefenseSystem(this.entities, this.defenseAlerts, this.time, dt, this.orderEvents);
    this.productionUpgradeEvents = tickProductionOrders(this.entities, dt, this.populationBonuses);
    // Production passive (2026-12-05) : apres les recrutements commandes, avant les sorties du pas.
    tickPassiveProduction(this.entities, dt, this.passiveProductionSpecs ?? undefined, this.populationBonuses);
    for (const done of tickTownResearch(this.townResearch, dt)) this.productionUpgradeEvents.push(done);
    this.productionSpawnEvents = buildingProductionSystem(this.entities, this.obstacles, this.populationBonuses);
    deathSystem(this.entities);
    // Cargo perdu a la mort (2026-11-03, PROVISOIRE : pas de sac au sol).
    for (const e of this.entities) if (e.cargo && !e.alive && aliveBefore.has(e.id)) loseCargoOnDeath(e, this.cargoEvents);
    campClearSystem(this.camps, this.entityById, this.campEvents);
    this.rollDeathLoot();
    // Experience de la ville (2026-11-21, G63) : chaque unite ennemie tombee ce pas, une fois, avec ou sans Heros.
    townXpSystem(this.entities, aliveBefore, this.town, this.heroEvents, this.townEvents);
    // Et chaque tranche de 10 ressources deposees par un Villageois (2026-11-30).
    this.depositXpRemainder = depositTownXpSystem(this.cargoEvents, (id) => this.entityById.get(id), this.depositXpRemainder, this.town, this.entities, this.heroEvents, this.townEvents);
    if (hasHero) {
      heroDeathSystem(this.entities, aliveBefore, this.heroEvents);
      heroRespawnSystem(this.entities, dt, (hero) => this.heroSpawnPoint(hero), this.heroEvents);
    }
    this.releaseDeadBuildingFootprints();
    // Exploration du pas (positions finales), avant les apparitions : une case vue a ce pas n'est plus
    // admissible pour un renfort.
    this.updateExploration();
    // Apres les morts du tick : un terrain vide se constate ici.
    // Vagues precedentes d'abord (leurs groupes etaient dus avant), puis la vague en cours.
    const spawns: EnemyReinforcementSpawn[] = [];
    let blocked: number | null = null;
    for (const s of this.earlierReinforcements) {
      spawns.push(...stepEnemyReinforcements(s, this.tick, this.entities, this.obstacles, this.reachableFromGoal(), this.neverExplored));
      blocked ??= s.blockedGroupIndex;
    }
    this.earlierReinforcements = this.earlierReinforcements.filter((s) => pendingEnemyGroupCount(s) > 0);
    if (this.enemyReinforcements) {
      spawns.push(...stepEnemyReinforcements(this.enemyReinforcements, this.tick, this.entities, this.obstacles, this.reachableFromGoal(), this.neverExplored));
      blocked ??= this.enemyReinforcements.blockedGroupIndex;
    }
    this.enemyReinforcementSpawns = spawns;
    this.blockedReinforcementGroup = blocked;

    this.tick++;
    this.time += dt;
  }

  /** Test « case reliee a pied au but de marche » sur le TERRAIN (sans
   *  emprises de batiments), toujours vrai sans but. */
  private reachableFromGoal(): (x: number, z: number) => boolean {
    const goal = this.assaultGoal;
    if (!goal) return () => true;
    const key = `${goal.x},${goal.z}`;
    if (this.reachCache?.obstacles !== this.obstacles || this.reachCache.goal !== key) {
      const grid = cachedPathGrid(terrainObstacles(this.obstacles, this.entities), this.boardWidth, this.boardHeight);
      const reach = reachableTiles(grid, goal.x, goal.z);
      this.reachCache = { obstacles: this.obstacles, goal: key, test: reach ? (x, z) => isReachable(grid, reach, x, z) : () => false };
    }
    return this.reachCache.test;
  }

  countAlive(team: Team): number {
    let n = 0;
    for (const e of this.entities) if (e.alive && e.team === team) n++;
    return n;
  }
}
