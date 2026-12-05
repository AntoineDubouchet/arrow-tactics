// Tests cibles SANS NAVIGATEUR du tir de la Tour en salve etalee et non guide (2026-12-04, demande d'Antoine : « la tour
// est actuellement trop forte » ; choix d'Antoine : salve suivante pas avant la fin, visee anticipee + dispersion
// 0,6 case, 30 cases/s +-15 %) :
//  - une fleche toutes les 0,3 s en moyenne dans une salve (0,2 a 0,4 s) ; la salve suivante part apres la derniere
//    fleche de la precedente et au moins une recharge apres sa 1re fleche ;
//  - chaque fleche a 75 % des degats de la precedente ;
//  - vitesse de chaque fleche entre 25,5 et 34,5 cases/s ;
//  - tir non guide : point d'arrivee fixe au tir, a 0,6 case au plus de la position anticipee ; la fleche touche
//    l'ennemi qui couvre ce point (meme un autre que la cible visee), sinon impact « rate » (hit false, point
//    d'arrivee donne) sans degats ; taux de touche sur une cible seule proche de (rayon / 0,6)^2, immobile ou en
//    marche droite ; une cible morte en vol n'est pas touchee ;
//  - Tour detruite en pleine salve : plus aucune fleche ; deterministe a graine egale.
// Usage : node tests/run-sim.mjs tour-salve (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding } = await import(SRC + 'data/buildings.ts');
const { effectiveBuildingAttack } = await import(SRC + 'run/buildingUpgradeEffects.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
// Plateau plat et vide de 64 cases (DEFAULT_MAP borne les positions a +-9 cases, trop court pour la portee de 25).
const flatMap = (size = 64) => ({ name: 'test', version: 1, width: size, height: size, obstacles: [], playerUnits: [], enemyUnits: [] });
const mk = (seed = 3) => { const w = new World(seed); w.setMap(flatMap() as any); return w; };
const dummy = (w: any, team: string, x: number, z: number) => { const f = w.spawn('fantassin', team, x, z); f.stats.damage = 0; f.stats.moveSpeed = team === 'enemy' ? 0 : f.stats.moveSpeed; f.stats.maxHp = 1e9; f.hp = 1e9; return f; };
const T = getBuilding('tower').attack!;
const N10 = effectiveBuildingAttack('tower', 9)!;

/** Fait tourner `steps` pas et releve chaque fleche : pas du tir, projectile (copie), impact. */
function run(w: any, towerId: number, steps: number, each?: (w: any, i: number) => void) {
  const shots = new Map<number, any>();
  for (let i = 0; i < steps; i++) {
    w.step(DT);
    for (const ev of w.buildingAttackEvents) {
      if (ev.attackerId !== towerId) continue;
      if (ev.kind === 'fired') {
        const p = w.buildingProjectiles.find((q: any) => q.id === ev.projectileId);
        const t = w.getById(ev.targetId);
        shots.set(ev.projectileId, { step: i, target: ev.targetId, p: { ...p }, targetAtFire: { x: t.x, z: t.z } });
      } else {
        const s = shots.get(ev.projectileId);
        const visee = w.getById(s.target);
        s.impact = { ...ev, step: i, targetAtImpact: { x: visee.x, z: visee.z } };
      }
    }
    each?.(w, i);
  }
  return [...shots.values()];
}
/** Salves : une nouvelle commence a chaque fleche a pleins degats. */
const volleysOf = (shots: any[], full: number) => { const v: any[][] = []; for (const s of shots) { if (s.p.damage === full) v.push([]); v[v.length - 1]!.push(s); } return v; };

// ---- 1. Salve etalee, degats degressifs, cadence, vitesse.
{
  const w = mk();
  const tower = w.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5, undefined, undefined, undefined, N10);
  dummy(w, 'enemy', 10.5, 0.5);
  const shots = run(w, tower.id, 30 * 12);
  const volleys = volleysOf(shots, N10.damage);
  const complete = volleys.filter((v) => v.length === 10);
  const gaps = complete.flatMap((v) => v.slice(1).map((s, k) => (s.step - v[k]!.step) * DT));
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  check('salve N10 : 10 fleches, une toutes les 0,2 a 0,4 s (au pas pres), 0,3 s en moyenne',
    complete.length >= 3 && gaps.every((g) => g >= 0.2 - DT - 1e-9 && g <= 0.4 + DT + 1e-9) && Math.abs(mean - 0.3) < 0.04,
    { salves: volleys.map((v) => v.length), ecartMin: Math.min(...gaps), ecartMax: Math.max(...gaps), moyenne: mean });
  const want = Array.from({ length: 10 }, (_, k) => Math.round(N10.damage * Math.pow(0.75, k)));
  check('degats : chaque fleche a 75 % de la precedente (43,5 ; 32,6 ; 24,5 ... 3,3 au N10)', complete.every((v) => JSON.stringify(v.map((s) => s.p.damage)) === JSON.stringify(want)), { want, got: complete[0]?.map((s) => s.p.damage) });
  const chain = volleys.slice(1).map((v, i) => ({ apresDerniere: v[0]!.step - volleys[i]![volleys[i]!.length - 1]!.step, depuisPremiere: (v[0]!.step - volleys[i]![0]!.step) * DT }));
  check('salve suivante : apres la derniere fleche de la precedente (pas suivant au plus tot) et au moins une recharge (1,72 s) apres sa 1re',
    chain.length >= 3 && chain.every((c) => c.apresDerniere >= 1 && c.depuisPremiere >= N10.cooldownSeconds - 1e-9), chain);
  const speeds = shots.map((s) => Math.hypot(s.p.aimX - s.p.fromX, s.p.aimZ - s.p.fromZ) / s.p.duration);
  check('vitesse : de 25,5 a 34,5 cases/s, variable d’une fleche a l’autre (30 +-15 %)',
    speeds.every((v) => v >= 25.5 - 1e-6 && v <= 34.5 + 1e-6) && Math.min(...speeds) < 27.5 && Math.max(...speeds) > 32.5,
    { min: Math.min(...speeds), max: Math.max(...speeds) });
  check('reglages de la Tour : 30 cases/s +-15 %, 0,3 s +-0,1, 75 %, dispersion 0,6 case',
    T.projectileSpeed === 30 && T.projectileSpeedJitter === 0.15 && T.volleyShotDelaySeconds === 0.3 && T.volleyShotDelayJitterSeconds === 0.1 && T.volleyDamageFactor === 0.75 && T.aimSpreadTiles === 0.6);
}

