// Tests cibles SANS NAVIGATEUR de l'eau et des biomes (2026-11-24, G83 ; config/maps/proceduralWater.ts,
// data/biomes.ts). Il verifie :
//  - EAU, a trois tailles (x1, x4, x20) et plusieurs graines : aucune eau a moins de 31 cases du camp, eau et gues
//    en basses terres plates (niveau 0) seulement, >= 99,5 % du monde praticable relie au camp (grille de la
//    simulation : arbres, gisements, falaises et eau), gues praticables et eau bloquante ; sur x20, au moins une
//    graine avec riviere(s) et gues, une avec un grand lac (>= 600 cases), une avec un fleuve (demi-largeur >= 3) ;
//    cours continus (points a une case d'ecart) ; meme graine et memes reglages = meme carte ;
//  - BIOMES : `auto` donne le meme monde que le biome qu'il tire (graine -> biome deterministe, suite dediee) ; chaque
//    biome x20 (trois graines) garde un depart jouable : arbres joignables a moins de 45 cases du camp ;
//  - TRAVERSEES : sur un gue de la graine 2024 x20, le Paladin, un groupe de 8 fantassins et un ennemi (fantassin
//    adverse, meme recherche de chemin que les vagues) passent d'une rive a l'autre, par le gue.
// Usage : node --import ../ts-register.mjs eau-biomes.mts (ou npm run test:sim)
import { createHash } from 'node:crypto';
const SRC = new URL('../../src/', import.meta.url).href;
const { generateSurvivalMap } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const { expandMapCamps } = await import(SRC + 'data/campLayout.ts');
const SB = await import(SRC + 'config/startingBase.ts');
const { World } = await import(SRC + 'sim/world.ts');
const { cachedPathGrid, reachableTiles, isReachable } = await import(SRC + 'sim/pathfinding.ts');
const { terrainObstacles } = await import(SRC + 'sim/geometry.ts');
const { BIOME_IDS } = await import(SRC + 'data/biomes.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1400) : ''}`); };
const hash = (m: unknown) => createHash('sha256').update(JSON.stringify(m)).digest('hex').slice(0, 16);

function worldOf(map: any) {
  const full = SB.expandStartingBase(expandMapCamps(map));
  const w = new World(1);
  w.setMap(full);
  const grid = cachedPathGrid(terrainObstacles(w.obstacles, w.entities), w.boardWidth, w.boardHeight);
  const reach = reachableTiles(grid, 5, 5)!;
  return { full, w, grid, reach };
}

// ---- 1. Eau : invariants a trois tailles.
const stats: any[] = [];
for (const [area, seeds] of [[1, [12345, 1, 42]], [4, [12345, 7]], [20, [12345, 2024, 1, 7, 42]]] as const) {
  for (const seed of seeds) {
    const raw = generateSurvivalMap(seed, { area });
    const R = raw.width / 2 - 1.5;
    const surf = raw.surfaceCells ?? [];
    const water = surf.filter((s: any) => s.surface === 'eau'), ford = surf.filter((s: any) => s.surface === 'eau-gue');
    const elev = new Map((raw.elevationCells ?? []).map((e: any) => [`${e.x},${e.z}`, e]));
    const near = [...water, ...ford].filter((s: any) => Math.hypot(s.x, s.z) < 31).length;
    const onRelief = [...water, ...ford].filter((s: any) => elev.has(`${s.x},${s.z}`)).length;
    const { grid, reach } = worldOf(raw);
    let free = 0, linked = 0;
    for (let tz = 0; tz < grid.height; tz++) for (let tx = 0; tx < grid.width; tx++) {
      const x = tx - grid.halfW + 0.5, z = tz - grid.halfH + 0.5;
      if (Math.hypot(x, z) > R - 1 || grid.blocked[tz * grid.width + tx]) continue;
      free++;
      if (reach[tz * grid.width + tx]) linked++;
    }
    const tile = (s: any) => (s.z + grid.halfH) * grid.width + (s.x + grid.halfW);
    const fordBlocked = ford.filter((s: any) => grid.blocked[tile(s)]).length;
    const waterOpen = water.filter((s: any) => !grid.blocked[tile(s)]).length;
    const rivers = raw.rivers ?? [];
    const gaps = rivers.flatMap((r: any) => r.w.slice(1).map((_: number, k: number) => Math.hypot(r.pts[2 * k + 2] - r.pts[2 * k], r.pts[2 * k + 3] - r.pts[2 * k + 1]))).filter((d: number) => d > 1.6).length;
    const maxHalf = Math.max(0, ...rivers.flatMap((r: any) => r.w));
    stats.push({ seed, area, water: water.length, ford: ford.length, rivers: rivers.length, maxHalf, linkedPct: +((100 * linked) / free).toFixed(2) });
    check(`graine ${seed} x${area} : ${water.length} cases d'eau, ${ford.length} de gue, ${rivers.length} cours ; aucune a moins de 31 cases du camp, aucune sur un relief ; gues praticables, eau bloquante ; cours continus ; ${((100 * linked) / free).toFixed(2)} % du monde praticable relie au camp (>= 99,5 %)`,
      near === 0 && onRelief === 0 && fordBlocked === 0 && waterOpen === 0 && gaps === 0 && linked / free >= 0.995 && (area === 1 || water.length > 0),
      { near, onRelief, fordBlocked, waterOpen, gaps, monde: `${linked}/${free}` });
  }
}
{
  const big = stats.filter((s) => s.area === 20);
  // Grand lac : plus grande composante d'eau d'une graine (cases reliees).
  const lakeMax = (seed: number) => {
    const raw = generateSurvivalMap(seed, { area: 20 });
    const set = new Set((raw.surfaceCells ?? []).filter((s: any) => s.surface === 'eau').map((s: any) => `${s.x},${s.z}`));
    const seen = new Set<string>();
    let best = 0;
    for (const k of set) {
      if (seen.has(k)) continue;
      const q = [k]; seen.add(k);
      for (let i = 0; i < q.length; i++) { const [x, z] = q[i]!.split(',').map(Number) as [number, number]; for (const n of [`${x + 1},${z}`, `${x - 1},${z}`, `${x},${z + 1}`, `${x},${z - 1}`]) if (set.has(n) && !seen.has(n)) { seen.add(n); q.push(n); } }
      // Riviere exclue : une composante tres allongee (peu de cases par case de hauteur) n'est pas un lac.
      const xs = q.map((c) => Number(c.split(',')[0])), zs = q.map((c) => Number(c.split(',')[1]));
      const box = (Math.max(...xs) - Math.min(...xs) + 1) * (Math.max(...zs) - Math.min(...zs) + 1);
      if (q.length / box > 0.35) best = Math.max(best, q.length);
    }
    return best;
  };
  const lakes = big.map((s) => ({ seed: s.seed, lac: lakeMax(s.seed) }));
  check(`x20 (graines ${big.map((s) => s.seed).join(', ')}) : rivieres et gues sur au moins trois graines, un fleuve (demi-largeur >= 3) sur au moins une, un grand lac (>= 600 cases) sur au moins une`,
    big.filter((s) => s.rivers > 0 && s.ford > 0).length >= 3 && big.some((s) => s.maxHalf >= 3) && lakes.some((l) => l.lac >= 600),
    { rivieres: big.map((s) => `${s.seed}:${s.rivers}/${s.ford}/${s.maxHalf}`), lacs: lakes });
  const a = generateSurvivalMap(2024, { area: 20 }), b = generateSurvivalMap(2024, { area: 20 });
  check('graine 2024 x20 : meme graine, memes reglages = meme carte (eau, gues, cours, arbres)', hash(a) === hash(b), { a: hash(a), b: hash(b) });
}

// ---- 2. Biomes.
{
  const picks: string[] = [];
  let same = true;
  for (const seed of [12345, 2024, 7]) {
    const auto = generateSurvivalMap(seed, { area: 4, biome: 'auto' });
    const biome = auto.generator?.biome;
    picks.push(`${seed}:${biome}`);
    const explicit = generateSurvivalMap(seed, { area: 4, biome });
    const strip = (m: any) => ({ ...m, generator: { ...m.generator, biomeAuto: undefined } });
    if (hash(strip(auto)) !== hash(strip(explicit)) || auto.generator?.biomeAuto !== true || !BIOME_IDS.includes(biome)) same = false;
  }
  const again = generateSurvivalMap(12345, { area: 4, biome: 'auto' }).generator?.biome;
  check(`biome Automatique : tire de la graine (${picks.join(', ')}), meme biome a chaque generation, meme monde que ce biome choisi a la main`, same && again === picks[0]!.split(':')[1], { picks });
}
{
  const rows: any[] = [];
  let ok = true;
  for (const biome of ['ref', ...BIOME_IDS]) {
    for (const seed of [12345, 2024, 7]) {
      const raw = generateSurvivalMap(seed, { area: 20, ...(biome === 'ref' ? {} : { biome }) });
      const { grid, reach } = worldOf(raw);
      const trees = raw.obstacles.filter((o: any) => o.kind === 'tree');
      const reachable = (o: any) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => isReachable(grid, reach, Math.floor(o.x) + dx! + 0.5, Math.floor(o.z) + dz! + 0.5));
      const n45 = trees.filter((o: any) => Math.hypot(o.x, o.z) <= 45 && reachable(o)).length;
      const n90 = trees.filter((o: any) => Math.hypot(o.x, o.z) <= 90 && reachable(o)).length;
      rows.push({ biome, seed, arbres: trees.length, joignables45: n45, joignables90: n90 });
      if (n45 < 40) ok = false;
    }
  }
  check(`biomes x20 (reference + ${BIOME_IDS.length} biomes, graines 12345, 2024, 7) : au moins 40 arbres joignables a moins de 45 cases du camp`, ok, rows.map((r) => `${r.biome}:${r.seed} ${r.arbres}/${r.joignables45}/${r.joignables90}`).join(" "));
}

