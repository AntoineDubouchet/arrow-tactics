// Apercu de la survie dans l'editeur (graine 12345, ressources Moyenne, surface AREA), mesure a part de la partie :
// vue entiere (cadrage d'ouverture) fixe puis en rotation de 30 deg/s ; vue intermediaire (hauteur de vue / 3, centree
// sur le camp) fixe puis en orbite. La simulation est suspendue par l'apercu (regle existante). GPU=1 : temps GPU.
// Usage (depuis arrow-tactics/, build servi sur 4173) : node tests/perf/apercu.cjs
const L = require('./lib.cjs');
const AREA = Number(process.env.AREA || 20);
const GPU = process.env.GPU === '1';
const TAG = process.env.TAG || `apercu-a${AREA}${GPU ? '-gpu' : ''}`;
(async () => {
  const { browser, page } = await L.launch(`?perf=1&seed=12345&worldArea=${AREA}`);
  await L.waitMenu(page);
  await page.getByRole('button', { name: 'Éditeur de maps' }).click();
  await L.sleep(2500);
  await page.locator('.editor-seed-input').fill('12345');
  await page.locator('.editor-area-input').fill(String(AREA));
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Aperçu survie' }).click();
  await page.waitForFunction(() => window.arrowPreview.open() && !window.arrowPreview.busy(), null, { timeout: 600000, polling: 250 });
  const openMs = Date.now() - t0;
  console.log(`[${TAG}] apercu ouvert en ${openMs} ms`);
  await L.helpers(page);
  await L.sleep(3000);
  const out = { tag: TAG, area: AREA, openMs, scenarios: {} };
  const run = async (name, seconds) => {
    if (!L.foreground().game) L.foreground(true);
    const s = await L.record(page, seconds, { gpu: GPU });
    out.scenarios[name] = s;
    console.log(L.line(`[${TAG}] ${name}`, s));
    await page.screenshot({ path: `${L.OUT}/${TAG}-${name}.jpg`, type: 'jpeg', quality: 60 }).catch(() => {});
  };
  const full = await page.evaluate(() => window.arrowPerf.renderer.getViewState());
  await run('vue-entiere-fixe', 10);
  await page.evaluate(() => window.__perf.camScript('rotate', { degPerSec: 30 }));
  await run('vue-entiere-rotation', 10);
  await page.evaluate(() => window.__perf.stopCam());
  await page.evaluate((full) => { const R = window.arrowPerf.renderer; const m = window.arrowPreview.map(); R.setViewState({ ...full, viewHeight: full.viewHeight / 3, targetX: m.ballista?.x ?? 0, targetZ: m.ballista?.z ?? 0 }); }, full);
  await L.sleep(1000);
  await run('vue-intermediaire-fixe', 10);
  const c = await page.evaluate(() => window.arrowPerf.renderer.getViewState());
  await page.evaluate((c) => window.__perf.camScript('orbit', { cx: c.targetX, cz: c.targetZ, r: 40, period: 20 }), c);
  await run('vue-intermediaire-orbite', 10);
  await page.evaluate(() => window.__perf.stopCam());
  out.inventory = await page.evaluate(() => window.arrowPerf.inventory());
  console.log(`[${TAG}] resume : ${L.save(TAG, out)}`);
  await L.closeBrowser(browser);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
