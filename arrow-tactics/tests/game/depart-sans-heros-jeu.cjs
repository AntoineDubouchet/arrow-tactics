// Tests EN JEU de la passe du 2026-11-21 (G63, demandes d'Antoine), VRAI lancement depuis le menu au format standard
// (x20, graine 12345) :
//  1. « Mode survie » lance la partie directement : aucun ecran de choix du Heros, aucun Heros cree ; la ville est au
//     niveau 1 sans XP ;
//  2. interface avant tout recrutement : ni carte de Heros, ni barre de sorts, ni bouton Inventaire ; barre « Ville ·
//     Niv. 1 » visible ; touches 1, 2 et I sans effet ni erreur ; une mort ennemie rapporte son XP a la ville sans Heros ;
//  3. debut jouable avec les Villageois : ils recoltent seuls ; un Villageois selectionne ouvre Construire (bouton et
//     touche B) ; chaque batiment affiche « Débloqué au niveau : 1 » ; il pose et construit une Auberge ;
//  3 bis. fiche « Réparer » d'un batiment endommage sans Heros : un Villageois est envoye (le Heros seul avant G63) ;
//  4. niveau de ville requis superieur a 1 (pose dans la page pour ce test seulement, reglages reels intacts) : choix
//     verrouille et indique, refuse par la simulation ; deverrouille des la montee de niveau de la ville ;
//  5. nouvelle partie (Echap, Quitter, Mode survie) : ville remise au niveau 1, aucun Heros.
// Adaptations : bois et or ajoutes au stock pour l'Auberge (20 bois, 10 or ; stock de depart : 0 bois) ; XP de la ville
// donnee par l'outil `arrowTown.grantXp` (aucune source de jeu ajoutee). Usage : node tests/run-game.mjs depart-sans-heros
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1200) : ''}`); };

const PAGE = String.raw`
window.__toScreen = (x, z, y) => { const v = new window.THREE.Vector3(x, y ?? window.__S.surfaceY(x, z), z).project(window.__R.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; };
window.__hud = () => ({
  heroes: window.__world.entities.filter((e) => e.hero).length,
  panels: document.querySelector('.hero-panels').hidden,
  actions: document.querySelector('.hero-actions').hidden,
  inventory: document.querySelector('.hud-inventory-button').hidden,
  xpHidden: document.querySelector('.hero-xp').hidden,
  xpLine: document.querySelector('.hero-xp-line').textContent,
  town: window.arrowTown.state(),
  invOpen: !document.querySelector('.hero-inventory').hidden,
  spellTarget: document.querySelector('#game').classList.contains('canvas--spell-target'),
});
window.__items = () => [...document.querySelectorAll('.build-menu-item')].map((b) => ({ id: b.dataset.buildingId, disabled: b.disabled, locked: b.classList.contains('build-menu-item--locked'), unlock: b.querySelector('.build-menu-unlock')?.textContent ?? null, desc: !!b.querySelector('.build-menu-description') }));
`;

async function launchFromMenu(p) {
  await p.getByRole('button', { name: 'Mode survie', exact: true }).click();
  await L.wait(p, 150);
  const selectScreen = await p.evaluate(() => !!document.querySelector('.hero-select, .hero-select-launch'));
  await p.waitForFunction(() => window.__world && window.__world.tick > 0 && window.arrowLoading && !window.arrowLoading.state().active, null, { timeout: 180000 });
  await L.wait(p, 900);
  return selectScreen;
}

(async () => {
  const { browser, ctx } = await L.launch();
  const errors = [];
  const p = await L.openPage(ctx, '?seed=12345', errors, { standard: true });
  const selectScreen = await launchFromMenu(p);
  await L.overlays(p, false);
  await p.evaluate(PAGE);

  // ---- 1. Lancement.
  const start = await p.evaluate(() => ({ heroes: window.__world.entities.filter((e) => e.hero).length, board: window.__world.boardWidth, town: window.arrowTown.state(), villagers: window.__world.entities.filter((e) => e.alive && e.worker).length, stock: window.arrowEconomy.stock() }));
  check('« Mode survie » : partie lancee sans ecran de choix, aucun Heros cree, ville niveau 1 sans XP (format standard)',
    !selectScreen && start.heroes === 0 && start.town.level === 1 && start.town.xp === 0 && start.board >= 400 && start.villagers === 2, { selectScreen, ...start });

  // ---- 2. Interface avant recrutement, raccourcis sans Heros.
  const h0 = await p.evaluate(() => window.__hud());
  await L.blur(p);
  for (const key of ['Digit1', 'Digit2', 'KeyI']) { await p.keyboard.press(key); await L.wait(p, 150); }
  const h1 = await p.evaluate(() => window.__hud());
  check('avant recrutement : ni carte de Heros, ni barre de sorts, ni Inventaire ; barre « Hôtel de ville · Niv. 1 » (« Ville » avant le 04/12) 0 / 50 XP visible ; touches 1, 2, I sans effet',
    h0.panels && h0.actions && h0.inventory && !h0.xpHidden && /^Hôtel de ville · Niv\. 1/.test(h0.xpLine) && /0 \/ 50 XP/.test(h0.xpLine) && !h1.invOpen && !h1.spellTarget && h1.heroes === 0, { h0, h1 });
  // Experience SANS Heros : une unite ennemie qui meurt (PV mis a 0 dans le test) rapporte son XP a la ville.
  await p.evaluate(() => { const w = window.__world; const t = w.entities.find((e) => e.alive && e.unitId === 'townhall'); const e = w.spawn('fantassin', 'enemy', t.x + 9, t.z + 9); e.hp = 0; });
  await L.wait(p, 500);
  const xpNoHero = await p.evaluate(() => ({ town: window.arrowTown.state(), heroes: window.__world.entities.filter((e) => e.hero).length, line: document.querySelector('.hero-xp-line').textContent }));
  check('sans aucun Heros : la mort d un Homme d armes ennemi rapporte 8 XP a la ville, affiches par la barre « 8 / 50 XP »', xpNoHero.heroes === 0 && xpNoHero.town.xp === 8 && /8 \/ 50 XP/.test(xpNoHero.line), xpNoHero);

  // ---- 3. Villageois : recolte autonome, Construire, Auberge.
  const harvesting = await p.waitForFunction(() => window.__world.entities.some((e) => e.alive && e.worker && (e.worker.working === 'chop' || e.worker.working === 'mine')), null, { timeout: 40000, polling: 250 }).then(() => true).catch(() => false);
  check('les Villageois recoltent seuls des le depart (aucun Heros)', harvesting);
  const vil = await p.evaluate(() => { const v = window.__world.entities.find((e) => e.alive && e.worker); return { id: v.id, x: v.x, z: v.z }; });
  await L.setView(p, { targetX: vil.x, targetZ: vil.z, viewHeight: 12 }); await L.wait(p, 400);
  const pos = await p.evaluate((id) => { const v = window.__world.getById(id); return window.__toScreen(v.x, v.z, window.__S.surfaceY(v.x, v.z) + 0.6); }, vil.id);
  await p.mouse.click(pos.x, pos.y); await L.wait(p, 350);
  const selected = await p.evaluate(() => window.arrowInspection.builders());
  await L.blur(p);
  await p.keyboard.press('KeyB'); await L.wait(p, 400);
  const items = await p.evaluate(() => window.__items());
  check(`Villageois selectionne : touche B ouvre Construire ; ${items.length} choix, chacun « Débloqué au niveau : 1 » (sous la description quand il en a une)`,
    selected.includes(vil.id) && items.length >= 10 && items.every((i) => i.unlock === 'Débloqué au niveau : 1' && !i.locked), { selected, items: items.slice(0, 4), n: items.length, avecDescription: items.filter((i) => i.desc).length });
  // Adaptation : stock pour l'Auberge (10 or, 20 bois) ; le depart n'a pas de bois.
  await p.evaluate(() => { const s = window.arrowEconomy.stock(); window.arrowEconomy.set({ wood: s.wood + 20, gold: Math.max(s.gold, 20) }); });
  await L.wait(p, 400);
  const tavernBtn = p.locator('.build-menu-item[data-building-id="tavern"]');
  await tavernBtn.click({ timeout: 4000 }); await L.wait(p, 300);
  let site = null;
  for (const [dx, dz] of [[4, 4], [-4, 4], [4, -4], [-4, -4], [6, 0], [0, 6]]) {
    const at = { x: vil.x + dx, z: vil.z + dz };
    const s = await p.evaluate((a) => window.__toScreen(a.x, a.z), at);
    await p.mouse.move(s.x, s.y); await L.wait(p, 250);
    await p.mouse.click(s.x, s.y); await L.wait(p, 400);
    site = await p.evaluate(() => { const e = window.__world.entities.find((e) => e.alive && e.unitId === 'tavern' && e.construction); return e ? { id: e.id } : null; });
    if (site) break;
  }
  const order = site ? await p.evaluate((id) => window.__world.getById(id).order, vil.id) : null;
  const done = site ? await p.waitForFunction((id) => !window.__world.getById(id).construction, site.id, { timeout: 60000, polling: 250 }).then(() => true).catch(() => false) : false;
  check('le Villageois pose une Auberge par le menu et la construit jusqu au bout', !!site && order?.type === 'build' && done, { site, order, done });

  // ---- 3 bis. Reparation par la fiche, sans Heros : le Villageois le plus proche.
  await p.keyboard.press('Escape'); await L.wait(p, 150);
  if (await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))) { await p.keyboard.press('Escape'); await L.wait(p, 150); }
  const house = await p.evaluate(() => { const h = window.__world.entities.find((e) => e.alive && e.team === 'player' && e.unitId === 'house' && !e.construction); h.hp = Math.round(h.stats.maxHp * 0.5); const s = window.arrowEconomy.stock(); window.arrowEconomy.set({ wood: s.wood + 10, gold: Math.max(s.gold, 10) }); return { id: h.id, x: h.x, z: h.z }; });
  await L.setView(p, { targetX: house.x, targetZ: house.z, viewHeight: 14 }); await L.wait(p, 400);
  const hs = await p.evaluate((h) => window.__toScreen(h.x, h.z, window.__S.surfaceY(h.x, h.z) + 1), house);
  await p.mouse.click(hs.x, hs.y); await L.wait(p, 500);
  const repairBtn = await p.evaluate(() => { const b = document.querySelector('.entity-info:not([hidden]) .entity-info-action[data-action="repairBuilding"]'); return b ? { text: b.textContent, title: b.title, disabled: b.disabled } : null; });
  if (repairBtn && !repairBtn.disabled) { await p.locator('.entity-info:not([hidden]) .entity-info-action[data-action="repairBuilding"]').first().click(); await L.wait(p, 400); }
  const repairer = await p.evaluate((id) => { const e = window.__world.entities.find((u) => u.alive && u.order.type === 'repair' && u.order.targetEntityId === id); return e ? { worker: !!e.worker, hero: !!e.hero } : null; }, house.id);
  check('sans Heros, fiche d une Maison endommagee : « Réparer » actif (« Un Villageois va réparer ») ; un Villageois recoit l ordre de reparation',
    !!repairBtn && !repairBtn.disabled && /Villageois/.test(repairBtn.title) && repairer?.worker === true && repairer.hero === false, { repairBtn, repairer });

  // ---- 4. Niveau de ville requis superieur a 1 (pose pour ce test seulement).
  await p.keyboard.press('Escape'); await L.wait(p, 150);
  if (await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))) { await p.keyboard.press('Escape'); await L.wait(p, 150); }
  const currentVil = await p.evaluate((id) => { const v = window.__world.getById(id); return { x: v.x, z: v.z }; }, vil.id);
  await L.setView(p, { targetX: currentVil.x, targetZ: currentVil.z, viewHeight: 12 });
  const v2 = await p.evaluate((id) => { const v = window.__world.getById(id); return window.__toScreen(v.x, v.z, window.__S.surfaceY(v.x, v.z) + 0.6); }, vil.id);
  await p.mouse.click(v2.x, v2.y); await L.wait(p, 300);
  await p.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const B = await import(urls.find((n) => n.includes('/src/data/buildings.ts')));
    window.__saved = B.BUILDINGS.house.requiredTownLevel;
    B.BUILDINGS.house.requiredTownLevel = 2;
    window.__restore = () => { B.BUILDINGS.house.requiredTownLevel = window.__saved; };
    const s = window.arrowEconomy.stock(); window.arrowEconomy.set({ wood: s.wood + 40, gold: Math.max(s.gold, 20) });
  });
  try {
    await L.blur(p);
    if (!(await p.evaluate(() => !!document.querySelector('.build-menu-panel:not([hidden])')))) { await p.keyboard.press('KeyB'); await L.wait(p, 450); }
    // ATTENTE ADAPTEE le 2026-11-22 (G67, HUD V1) : la raison du blocage se lit dans la carte de la tuile (.build-menu-reason), plus dans l'infobulle du navigateur (title).
    const locked = await p.evaluate(() => ({ item: window.__items().find((i) => i.id === 'house'), sim: window.__world.canStartConstruction('player', 'house'), hint: document.querySelector('.build-menu-item[data-building-id="house"] .build-menu-reason')?.textContent }));
    await p.locator('.build-menu-item[data-building-id="house"]').click({ force: true, timeout: 2000 }).catch(() => {});
    await L.wait(p, 200);
    const placing = await p.evaluate(() => window.arrowInspection.placing());
    check('exigence 2, ville niveau 1 : Maison « Débloqué au niveau : 2 », verrouillee (grisee, raison donnee), clic sans effet ; la simulation refuse le chantier',
      locked.item?.unlock === 'Débloqué au niveau : 2' && locked.item.locked && locked.item.disabled && /niveau 2/.test(locked.hint ?? '') && locked.sim === false && placing === null, { locked, placing });
    if (!(await p.evaluate(() => !!document.querySelector('.build-menu-panel:not([hidden])')))) { await p.keyboard.press('KeyB'); await L.wait(p, 450); }
    await p.evaluate(() => window.arrowTown.grantXp(50));
    await L.wait(p, 500);
    const unlocked = await p.evaluate(() => ({ item: window.__items().find((i) => i.id === 'house'), sim: window.__world.canStartConstruction('player', 'house'), town: window.arrowTown.state(), xpLine: document.querySelector('.hero-xp-line').textContent }));
    check('montee de la ville au niveau 2 : Maison deverrouillee aussitot (menu ouvert rafraichi, simulation) ; barre « Hôtel de ville · Niv. 2 »',
      unlocked.town.level === 2 && unlocked.sim && !unlocked.item.locked && !unlocked.item.disabled && /Niv\. 2/.test(unlocked.xpLine), unlocked);
  } finally {
    await p.evaluate(() => window.__restore());
  }

  // ---- 5. Nouvelle partie : remise a zero.
  await p.keyboard.press('Escape'); await L.wait(p, 200);
  for (let i = 0; i < 3 && !(await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))); i++) { await p.keyboard.press('Escape'); await L.wait(p, 200); }
  await p.locator('.screen-pause').getByRole('button', { name: 'Quitter', exact: true }).click(); await L.wait(p, 300);
  await p.locator('.screen-overlay--visible').getByRole('button', { name: 'Quitter', exact: true }).last().click(); await L.wait(p, 600);
  const second = await launchFromMenu(p);
  const after = await p.evaluate(() => ({ heroes: window.__world.entities.filter((e) => e.hero).length, town: window.arrowTown.state(), panels: document.querySelector('.hero-panels').hidden, xpLine: document.querySelector('.hero-xp-line').textContent }));
  check('nouvelle partie depuis le menu : ville remise au niveau 1 sans XP, aucun Heros, interface sans Heros', !second && after.heroes === 0 && after.town.level === 1 && after.town.xp === 0 && after.panels && /^Hôtel de ville · Niv\. 1/.test(after.xpLine), after);
  await p.screenshot({ path: L.OUT + 'depart-sans-heros.png' });

  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
