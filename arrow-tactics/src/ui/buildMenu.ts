/**
 * Barre « Construire » (2026-11-02, Survie en temps reel ; illustree le 2026-11-22, HUD V1), en bas au centre.
 * Le bouton (touche B) est actif quand un Villageois ou un Heros est selectionne ; il ouvre au-dessus de lui une
 * grille de tuiles, une par batiment : vignette du vrai modele, nom, cout en icones. Le survol (ou le focus
 * clavier) d'une tuile affiche sa carte : nom, cout, description, niveau de ville requis, raison d'un blocage.
 * Choisir une tuile lance le mode de placement existant (main.ts, requestPlaceBuilding). Donnees deja mises en
 * forme par main.ts : aucune categorie ni commande inventee ici.
 */
import { setTextWithResourceIcons } from './resourceIcons';

export interface BuildChoice {
  id: string;
  name: string;
  /** Cout lisible (« 20 or, 10 bois »). */
  cost: string;
  enabled: boolean;
  /** Raison d'indisponibilite. */
  hint?: string;
  /** Description courte (« Débloque la coupe des arbres »). */
  description?: string;
  /** Niveau de ville requis (2026-11-21, G63) : « Débloqué au niveau : X » sous la description. */
  unlockLevel?: number;
  /** Vrai tant que la ville n'a pas ce niveau (choix verrouille, en plus d'etre indisponible). */
  locked?: boolean;
  /** Vignette du modele (render/hudThumbnails.ts) ; null tant qu'elle n'est pas prete. */
  icon?: string | null;
}

/** Largeur de la carte d'une tuile (px, ui/hud.css `.build-menu-tip`) et marge gardee au bord de l'ecran. */
const TIP_WIDTH = 250;
const TIP_MARGIN = 8;

export class BuildMenu {
  private readonly root: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private shown = '';

