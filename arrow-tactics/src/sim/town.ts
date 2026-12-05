import { buildingRequiredTownLevel } from '../data/buildings';
import { heroLevelForXp, heroXpForKill, TOWN_XP_DEPOSIT_UNITS } from '../data/hero';
import { normalizeUnitLevel } from '../data/unitLevels';
import type { Entity } from './entity';
import type { CargoEvent } from './systems/cargo';
import { refreshHeroStats, type HeroEvent } from './systems/hero';

/**
 * Progression de la VILLE (2026-11-21, G63, demande d'Antoine) : l'experience et le niveau appartiennent a
 * la ville du joueur pour la partie en cours, plus a un Heros. Etat de simulation (World.town), remis a zero
 * avec le monde (World.clear : nouvelle partie). Regles :
 *  - la ville commence au niveau 1, sans experience, et en gagne sans aucun Heros recrute ;
 *  - toute unite ennemie (vague, garde de camp) qui meurt donne heroXpForKill (data/hero.ts) UNE fois, qui
 *    que soit son tueur (armee, Baliste, Heros : le camp adverse ne meurt que de la main du joueur), quel que
 *    soit le nombre de Heros ; ni batiment ni objet destructible (baril) ;
 *  - niveau = courbe des Heros (HERO_LEVELS, heroLevelForXp), plafonnee au niveau 10 depuis le 2026-12-05
 *    (HERO_MAX_LEVEL, comme l'Hotel de ville N10) ; tous les Heros du joueur ont le niveau de la
 *    ville : un Heros recrute la rejoint (World.recruitHero), les autres suivent chaque montee de niveau
 *    (syncHeroWithTown : stats du niveau, PV et mana augmentes du meme ecart pour un Heros debout) ;
 *  - depuis le 2026-11-30 (demande d'Antoine), 1 XP par tranche de 10 ressources DEPOSEES par un Villageois du joueur
 *    (depositTownXpSystem, TOWN_XP_DEPOSIT_UNITS) ; aucune autre source (ni construction, ni fin de vague, ni le Heros).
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

/** Depots du pas (2026-11-30, demande d'Antoine) : chaque Villageois du joueur qui depose des ressources ajoute la
 *  quantite deposee (evenements `cargoDeposit`) a `remainder` ; la ville gagne 1 XP par tranche de
 *  TOWN_XP_DEPOSIT_UNITS, le reste attend les depots suivants. Le Heros n'en donne pas. Renvoie le nouveau reste. */
export function depositTownXpSystem(cargoEvents: readonly CargoEvent[], lookup: (id: number) => Entity | undefined, remainder: number, town: TownProgress, entities: readonly Entity[], heroEvents: HeroEvent[], townEvents: TownEvent[]): number {
  let rest = remainder;
  for (const ev of cargoEvents) {
    if (ev.type !== 'cargoDeposit') continue;
    const e = lookup(ev.entityId);
    if (!e || e.team !== 'player' || !e.worker || e.hero) continue;
    rest += ev.amount;
    const xp = Math.floor(rest / TOWN_XP_DEPOSIT_UNITS);
    if (xp <= 0) continue;
    rest -= xp * TOWN_XP_DEPOSIT_UNITS;
    gainTownXp(town, entities, xp, null, heroEvents, townEvents);
  }
  return rest;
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
