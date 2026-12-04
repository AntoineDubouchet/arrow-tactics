import * as THREE from 'three';
import { obstacleCenter, TILE, type ObstacleDef } from '../config/constants';
import { BERRY_BUSH_PROP_MODEL, FISH_SCHOOL_PROP_MODEL } from '../config/resourceNodes';
import { createFishSchool } from './fishSchools';
import { cloneScaledTo, createMissingModelPlaceholder, isLazyModel, type EnvironmentAssets } from './assetLibrary';
import { isTreePropModel, TREE_VISUAL_SCALE } from './trees';
import { ambiance } from './ambiance';

/**
 * Prop independant : un seul modele .glb (buche, souche, champignon,
 * buisson, fleur, cactus, feu de camp, statue, pot, panneau, tente — voir
 * assetLibrary.ts, PROP_MODELS), mis a l'echelle sur sa LARGEUR pour tenir
 * dans l'emprise (comme un rocher), pas sur sa hauteur (comme un arbre) : la
 * plupart de ces modeles sont plus larges/bas que hauts, un calage sur la
 * hauteur les ferait deborder de leur case.
 */
export function createPropObstacle(def: ObstacleDef, assets: EnvironmentAssets, random: () => number): THREE.Group {
  const width = def.tilesX * TILE;
  const depth = def.tilesZ * TILE;
  const { x: centerX, z: centerZ } = obstacleCenter(def);
  // Banc de poissons (2026-12-04) : poissons et rides proceduraux, animes a l'affichage (render/fishSchools.ts).
  if (def.propModel === FISH_SCHOOL_PROP_MODEL) {
    const school = createFishSchool(Math.min(width, depth) * (def.scale ?? 1), random);
    school.position.x += centerX;
    school.position.z += centerZ;
    return school;
  }
  if (def.propModel === BERRY_BUSH_PROP_MODEL || def.propModel === BERRY_BUSH_EMPTY_MODEL) {
    const bush = createBerryBush(Math.min(width, depth) * 0.85 * (def.scale ?? 1), def.propModel === BERRY_BUSH_PROP_MODEL, random);
    bush.rotation.y = def.rotationY ?? random() * Math.PI * 2;
    bush.position.x += centerX;
    bush.position.z += centerZ;
    return bush;
  }
  // Arbre isole KayKit : meme agrandissement que les autres arbres.
  const treeScale = isTreePropModel(def.propModel) ? TREE_VISUAL_SCALE : 1;
  const footprint = Math.min(width, depth) * 0.85 * (def.scale ?? 1) * treeScale;

  const prototype = assets.propsByName[def.propModel ?? ''];
  if (!prototype && isLazyModel(def.propModel ?? '')) {
    // Modele a la demande pas encore charge (voir ensureModels).
    const placeholder = createMissingModelPlaceholder(width, depth);
    placeholder.position.set(centerX, 0, centerZ);
    return placeholder;
  }
  if (!prototype) throw new Error(`Prop inconnu : ${def.propModel}`);

  const prop = cloneScaledTo(prototype, footprint, 'width');
  prop.rotation.y = def.rotationY ?? random() * Math.PI * 2;
  prop.position.x += centerX;
  prop.position.z += centerZ;
  return prop;
}

/**
 * Buisson de baies (2026-11-22, G64 ; passe visuelle du 2026-11-23). Aucun modele de buisson de baies dans les assets
 * du projet (Kenney Nature Kit : plantes a feuilles pointues, sombres, proches des decors ; KayKit : rien) : il reste
 * PROCEDURAL, dans le style low-poly du jeu, mais travaille :
 *  - feuillage en six volumes a facettes irreguliers (jamais des spheres parfaites), plus sombres au pied et au
 *    coeur, plus clairs et plus chauds sur le dessus : le buisson garde du relief vu de haut, a la hauteur de jeu ;
 *  - une jupe sombre au ras du sol, qui l'ancre dans l'herbe ;
 *  - baies en GRAPPES de quatre (une devant, trois autour), rouge vif, posees sur le dessus et les flancs : on lit
 *    des grappes de fruits et non des points epars ;
 *  - TROIS silhouettes (ronde, large a deux bosses, haute et dissymetrique), tirees de la graine d'aspect du decor,
 *    tournees et legerement redimensionnees : un groupe de buissons ne se repete pas.
 * Buisson VIDE (`withBerries` faux, decor d'une source epuisee, BERRY_BUSH_EMPTY_MODEL) : meme silhouette amaigrie
 * (quatre volumes, plus petits), feuillage olive terne, AUCUNE baie, brindilles nues qui depassent : il se lit
 * comme deja cueilli.
 *
 * Rendu : UNE geometrie fusionnee par silhouette et par etat (couleurs par sommet), UN materiau pour tous les
 * buissons (donc un seul programme de shader, pleins et vides : aucune compilation a la premiere source epuisee) ;
 * un buisson = un maillage, instancie par morceau de carte (render/decorInstancing.ts) : 1 appel de dessin par
 * silhouette et par morceau, contre 2 avant pour 20 maillages par buisson. Emprise inchangee (0,85 case, rayon du
 * feuillage <= 0,45 case) : quantites, positions, recolte et traversabilite ne dependent pas de ce fichier.
 */
