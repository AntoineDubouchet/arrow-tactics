import { ambianceId } from '../render/ambiance';
import { GROUND_RANGE, GROUND_RANGE_FAMILIES, groundDemoMode, groundRangeCurrent, onGroundRangeChange, selectGroundRange, type GroundRangeEntry } from '../render/groundDemo';

/**
 * PANNEAU DE LA GAMME DE SOLS (2026-11-24, G80, essai ; `?matieres=gamme`, render/groundDemo.ts). Choix de la matiere
 * du sol (temoin G79 et 18 prototypes, par famille) sans relancer la partie ni deplacer la camera ; F7 / Maj+F7 :
 * suivante / precedente. Passage jour / nuit : recharge la page avec la meme matiere (`?sol=`), la partie repart du
 * menu. Purement visuel ; absent hors essai. `window.arrowMatieres.panneau(false)` le masque (captures).
 */
const STYLE = `
.ground-range { position: fixed; left: 12px; top: 78px; z-index: 30; width: 252px; padding: 8px 10px 9px;
  background: var(--hud-bg, rgba(12, 17, 29, 0.93)); border: 1px solid var(--hud-line, rgba(200, 160, 74, 0.46));
  border-radius: 10px; color: var(--hud-ink, #ece7d8); font: 12px var(--hud-font, 'Segoe UI', sans-serif);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45); user-select: none; }
.ground-range__head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.ground-range__title { font-weight: 600; letter-spacing: 0.02em; color: var(--hud-gold-bright, #f2cf78); }
.ground-range__fold { width: 22px; height: 20px; padding: 0; border: 1px solid var(--hud-line-soft, rgba(200, 160, 74, 0.2));
  border-radius: 5px; background: transparent; color: var(--hud-dim, #9aa2b6); cursor: pointer; }
.ground-range__current { margin: 6px 0 4px; font-size: 13px; }
.ground-range__current b { color: var(--hud-gold-bright, #f2cf78); margin-right: 4px; }
.ground-range__family { margin-top: 5px; color: var(--hud-dim, #9aa2b6); font-size: 11px; }
.ground-range__row { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
.ground-range__row button { min-width: 34px; height: 24px; padding: 0 6px; border: 1px solid rgba(200, 160, 74, 0.25);
  border-radius: 5px; background: var(--hud-inset, rgba(5, 8, 15, 0.62)); color: var(--hud-ink, #ece7d8); font-family: inherit;
  font-size: 12px; font-weight: 600; cursor: pointer; }
.ground-range__row button:hover { border-color: var(--hud-gold, #c8a04a); }
.ground-range__row button[aria-pressed='true'] { background: rgba(200, 160, 74, 0.28); border-color: var(--hud-gold-bright, #f2cf78); }
.ground-range__help { margin-top: 7px; color: var(--hud-dim, #9aa2b6); font-size: 11px; }
.ground-range__light { margin-top: 6px; width: 100%; height: 24px; border: 1px solid rgba(200, 160, 74, 0.35); border-radius: 5px;
  background: transparent; color: var(--hud-ink, #ece7d8); font-family: inherit; font-size: 12px; cursor: pointer; }
.ground-range--folded .ground-range__body { display: none; }
`;

function mountGroundRangePanel(): void {
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);
  const panel = document.createElement('div');
  panel.className = 'ground-range';
  const night = ambianceId() !== 'sousbois';
  panel.innerHTML = `<div class="ground-range__head"><span class="ground-range__title">Sols · essai G80 · ${night ? 'nuit' : 'jour'}</span>`
    + '<button type="button" class="ground-range__fold" title="Replier / déplier">–</button></div>'
    + '<div class="ground-range__body"><div class="ground-range__current"></div></div>';
  const body = panel.querySelector<HTMLElement>('.ground-range__body')!;
  const current = panel.querySelector<HTMLElement>('.ground-range__current')!;
  const buttons = new Map<string, HTMLButtonElement>();
  for (const family of GROUND_RANGE_FAMILIES) {
    const label = document.createElement('div');
    label.className = 'ground-range__family';
    label.textContent = family.label;
    const row = document.createElement('div');
    row.className = 'ground-range__row';
    for (const entry of GROUND_RANGE.filter((e) => e.family === family.id)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = entry.id;
      b.title = `${entry.id} · ${entry.name}`;
      b.addEventListener('click', () => {
        void selectGroundRange(entry.id);
        b.blur();
      });
      buttons.set(entry.id, b);
      row.append(b);
    }
    body.append(label, row);
  }
  const help = document.createElement('div');
  help.className = 'ground-range__help';
  help.textContent = 'F7 / Maj+F7 : matière suivante / précédente';
  const light = document.createElement('button');
  light.type = 'button';
  light.className = 'ground-range__light';
  light.textContent = night ? 'Voir de jour (recharge la page)' : 'Voir de nuit (recharge la page)';
  light.title = 'Même matière, même graine ; la partie repart du menu';
  light.addEventListener('click', () => {
    const url = new URL(location.href);
    url.searchParams.set('ambiance', night ? 'sousbois' : 'sousbois-nuit');
    url.searchParams.set('sol', groundRangeCurrent()?.id ?? 'G79');
    location.href = url.toString();
  });
  body.append(help, light);
  const fold = panel.querySelector<HTMLButtonElement>('.ground-range__fold')!;
  fold.addEventListener('click', () => {
    const folded = panel.classList.toggle('ground-range--folded');
    fold.textContent = folded ? '+' : '–';
    fold.blur();
  });
  const show = (entry: GroundRangeEntry): void => {
    current.innerHTML = '';
    const id = document.createElement('b');
    id.textContent = entry.id;
    current.append(id, document.createTextNode(entry.name));
    for (const [key, b] of buttons) b.setAttribute('aria-pressed', String(key === entry.id));
  };
  const start = groundRangeCurrent();
  if (start) show(start);
  onGroundRangeChange(show);
  document.body.append(panel);
  const api = (window as unknown as Record<string, Record<string, unknown> | undefined>)['arrowMatieres'];
  if (api) api['panneau'] = (visible: boolean) => { panel.style.display = visible ? '' : 'none'; };
}

if (typeof document !== 'undefined' && groundDemoMode() === 'gamme') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountGroundRangePanel, { once: true });
  else mountGroundRangePanel();
}
