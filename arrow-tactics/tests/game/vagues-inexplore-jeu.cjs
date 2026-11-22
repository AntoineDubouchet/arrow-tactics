// Tests EN JEU des vagues (2026-11-20, demandes d'Antoine), run reelle graine 12345, carte de reference :
//  - apparition : apres exploration par le Paladin dans la direction de la vague 1 (nord) puis retour, chaque ennemi
//    de la vague est CREE sur une case jamais exploree (grille du brouillard du rendu : la case et ses 8 voisines
//    inexplorees ; memoire d'exploration de la simulation : marge 2), donc jamais affiche a sa creation ; il est
//    revele normalement quand il entre en vision ;
//  - fin de vague : aucun gain (stock, inventaire, experience, niveau identiques avant / apres, sans mort d'ennemi
//    entre les deux releves : les ennemis sont retires sans mort), aucun panneau ni annonce de recompense ; le compte
//    a rebours de la vague suivante repart, la vague 2 arrive et respecte la meme regle d'apparition ;
//  - aucune case noire accessible (toute la carte exploree, memoire de la simulation) : aucun ennemi cree, vague en
//    attente (ni terminee ni gagnee), indicateur « en attente ».
// Le compte a rebours est ramene a zero par le crochet developpeur arrowWaves.hurry() (la vague part par son chemin
// normal). Usage : node tests/run-game.mjs vagues-inexplore
// ADAPTE le 2026-11-21 (G63) : la Survie commence sans Heros ; PREPARATION : un Paladin est cree pour ce test juste apres
// le lancement (L.addTestHero, a l'ancienne place du Heros de depart, au niveau de la ville), puis selectionne par son
// portrait (camera qui le suit), comme l'etait le Heros de depart au lancement.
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
    for (const u of urls.filter((n) => n.includes('/src/render/unitViews.ts'))) { const UV = (await import(u)).UnitViews; const s = UV.prototype.sync; if (!s.__p) { UV.prototype.sync = function (...a) { window.__uv = this; return s.apply(this, a); }; UV.prototype.sync.__p = true; } }
    const w = window.__world; const fog = () => window.__R.fog;
    window.__hero = () => w.entities.find((e) => e.hero && e.team === 'player');
    // Chaque creation d'ennemi : etat du brouillard du rendu (case et voisines) et memoire de la simulation, A CET INSTANT.
    window.__created = [];
    const sp = w.spawn;
    w.spawn = function (unitId, team, x, z, ...rest) {
      const e = sp.call(this, unitId, team, x, z, ...rest);
      if (team === 'enemy' && window.__log) {
        let around = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) around = Math.max(around, fog().stateAt(x + dx, z + dz));
        window.__created.push({ id: e.id, tick: this.tick, x, z, d: +Math.hypot(x - 0.5, z - 0.5).toFixed(1), fog: fog().stateAt(x, z), fogAround: around, simMarge: this.exploration.isUnexploredAround(x, z, 2), simExploree: this.exploration.isExplored(x, z) });
      }
      return e;
    };
    window.__log = true;
    window.__snap = () => { const h = window.__hero(); return JSON.stringify({ stock: window.arrowEconomy.stock(), inventaire: window.arrowItems.list().inventory, xp: h.hero.xp, niveau: h.hero.level, mana: Math.round(h.hero.maxMana) }); };
  });
  const hero = await p.evaluate(() => window.__hero().id);
  const walk = async (x, z) => {
    await p.evaluate(([id, x, z]) => window.__world.issueCommand({ kind: 'move', entityIds: [id], x, z }), [hero, x, z]);
    await p.waitForFunction((id) => window.__world.getById(id).order.type === 'move', hero, { timeout: 5000 });
    await p.waitForFunction((id) => window.__world.getById(id).order.type !== 'move', hero, { timeout: 60000 });
  };

  // ---- 1. Exploration au nord (direction de la vague 1), retour au camp, puis vague 1.
  await walk(0.5, -30); const far = await p.evaluate(() => ({ z: window.__hero().z, exploreNord: window.__R.fog.stateAt(0.5, -38.5) }));
  await walk(0.5, -6);
  await p.evaluate(() => window.arrowWaves.hurry());
  await p.waitForFunction(() => window.__created.length > 0, null, { timeout: 10000 }); await L.wait(p, 200);
  const w1 = await p.evaluate(() => ({ created: window.__created.slice(), shown: window.__created.map((c) => window.__uv.views.get(c.id)?.visible ?? null), state: window.arrowWaves.state() }));
  const okSpawn = (c) => c.fog === 0 && c.fogAround === 0 && c.simMarge && !c.simExploree;
  check('exploration : le Paladin a marche 30 cases au nord puis est revenu ; la zone a 38 cases au nord est exploree', far.z < -25 && far.exploreNord >= 1, far);
  check('vague 1 apres exploration : chaque ennemi cree sur une case jamais exploree (brouillard du rendu : case et 8 voisines noires ; simulation : marge 2), non affiche a sa creation',
    w1.created.length >= 2 && w1.created.every(okSpawn) && w1.shown.every((v) => v === false), { creations: w1.created.map((c) => ({ x: c.x, z: c.z, d: c.d, fog: c.fog, autour: c.fogAround, sim: c.simMarge })), affiches: w1.shown });
  check('effet sur la distance : creations a plus de 27 cases du centre du camp (22 a 23 avant la passe)', Math.min(...w1.created.map((c) => c.d)) > 27, w1.created.map((c) => c.d));

  // ---- 2. Revelation normale : les ennemis marchent vers le camp et apparaissent en entrant en vision.
  let revealed = null;
  for (let i = 0; i < 80 && !revealed; i++) {
    await L.wait(p, 500);
    revealed = await p.evaluate(() => { const fog = window.__R.fog; const e = window.__created.map((c) => window.__world.getById(c.id)).find((e) => e && e.alive && fog.isVisible(e.x, e.z)); return e ? { id: e.id, d: +Math.hypot(e.x - 0.5, e.z - 0.5).toFixed(1), vue: window.__uv.views.get(e.id)?.visible ?? null } : null; });
  }
  check('ennemi deja present : revele normalement des qu il entre en vision (modele affiche)', !!revealed && revealed.vue === true, revealed);

  // ---- 3. Fin de vague sans gain. Ennemis retires SANS mort (ni XP, ni butin) entre les deux releves.
  await p.evaluate(() => { for (const e of window.__world.entities) if (e.team === 'enemy' && e.alive && e.countsForDefeat) { e.lootPending = false; e.goldDrop = null; e.lootTableId = null; } });
  const before = await p.evaluate(() => window.__snap());
  const flashes = [];
  await p.evaluate(() => { window.__notices = []; const el = document.querySelector('.wave-indicator'); new MutationObserver(() => window.__notices.push(el.innerText.replace(/\s+/g, ' ').trim())).observe(el, { childList: true, subtree: true, characterData: true }); });
  // Tous les groupes de la vague doivent etre apparus avant de retirer les ennemis.
  await p.waitForFunction(() => window.arrowWaves.state().pendingGroups === 0, null, { timeout: 60000 });
  await p.evaluate(() => { for (const e of window.__world.entities) if (e.team === 'enemy' && e.alive && e.countsForDefeat) { e.alive = false; e.hp = 0; } });
  await p.waitForFunction(() => window.arrowWaves.state().wave === 2 && !window.arrowWaves.state().active, null, { timeout: 10000 }); await L.wait(p, 600);
  const after = await p.evaluate(() => ({ snap: window.__snap(), state: window.arrowWaves.state(), notices: [...new Set(window.__notices)], panneau: !!document.querySelector('.wave-reward'), hooks: typeof window.arrowRewards }));
  flashes.push(...after.notices);
  check('fin de vague 1 : stock, inventaire, experience et niveau strictement identiques avant / apres (aucun gain automatique)', after.snap === before, { avant: before.slice(0, 300), apres: after.snap.slice(0, 300) });
  check('fin de vague 1 : annonce « Vague 1 repoussée ! » sans recompense, aucun panneau de choix, crochet de recompense retire',
    after.notices.some((n) => n.includes('Vague 1 repoussée !')) && !after.notices.some((n) => /compense|quipement/.test(n)) && !after.panneau && after.hooks === 'undefined', { annonces: after.notices.slice(0, 6), panneau: after.panneau });
  check('succession : vague 2 annoncee, compte a rebours reparti sans attendre de validation', after.state.wave === 2 && after.state.nextInTicks > 0 && !after.state.active, after.state);

  // ---- 4. Vague 2 : meme regle, le Paladin s'etant deplace entre-temps (a l'est).
  await walk(14, 0.5);
  const n1 = await p.evaluate(() => window.__created.length);
  await p.evaluate(() => window.arrowWaves.hurry());
  await p.waitForFunction((n) => window.__created.length > n, n1, { timeout: 10000 }); await L.wait(p, 200);
  const w2 = await p.evaluate((n) => window.__created.slice(n), n1);
  check('vague 2 apres deplacement du Paladin : chaque ennemi cree sur une case jamais exploree, controlee a l instant de sa creation', w2.length >= 2 && w2.every(okSpawn), w2.map((c) => ({ x: c.x, z: c.z, d: c.d, fog: c.fog, autour: c.fogAround, sim: c.simMarge })));

  // ---- 5. Aucune case noire accessible : toute la carte exploree (memoire de la simulation), vague 3 en attente.
  await p.waitForFunction(() => window.arrowWaves.state().pendingGroups === 0, null, { timeout: 90000 });
  await p.evaluate(() => { for (const e of window.__world.entities) if (e.team === 'enemy' && e.alive && e.countsForDefeat) { e.lootPending = false; e.goldDrop = null; e.lootTableId = null; e.alive = false; e.hp = 0; } });
  await p.waitForFunction(() => window.arrowWaves.state().wave === 3 && !window.arrowWaves.state().active, null, { timeout: 10000 });
  const n2 = await p.evaluate(() => { window.__world.exploreDisc(0, 0, 10000); return window.__created.length; });
  await p.evaluate(() => window.arrowWaves.hurry());
  await L.wait(p, 4000);
  const blocked = await p.evaluate((n) => ({ crees: window.__created.length - n, state: window.arrowWaves.state(), indicateur: document.querySelector('.wave-indicator').innerText.replace(/\s+/g, ' ').trim(), ennemisVague: window.__world.entities.filter((e) => e.alive && e.team === 'enemy' && e.countsForDefeat).length }), n2);
  check('aucune case jamais exploree : aucun ennemi cree, vague 3 active et en attente (groupes dus, ni terminee ni gagnee), indicateur « en attente »',
    blocked.crees === 0 && blocked.ennemisVague === 0 && blocked.state.wave === 3 && blocked.state.active && blocked.state.pendingGroups > 0 && blocked.state.blockedGroup === 0 && /en attente/.test(blocked.indicateur), blocked);
  await p.screenshot({ path: L.OUT + 'vagues-en-attente.png' });
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
