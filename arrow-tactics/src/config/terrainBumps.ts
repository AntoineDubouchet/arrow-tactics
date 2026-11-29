import { fbm } from './maps/proceduralNoise';

/**
 * ESSAI (recherche, passe « relief » du 2026-11-26, demande d'Antoine : « de vraies collines ») : COLLINES LISSES.
 * Le relief du jeu est une grille de NIVEAUX entiers (config/terrainElevation.ts) : une pente y monte toujours d'un
 * niveau par case, un versant plus doux n'y existe que comme une suite de rampes et de replats. Une colline lisse est
 * donc decrite a part : une BOSSE, hauteur continue ajoutee aux SOMMETS de la grille (le meme decalage pour les quatre
 * cases qui partagent un sommet : aretes, pentes et falaises restent raccordees exactement comme avant).
 *
 * Une colline a un pied (profil concave), un versant et une crete arrondie ; un cote RAIDE (rayon court) et un cote
 * DOUX (rayon long) ; une crete allongee en travers ; parfois une epaule (second sommet plus bas) ; un contour deforme
 * et de petites ondulations. Hauteurs en NIVEAUX de relief : elles suivent l'amplitude du relief (`?hauteur=`).
 *
 * Simulation : une bosse ne cree ni falaise ni obstacle (toutes ses cases restent praticables, comme un plat) ; elle
 * ne change que l'altitude affichee et le pointage. On n'y pose pas de batiment (TerrainHeightField.bumpSpanOver).
 * Pur et deterministe (bruits de proceduralNoise.ts).
 */
export interface TerrainBumpHill {
  /** Centre (cases, repere du monde). */
  x: number;
  z: number;
  /** Rayon moyen (cases). */
  r: number;
  /** Hauteur de la crete, en niveaux de relief. */
  h: number;
  /** Direction (radians) du versant RAIDE. */
  a: number;
  /** Allongement de la crete en travers du versant raide. */
  e: number;
  /** Exposant du profil : petit = sommet marque, grand = dos large et versants plus raides. */
  p: number;
  /** Epaule : decalage du second sommet le long de la crete (fraction du rayon, signe = cote) ; 0 = aucune. */
  l: number;
  /** Graine des bruits (contour, ondulations). */
  s: number;
}

export interface TerrainBumpsDef {
  hills: TerrainBumpHill[];
  /** ESSAI (passe « rivieres, relief et pieux ») : hauteur supplementaire de chaque niveau de la grille, en pas de relief
   *  (indice = niveau) : grandes parois rehaussees, a l'affichage seulement (config/terrainElevation.ts,
   *  TerrainHeightField.levelHeight). Absent : un pas par niveau. */
  rehausse?: number[];
}

/** Rayon du versant raide et du versant doux, en fractions du rayon moyen. */
export const BUMP_STEEP = 0.62;
export const BUMP_GENTLE = 1.3;
/** Emprise maximale d'une colline (fraction du rayon moyen) : au-dela, sa hauteur est nulle. */
export const BUMP_REACH = 1.5;

/** Hauteur (niveaux de relief) de la colline `hill` au point (x, z). */
export function bumpHillAt(hill: TerrainBumpHill, x: number, z: number): number {
  const dx = x - hill.x, dz = z - hill.z;
  const reach = hill.r * BUMP_REACH;
  if (dx * dx + dz * dz >= reach * reach) return 0;
  const ca = Math.cos(hill.a), sa = Math.sin(hill.a);
  const u = dx * ca + dz * sa, w = -dx * sa + dz * ca;
  // Contour deforme : le rayon varie de 12 % autour de la colline (bruit lent, par position).
  const warp = 0.88 + 0.24 * fbm(hill.s, x / 9, z / 9);
  const dome = (uu: number, ww: number, r: number, e: number, p: number): number => {
    const t = Math.hypot(uu / (r * (uu > 0 ? BUMP_STEEP : BUMP_GENTLE)), ww / (r * e)) * warp;
    if (t >= 1) return 0;
    const q = 1 - Math.pow(t, p);
    return q * q;
  };
  let v = dome(u, w, hill.r, hill.e, hill.p);
  if (hill.l !== 0) v += 0.34 * dome(u + 0.08 * hill.r, w - hill.l * hill.r, hill.r * 0.6, 1, 2);
  if (v <= 0) return 0;
  // Ondulations : quelques pour cent de la hauteur, la ou la colline est etablie (rien au pied).
  v += (fbm(hill.s + 7, x / 4.5, z / 4.5) - 0.5) * 0.14 * Math.min(1, v * 3);
  return v > 0 ? hill.h * v : 0;
}

/** Hauteur (niveaux de relief) des bosses de `def` au point (x, z). */
export function bumpLevelsAt(def: TerrainBumpsDef, x: number, z: number): number {
  let sum = 0;
  for (const hill of def.hills) sum += bumpHillAt(hill, x, z);
  return sum;
}

/** Majorant (niveaux de relief) de la hauteur des bosses de `def`. */
export function bumpMaxLevels(def: TerrainBumpsDef): number {
  let max = 0;
  for (const hill of def.hills) max = Math.max(max, hill.h * 1.5);
  return max;
}
