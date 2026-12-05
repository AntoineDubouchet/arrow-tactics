import { obstacleBounds, TILE, type ObstacleDef } from '../config/constants';
import { distanceToOrientedBox, orientedBoxBounds, orientedBoxOverlapsRect, type ContinuousFootprint } from '../core/orientedBox';
import { wallLineCells } from '../core/wallLine';

/**
 * Pathfinding en grille (2026-08-10, voir CLAUDE.md, "Correctif de
 * contournement d'obstacles denses") : remplace l'evitement reactif
 * coin-par-coin (sim/systems/movement.ts, findSteeringPoint) pour la
 * poursuite d'une cible verrouillee, quand le chemin direct est bloque.
 * L'evitement reactif restait correct pour un decor CLAIRSEME (obstacles
 * isoles, comme le decor d'origine du jeu) mais butait sur des bosquets
 * DENSES (plusieurs arbres 1x1 quasi adjacents, voir la carte "vague1-20") :
 * choisir "le meilleur coin" localement, sans vue d'ensemble, peut mener
 * dans une impasse au milieu d'un bosquet — un vrai calcul de trajectoire
 * sur toute la carte ne peut pas se tromper de cette facon.
 *
 * Grille alignee sur les cases du plateau (TILE = 1, voir CLAUDE.md "Unite
 * de mesure : la case") : une case est bloquee si un obstacle quelconque la
 * recouvre, exactement la meme regle que la collision physique
 * (resolveObstacleCollisions) — pas de marge d'evitement ici, volontairement :
 * la grille sert a trouver une route GROSSIERE qui evite les vrais murs, la
 * precision fine (separation, marge d'evitement) reste geree par le mouvement
 * local existant une fois la case cible du prochain pas de cheminement visee.
 *
 * Batiments poses librement (2026-11-06, G48) : la pose est continue, la
 * navigation reste en grille. L'empreinte + navigationPadding est rasterisee :
 * toute case qu'elle touche est bloquee. Le centre d'une case libre est donc a
 * au moins 0,5 + marge d'un batiment : un passage trop etroit pour un corps se
 * ferme de lui-meme, sans test de connectivite. Prudence assumee : un passage
 * physiquement suffisant mais mal cale sur la grille peut etre ferme pour A*.
 */

export interface PathGrid {
  width: number;
  height: number;
  halfW: number;
  halfH: number;
  /** true = case occupee par un obstacle, jamais traversable. */
  blocked: Uint8Array;
  /** Aretes bloquees par case (falaises du relief, ObstacleDef.terrainCliff) :
   *  bits EDGE_EAST / EDGE_WEST / EDGE_SOUTH / EDGE_NORTH. Toujours a 0 sur
   *  une carte plate. */
  edges: Uint8Array;
  /** Region connexe de chaque case libre (0 = bloquee), calculee a la premiere
   *  demande : la grille change seulement avec les obstacles. Voir walkRegions. */
  regions: Int32Array | null;
  /** Decalage du point de cheminement des cases qu'un bout de rocher de gisement occupe en partie (2026-11-25 ;
   *  cle : indice de case) : le point propose est le milieu de la partie LIBRE de la case, pas son centre. Sans
   *  lui, un corps arrete par le bout (0,23 a 0,35 case de profondeur) restait hors de la tolerance du centre et
   *  attendait le watchdog de navigation. null : aucune case concernee. */
  waypointShift: Map<number, { x: number; z: number }> | null;
}

const EDGE_EAST = 1;
const EDGE_WEST = 2;
const EDGE_SOUTH = 4;
const EDGE_NORTH = 8;

/** Reconstruite a chaque appel de movementSystem (voir son commentaire) :
 *  O(obstacles), largement assez rapide vu leur nombre (quelques dizaines a
 *  quelques centaines) compare a la frequence d'appel (30 Hz). */
