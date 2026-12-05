import {
  COLLISION_ITERATIONS,
  FIRING_STAND_RANGE_MARGIN,
  GROUP_COHESION_ACCEL,
  GROUP_COHESION_GAP_MAX,
  GROUP_COHESION_GAP_MIN,
  GROUP_COHESION_LEASH,
  GROUP_COHESION_MIN_FACTOR,
  GROUP_COHESION_STALL_SECONDS,
  MAX_PATH_SEARCHES_PER_STEP,
  NEUTRAL_STUCK_CHECK_DURATION,
  PATH_SEARCH_COOLDOWN,
  RANGED_TARGET_RETRY_SECONDS,
  FIRING_STAND_FAIL_WAIT,
  UNREACHABLE_TARGETS_MAX,
  STUCK_CHECK_SECONDS,
  STUCK_CROWD_FACTOR,
  STUCK_GOAL_MARGIN,
  STUCK_MIN_PROGRESS,
  STUCK_NO_GAIN_SECONDS,
  WORK_STAND_MAX_CHOICES,
  WORK_STAND_RETRY_SECONDS,
  NEUTRAL_STUCK_PROGRESS_THRESHOLD,
  OBSTACLE_AVOIDANCE_MARGIN,
  obstacleBounds,
  OBSTACLE_LOOKAHEAD,
  ORBIT_CHECK_DURATION,
  ORBIT_PROGRESS_THRESHOLD,
  SEPARATION_STRENGTH,
  STUCK_DISTANCE_THRESHOLD,
  STUCK_DURATION,
  TILE,
  UNSTICK_DURATION,
  type ObstacleBounds,
  type ObstacleDef,
} from '../../config/constants';
import { BUILD_REACH, HARVEST_RESERVE_RANGE, WORK_APPROACH_DONE, WORK_APPROACH_PROGRESS, WORK_APPROACH_STALL, WORK_STAND_FAIL, WORK_STAND_NEAR } from '../../data/hero';
import { clamp } from '../../core/math';
import { closestOnSegment } from '../../core/wallLine';
import { bodyPathNearStructure, bodyPathNearTerrainCliff, boundsInBox, boundsNearSegment, crossesTerrainCliff, findBlockingObstacle, getObstacleBoundsList, getShrunkObstacleBoundsList, isMeleeAttack, obstaclesForUnit, segmentIntersectsBox, targetDistance, terrainObstacles } from '../geometry';
import { forwardDir, type Entity } from '../entity';
import { inBasicAttackRange, meleeCliffBetween, shotBlocker } from '../attackRules';
import type { AreaBlastAbility } from '../../data/abilities';
import { areaBlastHasTarget, areaBlastOf, inAreaBlastRange } from './abilities';
import { finishOrder, isWorkOrder, orderMadeNoProgress, type OrderEndEvent, type UnitOrder } from '../orders';
import { distanceToBox, workGoal, type HeroWorkContext } from './hero';
import { pushCircleOutOfOrientedBox } from '../../core/orientedBox';
import { cachedPathGrid, findPath, isTileBlockedAt, nearestFreeTileAt, nearestReachableTile, pathSearchStats, sameWalkRegion, tileAt, tileToWorldX, tileToWorldZ, type PathGrid } from '../pathfinding';
import { findRedirectHarvestSource, harvestReservationOf, harvestStandSlots, isHarvestAnchored, releaseHarvestStand, reserveHarvestStand, syncHarvestReservations } from '../harvestStands';
import { bodyFitsAt, chooseWorkStand, distanceToSite, freeTileNear, type WorkStand } from '../workStand';
import { SpatialGrid } from '../spatialGrid';

/** Distance (cases) sous laquelle un point de cheminement est considere
 *  "atteint" — passe au suivant. Assez petit pour ne jamais laisser l'unite
 *  tourner autour du centre de case, assez grand pour ne pas exiger une
 *  precision irrealiste (separation/collision bougent l'unite un peu a
 *  chaque sous-passe). */
const PATH_WAYPOINT_REACHED_DIST = 0.2;

/** Tolerance d'un point de cheminement pour l'unite `e` (2026-11-02) : un
 *  corps de rayon r > 0,5 ne peut pas approcher a moins de r - 0,5 du centre
 *  d'une case collee a un mur (arbre, falaise) ; sans cette marge, un
 *  Cavalier (0,7) restait bloque devant un point inatteignable. Inchangee
 *  (PATH_WAYPOINT_REACHED_DIST) pour un rayon <= 0,5. */
function waypointReachDist(e: Entity): number {
  return PATH_WAYPOINT_REACHED_DIST + Math.max(0, e.stats.radius - 0.5);
}

/** Part du troncon vers le point suivant a parcourir, au-dela du centre de la case, pour qu'un point de
 *  cheminement soit tenu pour depasse (voir waypointReached). */
const PATH_WAYPOINT_PASSED_SHARE = 0.05;

/**
 * Vrai si l'unite a FRANCHI le point de cheminement `next` (centre d'une case de son chemin) :
 *  - elle est a moins de waypointReachDist de ce centre (regle d'origine) ; ou
 *  - elle se trouve dans la case de ce point et l'a deja depasse en direction du point suivant `after`
 *    (2026-11-25, KI-98).
 * Le second cas evite un blocage mutuel : dans un passage d'une seule case (porte de palissade, couloir), plusieurs
 * corps visent le MEME centre ; des corps de rayon 0,6 ne peuvent pas s'en approcher a 0,3 case en meme temps. Une
 * unite poussee au-dela du centre par la file y revenait, face a celles qui arrivaient : trois Sentinelles sont
 * restees immobiles 5 s dans une porte ouverte (mesure, tests/sim/deplacement-groupe.mts). Depasse dans sa propre
 * case, le point n'a plus a etre rejoint : de la, la ligne vers le point suivant ne traverse que ces deux cases
 * (un pas en diagonale n'existe dans un chemin que si ses deux cases d'angle sont libres), donc aucun obstacle.
 * Sans point suivant (dernier point du chemin) : regle d'origine seulement.
 */
function waypointReached(e: Entity, next: { x: number; z: number }, after: { x: number; z: number } | undefined): boolean {
  const dx = e.x - next.x;
  const dz = e.z - next.z;
  if (Math.hypot(dx, dz) < waypointReachDist(e)) return true;
  if (!after || Math.floor(e.x) !== Math.floor(next.x) || Math.floor(e.z) !== Math.floor(next.z)) return false;
  const sx = after.x - next.x;
  const sz = after.z - next.z;
  return dx * sx + dz * sz > PATH_WAYPOINT_PASSED_SHARE * (sx * sx + sz * sz);
}

/** En dessous de ce nombre d'unites vivantes, la boucle O(n^2) directe reste
 *  plus rapide en pratique que la grille (cout d'allocation de la Map/des
 *  buckets par sous-passe superieur au gain) — mesure en headless (script
 *  temporaire, supprime apres usage) : le point de croisement reel se situe
 *  entre 120 et 150 entites, la grille perd nettement en dessous (ex. n=50,
 *  ~3.5x plus lente que la boucle directe). Cette valeur reste
 *  DELIBEREMENT superieure a la plupart des vagues actuelles (1-6) — elles
 *  continuent d'utiliser la boucle directe, inchangee. Au-dela, la grille
 *  elimine les paires trop eloignees pour interagir sans les tester une a
 *  une (voir CLAUDE.md, "Problemes connus" — vague 7 = 112 ennemis a elle
 *  seule avec la courbe de difficulte actuelle). */
const SEPARATION_GRID_THRESHOLD = 120;

/** Marche vers le camp (2026-11-02, Survie sur carte generee) : but des
 *  unites ennemies en assaut sans cible (la Baliste), au lieu de l'ancienne
 *  marche neutre vers +z, heritee du jeu en couloirs, qui envoyait une vague
 *  apparue au nord vers le bord de la carte. `failures` recoit les unites
 *  sans aucun chemin vers le but (diagnostic, une fois par unite). */
export interface MarchContext {
  goal: { x: number; z: number };
  failures: PathFailure[];
}

export interface PathFailure {
  entityId: number;
  unitId: string;
  x: number;
  z: number;
}

/** Secondes avant de retenter A* apres un echec de la marche (evite un
 *  calcul complet par sous-passe pour une unite reellement enfermee). */
const MARCH_RETRY_SECONDS = 1;
const marchRetry = new WeakMap<Entity, number>();
/** Point de travail retenu pour l'ordre `harvest` en cours (2026-11-05) :
 *  choisi UNE fois par ordre parmi les cotes libres de la source, le premier
 *  (le plus proche) que la navigation courante peut atteindre ; jamais
 *  recalcule a chaque pas. Meme principe pour un chantier ou une reparation
 *  (2026-11-06, G49, sim/workStand.ts). */
const marchFailureReported = new WeakSet<Entity>();

/** Etat de navigation d'une unite (2026-11-06, G49), hors simulation sauvegardee :
 *  point de travail verrouille, limite de ses recherches A* et watchdog. */
interface NavState {
  /** Point de travail garde pour `standKey` (ordre et cible). */
  stand: WorkStand | null;
  standKey: string | null;
  /** Choix deja faits pour cet ordre, delai avant d'en refaire un, points qui ont
   *  echoue (ecartes au choix suivant). */
  standChoices: number;
  standRetry: number;
  failedStands: { x: number; z: number }[];
  /** Obstacles contre lesquels le point a ete valide pour la derniere fois : la
   *  liste est remplacee quand ils changent (batiment pose, porte fermee). */
  standObstacles: ObstacleDef[] | null;
  /** Delai avant la prochaine recherche A* de cette unite. */
  searchCooldown: number;
  /** Ordre surveille : un autre objet = un nouvel ordre, tout repart de zero. */
  order: UnitOrder | null;
  watchTimer: number;
  watchX: number;
  watchZ: number;
  /** Meilleure route restante depuis la derniere recuperation, temps sans gain. */
  bestRemaining: number;
  noGainSeconds: number;
  /** Meilleure route restante de tout l'ordre : seul un vrai progres annule un
   *  blocage, donc une hesitation entre deux routes finit toujours. */
  orderBest: number;
  stuckCount: number;
  /** Derniere destination vers laquelle l'unite a marche en ligne droite (followMoveOrder), null des qu'un
   *  chemin est calcule : marche provisoire quand cette ligne se referme (KI-82). */
  straight: { x: number; z: number } | null;
  /** Chemin abandonne parce que la ligne droite venait de se degager (followMoveOrder), repris si elle se
   *  referme avant qu'une nouvelle recherche soit permise ; null des qu'une recherche a lieu. */
  dropped: { x: number; z: number }[] | null;
  /** Allure du deplacement commun en cours (updateGroupCohesion), null hors groupe. */
  pace: GroupPace | null;
  /** Longueur du chemin en cache (groupRemaining) : recalculee quand il change. */
  routeRef: { x: number; z: number }[] | null;
  routeLen: number;
  routeSum: number;
  /** Repositionnement d'une unite a distance vers un point de tir (pursueRanged, KI-87), null hors de ce cas. */
  fire: FireState | null;
  /** Delai avant la prochaine recherche de point de tir de cette unite (s). */
  fireWait: number;
  /** L'unite a distance attend sur place par choix (recherche differee, echec recent) : pas un blocage. */
  fireHold: boolean;
  /** Approche du point de contact d'un chantier ou d'une reparation (Entity.workApproach, 2026-11-21) :
   *  meilleure distance au point depuis l'entree a portee, et temps sans progres. */
  approachBest: number;
  approachStall: number;
  /** Point de travail dont l'approche est terminee (atteint, ou abandonnee faute de progres) : jamais repris. */
  approachDone: WorkStand | null;
  /** Ordre pour lequel le point de contact a ete choisi : un nouvel ordre (meme cible, autre cote) en
   *  choisit un autre depuis la position de l'unite. */
  approachOrder: UnitOrder | null;
}

/** Examen en cours pour UNE cible, UNE case de cette cible et UNE liste d'obstacles : tout changement le
 *  remet a zero (cible deplacee, porte verrouillee ou rouverte, obstacle pose ou detruit). */
interface FireState {
  targetId: number;
  obstacles: ObstacleDef[];
  tileX: number;
  tileZ: number;
  /** Aucune route vers la cible elle-meme (A*). */
  noRoute: boolean;
  /** Point de tir retenu ; null : aucun ; undefined : pas encore cherche. */
  stand: { x: number; z: number } | null | undefined;
  /** Echec constate : secondes restantes pendant lesquelles l'unite tient sa position sans chercher. */
  failed: number;
  /** Position au debut de la fenetre de progression vers le point de tir, et duree de cette fenetre : une
   *  unite qui n'a presque pas bouge sur une fenetre entiere n'y arrivera pas (corps d'une autre unite,
   *  bord d'obstacle). Le trajet reel compte, pas la distance au point : un detour peut l'en eloigner. */
  refX: number;
  refZ: number;
  stall: number;
}

/** Allure d'une unite dans un deplacement commun (2026-11-19, KI-82). */
interface GroupPace {
  /** Ordre auquel cette allure s'applique : un autre ordre l'ignore. */
  order: UnitOrder;
  /** Allure actuelle (cases/s), jamais au-dessus de la vitesse de l'unite. */
  speed: number;
  /** Meilleure route restante de l'ordre et temps sans progres (unite immobilisee). */
  best: number;
  stall: number;
}

const navStates = new WeakMap<Entity, NavState>();

function navOf(e: Entity): NavState {
  let st = navStates.get(e);
  if (!st) {
    st = { stand: null, standKey: null, standChoices: 0, standRetry: 0, failedStands: [], standObstacles: null, searchCooldown: 0, order: null, watchTimer: 0, watchX: e.x, watchZ: e.z, bestRemaining: Infinity, noGainSeconds: 0, orderBest: Infinity, stuckCount: 0, straight: null, dropped: null, pace: null, routeRef: null, routeLen: 0, routeSum: 0, fire: null, fireWait: 0, fireHold: false, approachBest: Infinity, approachStall: 0, approachDone: null, approachOrder: null };
    navStates.set(e, st);
  }
  return st;
}

/** Lecture pour les tests et le debug : blocages de l'ordre courant, point garde, allure du deplacement
 *  commun en cours (cases/s, null hors groupe). */
export function navigationState(e: Entity): { stuckCount: number; stand: WorkStand | null; pace: number | null } {
  const st = navOf(e);
  return { stuckCount: st.stuckCount, stand: st.stand, pace: st.pace !== null && st.pace.order === e.order ? st.pace.speed : null };
}

/** Recherches A* encore permises pendant ce pas, toutes unites confondues. */
let pathSearchBudget = 0;

/** Vrai si cette unite peut lancer une recherche maintenant : au plus une toutes
 *  les PATH_SEARCH_COOLDOWN secondes, dans la limite du pas. Elle garde sinon son
 *  chemin actuel, ou attend quelques pas. */
function mayRepath(e: Entity): boolean {
  const st = navOf(e);
  if (st.searchCooldown > 0 || pathSearchBudget <= 0) return false;
  st.searchCooldown = PATH_SEARCH_COOLDOWN;
  return true;
}

/** findPathFrom compte sur le budget du pas (une reponse immediate ne coute rien). */
function routedPath(e: Entity, grid: PathGrid, obstacles: ObstacleDef[], x: number, z: number): { x: number; z: number }[] | null {
  const before = pathSearchStats.searches;
  const path = findPathFrom(e, grid, obstacles, x, z);
  pathSearchBudget -= pathSearchStats.searches - before;
  return path;
}

/** Ordre que l'unite s'est donne seule : source choisie par un Villageois,
 *  enchainement de chantiers. */
function isAutomaticOrder(e: Entity): boolean {
  const order = e.order;
  return (e.worker !== null && order.type === 'harvest' && e.worker.autoNodeId === order.nodeId) || (order.type === 'build' && order.auto === true);
}

/** Abandon d'un ordre qui ne peut plus aboutir : Garde. Un ordre automatique
 *  s'arrete en silence, un ordre manuel le signale (`reason`). */
function abandonOrder(e: Entity, orderEvents: OrderEndEvent[], reason: 'unreachable' | 'no-work-stand' = 'unreachable'): void {
  const st = navOf(e);
  st.stand = null;
  st.standKey = null;
  releaseHarvestStand(e);
  if (isAutomaticOrder(e)) {
    e.order = { type: 'guard' };
    e.path = null;
    e.steerX = null;
    e.steerZ = null;
  } else finishOrder(e, orderEvents, 'failed', reason);
}

/** Route restante vers (x, z) : le long du chemin s'il y en a un, a vol d'oiseau
 *  sinon. */
