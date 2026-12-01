// Tests cibles SANS NAVIGATEUR de la file de production quand la population est pleine (2026-11-30, decision
// d'Antoine, option B : « mettre l'ordre en pause tant que la population est pleine »). Avant : le compte a rebours
// continuait, les unites terminees attendaient puis sortaient TOUTES ENSEMBLE des qu'une place se liberait. Verifie :
// pause (compte a rebours fige, rien de termine, indicateur), reprise une unite a la fois a son rythme (8 s pour un
// Villageois, jamais deux au meme pas), places reservees dans l'ordre des batiments (deux producteurs pour une place :
// un seul avance), ameliorations jamais en pause.
// Usage : node tests/run-sim.mjs file-population (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding, buildingFootprintTiles, buildingContinuousFootprint } = await import(SRC + 'data/buildings.ts');
const { applyDamageToEntity } = await import(SRC + 'sim/damage.ts');
const DT = 1 / 30;
/** Batiment bati avec son emprise (cases de sortie des unites), comme tests/sim/ville-heros.mts. */
const built = (w: any, id: string, x: number, z: number) => { const t = buildingFootprintTiles(id); return w.spawnBuilding(getBuilding(id), 'player', x, z, { kind: 'building', tilesX: t.tilesX, tilesZ: t.tilesZ, x, z, rotationY: 0, footprint: buildingContinuousFootprint(id, x, z, 0) }); };
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };

// ---- 1. Population pleine : pause, puis reprise une par une.
{
  const w = new World(3);
  const hall = built(w, 'townhall', 0.5, 0.5);
  const villagers = Array.from({ length: 5 }, (_, i) => w.spawn('villageois', 'player', -6 + i * 1.5, 6));
  for (let k = 0; k < 3; k++) w.queueProduction(hall.id, { kind: 'unit', unitId: 'villageois' }, 8);
  const spawns: number[] = [];
  const steps = (s: number) => { for (let i = 0; i < Math.round(s * 30); i++) { w.step(DT); for (const ev of w.productionSpawnEvents as any[]) if (ev.entityId === hall.id) spawns.push(w.tick); } };
  steps(30);
  const first = hall.productionOrders[0];
  check('5 / 5 : 30 s apres, aucun Villageois sorti ni termine, recrutement en pause, compte a rebours fige (8 s)',
    spawns.length === 0 && hall.productionQueue.length === 0 && hall.productionOrders.length === 3 && hall.productionPausedForPopulation === true && Math.abs(first.remaining - 8) < 1e-9,
    { spawns: spawns.length, queue: hall.productionQueue.length, orders: hall.productionOrders.length, paused: hall.productionPausedForPopulation, remaining: first?.remaining });
  // Trois places liberees d'un coup.
  for (const v of villagers.slice(0, 3)) applyDamageToEntity(v, 1e6, 'physical');
  const t0 = w.tick;
  steps(30);
  const gaps = spawns.slice(1).map((t, i) => t - spawns[i]!);
  check(`3 places liberees : les 3 Villageois sortent UN PAR UN, a 8 s d'intervalle (pas ${spawns.map((t) => ((t - t0) / 30).toFixed(1)).join(', ')} s)`,
    spawns.length === 3 && new Set(spawns).size === 3 && gaps.every((g) => Math.abs(g - 240) <= 2) && Math.abs(spawns[0]! - t0 - 240) <= 3 && hall.productionPausedForPopulation === false,
    { spawns: spawns.map((t) => t - t0), gaps });
}

// ---- 2. Deux producteurs pour une seule place : un seul avance ; l'amelioration n'est jamais en pause.
{
  const w = new World(5);
  const hall = built(w, 'townhall', 0.5, 0.5);
  const barracks = built(w, 'barracks', 10.5, 0.5);
  const archery = built(w, 'archery', 10.5, 10.5);
  for (let i = 0; i < 4; i++) w.spawn('villageois', 'player', -6 + i * 1.5, 6);
  w.queueProduction(hall.id, { kind: 'unit', unitId: 'villageois' }, 8);
  w.queueProduction(barracks.id, { kind: 'unit', unitId: 'piquier' }, 6);
  w.queueProduction(archery.id, { kind: 'upgrade' }, 20);
  let out = 0;
  for (let i = 0; i < 30 * 12; i++) { w.step(DT); out += (w.productionSpawnEvents as any[]).length; }
  check('4 / 5, Villageois (Hotel de ville) et Piquier (Caserne) en file : un seul avance et sort, l’autre reste en pause ; population jamais depassee',
    out === 1 && (hall.productionPausedForPopulation !== barracks.productionPausedForPopulation || barracks.productionOrders.length + hall.productionOrders.length === 1),
    { out, pausedHall: hall.productionPausedForPopulation, pausedBarracks: barracks.productionPausedForPopulation, ordersHall: hall.productionOrders.length, ordersBarracks: barracks.productionOrders.length });
  check('amelioration en file (Camp d’archerie) : jamais en pause, elle avance (20 s - 12 s = 8 s restantes)',
    archery.productionPausedForPopulation === false && Math.abs(archery.productionOrders[0]!.remaining - 8) < 0.05, archery.productionOrders[0]);
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
