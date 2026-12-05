import { BUILDINGS, buildingRankId, buildingUpgradeScope, getBuilding } from '../data/buildings';
import { heroForUnit, MAX_HEROES } from '../data/heroes';
import { BUILDING_UPGRADE_SECONDS, producibleUnits } from '../data/production';
import { getTechnology, isTechnologySite } from '../data/technologies';
import { getUnit } from '../data/units';
import type { Entity, ProductionOrder, Team, TownResearchOrder } from '../sim/entity';
import type { ProductionUpgradeEvent } from '../sim/systems/buildingProduction';
import type { World } from '../sim/world';
import { ballistaUpgradeCost, effectiveBallistaMaxHp } from './ballistaUpgradeEffects';
import { effectiveBuildingAttack, effectiveBuildingMaxHp } from './buildingUpgradeEffects';
import { applyBuildingUpgrade, buildingUpgradeCost, canAffordBuildingUpgrade, upgradeRequiredTownLevel } from './buildingUpgrades';
import { playerMoveSpeedFactor } from './moveSpeedBonus';
import { orderSeconds, recruitSeconds } from './orderSpeed';
import { computePlayerUnitStats } from './playerUnitStats';
import { applyRankEffectsToWorld } from './rankEffects';
import { canBallistaLevelUp, displayedUpgradeLevel, grantRunUpgradeLevel, runUpgradeLevel, type PlayerProgression } from './runUpgrades';
import type { OwnedBuilding, RunState } from './runState';
import { canAffordCost, payCost, refundCost, unitRecruitCost, type StockCost } from './stockCost';
import { canAffordTechnology, isTechnologyAcquired, isTechnologyAvailable, technologyCost } from './technologies';

/**
 * COMMANDES de la file temps reel des batiments du joueur (2026-11-05,
 * Pass 2) : SOURCE UNIQUE du paiement, de la mise en file, de l'annulation
 * et de l'application a la fin, pour les quatre sortes de commandes qui
 * partagent la MEME file (Entity.productionOrders, World.queueProduction,
 * sim/systems/buildingProduction.ts) :
 *  - unite (Caserne, Camp d'archerie, Sanctuaire, Eglise, Ecurie, Hotel de ville) ;
 *  - amelioration d'un batiment (Mine, Tour : exemplaire ; Caserne,
 *    Camp d'archerie, Sanctuaire, Ecurie : type, global a la run) ;
 *  - amelioration de la Baliste (depuis sa propre fiche) ;
 *  - recherche d'une technologie (Forge, Caserne : data/technologies.ts).
 * Tout est paye A LA COMMANDE, en UNE operation (run/stockCost.ts, payCost : nourriture, bois, pierre, or ;
 * rien n'est preleve si une ressource manque, G64) et rendu a l'annulation, une fois ; une file perdue avec son batiment n'est JAMAIS
 * remboursee, mais une amelioration ou une technologie deja TERMINEE reste
 * acquise pour la run. Rien ne fige le jeu : chaque commande termine en temps
 * reel, l'orchestration (main.ts) relaie seulement World.productionUpgradeEvents
 * ici (completeOrders) et les unites sorties (World.productionSpawnEvents).
 * RECHERCHE DE LA VILLE (2026-11-25, TechnologyDef.town : pieux defensifs) : memes paiement, remboursement unique et
 * application unique, mais elle n'entre dans la file d'aucun batiment (World.townResearch) — elle ne bloque aucune
 * production et n'est pas perdue avec le batiment d'ou elle a ete lancee.
 * Pur de tout DOM : utilisable par les tests sans navigateur.
 */

/** Ce qu'une commande en file a coute (rendu a l'annulation) : nourriture, bois, pierre, or (G64). */
export type OrderPayment = StockCost;

/** id de commande -> paiement. Vide a chaque nouveau monde (main.ts). */
export type OrderLedger = Map<number, OrderPayment>;

/** Paiement d'une commande deja acceptee par la file (cout verifie avant la mise en file : payCost ne peut
 *  pas echouer ici) et note au registre, pour un remboursement unique. */
function pay(run: RunState, ledger: OrderLedger, orderId: number, cost: OrderPayment): void {
  payCost(run, cost);
  ledger.set(orderId, { ...cost });
}

