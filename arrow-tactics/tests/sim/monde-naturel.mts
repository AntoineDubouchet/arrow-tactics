// Tests cibles SANS NAVIGATEUR des regles de generation « monde naturel » (2026-11-18, valeurs PROVISOIRES, G55) :
//  - relief : plateaux larges, tous relies au camp dans le monde reel (arbres, gisements, falaises), chacun avec un acces
//    d'au moins ACCESS_MIN_WIDTH aretes praticables (config/terrainElevation.ts, edgeMatches), aucune forme fine ;
//  - forets : quatre classes presentes dans une meme carte, part boisee tres differente d'une graine a l'autre, arbres
//    moins dominants qu'avant (26 a 29 % des terres) ;
//  - passages : un groupe de 3 x 3 cases atteint la majeure partie du monde relie (2,6 % avant), chaque sortie du camp
//    mene loin ; essai d'un groupe de 20 unites (village -> bois -> plateau -> village) sans blocage ;
//  - ressources : gisements partout (plateaux, bois, pres et loin), postes de recolte tous joignables, tas et camps relies ;
//  - depart : abords du camp constructibles (plaine plate degagee) ;
//  - reproductibilite : meme graine + memes reglages = meme monde (JSON identique).
// Usage : node --import ../ts-register.mjs monde-naturel.mts (ou npm run test:sim)
import { createHash } from 'node:crypto';
const SRC = new URL('../../src/', import.meta.url).href;
const { generateSurvivalMap } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const { ACCESS_MIN_WIDTH } = await import(SRC + 'config/maps/proceduralRelief.ts');
const { expandMapCamps } = await import(SRC + 'data/campLayout.ts');
const SB = await import(SRC + 'config/startingBase.ts');
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding, buildingFootprintTiles } = await import(SRC + 'data/buildings.ts');
const { computeBallistaObstacle } = await import(SRC + 'config/mapDef.ts');
const { cachedPathGrid, reachableTiles } = await import(SRC + 'sim/pathfinding.ts');
const { terrainObstacles } = await import(SRC + 'sim/geometry.ts');
const { resolveMapHeightField } = await import(SRC + 'config/terrainElevation.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1400) : ''}`); };
const hash = (m: unknown) => createHash('sha256').update(JSON.stringify(m)).digest('hex').slice(0, 16);
const DIRS = [['E', 1, 0], ['W', -1, 0], ['S', 0, 1], ['N', 0, -1]] as const;

/** Carte jouee (camps et camp de depart derives), monde, grille A* et cases reliees au camp. */
function world(seed: number, area: number, rich: { wood?: number; stone?: number; gold?: number } = {}) {
  const raw = generateSurvivalMap(seed, { area, ...rich });
  const map = SB.expandStartingBase(expandMapCamps(raw));
  const w = new World(seed);
  w.setMap(map);
  const grid = cachedPathGrid(terrainObstacles(w.obstacles, w.entities), w.boardWidth, w.boardHeight);
  const L = SB.startingBaseLayoutOf(map)!;
  const reach = reachableTiles(grid, L.origin.x + 4.5, L.origin.z + 4.5)!;
  const ti = (x: number, z: number) => (Math.floor(z) + grid.halfH) * grid.width + (Math.floor(x) + grid.halfW);
  return { raw, map, w, grid, L, reach, ti, field: resolveMapHeightField(raw), inMap: new Set(raw.cells.map((c: any) => `${c.x},${c.z}`)), R: raw.width / 2 - 1.5 };
}

/** Plateaux : composantes 4-connexes de cases plates d'un meme niveau >= 1. */
function plateaus(W: ReturnType<typeof world>) {
  const { raw, field, inMap } = W;
  const flat = (x: number, z: number) => { const e = field.entryAt(x, z); return e ? (e.slope ? -1 : e.level) : 0; };
  const seen = new Set<string>();
  const out: { level: number; cells: [number, number][] }[] = [];
  for (const e of raw.elevationCells ?? []) {
    const k0 = `${e.x},${e.z}`;
    if (e.slope || e.level < 1 || seen.has(k0)) continue;
    const cells: [number, number][] = [];
    const st: [number, number][] = [[e.x, e.z]];
    seen.add(k0);
    while (st.length) {
      const [x, z] = st.pop()!;
      cells.push([x, z]);
      for (const [, dx, dz] of DIRS) { const k = `${x + dx},${z + dz}`; if (!seen.has(k) && inMap.has(k) && flat(x + dx, z + dz) === e.level) { seen.add(k); st.push([x + dx, z + dz]); } }
    }
    out.push({ level: e.level, cells });
  }
  return out;
}

/** Largeur (cases) du plus large acces d'un plateau : chaine d'aretes praticables (profils raccordes,
 *  config/terrainElevation.ts) vers une case plus basse, reliees par un sommet le long du bord ; etendue de la chaine =
 *  plus grande distance entre milieux d'aretes + 1 (rangee droite de n aretes : n ; escalier en diagonale : ~0,7 n). */
function widestAccess(W: ReturnType<typeof world>, p: { level: number; cells: [number, number][] }): number {
  const key = (x: number, z: number) => `${x},${z}`;
  const own = new Set(p.cells.map(([x, z]) => key(x, z)));
  // Vers le bas ; pour un creux enferme dans un niveau plus haut (aucune voisine plus basse), vers le haut.
  const levelOf = (x: number, z: number) => W.field.entryAt(x, z)?.level ?? 0;
  const down = p.cells.some(([x, z]) => DIRS.some(([, dx, dz]) => W.inMap.has(key(x + dx, z + dz)) && levelOf(x + dx, z + dz) < p.level));
  const lower = (x: number, z: number) => (down ? levelOf(x, z) < p.level : levelOf(x, z) >= p.level && !own.has(key(x, z)));
  const edges: { m: [number, number]; v: [string, string] }[] = [];
  for (const [x, z] of p.cells) for (const [d, dx, dz] of DIRS) {
    const k = key(x + dx, z + dz);
    if (own.has(k) || !W.inMap.has(k) || !lower(x + dx, z + dz) || !W.field.edgeMatches(x, z, d)) continue;
    const m: [number, number] = d === 'E' ? [x + 1, z + 0.5] : d === 'W' ? [x, z + 0.5] : d === 'S' ? [x + 0.5, z + 1] : [x + 0.5, z];
    const v: [string, string] = d === 'E' ? [key(x + 1, z), key(x + 1, z + 1)] : d === 'W' ? [key(x, z), key(x, z + 1)] : d === 'S' ? [key(x, z + 1), key(x + 1, z + 1)] : [key(x, z), key(x + 1, z)];
    edges.push({ m, v });
  }
  const byVertex = new Map<string, number[]>();
  edges.forEach((e, i) => { for (const v of e.v) byVertex.set(v, [...(byVertex.get(v) ?? []), i]); });
  const seen = new Uint8Array(edges.length);
  let best = 0;
  for (let s0 = 0; s0 < edges.length; s0++) {
    if (seen[s0]) continue;
    const chain = [s0];
    seen[s0] = 1;
    for (let h = 0; h < chain.length; h++) for (const v of edges[chain[h]!]!.v) for (const j of byVertex.get(v)!) if (!seen[j]) { seen[j] = 1; chain.push(j); }
    const far = (from: [number, number]) => { let bi = chain[0]!, bd = -1; for (const i of chain) { const d = Math.hypot(edges[i]!.m[0] - from[0], edges[i]!.m[1] - from[1]); if (d > bd) { bd = d; bi = i; } } return { i: bi, d: bd }; };
    const a = far(edges[chain[0]!]!.m);
    best = Math.max(best, far(edges[a.i]!.m).d + 1);
  }
  return best;
}

/** Cases d'ou un groupe de 3 x 3 cases (libres, sans falaise dans le bloc) part, et zone qu'il atteint depuis `start`. */
function fatReach(W: ReturnType<typeof world>, start: number): { cells: number; farthest: number } {
  const { grid } = W;
  const Wd = grid.width, H = grid.height;
  const edgeFree = (i: number, dx: number, dz: number) => { const b = grid.edges[i]!; return dx === 1 ? !(b & 1) : dx === -1 ? !(b & 2) : dz === 1 ? !(b & 4) : !(b & 8); };
  const ok = (i: number) => {
    const x = i % Wd, z = (i - x) / Wd;
    if (x < 1 || z < 1 || x >= Wd - 1 || z >= H - 1) return false;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const j = i + dz * Wd + dx; if (grid.blocked[j] || (dx < 1 && !edgeFree(j, 1, 0)) || (dz < 1 && !edgeFree(j, 0, 1))) return false; }
    return true;
  };
  if (!ok(start)) return { cells: 0, farthest: 0 };
  const seen = new Uint8Array(Wd * H);
  const q = [start];
  seen[start] = 1;
  let farthest = 0;
  for (let h = 0; h < q.length; h++) {
    const i = q[h]!;
    farthest = Math.max(farthest, Math.hypot((i % Wd) - grid.halfW + 0.5, Math.floor(i / Wd) - grid.halfH + 0.5));
    for (const [, dx, dz] of DIRS) { const j = i + dz * Wd + dx; if (!seen[j] && edgeFree(i, dx, dz) && ok(j)) { seen[j] = 1; q.push(j); } }
  }
  return { cells: q.length, farthest };
}

