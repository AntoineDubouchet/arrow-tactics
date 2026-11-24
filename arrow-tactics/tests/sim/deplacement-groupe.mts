// Tests cibles SANS NAVIGATEUR des deplacements de groupe sur le monde x20 (2026-11-19, KI-81). Il verifie :
//  - A* (sim/pathfinding.ts, tampons reutilises et tas a tableaux plats) : chemin de cout optimal (Dijkstra de
//    reference, memes regles : cases bloquees, coins, falaises), case d'arrivee exacte, et chemin IDENTIQUE a celui de
//    l'algorithme d'avant (copie dans ce fichier : tableaux neufs, tas d'objets), y compris pour les 20 unites d'un
//    ordre lointain ; repetable a l'identique en alternant deux grilles de tailles differentes (x20 puis x1) ;
//  - obstacles le long d'un segment (sim/geometry.ts, boundsNearSegment) : aucun obstacle que le segment touche
//    (bornes elargies de la marge) n'est oublie ; pour un segment de 180 cases, bien moins de candidats que le
//    rectangle du segment (boundsInBox), source du cout de chaque pas pendant une longue marche ;
//  - groupe de 20 unites (graine 12345 x20, village complet) : village -> point lointain, ordre change a 8 s vers un
//    autre point, puis retour au village : tous arrives, aucun ordre abandonne ; apres le changement, chaque unite a
//    pris en compte la nouvelle destination (chemin calcule vers elle, ou ligne droite degagee) en moins de 0,5 s et
//    progresse d'au moins 2 cases a pied vers elle en moins de 5 s ; au plus MAX_PATH_SEARCHES_PER_STEP recherches
//    par pas. Avant le 2026-11-19 (KI-82), l'attente etait « 2 cases en moins de 1,5 s » : le groupe voyage
//    desormais a une allure commune et arrive ENSEMBLE a la porte du village, ou il fait la queue (mesure : jusqu'a
//    3,8 s pour 2 cases, unites a l'arret dans la file) ; la prise en compte de l'ordre, elle, reste immediate.
// Usage : node --import ../ts-register.mjs deplacement-groupe.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { generateSurvivalMap } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const { expandMapCamps } = await import(SRC + 'data/campLayout.ts');
const SB = await import(SRC + 'config/startingBase.ts');
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding, buildingFootprintTiles } = await import(SRC + 'data/buildings.ts');
const { computeBallistaObstacle } = await import(SRC + 'config/mapDef.ts');
const PF = await import(SRC + 'sim/pathfinding.ts');
const GEO = await import(SRC + 'sim/geometry.ts');
const { MAX_PATH_SEARCHES_PER_STEP } = await import(SRC + 'config/constants.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1200) : ''}`); };
let seed = 2024;
const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };

function makeWorld(s: number, area: number) {
  const map = SB.expandStartingBase(expandMapCamps(generateSurvivalMap(s, { area })));
  const w = new World(s);
  w.setMap(map);
  const L = SB.startingBaseLayoutOf(map)!;
  w.spawnBuilding(getBuilding('ballista'), 'player', L.ballista.x, L.ballista.z, computeBallistaObstacle(L.ballista));
  for (const b of L.buildings) { const { tilesX, tilesZ } = buildingFootprintTiles(b.buildingId); w.spawnBuilding(getBuilding(b.buildingId), 'player', b.x, b.z, { kind: 'building', x: b.x, z: b.z, tilesX, tilesZ }); }
  for (const line of L.walls) w.spawnWallLine('player', line.type, line, { gates: line.gates, openGates: line.openGates });
  return { w, L, grid: PF.cachedPathGrid(GEO.obstaclesForUnit(w.obstacles, { team: 'player' }, false), w.boardWidth, w.boardHeight) };
}

