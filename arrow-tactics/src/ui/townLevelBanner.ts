/**
 * BANNIERE DE MONTEE DE NIVEAU DE LA VILLE (2026-12-04, demande d'Antoine : « Il faut rajouter un effet plus visuel lors
 * du passage de niveau. Il faut que le joueur le sache ») : au centre haut de l'ecran, ou que regarde la camera,
 * pendant ~3,6 s : blason de l'Hotel de ville, « HÔTEL DE VILLE », « NIVEAU N » en grand (eclat dore), puis ce que le
 * niveau apporte (run/townLevelNews.ts). Entree en grossissant, halo qui rayonne, sortie en fondu (CSS, hud.css).
 * Ne capte aucun clic (le jeu continue dessous) ; une nouvelle montee pendant l'affichage le relance. Interface
 * seulement : rien de la simulation.
 */
const SHOW_MS = 3600;

export class TownLevelBanner {
  private readonly root: HTMLElement;
  private readonly level: HTMLElement;
  private readonly lines: HTMLElement;
  private timer: number | null = null;

  constructor(parent: HTMLElement = document.body) {
    this.root = document.createElement('div');
    this.root.className = 'town-levelup';
    this.root.setAttribute('role', 'status');
    this.root.setAttribute('aria-live', 'polite');
    this.root.hidden = true;
    const glow = document.createElement('div');
    glow.className = 'town-levelup-glow';
    const crest = document.createElement('div');
    crest.className = 'town-levelup-crest';
    const kicker = document.createElement('div');
    kicker.className = 'town-levelup-kicker';
    kicker.textContent = 'Hôtel de ville';
    this.level = document.createElement('div');
    this.level.className = 'town-levelup-level';
    this.lines = document.createElement('ul');
    this.lines.className = 'town-levelup-lines';
    this.root.append(glow, crest, kicker, this.level, this.lines);
    parent.appendChild(this.root);
  }

  /** Affiche (ou relance) la banniere du niveau `level` avec ses lignes. */
  show(level: number, lines: readonly string[]): void {
    this.level.textContent = `Niveau ${level}`;
    this.lines.replaceChildren(...lines.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
    this.root.hidden = false;
    this.root.classList.remove('is-playing');
    void this.root.offsetWidth;
    this.root.classList.add('is-playing');
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.hide(), SHOW_MS);
  }

  /** Retire la banniere (fin d'affichage, fin de partie). */
  hide(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    this.root.classList.remove('is-playing');
    this.root.hidden = true;
  }

  /** Affichee en ce moment (controles et tests). */
  visible(): boolean {
    return !this.root.hidden;
  }
}
