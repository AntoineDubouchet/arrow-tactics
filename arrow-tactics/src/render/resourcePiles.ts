import * as THREE from 'three';
import type { ResourceCargo } from '../data/resources';
import { applyContactShading } from './contactMap';

/**
 * Sac porte par les unites economiques (Heros, Villageois) : planches, cailloux et baies selon leur cargo. Rendu
 * seulement. Les PETITS TAS AU SOL (vues, eclats, anneaux, ramassage) que ce module dessinait aussi sont retires
 * le 2026-11-23 (G69 puis G70) ; nom de fichier historique. Geometrie procedurale low-poly, formes stables (graine
 * fixe), sans Math.random.
 */
const WOOD_COLORS = [0x9a6a3c, 0x7c5230, 0xb07d4a];
const STONE_COLORS = [0x8d8a84, 0x77746f, 0xa09d97];

const plankGeometry = new THREE.BoxGeometry(1, 1, 1);
const stoneGeometry = new THREE.IcosahedronGeometry(1, 0);
const materials = new Map<number, THREE.MeshStandardMaterial>();

function material(color: number): THREE.MeshStandardMaterial {
  let m = materials.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, flatShading: true });
    // Ombre de contact et voile de brume (render/contactMap.ts, rendu officiel 2026-11-07).
    applyContactShading(m);
    materials.set(color, m);
  }
  return m;
}

