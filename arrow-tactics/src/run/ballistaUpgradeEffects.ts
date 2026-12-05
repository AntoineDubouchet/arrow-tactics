import { PLAYER_ARROW_DAMAGE } from '../config/constants';
import { BALLISTA_UPGRADE } from '../data/ballistaUpgrade';
import { getBuilding, rankLadderCost } from '../data/buildings';
import { runUpgradeLevel, type RunUpgradeLevels } from './runUpgrades';
import { stockCost, type StockCost } from './stockCost';

/**
 * Amelioration permanente de la BALISTE (2026-08-13, voir data/ballistaUpgrade.ts) —
 * meme principe que run/playerUnitStats.ts : ce module sait ce qu'est un
 * niveau d'amelioration, main.ts ne recoit que des nombres deja calcules.
 * Niveau lu dans RunState.upgrades (cle BALLISTA_UPGRADE.id = 'ballista') — aucun nouveau champ de sauvegarde,
 * reutilise le systeme existant tel quel (demande explicite d'Antoine :
 * "ne recree pas un deuxieme systeme").
 *
 * RANGS N1 a N10 (2026-11-30, decisions d'Antoine) : par rang +10 % des degats de base du carreau et +15 % des PV de
 * base, prix du bareme des rangs (pierre + or). Le rang ne touche plus la CADENCE (seul le talent « Tir rapide » la
 * change, run/ballistaStats.ts) ni la vitesse du carreau.
 */

export function ballistaUpgradeLevel(levels: RunUpgradeLevels): number {
  return runUpgradeLevel(levels, BALLISTA_UPGRADE.id);
}

/** Bonus de degats du rang, echelle INTERNE (x10), arrondi a l'entier : base x % par rang x niveau (N2 : +24, N10 :
 *  +216). */
export function ballistaDamageBonusInternal(level: number): number {
  return Math.round(PLAYER_ARROW_DAMAGE * (BALLISTA_UPGRADE.damagePercentPerLevel / 100) * level);
}

/** Facteur de PV du rang : 1 + % par rang x niveau (N2 : 1,15, N10 : 2,35). */
export function ballistaHpFactor(level: number): number {
  return 1 + (BALLISTA_UPGRADE.hpPercentPerLevel / 100) * level;
}

/** PV MAX EFFECTIFS de la Baliste du JOUEUR (base x facteur du rang),
 *  echelle INTERNE (x10) — `getBuilding('ballista').maxHp` reste la valeur
 *  de BASE inchangee, SEULE cette fonction derive le plafond reellement
 *  applique au spawn et a la fin d'une amelioration (600 PV au N1, 690 au N2,
 *  1 410 au N10). Jamais appelee pour un batiment ENNEMI. */
export function effectiveBallistaMaxHp(levels: RunUpgradeLevels): number {
  return Math.round(getBuilding('ballista').maxHp * ballistaHpFactor(ballistaUpgradeLevel(levels)));
}

/** Prix du rang suivant (niveau interne `level` -> `level` + 1) : bareme des rangs, base + pas x niveau par
 *  ressource, premiers rangs a moitie prix depuis le 2026-12-05 (N2 : 50 pierre + 40 or, N3 : 110 + 60, N10 : 1 060
 *  pierre + 400 or). */
export function ballistaUpgradeCost(level: number): StockCost {
  const step = (entry: { base: number; step: number } | undefined): number => rankLadderCost(entry, level);
  const ladder = BALLISTA_UPGRADE.costLadder;
  return stockCost({ gold: step(ladder.gold), food: step(ladder.food), wood: step(ladder.wood), stone: step(ladder.stone) });
}

export interface BallistaUpgradeEffects {
  level: number;
  /** Bonus de degats a AJOUTER au damage de base de la fleche du joueur,
   *  echelle INTERNE (x10). */
  damageBonusInternal: number;
  /** PV max EFFECTIFS de la tour, echelle INTERNE — meme valeur que
   *  effectiveBallistaMaxHp, exposee ici pour les appelants qui calculent
   *  deja le reste des effets par ce point d'entree unique. */
  effectiveMaxHpInternal: number;
}

/** Calcule TOUT ce dont main.ts a besoin pour la baliste du JOUEUR — jamais
 *  applique a un ennemi (aucun ennemi n'a de baliste actuellement, mais le
 *  principe "BASE + PERMANENT UPGRADE = VERSION JOUEUR" reste identique aux
 *  autres systemes du jeu, voir CLAUDE.md point 35 de la demande). */
export function computePlayerBallistaUpgradeEffects(levels: RunUpgradeLevels): BallistaUpgradeEffects {
  const level = ballistaUpgradeLevel(levels);
  return {
    level,
    damageBonusInternal: ballistaDamageBonusInternal(level),
    effectiveMaxHpInternal: effectiveBallistaMaxHp(levels),
  };
}
