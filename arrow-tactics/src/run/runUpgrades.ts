import { BALLISTA_UPGRADE } from '../data/ballistaUpgrade';
import type { MetaProgress } from './metaProgress';

/**
 * Niveaux d'amelioration de la RUN en cours (2026-11-05, Pass 2) : SEULE
 * source des progressions GLOBALES a la run, portee par RunState.upgrades
 * (id -> niveau, jamais sauvegardee, disparait avec la run). Trois familles
 * y cohabitent, chacune reconnue par son id :
 *  - 'ballista' : niveaux repetes de la Baliste (data/ballistaUpgrade.ts) ;
 *  - technologies (data/technologies.ts : 'forge_weapons', 'forge_armor',
 *    'barracks_training') : 1 = acquise (un palier II/III serait un niveau
 *    de plus) ;
 *  - niveaux des batiments producteurs a portee 'run' (id = id du batiment,
 *    data/buildings.ts upgradeScope : 'barracks', 'archery', 'shrine',
 *    'stables') : un seul niveau par type, pour tous les exemplaires.
 * Toutes s'obtiennent par la file temps reel d'un batiment (run/productionOrders.ts),
 * payees a la commande, et sont RETROACTIVES sur les unites presentes
 * (run/playerUnitStats.ts). Mine, Tour et Eglise gardent un niveau propre a
 * chaque exemplaire (OwnedBuilding.level, run/buildingUpgrades.ts).
 */
export type RunUpgradeLevels = Record<string, number>;

/** Niveau AFFICHE au joueur (fiches) : le niveau interne compte les
 *  ameliorations obtenues depuis 0, l'affichage commence a 1. */
export function displayedUpgradeLevel(level: number): number {
  return level + 1;
}

/** Niveau d'une amelioration, 0 si elle n'a jamais ete obtenue. */
export function runUpgradeLevel(levels: Readonly<RunUpgradeLevels>, id: string): number {
  return Object.prototype.hasOwnProperty.call(levels, id) ? (levels[id] ?? 0) : 0;
}

/** Niveau suivant de l'amelioration `id` (deja payee a la commande). */
export function grantRunUpgradeLevel(levels: RunUpgradeLevels, id: string): number {
  const next = runUpgradeLevel(levels, id) + 1;
  levels[id] = next;
  return next;
}

/**
 * Sources de la progression du joueur pour les statistiques effectives :
 * - `talents` : progression PERMANENTE (talents debloques) ;
 * - `upgrades` : niveaux d'amelioration de la RUN (ci-dessus).
 * Construite par main.ts (playerProgression), jamais stockee.
 */
export interface PlayerProgression {
  talents: MetaProgress;
  upgrades: RunUpgradeLevels;
}

// --- Baliste ---------------------------------------------------------------

// Prix du rang suivant : run/ballistaUpgradeEffects.ts (ballistaUpgradeCost, bareme des rangs en pierre + or depuis
// le 2026-11-30 ; 1, 2, 4, 8 or avant).

/** Vrai tant que la Baliste n'a pas atteint BALLISTA_UPGRADE.maxLevel
 *  (N10 depuis le 2026-11-30). */
export function canBallistaLevelUp(level: number): boolean {
  return BALLISTA_UPGRADE.maxLevel === undefined || level < BALLISTA_UPGRADE.maxLevel;
}
