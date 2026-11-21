// Tests cibles SANS NAVIGATEUR du combat a distance (Mage, Archer) pres d'un obstacle (KI-87, 2026-11-20) :
// l'unite s'arrete seulement si elle peut legalement attaquer d'ou elle est, sinon elle rejoint un point de tir
// accessible, sinon elle echoue proprement (cible ecartee un moment, aucune manoeuvre sur place).
// On compte les attaques PRODUITES (coup, rate, esquive, Boule de feu lancee), jamais un etat « attaque ».
// Usage : node --import ../ts-register.mjs tir-repositionnement.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const P = await import(SRC + 'sim/pathfinding.ts');
const D = await import(SRC + 'sim/damage.ts');
const B = await import(SRC + 'data/buildings.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 700) : ''}`); };
const f = (n: number) => +n.toFixed(2);
const flat = (size = 56) => ({ name: 'test', version: 1, width: size, height: size, obstacles: [], playerUnits: [], enemyUnits: [] });
const world = (seed = 3, size = 56) => { const w = new World(seed); w.setMap(flat(size)); return w; };
const tough = (pieces: any[]) => { for (const p of pieces) { p.stats = { ...p.stats, maxHp: 1e9 }; p.hp = 1e9; } return pieces; };
/** Ennemi immobile, sans cible, tres resistant : une cible qui ne vient jamais au contact. */
const dummy = (w: any, x: number, z: number) => { const e = w.spawn('maraudeur', 'enemy', x, z); e.stats = { ...e.stats, moveSpeed: 0, aggroRange: 0, maxHp: 1e6 }; e.hp = 1e6; return e; };
const guard = (w: any, unit: string, x: number, z: number) => { const u = w.spawn(unit, 'player', x, z); u.order = { type: 'guard' }; return u; };
/** Enceinte carree (demi-cote 8), porte au milieu du cote est ; murs incassables par defaut. */
const H = 8;
const camp = (w: any, opts: { locked?: boolean; breakable?: boolean } = {}) => {
  const east = w.spawnWallLine('player', 'palisade', { ax: H, az: -H, bx: H, bz: H }, { gates: [3] });
  const walls = [...east, ...w.spawnWallLine('player', 'palisade', { ax: -H, az: -H, bx: H, bz: -H }), ...w.spawnWallLine('player', 'palisade', { ax: H, az: H, bx: -H, bz: H }), ...w.spawnWallLine('player', 'palisade', { ax: -H, az: H, bx: -H, bz: -H })];
  if (!opts.breakable) tough(walls);
  const gate = east[3];
  if (opts.locked) w.setDoorLocked(gate.id, true, 'player');
  return { gate, east, walls };
};
const inside = (e: any) => Math.abs(e.x) < H && Math.abs(e.z) < H;

interface Tally { attacks: number; blocked: number; first: number; moved: number; unsticks: number }
/** Avance `seconds` et compte, par unite suivie, les attaques produites, les tirs bloques, le trajet et les degagements. */
const run = (w: any, seconds: number, units: any[], each?: (t: number) => void): Map<number, Tally> => {
  const tally = new Map<number, Tally>(units.map((u) => [u.id, { attacks: 0, blocked: 0, first: -1, moved: 0, unsticks: 0 }]));
  const unst = new Map<number, number>(units.map((u) => [u.id, u.unstickTimer]));
  for (let i = 0; i < Math.round(seconds * 30); i++) {
    const before = units.map((u) => [u.x, u.z]);
    w.step(DT);
    for (const ev of w.combatEvents) { const s = tally.get(ev.attackerId); if (!s) continue; if (ev.result === 'blocked') s.blocked++; else if (ev.result === 'hit' || ev.result === 'miss' || ev.result === 'dodge') { s.attacks++; if (s.first < 0) s.first = (i + 1) * DT; } }
    for (const ev of w.abilityEvents) if (ev.type === 'blast-launch') { const s = tally.get(ev.entityId); if (s) { s.attacks++; if (s.first < 0) s.first = (i + 1) * DT; } }
    units.forEach((u, k) => { const s = tally.get(u.id)!; s.moved += Math.hypot(u.x - before[k]![0]!, u.z - before[k]![1]!); if (u.unstickTimer > 0 && unst.get(u.id)! <= 0) s.unsticks++; unst.set(u.id, u.unstickTimer); });
    each?.((i + 1) * DT);
  }
  return tally;
};
const show = (t: Tally) => ({ attaques: t.attacks, bloques: t.blocked, premiere: f(t.first), parcouru: f(t.moved), degagements: t.unsticks });
const searches = () => P.pathSearchStats.searches + P.pathSearchStats.rejected;

// ---- 1. Terrain degage : approche puis attaque a la cadence normale (Archer 2 s, Boule de feu 5,5 s).
for (const [unit, min] of [['archer', 12], ['mage', 4]] as const) {
  const w = world();
  dummy(w, 5, 0);
  const u = guard(w, unit, -4, 0);
  const t = run(w, 30, [u]).get(u.id)!;
  check(`1. terrain degage, ${unit} seul a 9 cases : il s approche et attaque a sa cadence (>= ${min} attaques en 30 s), sans degagement`, t.attacks >= min && t.unsticks === 0 && t.blocked === 0, show(t));
}

// ---- 2. Mage, cible a moins de la portee minimale de la Boule de feu, de l autre cote d une palissade.
{
  const w = world();
  tough(w.spawnWallLine('player', 'palisade', { ax: 0, az: -28, bx: 0, bz: 28 }));
  const en = dummy(w, 0.66, 0);
  const u = guard(w, 'mage', 0.66 - 1.7, 0);
  const t = run(w, 30, [u]).get(u.id)!;
  check('2a. Mage a 1,7 case d une cible derriere la palissade (trop pres pour la Boule de feu, hors d atteinte du baton) : il recule a portee de tir et lance (>= 4 en 30 s), sans traverser', t.attacks >= 4 && u.x < 0 && t.moved < 4 && t.unsticks === 0, { ...show(t), x: f(u.x), cible: f(Math.hypot(u.x - en.x, u.z - en.z)) });
}
{
  // Ennemi reel qui frappe la palissade et y revient apres chaque recul.
  const w = world();
  const wall = tough(w.spawnWallLine('player', 'palisade', { ax: 0, az: -28, bx: 0, bz: 28 }));
  const en = w.spawn('maraudeur', 'enemy', 0.7, 0.3); en.stats = { ...en.stats, maxHp: 1e6 }; en.hp = 1e6;
  const u = guard(w, 'mage', -1.0, -0.3);
  let wallHits = 0;
  const t = run(w, 40, [u], () => { for (const ev of w.combatEvents) if (ev.attackerId === en.id && ev.result === 'hit' && wall.some((p: any) => p.id === ev.targetId)) wallHits++; }).get(u.id)!;
  check('2b. Mage derriere la palissade, Maraudeur qui la frappe et revient apres chaque recul : le Mage lance a sa cadence (>= 5 en 40 s), vivant, de son cote', t.attacks >= 5 && u.alive && u.x < 0 && wallHits > 5, { ...show(t), x: f(u.x), coupsSurLeMur: wallHits });
}
// ---- 3. Mage, meme distance, sans obstacle : il finit l approche et frappe au baton (repli au contact existant).
{
  const w = world();
  const en = dummy(w, 0.66, 0);
  const u = guard(w, 'mage', 0.66 - 1.7, 0);
  const t = run(w, 30, [u]).get(u.id)!;
  check('3. Mage a 1,7 case d une cible immobile, terrain degage : il attaque (>= 8 attaques en 30 s), sans rester immobile hors d atteinte', t.attacks >= 8 && t.unsticks === 0, { ...show(t), cible: f(Math.hypot(u.x - en.x, u.z - en.z)) });
}

// ---- 4. Archer, cible a portee mais tir coupe par un batiment.
const houseBetween = (w: any) => w.spawnBuilding(B.getBuilding('house'), 'player', 0, 0, { kind: 'building', x: 0, z: 0, tilesX: 3, tilesZ: 3 });
{
  const w = world();
  houseBetween(w);
  dummy(w, 3, 0);
  const u = guard(w, 'archer', -2.6, 0);
  const t = run(w, 40, [u]).get(u.id)!;
  check('4a. Archer a portee, tir coupe par un batiment, terrain ouvert : il se decale et tire (>= 15 attaques en 40 s, premiere avant 5 s)', t.attacks >= 15 && t.first > 0 && t.first <= 5, show(t));
}
for (const dz of [0, 0.4, 1.2]) {
  const w = world();
  houseBetween(w);
  tough([...w.spawnWallLine('player', 'palisade', { ax: -6, az: -1.2, bx: -1.6, bz: -1.2 }), ...w.spawnWallLine('player', 'palisade', { ax: -6, az: 1.2 + dz, bx: -1.6, bz: 1.2 + dz })]);
  dummy(w, 3, 0);
  const u = guard(w, 'archer', -2.6, dz);
  const t = run(w, 40, [u]).get(u.id)!;
  check(`4b. Archer a portee, tir coupe par un batiment, entre deux palissades (decalage ${dz}) : il rejoint un point de tir et tire (>= 10 attaques en 40 s), au plus un tir perdu dans le batiment`, t.attacks >= 10 && t.blocked <= 1, show(t));
}

// ---- 5. Porte.
for (const unit of ['archer', 'mage']) {
  // a. Porte automatique : la route passe par elle (regle existante).
  { const w = world(); camp(w); dummy(w, H + 7.5, 3); const u = guard(w, unit, 6.5, 2);
    const t = run(w, 40, [u]).get(u.id)!;
    check(`5a. ${unit}, porte automatique, cible hors de portee dehors : il passe par la porte et attaque`, t.attacks >= (unit === 'archer' ? 10 : 3) && !inside(u), { ...show(t), x: f(u.x), z: f(u.z) }); }
  // b. Porte verrouillee, un point de l interieur est a portee : il s y rend et tire par-dessus la palissade.
  //    Maraudeur reel, qui revient frapper la palissade apres chaque recul de la Boule de feu.
  { const w = world(); camp(w, { locked: true });
    const en = w.spawn('maraudeur', 'enemy', H + 1, 3); en.stats = { ...en.stats, maxHp: 1e6 }; en.hp = 1e6;
    const u = guard(w, unit, 0, 2);
    const t = run(w, 40, [u]).get(u.id)!;
    check(`5b. ${unit}, porte verrouillee, cible hors de portee mais a portee d un point de l interieur : il rejoint le point de tir et attaque sans sortir`, t.attacks >= (unit === 'archer' ? 12 : 4) && inside(u) && t.unsticks === 0 && t.moved >= 1,{ ...show(t), x: f(u.x), z: f(u.z) }); }
  // c. Porte verrouillee, aucune position de tir accessible : echec propre, sans boucle.
  { const w = world(); camp(w, { locked: true }); dummy(w, H + 7.5, 3); const u = guard(w, unit, 6.5, 2);
    const s0 = searches();
    const t = run(w, 40, [u]).get(u.id)!;
    const n = searches() - s0;
    check(`5c. ${unit}, porte verrouillee, cible hors de portee de toute position accessible : aucune attaque possible, mais ni va-et-vient (<= 4 cases en 40 s) ni degagement, recherches bornees (<= 30), ordre Garde`, t.attacks === 0 && t.moved <= 4 && t.unsticks === 0 && n <= 30 && u.order.type === 'guard' && inside(u), { ...show(t), recherches: n }); }
}
// d. La porte se deverrouille : l unite repart, sort et attaque.
{ const w = world(); const { gate } = camp(w, { locked: true }); dummy(w, H + 7.5, 3); const u = guard(w, 'archer', 6.5, 2);
  const a = run(w, 10, [u]).get(u.id)!;
  w.setDoorLocked(gate.id, false, 'player');
  const b = run(w, 30, [u]).get(u.id)!;
  check('5d. porte deverrouillee apres 10 s d attente : l Archer reprend sa cible, passe la porte et attaque (premiere attaque en moins de 12 s)', a.attacks === 0 && b.attacks >= 8 && b.first > 0 && b.first <= 12, { avant: show(a), apres: show(b) }); }
// e. La porte se verrouille pendant la sortie : pas de va-et-vient ensuite.
{ const w = world(); const { gate } = camp(w); dummy(w, H + 7.5, 3); const u = guard(w, 'archer', 2, 2);
  run(w, 1, [u]);
  w.setDoorLocked(gate.id, true, 'player');
  const t = run(w, 30, [u]).get(u.id)!;
  check('5e. porte verrouillee pendant que l Archer s y rend : il s arrete a l interieur, sans va-et-vient ni degagement', inside(u) && t.unsticks === 0 && t.moved <= 8, show(t)); }

// ---- 6. Destruction reelle d un obstacle (PV a 0 par la voie de degats commune, emprise retiree par la simulation).
{ const w = world(); const { east } = camp(w, { locked: true }); dummy(w, H + 7.5, 3); const u = guard(w, 'archer', 6.5, 2);
  const a = run(w, 10, [u]).get(u.id)!;
  const seg = east.find((p: any) => !p.wall.door && Math.abs(p.z - 3) <= 1.01)!;
  D.applyDamageToEntity(seg, 1e12, 'physical');
  const b = run(w, 30, [u]).get(u.id)!;
  check('6. segment de palissade detruit apres 10 s d attente : l Archer reprend sa cible, passe la breche et attaque (premiere attaque en moins de 12 s)', a.attacks === 0 && !seg.alive && !w.obstacles.includes(seg.footprintObstacle) && b.attacks >= 8 && b.first > 0 && b.first <= 12, { avant: show(a), apres: show(b), x: f(u.x) }); }

// ---- 7. Cible qui se deplace, cible qui disparait.
{ // Un Maraudeur marche vers le camp ferme : hors de portee et inaccessible d abord, puis a portee.
  const w = world(); camp(w, { locked: true }); w.assaultGoal = { x: 0, z: 0 };
  const en = w.spawn('maraudeur', 'enemy', H + 9.5, 1); en.stats = { ...en.stats, maxHp: 1e6, moveSpeed: 0.5 }; en.hp = 1e6;
  const u = guard(w, 'archer', 7, 1);
  let inRangeAt = -1;
  const t = run(w, 30, [u], (time) => { if (inRangeAt < 0 && Math.hypot(u.x - en.x, u.z - en.z) <= u.stats.attackRange + en.stats.radius) inRangeAt = time; }).get(u.id)!;
  check('7a. cible qui s approche d un camp ferme : l Archer attend sans manoeuvre, puis tire des qu elle est a portee (moins de 1 s apres)', inRangeAt > 0 && t.first > 0 && t.first - inRangeAt <= 1 && t.unsticks === 0 && t.attacks >= 5, { ...show(t), aPortee: f(inRangeAt) }); }
{ // La cible meurt pendant que le Mage recule vers son point de tir.
  const w = world();
  tough(w.spawnWallLine('player', 'palisade', { ax: 0, az: -28, bx: 0, bz: 28 }));
  const en = dummy(w, 0.66, 0);
  const u = guard(w, 'mage', 0.66 - 1.5, 0);
  run(w, 0.2, [u]);
  D.applyDamageToEntity(en, 1e12, 'physical');
  run(w, 0.2, [u]);
  const t = run(w, 5, [u]).get(u.id)!;
  check('7b. cible morte pendant le repositionnement du Mage : il s arrete (aucune cible, aucun trajet, aucun point de tir garde)', !en.alive && u.targetId === null && t.moved < 0.05 && u.path === null && u.fireStand === null, { ...show(t), cible: u.targetId }); }

// ---- 8. Unites issues d un deplacement groupe, puis ordre du joueur prioritaire.
const groupScene = (seed: number) => {
  const w = world(seed); camp(w, { locked: true });
  const us = [w.spawn('mage', 'player', 0, -1), w.spawn('mage', 'player', 1, -1), w.spawn('archer', 'player', 0, 1), w.spawn('archer', 'player', 1, 1)];
  w.issueCommand({ kind: 'move', entityIds: us.map((u: any) => u.id), x: 6.6, z: 4 });
  run(w, 12, us);
  const arrived = us.every((u: any) => u.order.type === 'guard');
  // Deux Maraudeurs viennent frapper la palissade juste devant eux.
  const es = [w.spawn('maraudeur', 'enemy', H + 6, 3.5), w.spawn('maraudeur', 'enemy', H + 6, 5)];
  for (const e of es) { e.stats = { ...e.stats, maxHp: 1e6 }; e.hp = 1e6; }
  w.assaultGoal = { x: 0, z: 0 };
  const t = run(w, 45, us);
  return { w, us, es, arrived, t };
};
{
  const { us, arrived, t } = groupScene(11);
  const rows = us.map((u: any) => ({ unite: u.unitId, vivant: u.alive, dedans: inside(u), ...show(t.get(u.id)!) }));
  check('8a. 2 Mages et 2 Archers amenes par un ordre commun pres de la palissade, puis attaques a travers elle : chacun attaque a sa cadence (Archer >= 15, Mage >= 5 en 45 s), aucun degagement, tous restes dedans',
    arrived && us.every((u: any) => u.alive && inside(u) && t.get(u.id)!.unsticks === 0 && t.get(u.id)!.attacks >= (u.unitId === 'archer' ? 15 : 5)), rows);
  const again = groupScene(11);
  check('8b. determinisme : meme graine, memes positions et memes attaques', us.every((u: any, i: number) => u.x === again.us[i].x && u.z === again.us[i].z && t.get(u.id)!.attacks === again.t.get(again.us[i].id)!.attacks));
}
{ // Ordre du joueur pendant l attente et pendant un repositionnement.
  const w = world(); camp(w, { locked: true }); dummy(w, H + 7.5, 3); const u = guard(w, 'archer', 6.5, 2);
  run(w, 6, [u]);
  w.issueCommand({ kind: 'move', entityIds: [u.id], x: -4, z: -4 });
  run(w, 10, [u]);
  check('8c. ordre de deplacement du joueur pendant l attente (cible inaccessible) : l Archer obeit et arrive', Math.hypot(u.x + 4, u.z + 4) < 1 && u.order.type === 'guard', { x: f(u.x), z: f(u.z), ordre: u.order.type });
}
{ const w = world();
  tough(w.spawnWallLine('player', 'palisade', { ax: 0, az: -28, bx: 0, bz: 28 }));
  dummy(w, 0.66, 0);
  const u = guard(w, 'mage', 0.66 - 1.5, 0);
  run(w, 0.2, [u]);
  const stand = u.fireStand;
  w.issueCommand({ kind: 'move', entityIds: [u.id], x: -9, z: 6 });
  // Arrivee lue a la fin de l ordre : ensuite, la defense locale du mur frappe rappelle le Mage (regle existante).
  let arrived: any = null;
  const t = run(w, 10, [u], (time) => { for (const ev of w.orderEvents) if (ev.entityId === u.id && ev.order === 'move' && !arrived) arrived = { t: f(time), outcome: ev.outcome, d: f(Math.hypot(u.x + 9, u.z - 6)) }; }).get(u.id)!;
  check('8d. ordre de deplacement du joueur pendant le repositionnement du Mage : il part aussitot et arrive (moins de 6 s), sans attaquer en route', stand !== null && arrived !== null && arrived.outcome === 'completed' && arrived.t <= 6 && arrived.d < 1.2 && (t.first < 0 || t.first > arrived.t), { arrivee: arrived, pointDeTir: stand, premiereAttaque: f(t.first) });
}
{ // Attaque ciblee : echec « inaccessible » seulement s il n existe aucune position de tir.
  const w = world(); camp(w, { locked: true }); const far = dummy(w, H + 7.5, 3); const u = guard(w, 'archer', 6.5, 2);
  w.issueCommand({ kind: 'attack', entityIds: [u.id], targetEntityId: far.id });
  const ends: any[] = [];
  const t = run(w, 6, [u], () => { for (const ev of w.orderEvents) if (ev.entityId === u.id) ends.push(ev); }).get(u.id)!;
  check('8e. attaque ciblee sur une cible sans aucune position de tir accessible : l ordre echoue (inaccessible), retour en Garde, sans va-et-vient', ends.length === 1 && ends[0].outcome === 'failed' && ends[0].reason === 'unreachable' && u.order.type === 'guard' && t.moved <= 2, { fins: ends, ...show(t) });
}
{ const w = world(); camp(w, { locked: true }); const near = dummy(w, H + 4.5, 3); const u = guard(w, 'archer', 4, 2);
  w.issueCommand({ kind: 'attack', entityIds: [u.id], targetEntityId: near.id });
  const ends: any[] = [];
  const t = run(w, 30, [u], () => { for (const ev of w.orderEvents) if (ev.entityId === u.id) ends.push(ev); }).get(u.id)!;
  check('8f. attaque ciblee sur une cible que seule une position de tir interieure atteint (porte verrouillee) : l ordre tient et l Archer attaque', ends.length === 0 && u.order.type === 'attack' && t.attacks >= 10 && inside(u), { fins: ends, ...show(t) });
}

// ---- 9. Meme regle pour un ennemi : Feticheur face a une palissade, decale du milieu du segment.
for (const z of [0, 0.9, 2.5]) {
  const w = world();
  tough(w.spawnWallLine('player', 'palisade', { ax: 0, az: -1, bx: 0, bz: 1 }));
  const u = w.spawn('feticheur', 'enemy', 9, z);
  const t = run(w, 40, [u]).get(u.id)!;
  check(`9. Feticheur ennemi face a un segment de palissade, decale de ${z} case : il se place a portee reelle de la Boule de feu et lance (>= 5 en 40 s)`, t.attacks >= 5 && u.x > 0, { ...show(t), x: f(u.x), z: f(u.z) });
}

// ---- 10. Cout : douze unites a distance sans position de tir, 30 s.
{
  const w = world(5); camp(w, { locked: true }); dummy(w, H + 7.5, 0);
  const us: any[] = [];
  for (let i = 0; i < 12; i++) us.push(guard(w, i % 2 ? 'mage' : 'archer', 5 + (i % 3), -3 + Math.floor(i / 3) * 1.5));
  const s0 = searches();
  const t0 = performance.now();
  const t = run(w, 30, us);
  const ms = (performance.now() - t0) / 900;
  const n = searches() - s0;
  const moved = us.reduce((a, u) => a + t.get(u.id)!.moved, 0);
  const unsticks = us.reduce((a, u) => a + t.get(u.id)!.unsticks, 0);
  check('10. douze unites a distance sans position de tir pendant 30 s : recherches bornees (<= 25 par unite), aucun degagement, trajet total <= 5 cases par unite', n <= 12 * 25 && unsticks === 0 && moved <= 12 * 5, { recherches: n, degagements: unsticks, trajetTotal: f(moved), msParPas: f(ms) });
}

{
  // Dix ennemis inaccessibles a la fois : chaque unite les ecarte tour a tour, au plus deux examens par seconde.
  const w = world(5); camp(w, { locked: true });
  for (let i = 0; i < 10; i++) dummy(w, H + 7.5 + (i % 2), -4.5 + i);
  const us: any[] = [];
  for (let i = 0; i < 12; i++) us.push(guard(w, i % 2 ? 'mage' : 'archer', 5 + (i % 3), -3 + Math.floor(i / 3) * 1.5));
  const s0 = searches();
  const t0 = performance.now();
  const t = run(w, 30, us);
  const ms = (performance.now() - t0) / 900;
  const n = searches() - s0;
  const moved = us.reduce((a, u) => a + t.get(u.id)!.moved, 0);
  const unsticks = us.reduce((a, u) => a + t.get(u.id)!.unsticks, 0);
  check('10b. douze unites a distance face a dix ennemis inaccessibles pendant 30 s : au plus 2 examens par seconde et par unite (<= 720 recherches), aucun degagement, trajet total <= 5 cases par unite', n <= 720 && unsticks === 0 && moved <= 12 * 5, { recherches: n, degagements: unsticks, trajetTotal: f(moved), msParPas: f(ms) });
}

console.log(failures ? `\n${failures} ECHEC(S)` : '\nTout OK');
process.exit(failures ? 1 : 0);