// --- Mise en file -----------------------------------------------------------

/** Unite `unitId` a la file du batiment `entity` (de niveau effectif
 *  `level`) : autorisee par son roster, TOUT son cout disponible (UnitDef.recruitCost : nourriture, bois,
 *  or ; G64), file non pleine, un seul Heros (heroLimitReason, 2026-12-05). Refus : rien n'est preleve. */
export function queueUnitOrder(run: RunState, world: World, ledger: OrderLedger, entity: Entity, level: number, unitId: string): number | null {
  if (!producibleUnits(entity.unitId, level).includes(unitId)) return null;
  // Un seul Heros (2026-12-05, decision d'Antoine) : refus sans debit, comme une file pleine.
  if (getUnit(unitId).hero && heroLimitReason(world, entity.team) !== null) return null;
  const cost = unitRecruitCost(unitId);
  if (!canAffordCost(run, cost)) return null;
  // Duree acceleree par les rangs de l'Hotel de ville et de l'Auberge (run/orderSpeed.ts), fixee a la commande.
  const orderId = world.queueProduction(entity.id, { kind: 'unit', unitId }, recruitSeconds(run.upgrades, unitId));
  if (orderId === null) return null;
  pay(run, ledger, orderId, cost);
  return orderId;
}

/** UN SEUL HEROS (2026-12-05, decision d'Antoine ; data/heroes.ts, MAX_HEROES) : raison du refus d'un nouveau Heros
 *  pour le camp `team`, ou null s'il est permis. Comptent les Heros du camp, debout ou a terre (ils reviennent), et
 *  les Heros en file de n'importe quelle Auberge vivante. Texte du bouton grise de la fiche. */
export function heroLimitReason(world: World, team: Team): string | null {
  let count = 0;
  let recruited: string | null = null;
  let queued: string | null = null;
  const name = (unitId: string): string => heroForUnit(unitId)?.name ?? getUnit(unitId).name;
  for (const e of world.entities) {
    if (e.team !== team) continue;
    if (e.hero) {
      count++;
      recruited ??= `Un seul Héros : ${name(e.unitId)} ${e.alive ? 'déjà recruté' : 'à terre, il reviendra'}`;
    } else if (e.isBuilding && e.alive) {
      for (const o of e.productionOrders) {
        if (o.kind !== 'unit' || !getUnit(o.unitId).hero) continue;
        count++;
        queued ??= `Un seul Héros : ${name(o.unitId)} déjà en file`;
      }
    }
  }
  return count >= MAX_HEROES ? recruited ?? queued : null;
}

/** Vrai si une amelioration du batiment `entity` est deja en file : sur lui
 *  (portee 'instance') ou sur n'importe quel exemplaire vivant de son type
 *  (portee 'run' ; types qui partagent un rang compris : palissade et porte, 2026-11-30). */
export function isBuildingUpgradePending(world: World, entity: Entity): boolean {
  const hasUpgrade = (e: Entity): boolean => e.productionOrders.some((o) => o.kind === 'upgrade');
  if (buildingUpgradeScope(entity.unitId) !== 'run') return hasUpgrade(entity);
  const rankId = buildingRankId(entity.unitId);
  return world.entities.some((e) => e.alive && e.team === entity.team && e.isBuilding && buildingRankId(e.unitId) === rankId && hasUpgrade(e));
}

/** Amelioration du batiment `entity` (niveau effectif `level`) a sa file :
 *  payee maintenant, appliquee a sa fin (completeOrders). Une seule a la
 *  fois (exemplaire ou type selon la portee). */
