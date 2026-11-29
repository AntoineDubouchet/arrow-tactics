// Test EN JEU (2026-11-20, retour d'Antoine : grandes trouees du brouillard hors vision) : en zone EXPLOREE HORS
// VISION, les Mist Clouds (render/mistClouds.ts) voilent les cimes d'arbres et les plateaux comme le sol bas, et le
// bruit naturel n'y laisse plus de grande ouverture presque transparente ; zone visible et inexplore inchangees.
// Couverture = alpha de la cible demi-resolution des nappes, lue sous chaque point du sol a l'ecran. Ancienne
// formule et correction comparees dans la MEME page, au meme instant gele du bruit (uniforms uCloudHiddenKeep 1 /
// uCloudHiddenFloor 0 : formule d'avant, verifiee identique a l'ancien code le 2026-11-20).
// Scene : graine 12345, carte de reference, anneau explore elargi autour du camp (FogOfWar.exploreDisc, rendu seul) ;
// vue de dessus (inclinaison 85°) : une cime ne masque presque que son propre sol.
// Usage : node tests/run-game.mjs nappes-hors-vision (ou VITE_BASE=http://localhost:5173/ node tests/game/nappes-hors-vision-jeu.cjs)
// ATTENTE ADAPTEE le 2026-11-27 (integration G84) : preparation et attentes liees au camp standard (cadrages, rayons de vision, positions relatives a l'Hotel de ville).
// Ce script garde son contrat sur le monde d'avant (camp standard), demande par `monde=` ; le monde de reference
// d'une partie ordinaire est couvert par construction-jeu, depart-jeu, depart-sans-heros-jeu et placement-jeu.
process.env.TEST_QUERY_EXTRA = [process.env.TEST_QUERY_EXTRA, 'monde='].filter(Boolean).join('&');
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1400) : ''}`); };

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  const setup = await p.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const MC = await import(urls.find((n) => n.includes('/src/render/mistClouds.ts')));
    window.__MC = MC;
    const u = MC.mistCloudUniforms;
    // Horloge des nappes gelable (window.__T).
    let real = u.uCloudTime.value; Object.defineProperty(u.uCloudTime, 'value', { get: () => (window.__T != null ? window.__T : real), set: (v) => { real = v; } });
    window.__formula = (f) => { u.uCloudHiddenKeep.value = f === 'avant' ? 1 : 0; u.uCloudHiddenFloor.value = f === 'avant' ? 0 : 0.2; };
    window.__noise = (forced) => { u.uCloudLow.value = forced ? -2 : 0.4; u.uCloudHigh.value = forced ? -1 : 0.78; };
    window.__decor = (on) => window.__R.scene.traverse((o) => { if (o.isInstancedMesh) o.visible = on; });
    // ADAPTE le 2026-11-28 (air clair de l'enceinte du camp, demande d'Antoine, render/mistClearance.ts) : autour du camp,
    // la bande claire et le retour progressif (jusqu'a environ 9 cases du mur) reduisent volontairement la couverture des
    // nappes, y compris en zone exploree hors vision ; les points du releve en touchent une partie. Le contrat de ce test
    // (formule hors vision) est donc mesure l'air clair coupe (crochet de rendu uCloudKeepOn = 0), comme avant lui.
    u.uCloudKeepOn.value = 0;
    // Anneau explore elargi (rendu seul) autour du camp.
    window.__R.fog.exploreDisc(0.5, 0.5, 70);
    // Releve : points du sol a l'ecran, etat de la grille, distances aux lisieres, couverture des nappes.
    window.__samples = () => {
      const R = window.__R, fog = R.fog, T = window.THREE, t = R.fogPass.cloudCoverage; const gl = R.renderer.getContext();
      R.renderer.setRenderTarget(t); const buf = new Float32Array(t.width * t.height * 4); gl.readPixels(0, 0, t.width, t.height, gl.RGBA, gl.FLOAT, buf); R.renderer.setRenderTarget(null);
      const v = R.getViewState(); const fd = fog.texture.image.data; const out = [];
      for (let dz = -30; dz <= 30; dz++) for (let dx = -30; dx <= 30; dx++) {
        const x = Math.floor(v.targetX + dx) + 0.5, z = Math.floor(v.targetZ + dz) + 0.5; const y = window.__S.surfaceY(x, z);
        const s = new T.Vector3(x, y, z).project(R.camera); const sx = (s.x * 0.5 + 0.5) * innerWidth, sy = (-s.y * 0.5 + 0.5) * innerHeight;
        if (sx < 20 || sx > innerWidth - 20 || sy < 70 || sy > innerHeight - 150) continue;
        const cx = Math.floor(x - fog.minX), cz = Math.floor(z - fog.minZ); const i = (cz * fog.width + cx) * 4;
        const tx = Math.min(t.width - 1, Math.floor(sx / innerWidth * t.width)), ty = Math.min(t.height - 1, Math.floor((1 - sy / innerHeight) * t.height));
        out.push({ k: x + ',' + z, y, st: fog.state[cz * fog.width + cx], shown: fd[i], g: (fd[i + 1] - 128) / 15, b: (fd[i + 2] - 128) / 15, cov: buf[(ty * t.width + tx) * 4 + 3] });
      }
      return out;
    };
    return { keep: !!u.uCloudHiddenKeep, floor: !!u.uCloudHiddenFloor };
  });
  check('uniforms de la correction presents (uCloudHiddenKeep, uCloudHiddenFloor)', setup.keep && setup.floor, setup);
  const frames = (n = 4) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  // Cadrage : centre de l'anneau explore hors vision le plus riche en relief (sol >= 0,45 : niveaux 0,5 et plus) et en
  // arbres.
  const center = await p.evaluate(() => {
    const fog = window.__R.fog, S = window.__S; const trees = [...window.__world.resourceNodes.values()].filter((n) => n.resource === 'wood');
    let best = null;
    for (let a = 0; a < 72; a++) for (const d of [30, 36, 42, 48, 54]) {
      const cx = Math.cos(a / 48 * Math.PI * 2) * d, cz = Math.sin(a / 48 * Math.PI * 2) * d; let hi = 0, ok = true, tr = 0;
      for (let z = -10; z <= 10 && ok; z += 2) for (let x = -10; x <= 10; x += 2) { if (fog.stateAt(cx + x, cz + z) !== 1) { ok = false; break; } if (S.surfaceY(cx + x, cz + z) >= 0.45) hi++; }
      if (!ok) continue; tr = trees.filter((t) => Math.abs(t.x - cx) < 12 && Math.abs(t.z - cz) < 12).length;
      const score = Math.min(hi, 30) + Math.min(tr, 30); if (!best || score > best.score) best = { x: cx, z: cz, hi, tr, score };
    }
    return best;
  });
  check('scene : zone exploree hors vision avec relief et arbres', !!center && center.hi >= 5 && center.tr >= 5, center);
  await p.evaluate((c) => window.__R.setViewState({ ...window.__R.getViewState(), targetX: c.x, targetZ: c.z, yawDeg: 18, pitchDeg: 85, viewHeight: 30 }), center);
  await frames(10); await p.waitForTimeout(500);
  const take = async (formula, forced, decor, T) => { await p.evaluate(([f, n, d, T]) => { window.__formula(f); window.__noise(n); window.__decor(d); window.__T = T; }, [formula, forced, decor, T]); await frames(4); return p.evaluate(() => window.__samples()); };
  const hiddenStable = (s) => s.filter((x) => x.st === 1 && x.shown === 128 && x.b >= 2);

  // 1. Bruit force (nappes pleines) : la geometrie seule.
  const geo = {};
  for (const f of ['avant', 'apres']) {
    const withD = hiddenStable(await take(f, true, true, 1000)); const noD = new Map(hiddenStable(await take(f, true, false, 1000)).map((x) => [x.k, x.cov]));
    const pairs = withD.filter((x) => noD.has(x.k)); const pierced = pairs.filter((x) => noD.get(x.k) - x.cov > 0.25).length;
    const lv = (lo, hi) => { const a = pairs.filter((x) => x.y >= lo && x.y < hi).map((x) => noD.get(x.k)); return a.length ? +(a.reduce((s, c) => s + c, 0) / a.length).toFixed(3) : null; };
    geo[f] = { points: pairs.length, partPerceesParDecors: +(pierced / Math.max(1, pairs.length)).toFixed(3), sol0: lv(-1, 0.25), sol05: lv(0.25, 0.75), sol1: lv(0.75, 2) };
  }
  await p.evaluate(() => window.__decor(true));
  check('bruit force, hors vision : avant, des decors percent les nappes et le relief (niveau 0,5 ou 1) les amincit ; apres, aucun point perce par un decor et chaque niveau de relief couvert comme le sol bas (> 0,85)',
    geo.avant.partPerceesParDecors > 0.02 && (geo.avant.sol05 !== null || geo.avant.sol1 !== null) && Math.min(geo.avant.sol05 ?? 1, geo.avant.sol1 ?? 1) < 0.87 && geo.apres.partPerceesParDecors === 0 && [geo.apres.sol0, geo.apres.sol05, geo.apres.sol1].every((v) => v === null || v > 0.85), geo);

  // 2. Bruit naturel (6 instants geles) : plus de trouee presque transparente hors vision ; visible et inexplore identiques.
  const nat = { avant: { min: 1, sous015: 0, n: 0 }, apres: { min: 1, sous015: 0, n: 0 } }; let visDiff = 0, visN = 0, unseenDiff = 0;
  for (let i = 0; i < 6; i++) {
    const T = 1000 + i * 90; const by = {};
    for (const f of ['avant', 'apres']) {
      const s = await take(f, false, true, T); by[f] = new Map(s.map((x) => [x.k, x]));
      for (const x of hiddenStable(s)) { nat[f].n++; nat[f].min = Math.min(nat[f].min, x.cov); if (x.cov < 0.15) nat[f].sous015++; }
    }
    for (const [k, a] of by.avant) { const b = by.apres.get(k); if (!b) continue; if (a.st === 2 && a.g >= 6) { visN++; visDiff = Math.max(visDiff, Math.abs(a.cov - b.cov)); } if (a.st === 0 && a.b <= -3) unseenDiff = Math.max(unseenDiff, Math.abs(a.cov - b.cov)); }
  }
  await p.evaluate(() => window.__formula('apres'));
  check('bruit naturel, 6 instants, hors vision : couverture minimale >= 0,25 apres (aucune ouverture presque transparente), alors qu avant des points etaient sous 0,15',
    nat.apres.min >= 0.25 && nat.apres.sous015 === 0 && nat.avant.sous015 > 0, { avant: { ...nat.avant, min: +nat.avant.min.toFixed(3) }, apres: { ...nat.apres, min: +nat.apres.min.toFixed(3) } });
  // Coeur visible : le camp (vision de la Baliste et de l'Hotel de ville), meme cadrage de dessus.
  await p.evaluate(() => window.__R.setViewState({ ...window.__R.getViewState(), targetX: 0.5, targetZ: 0.5, yawDeg: 18, pitchDeg: 85, viewHeight: 30 })); await frames(8);
  for (let i = 0; i < 3; i++) {
    const T = 1000 + i * 90; const a = new Map((await take('avant', false, true, T)).map((x) => [x.k, x])); const b = await take('apres', false, true, T);
    for (const x of b) { const o = a.get(x.k); if (o && x.st === 2 && x.g >= 6) { visN++; visDiff = Math.max(visDiff, Math.abs(o.cov - x.cov)); } }
  }
  await p.evaluate(() => { window.__formula('apres'); window.__T = null; });
  check('zone visible (coeur, a plus de 6 cases de la lisiere) et inexplore : couverture identique a l ancienne formule', visN > 200 && visDiff < 0.01 && unseenDiff < 0.01, { visN, visDiff: +visDiff.toFixed(4), unseenDiff: +unseenDiff.toFixed(4) });
  await p.screenshot({ path: L.OUT + 'nappes-hors-vision.png' });
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
