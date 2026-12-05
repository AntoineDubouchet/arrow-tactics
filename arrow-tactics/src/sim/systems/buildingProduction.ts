import { obstacleBounds, type ObstacleDef } from '../../config/constants';
import { populationOfEntities, unitPopulationCost } from '../../data/population';
import type { Entity, RallyPoint, Team, TownResearchOrder } from '../entity';
import { segmentIntersectsBox } from '../geometry';

/**
 * Production d'unites par les batiments producteurs (Caserne, Auberge,
 * Sanctuaire... — voir data/buildings.ts, BuildingDef.recruitmentUnlock et
 * data/production.ts). Une seule regle (2026-11-04) : la file temps reel
 * (Entity.productionOrders), payee par le joueur a la commande ; une unite
 * terminee attend dans Entity.productionQueue qu'une place de population et
 * une case libre existent, puis apparait. Aucun quota gratuit a l'apparition
 * du batiment (ancien modele « par manche », retire).
 *
 * Systeme SIM PUR : decide QUAND et OU une unite apparait, jamais QUELLES
 * STATS elle recoit. L'appelant (main.ts) consomme
 * World.productionSpawnEvents chaque tick et appelle World.spawn avec les
 * stats effectives.
 */
export interface ProductionSpawnEvent {
  /** Id du batiment producteur. */
  entityId: number;
  unitId: string;
  team: Team;
  x: number;
  z: number;
  /** Point de ralliement du batiment AU MOMENT DE LA SORTIE (copie d'Entity.rally) :
   *  l'unite y marche des son apparition, ou recolte la source visee (RallyPoint.node).
   *  Deplacer le drapeau ensuite ne detourne pas les unites deja sorties. */
  rally: RallyPoint | null;
  /** Batiment a cour (ObstacleDef.court, G85) : l'unite apparait dans la cour ; sans ralliement, elle sort jusqu'a ce
   *  point, devant la facade (l'orchestration lui en donne l'ordre). */
  exit?: { x: number; z: number };
}

/**
 * Pour chaque batiment vivant avec des unites terminees en attente : limite
 * le lot aux places de population et aux cases libres autour de son emprise,
 * puis pousse un evenement par unite. Un lot partiel est produit ; le reste
 * attend et retente aux ticks suivants. Population et cases sont decomptees
 * au fil du tick : plusieurs batiments ne depassent jamais ensemble le
 * maximum ni ne choisissent la meme case (ordre deterministe, celui des
 * entites).
 */
/** Amelioration de batiment (`upgrade`) ou recherche (`research`,
 *  2026-11-05) terminee dans la file d'un batiment
 *  (World.productionUpgradeEvents) : l'orchestration applique le niveau ou
 *  la technologie ; la simulation ne sait pas ce qu'ils font. */
export type ProductionUpgradeEvent =
  | { kind: 'upgrade'; entityId: number; orderId: number }
  | { kind: 'research'; entityId: number; orderId: number; techId: string }
  /** Recherche de la VILLE terminee (2026-11-25, World.townResearch) : aucun batiment hote. */
  | { kind: 'townResearch'; orderId: number; techId: string };

/** Production temps reel : avance la PREMIERE commande de chaque file
 *  (Entity.productionOrders, ordre des clics). Une unite terminee rejoint
 *  productionQueue, que buildingProductionSystem fait apparaitre au meme pas
 *  (place de population et case libre requises) ; une amelioration ou une
 *  recherche terminee est renvoyee. Un chantier ne produit pas ; un batiment
 *  mort perd sa file (aucun remboursement : regle de l'orchestration).
 *  POPULATION (2026-11-30, decision d'Antoine) : un recrutement du joueur n'avance que s'il reste une place pour son
 *  unite, sinon il est EN PAUSE (productionPausedForPopulation) et reprend des qu'une place se libere ; les places
 *  sont reservees d'abord par les unites deja terminees qui attendent, puis par les recrutements en cours, dans
 *  l'ordre des batiments : les unites sortent une a une, a leur rythme, jamais en groupe apres une attente.
 *  `populationBonuses` : places par batiment deja resolues (World.populationBonuses) ; null : regle des donnees. */
