import { blockingPartsOf, isOwnObstacle, MELEE_CONTACT_RANGE, obstacleBounds, type ObstacleBounds, type ObstacleDef } from '../config/constants';
import { segmentEntersOrientedBox } from '../core/orientedBox';
import { distanceToSegment, segmentDistance, segmentHitsCapsule } from '../core/wallLine';
import { canUnitPassGate } from './relations';
import type { UnitStats } from '../data/units';

/**
 * Bornes de TOUS les obstacles d'une liste, mises en cache par REFERENCE de
 * tableau (2026-08-10, correctif de performance : "FPS chuté" remonte par
 * Antoine a la vague 6, ~50-100+ unites). Les obstacles d'une map sont
 * statiques pour toute la duree d'une bataille (World.obstacles n'est
 * reassigne que par setMap, entre deux batailles) — calculer ces bornes une
 * fois par reference de tableau plutot qu'a chaque appel de
 * findBlockingObstacle/resolveObstacleCollisions/findSteeringPoint (qui
 * tournent par ENTITE, par SOUS-PASSE, 30 fois par seconde) elimine une
 * source massive d'allocations d'objets ephemeres : avec ~100 unites, 5
 * sous-passes (COLLISION_ITERATIONS) et ~100 obstacles (carte
 * "vague1-20"), l'ancien code allouait potentiellement plusieurs MILLIONS
 * de petits objets par seconde rien que pour ce calcul — largement assez de
 * pression sur le ramasse-miettes pour provoquer des a-coups de FPS
 * perceptibles, independamment du cout de calcul brut (trivial). Un
 * WeakMap ne retient pas ses cles : une ancienne reference de tableau
 * (ex. une carte de test de l'editeur, remplacee a chaque essai) est
 * automatiquement liberee des qu'elle n'est plus utilisee ailleurs, aucune
 * fuite memoire possible.
 */
const boundsCache = new WeakMap<ObstacleDef[], ObstacleBounds[]>();

/** Listes filtrees par camp, mises en cache par reference de tableau (meme
 *  principe que boundsCache) : la liste reste stable tant que World.obstacles
 *  ne change pas, et ses bornes restent donc en cache elles aussi. */
const teamObstaclesCache = new WeakMap<ObstacleDef[], Map<string, ObstacleDef[]>>();

function cachedTeamList(obstacles: ObstacleDef[], key: string, isPassage: (o: ObstacleDef) => boolean): ObstacleDef[] {
  let byKey = teamObstaclesCache.get(obstacles);
  if (!byKey) {
    byKey = new Map();
    teamObstaclesCache.set(obstacles, byKey);
  }
  let list = byKey.get(key);
  if (!list) {
    list = obstacles.some(isPassage) ? obstacles.filter((o) => !isPassage(o)) : obstacles;
    byKey.set(key, list);
  }
  return list;
}

/** Obstacles qui arretent une unite (trajets A*, ligne droite,
 *  contournement, collision, ruee de Charge) : tous, sauf l'eau
 *  (`terrainWater`) pour une unite qui la traverse
 *  (UnitStats.canTraverseWater) et les portes de mur V2 qu'elle peut
 *  franchir (baties et alliees, sim/relations.ts canUnitPassGate) : une
 *  porte reste un obstacle pour les hostiles. Liste en cache par
 *  tableau et par camp ; une porte qui s'acheve remplace
 *  World.obstacles. Renvoie le tableau d'origine s'il n'y a rien a retirer. */
export function obstaclesForUnit(obstacles: ObstacleDef[], unit: { team: string }, crossesWater = false): ObstacleDef[] {
  return cachedTeamList(obstacles, (crossesWater ? 'water:' : 'land:') + unit.team, (o) => (crossesWater && o.terrainWater === true) || (o.door !== undefined && canUnitPassGate(unit, o.door)));
}

/** Obstacles du TERRAIN (2026-11-02) : la liste sans les emprises
 *  d'entites (batiments, Baliste, portes). Sert a la marche des vagues vers
 *  le camp et a leurs apparitions : une route qui bute sur un batiment reste
 *  une route (l'unite l'attaque en arrivant). En cache par reference de
 *  tableau, comme les listes par camp. */
const terrainCache = new WeakMap<ObstacleDef[], ObstacleDef[]>();