export function buildPathGrid(obstacles: ObstacleDef[], boardWidth: number, boardHeight: number): PathGrid {
  const halfW = (boardWidth * TILE) / 2;
  const halfH = (boardHeight * TILE) / 2;
  const blocked = new Uint8Array(boardWidth * boardHeight);
  const edges = new Uint8Array(boardWidth * boardHeight);

  const pads: ObstacleDef[] = [];
  // Ce qui bloque chaque case (couloirs entre batiments, reopenCorridors) : 0 rien, i + 1 la seule empreinte
  // footprints[i], OWNER_SEVERAL plusieurs empreintes, OWNER_SOLID un autre obstacle (arbre, rocher, mur...).
  const owner = new Int32Array(boardWidth * boardHeight);
  const footprints: ContinuousFootprint[] = [];
  for (const obstacle of obstacles) {
    // Bout de collision d'un gisement (2026-11-25) : aucune case bloquee par lui-meme ; les passages trop
    // etroits qu'il cree sont fermes apres cette boucle.
    if (obstacle.bodyPad !== undefined) {
      pads.push(obstacle);
      continue;
    }
    // Piece de mur V2 : cases couvertes par sa ligne et son epaisseur
    // (core/wallLine.ts, wallLineCells) — une diagonale ne bloque pas tout son
    // rectangle, la chaine de cases reste etanche pour un A* sans coupe de
    // coin, et un couloir rogne par le mur n'est pas propose.
    if (obstacle.line) {
      for (const c of wallLineCells(obstacle.line, obstacle.line.halfWidth)) {
        const tx = Math.floor(c.x + halfW);
        const tz = Math.floor(c.z + halfH);
        if (tx >= 0 && tx < boardWidth && tz >= 0 && tz < boardHeight) {
          blocked[tz * boardWidth + tx] = 1;
          owner[tz * boardWidth + tx] = OWNER_SOLID;
        }
      }
      continue;
    }
    if (obstacle.footprint) {
      footprints.push(obstacle.footprint);
      rasterizeFootprint(blocked, obstacle.footprint, boardWidth, boardHeight, halfW, halfH, owner, footprints.length);
      continue;
    }
    const b = obstacleBounds(obstacle);
    if (obstacle.terrainCliff) {
      blockCliffEdges(edges, b, boardWidth, boardHeight, halfW, halfH);
      continue;
    }
    const minTx = Math.max(0, Math.floor(b.minX + halfW));
    const maxTx = Math.min(boardWidth - 1, Math.ceil(b.maxX + halfW) - 1);
    const minTz = Math.max(0, Math.floor(b.minZ + halfH));
    const maxTz = Math.min(boardHeight - 1, Math.ceil(b.maxZ + halfH) - 1);
    for (let tz = minTz; tz <= maxTz; tz++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        blocked[tz * boardWidth + tx] = 1;
        owner[tz * boardWidth + tx] = OWNER_SOLID;
      }
    }
  }

  // Couloirs entre batiments (2026-12-05) : rouverts avant les gisements ci-dessous, qui peuvent encore les fermer.
  const corridors = reopenCorridors(blocked, owner, footprints, boardWidth, boardHeight, halfW, halfH);

  // PASSAGES TROP ETROITS contre un gisement agrandi (2026-11-25) : le rocher deborde de ses cases par ses deux
  // bouts, et sa collision avec (bodyPad : boite collee au cote, direction vers l'exterieur). Les cases qui bordent
  // un bout ne gardent qu'un passage de (1 - debord) case, moins que le plus petit corps (0,8), si la case
  // suivante vers l'exterieur ou l'une de ses deux voisines le long du cote est bouchee : ces cases de bord sont
  // alors fermees, pour que les chemins ne proposent pas un espace que les corps ne peuvent pas franchir. Degagees
  // devant elles, elles restent libres : le corps s'y decale vers l'exterieur.
  const at = (tx: number, tz: number): boolean => tx < 0 || tz < 0 || tx >= boardWidth || tz >= boardHeight || blocked[tz * boardWidth + tx] === 1;
  const close: number[] = [];
  const bitten: { i: number; x: number; z: number }[] = [];
  for (const pad of pads) {
    const b = obstacleBounds(pad);
    const { dx, dz } = pad.bodyPad!;
    // Cases que le bout occupe en partie : une rangee, le long du cote.
    const x0 = Math.floor(b.minX + 1e-6 + halfW), x1 = Math.ceil(b.maxX - 1e-6 + halfW) - 1;
    const z0 = Math.floor(b.minZ + 1e-6 + halfH), z1 = Math.ceil(b.maxZ - 1e-6 + halfH) - 1;
    for (let tz = z0; tz <= z1; tz++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (at(tx, tz)) continue;
        // Devant (vers l'exterieur) et de part et d'autre le long du cote.
        const narrow = at(tx + dx, tz + dz) || at(tx + dx + dz, tz + dz + dx) || at(tx + dx - dz, tz + dz - dx);
        if (narrow) close.push(tz * boardWidth + tx);
        else bitten.push({ i: tz * boardWidth + tx, x: (dx * (b.maxX - b.minX)) / 2, z: (dz * (b.maxZ - b.minZ)) / 2 });
      }
    }
  }
  // Fermees ensemble, apres le releve : la decision d'une case ne depend pas de l'ordre des gisements.
  for (const i of close) blocked[i] = 1;
  // Cases de bord restees libres : leur point de cheminement recule de la moitie du debord, au milieu de l'espace
  // que les corps peuvent vraiment occuper (deux bouts sur la meme case : decalages cumules).
  let waypointShift: Map<number, { x: number; z: number }> | null = corridors.size > 0 ? corridors : null;
  for (const c of bitten) {
    if (blocked[c.i] === 1) continue;
    waypointShift ??= new Map();
    const s = waypointShift.get(c.i);
    if (s) {
      s.x += c.x;
      s.z += c.z;
    } else waypointShift.set(c.i, { x: c.x, z: c.z });
  }

  return { width: boardWidth, height: boardHeight, halfW, halfH, blocked, edges, regions: null, waypointShift };
}

