// Test EN JEU du combat a distance derriere une palissade (KI-87, 2026-11-20) : camp de depart, portes verrouillees,
// 2 Mages et 2 Archers juste derriere un segment voisin d'une porte, 2 Maraudeurs qui frappent ce segment de l'autre
// cote (trop pres pour la Boule de feu), un ennemi immobile hors de portee de toute position accessible. On compte
// les attaques PRODUITES par la simulation du jeu (coups, rates, Boules de feu lancees), les trajets et les manoeuvres
// de degagement ; puis le segment est reellement detruit par les Maraudeurs. Regles fines : tests/sim/tir-repositionnement.mts.
// Usage : npm run test:game (ou node tests/run-game.mjs tir-palissade)
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1100) : ''}`); };
(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);

  const scene = await p.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const SB = await import(urls.find((n) => n.includes('/src/config/startingBase.ts')));
    const layout = SB.startingBaseLayoutOf((window.__maps ?? []).at(-1));
    const w = window.__world; const o = layout.origin;
    // Portes verrouillees (regle du jeu, World.setDoorLocked) ; Heros immobilise au centre : la defense locale
    // l'appellerait au mur, ou une unite de melee garde l'ancien comportement (hors de ce test).
    const doors = w.entities.filter((e) => e.alive && e.wall?.door);
    for (const d of doors) w.setDoorLocked(d.id, true, 'player');
    const hero = w.entities.find((e) => e.hero); if (hero) hero.rootTimer = 1e9;
    const door = doors[0];
    // Segment (pas une porte) le plus proche de la porte : son voisin dans l'enceinte.
    const seg = w.entities.filter((e) => e.alive && e.wall && !e.wall.door && e.team === 'player').sort((p1, p2) => Math.hypot(p1.x - door.x, p1.z - door.z) - Math.hypot(p2.x - door.x, p2.z - door.z) || p1.id - p2.id)[0];
    const s = seg.wall; const m = { x: (s.ax + s.bx) / 2, z: (s.az + s.bz) / 2 };
    const len = Math.hypot(s.bx - s.ax, s.bz - s.az); const t = { x: (s.bx - s.ax) / len, z: (s.bz - s.az) / len };
    let n = { x: -t.z, z: t.x }; if ((m.x - o.x) * n.x + (m.z - o.z) * n.z < 0) n = { x: -n.x, z: -n.z };
    const at = (out, side) => ({ x: m.x + n.x * out + t.x * side, z: m.z + n.z * out + t.z * side });
    seg.stats = { ...seg.stats, maxHp: 1e6 }; seg.hp = 1e6;
    const spawn = (unit, team, pt) => { const e = w.spawn(unit, team, pt.x, pt.z); if (team === 'player') e.order = { type: 'guard' }; return e; };
    const foes = [spawn('maraudeur', 'enemy', at(0.75, -0.5)), spawn('maraudeur', 'enemy', at(0.75, 0.5))];
    for (const e of foes) { e.stats = { ...e.stats, maxHp: 1e6 }; e.hp = 1e6; }
    const far = spawn('maraudeur', 'enemy', at(8.5, 0)); far.stats = { ...far.stats, maxHp: 1e6, moveSpeed: 0, aggroRange: 0 }; far.hp = 1e6;
    const units = [spawn('mage', 'player', at(-1.0, -0.45)), spawn('mage', 'player', at(-1.0, 0.45)), spawn('archer', 'player', at(-2.4, -0.6)), spawn('archer', 'player', at(-2.4, 0.6))];
    // Compteurs lus a chaque pas de la simulation du jeu.
    const tally = {}; for (const u of units) tally[u.id] = { unit: u.unitId, attacks: 0, blocked: 0, moved: 0, unsticks: 0, x: u.x, z: u.z, unst: 0 };
    const step = Object.getPrototypeOf(w).step;
    w.step = function (dt) {
      const r = step.call(this, dt);
      for (const ev of this.combatEvents) { const c = tally[ev.attackerId]; if (!c) continue; if (ev.result === 'blocked') c.blocked++; else if (ev.result === 'hit' || ev.result === 'miss' || ev.result === 'dodge') c.attacks++; }
      for (const ev of this.abilityEvents) if (ev.type === 'blast-launch' && tally[ev.entityId]) tally[ev.entityId].attacks++;
      for (const u of units) { const c = tally[u.id]; c.moved += Math.hypot(u.x - c.x, u.z - c.z); c.x = u.x; c.z = u.z; if (u.unstickTimer > 0 && c.unst <= 0) c.unsticks++; c.unst = u.unstickTimer; }
      return r;
    };
    window.__tir = { tally, units, foes, far, seg, m, n, start: w.time };
    return { m, n, doors: doors.length, locked: doors.every((d) => d.wall.door.locked), segLen: +len.toFixed(2) };
  });
  check('scene : portes du camp verrouillees, segment voisin d une porte', scene.doors > 0 && scene.locked, scene);

  const read = () => p.evaluate(() => {
    const T = window.__tir; const w = window.__world;
    const side = (e) => +((e.x - T.m.x) * T.n.x + (e.z - T.m.z) * T.n.z).toFixed(2);
    return { t: +(w.time - T.start).toFixed(1), seg: T.seg.alive, rows: T.units.map((u) => { const c = T.tally[u.id]; const near = Math.min(...T.foes.map((f) => Math.hypot(f.x - u.x, f.z - u.z))); return { unite: c.unit, vivant: u.alive, attaques: c.attacks, bloques: c.blocked, parcouru: +c.moved.toFixed(2), degagements: c.unsticks, cote: side(u), ennemiProche: +near.toFixed(2), ordre: u.order.type }; }) };
  });
  const until = async (seconds) => { for (let i = 0; i < 240; i++) { const r = await read(); if (r.t >= seconds) return r; await L.wait(p, 250); } return read(); };

  // ---- 1. Douze secondes de jeu : chacun attaque a sa cadence, sans traverser, sans manoeuvre.
  await L.setView(p, { targetX: scene.m.x, targetZ: scene.m.z, viewHeight: 9 });
  const a = await until(12);
  const mages = a.rows.filter((r) => r.unite === 'mage'); const archers = a.rows.filter((r) => r.unite === 'archer');
  check('12 s : chaque Mage lance au moins 2 Boules de feu (cadence 5,5 s) apres avoir recule a portee de tir (ennemi le plus proche a 2 cases ou plus)', mages.length === 2 && mages.every((r) => r.vivant && r.attaques >= 2 && r.ennemiProche >= 1.95), mages);
  check('12 s : chaque Archer tire a sa cadence (au moins 5 attaques, aucun tir bloque)', archers.length === 2 && archers.every((r) => r.vivant && r.attaques >= 5 && r.bloques === 0), archers);
  check('12 s : personne ne traverse la palissade, aucun degagement, trajets courts (moins de 4 cases chacun)', a.seg && a.rows.every((r) => r.cote < 0 && r.degagements === 0 && r.parcouru < 4), a.rows.map((r) => [r.unite, r.cote, r.parcouru, r.degagements]));
  const farState = await p.evaluate(() => { const T = window.__tir; return { cibles: T.units.map((u) => u.targetId), loin: T.far.id, ecartees: T.units.map((u) => u.unreachableTargets.map((x) => x.id)) }; });
  check('12 s : l ennemi hors de portee de toute position accessible n est la cible de personne', farState.cibles.every((id) => id !== farState.loin), farState);
  await L.shot(p, 'tir-palissade');

  // ---- 2. Ordre du joueur prioritaire : un Mage recoit un ordre de deplacement, il obeit.
  const moved = await p.evaluate(() => { const T = window.__tir; const w = window.__world; const u = T.units[0]; const to = { x: T.m.x - T.n.x * 6, z: T.m.z - T.n.z * 6 }; w.issueCommand({ kind: 'move', entityIds: [u.id], x: to.x, z: to.z }); return to; });
  let arrived = null;
  for (let i = 0; i < 40 && !arrived; i++) { await L.wait(p, 250); arrived = await p.evaluate((to) => { const u = window.__tir.units[0]; return Math.hypot(u.x - to.x, u.z - to.z) < 1.2 ? { ordre: u.order.type } : null; }, moved); }
  check('ordre de deplacement du joueur : le Mage quitte le combat et arrive a destination', !!arrived, arrived ?? 'pas arrive en 10 s');

  // ---- 3. Destruction REELLE du segment par les Maraudeurs (PV ramenes a 15, ils le finissent eux-memes).
  const before = await read();
  await p.evaluate(() => { const T = window.__tir; T.seg.hp = 15; });
  let broken = null;
  for (let i = 0; i < 80 && !broken; i++) { await L.wait(p, 250); const r = await read(); if (!r.seg) broken = r; }
  check('le segment de palissade est detruit par les coups des Maraudeurs', !!broken, broken ? { t: broken.t } : 'toujours debout apres 20 s');
  const after = await until((broken?.t ?? before.t) + 6);
  const gained = after.rows.map((r, i) => r.attaques - (broken ?? before).rows[i].attaques);
  check('6 s apres la breche : les unites a distance encore en vie continuent d attaquer, sans degagement', after.rows.some((r) => r.vivant) && after.rows.every((r, i) => !r.vivant || r.ordre !== 'guard' || gained[i] >= 1) && after.rows.every((r) => r.degagements === 0), after.rows.map((r, i) => [r.unite, r.vivant, gained[i], r.degagements]));
  await L.shot(p, 'tir-palissade-breche');

  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  console.log(failures ? `\n${failures} ECHEC(S)` : '\nTout OK');
  process.exit(failures ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