export function terrainObstacles(obstacles: ObstacleDef[], entities: readonly { footprintObstacle: ObstacleDef | null }[]): ObstacleDef[] {
  let list = terrainCache.get(obstacles);
  if (!list) {
    // Batiment a cour (ObstacleDef.court) : ses pieces sont des emprises d'entite, elles aussi.
    const footprints = new Set(entities.flatMap((e) => (e.footprintObstacle ? [e.footprintObstacle, ...blockingPartsOf(e.footprintObstacle)] : [])));
    list = footprints.size > 0 ? obstacles.filter((o) => !footprints.has(o)) : obstacles;
    terrainCache.set(obstacles, list);
  }
  return list;
}

export function getObstacleBoundsList(obstacles: ObstacleDef[]): ObstacleBounds[] {
  let cached = boundsCache.get(obstacles);
  if (!cached) {
    cached = obstacles.map(obstacleBounds);
    boundsCache.set(obstacles, cached);
  }
  return cached;
}

/**
 * Index spatial d'une liste de bornes (2026-11-18, essai « grand monde ») : sur la carte de 420 x 420
 * (~35 000 obstacles), collision, ligne de vue, contournement et place d'un corps parcouraient TOUS
 * les obstacles par entite et par sous-passe (~25 s de simulation pour 3 s de jeu). Seaux carres de
 * BOUNDS_INDEX_CELL cases, chaque borne inscrite dans tous les seaux qu'elle touche ; une requete
 * rend les indices des bornes qui coupent un rectangle (bords inclus), en ordre CROISSANT : les
 * appelants parcourent ces seuls candidats dans l'ordre de la liste, un obstacle hors du rectangle
 * etant sans effet par construction (meme resultat qu'un parcours complet). Utilise seulement au-dela
 * de BOUNDS_INDEX_MIN bornes : la carte de reference (quelques centaines) garde le parcours complet.
 * En cache par reference de tableau, comme les bornes.
 */
const BOUNDS_INDEX_CELL = 4;
const BOUNDS_INDEX_MIN = 1024;
interface BoundsIndex {
  minX: number;
  minZ: number;
  cols: number;
  rows: number;
  /** Seau s : items[starts[s] .. starts[s + 1]). */
  starts: Int32Array;
  items: Int32Array;
  /** Dedoublonnage des requetes (une borne peut etre dans plusieurs seaux). */
  stamp: Uint32Array;
  gen: number;
}
const boundsIndexCache = new WeakMap<ObstacleBounds[], BoundsIndex | null>();

function boundsIndexOf(bounds: ObstacleBounds[]): BoundsIndex | null {
  let index = boundsIndexCache.get(bounds);
  if (index !== undefined) return index;
  index = null;
  if (bounds.length >= BOUNDS_INDEX_MIN) {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const b of bounds) {
      minX = Math.min(minX, b.minX, b.maxX);
      minZ = Math.min(minZ, b.minZ, b.maxZ);
      maxX = Math.max(maxX, b.minX, b.maxX);
      maxZ = Math.max(maxZ, b.minZ, b.maxZ);
    }
    if (Number.isFinite(minX + minZ + maxX + maxZ)) {
      const C = BOUNDS_INDEX_CELL;
      const cols = Math.max(1, Math.floor((maxX - minX) / C) + 1);
      const rows = Math.max(1, Math.floor((maxZ - minZ) / C) + 1);
      // Intervalles remis dans l'ordre : une borne retrecie d'un obstacle d'epaisseur nulle (falaise,
      // getShrunkObstacleBoundsList) est inversee, et le test par tranches peut quand meme la toucher.
      const span = (b: ObstacleBounds) => [Math.floor((Math.min(b.minX, b.maxX) - minX) / C), Math.min(cols - 1, Math.floor((Math.max(b.minX, b.maxX) - minX) / C)), Math.floor((Math.min(b.minZ, b.maxZ) - minZ) / C), Math.min(rows - 1, Math.floor((Math.max(b.minZ, b.maxZ) - minZ) / C))] as const;
      const counts = new Int32Array(cols * rows + 1);
      for (const b of bounds) {
        const [x0, x1, z0, z1] = span(b);
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) counts[z * cols + x + 1]!++;
      }
      for (let s = 1; s < counts.length; s++) counts[s]! += counts[s - 1]!;
      const starts = Int32Array.from(counts);
      const items = new Int32Array(counts[counts.length - 1]!);
      const fill = Int32Array.from(counts);
      for (let i = 0; i < bounds.length; i++) {
        const [x0, x1, z0, z1] = span(bounds[i]!);
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) items[fill[z * cols + x]!++] = i;
      }
      index = { minX, minZ, cols, rows, starts, items, stamp: new Uint32Array(bounds.length), gen: 0 };
    }
  }
  boundsIndexCache.set(bounds, index);
  return index;
}

