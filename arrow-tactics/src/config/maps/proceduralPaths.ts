/**
 * Couloirs de la Survie procedurale (2026-11-18, regles « monde naturel », PROVISOIRES) : trace de
 * passages degages qui suivent le paysage. Grille de generation (index (z + demi-cote) x cote +
 * (x + demi-cote)) ; pas en 8 directions, jamais a travers une falaise ni en coupant un coin (meme
 * regle que la grille A* de la simulation, sim/pathfinding.ts). Pur et deterministe.
 */

export interface RouteGrid {
  size: number;
  /** 1 = case ou un couloir peut passer. */
  walk: Uint8Array;
  /** Pas praticable vers l'est / le sud (aretes raccordees). */
  passE: Uint8Array;
  passS: Uint8Array;
  /** Cout d'une case (>= 1) : un pas coute la moyenne de ses deux cases fois sa longueur. */
  cost: Float32Array;
}

export interface Router {
  /** Chemin (cases, depart et arrivee compris) de `from` vers `to` (A*), ou vers la premiere case de
   *  `goal` atteinte (Dijkstra, `to` ignore). Null si aucun chemin sous `maxCost`. */
  route(from: number, to: number, goal?: Uint8Array, maxCost?: number): number[] | null;
}

export function createRouter(g: RouteGrid): Router {
  const { size, walk, passE, passS, cost } = g;
  const N = size * size;
  const dist = new Float64Array(N);
  const prev = new Int32Array(N);
  const stamp = new Int32Array(N);
  const closed = new Int32Array(N);
  let gen = 0;
  const heapI: number[] = [];
  const heapK: number[] = [];
  const push = (i: number, k: number) => {
    let n = heapI.length;
    heapI.push(i);
    heapK.push(k);
    while (n > 0) {
      const p = (n - 1) >> 1;
      if (heapK[p]! <= k) break;
      heapI[n] = heapI[p]!;
      heapK[n] = heapK[p]!;
      n = p;
    }
    heapI[n] = i;
    heapK[n] = k;
  };
  const pop = (): number => {
    const top = heapI[0]!;
    const li = heapI.pop()!, lk = heapK.pop()!;
    const n = heapI.length;
    if (n > 0) {
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && heapK[r]! < heapK[l]! ? r : l;
        if (heapK[c]! >= lk) break;
        heapI[k] = heapI[c]!;
        heapK[k] = heapK[c]!;
        k = c;
      }
      heapI[k] = li;
      heapK[k] = lk;
    }
    return top;
  };
  /** Case voisine (dx, dz) de `a` si le pas est permis, sinon -1. */
  const step = (a: number, dx: number, dz: number): number => {
    const nx = (a % size) + dx;
    if (nx < 0 || nx >= size) return -1;
    const b = a + dx + dz * size;
    if (b < 0 || b >= N || !walk[b]) return -1;
    if (dz === 0) return (dx === 1 ? passE[a] : passE[b]) ? b : -1;
    if (dx === 0) return (dz === 1 ? passS[a] : passS[b]) ? b : -1;
    const h = a + dx, v = a + dz * size;
    if (!walk[h] || !walk[v]) return -1;
    const ok = (dx === 1 ? passE[a] : passE[h]) && (dz === 1 ? passS[a] : passS[v]) && (dz === 1 ? passS[h] : passS[b]) && (dx === 1 ? passE[v] : passE[b]);
    return ok ? b : -1;
  };
  const DIRS: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  return {
    route(from, to, goal, maxCost = Infinity) {
      if (from < 0 || !walk[from]) return null;
      gen++;
      heapI.length = 0;
      heapK.length = 0;
      const tx = to % size, tz = Math.floor(to / size);
      const h = (i: number) => {
        if (goal) return 0;
        const dx = Math.abs((i % size) - tx), dz = Math.abs(Math.floor(i / size) - tz);
        return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
      };
      stamp[from] = gen;
      dist[from] = 0;
      prev[from] = -1;
      push(from, h(from));
      let found = -1;
      while (heapI.length > 0) {
        const a = pop();
        if (closed[a] === gen) continue;
        closed[a] = gen;
        if (goal ? goal[a] === 1 : a === to) { found = a; break; }
        const da = dist[a]!;
        if (da > maxCost) break;
        for (const [dx, dz, len] of DIRS) {
          const b = step(a, dx, dz);
          if (b < 0 || closed[b] === gen) continue;
          const nd = da + len * 0.5 * (cost[a]! + cost[b]!);
          if (stamp[b] === gen && nd >= dist[b]!) continue;
          stamp[b] = gen;
          dist[b] = nd;
          prev[b] = a;
          push(b, nd + h(b));
        }
      }
      if (found < 0) return null;
      const path: number[] = [];
      for (let i = found; i >= 0; i = prev[i]!) path.push(i);
      return path.reverse();
    },
  };
}

/** Cases a moins de `halfWidth(s)` (cases) de la `s`-ieme case du chemin. */
export function carvePath(size: number, path: readonly number[], halfWidth: (s: number) => number, mark: (i: number) => void): void {
  const N = size * size;
  path.forEach((c, s) => {
    const hw = halfWidth(s);
    const r = Math.ceil(hw);
    const x = c % size;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz > hw * hw) continue;
        const nx = x + dx;
        const j = c + dx + dz * size;
        if (nx < 0 || nx >= size || j < 0 || j >= N) continue;
        mark(j);
      }
    }
  });
}

/** Liens du reseau de couloirs entre des noeuds : graphe de Gabriel (aucun autre noeud dans le
 *  disque de diametre [a, b]) limite a `maxLink` cases, plus l'arbre couvrant minimal (tout noeud
 *  relie). Paires (a < b) triees. */
export function corridorLinks(nodes: readonly { x: number; z: number }[], maxLink: number): [number, number][] {
  const n = nodes.length;
  const d2 = (a: number, b: number) => (nodes[a]!.x - nodes[b]!.x) ** 2 + (nodes[a]!.z - nodes[b]!.z) ** 2;
  const keep = new Set<string>();
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      const ab = d2(a, b);
      if (ab > maxLink * maxLink) continue;
      let ok = true;
      for (let c = 0; c < n && ok; c++) if (c !== a && c !== b && d2(a, c) + d2(b, c) < ab) ok = false;
      if (ok) keep.add(`${a},${b}`);
    }
  }
  // Arbre couvrant minimal (Prim).
  const inTree = new Uint8Array(n);
  const best = new Float64Array(n).fill(Infinity);
  const link = new Int32Array(n).fill(-1);
  if (n > 0) best[0] = 0;
  for (let k = 0; k < n; k++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!inTree[i] && (u < 0 || best[i]! < best[u]!)) u = i;
    inTree[u] = 1;
    if (link[u]! >= 0) keep.add(`${Math.min(u, link[u]!)},${Math.max(u, link[u]!)}`);
    for (let i = 0; i < n; i++) if (!inTree[i] && d2(u, i) < best[i]!) { best[i] = d2(u, i); link[i] = u; }
  }
  return [...keep].map((k) => k.split(',').map(Number) as [number, number]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
}
