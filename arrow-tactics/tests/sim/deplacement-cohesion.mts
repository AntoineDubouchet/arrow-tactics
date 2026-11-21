// Tests cibles SANS NAVIGATEUR des ordres de deplacement successifs et de la cohesion souple des deplacements
// communs (2026-11-19, KI-82). Il verifie :
//  - ordres repetes (graine 12345 x20, groupe de 20 puis unite seule, sortie du village par une porte) : apres le
//    depart, plus aucun pas ou une unite attend sur place faute de chemin, que l'ordre soit redonne toutes les 0,5 s
//    ou toutes les 0,1 s, vers le meme point ou un point voisin ; une unite seule sous des clics toutes les 0,1 s
//    garde sa vitesse (avant : 39 % de sa vitesse, 150 a 650 arrets de 33 a 200 ms par essai) ; au plus
//    MAX_PATH_SEARCHES_PER_STEP recherches par pas ;
//  - route provisoire toujours praticable : une porte verrouillee pendant des ordres repetes n'est jamais franchie ;
//  - cohesion (carte plate) : numero de groupe commun, absent pour une unite seule ; allure commune = vitesse de la
//    plus lente, personne au-dessus de sa vitesse propre ; arrivees groupees (unites commandees une a une : ecart de
//    plusieurs secondes) ; l'unite lente garde exactement sa vitesse ;
//  - retardataire : le groupe ralentit sans jamais s'arreter (au moins GROUP_COHESION_MIN_FACTOR x l'allure commune),
//    le trou se referme ; unite reellement immobilisee : elle n'est plus attendue apres GROUP_COHESION_STALL_SECONDS,
//    les autres arrivent sans retard notable ;
//  - sortie du groupe : autre ordre, mort, unite restee seule : l'allure des autres n'est plus contrainte ;
//  - allure sans a-coup (au plus GROUP_COHESION_ACCEL par seconde) ; determinisme.
// Usage : node --import ../ts-register.mjs deplacement-cohesion.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { generateSurvivalMap } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const { expandMapCamps } = await import(SRC + 'data/campLayout.ts');
const SB = await import(SRC + 'config/startingBase.ts');
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding, buildingFootprintTiles } = await import(SRC + 'data/buildings.ts');
const { computeBallistaObstacle } = await import(SRC + 'config/mapDef.ts');
const PF = await import(SRC + 'sim/pathfinding.ts');
const GEO = await import(SRC + 'sim/geometry.ts');
const W = await import(SRC + 'core/wallLine.ts');
const { navigationState } = await import(SRC + 'sim/systems/movement.ts');
const C = await import(SRC + 'config/constants.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1200) : ''}`); };
const r2 = (x: number) => +x.toFixed(2);

// ---- 1. Ordres repetes pendant la sortie du village (monde x20).
{
  const map = SB.expandStartingBase(expandMapCamps(generateSurvivalMap(12345, { area: 20 })));
  const w = new World(12345);
  w.setMap(map);
  const L = SB.startingBaseLayoutOf(map)!;
  w.spawnBuilding(getBuilding('ballista'), 'player', L.ballista.x, L.ballista.z, computeBallistaObstacle(L.ballista));
  for (const b of L.buildings) { const { tilesX, tilesZ } = buildingFootprintTiles(b.buildingId); w.spawnBuilding(getBuilding(b.buildingId), 'player', b.x, b.z, { kind: 'building', x: b.x, z: b.z, tilesX, tilesZ }); }
  for (const line of L.walls) w.spawnWallLine('player', line.type, line, { gates: line.gates, openGates: line.openGates });
  for (let i = 0; i < 3; i++) w.step(DT);
  const obs = () => GEO.obstaclesForUnit(w.obstacles, { team: 'player' }, false);
  const forest = { x: -12.5, z: -68.5 };
  const kinds = [...Array(8).fill('fantassin'), ...Array(6).fill('archer'), ...Array(3).fill('piquier'), ...Array(3).fill('sentinel')];
  const spot = (i: number) => ({ x: L.hero.x - 3 + (i % 5) * 1.3, z: L.hero.z + 2 + Math.floor(i / 5) * 1.3 });
  const units = kinds.map((k, i) => { const s = spot(i); const u = w.spawn(k, 'player', s.x, s.z); u.stats.aggroRange = 0; u.order = { type: 'guard' }; return u; });
  const reset = (active: any[]) => {
    units.forEach((u, i) => { const s = active.includes(u) ? spot(i) : { x: 150 + i * 2, z: 150 }; u.x = s.x; u.z = s.z; u.prevX = s.x; u.prevZ = s.z; });
    w.issueCommand({ kind: 'stop', entityIds: units.map((u) => u.id) });
    for (let i = 0; i < 30; i++) w.step(DT);
  };
  /** Ordre redonne toutes les `period` secondes pendant 7,5 s ; mesures de 0,5 s a 9 s. */
  const run = (active: any[], period: number, jitter: boolean) => {
    reset(active);
    const ids = active.map((u) => u.id);
    const every = Math.round(period / DT);
    let orders = 0, waitSteps = 0, dist = 0, ideal = 0, maxSearches = 0, failed = 0;
    for (let step = 0; step < 9 / DT; step++) {
      if (step % every === 0 && step * DT <= 7.5) {
        const k = orders++;
        w.issueCommand({ kind: 'move', entityIds: ids, x: forest.x + (jitter ? [0, 1.5, -1, 0.5, -1.5, 1][k % 6]! : 0), z: forest.z + (jitter ? [0, -1, 1.5, -1.5, 0.5, 1][k % 6]! : 0) });
      }
      const before = active.map((u) => ({ x: u.x, z: u.z }));
      const s0 = PF.pathSearchStats.searches;
      w.step(DT);
      maxSearches = Math.max(maxSearches, PF.pathSearchStats.searches - s0);
      for (const ev of w.orderEvents) if (ev.outcome === 'failed' && ids.includes(ev.entityId)) failed++;
      if (step * DT < 0.5) continue;
      const o = obs();
      active.forEach((u, i) => {
        if (u.order.type !== 'move') return;
        const d = Math.hypot(u.x - before[i]!.x, u.z - before[i]!.z);
        dist += d; ideal += u.stats.moveSpeed * DT;
        // Arret faute de chemin : sur place, ligne droite bloquee, aucun chemin en cache.
        if (d < 0.2 * u.stats.moveSpeed * DT && u.path === null && GEO.findBlockingObstacle(u.x, u.z, u.order.x, u.order.z, o) !== null) waitSteps++;
      });
    }
    return { orders, waitSteps, pace: r2(dist / ideal), maxSearches, failed };
  };
  const group = [run(units, 0.5, false), run(units, 0.5, true), run(units, 0.1, false), run(units, 0.1, true)];
  check('ordres repetes, groupe de 20 a la sortie du village (toutes les 0,5 s puis 0,1 s, meme point puis points voisins) : aucun pas d attente faute de chemin apres le depart, aucun ordre abandonne',
    group.every((g) => g.waitSteps === 0 && g.failed === 0), group);
  check(`ordres repetes : au plus ${C.MAX_PATH_SEARCHES_PER_STEP} recherches par pas`, group.every((g) => g.maxSearches <= C.MAX_PATH_SEARCHES_PER_STEP), group.map((g) => g.maxSearches));
  const one = [units[0]!];
  const single = [run(one, 0.1, false), run(one, 0.1, true), run(one, 0.5, true)];
  check('ordres repetes, unite seule (toutes les 0,1 s) : aucun pas d attente, elle garde au moins 95 % de sa vitesse (avant : 39 %)',
    single.every((g) => g.waitSteps === 0 && g.pace >= 0.95 && g.failed === 0), single);
}

// ---- 2. Route provisoire : jamais a travers une porte verrouillee.
{
  const rad = (d: number) => (d * Math.PI) / 180;
  const pts = [0, 1, 2, 3].map((i) => ({ x: 6 * Math.cos(rad(45 + i * 90)), z: 6 * Math.sin(rad(45 + i * 90)) }));
  const inside = (x: number, z: number) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i]!, b = pts[j]!; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; };
  const w = new World(5);
  w.setMap({ name: 'test', version: 1, width: 56, height: 56, obstacles: [], playerUnits: [], enemyUnits: [] });
  const pieces = pts.flatMap((p, i) => { const q = pts[(i + 1) % 4]!; return w.spawnWallLine('player', 'palisade', { ax: p.x, az: p.z, bx: q.x, bz: q.z }); });
  const east = pieces.slice().sort((a: any, b: any) => (b.x - a.x) || (Math.abs(a.z) - Math.abs(b.z)))[0];
  const gate = w.replaceWallSegmentWithGate(east.id)!;
  gate.construction = null; gate.hp = gate.stats.maxHp;
  w.step(DT);
  for (const p of [...pieces.filter((p: any) => p !== east), gate]) { p.stats.maxHp = 1e9; p.hp = 1e9; }
  const us = [[-2.5, -1], [-2.5, 1], [-3.5, 0], [-1.5, 0]].map(([x, z]) => w.spawn('fantassin', 'player', x!, z!));
  const ids = us.map((u: any) => u.id);
  let locked = false, crossed = false, outAfterLock = 0, carried = 0;
  const outBefore = new Set<number>();
  for (let step = 0; step < 8 / DT; step++) {
    if (step % 3 === 0) w.issueCommand({ kind: 'move', entityIds: ids, x: 14 + (step % 2), z: 0 });
    // Verrou des que la premiere unite approche de la porte, trajets deja calcules a travers elle.
    if (!locked && us.some((u: any) => W.distanceToSegment(u.x, u.z, gate.wall) < 2.2)) { locked = w.setDoorLocked(gate.id, true, 'player'); for (const u of us) if (!inside(u.x, u.z)) outBefore.add(u.id); }
    w.step(DT);
    for (const u of us) {
      if (u.routeCarry) carried++;
      if (!locked || outBefore.has(u.id)) continue;
      if (!inside(u.x, u.z)) outAfterLock++;
      if (W.distanceToSegment(u.x, u.z, gate.wall) < gate.footprintObstacle.line.halfWidth - 1e-3) crossed = true;
    }
  }
  check('porte verrouillee pendant des ordres repetes (toutes les 0,1 s) : la route provisoire de l ordre precedent n est jamais suivie a travers elle, aucune unite ne sort',
    locked && carried > 0 && !crossed && outAfterLock === 0 && outBefore.size === 0, { locked, carried, crossed, outAfterLock, dehorsAvant: outBefore.size });
  w.setDoorLocked(gate.id, false, 'player');
  w.issueCommand({ kind: 'move', entityIds: ids, x: 14, z: 0 });
  for (let i = 0; i < 12 / DT; i++) w.step(DT);
  check('retour en mode automatique : le groupe sort par la porte', us.every((u: any) => !inside(u.x, u.z)), us.map((u: any) => [r2(u.x), r2(u.z), u.order.type]));
}

