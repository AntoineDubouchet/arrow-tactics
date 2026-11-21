import * as THREE from 'three';
import type { Team } from '../sim/entity';
import { teamColor } from './unitSelectionRing';
import { surfaceY } from './terrainSurface';
import { GAMEPLAY_OVERLAY_LAYER, makeOverlayDepthAware } from './fogOfWar';

/**
 * Retour visuel d'un ordre de deplacement accepte en bataille, a la couleur
 * du camp qui l'a donne (l'attaque a son propre retour, voir
 * render/attackOrderFeedback.ts) :
 *  - une pulsation au point vise : anneau fin qui s'agrandit en s'estompant ;
 *  - pour un groupe, une petite pastille pleine sous chaque destination
 *    reellement attribuee. Pleine plutot qu'un anneau, pour ne jamais se
 *    confondre avec l'anneau de selection d'une unite.
 *
 * Purement cosmetique, declenche depuis les resultats de commande de la
 * simulation (World.commandResults) : jamais lu depuis le rendu de l'etat.
 * Marqueurs en reserve, reutilises et masques, jamais recrees a chaque
 * ordre ; chacun a son propre materiau (opacite animee independamment),
 * cree une seule fois quand la reserve grandit.
 *
 * Brouillard de guerre (2026-11-20, retour d'Antoine) : les marqueurs sont des
 * reperes prioritaires (GAMEPLAY_OVERLAY_LAYER, render/fogOfWar.ts), dessines
 * APRES l'assombrissement : visibles en zone visible, exploree (grise) et
 * inexploree (noire), ancres au monde. Ils ne montrent que l'ordre du joueur :
 * les pastilles sont une grille autour du point clique (sim/orders.ts,
 * assignGroupDestinations : aucun obstacle ni unite consulte). Pour ne rien
 * trahir du terrain inexplore, un marqueur pose sur une case jamais exploree
 * n'est ni masque par la scene (aucun test de profondeur : un relief cache ne
 * le decoupe pas) ni pose a la hauteur de son propre sol : les pastilles y
 * prennent celle du point clique (sous le curseur). Ailleurs (terrain connu),
 * test de profondeur des reperes et hauteur du sol, comme avant.
 */

const PULSE_DURATION = 0.45;
const PULSE_START_RADIUS = 0.25;
const PULSE_END_RADIUS = 0.9;
const PULSE_START_OPACITY = 0.9;
const PULSE_HEIGHT = 0.035;

const DOT_DURATION = 0.6;
/** Apparition tres courte de la pastille (echelle 0,6 -> 1). */
const DOT_POP_DURATION = 0.08;
const DOT_RADIUS = 0.16;
const DOT_START_OPACITY = 0.6;
const DOT_HEIGHT = 0.03;

/** Geometries de rayon 1, partagees et mises a l'echelle. */
const pulseGeometry = new THREE.RingGeometry(0.86, 1, 40);
pulseGeometry.rotateX(-Math.PI / 2);
const dotGeometry = new THREE.CircleGeometry(1, 20);
dotGeometry.rotateX(-Math.PI / 2);

interface Marker {
  mesh: THREE.Mesh;
  /** Materiau en service (l'un des deux ci-dessous), anime par updatePulse / updateDot. */
  material: THREE.MeshBasicMaterial;
  /** Terrain connu : test de profondeur des reperes (masque derriere un mur, une falaise). */
  masked: THREE.MeshBasicMaterial;
  /** Case inexploree : aucun test de profondeur (le relief cache ne decoupe rien). */
  unmasked: THREE.MeshBasicMaterial;
  elapsed: number;
  active: boolean;
}

function buildMarker(geometry: THREE.BufferGeometry, group: THREE.Group): Marker {
  const masked = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  makeOverlayDepthAware(masked);
  const unmasked = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, masked);
  mesh.layers.set(GAMEPLAY_OVERLAY_LAYER);
  mesh.raycast = () => {};
  mesh.visible = false;
  group.add(mesh);
  return { mesh, material: masked, masked, unmasked, elapsed: 0, active: false };
}

