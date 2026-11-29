import { ESSAI_HAUTEUR_RELIEF } from '../config/terrainElevation';
import { transitionWeights } from '../config/essaiBiomes';
import { caractereRelief, mondeDeLAdresse } from '../config/essaiMonde';
import type { MapDef } from '../config/mapDef';
import { BIOME_IDS, BIOMES } from '../data/biomes';
import { ambianceId } from '../render/ambiance';
import { groundDemoUniforms } from '../render/groundDemo';
import { applyWaterParams, WATER_PARAMS } from '../render/waterField';
import { ESSAI_ETAT, ESSAI_PREREGLAGES, essaiBordReglage, essaiCheminDiagnostic, essaiCoucheEau, essaiPoseDiagnostic, essaiTerreDiagnostic, reglerEssai, surEssai, type EssaiCle, type EssaiEtat } from '../render/essaiG84';

/**
 * PANNEAU D'ESSAI (`?essai`, a cote du panneau de la gamme de sols). G83 : biomes, eau, sol G79. G84 : eau « calme »,
 * gue, sols d'essai, procedes. SUITE DE G84 (2026-11-25) : ondulations, ecume, feu, piques des portes, chemins, roche
 * placee et reliefs, couverture irreguliere, bande G79 et son repere ; trois prereglages a chaud, au meme cadrage :
 * Temoin G83, G84 teste (avant retouches) et Propose.
 * Biome, jour / nuit : rechargent la page (meme graine, meme taille) ; tout le reste : a chaud (uniformes). « Aller a » :
 * camera sur le lac, la riviere, le gue les plus proches du camp, ou le camp ; « Vision libre » : une source de vision
 * suit la camera (essai seulement). Purement visuel, sauf la vision libre. Absent sans `?essai`.
 */
const PARAMS = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
const ACTIVE = PARAMS?.has('essai') === true;

/** Branchements poses par main.ts (camera, carte en cours). */
export const trialHooks: {
  goTo?: (x: number, z: number) => void;
  view?: () => { targetX: number; targetZ: number };
  map?: () => MapDef | null;
  /** Regle de construction du jeu pour une case (controle de l'essai G84 : un gue reste inconstructible). */
  buildable?: (cellX: number, cellZ: number) => boolean;
  /** Passe « camp » : la vraie regle de pose d'un batiment (run/buildingPlacement.ts), lecture seule : raison du
   *  refus, ou null si la pose est valide. */
  placement?: (buildingId: string, x: number, z: number, rotationY: number) => string | null;
  /** Suite de G84 : pose (ou retire) les pieux defensifs sans la recherche, pour juger les portes (essai seulement). */
  pieux?: (on: boolean) => void;
  /** Passe « monde » : vrai une fois la partie lancee (la camera de depart est posee : un « Aller a » tient). */
  inGame?: () => boolean;
  /** Passe « monde » : groupe d'essai (un Paladin s'il n'y en a pas, huit fantassins) pose dans le camp ; renvoie le
   *  nombre d'unites creees. Essai seulement. */
  groupe?: () => number;
} = {};

let freeVision = false;

/** Source de vision de l'essai (« Vision libre ») : centre de la vue, ou null. Lue par main.ts (visionSources). */
export function trialVision(): { x: number; z: number; radius: number } | null {
  if (!ACTIVE || !freeVision || !trialHooks.view) return null;
  const v = trialHooks.view();
  return { x: v.targetX, z: v.targetZ, radius: 34 };
}

const STYLE = `
.trial-g83 { position: fixed; right: 12px; top: 64px; z-index: 30; width: 272px; max-height: calc(100vh - 76px); display: flex;
  flex-direction: column; padding: 8px 4px 8px 10px;
  background: var(--hud-bg, rgba(12, 17, 29, 0.93)); border: 1px solid var(--hud-line, rgba(200, 160, 74, 0.46));
  border-radius: 10px; color: var(--hud-ink, #ece7d8); font: 12px var(--hud-font, 'Segoe UI', sans-serif);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45); user-select: none; box-sizing: border-box; }
.trial-g83__head { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-right: 6px; }
.trial-g83__title { font-weight: 600; letter-spacing: 0.02em; color: var(--hud-gold-bright, #f2cf78); }
.trial-g83__fold { width: 22px; height: 20px; padding: 0; border: 1px solid var(--hud-line-soft, rgba(200, 160, 74, 0.2));
  border-radius: 5px; background: transparent; color: var(--hud-dim, #9aa2b6); cursor: pointer; }
.trial-g83__body { overflow-y: auto; padding-right: 6px; scrollbar-width: thin; }
.trial-g83__label { margin-top: 6px; color: var(--hud-dim, #9aa2b6); font-size: 11px; }
.trial-g83__row { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
.trial-g83__row button { height: 24px; padding: 0 7px; border: 1px solid rgba(200, 160, 74, 0.25); border-radius: 5px;
  background: var(--hud-inset, rgba(5, 8, 15, 0.62)); color: var(--hud-ink, #ece7d8); font-family: inherit; font-size: 12px;
  font-weight: 600; cursor: pointer; }
.trial-g83__row button:hover { border-color: var(--hud-gold, #c8a04a); }
.trial-g83__row button[aria-pressed='true'] { background: rgba(200, 160, 74, 0.28); border-color: var(--hud-gold-bright, #f2cf78); }
.trial-g83__note { margin-top: 6px; color: var(--hud-dim, #9aa2b6); font-size: 11px; line-height: 1.35; }
.trial-g83__section { margin-top: 9px; padding: 3px 6px; border-radius: 5px; background: rgba(200, 160, 74, 0.1); color: var(--hud-gold-bright, #f2cf78);
  font-size: 11px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; cursor: pointer; display: flex; justify-content: space-between; }
.trial-g83__group--closed { display: none; }
.trial-g83--folded .trial-g83__body { display: none; }
`;

type Item<T> = { value: T; text: string; title?: string };

/** Rangee de boutons a choix unique ; `pick` recoit la valeur choisie ; renvoie la mise a jour du bouton actif. */
function choiceRow<T>(body: HTMLElement, label: string, items: readonly Item<T>[], active: T, pick: (v: T) => void): (v: T) => void {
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
  return (v: T) => { for (const [value, b] of buttons) b.setAttribute('aria-pressed', String(value === v)); };
}

/** Rangee de bascules independantes de l'essai ; renvoie la remise a jour des boutons d'apres ESSAI_ETAT. */
function toggleRow(body: HTMLElement, label: string, items: readonly { key: EssaiCle; text: string; title: string }[], changed: () => void): () => void {
  const l = document.createElement('div');
  l.className = 'trial-g83__label';
  l.textContent = label;
  const row = document.createElement('div');
  row.className = 'trial-g83__row';
  const buttons: [EssaiCle, HTMLButtonElement][] = [];
  const sync = () => { for (const [k, b] of buttons) b.setAttribute('aria-pressed', String(ESSAI_ETAT[k] === true)); };
  for (const item of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = item.text;
    b.title = item.title;
    b.addEventListener('click', () => {
      reglerEssai({ [item.key]: !ESSAI_ETAT[item.key] });
      changed();
      b.blur();
    });
    buttons.push([item.key, b]);
    row.append(b);
  }
  body.append(l, row);
  return sync;
}