export function tickProductionOrders(entities: Entity[], dt: number, populationBonuses: Readonly<Record<string, number>> | null = null): ProductionUpgradeEvent[] {
  const done: ProductionUpgradeEvent[] = [];
  const population = populationOfEntities(entities, populationBonuses);
  let room = population.max - population.used;
  for (const e of entities) if (e.alive && e.team === 'player') for (const unitId of e.productionQueue) room -= unitPopulationCost(unitId);
  for (const e of entities) {
    e.productionPausedForPopulation = false;
    const order = e.productionOrders[0];
    if (!order) continue;
    if (!e.alive) {
      e.productionOrders = [];
      continue;
    }
    if (e.construction) continue;
    if (order.kind === 'unit' && e.team === 'player') {
      const cost = unitPopulationCost(order.unitId);
      if (cost > room) {
        e.productionPausedForPopulation = true;
        continue;
      }
      room -= cost;
    }
    order.remaining -= dt;
    if (order.remaining > 1e-9) continue;
    e.productionOrders.shift();
    if (order.kind === 'unit') e.productionQueue.push(order.unitId);
    else if (order.kind === 'upgrade') done.push({ kind: 'upgrade', entityId: e.id, orderId: order.id });
    else done.push({ kind: 'research', entityId: e.id, orderId: order.id, techId: order.techId });
  }
  return done;
}

/** Production PASSIVE d'un type de batiment (2026-12-05, deja resolue par l'orchestration, World.setPassiveProduction) :
 *  unites sorties a tour de role et duree de chacune (secondes de jeu). */
export interface PassiveProductionSpec {
  units: readonly { unitId: string; seconds: number }[];
}

/** Production PASSIVE (2026-12-05, demande d'Antoine) : chaque batiment bati et vivant du joueur dont le type a une
 *  production passive (`specs`) fait avancer son compteur (Entity.passiveProduction) vers l'unite suivante de sa
 *  liste ; a son terme, l'unite rejoint productionQueue (gratuite) et sort comme une unite recrutee
 *  (buildingProductionSystem : case libre, entree, ralliement) ; la suivante de la liste prend le relais. A appeler
 *  APRES tickProductionOrders : les recrutements commandes passent d'abord. POPULATION (decision d'Antoine) : le
 *  compteur n'avance que s'il reste une place apres les unites qui attendent leur sortie et les recrutements en cours
 *  (meme reservation que tickProductionOrders), sinon il est en pause et reprend des qu'une place se libere ; chaque
 *  compteur qui avance reserve la place de son unite, dans l'ordre des entites. Au plus une unite par batiment et par
 *  pas. Un chantier n'avance pas ; un batiment mort garde son compteur sans effet. */
export function tickPassiveProduction(entities: Entity[], dt: number, specs: Readonly<Record<string, PassiveProductionSpec>> | undefined, populationBonuses: Readonly<Record<string, number>> | null = null): void {
  if (!specs) return;
  const population = populationOfEntities(entities, populationBonuses);
  let room = population.max - population.used;
  for (const e of entities) {
    if (!e.alive || e.team !== 'player') continue;
    for (const unitId of e.productionQueue) room -= unitPopulationCost(unitId);
    const order = e.productionOrders[0];
    if (order?.kind === 'unit' && !e.construction && !e.productionPausedForPopulation) room -= unitPopulationCost(order.unitId);
  }
  for (const e of entities) {
    const state = e.passiveProduction;
    if (!state || !e.alive || e.team !== 'player' || e.construction) continue;
    const spec = specs[e.unitId];
    if (!spec || spec.units.length === 0) {
      state.paused = false;
      continue;
    }
    const unit = spec.units[state.next % spec.units.length]!;
    const cost = unitPopulationCost(unit.unitId);
    state.paused = cost > room;
    if (state.paused) continue;
    room -= cost;
    state.elapsed += dt;
    if (state.elapsed + 1e-9 < unit.seconds) continue;
    state.elapsed = Math.max(0, state.elapsed - unit.seconds);
    state.next = (state.next + 1) % spec.units.length;
    e.productionQueue.push(unit.unitId);
  }
}