// ---- 3 a 6. Cohesion sur carte plate : 2 Fantassins, 2 Archers, 1 Sentinelle, 90 cases de trajet.
const KINDS = ['fantassin', 'fantassin', 'archer', 'archer', 'sentinel'];
function flat() {
  const w = new World(11);
  w.setMap({ name: 'test', version: 1, width: 140, height: 40, obstacles: [], playerUnits: [], enemyUnits: [] });
  // La Sentinelle ferme la marche, seule au dernier rang : immobilisee, elle ne gene le passage de personne.
  const SPOTS = [[-47.6, -0.6], [-47.6, 0.6], [-48.8, -0.6], [-48.8, 0.6], [-50, 0]];
  const us = KINDS.map((k, i) => { const u = w.spawn(k, 'player', SPOTS[i]![0]!, SPOTS[i]![1]!); u.stats.aggroRange = 0; u.order = { type: 'guard' }; return u; });
  w.step(DT);
  return { w, us, ids: us.map((u: any) => u.id), goal: { x: 40, z: 0 } };
}
const pace = (u: any): number | null => navigationState(u).pace;
const remaining = (u: any) => (u.order.type === 'move' ? Math.hypot(u.order.x - u.x, u.order.z - u.z) : 0);
/** Avance jusqu'a l'arrivee de tous (ou `max` s) ; `each(t)` apres chaque pas. Renvoie les instants d'arrivee. */
function travel(w: any, us: any[], max: number, each?: (t: number) => void, t0 = 0): number[] {
  const arr = us.map(() => -1);
  for (let t = t0; t < max; t += DT) {
    w.step(DT);
    each?.(t + DT);
    us.forEach((u, i) => { if (arr[i]! < 0 && (!u.alive || u.order.type !== 'move')) arr[i] = t + DT; });
    if (arr.every((a) => a >= 0)) break;
  }
  return arr;
}
const SLOW = 2.31, MID = 2.8, FAST = 3.08;

