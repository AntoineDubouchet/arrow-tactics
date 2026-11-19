// Tests cibles SANS NAVIGATEUR du grand monde (2026-11-18, essai `?worldArea=20`, PROVISOIRE) : dimensions et
// surface, taille de reference inchangee, reproductibilite (meme graine + memes parametres = meme monde), depart
// valide (zone du camp et couloirs des portes degages, sorties, camps, or proche et tas proches joignables a pied,
// monde praticable relie au camp, regions lointaines atteignables), index spatial des obstacles (memes candidats
// qu'un parcours complet, meme premier obstacle touche), ordre de deplacement long (~150 cases) mene a son terme.
// Usage : node --import ../ts-register.mjs grande-carte.mts (ou npm run test:sim)
import { createHash } from 'node:crypto';
const SRC = new URL('../../src/', import.meta.url).href;
const { generateSurvivalMap, survivalWorldDims, PROCEDURAL_MAP_SIZE } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const { expandMapCamps, campLayoutOf } = await import(SRC + 'data/campLayout.ts');
const SB = await import(SRC + 'config/startingBase.ts');
const { World } = await import(SRC + 'sim/world.ts');
const { cachedPathGrid, reachableTiles, isReachable } = await import(SRC + 'sim/pathfinding.ts');
const { terrainObstacles, getObstacleBoundsList, getShrunkObstacleBoundsList, boundsInBox, findBlockingObstacle, segmentIntersectsBox } = await import(SRC + 'sim/geometry.ts');
const { Rng } = await import(SRC + 'core/rng.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1200) : ''}`); };
const hash = (m: unknown) => createHash('sha256').update(JSON.stringify(m)).digest('hex').slice(0, 16);
const AREA = 20;
const REF_CELLS = 6785;

// ---- 1. Dimensions.
{
  const ref = survivalWorldDims(1), big = survivalWorldDims(AREA);
  const clamp = [survivalWorldDims(0).area, survivalWorldDims(Number.NaN).area, survivalWorldDims(99).area];
  const m = generateSurvivalMap(12345, { area: AREA });
  const ratio = m.cells.length / REF_CELLS;
  check(`dimensions : reference rayon 46,5 dans ${PROCEDURAL_MAP_SIZE} x ${PROCEDURAL_MAP_SIZE} ; aire ${AREA} -> rayon 208 dans 420 x 420, 135 877 cases (x20,0 la surface de reference) ; aire bornee a [1 ; 32]`,
    ref.radius === 46.5 && ref.size === 96 && big.radius === 208 && big.size === 420 && m.width === 420 && m.height === 420 && m.cells.length === 135877 && ratio > 19.9 && ratio < 20.1 && clamp[0] === 1 && clamp[1] === 1 && clamp[2] === 32 && m.generator?.area === AREA && /×20/.test(m.name),
    { ref, big, cells: m.cells.length, ratio: +ratio.toFixed(3), clamp, generator: m.generator, name: m.name });
}

// ---- 2. Taille de reference inchangee, reproductibilite.
{
  const rows: unknown[] = [];
  let ok = true;
  for (const seed of [12345, 1, 42]) {
    const a = generateSurvivalMap(seed), a1 = generateSurvivalMap(seed, { area: 1 });
    const t = performance.now();
    const b = generateSurvivalMap(seed, { area: AREA });
    const ms = performance.now() - t;
    const b2 = generateSurvivalMap(seed, { area: AREA });
    const same = hash(b) === hash(b2);
    const refSame = hash(a) === hash(a1) && a.width === 96 && a.generator?.area === undefined && !/monde/.test(a.name);
    rows.push({ seed, ref: hash(a), grand: hash(b), repete: same, refIdentique: refSame, generationMs: Math.round(ms) });
    ok &&= same && refSame && hash(a) !== hash(b);
  }
  const distinct = new Set((rows as any[]).map((r) => r.grand)).size === 3;
  check('reproductibilite : meme graine + meme aire = meme monde (JSON identique) ; aire 1 = carte de reference (sans `area`) ; graines differentes = mondes differents', ok && distinct, rows);
}

// ---- 3. Depart valide et monde praticable, 3 graines.
for (const seed of [12345, 1, 42]) {
  const raw = generateSurvivalMap(seed, { area: AREA });
  const map = SB.expandStartingBase(expandMapCamps(raw));
  const origin = { x: 0.5, z: 0.5 };
  const zone = SB.startingBaseReservedAt(origin, SB.DEFAULT_STARTING_BASE_PRESET);
  const enc = SB.getStartingBasePreset(SB.DEFAULT_STARTING_BASE_PRESET).enclosure;
  const water = new Set((raw.surfaceCells ?? []).map((s: any) => `${s.x},${s.z}`));
  const relief = (raw.elevationCells ?? []).filter((e: any) => SB.reservedContainsCell(zone, e.x, e.z)).length;
  const wet = [...water].filter((k) => { const [x, z] = k.split(',').map(Number); return SB.reservedContainsCell(zone, x!, z!); }).length;
  const blockedInZone = raw.obstacles.filter((o: any) => (o.kind === 'tree' || o.kind === 'rock') && SB.reservedContainsCell(zone, Math.floor(o.cornerX ?? o.x), Math.floor(o.cornerZ ?? o.z))).length;
  const onGates = raw.obstacles.filter((o: any) => (o.kind === 'tree' || o.kind === 'rock') && SB.inGateApproach(Math.floor(o.cornerX ?? o.x), Math.floor(o.cornerZ ?? o.z), enc.radius, 2, enc.radius + 10)).length;
  const w = new World(1);
  w.setMap(map);
  const grid = cachedPathGrid(terrainObstacles(w.obstacles, w.entities), w.boardWidth, w.boardHeight);
  const L = SB.startingBaseLayoutOf(map)!;
  const inside = { x: L.origin.x + 4.5, z: L.origin.z + 4.5 };
  const reach = reachableTiles(grid, inside.x, inside.z)!;
  // Sorties : 6 cases au-dela du milieu de chaque porte.
  const exits = L.walls.filter((g: any) => g.gates?.length).map((g: any) => { const mx = (g.ax + g.bx) / 2, mz = (g.az + g.bz) / 2; const dx = mx - L.origin.x, dz = mz - L.origin.z; const n = Math.hypot(dx, dz); return { x: mx + (dx / n) * 6, z: mz + (dz / n) * 6 }; });
  const exitsOk = exits.filter((p: any) => isReachable(grid, reach, p.x, p.z)).length;
  // Camps : centre, coffre, postes ; tous les types de reference.
  const camps = raw.camps ?? [];
  const campBad = camps.filter((c: any) => { const cl = campLayoutOf(c); return ![c, cl.chest, ...cl.guardPosts].every((p: any) => isReachable(grid, reach, p.x, p.z)); }).length;
  const kinds = [...new Set(camps.map((c: any) => c.kind))].sort();
  const minSpacing = Math.min(...camps.flatMap((a: any, i: number) => camps.slice(i + 1).map((b: any) => Math.hypot(a.x - b.x, a.z - b.z))));
  const farthestCamp = Math.max(...camps.map((c: any) => Math.hypot(c.x, c.z)));
  // Ressources du camp (enceinte : arbres, or, pierre, config/startingBase.ts), or proche (gisement garanti a 18,5
  // cases) et tas dans la zone exploree au depart (25 cases ; la garantie 9-18 cases reste faible, KI-76, comme a la
  // reference), joignables.
  const touch = (cx: number, cz: number, r: number) => { for (let dz = -r - 1; dz <= r + 1; dz++) for (let dx = -r - 1; dx <= r + 1; dx++) if (isReachable(grid, reach, cx + dx, cz + dz)) return true; return false; };
  const campSources = [...L.deposits.map((d: any) => ({ ...d, r: 1 })), ...L.trees.map((t: any) => ({ ...t, r: 0 }))];
  const campSourcesOk = campSources.filter((d: any) => touch(d.x, d.z, d.r)).length;
  const campKinds = L.deposits.map((d: any) => d.ore ?? d.resource ?? 'pierre').sort().join('+');
  const nearGold = map.obstacles.filter((o: any) => o.kind === 'rock' && o.ore === 'gold' && Math.hypot(o.cornerX + 1 - 0.5, o.cornerZ + 1 - 0.5) < 20);
  const goldOk = nearGold.some((o: any) => [[-1, 0], [2, 0], [0, -1], [0, 2], [-1, 1], [2, 1], [1, -1], [1, 2]].some(([dx, dz]) => isReachable(grid, reach, o.cornerX + dx! + 0.5, o.cornerZ + dz! + 0.5)));
  const nearPiles = raw.resourcePiles.filter((p: any) => Math.hypot(p.x, p.z) <= 25 && isReachable(grid, reach, p.x, p.z));
  const nearWood = nearPiles.filter((p: any) => p.resource === 'wood').length, nearStone = nearPiles.filter((p: any) => p.resource === 'stone').length;
  const pilesOk = raw.resourcePiles.filter((p: any) => isReachable(grid, reach, p.x, p.z)).length;
  // Monde praticable : cases libres de la grille dans le disque, reliees au camp.
  let free = 0, linked = 0;
  for (let tz = 0; tz < grid.height; tz++) for (let tx = 0; tx < grid.width; tx++) {
    const x = tx - grid.halfW + 0.5, z = tz - grid.halfH + 0.5;
    if (Math.hypot(x, z) > 207 || grid.blocked[tz * grid.width + tx]) continue;
    free++;
    if (reach[tz * grid.width + tx]) linked++;
  }
  // Regions lointaines : 16 directions a 185 cases, une case reliee a moins de 8 cases.
  let farOk = 0;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, cx = Math.cos(a) * 185, cz = Math.sin(a) * 185;
    let found = false;
    for (let r = 0; r <= 8 && !found; r++) for (let dz = -r; dz <= r && !found; dz++) for (let dx = -r; dx <= r && !found; dx++) if (isReachable(grid, reach, cx + dx, cz + dz)) found = true;
    if (found) farOk++;
  }
  check(`graine ${seed} : zone du camp sans relief, eau, arbre ni rocher ; couloirs des 4 portes degages ; 4 sorties, sources du camp (${campSources.length}), ${camps.length} camps (centre, coffre, postes), or proche, bois et pierre en tas dans la zone exploree au depart joignables a pied ; >= 99 % du monde praticable relie au camp ; 16 regions lointaines (185 cases) atteignables`,
    relief === 0 && wet === 0 && blockedInZone === 0 && onGates === 0 && exits.length === 4 && exitsOk === 4 && camps.length >= 30 && campBad === 0 && kinds.join('+') === 'raiders_large+raiders_small' && minSpacing >= 20 && farthestCamp < 208 - 3.5 && campSources.length >= 8 && campSourcesOk === campSources.length && goldOk && nearWood >= 1 && nearStone >= 1 && pilesOk === raw.resourcePiles.length && linked / free >= 0.99 && farOk === 16,
    { relief, wet, blockedInZone, onGates, exitsOk, sourcesCamp: `${campSourcesOk}/${campSources.length}`, campKinds, camps: camps.length, campBad, kinds, minSpacing: +minSpacing.toFixed(1), farthestCamp: +farthestCamp.toFixed(1), goldOk, nearWood, nearStone, piles: `${pilesOk}/${raw.resourcePiles.length}`, monde: `${linked}/${free} (${((linked / free) * 100).toFixed(2)} %)`, farOk });
}