/** Grilles en cache par REFERENCE de tableau d'obstacles (2026-11-02) :
 *  World.obstacles n'est jamais modifie sur place, toujours remplace (meme
 *  motif que sim/geometry.ts) ; avec les forets bloquantes, la reconstruire a
 *  chaque pas devenait inutilement couteux. */
const gridCache = new WeakMap<ObstacleDef[], PathGrid>();

export function cachedPathGrid(obstacles: ObstacleDef[], boardWidth: number, boardHeight: number): PathGrid {
  let grid = gridCache.get(obstacles);
  if (!grid || grid.width !== boardWidth || grid.height !== boardHeight) {
    grid = buildPathGrid(obstacles, boardWidth, boardHeight);
    gridCache.set(obstacles, grid);
  }
  return grid;
}

const OWNER_SOLID = -1;
const OWNER_SEVERAL = -2;
/** Points essayes dans une case de couloir : decalages depuis son centre, par pas de 0,15 case. */
const CORRIDOR_SAMPLES = [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45];
/** Paires de voisins opposes (direction de l'un ; l'autre est a l'oppose). */
const OPPOSITE: readonly (readonly [number, number])[] = [[1, 0], [0, 1], [1, 1], [1, -1]];

/**
 * COULOIRS ENTRE BATIMENTS (2026-12-05, retour d'Antoine : « les unites ont du mal a circuler entre les batiments [...]
 * mon cavalier a du mal voire ne passe pas entre l'hotel de ville et la maison niveau 1 »). La rasterisation ferme un
 * ecart de ~1,4 a ~2,4 cases selon son calage sur la grille, alors qu'un corps de 0,7 de rayon y passe : pour A*, le
 * passage n'existait pas, et un Cavalier engage entre deux batiments faisait demi-tour pour les contourner.
 *
 * Une case bloquee par la seule marge d'empreintes (aucun autre obstacle) est rouverte quand :
 *  - elle est PINCEE : deux voisins opposes (est-ouest, nord-sud ou en diagonale) sont bloques par des obstacles
 *    DIFFERENTS. Le long d'un batiment seul, rien ne change : ses voisins opposes sont le meme batiment ou du libre ;
 *  - un point de la case est a au moins 0,5 + marge (0,7 case, le rayon du Cavalier) de toutes les empreintes et des
 *    cases pleines voisines. Son point de cheminement devient ce point, le plus proche du centre de la case.
 * Decisions prises sur la grille d'avant, puis appliquees : le resultat ne depend pas de l'ordre des cases.
 */
