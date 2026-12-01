// Tests cibles SANS NAVIGATEUR des vagues en FILE D'ATTENTE (2026-11-30, demande d'Antoine : « garder un soldat en vie
// pour gagner du temps » ne doit plus marcher ; la vague suivante est programmee des le lancement, 20 s de plus entre
// deux vagues). Cote simulation : une vague lancee avant que la precedente ait fait entrer tous ses groupes ne les
// efface pas ; chaque apparition porte l'etiquette (numero) de sa vague ; groupes en attente additionnes ; nouvelle
// carte : tout est oublie. Cote donnees : 300 s avant la vague 1, puis 110 s entre deux lancements.
// Usage : node tests/run-sim.mjs vagues-file (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { generateSurvivalMap, waveSpawnZones } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const { World } = await import(SRC + 'sim/world.ts');
const { INITIAL_EXPLORED_RADIUS } = await import(SRC + 'data/vision.ts');
const { SURVIVAL_FIRST_WAVE_DELAY_SECONDS, SURVIVAL_NEXT_WAVE_DELAY_SECONDS } = await import(SRC + 'config/constants.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1100) : ''}`); };

const MAP = generateSurvivalMap(12345);
const C = MAP.ballista!;
const HALF_W = MAP.width / 2, HALF_H = MAP.height / 2;
function setup(seed = 7) {
  const w = new World(seed);
  w.setMap(MAP);
  w.assaultGoal = { x: C.x, z: C.z };
  w.exploreDisc(C.x, C.z, INITIAL_EXPLORED_RADIUS);
  const hero = w.spawnHero('player', C.x, C.z + 4, { xp: 0, level: 1, deaths: 0 });
  hero.order = { type: 'guard' };
  w.step(DT);
  return w;
}
/** Plan d'une vague comme main.ts (groupes en carre autour du centre de la premiere zone), etiquette = numero. */
function plan(wave: number, sizes: number[], delayTicks: number) {
  const zones = waveSpawnZones(wave, C, HALF_W, HALF_H);
  const { x: cx, z: cz } = zones[0];
  return { groups: sizes.map((n) => Array.from({ length: n }, (_, i) => ({ unitId: 'fantassin', x: cx + (i % 3) - 1, z: cz + Math.floor(i / 3) - 1 }))), delayTicks, emptyFieldTicks: 100000, zone: zones[0].zone, alternateZones: zones.slice(1).map((s: any) => s.zone), unexploredOnly: true, tag: wave };
}
const spawnAll = (w: any, spawns: any[]) => spawns.forEach((s) => { const e = w.spawn('fantassin', 'enemy', s.x, s.z); e.stats = { ...e.stats, moveSpeed: 0, damage: 0 }; });

check('rythme : vague 1 a 300 s, puis 110 s entre deux LANCEMENTS (90 + 20)', SURVIVAL_FIRST_WAVE_DELAY_SECONDS === 300 && SURVIVAL_NEXT_WAVE_DELAY_SECONDS === 110);

// ---- 1. Deux vagues qui se chevauchent.
{
  const run = () => {
    const w = setup();
    const log: { tick: number; tag: number | undefined; group: number }[] = [];
    const take = (spawns: any[]) => { spawns.forEach((s) => log.push({ tick: w.tick, tag: s.tag, group: s.groupIndex })); spawnAll(w, spawns); };
    // Vague 1 : trois groupes de 4, un toutes les 3 s.
    take(w.startEnemyReinforcements(plan(1, [4, 4, 4], 90)));
    const pendingA = w.pendingEnemyGroups();
    for (let i = 0; i < 30; i++) { w.step(DT); take(w.enemyReinforcementSpawns); }
    // Vague 2 lancee alors que la vague 1 a encore un groupe a faire entrer.
    take(w.startEnemyReinforcements(plan(2, [3, 3], 90)));
    const pendingBoth = w.pendingEnemyGroups();
    for (let i = 0; i < 400 && w.pendingEnemyGroups() > 0; i++) { w.step(DT); take(w.enemyReinforcementSpawns); }
    return { log, pendingA, pendingBoth, end: w.pendingEnemyGroups(), all: w.allEnemyGroupsSpawned() };
  };
  const r = run();
  const v1 = r.log.filter((l) => l.tag === 1), v2 = r.log.filter((l) => l.tag === 2);
  const groups = (l: typeof r.log) => [...new Set(l.map((x) => x.group))].sort();
  check('vague 1 : 3 groupes prevus, 1 entre au lancement (2 en attente)', r.pendingA === 2, r.pendingA);
  check('vague 2 lancee 1 s apres la vague 1 (groupes toutes les 3 s) : groupes en attente additionnes (2 de la vague 1 + 1 de la vague 2 apres son premier groupe)', r.pendingBoth === 3, r.pendingBoth);
  check('aucun groupe perdu : vague 1 groupes 0, 1, 2 (12 unites), vague 2 groupes 0, 1 (6 unites), chaque apparition etiquetee par sa vague',
    JSON.stringify(groups(v1)) === '[0,1,2]' && v1.length === 12 && JSON.stringify(groups(v2)) === '[0,1]' && v2.length === 6 && r.log.every((l) => l.tag === 1 || l.tag === 2), { v1: v1.length, v2: v2.length, g1: groups(v1), g2: groups(v2) });
  check('a la fin : plus aucun groupe en attente', r.end === 0 && r.all === true, r);
  check('deterministe (memes apparitions, memes ticks)', JSON.stringify(run().log) === JSON.stringify(r.log));
}

// ---- 2. Nouvelle carte : les renforts des vagues precedentes sont oublies.
{
  const w = setup();
  spawnAll(w, w.startEnemyReinforcements(plan(1, [4, 4, 4], 900)));
  spawnAll(w, w.startEnemyReinforcements(plan(2, [3, 3], 900)));
  const before = w.pendingEnemyGroups();
  w.setMap(MAP);
  w.clear(7);
  check('deux vagues en attente (2 + 1 groupes), puis remise a zero : 0', before === 3 && w.pendingEnemyGroups() === 0, { before, after: w.pendingEnemyGroups() });
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
