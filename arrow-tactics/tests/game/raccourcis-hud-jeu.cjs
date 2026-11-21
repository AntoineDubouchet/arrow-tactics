// Tests EN JEU des retours HUD du 2026-11-20 (run reelle graine 12345) :
//  - carte du Paladin allegee a l'ecran de choix (plus de statistiques, de mana ni de sorts ; pas de grand vide) ;
//  - surbrillance clavier des boutons a raccourci (Inventaire I, Construire B, sorts 1 a 6) : meme style calcule
//    que le survol, appui bref perceptible (>= 150 ms), maintien, repetition du clavier sans action repetee,
//    relachement, perte de focus et onglet masque, changement de contexte (pause), combinaison survol + clavier ;
//  - touche B : exactement le bouton Construire (rien si grise, ouverture / fermeture sinon, Maj+B sans effet,
//    sous la pause sans effet), camera et selection intactes, raccourci affiche sur le bouton ;
//  - sort actif lu sur la simulation : Tourbillon eclaire pendant tout son effet (lance au clavier puis a la souris,
//    touche relachee, souris ailleurs), Soin eclaire pendant son incantation (finie, puis interrompue), rien pour un
//    lancement refuse (recharge, mana), survol toujours actif.
// Usage : node tests/run-game.mjs raccourcis-hud (ou VITE_BASE=http://localhost:5173/ node tests/game/raccourcis-hud-jeu.cjs)
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1200) : ''}`); };
const GOLD = 'rgb(232, 193, 92)';

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openPage(ctx, '?seed=12345', errors);

  // ---- 1. Ecran de choix du Heros.
  await p.getByRole('button', { name: 'Mode survie', exact: true }).click(); await L.wait(p, 600);
  const card = await p.evaluate(() => {
    const c = document.querySelector('.hero-select-card'); const panel = document.querySelector('.hero-select-panel');
    const r = c.getBoundingClientRect();
    const bottom = Math.max(...[...c.children].map((k) => k.getBoundingClientRect().bottom));
    return { kids: [...c.children].map((k) => k.className), text: c.innerText.replace(/\s+/g, ' ').trim(), h: Math.round(r.height), videBas: Math.round(r.bottom - bottom),
      selection: c.classList.contains('hero-select-card--selected'), listes: c.querySelectorAll('ul, li').length, panneau: Math.round(panel.getBoundingClientRect().height),
      retour: document.querySelector('.hero-select-back')?.textContent, lancer: document.querySelector('.hero-select-launch')?.textContent };
  });
  await p.screenshot({ path: L.OUT + 'hud-choix-heros.png' });
  check('choix du Heros : portrait, « Paladin », « Combattant robuste… », carte selectionnee, Retour / Lancer la partie ; ni PV, degats, mana, ni Soin / Tourbillon ; pas de grand vide sous le texte',
    J(card.kids) === J(['hero-portrait hero-select-portrait', 'hero-select-name', 'hero-select-description']) && card.text.startsWith('Paladin Combattant robuste')
      && !/PV|Dégâts|Mana|mana|Soin|Tourbillon/.test(card.text) && card.selection && card.listes === 0 && card.videBas <= 16 && card.retour === 'Retour' && card.lancer === 'Lancer la partie', card);

  await p.locator('.hero-select-launch').click(); await L.wait(p, 2100);
  await p.waitForFunction(() => window.__world && window.__world.tick > 0 && window.arrowLoading && !window.arrowLoading.state().active, null, { timeout: 60000 }); await L.wait(p, 700);
  await L.overlays(p, false);
  await p.evaluate(() => {
    for (const e of window.__world.entities) if (e.team === 'enemy') e.stats.damage = 0;
    window.__hero = () => window.__world.entities.find((e) => e.hero && e.team === 'player');
    window.__look = (sel) => { const el = document.querySelector(sel); const cs = getComputedStyle(el); return { key: el.classList.contains('hud-key-held'), active: el.classList.contains('hero-action-slot--active'), border: cs.borderTopColor, shadow: cs.boxShadow, disabled: !!el.disabled, hover: el.matches(':hover'), focus: el.matches(':focus-visible') }; };
    window.__invOpen = () => { const r = document.querySelector('.hero-inventory'); return !!r && !r.hidden && getComputedStyle(r).display !== 'none'; };
    window.__buildOpen = () => !document.querySelector('.build-menu-panel').hidden;
    // Compteurs d'ouvertures / fermetures REELLES (attribut hidden qui change de valeur ; le menu Construire grise
    // le reecrit a chaque image sans le changer).
    window.__toggles = { inv: 0, build: 0 };
    const count = (key, el) => new MutationObserver((ms) => { for (const m of ms) if ((m.oldValue !== null) !== el.hasAttribute('hidden')) window.__toggles[key]++; }).observe(el, { attributes: true, attributeOldValue: true, attributeFilter: ['hidden'] });
    count('inv', document.querySelector('.hero-inventory'));
    count('build', document.querySelector('.build-menu-panel'));
    // Duree de surbrillance : heure de chaque ajout / retrait de la classe.
    window.__classLog = [];
    for (const sel of ['.hud-inventory-button', '.build-menu-button']) new MutationObserver(() => window.__classLog.push({ sel, t: performance.now(), on: document.querySelector(sel).classList.contains('hud-key-held') })).observe(document.querySelector(sel), { attributes: true, attributeFilter: ['class'] });
  });
  const center = { x: 800, y: 380 };
  await p.mouse.move(center.x, center.y); await L.blur(p);
  // Selection vide (Construire grise) : Echap la vide si besoin.
  if ((await p.evaluate(() => window.arrowInspection.builders().length)) > 0) { await p.keyboard.press('Escape'); await L.wait(p, 200); }

  // ---- 2. Style de reference : survol de l'Inventaire.
  const idle = await p.evaluate(() => window.__look('.hud-inventory-button'));
  await p.hover('.hud-inventory-button'); await L.wait(p, 120);
  const hover = await p.evaluate(() => window.__look('.hud-inventory-button'));
  await p.mouse.move(center.x, center.y); await L.wait(p, 120);
  check('reference : le survol de l Inventaire donne contour et halo dores (la regle commune des boutons)', hover.border === GOLD && hover.shadow.includes(GOLD) && idle.border !== GOLD && !idle.shadow.includes(GOLD), { idle, hover });

  // ---- 3. Appui bref (I) : retour perceptible, puis retrait ; inventaire ouvert une fois.
  await p.evaluate(() => { window.__classLog = []; window.__toggles.inv = 0; window.__t0 = performance.now(); });
  await p.keyboard.press('i');
  const tap = await p.evaluate(() => window.__look('.hud-inventory-button'));
  await L.wait(p, 450);
  const tapAfter = await p.evaluate(() => ({ look: window.__look('.hud-inventory-button'), log: window.__classLog.filter((e) => e.sel === '.hud-inventory-button').map((e) => ({ on: e.on, t: Math.round(e.t - window.__t0) })), inv: window.__invOpen(), toggles: window.__toggles.inv }));
  const onAt = tapAfter.log.find((e) => e.on)?.t, offAt = tapAfter.log.find((e) => !e.on)?.t;
  check('appui bref sur I : meme contour et halo que le survol (souris ailleurs), visibles au moins 150 ms puis retires ; inventaire ouvert une seule fois',
    tap.key && tap.border === hover.border && tap.shadow === hover.shadow && !tap.hover && offAt - onAt >= 145 && offAt - onAt < 400 && !tapAfter.look.key && tapAfter.look.border === idle.border && tapAfter.inv && tapAfter.toggles === 1,
    { tap: { key: tap.key, border: tap.border }, dureeMs: offAt - onAt, apres: { key: tapAfter.look.key, border: tapAfter.look.border }, inv: tapAfter.inv, toggles: tapAfter.toggles });
  await p.keyboard.press('i'); await L.wait(p, 300);

  // ---- 4. Maintien de I avec repetition du clavier : allume tout le long, une seule ouverture ; relachement net.
  await p.evaluate(() => { window.__toggles.inv = 0; });
  await p.keyboard.down('i'); await L.wait(p, 80);
  const held = [];
  for (let i = 0; i < 10; i++) { await p.keyboard.down('i'); await L.wait(p, 60); held.push(await p.evaluate(() => window.__look('.hud-inventory-button').key)); }
  await L.wait(p, 300);
  const heldLate = await p.evaluate(() => ({ look: window.__look('.hud-inventory-button'), inv: window.__invOpen(), toggles: window.__toggles.inv }));
  await p.keyboard.up('i'); await L.wait(p, 60);
  const released = await p.evaluate(() => ({ look: window.__look('.hud-inventory-button'), inv: window.__invOpen() }));
  check('I maintenue (10 repetitions du clavier) : surbrillance continue, inventaire ouvert UNE fois (aucune ouverture / fermeture en boucle) ; au relachement, surbrillance retiree, inventaire reste ouvert',
    held.every(Boolean) && heldLate.look.key && heldLate.look.border === GOLD && heldLate.inv && heldLate.toggles === 1 && !released.look.key && released.look.border === idle.border && released.inv,
    { held, toggles: heldLate.toggles, relache: { key: released.look.key, border: released.look.border }, inv: released.inv });
  await p.keyboard.press('i'); await L.wait(p, 350);

  // ---- 5. Survol + clavier : relacher I ne retire pas le survol.
  await p.hover('.hud-inventory-button'); await L.wait(p, 100);
  await p.keyboard.press('i'); await L.wait(p, 450);
  const both = await p.evaluate(() => window.__look('.hud-inventory-button'));
  await p.mouse.move(center.x, center.y); await L.wait(p, 120);
  const leave = await p.evaluate(() => window.__look('.hud-inventory-button'));
  check('survol + clavier : apres le relachement de I, la souris toujours dessus garde le contour dore ; la souris partie, plus rien',
    !both.key && both.hover && both.border === GOLD && !leave.hover && !leave.key && leave.border === idle.border, { both, leave: { border: leave.border, key: leave.key } });
  await p.keyboard.press('i'); await L.wait(p, 350);

  // ---- 6. Perte de focus et onglet masque pendant un maintien : aucun contour bloque.
  await p.keyboard.down('i'); await L.wait(p, 250);
  const beforeBlur = await p.evaluate(() => window.__look('.hud-inventory-button').key);
  await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await L.wait(p, 50);
  const afterBlur = await p.evaluate(() => window.__look('.hud-inventory-button'));
  await p.keyboard.up('i'); await L.wait(p, 50);
  await p.keyboard.down('i'); await L.wait(p, 250);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }); await L.wait(p, 50);
  const afterHide = await p.evaluate(() => window.__look('.hud-inventory-button'));
  await p.keyboard.up('i'); await L.wait(p, 50);
  check('perte de focus (blur) puis onglet masque, touche encore tenue : surbrillance retiree aussitot, aucun contour bloque',
    beforeBlur && !afterBlur.key && afterBlur.border === idle.border && !afterHide.key && afterHide.border === idle.border, { beforeBlur, afterBlur: afterBlur.key, afterHide: afterHide.key });
  if (await p.evaluate(() => window.__invOpen())) { await p.keyboard.press('i'); await L.wait(p, 300); }

  // ---- 7. Changement de contexte : touche 3 tenue (emplacement vide), puis la pause s'ouvre.
  await p.keyboard.down('Digit3'); await L.wait(p, 150);
  const slot3 = '.hero-action-slot:nth-child(3)';
  const held3 = await p.evaluate((s) => window.__look(s), slot3);
  let paused = false;
  for (let i = 0; i < 3 && !paused; i++) { await p.keyboard.press('Escape'); await L.wait(p, 300); paused = await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible')); }
  const underPause = await p.evaluate((s) => window.__look(s), slot3);
  // Sous la pause, B ne fait rien.
  await p.evaluate(() => { window.__toggles.build = 0; });
  await p.keyboard.press('b'); await L.wait(p, 200);
  const bUnderPause = await p.evaluate(() => ({ open: window.__buildOpen(), toggles: window.__toggles.build, key: window.__look('.build-menu-button').key }));
  await p.keyboard.up('Digit3');
  await p.keyboard.press('Escape'); await L.wait(p, 400);
  const resumed = await p.evaluate(() => !document.querySelector('.screen-pause.screen-overlay--visible'));
  check('touche 3 tenue puis pause (Echap) : surbrillance retiree des que la pause s ouvre ; sous la pause, B n ouvre rien et n allume rien',
    held3.key && paused && !underPause.key && !bUnderPause.open && bUnderPause.toggles === 0 && !bUnderPause.key && resumed, { held3: held3.key, paused, sousPause: underPause.key, bUnderPause, resumed });

  // ---- 8. Touche B : bouton grise (aucun constructeur selectionne) -> rien.
  await L.blur(p); await p.mouse.move(center.x, center.y);
  if ((await p.evaluate(() => window.arrowInspection.builders().length)) > 0) { await p.keyboard.press('Escape'); await L.wait(p, 200); }
  const view0 = await L.view(p);
  const sel0 = await p.evaluate(() => window.arrowInspection.group().length + ':' + window.arrowInspection.builders().length);
  await p.evaluate(() => { window.__toggles.build = 0; });
  await p.keyboard.press('b'); await L.wait(p, 300);
  const grey = await p.evaluate(() => ({ look: window.__look('.build-menu-button'), open: window.__buildOpen(), toggles: window.__toggles.build, kbd: document.querySelector('.build-menu-button kbd')?.textContent, title: document.querySelector('.build-menu-button').title }));
  const view1 = await L.view(p);
  const sel1 = await p.evaluate(() => window.arrowInspection.group().length + ':' + window.arrowInspection.builders().length);
  check('B sans constructeur selectionne : bouton grise, aucune ouverture (comme un clic sur le bouton grise), camera et selection intactes ; « B » affiche sur le bouton',
    grey.look.disabled && !grey.open && grey.toggles === 0 && grey.kbd === 'B' && J(view0) === J(view1) && sel0 === sel1, { grey: { disabled: grey.look.disabled, open: grey.open, toggles: grey.toggles, kbd: grey.kbd }, camera: J(view0) === J(view1), sel0, sel1 });

  // ---- 9. Heros selectionne (portrait) : B ouvre puis ferme, comme le clic ; maintien = une seule ouverture.
  await p.locator('.hero-panel-portrait').click(); await L.wait(p, 300); await L.blur(p); await p.mouse.move(center.x, center.y);
  const enabled = await p.evaluate(() => !document.querySelector('.build-menu-button').disabled);
  await p.locator('.build-menu-button').click(); await L.wait(p, 200);
  const clickOpen = await p.evaluate(() => window.__buildOpen());
  await p.locator('.build-menu-button').click(); await L.wait(p, 200);
  const clickClosed = !(await p.evaluate(() => window.__buildOpen()));
  await L.blur(p); await p.mouse.move(center.x, center.y);
  await p.keyboard.press('b'); await L.wait(p, 250);
  const bOpen = await p.evaluate(() => window.__buildOpen());
  await p.keyboard.press('b'); await L.wait(p, 250);
  const bClosed = !(await p.evaluate(() => window.__buildOpen()));
  await p.keyboard.press('Shift+B'); await L.wait(p, 250);
  const shiftB = await p.evaluate(() => window.__buildOpen());
  await p.evaluate(() => { window.__toggles.build = 0; });
  await p.keyboard.down('b'); await L.wait(p, 80);
  const heldB = [];
  for (let i = 0; i < 8; i++) { await p.keyboard.down('b'); await L.wait(p, 60); heldB.push(await p.evaluate(() => { const l = window.__look('.build-menu-button'); return l.key && l.border === 'rgb(232, 193, 92)'; })); }
  const heldBState = await p.evaluate(() => ({ open: window.__buildOpen(), toggles: window.__toggles.build }));
  await p.screenshot({ path: L.OUT + 'hud-touche-b-tenue.png' });
  await p.keyboard.up('b'); await L.wait(p, 60);
  const releasedB = await p.evaluate(() => ({ look: window.__look('.build-menu-button'), open: window.__buildOpen() }));
  // Relache, menu ouvert : le contour dore propre au menu ouvert (build-menu-button--open, existant) reste, le halo
  // de la surbrillance disparait.
  check('Heros selectionne : B ouvre puis ferme le menu Construire exactement comme le clic ; Maj+B sans effet ; B maintenue (8 repetitions) : allume, une seule ouverture ; relachee : halo retire (le contour du menu ouvert reste), menu reste ouvert',
    enabled && clickOpen && clickClosed && bOpen && bClosed && !shiftB && heldB.every(Boolean) && heldBState.open && heldBState.toggles === 1 && !releasedB.look.key && !releasedB.look.shadow.includes(GOLD) && releasedB.open,
    { enabled, clickOpen, clickClosed, bOpen, bClosed, shiftB, heldB, heldBState, relache: { key: releasedB.look.key, shadow: releasedB.look.shadow, open: releasedB.open } });
  await p.keyboard.press('b'); await L.wait(p, 200);

  // ---- 10. Tourbillon au clavier : touche relachee, souris ailleurs, eclaire pendant TOUT l'effet.
  const slot1 = '.hero-action-slot:nth-child(1)', slot2 = '.hero-action-slot:nth-child(2)';
  const runSpell = async (label, launch) => {
    await p.evaluate(() => { const h = window.__hero(); h.hero.mana = h.hero.maxMana; h.hero.spellCooldowns = {}; window.__world.issueCommand({ kind: 'stop', entityIds: [h.id] }); });
    await L.wait(p, 300);
    await launch();
    const samples = [];
    const t0 = Date.now();
    let shot = false;
    while (Date.now() - t0 < 7000) {
      const s = await p.evaluate((sel) => { const h = window.__hero(); const l = window.__look(sel); return { ww: !!h.hero.whirlwind, active: l.active, gold: l.border === 'rgb(232, 193, 92)', hover: l.hover, t: window.__world.tick }; }, slot2);
      samples.push(s);
      if (s.ww && !shot && Date.now() - t0 > 1500) { shot = true; const box = await p.locator('.hero-actions').boundingBox(); await p.screenshot({ path: L.OUT + `hud-tourbillon-${label}.png`, clip: { x: Math.max(0, box.x - 16), y: Math.max(0, box.y - 16), width: box.width + 32, height: box.height + 32 } }); }
      if (!s.ww && samples.some((x) => x.ww) && Date.now() - t0 > 600) { await L.wait(p, 200); samples.push(await p.evaluate((sel) => { const h = window.__hero(); const l = window.__look(sel); return { ww: !!h.hero.whirlwind, active: l.active, gold: l.border === 'rgb(232, 193, 92)', hover: l.hover, t: window.__world.tick }; }, slot2)); break; }
      await L.wait(p, 150);
    }
    const on = samples.filter((s) => s.ww);
    return { samples: samples.length, onSamples: on.length, ticks: on.length ? on[on.length - 1].t - on[0].t : 0, mismatch: samples.filter((s) => s.active !== s.ww || (s.ww && !s.gold)).length, end: samples[samples.length - 1] };
  };
  const ww1 = await runSpell('clavier', async () => { await p.keyboard.press('Digit2'); await p.mouse.move(center.x, center.y); });
  check('Tourbillon lance au clavier (touche relachee aussitot, souris ailleurs) : emplacement eclaire (contour dore) a chaque releve tant que HeroState.whirlwind existe (~5 s), eteint a sa fin',
    ww1.onSamples >= 20 && ww1.ticks >= 130 && ww1.mismatch === 0 && !ww1.end.ww && !ww1.end.active, ww1);

  // ---- 11. Lancement refuse : en recharge (touche 2), puis mana insuffisant (commande refusee par la simulation).
  const refused = [];
  await p.keyboard.press('Digit2'); await L.wait(p, 120);
  for (let i = 0; i < 5; i++) { refused.push(await p.evaluate((sel) => ({ active: window.__look(sel).active, ww: !!window.__hero().hero.whirlwind, cd: Math.ceil(window.__hero().hero.spellCooldowns.whirlwind ?? 0) }), slot2)); await L.wait(p, 120); }
  await p.evaluate(() => { const h = window.__hero(); h.hero.spellCooldowns = {}; h.hero.mana = 0; window.__world.issueCommand({ kind: 'cast', entityIds: [h.id], spellId: 'whirlwind', targetEntityId: h.id }); });
  for (let i = 0; i < 5; i++) { await L.wait(p, 120); refused.push(await p.evaluate((sel) => ({ active: window.__look(sel).active, ww: !!window.__hero().hero.whirlwind, mana: Math.round(window.__hero().hero.mana) }), slot2)); }
  check('lancement refuse (en recharge par la touche 2, puis mana insuffisant par commande) : aucun Tourbillon, emplacement jamais eclaire',
    refused.every((s) => !s.active && !s.ww) && refused[0].cd > 0, refused);

  // ---- 12. Tourbillon a la souris : clic sur l'emplacement puis souris ailleurs ; survol toujours actif apres la fin.
  const ww2 = await runSpell('souris', async () => { await p.locator(slot2).click(); await p.mouse.move(center.x, center.y); await L.blur(p); });
  await p.hover(slot2); await L.wait(p, 120);
  const hoverAfter = await p.evaluate((s) => window.__look(s), slot2);
  await p.mouse.move(center.x, center.y); await L.wait(p, 120);
  check('Tourbillon lance a la souris (souris partie aussitot) : eclaire pendant tout l effet, eteint a la fin ; apres, le survol de l emplacement eclaire toujours (autre source)',
    ww2.onSamples >= 20 && ww2.mismatch === 0 && !ww2.end.active && hoverAfter.hover && !hoverAfter.active && hoverAfter.border === GOLD, { ww2, hoverAfter: { hover: hoverAfter.hover, active: hoverAfter.active, border: hoverAfter.border } });

  // ---- 13. Soin : touche 1 puis portrait (cible le Heros) ; eclaire pendant l'incantation, eteint a l'effet.
  const healRun = async (interrupt) => {
    await p.evaluate(() => { const h = window.__hero(); h.hero.mana = h.hero.maxMana; h.hero.spellCooldowns = {}; window.__world.issueCommand({ kind: 'stop', entityIds: [h.id] }); });
    await L.wait(p, 300);
    await p.keyboard.press('Digit1'); await L.wait(p, 100);
    await p.locator('.hero-panel-portrait').click(); await L.blur(p); await p.mouse.move(center.x, center.y);
    const samples = []; const t0 = Date.now(); let interrupted = null;
    while (Date.now() - t0 < 3500) {
      const s = await p.evaluate((sel) => { const h = window.__hero(); const l = window.__look(sel); return { cast: !!h.hero.spellCast, active: l.active, gold: l.border === 'rgb(232, 193, 92)', t: window.__world.tick }; }, slot1);
      samples.push(s);
      if (interrupt && s.cast && !interrupted && Date.now() - t0 > 700) {
        interrupted = await p.evaluate(() => { const h = window.__hero(); window.__world.issueCommand({ kind: 'move', entityIds: [h.id], x: h.x + 2, z: h.z }); return window.__world.tick; });
      }
      if (!s.cast && samples.some((x) => x.cast)) { await L.wait(p, 150); samples.push(await p.evaluate((sel) => ({ cast: !!window.__hero().hero.spellCast, active: window.__look(sel).active, gold: true, t: window.__world.tick }), slot1)); break; }
      await L.wait(p, 120);
    }
    const on = samples.filter((s) => s.cast);
    return { onSamples: on.length, ticks: on.length ? on[on.length - 1].t - on[0].t : 0, mismatch: samples.filter((s) => s.active !== s.cast || (s.cast && !s.gold)).length, end: samples[samples.length - 1], interrupted };
  };
  const heal = await healRun(false);
  check('Soin (touche 1 puis portrait du Heros) : eclaire pendant toute l incantation (HeroState.spellCast, ~2 s), eteint quand le soin est donne', heal.onSamples >= 8 && heal.ticks >= 45 && heal.mismatch === 0 && !heal.end.active, heal);
  const healCut = await healRun(true);
  check('Soin interrompu par un ordre de deplacement : eteint des l annulation de l incantation (bien avant 2 s)', healCut.interrupted !== null && healCut.mismatch === 0 && !healCut.end.active && healCut.ticks < 45, healCut);

  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