// ---- 4. Index spatial des obstacles : memes resultats qu'un parcours complet.
{
  const w = new World(1);
  w.setMap(SB.expandStartingBase(expandMapCamps(generateSurvivalMap(12345, { area: AREA }))));
  const obstacles = w.obstacles;
  const bounds = getObstacleBoundsList(obstacles);
  const rng = new Rng(7);
  let boxBad = 0, hitBad = 0, hits = 0;
  for (let k = 0; k < 3000; k++) {
    const x = (rng.next() - 0.5) * 400, z = (rng.next() - 0.5) * 400, sx = rng.next() * 12, sz = rng.next() * 12;
    const got = boundsInBox(bounds, x, z, x + sx, z + sz);
    const want: number[] = [];
    bounds.forEach((b: any, i: number) => { if (!(b.maxX < x || b.minX > x + sx || b.maxZ < z || b.minZ > z + sz)) want.push(i); });
    if (!got || got.join(',') !== want.join(',')) boxBad++;
  }
  for (let k = 0; k < 3000; k++) {
    const ax = (rng.next() - 0.5) * 400, az = (rng.next() - 0.5) * 400, bx = ax + (rng.next() - 0.5) * 30, bz = az + (rng.next() - 0.5) * 30;
    const got = findBlockingObstacle(ax, az, bx, bz, obstacles);
    let want: any = null;
    for (let i = 0; i < obstacles.length && !want; i++) { const t = segmentIntersectsBox(ax, az, bx - ax, bz - az, bounds[i]); if (t !== null) want = { impactX: ax + (bx - ax) * t, impactZ: az + (bz - az) * t }; }
    if (want) hits++;
    if (JSON.stringify(got && { impactX: got.impactX, impactZ: got.impactZ }) !== JSON.stringify(want)) hitBad++;
  }
  // Bornes retrecies (contournement) : les falaises d'epaisseur nulle y sont inversees ; tout obstacle touche par un
  // segment doit rester candidat.
  const shrunk = getShrunkObstacleBoundsList(obstacles);
  const inverted = shrunk.filter((b: any) => b.minX > b.maxX || b.minZ > b.maxZ).length;
  let shrunkMissed = 0, shrunkHits = 0;
  for (let k = 0; k < 3000; k++) {
    const ax = (rng.next() - 0.5) * 400, az = (rng.next() - 0.5) * 400, bx = ax + (rng.next() - 0.5) * 30, bz = az + (rng.next() - 0.5) * 30;
    const got = new Set(boundsInBox(shrunk, Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)) ?? []);
    shrunk.forEach((b: any, i: number) => { if (segmentIntersectsBox(ax, az, bx - ax, bz - az, b) !== null) { shrunkHits++; if (!got.has(i)) shrunkMissed++; } });
  }
  check(`index spatial (${obstacles.length} obstacles) : 3 000 rectangles, memes candidats qu'un parcours complet ; 3 000 segments, meme premier obstacle touche (${hits} touches) ; bornes retrecies (${inverted} inversees, falaises) : aucun obstacle touche hors des candidats (${shrunkHits} touches)`, boxBad === 0 && hitBad === 0 && hits > 300 && shrunkMissed === 0 && shrunkHits > 300, { boxBad, hitBad, hits, inverted, shrunkMissed, shrunkHits });
}

