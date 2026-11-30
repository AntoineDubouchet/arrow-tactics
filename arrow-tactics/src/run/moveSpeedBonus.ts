import { BUILDINGS } from '../data/buildings';
import { runUpgradeLevel, type RunUpgradeLevels } from './runUpgrades';

/**
 * VITESSE DE DEPLACEMENT DU JOUEUR (2026-11-29, Ecurie, decision d'Antoine) : le rang d'un type de batiment
 * (BuildingDef.moveSpeedPerLevel, portee 'run') accelere la MARCHE de toutes les unites mobiles du joueur, presentes et
 * futures : Villageois, Heros, Cavaliers et toutes les autres. Ecurie : +5 % de la vitesse de base par rang apres le
 * N1 ; facteur propre = 1 + 0,05 x (rang - 1) : x1,00 au N1, x1,05 au N2, x1,45 au N10. Une seule fois, quel que
 * soit le nombre d'Ecuries (rang du TYPE, RunState.upgrades). Jamais les ennemis : seules les stats du joueur le lisent.
 *
 * Le facteur multiplie la vitesse FINALE de l'unite (base, bonus de run eventuels, niveau et equipement du Heros),
 * avant le multiplicateur global de la simulation (data/units.ts UNIT_MOVE_SPEED_MULTIPLIER) :
 *  - unites ordinaires : run/playerUnitStats.ts (statOverrides.moveSpeed), reappliquees aux unites presentes a la fin
 *    de l'amelioration (run/productionOrders.ts, refreshPlayerUnitStats) ;
 *  - Heros : facteur deja resolu, fourni a la simulation (World.setHeroMoveSpeedFactor), applique par
 *    refreshHeroStats a chaque recalcul (niveau, equipement) sans jamais se cumuler.
 * Seule la marche change : durees de recolte, d'attaque, de recrutement intactes (aucune ne lit la vitesse). Pur de
 * tout DOM.
 */

/** Bonus en pourcentage de la vitesse de base (0 = aucun) : somme, sur les types qui accelerent la marche, de leur
 *  pourcentage par niveau x leur niveau de run (niveau interne : 0 au N1). */
export function playerMoveSpeedPercent(levels: Readonly<RunUpgradeLevels>): number {
  let percent = 0;
  for (const def of Object.values(BUILDINGS)) {
    const bonus = def.moveSpeedPerLevel;
    if (bonus) percent += bonus.percent * runUpgradeLevel(levels, def.id);
  }
  return percent;
}

/** Facteur de vitesse de marche du joueur : 1 + bonus / 100 (Ecurie N2 : 1,05). */
export function playerMoveSpeedFactor(levels: Readonly<RunUpgradeLevels>): number {
  return 1 + playerMoveSpeedPercent(levels) / 100;
}
