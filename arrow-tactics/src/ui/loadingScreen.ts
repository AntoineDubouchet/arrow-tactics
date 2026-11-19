/**
 * Ecran de chargement (2026-11-18, grand monde standard) : ouverture du jeu, lancement d'une partie et
 * apercu de la survie dans l'editeur. Le balisage et les styles sont dans index.html (visibles avant le
 * chargement des scripts) ; ce module les reprend, ou les cree s'ils manquent.
 *
 * Progression : etapes ponderees par leur duree mesuree ; la barre avance de la part des etapes terminees
 * plus la part faite de l'etape en cours (travail reel : etapes de la generation, morceaux de sol, decors,
 * modeles charges). Etape non mesurable (`within` null) : bande animee et intitule. La barre ne recule
 * jamais. L'animation est une animation de transform : elle continue pendant un calcul du fil principal.
 */
export interface LoadingStage {
  id: string;
  label: string;
  /** Part relative de l'etape dans le chargement (duree mesuree). */
  weight: number;
}

export interface LoadingState {
  active: boolean;
  title: string;
  stage: string;
  label: string;
  fraction: number;
  waiting: boolean;
  error: string | null;
}

/** Trace des etats affiches (tests et mesures) : instant, etape, intitule, part faite, attente. */
export interface LoadingLogEntry {
  t: number;
  title: string;
  stage: string;
  label: string;
  fraction: number;
  waiting: boolean;
}

const LOG_LIMIT = 2000;

export class LoadingScreen {
  readonly log: LoadingLogEntry[] = [];
  private readonly root: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly detailEl: HTMLElement;
  private readonly barEl: HTMLElement;
  private readonly fillEl: HTMLElement;
  private readonly labelEl: HTMLElement;
  private readonly percentEl: HTMLElement;
  private readonly errorEl: HTMLElement;
  private readonly errorTextEl: HTMLElement;
  private readonly errorButton: HTMLButtonElement;
  private stages: LoadingStage[] = [];
  private title = '';
  private stageId = '';
  private label = '';
  private fraction = 0;
  private waiting = true;
  private error: string | null = null;

  constructor() {
    this.root = document.getElementById('loading-screen') ?? LoadingScreen.createMarkup();
    const q = <T extends HTMLElement>(cls: string): T => this.root.querySelector<T>(`.${cls}`)!;
    this.titleEl = q('loading-title');
    this.detailEl = q('loading-detail');
    this.barEl = q('loading-bar');
    this.fillEl = q('loading-fill');
    this.labelEl = q('loading-label');
    this.percentEl = q('loading-percent');
    this.errorEl = q('loading-error');
    this.errorTextEl = q('loading-error-text');
    this.errorButton = q<HTMLButtonElement>('loading-error-button');
    this.title = this.titleEl.textContent ?? '';
    this.label = this.labelEl.textContent ?? '';
    this.stageId = 'scripts';
    // Visible depuis index.html : etat initial (chargement des scripts, non mesurable).
    this.waiting = !this.root.hidden;
    this.record();
  }

  get active(): boolean {
    return !this.root.hidden;
  }

  state(): LoadingState {
    return { active: this.active, title: this.title, stage: this.stageId, label: this.label, fraction: this.fraction, waiting: this.waiting, error: this.error };
  }

  /** Nouveau chargement : titre, detail (graine, surface...), etapes ponderees. La barre repart de zero. */
  begin(title: string, detail: string, stages: readonly LoadingStage[]): void {
    this.stages = [...stages];
    this.title = title;
    this.titleEl.textContent = title;
    this.detailEl.textContent = detail;
    this.fraction = 0;
    this.error = null;
    this.errorEl.hidden = true;
    this.root.classList.remove('loading-screen--error');
    this.root.hidden = false;
    this.stage(stages[0]?.id ?? '', 0);
  }

  /** Continue le chargement deja affiche (ouverture du jeu : la barre garde la part deja faite). */
  extend(title: string, detail: string, stages: readonly LoadingStage[]): void {
    const kept = this.fraction;
    this.begin(title, detail, stages);
    this.fraction = kept;
    this.paintBar();
  }

