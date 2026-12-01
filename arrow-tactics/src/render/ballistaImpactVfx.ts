import * as THREE from 'three';
import { HP_BAR_WORLD_HEIGHT } from '../config/constants';
import { getUnit } from '../data/units';
import type { Entity } from '../sim/entity';
import { surfaceY } from './terrainSurface';

/**
 * Impact du TIR BRUTAL de la Baliste (2026-12-01, demande d'Antoine : « un tir avec beaucoup d'impact qui va infliger
 * de gros degats a une cible ») : onde au sol, eclats de terre et de pierre projetes, nuage de poussiere ; etoiles
 * d'etourdissement qui tournent au-dessus de chaque unite etourdie (Entity.stunTimer > 0). Formes simples, materiaux
 * de base (pas de texture, pas de lumiere), comme les autres effets du jeu (render/tauntVfx.ts). Rendu seulement,
 * temps reel, fige en pause ; le hasard des eclats est cosmetique (Math.random).
 */

const RING_SECONDS = 0.5;
const RING_RADIUS = 1.7;
const DUST_SECONDS = 1.1;
const DUST_PUFFS = 6;
const DUST_OPACITY = 0.4;
const DEBRIS_COUNT = 10;
const DEBRIS_GRAVITY = 16;
const IMPACT_SECONDS = 1.2;
/** Etoiles d'etourdissement : au-dessus de la barre de vie de l'unite. */
const STUN_ABOVE_BAR = 0.38;
const STUN_RADIUS = 0.26;
const STUN_SPIN = 5.5;
const STUN_STARS = 3;

const ringGeometry = new THREE.RingGeometry(0.72, 1, 48).rotateX(-Math.PI / 2);
const dustGeometry = new THREE.SphereGeometry(0.32, 10, 7);
const debrisGeometry = new THREE.BoxGeometry(0.1, 0.07, 0.09);
const starGeometry = new THREE.OctahedronGeometry(0.075);
const debrisMaterials = [0x5e4630, 0x7a6a58, 0x4a3a2a].map((color) => new THREE.MeshBasicMaterial({ color }));
const starMaterial = new THREE.MeshBasicMaterial({ color: 0xffe066 });

interface Debris {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  groundY: number;
}

interface Impact {
  root: THREE.Group;
  ring: THREE.Mesh;
  ringMaterial: THREE.MeshBasicMaterial;
  dust: THREE.Mesh[];
  dustMaterial: THREE.MeshBasicMaterial;
  debris: Debris[];
  age: number;
}

export class BallistaImpactVfx {
  readonly group = new THREE.Group();
  private readonly impacts: Impact[] = [];
  private readonly stunMarkers = new Map<number, THREE.Group>();
  private time = 0;

