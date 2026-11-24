/**
 * Lissage du DEFILEMENT de la camera par les bords (2026-11-24, G71, demande d'Antoine : le deplacement etait
 * « rugueux »). Avant : la vitesse passait de 0 a la vitesse de croisiere (et retour) en UNE image, a chaque entree
 * et sortie du bord et a chaque changement de direction.
 *
 * Modele : la commande du joueur donne une vitesse VISEE (px d'ecran par seconde) ; la vitesse reelle la rejoint par
 * un filtre du premier ordre (exponentiel), integre EXACTEMENT sur la duree de l'image :
 *  - pas d'oscillation ni de depassement possibles (premier ordre) ; un changement de direction passe par une
 *    courbe continue ;
 *  - meme trajectoire quelle que soit la cadence d'affichage (60, 144, 240 images par seconde : memes distances,
 *    a l'arrondi pres) : rien ne depend du nombre d'images, seulement du temps ecoule ;
 *  - la reponse commence a la premiere image (la vitesse croit aussitot), l'arret est court.
 * Aucune destination n'est memorisee : seulement une vitesse. Un recentrage explicite (Espace, minimap, suivi du
 * Heros) pose la camera directement et appelle `stop()` : rien ne peut la ramener vers un ancien point.
 *
 * Module pur (aucun DOM, aucun rendu) : main.ts fournit la vitesse visee et applique le deplacement rendu
 * (Renderer.pan). Le glisser (clic gauche + droit) ne passe PAS par ce lissage : il reste exact, au pixel.
 */

/** Reglages (PROVISOIRES, a juger en jeu). Constantes de temps du filtre : la vitesse parcourt 63 % de l'ecart en
 *  une constante, 95 % en trois. */
export const CAMERA_GLIDE = {
  /** Mise en mouvement et changement de direction (s) : 95 % de la vitesse en ~0,2 s. */
  accelSeconds: 0.07,
  /** Arret (s) : 95 % de la vitesse perdue en ~0,14 s ; distance de glisse = vitesse x cette valeur
   *  (40 px d'ecran a 900 px/s). */
  stopSeconds: 0.045,
  /** Sous cette vitesse (px/s) a l'arret, le mouvement est termine (plus aucune derive). */
  restSpeed: 3,
  /** Duree d'image maximale integree (s) : une image tres longue ne projette pas la camera au loin. */
  maxFrameSeconds: 0.1,
} as const;

export class CameraGlide {
  /** Vitesse actuelle (px d'ecran par seconde). */
  vx = 0;
  vy = 0;

  /** Vrai tant qu'un mouvement residuel existe. */
  get moving(): boolean {
    return this.vx !== 0 || this.vy !== 0;
  }

  /** Annule tout mouvement, aussitot (pause, chargement, perte du focus, recentrage explicite, glisser). */
  stop(): void {
    this.vx = 0;
    this.vy = 0;
  }

  /**
   * Avance de `dt` secondes vers la vitesse visee (`targetVx`, `targetVy`) ; renvoie le deplacement (px d'ecran) de
   * cette image. Vitesse visee nulle : freinage (stopSeconds), puis arret franc sous restSpeed.
   */
  step(targetVx: number, targetVy: number, dt: number): { dx: number; dy: number } {
    const t = Math.min(Math.max(dt, 0), CAMERA_GLIDE.maxFrameSeconds);
    if (t === 0) return { dx: 0, dy: 0 };
    const stopping = targetVx === 0 && targetVy === 0;
    if (stopping && !this.moving) return { dx: 0, dy: 0 };
    const tau = stopping ? CAMERA_GLIDE.stopSeconds : CAMERA_GLIDE.accelSeconds;
    const k = Math.exp(-t / tau);
    // Integrale exacte de v(s) = cible + (v0 - cible) e^(-s/tau) sur [0, t].
    const dx = targetVx * t + (this.vx - targetVx) * tau * (1 - k);
    const dy = targetVy * t + (this.vy - targetVy) * tau * (1 - k);
    this.vx = targetVx + (this.vx - targetVx) * k;
    this.vy = targetVy + (this.vy - targetVy) * k;
    if (stopping && Math.hypot(this.vx, this.vy) < CAMERA_GLIDE.restSpeed) this.stop();
    return { dx, dy };
  }
}
