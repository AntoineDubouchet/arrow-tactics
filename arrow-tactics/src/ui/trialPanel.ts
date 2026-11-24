import type { MapDef } from '../config/mapDef';
import { BIOME_IDS, BIOMES } from '../data/biomes';
import { ambianceId } from '../render/ambiance';
import { groundDemoUniforms } from '../render/groundDemo';
import { applyWaterParams, WATER_PARAMS } from '../render/waterField';

/**
 * PANNEAU D'ESSAI G83 (2026-11-24 ; `?essai=1`, a cote du panneau de la gamme de sols) : comparer les biomes, l'eau et
 * le sol G79 sans toucher au code. Biome, jour / nuit : rechargent la page (meme graine, meme taille) ; reglages de
 * l'eau : a chaud (uniformes, render/waterField.ts WATER_PARAMS) ; « Aller a » : camera sur le lac, la riviere, le gue
 * le plus proches du camp, ou le camp ; « Vision libre » : une source de vision suit la camera (le brouillard se leve
 * la ou l'on regarde : juger un paysage sans y envoyer le Heros ; essai seulement) ; « Bande G79 » : avec ou sans
 * l'herbe G79 autour du camp (comparaison). Purement visuel, sauf la vision libre (essai). Absent sans `?essai`.
 */
const PARAMS = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
const ACTIVE = PARAMS?.has('essai') === true;

/** Branchements poses par main.ts (camera, carte en cours). */
export const trialHooks: {
  goTo?: (x: number, z: number) => void;
  view?: () => { targetX: number; targetZ: number };
  map?: () => MapDef | null;
} = {};

let freeVision = false;

/** Source de vision de l'essai (« Vision libre ») : centre de la vue, ou null. Lue par main.ts (visionSources). */
export function trialVision(): { x: number; z: number; radius: number } | null {
  if (!ACTIVE || !freeVision || !trialHooks.view) return null;
  const v = trialHooks.view();
  return { x: v.targetX, z: v.targetZ, radius: 34 };
}

const STYLE = `
.trial-g83 { position: fixed; right: 12px; top: 64px; z-index: 30; width: 262px; padding: 8px 10px 9px;
  background: var(--hud-bg, rgba(12, 17, 29, 0.93)); border: 1px solid var(--hud-line, rgba(200, 160, 74, 0.46));
  border-radius: 10px; color: var(--hud-ink, #ece7d8); font: 12px var(--hud-font, 'Segoe UI', sans-serif);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45); user-select: none; }
.trial-g83__head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.trial-g83__title { font-weight: 600; letter-spacing: 0.02em; color: var(--hud-gold-bright, #f2cf78); }
.trial-g83__fold { width: 22px; height: 20px; padding: 0; border: 1px solid var(--hud-line-soft, rgba(200, 160, 74, 0.2));
  border-radius: 5px; background: transparent; color: var(--hud-dim, #9aa2b6); cursor: pointer; }
.trial-g83__label { margin-top: 6px; color: var(--hud-dim, #9aa2b6); font-size: 11px; }
.trial-g83__row { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
.trial-g83__row button { height: 24px; padding: 0 7px; border: 1px solid rgba(200, 160, 74, 0.25); border-radius: 5px;
  background: var(--hud-inset, rgba(5, 8, 15, 0.62)); color: var(--hud-ink, #ece7d8); font-family: inherit; font-size: 12px;
  font-weight: 600; cursor: pointer; }
.trial-g83__row button:hover { border-color: var(--hud-gold, #c8a04a); }
.trial-g83__row button[aria-pressed='true'] { background: rgba(200, 160, 74, 0.28); border-color: var(--hud-gold-bright, #f2cf78); }
.trial-g83__note { margin-top: 6px; color: var(--hud-dim, #9aa2b6); font-size: 11px; }
.trial-g83--folded .trial-g83__body { display: none; }
`;

/** Rangee de boutons a choix unique ; `pick` renvoie la valeur active a jour. */
function choiceRow<T>(body: HTMLElement, label: string, items: readonly { value: T; text: string; title?: string }[], active: T, pick: (v: T) => void): void {
  const l = document.createElement('div');
  l.className = 'trial-g83__label';
  l.textContent = label;
  const row = document.createElement('div');
  row.className = 'trial-g83__row';
  const buttons: [T, HTMLButtonElement][] = [];
  for (const item of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = item.text;
    if (item.title) b.title = item.title;
    b.setAttribute('aria-pressed', String(item.value === active));
    b.addEventListener('click', () => {
      for (const [v, other] of buttons) other.setAttribute('aria-pressed', String(v === item.value));
      pick(item.value);
      b.blur();
    });
    buttons.push([item.value, b]);
    row.append(b);
  }
  body.append(l, row);
}

/** Page rechargee avec un parametre change (meme graine, meme taille, memes autres reglages). */
function reloadWith(key: string, value: string | null): void {
  const url = new URL(location.href);
  if (value === null) url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  location.href = url.toString();
}

