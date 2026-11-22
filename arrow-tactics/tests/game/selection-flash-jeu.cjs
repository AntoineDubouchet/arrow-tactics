// Test EN JEU (2026-11-08) : flash de selection (render/unitSelectionRing.ts, selectionPulseScale ;
// render/battleSelection.ts, pulse) : au clic qui selectionne une unite, son anneau gonfle puis revient
// en ~240 ms ; le simple maintien de la selection ne pulse pas. Contrat, sans pixel : l'echelle de
// l'anneau visible de la couche overlay est echantillonnee a chaque image apres le clic : maximum >= 1,1 x
// l'echelle finale, echelle finale stable ; puis, sans nouveau clic, 500 ms d'echantillons sans variation
// (< 1 %). Meme chose pour une inspection de batiment (anneau de l'Hotel de ville).
// 2026-11-19 (echecs intermittents dans la suite complete, cause etablie) : l'echantillonnage ne demarrait
// qu'apres le retour du clic Playwright ; sous charge (images de ~55 ms, reproduit avec le processeur
// ralenti x4 par CDP), le premier echantillon arrivait 320 a 370 ms apres le debut du flash, qui dure
// 240 ms : flash jamais vu, et moins de 10 images en 500 ms. L'animation, elle, etait correcte (temps
// reel, debut au clic). Desormais : rythme d'images stable attendu avant chaque clic ; echantillonneur
// demarre AVANT le clic ; chaque echantillon date depuis le vrai debut du flash (BattleSelection.pulse
// pour l'unite, evenement du clic pour l'Hotel de ville) et compare a la courbe attendue (une animation
// fausse est detectee) ; au moins 3 images pendant le flash, sinon le rythme d'images est signale comme
// cause. Usage : npm run test:game (ou VITE_BASE=http://localhost:5174/ node tests/game/selection-flash-jeu.cjs)
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 900) : ''}`); };

/** Courbe attendue du flash (render/unitSelectionRing.ts) : facteur d'echelle `elapsed` ms apres son debut. */
const PULSE_MS = 240;
const pulseCurve = (e) => (e >= 0 && e < PULSE_MS ? 1 + 0.22 * Math.sin(Math.PI * (e / PULSE_MS)) : 1);

/** Demarre, dans la page, un echantillonneur par image de l'echelle (scale.x) du premier anneau visible
 *  `which` ('unit' : anneau d'unite ; 'building' : anneau d'inspection du batiment).
 *  REPERAGE ADAPTE le 2026-11-23 (style commun des anneaux, render/groundRing.ts) : les anneaux de selection ne sont
 *  plus des RingGeometry et l'anneau d'un batiment est lui aussi un repere prioritaire (couche overlay) ; tous portent
 *  userData.groundRing === 'selected' (le survol : 'hover', ignore ici). Un seul anneau de selection est visible a la
 *  fois dans ce test (la selection d'un batiment retire celle de l'unite) : `which` ne sert plus qu'a nommer la
 *  mesure. Courbe et seuils inchanges. */
const startSampler = (p, which) => p.evaluate(async (which) => {
  const fog = await import('/src/render/fogOfWar.ts');
  const find = () => { let s = null; window.__R.scene.traverse((o) => { if (s !== null || !o.visible || o.userData?.groundRing !== 'selected' || o.layers.mask !== 1 << fog.GAMEPLAY_OVERLAY_LAYER) return; void which; s = o.scale.x; }); return s; };
  window.__samples = [];
  window.__sampling = true;
  let last = performance.now();
  const tick = () => { const n = performance.now(); window.__samples.push({ t: n, gap: n - last, s: find() }); last = n; if (window.__sampling) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}, which);
/** Arrete l'echantillonneur `ms` apres `from` (instant page) et renvoie les echantillons. */
const stopSampler = (p, from, ms) => p.evaluate(async ({ from, ms }) => {
  while (performance.now() < from + ms) await new Promise((r) => setTimeout(r, 20));
  window.__sampling = false;
  return window.__samples;
}, { from, ms });

/** Attend un rythme d'images stable (mediane des 12 derniers intervalles < 40 ms, au plus 8 s) avant de mesurer. */
const steadyFrames = (p) => p.evaluate(() => new Promise((res) => {
  const gaps = []; let last = performance.now(); const t0 = last;
  const f = () => { const n = performance.now(); gaps.push(n - last); last = n; const g = gaps.slice(-12).sort((a, b) => a - b); const med = g[Math.floor(g.length / 2)]; if ((gaps.length >= 12 && med < 40) || n - t0 > 8000) res({ medianGapMs: Math.round(med), waitedMs: Math.round(n - t0) }); else requestAnimationFrame(f); };
  requestAnimationFrame(f);
}));

/** Analyse d'un flash : echantillons dates depuis son debut `ref` ; echelle finale = moyenne des echantillons
 *  rendus a coup sur apres le flash (image precedente deja au-dela de 240 ms ; au moins 2) ; images pendant le flash ; ecarts a la courbe attendue (rendu entre l'image precedente et l'echantillon, 8 ms de
 *  marge sur le debut ; tolerance 2 %). */
function analysePulse(samples, ref) {
  const rel = samples.filter((x) => x.s !== null && x.t >= ref).map((x) => ({ e: x.t - ref, gap: x.gap, s: x.s }));
  const last = rel.filter((x) => x.e - x.gap >= PULSE_MS).map((x) => x.s);
  const final = last.length >= 2 ? last.reduce((a, b) => a + b, 0) / last.length : null;
  const inWindow = rel.filter((x) => x.e - x.gap < PULSE_MS && x.e > 0).length;
  const off = final === null ? [] : rel.filter((x) => {
    const lo = Math.max(0, x.e - x.gap - 8), hi = x.e;
    let mn = Infinity, mx = -Infinity;
    for (let k = 0; k <= 24; k++) { const v = pulseCurve(lo + ((hi - lo) * k) / 24); mn = Math.min(mn, v); mx = Math.max(mx, v); }
    const r = x.s / final;
    return r < mn - 0.02 || r > mx + 0.02;
  }).map((x) => [Math.round(x.e), +(x.s / final).toFixed(3)]);
  const gaps = rel.map((x) => x.gap).sort((a, b) => a - b);
  return {
    n: rel.length, inWindow, max: rel.length ? Math.max(...rel.map((x) => x.s)) : null, final,
    finalSpread: last.length ? Math.max(...last) - Math.min(...last) : null, off,
    medianGapMs: gaps.length ? Math.round(gaps[Math.floor(gaps.length / 2)]) : null,
    firstMs: rel.length ? Math.round(rel[0].e) : null,
  };
}
const pulseOk = (a) => a.final !== null && a.inWindow >= 3 && a.max >= 1.1 * a.final && a.finalSpread <= 0.01 * a.final && a.off.length === 0;
const pulseLabel = (a) => (a.inWindow < 3 ? ` — rythme d'images insuffisant pour observer le flash (${a.inWindow} image(s) pendant ${PULSE_MS} ms, intervalle median ${a.medianGapMs} ms)` : a.off.length ? ` — ${a.off.length} echelle(s) hors de la courbe attendue` : '');