/** Recherches de la VILLE (2026-11-25, World.townResearch) : chacune avance a chaque pas, en parallele des files
 *  des batiments, sans en attendre ni en occuper aucune ; aucun batiment ne peut les interrompre en disparaissant.
 *  Terminee : retiree de la liste et renvoyee, une seule fois. */
export function tickTownResearch(orders: TownResearchOrder[], dt: number): ProductionUpgradeEvent[] {
  const done: ProductionUpgradeEvent[] = [];
  for (let i = 0; i < orders.length; ) {
    const order = orders[i]!;
    order.remaining -= dt;
    if (order.remaining > 1e-9) {
      i++;
      continue;
    }
    orders.splice(i, 1);
    done.push({ kind: 'townResearch', orderId: order.id, techId: order.techId });
  }
  return done;
}

/** `populationBonuses` : places par batiment bati deja resolues (World.populationBonuses, rang de la Maison,
 *  2026-11-30) ; null : regle des donnees. */
export function buildingProductionSystem(entities: Entity[], obstacles: ObstacleDef[], populationBonuses: Readonly<Record<string, number>> | null = null): ProductionSpawnEvent[] {
  const events: ProductionSpawnEvent[] = [];
  const population = populationOfEntities(entities, populationBonuses);
  let playerRoom = population.max - population.used;
  const reserved: { x: number; z: number }[] = [];

  for (const e of entities) {
    // Chantier : aucune production tant qu'il n'est pas construit.
    if (!e.alive || e.productionQueue.length === 0 || e.construction) continue;

    // Unites terminees dans l'ordre : on s'arrete a la premiere sans place de
    // population, sans la doubler.
    const costOf = (unitId: string): number => (e.team === 'player' ? unitPopulationCost(unitId) : 0);
    e.productionWaitingForPopulation = costOf(e.productionQueue[0]!) > Math.max(playerRoom, 0);
    if (e.productionWaitingForPopulation) continue;

    const court = e.footprintObstacle?.court;
    const cells = court ? courtSpawnPoints(court, entities, reserved, e.productionQueue.length) : findFreeAdjacentCells(e, entities, obstacles, reserved, e.productionQueue.length);
    let produced = 0;
    for (const cell of cells) {
      const unitId = e.productionQueue[produced]!;
      const unitCost = costOf(unitId);
      if (unitCost > Math.max(playerRoom, 0)) break;
      events.push({ entityId: e.id, unitId, team: e.team, x: cell.x, z: cell.z, rally: e.rally ? { x: e.rally.x, z: e.rally.z, ...(e.rally.node ? { node: { ...e.rally.node } } : {}) } : null, ...(court ? { exit: { ...court.exit } } : {}) });
      reserved.push(cell);
      playerRoom -= unitCost;
      produced++;
    }
    e.productionQueue.splice(0, produced);
  }

  return events;
}

/**
 * Cases de sortie autour de l'emprise du batiment (deux anneaux, emprise
 * exclue), pour n'importe quelle taille d'emprise. Filtre : aucun obstacle
 * COLLIDABLE dessus (rocher, arbre, autre batiment, case "vide" hors de la
 * map — voir World.setMap), aucune entite VIVANTE sur la case, aucune case
 * deja reservee ce tick.
 *
 * Ordre DETERMINISTE (2026-11-02, sortie de production) : DEVANT le
 * batiment d'abord (face +Z du modele tournee par son `rotationY`), puis
 * sur les cotes, DERRIERE en dernier recours ; dans chaque groupe, l'anneau
 * proche avant le second, la case la plus proche du milieu de la facade
 * avant les autres, puis x et z croissants. Batiment a entree
 * (ObstacleDef.entrance, 2026-11-29 : ancre `entree` de son modele
 * d'atelier) : devant = cote de sa sortie, et la case la plus proche de son
 * seuil d'abord, sans ordre d'anneau.
 *
 * Renvoie JUSQU'A `count` cases distinctes, moins si la place manque.
 */
