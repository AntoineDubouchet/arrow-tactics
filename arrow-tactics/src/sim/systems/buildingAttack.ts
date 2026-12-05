import { dist } from '../../core/math';
import { applyDamageToEntity, type DamageType } from '../damage';
import { targetDistance } from '../geometry';
import { predictBallistaAimPoint } from '../ballistaAuto';
import { visionRadiusOf } from '../vision';
import type { BuildingAttackState, Entity, Team } from '../entity';

/**
 * Tir automatique des batiments defensifs (Tour) : chaque batiment vivant
 * dote d'une attaque (Entity.buildingAttack) vise l'unite adverse vivante la
 * plus proche a sa portee, conserve cette cible tant qu'elle reste valide et
 * a portee, et tire une SALVE a chaque fin de recharge.
 *
 * Contrairement a l'Archer (degats appliques au tir, fleche purement
 * cosmetique, voir combatSystem), la fleche est SIMULEE : elle vole pendant
 * distance / vitesse et les degats s'appliquent a l'IMPACT, via
 * applyDamageToEntity.
 *
 * SALVE ETALEE ET TIR NON GUIDE (2026-12-04, demande d'Antoine : « la tour est
 * actuellement trop forte ») :
 *  - les fleches d'une salve partent l'une apres l'autre, a un delai moyen
 *    (BuildingAttackState.shotDelay) avec un ecart au hasard ; la recharge
 *    compte depuis la 1re fleche, et la salve suivante ne part jamais avant la
 *    fin de la precedente (au plus tot au pas suivant sa derniere fleche) ;
 *  - chaque fleche fait `damageFactor` fois les degats de la precedente ;
 *  - tir non guide (`aimSpread` non nul) : la fleche vise la position
 *    ANTICIPEE de sa cible a l'arrivee (vitesse actuelle de la cible, meme
 *    calcul que la Baliste automatique), plus un ecart au hasard dans un
 *    disque de rayon `aimSpread` ; a l'arrivee, elle touche l'ennemi dont le
 *    corps couvre ce point (le plus proche du point s'il y en a plusieurs),
 *    quel qu'il soit, sinon elle est ratee ;
 *  - chaque fleche recoit un ecart au hasard de vitesse (`speedJitter`).
 * Hasard : RNG du World seulement (deterministe a graine egale). Sans ces
 * reglages (delai 0, facteur 1, aimSpread null), comportement d'avant : toute
 * la salve au meme pas, fleche attachee a sa cible (touchee si elle vit
 * encore a l'arrivee, perdue sinon).
 *
 * Pas de ligne de tir (la fleche part des creneaux). Egalite de distance :
 * plus petit id d'entite.
 */

/** Fleche en vol. `prevElapsed` sert a l'interpolation du rendu. */
export interface BuildingProjectile {
  id: number;
  attackerId: number;
  /** Cible VISEE (tir non guide : elle peut ne pas etre touchee, et un autre ennemi peut l'etre). */
  targetId: number;
  fromX: number;
  fromZ: number;
  prevElapsed: number;
  elapsed: number;
  duration: number;
  damage: number;
  /** Equipe du tireur (la Tour peut etre detruite pendant le vol). */
  team: Team;
  /** Tir non guide : point d'arrivee au sol, fixe au tir ; absent : fleche attachee a sa cible. */
  aimX?: number;
  aimZ?: number;
}

export type BuildingAttackEvent =
  | { kind: 'fired'; attackerId: number; targetId: number; projectileId: number }
  /** `targetId` : ennemi touche, sinon cible visee ; `x`, `z` : point d'arrivee. */
  | { kind: 'impact'; attackerId: number; targetId: number; projectileId: number; hit: boolean; damageType: DamageType; x: number; z: number };

/** Cible permise : unite adverse vivante, ni garde de camp neutre AU CALME ni objet destructible (2026-12-05, meme
 *  regle que le ciblage automatique des unites, sim/systems/targeting.ts inHuntZone : un camp au calme ne se combat
 *  que sur ordre d'attaque ; avant, une Tour a moins de sa portee d'un camp tirait sans fin sur ses gardes, meme dans
 *  le brouillard, et ses archers restaient en combat). */
