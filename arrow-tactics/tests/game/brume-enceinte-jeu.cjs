// Test EN JEU (2026-11-28, demande d'Antoine, KNOWN_ISSUES.md KI-122 tranchee) : AIR CLAIR DANS L'ENCEINTE DU CAMP
// (render/mistClearance.ts, enclosureMistKeep ; canal A de la carte de contact, render/contactMap.ts ; nappes,
// render/mistClouds.ts). Monde de reference d'une partie ordinaire (graine 5, prairie). Contrat :
// (1) CARTE de la brume admise (texture lue par les nappes, la meme que celle des materiaux) : 0 dans l'enceinte, sur la
//     ligne du mur et dans la bande claire (jusqu'a ENCLOSURE_CLEAR_BAND - ENCLOSURE_BAND_WOBBLE de la ligne), 1 au-dela de
//     la portee ; retour monotone le long de chaque rayon ; la limite suit le TRACE de l'enceinte (distance signee exacte
//     aux lignes de mur, portes comprises), sur 64 directions ;
// (2) NAPPES (couverture de la cible demi-resolution, bruit force a plein, comme mist-clouds-fog-jeu.cjs) : 0 au centre,
//     sur le toit de l'Hotel de ville et sur la face du rempart sud, alors que la ligne de vue de ce dernier pixel traverse
//     les couches de brume HORS de l'enceinte (une nappe exterieure passe devant le camp a l'ecran : sans l'air clair, ce
//     pixel est voile) ; inchangee loin du camp (zone exploree hors vision) ;
// (3) BRUME AU SOL forcee a plein et (4) BRUME DE DISTANCE forcee a plein : image inchangee dans l'enceinte (zone de
//     l'ecran autour du centre), nettement changee au-dela de la portee. Horloge de la page figee : simulation, flammes,
//     vent et nappes immobiles pendant les captures.
// Rendu seulement : la grille du brouillard de guerre n'est jamais lue ni ecrite par l'air clair (aucun controle de jeu ici).
// Captures : out/brume-enceinte-{camp,porte-sud}.png. Usage : node tests/run-game.mjs brume-enceinte
// (ou VITE_BASE=http://localhost:5174/ node tests/game/brume-enceinte-jeu.cjs)
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 900) : ''}`); };

/** Couverture moyenne des nappes (alpha de la cible demi-resolution) autour de points monde (y : sol si absent). */
const coverage = (p, pts) => p.evaluate((pts) => {
  const R = window.__R; const T = window.THREE; const t = R.fogPass?.cloudCoverage; if (!t) return null;
  return pts.map(([x, z, y]) => {
    const v = new T.Vector3(x, y ?? window.__S.surfaceY(x, z), z).project(R.camera);
    const cx = Math.round((v.x + 1) / 2 * t.width), cy = Math.round((v.y + 1) / 2 * t.height);
    const S = 2; const buf = new Uint16Array(2 * S * 2 * S * 4);
    R.renderer.readRenderTargetPixels(t, cx - S, cy - S, 2 * S, 2 * S, buf);
    let a = 0; for (let i = 3; i < buf.length; i += 4) a += T.DataUtils.fromHalfFloat(buf[i]);
    return +(a / (buf.length / 4)).toFixed(3);
  });
}, pts);
const frames = (p, n = 3) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
/** Ecart moyen (niveaux, max des canaux) entre deux captures PNG (base64) sur un rectangle de l'ecran. */
const roiDiff = (p, a, b, roi) => p.evaluate(async ({ a, b, roi }) => {
  const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + src; });
  const [ia, ib] = await Promise.all([load(a), load(b)]);
  const cv = document.createElement('canvas'); cv.width = roi.w; cv.height = roi.h; const g = cv.getContext('2d');
  const read = (img) => { g.clearRect(0, 0, roi.w, roi.h); g.drawImage(img, roi.x, roi.y, roi.w, roi.h, 0, 0, roi.w, roi.h); return g.getImageData(0, 0, roi.w, roi.h).data; };
  const da = read(ia), db = read(ib); let s = 0, n = 0, max = 0;
  for (let i = 0; i < da.length; i += 4) { const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2])); s += d; n++; if (d > max) max = d; }
  return { moyenne: +(s / n).toFixed(3), max };
}, { a, b, roi });

(async () => {
  const { browser, ctx } = await L.launch();
  const errors = [];
  const p = await L.openSurvival(ctx, '?seed=5&biome=prairie', errors);
  // Horloge figee : simulation, animations, nappes et flammes immobiles (meme image d'une capture a l'autre). Figee a
  // l'instant de l'appel, jamais ramenee en arriere (les fondus des lumieres de porte suivent l'ecart d'horloge).
  await p.evaluate(() => { const reel = performance.now.bind(performance); window.__figer = (on) => { if (on) { const t = reel(); performance.now = () => t; } else performance.now = reel; }; window.__figer(true); });
  await L.wait(p, 400);

  // (1) Carte de la brume admise.
  const carte = await p.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const mod = (q) => import(urls.find((n) => n.includes(q)));
    const MC = await mod('/src/render/mistClouds.ts');
    const MCL = await mod('/src/render/mistClearance.ts');
    const SB = await mod('/src/config/startingBase.ts');
    const u = MC.mistCloudUniforms; const tex = u.tCloudKeep.value; const rect = u.uCloudKeepRect.value;
    const L0 = SB.startingBaseLayoutOf(window.__maps.at(-1));
    if (!tex || !L0) return { branchee: !!tex, camp: !!L0 };
    const img = tex.image; const res = img.width / rect.z;
    const keepAt = (x, z) => { const c = Math.floor((x - rect.x) * res), r = Math.floor((z - rect.y) * res); return img.data[(r * img.width + c) * 4 + 3] / 255; };
    const lines = L0.walls; const o = L0.origin;
    const band = MCL.ENCLOSURE_CLEAR_BAND - MCL.ENCLOSURE_BAND_WOBBLE, reach = MCL.ENCLOSURE_CLEAR_REACH;
    // Le long de 64 rayons depuis le centre : brume admise contre distance signee exacte au trace.
    let dedansMax = 0, bandeMax = 0, horsMin = 1, nonMonotone = 0, dedansN = 0, bandeN = 0, horsN = 0;
    for (let k = 0; k < 64; k++) {
      const a = (k + 0.37) / 64 * 2 * Math.PI; let prev = -1;
      for (let r = 0; r <= 21 + reach + 3; r += 0.25) {
        const x = o.x + Math.sin(a) * r, z = o.z + Math.cos(a) * r;
        const d = MCL.enclosureSignedDistance(lines, x, z); const kv = keepAt(x, z);
        if (d < -0.3) { dedansMax = Math.max(dedansMax, kv); dedansN++; }
        else if (d <= band - 0.3) { bandeMax = Math.max(bandeMax, kv); bandeN++; }
        else if (d >= reach + 0.3) { horsMin = Math.min(horsMin, kv); horsN++; }
        if (kv < prev - 0.02) nonMonotone++;
        prev = Math.max(prev, kv);
      }
    }
    const portes = lines.filter((w) => w.gates && w.gates.length).map((w) => {
      const mx = (w.ax + w.bx) / 2, mz = (w.az + w.bz) / 2; const len = Math.hypot(w.bx - w.ax, w.bz - w.az);
      let nx = -(w.bz - w.az) / len, nz = (w.bx - w.ax) / len; if (nx * (mx - o.x) + nz * (mz - o.z) < 0) { nx = -nx; nz = -nz; }
      return { seuil: keepAt(mx, mz), dehors1: keepAt(mx + nx, mz + nz), loin: keepAt(mx + nx * (reach + 1), mz + nz * (reach + 1)) };
    });
    return { branchee: u.uCloudKeepOn.value === 1, camp: true, centre: keepAt(o.x, o.z), dedansMax, dedansN, bandeMax, bandeN, horsMin, horsN, nonMonotone, portes, origine: o, sud: lines.filter((w) => w.gates && w.gates.length).map((w) => ({ x: (w.ax + w.bx) / 2, z: (w.az + w.bz) / 2 })).reduce((q, w) => (w.z > q.z ? w : q)) };
  });
  check('carte de la brume admise branchee sur les nappes (meme texture que la carte de contact) et camp de depart present', carte.branchee === true && carte.camp === true, { branchee: carte.branchee, camp: carte.camp });
  check('carte : 0 au centre et partout dans l\'enceinte, 0 dans la bande claire, 1 au-dela de la portee, sur 64 rayons (distance signee exacte au trace)', carte.centre === 0 && carte.dedansMax <= 0.01 && carte.bandeMax <= 0.01 && carte.horsMin >= 0.99 && carte.dedansN > 1000 && carte.bandeN > 50 && carte.horsN > 100, carte);
  check('carte : retour monotone le long de chaque rayon (aucune remontee de plus de 0,02)', carte.nonMonotone === 0, { nonMonotone: carte.nonMonotone });
  check('portes : seuil 0, une case au-dehors 0, au-dela de la portee 1 (quatre portes)', carte.portes.length === 4 && carte.portes.every((g) => g.seuil === 0 && g.dehors1 === 0 && g.loin >= 0.99), carte.portes);

  // (2) Nappes, bruit force a plein.
  const o = carte.origine;
  await p.evaluate(() => { window.__figer(false); });
  await L.setView(p, { targetX: o.x, targetZ: o.z + 12, viewHeight: 44 }); await L.wait(p, 900); await L.texturesReady(p);
  await p.evaluate(({ x, z }) => { window.__R.fog.exploreDisc(x, z, 70); }, o);
  await L.wait(p, 600);
  const hall = await p.evaluate(() => { const h = window.__world.entities.find((e) => e.alive && e.unitId === 'townhall'); return { x: h.x, z: h.z }; });
  // Point eloigne, explore hors vision : sol degage (aucun arbre a 4 cases, ni relief, eau ou gisement a 2 cases) a 40-50
  // cases au sud du centre (cote camera, a l'ecran), le plus proche de l'axe.
  const FAR = await p.evaluate((c) => {
    const m = window.__maps.at(-1); const tall = new Set(); const busy = new Set();
    for (const ob of m.obstacles) { if (ob.kind === 'tree') tall.add(`${Math.floor(ob.x)},${Math.floor(ob.z)}`); else if (ob.cornerX !== undefined) for (let dz = 0; dz < (ob.tilesZ ?? 2); dz++) for (let dx = 0; dx < (ob.tilesX ?? 2); dx++) busy.add(`${ob.cornerX + dx},${ob.cornerZ + dz}`); }
    for (const e of m.elevationCells ?? []) busy.add(`${e.x},${e.z}`);
    for (const w of m.surfaceCells ?? []) busy.add(`${w.x},${w.z}`);
    const cand = [];
    for (let z = Math.floor(c.z + 40); z <= c.z + 50; z++) for (let x = Math.floor(c.x - 12); x <= c.x + 12; x++) {
      let ok = true;
      for (let dz = -4; dz <= 4 && ok; dz++) for (let dx = -4; dx <= 4 && ok; dx++) if (tall.has(`${x + dx},${z + dz}`) || (Math.max(Math.abs(dx), Math.abs(dz)) <= 2 && busy.has(`${x + dx},${z + dz}`))) ok = false;
      if (ok) cand.push([x + 0.5, z + 0.5]);
    }
    cand.sort((a, b) => Math.abs(a[0] - c.x) + Math.abs(a[1] - c.z - 45) - (Math.abs(b[0] - c.x) + Math.abs(b[1] - c.z - 45)));
    return cand[0] ?? [c.x, c.z + 45];
  }, o);
  // Face exterieure du rempart sud (pres du sol), a cote de la porte : sa ligne de vue traverse la couche haute des nappes
  // (milieu 2,15) a environ trois cases au-dehors, au-dela de la bande claire.
  const WALL = [carte.sud.x + 1.6, carte.sud.z + 0.16, 0.55];
  const geo = await p.evaluate(async ([wx, wz, wy]) => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const MCL = await import(urls.find((n) => n.includes('/src/render/mistClearance.ts')));
    const SB = await import(urls.find((n) => n.includes('/src/config/startingBase.ts')));
    const lines = SB.startingBaseLayoutOf(window.__maps.at(-1)).walls;
    const f = new window.THREE.Vector3(); window.__R.camera.getWorldDirection(f);
    const t = (2.15 - wy) / -f.y;
    return { couche: +MCL.enclosureSignedDistance(lines, wx - f.x * t, wz - f.z * t).toFixed(2), bande: MCL.ENCLOSURE_CLEAR_BAND + MCL.ENCLOSURE_BAND_WOBBLE };
  }, WALL);
  const flat = await p.evaluate(async () => { const urls = performance.getEntriesByType('resource').map((e) => e.name); const MC = await import(urls.find((n) => n.includes('/src/render/mistClouds.ts'))); const u = MC.mistCloudUniforms; window.__MCu = u; const saved = [u.uCloudLow.value, u.uCloudHigh.value]; u.uCloudLow.value = -1; u.uCloudHigh.value = -0.5; return saved; });
  await L.wait(p, 400);
  // Toit de l'Hotel de ville : premier objet touche en descendant a la verticale de son centre, parmi les maillages non
  // instancies et de petite taille centres a moins de 4 cases (pas le voile du fond ni le sol).
  const roofY = await p.evaluate(({ x, z }) => {
    const T = window.THREE; const list = []; const sph = new T.Sphere();
    window.__R.scene.traverse((m) => {
      if (!m.isMesh || m.isInstancedMesh || !m.visible || !m.layers.test(window.__R.camera.layers) || !m.geometry) return;
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      sph.copy(m.geometry.boundingSphere).applyMatrix4(m.matrixWorld);
      if (sph.radius < 6 && Math.hypot(sph.center.x - x, sph.center.z - z) < 4) list.push(m);
    });
    const hits = new T.Raycaster(new T.Vector3(x, 50, z), new T.Vector3(0, -1, 0)).intersectObjects(list, false);
    return hits.length ? +hits[0].point.y.toFixed(2) : null;
  }, hall);
  const PTS = [[o.x, o.z], [hall.x, hall.z, roofY ?? 2.5], WALL, FAR];
  const keepOn = (v) => p.evaluate((v) => { window.__MCu.uCloudKeepOn.value = v; }, v);
  const covOn = await coverage(p, PTS);
  await keepOn(0); await frames(p, 4);
  const covOff = await coverage(p, PTS);
  await keepOn(1); await frames(p, 4);
  check('nappes (bruit plein) : 0 au centre, sur le toit de l\'Hotel de ville et sur la face du rempart sud ; inchangees loin du camp (explore hors vision)', !!covOn && covOn[0] <= 0.005 && covOn[1] <= 0.005 && covOn[2] <= 0.005 && covOn[3] > 0.8 && Math.abs(covOn[3] - covOff[3]) <= 0.02, { covOn, covOff, roofY });
  check('rempart sud : la ligne de vue traverse la couche haute HORS de l\'enceinte, au-dela de la bande claire (une nappe exterieure passe devant), et ce pixel est voile sans l\'air clair', geo.couche > geo.bande && covOff[2] > 0.1, { distanceCoucheHaute: geo.couche, finBande: geo.bande, sansAirClair: covOff[2] });
  await p.evaluate((saved) => { window.__MCu.uCloudLow.value = saved[0]; window.__MCu.uCloudHigh.value = saved[1]; }, flat);

  // (3) et (4) Brume au sol et brume de distance forcees, image figee.
  await L.setView(p, { targetX: o.x, targetZ: o.z + 12, viewHeight: 44 }); await L.wait(p, 500);
  await p.evaluate(() => { window.__figer(true); });
  const zones = await p.evaluate(([c, f]) => ({ dedans: window.__toScreen(c.x, c.z), dehors: window.__toScreen(f[0], f[1]) }), [o, FAR]);
  const roi = (q) => ({ x: Math.round(q.x - 60), y: Math.round(q.y - 40), w: 120, h: 80 });
  const snap = async () => { await frames(p, 4); return (await p.screenshot()).toString('base64'); };
  const groundMist = (on) => p.evaluate(async (on) => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const GM = await import(urls.find((n) => n.includes('/src/render/groundMist.ts')));
    const s = GM.mistShared; if (!window.__gmSaved) window.__gmSaved = [s.uMistP0.value.clone(), s.uMistP1.value.clone()];
    if (on === 'fort') { s.uMistP0.value.set(window.__gmSaved[0].x, -1, -0.5, 1); s.uMistP1.value.set(window.__gmSaved[1].x, -1, -0.5, 1); }
    else if (on === 'rien') { s.uMistP0.value.w = 0; s.uMistP1.value.w = 0; }
    else { s.uMistP0.value.copy(window.__gmSaved[0]); s.uMistP1.value.copy(window.__gmSaved[1]); }
  }, on);
  await p.evaluate(() => { window.__MCu.uCloudGain.value = 0; });
  await groundMist('rien');
  const sansSol = await snap();
  await groundMist('fort');
  const solFort = await snap();
  await groundMist('normal');
  const dSolIn = await roiDiff(p, sansSol, solFort, roi(zones.dedans));
  const dSolOut = await roiDiff(p, sansSol, solFort, roi(zones.dehors));
  check('brume au sol forcee a plein : image inchangee au centre de l\'enceinte, nettement voilee au-dela de la portee', dSolIn.moyenne <= 0.2 && dSolOut.moyenne >= 5, { dedans: dSolIn, dehors: dSolOut, zones });
  const fog = await p.evaluate(() => { const f = window.__R.scene.fog; return f ? [f.near, f.far] : null; });
  await groundMist('rien');
  await p.evaluate(() => { const f = window.__R.scene.fog; f.near = 1e6; f.far = 2e6; });
  const sansDistance = await snap();
  await p.evaluate(() => { const f = window.__R.scene.fog; f.near = 0; f.far = 1; });
  const distanceForte = await snap();
  await p.evaluate((nf) => { const f = window.__R.scene.fog; f.near = nf[0]; f.far = nf[1]; }, fog);
  await groundMist('normal');
  const dDistIn = await roiDiff(p, sansDistance, distanceForte, roi(zones.dedans));
  const dDistOut = await roiDiff(p, sansDistance, distanceForte, roi(zones.dehors));
  check('brume de distance (THREE.Fog) forcee a plein : image inchangee au centre de l\'enceinte, nettement voilee au-dela de la portee', !!fog && dDistIn.moyenne <= 0.2 && dDistOut.moyenne >= 5, { dedans: dDistIn, dehors: dDistOut, fog });
  await p.evaluate(() => { window.__MCu.uCloudGain.value = 1; window.__figer(false); });

  await L.wait(p, 500);
  await p.screenshot({ path: L.OUT + 'brume-enceinte-camp.png' });
  await L.setView(p, { targetX: carte.sud.x, targetZ: carte.sud.z + 1.5, viewHeight: 16 }); await L.wait(p, 900);
  await p.screenshot({ path: L.OUT + 'brume-enceinte-porte-sud.png' });

  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  if (failures > 0) { console.log(`${failures} ECHEC(S)`); process.exit(1); }
  console.log('tout OK');
})().catch((e) => { console.error(e); process.exit(1); });
