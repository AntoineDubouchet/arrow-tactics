// Tests EN JEU du format standard de la Survie (2026-11-18, DESIGN_DECISIONS.md G55) : depuis l'adresse normale du
// jeu, SANS parametre, le parcours Mode survie (lancement direct depuis le 2026-11-21, G63 : plus d'ecran de choix du Heros ;
// avant : Mode survie -> Paladin -> Lancer la partie ; ATTENTES ADAPTEES) joue un monde ×20 (420 × 420, paliers de
// richesse moyens) ; ecran de chargement (#loading-screen, src/ui/loadingScreen.ts) visible des le debut de la page,
// etapes dans l'ordre, part croissante, rafraichi pendant le travail, retire quand la carte est affichee ; lancement
// unique malgre un double clic ; partie jouable (simulation qui avance ; aucun Heros depuis G63) ; temps de partie (2026-11-19,
// chargement long, cache des shaders froid) : tick 0 et compte a rebours complet au retrait de l'ecran, etat de
// depart ; a la premiere image jouable, seulement les pas du temps reellement ecoule depuis la reprise (la derniere
// image de chargement est allongee de 300 ms par le test : un rattrapage y ajouterait ~7 pas, detecte) ; meme
// controle pour une deuxieme partie lancee depuis le menu (nouveau monde).
// 2026-11-19 (preparation a la demande) : l'ouverture ne prepare AUCUN monde de Survie, meme avec des parametres
// d'URL ; le monde est genere au clic sur « Mode survie » (un seul Worker de generation, meme avec un double
// clic) ; ouvrir l'editeur et y modifier graine, surface ou curseurs ne genere rien. Les Workers de generation sont
// comptes des le chargement de la page (script d'initialisation). Echec simule du Worker au lancement : message
// comprehensible, bouton « Retour au menu », menu rendu.
// Captures dans tests/game/out/. Navigateur lance ici sans le Math.random de lib.cjs (pile d'appels a chaque
// tirage : ~20 s de plus par grand plateau). Usage : npm run test:game (ou VITE_BASE=http://localhost:5174/ node
// tests/game/standard-jeu.cjs)
const L = require('./lib.cjs');
const OUT = L.OUT;
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1200) : ''}`); };

/** Etapes successives d'une trace de chargement (titre donne), avec leur duree (s). */
const stagesOf = (log) => {
  const out = [];
  for (const e of log) {
    const last = out[out.length - 1];
    if (last && last.stage === e.stage) { last.end = e.t; continue; }
    out.push({ stage: e.stage, start: e.t, end: e.t });
  }
  return out.map((s, i) => ({ stage: s.stage, s: +(((out[i + 1]?.start ?? s.end) - s.start) / 1000).toFixed(2) }));
};
/** Workers de generation du monde crees dans la page depuis son chargement. */
const workers = (p) => p.evaluate(() => (window.__genWorkers ?? []).length);

/** Temps de partie au lancement (releves de la page : __atHide, __atFirstFrame). La partie demarre au retrait :
 *  tick 0, « dans 300 s » (120 s avant le 2026-11-30 : ATTENTE ADAPTEE, premiere vague reculee de 3 minutes a la
 *  demande d'Antoine), stock et unites de depart. A la premiere image jouable, seuls les pas du temps ecoule
 *  depuis le retrait sont admis : floor(ecoule / pas) + 1 (reste de l'accumulateur de la boucle) ; tout pas de
 *  plus est du temps de chargement compte (defaut corrige le 2026-11-19 : jusqu'a 7 pas). Puis rythme reel, a
 *  2 pas pres au-dessus (aucun rattrapage) ; au moins 80 % du rythme reel (partie qui avance ; marge pour une
 *  machine chargee). La boucle elle-meme est verifiee a l'image pres sans navigateur (tests/sim/boucle-horloge.mts). */
async function checkGameStart(p, label, loadS) {
  await L.wait(p, 1500);
  const t = await p.evaluate(() => ({ hide: window.__atHide, first: window.__atFirstFrame, now: { t: performance.now(), tick: window.__world.tick } }));
  const moved = (a, b) => { const m = new Map(a.units.map(([id, x, z]) => [id, [x, z]])); return Math.max(0, ...b.units.filter(([id]) => m.has(id)).map(([id, x, z]) => Math.hypot(x - m.get(id)[0], z - m.get(id)[1]))); };
  const elapsedMs = Math.max(0, t.first.t - t.hide.t);
  const normalSteps = Math.floor(elapsedMs / (1000 / 30)) + 1;
  const counted = t.first.tick - t.hide.tick;
  const loadingSteps = Math.max(0, counted - normalSteps);
  const seconds = (t.now.t - t.first.t) / 1000;
  check(`temps de partie, ${label} (chargement de ${loadS.toFixed(1)} s, derniere image de chargement allongee de 300 ms) : au retrait tick ${t.hide.tick}, « ${t.hide.vague} », stock « ${t.hide.stock} » ; premiere image jouable ${elapsedMs.toFixed(1)} ms apres le retrait, ${counted} pas pour ${normalSteps} admis (temps de chargement compte : ${loadingSteps} pas), « ${t.first.vague} », unites deplacees de ${moved(t.hide, t.first).toFixed(2)} case ; ensuite ${t.now.tick - t.first.tick} pas en ${seconds.toFixed(1)} s`,
    loadS > 5 && t.hide.tick === 0 && /dans 300 s/.test(t.hide.vague ?? '') && loadingSteps === 0 && /dans 300 s/.test(t.first.vague ?? '') && t.first.stock === t.hide.stock && t.hide.units.length > 0 && moved(t.hide, t.first) < 0.2 && t.now.tick - t.first.tick <= seconds * 30 + 2 && t.now.tick - t.first.tick >= seconds * 30 * 0.8,
    { hide: { ...t.hide, units: t.hide.units.length }, first: { ...t.first, units: t.first.units.length }, now: t.now, elapsedMs, normalSteps, counted });
  return { stock: t.hide.stock, counted, normalSteps, elapsedMs };
}

/** Ouverture d'une page jusqu'au menu utilisable (ecran de chargement retire, bouton « Mode survie » visible). */
async function openToMenu(ctx, query, errors) {
  const p = await ctx.newPage();
  // Integration G84 (2026-11-27) : tampon des ressources agrandi (voir lib.cjs, openPage) : ce script ouvre sa propre page.
  await p.addInitScript(() => { try { performance.setResourceTimingBufferSize(4000); } catch { /* sans effet */ } });
  p.on('pageerror', (e) => errors.push(String(e.stack || e)));
  const t0 = Date.now();
  await p.goto(L.BASE + query, { waitUntil: 'domcontentloaded' });
  const early = await p.evaluate(() => { const el = document.getElementById('loading-screen'); return { shown: !!el && !el.hidden, label: el?.querySelector('.loading-label')?.textContent ?? '' }; });
  await p.waitForFunction(() => window.arrowLoading && !window.arrowLoading.state().active, null, { timeout: 300000, polling: 200 });
  await p.getByRole('button', { name: 'Mode survie', exact: true }).waitFor({ timeout: 60000 });
  return { p, early, menuS: (Date.now() - t0) / 1000 };
}

(async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: process.env.TEST_BROWSER_CHANNEL || 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  // Workers de generation du monde (run/survivalWorld.worker.ts) comptes des le chargement de chaque page.
  await ctx.addInitScript(() => {
    const W = window.Worker;
    window.__genWorkers = [];
    window.Worker = class extends W {
      constructor(url, opts) { super(url, opts); if (/survivalWorld/.test(String(url))) window.__genWorkers.push({ url: String(url), t: performance.now() }); }
    };
  });
  const errors = [];

  // 1. Ouverture sans parametre : ecran visible avant le script du jeu, menu sans monde de Survie.
  {
    // Page servie : l'ecran est dans le HTML, visible (sans « hidden »), avant tout script.
    const html = await (await ctx.request.get(L.BASE)).text();
    const staticShown = /<div id="loading-screen"[^>]*>/.exec(html)?.[0] ?? '';
    const { p, early, menuS } = await openToMenu(ctx, '', errors);
    const boot = await p.evaluate(() => window.arrowLoading.log);
    const stages = stagesOf(boot);
    const order = stages.map((s) => s.stage);
    const growing = boot.every((e, i) => i === 0 || e.fraction >= boot[i - 1].fraction - 1e-9);
    const atMenu = await p.evaluate(() => ({ noWorld: document.body.classList.contains('no-world'), menuBg: getComputedStyle(document.querySelector('.screen-menu')).backgroundImage.slice(0, 40) }));
    const w0 = await workers(p);
    await p.screenshot({ path: OUT + 'standard-menu.png' });
    check(`ouverture sans parametre jusqu'au menu en ${menuS.toFixed(1)} s : ecran de chargement dans la page servie et visible quand le script du jeu demarre (« ${boot[0].label} »), etapes ${order.join(' > ')}, part croissante jusqu'a 1 ; aucun monde de Survie prepare (${w0} Worker de generation, aucune etape de generation ni de sol) ; fond du menu opaque (aucun monde derriere)`,
      staticShown !== '' && !/hidden/.test(staticShown) && boot[0].stage === 'scripts' && boot[0].waiting === true && /Chargement du jeu/.test(boot[0].label) && early.shown && J(order) === J(['scripts', 'models', 'buildings', 'display', 'done']) && growing && boot.at(-1).fraction === 1 && w0 === 0 && atMenu.noWorld && /gradient/.test(atMenu.menuBg),
      { staticShown, first: boot[0], early, stages, atMenu });
    // Crochets de lecture (comme lib.cjs) installes sur la page deja ouverte : cartes et monde du lancement.
    const hooks = await p.evaluate(async () => {
      const urls = performance.getEntriesByType('resource').map((e) => e.name);
      const W = (await import(urls.find((n) => n.includes('/src/sim/world.ts')))).World;
      const sm = W.prototype.setMap; W.prototype.setMap = function (map, ...a) { window.__maps = [...(window.__maps ?? []), map]; window.__world = this; return sm.call(this, map, ...a); };
      const st = W.prototype.step; W.prototype.step = function (...a) { window.__world = this; return st.apply(this, a); };
      // Temps de partie au lancement (2026-11-19) : releve au retrait de l'ecran de chargement (commandes
      // disponibles), puis a la premiere image jouable : tick, compte a rebours, stock, positions.
      //  - retrait : rappel du MutationObserver, juste apres le code qui retire l'ecran, relance la boucle
      //    (Loop.start) et reprend la partie (main.ts, launchNewRun) ; instant performance.now() ;
      //  - premiere image : rappel requestAnimationFrame demande a cet instant ; il passe dans la meme image
      //    que la boucle, apres elle (rappel de la boucle demande avant) ; instant = performance.now() dans ce
      //    rappel (l'horodatage de l'image, `frame`, peut preceder le retrait apres un long travail).
      // La derniere image de chargement est allongee de 300 ms (LoadingScreen.hide retarde) : si l'horloge
      // de la boucle n'etait pas remise au retrait, la premiere image compterait ~7 pas de chargement.
      const units = () => (window.__world?.entities ?? []).filter((e) => e.alive && e.unitId && e.team === 'player').map((e) => [e.id, e.x, e.z]);
      const snap = () => ({ tick: window.__world?.tick ?? null, vague: document.querySelector('.wave-indicator')?.innerText.replace(/\s+/g, ' ').trim() ?? null, stock: document.querySelector('.economy-hud')?.innerText.replace(/\s+/g, ' ').trim() ?? null, units: units() });
      const el = document.getElementById('loading-screen');
      new MutationObserver(() => {
        if (!el.hidden || !window.__launching || window.__atHide) return;
        window.__atHide = { t: performance.now(), ...snap() };
        requestAnimationFrame((frame) => { window.__atFirstFrame = { t: performance.now(), frame, ...snap() }; });
      }).observe(el, { attributes: true });
      const LS = (await import(urls.find((n) => n.includes('/src/ui/loadingScreen.ts')))).LoadingScreen;
      const hide = LS.prototype.hide;
      LS.prototype.hide = function (...a) {
        if (window.__launching) { const until = performance.now() + 300; while (performance.now() < until) { /* derniere image de chargement allongee */ } }
        return hide.apply(this, a);
      };
      return true;
    });

    // 2. Mode survie : lancement direct (double clic : un seul lancement, une seule generation).
    const wHero = await workers(p);
    const n0 = await p.evaluate(() => window.arrowLoading.log.length);
    const launch = p.getByRole('button', { name: 'Mode survie', exact: true });
    const tL = Date.now();
    await p.evaluate(() => { window.__launching = true; });
    await launch.click();
    await launch.click({ timeout: 1500, force: true }).catch(() => undefined);
    await p.waitForFunction(() => window.arrowLoading.state().active, null, { timeout: 5000, polling: 50 }).catch(() => undefined);
    await p.screenshot({ path: OUT + 'standard-lancement.png' });
    await p.waitForFunction(() => window.__atFirstFrame, null, { timeout: 300000, polling: 250 });
    const launchS = (Date.now() - tL) / 1000;
    const log = await p.evaluate((n0) => window.arrowLoading.log.slice(n0).filter((e) => e.title === 'Lancement de la partie'), n0);
    const launches = log.filter((e) => e.stage === 'generation' && e.fraction === 0 && e.label === 'Génération du monde').length;
    const w1 = await workers(p);
    const first = await checkGameStart(p, 'premiere partie', launchS);
    const game = await p.evaluate(() => {
      const m = (window.__maps ?? []).at(-1) ?? null;
      const w = window.__world;
      return { tick: w?.tick ?? -1, size: m ? `${m.width}x${m.height}` : null, generator: m?.generator ?? null, units: (w?.entities ?? []).filter((e) => e.unitId).length, noWorld: document.body.classList.contains('no-world') };
    });
    await p.screenshot({ path: OUT + 'standard-partie.png' });
    check(`lancement par defaut : menu sans preparation (${wHero} Worker), puis un seul lancement et une seule generation malgre le double clic (${launches} lancement, ${w1} Worker), etapes ${stagesOf(log).map((s) => s.stage).join(' > ')}, partie jouable apres ${launchS.toFixed(1)} s`,
      wHero === 0 && launches === 1 && w1 === 1 && J(stagesOf(log).map((s) => s.stage).slice(0, 2)) === J(['generation', 'terrain']) && log.at(-1).stage === 'done', { stages: stagesOf(log) });
    check(`partie jouable sur le format standard : monde ${game.size} (×20), metadonnees ${J(game.generator)} (paliers moyens omis), ${game.units} unites, fond du menu de nouveau transparent (monde derriere)`,
      hooks && game.size === '420x420' && game.generator?.kind === 'survival-procedural' && game.generator.area === 20 && game.generator.wood === undefined && game.generator.stone === undefined && game.generator.gold === undefined && game.tick > 0 && game.units > 0 && !game.noWorld, game);
    // Meme monde que la generation sur le fil principal (run/survivalWorld.ts, survivalWorldMap) : JSON identique.
    const same = await p.evaluate(async () => {
      const m = (window.__maps ?? []).at(-1);
      const urls = performance.getEntriesByType('resource').map((e) => e.name);
      const SW = await import(urls.find((n) => n.includes('/src/run/survivalWorld.ts')) ?? '/src/run/survivalWorld.ts');
      const g = m.generator;
      // ATTENTE ADAPTEE le 2026-11-27 (integration G84) : le monde d'une partie ordinaire porte des options de monde
      // (relief, place du village, biomes, cascade ; MapDef.generator.essai) : la generation de comparaison, sur le fil
      // principal, les recoit comme le Worker les a recues.
      const local = SW.survivalWorldMap(g.seed, g.area ?? 1, { wood: g.wood ?? 3, stone: g.stone ?? 3, gold: g.gold ?? 3, ...(g.essai ? { essai: g.essai } : {}) });
      const a = JSON.stringify(m), b = JSON.stringify(local);
      return { same: a === b, len: [a.length, b.length] };
    });
    check(`monde genere hors du fil principal (Worker) identique a la generation sur le fil principal (meme graine : JSON identique, ${same.len[0]} caracteres)`, same.same, same);

    // 3. Deuxieme partie depuis le menu : Echap (pause), Quitter, confirmation ; Mode survie (lancement direct) :
    // nouveau monde (generation, plateau reconstruit), meme controle du temps de partie.
    const clickVisible = (label) => p.evaluate((label) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === label && (() => { const r = x.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.width > 0 && (e === x || x.contains(e)); })()); if (b) b.click(); return !!b; }, label);
    await p.evaluate(() => { window.__launching = false; });
    for (let k = 0; k < 4 && !(await clickVisible('Quitter')); k++) { await p.keyboard.press('Escape'); await L.wait(p, 500); }
    await L.wait(p, 400); await clickVisible('Quitter'); await L.wait(p, 800);
    const wMenu = await workers(p);
    const n2 = await p.evaluate(() => { window.__atHide = undefined; window.__atFirstFrame = undefined; window.__launching = true; return window.arrowLoading.log.length; });
    const tL2 = Date.now();
    await p.getByRole('button', { name: 'Mode survie', exact: true }).click();
    await p.waitForFunction(() => window.__atFirstFrame, null, { timeout: 300000, polling: 250 });
    const launch2S = (Date.now() - tL2) / 1000;
    const log2 = await p.evaluate((n) => window.arrowLoading.log.slice(n).filter((e) => e.title === 'Lancement de la partie'), n2);
    const second = await checkGameStart(p, 'deuxieme partie', launch2S);
    const game2 = await p.evaluate(() => { const m = (window.__maps ?? []).at(-1); return { size: `${m.width}x${m.height}`, seed: m.generator?.seed ?? null }; });
    const w2 = await workers(p);
    check(`deuxieme partie depuis le menu : retour au menu sans preparation (${wMenu} Worker au total), puis nouveau monde ${game2.size} (graine ${game2.seed}, premiere ${game.generator?.seed}, ${w2} Workers au total), etapes ${stagesOf(log2).map((x) => x.stage).join(' > ')}, stock de depart identique a la premiere partie`,
      wMenu === 1 && w2 === 2 && game2.size === '420x420' && game2.seed !== game.generator?.seed && stagesOf(log2).some((x) => x.stage === 'generation') && stagesOf(log2).some((x) => x.stage === 'terrain') && second.stock === first.stock, { game2, stages: stagesOf(log2) });
    await p.screenshot({ path: OUT + 'standard-deuxieme-partie.png' });
    console.log(`temps observes (Vite dev, profil neuf : cache des shaders froid) : ouverture jusqu'au menu ${menuS.toFixed(1)} s ; lancement ${launchS.toFixed(1)} s ; deuxieme partie ${launch2S.toFixed(1)} s`);
    console.log('etapes ouverture', J(stages), 'etapes lancement', J(stagesOf(log)));
    await p.close();
  }

  // 4. Parametres d'URL et editeur : aucune generation avant l'action correspondante.
  {
    const { p, menuS } = await openToMenu(ctx, '?seed=12345&worldArea=20&wood=5&stone=1&gold=4', errors);
    const boot = await p.evaluate(() => window.arrowLoading.log.map((e) => e.stage));
    const wBoot = await workers(p);
    await p.getByRole('button', { name: 'Éditeur de maps' }).click(); await L.wait(p, 2500);
    await p.locator('.editor-seed-input').fill('777');
    await p.locator('.editor-area-input').fill('4');
    await p.locator('.editor-richness-toggle').click(); await L.wait(p, 200);
    const input = p.locator('.editor-richness-input[data-resource="wood"]');
    await input.focus(); await p.keyboard.press('ArrowRight'); await L.wait(p, 1500);
    const wEditor = await workers(p);
    const state = await p.evaluate(() => ({ preview: window.arrowPreview.open(), loading: window.arrowLoading.state().active }));
    check(`parametres d'URL (?seed=12345&worldArea=20&wood=5&stone=1&gold=4) : menu en ${menuS.toFixed(1)} s sans aucune generation (${wBoot} Worker, etapes ${[...new Set(boot)].join(' > ')}) ; editeur ouvert, graine, surface et curseur modifies : toujours rien (${wEditor} Worker, aucun apercu, aucun chargement)`,
      wBoot === 0 && !boot.includes('generation') && !boot.includes('terrain') && wEditor === 0 && !state.preview && !state.loading, { wBoot, wEditor, state });
    await p.close();
  }

  // 5. Echec simule de la generation au lancement : message, bouton « Retour au menu », menu rendu.
  {
    const { p } = await openToMenu(ctx, '?worldArea=1', errors);
    await p.route(/survivalWorld\.worker/, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: "self.onmessage = () => self.postMessage({ type: 'error', message: 'échec simulé du générateur' });" }));
    await p.getByRole('button', { name: 'Mode survie', exact: true }).click(); await L.wait(p, 400);
    await p.waitForFunction(() => window.arrowLoading?.state().error, null, { timeout: 120000, polling: 200 });
    await L.wait(p, 500);
    const st = await p.evaluate(() => ({ ...window.arrowLoading.state(), text: document.getElementById('loading-screen').innerText, button: document.querySelector('.loading-error-button').textContent }));
    await p.screenshot({ path: OUT + 'standard-echec.png' });
    await p.locator('.loading-error-button').click(); await L.wait(p, 800);
    const back = await p.evaluate(() => ({ loading: window.arrowLoading.state().active, menu: [...document.querySelectorAll('.screen-menu.screen-overlay--visible')].length }));
    check(`echec simule de la generation au lancement : ecran d'erreur (« ${st.error?.split('\n')[0]} »), cause affichee, bouton « ${st.button} » qui rend le menu`,
      st.active && /n’a pas pu être préparée/.test(st.error ?? '') && st.text.includes('échec simulé du générateur') && st.button === 'Retour au menu' && !back.loading && back.menu === 1, { st, back });
    await p.close();
  }

  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