/** Indices croissants des bornes de `bounds` qui coupent [minX ; maxX] x [minZ ; maxZ] (bords
 *  inclus ; une borne inversee compte pour son intervalle remis dans l'ordre), ou null si la liste
 *  n'est pas indexee (parcours complet attendu de l'appelant). */
export function boundsInBox(bounds: ObstacleBounds[], minX: number, minZ: number, maxX: number, maxZ: number): number[] | null {
  const index = boundsIndexOf(bounds);
  if (!index) return null;
  const C = BOUNDS_INDEX_CELL;
  const x0 = Math.max(0, Math.floor((minX - index.minX) / C)), x1 = Math.min(index.cols - 1, Math.floor((maxX - index.minX) / C));
  const z0 = Math.max(0, Math.floor((minZ - index.minZ) / C)), z1 = Math.min(index.rows - 1, Math.floor((maxZ - index.minZ) / C));
  const out: number[] = [];
  if (x0 > x1 || z0 > z1) return out;
  index.gen = (index.gen + 1) >>> 0;
  if (index.gen === 0) { index.stamp.fill(0); index.gen = 1; }
  const { starts, items, stamp, gen } = index;
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const s: number = z * index.cols + x;
      for (let k: number = starts[s]!; k < starts[s + 1]!; k++) {
        const i = items[k]!;
        if (stamp[i] === gen) continue;
        stamp[i] = gen;
        const b = bounds[i]!;
        if (Math.max(b.minX, b.maxX) < minX || Math.min(b.minX, b.maxX) > maxX || Math.max(b.minZ, b.maxZ) < minZ || Math.min(b.minZ, b.maxZ) > maxZ) continue;
        out.push(i);
      }
    }
  }
  return out.sort((a, b) => a - b);
}

/** Indices croissants des bornes de `bounds` qui peuvent toucher le segment (ax, az) -> (bx, bz) elargi
 *  de `pad` (somme du segment et d'un carre de demi-cote `pad`), ou null si la liste n'est pas indexee
 *  (parcours complet attendu de l'appelant). 2026-11-19, KI-81 : boundsInBox prend tout le rectangle du
 *  segment, des milliers d'obstacles pour un trajet de 180 cases teste a chaque sous-pas par chaque
 *  unite ; ici, seuls les seaux traverses par la bande du segment. Sur-ensemble des bornes que le segment
 *  coupe (bornes elargies de `pad` au plus comprises), dans l'ordre de la liste : meme premier obstacle
 *  touche, memes obstacles bloquants qu'avec boundsInBox. */
export function boundsNearSegment(bounds: ObstacleBounds[], ax: number, az: number, bx: number, bz: number, pad = 0): number[] | null {
  const index = boundsIndexOf(bounds);
  if (!index) return null;
  const C = BOUNDS_INDEX_CELL;
  // Marge infime contre les arrondis du calcul des intervalles de rangee.
  const p = pad + 1e-6;
  const minX = Math.min(ax, bx) - p, maxX = Math.max(ax, bx) + p, minZ = Math.min(az, bz) - p, maxZ = Math.max(az, bz) + p;
  const z0 = Math.max(0, Math.floor((minZ - index.minZ) / C)), z1 = Math.min(index.rows - 1, Math.floor((maxZ - index.minZ) / C));
  const out: number[] = [];
  if (z0 > z1 || Math.min(index.cols - 1, Math.floor((maxX - index.minX) / C)) < Math.max(0, Math.floor((minX - index.minX) / C))) return out;
  index.gen = (index.gen + 1) >>> 0;
  if (index.gen === 0) { index.stamp.fill(0); index.gen = 1; }
  const { starts, items, stamp, gen } = index;
  const dz = bz - az;
  for (let z = z0; z <= z1; z++) {
    // Partie du segment dont z tombe dans la rangee elargie de la marge, puis ses x elargis.
    const rowMin = index.minZ + z * C - p, rowMax = index.minZ + (z + 1) * C + p;
    let t0 = 0, t1 = 1;
    if (Math.abs(dz) < 1e-12) {
      if (az < rowMin || az > rowMax) continue;
    } else {
      let ta = (rowMin - az) / dz, tb = (rowMax - az) / dz;
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(0, ta);
      t1 = Math.min(1, tb);
      if (t0 > t1) continue;
    }
    const xa = ax + (bx - ax) * t0, xb = ax + (bx - ax) * t1;
    const x0 = Math.max(0, Math.floor((Math.min(xa, xb) - p - index.minX) / C)), x1 = Math.min(index.cols - 1, Math.floor((Math.max(xa, xb) + p - index.minX) / C));
    for (let x = x0; x <= x1; x++) {
      const s: number = z * index.cols + x;
      for (let k: number = starts[s]!; k < starts[s + 1]!; k++) {
        const i = items[k]!;
        if (stamp[i] === gen) continue;
        stamp[i] = gen;
        const b = bounds[i]!;
        if (Math.max(b.minX, b.maxX) < minX || Math.min(b.minX, b.maxX) > maxX || Math.max(b.minZ, b.maxZ) < minZ || Math.min(b.minZ, b.maxZ) > maxZ) continue;
        out.push(i);
      }
    }
  }
  return out.sort((a, b) => a - b);
}