{
  // Reference : chaque unite commandee SEULE vers le meme point.
  const solo = flat();
  for (const id of solo.ids) solo.w.issueCommand({ kind: 'move', entityIds: [id], x: solo.goal.x, z: solo.goal.z });
  solo.w.step(DT);
  const soloGroups = solo.us.map((u: any) => u.order.group);
  const soloPaces = solo.us.map(pace);
  const soloArr = travel(solo.w, solo.us, 80, undefined, DT);

  const g = flat();
  g.w.issueCommand({ kind: 'move', entityIds: g.ids, x: g.goal.x, z: g.goal.z });
  g.w.step(DT);
  const groups = g.us.map((u: any) => u.order.group);
  const speeds = g.us.map((u: any) => r2(u.stats.moveSpeed));
  let over = 0, offPace = 0, spreadMax = 0, jump = 0, slowMaxStep = 0;
  const spread0 = Math.max(...g.us.map(remaining)) - Math.min(...g.us.map(remaining));
  let prev = g.us.map(pace);
  const walked = g.us.map(() => 0), time = g.us.map(() => 0);
  const arr = travel(g.w, g.us, 80, (t) => {
    const moving = g.us.filter((u: any) => u.order.type === 'move');
    g.us.forEach((u: any, i: number) => {
      const p = pace(u);
      if (u.order.type !== 'move') return;
      walked[i]! += Math.hypot(u.x - u.prevX, u.z - u.prevZ); time[i]! += DT;
      if (i === 4) slowMaxStep = Math.max(slowMaxStep, Math.hypot(u.x - u.prevX, u.z - u.prevZ) / DT);
      if (p !== null && p > u.stats.moveSpeed + 1e-9) over++;
      // Tant que les cinq voyagent ensemble : allure commune exacte (colonne sans trou).
      if (moving.length === 5 && t > 0.5 && (p === null || Math.abs(p - SLOW) > 1e-6)) offPace++;
      if (p !== null && prev[i] !== null && Math.abs(p - prev[i]!) > C.GROUP_COHESION_ACCEL * DT + 1e-9) jump++;
    });
    prev = g.us.map(pace);
    if (moving.length === 5) spreadMax = Math.max(spreadMax, Math.max(...moving.map(remaining)) - Math.min(...moving.map(remaining)));
  }, DT);
  const mean = walked.map((d, i) => r2(d / time[i]!));
  check('commande de groupe : meme numero de deplacement commun pour les cinq unites ; commande d une unite seule : aucun numero, aucune allure imposee',
    groups.every((x: any) => x !== undefined && x === groups[0]) && soloGroups.every((x: any) => x === undefined) && soloPaces.every((p: any) => p === null), { groups, soloGroups });
  check(`allure commune : celle de la Sentinelle (${SLOW} cases/s) pour toutes tant que les cinq voyagent ensemble, jamais au-dessus de la vitesse propre, sans a-coup`,
    speeds.join() === [FAST, FAST, MID, MID, SLOW].join() && offPace === 0 && over === 0 && jump === 0, { speeds, offPace, over, jump, vitessesMoyennes: mean });
  const gap = Math.max(...arr) - Math.min(...arr), soloGap = Math.max(...soloArr) - Math.min(...soloArr);
  check('le groupe reste groupe : ecart de route entre la premiere et la derniere jamais plus grand qu au depart (+1 case), arrivees en moins de 2 s ; commandees une a une : plus de 8 s d ecart',
    spreadMax <= spread0 + 1 && gap <= 2 && soloGap >= 8, { spread0: r2(spread0), spreadMax: r2(spreadMax), ecartArriveesS: r2(gap), ecartSeulesS: r2(soloGap) });
  check('unite lente : en groupe, jamais un pas au-dessus de sa vitesse propre, et sa vitesse moyenne reste la sienne (a 1 % pres) : ni acceleree, ni freinee', slowMaxStep <= SLOW * 1.001 && Math.abs(mean[4]! - SLOW) <= SLOW * 0.01, { pasLePlusRapide: r2(slowMaxStep), moyenne: mean[4], vitessePropre: SLOW });

  // Determinisme : meme scenario, memes positions a chaque pas.
  const again = flat();
  again.w.issueCommand({ kind: 'move', entityIds: again.ids, x: again.goal.x, z: again.goal.z });
  const ref = flat();
  ref.w.issueCommand({ kind: 'move', entityIds: ref.ids, x: ref.goal.x, z: ref.goal.z });
  let same = true;
  for (let i = 0; i < 600; i++) { again.w.step(DT); ref.w.step(DT); if (JSON.stringify(again.us.map((u: any) => [u.x, u.z])) !== JSON.stringify(ref.us.map((u: any) => [u.x, u.z]))) same = false; }
  check('determinisme : deux executions identiques pas a pas (600 pas)', same);
}