/** Cout optimal de reference (Dijkstra, memes regles de pas que findPath), -1 sans route. */
function dijkstra(grid: any, sx: number, sz: number, gx: number, gz: number): number {
  const W = grid.width, H = grid.height;
  const blocked = (x: number, z: number) => x < 0 || x >= W || z < 0 || z >= H || grid.blocked[z * W + x] === 1;
  const eb = (x: number, z: number, dx: number, dz: number) => { if (x < 0 || x >= W || z < 0 || z >= H) return false; const b = grid.edges[z * W + x]; return dx === 1 ? (b & 1) !== 0 : dx === -1 ? (b & 2) !== 0 : dz === 1 ? (b & 4) !== 0 : (b & 8) !== 0; };
  const cliff = (x: number, z: number, dx: number, dz: number) => (dx === 0 || dz === 0 ? eb(x, z, dx, dz) : eb(x, z, dx, 0) || eb(x, z, 0, dz) || eb(x + dx, z, 0, dz) || eb(x, z + dz, dx, 0));
  const dist = new Float64Array(W * H).fill(Infinity);
  const done = new Uint8Array(W * H);
  const heap: [number, number][] = [];
  const push = (d: number, k: number) => { heap.push([d, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p]![0] <= heap[i]![0]) break; [heap[p], heap[i]] = [heap[i]!, heap[p]!]; i = p; } };
  const pop = () => { const top = heap[0]!; const last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let b = i; if (l < heap.length && heap[l]![0] < heap[b]![0]) b = l; if (r < heap.length && heap[r]![0] < heap[b]![0]) b = r; if (b === i) break; [heap[b], heap[i]] = [heap[i]!, heap[b]!]; i = b; } } return top; };
  dist[sz * W + sx] = 0; push(0, sz * W + sx);
  while (heap.length) {
    const [d, k] = pop(); if (done[k]) continue; done[k] = 1;
    const x = k % W, z = (k - x) / W;
    if (x === gx && z === gz) return d;
    for (const [dx, dz, c] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]] as const) {
      const nx = x + dx, nz = z + dz;
      if (blocked(nx, nz) || (dx !== 0 && dz !== 0 && (blocked(x + dx, z) || blocked(x, z + dz))) || cliff(x, z, dx, dz)) continue;
      const nk = nz * W + nx; if (d + c < dist[nk]!) { dist[nk] = d + c; push(d + c, nk); }
    }
  }
  return -1;
}

/** findPath d'avant les tampons reutilises (commit 965aed1), recopie : tableaux neufs a chaque recherche, tas
 *  d'objets ordonne par (f, rang d'insertion), heuristique euclidienne. Reference des chemins attendus. */
