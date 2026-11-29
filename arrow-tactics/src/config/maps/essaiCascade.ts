import { hash2 } from './proceduralNoise';
import type { RiverCourse } from './proceduralWater';

/**
 * ESSAI (recherche, passe « eau » du 2026-11-26, demande d'Antoine : « une cascade cartoon sur un vrai denivele ») :
 * SITE D'ESSAI D'UNE CASCADE, option de monde `cascade` (config/essaiMonde.ts). L'eau generee reste dans les basses
 * terres (proceduralWater.ts evite tout relief) : aucune riviere ne change de niveau. Ce module pose donc UN site, a la
 * suite de la generation de l'eau et avant les forets, les camps et les decors (qui evitent alors l'eau nouvelle) :
 *
 *  - sur un plateau, une SOURCE (petite mare) et un RUISSEAU de trois cases de large qui coule jusqu'au bord d'une
 *    falaise droite ;
 *  - au pied de la falaise, un BASSIN ; l'eau en ressort par un EMISSAIRE qui rejoint l'eau la plus proche dans l'axe
 *    (riviere ou lac), ou finit dans une mare ;
 *  - un GUE sur l'emissaire : la bande de basses terres le long de la falaise reste franchissable a pied.
 *
 * La chute elle-meme est du rendu (render/essaiCascade.ts) : pour la simulation, le ruisseau et le bassin sont de
 * l'eau profonde (infranchissable), la falaise reste une falaise. Pur et deterministe.
 */
export interface CascadeSite {
  /** Milieu de la levre (arete de la falaise par ou l'eau tombe), cases, repere du monde. */
  x: number;
  z: number;
  /** Direction de la chute (vers le bassin), cardinale. */
  dx: number;
  dz: number;
  /** Largeur de la chute (cases) et niveau du plateau. */
  width: number;
  level: number;
  /** Centre et rayon du bassin (cases). */
  pool: { x: number; z: number; r: number };
}

export interface CascadeInput {
  seed: number;
  size: number;
  inMap: Uint8Array;
  /** Niveau des cases plates, -1 pour une pente (collines lisses comprises). */
  flat: Int8Array;
  passE: Uint8Array;
  passS: Uint8Array;
  /** Eau profonde et gues, MODIFIES sur place. */
  water: Uint8Array;
  ford: Uint8Array;
  /** Cours d'eau (rendu du courant), completes sur place. */
  rivers: RiverCourse[];
  /** Site prepare par le relief (proceduralReliefCollines.ts : promontoire de trois niveaux), en cases de grille. */
  site?: { x: number; z: number; dx: number; dz: number; level: number; stream: number } | null;
}

/** Distance au camp (cases) : pas plus pres, pas plus loin, distance preferee. */
const NEAR = 46;
const FAR = 135;
const IDEAL = 75;
/** Rayon de la source, rayon du bassin (cases). La longueur du ruisseau (de la source a la levre) depend du site :
 *  voir ESSAIS. */
const SOURCE_RADIUS = 2.2;
const POOL_RADIUS = 3.4;
/** Emissaire : eau cherchee jusqu'a cette distance (cases) dans l'axe ; sinon, longueur de l'emissaire vers sa mare. */
const OUTFLOW_SEARCH = 30;
const OUTFLOW_FREE = 11;

