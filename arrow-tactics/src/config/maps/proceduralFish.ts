import { hash2 } from './proceduralNoise';
import { chamfer, type RiverCourse } from './proceduralWater';

/**
 * BANCS DE POISSONS de la Survie procedurale (2026-12-04, demande d'Antoine : « une nouvelle façon de farm de la
 * nourriture, les bancs de poissons. Ils spawn dans les rivières soit près du bord pour que les villageois les
 * ramassent soit prochainement les navires. Donc au centre de la rivière »). Pur et deterministe, tire par
 * hachage de la graine (aucune suite aleatoire du generateur n'est decalee : la carte d'une graine garde tout le
 * reste, les bancs s'ajoutent en fin de liste des obstacles).
 *
 *  - RIVIERES seulement (cases d'eau profonde hors lac, jamais un gue ni ses abords) ;
 *  - le long de chaque cours, un banc tous les FISH_SPACING cases environ ; chacun est tire « rive » (FISH_SHORE_SHARE)
 *    ou « centre » :
 *    - RIVE : case d'eau qui touche (cote) une case de terre ou un Villageois peut se tenir et que le camp atteint a
 *      pied (`standOk`) : il y pêche depuis la terre ;
 *    - CENTRE : case la plus eloignee des berges (au moins deux cases d'eau de chaque cote) : aucun emplacement a
 *      pied, reserve aux futurs navires ; une riviere trop etroite pour en avoir n'en recoit pas a cet endroit ;
 *  - FISH_GAP cases au moins entre deux bancs. Valeurs PROVISOIRES, a juger en jeu.
 */
export interface FishSchoolSpot {
  /** Case (coin bas-gauche, coordonnees de la grille du monde). */
  x: number;
  z: number;
  kind: 'rive' | 'centre';
}

export interface FishInput {
  seed: number;
  size: number;
  /** Index d'une case (x, z) de la grille : (z + size/2) x size + (x + size/2). */
  inMap: Uint8Array;
  water: Uint8Array;
  ford: Uint8Array;
  lake: Uint16Array;
  rivers: readonly RiverCourse[];
  /** Case de terre ou un Villageois peut se tenir pour pêcher (atteinte depuis le camp, libre). */
  standOk: (x: number, z: number) => boolean;
}

/** Espacement moyen (cases) des bancs le long d'un cours. */
export const FISH_SPACING = 14;
/** Part des bancs tires « rive » (le reste au centre). */
export const FISH_SHORE_SHARE = 0.6;
/** Ecart minimal (cases) entre deux bancs. */
const FISH_GAP = 6;
/** Rayon (cases) de la fenetre de recherche autour du point du cours. */
const FISH_WINDOW = 3.5;
/** Distance minimale (cases) a un gue. */
const FISH_FORD_GAP = 3;
const CARDINAL = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export function placeFishSchools(input: FishInput): FishSchoolSpot[] {
  const { seed, size, inMap, water, ford, lake, rivers, standOk } = input;
  const half = size / 2;
  const inGrid = (x: number, z: number) => x >= -half && x < half && z >= -half && z < half;
  const idx = (x: number, z: number) => (z + half) * size + (x + half);
  const N = size * size;
  const landSrc = new Uint8Array(N);
  const fordSrc = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (inMap[i] && !water[i] && !ford[i]) landSrc[i] = 1;
    if (ford[i]) fordSrc[i] = 1;
  }
  const landDist = chamfer(size, landSrc);
  const fordDist = chamfer(size, fordSrc);
  const riverWater = (x: number, z: number): boolean => {
    if (!inGrid(x, z)) return false;
    const i = idx(x, z);
    return !!inMap[i] && !!water[i] && !lake[i] && fordDist[i]! >= FISH_FORD_GAP;
  };
  const shoreStand = (x: number, z: number): boolean => CARDINAL.some(([dx, dz]) => {
    const nx = x + dx, nz = z + dz;
    return inGrid(nx, nz) && !!landSrc[idx(nx, nz)] && standOk(nx, nz);
  });
  const out: FishSchoolSpot[] = [];
  const farFromOthers = (x: number, z: number) => out.every((f) => Math.hypot(f.x - x, f.z - z) >= FISH_GAP);
  rivers.forEach((river, ri) => {
    const n = river.pts.length / 2;
    if (n < 2) return;
    // Points d'echantillonnage tous les FISH_SPACING cases le long du cours, premier a un demi-pas tire.
    let next = FISH_SPACING * (0.3 + 0.7 * hash2(seed + 801, ri, 0));
    let walked = 0;
    let k = 0;
    for (let p = 1; p < n; p++) {
      const ax = river.pts[(p - 1) * 2]!, az = river.pts[(p - 1) * 2 + 1]!;
      const bx = river.pts[p * 2]!, bz = river.pts[p * 2 + 1]!;
      const seg = Math.hypot(bx - ax, bz - az);
      while (walked + seg >= next) {
        const t = seg > 0 ? (next - walked) / seg : 0;
        const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
        const kind: FishSchoolSpot['kind'] = hash2(seed + 803, ri, k) < FISH_SHORE_SHARE ? 'rive' : 'centre';
        let best: { x: number; z: number; score: number } | null = null;
        const r = Math.ceil(FISH_WINDOW);
        for (let z = Math.floor(pz) - r; z <= Math.floor(pz) + r; z++) {
          for (let x = Math.floor(px) - r; x <= Math.floor(px) + r; x++) {
            if (Math.hypot(x + 0.5 - px, z + 0.5 - pz) > FISH_WINDOW || !riverWater(x, z) || !farFromOthers(x, z)) continue;
            const d = landDist[idx(x, z)]!;
            let score: number;
            if (kind === 'rive') {
              if (d > 1.01 || !shoreStand(x, z)) continue;
              score = hash2(seed + 805, x, z);
            } else {
              if (d < 2) continue;
              // La plus loin des berges, puis la plus proche du point du cours.
              score = -d * 10 + Math.hypot(x + 0.5 - px, z + 0.5 - pz) * 0.1;
            }
            if (!best || score < best.score) best = { x, z, score };
          }
        }
        if (best) out.push({ x: best.x, z: best.z, kind });
        k++;
        next += FISH_SPACING * (0.8 + 0.4 * hash2(seed + 807, ri, k));
      }
      walked += seg;
    }
  });
  return out;
}
