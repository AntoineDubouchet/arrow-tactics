import { HP_PER_PIP } from '../config/constants';
import { HERO_LEVELS, HERO_MAX_LEVEL } from '../data/hero';
import { createItemIcon } from './itemIcons';

/**
 * HUD des HEROS et de la VILLE (2026-11-01, direction Hero RTS ; refait le 2026-11-02 ; plusieurs Heros et
 * niveau de ville le 2026-11-21, G63, demande d'Antoine) :
 *  - une CARTE par Heros recrute, en bas a gauche, les suivantes empilees au-dessus de la premiere (ordre
 *    de recrutement) : portrait rond (clic : rend ce Heros actif et le selectionne), nom, barre de PV
 *    verte, barre de mana bleue, sort en cours ; a terre, carte grisee et compte a rebours de retour ; le
 *    Heros ACTIF a une carte surlignee ;
 *  - UNE barre d'action (6 emplacements, touches 1 a 6) : les sorts du Heros actif, son nom au-dessus ;
 *  - barre d'experience de la VILLE, tout en bas : « Ville · Niv. N », visible des le debut de la partie,
 *    meme sans aucun Heros ;
 *  - barre de progression de l'action en cours du Heros actif (main.ts) ;
 *  - bouton de l'inventaire du Heros actif (touche I).
 * Sans Heros recrute : ni carte, ni barre de sorts, ni bouton d'inventaire ; la barre de la ville reste.
 * Visible pendant la bataille (meme cycle de vie que GoldHud), mis a jour a chaque frame par main.ts.
 */
/** Touches des raccourcis de la barre d'action du Heros (KeyboardEvent.code :
 *  rang superieur du clavier, quelle que soit la disposition, AZERTY
 *  compris), dans l'ordre des six emplacements de sorts. */
const ACTION_SHORTCUT_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];

/** Emplacement (0 a 5) de la barre d'action associe a la touche `code`, null
 *  sinon — voir HeroHud.activateSlot. */
export function heroActionShortcutSlot(code: string): number | null {
  const index = ACTION_SHORTCUT_CODES.indexOf(code);
  return index >= 0 ? index : null;
}

/** Carte d'un Heros recrute (entite de la simulation). */
export interface HeroCardState {
  /** Id de l'entite. */
  id: number;
  /** Nom affiche (« Paladin », « Paladin 2 »). */
  name: string;
  /** Vignette du portrait, null tant qu'elle n'est pas prete. */
  portrait: string | null;
  /** Niveau (celui de la ville). */
  level: number;
  /** PV et mana, valeurs internes (PV : HP_PER_PIP par point affiche). */
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  /** Sort en cours d'incantation : nom et avancement (0..1), sinon null. */
  cast: { name: string; progress: number } | null;
  /** Secondes avant le retour (Heros a terre), sinon null. */
  respawnIn: number | null;
  /** Heros actif (barre de sorts, inventaire). */
  active: boolean;
}

export interface HeroSpellSlotState {
  id: string;
  name: string;
  cost: number;
  icon?: string;
  enabled: boolean;
  hint: string;
  castProgress: number | null;
  /** Secondes de recharge restantes (arrondies), null = aucune. */
  cooldown?: number | null;
  /** Sort en cours d'incantation ou de canalisation (Tourbillon), lu sur l'etat de la simulation :
   *  l'emplacement reste en surbrillance tant qu'il est vrai (2026-11-20). */
  active?: boolean;
}

export interface HeroHudState {
  /** Experience et niveau de la ville (World.town). */
  town: { level: number; xp: number };
  /** Heros recrutes du joueur, dans l'ordre de recrutement (vivants ou a terre). */
  heroes: HeroCardState[];
  /** Nom du Heros actif, null sans Heros. */
  activeName: string | null;
  /** Sorts du Heros actif, emplacement par emplacement (vide sans Heros). */
  spells: HeroSpellSlotState[];
  /** Action en cours du Heros actif : avancement (0..1) et secondes restantes, sinon null. */
  action: { progress: number; remaining: number } | null;
}

