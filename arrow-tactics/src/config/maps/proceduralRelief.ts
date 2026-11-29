import { classifyCellFromCornerLevels, type TerrainElevationCellDef } from '../terrainElevation';
import { fbm, hash2, quantiles, smoothstep, valueNoise } from './proceduralNoise';

/**
 * Relief de la Survie procedurale (2026-11-18, regles « monde naturel », PROVISOIRES jusqu'a
 * l'essai d'Antoine). Remplace les petites collines rondes a rampe unique de 3 cases :
 *  1. MASSIFS : un bruit a grande echelle (domaine deforme, trois octaves, variation regionale)
 *     decoupe en niveaux 0, 1 et 2 par quantiles (part du relief tiree par graine) ; rien a moins
 *     de RELIEF_START cases du camp (plaine, anneau des vagues), fondu sur RELIEF_FADE cases, ni a
 *     moins de RELIEF_EDGE_MARGIN cases du bord ;
 *  2. FORMES : ouverture morphologique (disque de rayon SHAPE_RADIUS) des hauteurs puis des
 *     basses terres : plus de lanieres ni de prolongements de moins de 5 cases, plus de vallee
 *     ou de passage de moins de 5 cases entre deux reliefs ; petits plateaux et petites cuvettes
 *     supprimes ; niveau 2 au moins LEDGE cases a l'interieur du niveau 1 (corniche praticable) ;
 *  3. VERSANTS : chaque sommet de grille est « doux » ou « falaise » selon un bruit lent
 *     (longues sections de l'un ou de l'autre, qui suivent les formes). Une case basse dont un
 *     sommet doux touche une case plus haute monte vers lui : pente cardinale, de coin ou de coin
 *     interieure (config/terrainElevation.ts, classifyCellFromCornerLevels), sinon falaise. Deux
 *     cases voisines lisent les memes sommets : leurs aretes se raccordent toujours, sauf au
 *     pied d'une falaise. Une selle (deux sommets hauts en diagonale) devient une falaise d'un cote ;
 *  4. ACCES : chaque plateau a au moins un acces large d'au moins ACCESS_MIN_WIDTH cases (chaine
 *     d'aretes praticables vers le bas, ou vers le haut pour un creux enferme, mesuree d'un bout
 *     a l'autre ; un de plus par ACCESS_PER_PERIMETER aretes de pourtour) ; sinon des sommets
 *     sont forces doux sur ~6 cases, du cote du camp (puis loin des acces existants). Toute
 *     region isolee par des falaises recoit de meme un acces. Dernier recours : massif aplani ou
 *     cuvette comblee (jamais de plateau inaccessible).
 * Pur et deterministe (bruits de proceduralNoise.ts, aucun tirage RNG).
 */

/** Distance (cases) au centre en deca de laquelle aucun relief n'apparait (anneau des vagues 18-26). */
export const RELIEF_START = 27;
/** Marge (cases) sans relief le long du bord de la carte : aucune laniere de plateau ni de basses terres contre le vide. */
const RELIEF_EDGE_MARGIN = 6;
const RELIEF_FADE = 14;
/** Longueur d'onde des massifs et amplitude de la deformation du domaine (cases). */
const RELIEF_SCALE = 36;
const RELIEF_WARP = 14;
/** Part des cases (hors fondu) en relief, tiree par graine dans [MIN ; MAX]. */
const RELIEF_SHARE_MIN = 0.14;
const RELIEF_SHARE_MAX = 0.24;
/** Part du relief au niveau 2. */
const HIGH_SHARE = 0.3;
const SHAPE_RADIUS = 2;
const MIN_PLATEAU_CELLS = 70;
const MIN_BASIN_CELLS = 70;
const MIN_TOP_CELLS = 40;
/** Creux de niveau 1 enfermes dans un sommet de niveau 2 : combles en dessous de cette taille (cases). */
const MIN_HOLE_CELLS = 150;
const LEDGE = 3;
/** Versants : longueur d'onde du bruit doux / falaise (cases) et seuil (~55 % de sommets doux). */
const GENTLE_SCALE = 22;
const GENTLE_THRESHOLD = 0.52;
/** Acces d'un plateau : largeur minimale (cases, etendue d'une chaine d'aretes praticables), un acces par tranche de
 *  pourtour, demi-portee (cases) des sommets forces doux autour d'un acces cree. */
