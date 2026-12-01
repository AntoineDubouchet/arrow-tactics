import { BUILDING_RANK_HP_PERCENT, rankCostLadder, type BuildingDef } from './buildings';

/**
 * Amelioration de la BALISTE pendant la run (2026-08-13, demande d'Antoine) —
 * "la baliste" est l'arme qui tire la fleche du JOUEUR (voir
 * config/constants.ts, les constantes PLAYER_ARROW_..., et render/ballista.ts
 * pour le modele visuel) : ce fichier ne decrit QUE le bonus par niveau, pas
 * une nouvelle unite. Depuis le 2026-11-05 (Pass 2), elle se commande depuis
 * la fiche de la Baliste elle-meme, par sa file temps reel (duree
 * BUILDING_UPGRADE_SECONDS, payee a la commande), plus depuis la Forge ;
 * niveau dans RunState.upgrades['ballista'] (run/runUpgrades.ts).
 *
 * RANGS N1 a N10 (2026-11-30, decisions d'Antoine, Baliste « tir brutal ») : rang de la run, comme les autres
 * batiments ; prix du bareme des rangs en pierre + or ; le rang N demande la ville au niveau N ; par rang +10 % de
 * degats du carreau et +15 % de PV (BUILDING_RANK_HP_PERCENT, comme tous les batiments a rang). Le modele montre le
 * rang (data/buildings.ts modelLevelFollowsRank). Remplace l'amelioration d'avant (Niv. 5 au plus, 1, 2, 4, 8 or ;
 * +20 % de cadence et +240 PV par niveau, +12 degats tous les 3 niveaux). Tir brutal (2026-12-01) : la cible touchee
 * est etourdie 0,5 s, + 0,05 s par rang (N10 : 0,95 s).
 */
export interface BallistaUpgradeDef {
  id: 'ballista';
  /** Niveau INTERNE maximal (9 = « Niv. 10 » affiche) ; absent = illimite.
   *  Au plafond : fiche « Niveau maximum atteint », aucune commande
   *  acceptee (run/productionOrders.ts). */
  maxLevel?: number;
  /** +X % des degats de BASE du carreau (PLAYER_ARROW_DAMAGE) par rang, additif (jamais compose d'un rang a
   *  l'autre). */
  damagePercentPerLevel: number;
  /** +X % des PV de base de la Baliste par rang, additif. */
  hpPercentPerLevel: number;
  /** Etourdissement de la cible touchee (2026-12-01, tir brutal) : secondes au N1, puis + par rang. */
  stunSecondsBase: number;
  stunSecondsPerLevel: number;
  /** Prix du rang suivant : base + pas x niveau interne, par ressource (bareme des rangs). */
  costLadder: NonNullable<BuildingDef['upgradeCostLadder']>;
}

export const BALLISTA_UPGRADE: BallistaUpgradeDef = {
  id: 'ballista',
  maxLevel: 9,
  damagePercentPerLevel: 10,
  hpPercentPerLevel: BUILDING_RANK_HP_PERCENT,
  stunSecondsBase: 0.5,
  stunSecondsPerLevel: 0.05,
  costLadder: rankCostLadder('stone', 'gold'),
};