function isValidTarget(attacker: Entity, e: Entity | undefined): e is Entity {
  return e !== undefined && e.alive && e.team !== attacker.team && !e.isBuilding && !e.campGuard?.calm && e.destructible === null;
}

/** Portee EFFECTIVE d'un batiment qui tire (2026-12-05, regle d'Antoine : « pour les unites a distance, toujours une
 *  case de moins que la vision pour la portee d'attaque », comme maximum ; son choix pour la Tour : plafonnee a sa portee
 *  de 25) : la plus petite de sa portee (BuildingAttackState.rangeTiles) et de sa vision moins une case
 *  (sim/vision.ts : Tour 18 + 2 cases par rang, donc 17, 19, 21, 23 puis 25 du N5 au N10). 0 sans attaque. */
export function buildingAttackReach(e: Entity): number {
  return e.buildingAttack ? Math.min(e.buildingAttack.rangeTiles, visionRadiusOf(e) - 1) : 0;
}

function inRange(attacker: Entity, target: Entity, rangeTiles: number): boolean {
  return targetDistance(attacker.x, attacker.z, target) <= Math.min(rangeTiles, visionRadiusOf(attacker) - 1) + target.stats.radius;
}

/** Cible de la fleche de rang `k` d'une salve : la cible suivie, puis les autres ennemis a portee les plus proches (a
 *  distance egale, le plus petit id), une fleche chacun ; s'il y a moins d'ennemis que de fleches, les suivantes
 *  reprennent les memes cibles dans le meme ordre. Relue au depart de CHAQUE fleche (salve etalee). */
function volleyTarget(attacker: Entity, attack: BuildingAttackState, entities: readonly Entity[], tracked: Entity, k: number): Entity {
  if (k === 0 || attack.arrows <= 1) return tracked;
  const others: { e: Entity; d: number }[] = [];
  for (const other of entities) {
    if (other === tracked || !isValidTarget(attacker, other) || !inRange(attacker, other, attack.rangeTiles)) continue;
    others.push({ e: other, d: dist(attacker.x, attacker.z, other.x, other.z) });
  }
  others.sort((a, b) => a.d - b.d || a.e.id - b.e.id);
  const volley = [tracked, ...others.slice(0, attack.arrows - 1).map((o) => o.e)];
  return volley[k % volley.length]!;
}

/** Ennemi de l'equipe `team` dont le corps couvre le point (x, z) : le plus proche du point, puis le plus petit id. */
function bodyAt(entities: readonly Entity[], team: Team, x: number, z: number): Entity | undefined {
  let best: Entity | undefined;
  let bestDist = Infinity;
  for (const e of entities) {
    if (!e.alive || e.team === team || e.isBuilding || e.campGuard?.calm || e.destructible !== null) continue;
    const d = dist(x, z, e.x, e.z);
    if (d > e.stats.radius) continue;
    if (d < bestDist || (d === bestDist && best !== undefined && e.id < best.id)) {
      best = e;
      bestDist = d;
    }
  }
  return best;
}

