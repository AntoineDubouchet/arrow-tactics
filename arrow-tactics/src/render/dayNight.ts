/**
 * CYCLE JOUR / NUIT (2026-12-05, demande d'Antoine : « un mode jour nuit qui alterne toutes les 7 minutes ? Fais une
 * transition, on verra bien ce que ca donne pour le depart » ; choix d'Antoine : 7 min de jour, 7 min de nuit).
 * PUREMENT VISUEL : aucun effet de jeu (vision, brouillard de guerre, vagues, combat inchanges).
 *
 * Fonction pure du temps de partie (World.time : suit la vitesse de jeu, arrete en pause, remis a zero a chaque
 * nouvelle partie) : la partie commence de jour ; crepuscule pendant les CREPUSCULE dernieres secondes du jour, aube
 * pendant les dernieres secondes de la nuit (transitions comprises dans les 7 minutes). Facteur de nuit 0 (jour) a 1
 * (nuit), en douceur (smoothstep). `?cycle=N` (adresse) : cycle complet de N secondes, memes proportions, pour
 * essayer vite ; `?cycle=0` : toujours jour.
 *
 * La nuit reprend l'ECLAIRAGE valide de l'ambiance d'essai « Sous-bois de nuit » (render/ambiance.ts, 2026-11-28) :
 * lumieres, brume de distance et fond, nappes de brume, foyers chauds renforces ; plus les fenetres allumees (lueurs
 * des modeles d'atelier, render/buildingKit.ts). Les teintes du sol et de la vegetation, calculees une fois au
 * chargement, restent celles du jour.
 */

/** Duree du jour et de la nuit (s de partie), transitions comprises. */
export const DAY_SECONDS = 420;
export const NIGHT_SECONDS = 420;
/** Duree du crepuscule (fin du jour) et de l'aube (fin de la nuit). */
export const TWILIGHT_SECONDS = 45;

const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const cycleParam = params?.get('cycle');
/** Echelle des durees (`?cycle=N` : cycle complet de N secondes) ; 0 : cycle coupe. */
const SCALE = cycleParam !== null && cycleParam !== undefined && cycleParam !== '' && Number.isFinite(Number(cycleParam)) ? Math.max(0, Number(cycleParam)) / (DAY_SECONDS + NIGHT_SECONDS) : 1;

function smooth(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

/** Facteur de nuit au temps de partie `t` (s) : 0 en plein jour, 1 en pleine nuit. */
export function nightFactorAt(t: number): number {
  if (SCALE === 0) return 0;
  const day = DAY_SECONDS * SCALE, night = NIGHT_SECONDS * SCALE, twilight = TWILIGHT_SECONDS * SCALE;
  const cycle = day + night;
  const p = ((t % cycle) + cycle) % cycle;
  if (p < day - twilight) return 0;
  if (p < day) return smooth((p - (day - twilight)) / twilight);
  if (p < cycle - twilight) return 1;
  return 1 - smooth((p - (cycle - twilight)) / twilight);
}

/** Duree d'un cycle complet (s de partie) ; 0 sans cycle. */
export function dayNightCycleSeconds(): number {
  return (DAY_SECONDS + NIGHT_SECONDS) * SCALE;
}
