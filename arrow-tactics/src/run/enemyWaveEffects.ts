import { HP_PER_PIP } from '../config/constants';
import { getEnemyWaveUpgradeDef } from '../data/enemyWaveUpgrades';
import { getUnit, type UnitStats } from '../data/units';

/**
 * Niveau de renforcement applique aux unites ENNEMIES (voir
 * data/enemyWaveUpgrades.ts) — un mecanisme SEPARE de la progression du
 * joueur, purement fonction du numero de vague, sans plafond. Depuis le 2026-12-05 (decision d'Antoine : « les
 * barbares prennent un niveau a chaque vague, ce qui est trop rapide ; fais-leur prendre un niveau general toutes les
 * trois vagues ») : vagues 1 a 3 = niveau 0, 4 a 6 = niveau 1, 7 a 9 = niveau 2, etc. Avant : un niveau toutes les
 * deux vagues (vague 1 = 0, vagues 2-3 = 1, 4-5 = 2).
 */
/** Vagues par niveau de renforcement des ennemis. PROVISOIRE. */
export const ENEMY_WAVES_PER_LEVEL = 3;

export function enemyUpgradeLevelForWave(waveNumber: number): number {
  return Math.max(0, Math.floor((waveNumber - 1) / ENEMY_WAVES_PER_LEVEL));
}

/** Niveau effectivement applique a une unite ennemie apparue en vague
 *  `waveNumber`, ou null si son type n'a pas de renforcement. */
export function enemyUnitUpgradeLevel(unitId: string, waveNumber: number): number | null {
  return getEnemyWaveUpgradeDef(unitId) ? enemyUpgradeLevelForWave(waveNumber) : null;
}

export interface EnemyUnitUpgradeEffects {
  statOverrides: Partial<UnitStats>;
  abilityDamageBonus: number;
}

/** Stats d'une unite ENNEMIE avec le renforcement de sa vague : +hpPerLevel PV
 *  par niveau, +attackPerStep attaque tous les 3 niveaux (data/enemyWaveUpgrades.ts ;
 *  bareme inchange par les refontes du joueur). Type sans renforcement : statOverrides vide. Ne mute JAMAIS
 *  `UNITS` : patch frais a chaque appel. */
export function computeEnemyUnitUpgradeEffects(unitId: string, waveNumber: number): EnemyUnitUpgradeEffects {
  const def = getEnemyWaveUpgradeDef(unitId);
  if (!def) return { statOverrides: {}, abilityDamageBonus: 0 };
  const level = enemyUpgradeLevelForWave(waveNumber);
  const base = getUnit(unitId).stats;
  const attackBonusInternal = Math.floor(level / def.attackEveryLevels) * def.attackPerStep * HP_PER_PIP;

  const statOverrides: Partial<UnitStats> = { maxHp: base.maxHp + def.hpPerLevel * level * HP_PER_PIP };
  let abilityDamageBonus = 0;
  if (attackBonusInternal > 0) {
    if (def.attackTarget === 'stats') statOverrides.damage = base.damage + attackBonusInternal;
    else abilityDamageBonus = attackBonusInternal;
  }
  return { statOverrides, abilityDamageBonus };
}
