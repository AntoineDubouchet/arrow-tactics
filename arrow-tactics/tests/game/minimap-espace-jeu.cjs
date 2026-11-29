// Tests EN JEU de la minimap et d'Espace (2026-11-20), run reelle graine 12345, carte de reference :
//  - minimap en bas a droite, sans recouvrir Construire, la barre des sorts, l'Inventaire ni le bloc Heros, a
//    1600 x 900 et a 1024 x 640 (ATTENTE ADAPTEE le 2026-11-22, G67, HUD V1 : la barre d'XP de la ville n'est plus
//    sous la minimap mais dans le bandeau superieur ; la minimap descend donc jusqu'au bord bas de la fenetre) ;
//  - nord en haut (le repere du Paladin monte quand il va au nord), trois etats du brouillard (visible plein,
//    explore assombri, inexplore noir), cadre de la camera ;
//  - aucune revelation : un ennemi en zone inexploree ou exploree hors vision n'a aucun repere ; un ennemi visible
//    en a un, et le perd des que sa case n'est plus visible (bien avant le retour de la brume affichee, 2 s) ;
//  - clic gauche et glisser : la camera va au point, zoom et orientation conserves, selection inchangee, aucun ordre ;
//    clic droit : rien ;
//  - Espace : camera sur l'Hotel de ville, zoom, orientation et selection (ou absence de selection) conserves, aucun
//    suivi ; Hotel de ville disparu : centre initial du camp ; sous la pause : rien ;
//  - cout mesure du rafraichissement (brouillard et dessin).
// Usage : node tests/run-game.mjs minimap-espace
// ADAPTE le 2026-11-21 (G63) : la Survie commence sans Heros ; PREPARATION : un Paladin est cree pour ce test juste apres
// le lancement (L.addTestHero, a l'ancienne place du Heros de depart, au niveau de la ville), puis selectionne par son
// portrait (camera qui le suit), comme l'etait le Heros de depart au lancement.
// ATTENTE ADAPTEE le 2026-11-27 (integration G84) : preparation et attentes liees au camp standard (cadrages, rayons de vision, positions relatives a l'Hotel de ville).
// Ce script garde son contrat sur le monde d'avant (camp standard), demande par `monde=` ; le monde de reference
// d'une partie ordinaire est couvert par construction-jeu, depart-jeu, depart-sans-heros-jeu et placement-jeu.
process.env.TEST_QUERY_EXTRA = [process.env.TEST_QUERY_EXTRA, 'monde='].filter(Boolean).join('&');
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1300) : ''}`); };

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  // PREPARATION (2026-11-21, G63) : Paladin cree pour ce test (la partie commence sans Heros), selectionne comme au lancement d avant.
  await L.addTestHero(p); await L.blur(p); await L.selectHero(p); await L.wait(p, 300);
  await p.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    for (const u of urls.filter((n) => n.includes('/src/ui/minimap.ts'))) { const M = (await import(u)).Minimap; const up = M.prototype.update; if (!up.__p) { M.prototype.update = function (...a) { window.__mm = this; return up.apply(this, a); }; M.prototype.update.__p = true; } }
    for (const e of window.__world.entities) if (e.team === 'enemy') e.stats.damage = 0;
    window.__hero = () => window.__world.entities.find((e) => e.hero && e.team === 'player');
    const canvas = () => document.querySelector('.minimap-canvas');
    // ATTENTE ADAPTEE le 2026-11-23 (minimap ronde a zoom) : le point du canvas est lu dans la transformation de la
    // minimap (Minimap.canvasOf / clientOf : centre et rayon de la vue dessinee) ; avant, la carte entiere remplissait
    // le canvas et le test recalculait cette correspondance lineaire lui-meme.
    /** Pixel du canvas affiche sous le point monde, et couleur moyenne d'un petit carre autour. */
    window.__mmAt = (x, z, r = 1) => { const c = canvas(); const q = window.__mm.canvasOf(x, z); const px = Math.round(q.x), pz = Math.round(q.z); const d = c.getContext('2d').getImageData(px - r, pz - r, 2 * r + 1, 2 * r + 1).data; let R = 0, G = 0, B = 0; for (let i = 0; i < d.length; i += 4) { R += d[i]; G += d[i + 1]; B += d[i + 2]; } const n = d.length / 4; return { px, pz, rgb: [Math.round(R / n), Math.round(G / n), Math.round(B / n)] }; };
    /** Point ecran (client) du point monde sur la minimap. */
    window.__mmClient = (x, z) => window.__mm.clientOf(x, z);
    /** Pixels « rouge ennemi » dans un carre autour du point monde. */
    window.__mmRed = (x, z, r = 5) => { const c = canvas(); const q = window.__mm.canvasOf(x, z); const px = Math.round(q.x), pz = Math.round(q.z); const d = c.getContext('2d').getImageData(px - r, pz - r, 2 * r + 1, 2 * r + 1).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 120 && d[i + 2] < 110) n++; return n; };
    // Selection d'unites lue par ses constructeurs selectionnes (Heros, Villageois) et le batiment inspecte.
    window.__sel = () => JSON.stringify({ unites: window.arrowInspection.builders().slice().sort(), batiment: window.arrowInspection.primary() });
  });
  await p.waitForFunction(() => !!window.__mm && window.__mm.stats.draws > 2, null, { timeout: 10000 });
  const boxes = () => p.evaluate(() => { const b = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x0: Math.round(r.left), y0: Math.round(r.top), x1: Math.round(r.right), y1: Math.round(r.bottom) }; }; return { w: innerWidth, h: innerHeight, minimap: b('.minimap'), build: b('.build-menu-button'), spells: b('.hero-actions'), hero: b('.hero-block'), xp: b('.hero-xp'), inventory: b('.hud-inventory-button') }; });
  const overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  // HUD V1 (G67) : la minimap touche le bas de la fenetre (marge de 8 px au moins) ; la barre d'XP de la ville est en haut a gauche.
  const placed = (B) => B.minimap.x1 <= B.w - 8 && B.minimap.x0 > B.w / 2 && B.minimap.y1 <= B.h - 8 && B.minimap.y0 > B.h / 2 && B.xp.y1 < B.h / 4 && B.xp.x1 < B.w / 2 && !['build', 'spells', 'hero', 'xp', 'inventory'].some((k) => overlap(B.minimap, B[k])) && B.minimap.x0 - B.build.x1 >= 8;

  // ---- 1. Emplacement aux deux resolutions.
  const b1600 = await boxes();
  await p.screenshot({ path: L.OUT + 'minimap-1600.png' });
  await p.setViewportSize({ width: 1024, height: 640 }); await L.wait(p, 700);
  const b1024 = await boxes();
  await p.screenshot({ path: L.OUT + 'minimap-1024.png' });
  await p.setViewportSize({ width: 1600, height: 900 }); await L.wait(p, 700);
  check('minimap en bas a droite (barre d XP de la ville en haut a gauche), sans recouvrir Construire, les sorts, l Inventaire ni le bloc Heros, a 1600 x 900 et a 1024 x 640', placed(b1600) && placed(b1024), { '1600': b1600.minimap, '1024': b1024.minimap, build1024: b1024.build, heros1024: b1024.hero });

  // ---- 2. Brouillard : trois etats ; reperes ; nord en haut.
  const fogPts = await p.evaluate(() => {
    const fog = window.__R.fog, t = window.__mm.terrain; const ents = window.__world.entities.filter((e) => e.alive);
    const find = (st, R = 2, from = 10, away = null) => { for (let d = from; d < 46; d += 1) for (let i = 0; i < 48; i++) { const x = Math.round(Math.cos(i / 48 * 6.283) * d) + 0.5, z = Math.round(Math.sin(i / 48 * 6.283) * d) + 0.5; const cx = x - 0.5 - t.minX, cz = z - 0.5 - t.minZ; if (cx < 2 || cz < 2 || cx >= t.width - 2 || cz >= t.height - 2 || !t.inside[cz * t.width + cx]) continue; let ok = true; for (let dz = -R; dz <= R && ok; dz++) for (let dx = -R; dx <= R; dx++) if (fog.stateAt(x + dx, z + dz) !== st) { ok = false; break; } if (ok && ents.every((e) => Math.hypot(e.x - x, e.z - z) > 5) && (!away || Math.hypot(away.x - x, away.z - z) > 16)) return { x, z }; } return null; };
    // L'anneau explore hors vision du depart est etroit (entre la vision du camp, 21, et le disque de 25) : carre de 3 cases.
    const explore = find(1, 1);
    // Point noir loin du point explore (une source de vision de test y sera posee, rayon 6).
    return { visible: find(2), explore, inexplore: find(0, 2, 30, explore) };
  });
  await L.wait(p, 400);
  const fogCol = await p.evaluate((pts) => Object.fromEntries(Object.entries(pts).map(([k, v]) => [k, v ? window.__mmAt(v.x, v.z).rgb : null])), fogPts);
  const lum = (c) => c[0] + c[1] + c[2];
  check('brouillard sur la minimap : inexplore noir, explore hors vision assombri, visible plein (etats de la grille de jeu)',
    !!fogCol.visible && !!fogCol.explore && !!fogCol.inexplore && lum(fogCol.inexplore) < 60 && lum(fogCol.explore) > 90 && lum(fogCol.visible) > lum(fogCol.explore) * 1.4, { points: fogPts, couleurs: fogCol });
  const marks = await p.evaluate(() => { const h = window.__hero(); const hall = window.__world.entities.find((e) => e.alive && e.unitId === 'townhall'); return { hero: window.__mmAt(h.x, h.z, 0), hall: window.__mmAt(hall.x, hall.z, 0), heroPos: [h.x, h.z], hallPos: [hall.x, hall.z] }; });
  const gold = (c) => c[0] > 200 && c[1] > 150 && c[2] < 140, blue = (c) => c[2] > 160 && c[0] < 120;
  // Nord en haut : le Paladin marche au nord (z decroissant), son repere monte.
  const hero = await p.evaluate(() => window.__hero().id);
  const y0 = marks.hero.pz;
  await p.evaluate((id) => window.__world.issueCommand({ kind: 'move', entityIds: [id], x: 0.5, z: -14 }), hero);
  await p.waitForFunction((id) => window.__world.getById(id).order.type === 'move', hero, { timeout: 5000 });
  await p.waitForFunction((id) => window.__world.getById(id).order.type !== 'move', hero, { timeout: 30000 }); await L.wait(p, 300);
  const north = await p.evaluate(() => { const h = window.__hero(); return { at: window.__mmAt(h.x, h.z, 0), z: h.z }; });
  check('reperes : Paladin (losange dore) et Hotel de ville (carre bleu) distincts a leur position ; nord en haut : le repere du Paladin monte quand il marche au nord',
    gold(marks.hero.rgb) && blue(marks.hall.rgb) && gold(north.at.rgb) && north.at.pz < y0 - 8 && north.z < -10, { heros: marks.hero, hotel: marks.hall, apresMarche: north });

  // ---- 3. Aucune revelation : ennemis en zone noire et en zone grise sans repere ; visible : repere, perdu des la perte de vision.
  const foes = await p.evaluate((pts) => {
    const w = window.__world; const mk = (x, z) => { const e = w.spawn('maraudeur', 'enemy', x, z); e.stats = { ...e.stats, aggroRange: 0, moveSpeed: 0, damage: 0, maxHp: 100000 }; e.hp = 100000; e.order = { type: 'guard' }; return e.id; };
    // Source de vision dediee (Fantassin immobile) dans la zone exploree hors vision ; l'ennemi teste est a 2 cases.
    const src = w.spawn('fantassin', 'player', pts.explore.x, pts.explore.z); src.stats = { ...src.stats, aggroRange: 0, moveSpeed: 0 }; src.order = { type: 'guard' };
    return { noir: mk(pts.inexplore.x, pts.inexplore.z), src: src.id, vu: mk(pts.explore.x + 2, pts.explore.z) };
  }, fogPts);
  await L.wait(p, 700);
  const seen = await p.evaluate(([f, pts]) => { const w = window.__world, fog = window.__R.fog; const e = w.getById(f.vu); return { noirRouge: window.__mmRed(pts.inexplore.x, pts.inexplore.z), noirEtat: fog.stateAt(pts.inexplore.x, pts.inexplore.z), vuRouge: window.__mmRed(e.x, e.z), vuVisible: fog.isVisible(e.x, e.z) }; }, [foes, fogPts]);
  // La source disparait : la case n'est plus visible (etat de jeu), mais le brouillard AFFICHE la garde claire 2 s.
  await p.evaluate((f) => { const e = window.__world.getById(f.src); e.alive = false; e.hp = 0; }, foes);
  await L.wait(p, 350);
  const lost = await p.evaluate(([f]) => { const w = window.__world, fog = window.__R.fog; const e = w.getById(f.vu); const img = fog.texture.image; const i = (Math.floor(e.z - fog.minZ) * img.width + Math.floor(e.x - fog.minX)) * 4; return { rouge: window.__mmRed(e.x, e.z), visible: fog.isVisible(e.x, e.z), etat: fog.stateAt(e.x, e.z), brouillardAfficheEncoreClair: img.data[i] > 128 }; }, [foes]);
  check('aucune revelation : ennemi en zone inexploree sans repere (case noire) ; ennemi visible : repere rouge ; sa case n est plus visible : repere retire en moins de 0,4 s, alors que le brouillard affiche la garde encore claire (delai de 2 s)',
    seen.noirRouge === 0 && seen.noirEtat === 0 && seen.vuVisible && seen.vuRouge >= 4 && !lost.visible && lost.etat === 1 && lost.rouge === 0 && lost.brouillardAfficheEncoreClair, { seen, lost });
  await p.screenshot({ path: L.OUT + 'minimap-ennemis.png' });
  await p.evaluate((f) => { for (const id of [f.noir, f.vu]) { const e = window.__world.getById(id); e.alive = false; e.hp = 0; } }, foes);

  // ---- 4. Clic et glisser : camera au point, zoom / orientation / selection conserves, aucun ordre ; clic droit : rien.
  await L.selectHero(p); await L.wait(p, 200);
  await L.setView(p, { viewHeight: 17, yawDeg: 40, pitchDeg: 50 }); await L.wait(p, 200);
  const before = await p.evaluate(() => ({ view: window.__R.getViewState(), sel: window.__sel(), order: window.__hero().order.type, pos: [window.__hero().x, window.__hero().z] }));
  const target = { x: 18.5, z: 12.5 };
  const c1 = await p.evaluate((t) => window.__mmClient(t.x, t.z), target);
  await p.mouse.click(c1.x, c1.y); await L.wait(p, 300);
  const afterClick = await p.evaluate(() => ({ view: window.__R.getViewState(), sel: window.__sel(), order: window.__hero().order.type, pos: [window.__hero().x, window.__hero().z] }));
  const camOk = (v, t, tol) => Math.hypot(v.targetX - t.x, v.targetZ - t.z) <= tol;
  check('clic gauche sur la minimap : camera centree sur le point clique (a 1 case pres), zoom, pivot et inclinaison conserves, selection inchangee, Heros sans nouvel ordre',
    camOk(afterClick.view, target, 1) && afterClick.view.viewHeight === 17 && afterClick.view.yawDeg === 40 && afterClick.view.pitchDeg === 50 && afterClick.sel === before.sel && before.sel.includes(String(hero)) && afterClick.order === before.order && Math.hypot(afterClick.pos[0] - before.pos[0], afterClick.pos[1] - before.pos[1]) < 0.05,
    { cible: target, vue: afterClick.view, selection: afterClick.sel, ordre: afterClick.order });
  const target2 = { x: -20.5, z: -9.5 };
  // ATTENTE ADAPTEE le 2026-11-24 (G71, minimap redessinee) : sur la carte de reference la vue de depart est desormais regionale (palier 36)
  // et suit la camera : apres le clic, la cible est au centre du disque ; son point ecran est relu avant le glisser.
  const c1b = await p.evaluate((t) => window.__mmClient(t.x, t.z), target);
  const c2 = await p.evaluate((t) => window.__mmClient(t.x, t.z), target2);
  c1.x = c1b.x; c1.y = c1b.y;
  await p.mouse.move(c1.x, c1.y); await p.mouse.down(); await p.mouse.move((c1.x + c2.x) / 2, (c1.y + c2.y) / 2, { steps: 4 });
  const mid = await L.view(p);
  await p.mouse.move(c2.x, c2.y, { steps: 4 }); await p.mouse.up(); await L.wait(p, 200);
  const afterDrag = await p.evaluate(() => ({ view: window.__R.getViewState(), sel: window.__sel(), order: window.__hero().order.type }));
  check('glisser sur la minimap : la camera suit le curseur jusqu au point de relachement, selection et ordre inchanges',
    camOk(mid, { x: (target.x + target2.x) / 2, z: (target.z + target2.z) / 2 }, 1.5) && camOk(afterDrag.view, target2, 1) && afterDrag.sel === before.sel && afterDrag.order === before.order, { milieu: [mid.targetX, mid.targetZ], fin: [afterDrag.view.targetX, afterDrag.view.targetZ] });
  await p.mouse.click(c1.x, c1.y, { button: 'right' }); await L.wait(p, 400);
  const afterRight = await p.evaluate(() => ({ view: window.__R.getViewState(), sel: window.__sel(), order: window.__hero().order.type, pos: [window.__hero().x, window.__hero().z] }));
  check('clic droit sur la minimap (Heros selectionne) : aucun ordre vers le terrain situe derriere, camera et selection inchangees',
    afterRight.order === before.order && afterRight.sel === before.sel && camOk(afterRight.view, target2, 1) && Math.hypot(afterRight.pos[0] - before.pos[0], afterRight.pos[1] - before.pos[1]) < 0.05, afterRight);
  // ATTENTE ADAPTEE le 2026-11-24 (G71, minimap redessinee) : le cadre est un trait fin et discret (plus un blanc franc) : verifie a sa GEOMETRIE — au
  // milieu de chaque cote du quadrilatere vu par la camera (dans le disque), le trait est plus clair que la carte
  // a 5 px de part et d'autre.
  const frame = await p.evaluate(() => {
    const m = window.__mm; const c = document.querySelector('.minimap-canvas'); const ctx = c.getContext('2d'); const half = c.width / 2;
    const quad = m.frame().view; if (!quad) return { cotes: 0, vus: 0 };
    const lum = (x, z) => { let best = 0; const d = ctx.getImageData(Math.round(x) - 1, Math.round(z) - 1, 3, 3).data; for (let i = 0; i < d.length; i += 4) best = Math.max(best, d[i] + d[i + 1] + d[i + 2]); return best; };
    let seen = 0, drawn = 0;
    for (let i = 0; i < 4; i++) {
      const a = m.canvasOf(quad[i].x, quad[i].z), b = m.canvasOf(quad[(i + 1) % 4].x, quad[(i + 1) % 4].z);
      for (const t of [0.35, 0.5, 0.65]) {
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        if (Math.hypot(x - half, z - half) > half - 12) continue;
        const nx = -(b.z - a.z), nz = b.x - a.x, n = Math.hypot(nx, nz) || 1;
        seen++;
        if (lum(x, z) > Math.max(lum(x + (nx / n) * 5, z + (nz / n) * 5), lum(x - (nx / n) * 5, z - (nz / n) * 5)) + 40) drawn++;
      }
    }
    return { cotes: drawn, vus: seen };
  });
  check('cadre de la zone vue par la camera : trait clair dessine sur les cotes du quadrilatere vu par la camera (geometrie exacte)', frame.vus >= 3 && frame.cotes >= frame.vus * 0.6, frame);

  // ---- 5. Espace : Hotel de ville, zoom / orientation / selection conserves ; sans selection ; sous la pause ; sans Hotel de ville.
  const hall = await p.evaluate(() => { const e = window.__world.entities.find((x) => x.alive && x.unitId === 'townhall'); return { id: e.id, x: e.x, z: e.z }; });
  await L.blur(p); await p.mouse.move(800, 380);
  const s0 = await p.evaluate(() => ({ view: window.__R.getViewState(), sel: window.__sel() }));
  await p.keyboard.press('Space'); await L.wait(p, 300);
  const s1 = await p.evaluate(() => ({ view: window.__R.getViewState(), sel: window.__sel() }));
  // Aucun suivi : le Heros marche, la camera reste sur la ville.
  await p.evaluate((id) => { const h = window.__world.getById(id); window.__world.issueCommand({ kind: 'move', entityIds: [id], x: h.x + 5, z: h.z }); }, hero); await L.wait(p, 1500);
  const s1b = await p.evaluate(() => ({ view: window.__R.getViewState(), sel: window.__sel() }));
  check('Espace (Heros selectionne) : camera sur l Hotel de ville, hauteur 17, pivot 40, inclinaison 50 conserves, selection inchangee (Heros), aucun suivi du Heros ensuite',
    camOk(s1.view, hall, 0.3) && s1.view.viewHeight === 17 && s1.view.yawDeg === 40 && s1.view.pitchDeg === 50 && s1.sel === s0.sel && s0.sel.includes(String(hero)) && camOk(s1b.view, hall, 0.3), { avant: s0.view, apres: s1.view, selection: s1.sel });
  // Sans selection.
  const NONE = J({ unites: [], batiment: null });
  await L.setView(p, { targetX: 15, targetZ: 15 }); await p.keyboard.press('Escape'); await L.wait(p, 200);
  const none0 = await p.evaluate(() => ({ sel: window.__sel(), pause: !!document.querySelector('.screen-pause.screen-overlay--visible') }));
  await p.keyboard.press('Space'); await L.wait(p, 300);
  const none1 = await p.evaluate(() => ({ view: window.__R.getViewState(), sel: window.__sel(), primary: window.arrowInspection.primary() }));
  check('Espace sans selection : camera sur l Hotel de ville, toujours aucune selection (ni Heros ni Hotel de ville)', none0.sel === NONE && !none0.pause && camOk(none1.view, hall, 0.3) && none1.sel === NONE && none1.primary === null, { none0, none1: { sel: none1.sel, primary: none1.primary } });
  // Sous la pause : rien.
  await L.setView(p, { targetX: 15, targetZ: 15 }); await p.keyboard.press('Escape'); await L.wait(p, 300);
  const paused = await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'));
  await p.keyboard.press('Space'); await L.wait(p, 200);
  const underPause = await L.view(p);
  await p.keyboard.press('Escape'); await L.wait(p, 300);
  check('Espace sous le menu Pause : rien', paused && camOk(underPause, { x: 15, z: 15 }, 0.3), { paused, vue: [underPause.targetX, underPause.targetZ] });
  // Hotel de ville disparu : centre initial du camp.
  const camp = await p.evaluate((id) => { const e = window.__world.getById(id); e.alive = false; e.hp = 0; const m = window.__maps.at(-1); return { x: m.ballista.x, z: m.ballista.z }; }, hall.id);
  await L.setView(p, { targetX: -12, targetZ: 14 }); await L.blur(p);
  await p.keyboard.press('Space'); await L.wait(p, 300);
  const noHall = await L.view(p);
  check('Espace sans Hotel de ville : repli sur le centre initial du camp', camOk(noHall, camp, 0.3), { camp, vue: [noHall.targetX, noHall.targetZ] });

  // ---- 6. Cout mesure (camera et Heros en mouvement pendant 3 s).
  const cost = await p.evaluate(async (id) => {
    const m = window.__mm; const h = window.__world.getById(id); window.__world.issueCommand({ kind: 'move', entityIds: [id], x: h.x - 10, z: h.z - 10 });
    const fog = [], draw = []; let lastFog = m.stats.fogRuns, lastDraw = m.stats.draws; const t0 = performance.now(); let frames = 0;
    await new Promise((res) => { const f = () => { frames++; if (m.stats.fogRuns !== lastFog) { lastFog = m.stats.fogRuns; fog.push(m.stats.fogMs); } if (m.stats.draws !== lastDraw) { lastDraw = m.stats.draws; draw.push(m.stats.drawMs); } if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    const avg = (a) => +(a.reduce((s, v) => s + v, 0) / Math.max(1, a.length)).toFixed(3), max = (a) => +Math.max(0, ...a).toFixed(3);
    return { images: frames, brouillard: { fois: fog.length, moyMs: avg(fog), maxMs: max(fog) }, dessin: { fois: draw.length, moyMs: avg(draw), maxMs: max(draw) }, parSecondeMs: +((fog.reduce((s, v) => s + v, 0) + draw.reduce((s, v) => s + v, 0)) / 3).toFixed(2), cases: m.terrain.width * m.terrain.height };
  }, hero);
  check('cout : brouillard relu au plus 5 fois par seconde, dessin au plus 10 fois par seconde, moins de 20 ms de travail par seconde au total', cost.brouillard.fois <= 16 && cost.dessin.fois <= 31 && cost.parSecondeMs < 20, cost);
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
