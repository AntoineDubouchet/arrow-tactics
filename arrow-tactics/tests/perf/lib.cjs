// Outillage de mesure de performance (2026-11-21, chantier performance des grandes cartes ; README.md).
// Edge est lance NORMALEMENT (profil dedie, port de debogage) puis pilote par Playwright via CDP (connectOverCDP) :
// aucune emulation de fenetre, aucun script injecte, pas le Math.random de tests/game/lib.cjs. La page est le build
// de production servi par `npm run preview`, avec `?perf` (sonde render/perfProbe.ts). Pendant un enregistrement,
// le script n'appelle pas la page : la cadence mesuree est celle du jeu, pas celle de l'automatisation.
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs');

const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = Number(process.env.CDP_PORT || 9333);
const BASE = process.env.BASE || 'http://localhost:4173/';
/** Sorties (resumes JSON, captures) et profil Edge : hors du depot. */
const OUT = process.env.PERF_OUT || path.join(os.tmpdir(), 'arrow-tactics-perf');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J = (v) => JSON.stringify(v);

/** Fenetre au premier plan (processus, maximisee, fenetre du jeu ou non ; jamais le titre d'une autre fenetre).
 *  `activate` : met d'abord la fenetre du jeu au premier plan. */
function foreground(activate = false) {
  try {
    const out = execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'fg.ps1'), '-Activate', activate ? '1' : '0'], { encoding: 'utf8' }).trim();
    const [name, pid, zoomed, game] = out.split('|');
    return { name, pid: Number(pid), maximized: zoomed === 'True', game: game === 'True' };
  } catch (e) { return { error: String(e).slice(0, 200) }; }
}

async function closeBrowser(browser) {
  try { const s = await browser.newBrowserCDPSession(); await s.send('Browser.close'); } catch {}
  await sleep(1500);
}

