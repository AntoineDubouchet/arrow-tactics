import { wallOutwardSide } from '../../core/wallLine';
import { applyDamageToEntity } from '../damage';
import type { Entity } from '../entity';
import { areAllied } from '../relations';

/**
 * PIEUX DEFENSIFS des murs (2026-11-24, G72, demande d'Antoine ; valeurs PROVISOIRES dans data/walls.ts,
 * WALL_SPIKES). Une fois l'amelioration acquise, l'orchestration fournit au monde des parametres deja resolus
 * (World.wallSpikes) : la simulation ne sait pas d'ou ils viennent.
 *
 * Regle : toute unite HOSTILE au proprietaire d'une piece de mur dont le corps touche la ZONE DES PIEUX de cette
 * piece recoit `damage` (degats physiques, voie commune applyDamageToEntity), au plus une fois toutes les
 * `interval` secondes PAR UNITE (Entity.spikeCooldown, decompte a chaque pas, dans la zone ou non) :
 *  - deux pieces qui se rejoignent ne blessent pas deux fois la meme unite ;
 *  - sortir puis rentrer dans la zone ne raccourcit pas l'intervalle ;
 *  - les allies du proprietaire ne sont jamais blesses.
 * Zone d'une piece : rectangle pose sur son segment, du cote EXTERIEUR seulement (core/wallLine.ts,
 * wallOutwardSide : le cote oppose au point interieur du camp), de l'axe du mur jusqu'a `reach` cases — la place
 * reellement occupee par les pieux dessines (render/palisade.ts). Une unite collee au mur cote interieur est a
 * plus de son rayon de ce rectangle : jamais touchee.
 * Piece armee : vivante, batie (ni chantier, ni detruite) ; une PORTE seulement fermee (ouverte : passage libre,
 * aucune zone dans l'ouverture). Les pieux ne changent ni les PV, ni l'emprise, ni la reparation du mur.
 *
 * Cout : les pieces armees sont rangees dans une grille de paves de SPIKE_CELL cases (chaque piece dans les paves
 * que sa zone, elargie d'un rayon de corps, recouvre) ; chaque unite hostile ne regarde que le pave ou elle se
 * trouve. Deterministe : ordre des entites, aucun hasard, temps de la simulation seulement.
 */
export interface WallSpikeParams {
  /** Degats internes par impact. */
  damage: number;
  /** Secondes de simulation entre deux impacts sur une meme unite. */
  interval: number;
  /** Profondeur de la zone depuis l'axe du mur, cote exterieur (cases). */
  reach: number;
  /** Point interieur du camp : les pieux sont du cote oppose. */
  interior: { x: number; z: number };
}

const SPIKE_CELL = 4;
/** Rayon de corps maximal pris en compte pour ranger une piece dans la grille (plus gros corps du jeu : 0,7). */
const SPIKE_BODY_MARGIN = 1;

/** Vrai si la piece de mur `e` porte des pieux actifs : vivante, batie, et, pour une porte, fermee. */
export function isWallSpikeArmed(e: Entity): boolean {
  if (!e.alive || e.hp <= 0 || !e.wall || e.construction) return false;
  const door = e.wall.door;
  return door === null || (door.built && !door.open);
}

/** Vrai si le cercle (x, z, radius) touche la zone des pieux de la piece `wall` (segment A -> B). */
export function touchesWallSpikes(wall: NonNullable<Entity['wall']>, params: Pick<WallSpikeParams, 'reach' | 'interior'>, x: number, z: number, radius: number): boolean {
  const dx = wall.bx - wall.ax;
  const dz = wall.bz - wall.az;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return false;
  const ux = dx / length;
  const uz = dz / length;
  const side = wallOutwardSide(wall, params.interior);
  const px = x - wall.ax;
  const pz = z - wall.az;
  const along = px * ux + pz * uz;
  const out = (px * -uz + pz * ux) * side;
  const ex = along < 0 ? -along : along > length ? along - length : 0;
  const ey = out < 0 ? -out : out > params.reach ? out - params.reach : 0;
  return ex * ex + ey * ey <= radius * radius;
}

const cellKey = (cx: number, cz: number): number => (cx + 4096) * 8192 + (cz + 4096);

export function wallSpikeSystem(entities: readonly Entity[], params: WallSpikeParams, dt: number): void {
  // Intervalle entre deux impacts : decompte pour toutes les unites, dans la zone ou non.
  for (const e of entities) if (e.spikeCooldown > 0) e.spikeCooldown = Math.max(0, e.spikeCooldown - dt);
  // Pieces armees, rangees par pave.
  let grid: Map<number, Entity[]> | null = null;
  const pad = params.reach + SPIKE_BODY_MARGIN;
  for (const e of entities) {
    if (!e.wall || !isWallSpikeArmed(e)) continue;
    grid ??= new Map();
    const w = e.wall;
    const x0 = Math.floor((Math.min(w.ax, w.bx) - pad) / SPIKE_CELL), x1 = Math.floor((Math.max(w.ax, w.bx) + pad) / SPIKE_CELL);
    const z0 = Math.floor((Math.min(w.az, w.bz) - pad) / SPIKE_CELL), z1 = Math.floor((Math.max(w.az, w.bz) + pad) / SPIKE_CELL);
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const key = cellKey(cx, cz);
        const list = grid.get(key);
        if (list) list.push(e);
        else grid.set(key, [e]);
      }
    }
  }
  if (!grid) return;
  for (const u of entities) {
    // 1e-9 : un intervalle de 0,5 s decompte par pas de 1/30 s laisse un residu de virgule flottante.
    if (!u.alive || u.isBuilding || u.hp <= 0 || u.spikeCooldown > 1e-9) continue;
    const near = grid.get(cellKey(Math.floor(u.x / SPIKE_CELL), Math.floor(u.z / SPIKE_CELL)));
    if (!near) continue;
    for (const piece of near) {
      if (areAllied(u.team, piece.team) || !touchesWallSpikes(piece.wall!, params, u.x, u.z, u.stats.radius)) continue;
      applyDamageToEntity(u, params.damage, 'physical');
      u.spikeCooldown = params.interval;
      break;
    }
  }
}
