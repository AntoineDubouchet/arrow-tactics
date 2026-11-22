// Simulation SANS navigateur (README.md) : meme carte que la partie (survivalWorldMap, graine 12345, ressources
// Moyenne) et meme mise en place que startSurvivalWorld (main.ts) pour ce qui compte en simulation : Baliste,
// batiments et murs du camp de depart, Heros, disque explore de depart, camps (gardes), barils. Aucune action du
// joueur : cout d'un pas « au repos » selon la taille du monde. AREAS=1,20,32 ; STEPS=900.
// Usage (depuis arrow-tactics/) : node --import ./tests/ts-register.mjs tests/perf/simulation.mts
// Profil CPU : ajouter --cpu-prof --cpu-prof-dir=<dossier> (fichier .cpuprofile lisible dans les outils d'Edge).
const SRC = new URL('../../src/', import.meta.url).href;
const { survivalWorldMap } = await import(SRC + 'run/survivalWorld.ts');
const SB = await import(SRC + 'config/startingBase.ts');
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding, buildingFootprintTiles } = await import(SRC + 'data/buildings.ts');
const { computeBallistaObstacle } = await import(SRC + 'config/mapDef.ts');
const { campSpecOf } = await import(SRC + 'run/camps.ts');
const DT = 1 / 30;
const areas = (process.env.AREAS ?? '1,20,32').split(',').map(Number);
const STEPS = Number(process.env.STEPS ?? 900);
for (const area of areas) {
  const t0 = performance.now();
  const map = survivalWorldMap(12345, area, { wood: 3, stone: 3, gold: 3 });
  const genMs = performance.now() - t0;
  const w = new World(12345);
  w.setMap(map);
  const L = SB.startingBaseLayoutOf(map)!;
  w.exploreDisc(map.ballista.x, map.ballista.z, 25);
  w.spawnBuilding(getBuilding('ballista'), 'player', L.ballista.x, L.ballista.z, computeBallistaObstacle(L.ballista));
  for (const b of L.buildings) { const { tilesX, tilesZ } = buildingFootprintTiles(b.buildingId); w.spawnBuilding(getBuilding(b.buildingId), 'player', b.x, b.z, { kind: 'building', x: b.x, z: b.z, tilesX, tilesZ }); }
  for (const line of L.walls) w.spawnWallLine('player', line.type, line, { gates: line.gates, openGates: line.openGates });
  w.spawnHero('player', L.hero.x, L.hero.z, { xp: 0, level: 1, deaths: 0 });
  for (const def of map.camps ?? []) w.addCamp(campSpecOf(def));
  for (const d of map.destructibles ?? []) w.addDestructible(d.kind, d.x, d.z);
  for (let i = 0; i < 300; i++) w.step(DT);
  const times: number[] = [];
  for (let i = 0; i < STEPS; i++) { const s = performance.now(); w.step(DT); times.push(performance.now() - s); }
  times.sort((a, b) => a - b);
  const q = (p: number) => +times[Math.min(times.length - 1, Math.round(p * (times.length - 1)))]!.toFixed(2);
  const alive = w.entities.filter((e: any) => e.alive);
  console.log(JSON.stringify({ area, taille: `${map.width}x${map.height}`, cases: map.cells.length, obstacles: w.obstacles.length, entites: w.entities.length, vivantes: alive.length, unites: alive.filter((e: any) => !e.isBuilding).length, camps: w.camps.length, generationMs: Math.round(genMs), pasMs: { med: q(0.5), p95: q(0.95), max: q(1) } }));
}