  /** Impact au sol en (x, z) ; `hit` : une cible a ete touchee (onde plus vive, plus d'eclats). */
  spawn(x: number, z: number, hit: boolean): void {
    const y = surfaceY(x, z);
    const root = new THREE.Group();
    root.position.set(x, y + 0.04, z);
    const ringMaterial = new THREE.MeshBasicMaterial({ color: hit ? 0xfff0c8 : 0xe2d3b0, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.scale.setScalar(0.2);
    root.add(ring);
    const dustMaterial = new THREE.MeshBasicMaterial({ color: 0xc2ae8c, transparent: true, opacity: DUST_OPACITY, depthWrite: false });
    const dust: THREE.Mesh[] = [];
    for (let i = 0; i < DUST_PUFFS; i++) {
      const puff = new THREE.Mesh(dustGeometry, dustMaterial);
      const a = (i / DUST_PUFFS) * Math.PI * 2 + Math.random() * 0.6;
      const r = 0.25 + Math.random() * 0.35;
      puff.position.set(Math.cos(a) * r, 0.15 + Math.random() * 0.2, Math.sin(a) * r);
      puff.userData['drift'] = { x: Math.cos(a) * (0.5 + Math.random() * 0.5), z: Math.sin(a) * (0.5 + Math.random() * 0.5) };
      puff.scale.setScalar(0.4);
      root.add(puff);
      dust.push(puff);
    }
    const debris: Debris[] = [];
    const count = hit ? DEBRIS_COUNT : Math.round(DEBRIS_COUNT * 0.6);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(debrisGeometry, debrisMaterials[i % debrisMaterials.length]!);
      const a = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 2.2;
      mesh.position.set(0, 0.1, 0);
      mesh.scale.setScalar(0.7 + Math.random() * 0.8);
      root.add(mesh);
      debris.push({ mesh, vx: Math.cos(a) * speed, vy: 3.2 + Math.random() * 2.6, vz: Math.sin(a) * speed, spin: 6 + Math.random() * 10, groundY: 0.03 });
    }
    this.group.add(root);
    this.impacts.push({ root, ring, ringMaterial, dust, dustMaterial, debris, age: 0 });
  }

  /** A chaque image (temps reel) : anime les impacts, pose les etoiles des unites etourdies a leur position rendue. */
  tick(realDt: number, paused: boolean, entities: readonly Entity[], positionOf: (e: Entity) => { x: number; z: number }): void {
    const dt = paused ? 0 : realDt;
    this.time += dt;
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const fx = this.impacts[i]!;
      fx.age += dt;
      const tr = Math.min(1, fx.age / RING_SECONDS);
      fx.ring.scale.setScalar(0.2 + (RING_RADIUS - 0.2) * (1 - (1 - tr) * (1 - tr)));
      fx.ringMaterial.opacity = 0.9 * (1 - tr);
      fx.ring.visible = tr < 1;
      const td = Math.min(1, fx.age / DUST_SECONDS);
      fx.dustMaterial.opacity = DUST_OPACITY * (1 - td) * (1 - td);
      for (const puff of fx.dust) {
        const drift = puff.userData['drift'] as { x: number; z: number };
        puff.position.x += drift.x * dt;
        puff.position.z += drift.z * dt;
        puff.position.y += 0.35 * dt;
        // Nuage aplati, plus large que haut.
        const s = 0.4 + 1.5 * td;
        puff.scale.set(s, s * 0.65, s);
      }
      for (const d of fx.debris) {
        if (d.mesh.position.y <= d.groundY && d.vy <= 0) continue;
        d.vy -= DEBRIS_GRAVITY * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y = Math.max(d.groundY, d.mesh.position.y + d.vy * dt);
        d.mesh.position.z += d.vz * dt;
        d.mesh.rotation.x += d.spin * dt;
        d.mesh.rotation.z += d.spin * 0.7 * dt;
      }
      if (fx.age >= IMPACT_SECONDS) {
        this.group.remove(fx.root);
        fx.ringMaterial.dispose();
        fx.dustMaterial.dispose();
        this.impacts.splice(i, 1);
      }
    }
    const active = new Set<number>();
    for (const e of entities) {
      if (!e.alive || e.stunTimer <= 0 || e.isBuilding) continue;
      active.add(e.id);
      let marker = this.stunMarkers.get(e.id);
      if (!marker) {
        marker = new THREE.Group();
        for (let s = 0; s < STUN_STARS; s++) marker.add(new THREE.Mesh(starGeometry, starMaterial));
        this.stunMarkers.set(e.id, marker);
        this.group.add(marker);
      }
      const p = positionOf(e);
      const height = (getUnit(e.unitId).visual.hpBarHeight ?? HP_BAR_WORLD_HEIGHT) + STUN_ABOVE_BAR;
      marker.position.set(p.x, surfaceY(p.x, p.z) + height, p.z);
      marker.children.forEach((star, s) => {
        const a = this.time * STUN_SPIN + (s / STUN_STARS) * Math.PI * 2;
        star.position.set(Math.cos(a) * STUN_RADIUS, Math.sin(a * 2) * 0.03, Math.sin(a) * STUN_RADIUS);
        star.rotation.y = a * 2;
      });
    }
    for (const [id, marker] of this.stunMarkers) {
      if (active.has(id)) continue;
      this.group.remove(marker);
      this.stunMarkers.delete(id);
    }
  }

  /** Prechauffage (2026-12-01) : un impact et une etoile CACHES le temps de la compilation des shaders du lancement
   *  (main.ts, Renderer.compileHiddenShaders), comme le carreau et le butin : le premier coup de la partie ne compile
   *  aucun programme (sans cela : image figee au premier impact, navigateur sans cache). Renvoie le retrait. */
  exposeForShaderWarmup(): () => void {
    this.spawn(0, 0, true);
    const fx = this.impacts[this.impacts.length - 1]!;
    fx.root.visible = false;
    const marker = new THREE.Group();
    marker.visible = false;
    marker.add(new THREE.Mesh(starGeometry, starMaterial));
    this.group.add(marker);
    return () => {
      this.group.remove(marker);
      this.clear();
    };
  }

  /** Retire tout (nouvelle partie, retour au menu). */
  clear(): void {
    for (const fx of this.impacts) {
      this.group.remove(fx.root);
      fx.ringMaterial.dispose();
      fx.dustMaterial.dispose();
    }
    this.impacts.length = 0;
    for (const marker of this.stunMarkers.values()) this.group.remove(marker);
    this.stunMarkers.clear();
  }
}