/** Barre horizontale avec texte centre. */
function bar(className: string): { root: HTMLElement; fill: HTMLElement; text: HTMLElement } {
  const root = document.createElement('div');
  root.className = `hero-bar ${className}`;
  const fill = document.createElement('div');
  fill.className = 'hero-bar-fill';
  const text = document.createElement('div');
  text.className = 'hero-bar-text';
  root.append(fill, text);
  return { root, fill, text };
}

/** Emplacements de la barre d'action (touches 1 a 6). */
const HERO_ACTION_SLOTS = 6;

const ratio = (value: number, max: number): string => `${Math.round(Math.min(1, Math.max(0, max > 0 ? value / max : 0)) * 1000) / 10}%`;

/** Elements d'une carte de Heros. */
interface HeroCard {
  id: number;
  root: HTMLElement;
  portrait: HTMLButtonElement;
  portraitUrl: string | null;
  name: HTMLElement;
  levelBadge: HTMLElement;
  levelUpText: HTMLElement;
  respawn: HTMLElement;
  hpBar: ReturnType<typeof bar>;
  manaBar: ReturnType<typeof bar>;
  castLine: HTMLElement;
  castName: HTMLElement;
  castFill: HTMLElement;
  last: string;
}

export class HeroHud {
  /** Pile des cartes (bas a gauche) : la premiere en bas, les suivantes au-dessus. */
  private readonly cardsRoot: HTMLElement;
  private cards: HeroCard[] = [];
  /** Bouton Inventaire du bas de l'ecran (a gauche de Construire). */
  private readonly inventoryButton: HTMLButtonElement;
  private readonly actionBar: HTMLElement;
  /** Nom du Heros dont la barre montre les sorts (au-dessus de la barre, hors de sa boite). */
  private readonly actionOwner: HTMLElement;
  private readonly slots: { root: HTMLButtonElement; icon: HTMLElement; cost: HTMLElement; cast: HTMLElement; timer: HTMLElement; spellId: string | null; enabled: boolean }[] = [];
  private shownSpells = '';
  private readonly xpRoot: HTMLElement;
  private readonly xpLevel: HTMLElement;
  private readonly xpFill: HTMLElement;
  private readonly xpText: HTMLElement;
  private readonly xpLevelUpText: HTMLElement;
  private last = '';
  /** HUD de bataille affiche (setVisible) ; cartes, sorts et inventaire seulement avec un Heros recrute. */
  private battleVisible = false;
  private hasHeroes = false;

