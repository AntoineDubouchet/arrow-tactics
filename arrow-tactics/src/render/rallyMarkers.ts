import * as THREE from 'three';
import type { Entity } from '../sim/entity';
import { surfaceY } from './terrainSurface';
import { markGameplayOverlay } from './fogOfWar';
import { circleShape, createRingMesh, RING_LIFT, RING_TONE_COLORS, ringGeometry, ringMaterial } from './groundRing';

/**
 * Points de ralliement des batiments producteurs (2026-11-02), rendu : petit
 * drapeau au sol ; batiment selectionne : marqueur net et ligne pointillee
 * depuis le batiment ; sinon marqueur tres discret. Rendu seulement
 * (Entity.rally dans la simulation). Aucune recherche : un marqueur par
 * batiment qui a un point, mis a jour a chaque image.
 *
 * Deux lectures distinctes (2026-11-23) :
 *  - ralliement sur un POINT DU TERRAIN : drapeau au point, petit cercle a son pied ;
 *  - ralliement sur une RESSOURCE identifiee (RallyPoint.node, source encore exploitable) : contour fin autour
 *    de la source (style commun des anneaux, render/groundRing.ts) et drapeau plante a son bord, du cote du
 *    batiment (jamais dans le tronc ou le rocher). Source epuisee : le drapeau redevient un simple point.
 */
interface Marker {
  root: THREE.Group;
  ring: THREE.Mesh;
  flag: THREE.Mesh;
  line: THREE.Line;
  /** Contour de la source visee (ralliement sur une ressource), a part du drapeau. */
  source: THREE.Mesh;
  sourceMaterial: THREE.MeshBasicMaterial;
}

const footGeometry = new THREE.RingGeometry(0.22, 0.32, 24);
footGeometry.rotateX(-Math.PI / 2);
const poleGeometry = new THREE.CylinderGeometry(0.025, 0.025, 0.8, 6);
poleGeometry.translate(0, 0.4, 0);
const flagGeometry = new THREE.PlaneGeometry(0.32, 0.2);
flagGeometry.translate(0.16, 0.68, 0);

/** Clignotement de l'anneau a la pose du point (2026-12-05, demande d'Antoine : « il faut que l'anneau du drapeau
 *  clignote au moment du clic ») : duree, demi-periode (allume / eteint), et grossissement au depart (decroit). */
const BLINK_SECONDS = 0.9;
const BLINK_HALF_PERIOD = 0.15;
const BLINK_SCALE = 0.4;

export class RallyMarkers {
  readonly group = new THREE.Group();
  private readonly markers = new Map<number, Marker>();
  /** Batiment -> instant (performance.now) de la pose de son point : clignotement en cours. */
  private readonly blinks = new Map<number, number>();

  /** Pose d'un point de ralliement (clic) : l'anneau du drapeau de ces batiments clignote, meme si le point
   *  n'est applique qu'au pas suivant de la simulation (le marqueur le rattrape). */
  blink(buildingIds: readonly number[]): void {
    const now = performance.now();
    for (const id of buildingIds) this.blinks.set(id, now);
  }

