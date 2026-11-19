// Tests cibles SANS NAVIGATEUR du brouillard par tuiles (2026-11-18, grand monde) : apres la premiere mise a jour,
// FogOfWar ne reprend que les tuiles actives ; il doit rester identique, a l'octet pres et a chaque image, au
// parcours complet (`fullScan`) : etat de jeu, ensembles retenus et connus, cibles, valeurs affichees, vitesses,
// texture. Aller-retour du Heros sur la grille du grand monde (468 x 468), sources qui apparaissent et disparaissent
// (grille de reference 144 x 144), pas variables, pauses, source contre le bord. Rendu seul (render/fogOfWar.ts,
// three.js sans WebGL).
// Usage : node --import ../ts-register.mjs brouillard-tuiles.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { FogOfWar } = await import(SRC + 'render/fogOfWar.ts');
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 700) : ''}`); };
const FIELDS = ['state', 'pixels', 'held', 'holdLeft', 'graceLeft', 'known', 'targetVis', 'shownVis', 'rateVis', 'targetKnown', 'shownKnown', 'rateKnown', 'targetState', 'shownState', 'rateState'];

function compare(label: string, size: number, frames: number, sources: (k: number) => { x: number; z: number; radius: number }[], dt: (k: number) => number, explore?: [number, number, number]): void {
  const A = new FogOfWar(size, size), B = new FogOfWar(size, size);
  B.fullScan = true;
  if (explore) { A.exploreDisc(...explore); B.exploreDisc(...explore); }
  let diff = '';
  let tA = 0, tB = 0;
  for (let k = 0; k < frames && !diff; k++) {
    const src = sources(k);
    let t = performance.now(); A.update(src, dt(k)); tA += performance.now() - t;
    t = performance.now(); B.update(src, dt(k)); tB += performance.now() - t;
    for (const key of FIELDS) {
      const a = (A as any)[key], b = (B as any)[key];
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { diff = `${key}[${i}] image ${k} : ${a[i]} != ${b[i]}`; break; }
      if (diff) break;
    }
  }
  check(`${label} (${frames} images) : par tuiles = parcours complet`, !diff, { diff, tuilesMsParImage: +(tA / frames).toFixed(3), completMsParImage: +(tB / frames).toFixed(3) });
}

const hall = { x: 0.5, z: 0.5, radius: 18 };
compare('grand monde 468 x 468 : Heros aller-retour jusqu\'a ~200 cases, Villageois au camp, pauses, pas variables', 468, 900, (k) => {
  const p = k < 450 ? k : 900 - k;
  const hero = { x: 0.5 + p * 0.38, z: 0.5 - p * 0.22, radius: 9 };
  const v1 = { x: 6 * Math.cos(k / 30), z: 6 * Math.sin(k / 30), radius: 6 };
  const v2 = { x: -10 + 3 * Math.sin(k / 17), z: 8, radius: 6 };
  return k % 97 < 3 ? [hall, v1] : [hall, hero, v1, v2];
}, (k) => (k % 200 > 180 ? 0 : 1 / 60 + (k % 7) * 0.004), [0.5, 0.5, 25]);
compare('reference 144 x 144 : sources qui apparaissent et disparaissent', 144, 600, (k) => {
  const out = [hall];
  if (k % 120 < 70) out.push({ x: -30 + (k % 120) * 0.5, z: 20, radius: 9 });
  if (k % 50 < 10) out.push({ x: 40, z: -40, radius: 6 });
  return out;
}, () => 1 / 60);
compare('bord de grille : source contre le bord, source hors grille', 96, 300, (k) => [{ x: -47 + (k % 40) * 0.1, z: 46 - (k % 30) * 0.1, radius: 9 }, { x: 60, z: 60, radius: 4 }], () => 1 / 30);

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