function routeRemaining(e: Entity, x: number, z: number): number {
  const path = e.path;
  if (!path || path.length === 0) return Math.hypot(x - e.x, z - e.z);
  let total = Math.hypot(path[0]!.x - e.x, path[0]!.z - e.z);
  for (let i = 1; i < path.length; i++) total += Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.z - path[i - 1]!.z);
  return total + Math.hypot(x - path[path.length - 1]!.x, z - path[path.length - 1]!.z);
}

/** Cle du point de travail d'un ordre (ordre et cible), null s'il n'en a pas :
 *  source bloquante, chantier, reparation. */
function workStandKey(order: UnitOrder, goal: { box?: ObstacleBounds; target?: Entity | null }): string | null {
  if (order.type === 'harvest' && goal.box !== undefined) return `harvest:${order.nodeId}`;
  if ((order.type === 'build' || order.type === 'repair') && goal.target) return `${order.type}:${goal.target.id}`;
  return null;
}

/** But vers lequel l'unite est REELLEMENT censee avancer, ou null : Garde, assaut,
 *  action au contact (construction, recolte, incantation, attaque a portee),
 *  Provocation, Root, ruee, Tourbillon. */
function movementGoal(e: Entity, st: NavState, byId: Map<number, Entity>, heroWork: HeroWorkContext, engage: EngageContext): { x: number; z: number } | null {
  if (e.tauntSourceId !== null || e.rootTimer > 0 || e.stunTimer > 0 || e.dash || e.hero?.whirlwind) return null;
  const order = e.order;
  if (order.type === 'move') return { x: order.x, z: order.z };
  // Defense locale (2026-11-08) : point d'alerte tant qu'aucune cible n'est
  // verrouillee ; en poursuite, meme regle que la Garde (pas de but fixe).
  if (order.type === 'defend') return e.targetId === null ? { x: order.x, z: order.z } : null;
  if (order.type === 'attack') {
    const target = byId.get(order.targetEntityId);
    return !target || isEngaged(e, target, engage) ? null : target;
  }
  if (!isWorkOrder(order)) return null;
  const goal = workGoal(e, heroWork, byId);
  if (!goal || goal.reached) return null;
  return st.stand && st.standKey === workStandKey(order, goal) ? st.stand : goal;
}

/**
 * Watchdog de navigation (2026-11-06, G49), une fois par pas : ceinture de
 * securite generique, pour tout ordre qui demande de se deplacer. Sur chaque
 * fenetre de STUCK_CHECK_SECONDS (plus longue au contact d'une autre unite),
 * bloquee si elle a bouge de moins de STUCK_MIN_PROGRESS, ou, but fixe, si sa
 * route ne raccourcit plus depuis STUCK_NO_GAIN_SECONDS (hesitation de grande
 * amplitude). Premier blocage : UNE recuperation (chemin oublie, nouveau point de
 * travail, recherche permise) ; second : ordre abandonne. Le watchdog ne lance
 * lui-meme aucune recherche. Se termine toujours : seule une route plus courte
 * que la meilleure de l'ordre annule un blocage.
 */
function navigationWatchdog(e: Entity, byId: Map<number, Entity>, dt: number, inCrowd: boolean, heroWork: HeroWorkContext, engage: EngageContext, orderEvents: OrderEndEvent[]): void {
  const st = navOf(e);
  st.searchCooldown = Math.max(0, st.searchCooldown - dt);
  st.standRetry = Math.max(0, st.standRetry - dt);
  st.fireWait = Math.max(0, st.fireWait - dt);
  if (st.fire && st.fire.failed > 0) st.fire.failed -= dt;
  const resetWindow = (): void => {
    st.watchTimer = 0;
    st.watchX = e.x;
    st.watchZ = e.z;
  };
  if (st.order !== e.order) {
    st.order = e.order;
    st.bestRemaining = Infinity;
    st.orderBest = Infinity;
    st.noGainSeconds = 0;
    st.stuckCount = 0;
    st.standChoices = 0;
    st.failedStands = [];
    resetWindow();
    // Nouvel ordre de deplacement dans une autre direction (KI-82) : sa recherche n'attend pas le delai
    // de l'unite (la limite par pas reste). Meme direction : route provisoire en attendant (routeCarry).
    if (e.order.type === 'move' && e.routeCarry?.order !== e.order) st.searchCooldown = 0;
  }
  const goal = movementGoal(e, st, byId, heroWork, engage);
  if (!goal) {
    st.noGainSeconds = 0;
    resetWindow();
    return;
  }
  st.watchTimer += dt;
  if (st.watchTimer < STUCK_CHECK_SECONDS * (inCrowd ? STUCK_CROWD_FACTOR : 1)) return;

  const moved = Math.hypot(e.x - st.watchX, e.z - st.watchZ);
  const remaining = routeRemaining(e, goal.x, goal.z);
  if (remaining < st.bestRemaining - STUCK_MIN_PROGRESS) {
    st.bestRemaining = remaining;
    st.noGainSeconds = 0;
  } else st.noGainSeconds += st.watchTimer;
  if (remaining < st.orderBest - STUCK_MIN_PROGRESS) {
    st.orderBest = remaining;
    st.stuckCount = 0;
  }
  resetWindow();
  // But mobile (attaque, sort sur un allie) : la route peut s'allonger sans blocage.
  const fixedGoal = e.order.type !== 'attack' && e.order.type !== 'cast';
  if (moved >= STUCK_MIN_PROGRESS && !(fixedGoal && st.noGainSeconds >= STUCK_NO_GAIN_SECONDS)) return;

  if ((e.order.type === 'move' || e.order.type === 'defend') && Math.hypot(goal.x - e.x, goal.z - e.z) <= STUCK_GOAL_MARGIN) {
    finishOrder(e, orderEvents, 'completed', 'arrived');
    return;
  }
  st.stuckCount++;
  if (st.stuckCount >= 2) {
    abandonOrder(e, orderEvents);
    return;
  }
  e.path = null;
  e.steerX = null;
  e.steerZ = null;
  st.searchCooldown = 0;
  if (st.stand) st.failedStands.push({ x: st.stand.x, z: st.stand.z });
  st.stand = null;
  st.standKey = null;
  releaseHarvestStand(e);
  st.bestRemaining = Infinity;
  st.noGainSeconds = 0;
}

/** Unite qui marche vers le camp quand elle n'a pas de cible. */
function marchesToGoal(e: Entity, march: MarchContext | null): march is MarchContext {
  return march !== null && e.team === 'enemy' && e.order.type === 'assault' && e.tauntSourceId === null;
}

/** Vrai si un point restant du chemin en cache est devenu une case bloquee
 *  (batiment pose, porte fermee...) : la route n'est plus valide, elle est
 *  recalculee aussitot (quelques dizaines de cases au plus a tester). */
function cachedPathBlocked(e: Entity, grid: PathGrid): boolean {
  if (e.path === null) return false;
  for (const p of e.path) if (isTileBlockedAt(grid, p.x, p.z)) return true;
  return false;
}

/**
 * Comportement valide en pre-production :
 *   les deux camps avancent vers le centre jusqu'a ce qu'un ennemi entre dans
 *   l'aggro. Une fois une cible verrouillee (targetingSystem), l'unite devient
 *   prioritairement agressive envers elle : elle s'oriente et marche droit
 *   dessus (x et z), pas seulement vers l'avant, et s'immobilise a portee
 *   d'attaque sans jamais frapper en marchant.
 *
 * La marche neutre vers l'avant n'est que le comportement par defaut, avant
 * tout contact : c'est ce qui fait qu'une ligne de front se forme toute seule
 * a l'endroit ou les deux armees se rencontrent, sans avoir a coder de
 * formation. Des qu'une cible existe, elle prend le pas sur cette marche
 * neutre — sinon une unite qui vient d'abattre son adversaire continuerait
 * tout droit au lieu de poursuivre la suivante.
 *
 * Le CHOIX de la cible appartient a targetingSystem ; ce systeme se contente
 * de lire `targetId` pour decider ou aller et quand s'arreter.
 *
 * Si la ligne droite vers la cible traverse un obstacle, l'unite vise plutot
 * le coin de l'obstacle qui minimise le detour (elle -> coin -> cible) au
 * lieu de foncer tout droit et de rester plantee contre le mur : c'est ce qui
 * la fait vraiment contourner un rocher plutot que de s'arreter dessus.
 *
 * Poursuite, separation et collision sont resolues ensemble, en plusieurs
 * petits pas (voir COLLISION_ITERATIONS), plutot que poursuite d'abord puis
 * separation apres coup. Sans ca, une foule compacte tremble sur place : la
 * poursuite avance a pleine vitesse sans se soucier de la place disponible,
 * la separation la repousse tout aussi fort au tick suivant, et les deux
 * s'annulent en oscillant au lieu de se stabiliser. Avec des petits pas
 * entrelaces, une unite qui n'a physiquement pas la place d'avancer se fait
 * rattraper par la separation avant d'avoir pu accumuler un grand elan, et la
 * foule converge vers une position stable au lieu de vibrer indefiniment.
 *
 * Filet de secours : si malgre tout ca une unite ne progresse pas depuis
 * STUCK_DURATION (plusieurs allies qui se genent en visant des cibles
 * differentes, typiquement), elle declenche une manoeuvre de degagement en
 * deux temps — grand pas en arriere, puis pas de cote vers la zone la moins
 * encombree — plutot que de rester plantee indefiniment.
 *
 * Exception : une unite dont le dernier tir a ete bloque par un obstacle
 * (sidestepTimer > 0, pose par combatSystem) ignore la poursuite pendant
 * quelques instants pour se decaler lateralement, meme si sa cible est a
 * portee — sinon elle resterait plantee a tirer indefiniment dans le rocher.
 */