/** Marge de tolerance (cases) pour un test de visibilite degagee — retrecit
 *  legerement chaque obstacle pour qu'un rayon qui l'effleure a peine ne soit
 *  pas compte comme bloque. Deplacee ici (2026-08-13, chantier optimisation)
 *  depuis `movementSystem.findSteeringPoint`, qui la definissait localement —
 *  doit vivre a cote de `getShrunkObstacleBoundsList` pour que le cache
 *  ci-dessous reste correct si jamais cette valeur change un jour. */
export const VISIBILITY_MARGIN = 0.05;

const shrunkBoundsCache = new WeakMap<ObstacleDef[], ObstacleBounds[]>();

/**
 * Bornes RETRECIES de VISIBILITY_MARGIN, mises en cache par reference de
 * tableau — meme motif que `getObstacleBoundsList` (2026-08-13, chantier
 * optimisation, suite du correctif du 2026-08-10). `movementSystem.findSteeringPoint`
 * recalculait un objet "shrunk" par PAIRE (coin candidat x obstacle du
 * plateau) a CHAQUE appel — avec ~20 coins candidats et ~100 obstacles sur
 * la carte "vague1-20", ca faisait jusqu'a 2000 objets ephemeres par appel,
 * pour un calcul entierement INDEPENDANT de l'entite/de la cible (seule la
 * geometrie des obstacles compte). Ce calcul ne depend que des obstacles,
 * exactement comme `obstacleBounds` — meme eligibilite au cache.
 */
export function getShrunkObstacleBoundsList(obstacles: ObstacleDef[]): ObstacleBounds[] {
  let cached = shrunkBoundsCache.get(obstacles);
  if (!cached) {
    const raw = getObstacleBoundsList(obstacles);
    cached = raw.map((b) => ({
      minX: b.minX + VISIBILITY_MARGIN,
      maxX: b.maxX - VISIBILITY_MARGIN,
      minZ: b.minZ + VISIBILITY_MARGIN,
      maxZ: b.maxZ - VISIBILITY_MARGIN,
    }));
    shrunkBoundsCache.set(obstacles, cached);
  }
  return cached;
}

/** Falaises du relief (ObstacleDef.terrainCliff) d'une liste d'obstacles,
 *  bornes en cache par reference de tableau (meme motif que boundsCache). */
const cliffBoundsCache = new WeakMap<ObstacleDef[], ObstacleBounds[]>();

/** Vrai si le segment (ax, az) -> (bx, bz) traverse une falaise : aretes
 *  dont les profils de hauteur ne se raccordent pas (computeCliffObstacles),
 *  le MEME critere que la collision et le pathfinding. */
export function crossesTerrainCliff(ax: number, az: number, bx: number, bz: number, obstacles: ObstacleDef[]): boolean {
  let cliffs = cliffBoundsCache.get(obstacles);
  if (!cliffs) {
    cliffs = obstacles.filter((o) => o.terrainCliff === true).map(obstacleBounds);
    cliffBoundsCache.set(obstacles, cliffs);
  }
  const near = boundsNearSegment(cliffs, ax, az, bx, bz);
  for (const b of near ? near.map((i) => cliffs![i]!) : cliffs) if (segmentIntersectsBox(ax, az, bx - ax, bz - az, b) !== null) return true;
  return false;
}

/** Marge (cases) retiree au rayon pour bodyPathNearTerrainCliff : une unite
 *  centree dans une rampe d'une case (a exactement un rayon de chaque flanc)
 *  n'est pas consideree comme frolant ses flancs. */
const CLIFF_BODY_CLEARANCE_SLACK = 0.05;

