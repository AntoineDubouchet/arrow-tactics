// Test EN JEU du gel des premieres selections (2026-11-23) : vignettes et fiches PREPAREES au lancement.
// Profil neuf (navigateur lance par le test), run reelle graine 12345, carte de reference. Unites figees (PREPARATION).
//  1. lancement : vignettes du catalogue preparees derriere l'ecran (un seul moteur de rendu auxiliaire), temps releve ;
//  2. premiers clics sur une unite, un batiment, une ressource, un autre exemplaire, une variante (Maison B), un
//     gisement d'or, un type absent au depart (Archer pose par le crochet de test, comme une unite recrutee), un
//     ennemi : fiche et vignette affichees, AUCUN rendu de vignette ni moteur de rendu cree par la selection, plus
//     longue image apres le clic < 120 ms ;
//  3. deuxieme partie (Echap, Quitter, Mode survie) : aucune vignette refaite (cache de la session).
// Usage : node tests/run-game.mjs vignettes-gel
const L = require('./lib.cjs');
const J = JSON.stringify;
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1400) : ''}`); };
const MAX_FRAME_MS = 120;

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  const stats = () => p.evaluate(() => window.arrowThumbnails.stats());
  const prep = await stats();
  check('lancement : vignettes du catalogue preparees derriere l ecran (au moins 40), un seul moteur de rendu auxiliaire, fiches preparees',
    !!prep.preparation && prep.preparation.added >= 40 && prep.contexts === 1 && prep.onDemand === 0 && prep.preparation.panelsMs > 0,
    { preparation: prep.preparation, rendus: prep.renders, moteurs: prep.contexts, renduMs: Math.round(prep.renderMs) });
  await p.evaluate(() => {
    for (const e of window.__world.entities) if (!e.isBuilding) { e.order = { type: 'guard' }; e.stats.aggroRange = 0; e.stats.moveSpeed = 0; e.stats.damage = 0; if (e.worker) e.worker.autoRetryIn = 1e9; }
    window.__gaps = [];
    let last = performance.now();
    const f = () => { const n = performance.now(); window.__gaps.push([n, n - last]); last = n; requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  const toScreen = (x, z, lift) => p.evaluate(([x, z, lift]) => window.__toScreen(x, z, window.__S.surfaceY(x, z) + lift), [x, z, lift]);
  const clear = async () => { await p.keyboard.press('Escape'); await L.wait(p, 150); if (await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))) { await p.keyboard.press('Escape'); await L.wait(p, 200); } };
  const rows = [];
  const clickOn = async (label, x, z, lift, title) => {
    await clear();
    await L.setView(p, { targetX: x, targetZ: z, viewHeight: 12 }); await p.mouse.move(800, 70); await L.wait(p, 700);
    const s = await toScreen(x, z, lift);
    const before = await stats();
    const t = await p.evaluate(() => performance.now());
    await p.mouse.click(s.x, s.y); await L.wait(p, 900);
    const r = await p.evaluate((t) => { const g = window.__gaps.filter(([n]) => n > t && n < t + 800).map(([, d]) => d); const img = document.querySelector('.entity-info-illustration img'); return { maxImageMs: Math.round(Math.max(0, ...g)), fiche: document.querySelector('.entity-info-title')?.textContent ?? null, vignette: !!img && !img.hidden && img.complete && img.naturalWidth > 0 }; }, t);
    const after = await stats();
    rows.push({ clic: label, ...r, attendu: title.test(r.fiche ?? ''), rendus: after.renders - before.renders, aLaDemande: after.onDemand - before.onDemand, moteurs: after.contexts - before.contexts });
  };
  const w = await p.evaluate(() => {
    const W = window.__world; const th = W.entities.find((e) => e.unitId === 'townhall');
    const near = (res) => [...W.resourceNodes.values()].filter((n) => n.resource === res).sort((a, b) => Math.hypot(a.x - th.x, a.z - th.z) - Math.hypot(b.x - th.x, b.z - th.z));
    return { vil: W.entities.filter((e) => e.unitId === 'villageois').map((e) => [e.x, e.z]), houses: W.entities.filter((e) => e.unitId === 'house').map((e) => [e.x, e.z]), th: [th.x, th.z], tree: [near('wood')[0].x, near('wood')[0].z], gold: [near('gold')[0].x, near('gold')[0].z] };
  });
  await clickOn('1re unite (Villageois)', ...w.vil[0], 0.5, /^Villageois/);
  await clickOn('1er batiment (Maison)', ...w.houses[0], 1.0, /^Maison/);
  await clickOn('1re ressource (arbre)', ...w.tree, 1.0, /^Arbre/);
  await clickOn('autre Villageois', ...w.vil[1], 0.5, /^Villageois/);
  await clickOn('autre Maison (variante B)', ...w.houses[1], 1.0, /^Maison/);
  await clickOn('gisement d or', ...w.gold, 0.25, /or/);
  const extra = await p.evaluate((th) => { const W = window.__world; const a = W.spawn('archer', 'player', th[0] + 6.5, th[1] + 6.5); a.order = { type: 'guard' }; a.stats.moveSpeed = 0; const e = W.spawn('maraudeur', 'enemy', th[0] - 6.5, th[1] + 6.5); e.order = { type: 'guard' }; e.stats.moveSpeed = 0; e.stats.aggroRange = 0; e.stats.damage = 0; return { a: [a.x, a.z], e: [e.x, e.z] }; }, w.th);
  await L.wait(p, 600);
  await clickOn('Archer (absent au depart)', ...extra.a, 0.5, /^Archer/);
  await clickOn('Maraudeur adverse', ...extra.e, 0.5, /^Maraudeur/);
  console.table(rows);
  check(`premieres selections (unite, batiment, ressource, autre exemplaire, variante, or, type absent au depart, ennemi) : fiche et vignette affichees, aucun rendu de vignette ni moteur de rendu declenche, plus longue image < ${MAX_FRAME_MS} ms`,
    rows.every((r) => r.attendu && r.vignette && r.rendus === 0 && r.aLaDemande === 0 && r.moteurs === 0 && r.maxImageMs < MAX_FRAME_MS), rows.map((r) => [r.clic, r.maxImageMs, r.rendus, r.fiche]));

  // ---- Deuxieme partie : cache reutilise.
  await clear();
  await p.keyboard.press('Escape'); await L.wait(p, 200);
  for (let i = 0; i < 3 && !(await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))); i++) { await p.keyboard.press('Escape'); await L.wait(p, 200); }
  await p.locator('.screen-pause').getByRole('button', { name: 'Quitter', exact: true }).click(); await L.wait(p, 300);
  await p.locator('.screen-overlay--visible').getByRole('button', { name: 'Quitter', exact: true }).last().click(); await L.wait(p, 600);
  const before2 = await stats();
  await p.getByRole('button', { name: 'Mode survie', exact: true }).click(); await L.wait(p, 500);
  await p.waitForFunction(() => window.arrowLoading && !window.arrowLoading.state().active && window.__world.tick > 0, null, { timeout: 60000 }); await L.wait(p, 500);
  const after2 = await stats();
  check('deuxieme partie : aucune vignette refaite (cache de la session), aucun moteur de rendu cree',
    after2.preparation.added === 0 && after2.renders === before2.renders && after2.contexts === before2.contexts, { preparation: after2.preparation });

  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
