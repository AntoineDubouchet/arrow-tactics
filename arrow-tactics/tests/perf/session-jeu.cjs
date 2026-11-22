// Session de mesure EN JEU (build de production, Edge visible au premier plan ; README.md). Variables : AREA (20),
// GPU (0/1 : temps GPU par passe, diagnostic), TAG (nom des fichiers), ONLY (scenarios separes par des virgules).
// Scenarios, dans cet ordre :
//  village-fixe       camera sur l'Hotel de ville (Espace), 15 s ;
//  village-defile     defilement REEL par le bord de l'ecran (souris au bord : droite 2 s, gauche 4 s, droite 2 s,
//                     haut 2 s, bas 4 s, haut 2 s ; ~±50 cases), 16 s ;
//  village-rotation   pivot de 90 deg/s, 12 s ;   village-zoom : zoom 12 <-> 31 (limites du jeu), periode 6 s, 12 s ;
//  groupe-1er         ADAPTATION : 20 unites ajoutees sans cout pres du Heros (8 Fantassins, 6 Archers, 3 Piquiers,
//                     3 Sentinelles, valeurs normales) ; PREMIER ordre de la session : village -> foret (-12,5 ; -68,5),
//                     camera qui suit le groupe, 30 s ;
//  groupe-retour      foret -> village, 30 s ;   groupe-stable : village -> foret de nouveau (ordre « stabilise »), 30 s ;
//  camp               le groupe marche sur le camp le plus proche (combat normal contre ses gardes), 40 s ;
//  bataille           ADAPTATION : bataille artificielle pres du village (14 contre 14 : Fantassins, Archers, Piquiers,
//                     Mages contre Maraudeurs, Traqueurs, Feticheurs ; valeurs normales), 30 s.
// Regles normales sinon : ennemis, camps, vagues (vague 1 a 120 s de jeu), brouillard.
// Ancre des scenarios (2026-11-23) : le Heros de depart s'il existe (references figees, comme avant) ; sinon
// 3 cases devant l'Hotel de ville (depart sans Heros depuis G63) : aucun Heros n'est ajoute.
// Usage (depuis arrow-tactics/, build servi sur 4173) : node tests/perf/session-jeu.cjs
const L = require('./lib.cjs');
const AREA = Number(process.env.AREA || 20);
const GPU = process.env.GPU === '1';
const TAG = process.env.TAG || `jeu-a${AREA}${GPU ? '-gpu' : ''}`;
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const want = (n) => !ONLY || ONLY.includes(n);
// DIAGNOSTIC (2026-11-21, G61 etape 1) : retire UNE correction des couts fixes du rendu dans un build qui les
// contient, pour mesurer le gain de chacune. `sans-lumieres` : lumieres retirees de la couche des reperes (etat
// des lumieres de nouveau different entre les deux rendus de la scene) ; `sans-matrices` : comme avant la
// correction, une mise a jour complete des matrices avant la scene principale ET avant la passe des reperes, sol
// et decors descelles. Jamais pour une reference.
const PATCH = process.env.PATCH || '';
const PATCHES = {
  'sans-lumieres': () => window.arrowPerf.renderer.scene.traverse((o) => { if (o.isLight) o.layers.disable(1); }),
  'sans-matrices': () => {
    const R = window.arrowPerf.renderer, g = R.renderer, scene = R.scene, b = window.arrowPerf.board();
    for (const grp of [b.terrain.group, b.decor && b.decor.group]) if (grp && Object.prototype.hasOwnProperty.call(grp, 'updateMatrixWorld')) delete grp.updateMatrixWorld;
    const render = g.render;
    g.render = function (s, c) { if (s === scene && c.layers.mask === 2) scene.updateMatrixWorld(); return render.call(this, s, c); };
  },
};

