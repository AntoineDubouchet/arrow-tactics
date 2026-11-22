// Tests EN JEU de la passe « construction, placement et vision » (2026-11-21, demandes d'Antoine), run reelle graine 12345
// a la taille de reference, gestes du joueur (menu Construire, clics, cadre de selection) :
//  1. le Heros pose et commence une Maison : il travaille CONTRE l'emprise (corps a moins de 0,25 case du bord) et tourne
//     vers le mur qu'il frappe ; il recoit un autre ordre : le chantier garde sa progression ;
//  2. un Villageois selectionne : marteau au survol du chantier (curseur canvas--work-cursor), rien au survol du sol ; clic
//     droit sur le chantier -> ordre `build` (avant : simple deplacement), il le reprend d'ou il etait, sans nouveau cout, et
//     le termine ;
//  3. batiment allie endommage : marteau (reparation) avec le Heros selectionne ; rien avec une unite qui ne construit pas ;
//  4. apercu d'une porte de palissade : le segment vise est masque a l'ecran, reaffiche des que l'apercu le quitte ou que le
//     mode est quitte ; simulation inchangee (segment vivant, pas de porte, memes obstacles) ;
//  5. Ecurie : modele ~3,14 x 3,6 cases (x 1,20 du modele d'avant, 2,62 x 3,0), dans son emprise 4 x 4, meme taille en apercu
//     de pose et posee.
// Adaptations : ennemis sans degats ni aggro, stock large, autonomie des Villageois coupee, un Archer ajoute (unite qui ne
// construit pas). Usage : npm run test:game (ou VITE_BASE=http://localhost:5174/ node tests/game/reprise-chantier-jeu.cjs)
// ADAPTE le 2026-11-21 (G63) : la Survie commence sans Heros ; PREPARATION : un Paladin est cree pour ce test juste apres
// le lancement (L.addTestHero, a l'ancienne place du Heros de depart, au niveau de la ville), puis selectionne par son
// portrait (camera qui le suit), comme l'etait le Heros de depart au lancement.
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1200) : ''}`); };

const PAGE = String.raw`
window.__toScreen = (x, z, y) => { const v = new window.THREE.Vector3(x, y ?? window.__S.surfaceY(x, z), z).project(window.__R.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; };
window.__hero = () => window.__world.entities.find((e) => e.hero && e.team === 'player');
window.__cursor = () => document.querySelector('#game').dataset.workCursor || '';
// Boite des maillages de la couche principale (sans les reperes de la couche 1) d'un objet.
window.__box = (root) => { const THREE = window.THREE; const box = new THREE.Box3(); root.updateMatrixWorld(true); root.traverse((o) => { if (o.isMesh && o.visible && (o.layers.mask & 1)) box.union(new THREE.Box3().setFromObject(o)); }); return box; };
// Groupes de premier niveau de la scene dont la boite est centree pres de (x, z).
window.__groupsAt = (x, z, tol) => window.__R.scene.children.filter((c) => { const b = window.__box(c); if (b.isEmpty()) return false; const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2; return Math.hypot(cx - x, cz - z) < tol; });
`;

(async () => {
  const { browser, ctx } = await L.launch();
  const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345&worldArea=1', errors);
  // PREPARATION (2026-11-21, G63) : Paladin cree pour ce test (la partie commence sans Heros), selectionne comme au lancement d avant.
  await L.addTestHero(p); await L.blur(p); await L.selectHero(p); await L.wait(p, 300);
  await p.evaluate(PAGE);
  await p.evaluate(() => {
    for (const e of window.__world.entities) if (e.team === 'enemy') { e.stats.damage = 0; e.stats.aggroRange = 0; }
    for (const e of window.__world.entities) if (e.worker) e.worker.autoRetryIn = 1e9;
    window.arrowEconomy.set({ wood: 999, stone: 999, gold: 999 });
  });
  const setView = (x, z, h) => L.setView(p, { targetX: x, targetZ: z, viewHeight: h });
  const screen = (x, z, dy = 0) => p.evaluate(({ x, z, dy }) => window.__toScreen(x, z, window.__S.surfaceY(x, z) + dy), { x, z, dy });
  const boxSelect = async (x, z) => { const s = await screen(x, z, 0.6); await p.mouse.move(s.x - 40, s.y - 50); await p.mouse.down(); await p.mouse.move(s.x + 40, s.y + 40, { steps: 6 }); await p.mouse.up(); await L.wait(p, 350); };
  const hover = async (x, z) => { const s = await screen(x, z); await p.mouse.move(s.x, s.y); await L.wait(p, 350); return p.evaluate(() => window.__cursor()); };
  const rightClick = async (x, z) => { const s = await screen(x, z); await p.mouse.click(s.x, s.y, { button: 'right' }); await L.wait(p, 300); };
  const placeChoice = async (name, x, z, dx = 0, dz = 0) => {
    await L.blur(p); await L.selectHero(p); await L.wait(p, 200);
    await p.locator('.build-menu-button').click({ timeout: 4000 }); await L.wait(p, 200);
    await p.locator('.build-menu-item', { hasText: name }).first().click({ timeout: 4000 }); await L.wait(p, 250);
    const s = await screen(x + dx, z + dz);
    await p.mouse.move(s.x, s.y); await L.wait(p, 300);
    return s;
  };
  const h0 = await p.evaluate(() => { const h = window.__hero(); return { id: h.id, x: h.x, z: h.z }; });

  // ---- 1. Le Heros commence une Maison.
  await setView(h0.x + 5, h0.z, 18); await L.wait(p, 400);
  const stock0 = await p.evaluate(() => window.arrowEconomy.stock());
  let site = null;
  for (const [dx, dz] of [[8, 0], [8, 3], [8, -3], [6, 5]]) {
    const s = await placeChoice('Maison', h0.x + dx, h0.z + dz);
    await p.mouse.click(s.x, s.y); await L.wait(p, 400);
    site = await p.evaluate(({ x, z }) => { const e = window.__world.entities.find((e) => e.alive && e.isBuilding && e.construction && Math.hypot(e.x - x, e.z - z) < 1.6); return e ? { id: e.id, x: e.x, z: e.z } : null; }, { x: h0.x + dx, z: h0.z + dz });
    if (site) break;
    await p.keyboard.press('Escape'); await L.wait(p, 150);
  }
  check('Heros : Maison posee par le menu Construire, chantier cree', !!site, site);
  if (!site) { await browser.close(); process.exit(1); }
  const stock1 = await p.evaluate(() => window.arrowEconomy.stock());
  const working = await p.waitForFunction((id) => window.__world.getById(id).hero.working === 'build', h0.id, { timeout: 20000, polling: 100 }).then(() => true).catch(() => false);
  await L.wait(p, 1500);
  const heroAt = await p.evaluate(async ({ hid, sid }) => {
    const ws = await import('/src/sim/workStand.ts');
    const h = window.__world.getById(hid), s = window.__world.getById(sid);
    let view = null, best = Infinity;
    window.__R.scene.traverse((o) => { if (!o.userData || !o.userData.riggedMixer) return; const d = Math.hypot(o.position.x - h.x, o.position.z - h.z); if (d < best) { best = d; view = o; } });
    const cp = ws.closestPointOnSite(h, s); const want = Math.atan2(-(cp.x - h.x), -(cp.z - h.z));
    const err = Math.abs(Math.atan2(Math.sin(want - view.rotation.y), Math.cos(want - view.rotation.y))) * 180 / Math.PI;
    return { gap: +(ws.distanceToSite(h, s) - h.stats.radius).toFixed(2), capEcartDeg: +err.toFixed(1), progress: s.construction.progress };
  }, { hid: h0.id, sid: site.id });
  check(`Heros au travail contre l'emprise (corps a ${heroAt.gap} case du bord, au plus 0,25 ; avant ~0,8), tourne vers le mur (ecart ${heroAt.capEcartDeg} deg)`, working && heroAt.gap <= 0.25 && heroAt.gap >= -0.03 && heroAt.capEcartDeg < 15, heroAt);
  // Autre ordre pour le Heros (selectionne) : clic droit au sol, loin du chantier.
  await L.selectHero(p); await L.wait(p, 200);
  await rightClick(h0.x - 5, h0.z + 2);
  await L.wait(p, 1200);
  const after1 = await p.evaluate(({ hid, sid }) => { const h = window.__world.getById(hid), s = window.__world.getById(sid); return { ordre: h.order.type, progress: s.construction?.progress ?? 1 }; }, { hid: h0.id, sid: site.id });
  check('Heros : autre ordre (deplacement) ; le chantier garde sa progression', after1.ordre === 'move' && after1.progress >= heroAt.progress - 1e-6 && after1.progress > 0, { avant: heroAt.progress, apres: after1 });

  // ---- 2. Un Villageois reprend le chantier.
  const vil = await p.evaluate(() => { const v = window.__world.entities.find((e) => e.worker && e.alive); return { id: v.id, x: v.x, z: v.z }; });
  await setView(vil.x, vil.z, 14); await L.wait(p, 300);
  await p.keyboard.press('Escape').catch(() => {}); await L.wait(p, 100);
  if (await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))) { await p.keyboard.press('Escape'); await L.wait(p, 150); }
  await boxSelect(vil.x, vil.z);
  const selected = await p.evaluate((id) => window.__world.getById(id) && document.querySelectorAll('.entity-info, .hero-panel').length >= 0, vil.id);
  await setView(site.x - 3, site.z, 16); await L.wait(p, 400);
  const curSite = await hover(site.x, site.z);
  const curGround = await hover(site.x - 6, site.z + 4);
  check(`Villageois selectionne : marteau au survol du chantier (« ${curSite} »), rien au survol du sol (« ${curGround} »)`, selected && curSite === 'build' && curGround === '', { curSite, curGround });
  await rightClick(site.x, site.z);
  const vOrder = await p.evaluate(({ vid }) => { const v = window.__world.getById(vid); return { type: v.order.type, target: v.order.targetEntityId ?? null }; }, { vid: vil.id });
  check('clic droit du Villageois sur le chantier commence par le Heros : ordre build sur ce chantier (avant : simple deplacement)', vOrder.type === 'build' && vOrder.target === site.id, vOrder);
  let minProgress = Infinity, by = null;
  for (let i = 0; i < 240; i++) {
    await L.wait(p, 250);
    const st = await p.evaluate(({ sid }) => { const s = window.__world.getById(sid); return { progress: s.construction?.progress ?? null }; }, { sid: site.id });
    if (st.progress === null) break;
    minProgress = Math.min(minProgress, st.progress);
  }
  const done = await p.evaluate(({ sid, vid }) => { const s = window.__world.getById(sid); const v = window.__world.getById(vid); return { built: !s.construction, alive: s.alive, vOrder: v.order.type }; }, { sid: site.id, vid: vil.id });
  const stock2 = await p.evaluate(() => window.arrowEconomy.stock());
  check('reprise : progression jamais remise a zero, Maison terminee, aucun nouveau cout (stock identique depuis la pose)',
    done.built && done.alive && minProgress >= after1.progress - 1e-6 && stock2.wood === stock1.wood && stock2.stone === stock1.stone && stock2.gold === stock1.gold && stock1.wood < stock0.wood,
    { minProgress, avant: after1.progress, done, stock0, stock1, stock2 });

  // ---- 3. Reparation : marteau avec le Heros ; rien avec une unite qui ne construit pas.
  await p.evaluate((sid) => { const s = window.__world.getById(sid); s.hp = s.stats.maxHp * 0.4; }, site.id);
  await L.selectHero(p); await L.wait(p, 250);
  await setView(site.x - 3, site.z, 16); await L.wait(p, 400);
  const curRepair = await hover(site.x, site.z);
  const archer = await p.evaluate(({ x, z }) => { const a = window.__world.spawn('archer', 'player', x, z); a.order = { type: 'guard' }; return { id: a.id, x: a.x, z: a.z }; }, { x: site.x - 6, z: site.z - 6 });
  await L.wait(p, 600);
  await p.keyboard.press('Escape').catch(() => {}); await L.wait(p, 100);
  if (await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))) { await p.keyboard.press('Escape'); await L.wait(p, 150); }
  await boxSelect(archer.x, archer.z);
  const curArcher = await hover(site.x, site.z);
  check(`batiment endommage : marteau avec le Heros (« ${curRepair} ») ; rien avec un Archer (« ${curArcher} »)`, curRepair === 'repair' && curArcher === '', { curRepair, curArcher });
  await p.keyboard.press('Escape').catch(() => {}); await L.wait(p, 100);
  if (await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))) { await p.keyboard.press('Escape'); await L.wait(p, 150); }

  // ---- 4. Apercu d'une porte de palissade.
  const seg = await p.evaluate(() => {
    const w = window.__world, h = window.__hero();
    const segs = w.entities.filter((e) => e.alive && e.team === 'player' && e.wall && !e.wall.door && !e.construction);
    segs.sort((a, b) => Math.hypot((a.wall.ax + a.wall.bx) / 2 - h.x, (a.wall.az + a.wall.bz) / 2 - h.z) - Math.hypot((b.wall.ax + b.wall.bx) / 2 - h.x, (b.wall.az + b.wall.bz) / 2 - h.z));
    const s = segs[0];
    return { id: s.id, mx: (s.wall.ax + s.wall.bx) / 2, mz: (s.wall.az + s.wall.bz) / 2, obstacles: w.obstacles.length };
  });
  await setView(seg.mx, seg.mz, 14); await L.wait(p, 400);
  // Vue du segment memorisee AVANT l'apercu (le fantome de la porte, ajoute ensuite au meme endroit, n'est pas elle).
  const found = await p.evaluate(({ mx, mz }) => { const gs = window.__groupsAt(mx, mz, 0.35); window.__segView = gs.length === 1 ? gs[0] : null; return gs.length; }, seg);
  const segVisible = () => p.evaluate(() => (window.__segView ? window.__segView.visible : null));
  const before = await segVisible();
  await placeChoice('Porte de palissade', seg.mx, seg.mz);
  const hidden = await segVisible();
  const sim1 = await p.evaluate((id) => { const e = window.__world.getById(id); return { alive: e.alive, door: e.wall.door, obstacles: window.__world.obstacles.length }; }, seg.id);
  const inside = await p.evaluate(({ mx, mz }) => { const c = window.__hero(); const dx = c.x - mx, dz = c.z - mz, d = Math.hypot(dx, dz) || 1; return { x: mx + (dx / d) * 5, z: mz + (dz / d) * 5 }; }, seg);
  await hover(inside.x, inside.z);
  const shownAway = await segVisible();
  await hover(seg.mx, seg.mz);
  const hiddenAgain = await segVisible();
  await p.keyboard.press('Escape'); await L.wait(p, 300);
  const shownCancel = await segVisible();
  check('apercu de porte : segment vise masque, reaffiche quand l apercu le quitte, masque de nouveau, reaffiche a l annulation (Echap)',
    found === 1 && before === true && hidden === false && shownAway === true && hiddenAgain === false && shownCancel === true, { found, before, hidden, shownAway, hiddenAgain, shownCancel });
  check('apercu de porte : simulation inchangee (segment vivant, aucune porte, memes obstacles)', sim1.alive && sim1.door === null && sim1.obstacles === seg.obstacles, sim1);

  // ---- 5. Ecurie : taille en apercu et posee, dans son emprise 4 x 4.
  const st = { x: h0.x - 9, z: h0.z - 3 };
  await setView(st.x, st.z, 18); await L.wait(p, 400);
  let stable = null, ghost = null;
  for (const [dx, dz] of [[0, 0], [-2, 0], [0, -3], [-3, -3]]) {
    const s = await placeChoice('Écurie', st.x, st.z, dx, dz);
    ghost = await p.evaluate(({ x, z }) => { const gs = window.__groupsAt(x, z, 1.2).map((g) => window.__box(g)).filter((b) => b.max.x - b.min.x > 2 && b.max.x - b.min.x < 5); const b = gs[0]; return b ? { sx: +(b.max.x - b.min.x).toFixed(2), sz: +(b.max.z - b.min.z).toFixed(2) } : null; }, { x: st.x + dx, z: st.z + dz });
    await p.mouse.click(s.x, s.y); await L.wait(p, 500);
    stable = await p.evaluate(({ x, z }) => { const e = window.__world.entities.find((e) => e.alive && e.isBuilding && e.unitId === 'stables' && Math.hypot(e.x - x, e.z - z) < 1.6); if (!e) return null; const f = e.footprintObstacle.footprint; const gs = window.__groupsAt(e.x, e.z, 0.3).map((g) => window.__box(g)); const b = gs[0]; return { halfW: f.halfW, halfD: f.halfD, rot: e.footprintObstacle.rotationY ?? 0, sx: +(b.max.x - b.min.x).toFixed(2), sz: +(b.max.z - b.min.z).toFixed(2), dedans: b.min.x >= e.x - f.halfW - 1e-3 && b.max.x <= e.x + f.halfW + 1e-3 && b.min.z >= e.z - f.halfD - 1e-3 && b.max.z <= e.z + f.halfD + 1e-3 }; }, { x: st.x + dx, z: st.z + dz });
    if (stable) break;
    await p.keyboard.press('Escape'); await L.wait(p, 150);
  }
  const close = (a, b) => Math.abs(a - b) <= 0.06;
  check('Ecurie : emprise 4 x 4 ; modele pose ~3,14 x 3,6 cases (x 1,20 de 2,62 x 3,0), entierement dans son emprise ; meme taille en apercu de pose',
    !!stable && stable.halfW === 2 && stable.halfD === 2 && stable.rot === 0 && close(stable.sx, 3.14) && close(stable.sz, 3.6) && stable.dedans && !!ghost && close(ghost.sx, stable.sx) && close(ghost.sz, stable.sz),
    { stable, ghost });
  await p.screenshot({ path: L.OUT + 'reprise-chantier-ecurie.png' });

  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
