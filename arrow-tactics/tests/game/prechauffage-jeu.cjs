// Test EN JEU du prechauffage des shaders au lancement (2026-11-19, KI-81) : Mode survie graine 12345 (carte de
// reference) ; une fois l'ecran de chargement retire, chaque materiau de la scene a son programme, y compris ceux des
// objets encore caches par le brouillard (camps, unites, decors). Avant la correction, le premier camp decouvert
// compilait ses shaders en pleine partie (images figees ~1,1 a 1,4 s sur le monde x20, navigateur sans cache).
// Puis objets crees PENDANT la partie : premier et second butin d'un Maraudeur tue par le Heros (apparition, position,
// piece, couleur, ramassage) et carreaux de la Baliste, sans aucun shader compile (avant : premier butin et premier
// carreau ~1,2 a 1,6 s d'image figee chacun).
// ADAPTE le 2026-11-21 (G63) : la partie commence sans Heros ; PREPARATION : un Paladin est cree apres le controle du
// lancement (il tue les Maraudeurs et ramasse le butin, comme le Heros de depart avant) ; son apparition en pleine partie
// (cas du premier recrutement a l'Auberge) ne doit compiler aucun programme, ni la premiere selection de la partie (aucune
// unite n'est selectionnee au lancement : anneaux prepares derriere l'ecran de chargement).
// Usage : npm run test:game (ou VITE_BASE=http://localhost:5174/ node tests/game/prechauffage-jeu.cjs)
const L = require('./lib.cjs');
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra ? ' — ' + String(typeof extra === 'string' ? extra : L.J(extra)).slice(0, 1200) : ''}`); };
(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  const r = await p.evaluate(() => {
    const props = window.__renderer.properties;
    const hiddenOf = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return true; return false; };
    let materials = 0, hidden = 0, hiddenCamps = 0;
    const missing = new Map();
    window.__scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
      const isHidden = hiddenOf(o);
      for (const m of [].concat(o.material)) {
        materials++;
        if (isHidden) hidden++;
        if (props.get(m).currentProgram) continue;
        const k = `${m.type}${m.name ? ' ' + m.name : ''}${isHidden ? ' (cache)' : ''}`;
        missing.set(k, (missing.get(k) || 0) + 1);
      }
    });
    for (const c of window.__world.camps ?? []) if (c) hiddenCamps++;
    return { materials, hidden, camps: hiddenCamps, missing: [...missing].slice(0, 12) };
  });
  check(`scene apres lancement : ${r.materials} materiaux, dont ${r.hidden} sur des objets caches (${r.camps} camps sur la carte)`, r.materials > 100 && r.hidden > 0 && r.camps > 0, r);
  check('chaque materiau de la scene a son programme, objets caches compris (aucune compilation au premier affichage)', r.missing.length === 0, r.missing);
  // PREPARATION (2026-11-21, G63) : premier Paladin cree en pleine partie, comme un premier recrutement.
  const progBefore = await p.evaluate(() => window.__renderer.info.programs.length);
  await L.addTestHero(p); await L.wait(p, 800);
  const progAfter = await p.evaluate(() => window.__renderer.info.programs.length);
  check(`apparition du premier Paladin en pleine partie (premier recrutement) : aucun programme compile (${progAfter - progBefore})`, progAfter === progBefore, { progBefore, progAfter });
  // Premiere selection de la partie (aucune unite n'est selectionnee au lancement depuis G63) : anneau de selection deja
  // prepare derriere l'ecran de chargement (render/unitSelectionRing.ts, exposeRingsForShaderWarmup).
  await L.blur(p); await L.selectHero(p); await L.wait(p, 600);
  const progSelected = await p.evaluate(() => window.__renderer.info.programs.length);
  check(`premiere selection de la partie (portrait du Paladin, anneau de selection) : aucun programme compile (${progSelected - progAfter})`, progSelected === progAfter, { progAfter, progSelected });

  // ---- Butin et carreaux crees PENDANT la partie (2026-11-19) : deux Maraudeurs tues par le Heros (morts reelles,
  // la Baliste tire aussi) ; la chance de butin du Maraudeur est portee a 1 dans ce test seulement (12 % en jeu).
  const d = await p.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    for (const u of urls.filter((n) => n.includes('/src/data/loot.ts'))) (await import(u)).LOOT_TABLES.maraudeur.chance = 1;
    const { RARITIES, getEquipment } = await import(urls.find((n) => n.includes('/src/data/equipment.ts')));
    const w = window.__world, gl = window.__renderer, scene = window.__scene;
    const hero = w.entities.find((e) => e.hero);
    const dropView = (id) => { let v = null; scene.traverse((o) => { if (o.userData?.itemDropId === id) v = o; }); return v; };
    let views0 = 0; scene.traverse((o) => { if (o.userData?.itemDropId !== undefined) views0++; });
    const frames = []; let last = performance.now(), on = true;
    const loop = () => { const t = performance.now(); frames.push(t - last); last = t; if (on) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    const programs0 = gl.info.programs.length;
    let bolts = 0;
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const kill = async () => {
      const before = gl.info.programs.length, drops0 = w.itemDrops.length, f0 = frames.length;
      const e = w.spawn('maraudeur', 'enemy', hero.x + 1.6, hero.z + 0.4);
      e.stats.damage = 0; e.hp = Math.min(e.hp, 6);
      w.issueCommand({ kind: 'attack', entityIds: [hero.id], targetEntityId: e.id });
      for (let i = 0; i < 600 && e.alive; i++) { if (w.playerArrow.flights.length) bolts++; await wait(16); }
      let drop = null, view = null, piece = null;
      for (let i = 0; i < 200 && !piece; i++) {
        drop = w.itemDrops[drops0] ?? null;
        view = drop ? dropView(drop.id) : null;
        view?.traverse((o) => { if (o.isMesh && o.material?.customProgramCacheKey?.() === 'toon-unit-team') piece = o; });
        if (!piece) await wait(16);
      }
      await wait(500);
      const ring = view?.children.find((c) => c.isMesh && c.geometry.type === 'RingGeometry');
      return {
        mort: !e.alive, butin: !!drop, nouveauxProgrammes: gl.info.programs.length - before, imageMax: Math.round(Math.max(...frames.slice(f0))),
        visible: !!view && view.visible, position: !!view && !!drop && Math.abs(view.position.x - drop.x) < 1e-6 && Math.abs(view.position.z - drop.z) < 1e-6,
        piece: !!piece && !!gl.properties.get(piece.material).currentProgram, couleur: !!ring && drop && ring.material.color.getHex() === new window.THREE.Color(RARITIES[getEquipment(drop.itemId).rarity].color).getHex(),
        dropId: drop?.id ?? null,
      };
    };
    const a = await kill();
    // Ramassage par le Heros : butin pris, vue retiree.
    w.issueCommand({ kind: 'pickupItem', entityIds: [hero.id], dropId: a.dropId });
    for (let i = 0; i < 600 && !w.itemDrops[a.dropId]?.taken; i++) await wait(16);
    await wait(300);
    const pris = { taken: !!w.itemDrops[a.dropId]?.taken, vueRetiree: dropView(a.dropId) === null };
    const b = await kill();
    on = false;
    return { views0, a, b, pris, bolts, programmes: gl.info.programs.length - programs0 };
  });
  check(`apres le lancement, aucun butin affiche (prototype de prechauffage retire) : ${d.views0}`, d.views0 === 0);
  check(`premier butin cree pendant la partie (Maraudeur tue par le Heros) : apparu, visible, a sa position, piece et couleur de rarete, AUCUN shader compile (image la plus longue ${d.a.imageMax} ms)`,
    d.a.mort && d.a.butin && d.a.visible && d.a.position && d.a.piece && d.a.couleur && d.a.nouveauxProgrammes === 0, d.a);
  check('premier butin ramasse par le Heros : pris dans la simulation, vue retiree', d.pris.taken && d.pris.vueRetiree, d.pris);
  check(`second butin : meme rendu, aucun shader compile (image la plus longue ${d.b.imageMax} ms)`, d.b.mort && d.b.butin && d.b.visible && d.b.position && d.b.piece && d.b.couleur && d.b.nouveauxProgrammes === 0, d.b);
  check(`pendant les deux combats (${d.bolts > 0 ? 'carreaux de la Baliste observes en vol' : 'aucun carreau observe'}), aucun nouveau programme`, d.programmes === 0, { bolts: d.bolts, programmes: d.programmes });
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
