import * as THREE from 'three';
import type { Team } from '../sim/entity';
import { circleShape, ownRingMaterial, ringGeometry, RING_TONE_COLORS } from './groundRing';
import { surfaceY } from './terrainSurface';
import { GAMEPLAY_OVERLAY_LAYER, makeOverlayDepthAware } from './fogOfWar';

/**
 * Retour visuel d'un ordre de deplacement accepte en bataille (l'attaque a son propre retour, voir
 * render/attackOrderFeedback.ts). Dessin HARMONISE avec les anneaux au sol (2026-11-23, demande d'Antoine ;
 * render/groundRing.ts) : meme contour fin, meme halo interieur discret, memes quatre reperes cardinaux, au ton de
 * la relation (allie bleu cyan, adverse orange rouge) :
 *  - au point vise, un anneau qui CONVERGE (il se resserre de 1,5 fois sa taille a sa taille finale en ~0,15 s,
 *    reste un instant, puis s'estompe : ~0,6 s en tout). Il confirme l'ordre et ne se confond pas avec une
 *    selection, qui reste fixe et ne disparait pas ;
 *  - pour un groupe, une petite PASTILLE sous chaque destination reellement attribuee : disque leger cerne d'un fin
 *    liseré du meme ton (pleine, jamais un anneau : elle ne ressemble pas a l'anneau de selection d'une unite).
 *
 * Purement cosmetique, declenche depuis les resultats de commande de la simulation (World.commandResults) : jamais
 * lu depuis le rendu de l'etat, aucune destination ni aucun deplacement modifie. Marqueurs en reserve, reutilises
 * et masques, jamais recrees a chaque ordre ; chacun a ses propres materiaux (opacite animee independamment), crees
 * une seule fois quand la reserve grandit.
 *
 * Brouillard de guerre (2026-11-20, retour d'Antoine ; inchange) : les marqueurs sont des reperes prioritaires
 * (GAMEPLAY_OVERLAY_LAYER, render/fogOfWar.ts), dessines APRES l'assombrissement : visibles en zone visible,
 * exploree (grise) et inexploree (noire), ancres au monde. Ils ne montrent que l'ordre du joueur : les pastilles
 * sont une grille autour du point clique (sim/orders.ts, assignGroupDestinations : aucun obstacle ni unite
 * consulte). Pour ne rien trahir du terrain inexplore, un marqueur pose sur une case jamais exploree n'est ni
 * masque par la scene (aucun test de profondeur : un relief cache ne le decoupe pas) ni pose a la hauteur de son
 * propre sol : les pastilles y prennent celle du point clique (sous le curseur). Ailleurs (terrain connu), test de
 * profondeur des reperes et hauteur du sol.
 */

/** Anneau du point vise : rayon final (unites monde), duree totale, convergence, apparition, debut du fondu. */
const PULSE_RADIUS = 0.46;
const PULSE_DURATION = 0.6;
const PULSE_START_SCALE = 1.5;
const PULSE_CONVERGE = 0.16;
const PULSE_FADE_IN = 0.05;
const PULSE_FADE_FROM = 0.3;
const PULSE_HEIGHT = 0.035;

/** Pastilles d'un groupe. */
const DOT_DURATION = 0.6;
/** Apparition tres courte de la pastille (echelle 0,6 -> 1). */
const DOT_POP_DURATION = 0.08;
const DOT_RADIUS = 0.17;
const DOT_START_OPACITY = 0.9;
const DOT_HEIGHT = 0.03;

/** Anneau partage (geometrie de rayon PULSE_RADIUS, celle des anneaux de selection). */
const pulseGeometry = ringGeometry(circleShape(PULSE_RADIUS), 'selected');

