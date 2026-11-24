// Tests cibles SANS NAVIGATEUR du lissage du defilement de la camera (2026-11-24, G71, render/cameraGlide.ts) :
// mise en mouvement progressive et immediate, vitesse de croisiere exacte, meme trajet a toutes les cadences
// d'affichage, arret court sans glissade, changement de direction sans depassement ni oscillation, annulation
// immediate (pause, perte du focus, recentrage), image tres longue bornee.
// Usage : node --import ../ts-register.mjs camera-glide.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { CameraGlide, CAMERA_GLIDE } = await import(SRC + 'render/cameraGlide.ts');
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
const SPEED = 900;

/** Scenario : `hold` s de commande vers la droite, puis `rest` s sans commande, a `hz` images par seconde. */
function run(hz: number, hold: number, rest: number) {
  const g = new CameraGlide();
  const dt = 1 / hz;
  let x = 0; const xs: number[] = []; const vs: number[] = [];
  const nHold = Math.round(hold * hz), nRest = Math.round(rest * hz);
  for (let i = 0; i < nHold + nRest; i++) { x += g.step(i < nHold ? SPEED : 0, 0, dt).dx; xs.push(x); vs.push(g.vx); }
  return { x, xs, vs, nHold, g, dt };
}

{
  const r = run(240, 1, 0.5);
  const at = (s: number) => r.vs[Math.round(s * 240) - 1]!;
  const increasing = r.vs.slice(0, r.nHold).every((v, i, a) => i === 0 || v >= a[i - 1]!);
  check('mise en mouvement : la vitesse croit des la premiere image, sans saut (jamais plus de 6 % de la vitesse de croisiere gagnes en une image a 240 i/s), 50 % a 0,05 s, plus de 90 % a 0,2 s, croisiere a 900 px/s exactement, jamais depassee',
    r.vs[0]! > 0 && r.vs[0]! < SPEED * 0.06 && increasing && at(0.05) > SPEED * 0.45 && at(0.05) < SPEED * 0.6 && at(0.2) > SPEED * 0.9 && Math.abs(at(1) - SPEED) < 0.01 && Math.max(...r.vs) <= SPEED + 1e-9,
    { premiere: +r.vs[0]!.toFixed(1), a50ms: +at(0.05).toFixed(0), a200ms: +at(0.2).toFixed(0), a1s: +at(1).toFixed(2) });
  const stopV = r.vs.slice(r.nHold);
  const stopped = stopV.findIndex((v) => v === 0);
  const glide = r.x - r.xs[r.nHold - 1]!;
  check('arret : la vitesse decroit sans rebond, nulle (exactement 0) en moins de 0,3 s, glisse de moins de 45 px d ecran a 900 px/s',
    stopV.every((v, i, a) => v >= 0 && (i === 0 || v <= a[i - 1]!)) && stopped >= 0 && stopped / 240 < 0.3 && glide > 20 && glide < 45 && !r.g.moving, { arretEn: +(stopped / 240).toFixed(3), glisse: +glide.toFixed(1) });
}

{
  // Meme commande (0,6 s puis arret) a 30, 60, 144 et 240 images par seconde : meme distance.
  const d = [30, 60, 144, 240].map((hz) => +run(hz, 0.6, 0.6).x.toFixed(2));
  check('cadence d affichage : meme distance parcourue a 30, 60, 144 et 240 images par seconde (ecart < 0,5 %)', Math.max(...d) - Math.min(...d) < Math.max(...d) * 0.005, d);
}

{
  // Changement de direction : droite puis gauche, et droite puis bas.
  const g = new CameraGlide(); const dt = 1 / 240;
  for (let i = 0; i < 240; i++) g.step(SPEED, 0, dt);
  const vs: number[] = [];
  for (let i = 0; i < 240; i++) { g.step(-SPEED, 0, dt); vs.push(g.vx); }
  const monotone = vs.every((v, i, a) => i === 0 || v <= a[i - 1]! + 1e-9);
  const g2 = new CameraGlide();
  for (let i = 0; i < 240; i++) g2.step(SPEED, 0, dt);
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i < 240; i++) { g2.step(0, SPEED, dt); xs.push(g2.vx); ys.push(g2.vy); }
  check('changement de direction : demi-tour sans oscillation (vitesse monotone de +900 a -900, jamais au-dela), virage a angle droit continu (une composante s eteint, l autre monte, aucune ne depasse 900)',
    monotone && Math.min(...vs) >= -SPEED - 1e-9 && Math.abs(vs[vs.length - 1]! + SPEED) < 0.01
    && xs.every((v, i, a) => v >= -1e-9 && (i === 0 || v <= a[i - 1]! + 1e-9)) && ys.every((v, i, a) => v <= SPEED + 1e-9 && (i === 0 || v >= a[i - 1]! - 1e-9)), { fin: +vs[vs.length - 1]!.toFixed(2) });
}

{
  const g = new CameraGlide();
  for (let i = 0; i < 120; i++) g.step(SPEED, SPEED, 1 / 120);
  const moving = g.moving;
  g.stop();
  const after = g.step(0, 0, 1 / 120);
  const g2 = new CameraGlide();
  const long = g2.step(SPEED, 0, 5);
  check('annulation immediate (stop) : plus aucun deplacement ensuite ; image tres longue (5 s) : deplacement borne a celui de 0,1 s',
    moving && !g.moving && after.dx === 0 && after.dy === 0 && long.dx > 0 && long.dx <= SPEED * CAMERA_GLIDE.maxFrameSeconds, { apresStop: after, imageLongue: +long.dx.toFixed(1) });
  check('reglages : mise en mouvement 0,07 s, arret 0,045 s (PROVISOIRES)', CAMERA_GLIDE.accelSeconds === 0.07 && CAMERA_GLIDE.stopSeconds === 0.045);
}

console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