export const ACCESS_MIN_WIDTH = 4;
const ACCESS_PER_PERIMETER = 110;
const ACCESS_SPAN = 3.2;

/** Acces large d'un plateau : case basse (pente) et case haute (plateau) au milieu de l'acces. */
export interface ReliefAccess {
  lowX: number;
  lowZ: number;
  highX: number;
  highZ: number;
  width: number;
}

/** Plateau : cases plates d'un meme niveau >= 1, reliees. */
export interface ReliefPlateau {
  level: number;
  cells: number;
  cx: number;
  cz: number;
  accesses: ReliefAccess[];
}

export interface ReliefResult {
  /** Niveau logique de chaque case (grille (z + demi-cote) x cote + (x + demi-cote)). */
  level: Uint8Array;
  /** Niveau des cases plates, -1 pour une pente. */
  flat: Int8Array;
  /** Pas praticable de la case vers sa voisine est / sud (aretes raccordees, les deux cases dans la carte). */
  passE: Uint8Array;
  passS: Uint8Array;
  entries: TerrainElevationCellDef[];
  plateaus: ReliefPlateau[];
  share: number;
  forcedAccesses: number;
  flattened: number;
  /** Plateaux encore sans assez d'acces larges et regions encore isolees a la fin (0 attendu). */
  unresolved: number;
}

function discOffsets(r: number): [number, number][] {
  const out: [number, number][] = [];
  const rr = (r + 0.5) * (r + 0.5);
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dz * dz <= rr) out.push([dx, dz]);
  return out;
}