export function movementSystem(
  entities: Entity[],
  dt: number,
  obstacles: ObstacleDef[],
  boardWidth: number,
  boardHeight: number,
  /** Recoit les fins d'ordres manuels du pas (voir sim/orders.ts). */
  orderEvents: OrderEndEvent[] = [],
  /** Sources de ressources (ordres de recolte du Heros). */
  heroWork: HeroWorkContext = { canReachSite: () => false, workerHarvestSpeed: () => 1, harvestStandCapacity: () => 0, nodes: new Map(), nodeAmounts: new Map(), depleted: [], canHarvest: () => false, isVisible: () => true, drops: [], chests: [], chestLocked: () => true, openChest: () => ({ itemId: null, dropId: null }) },
  /** Marche des vagues vers le camp (null : marche neutre historique). */
  march: MarchContext | null = null,
): void {
  const alive = entities.filter((e) => e.alive);
  const byId = new Map(alive.map((e) => [e.id, e]));
  // Batiments gameplay (Mine, Baliste — 2026-08-16, voir Entity.isBuilding) :
  // IMMOBILES par construction, exclus de TOUTES les etapes ci-dessous
  // (marche neutre, poursuite, separation, collision avec les obstacles,
  // confinement au plateau) — un seul filtre ici plutot que des
  // verifications "if isBuilding" eparpillees dans chaque etape. Restent en
  // revanche dans `alive`/`byId` : une unite doit toujours pouvoir VISER/
  // POURSUIVRE un batiment (target.x/target.z lus normalement via byId),
  // seul le mouvement du batiment LUI-MEME est court-circuite.
  const movable = alive.filter((e) => !e.isBuilding);
  const subDt = dt / COLLISION_ITERATIONS;

  // Root/movement lock (Nova de glace, 2026-08-14 — voir Entity.rootTimer) :
  // decompte UNE FOIS par tick (pas par sous-passe, comme les autres
  // minuteurs de ce module qui pilotent directement un deplacement). Expire
  // proprement via Math.max(0, ...) — jamais de blocage definitif possible.
  for (const e of movable) {
    if (e.rootTimer > 0) e.rootTimer = Math.max(0, e.rootTimer - dt);
    // Etourdissement (2026-12-01, tir brutal de la Baliste) : meme decompte.
    if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
  }

  // Grille de pathfinding (voir sim/pathfinding.ts) : reconstruite une fois
  // par appel, jamais par sous-passe/par unite — O(obstacles), negligeable a
  // cote de la frequence d'appel (30 Hz). Sert a la poursuite d'une cible
  // verrouillee (voir pursueTargetWithPathfinding) ET, depuis 2026-08-16, au
  // repli de la marche neutre quand l'evitement reactif local ne suffit plus
  // (voir pursueNeutralWithPathfinding, updateStuckState) — construite avant
  // updateStuckState, qui peut avoir besoin d'un premier calcul de chemin
  // des ce tick si un blocage prolonge vient d'etre detecte.
  // Obstacles et grille par camp : une porte de palissade ouverte n'est un
  // passage que pour son proprietaire et ses allies (sim/relations.ts).
  // Eau : retiree des trajets et de la collision des seules unites qui la
  // franchissent (UnitStats.canTraverseWater, aucune unite actuelle).
  // Grilles en cache par reference de liste (cachedPathGrid) : reconstruites
  // seulement quand World.obstacles change (2026-11-02).
  const teamObstacles = (e: Entity): ObstacleDef[] => obstaclesForUnit(obstacles, e, e.stats.canTraverseWater === true);
  const teamGrid = (e: Entity): PathGrid => cachedPathGrid(teamObstacles(e), boardWidth, boardHeight);
  // Marche vers le camp : terrain seul (sans emprises de batiments).
  const terrain = march ? terrainObstacles(obstacles, entities) : obstacles;
  const terrainGrid = (): PathGrid => cachedPathGrid(terrain, boardWidth, boardHeight);

  pathSearchBudget = MAX_PATH_SEARCHES_PER_STEP;
  syncHarvestReservations(entities, heroWork);
  // Regles d'attaque du pas (sim/attackRules.ts) : obstacles du MONDE, comme combatSystem, et unites vivantes.
  const engage: EngageContext = { obstacles, alive };
  updateStuckState(movable, byId, dt, teamObstacles, teamGrid, orderEvents, march, engage);

  // Rayon max une seule fois (les rayons ne changent pas pendant la
  // resolution) : taille de cellule de la grille de separation — voir
  // applySeparationGrid, doit couvrir la plus grande distance d'interaction
  // possible (minDist = a.radius + b.radius <= 2 * maxRadius). Un batiment
  // ne participe jamais a la separation (voir `movable` ci-dessus), donc son
  // rayon n'a pas a etre pris en compte ici.
  let maxRadius = 0;
  for (const e of movable) if (e.stats.radius > maxRadius) maxRadius = e.stats.radius;
  const separationCellSize = Math.max(2 * maxRadius, 0.01);
  // Relief : unites au contact d'une autre au debut du tick (voir
  // bodyClearanceFor). Une fois par tick, ordre deterministe.
  const touching = touchingEntityIds(movable, separationCellSize);
  for (const e of movable) navigationWatchdog(e, byId, dt, touching.has(e.id), heroWork, engage, orderEvents);
  updateGroupCohesion(movable, dt);
  /** Marge de corps pres des falaises (bodyPathNearTerrainCliff) : seulement
   *  pour une unite SEULE. Une unite au contact d'une autre garde la ligne
   *  droite des qu'elle est degagee entre centres : sinon, deux unites cote
   *  a cote devant une rampe d'une case visent le meme point de passage A*
   *  et se bloquent mutuellement sans fin (aucun degagement pour un ordre de
   *  deplacement). */
  const bodyClearanceFor = (e: Entity): number => (touching.has(e.id) ? 0 : e.stats.radius);

  for (let iter = 0; iter < COLLISION_ITERATIONS; iter++) {
    // 1. Degagement, sidestep, poursuite (un petit pas) ou marche neutre
    for (const e of movable) {
      // Point de tir vise (KI-87) : repose par pursueRanged a chaque sous-pas ou il sert encore.
      e.fireStand = null;
      // Une ruee de capacite (Charge...) controle entierement x/z ce tick,
      // deja resolu par abilitySystem AVANT movementSystem (voir World.step) —
      // ne jamais superposer une pousuite normale par-dessus, sous peine de
      // se disputer la position avec elle sous-passe apres sous-passe.
      if (e.dash) continue;

      // Root/movement lock (Nova de glace) : arret INSTANTANE, aucun
      // glissement — on saute purement et simplement ce tour de boucle, donc
      // x/z restent EXACTEMENT ou ils etaient (voir CLAUDE.md, demande
      // explicite : "pas de glissement pendant encore 1 seconde"). Le
      // chemin en cache est vide pour forcer un recalcul complet a la
      // reprise (meme motif que la manoeuvre de degagement ci-dessous, qui
      // deplace aussi l'unite de facon abrupte). Le combat (combatSystem)
      // n'est jamais concerne : une unite rootee a portee continue
      // d'attaquer normalement.
      if (e.rootTimer > 0 || e.stunTimer > 0) {
        e.path = null;
        continue;
      }

      if (e.unstickTimer > 0) {
        // Le chemin en cache (voir plus bas) part d'une position qui vient
        // de sauter brusquement (recul + pas de cote) : le laisser tel quel
        // ferait viser un point desormais dans une direction incoherente —
        // force un recalcul complet a la reprise normale de la poursuite.
        e.path = null;
        e.unstickTimer -= subDt;
        if (e.unstickTimer > UNSTICK_DURATION / 2) {
          // Phase 1 : grand pas en arriere, oppose a la direction vers la cible actuelle.
          const target = e.targetId !== null ? byId.get(e.targetId) ?? null : null;
          if (target) {
            const bx = e.x - target.x;
            const bz = e.z - target.z;
            const blen = Math.hypot(bx, bz) || 1;
            e.x += (bx / blen) * e.stats.moveSpeed * subDt;
            e.z += (bz / blen) * e.stats.moveSpeed * subDt;
          }
        } else {
          // Phase 2 : de cote, vers la zone la moins encombree (choisie au declenchement).
          e.x += e.unstickSideX * e.stats.moveSpeed * subDt;
          e.z += e.unstickSideZ * e.stats.moveSpeed * subDt;
        }
        continue;
      }

      if (e.sidestepTimer > 0) {
        e.path = null;
        e.sidestepTimer -= subDt;
        e.x += e.sidestepX * e.stats.moveSpeed * subDt;
        e.z += e.sidestepZ * e.stats.moveSpeed * subDt;
        continue;
      }

      // Deplacement manuel (sim/orders.ts) : prioritaire sur la poursuite et la
      // marche neutre, sauf pendant une Provocation (tauntSourceId non nul),
      // qui suspend l'ordre sans l'effacer — l'unite poursuit alors la
      // Sentinelle normalement, et reprend son trajet ensuite.
      if (e.order.type === 'move' && e.tauntSourceId === null) {
        followMoveOrder(e, e.order, teamObstacles(e), teamGrid(e), subDt, orderEvents, bodyClearanceFor(e));
        continue;
      }
      // Defense locale (2026-11-08, sim/systems/localDefense.ts) : sans cible,
      // l'unite rejoint le point d'alerte comme un deplacement (arrivee : Garde,
      // sans evenement) ; avec une cible, poursuite normale ci-dessous.
      if (e.order.type === 'defend' && e.targetId === null && e.tauntSourceId === null) {
        followMoveOrder(e, { type: 'move', x: e.order.x, z: e.order.z }, teamObstacles(e), teamGrid(e), subDt, orderEvents, bodyClearanceFor(e));
        continue;
      }
      // Travail du Heros (recolte, construction, sim/systems/hero.ts) : il
      // rejoint la source ou le chantier par le meme chemin que la poursuite
      // d'une cible, puis s'arrete au contact (heroWorkSystem travaille).
      if (isWorkOrder(e.order) && e.tauntSourceId === null) {
        let goal = workGoal(e, heroWork, byId);
        // Chantier, reparation (2026-11-21) : approche jusqu'au point de contact avant le travail.
        if (updateWorkApproach(e, goal, subDt, teamObstacles, teamGrid)) goal = workGoal(e, heroWork, byId);
        if (!goal || goal.reached) {
          if (goal) settleOnHarvestStand(e, subDt);
          e.path = null;
          e.steerX = null;
          e.steerZ = null;
          continue;
        }
        // Source bloquante (arbre, gisement) : point de travail contre un de
        // ses cotes, dans une case libre ET atteignable par la navigation
        // courante (ligne droite degagee, sinon A* : une fois par ordre,
        // memorise). Aucun cote libre, ou aucun chemin vers
        // aucun cote (source enfermee, region inaccessible), ou route perdue
        // en chemin : l'ordre s'arrete tout de suite, proprement (ni centre
        // bloque, ni coin, ni tour de la source, ni recherche a chaque pas) ;
        // un ordre manuel le signale (`unreachable`), une source choisie
        // seule par un Villageois est abandonnee en silence et evitee a son
        // prochain choix (workerSystem : autoNodeId garde, autoWorked faux).
        // Chantier, reparation (2026-11-06, G49) : meme verrou, autour de la
        // cible (sim/workStand.ts) ; route perdue : un nouveau choix, borne.
        const nav = navOf(e);
        const order = e.order;
        const onSource = goal.box !== undefined && order.type === 'harvest';
        const standKey = workStandKey(order, goal);
        // Les obstacles ont change : le point garde tient-il encore, et reste-t-il
        // relie a l'unite ? Une fois par changement, jamais a chaque pas.
        const here = teamObstacles(e);
        if (nav.stand && nav.standObstacles !== here) {
          nav.standObstacles = here;
          const from = freeTileNear(teamGrid(e), here, e.x, e.z);
          if (!bodyFitsAt(nav.stand.x, nav.stand.z, e.stats.radius, here) || !from || !sameWalkRegion(teamGrid(e), from.x, from.z, nav.stand.routeX, nav.stand.routeZ)) {
            nav.stand = null;
            releaseHarvestStand(e);
          }
        }
        if (standKey !== null && (nav.standKey !== standKey || nav.stand === null)) {
          if (nav.standRetry > 0) continue;
          nav.standChoices++;
          nav.stand = nav.standChoices > WORK_STAND_MAX_CHOICES ? null : onSource ? reachableHarvestStand(e, goal.box!, teamObstacles(e), teamGrid(e)) : chooseWorkStand(e, goal.target!, teamObstacles(e), teamGrid(e), nav.failedStands);
          nav.standKey = standKey;
          nav.standObstacles = here;
          e.path = null;
          if (!nav.stand) {
            abandonOrder(e, orderEvents);
            continue;
          }
        }
        // Emplacement de recolte (2026-11-06, G50) : reserve pres de la source, le
        // plus proche a pied (sim/harvestStands.ts). Avant, nav.stand n'est qu'un
        // point d'approche. Rien de libre, sans attendre : un ordre manuel se reporte
        // sur une source voisine du meme type ; sinon l'ordre s'arrete, avec un message
        // s'il est manuel (un Villageois autonome se choisit ensuite une autre source).
        if (onSource && order.type === 'harvest' && harvestReservationOf(e) === null && distanceToBox(e, goal.box!) <= HARVEST_RESERVE_RANGE) {
          const chosen = reserveHarvestStand(e, order.nodeId, goal.box!, movable, here, teamGrid(e), nav.failedStands, heroWork.nodes.get(order.nodeId)?.maxWorkers);
          if (!chosen) {
            const from = order.redirectFrom ?? { x: goal.x, z: goal.z };
            const next = isAutomaticOrder(e) ? null : findRedirectHarvestSource(e, order.nodeId, from, movable, heroWork, here, teamGrid(e));
            if (next === null) {
              abandonOrder(e, orderEvents, 'no-work-stand');
              continue;
            }
            e.order = { type: 'harvest', nodeId: next, redirectFrom: from };
            nav.stand = null;
            nav.standKey = null;
            e.path = null;
            e.steerX = null;
            e.steerZ = null;
            continue;
          }
          nav.stand = chosen;
          nav.standKey = standKey;
          nav.standObstacles = here;
          e.path = null;
        }
        const stand = standKey !== null ? nav.stand : null;
        // `goal.point` (depot dans la cour d'un batiment, ObstacleDef.court) : un point a rejoindre, pas le centre de la
        // cible ; ses murs restent des obstacles sur la route (elle passe par l'ouverture).
        const target = stand ? ({ x: stand.x, z: stand.z, footprintObstacle: null } as unknown as Entity) : goal.point ? ({ x: goal.x, z: goal.z, footprintObstacle: null } as unknown as Entity) : goal.target ?? ({ x: goal.x, z: goal.z, footprintObstacle: null } as unknown as Entity);
        const routed = pursueTargetWithPathfinding(e, target, teamObstacles(e), teamGrid(e), subDt, bodyClearanceFor(e), stand ? { x: stand.routeX, z: stand.routeZ } : undefined);
        // Route perdue apres le choix (chantier pose, source tombee entre
        // temps) : arret propre d'une source, nouveau choix differe d'un chantier,
        // jamais de recherche a chaque pas.
        if (!routed && stand) {
          if (onSource) abandonOrder(e, orderEvents);
          else {
            nav.stand = null;
            nav.standRetry = WORK_STAND_RETRY_SECONDS;
          }
        }
        continue;
      }

      const target = e.targetId !== null ? byId.get(e.targetId) ?? null : null;

      if (target === null) {
        // Garde sans cible : l'unite reste sur place au lieu de reprendre la
        // marche neutre vers l'avant. Elle repartira des que le ciblage lui
        // trouvera un ennemi dans son aggro.
        if (e.order.type === 'guard') {
          e.path = null;
          e.steerX = null;
          e.steerZ = null;
          continue;
        }
        if (marchesToGoal(e, march)) {
          marchToGoal(e, march, terrain, terrainGrid(), subDt);
          continue;
        }
        pursueNeutralWithPathfinding(e, teamObstacles(e), subDt);
        continue;
      }

      // Arret : l'unite peut legalement attaquer d'ou elle est (memes regles que combatSystem et
      // abilitySystem), pas seulement « assez pres » (KI-87).
      const inAttackRange = isEngaged(e, target, engage);

      if (inAttackRange) {
        e.steerX = null;
        e.steerZ = null;
        e.path = null;
        const st = navStates.get(e);
        if (st) {
          st.fire = null;
          st.fireHold = false;
        }
        continue;
      }

      // Unite a distance (tir de base ou Boule de feu) : route vers la cible, sinon point de tir accessible,
      // sinon echec propre. Corps a corps et unites de retrait (Oracle) : poursuite d'avant, inchangee.
      const blast = areaBlastOf(e);
      const ranged = blast !== undefined || (e.stats.engageRange === undefined && !isMeleeAttack(e.stats));
      // Poursuite AUTONOME au corps a corps (Garde, defense locale, assaut ; ni ordre d'attaque sur cette cible, ni
      // Provocation, ni zone de chasse) : une route qui sortirait de l'aggro de la cible n'est pas suivie (2026-12-05,
      // video d'Antoine : Heros en defense locale qui faisait des allers-retours derriere une palissade ; le detour par
      // une porte lointaine lui faisait lacher la cible en chemin, le point d'alerte le ramenait, il la reprenait).
      const autonomous = e.tauntSourceId === null && e.huntZone === null && !(e.order.type === 'attack' && e.order.targetEntityId === target.id);
      const leash = !ranged && autonomous ? { range: e.stats.aggroRange, rejected: false } : undefined;
      const routeFound = ranged
        ? pursueRanged(e, target, blast, obstacles, teamObstacles(e), teamGrid(e), subDt, bodyClearanceFor(e))
        : pursueTargetWithPathfinding(e, target, teamObstacles(e), teamGrid(e), subDt, bodyClearanceFor(e), undefined, true, leash);
      // Attaque ciblee vers une cible sans aucune route (A* ne trouve rien,
      // plateau deconnecte) ni, pour une unite a distance, aucun point de tir :
      // l'ordre echoue au lieu de laisser l'unite tourner indefiniment avec
      // l'evitement local. Poursuite autonome : une unite a distance ecarte la
      // cible un moment (targetingSystem) et tient sa position ; un corps a
      // corps aussi quand sa seule route sortirait de l'aggro (meme delai,
      // RANGED_TARGET_RETRY_SECONDS ; elle revient en deca de sa portee :
      // cible ordinaire tout de suite) ; sans aucune route, il garde son
      // comportement d'avant (repli sur l'evitement local).
      if (!routeFound && e.tauntSourceId === null) {
        if (e.order.type === 'attack' && e.order.targetEntityId === target.id) finishOrder(e, orderEvents, 'failed', 'unreachable');
        else if (ranged) setTargetAside(e, target.id);
        else if (leash?.rejected) {
          // Cible lachee des maintenant : les sous-pas suivants de ce pas suivent l'ordre (point d'alerte, Garde),
          // pas l'evitement local vers elle.
          setTargetAside(e, target.id);
          e.targetId = null;
        }
      }
    }

    // 2. Separation entre corps
    if (movable.length < SEPARATION_GRID_THRESHOLD) applySeparationDirect(movable, subDt);
    else applySeparationGrid(movable, separationCellSize, subDt);

    // 3. Collision avec les obstacles
    // Une unite est un cercle (rayon = stats.radius), un obstacle un
    // rectangle exact (voir OBSTACLES).
    for (const e of movable) resolveObstacleCollisions(e, obstaclesForUnit(obstacles, e, e.stats.canTraverseWater === true));
  }

  // 4. Confinement au plateau
  // Sans ca, une unite qui n'a plus aucun ennemi dans son aggro avance tout droit
  // et sort de la carte. Detecte au test headless, pas a l'oeil.
  // boardWidth/boardHeight recus en parametre (pas des constantes globales) :
  // premiere etape du chantier editeur de maps, voir config/mapDef.ts.
  const halfW = (boardWidth * TILE) / 2;
  const halfH = (boardHeight * TILE) / 2;
  for (const e of movable) {
    const r = e.stats.radius;
    e.x = clamp(e.x, -halfW + r, halfW - r);
    e.z = clamp(e.z, -halfH + r, halfH - r);
  }
}

/** Ids des unites dont le corps touche (ou chevauche) celui d'une autre :
 *  boucle directe sous SEPARATION_GRID_THRESHOLD, grille au-dela (meme
 *  partage que la separation). */
function touchingEntityIds(alive: Entity[], cellSize: number): Set<number> {
  const touching = new Set<number>();
  const test = (a: Entity, b: Entity) => {
    if (Math.hypot(b.x - a.x, b.z - a.z) <= (a.stats.radius + b.stats.radius) * 1.02) {
      touching.add(a.id);
      touching.add(b.id);
    }
  };
  if (alive.length < SEPARATION_GRID_THRESHOLD) {
    for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) test(alive[i]!, alive[j]!);
    return touching;
  }
  const grid = new SpatialGrid<Entity>(cellSize);
  for (const e of alive) grid.insert(e);
  for (const a of alive) for (const b of grid.queryNeighborhood(a.x, a.z)) if (b.id > a.id) test(a, b);
  return touching;
}

/** Boucle O(n^2) d'origine — conservee telle quelle pour les petits
 *  effectifs (voir SEPARATION_GRID_THRESHOLD), ou une grille coute plus
 *  cher qu'elle ne fait gagner. */
function applySeparationDirect(alive: Entity[], subDt: number): void {
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      applySeparationPair(alive[i]!, alive[j]!, i, subDt);
    }
  }
}

/**
 * Meme resultat EXACT que applySeparationDirect (verifie en headless,
 * meme sequence de paires dans le meme ordre), mais n'evalue que les paires
 * dont la grille garantit qu'elles peuvent effectivement se toucher — voir
 * sim/spatialGrid.ts. Le tri par index `j` croissant a l'interieur du
 * voisinage de chaque entite est ce qui garantit l'equivalence : sans lui,
 * l'ORDRE de traitement des paires (et donc la trajectoire exacte, qui
 * depend de l'etat mute par la paire precedente) pourrait differer, meme si
 * l'ensemble des paires reste identique.
 */
function applySeparationGrid(alive: Entity[], cellSize: number, subDt: number): void {
  const indexById = new Map<number, number>();
  alive.forEach((e, i) => indexById.set(e.id, i));

  const grid = new SpatialGrid<Entity>(cellSize);
  for (const e of alive) grid.insert(e);

  for (let i = 0; i < alive.length; i++) {
    const a = alive[i]!;
    const neighborIndexes = grid
      .queryNeighborhood(a.x, a.z)
      .map((b) => indexById.get(b.id)!)
      .filter((j) => j > i)
      .sort((x, y) => x - y);
    for (const j of neighborIndexes) {
      applySeparationPair(a, alive[j]!, i, subDt);
    }
  }
}

/** Repousse deux corps qui se chevauchent — logique inchangee depuis la
 *  boucle O(n^2) d'origine, extraite pour etre partagee par les deux
 *  variantes ci-dessus. `i` sert uniquement a la direction deterministe de
 *  depart quand deux unites sont exactement superposees. */
function applySeparationPair(a: Entity, b: Entity, i: number, subDt: number): void {
  const minDist = a.stats.radius + b.stats.radius;

  let dx = b.x - a.x;
  let dz = b.z - a.z;
  let d = Math.hypot(dx, dz);

  if (d >= minDist) return;

  // Deux unites exactement superposees : on les separe dans une direction
  // arbitraire mais deterministe, pour ne pas casser la reproductibilite.
  if (d < 1e-4) {
    dx = (i % 2 === 0 ? 1 : -1) * 0.01;
    dz = 0;
    d = 0.01;
  }

  const overlap = (minDist - d) / d;
  const push = overlap * SEPARATION_STRENGTH * subDt * 0.5;

  // Unite ancree a son emplacement de recolte (G50) : c'est l'autre qui s'ecarte.
  // Sauf une unite de la boucle de recolte, qui ne fait que passer (vers son
  // emplacement, vers le depot) : les chemins ne voient pas les corps, et une
  // unite immobile sur la route la bloquerait contre la source.
  const aAnchored = isHarvestAnchored(a);
  const bAnchored = isHarvestAnchored(b);
  if (aAnchored && bAnchored) return;
  if ((aAnchored && passesHarvestWorkers(b)) || (bAnchored && passesHarvestWorkers(a))) return;
  if (!aAnchored) {
    const share = bAnchored ? 2 : 1;
    a.x -= dx * push * share;
    a.z -= dz * push * share;
  }
  if (!bAnchored) {
    const share = aAnchored ? 2 : 1;
    b.x += dx * push * share;
    b.z += dz * push * share;
  }
}