/** Pastille de rayon 1 : coeur leger, liseré net vers le bord, bord exterieur adouci (alpha par sommet). */
const dotGeometry = ((): THREE.BufferGeometry => {
  const segments = 28;
  // Rayons et alphas des cercles concentriques, du centre vers le bord.
  const rings: [number, number][] = [[0, 0.62], [0.6, 0.55], [0.72, 1], [0.9, 1], [1, 0]];
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  positions.push(0, 0, 0);
  colors.push(1, 1, 1, rings[0]![1]);
  for (let r = 1; r < rings.length; r++) {
    const [radius, alpha] = rings[r]!;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      positions.push(Math.cos(a) * radius, 0, Math.sin(a) * radius);
      colors.push(1, 1, 1, alpha);
    }
  }
  const at = (r: number, i: number): number => 1 + (r - 1) * segments + (i % segments);
  for (let i = 0; i < segments; i++) indices.push(0, at(1, i + 1), at(1, i));
  for (let r = 1; r < rings.length - 1; r++) {
    for (let i = 0; i < segments; i++) {
      const a = at(r, i), b = at(r, i + 1), c = at(r + 1, i), d = at(r + 1, i + 1);
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
})();

/** Ton du marqueur : celui des anneaux (relation au joueur), pas la couleur saturee du camp. */
function toneOf(team: Team): number {
  return team === 'player' ? RING_TONE_COLORS.ally : RING_TONE_COLORS.enemy;
}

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

function buildMarker(geometry: THREE.BufferGeometry, group: THREE.Group, kind: 'pulse' | 'dot'): Marker {
  let masked: THREE.MeshBasicMaterial;
  let unmasked: THREE.MeshBasicMaterial;
  if (kind === 'pulse') {
    masked = ownRingMaterial(0xffffff, 'selected', true);
    unmasked = ownRingMaterial(0xffffff, 'selected', false);
  } else {
    masked = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    makeOverlayDepthAware(masked);
    unmasked = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  }
  const mesh = new THREE.Mesh(geometry, masked);
  mesh.layers.set(GAMEPLAY_OVERLAY_LAYER);
  mesh.raycast = () => {};
  mesh.visible = false;
  mesh.userData['moveOrderMarker'] = kind;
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

  /** Ordre de deplacement accepte : anneau au point vise (`x`, `z`) et, pour un groupe (2 destinations ou plus),
   *  une pastille par destination. Les pastilles de l'ordre precedent, devenues obsoletes, sont remplacees
   *  aussitot ; ses anneaux finissent leur courte animation. `explored` : brouillard actif, vrai si la case a deja
   *  ete exploree ; null sans brouillard (tout est connu). */
  spawn(x: number, z: number, destinations: readonly { x: number; z: number }[], team: Team, explored: ((x: number, z: number) => boolean) | null = null): void {
    const color = toneOf(team);
    const clickY = surfaceY(x, z);
    const known = (px: number, pz: number): boolean => explored === null || explored(px, pz);
    const pulse = this.pulses.find((p) => !p.active) ?? this.addMarker(this.pulses, pulseGeometry, 'pulse');
    start(pulse, x, clickY + PULSE_HEIGHT, z, color, known(x, z));
    this.updatePulse(pulse);

    for (const dot of this.dots) stop(dot);
    if (destinations.length < 2) return;
    destinations.forEach((d, i) => {
      const dot = this.dots[i] ?? this.addMarker(this.dots, dotGeometry, 'dot');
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

  /** Masque tout (fin de bataille, changement de phase) : aucun marqueur ne survit a une transition. */
  clear(): void {
    for (const pulse of this.pulses) stop(pulse);
    for (const dot of this.dots) stop(dot);
  }

  private addMarker(pool: Marker[], geometry: THREE.BufferGeometry, kind: 'pulse' | 'dot'): Marker {
    const marker = buildMarker(geometry, this.group, kind);
    pool.push(marker);
    return marker;
  }

  private updatePulse(pulse: Marker): void {
    const t = pulse.elapsed;
    // Convergence (sortie amortie), puis taille finale.
    const c = Math.min(1, t / PULSE_CONVERGE);
    const ease = 1 - (1 - c) * (1 - c) * (1 - c);
    pulse.mesh.scale.setScalar(PULSE_START_SCALE + (1 - PULSE_START_SCALE) * ease);
    // Apparition breve, plein, puis fondu jusqu'a la fin.
    const fadeIn = Math.min(1, t / PULSE_FADE_IN);
    const fade = t <= PULSE_FADE_FROM ? 1 : 1 - (t - PULSE_FADE_FROM) / (PULSE_DURATION - PULSE_FADE_FROM);
    pulse.material.opacity = 0.95 * fadeIn * Math.max(0, fade);
  }

  private updateDot(dot: Marker): void {
    const pop = Math.min(1, dot.elapsed / DOT_POP_DURATION);
    dot.mesh.scale.setScalar(DOT_RADIUS * (0.6 + 0.4 * pop));
    const fadeT = dot.elapsed / DOT_DURATION;
    dot.material.opacity = DOT_START_OPACITY * (1 - fadeT * fadeT);
  }
}