/** Case d'eau (`eau`), de gue ou point de riviere le plus proche du camp de la carte en cours. */
function nearest(map: MapDef, what: 'lac' | 'riviere' | 'gue'): { x: number; z: number } | null {
  const d = (x: number, z: number) => Math.hypot(x, z);
  if (what === 'riviere') {
    let best: { x: number; z: number } | null = null;
    for (const r of map.rivers ?? []) for (let k = 0; k < r.w.length; k++) { const x = r.pts[2 * k]!, z = r.pts[2 * k + 1]!; if (!best || d(x, z) < d(best.x, best.z)) best = { x, z }; }
    return best;
  }
  const near = (p: { x: number; z: number }) => (map.rivers ?? []).some((r) => { for (let k = 0; k < r.w.length; k += 3) if (Math.abs(r.pts[2 * k]! - p.x) < 9 && Math.abs(r.pts[2 * k + 1]! - p.z) < 9) return true; return false; });
  let best: { x: number; z: number } | null = null;
  for (const s of map.surfaceCells ?? []) {
    if (s.surface !== (what === 'gue' ? 'eau-gue' : 'eau')) continue;
    const p = { x: s.x + 0.5, z: s.z + 0.5 };
    if (what === 'lac' && near(p)) continue;
    if (!best || d(p.x, p.z) < d(best.x, best.z)) best = p;
  }
  return best;
}

function mountTrialPanel(): void {
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);
  const panel = document.createElement('div');
  panel.className = 'trial-g83';
  panel.innerHTML = '<div class="trial-g83__head"><span class="trial-g83__title">Essai G83 · eau, biomes, sol</span>'
    + '<button type="button" class="trial-g83__fold" title="Replier / déplier">–</button></div><div class="trial-g83__body"></div>';
  const body = panel.querySelector<HTMLElement>('.trial-g83__body')!;
  const biome = PARAMS?.get('biome') ?? '';
  choiceRow(body, 'Biome (recharge la page, même graine)', [{ value: '', text: 'Réf. G79' }, { value: 'auto', text: 'Auto' }, ...BIOME_IDS.map((id) => ({ value: id as string, text: BIOMES[id].label.split(' ')[0]!, title: BIOMES[id].summary }))], biome, (v) => reloadWith('biome', v || null));
  const amb = ambianceId();
  choiceRow(body, 'Lumière (recharge la page)', [{ value: 'sousbois-nuit', text: 'Nuit' }, { value: 'sousbois', text: 'Jour' }, { value: '', text: 'Officiel' }], amb ?? '', (v) => reloadWith('ambiance', v || null));
  choiceRow(body, 'Courant des rivières', [{ value: 0, text: '0' }, { value: 0.55, text: '×1' }, { value: 1.1, text: '×2' }], WATER_PARAMS.wave[2], (v) => { WATER_PARAMS.wave[2] = v; applyWaterParams(); });
  choiceRow(body, 'Ondulations', [{ value: 0.35, text: 'Faibles' }, { value: 0.8, text: 'Normales' }, { value: 1.3, text: 'Fortes' }], WATER_PARAMS.wave[0], (v) => { WATER_PARAMS.wave[0] = v; applyWaterParams(); });
  choiceRow(body, 'Reflets', [{ value: 0, text: 'Sans' }, { value: 1, text: 'Normaux' }, { value: 2, text: 'Forts' }], 1, (v) => {
    WATER_PARAMS.shine[1] = 0.45 * v;
    WATER_PARAMS.shine[2] = v === 0 ? 2 : v === 2 ? 0.45 : 0.55;
    WATER_PARAMS.sky = 0.22 * Math.min(1.5, v);
    applyWaterParams();
  });
  choiceRow(body, 'Profondeur (cases jusqu’au bleu profond)', [{ value: 1.4, text: '1,4' }, { value: 2.2, text: '2,2' }, { value: 3.5, text: '3,5' }], WATER_PARAMS.depthFull, (v) => { WATER_PARAMS.depthFull = v; applyWaterParams(); });
  const go = document.createElement('div');
  go.className = 'trial-g83__label';
  go.textContent = 'Aller à (le plus proche du camp)';
  const goRow = document.createElement('div');
  goRow.className = 'trial-g83__row';
  for (const [what, text] of [['camp', 'Camp'], ['lac', 'Lac'], ['riviere', 'Rivière'], ['gue', 'Gué']] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.addEventListener('click', () => {
      const map = trialHooks.map?.();
      const at = what === 'camp' ? { x: map?.ballista?.x ?? 0.5, z: map?.ballista?.z ?? 0.5 } : map ? nearest(map, what) : null;
      if (at) trialHooks.goTo?.(at.x, at.z);
      b.blur();
    });
    goRow.append(b);
  }
  body.append(go, goRow);
  choiceRow(body, 'Vision libre (brouillard levé où l’on regarde)', [{ value: false, text: 'Non' }, { value: true, text: 'Oui' }], false, (v) => { freeVision = v; });
  choiceRow(body, 'Bande G79 autour du camp', [{ value: 1, text: 'Avec' }, { value: 0, text: 'Sans' }], 1, (v) => { if (groundDemoUniforms) groundDemoUniforms.demoOn.value = v; });
  const note = document.createElement('div');
  note.className = 'trial-g83__note';
  note.textContent = 'Réglages de l’eau et bande G79 : immédiats, jamais enregistrés.';
  body.append(note);
  const fold = panel.querySelector<HTMLButtonElement>('.trial-g83__fold')!;
  fold.addEventListener('click', () => {
    const folded = panel.classList.toggle('trial-g83--folded');
    fold.textContent = folded ? '+' : '–';
    fold.blur();
  });
  document.body.append(panel);
  (window as unknown as Record<string, unknown>)['arrowEssai'] = { panneau: (visible: boolean) => { panel.style.display = visible ? '' : 'none'; } };
}

if (typeof document !== 'undefined' && ACTIVE) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountTrialPanel, { once: true });
  else mountTrialPanel();
}
