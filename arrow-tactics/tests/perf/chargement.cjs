// Chargement et nettoyage : premiere partie (etapes de l'ecran de chargement, memoire apres ramasse-miettes force),
// retour au menu (Echap, Quitter : meme geste que tests/game/standard-jeu.cjs), seconde partie (nouveau monde).
// Memoire : objets JS et tableaux types (Runtime.getHeapUsage), geometries, textures et programmes (renderer.info).
// Usage (depuis arrow-tactics/, build servi sur 4173) : node tests/perf/chargement.cjs   (AREA=32 pour ×32)
const L = require('./lib.cjs');
const AREA = Number(process.env.AREA || 20);
const TAG = process.env.TAG || `chargement-a${AREA}`;
(async () => {
  const { browser, page } = await L.launch(`?perf=1&seed=12345&worldArea=${AREA}`);
  const cdp = await page.context().newCDPSession(page);
  const heap = async (label) => {
    await cdp.send('HeapProfiler.collectGarbage'); await L.sleep(500);
    const h = await cdp.send('Runtime.getHeapUsage');
    const m = await page.evaluate(() => window.arrowPerf.memory());
    const r = { label, objetsJS_Mo: Math.round(h.usedSize / 2 ** 20), tableauxTypes_Mo: Math.round(h.backingStorageSize / 2 ** 20), geometries: m.geometries, textures: m.textures, programmes: m.programs };
    console.log(`[${TAG}] memoire ${L.J(r)}`);
    return r;
  };
  const clickVisible = (label) => page.evaluate((label) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === label && (() => { const r = x.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.width > 0 && (e === x || x.contains(e)); })()); if (b) b.click(); return !!b; }, label);
  await L.waitMenu(page);
  const out = { tag: TAG, area: AREA, memoire: [] };
  out.memoire.push(await heap('menu'));
  for (const n of [1, 2]) {
    const run = await L.launchSurvival(page);
    out[`partie${n}`] = { ms: run.loadMs, etapes: await page.evaluate(L.LOADING_STAGES) };
    console.log(`[${TAG}] partie ${n} : ${run.loadMs} ms ${L.J(out[`partie${n}`].etapes)}`);
    await L.sleep(3000);
    out.memoire.push(await heap(`partie ${n}`));
    if (n === 1) {
      await page.evaluate(() => document.activeElement?.blur?.());
      for (let k = 0; k < 4 && !(await clickVisible('Quitter')); k++) { await page.keyboard.press('Escape'); await L.sleep(500); }
      await L.sleep(400); await clickVisible('Quitter'); await L.sleep(800);
      await L.waitMenu(page); await L.sleep(1500);
      out.memoire.push(await heap('menu apres la partie 1'));
    }
  }
  console.log(`[${TAG}] resume : ${L.save(TAG, out)}`);
  await L.closeBrowser(browser);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
