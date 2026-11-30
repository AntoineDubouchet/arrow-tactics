import { BUILDING_RANK_HP_PERCENT, buildingUpgradeScope, getBuilding } from '../data/buildings';

/**
 * Cout Gold EFFECTIF d'achat EN PARTIE d'un bâtiment achetable (Mine,
 * Caserne — 2026-08-18, demande explicite d'Antoine : "je ne veux pas un
 * cout affiche different du cout reellement retire... utilise une fonction
 * centrale du type getEffectiveBuildingCost(buildingId)") — SOURCE UNIQUE,
 * dispatch generique par id vers le module d'effets dedie de chaque
 * bâtiment (meme patron que run/playerUnitStats.ts pour les unites,
 * qui dispatch de la meme facon pour les unites). Utilisee A LA FOIS par
 * l'affichage boutique (ui/screens.ts, refreshShop/describeBuildingShopItem)
 * ET la transaction reelle (main.ts, requestPlaceBuilding/confirmBuildingPlacement) —
 * jamais un cout recalcule separement a deux endroits.
 *
 * Les niveaux d'amelioration ne modifient plus ce cout (refonte economique :
 * une Mine amelioree ne rend pas la Mine suivante plus chere) : c'est
 * aujourd'hui `def.cost ?? 0` (0 pour la Baliste, jamais achetable), point
 * d'entree garde pour tout futur modificateur de prix.
 */
export function getEffectiveBuildingCost(buildingId: string): number {
  return getBuilding(buildingId).cost ?? 0;
}

/** PV max d'un batiment possede a son niveau EFFECTIF (interne x10) : base + niveau x BuildingDef.hpPerLevel (Tour :
 *  niveau propre a l'exemplaire), puis, pour un batiment a RANG de type (portee 'run'), x (1 + 15 % par rang)
 *  (2026-11-30, decision d'Antoine, buildingRankHpFactor). Egal a la base au N1. */
export function effectiveBuildingMaxHp(buildingId: string, level: number): number {
  const def = getBuilding(buildingId);
  return Math.round((def.maxHp + level * (def.hpPerLevel ?? 0)) * buildingRankHpFactor(buildingId, level));
}

/** Facteur de PV du RANG (2026-11-30) : 1 + BUILDING_RANK_HP_PERCENT / 100 x niveau pour un batiment a rang de type
 *  (portee 'run', pieces de mur comprises), 1 sinon (Tour, Mine : niveau propre a l'exemplaire). `level` : niveau
 *  interne (0 au N1). */
export function buildingRankHpFactor(buildingId: string, level: number): number {
  const def = getBuilding(buildingId);
  return def.upgradeGoldCostBase !== undefined && buildingUpgradeScope(buildingId) === 'run' ? 1 + (BUILDING_RANK_HP_PERCENT / 100) * level : 1;
}

/** Degats par tir d'un batiment defensif a son niveau PROPRE (interne x10) :
 *  base + niveau x gain (Tour : 4, 6, 8... points). 0 sans attaque. */
export function effectiveBuildingAttackDamage(buildingId: string, level: number): number {
  const attack = getBuilding(buildingId).attack;
  return attack ? attack.damage + level * attack.damagePerLevel : 0;
}
