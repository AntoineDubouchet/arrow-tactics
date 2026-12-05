// Tests EN JEU de l'amelioration « Pieux defensifs » (2026-11-24, G72), run reelle graine 12345, carte de reference :
//  - fiche d'une palissade batie : bouton de recherche avec son cout (300 bois, 200 pierre, 150 or · 60 s), grise sans
//    les ressources ; un clic paie UNE fois ; la fiche d'une autre piece (la porte) montre la recherche en cours et
//    ne propose plus d'achat ; annulation depuis la porte : tout est rendu ;
//  - fin de la recherche : annonce, pieux dessines sur toutes les pieces baties, du cote EXTERIEUR du camp, aucun
//    sur un chantier ; la fiche indique « Terminé » ;
//  - ennemi au contact dehors : il perd des PV (4 affiches par seconde) ; porte : pieux fixes aux vantaux, ils
//    tournent avec eux a l'ouverture ; nouvelle ligne construite par le joueur : pieux une fois batie ;
//  - nouvelle partie : aucun pieu, amelioration de nouveau disponible ;
//  - recherche de la VILLE (2026-11-25) : meme etat sur la palissade, la porte et l'Hotel de ville ; annulation
//    depuis l'Hotel de ville ; le recrutement d'un Villageois avance pendant la recherche ; la piece de mur d'ou
//    elle a ete lancee est detruite : la recherche continue, rien n'est rendu ni perdu.
// ATTENTE ADAPTEE le 2026-11-25 : la recherche n'est plus dans la file d'une piece de mur (World.townResearch) ;
// la fiche d'une autre piece affiche « En recherche (ville) » au lieu de « lancée depuis une autre pièce du mur ».
// PREPARATION declaree : stock pose par arrowEconomy.set ; duree restante de la recherche ramenee a 1 s (la duree
// reelle de 60 s est verifiee par tests/sim/pieux-defensifs.mts) ; ennemi de test immobile et inoffensif.
// Usage : node tests/run-game.mjs pieux-defensifs
// ATTENTE ADAPTEE le 2026-12-05 : le camp est sans palissade (decision d'Antoine) ; ce test porte sur les murs du camp,
// il repose l'enceinte d'avant par `palissadeDepart=1` (main.ts).
process.env.TEST_QUERY_EXTRA = [process.env.TEST_QUERY_EXTRA, 'palissadeDepart=1'].filter(Boolean).join('&');
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1300) : ''}`); };

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  await p.evaluate(() => {
    for (const e of window.__world.entities) if (e.team === 'enemy') e.stats = { ...e.stats, aggroRange: 0, damage: 0 };
    window.__walls = () => window.__world.entities.filter((e) => e.alive && e.wall && e.team === 'player');
    window.__spikes = () => { const out = []; window.__scene.traverse((o) => { if (o.name === 'palisade_spikes' && o.visible) out.push(o); }); return out; };
    // ATTENTE ADAPTEE (2026-12-05, file compacte) : une commande de file porte son libelle complet dans aria-label.
    window.__panel = () => { const r = document.querySelector('.entity-info'); return { title: r?.querySelector('.entity-info-title')?.textContent ?? null, actions: [...(r?.querySelectorAll('.entity-info-action') ?? [])].map((b) => ({ t: b.getAttribute('aria-label') ?? b.textContent, off: b.disabled })), text: r?.innerText ?? '' }; };
    window.__flash = () => document.querySelector('.wave-indicator')?.innerText ?? '';
    // Degats des PIEUX seulement sur l'entite e pendant `seconds` de simulation : les PV sont releves toutes les 30 ms ;
    // un impact de pieux retire 20 PV internes (2 affiches), un carreau de la Baliste (tir automatique) 240 : les
    // carreaux sont comptes a part.
    window.__spikeDamage = async (e, seconds) => { const w = window.__world; const t0 = w.time; let hp = e.hp, spikes = 0, autres = 0; while (w.time - t0 < seconds) { await new Promise((r) => setTimeout(r, 30)); const d = Math.round(hp - e.hp); hp = e.hp; autres += Math.floor(d / 240) * 24; spikes += ((d % 240) / 20) * 2; } return { spikes, autres, duree: w.time - t0 }; };
  });
  const clickPiece = async (piece) => {
    await L.setView(p, { targetX: piece.x, targetZ: piece.z, viewHeight: 9, yawDeg: 18, pitchDeg: 40 }); await L.wait(p, 400);
    const s = await p.evaluate((g) => { const v = new window.THREE.Vector3(g.x, window.__S.surfaceY(g.x, g.z), g.z).project(window.__R.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; }, piece);
    await p.mouse.click(s.x, s.y); await L.wait(p, 350);
    return p.evaluate(() => window.__panel());
  };
  const pieces = await p.evaluate(() => { const w = window.__walls(); const seg = w.find((e) => !e.wall.door); const gate = w.find((e) => e.wall.door); return { seg: { id: seg.id, x: seg.x, z: seg.z }, gate: { id: gate.id, x: gate.x, z: gate.z }, total: w.length, gates: w.filter((e) => e.wall.door).length }; });
  const RESEARCH = /Rechercher : Pieux défensifs — 300 bois, 200 pierre, 150 or · 60 s/;

  // ---- 1. Fiche et achat.
  await p.evaluate(() => window.arrowEconomy.set({ wood: 100, stone: 50, gold: 20 }));
  const poor = await clickPiece(pieces.seg);
  const poorBtn = poor.actions.find((a) => RESEARCH.test(a.t));
  await p.evaluate(() => window.arrowEconomy.set({ wood: 700, stone: 500, gold: 400 }));
  await L.wait(p, 400);
  const rich = await p.evaluate(() => window.__panel());
  const richBtn = rich.actions.find((a) => RESEARCH.test(a.t));
  check('fiche d une palissade batie : « Rechercher : Pieux défensifs — 300 bois, 200 pierre, 150 or · 60 s », grise sans les ressources, active avec', /Palissade/.test(poor.title ?? '') && !!poorBtn && poorBtn.off === true && !!richBtn && richBtn.off === false, { poor: poor.actions, rich: rich.actions });
  // Deux clics dans la meme image sur le bouton (avant tout rafraichissement de la fiche) : une seule recherche.
  await p.evaluate(() => { const b = [...document.querySelectorAll('.entity-info-action')].find((x) => /Rechercher : Pieux défensifs/.test(x.textContent)); b.click(); b.click(); });
  await L.wait(p, 400);
  const bought = await p.evaluate(() => ({ stock: window.arrowEconomy.stock(), orders: window.__world.townResearch.length + window.__world.entities.reduce((n, e) => n + e.productionOrders.filter((o) => o.kind === 'research').length, 0), panel: window.__panel() }));
  check('achat : une seule recherche (celle de la ville, dans la file d aucun batiment), payee une fois (700 / 500 / 400 -> 400 / 300 / 250) ; la fiche ne propose plus de rechercher, elle montre la recherche en cours (annulable)',
    bought.orders === 1 && bought.stock.wood === 400 && bought.stock.stone === 300 && bought.stock.gold === 250 && !bought.panel.actions.some((a) => RESEARCH.test(a.t)) && bought.panel.actions.some((a) => /Pieux défensifs ✕/.test(a.t)) && /En recherche/.test(bought.panel.text), { stock: bought.stock, actions: bought.panel.actions });
  // Autre piece (la porte) : recherche en cours visible, aucun second achat ; annulation d'ici.
  const gatePanel = await clickPiece(pieces.gate);
  const gateStock = await p.evaluate(() => window.arrowEconomy.stock());
  check('fiche de la porte pendant la recherche : « En recherche (ville) », aucun bouton d achat, « Fermer et verrouiller » toujours la', /Porte/.test(gatePanel.title ?? '') && /En recherche \(ville\)/.test(gatePanel.text) && !gatePanel.actions.some((a) => RESEARCH.test(a.t)) && gatePanel.actions.some((a) => a.t === 'Fermer et verrouiller') && gateStock.wood === 400, gatePanel.actions);
  await p.locator('.entity-info-action[aria-label="Pieux défensifs ✕"]').first().click(); await L.wait(p, 350);
  const cancelled = await p.evaluate(() => ({ stock: window.arrowEconomy.stock(), orders: window.__world.townResearch.length, panel: window.__panel() }));
  check('annulation depuis la porte : recherche retiree, 300 bois, 200 pierre et 150 or rendus ; le bouton de recherche revient', cancelled.orders === 0 && cancelled.stock.wood === 700 && cancelled.stock.stone === 500 && cancelled.stock.gold === 400 && cancelled.panel.actions.some((a) => RESEARCH.test(a.t)), { stock: cancelled.stock, actions: cancelled.panel.actions });

  // ---- 1 bis. Recherche de la VILLE : Hotel de ville, puis piece de lancement detruite.
  const hall = await p.evaluate(() => { const h = window.__world.entities.find((e) => e.alive && e.team === 'player' && e.unitId === 'townhall'); return { id: h.id, x: h.x, z: h.z }; });
  const seg2 = await p.evaluate(() => { const s = window.__walls().filter((e) => !e.wall.door && !e.construction)[6]; return { id: s.id, x: s.x, z: s.z }; });
  await p.evaluate(() => window.arrowEconomy.set({ food: 600 }));
  await clickPiece(seg2);
  await p.locator('.entity-info-action', { hasText: 'Rechercher : Pieux défensifs' }).first().click(); await L.wait(p, 300);
  const hallPanel = await clickPiece(hall);
  await p.locator('.entity-info-action', { hasText: 'Villageois' }).first().click(); await L.wait(p, 1500);
  const hallState = await p.evaluate((id) => { const w = window.__world; const h = w.getById(id); return { queue: h.productionOrders.map((o) => ({ k: o.kind, fait: +(o.total - o.remaining).toFixed(2) })), town: w.townResearch.map((o) => ({ t: o.techId, fait: +(o.total - o.remaining).toFixed(2) })), panel: window.__panel(), stock: window.arrowEconomy.stock() }; }, hall.id);
  check('fiche de l Hotel de ville pendant la recherche : « Pieux défensifs — En recherche (ville) », annulable d ici, aucun bouton d achat ; un Villageois commande ensuite avance dans la file de l Hotel de ville pendant que la recherche avance de son cote (elle n est pas dans cette file)',
    /H[oô]tel de ville/i.test(hallPanel.title ?? '') && /En recherche \(ville\)/.test(hallPanel.text) && hallPanel.actions.some((a) => /Pieux défensifs ✕/.test(a.t)) && !hallPanel.actions.some((a) => RESEARCH.test(a.t))
    && hallState.queue.length === 1 && hallState.queue[0].k === 'unit' && hallState.queue[0].fait > 0.5 && hallState.town.length === 1 && hallState.town[0].fait > hallState.queue[0].fait,
    { titre: hallPanel.title, file: hallState.queue, ville: hallState.town });
  await p.locator('.entity-info-action[aria-label="Pieux défensifs ✕"]').first().click(); await L.wait(p, 400);
  const hallCancel = await p.evaluate((id) => { const w = window.__world; return { town: w.townResearch.length, queue: w.getById(id).productionOrders.map((o) => o.kind), stock: window.arrowEconomy.stock(), panel: window.__panel() }; }, hall.id);
  check('annulation depuis l Hotel de ville : recherche retiree, 300 bois, 200 pierre et 150 or rendus une fois ; le Villageois reste en file ; la fiche ne montre plus les pieux',
    hallCancel.town === 0 && hallCancel.stock.wood - hallState.stock.wood === 300 && hallCancel.stock.stone - hallState.stock.stone === 200 && hallCancel.stock.gold - hallState.stock.gold === 150 && hallCancel.queue.length === 1 && hallCancel.queue[0] === 'unit' && !/Pieux/.test(hallCancel.panel.text),
    { avant: hallState.stock, apres: hallCancel.stock, file: hallCancel.queue });
  // Relance depuis la palissade seg2, puis cette piece est detruite (PREPARATION : PV mis a 0, la simulation la retire).
  await clickPiece(seg2);
  await p.locator('.entity-info-action', { hasText: 'Rechercher : Pieux défensifs' }).first().click(); await L.wait(p, 400);
  const beforeKill = await p.evaluate(() => ({ stock: window.arrowEconomy.stock(), town: window.__world.townResearch.map((o) => +(o.total - o.remaining).toFixed(2)) }));
  await p.evaluate((id) => { window.__world.getById(id).hp = 0; }, seg2.id);
  await p.waitForFunction((id) => { const e = window.__world.getById(id); return !e || !e.alive; }, seg2.id, { timeout: 10000 });
  await L.wait(p, 1200);
  const gateAfterKill = await clickPiece(pieces.gate);
  const afterKill = await p.evaluate((id) => { const w = window.__world; const e = w.getById(id); return { vivante: !!e && e.alive, stock: window.arrowEconomy.stock(), town: w.townResearch.map((o) => +(o.total - o.remaining).toFixed(2)) }; }, seg2.id);
  check('piece de mur de lancement detruite pendant la recherche : la recherche continue d avancer, rien n est rendu ni perdu ; la fiche de la porte la montre toujours, sans bouton d achat',
    beforeKill.town.length === 1 && afterKill.vivante === false && afterKill.town.length === 1 && afterKill.town[0] > beforeKill.town[0] + 0.8 && J(afterKill.stock) === J(beforeKill.stock)
    && /En recherche \(ville\)/.test(gateAfterKill.text) && !gateAfterKill.actions.some((a) => RESEARCH.test(a.t)) && gateAfterKill.actions.some((a) => /Pieux défensifs ✕/.test(a.t)),
    { avant: beforeKill, apres: afterKill });

  // ---- 2. Recherche (lancee depuis une palissade detruite depuis) menee a son terme.
  await L.setView(p, { targetX: pieces.gate.x, targetZ: pieces.gate.z, viewHeight: 11, yawDeg: 18, pitchDeg: 42 }); await L.wait(p, 300);
  await p.screenshot({ path: L.OUT + 'pieux-1-avant.png' });
  const before = await p.evaluate(() => ({ spikes: window.__spikes().length, rule: window.__world.wallSpikes }));
  // PREPARATION : duree restante ramenee a 1 s.
  await p.evaluate(() => { for (const o of window.__world.townResearch) o.remaining = 1; });
  await p.waitForFunction(() => window.__world.wallSpikes !== null, null, { timeout: 15000 });
  const flash = await p.evaluate(() => window.__flash());
  await L.wait(p, 500);
  const done = await p.evaluate(() => {
    const w = window.__world; const rule = w.wallSpikes; const walls = window.__walls(); const spikes = window.__spikes();
    const built = walls.filter((e) => !e.construction);
    // Cote : centre du maillage de pieux plus loin du centre du camp que l'axe du mur.
    const box = new window.THREE.Box3(); const c = new window.THREE.Vector3();
    let outside = 0;
    for (const s of spikes) { box.setFromObject(s); box.getCenter(c); let host = null, best = Infinity; for (const e of built) { const d = Math.hypot(e.x - c.x, e.z - c.z); if (d < best) { best = d; host = e; } } if (host && Math.hypot(c.x - rule.interior.x, c.z - rule.interior.z) > Math.hypot(host.x - rule.interior.x, host.z - rule.interior.z) + 0.1) outside++; }
    return { rule, spikes: spikes.length, built: built.length, gates: built.filter((e) => e.wall.door).length, outside, panel: window.__panel(), stock: window.arrowEconomy.stock() };
  });
  check('fin de la recherche : annonce « Recherche terminée : Pieux défensifs », regle fournie a la simulation (2 degats affiches par impact, 0,5 s) ; aucun pieu avant, un maillage de pieux par segment bati et deux par porte ensuite, tous du cote exterieur du camp ; fiche : « Terminé »',
    before.spikes === 0 && before.rule === null && /Recherche terminée : Pieux défensifs/.test(flash) && done.rule && done.rule.damage === 20 && done.rule.interval === 0.5 && done.spikes === done.built + done.gates && done.outside === done.spikes && /Terminé/.test(done.panel.text) && !done.panel.actions.some((a) => /Pieux/.test(a.t)) && done.stock.wood === 400,
    { flash, spikes: done.spikes, built: done.built, gates: done.gates, outside: done.outside, rule: done.rule });
  await L.wait(p, 300);
  await p.screenshot({ path: L.OUT + 'pieux-2-apres.png' });

  // ---- 3. Ennemi au contact dehors ; porte ouverte.
  // PREPARATION : les defenses du joueur (Tour, unites) ne frappent pas pendant la mesure, seuls les pieux blessent.
  await p.evaluate(() => { for (const e of window.__world.entities) if (e.team === 'player') e.stats = { ...e.stats, damage: 0 }; });
  const fight = await p.evaluate(async () => {
    const w = window.__world; const rule = w.wallSpikes; const seg = window.__walls().find((e) => !e.wall.door && !e.construction);
    const ux = seg.wall.bx - seg.wall.ax, uz = seg.wall.bz - seg.wall.az, len = Math.hypot(ux, uz);
    let nx = -uz / len, nz = ux / len; if ((seg.x - rule.interior.x) * nx + (seg.z - rule.interior.z) * nz < 0) { nx = -nx; nz = -nz; }
    const mk = (x, z) => { const e = w.spawn('maraudeur', 'enemy', x, z); e.stats = { ...e.stats, moveSpeed: 0, aggroRange: 0, damage: 0, maxHp: 100000 }; e.hp = 100000; e.order = { type: 'guard' }; return e; };
    const foe = mk(seg.x + nx * 0.6, seg.z + nz * 0.6);
    const far = mk(seg.x + nx * 2.2, seg.z + nz * 2.2);
    const hpWall = seg.hp;
    const m = await window.__spikeDamage(foe, 4);
    const out = { perdus: m.spikes, autres: m.autres, duree: m.duree, loin: (100000 - far.hp) / 10, mur: hpWall - seg.hp, dist: Math.hypot(foe.x - seg.x, foe.z - seg.z) };
    foe.alive = false; foe.hp = 0; far.alive = false; far.hp = 0;
    return out;
  });
  check('ennemi au contact de la palissade, dehors : environ 4 degats affiches par seconde ; ennemi a deux cases : rien ; PV du mur inchanges',
    fight.perdus / fight.duree > 3.4 && fight.perdus / fight.duree < 4.6 && fight.loin % 24 === 0 && fight.mur === 0, fight);
  // Porte : pieux sur les vantaux, tournes avec eux a l'ouverture (un allie marche vers elle).
  const gateView = () => p.evaluate((id) => { const w = window.__world; const g = w.getById(id); const out = []; window.__scene.traverse((o) => { if (o.name === 'palisade_spikes' && /_door_(left|right)$/.test(o.parent?.name ?? '')) { const q = new window.THREE.Vector3(); const b = new window.THREE.Box3().setFromObject(o); b.getCenter(q); if (Math.hypot(q.x - g.x, q.z - g.z) < 3) out.push({ leaf: o.parent.name, rot: +o.parent.rotation.y.toFixed(2), x: +q.x.toFixed(2), z: +q.z.toFixed(2) }); } }); return { open: g.wall.door.open, leaves: out }; }, pieces.gate.id);
  await L.setView(p, { targetX: pieces.gate.x, targetZ: pieces.gate.z, viewHeight: 8, yawDeg: 18, pitchDeg: 40 }); await L.wait(p, 500);
  const shut = await gateView();
  await p.screenshot({ path: L.OUT + 'pieux-3-porte-fermee.png' });
  // Un Villageois, a l'interieur, marche vers la porte : elle s'ouvre ; il s'arrete dans l'ouverture (elle reste
  // ouverte tant qu'un corps allie l'occupe).
  const ally = await p.evaluate((g) => { const w = window.__world; const rule = w.wallSpikes; const dx = g.x - rule.interior.x, dz = g.z - rule.interior.z, d = Math.hypot(dx, dz); const v = w.spawn('villageois', 'player', g.x - (dx / d) * 2.2, g.z - (dz / d) * 2.2); v.worker.autoRetryIn = 1e9; w.issueCommand({ kind: 'move', entityIds: [v.id], x: g.x, z: g.z }); return v.id; }, pieces.gate);
  await p.waitForFunction((id) => window.__world.getById(id).wall.door.open, pieces.gate.id, { timeout: 10000 }).catch(() => {});
  await p.waitForFunction(([id, g]) => { const v = window.__world.getById(id); return Math.hypot(v.x - g.x, v.z - g.z) < 0.5; }, [ally, pieces.gate], { timeout: 10000 }).catch(() => {});
  await p.evaluate((id) => { const v = window.__world.getById(id); v.order = { type: 'guard' }; v.stats = { ...v.stats, moveSpeed: 0 }; }, ally);
  await L.wait(p, 900);
  const opened = await gateView();
  await p.screenshot({ path: L.OUT + 'pieux-4-porte-ouverte.png' });
  // Ennemi pose devant l'ouverture, la ou les pieux de la porte FERMEE le blesseraient : porte ouverte, rien.
  const openFoe = await p.evaluate(async (g) => {
    const w = window.__world; const rule = w.wallSpikes; const gate = w.getById(g.id);
    const dx = g.x - rule.interior.x, dz = g.z - rule.interior.z, d = Math.hypot(dx, dz);
    const e = w.spawn('maraudeur', 'enemy', g.x + (dx / d) * 0.65, g.z + (dz / d) * 0.65); e.stats = { ...e.stats, moveSpeed: 0, aggroRange: 0, damage: 0, maxHp: 100000 }; e.hp = 100000; e.order = { type: 'guard' };
    let alwaysOpen = true; const watch = setInterval(() => { if (!gate.wall.door.open) alwaysOpen = false; }, 40);
    const m = await window.__spikeDamage(e, 2.5); clearInterval(watch);
    e.alive = false; e.hp = 0; return { lost: m.spikes, autres: m.autres, alwaysOpen };
  }, pieces.gate);
  check('porte : deux rangs de pieux fixes aux vantaux ; ouverte par un allie qui marche vers elle : les vantaux ont pivote d un quart de tour, les pieux avec eux ; un ennemi place devant l ouverture (zone des pieux de la porte fermee) ne recoit aucun degat tant qu elle est ouverte',
    shut.leaves.length === 2 && shut.leaves.every((l) => l.rot === 0) && !shut.open && opened.open && opened.leaves.length === 2 && opened.leaves.every((l) => Math.abs(Math.abs(l.rot) - 1.57) < 0.05) && opened.leaves.some((l, i) => Math.hypot(l.x - shut.leaves[i].x, l.z - shut.leaves[i].z) > 0.15) && openFoe.alwaysOpen && openFoe.lost === 0,
    { shut, opened, openFoe });
  await p.evaluate((id) => { const v = window.__world.getById(id); v.alive = false; v.hp = 0; }, ally);

  // ---- 4. Chantier : aucun pieu ; piece batie : pieux (meme chemin pour une ligne tracee par le joueur, dont
  // les pieces sont des chantiers jusqu'a la fin de leur construction ; le cote d'une ligne tracee dans un sens ou
  // dans l'autre est verifie par tests/sim/pieux-defensifs.mts). PREPARATION : une piece batie de l'enceinte est
  // remise en chantier un instant (etat pose pour l'essai), puis rendue.
  const built = await p.evaluate(async () => {
    const seg = window.__walls().filter((e) => !e.wall.door && !e.construction)[3];
    const near = () => { let n = 0; const box = new window.THREE.Box3(); const c = new window.THREE.Vector3(); for (const s of window.__spikes()) { box.setFromObject(s); box.getCenter(c); if (Math.hypot(c.x - seg.x, c.z - seg.z) < 0.9) n++; } return n; };
    const n0 = near();
    seg.construction = { progress: 0.5, buildTime: 3 };
    await new Promise((r) => setTimeout(r, 500));
    const during = near();
    seg.construction = null;
    await new Promise((r) => setTimeout(r, 500));
    return { avant: n0, chantier: during, bati: near() };
  });
  check('piece en chantier : ses pieux sont retires ; chantier termine : ils reviennent', built.avant === 1 && built.chantier === 0 && built.bati === 1, built);

  // ---- 5. Nouvelle partie : remise a zero.
  await p.keyboard.press('Escape'); await L.wait(p, 400);
  for (let i = 0; i < 3 && !(await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))); i++) { await p.keyboard.press('Escape'); await L.wait(p, 200); }
  await p.locator('.screen-pause').getByRole('button', { name: 'Quitter', exact: true }).click(); await L.wait(p, 300);
  await p.locator('.screen-overlay--visible').getByRole('button', { name: 'Quitter', exact: true }).last().click(); await L.wait(p, 600);
  await p.getByRole('button', { name: 'Mode survie', exact: true }).click(); await L.wait(p, 2500);
  await p.waitForFunction(() => window.arrowLoading && !window.arrowLoading.state().active && window.__world.tick > 0, null, { timeout: 60000 }); await L.wait(p, 800);
  const fresh = await p.evaluate(() => ({ rule: window.__world.wallSpikes, spikes: window.__spikes().length, walls: window.__walls().length }));
  check('nouvelle partie : aucune regle de pieux, aucun pieu dessine sur l enceinte de depart', fresh.rule === null && fresh.spikes === 0 && fresh.walls > 10, fresh);
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
  process.exit(failures ? 1 : 0);
})();
