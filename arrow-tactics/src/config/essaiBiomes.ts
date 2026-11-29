import { fbm, smoothstep } from './maps/proceduralNoise';

/**
 * ESSAI (recherche, passe « sol du camp et biomes » du 2026-11-26, demande d'Antoine) : TRANSITION ENTRE BIOMES dans
 * une meme carte, option de monde `biomes` (config/essaiMonde.ts) : FORET a l'ouest, CLAIRIERE au centre (le camp),
 * PLAINE SECHE a l'est. Chaque region est grande (une carte x20 fait 420 cases : clairiere pure sur environ 90 cases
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

/** Coordonnee de region au point (x, z) : environ -3 (ouest, foret) a +3 (est, plaine seche) sur une carte x20. */
export function transitionCoord(seed: number, x: number, z: number): number {
  const warp = (fbm(seed + 911, x / 90, z / 90) - 0.5) * 60 + (fbm(seed + 913, x / 22, z / 22) - 0.5) * 20;
  return (x + warp) / UNIT;
}

/** Poids des trois biomes au point (x, z), de somme 1. */
export function transitionWeights(seed: number, x: number, z: number): TransitionWeights {
  const u = transitionCoord(seed, x, z);
  const aride = smoothstep(0.65, 1.35, u);
  const foret = 1 - smoothstep(-1.35, -0.65, u);
  return { foret, clairiere: Math.max(0, 1 - aride - foret), aride };
}
