// Tests EN JEU de l'apercu de la survie dans l'editeur (2026-11-18, DESIGN_DECISIONS.md G55) : graine et multiplicateur
// de surface, generation sur action explicite avec ecran de chargement, lecture seule (aucun outil d'edition), simulation
// suspendue, aucun brouillard, decors tous reveles jusqu'au bord ; camera (vue entiere qui tient dans l'ecran, plans de
// coupe etendus, « Centrer sur le camp » a hauteur de jeu, molette proportionnelle, Espace) ; meme apercu redemande sans
// regeneration ; « Quitter l'aperçu » ; FIDELITE : la carte apercue est exactement celle de la partie lancee ensuite avec
// les memes parametres (JSON identique, dimensions, camp de depart, ressources, camps lointains) ; la partie retrouve son
// brouillard normal (inexplore loin du camp, decors caches). Deux cas : graine 12345 a ?worldArea=20, graine 42 a la taille
// de reference. Captures.
// 2026-11-18 (G56) : richesse du monde. Second cas a 1280 px de large avec les curseurs (bois Tres forte, pierre Tres
// faible, or Forte) : panneau « Richesse » dans la fenetre, curseurs au clavier, valeurs lisibles, rien ne se genere
// avant le clic, etat « reglages modifies », parametres affiches (chargement, bandeau, lien de partie), meme monde en
// partie avec ?wood=5&stone=1&gold=4, paliers dans les metadonnees de generation.
// 2026-11-18 (format standard ×20, chargement visible) : le premier cas garde la surface PROPOSEE par defaut (×20, sans
// saisie) ; le second demande ×1 explicitement (lien `worldArea=1`). Ecran de chargement commun (#loading-screen) :
// affiche avant le travail, etapes de la generation puis du plateau, progression croissante, rafraichie pendant le
// travail ; lien de partie avec la surface toujours ecrite.
// 2026-11-21 (G63, ATTENTE ADAPTEE) : la Survie commence sans Heros ; « Mode survie » lance la partie directement (plus de
// choix du Heros). FIDELITE du depart : l'apercu dessine exactement les unites et batiments du depart d'une nouvelle partie
// de meme configuration (2 Villageois, aucun Heros ; avant, l'apercu dessinait un Heros a l'ancienne place de depart).
// 2026-11-22 (G64) : FIDELITE des baies : chaque buisson de la carte apercue (groupe garanti du camp compris) est dessine par
// l'apercu, et la partie lancee ensuite a exactement les memes sources de nourriture aux memes places.
// Navigateur lance ici sans le Math.random de lib.cjs (pile d'appels a chaque tirage : ~20 s de plus par grand plateau).
// Usage : npm run test:game (ou VITE_BASE=http://localhost:5174/ node tests/game/apercu-survie-jeu.cjs)
const L = require('./lib.cjs');
const OUT = L.OUT;
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1200) : ''}`); };

// Resume comparable d'une MapDef (dans la page) : empreinte du JSON complet et elements reperes.
// ATTENTE ADAPTEE le 2026-11-23 (G69) : plus de petits tas sur la carte (0) ; leurs positions lointaines ne sont plus
// comparees (la fidelite reste verifiee par l'empreinte du JSON complet).
const SUMMARY = (m) => {
  let h = 2166136261 >>> 0;
  const s = JSON.stringify(m);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  const far = (list) => [...list].sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z)).slice(0, 3).map((o) => [+o.x.toFixed(2), +o.z.toFixed(2)]);
  const gold = m.obstacles.filter((o) => o.kind === 'rock' && o.ore === 'gold').map((o) => ({ x: o.cornerX, z: o.cornerZ }));
  return { hash: h, longueur: s.length, taille: `${m.width}x${m.height}`, cases: m.cells.length, baliste: m.ballista, rotation: m.startingBase?.rotation ?? null, camps: (m.camps ?? []).length, campsLointains: far(m.camps ?? []), tas: (m.resourcePiles ?? []).length, orLointain: far(gold), obstacles: m.obstacles.length, generateur: m.generator };
};

const LABELS = ['Très faible', 'Faible', 'Moyenne', 'Forte', 'Très forte'];
// ATTENTE ADAPTEE le 2026-11-27 (integration G84) : l'apercu montre le monde d'une partie ordinaire, qui porte desormais
// des options de monde (relief, place du village, biomes, cascade : config/essaiMonde.ts). Les paliers et les
// metadonnees de generation se comparent donc sur leurs champs propres ; les options de monde de l'apercu doivent etre
// celles de la carte generee, et le lien de partie reste « ?seed=…&worldArea=… » (monde de reference : aucun parametre monde).
const paliers = (r) => (r ? { wood: r.wood, stone: r.stone, gold: r.gold } : null);
const genSansMonde = (g) => { if (!g) return null; const { biome, essai, ...reste } = g; return reste; };
async function runCase(ctx, seed, area, rich = { wood: 3, stone: 3, gold: 3 }, defaultArea = false) {
  const errors = [];
  const richQuery = ['wood', 'stone', 'gold'].filter((k) => rich[k] !== 3).map((k) => `&${k}=${rich[k]}`).join('');
  const custom = richQuery !== '';
  const query = `?seed=${seed}&worldArea=${area}${richQuery}`;
  const p = await L.openPage(ctx, query, errors);
  await p.getByRole('button', { name: 'Éditeur de maps' }).click();
  await L.wait(p, 2500);
  await p.evaluate(() => {
    window.__load = { shown: null, text: '', frames: 0 };
    const el = document.getElementById('loading-screen');
    new MutationObserver(() => {
      if (!el.hidden && window.__load.shown === null) {
        window.__load.shown = performance.now(); window.__load.text = el.innerText;
        const tick = () => { if (!el.hidden) { window.__load.frames++; requestAnimationFrame(tick); } };
        requestAnimationFrame(tick);
      }
    }).observe(el, { attributes: true });
  });
  // Saisie tranquille : rien ne se genere avant le clic.
  await p.locator('.editor-seed-input').fill(String(seed));
  const proposedArea = await p.locator('.editor-area-input').inputValue();
  if (defaultArea) check(`[${seed}] surface proposee par defaut dans l'editeur : ×20 (format standard)`, proposedArea === '20' && area === 20, { proposedArea });
  else await p.locator('.editor-area-input').fill(String(area));
  // Richesse : panneau ouvert par son bouton, curseurs regles au clavier (un cran par fleche).
  let ui = null;
  if (custom) {
    await p.locator('.editor-richness-toggle').click(); await L.wait(p, 200);
    for (const k of ['wood', 'stone', 'gold']) {
      const input = p.locator(`.editor-richness-input[data-resource="${k}"]`);
      await input.focus();
      for (let i = 0; i < Math.abs(rich[k] - 3); i++) await p.keyboard.press(rich[k] > 3 ? 'ArrowRight' : 'ArrowLeft');
    }
    await L.wait(p, 200);
    await p.screenshot({ path: OUT + `apercu-${seed}-x${area}-curseurs.png` });
    ui = await p.evaluate(() => {
      const panel = document.querySelector('.editor-richness').getBoundingClientRect();
      const buttons = [...document.querySelectorAll('.editor-toolbar > .editor-button, .editor-toolbar > label')].filter((b) => getComputedStyle(b).display !== 'none').map((b) => b.getBoundingClientRect());
      return { width: innerWidth, panel: { left: panel.left, right: panel.right, top: panel.top, bottom: panel.bottom }, toolbarRight: Math.max(...buttons.map((b) => b.right)), values: [...document.querySelectorAll('.editor-richness-value')].map((e) => e.textContent), sliders: [...document.querySelectorAll('.editor-richness-input')].map((e) => ({ v: e.value, w: e.getBoundingClientRect().width })), button: document.querySelector('.editor-richness-toggle').textContent, note: document.querySelector('.editor-richness-note').textContent };
    });
    check(`[${seed} ×${area}] curseurs de richesse a ${ui.width} px de large : barre d'outils entiere dans la fenetre, panneau compact dans la fenetre, trois curseurs a crans regles au clavier, valeurs lisibles (${ui.values.join(', ')})`,
      ui.width === 1280 && ui.toolbarRight <= 1280 && ui.panel.left >= 0 && ui.panel.right <= 1280 && ui.panel.bottom - ui.panel.top < 200 && J(ui.values) === J([LABELS[rich.wood - 1], LABELS[rich.stone - 1], LABELS[rich.gold - 1]]) && ui.sliders.every((x) => x.w >= 100) && ui.button === `Richesse B${rich.wood} P${rich.stone} O${rich.gold}`, ui);
  }
  await L.wait(p, 500);
  const before = await p.evaluate(() => window.arrowPreview.open());
  const t0 = Date.now();
  await p.getByRole('button', { name: 'Aperçu survie' }).click();
  await p.waitForFunction(() => window.arrowPreview.open() && !window.arrowPreview.busy(), null, { timeout: 300000 });
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const openMs = Date.now() - t0;
  const load = await p.evaluate(() => window.__load);
  {
    // Progression de l'apercu : etapes, part croissante, rafraichie pendant la generation et le plateau.
    const log = await p.evaluate((t0) => window.arrowLoading.log.filter((e) => e.title === 'Aperçu de la survie' && e.t >= t0), load.shown - 50);
    const stages = [...new Set(log.map((e) => e.stage))];
    const growing = log.every((e, i) => i === 0 || e.fraction >= log[i - 1].fraction - 1e-9);
    const genLabels = new Set(log.filter((e) => e.stage === 'generation').map((e) => e.label)).size;
    const terrainSteps = log.filter((e) => e.stage === 'terrain').length;
    check(`[${seed} ×${area}] ecran de chargement de l'apercu : etapes ${stages.join(' > ')} ; part croissante jusqu'a « Prêt » ; generation detaillee (${genLabels} intitules) ; sol rafraichi ${terrainSteps} fois`,
      J(stages.slice(0, 2)) === J(['generation', 'terrain']) && stages.includes('display') && stages.at(-1) === 'done' && growing && genLabels >= 8 && (area === 1 || terrainSteps >= 10) && log.at(-1).fraction === 1 && !(await p.evaluate(() => window.arrowLoading.state().active)),
      { stages, growing, genLabels, terrainSteps });
  }
  const st = await p.evaluate(() => ({ ...window.arrowPreview.state(), linkShown: document.querySelector('.editor-preview-link input')?.value ?? '', note: document.querySelector('.editor-richness-note')?.textContent ?? '', info: document.querySelector('.editor-generation-info')?.innerText ?? '', fog: !!window.__R.fog, far: window.__R.camera.far, bar: document.querySelector('.editor-preview-title')?.innerText ?? '', panels: getComputedStyle(document.querySelector('.editor-asset-browser')).display, save: getComputedStyle([...document.querySelectorAll('.editor-toolbar .editor-button')].find((b) => b.textContent === 'Enregistrer')).display, decor: window.arrowPreview.hiddenDecor('apercu') }));
  const ticks0 = await p.evaluate(() => window.__world?.tick ?? 0);
  await L.wait(p, 1200);
  const ticks1 = await p.evaluate(() => window.__world?.tick ?? 0);
  check(`[${seed} ×${area}] apercu sur action explicite (rien avant le clic), ecran de chargement « graine ${seed} · surface ×${area} » affiche avant le travail, ouvert en ${(openMs / 1000).toFixed(1)} s ; graine et multiplicateur affiches ; lecture seule (panneaux et Enregistrer masques, aucun etat d'edition) ; simulation suspendue ; aucun brouillard ; tous les decors reveles`,
    before === false && load.shown !== null && load.frames >= 1 && load.text.includes(`graine ${seed}`) && load.text.includes(`×${area}`) && st.seed === seed && st.area === area && st.bar.includes(`graine ${seed}`) && st.bar.includes(`surface ×${area}`) && st.editing === false && st.panels === 'none' && st.save === 'none' && st.timeScale === 0 && ticks1 === ticks0 && st.fog === false && st.decor && st.decor.hidden === 0 && st.decor.total > 100,
    { openMs, load: { frames: load.frames, text: load.text }, st, ticks: [ticks0, ticks1] });
  {
    const text = `bois ${LABELS[rich.wood - 1].toLowerCase()} · pierre ${LABELS[rich.stone - 1].toLowerCase()} · or ${LABELS[rich.gold - 1].toLowerCase()}`;
    const gen = await p.evaluate(() => window.arrowPreview.map().generator);
    const wantGen = { kind: 'survival-procedural', seed, ...(area !== 1 ? { area } : {}), ...(rich.wood !== 3 ? { wood: rich.wood } : {}), ...(rich.stone !== 3 ? { stone: rich.stone } : {}), ...(rich.gold !== 3 ? { gold: rich.gold } : {}) };
    check(`[${seed} ×${area}] parametres du monde presente : paliers (${text}) sur l'ecran de chargement, le bandeau et le panneau d'informations ; lien de partie « ${query} » ; metadonnees de generation (paliers moyens omis)`,
      load.text.includes(text) && st.bar.includes(text) && st.info.includes(text) && J(paliers(st.richness)) === J(rich) && J(st.richness.essai ?? null) === J(gen.essai ?? null) && st.link.endsWith(query) && st.linkShown === st.link && J(genSansMonde(gen)) === J(wantGen), { load: load.text, bar: st.bar, link: st.link, linkShown: st.linkShown, gen });
  }
  if (custom) {
    // Curseur deplace apres l'apercu : rien ne se regenere, le panneau le signale ; remis : « ces reglages ».
    const input = p.locator('.editor-richness-input[data-resource="gold"]');
    const build = await p.evaluate(() => window.arrowPreview.state().buildMs);
    await input.focus(); await p.keyboard.press('ArrowRight'); await L.wait(p, 400);
    const stale = await p.evaluate(() => ({ note: document.querySelector('.editor-richness-note').textContent, cls: document.querySelector('.editor-richness-note').className, shown: window.arrowPreview.state().richness, build: window.arrowPreview.state().buildMs, busy: window.arrowPreview.busy() }));
    await p.keyboard.press('ArrowLeft'); await L.wait(p, 200);
    const back = await p.evaluate(() => document.querySelector('.editor-richness-note').textContent);
    await L.blur(p);
    check(`[${seed} ×${area}] curseur deplace pendant l'apercu : aucune regeneration (monde affiche inchange), « Réglages modifiés » signale ; curseur remis : « Monde affiché : ces réglages »`,
      st.note.includes('ces réglages') && stale.note.includes('Réglages modifiés') && stale.cls.includes('stale') && J(paliers(stale.shown)) === J(rich) && stale.build === build && !stale.busy && back.includes('ces réglages'), { apres: st.note, stale, back });
  }

  // Camera : vue entiere (le bord tient dans l'ecran), plans de coupe, camp, molette, Espace.
  const fit = await p.evaluate(() => { const m = window.arrowPreview.map(); const pts = m.cells.filter((c) => Math.abs(Math.hypot(c.x + 0.5, c.z + 0.5) - (m.width / 2 - 2.5)) < 1).map((c) => window.__toScreen(c.x + 0.5, c.z + 0.5)); return { n: pts.length, inside: pts.every((q) => q.x > 0 && q.x < innerWidth && q.y > 48 && q.y < innerHeight - 44), view: window.__R.getViewState() }; });
  await p.screenshot({ path: OUT + `apercu-${seed}-x${area}-vue-entiere.png` });
  await p.getByRole('button', { name: 'Centrer sur le camp' }).click(); await L.wait(p, 500);
  const camp = await p.evaluate(() => ({ v: window.__R.getViewState(), b: window.arrowPreview.map().ballista }));
  await p.screenshot({ path: OUT + `apercu-${seed}-x${area}-camp.png` });
  await L.blur(p); await p.keyboard.press('Space'); await L.wait(p, 400);
  const h0 = await p.evaluate(() => window.__R.getViewState().viewHeight);
  await p.mouse.move(800, 470);
  for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -100); await L.wait(p, 60); }
  const zoomed = await p.evaluate(() => window.__R.getViewState());
  check(`[${seed} ×${area}] camera : vue entiere avec tout le bord du disque dans l'ecran, vue haute (70°) ; plan lointain etendu (${st.far}) ; « Centrer sur le camp » : village a hauteur de jeu (28 / 28°) ; molette : ×1,15 par cran ; Espace : vue entiere`,
    fit.n > 50 && fit.inside && Math.round(fit.view.pitchDeg) === 70 && st.far > 400 && Math.hypot(camp.v.targetX - camp.b.x, camp.v.targetZ - camp.b.z) < 1 && camp.v.viewHeight === 28 && camp.v.pitchDeg === 28 && Math.abs(zoomed.viewHeight - h0 / 1.15 ** 4) < 1,
    { fit, camp, h0: +h0.toFixed(1), zoomed: { h: +zoomed.viewHeight.toFixed(1), pitch: +zoomed.pitchDeg.toFixed(1) } });

  // Region eloignee : camp neutre le plus lointain, a hauteur de jeu.
  const farCamp = await p.evaluate(() => [...(window.arrowPreview.map().camps ?? [])].sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z))[0]);
  await p.evaluate((c) => window.__R.setViewState({ yawDeg: 18, pitchDeg: 28, viewHeight: 28, targetX: c.x, targetZ: c.z + 3 }), farCamp);
  await L.wait(p, 900);
  await p.screenshot({ path: OUT + `apercu-${seed}-x${area}-region-eloignee.png` });

  // Meme apercu redemande : aucune regeneration.
  const build0 = await p.evaluate(() => window.arrowPreview.state().buildMs);
  const tAgain = Date.now();
  await p.getByRole('button', { name: 'Aperçu survie' }).click(); await L.wait(p, 300);
  const again = await p.evaluate(() => ({ build: window.arrowPreview.state().buildMs, view: window.__R.getViewState() }));
  check(`[${seed} ×${area}] meme graine et meme surface redemandees : aucune regeneration (meme preparation), simple retour a la vue entiere`, again.build === build0 && Date.now() - tAgain < 3000 && Math.round(again.view.pitchDeg) === 70, { build0, again });

  const preview = await p.evaluate(`(${SUMMARY.toString()})(window.arrowPreview.map())`);
  // Depart dessine par l'apercu (unites et batiments du camp de depart), pour le comparer a la partie lancee ensuite.
  const previewStart = await p.evaluate(() => window.arrowPreview.start());
  // Baies (2026-11-22, G64) : chaque buisson de la carte apercue (groupe du camp compris) est dessine par le plateau de l'apercu.
  const previewBerries = await p.evaluate(() => {
    const list = window.arrowPreview.map().obstacles.filter((o) => o.kind === 'prop' && o.propModel === 'berry_bush').map((o) => [o.x, o.z]);
    const drawn = list.filter(([x, z]) => { const d = window.arrowPreview.decorAt('apercu', x, z); return d && d.revealed && !d.removed; }).length;
    return { positions: list.map(([x, z]) => `${x},${z}`).sort(), drawn };
  });
  // Quitter l'apercu : edition rendue.
  await p.getByRole('button', { name: 'Quitter l’aperçu' }).click(); await L.wait(p, 1200);
  const quit = await p.evaluate(() => ({ open: window.arrowPreview.open(), far: window.__R.camera.far, panels: getComputedStyle(document.querySelector('.editor-asset-browser')).display, info: document.querySelector('.editor-generation-info')?.innerText ?? '' }));
  check(`[${seed} ×${area}] « Quitter l'aperçu » : carte vierge editable (panneaux rendus), plans de coupe du jeu (400)`, !quit.open && quit.far === 400 && quit.panels !== 'none', quit);

  // Retour au menu, Mode survie (lancement direct, G63) -> partie : meme monde, brouillard normal.
  await p.getByRole('button', { name: '← Retour au menu' }).click(); await L.wait(p, 800);
  await p.getByRole('button', { name: 'Mode survie', exact: true }).click(); await L.wait(p, 400);
  // Partie en place quand l'ecran de chargement est retire (2026-11-19 : le monde du menu avance pendant le chargement).
  await p.waitForFunction(() => window.__world && window.__world.tick > 5 && !window.arrowLoading.state().active, null, { timeout: 300000 });
  await L.wait(p, 1500);
  const game = await p.evaluate(`(${SUMMARY.toString()})((window.__maps ?? []).at(-1))`);
  const gameStart = await p.evaluate(() => {
    const w = window.__world;
    const units = w.entities.filter((e) => e.alive && e.team === 'player' && !e.isBuilding).map((e) => e.unitId).sort();
    const buildings = w.entities.filter((e) => e.alive && e.team === 'player' && e.isBuilding && !e.wall && e.unitId !== 'ballista').map((e) => e.unitId).sort();
    return { units, buildings };
  });
  const gameBerries = await p.evaluate(() => [...window.__world.resourceNodes.values()].filter((n) => n.resource === 'food').map((n) => `${n.x},${n.z}`).sort());
  check(`[${seed} ×${area}] fidelite des baies (G64) : l apercu dessine les ${previewBerries.positions.length} buissons de baies de la carte (groupe garanti du camp compris), et la partie lancee ensuite a exactement les memes sources de nourriture, aux memes places`,
    previewBerries.positions.length > 6 && previewBerries.drawn === previewBerries.positions.length && J(previewBerries.positions) === J(gameBerries), { apercu: previewBerries.positions.length, dessines: previewBerries.drawn, partie: gameBerries.length });
  check(`[${seed} ×${area}] fidelite du depart : l apercu dessine les memes unites (${previewStart?.units.join(', ')}) et les memes batiments du camp que la partie lancee ensuite ; aucun Heros ni dans l apercu ni dans la partie (2026-11-21, G63)`,
    !!previewStart && J(previewStart.units) === J(gameStart.units) && J(previewStart.buildings) === J(gameStart.buildings) && !previewStart.units.includes('hero') && !gameStart.units.includes('hero') && previewStart.units.length > 0, { apercu: previewStart, partie: gameStart });
  const fog = await p.evaluate((c) => { const f = window.__R.fog; return f ? { far: f.stateAt(c.x, c.z), camp: f.stateAt(0.5, 0.5), decor: window.arrowPreview.hiddenDecor('jeu'), cameraFar: window.__R.camera.far } : null; }, farCamp);
  await p.screenshot({ path: OUT + `apercu-${seed}-x${area}-partie-apres.png` });
  check(`[${seed} ×${area}] fidelite : la carte apercue est exactement celle de la partie lancee ensuite (JSON identique : ${preview.taille}, ${preview.cases} cases, camp de depart, ${preview.camps} camps dont les plus lointains, ${preview.tas} tas (G69 : aucun), or lointain)`,
    preview.hash === game.hash && preview.tas === 0 && preview.longueur === game.longueur && J(preview.baliste) === J(game.baliste) && J(preview.campsLointains) === J(game.campsLointains) && J(preview.tasLointains) === J(game.tasLointains) && J(preview.orLointain) === J(game.orLointain), { preview, game: { hash: game.hash, taille: game.taille, baliste: game.baliste } });
  check(`[${seed} ×${area}] apres l'apercu, la partie a son brouillard normal : camp lointain jamais explore, camp de depart connu, decors lointains caches, plans de coupe du jeu`,
    !!fog && fog.far === 0 && fog.camp >= 1 && fog.decor && fog.decor.hidden > 0 && fog.cameraFar === 400, fog);
  check(`[${seed} ×${area}] aucune erreur de page`, errors.length === 0, errors.slice(0, 3));
  await p.close();
  return { openMs };
}

(async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: process.env.TEST_BROWSER_CHANNEL || 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const big = await runCase(ctx, 12345, 20, undefined, true);
  const ctx1280 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const ref = await runCase(ctx1280, 42, 1, { wood: 5, stone: 1, gold: 4 });
  console.log(`temps d'ouverture : graine 12345 ×20 ${(big.openMs / 1000).toFixed(1)} s ; graine 42 ×1 ${(ref.openMs / 1000).toFixed(1)} s`);
  await browser.close();
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