export const BERRY_BUSH_EMPTY_MODEL = 'berry_bush_empty';
const EMPTY_BUSH_SCALE = 0.84;

interface BushBlob { x: number; y: number; z: number; r: number }
/** Silhouettes (unites d'un buisson de 0,85 case de large). */
const BUSH_VARIANTS: readonly (readonly BushBlob[])[] = [
  // Ronde, en dome.
  [{ x: 0, y: 0.29, z: 0, r: 0.3 }, { x: 0.21, y: 0.2, z: 0.04, r: 0.22 }, { x: -0.13, y: 0.19, z: 0.18, r: 0.21 }, { x: -0.1, y: 0.2, z: -0.19, r: 0.22 }, { x: 0.1, y: 0.37, z: -0.12, r: 0.17 }, { x: -0.06, y: 0.41, z: 0.07, r: 0.16 }],
  // Large, deux bosses.
  [{ x: -0.12, y: 0.26, z: 0, r: 0.27 }, { x: 0.16, y: 0.24, z: 0.03, r: 0.25 }, { x: 0.02, y: 0.18, z: 0.22, r: 0.2 }, { x: 0.03, y: 0.19, z: -0.21, r: 0.2 }, { x: -0.27, y: 0.16, z: 0.1, r: 0.16 }, { x: 0.29, y: 0.15, z: -0.08, r: 0.15 }],
  // Haute, dissymetrique.
  [{ x: 0, y: 0.33, z: 0, r: 0.26 }, { x: 0.14, y: 0.2, z: 0.14, r: 0.22 }, { x: -0.18, y: 0.2, z: 0.05, r: 0.22 }, { x: 0.02, y: 0.18, z: -0.2, r: 0.21 }, { x: 0.05, y: 0.5, z: 0, r: 0.15 }, { x: -0.12, y: 0.42, z: -0.08, r: 0.14 }],
];
// Proposition d'essai `?ambiance=` (render/ambiance.ts, `berryLeaves`) : feuillage du buisson ; baies inchangees.
const BERRY_LEAVES = ambiance()?.berryLeaves;
const LEAF_DARK = new THREE.Color(BERRY_LEAVES?.full[0] ?? 0x2f6e2f);
const LEAF_MID = new THREE.Color(BERRY_LEAVES?.full[1] ?? 0x4f9a3c);
const LEAF_LIGHT = new THREE.Color(BERRY_LEAVES?.full[2] ?? 0x86c24a);
const EMPTY_DARK = new THREE.Color(BERRY_LEAVES?.empty[0] ?? 0x5a6032);
const EMPTY_MID = new THREE.Color(BERRY_LEAVES?.empty[1] ?? 0x848a48);
const EMPTY_LIGHT = new THREE.Color(BERRY_LEAVES?.empty[2] ?? 0xaaae5e);
const BERRY_BRIGHT = new THREE.Color(BERRY_LEAVES?.berries[0] ?? 0xe8243f);
const BERRY_DEEP = new THREE.Color(BERRY_LEAVES?.berries[1] ?? 0xa8122b);
const TWIG_COLOR = new THREE.Color(0x6b4a2e);
const BERRY_RADIUS = 0.058;

/** Un seul materiau pour tous les buissons, pleins et vides. */
let bushMaterial: THREE.MeshStandardMaterial | null = null;
const bushGeometries = new Map<string, THREE.BufferGeometry>();

/** Suite pseudo-aleatoire stable (mulberry32) : la forme d'une silhouette ne depend que de son numero. */
function bushRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bruit stable d'une direction (memes sommets dedoubles -> meme valeur : aucune fissure). */
function directionNoise(x: number, y: number, z: number, seed: number): number {
  const h = Math.sin(Math.round(x * 50) * 12.9898 + Math.round(y * 50) * 78.233 + Math.round(z * 50) * 37.719 + seed * 4.123) * 43758.5453;
  return h - Math.floor(h);
}

interface MeshBuffers { positions: number[]; colors: number[] }

/** Ajoute une geometrie (non indexee) transformee, coloree par sommet. */
function appendGeometry(out: MeshBuffers, source: THREE.BufferGeometry, matrix: THREE.Matrix4, color: (x: number, y: number, z: number) => THREE.Color): void {
  const position = source.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(matrix);
    const c = color(v.x, v.y, v.z);
    out.positions.push(v.x, v.y, v.z);
    out.colors.push(c.r, c.g, c.b);
  }
}