function referencePath(grid: any, fromX: number, fromZ: number, toX: number, toZ: number): { x: number; z: number }[] | null {
  const W = grid.width, H = grid.height;
  const tx = (x: number) => Math.min(W - 1, Math.max(0, Math.floor(x + grid.halfW))), tz = (z: number) => Math.min(H - 1, Math.max(0, Math.floor(z + grid.halfH)));
  const blocked = (x: number, z: number) => x < 0 || x >= W || z < 0 || z >= H || grid.blocked[z * W + x] === 1;
  const eb = (x: number, z: number, dx: number, dz: number) => { if (x < 0 || x >= W || z < 0 || z >= H) return false; const b = grid.edges[z * W + x]; return dx === 1 ? (b & 1) !== 0 : dx === -1 ? (b & 2) !== 0 : dz === 1 ? (b & 4) !== 0 : (b & 8) !== 0; };
  const cliff = (x: number, z: number, dx: number, dz: number) => (dx === 0 || dz === 0 ? eb(x, z, dx, dz) : eb(x, z, dx, 0) || eb(x, z, 0, dz) || eb(x + dx, z, 0, dz) || eb(x, z + dz, dx, 0));
  const sx = tx(fromX), sz = tz(fromZ);
  let gx = tx(toX), gz = tz(toZ);
  if (blocked(gx, gz)) { const f = PF.nearestFreeTileAt(grid, toX, toZ); if (!f) return null; gx = tx(f.x); gz = tz(f.z); }
  if (sx === gx && sz === gz) return [];
  if (!blocked(sx, sz) && !PF.sameWalkRegion(grid, fromX, fromZ, gx - grid.halfW + 0.5, gz - grid.halfH + 0.5)) return null;
  const g = new Float64Array(W * H).fill(Infinity), came = new Int32Array(W * H).fill(-1), closed = new Uint8Array(W * H);
  const h = (x: number, z: number) => Math.hypot(x - gx, z - gz);
  type N = { k: number; x: number; z: number; f: number; seq: number };
  const heap: N[] = [];
  const before = (a: N, b: N) => a.f < b.f || (a.f === b.f && a.seq < b.seq);
  const push = (n: N) => { heap.push(n); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (!before(heap[i]!, heap[p]!)) break; [heap[i], heap[p]] = [heap[p]!, heap[i]!]; i = p; } };
  const pop = () => { const top = heap[0]!; const last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let b = i; if (l < heap.length && before(heap[l]!, heap[b]!)) b = l; if (r < heap.length && before(heap[r]!, heap[b]!)) b = r; if (b === i) break; [heap[i], heap[b]] = [heap[b]!, heap[i]!]; i = b; } } return top; };
  const sk = sz * W + sx; g[sk] = 0;
  push({ k: sk, x: sx, z: sz, f: h(sx, sz), seq: 0 }); let seq = 1;
  while (heap.length) {
    const c = pop();
    if (c.x === gx && c.z === gz) { const path: { x: number; z: number }[] = []; let k = c.k; while (k !== sk) { const x = k % W; path.push({ x: x - grid.halfW + 0.5, z: Math.floor(k / W) - grid.halfH + 0.5 }); k = came[k]!; } return path.reverse(); }
    if (closed[c.k]) continue; closed[c.k] = 1;
    for (const [dx, dz, cost] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]] as const) {
      const nx = c.x + dx, nz = c.z + dz;
      if (blocked(nx, nz) || (dx !== 0 && dz !== 0 && (blocked(c.x + dx, c.z) || blocked(c.x, c.z + dz))) || cliff(c.x, c.z, dx, dz)) continue;
      const nk = nz * W + nx; if (closed[nk]) continue;
      const t = g[c.k]! + cost; if (t < g[nk]!) { g[nk] = t; came[nk] = c.k; push({ k: nk, x: nx, z: nz, f: t + h(nx, nz), seq: seq++ }); }
    }
  }
  return null;
}

/** ATTENTE ADAPTEE le 2026-11-25 : le point de cheminement d'une case mordue par un bout de rocher de gisement est
 *  decale dans la partie libre de la case (PathGrid.waypointShift). Le contrat de l'A* porte sur les CASES
 *  parcourues : cout optimal et meme suite de cases que l'algorithme d'avant. Les chemins sont donc ramenes au
 *  centre de leurs cases avant comparaison ; le decalage lui-meme est controle a part (section 1 bis). */
function byCells(grid: any, path: { x: number; z: number }[] | null): { x: number; z: number }[] | null {
  return path ? path.map((p) => ({ x: Math.floor(p.x + grid.halfW) - grid.halfW + 0.5, z: Math.floor(p.z + grid.halfH) - grid.halfH + 0.5 })) : null;
}

