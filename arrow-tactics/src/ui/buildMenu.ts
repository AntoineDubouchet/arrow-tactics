/**
 * Barre « Construire » (2026-11-02, Survie en temps reel ; illustree le 2026-11-22, HUD V1), en bas au centre.
 * Le bouton (touche B) est actif quand un Villageois ou un Heros est selectionne ; il ouvre au-dessus de lui les
 * cartes des batiments, une par batiment : vignette du vrai modele, nom, cout en icones. Le survol (ou le focus
 * clavier) d'une carte affiche son infobulle : nom, cout, description, niveau de ville requis, raison d'un blocage.
 * Choisir une carte lance le mode de placement existant (main.ts, requestPlaceBuilding). Donnees deja mises en
 * forme par main.ts, groupes compris : aucune categorie ni commande inventee ici.
 *
 * GROUPES (2026-12-04, demande d'Antoine) : les cartes sont rangees en groupes titres (« Village & économie »,
 * « Armée », « Défense »), cote a cote, chacun en grille de N colonnes (main.ts buildMenuGroups) ; tous visibles des
 * l'ouverture ; sur un ecran etroit, un groupe passe a la ligne avec son titre. Les cartes sont creees une fois puis
 * MISES A JOUR SUR PLACE (cout, disponibilite, vignette) : le panneau etait reconstruit des qu'un cout ou un stock
 * changeait (toutes les 250 ms au plus), et un clic tombe entre l'appui et le relachement sur une carte remplacee
 * etait perdu (frequent en pleine vague, quand les depots et le butin font bouger le stock).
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

/** Groupe titre du menu (2026-12-04) : ses cartes, dans l'ordre, en grille de `columns` colonnes. */
export interface BuildMenuGroup {
  title: string;
  columns: number;
  choices: readonly BuildChoice[];
}

/** Largeur de la carte d'une tuile (px, ui/hud.css `.build-menu-tip`) et marge gardee au bord de l'ecran. */
const TIP_WIDTH = 250;
const TIP_MARGIN = 8;

/** Elements d'une carte, gardes pour la mettre a jour sans la remplacer. */
interface Card {
  item: HTMLButtonElement;
  thumb: HTMLElement;
  name: HTMLElement;
  cost: HTMLElement;
  tip: HTMLElement;
  /** Dernier etat applique (comparaison) et choix courant (lu au clic). */
  key: string;
  choice: BuildChoice;
}

export class BuildMenu {
  private readonly root: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly panel: HTMLElement;
  /** Structure affichee (titres, colonnes, identifiants) : les cartes ne sont recreees que si elle change. */
  private structure = '';
  private readonly cards = new Map<string, Card>();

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

  open(groups: readonly BuildMenuGroup[]): void {
    this.refresh(groups);
    this.panel.hidden = false;
    this.button.classList.add('build-menu-button--open');
    this.placeTips();
  }

  close(): void {
    this.panel.hidden = true;
    this.button.classList.remove('build-menu-button--open');
  }

  /** Met a jour les cartes (couts, disponibilite, vignettes) ; ne recree les groupes que si leur structure change. */
  refresh(groups: readonly BuildMenuGroup[]): void {
    const structure = JSON.stringify(groups.map((g) => [g.title, g.columns, g.choices.map((c) => c.id)]));
    if (structure !== this.structure) {
      this.structure = structure;
      this.build(groups);
    }
    for (const group of groups) for (const choice of group.choices) this.update(choice);
    this.placeTips();
  }

  /** Groupes titres et cartes vides (remplies par update). */
  private build(groups: readonly BuildMenuGroup[]): void {
    this.panel.replaceChildren();
    this.cards.clear();
    const all = document.createElement('div');
    all.className = 'build-menu-groups';
    all.addEventListener('scroll', () => this.placeTips());
    this.panel.appendChild(all);
    for (const group of groups) {
      const section = document.createElement('section');
      section.className = 'build-menu-group';
      const title = document.createElement('div');
      title.className = 'build-menu-title';
      title.textContent = group.title;
      const grid = document.createElement('div');
      grid.className = 'build-menu-grid';
      grid.style.setProperty('--build-menu-columns', String(Math.max(1, group.columns)));
      section.append(title, grid);
      all.appendChild(section);
      for (const choice of group.choices) grid.appendChild(this.createCard(choice).item);
    }
    if (groups.every((g) => g.choices.length === 0)) {
      const empty = document.createElement('div');
      empty.className = 'build-menu-hint';
      empty.textContent = 'Aucun bâtiment disponible';
      this.panel.appendChild(empty);
    }
  }

  private createCard(choice: BuildChoice): Card {
    const item = document.createElement('button');
    item.className = 'build-menu-item';
    item.dataset['buildingId'] = choice.id;
    const thumb = document.createElement('span');
    thumb.className = 'build-menu-thumb';
    const name = document.createElement('span');
    name.className = 'build-menu-name';
    const cost = document.createElement('span');
    cost.className = 'build-menu-cost';
    // Infobulle de la carte (survol, focus) : tout ce qu'il faut pour decider, a partir des memes donnees.
    const tip = document.createElement('span');
    tip.className = 'build-menu-tip';
    item.append(thumb, name, cost, tip);
    const card: Card = { item, thumb, name, cost, tip, key: '', choice };
    // Choix COURANT lu au clic : la carte n'est jamais remplacee pendant qu'on clique dessus.
    item.addEventListener('click', () => {
      if (!card.choice.enabled) return;
      this.close();
      this.onChoose(card.choice.id);
    });
    this.cards.set(choice.id, card);
    return card;
  }

  /** Applique l'etat de `choice` a sa carte, seulement s'il a change. */
  private update(choice: BuildChoice): void {
    const card = this.cards.get(choice.id);
    if (!card) return;
    card.choice = choice;
    const key = JSON.stringify(choice);
    if (key === card.key) return;
    card.key = key;
    const { item, thumb, name, cost, tip } = card;
    item.classList.toggle('build-menu-item--locked', choice.locked === true);
    item.disabled = !choice.enabled;
    const shownIcon = thumb.querySelector('img');
    if (choice.icon) {
      if (shownIcon) { if (shownIcon.getAttribute('src') !== choice.icon) shownIcon.src = choice.icon; }
      else {
        const img = document.createElement('img');
        img.src = choice.icon;
        img.alt = '';
        thumb.appendChild(img);
      }
    } else shownIcon?.remove();
    name.textContent = choice.name;
    setTextWithResourceIcons(cost, choice.cost);
    const tipName = document.createElement('span');
    tipName.className = 'build-menu-tip-name';
    tipName.textContent = choice.name;
    const tipCost = document.createElement('span');
    tipCost.className = 'build-menu-tip-cost';
    setTextWithResourceIcons(tipCost, choice.cost);
    tip.replaceChildren(tipName, tipCost);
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
  }

  /** Place la carte de chaque tuile au-dessus d'elle, en coordonnees d'ecran (elle sort ainsi de la grille
   *  defilante) et sans depasser les bords de la fenetre. Calcule a l'ouverture, a chaque mise a jour, au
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