function reopenCorridors(blocked: Uint8Array, owner: Int32Array, footprints: readonly ContinuousFootprint[], width: number, height: number, halfW: number, halfH: number): Map<number, { x: number; z: number }> {
  const out = new Map<number, { x: number; z: number }>();
  if (footprints.length === 0) return out;
  const outside = (tx: number, tz: number): boolean => tx < 0 || tz < 0 || tx >= width || tz >= height;
  const solidAt = (tx: number, tz: number): boolean => outside(tx, tz) || owner[tz * width + tx] === OWNER_SOLID;
  const ownerAt = (tx: number, tz: number): number => (outside(tx, tz) ? OWNER_SOLID : blocked[tz * width + tx] ? owner[tz * width + tx]! : 0);
  // Bornes elargies des empreintes : seules les proches d'une case sont mesurees.
  const near = footprints.map((f) => orientedBoxBounds(f, 1.6));
  const close: ContinuousFootprint[] = [];
  for (let tz = 0; tz < height; tz++) {
    for (let tx = 0; tx < width; tx++) {
      const i = tz * width + tx;
      const own = owner[i]!;
      if (!blocked[i] || own === 0 || own === OWNER_SOLID) continue;
      let pinched = false;
      for (const [dx, dz] of OPPOSITE) {
        const a = ownerAt(tx - dx, tz - dz), b = ownerAt(tx + dx, tz + dz);
        if (a !== 0 && b !== 0 && (a !== b || a < 0)) {
          pinched = true;
          break;
        }
      }
      if (!pinched) continue;
      const cx = tx + 0.5 - halfW, cz = tz + 0.5 - halfH;
      close.length = 0;
      for (let k = 0; k < footprints.length; k++) {
        const b = near[k]!;
        if (cx >= b.minX && cx <= b.maxX && cz >= b.minZ && cz <= b.maxZ) close.push(footprints[k]!);
      }
      let best: { x: number; z: number } | null = null;
      let bestD = Infinity;
      for (const ox of CORRIDOR_SAMPLES) {
        for (const oz of CORRIDOR_SAMPLES) {
          const d2 = ox * ox + oz * oz;
          if (d2 >= bestD) continue;
          let ok = true;
          for (const f of close) {
            if (distanceToOrientedBox(f, cx + ox, cz + oz) < 0.5 + f.navigationPadding) {
              ok = false;
              break;
            }
          }
          // Cases pleines voisines (arbre, rocher, mur, bord de carte) : toute la case compte, a 0,7 au moins.
          for (let nz = -1; ok && nz <= 1; nz++) {
            for (let nx = -1; ok && nx <= 1; nx++) {
              if ((nx === 0 && nz === 0) || !solidAt(tx + nx, tz + nz)) continue;
              const ex = Math.max(0, Math.abs(ox - nx) - 0.5), ez = Math.max(0, Math.abs(oz - nz) - 0.5);
              if (Math.hypot(ex, ez) < 0.7) ok = false;
            }
          }
          if (ok) {
            best = { x: ox, z: oz };
            bestD = d2;
          }
        }
      }
      if (best) out.set(i, best);
    }
  }
  for (const i of out.keys()) blocked[i] = 0;
  return out;
}

/** Bloque les cases touchees par l'empreinte elargie de sa marge de navigation ; note dans `owner` l'empreinte qui
 *  les bloque (`id`), ou OWNER_SEVERAL si une autre empreinte les bloquait deja. */
function rasterizeFootprint(blocked: Uint8Array, f: NonNullable<ObstacleDef['footprint']>, width: number, height: number, halfW: number, halfH: number, owner: Int32Array, id: number): void {
  const pad = f.navigationPadding;
  const b = orientedBoxBounds(f, pad);
  const minTx = Math.max(0, Math.floor(b.minX + halfW));
  const maxTx = Math.min(width - 1, Math.ceil(b.maxX + halfW) - 1);
  const minTz = Math.max(0, Math.floor(b.minZ + halfH));
  const maxTz = Math.min(height - 1, Math.ceil(b.maxZ + halfH) - 1);
  for (let tz = minTz; tz <= maxTz; tz++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const cell = { minX: tx - halfW, maxX: tx + 1 - halfW, minZ: tz - halfH, maxZ: tz + 1 - halfH };
      if (orientedBoxOverlapsRect(f, cell, pad)) {
        const i = tz * width + tx;
        blocked[i] = 1;
        const o = owner[i]!;
        owner[i] = o === 0 ? id : o === id || o === OWNER_SOLID ? o : OWNER_SEVERAL;
      }
    }
  }
}

/** Falaise (segment sur une ligne de la grille, voir computeCliffObstacles) :
 *  bloque l'arete ENTIERE de chaque case qu'elle touche — meme quand le
 *  segment de collision est raccourci au pied d'une pente — sans bloquer
 *  les cases elles-memes. */
function blockCliffEdges(edges: Uint8Array, b: { minX: number; maxX: number; minZ: number; maxZ: number }, width: number, height: number, halfW: number, halfH: number): void {
  const mark = (tx: number, tz: number, bit: number) => {
    if (tx >= 0 && tx < width && tz >= 0 && tz < height) edges[tz * width + tx]! |= bit;
  };
  if (b.maxX - b.minX < b.maxZ - b.minZ) {
    const line = Math.round((b.minX + b.maxX) / 2 + halfW);
    for (let tz = Math.floor(b.minZ + halfH + 1e-6); tz < Math.ceil(b.maxZ + halfH - 1e-6); tz++) {
      mark(line - 1, tz, EDGE_EAST);
      mark(line, tz, EDGE_WEST);
    }
  } else {
    const line = Math.round((b.minZ + b.maxZ) / 2 + halfH);
    for (let tx = Math.floor(b.minX + halfW + 1e-6); tx < Math.ceil(b.maxX + halfW - 1e-6); tx++) {
      mark(tx, line - 1, EDGE_SOUTH);
      mark(tx, line, EDGE_NORTH);
    }
  }
}