export function queueBuildingUpgradeOrder(run: RunState, world: World, ledger: OrderLedger, entity: Entity, level: number): number | null {
  // Rang qui suit le niveau de la ville (Hotel de ville, 2026-12-04) : jamais commande.
  if (getBuilding(entity.unitId).rankFollowsTownLevel) return null;
  if (!canAffordBuildingUpgrade(entity.unitId, level, run) || isBuildingUpgradePending(world, entity)) return null;
  // Niveau de ville requis (2026-11-30) : le rang N demande la ville au niveau N.
  if (entity.team === 'player' && world.town.level < upgradeRequiredTownLevel(entity.unitId, level)) return null;
  const cost = buildingUpgradeCost(entity.unitId, level);
  // Duree acceleree par le rang de la Forge (run/orderSpeed.ts), fixee a la commande.
  const orderId = world.queueProduction(entity.id, { kind: 'upgrade' }, orderSeconds(run.upgrades, BUILDING_UPGRADE_SECONDS));
  if (orderId === null) return null;
  pay(run, ledger, orderId, cost);
  return orderId;
}

/** Vrai si la Baliste a deja son amelioration en file. */
export function isBallistaUpgradePending(ballista: Entity): boolean {
  return ballista.productionOrders.some((o) => o.kind === 'upgrade');
}

/** Vrai si une Baliste du camp `team` a deja l'amelioration en file (2026-12-01, plusieurs Balistes : le rang est
 *  commun a toutes, une seule amelioration a la fois). */
export function isAnyBallistaUpgradePending(world: World, team: Team): boolean {
  return world.entities.some((e) => e.alive && e.team === team && e.unitId === 'ballista' && isBallistaUpgradePending(e));
}

/** Rang suivant de la Baliste (data/ballistaUpgrade.ts) a la file de la
 *  Baliste elle-meme : prix du bareme des rangs (run/ballistaUpgradeEffects.ts), duree
 *  BUILDING_UPGRADE_SECONDS, un seul a la fois ; le rang N demande la ville au niveau N (2026-11-30). */
export function queueBallistaUpgradeOrder(run: RunState, world: World, ledger: OrderLedger, ballista: Entity): number | null {
  const level = runUpgradeLevel(run.upgrades, 'ballista');
  if (!canBallistaLevelUp(level) || isAnyBallistaUpgradePending(world, ballista.team)) return null;
  if (ballista.team === 'player' && world.town.level < displayedUpgradeLevel(level + 1)) return null;
  const cost = ballistaUpgradeCost(level);
  if (!canAffordCost(run, cost)) return null;
  const orderId = world.queueProduction(ballista.id, { kind: 'upgrade' }, orderSeconds(run.upgrades, BUILDING_UPGRADE_SECONDS));
  if (orderId === null) return null;
  pay(run, ledger, orderId, cost);
  return orderId;
}

/** Vrai si la technologie `techId` est en recherche quelque part (n'importe
 *  quel batiment vivant du joueur). */
/** Avancement d'un ordre de la file (unite, recherche, amelioration : meme
 *  file, meme calcul ; 2026-11-05, G47). */
export function orderProgress(order: ProductionOrder): { progress: number; remaining: number } {
  return { progress: order.total > 0 ? 1 - order.remaining / order.total : 1, remaining: order.remaining };
}

export function isTechnologyPending(world: World, techId: string): boolean {
  return townResearchOrder(world, techId) !== null || world.entities.some((e) => e.alive && e.team === 'player' && e.productionOrders.some((o) => o.kind === 'research' && o.techId === techId));
}

/** Recherche de la ville en cours pour `techId` (World.townResearch), null sinon. */
export function townResearchOrder(world: World, techId: string): TownResearchOrder | null {
  return world.townResearch.find((o) => o.techId === techId) ?? null;
}

/** Recherche de `techId` a la file du site `entity` (niveau effectif
 *  `siteLevel`) : site de la technologie, pas encore acquise ni en
 *  recherche, niveau du site suffisant, or ET stock suffisants.
 *  Recherche de la VILLE (TechnologyDef.town) : memes conditions, le site doit etre un batiment vivant et bati du
 *  joueur, mais la commande va a la ville (World.townResearch) et non a la file du site. */