async function launch(query, { profile = path.join(OUT, 'edge-profile'), extraArgs = [] } = {}) {
  fs.mkdirSync(OUT, { recursive: true });
  const url = BASE + query;
  // Un Edge de mesure deja ouvert sur ce port (script interrompu) : ferme d'abord, sinon le nouveau lancement s'y
  // raccroche (meme profil) et la page trouvee serait l'ancienne.
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
    if (r.ok) { const old = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`); await closeBrowser(old); await sleep(1500); }
  } catch {}
  const args = [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--start-maximized', '--enable-precise-memory-info', ...extraArgs, url];
  const proc = spawn(EDGE, args, { detached: true, stdio: 'ignore' });
  proc.unref();
  let ok = false;
  for (let i = 0; i < 150 && !ok; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); ok = r.ok; } catch { await sleep(200); }
  }
  if (!ok) throw new Error('CDP indisponible');
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const ctx = browser.contexts()[0];
  let page = null;
  for (let i = 0; i < 100 && !page; i++) { page = ctx.pages().find((p) => p.url().startsWith(BASE)) ?? null; if (!page) await sleep(200); }
  if (!page) throw new Error('page du jeu introuvable : ' + ctx.pages().map((p) => p.url()).join(', '));
  for (const other of ctx.pages()) if (other !== page) await other.close().catch(() => {});
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await sleep(1500);
  await page.bringToFront();
  const fg = foreground(true);
  return { browser, ctx, page, proc, errors, fg };
}

async function waitMenu(page) {
  await page.getByRole('button', { name: 'Mode survie', exact: true }).waitFor({ timeout: 300000 });
}

/** Lance une partie de Survie depuis le menu ; renvoie la duree jusqu'a la partie jouable. */
async function launchSurvival(page) {
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Mode survie', exact: true }).click();
  // Ecran de choix du Heros : present jusqu'a G62 (references figees), retire depuis G63 (depart sans Heros,
  // 2026-11-21) : clique seulement s'il apparait.
  const pick = page.locator('.hero-select-launch');
  if (await pick.waitFor({ timeout: 8000 }).then(() => true).catch(() => false)) await pick.click({ timeout: 60000 });
  await page.waitForFunction(() => window.arrowPerf && window.arrowPerf.world.tick > 0 && window.arrowLoading && window.arrowLoading.state().title === 'Lancement de la partie' && !window.arrowLoading.state().active, null, { timeout: 600000, polling: 250 });
  return { loadMs: Date.now() - t0 };
}

/** Etapes du dernier chargement « Lancement de la partie » (trace de l'ecran de chargement), en secondes. */
const LOADING_STAGES = () => {
  const log = window.arrowLoading.log;
  let start = -1;
  for (let i = log.length - 1; i >= 0; i--) if (log[i].title === 'Lancement de la partie' && log[i].stage === 'generation' && (i === 0 || log[i - 1].stage !== 'generation')) { start = i; break; }
  const rows = log.slice(Math.max(0, start));
  const out = [];
  for (const e of rows) if (!out.length || out[out.length - 1].stage !== e.stage) out.push({ stage: e.stage, label: e.label, t: e.t });
  const t0 = out[0]?.t ?? 0;
  return out.map((s, i) => ({ etape: s.stage, debutS: +((s.t - t0) / 1000).toFixed(2), dureeS: +(((out[i + 1]?.t ?? s.t) - s.t) / 1000).toFixed(2), libelle: s.label }));
};

/** Enregistre `seconds` secondes : demarrage, attente cote Node (aucun appel a la page), arret et resume. */
async function record(page, seconds, opts = {}, during = null) {
  await page.evaluate((o) => window.arrowPerf.start(o), opts);
  const t0 = Date.now();
  if (during) await during();
  const left = seconds * 1000 - (Date.now() - t0);
  if (left > 0) await sleep(left);
  return page.evaluate(() => window.arrowPerf.stop());
}

/** Resume court d'un enregistrement (une ligne). */
function line(name, s) {
  const sec = (k) => s.sections[k]?.cpu?.med ?? 0;
  const gpu = s.gpuMs ? ` gpu med ${s.gpuMs.med} p95 ${s.gpuMs.p95}` : '';
  return `${name.padEnd(28)} ${String(s.fps).padStart(6)} img/s | intervalle med ${s.intervalMs.med} p95 ${s.intervalMs.p95} p99 ${s.intervalMs.p99} max ${s.intervalMs.max} | >33ms ${s.over['33ms']} >50 ${s.over['50ms']} >100 ${s.over['100ms']} | cpu med ${s.cpuFrameMs.med} p95 ${s.cpuFrameMs.p95} | sim/pas ${s.simMsPerStep.med}/${s.simMsPerStep.p95} | appels ${s.drawCalls.med} tri ${s.trianglesK.med}k${gpu} | scene ${sec('gl.scene')} ombre ${sec('gl.shadow')} reperes ${sec('gl.overlay')} unites ${sec('units')}`;
}

function save(name, data) {
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, name + '.json');
  fs.writeFileSync(file, JSON.stringify(data, null, 1));
  return file;
}

/** Code de scenario evalue dans la page : camera pilotee image par image (Renderer.pan / adjustYaw / adjustZoom /
 *  setViewState : memes fonctions que les entrees du joueur). */
const PAGE_HELPERS = String.raw`
window.__perf = window.__perf || {};
const K = window.__perf;
K.stopCam = () => { K.camOn = false; };
K.camScript = (kind, opts) => {
  const R = window.arrowPerf.renderer;
  K.camOn = true;
  let last = performance.now();
  const t0 = last;
  const tick = (now) => {
    if (!K.camOn) return;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const t = (now - t0) / 1000;
    if (kind === 'rotate') R.adjustYaw(opts.degPerSec * dt);
    else if (kind === 'zoom') { const v = R.getViewState(); const target = opts.min + (opts.max - opts.min) * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / opts.period)); R.adjustZoom(target - v.viewHeight); }
    else if (kind === 'follow') {
      const w = window.arrowPerf.world; let sx = 0, sz = 0, n = 0;
      for (const id of opts.ids) { const e = w.getById(id); if (e && e.alive) { sx += e.x; sz += e.z; n++; } }
      if (n) { const v = R.getViewState(); R.setViewState({ ...v, targetX: v.targetX + (sx / n - v.targetX) * Math.min(1, dt * 4), targetZ: v.targetZ + (sz / n - v.targetZ) * Math.min(1, dt * 4) }); }
    } else if (kind === 'orbit') {
      const v = R.getViewState(); const a = (2 * Math.PI * t) / opts.period;
      R.setViewState({ ...v, targetX: opts.cx + opts.r * Math.cos(a), targetZ: opts.cz + opts.r * Math.sin(a) });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
`;

async function helpers(page) { await page.evaluate(PAGE_HELPERS); }

module.exports = { launch, closeBrowser, waitMenu, launchSurvival, LOADING_STAGES, record, line, save, helpers, foreground, sleep, J, BASE, OUT };