  /** `sourceRadiusOf` : rayon de l'anneau de la source d'id donne, null si elle n'est plus exploitable. */
  sync(entities: readonly Entity[], selectedIds: ReadonlySet<number>, visible: boolean, sourceRadiusOf: (nodeId: number) => number | null = () => null): void {
    this.group.visible = visible;
    const seen = new Set<number>();
    const now = performance.now();
    for (const b of entities) {
      if (!b.alive || !b.isBuilding || b.team !== 'player' || !b.rally) continue;
      seen.add(b.id);
      const m = this.markers.get(b.id) ?? this.create(b.id);
      const selected = selectedIds.has(b.id);
      const radius = b.rally.node ? sourceRadiusOf(b.rally.node.id) : null;
      // Pied du drapeau : le point, ou le bord de la source du cote du batiment.
      let fx = b.rally.x;
      let fz = b.rally.z;
      if (radius !== null) {
        const dx = b.x - b.rally.x;
        const dz = b.z - b.rally.z;
        const d = Math.hypot(dx, dz) || 1;
        fx += (dx / d) * radius;
        fz += (dz / d) * radius;
        const geometry = ringGeometry(circleShape(Math.round(radius * 100) / 100), 'hover');
        if (m.source.geometry !== geometry) m.source.geometry = geometry;
        m.source.position.set(b.rally.x, surfaceY(b.rally.x, b.rally.z) + RING_LIFT, b.rally.z);
        m.sourceMaterial.opacity = selected ? 0.9 : 0.3;
      }
      m.source.visible = radius !== null;
      m.ring.visible = radius === null;
      const y = surfaceY(fx, fz);
      m.root.position.set(fx, y, fz);
      (m.ring.material as THREE.MeshBasicMaterial).opacity = selected ? 0.85 : 0.25;
      // Clignotement de la pose : anneau du pied (ou contour de la source) allume et eteint, un peu grossi au depart.
      const blinkStart = this.blinks.get(b.id);
      const t = blinkStart === undefined ? Infinity : (now - blinkStart) / 1000;
      if (t > BLINK_SECONDS) this.blinks.delete(b.id);
      const blinking = t <= BLINK_SECONDS;
      const scale = blinking ? 1 + BLINK_SCALE * (1 - t / BLINK_SECONDS) : 1;
      m.ring.scale.setScalar(scale);
      m.source.scale.setScalar(scale);
      if (blinking) {
        const on = Math.floor(t / BLINK_HALF_PERIOD) % 2 === 0;
        (m.ring.material as THREE.MeshBasicMaterial).opacity = on ? 1 : 0.1;
        m.sourceMaterial.opacity = on ? 1 : 0.1;
      }
      (m.flag.material as THREE.MeshBasicMaterial).opacity = selected ? 0.95 : 0.3;
      m.line.visible = selected;
      if (selected) {
        const pos = m.line.geometry.getAttribute('position') as THREE.BufferAttribute;
        pos.setXYZ(0, b.x - fx, surfaceY(b.x, b.z) - y + 0.15, b.z - fz);
        pos.setXYZ(1, 0, 0.15, 0);
        pos.needsUpdate = true;
        m.line.computeLineDistances();
      }
    }
    for (const [id, m] of this.markers) {
      if (seen.has(id)) continue;
      this.group.remove(m.root, m.source);
      m.sourceMaterial.dispose();
      this.markers.delete(id);
    }
  }

  /** Controles : par batiment, opacite et echelle de l'anneau du pied et du contour de source, clignotement en cours. */
  inspect(): Record<number, { ring: number; ringScale: number; ringVisible: boolean; source: number; sourceVisible: boolean; blinking: boolean }> {
    const out: Record<number, { ring: number; ringScale: number; ringVisible: boolean; source: number; sourceVisible: boolean; blinking: boolean }> = {};
    for (const [id, m] of this.markers) out[id] = { ring: (m.ring.material as THREE.MeshBasicMaterial).opacity, ringScale: m.ring.scale.x, ringVisible: m.ring.visible, source: m.sourceMaterial.opacity, sourceVisible: m.source.visible, blinking: this.blinks.has(id) };
    return out;
  }

  private create(id: number): Marker {
    const root = new THREE.Group();
    const ring = new THREE.Mesh(footGeometry, new THREE.MeshBasicMaterial({ color: 0x8fd3ff, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.y = 0.03;
    const pole = new THREE.Mesh(poleGeometry, new THREE.MeshBasicMaterial({ color: 0xd8d8d8, transparent: true, opacity: 0.6 }));
    const flag = new THREE.Mesh(flagGeometry, new THREE.MeshBasicMaterial({ color: 0x4f8dff, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const lineGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const line = new THREE.Line(lineGeometry, new THREE.LineDashedMaterial({ color: 0x8fd3ff, dashSize: 0.3, gapSize: 0.2, transparent: true, opacity: 0.8 }));
    root.add(ring, pole, flag, line);
    // Repere prioritaire : rendu apres brouillard et nappes, profondeur de la scene relue
    // (render/fogOfWar.ts).
    markGameplayOverlay(root);
    this.group.add(root);
    // Contour de la source : materiau propre (opacite selon la selection du batiment), ton allie.
    const sourceMaterial = ringMaterial('ally', 'hover').clone();
    sourceMaterial.color.setHex(RING_TONE_COLORS.ally);
    const source = createRingMesh(ringGeometry(circleShape(1), 'hover'), sourceMaterial, 'hover');
    source.userData['groundRing'] = 'rally';
    source.visible = false;
    this.group.add(source);
    const marker = { root, ring, flag, line, source, sourceMaterial };
    this.markers.set(id, marker);
    return marker;
  }
}
