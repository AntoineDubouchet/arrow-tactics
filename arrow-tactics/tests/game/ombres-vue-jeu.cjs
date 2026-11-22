// Tests EN JEU des ombres portees ajustees a la vue (2026-11-20, KNOWN_ISSUES.md KI-43), run reelle graine 12345.
// Le defaut : la camera d'ombre du soleil avait une taille fixe (± 20,8 cases) ; des que la vue montrait plus de
// terrain, son bord se voyait (ombres a l'interieur, aucune a l'exterieur). Verifie, sur la geometrie reellement
// utilisee par le rendu (camera principale et camera d'ombre de three.js, lues apres une image) :
//  - couverture : tout point visible (grille de points de l'ecran, projetes sur les hauteurs du sol le plus bas aux
//    cimes) tombe dans la boite de la camera d'ombre, pour toutes les vues accessibles au joueur (zoom 12 a 31,
//    inclinaison 25 a 85°, pivot complet, deux points vises) ; l'ancienne boite fixe en laissait dehors ;
//  - nettete a hauteur de jeu : texel de la carte d'ombre borne ; carte de 2048 ;
//  - deplacement : taille de la boite inchangee, centre toujours cale sur un texel (aucun scintillement) ;
//  - pivot, zoom, inclinaison : la direction du soleil ne change jamais ; la taille change par crans d'au plus 10 % ;
//  - vue tres eloignee (apercu de l'editeur) : intensite des ombres decroissante, puis carte d'ombre non calculee ;
//    tant qu'elles sont visibles, la vue reste couverte.
// Usage : npm run test:game (ou VITE_BASE=http://localhost:5174/ node tests/game/ombres-vue-jeu.cjs)
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1200) : ''}`); };

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  await p.evaluate(() => {
    const T = window.THREE;
    // Etat lu apres deux images : vue, boite d'ombre, direction du soleil, points visibles hors de la boite.
    window.__probe = async (state) => {
      const R = window.__R;
      if (state) R.setViewState({ ...R.getViewState(), ...state });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const cam = R.camera, sun = R.sun, sh = sun.shadow, sc = sh.camera;
      cam.updateMatrixWorld(); sc.updateMatrixWorld();
      const dir = new T.Vector3(); cam.getWorldDirection(dir);
      const pts = [];
      for (let nx = -1; nx <= 1.001; nx += 0.25) for (let ny = -1; ny <= 1.001; ny += 0.25) {
        const o = new T.Vector3(nx, ny, -1).unproject(cam);
        for (const h of [-1, 0, 3, 5.5]) { const t = (h - o.y) / dir.y; pts.push(new T.Vector3(o.x + dir.x * t, h, o.z + dir.z * t)); }
      }
      let outside = 0;
      for (const q of pts) { const n = q.clone().project(sc); if (Math.abs(n.x) > 1.0001 || Math.abs(n.y) > 1.0001 || Math.abs(n.z) > 1.0001) outside++; }
      // Ancienne boite : ± 20,8 cases autour du point vise, axes fixes du soleil.
      const back = new T.Vector3(-12, 20, 10).normalize(); const right = new T.Vector3(0, 1, 0).cross(back).normalize(); const up = back.clone().cross(right).normalize();
      const v = R.getViewState(); const tgt = new T.Vector3(v.targetX, 0, v.targetZ);
      let outsideOld = 0;
      for (const q of pts) { const d = q.clone().sub(tgt); if (Math.abs(d.dot(right)) > 20.8 || Math.abs(d.dot(up)) > 20.8) outsideOld++; }
      const e = sc.matrixWorld.elements; const ax = new T.Vector3(e[0], e[1], e[2]), ay = new T.Vector3(e[4], e[5], e[6]);
      const tx = (sc.right - sc.left) / sh.mapSize.x, ty = (sc.top - sc.bottom) / sh.mapSize.y;
      const u = sun.target.position.dot(ax) / tx, w = sun.target.position.dot(ay) / ty;
      const sunDir = sun.position.clone().sub(sun.target.position).normalize();
      // Etat d avant la correction (pas de shadowState) : lu sur la lumiere, pour un ECHEC lisible.
      const box = R.shadowState ? R.shadowState() : { intensity: sh.intensity ?? 1, active: sh.autoUpdate !== false, mapSize: sh.mapSize.x };
      return { view: v, state: box, points: pts.length, outside, outsideOld, halfX: sc.right, halfY: sc.top, far: sc.far, texel: Math.max(tx, ty), snap: Math.max(Math.abs(u - Math.round(u)), Math.abs(w - Math.round(w))), sunDot: sunDir.dot(back), bias: sh.bias };
    };
  });
  // Repere des vues (ADAPTE le 2026-11-21, G63 : la partie commence sans Heros, dont la position servait de repere) : point a
  // 3,4 cases de l'Hotel de ville, comme l'ancienne place du Heros de depart ; aucun Heros n'est ajoute (rien a mesurer sur lui).
  const hero = await p.evaluate(() => { const h = window.__world.entities.find((e) => e.alive && e.team === 'player' && e.unitId === 'townhall'); return { x: h.x, z: h.z + 3.4 }; });
  const base = { yawDeg: 18, pitchDeg: 28, viewHeight: 28, targetX: hero.x, targetZ: hero.z };

  // ---- 1. Vue de jeu par defaut.
  const def = await p.evaluate((s) => window.__probe(s), base);
  await p.screenshot({ path: L.OUT + 'ombres-vue-28.png' });
  check('vue de jeu (28 / 28° / 18°) : ombres entieres, carte calculee, aucun point visible hors de la boite d ombre ; l ancienne boite fixe (± 20,8 cases) en laissait dehors',
    def.state.intensity === 1 && def.state.active && def.outside === 0 && def.outsideOld > 0, { points: def.points, dehors: def.outside, dehorsAncienneBoite: def.outsideOld, demi: [+def.halfX.toFixed(1), +def.halfY.toFixed(1)] });
  check('nettete a hauteur de jeu : carte de 2048, texel d au plus 0,045 case (au moins 22 texels par case)', def.state.mapSize === 2048 && def.texel <= 0.045, { texel: +def.texel.toFixed(4) });

  // ---- 2. Toutes les vues accessibles au joueur.
  let worst = 0, states = 0, maxTexel = 0, dirMin = 1, anyOld = 0;
  const bad = [];
  for (const viewHeight of [12, 20, 28, 31]) for (const pitchDeg of [25, 28, 45, 70, 85]) for (const yawDeg of [0, 18, 77, 135, 200, 291]) for (const t of [{ x: hero.x, z: hero.z }, { x: hero.x + 9.3, z: hero.z - 12.7 }]) {
    const r = await p.evaluate((s) => window.__probe(s), { yawDeg, pitchDeg, viewHeight, targetX: t.x, targetZ: t.z });
    states++; worst = Math.max(worst, r.outside); maxTexel = Math.max(maxTexel, r.texel); dirMin = Math.min(dirMin, r.sunDot); if (r.outsideOld > 0) anyOld++;
    if (r.outside > 0 && bad.length < 4) bad.push({ viewHeight, pitchDeg, yawDeg, dehors: r.outside });
  }
  check(`${states} vues accessibles (zoom 12 a 31, inclinaison 25 a 85°, pivot complet, deux points vises) : aucun point visible hors de la boite d ombre ; direction du soleil inchangee`,
    worst === 0 && dirMin > 1 - 1e-9, { pire: worst, exemples: bad, texelMax: +maxTexel.toFixed(4), vuesDebordantLAncienneBoite: anyOld });

  // ---- 3. Deplacement : taille inchangee, centre cale sur un texel.
  let sizeChanges = 0, snapMax = 0, prev = await p.evaluate((s) => window.__probe(s), base);
  for (let i = 1; i <= 40; i++) {
    const r = await p.evaluate((s) => window.__probe(s), { ...base, targetX: hero.x + i * 0.137, targetZ: hero.z - i * 0.071 });
    if (r.halfX !== prev.halfX || r.halfY !== prev.halfY) sizeChanges++;
    snapMax = Math.max(snapMax, r.snap); prev = r;
  }
  check('deplacement de la vue (40 pas de 0,15 case) : taille de la boite inchangee, centre toujours cale sur un texel de la carte d ombre', sizeChanges === 0 && snapMax < 1e-3, { changements: sizeChanges, ecartTexel: +snapMax.toFixed(5) });

  // ---- 4. Pivot, zoom, inclinaison : crans d'au plus 10 %, direction du soleil constante, vue couverte.
  const sweep = async (name, list) => {
    let changes = 0, ratio = 1, out = 0, dir = 1, last = null;
    for (const s of list) {
      const r = await p.evaluate((s) => window.__probe(s), { ...base, ...s });
      out = Math.max(out, r.outside); dir = Math.min(dir, r.sunDot);
      if (last && (r.halfX !== last.halfX || r.halfY !== last.halfY)) { changes++; ratio = Math.max(ratio, r.halfX / last.halfX, last.halfX / r.halfX, r.halfY / last.halfY, last.halfY / r.halfY); }
      last = r;
    }
    return { name, vues: list.length, crans: changes, plusGrandCran: +ratio.toFixed(3), dehors: out, soleil: dir > 1 - 1e-9 };
  };
  const yaw = await sweep('pivot', Array.from({ length: 121 }, (_, i) => ({ yawDeg: (18 + i * 3) % 360 })));
  const zoom = await sweep('zoom', Array.from({ length: 39 }, (_, i) => ({ viewHeight: 12 + i * 0.5 })));
  const pitch = await sweep('inclinaison', Array.from({ length: 61 }, (_, i) => ({ pitchDeg: 25 + i })));
  check('pivot complet, zoom 12 a 31 et inclinaison 25 a 85° pas a pas : vue toujours couverte, direction du soleil constante, taille de la boite par crans d au plus 10 % (jamais a chaque image)',
    [yaw, zoom, pitch].every((s) => s.dehors === 0 && s.soleil && s.plusGrandCran <= 1.1001 && s.crans <= s.vues / 3), [yaw, zoom, pitch]);

  // ---- 5. Vue tres eloignee (apercu de l'editeur) : fondu puis arret, sans bord.
  const far = [];
  for (const viewHeight of [31, 45, 60, 80, 100, 120, 140, 170, 220, 400, 600]) {
    const r = await p.evaluate((s) => window.__probe(s), { ...base, pitchDeg: 45, viewHeight });
    far.push({ h: viewHeight, i: +r.state.intensity.toFixed(3), actif: r.state.active, dehors: r.outside, px: +(await p.evaluate(() => innerHeight) / viewHeight).toFixed(1) });
  }
  const decreasing = far.every((f, i) => i === 0 || f.i <= far[i - 1].i + 1e-9);
  check('vue eloignee : intensite des ombres decroissante avec le dezoom (entiere au-dessus de 11 pixels par case, nulle sous 7), carte d ombre non calculee une fois nulle ; vue couverte tant que des ombres sont visibles',
    decreasing && far.every((f) => (f.px >= 11 ? f.i === 1 : true) && (f.px <= 7 ? f.i === 0 && !f.actif : true) && (f.i > 0 ? f.actif && f.dehors === 0 : true)) && far.some((f) => f.i > 0 && f.i < 1), far);
  await p.evaluate((s) => window.__probe(s), { ...base, viewHeight: 31 });
  await p.screenshot({ path: L.OUT + 'ombres-vue-31.png' });
  await p.evaluate((s) => window.__probe(s), base);
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 2));

  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
