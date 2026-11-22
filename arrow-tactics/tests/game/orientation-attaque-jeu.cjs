// Test EN JEU (2026-11-23) : une unite qui attaque fait FACE a sa cible. Mesure sur le MODELE AFFICHE (os du squelette :
// hanches gauche / droite, donc le sens reel du corps), pas sur un angle de la simulation ; huit directions du monde,
// independamment de la camera. Cibles : un batiment (l'Hotel de ville, grande emprise : la direction attendue est le
// point de l'emprise le plus proche, pas son centre), des pieces de palissade, une unite immobile.
// Defaut corrige ce jour-la : une unite qui attaquait un batiment ou une palissade ne se tournait jamais vers lui (le
// rendu des unites ne recevait que les unites : cible introuvable), elle gardait son dernier cap de deplacement, souvent
// DOS au mur apres la poussee de la collision. CONTROLE DE PUISSANCE : le meme scenario, resolveur de cible retire
// (ancien comportement), doit faire echouer la mesure.
// Modeles : Maraudeur (demande), Ravageur, Colosse, Traqueur (tireur). Aucune regle de combat lue ni modifiee.
// Usage : node tests/run-game.mjs orientation-attaque
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 900) : ''}`); };

/** Une partie, `unit` x 8 autour de la cible ; renvoie les ecarts (degres) entre l'avant du modele et la cible, images d'attaque. */
async function measure(ctx, unit, scenario, withoutResolver, errors) {
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  await p.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const UV = (await import(urls.find((n) => n.includes('/src/render/unitViews.ts')))).UnitViews;
    const s = UV.prototype.sync; UV.prototype.sync = function (...a) { window.__UV = this; return s.apply(this, a); };
  });
  await L.wait(p, 400);
  if (withoutResolver) await p.evaluate(() => { window.__UV.facingTargetOf = null; });
  const setup = await p.evaluate(({ unit, scenario }) => {
    const w = window.__world;
    // PREPARATION : Villageois tenus inactifs et ecartes (ils ne sont pas le sujet), assaillants poses par le test.
    const th = w.entities.find((e) => e.unitId === 'townhall');
    for (const e of w.entities) if (e.team === 'player' && !e.isBuilding) { e.x = e.prevX = th.x + 40; e.z = e.prevZ = th.z + 40; if (e.worker) e.worker.autoRetryIn = 1e9; }
    const attackers = []; let cx = th.x, cz = th.z;
    if (scenario === 'unite') {
      cz = th.z + 5.5; cx = th.x - 4;
      const t = w.spawn('fantassin', 'player', cx, cz);
      t.stats = { ...t.stats, maxHp: 1e9, damage: 0, moveSpeed: 0 }; t.hp = 1e9;
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2; attackers.push(w.spawn(unit, 'enemy', cx + Math.cos(a) * 3, cz + Math.sin(a) * 3).id); }
    } else if (scenario === 'palissade') {
      // Huit pieces de palissade reparties autour du camp : un assaillant a 1,5 case de chacune, cote interieur.
      const walls = w.entities.filter((e) => e.alive && e.team === 'player' && e.footprintObstacle?.line).sort((a, b) => Math.atan2(a.z - th.z, a.x - th.x) - Math.atan2(b.z - th.z, b.x - th.x));
      for (let k = 0; k < 8; k++) {
        const piece = walls[Math.floor((k / 8) * walls.length)]; const d = Math.hypot(piece.x - th.x, piece.z - th.z) || 1;
        attackers.push(w.spawn(unit, 'enemy', piece.x - ((piece.x - th.x) / d) * 1.5, piece.z - ((piece.z - th.z) / d) * 1.5).id);
      }
    } else {
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2; attackers.push(w.spawn(unit, 'enemy', th.x + Math.cos(a) * 7, th.z + Math.sin(a) * 7).id); }
    }
    // Assaillants inoffensifs : la scene dure.
    for (const id of attackers) { const e = w.getById(id); e.stats = { ...e.stats, damage: 0 }; }
    window.__diag = { attackers, samples: [] };
    return { cx, cz };
  }, { unit, scenario });
  await L.setView(p, { targetX: setup.cx, targetZ: setup.cz, viewHeight: 20 });
  await p.evaluate(() => {
    const T = window.THREE; const d = window.__diag; const w = window.__world;
    const pos = (v, name) => { const b = v.getObjectByName(name); if (!b) return null; const q = new T.Vector3(); b.getWorldPosition(q); return q; };
    // Avant du corps : haut x (hanche droite - hanche gauche).
    const forward = (l, r) => { if (!l || !r) return null; const fx = r.z - l.z, fz = -(r.x - l.x); const n = Math.hypot(fx, fz) || 1; return { x: fx / n, z: fz / n }; };
    const angle = (a, b) => Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z) * 180 / Math.PI);
    // Point de la cible le plus proche (piece de mur : son segment ; emprise orientee ; rectangle de cases ; unite : elle-meme).
    const nearest = (t, x, z) => { const f = t.footprintObstacle; if (!f) return { x: t.x, z: t.z };
      if (f.line) { const { ax, az, bx, bz } = f.line; const lx = bx - ax, lz = bz - az; const u = Math.max(0, Math.min(1, ((x - ax) * lx + (z - az) * lz) / (lx * lx + lz * lz || 1))); return { x: ax + lx * u, z: az + lz * u }; }
      if (f.footprint) { const o = f.footprint; const dx = x - o.x, dz = z - o.z; const lx = Math.max(-o.halfW, Math.min(o.halfW, dx * o.cos - dz * o.sin)); const lz = Math.max(-o.halfD, Math.min(o.halfD, dx * o.sin + dz * o.cos)); return { x: o.x + lx * o.cos + lz * o.sin, z: o.z - lx * o.sin + lz * o.cos }; }
      const hx = f.tilesX / 2, hz = f.tilesZ / 2; return { x: Math.min(t.x + hx, Math.max(t.x - hx, x)), z: Math.min(t.z + hz, Math.max(t.z - hz, z)) }; };
    const tick = () => {
      for (const id of d.attackers) {
        const e = w.getById(id); const v = window.__UV.views.get(id); if (!e || !e.alive || !v) continue;
        const state = window.__UV.riggedActionState.get(id) ?? null;
        if (state !== 'attack' && state !== 'attackAlt') continue;
        const tid = e.pendingAttack?.targetId ?? e.targetId; const t = tid !== null ? w.getById(tid) : null; if (!t) continue;
        const tv = window.__UV.views.get(t.id);
        const tp = t.isBuilding ? nearest(t, v.position.x, v.position.z) : tv ? { x: tv.position.x, z: tv.position.z } : { x: t.x, z: t.z };
        const dir = { x: tp.x - v.position.x, z: tp.z - v.position.z }; const dn = Math.hypot(dir.x, dir.z); if (dn < 1e-3) continue;
        const hips = forward(pos(v, 'Bip001_L_Thigh'), pos(v, 'Bip001_R_Thigh')); if (!hips) continue;
        d.samples.push({ id, bat: !!t.isBuilding, mur: !!t.footprintObstacle?.line, ecart: angle(hips, { x: dir.x / dn, z: dir.z / dn }), vue: angle({ x: -Math.sin(v.rotation.y), z: -Math.cos(v.rotation.y) }, { x: dir.x / dn, z: dir.z / dn }) });
      }
      d.raf = requestAnimationFrame(tick);
    };
    tick();
  });
  await L.wait(p, 11000);
  if (!withoutResolver) await L.shot(p, `orientation-${unit}-${scenario}`);
  const res = await p.evaluate(() => {
    cancelAnimationFrame(window.__diag.raf);
    const s = window.__diag.samples; const sorted = s.map((x) => x.ecart).sort((a, b) => a - b);
    const per = {}; for (const x of s) { (per[x.id] ??= []).push(x.ecart); }
    const worst = Object.values(per).map((l) => { const v = l.slice().sort((a, b) => a - b); return Math.round(v[Math.floor(v.length / 2)]); });
    return { images: s.length, unites: Object.keys(per).length, surBatiment: s.filter((x) => x.bat).length, surMur: s.filter((x) => x.mur).length, mediane: Math.round(sorted[Math.floor(sorted.length / 2)] ?? -1), p95: Math.round(sorted[Math.floor(sorted.length * 0.95)] ?? -1), plusDe90: s.filter((x) => x.ecart > 90).length, medianesParUnite: worst };
  });
  await p.close();
  return res;
}

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  // Le corps se tient de trois quarts pendant le coup (garde, epaule en avant) : ecart de base ~12 a 17 degres mesure sur
  // toutes les unites du pack ; « face a la cible » = mediane <= 30 par unite, moins de 2 % d'images a plus de 90 (un
  // changement de cible se tourne a ~570 degres/s).
  const faces = (r) => r.images > 300 && r.unites >= 4 && r.medianesParUnite.every((m) => m <= 30) && r.plusDe90 <= r.images * 0.02;
  const bat = await measure(ctx, 'maraudeur', 'batiment', false, errors);
  check('Maraudeurs autour de l Hotel de ville (8 directions) : chaque modele fait face au batiment qu il frappe', faces(bat) && bat.surBatiment > 300, bat);
  const mur = await measure(ctx, 'maraudeur', 'palissade', false, errors);
  check('Maraudeurs contre huit pieces de palissade : chaque modele fait face a la piece qu il frappe (point le plus proche du segment)', faces(mur) && mur.surMur > 300, mur);
  const sans = await measure(ctx, 'maraudeur', 'batiment', true, errors);
  check('controle de puissance : resolveur de cible retire (comportement d avant) -> la meme mesure echoue (unites dos au mur detectees)', !faces(sans) && sans.plusDe90 > sans.images * 0.1, sans);
  const unite = await measure(ctx, 'maraudeur', 'unite', false, errors);
  check('Maraudeurs autour d une unite immobile : face a la cible (comportement deja correct, inchange)', faces(unite), unite);
  for (const unit of ['ravageur', 'colosse', 'traqueur']) {
    const r = await measure(ctx, unit, 'batiment', false, errors);
    check(`${unit} : face au batiment frappe`, faces(r), r);
  }
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
