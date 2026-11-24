import { Rng } from '../../core/rng';
import { fbm, hash2, valueNoise } from './proceduralNoise';
import { createRouter } from './proceduralPaths';

/**
 * EAU de la Survie procedurale (2026-11-24, G83, refonte demandee par Antoine : les mares dispersees « ressemblaient
 * a des flaques »). Valeurs PROVISOIRES, a juger en jeu. Pur et deterministe (suites aleatoires propres a l'eau :
 * aucun autre tirage du generateur n'est decale).
 *
 *  - LACS : etendues continues a rives irregulieres (domaine deforme, bruit radial : baies et avancees de terre,
 *    allongement et orientation tires), surface totale proportionnelle au monde exterieur (part tiree par graine) ;
 *    un grand lac possible pres du camp (rive a ~33-55 cases) sur les grands mondes. Toujours en basses terres plates
 *    (niveau 0), a LAKE_BANK cases au moins de tout relief et du bord : berges praticables, jamais une eau perchee.
 *    Composante unique, sans trou (aucune ile isolee).
 *  - RIVIERES ET FLEUVES (mondes d'au moins RIVER_MIN_RADIUS cases de rayon) : trace au plus court sur un cout qui
 *    suit le paysage (bruit lent qui fait serpenter, fond des vallees prefere, relief evite avec une berge), d'un
 *    bord du monde a l'autre ou entre un bord et un lac ; trace lisse, meandres ajoutes, largeur variable le long
 *    du cours. Le trace (points et demi-largeurs) est garde pour le rendu du courant (MapDef.rivers).
 *  - GUES (surface `eau-gue`, PRATICABLE a pied) : tranches de RIVER_FORD_LENGTH cases en travers du cours, aux
 *    endroits les plus etroits de chaque troncon de RIVER_FORD_SPACING cases ; puis GARANTIE : toute terre praticable
 *    separee du camp par l'eau est reliee par un gue (plus court passage a travers l'eau, cinq cases de large).
 *  - Jamais d'eau a moins de `clearRadius` cases du camp (plaine, anneau des vagues, abords constructibles).
 */

/** Multiplicateurs d'un biome (data/biomes.ts) : surface des lacs, nombre de rivieres. Absent : 1 (reference). */
export interface WaterFeatureParams {
  lakes?: number;
  rivers?: number;
}

export interface WaterInput {
  seed: number;
  /** Cote de la grille de generation (index (z + demi-cote) x cote + (x + demi-cote)). */
  size: number;
  /** Rayon du disque de la carte (cases). */
  radius: number;
  inMap: Uint8Array;
  /** Niveau des cases plates (relief), -1 pour une pente. */
  flat: Int8Array;
  /** Pas praticables vers l'est / le sud (relief). */
  passE: Uint8Array;
  passS: Uint8Array;
  /** Distance au centre en deca de laquelle aucune eau n'est posee. */
  clearRadius: number;
  params?: WaterFeatureParams;
}

/** Cours d'eau (rendu du courant) : points (x, z monde, de l'amont vers l'aval) et demi-largeurs (cases). */
export interface RiverCourse {
  pts: number[];
  w: number[];
}

export interface WaterResult {
  /** 1 = eau profonde (infranchissable). */
  water: Uint8Array;
  /** 1 = gue (eau peu profonde, praticable). */
  ford: Uint8Array;
  /** Identifiant du lac de chaque case (0 : aucun ; eau calme, nenuphars). */
  lake: Uint16Array;
  rivers: RiverCourse[];
  lakes: { x: number; z: number; cells: number }[];
  /** Gues poses le long des cours, puis gues de garantie (terres separees du camp). */
  fords: number;
  bridges: number;
  /** Petites poches de terre enfermees par l'eau, comblees (cases). */
  filled: number;
}