(async () => {
  const { browser, page, errors, fg } = await L.launch(`?perf=1&seed=12345&worldArea=${AREA}`);
  console.log(`[${TAG}] premier plan : ${L.J(fg)}`);
  await L.waitMenu(page);
  const launch = await L.launchSurvival(page);
  console.log(`[${TAG}] lancement ${launch.loadMs} ms : ${L.J(await page.evaluate(L.LOADING_STAGES))}`);
  await L.helpers(page);
  if (PATCH) {
    if (!PATCHES[PATCH]) throw new Error(`PATCH inconnu : ${PATCH}`);
    await page.evaluate(`(${PATCHES[PATCH].toString()})()`);
    console.log(`[${TAG}] DIAGNOSTIC : correction retiree (${PATCH})`);
  }
  // Programmes (shaders) compiles au lancement ; chaque resume de scenario donne le nombre a sa fin
  // (memory.programs) : une hausse = compilation pendant la partie.
  const results = { tag: TAG, area: AREA, gpu: GPU, patch: PATCH || null, base: L.BASE, launchMs: launch.loadMs, programsAtStart: (await page.evaluate(() => window.arrowPerf.memory())).programs, display: await page.evaluate(() => window.arrowPerf.display()), scenarios: {} };
  const blur = () => page.evaluate(() => document.activeElement?.blur?.());
  const center = async () => { await blur(); await page.mouse.move(956, 474); await page.keyboard.press('Space'); await L.sleep(600); };
  const run = async (name, seconds, during = null) => {
    const pre = L.foreground();
    if (!pre.game) L.foreground(true);
    const focus0 = await page.evaluate(() => document.hasFocus());
    const s = await L.record(page, seconds, { gpu: GPU }, during);
    const post = L.foreground();
    const focus1 = await page.evaluate(() => document.hasFocus());
    s.foreground = { before: pre.game ? 'jeu' : pre.name, after: post.game ? 'jeu' : post.name, focus: focus0 && focus1 };
    results.scenarios[name] = s;
    console.log(L.line(`[${TAG}] ${name}`, s) + (!post.game || !focus0 || !focus1 ? ` !! PREMIER PLAN : ${L.J(s.foreground)}` : ''));
    await page.screenshot({ path: `${L.OUT}/${TAG}-${name}.jpg`, type: 'jpeg', quality: 60 }).catch(() => {});
  };
  await L.sleep(4000);
  await center();
  if (want('village-fixe')) await run('village-fixe', 15);
  if (want('village-defile')) {
    await center();
    await run('village-defile', 16, async () => {
      const { w: W, h: H } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
      const steps = [[W - 3, H * 0.45, 2000], [3, H * 0.45, 4000], [W - 3, H * 0.45, 2000], [W * 0.5, 3, 2000], [W * 0.5, H - 3, 4000], [W * 0.5, 3, 2000]];
      for (const [x, y, ms] of steps) { await page.mouse.move(x, y); await L.sleep(ms); }
      await page.mouse.move(W / 2, H / 2);
    });
  }
  if (want('village-rotation')) {
    await center();
    await page.evaluate(() => window.__perf.camScript('rotate', { degPerSec: 90 }));
    await run('village-rotation', 12);
    await page.evaluate(() => window.__perf.stopCam());
  }
  if (want('village-zoom')) {
    await center();
    await page.evaluate(() => window.__perf.camScript('zoom', { min: 12, max: 31, period: 6 }));
    await run('village-zoom', 12);
    await page.evaluate(() => window.__perf.stopCam());
  }
  if (want('groupe-1er') || want('camp')) {
    await center();
    const ids = await page.evaluate(() => {
      const w = window.arrowPerf.world;
      const hero = w.entities.find((e) => e.hero && e.team === 'player') ?? (() => { const t = w.entities.find((e) => e.alive && e.unitId === 'townhall'); return { x: t.x, z: t.z + 3 }; })();
      const kinds = [...Array(8).fill('fantassin'), ...Array(6).fill('archer'), ...Array(3).fill('piquier'), ...Array(3).fill('sentinel')];
      return kinds.map((k, i) => { const u = w.spawn(k, 'player', hero.x - 3 + (i % 5) * 1.3, hero.z + 2 + Math.floor(i / 5) * 1.3); u.order = { type: 'guard' }; return u.id; });
    });
    await L.sleep(1500);
    const order = (x, z) => page.evaluate(({ ids, x, z }) => { window.arrowPerf.world.issueCommand({ kind: 'move', entityIds: ids, x, z }); window.__perf.stopCam(); window.__perf.camScript('follow', { ids }); }, { ids, x, z });
    const village = await page.evaluate(() => { const w = window.arrowPerf.world; const h = w.entities.find((e) => e.hero && e.team === 'player') ?? (() => { const t = w.entities.find((e) => e.alive && e.unitId === 'townhall'); return { x: t.x, z: t.z + 3 }; })(); return { x: h.x, z: h.z + 3 }; });
    if (want('groupe-1er')) {
      await run('groupe-1er', 30, () => order(-12.5, -68.5));
      await run('groupe-retour', 30, () => order(village.x, village.z));
      await run('groupe-stable', 30, () => order(-12.5, -68.5));
    }
    if (want('camp')) {
      const camp = await page.evaluate(() => {
        const w = window.arrowPerf.world;
        const alive = w.entities.filter((e) => e.alive && e.team === 'player' && !e.isBuilding && !e.hero);
        const cx = alive.reduce((s, e) => s + e.x, 0) / Math.max(alive.length, 1), cz = alive.reduce((s, e) => s + e.z, 0) / Math.max(alive.length, 1);
        return (w.camps ?? []).filter((c) => c.state !== 'cleared').map((c) => ({ id: c.id, kind: c.kind, x: c.x, z: c.z, d: Math.hypot(c.x - cx, c.z - cz) })).sort((a, b) => a.d - b.d)[0] ?? null;
      });
      console.log(`   camp vise : ${L.J(camp)}`);
      if (camp) await run('camp', 40, () => order(camp.x, camp.z));
    }
    await page.evaluate(() => window.__perf.stopCam());
  }
  if (want('bataille')) {
    await center();
    await page.evaluate(() => {
      const w = window.arrowPerf.world;
      const hero = w.entities.find((e) => e.hero && e.team === 'player') ?? (() => { const t = w.entities.find((e) => e.alive && e.unitId === 'townhall'); return { x: t.x, z: t.z + 3 }; })();
      const cx = hero.x + 22, cz = hero.z;
      const mine = [...Array(6).fill('fantassin'), ...Array(4).fill('archer'), ...Array(2).fill('piquier'), ...Array(2).fill('mage')];
      const foes = [...Array(8).fill('maraudeur'), ...Array(4).fill('traqueur'), ...Array(2).fill('feticheur')];
      mine.forEach((k, i) => w.spawn(k, 'player', cx - 4 - Math.floor(i / 5) * 1.4, cz - 3 + (i % 5) * 1.4));
      foes.forEach((k, i) => w.spawn(k, 'enemy', cx + 4 + Math.floor(i / 5) * 1.4, cz - 3 + (i % 5) * 1.4));
      const R = window.arrowPerf.renderer; const v = R.getViewState(); R.setViewState({ ...v, targetX: cx, targetZ: cz });
    });
    await run('bataille', 30);
  }
  results.inventory = await page.evaluate(() => window.arrowPerf.inventory());
  results.errors = errors;
  console.log(`[${TAG}] inventaire : ${L.J(results.inventory)}`);
  console.log(`[${TAG}] resume : ${L.save(TAG, results)}`);
  await L.closeBrowser(browser);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
