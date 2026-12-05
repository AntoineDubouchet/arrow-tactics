import * as THREE from 'three';

/**
 * NOVA DE MONTEE DE NIVEAU D'UN BATIMENT (2026-12-05, demande d'Antoine : « il faut que la nova recouvre completement
 * le batiment et que les nouveaux effets visuels n'apparaissent que lorsque la nova s'estompe »). Rendu seulement,
 * PROVISOIRE ; aujourd'hui pour l'Hotel de ville, dont le rang suit le niveau de la ville (main.ts handleTownEvents).
 *
 * Une boule de lumiere OPAQUE (melange normal : elle cache vraiment ce qu'elle couvre) et un halo additif dore. Sa
 * forme : l'ellipsoide de la boite englobante du batiment, reduit au plus juste pour contenir tous les sommets
 * visibles du modele, plus une marge : aucune partie du batiment ne depasse.
 *
 * Sequence (secondes reelles, figee en pause) :
 *  - 0 a GROW_SECONDS : la nova grandit depuis le centre du batiment jusqu'a l'envelopper et devient opaque ;
 *  - COVERED_AT : batiment entierement cache : `onCovered` (l'orchestration montre le nouveau rang : modele, lueurs),
 *    puis la nova se recale sur le nouveau modele s'il est plus grand ;
 *  - FADE_AT a FADE_AT + FADE_SECONDS : elle s'estompe en s'elargissant un peu et revele le nouveau batiment ;
 *    `onFade` au debut du fondu (l'orchestration y lance l'onde au sol, la colonne et les particules).
 *
 * Materiaux : MeshBasicMaterial face avant, comme l'eclair de render/levelUpVfx.ts (meme programme de shader, deja
 * prepare au lancement : aucune compilation a la premiere nova).
 */
export const NOVA_GROW_SECONDS = 0.35;
export const NOVA_COVERED_AT = 0.42;
export const NOVA_FADE_AT = 0.7;
export const NOVA_FADE_SECONDS = 0.8;
/** Marge autour du modele (cases), en plus de l'ellipsoide qui le contient. */
const NOVA_MARGIN = 0.25;
const CORE_COLOR = 0xfff4dc;
const GLOW_COLOR = 0xffd36b;

export interface NovaCallbacks {
  onCovered?: () => void;
  onFade?: () => void;
}

interface Nova {
  root: THREE.Group;
  core: THREE.Mesh;
  glow: THREE.Mesh;
  target: THREE.Object3D;
  t: number;
  covered: boolean;
  faded: boolean;
  callbacks: NovaCallbacks;
}

const easeOut = (t: number): number => 1 - (1 - t) * (1 - t);

const tmp = new THREE.Vector3();
const box = new THREE.Box3();

/** Centre et demi-axes de l'ellipsoide qui contient tous les sommets des maillages VISIBLES de `target` (repere
 *  monde) : boite englobante de ces sommets, puis le facteur minimal pour qu'ils soient tous dedans. `frame` : centre et
 *  proportions imposes (nouveau modele mesure dans le repere de la nova deja lancee). */
function fitEllipsoid(target: THREE.Object3D, frame?: { center: THREE.Vector3; half: THREE.Vector3 }): { center: THREE.Vector3; half: THREE.Vector3; radii: THREE.Vector3; box: { min: [number, number, number]; max: [number, number, number] } } | null {
  target.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  target.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry?.getAttribute('position')) meshes.push(m);
  });
  box.makeEmpty();
  for (const m of meshes) {
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) box.expandByPoint(tmp.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  }
  if (box.isEmpty()) return null;
  const center = frame ? frame.center.clone() : box.getCenter(new THREE.Vector3());
  const half = frame ? frame.half.clone() : box.getSize(new THREE.Vector3()).multiplyScalar(0.5).max(new THREE.Vector3(0.3, 0.3, 0.3));
  let s = 0;
  for (const m of meshes) {
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      tmp.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).sub(center);
      s = Math.max(s, (tmp.x / half.x) ** 2 + (tmp.y / half.y) ** 2 + (tmp.z / half.z) ** 2);
    }
  }
  const k = Math.sqrt(s);
  return { center, half, radii: half.clone().multiplyScalar(k).addScalar(NOVA_MARGIN), box:{ min: box.min.toArray() as [number, number, number], max: box.max.toArray() as [number, number, number] } };
}

export class BuildingNova {
  private readonly active = new Map<number, Nova>();
  private readonly warm: Nova[] = [];
  /** Controles (crochet de test) : vrai = les novas n'avancent plus d'elles-memes, seulement par advance(). */
  held = false;

  constructor(private readonly scene: THREE.Object3D) {}

  /** Lance la nova du batiment `key` sur son modele `target` (racine en scene). Une nova deja en cours pour ce
   *  batiment est relancee depuis le debut (ses rappels non encore appeles sont remplaces). */
  play(key: number, target: THREE.Object3D, callbacks: NovaCallbacks): void {
    const fit = fitEllipsoid(target);
    let nova = this.active.get(key);
    if (!nova) {
      nova = this.build(target);
      this.active.set(key, nova);
      this.scene.add(nova.root);
    }
    nova.target = target;
    nova.t = 0;
    nova.covered = false;
    nova.faded = false;
    nova.callbacks = callbacks;
    if (fit) {
      nova.root.position.copy(fit.center);
      nova.root.userData['radii'] = fit.radii;
      nova.root.userData['half'] = fit.half;
      nova.root.userData['boxes'] = [fit.box];
    }
    this.apply(nova);
  }

