/**
 * Ligne economique permanente (2026-11-02), tout en haut a droite : nourriture (2026-11-22, G64), bois,
 * pierre et or STOCKES (seuls utilisables pour payer : ce que le Heros porte
 * n'y figure pas), population utilisee / maximum. Remplace le compteur FPS
 * (desormais en mode debug), l'or et la population separes, le stock du HUD
 * du Heros. Mise a jour a chaque frame, DOM touche seulement si une valeur
 * change.
 *
 * Compteurs d'unites (2026-12-05, demande d'Antoine : « un petit indicateur "nombre d'unites militaires" en haut a
 * droite [...] au meme titre qu'un petit onglet "nombre de villageois", si on clique dessus on selectionne une unite
 * du type aleatoire ») : Villageois et Militaires du joueur, apres la population, chacun un bouton ; le clic est
 * transmis a l'orchestration (`onPick`), qui selectionne une unite au hasard et centre la camera dessus.
 */
export interface EconomyState {
  food: number;
  wood: number;
  stone: number;
  /** Or stocke, deja formate (formatGold). */
  gold: string;
  popUsed: number;
  popMax: number;
  /** Villageois vivants du joueur. */
  villagers: number;
  /** Unites militaires vivantes du joueur (ni Villageois, ni Heros, ni batiment). */
  military: number;
}

/** Compteur d'unites cliquable de la ligne economique. */
export type UnitCounterKind = 'villagers' | 'military';

const COUNTER_TITLES: Record<UnitCounterKind, (n: number) => string> = {
  villagers: (n) => `Villageois : ${n} — clic : en sélectionner un au hasard et centrer la caméra dessus`,
  military: (n) => `Unités militaires : ${n} (ni Villageois, ni Héros) — clic : en sélectionner une au hasard et centrer la caméra dessus`,
};

export class EconomyHud {
  private readonly root: HTMLElement;
  private readonly values = new Map<string, HTMLElement>();
  private readonly counters = new Map<UnitCounterKind, HTMLButtonElement>();
  private shown = '';
  /** Clic sur un compteur d'unites (orchestration, main.ts). */
  onPick: ((kind: UnitCounterKind) => void) | null = null;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'economy-hud';
    const entries: [key: 'food' | 'wood' | 'stone' | 'gold' | 'pop', label: string, title: string][] = [
      ['food', 'Nourriture', 'Nourriture de la ville : cueillie aux buissons de baies, déposée à l’Hôtel de ville ; paie le recrutement de toutes les unités et quelques améliorations'],
      ['wood', 'Bois', 'Bois du joueur : crédité dès la récolte ou le ramassage'],
      ['stone', 'Pierre', 'Pierre du joueur : créditée dès la récolte ou le ramassage'],
      ['gold', 'Or', 'Or du joueur (monnaie) : gisements d’or, Mines'],
      ['pop', 'Pop.', 'Population : unités du joueur / maximum (+5 par Maison)'],
    ];
    for (const [key, label, title] of entries) {
      const item = document.createElement('span');
      item.className = `economy-hud-item economy-hud-item--${key}`;
      item.title = title;
      this.root.appendChild(this.fillItem(item, key, label));
    }
    // Compteurs d'unites (2026-12-05) : boutons, separes de l'economie par un trait.
    const counters: [kind: UnitCounterKind, label: string][] = [
      ['villagers', 'Villageois'],
      ['military', 'Militaires'],
    ];
    const group = document.createElement('span');
    group.className = 'economy-hud-counters';
    for (const [kind, label] of counters) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `economy-hud-item economy-hud-counter economy-hud-item--${kind}`;
      button.dataset['counter'] = kind;
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        this.onPick?.(kind);
      });
      this.counters.set(kind, button);
      group.appendChild(this.fillItem(button, kind, label));
    }
    this.root.appendChild(group);
    document.body.appendChild(this.root);
    this.setVisible(false);
  }

  /** Icone, nom (masque en HUD compact, ui/hud.css) et valeur d'un element de la ligne. */
  private fillItem<T extends HTMLElement>(item: T, key: string, label: string): T {
    const icon = document.createElement('i');
    icon.className = `economy-hud-icon economy-hud-icon--${key}`;
    // Nom dans son propre element (2026-11-22, G64) : masque en HUD compact (ui/style.css), l'icone, la valeur et
    // l'infobulle restent.
    const name = document.createElement('span');
    name.className = 'economy-hud-label';
    name.textContent = `${label} `;
    const value = document.createElement('b');
    value.className = 'economy-hud-value';
    item.append(icon, name, value);
    this.values.set(key, value);
    return item;
  }

  update(state: EconomyState): void {
    const key = `${state.food}|${state.wood}|${state.stone}|${state.gold}|${state.popUsed}|${state.popMax}|${state.villagers}|${state.military}`;
    if (key === this.shown) return;
    this.shown = key;
    this.values.get('food')!.textContent = String(state.food);
    this.values.get('wood')!.textContent = String(state.wood);
    this.values.get('stone')!.textContent = String(state.stone);
    this.values.get('gold')!.textContent = state.gold;
    this.values.get('pop')!.textContent = `${state.popUsed} / ${state.popMax}`;
    this.root.classList.toggle('economy-hud--pop-full', state.popUsed >= state.popMax);
    for (const kind of ['villagers', 'military'] as const) {
      const n = state[kind];
      this.values.get(kind)!.textContent = String(n);
      const button = this.counters.get(kind)!;
      button.title = COUNTER_TITLES[kind](n);
      button.disabled = n === 0;
    }
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  /** Ancre de l'animation de gain / perte d'or (ui/coinPopup.ts) : la
   *  valeur d'or de la ligne. */
  get goldElement(): HTMLElement {
    return this.values.get('gold')!;
  }
}