/** Vrai pour une unite en route dans la boucle de recolte : sa source, le depot. */
function passesHarvestWorkers(e: Entity): boolean {
  return e.cargo !== null && (e.order.type === 'deposit' || e.order.type === 'harvest');
}

/** Unite arrivee a portee de son emplacement de recolte : finit de s'y placer (sans
 *  depasser le point), pour que le voisin ait sa place et qu'elle y reste ancree. */
/**
 * Approche du point de contact d'un chantier ou d'une reparation (2026-11-21, demande d'Antoine : l'unite
 * s'arretait des qu'elle entrait a portee de travail, BUILD_REACH, et frappait le vide). Au premier pas de
 * l'ordre, le point de travail est choisi (sim/workStand.ts : contre l'emprise, le plus proche a pied), meme
 * si l'unite est deja a portee ; Entity.workApproach le designe tant qu'elle ne l'a pas rejoint, et workGoal
 * ne la dit pas « au travail ». L'approche finale suit la poursuite habituelle vers ce point. Arrivee a
 * WORK_APPROACH_DONE pres : au travail. A portee mais sans progres pendant WORK_APPROACH_STALL s (place prise
 * par un autre constructeur, coin, poussee) : l'approche s'arrete et l'unite travaille la ou elle est, comme
 * avant. Aucun point (enclave) : travail a portee, comme avant. Vrai si l'etat a change (workGoal a relire).
 */
function updateWorkApproach(e: Entity, goal: ReturnType<typeof workGoal>, subDt: number, teamObstacles: (e: Entity) => ObstacleDef[], teamGrid: (e: Entity) => PathGrid): boolean {
  const order = e.order;
  if (!goal || !goal.target || (order.type !== 'build' && order.type !== 'repair')) {
    if (e.workApproach === null) return false;
    e.workApproach = null;
    return true;
  }
  const nav = navOf(e);
  const key = workStandKey(order, goal);
  let changed = false;
  if (nav.approachOrder !== order) {
    nav.approachOrder = order;
    nav.standKey = null;
    nav.stand = null;
    nav.approachDone = null;
  }
  if (key !== null && nav.standKey !== key) {
    nav.standChoices++;
    nav.stand = chooseWorkStand(e, goal.target, teamObstacles(e), teamGrid(e), nav.failedStands);
    nav.standKey = key;
    nav.standObstacles = teamObstacles(e);
    e.path = null;
    if (e.workApproach !== null) changed = true;
    e.workApproach = null;
  }
  // Point garde pour cet ordre (choisi ici, ou rechoisi par l'approche habituelle quand la route est perdue).
  const stand = nav.standKey === key ? nav.stand : null;
  if (stand && stand !== nav.approachDone && (e.workApproach === null || e.workApproach.x !== stand.x || e.workApproach.z !== stand.z)) {
    e.workApproach = { x: stand.x, z: stand.z };
    nav.approachBest = Infinity;
    nav.approachStall = 0;
    changed = true;
  }
  if (e.workApproach === null) return changed;
  const d = Math.hypot(e.workApproach.x - e.x, e.workApproach.z - e.z);
  if (d <= WORK_APPROACH_DONE) {
    e.workApproach = null;
    nav.approachDone = stand;
    return true;
  }
  if (d < nav.approachBest - WORK_APPROACH_PROGRESS) {
    nav.approachBest = d;
    nav.approachStall = 0;
  } else nav.approachStall += subDt;
  if (distanceToSite(e, goal.target) <= e.stats.radius + BUILD_REACH) {
    // A portee : place prise ou poussee, l'unite travaille la ou elle est.
    if (nav.approachStall >= WORK_APPROACH_STALL) {
      e.workApproach = null;
      nav.approachDone = stand;
      return true;
    }
  } else if (stand && d <= WORK_STAND_NEAR && nav.approachStall >= WORK_STAND_FAIL) {
    // Hors de portee, tout pres d'un point que le corps ne rejoint pas : point ecarte, un autre est choisi
    // aussitot par l'approche habituelle (nav.stand nul, failedStands evites).
    nav.failedStands.push({ x: stand.x, z: stand.z });
    nav.stand = null;
    e.workApproach = null;
    e.path = null;
    nav.approachBest = Infinity;
    nav.approachStall = 0;
    return true;
  }
  return changed;
}

function settleOnHarvestStand(e: Entity, subDt: number): void {
  const stand = harvestReservationOf(e);
  if (!stand) return;
  const dx = stand.x - e.x;
  const dz = stand.z - e.z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-4) return;
  const step = Math.min(d, e.stats.moveSpeed * subDt);
  e.x += (dx / d) * step;
  e.z += (dz / d) * step;
}

/**
 * Distance (centre a centre) en dessous de laquelle une unite n'a plus besoin
 * de se rapprocher de sa cible. Seule source de verite pour l'arret de la
 * poursuite, l'anti-blocage et la progression d'un ordre d'attaque : si ces
 * trois calculs divergent, une unite arretee volontairement est prise pour
 * une unite bloquee et oscille.
 *
 * - engageRange defini (voir data/units.ts, UnitStats — ajoute pour le
 *   Mage) : portee de son attaque PRINCIPALE (la Boule de feu), deja
 *   exprimee centre a centre comme maxRangeTiles. Retournee telle quelle :
 *   y ajouter le rayon de la cible arretait le Mage hors de portee de tir.
 * - Sinon : attackRange bord a bord, comportement historique inchange.
 */
/** L'unite est a portee d'engagement de sa cible ET, pour une attaque de
 *  corps a corps (sans engageRange), aucune falaise ne les separe — sinon
 *  elle continue de chercher un passage (pente) au lieu de s'arreter au pied
 *  de la falaise sans pouvoir frapper (voir combatSystem). */
/** Regles d'attaque lues par l'arret du deplacement : obstacles du monde (ligne de tir, falaises : la liste
 *  que lit combatSystem) et unites vivantes (cibles de la Boule de feu). */
interface EngageContext {
  obstacles: ObstacleDef[];
  alive: readonly Entity[];
}

/**
 * Arret harmonise avec le combat (2026-11-20, KI-87) : a distance d'arret ET capable d'attaquer d'ici.
 *  - Boule de feu (Mage) : la cible est entre ses portees minimale et maximale, OU au contact du baton,
 *    OU une autre cible valide existe (il lance sur elle sans bouger). Avant : arret a moins de la portee
 *    maximale, donc immobile sans attaque entre le contact et la portee minimale, et devant une piece de
 *    mur dont le centre restait hors de portee.
 *  - Unite de retrait sans attaque a distance (Oracle, engageRange seul) : distance seule, inchange.
 *  - Corps a corps : pas de falaise entre les deux, inchange.
 *  - Tir de base (Archer) : ligne de tir degagee, le test meme de combatSystem. Avant : arret a portee,
 *    puis tirs perdus dans l'obstacle a chaque cadence.
 */
function isEngaged(e: Entity, target: Entity, ctx: EngageContext): boolean {
  if (targetDistance(e.x, e.z, target) > engagementStopDistance(e, target)) return false;
  const blast = areaBlastOf(e);
  if (blast) {
    if (inAreaBlastRange(e, blast, e.x, e.z, target)) return true;
    if (inBasicAttackRange(e, e.x, e.z, target) && !meleeCliffBetween(e, e.x, e.z, target, ctx.obstacles)) return true;
    return areaBlastHasTarget(e, blast, ctx.alive);
  }
  if (e.stats.engageRange !== undefined) return true;
  if (isMeleeAttack(e.stats)) return !crossesTerrainCliff(e.x, e.z, target.x, target.z, ctx.obstacles);
  return shotBlocker(e.x, e.z, target, ctx.obstacles) === null;
}

function engagementStopDistance(e: Entity, target: Entity): number {
  if (e.stats.engageRange !== undefined) return e.stats.engageRange;
  return e.stats.attackRange + target.stats.radius;
}

/**
 * Detecte deux formes de blocage independantes et declenche la meme
 * manoeuvre de degagement pour l'une ou l'autre :
 *   - immobilite (STUCK_DURATION) : l'unite n'a quasiment pas bouge, typiquement
 *     plusieurs allies qui se genent en visant des cibles differentes.
 *   - orbite (ORBIT_CHECK_DURATION) : l'unite bouge bel et bien a chaque tick
 *     mais ne se rapproche jamais de sa cible sur une fenetre plus longue —
 *     typiquement deux unites qui contournent le meme obstacle chacune de son
 *     cote en poursuivant chacune une cible elle-meme mobile, et qui finissent
 *     par tourner indefiniment autour de l'obstacle sans jamais se rattraper.
 *     Ce cas ne bouge pas assez peu pour declencher le premier test, d'ou la
 *     fenetre separee et plus longue (un detour legitime peut eloigner
 *     temporairement de la cible sans etre un vrai blocage).
 * Doit tourner une seule fois par tick, sur la position de DEBUT de tick —
 * jamais a l'interieur des sous-passes, qui n'ont pas de sens en temps reel.
 */
function updateStuckState(
  movable: Entity[],
  byId: Map<number, Entity>,
  dt: number,
  obstaclesFor: (e: Entity) => ObstacleDef[],
  gridFor: (e: Entity) => PathGrid,
  orderEvents: OrderEndEvent[],
  march: MarchContext | null,
  engage: EngageContext,
): void {
  for (const e of movable) {
    const obstacles = obstaclesFor(e);
    const grid = gridFor(e);
    if (e.rootTimer > 0 || e.stunTimer > 0) {
      // Rootee (ou etourdie) : ne bouge pas et ne peut rien y faire, inutile d'evaluer un
      // blocage — evite aussi qu'une manoeuvre de degagement se retrouve
      // "programmee" pour demarrer pile a l'expiration du Root.
      e.stuckTimer = 0;
      e.stuckCheckX = e.x;
      e.stuckCheckZ = e.z;
      e.orbitTimer = 0;
      e.orbitCheckTargetId = null;
      e.neutralStuckTimer = 0;
      e.neutralProgressZ = e.z;
      continue;
    }

    // Deplacement manuel et travail : les filets de secours de la poursuite et
    // de la marche neutre ne s'appliquent pas (ils viseraient la mauvaise
    // destination). Le blocage se juge dans navigationWatchdog, une seule mesure
    // pour tous les ordres (2026-11-06, G49).
    if (isWorkOrder(e.order) && e.tauntSourceId === null) {
      e.stuckTimer = 0;
      e.stuckCheckX = e.x;
      e.stuckCheckZ = e.z;
      e.orbitTimer = 0;
      e.neutralStuckTimer = 0;
      continue;
    }
    if ((e.order.type === 'move' || (e.order.type === 'defend' && e.targetId === null)) && e.tauntSourceId === null) {
      e.stuckTimer = 0;
      e.stuckCheckX = e.x;
      e.stuckCheckZ = e.z;
      e.orbitTimer = 0;
      e.orbitCheckTargetId = null;
      e.neutralStuckTimer = 0;
      e.neutralProgressZ = e.z;
      continue;
    }

    const target = e.targetId !== null ? byId.get(e.targetId) ?? null : null;

    // Garde sans cible : immobile par choix, aucun blocage a detecter.
    if (target === null && e.order.type === 'guard') {
      e.stuckTimer = 0;
      e.stuckCheckX = e.x;
      e.stuckCheckZ = e.z;
      e.orbitTimer = 0;
      e.orbitCheckTargetId = null;
      e.neutralStuckTimer = 0;
      e.neutralProgressZ = e.z;
      continue;
    }

    if (target === null && marchesToGoal(e, march)) {
      // Marche vers le camp : progres = distance au but qui diminue (champ
      // neutralProgressZ reutilise pour cette distance). Sans progres sur la
      // fenetre, le chemin est recalcule depuis la position actuelle (route
      // devenue invalide, unite deportee par une foule ou un degagement).
      e.stuckTimer = 0;
      e.stuckCheckX = e.x;
      e.stuckCheckZ = e.z;
      e.orbitTimer = 0;
      e.orbitCheckTargetId = null;
      e.neutralStuckTimer += dt;
      if (e.neutralStuckTimer >= NEUTRAL_STUCK_CHECK_DURATION) {
        const remaining = Math.hypot(march.goal.x - e.x, march.goal.z - e.z);
        if (e.neutralProgressZ - remaining < NEUTRAL_STUCK_PROGRESS_THRESHOLD) e.path = null;
        e.neutralStuckTimer = 0;
        e.neutralProgressZ = remaining;
      }
      continue;
    }

    if (target === null) {
      // Marche neutre (2026-08-16, bug remonte par Antoine sur une grande
      // carte/une muraille — voir NEUTRAL_STUCK_CHECK_DURATION) : l'evitement
      // reactif local (pursueTowards) n'a aucune vue d'ensemble du plateau,
      // exactement la meme limite structurelle qui avait deja motive le
      // pathfinding en grille pour la POURSUITE d'une cible en 2026-08-10 —
      // jamais etendue a la marche neutre a l'epoque. Mesure le progres en Z
      // dans la direction d'avance de l'equipe (pas la distance a une cible,
      // qui n'existe pas ici) sur une fenetre volontairement large pour ne
      // jamais se declencher pendant un detour reactif normal (voir la
      // constante). Aucun effet tant qu'un chemin de repli est deja actif —
      // pursueNeutralWithPathfinding le suit tant qu'il n'est pas epuise,
      // inutile de re-detecter un blocage deja gere.
      e.stuckTimer = 0;
      e.stuckCheckX = e.x;
      e.stuckCheckZ = e.z;
      e.orbitTimer = 0;
      e.orbitCheckTargetId = null;

      if (e.sidestepTimer > 0 || e.unstickTimer > 0 || (e.path && e.path.length > 0)) {
        e.neutralStuckTimer = 0;
        e.neutralProgressZ = e.z;
        continue;
      }

      e.neutralStuckTimer += dt;
      if (e.neutralStuckTimer >= NEUTRAL_STUCK_CHECK_DURATION) {
        const progressed = forwardDir(e.team) * (e.z - e.neutralProgressZ);
        if (progressed < NEUTRAL_STUCK_PROGRESS_THRESHOLD) {
          e.path = computeNeutralFallbackPath(e, grid);
        }
        e.neutralStuckTimer = 0;
        e.neutralProgressZ = e.z;
      }
      continue;
    }

    // Une cible est verrouillee : la fenetre de mesure de la marche neutre
    // n'a plus cours pour l'instant. Remise a zero INCONDITIONNELLE (pas
    // seulement dans les branches "ne veut pas bouger" plus bas) — sans ca,
    // une unite qui poursuit activement pendant plusieurs secondes garde une
    // reference `neutralProgressZ` perimee (position d'avant l'acquisition
    // de la cible) ; si elle perd ensuite sa cible (mort de l'ennemi) et
    // repasse en marche neutre, le premier calcul de progres comparerait sa
    // position ACTUELLE a cette reference perimee au lieu de repartir d'une
    // fenetre fraiche, pouvant declencher un repli pathfinding a tort des le
    // retour en marche neutre.
    e.neutralStuckTimer = 0;
    e.neutralProgressZ = e.z;

    // Nouvelle cible poursuivie (premiere acquisition, cible tuee puis
    // remplacee, Provocation, retour d'un ordre, fin de Root) : la reference
    // de la detection d'orbite appartenait a une autre cible, ou valait 0
    // depuis le spawn. La comparer a la distance actuelle concluait a tort
    // a une absence de progres ORBIT_CHECK_DURATION plus tard, et
    // declenchait un degagement en pleine approche. Fenetre fraiche a la
    // place, sans aucun degagement sur cette transition.
    if (e.orbitCheckTargetId !== target.id) {
      e.orbitCheckTargetId = target.id;
      e.orbitTimer = 0;
      e.orbitCheckDist = Math.hypot(target.x - e.x, target.z - e.z);
    }

    // Attaque ciblee (sim/orders.ts) : meme mesure de progression que le
    // deplacement manuel, mais sur une fenetre plus longue
    // (NEUTRAL_STUCK_CHECK_DURATION) — la cible bouge, et la poursuite garde
    // ses propres filets de secours ci-dessous. Suspendue tant que l'unite est
    // a portee d'engagement (elle combat, sa distance n'a pas a diminuer) et
    // pendant le suivi d'un chemin A*. Echec : Garde.
    if (e.order.type === 'attack' && e.tauntSourceId === null && e.order.targetEntityId === target.id) {
      const distToTarget = Math.hypot(target.x - e.x, target.z - e.z);
      // En route vers un point de tir (fireStand, pose au pas precedent) : la distance a la cible n'a pas a
      // diminuer (recul du Mage, decalage de l'Archer), comme a portee.
      if (isEngaged(e, target, engage) || e.fireStand !== null) {
        e.orderProgressTimer = 0;
        e.orderProgressRef = distToTarget;
      } else if (orderMadeNoProgress(e, distToTarget, dt, NEUTRAL_STUCK_CHECK_DURATION, ORBIT_PROGRESS_THRESHOLD)) {
        finishOrder(e, orderEvents, 'failed', 'no-progress');
        continue;
      }
    }

    const wantsToMove =
      e.sidestepTimer <= 0 &&
      e.unstickTimer <= 0 &&
      !isEngaged(e, target, engage) &&
      // Unite a distance qui attend sur place (pursueRanged : recherche differee, aucun point de tir) :
      // immobile par choix, aucun degagement.
      navStates.get(e)?.fireHold !== true;

    if (!wantsToMove) {
      e.stuckTimer = 0;
      e.stuckCheckX = e.x;
      e.stuckCheckZ = e.z;
      e.orbitTimer = 0;
      e.orbitCheckDist = Math.hypot(target.x - e.x, target.z - e.z);
      e.neutralStuckTimer = 0;
      e.neutralProgressZ = e.z;
      continue;
    }

    const currentDist = Math.hypot(target.x - e.x, target.z - e.z);
    let unstuck = false;

    e.stuckTimer += dt;
    if (e.stuckTimer >= STUCK_DURATION) {
      const moved = Math.hypot(e.x - e.stuckCheckX, e.z - e.stuckCheckZ);
      if (moved < STUCK_DISTANCE_THRESHOLD) {
        triggerUnstick(e, target, movable, obstacles);
        unstuck = true;
      }
      e.stuckTimer = 0;
      e.stuckCheckX = e.x;
      e.stuckCheckZ = e.z;
    }

    e.orbitTimer += dt;
    if (e.orbitTimer >= ORBIT_CHECK_DURATION) {
      const progressed = e.orbitCheckDist - currentDist;
      // 2026-08-16, bug remonte par Antoine sur une grande carte ("unites
      // pres du bord"/"muraille avec corridor lateral") : ce test mesure le
      // "progres" comme la distance a VOL D'OISEAU vers la cible — valide
      // pour l'ancien evitement reactif local (detours de quelques cases
      // autour d'UN obstacle), mais un vrai detour A* (sim/pathfinding.ts,
      // 2026-08-10) peut legitimement exiger de s'ELOIGNER d'abord pour
      // rejoindre un corridor lointain (ex. 50+ cases pour longer une
      // muraille jusqu'a son unique ouverture) — la distance a vol d'oiseau
      // ne diminue alors pas pendant BIEN plus que ORBIT_CHECK_DURATION,
      // declenchant ce filet de secours a tort. La manoeuvre de degagement
      // qu'il declenche (recul + pas de cote, sans rapport avec le chemin
      // calcule) efface le chemin en cache (voir plus haut,
      // `e.unstickTimer > 0` -> `e.path = null`) et peut repousser l'unite
      // dans la direction opposee au corridor, declenchant a nouveau le
      // meme filet au tick suivant — observe en test : une unite finit
      // "pinned" dans le coin du plateau le plus eloigne du corridor,
      // jamais rattrapee. Tant qu'un chemin CALCULE est actif (e.path,
      // voir pursueTargetWithPathfinding), on FAIT CONFIANCE a A* (deja
      // verifie correct et rapide, voir CLAUDE.md) plutot qu'a cette
      // heuristique a vol d'oiseau — le detecteur d'IMMOBILITE
      // (STUCK_DURATION, base sur le deplacement REEL, pas la distance a la
      // cible) reste actif sans changement et continue d'attraper une unite
      // vraiment coincee (ex. genee par des allies) meme en train de suivre
      // un chemin.
      // Meme confiance pour un point de tir (fireStand) : s'y rendre peut eloigner de la cible.
      const pathFollowing = (e.path !== null && e.path.length > 0) || e.fireStand !== null;
      if (!unstuck && !pathFollowing && progressed < ORBIT_PROGRESS_THRESHOLD) triggerUnstick(e, target, movable, obstacles);
      e.orbitTimer = 0;
      e.orbitCheckDist = currentDist;
    }
  }
}

