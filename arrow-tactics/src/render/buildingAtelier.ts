import * as THREE from 'three';
import type { BuildingPlans } from '../config/buildingPlans';
import { LOCAL_PLAYER_COLOR, PLAYER_COLORS, type FactionColor } from '../config/factions';
import { BUILDING_LEVEL_MAX, buildingPlanOf, definedLevels, parseBuildingModel, type BuildingModel } from '../data/buildingModels';
import { buildBuildingModel, geometryFingerprint, rebuildBuildingModel, type BuiltBuilding } from './buildingKit';

/**
 * BATIMENTS D'ATELIER EN JEU (2026-11-28, demande d'Antoine : batiments faits de nos propres pieces). Les modeles JSON
 * de `public/batiments/` sont listes dans `index.json` : `modeles` (tous) et `jeu` (les modeles VALIDES par Antoine).
 *  - JEU ORDINAIRE (soir du 2026-11-28, regle d'Antoine) : un modele valide remplace l'ancien modele de SON TYPE de
 *    batiment (`batiment` : townhall, house...) en survie normale, sans parametre : charge au demarrage
 *    (loadAtelierModels), construit par render/buildingKit.ts au lieu du modele achete (render/buildings.ts, choix par
 *    le type du batiment ; render/ballista.ts ; render/warmLights.ts). Les autres types gardent leur modele achete.
 *  - APERCU `batiments=atelier` : les BROUILLONS aussi (modeles hors de `jeu` : Auberge, Baliste...), les variantes
 *    d'essai de l'atelier et le panneau du niveau visuel (ui/atelierPreviewPanel.ts). Le camp `village` (Hotel de
 *    ville autour du feu, config/startingBase.ts) est desormais celui du monde de reference (config/essaiMonde.ts).
 *
 * ESSAI D'UNE VARIANTE (atelier de batiments, bouton « Essayer dans le camp ») : l'atelier range le modele en cours
 * dans le stockage local (ATELIER_TRIAL_KEY) ; avec `essaiModele=1` dans l'adresse, ce modele remplace celui du meme
 * identifiant. Sans ce parametre, seuls les fichiers du depot sont lus.
 *
 * NIVEAU VISUEL (preparation de la progression, PROVISOIRE) : tous les batiments d'atelier sont montres au meme
 * niveau, 1 par defaut, choisi par `niveauBatiments=N` ou par le petit panneau de l'apercu (ui/atelierPreviewPanel.ts).
 * RANG (G85, 2026-11-29, Camp d'archerie) : un type de batiment dont le modele suit son rang de jeu
 * (data/buildings.ts modelLevelFollowsRank) recoit ce rang de l'orchestration (setAtelierRankLevel) ; ses instances le
 * montrent, celles deja en scene comme les suivantes (fantome, chantier, batiment termine). Un choix explicite du
 * niveau (`niveauBatiments=N`, panneau de l'apercu) passe avant : l'apercu visite N1 a N10 independamment du rang.
 *
 * FORUM DE L'HOTEL DE VILLE (2026-11-28, G85) : les toiles de faction d'un batiment prennent la couleur de son
 * proprietaire (prefixe d'equipe du modele achete remplace : `blue_` = le joueur, Bleu) ; un modele a collisions donne
 * son plan au sol au jeu (atelierBuildingPlans : emprise reelle, murs, depot, sortie des recrues ; config/buildingPlans.ts).
 */
const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const active = params?.get('batiments') === 'atelier';
const trial = active && params?.get('essaiModele') === '1';

/** Cle du stockage local ou l'atelier range les modeles a essayer dans le camp ({ id: modele }). */
export const ATELIER_TRIAL_KEY = 'arrowTactics.batiments.essai';
/** Dossier des modeles (servi tel quel : public/batiments). */
export const ATELIER_MODELS_DIR = '/batiments';

/** Vrai avec `batiments=atelier` dans l'adresse. */
export function atelierBuildingsOn(): boolean {
  return active;
}

const models = new Map<string, BuildingModel>();
/** Identifiants des modeles remplaces par une variante d'essai (stockage local). */
const trialIds = new Set<string>();
/** Identifiants des modeles valides (`index.json`, `jeu`) : ceux du jeu ordinaire. */
const gameIds = new Set<string>();
let level = Math.min(BUILDING_LEVEL_MAX, Math.max(1, Math.round(Number(params?.get('niveauBatiments')) || 1)));
/** Vrai quand le niveau visuel a ete CHOISI (`niveauBatiments=N`, panneau de l'apercu) : il passe avant les rangs. */
let levelChosen = params?.has('niveauBatiments') === true;
/** Rang visuel par TYPE de batiment (`batiment` du modele : archery...), donne par l'orchestration ; absent : `level`. */
const rankLevels = new Map<string, number>();