/** `start` (essai, camp agrandi) : distance au centre ou le relief commence ; RELIEF_START par defaut. */
export function generateRelief(seed: number, size: number, inMap: Uint8Array, radius: number, start: number = RELIEF_START): ReliefResult {
  const half = size / 2;
  const N = size * size;
  const V = size + 1;
  const xOf = (i: number) => (i % size) - half;
  const zOf = (i: number) => Math.floor(i / size) - half;

  /** Erosion : case gardee si toutes les cases du disque sont dans le masque (hors carte : `voidIn`). */
  const erode = (mask: Uint8Array, offs: [number, number][], voidIn: boolean): Uint8Array => {
    const out = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (!mask[i]) continue;
      const x = i % size, z = (i - x) / size;
      let ok = 1;
      for (const [dx, dz] of offs) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= size || nz >= size || !inMap[nz * size + nx]) {
          if (voidIn) continue;
          ok = 0;
          break;
        }
        if (!mask[nz * size + nx]) { ok = 0; break; }
      }
      out[i] = ok;
    }
    return out;
  };
  const dilate = (mask: Uint8Array, offs: [number, number][]): Uint8Array => {
    const out = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (!mask[i]) continue;
      const x = i % size, z = (i - x) / size;
      for (const [dx, dz] of offs) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
        const j = nz * size + nx;
        if (inMap[j]) out[j] = 1;
      }
    }
    return out;
  };
  /** Composantes 4-connexes d'un masque : etiquettes (0 = hors masque) et tailles. */
  const components = (mask: Uint8Array): { label: Int32Array; sizes: number[] } => {
    const label = new Int32Array(N);
    const sizes = [0];
    const queue = new Int32Array(N);
    for (let s = 0; s < N; s++) {
      if (!mask[s] || label[s]) continue;
      const id = sizes.length;
      let tail = 0;
      queue[tail++] = s;
      label[s] = id;
      for (let head = 0; head < tail; head++) {
        const i = queue[head]!;
        const x = i % size;
        for (const j of [x + 1 < size ? i + 1 : -1, x > 0 ? i - 1 : -1, i + size < N ? i + size : -1, i >= size ? i - size : -1]) {
          if (j < 0 || !mask[j] || label[j]) continue;
          label[j] = id;
          queue[tail++] = j;
        }
      }
      sizes.push(tail);
    }
    return { label, sizes };
  };

  // ---- 1. Champ des massifs.
  const m = new Float32Array(N);
  const allowed = new Uint8Array(N);
  const sample: number[] = [];
  const near: number[] = [];
  for (let i = 0; i < N; i++) {
    if (!inMap[i]) continue;
    const x = xOf(i), z = zOf(i);
    const d = Math.hypot(x, z);
    if (d < start || d > radius - RELIEF_EDGE_MARGIN) continue;
    allowed[i] = 1;
    const wx = (fbm(seed + 501, x / 40, z / 40) - 0.5) * 2 * RELIEF_WARP;
    const wz = (fbm(seed + 503, x / 40, z / 40) - 0.5) * 2 * RELIEF_WARP;
    const px = (x + wx) / RELIEF_SCALE, pz = (z + wz) / RELIEF_SCALE;
    let v = 0.55 * valueNoise(seed + 511, px, pz) + 0.3 * valueNoise(seed + 513, px * 2.03, pz * 2.03) + 0.15 * valueNoise(seed + 517, px * 4.1, pz * 4.1);
    v += 0.3 * (valueNoise(seed + 519, x / 110, z / 110) - 0.5);
    v -= 0.6 * (1 - smoothstep(start, start + RELIEF_FADE, d));
    m[i] = v;
    (d >= start + RELIEF_FADE ? sample : near).push(v);
  }
  const share = RELIEF_SHARE_MIN + (RELIEF_SHARE_MAX - RELIEF_SHARE_MIN) * hash2(seed + 523, 0, 0);
  const pool = sample.length >= 400 ? sample : [...sample, ...near];
  const [t1, t2] = quantiles(pool, [1 - share, 1 - share * HIGH_SHARE]) as [number, number];

  // ---- 2. Formes.
  const disc = discOffsets(SHAPE_RADIUS);
  let a1: Uint8Array = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (allowed[i] && m[i]! > t1) a1[i] = 1;
  for (let k = 0; k < 2; k++) {
    const opened = dilate(erode(a1, disc, true), disc);
    let low: Uint8Array = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (inMap[i] && !(opened[i] && allowed[i])) low[i] = 1;
    low = dilate(erode(low, disc, false), disc);
    a1 = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (inMap[i] && allowed[i] && !low[i]) a1[i] = 1;
  }
  {
    const { label, sizes } = components(a1);
    for (let i = 0; i < N; i++) if (a1[i] && sizes[label[i]!]! < MIN_PLATEAU_CELLS) a1[i] = 0;
    const lowMask = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (inMap[i] && !a1[i]) lowMask[i] = 1;
    const lc = components(lowMask);
    const centerLabel = lc.label[half * size + half]!;
    for (let i = 0; i < N; i++) if (lowMask[i] && lc.label[i] !== centerLabel && lc.sizes[lc.label[i]!]! < MIN_BASIN_CELLS && allowed[i]) a1[i] = 1;
  }
  const core = erode(a1, discOffsets(LEDGE), true);
  let a2: Uint8Array = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (core[i] && m[i]! > t2) a2[i] = 1;
  {
    const opened = dilate(erode(a2, disc, true), disc);
    a2 = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (opened[i] && core[i]) a2[i] = 1;
    const { label, sizes } = components(a2);
    for (let i = 0; i < N; i++) if (a2[i] && sizes[label[i]!]! < MIN_TOP_CELLS) a2[i] = 0;
  }
  {
    // Creux de niveau 1 enfermes dans le niveau 2 (aucune voisine de niveau 0 ni hors carte) : petits, combles.
    const only1 = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (a1[i] && !a2[i]) only1[i] = 1;
    const { label, sizes } = components(only1);
    const open = new Uint8Array(sizes.length);
    for (let i = 0; i < N; i++) {
      if (!only1[i]) continue;
      const x = i % size;
      for (const j of [x + 1 < size ? i + 1 : -1, x > 0 ? i - 1 : -1, i + size < N ? i + size : -1, i >= size ? i - size : -1]) if (j < 0 || !inMap[j] || !a1[j]) open[label[i]!] = 1;
    }
    for (let i = 0; i < N; i++) if (only1[i] && !open[label[i]!] && sizes[label[i]!]! < MIN_HOLE_CELLS) a2[i] = 1;
  }
  const level = new Uint8Array(N);
  for (let i = 0; i < N; i++) level[i] = a1[i]! + a2[i]!;

  // ---- 3. Versants : sommets doux ou falaise.
  const maxA = new Int8Array(V * V);
  const minA = new Int8Array(V * V);
  const around = () => {
    maxA.fill(-1);
    minA.fill(99);
    for (let i = 0; i < N; i++) {
      if (!inMap[i]) continue;
      const x = i % size, z = (i - x) / size, b = z * V + x, L = level[i]!;
      for (const v of [b, b + 1, b + V, b + V + 1]) {
        if (L > maxA[v]!) maxA[v] = L;
        if (L < minA[v]!) minA[v] = L;
      }
    }
  };
  around();
  const gNoise = new Float32Array(V * V);
  const gentle = new Uint8Array(V * V);
  const locked = new Uint8Array(V * V);
  for (let v = 0; v < V * V; v++) {
    gNoise[v] = fbm(seed + 531, ((v % V) - half) / GENTLE_SCALE, (Math.floor(v / V) - half) / GENTLE_SCALE);
    gentle[v] = gNoise[v]! < GENTLE_THRESHOLD ? 1 : 0;
  }
  const cornerLv = new Uint8Array(N * 4);
  const flat = new Int8Array(N);
  const passE = new Uint8Array(N);
  const passS = new Uint8Array(N);
  let entries: TerrainElevationCellDef[] = [];
  const high = (i: number, v: number) => (gentle[v] && maxA[v]! > level[i]! ? 1 : 0);
  /** Vrai si aucun sommet de la case ne touche une case plus haute (case plate a son niveau). */
  const lowAround = (i: number, b: number) => { const L = level[i]!; return maxA[b]! <= L && maxA[b + 1]! <= L && maxA[b + V]! <= L && maxA[b + V + 1]! <= L; };
  const shape = () => {
    // Selles : un des deux sommets hauts en diagonale devient falaise (le moins doux, hors acces force).
    for (let round = 0; round < 40; round++) {
      let changed = false;
      for (let i = 0; i < N; i++) {
        if (!inMap[i]) continue;
        const x = i % size, b = ((i - x) / size) * V + x;
        if (lowAround(i, b)) continue;
        const h0 = high(i, b), h1 = high(i, b + 1), h2 = high(i, b + V), h3 = high(i, b + V + 1);
        let p = -1, q = -1;
        if (h0 && h3 && !h1 && !h2) { p = b; q = b + V + 1; } else if (h1 && h2 && !h0 && !h3) { p = b + 1; q = b + V; }
        if (p < 0) continue;
        const pick = locked[p] && !locked[q] ? q : locked[q] && !locked[p] ? p : gNoise[p]! >= gNoise[q]! ? p : q;
        gentle[pick] = 0;
        locked[pick] = 0;
        changed = true;
      }
      if (!changed) break;
    }
    entries = [];
    for (let i = 0; i < N; i++) {
      if (!inMap[i]) continue;
      const x = i % size, b = ((i - x) / size) * V + x, L = level[i]!;
      if (lowAround(i, b)) {
        cornerLv[i * 4] = cornerLv[i * 4 + 1] = cornerLv[i * 4 + 2] = cornerLv[i * 4 + 3] = L;
        flat[i] = L;
        if (L > 0) entries.push({ x: xOf(i), z: zOf(i), level: L });
        continue;
      }
      const lv: [number, number, number, number] = [L + high(i, b), L + high(i, b + 1), L + high(i, b + V), L + high(i, b + V + 1)];
      let c = classifyCellFromCornerLevels(lv);
      if (c === null || c === 'saddle') {
        lv.fill(L);
        c = { level: L };
      }
      for (let k = 0; k < 4; k++) cornerLv[i * 4 + k] = lv[k]!;
      flat[i] = c.slope ? -1 : c.level;
      if (c.level > 0 || c.slope) entries.push(c.slope ? { x: xOf(i), z: zOf(i), level: c.level, slope: c.slope } : { x: xOf(i), z: zOf(i), level: c.level });
    }
    for (let i = 0; i < N; i++) {
      passE[i] = 0;
      passS[i] = 0;
      if (!inMap[i]) continue;
      const x = i % size;
      if (x + 1 < size && inMap[i + 1] && cornerLv[i * 4 + 1] === cornerLv[(i + 1) * 4] && cornerLv[i * 4 + 3] === cornerLv[(i + 1) * 4 + 2]) passE[i] = 1;
      if (i + size < N && inMap[i + size] && cornerLv[i * 4 + 2] === cornerLv[(i + size) * 4] && cornerLv[i * 4 + 3] === cornerLv[(i + size) * 4 + 1]) passS[i] = 1;
    }
  };
  /** Pas praticable entre deux cases voisines. */
  const pass = (a: number, b: number): boolean => (b === a + 1 ? passE[a] === 1 : b === a - 1 ? passE[b] === 1 : b === a + size ? passS[a] === 1 : passS[b] === 1);
  /** Voisins est, ouest, sud, nord (-1 hors grille), dans un tableau partage : jamais d'appel imbrique. */
  const nb4 = [0, 0, 0, 0];
  const neighbors4 = (i: number): number[] => { const x = i % size; nb4[0] = x + 1 < size ? i + 1 : -1; nb4[1] = x > 0 ? i - 1 : -1; nb4[2] = i + size < N ? i + size : -1; nb4[3] = i >= size ? i - size : -1; return nb4; };

  // ---- 4. Acces.
  let forcedAccesses = 0;
  let flattened = 0;
  /** Sommets forces doux autour du milieu de l'arete (a, b), entre les niveaux H - 1 et H. */
  const force = (a: number, b: number) => {
    const H = Math.max(level[a]!, level[b]!);
    const mx = (xOf(a) + xOf(b)) / 2 + 0.5, mz = (zOf(a) + zOf(b)) / 2 + 0.5;
    for (let vz = Math.floor(mz - ACCESS_SPAN); vz <= Math.ceil(mz + ACCESS_SPAN); vz++) {
      for (let vx = Math.floor(mx - ACCESS_SPAN); vx <= Math.ceil(mx + ACCESS_SPAN); vx++) {
        if (Math.hypot(vx - mx, vz - mz) > ACCESS_SPAN) continue;
        const ix = vx + half, iz = vz + half;
        if (ix < 0 || iz < 0 || ix >= V || iz >= V) continue;
        const v = iz * V + ix;
        if (maxA[v] === H && minA[v] === H - 1) { gentle[v] = 1; locked[v] = 1; }
      }
    }
    forcedAccesses++;
  };
  /** Plateaux, leurs acces larges, aretes a forcer (plateaux sans assez d'acces) et regions isolees. */
  const analyse = (): { plateaus: ReliefPlateau[]; deficits: [number, number][]; isolated: [number, number][] } => {
    // Regions praticables (relief seul) ; principale = celle du camp.
    const region = new Int32Array(N);
    const queue = new Int32Array(N);
    let regions = 0;
    for (let s = 0; s < N; s++) {
      if (!inMap[s] || region[s]) continue;
      regions++;
      let tail = 0;
      queue[tail++] = s;
      region[s] = regions;
      for (let h = 0; h < tail; h++) {
        const i = queue[h]!;
        for (const j of neighbors4(i)) {
          if (j < 0 || !inMap[j] || region[j] || !pass(i, j)) continue;
          region[j] = regions;
          queue[tail++] = j;
        }
      }
    }
    const mainRegion = region[half * size + half]!;
    // Plateaux : cases plates de leur niveau logique, reliees, niveau par niveau (un sommet de
    // niveau 2 touche son niveau 1 par une falaise : deux plateaux distincts).
    const members: number[][] = [];
    for (const lv of [1, 2]) {
      const plat = new Uint8Array(N);
      for (let i = 0; i < N; i++) if (inMap[i] && level[i] === lv && flat[i] === lv) plat[i] = 1;
      const pl = components(plat);
      const list: number[][] = pl.sizes.map(() => []);
      for (let i = 0; i < N; i++) if (pl.label[i]) list[pl.label[i]!]!.push(i);
      members.push(...list.slice(1));
    }
    const deficits: [number, number][] = [];
    const plateaus: ReliefPlateau[] = [];
    for (const cells of members) {
      const L = level[cells[0]!]!;
      // Pourtour et acces : aretes vers une case de niveau logique inferieur (on descend du plateau) ;
      // pour un creux enferme dans un niveau plus haut (aucune voisine plus basse), vers le haut.
      let lowerSide = false;
      for (const p of cells) {
        for (const q of neighbors4(p)) if (q >= 0 && inMap[q] && level[q]! < L) { lowerSide = true; break; }
        if (lowerSide) break;
      }
      const other = (q: number) => (lowerSide ? level[q]! < L : level[q]! > L);
      let perimeter = 0;
      const edges = new Map<number, { p: number; q: number; dir: number }>();
      for (const p of cells) {
        neighbors4(p).forEach((q, dir) => {
          if (q < 0 || !inMap[q] || !other(q)) return;
          perimeter++;
          if (pass(p, q)) edges.set(p * 4 + dir, { p, q, dir });
        });
      }
      const seen = new Set<number>();
      const wide: ReliefAccess[] = [];
      // Chaines d'aretes praticables reliees par un sommet (le long du bord, coins et escaliers compris).
      // Largeur d'un acces = etendue de sa chaine (cases) : plus grande distance entre milieux d'aretes,
      // plus une arete ; une rangee droite de n aretes mesure n, un escalier en diagonale ~0,7 n.
      const ends = (e: { p: number; dir: number }): [number, number] => {
        const x = e.p % size, b = ((e.p - x) / size) * V + x;
        return e.dir === 0 ? [b + 1, b + V + 1] : e.dir === 1 ? [b, b + V] : e.dir === 2 ? [b + V, b + V + 1] : [b, b + 1];
      };
      const midOf = (e: { p: number; dir: number }): [number, number] => {
        const x = xOf(e.p), z = zOf(e.p);
        return e.dir === 0 ? [x + 1, z + 0.5] : e.dir === 1 ? [x, z + 0.5] : e.dir === 2 ? [x + 0.5, z + 1] : [x + 0.5, z];
      };
      const byVertex = new Map<number, number[]>();
      for (const [k, e] of edges) for (const v of ends(e)) { const l = byVertex.get(v); if (l) l.push(k); else byVertex.set(v, [k]); }
      for (const [k0, e0] of edges) {
        if (seen.has(k0)) continue;
        const chain = [e0];
        const stack = [k0];
        seen.add(k0);
        while (stack.length > 0) {
          const e = edges.get(stack.pop()!)!;
          for (const v of ends(e)) for (const k of byVertex.get(v)!) if (!seen.has(k)) { seen.add(k); stack.push(k); chain.push(edges.get(k)!); }
        }
        // Diametre par double balayage.
        const far = (from: [number, number]) => { let best = chain[0]!, d = -1; for (const e of chain) { const [mx, mz] = midOf(e); const dd = Math.hypot(mx - from[0], mz - from[1]); if (dd > d) { d = dd; best = e; } } return { e: best, d }; };
        const a = far(midOf(chain[0]!)).e;
        const { e: b, d: span } = far(midOf(a));
        const width = span + 1;
        if (width < ACCESS_MIN_WIDTH) continue;
        const [ax, az] = midOf(a), [bx, bz] = midOf(b);
        const cmx = (ax + bx) / 2, cmz = (az + bz) / 2;
        let mid = chain[0]!, md = Infinity;
        for (const e of chain) { const [mx, mz] = midOf(e); const dd = Math.hypot(mx - cmx, mz - cmz); if (dd < md) { md = dd; mid = e; } }
        const [lo, hi] = lowerSide ? [mid.q, mid.p] : [mid.p, mid.q];
        wide.push({ lowX: xOf(lo), lowZ: zOf(lo), highX: xOf(hi), highZ: zOf(hi), width: +width.toFixed(1) });
      }
      let cx = 0, cz = 0;
      for (const i of cells) { cx += xOf(i); cz += zOf(i); }
      plateaus.push({ level: L, cells: cells.length, cx: cx / cells.length, cz: cz / cells.length, accesses: wide });
      if (perimeter === 0 || wide.length >= Math.max(1, Math.round(perimeter / ACCESS_PER_PERIMETER))) continue;
      // Arete a forcer : vers une case du niveau juste en dessous ; d'abord cote camp, puis loin des acces.
      let best: [number, number] | null = null;
      let bestScore = Infinity;
      for (const p of cells) {
        for (const q of neighbors4(p)) {
          if (q < 0 || !inMap[q] || level[q] !== (lowerSide ? L - 1 : L + 1)) continue;
          const qx = xOf(q), qz = zOf(q);
          const score = (wide.length === 0 ? Math.hypot(qx, qz) : -Math.min(...wide.map((w) => Math.hypot(w.lowX - qx, w.lowZ - qz)))) + hash2(seed + 541, qx, qz) * 0.5;
          if (score < bestScore) { bestScore = score; best = [p, q]; }
        }
      }
      if (best) deficits.push(best);
    }
    // Regions isolees par des falaises (cuvette, plateau sans aucun pas praticable) : arete vers une region
    // voisine d'un niveau d'ecart, la plus proche du camp.
    const isolated = new Map<number, [number, number]>();
    const isoScore = new Map<number, number>();
    for (let i = 0; i < N; i++) {
      if (!inMap[i] || region[i] === mainRegion) continue;
      for (const j of neighbors4(i)) {
        if (j < 0 || !inMap[j] || region[j] === region[i] || Math.abs(level[i]! - level[j]!) !== 1) continue;
        const s = Math.hypot(xOf(j), zOf(j)) + hash2(seed + 547, xOf(j), zOf(j)) * 0.5;
        if (s < (isoScore.get(region[i]!) ?? Infinity)) { isoScore.set(region[i]!, s); isolated.set(region[i]!, [i, j]); }
      }
    }
    return { plateaus, deficits, isolated: [...isolated.values()] };
  };
  shape();
  let state = analyse();
  for (let round = 0; round < 16 && (state.deficits.length > 0 || state.isolated.length > 0); round++) {
    if (round < 10) {
      for (const [a, b] of [...state.deficits, ...state.isolated]) force(a, b);
    } else {
      // Dernier recours : region encore isolee -> niveau de sa voisine (massif aplani ou cuvette comblee),
      // puis niveau 2 ramene a LEDGE cases du niveau 0.
      const regionOf = (start: number): number[] => {
        const out = [start];
        const seen = new Uint8Array(N);
        seen[start] = 1;
        for (let h = 0; h < out.length; h++) for (const j of neighbors4(out[h]!)) if (j >= 0 && inMap[j] && !seen[j] && pass(out[h]!, j)) { seen[j] = 1; out.push(j); }
        return out;
      };
      for (const [a, b] of state.isolated) {
        const target = level[b]!;
        for (const i of regionOf(a)) level[i] = target;
        flattened++;
      }
      const a1m = new Uint8Array(N);
      for (let i = 0; i < N; i++) if (level[i]! >= 1) a1m[i] = 1;
      const coreNow = erode(a1m, discOffsets(LEDGE), true);
      for (let i = 0; i < N; i++) if (level[i] === 2 && !coreNow[i]) level[i] = 1;
      around();
    }
    shape();
    state = analyse();
  }
  return { level, flat, passE, passS, entries, plateaus: state.plateaus, share, forcedAccesses, flattened, unresolved: state.deficits.length + state.isolated.length };
}