const MIN_EXIT_GAP = 0.4;

function findFreeAdjacentCells(
  building: Entity,
  entities: Entity[],
  obstacles: ObstacleDef[],
  reserved: { x: number; z: number }[],
  count: number,
): { x: number; z: number }[] {
  const footprint = building.footprintObstacle;
  if (!footprint) return [];
  const bounds = obstacleBounds(footprint);

  const minTileX = Math.floor(bounds.minX) - 2;
  const maxTileX = Math.ceil(bounds.maxX) + 1;
  const minTileZ = Math.floor(bounds.minZ) - 2;
  const maxTileZ = Math.ceil(bounds.maxZ) + 1;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  // Devant : la sortie de l'entree du modele (ObstacleDef.entrance) ; sans elle, +Z du modele tourne par rotationY
  // (sans rotation : vers +Z).
  const entrance = footprint.entrance;
  const yaw = footprint.rotationY ?? 0;
  const fx = entrance ? entrance.dirX : Math.sin(yaw);
  const fz = entrance ? entrance.dirZ : Math.cos(yaw);
  const halfDepth = Math.abs(fx) * (bounds.maxX - bounds.minX) / 2 + Math.abs(fz) * (bounds.maxZ - bounds.minZ) / 2;
  // Porte : le seuil de l'entree, sinon le milieu de la facade, juste devant l'emprise.
  const doorX = entrance ? entrance.x : centerX + fx * (halfDepth + 0.5);
  const doorZ = entrance ? entrance.z : centerZ + fz * (halfDepth + 0.5);

  const candidates: { x: number; z: number; side: number; ring: number; door: number }[] = [];
  for (let tz = minTileZ; tz <= maxTileZ; tz++) {
    for (let tx = minTileX; tx <= maxTileX; tx++) {
      const cx = tx + 0.5;
      const cz = tz + 0.5;
      // Exclut les cases a l'INTERIEUR de l'emprise elle-meme.
      if (cx > bounds.minX && cx < bounds.maxX && cz > bounds.minZ && cz < bounds.maxZ) continue;
      const edgeGap = Math.max(cx < bounds.minX ? bounds.minX - cx : cx > bounds.maxX ? cx - bounds.maxX : 0, cz < bounds.minZ ? bounds.minZ - cz : cz > bounds.maxZ ? cz - bounds.maxZ : 0);
      // Batiment pose librement (G48) : pas de sortie collee a son bord (sur la
      // grille, un centre de case est toujours a 0,5 d'un bord entier).
      if (edgeGap < MIN_EXIT_GAP) continue;
      const ring = edgeGap < 1 ? 1 : 2;
      const dx = cx - centerX;
      const dz = cz - centerZ;
      const along = (dx * fx + dz * fz) / Math.max(Math.hypot(dx, dz), 1e-6);
      const side = along > 0.35 ? 0 : along < -0.35 ? 2 : 1;
      candidates.push({ x: cx, z: cz, side, ring, door: Math.hypot(cx - doorX, cz - doorZ) });
    }
  }

  // Batiment a entree : devant, la case la plus proche du seuil d'abord, quel que soit son anneau (sinon, quand la
  // premiere rangee devant la facade est trop pres du bord, une case d'angle passait avant celle qui fait face a la
  // porte : recrue sortie au coin du batiment tourne).
  candidates.sort((a, b) => a.side - b.side || (entrance ? 0 : a.ring - b.ring) || a.door - b.door || a.x - b.x || a.z - b.z);

  const chosen: { x: number; z: number }[] = [];
  for (const c of candidates) {
    if (chosen.length >= count) break;
    if (reserved.some((r) => sameCell(r, c))) continue;
    if (acrossCliff(bounds, c, obstacles)) continue;
    if (isCellFree(c.x, c.z, entities, obstacles)) chosen.push({ x: c.x, z: c.z });
  }
  return chosen;
}