  constructor(
    private readonly onPortraitClick: (heroId: number) => void,
    private readonly onSpell: (spellId: string) => void,
    onInventory: () => void,
  ) {
    this.cardsRoot = document.createElement('div');
    this.cardsRoot.className = 'hero-panels';
    // Inventaire (2026-11-02) : bouton du bas de l'ecran, a gauche de
    // Construire (zone des commandes du Heros) ; la touche I reste.
    this.inventoryButton = document.createElement('button');
    this.inventoryButton.className = 'hud-inventory-button';
    this.inventoryButton.title = 'Inventaire du Héros actif : sac, équipement, statistiques (touche I)';
    const bag = document.createElement('i');
    bag.className = 'hud-inventory-icon';
    const key = document.createElement('kbd');
    key.textContent = 'I';
    this.inventoryButton.append(bag, 'Inventaire', key);
    this.inventoryButton.addEventListener('click', onInventory);

    // Barre d'action, bas a gauche : 6 emplacements, touches 1 a 6.
    this.actionBar = document.createElement('div');
    this.actionBar.className = 'hero-actions';
    this.actionOwner = document.createElement('div');
    this.actionOwner.className = 'hero-actions-owner';
    for (let i = 0; i < HERO_ACTION_SLOTS; i++) {
      const root = document.createElement('button');
      root.className = 'hero-action-slot hero-action-slot--empty';
      const slotKey = document.createElement('span');
      slotKey.className = 'hero-action-key';
      slotKey.textContent = String(i + 1);
      const icon = document.createElement('span');
      icon.className = 'hero-action-icon';
      const cost = document.createElement('span');
      cost.className = 'hero-action-cost';
      const cast = document.createElement('span');
      cast.className = 'hero-action-cast';
      // Recharge (2026-11-03) : secondes restantes au centre de la case.
      const timer = document.createElement('span');
      timer.className = 'hero-action-timer';
      root.append(icon, cast, timer, slotKey, cost);
      const slot = { root, icon, cost, cast, timer, spellId: null as string | null, enabled: false };
      root.addEventListener('click', () => this.activateSlot(i));
      this.slots.push(slot);
      this.actionBar.appendChild(root);
    }
    // Nom du Heros actif APRES les emplacements (positionne au-dessus de la barre en CSS) : les emplacements restent
    // les enfants 1 a 6 de la barre.
    this.actionBar.appendChild(this.actionOwner);

    // Barre d'experience de la ville, tout en bas.
    this.xpRoot = document.createElement('div');
    this.xpRoot.className = 'hero-xp town-xp';
    const xpLine = document.createElement('div');
    xpLine.className = 'hero-xp-line';
    this.xpLevel = document.createElement('span');
    this.xpLevel.className = 'hero-xp-level';
    this.xpText = document.createElement('span');
    this.xpText.className = 'hero-xp-text';
    xpLine.append(this.xpLevel, this.xpText);
    const xpBar = document.createElement('div');
    xpBar.className = 'hero-xp-bar';
    this.xpFill = document.createElement('div');
    this.xpFill.className = 'hero-xp-fill';
    xpBar.appendChild(this.xpFill);
    // Montee de niveau de la ville : « VILLE NIVEAU N » bref au-dessus de la barre.
    this.xpLevelUpText = document.createElement('span');
    this.xpLevelUpText.className = 'town-level-up-text';
    this.xpLevelUpText.hidden = true;
    this.xpRoot.append(xpLine, xpBar, this.xpLevelUpText);

    document.body.append(this.cardsRoot, this.xpRoot, this.actionBar, this.inventoryButton);
    this.setVisible(false);
  }

  /** Carte du Heros `id`, creee a sa premiere apparition. */
  private createCard(id: number): HeroCard {
    const root = document.createElement('div');
    root.className = 'hero-panel';
    root.dataset['heroId'] = String(id);
    const portrait = document.createElement('button');
    portrait.className = 'hero-portrait hero-panel-portrait';
    portrait.addEventListener('click', () => this.onPortraitClick(id));
    const respawn = document.createElement('div');
    respawn.className = 'hero-panel-respawn';
    portrait.appendChild(respawn);
    const bars = document.createElement('div');
    bars.className = 'hero-panel-bars';
    const name = document.createElement('div');
    name.className = 'hero-panel-name';
    const hpBar = bar('hero-bar--hp');
    const manaBar = bar('hero-bar--mana');
    const castLine = document.createElement('div');
    castLine.className = 'hero-panel-cast';
    const castName = document.createElement('span');
    const castBar = document.createElement('div');
    castBar.className = 'hero-panel-cast-bar';
    const castFill = document.createElement('div');
    castFill.className = 'hero-panel-cast-fill';
    castBar.appendChild(castFill);
    castLine.append(castName, castBar);
    castLine.hidden = true;
    bars.append(name, hpBar.root, manaBar.root, castLine);
    // Portrait et medaillon de niveau (a cheval sur son bord, bas droit).
    const levelBadge = document.createElement('span');
    levelBadge.className = 'hero-level-badge';
    const levelUpText = document.createElement('span');
    levelUpText.className = 'hero-level-up-text';
    levelUpText.hidden = true;
    const frame = document.createElement('div');
    frame.className = 'hero-portrait-frame';
    frame.append(portrait, levelBadge, levelUpText);
    root.append(frame, bars);
    return { id, root, portrait, portraitUrl: null, name, levelBadge, levelUpText, respawn, hpBar, manaBar, castLine, castName, castFill, last: '' };
  }