/** Vrai si un pas orthogonal (dx, dz) depuis la case (tx, tz) franchit une
 *  falaise. */
function edgeBlocked(grid: PathGrid, tx: number, tz: number, dx: number, dz: number): boolean {
  if (tx < 0 || tx >= grid.width || tz < 0 || tz >= grid.height) return false;
  const bits = grid.edges[tz * grid.width + tx]!;
  if (dx === 1) return (bits & EDGE_EAST) !== 0;
  if (dx === -1) return (bits & EDGE_WEST) !== 0;
  if (dz === 1) return (bits & EDGE_SOUTH) !== 0;
  return (bits & EDGE_NORTH) !== 0;
}

/** Pas (orthogonal ou diagonal) sans traverser de falaise : une diagonale
 *  exige les quatre aretes autour du coin franchi libres (aucune coupe de
 *  coin le long d'une falaise). */
function stepCrossesCliff(grid: PathGrid, x: number, z: number, dx: number, dz: number): boolean {
  if (dx === 0 || dz === 0) return edgeBlocked(grid, x, z, dx, dz);
  return (
    edgeBlocked(grid, x, z, dx, 0) ||
    edgeBlocked(grid, x, z, 0, dz) ||
    edgeBlocked(grid, x + dx, z, 0, dz) ||
    edgeBlocked(grid, x, z + dz, dx, 0)
  );
}

function worldToTileX(grid: PathGrid, x: number): number {
  return Math.min(grid.width - 1, Math.max(0, Math.floor(x + grid.halfW)));
}
function worldToTileZ(grid: PathGrid, z: number): number {
  return Math.min(grid.height - 1, Math.max(0, Math.floor(z + grid.halfH)));
}

export function tileToWorldX(grid: PathGrid, tx: number): number {
  return tx - grid.halfW + 0.5;
}
export function tileToWorldZ(grid: PathGrid, tz: number): number {
  return tz - grid.halfH + 0.5;
}

function isBlocked(grid: PathGrid, tx: number, tz: number): boolean {
  if (tx < 0 || tx >= grid.width || tz < 0 || tz >= grid.height) return true;
  return grid.blocked[tz * grid.width + tx] === 1;
}

/** Case libre la plus proche de (tx, tz) par recherche en anneaux
 *  concentriques — sert de but de repli quand la case de la cible EST elle
 *  meme bloquee (ex. cible collee contre un arbre) : chercher un chemin
 *  vers une case impraticable echouerait toujours autrement. */
function nearestFreeTile(grid: PathGrid, tx: number, tz: number): { x: number; z: number } | null {
  if (!isBlocked(grid, tx, tz)) return { x: tx, z: tz };
  const maxRadius = Math.max(grid.width, grid.height);
  for (let r = 1; r <= maxRadius; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = tx + dx;
        const z = tz + dz;
        if (!isBlocked(grid, x, z)) return { x, z };
      }
    }
  }
  return null;
}

