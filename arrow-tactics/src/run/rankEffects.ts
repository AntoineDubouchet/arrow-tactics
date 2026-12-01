import { BUILDINGS } from '../data/buildings';
import type { World } from '../sim/world';
import { buildingRankHpFactor } from './buildingUpgradeEffects';
import { typeRankLevel } from './buildingUpgrades';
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

/** Donne a la simulation les effets de rang du joueur (Villageois, population, murs, vision des batiments). */
export function applyRankEffectsToWorld(world: World, levels: Readonly<RunUpgradeLevels>): void {
  world.setWorkerHarvestSpeedFactor('player', workerHarvestSpeedFactor(levels));
  world.setPopulationBonuses(populationBonusOverrides(levels));
  for (const w of wallHpFactors(levels)) world.setWallHpFactor('player', w.wallType, w.factor);
  world.setBuildingVisionBonus('player', buildingVisionBonus(levels));
}