/** `y` : hauteur absolue ; `known` : terrain connu sous le marqueur (voir l'en-tete). */
function start(marker: Marker, x: number, y: number, z: number, color: number, known: boolean): void {
  marker.material = known ? marker.masked : marker.unmasked;
  marker.mesh.material = marker.material;
  marker.material.color.setHex(color);
  marker.mesh.position.set(x, y, z);
  marker.elapsed = 0;
  marker.active = true;
  marker.mesh.visible = true;
}

function stop(marker: Marker): void {
  marker.active = false;
  marker.mesh.visible = false;
}

export class MoveOrderFeedback {
  /** A ajouter a la scene par l'appelant. */
  readonly group = new THREE.Group();
  private readonly pulses: Marker[] = [];
  private readonly dots: Marker[] = [];

  /** Ordre de deplacement accepte : pulsation au point vise (`x`, `z`) et,
   *  pour un groupe (2 destinations ou plus), une pastille par destination.
   *  Les pastilles de l'ordre precedent, devenues obsoletes, sont remplacees
   *  aussitot ; ses pulsations finissent leur courte animation.
   *  `explored` : brouillard actif, vrai si la case a deja ete exploree ;
   *  null sans brouillard (tout est connu). */
  spawn(x: number, z: number, destinations: readonly { x: number; z: number }[], team: Team, explored: ((x: number, z: number) => boolean) | null = null): void {
    const color = teamColor(team);
    const clickY = surfaceY(x, z);
    const known = (px: number, pz: number): boolean => explored === null || explored(px, pz);
    const pulse = this.pulses.find((p) => !p.active) ?? this.addMarker(this.pulses, pulseGeometry);
    start(pulse, x, clickY + PULSE_HEIGHT, z, color, known(x, z));
    this.updatePulse(pulse);

    for (const dot of this.dots) stop(dot);
    if (destinations.length < 2) return;
    destinations.forEach((d, i) => {
      const dot = this.dots[i] ?? this.addMarker(this.dots, dotGeometry);
      const k = known(d.x, d.z);
      start(dot, d.x, (k ? surfaceY(d.x, d.z) : clickY) + DOT_HEIGHT, d.z, color, k);
      this.updateDot(dot);
    });
  }

  /** A appeler chaque frame, en temps reel (comme les autres VFX). */
  sync(dt: number): void {
    for (const pulse of this.pulses) {
      if (!pulse.active) continue;
      pulse.elapsed += dt;
      if (pulse.elapsed >= PULSE_DURATION) stop(pulse);
      else this.updatePulse(pulse);
    }
    for (const dot of this.dots) {
      if (!dot.active) continue;
      dot.elapsed += dt;
      if (dot.elapsed >= DOT_DURATION) stop(dot);
      else this.updateDot(dot);
    }
  }

  /** Masque tout (fin de bataille, changement de phase) : aucun marqueur ne
   *  survit a une transition. */
  clear(): void {
    for (const pulse of this.pulses) stop(pulse);
    for (const dot of this.dots) stop(dot);
  }

  private addMarker(pool: Marker[], geometry: THREE.BufferGeometry): Marker {
    const marker = buildMarker(geometry, this.group);
    pool.push(marker);
    return marker;
  }

  private updatePulse(pulse: Marker): void {
    const t = pulse.elapsed / PULSE_DURATION;
    const ease = 1 - (1 - t) * (1 - t);
    pulse.mesh.scale.setScalar(PULSE_START_RADIUS + (PULSE_END_RADIUS - PULSE_START_RADIUS) * ease);
    pulse.material.opacity = PULSE_START_OPACITY * (1 - t);
  }

  private updateDot(dot: Marker): void {
    const pop = Math.min(1, dot.elapsed / DOT_POP_DURATION);
    dot.mesh.scale.setScalar(DOT_RADIUS * (0.6 + 0.4 * pop));
    const fadeT = dot.elapsed / DOT_DURATION;
    dot.material.opacity = DOT_START_OPACITY * (1 - fadeT * fadeT);
  }
}