/** Ecart (cases) entre deux apparitions dans une cour, et distance libre exigee autour d'une apparition (aucune
 *  unite vivante plus pres). PROVISOIRE. */
const COURT_SPAWN_STEP = 0.6;
const COURT_SPAWN_CLEARANCE = 0.45;

/**
 * Batiment a cour (ObstacleDef.court, 2026-11-28, G85) : les unites produites apparaissent DANS la cour, au point
 * d'apparition ; quand une unite tout juste produite l'occupe encore, un peu plus loin sur son chemin de sortie (pas
 * COURT_SPAWN_STEP, vers le point de sortie, jamais au-dela de la moitie du trajet). Jamais sur une unite vivante ni
 * sur un point deja reserve ce tick. Ordre deterministe. Renvoie JUSQU'A `count` points, moins si la cour est
 * encombree (les autres attendent le pas suivant).
 */
function courtSpawnPoints(court: NonNullable<ObstacleDef['court']>, entities: Entity[], reserved: { x: number; z: number }[], count: number): { x: number; z: number }[] {
  const len = Math.hypot(court.exit.x - court.spawn.x, court.exit.z - court.spawn.z) || 1;
  const ux = (court.exit.x - court.spawn.x) / len, uz = (court.exit.z - court.spawn.z) / len;
  const chosen: { x: number; z: number }[] = [];
  for (let k = 0; k * COURT_SPAWN_STEP <= len / 2 && chosen.length < count; k++) {
    const p = { x: court.spawn.x + ux * k * COURT_SPAWN_STEP, z: court.spawn.z + uz * k * COURT_SPAWN_STEP };
    if (reserved.some((r) => Math.hypot(r.x - p.x, r.z - p.z) < COURT_SPAWN_CLEARANCE)) continue;
    if (entities.some((o) => o.alive && !o.isBuilding && Math.hypot(o.x - p.x, o.z - p.z) < COURT_SPAWN_CLEARANCE)) continue;
    chosen.push(p);
  }
  return chosen;
}

/** Relief : vrai si une falaise (ObstacleDef.terrainCliff) separe la case
 *  candidate de la case de l'emprise la plus proche — une unite produite
 *  n'apparait jamais au pied ou en haut d'une falaise collee au batiment. */
function acrossCliff(bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, c: { x: number; z: number }, obstacles: ObstacleDef[]): boolean {
  const fx = Math.min(Math.max(c.x, bounds.minX + 0.5), bounds.maxX - 0.5);
  const fz = Math.min(Math.max(c.z, bounds.minZ + 0.5), bounds.maxZ - 0.5);
  return obstacles.some((o) => o.terrainCliff === true && segmentIntersectsBox(fx, fz, c.x - fx, c.z - fz, obstacleBounds(o)) !== null);
}

function sameCell(a: { x: number; z: number }, b: { x: number; z: number }): boolean {
  return Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6;
}

function isCellFree(cx: number, cz: number, entities: Entity[], obstacles: ObstacleDef[]): boolean {
  // Obstacles de World : tous bloquants (decors exclus par World.setMap).
  for (const o of obstacles) {
    const b = obstacleBounds(o);
    if (cx > b.minX && cx < b.maxX && cz > b.minZ && cz < b.maxZ) return false;
  }
  for (const e of entities) {
    if (!e.alive) continue;
    const tileX = Math.floor(e.x) + 0.5;
    const tileZ = Math.floor(e.z) + 0.5;
    if (Math.abs(tileX - cx) < 1e-6 && Math.abs(tileZ - cz) < 1e-6) return false;
  }
  return true;
}