// ---- 5. Ordre de deplacement long : un Fantassin du camp jusqu'a ~150 cases, arrivee.
{
  const map = SB.expandStartingBase(expandMapCamps(generateSurvivalMap(12345, { area: AREA })));
  const w = new World(1);
  w.setMap(map);
  const grid = cachedPathGrid(terrainObstacles(w.obstacles, w.entities), w.boardWidth, w.boardHeight);
  const L = SB.startingBaseLayoutOf(map)!;
  const start = { x: L.origin.x + 4.5, z: L.origin.z + 4.5 };
  const reach = reachableTiles(grid, start.x, start.z)!;
  let goal: { x: number; z: number } | null = null;
  for (let r = 0; r <= 10 && !goal; r++) for (let dz = -r; dz <= r && !goal; dz++) for (let dx = -r; dx <= r && !goal; dx++) {
    const x = Math.floor(125 + dx) + 0.5, z = Math.floor(-82 + dz) + 0.5;
    if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([ox, oz]) => isReachable(grid, reach, x + ox!, z + oz!))) goal = { x, z };
  }
  const u = w.spawn('fantassin', 'player', start.x, start.z);
  u.stats.aggroRange = 0;
  w.issueCommand({ kind: 'move', entityIds: [u.id], x: goal!.x, z: goal!.z });
  const steps: number[] = [];
  let arrived = -1;
  for (let t = 0; t < 180; t += DT) {
    const t0 = performance.now();
    w.step(DT);
    steps.push(performance.now() - t0);
    if (Math.hypot(u.x - goal!.x, u.z - goal!.z) < 1.2) { arrived = t; break; }
  }
  const sorted = [...steps].sort((a, b) => a - b);
  check(`ordre de deplacement long : Fantassin du camp a ${goal ? Math.round(Math.hypot(goal.x - start.x, goal.z - start.z)) : '?'} cases (${goal?.x}, ${goal?.z}), arrive en moins de 180 s de jeu`, !!goal && arrived > 0 && u.alive,
    { arriveeS: +arrived.toFixed(1), position: { x: +u.x.toFixed(1), z: +u.z.toFixed(1) }, pasMs: { mediane: +sorted[sorted.length >> 1]!.toFixed(2), max: +sorted[sorted.length - 1]!.toFixed(2) } });
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
