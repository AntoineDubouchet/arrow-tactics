import * as THREE from 'three';

/**
 * Petits constructeurs de mesh partages par render/board.ts : une seule cache
 * de materiaux unis, une seule facon de fabriquer une boite (decor simple,
 * type buisson ou caillou) ou une boite texturee (sol), pour ne jamais
 * dupliquer cette logique. Rochers et arbres ne sont plus generes ici : ce
 * sont de vrais modeles .glb clones (voir render/assetLibrary.ts).
 */

const materials = new Map<number, THREE.Material>();

/**
 * Transformations figees d'un decor STATIQUE (2026-11-18, grand monde : ~10 000 objets du plateau
 * recomposaient leur matrice a chaque image, ~10 ms par image sur 420 x 420). Matrices calculees une
 * fois, `matrixAutoUpdate` coupe : three.js ne les recalcule plus (la scene ne force plus ses
 * descendants, Renderer). Une branche qui contient un squelette (Bone, SkinnedMesh) garde sa mise a
 * jour automatique. Un objet ajoute ensuite garde la sienne (mise a jour par defaut).
 */
export function freezeStaticTransforms(root: THREE.Object3D): void {
  const animated = (o: THREE.Object3D): boolean => {
    let found = false;
    o.traverse((c) => { if ((c as THREE.Bone).isBone || (c as THREE.SkinnedMesh).isSkinnedMesh) found = true; });
    return found;
  };
  const freeze = (o: THREE.Object3D): void => {
    if (!animated(o)) {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    }
    for (const c of o.children) freeze(c);
  };
  root.updateMatrixWorld(true);
  freeze(root);
}

/** Sous-arbres scelles a recalculer au prochain parcours (markStaticSubtreeDirty). */
const staticDirty = new WeakSet<THREE.Object3D>();

/**
 * Sous-arbre STATIQUE scelle (2026-11-21, KI-88) : Object3D.updateMatrixWorld (three 0.185) visite tous
 * les descendants a chaque appel, meme figes (freezeStaticTransforms : plus de calcul, mais toujours
 * parcourus) ; sur le monde x20, le sol (~3 300 morceaux) et les paquets de decors (~6 300) faisaient
 * l'essentiel des ~22 600 objets visites a chaque image. Scelle, le sous-arbre n'est plus parcouru :
 * ses matrices monde restent celles du dernier parcours. Il l'est de nouveau, une fois, quand
 * markStaticSubtreeDirty a ete appele (enfant ajoute, retire ou deplace) ou quand le parent force la
 * mise a jour (`force` : le parent a bouge). `updateWorldMatrix` et `getWorldPosition` ne sont pas
 * concernes. Refuse (renvoie faux) un sous-arbre qui contient un objet anime (squelette) ou a mise a
 * jour automatique : seul un sous-arbre deja fige, ou gere par son proprietaire, est scelle.
 */
export function sealStaticSubtree(root: THREE.Object3D): boolean {
  let animated = false;
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone || (o as THREE.SkinnedMesh).isSkinnedMesh || o.matrixAutoUpdate) animated = true;
  });
  if (animated) return false;
  root.updateMatrixWorld(true);
  const update = root.updateMatrixWorld;
  root.updateMatrixWorld = function (this: THREE.Object3D, force?: boolean): void {
    if (!force && !this.matrixWorldNeedsUpdate && !staticDirty.has(this)) return;
    staticDirty.delete(this);
    update.call(this, force);
  };
  return true;
}

/** Le sous-arbre scelle `root` a change (enfant ajoute, retire ou deplace) : ses matrices monde sont
 *  recalculees au prochain parcours de la scene. Sans effet sur un sous-arbre non scelle. */
export function markStaticSubtreeDirty(root: THREE.Object3D): void {
  staticDirty.add(root);
}

/** Objet souvent masque (unite dans le brouillard, tas jamais explore ; 2026-11-18, grand monde) : ni
 *  ses matrices ni celles de ses descendants ne sont recalculees tant qu'il est invisible ; elles le
 *  sont a l'image ou il redevient visible. Une lecture de position monde (getWorldPosition) recalcule
 *  sa propre chaine. */
export function skipMatrixUpdatesWhileHidden(object: THREE.Object3D): void {
  const update = object.updateMatrixWorld;
  object.updateMatrixWorld = function (this: THREE.Object3D, force?: boolean): void {
    if (this.visible) update.call(this, force);
  };
}

export function boardMat(color: number): THREE.Material {
  let m = materials.get(color);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color });
    materials.set(color, m);
  }
  return m;
}

export function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boardMat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Clone une texture de grain (pierre, ecorce ; couleur ou normal map) avec
 *  un repeat cale sur la taille REELLE de ce bloc precis : chaque
 *  rocher/tronc a sa propre taille, un repeat partage figerait le grain a
 *  une echelle absolue incoherente entre un gros bloc et un petit eclat. Le
 *  clone reutilise la meme image canvas (pas de nouveau dessin), seul le
 *  wrapping change. */
export function grainTexture(base: THREE.Texture, w: number, d: number, grainScale: number): THREE.Texture {
  const t = base.clone();
  t.repeat.set(Math.max(1, w / grainScale), Math.max(1, d / grainScale));
  t.needsUpdate = true;
  return t;
}