  /** A chaque image (temps reel) ; `frozen` : pause, nova figee. */
  tick(realDt: number, frozen: boolean): void {
    if (frozen || this.held) return;
    this.advance(realDt);
  }

  /** Avance toutes les novas de `dt` secondes (tick, ou un controle quand elles sont retenues). */
  advance(dt: number): void {
    const realDt = dt;
    for (const [key, nova] of this.active) {
      nova.t += realDt;
      if (!nova.covered && nova.t >= NOVA_COVERED_AT) {
        nova.covered = true;
        nova.callbacks.onCovered?.();
        // Nouveau modele plus grand : mesure autour du MEME centre et dans les memes proportions ; demi-axes au plus
        // grand des deux par axe (l'ellipsoide obtenu contient les deux), la nova le couvre avant de s'estomper.
        const radii = nova.root.userData['radii'] as THREE.Vector3 | undefined;
        const half = nova.root.userData['half'] as THREE.Vector3 | undefined;
        const fit = radii && half ? fitEllipsoid(nova.target, { center: nova.root.position, half }) : null;
        if (fit && radii) {
          radii.max(fit.radii);
          (nova.root.userData['boxes'] as unknown[]).push(fit.box);
        }
      }
      if (!nova.faded && nova.t >= NOVA_FADE_AT) {
        nova.faded = true;
        nova.callbacks.onFade?.();
      }
      if (nova.t >= NOVA_FADE_AT + NOVA_FADE_SECONDS) {
        this.dispose(nova);
        this.active.delete(key);
        continue;
      }
      this.apply(nova);
    }
  }

  /** Retire toutes les novas (fin de partie) ; les rappels restants ne sont pas appeles. */
  clear(): void {
    for (const nova of this.active.values()) this.dispose(nova);
    this.active.clear();
  }

  activeCount(): number {
    return this.active.size;
  }

  /** Controles : etat de chaque nova (temps, opacite du coeur, demi-axes en cases, centre, boites englobantes du
   *  modele mesurees au lancement puis apres le changement de rang). */
  inspect(): { key: number; t: number; opacity: number; radii: [number, number, number]; center: [number, number, number]; covered: boolean; faded: boolean; boxes: unknown[] }[] {
    return [...this.active].map(([key, n]) => {
      const r = n.core.scale;
      return { key, t: n.t, opacity: (n.core.material as THREE.MeshBasicMaterial).opacity, radii: [r.x, r.y, r.z], center: [n.root.position.x, n.root.position.y, n.root.position.z], covered: n.covered, faded: n.faded, boxes: (n.root.userData['boxes'] as unknown[] | undefined) ?? [] };
    });
  }

  /** Prechauffage : une nova visible immobile en `at` le temps des images du lancement ; retiree ensuite sans liberer
   *  ses materiaux. */
  warmUp(at: { x: number; y: number; z: number }): () => void {
    const nova = this.build(new THREE.Group());
    nova.root.position.set(at.x, at.y, at.z);
    (nova.core.material as THREE.MeshBasicMaterial).opacity = 0.5;
    (nova.glow.material as THREE.MeshBasicMaterial).opacity = 0.3;
    this.warm.push(nova);
    this.scene.add(nova.root);
    return () => this.scene.remove(nova.root);
  }

  private build(target: THREE.Object3D): Nova {
    const root = new THREE.Group();
    root.name = 'building-nova';
    const sphere = new THREE.SphereGeometry(1, 40, 24);
    const core = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: CORE_COLOR, transparent: true, opacity: 0, depthWrite: false }));
    const glow = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: GLOW_COLOR, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    // Apres les batiments et les unites, avant l'interface du monde (anneaux, barres) : la nova les recouvre.
    core.renderOrder = 19;
    glow.renderOrder = 19;
    root.add(core, glow);
    root.userData['radii'] = new THREE.Vector3(1, 1, 1);
    return { root, core, glow, target, t: 0, covered: false, faded: false, callbacks: {} };
  }

  /** Taille et opacites au temps de la nova. */
  private apply(nova: Nova): void {
    const radii = nova.root.userData['radii'] as THREE.Vector3;
    const t = nova.t;
    let size: number;
    let opacity: number;
    if (t < NOVA_GROW_SECONDS) {
      const g = easeOut(t / NOVA_GROW_SECONDS);
      size = 0.3 + 0.7 * g;
      opacity = g;
    } else if (t < NOVA_FADE_AT) {
      size = 1;
      opacity = 1;
    } else {
      const f = Math.min(1, (t - NOVA_FADE_AT) / NOVA_FADE_SECONDS);
      size = 1 + 0.15 * easeOut(f);
      opacity = (1 - f) ** 1.6;
    }
    nova.core.scale.copy(radii).multiplyScalar(size);
    nova.glow.scale.copy(radii).multiplyScalar(size * 1.12);
    (nova.core.material as THREE.MeshBasicMaterial).opacity = opacity;
    (nova.glow.material as THREE.MeshBasicMaterial).opacity = 0.55 * opacity;
    nova.root.visible = opacity > 0.002;
  }

  private dispose(nova: Nova): void {
    this.scene.remove(nova.root);
    nova.core.geometry.dispose();
    (nova.core.material as THREE.Material).dispose();
    (nova.glow.material as THREE.Material).dispose();
  }
}
