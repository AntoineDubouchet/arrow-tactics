import { campVisionRadius, VISION_RADIUS } from '../data/vision';
import type { Entity, Team } from './entity';

/**
 * Vision GAMEPLAY (2026-11-01, Hero RTS) : un point est vu par un camp s'il
 * est dans le rayon de vision d'une de ses entites vivantes. Calculee depuis
 * les positions SIMULEES, deterministe, sans occlusion (arbres, falaises) ;
 * jamais derivee du brouillard du rendu (render/fogOfWar.ts). Sert aux
 * acquisitions automatiques de cible (Baliste en mode AUTO).
 */
export function visionRadiusOf(e: Entity): number {
  // Heros : rayon resolu de son kit (Paladin 16,38 depuis le 2026-11-21, data/heroes.ts).
  if (e.hero) return e.hero.visionRadius;
  // Rangs de la Tour (2026-11-30) : cases ajoutees a tout batiment termine du camp (Entity.visionBonus), chantiers exclus.
  const bonus = e.isBuilding ? (e.visionBonus ?? 0) : 0;
  if (e.unitId === 'ballista') return campVisionRadius(VISION_RADIUS.ballista) + bonus;
  if (e.unitId === 'townhall') return campVisionRadius(VISION_RADIUS.townhall) + bonus;
  if (e.isBuilding && e.construction) return VISION_RADIUS.site;
  if (e.unitId === 'tower') return VISION_RADIUS.tower + bonus;
  if (e.isBuilding) return VISION_RADIUS.building + bonus;
  return VISION_RADIUS.unit;
}

/** Test « ce point est-il vu par `team` ? » pour l'etat courant des entites
 *  (sources relevees une fois a l'appel). */
export function teamVision(entities: readonly Entity[], team: Team): (x: number, z: number) => boolean {
  const sources = entities.filter((e) => e.alive && e.team === team).map((e) => ({ x: e.x, z: e.z, r2: visionRadiusOf(e) ** 2 }));
  return (x, z) => sources.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 <= s.r2);
}
