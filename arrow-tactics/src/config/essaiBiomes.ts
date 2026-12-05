import { fbm, smoothstep } from './maps/proceduralNoise';

/**
 * ESSAI (recherche, passe « sol du camp et biomes » du 2026-11-26, demande d'Antoine) : TRANSITION ENTRE BIOMES dans
 * une meme carte, option de monde `biomes` (config/essaiMonde.ts) : FORET d'un cote, CLAIRIERE au milieu, PLAINE SECHE
 * de l'autre (axe et decalage tires par graine depuis le 2026-12-05 : voir transitionCoord ; avant, foret a l'ouest,
 * clairiere au centre, au camp, plaine seche a l'est). Chaque region est grande (une carte x20 fait 420 cases : clairiere pure sur environ 90 cases
 * de large, foret et plaine seche pures au-dela de 95 cases du centre) ; entre elles, une bande de melange d'une
 * cinquantaine de cases, a la limite deformee par un bruit lent.
 *
 * Une seule coordonnee de region `u` (negative : cote foret ; positive : cote sec), d'ou sortent trois poids de somme 1.
 * Tout ce qui varie avec le biome s'y lit : sols (config/biomeGround.ts), essences d'arbres, densite des bois, petits
 * decors (config/maps/proceduralSurvival.ts), densite des touffes d'herbe. Pur et deterministe : meme graine, meme
 * carte.
 */
export interface TransitionWeights {
  foret: number;
  clairiere: number;
  aride: number;
}

/** Demi-largeur (cases) de la clairiere pure et largeur de la bande de melange : u = 0,65 a 45 cases, 1,35 a 95. */
const UNIT = 70;

/**
 * DEPART VARIE (2026-12-05, decision d'Antoine : « au lancement de chaque run on ne profite pas assez de la diversite
 * de seed ; on spawn toujours dans cette petite clairiere avec le meme sol ») : l'axe foret -> plaine seche est TOURNE
 * (angle tire par graine, 0 a 360 degres) et DECALE (de -TRANSITION_SHIFT a +TRANSITION_SHIFT) : le camp, toujours au
 * centre du monde, demarre une fois sur trois en lisiere de foret (decalage -0,75 a -1,25), en clairiere (-0,3 a +0,3)
 * ou au bord de la plaine seche (+0,75 a +1,25), avant la deformation par le bruit (+-0,57 au plus). Les trois biomes
 * restent dans chaque monde x20 (a 1,25 de decalage, la region opposee garde ~30 cases pures au bord). Avant : axe fixe
 * ouest -> est, aucun decalage (clairiere pure au camp pour toute graine). PROVISOIRE.
 */
export const TRANSITION_SHIFT = 1.25;

function seedUnit(seed: number, k: number): number {
  let h = Math.imul((seed >>> 0) ^ Math.imul(k, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

let frameSeed: number | null = null;
let frameCache = { cos: 1, sin: 0, shift: 0 };
/** Axe (cos, sin) et decalage de la transition d'une graine (garde pour la derniere graine : appele par case). */
export function transitionFrame(seed: number): { cos: number; sin: number; shift: number } {
  if (frameSeed !== seed) {
    const a = seedUnit(seed, 1) * Math.PI * 2;
    const band = Math.floor(seedUnit(seed, 2) * 3), r = seedUnit(seed, 3);
    const shift = band === 0 ? -(0.75 + r * (TRANSITION_SHIFT - 0.75)) : band === 1 ? (r - 0.5) * 0.6 : 0.75 + r * (TRANSITION_SHIFT - 0.75);
    frameCache = { cos: Math.cos(a), sin: Math.sin(a), shift };
    frameSeed = seed;
  }
  return frameCache;
}

/** Coordonnee de region au point (x, z) : environ -3 (foret) a +3 (plaine seche) le long de l'axe de la graine sur une
 *  carte x20, decalee de `shift` (le centre du monde, ou est le camp, n'est plus toujours en clairiere). */
export function transitionCoord(seed: number, x: number, z: number): number {
  const frame = transitionFrame(seed);
  const warp = (fbm(seed + 911, x / 90, z / 90) - 0.5) * 60 + (fbm(seed + 913, x / 22, z / 22) - 0.5) * 20;
  return (x * frame.cos + z * frame.sin + warp) / UNIT + frame.shift;
}

/** Poids des trois biomes au point (x, z), de somme 1. */
export function transitionWeights(seed: number, x: number, z: number): TransitionWeights {
  const u = transitionCoord(seed, x, z);
  const aride = smoothstep(0.65, 1.35, u);
  const foret = 1 - smoothstep(-1.35, -0.65, u);
  return { foret, clairiere: Math.max(0, 1 - aride - foret), aride };
}
