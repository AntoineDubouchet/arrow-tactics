// Tests EN JEU du 2026-11-20 (run reelle graine 12345, carte de reference) :
//  - marqueur d'un ordre de deplacement accepte (pulsation + pastilles d'un groupe), verifie A L'ECRAN dans les trois
//    etats du brouillard (visible, explore gris, inexplore noir) : captures avec / sans le marqueur, ecart dans son
//    emprise ; hors de son emprise, rien de plus que le bruit d'animation ; ancre au monde quand la camera bouge ;
//    aucune revelation : en zone noire, un ennemi cache sous le point vise ne change aucun pixel du marqueur, il reste
//    masque, la case reste inexploree ; pastilles a la hauteur du clic et sans test de profondeur en zone noire ;
//  - vision du Paladin isole loin du camp : cases visibles = centres a 16,38 cases au plus (11,7 avant le 2026-11-21, vision
//    des unites mobiles x 1,40 ; 9 avant le 2026-11-20), et le champ affiche du brouillard suit (transitions inchangees).
//    ATTENTES ADAPTEES le 2026-11-21 : rayon lu sur le Heros, fenetre mesuree de 19 cases (15 avant), anneau 11,7 -> 16,38 ;
//    recherche du point isole : distance exacte a la fenetre, marge au bord du brouillard 24 (36 avant).
// Le marqueur est fige a 0,2 s de son animation pour les captures (crochet de test sur MoveOrderFeedback.sync).
// MESURE CORRIGEE le 2026-11-23 (KI-83) : captures alternees avec / sans marqueur, pixels correles a sa bascule (le bruit
// de la scene, tres variable d'une paire a l'autre, faisait echouer la comparaison d'une seule paire).
// ADAPTE le 2026-11-21 (G63) : la partie commence sans Heros ; PREPARATION : un Paladin cree pour ce test (L.addTestHero),
// a l'ancienne place du Heros de depart (sujet de la mesure de vision, repere des points vises).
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
    // Captures ALTERNEES avec / sans marqueur (2026-11-23, KI-83) : un pixel « du marqueur » change (ecart > 24) a
    // CHAQUE bascule du marqueur et JAMAIS entre deux captures du meme etat. Le bruit de la scene (Villageois autonomes,
    // feu de camp, unites au repos) varie trop d'une paire de captures a l'autre (1 200 a 5 500 pixels mesures hors de
    // l'emprise) pour etre estime par un seul tirage. inMax : plus petit ecart sur toutes les bascules, au mieux dans
    // l'emprise (le marqueur doit changer fortement ses pixels a chaque bascule).
    window.__corr = async (list, plan, box) => {
      const ims = []; for (const b of list) ims.push(await img(b));
      const w = ims[0].w, h = ims[0].h;
      const toggles = [], same = [];
      for (let k = 1; k < ims.length; k++) (plan[k] !== plan[k - 1] ? toggles : same).push(k);
      const ch = (k, i) => { const a = ims[k - 1].d, b = ims[k].d; return Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); };
      let corrIn = 0, corrOut = 0, inMax = 0;
      const sameIn = same.map(() => 0), sameOut = same.map(() => 0), togIn = toggles.map(() => 0), togOut = toggles.map(() => 0);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const inBox = x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1;
        let allTog = true, minTog = 255, anySame = false;
        toggles.forEach((k, j) => { const d = ch(k, i); minTog = Math.min(minTog, d); if (d > 24) { if (inBox) togIn[j]++; else togOut[j]++; } else allTog = false; });
        same.forEach((k, j) => { if (ch(k, i) > 24) { anySame = true; if (inBox) sameIn[j]++; else sameOut[j]++; } });
        if (inBox) inMax = Math.max(inMax, minTog);
        if (allTog && !anySame) { if (inBox) corrIn++; else corrOut++; }
      }
      return { correle: { inside: corrIn, outside: corrOut }, inMax, memeEtat: { insideMax: Math.max(...sameIn), outside: sameOut }, bascules: { inside: togIn, outside: togOut } };
    };
    // Boite ecran d'un disque monde (rayon r) a la hauteur y.
    window.__box = (x, z, r, y) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; const s = window.__toScreen(x + Math.cos(a) * r, z + Math.sin(a) * r, y); x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y); } return { x0: Math.floor(x0 - 4), x1: Math.ceil(x1 + 4), y0: Math.floor(y0 - 4), y1: Math.ceil(y1 + 4) }; };
    // Disque de cases (rayon r) entierement dans l'etat `st`.
    window.__discIs = (x, z, r, st) => { const f = window.__fog; for (let dz = -r; dz <= r; dz += 0.5) for (let dx = -r; dx <= r; dx += 0.5) if (dx * dx + dz * dz <= r * r && f.stateAt(x + dx, z + dz) !== st) return false; return true; };
  });
  await L.addTestHero(p);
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
  /** Ecart a l'ecran (MESURE CORRIGEE le 2026-11-23, KI-83) : 8 captures alternees avec / sans marqueur (4 bascules,
   *  3 paires de meme etat) ; pixels correles a la bascule (voir window.__corr). Avant : une seule paire avec / sans et
   *  une seule paire de bruit, comparees par « hors emprise <= max(400, 2 x bruit + 200) » : faux echecs quand la
   *  scene bougeait davantage pendant la premiere paire. Seuils : 300 pixels du marqueur dans son emprise, ecart
   *  minimal >= 60, au plus 400 pixels correles hors emprise (le plancher d'avant, sans terme adaptatif), bruit de
   *  meme etat dans l'emprise < 1/4 des pixels du marqueur. */
  const PLAN = [true, false, false, true, true, false, false, true];
  const measure = async (pt, y) => {
    const box = await p.evaluate(([pt, y]) => window.__box(pt.x, pt.z, 1.7, y), [pt, y]);
    const imgs = [];
    for (const on of PLAN) { await markerVisible(on); await frames(3); imgs.push(await shoot()); }
    await markerVisible(true); await frames(3);
    const r = await p.evaluate(([imgs, plan, box]) => window.__corr(imgs, plan, box), [imgs, PLAN, box]);
    return { box, ...r };
  };
  const visibleOnScreen = (m) => m.correle.inside >= 300 && m.inMax >= 60 && m.correle.outside <= 400 && m.memeEtat.insideMax < m.correle.inside / 4;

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
        visibleOnScreen(moved) && Math.abs(newBox.x0 - oldBox.x0) > 40, { avant: oldBox, apres: newBox, ecran: moved });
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
    // Fenetre mesuree loin du bord du brouillard : marge 24 = 19 + 5 (36 avant le 2026-11-21 ; avec la fenetre de 19 cases
    // et l'Hotel de ville a 21, plus aucun point isole dans +/- 36).
    const inner = { x0: f.minX + 24, x1: f.minX + f.width - 24, z0: f.minZ + 24, z1: f.minZ + f.height - 24 };
    // Isole : aucun disque de vision d'une autre source du joueur ne touche la fenetre mesuree (carre de 19 cases autour ;
    // distance exacte au carre depuis le 2026-11-21 : le cercle englobant, trop prudent avec les rayons x 1,40, ne laissait
    // plus aucune place sur la carte de reference).
    const others = w.entities.filter((e) => e.alive && e.team === 'player' && e !== h);
    const toWindow = (o, x, z) => Math.hypot(Math.max(Math.abs(o.x - x) - 19, 0), Math.max(Math.abs(o.z - z) - 19, 0));
    let spot = null;
    for (let d = 25; d <= 90 && !spot; d += 2.5) for (let i = 0; i < 48 && !spot; i++) {
      const a = (i / 48) * Math.PI * 2; const x = Math.round(h.x + Math.cos(a) * d) + 0.5, z = Math.round(h.z + Math.sin(a) * d) + 0.5;
      if (x < inner.x0 || x > inner.x1 || z < inner.z0 || z > inner.z1) continue;
      if (others.every((o) => toWindow(o, x, z) > visionRadiusOf(o) + 1)) spot = { x, z, autres: others.length };
    }
    if (!spot) return { echec: true, heros: [h.x, h.z], fenetre: inner, sources: others.map((o) => [o.unitId, +o.x.toFixed(0), +o.z.toFixed(0), visionRadiusOf(o)]) };
    h.x = h.prevX = spot.x; h.z = h.prevZ = spot.z;
    w.issueCommand({ kind: 'stop', entityIds: [h.id] });
    spot.r = visionRadiusOf(h);
    return spot;
  });
  check('Paladin isole trouve (aucun disque de vision d une autre source du joueur dans la fenetre mesuree)', !iso.echec, iso);
  if (!iso.echec) {
    await L.setView(p, { targetX: iso.x, targetZ: iso.z, viewHeight: 30, yawDeg: 18, pitchDeg: 70 });
    await L.wait(p, 4000);
    const vis = await p.evaluate((r) => {
      const f = window.__fog, h = window.__hero();
      const old = 11.7; let wrongIn = 0, wrongOut = 0, ring = 0, ringSeen = 0, seen = 0, seenOld = 0, shownIn = 0, shownInSeen = 0, maxSeen = 0;
      for (let cz = Math.floor(h.z - 19); cz <= Math.floor(h.z + 19); cz++) for (let cx = Math.floor(h.x - 19); cx <= Math.floor(h.x + 19); cx++) {
        const x = cx + 0.5, z = cz + 0.5; const d = Math.hypot(x - h.x, z - h.z); const v = f.isVisible(x, z);
        if (v) { seen++; maxSeen = Math.max(maxSeen, d); }
        if (d <= old) seenOld++;
        if (d <= r && !v) wrongIn++;
        if (d > r && v) wrongOut++;
        if (d > old && d <= r) { ring++; if (v) ringSeen++; }
        // Champ AFFICHE (texture, R = 255 visible) apres les transitions.
        if (d <= r - 0.6) { shownIn++; const i = (Math.floor(z - f.minZ) * f.width + Math.floor(x - f.minX)) * 4; if (f.texture.image.data[i] === 255) shownInSeen++; }
      }
      return { r, hero: [h.x, h.z], seen, seenOld, ring, ringSeen, wrongIn, wrongOut, maxSeen: +maxSeen.toFixed(2), shownIn, shownInSeen };
    }, iso.r);
    await p.screenshot({ path: L.OUT + 'vision-paladin-isole.png' });
    check('Paladin isole : cases visibles = centres a 16,38 cases au plus (aucune en trop ni en moins) ; anneau 11,7 a 16,38 (hors vision avant) entierement visible ; surface ~1,96 fois l ancienne',
      vis.wrongIn === 0 && vis.wrongOut === 0 && vis.ring > 100 && vis.ringSeen === vis.ring && vis.r === 16.38 && vis.maxSeen <= vis.r && vis.maxSeen > vis.r - 0.5, vis);
    check('brouillard affiche : apres ses transitions habituelles, le champ affiche est visible sur tout le disque de 16,38 cases', vis.shownInSeen === vis.shownIn, { shownIn: vis.shownIn, shownInSeen: vis.shownInSeen });
  }
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
