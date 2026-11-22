/**
 * Ligne economique permanente (2026-11-02), tout en haut a droite : nourriture (2026-11-22, G64), bois,
 * pierre et or STOCKES (seuls utilisables pour payer : ce que le Heros porte
 * n'y figure pas), population utilisee / maximum. Remplace le compteur FPS
 * (desormais en mode debug), l'or et la population separes, le stock du HUD
 * du Heros. Mise a jour a chaque frame, DOM touche seulement si une valeur
 * change.
 */
export interface EconomyState {
  food: number;
  wood: number;
  stone: number;
  /** Or stocke, deja formate (formatGold). */
  gold: string;
  popUsed: number;
  popMax: number;
}

export class EconomyHud {
  private readonly root: HTMLElement;
  private readonly values = new Map<keyof EconomyState | 'pop', HTMLElement>();
  private shown = '';

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'economy-hud';
    const entries: [key: 'food' | 'wood' | 'stone' | 'gold' | 'pop', label: string, title: string][] = [
      ['food', 'Nourriture', 'Nourriture de la ville : cueillie aux buissons de baies, déposée à l’Hôtel de ville ; paie le recrutement de toutes les unités et quelques améliorations'],
      ['wood', 'Bois', 'Bois du joueur : crédité dès la récolte ou le ramassage'],
      ['stone', 'Pierre', 'Pierre du joueur : créditée dès la récolte ou le ramassage'],
      ['gold', 'Or', 'Or du joueur (monnaie) : tas ramassés d’un clic, gisements d’or, Mines'],
      ['pop', 'Pop.', 'Population : unités du joueur / maximum (+5 par Maison)'],
    ];
    for (const [key, label, title] of entries) {
      const item = document.createElement('span');
      item.className = `economy-hud-item economy-hud-item--${key}`;
      item.title = title;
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
      this.root.appendChild(item);
    }
    document.body.appendChild(this.root);
    this.setVisible(false);
  }

  update(state: EconomyState): void {
    const key = `${state.food}|${state.wood}|${state.stone}|${state.gold}|${state.popUsed}|${state.popMax}`;
    if (key === this.shown) return;
    this.shown = key;
    this.values.get('food')!.textContent = String(state.food);
    this.values.get('wood')!.textContent = String(state.wood);
    this.values.get('stone')!.textContent = String(state.stone);
    this.values.get('gold')!.textContent = state.gold;
    this.values.get('pop')!.textContent = `${state.popUsed} / ${state.popMax}`;
    this.root.classList.toggle('economy-hud--pop-full', state.popUsed >= state.popMax);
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
