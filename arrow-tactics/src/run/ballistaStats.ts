import { PLAYER_ARROW_COOLDOWN, PLAYER_ARROW_DAMAGE, PLAYER_ARROW_SPEED } from '../config/constants';
import { BALLISTA_UPGRADE } from '../data/ballistaUpgrade';
import { computePlayerBallistaUpgradeEffects } from './ballistaUpgradeEffects';
import type { PlayerProgression } from './runUpgrades';

/**
 * Statistiques EFFECTIVES du tir de la Baliste : SOURCE UNIQUE du tir reel, de la fiche d'entite et du HUD. TIR
 * BRUTAL (2026-12-01, decisions d'Antoine) : un carreau toutes les 5 s, 60 degats + 10 % par rang de la Baliste,
 * cible etourdie 0,5 s + 0,05 s par rang ; plus de talents de Baliste (« Tir rapide » et « Mitraillette » retires,
 * points rendus). Recalculees a chaque usage : le rang peut changer entre deux tirs.
 */

/** Recharge du carreau (secondes). */
export function effectivePlayerArrowCooldown(): number {
  return PLAYER_ARROW_COOLDOWN;
}

/** Vitesse du carreau (cases par seconde). */
export function effectivePlayerArrowSpeed(): number {
  return PLAYER_ARROW_SPEED;
}

/** Degats EFFECTIFS par carreau (echelle interne) : base + 10 % de la base par rang. */
export function effectivePlayerArrowDamage(progress: PlayerProgression): number {
  return PLAYER_ARROW_DAMAGE + computePlayerBallistaUpgradeEffects(progress.upgrades).damageBonusInternal;
}

/** Etourdissement de la cible touchee (secondes) : 0,5 au N1, + 0,05 par rang (0,95 au N10). */
export function effectivePlayerArrowStun(progress: PlayerProgression): number {
  const level = computePlayerBallistaUpgradeEffects(progress.upgrades).level;
  return Math.round((BALLISTA_UPGRADE.stunSecondsBase + BALLISTA_UPGRADE.stunSecondsPerLevel * level) * 1000) / 1000;
}

/** Etat de tir de la Baliste pendant la bataille, calcule par main.ts
 *  (currentBallistaStatus) et lu par le HUD de la Baliste et la fiche
 *  d'entite. `reloading` : temps de recharge restant et duree totale de la
 *  recharge en cours (secondes de simulation), pour le texte et la barre.
 *  `inFlight` : recharge terminee mais volee precedente encore en vol, ce qui
 *  bloque aussi le tir (voir sim/playerArrow.ts). */
export type BallistaStatus =
  | { kind: 'ready' }
  | { kind: 'reloading'; cooldownSeconds: number; totalSeconds: number }
  | { kind: 'inFlight' }
  | { kind: 'destroyed' };

/** Mode de tir de la Baliste pendant la bataille : `auto` (vise seule
 *  l'unite ennemie la plus proche, tir anticipe, voir sim/ballistaAuto.ts)
 *  ou `manual` (tir sur Q vers le curseur). Toujours `auto` au debut d'une
 *  bataille ; choisi par le joueur depuis la fiche de la Baliste. */
export type BallistaFireMode = 'auto' | 'manual';

/** Libelles des etats sans duree, partages par le HUD et la fiche. */
export const BALLISTA_STATUS_LABELS: Record<Exclude<BallistaStatus['kind'], 'reloading'>, string> = {
  ready: 'PRÊTE',
  inFlight: 'EN VOL',
  destroyed: 'DÉTRUITE',
};

/** Recharge restante affichee : arrondie au dixieme superieur, jamais
 *  "0.0 s" tant que la recharge n'est pas terminee. */
export function formatBallistaCooldownSeconds(cooldownSeconds: number): string {
  return `${Math.max(0.1, Math.ceil(cooldownSeconds * 10) / 10).toFixed(1)} s`;
}