// ---- 4. Retardataire : Sentinelle immobilisee 4 s, puis relachee.
{
  const g = flat();
  g.w.issueCommand({ kind: 'move', entityIds: g.ids, x: g.goal.x, z: g.goal.z });
  const slow = g.us[4]!, others = g.us.slice(0, 4);
  let minPace = Infinity, minSpeed = Infinity, holeMax = 0, holeAtEnd = -1, waited = false, jump = 0, freed = false;
  let prev = g.us.map(pace);
  const hole = () => remaining(slow) - Math.max(...others.filter((u: any) => u.order.type === 'move').map(remaining));
  const arr = travel(g.w, g.us, 90, (t) => {
    if (Math.abs(t - 2) < DT / 2) slow.rootTimer = 4;
    const moving = others.filter((u: any) => u.order.type === 'move');
    if (moving.length === 4 && t > 1) {
      for (const u of moving) { const p = pace(u); if (p !== null) minPace = Math.min(minPace, p); minSpeed = Math.min(minSpeed, Math.hypot(u.x - u.prevX, u.z - u.prevZ) / DT); }
      const h = hole();
      holeMax = Math.max(holeMax, h);
      if (t > 6.5) holeAtEnd = h;
      if (t > 2.2 && t < 5 && moving.every((u: any) => (pace(u) ?? 9) < SLOW - 0.2)) waited = true;
      // Immobilisee depuis plus de STALL_SECONDS : les autres ne sont plus tenus a son allure.
      if (t > 2 + C.GROUP_COHESION_STALL_SECONDS + 0.6 && t < 6 && moving.every((u: any) => (pace(u) ?? 0) > SLOW + 0.2)) freed = true;
    }
    g.us.forEach((u: any, i: number) => { const p = pace(u); if (p !== null && prev[i] !== null && Math.abs(p - prev[i]!) > C.GROUP_COHESION_ACCEL * DT + 1e-9) jump++; });
    prev = g.us.map(pace);
  });
  const floor = C.GROUP_COHESION_MIN_FACTOR * SLOW;
  check(`retardataire (Sentinelle immobilisee 4 s) : les autres ralentissent ensemble sans jamais s arreter (allure >= ${r2(floor)} cases/s), puis ne l attendent plus apres ${C.GROUP_COHESION_STALL_SECONDS} s d immobilite`,
    waited && freed && minPace >= floor - 1e-6 && minSpeed > 0.5 * floor, { waited, freed, minPace: r2(minPace), minSpeed: r2(minSpeed) });
  check(`retardataire relachee a moins de ${C.GROUP_COHESION_LEASH} cases : le groupe l attend, le trou se referme (moins de ${C.GROUP_COHESION_GAP_MIN + 1} cases avant l arrivee), arrivees en moins de 3 s, allure sans a-coup`,
    holeMax > C.GROUP_COHESION_GAP_MIN + 3 && holeMax < C.GROUP_COHESION_LEASH && holeAtEnd >= 0 && holeAtEnd <= C.GROUP_COHESION_GAP_MIN + 1 && Math.max(...arr) - Math.min(...arr) <= 3 && jump === 0,
    { trouMax: r2(holeMax), trouFinal: r2(holeAtEnd), ecartArriveesS: r2(Math.max(...arr) - Math.min(...arr)), jump });
}

