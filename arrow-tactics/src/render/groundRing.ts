import * as THREE from 'three';
import { makeOverlayDepthAware, markGameplayOverlay } from './fogOfWar';
import { surfaceY } from './terrainSurface';

/**
 * STYLE COMMUN des anneaux au sol (2026-11-23, demande d'Antoine) : selection d'une unite, d'un batiment,
 * d'une ressource ou d'un tas, survol, cible d'un ordre. Une seule facon de dessiner un contour au sol :
 *  - contour FIN de meme epaisseur pour tous (un anneau de batiment n'est pas plus epais qu'un anneau
 *    d'unite) et a peu pres CONSTANTE A L'ECRAN : les epaisseurs suivent le zoom (setRingZoom), le trait reste
 *    lisible a la hauteur de jeu sans devenir une bande epaisse en vue rapprochee ; petit halo vers
 *    l'interieur, quatre reperes courts aux points cardinaux ;
 *  - forme adaptee a l'objet : cercle (unite, ressource) ou rectangle arrondi (emprise d'un batiment, piece
 *    de palissade), toujours la meme construction (RingShape) ;
 *  - deux ROLES : `selected` (contour, halo, reperes) et `hover` (contour seul, plus fin, plus transparent) ;
 *  - quatre TONS : allie, adverse, objet du monde (ressource, tas), cible d'un ordre.
 *
 * Ressources de rendu partagees : une geometrie par (forme, variante), en cache ; un materiau par (ton, role),
 * jamais modifie apres creation (un anneau anime clone le sien) ; un seul programme de shader pour tous
 * (memes definitions : couleur de sommet avec alpha, repere prioritaire). Les anneaux sont des reperes
 * prioritaires (render/fogOfWar.ts, markGameplayOverlay) : dessines apres le brouillard et les nappes,
 * masques par la profondeur de la scene. Aucun anneau n'est cree pour un objet qui n'est ni selectionne, ni
 * survole, ni vise : rien de permanent par objet du monde.
 */
export type RingTone = 'ally' | 'enemy' | 'object' | 'order';
export type RingRole = 'selected' | 'hover';

/** Emprise d'un anneau, dans son repere local (X, Z) : rectangle de demi-cotes `halfW` x `halfD` aux coins
 *  arrondis de rayon `corner`. Un cercle : halfW = halfD = corner. */
export interface RingShape {
  halfW: number;
  halfD: number;
  corner: number;
}

/** Couleurs des tons. Allie : bleu cyan (piste de la reference d'Antoine), plus clair que le bleu du camp
 *  pour rester lisible sur l'herbe ; adverse : orange rouge, franchement distinct ; objet du monde : ivoire ;
 *  cible d'un ordre : le jaune deja utilise par les retours d'ordre. */
export const RING_TONE_COLORS: Readonly<Record<RingTone, number>> = {
  ally: 0x58c8ff,
  enemy: 0xff6b45,
  object: 0xf6ecc8,
  order: 0xffd23f,
};

const ROLE_OPACITY: Readonly<Record<RingRole, number>> = { selected: 0.95, hover: 0.55 };

/** Epaisseur du contour (unites monde A LA VUE DE REFERENCE, RING_ZOOM_REFERENCE), selection puis survol. */
const CONTOUR = 0.05;
const HOVER_CONTOUR = 0.034;
/** Hauteur de vue (camera orthographique, Renderer.getViewState().viewHeight) ou les epaisseurs valent leurs
 *  constantes ; ailleurs elles suivent le zoom, bornees (uRingZoom). A 900 px de haut : contour de ~3 px. */
const RING_ZOOM_REFERENCE = 16;
const RING_ZOOM_MIN = 0.6;
const RING_ZOOM_MAX = 2;
const ringZoomUniform = { value: 1 };

/** A appeler a chaque image avec la hauteur de vue de la camera : epaisseur des anneaux constante a l'ecran. */
export function setRingZoom(viewHeight: number): void {
  ringZoomUniform.value = Math.min(RING_ZOOM_MAX, Math.max(RING_ZOOM_MIN, viewHeight / RING_ZOOM_REFERENCE));
}
/** Halo interieur de la selection : profondeur maximale et opacite au contact du contour. */
const HALO_DEPTH = 0.17;
const HALO_ALPHA = 0.3;
/** Lisere exterieur (adoucit le bord). */
const OUTER_SOFT = 0.03;
/** Reperes cardinaux : longueur vers l'interieur et largeur. */
const TICK_LENGTH = 0.15;
const TICK_WIDTH = 0.07;
/** Pas maximal d'un segment droit (drape sur le relief). */
const EDGE_STEP = 0.5;
/** Hauteur au-dessus du sol. */
export const RING_LIFT = 0.03;

