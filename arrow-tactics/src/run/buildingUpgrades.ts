import { buildingRankId, buildingUpgradeScope, getBuilding, rankLadderCost } from '../data/buildings';
import { displayedUpgradeLevel, grantRunUpgradeLevel, runUpgradeLevel, type RunUpgradeLevels } from './runUpgrades';
import { roundGold, type OwnedBuilding, type RunState } from './runState';
import { canAffordCost, stockCost, type StockCost } from './stockCost';

/**
 * Ameliorations de BATIMENT (niveau affiche « Niv. 2 »...), commandees
 * depuis la fiche d'un batiment TERMINE en jeu et passees par sa file temps
 * reel (data/production.ts BUILDING_UPGRADE_SECONDS, payees a la commande,
 * run/productionOrders.ts). Deux portees (BuildingDef.upgradeScope,
 * 2026-11-05, Pass 2) :
 *  - 'instance' : niveau propre a l'exemplaire (OwnedBuilding.level) — Mine
 *    (production d'or), Tour (PV, degats) ; deux Mines peuvent
 *    avoir des niveaux differents ;
 *  - 'run' : niveau du TYPE de batiment, global a la run
 *    (RunState.upgrades[buildingId]) — producteurs : Caserne (Niv. 2 debloque
 *    l'Homme d'armes), Camp d'archerie, Sanctuaire, Ecurie (bonus de leur
 *    roster, BuildingDef.rosterBonusPerLevel, retroactif) ; une seule
 *    amelioration en file a la fois pour le type, tous les exemplaires en
 *    profitent.
 * Prix : BuildingDef.upgradeGoldCostBase x 2^niveau, ou x (niveau + 1) pour une croissance lineaire
 * (BuildingDef.upgradeCostGrowth, 2026-11-29 : Scierie, Camp de mineur, rangs N1 a N10 ; bois et pierre :
 * upgradeResourceCostBase). Effets :
 * run/buildingUpgradeEffects.ts (PV, degats),
 * data/production.ts (unites debloquees), run/playerUnitStats.ts (roster).
 */

/** Croissance du prix : x2 a chaque niveau. Le prix du premier niveau est
 *  propre a chaque batiment (BuildingDef.upgradeGoldCostBase : Mine 25 jusqu'a
 *  son retrait le 2026-11-30, Caserne 20, Camp d'archerie 20, Sanctuaire 15, Ecurie 20, Tour 5 ;
 *  l'Eglise n'etait plus ameliorable du 2026-11-05 au 2026-12-04, puis a recu les rangs N1 a N10 du bareme). */
const BUILDING_UPGRADE_GOLD_COST_GROWTH = 2;

export function isUpgradableBuilding(buildingId: string): boolean {
  const def = getBuilding(buildingId);
  return def.upgradeGoldCostBase !== undefined || def.upgradeCostLadder !== undefined;
}

/** NIVEAU DE VILLE REQUIS pour passer au rang suivant (2026-11-30, decision d'Antoine : « si je veux l'amélioration 3
 *  de palissade, il me faut passer le niveau 3 de ma ville ») : le rang affiche N demande la ville au niveau N, pour
 *  tout rang de type (portee 'run'). Niveau propre a l'exemplaire (Tour, Mine) : aucun. `level` : niveau interne. */
export function upgradeRequiredTownLevel(buildingId: string, level: number): number {
  return buildingUpgradeScope(buildingId) === 'run' ? displayedUpgradeLevel(level + 1) : 1;
}

/** Vrai quand le batiment a atteint BuildingDef.maxUpgradeLevel (Caserne,
 *  Camp d'archerie, Sanctuaire, Ecurie : Niv. 2) ; jamais pour un batiment
 *  sans plafond. */
export function isBuildingAtMaxLevel(buildingId: string, level: number): boolean {
  const max = getBuilding(buildingId).maxUpgradeLevel;
  return max !== undefined && level >= max;
}

/** Niveau interne d'un batiment possede (absent = 0), portee 'instance'. */
export function ownedBuildingLevel(owned: Pick<OwnedBuilding, 'level'>): number {
  return owned.level ?? 0;
}

/** Niveau EFFECTIF d'un batiment possede : celui de la run pour un type a
 *  portee 'run', celui de l'exemplaire sinon. */
export function buildingLevelOf(levels: Readonly<RunUpgradeLevels>, owned: Pick<OwnedBuilding, 'buildingId' | 'level'>): number {
  return buildingUpgradeScope(owned.buildingId) === 'run' ? typeRankLevel(levels, owned.buildingId) : ownedBuildingLevel(owned);
}

/** Niveau de RANG du type de `buildingId` (portee 'run'), lu sur le type dont il partage le rang (2026-11-30 :
 *  porte de palissade -> palissade, data/buildings.ts buildingRankId). */
