// Test EN JEU des couts fixes du rendu (2026-11-21, KI-88, G61 etape 1), graine 12345 a la taille de reference.
// Contrats (sans pixel), qui protegent deux corrections de performance invisibles a l'ecran :
//  1. etat des lumieres : toute lumiere de la scene est aussi sur la couche des reperes
//     (fogOfWar.shareLightWithOverlays) ; sur 30 images, la version d'etat des lumieres retenue par three.js
//     pour des materiaux eclaires visibles ne change pas (avant : nouvelle version a chaque image, donc
//     programme de chaque materiau eclaire reevalue) ; aucun nouveau programme ;
//  2. carte d'ombre : dessinee une seule fois par image (la passe des reperes ne la recalcule pas) ;
//  3. matrices : une seule mise a jour de la scene par image (Renderer.render) ; sol et decors instancies
//     scelles (meshHelpers.sealStaticSubtree) jamais parcourus ; apres markStaticSubtreeDirty, le sol est
//     parcouru une fois puis plus ;
//  4. objets dynamiques : pendant que le Heros marche, la matrice monde de sa vue suit sa position a chaque
//     image et son squelette anime change de pose.
// Usage : npm run test:game (ou VITE_BASE=http://localhost:5174/ node tests/game/couts-rendu-jeu.cjs)
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 900) : ''}`); };

(async () => {
  const { browser, ctx } = await L.launch();
  const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345&worldArea=1', errors);
  // PREPARATION (2026-11-21, G63 : la partie commence sans Heros) : un Paladin cree pour la mesure des objets dynamiques (4).
  await L.addTestHero(p);
  await L.wait(p, 2500);
  await L.blur(p);

  // 1. Lumieres et etat des lumieres.
  const lights = await p.evaluate(async () => {
    const fog = await import('/src/render/fogOfWar.ts');
    const R = window.__R;
    const all = [];
    R.scene.traverse((o) => { if (o.isLight) all.push({ type: o.type, overlay: o.layers.isEnabled(fog.GAMEPLAY_OVERLAY_LAYER), main: o.layers.isEnabled(0) }); });
    // Materiaux eclaires visibles (Lambert, Standard, Phong, Toon) : version d'etat des lumieres sur 30 images.
    const lit = [];
    R.scene.traverseVisible((o) => { if (!o.isMesh || lit.length >= 6) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m && /Lambert|Standard|Phong|Toon/.test(m.type) && !lit.includes(m)) lit.push(m); });
    const props = R.renderer.properties;
    const versions = lit.map(() => new Set());
    const programs0 = R.renderer.info.programs.length;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      lit.forEach((m, k) => { const v = props.get(m).lightsStateVersion; if (v !== undefined) versions[k].add(v); });
    }
    return { total: all.length, horsReperes: all.filter((l) => !l.overlay).map((l) => l.type), horsScene: all.filter((l) => !l.main).length, materiaux: lit.map((m) => m.type), versions: versions.map((s) => s.size), programmes: [programs0, R.renderer.info.programs.length] };
  });
  check(`lumieres : les ${lights.total} lumieres de la scene sont aussi sur la couche des reperes (et toujours sur la couche principale)`, lights.total > 3 && lights.horsReperes.length === 0 && lights.horsScene === 0, lights);
  check(`etat des lumieres stable sur 30 images pour ${lights.materiaux.length} materiaux eclaires visibles (une seule version chacun) ; aucun nouveau programme`, lights.materiaux.length >= 2 && lights.versions.every((n) => n === 1) && lights.programmes[0] === lights.programmes[1], lights);

  // 2 et 3. Carte d'ombre, mises a jour des matrices, sous-arbres scelles.
  const passes = await p.evaluate(async () => {
    const helpers = await import('/src/render/meshHelpers.ts');
    const R = window.__R, g = R.renderer, scene = R.scene;
    let renders = 0, sceneUpdates = 0, shadowDraws = [], frameShadow = 0, terrainVisits = 0, decorVisits = 0;
    const origRender = R.render;
    R.render = function (...a) { renders++; if (renders > 1) shadowDraws.push(frameShadow); frameShadow = 0; return origRender.apply(this, a); };
    const origUpdate = scene.updateMatrixWorld;
    scene.updateMatrixWorld = function (...a) { sceneUpdates++; return origUpdate.apply(this, a); };
    const origShadow = g.shadowMap.render;
    g.shadowMap.render = function (...a) { const c0 = g.info.render.calls; const r = origShadow.apply(this, a); if (g.info.render.calls > c0) frameShadow++; return r; };
    // Sol : parent des morceaux (userData.terrainChunk) ; decors : groupe dont tous les enfants sont des InstancedMesh.
    let terrainGroup = null, decorGroup = null;
    scene.traverse((o) => { if (!terrainGroup && o.userData && o.userData.terrainChunk !== undefined) terrainGroup = o.parent; if (!decorGroup && o.isGroup && o.children.length > 20 && o.children.every((c) => c.isInstancedMesh)) decorGroup = o; });
    const chunk = terrainGroup.children[0], inst = decorGroup.children[0];
    const oc = chunk.updateMatrixWorld, oi = inst.updateMatrixWorld;
    chunk.updateMatrixWorld = function (...a) { terrainVisits++; return oc.apply(this, a); };
    inst.updateMatrixWorld = function (...a) { decorVisits++; return oi.apply(this, a); };
    for (let i = 0; i < 31; i++) await new Promise((r) => requestAnimationFrame(r));
    const before = { renders, sceneUpdates, terrainVisits, decorVisits };
    helpers.markStaticSubtreeDirty(terrainGroup);
    for (let i = 0; i < 10; i++) await new Promise((r) => requestAnimationFrame(r));
    const after = { renders: renders - before.renders, terrainVisits: terrainVisits - before.terrainVisits };
    R.render = origRender; scene.updateMatrixWorld = origUpdate; g.shadowMap.render = origShadow; chunk.updateMatrixWorld = oc; inst.updateMatrixWorld = oi;
    return { ...before, ombreParImage: [...new Set(shadowDraws)], apresMarque: after, morceauxSol: terrainGroup.children.length, paquetsDecors: decorGroup.children.length };
  });
  check(`une seule mise a jour des matrices de la scene par image (${passes.sceneUpdates} pour ${passes.renders} images)`, passes.renders >= 25 && passes.sceneUpdates === passes.renders, passes);
  check('carte d\'ombre dessinee exactement une fois par image (la passe des reperes ne la recalcule pas)', passes.ombreParImage.length === 1 && passes.ombreParImage[0] === 1, passes);
  check(`sol (${passes.morceauxSol} morceaux) et decors (${passes.paquetsDecors} paquets) scelles : aucun parcours en ${passes.renders} images ; sol signale modifie : parcouru une fois, puis plus`, passes.terrainVisits === 0 && passes.decorVisits === 0 && passes.apresMarque.terrainVisits === 1 && passes.apresMarque.renders >= 8, passes);

  // 4. Objets dynamiques : le Heros marche.
  await p.evaluate(() => { const w = window.__world; const h = w.entities.find((e) => e.hero && e.team === 'player'); w.issueCommand({ kind: 'move', entityIds: [h.id], x: h.x + 6, z: h.z + 4 }); });
  await L.wait(p, 400);
  const dyn = await p.evaluate(async () => {
    const R = window.__R, w = window.__world;
    const hero = w.entities.find((e) => e.hero && e.team === 'player');
    let view = null, best = Infinity;
    R.scene.traverse((o) => { if (!o.userData || !o.userData.riggedMixer) return; const d = Math.hypot(o.position.x - hero.x, o.position.z - hero.z); if (d < best) { best = d; view = o; } });
    let bone = null; view.traverse((o) => { if (!bone && o.isBone && o.parent && o.parent.isBone) bone = o; });
    let maxGap = 0, frames = 0, moved = 0;
    const poses = new Set();
    const x0 = view.position.x, z0 = view.position.z;
    const origRender = R.render;
    R.render = function (...a) { const r = origRender.apply(this, a); const e = view.matrixWorld.elements; maxGap = Math.max(maxGap, Math.hypot(e[12] - view.position.x, e[13] - view.position.y, e[14] - view.position.z)); poses.add(bone.matrixWorld.elements.map((v) => v.toFixed(4)).join(',')); frames++; return r; };
    for (let i = 0; i < 30; i++) await new Promise((r) => requestAnimationFrame(r));
    R.render = origRender;
    moved = Math.hypot(view.position.x - x0, view.position.z - z0);
    return { frames, maxGap, moved: +moved.toFixed(2), poses: poses.size };
  });
  check(`Heros en marche : sa vue suit sa position a chaque image (ecart maximal ${dyn.maxGap.toExponential(1)}), squelette anime (${dyn.poses} poses en ${dyn.frames} images)`, dyn.frames >= 25 && dyn.moved > 0.5 && dyn.maxGap < 1e-4 && dyn.poses > dyn.frames / 2, dyn);

  check('aucune erreur de page', errors.length === 0, errors);
  await browser.close();
  console.log(failures === 0 ? 'Tous les controles passent.' : `${failures} controle(s) en echec.`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