/** Niveau montre par une instance du modele `model` : le niveau choisi, sinon le rang de son type, sinon `level`. */
function shownLevel(model: BuildingModel): number {
  return levelChosen ? level : (rankLevels.get(model.batiment) ?? level);
}

/** Niveau MONTRE par le modele `model` (2026-11-30) : niveau choisi de l'apercu, sinon rang de son type de batiment,
 *  sinon niveau commun. Lu par les pieces de mur d'atelier (render/wallModels.ts). */
export function atelierShownLevel(model: BuildingModel): number {
  return shownLevel(model);
}

/** Liste du depot : `modeles` (tous les modeles, brouillons compris) et `jeu` (les modeles valides, ceux du jeu
 *  ordinaire). */
export interface RepositoryIndex {
  modeles: string[];
  jeu: string[];
}

export async function fetchRepositoryIndex(): Promise<RepositoryIndex> {
  const index = (await (await fetch(`${ATELIER_MODELS_DIR}/index.json`, { cache: 'no-cache' })).json()) as { modeles?: unknown; jeu?: unknown };
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
  return { modeles: list(index.modeles), jeu: list(index.jeu) };
}

/** Modeles du depot : ceux de `only`, sinon tous ceux de `index.json` (`modeles`). Utilise par le jeu et par
 *  l'atelier de batiments. Un fichier illisible est signale et ignore. */
export async function fetchRepositoryModels(only?: readonly string[]): Promise<BuildingModel[]> {
  const ids = only ?? (await fetchRepositoryIndex()).modeles;
  const out: BuildingModel[] = [];
  for (const id of ids) {
    try {
      out.push(parseBuildingModel(await (await fetch(`${ATELIER_MODELS_DIR}/${id}.json`, { cache: 'no-cache' })).json()));
    } catch (error) {
      console.warn(`[batiments] modele « ${id} » ignore : ${(error as Error).message}`);
    }
  }
  return out;
}

/** Variantes d'essai rangees par l'atelier (stockage local) ; {} si rien ou illisible. */
export function readTrialModels(): Record<string, BuildingModel> {
  try {
    const raw = JSON.parse(localStorage.getItem(ATELIER_TRIAL_KEY) ?? '{}') as Record<string, unknown>;
    const out: Record<string, BuildingModel> = {};
    for (const [id, value] of Object.entries(raw)) out[id] = parseBuildingModel(value);
    return out;
  } catch {
    return {};
  }
}

/** Charge les modeles (une fois, avant la construction du premier batiment) : jeu ordinaire, les modeles valides
 *  seulement ; apercu `batiments=atelier`, tous (brouillons compris) et les variantes d'essai. Depot illisible : rien,
 *  le jeu garde ses modeles achetes. */
export async function loadAtelierModels(): Promise<void> {
  // Console de controle (lecture seule), comme arrowInspection : modeles charges, niveau, empreintes en scene, et
  // sommets de la geometrie en scene d'un modele dans une boite de son repere (une piece est-elle au bon endroit ?).
  (window as unknown as { arrowBatiments: object }).arrowBatiments = { etat: () => atelierState(), sommetsDans: verticesInBox, couleursDans: colorsInBox, plans: () => atelierBuildingPlans() };
  try {
    const index = await fetchRepositoryIndex();
    for (const id of index.jeu) gameIds.add(id);
    for (const model of await fetchRepositoryModels(active ? index.modeles : index.jeu)) models.set(model.id, model);
  } catch (error) {
    console.warn(`[batiments] modeles d'atelier indisponibles : ${(error as Error).message}`);
  }
  if (trial) {
    for (const [id, model] of Object.entries(readTrialModels())) {
      models.set(id, model);
      trialIds.add(id);
    }
  }
}

/** Modele du TYPE de batiment `buildingId` (townhall, house, tavern, ballista), ou null (modele achete). Ordre : la
 *  variante d'essai de l'atelier, puis le modele valide (`jeu`), puis un brouillon (apercu seulement : le jeu ordinaire
 *  ne charge que les modeles valides). */
export function atelierModelOf(buildingId: string): BuildingModel | null {
  let valid: BuildingModel | null = null;
  let draft: BuildingModel | null = null;
  for (const model of models.values()) {
    if (model.batiment !== buildingId) continue;
    if (trialIds.has(model.id)) return model;
    if (gameIds.has(model.id)) valid ??= model;
    else draft ??= model;
  }
  return valid ?? draft;
}