/** Vrai si avancer de `probeDist` depuis (x, z) dans la direction (dirX, dirZ)
 *  amenerait le cercle de rayon `radius` a chevaucher un obstacle — sert a
 *  triggerUnstick pour eviter de choisir un cote de degagement qui fonce
 *  droit dans l'arbre/rocher meme qui a cause le blocage. */
function sideBlockedByObstacle(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  probeDist: number,
  radius: number,
  obstacles: ObstacleDef[],
): boolean {
  const px = x + dirX * probeDist;
  const pz = z + dirZ * probeDist;
  // Grand monde (2026-11-18) : obstacles a moins du rayon du point sonde seulement.
  const near = boundsInBox(getObstacleBoundsList(obstacles), px - radius, pz - radius, px + radius, pz + radius);
  return (near ? near.map((i) => obstacles[i]!) : obstacles).some((o) => {
    const b = obstacleBounds(o);
    const closestX = clamp(px, b.minX, b.maxX);
    const closestZ = clamp(pz, b.minZ, b.maxZ);
    return Math.hypot(px - closestX, pz - closestZ) < radius;
  });
}

/**
 * Choisit le cote (perpendiculaire a la direction vers la cible) sur lequel
 * se degager, et lance la manoeuvre dessus. Priorite absolue a l'evitement
 * d'obstacle : si un des deux cotes foncerait droit dans un arbre/rocher
 * (voir sideBlockedByObstacle) et l'autre non, le cote degage l'emporte
 * TOUJOURS, quel que soit l'encombrement d'allies — sans ca (bug remonte par
 * Antoine avec la carte "vague1-20", 2026-08-10, dont plusieurs bosquets
 * sont denses), une unite pouvait choisir le seul cote "moins encombre
 * d'allies" alors que ce cote fonçait justement dans l'arbre a l'origine du
 * blocage, echouait a se degager, redeclenchait le meme blocage au tick
 * suivant, et restait ainsi coincee indefiniment pres d'un bosquet malgre
 * plusieurs tentatives. Si les deux cotes sont degages ou les deux bloques,
 * retombe sur l'ancien critere (cote le moins encombre d'allies proches).
 */
function triggerUnstick(e: Entity, target: Entity, pool: Entity[], obstacles: ObstacleDef[]): void {
  const fx = target.x - e.x;
  const fz = target.z - e.z;
  const len = Math.hypot(fx, fz) || 1;
  const perpX = -fz / len;
  const perpZ = fx / len;

  let positiveSide = 0;
  let negativeSide = 0;
  const checkRadius = 2;

  for (const other of pool) {
    if (other === e || other.team !== e.team || !other.alive) continue;
    const dx = other.x - e.x;
    const dz = other.z - e.z;
    if (Math.hypot(dx, dz) > checkRadius) continue;
    if (perpX * dx + perpZ * dz > 0) positiveSide++;
    else negativeSide++;
  }

  // Distance reellement parcourue pendant la phase 2 (cote) de la manoeuvre —
  // voir movementSystem, la phase de sidestep dure UNSTICK_DURATION / 2.
  const probeDist = (e.stats.moveSpeed * UNSTICK_DURATION) / 2;
  const positiveBlocked = sideBlockedByObstacle(e.x, e.z, perpX, perpZ, probeDist, e.stats.radius, obstacles);
  const negativeBlocked = sideBlockedByObstacle(e.x, e.z, -perpX, -perpZ, probeDist, e.stats.radius, obstacles);

  let sign: number;
  if (positiveBlocked && !negativeBlocked) sign = -1;
  else if (negativeBlocked && !positiveBlocked) sign = 1;
  else sign = positiveSide <= negativeSide ? 1 : -1;

  e.unstickTimer = UNSTICK_DURATION;
  e.unstickSideX = perpX * sign;
  e.unstickSideZ = perpZ * sign;
  e.steerX = null;
  e.steerZ = null;
}

/** Avance directement vers (aimX, aimZ), sans aucun contournement — partagee
 *  par pursueTowards (dernier pas vers la cible/le coin) et
 *  pursueTargetWithPathfinding (pas vers le prochain point de cheminement). */
/**
 * Points d'approche d'une source bloquante (2026-11-05, recolte au contact) :
 * pour chaque case de chaque COTE de l'emprise (cases entieres), le point
 * au milieu de la case voisine, a (rayon + HARVEST_STAND_GAP) du bord ;
 * seules les cases voisines libres de la grille, de la plus proche de
 * l'unite a la plus lointaine (egalite : ordre nord, sud, ouest, est).
 * Jamais un coin (la diagonale se bloque contre l'angle et oscille), jamais
 * le centre. Vide si aucune case voisine n'est libre (source enfermee).
 */