export function circleShape(radius: number): RingShape {
  return { halfW: radius, halfD: radius, corner: radius };
}

/** Rectangle arrondi autour d'une emprise de demi-cotes (halfW, halfD), `margin` autour. */
export function boxShape(halfW: number, halfD: number, margin = 0.22): RingShape {
  const w = halfW + margin;
  const d = halfD + margin;
  return { halfW: w, halfD: d, corner: Math.min(0.5, w, d) };
}

/** Flash de selection (2026-11-08) : au moment d'une VRAIE selection du joueur, l'anneau gonfle puis revient
 *  en SELECTION_PULSE_MS ; jamais en boucle. `elapsedMs` : temps ecoule depuis l'evenement ; 1 hors fenetre. */
export const SELECTION_PULSE_MS = 240;
export function selectionPulseScale(elapsedMs: number): number {
  if (!(elapsedMs >= 0) || elapsedMs >= SELECTION_PULSE_MS) return 1;
  return 1 + 0.22 * Math.sin(Math.PI * (elapsedMs / SELECTION_PULSE_MS));
}

interface PathPoint {
  x: number;
  z: number;
  nx: number;
  nz: number;
}

/** Contour ferme de la forme, sens trigonometrique, avec la normale sortante de chaque point. */
function outlinePath(shape: RingShape): PathPoint[] {
  const { halfW, halfD } = shape;
  const c = Math.min(shape.corner, halfW, halfD);
  const arc = Math.max(4, Math.min(16, Math.round(c * 14)));
  const points: PathPoint[] = [];
  const push = (x: number, z: number, nx: number, nz: number): void => {
    const last = points[points.length - 1];
    if (last) {
      const length = Math.hypot(x - last.x, z - last.z);
      // Raccord de deux coins sans cote droit entre eux (cercle, forme en gelule) : un seul point.
      if (length < 1e-6) return;
      // Cote droit : points intermediaires (drape sur le relief), meme normale.
      if (Math.abs(last.nx - nx) < 1e-9 && Math.abs(last.nz - nz) < 1e-9) {
        const steps = Math.ceil(length / EDGE_STEP);
        for (let s = 1; s < steps; s++) points.push({ x: last.x + ((x - last.x) * s) / steps, z: last.z + ((z - last.z) * s) / steps, nx, nz });
      }
    }
    points.push({ x, z, nx, nz });
  };
  const centers: [number, number][] = [[halfW - c, halfD - c], [-(halfW - c), halfD - c], [-(halfW - c), -(halfD - c)], [halfW - c, -(halfD - c)]];
  for (let k = 0; k < 4; k++) {
    const [cx, cz] = centers[k]!;
    for (let i = 0; i <= arc; i++) {
      const a = ((k + i / arc) * Math.PI) / 2;
      const nx = Math.cos(a);
      const nz = Math.sin(a);
      // Normales exactes aux raccords (segments droits detectes par egalite).
      const ex = Math.abs(nx) < 1e-9 ? 0 : Math.abs(Math.abs(nx) - 1) < 1e-9 ? Math.sign(nx) : nx;
      const ez = Math.abs(nz) < 1e-9 ? 0 : Math.abs(Math.abs(nz) - 1) < 1e-9 ? Math.sign(nz) : nz;
      push(cx + c * ex, cz + c * ez, ex, ez);
    }
  }
  // Fermeture : dernier cote droit subdivise comme les autres, sans repeter le premier point.
  const first = points[0]!;
  push(first.x, first.z, first.nx, first.nz);
  const end = points[points.length - 1]!;
  if (points.length > 1 && Math.hypot(end.x - first.x, end.z - first.z) < 1e-6) points.pop();
  return points;
}

/** Geometrie plate (plan X, Z ; y = 0) de la forme : bandes concentriques a alpha par sommet. Chaque sommet
 *  est pose SUR le contour (`position`) et porte son decalage (`ringOffset`, unites de reference) : le shader
 *  l'applique multiplie par le zoom (uRingZoom), pour une epaisseur constante a l'ecran. */
