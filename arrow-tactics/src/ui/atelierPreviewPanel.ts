import { BUILDING_LEVEL_MAX } from '../data/buildingModels';
import { atelierBuildingsOn, atelierState, setAtelierVisualLevel } from '../render/buildingAtelier';

/**
 * PANNEAU DE L'APERCU DES BATIMENTS D'ATELIER (2026-11-28, demande d'Antoine ; `batiments=atelier`). Petit encart en
 * haut a gauche, sous la barre de la ville : niveau visuel montre par tous les batiments d'atelier (1 a 10, un point
 * sur les niveaux ou une evolution est definie), rappel des variantes d'essai chargees, lien vers l'Atelier de
 * batiments. PROVISOIRE et purement visuel : aucune regle de jeu (les niveaux, les couts et la progression restent a
 * definir). Absent sans le parametre.
 */
const STYLE = `
.atelier-apercu { position: fixed; left: 12px; top: 72px; z-index: 30; width: 236px; padding: 8px 10px;
  background: var(--hud-bg, rgba(12, 17, 29, 0.93)); border: 1px solid var(--hud-line, rgba(200, 160, 74, 0.46));
  border-radius: 10px; color: var(--hud-ink, #ece7d8); font: 12px var(--hud-font, 'Segoe UI', sans-serif);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45); user-select: none; box-sizing: border-box; }
.atelier-apercu__head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.atelier-apercu__title { font-weight: 600; letter-spacing: 0.02em; color: var(--hud-gold-bright, #f2cf78); }
.atelier-apercu__fold { width: 22px; height: 20px; padding: 0; border: 1px solid var(--hud-line-soft, rgba(200, 160, 74, 0.2));
  border-radius: 5px; background: transparent; color: var(--hud-dim, #9aa2b6); cursor: pointer; }
.atelier-apercu__label { margin-top: 6px; color: var(--hud-dim, #9aa2b6); font-size: 11px; }
.atelier-apercu__row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin-top: 3px; }
.atelier-apercu__row button, .atelier-apercu__open { height: 24px; padding: 0 7px; border: 1px solid rgba(200, 160, 74, 0.25);
  border-radius: 5px; background: var(--hud-inset, rgba(5, 8, 15, 0.62)); color: var(--hud-ink, #ece7d8);
  font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.atelier-apercu__row button:hover, .atelier-apercu__open:hover { border-color: var(--hud-gold, #c8a04a); }
.atelier-apercu__row button[aria-pressed='true'] { background: rgba(200, 160, 74, 0.28); border-color: var(--hud-gold-bright, #f2cf78); }
.atelier-apercu__open { width: 100%; margin-top: 8px; }
.atelier-apercu__note { margin-top: 6px; color: var(--hud-dim, #9aa2b6); font-size: 11px; line-height: 1.35; }
.atelier-apercu--folded .atelier-apercu__body { display: none; }
`;

let mounted = false;

/** Pose le panneau (une fois), si l'apercu des batiments d'atelier est actif. */
export function mountAtelierPreviewPanel(): void {
  if (mounted || !atelierBuildingsOn() || typeof document === 'undefined') return;
  mounted = true;
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.className = 'atelier-apercu';
  const head = document.createElement('div');
  head.className = 'atelier-apercu__head';
  const title = document.createElement('div');
  title.className = 'atelier-apercu__title';
  title.textContent = 'Bâtiments d’atelier';
  const fold = document.createElement('button');
  fold.type = 'button';
  fold.className = 'atelier-apercu__fold';
  fold.textContent = '–';
  fold.title = 'Replier';
  fold.addEventListener('click', () => {
    const folded = root.classList.toggle('atelier-apercu--folded');
    fold.textContent = folded ? '+' : '–';
  });
  head.append(title, fold);

  const body = document.createElement('div');
  body.className = 'atelier-apercu__body';
  const label = document.createElement('div');
  label.className = 'atelier-apercu__label';
  label.textContent = 'Niveau visuel (aperçu, sans règle de jeu)';
  const row = document.createElement('div');
  row.className = 'atelier-apercu__row';
  const note = document.createElement('div');
  note.className = 'atelier-apercu__note';
  const buttons: HTMLButtonElement[] = [];
  const refresh = (): void => {
    const state = atelierState();
    const defined = new Set(state.niveauxDefinis);
    buttons.forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i + 1 === state.niveau));
      b.textContent = defined.has(i + 1) ? `${i + 1}•` : String(i + 1);
    });
    const trials = state.modeles.filter((m) => m.essai).map((m) => m.nom);
    note.textContent = `${state.modeles.length} modèle${state.modeles.length > 1 ? 's' : ''} chargé${state.modeles.length > 1 ? 's' : ''}`
      + (trials.length ? ` — essai de l’atelier : ${trials.join(', ')}` : ' (fichiers du dépôt)')
      + '. Le point marque un niveau où une évolution est définie.';
  };
  for (let n = 1; n <= BUILDING_LEVEL_MAX; n++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset['niveau'] = String(n);
    b.addEventListener('click', () => {
      setAtelierVisualLevel(n);
      refresh();
    });
    buttons.push(b);
    row.appendChild(b);
  }
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'atelier-apercu__open';
  open.textContent = 'Ouvrir l’atelier de bâtiments';
  open.addEventListener('click', () => window.open(`${location.pathname}?atelier=batiments`, '_blank'));
  body.append(label, row, note, open);
  root.append(head, body);
  // Un clic dans le panneau n'est pas un ordre donne au jeu.
  for (const type of ['pointerdown', 'mousedown', 'click', 'wheel', 'contextmenu'] as const) root.addEventListener(type, (e) => e.stopPropagation());
  document.body.appendChild(root);
  refresh();
}