/** Relief : vrai si le CORPS (cercle de rayon `radius`, 0 = simple ligne
 *  entre centres) qui suivrait le
 *  segment (ax, az) -> (bx, bz) passerait trop pres d'une falaise, bout de
 *  mur compris. La ligne entre centres peut frôler l'extremite d'un flanc
 *  de pente (mur raccourci au pied, voir SLOPE_SIDE_BLOCK_THRESHOLD) et
 *  sembler degagee alors que le corps y butte : le deplacement passe alors
 *  par le chemin A* (centres de case) plutot que par la ligne droite. */
export function bodyPathNearTerrainCliff(ax: number, az: number, bx: number, bz: number, radius: number, obstacles: ObstacleDef[]): boolean {
  let cliffs = cliffBoundsCache.get(obstacles);
  if (!cliffs) {
    cliffs = obstacles.filter((o) => o.terrainCliff === true).map(obstacleBounds);
    cliffBoundsCache.set(obstacles, cliffs);
  }
  const m = Math.max(0, radius - CLIFF_BODY_CLEARANCE_SLACK);
  // Grand monde : falaises proches de la bande du segment (elargie de la marge) seulement.
  const near = boundsNearSegment(cliffs, ax, az, bx, bz, m);
  for (const b of near ? near.map((i) => cliffs![i]!) : cliffs) {
    const grown = { minX: b.minX - m, maxX: b.maxX + m, minZ: b.minZ - m, maxZ: b.maxZ + m };
    if (segmentIntersectsBox(ax, az, bx - ax, bz - az, grown) !== null) return true;
  }
  return false;
}

/** Distance d'un point a une cible, pour la portee (aggro, attaque,
 *  arret de poursuite) : jusqu'a son centre, ou jusqu'a la LIGNE d'une piece
 *  de mur V2 (Entity.wall) — un segment de 2 cases se frappe sur toute sa
 *  longueur, pas seulement en son milieu. Le rayon de la cible s'ajoute
 *  ensuite comme pour toute entite (BuildingDef.radius). */
export function targetDistance(x: number, z: number, target: { x: number; z: number; wall: { ax: number; az: number; bx: number; bz: number } | null }): number {
  return target.wall ? distanceToSegment(x, z, target.wall) : Math.hypot(target.x - x, target.z - z);
}

/** Murs V2 : vrai si le CORPS (rayon `radius`) qui suivrait le segment
 *  (ax, az) -> (bx, bz) toucherait une palissade (capsule), `ignore` excepte
 *  (la cible elle-meme). La ligne de visee seule (findBlockingObstacle) peut
 *  passer dans un interstice plus etroit que l'unite, entre deux murs : le
 *  deplacement passe alors par A* plutot que de s'y coincer. Meme marge que
 *  les falaises. Meme regle pour les batiments poses librement (2026-11-06,
 *  G48) : deux batiments a 0,2 case laissent passer une ligne, jamais un corps. */
const structuresCache = new WeakMap<ObstacleDef[], ObstacleDef[]>();

export function bodyPathNearStructure(ax: number, az: number, bx: number, bz: number, radius: number, obstacles: ObstacleDef[], ignore: ObstacleDef | null = null): boolean {
  let structures = structuresCache.get(obstacles);
  if (!structures) {
    structures = obstacles.filter((o) => o.line !== undefined || o.footprint !== undefined);
    structuresCache.set(obstacles, structures);
  }
  const m = Math.max(0, radius - CLIFF_BODY_CLEARANCE_SLACK);
  const path = { ax, az, bx, bz };
  for (const o of structures) {
    // La cible elle-meme (son emprise, et les pieces d'un batiment a cour) n'est jamais un obstacle sur la route.
    if (isOwnObstacle(o, ignore)) continue;
    if (o.line ? segmentDistance(path, o.line) < o.line.halfWidth + m : segmentEntersOrientedBox(o.footprint!, ax, az, bx, bz, m) !== null) return true;
  }
  return false;
}

/** Attaque de corps a corps, qui exige un contact physique (voir
 *  MELEE_CONTACT_RANGE). Seul point de decision. */
export function isMeleeAttack(stats: Pick<UnitStats, 'attackRange'>): boolean {
  return stats.attackRange <= MELEE_CONTACT_RANGE;
}

/** Intersection segment/rectangle par la methode des tranches (slab method).
 *  Renvoie le t d'entree dans [0, 1] le long du segment (a partir de (ax,az),
 *  direction (dx,dz)), ou null si aucune intersection ne se produit sur sa
 *  longueur reelle. Partage entre combatSystem (ligne de tir) et
 *  movementSystem (contournement pendant la poursuite). */