/** Faction du proprietaire d'un batiment d'apres la cle de son modele achete (`blue_townhall` : Bleu, `red_` : Rouge,
 *  `neutral_` : Neutre...) ; a defaut, le joueur local. Couleur des toiles de faction en jeu. */
export function atelierFactionOfKey(modelKey: string | undefined): FactionColor {
  const prefix = modelKey?.split('_')[0];
  if (prefix === 'neutral') return 'neutral';
  return (PLAYER_COLORS as readonly string[]).includes(prefix ?? '') ? (prefix as FactionColor) : LOCAL_PLAYER_COLOR;
}

/** Plans au sol des modeles a collisions (config/buildingPlans.ts), par type de batiment, du modele que le jeu montre
 *  pour ce type (atelierModelOf) ; undefined sans aucun. Lu par main.ts avant la generation du monde (chemins, emprise
 *  reelle, murs, depot, sortie). */
export function atelierBuildingPlans(): BuildingPlans | undefined {
  const out: Record<string, NonNullable<ReturnType<typeof buildingPlanOf>>> = {};
  for (const model of models.values()) {
    if (!model.batiment || out[model.batiment]) continue;
    const shown = atelierModelOf(model.batiment);
    const plan = shown ? buildingPlanOf(shown) : null;
    if (plan) out[model.batiment] = plan;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

interface Instance {
  built: BuiltBuilding;
  modelId: string;
  /** Niveau visuel construit. */
  level: number;
}
const instances = new Set<Instance>();

/** Construit une instance du modele au niveau visuel courant, toiles de faction de la couleur `faction` (proprietaire)
 *  ; elle suivra les changements de niveau tant que sa racine reste dans une scene (les instances detachees sont
 *  oubliees au changement suivant). */
export function createAtelierInstance(model: BuildingModel, faction: FactionColor = LOCAL_PLAYER_COLOR): BuiltBuilding {
  // Menage : au-dela de 200 instances suivies, celles qui ne sont plus dans une scene (fantomes de pose, vignettes)
  // sont oubliees, pour ne pas les retenir toute une longue partie.
  if (instances.size > 200) for (const instance of [...instances]) if (!attached(instance.built.group)) instances.delete(instance);
  const shown = shownLevel(model);
  const built = buildBuildingModel(model, shown, { faction });
  instances.add({ built, modelId: model.id, level: shown });
  return built;
}

function attached(o: THREE.Object3D): boolean {
  let p: THREE.Object3D | null = o;
  while (p.parent) p = p.parent;
  return (p as THREE.Scene).isScene === true;
}

/** Niveau visuel montre par tous les batiments d'atelier (1 a BUILDING_LEVEL_MAX). */
export function atelierVisualLevel(): number {
  return level;
}

/** Niveau CHOISI (panneau de l'apercu) : tous les batiments d'atelier le montrent, rangs compris. */
export function setAtelierVisualLevel(next: number): void {
  const clamped = Math.min(BUILDING_LEVEL_MAX, Math.max(1, Math.round(next)));
  if (clamped === level && levelChosen) return;
  const changed = clamped !== level;
  level = clamped;
  levelChosen = true;
  refreshInstances();
  if (changed) for (const listener of levelListeners) listener(level);
}

/** Rang visuel du TYPE de batiment `buildingId` (niveau affiche, 1 a BUILDING_LEVEL_MAX) : ses instances en scene sont
 *  reconstruites, les suivantes naissent a ce niveau. Sans effet visible tant qu'un niveau est choisi (apercu). */
export function setAtelierRankLevel(buildingId: string, next: number): void {
  const clamped = Math.min(BUILDING_LEVEL_MAX, Math.max(1, Math.round(next)));
  if (rankLevels.get(buildingId) === clamped) return;
  rankLevels.set(buildingId, clamped);
  refreshInstances();
  // Pieces de mur d'atelier (2026-11-30, rang des murs) : elles suivent aussi le rang de leur type.
  for (const listener of levelListeners) listener(level);
}

/** Reconstruit les instances en scene dont le niveau montre a change ; oublie celles qui ont quitte la scene. */
function refreshInstances(): void {
  for (const instance of [...instances]) {
    if (!attached(instance.built.group)) { instances.delete(instance); continue; }
    const model = models.get(instance.modelId);
    if (!model) continue;
    const shown = shownLevel(model);
    if (shown === instance.level) continue;
    rebuildBuildingModel(instance.built, model, shown);
    instance.level = shown;
  }
}

/** Abonnes au changement de niveau visuel : pieces de mur d'atelier (render/wallModels.ts), qui ne sont pas des
 *  instances de batiment. */
const levelListeners = new Set<(level: number) => void>();
export function onAtelierLevelChange(listener: (level: number) => void): void {
  levelListeners.add(listener);
}
/** Desabonne `listener` (2026-12-01 : engins des Balistes construites, render/ballista.ts). */
export function offAtelierLevelChange(listener: (level: number) => void): void {
  levelListeners.delete(listener);
}

/** Controle (lecture seule) : nombre de sommets du corps EN SCENE du modele `modelId` (premiere instance trouvee) dans
 *  la boite [min, max] de son repere, a 0,0001 pres ; null si le modele n'a aucune instance en scene. La tourelle
 *  (autre repere) n'est pas comptee. */
function verticesInBox(modelId: string, min: readonly [number, number, number], max: readonly [number, number, number]): number | null {
  for (const instance of instances) {
    if (instance.modelId !== modelId || !instance.built.corps || !attached(instance.built.group)) continue;
    const p = instance.built.corps.geometry.getAttribute('position');
    const e = 1e-4;
    let n = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (x >= min[0] - e && x <= max[0] + e && y >= min[1] - e && y <= max[1] + e && z >= min[2] - e && z <= max[2] + e) n++;
    }
    return n;
  }
  return null;
}

/** Controle (lecture seule) : couleurs (sRGB 0-255) des sommets du corps EN SCENE du modele `modelId` dans la boite
 *  [min, max] de son repere : nombre, moyenne, part de tons gris (pierre, fer : ecart entre canaux sous 12 %) et de
 *  tons bleus (bleu nettement au-dessus du rouge et du vert). null si le modele n'a aucune instance en scene. */
function colorsInBox(modelId: string, min: readonly [number, number, number], max: readonly [number, number, number]): { sommets: number; rgb: [number, number, number]; gris: number; bleus: number } | null {
  const srgb = (v: number): number => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  for (const instance of instances) {
    if (instance.modelId !== modelId || !instance.built.corps || !attached(instance.built.group)) continue;
    const g = instance.built.corps.geometry;
    const p = g.getAttribute('position'), c = g.getAttribute('color');
    const e = 1e-4;
    let n = 0, grey = 0, blue = 0, sr = 0, sg = 0, sb = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (x < min[0] - e || x > max[0] + e || y < min[1] - e || y > max[1] + e || z < min[2] - e || z > max[2] + e) continue;
      const r = srgb(c.getX(i)), gg = srgb(c.getY(i)), b = srgb(c.getZ(i));
      n++;
      sr += r; sg += gg; sb += b;
      const hi = Math.max(r, gg, b), lo = Math.min(r, gg, b);
      if (hi > 0 && (hi - lo) / hi < 0.12) grey++;
      if (b > r * 1.6 && b > gg * 1.15) blue++;
    }
    return { sommets: n, rgb: n ? [Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)] : [0, 0, 0], gris: n ? +(grey / n).toFixed(3) : 0, bleus: n ? +(blue / n).toFixed(3) : 0 };
  }
  return null;
}

