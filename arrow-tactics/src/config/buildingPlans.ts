import { makeOrientedBox, type OrientedBox } from '../core/orientedBox';

/**
 * PLAN AU SOL D'UN BATIMENT A COUR (2026-11-28, G85, demande d'Antoine : forum de l'Hotel de ville des batiments
 * d'atelier, `batiments=atelier`). Ce qu'un modele a collisions (data/buildingModels.ts, version 3) dit au JEU en plus
 * de son dessin : emprise de pose, ancre d'entree, rectangles de collision, point de depot de la recolte et apparition
 * des unites produites. Repere du batiment : origine au centre de l'emprise, entree vers +Z, en cases.
 *
 * Le plan est tire du modele charge sur le fil principal (render/buildingAtelier.ts, buildingPlanOf), puis voyage
 * avec la generation du monde (SurvivalRichness.plans -> MapDef.startingBase.plans, jusqu'au Worker, ou l'adresse est
 * vide : KI-118). Les chemins du village (data/villagePaths.ts), la simulation (emprise, murs, depot et sortie resolus
 * par main.ts) et le rendu lisent ainsi le MEME plan. Module pur (aucun acces a la page), sans dependance a data/.
 */
export interface PlanRect {
  x: number;
  z: number;
  largeur: number;
  profondeur: number;
}

export interface PlanPoint {
  x: number;
  z: number;
}

export interface BuildingPlan {
  /** Emprise de pose (cases) : celle du modele. */
  largeur: number;
  profondeur: number;
  /** Ancre d'entree du modele : seuil et angle de sortie (degres, 0 = vers +Z). */
  entree: { x: number; z: number; angle: number };
  /** Rectangles de collision : seuls ils arretent les corps, les trajets et les tirs. */
  murs: PlanRect[];
  /** Point de depot de la recolte (dans la cour). */
  depot: PlanPoint;
  /** Apparition des unites produites (dans la cour) ; elles sortent ensuite par l'entree. */
  recrues: PlanPoint;
}

/** Plans par batiment du jeu (`townhall`...). */
export type BuildingPlans = Readonly<Record<string, BuildingPlan>>;

/** Batiment pose : centre (monde) et rotation Three.js. */
export interface PlanPlacement {
  x: number;
  z: number;
  rotationY: number;
}

/** Ecart (cases) entre le bord avant de l'emprise et le point ou une recrue sortie s'arrete. PROVISOIRE. */
export const PLAN_EXIT_BEYOND = 1.1;
/** Parvis des chemins devant l'entree : profondeur et demi-largeur (cases). PROVISOIRE. */
export const PLAN_PARVIS_DEPTH = 1.6;
export const PLAN_PARVIS_HALF_WIDTH = 2.1;

const DEG = Math.PI / 180;

/** Point (lx, lz) du repere du batiment, en monde (convention core/orientedBox.ts). */
export function planToWorld(at: PlanPlacement, lx: number, lz: number): PlanPoint {
  const c = Math.cos(at.rotationY), s = Math.sin(at.rotationY);
  return { x: at.x + lx * c + lz * s, z: at.z - lx * s + lz * c };
}

/** Direction de sortie de l'entree (vecteur unitaire, monde). */
export function planExitDirection(at: PlanPlacement, plan: BuildingPlan): PlanPoint {
  const a = at.rotationY + plan.entree.angle * DEG;
  return { x: Math.sin(a), z: Math.cos(a) };
}

/** Rectangle oriente (monde) d'un rectangle du plan. */
export function planRectBox(at: PlanPlacement, r: PlanRect): OrientedBox {
  const c = planToWorld(at, r.x, r.z);
  return makeOrientedBox(c.x, c.z, r.largeur, r.profondeur, at.rotationY);
}

/** Emprise de pose (monde). */
export function planFootprintBox(at: PlanPlacement, plan: BuildingPlan): OrientedBox {
  return makeOrientedBox(at.x, at.z, plan.largeur, plan.profondeur, at.rotationY);
}

/** Distance (cases) du seuil au bord de l'emprise, le long de la sortie (repere du batiment). */
export function planEntranceDepth(plan: BuildingPlan): number {
  const a = plan.entree.angle * DEG;
  const dx = Math.sin(a), dz = Math.cos(a);
  const tx = Math.abs(dx) > 1e-6 ? (Math.sign(dx) * plan.largeur / 2 - plan.entree.x) / dx : Infinity;
  const tz = Math.abs(dz) > 1e-6 ? (Math.sign(dz) * plan.profondeur / 2 - plan.entree.z) / dz : Infinity;
  return Math.max(0, Math.min(tx, tz));
}

/** Seuil de l'entree (monde). */
export function planEntrance(at: PlanPlacement, plan: BuildingPlan): PlanPoint {
  return planToWorld(at, plan.entree.x, plan.entree.z);
}

/** Point de sortie d'une recrue (monde) : devant l'entree, PLAN_EXIT_BEYOND au-dela de l'emprise, dans le meme couloir
 *  que son apparition (decalage lateral de `recrues` par rapport au seuil) : elle sort tout droit par la facade. */
export function planExitPoint(at: PlanPlacement, plan: BuildingPlan): PlanPoint {
  const a = plan.entree.angle * DEG;
  const dx = Math.sin(a), dz = Math.cos(a);
  // Decalage lateral (perpendiculaire a la sortie) de l'apparition, mesure depuis le seuil.
  const lateral = (plan.recrues.x - plan.entree.x) * dz - (plan.recrues.z - plan.entree.z) * dx;
  const d = planEntranceDepth(plan) + PLAN_EXIT_BEYOND;
  return planToWorld(at, plan.entree.x + dx * d + dz * lateral, plan.entree.z + dz * d - dx * lateral);
}

/** Parvis devant l'entree (monde) : centre, demi-cotes et rotation, juste au-dela du bord avant de l'emprise. Raccord
 *  des chemins du village (data/villagePaths.ts). */
export function planParvis(at: PlanPlacement, plan: BuildingPlan): { x: number; z: number; halfW: number; halfD: number; rotationY: number } {
  const a = plan.entree.angle * DEG;
  const d = planEntranceDepth(plan) + PLAN_PARVIS_DEPTH / 2;
  const c = planToWorld(at, plan.entree.x + Math.sin(a) * d, plan.entree.z + Math.cos(a) * d);
  return { x: c.x, z: c.z, halfW: PLAN_PARVIS_HALF_WIDTH, halfD: PLAN_PARVIS_DEPTH / 2, rotationY: at.rotationY + a };
}
