// Worker de generation du monde de la Survie (2026-11-18, chargement visible) : meme calcul que
// survivalWorldMap sur le fil principal, etapes signalees au fur et a mesure (run/survivalWorld.ts).
import type { SurvivalRichness } from '../config/maps/proceduralSurvival';
import { survivalWorldMap } from './survivalWorld';

self.onmessage = (event: MessageEvent<{ seed: number; area: number; richness: SurvivalRichness }>) => {
  const { seed, area, richness } = event.data;
  try {
    const map = survivalWorldMap(seed, area, richness, (step) => self.postMessage({ type: 'step', step }));
    self.postMessage({ type: 'done', map });
  } catch (error) {
    self.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
