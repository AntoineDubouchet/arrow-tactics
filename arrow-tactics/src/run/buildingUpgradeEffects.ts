import { BUILDING_RANK_HP_PERCENT, buildingUpgradeScope, getBuilding } from '../data/buildings';
import { VISION_RADIUS } from '../data/vision';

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

/** PV max d'un batiment possede a son niveau EFFECTIF (interne x10) : base + niveau x BuildingDef.hpPerLevel (aucun
 *  type aujourd'hui ; la Tour jusqu'au 2026-11-30), puis, pour un batiment a RANG de type (portee 'run'), x (1 + 15 % par rang)
 *  (2026-11-30, decision d'Antoine, buildingRankHpFactor). Egal a la base au N1. */
export function effectiveBuildingMaxHp(buildingId: string, level: number): number {
  const def = getBuilding(buildingId);
  return Math.round((def.maxHp + level * (def.hpPerLevel ?? 0)) * buildingRankHpFactor(buildingId, level));
}

/** Facteur de PV du RANG (2026-11-30) : 1 + BUILDING_RANK_HP_PERCENT / 100 x niveau pour un batiment a rang de type
 *  (portee 'run', pieces de mur et Tour comprises), 1 sinon (Mine : niveau propre a l'exemplaire). `level` : niveau
 *  interne (0 au N1). */
export function buildingRankHpFactor(buildingId: string, level: number): number {
  const def = getBuilding(buildingId);
  return (def.upgradeGoldCostBase !== undefined || def.upgradeCostLadder !== undefined) && buildingUpgradeScope(buildingId) === 'run' ? 1 + (BUILDING_RANK_HP_PERCENT / 100) * level : 1;
}

/** Degats par fleche d'un batiment defensif a son niveau `level` (interne x10, arrondis a l'entier) : base x (1 +
 *  % par rang x niveau) (2026-11-30, Tour : 30 au N1, 31,5 au N2, 43,5 au N10). 0 sans attaque. */
export function effectiveBuildingAttackDamage(buildingId: string, level: number): number {
  const attack = getBuilding(buildingId).attack;
  return attack ? Math.round(attack.damage * (1 + ((attack.damagePercentPerLevel ?? 0) / 100) * level)) : 0;
}

/** Attaque EFFECTIVE d'un batiment defensif a son niveau `level` (2026-11-30, rangs de la Tour) : degats par fleche,
 *  recharge (recharge de base / (1 + % de vitesse x niveau) : 2,5 s au N1, 1,72 s au N10) et fleches par salve (1 +
 *  gain x niveau). null sans attaque. Valeurs resolues donnees a la simulation (World.spawnBuilding,
 *  World.applyBuildingStats). */
export function effectiveBuildingAttack(buildingId: string, level: number): { damage: number; cooldownSeconds: number; arrows: number } | null {
  const attack = getBuilding(buildingId).attack;
  if (!attack) return null;
  return {
    damage: effectiveBuildingAttackDamage(buildingId, level),
    cooldownSeconds: attack.cooldownSeconds / (1 + ((attack.attackSpeedPercentPerLevel ?? 0) / 100) * level),
    arrows: 1 + (attack.arrowsPerLevel ?? 0) * level,
  };
}

/** Portee EFFECTIVE d'un batiment qui tire au rang `level` (interne, 0 au N1 ; 2026-12-05, regle d'Antoine) : sa
 *  portee, au plus sa vision moins une case (Tour : 18 + 2 cases par rang de Tour, donc 17, 19, 21, 23, puis 25 du N5
 *  au N10). Meme regle que la simulation (sim/systems/buildingAttack.ts buildingAttackReach). null sans attaque. */
export function effectiveBuildingAttackRange(buildingId: string, level: number): number | null {
  const def = getBuilding(buildingId);
  if (!def.attack) return null;
  const vision = (buildingId === 'tower' ? VISION_RADIUS.tower : VISION_RADIUS.building) + (def.buildingVisionPerLevel ?? 0) * level;
  return Math.min(def.attack.rangeTiles, vision - 1);
}

/** Hauteur VISUELLE de depart des fleches d'un batiment defensif dont le modele montre le niveau `level` (interne) :
 *  BuildingAttackConfig.launchHeightByLevel, sinon launchHeight. 0 sans attaque. Rendu seulement. */
export function buildingAttackLaunchHeight(buildingId: string, level: number): number {
  const attack = getBuilding(buildingId).attack;
  if (!attack) return 0;
  return attack.launchHeightByLevel?.[level] ?? attack.launchHeight;
}
