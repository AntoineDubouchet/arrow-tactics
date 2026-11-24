// Tests EN JEU du deplacement lisse de la camera (2026-11-24, G71, render/cameraGlide.ts), run reelle graine 12345,
// carte de reference. La camera est mesuree EN MOUVEMENT : position de la cible relevee a chaque image.
//  - defilement par le bord : mise en mouvement progressive (aucun saut de vitesse), vitesse de croisiere inchangee
//    (900 px d'ecran par seconde), trajet conforme au modele quelle que soit la cadence du navigateur de test ;
//  - arret : court, sans longue glissade, puis immobilite complete ;
//  - demi-tour : vitesse continue, jamais au-dela de la croisiere, aucune oscillation ;
//  - recentrage (Espace) et clic sur la minimap pendant l'elan : la camera reste au point pose, sans derive ;
//  - perte du focus et menu Pause : mouvement annule aussitot ;
//  - survol du HUD (minimap) : aucun deplacement ; glisser (clic gauche + droit) : exact, sans elan ensuite.
// Usage : node tests/run-game.mjs camera-lisse
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1300) : ''}`); };

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  // Releve : position de la cible de la camera a chaque image (temps reel).
  await p.evaluate(() => {
    window.__camLog = null;
    const tick = (t) => { if (window.__camLog && window.__R) { const v = window.__R.getViewState(); window.__camLog.push([t, v.targetX, v.targetZ]); } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const start = () => p.evaluate(() => { window.__camLog = []; });
  const stop = () => p.evaluate(() => { const l = window.__camLog; window.__camLog = null; return l; });
  const view = () => p.evaluate(() => window.__R.getViewState());
  const steps = (log) => log.slice(1).map((s, i) => ({ dt: (s[0] - log[i][0]) / 1000, d: Math.hypot(s[1] - log[i][1], s[2] - log[i][2]), t: (s[0] - log[0][0]) / 1000 }));
  const path = (log) => steps(log).reduce((n, s) => n + s.d, 0);
  // Vitesses sur des fenetres glissantes d'au moins 0,15 s : l'horloge des images du navigateur de test est
  // irreguliere (une image longue suivie d'une courte), une vitesse image par image n'y a pas de sens. `axis` :
  // vitesse signee le long de cet axe ; absent : vitesse scalaire.
  const windowed = (log, axis, win = 0.15) => {
    const out = [];
    for (let i = 0; i < log.length; i++) {
      let j = i + 1;
      while (j < log.length && (log[j][0] - log[i][0]) / 1000 < win) j++;
      if (j >= log.length) break;
      const dt = (log[j][0] - log[i][0]) / 1000;
      const dx = log[j][1] - log[i][1], dz = log[j][2] - log[i][2];
      out.push((axis ? dx * axis.x + dz * axis.z : Math.hypot(dx, dz)) / dt);
    }
    return out;
  };
  // Camera au centre du camp (loin des bords du monde), unites du monde par px d'ecran.
  await p.keyboard.press('Space'); await L.wait(p, 300);
  const v0 = await view();
  const scale = v0.viewHeight / 900;
  const cruise = 900 * scale;
  const TAU = 0.07, TAU_STOP = 0.045;
  const centre = { x: 800, y: 380 };
  await p.mouse.move(centre.x, centre.y); await L.wait(p, 300);

  // 1. Mise en mouvement par le bord gauche.
  await start();
  await L.wait(p, 150);
  await p.mouse.move(2, 380);
  await L.wait(p, 900);
  const up = await stop();
  const sUp = steps(up);
  const first = sUp.findIndex((s) => s.d > 1e-6);
  const moving = sUp.slice(first);
  const speeds = moving.map((s) => s.d / s.dt);
  // Modele : distance apres T secondes de commande = croisiere x (T - tau (1 - e^(-T/tau))). La commande a commence
  // au plus une image avant le premier deplacement releve.
  const T = moving.reduce((n, s) => n + s.dt, 0);
  const model = (t) => cruise * (t - TAU * (1 - Math.exp(-t / TAU)));
  const travelled = moving.reduce((n, s) => n + s.d, 0);
  const late = speeds.slice(Math.ceil(speeds.length * 0.6));
  const plateau = late.reduce((n, v) => n + v, 0) / late.length;
  const maxFrame = Math.max(...sUp.map((s) => s.dt));
  const wUp = windowed(up.slice(first));
  // Croisiere : mediane des fenetres de la fin du releve (une moyenne d'images isolees est faussee par leur irregularite).
  const lateW = [...wUp.slice(Math.ceil(wUp.length * 0.6))].sort((x, y) => x - y);
  const cruiseSeen = lateW[Math.floor(lateW.length / 2)];
  // Debut : distance parcourue pendant les ~0,1 premieres secondes de mouvement, rapportee a la croisiere.
  let early = 0, earlyT = 0;
  for (const s of moving) { if (earlyT >= 0.1) break; early += s.d; earlyT += s.dt; }
  check('bord gauche : la camera part des la commande, sa vitesse monte progressivement (premier dixieme de seconde a moins de 70 % de la croisiere, la vitesse d une fenetre ne depasse jamais la croisiere), croisiere = 900 px/s d ecran, distance conforme au modele (constante 0,07 s)',
    first >= 0 && speeds[0] < cruise * 0.9 && early / earlyT < cruise * 0.7 && Math.max(...wUp) <= cruise * 1.08 && Math.abs(cruiseSeen - cruise) < cruise * 0.06 && travelled > model(T - 0.07) * 0.9 && travelled < model(T + 0.07) * 1.1,
    { cruise: +cruise.toFixed(2), croisiereMesuree: +cruiseSeen.toFixed(2), premiere: +speeds[0].toFixed(2), debut: +(early / earlyT).toFixed(2), maxFenetre: +Math.max(...wUp).toFixed(2), duree: +T.toFixed(2), parcouru: +travelled.toFixed(2), modele: +model(T).toFixed(2), imageMaxMs: Math.round(maxFrame * 1000), images: sUp.length });

  // 2. Arret : curseur ramene au centre.
  await start();
  await p.mouse.move(centre.x, centre.y);
  await L.wait(p, 700);
  const down = await stop();
  const sDown = steps(down);
  const glide = path(down);
  const lastMove = sDown.reduce((t, s) => (s.d > 1e-6 ? s.t : t), 0);
  const still = sDown.filter((s) => s.t > 0.45).every((s) => s.d === 0);
  check('arret : glisse courte (de l ordre de croisiere x 0,045 s, moins de 0,1 s de croisiere), plus aucun mouvement apres 0,45 s',
    glide > 0 && glide < cruise * 0.1 && lastMove < 0.45 && still, { glisse: +glide.toFixed(3), attendu: +(cruise * TAU_STOP).toFixed(3), dernierMouvementS: +lastMove.toFixed(2) });

  // 3. Demi-tour : bord gauche puis bord droit (hors HUD : y = 380).
  await p.mouse.move(2, 380); await L.wait(p, 600);
  const before = await view();
  await start();
  await L.wait(p, 220);
  await p.mouse.move(1597, 380);
  await L.wait(p, 900);
  const turn = await stop();
  const after = await view();
  // Axe du defilement horizontal : direction du deplacement en croisiere avant le demi-tour (camera pivotee).
  const sTurn = steps(turn);
  const axis = { x: (after.targetX - before.targetX), z: (after.targetZ - before.targetZ) };
  const an = Math.hypot(axis.x, axis.z) || 1;
  const vAlong = windowed(turn, { x: axis.x / an, z: axis.z / an });
  const settled = vAlong.slice(Math.ceil(vAlong.length * 0.6));
  const rises = vAlong.every((v, i, a) => i === 0 || v >= a[i - 1] - cruise * 0.3);
  const signChanges = vAlong.filter((v, i, a) => i > 0 && (v > 0) !== (a[i - 1] > 0)).length;
  const median = (list) => [...list].sort((x, y) => x - y)[Math.floor(list.length / 2)];
  check('demi-tour : la vitesse le long de l axe passe continument de -croisiere a +croisiere, sans depasser la croisiere ni osciller',
    // Une image longue du navigateur de test (plus de 0,1 s : duree bornee par le jeu) ne peut que RALENTIR une fenetre : les bornes hautes sont strictes, les basses tolerantes.
    Math.min(...vAlong) >= -cruise * 1.08 && Math.max(...vAlong) <= cruise * 1.08 && vAlong[0] < -cruise * 0.3 && signChanges === 1 && rises && median(settled) > cruise * 0.8 && sTurn.length > 5,
    { debut: +vAlong[0].toFixed(2), finMediane: +median(settled).toFixed(2), max: +Math.max(...vAlong).toFixed(2), min: +Math.min(...vAlong).toFixed(2), changementsDeSigne: signChanges });

  // 4. Recentrage pendant l'elan : curseur au centre puis Espace aussitot.
  const hall = await p.evaluate(() => { const h = window.__world.entities.find((e) => e.alive && e.team === 'player' && e.unitId === 'townhall'); return { x: h.x, z: h.z }; });
  await p.mouse.move(centre.x, centre.y);
  await p.keyboard.press('Space');
  await start(); await L.wait(p, 500);
  const spaceLog = await stop();
  const vs = await view();
  check('Espace pendant l elan : camera sur l Hotel de ville, immobile ensuite (aucun retour ni derive)', Math.hypot(vs.targetX - hall.x, vs.targetZ - hall.z) < 0.05 && path(spaceLog) < 1e-6, { vue: [vs.targetX, vs.targetZ], hall, derive: path(spaceLog) });

  // 5. Clic sur la minimap pendant l'elan.
  await p.mouse.move(2, 380); await L.wait(p, 400);
  const disc = await p.evaluate(() => { const r = document.querySelector('.minimap-disc').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; });
  await p.mouse.move(disc.x + disc.r * 0.3, disc.y - disc.r * 0.25);
  await p.mouse.down(); await p.mouse.up();
  const clicked = await view();
  await start(); await L.wait(p, 500);
  const miniLog = await stop();
  const vm = await view();
  check('clic sur la minimap pendant l elan : la camera va au point clique et y reste (aucune derive, survol du disque sans defilement)', Math.hypot(vm.targetX - clicked.targetX, vm.targetZ - clicked.targetZ) < 1e-6 && path(miniLog) < 1e-6 && Math.hypot(clicked.targetX - hall.x, clicked.targetZ - hall.z) > 2,
    { clique: [clicked.targetX, clicked.targetZ], apres: [vm.targetX, vm.targetZ] });

  // 6. Perte du focus pendant le defilement : arret immediat, aucun mouvement ensuite.
  await p.keyboard.press('Space'); await p.mouse.move(2, 380); await L.wait(p, 500);
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  await start(); await L.wait(p, 400);
  const blurLog = await stop();
  check('perte du focus pendant le defilement : mouvement annule aussitot (aucun deplacement sur les images suivantes)', path(blurLog) < 1e-6 && blurLog.length > 3, { derive: path(blurLog), images: blurLog.length });

  // 7. Menu Pause pendant le defilement.
  await p.mouse.move(centre.x, centre.y); await p.mouse.move(2, 380); await L.wait(p, 500);
  await p.keyboard.press('Escape'); await L.wait(p, 60);
  await start(); await L.wait(p, 400);
  const pauseLog = await stop();
  const paused = await p.evaluate(() => !!document.querySelector('.screen-overlay--visible'));
  check('menu Pause pendant le defilement : mouvement annule, camera immobile sous le menu', paused && path(pauseLog) < 1e-6, { paused, derive: path(pauseLog) });
  await p.keyboard.press('Escape'); await L.wait(p, 300);

  // 8. Glisser (clic gauche + droit) : exact, sans elan.
  await p.mouse.move(centre.x, centre.y); await L.wait(p, 400);
  const d0 = await view();
  await p.mouse.down({ button: 'left' }); await p.mouse.down({ button: 'right' });
  await p.mouse.move(centre.x + 60, centre.y, { steps: 6 });
  await p.mouse.move(centre.x + 120, centre.y, { steps: 6 });
  const d1 = await view();
  await p.mouse.up({ button: 'right' }); await p.mouse.up({ button: 'left' });
  await start(); await L.wait(p, 400);
  const dragLog = await stop();
  const moved = Math.hypot(d1.targetX - d0.targetX, d1.targetZ - d0.targetZ);
  check('glisser (clic gauche + droit) de 120 px : la camera se deplace exactement de 120 px d ecran (meme facteur qu avant), aucun mouvement apres le relachement',
    Math.abs(moved - 120 * scale) < 120 * scale * 0.02 && path(dragLog) < 1e-6, { deplacement: +moved.toFixed(3), attendu: +(120 * scale).toFixed(3), apres: path(dragLog) });
  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
  process.exit(failures ? 1 : 0);
})();