function buildGeometry(shape: RingShape, role: RingRole): THREE.BufferGeometry {
  const path = outlinePath(shape);
  const n = path.length;
  const positions: number[] = [];
  const offsets: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const reach = Math.min(shape.halfW, shape.halfD);
  /** Profondeur disponible vers l'interieur (au zoom maximal, rien ne doit croiser le centre). */
  const room = Math.max(0, (reach * 0.84) / RING_ZOOM_MAX - CONTOUR);
  /** Bande fermee entre deux decalages le long de la normale (positif : vers l'exterieur). */
  const band = (outer: number, inner: number, alphaOuter: number, alphaInner: number): void => {
    const base = positions.length / 3;
    for (const p of path) {
      positions.push(p.x, 0, p.z, p.x, 0, p.z);
      offsets.push(p.nx * outer, 0, p.nz * outer, p.nx * inner, 0, p.nz * inner);
      colors.push(1, 1, 1, alphaOuter, 1, 1, 1, alphaInner);
    }
    for (let i = 0; i < n; i++) {
      const a = base + i * 2;
      const b = base + ((i + 1) % n) * 2;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  };
  if (role === 'hover') {
    band(0, -HOVER_CONTOUR, 1, 1);
  } else {
    band(OUTER_SOFT, 0, 0, 0.9);
    band(0, -CONTOUR, 1, 1);
    const halo = Math.min(HALO_DEPTH, room);
    band(-CONTOUR, -CONTOUR - halo, HALO_ALPHA, 0);
    // Reperes cardinaux : petit trait vers l'interieur, au milieu de chaque cote.
    const length = Math.min(TICK_LENGTH, room);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const nx = Math.round(Math.cos(a));
      const nz = Math.round(Math.sin(a));
      const px = nx * shape.halfW;
      const pz = nz * shape.halfD;
      const tx = -nz * (TICK_WIDTH / 2);
      const tz = nx * (TICK_WIDTH / 2);
      const base = positions.length / 3;
      const inX = -nx * (CONTOUR + length);
      const inZ = -nz * (CONTOUR + length);
      positions.push(px, 0, pz, px, 0, pz, px, 0, pz, px, 0, pz);
      offsets.push(-nx * CONTOUR + tx, 0, -nz * CONTOUR + tz, -nx * CONTOUR - tx, 0, -nz * CONTOUR - tz, inX + tx * 0.5, 0, inZ + tz * 0.5, inX - tx * 0.5, 0, inZ - tz * 0.5);
      colors.push(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.85, 1, 1, 1, 0.85);
      indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('ringOffset', new THREE.Float32BufferAttribute(offsets, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

const flatGeometries = new Map<string, THREE.BufferGeometry>();

/** Geometrie PARTAGEE de la forme (cache par dimensions au centieme et par role) : a ne jamais liberer. */
export function ringGeometry(shape: RingShape, role: RingRole = 'selected'): THREE.BufferGeometry {
  const key = `${shape.halfW.toFixed(2)}|${shape.halfD.toFixed(2)}|${shape.corner.toFixed(2)}|${role}`;
  let geometry = flatGeometries.get(key);
  if (!geometry) {
    geometry = buildGeometry(shape, role);
    flatGeometries.set(key, geometry);
  }
  return geometry;
}

/**
 * Geometrie PROPRE d'un objet fixe (batiment, ressource), DRAPEE sur le relief : chaque sommet prend la
 * hauteur du sol sous lui, relative au centre (x, z) ; la rotation `rotationY` de l'emprise est cuite dans les
 * sommets. A liberer par l'appelant (dispose) quand l'anneau change de cible. Sur une carte plate : identique
 * a la geometrie partagee.
 */
export function drapedRingGeometry(shape: RingShape, role: RingRole, x: number, z: number, rotationY = 0): THREE.BufferGeometry {
  const geometry = ringGeometry(shape, role).clone();
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const offset = geometry.getAttribute('ringOffset') as THREE.BufferAttribute;
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  const base = surfaceY(x, z);
  for (let i = 0; i < position.count; i++) {
    const lx = position.getX(i);
    const lz = position.getZ(i);
    // Meme convention que les emprises orientees (core/orientedBox.ts) : monde = centre + lx.(cos, -sin) + lz.(sin, cos).
    const wx = lx * cos + lz * sin;
    const wz = -lx * sin + lz * cos;
    position.setXYZ(i, wx, surfaceY(x + wx, z + wz) - base, wz);
    const ox = offset.getX(i);
    const oz = offset.getZ(i);
    offset.setXYZ(i, ox * cos + oz * sin, 0, -ox * sin + oz * cos);
  }
  position.needsUpdate = true;
  offset.needsUpdate = true;
  geometry.computeBoundingSphere();
  return geometry;
}

const materials = new Map<string, THREE.MeshBasicMaterial>();
const preparedMaterials = new WeakSet<THREE.Material>();

/** Rend un materiau d'anneau (partage ou clone) complet : repere prioritaire (profondeur de la scene relue,
 *  render/fogOfWar.ts) et epaisseur qui suit le zoom (decalage `ringOffset` x uRingZoom dans le shader de
 *  sommets). Idempotent ; un CLONE est a repasser ici (createRingMesh le fait) : clone() ne copie pas
 *  onBeforeCompile. Meme cle de programme pour tous : un seul programme de shader. */
function prepareRingMaterial(material: THREE.Material, biasScale: number): void {
  if (preparedMaterials.has(material)) return;
  preparedMaterials.add(material);
  makeOverlayDepthAware(material, biasScale);
  addRingZoom(material, 'groundRing');
}

/** Epaisseur qui suit le zoom : decalage `ringOffset` x uRingZoom dans le shader de sommets (apres le shader
 *  eventuellement deja pose, comme le test de profondeur des reperes). */
function addRingZoom(material: THREE.Material, cacheKey: string): void {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms['uRingZoom'] = ringZoomUniform;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 ringOffset;\nuniform float uRingZoom;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttransformed += ringOffset * uRingZoom;');
  };
  material.customProgramCacheKey = () => cacheKey;
}

/** Materiau d'anneau PROPRE a un marqueur anime (opacite et couleur modifiables), meme dessin que les anneaux.
 *  `masked` : test de profondeur des reperes (terrain connu : masque derriere un mur, une falaise) ; sinon aucun
 *  test de profondeur (case inexploree : un relief cache ne decoupe rien, render/moveOrderFeedback.ts). */
export function ownRingMaterial(color: number, role: RingRole, masked: boolean): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity: ROLE_OPACITY[role], depthWrite: false, depthTest: masked, side: THREE.DoubleSide });
  if (masked) prepareRingMaterial(material, 1);
  else addRingZoom(material, 'groundRingFree');
  return material;
}

/** Materiau PARTAGE d'un ton et d'un role (couleur libre : `color`), jamais modifie apres creation : changer
 *  l'aspect d'un anneau consiste a lui assigner un autre materiau. `biasScale` : part du biais de profondeur des
 *  reperes (1 : plaque au sol ; 0,1 : anneau d'unite, qui doit passer sous les pieds). */
export function ringMaterialOf(color: number, role: RingRole = 'selected', biasScale = 1): THREE.MeshBasicMaterial {
  const key = `${color}|${role}|${biasScale}`;
  let material = materials.get(key);
  if (!material) {
    material = new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity: ROLE_OPACITY[role], depthWrite: false, side: THREE.DoubleSide });
    // Complet des sa creation : un anneau change de materiau (ton) sans repasser par createRingMesh.
    prepareRingMaterial(material, biasScale);
    materials.set(key, material);
  }
  return material;
}