/** Page rechargee avec un parametre change (meme graine, meme taille, memes autres reglages). */
function reloadWith(key: string, value: string | null): void {
  const url = new URL(location.href);
  if (value === null) url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  url.searchParams.delete('aller');
  location.href = url.toString();
}

/** Mots du parametre `monde` de l'adresse (config/essaiMonde.ts) ; la cascade et un caractere de relief impose
 *  entrainent les collines. Passe « finition 4194 » : caractere (`colline`, `montagne`, `relief4194`), parois
 *  (`parois4194`), version du camp (`camp4194`). */
const MONDE_MOTS = ['collines', 'colline', 'montagne', 'relief4194', 'relief4196', 'parois4194', 'camp', 'camp4194', 'biomes', 'cascade'] as const;
type MondeMot = (typeof MONDE_MOTS)[number];
const CARACTERE_MOTS = ['colline', 'montagne', 'relief4194', 'relief4196'] as const;
function mondeActuel(): Set<MondeMot> {
  const lus = new Set((mondeDeLAdresse(PARAMS) ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  const mots = new Set<MondeMot>(MONDE_MOTS.filter((m) => lus.has(m)));
  if (mots.has('cascade') || CARACTERE_MOTS.some((m) => mots.has(m))) mots.add('collines');
  return mots;
}

/** Page rechargee avec des options de monde changees ; `aller` : lieu a rejoindre une fois la partie lancee. */
function mondeAvec(changes: Partial<Record<MondeMot, boolean>>, aller?: string): void {
  const next = mondeActuel();
  for (const m of MONDE_MOTS) {
    if (changes[m] === true) next.add(m);
    else if (changes[m] === false) next.delete(m);
  }
  if (next.has('cascade') || CARACTERE_MOTS.some((m) => next.has(m))) next.add('collines');
  if (next.has('camp4194')) next.delete('camp');
  const url = new URL(location.href);
  const list = MONDE_MOTS.filter((m) => next.has(m));
  // Liste vide : `monde=` (vide), sinon `essai=tout` donnerait le monde de reference (config/essaiMonde.ts).
  url.searchParams.set('monde', list.join(','));
  if (aller) url.searchParams.set('aller', aller);
  else url.searchParams.delete('aller');
  location.href = url.toString();
}

/** LIEUX A RETROUVER (passe « monde ») : options de monde necessaires et point a cadrer sur la carte en cours.
 *  Passe « finition 4194 » : `lac`, un lac calme (le plus proche du camp, loin des rivieres). */
type Lieu = 'camp' | 'lac' | 'jonction' | 'cascade' | 'escarpement' | 'colline' | 'traces' | 'transition';
const campDe = (map: MapDef): { x: number; z: number } => ({ x: map.ballista?.x ?? 0.5, z: map.ballista?.z ?? 0.5 });
const LIEUX: Record<Lieu, { text: string; title: string; need: Partial<Record<MondeMot, boolean>>; find: (map: MapDef) => { x: number; z: number } | null }> = {
  camp: { text: 'Place du village', title: 'Le camp agrandi : la place autour du feu (sans `camp4194`), les pieux, les portes', need: { camp: true }, find: campDe },
  lac: { text: 'Lac calme', title: 'Le lac le plus proche du camp, loin des rivières (clapotis sur l’eau dormante)', need: {}, find: (map) => nearest(map, 'lac') },
  colline: {
    text: 'Colline',
    title: 'La colline lisse marquée la plus proche du camp (pied, versant doux, versant raide, crête)',
    need: { collines: true },
    find: (map) => {
      const c = campDe(map);
      let best: { x: number; z: number } | null = null, bestD = Infinity;
      for (const h of map.elevationBumps?.hills ?? []) {
        const d = Math.hypot(h.x - c.x, h.z - c.z);
        if (h.h >= 2.5 && d < bestD) { best = { x: h.x, z: h.z }; bestD = d; }
      }
      return best;
    },
  },
  escarpement: {
    text: 'Escarpement',
    title: 'L’escarpement de trois niveaux le plus proche du camp (ruptures, affleurements, ligne de crête irrégulière)',
    need: { collines: true },
    find: (map) => {
      const c = campDe(map);
      let best: { x: number; z: number } | null = null, bestD = Infinity;
      for (const e of map.elevationCells ?? []) {
        const d = Math.hypot(e.x - c.x, e.z - c.z);
        if (e.level >= 3 && d < bestD) { best = { x: e.x + 0.5, z: e.z + 0.5 }; bestD = d; }
      }
      return best;
    },
  },
  jonction: {
    text: 'Lac–rivière',
    title: 'L’extrémité de rivière qui débouche dans le plus grand lac (celui des séquences filmées)',
    need: {},
    find: (map) => {
      const c = campDe(map);
      const water = new Set<string>();
      for (const s of map.surfaceCells ?? []) if (s.surface === 'eau') water.add(`${s.x},${s.z}`);
      const eau = (x: number, z: number, r: number): number => {
        let n = 0;
        for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dz * dz <= r * r && water.has(`${Math.floor(x) + dx},${Math.floor(z) + dz}`)) n++;
        return n;
      };
      // Un lac autour de l'extremite : plus d'eau que le seul ruban de la riviere dans un disque de 7 cases (mesure :
      // 50 a 85 cases au debouche d'un lac, 29 a une extremite libre). Parmi elles : le plus grand lac (disque de 14
      // cases), puis la plus proche du camp.
      let best: { x: number; z: number } | null = null, bestN = -1, bestD = Infinity;
      for (const r of map.rivers ?? []) for (const k of [0, r.w.length - 1]) {
        const x = r.pts[2 * k]!, z = r.pts[2 * k + 1]!;
        if (eau(x, z, 7) <= 45) continue;
        const n = eau(x, z, 14), d = Math.hypot(x - c.x, z - c.z);
        if (n > bestN + 12 || (n >= bestN - 12 && d < bestD)) { best = { x, z }; bestN = Math.max(n, bestN); bestD = d; }
      }
      return best;
    },
  },
  cascade: {
    text: 'Cascade',
    title: 'Le site de la cascade (entraîne le relief « Collines »)',
    need: { cascade: true },
    find: (map) => { const w = map.waterfalls?.[0]; return w ? { x: w.x + w.dx * 3, z: w.z + w.dz * 3 } : null; },
  },
  traces: {
    text: 'Traces',
    title: 'Terrain découvert au bord du camp, traces de pas actives : dans la neige (climat « Forte ») ou, en plaine aride et dans le désert, dans le sable. Fais-y marcher le Paladin ou le groupe d’essai.',
    need: {},
    find: (map) => {
      // Le point le plus degage (ni arbre, ni rocher, ni eau, ni relief a moins de 4 cases) sur un cercle hors de l'enceinte.
      const c = campDe(map);
      const radius = map.generator?.essai?.camp === 'grand' ? 29 : 23;
      const busy = new Map<string, number>();
      const mark = (x: number, z: number): void => { const k = `${Math.floor(x / 4)},${Math.floor(z / 4)}`; busy.set(k, (busy.get(k) ?? 0) + 1); };
      for (const o of map.obstacles) if (o.x !== undefined && o.z !== undefined && Math.hypot(o.x - c.x, o.z - c.z) < radius + 12) mark(o.x, o.z);
      for (const s of map.surfaceCells ?? []) if (Math.hypot(s.x - c.x, s.z - c.z) < radius + 12) mark(s.x, s.z);
      for (const e of map.elevationCells ?? []) if (Math.hypot(e.x - c.x, e.z - c.z) < radius + 12) mark(e.x, e.z);
      let best: { x: number; z: number } | null = null, bestN = Infinity;
      for (let a = 0; a < 16; a++) {
        const x = c.x + Math.cos((a / 16) * Math.PI * 2) * radius, z = c.z + Math.sin((a / 16) * Math.PI * 2) * radius;
        let n = 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) n += busy.get(`${Math.floor(x / 4) + dx},${Math.floor(z / 4) + dz}`) ?? 0;
        if (n < bestN) { best = { x, z }; bestN = n; }
      }
      return best;
    },
  },
  transition: {
    text: 'Transition de biomes',
    title: 'La bande de mélange entre deux biomes, là où une rivière la traverse (à défaut : 60 cases à l’est du camp)',
    need: { biomes: true },
    find: (map) => {
      const c = campDe(map);
      const seed = map.generator?.seed ?? 0;
      let best: { x: number; z: number } | null = null, bestD = Infinity;
      for (const r of map.rivers ?? []) for (let k = 0; k < r.w.length; k++) {
        const x = r.pts[2 * k]!, z = r.pts[2 * k + 1]!;
        const w = transitionWeights(seed, x, z);
        const d = Math.hypot(x - c.x, z - c.z);
        if (Math.min(Math.abs(w.aride - 0.5), Math.abs(w.foret - 0.5)) < 0.12 && d < bestD) { best = { x, z }; bestD = d; }
      }
      return best ?? { x: c.x + 60, z: c.z };
    },
  },
};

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