const ORTHOGONAL: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const NEIGHBORS: readonly [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/** Recherches A* lancees et rejetees d'emblee depuis le demarrage, cases
 *  developpees (mesure et tests de charge ; aucune regle du jeu ne le lit). */
export const pathSearchStats = { searches: 0, rejected: 0, expanded: 0 };

/** Regions connexes de la grille (4 directions : une diagonale n'ouvre jamais un
 *  passage que deux pas orthogonaux n'ouvrent pas), en cache sur la grille. */
function walkRegions(grid: PathGrid): Int32Array {
  if (grid.regions) return grid.regions;
  const regions = new Int32Array(grid.width * grid.height);
  const queue = new Int32Array(grid.width * grid.height);
  let next = 0;
  for (let k0 = 0; k0 < regions.length; k0++) {
    if (grid.blocked[k0] === 1 || regions[k0] !== 0) continue;
    next++;
    regions[k0] = next;
    queue[0] = k0;
    for (let head = 0, tail = 1; head < tail; head++) {
      const k = queue[head]!;
      const x = k % grid.width;
      const z = Math.floor(k / grid.width);
      for (const [dx, dz] of ORTHOGONAL) {
        const nx = x + dx;
        const nz = z + dz;
        if (isBlocked(grid, nx, nz) || edgeBlocked(grid, x, z, dx, dz)) continue;
        const nk = nz * grid.width + nx;
        if (regions[nk] !== 0) continue;
        regions[nk] = next;
        queue[tail++] = nk;
      }
    }
  }
  grid.regions = regions;
  return regions;
}

/** Vrai si les cases libres de deux points monde sont reliees a pied. */
export function sameWalkRegion(grid: PathGrid, ax: number, az: number, bx: number, bz: number): boolean {
  const a = worldToTileX(grid, ax);
  const b = worldToTileX(grid, bx);
  const c = worldToTileZ(grid, az);
  const d = worldToTileZ(grid, bz);
  if (isBlocked(grid, a, c) || isBlocked(grid, b, d)) return false;
  const regions = walkRegions(grid);
  return regions[c * grid.width + a] === regions[d * grid.width + b];
}

/** Centre de la case libre la plus proche du point monde (x, z), ou null. */
export function nearestFreeTileAt(grid: PathGrid, x: number, z: number): { x: number; z: number } | null {
  const free = nearestFreeTile(grid, worldToTileX(grid, x), worldToTileZ(grid, z));
  return free ? { x: tileToWorldX(grid, free.x), z: tileToWorldZ(grid, free.z) } : null;
}

/** Case (entiere) du point monde (x, z), bornee a la grille. */
export function tileAt(grid: PathGrid, x: number, z: number): { x: number; z: number } {
  return { x: worldToTileX(grid, x), z: worldToTileZ(grid, z) };
}

/** Distance a pied (nombre de pas orthogonaux) de la case (tx, tz) a chaque case
 *  libre reliee, -1 sinon. Une inondation, aucun A*. */
export function walkDistances(grid: PathGrid, tx: number, tz: number): Int32Array {
  const dist = new Int32Array(grid.width * grid.height).fill(-1);
  if (isBlocked(grid, tx, tz)) return dist;
  const queue = new Int32Array(grid.width * grid.height);
  queue[0] = tz * grid.width + tx;
  dist[queue[0]!] = 0;
  for (let head = 0, tail = 1; head < tail; head++) {
    const k = queue[head]!;
    const x = k % grid.width;
    const z = Math.floor(k / grid.width);
    for (const [dx, dz] of ORTHOGONAL) {
      const nx = x + dx;
      const nz = z + dz;
      if (isBlocked(grid, nx, nz) || edgeBlocked(grid, x, z, dx, dz)) continue;
      const nk = nz * grid.width + nx;
      if (dist[nk] !== -1) continue;
      dist[nk] = dist[k]! + 1;
      queue[tail++] = nk;
    }
  }
  return dist;
}

/** Tampons de findPath reutilises d'une recherche a l'autre (2026-11-19, KI-81) :
 *  sur le monde x20 (418 x 418 cases), allouer et remplir trois tableaux par
 *  recherche coutait autant que la recherche elle-meme. Une case n'est lue que si
 *  son estampille est celle de la recherche en cours : meme resultat qu'avec des
 *  tableaux neufs. Un seul jeu par module (simulation mono-fil). */
interface SearchBuffers {
  size: number;
  gScore: Float64Array;
  cameFrom: Int32Array;
  /** Estampille de la recherche qui a ecrit gScore / cameFrom. */
  seen: Uint32Array;
  /** Estampille de la recherche qui a ferme la case. */
  closed: Uint32Array;
  stamp: number;
}
let searchBuffers: SearchBuffers | null = null;

function buffersFor(cells: number): SearchBuffers {
  let b = searchBuffers;
  if (!b || b.size !== cells || b.stamp >= 0xfffffffe) {
    b = { size: cells, gScore: new Float64Array(cells), cameFrom: new Int32Array(cells), seen: new Uint32Array(cells), closed: new Uint32Array(cells), stamp: 0 };
    searchBuffers = b;
  }
  b.stamp++;
  return b;
}

/**
 * A* case par case (8 directions, cout euclidien) de (fromX, fromZ) vers
 * (toX, toZ) — renvoie une liste de POINTS MONDE (centres de case), du
 * premier pas apres le depart jusqu'a la case d'arrivee (sans inclure la
 * case de depart elle-meme), ou null si aucune route n'existe. Une diagonale
 * n'est autorisee que si les DEUX cases orthogonales adjacentes sont
 * libres — sans ce garde-fou, la trajectoire "coupe le coin" et traverse
 * visuellement l'angle d'un obstacle.
 *
 * Heuristique euclidienne, ordre (f, rang d'insertion) : chemins identiques a
 * ceux d'avant les tampons reutilises (2026-11-19, KI-81, verifie). Une
 * heuristique octile developpe 2 a 3 fois moins de cases sur le monde x20, mais
 * choisit autrement entre deux chemins de meme longueur : essayee le 2026-11-19,
 * non retenue par Antoine (attente supplementaire observee dans un passage de
 * foret, KNOWN_ISSUES.md KI-81).
 */
export function findPath(grid: PathGrid, fromX: number, fromZ: number, toX: number, toZ: number): { x: number; z: number }[] | null {
  const startX = worldToTileX(grid, fromX);
  const startZ = worldToTileZ(grid, fromZ);
  let goalX = worldToTileX(grid, toX);
  let goalZ = worldToTileZ(grid, toZ);

  if (isBlocked(grid, goalX, goalZ)) {
    const free = nearestFreeTile(grid, goalX, goalZ);
    if (!free) return null;
    goalX = free.x;
    goalZ = free.z;
  }
  if (startX === goalX && startZ === goalZ) return [];
  // But dans une autre region (2026-11-06, G49) : aucune route, reponse immediate.
  // Une recherche sans issue inondait toute la carte (~5 ms sur 96 x 96).
  if (!isBlocked(grid, startX, startZ)) {
    const regions = walkRegions(grid);
    if (regions[startZ * grid.width + startX] !== regions[goalZ * grid.width + goalX]) {
      pathSearchStats.rejected++;
      return null;
    }
  }
  pathSearchStats.searches++;

  const width = grid.width;
  const buf = buffersFor(width * grid.height);
  const { gScore, cameFrom, seen, closed, stamp } = buf;
  const startKey = startZ * width + startX;
  gScore[startKey] = 0;
  cameFrom[startKey] = -1;
  seen[startKey] = stamp;

  // File de priorite : tas binaire (2026-11-02, cartes de 96 x 96 avec forets
  // bloquantes : l'ancien tableau trie a chaque pas devenait quadratique).
  // Ordre : plus petit f, puis premier insere. Tableaux plats reutilises (KI-81).
  const open = openHeap;
  open.clear();
  open.push(startKey, Math.hypot(startX - goalX, startZ - goalZ), 0);
  let seq = 1;

  while (open.size > 0) {
    const k = open.pop();
    const x = k % width;
    const z = (k - x) / width;
    if (x === goalX && z === goalZ) {
      const path: { x: number; z: number }[] = [];
      let c = k;
      while (c !== startKey) {
        const cx = c % width;
        const cz = (c - cx) / width;
        const shift = grid.waypointShift?.get(c);
        path.push({ x: tileToWorldX(grid, cx) + (shift?.x ?? 0), z: tileToWorldZ(grid, cz) + (shift?.z ?? 0) });
        c = cameFrom[c]!;
      }
      path.reverse();
      return path;
    }
    if (closed[k] === stamp) continue;
    closed[k] = stamp;
    pathSearchStats.expanded++;

    for (const [dx, dz, cost] of NEIGHBORS) {
      const nx = x + dx;
      const nz = z + dz;
      if (isBlocked(grid, nx, nz)) continue;
      // Anti-coupe-de-coin : une diagonale exige que les deux cases
      // orthogonales adjacentes soient libres aussi.
      if (dx !== 0 && dz !== 0 && (isBlocked(grid, x + dx, z) || isBlocked(grid, x, z + dz))) continue;
      // Relief : jamais a travers une falaise (une pente n'a aucune arete
      // bloquee dans le sens de la montee).
      if (stepCrossesCliff(grid, x, z, dx, dz)) continue;

      const nk = nz * width + nx;
      if (closed[nk] === stamp) continue;
      const tentativeG = gScore[k]! + cost;
      if (seen[nk] !== stamp || tentativeG < gScore[nk]!) {
        seen[nk] = stamp;
        gScore[nk] = tentativeG;
        cameFrom[nk] = k;
        open.push(nk, tentativeG + Math.hypot(nx - goalX, nz - goalZ), seq++);
      }
    }
  }

  return null;
}

/** Tas binaire minimal de findPath, ordonne par (f, seq) : case, f et rang
 *  d'insertion (departage les f egaux, premier insere d'abord) dans des
 *  tableaux plats agrandis au besoin et reutilises (aucun objet par noeud). */
class OpenHeap {
  private keys = new Int32Array(1024);
  private fs = new Float64Array(1024);
  private seqs = new Float64Array(1024);
  size = 0;

  clear(): void {
    this.size = 0;
  }

  private before(i: number, j: number): boolean {
    const fi = this.fs[i]!;
    const fj = this.fs[j]!;
    return fi < fj || (fi === fj && this.seqs[i]! < this.seqs[j]!);
  }

  private swap(i: number, j: number): void {
    const k = this.keys[i]!;
    this.keys[i] = this.keys[j]!;
    this.keys[j] = k;
    let v = this.fs[i]!;
    this.fs[i] = this.fs[j]!;
    this.fs[j] = v;
    v = this.seqs[i]!;
    this.seqs[i] = this.seqs[j]!;
    this.seqs[j] = v;
  }

  push(key: number, f: number, seq: number): void {
    if (this.size === this.keys.length) {
      const n = this.size * 2;
      const keys = new Int32Array(n);
      keys.set(this.keys);
      this.keys = keys;
      const fs = new Float64Array(n);
      fs.set(this.fs);
      this.fs = fs;
      const seqs = new Float64Array(n);
      seqs.set(this.seqs);
      this.seqs = seqs;
    }
    let i = this.size++;
    this.keys[i] = key;
    this.fs[i] = f;
    this.seqs[i] = seq;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.before(i, parent)) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): number {
    const top = this.keys[0]!;
    const last = --this.size;
    if (last > 0) {
      this.keys[0] = this.keys[last]!;
      this.fs[0] = this.fs[last]!;
      this.seqs[0] = this.seqs[last]!;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let best = i;
        if (l < last && this.before(l, best)) best = l;
        if (r < last && this.before(r, best)) best = r;
        if (best === i) break;
        this.swap(i, best);
        i = best;
      }
    }
    return top;
  }
}

