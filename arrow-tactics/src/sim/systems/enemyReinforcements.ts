import { obstacleBounds, type ObstacleDef } from '../../config/constants';
import type { Entity } from '../entity';

/**
 * Renforts ennemis (mini-vagues du Mode survie, voir run/enemyWaveGroups.ts).
 * Systeme SIM PUR : decide QUAND un groupe arrive (ticks de simulation) et
 * OU (cases libres de la zone de spawn), jamais QUELLES STATS il recoit —
 * main.ts consomme World.enemyReinforcementSpawns et appelle World.spawn
 * avec les stats de la vague, comme pour la production des batiments.
 */

/** Unite prevue et sa position de formation souhaitee (centre de case). */
export interface EnemyReinforcementUnit {
  unitId: string;
  x: number;
  z: number;
}

/** Rectangle (monde) dans lequel les groupes peuvent apparaitre. */
export interface EnemySpawnZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Plan d'une vague, deja resolu par l'appelant (aucun calcul de gameplay ici). */
export interface EnemyReinforcementPlan {
  groups: EnemyReinforcementUnit[][];
  /** Ticks entre deux arrivees (le premier groupe arrive au demarrage). */
  delayTicks: number;
  /** Ticks sans aucun ennemi vivant au bout desquels le groupe suivant
   *  arrive sans attendre `delayTicks`. */
  emptyFieldTicks: number;
  zone: EnemySpawnZone;
  /** Zones de repli, dans l'ordre de preference (2026-11-02) : essayees si
   *  `zone` n'a pas assez de cases libres RELIEES au camp. */
  alternateZones?: EnemySpawnZone[];
  /** Vrai (Survie, 2026-11-20, demande d'Antoine) : chaque unite n'apparait que sur une case JAMAIS
   *  EXPLOREE par le joueur, controlee au tick reel de l'apparition (predicat `hidden` de
   *  stepEnemyReinforcements, fourni par World depuis sim/exploration.ts). Sans case admissible :
   *  aucune apparition, le groupe reste du (blockedGroupIndex). */
  unexploredOnly?: boolean;
  /** Etiquette de l'appelant (2026-11-30 : numero de la vague, plusieurs vagues pouvant faire entrer leurs groupes en
   *  meme temps), recopiee telle quelle dans chaque apparition ; jamais lue ici. */
  tag?: number;
}

/** Etat explicite des renforts de la vague en cours. */
export interface EnemyReinforcementState {
  plan: EnemyReinforcementPlan;
  /** Index du prochain groupe a faire apparaitre (= groupes deja apparus). */
  nextGroupIndex: number;
  /** Tick auquel le prochain groupe arrive au plus tard. */
  nextSpawnTick: number;
  /** Premier tick sans ennemi vivant alors que des groupes restent, null
   *  si des ennemis sont en vie. */
  emptySinceTick: number | null;
  /** Groupe du attendu faute de cases reliees au camp dans toutes les zones
   *  (diagnostic, 2026-11-02), null sinon. */
  blockedGroupIndex: number | null;
  /** Groupe bloque : tick de la prochaine tentative (une par seconde, recherche bornee). */
  retryTick: number;
}

/** Ticks entre deux tentatives d'un groupe bloque (1 s a 30 Hz). */
export const BLOCKED_GROUP_RETRY_TICKS = 30;

export interface EnemyReinforcementSpawn {
  groupIndex: number;
  /** EnemyReinforcementPlan.tag du plan d'origine (numero de vague), absent sans etiquette. */
  tag?: number;
  unitId: string;
  x: number;
  z: number;
}

export function createEnemyReinforcementState(plan: EnemyReinforcementPlan, tick: number): EnemyReinforcementState {
  return { plan, nextGroupIndex: 0, nextSpawnTick: tick, emptySinceTick: null, blockedGroupIndex: null, retryTick: tick };
}

export function pendingEnemyGroupCount(state: EnemyReinforcementState): number {
  return state.plan.groups.length - state.nextGroupIndex;
}

/**
 * Fait apparaitre le prochain groupe s'il est du : delai normal atteint OU
 * `emptyFieldTicks` sans aucun ennemi vivant. `reachable` (2026-11-02) :
 * seules les cases RELIEES au camp a pied comptent ; la zone du plan, puis
 * ses zones de repli dans l'ordre. Si aucune n'a assez de cases pour tout le
 * groupe, rien n'apparait et le groupe retente au tick suivant
 * (BLOCKED_GROUP_RETRY_TICKS plus tard sous la regle ci-dessous). `hidden` (2026-11-20) : avec
 * `plan.unexploredOnly`, seules les cases jamais explorees comptent (case
 * par case, a ce tick) ; sans predicat fourni, la regle ne peut pas etre
 * garantie et rien n'apparait. Renvoie les apparitions de ce tick (vide sinon).
 */