const treeShare = (raw: any) => { const water = new Set((raw.surfaceCells ?? []).map((s: any) => `${s.x},${s.z}`)); const land = raw.cells.filter((c: any) => !water.has(`${c.x},${c.z}`) && Math.hypot(c.x + 0.5, c.z + 0.5) >= 18).length; return raw.obstacles.filter((o: any) => o.kind === 'tree').length / land; };

// ---- 1. Reproductibilite.
{
  const a = generateSurvivalMap(12345, { area: 20 }), b = generateSurvivalMap(12345, { area: 20 });
  const c = generateSurvivalMap(42), d = generateSurvivalMap(42, { area: 1 }), e = generateSurvivalMap(42);
  check('meme graine + meme aire = meme monde (12345 x20 deux fois, 42 x1 trois fois dont `area: 1`) ; graines differentes = mondes differents', hash(a) === hash(b) && hash(c) === hash(d) && hash(c) === hash(e) && hash(a) !== hash(generateSurvivalMap(1, { area: 20 })), { x20: hash(a), x1: hash(c) });
}

// ---- 2 a 6. Graine par graine.
const forest: Record<number, number> = {};
for (const [seed, area] of [[12345, 20], [1, 20], [42, 20], [117, 20], [12345, 1], [42, 1]] as const) {
  const W = world(seed, area);
  const { raw, grid, reach, ti, R } = W;
  const big = area >= 20;
  // Relief.
  const P = plateaus(W);
  const sizes = P.map((p) => p.cells.length).sort((x, y) => x - y);
  const unreached = P.filter((p) => p.cells.some(([x, z]) => !grid.blocked[ti(x + 0.5, z + 0.5)]) && !p.cells.some(([x, z]) => reach[ti(x + 0.5, z + 0.5)]));
  const narrow = P.filter((p) => widestAccess(W, p) < ACCESS_MIN_WIDTH).map((p) => ({ n: p.cells.length, at: p.cells[0] }));
  // Formes fines : case de plateau (a plus de 2 cases du bord de carte) couverte par aucun carre 3 x 3 du plateau.
  let thin = 0, inner = 0;
  for (const p of P) {
    const own = new Set(p.cells.map(([x, z]) => `${x},${z}`));
    const covered = new Set<string>();
    for (const [x, z] of p.cells) { let full = true; for (let dz = 0; dz < 3 && full; dz++) for (let dx = 0; dx < 3 && full; dx++) if (!own.has(`${x + dx},${z + dz}`)) full = false; if (full) for (let dz = 0; dz < 3; dz++) for (let dx = 0; dx < 3; dx++) covered.add(`${x + dx},${z + dz}`); }
    for (const [x, z] of p.cells) { if (Math.hypot(x + 0.5, z + 0.5) > R - 3) continue; inner++; if (!covered.has(`${x},${z}`)) thin++; }
  }
  const med = sizes[sizes.length >> 1] ?? 0;
  check(`graine ${seed} x${area} : relief en plateaux larges (${P.length}, mediane ${med} cases), tous relies au camp, chacun avec un acces d'au moins ${ACCESS_MIN_WIDTH} aretes praticables ; formes fines <= 5 % des cases de plateau`,
    P.length >= (big ? 15 : 1) && med >= (big ? 120 : 40) && unreached.length === 0 && narrow.length === 0 && thin / Math.max(1, inner) <= 0.05,
    { plateaux: P.length, niveaux: [1, 2].map((l) => P.filter((p) => p.level === l).length), mediane: med, injoignables: unreached.length, acces: narrow.slice(0, 5), finesPct: +((100 * thin) / Math.max(1, inner)).toFixed(1) });
  // Forets.
  forest[seed * 100 + area] = treeShare(raw);
  if (big) {
    const water = new Set((raw.surfaceCells ?? []).map((s: any) => `${s.x},${s.z}`));
    const trees = new Set(raw.obstacles.filter((o: any) => o.kind === 'tree').map((o: any) => `${Math.floor(o.x)},${Math.floor(o.z)}`));
    const cls = [0, 0, 0, 0];
    let n = 0;
    for (const c of raw.cells) {
      if ((c.x & 3) || (c.z & 3) || water.has(`${c.x},${c.z}`) || Math.hypot(c.x, c.z) < 18) continue;
      let t = 0, l = 0;
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) { const k = `${c.x + dx},${c.z + dz}`; if (W.inMap.has(k) && !water.has(k)) { l++; if (trees.has(k)) t++; } }
      const d = t / Math.max(1, l);
      n++;
      cls[d < 0.03 ? 0 : d < 0.15 ? 1 : d < 0.4 ? 2 : 3]!++;
    }
    const pct = cls.map((k) => +((100 * k) / n).toFixed(1));
    check(`graine ${seed} x${area} : prairies, arbres espaces, bois moyens et forets denses dans la meme carte (chaque classe >= 2 %) ; arbres sur ${(100 * forest[seed * 100 + area]!).toFixed(1)} % des terres (<= 18 %, 26 a 29 % avant)`,
      pct.every((v) => v >= 2) && forest[seed * 100 + area]! <= 0.18, { classesPct: { prairie: pct[0], espaces: pct[1], moyen: pct[2], dense: pct[3] } });
  }
  // Passages.
  let reached = 0;
  for (let i = 0; i < reach.length; i++) if (reach[i]) reached++;
  const fat = fatReach(W, ti(W.L.origin.x + 4.5, W.L.origin.z + 4.5));
  const exits = [[26, 0], [-27, 0], [0, 26], [0, -27]].map(([x, z]) => { let best = { cells: 0, farthest: 0 }; for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const r = fatReach(W, ti(x! + dx + 0.5, z! + dz + 0.5)); if (r.farthest > best.farthest) best = r; } return +best.farthest.toFixed(0); });
  check(`graine ${seed} x${area} : un groupe de 3 x 3 cases atteint ${((100 * fat.cells) / reached).toFixed(0)} % du monde relie (>= ${big ? 50 : 45} %) ; depuis chacune des 4 sorties du camp, il va a plus de ${big ? 120 : 35} cases`,
    fat.cells / reached >= (big ? 0.5 : 0.45) && exits.every((d) => d >= (big ? 120 : 35)), { sorties: exits });
  // Ressources.
  // ATTENTE ADAPTEE le 2026-11-24 (G71, reserves des gisements et petits gisements) : les petits gisements (une case, au coin de leur emplacement 2 x 2)
  // comptent aussi ; les huit postes verifies restent ceux de l'emplacement.
  const deps = raw.obstacles.filter((o: any) => o.kind === 'rock' && (o.tilesX === 2 || o.deposit === 'small'));
  const slots = deps.map((o: any) => [[0, -1], [1, -1], [0, 2], [1, 2], [-1, 0], [-1, 1], [2, 0], [2, 1]].filter(([dx, dz]) => reach[ti(o.cornerX + dx! + 0.5, o.cornerZ + dz! + 0.5)]).length);
  const onPlateau = deps.filter((o: any) => W.field.levelAt(o.cornerX, o.cornerZ) >= 1).length;
  const trees = new Set(raw.obstacles.filter((o: any) => o.kind === 'tree').map((o: any) => `${Math.floor(o.x)},${Math.floor(o.z)}`));
  const inWoods = deps.filter((o: any) => { let t = 0; for (let dz = -4; dz <= 5; dz++) for (let dx = -4; dx <= 5; dx++) if (trees.has(`${o.cornerX + dx},${o.cornerZ + dz}`)) t++; return t >= 15; }).length;
  const dist = (o: any) => Math.hypot(o.cornerX + 1, o.cornerZ + 1);
  // ATTENTE ADAPTEE le 2026-11-24 (G83) : sur la carte de reference x1, les lacs occupent une part de l'etroite couronne
  // exterieure (31 a 43 cases) ; le gisement le plus lointain doit depasser 33 cases (avant : 38). Grand monde inchange.
  const spread = ['stone', 'gold'].every((ore) => { const ds = deps.filter((o: any) => (o.ore ?? 'stone') === ore).map(dist); return Math.min(...ds) < (big ? 60 : 30) && Math.max(...ds) > (big ? 170 : 33); });
  // ATTENTE ADAPTEE le 2026-11-23 (G69, tas de carte et or des ennemis retires) : plus aucun petit tas (avant : tous relies au camp).
  const piles = (raw.resourcePiles ?? []).length;
  const camps = (raw.camps ?? []).filter((c: any) => reach[ti(c.x, c.z)]).length;
  check(`graine ${seed} x${area} : ${deps.length} gisements, les 8 postes de recolte de chacun joignables ; ${big ? `sur plateau (${onPlateau}) et en bois (${inWoods}) >= 5 % chacun ; ` : ''}pierre et or pres et loin du camp ; aucun petit tas (G69), camps relies`,
    Math.min(...slots) === 8 && (!big || (onPlateau / deps.length >= 0.05 && inWoods / deps.length >= 0.05)) && spread && piles === 0 && camps === (raw.camps ?? []).length,
    { postesMin: Math.min(...slots), surPlateau: onPlateau, enBois: inWoods, tas: piles, camps: `${camps}/${(raw.camps ?? []).length}` });
  // Depart : abords du camp (anneau 18-30 cases) en plaine plate, sans arbre, gisement ni eau, relies.
  let ring = 0, buildable = 0;
  for (const c of raw.cells) {
    const d = Math.hypot(c.x + 0.5 - 0.5, c.z + 0.5 - 0.5);
    if (d < 18 || d > 30) continue;
    ring++;
    const e = W.field.entryAt(c.x, c.z);
    if (!e && !grid.blocked[ti(c.x + 0.5, c.z + 0.5)] && reach[ti(c.x + 0.5, c.z + 0.5)]) buildable++;
  }
  check(`graine ${seed} x${area} : abords du camp constructibles, ${((100 * buildable) / ring).toFixed(0)} % de l'anneau 18-30 cases en plaine plate degagee et reliee (>= 75 %)`, buildable / ring >= 0.75);
}
check(`part boisee tres differente d'une graine a l'autre : graine 117 ${(100 * treeShare(generateSurvivalMap(117, { area: 20 }))).toFixed(1)} % contre graine 26 ${(100 * treeShare(generateSurvivalMap(26, { area: 20 }))).toFixed(1)} % (x3 au moins)`,
  treeShare(generateSurvivalMap(117, { area: 20 })) >= 3 * treeShare(generateSurvivalMap(26, { area: 20 })));

