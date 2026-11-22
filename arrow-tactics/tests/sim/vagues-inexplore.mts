// Tests cibles SANS NAVIGATEUR : apparition des vagues en zone JAMAIS EXPLOREE (2026-11-20, demande d'Antoine).
// Memoire d'exploration de la simulation (sim/exploration.ts), zones candidates (waveSpawnZones), regle
// `unexploredOnly` de sim/systems/enemyReinforcements.ts. Verifie : cause du defaut (ancienne regle : anneau a 22
// cases, dans le disque explore de 25) ; chaque position effective jamais exploree (marge 2), hors vision, reliee au
// camp, pour 12 directions de vague ; controle au tick REEL de l'apparition (exploration entre la preparation et le
// groupe suivant) ; aucune case noire : rien n'apparait, la vague reste en attente ; effectifs et cadence inchanges ;
// recherche bornee ; determinisme.
// 2026-11-21 : seuil « hors vision » lu sur le Heros (16,38 depuis la vision des unites mobiles x 1,40 ; 11,7 en dur avant).
// Usage : node tests/run-sim.mjs vagues-inexplore (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { generateSurvivalMap, waveSpawnZones, ENEMY_SPAWN_RING_RADIUS } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const { World } = await import(SRC + 'sim/world.ts');
const { teamVision } = await import(SRC + 'sim/vision.ts');
const { WAVE_SPAWN_UNEXPLORED_MARGIN } = await import(SRC + 'sim/exploration.ts');
const { INITIAL_EXPLORED_RADIUS } = await import(SRC + 'data/vision.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1100) : ''}`); };

const MAP = generateSurvivalMap(12345);
const C = MAP.ballista!;
const HALF_W = MAP.width / 2, HALF_H = MAP.height / 2;
const dist = (p: { x: number; z: number }) => Math.hypot(p.x - C.x, p.z - C.z);

/** Monde comme au lancement d'une Survie : but de marche au centre du camp, abords explores d'avance, Heros. */
function setup(seed = 7) {
  const w = new World(seed);
  w.setMap(MAP);
  w.assaultGoal = { x: C.x, z: C.z };
  w.exploreDisc(C.x, C.z, INITIAL_EXPLORED_RADIUS);
  const hero = w.spawnHero('player', C.x, C.z + 4, { xp: 0, level: 1, deaths: 0 });
  hero.order = { type: 'guard' };
  w.step(DT);
  return { w, hero };
}
/** Plan d'une vague comme main.ts (ringEnemyWavePlan) : groupes en carre autour du centre de la premiere zone. */
function plan(wave: number, sizes: number[], unexploredOnly: boolean, delayTicks = 90) {
  const zones = waveSpawnZones(wave, C, HALF_W, HALF_H);
  const { x: cx, z: cz } = zones[0];
  return { groups: sizes.map((n) => Array.from({ length: n }, (_, i) => ({ unitId: 'fantassin', x: cx + (i % 3) - 1, z: cz + Math.floor(i / 3) - 1 }))), delayTicks, emptyFieldTicks: 100000, zone: zones[0].zone, alternateZones: zones.slice(1).map((s: any) => s.zone), unexploredOnly };
}
const spawnAll = (w: any, spawns: any[]) => spawns.map((s) => w.spawn('fantassin', 'enemy', s.x, s.z));
/** Controle d'une position effective, a l'instant de l'appel. */
const valid = (w: any, s: { x: number; z: number }) => ({ jamaisExploree: !w.exploration.isExplored(s.x, s.z), marge: w.exploration.isUnexploredAround(s.x, s.z, WAVE_SPAWN_UNEXPLORED_MARGIN), horsVision: !teamVision(w.entities, 'player')(s.x, s.z) });
const allValid = (w: any, spawns: any[]) => spawns.length > 0 && spawns.every((s) => { const v = valid(w, s); return v.jamaisExploree && v.marge && v.horsVision; });

// ---- 1. Cause : ancienne regle (sans `unexploredOnly`), vague 1.
{
  const { w } = setup();
  const s = w.startEnemyReinforcements(plan(1, [5], false));
  const d = s.map(dist);
  check('cause du defaut : sans la regle, la vague 1 apparait sur l anneau de 22 cases, sur des cases deja explorees (disque de depart de 25)',
    s.length === 5 && s.every((p: any) => w.exploration.isExplored(p.x, p.z)) && Math.max(...d) < INITIAL_EXPLORED_RADIUS && ENEMY_SPAWN_RING_RADIUS === 22, { distances: d.map((v: number) => +v.toFixed(1)) });
}

// ---- 2. Nouvelle regle : 12 vagues (12 directions), chaque position effective.
{
  const rows: any[] = []; let ok = true;
  for (let wave = 1; wave <= 12; wave++) {
    const { w } = setup();
    const s = w.startEnemyReinforcements(plan(wave, [5], true));
    const good = allValid(w, s);
    // Reliees au camp : les unites creees marchent vers lui sans echec de chemin.
    const units = spawnAll(w, s); const d0 = units.map(dist); const fails: any[] = [];
    for (let i = 0; i < 150; i++) { w.step(DT); fails.push(...w.pathFailures); }
    const moved = units.every((u: any, i: number) => dist(u) < d0[i] - 2);
    if (!good || fails.length > 0 || !moved || s.length !== 5) ok = false;
    rows.push({ vague: wave, n: s.length, dMin: +Math.min(...s.map(dist)).toFixed(1), dMax: +Math.max(...s.map(dist)).toFixed(1), valide: good, echecsChemin: fails.length, avance: moved });
  }
  const dAll = rows.flatMap((r) => [r.dMin, r.dMax]);
  check('vagues 1 a 12 : 5 unites chacune, toutes sur des cases jamais explorees (marge 2 comprise) et hors vision ; elles marchent vers le camp sans echec de chemin',
    ok, { distanceMin: Math.min(...dAll), distanceMax: Math.max(...dAll), vagues: rows.map((r) => `${r.vague}:${r.dMin}-${r.dMax}${r.valide && r.avance && !r.echecsChemin ? '' : '!'}`) });
  check('effet sur la distance : apparition a plus de 27 cases du centre du camp (22 avant), au plus pres possible du disque explore',
    Math.min(...dAll) > INITIAL_EXPLORED_RADIUS + WAVE_SPAWN_UNEXPLORED_MARGIN && Math.min(...dAll) < 36, { min: Math.min(...dAll), max: Math.max(...dAll) });
}

// ---- 3. Controle au tick reel : le joueur explore la zone du groupe suivant entre deux groupes.
{
  const { w, hero } = setup();
  const p = plan(1, [4, 4], true, 90);
  const g1 = w.startEnemyReinforcements(p);
  const t1 = w.tick;
  const c1 = { x: g1.reduce((a: number, s: any) => a + s.x, 0) / g1.length, z: g1.reduce((a: number, s: any) => a + s.z, 0) / g1.length };
  spawnAll(w, g1).forEach((u: any) => { u.stats = { ...u.stats, damage: 0, moveSpeed: 0 }; });
  // Le Heros (invulnerable pour l'essai) est porte a 6 cases de l'endroit ou le groupe 1 est apparu : la zone est
  // maintenant visible et exploree.
  hero.x = hero.prevX = c1.x; hero.z = hero.prevZ = c1.z + 6; hero.stats = { ...hero.stats, maxHp: 1e9 }; hero.hp = 1e9;
  let g2: any[] = []; let t2 = -1; let checkedAtSpawn = false;
  for (let i = 0; i < 200 && g2.length === 0; i++) {
    w.step(DT);
    if (w.enemyReinforcementSpawns.length > 0) { g2 = w.enemyReinforcementSpawns.map((s: any) => ({ ...s })); t2 = w.tick - 1; checkedAtSpawn = allValid(w, g2); }
  }
  const explored1 = g1.every((s: any) => w.exploration.isExplored(s.x, s.z));
  const far = Math.min(...g2.map((s: any) => Math.hypot(s.x - hero.x, s.z - hero.z)));
  check('exploration entre deux groupes : la zone du groupe 1 est exploree par le Heros ; le groupe 2, controle au tick de son apparition, apparait ailleurs, sur des cases jamais explorees et hors vision ; cadence inchangee (90 pas)',
    explored1 && g2.length === 4 && checkedAtSpawn && far > hero.hero.visionRadius + WAVE_SPAWN_UNEXPLORED_MARGIN && t2 - t1 === 90, { g1: c1, g2: g2.map((s: any) => [s.x, s.z]), distanceAuHeros: +far.toFixed(1), visionHeros: hero.hero.visionRadius, pas: t2 - t1 });
}

// ---- 4. Aucune case noire accessible : rien n'apparait, la vague reste en attente ; recherche bornee.
{
  const { w } = setup();
  w.exploreDisc(0, 0, 10000);
  const s0 = w.startEnemyReinforcements(plan(3, [5, 3], true));
  let spawned = s0.length; let worstMs = 0;
  for (let i = 0; i < 150; i++) { const t = performance.now(); w.step(DT); worstMs = Math.max(worstMs, performance.now() - t); spawned += w.enemyReinforcementSpawns.length; }
  check('carte entierement exploree : aucun ennemi cree, groupe 1 signale bloque, 2 groupes toujours en attente (vague ni terminee ni gagnee) ; pas de simulation < 50 ms',
    spawned === 0 && w.blockedReinforcementGroup === 0 && w.pendingEnemyGroups() === 2 && !w.allEnemyGroupsSpawned() && worstMs < 50, { spawned, bloque: w.blockedReinforcementGroup, enAttente: w.pendingEnemyGroups(), pirePasMs: +worstMs.toFixed(1) });
}

// ---- 5. Zones candidates : bornees, ordonnees par distance, toutes dans la carte.
{
  const zones = waveSpawnZones(1, C, HALF_W, HALF_H);
  const d = zones.map(dist);
  const sorted = d.every((v: number, i: number) => i === 0 || v >= d[i - 1] - 4);
  check('zones candidates : liste bornee, de la plus proche (anneau de 22) a la plus lointaine, centres dans la carte',
    zones.length > 12 && zones.length < 2000 && sorted && Math.abs(d[0] - ENEMY_SPAWN_RING_RADIUS) < 1.5 && zones.every((s: any) => Math.abs(s.x) <= HALF_W && Math.abs(s.z) <= HALF_H), { zones: zones.length, premiere: +d[0].toFixed(1), derniere: +d[d.length - 1].toFixed(1), carte: [MAP.width, MAP.height] });
}

// ---- 6. Determinisme.
{
  const run = () => { const { w } = setup(11); const all: any[] = [...w.startEnemyReinforcements(plan(2, [5, 5], true, 60))]; spawnAll(w, all); for (let i = 0; i < 100; i++) { w.step(DT); all.push(...w.enemyReinforcementSpawns); } return JSON.stringify(all); };
  check('determinisme : deux executions donnent les memes apparitions', run() === run());
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
