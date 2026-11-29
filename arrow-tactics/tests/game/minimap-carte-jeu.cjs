// Tests EN JEU du CONTENU de la minimap redessinee (2026-11-24, G71), run reelle graine 12345, carte de reference :
//  - fond cartographique en cache : plusieurs pixels par case, calcule une fois, jamais refait au zoom ni au
//    deplacement ; mise a jour LOCALE quand un arbre est abattu ;
//  - brouillard : aucune case inexploree ne laisse voir de terrain (noir jusqu'au centre de la case voisine connue),
//    explore hors vision plus sombre que visible ;
//  - symboles : un gisement ou un camp inconnu n'a aucun symbole ; il apparait une fois sa case exploree ; un
//    gisement epuise perd le sien ; petit gisement : symbole plus petit ;
//  - vue de depart : palier 36, village au centre ; repere du nord dessine en haut du disque ;
//  - cout du dessin.
// Les coordonnees, les clics, le glisser, le zoom, les alertes et la disposition a 1600 x 900 et 1024 x 640 restent
// verifies par minimap-espace-jeu et minimap-zoom-alertes-jeu.
// Usage : node tests/run-game.mjs minimap-carte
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
  await p.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    for (const u of urls.filter((n) => n.includes('/src/ui/minimap.ts'))) { const M = (await import(u)).Minimap; const up = M.prototype.update; if (!up.__p) { M.prototype.update = function (...a) { window.__mm = this; return up.apply(this, a); }; M.prototype.update.__p = true; } }
    for (const e of window.__world.entities) if (e.team === 'enemy') e.stats.damage = 0;
    const canvas = () => document.querySelector('.minimap-canvas');
    /** Couleur du pixel du canvas sous le point monde. */
    window.__mmAt = (x, z) => { const q = window.__mm.canvasOf(x, z); const d = canvas().getContext('2d').getImageData(Math.round(q.x), Math.round(q.z), 1, 1).data; return [d[0], d[1], d[2]]; };
    /** Pixels d'une teinte (predicat) dans un carre autour du point monde. */
    window.__mmCount = (x, z, r, test) => { const q = window.__mm.canvasOf(x, z); const d = canvas().getContext('2d').getImageData(Math.round(q.x) - r, Math.round(q.z) - r, 2 * r + 1, 2 * r + 1).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (test(d[i], d[i + 1], d[i + 2])) n++; return n; };
    window.__isGold = (r, g, b) => r > 220 && g > 170 && g < 225 && b < 110;
    window.__isStone = (r, g, b) => r > 180 && g > 185 && b > 190 && Math.abs(r - b) < 25;
    window.__isCamp = (r, g, b) => r > 170 && g < 75 && b < 60;
  });
  await p.waitForFunction(() => !!window.__mm && window.__mm.stats.draws > 2, null, { timeout: 10000 });
  await L.wait(p, 600);

  // ---- 1. Fond en cache, vue de depart.
  const base = await p.evaluate(() => { const m = window.__mm; const t = m.terrain; return { px: m.stats.basePx, builds: m.stats.terrainBuilds, baseMs: Math.round(m.stats.baseMs), canvas: [m.base.width, m.base.height], cells: [t.width, t.height], zoom: m.zoomState(), dpr: devicePixelRatio, cw: document.querySelector('.minimap-canvas').width, size: document.querySelector('.minimap-canvas').getBoundingClientRect().width }; });
  const hall = await p.evaluate(() => { const h = window.__world.entities.find((e) => e.alive && e.unitId === 'townhall'); const q = window.__mm.canvasOf(h.x, h.z); return { x: h.x, z: h.z, px: q.x, pz: q.z, half: document.querySelector('.minimap-canvas').width / 2 }; });
  check('fond cartographique : image en cache de plusieurs pixels par case (8 sur la carte de reference), calculee une fois ; vue de depart au palier 36, Hotel de ville pres du centre du disque',
    base.px >= 3 && base.px === 8 && base.canvas[0] === base.cells[0] * base.px && base.builds === 1 && base.zoom.radius === 36 && !base.zoom.world && Math.hypot(hall.px - hall.half, hall.pz - hall.half) < hall.half * 0.35, { base, hall: [Math.round(hall.px), Math.round(hall.pz)] });

  // ---- 2. Brouillard : aucune case inexploree ne montre de terrain. Le fond et le brouillard sont lus SEULS (cadre
  // de la camera et reperes retires le temps de la lecture : le cadre passe legitimement sur le noir).
  const fog = await p.evaluate(async () => {
    const m = window.__mm, t = m.terrain, f = window.__R.fog;
    const provider = m.frame; m.frame = () => ({ ...provider(), dots: [], camps: [], view: null }); m.dotsAt = -Infinity;
    await new Promise((r) => setTimeout(r, 400));
    const v = m.view; const c = document.querySelector('.minimap-canvas'); const ctx = c.getContext('2d'); const half = c.width / 2; const s = half / v.r;
    const img = ctx.getImageData(0, 0, c.width, c.height).data;
    let unknown = 0, leaks = 0, worst = 0; const lumOf = { 1: [], 2: [] };
    for (let cz = 0; cz < t.height; cz++) for (let cx = 0; cx < t.width; cx++) {
      if (!t.inside[cz * t.width + cx]) continue;
      const wx = t.minX + cx + 0.5, wz = t.minZ + cz + 0.5;
      const x = half + (wx - v.cx) * s, z = half + (wz - v.cz) * s;
      if (Math.hypot(x - half, z - half) > half * 0.8) continue;
      const st = f.stateAt(wx, wz);
      // Toute la case : ses quatre coins et son centre.
      const pts = st === 0 ? [[0, 0], [-0.49, -0.49], [0.49, -0.49], [-0.49, 0.49], [0.49, 0.49]] : [[0, 0]];
      let l = 0;
      for (const [ox, oz] of pts) { const i = (Math.round(z + oz * s) * c.width + Math.round(x + ox * s)) * 4; l = Math.max(l, img[i] + img[i + 1] + img[i + 2]); }
      if (st === 0) { unknown++; if (l > 45) leaks++; worst = Math.max(worst, l); }
      else if (t.ground[cz * t.width + cx] === 0 && !m.forest[cz * t.width + cx]) lumOf[st].push(l);
    }
    const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;
    // Donnee : le voile lisse d'une case inexploree et de ses huit voisines vaut 255 (opaque).
    let soft = 0;
    for (let cz = 1; cz < t.height - 1; cz++) for (let cx = 1; cx < t.width - 1; cx++) {
      if (!t.inside[cz * t.width + cx] || f.stateAt(t.minX + cx + 0.5, t.minZ + cz + 0.5) !== 0) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (m.fogImage.data[((cz + dz) * t.width + cx + dx) * 4 + 3] !== 255) soft++;
    }
    m.frame = provider; m.dotsAt = -Infinity;
    return { unknown, leaks, worst, soft, explore: med(lumOf[1]), visible: med(lumOf[2]), n: [lumOf[1].length, lumOf[2].length] };
  });
  check('brouillard : aucune case inexploree du disque ne laisse voir de terrain (centre et quatre coins noirs) ; herbe exploree hors vision plus sombre que l herbe visible',
    fog.unknown > 200 && fog.leaks === 0 && fog.soft === 0 && fog.n[0] > 20 && fog.n[1] > 50 && fog.visible > fog.explore * 1.35 && fog.explore > 40, fog);

  // ---- 3. Symboles : inconnus absents ; reveles a l'exploration ; retires a l'epuisement.
  const pick = await p.evaluate(() => {
    const m = window.__mm, f = window.__R.fog; const w = window.__world;
    const hidden = m.terrain.sources.filter((s) => f.stateAt(s.x, s.z) === 0);
    const known = m.terrain.sources.filter((s) => f.stateAt(s.x, s.z) !== 0);
    const gold = hidden.filter((s) => s.kind === 'gold' && !s.small).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    const small = hidden.filter((s) => s.small).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    const camp = w.camps.map((c) => ({ x: c.x, z: c.z, id: c.id })).find((c) => f.stateAt(c.x, c.z) === 0);
    return { hidden: hidden.length, known: known.length, gold, small, camp, smallCount: m.terrain.sources.filter((s) => s.small).length };
  });
  // Monde entier : tout est dans le disque.
  for (let i = 0; i < 6; i++) { await p.click('.minimap-zoom--out', { timeout: 1000 }).catch(() => {}); await L.wait(p, 120); }
  await L.wait(p, 300);
  const before = await p.evaluate((pk) => ({ symbols: window.__mm.stats.symbols, camps: window.__mm.frame().camps.length, goldPx: window.__mmCount(pk.gold.x, pk.gold.z, 4, window.__isGold), campPx: pk.camp ? window.__mmCount(pk.camp.x, pk.camp.z, 6, window.__isCamp) : -1, lum: window.__mmAt(pk.gold.x, pk.gold.z) }), pick);
  check('aucune revelation : gisement d or et camp en zone inexploree sans symbole (pixels noirs), aucun camp fourni a la minimap',
    !!pick.gold && before.goldPx === 0 && before.lum[0] + before.lum[1] + before.lum[2] < 45 && before.camps === 0 && (!pick.camp || before.campPx === 0), { pick: { gold: pick.gold, camp: pick.camp }, before });
  // Exploration : une source de vision de test pres du gisement, une pres du camp, une pres d'un petit gisement.
  await p.evaluate((pk) => {
    const w = window.__world; const mk = (x, z) => { const e = w.spawn('fantassin', 'player', x, z); e.stats = { ...e.stats, aggroRange: 0, moveSpeed: 0 }; e.order = { type: 'guard' }; return e.id; };
    window.__scouts = [mk(pk.gold.x + 2.5, pk.gold.z + 0.5), ...(pk.small ? [mk(pk.small.x + 1.5, pk.small.z + 0.5)] : []), ...(pk.camp ? [mk(pk.camp.x + 7.5, pk.camp.z + 0.5)] : [])];
    for (const g of w.entities) if (g.team === 'enemy') { g.stats = { ...g.stats, aggroRange: 0, damage: 0 }; }
  }, pick);
  await L.wait(p, 1200);
  // Vue rapprochee sur le gisement d'or : symbole lisible.
  const goldSeen = await p.evaluate(async (pk) => {
    const m = window.__mm; m.level = 0; m.dotsAt = -Infinity;
    window.__R.setViewState({ ...window.__R.getViewState(), targetX: pk.gold.x, targetZ: pk.gold.z });
    await new Promise((r) => setTimeout(r, 500));
    const out = { goldPx: window.__mmCount(pk.gold.x, pk.gold.z, 9, window.__isGold), symbols: m.stats.symbols, etat: window.__R.fog.stateAt(pk.gold.x, pk.gold.z) };
    return out;
  }, pick);
  const campSeen = pick.camp ? await p.evaluate(async (pk) => {
    window.__R.setViewState({ ...window.__R.getViewState(), targetX: pk.camp.x, targetZ: pk.camp.z });
    await new Promise((r) => setTimeout(r, 500));
    return { campPx: window.__mmCount(pk.camp.x, pk.camp.z, 12, window.__isCamp), camps: window.__mm.frame().camps.length, etat: window.__R.fog.stateAt(pk.camp.x, pk.camp.z) };
  }, pick) : null;
  check('exploration : le gisement d or decouvert recoit son symbole (pepite doree) ; le camp decouvert recoit le sien (tente rouge) et est fourni a la minimap',
    goldSeen.etat !== 0 && goldSeen.goldPx >= 8 && (!pick.camp || (campSeen.etat !== 0 && campSeen.camps >= 1 && campSeen.campPx >= 15)), { goldSeen, campSeen });
  await p.screenshot({ path: L.OUT + 'minimap-carte-symboles.png' });
  // Petit gisement : symbole plus petit qu'un gisement normal de meme minerai (pixels comptes au meme zoom).
  const sizes = await p.evaluate(async (pk) => {
    if (!pk.small) return null;
    const m = window.__mm; const test = pk.small.kind === 'gold' ? window.__isGold : window.__isStone;
    const big = m.terrain.sources.filter((s) => s.kind === pk.small.kind && !s.small && window.__R.fog.stateAt(s.x, s.z) !== 0)[0];
    const count = async (s) => { window.__R.setViewState({ ...window.__R.getViewState(), targetX: s.x, targetZ: s.z }); await new Promise((r) => setTimeout(r, 450)); return window.__mmCount(s.x, s.z, 9, test); };
    return { kind: pk.small.kind, petit: await count(pk.small), normal: big ? await count(big) : null };
  }, pick);
  // ATTENTE ADAPTEE le 2026-11-24 (G83, nouvelle eau) : les gisements sont places ailleurs et le petit gisement le plus
  // proche est maintenant de PIERRE (avant : or). Releve en vue rapprochee : symbole dessine, 3 pixels clairs dans son
  // contour sombre (14 pour un gisement normal), aucun autre pixel clair dans le carre mesure ; seuil > 3 ramene a >= 3.
  check('petit gisement : symbole present et plus petit que celui d un gisement normal du meme minerai', !!sizes && sizes.petit >= 3 && sizes.normal !== null && sizes.petit < sizes.normal * 0.8, sizes);
  // Epuisement du gisement d'or : symbole retire.
  const depleted = await p.evaluate(async (pk) => {
    const w = window.__world; const m = window.__mm;
    window.__R.setViewState({ ...window.__R.getViewState(), targetX: pk.gold.x, targetZ: pk.gold.z });
    await new Promise((r) => setTimeout(r, 400));
    const s0 = m.stats.symbols; const px0 = window.__mmCount(pk.gold.x, pk.gold.z, 9, window.__isGold);
    const v = w.spawn('villageois', 'player', pk.gold.x + 2.5, pk.gold.z - 0.5);
    w.resourceNodeAmounts.set(pk.gold.id, 1);
    w.issueCommand({ kind: 'harvest', entityIds: [v.id], nodeId: pk.gold.id });
    const t0 = performance.now();
    while (!w.depletedResourceNodes.has(pk.gold.id) && performance.now() - t0 < 25000) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 500));
    return { epuise: w.depletedResourceNodes.has(pk.gold.id), avant: { symbols: s0, px: px0 }, apres: { symbols: m.stats.symbols, px: window.__mmCount(pk.gold.x, pk.gold.z, 9, window.__isGold) } };
  }, pick);
  check('ressource epuisee (reserve ramenee a 1 puis minee) : le symbole du gisement disparait de la minimap', depleted.epuise && depleted.avant.px >= 8 && depleted.apres.px === 0 && depleted.apres.symbols === depleted.avant.symbols - 1, depleted);

  // ---- 4. Arbre abattu : mise a jour locale du fond (aucune reconstruction).
  const tree = await p.evaluate(async () => {
    const w = window.__world; const m = window.__mm; const t = m.terrain;
    const hallE = w.entities.find((e) => e.alive && e.unitId === 'townhall');
    // Arbre isole connu le plus proche de l'Hotel de ville.
    const node = [...w.resourceNodes.values()].filter((n) => n.resource === 'wood' && window.__R.fog.stateAt(n.x, n.z) !== 0 && (w.resourceNodeAmounts.get(n.id) ?? 0) > 0 && t.treeCells.has(n.id)).sort((a, b) => Math.hypot(a.x - hallE.x, a.z - hallE.z) - Math.hypot(b.x - hallE.x, b.z - hallE.z))[0];
    if (!node) return null;
    const cell = t.treeCells.get(node.id)[0];
    const K = m.basePx; const cx = cell % t.width, cz = Math.floor(cell / t.width);
    const read = () => { const d = m.base.getContext('2d').getImageData(cx * K + (K >> 1), cz * K + (K >> 1), 1, 1).data; return [d[0], d[1], d[2]]; };
    const far = () => { const d = m.base.getContext('2d').getImageData(4 * K, Math.floor(t.height / 2) * K, 1, 1).data; return [d[0], d[1], d[2]]; };
    const c0 = read(), f0 = far(), u0 = m.stats.baseUpdates, b0 = m.stats.terrainBuilds, soft0 = m.forest[cell];
    const v = w.spawn('villageois', 'player', node.x + 1.5, node.z + 0.5);
    w.resourceNodeAmounts.set(node.id, 1);
    w.issueCommand({ kind: 'harvest', entityIds: [v.id], nodeId: node.id });
    const t0 = performance.now();
    while (!w.depletedResourceNodes.has(node.id) && performance.now() - t0 < 25000) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 400));
    return { epuise: w.depletedResourceNodes.has(node.id), avant: c0, apres: read(), loin: [f0, far()], updates: [u0, m.stats.baseUpdates], builds: [b0, m.stats.terrainBuilds], foret: [soft0, m.forest[cell]] };
  });
  const green = (c) => c[1] > c[0] && c[1] > c[2];
  check('arbre abattu : sa case quitte la foret du fond (plus claire), par une mise a jour LOCALE (une mise a jour, aucune reconstruction, pixel lointain inchange)',
    !!tree && tree.epuise && tree.foret[0] === 1 && tree.foret[1] === 0 && tree.apres[1] > tree.avant[1] + 20 && green(tree.apres) && tree.updates[1] === tree.updates[0] + 1 && tree.builds[1] === tree.builds[0] && J(tree.loin[0]) === J(tree.loin[1]), tree);

  // ---- 5. Repere du nord et cout.
  const north = await p.evaluate(() => { const c = document.querySelector('.minimap-canvas'); const u = c.width / 200; const d = c.getContext('2d').getImageData(Math.round(c.width / 2 - 5 * u), Math.round(4 * u), Math.round(10 * u), Math.round(18 * u)).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 220 && d[i + 1] > 185 && d[i + 2] > 90 && d[i + 2] < 150) n++; return n; });
  const cost = await p.evaluate(async () => { const m = window.__mm; const d0 = m.stats.draws; const times = []; const t0 = performance.now(); while (performance.now() - t0 < 2000) { await new Promise((r) => setTimeout(r, 50)); times.push(m.stats.drawMs + 0); } return { draws: m.stats.draws - d0, maxMs: Math.max(...times), fogMs: m.stats.fogMs, groups: m.stats.groups, symbols: m.stats.symbols }; });
  check('repere du nord dessine en haut du disque (fleche et N dores) ; dessin court (moins de 6 ms) au plus 10 fois par seconde', north >= 10 && cost.maxMs < 6 && cost.draws <= 24 && cost.fogMs < 6, { nordPixels: north, cost });
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
  process.exit(failures ? 1 : 0);
})();