export function typeRankLevel(levels: Readonly<RunUpgradeLevels>, buildingId: string): number {
  return runUpgradeLevel(levels, buildingRankId(buildingId));
}

/** Prix de la prochaine amelioration d'un batiment `buildingId` de niveau
 *  `level` : base x 2^niveau (Tour : 5, 10, 20, 40...). */
export function buildingUpgradeGoldCost(buildingId: string, level: number): number {
  const ladder = getBuilding(buildingId).upgradeCostLadder;
  if (ladder) return ladderCost(ladder.gold, level);
  return roundGold((getBuilding(buildingId).upgradeGoldCostBase ?? 0) * upgradeCostFactor(buildingId, level));
}

/** Cout d'une ressource du bareme des rangs au niveau interne `level` (data/buildings.ts rankLadderCost : premiers rangs a
 *  moitie prix depuis le 2026-12-05). */
function ladderCost(entry: { base: number; step: number } | undefined, level: number): number {
  return rankLadderCost(entry, level);
}

/** Facteur du prix au niveau `level` : 2^niveau (defaut), ou niveau + 1 pour une croissance lineaire
 *  (BuildingDef.upgradeCostGrowth 'linear', 2026-11-29). */
function upgradeCostFactor(buildingId: string, level: number): number {
  return getBuilding(buildingId).upgradeCostGrowth === 'linear' ? level + 1 : BUILDING_UPGRADE_GOLD_COST_GROWTH ** level;
}

/** Nourriture de la prochaine amelioration (2026-11-22, G64) : BuildingDef.upgradeFoodCostBase x 2^niveau. */
export function buildingUpgradeFoodCost(buildingId: string, level: number): number {
  const ladder = getBuilding(buildingId).upgradeCostLadder;
  if (ladder) return ladderCost(ladder.food, level);
  return (getBuilding(buildingId).upgradeFoodCostBase ?? 0) * upgradeCostFactor(buildingId, level);
}

/** Cout complet (or, nourriture, bois et pierre) de la prochaine amelioration de `buildingId` au niveau `level`. */
export function buildingUpgradeCost(buildingId: string, level: number): StockCost {
  // Bareme des rangs (2026-11-30) : chaque ressource selon sa base et son pas.
  const ladder = getBuilding(buildingId).upgradeCostLadder;
  if (ladder) return stockCost({ gold: ladderCost(ladder.gold, level), food: ladderCost(ladder.food, level), wood: ladderCost(ladder.wood, level), stone: ladderCost(ladder.stone, level) });
  const resources = getBuilding(buildingId).upgradeResourceCostBase ?? {};
  const factor = upgradeCostFactor(buildingId, level);
  return stockCost({
    gold: buildingUpgradeGoldCost(buildingId, level),
    food: buildingUpgradeFoodCost(buildingId, level),
    wood: (resources.wood ?? 0) * factor,
    stone: (resources.stone ?? 0) * factor,
  });
}

/** Vrai si une amelioration peut etre COMMANDEE pour `buildingId` au niveau
 *  `level` avec le stock `run` : batiment ameliorable, plafond non atteint, or et
 *  nourriture suffisants (G64). La file (une seule amelioration a la fois pour ce
 *  batiment ou ce type) est verifiee par l'orchestration. */
export function canAffordBuildingUpgrade(buildingId: string, level: number, run: Pick<RunState, 'gold' | 'resources'>): boolean {
  if (!isUpgradableBuilding(buildingId) || isBuildingAtMaxLevel(buildingId, level)) return false;
  return canAffordCost(run, buildingUpgradeCost(buildingId, level));
}

/** Niveau suivant, deja paye a la commande, a la fin de sa duree :
 *  - portee 'run' : RunState.upgrades[buildingId] + 1 (tous les exemplaires) ;
 *  - portee 'instance' : OwnedBuilding.level + 1 et, si le niveau augmente
 *    les PV max (BuildingDef.hpPerLevel), les PV actuels du meme ecart (les
 *    PV manquants restent les memes).
 *  Renvoie le nouveau niveau, ou null si le plafond etait deja atteint
 *  (rien n'est modifie). */
export function applyBuildingUpgrade(levels: RunUpgradeLevels, owned: OwnedBuilding | null, buildingId: string): number | null {
  if (buildingUpgradeScope(buildingId) === 'run') {
    const rankId = buildingRankId(buildingId);
    if (isBuildingAtMaxLevel(buildingId, runUpgradeLevel(levels, rankId))) return null;
    return grantRunUpgradeLevel(levels, rankId);
  }
  if (!owned) return null;
  const level = ownedBuildingLevel(owned);
  if (isBuildingAtMaxLevel(buildingId, level)) return null;
  owned.level = level + 1;
  owned.hp += getBuilding(buildingId).hpPerLevel ?? 0;
  return owned.level;
}
