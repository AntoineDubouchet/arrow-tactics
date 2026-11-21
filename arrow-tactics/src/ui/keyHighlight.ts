/**
 * Surbrillance clavier des boutons du HUD (2026-11-20, retour d'Antoine) : le bouton dont le raccourci
 * est enfonce (sorts 1 a 6, Inventaire I, Construire B) prend la surbrillance du survol, par la classe
 * HUD_KEY_HELD_CLASS (regle generique des boutons, ui/style.css). C'est une source parmi d'autres : le
 * survol (:hover) et le sort actif (.hero-action-slot--active) sont independants, relacher une touche ne
 * retire que la sienne.
 *  - appui bref : surbrillance gardee au moins KEY_FLASH_MIN_MS, pour rester perceptible ;
 *  - maintien : surbrillance jusqu'au relachement ; la repetition automatique du clavier ne relance
 *    aucune action (les raccourcis filtrent event.repeat) et ne change rien ici ;
 *  - perte de focus, onglet masque, changement de contexte (pause, ecran, editeur : releaseAll, appele
 *    par main.ts) : tout est retire aussitot, aucun contour bloque.
 * Touches suivies par KeyboardEvent.code : meme touche physique a l'appui et au relachement, que Maj
 * ait change entre-temps ou non. Interface seulement : aucun etat de jeu.
 */
export const HUD_KEY_HELD_CLASS = 'hud-key-held';
export const KEY_FLASH_MIN_MS = 150;

interface HeldKey {
  element: HTMLElement;
  /** performance.now() de l'appui. */
  since: number;
  /** Retrait differe d'un appui bref (setTimeout), 0 sinon. */
  timer: number;
}

export class KeyHighlights {
  private readonly held = new Map<string, HeldKey>();

  constructor() {
    window.addEventListener('keyup', (event) => this.release(event.code));
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.releaseAll();
    });
  }

  /** Touche `code` enfoncee pour le bouton `element` (raccourci accepte dans le contexte courant). Les
   *  appuis repetes d'une touche deja tenue ne changent rien. */
  press(code: string, element: HTMLElement): void {
    const current = this.held.get(code);
    if (current) {
      // Nouvel appui pendant le retrait differe d'un appui bref : il compte comme un nouvel appui.
      const released = current.timer !== 0;
      window.clearTimeout(current.timer);
      current.timer = 0;
      if (current.element === element) {
        if (released) current.since = performance.now();
        return;
      }
      this.held.delete(code);
      this.refresh(current.element);
    }
    this.held.set(code, { element, since: performance.now(), timer: 0 });
    element.classList.add(HUD_KEY_HELD_CLASS);
  }

  /** Relachement de `code` : retrait de sa surbrillance, apres KEY_FLASH_MIN_MS depuis l'appui. */
  release(code: string): void {
    const entry = this.held.get(code);
    if (!entry || entry.timer) return;
    const left = KEY_FLASH_MIN_MS - (performance.now() - entry.since);
    if (left > 0) {
      entry.timer = window.setTimeout(() => this.drop(code, entry), left);
      return;
    }
    this.drop(code, entry);
  }

  /** Retire tout, sans delai (perte de focus, changement de contexte). */
  releaseAll(): void {
    for (const [code, entry] of [...this.held]) this.drop(code, entry);
  }

  /** Vrai si une touche est tenue (ou un appui bref encore affiche). */
  any(): boolean {
    return this.held.size > 0;
  }

  private drop(code: string, entry: HeldKey): void {
    if (this.held.get(code) !== entry) return;
    window.clearTimeout(entry.timer);
    this.held.delete(code);
    this.refresh(entry.element);
  }

  /** La classe reste tant qu'une autre touche tenue vise le meme bouton. */
  private refresh(element: HTMLElement): void {
    const stillHeld = [...this.held.values()].some((e) => e.element === element);
    element.classList.toggle(HUD_KEY_HELD_CLASS, stillHeld);
  }
}