// ---- 2. Tir non guide sur une cible immobile : point fixe, touches, rates, degats.
{
  const w = mk();
  const tower = w.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5, undefined, undefined, undefined, { damage: 100, cooldownSeconds: 2.5, arrows: 10 });
  const foe = dummy(w, 'enemy', 12.5, 0.5);
  const hp0 = foe.hp;
  const shots = run(w, tower.id, 30 * 90).filter((s) => s.impact);
  const hits = shots.filter((s) => s.impact.hit), misses = shots.filter((s) => !s.impact.hit);
  const rate = hits.length / shots.length, expected = Math.pow(foe.stats.radius / 0.6, 2);
  const offsets = shots.map((s) => Math.hypot(s.p.aimX - s.targetAtFire.x, s.p.aimZ - s.targetAtFire.z));
  check('point d’arrivee fixe au tir, a 0,6 case au plus de la cible immobile', shots.every((s) => s.p.aimX !== undefined) && Math.max(...offsets) <= 0.6 + 1e-9, { max: Math.max(...offsets) });
  check(`taux de touche sur une cible seule immobile proche de (rayon ${foe.stats.radius} / 0,6)^2 = ${Math.round(expected * 100)} % (+-10 points)`, shots.length >= 300 && Math.abs(rate - expected) < 0.1, { fleches: shots.length, touches: hits.length, taux: rate });
  check('rate : impact hit false au point d’arrivee (texte « raté » du rendu), sans degats ; touche : degats de la fleche',
    misses.every((s) => s.impact.x === s.p.aimX && s.impact.z === s.p.aimZ) && hp0 - foe.hp === hits.reduce((a, s) => a + s.p.damage, 0) && hits.every((s) => Math.hypot(s.p.aimX - foe.x, s.p.aimZ - foe.z) <= foe.stats.radius + 1e-9),
    { pvPerdus: hp0 - foe.hp, sommeTouches: hits.reduce((a, s) => a + s.p.damage, 0) });
}

// ---- 3. La fleche touche ce qui se trouve au point d'arrivee ; cible morte en vol.
{
  const w = mk();
  const tower = w.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5, undefined, undefined, undefined, { damage: 100, cooldownSeconds: 1, arrows: 1 });
  const a = dummy(w, 'enemy', 10.5, 0.5);
  const b = dummy(w, 'enemy', 10.5, 1.4);
  const shots = run(w, tower.id, 30 * 120).filter((s) => s.impact);
  const onA = shots.filter((s) => s.target === a.id).length;
  const hitB = shots.filter((s) => s.impact.hit && s.impact.targetId === b.id).length;
  check('voisin touche : toutes les fleches visent A (le plus proche), certaines touchent B a 0,9 case, qui perd des PV', onA === shots.length && hitB > 0 && b.hp < b.stats.maxHp, { fleches: shots.length, surA: onA, touchesB: hitB });
  const w2 = mk();
  const t2 = w2.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5, undefined, undefined, undefined, { damage: 100, cooldownSeconds: 10, arrows: 1 });
  const c = dummy(w2, 'enemy', 15.5, 0.5);
  const dead = run(w2, t2.id, 30, (w, i) => { if (i === 0) { c.alive = false; c.hp = 0; } });
  check('cible morte en vol, personne au point d’arrivee : rate, sans degats', dead.length === 1 && dead[0].impact && dead[0].impact.hit === false, dead.map((s) => s.impact));
}