/** Etat pour l'apercu et les controles : modeles charges, variantes d'essai, instances en scene. */
export function atelierState(): { actif: boolean; niveau: number; niveauChoisi: boolean; rangs: Record<string, number>; niveauxEnScene: Record<string, number[]>; niveauxDefinis: number[]; modeles: { id: string; nom: string; batiment: string; pieces: number; essai: boolean; jeu: boolean }[]; instances: number; empreintes: Record<string, string[]> } {
  const defined = new Set<number>();
  for (const model of models.values()) for (const n of definedLevels(model)) defined.add(n);
  // Empreintes des geometries REELLEMENT en scene, par modele (controle : le camp montre-t-il le modele de l'atelier ?).
  const prints: Record<string, string[]> = {};
  // Niveaux montres par les instances en scene, par modele (controle du rang : N1, puis N2 apres l'achat).
  const shown: Record<string, number[]> = {};
  for (const instance of instances) {
    if (!attached(instance.built.group)) continue;
    const print = geometryFingerprint([instance.built.corps?.geometry, instance.built.tourelleMesh?.geometry]);
    const list = (prints[instance.modelId] ??= []);
    if (!list.includes(print)) list.push(print);
    (shown[instance.modelId] ??= []).push(instance.level);
  }
  return {
    actif: active,
    niveau: level,
    niveauChoisi: levelChosen,
    rangs: Object.fromEntries(rankLevels),
    niveauxEnScene: shown,
    empreintes: prints,
    niveauxDefinis: [...defined].sort((a, b) => a - b),
    modeles: [...models.values()].map((m) => ({ id: m.id, nom: m.nom, batiment: m.batiment, pieces: m.pieces.length, essai: trialIds.has(m.id), jeu: gameIds.has(m.id) })),
    instances: [...instances].filter((i) => attached(i.built.group)).length,
  };
}
