// Tests EN JEU du 2026-11-20 (run reelle graine 12345, carte de reference) :
//  - marqueur d'un ordre de deplacement accepte (pulsation + pastilles d'un groupe), verifie A L'ECRAN dans les trois
//    etats du brouillard (visible, explore gris, inexplore noir) : captures avec / sans le marqueur, ecart dans son
//    emprise ; hors de son emprise, rien de plus que le bruit d'animation ; ancre au monde quand la camera bouge ;
//    aucune revelation : en zone noire, un ennemi cache sous le point vise ne change aucun pixel du marqueur, il reste
//    masque, la case reste inexploree ; pastilles a la hauteur du clic et sans test de profondeur en zone noire ;
//  - vision du Paladin isole loin du camp : cases visibles = centres a 11,7 cases au plus (9 avant), et le champ
//    affiche du brouillard suit (transitions inchangees).
// Le marqueur est fige a 0,2 s de son animation pour les captures (crochet de test sur MoveOrderFeedback.sync).
// Usage : node tests/run-game.mjs brouillard-ordre-vision (ou VITE_BASE=http://localhost:5173/ node tests/game/brouillard-ordre-vision-jeu.cjs)
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1400) : ''}`); };

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  await p.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    window.__spawns = []; window.__hold = null;
    for (const u of urls.filter((n) => n.includes('/src/render/moveOrderFeedback.ts'))) {
      const MOF = (await import(u)).MoveOrderFeedback;
      if (MOF.prototype.__patched) continue; MOF.prototype.__patched = true;
      const sync = MOF.prototype.sync, spawn = MOF.prototype.spawn;
      MOF.prototype.sync = function (dt) {
        window.__mof = this;
        if (window.__hold == null) return sync.call(this, dt);
        for (const m of this.pulses) if (m.active) { m.elapsed = window.__hold; this.updatePulse(m); }
        for (const m of this.dots) if (m.active) { m.elapsed = window.__hold; this.updateDot(m); }
      };
      MOF.prototype.spawn = function (...a) { window.__mof = this; window.__spawns.push({ x: a[0], z: a[1], n: a[2].length, fog: typeof a[4] === 'function' }); return spawn.apply(this, a); };
    }
    const grabs = urls.filter((n) => n.includes('/src/render/fogOfWar.ts')).map(async (u) => { const F = (await import(u)).FogOfWar; return new Promise((res) => { const f = F.prototype.update; F.prototype.update = function (...a) { F.prototype.update = f; res(this); return f.apply(this, a); }; }); });
    window.__fog = await Promise.race(grabs);
    for (const e of window.__world.entities) if (e.team === 'enemy') { e.stats.damage = 0; }
    window.__hero = () => window.__world.entities.find((e) => e.hero && e.team === 'player');
    // Analyse des captures dans la page (aucune dependance) : pixels changes (ecart > 24 sur un canal) dans une boite
    // et hors d'elle.
    const img = async (b64) => { const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()); const c = new OffscreenCanvas(bmp.width, bmp.height); const g = c.getContext('2d'); g.drawImage(bmp, 0, 0); return { w: bmp.width, h: bmp.height, d: g.getImageData(0, 0, bmp.width, bmp.height).data }; };
    window.__diff = async (a64, b64, box) => {
      const a = await img(a64), b = await img(b64); let inside = 0, outside = 0, inMax = 0;
      for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
        const i = (y * a.w + x) * 4; const d = Math.max(Math.abs(a.d[i] - b.d[i]), Math.abs(a.d[i + 1] - b.d[i + 1]), Math.abs(a.d[i + 2] - b.d[i + 2]));
        const inBox = x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1;
        if (inBox) inMax = Math.max(inMax, d);
        if (d > 24) { if (inBox) inside++; else outside++; }
      }
      return { inside, outside, inMax };
    };
    // Boite ecran d'un disque monde (rayon r) a la hauteur y.
    window.__box = (x, z, r, y) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; const s = window.__toScreen(x + Math.cos(a) * r, z + Math.sin(a) * r, y); x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y); } return { x0: Math.floor(x0 - 4), x1: Math.ceil(x1 + 4), y0: Math.floor(y0 - 4), y1: Math.ceil(y1 + 4) }; };
    // Disque de cases (rayon r) entierement dans l'etat `st`.
    window.__discIs = (x, z, r, st) => { const f = window.__fog; for (let dz = -r; dz <= r; dz += 0.5) for (let dx = -r; dx <= r; dx += 0.5) if (dx * dx + dz * dz <= r * r && f.stateAt(x + dx, z + dz) !== st) return false; return true; };
  });
  await L.wait(p, 600);

  // ---- Points vises : visible, explore hors vision, inexplore (disque de 1,8 case entier dans l'etat).
  const pts = await p.evaluate(() => {
    const f = window.__fog, h = window.__hero();
    const inner = { x0: f.minX + 26, x1: f.minX + f.width - 26, z0: f.minZ + 26, z1: f.minZ + f.height - 26 };
    const find = (st, dMin, dMax) => {
      let best = null;
      for (let d = dMin; d <= dMax; d += 0.5) for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2; const x = Math.round(h.x + Math.cos(a) * d) + 0.5, z = Math.round(h.z + Math.sin(a) * d) + 0.5;
        if (x < inner.x0 || x > inner.x1 || z < inner.z0 || z > inner.z1) continue;
        if (window.__discIs(x, z, 1.8, st)) { best = { x, z }; break; }
      }
      return best;
    };
    return { hero: { x: h.x, z: h.z, id: h.id }, visible: find(2, 3, 6), explore: find(1, 14, 30), inexplore: find(0, 30, 45) };
  });
  check('points de mesure trouves (visible, explore hors vision, inexplore) sur la carte', !!(pts.visible && pts.explore && pts.inexplore), pts);
  const group = await p.evaluate((h) => { const w = window.__world; return [h.id, w.spawn('fantassin', 'player', h.x + 1.2, h.z + 1.2).id, w.spawn('fantassin', 'player', h.x - 1.2, h.z + 1.2).id]; }, pts.hero);
  await L.wait(p, 300);

  const shoot = async () => (await p.screenshot()).toString('base64');
  const frames = (n = 3) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const markerVisible = (on) => p.evaluate((on) => { window.__mof.group.visible = on; }, on);

  /** Ordre de groupe vers `pt` (meme commande qu'un clic droit), marqueur fige ; arret aussitot (la scene bouge peu). */
  const order = async (pt) => {
    await L.setView(p, { targetX: pt.x, targetZ: pt.z, viewHeight: 16, yawDeg: 18, pitchDeg: 55 });
    await frames(10); await L.wait(p, 500);
    const n0 = await p.evaluate(() => window.__spawns.length);
    // Marqueurs precedents retires (figes, ils resteraient actifs indefiniment).
    await p.evaluate(([ids, pt]) => { window.__mof?.clear(); window.__hold = 0.2; window.__world.issueCommand({ kind: 'move', entityIds: ids, x: pt.x, z: pt.z }); }, [group, pt]);
    await p.waitForFunction((n0) => window.__spawns.length > n0, n0, { timeout: 5000 });
    await p.evaluate((ids) => window.__world.issueCommand({ kind: 'stop', entityIds: ids }), group);
    // Unites arretees et revenues au repos avant les captures (moins de bruit d'animation).
    await L.wait(p, 1200); await frames(4);
    return p.evaluate((pt) => {
      const m = window.__mof; const pulse = m.pulses.find((x) => x.active); const dots = m.dots.filter((x) => x.active);
      const y = window.__S.surfaceY(pt.x, pt.z);
      return { spawn: window.__spawns.at(-1), etat: window.__fog.stateAt(pt.x, pt.z), couche: pulse.mesh.layers.mask, testProfondeur: pulse.material.depthTest, pastilles: dots.length,
        pastillesProfondeur: dots.map((d) => d.material.depthTest), pastillesHauteurClic: dots.every((d) => Math.abs(d.mesh.position.y - (y + 0.03)) < 1e-6), y };
    }, pt);
  };
  /** Ecart a l'ecran : avec / sans marqueur (emprise et reste de l'ecran), et bruit d'animation (sans / sans). */
  const measure = async (pt, y) => {
    const box = await p.evaluate(([pt, y]) => window.__box(pt.x, pt.z, 1.7, y), [pt, y]);
    const a = await shoot(); await markerVisible(false); await frames(3);
    const b = await shoot(); await frames(3); const c = await shoot(); await markerVisible(true); await frames(3);
    const ab = await p.evaluate(([a, b, box]) => window.__diff(a, b, box), [a, b, box]);
    const bc = await p.evaluate(([a, b, box]) => window.__diff(a, b, box), [b, c, box]);
    return { box, avecSans: ab, bruit: bc };
  };
  const visibleOnScreen = (m) => m.avecSans.inside >= 300 && m.avecSans.inMax >= 60 && m.avecSans.outside <= Math.max(400, m.bruit.outside * 2 + 200) && m.bruit.inside < m.avecSans.inside / 4;

  const results = {};
  for (const [name, st] of [['visible', 2], ['explore', 1], ['inexplore', 0]]) {
    const pt = pts[name];
    const o = await order(pt);
    const m = await measure(pt, o.y);
    await p.screenshot({ path: L.OUT + `ordre-brouillard-${name}.png` });
    results[name] = { o, m };
    check(`marqueur a l ecran en zone ${name} : ordre de groupe accepte (pulsation + 3 pastilles), repere prioritaire (couche 1) ; ecart avec / sans marqueur dans son emprise, rien de plus que le bruit d animation ailleurs`,
      o.spawn.fog && o.etat === st && o.couche === 2 && o.pastilles === 3 && o.testProfondeur === (st !== 0) && o.pastillesProfondeur.every((d) => d === (st !== 0)) && visibleOnScreen(m),
      { etat: o.etat, couche: o.couche, profondeur: o.testProfondeur, pastilles: o.pastilles, hauteurClic: o.pastillesHauteurClic, ecran: m });
    if (name === 'inexplore') {
      // Pastilles a la hauteur du point clique (relief inexplore jamais trahi).
      check('zone noire : pastilles a la hauteur du point clique, sans test de profondeur (aucun relief cache ne les decoupe ni ne les deplace)', o.pastillesHauteurClic && o.pastillesProfondeur.every((d) => d === false), o);
      // Ancrage : la camera se deplace de 4 cases, le marqueur reste sur son point du monde.
      await L.setView(p, { targetX: pt.x + 4, targetZ: pt.z - 2, viewHeight: 16, yawDeg: 18, pitchDeg: 55 }); await frames(6);
      const moved = await measure(pt, o.y);
      const oldBox = results.inexplore.m.box, newBox = moved.box;
      check('ancre au monde : apres un deplacement de la camera, le marqueur est a la nouvelle projection de sa destination (ecart avec / sans dans la nouvelle emprise)',
        visibleOnScreen(moved) && Math.abs(newBox.x0 - oldBox.x0) > 40, { avant: oldBox, apres: newBox, ecran: moved.avecSans });
      // Aucune revelation : ennemi cache sous le point vise, puis eloigne ; pixels du marqueur identiques.
      await L.setView(p, { targetX: pt.x, targetZ: pt.z, viewHeight: 16, yawDeg: 18, pitchDeg: 55 }); await frames(6);
      const foe = await p.evaluate((pt) => { const e = window.__world.spawn('fantassin', 'enemy', pt.x, pt.z); e.stats = { ...e.stats, damage: 0, moveSpeed: 0 }; return e.id; }, pt);
      await frames(6);
      const box = await p.evaluate(([pt, y]) => window.__box(pt.x, pt.z, 1.7, y), [pt, o.y]);
      const withFoe = await shoot();
      const foeState = await p.evaluate((id) => { const e = window.__world.getById(id); return { cache: !window.__fog.isVisible(e.x, e.z), etat: window.__fog.stateAt(e.x, e.z) }; }, foe);
      await p.evaluate(([id, pt]) => { const e = window.__world.getById(id); e.x = e.prevX = pt.x; e.z = e.prevZ = pt.z + 20; }, [foe, pt]); await frames(6);
      const withoutFoe = await shoot(); await frames(3); const again = await shoot();
      const foeDiff = await p.evaluate(([a, b, box]) => window.__diff(a, b, box), [withFoe, withoutFoe, box]);
      const noise = await p.evaluate(([a, b, box]) => window.__diff(a, b, box), [withoutFoe, again, box]);
      check('aucune revelation en zone noire : un ennemi cache sous le point vise ne change aucun pixel de l emprise du marqueur (il reste masque, la case reste inexploree)',
        foeState.cache && foeState.etat === 0 && foeDiff.inside <= noise.inside + 20, { foeState, avecSansEnnemi: foeDiff, bruit: noise });
      await p.evaluate((id) => { window.__world.getById(id).hp = 0; }, foe);
    }
  }
  await p.evaluate(() => { window.__hold = null; });

  // ---- Vision du Paladin isole, loin du camp et de toute autre source.
  const iso = await p.evaluate(async () => {
    const f = window.__fog, w = window.__world, h = window.__hero();
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const { visionRadiusOf } = await import(urls.find((n) => n.includes('/src/sim/vision.ts')));
    const inner = { x0: f.minX + 36, x1: f.minX + f.width - 36, z0: f.minZ + 36, z1: f.minZ + f.height - 36 };
    // Isole : aucun disque de vision d'une autre source du joueur ne touche la fenetre mesuree (15 cases autour).
    const others = w.entities.filter((e) => e.alive && e.team === 'player' && e !== h);
    let spot = null;
    for (let d = 25; d <= 90 && !spot; d += 2.5) for (let i = 0; i < 48 && !spot; i++) {
      const a = (i / 48) * Math.PI * 2; const x = Math.round(h.x + Math.cos(a) * d) + 0.5, z = Math.round(h.z + Math.sin(a) * d) + 0.5;
      if (x < inner.x0 || x > inner.x1 || z < inner.z0 || z > inner.z1) continue;
      if (others.every((o) => Math.hypot(o.x - x, o.z - z) > visionRadiusOf(o) + 15 * Math.SQRT2 + 1)) spot = { x, z, autres: others.length };
    }
    if (!spot) return null;
    h.x = h.prevX = spot.x; h.z = h.prevZ = spot.z;
    w.issueCommand({ kind: 'stop', entityIds: [h.id] });
    return spot;
  });
  check('Paladin isole trouve (aucun disque de vision d une autre source du joueur dans la fenetre mesuree)', !!iso, iso);
  if (iso) {
    await L.setView(p, { targetX: iso.x, targetZ: iso.z, viewHeight: 30, yawDeg: 18, pitchDeg: 70 });
    await L.wait(p, 4000);
    const vis = await p.evaluate(() => {
      const f = window.__fog, h = window.__hero();
      const r = 11.7; let wrongIn = 0, wrongOut = 0, ring = 0, ringSeen = 0, seen = 0, seenOld = 0, shownIn = 0, shownInSeen = 0, maxSeen = 0;
      for (let cz = Math.floor(h.z - 15); cz <= Math.floor(h.z + 15); cz++) for (let cx = Math.floor(h.x - 15); cx <= Math.floor(h.x + 15); cx++) {
        const x = cx + 0.5, z = cz + 0.5; const d = Math.hypot(x - h.x, z - h.z); const v = f.isVisible(x, z);
        if (v) { seen++; maxSeen = Math.max(maxSeen, d); }
        if (d <= 9) seenOld++;
        if (d <= r && !v) wrongIn++;
        if (d > r && v) wrongOut++;
        if (d > 9 && d <= r) { ring++; if (v) ringSeen++; }
        // Champ AFFICHE (texture, R = 255 visible) apres les transitions.
        if (d <= r - 0.6) { shownIn++; const i = (Math.floor(z - f.minZ) * f.width + Math.floor(x - f.minX)) * 4; if (f.texture.image.data[i] === 255) shownInSeen++; }
      }
      return { hero: [h.x, h.z], seen, seenOld, ring, ringSeen, wrongIn, wrongOut, maxSeen: +maxSeen.toFixed(2), shownIn, shownInSeen };
    });
    await p.screenshot({ path: L.OUT + 'vision-paladin-isole.png' });
    check('Paladin isole : cases visibles = centres a 11,7 cases au plus (aucune en trop ni en moins) ; anneau 9 a 11,7 (hors vision avant) entierement visible ; surface ~1,69 fois l ancienne',
      vis.wrongIn === 0 && vis.wrongOut === 0 && vis.ring > 100 && vis.ringSeen === vis.ring && vis.maxSeen <= 11.7 && vis.maxSeen > 11.2, vis);
    check('brouillard affiche : apres ses transitions habituelles, le champ affiche est visible sur tout le disque de 11,7 cases', vis.shownInSeen === vis.shownIn, { shownIn: vis.shownIn, shownInSeen: vis.shownInSeen });
  }
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