/** Suite pseudo-aleatoire stable (mulberry32). */
function seeded(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Contenu du sac : `pieces` planches croisees ou cailloux empiles. */
function buildBundleModel(resource: 'wood' | 'stone', pieces: number, seed: number): THREE.Group {
  const rand = seeded(seed);
  const group = new THREE.Group();
  if (resource === 'wood') {
    for (let i = 0; i < pieces; i++) {
      const plank = new THREE.Mesh(plankGeometry, material(WOOD_COLORS[i % WOOD_COLORS.length]!));
      const layer = Math.floor(i / 2);
      plank.scale.set(0.62 + rand() * 0.14, 0.05, 0.11);
      plank.position.set((i % 2 === 0 ? -0.07 : 0.07) + (rand() - 0.5) * 0.04, 0.03 + layer * 0.055, (rand() - 0.5) * 0.08);
      plank.rotation.y = (layer % 2 === 0 ? 0.35 : -0.55) + (rand() - 0.5) * 0.3;
      plank.castShadow = true;
      group.add(plank);
    }
  } else {
    for (let i = 0; i < pieces; i++) {
      const stone = new THREE.Mesh(stoneGeometry, material(STONE_COLORS[i % STONE_COLORS.length]!));
      const r = 0.09 + rand() * 0.06;
      const a = (i / pieces) * Math.PI * 2 + rand();
      const ring = i === 0 ? 0 : 0.13;
      stone.scale.set(r * 1.2, r * 0.8, r);
      stone.position.set(Math.cos(a) * ring, r * 0.6 + (i === 0 ? 0.04 : 0), Math.sin(a) * ring);
      stone.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      stone.castShadow = true;
      group.add(stone);
    }
  }
  return group;
}

/**
 * Sac du Heros (2026-11-02, remplace le ballot pose sur la racine de la vue,
 * qui flottait derriere lui) : sac de toile ATTACHE a l'os du dos du modele
 * riggé, donc entraine par toutes les animations (repos, course, attaque,
 * travail, mort) ; planches et cailloux depassent de son ouverture selon le
 * contenu ; le sac grossit un peu avec la charge. Masque quand le sac est
 * vide. Place une fois, dans l'espace du modele au repos (dos = -Z glTF,
 * convention des modeles Toon), puis rigide sur l'os. Rendu seulement.
 */
const BAG_BONES = ['Bip001_Spine2', 'Bip001_Spine1', 'Bip001_Spine', 'mixamorigSpine2', 'mixamorigSpine1', 'mixamorigSpine'];
const BAG_COLOR = 0x8a6a45;
/** Sac porte (non vide) : 25 % plus gros que la taille de 2026-11-02 matin. */
const BAG_CARRY_SCALE = 1.25;
const BAG_TIE_COLOR = 0x5b4128;
const bagGeometry = new THREE.IcosahedronGeometry(1, 1);
const tieGeometry = new THREE.CylinderGeometry(0.42, 0.55, 0.35, 7);
/** Baies portees (2026-11-22, G64) : quelques billes rouges au sommet du sac, meme materiau que le sac. */
const CARRIED_BERRY_COLOR = 0xc8203c;
const carriedBerryGeometry = new THREE.IcosahedronGeometry(0.26, 0);

interface HeroBag {
  /** Rigide sur l'os (matrice locale fixe), mis a l'echelle de la charge. */
  root: THREE.Group;
  sack: THREE.Group;
  contents: THREE.Group;
  /** Taille du sac vide (proportionnelle au personnage). */
  base: number;
  key: string;
}

/** Os du dos et matrice locale qui pose le sac au repos (null : modele sans
 *  squelette connu, le sac reste alors sur la racine de la vue). */
function bagMount(view: THREE.Object3D): { bone: THREE.Object3D; local: THREE.Matrix4; size: number } | null {
  let skinned: THREE.SkinnedMesh | null = null;
  view.traverse((o) => {
    if (!skinned && (o as THREE.SkinnedMesh).isSkinnedMesh) skinned = o as THREE.SkinnedMesh;
  });
  const mesh = skinned as THREE.SkinnedMesh | null;
  if (!mesh) return null;
  const index = BAG_BONES.map((name) => mesh.skeleton.bones.findIndex((b) => b.name === name)).find((i) => i >= 0);
  if (index === undefined) return null;
  const bone = mesh.skeleton.bones[index]!;
  // Espace du modele (geometrie) : position de l'os au repos, taille du personnage.
  const toGeometry = mesh.bindMatrix.clone().invert();
  const restBone = mesh.skeleton.boneInverses[index]!.clone().invert();
  const spine = new THREE.Vector3().setFromMatrixPosition(restBone).applyMatrix4(toGeometry);
  mesh.geometry.computeBoundingBox();
  const height = mesh.geometry.boundingBox!.max.y - mesh.geometry.boundingBox!.min.y;
  // Sac plus gros et plus franchement pose sur le dos (2026-11-02, Heros a
  // l'echelle 1,4) : taille relative au personnage, colle a l'os du dos.
  const size = height * 0.12;
  const place = new THREE.Matrix4().makeTranslation(spine.x, spine.y + size * 0.25, spine.z - height * 0.125);
  const local = mesh.skeleton.boneInverses[index]!.clone().multiply(mesh.bindMatrix).multiply(place);
  return { bone, local, size };
}

function buildHeroBag(view: THREE.Object3D): HeroBag {
  const mount = bagMount(view);
  const size = mount?.size ?? 0.17;
  const root = new THREE.Group();
  if (mount) {
    root.matrixAutoUpdate = false;
    root.matrix.copy(mount.local);
    mount.bone.add(root);
  } else {
    root.position.set(0, 0.85, -0.25);
    view.add(root);
  }
  const sack = new THREE.Group();
  sack.scale.setScalar(size);
  const body = new THREE.Mesh(bagGeometry, material(BAG_COLOR));
  body.scale.set(1, 1.15, 0.72);
  body.castShadow = true;
  const tie = new THREE.Mesh(tieGeometry, material(BAG_TIE_COLOR));
  tie.position.y = 1.12;
  const contents = new THREE.Group();
  contents.position.y = 1.2;
  sack.add(body, tie, contents);
  root.add(sack);
  root.visible = false;
  return { root, sack, contents, base: size, key: '' };
}

/** Sac d'une unite selon son cargo economique (Entity.cargo, 2026-11-03 :
 *  bois, pierre, or extrait ; nourriture depuis le 2026-11-22, G64) ; l'inventaire RPG n'y apparait jamais. */
export function updateCarryBundle(view: THREE.Object3D, cargo: ResourceCargo | undefined): void {
  let bag = view.userData['heroBag'] as HeroBag | undefined;
  const wood = cargo?.wood ?? 0;
  const stone = (cargo?.stone ?? 0) + (cargo?.minedGold ?? 0);
  const food = cargo?.food ?? 0;
  if (wood + stone + food === 0) {
    if (bag) bag.root.visible = false;
    return;
  }
  if (!bag) {
    bag = buildHeroBag(view);
    view.userData['heroBag'] = bag;
  }
  bag.root.visible = true;
  const key = `${Math.min(wood, 3)},${Math.min(stone, 3)},${Math.min(food, 3)}`;
  if (bag.key === key) return;
  bag.key = key;
  // Plus le sac est plein, plus il est gros (capacite 6) ; +25 % des qu'il
  // porte quelque chose (2026-11-02, demande d'Antoine : BAG_CARRY_SCALE).
  bag.sack.scale.setScalar(bag.base * BAG_CARRY_SCALE * (0.85 + 0.05 * Math.min(6, wood + stone + food)));
  bag.contents.clear();
  if (wood > 0) {
    const planks = buildBundleModel('wood', Math.min(wood, 3) + 1, 7);
    planks.scale.setScalar(1.9);
    planks.rotation.set(0.25, 0.4, Math.PI / 2.3);
    planks.position.set(-0.2, 0.2, 0);
    bag.contents.add(planks);
  }
  if (stone > 0) {
    const stones = buildBundleModel('stone', Math.min(stone, 3) + 1, 11);
    stones.scale.setScalar(1.6);
    stones.position.set(0.25, -0.05, 0);
    bag.contents.add(stones);
  }
  if (food > 0) {
    const n = Math.min(food, 3) + 2;
    for (let i = 0; i < n; i++) {
      const berry = new THREE.Mesh(carriedBerryGeometry, material(CARRIED_BERRY_COLOR));
      const a = (i / n) * Math.PI * 2;
      berry.position.set(Math.cos(a) * 0.3, 0.05 + (i % 2) * 0.18, Math.sin(a) * 0.3 + 0.1);
      berry.castShadow = true;
      bag.contents.add(berry);
    }
  }
}
