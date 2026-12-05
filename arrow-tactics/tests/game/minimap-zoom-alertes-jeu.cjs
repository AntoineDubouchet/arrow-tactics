// Test EN JEU de la minimap ronde (2026-11-23, finition du HUD V1) : disque, zoom, precision, alertes.
// Run reelle graine 12345, monde STANDARD ×20 (worldArea=20 : la vue regionale de depart n'existe que sur un grand
// monde ; la carte de reference des autres tests tient entiere dans le disque).
//  1. disque : contour dore, contenu decoupe dans le cercle (coins du canvas vides), boutons « + » et « − » hors du
//     disque et entierement visibles, coins de la boite laisses au jeu, a 1600 x 900 et 1024 x 640 ;
//  2. zoom : vue regionale au depart (rayon 36 cases), paliers 12, 24, 36, 48, 80, 130 puis le monde entier ; boutons
//     grises aux limites ; molette au-dessus du disque = zoom de la minimap, jamais de la camera ; terrain jamais
//     recalcule ;
//  3. precision : clic a trois paliers (24, 48, monde), dont pres du bord du monde ; glisser a vue FIGEE (le disque
//     ne bouge pas sous le pointeur), camera au point de relachement ; clic droit : rien ; aucune selection ni ordre ;
//  4. alertes : une vraie attaque ennemie sur un batiment du joueur pulse a sa position ; coups repetes regroupes,
//     nouvelle pulsation apres 5 s ; une autre zone attaquee : nouvelle alerte ; hors du disque : fleche au bord ;
//     clic sur la fleche : camera sur le lieu, selection inchangee ; positions d'allies seulement, aucune alerte pour
//     un ennemi touche ;
//  5. nouvelle partie (Echap, Quitter, Mode survie) : alertes videes, vue regionale de depart.
// Usage : node tests/run-game.mjs minimap-zoom
const L = require('./lib.cjs');
const J = JSON.stringify;
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1300) : ''}`); };

/** Crochets : Minimap (window.__mm, appels d'alerte), degats par pas (equipe de la cible). */
const hooks = (p) => p.evaluate(async () => {
  const urls = performance.getEntriesByType('resource').map((e) => e.name);
  for (const u of urls.filter((n) => n.includes('/src/ui/minimap.ts'))) {
    const M = (await import(u)).Minimap;
    if (M.prototype.update.__p) continue;
    const up = M.prototype.update; M.prototype.update = function (...a) { window.__mm = this; return up.apply(this, a); }; M.prototype.update.__p = true;
    const al = M.prototype.alert;
    M.prototype.alert = function (x, z, ...a) {
      const before = this.stats.alerts;
      const ally = (window.__world?.entities ?? []).some((e) => e.team === 'player' && Math.abs(e.x - x) < 1e-6 && Math.abs(e.z - z) < 1e-6);
      const r = al.call(this, x, z, ...a);
      (window.__alertCalls ??= []).push({ x, z, ally, t: performance.now(), nouvelle: this.stats.alerts > before });
      return r;
    };
  }
  const W = window.__world.constructor;
  const st = W.prototype.step;
  if (!st.__dmg) {
    W.prototype.step = function (...a) { const r = st.apply(this, a); for (const ev of this.damageEvents) { const e = this.getById(ev.entityId); if (e) (window.__dmg ??= { player: 0, enemy: 0 })[e.team === 'player' ? 'player' : 'enemy']++; } return r; };
    W.prototype.step.__dmg = true;
  }
  window.__box = (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; };
  window.__sel = () => JSON.stringify({ unites: window.arrowInspection.builders().slice().sort(), batiment: window.arrowInspection.primary() });
  window.__hero = () => window.__world.entities.find((e) => e.hero && e.team === 'player');
  /** Geometrie du disque, des boutons et des coins. */
  window.__geo = () => {
    const root = window.__box('.minimap'), disc = window.__box('.minimap-disc'), zin = window.__box('.minimap-zoom--in'), zout = window.__box('.minimap-zoom--out');
    const cs = getComputedStyle(document.querySelector('.minimap-disc'));
    const cx = (disc.x0 + disc.x1) / 2, cy = (disc.y0 + disc.y1) / 2, R = (disc.x1 - disc.x0) / 2;
    const clear = (b) => Math.hypot((b.x0 + b.x1) / 2 - cx, (b.y0 + b.y1) / 2 - cy) - (b.x1 - b.x0) / 2 - R;
    const inView = (b) => b.x0 >= 0 && b.y0 >= 0 && b.x1 <= innerWidth && b.y1 <= innerHeight;
    const c = document.querySelector('.minimap-canvas'); const g = c.getContext('2d');
    const alpha = (x, y) => g.getImageData(x, y, 1, 1).data[3];
    return {
      w: innerWidth, h: innerHeight, rond: cs.borderTopLeftRadius === '50%' && Math.abs((disc.x1 - disc.x0) - (disc.y1 - disc.y0)) < 0.6, contour: [cs.borderTopWidth, cs.borderTopColor],
      boutonsHorsDisque: [clear(zin), clear(zout)].map((v) => Math.round(v * 10) / 10), visibles: [root, disc, zin, zout].every(inView), tailleBoutons: Math.round(zin.x1 - zin.x0),
      coins: [document.elementFromPoint(root.x1 - 3, root.y0 + 3)?.id ?? null, document.elementFromPoint(root.x1 - 3, root.y1 - 3)?.id ?? null],
      canvasCoins: [alpha(1, 1), alpha(c.width - 2, 1), alpha(1, c.height - 2), alpha(c.width - 2, c.height - 2)], canvasCentre: alpha(c.width / 2, c.height / 2),
    };
  };
  /** Point ecran d'un pixel du canvas. */
  window.__clientOfPx = (px, pz) => { const c = document.querySelector('.minimap-canvas'); const r = c.getBoundingClientRect(); return { x: r.left + px / c.width * r.width, y: r.top + pz / c.height * r.height }; };
  /** Pixels orange d'alerte dans un disque de rayon r (px du canvas) autour de (px, pz). */
  window.__orange = (px, pz, r = 22) => { const c = document.querySelector('.minimap-canvas'); const d = c.getContext('2d').getImageData(Math.round(px - r), Math.round(pz - r), 2 * r, 2 * r).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 60 && d[i + 1] < 190 && d[i + 2] < 90) n++; return n; };
});

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345&worldArea=20', errors);
  await p.waitForFunction(() => !!window.__world, null, { timeout: 10000 });
  await hooks(p);
  await L.addTestHero(p); await L.blur(p); await L.selectHero(p); await L.wait(p, 400);
  await p.waitForFunction(() => !!window.__mm && window.__mm.stats.draws > 2, null, { timeout: 10000 });
  const hall = await p.evaluate(() => { const e = window.__world.entities.find((x) => x.alive && x.unitId === 'townhall'); return { id: e.id, x: e.x, z: e.z }; });
  const home = { targetX: hall.x, targetZ: hall.z + 2, viewHeight: 17, yawDeg: 40, pitchDeg: 50 };
  await L.setView(p, home); await L.wait(p, 400);

  // ---- 1. Disque, boutons, coins, aux deux tailles.
  const g1600 = await p.evaluate(() => window.__geo());
  await p.screenshot({ path: L.OUT + 'minimap-ronde-1600.png' });
  await p.setViewportSize({ width: 1024, height: 640 }); await L.wait(p, 700);
  const g1024 = await p.evaluate(() => window.__geo());
  await p.screenshot({ path: L.OUT + 'minimap-ronde-1024.png' });
  await p.setViewportSize({ width: 1600, height: 900 }); await L.wait(p, 700);
  const geoOk = (g) => g.rond && g.contour[0] === '3px' && g.boutonsHorsDisque.every((v) => v >= 1) && g.visibles && g.tailleBoutons >= 24 && g.coins.every((id) => id === 'game') && g.canvasCoins.every((a) => a === 0) && g.canvasCentre === 255;
  check('disque : contour dore de 3 px, contenu decoupe dans le cercle (coins du canvas vides), « + » et « − » hors du disque et entierement visibles, coins de la boite laisses au jeu, a 1600 x 900 et 1024 x 640',
    geoOk(g1600) && geoOk(g1024), { '1600': g1600, '1024': g1024 });

  // ---- 2. Zoom.
  const z0 = await p.evaluate(() => window.__mm.zoomState());
  const builds0 = await p.evaluate(() => window.__mm.stats.terrainBuilds);
  const r = (n) => Math.round(n);
  // ATTENTE ADAPTEE le 2026-11-24 (G71, minimap redessinee) : vue de depart au palier 36 (48 avant) : le village et ses abords remplissent le disque.
  check('vue de depart regionale : rayon 36 cases autour de la camera (village) ; paliers 12, 24, 36, 48, 80, 130, puis le monde entier',
    z0.radius === 36 && !z0.world && J(z0.levels.slice(0, 6)) === J([12, 24, 36, 48, 80, 130]) && z0.levels.length === 7 && z0.levels[6] > 150, { ...z0, levels: z0.levels.map(r) });
  const state = () => p.evaluate(() => ({ view: window.__R.getViewState(), sel: window.__sel(), ordre: window.__hero().order.type, zoom: window.__mm.zoomState().radius, plus: document.querySelector('.minimap-zoom--in').disabled, moins: document.querySelector('.minimap-zoom--out').disabled }));
  const s0 = await state();
  const steps = [];
  for (let i = 0; i < 6; i++) { await p.click('.minimap-zoom--out', { timeout: 1000 }).catch(() => {}); await L.wait(p, 150); steps.push((await state()).zoom); }
  const widest = await state();
  for (let i = 0; i < 7; i++) { await p.click('.minimap-zoom--in', { timeout: 1000 }).catch(() => {}); await L.wait(p, 150); steps.push((await state()).zoom); }
  const closest = await state();
  const drawMs = await p.evaluate(() => window.__mm.stats.drawMs);
  const same = (a, b) => a.view.targetX === b.view.targetX && a.view.targetZ === b.view.targetZ && a.view.viewHeight === b.view.viewHeight && a.sel === b.sel && a.ordre === b.ordre;
  check('boutons : « − » jusqu au monde entier puis grise, « + » jusqu a 12 cases puis grise ; camera, selection et ordre inchanges',
    widest.moins && !widest.plus && widest.zoom === z0.levels[6] && closest.plus && !closest.moins && closest.zoom === 12 && same(s0, widest) && same(s0, closest), { paliers: steps.map(r), widest: [widest.plus, widest.moins], closest: [closest.plus, closest.moins] });
  // Molette au-dessus du disque : zoom de la minimap seulement.
  const disc = await p.evaluate(() => window.__box('.minimap-disc'));
  const dc = { x: (disc.x0 + disc.x1) / 2, y: (disc.y0 + disc.y1) / 2 };
  await p.mouse.move(dc.x, dc.y); await L.wait(p, 100);
  await p.mouse.wheel(0, 100); await L.wait(p, 350);
  const w1 = await state();
  await p.mouse.wheel(0, 100); await L.wait(p, 350);
  const w2 = await state();
  await p.mouse.wheel(0, -100); await L.wait(p, 350);
  const w3 = await state();
  // Temoin : la meme molette sur le terrain zoome bien la camera.
  await p.mouse.move(800, 300); await p.mouse.wheel(0, 100); await L.wait(p, 400);
  const wWorld = await state();
  await L.setView(p, home); await L.wait(p, 300);
  check('molette au-dessus du disque : un palier par cran (12 -> 24 -> 36 -> 24), hauteur de la camera inchangee ; la meme molette sur le terrain zoome la camera (temoin)',
    w1.zoom === 24 && w2.zoom === 36 && w3.zoom === 24 && [w1, w2, w3].every((w) => w.view.viewHeight === s0.view.viewHeight && w.sel === s0.sel && w.ordre === s0.ordre) && wWorld.view.viewHeight !== s0.view.viewHeight,
    { paliers: [w1.zoom, w2.zoom, w3.zoom], hauteurs: [w1.view.viewHeight, w2.view.viewHeight, w3.view.viewHeight, wWorld.view.viewHeight] });
  const builds1 = await p.evaluate(() => window.__mm.stats.terrainBuilds);
  check('terrain : aucune reconstruction au zoom (une seule image de terrain pour la carte) ; dessin court', builds0 === 1 && builds1 === 1 && drawMs < 12, { terrainBuilds: [builds0, builds1], drawMs: Math.round(drawMs * 100) / 100 });

  // ---- 3. Precision.
  const setZoom = async (radius) => { for (let i = 0; i < 8; i++) { const z = await p.evaluate(() => window.__mm.zoomState()); if (Math.round(z.radius) === Math.round(radius)) return; await p.click(z.radius > radius ? '.minimap-zoom--in' : '.minimap-zoom--out', { timeout: 1000 }); await L.wait(p, 150); } };
  /** Clic sur le point monde (x, z) d'apres la vue dessinee ; ecart de la camera (cases) et tolerance (1 px du disque). */
  const clickAt = async (x, z) => {
    await L.wait(p, 300);
    const c = await p.evaluate(([x, z]) => ({ at: window.__mm.clientOf(x, z), perPx: window.__mm.zoomState().radius / ((window.__box('.minimap-canvas').x1 - window.__box('.minimap-canvas').x0) / 2) }), [x, z]);
    await p.mouse.click(c.at.x, c.at.y); await L.wait(p, 250);
    const v = await L.view(p);
    return { ecart: Math.round(Math.hypot(v.targetX - x, v.targetZ - z) * 100) / 100, tol: Math.max(0.5, 1.2 * c.perPx) };
  };
  const world = await p.evaluate(() => window.__mm.world);
  const precision = [];
  for (const radius of [24, 48, world.r]) {
    await L.setView(p, home); await setZoom(radius); await L.wait(p, 300);
    const v = await p.evaluate(() => window.__mm.view);
    const a = 0.6;
    precision.push({ palier: r(radius), ...(await clickAt(v.cx + v.r * a * Math.cos(0.5), v.cz + v.r * a * Math.sin(0.5))) });
  }
  // Pres du bord du monde : camera pres du bord sud-ouest ; au palier 24, la vue reste dans le monde (centre borne).
  const edgeDir = { x: Math.cos(3.6), z: Math.sin(3.6) };
  const edgeCam = { x: world.cx + edgeDir.x * (world.r - 12), z: world.cz + edgeDir.z * (world.r - 12) };
  await L.setView(p, { ...home, targetX: edgeCam.x, targetZ: edgeCam.z }); await setZoom(24); await L.wait(p, 400);
  const ve = await p.evaluate(() => window.__mm.view);
  const edgeTarget = { x: ve.cx + edgeDir.x * ve.r * 0.85, z: ve.cz + edgeDir.z * ve.r * 0.85 };
  precision.push({ palier: 24, bord: r(Math.hypot(edgeTarget.x - world.cx, edgeTarget.z - world.cz)), ...(await clickAt(edgeTarget.x, edgeTarget.z)) });
  await L.setView(p, home); await setZoom(world.r);
  const wEdge = { x: world.cx + Math.cos(0.9) * world.r * 0.93, z: world.cz + Math.sin(0.9) * world.r * 0.93 };
  precision.push({ palier: r(world.r), bord: r(world.r * 0.93), ...(await clickAt(wEdge.x, wEdge.z)) });
  // Meme transformation pour les couches : repere dore du Paladin et cadre blanc de la camera la ou la vue les place.
  const layers = [];
  for (const radius of [24, 80, world.r]) {
    await L.setView(p, home); await setZoom(radius); await L.wait(p, 450);
    layers.push(await p.evaluate((radius) => {
      const h = window.__hero(), v = window.__R.getViewState(), c = document.querySelector('.minimap-canvas'), g = c.getContext('2d');
      const px = (x, z, r) => { const q = window.__mm.canvasOf(x, z); return g.getImageData(Math.round(q.x) - r, Math.round(q.z) - r, 2 * r + 1, 2 * r + 1).data; };
      const d = px(h.x, h.z, 1); let gold = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 140) gold++;
      const f = px(v.targetX, v.targetZ, 70); let white = 0; for (let i = 0; i < f.length; i += 4) if (f[i] > 225 && f[i + 1] > 225 && f[i + 2] > 225) white++;
      return { palier: Math.round(radius), dore: gold, blanc: white };
    }, radius));
  }
  check('repere du Paladin (dore) et cadre de la camera (blanc) dessines a l endroit calcule par la transformation de la vue, a trois paliers (24, 80, monde)',
    layers.every((l) => l.dore >= 3 && l.blanc >= 12), layers);
  const p1 = await state();
  check('clic precis a chaque palier (24, 48, monde) et pres du bord du monde (palier 24 et monde) : camera au point clique a 1 px du disque pres ; selection et ordre inchanges',
    precision.every((q) => q.ecart <= q.tol) && p1.sel === s0.sel && p1.ordre === s0.ordre, { precision, rayonMonde: r(world.r) });

  // Glisser a vue figee.
  await L.setView(p, home); await setZoom(36); await L.wait(p, 400);
  const vd = await p.evaluate(() => window.__mm.view);
  const A = { x: vd.cx, z: vd.cz }, B = { x: vd.cx + 22, z: vd.cz - 14 };
  const ca = await p.evaluate(([x, z]) => window.__mm.clientOf(x, z), [A.x, A.z]);
  const cb = await p.evaluate(([x, z]) => window.__mm.clientOf(x, z), [B.x, B.z]);
  await p.mouse.move(ca.x, ca.y); await p.mouse.down();
  await p.mouse.move((ca.x + cb.x) / 2, (ca.y + cb.y) / 2, { steps: 4 }); await L.wait(p, 250);
  const mid = await p.evaluate(() => ({ cam: window.__R.getViewState(), view: window.__mm.view }));
  await p.mouse.move(cb.x, cb.y, { steps: 4 }); await L.wait(p, 250);
  const atEnd = await p.evaluate(() => ({ cam: window.__R.getViewState(), view: window.__mm.view }));
  await p.mouse.up(); await L.wait(p, 450);
  const after = await p.evaluate(() => ({ cam: window.__R.getViewState(), view: window.__mm.view, sel: window.__sel(), ordre: window.__hero().order.type }));
  const cv = await p.evaluate(() => window.__box('.minimap-canvas'));
  const tolD = Math.max(0.5, 1.2 * 36 / ((cv.x1 - cv.x0) / 2));
  const near = (c, t, tol) => Math.hypot(c.targetX - t.x, c.targetZ - t.z) <= tol;
  check('glisser : vue de la minimap FIGEE pendant le geste (centre inchange alors que la camera bouge), camera au milieu puis au point de relachement ; apres le relachement, la minimap suit de nouveau la camera ; selection et ordre inchanges',
    mid.view.cx === vd.cx && mid.view.cz === vd.cz && atEnd.view.cx === vd.cx && near(mid.cam, { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 }, tolD + 0.5) && near(atEnd.cam, B, tolD) && near(after.cam, B, tolD)
      && Math.hypot(after.view.cx - after.cam.targetX, after.view.cz - after.cam.targetZ) < 0.01 && after.sel === s0.sel && after.ordre === s0.ordre,
    { vue: [vd.cx, vd.cz].map(r), milieu: [mid.cam.targetX, mid.cam.targetZ, mid.view.cx], fin: [atEnd.cam.targetX, atEnd.cam.targetZ], cible: B, apres: [after.view.cx, after.view.cz] });
  // Clic droit sur le disque : rien.
  const rb = await state();
  await p.mouse.click(dc.x + 20, dc.y + 10, { button: 'right' }); await L.wait(p, 400);
  const ra = await state();
  check('clic droit sur le disque (Heros selectionne) : aucun ordre, camera, zoom et selection inchanges', same(rb, ra) && ra.zoom === rb.zoom, { avant: rb.ordre, apres: ra.ordre });

  // ---- 4. Alertes.
  await L.setView(p, home); await setZoom(48); await L.wait(p, 400);
  await p.evaluate(() => { window.__alertCalls = []; window.__dmg = { player: 0, enemy: 0 }; });
  const foe = await p.evaluate((h) => {
    const w = window.__world;
    const e = w.spawn('maraudeur', 'enemy', h.x + 3.2, h.z + 3.2);
    e.stats = { ...e.stats, maxHp: 1e6, moveSpeed: 0 }; e.hp = 1e6;
    return e.id;
  }, hall);
  await p.waitForFunction(() => (window.__alertCalls ?? []).some((c) => c.nouvelle), null, { timeout: 15000 }).catch(() => {});
  await L.wait(p, 500);
  const first = await p.evaluate(() => ({ calls: window.__alertCalls.slice(), spots: window.__mm.alertSpots.slice(), n: window.__mm.stats.alerts }));
  const spot = first.spots[0];
  const orange = spot ? await p.evaluate((s) => window.__orange(s.px, s.pz), spot) : 0;
  await p.screenshot({ path: L.OUT + 'minimap-alerte.png' });
  const firstNew = first.calls.find((c) => c.nouvelle);
  check('attaque reelle d un ennemi pres de l Hotel de ville : une alerte, a la position d un allie touche, pulsation orange dessinee dans le disque',
    !!firstNew && firstNew.ally && !!spot && orange >= 6 && Math.hypot(firstNew.x - hall.x, firstNew.z - hall.z) < 8, { appel: firstNew, pixelsOrange: orange });
  // Coups repetes : regroupes pendant 5 s, puis nouvelle pulsation si l'attaque continue.
  await L.wait(p, 2500);
  const grouped = await p.evaluate(() => ({ calls: window.__alertCalls.length, nouvelles: window.__alertCalls.filter((c) => c.nouvelle).length, dmg: { ...window.__dmg } }));
  await p.waitForFunction(() => window.__alertCalls.filter((c) => c.nouvelle).length >= 2, null, { timeout: 9000 }).catch(() => {});
  const again = await p.evaluate(() => window.__alertCalls.filter((c) => c.nouvelle));
  const gap = again.length >= 2 ? again[1].t - again[0].t : null;
  check('coups repetes sur la meme zone : une seule alerte pendant 5 s (degats encaisses entre-temps), puis une nouvelle pulsation a la reprise (>= 5 s apres la premiere)',
    grouped.calls > grouped.nouvelles && grouped.nouvelles === 1 && grouped.dmg.player > 1 && gap !== null && gap >= 4950, { appels: grouped.calls, nouvelles: grouped.nouvelles, degats: grouped.dmg, ecartMs: gap && Math.round(gap) });
  await p.evaluate((id) => { const e = window.__world.getById(id); e.alive = false; e.hp = 0; }, foe);

  // Autre zone, hors du disque rapproche : fleche au bord ; clic : camera sur le lieu, selection inchangee.
  await L.setView(p, home); await setZoom(24); await L.wait(p, 500);
  const far = await p.evaluate((h) => {
    const w = window.__world;
    const ally = w.spawn('fantassin', 'player', h.x + 60.5, h.z + 8.5); ally.stats = { ...ally.stats, maxHp: 1e6, aggroRange: 0, moveSpeed: 0 }; ally.hp = 1e6; ally.order = { type: 'guard' };
    const foe = w.spawn('maraudeur', 'enemy', h.x + 61.5, h.z + 8.5); foe.stats = { ...foe.stats, maxHp: 1e6, moveSpeed: 0 }; foe.hp = 1e6;
    const n = window.__alertCalls.filter((c) => c.nouvelle).length;
    return { ally: ally.id, foe: foe.id, x: ally.x, z: ally.z, n };
  }, hall);
  await p.waitForFunction((n) => window.__alertCalls.filter((c) => c.nouvelle).length > n, far.n, { timeout: 15000 }).catch(() => {});
  await L.wait(p, 300);
  const arrow = await p.evaluate((f) => { const s = window.__mm.alertSpots.find((a) => Math.hypot(a.x - f.x, a.z - f.z) < 0.5); const c = document.querySelector('.minimap-canvas'); if (!s) return null; return { ...s, centre: Math.round(Math.hypot(s.px - c.width / 2, s.pz - c.height / 2)), demi: c.width / 2, angle: Math.round(Math.atan2(s.pz - c.height / 2, s.px - c.width / 2) * 100) / 100, attendu: Math.round(Math.atan2(f.z - window.__mm.view.cz, f.x - window.__mm.view.cx) * 100) / 100, orange: window.__orange(s.px, s.pz, 14) }; }, far);
  await p.screenshot({ path: L.OUT + 'minimap-alerte-hors-cadre.png' });
  check('autre zone attaquee (60 cases a l est), hors du disque rapproche : nouvelle alerte, fleche orange contre le bord du disque, dans la direction du lieu',
    !!arrow && arrow.centre > arrow.demi * 0.8 && arrow.centre < arrow.demi && Math.abs(arrow.angle - arrow.attendu) < 0.05 && arrow.orange >= 6, arrow);
  const beforeArrow = await state();
  if (arrow) { const c = await p.evaluate((s) => window.__clientOfPx(s.px, s.pz), arrow); await p.mouse.click(c.x, c.y); await L.wait(p, 400); }
  const afterArrow = await state();
  check('clic sur la fleche : camera centree sur le lieu signale (allie touche), zoom de la camera, selection et ordre inchanges',
    Math.hypot(afterArrow.view.targetX - far.x, afterArrow.view.targetZ - far.z) < 0.6 && afterArrow.view.viewHeight === beforeArrow.view.viewHeight && afterArrow.sel === beforeArrow.sel && afterArrow.ordre === beforeArrow.ordre,
    { camera: [afterArrow.view.targetX, afterArrow.view.targetZ], lieu: [far.x, far.z] });
  const allCalls = await p.evaluate(() => ({ calls: window.__alertCalls, dmg: window.__dmg }));
  check('alertes aux seules positions d allies : tous les appels sont a la position d une unite ou d un batiment du joueur ; ennemis touches (degats encaisses) sans alerte',
    allCalls.calls.length > 0 && allCalls.calls.every((c) => c.ally) && allCalls.dmg.enemy > 0, { appels: allCalls.calls.length, degats: allCalls.dmg });
  await p.screenshot({ path: L.OUT + 'minimap-apres-fleche.png' });

  // ---- 5. Nouvelle partie : alertes videes, vue de depart.
  const pending = await p.evaluate(() => window.__mm.alerts.length);
  await p.keyboard.press('Escape'); await L.wait(p, 200);
  for (let i = 0; i < 3 && !(await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))); i++) { await p.keyboard.press('Escape'); await L.wait(p, 200); }
  await p.locator('.screen-pause').getByRole('button', { name: 'Quitter', exact: true }).click(); await L.wait(p, 300);
  await p.locator('.screen-overlay--visible').getByRole('button', { name: 'Quitter', exact: true }).last().click(); await L.wait(p, 600);
  const quit = await p.evaluate(() => ({ alerts: window.__mm.alerts.length, hidden: window.__mm.root.hidden }));
  await p.getByRole('button', { name: 'Mode survie', exact: true }).click(); await L.wait(p, 2500);
  await p.waitForFunction(() => window.arrowLoading && !window.arrowLoading.state().active && window.__world.tick > 0, null, { timeout: 60000 }); await L.wait(p, 800);
  const fresh = await p.evaluate(() => ({ alerts: window.__mm.alerts.length, zoom: window.__mm.zoomState().radius, spots: window.__mm.alertSpots.length }));
  check('nouvelle partie (Echap, Quitter, Mode survie) : alertes videes des la sortie, vue regionale de depart (36 cases) dans la nouvelle partie',
    pending > 0 && quit.alerts === 0 && quit.hidden && fresh.alerts === 0 && fresh.spots === 0 && fresh.zoom === 36, { avant: pending, quit, fresh });

  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
