import { teamColor } from '../render/unitSelectionRing';
import { setTextWithResourceIcons } from './resourceIcons';
import type { EntityInfoAction, EntityInfoRow, EntityInfoViewModel } from '../run/entityInfo';
import { createProgressBar, setProgressBar, type ProgressBarRefs } from './actionProgress';

const TEAM_LABELS = { player: 'Allié', enemy: 'Ennemi' } as const;

/** Type affiche sous le titre (HUD V1). */
const KIND_LABELS: Readonly<Record<EntityInfoViewModel['kind'], string>> = {
  unit: 'Unité',
  group: 'Groupe',
  building: 'Bâtiment',
  ballista: 'Défense',
  hero: 'Héros',
  resource: 'Ressource',
};

/** Groupes d'actions de la fiche, dans l'ordre d'affichage : chaque action existante est rangee par son `id`
 *  (aucune action ajoutee, aucun onglet : le contenu actuel tient en une colonne). */
// 2026-11-30 (demande d'Antoine) : « Amélioration du bâtiment » (rang du batiment, Baliste) et « Recherches »
// (technologies, Pieux defensifs) au lieu d'une seule section « Améliorations ».
type ActionGroup = 'produce' | 'queue' | 'commands' | 'upgrades' | 'research';
const GROUP_ORDER: readonly ActionGroup[] = ['produce', 'queue', 'commands', 'upgrades', 'research'];
const GROUP_TITLES: Readonly<Record<ActionGroup, string>> = { produce: 'Recrutement', queue: 'File de production', commands: 'Commandes', upgrades: 'Amélioration du bâtiment', research: 'Recherches' };
function groupOf(id: EntityInfoAction['id']): ActionGroup {
  if (id === 'produceUnit' || id === 'buildStructure') return 'produce';
  if (id === 'cancelProduction') return 'queue';
  if (id === 'upgradeBuilding' || id === 'upgradeBallista' || id === 'cultivateField') return 'upgrades';
  if (id === 'research') return 'research';
  return 'commands';
}

/** Libelles « quoi — cout · duree » (recrutement, amelioration, recherche) et « quoi — cout » (reparation) :
 *  presentes en colonnes (nom, cout, duree). Le texte du bouton reste le libelle complet, separateurs compris. */
const RICH_IDS: ReadonlySet<EntityInfoAction['id']> = new Set(['produceUnit', 'upgradeBuilding', 'upgradeBallista', 'research', 'repairBuilding', 'cultivateField']);
const TIMED_LABEL = /^(.*?)( — )(.+?)( · )(\d+(?:[.,]\d+)? s)$/;
const COST_LABEL = /^(.*?)( — )(.+)$/;

interface RowRefs {
  value: HTMLElement;
}

interface PanelRefs {
  title: HTMLElement;
  illustration: HTMLImageElement;
  hpValue: HTMLElement;
  hpFill: HTMLElement;
  shieldBar: HTMLElement;
  shieldFill: HTMLElement;
  composition: { text: HTMLElement; icon: HTMLImageElement }[];
  rows: RowRefs[];
  sectionRows: RowRefs[][];
  status: HTMLElement | null;
  actions: HTMLButtonElement[];
  /** Vignette de chaque action (null : action sans vignette). */
  actionIcons: (HTMLImageElement | null)[];
  /** Note sous une action : raison d'un blocage, ou effet d'une recherche disponible. */
  reasons: HTMLElement[];
  /** Barres de progression des actions qui en ont une (ordre courant). */
  progress: Map<HTMLElement, ProgressBarRefs>;
  /** Abreviation d'une commande de file, montree tant que sa vignette manque (null : autre action). */
  queueShorts: (HTMLElement | null)[];
}