// ---- 5. Unite reellement coincee : le groupe ne l'attend pas indefiniment.
{
  const ref = flat();
  ref.w.issueCommand({ kind: 'move', entityIds: ref.ids, x: ref.goal.x, z: ref.goal.z });
  const refArr = travel(ref.w, ref.us, 90);
  const g = flat();
  g.w.issueCommand({ kind: 'move', entityIds: g.ids, x: g.goal.x, z: g.goal.z });
  const slow = g.us[4]!, others = g.us.slice(0, 4);
  let after: (number | null)[] = [];
  const arr = travel(g.w, others, 90, (t) => {
    if (Math.abs(t - 2) < DT / 2) slow.rootTimer = 120;
    if (Math.abs(t - 8) < DT / 2) after = others.map(pace);
  });
  const last = Math.max(...arr), refLast = Math.max(...refArr.slice(0, 4));
  check(`unite coincee pour de bon : apres ${C.GROUP_COHESION_STALL_SECONDS} s sans progres elle ne compte plus (allure des autres = vitesse de l Archer, ${MID}), les autres arrivent sans retard (au plus 3 s de plus que le groupe complet)`,
    after.every((p) => p !== null && Math.abs(p - MID) < 1e-6) && last <= refLast + 3 && slow.order.type === 'move', { allures: after, derniere: r2(last), reference: r2(refLast), ordreDeLaCoincee: slow.order.type });
}

