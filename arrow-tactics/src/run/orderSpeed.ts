import { BUILDINGS } from '../data/buildings';
import { unitProductionSeconds } from '../data/production';
import { runUpgradeLevel, type RunUpgradeLevels } from './runUpgrades';

/**
 * VITESSE DES RANGS ET DES RECHERCHES (2026-11-29, Forge, decision d'Antoine) : le rang d'un type de batiment
 * (BuildingDef.orderSpeedPerLevel, portee 'run') accelere toutes les montees de rang des batiments (amelioration a la
 * fiche, Baliste comprise) et toutes les recherches de la ville (Forge, Caserne, recherche de la ville). Forge : +35 %
 * de la vitesse de base par rang apres le N1 ; vitesse = 1 + 0,35 x (rang - 1) ; duree = duree de base / vitesse.
 * Armes forgees (30 s) : 22,22 s au N2 ; Pieux defensifs (60 s) : 14,46 s au N10. Une seule fois, quel que soit le
 * nombre de Forges (le rang est celui du TYPE, RunState.upgrades ; garde meme sans Forge vivante).
 *
 * La duree est FIXEE A LA COMMANDE (run/productionOrders.ts) : un nouveau rang, applique a la fin de sa propre
 * amelioration, vaut pour les commandes passees ensuite ; une commande deja en file garde sa duree (choix d'essai,
 * question ouverte). La simulation recoit la duree deja resolue (World.queueProduction, queueTownResearch).
 * Pur de tout DOM.
 */

/** Vitesse en pourcentage de la vitesse de base (100 = sans bonus) : 100 + somme, sur les types qui accelerent les
 *  rangs et les recherches, de leur pourcentage par niveau x leur niveau de run (niveau interne : 0 au N1). */
export function orderSpeedPercent(levels: Readonly<RunUpgradeLevels>): number {
  let percent = 100;
  for (const def of Object.values(BUILDINGS)) {
    const bonus = def.orderSpeedPerLevel;
    if (bonus) percent += bonus.percent * runUpgradeLevel(levels, def.id);
  }
  return percent;
}

/** Duree reelle (secondes de jeu) d'une montee de rang ou d'une recherche de duree de base `baseSeconds`. */
export function orderSeconds(levels: Readonly<RunUpgradeLevels>, baseSeconds: number): number {
  return (baseSeconds * 100) / orderSpeedPercent(levels);
}

/**
 * VITESSE DE RECRUTEMENT (2026-11-30, decisions d'Antoine) : le rang d'un type de batiment (BuildingDef.
 * recruitSpeedPerLevel, portee 'run') accelere les recrutements du joueur : Hotel de ville +10 % par rang pour les
 * Villageois, Auberge +20 % par rang pour toutes les unites (Heros compris). Les pourcentages s'additionnent sur la
 * vitesse de base : vitesse = 1 + somme ; duree = duree de base (data/production.ts) / vitesse, FIXEE A LA COMMANDE
 * (run/productionOrders.ts, queueUnitOrder), comme la Forge pour les rangs et les recherches. Une seule fois quel que
 * soit le nombre de batiments du type.
 */
export function recruitSpeedPercent(levels: Readonly<RunUpgradeLevels>, unitId: string): number {
  let percent = 100;
  for (const def of Object.values(BUILDINGS)) {
    const bonus = def.recruitSpeedPerLevel;
    if (bonus && (!bonus.unitIds || bonus.unitIds.includes(unitId))) percent += bonus.percent * runUpgradeLevel(levels, def.id);
  }
  return percent;
}

/** Duree reelle (secondes de jeu) du recrutement de `unitId`. */
export function recruitSeconds(levels: Readonly<RunUpgradeLevels>, unitId: string): number {
  return (unitProductionSeconds(unitId) * 100) / recruitSpeedPercent(levels, unitId);
}
