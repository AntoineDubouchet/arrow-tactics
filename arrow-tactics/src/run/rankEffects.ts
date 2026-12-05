import { BUILDINGS } from '../data/buildings';
import { producibleUnits } from '../data/production';
import type { PassiveProductionSpec } from '../sim/systems/buildingProduction';
import type { World } from '../sim/world';
import { buildingRankHpFactor } from './buildingUpgradeEffects';
import { typeRankLevel } from './buildingUpgrades';
import { recruitSpeedPercent } from './orderSpeed';
import type { RunUpgradeLevels } from './runUpgrades';

/**
 * EFFETS DE RANG donnes a la simulation (2026-11-30, decisions d'Antoine) : parametres deja resolus, la simulation ne
 * sait pas d'ou ils viennent (meme principe que World.setHeroMoveSpeedFactor) :
 *  - recolte des Villageois du joueur (Hotel de ville, BuildingDef.harvestSpeedPerLevel) ;
 *  - places de population par batiment (Maison, BuildingDef.populationPerLevel) ;
 *  - PV des pieces de mur (rang de la palissade, +15 % par rang : leurs PV dependent de leur longueur, calcules dans
 *    la simulation) ;
 *  - vision des batiments termines (rang de la Tour, BuildingDef.buildingVisionPerLevel).
 * Les autres batiments recoivent leurs PV de rang par World.applyBuildingStats (run/productionOrders.ts). A appeler a
 * la fin d'une montee de rang (completeOrders) ; une nouvelle carte remet tout par defaut (World.setMap). Pur de tout
 * DOM.
 */

/** Facteur de vitesse du geste de recolte des Villageois : 1 + somme des pourcentages x rang / 100 (Hotel de ville
 *  N2 : 1,1). */
export function workerHarvestSpeedFactor(levels: Readonly<RunUpgradeLevels>): number {
  let percent = 0;
  for (const def of Object.values(BUILDINGS)) if (def.harvestSpeedPerLevel) percent += def.harvestSpeedPerLevel.percent * typeRankLevel(levels, def.id);
  return 1 + percent / 100;
}

/** Places de population par batiment bati, pour les types dont le rang en ajoute (Maison : 5 + rang). */
export function populationBonusOverrides(levels: Readonly<RunUpgradeLevels>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const def of Object.values(BUILDINGS)) if (def.populationPerLevel) out[def.id] = (def.populationBonus ?? 0) + def.populationPerLevel * typeRankLevel(levels, def.id);
  return out;
}

/** Facteur de PV de rang de chaque famille de murs (pieces : segments et portes, rang du segment). */
export function wallHpFactors(levels: Readonly<RunUpgradeLevels>): { wallType: string; factor: number }[] {
  const out: { wallType: string; factor: number }[] = [];
  for (const def of Object.values(BUILDINGS)) {
    if (def.wallPiece?.role !== 'segment') continue;
    out.push({ wallType: def.wallPiece.wallType, factor: buildingRankHpFactor(def.id, typeRankLevel(levels, def.id)) });
  }
  return out;
}

/** Cases de vision ajoutees a tous les batiments termines du joueur (2026-11-30, rangs de la Tour,
 *  BuildingDef.buildingVisionPerLevel : +2 par rang, N10 : +18). */
export function buildingVisionBonus(levels: Readonly<RunUpgradeLevels>): number {
  let cases = 0;
  for (const def of Object.values(BUILDINGS)) if (def.buildingVisionPerLevel) cases += def.buildingVisionPerLevel * typeRankLevel(levels, def.id);
  return cases;
}

/** Minute de la production passive (2026-12-05) : N unites par minute au rang N (BuildingDef.passiveProduction). */
export const PASSIVE_PRODUCTION_PERIOD_SECONDS = 60;

/** Production PASSIVE du joueur par type de batiment (2026-12-05, demande d'Antoine ; BuildingDef.passiveProduction) :
 *  au rang affiche N, une unite toutes les 60 / (unitsPerMinutePerRank x N) s, divisees par la vitesse de recrutement
 *  de cette unite (Auberge : +20 % par rang, run/orderSpeed.ts recruitSpeedPercent) ; unites a tour de role, celles
 *  que le type produit a son rang (producibleUnits : Caserne N1 Piquier seul, puis Piquier et Homme d'armes). */
export function passiveProductionSpecs(levels: Readonly<RunUpgradeLevels>): Record<string, PassiveProductionSpec> {
  const out: Record<string, PassiveProductionSpec> = {};
  for (const def of Object.values(BUILDINGS)) {
    if (!def.passiveProduction) continue;
    const level = typeRankLevel(levels, def.id);
    const perMinute = def.passiveProduction.unitsPerMinutePerRank * (level + 1);
    const units = producibleUnits(def.id, level).map((unitId) => ({ unitId, seconds: ((PASSIVE_PRODUCTION_PERIOD_SECONDS / perMinute) * 100) / recruitSpeedPercent(levels, unitId) }));
    if (units.length > 0) out[def.id] = { units };
  }
  return out;
}

/** Donne a la simulation les effets de rang du joueur (Villageois, population, murs, vision des batiments, production
 *  passive). Appelee au lancement de la Survie (main.ts startSurvivalWorld) et a chaque changement de rang. */
export function applyRankEffectsToWorld(world: World, levels: Readonly<RunUpgradeLevels>): void {
  world.setWorkerHarvestSpeedFactor('player', workerHarvestSpeedFactor(levels));
  world.setPopulationBonuses(populationBonusOverrides(levels));
  for (const w of wallHpFactors(levels)) world.setWallHpFactor('player', w.wallType, w.factor);
  world.setBuildingVisionBonus('player', buildingVisionBonus(levels));
  world.setPassiveProduction(passiveProductionSpecs(levels));
}