// ---- 6. Sortie du groupe : autre ordre, mort, unite restee seule.
{
  const g = flat();
  g.w.issueCommand({ kind: 'move', entityIds: g.ids, x: g.goal.x, z: g.goal.z });
  const [f1, f2, a1, a2, s] = g.us;
  const run = (seconds: number) => { for (let i = 0; i < Math.round(seconds / DT); i++) g.w.step(DT); };
  run(3);
  const together = g.us.map(pace);
  g.w.issueCommand({ kind: 'stop', entityIds: [s!.id] });
  run(1);
  const afterStop = [f1, f2, a1, a2].map(pace);
  a1!.hp = 0; a1!.alive = false; a2!.hp = 0; a2!.alive = false;
  run(1);
  const afterDeath = [f1, f2].map(pace);
  g.w.issueCommand({ kind: 'move', entityIds: [f2!.id], x: -40, z: 10 });
  run(0.5);
  const alone = [pace(f1), pace(f2)];
  check('sortie du groupe : la Sentinelle recoit un autre ordre -> allure des autres = Archer ; les Archers meurent -> allure = Fantassin ; un Fantassin recoit un ordre seul -> plus aucune allure imposee aux deux',
    together.every((p) => p !== null && Math.abs(p - SLOW) < 1e-6) && afterStop.every((p) => p !== null && Math.abs(p - MID) < 1e-6) && afterDeath.every((p) => p !== null && Math.abs(p - FAST) < 1e-6) && alone.every((p) => p === null) && f1!.order.type === 'move',
    { together, afterStop, afterDeath, alone });
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
