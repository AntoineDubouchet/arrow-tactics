import { BUILDINGS } from '../data/buildings';
import type { CargoResource } from '../data/resources';
import { runUpgradeLevel, type RunUpgradeLevels } from './runUpgrades';
import { roundGold, type RunState } from './runState';

/**
 * BONUS DE DEPOT (2026-11-29, decision d'Antoine) : le rang d'un type de batiment ajoute un pourcentage a la quantite
 * CREDITEE au stock quand un porteur (Villageois ou Heros) depose une ressource, dans toute la ville et quel que soit
 * le point de collecte qui l'accepte (Hotel de ville compris). C'est la ressource deposee qui decide : Scierie, bois ;
 * Camp de mineur, pierre et or extrait (BuildingDef.depositBonusPerLevel, +20 % par rang apres le N1) ; la nourriture
 * n'a aucun bonus. Le bonus s'applique une seule fois, au depot ; plusieurs exemplaires donnent le meme bonus qu'un
 * seul (le rang est celui du TYPE, RunState.upgrades). 10 unites deposees : 10 au N1, 12 au N2, 14 au N3, 28 au N10.
 *
 * Stock entier (bois, pierre, nourriture) : la part fractionnaire est gardee par ressource, en centiemes
 * (RunState.depositRemainders), et rendue quand elle atteint une unite : cinq depots de 1 au N2 creditent 6. L'or
 * (or extrait) garde ses dixiemes dans le stock (roundGold) : pas de reste. Calcul en entiers : aucune derive.
 * Pur de tout DOM : appele par l'orchestration (main.ts) a chaque depot de la simulation (`cargoDeposit`), qui ne
 * connait pas ce bonus.
 */

/** Pourcentage credite pour un depot de `resource` (100 = sans bonus) : 100 + somme, sur les types qui majorent cette
 *  ressource, de leur pourcentage par niveau x leur niveau de run (niveau interne : 0 au N1). */
export function depositPercent(levels: Readonly<RunUpgradeLevels>, resource: CargoResource): number {
  let percent = 100;
  for (const def of Object.values(BUILDINGS)) {
    const bonus = def.depositBonusPerLevel;
    if (bonus && bonus.resources.includes(resource)) percent += bonus.percent * runUpgradeLevel(levels, def.id);
  }
  return percent;
}

/** Quantite creditee pour `amount` unites ENTIERES deposees au pourcentage `percent`, avec le reste precedent
 *  `remainder` (centiemes) : unites entieres creditees et nouveau reste (0 a 99 centiemes). */
export function creditedWithRemainder(amount: number, percent: number, remainder: number): { credited: number; remainder: number } {
  const total = Math.round(amount * percent) + remainder;
  const credited = Math.floor(total / 100);
  return { credited, remainder: total - credited * 100 };
}

/** Depot de `amount` unites de `resource` par un porteur : quantite a crediter au stock (or pour l'or extrait), le
 *  bonus du rang compris ; met a jour le reste de la ressource dans `run`. */
export function depositCredit(run: Pick<RunState, 'upgrades' | 'depositRemainders'>, resource: CargoResource, amount: number): number {
  const percent = depositPercent(run.upgrades, resource);
  if (resource === 'minedGold') return roundGold((amount * percent) / 100);
  const remainders = (run.depositRemainders ??= {});
  const { credited, remainder } = creditedWithRemainder(amount, percent, remainders[resource] ?? 0);
  remainders[resource] = remainder;
  return credited;
}