// ---- 4. Visee anticipee sur une cible en marche droite.
{
  const w = mk();
  // Tour ennemie, Fantassin du joueur en marche le long d'une ligne a 15 cases : la fleche met environ 0,5 s.
  const tower = w.spawnBuilding(getBuilding('tower'), 'enemy', 0.5, 0.5, undefined, undefined, undefined, { damage: 100, cooldownSeconds: 2.5, arrows: 10 });
  // Vision d'une Tour de rang eleve (+8 cases, portee 25 : vision - 1 depuis le 2026-12-05) : la cible reste a portee.
  w.setBuildingVisionBonus('enemy', 8);
  const walker = dummy(w, 'player', -14.5, 15.5);
  w.issueCommand({ kind: 'move', entityIds: [walker.id], x: 15.5, z: 15.5 });
  const shots = run(w, tower.id, 30 * 13).filter((s) => s.impact);
  const err = shots.map((s) => Math.hypot(s.p.aimX - s.impact.targetAtImpact.x, s.p.aimZ - s.impact.targetAtImpact.z));
  const naive = shots.map((s) => Math.hypot(s.targetAtFire.x - s.impact.targetAtImpact.x, s.targetAtFire.z - s.impact.targetAtImpact.z));
  const m = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const rate = shots.filter((s) => s.impact.hit).length / shots.length;
  check('anticipee : point d’arrivee a 0,4 case en moyenne de la cible a l’arrivee (dispersion seule), contre plus de 0,9 case pour un tir sur sa position au depart',
    shots.length >= 30 && m(err) < 0.5 && m(naive) > 0.9, { fleches: shots.length, ecartAnticipe: m(err), ecartSansAnticiper: m(naive), taux: rate, arrivee: { x: walker.x, z: walker.z } });
}

// ---- 4 bis. Camps neutres (2026-12-05) : un garde AU CALME n'est ni vise ni touche ; reveille, il redevient une cible.
{
  const w = mk();
  const tower = w.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5, undefined, undefined, undefined, { damage: 100, cooldownSeconds: 1, arrows: 1 });
  const g = dummy(w, 'enemy', 10.5, 0.5);
  g.campGuard = { campId: 1, postX: g.x, postZ: g.z, returning: false, lastHp: g.hp, calm: true };
  const calme = run(w, tower.id, 90);
  g.campGuard.calm = false;
  const reveille = run(w, tower.id, 90);
  check('garde de camp au calme : aucune fleche (comme les unites) ; reveille : vise', calme.length === 0 && tower.buildingAttack.targetId === g.id && reveille.length > 0, { calme: calme.length, reveille: reveille.length });
}

// ---- 5. Tour detruite en pleine salve ; determinisme.
{
  const w = mk();
  const tower = w.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5, undefined, undefined, undefined, N10);
  dummy(w, 'enemy', 8.5, 0.5);
  let fired = 0;
  const shots = run(w, tower.id, 30 * 4, (w) => { fired += w.buildingAttackEvents.filter((e: any) => e.kind === 'fired').length; if (fired >= 3 && tower.hp > 0) tower.hp = 0; });
  check('Tour detruite apres sa 3e fleche : plus aucune fleche, celles en vol arrivent', shots.length === 3 && shots.every((s) => s.impact), { fleches: shots.length, arrivees: shots.filter((s) => s.impact).length });
  const trace = (seed: number) => { const w = mk(seed); const t = w.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5, undefined, undefined, undefined, N10); dummy(w, 'enemy', 9.5, 0.5); dummy(w, 'enemy', 9.5, 2.5); return JSON.stringify(run(w, t.id, 30 * 8).map((s) => [s.step, s.p.aimX, s.p.aimZ, s.p.duration, s.impact?.hit, s.impact?.targetId])); };
  check('deterministe : meme graine, memes fleches et memes impacts ; autre graine, autres points', trace(5) === trace(5) && trace(5) !== trace(6));
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