/** Part du monde exterieur couverte par les lacs, tiree par graine dans [MIN ; MAX] (avant multiplicateur du biome). */
const LAKE_SHARE_MIN = 0.02;
const LAKE_SHARE_MAX = 0.065;
/** Berge minimale (cases) entre un lac et un relief ou le bord du monde. */
const LAKE_BANK = 3;
const LAKE_EDGE = 4;
/** Ecart minimal (cases) entre deux lacs. */
const LAKE_GAP = 5;
/** Rivieres : rayon minimal du monde, berge minimale (cases, en plus de la demi-largeur) face au relief. */
const RIVER_MIN_RADIUS = 90;
const RIVER_BANK = 2;
/** Demi-largeurs (cases) d'une riviere et d'un fleuve, avant variation le long du cours (x 0,75 a 1,25). */
const RIVER_HALF = [1.5, 2.6] as const;
const STREAM_HALF = [3, 4.6] as const;
/** Gues : espacement le long du cours (cases) et longueur d'une tranche (cases, le long du cours). */
const RIVER_FORD_SPACING = [26, 40] as const;
const RIVER_FORD_LENGTH = 5;
/** Poches de terre enfermees par l'eau comblees en dessous de cette taille (cases) ; au-dela, reliees par un gue. */
const POCKET_FILL = 10;
/** Surface des lacs d'un petit monde (rayon < RIVER_MIN_RADIUS), en part de celle d'un grand. */
const SMALL_LAKE_FACTOR = 0.55;
/** Variation maximale (cases) du decalage des meandres d'un point du cours au suivant. */
const MEANDER_STEP = 0.55;

/** Distance (cases, chanfrein 1 / racine de 2) de chaque case a la source la plus proche (`src` = 1). */
export function chamfer(size: number, src: Uint8Array): Float32Array {
  const N = size * size;
  const d = new Float32Array(N);
  for (let i = 0; i < N; i++) d[i] = src[i] ? 0 : 1e9;
  const D2 = Math.SQRT2;
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const i = z * size + x;
      let v = d[i]!;
      if (x > 0) v = Math.min(v, d[i - 1]! + 1);
      if (z > 0) {
        v = Math.min(v, d[i - size]! + 1);
        if (x > 0) v = Math.min(v, d[i - size - 1]! + D2);
        if (x < size - 1) v = Math.min(v, d[i - size + 1]! + D2);
      }
      d[i] = v;
    }
  }
  for (let z = size - 1; z >= 0; z--) {
    for (let x = size - 1; x >= 0; x--) {
      const i = z * size + x;
      let v = d[i]!;
      if (x < size - 1) v = Math.min(v, d[i + 1]! + 1);
      if (z < size - 1) {
        v = Math.min(v, d[i + size]! + 1);
        if (x < size - 1) v = Math.min(v, d[i + size + 1]! + D2);
        if (x > 0) v = Math.min(v, d[i + size - 1]! + D2);
      }
      d[i] = v;
    }
  }
  return d;
}