  constructor(
    private readonly onToggle: () => void,
    private readonly onChoose: (buildingId: string) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'build-menu';
    this.panel = document.createElement('div');
    this.panel.className = 'build-menu-panel';
    this.panel.hidden = true;
    this.button = document.createElement('button');
    this.button.className = 'build-menu-button';
    const icon = document.createElement('i');
    icon.className = 'build-menu-button-icon';
    // Raccourci B (2026-11-20), presente comme le I de l'Inventaire.
    const key = document.createElement('kbd');
    key.textContent = 'B';
    this.button.append(icon, 'Construire', key);
    this.button.addEventListener('click', () => this.onToggle());
    this.root.append(this.panel, this.button);
    document.body.appendChild(this.root);
    window.addEventListener('resize', () => this.placeTips());
    this.setVisible(false);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) this.close();
  }

  /** Bouton actif (Villageois ou Heros selectionne) ; inactif, le panneau se ferme. */
  setEnabled(enabled: boolean, hint: string): void {
    this.button.disabled = !enabled;
    this.button.title = enabled ? 'Choisir un bâtiment à construire (touche B)' : hint;
    if (!enabled) this.close();
  }

  /** Bouton Construire affiche (Survie en cours), actif ou non : cible de la surbrillance clavier. */
  shownButton(): HTMLButtonElement | null {
    return this.root.hidden ? null : this.button;
  }

  /** Touche B (2026-11-20) : exactement le clic du bouton, donc les memes conditions (sans effet sur un
   *  bouton grise ou masque). */
  pressFromKey(): void {
    if (!this.root.hidden) this.button.click();
  }

  isOpen(): boolean {
    return !this.panel.hidden;
  }

  open(choices: readonly BuildChoice[]): void {
    this.refresh(choices);
    this.panel.hidden = false;
    this.button.classList.add('build-menu-button--open');
    this.placeTips();
  }

  close(): void {
    this.panel.hidden = true;
    this.button.classList.remove('build-menu-button--open');
  }

  /** Met a jour la grille (couts, disponibilite, vignettes) sans la reconstruire si rien n'a change. */
  refresh(choices: readonly BuildChoice[]): void {
    const key = JSON.stringify(choices);
    if (key === this.shown) return;
    this.shown = key;
    this.panel.replaceChildren();
    const title = document.createElement('div');
    title.className = 'build-menu-title';
    title.textContent = 'Bâtiments';
    this.panel.appendChild(title);
    const grid = document.createElement('div');
    grid.className = 'build-menu-grid';
    grid.addEventListener('scroll', () => this.placeTips());
    this.panel.appendChild(grid);
    for (const choice of choices) {
      const item = document.createElement('button');
      item.className = 'build-menu-item';
      item.classList.toggle('build-menu-item--locked', choice.locked === true);
      item.dataset['buildingId'] = choice.id;
      item.disabled = !choice.enabled;
      const thumb = document.createElement('span');
      thumb.className = 'build-menu-thumb';
      if (choice.icon) {
        const img = document.createElement('img');
        img.src = choice.icon;
        img.alt = '';
        thumb.appendChild(img);
      }
      const name = document.createElement('span');
      name.className = 'build-menu-name';
      name.textContent = choice.name;
      const cost = document.createElement('span');
      cost.className = 'build-menu-cost';
      setTextWithResourceIcons(cost, choice.cost);
      // Carte de la tuile (survol, focus) : tout ce qu'il faut pour decider, a partir des memes donnees.
      const tip = document.createElement('span');
      tip.className = 'build-menu-tip';
      const tipName = document.createElement('span');
      tipName.className = 'build-menu-tip-name';
      tipName.textContent = choice.name;
      const tipCost = document.createElement('span');
      tipCost.className = 'build-menu-tip-cost';
      setTextWithResourceIcons(tipCost, choice.cost);
      tip.append(tipName, tipCost);
      if (choice.description) {
        const description = document.createElement('span');
        description.className = 'build-menu-hint build-menu-description';
        description.textContent = choice.description;
        tip.appendChild(description);
      }
      if (choice.unlockLevel !== undefined) {
        const unlock = document.createElement('span');
        unlock.className = 'build-menu-hint build-menu-unlock';
        unlock.textContent = `Débloqué au niveau : ${choice.unlockLevel}`;
        tip.appendChild(unlock);
      }
      if (!choice.enabled && choice.hint) {
        const hint = document.createElement('span');
        hint.className = 'build-menu-hint build-menu-reason';
        hint.textContent = choice.hint;
        tip.appendChild(hint);
      }
      item.append(thumb, name, cost, tip);
      item.addEventListener('click', () => {
        if (!choice.enabled) return;
        this.close();
        this.onChoose(choice.id);
      });
      grid.appendChild(item);
    }
    if (choices.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'build-menu-hint';
      empty.textContent = 'Aucun bâtiment disponible';
      this.panel.appendChild(empty);
    }
    this.placeTips();
  }

  /** Place la carte de chaque tuile au-dessus d'elle, en coordonnees d'ecran (elle sort ainsi de la grille
   *  defilante) et sans depasser les bords de la fenetre. Calcule a l'ouverture, a chaque reconstruction, au
   *  defilement et au redimensionnement : une tuile grisee ne recoit pas d'evenement de souris, l'affichage au
   *  survol est donc gere en CSS (ui/hud.css). */
  private placeTips(): void {
    if (this.panel.hidden) return;
    for (const item of this.panel.querySelectorAll<HTMLElement>('.build-menu-item')) {
      const rect = item.getBoundingClientRect();
      const wanted = rect.left + rect.width / 2 - TIP_WIDTH / 2;
      const left = Math.min(Math.max(wanted, TIP_MARGIN), Math.max(TIP_MARGIN, innerWidth - TIP_WIDTH - TIP_MARGIN));
      item.style.setProperty('--tip-left', `${Math.round(left)}px`);
      item.style.setProperty('--tip-bottom', `${Math.round(innerHeight - rect.top + 8)}px`);
    }
  }
}