/** Reflets et profondeur : l'etat de l'essai regle l'eau d'essai (render/essaiG84.ts) ; les memes choix sont recopies
 *  dans les reglages de l'eau TEMOIN (G83), pour que la commande agisse sur l'eau affichee, quelle qu'elle soit. */
function eauTemoinSuit(): void {
  const v = ESSAI_ETAT.reflets;
  WATER_PARAMS.shine[1] = 0.45 * v;
  WATER_PARAMS.shine[2] = v === 0 ? 2 : v === 2 ? 0.45 : 0.55;
  WATER_PARAMS.sky = 0.22 * Math.min(1.5, v);
  WATER_PARAMS.depthFull = ESSAI_ETAT.profondeur;
  applyWaterParams();
}

function mountTrialPanel(): void {
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);
  const panel = document.createElement('div');
  panel.className = 'trial-g83';
  panel.innerHTML = '<div class="trial-g83__head"><span class="trial-g83__title">Essai G84 · finition du 4194</span>'
    + '<button type="button" class="trial-g83__fold" title="Replier / déplier">–</button></div><div class="trial-g83__body"></div>';
  const root = panel.querySelector<HTMLElement>('.trial-g83__body')!;
  const syncs: (() => void)[] = [];
  const syncAll = () => { for (const f of syncs) f(); };
  /** Section repliable ; renvoie son contenu. */
  const section = (title: string, open = true): HTMLElement => {
    const head = document.createElement('div');
    head.className = 'trial-g83__section';
    const group = document.createElement('div');
    if (!open) group.className = 'trial-g83__group--closed';
    const mark = document.createElement('span');
    mark.textContent = open ? '▾' : '▸';
    head.append(title, mark);
    head.addEventListener('click', () => { const closed = group.classList.toggle('trial-g83__group--closed'); mark.textContent = closed ? '▸' : '▾'; });
    root.append(head, group);
    return group;
  };
  /** Choix unique lie a une cle de l'etat. */
  const stateChoice = <K extends EssaiCle>(body: HTMLElement, label: string, key: K, items: readonly Item<EssaiEtat[K]>[]): void => {
    const set = choiceRow<EssaiEtat[K]>(body, label, items, ESSAI_ETAT[key], (v) => { reglerEssai({ [key]: v }); syncAll(); });
    syncs.push(() => set(ESSAI_ETAT[key]));
  };
  const toggles = (body: HTMLElement, label: string, items: readonly { key: EssaiCle; text: string; title: string }[]): void => { syncs.push(toggleRow(body, label, items, syncAll)); };

  // ---- PASSE « FINITION 4194 » (2026-11-26, demande d'Antoine : « mets en avant les comparaisons encore ouvertes ;
  // applique les rendus valides au prereglage de reference ; garde un historique consultable des variantes validees ou
  // ecartees, avec leurs liens de reproduction ») : en tete, la REFERENCE et le temoin ; puis les COMPARAISONS
  // OUVERTES (options de carte, reglages a chaud, acces aux lieux) ; puis l'HISTORIQUE (replie). Les reglages detailles
  // des passes precedentes suivent, replies.
  const presetRow = (body: HTMLElement, label: string, list: readonly [keyof typeof ESSAI_PREREGLAGES, string, string][]): void => {
    const l = document.createElement('div');
    l.className = 'trial-g83__label';
    l.textContent = label;
    const row = document.createElement('div');
    row.className = 'trial-g83__row';
    const buttons: [keyof typeof ESSAI_PREREGLAGES, HTMLButtonElement][] = [];
    for (const [id, text, title] of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.title = title;
      b.addEventListener('click', () => { reglerEssai({ ...ESSAI_PREREGLAGES[id] }); syncAll(); b.blur(); });
      buttons.push([id, b]);
      row.append(b);
    }
    body.append(l, row);
    syncs.push(() => {
      for (const [id, b] of buttons) {
        const p = ESSAI_PREREGLAGES[id] as Record<string, unknown>;
        b.setAttribute('aria-pressed', String(Object.keys(p).every((k) => (ESSAI_ETAT as Record<string, unknown>)[k] === p[k])));
      }
    });
  };
  const top = document.createElement('div');
  root.append(top);
  presetRow(top, 'Ensemble (à chaud, même cadrage)', [
    ['reference', 'Référence', 'Rendus validés : eau Calme et clapotis sur l’eau dormante (lacs compris), Ancrage, Bords vivants (fondu Doux), arbres témoins, herbe ×10 ; et les propositions : traces de 15 s, courant des rivières dans un sens commun, pieux inclinés. Monde de référence (adresse sans « monde ») : relief selon la graine, place du village, biomes, cascade'],
    ['temoin', 'Témoin G83', 'Tous les procédés coupés : rendu du commit G83'],
  ]);

  // ---- Comparaisons ouvertes : a juger en jouant.
  const ouvert = section('Comparaisons ouvertes');
  stateChoice(ouvert, 'Chemins : lignes de passage', 'cheminLignes', [
    { value: 0, text: 'Sans', title: 'Terre unie : aucune trace le long des chemins' },
    { value: 1, text: 'Légères', title: 'Fins sillons irréguliers le long des chemins, interrompus par endroits (référence du 27/11, à confirmer)' },
    { value: 2, text: 'Marquées', title: 'Les mêmes, plus sombres : plus près de la maquette, plus près aussi d’ornières' },
  ]);
  const mots = mondeActuel();
  const seedUrl = Number(PARAMS?.get('seed') ?? NaN);
  const parGraine = Number.isFinite(seedUrl) ? caractereRelief(seedUrl, undefined) : null;
  const caractere = mots.has('relief4196') ? '4196' : mots.has('colline') ? 'colline' : mots.has('montagne') ? 'montagne' : mots.has('relief4194') ? '4194' : mots.has('collines') ? 'graine' : 'ref';
  choiceRow(ouvert, 'Relief (recharge la page)', [
    { value: 'ref', text: 'Jeu', title: 'Relief du jeu : marches et plateaux' },
    { value: 'graine', text: parGraine ? `Selon la graine (${parGraine === 'montagne' ? 'montagne' : 'collines'})` : 'Selon la graine', title: 'Le caractère du relief est tiré de la graine : collines aux pentes progressives, ou montagne rocheuse à grands escarpements' },
    { value: 'colline', text: 'Collines', title: 'Collines lisses seulement : pentes progressives, tout est praticable' },
    { value: 'montagne', text: 'Montagne', title: 'Quelques grands escarpements de deux ou trois niveaux d’un seul tenant, terrasses larges reliées par des pentes, passages larges' },
    { value: '4196', text: '4196', title: 'Relief des builds 4195 et 4196 : caractère selon la graine, peu de collines lisses en montagne, parois à leur hauteur d’alors' },
    { value: '4194', text: '4194', title: 'Relief du build 4194 : collines lisses et escarpements à petites corniches' },
  ], caractere, (v) => mondeAvec(v === 'ref' ? { collines: false, colline: false, montagne: false, relief4194: false, relief4196: false, cascade: false } : { collines: true, colline: v === 'colline', montagne: v === 'montagne', relief4194: v === '4194', relief4196: v === '4196' }));
  choiceRow(ouvert, 'Parois du relief (recharge la page)', [
    { value: false, text: 'Tracé continu', title: 'Diagonales et coins suivent un tracé continu et irrégulier (rendu seulement : la simulation garde les arêtes de la grille, que le corps des unités n’approche pas)' },
    { value: true, text: 'Grille (4194)', title: 'Parois sur les arêtes de la grille : dents de scie sur les diagonales (build 4194)' },
  ], mots.has('parois4194'), (v) => mondeAvec({ parois4194: v }));
  choiceRow(ouvert, 'Hauteur du relief (recharge la page)', [{ value: '1', text: '×1', title: 'Hauteur du 4196' }, { value: '1.5', text: '×1,5', title: 'Amplitude proposée, prudente' }, { value: '2.2', text: '×2,2', title: 'Hauteur du jeu' }], String(ESSAI_HAUTEUR_RELIEF), (v) => reloadWith('hauteur', v));
  choiceRow(ouvert, 'Camp de départ (recharge la page)', [
    { value: 'ref', text: 'Jeu' },
    { value: 'place', text: 'Place du village', title: 'Feu au centre d’une place dégagée, foyer agrandi, Hôtel de ville reculé au nord-ouest et tourné vers le feu, chemins raccordés à la place' },
    { value: '4194', text: 'Camp 4194', title: 'Le grand camp du build 4194 : feu devant l’Hôtel de ville' },
  ], mots.has('camp4194') ? '4194' : mots.has('camp') ? 'place' : 'ref', (v) => mondeAvec({ camp: v === 'place', camp4194: v === '4194' }));
  choiceRow(ouvert, 'Cascade et biomes (recharge la page)', [
    { value: 'non', text: 'Sans' },
    { value: 'cascade', text: 'Cascade', title: 'Le site de la cascade du build 4194 (rendu validé)' },
    { value: 'tout', text: 'Cascade et biomes', title: 'Et la transition forêt – clairière – plaine sèche' },
  ], mots.has('cascade') ? (mots.has('biomes') ? 'tout' : 'cascade') : 'non', (v) => mondeAvec({ cascade: v !== 'non', biomes: v === 'tout' }));
  stateChoice(ouvert, 'Vent dans l’herbe (indépendant des rafales)', 'herbeVent', [{ value: 0, text: 'Sans' }, { value: 1, text: 'Léger', title: 'Les brins fléchissent doucement, chacun à son rythme, sous des bouffées lentes' }]);
  stateChoice(ouvert, 'Courant des rivières', 'courant', [
    { value: 0, text: '4196', title: 'Builds 4195 et 4196 : filets et rides descendent le courant, mais les formes claires du ciel, les filets de lumière du fond et les rides fines des berges dérivent dans une direction fixe, même à contre-courant' },
    { value: 1, text: 'Sens commun', title: 'Tout ce qui bouge sur une rivière descend de l’amont vers l’aval, sur toute la largeur, et tourne avec les méandres ; lacs et cascade inchangés' },
  ]);
  {
    const neigeDe = (): number => (!ESSAI_ETAT.neige ? 0 : ESSAI_ETAT.neigeEtendue >= 4 ? 4 : ESSAI_ETAT.neigeEtendue <= 1 ? 1 : -1);
    const set = choiceRow(ouvert, 'Neige (même biome, même graine)', [
      { value: 0, text: 'Sans' },
      { value: 1, text: 'Partielle', title: 'Congères au pied des rochers et sous le couvert, plaques éparses ailleurs' },
      { value: 4, text: 'Complète', title: 'Couverture continue de tout le terrain enneigeable, chemins, parvis et passages compris' },
    ], neigeDe(), (v) => { reglerEssai(v === 0 ? { neige: false } : { neige: true, neigeEtendue: v === 4 ? 4 : 1, neigePresence: 2 }); syncAll(); });
    syncs.push(() => set(neigeDe()));
  }
  stateChoice(ouvert, 'Neige sur les gisements et les arbres', 'neigeObjets', [{ value: false, text: 'Non' }, { value: true, text: 'Oui', title: 'Dessus des rochers et cime des arbres témoins, là où la neige est posée au sol ; l’or et les silhouettes restent lisibles' }]);
  {
    const tracesDe = (): number => (!ESSAI_ETAT.traces ? 0 : ESSAI_ETAT.tracesDuree === 1 ? 1 : 2);
    const set = choiceRow(ouvert, 'Traces de pas (neige ; sable des biomes secs)', [
      { value: 0, text: 'Sans' },
      { value: 1, text: '15 s', title: 'Chaque empreinte vit 15 s à compter du pas, fondu sur les 5 dernières' },
      { value: 2, text: '50 s (4194)', title: 'Build 4194 : 50 s dans la neige, 28 s dans le sable, fondu dès la moitié' },
    ], tracesDe(), (v) => { reglerEssai(v === 0 ? { traces: false } : { traces: true, tracesDuree: v === 1 ? 1 : 0 }); syncAll(); });
    syncs.push(() => set(tracesDe()));
  }
  {
    const pieuxDe = (): number => (ESSAI_ETAT.pieuxInclines ? 3 : ESSAI_ETAT.pieuxLongs ? 2 : ESSAI_ETAT.pieuxVaries ? 1 : 0);
    const set = choiceRow(ouvert, 'Pieux défensifs des tronçons fixes', [
      { value: 0, text: 'Réguliers', title: 'Deux rangs serrés (témoin)' },
      { value: 1, text: 'Variés (4194)', title: 'Moins nombreux, variés, quelques trouées (build 4194)' },
      { value: 2, text: 'Allongés (4196)', title: 'Builds 4195 et 4196 : plus longs et redressés (50 à 62 degrés), pointes entre 0,6 et 0,78 case du mur (zone de dégâts : 0,78)' },
      { value: 3, text: 'Inclinés', title: 'Plus couchés vers l’extérieur, plus longs, croisés deux à deux, bois de la palissade ; la zone de dégâts suit leurs pointes (essai seulement)' },
    ], pieuxDe(), (v) => { reglerEssai({ pieuxVaries: v >= 1, pieuxLongs: v >= 2, pieuxInclines: v === 3 }); syncAll(); });
    syncs.push(() => set(pieuxDe()));
  }
  choiceRow(ouvert, 'Pieux dans cette partie (aide d’essai)', [{ value: false, text: 'Selon la partie', title: 'Les pieux n’apparaissent qu’après la recherche « Pieux défensifs »' }, { value: true, text: 'Posés', title: 'Pose les pieux comme après la recherche, dégâts compris : pour juger tout de suite. Essai seulement ; à recliquer après une nouvelle partie.' }], false, (v) => trialHooks.pieux?.(v));
  /** Cadre un lieu ; si la carte en cours ne l'a pas, recharge la page avec l'option de monde qu'il demande et le
   *  rejoint une fois la partie lancee. « Vision libre » est allumee : le brouillard se leve ou l'on regarde. */
  let setFree: ((v: boolean) => void) | null = null;
  const allerA = (id: Lieu): boolean => {
    const lieu = LIEUX[id];
    const map = trialHooks.map?.();
    if (!lieu || !map) return false;
    if (MONDE_MOTS.some((m) => lieu.need[m] === true && !mots.has(m) && !(m === 'camp' && mots.has('camp4194')))) { mondeAvec(lieu.need, id); return true; }
    const at = lieu.find(map);
    if (!at) return false;
    if (id === 'traces') {
      const sableux = map.generator?.biome === 'aride' || map.generator?.biome === 'desert';
      reglerEssai(sableux ? { traces: true } : { traces: true, neige: true, neigeEtendue: ESSAI_ETAT.neigeEtendue >= 4 ? 4 : 2, neigePresence: 2 });
      syncAll();
    }
    if (id !== 'camp') { freeVision = true; setFree?.(true); }
    trialHooks.goTo?.(at.x, at.z);
    return true;
  };
  const lieuxLabel = document.createElement('div');
  lieuxLabel.className = 'trial-g83__label';
  lieuxLabel.textContent = 'Aller à (recharge si la carte ne l’a pas)';
  const lieuxRow = document.createElement('div');
  lieuxRow.className = 'trial-g83__row';
  for (const id of Object.keys(LIEUX) as Lieu[]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = LIEUX[id].text;
    b.title = LIEUX[id].title;
    b.addEventListener('click', () => { allerA(id); b.blur(); });
    lieuxRow.append(b);
  }
  ouvert.append(lieuxLabel, lieuxRow);
  const aide = document.createElement('div');
  aide.className = 'trial-g83__label';
  aide.textContent = 'Aide d’essai';
  const aideRow = document.createElement('div');
  aideRow.className = 'trial-g83__row';
  const groupe = document.createElement('button');
  groupe.type = 'button';
  groupe.textContent = 'Paladin et 8 fantassins';
  groupe.title = 'Pose dans le camp un Paladin (s’il n’y en a pas) et huit fantassins, sans coût : pour juger tout de suite les pentes, les détours d’escarpement et les traces de pas. Essai seulement.';
  groupe.addEventListener('click', () => { trialHooks.groupe?.(); groupe.blur(); });
  aideRow.append(groupe);
  ouvert.append(aide, aideRow);
  // Lieu demande par l'adresse (`aller=`, pose par un « Aller a » qui a du recharger la page) : rejoint une fois la
  // partie lancee (la camera de depart est alors posee).
  const attendu = PARAMS?.get('aller') as Lieu | null;
  if (attendu && attendu in LIEUX) {
    const tick = (): void => {
      const loading = (window as unknown as { arrowLoading?: { state: () => { active: boolean } } }).arrowLoading;
      // main.ts peut etre encore en cours d'initialisation (chargement des modeles) : son crochet leve alors une erreur.
      let lancee = false;
      try { lancee = trialHooks.inGame?.() === true; } catch { lancee = false; }
      if (lancee && loading?.state().active !== true) window.setTimeout(() => allerA(attendu), 900);
      else window.setTimeout(tick, 600);
    };
    window.setTimeout(tick, 1200);
  }

  // ---- Historique des essais : prereglages anterieurs, variantes ecartees, builds precedents, decisions.
  const histo = section('Historique des essais', false);
  presetRow(histo, 'Préréglages des passes précédentes (à chaud)', [
    ['finition', 'Finition (4196)', 'La référence des builds 4195 et 4196 : herbe ×3, courant des rivières d’alors, pieux allongés'],
    ['monde', 'Monde (4194)', 'La proposition du build 4194 (passe « relief, eau, climat, camp ») : arbres « Étages », traces de 50 s, pieux variés'],
    ['propose', 'Raccords (4193)', 'La suite testée avec les raccords des chemins corrigés (un seul contour de terre, fondu « Doux »), validée sur le build 4193'],
    ['suite', 'Suite (4192)', 'La suite de G84 telle que tu l’as testée sur le build 4192 (raccords des chemins d’origine)'],
    ['g84', 'G84 (4191)', 'G84 avant retouches : le réglage « Tout (proposé) » du build 4191'],
  ]);
  stateChoice(histo, 'Arbres : propositions écartées le 26/11', 'arbres', [
    { value: 0, text: 'Témoin (retenu)' },
    { value: 1, text: 'Étages', title: 'Écartée le 26/11 : couronnes basses sombres sous la cime, dôme, branches visibles (feuillus) ; jupe et rameaux (sapins)' },
    { value: 2, text: 'Détails', title: 'Écartée le 26/11 : grappes claires côté soleil, lianes, lierre ; pousses claires des sapins' },
  ]);
  stateChoice(histo, 'Herbe : densités (×10 retenue le 27/11)', 'herbe', [
    { value: 0, text: '×1', title: 'Densité du jeu' },
    { value: 1, text: '×3', title: 'Référence des builds 4195 et 4196' },
    { value: 2, text: '×6', title: 'Six fois : semée au premier choix, puis à chaud' },
    { value: 3, text: '×10 (retenue)', title: 'Dix fois, validée le 27/11 : semée au chargement (semis optimisé du 4196)' },
    { value: 4, text: '×20', title: 'Vingt fois : semée au premier choix (une seconde environ depuis ×10), puis à chaud. Plus de 6 millions de triangles' },
    { value: 5, text: '×30', title: 'Trente fois : semée au premier choix (deux secondes environ depuis ×10), puis à chaud. Près de 9 millions de triangles' },
  ]);
  stateChoice(histo, 'Cascade : écume du pied (bornée à l’eau retenue le 27/11)', 'cascadeEcume', [
    { value: 0, text: '4197', title: 'Build 4197 : nappe d’écume à plat autour du point de chute ; ses rides débordent sur la berge et sur la roche' },
    { value: 1, text: 'Bornée à l’eau (retenue)', title: 'Même bouillon, mêmes rides et mêmes flocons, dessinés par l’eau : ils suivent le contour de l’eau visible et laissent la roche à nu' },
  ]);
  const liens = document.createElement('div');
  liens.className = 'trial-g83__note';
  const lien = (port: number, q: string, texte: string): string => `<a href="http://localhost:${port}/?${q}" target="_blank" rel="noopener" style="color: inherit">${texte}</a>`;
  liens.innerHTML = 'Builds précédents (liens de reproduction, graine 5) : '
    + [lien(4190, 'seed=5&essai=1', '4190 G83'), lien(4191, 'seed=5&essai=tout', '4191 G84'), lien(4192, 'seed=5&essai=tout', '4192 suite'), lien(4193, 'seed=5&biome=prairie&essai=tout', '4193 raccords'), lien(4194, 'seed=5&biome=clairiere&essai=tout&monde=collines%2Ccamp%2Cbiomes%2Ccascade&hauteur=1.5', '4194 monde'), lien(4195, 'seed=5&biome=clairiere&essai=tout&monde=collines%2Ccamp%2Cbiomes%2Ccascade&hauteur=1.5', '4195 finition'), lien(4196, 'seed=5&biome=prairie&essai=tout&monde=collines%2Ccamp%2Cbiomes%2Ccascade&hauteur=1.5', '4196 herbe')].join(' · ');
  const decisions = document.createElement('div');
  decisions.className = 'trial-g83__note';
  decisions.textContent = 'Validé : eau Calme et Ancrage (25/11) ; Bords vivants, fondu Doux (26/11) ; cascade du 4194, clapotis sur l’eau dormante, arbres témoins, herbe ×3, traces de 15 s (26/11, finition) ; herbe ×10, transitions de biomes (entrées dans le monde de référence), forme des escarpements, collines (27/11). Écarté : arbres Étages et Détails (26/11). Les builds 4190 à 4196 restent servis pour retrouver leurs réglages tels quels.';
  histo.append(liens, decisions);

  // ---- Eau.
  const eau = section('Eau (détail)', false);
  stateChoice(eau, 'Eau', 'eau', [{ value: 0, text: 'Témoin' }, { value: 1, text: 'Calme', title: 'Présence par le fond, la berge en creux et de grands reflets (direction retenue)' }, { value: 2, text: 'Graphique', title: 'Aplats de profondeur, rides et courant dessinés' }]);
  stateChoice(eau, 'Gué', 'gue', [{ value: false, text: 'Témoin' }, { value: true, text: 'Nouveau', title: 'Fond qui remonte, galets, remous, pierres en bordure, accès en pente douce' }]);
  stateChoice(eau, 'Ondulations (eau Calme ou Graphique)', 'ondes', [{ value: 0, text: 'G84', title: 'Rides fines seulement (un quart de case)' }, { value: 1, text: 'Marquées', title: 'Grandes rides qui se propagent (une à deux cases), amplitude moyenne' }, { value: 2, text: 'Fortes', title: 'Les mêmes, nettement plus amples, avec leurs lignes de crête' }]);
  stateChoice(eau, 'Milieu des lacs (avec des ondulations marquées ou fortes)', 'lac', [{ value: 0, text: 'Trains d’ondes', title: 'Version de la suite : deux trains de rides de directions voisines ; ils dessinent de grandes bandes parallèles à travers le bassin' }, { value: 1, text: 'Clapotis doux', title: 'Quatre trains courts de directions réparties, qui dominent tour à tour par plaques : bosses et creux irréguliers, sans bande ni ligne de crête' }]);
  stateChoice(eau, 'Jonction rivière–lac', 'jonction', [{ value: false, text: 'Nette', title: 'Version de la suite : le courant s’arrête à l’extrémité du tracé de la rivière' }, { value: true, text: 'Progressive', title: 'Le courant se prolonge dans le lac sur une dizaine de cases : il s’évase, ralentit et s’éteint ; filets, rides, couleur, fond et reflets changent avec lui' }]);
  stateChoice(eau, 'Écume et remous (eau Calme ou Graphique)', 'ecume', [{ value: false, text: 'G84', title: 'Sillage fixe derrière les pierres, filets de lumière presque immobiles' }, { value: true, text: 'Animée', title: 'L’écume naît à l’obstacle, dérive et se dissipe ; remous qui bouillonnent ; filets de lumière qui dansent' }]);
  stateChoice(eau, 'Reflets (agit sur l’eau affichée)', 'reflets', [{ value: 0, text: 'Sans' }, { value: 1, text: 'Normaux' }, { value: 2, text: 'Forts' }]);
  stateChoice(eau, 'Profondeur : cases jusqu’au bleu profond', 'profondeur', [{ value: 1.4, text: '1,4' }, { value: 2.2, text: '2,2' }, { value: 3.5, text: '3,5' }]);
  toggles(eau, 'Détails', [
    { key: 'sillage', text: 'Sillage', title: 'Ronds et écume autour des unités qui marchent dans l’eau' },
    { key: 'petiteEau', text: 'Berge des mares', title: 'Berge réduite autour d’une petite pièce d’eau (mare peinte de quelques cases)' },
  ]);
  choiceRow(eau, 'Courant des rivières (les trois eaux)', [{ value: 0, text: '0' }, { value: 0.55, text: '×1' }, { value: 1.1, text: '×2' }], WATER_PARAMS.wave[2], (v) => { WATER_PARAMS.wave[2] = v; applyWaterParams(); });
  choiceRow(eau, 'Rides fines (eau Témoin surtout ; discret sur Calme)', [{ value: 0.35, text: 'Faibles' }, { value: 0.8, text: 'Normales' }, { value: 1.3, text: 'Fortes' }], WATER_PARAMS.wave[0], (v) => { WATER_PARAMS.wave[0] = v; applyWaterParams(); });

  // ---- Feu et portes.
  const feu = section('Feu et portes (détail)', false);
  stateChoice(feu, 'Feu (torches, foyer, camps neutres)', 'feu', [{ value: 0, text: 'Témoin', title: 'Les lumières des portes battent ensemble, le foyer au même rythme' }, { value: 1, text: 'Désynchronisé', title: 'Chaque foyer a son rythme ; flamme et lumière d’un même foyer réagissent ensemble' }, { value: 2, text: 'Flamme et braises', title: 'Idem, plus : langues de flamme qui ondulent, braises entre les bûches, étincelles' }]);
  stateChoice(feu, 'Piques des portes améliorées', 'piques', [{ value: false, text: 'Témoin', title: 'Les piques sont posées sur les vantaux et pivotent avec eux' }, { value: true, text: 'Retirées des vantaux', title: 'Plus de piques dans l’ouverture ni sur les battants ; celles des tronçons fixes restent' }]);

  stateChoice(feu, 'Palissades et portes', 'palissade', [{ value: 0, text: 'Témoin', title: 'Pieux réguliers, hauteur actuelle' }, { value: 1, text: 'Rondins bruts', title: '30 % plus hautes ; rondins taillés à la main : diamètre, hauteur, coupe et aplomb variés ; écorce sombre, têtes de bois clair' }]);

  // ---- Chemins.
  const chemins = section('Chemins (détail)', false);
  toggles(chemins, 'Terre des chemins (tout coupé : terre mate actuelle)', [
    { key: 'cheminTasse', text: 'Tassée', title: 'Cœur plus compact, grain fin, nuances brunes ou chaudes, rares petits cailloux' },
    { key: 'cheminBords', text: 'Bords vivants', title: 'Marge de largeur variable, petites reprises d’herbe ; le cœur du chemin reste continu' },
    { key: 'cheminUsure', text: 'Usure', title: 'Sol plus marqué devant une entrée, à un carrefour et au passage de la palissade' },
  ]);
  stateChoice(chemins, 'Raccord terre–herbe (Bords vivants, Usure)', 'cheminRaccord', [{ value: false, text: 'Suite testée', title: 'Version du build 4192 : une terre de synthèse posée à 60 % sur l’herbe voisine (bande de couleur intermédiaire, bord net du chemin encore visible dessous)' }, { value: true, text: 'Corrigé', title: 'La terre du chemin avance elle-même : même matière jusqu’au bord, herbe du lieu au-delà, un seul contour' }]);
  stateChoice(chemins, 'Fondu du bord (raccord corrigé)', 'cheminFondu', [{ value: 0, text: 'Net', title: 'Bord franc, comme les autres bords du sol' }, { value: 1, text: 'Doux', title: 'La terre s’efface sur un septième de case (deux à trois pixels au zoom habituel)' }, { value: 2, text: 'Large', title: 'La terre s’efface sur un quart de case' }]);
  choiceRow(chemins, 'Diagnostic des raccords (fausses couleurs)', [{ value: 0, text: 'Non' }, { value: 2, text: 'Masques', title: 'Bleu : terre des chemins ; orange : abords, parvis et place ; magenta : marge des bords vivants (version testée) ; jaune : débord de l’usure (version testée) ; cyan : terre avancée par les raccords corrigés' }], 0, (v) => essaiCheminDiagnostic(v));

  // ---- Sols.
  const sols = section('Sols et climat (détail)', false);
  toggles(sols, 'Sols d’essai en situation', [
    { key: 'berge', text: 'Berge', title: 'Terre humide de berge le long de l’eau' },
    { key: 'litiere', text: 'Litière', title: 'Litière sous les arbres, plus dense vers les troncs' },
    { key: 'pietine', text: 'Piétinée', title: 'Terre piétinée aux portes (version G84 ; la proposition lui préfère « Usure » des chemins)' },
    { key: 'mineral', text: 'Minérale', title: 'Plaine sableuse mêlée de cailloux (plaine aride, désert)' },
  ]);
  toggles(sols, 'Procédés', [
    { key: 'variation', text: 'Variation', title: 'Sol à plusieurs échelles : nuances de prairie, ruptures de couverture' },
    { key: 'ancrage', text: 'Ancrage', title: 'Sol nu au pied des arbres, des rochers, des murs et des bâtiments (validé)' },
    { key: 'vent', text: 'Vent', title: 'Rafales qui passent sur la prairie (gardé pour comparer, hors proposition)' },
  ]);
  stateChoice(sols, 'Roche', 'roche', [{ value: 0, text: 'Sans' }, { value: 1, text: 'G84', title: 'Placement de G84 : là où la teinte des sommets est assombrie (plaques sur du plat, à travers les chemins)' }, { value: 2, text: 'Placée', title: 'Pentes, rochers et sous-bois hors du camp ; s’efface près des chemins, des parvis, des portes et des gués ; bord éclairé et ombre portée' }]);
  toggles(sols, 'Même procédé de relief, autres matières', [
    { key: 'reliefSable', text: 'Sable', title: 'Bosses basses de sable, flanc clair et flanc à l’ombre (plaine aride, désert)' },
    { key: 'reliefPrairie', text: 'Prairie', title: 'Massifs d’herbe plus épaisse : de la profondeur dans la prairie' },
    { key: 'neige', text: 'Neige', title: 'Démonstration : congères au pied des rochers et sous le couvert' },
  ]);
  // ---- Passe « climat » : pose des matieres. Deux reglages INDEPENDANTS par matiere : l'etendue (seuil des plaques) et
  // la presence (poids de la matiere dans une plaque).
  stateChoice(sols, 'Cause du relief (roche et neige)', 'poseRelief', [{ value: 0, text: 'Suite', title: 'Toute case de pente et tout bord de plateau donnent une cause pleine : une pente douce se couvre comme une falaise' }, { value: 1, text: 'Fine', title: 'Discrète sur un versant praticable, forte au pied et en crête d’un escarpement, selon la raideur sur une colline lisse' }]);
  stateChoice(sols, 'Roche : étendue (où les plaques apparaissent)', 'rocheEtendue', [{ value: 0, text: 'Réduite' }, { value: 1, text: 'Moyenne', title: 'Celle de la suite' }, { value: 2, text: 'Large' }]);
  stateChoice(sols, 'Roche : présence (poids de la matière dans une plaque)', 'rochePresence', [{ value: 0, text: 'Légère', title: '50 % : le sol du lieu transparaît' }, { value: 1, text: 'Moyenne', title: '74 %' }, { value: 2, text: 'Pleine', title: '92 % : celle de la suite' }]);
  choiceRow(sols, 'Roche : pose (étendue et présence ensemble)', [{ value: 0, text: 'Légère' }, { value: 1, text: 'Moyenne' }, { value: 2, text: 'Forte' }], 1, (v) => { reglerEssai({ roche: 2, rocheEtendue: v, rochePresence: v }); syncAll(); });
  choiceRow(sols, 'Climat : neige (même biome, même graine)', [{ value: 0, text: 'Sans' }, { value: 1, text: 'Partielle', title: 'Celle de ta capture : congères au pied des rochers et sous le couvert, plaques éparses ailleurs' }, { value: 2, text: 'Forte', title: 'Étendue large : la neige gagne le terrain découvert' }, { value: 3, text: 'Hiver', title: 'Le sol nu devient l’exception ; les chemins, les parvis et les passages restent dégagés' }], ESSAI_ETAT.neige ? (ESSAI_ETAT.neigeEtendue >= 3 ? 3 : ESSAI_ETAT.neigeEtendue >= 2 ? 2 : 1) : 0, (v) => { reglerEssai(v === 0 ? { neige: false } : { neige: true, neigeEtendue: v === 1 ? 1 : v === 2 ? 2 : 3, neigePresence: 2 }); syncAll(); });
  stateChoice(sols, 'Neige : étendue', 'neigeEtendue', [{ value: 0, text: 'Réduite' }, { value: 1, text: 'Moyenne', title: 'Celle de la suite' }, { value: 2, text: 'Large' }, { value: 3, text: 'Hiver' }, { value: 4, text: 'Complète', title: 'Finition 4194 : couverture continue, chemins et parvis compris' }]);
  stateChoice(sols, 'Neige : présence', 'neigePresence', [{ value: 0, text: 'Voile', title: '50 % : le sol transparaît' }, { value: 1, text: 'Moyenne', title: '75 %' }, { value: 2, text: 'Pleine', title: '95 % : celle de la suite' }]);
  choiceRow(sols, 'Diagnostic de la pose (en gris, sans éclairage)', [{ value: 0, text: 'Non' }, { value: 1, text: 'Roche', title: 'Masque de la roche : blanc = matière à plein poids, noir = sol du lieu' }, { value: 2, text: 'Neige', title: 'Masque de la neige' }, { value: 3, text: 'Cause', title: 'Cause lue dans la carte : blanc = cause forte (seuil bas : plaques nombreuses et larges)' }], 0, (v) => essaiPoseDiagnostic(v));
  stateChoice(sols, 'Couverture des sols d’essai', 'irregulier', [{ value: false, text: 'Régulière (G84)' }, { value: true, text: 'Irrégulière', title: 'Groupes denses, zones calmes, petites trouées où le sol du lieu reparaît' }]);
  stateChoice(sols, 'Sol d’essai en aplat (grande étendue)', 'aplat', [{ value: 0, text: 'Aucun' }, { value: 1, text: 'Litière' }, { value: 2, text: 'Piétinée' }, { value: 3, text: 'Berge' }, { value: 4, text: 'Minérale' }, { value: 5, text: 'Galets', title: 'Galets de G84 (ceux du fond du gué)' }, { value: 6, text: 'Galets fins', title: 'Suite : galets plus petits, moins serrés, mêlés de gravier fin' }]);
  stateChoice(sols, 'Aplat : ce qui transparaît de l’ancien sol', 'aplatPur', [{ value: false, text: 'Mêlé (G84)', title: 'Comme en G84 : terre piétinée des portes, ancrage et touffes gardent la couleur du sol d’avant (bande G79 comprise)' }, { value: true, text: 'Pur', title: 'Le sol d’essai seul : ni terre des portes, ni débord des chemins, ni teinte de l’ancien sol, ni touffes' }]);
  stateChoice(sols, 'Bande G79 autour du camp', 'bande', [{ value: true, text: 'Avec' }, { value: false, text: 'Sans' }]);
  stateChoice(sols, 'Repère des limites de la bande', 'repere', [{ value: false, text: 'Non' }, { value: true, text: 'Oui', title: 'Trait plein : fin de l’herbe G79 pleine ; tirets : fin de son fondu' }]);
  const bandNote = document.createElement('div');
  bandNote.className = 'trial-g83__note';
  sols.append(bandNote);
  syncs.push(() => {
    bandNote.textContent = ESSAI_ETAT.aplat > 0
      ? (ESSAI_ETAT.aplatPur
        ? 'Aplat pur : le sol d’essai remplace le sol naturel partout ; la bande G79 n’intervient pas.'
        : 'Aplat mêlé : la bande G79 ne se voit pas d’elle-même, mais elle revient par les couches qui gardent la couleur du sol d’avant : terre piétinée des portes, ancrage, touffes.')
      : 'Sans aplat : la bande G79 remplace l’herbe sauvage autour du camp (herbe pleine, puis fondu).';
  });

  // ---- Scene.
  const scene = section('Scène', false);
  const biome = PARAMS?.get('biome') ?? '';
  choiceRow(scene, 'Biome (recharge la page, même graine)', [{ value: '', text: 'Réf. G79' }, { value: 'auto', text: 'Auto' }, ...BIOME_IDS.map((id) => ({ value: id as string, text: BIOMES[id].label.split(' ')[0]!, title: BIOMES[id].summary }))], biome, (v) => reloadWith('biome', v || null));
  const amb = ambianceId();
  choiceRow(scene, 'Lumière (recharge la page)', [{ value: 'sousbois-nuit', text: 'Nuit' }, { value: 'sousbois', text: 'Jour' }, { value: '', text: 'Officiel' }], amb ?? '', (v) => reloadWith('ambiance', v || null));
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
  scene.append(go, goRow);
  setFree = choiceRow(scene, 'Vision libre (brouillard levé où l’on regarde)', [{ value: false, text: 'Non' }, { value: true, text: 'Oui' }], false, (v) => { freeVision = v; });
  const note = document.createElement('div');
  note.className = 'trial-g83__note';
  note.textContent = 'Tout est à l’essai : immédiat, jamais enregistré.';
  root.append(note);

  syncAll();

  const fold = panel.querySelector<HTMLButtonElement>('.trial-g83__fold')!;
  fold.addEventListener('click', () => {
    const folded = panel.classList.toggle('trial-g83--folded');
    fold.textContent = folded ? '+' : '–';
    fold.blur();
  });
  document.body.append(panel);
  (window as unknown as Record<string, unknown>)['arrowEssai'] = {
    panneau: (visible: boolean) => { panel.style.display = visible ? '' : 'none'; },
    /** Regle l'etat (cles de ESSAI_ETAT) et remet les boutons a jour ; `etat()` : copie de l'etat. */
    regler: (etat: Partial<Record<EssaiCle, unknown>>) => { reglerEssai(etat); syncAll(); },
    /** Prereglage complet : `temoin` (G83), `g84` (G84 avant retouches), `suite` (suite testee sur 4192), `propose`
     *  (raccords corriges, build 4193), `monde` (proposition du build 4194) ou `reference` (finition du 4194). */
    prereglage: (nom: keyof typeof ESSAI_PREREGLAGES) => { const p = ESSAI_PREREGLAGES[nom]; if (p) { reglerEssai({ ...p }); syncAll(); } return !!p; },
    etat: () => ({ ...ESSAI_ETAT }),
    /** Aide d'essai : pose (ou retire) les pieux defensifs sans attendre la recherche, degats compris. */
    pieux: (on: boolean) => trialHooks.pieux?.(on),
    /** Passe « monde » : cadre un lieu (`colline`, `escarpement`, `jonction`, `cascade`, `traces`, `transition`,
     *  `camp`) ; recharge la page si la carte en cours ne l'a pas. `lieu(id)` : son point sur la carte, sans bouger. */
    aller: (id: Lieu) => allerA(id),
    lieu: (id: Lieu) => { const map = trialHooks.map?.(); return map && LIEUX[id] ? LIEUX[id].find(map) : null; },
    /** Aide d'essai : un Paladin (s'il n'y en a pas) et huit fantassins poses dans le camp. */
    groupe: () => trialHooks.groupe?.() ?? 0,
    /** Controle : cadrage en cours (centre de la vue). */
    vue: () => trialHooks.view?.() ?? null,
    /** Controle : la case est-elle constructible selon la regle du jeu (lecture seule) ? */
    constructible: (cellX: number, cellZ: number) => trialHooks.buildable?.(cellX, cellZ) ?? null,
    /** Controle : la pose de ce batiment est-elle valide ici selon la regle du jeu ? Raison du refus, ou null. */
    pose: (buildingId: string, x: number, z: number, rotationY = 0) => trialHooks.placement?.(buildingId, x, z, rotationY) ?? null,
    /** Diagnostic : une couche de l'eau d'essai montree seule (0 : rendu normal ; voir render/waterField.ts E2_MAP). */
    coucheEau: (couche: number) => essaiCoucheEau(couche),
    /** Diagnostic : terre du lieu posee sur l'herbe voisine des chemins (accord de couleur). */
    terreDiagnostic: (on: boolean) => essaiTerreDiagnostic(on),
    /** Diagnostic de la pose des matieres : 0 normal ; 1 masque de la roche ; 2 masque de la neige ; 3 cause lue. */
    poseDiagnostic: (mode: number) => essaiPoseDiagnostic(mode),
    /** Diagnostic des chemins : 0 normal ; 1 terre du lieu sur l'herbe voisine ; 2 masques des raccords. */
    cheminDiagnostic: (mode: number) => essaiCheminDiagnostic(mode),
    /** Forme du bord vivant (raccords corriges) : avancee, frequence des lobes, encoches, fondu (cases). */
    bord: (avancee: number, frequence: number, encoches: number, fondu: number) => essaiBordReglage(avancee, frequence, encoches, fondu),
  };
}

function appliquerReglagesDuSolEtDeLEau(): void {
  if (groundDemoUniforms) groundDemoUniforms.demoOn.value = ESSAI_ETAT.bande ? 1 : 0;
  eauTemoinSuit();
}

if (typeof document !== 'undefined') {
  appliquerReglagesDuSolEtDeLEau();
  surEssai(appliquerReglagesDuSolEtDeLEau);
}

if (typeof document !== 'undefined' && ACTIVE) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountTrialPanel, { once: true });
  else mountTrialPanel();
}