function buildBushGeometry(variant: number, withBerries: boolean): THREE.BufferGeometry {
  const rand = bushRandom(1000 + variant * 17 + (withBerries ? 0 : 7));
  const blobs = withBerries ? BUSH_VARIANTS[variant]! : BUSH_VARIANTS[variant]!.slice(0, 4);
  const out: MeshBuffers = { positions: [], colors: [] };
  const sphere = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
  const berry = new THREE.IcosahedronGeometry(1, 0).toNonIndexed();
  const dark = withBerries ? LEAF_DARK : EMPTY_DARK;
  const mid = withBerries ? LEAF_MID : EMPTY_MID;
  const light = withBerries ? LEAF_LIGHT : EMPTY_LIGHT;
  const top = Math.max(...blobs.map((b) => b.y + b.r));
  const tint = new THREE.Color();
  const m = new THREE.Matrix4();
  // Jupe sombre au ras du sol.
  m.compose(new THREE.Vector3(0, 0.07, 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 3), new THREE.Vector3(0.36, 0.09, 0.36));
  appendGeometry(out, sphere, m, () => tint.copy(dark).multiplyScalar(0.82));
  // Feuillage : volumes irreguliers, degrades du pied (sombre) au dessus (clair).
  blobs.forEach((b, i) => {
    const r = b.r * (withBerries ? 1 : 0.86);
    const lump = sphere.clone();
    const p = lump.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
      const f = 0.86 + 0.26 * directionNoise(x, y, z, variant * 10 + i);
      p.setXYZ(k, x * f, y * f * 0.9, z * f);
    }
    m.compose(new THREE.Vector3(b.x, b.y, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 0.5, rand() * 6.28, rand() * 0.5)), new THREE.Vector3(r, r, r));
    const warm = 0.9 + rand() * 0.2;
    appendGeometry(out, lump, m, (x, y, z) => {
      const h = Math.min(1, Math.max(0, y / top));
      // Coeur du buisson plus sombre que son pourtour.
      const rim = Math.min(1, Math.hypot(x, z) / 0.4);
      const k = Math.min(1, h * 0.85 + rim * 0.2);
      if (k < 0.5) tint.copy(dark).lerp(mid, k / 0.5);
      else tint.copy(mid).lerp(light, (k - 0.5) / 0.5);
      return tint.multiplyScalar(warm);
    });
    lump.dispose();
  });
  if (withBerries) {
    // Grappes : une par volume, sur le dessus ou le flanc, quatre baies serrees.
    const golden = Math.PI * (3 - Math.sqrt(5));
    blobs.forEach((b, i) => {
      const clusters = i < 2 ? 2 : 1;
      for (let c = 0; c < clusters; c++) {
        const up = 0.3 + 0.55 * rand();
        const ring = Math.sqrt(1 - up * up);
        const a = (i * 2 + c) * golden + rand() * 0.8;
        const n = new THREE.Vector3(Math.cos(a) * ring, up, Math.sin(a) * ring);
        const center = new THREE.Vector3(b.x, b.y, b.z).addScaledVector(n, b.r * 0.97);
        // Repere de la grappe : tangentes autour de la normale.
        const t1 = new THREE.Vector3(-n.z, 0, n.x).normalize();
        const t2 = new THREE.Vector3().crossVectors(n, t1);
        const spots: [number, number, number, boolean][] = [[0, 0, 0.6, true], [1, 0, 0, false], [-0.5, 0.87, 0, false], [-0.5, -0.87, 0, true]];
        for (const [u, v, lift, bright] of spots) {
          const size = BERRY_RADIUS * (0.85 + rand() * 0.3);
          const at = center.clone().addScaledVector(t1, u * BERRY_RADIUS * 1.05).addScaledVector(t2, v * BERRY_RADIUS * 1.05).addScaledVector(n, lift * BERRY_RADIUS);
          m.compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3)), new THREE.Vector3(size, size, size));
          const base = bright ? BERRY_BRIGHT : BERRY_DEEP;
          appendGeometry(out, berry, m, (_x, y) => tint.copy(base).multiplyScalar(y > at.y ? 1.12 : 0.9));
        }
      }
    });
  } else {
    // Brindilles nues : le buisson a ete cueilli.
    const twig = new THREE.CylinderGeometry(0.016, 0.032, 1, 4).toNonIndexed();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rand();
      const lean = 0.35 + rand() * 0.55;
      const length = 0.32 + rand() * 0.2;
      const dir = new THREE.Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize();
      const foot = new THREE.Vector3(Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12);
      m.compose(foot.clone().addScaledVector(dir, length / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(1, length, 1));
      appendGeometry(out, twig, m, () => TWIG_COLOR);
    }
    twig.dispose();
  }
  sphere.dispose();
  berry.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(out.colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

function createBerryBush(footprint: number, withBerries: boolean, random: () => number): THREE.Group {
  const variant = Math.min(BUSH_VARIANTS.length - 1, Math.floor(random() * BUSH_VARIANTS.length));
  const key = `${variant}|${withBerries}`;
  let geometry = bushGeometries.get(key);
  if (!geometry) {
    geometry = buildBushGeometry(variant, withBerries);
    bushGeometries.set(key, geometry);
  }
  bushMaterial ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, flatShading: true });
  const bush = new THREE.Group();
  const mesh = new THREE.Mesh(geometry, bushMaterial);
  // Taille : celle de l'emprise, a quelques pour cent pres (jamais au-dela de la case).
  mesh.scale.setScalar((footprint / 0.85) * (withBerries ? 1 : EMPTY_BUSH_SCALE) * (0.94 + random() * 0.1));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  bush.add(mesh);
  return bush;
}
