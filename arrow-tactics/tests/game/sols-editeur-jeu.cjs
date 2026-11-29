// Matieres de sol dans l'editeur (2026-11-24, G82 ; G83 : 22 matieres en quatre familles, eau et gue) : la gamme G80
// (18 sols), l'herbe G79 et ses trois declinaisons M1 a M3 dans l'outil Surface, en quatre sections (Herbes, Herbes
// terreuses, Herbes sableuses et sables, Motif G79 et declinaisons), vignette de LEUR texture. Carte de controle
// construite avec les vrais outils : Depart Survie, 22 blocs de 4 x 4 cases (l'herbe par defaut en reference en tete de
// chaque rangee), un bloc d'eau et un bloc de gue, deux chemins de terre battue qui les traversent. Enregistrer
// (telechargement), recharger depuis le fichier, « Tester le scénario » : a chaque etape, chaque matiere est dessinee
// avec SA texture, l'eau et le gue avec le shader de l'eau ; minimap : classe de sol de chaque matiere. Carte
// enregistree : tests/game/out/controle-sols.json (copie de reference : tests/maps/controle-sols.json).
// Usage : npm run test:game (ou VITE_BASE=http://localhost:5191/ node tests/game/sols-editeur-jeu.cjs)
const { chromium } = require('playwright');
const fs = require('fs');
const { OUT, BASE } = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1200) : ''}`); };

// Disposition : quatre rangees (herbes, herbes terreuses, sables, motif G79 + eau et gue) de 7 blocs de 4 x 4 ; premier
// bloc de chaque rangee : herbe par defaut (non peinte), reference. Origine du bloc (col, row) : (-8 + 4 col ; -6 + 4 row).
const ROWS = [
  [null, 'sol-h1-vert-frais', 'sol-h2-vert-prairie', 'sol-h3-vert-profond', 'sol-h4-vert-olive', 'sol-h5-vert-sec', 'sol-h6-vert-pale'],
  [null, 'sol-t1-herbe-terre-brune', 'sol-t2-herbe-terre-chaude', 'sol-t3-melange-terre-brune', 'sol-t4-melange-terre-chaude', 'sol-t5-terre-brune', 'sol-t6-terre-chaude'],
  [null, 'sol-s1-herbe-sable-beige', 'sol-s2-herbe-sable-dore', 'sol-s3-clairsemee-sable-beige', 'sol-s4-clairsemee-sable-dore', 'sol-s5-sable-beige', 'sol-s6-sable-dore'],
  [null, 'sol-g79-herbe-mousse', 'sol-m1-prairie-verdoyante', 'sol-m2-prairie-naturelle', 'sol-m3-prairie-seche', 'eau', 'eau-gue'],
];
const LIQUID = new Set(['eau', 'eau-gue']);
const LIQUID_LABEL = { eau: 'Eau', 'eau-gue': 'Gué' };
// Chemins (terre battue, cases) : colonne x = 9 de z = -6 a 9 ; rangee z = 3 de x = -8 a 19.
const PATH = [...Array.from({ length: 16 }, (_, k) => [9, -6 + k]), ...Array.from({ length: 28 }, (_, k) => [-8 + k, 3]).filter(([x]) => x !== 9)];
const START = { x: -26, z: 0 };

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  // Integration G84 (2026-11-27) : tampon des ressources agrandi (voir lib.cjs, openPage) : ce script ouvre sa propre page.
  await page.addInitScript(() => { try { performance.setResourceTimingBufferSize(4000); } catch { /* sans effet */ } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  const wait = (ms) => page.waitForTimeout(ms);
  const ev = (fn, a) => page.evaluate(fn, a);
  const hooks = () => ev(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const THREE = await import(urls.find((n) => /\/deps\/three\.js/.test(n)));
    window.THREE = THREE;
    const ob = THREE.Object3D.prototype.onBeforeRender;
    THREE.Object3D.prototype.onBeforeRender = function (r, sc, c, ...rest) { if (this.isScene && c) { window.__cam = c; window.__scene = sc; } return ob.call(this, r, sc, c, ...rest); };
    for (const u of urls.filter((n) => n.includes('/src/sim/world.ts'))) { const W = (await import(u)).World; const os = W.prototype.step; W.prototype.step = function (dt) { window.__world = this; return os.call(this, dt); }; }
    for (const u of urls.filter((n) => n.includes('/src/render/renderer.ts'))) { const R = (await import(u)).Renderer; const rr = R.prototype.render; R.prototype.render = function (...a) { window.__R = this; return rr.apply(this, a); }; }
    for (const u of urls.filter((n) => n.includes('/src/editor/editorState.ts'))) {
      const ES = (await import(u)).EditorState;
      for (const m of ['hasCellAt', 'objectsSnapshot', 'heightField']) { const o = ES.prototype[m]; ES.prototype[m] = function (...a) { window.__ed = this; return o.apply(this, a); }; }
    }
    window.__minimap = await import(urls.find((n) => n.includes('/src/ui/minimap.ts')));
    window.__toScreen = (x, z, y = 0) => { const v = new THREE.Vector3(x, y, z).project(window.__cam); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; };
    // Matieres dessinees dans la scene : identifiant -> fichiers de texture de leurs materiaux ; `__water` : meshes de
    // l'eau (shader de l'eau, G83) visibles.
    window.__drawn = () => {
      const out = {};
      let water = 0;
      window.__scene.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (m?.userData?.water) water++;
          const id = m?.userData?.groundMatiere;
          if (!id) continue;
          const src = m.map?.image?.src ?? m.map?.source?.data?.src ?? '';
          (out[id] ??= new Set()).add(src.split('/').slice(-2).join('/'));
        }
      });
      return { ...Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v]])), __water: water };
    };
  });
  const save = async (name) => { const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Enregistrer' }).click()]); const f = OUT + name; await d.saveAs(f); return JSON.parse(fs.readFileSync(f, 'utf8')); };
  const clickWorld = async (x, z) => { const p = await ev(([a, b]) => window.__toScreen(a, b), [x, z]); await page.mouse.click(p.x, p.y); await wait(60); };

  await page.goto(BASE);
  await page.getByRole('button', { name: 'Mode survie', exact: true }).waitFor({ timeout: 120000 });
  await hooks();
  const catalogue = await ev(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const G = await import(urls.find((n) => n.includes('/src/config/groundSurfaces.ts')));
    return G.GROUND_TEXTURES.filter((t) => 'matiere' in t).map((t) => ({ id: t.id, short: t.short, file: `${t.dir}/${t.file}`, category: t.category }));
  });
  const byId = Object.fromEntries(catalogue.map((t) => [t.id, t]));
  await page.getByRole('button', { name: 'Éditeur de maps' }).click(); await wait(2500);
  await page.getByRole('button', { name: 'Nouvelle carte' }).click(); await wait(1200);

  // 1. Outil Surface : quatre sections, 22 vignettes issues de leur propre texture.
  const panel = await ev(() => {
    const heads = [...document.querySelectorAll('*')].filter((el) => el.children.length === 0 && /^(Herbes|Herbes terreuses|Herbes sableuses et sables|Motif G79 et déclinaisons)$/.test(el.textContent.trim()));
    const sections = heads.map((h) => {
      let grid = h.nextElementSibling ?? h.parentElement?.nextElementSibling;
      while (grid && !grid.classList.contains('editor-surface-grid')) grid = grid.nextElementSibling;
      return { label: h.textContent.trim(), items: grid ? [...grid.querySelectorAll('.editor-surface-swatch')].map((b) => ({ text: b.textContent.trim(), bg: (b.querySelector('.editor-surface-thumb')?.style.backgroundImage ?? '').slice(0, 40) })) : [] };
    });
    return sections;
  });
  await wait(1500);
  const thumbs = await ev(() => [...document.querySelectorAll('.editor-matiere-card')].map((b) => ({ text: b.textContent.trim(), bg: b.querySelector('.editor-surface-thumb')?.style.backgroundImage ?? '' })));
  const matThumbs = catalogue.map((t) => thumbs.find((b) => b.text === t.short));
  const distinct = new Set(matThumbs.map((b) => b?.bg)).size;
  check('outil Surface : sections Herbes (6), Herbes terreuses (6), Herbes sableuses et sables (6), Motif G79 et déclinaisons (4), dans cet ordre', J(panel.map((s) => [s.label, s.items.length])) === J([['Herbes', 6], ['Herbes terreuses', 6], ['Herbes sableuses et sables', 6], ['Motif G79 et déclinaisons', 4]]), panel.map((s) => [s.label, s.items.map((i) => i.text)]));
  check('vignettes : une carte par matiere (22 vignettes chargees, toutes differentes)', matThumbs.every((b) => b && /^url\("data:image\/png/.test(b.bg)) && distinct === 22, { distinct, manquantes: catalogue.filter((t, i) => !matThumbs[i]).map((t) => t.short) });
  // Apercu agrandi au survol d'une carte (G83).
  await page.locator('.editor-matiere-card', { hasText: 'M1 Prairie verdoyante' }).hover(); await wait(700);
  const preview = await ev(() => { const p = document.querySelector('.editor-surface-preview'); return p && !p.hidden ? { text: p.textContent, img: (p.querySelector('.editor-surface-preview-img')?.style.backgroundImage ?? '').slice(0, 30) } : null; });
  check('apercu agrandi au survol : nom, famille et identifiant de la matiere, image du motif', !!preview && /Prairie verdoyante/.test(preview.text) && /sol-m1-prairie-verdoyante/.test(preview.text) && /^url\("data:image\/png/.test(preview.img), preview);
  await page.mouse.move(800, 450);

  // 2. Carte de controle : Depart Survie, blocs, chemins.
  await page.getByRole('button', { name: 'Départ Survie', exact: true }).click(); await wait(300);
  await clickWorld(START.x, START.z); await wait(1500);
  const surfaceSize = (n) => page.locator('xpath=//button[normalize-space()="Peindre la surface"]/following::div[contains(@class,"editor-segmented")][1]//button[normalize-space()="' + n + '"]').click();
  await surfaceSize('4');
  for (let row = 0; row < ROWS.length; row++) {
    for (let col = 0; col < ROWS[row].length; col++) {
      const id = ROWS[row][col];
      if (!id) continue;
      const label = LIQUID.has(id) ? LIQUID_LABEL[id] : byId[id].short;
      await page.locator('.editor-surface-swatch', { hasText: new RegExp(`^${label}$`) }).first().click(); await wait(80);
      await clickWorld(-8 + 4 * col + 2, -6 + 4 * row + 2);
    }
  }
  await page.getByRole('button', { name: 'Terre battue', exact: true }).click();
  await surfaceSize('1');
  for (const [x, z] of PATH) await clickWorld(x + 0.5, z + 0.5);
  await wait(2500);
  const drawnEditor = await ev(() => window.__drawn());
  await page.screenshot({ path: OUT + 'controle-sols-editeur-global.png' });
  // Expected : cellules peintes (bloc moins les cases de chemin).
  const pathKeys = new Set(PATH.map(([x, z]) => `${x},${z}`));
  const expected = {};
  ROWS.forEach((r, row) => r.forEach((id, col) => { if (!id) return; for (let dz = 0; dz < 4; dz++) for (let dx = 0; dx < 4; dx++) { const x = -8 + 4 * col + dx, z = -6 + 4 * row + dz; if (!pathKeys.has(`${x},${z}`)) (expected[id] ??= []).push(`${x},${z}`); } }));
  const editorOk = catalogue.every((t) => J(drawnEditor[t.id]) === J([t.file]));
  const matCount = Object.keys(drawnEditor).filter((k) => k !== '__water').length;
  check('editeur : chaque matiere peinte est dessinee avec SA texture (22 materiaux), l\'eau et le gue avec le shader de l\'eau', editorOk && matCount === 22 && drawnEditor.__water > 0, drawnEditor);

  // 3. Enregistrer.
  const saved = await save('controle-sols.json');
  const savedBy = {};
  for (const c of saved.surfaceCells ?? []) (savedBy[c.surface] ??= []).push(`${c.x},${c.z}`);
  const cellsOk = [...catalogue.map((t) => t.id), 'eau', 'eau-gue'].every((id) => J([...(savedBy[id] ?? [])].sort()) === J([...(expected[id] ?? [])].sort()));
  check('enregistrer : les 22 matieres, l\'eau et le gue dans surfaceCells, aux bonnes cases (chemins exceptes), identifiants stables', cellsOk && (savedBy['terre-battue'] ?? []).length === PATH.length, { counts: Object.fromEntries(Object.entries(savedBy).map(([k, v]) => [k, v.length])) });

  // 4. Rouvrir : page rechargee, « Charger une carte ».
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Mode survie', exact: true }).waitFor({ timeout: 120000 });
  await hooks();
  await page.getByRole('button', { name: 'Éditeur de maps' }).click(); await wait(2500);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Charger une carte' }).click()]);
  await chooser.setFiles(OUT + 'controle-sols.json'); await wait(3000);
  const drawnReloaded = await ev(() => window.__drawn());
  const resaved = await save('controle-sols-rouverte.json');
  const norm = (m) => J([...(m.surfaceCells ?? [])].sort((p, q) => p.x - q.x || p.z - q.z));
  check('rouvrir : memes surfaces a l identique (carte reenregistree egale) et meme dessin (22 matieres, leurs textures ; eau et gue)', norm(resaved) === norm(saved) && catalogue.every((t) => J(drawnReloaded[t.id]) === J([t.file])) && drawnReloaded.__water > 0, { diff: norm(resaved) === norm(saved) });
  // Vue rapprochee des blocs dans l'editeur.
  await ev(() => { const s = window.__R?.getViewState?.(); if (s) window.__R.setViewState({ ...s, targetX: 6, targetZ: 2, viewHeight: 24 }); });
  await wait(1500);
  await page.screenshot({ path: OUT + 'controle-sols-editeur.png' });

  // 5. Minimap : classe de sol de chaque matiere (herbe, terre dominante, sable) ; chemins en terre ; eau et gue.
  const mini = await ev((m) => { const T = window.__minimap.buildMinimapTerrain(m); const at = (x, z) => T.ground[(z - T.minZ) * T.width + (x - T.minX)]; return { at: Object.fromEntries(m.surfaceCells.map((c) => [c.surface, at(c.x, c.z)])), defaut: at(-8, 0) }; }, saved);
  const expectClass = (t) => (/^sol-t[56]/.test(t.id) ? 1 : /^sol-s[3-6]/.test(t.id) ? 2 : 0);
  check('minimap : herbes, motif G79, terres herbeuses et sables sur fond herbeux en herbe ; terres dominantes en terre ; sables clairseme et dominant en sable ; chemins en terre ; eau et gue distincts', catalogue.every((t) => mini.at[t.id] === expectClass(t)) && mini.at['terre-battue'] === 1 && mini.defaut === 0 && mini.at.eau === 6 && mini.at['eau-gue'] === 7, mini);

  // 6. Tester le scenario.
  await page.getByRole('button', { name: 'Tester le scénario' }).click(); await wait(4000);
  const inTest = await ev(() => ({ tick: window.__world?.tick ?? 0, drawn: window.__drawn() }));
  check('« Tester le scénario » : partie lancee, chaque matiere dessinee avec SA texture, eau et gue avec le shader de l\'eau', inTest.tick > 0 && catalogue.every((t) => J(inTest.drawn[t.id]) === J([t.file])) && inTest.drawn.__water > 0, inTest);
  await ev(() => { const s = window.__R.getViewState(); window.__R.setViewState({ ...s, targetX: 6, targetZ: 2, viewHeight: 24 }); });
  await wait(2000);
  await page.screenshot({ path: OUT + 'controle-sols-test-scenario.png' });

  if (errors.length) { failures++; console.log('ERREURS', errors.join(' / ').slice(0, 1500)); }
  console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
