import { PLAYER_BASE_POPULATION } from '../config/constants';
import { BUILDINGS } from './buildings';
import { getUnit } from './units';

/**
 * Population du joueur : chaque unite occupe `UnitDef.populationCost`
 * places ; le maximum vaut PLAYER_BASE_POPULATION plus le `populationBonus`
 * de chaque batiment existant (Maison). Fonctions pures, lues sur les
 * entites vivantes (populationOfEntities : simulation,
 * sim/systems/buildingProduction.ts, et HUD, main.ts) : une seule regle de
 * calcul, une seule source (la population de la run en preparation,
 * run/population.ts, a ete retiree avec le jeu en manches le 2026-11-04).
 *
 * Seul le camp du joueur a une population : les ennemis et les batiments
 * n'en consomment jamais.
 */
export interface PopulationState {
  used: number;
  max: number;
}

/** Places occupees par une unite (voir UnitDef.populationCost). */
export function unitPopulationCost(unitId: string): number {
  return getUnit(unitId).populationCost;
}

/** Population maximale ajoutee par un batiment (0 s'il n'en apporte pas). */
export function buildingPopulationBonus(buildingId: string): number {
  return BUILDINGS[buildingId]?.populationBonus ?? 0;
}

export function populationUsed(unitIds: Iterable<string>): number {
  let used = 0;
  for (const unitId of unitIds) used += unitPopulationCost(unitId);
  return used;
}

export function populationMax(buildingIds: Iterable<string>): number {
  let max = PLAYER_BASE_POPULATION;
  for (const buildingId of buildingIds) max += buildingPopulationBonus(buildingId);
  return max;
}

/** Vrai si une unite de plus tient dans la population. Une population deja
 *  au-dessus du maximum (Maison detruite) bloque toute nouvelle unite sans
 *  jamais retirer les unites existantes. */
export function canAddUnitToPopulation(state: PopulationState, unitId: string): boolean {
  return state.used + unitPopulationCost(unitId) <= state.max;
}

/** Entites d'une bataille : unites vivantes et batiments vivants du joueur. */
/** `bonuses` (2026-11-30) : places par batiment bati deja resolues pour certains types (rang de la Maison,
 *  World.populationBonuses), qui remplacent BuildingDef.populationBonus ; absent ou null : les donnees. */
export function populationOfEntities(entities: Iterable<{ team: string; alive: boolean; isBuilding: boolean; unitId: string; construction?: unknown }>, bonuses: Readonly<Record<string, number>> | null = null): PopulationState {
  let used = 0;
  let max = PLAYER_BASE_POPULATION;
  for (const e of entities) {
    if (e.team !== 'player' || !e.alive) continue;
    // Chantier : aucune place tant qu'il n'est pas construit.
    if (e.isBuilding) max += e.construction ? 0 : bonuses?.[e.unitId] ?? buildingPopulationBonus(e.unitId);
    else used += unitPopulationCost(e.unitId);
  }
  return { used, max };
}