function harvestStandPoints(e: Entity, box: ObstacleBounds, grid: PathGrid): { x: number; z: number }[] {
  return harvestStandSlots(box, e.stats.radius)
    .filter((p) => !isTileBlockedAt(grid, p.x, p.z))
    .map((p) => ({ x: p.x, z: p.z, d: Math.hypot(p.x - e.x, p.z - e.z), i: p.slot }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .map((p) => ({ x: p.x, z: p.z }));
}

/**
 * Premier point d'approche REELLEMENT atteignable par la navigation courante
 * (meme grille et memes obstacles que la poursuite) : ligne droite degagee,
 * sinon sa case est reliee a l'unite (aucun A*, G49), une seule fois par ordre
 * (l'appelant memorise le resultat) ; un detour valide est trouve comme pour
 * toute poursuite. null : aucun cote atteignable (source enfermee, ou region
 * coupee de l'unite).
 */
function reachableHarvestStand(e: Entity, box: ObstacleBounds, obstacles: ObstacleDef[], grid: PathGrid): WorkStand | null {
  // Unite poussee dans un obstacle : la case libre la plus proche, quoi qu'il arrive
  // (meme regle que chooseWorkStand ; la collision l'en ressort).
  const start = freeTileNear(grid, obstacles, e.x, e.z) ?? nearestFreeTileAt(grid, e.x, e.z);
  for (const p of harvestStandPoints(e, box, grid)) {
    if (findBlockingObstacle(e.x, e.z, p.x, p.z, obstacles) === null || (start && sameWalkRegion(grid, start.x, start.z, p.x, p.z))) return { x: p.x, z: p.z, routeX: p.x, routeZ: p.z };
  }
  return null;
}

function moveStraightTowards(e: Entity, aimX: number, aimZ: number, subDt: number, speed: number = e.stats.moveSpeed): void {
  const dx = aimX - e.x;
  const dz = aimZ - e.z;
  const d = Math.hypot(dx, dz);
  if (d > 1e-4) {
    e.x += (dx / d) * speed * subDt;
    e.z += (dz / d) * speed * subDt;
  }
}

/** Distance sur une grille a 8 directions : longueur d'un chemin A* en terrain libre. */
function octile(dx: number, dz: number): number {
  const ax = Math.abs(dx);
  const az = Math.abs(dz);
  return ax > az ? ax + az * (Math.SQRT2 - 1) : az + ax * (Math.SQRT2 - 1);
}

/** Route restante d'un deplacement commun, pour COMPARER les unites d'un groupe : le long du chemin en cache
 *  s'il y en a un, et en distance de grille (octile) pour les troncons en ligne droite. Une unite en ligne
 *  droite et sa voisine sur un chemin A* donnent ainsi des valeurs comparables (la distance a vol d'oiseau
 *  est jusqu'a 8 % plus courte que le meme trajet en cases). */
function groupRemaining(e: Entity, st: NavState, x: number, z: number): number {
  const path = e.path;
  if (!path || path.length === 0) return octile(x - e.x, z - e.z);
  if (st.routeRef !== path || st.routeLen !== path.length) {
    let sum = 0;
    for (let i = 1; i < path.length; i++) sum += Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.z - path[i - 1]!.z);
    st.routeRef = path;
    st.routeLen = path.length;
    st.routeSum = sum;
  }
  const last = path[path.length - 1]!;
  return octile(path[0]!.x - e.x, path[0]!.z - e.z) + st.routeSum + octile(x - last.x, z - last.z);
}

/** Progres minimal (cases de route) qui remet a zero le temps sans progres d'une unite du groupe. */
const GROUP_STALL_PROGRESS = 0.25;
/** File serree : une unite est « poussee » quand une unite du groupe placee derriere elle dans la colonne (au
 *  plus PUSH_ROUTE cases de route) la touche (somme des rayons x PUSH_CONTACT). */
const GROUP_PUSH_ROUTE = 2.5;
const GROUP_PUSH_CONTACT = 1.05;

/**
 * Cohesion souple des deplacements communs (2026-11-19, KI-82), une fois par pas. Un groupe = les unites
 * vivantes dont l'ordre de deplacement porte le meme numero (UnitOrder.group, donne par applyCommands a une
 * commande de deplacement d'au moins deux unites). Aucun etat de groupe n'est garde : une unite qui recoit
 * un autre ordre, arrive ou meurt n'en fait plus partie au pas suivant ; seule, elle reprend sa vitesse.
 *
 * Les unites sont rangees par route restante (groupRemaining) : c'est la colonne du groupe, de la tete a la
 * queue, quel que soit le chemin de chacune. Regles (constantes GROUP_COHESION_*, config/constants.ts) :
 *  1. Allure commune : la vitesse de l'unite la plus lente du groupe. Personne ne depasse sa propre
 *     vitesse ; une unite lente ne va jamais plus vite qu'avant.
 *  2. Colonne sans trou (deux unites qui se suivent a moins de GAP_MIN cases de route) : tout le monde marche
 *     a l'allure commune, sans aucun ajustement. Une file serree dans une porte ou un couloir n'est donc
 *     jamais ralentie, quelle que soit sa longueur.
 *  3. Trou dans la colonne : toutes les unites placees DEVANT le trou ralentissent ensemble (jusqu'a
 *     MIN_FACTOR x l'allure commune pour un trou de GAP_MAX cases, jamais l'arret) ; les unites placees
 *     DERRIERE marchent a leur propre vitesse pour le refermer.
 *  3 bis. File serree (porte, couloir) : une unite que touche l'unite du groupe qui la suit marche a sa propre
 *     vitesse, meme devant un trou : elle degage le passage au lieu de retenir la file (mesure sans cette
 *     regle : le groupe, arrive d'un bloc a une porte, y attendait jusqu'a 2,8 s). Elle reprend l'allure
 *     commune des que celle qui la suit ne la touche plus : la colonne s'etire dans le passage, pas au-dela.
 *     Essayee puis retiree : limiter cette unite a l'allure de celle qu'elle touche devant elle (15 trajets
 *     mesures : file plus lente, 1,9 % du temps a l'arret au lieu de 0,8 %, sans gain pour les unites lentes).
 *  4. Retardataires : une unite sans progression depuis STALL_SECONDS, ou separee du groupe par un trou de
 *     plus de LEASH cases, n'est plus attendue. Elle garde son ordre et sa vitesse propre, et compte de
 *     nouveau des qu'elle revient a moins de LEASH cases. Le « groupe » est alors la partie de la colonne
 *     qui contient son milieu ; une unite deja loin devant quand l'ordre est donne n'est pas retenue non plus.
 *  5. L'allure varie d'au plus ACCEL cases/s par seconde.
 * Deterministe : route restante, puis id.
 */
function updateGroupCohesion(movable: Entity[], dt: number): void {
  let groups: Map<number, Entity[]> | null = null;
  for (const e of movable) {
    const order = e.order;
    if (order.type === 'move' && order.group !== undefined && e.tauntSourceId === null) {
      groups ??= new Map();
      const list = groups.get(order.group);
      if (list) list.push(e);
      else groups.set(order.group, [e]);
    } else {
      const st = navStates.get(e);
      if (st?.pace) st.pace = null;
    }
  }
  if (!groups) return;
  for (const members of groups.values()) {
    if (members.length < 2) navOf(members[0]!).pace = null;
    else paceGroup(members, dt);
  }
}

function paceGroup(members: Entity[], dt: number): void {
  const n = members.length;
  const paces: GroupPace[] = [];
  const rem: number[] = [];
  // Colonne : unites qui progressent, de la tete (route la plus courte) a la queue ; a egalite, id croissant.
  const column: number[] = [];
  for (let i = 0; i < n; i++) {
    const e = members[i]!;
    const st = navOf(e);
    const order = e.order as Extract<UnitOrder, { type: 'move' }>;
    const r = groupRemaining(e, st, order.x, order.z);
    let p = st.pace;
    if (!p || p.order !== order) p = st.pace = { order, speed: p ? p.speed : Number.NaN, best: r, stall: 0 };
    else if (r < p.best - GROUP_STALL_PROGRESS) {
      p.best = r;
      p.stall = 0;
    } else p.stall += dt;
    paces.push(p);
    rem.push(r);
    if (p.stall < GROUP_COHESION_STALL_SECONDS) column.push(i);
  }
  column.sort((a, b) => rem[a]! - rem[b]! || members[a]!.id - members[b]!.id);

  // Vitesse propre par defaut : unite immobilisee, retardataire, isolee.
  const targets: number[] = members.map((e) => e.stats.moveSpeed);
  if (column.length >= 2) {
    // Le groupe : la partie de la colonne qui contient son milieu, coupee aux trous de plus de LEASH cases.
    const hole = (k: number): number => rem[column[k + 1]!]! - rem[column[k]!]!;
    let head = column.length >> 1;
    let tail = head;
    while (head > 0 && hole(head - 1) <= GROUP_COHESION_LEASH) head--;
    while (tail < column.length - 1 && hole(tail) <= GROUP_COHESION_LEASH) tail++;
    if (tail > head) {
      let common = Infinity;
      for (let k = head; k <= tail; k++) common = Math.min(common, members[column[k]!]!.stats.moveSpeed);
      const weight = (gap: number): number => clamp((gap - GROUP_COHESION_GAP_MIN) / (GROUP_COHESION_GAP_MAX - GROUP_COHESION_GAP_MIN), 0, 1);
      // De la queue vers la tete : plus grand trou derriere chaque unite (elle attend).
      const wait: number[] = [];
      let w = 0;
      for (let k = tail; k >= head; k--) {
        if (k < tail) w = Math.max(w, weight(hole(k)));
        wait[k] = w;
      }
      // De la tete vers la queue : plus grand trou devant chaque unite (elle rattrape).
      let c = 0;
      for (let k = head; k <= tail; k++) {
        if (k > head) c = Math.max(c, weight(hole(k - 1)));
        const i = column[k]!;
        const own = members[i]!.stats.moveSpeed;
        targets[i] = c > wait[k]! ? common + (own - common) * c : common * (1 - (1 - GROUP_COHESION_MIN_FACTOR) * wait[k]!);
        // File serree : touchee par celle qui la suit, elle degage le passage a sa propre vitesse.
        const e = members[i]!;
        const touches = (j: number): boolean => { const f = members[j]!; return Math.hypot(f.x - e.x, f.z - e.z) <= (f.stats.radius + e.stats.radius) * GROUP_PUSH_CONTACT; };
        for (let m = k + 1; m <= tail && rem[column[m]!]! - rem[i]! <= GROUP_PUSH_ROUTE; m++) {
          if (touches(column[m]!)) {
            targets[i] = own;
            break;
          }
        }
      }
    }
  }

  const maxChange = GROUP_COHESION_ACCEL * dt;
  for (let i = 0; i < n; i++) {
    const p = paces[i]!;
    const target = targets[i]!;
    p.speed = Number.isNaN(p.speed) ? target : Math.min(members[i]!.stats.moveSpeed, p.speed + clamp(target - p.speed, -maxChange, maxChange));
  }
}

/**
 * Poursuite d'une cible VERROUILLEE (targetId) via pathfinding en grille
 * (sim/pathfinding.ts) — remplace l'evitement reactif coin-par-coin pour ce
 * cas precis (2026-08-10, voir CLAUDE.md "vrai pathfinding" : l'evitement
 * local butait sur les bosquets denses de la carte "vague1-20", une unite
 * pouvait rester bloquee toute la manche pres d'un groupe d'arbres).
 *
 * Chemin direct degage : cas MAJORITAIRE (la plupart des combats n'ont
 * aucun obstacle entre attaquant et cible), aucun calcul de grille,
 * identique en cout a l'ancien comportement.
 *
 * Chemin direct bloque : suit un chemin en cases calcule par A* sur toute
 * la carte, jamais recalcule tant qu'il reste valide (voir `e.path`) — ni a
 * chaque tick ni a chaque sous-passe, seulement quand il est absent, epuise,
 * ou que la cible a change de case depuis le dernier calcul. Contrairement a
 * l'evitement reactif, un chemin en grille ne peut pas se retrouver "dans
 * une impasse" au milieu d'un bosquet : A* a une vue complete du plateau.
 */
/** Renvoie false quand A* ne trouve AUCUNE route vers la cible
 *  (plateau deconnecte) — utilise pour faire echouer une attaque ciblee. Le
 *  deplacement de repli de ce cas reste celui d'avant. `leash` (poursuite
 *  autonome, 2026-12-05) : une route NOUVELLE dont un point s'eloigne de la
 *  cible au-dela de `leash.range` (l'aggro : le ciblage lacherait la cible en
 *  chemin) est refusee avant tout pas : `rejected` vrai, false renvoye, aucun
 *  deplacement. */
function pursueTargetWithPathfinding(e: Entity, target: Entity, obstacles: ObstacleDef[], grid: PathGrid, subDt: number, bodyClearance: number, route?: { x: number; z: number }, reactive = true, leash?: { range: number; rejected: boolean }): boolean {
  // Piece de mur V2 (2026-11-02) : on vise le point du mur le plus proche, du
  // cote de l'unite, au contact. Viser son centre (case bloquee par la ligne)
  // laissait A* choisir une case libre quelconque, parfois de l'autre cote.
  const aim = target.wall ? wallApproachPoint(e, target.wall, target.footprintObstacle?.line?.halfWidth ?? 0) : target;
  // target.footprintObstacle (2026-08-16) : meme correctif que combatSystem —
  // un batiment cible ne doit jamais se declarer bloquant envers lui-meme.
  if (findBlockingObstacle(e.x, e.z, aim.x, aim.z, obstacles, target.footprintObstacle) === null && !bodyPathNearTerrainCliff(e.x, e.z, aim.x, aim.z, bodyClearance, obstacles) && !bodyPathNearStructure(e.x, e.z, aim.x, aim.z, bodyClearance, obstacles, target.footprintObstacle)) {
    e.path = null;
    moveStraightTowards(e, aim.x, aim.z, subDt);
    return true;
  }

  // But de la route : la case de route d'un point de travail garde, sinon le point
  // vise. Au plus une recherche par PATH_SEARCH_COOLDOWN (G49) : avant, un but sans
  // route relancait A* a chaque sous-pas (150 fois par seconde pour une seule unite).
  const routeX = route?.x ?? aim.x;
  const routeZ = route?.z ?? aim.z;
  const goalTileX = Math.floor(routeX + grid.halfW);
  const goalTileZ = Math.floor(routeZ + grid.halfH);
  const stale = e.pathGoalTileX !== goalTileX || e.pathGoalTileZ !== goalTileZ;
  let noRoute = false;

  if ((!e.path || e.path.length === 0 || stale || cachedPathBlocked(e, grid)) && mayRepath(e)) {
    e.path = routedPath(e, grid, obstacles, routeX, routeZ);
    // Batiment pose librement (G48) : la case libre la plus proche peut etre une
    // poche fermee par ses voisins ; on vise la plus proche case reliee.
    if (e.path === null && target.footprintObstacle?.footprint) {
      const stand = nearestReachableTile(grid, e.x, e.z, aim.x, aim.z, SITE_STAND_SEARCH_RADIUS);
      if (stand) e.path = routedPath(e, grid, obstacles, stand.x, stand.z);
    }
    e.pathGoalTileX = goalTileX;
    e.pathGoalTileZ = goalTileZ;
    noRoute = e.path === null;
    // Detour qui sortirait de l'aggro de la cible (meme mesure que le ciblage, targetDistance) : refuse.
    if (leash && e.path && e.path.some((p) => targetDistance(p.x, p.z, target) > leash.range)) {
      e.path = null;
      e.steerX = null;
      e.steerZ = null;
      leash.rejected = true;
      return false;
    }
  }

  // Deja sur la bonne case, et seule la marge de corps ecartait la ligne droite
  // (G48 : un batiment voisin, pose tout pres) : approche finale directe, comme
  // un chemin epuise. L'evitement reactif oscillerait ici sans jamais arriver.
  if (e.path?.length === 0 && findBlockingObstacle(e.x, e.z, aim.x, aim.z, obstacles, target.footprintObstacle) === null) {
    moveStraightTowards(e, aim.x, aim.z, subDt);
    return true;
  }

  if (!e.path || e.path.length === 0) {
    // Aucune route trouvee (cas degrade rarissime, ex. cible totalement
    // enfermee) : repli sur l'ancien evitement reactif plutot que de ne rien
    // faire — moins bon qu'un vrai chemin, mais jamais pire qu'avant.
    // `[]` (deja sur la case de la cible) n'est pas une absence de route, pas
    // plus qu'une recherche simplement differee.
    // `reactive` faux (unite a distance, pursueRanged) : elle attend sur place, sans pousser contre l'obstacle.
    if (reactive) pursueTowards(e, aim.x, aim.z, obstacles, subDt);
    return !noRoute;
  }

  let next = e.path[0]!;
  if (waypointReached(e, next, e.path[1])) {
    e.path.shift();
    if (e.path.length === 0) {
      moveStraightTowards(e, aim.x, aim.z, subDt);
      return true;
    }
    next = e.path[0]!;
  }

  moveStraightTowards(e, next.x, next.z, subDt);
  return true;
}

/** Point de tir tenu pour atteint a cette distance (cases) : un sous-pas parcourt ~0,013 case. */
const FIRING_STAND_REACHED = 0.12;
/** Avancees (cases) essayees depuis le centre d'une case libre vers la cible, dans l'ordre. */
const FIRING_STAND_ADVANCE = [0.3, 0.6, 0.9];
/** Trajet vers un point de tir abandonne quand l'unite a bouge de moins de STALL_PROGRESS cases en
 *  STALL_SECONDS : plus court que STUCK_DURATION, pour finir par un arret propre plutot que par un degagement. */
const FIRING_STAND_STALL_SECONDS = 0.4;
const FIRING_STAND_STALL_PROGRESS = 0.05;

/** L'attaque a distance de `e` serait permise depuis (x, z), avec la marge de portee d'un point de tir :
 *  Boule de feu entre ses deux portees ; tir de base a portee, ligne degagee. Memes tests que le combat. */
function canFireFrom(e: Entity, blast: AreaBlastAbility | undefined, x: number, z: number, target: Entity, world: ObstacleDef[]): boolean {
  if (blast) {
    const d = Math.hypot(target.x - x, target.z - z);
    return d >= blast.minRangeTiles + FIRING_STAND_RANGE_MARGIN && d <= blast.maxRangeTiles - FIRING_STAND_RANGE_MARGIN;
  }
  if (targetDistance(x, z, target) > e.stats.attackRange + target.stats.radius - FIRING_STAND_RANGE_MARGIN) return false;
  return shotBlocker(x, z, target, world) === null;
}

/**
 * Point de tir (2026-11-20, KI-87) : centre de la case libre la plus proche de l'unite (a vol d'oiseau),
 * reliee a pied a sa position, d'ou son attaque a distance est permise (canFireFrom). Recherche BORNEE au
 * carre de cases qui couvre la portee autour de la cible (au plus ~17 x 17), sans A* : la liaison se lit
 * dans les regions de la grille, deja en cache. Deterministe : parcours fixe, egalite au premier trouve.
 * Null : aucune case ne convient.
 */
function findFiringStand(e: Entity, blast: AreaBlastAbility | undefined, target: Entity, grid: PathGrid, obstacles: ObstacleDef[], world: ObstacleDef[]): { x: number; z: number } | null {
  const from = freeTileNear(grid, obstacles, e.x, e.z);
  if (!from) return null;
  const reach = Math.ceil(blast ? blast.maxRangeTiles : e.stats.attackRange + target.stats.radius) + 1;
  // Piece de mur : la portee se mesure a sa ligne, la recherche couvre donc sa demi-longueur en plus.
  const extra = target.wall ? Math.ceil(Math.hypot(target.wall.bx - target.wall.ax, target.wall.bz - target.wall.az) / 2) : 0;
  const span = reach + (blast ? 0 : extra);
  const c = tileAt(grid, target.x, target.z);
  let best: { x: number; z: number } | null = null;
  let bestD = Infinity;
  const consider = (x: number, z: number): void => {
    const d = Math.hypot(x - e.x, z - e.z);
    if (d >= bestD || !canFireFrom(e, blast, x, z, target, world)) return;
    best = { x, z };
    bestD = d;
  };
  for (let tz = Math.max(0, c.z - span); tz <= Math.min(grid.height - 1, c.z + span); tz++) {
    for (let tx = Math.max(0, c.x - span); tx <= Math.min(grid.width - 1, c.x + span); tx++) {
      const x = tileToWorldX(grid, tx);
      const z = tileToWorldZ(grid, tz);
      if (isTileBlockedAt(grid, x, z) || !sameWalkRegion(grid, from.x, from.z, x, z)) continue;
      consider(x, z);
      // Entre le centre de la case et la cible, tant que le corps tient : la case voisine d'une palissade
      // ou d'un batiment est fermee a la navigation, mais l'unite peut s'avancer jusqu'a leur bord.
      const dx = target.x - x;
      const dz = target.z - z;
      const len = Math.hypot(dx, dz);
      for (const step of FIRING_STAND_ADVANCE) {
        if (step >= len) break;
        const px = x + (dx / len) * step;
        const pz = z + (dz / len) * step;
        if (!bodyFitsAt(px, pz, e.stats.radius, obstacles)) break;
        consider(px, pz);
      }
    }
  }
  return best;
}

/** La ligne droite jusqu'au point vise est libre pour le CORPS de l'unite : le test qui ouvre la marche
 *  directe dans pursueTargetWithPathfinding. */
function straightPathClear(e: Entity, aim: { x: number; z: number }, target: Entity, obstacles: ObstacleDef[], bodyClearance: number): boolean {
  return findBlockingObstacle(e.x, e.z, aim.x, aim.z, obstacles, target.footprintObstacle) === null && !bodyPathNearTerrainCliff(e.x, e.z, aim.x, aim.z, bodyClearance, obstacles) && !bodyPathNearStructure(e.x, e.z, aim.x, aim.z, bodyClearance, obstacles, target.footprintObstacle);
}

function holdPosition(e: Entity): void {
  e.path = null;
  e.steerX = null;
  e.steerZ = null;
  navOf(e).fireHold = true;
}

/** Ecarte la cible `id` de la poursuite automatique de `e` (Entity.unreachableTargets). */
function setTargetAside(e: Entity, id: number): void {
  const known = e.unreachableTargets.find((u) => u.id === id);
  if (known) {
    known.timer = RANGED_TARGET_RETRY_SECONDS;
    return;
  }
  if (e.unreachableTargets.length >= UNREACHABLE_TARGETS_MAX) e.unreachableTargets.shift();
  e.unreachableTargets.push({ id, timer: RANGED_TARGET_RETRY_SECONDS });
}

/**
 * Poursuite d'une cible par une unite A DISTANCE qui ne peut pas attaquer d'ou elle est (2026-11-20, KI-87).
 * Renvoie false quand ni route ni point de tir n'existent : l'unite tient alors sa position (aucune poussee
 * contre l'obstacle, aucun degagement) et l'appelant applique l'echec (attaque ciblee : ordre en echec ;
 * poursuite autonome : cible ecartee RANGED_TARGET_RETRY_SECONDS).
 *
 *  1. Trop loin, ou assez pres avec la voie libre jusqu'a la cible (Mage sous sa portee minimale : il finit
 *     l'approche jusqu'au contact du baton, comme avant) : poursuite habituelle, par A* s'il le faut.
 *  2. Assez pres mais attaque impossible et voie coupee (tir coupe par un batiment ; Mage sous sa portee
 *     minimale derriere une palissade), ou aucune route vers la cible (camp ferme) : point de tir
 *     (findFiringStand), puis trajet habituel jusqu'a lui. L'unite s'arrete des qu'elle peut attaquer.
 *  3. Aucun point de tir : assez pres et route existante, approche de la cible comme avant ; sinon echec.
 *
 * Cout : au plus une recherche de point de tir par PATH_SEARCH_COOLDOWN et par unite, et une seule par
 * RANGED_TARGET_RETRY_SECONDS tant que rien ne change apres un echec.
 */
function pursueRanged(e: Entity, target: Entity, blast: AreaBlastAbility | undefined, world: ObstacleDef[], obstacles: ObstacleDef[], grid: PathGrid, subDt: number, bodyClearance: number): boolean {
  const st = navOf(e);
  st.fireHold = false;
  const tile = tileAt(grid, target.x, target.z);
  let f = st.fire;
  if (f && (f.targetId !== target.id || f.obstacles !== obstacles || f.tileX !== tile.x || f.tileZ !== tile.z)) f = st.fire = null;
  if (f && f.failed > 0) {
    holdPosition(e);
    return false;
  }
  const fresh = (noRoute: boolean): FireState => ({ targetId: target.id, obstacles, tileX: tile.x, tileZ: tile.z, noRoute, stand: undefined, failed: 0, refX: e.x, refZ: e.z, stall: 0 });

  const aim = target.wall ? wallApproachPoint(e, target.wall, target.footprintObstacle?.line?.halfWidth ?? 0) : target;
  const within = targetDistance(e.x, e.z, target) <= engagementStopDistance(e, target);
  // Un point de tir deja choisi est garde jusqu'au bout : y aller peut faire sortir un instant de la portee.
  if (!f?.noRoute && !f?.stand && !(within && !straightPathClear(e, aim, target, obstacles, bodyClearance))) {
    if (pursueTargetWithPathfinding(e, target, obstacles, grid, subDt, bodyClearance, undefined, false)) return true;
    // Aucune route : point de tir au sous-pas suivant.
    st.fire = fresh(true);
    return true;
  }

  if (!f) f = st.fire = fresh(false);
  if (f.stand === undefined) {
    if (st.fireWait > 0) {
      holdPosition(e);
      return true;
    }
    st.fireWait = PATH_SEARCH_COOLDOWN;
    f.stand = findFiringStand(e, blast, target, grid, obstacles, world);
    f.refX = e.x;
    f.refZ = e.z;
    f.stall = 0;
    e.path = null;
  }
  if (f.stand) {
    const left = Math.hypot(f.stand.x - e.x, f.stand.z - e.z);
    let stalled = false;
    f.stall += subDt;
    if (f.stall >= FIRING_STAND_STALL_SECONDS) {
      stalled = Math.hypot(e.x - f.refX, e.z - f.refZ) < FIRING_STAND_STALL_PROGRESS;
      f.refX = e.x;
      f.refZ = e.z;
      f.stall = 0;
    }
    if (left >= FIRING_STAND_REACHED && !stalled) {
      e.fireStand = f.stand;
      const point = { x: f.stand.x, z: f.stand.z, footprintObstacle: null, wall: null } as unknown as Entity;
      if (pursueTargetWithPathfinding(e, point, obstacles, grid, subDt, bodyClearance, undefined, false)) return true;
    }
    // Arrivee sans pouvoir attaquer (la cible a bouge dans sa case), point sans route ou sans progres : echec.
  } else if (within && !f.noRoute) {
    if (pursueTargetWithPathfinding(e, target, obstacles, grid, subDt, bodyClearance, undefined, false)) return true;
    f.noRoute = true;
  }
  f.failed = RANGED_TARGET_RETRY_SECONDS;
  f.stand = undefined;
  st.fireWait = Math.max(st.fireWait, FIRING_STAND_FAIL_WAIT);
  e.fireStand = null;
  holdPosition(e);
  return false;
}

/** Marche provisoire en ligne droite (KI-82) : longueur (cases) du troncon verifie devant l'unite. Elle
 *  parcourt au plus ~0,6 case pendant l'attente d'une recherche (PATH_SEARCH_COOLDOWN). */
const PROVISIONAL_STRAIGHT_PROBE = 1.5;
/** Un chemin abandonne n'est repris que si son prochain point est encore a cette distance (cases) au plus. */
const DROPPED_PATH_RESUME_DIST = 1.5;

/**
 * Ordre de deplacement manuel (sim/orders.ts) : meme logique que la poursuite
 * d'une cible (pursueTargetWithPathfinding), avec un point fixe a la place de
 * la cible. Ligne droite si elle est degagee, sinon chemin A* calcule une
 * fois et suivi point par point. Arrivee : centre de l'unite a moins de son
 * propre rayon de la destination (au moins PATH_WAYPOINT_REACHED_DIST) — la
 * separation et les collisions empechent souvent d'atteindre le point exact.
 * Aucune route : l'unite passe directement en Garde (echec signale).
 */
function followMoveOrder(
  e: Entity,
  order: Extract<UnitOrder, { type: 'move' }>,
  obstacles: ObstacleDef[],
  grid: PathGrid,
  subDt: number,
  orderEvents: OrderEndEvent[],
  bodyClearance: number,
): void {
  const remaining = Math.hypot(order.x - e.x, order.z - e.z);
  if (order.exact) {
    // Arrivee au point pres : le dernier pas pose l'unite sur sa destination
    // au lieu de s'arreter a la tolerance du rayon (ou d'osciller autour).
    if (remaining <= e.stats.moveSpeed * subDt) {
      e.x = order.x;
      e.z = order.z;
      finishOrder(e, orderEvents, 'completed', 'arrived');
      return;
    }
  } else if (remaining <= Math.max(PATH_WAYPOINT_REACHED_DIST, e.stats.radius)) {
    finishOrder(e, orderEvents, 'completed', 'arrived');
    return;
  }

  // Deplacement commun (KI-82) : allure du groupe ; sinon vitesse propre.
  const nav = navOf(e);
  const pace = nav.pace;
  const speed = pace !== null && pace.order === order ? pace.speed : e.stats.moveSpeed;
  const lineClear = (x: number, z: number): boolean => findBlockingObstacle(e.x, e.z, x, z, obstacles) === null && !bodyPathNearTerrainCliff(e.x, e.z, x, z, bodyClearance, obstacles) && !bodyPathNearStructure(e.x, e.z, x, z, bodyClearance, obstacles);

  if (lineClear(order.x, order.z)) {
    if (e.path !== null && e.path.length > 0) nav.dropped = e.path;
    e.path = null;
    e.routeCarry = null;
    nav.straight = order;
    moveStraightTowards(e, order.x, order.z, subDt, speed);
    return;
  }

  const goalTileX = Math.floor(order.x + grid.halfW);
  const goalTileZ = Math.floor(order.z + grid.halfH);
  if (e.path === null || e.pathGoalTileX !== goalTileX || e.pathGoalTileZ !== goalTileZ || cachedPathBlocked(e, grid)) {
    if (mayRepath(e)) {
      e.routeCarry = null;
      nav.straight = null;
      nav.dropped = null;
      e.path = routedPath(e, grid, obstacles, order.x, order.z);
      e.pathGoalTileX = goalTileX;
      e.pathGoalTileZ = goalTileZ;
      if (e.path === null) {
        finishOrder(e, orderEvents, 'failed', 'unreachable');
        return;
      }
    } else {
      // Recherche differee (delai de l'unite, limite du pas). Avant le 2026-11-19, une unite sans chemin
      // attendait sur place : 33 a 200 ms d'arret a chaque ordre repete et chaque fois que sa ligne droite se
      // refermait (KI-82). La marche continue desormais tant qu'une route PRATICABLE existe :
      //  - ordre remplace par un autre dans la meme direction (routeCarry) : chemin de l'ordre precedent, suivi
      //    seulement si aucune de ses cases n'est devenue bloquee (batiment pose, porte verrouillee) ;
      //  - unite qui marchait en ligne droite vers cette destination (ou celle de l'ordre precedent) : meme
      //    direction, tant que le troncon devant elle (PROVISIONAL_STRAIGHT_PROBE) reste degage ;
      //  - ligne droite refermee juste apres s'etre degagee (unite qui longe un arbre) : le chemin qu'elle
      //    venait d'abandonner est repris tel quel, si son prochain point est encore tout proche ;
      //  - sinon elle attend sa recherche, comme avant (premier ordre, autre direction).
      const carry = e.routeCarry !== null && e.routeCarry.order === order ? e.routeCarry : null;
      if (e.path === null && nav.dropped !== null) {
        const first = nav.dropped[0];
        if (first && (carry !== null || (e.pathGoalTileX === goalTileX && e.pathGoalTileZ === goalTileZ)) && Math.hypot(first.x - e.x, first.z - e.z) <= DROPPED_PATH_RESUME_DIST) {
          e.path = nav.dropped;
          if (cachedPathBlocked(e, grid)) e.path = null;
        }
        nav.dropped = null;
      }
      if (carry !== null) {
        if (e.path !== null && cachedPathBlocked(e, grid)) e.path = null;
        if (e.path !== null && e.path.length > 0 && waypointReached(e, e.path[0]!, e.path[1])) e.path.shift();
        if (e.path !== null && e.path.length > 0) {
          moveStraightTowards(e, e.path[0]!.x, e.path[0]!.z, subDt, speed);
          return;
        }
        e.path = null;
      }
      if (e.path === null) {
        const aim = carry ?? order;
        const d = Math.hypot(aim.x - e.x, aim.z - e.z);
        if (nav.straight !== null && nav.straight.x === aim.x && nav.straight.z === aim.z && d > e.stats.radius) {
          const t = Math.min(1, PROVISIONAL_STRAIGHT_PROBE / d);
          if (lineClear(e.x + (aim.x - e.x) * t, e.z + (aim.z - e.z) * t)) moveStraightTowards(e, aim.x, aim.z, subDt, speed);
        }
        return;
      }
    }
  } else e.routeCarry = null;

  // Chemin epuise : approche finale en ligne droite (la destination peut se
  // trouver dans un obstacle : le watchdog de navigation l'arrete alors).
  if (e.path.length === 0) {
    moveStraightTowards(e, order.x, order.z, subDt, speed);
    return;
  }

  let next = e.path[0]!;
  if (waypointReached(e, next, e.path[1])) {
    e.path.shift();
    if (e.path.length === 0) {
      moveStraightTowards(e, order.x, order.z, subDt, speed);
      return;
    }
    next = e.path[0]!;
  }
  moveStraightTowards(e, next.x, next.z, subDt, speed);
}

/**
 * Calcule le chemin de repli de la marche neutre (2026-08-16, voir
 * NEUTRAL_STUCK_CHECK_DURATION) : loin dans la direction d'avance de
 * l'equipe (au-dela meme du bord oppose du plateau), meme X qu'au moment du
 * declenchement — n'importe quel point stable "loin devant" convient, A* se
 * charge de trouver une vraie route jusque-la. Pas besoin de borner farZ aux
 * limites exactes du plateau : worldToTileZ (pathfinding.ts) clampe deja
 * toute coordonnee hors limites sur la case valide la plus proche.
 */
function computeNeutralFallbackPath(e: Entity, grid: PathGrid): { x: number; z: number }[] | null {
  const farZ = forwardDir(e.team) * grid.halfH * 2;
  return findPath(grid, e.x, e.z, e.x, farZ);
}

/** Point d'approche d'une piece de mur V2 : le point de sa ligne le plus
 *  proche de l'unite, garde a l'ecart des extremites (jonctions avec les
 *  segments voisins, ou le corps toucherait aussi le voisin), decale vers
 *  l'unite de la demi-epaisseur plus son rayon : corps au contact, de son
 *  cote du mur. */
function wallApproachPoint(e: Entity, w: { ax: number; az: number; bx: number; bz: number }, halfWidth: number): { x: number; z: number } {
  const dx = w.bx - w.ax;
  const dz = w.bz - w.az;
  const len = Math.hypot(dx, dz) || 1;
  const off = halfWidth + e.stats.radius + 0.05;
  const margin = Math.min(0.5, off / len);
  const t = Math.max(margin, Math.min(1 - margin, closestOnSegment(e.x, e.z, w).t));
  const cx = w.ax + dx * t;
  const cz = w.az + dz * t;
  // Cote de l'unite (normale du segment orientee vers elle).
  let nx = -dz / len;
  let nz = dx / len;
  if ((e.x - cx) * nx + (e.z - cz) * nz < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { x: cx + nx * off, z: cz + nz * off };
}

/**
 * Chemin A* de l'unite vers (toX, toZ). Une unite collee a une palissade
 * (mur V2) peut se tenir sur une case BLOQUEE par la ligne centrale du mur
 * (sim/pathfinding.ts) : partir de cette case laisserait A* la faire sortir
 * du mauvais cote, a travers le mur. Le depart est alors la case libre
 * voisine la plus proche atteignable en ligne droite (meme cote), ajoutee en
 * tete du chemin. Case libre (cas general) : findPath tel quel. La marge de
 * navigation d'un batiment pose librement (G48) peut bloquer plusieurs rangees
 * autour de l'unite : l'anneau de recherche s'elargit alors (sim/workStand.ts).
 */
/** Rayon de recherche (cases) d'un point d'approche relie autour d'un batiment. */
const SITE_STAND_SEARCH_RADIUS = 6;

function findPathFrom(e: Entity, grid: PathGrid, obstacles: ObstacleDef[], toX: number, toZ: number): { x: number; z: number }[] | null {
  if (!isTileBlockedAt(grid, e.x, e.z)) return findPath(grid, e.x, e.z, toX, toZ);
  const start = freeTileNear(grid, obstacles, e.x, e.z);
  if (!start) return findPath(grid, e.x, e.z, toX, toZ);
  const path = findPath(grid, start.x, start.z, toX, toZ);
  return path ? [start, ...path] : null;
}

/**
 * Marche vers le camp (2026-11-02) : ligne droite si elle est degagee sur le
 * TERRAIN (les batiments ne comptent pas : l'unite attaque ce qu'elle trouve
 * en arrivant), sinon chemin A* vers le but, calcule une fois et suivi point
 * par point ; recalcule s'il est absent, si le but a change de case ou si
 * son prochain point est devenu bloque. Aucun chemin : diagnostic (une fois
 * par unite), evitement local en attendant, nouvel essai apres
 * MARCH_RETRY_SECONDS.
 */
function marchToGoal(e: Entity, march: MarchContext, obstacles: ObstacleDef[], grid: PathGrid, subDt: number): void {
  const goal = march.goal;
  if (findBlockingObstacle(e.x, e.z, goal.x, goal.z, obstacles) === null && !bodyPathNearTerrainCliff(e.x, e.z, goal.x, goal.z, e.stats.radius, obstacles)) {
    e.path = null;
    moveStraightTowards(e, goal.x, goal.z, subDt);
    return;
  }
  const goalTileX = Math.floor(goal.x + grid.halfW);
  const goalTileZ = Math.floor(goal.z + grid.halfH);
  const retry = marchRetry.get(e) ?? 0;
  const needed = e.path === null || e.pathGoalTileX !== goalTileX || e.pathGoalTileZ !== goalTileZ || cachedPathBlocked(e, grid);
  if (needed && retry <= 0 && mayRepath(e)) {
    e.path = routedPath(e, grid, obstacles, goal.x, goal.z);
    e.pathGoalTileX = goalTileX;
    e.pathGoalTileZ = goalTileZ;
    if (e.path === null) {
      marchRetry.set(e, MARCH_RETRY_SECONDS);
      if (!marchFailureReported.has(e)) {
        marchFailureReported.add(e);
        march.failures.push({ entityId: e.id, unitId: e.unitId, x: e.x, z: e.z });
      }
    } else marchFailureReported.delete(e);
  } else if (retry > 0) marchRetry.set(e, retry - subDt);

  if (e.path === null) {
    pursueTowards(e, goal.x, goal.z, obstacles, subDt);
    return;
  }
  if (e.path.length === 0) {
    moveStraightTowards(e, goal.x, goal.z, subDt);
    return;
  }
  let next = e.path[0]!;
  if (waypointReached(e, next, e.path[1])) {
    e.path.shift();
    if (e.path.length === 0) {
      moveStraightTowards(e, goal.x, goal.z, subDt);
      return;
    }
    next = e.path[0]!;
  }
  moveStraightTowards(e, next.x, next.z, subDt);
}

/**
 * Marche neutre (aucune cible verrouillee) : par defaut, evitement reactif
 * local INCHANGE (sonde quelques cases devant, voir pursueTowards juste
 * en dessous) — cas majoritaire (decor clairseme), cout identique a avant.
 *
 * Si updateStuckState a detecte un blocage prolonge (aucun progres reel en Z
 * depuis NEUTRAL_STUCK_CHECK_DURATION — typiquement une muraille ou un bord
 * de carte que l'evitement local ne peut pas contourner faute de vue
 * d'ensemble) et pose un chemin de repli dans `e.path`, le suit plutot —
 * meme logique de consommation de points de cheminement que
 * pursueTargetWithPathfinding. Une fois epuise, redevient une marche neutre
 * normale (la fenetre de mesure repart de zero au prochain tick).
 */
function pursueNeutralWithPathfinding(e: Entity, obstacles: ObstacleDef[], subDt: number): void {
  if (e.path && e.path.length > 0) {
    let next = e.path[0]!;
    if (waypointReached(e, next, e.path[1])) {
      e.path.shift();
      if (e.path.length === 0) {
        const probeZ = e.z + forwardDir(e.team) * OBSTACLE_LOOKAHEAD;
        pursueTowards(e, e.x, probeZ, obstacles, subDt);
        return;
      }
      next = e.path[0]!;
    }
    moveStraightTowards(e, next.x, next.z, subDt);
    return;
  }

  const probeZ = e.z + forwardDir(e.team) * OBSTACLE_LOOKAHEAD;
  pursueTowards(e, e.x, probeZ, obstacles, subDt);
}

/**
 * Avance vers (aimX, aimZ) en contournant tout obstacle sur le chemin —
 * evitement reactif LOCAL (pas de vue d'ensemble du plateau), utilise
 * desormais par defaut pour la MARCHE NEUTRE (aucune cible verrouillee,
 * "aimX, aimZ" est un point sonde quelques cases devant, pas une vraie
 * destination) et comme repli si pursueTargetWithPathfinding ne trouve
 * aucune route. Pour la poursuite d'une cible verrouillee normale, voir
 * pursueTargetWithPathfinding ci-dessus (pathfinding en grille complet).
 *
 * Le coin choisi reste fixe tant qu'il n'est pas atteint et que le chemin
 * direct reste bloque : sans cette memoire, deux coins aussi bons l'un que
 * l'autre peuvent alterner d'un tick a l'autre au moindre micro-mouvement, ce
 * qui fait trembler l'unite sur place au lieu de la faire avancer.
 */
function pursueTowards(e: Entity, aimX: number, aimZ: number, obstacles: ObstacleDef[], subDt: number): void {
  const reachedSteer = e.steerX !== null && Math.hypot(e.steerX - e.x, e.steerZ! - e.z) < 0.15;
  if (e.steerX === null || reachedSteer) {
    const steer = findSteeringPoint(e, aimX, aimZ, obstacles);
    e.steerX = steer?.x ?? null;
    e.steerZ = steer?.z ?? null;
  } else if (findSteeringPoint(e, aimX, aimZ, obstacles) === null) {
    // Toujours en route vers l'ancien coin, mais le chemin direct vient de se
    // degager (la cible a bouge, ou l'unite a suffisamment contourne) : plus
    // la peine de finir le detour.
    e.steerX = null;
    e.steerZ = null;
  }

  const finalX = e.steerX ?? aimX;
  const finalZ = e.steerZ ?? aimZ;
  const dx = finalX - e.x;
  const dz = finalZ - e.z;
  const d = Math.hypot(dx, dz);

  if (d > 1e-4) {
    e.x += (dx / d) * e.stats.moveSpeed * subDt;
    e.z += (dz / d) * e.stats.moveSpeed * subDt;
  }
}

/**
 * Si le segment unite -> cible traverse un obstacle, renvoie le coin (parmi
 * ceux de TOUS les obstacles qui bloquent le trajet, pas seulement le
 * premier) qui minimise le detour total (unite -> coin -> cible). Renvoie
 * null si la voie est libre : dans ce cas l'appelant vise la cible directement.
 *
 * Raisonner sur un seul obstacle a la fois etait le bug : quand deux
 * obstacles sont proches (un arbre a cote du gros rocher, par exemple), le
 * meilleur coin pour contourner LE ROCHER seul peut tres bien tomber en
 * plein dans la zone de l'ARBRE, sans que rien ne le detecte — l'unite
 * hesite alors entre les deux, ou reste collee entre les deux, incapable de
 * choisir une route qui les evite vraiment tous les deux.
 *
 * Seuls les coins d'ou la cible est directement visible SANS retraverser
 * AUCUN des obstacles (pas juste celui dont le coin est issu) sont retenus.
 * Sans ce filtre, quand la cible est a peu pres alignee derriere l'obstacle,
 * les deux distances totales (unite -> coin -> cible) sont presque egales
 * des deux cotes, et le "meilleur" coin peut tres bien etre celui qui oblige
 * a retraverser un obstacle pour rejoindre la cible — l'unite s'y rend, se
 * retrouve encore bloquee, et reste collee pres de ce coin au lieu de
 * vraiment contourner.
 *
 * Le test de visibilite se fait contre l'emprise RELLE de l'obstacle (a peine
 * retrecie, VISIBILITY_MARGIN), jamais contre l'emprise elargie de la marge
 * d'evitement : une cible peut tres bien se battre a l'arret tout pres d'un
 * obstacle (dans sa marge d'evitement, donc), auquel cas tester contre
 * l'emprise elargie la ferait apparaitre "a l'interieur du bloc" depuis
 * n'importe quel coin, rejetant TOUS les coins comme non valides — l'unite
 * retombe alors sur le repli "coin le plus proche", qui change au moindre
 * micro-mouvement et fait boucler l'unite indefiniment sans jamais se
 * rapprocher (observe en test : une unite tournant sans fin pres d'un allie
 * qui combat juste a cote du rocher). L'emprise reelle (a peine retrecie pour
 * ignorer le contact de bord : un coin est par definition sur la frontiere de
 * sa propre boite, donc tester "le segment coin -> cible traverse-t-il cette
 * meme boite" y detecte toujours une intersection au tout premier instant
 * (t=0) sans la retrecir un peu) ne souffre pas de ce probleme.
 *
 * Les coins eux-memes sont places a radius + OBSTACLE_AVOIDANCE_MARGIN, pas
 * juste radius : exactement au bord de collision physique
 * (resolveObstacleCollisions clampe aussi a radius), le coin vise et le point
 * ou la collision repousse l'unite coincident, et les deux systemes entrent
 * en resonance — l'unite "atteint" le coin, recalcule, se fait immediatement
 * recoller au meme endroit par la collision, et boucle indefiniment sans
 * jamais deborder assez pour que la ligne vers la cible se degage vraiment.
 * La meme marge genereuse sert aussi a DECIDER de contourner (pas seulement a
 * placer le coin) : un declenchement pile au ras de l'obstacle se lit comme
 * "elle fonce dedans puis se corrige au dernier moment", pas comme un vrai
 * contournement.
 */
function findSteeringPoint(
  e: Entity,
  targetX: number,
  targetZ: number,
  obstacles: ObstacleDef[],
): { x: number; z: number } | null {
  const dx = targetX - e.x;
  const dz = targetZ - e.z;
  const clearance = e.stats.radius + OBSTACLE_AVOIDANCE_MARGIN;

  // Bornes brutes en cache (voir geometry.ts) : seul "blockedBoxes"
  // (l'emprise elargie de la marge d'evitement, qui depend du rayon de
  // CETTE entite) doit vraiment etre recalcule a chaque appel.
  const rawBoxes = getObstacleBoundsList(obstacles);
  // Grand monde (2026-11-18) : seuls les obstacles proches du segment (elargi de la marge) peuvent le
  // bloquer (geometry.ts boundsNearSegment depuis le 2026-11-19, boundsInBox avant ; ordre de la liste
  // conserve : memes coins, meme choix).
  const near = boundsNearSegment(rawBoxes, e.x, e.z, targetX, targetZ, clearance);
  const grow = (bounds: { minX: number; maxX: number; minZ: number; maxZ: number }) => ({
    minX: bounds.minX - clearance,
    maxX: bounds.maxX + clearance,
    minZ: bounds.minZ - clearance,
    maxZ: bounds.maxZ + clearance,
  });
  const blockedBoxes = near ? new Map(near.map((i) => [i, grow(rawBoxes[i]!)])) : new Map(rawBoxes.map((bounds, i) => [i, grow(bounds)]));

  const blockingIndexes = [...blockedBoxes]
    .map(([i, box]) => (segmentIntersectsBox(e.x, e.z, dx, dz, box) !== null ? i : -1))
    .filter((i) => i !== -1);

  if (blockingIndexes.length === 0) return null;

  // Coins de TOUS les obstacles bloquants : la meilleure route peut passer
  // par le coin de n'importe lequel d'entre eux, pas forcement le premier trouve.
  const corners: { x: number; z: number }[] = [];
  for (const i of blockingIndexes) {
    const b = blockedBoxes.get(i)!;
    corners.push({ x: b.minX, z: b.minZ }, { x: b.minX, z: b.maxZ }, { x: b.maxX, z: b.minZ }, { x: b.maxX, z: b.maxZ });
  }

  // Un coin n'est valide que si la cible EST l'unite elle-meme peuvent
  // toutes deux l'atteindre en ligne droite sans retraverser AUCUN obstacle
  // du plateau (pas juste celui d'origine). Le test "coin -> cible" seul
  // suffisait pour un decor clairseme (les rochers/arbres du plateau
  // d'origine, isoles les uns des autres) : avec un decor DENSE (bosquets de
  // plusieurs arbres 1x1 quasi adjacents, voir carte "vague1-20", 2026-08-10)
  // le meilleur coin au sens de la distance pouvait tres bien n'etre
  // atteignable QUE depuis l'autre cote d'un arbre voisin — l'unite visait
  // alors un point qu'elle ne pouvait pas rejoindre en ligne droite, se
  // heurtait a cet arbre voisin, se faisait repousser par
  // resolveObstacleCollisions, et recalculait le meme coin inatteignable au
  // tick suivant : blocage apparent au milieu d'un bosquet. Le test
  // symetrique "unite -> coin" corrige ce cas sans rien changer au
  // comportement deja valide sur un decor clairseme (un coin proche y est
  // presque toujours directement atteignable de toute facon).
  // Bornes retrecies en cache (voir geometry.ts, getShrunkObstacleBoundsList,
  // 2026-08-13) : cette fonction tourne par couple (coin candidat x obstacle
  // du plateau), potentiellement jusqu'a plusieurs milliers de fois PAR
  // APPEL sur une carte dense — calculer "shrunk" une seule fois par
  // reference de tableau plutot qu'a chaque paire elimine une source
  // massive d'allocations ephemeres (meme motif que le correctif du
  // 2026-08-10 sur obstacleBounds/resolveObstacleCollisions).
  const allShrunk = getShrunkObstacleBoundsList(obstacles);
  let qMinX = Math.min(e.x, targetX), qMaxX = Math.max(e.x, targetX), qMinZ = Math.min(e.z, targetZ), qMaxZ = Math.max(e.z, targetZ);
  for (const c of corners) { qMinX = Math.min(qMinX, c.x); qMaxX = Math.max(qMaxX, c.x); qMinZ = Math.min(qMinZ, c.z); qMaxZ = Math.max(qMaxZ, c.z); }
  const nearShrunk = boundsInBox(allShrunk, qMinX, qMinZ, qMaxX, qMaxZ);
  const shrunkBoxes = nearShrunk ? nearShrunk.map((i) => allShrunk[i]!) : allShrunk;
  const validExits = corners.filter((c) => {
    const toCornerX = c.x - e.x;
    const toCornerZ = c.z - e.z;
    return shrunkBoxes.every((shrunk) => {
      return (
        segmentIntersectsBox(c.x, c.z, targetX - c.x, targetZ - c.z, shrunk) === null &&
        segmentIntersectsBox(e.x, e.z, toCornerX, toCornerZ, shrunk) === null
      );
    });
  });
  // Repli si aucun coin ne degage completement la vue (cluster d'obstacles
  // tres dense, rare) : autant progresser vers le plus proche plutot que de
  // ne rien faire.
  const candidates = validExits.length > 0 ? validExits : corners;

  let best = candidates[0]!;
  let bestScore = Infinity;
  for (const corner of candidates) {
    const score = Math.hypot(corner.x - e.x, corner.z - e.z) + Math.hypot(corner.x - targetX, corner.z - targetZ);
    if (score < bestScore) {
      bestScore = score;
      best = corner;
    }
  }
  return best;
}

/** Ressort une unite de rayon `r` d'une capsule de mur (segment A -> B,
 *  demi-epaisseur) : poussee perpendiculaire au point le plus proche. Centre
 *  pile sur la ligne : vers le cote de la normale (deterministe). */
function pushOutOfCapsule(e: Entity, line: { ax: number; az: number; bx: number; bz: number; halfWidth: number }, r: number): void {
  const dx = line.bx - line.ax;
  const dz = line.bz - line.az;
  const len2 = dx * dx + dz * dz;
  const t = len2 < 1e-12 ? 0 : clamp(((e.x - line.ax) * dx + (e.z - line.az) * dz) / len2, 0, 1);
  const cx = line.ax + dx * t;
  const cz = line.az + dz * t;
  const px = e.x - cx;
  const pz = e.z - cz;
  const d = Math.hypot(px, pz);
  const reach = r + line.halfWidth;
  if (d >= reach) return;
  if (d < 1e-4) {
    const len = Math.sqrt(len2) || 1;
    e.x = cx + (-dz / len) * reach;
    e.z = cz + (dx / len) * reach;
    return;
  }
  e.x = cx + (px / d) * reach;
  e.z = cz + (pz / d) * reach;
}

/** Ressort une unite hors d'un obstacle si son cercle le penetre, en la
 *  poussant vers le bord le plus proche du rectangle. */
function resolveObstacleCollisions(e: Entity, obstacles: ObstacleDef[]): void {
  const r = e.stats.radius;

  // Bornes en cache (voir geometry.ts, getObstacleBoundsList) : cette
  // fonction tourne pour CHAQUE entite vivante a CHAQUE sous-passe (jusqu'a
  // N * COLLISION_ITERATIONS fois par tick) — recalculer les bornes de tous
  // les obstacles a chaque appel etait la principale source d'allocations
  // du "FPS chuté" remonte par Antoine a la vague 6.
  const boundsList = getObstacleBoundsList(obstacles);
  // Grand monde (2026-11-18) : candidats a moins de r + COLLISION_GUARD du point de depart
  // (geometry.ts boundsInBox), dans l'ordre de la liste. Un obstacle saute est sans effet tant que
  // l'unite ne s'est pas ecartee de plus de COLLISION_GUARD de son point de depart ; au-dela (cas
  // extreme, poussees cumulees), le reste de la liste est parcouru en entier : meme resultat que le
  // parcours complet.
  const x0 = e.x, z0 = e.z;
  const near = boundsInBox(boundsList, x0 - r - COLLISION_GUARD, z0 - r - COLLISION_GUARD, x0 + r + COLLISION_GUARD, z0 + r + COLLISION_GUARD);
  if (!near) {
    for (let i = 0; i < boundsList.length; i++) resolveOneObstacle(e, r, boundsList[i]!, obstacles[i]!);
    return;
  }
  const moved = () => Math.abs(e.x - x0) > COLLISION_GUARD || Math.abs(e.z - z0) > COLLISION_GUARD;
  let from = 0;
  for (const i of near) {
    if (moved()) break;
    resolveOneObstacle(e, r, boundsList[i]!, obstacles[i]!);
    from = i + 1;
  }
  if (moved()) for (let i = from; i < boundsList.length; i++) resolveOneObstacle(e, r, boundsList[i]!, obstacles[i]!);
}

/** Marge (cases) des candidats de resolveObstacleCollisions au-dela du rayon. */
const COLLISION_GUARD = 2;

function resolveOneObstacle(e: Entity, r: number, bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, obstacle: ObstacleDef): void {
  const { minX, maxX, minZ, maxZ } = bounds;
  // Piece de mur V2 (ObstacleDef.line) : capsule exacte, a tout angle ;
  // la boite englobante n'est qu'un premier filtre.
  const line = obstacle.line;
  if (line) {
    if (e.x < minX - r || e.x > maxX + r || e.z < minZ - r || e.z > maxZ + r) return;
    pushOutOfCapsule(e, line, r);
    return;
  }
  // Empreinte continue (G48) : rectangle oriente exact, meme filtre.
  const footprint = obstacle.footprint;
  if (footprint) {
    if (e.x < minX - r || e.x > maxX + r || e.z < minZ - r || e.z > maxZ + r) return;
    const out = pushCircleOutOfOrientedBox(footprint, e.x, e.z, r);
    if (out) {
      e.x = out.x;
      e.z = out.z;
    }
    return;
  }

  const closestX = clamp(e.x, minX, maxX);
  const closestZ = clamp(e.z, minZ, maxZ);
  const dx = e.x - closestX;
  const dz = e.z - closestZ;
  const d = Math.hypot(dx, dz);

  if (d >= r) return;

  if (d < 1e-4) {
    // Centre tombe pile dans le rectangle (ex : pousse dedans par la
    // separation) : on ressort par le bord le plus proche plutot que par
    // une direction arbitraire, qui pourrait retraverser tout le rocher.
    const penLeft = e.x - minX;
    const penRight = maxX - e.x;
    const penDown = e.z - minZ;
    const penUp = maxZ - e.z;
    const minPen = Math.min(penLeft, penRight, penDown, penUp);

    if (minPen === penLeft) e.x = minX - r;
    else if (minPen === penRight) e.x = maxX + r;
    else if (minPen === penDown) e.z = minZ - r;
    else e.z = maxZ + r;
    return;
  }

  const push = (r - d) / d;
  e.x += dx * push;
  e.z += dz * push;
}