export function ringMaterial(tone: RingTone, role: RingRole = 'selected', biasScale = 1): THREE.MeshBasicMaterial {
  return ringMaterialOf(RING_TONE_COLORS[tone], role, biasScale);
}

/** Maillage d'anneau pret a poser : jamais touche par les raycasts (un indicateur n'agrandit pas la zone
 *  cliquable), repere prioritaire. `userData.groundRing` : son role (tests, outils). */
export function createRingMesh(geometry: THREE.BufferGeometry, material: THREE.Material, role: RingRole = 'selected', biasScale = 1): THREE.Mesh {
  prepareRingMaterial(material, biasScale);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.raycast = () => {};
  mesh.userData['groundRing'] = role;
  markGameplayOverlay(mesh, biasScale);
  return mesh;
}

/** Cible fixe d'un anneau (batiment, ressource, tas). */
export interface StaticRingTarget {
  /** Identite de la cible : la geometrie n'est reconstruite que si elle change. */
  key: string;
  x: number;
  z: number;
  shape: RingShape;
  rotationY?: number;
  tone: RingTone;
}

/**
 * Reserve d'anneaux d'OBJETS FIXES (batiments, ressources, tas) pour UN role : selection ou survol. Cycle de
 * vie unique : `sync` recoit a chaque image les cibles a montrer ; un anneau est cree a la demande, drape sur
 * le relief quand sa cible change, masque (jamais detruit) quand il ne sert plus. `pulseStartMs` : instant
 * (performance.now) du dernier VRAI evenement de selection du joueur — flash commun (selectionPulseScale).
 */
