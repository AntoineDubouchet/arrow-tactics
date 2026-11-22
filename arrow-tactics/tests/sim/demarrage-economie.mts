// Mesure SANS NAVIGATEUR du demarrage de l'economie avec la nourriture (2026-11-22, G64, demande d'Antoine : verifier que
// la reserve de depart de 200 nourriture permet de demarrer l'economie ; ce n'est PAS un equilibrage de partie complete).
// Camp de depart reel (graine 12345, x1) : Hotel de ville, 2 Maisons (population 15), 2 Villageois envoyes aux baies du
// camp ; un Villageois est commande a l'Hotel de ville des que la nourriture le permet (meme commande que le jeu,
// run/productionOrders.ts) ; les Villageois produits restent autonomes (regle commune : ressource la moins travaillee) ;
// les depots creditent le stock comme main.ts (handleCargoEvents). 5 minutes de jeu, sans vague.
// Attendu : le stock ne passe jamais sous 0, les 200 de depart paient les premiers Villageois, la cueillette en paie
// d'autres ensuite (au moins 6 Villageois a 5 min), la nourriture circule (deposee > 0, depensee > 200).
// Usage : node --import ../ts-register.mjs demarrage-economie.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding } = await import(SRC + 'data/buildings.ts');
const { generateSurvivalMap } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const SB = await import(SRC + 'config/startingBase.ts');
const { expandMapCamps } = await import(SRC + 'data/campLayout.ts');
const { createNewRun } = await import(SRC + 'run/runState.ts');
const PO = await import(SRC + 'run/productionOrders.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1500) : ''}`); };

const map = SB.expandStartingBase(expandMapCamps(generateSurvivalMap(12345)));
const L = SB.startingBaseLayoutOf(map)!;
const w = new World(5);
w.setMap(map);
let townhall: any = null;
for (const b of L.buildings) {
  if (b.buildingId === 'tavern') continue;
  // Emprise du batiment fournie, comme le jeu (sans elle, la file ne trouve aucune case de sortie).
  const d = getBuilding(b.buildingId);
  const e = w.spawnBuilding(d, 'player', b.x, b.z, { kind: 'building', x: b.x, z: b.z, tilesX: d.footprintTilesX ?? 1, tilesZ: d.footprintTilesZ ?? 1 });
  if (b.buildingId === 'townhall') townhall = e;
}
const run = createNewRun();
const ledger = new Map();
const villagers = L.units.map((u: any) => w.spawn('villageois', 'player', u.x, u.z));
const food = [...w.resourceNodes.values()].filter((n: any) => n.resource === 'food' && Math.hypot(n.x - L.origin.x, n.z - L.origin.z) < 15);
w.issueCommand({ kind: 'harvest', entityIds: villagers.map((v: any) => v.id), nodeId: food[0]!.id });
let minFood = run.resources.food, deposited = 0, spent = 0;
const timeline: string[] = [];
const byResource: Record<string, number> = {};
for (let t = 0; t < 30 * 300; t++) {
  if (t % 15 === 0 && townhall.productionOrders.length === 0) {
    const before = run.resources.food;
    if (PO.queueUnitOrder(run, w, ledger, townhall, 0, 'villageois') !== null) spent += before - run.resources.food;
  }
  w.step(DT);
  for (const ev of w.cargoEvents) if (ev.type === 'cargoDeposit') {
    byResource[ev.resource] = (byResource[ev.resource] ?? 0) + ev.amount;
    if (ev.resource === 'food') { run.resources.food += ev.amount; deposited += ev.amount; }
  }
  for (const ev of w.productionSpawnEvents) {
    const v = w.spawn(ev.unitId, 'player', ev.x, ev.z);
    w.issueCommand({ kind: 'stop', entityIds: [v.id] });
    villagers.push(v);
  }
  minFood = Math.min(minFood, run.resources.food);
  if (t % (30 * 60) === 0 && t > 0) timeline.push(`${t / 1800} min : ${villagers.length} Villageois, ${run.resources.food} nourriture`);
}
const working = villagers.filter((v: any) => v.alive && v.order.type !== 'guard').length;
timeline.push(`5 min : ${villagers.length} Villageois, ${run.resources.food} nourriture`);
console.log('DEMARRAGE', JSON.stringify({ timeline, deposited, spent, byResource, working }));
check(`demarrage (5 min, 2 Villageois aux baies du camp, un Villageois commande des que possible) : ${timeline.join(' ; ')} ; nourriture deposee ${deposited}, depensee ${spent} ; stock jamais negatif (min ${minFood})`,
  minFood >= 0 && villagers.length >= 6 && deposited > 0 && spent > 200 && working >= villagers.length - 1, { timeline, deposited, spent, minFood, working, byResource });

console.log(failures ? `\n${failures} ECHEC(S)` : '\nTout OK');
process.exit(failures ? 1 : 0);