export function stepEnemyReinforcements(state: EnemyReinforcementState, tick: number, entities: Entity[], obstacles: ObstacleDef[], reachable: (x: number, z: number) => boolean = () => true, hidden?: (x: number, z: number) => boolean): EnemyReinforcementSpawn[] {
  if (pendingEnemyGroupCount(state) <= 0) return [];

  const enemyAlive = entities.some((e) => e.alive && e.team === 'enemy' && e.countsForDefeat);
  if (enemyAlive) state.emptySinceTick = null;
  else if (state.emptySinceTick === null) state.emptySinceTick = tick;

  const due = tick >= state.nextSpawnTick || (state.emptySinceTick !== null && tick - state.emptySinceTick >= state.plan.emptyFieldTicks);
  if (!due || tick < state.retryTick) return [];

  const group = state.plan.groups[state.nextGroupIndex]!;
  const allowed = state.plan.unexploredOnly ? hidden ?? (() => false) : null;
  let cells: { x: number; z: number }[] | null = null;
  for (const zone of [state.plan.zone, ...(state.plan.alternateZones ?? [])]) {
    // Centre de zone deja explore : zone ecartee sans autre calcul (la liste des zones avance par pas
    // plus petits qu'une zone, la suivante couvre ce qui reste).
    if (allowed && !allowed((zone.minX + zone.maxX) / 2, (zone.minZ + zone.maxZ) / 2)) continue;
    // Zone de repli : le groupe garde sa formation, decalee sur son centre.
    const dx = (zone.minX + zone.maxX - state.plan.zone.minX - state.plan.zone.maxX) / 2;
    const dz = (zone.minZ + zone.maxZ - state.plan.zone.minZ - state.plan.zone.maxZ) / 2;
    cells = findGroupCells(group.map((u) => ({ ...u, x: u.x + dx, z: u.z + dz })), zone, entities, obstacles, reachable, allowed);
    if (cells) break;
  }
  if (!cells) {
    state.blockedGroupIndex = state.nextGroupIndex;
    // Regle « jamais explore » : recherche sur de nombreuses zones, une tentative par seconde. Sinon,
    // comme avant, au tick suivant.
    if (allowed) state.retryTick = tick + BLOCKED_GROUP_RETRY_TICKS;
    return [];
  }
  state.blockedGroupIndex = null;

  const groupIndex = state.nextGroupIndex;
  state.nextGroupIndex++;
  state.nextSpawnTick = tick + state.plan.delayTicks;
  state.emptySinceTick = null;
  const tag = state.plan.tag;
  return group.map((unit, i) => ({ groupIndex, unitId: unit.unitId, x: cells[i]!.x, z: cells[i]!.z, ...(tag !== undefined ? { tag } : {}) }));
}

/**
 * Une case libre par unite du groupe, la plus proche de sa position de
 * formation : case de la zone, sans obstacle collidable (les trous et le
 * hors-carte sont des obstacles "vides", voir World.setMap), reliee au camp
 * (`reachable`), sans entite vivante, et pas deja prise par une unite du
 * meme groupe. `allowed` (2026-11-20) : predicat supplementaire par case
 * (jamais exploree), null sans regle. Ordre stable :
 * distance a la position souhaitee, puis z, puis x. Null si la zone manque
 * de place pour tout le groupe.
 */
function findGroupCells(group: EnemyReinforcementUnit[], zone: EnemySpawnZone, entities: Entity[], obstacles: ObstacleDef[], reachable: (x: number, z: number) => boolean, allowed: ((x: number, z: number) => boolean) | null): { x: number; z: number }[] | null {
  const minTileX = Math.ceil(zone.minX);
  const maxTileX = Math.floor(zone.maxX) - 1;
  const minTileZ = Math.ceil(zone.minZ);
  const maxTileZ = Math.floor(zone.maxZ) - 1;

  // Cases reliees au camp (et admissibles) d'abord : lectures de grille seulement. Une zone qui n'en a
  // pas assez est ecartee avant le parcours des obstacles et des entites.
  const open: { tx: number; tz: number }[] = [];
  for (let tz = minTileZ; tz <= maxTileZ; tz++) {
    for (let tx = minTileX; tx <= maxTileX; tx++) if (reachable(tx + 0.5, tz + 0.5) && (!allowed || allowed(tx + 0.5, tz + 0.5))) open.push({ tx, tz });
  }
  if (open.length < group.length) return null;

  const blocked = new Set<string>();
  const key = (tx: number, tz: number): string => `${tx},${tz}`;
  for (const e of entities) if (e.alive) blocked.add(key(Math.floor(e.x), Math.floor(e.z)));
  // Obstacles de World : tous bloquants (decors exclus par World.setMap).
  for (const o of obstacles) {
    const b = obstacleBounds(o);
    for (let tz = Math.max(minTileZ, Math.floor(b.minZ)); tz <= Math.min(maxTileZ, Math.ceil(b.maxZ) - 1); tz++) {
      for (let tx = Math.max(minTileX, Math.floor(b.minX)); tx <= Math.min(maxTileX, Math.ceil(b.maxX) - 1); tx++) {
        // Case bloquee si son centre est dans l'emprise (meme test que la production).
        const cx = tx + 0.5;
        const cz = tz + 0.5;
        if (cx > b.minX && cx < b.maxX && cz > b.minZ && cz < b.maxZ) blocked.add(key(tx, tz));
      }
    }
  }

  // `open` est trie par z puis x, comme avant.
  const free = open.filter((c) => !blocked.has(key(c.tx, c.tz)));

  const cells: { x: number; z: number }[] = [];
  for (const unit of group) {
    const px = Math.floor(unit.x);
    const pz = Math.floor(unit.z);
    let best = -1;
    let bestScore = Infinity;
    for (let i = 0; i < free.length; i++) {
      const c = free[i]!;
      const score = (c.tx - px) ** 2 + (c.tz - pz) ** 2;
      // `free` est deja trie par z puis x : a score egal, la premiere gagne.
      if (score < bestScore) {
        best = i;
        bestScore = score;
      }
    }
    if (best < 0) return null;
    const cell = free.splice(best, 1)[0]!;
    cells.push({ x: cell.tx + 0.5, z: cell.tz + 0.5 });
  }
  return cells;
}
