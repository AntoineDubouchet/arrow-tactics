// Tests EN JEU de la nourriture (2026-11-22, G64, demande d'Antoine), VRAI lancement depuis le menu au format standard
// (x20, graine 12345), regles et ressources normales :
//  1. depart : 200 nourriture, 0 bois, 0 pierre, 20 or ; ligne economique « Nourriture 200 » avec son icone ; groupe garanti
//     de 6 buissons de baies dans l'enceinte (visibles), groupes exterieurs presents ;
//  2. brouillard : un buisson d'une zone jamais exploree n'est pas dessine (decor masque) ; il apparait quand la zone est
//     decouverte, sans compilation de shader (premiere apparition d'un groupe) ;
//  3. vrai debut : un Villageois selectionne, clic droit sur un buisson du camp -> cueillette au contact (geste forage),
//     cargo 10, depot a l'Hotel de ville : la ligne economique passe de 200 a 210, retour au buisson ;
//  4. recrutement d'un Villageois a l'Hotel de ville : « [A] Villageois — 50 nourriture · 8 s », 50 nourriture debitees ;
//     manque : bouton grise « Nourriture insuffisante (manque 20 nourriture) », touche A : message, rien debite ;
//  5. Paladin a l'Auberge : « Paladin — 150 nourriture, 50 or · 20 s » ; 20 or : « Or insuffisant (manque 30 or) » ;
//     avec 50 or (AJOUTES par le test) : recrute, sort de l'Auberge ; la partie continue (Villageois produit au travail) ;
//  6. epuisement d'un buisson : buisson vide (decor) a sa place, cases liberees, aucun programme de shader compile ;
//  7. HUD a 1600 x 900 et 1024 x 640 avec deux cartes de Heros et la minimap : ligne economique entiere dans l'ecran,
//     sans chevauchement (vague, minimap, cartes, barre de la ville) ; captures.
// Preparations annoncees : 30 or ajoutes pour le Paladin (5) ; un second Paladin cree par l'outil de test pour le HUD a deux
// cartes (7) ; quantite d'un buisson ramenee a 1 pour l'epuisement (6) ; un Villageois deplace instantanement pres d'un
// groupe exterieur pour decouvrir sa zone (2). Usage : node tests/run-game.mjs nourriture
// ATTENTE ADAPTEE le 2026-11-27 (integration G84) : preparation et attentes liees au camp standard (cadrages, rayons de vision, positions relatives a l'Hotel de ville).
// Ce script garde son contrat sur le monde d'avant (camp standard), demande par `monde=` ; le monde de reference
// d'une partie ordinaire est couvert par construction-jeu, depart-jeu, depart-sans-heros-jeu et placement-jeu.
process.env.TEST_QUERY_EXTRA = [process.env.TEST_QUERY_EXTRA, 'monde='].filter(Boolean).join('&');
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1400) : ''}`); };

const PAGE = String.raw`
window.__toScreen = (x, z, y) => { const v = new window.THREE.Vector3(x, y ?? window.__S.surfaceY(x, z), z).project(window.__R.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; };
window.__at = (id, dy) => { const e = window.__world.getById(id); return window.__toScreen(e.x, e.z, window.__S.surfaceY(e.x, e.z) + (dy ?? 0.6)); };
window.__actions = () => [...document.querySelectorAll('.entity-info-action')].map((b) => ({ text: b.textContent, disabled: b.disabled, title: b.title }));
window.__food = () => [...window.__world.resourceNodes.values()].filter((n) => n.resource === 'food');
window.__hudFood = () => document.querySelector('.economy-hud-item--food')?.textContent ?? null;
// Moteur WebGL du jeu (Renderer.renderer) : le portrait d'un Heros est dessine par un autre moteur (crochet __renderer).
window.__programs = () => window.__R.renderer.info.programs.length;
window.__rect = (sel) => { const e = document.querySelector(sel); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const r = e.getBoundingClientRect(); return r.width > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
`;

(async () => {
  const { browser, ctx } = await L.launch();
  const errors = [];
  const p = await L.openPage(ctx, '?seed=12345', errors, { standard: true });
  await p.getByRole('button', { name: 'Mode survie', exact: true }).click();
  await p.waitForFunction(() => window.__world && window.__world.tick > 0 && window.arrowLoading && !window.arrowLoading.state().active, null, { timeout: 180000 });
  await L.wait(p, 900);
  await L.overlays(p, false);
  await p.evaluate(PAGE);
  await p.evaluate(async () => {
    window.__flashes = [];
    for (const u of performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.includes('/src/ui/waveIndicator.ts'))) {
      const W = (await import(u)).WaveIndicator; const fl = W.prototype.flash;
      if (!fl.__patched) { W.prototype.flash = function (m) { window.__flashes.push(m); return fl.call(this, m); }; W.prototype.flash.__patched = true; }
    }
  });
  const flashCount = () => p.evaluate(() => window.__flashes.length);
  const flashesFrom = (n) => p.evaluate((n) => window.__flashes.slice(n), n);
  // Ennemis sans degats (mesures), comme les autres tests en jeu.
  await p.evaluate(() => { for (const e of window.__world.entities) if (e.team === 'enemy') e.stats.damage = 0; });
  const stock = () => p.evaluate(() => window.arrowEconomy.stock());
  const click = async (id, dy, button = 'left') => { const s = await p.evaluate(({ id, dy }) => window.__at(id, dy), { id, dy }); await p.mouse.click(s.x, s.y, { button }); await L.wait(p, 350); };
  const escape = async () => { await L.blur(p); await p.keyboard.press('Escape'); await L.wait(p, 150); if (await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))) { await p.keyboard.press('Escape'); await L.wait(p, 150); } };

  // ---- 1. Depart.
  const start = await p.evaluate(() => {
    const w = window.__world; const L0 = (window.__maps ?? []).at(-1);
    const th = w.entities.find((e) => e.alive && e.unitId === 'townhall');
    const food = window.__food();
    const inner = food.filter((n) => Math.hypot(n.x - th.x, n.z - th.z) < 15);
    return { stock: window.arrowEconomy.stock(), hud: window.__hudFood(), icon: !!document.querySelector('.economy-hud-icon--food'), board: w.boardWidth, food: food.length, inner: inner.length, innerShown: inner.filter((n) => window.arrowPreview.decorAt('jeu', n.x, n.z)?.revealed).length, villagers: w.entities.filter((e) => e.alive && e.worker).length, generator: L0?.generator };
  });
  check('depart : 200 nourriture, 0 bois, 0 pierre, 20 or ; ligne economique « Nourriture 200 » avec son icone ; 2 Villageois',
    J(start.stock) === J({ food: 200, wood: 0, stone: 0, gold: 20 }) && /Nourriture\s*200/.test(start.hud ?? '') && start.icon && start.villagers === 2, start);
  check(`baies : groupe garanti de 6 buissons dans l enceinte, dessines des le depart ; ${start.food} buissons dans le monde x20`, start.inner === 6 && start.innerShown === 6 && start.food > 100 && start.board >= 400, start);

  // ---- 2. Brouillard : groupe exterieur jamais explore, puis decouvert.
  const far = await p.evaluate(() => {
    const th = window.__world.entities.find((e) => e.alive && e.unitId === 'townhall');
    const list = window.__food().filter((n) => { const d = Math.hypot(n.x - th.x, n.z - th.z); return d > 45 && d < 80; }).sort((a, b) => Math.hypot(a.x - th.x, a.z - th.z) - Math.hypot(b.x - th.x, b.z - th.z));
    const n = list[0];
    return n ? { id: n.id, x: n.x, z: n.z, state: window.arrowPreview.decorAt('jeu', n.x, n.z), explored: window.__R.fog?.stateAt(n.x, n.z) ?? null } : null;
  });
  check('brouillard : un buisson d une zone jamais exploree (45 a 80 cases) n est pas dessine (decor masque, case jamais vue)', !!far && far.state && far.state.revealed === false && far.explored === 0, far);
  const prog0 = await p.evaluate(() => window.__programs());
  const scout = await p.evaluate((f) => {
    const w = window.__world; const v = w.entities.filter((e) => e.alive && e.worker)[1];
    v.x = v.prevX = f.x + 2.5; v.z = v.prevZ = f.z; w.issueCommand({ kind: 'stop', entityIds: [v.id] }); v.worker.autoRetryIn = 1e9; return v.id;
  }, far);
  await L.setView(p, { targetX: far.x, targetZ: far.z, viewHeight: 18 });
  await L.wait(p, 1500);
  const farAfter = await p.evaluate((f) => ({ state: window.arrowPreview.decorAt('jeu', f.x, f.z), programs: window.__programs() }), far);
  check(`brouillard : la zone decouverte, le groupe exterieur apparait (decor revele), sans compilation de shader (${farAfter.programs - prog0} programme)`, farAfter.state?.revealed === true && farAfter.programs === prog0, { prog0, farAfter });
  await L.shot(p, 'nourriture-groupe-exterieur');
  await p.evaluate((id) => { const w = window.__world; const v = w.getById(id); const th = w.entities.find((e) => e.alive && e.unitId === 'townhall'); v.x = v.prevX = th.x + 3; v.z = v.prevZ = th.z + 4; v.worker.autoRetryIn = 0; w.issueCommand({ kind: 'stop', entityIds: [id] }); }, scout);

  // ---- 3. Vrai debut : Villageois aux baies, depot.
  const setup = await p.evaluate(() => {
    const w = window.__world;
    const th = w.entities.find((e) => e.alive && e.unitId === 'townhall');
    const v = w.entities.filter((e) => e.alive && e.worker)[0];
    const bush = window.__food().filter((n) => Math.hypot(n.x - th.x, n.z - th.z) < 15).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
    return { v: v.id, bush: { id: bush.id, x: bush.x, z: bush.z }, th: { x: th.x, z: th.z } };
  });
  await L.setView(p, { targetX: (setup.bush.x + setup.th.x) / 2, targetZ: (setup.bush.z + setup.th.z) / 2, viewHeight: 22 });
  await L.wait(p, 400);
  await escape();
  await click(setup.v, 0.6);
  const bs = await p.evaluate((b) => window.__toScreen(b.x, b.z, window.__S.surfaceY(b.x, b.z) + 0.3), setup.bush);
  await p.mouse.click(bs.x, bs.y, { button: 'right' }); await L.wait(p, 500);
  const ordered = await p.evaluate(({ id, b }) => { const w = window.__world; const v = w.getById(id); const n = v.order.nodeId !== undefined ? w.resourceNodes.get(v.order.nodeId) : null; return { order: v.order.type, node: v.order.nodeId ?? null, resource: n?.resource ?? null, fromAimed: n ? Math.hypot(n.x - b.x, n.z - b.z) : null, label: document.querySelector('.pile-label')?.textContent ?? '' }; }, { id: setup.v, b: setup.bush });
  // Buissons colles : le clic peut designer le voisin du buisson vise ; la suite suit le buisson reellement ordonne.
  check('clic droit du Villageois selectionne sur un buisson du camp : ordre de recolte sur ce buisson (ou son voisin colle), etiquette « Buisson de baies — 100 nourriture »', ordered.order === 'harvest' && ordered.resource === 'food' && ordered.fromAimed <= 1.5 && /Buisson de baies — 100 nourriture/.test(ordered.label), ordered);
  if (ordered.node !== null) setup.bush = await p.evaluate((id) => { const n = window.__world.resourceNodes.get(id); return { id: n.id, x: n.x, z: n.z }; }, ordered.node);
  let forage = null; let dep = null;
  for (let i = 0; i < 80 && !dep; i++) {
    await L.wait(p, 500);
    const s = await p.evaluate(({ id, b }) => { const w = window.__world; const v = w.getById(id); const n = w.resourceNodes.get(b.id); const bx = n.block; const gap = Math.hypot(Math.max(0, bx.minX - v.x, v.x - bx.maxX), Math.max(0, bx.minZ - v.z, v.z - bx.maxZ)) - v.stats.radius; return { working: v.worker.working, cargo: v.cargo.food, order: v.order.type, gap, stock: window.arrowEconomy.stock().food, hud: window.__hudFood() }; }, { id: setup.v, b: setup.bush });
    if (!forage && s.working === 'forage') forage = s;
    if (s.stock >= 210) dep = s;
  }
  const back = await p.evaluate((id) => { const v = window.__world.getById(id); return { order: v.order.type, node: v.order.nodeId ?? v.cargo.returnTo?.nodeId ?? null }; }, setup.v);
  check('cueillette au contact (geste forage, bord du corps a moins de 0,35 case du buisson), depot a l Hotel de ville : ligne economique 200 -> 210 nourriture, puis retour au meme buisson',
    !!forage && forage.gap < 0.35 && !!dep && /Nourriture\s*210/.test(dep.hud ?? '') && back.node === setup.bush.id, { forage, dep, back });
  await L.shot(p, 'nourriture-cueillette');

  // ---- 4. Recrutement d'un Villageois.
  const th = await p.evaluate(() => { const t = window.__world.entities.find((e) => e.alive && e.unitId === 'townhall'); return { id: t.id, x: t.x, z: t.z }; });
  await L.setView(p, { targetX: th.x, targetZ: th.z, viewHeight: 18 }); await L.wait(p, 300);
  await escape(); await click(th.id, 1.5);
  const a1 = await p.evaluate(() => window.__actions());
  const s1 = await stock();
  await p.locator('.entity-info-action', { hasText: 'Villageois — 50 nourriture · 8 s' }).first().click(); await L.wait(p, 300);
  const s2 = await stock();
  check(`Hotel de ville : « [A] Villageois — 50 nourriture · 8 s » actif ; clic : ${s1.food} -> ${s2.food} nourriture, or inchange`, a1.some((a) => /\[A\] Villageois — 50 nourriture · 8 s/.test(a.text) && !a.disabled) && s2.food === s1.food - 50 && s2.gold === s1.gold, { a1, s1, s2 });
  const saved = s2.food;
  await p.evaluate(() => window.arrowEconomy.set({ food: 30 })); await L.wait(p, 400);
  const a2 = await p.evaluate(() => window.__actions());
  const f0 = await flashCount();
  await L.blur(p); await p.keyboard.press('KeyA'); await L.wait(p, 400);
  const s3 = await stock();
  const msg = (await flashesFrom(f0)).join(' | ');
  check('30 nourriture : bouton grise « Nourriture insuffisante (manque 20 nourriture) » (pas « Or insuffisant ») ; touche A : ce message, rien debite',
    a2.some((a) => /Villageois — 50 nourriture/.test(a.text) && a.disabled && a.title === 'Nourriture insuffisante (manque 20 nourriture)') && s3.food === 30 && /Nourriture insuffisante \(manque 20 nourriture\)/.test(msg), { a2, s3, msg });
  await p.evaluate((f) => window.arrowEconomy.set({ food: f }), saved);

  // ---- 5. Paladin.
  const tavern = await p.evaluate(() => { const t = window.__world.entities.find((e) => e.alive && e.unitId === 'tavern' && e.team === 'player'); return { id: t.id, x: t.x, z: t.z }; });
  await L.setView(p, { targetX: tavern.x, targetZ: tavern.z, viewHeight: 16 }); await L.wait(p, 300);
  await escape(); await click(tavern.id, 1);
  const a3 = await p.evaluate(() => window.__actions());
  check('Auberge, 20 or : « [A] Paladin — 150 nourriture, 50 or · 20 s » grise, « Or insuffisant (manque 30 or) »', a3.some((a) => /Paladin — 150 nourriture, 50 or · 20 s/.test(a.text) && a.disabled && a.title === 'Or insuffisant (manque 30 or)'), a3);
  // PREPARATION : 30 or ajoutes (50 en tout) pour le recrutement.
  await p.evaluate(() => window.arrowEconomy.set({ gold: 50 })); await L.wait(p, 400);
  const s4 = await stock();
  await p.locator('.entity-info-action', { hasText: 'Paladin — 150 nourriture, 50 or' }).first().click(); await L.wait(p, 300);
  const s5 = await stock();
  check(`Paladin commande : 150 nourriture et 50 or debites ensemble (${s4.food} -> ${s5.food}, ${s4.gold} -> ${s5.gold})`, s5.food === s4.food - 150 && s5.gold === 0, { s4, s5 });
  let paladin = null;
  for (let i = 0; i < 60 && !paladin; i++) { await L.wait(p, 500); paladin = await p.evaluate(() => { const h = window.__world.entities.find((e) => e.alive && e.hero && e.team === 'player'); return h ? { id: h.id } : null; }); }
  const alive = await p.evaluate(() => ({ villagers: window.__world.entities.filter((e) => e.alive && e.worker).length, tick: window.__world.tick, working: window.__world.entities.filter((e) => e.alive && e.worker && e.order.type !== 'guard').length }));
  check('le Paladin sort de l Auberge (une carte de Heros) ; la partie continue : 3 Villageois (le produit compris), au travail', !!paladin && alive.villagers === 3 && alive.working >= 2, { paladin, alive });

  // ---- 6. Epuisement : buisson vide, cases liberees, aucun shader compile.
  const prog1 = await p.evaluate(() => window.__programs());
  await p.evaluate((b) => window.__world.resourceNodeAmounts.set(b.id, Math.min(window.__world.resourceNodeAmounts.get(b.id), 1)), setup.bush);
  let gone = null;
  for (let i = 0; i < 60 && !gone; i++) {
    await L.wait(p, 500);
    gone = await p.evaluate((b) => { const w = window.__world; if (!w.depletedResourceNodes.has(b.id)) return null; let empty = 0; window.__scene.traverse((o) => { if (o.userData?.emptyBush === b.id) empty++; }); return { empty, cell: w.resourceCells.has(`${Math.floor(b.x)},${Math.floor(b.z)}`), decor: window.arrowPreview.decorAt('jeu', b.x, b.z) }; }, setup.bush);
  }
  await L.wait(p, 600);
  const prog2 = await p.evaluate(() => window.__programs());
  check(`epuisement en jeu : buisson retire (decor), buisson vide a sa place, case liberee ; aucun programme de shader compile (${prog2 - prog1})`, !!gone && gone.empty === 1 && !gone.cell && gone.decor?.removed === true && prog2 === prog1, { gone, prog1, prog2 });
  await L.setView(p, { targetX: setup.bush.x, targetZ: setup.bush.z, viewHeight: 12 }); await L.wait(p, 500);
  await L.shot(p, 'nourriture-buisson-vide');

  // ---- 7. HUD a deux tailles, deux cartes de Heros, minimap.
  await L.addTestHero(p); await L.wait(p, 600);
  const layout = async (w, h) => {
    await p.setViewportSize({ width: w, height: h }); await L.wait(p, 900);
    return p.evaluate(() => ({ eco: window.__rect('.economy-hud'), food: window.__rect('.economy-hud-item--food'), wave: window.__rect('.wave-indicator'), minimap: window.__rect('.minimap'), panels: window.__rect('.hero-panels'), xp: window.__rect('.hero-xp'), cards: document.querySelectorAll('.hero-panels .hero-panel').length, vw: innerWidth, vh: innerHeight, text: document.querySelector('.economy-hud')?.innerText.replace(/\s+/g, ' ') }));
  };
  const overlap = (a, b) => !!a && !!b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  for (const [w, h] of [[1600, 900], [1024, 640]]) {
    const r = await layout(w, h);
    const inside = r.eco && r.eco.l >= 0 && r.eco.r <= r.vw && r.eco.t >= 0 && r.eco.b <= r.vh && r.food && r.food.l >= r.eco.l;
    check(`HUD ${w} x ${h} (2 cartes de Heros, minimap) : ligne economique entiere dans l ecran (« ${r.text} »), sans chevauchement avec la vague, la minimap, les cartes ni la barre de la ville`,
      r.cards === 2 && inside && !overlap(r.eco, r.wave) && !overlap(r.eco, r.minimap) && !overlap(r.eco, r.panels) && !overlap(r.eco, r.xp) && !!r.minimap, r);
    await L.shot(p, `nourriture-hud-${w}x${h}`);
  }
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