/** File de findPath, partagee (une recherche a la fois). */
const openHeap = new OpenHeap();

/**
 * Cases atteignables a pied depuis (fromX, fromZ) (2026-11-02, apparitions
 * des vagues) : meme regles que findPath (cases bloquees, falaises ; une
 * diagonale n'ouvrant jamais un passage que deux pas orthogonaux n'ouvrent
 * pas, la connexite se calcule en 4 directions). Depart sur une case bloquee
 * (emprise de la Baliste...) : depuis la case libre la plus proche.
 * Renvoie 1 par case atteignable (index z * width + x), ou null.
 */
export function reachableTiles(grid: PathGrid, fromX: number, fromZ: number): Uint8Array | null {
  const start = nearestFreeTile(grid, worldToTileX(grid, fromX), worldToTileZ(grid, fromZ));
  if (!start) return null;
  const seen = new Uint8Array(grid.width * grid.height);
  const queue: number[] = [start.z * grid.width + start.x];
  seen[queue[0]!] = 1;
  for (let head = 0; head < queue.length; head++) {
    const k = queue[head]!;
    const x = k % grid.width;
    const z = Math.floor(k / grid.width);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const nz = z + dz;
      if (isBlocked(grid, nx, nz) || edgeBlocked(grid, x, z, dx, dz)) continue;
      const nk = nz * grid.width + nx;
      if (seen[nk]) continue;
      seen[nk] = 1;
      queue.push(nk);
    }
  }
  return seen;
}