// ---- 1. A* : cout optimal, chemins d'avant, repetable, deux grilles alternees.
const big = makeWorld(12345, 20);
const small = makeWorld(12345, 1);
{
  const { grid } = big;
  const reach = PF.reachableTiles(grid, 0.5, 0.5)!;
  const free: number[] = []; for (let i = 0; i < reach.length; i++) if (reach[i]) free.push(i);
  const pick = () => { const k = free[Math.floor(rnd() * free.length)]!; const x = k % grid.width; return { tx: x, tz: (k - x) / grid.width }; };
  let bad = 0, n = 0, repeat = true, shifted = 0, shiftBad = 0;
  const sample: unknown[] = [];
  for (let i = 0; i < 40; i++) {
    const a = pick(), b = i % 2 ? pick() : { tx: Math.min(grid.width - 1, Math.max(0, a.tx + Math.floor((rnd() - 0.5) * 80))), tz: Math.min(grid.height - 1, Math.max(0, a.tz + Math.floor((rnd() - 0.5) * 80))) };
    if (!reach[b.tz * grid.width + b.tx]) continue;
    const wx = (t: number) => t - grid.halfW + 0.5, wz = (t: number) => t - grid.halfH + 0.5;
    const raw = PF.findPath(grid, wx(a.tx), wz(a.tz), wx(b.tx), wz(b.tz));
    const path = byCells(grid, raw);
    if (raw) for (const p of raw) { const q = byCells(grid, [p])![0]!; const s = grid.waypointShift?.get((q.z - 0.5 + grid.halfH) * grid.width + (q.x - 0.5 + grid.halfW)); shifted += s ? 1 : 0; if (Math.abs(p.x - q.x - (s?.x ?? 0)) > 1e-9 || Math.abs(p.z - q.z - (s?.z ?? 0)) > 1e-9 || Math.hypot(p.x - q.x, p.z - q.z) > 0.2) shiftBad++; }
    // Autre grille entre deux appels identiques : tampons a la bonne taille, meme resultat.
    PF.findPath(small.grid, 3.5, 3.5, -6.5, 5.5);
    const again = PF.findPath(grid, wx(a.tx), wz(a.tz), wx(b.tx), wz(b.tz));
    if (JSON.stringify(raw) !== JSON.stringify(again)) repeat = false;
    n++;
    let cost = 0, px = wx(a.tx), pz = wz(a.tz);
    for (const p of path ?? []) { cost += Math.hypot(p.x - px, p.z - pz); px = p.x; pz = p.z; }
    const ref = dijkstra(grid, a.tx, a.tz, b.tx, b.tz);
    const end = path && path.length ? path[path.length - 1]! : { x: wx(a.tx), z: wz(a.tz) };
    if (!path || Math.abs(cost - ref) > 1e-6 || end.x !== wx(b.tx) || end.z !== wz(b.tz)) { bad++; if (sample.length < 3) sample.push({ a, b, cost, ref }); }
    if (JSON.stringify(path) !== JSON.stringify(referencePath(grid, wx(a.tx), wz(a.tz), wx(b.tx), wz(b.tz)))) { bad++; if (sample.length < 3) sample.push({ a, b, different: true }); }
  }
  check(`A* (x20, graine 12345) : ${n} recherches, cout optimal (Dijkstra de reference), case d'arrivee exacte, chemin identique a l'algorithme d'avant`, n >= 30 && bad === 0, sample);
  check('A* : meme chemin pour la meme demande, y compris apres une recherche sur une grille d\'une autre taille (x1)', repeat);
  // 1 bis. Points de cheminement : centre de la case, sauf les cases mordues par un bout de rocher (decalage de la
  // grille, 0,2 case au plus, toujours dans la case).
  check(`points de cheminement : centre de case, ou decale de la valeur de la grille (${grid.waypointShift?.size ?? 0} cases mordues par un bout de rocher dans ce monde, ${shifted} rencontrees), jamais de plus de 0,2 case`, shiftBad === 0 && (grid.waypointShift?.size ?? 0) > 0, { shiftBad, shifted });
}

