import { BUILDING_RANK_HP_PERCENT, BUILDINGS } from '../data/buildings';

/**
 * ANNONCE D'UNE MONTEE DE NIVEAU DE LA VILLE (2026-12-04, demande d'Antoine : « Il faut rajouter un effet plus visuel
 * lors du passage de niveau. Il faut que le joueur le sache ») : ce que le niveau `level` apporte, en lignes courtes,
 * lu dans les donnees (rien d'invente), pour la banniere du centre de l'ecran (ui/townLevelBanner.ts) :
 *  - l'Hotel de ville prend le rang du niveau (BuildingDef.rankFollowsTownLevel, jusqu'a son rang maximum) : ses
 *    effets de rang (PV, recrutement, recolte) ;
 *  - les rangs de ce niveau deviennent achetables pour les autres batiments (le rang N demande la ville au niveau N,
 *    run/buildingUpgrades.ts upgradeRequiredTownLevel), tant qu'un batiment a encore ce rang ;
 *  - batiments debloques a ce niveau (BuildingDef.requiredTownLevel ; aucun aujourd'hui) ;
 *  - Heros du joueur, qui ont le niveau de la ville (`heroCount` : Heros recrutes).
 */
export function townLevelUpNews(level: number, heroCount: number): string[] {
  const lines: string[] = [];
  const rank = level - 1;
  for (const def of Object.values(BUILDINGS)) {
    if (!def.rankFollowsTownLevel || rank > (def.maxUpgradeLevel ?? Infinity)) continue;
    const parts = [`PV +${BUILDING_RANK_HP_PERCENT} %`];
    if (def.harvestSpeedPerLevel) parts.push(`récolte +${def.harvestSpeedPerLevel.percent} %`);
    if (def.recruitSpeedPerLevel) parts.push(`recrutement +${def.recruitSpeedPerLevel.percent} %`);
    lines.push(`${def.displayName} N${level} : ${parts.join(', ')}`);
  }
  const rankOpen = Object.values(BUILDINGS).some((d) => !d.rankFollowsTownLevel && d.upgradeScope === 'run' && (d.upgradeCostLadder !== undefined || d.upgradeGoldCostBase !== undefined) && rank <= (d.maxUpgradeLevel ?? Infinity));
  if (level > 1 && rankOpen) lines.push(`Améliorations N${level} disponibles pour tes bâtiments`);
  const unlocked = Object.values(BUILDINGS).filter((d) => d.requiredTownLevel === level && level > 1).map((d) => d.displayName);
  if (unlocked.length > 0) lines.push(`Nouveau : ${unlocked.join(', ')}`);
  if (heroCount > 0) lines.push(heroCount === 1 ? `Ton Héros passe au niveau ${level}` : `Tes Héros passent au niveau ${level}`);
  return lines;
}