export function buildingAttackSystem(
  entities: readonly Entity[],
  lookup: (id: number) => Entity | undefined,
  projectiles: BuildingProjectile[],
  dt: number,
  nextProjectileId: () => number,
  rng: () => number,
): BuildingAttackEvent[] {
  const events: BuildingAttackEvent[] = [];

  // Vols en cours (y compris ceux d'une Tour detruite depuis) : impact a la fin de la duree.
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i]!;
    p.prevElapsed = p.elapsed;
    p.elapsed += dt;
    if (p.elapsed < p.duration) continue;
    // Carreau de Baliste, fleche de Tour : degats PHYSIQUES (2026-11-05).
    if (p.aimX !== undefined && p.aimZ !== undefined) {
      // Non guidee : touche ce qui se trouve au point d'arrivee.
      const struck = bodyAt(entities, p.team, p.aimX, p.aimZ);
      if (struck) applyDamageToEntity(struck, p.damage, 'physical');
      events.push({ kind: 'impact', attackerId: p.attackerId, targetId: struck?.id ?? p.targetId, projectileId: p.id, hit: struck !== undefined, damageType: 'physical', x: p.aimX, z: p.aimZ });
    } else {
      const target = lookup(p.targetId);
      const hit = target !== undefined && target.alive;
      if (hit) applyDamageToEntity(target, p.damage, 'physical');
      events.push({ kind: 'impact', attackerId: p.attackerId, targetId: p.targetId, projectileId: p.id, hit, damageType: 'physical', x: target?.x ?? p.fromX, z: target?.z ?? p.fromZ });
    }
    projectiles.splice(i, 1);
  }

  const fire = (e: Entity, attack: BuildingAttackState, t: Entity, k: number): void => {
    const speed = attack.projectileSpeed * (attack.speedJitter > 0 ? 1 + attack.speedJitter * (2 * rng() - 1) : 1);
    let aimX: number | undefined;
    let aimZ: number | undefined;
    let distance = dist(e.x, e.z, t.x, t.z);
    if (attack.aimSpread !== null) {
      const aim = predictBallistaAimPoint(e.x, e.z, t, speed, dt);
      const angle = 2 * Math.PI * rng();
      const radius = attack.aimSpread * Math.sqrt(rng());
      aimX = aim.x + Math.cos(angle) * radius;
      aimZ = aim.z + Math.sin(angle) * radius;
      distance = dist(e.x, e.z, aimX, aimZ);
    }
    const projectile: BuildingProjectile = {
      id: nextProjectileId(),
      attackerId: e.id,
      targetId: t.id,
      fromX: e.x,
      fromZ: e.z,
      prevElapsed: 0,
      elapsed: 0,
      duration: Math.max(0.05, distance / speed),
      damage: Math.round(attack.damage * Math.pow(attack.damageFactor, k)),
      team: e.team,
      ...(aimX !== undefined && aimZ !== undefined ? { aimX, aimZ } : {}),
    };
    projectiles.push(projectile);
    events.push({ kind: 'fired', attackerId: e.id, targetId: t.id, projectileId: projectile.id });
  };
  const shotDelay = (attack: BuildingAttackState): number => attack.shotDelay + (attack.shotDelayJitter > 0 ? attack.shotDelayJitter * (2 * rng() - 1) : 0);

  for (const e of entities) {
    const attack = e.buildingAttack;
    // Chantier : la Tour ne tire pas tant qu'elle n'est pas construite.
    if (!attack || e.construction) continue;
    // Detruite (ou a 0 PV ce tick, avant deathSystem) : plus aucun tir, cible et salve oubliees.
    if (!e.alive || e.hp <= 0) {
      attack.targetId = null;
      attack.volley = null;
      continue;
    }
    attack.timer = Math.max(0, attack.timer - dt);

    let target = attack.targetId !== null ? lookup(attack.targetId) : undefined;
    if (!isValidTarget(e, target) || !inRange(e, target, attack.rangeTiles)) {
      target = undefined;
      let bestDist = Infinity;
      for (const other of entities) {
        if (!isValidTarget(e, other) || !inRange(e, other, attack.rangeTiles)) continue;
        const d = dist(e.x, e.z, other.x, other.z);
        if (d < bestDist || (d === bestDist && target !== undefined && other.id < target.id)) {
          target = other;
          bestDist = d;
        }
      }
    }
    attack.targetId = target?.id ?? null;

    if (attack.volley) {
      // Salve en cours : fleches suivantes a leur heure ; plus aucun ennemi a portee : la salve s'arrete.
      if (!target) {
        attack.volley = null;
        continue;
      }
      attack.volley.timer -= dt;
      while (attack.volley && attack.volley.timer <= 0) {
        const k: number = attack.volley.next;
        fire(e, attack, volleyTarget(e, attack, entities, target, k), k);
        if (k + 1 >= attack.arrows) attack.volley = null;
        else attack.volley = { next: k + 1, timer: attack.volley.timer + shotDelay(attack) };
      }
      continue;
    }
    if (!target || attack.timer > 0) continue;

    fire(e, attack, target, 0);
    attack.timer = attack.cooldownSeconds;
    if (attack.arrows > 1) {
      if (attack.shotDelay > 0) attack.volley = { next: 1, timer: shotDelay(attack) };
      else for (let k = 1; k < attack.arrows; k++) fire(e, attack, volleyTarget(e, attack, entities, target, k), k);
    }
  }

  return events;
}