// ---- 3. Traversees d'un gue (graine 2024 x20).
{
  const raw = generateSurvivalMap(2024, { area: 20 });
  const { w, grid, reach } = worldOf(raw);
  const surf = new Map<string, string>((raw.surfaceCells ?? []).map((s: any) => [`${s.x},${s.z}`, s.surface]));
  const isFord = (x: number, z: number) => surf.get(`${Math.floor(x)},${Math.floor(z)}`) === 'eau-gue';
  const isWet = (x: number, z: number) => surf.has(`${Math.floor(x)},${Math.floor(z)}`) && /eau/.test(surf.get(`${Math.floor(x)},${Math.floor(z)}`)!);
  // Gue le plus proche du camp dont une traversee droite (4 directions) relie deux rives a moins de 14 cases.
  const fords = (raw.surfaceCells ?? []).filter((s: any) => s.surface === 'eau-gue').sort((a: any, b: any) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  let crossing: { a: { x: number; z: number }; b: { x: number; z: number } } | null = null;
  for (const f of fords) {
    for (const [dx, dz] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
      const walk = (s: number) => { for (let k = 1; k < 14; k++) { const x = f.x + 0.5 + dx * k * s, z = f.z + 0.5 + dz * k * s; if (!isWet(x, z)) return { x, z, k }; if (!isFord(x, z)) return null; } return null; };
      const p = walk(1), q = walk(-1);
      if (p && q && isReachable(grid, reach, p.x, p.z) && isReachable(grid, reach, q.x, q.z)) {
        const n = Math.hypot(dx, dz);
        crossing = { a: { x: q.x - (dx / n) * 4, z: q.z - (dz / n) * 4 }, b: { x: p.x + (dx / n) * 4, z: p.z + (dz / n) * 4 } };
        break;
      }
    }
    if (crossing) break;
  }
  check('graine 2024 x20 : un gue traversable (rives reliees de part et d\'autre)', crossing !== null, { gues: fords.length });
  if (crossing) {
    const { a, b } = crossing;
    const run = (ids: number[], seconds: number, onStep?: () => void) => { for (let t = 0; t < seconds * 30; t++) { w.step(DT); onStep?.(); if (ids.every((id) => w.getById(id)?.order?.type !== 'move')) break; } };
    // Ennemi d'abord, seul sur les rives (meme recherche de chemin que les vagues) : rive b -> rive a.
    const foe = w.spawn('fantassin', 'enemy', b.x, b.z);
    let foeWade = 0;
    // Ordre pose directement (comme le jeu le fait pour ses unites : gardes des camps, vagues).
    foe.order = { type: 'move', x: a.x, z: a.z };
    run([foe.id], 60, () => { if (isFord(foe.x, foe.z)) foeWade++; });
    check('ennemi (fantassin adverse) : rive b -> rive a par le gue', Math.hypot(foe.x - a.x, foe.z - a.z) < 2.5 && foeWade > 0, { arrivee: [+foe.x.toFixed(1), +foe.z.toFixed(1)], pasDansLeGue: foeWade });
    foe.alive = false;
    foe.hp = 0;
    w.step(DT);
    // Paladin.
    const h = w.spawnHero('player', a.x, a.z, { xp: 0, level: 1, deaths: 0 });
    h.order = { type: 'guard' };
    let wade = 0;
    w.issueCommand({ kind: 'move', entityIds: [h.id], x: b.x, z: b.z });
    run([h.id], 60, () => { if (isFord(h.x, h.z)) wade++; });
    const heroOk = Math.hypot(h.x - b.x, h.z - b.z) < 2 && wade > 0;
    check(`Paladin : rive a -> rive b par le gue (${Math.hypot(b.x - a.x, b.z - a.z).toFixed(1)} cases a vol d'oiseau)`, heroOk, { arrivee: [+h.x.toFixed(1), +h.z.toFixed(1)], but: [+b.x.toFixed(1), +b.z.toFixed(1)], pasDansLeGue: wade });
    // Groupe de 8 fantassins, retour b -> a.
    const group = Array.from({ length: 8 }, (_, i) => { const u = w.spawn('fantassin', 'player', b.x + (i % 4) - 1.5, b.z + Math.floor(i / 4) * 1.2 - 0.6); u.order = { type: 'guard' }; return u; });
    let groupWade = 0;
    w.issueCommand({ kind: 'move', entityIds: group.map((u: any) => u.id), x: a.x, z: a.z });
    run(group.map((u: any) => u.id), 90, () => { for (const u of group) if (isFord(u.x, u.z)) groupWade++; });
    const arrived = group.filter((u: any) => Math.hypot(u.x - a.x, u.z - a.z) < 4).length;
    check(`groupe de 8 fantassins : rive b -> rive a par le gue, ${arrived}/8 arrives (a moins de 4 cases)`, arrived === 8 && groupWade > 0, { arrives: arrived, pasDansLeGue: groupWade });
  }
}

// ---- 4. Enregistrement : carte generee (rivieres, gues, biome automatique) -> editeur -> fichier -> relecture.
{
  const { EditorState } = await import(SRC + 'editor/editorState.ts');
  const { exportMapDef, loadMapDefFromFile } = await import(SRC + 'editor/mapSerializer.ts');
  const raw = generateSurvivalMap(2024, { area: 4, biome: 'auto' });
  const exported = exportMapDef(new EditorState(raw), raw);
  const back = await loadMapDefFromFile(new File([JSON.stringify(exported)], 'carte.json'));
  const count = (m: any, s: string) => (m.surfaceCells ?? []).filter((c: any) => c.surface === s).length;
  const ok = JSON.stringify(back.rivers) === JSON.stringify(raw.rivers) && JSON.stringify(back.generator) === JSON.stringify(raw.generator) && count(back, 'eau-gue') === count(raw, 'eau-gue') && count(back, 'eau') === count(raw, 'eau') && (raw.rivers ?? []).length > 0;
  check(`enregistrement (editeur -> fichier -> relecture), graine 2024 x4 biome automatique : cours d'eau (${(raw.rivers ?? []).length}), gues (${count(raw, 'eau-gue')}), eau et biome (${raw.generator?.biome}, automatique) conserves a l'identique`, ok, { generateur: back.generator, cours: (back.rivers ?? []).length });
}

console.log(failures ? `\n${failures} ECHEC(S)` : '\ntout OK');
process.exit(failures ? 1 : 0);