  update(state: HeroHudState): void {
    const key = JSON.stringify([
      state.town, state.activeName,
      state.heroes.map((h) => [h.id, h.name, h.portrait, h.level, Math.ceil(h.hp / HP_PER_PIP), h.maxHp, Math.floor(h.mana), h.maxMana, h.cast ? [h.cast.name, Math.round(h.cast.progress * 50)] : null, h.respawnIn === null ? null : Math.ceil(h.respawnIn), h.active]),
      state.spells,
    ]);
    if (key === this.last) return;
    this.last = key;

    // Cartes : une par Heros, dans l'ordre de recrutement (DOM : la premiere en bas, column-reverse).
    if (this.cards.map((c) => c.id).join(',') !== state.heroes.map((h) => h.id).join(',')) {
      const previous = new Map(this.cards.map((c) => [c.id, c]));
      this.cards = state.heroes.map((h) => previous.get(h.id) ?? this.createCard(h.id));
      this.cardsRoot.replaceChildren(...this.cards.map((c) => c.root));
    }
    state.heroes.forEach((h, i) => this.updateCard(this.cards[i]!, h));
    this.hasHeroes = state.heroes.length > 0;
    this.applyVisibility();

    const spellsKey = JSON.stringify(state.spells.map((s) => [s.id, s.icon]));
    if (spellsKey !== this.shownSpells) {
      // Icones : seulement quand la liste des sorts change.
      this.shownSpells = spellsKey;
      this.slots.forEach((slot, i) => {
        const spell = state.spells[i];
        slot.icon.replaceChildren(spell ? (spell.icon ? createItemIcon(spell.icon, 34) : document.createTextNode(spell.name)) : '');
      });
    }
    this.actionOwner.textContent = state.activeName ? `Sorts : ${state.activeName}` : '';
    this.inventoryButton.title = state.activeName ? `Inventaire de ${state.activeName} : sac, équipement, statistiques (touche I)` : 'Inventaire du Héros actif (touche I)';
    this.slots.forEach((slot, i) => {
      const spell = state.spells[i];
      slot.spellId = spell?.id ?? null;
      slot.enabled = spell?.enabled ?? false;
      slot.root.classList.toggle('hero-action-slot--empty', !spell);
      slot.root.classList.toggle('hero-action-slot--off', !!spell && !spell.enabled);
      // Sort actif : meme surbrillance que le survol, independante de la souris et du clavier.
      slot.root.classList.toggle('hero-action-slot--active', !!spell?.active);
      slot.root.title = spell ? `${spell.hint} — touche ${i + 1}` : `Emplacement ${i + 1} (vide)`;
      slot.cost.textContent = spell ? String(spell.cost) : '';
      slot.cast.style.height = spell?.castProgress != null ? `${Math.round((1 - spell.castProgress) * 100)}%` : '0';
      const timerText = spell?.cooldown ? String(spell.cooldown) : '';
      if (slot.timer.textContent !== timerText) slot.timer.textContent = timerText;
    });

    const level = state.town.level;
    const current = HERO_LEVELS.find((l) => l.level === level) ?? HERO_LEVELS[0]!;
    const next = HERO_LEVELS.find((l) => l.level === level + 1);
    this.xpLevel.textContent = `Ville · Niv. ${level}`;
    this.xpRoot.title = 'Expérience et niveau de la ville : tous les Héros recrutés ont ce niveau';
    this.xpFill.style.width = next ? ratio(state.town.xp - current.xp, next.xp - current.xp) : '100%';
    this.xpText.textContent = level >= HERO_MAX_LEVEL ? `${state.town.xp} XP (niveau max)` : `${state.town.xp} / ${next!.xp} XP`;
  }