/**
 * Fiche contextuelle de l'objet REELLEMENT selectionne (HUD V1, 2026-11-22 ; fiche d'entite depuis 2026-08), a
 * droite de l'ecran : illustration du vrai modele, nom, type, camp, PV (ou quantite d'une ressource), lignes
 * d'information, puis les actions existantes rangees par groupes (recrutement, file, commandes, ameliorations).
 * Ne calcule rien : affiche le modele prepare par run/entityInfo.ts et l'orchestration. La structure DOM n'est
 * reconstruite que si la FORME du modele change (type, libelles, sections, actions) ; sinon seuls les textes,
 * images et largeurs qui ont change sont reecrits. Un clic sur une action transmet seulement son `id` a
 * `onAction` (main.ts). La cible d'un ordre (clic droit sur une ressource) n'a jamais de fiche : ce n'est pas
 * une selection.
 */
export class EntityInfoPanel {
  private readonly root: HTMLElement;
  private refs: PanelRefs | null = null;
  private shownStructure = '';
  private shownVisible = false;
  private readonly shownText = new WeakMap<HTMLElement, string>();

  constructor(private readonly onAction: (id: EntityInfoAction['id'], payload?: string) => void) {
    this.root = document.createElement('div');
    this.root.className = 'entity-info';
    this.root.style.display = 'none';
    document.body.appendChild(this.root);
  }

  update(vm: EntityInfoViewModel | null): void {
    const visible = vm !== null;
    if (visible !== this.shownVisible) {
      this.shownVisible = visible;
      this.root.style.display = visible ? '' : 'none';
    }
    if (!vm) return;

    const structure = structureKey(vm);
    if (structure !== this.shownStructure || !this.refs) {
      this.shownStructure = structure;
      this.refs = this.build(vm);
    }
    const refs = this.refs;

    this.setText(refs.title, vm.title);
    this.setImage(refs.illustration, vm.kind === 'hero' ? vm.portrait : vm.illustration ?? null);
    this.setText(refs.hpValue, `${vm.hp.current} / ${vm.hp.max}`);
    this.setWidth(refs.hpFill, vm.hp.fraction);
    const hasShield = vm.hp.shield !== undefined;
    refs.shieldBar.style.display = hasShield ? '' : 'none';
    if (hasShield) this.setWidth(refs.shieldFill, vm.hp.shieldFraction ?? 0);

    if (vm.kind === 'group') {
      vm.composition.forEach((line, i) => {
        this.setText(refs.composition[i]!.text, line);
        this.setImage(refs.composition[i]!.icon, vm.compositionIcons?.[i] ?? null);
      });
    }
    vm.rows.forEach((row, i) => this.setText(refs.rows[i]!.value, row.value));
    vm.sections.forEach((section, s) => section.rows.forEach((row, i) => this.setText(refs.sectionRows[s]![i]!.value, row.value)));
    if (refs.status && vm.status) {
      this.setText(refs.status, vm.status.label);
      const tone = `entity-info-status entity-info-status--${vm.status.tone}`;
      if (refs.status.className !== tone) refs.status.className = tone;
    }
    (vm.actions ?? []).forEach((action, i) => {
      const button = refs.actions[i]!;
      if (button.disabled !== !action.enabled) button.disabled = !action.enabled;
      const hint = action.hint ?? '';
      if (button.title !== hint) button.title = hint;
      // Note sous l'action, lisible sans attendre l'infobulle : raison d'un blocage, ou effet d'une recherche
      // disponible (son `hint` est alors sa description).
      const reason = refs.reasons[i]!;
      const blocked = !action.enabled && hint !== '';
      const noted = blocked || (hint !== '' && (groupOf(action.id) === 'upgrades' || groupOf(action.id) === 'research'));
      if (reason.hidden !== !noted) reason.hidden = !noted;
      reason.classList.toggle('entity-info-action-reason--blocked', blocked);
      if (noted) this.setText(reason, hint);
      const icon = refs.actionIcons[i];
      if (icon) this.setImage(icon, action.icon ?? null);
      const short = refs.queueShorts[i];
      if (short && short.hidden !== !(icon?.hidden ?? true)) short.hidden = !(icon?.hidden ?? true);
      const bar = refs.progress.get(button);
      if (bar && action.progress) setProgressBar(bar, action.progress);
    });
  }

