import type { MapDef } from '../config/mapDef';
import { generateSurvivalMap, SURVIVAL_GEN_STEPS, type SurvivalGenStep, type SurvivalRichness } from '../config/maps/proceduralSurvival';
import { expandStartingBase } from '../config/startingBase';
import { expandMapCamps } from '../data/campLayout';
import { withVillagePaths } from '../data/villagePaths';

/** Monde de la Survie procedurale pour une graine, un multiplicateur de surface et des paliers de richesse,
 *  tel que la partie le joue (et l'apercu de l'editeur le montre, 2026-11-18). Camps semantiques
 *  (2026-11-03) : leur decor et leurs barils sont derives ici, une fois, pour le monde et le plateau ;
 *  enceinte et gisements garantis du camp de depart (config/startingBase.ts) aussi. `onStep` : etapes de
 *  la generation (chargement visible), sans effet sur la carte. Chemins du village (2026-11-23,
 *  data/villagePaths.ts) : surfaces de terre battue derivees du camp de depart, apres tout le reste. */
export function survivalWorldMap(seed: number, area: number, richness: SurvivalRichness, onStep?: (step: SurvivalGenStep) => void): MapDef {
  return withVillagePaths(expandStartingBase(expandMapCamps(generateSurvivalMap(seed, { area, ...richness, ...(onStep ? { onStep } : {}) }))));
}

/** Part de chaque etape dans le temps de generation (mesure du 2026-11-18, ×20, graines 12345, 117, 1 et 26,
 *  Node ; meme repartition a ×1) : la barre de chargement avance de la part des etapes terminees. */
const STEP_WEIGHTS: Record<SurvivalGenStep, number> = {
  shape: 3, relief: 16, water: 4, forests: 3.5, paths: 18.5, camps: 18, deposits: 1, trees: 2, shapeForests: 36, piles: 0.5, finish: 1,
};
/** Intitules courts des etapes (ecran de chargement). */
export const SURVIVAL_GEN_LABELS: Record<SurvivalGenStep, string> = {
  shape: 'forme du monde', relief: 'relief', water: 'lacs et rivières', forests: 'forêts', paths: 'couloirs', camps: 'camps neutres',
  deposits: 'gisements', trees: 'arbres', shapeForests: 'mise en forme des forêts', piles: 'buissons de baies', finish: 'camp de départ',
};
/** Part de la generation deja faite au debut de l'etape `step` (0 a 1). */
export function survivalGenFractionAt(step: SurvivalGenStep): number {
  let before = 0, total = 0;
  for (const s of SURVIVAL_GEN_STEPS) {
    if (s === step) before = total;
    total += STEP_WEIGHTS[s];
  }
  return before / total;
}

/** Progression de la generation : part faite (0 a 1) et etape en cours. */
export type SurvivalGenProgress = (fraction: number, step: SurvivalGenStep) => void;

type WorkerReply = { type: 'step'; step: SurvivalGenStep } | { type: 'done'; map: MapDef } | { type: 'error'; message: string };

/**
 * Genere le monde HORS du fil principal (2026-11-18, chargement visible) : un Worker fait le meme calcul
 * (survivalWorldMap, meme carte, meme graine = meme monde) et signale chaque etape, pendant que la page
 * reste libre d'afficher et d'animer l'ecran de chargement. Repli sur le fil principal (meme carte, une
 * image rendue avant le calcul) si le navigateur refuse le Worker ; une erreur du generateur lui-meme est
 * renvoyee telle quelle.
 */
export function generateSurvivalWorld(seed: number, area: number, richness: SurvivalRichness, onProgress: SurvivalGenProgress): Promise<MapDef> {
  let worker: Worker;
  try {
    worker = new Worker(new URL('./survivalWorld.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return generateOnMainThread(seed, area, richness, onProgress);
  }
  return new Promise<MapDef>((resolve, reject) => {
    let started = false;
    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      const reply = event.data;
      started = true;
      if (reply.type === 'step') onProgress(survivalGenFractionAt(reply.step), reply.step);
      else {
        worker.terminate();
        if (reply.type === 'done') resolve(reply.map);
        else reject(new Error(reply.message));
      }
    };
    worker.onerror = (event) => {
      worker.terminate();
      // Worker introuvable ou refuse avant tout travail : meme calcul sur le fil principal.
      if (!started) {
        event.preventDefault();
        generateOnMainThread(seed, area, richness, onProgress).then(resolve, reject);
      } else reject(new Error(event.message || 'génération interrompue'));
    };
    worker.postMessage({ seed, area, richness });
  });
}

async function generateOnMainThread(seed: number, area: number, richness: SurvivalRichness, onProgress: SurvivalGenProgress): Promise<MapDef> {
  onProgress(0, 'shape');
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  return survivalWorldMap(seed, area, richness, (step) => onProgress(survivalGenFractionAt(step), step));
}