// ---- 7. Groupe de 20 unites (PROVISOIRE) : village complet (portes automatiques), 8 Fantassins, 6 Archers, 3 Piquiers,
// 3 Sentinelles ; village -> secteur boise (ligne droite la plus boisee a 55-90 cases) -> plateau le plus proche -> village.
// 2026-11-18 (G56) : refait sur un monde riche en ressources (bois, pierre et or au palier Tres forte).
for (const [nom, rich] of [['paliers moyens', {}], ['bois, pierre et or Tres forte', { wood: 5, stone: 5, gold: 5 }]] as const) {
  const W = world(12345, 20, rich);
  const { w, L, raw, field, reach, ti } = W;
  w.spawnBuilding(getBuilding('ballista'), 'player', L.ballista.x, L.ballista.z, computeBallistaObstacle(L.ballista));
  for (const b of L.buildings) { const { tilesX, tilesZ } = buildingFootprintTiles(b.buildingId); w.spawnBuilding(getBuilding(b.buildingId), 'player', b.x, b.z, { kind: 'building', x: b.x, z: b.z, tilesX, tilesZ }); }
  for (const line of L.walls) w.spawnWallLine('player', line.type, line, { gates: line.gates, openGates: line.openGates });
  const roomy = (cx: number, cz: number) => { const lv = field.levelAt(cx, cz); for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const e = field.entryAt(cx + dx, cz + dz); if (!reach[ti(cx + dx + 0.5, cz + dz + 0.5)] || e?.slope || (e?.level ?? 0) !== lv) return false; } return true; };
  const near = (px: number, pz: number, r = 6) => { for (let k = 0; k <= r; k++) for (let dz = -k; dz <= k; dz++) for (let dx = -k; dx <= k; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue; const x = Math.floor(px) + dx, z = Math.floor(pz) + dz; if (roomy(x, z)) return { x: x + 0.5, z: z + 0.5 }; } return null; };
  const trees = new Set(raw.obstacles.filter((o: any) => o.kind === 'tree').map((o: any) => `${Math.floor(o.x)},${Math.floor(o.z)}`));
  let wood: any = null;
  for (let i = 0; i < 72; i++) for (const d of [55, 70, 90]) {
    const a = (i / 72) * Math.PI * 2;
    let crossed = 0;
    for (let s = 18; s < d; s += 0.5) if (trees.has(`${Math.floor(Math.cos(a) * s)},${Math.floor(Math.sin(a) * s)}`)) crossed++;
    if (wood && crossed <= wood.crossed) continue;
    const g = near(Math.cos(a) * d, Math.sin(a) * d);
    if (g) wood = { ...g, crossed };
  }
  const tops = plateaus(W).filter((p) => p.cells.length >= 25).map((p) => { const spot = p.cells.find(([x, z]) => roomy(x, z)); return spot && { x: spot[0] + 0.5, z: spot[1] + 0.5 }; }).filter((p): p is { x: number; z: number } => !!p);
  const plateau = tops.filter((p) => Math.hypot(p.x - wood.x, p.z - wood.z) >= 20).sort((p, q) => Math.hypot(p.x - wood.x, p.z - wood.z) - Math.hypot(q.x - wood.x, q.z - wood.z))[0]!;
  const home = { x: L.hero.x, z: L.hero.z };
  const kinds = [...Array(8).fill('fantassin'), ...Array(6).fill('archer'), ...Array(3).fill('piquier'), ...Array(3).fill('sentinel')];
  const spots: { x: number; z: number }[] = [];
  for (let k = 0; k <= 8 && spots.length < 20; k++) for (let dz = -k; dz <= k && spots.length < 20; dz++) for (let dx = -k; dx <= k && spots.length < 20; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue; const x = Math.floor(home.x) + dx * 1.2 + 0.5, z = Math.floor(home.z) + dz * 1.2 + 0.5; const g = cachedPathGrid(terrainObstacles(w.obstacles, w.entities), w.boardWidth, w.boardHeight); if (!g.blocked[ti(x, z)] && reach[ti(x, z)] && Math.hypot(x - L.origin.x, z - L.origin.z) < 11) spots.push({ x, z }); }
  const units = kinds.map((k, i) => { const u = w.spawn(k, 'player', spots[i]!.x, spots[i]!.z); u.stats.aggroRange = 0; u.order = { type: 'guard' }; return u; });
  const legs: any[] = [];
  for (const [name, goal] of [['village->bois', wood], ['bois->plateau', plateau], ['plateau->village', home]] as const) {
    const distance = Math.hypot(goal.x - units[0]!.x, goal.z - units[0]!.z);
    w.issueCommand({ kind: 'move', entityIds: units.map((u) => u.id), x: goal.x, z: goal.z });
    const hist: { x: number; z: number }[][] = [];
    let t = 0, all = -1, stuck = 0, gate = 0;
    for (; t < 150; t += DT) {
      w.step(DT);
      const dist = units.map((u) => Math.hypot(u.x - goal.x, u.z - goal.z));
      if (dist.every((d) => d < 9)) { all = t; break; }
      if (Math.round(t / DT) % 30 === 0) { hist.push(units.map((u) => ({ x: u.x, z: u.z }))); if (hist.length > 8) { const old = hist[hist.length - 9]!; const idle = units.filter((u, i) => dist[i]! >= 9 && Math.hypot(u.x - old[i]!.x, u.z - old[i]!.z) < 1); const inVillage = (u: any) => Math.hypot(u.x - L.origin.x, u.z - L.origin.z) < 19; stuck = Math.max(stuck, idle.filter((u) => !inVillage(u)).length); gate = Math.max(gate, idle.filter(inVillage).length); } }
    }
    legs.push({ name, distance: +distance.toFixed(0), tousArrivesS: all >= 0 ? +all.toFixed(1) : null, bloquesMax8s: stuck, fileAuxPortes8s: gate });
  }
  check(`groupe de 20 unites (graine 12345 x20, ${nom}) : village -> bois -> plateau -> village, tous arrives (a moins de 9 cases) en moins de 150 s par trajet, aucune unite immobile 8 s hors du village (attente aux portes du camp relevee a part)`, legs.every((l) => l.tousArrivesS !== null && l.bloquesMax8s === 0) && units.every((u) => u.alive), { bois: wood && { x: wood.x, z: wood.z, arbresCroises: wood.crossed }, plateau, legs });
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
