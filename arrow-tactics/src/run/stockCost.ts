import { RESOURCE_KINDS, type ResourceKind } from '../config/resourceNodes';
import { getUnit } from '../data/units';
import { roundGold, type RunState } from './runState';

/**
 * Couts a plusieurs ressources (2026-11-22, G64, demande d'Antoine) : nourriture, bois, pierre et or de la
 * ville. SOURCE UNIQUE de la lecture d'un cout d'unite (UnitDef.recruitCost), de la verification, du
 * paiement en UNE operation (rien n'est preleve si une ressource manque), du remboursement et des messages
 * de manque : l'interface (main.ts, run/entityInfo.ts) et les commandes (run/productionOrders.ts) lisent
 * les memes fonctions. Pur de tout DOM.
 */
export type StockResource = ResourceKind | 'gold';

/** Ordre d'affichage : nourriture, bois, pierre, or (Age of Empires : la nourriture d'abord). */
export const STOCK_RESOURCES: readonly StockResource[] = ['food', 'wood', 'stone', 'gold'];

export interface StockCost {
  food: number;
  wood: number;
  stone: number;
  gold: number;
}

export const ZERO_COST: Readonly<StockCost> = { food: 0, wood: 0, stone: 0, gold: 0 };

/** Cout complet a partir d'un cout partiel (absent = 0). */
export function stockCost(partial: Partial<StockCost> = {}): StockCost {
  return { food: partial.food ?? 0, wood: partial.wood ?? 0, stone: partial.stone ?? 0, gold: partial.gold ?? 0 };
}

/** Cout de recrutement de l'unite `unitId` (UnitDef.recruitCost ; absent : rien). */
export function unitRecruitCost(unitId: string): StockCost {
  return stockCost(getUnit(unitId).recruitCost);
}

/** Quantite en stock de `r`. */
export function stockOf(run: Pick<RunState, 'gold' | 'resources'>, r: StockResource): number {
  return r === 'gold' ? run.gold : run.resources[r] ?? 0;
}

/** Ressources qui manquent pour payer `cost` (vide : payable), dans l'ordre d'affichage. */
export function missingResources(run: Pick<RunState, 'gold' | 'resources'>, cost: StockCost): StockResource[] {
  return STOCK_RESOURCES.filter((r) => cost[r] > 0 && stockOf(run, r) < cost[r] - 1e-9);
}

export function canAffordCost(run: Pick<RunState, 'gold' | 'resources'>, cost: StockCost): boolean {
  return missingResources(run, cost).length === 0;
}

/** Paie `cost` en une seule operation : rien n'est preleve si une ressource manque. Vrai si paye. */
export function payCost(run: Pick<RunState, 'gold' | 'resources'>, cost: StockCost): boolean {
  if (!canAffordCost(run, cost)) return false;
  run.gold = Math.max(0, roundGold(run.gold - cost.gold));
  for (const r of RESOURCE_KINDS) run.resources[r] = Math.max(0, (run.resources[r] ?? 0) - cost[r]);
  return true;
}

/** Rend `cost` au stock. */
export function refundCost(run: Pick<RunState, 'gold' | 'resources'>, cost: StockCost): void {
  run.gold = roundGold(run.gold + cost.gold);
  for (const r of RESOURCE_KINDS) run.resources[r] = (run.resources[r] ?? 0) + cost[r];
}

/** Noms des ressources dans un cout (« 50 nourriture, 30 or »). */
const UNIT_WORDS: Readonly<Record<StockResource, string>> = { food: 'nourriture', wood: 'bois', stone: 'pierre', gold: 'or' };
/** Noms en debut de phrase (« Nourriture insuffisante »). */
export const STOCK_LABELS: Readonly<Record<StockResource, string>> = { food: 'Nourriture', wood: 'Bois', stone: 'Pierre', gold: 'Or' };
const FEMININE: ReadonlySet<StockResource> = new Set(['food', 'stone']);

function formatAmount(n: number): string {
  return Number.isInteger(n) ? String(n) : String(n).replace('.', ',');
}

/** « 80 nourriture, 30 or » (ressources a 0 omises) ; « gratuit » sans rien. */
export function formatCost(cost: StockCost): string {
  const parts = STOCK_RESOURCES.filter((r) => cost[r] > 0).map((r) => `${formatAmount(cost[r])} ${UNIT_WORDS[r]}`);
  return parts.length > 0 ? parts.join(', ') : 'gratuit';
}

/** Message de manque : « Nourriture insuffisante », « Nourriture et or insuffisants » ; '' sans manque. */
export function formatMissing(missing: readonly StockResource[]): string {
  if (missing.length === 0) return '';
  const names = missing.map((r, i) => (i === 0 ? STOCK_LABELS[r] : UNIT_WORDS[r]));
  const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`;
  const adjective = missing.length > 1 ? 'insuffisants' : FEMININE.has(missing[0]!) ? 'insuffisante' : 'insuffisant';
  return `${list} ${adjective}`;
}

/** Message de manque avec les quantites qui manquent : « Nourriture insuffisante (manque 20) ». */
export function formatMissingFor(run: Pick<RunState, 'gold' | 'resources'>, cost: StockCost): string {
  const missing = missingResources(run, cost);
  if (missing.length === 0) return '';
  const gaps = missing.map((r) => `${formatAmount(Math.ceil((cost[r] - stockOf(run, r)) * 10) / 10)} ${UNIT_WORDS[r]}`);
  return `${formatMissing(missing)} (manque ${gaps.join(', ')})`;
}
