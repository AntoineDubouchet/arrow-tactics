import * as THREE from 'three';
import { sidePalette } from '../config/factions';
import type { Team } from '../sim/entity';
import { surfaceY } from './terrainSurface';
import { circleShape, createRingMesh, RING_LIFT, RING_TONE_COLORS, ringGeometry, ringMaterial, type RingRole, type RingTone } from './groundRing';

export { SELECTION_PULSE_MS, selectionPulseScale } from './groundRing';

/**
 * Anneau d'UNE UNITE, identique dans l'editeur, la preparation et la bataille : selection, inspection, survol.
 * Depuis le 2026-11-23, il reprend le STYLE COMMUN des anneaux au sol (render/groundRing.ts : contour fin,
 * halo, reperes, tons) ; ce fichier n'en garde que ce qui est propre a une unite : taille tiree de son rayon,
 * pose sous ses pieds a sa position RENDUE, inclinaison sur une pente, ton de son camp (allie bleu cyan,
 * adverse orange rouge).
 *
 * Le retour d'ordre d'attaque (render/attackOrderFeedback.ts) et la cible d'un sort
 * (render/spellTargetFeedback.ts) en reprennent la geometrie et le placement (createAnimatedUnitRing,
 * placeUnitRing). Batiments, ressources et tas : render/groundRing.ts (StaticRings).
 */

/** Couleur de chaque camp : palette de son allegeance (config/factions.ts : joueur Bleu, cote adverse Neutre
 *  brun). Barres de vie, zones, textes : inchangee. Les ANNEAUX au sol prennent le ton de unitRingTone. */
const TEAM_COLORS: Record<Team, number> = {
  player: sidePalette('player').primary,
  enemy: sidePalette('enemy').primary,
};

export function teamColor(team: Team): number {
  return TEAM_COLORS[team];
}

/** Ton de l'anneau d'une unite ou d'un batiment de ce camp. */
export function unitRingTone(team: Team): RingTone {
  return team === 'player' ? 'ally' : 'enemy';
}

export function unitRingColor(team: Team): number {
  return RING_TONE_COLORS[unitRingTone(team)];
}

/** Taille de l'anneau par rapport au rayon de l'unite : un peu en dessous de l'empreinte reelle, pour que les
 *  anneaux d'un groupe dense (une unite par case) restent distincts au lieu de former un amas. Seule source de
 *  la taille d'un anneau d'unite, quel que soit le camp. Anciennes valeurs : 1,4, 0,9 puis 0,85. */
const RING_RADIUS_FACTOR = 0.765;
/** Part du biais de profondeur des reperes (render/fogOfWar.ts, OVERLAY_DEPTH_BIAS) pour un anneau d'unite :
 *  0,001 unite monde. L'arc avant de l'anneau passe sous les pieds de l'unite, a quelques millimetres de
 *  profondeur seulement : avec le biais entier (0,01) les pieds ne le masquaient plus et l'anneau semblait
 *  peint devant les jambes (2026-11-08). */
const RING_DEPTH_BIAS_SCALE = 0.1;

const UP = new THREE.Vector3(0, 1, 0);
const normal = new THREE.Vector3();

function unitRingGeometry(unitRadius: number, role: RingRole): THREE.BufferGeometry {
  return ringGeometry(circleShape(Math.round(unitRadius * RING_RADIUS_FACTOR * 100) / 100), role);
}

function roleOf(ring: THREE.Mesh): RingRole {
  return (ring.userData['groundRing'] as RingRole | undefined) ?? 'selected';
}

/** Anneau d'unite a placer avec placeUnitSelectionRing ou a rattacher a un modele avec
 *  attachUnitSelectionRing. Materiau PARTAGE du ton du camp : ne jamais le modifier. `role` : `hover` pour
 *  l'anneau de survol (contour seul, plus leger). */
export function createUnitSelectionRing(team: Team, role: RingRole = 'selected'): THREE.Mesh {
  return createRingMesh(unitRingGeometry(0.5, role), ringMaterial(unitRingTone(team), role, RING_DEPTH_BIAS_SCALE), role, RING_DEPTH_BIAS_SCALE);
}

/** Anneau d'unite au materiau PROPRE (opacite et couleur animables sans toucher aux autres anneaux), sinon
 *  identique a createUnitSelectionRing, a placer avec placeUnitRing. */