(async () => {
  const { browser, ctx } = await L.launch();
  const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  // Debut reel des flashs : BattleSelection.pulse (unites) et evenements du clic (inspection d'un batiment).
  await p.evaluate(async () => {
    window.__ev = [];
    for (const type of ['pointerdown', 'pointerup', 'click']) window.addEventListener(type, (e) => window.__ev.push({ type, now: performance.now() }), true);
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const BS = (await import(urls.find((n) => n.includes('/src/render/battleSelection.ts')))).BattleSelection;
    const pu = BS.prototype.pulse; BS.prototype.pulse = function (...a) { window.__pulseAt = performance.now(); return pu.apply(this, a); };
  });
  await p.evaluate(() => { for (const e of window.__world.entities) if (!e.isBuilding) { e.order = { type: 'guard' }; e.stats.aggroRange = 0; e.stats.moveSpeed = 0; } });
  // Unite selectionnee pour la mesure (ADAPTE le 2026-11-21, G63 : la partie commence sans Heros) : un Villageois, place au
  // meme point degage qu'avant (4 cases a l'ouest et 2 au sud de l'ancienne place du Heros, a 3,4 cases de l'Hotel de ville) ;
  // aucun Heros ajoute (l'anneau de selection est le meme pour toute unite).
  const hero = await p.evaluate(() => { const h = window.__world.entities.find((e) => e.worker && e.alive); h.worker.autoRetryIn = 1e9; const t = window.__world.entities.find((e) => e.alive && e.team === 'player' && e.unitId === 'townhall'); return { id: h.id, x: t.x, z: t.z + 3.43 }; });
  const open = { x: hero.x - 4, z: hero.z + 2 };
  await p.evaluate(({ id, x, z }) => { const e = window.__world.getById(id); e.x = e.prevX = x; e.z = e.prevZ = z; e.path = null; }, { id: hero.id, ...open });
  await L.setView(p, { targetX: open.x, targetZ: open.z, viewHeight: 10 }); await L.wait(p, 400);
  const c = await p.evaluate(({ x, z }) => window.__toScreen(x, z, window.__S.surfaceY(x, z) + 0.6), open);
  // Clic de selection : rythme stable, echantillonneur demarre avant le clic.
  const steady1 = await steadyFrames(p);
  await startSampler(p, 'unit');
  await p.evaluate(() => { window.__pulseAt = undefined; });
  await p.mouse.click(c.x, c.y);
  const at1 = await p.evaluate(() => window.__pulseAt ?? null);
  const pulse = analysePulse(await stopSampler(p, at1 ?? 0, 500), at1 ?? 0);
  check(`clic sur l unite (Villageois) : l'anneau de selection gonfle (max >= 1,1 x final) puis revient a une echelle stable, chaque echelle sur la courbe attendue${pulseLabel(pulse)}`, at1 !== null && pulseOk(pulse), { steady: steady1, ...pulse });
  const holdFrom = await p.evaluate(() => performance.now());
  await startSampler(p, 'unit');
  const holdSamples = (await stopSampler(p, holdFrom, 500)).filter((x) => x.s !== null).map((x) => x.s);
  const hold = { n: holdSamples.length, max: Math.max(...holdSamples), min: Math.min(...holdSamples) };
  check('selection maintenue sans nouveau clic : aucun pulse (variation < 1 %)', hold.n >= 5 && hold.max <= 1.01 * hold.min, hold);
  // Inspection d'un batiment : clic sur l'Hotel de ville, anneau d'inspection (style commun, couche overlay).
  const th = await p.evaluate(() => { const t = window.__world.entities.find((e) => e.unitId === 'townhall'); return { x: t.x, z: t.z }; });
  await L.setView(p, { targetX: th.x, targetZ: th.z, viewHeight: 12 }); await L.wait(p, 400);
  const ct = await p.evaluate(({ x, z }) => window.__toScreen(x, z, window.__S.surfaceY(x, z) + 1.5), th);
  const steady2 = await steadyFrames(p);
  await startSampler(p, 'building');
  await p.evaluate(() => { window.__ev = []; });
  await p.mouse.click(ct.x, ct.y);
  // Debut du flash d'inspection : au relachement du clic (main.ts, battleInspectionPulseStart), a quelques ms pres.
  const at2 = await p.evaluate(() => window.__ev.find((e) => e.type === 'pointerup')?.now ?? null);
  const bpulse = analysePulse(await stopSampler(p, at2 ?? 0, 500), at2 ?? 0);
  check(`clic sur l'Hotel de ville : l'anneau d'inspection pulse puis revient a 1, chaque echelle sur la courbe attendue${pulseLabel(bpulse)}`, at2 !== null && pulseOk(bpulse) && Math.abs(bpulse.final - 1) <= 0.01, { steady: steady2, ...bpulse });
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  if (failures > 0) { console.log(`${failures} ECHEC(S)`); process.exit(1); }
  console.log('tout OK');
})().catch((e) => { console.error(e); process.exit(1); });