  private build(vm: EntityInfoViewModel): PanelRefs {
    this.root.replaceChildren();
    this.root.className = `entity-info entity-info--${vm.kind}`;
    if (vm.team) this.root.style.setProperty('--entity-team-color', `#${teamColor(vm.team).toString(16).padStart(6, '0')}`);
    else this.root.style.removeProperty('--entity-team-color');

    const header = el('div', 'entity-info-header');
    // Illustration : vignette du vrai modele (portrait pour un Heros), masquee tant qu'elle n'est pas prete.
    const figure = el('div', vm.kind === 'hero' ? 'entity-info-illustration entity-info-portrait' : 'entity-info-illustration');
    const illustration = document.createElement('img');
    illustration.alt = '';
    illustration.hidden = true;
    figure.appendChild(illustration);
    const heading = el('div', 'entity-info-heading');
    const title = el('div', 'entity-info-title');
    const kind = el('div', 'entity-info-kind');
    kind.textContent = KIND_LABELS[vm.kind];
    heading.append(title, kind);
    header.append(figure, heading);
    if (vm.team && vm.kind !== 'hero') {
      const team = el('div', 'entity-info-team');
      team.textContent = TEAM_LABELS[vm.team];
      header.append(team);
    }

    const hp = el('div', 'entity-info-hp');
    const hpLine = el('div', 'entity-info-row');
    const hpLabel = el('span', 'entity-info-label');
    hpLabel.textContent = vm.kind === 'resource' ? 'Reste' : 'PV';
    const hpValue = el('span', 'entity-info-value');
    hpLine.append(hpLabel, hpValue);
    // Memes classes que les barres de PV en jeu (ui/combatOverlay.ts).
    const track = el('div', 'health-bar-track');
    const hpFill = el('div', 'health-bar-fill');
    track.appendChild(hpFill);
    const shieldBar = el('div', 'shield-bar');
    const shieldFill = el('div', 'shield-bar-fill');
    shieldBar.appendChild(shieldFill);
    hp.append(hpLine, track, shieldBar);

    this.root.append(header);
    // Corps defilant : la fiche ne deborde jamais sur la minimap (fenetre basse).
    const body = el('div', 'entity-info-body');
    this.root.append(body);
    const composition: PanelRefs['composition'] = [];
    if (vm.kind === 'group') {
      const list = el('div', 'entity-info-composition');
      for (let i = 0; i < vm.composition.length; i++) {
        const line = el('div', 'entity-info-composition-line');
        const icon = document.createElement('img');
        icon.alt = '';
        icon.hidden = true;
        const text = el('span', 'entity-info-composition-text');
        line.append(icon, text);
        list.appendChild(line);
        composition.push({ text, icon });
      }
      body.appendChild(list);
    }
    // Heros (G50) : portrait et nom seulement, pas de PV ni de statistiques (son bloc du HUD les porte).
    if (vm.kind !== 'hero') body.appendChild(hp);

    const rows = this.buildRows(body, vm.rows);
    const sectionRows = vm.sections.map((section) => {
      const box = el('div', 'entity-info-section');
      const sectionTitle = el('div', 'entity-info-section-title');
      sectionTitle.textContent = section.title;
      box.appendChild(sectionTitle);
      body.appendChild(box);
      return this.buildRows(box, section.rows);
    });

    let status: HTMLElement | null = null;
    if (vm.status) {
      status = el('div', 'entity-info-status');
      body.appendChild(status);
    }
    const progress = new Map<HTMLElement, ProgressBarRefs>();
    const actionIcons: (HTMLImageElement | null)[] = [];
    const queueShorts: (HTMLElement | null)[] = [];
    const reasons: HTMLElement[] = [];
    const groups = new Map<ActionGroup, HTMLElement>();
    // File de production compacte (2026-12-05, demande d'Antoine) : la commande en cours sur une ligne (vignette,
    // nom, barre, croix), les suivantes en petites vignettes numerotees sur une rangee ; un clic annule.
    let queueRow: HTMLElement | null = null;
    const actions = (vm.actions ?? []).map((action) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'entity-info-action';
      button.dataset['action'] = action.id;
      const queued = action.id === 'cancelProduction' ? this.fillQueueEntry(button, action) : null;
      actionIcons.push(queued ? queued.icon : this.fillAction(button, action));
      queueShorts.push(queued?.short ?? null);
      button.addEventListener('click', () => {
        // Le focus ne doit pas rester sur le bouton : Espace/Entree le
        // redeclencheraient.
        button.blur();
        this.onAction(action.id, action.payload);
      });
      // Ordre courant d'une file (G47) : meme barre que l'action du Heros.
      if (action.progress) {
        const bar = createProgressBar('entity-info-progress');
        (queued?.main ?? button).appendChild(bar.root);
        progress.set(button, bar);
        if (queued) button.appendChild(queued.cancel);
      }
      const reason = el('div', 'entity-info-action-reason');
      reason.hidden = true;
      reasons.push(reason);
      const group = groupOf(action.id);
      let box = groups.get(group);
      if (!box) {
        box = el('div', `entity-info-group entity-info-group--${group}`);
        const groupTitle = el('div', 'entity-info-group-title');
        groupTitle.textContent = GROUP_TITLES[group];
        box.appendChild(groupTitle);
        groups.set(group, box);
      }
      if (queued && !action.progress) {
        // Commande en attente : petite vignette sur la rangee commune.
        if (!queueRow) {
          queueRow = el('div', 'entity-info-queue-row');
          box.appendChild(queueRow);
        }
        queueRow.appendChild(button);
        box.appendChild(reason);
      } else box.append(button, reason);
      // Remplissage de la file (« 3/10 »), a cote du titre : le titre garde son texte.
      if (action.queue && !box.querySelector('.entity-info-group-count')) {
        const count = el('div', 'entity-info-group-count');
        count.textContent = `${(vm.actions ?? []).filter((a) => a.queue).length}/${action.queue.capacity}`;
        box.insertBefore(count, box.children[1] ?? null);
      }
      return button;
    });
    if (actions.length > 0) {
      const box = el('div', 'entity-info-actions');
      for (const group of GROUP_ORDER) {
        const groupBox = groups.get(group);
        if (groupBox) box.appendChild(groupBox);
      }
      body.appendChild(box);
    }
    return { title, illustration, hpValue, hpFill, shieldBar, shieldFill, composition, rows, sectionRows, status, actions, actionIcons, reasons, progress, queueShorts };
  }

  /** Commande d'une file (2026-12-05) : vignette (ou abreviation) ; en cours, son nom et la place de la barre ; en
   *  attente, son rang. Le libelle complet reste lisible par l'infobulle et l'attribut `aria-label`. Une commande
   *  sans `queue` (recherche de la ville a l'Hotel de ville) garde la meme ligne, nom tire du libelle. */
  private fillQueueEntry(button: HTMLButtonElement, action: EntityInfoAction): { icon: HTMLImageElement | null; short: HTMLElement | null; main: HTMLElement; cancel: HTMLElement } {
    const head = action.progress !== undefined;
    button.classList.add(head ? 'entity-info-queue-head' : 'entity-info-queue-slot');
    button.setAttribute('aria-label', action.label);
    let icon: HTMLImageElement | null = null;
    let short: HTMLElement | null = null;
    if (action.queue) {
      const thumb = el('span', 'entity-info-queue-thumb');
      if (action.icon !== undefined) {
        icon = document.createElement('img');
        icon.className = 'entity-info-queue-icon';
        icon.alt = '';
        icon.hidden = true;
        thumb.appendChild(icon);
      }
      short = el('span', 'entity-info-queue-short');
      short.textContent = action.queue.short;
      thumb.appendChild(short);
      if (!head) {
        const position = el('span', 'entity-info-queue-pos');
        position.textContent = String(action.queue.position);
        thumb.appendChild(position);
      }
      button.appendChild(thumb);
    }
    const main = el('span', 'entity-info-queue-main');
    const cancel = el('span', 'entity-info-queue-cancel');
    cancel.textContent = '✕';
    if (head) {
      const name = el('span', action.queue?.paused ? 'entity-info-queue-name entity-info-queue-name--paused' : 'entity-info-queue-name');
      name.textContent = action.queue ? (action.queue.paused ? `${action.queue.name} — en pause : population pleine` : action.queue.name) : action.label.replace(/ ✕$/, '');
      main.appendChild(name);
      button.appendChild(main);
    }
    return { icon, short, main, cancel };
  }

  /** Contenu d'un bouton d'action : libelle complet, presente en colonnes (vignette, nom, cout en icones, duree)
   *  quand il a la forme « quoi — cout · duree ». Renvoie l'image de la vignette, ou null. */
  private fillAction(button: HTMLButtonElement, action: EntityInfoAction): HTMLImageElement | null {
    const match = RICH_IDS.has(action.id) ? TIMED_LABEL.exec(action.label) ?? COST_LABEL.exec(action.label) : null;
    if (!match) {
      // Cout eventuel : icone et valeur de chaque ressource (ui/resourceIcons.ts), texte inchange dans le document.
      setTextWithResourceIcons(button, action.label);
      return null;
    }
    button.classList.add('entity-info-action--rich');
    let icon: HTMLImageElement | null = null;
    if (action.icon !== undefined) {
      icon = document.createElement('img');
      icon.className = 'entity-info-action-icon';
      icon.alt = '';
      icon.hidden = true;
      button.appendChild(icon);
    }
    const name = el('span', 'entity-info-action-name');
    name.textContent = match[1]!;
    const cost = el('span', 'entity-info-action-cost');
    setTextWithResourceIcons(cost, match[3]!);
    button.append(name, sep(match[2]!), cost);
    if (match[5] !== undefined) {
      const time = el('span', 'entity-info-action-time');
      time.textContent = match[5];
      button.append(sep(match[4]!), time);
    }
    return icon;
  }

  private buildRows(parent: HTMLElement, rows: EntityInfoRow[]): RowRefs[] {
    return rows.map((row) => {
      const line = el('div', 'entity-info-row');
      const label = el('span', 'entity-info-label');
      label.textContent = row.label;
      const value = el('span', 'entity-info-value');
      line.append(label, value);
      parent.appendChild(line);
      return { value };
    });
  }

  private setText(target: HTMLElement, text: string): void {
    if (this.shownText.get(target) === text) return;
    this.shownText.set(target, text);
    setTextWithResourceIcons(target, text);
  }

  private setImage(target: HTMLImageElement, url: string | null): void {
    const key = url ?? '';
    if (this.shownText.get(target) === key) return;
    this.shownText.set(target, key);
    target.hidden = url === null;
    if (url !== null) target.src = url;
  }

  private setWidth(target: HTMLElement, fraction: number): void {
    const width = `${Math.round(fraction * 1000) / 10}%`;
    if (this.shownText.get(target) === width) return;
    this.shownText.set(target, width);
    target.style.width = width;
  }
}

/** Forme du modele : tout ce qui decide des elements DOM, jamais les
 *  valeurs qui changent pendant la bataille. */
function structureKey(vm: EntityInfoViewModel): string {
  return JSON.stringify([
    vm.kind,
    vm.team,
    vm.kind === 'group' ? vm.composition.length : 0,
    vm.rows.map((r) => r.label),
    vm.sections.map((s) => [s.title, s.rows.map((r) => r.label)]),
    vm.status !== null,
    (vm.actions ?? []).map((a) => [a.id, a.label, a.progress !== undefined, a.icon !== undefined]),
  ]);
}

function el(tag: string, className: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

/** Separateur d'un libelle (« — », « · ») : garde le texte du bouton complet, discret a l'ecran. */
function sep(text: string): HTMLElement {
  const node = el('span', 'entity-info-action-sep');
  node.textContent = text;
  return node;
}
