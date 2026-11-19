// Tests cibles SANS NAVIGATEUR de la boucle a pas fixe (core/loop.ts, 2026-11-19, temps de partie au lancement) :
// horloge et images simulees (requestAnimationFrame et performance.now remplaces). Il verifie :
//  - pas de 1/30 s, au plus 0,25 s compte entre deux images (MAX_FRAME_DELTA) et 8 pas par image : une image de
//    plusieurs secondes (chargement) ne fait pas rattraper le temps ;
//  - pause (timeScale 0) : aucun pas, rien d'accumule ; reprise + start() (lancement d'une partie, main.ts) :
//    l'horloge repart de cet instant, la premiere image ne compte que le temps ecoule depuis la reprise ;
//  - horodatage d'image ANTERIEUR a l'heure prise par start() (image prevue avant un long travail du fil principal,
//    observe : -300 ms) : aucun temps negatif, la partie avance des l'image suivante au rythme reel (avant la
//    correction : accumulateur negatif, 28 pas au lieu de 30 dans la seconde qui suit).
// Usage : node --import ../ts-register.mjs boucle-horloge.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };

// Horloge et images simulees.
let clock = 0;
let pending: ((now: number) => void) | null = null;
const g = globalThis as unknown as { requestAnimationFrame: (cb: (now: number) => void) => number; cancelAnimationFrame: (id: number) => void; performance: { now: () => number } };
g.requestAnimationFrame = (cb) => { pending = cb; return 1; };
g.cancelAnimationFrame = () => { pending = null; };
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true, writable: true });
/** Une image : horodatage `stamp` (par defaut l'heure courante). */
const frame = (stamp = clock): void => { const cb = pending; pending = null; cb?.(stamp); };

// `LOOP_SOURCE` (chemin d'une autre version de core/loop.ts) : verifier que le test detecte un defaut.
const { Loop } = await import(process.env.LOOP_SOURCE ? new URL('file:///' + process.env.LOOP_SOURCE.replace(/\\/g, '/')).href : SRC + 'core/loop.ts');
const { SIM_STEP, MAX_FRAME_DELTA } = await import(SRC + 'config/constants.ts');
let steps = 0;
const loop = new Loop(() => { steps++; }, () => undefined);

// 1. Rythme normal : 60 images de 1/60 s = 1 s = 30 pas.
clock = 1000; loop.start();
for (let i = 0; i < 60; i++) { clock += 1000 / 60; frame(); }
check(`rythme normal : 30 pas pour 1 s (${steps})`, Math.abs(steps - 30) <= 1, { steps, SIM_STEP });

// 2. Image de 5 s (chargement pendant la partie) : plafond, pas de rattrapage.
steps = 0; clock += 5000; frame();
check(`image de 5 s : au plus ${Math.floor(MAX_FRAME_DELTA / SIM_STEP)} pas (temps plafonne a ${MAX_FRAME_DELTA} s, ${steps})`, steps <= 8 && steps <= Math.ceil(MAX_FRAME_DELTA / SIM_STEP), { steps });

// 3. Pause pendant un chargement de 20 s (images de 1 s), puis reprise au retrait : start() + timeScale 1.
loop.timeScale = 0; steps = 0;
for (let i = 0; i < 20; i++) { clock += 1000; frame(); }
const paused = steps;
loop.stop(); loop.start(); loop.timeScale = 1;
clock += 10; frame();
const atFirst = steps;
for (let i = 0; i < 59; i++) { clock += 1000 / 60; frame(); }
check(`pause de 20 s : ${paused} pas ; reprise : ${atFirst} pas a la premiere image (10 ms apres), ${steps} apres ~1 s`, paused === 0 && atFirst <= 1 && Math.abs(steps - 30) <= 1, { paused, atFirst, steps });

// 4. Horodatage d'image anterieur de 300 ms a la reprise (derniere image de chargement longue).
loop.timeScale = 0; clock += 300;
loop.stop(); loop.start(); loop.timeScale = 1; steps = 0;
frame(clock - 300);
const stale = steps;
clock += 1000 / 60; frame();
for (let i = 0; i < 59; i++) { clock += 1000 / 60; frame(); }
check(`horodatage d'image 300 ms avant la reprise : ${stale} pas a cette image, puis ${steps} pas en 1 s (rythme reel, partie non figee)`, stale === 0 && Math.abs(steps - 30) <= 1, { stale, steps });

// 5. Temps de partie au rythme reel sur 10 s apres une reprise (images de 1/60 s).
steps = 0;
for (let i = 0; i < 600; i++) { clock += 1000 / 60; frame(); }
check(`10 s de partie : ${steps} pas (300 attendus)`, Math.abs(steps - 300) <= 1, { steps });

if (failures) { console.log(`${failures} ECHEC(S)`); process.exit(1); }
console.log('tout OK');
