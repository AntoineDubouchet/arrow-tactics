import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';

/**
 * FENETRE WINDOWS (Tauri 2, src-tauri/, 2026-11-14) : confinement du curseur pendant une partie.
 *
 * Dans la version navigateur, rien ne se passe (isTauri faux) : le meme code tourne partout.
 *
 * Dans la fenetre Windows, pendant une PARTIE ACTIVE (`gameActive`), le curseur reste visible et
 * libre a l'interieur de la fenetre, mais ne peut pas en sortir (Window.setCursorGrab, ClipCursor
 * de Windows) : pousser contre un bord fait defiler la camera (main.ts, updateEdgeScroll), on revient
 * selectionner, tracer un rectangle, cliquer dans le HUD. La souris est LIBEREE :
 * - par Echap (a chaque appui, meme quand Echap ne fait qu'annuler ou vider la selection) ;
 * - quand la fenetre perd le focus (Alt+Tab, clic ailleurs) ;
 * - des que la partie n'est plus active (menu de pause, ecran de fin, editeur).
 * Elle est REPRISE au premier clic dans la fenetre, si une partie est active (retour volontaire au
 * jeu) ; jamais au simple retour du focus, ou le curseur peut etre hors de la fenetre.
 */
export class DesktopCursorConfinement {
  readonly enabled = isTauri();
  private armed = true;
  private focused = true;
  private grabbed = false;
  private busy = false;
  private failed = false;

  constructor(private readonly gameActive: () => boolean) {
    if (!this.enabled) return;
    this.focused = document.hasFocus();
    const release = (): void => { this.focused = false; this.armed = false; this.apply(); };
    window.addEventListener('blur', release);
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') { this.armed = false; this.apply(); } }, true);
    window.addEventListener('pointerdown', () => { this.focused = true; this.armed = true; this.apply(); }, true);
    // Focus natif de la fenetre (plus sur que le seul evenement du navigateur integre).
    void getCurrentWindow().onFocusChanged(({ payload: focused }) => { if (focused) this.focused = true; else release(); });
    // Console de controle, comme arrowEconomy : etat du confinement.
    (window as unknown as { arrowDesktop: object }).arrowDesktop = { cursorGrabbed: () => this.grabbed };
  }

  /** A chaque image : suit l'etat de la partie (menu ouvert, fin de run...). */
  update(): void {
    if (this.enabled) this.apply();
  }

  private apply(): void {
    if (this.failed || this.busy) return;
    const want = this.armed && this.focused && this.gameActive();
    if (want === this.grabbed) return;
    this.busy = true;
    getCurrentWindow().setCursorGrab(want)
      .then(() => { this.grabbed = want; })
      .catch((err: unknown) => { this.failed = true; console.warn('Confinement du curseur impossible :', err); })
      .finally(() => { this.busy = false; });
  }
}