// ---- 2. Groupe de 20 unites : village -> lointain, ordre change, retour.
{
  const { w, L, grid } = big;
  const home = { x: L.hero.x, z: L.hero.z };
  const reach = PF.reachableTiles(grid, home.x, home.z)!;
  const ti = (x: number, z: number) => (Math.floor(z) + grid.halfH) * grid.width + (Math.floor(x) + grid.halfW);
  /** Point libre et relie, entoure de 5 x 5 cases reliees, pres de (px, pz). */
  const near = (px: number, pz: number) => { for (let k = 0; k <= 8; k++) for (let dz = -k; dz <= k; dz++) for (let dx = -k; dx <= k; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue; const x = Math.floor(px) + dx, z = Math.floor(pz) + dz; let ok = true; for (let ez = -2; ez <= 2 && ok; ez++) for (let ex = -2; ex <= 2 && ok; ex++) if (!reach[ti(x + ex + 0.5, z + ez + 0.5)]) ok = false; if (ok) return { x: x + 0.5, z: z + 0.5 }; } return null; };
  const far = near(32.5, 177.5)!;
  const side = near(-87.5, 25.5)!;
  const kinds = [...Array(8).fill('fantassin'), ...Array(6).fill('archer'), ...Array(3).fill('piquier'), ...Array(3).fill('sentinel')];
  const spots: { x: number; z: number }[] = [];
  for (let k = 0; k <= 8 && spots.length < 20; k++) for (let dz = -k; dz <= k && spots.length < 20; dz++) for (let dx = -k; dx <= k && spots.length < 20; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue; const x = Math.floor(home.x) + dx * 1.2 + 0.5, z = Math.floor(home.z) + dz * 1.2 + 0.5; if (!grid.blocked[ti(x, z)] && reach[ti(x, z)]) spots.push({ x, z }); }
  const units = kinds.map((k, i) => { const u = w.spawn(k, 'player', spots[i]!.x, spots[i]!.z); u.stats.aggroRange = 0; u.order = { type: 'guard' }; return u; });
  const ids = units.map((u) => u.id);

  // Ordre lointain : chaque unite depuis sa case, meme chemin que l'algorithme d'avant (copie ci-dessus).
  let same = 0;
  for (const u of units) { const a = byCells(grid, PF.findPath(grid, u.x, u.z, far.x, far.z)); if (JSON.stringify(a) === JSON.stringify(referencePath(grid, u.x, u.z, far.x, far.z))) same++; }
  check(`A* : ordre lointain (~175 cases), ${same}/20 chemins identiques a ceux de l'algorithme d'avant`, same === 20, { far });

  // Obstacles le long d'un segment : rien d'oublie, bien moins de candidats que le rectangle.
  const bl = GEO.getObstacleBoundsList(w.obstacles);
  let missed = 0, tested = 0;
  for (let i = 0; i < 600; i++) {
    const ax = (rnd() - 0.5) * 400, az = (rnd() - 0.5) * 400, a = rnd() * Math.PI * 2, len = [0, 3, 40, 200][i % 4]! * rnd(), pad = [0, 0.55, 0.95][i % 3]!;
    const bx = i % 50 === 7 ? ax + len : ax + Math.cos(a) * len, bz = i % 50 === 7 ? az : az + Math.sin(a) * len;
    const hits = new Set(GEO.boundsNearSegment(bl, ax, az, bx, bz, pad));
    for (let j = 0; j < bl.length; j++) {
      const b = bl[j]!;
      const g = { minX: Math.min(b.minX, b.maxX) - pad, maxX: Math.max(b.minX, b.maxX) + pad, minZ: Math.min(b.minZ, b.maxZ) - pad, maxZ: Math.max(b.minZ, b.maxZ) + pad };
      if (GEO.segmentIntersectsBox(ax, az, bx - ax, bz - az, g) !== null) { tested++; if (!hits.has(j)) missed++; }
    }
  }
  const seg = [home.x, home.z, far.x, far.z] as const;
  const along = GEO.boundsNearSegment(bl, ...seg)!.length;
  const box = GEO.boundsInBox(bl, Math.min(seg[0], seg[2]), Math.min(seg[1], seg[3]), Math.max(seg[0], seg[2]), Math.max(seg[1], seg[3]))!.length;
  check(`segments : 600 au hasard, ${tested} obstacles touches, aucun oublie par boundsNearSegment`, missed === 0 && tested > 100, { missed });
  check(`segment village -> lointain : ${along} candidats le long du segment contre ${box} dans son rectangle (au plus 1/4)`, along * 4 <= box);

  const legs: unknown[] = [];
  let maxSearches = 0, failed = 0;
  const run = (name: string, goal: { x: number; z: number }, change?: { at: number; goal: { x: number; z: number } }) => {
    w.issueCommand({ kind: 'move', entityIds: ids, x: goal.x, z: goal.z });
    let g = goal, all = -1, lateReact = -1, lateTaken = -1;
    let taken: boolean[] = [];
    let dist: Int32Array | null = null, startD: number[] = [], reacted: boolean[] = [], tChange = 0;
    for (let t = 0; t < 150; t += DT) {
      if (change && !dist && t >= change.at) {
        g = change.goal; tChange = t;
        w.issueCommand({ kind: 'move', entityIds: ids, x: g.x, z: g.z });
        const gt = PF.tileAt(grid, g.x, g.z); dist = PF.walkDistances(grid, gt.x, gt.z);
        startD = units.map((u) => { const a = PF.tileAt(grid, u.x, u.z); return dist![a.z * grid.width + a.x]!; });
        reacted = units.map(() => false);
        taken = units.map(() => false);
      }
      const before = PF.pathSearchStats.searches;
      w.step(DT);
      maxSearches = Math.max(maxSearches, PF.pathSearchStats.searches - before);
      for (const ev of w.orderEvents) if (ev.outcome === 'failed' && ids.includes(ev.entityId)) failed++;
      // Nouvelle destination prise en compte : chemin calcule vers elle, ou ligne droite degagee.
      if (dist) units.forEach((u: any, i: number) => {
        if (taken[i] || u.order.type !== 'move') return;
        const routed = u.path !== null ? u.pathGoalTileX === Math.floor(u.order.x + grid.halfW) && u.pathGoalTileZ === Math.floor(u.order.z + grid.halfH) : GEO.findBlockingObstacle(u.x, u.z, u.order.x, u.order.z, GEO.obstaclesForUnit(w.obstacles, u, false)) === null;
        if (routed) { taken[i] = true; lateTaken = Math.max(lateTaken, t + DT - tChange); }
      });
      if (dist) units.forEach((u, i) => { const a = PF.tileAt(grid, u.x, u.z); const d = dist![a.z * grid.width + a.x]!; /* unite sur une case de palissade au moment du changement : reference prise a sa premiere case libre */ if (startD[i]! < 0 && d >= 0) startD[i] = d; if (!reacted[i] && startD[i]! >= 0 && d >= 0 && d <= startD[i]! - 2) { reacted[i] = true; lateReact = Math.max(lateReact, t + DT - tChange); } });
      if ((!change || dist) && units.every((u) => Math.hypot(u.x - g.x, u.z - g.z) < 9)) { all = t; break; }
    }
    legs.push({ name, tousArrivesS: all >= 0 ? +all.toFixed(1) : null, ...(change ? { priseEnCompteMaxS: taken.every(Boolean) ? +lateTaken.toFixed(2) : null, deuxCasesMaxS: reacted.every(Boolean) ? +lateReact.toFixed(2) : null } : {}) });
    return { arrived: all >= 0, react: change ? taken.every(Boolean) && lateTaken <= 0.5 && reacted.every(Boolean) && lateReact <= 5 : true };
  };
  const a = run('village -> lointain, change a 8 s', far, { at: 8, goal: side });
  const b = run('retour au village', home);
  check(`groupe de 20 unites (graine 12345 x20) : ordre lointain change en route puis retour, tous arrives, aucun ordre abandonne, nouvelle destination prise en compte en moins de 0,5 s et 2 cases parcourues vers elle en moins de 5 s, au plus ${MAX_PATH_SEARCHES_PER_STEP} recherches par pas`,
    a.arrived && b.arrived && a.react && failed === 0 && maxSearches <= MAX_PATH_SEARCHES_PER_STEP && units.every((u) => u.alive), { legs, failed, maxSearches });
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