export function placeCascade(input: CascadeInput): CascadeSite | null {
  const { seed, size, inMap, flat, passE, passS, water, ford, rivers } = input;
  const half = size / 2;
  const N = size * size;
  const at = (x: number, z: number): number => (x < 0 || z < 0 || x >= size || z >= size ? -1 : z * size + x);
  const flatAt = (x: number, z: number): number => { const i = at(x, z); return i < 0 || !inMap[i] ? -2 : flat[i]!; };
  const wetAt = (x: number, z: number): boolean => { const i = at(x, z); return i >= 0 && (water[i] === 1 || ford[i] === 1); };
  const pass = (a: number, b: number): boolean => (b === a + 1 ? passE[a] === 1 : b === a - 1 ? passE[b] === 1 : b === a + size ? passS[a] === 1 : passS[b] === 1);

  // Recherche par exigences decroissantes : d abord une falaise de DEUX niveaux ou plus (une vraie chute), avec un long
  // ruisseau puis un court ; a defaut, une falaise d un niveau.
  const ESSAIS = [{ min: 2, stream: 8 }, { min: 2, stream: 5 }, { min: 2, stream: 4 }, { min: 1, stream: 8 }, { min: 1, stream: 5 }] as const;
  let best: { x: number; z: number; dx: number; dz: number; level: number; reach: number; score: number; stream: number } | null = null;
  // Site prepare par le relief (promontoire) : pas de recherche ; seule l'eau deja presente dans l'axe est cherchee.
  if (input.site) {
    const st = input.site;
    let reach = 0;
    for (let k = 9; k <= OUTFLOW_SEARCH; k++) {
      if (flatAt(st.x + st.dx * k, st.z + st.dz * k) !== 0) break;
      if (wetAt(st.x + st.dx * k, st.z + st.dz * k)) { reach = k; break; }
    }
    best = { x: st.x, z: st.z, dx: st.dx, dz: st.dz, level: st.level, reach, score: 0, stream: st.stream };
  }
  for (const essai of ESSAIS) {
  if (best) break;
  const STREAM = essai.stream;
  const wide = STREAM >= 8 ? 4 : 3;
  for (let i = 0; i < N; i++) {
    const L = flat[i]!;
    if (!inMap[i] || L < essai.min) continue;
    const x = i % size, z = (i - x) / size;
    const d = Math.hypot(x - half, z - half);
    if (d < NEAR || d > FAR) continue;
    for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
      const j = at(x + dx, z + dz);
      if (j < 0 || flatAt(x + dx, z + dz) !== 0 || pass(i, j)) continue;
      const tx = -dz, tz = dx;
      let ok = true;
      // Falaise droite sur 5 cases ; plateau plat et sec derriere (ruisseau et source) ; basses terres plates et
      // seches devant (bassin).
      for (let t = -2; t <= 2 && ok; t++) {
        const a = at(x + tx * t, z + tz * t), b = at(x + tx * t + dx, z + tz * t + dz);
        if (a < 0 || b < 0 || flatAt(x + tx * t, z + tz * t) !== L || flatAt(x + tx * t + dx, z + tz * t + dz) !== 0 || pass(a, b)) ok = false;
      }
      for (let k = 0; k <= STREAM + 3 && ok; k++) for (let t = -wide; t <= wide && ok; t++) if (flatAt(x - dx * k + tx * t, z - dz * k + tz * t) !== L || wetAt(x - dx * k + tx * t, z - dz * k + tz * t)) ok = false;
      for (let k = 1; k <= 8 && ok; k++) for (let t = -5; t <= 5 && ok; t++) if (flatAt(x + dx * k + tx * t, z + dz * k + tz * t) !== 0 || wetAt(x + dx * k + tx * t, z + dz * k + tz * t)) ok = false;
      if (!ok) continue;
      // Eau existante dans l'axe (emissaire), sur un terrain plat et bas tout du long.
      let reach = 0;
      for (let k = 9; k <= OUTFLOW_SEARCH; k++) {
        const f = flatAt(x + dx * k, z + dz * k);
        if (f !== 0) break;
        if (wetAt(x + dx * k, z + dz * k)) { reach = k; break; }
      }
      // Preferences : haute falaise, face au sud (visible de la camera de depart) ou de cote, emissaire qui rejoint
      // une eau existante, distance au camp proche de IDEAL.
      const score = L * 40 + (dz === 1 ? 30 : dz === 0 ? 12 : 0) + (reach > 0 ? 18 : 0) - Math.abs(d - IDEAL) * 0.35 + hash2(seed + 901, x, z) * 2;
      if (!best || score > best.score) best = { x, z, dx, dz, level: L, reach, score, stream: STREAM };
    }
  }
  }
  if (!best) return null;

  const { x, z, dx, dz, level, reach, stream: STREAM } = best;
  const tx = -dz, tz = dx;
  const wx = (gx: number) => gx - half + 0.5, wz = (gz: number) => gz - half + 0.5;
  const fill = (cx: number, cz: number, r: number, wantLevel: number) => {
    for (let oz = -Math.ceil(r); oz <= Math.ceil(r); oz++) for (let ox = -Math.ceil(r); ox <= Math.ceil(r); ox++) {
      if (ox * ox + oz * oz > r * r) continue;
      const i = at(Math.round(cx) + ox, Math.round(cz) + oz);
      if (i >= 0 && inMap[i] && flat[i] === wantLevel) { water[i] = 1; ford[i] = 0; }
    }
  };
  // Source et ruisseau (plateau) : trois cases de large, de la source a la levre.
  const sx = x - dx * STREAM, sz = z - dz * STREAM;
  fill(sx, sz, SOURCE_RADIUS, level);
  for (let k = 0; k <= STREAM; k++) for (let t = -1; t <= 1; t++) { const i = at(x - dx * k + tx * t, z - dz * k + tz * t); if (i >= 0 && flat[i] === level) { water[i] = 1; ford[i] = 0; } }
  const upper: RiverCourse = { pts: [], w: [] };
  for (let k = STREAM + 1; k >= 0; k -= 0.5) { upper.pts.push(wx(x) - dx * (k - 0.5), wz(z) - dz * (k - 0.5)); upper.w.push(k > STREAM - 1 ? 1.9 : 1.4); }
  rivers.push(upper);
  // Bassin au pied de la falaise, puis emissaire dans l'axe.
  const px = x + dx * 3, pz = z + dz * 3;
  fill(px, pz, POOL_RADIUS, 0);
  // Les cases au pied de la levre sont toujours de l'eau (la chute tombe dans le bassin, jamais sur une rive).
  for (let t = -2; t <= 2; t++) for (let k = 1; k <= 2; k++) { const i = at(x + dx * k + tx * t, z + dz * k + tz * t); if (i >= 0 && flat[i] === 0) { water[i] = 1; ford[i] = 0; } }
  const length = reach > 0 ? reach : OUTFLOW_FREE + 3;
  const fordAt = Math.min(length - 3, Math.max(8, Math.round(length * 0.55)));
  for (let k = 3; k <= length; k++) {
    for (let t = -1; t <= 0; t++) {
      const i = at(x + dx * k + tx * t, z + dz * k + tz * t);
      if (i < 0 || !inMap[i] || flat[i] !== 0) continue;
      // Gue : trois cases de long, pour passer d'une rive a l'autre de l'emissaire.
      if (k >= fordAt && k < fordAt + 3) { if (!water[i] || k > 3 + POOL_RADIUS) { ford[i] = 1; water[i] = 0; } }
      else if (!ford[i]) water[i] = 1;
    }
  }
  if (reach === 0) fill(x + dx * (length + 1), z + dz * (length + 1), 2.6, 0);
  const lower: RiverCourse = { pts: [], w: [] };
  for (let k = 0.5; k <= length + (reach > 0 ? 1.5 : 0); k += 0.5) {
    lower.pts.push(wx(x) + dx * k - tx * 0.5, wz(z) + dz * k - tz * 0.5);
    lower.w.push(k < 3 + POOL_RADIUS ? Math.max(1.5, POOL_RADIUS * Math.sin((Math.PI * k) / (3 + POOL_RADIUS))) : 1.1);
  }
  rivers.push(lower);
  return { x: wx(x) + dx * 0.5, z: wz(z) + dz * 0.5, dx, dz, width: 3, level, pool: { x: wx(px), z: wz(pz), r: POOL_RADIUS } };
}