export function queueTechnologyOrder(run: RunState, world: World, ledger: OrderLedger, entity: Entity, siteLevel: number, techId: string): number | null {
  const def = getTechnology(techId);
  if (!isTechnologySite(def, entity.unitId) || !isTechnologyAvailable(run.upgrades, techId, siteLevel) || isTechnologyPending(world, techId) || !canAffordTechnology(run, def)) return null;
  const siteReady = entity.alive && entity.isBuilding && entity.team === 'player' && !entity.construction;
  // Duree acceleree par le rang de la Forge (run/orderSpeed.ts), fixee a la commande.
  const seconds = orderSeconds(run.upgrades, def.seconds);
  const orderId = def.town
    ? siteReady ? world.queueTownResearch(techId, seconds) : null
    : world.queueProduction(entity.id, { kind: 'research', techId }, seconds);
  if (orderId === null) return null;
  pay(run, ledger, orderId, technologyCost(def.id));
  return orderId;
}

// --- Annulation -------------------------------------------------------------

/** Retire la commande `orderId` de la file du batiment `entityId` et rend
 *  ce qu'elle avait coute. Faux si elle n'y est plus. */
export function cancelOrder(run: RunState, world: World, ledger: OrderLedger, entityId: number, orderId: number): boolean {
  if (!world.cancelProduction(entityId, orderId)) return false;
  const paid = ledger.get(orderId);
  ledger.delete(orderId);
  if (paid) refundCost(run, paid);
  return true;
}

/** Annule la recherche de la ville `orderId` (World.townResearch) et rend ce qu'elle avait coute, une fois.
 *  Faux si elle n'y est plus (terminee ou deja annulee) : rien n'est rendu. */
export function cancelTownResearch(run: RunState, world: World, ledger: OrderLedger, orderId: number): boolean {
  if (!world.cancelTownResearch(orderId)) return false;
  const paid = ledger.get(orderId);
  ledger.delete(orderId);
  if (paid) refundCost(run, paid);
  return true;
}

// --- Fin de commande --------------------------------------------------------

export type CompletedOrder =
  | { kind: 'buildingUpgrade'; buildingId: string; scope: 'instance' | 'run'; level: number; entityId: number }
  | { kind: 'ballistaUpgrade'; level: number }
  | { kind: 'research'; techId: string };

/**
 * Applique les ameliorations et recherches TERMINEES pendant ce pas
 * (World.productionUpgradeEvents), deja payees :
 *  - Baliste (n'importe laquelle, 2026-12-01) : niveau de run 'ballista' + 1, PV max reappliques a TOUTES les
 *    Balistes vivantes du camp (rang commun) ;
 *  - batiment possede (`ownedOf`) : niveau de l'exemplaire ou du type
 *    (run/buildingUpgrades.ts), PV max et degats reappliques a l'exemplaire,
 *    ou a tous les exemplaires vivants du type ;
 *  - technologie : acquise (niveau 1).
 * Puis, si la progression des unites a change (technologie ou niveau de
 * type), stats de TOUTES les unites presentes recalculees (retroactif,
 * refreshPlayerUnitStats). Renvoie ce qui a ete applique (annonces).
 */
export function completeOrders(
  run: RunState,
  progress: PlayerProgression,
  world: World,
  ledger: OrderLedger,
  events: readonly ProductionUpgradeEvent[],
  ownedOf: (entityId: number) => OwnedBuilding | undefined,
): CompletedOrder[] {
  const completed: CompletedOrder[] = [];
  let unitsChanged = false;
  for (const event of events) {
    ledger.delete(event.orderId);
    // Recherche de la ville (2026-11-25) : aucun batiment hote a retrouver ; acquise une seule fois.
    if (event.kind === 'townResearch') {
      if (isTechnologyAcquired(run.upgrades, event.techId)) continue;
      grantRunUpgradeLevel(run.upgrades, event.techId);
      completed.push({ kind: 'research', techId: event.techId });
      unitsChanged = true;
      continue;
    }
    const entity = world.getById(event.entityId);
    if (!entity) continue;
    if (event.kind === 'research') {
      if (isTechnologyAcquired(run.upgrades, event.techId)) continue;
      grantRunUpgradeLevel(run.upgrades, event.techId);
      completed.push({ kind: 'research', techId: event.techId });
      unitsChanged = true;
      continue;
    }
    if (entity.unitId === 'ballista') {
      const level = grantRunUpgradeLevel(run.upgrades, 'ballista');
      for (const e of world.entities) if (e.alive && e.team === entity.team && e.unitId === 'ballista') world.applyBuildingStats(e, effectiveBallistaMaxHp(run.upgrades));
      completed.push({ kind: 'ballistaUpgrade', level });
      continue;
    }
    const buildingId = entity.unitId;
    const scope = buildingUpgradeScope(buildingId);
    const level = applyBuildingUpgrade(run.upgrades, ownedOf(event.entityId) ?? null, buildingId);
    if (level === null) continue;
    // Rang de type : tous les exemplaires vivants des types qui le partagent ; les pieces de mur (PV selon leur
    // longueur) recoivent le leur par applyRankEffectsToWorld.
    const rankId = buildingRankId(buildingId);
    const targets = scope === 'run' ? world.entities.filter((e) => e.alive && e.team === entity.team && e.isBuilding && !e.wall && buildingRankId(e.unitId) === rankId) : [entity];
    for (const e of targets) world.applyBuildingStats(e, effectiveBuildingMaxHp(e.unitId, level), effectiveBuildingAttack(e.unitId, level));
    if (scope === 'run') unitsChanged = true;
    completed.push({ kind: 'buildingUpgrade', buildingId, scope, level, entityId: event.entityId });
  }
  if (unitsChanged) {
    refreshPlayerUnitStats(world, progress);
    // Effets de rang resolus pour la simulation (2026-11-30) : recolte, population, PV des murs.
    applyRankEffectsToWorld(world, run.upgrades);
  }
  return completed;
}