export function segmentIntersectsBox(
  ax: number,
  az: number,
  dx: number,
  dz: number,
  bounds: ObstacleBounds,
): number | null {
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-9) {
    if (ax < bounds.minX || ax > bounds.maxX) return null;
  } else {
    let t1 = (bounds.minX - ax) / dx;
    let t2 = (bounds.maxX - ax) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dz) < 1e-9) {
    if (az < bounds.minZ || az > bounds.maxZ) return null;
  } else {
    let t1 = (bounds.minZ - az) / dz;
    let t2 = (bounds.maxZ - az) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin;
}

/**
 * Premier obstacle dont l'emprise (un rectangle exact de tilesX x tilesZ
 * cases, jamais un cercle approximatif) coupe le segment a -> b. Renvoie
 * aussi le point d'entree dans le rectangle (utile pour viser un projectile
 * dessus plutot que sur la cible) et le centre (utile au contournement).
 *
 * Deplace ici depuis sim/systems/combat.ts (2026-08-10, chantier Cavalier
 * leger) : c'est exactement le test de "trajectoire libre" dont la capacite
 * Charge a besoin (voir sim/systems/abilities.ts) — aucune raison d'avoir une
 * deuxieme implementation du meme test de ligne degagee. Tous les appelants
 * (ligne de tir en combat, contournement en mouvement, trajectoire de charge)
 * partagent maintenant cette seule fonction.
 *
 * `ignore` (2026-08-16, correctif "un batiment se bloque lui-meme") : un
 * obstacle a exclure du test, par EGALITE DE REFERENCE — sert a passer
 * `target.footprintObstacle` quand `b` est le CENTRE d'une cible qui a
 * elle-meme un footprint de collision (Mine/Baliste, voir Entity.footprintObstacle) :
 * sans ca, le segment attaquant->cible se termine toujours a l'interieur du
 * propre rectangle de la cible, qui se declare donc "bloquant" pour
 * n'importe quel tir/poursuite qui la vise, empechant tout hit reel. `null`/
 * absent : comportement inchange, aucun obstacle exclu.
 *
 * `forShot` : test d'une LIGNE DE TIR (attaque, capacite) plutot que d'un
 * trajet ; les obstacles `blocksShots === false` (pieces de mur, eau, arbres) sont alors
 * transparents. Absent : tout obstacle bloque (deplacement, poursuite).
 */
export function findBlockingObstacle(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  obstacles: ObstacleDef[],
  ignore?: ObstacleDef | null,
  forShot = false,
): { impactX: number; impactZ: number; centerX: number; centerZ: number } | null {
  const dx = bx - ax;
  const dz = bz - az;

  const boundsList = getObstacleBoundsList(obstacles);
  // Grand monde : seuls les obstacles proches du segment peuvent le couper ; parcourus dans l'ordre de
  // la liste, le premier touche est le meme (boundsNearSegment, 2026-11-19 ; boundsInBox avant).
  const near = boundsNearSegment(boundsList, ax, az, bx, bz);
  const count = near ? near.length : obstacles.length;
  for (let k = 0; k < count; k++) {
    const i = near ? near[k]! : k;
    // Batiment a cour (ObstacleDef.court, G85) : ses pieces sont ignorees comme son emprise.
    if (ignore && isOwnObstacle(obstacles[i]!, ignore)) continue;
    if (forShot && obstacles[i]!.blocksShots === false) continue;
    const bounds = boundsList[i]!;
    let hit = segmentIntersectsBox(ax, az, dx, dz, bounds);
    if (hit === null) continue;
    // Piece de mur V2 : la boite n'est qu'un premier filtre, la capsule
    // decide (une diagonale ne bloque pas tout son rectangle).
    const line = obstacles[i]!.line;
    if (line) {
      hit = segmentHitsCapsule({ ax, az, bx, bz }, line, line.halfWidth);
      if (hit === null) continue;
    }
    // Empreinte continue (G48) : idem, le rectangle oriente decide.
    const footprint = obstacles[i]!.footprint;
    if (footprint) {
      hit = segmentEntersOrientedBox(footprint, ax, az, bx, bz);
      if (hit === null) continue;
    }

    return {
      impactX: ax + dx * hit,
      impactZ: az + dz * hit,
      centerX: (bounds.minX + bounds.maxX) / 2,
      centerZ: (bounds.minZ + bounds.maxZ) / 2,
    };
  }

  return null;
}
