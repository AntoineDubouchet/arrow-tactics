// Test EN JEU (2026-11-23) du ralliement pose sur une ressource, par les VRAIS gestes du joueur : Hotel de ville selectionne
// au clic, clic droit sur un arbre, un gisement de pierre, un gisement d'or, un buisson de baies -> le drapeau identifie la
// source (annonce, Entity.rally.node) ; un Villageois commande au raccourci [A] SORT avec un ordre de recolte de cette
// source (pas un deplacement suivi d'une decision de son autonomie), sans retour visuel d'ordre (aucun anneau jaune) ;
// le batiment RESTE SELECTIONNE apres la pose du drapeau (production immediate), au clic droit comme par le bouton
// Ralliement ; un HEROS recrute a l'Auberge avec un drapeau sur un gisement sort lui aussi avec l'ordre de recolte ;
// deplacer le drapeau ne detourne pas le Villageois deja sorti ; source epuisee : voisine du meme type ; clic droit dans
// l'INEXPLORE au-dessus d'une ressource cachee : simple point du terrain, rien n'est identifie ; clic droit sur le terrain :
// simple point. Regles de la simulation : tests/sim/ralliement-ressource.mts.
// Usage : node tests/run-game.mjs ralliement-ressource
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 900) : ''}`); };
const NAMES = { wood: 'Arbre', stone: 'Gisement de pierre', gold: 'Gisement d’or', food: 'Buisson de baies' };

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  const info = await p.evaluate(() => {
    const w = window.__world; const th = w.entities.find((e) => e.unitId === 'townhall');
    // PREPARATION : les deux Villageois de depart sont tenus inactifs (les emplacements des sources restent libres) et
    // le stock de nourriture couvre les Villageois commandes par le test.
    const vils = w.entities.filter((e) => e.worker && e.alive);
    w.issueCommand({ kind: 'stop', entityIds: vils.map((e) => e.id) });
    for (const e of vils) e.worker.autoRetryIn = 1e9;
    window.arrowEconomy.set({ food: 2000 });
    const explored = (n) => window.arrowPreview.decorAt('jeu', n.x, n.z)?.revealed === true;
    const nodes = [...w.resourceNodes.values()];
    const near = (res, extra = () => true) => nodes.filter((n) => n.resource === res && explored(n) && extra(n)).sort((a, b) => Math.hypot(a.x - th.x, a.z - th.z) - Math.hypot(b.x - th.x, b.z - th.z))[0];
    const hidden = nodes.filter((n) => window.arrowPreview.decorAt('jeu', n.x, n.z)?.revealed === false).sort((a, b) => Math.hypot(a.x - th.x, a.z - th.z) - Math.hypot(b.x - th.x, b.z - th.z))[0];
    // Arbre explore qui a une voisine du meme type a moins de 4 cases (source de repli).
    const grouped = near('wood', (n) => nodes.some((o) => o !== n && o.resource === 'wood' && Math.hypot(o.x - n.x, o.z - n.z) < 4));
    window.__names = Object.fromEntries(['wood', 'stone', 'gold', 'food'].map((r) => [r, null]));
    const tavern = w.entities.find((e) => e.unitId === 'tavern' && e.team === 'player' && e.alive && !e.construction);
    return { tavern: tavern ? { id: tavern.id, x: tavern.x, z: tavern.z } : null, th: { id: th.id, x: th.x, z: th.z }, wood: near('wood'), stone: near('stone'), gold: near('gold'), food: near('food'), grouped, hidden, kept: vils.map((e) => e.id) };
  });
  const view = await L.view(p);
  const toScreen = (x, z, lift = 0) => p.evaluate(([x, z, lift]) => window.__toScreen(x, z, window.__S.surfaceY(x, z) + lift), [x, z, lift]);
  const notice = () => p.evaluate(() => document.querySelector('.wave-indicator')?.innerText ?? '');
  const rally = () => p.evaluate((id) => { const r = window.__world.getById(id).rally; return r ? { x: r.x, z: r.z, node: r.node ?? null } : null; }, info.th.id);
  // Un clic sur l'Hotel de ville deja inspecte retire son inspection (bascule) : on ne clique que s'il ne l'est pas.
  const selectBuilding = async (b, dz = 1.2) => { await L.setView(p, { ...view, targetX: b.x, targetZ: b.z }); await L.wait(p, 250); if (await p.evaluate((id) => window.arrowInspection.primary() === id, b.id)) return; const s = await toScreen(b.x, b.z + dz); await p.mouse.click(s.x, s.y); await L.wait(p, 600); };
  const selectHall = () => selectBuilding(info.th);
  const inspected = (b) => p.evaluate((id) => window.arrowInspection.primary() === id, b.id);
  /** Clic droit sur le monde en (x, z), camera centree entre l'Hotel de ville et ce point. */
  const rightClick = async (x, z, lift = 0) => { await L.setView(p, { ...view, targetX: x, targetZ: z }); await L.wait(p, 300); const s = await toScreen(x, z, lift); await p.mouse.click(s.x, s.y, { button: 'right' }); await L.wait(p, 350); return s; };

  await selectHall();
  check('Hotel de ville selectionne au clic', await p.evaluate((id) => window.arrowInspection.primary() === id, info.th.id));

  // ---- Clic droit sur chaque ressource : drapeau POSE SUR LA SOURCE.
  const kept = [];
  for (const res of ['wood', 'stone', 'gold', 'food']) {
    const node = info[res];
    await rightClick(node.x, node.z, res === 'wood' ? 1.2 : 0);
    kept.push(await inspected(info.th));
    const r = await rally(); const text = await notice();
    check(`clic droit sur ${res} : le drapeau identifie la source (id, ressource, centre), annonce « Ralliement sur une ressource »`,
      !!r && r.node?.id === node.id && r.node.resource === res && Math.abs(r.x - node.x) < 1e-6 && Math.abs(r.z - node.z) < 1e-6 && /Ralliement sur une ressource/.test(text) && text.includes(NAMES[res].split(' ')[0]), { r, text });
  }
  await L.shot(p, 'ralliement-ressource-baies');
  check('apres chaque pose du drapeau au clic droit, l Hotel de ville reste la selection (fiche ouverte, production possible)', kept.length === 4 && kept.every(Boolean), kept);

  // ---- Sortie : ordre de recolte immediat, aucun anneau jaune de retour d'ordre.
  /** Commande un Villageois ([A]) et releve son PREMIER ordre vu apres sa sortie, et tout anneau jaune apparu d'ici la. */
  const produce = async () => {
    await p.evaluate((kept) => {
      const w = window.__world; const known = new Set(w.entities.filter((e) => e.worker || e.hero).map((e) => e.id));
      window.__out = { id: null, first: null, yellow: 0, frames: 0, kept };
      // Maillages d'anneau releves une fois (les anneaux de cible d'ordre existent des le lancement) : le releve par
      // image ne reparcourt pas la scene.
      const ringMeshes = []; window.__R.scene.traverse((m) => { if (m.userData?.groundRing) ringMeshes.push(m); });
      const tick = () => {
        const o = window.__out; o.frames++;
        if (o.id === null) { const n = w.entities.find((e) => (e.worker || e.hero) && e.alive && !known.has(e.id)); if (n) { o.id = n.id; o.hero = !!n.hero; o.first = JSON.parse(JSON.stringify(n.order)); o.at = { x: n.x, z: n.z }; } }
        for (const m of ringMeshes) { if (m.visible && m.material?.color?.getHex?.() === 0xffd23f) { let v = true; for (let q = m.parent; q; q = q.parent) if (!q.visible) v = false; if (v) o.yellow++; } }
        if (o.id === null || performance.now() < o.until) o.raf = requestAnimationFrame(tick);
      };
      window.__out.until = performance.now() + 45000;
      tick();
    }, info.kept);
    await p.keyboard.press('a');
    await p.waitForFunction(() => window.__out.id !== null, null, { timeout: 45000 });
    await L.wait(p, 900);
    return p.evaluate(() => { const o = window.__out; o.until = 0; const e = window.__world.getById(o.id); return { id: o.id, hero: o.hero, first: o.first, yellow: o.yellow, images: o.frames, now: JSON.parse(JSON.stringify(e.order)) }; });
  };
  // Aucune nouvelle selection : le raccourci [A] part de la fiche restee ouverte apres la pose du drapeau.
  const out1 = await produce();
  check('Villageois commande au raccourci [A] AUSSITOT apres la pose du drapeau (sans reselectionner), drapeau sur le buisson : il SORT avec un ordre de recolte de ce buisson (pas un deplacement), sans anneau jaune de retour d ordre',
    out1.first?.type === 'harvest' && out1.first.nodeId === info.food.id && out1.yellow === 0, out1);

  // ---- Drapeau deplace : le Villageois deja sorti garde sa recolte ; le suivant prend le nouveau drapeau (l'arbre).
  await selectHall();
  await rightClick(info.wood.x, info.wood.z, 1.2);
  await selectHall();
  const out2 = await produce();
  const first1 = await p.evaluate((id) => JSON.parse(JSON.stringify(window.__world.getById(id).order)), out1.id);
  check('drapeau deplace sur l arbre : le premier Villageois n est pas detourne (toujours sa boucle sur le buisson), le second sort avec la recolte de l arbre',
    ((first1.type === 'harvest' && first1.nodeId === info.food.id) || first1.type === 'deposit') && out2.first?.type === 'harvest' && out2.first.nodeId === info.wood.id && out2.yellow === 0, { first1, out2 });
  // Il recolte reellement (cargo) puis depose : la boucle complete.
  await p.waitForFunction((id) => { const e = window.__world.getById(id); return e.cargo.food > 0 || e.order.type === 'deposit'; }, out1.id, { timeout: 40000 });
  const worked = await p.evaluate((id) => { const e = window.__world.getById(id); return { food: e.cargo.food, order: e.order.type }; }, out1.id);
  check('le premier Villageois cueille reellement des baies', worked.food > 0 || worked.order === 'deposit', worked);

  // ---- Source epuisee a la sortie : voisine du meme type.
  if (info.grouped) {
    await selectHall();
    await rightClick(info.grouped.x, info.grouped.z, 1.2);
    const before = await rally();
    // PREPARATION : la source du drapeau est videe (quantite 0), comme si elle venait d'etre epuisee.
    await p.evaluate((id) => window.__world.resourceNodeAmounts.set(id, 0), info.grouped.id);
    await selectHall();
    const out3 = await produce();
    const next = out3.first?.type === 'harvest' ? await p.evaluate((id) => { const n = window.__world.resourceNodes.get(id); return n ? { id: n.id, resource: n.resource, x: n.x, z: n.z } : null; }, out3.first.nodeId) : null;
    check('source du drapeau epuisee a la sortie : le Villageois recolte une source VOISINE du meme type (a 6 cases du drapeau)',
      before?.node?.id === info.grouped.id && !!next && next.id !== info.grouped.id && next.resource === 'wood' && Math.hypot(next.x - info.grouped.x, next.z - info.grouped.z) <= 6 + 1e-6, { before, first: out3.first, next });
  } else check('source epuisee : arbre explore avec une voisine introuvable sur cette carte', false);

  // ---- Connaissances du joueur : ressource cachee dans l'inexplore.
  await selectHall();
  const hiddenState = await p.evaluate((n) => window.arrowPreview.decorAt('jeu', n.x, n.z), info.hidden);
  await rightClick(info.hidden.x, info.hidden.z, info.hidden.resource === 'wood' ? 1.2 : 0);
  const rh = await rally(); const th2 = await notice();
  check('clic droit dans l INEXPLORE, au-dessus d une ressource cachee : simple point du terrain, aucune source identifiee, annonce ordinaire',
    hiddenState?.revealed === false && !!rh && rh.node === null && th2.includes('Point de ralliement placé') && !/ressource/.test(th2), { hidden: info.hidden, rh, th2 });

  // ---- Bouton Ralliement de la fiche, puis clic gauche sur une source : meme regle, batiment toujours selectionne.
  await selectHall();
  await p.locator('.entity-info-action[data-action="setRally"]').click(); await L.wait(p, 300);
  await L.setView(p, { ...view, targetX: info.gold.x, targetZ: info.gold.z }); await L.wait(p, 300);
  { const s = await toScreen(info.gold.x, info.gold.z); await p.mouse.click(s.x, s.y); await L.wait(p, 400); }
  const rb = await rally();
  check('bouton Ralliement puis clic GAUCHE sur le gisement d or : le drapeau identifie la source ; l Hotel de ville reste la selection (le gisement n est pas selectionne a sa place)',
    rb?.node?.id === info.gold.id && await inspected(info.th), { rb, primary: await p.evaluate(() => window.arrowInspection.primary()) });

  // ---- Heros : recrute a l'Auberge du camp de depart, drapeau sur le gisement de pierre.
  if (info.tavern) {
    // PREPARATION : l'or du recrutement du Paladin (50) est ajoute au stock ; la nourriture l'a ete au debut.
    await p.evaluate(() => window.arrowEconomy.set({ gold: 500 }));
    await selectBuilding(info.tavern, 1);
    const tavernSelected = await inspected(info.tavern);
    await rightClick(info.stone.x, info.stone.z);
    const rt = await p.evaluate((id) => { const r = window.__world.getById(id).rally; return r ? { node: r.node ?? null } : null; }, info.tavern.id);
    const still = await inspected(info.tavern);
    const hero = await produce();
    check('Auberge selectionnee, clic droit sur le gisement de pierre, [A] aussitot : le Paladin (capable de recolter) SORT avec un ordre de recolte de ce gisement, sans anneau jaune',
      tavernSelected && still && rt?.node?.id === info.stone.id && hero.hero === true && hero.first?.type === 'harvest' && hero.first.nodeId === info.stone.id && hero.yellow === 0, { tavernSelected, still, rt, hero });
    await p.waitForFunction((id) => { const e = window.__world.getById(id); return e.hero.working === 'mine' || e.cargo.stone > 0; }, hero.id, { timeout: 40000 });
    const mining = await p.evaluate((id) => { const e = window.__world.getById(id); return { working: e.hero.working, stone: e.cargo.stone }; }, hero.id);
    check('le Paladin mine reellement le gisement', mining.working === 'mine' || mining.stone > 0, mining);
  } else check('Auberge du camp de depart introuvable', false);

  // ---- Point du terrain ordinaire.
  await selectHall();
  await rightClick(info.th.x + 1.5, info.th.z + 6.5);
  const rg = await rally(); const tg = await notice();
  check('clic droit sur le terrain : point de ralliement ordinaire (aucune source)', !!rg && rg.node === null && tg.includes('Point de ralliement placé'), { rg, tg });

  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