/** RANG QUI SUIT LE NIVEAU DE LA VILLE (2026-12-04, decision d'Antoine : « le niveau de ville fait augmenter
 *  naturellement notre hotel de ville », pour voir le niveau de la ville sur le batiment) : chaque type marque
 *  BuildingDef.rankFollowsTownLevel (Hotel de ville) prend le rang affiche egal au niveau de la ville du joueur
 *  (World.town.level), plafonne a son maxUpgradeLevel ; gratuit, immediat, jamais en baisse. Memes effets qu'une
 *  amelioration terminee (completeOrders) : PV des exemplaires vivants du joueur, stats des unites, effets de rang
 *  resolus pour la simulation (recolte...). A appeler apres chaque pas. Renvoie les rangs qui ont change. */
export function syncTownLevelRanks(run: RunState, progress: PlayerProgression, world: World): { buildingId: string; level: number }[] {
  const changed: { buildingId: string; level: number }[] = [];
  for (const def of Object.values(BUILDINGS)) {
    if (!def.rankFollowsTownLevel) continue;
    const rankId = buildingRankId(def.id);
    const target = Math.min(world.town.level - 1, def.maxUpgradeLevel ?? Number.POSITIVE_INFINITY);
    if (target <= runUpgradeLevel(run.upgrades, rankId)) continue;
    run.upgrades[rankId] = target;
    for (const e of world.entities) {
      if (e.alive && e.team === 'player' && e.isBuilding && !e.wall && buildingRankId(e.unitId) === rankId) world.applyBuildingStats(e, effectiveBuildingMaxHp(e.unitId, target), effectiveBuildingAttack(e.unitId, target));
    }
    changed.push({ buildingId: def.id, level: target });
  }
  if (changed.length > 0) {
    refreshPlayerUnitStats(world, progress);
    applyRankEffectsToWorld(world, run.upgrades);
  }
  return changed;
}

/** Stats effectives de TOUTES les unites vivantes du joueur recalculees
 *  (run/playerUnitStats.ts) et reappliquees par la simulation
 *  (World.applyUnitStats : PV a la meme fraction). Jamais le Heros, qui recoit seulement le facteur de marche de
 *  l'Ecurie (2026-11-29, World.setHeroMoveSpeedFactor : Heros presents et a venir, une seule fois). */
export function refreshPlayerUnitStats(world: World, progress: PlayerProgression): void {
  for (const e of world.entities) {
    if (!e.alive || e.team !== 'player' || e.isBuilding || e.hero) continue;
    const s = computePlayerUnitStats(e.unitId, progress);
    world.applyUnitStats(e, s.statOverrides, s.abilityDamageBonus, s.tauntShieldBonus);
  }
  world.setHeroMoveSpeedFactor('player', playerMoveSpeedFactor(progress.upgrades));
}
