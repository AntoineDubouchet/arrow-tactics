import type { ObstacleDef } from '../config/constants';
import type { Entity } from './entity';
import { crossesTerrainCliff, findBlockingObstacle, isMeleeAttack, targetDistance } from './geometry';

/**
 * Conditions qui autorisent l'attaque de base (2026-11-20, KI-87) : SOURCE UNIQUE pour combatSystem, qui
 * decide du coup, et movementSystem, qui decide de l'arret et du repositionnement. Avant, le deplacement
 * s'arretait sur la seule distance pendant que le combat refusait encore l'attaque : l'unite restait sur
 * place sans jamais frapper. Toutes prennent la position (x, z) de l'attaquant en parametre : la meme regle
 * juge l'endroit ou il se tient et un point de tir qu'il envisage.
 */
type Attacker = Pick<Entity, 'stats'>;
type AttackTarget = Pick<Entity, 'x' | 'z' | 'wall' | 'stats' | 'footprintObstacle'>;

/** Cible a portee de l'attaque de base depuis (x, z) : bord a bord, jusqu'a la ligne d'une piece de mur. */
export function inBasicAttackRange(e: Attacker, x: number, z: number, target: AttackTarget): boolean {
  return targetDistance(x, z, target) <= e.stats.attackRange + target.stats.radius;
}

/** Relief : une falaise separe un attaquant de corps a corps place en (x, z) de sa cible (aucun contact). */
export function meleeCliffBetween(e: Attacker, x: number, z: number, target: AttackTarget, obstacles: ObstacleDef[]): boolean {
  return isMeleeAttack(e.stats) && crossesTerrainCliff(x, z, target.x, target.z, obstacles);
}

/** Premier obstacle qui coupe la ligne de tir de (x, z) vers la cible, ou null : les obstacles
 *  `blocksShots === false` (palissades, portes, eau, arbres, falaises) ne comptent pas, ni l'emprise de la
 *  cible elle-meme (sim/geometry.ts, findBlockingObstacle). */
export function shotBlocker(x: number, z: number, target: AttackTarget, obstacles: ObstacleDef[]): ReturnType<typeof findBlockingObstacle> {
  return findBlockingObstacle(x, z, target.x, target.z, obstacles, target.footprintObstacle, true);
}
