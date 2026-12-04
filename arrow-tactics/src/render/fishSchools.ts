import * as THREE from 'three';

/**
 * BANC DE POISSONS (2026-12-04, demande d'Antoine : nouvelle source de nourriture dans les rivieres,
 * config/resourceNodes.ts FISH_SCHOOL_PROP_MODEL). Aucun modele de poisson dans les assets du projet : decor
 * PROCEDURAL low-poly, rendu seulement :
 *  - SIX poissons sombres a fleur d'eau (silhouettes plates, losange et queue en V), qui tournent lentement en rond
 *    autour du centre de la case, chacun a son rayon, sa vitesse et son sens, avec un battement de queue ;
 *  - DEUX rides claires qui s'elargissent en boucle, decalees : le banc se repere de loin sur l'eau.
 * Animation a l'affichage (onBeforeRender du maillage, horloge de la page) : rien n'est calcule pour un banc hors de
 * l'ecran ou pas encore explore. Les deux maillages sont instancies (6 et 2 instances) : le decor n'est pas fusionne
 * par render/decorInstancing.ts (il garde ses objets), deux appels de dessin par banc a l'ecran. Geometries et
 * materiaux partages par tous les bancs (deux programmes de shader au plus). Hasard cosmetique (`random`, graine
 * d'aspect du decor) : la simulation n'en depend pas.
 */

/** Rayon (cases) du cercle ou nagent les poissons ; la case fait 1. */
const SWIM_RADIUS = 0.38;
const FISH_COUNT = 6;
const RIPPLE_COUNT = 2;
/** Duree (s) d'une ride, de sa naissance a son plus grand rayon. */
const RIPPLE_PERIOD = 2.6;
/** Hauteur au-dessus de la surface de l'eau (evite le scintillement avec le sol). */
const LIFT = 0.025;

let fishGeometry: THREE.BufferGeometry | null = null;
let rippleGeometry: THREE.BufferGeometry | null = null;
let fishMaterial: THREE.Material | null = null;
let rippleMaterial: THREE.Material | null = null;

/** Silhouette d'un poisson, a plat (plan XZ), tete vers +X : corps fusele un peu bombe, petite queue en V. Longueur
 *  0,32 case (0,2 au premier essai : des etoiles a peine visibles au zoom habituel). */
function buildFishGeometry(): THREE.BufferGeometry {
  const L = 0.24, W = 0.05, T = 0.075;
  const p = [
    // corps : tete (L/2), flancs, croupion (-L/2), dos bombe au centre
    L * 0.55, 0, 0, 0.0, 0.012, W, -L * 0.45, 0, 0,
    L * 0.55, 0, 0, -L * 0.45, 0, 0, 0.0, 0.012, -W,
    // queue en V
    -L * 0.4, 0, 0, -L * 0.45 - T, 0, W * 0.8, -L * 0.45 - T * 0.6, 0, 0,
    -L * 0.4, 0, 0, -L * 0.45 - T * 0.6, 0, 0, -L * 0.45 - T, 0, -W * 0.8,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

function sharedResources(): { fishGeometry: THREE.BufferGeometry; rippleGeometry: THREE.BufferGeometry; fishMaterial: THREE.Material; rippleMaterial: THREE.Material } {
  fishGeometry ??= buildFishGeometry();
  rippleGeometry ??= new THREE.RingGeometry(0.92, 1, 20, 1).rotateX(-Math.PI / 2);
  // Ombres sombres sous la surface : un peu transparentes, sans ecrire la profondeur (l'eau reste lisible).
  fishMaterial ??= new THREE.MeshBasicMaterial({ color: 0x15232b, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide });
  rippleMaterial ??= new THREE.MeshBasicMaterial({ color: 0xe8f4f6, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  return { fishGeometry, rippleGeometry, fishMaterial, rippleMaterial };
}

interface Swimmer {
  phase: number;
  radius: number;
  /** Radians par seconde, signe = sens de rotation. */
  speed: number;
  wobble: number;
  scale: number;
}

/** Banc de poissons pose au centre de sa case (origine du groupe ; placeObstacleMesh le monte a la surface). */
export function createFishSchool(scale: number, random: () => number): THREE.Group {
  const r = sharedResources();
  const group = new THREE.Group();
  group.name = 'banc-de-poissons';
  const dir = random() < 0.5 ? 1 : -1;
  const swimmers: Swimmer[] = [];
  for (let i = 0; i < FISH_COUNT; i++) {
    swimmers.push({
      phase: (i / FISH_COUNT) * Math.PI * 2 + (random() - 0.5) * 0.6,
      radius: SWIM_RADIUS * scale * (0.5 + random() * 0.5),
      // La plupart tournent dans le meme sens ; un sur six a contre-courant.
      speed: (0.55 + random() * 0.45) * (i === 5 ? -dir : dir),
      wobble: random() * Math.PI * 2,
      scale: scale * (0.8 + random() * 0.45),
    });
  }
  const fish = new THREE.InstancedMesh(r.fishGeometry, r.fishMaterial, FISH_COUNT);
  const ripples = new THREE.InstancedMesh(r.rippleGeometry, r.rippleMaterial, RIPPLE_COUNT);
  for (const m of [fish, ripples]) {
    m.castShadow = false;
    m.receiveShadow = false;
    m.position.y = LIFT;
    m.renderOrder = 2;
  }
  // Boite de culling fixe : tout le cercle de nage (les matrices bougent a chaque image).
  const bound = new THREE.Sphere(new THREE.Vector3(0, 0, 0), SWIM_RADIUS * scale * 1.2 + 0.3);
  fish.boundingSphere = bound;
  ripples.boundingSphere = bound.clone();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const offset = random() * 100;
  const pose = (t: number): void => {
    swimmers.forEach((s, i) => {
      const a = s.phase + s.speed * t;
      const rr = s.radius * (1 + 0.18 * Math.sin(t * 0.7 + s.wobble));
      pos.set(Math.cos(a) * rr, 0.004 * i, Math.sin(a) * rr);
      // Cap tangent au cercle (tete vers l'avant de la nage), plus le battement de queue.
      const heading = -a - (s.speed > 0 ? Math.PI / 2 : -Math.PI / 2) + 0.18 * Math.sin(t * 7 + s.wobble);
      q.setFromAxisAngle(up, heading);
      sc.setScalar(s.scale);
      fish.setMatrixAt(i, m4.compose(pos, q, sc));
    });
    fish.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < RIPPLE_COUNT; i++) {
      const k = ((t / RIPPLE_PERIOD + i / RIPPLE_COUNT) % 1 + 1) % 1;
      pos.set(0, 0, 0);
      q.identity();
      sc.set(1, 1, 1).multiplyScalar((0.08 + 0.36 * k) * scale);
      ripples.setMatrixAt(i, m4.compose(pos, q, sc));
    }
    ripples.instanceMatrix.needsUpdate = true;
  };
  pose(offset);
  fish.onBeforeRender = () => pose(offset + performance.now() / 1000);
  group.add(fish, ripples);
  return group;
}
