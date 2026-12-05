// Tests EN JEU de la passe du 2026-11-21 (G63, demandes d'Antoine), run reelle graine 12345 a la taille de reference,
// gestes du joueur (clics, cadre de selection, touches) :
//  1. Auberge du camp : « [A] Paladin — 150 nourriture, 50 or · 20 s » (G64 ; 30 or avant) grise a 20 or (bouton et
//     touche A sans effet, rien debite) ; a 300 nourriture et 120 or : bouton, 150 nourriture et 50 or ; UN SEUL HEROS
//     (ATTENTE ADAPTEE le 2026-12-05, decision d'Antoine ; avant, deux Paladins en file) : bouton grise « Un seul
//     Héros : Paladin déjà en file », touche A refusee sans debit ; annulation remboursee depuis la file compacte
//     (2026-12-05), recrutement de nouveau permis ;
//  2. le Paladin sort ; la selection du joueur (un Villageois) et la camera ne bougent pas ; le second Heros de
//     l'interface a plusieurs Heros (scenarios de l'editeur) est cree par l'outil de test arrowHeroes.create ;
//  3. interface : une carte par Heros (la deuxieme au-dessus de la premiere), carte active surlignee, une seule barre
//     de sorts, celle du Heros actif, Soin et Tourbillon disponibles au niveau 1 (ATTENTE ADAPTEE le 2026-11-22, G67,
//     HUD V1 : le libelle « Sorts : Paladin 1 » au-dessus de la barre a disparu, les sorts sont sous la carte du Heros
//     actif ; le test lit le nom porte par la barre, « Sorts de Paladin 1 ») ;
//  4. Heros actif : clic sur le portrait de la carte 2 (actif + selection), selection dans le monde du Heros 1 ;
//  5. les ordres suivent la selection, jamais le Heros actif ; la touche 2 (Tourbillon), deux Heros selectionnes, ne
//     lance que le sort du Heros actif ;
//  6. inventaire (I) du Heros actif ; sacs independants ;
//  7. experience de la ville : une mort ennemie compte une fois avec deux Heros ; montee commune (badges, barre) ;
//     l'Auberge refuse ensuite tout Paladin (« Un seul Héros : Paladin déjà recruté », ATTENTE ADAPTEE le 2026-12-05 ;
//     avant : un troisieme Heros recrute directement au niveau de la ville, controle garde par tests/sim/ville-heros) ;
//  8. mort d'un Heros : carte grisee et compte a rebours, les autres restent utilisables (barre de sorts sur un Heros
//     debout), retour apres le delai.
// Adaptations : or et nourriture du stock fixes par arrowEconomy (recrutements ; ATTENTE ADAPTEE le 2026-11-22, G64 :
// le Paladin coute 150 nourriture et 50 or), XP de la ville par arrowTown.grantXp (outil), une
// mort ennemie et la mort d'un Heros obtenues en mettant leurs PV a 0. Usage : node tests/run-game.mjs auberge-heros
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1200) : ''}`); };

const PAGE = String.raw`
window.__toScreen = (x, z, y) => { const v = new window.THREE.Vector3(x, y ?? window.__S.surfaceY(x, z), z).project(window.__R.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; };
window.__at = (id, dy) => { const e = window.__world.getById(id); return window.__toScreen(e.x, e.z, window.__S.surfaceY(e.x, e.z) + (dy ?? 0.6)); };
window.__heroes = () => window.__world.entities.filter((e) => e.hero && e.team === 'player').map((e) => ({ id: e.id, alive: e.alive, level: e.hero.level, xp: e.hero.xp, hp: e.hp, maxHp: e.stats.maxHp, mana: e.hero.mana, order: e.order.type, whirl: !!e.hero.whirlwind, items: e.hero.inventory.slots.filter((s) => s).length }));
window.__cards = () => [...document.querySelectorAll('.hero-panels .hero-panel')].map((c) => ({ id: +c.dataset.heroId, active: c.classList.contains('hero-panel--active'), down: c.classList.contains('hero-panel--down'), name: c.querySelector('.hero-panel-name').textContent, badge: c.querySelector('.hero-level-badge').textContent, top: Math.round(c.getBoundingClientRect().top) }));
window.__slots = () => [...document.querySelectorAll('.hero-actions .hero-action-slot')].map((s) => ({ empty: s.classList.contains('hero-action-slot--empty'), off: s.classList.contains('hero-action-slot--off'), title: s.title.split(' — ')[0] }));
window.__actions = () => [...document.querySelectorAll('.entity-info-action')].map((b) => ({ text: b.textContent, disabled: b.disabled }));
`;

(async () => {
  const { browser, ctx } = await L.launch();
  const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  await p.evaluate(PAGE);
  // Les ennemis ne gênent pas les mesures (aucun degat).
  await p.evaluate(() => { for (const e of window.__world.entities) if (e.team === 'enemy') e.stats.damage = 0; });
  const click = async (id, dy) => { const s = await p.evaluate(({ id, dy }) => window.__at(id, dy), { id, dy }); await p.mouse.click(s.x, s.y); await L.wait(p, 350); };
  const boxSelect = async (ids) => {
    const pts = await p.evaluate((ids) => ids.map((id) => window.__at(id, 0.6)), ids);
    const x0 = Math.min(...pts.map((q) => q.x)) - 40, x1 = Math.max(...pts.map((q) => q.x)) + 40, y0 = Math.min(...pts.map((q) => q.y)) - 50, y1 = Math.max(...pts.map((q) => q.y)) + 40;
    await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x1, y1, { steps: 8 }); await p.mouse.up(); await L.wait(p, 400);
  };
  const escape = async () => { await L.blur(p); await p.keyboard.press('Escape'); await L.wait(p, 150); if (await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))) { await p.keyboard.press('Escape'); await L.wait(p, 150); } };
  const stock = () => p.evaluate(() => window.arrowEconomy.stock());
  const tavern = await p.evaluate(() => { const t = window.__world.entities.find((e) => e.alive && e.unitId === 'tavern' && e.team === 'player'); return { id: t.id, x: t.x, z: t.z }; });
  const selectTavern = async () => { await L.setView(p, { targetX: tavern.x, targetZ: tavern.z, viewHeight: 16 }); await L.wait(p, 300); await escape(); await click(tavern.id, 1); };

  // ---- 1. Recrutement : refus, paiement, annulation.
  await selectTavern();
  await p.evaluate(() => window.arrowEconomy.set({ gold: 20 }));
  await L.wait(p, 300);
  const a20 = await p.evaluate(() => window.__actions());
  await L.blur(p); await p.keyboard.press('KeyA'); await L.wait(p, 250);
  const after20 = { stock: await stock(), queue: await p.evaluate((id) => window.__world.getById(id).productionOrders.length, tavern.id) };
  check('Auberge, 20 or : « [A] Paladin — 150 nourriture, 50 or · 20 s » grise ; touche A sans effet, rien debite (ni or ni nourriture), rien en file',
    a20.some((a) => /Paladin — 150 nourriture, 50 or · 20 s/.test(a.text) && a.disabled) && after20.stock.gold === 20 && after20.stock.food === 200 && after20.queue === 0, { a20, after20 });
  await p.evaluate(() => window.arrowEconomy.set({ gold: 120, food: 300 }));
  await L.wait(p, 300);
  await p.locator('.entity-info-action', { hasText: 'Paladin — 150 nourriture, 50 or' }).first().click(); await L.wait(p, 400);
  const g1 = await stock();
  const button = () => p.evaluate(() => { const b = [...document.querySelectorAll('.entity-info-action')].find((x) => /Paladin — 150 nourriture, 50 or/.test(x.textContent)); return b ? { disabled: b.disabled, title: b.title } : null; });
  const b1 = await button();
  await L.blur(p); await p.keyboard.press('KeyA'); await L.wait(p, 300);
  const g2 = await stock();
  const notice = await p.evaluate(() => document.querySelector('.wave-indicator-notice')?.textContent ?? '');
  const queued = await p.evaluate((id) => window.__world.getById(id).productionOrders.map((o) => o.unitId), tavern.id);
  check(`300 nourriture et 120 or : bouton -> ${g1.food} / ${g1.gold} (150 nourriture et 50 or) ; un seul Heros : bouton grise « Un seul Héros : Paladin déjà en file », touche A refusee sans debit (raison annoncee) ; 1 Paladin en file`,
    g1.food === 150 && g1.gold === 70 && J(g2) === J(g1) && J(queued) === '["hero"]' && b1 && b1.disabled && b1.title === 'Un seul Héros : Paladin déjà en file' && /Un seul Héros : Paladin déjà en file/.test(notice), { g1, g2, b1, notice, queued });
  await p.locator('.entity-info-queue-head').first().click(); await L.wait(p, 400);
  const gCancel = await stock();
  const b2 = await button();
  await L.blur(p); await p.keyboard.press('KeyA'); await L.wait(p, 300);
  const gAgain = await stock();
  check('annulation (file compacte) : 150 nourriture et 50 or rendus, bouton de nouveau actif ; nouvelle commande (touche A) : debites de nouveau',
    gCancel.food === 300 && gCancel.gold === 120 && b2 && !b2.disabled && gAgain.food === 150 && gAgain.gold === 70, { gCancel, b2, gAgain });

  // ---- 2. Sortie du Paladin : selection et camera intactes ; second Heros par l'outil de test.
  const vil = await p.evaluate(() => { const v = window.__world.entities.find((e) => e.alive && e.worker); return { id: v.id }; });
  await escape();
  await L.setView(p, { targetX: tavern.x, targetZ: tavern.z, viewHeight: 18 }); await L.wait(p, 300);
  await p.evaluate((id) => { const v = window.__world.getById(id); v.worker.autoRetryIn = 1e9; window.__world.issueCommand({ kind: 'move', entityIds: [id], x: v.x, z: v.z }); }, vil.id);
  await click(vil.id);
  const selBefore = await p.evaluate(() => window.arrowInspection.builders());
  const viewBefore = await L.view(p);
  const spawned = await p.waitForFunction(() => window.__heroes().length >= 1, null, { timeout: 60000, polling: 250 }).then(() => true).catch(() => false);
  await L.wait(p, 600);
  const selAfter = await p.evaluate(() => window.arrowInspection.builders());
  const viewAfter = await L.view(p);
  const recruited = await p.evaluate(() => window.__heroes());
  check('un Paladin sorti de l Auberge, niveau 1 ; la selection (un Villageois) et la camera n ont pas bouge',
    spawned && recruited.length === 1 && recruited.every((h) => h.level === 1 && h.alive) && J(selBefore) === J([vil.id]) && J(selAfter) === J(selBefore) && Math.hypot(viewAfter.targetX - viewBefore.targetX, viewAfter.targetZ - viewBefore.targetZ) < 0.05,
    { recruited, selBefore, selAfter, viewBefore: [viewBefore.targetX, viewBefore.targetZ], viewAfter: [viewAfter.targetX, viewAfter.targetZ] });
  // Interface a plusieurs Heros (scenarios de l'editeur) : le second par l'outil de test, hors de la limite.
  const h1 = recruited[0].id;
  const near = await p.evaluate((id) => { const e = window.__world.getById(id); return { x: e.x + 1.5, z: e.z + 1 }; }, h1);
  const h2 = await L.addTestHero(p, near);
  await L.wait(p, 600);
  const heroes = await p.evaluate(() => window.__heroes());

  // ---- 3. Interface de deux Heros.
  const cards = await p.evaluate(() => window.__cards());
  const owner = await p.evaluate(() => document.querySelector('.hero-actions').title);
  const slots = await p.evaluate(() => window.__slots());
  check('deux cartes (Paladin 1 actif en bas, Paladin 2 compact au-dessus) ; une barre de sorts, « Sorts de Paladin 1 » ; Soin et Tourbillon utilisables au niveau 1',
    cards.length === 2 && cards[0].id === h1 && cards[1].id === h2 && cards[1].top < cards[0].top && cards[0].active && !cards[1].active && cards[0].name === 'Paladin 1' && cards[1].name === 'Paladin 2'
      && owner === 'Sorts de Paladin 1' && slots[0].title === 'Soin' && !slots[0].off && slots[1].title === 'Tourbillon' && !slots[1].off && slots.slice(2).every((s) => s.empty),
    { cards, owner, slots: slots.slice(0, 3) });
  await p.screenshot({ path: L.OUT + 'auberge-deux-heros.png' });

  // ---- 4. Heros actif : portrait, puis selection dans le monde.
  await p.locator(`.hero-panel[data-hero-id="${h2}"] .hero-panel-portrait`).click(); await L.wait(p, 400);
  const byPortrait = { active: await p.evaluate(() => window.arrowHeroes.activeId()), sel: await p.evaluate(() => window.arrowInspection.builders()), owner: await p.evaluate(() => document.querySelector('.hero-actions').title), cards: await p.evaluate(() => window.__cards().map((c) => c.active)) };
  check('clic sur le portrait de Paladin 2 : il devient actif (carte detaillee, « Sorts de Paladin 2 ») et selectionne', byPortrait.active === h2 && J(byPortrait.sel) === J([h2]) && byPortrait.owner === 'Sorts de Paladin 2' && J(byPortrait.cards) === '[false,true]', byPortrait);
  // Deux Heros cote a cote (preparation), pour les selections suivantes.
  const spot = await p.evaluate((id) => { const t = window.__world.getById(id); return { x: t.x + 4, z: t.z + 4 }; }, tavern.id);
  await p.evaluate(({ h1, h2, spot }) => { window.__world.issueCommand({ kind: 'move', entityIds: [h1], x: spot.x, z: spot.z }); window.__world.issueCommand({ kind: 'move', entityIds: [h2], x: spot.x + 1.4, z: spot.z }); }, { h1, h2, spot });
  await L.wait(p, 2500);
  await L.setView(p, { targetX: spot.x, targetZ: spot.z, viewHeight: 14 }); await L.wait(p, 400);
  await escape();
  await click(h1, 0.8);
  const byWorld = { active: await p.evaluate(() => window.arrowHeroes.activeId()), sel: await p.evaluate(() => window.arrowInspection.builders()) };
  check('clic sur Paladin 1 dans le monde : il devient le Heros actif', byWorld.active === h1 && J(byWorld.sel) === J([h1]), byWorld);

  // ---- 5. Ordres = selection ; sort = Heros actif.
  await escape();
  const vp = await p.evaluate((id) => { const v = window.__world.getById(id); return { x: v.x, z: v.z }; }, vil.id);
  await L.setView(p, { targetX: vp.x, targetZ: vp.z, viewHeight: 14 }); await L.wait(p, 400);
  await click(vil.id);
  const selVil = await p.evaluate(() => window.arrowInspection.builders());
  const ground = { x: vp.x - 3, z: vp.z + 3 };
  const gs = await p.evaluate((g) => window.__toScreen(g.x, g.z), ground);
  await p.mouse.click(gs.x, gs.y, { button: 'right' }); await L.wait(p, 300);
  const o1 = await p.evaluate(({ vil, h1, h2 }) => ({ vil: window.__world.getById(vil).order, h1: window.__world.getById(h1).order.type, h2: window.__world.getById(h2).order.type, active: window.arrowHeroes.activeId() }), { vil: vil.id, h1, h2 });
  check('Villageois selectionne, Paladin 1 actif : le clic droit deplace le Villageois seul (les Heros ne recoivent rien)', J(selVil) === J([vil.id]) && o1.vil.type === 'move' && o1.h1 !== 'move' && o1.h2 !== 'move' && o1.active === h1, { selVil, ...o1 });
  await escape();
  await L.setView(p, { targetX: spot.x, targetZ: spot.z, viewHeight: 14 }); await L.wait(p, 400);
  await boxSelect([h1, h2]);
  const both = await p.evaluate(() => window.arrowInspection.builders());
  const mana2 = await p.evaluate((id) => window.__world.getById(id).hero.mana, h2);
  await L.blur(p); await p.keyboard.press('Digit2'); await L.wait(p, 400);
  const spell = await p.evaluate(({ h1, h2 }) => ({ h1: !!window.__world.getById(h1).hero.whirlwind, h2: !!window.__world.getById(h2).hero.whirlwind, mana2: window.__world.getById(h2).hero.mana, active: window.arrowHeroes.activeId() }), { h1, h2 });
  check('deux Heros selectionnes, Paladin 1 actif : la touche 2 lance le Tourbillon de Paladin 1 seulement (Paladin 2 : ni sort ni mana depense)',
    both.includes(h1) && both.includes(h2) && spell.active === h1 && spell.h1 && !spell.h2 && spell.mana2 >= mana2 - 1e-6, { both, spell, mana2 });
  await L.wait(p, 4500);
  const gs2 = await p.evaluate((g) => window.__toScreen(g.x + 2, g.z - 5), spot);
  await p.mouse.click(gs2.x, gs2.y, { button: 'right' }); await L.wait(p, 300);
  const o2 = await p.evaluate(({ h1, h2 }) => [window.__world.getById(h1).order.type, window.__world.getById(h2).order.type], { h1, h2 });
  check('les deux Heros selectionnes : le clic droit les deplace tous les deux', o2[0] === 'move' && o2[1] === 'move', o2);

  // ---- 6. Inventaire du Heros actif, sacs independants.
  const itemId = await p.evaluate(() => window.arrowItems.list().catalogue[0]);
  await p.evaluate((itemId) => window.arrowItems.give(itemId), itemId);
  await L.wait(p, 300);
  await L.blur(p); await p.keyboard.press('KeyI'); await L.wait(p, 400);
  const inv1 = await p.evaluate(() => ({ open: !document.querySelector('.hero-inventory').hidden, title: document.querySelector('.hero-inventory-title').textContent }));
  await p.keyboard.press('KeyI'); await L.wait(p, 200);
  await p.locator(`.hero-panel[data-hero-id="${h2}"] .hero-panel-portrait`).click(); await L.wait(p, 300);
  await L.blur(p); await p.keyboard.press('KeyI'); await L.wait(p, 400);
  const inv2 = await p.evaluate(() => ({ open: !document.querySelector('.hero-inventory').hidden, title: document.querySelector('.hero-inventory-title').textContent }));
  await p.keyboard.press('KeyI'); await L.wait(p, 200);
  const bags = await p.evaluate(() => window.__heroes().map((h) => h.items));
  check('touche I : inventaire du Heros actif (Paladin 1 puis Paladin 2) ; l objet donne au Heros actif n est que dans son sac',
    inv1.open && /^Paladin 1/.test(inv1.title) && inv2.open && /^Paladin 2/.test(inv2.title) && J(bags) === '[1,0]', { inv1, inv2, bags });

  // ---- 7. Experience de la ville.
  const xp0 = await p.evaluate(() => window.arrowTown.state());
  await p.evaluate(({ x, z }) => { const e = window.__world.spawn('fantassin', 'enemy', x, z); e.hp = 0; }, { x: spot.x + 2, z: spot.z + 2 });
  await L.wait(p, 400);
  const xp1 = await p.evaluate(() => ({ town: window.arrowTown.state(), heroes: window.__heroes().map((h) => h.xp), line: document.querySelector('.hero-xp-line').textContent }));
  check('un Homme d armes ennemi tue pres des deux Heros : +8 XP a la ville, une seule fois ; chaque Heros affiche l XP de la ville',
    xp1.town.xp === xp0.xp + 8 && xp1.heroes.every((x) => x === xp1.town.xp) && xp1.line.includes(`${xp1.town.xp} / 50 XP`), { xp0, xp1 });
  // ATTENTE ADAPTEE le 2026-12-05 : la ville peut deja avoir de l'XP des depots des Villageois (regle du 30/11) ; le
  // controle lit l'XP de depart au lieu de supposer 0, et l'outil complete jusqu'a 42 XP.
  // 42 XP (outil), puis une vraie mort ennemie (+8) fait passer la ville au niveau 2 pendant un pas.
  await p.evaluate((n) => window.arrowTown.grantXp(n), 42 - xp1.town.xp);
  await p.evaluate(({ x, z }) => { const e = window.__world.spawn('fantassin', 'enemy', x, z); e.hp = 0; }, { x: spot.x + 2, z: spot.z + 2 });
  await p.waitForFunction(() => window.arrowTown.state().level === 2, null, { timeout: 3000, polling: 30 }).catch(() => {});
  await L.wait(p, 120);
  const lv2 = await p.evaluate(() => ({ town: window.arrowTown.state(), heroes: window.__heroes().map((h) => [h.level, h.maxHp]), badges: window.__cards().map((c) => c.badge), line: document.querySelector('.hero-xp-line').textContent, pulse: document.querySelector('.hero-xp').classList.contains('is-level-up'), text: document.querySelector('.town-level-up-text').textContent }));
  // ATTENTE ADAPTEE le 2026-11-22 (G65, nouvelle echelle des stats de combat) : Paladin niv. 2 720 + 180 = 900 PV (37,5 avant).
  check('montee de la ville au niveau 2 (sur une mort ennemie) : les deux Heros au niveau 2 (PV max 900), badges « 2 », barre « Hôtel de ville · Niv. 2 » (« Ville » avant le 04/12) qui brille, « HÔTEL DE VILLE NIVEAU 2 »',
    lv2.town.level === 2 && lv2.heroes.every(([l, m]) => l === 2 && m === 9000) && J(lv2.badges) === '["2","2"]' && /^Hôtel de ville · Niv\. 2/.test(lv2.line) && lv2.pulse && lv2.text === 'HÔTEL DE VILLE NIVEAU 2', lv2);
  await selectTavern();
  await p.evaluate(() => window.arrowEconomy.set({ gold: 50, food: 150 }));
  await L.wait(p, 300);
  const b3 = await button();
  await L.blur(p); await p.keyboard.press('KeyA'); await L.wait(p, 600);
  const after3 = { stock: await stock(), heroes: (await p.evaluate(() => window.__heroes())).length, queue: await p.evaluate((id) => window.__world.getById(id).productionOrders.length, tavern.id) };
  check('Heros deja la : l Auberge refuse un nouveau Paladin (bouton grise « Un seul Héros : Paladin déjà recruté », touche A sans effet, rien debite, rien en file)',
    b3 && b3.disabled && b3.title === 'Un seul Héros : Paladin déjà recruté' && after3.stock.gold === 50 && after3.stock.food === 150 && after3.heroes === 2 && after3.queue === 0, { b3, after3 });

  // ---- 8. Mort d'un Heros : les autres restent utilisables.
  await escape();
  await p.locator(`.hero-panel[data-hero-id="${h1}"] .hero-panel-portrait`).click(); await L.wait(p, 300);
  await p.evaluate((id) => { window.__world.getById(id).hp = 0; }, h1);
  await L.wait(p, 500);
  const down = await p.evaluate(() => ({ cards: window.__cards(), active: window.arrowHeroes.activeId(), owner: document.querySelector('.hero-actions').title, respawn: document.querySelector('.hero-panel--down .hero-panel-respawn')?.textContent }));
  await L.blur(p); await p.keyboard.press('Digit1'); await L.wait(p, 300);
  const targeting = await p.evaluate(() => ({ armed: document.querySelector('#game').classList.contains('canvas--spell-target'), hint: document.querySelector('.building-rotation-hint, .rotation-hint')?.textContent ?? '' }));
  await escape();
  check('Paladin 1 a terre : sa carte grisee avec compte a rebours ; la barre de sorts passe a un Heros debout (Paladin 2), dont le Soin s arme',
    down.cards[0].down && /à terre/.test(down.cards[0].name) && /\d+ s/.test(down.respawn ?? '') && down.active === h2 && down.owner === 'Sorts de Paladin 2' && targeting.armed, { down, targeting });
  const back = await p.waitForFunction((id) => window.__world.getById(id).alive, h1, { timeout: 25000, polling: 250 }).then(() => true).catch(() => false);
  await L.wait(p, 400);
  const backCards = await p.evaluate(() => window.__cards());
  check('Paladin 1 revient apres son delai : carte de nouveau normale', back && !backCards[0].down && backCards[0].name === 'Paladin 1', backCards);

  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