export class StaticRings {
  readonly group = new THREE.Group();
  private readonly rings: { mesh: THREE.Mesh; key: string }[] = [];

  constructor(private readonly role: RingRole) {}

  sync(targets: readonly StaticRingTarget[], pulseStartMs = -Infinity): void {
    const scale = this.role === 'selected' ? selectionPulseScale(performance.now() - pulseStartMs) : 1;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i]!;
      let ring = this.rings[i];
      if (!ring) {
        ring = { mesh: createRingMesh(ringGeometry(t.shape, this.role), ringMaterial(t.tone, this.role), this.role), key: '' };
        this.rings.push(ring);
        this.group.add(ring.mesh);
      }
      const key = `${t.key}|${t.x.toFixed(3)}|${t.z.toFixed(3)}|${t.shape.halfW.toFixed(2)}|${t.shape.halfD.toFixed(2)}|${(t.rotationY ?? 0).toFixed(3)}`;
      if (ring.key !== key) {
        if (ring.key !== '') ring.mesh.geometry.dispose();
        ring.mesh.geometry = drapedRingGeometry(t.shape, this.role, t.x, t.z, t.rotationY ?? 0);
        ring.mesh.position.set(t.x, surfaceY(t.x, t.z) + RING_LIFT, t.z);
        ring.key = key;
      }
      ring.mesh.material = ringMaterial(t.tone, this.role);
      ring.mesh.scale.set(scale, 1, scale);
      ring.mesh.visible = true;
    }
    for (let i = targets.length; i < this.rings.length; i++) this.rings[i]!.mesh.visible = false;
  }
}

/**
 * Anneau d'une CIBLE D'ORDRE ou d'un retour d'action sur un objet fixe (depot vise, batiment a reparer,
 * source d'un ordre de recolte) : ton `order`, fixe tant qu'un ordre MANUEL dure (`setTarget`), bref pulse a
 * l'acceptation de l'ordre (`pulse`), visible meme si l'ordre s'acheve aussitot. Jamais allume par un
 * comportement automatique.
 */
const ORDER_PULSE_SECONDS = 0.45;

export interface OrderRingTarget {
  x: number;
  z: number;
  shape: RingShape;
  rotationY?: number;
}

export class OrderTargetRing {
  readonly mesh: THREE.Mesh;
  private ordered: OrderRingTarget | null = null;
  private pulsed: OrderRingTarget | null = null;
  private pulseLeft = 0;
  private key = '';
  private readonly material: THREE.MeshBasicMaterial;

  constructor() {
    this.material = ringMaterial('order').clone();
    this.mesh = createRingMesh(ringGeometry(circleShape(1)), this.material);
    // Cible d'ordre, pas une selection (tests, outils).
    this.mesh.userData['groundRing'] = 'order';
    this.mesh.visible = false;
  }

  /** Cible d'un ordre manuel en cours, null sinon. */
  setTarget(target: OrderRingTarget | null): void {
    this.ordered = target;
  }

  /** Bref pulse (ordre accepte). */
  pulse(target: OrderRingTarget): void {
    this.pulsed = target;
    this.pulseLeft = ORDER_PULSE_SECONDS;
  }

  animate(realDt: number): void {
    if (this.pulseLeft > 0) this.pulseLeft = Math.max(0, this.pulseLeft - realDt);
    const target = this.pulseLeft > 0 ? this.pulsed : this.ordered;
    this.mesh.visible = target !== null;
    if (!target) return;
    const key = `${target.x.toFixed(3)}|${target.z.toFixed(3)}|${target.shape.halfW.toFixed(2)}|${target.shape.halfD.toFixed(2)}|${target.shape.corner.toFixed(2)}|${(target.rotationY ?? 0).toFixed(3)}`;
    if (key !== this.key) {
      if (this.key !== '') this.mesh.geometry.dispose();
      this.mesh.geometry = drapedRingGeometry(target.shape, 'selected', target.x, target.z, target.rotationY ?? 0);
      this.mesh.position.set(target.x, surfaceY(target.x, target.z) + RING_LIFT + 0.01, target.z);
      this.key = key;
    }
    const bump = this.pulseLeft > 0 ? Math.sin((1 - this.pulseLeft / ORDER_PULSE_SECONDS) * Math.PI) : 0;
    const s = 1 + 0.25 * bump;
    this.mesh.scale.set(s, 1, s);
    this.material.opacity = Math.min(1, 0.85 + 0.15 * bump);
  }
}