/** Case libre RELIEE a (fromX, fromZ) la plus proche de (toX, toZ), au centre de
 *  case (2026-11-06, G48) : pres d'un batiment pose librement, la case libre la
 *  plus proche peut etre une poche fermee par ses voisins. Null : aucune a moins
 *  de `maxRadius` cases. */
export function nearestReachableTile(grid: PathGrid, fromX: number, fromZ: number, toX: number, toZ: number, maxRadius: number): { x: number; z: number } | null {
  const start = nearestFreeTile(grid, worldToTileX(grid, fromX), worldToTileZ(grid, fromZ));
  if (!start) return null;
  const regions = walkRegions(grid);
  const region = regions[start.z * grid.width + start.x]!;
  const gx = worldToTileX(grid, toX);
  const gz = worldToTileZ(grid, toZ);
  for (let r = 0; r <= maxRadius; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = gx + dx;
        const z = gz + dz;
        if (x >= 0 && x < grid.width && z >= 0 && z < grid.height && regions[z * grid.width + x] === region) return { x: tileToWorldX(grid, x), z: tileToWorldZ(grid, z) };
      }
    }
  }
  return null;
}

/** Vrai si la case du point monde (x, z) est marquee dans `reach`. */
export function isReachable(grid: PathGrid, reach: Uint8Array, x: number, z: number): boolean {
  const tx = Math.floor(x + grid.halfW);
  const tz = Math.floor(z + grid.halfH);
  if (tx < 0 || tx >= grid.width || tz < 0 || tz >= grid.height) return false;
  return reach[tz * grid.width + tx] === 1;
}

/** Vrai si la case du point monde (x, z) est bloquee (obstacle). */
export function isTileBlockedAt(grid: PathGrid, x: number, z: number): boolean {
  return isBlocked(grid, Math.floor(x + grid.halfW), Math.floor(z + grid.halfH));
}