export function generateWater(input: WaterInput): WaterResult {
  const { seed, size, radius: R, inMap, flat, passE, passS, clearRadius } = input;
  const lakesFactor = input.params?.lakes ?? 1;
  const riversFactor = input.params?.rivers ?? 1;
  const half = size / 2;
  const N = size * size;
  const idx = (x: number, z: number) => (z + half) * size + (x + half);
  const cx = (i: number) => (i % size) - half;
  const cz = (i: number) => Math.floor(i / size) - half;
  /** Suite aleatoire propre a un usage de l'eau (meme formule que les suites du generateur, autres sels). */
  const stream = (salt: number, n = 0) => new Rng((Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35) ^ Math.imul(n + 1, 0x27d4eb2f)) >>> 0);

  // Basses terres plates (niveau 0) ; distances au relief (pente ou niveau >= 1) et au bord du monde.
  const low = new Uint8Array(N);
  const reliefSrc = new Uint8Array(N);
  const edgeSrc = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!inMap[i]) { edgeSrc[i] = 1; continue; }
    if (flat[i] === 0) low[i] = 1;
    else reliefSrc[i] = 1;
  }
  const reliefDist = chamfer(size, reliefSrc);
  const edgeDist = chamfer(size, edgeSrc);
  const centerDist = (i: number) => Math.hypot(cx(i), cz(i));

  const water = new Uint8Array(N);
  const ford = new Uint8Array(N);
  /** Identifiant du lac de chaque case (0 : aucun). */
  const lakeOf = new Uint16Array(N);
  const lakes: { x: number; z: number; cells: number; reach: number }[] = [];

  // ---- LACS.
  {
    const rng = stream(901);
    const outer = Math.max(0, Math.PI * (R * R - clearRadius * clearRadius));
    // Petit monde (carte de reference x1) : moitie moins de lacs environ, la couronne exterieure accueille aussi les
    // gisements lointains.
    let budget = outer * (LAKE_SHARE_MIN + (LAKE_SHARE_MAX - LAKE_SHARE_MIN) * rng.next()) * lakesFactor * (R < RIVER_MIN_RADIUS ? SMALL_LAKE_FACTOR : 1);
    const eligible = (i: number) => low[i] === 1 && reliefDist[i]! >= LAKE_BANK && edgeDist[i]! >= LAKE_EDGE && centerDist(i) >= clearRadius && water[i] === 0;
    const nearCamp = R >= 120 && rng.next() < 0.5;
    for (let n = 0; n < 14 && budget > 30; n++) {
      // Taille : un grand lac d'abord sur les grands mondes, puis moyens et petits, jusqu'a la surface tiree.
      const u = rng.next();
      let r: number;
      if (n === 0 && R >= 120 && u < 0.8) r = 13 + rng.next() * 15;
      else if (R >= 90 && u < 0.45) r = 7 + rng.next() * 6;
      else r = 3.6 + rng.next() * 3.2;
      // Biome (data/biomes.ts `water.lakes`) : la taille de chaque lac suit aussi le multiplicateur (oasis du desert,
      // mares de la plaine aride), pas seulement la surface totale.
      r *= Math.min(1.15, Math.sqrt(lakesFactor));
      r = Math.min(r, Math.sqrt(budget / (Math.PI * 0.75)));
      if (r < 3.2) break;
      // Petit monde (anneau sec 31 cases, bord a 46,5 : bande etroite) : lacs moins allonges, marges au plus juste.
      const small = R < RIVER_MIN_RADIUS;
      const elong = 1 + rng.next() * (small ? 0.3 : 0.8);
      const theta = rng.next() * Math.PI;
      const rr = r / Math.sqrt(elong);
      const s1 = (rng.next() * 0x7fffffff) | 0, s2 = (rng.next() * 0x7fffffff) | 0, s3 = (rng.next() * 0x7fffffff) | 0;
      const reach = small ? rr * elong * 1.15 + 1 : rr * elong * 1.45 + 2;
      let placed = false;
      for (let attempt = 0; attempt < (small ? 120 : 50) && !placed; attempt++) {
        const a = rng.next() * Math.PI * 2;
        const dMin = small ? clearRadius + rr + 1 : clearRadius + rr * (n === 0 && nearCamp ? 0.95 : 1.2) + 2;
        const dMax = small ? R - LAKE_EDGE - rr * elong : n === 0 && nearCamp ? Math.min(R - reach - LAKE_EDGE, dMin + 22) : R - reach - LAKE_EDGE;
        if (dMax <= dMin) continue;
        const d = Math.sqrt(dMin * dMin + rng.next() * (dMax * dMax - dMin * dMin));
        const ox = Math.cos(a) * d, oz = Math.sin(a) * d;
        if (lakes.some((l) => Math.hypot(l.x - ox, l.z - oz) < l.reach + reach + LAKE_GAP)) continue;
        // Forme : distance anisotrope au centre, domaine deforme, rive modulee par un bruit (baies, avancees).
        const x0 = Math.max(-half, Math.floor(ox - reach - 1)), x1 = Math.min(half - 1, Math.ceil(ox + reach + 1));
        const z0 = Math.max(-half, Math.floor(oz - reach - 1)), z1 = Math.min(half - 1, Math.ceil(oz + reach + 1));
        const w = x1 - x0 + 1, h = z1 - z0 + 1;
        const cand = new Uint8Array(w * h);
        const c = Math.cos(theta), s = Math.sin(theta);
        for (let z = z0; z <= z1; z++) {
          for (let x = x0; x <= x1; x++) {
            const i = idx(x, z);
            if (!eligible(i)) continue;
            const px = x + 0.5, pz = z + 0.5;
            let dx = px - ox + (fbm(s1, px / (rr * 0.9), pz / (rr * 0.9)) - 0.5) * rr * 0.75;
            let dz = pz - oz + (fbm(s2, px / (rr * 0.9), pz / (rr * 0.9)) - 0.5) * rr * 0.75;
            const uu = (dx * c + dz * s) / elong, vv = -dx * s + dz * c;
            dx = uu;
            dz = vv;
            // Rive : grandes baies et avancees (bruit a l'echelle du lac), puis petites anses (bruit plus fin).
            const shore = rr * (0.6 + 0.8 * fbm(s3, px / Math.max(2.5, rr * 0.45), pz / Math.max(2.5, rr * 0.45))) * (0.86 + 0.28 * valueNoise(s3 + 17, px / Math.max(1.6, rr * 0.18), pz / Math.max(1.6, rr * 0.18)));
            if (Math.hypot(dx, dz) <= shore) cand[(z - z0) * w + (x - x0)] = 1;
          }
        }
        // Lissage (pointes et encoches d'une case), composante du centre, trous combles.
        const at = (x: number, z: number) => (x < x0 || x > x1 || z < z0 || z > z1 ? 0 : cand[(z - z0) * w + (x - x0)]!);
        for (let pass = 0; pass < 2; pass++) {
          const next = Uint8Array.from(cand);
          for (let z = z0; z <= z1; z++) {
            for (let x = x0; x <= x1; x++) {
              const k = (z - z0) * w + (x - x0);
              const n4 = at(x + 1, z) + at(x - 1, z) + at(x, z + 1) + at(x, z - 1);
              if (cand[k] && n4 <= 1) next[k] = 0;
              else if (!cand[k] && n4 >= 3 && eligible(idx(x, z))) next[k] = 1;
            }
          }
          cand.set(next);
        }
        let start = -1, best = 0;
        const comp = new Int32Array(w * h).fill(-1);
        for (let k = 0; k < w * h; k++) {
          if (!cand[k] || comp[k]! >= 0) continue;
          const queue = [k];
          comp[k] = k;
          for (let q = 0; q < queue.length; q++) {
            const j = queue[q]!;
            const jx = j % w, jz = Math.floor(j / w);
            for (const [ex, ez] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
              const nx = jx + ex, nz = jz + ez;
              if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
              const m = nz * w + nx;
              if (cand[m] && comp[m]! < 0) { comp[m] = k; queue.push(m); }
            }
          }
          if (queue.length > best) { best = queue.length; start = k; }
        }
        if (start < 0) continue;
        for (let k = 0; k < w * h; k++) if (comp[k] !== start) cand[k] = 0;
        // Trous : cases non atteintes depuis le bord de la boite par la terre.
        const outside = new Uint8Array(w * h);
        const queue: number[] = [];
        for (let k = 0; k < w * h; k++) {
          const kx = k % w, kz = Math.floor(k / w);
          if ((kx === 0 || kz === 0 || kx === w - 1 || kz === h - 1) && !cand[k]) { outside[k] = 1; queue.push(k); }
        }
        for (let q = 0; q < queue.length; q++) {
          const j = queue[q]!;
          const jx = j % w, jz = Math.floor(j / w);
          for (const [ex, ez] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const nx = jx + ex, nz = jz + ez;
            if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
            const m = nz * w + nx;
            if (!cand[m] && !outside[m]) { outside[m] = 1; queue.push(m); }
          }
        }
        let count = 0;
        for (let k = 0; k < w * h; k++) {
          if (!cand[k] && !outside[k] && eligible(idx(x0 + (k % w), z0 + Math.floor(k / w)))) cand[k] = 1;
          if (cand[k]) count++;
        }
        if (count < Math.max(12, 0.4 * Math.PI * rr * rr * elong)) continue;
        const id = lakes.length + 1;
        let sx = 0, sz = 0;
        for (let k = 0; k < w * h; k++) {
          if (!cand[k]) continue;
          const i = idx(x0 + (k % w), z0 + Math.floor(k / w));
          water[i] = 1;
          lakeOf[i] = id;
          sx += x0 + (k % w);
          sz += z0 + Math.floor(k / w);
        }
        lakes.push({ x: sx / count + 0.5, z: sz / count + 0.5, cells: count, reach });
        budget -= count;
        placed = true;
      }
    }
  }

  // ---- RIVIERES ET FLEUVES.
  const rivers: RiverCourse[] = [];
  /** Indice (dans `riverPts`) du point de cours le plus proche de chaque case de riviere, -1 sinon. */
  const riverPoint = new Int32Array(N).fill(-1);
  const riverPts: { x: number; z: number; hw: number; river: number; s: number }[] = [];
  let fordsPlaced = 0;
  if (R >= RIVER_MIN_RADIUS && riversFactor > 0) {
    const rng = stream(911);
    const u = rng.next();
    const base = u < 0.15 ? 0 : u < 0.62 ? 1 : u < 0.9 ? 2 : 3;
    const count = Math.min(4, Math.round(base * riversFactor + (riversFactor > 1 && base === 0 ? 1 : 0)));
    for (let n = 0; n < count; n++) {
      const big = R >= 150 && rng.next() < 0.32;
      const [h0, h1] = big ? STREAM_HALF : RIVER_HALF;
      const hw0 = h0 + rng.next() * (h1 - h0);
      const meanderSeed = (rng.next() * 0x7fffffff) | 0;
      const widthSeed = (rng.next() * 0x7fffffff) | 0;
      // Grille du trace : basses terres a une berge du relief, hors du disque du camp.
      const keep = clearRadius + hw0 * 1.25 + 1;
      const walk = new Uint8Array(N);
      const cost = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        if (!inMap[i] || !low[i] || reliefDist[i]! < hw0 * 1.25 + RIVER_BANK || centerDist(i) < keep) continue;
        walk[i] = 1;
        const x = cx(i), z = cz(i);
        // Bruit lent (meandres a grande echelle), fond des vallees prefere (loin du relief), un peu de distance au camp,
        // jamais le long du bord du monde (cout croissant pres du bord ; les extremites, au bord, le paient une fois).
        cost[i] = 1 + 2.4 * fbm(meanderSeed, x / 42, z / 42) + 1.4 * Math.exp(-(reliefDist[i]! - hw0 - RIVER_BANK) / 6) + 0.8 * Math.exp(-(centerDist(i) - keep) / 30) + 3 * Math.exp(-edgeDist[i]! / 9) + (water[i] && !lakeOf[i] ? 3 : 0);
      }
      const ones = new Uint8Array(N).fill(1);
      const router = createRouter({ size, walk, passE: ones, passS: ones, cost });
      /** Case praticable du trace la plus proche d'un point (anneaux carres). */
      const nearestWalk = (px: number, pz: number, r: number): number => {
        for (let k = 0; k <= r; k++) {
          for (let dz = -k; dz <= k; dz++) {
            for (let dx = -k; dx <= k; dx++) {
              if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue;
              const x = Math.round(px) + dx, z = Math.round(pz) + dz;
              if (x < -half || z < -half || x >= half || z >= half) continue;
              if (walk[idx(x, z)]) return idx(x, z);
            }
          }
        }
        return -1;
      };
      let path: number[] | null = null;
      for (let attempt = 0; attempt < 6 && !path; attempt++) {
        const a1 = rng.next() * Math.PI * 2;
        const from = nearestWalk(Math.cos(a1) * (R - 1.5), Math.sin(a1) * (R - 1.5), 10);
        if (from < 0) continue;
        // Aval : un lac (s'il y en a un assez loin du depart), sinon un autre bord, a l'oppose a +- 0,5 a 1,4 rad.
        const lake = lakes.length > 0 && rng.next() < 0.4 ? lakes[Math.floor(rng.next() * lakes.length)]! : null;
        if (lake && Math.hypot(lake.x - cx(from), lake.z - cz(from)) > R * 0.5) {
          const goal = new Uint8Array(N);
          for (let i = 0; i < N; i++) if (lakeOf[i] === lakes.indexOf(lake) + 1) {
            // Cases de terre praticables qui touchent le lac.
            for (const j of [i + 1, i - 1, i + size, i - size]) if (j >= 0 && j < N && walk[j] && !water[j]) goal[j] = 1;
          }
          path = router.route(from, -1, goal, 1e7);
        } else {
          const a2 = a1 + Math.PI + (rng.next() < 0.5 ? -1 : 1) * (0.5 + rng.next() * 0.9);
          const to = nearestWalk(Math.cos(a2) * (R - 1.5), Math.sin(a2) * (R - 1.5), 10);
          if (to < 0) continue;
          path = router.route(from, to, undefined, 1e7);
        }
        if (path && path.length < R * 0.6) path = null;
      }
      if (!path) continue;
      // Trace lisse (Chaikin), meandres (decalage perpendiculaire sinusoidal, amplitude et longueur d'onde lentes),
      // reechantillonne a une case.
      let pts = path.map((i) => ({ x: cx(i) + 0.5, z: cz(i) + 0.5 }));
      for (let it = 0; it < 3; it++) {
        const out = [pts[0]!];
        for (let k = 0; k + 1 < pts.length; k++) {
          const p = pts[k]!, q = pts[k + 1]!;
          out.push({ x: 0.75 * p.x + 0.25 * q.x, z: 0.75 * p.z + 0.25 * q.z }, { x: 0.25 * p.x + 0.75 * q.x, z: 0.25 * p.z + 0.75 * q.z });
        }
        out.push(pts[pts.length - 1]!);
        pts = out;
      }
      const res: { x: number; z: number }[] = [pts[0]!];
      let carry = 0;
      for (let k = 0; k + 1 < pts.length; k++) {
        const p = pts[k]!, q = pts[k + 1]!;
        const len = Math.hypot(q.x - p.x, q.z - p.z);
        let t = 1 - carry;
        while (t <= len) {
          res.push({ x: p.x + ((q.x - p.x) * t) / len, z: p.z + ((q.z - p.z) * t) / len });
          t += 1;
        }
        carry = len - (t - 1);
      }
      const amp = (big ? 3.5 : 2.2) + rng.next() * 2.5;
      const phase = rng.next() * Math.PI * 2;
      let theta = phase;
      // Decalage de chaque point : meandre voulu, reduit tant que le point sort des basses terres ou s'approche du camp ou
      // du relief ; puis aucune variation de plus de MEANDER_STEP case d'un point au suivant (trace continu, sans saut).
      const normals: { nx: number; nz: number }[] = [];
      const offs: number[] = [];
      const halves: number[] = [];
      const valid = (k: number, off: number) => {
        const p = res[k]!, n = normals[k]!;
        const x = Math.floor(p.x + n.nx * off), z = Math.floor(p.z + n.nz * off);
        const i = x >= -half && z >= -half && x < half && z < half ? idx(x, z) : -1;
        return i >= 0 && low[i] === 1 && reliefDist[i]! >= halves[k]! + RIVER_BANK && centerDist(i) >= clearRadius + halves[k]! + 1;
      };
      for (let k = 0; k < res.length; k++) {
        const a = res[Math.max(0, k - 3)]!, b = res[Math.min(res.length - 1, k + 3)]!;
        const tl = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        normals.push({ nx: -(b.z - a.z) / tl, nz: (b.x - a.x) / tl });
        // Longueur d'onde 24 a 46 cases, amplitude lente ; nulle aux extremites (raccord au bord ou au lac).
        theta += (2 * Math.PI) / (24 + 22 * valueNoise(widthSeed + 7, k / 60, 0.5));
        const ends = Math.min(1, k / 12, (res.length - 1 - k) / 12);
        halves.push(hw0 * (0.75 + 0.5 * valueNoise(widthSeed, k / 28, 1.5)));
        let off = Math.sin(theta) * amp * (0.55 + 0.9 * valueNoise(widthSeed + 9, k / 45, 3.5)) * ends;
        for (let tries = 0; tries < 5 && !valid(k, off); tries++) off *= 0.5;
        offs.push(valid(k, off) ? off : 0);
      }
      for (let pass = 0; pass < 6; pass++) {
        for (let k = 1; k < offs.length; k++) {
          const d = offs[k]! - offs[k - 1]!;
          if (Math.abs(d) <= MEANDER_STEP) continue;
          // Le point le plus decale se rapproche de son voisin (vers le trace de base, toujours valide).
          if (Math.abs(offs[k]!) > Math.abs(offs[k - 1]!)) offs[k] = offs[k - 1]! + Math.sign(d) * MEANDER_STEP;
          else offs[k - 1] = offs[k]! - Math.sign(d) * MEANDER_STEP;
        }
      }
      const displaced: { x: number; z: number; hw: number }[] = res.map((p, k) => {
        const off = valid(k, offs[k]!) ? offs[k]! : 0;
        return { x: p.x + normals[k]!.nx * off, z: p.z + normals[k]!.nz * off, hw: halves[k]! };
      });
      // Trace final reechantillonne a une case (un meandre serre ecarte les points de l'exterieur de la courbe).
      const course: { x: number; z: number; hw: number }[] = [displaced[0]!];
      for (let k = 0; k + 1 < displaced.length; k++) {
        const p = displaced[k]!, q = displaced[k + 1]!;
        const steps = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          course.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, hw: p.hw + (q.hw - p.hw) * t });
        }
      }
      // Cases du cours : a moins de la demi-largeur du trace (segments voisins), basses terres seulement.
      const riverId = rivers.length;
      const first = riverPts.length;
      for (let k = 0; k < course.length; k++) riverPts.push({ ...course[k]!, river: riverId, s: k });
      for (let k = 0; k < course.length; k++) {
        const p = course[k]!;
        const r = Math.ceil(p.hw + 1.5);
        for (let z = Math.floor(p.z) - r; z <= Math.floor(p.z) + r; z++) {
          for (let x = Math.floor(p.x) - r; x <= Math.floor(p.x) + r; x++) {
            if (x < -half || z < -half || x >= half || z >= half) continue;
            const i = idx(x, z);
            if (!inMap[i] || !low[i] || ford[i] || centerDist(i) < clearRadius) continue;
            const px = x + 0.5, pz = z + 0.5;
            // Distance au segment [k, k+1] (et au point k).
            const q = course[Math.min(course.length - 1, k + 1)]!;
            const vx = q.x - p.x, vz = q.z - p.z;
            const vl = vx * vx + vz * vz;
            const t = vl > 0 ? Math.max(0, Math.min(1, ((px - p.x) * vx + (pz - p.z) * vz) / vl)) : 0;
            const dd = Math.hypot(px - (p.x + vx * t), pz - (p.z + vz * t));
            const hw = p.hw + (q.hw - p.hw) * t;
            if (dd > hw) continue;
            const prevPt = riverPoint[i]!;
            if (prevPt >= 0) {
              const o = riverPts[prevPt]!;
              if (Math.hypot(px - o.x, pz - o.z) <= Math.hypot(px - p.x, pz - p.z)) { water[i] = 1; continue; }
            }
            riverPoint[i] = first + k;
            water[i] = 1;
          }
        }
      }
      // Gues : un par troncon de RIVER_FORD_SPACING cases, au point le plus etroit, hors des lacs et des extremites.
      const spacing = RIVER_FORD_SPACING[0] + rng.next() * (RIVER_FORD_SPACING[1] - RIVER_FORD_SPACING[0]);
      // Abscisse curviligne (cases) de chaque point du cours : les gues se mesurent en cases, pas en points.
      const arc = new Float32Array(course.length);
      for (let k = 1; k < course.length; k++) arc[k] = arc[k - 1]! + Math.hypot(course[k]!.x - course[k - 1]!.x, course[k]!.z - course[k - 1]!.z);
      const total = arc[course.length - 1] ?? 0;
      const slices: number[] = [];
      for (let s0 = spacing * 0.5; s0 < total - 8; s0 += spacing) {
        let bestK = -1, bestW = Infinity;
        for (let k = 0; k < course.length; k++) {
          if (arc[k]! < Math.max(8, s0 - spacing * 0.3) || arc[k]! > Math.min(total - 8, s0 + spacing * 0.3)) continue;
          const p = course[k]!;
          const i = idx(Math.floor(p.x), Math.floor(p.z));
          if (lakeOf[i]) continue;
          if (p.hw < bestW) { bestW = p.hw; bestK = k; }
        }
        if (bestK >= 0) slices.push(arc[bestK]!);
      }
      for (let i = 0; i < N; i++) {
        const pi = riverPoint[i]!;
        if (pi < first || pi >= first + course.length || lakeOf[i]) continue;
        const s = arc[pi - first]!;
        if (slices.some((c) => Math.abs(s - c) <= RIVER_FORD_LENGTH / 2)) { ford[i] = 1; water[i] = 0; }
      }
      fordsPlaced += slices.length;
      // Trace garde pour le rendu (hors des lacs traverses : eau calme), arrondi au dixieme.
      let cur: RiverCourse | null = null;
      for (const p of course) {
        const i = idx(Math.floor(p.x), Math.floor(p.z));
        if (lakeOf[i]) { cur = null; continue; }
        if (!cur) { cur = { pts: [], w: [] }; rivers.push(cur); }
        cur.pts.push(Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10);
        cur.w.push(Math.round(p.hw * 10) / 10);
      }
    }
  }
  // Cours trop courts (bout de riviere entre deux lacs) : ecartes du rendu du courant.
  for (let k = rivers.length - 1; k >= 0; k--) if (rivers[k]!.w.length < 4) rivers.splice(k, 1);

  // ---- GARANTIE : toute terre praticable reliee au camp (relief compris), par des gues ou en comblant les poches.
  let bridges = 0, filled = 0;
  const stepOk = (a: number, b: number): boolean => {
    if (b < 0 || b >= N || !inMap[b] || water[b]) return false;
    const d = b - a;
    if (d === 1) return passE[a] === 1 && (a % size) + 1 < size;
    if (d === -1) return passE[b] === 1 && (a % size) > 0;
    if (d === size) return passS[a] === 1;
    return passS[b] === 1;
  };
  // Poches deja examinees sans eau autour (isolees par le relief seul : le generateur du relief en garantit les
  // acces ; cas normalement absent), jamais reexaminees.
  const skipped = new Uint8Array(N);
  for (let round = 0; round < 60; round++) {
    const reached = new Uint8Array(N);
    const start = idx(0, 0);
    if (!inMap[start] || water[start]) break;
    const queue = [start];
    reached[start] = 1;
    for (let q = 0; q < queue.length; q++) {
      const a = queue[q]!;
      for (const b of [a + 1, a - 1, a + size, a - size]) if (b >= 0 && b < N && !reached[b] && stepOk(a, b)) { reached[b] = 1; queue.push(b); }
    }
    // Premiere composante non reliee (ordre de la grille) : chaque tour en traite une, deterministe.
    let pocketStart = -1;
    for (let i = 0; i < N; i++) if (inMap[i] && !water[i] && !reached[i] && !skipped[i]) { pocketStart = i; break; }
    if (pocketStart < 0) break;
    const pocket = [pocketStart];
    const inPocket = new Uint8Array(N);
    inPocket[pocketStart] = 1;
    for (let q = 0; q < pocket.length; q++) {
      const a = pocket[q]!;
      for (const b of [a + 1, a - 1, a + size, a - size]) if (b >= 0 && b < N && !inPocket[b] && stepOk(a, b)) { inPocket[b] = 1; pocket.push(b); }
    }
    const touchesWater = pocket.some((a) => [a + 1, a - 1, a + size, a - size].some((b) => b >= 0 && b < N && water[b]));
    if (!touchesWater) {
      for (const a of pocket) skipped[a] = 1;
      continue;
    }
    if (pocket.length < POCKET_FILL) {
      for (const a of pocket) { water[a] = 1; ford[a] = 0; }
      filled += pocket.length;
      continue;
    }
    // Plus court passage a travers l'eau (4 voisins) de la poche vers une case reliee.
    const prev = new Int32Array(N).fill(-2);
    const bq: number[] = [];
    for (const a of pocket) {
      for (const b of [a + 1, a - 1, a + size, a - size]) {
        if (b < 0 || b >= N || !water[b] || prev[b] !== -2) continue;
        prev[b] = a;
        bq.push(b);
      }
    }
    let exit = -1;
    for (let q = 0; q < bq.length && exit < 0; q++) {
      const a = bq[q]!;
      for (const b of [a + 1, a - 1, a + size, a - size]) {
        if (b < 0 || b >= N || !inMap[b]) continue;
        if (!water[b] && reached[b]) { exit = a; break; }
        if (water[b] && prev[b] === -2) { prev[b] = a; bq.push(b); }
      }
    }
    if (exit < 0) {
      for (const a of pocket) { water[a] = 1; ford[a] = 0; }
      filled += pocket.length;
      continue;
    }
    // Gue de cinq cases de large le long du passage (un groupe en formation 3 x 3 y passe).
    for (let a = exit; a >= 0 && water[a]; a = prev[a]!) {
      for (const b of [a, a + 1, a - 1, a + 2, a - 2, a + size, a - size, a + 2 * size, a - 2 * size, a + size + 1, a + size - 1, a - size + 1, a - size - 1]) {
        if (b >= 0 && b < N && water[b]) { water[b] = 0; ford[b] = 1; }
      }
    }
    bridges++;
  }
  for (let i = 0; i < N; i++) if (water[i]) ford[i] = 0;

  return { water, ford, lake: lakeOf, rivers, lakes: lakes.map((l) => ({ x: l.x, z: l.z, cells: l.cells })), fords: fordsPlaced, bridges, filled };
}

/** Graine reduite d'un hachage (outil de test : identifiant stable d'un resultat). */
export function waterHash(r: WaterResult): number {
  let h = 0;
  for (let i = 0; i < r.water.length; i++) if (r.water[i] || r.ford[i]) h = (Math.imul(h ^ (i * (r.ford[i] ? 3 : 1)), 0x9e3779b1) + 1) >>> 0;
  return hash2(h, r.rivers.length, r.lakes.length);
}