  private updateCard(card: HeroCard, h: HeroCardState): void {
    if (card.portraitUrl !== h.portrait) {
      card.portraitUrl = h.portrait;
      card.portrait.querySelector('img')?.remove();
      if (h.portrait) {
        const img = document.createElement('img');
        img.src = h.portrait;
        img.alt = '';
        card.portrait.prepend(img);
      }
    }
    const dead = h.respawnIn !== null;
    card.root.classList.toggle('hero-panel--down', dead);
    card.root.classList.toggle('hero-panel--active', h.active);
    card.name.textContent = dead ? `${h.name} — à terre` : h.name;
    card.respawn.textContent = dead ? `${Math.ceil(h.respawnIn!)} s` : '';
    card.portrait.title = dead ? `${h.name} à terre — retour à la Baliste dans ${Math.ceil(h.respawnIn!)} s` : `${h.name} : rendre actif et sélectionner`;
    const hp = dead ? 0 : Math.ceil(h.hp / HP_PER_PIP);
    card.hpBar.fill.style.width = dead ? '0%' : ratio(h.hp, h.maxHp);
    card.hpBar.text.textContent = `${hp} / ${Math.round(h.maxHp / HP_PER_PIP)}`;
    card.manaBar.fill.style.width = ratio(h.mana, h.maxMana);
    card.manaBar.text.textContent = `${Math.floor(h.mana)} / ${h.maxMana}`;
    card.castLine.hidden = h.cast === null;
    if (h.cast) {
      card.castName.textContent = h.cast.name;
      card.castFill.style.width = ratio(h.cast.progress, 1);
    }
    // Niveau du Heros = niveau de la ville.
    card.levelBadge.textContent = String(h.level);
  }

  /** Montee de niveau de la VILLE (2026-11-21 ; badge du Heros le 2026-11-02) : la barre de la ville
   *  brille et « VILLE NIVEAU N » apparait brievement (~1,4 s) ; le medaillon de chaque Heros pulse et
   *  « NIVEAU N » apparait au-dessus de son portrait. Discret : rien n'interrompt la partie. Relance
   *  l'animation si un niveau suit. */
  pulseLevelUp(level: number): void {
    this.xpLevelUpText.textContent = `VILLE NIVEAU ${level}`;
    this.xpLevelUpText.hidden = false;
    const els: HTMLElement[] = [this.xpRoot, this.xpLevelUpText];
    for (const card of this.cards) {
      card.levelUpText.textContent = `NIVEAU ${level}`;
      card.levelUpText.hidden = false;
      els.push(card.levelBadge, card.levelUpText);
    }
    for (const el of els) {
      el.classList.remove('is-level-up');
      // Reflow : l'animation CSS repart de zero.
      void el.offsetWidth;
      el.classList.add('is-level-up');
    }
    window.clearTimeout(this.levelUpTimer);
    this.levelUpTimer = window.setTimeout(() => {
      this.xpLevelUpText.hidden = true;
      this.xpRoot.classList.remove('is-level-up');
      this.xpLevelUpText.classList.remove('is-level-up');
      for (const card of this.cards) {
        card.levelUpText.hidden = true;
        card.levelBadge.classList.remove('is-level-up');
        card.levelUpText.classList.remove('is-level-up');
      }
    }, 1400);
  }

  private levelUpTimer = 0;

  /** Emplacement `index` (0 a 5) de la barre d'action : clic ou touche 1 a 6.
   *  Sans effet sur un emplacement vide ou un sort inutilisable, ni sans Heros. */
  activateSlot(index: number): void {
    const slot = this.slots[index];
    if (!slot || this.actionBar.hidden || !slot.spellId || !slot.enabled) return;
    this.onSpell(slot.spellId);
  }

  /** Bouton de l'emplacement `index` (touches 1 a 6) affiche, null sinon : cible de la surbrillance
   *  clavier (ui/keyHighlight.ts). */
  slotButton(index: number): HTMLButtonElement | null {
    return this.actionBar.hidden ? null : this.slots[index]?.root ?? null;
  }

  /** Bouton Inventaire affiche (touche I), null sinon. */
  shownInventoryButton(): HTMLButtonElement | null {
    return this.inventoryButton.hidden ? null : this.inventoryButton;
  }

  setVisible(visible: boolean): void {
    this.battleVisible = visible;
    this.applyVisibility();
  }

  private applyVisibility(): void {
    const heroUi = this.battleVisible && this.hasHeroes;
    this.actionBar.hidden = !heroUi;
    this.cardsRoot.hidden = !heroUi;
    this.inventoryButton.hidden = !heroUi;
    this.xpRoot.hidden = !this.battleVisible;
  }
}
