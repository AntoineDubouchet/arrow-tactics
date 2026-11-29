// Tests de l'EDITEUR (2026-11-03) : generation procedurale (vrai generateur de la Survie, meme graine = meme carte,
// graine differente = autre carte), panneau d'informations, vue globale (toute la carte, deux tailles d'ecran),
// edition (camp supprime + annuler, gisement d'or supprime, tas ajoute), sauvegarde (etat concret, metadonnees),
// rechargement, « Tester le scénario », generations successives sans residus, historique remis a zero, carte vierge.
// Usage : npm run test:game (ou VITE_BASE=http://localhost:5174/ node tests/game/editeur-procedural.cjs)
const { chromium } = require('playwright');
const fs = require('fs');
// ATTENTE ADAPTEE le 2026-11-27 (integration G84) : camp de depart de l'editeur compare au camp standard (portes a
// l'apotheme, gisements et bosquet derives) et au generateur sans option de monde.
// Ce script garde son contrat sur le monde d'avant (camp standard), demande par `monde=` ; le monde de reference
// d'une partie ordinaire est couvert par construction-jeu, depart-jeu, depart-sans-heros-jeu et placement-jeu.
process.env.TEST_QUERY_EXTRA = [process.env.TEST_QUERY_EXTRA, 'monde='].filter(Boolean).join('&');
const { OUT, BASE } = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1000) : ''}`); };
(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  // Integration G84 (2026-11-27) : tampon des ressources agrandi (voir lib.cjs, openPage) : ce script ouvre sa propre page.
  await page.addInitScript(() => { try { performance.setResourceTimingBufferSize(4000); } catch { /* sans effet */ } });
  // ATTENTE ADAPTEE le 2026-11-27 (integration G84) : delai des actions porte a 120 s. Dans le monde d'avant, le premier
  // affichage d'une carte generee puis celui du plateau de « Tester le scenario » compilent chacun une variante du
  // shader du sol, cache froid : la page reste bloquee 25 a 30 s, parfois plus (KNOWN_ISSUES.md KI-119).
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('dialog', (d) => d.accept());
  const wait = (ms) => page.waitForTimeout(ms);
  const ev = (fn, a) => page.evaluate(fn, a);
  // Carte de reference demandee explicitement (2026-11-18 : la page s'ouvre a ×20 sans parametre).
  // TEST_QUERY_EXTRA (voir lib.cjs) vaut aussi pour cette page, que le script ouvre lui-meme.
  await page.goto(BASE + '?worldArea=1' + (process.env.TEST_QUERY_EXTRA ? '&' + process.env.TEST_QUERY_EXTRA : ''));
  await page.getByRole('button', { name: 'Mode survie', exact: true }).waitFor({ timeout: 120000 });
  await ev(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const mod = (p) => import(urls.find((n) => n.includes(p)));
    const THREE = await import(urls.find((n) => /\/deps\/three\.js/.test(n)));
    window.THREE = THREE;
    const ob = THREE.Object3D.prototype.onBeforeRender;
    THREE.Object3D.prototype.onBeforeRender = function (r, sc, c, ...rest) { if (this.isScene && c) { window.__cam = c; window.__scene = sc; } return ob.call(this, r, sc, c, ...rest); };
    for (const u of urls.filter((n) => n.includes('/src/sim/world.ts'))) { const W = (await import(u)).World; const os = W.prototype.step; if (!os.__p) { W.prototype.step = function (dt) { window.__world = this; return os.call(this, dt); }; W.prototype.step.__p = true; } }
    for (const u of urls.filter((n) => n.includes('/src/editor/editorState.ts'))) {
      const ES = (await import(u)).EditorState;
      for (const m of ['hasCellAt', 'objectsSnapshot', 'canPlaceBuildingAt', 'isWaterCell', 'heightField']) { const o = ES.prototype[m]; if (!o.__p) { ES.prototype[m] = function (...a) { window.__ed = this; return o.apply(this, a); }; ES.prototype[m].__p = true; } }
    }
    window.__gen = await mod('/src/config/maps/proceduralSurvival.ts');
    window.__toScreen = (x, z, y = 0) => { const v = new THREE.Vector3(x, y, z).project(window.__cam); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; };
  });
  const save = async (name) => { const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Enregistrer' }).click()]); const f = OUT + name; await d.saveAs(f); return JSON.parse(fs.readFileSync(f, 'utf8')); };
  // ATTENTE ADAPTEE le 2026-11-27 (integration G84) : delai du clic porte a 120 s. Le premier « Generer » d'un monde
  // d'avant (monde=) compile une variante du shader du sol, cache froid : la page reste bloquee 25 a 30 s (KI-119).
  const generate = async (seed) => { await page.locator('.editor-seed-input').fill(String(seed)); await page.getByRole('button', { name: 'Générer', exact: true }).click({ timeout: 120000 }); await wait(2500); await ev(() => window.__ed?.hasCellAt(0, 0)); };
  const info = () => ev(() => { const el = document.querySelector('.editor-generation-info'); return el && !el.hidden ? el.innerText : null; });
  const state = () => ev(() => { const e = window.__ed; return { cells: e.cells.length, obstacles: e.obstacles.length, features: e.features.length, camps: e.features.filter((f) => f.kind === 'camp').length, piles: e.features.filter((f) => f.kind === 'pile').length, barrels: e.features.filter((f) => f.kind === 'destructible').length, markers: window.__scene.getObjectByName('editor-features')?.children.filter((c) => c.userData.featureId !== undefined).length ?? -1 }; });
  // Contenu concret d'une MapDef (comparaison de cartes).
  // Normalisee : ordre des cases de relief / sol, flottants a 1e-9 (le reste tel quel).
  const byCell = (a) => [...(a ?? [])].sort((p, q) => p.x - q.x || p.z - q.z);
  const concrete = (m) => JSON.stringify({ cells: byCell(m.cells), obstacles: m.obstacles, elevationCells: byCell(m.elevationCells), surfaceCells: byCell(m.surfaceCells), resourcePiles: m.resourcePiles, camps: m.camps, destructibles: m.destructibles, territory: byCell(m.territory), ballista: m.ballista }, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e9) / 1e9 : v));

  await page.getByRole('button', { name: 'Éditeur de maps' }).click(); await wait(2500);
  await page.getByRole('button', { name: 'Nouvelle carte' }).click(); await wait(900);
  const blank = { ...(await state()), info: await info() };

  // 1. Generation : vrai generateur, meme graine = meme carte, graine differente = autre carte.
  await generate(12345);
  const s1 = await state();
  const info1 = await info();
  const m1 = await save('gen-12345-a.json');
  const ref = await ev(() => window.__gen.generateSurvivalMap(12345));
  await generate(12345);
  const m1b = await save('gen-12345-b.json');
  await generate(777);
  const m2 = await save('gen-777.json');
  // ATTENTE ADAPTEE le 2026-11-23 (G69, petits tas retires) : la carte generee n'a plus de tas (ni dans l'editeur, ni dans la carte).
  check('generer graine 12345 : carte = vrai generateur de la Survie (cases, decors, relief, sols, camps, barils, territoire, Baliste), aucun petit tas ; regeneree : identique ; graine 777 : differente',
    concrete(m1) === concrete(ref) && concrete(m1b) === concrete(m1) && concrete(m2) !== concrete(m1) && m1.generator?.seed === 12345 && m1.survivalRules === 'hero-rts' && s1.camps === ref.camps.length && s1.piles === 0 && ref.resourcePiles === undefined && m1.resourcePiles === undefined && s1.barrels === (ref.destructibles ?? []).length,
    { s1, ref: { obstacles: ref.obstacles.length, camps: ref.camps.length, piles: (ref.resourcePiles ?? []).length, barrels: (ref.destructibles ?? []).length } });
  // 2026-11-18 (G56) : 10 gisements de pierre au palier moyen (26 avant), 6 d'or et l'or proche.
  // ATTENTE ADAPTEE le 2026-11-24 (G71, petits gisements) : le panneau precise combien de gisements sont petits (memes totaux : 10 et 7).
  // ATTENTE ADAPTEE le 2026-11-24 (G83, nouvelle eau) : les gisements tires sont places apres l'eau, donc ailleurs ; le
  // hachage de leur position designe maintenant 3 petits gisements de pierre et aucun d'or (avant : 1 et 2). Memes totaux.
  check('panneau d informations : graine, arbres, gisements pierre / or (dont petits), camps, relief', /Graine 12345/.test(info1 ?? '') && /Arbres \d+ · gisements : pierre 10 \(dont 3 petits\), or 7 · /.test(info1 ?? '') && /Camps \d+ \(petits \d+, grands \d+\)/.test(info1 ?? '') && /Relief/.test(info1 ?? ''), info1);
  check('aucun etat de partie dans la carte (ni Heros, ni unites, ni vague, ni minuteur) : seulement le monde ; la Baliste n y est qu une position', m1.playerUnits.length === 0 && m1.enemyUnits.length === 0 && !('hero' in m1) && !('waves' in m1) && !('timers' in m1) && m1.ballista?.x === 0.5, Object.keys(m1));

  // 1 bis. Gisements et bosquet garantis du camp de depart (2026-11-05) : visibles dans l'apercu (2 rochers et >= 6
  // arbres derives), suivent le Depart quand il est deplace, jamais dans la carte enregistree (aucun doublon).
  const depots = () => ev(() => { const g = window.__scene.getObjectByName('editor-features'); const out = []; const trees = []; g?.traverse((o) => { if (o.userData?.startDeposit) out.push({ r: o.userData.startDeposit, x: +o.position.x.toFixed(1), z: +o.position.z.toFixed(1) }); if (o.userData?.startTree) trees.push({ x: +o.position.x.toFixed(1), z: +o.position.z.toFixed(1) }); }); const L = window.__ed.startingBaseLayout; return { apercu: out.sort((a, b) => a.r < b.r ? -1 : 1), layout: L?.deposits.map((d) => ({ r: d.resource, x: d.x, z: d.z })).sort((a, b) => a.r < b.r ? -1 : 1), arbres: trees.sort((a, b) => a.x - b.x || a.z - b.z), arbresLayout: L?.trees.map((t) => ({ x: t.x, z: t.z })).sort((a, b) => a.x - b.x || a.z - b.z), ballista: window.__ed.ballista }; });
  const d0 = await depots();
  // 4 portes du camp de depart (G48) : visibles dans l'apercu, autour du Depart.
  const gatePreview = () => ev(() => { const g = window.__scene.getObjectByName('editor-features'); const out = []; const v = new window.THREE.Vector3(); g?.traverse((o) => { if (o.name === 'palisade_door_left') { o.getWorldPosition(v); out.push({ x: +v.x.toFixed(2), z: +v.z.toFixed(2) }); } }); const b = window.__ed.ballista; return { n: out.length, dist: out.map((p) => +Math.hypot(p.x - b.x, p.z - b.z).toFixed(1)), pts: out }; });
  const gates0 = await gatePreview();
  const moveIssues = await ev(() => { const b = window.__ed.ballista; return [3, 2, 1, -1, -2, -3].map((dx) => [dx, window.__ed.startPlacementIssue(b.x + dx, b.z)]); });
  const moved = await ev(() => { const b = window.__ed.ballista; for (const dx of [3, 2, 1, -1, -2, -3]) if (window.__ed.moveBallista(b.x + dx, b.z)) return dx; return 0; });
  // Deplacement par l'API : Echap rafraichit les objets de l'editeur (comme un clic).
  await page.keyboard.press('Escape'); await wait(600);
  const d1 = await depots();
  const gates1 = await gatePreview();
  // Rotation du Depart : les 4 portes restent sur les axes, le camp tourne, aucun doublon.
  const rot0 = await ev(() => window.__ed.startingBase?.rotation ?? 0);
  const buildingsAt = () => ev(() => { const L = window.__ed.startingBaseLayout; return { gates: L.walls.filter((w) => w.gates).length, walls: L.walls.length, b: L.buildings.map((q) => [q.x, q.z]) }; });
  const beforeRot = await buildingsAt();
  await ev((r) => { const e = window.__ed; e.setBallista(e.ballista, true, { preset: e.startingBase.preset, rotation: (r + 1) % 4 }); }, rot0); await page.keyboard.press('Escape'); await wait(600);
  const gatesR = await gatePreview();
  const afterRot = await buildingsAt();
  check('camp de depart dans l editeur : 4 portes visibles dans l apercu, a l apotheme du Depart ; elles suivent son deplacement et sa rotation, sans doublon', gates0.n === 4 && gates0.dist.every((d) => Math.abs(d - 14.5) < 1.6) && gates1.n === 4 && gates1.dist.every((d) => Math.abs(d - 14.5) < 1.6) && gatesR.n === 4 && gatesR.dist.every((d) => Math.abs(d - 14.5) < 1.6) && afterRot.gates === 4 && afterRot.walls === 20 && J(afterRot.b) !== J(beforeRot.b), { gates0, gates1, gatesR, beforeRot, afterRot });
  await page.screenshot({ path: OUT + 'editeur-4-portes.png' });
  await ev((r) => { const e = window.__ed; e.setBallista(e.ballista, true, { preset: e.startingBase.preset, rotation: r }); }, rot0); await page.keyboard.press('Escape'); await wait(300);
  const mSaved = await save('gen-12345-depart-deplace.json');
  // Retour par l'API (un deplacement par l'API n'entre pas dans l'historique, contrairement au clic).
  await ev((dx) => { const b = window.__ed.ballista; window.__ed.moveBallista(b.x - dx, b.z); }, moved); await page.keyboard.press('Escape'); await wait(400);
  const d2 = await depots();
  const campRocks = (m) => m.obstacles.filter((o) => o.kind === 'rock' && Math.hypot((o.cornerX ?? o.x) + 1 - m.ballista.x, (o.cornerZ ?? o.z) + 1 - m.ballista.z) < 15).length;
  const campTrees = (m) => m.obstacles.filter((o) => o.kind === 'tree' && Math.hypot((o.x ?? o.cornerX + 0.5) - m.ballista.x, (o.z ?? o.cornerZ + 0.5) - m.ballista.z) < 15).length;
  const NB_TREES = d0.arbresLayout?.length ?? 0;
  const treesFollow = (a, b, dx) => a.length === b.length && a.every((t, i) => Math.abs(t.x - (b[i].x + dx)) < 0.01 && Math.abs(t.z - b[i].z) < 0.01);
  check('camp de depart : 2 gisements derives (pierre, or) dans l apercu, aux positions du layout ; Depart deplace (1 a 3 cases) -> les 2 suivent ; enregistre sans aucun rocher dans l enceinte (derives, pas authored) ; Depart ramene -> les 2 reviennent',
    d0.apercu.length === 2 && J(d0.apercu) === J(d0.layout) && moved !== 0 && d1.apercu.length === 2 && d1.apercu.every((d, i) => Math.abs(d.x - (d0.apercu[i].x + moved)) < 0.01 && Math.abs(d.z - d0.apercu[i].z) < 0.01) && J(d1.apercu) === J(d1.layout) && campRocks(mSaved) === 0 && mSaved.ballista.x === d0.ballista.x + moved && J(d2.apercu) === J(d0.apercu) && campRocks(m1) === 0,
    { moved, moveIssues, d1: d1.apercu, d2: d2.apercu, saved: { rocks: campRocks(mSaved), ballista: mSaved.ballista } });
  check(`bosquet du camp de depart : ${NB_TREES} arbres derives (>= 6) dans l apercu, aux positions du layout ; Depart deplace -> ils suivent ; enregistre sans aucun arbre dans l enceinte (aucun doublon) ; Depart ramene -> ils reviennent`,
    NB_TREES >= 6 && J(d0.arbres) === J(d0.arbresLayout) && treesFollow(d1.arbres, d0.arbres, moved) && J(d1.arbres) === J(d1.arbresLayout) && campTrees(mSaved) === 0 && campTrees(m1) === 0 && J(d2.arbres) === J(d0.arbres),
    { n: NB_TREES, d0: d0.arbres, d1: d1.arbres, saved: campTrees(mSaved) });

  // 2. Generations successives : rien de la carte precedente ; historique remis a zero.
  await generate(12345);
  const sA = await state();
  await generate(777);
  const sB = await state();
  await page.keyboard.press('Control+z'); await wait(400);
  const sB2 = await state();
  check('generations successives : marqueurs = elements de la nouvelle carte (aucun residu) ; Ctrl+Z apres generation : rien (point de depart)', sB.markers === sB.features && sA.markers === sA.features && sB.obstacles === m2.obstacles.length && J(sB2) === J(sB), { sA, sB, sB2 });

  // 3. Vue globale : toute la carte dans l'ecran, a 1600 x 900 puis 1280 x 720 ; le zoom reste possible.
  await generate(12345);
  const fits = [];
  for (const [w, h] of [[1600, 900], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(500);
    await page.getByRole('button', { name: 'Vue globale' }).click(); await wait(600);
    const r = await ev(() => { const c = window.__ed.cells; let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity; for (const k of c) { minX = Math.min(minX, k.x); maxX = Math.max(maxX, k.x + 1); minZ = Math.min(minZ, k.z); maxZ = Math.max(maxZ, k.z + 1); } const pts = [[minX, minZ], [maxX, minZ], [minX, maxZ], [maxX, maxZ], [(minX + maxX) / 2, minZ], [(minX + maxX) / 2, maxZ], [minX, (minZ + maxZ) / 2], [maxX, (minZ + maxZ) / 2]].map(([x, z]) => window.__toScreen(x, z)); return { inside: pts.every((p) => p.x >= 0 && p.x <= innerWidth && p.y >= 0 && p.y <= innerHeight), pts: pts.map((p) => [Math.round(p.x), Math.round(p.y)]) }; });
    fits.push({ w, h, ...r });
    if (w === 1600) await page.screenshot({ path: OUT + 'editeur-vue-globale.png' });
  }
  await page.setViewportSize({ width: 1600, height: 900 }); await wait(400);
  const zoom0 = await ev(() => window.__cam.zoom ?? 0);
  await page.mouse.move(800, 450); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -400); await wait(80); } await wait(400);
  const zoomed = await ev(() => { const a = window.__toScreen(0, 0), b = window.__toScreen(10, 0); return Math.hypot(b.x - a.x, b.y - a.y); });
  await page.getByRole('button', { name: 'Vue globale' }).click(); await wait(500);
  const global = await ev(() => { const a = window.__toScreen(0, 0), b = window.__toScreen(10, 0); return Math.hypot(b.x - a.x, b.y - a.y); });
  check('vue globale : le disque entier tient dans l ecran (1600 x 900 et 1280 x 720) ; la molette rezoome ensuite', fits.every((f) => f.inside) && zoomed > global * 1.05, { fits: fits.map((f) => ({ w: f.w, inside: f.inside })), zoomed, global, zoom0 });

  // 4. Edition : camp supprime (clic sur son marqueur, Suppr) puis annule, supprime ; gisement d'or supprime ; tas ajoute.
  await generate(12345);
  const camp = await ev(() => { const f = window.__ed.features.find((f) => f.kind === 'camp'); return { id: f.id, x: f.camp.x, z: f.camp.z }; });
  await ev((c) => window.__ed.select(null), camp);
  // Camera rapprochee sur le camp (vue globale trop lointaine pour viser le mat).
  const before = await state();
  // Camera sur le camp (carte plus grande depuis G46) avant de cliquer son mat.
  await page.getByRole('button', { name: 'Vue globale' }).click(); await wait(400);
  // Milieu du mat (2,4 cases de haut ; 2026-11-18, G56 : le haut du mat, vise jusque-la, passait a cote sur le camp deplace).
  const mast = await ev((c) => window.__toScreen(c.x, c.z, 1.0), camp);
  await page.mouse.click(mast.x, mast.y); await wait(300);
  const picked = await ev(() => window.__ed.selection);
  await page.keyboard.press('Delete'); await wait(300);
  const afterDel = await state();
  await page.keyboard.press('Control+z'); await wait(300);
  const afterUndo = await state();
  await ev((c) => window.__ed.select({ kind: 'feature', id: c.id }), camp);
  await page.keyboard.press('Delete'); await wait(300);
  const gold = await ev(() => window.__ed.obstacles.find((o) => o.kind === 'rock' && o.ore === 'gold').id);
  await ev((id) => window.__ed.select({ kind: 'obstacle', id }), gold);
  await page.keyboard.press('Delete'); await wait(300);
  // ATTENTE ADAPTEE le 2026-11-23 (G69, petits tas retires) : le catalogue ne propose plus de tas ; un baril est pose a la place.
  const pileCards = await page.locator('.editor-asset-card', { hasText: /^Tas de (bois|pierre)/ }).count();
  await page.locator('.editor-asset-card', { hasText: /^Baril$/ }).first().click(); await wait(200);
  const spot = await ev(() => { const e = window.__ed; for (let r = 3; r < 9; r++) for (let x = -r; x <= r; x++) { const z = r; if (e.hasCellAt(x, z) && !e.isWaterCell(x, z) && !e.features.some((f) => Math.floor((f.pile ?? f.destructible ?? f.camp).x) === x && Math.floor((f.pile ?? f.destructible ?? f.camp).z) === z)) return { x: x + 0.5, z: z + 0.5 }; } return null; });
  await page.getByRole('button', { name: 'Vue globale' }).click(); await wait(400);
  const ps = await ev((s) => window.__toScreen(s.x, s.z), spot);
  await page.mouse.click(ps.x, ps.y); await wait(300);
  await page.keyboard.press('Escape'); await wait(200);
  const edited = await state();
  check('edition : clic sur le marqueur d un camp -> selection, Suppr -> camp retire, Ctrl+Z -> revenu ; gisement d or supprime ; baril pose (outil « Survie ») ; plus aucun « Tas de bois / pierre » dans le catalogue',
    picked?.kind === 'feature' && afterDel.camps === before.camps - 1 && afterUndo.camps === before.camps && edited.camps === before.camps - 1 && edited.obstacles === before.obstacles - 1 && edited.barrels === before.barrels + 1 && edited.piles === 0 && pileCards === 0, { picked, before, afterDel, afterUndo, edited, pileCards });

  // 5. Sauvegarde, rechargement.
  const sv = await save('gen-12345-edite.json');
  const goldLeft = sv.obstacles.filter((o) => o.kind === 'rock' && o.ore === 'gold').length;
  check('sauvegarde : MapDef ordinaire avec l etat concret (camps -1, or -1 sur 7, baril +1, aucun tas), graine en metadonnee, regles Hero RTS', sv.camps.length === ref.camps.length - 1 && goldLeft === 6 && sv.resourcePiles === undefined && sv.generator?.seed === 12345 && sv.survivalRules === 'hero-rts' && (sv.destructibles ?? []).length === (ref.destructibles ?? []).length + 1, { camps: sv.camps.length, goldLeft, barils: (sv.destructibles ?? []).length });
  await page.getByRole('button', { name: 'Nouvelle carte' }).click(); await wait(800);
  const blank2 = { ...(await state()), info: await info() };
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Charger une carte' }).click()]);
  await chooser.setFiles(OUT + 'gen-12345-edite.json'); await wait(2000);
  const reloaded = await state();
  const reSaved = await save('gen-12345-recharge.json');
  check('carte vierge toujours disponible (aucun element, aucun panneau) ; rechargement : memes elements, meme carte reenregistree', blank2.features === 0 && /Départ Survie absent/.test(blank2.info ?? '') && blank.features === 0 && reloaded.camps === sv.camps.length && reloaded.barrels === (sv.destructibles ?? []).length && concrete(reSaved) === concrete(sv), { blank2, reloaded });

  // 6. Tester le scenario : meme pipeline (camps, barils en jeu).
  // ATTENTE ADAPTEE le 2026-11-23 (G69, petits tas retires) : la carte testee est une ANCIENNE carte : deux petits tas (bois, pierre) y sont
  // ajoutes ; elle doit se charger normalement, ses tas ignores, tout le reste present.
  fs.writeFileSync(OUT + 'gen-12345-test.json', JSON.stringify({ ...sv, resourcePiles: [{ x: 6.5, z: 6.5, resource: 'wood', amount: 5 }, { x: 7.5, z: 6.5, resource: 'stone', amount: 4 }], playerUnits: [{ unitId: 'fantassin', x: 3.5, z: 2.5 }], enemyUnits: [{ unitId: 'maraudeur', x: 30.5, z: 30.5 }] }));
  const [c2] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Charger une carte' }).click()]);
  await c2.setFiles(OUT + 'gen-12345-test.json'); await wait(2000);
  const oldMap = await state();
  await page.getByRole('button', { name: 'Tester le scénario' }).click(); await wait(400);
  await ev(() => { for (const e of window.__world.entities) if (!e.isBuilding) { e.stats.maxHp = 1e6; e.hp = 1e6; e.stats.moveSpeed = 0; e.stats.damage = 0; } }); await wait(1500);
  const inTest = await ev(() => { const w = window.__world; const b = w.entities.find((e) => e.unitId === 'townhall' && e.team === 'player'); const inCamp = (n) => Math.hypot(n.x - b.x, n.z - b.z) < 15; return { camps: w.camps.length, piles: (w.resourcePiles ?? []).length, barrels: w.entities.filter((e) => e.destructible).length, gold: [...w.resourceNodes.values()].filter((n) => n.resource === 'gold').length, campSources: [...w.resourceNodes.values()].filter(inCamp).map((n) => n.resource).sort(), ticks: w.tick, heroes: w.entities.filter((e) => e.hero && e.team === 'player').length, units: w.entities.filter((e) => e.alive && e.team === 'player' && !e.isBuilding).map((e) => e.unitId).sort() }; });
  await page.screenshot({ path: OUT + 'editeur-test-scenario.png' });
  // Recale le 2026-11-18 (KI-80) sur G53 (2026-11-08, regle validee) : les portes du camp de depart sont posees FERMEES
  // en mode automatique (ni ouvertes ni verrouillees), comme en run (depart-jeu) ; avant G53 elles etaient posees ouvertes.
  const testGates = await ev(() => window.__world.entities.filter((e) => e.alive && e.wall?.door).map((e) => [e.wall.door.open, e.wall.door.locked]));
  check('« Tester le scénario » : les memes 4 portes, posees fermees en mode automatique (G53) ; carte enregistree sans mur ajoute (aucun doublon au rechargement)', J(testGates) === J([[false, false], [false, false], [false, false], [false, false]]) && (sv.walls ?? []).length === 0, { testGates, walls: (sv.walls ?? []).length });
  // ATTENTE ADAPTEE le 2026-11-22 (G64) : le camp de depart derive aussi ses 6 buissons de baies garantis, comme en run.
  check('ancienne carte avec deux petits tas : chargee dans l editeur, tas ignores (aucun element « tas »), camps et barils tous presents', oldMap.piles === 0 && oldMap.camps === sv.camps.length && oldMap.barrels === (sv.destructibles ?? []).length, oldMap);
  check(`« Tester le scénario » sur l ancienne carte (generee, modifiee, deux tas ajoutes) : aucun tas en jeu ; camps, barils et gisements (6 d or de la carte dont l or proche garanti + 1 du camp de depart, 2026-11-05) en jeu ; meme bosquet que la run (${NB_TREES} arbres + pierre + or dans l enceinte) et memes 6 buissons de baies garantis (G64)`, inTest.camps === sv.camps.length && inTest.piles === 0 && (() => { const exp = sv.camps.reduce((n, c) => n + (c.kind === 'raiders_large' ? 3 : 2), 0) + (sv.destructibles ?? []).length; return inTest.barrels <= exp && inTest.barrels >= exp - 1; })() && inTest.gold === 7 && J(inTest.campSources) === J([...Array(6).fill('food'), 'gold', 'stone', ...Array(NB_TREES).fill('wood')]) && inTest.ticks > 0, inTest);

  // 2026-11-21 (G63) : la Survie commence sans Heros, l'apercu aussi ; « Tester le scenario » garde son fonctionnement : son
  // Heros d'essai automatique (distinct de l'apercu), l'unite placee dans la carte et les Villageois du camp.
  check('« Tester le scénario » inchange par G63 : son Heros d essai automatique, le fantassin de la carte et les 2 Villageois du camp', inTest.heroes === 1 && J(inTest.units) === J(['fantassin', 'hero', 'villageois', 'villageois']), { heroes: inTest.heroes, units: inTest.units });

  if (errors.length) { failures++; console.log('ERREURS', errors.join(' / ').slice(0, 1500)); }
  console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
