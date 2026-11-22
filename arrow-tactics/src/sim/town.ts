import { buildingRequiredTownLevel } from '../data/buildings';
import { heroLevelForXp, heroXpForKill } from '../data/hero';
import { normalizeUnitLevel } from '../data/unitLevels';
import type { Entity } from './entity';
import { refreshHeroStats, type HeroEvent } from './systems/hero';

/**
 * Progression de la VILLE (2026-11-21, G63, demande d'Antoine) : l'experience et le niveau appartiennent a
 * la ville du joueur pour la partie en cours, plus a un Heros. Etat de simulation (World.town), remis a zero
 * avec le monde (World.clear : nouvelle partie). Regles :
 *  - la ville commence au niveau 1, sans experience, et en gagne sans aucun Heros recrute ;
 *  - toute unite ennemie (vague, garde de camp) qui meurt donne heroXpForKill (data/hero.ts) UNE fois, qui
 *    que soit son tueur (armee, Baliste, Heros : le camp adverse ne meurt que de la main du joueur), quel que
 *    soit le nombre de Heros ; ni batiment ni objet destructible (baril) ;
 *  - niveau = courbe des Heros (HERO_LEVELS, heroLevelForXp) ; tous les Heros du joueur ont le niveau de la
 *    ville : un Heros recrute la rejoint (World.recruitHero), les autres suivent chaque montee de niveau
 *    (syncHeroWithTown : stats du niveau, PV et mana augmentes du meme ecart pour un Heros debout) ;
 *  - aucune autre source d'experience (ni construction, ni recolte, ni fin de vague).
 * Les points de talent permanents (run/meta) restent distincts.
 */
export interface TownProgress {
  /** Experience totale de la ville. */
  xp: number;
  /** Niveau de la ville (1 a HERO_MAX_LEVEL). */
  level: number;
}

export function createTownProgress(): TownProgress {
  return { xp: 0, level: 1 };
}

/** Evenements de la ville d'un pas (World.townEvents) : gain d'experience (mort qui l'a rapportee) et
 *  montee de niveau (une par niveau franchi). */
export type TownEvent =
  | { type: 'xp'; amount: number; xp: number; sourceId: number | null }
  | { type: 'levelUp'; level: number };

/** Vrai si la ville a le niveau requis pour commencer `buildingId` (BuildingDef.requiredTownLevel). */
export function isBuildingUnlocked(town: Readonly<TownProgress>, buildingId: string): boolean {
  return town.level >= buildingRequiredTownLevel(buildingId);
}

/** Aligne un Heros sur la ville : experience affichee, niveau, niveau d'unite et stats du niveau. Un Heros
 *  debout gagne le meme ecart de PV et de mana que leur maximum (montee de niveau) ; a terre, ses valeurs
 *  restent proportionnelles (0 PV : il revient a pleins PV, heroRespawnSystem). */
export function syncHeroWithTown(e: Entity, town: Readonly<TownProgress>, heroEvents: HeroEvent[]): void {
  const h = e.hero;
  if (!h) return;
  h.xp = town.xp;
  if (h.level === town.level) return;
  const up = town.level > h.level;
  h.level = town.level;
  e.level = normalizeUnitLevel(town.level);
  refreshHeroStats(e, e.alive ? 'add' : 'ratio');
  if (up && e.alive) heroEvents.push({ type: 'levelUp', heroId: e.id, level: h.level });
}

/** Ajoute `amount` points a la ville ; montee(s) de niveau immediate(s), suivies par tous les Heros du
 *  joueur. `sourceId` : entite dont la mort a rapporte l'experience (null : autre origine, outils). */
export function gainTownXp(town: TownProgress, entities: readonly Entity[], amount: number, sourceId: number | null, heroEvents: HeroEvent[], townEvents: TownEvent[]): void {
  if (amount <= 0) return;
  town.xp += amount;
  townEvents.push({ type: 'xp', amount, xp: town.xp, sourceId });
  const target = heroLevelForXp(town.xp).level;
  while (town.level < target) {
    town.level++;
    townEvents.push({ type: 'levelUp', level: town.level });
  }
  for (const e of entities) if (e.hero && e.team === 'player') syncHeroWithTown(e, town, heroEvents);
}

/** Morts du pas (apres deathSystem) : chaque unite ennemie tombee rapporte son experience a la ville, une
 *  seule fois. */
export function townXpSystem(entities: readonly Entity[], aliveBefore: ReadonlySet<number>, town: TownProgress, heroEvents: HeroEvent[], townEvents: TownEvent[]): void {
  for (const dead of entities) {
    if (dead.alive || !aliveBefore.has(dead.id)) continue;
    if (dead.team === 'player' || dead.isBuilding || dead.destructible !== null || dead.hero) continue;
    gainTownXp(town, entities, heroXpForKill(dead.unitId), dead.id, heroEvents, townEvents);
  }
}