export function createAnimatedUnitRing(team: Team): THREE.Mesh {
  return createRingMesh(unitRingGeometry(0.5, 'selected'), ringMaterial(unitRingTone(team), 'selected', RING_DEPTH_BIAS_SCALE).clone(), 'selected', RING_DEPTH_BIAS_SCALE);
}

/** Position, hauteur, taille et inclinaison d'un anneau d'unite pose dans la scene (coordonnees monde), sous
 *  une unite de rayon `unitRadius` au point (x, z) : seule regle, partagee par tous les anneaux d'unite.
 *  Echelle remise a 1 (l'appelant applique ensuite son eventuel pulse). Sur une pente, l'anneau s'incline
 *  avec le sol au lieu de s'y enfoncer d'un cote. */
export function placeUnitRing(ring: THREE.Mesh, x: number, z: number, unitRadius: number): void {
  const geometry = unitRingGeometry(unitRadius, roleOf(ring));
  if (ring.geometry !== geometry) ring.geometry = geometry;
  ring.position.set(x, RING_LIFT + surfaceY(x, z), z);
  ring.scale.setScalar(1);
  const r = Math.max(0.2, unitRadius * RING_RADIUS_FACTOR);
  const sx = (surfaceY(x + r, z) - surfaceY(x - r, z)) / (2 * r);
  const sz = (surfaceY(x, z + r) - surfaceY(x, z - r)) / (2 * r);
  if (Math.abs(sx) < 1e-4 && Math.abs(sz) < 1e-4) ring.quaternion.identity();
  else ring.quaternion.setFromUnitVectors(UP, normal.set(-sx, 1, -sz).normalize());
  ring.visible = true;
}

/** Place un anneau directement dans la scene (coordonnees monde), sous une unite du camp `team`. */
export function placeUnitSelectionRing(ring: THREE.Mesh, team: Team, x: number, z: number, unitRadius: number): void {
  ring.material = ringMaterial(unitRingTone(team), roleOf(ring), RING_DEPTH_BIAS_SCALE);
  placeUnitRing(ring, x, z, unitRadius);
}

/** Ajoute un anneau en ENFANT du modele d'une unite posee au sol (editeur). Les modeles sont mis a l'echelle a
 *  la racine (voir *_MODEL_SCALE dans render/*Rig.ts) : l'echelle du parent est compensee pour que l'anneau
 *  ait la meme taille monde qu'en bataille, quelle que soit l'unite. */
export function attachUnitSelectionRing(unitMesh: THREE.Object3D, team: Team, unitRadius: number): THREE.Mesh {
  const ring = createUnitSelectionRing(team);
  ring.geometry = unitRingGeometry(unitRadius, 'selected');
  const parentScale = unitMesh.scale.x || 1;
  ring.position.set(0, RING_LIFT / parentScale, 0);
  ring.scale.setScalar(1 / parentScale);
  unitMesh.add(ring);
  return ring;
}

/** Prechauffage des anneaux (2026-11-21, G63) : depuis que la partie commence sans Heros, aucune unite n'est
 *  selectionnee au lancement ; le premier anneau affiche en partie (selection, survol, ordre, cible d'un sort)
 *  compilait alors son programme de repere prioritaire en pleine partie (image longue, mesuree par
 *  tests/game/prechauffage-jeu.cjs). Depuis le 2026-11-23, tous les anneaux au sol partagent UN programme
 *  (render/groundRing.ts) : un anneau de selection et un anneau anime, VISIBLES au point (x, z) pendant les
 *  premieres images derriere l'ecran de chargement, le preparent dans les vraies passes de rendu. Renvoie la
 *  fonction qui les retire (materiaux gardes : le programme reste en cache). Rendu seulement. */
export function exposeRingsForShaderWarmup(scene: THREE.Scene, x: number, z: number): () => void {
  const rings = [createUnitSelectionRing('player'), createAnimatedUnitRing('enemy'), createUnitSelectionRing('player', 'hover')];
  for (const ring of rings) {
    placeUnitRing(ring, x, z, 0.5);
    scene.add(ring);
  }
  return () => {
    for (const ring of rings) scene.remove(ring);
  };
}