  /** Etape en cours : `within` = part faite de l'etape (0 a 1), null si elle n'est pas mesurable
   *  (bande animee). `label` remplace l'intitule de l'etape (sous-etape). */
  stage(id: string, within: number | null = 0, label?: string): void {
    let before = 0, total = 0, weight = 0;
    for (const s of this.stages) {
      if (s.id === id) {
        before = total;
        weight = s.weight;
      }
      total += s.weight;
    }
    const at = total > 0 ? (before + weight * Math.min(1, Math.max(0, within ?? 0))) / total : 0;
    this.fraction = Math.max(this.fraction, at);
    this.stageId = id;
    this.label = label ?? this.stages.find((s) => s.id === id)?.label ?? id;
    this.waiting = within === null;
    this.paintBar();
  }

  /** Fin du chargement : barre pleine, ecran masque. */
  hide(): void {
    this.fraction = 1;
    this.waiting = false;
    this.stageId = 'done';
    this.label = 'Prêt';
    this.paintBar();
    this.root.hidden = true;
    this.record();
  }

  /** Echec : message comprehensible et une action (retour, nouvel essai). L'ecran reste affiche. */
  fail(message: string, actionLabel: string, action: () => void): void {
    this.error = message;
    this.waiting = false;
    this.root.hidden = false;
    this.root.classList.add('loading-screen--error');
    this.labelEl.textContent = 'La préparation a échoué';
    this.label = 'La préparation a échoué';
    this.barEl.classList.remove('loading-bar--waiting');
    this.errorTextEl.textContent = message;
    this.errorButton.textContent = actionLabel;
    this.errorButton.onclick = () => action();
    this.errorEl.hidden = false;
    this.record();
  }

  private paintBar(): void {
    this.fillEl.style.transform = `scaleX(${this.fraction.toFixed(4)})`;
    this.barEl.classList.toggle('loading-bar--waiting', this.waiting);
    this.labelEl.textContent = this.waiting ? `${this.label}…` : this.label;
    this.percentEl.textContent = `${Math.floor(this.fraction * 100)} %`;
    this.record();
  }

  private record(): void {
    const last = this.log[this.log.length - 1];
    const entry = { t: performance.now(), title: this.title, stage: this.stageId, label: this.label, fraction: this.fraction, waiting: this.waiting };
    if (last && last.stage === entry.stage && last.label === entry.label && last.waiting === entry.waiting && Math.abs(last.fraction - entry.fraction) < 0.005) return;
    if (this.log.length >= LOG_LIMIT) this.log.splice(0, this.log.length - LOG_LIMIT + 1);
    this.log.push(entry);
  }

  private static createMarkup(): HTMLElement {
    const root = document.createElement('div');
    root.id = 'loading-screen';
    root.className = 'loading-screen';
    root.hidden = true;
    root.setAttribute('role', 'status');
    root.innerHTML = '<div class="loading-panel"><div class="loading-title"></div><div class="loading-detail"></div><div class="loading-bar"><div class="loading-fill"></div><div class="loading-wave"></div></div><div class="loading-step"><span class="loading-label"></span><span class="loading-percent"></span></div><div class="loading-error" hidden><div class="loading-error-text"></div><button type="button" class="loading-error-button"></button></div></div>';
    document.body.appendChild(root);
    return root;
  }
}

/** Rend la main au navigateur jusqu'a ce qu'une image soit affichee (requestAnimationFrame puis tache
 *  suivante), avec un plafond de 100 ms si aucune image ne vient (onglet en arriere-plan). */
export function nextPaint(): Promise<void> {
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      resolve();
    };
    requestAnimationFrame(() => setTimeout(finish, 0));
    setTimeout(finish, 100);
  });
}

/** Decoupe un long calcul : renvoie une promesse (une image rendue) quand plus de `sliceMs` se sont
 *  ecoulees depuis la derniere pause, sinon undefined (on continue sans attendre). */
export function paintSlicer(sliceMs = 60): () => Promise<void> | undefined {
  let last = performance.now();
  return () => {
    const now = performance.now();
    if (now - last < sliceMs) return undefined;
    return nextPaint().then(() => {
      last = performance.now();
    });
  };
}
