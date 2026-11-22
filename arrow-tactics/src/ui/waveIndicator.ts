/**
 * Indicateur permanent "Vague N" (2026-08-10, demande d'Antoine : "afficher
 * les differentes vagues d'ennemi, actuelle et terminee"). Visible pendant
 * le placement ET la bataille (voir main.ts, startPlacement/quitToMenu) —
 * la banniere de fin de vague (Screens.showWaveComplete) affiche deja le
 * numero de la vague qui vient d'etre jouee ; ceci couvre le "actuelle",
 * consultable a tout moment sans attendre la fin de la vague.
 */
/** Duree d'affichage d'un message, celle de l'animation `wave-indicator-notice` (ui/style.css). */
const NOTICE_MS = 1600;

export class WaveIndicator {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly notice: HTMLElement;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'wave-indicator';
    this.title = document.createElement('span');
    this.detail = document.createElement('span');
    this.detail.className = 'wave-indicator-detail';
    this.notice = document.createElement('div');
    this.notice.className = 'wave-indicator-notice';
    this.root.append(this.title, this.detail, this.notice);
    document.body.appendChild(this.root);
    this.setVisible(false);
  }

  /** `detail` : ligne compacte facultative (total et groupes de la vague,
   *  renforts restants). */
  update(waveNumber: number, detail?: string): void {
    this.title.textContent = `Vague ${waveNumber}`;
    this.detail.textContent = detail ? ` · ${detail}` : '';
  }

  /** Message bref sous l'indicateur (arrivee de renforts), en fondu CSS :
   *  ni popup, ni interruption. Une seule ligne : un message remplace le
   *  precedent. Annonce `important` (2026-11-23, KI-72 : « Camp nettoye ! »
   *  etait aussitot remplace par le « +N or » du ramassage au contact, G42) :
   *  elle garde la ligne pendant son affichage (NOTICE_MS) ; un message
   *  ordinaire arrive entre-temps est montre juste apres (le dernier seulement),
   *  jamais perdu. Temps de l'interface, pas de la simulation. */
  flash(message: string, priority: 'normal' | 'important' = 'normal'): void {
    const now = performance.now();
    if (priority === 'normal' && now < this.holdUntil) {
      this.pending = message;
      if (this.pendingTimer === null) this.pendingTimer = window.setTimeout(() => this.flushPending(), this.holdUntil - now);
      return;
    }
    if (priority === 'important') this.holdUntil = now + NOTICE_MS;
    this.notice.textContent = message;
    this.notice.classList.remove('wave-indicator-notice--visible');
    void this.notice.offsetWidth;
    this.notice.classList.add('wave-indicator-notice--visible');
  }

  private holdUntil = 0;
  private pending: string | null = null;
  private pendingTimer: number | null = null;

  private flushPending(): void {
    this.pendingTimer = null;
    const message = this.pending;
    this.pending = null;
    if (message !== null) this.flash(message);
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? '' : 'none';
  }
}
