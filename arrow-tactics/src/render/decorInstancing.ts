import * as THREE from 'three';

/**
 * Decors INSTANCIES (2026-11-01, KI-34) : sur une grande carte, chaque arbre,
 * rocher ou petit decor etait un clone de modele, soit des milliers d'appels
 * de dessin. Les clones d'un meme modele partagent geometrie et materiau :
 * ils deviennent des InstancedMesh, un par (geometrie, materiau, morceau de
 * CHUNK cases), avec frustum culling par morceau. Rendu seulement.
 *
 * Brouillard : une instance reste invisible (matrice nulle) tant que la case
 * de son decor n'a pas ete exploree (`reveal`) — plus de silhouettes noires
 * de decors jamais vus (KI-35). Un decor peut aussi etre retire plus tard
 * (`hide`), sans reconstruire le morceau.
 */
const CHUNK = 32;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
/** Nombre de paquets au-dela duquel un paquet sans decor revele est masque (grand monde). */
const HIDE_EMPTY_MIN = 1500;

interface Slot {
  mesh: THREE.InstancedMesh;
  index: number;
  matrix: THREE.Matrix4;
}

interface DecorEntry {
  x: number;
  z: number;
  slots: Slot[];
  /** Objets non instancies (Sprite, maillage skinne...) : visibles avec le decor. */
  objects: THREE.Object3D[];
  revealed: boolean;
  removed: boolean;
  /** ESSAI G84 : masque sans etre retire (setMasked). */
  masked?: boolean;
}

export class InstancedDecor {
  readonly group = new THREE.Group();
  private readonly entries: DecorEntry[] = [];
  private readonly dirty = new Set<THREE.InstancedMesh>();
  /** Instances visibles par maillage (2026-11-18, grand monde) : au-dela de HIDE_EMPTY_MIN paquets, un
   *  maillage sans aucune instance revelee est masque (ni parcouru ni teste pour le rendu et les ombres).
   *  En dessous (carte de reference), tous restent visibles comme avant : masques, leurs shaders et tampons
   *  n'etaient prepares qu'au lancement de la partie (~1,5 s de simulation en moins au depart, mesure). */
  private readonly shown = new Map<THREE.InstancedMesh, number>();
  private readonly hideEmpty: boolean;
  /** Nombre de maillages sources et d'InstancedMesh produits (mesures). */
  readonly stats = { sourceMeshes: 0, instancedMeshes: 0 };

  /** `source` : groupe dont chaque enfant est UN decor pose (position x/z =
   *  sa case). Vide `source` : ses decors passent dans `group`. */
  /** `chunk` : cote (cases) d'un paquet ; plus grand pour l'apercu de l'editeur, vu en entier. */
  constructor(source: THREE.Group, hiddenUntilRevealed: boolean, chunk = CHUNK) {
    source.updateMatrixWorld(true);
    const inverseRoot = source.matrixWorld.clone().invert();
    const buckets = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; castShadow: boolean; receiveShadow: boolean; items: { entry: DecorEntry; matrix: THREE.Matrix4 }[] }>();
    for (const decor of [...source.children]) {
      const entry: DecorEntry = { x: decor.position.x, z: decor.position.z, slots: [], objects: [], revealed: !hiddenUntilRevealed, removed: false };
      const chunkKey = `${Math.floor(entry.x / chunk)},${Math.floor(entry.z / chunk)}`;
      decor.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        this.stats.sourceMeshes++;
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) {
          entry.objects.push(decor);
          return;
        }
        const materialKey = Array.isArray(mesh.material) ? mesh.material.map((m) => m.uuid).join('+') : mesh.material.uuid;
        const key = `${mesh.geometry.uuid}|${materialKey}|${mesh.castShadow}|${mesh.receiveShadow}|${chunkKey}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = { geometry: mesh.geometry, material: mesh.material, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, items: [] };
          buckets.set(key, bucket);
        }
        bucket.items.push({ entry, matrix: inverseRoot.clone().multiply(mesh.matrixWorld) });
      });
      // Decor sans maillage instanciable : garde tel quel.
      if (entry.objects.length > 0) {
        source.remove(decor);
        this.group.add(decor);
        decor.visible = entry.revealed;
      }
      this.entries.push(entry);
    }
    for (const bucket of buckets.values()) {
      const mesh = new THREE.InstancedMesh(bucket.geometry, bucket.material, bucket.items.length);
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      bucket.items.forEach((item, index) => {
        mesh.setMatrixAt(index, item.entry.revealed ? item.matrix : ZERO);
        item.entry.slots.push({ mesh, index, matrix: item.matrix });
      });
      mesh.instanceMatrix.needsUpdate = true;
      // Boite de tout le morceau (instances masquees comprises) : culling stable.
      bucket.items.forEach((item, index) => mesh.setMatrixAt(index, item.matrix));
      mesh.computeBoundingSphere();
      mesh.computeBoundingBox();
      bucket.items.forEach((item, index) => mesh.setMatrixAt(index, item.entry.revealed ? item.matrix : ZERO));
      this.shown.set(mesh, bucket.items.filter((item) => item.entry.revealed).length);
      this.group.add(mesh);
      this.stats.instancedMeshes++;
    }
    source.clear();
    this.hideEmpty = this.stats.instancedMeshes > HIDE_EMPTY_MIN;
    if (this.hideEmpty) for (const [mesh, count] of this.shown) mesh.visible = count > 0;
  }

  /** Prechauffage des shaders (2026-11-18, chargement visible) : sur le grand monde, un paquet sans decor
   *  revele est masque, et son shader n'etait compile qu'au premier decor revele, en pleine partie (jusqu'a
   *  ~5 s d'image figee sans cache des shaders). Rend visible, sans culling, UN paquet masque par
   *  combinaison materiau / ombres encore jamais dessinee : ses instances non revelees ont une matrice
   *  nulle, rien n'apparait, mais la prochaine image compile son shader. Renvoie la fonction qui remet
   *  l'etat normal (visibilite selon les decors reveles entre-temps). */
  exposeForShaderWarmup(): () => void {
    const key = (mesh: THREE.InstancedMesh): string => `${Array.isArray(mesh.material) ? mesh.material.map((m) => m.uuid).join('+') : mesh.material.uuid}|${mesh.castShadow}|${mesh.receiveShadow}`;
    const drawn = new Set<string>();
    for (const mesh of this.shown.keys()) if (mesh.visible) drawn.add(key(mesh));
    const picked: THREE.InstancedMesh[] = [];
    for (const mesh of this.shown.keys()) {
      if (mesh.visible || drawn.has(key(mesh))) continue;
      drawn.add(key(mesh));
      picked.push(mesh);
      mesh.visible = true;
      mesh.frustumCulled = false;
    }
    return () => {
      for (const mesh of picked) {
        mesh.frustumCulled = true;
        mesh.visible = !this.hideEmpty || (this.shown.get(mesh) ?? 0) > 0;
      }
    };
  }

  /** Decors des cases nouvellement explorees rendus visibles (exploration
   *  croissante : un decor revele le reste). */
  reveal(isExplored: (x: number, z: number) => boolean): void {
    for (const entry of this.entries) {
      if (entry.revealed || entry.removed || !isExplored(entry.x, entry.z)) continue;
      entry.revealed = true;
      for (const slot of entry.slots) {
        slot.mesh.setMatrixAt(slot.index, entry.masked ? ZERO : slot.matrix);
        this.dirty.add(slot.mesh);
        this.shown.set(slot.mesh, (this.shown.get(slot.mesh) ?? 0) + 1);
        slot.mesh.visible = true;
      }
      for (const obj of entry.objects) obj.visible = !entry.masked;
    }
    this.flush();
  }

  /** ESSAI G84 : masque ou remontre, sans les retirer, les decors choisis (dalles des gues du temoin, remplacees par
   *  les pierres de l'essai). Reversible : un decor demasque retrouve son etat (revele par le brouillard ou non). */
  setMasked(pick: (x: number, z: number) => boolean, masked: boolean): void {
    for (const entry of this.entries) {
      if ((entry.masked ?? false) === masked || !pick(entry.x, entry.z)) continue;
      entry.masked = masked;
      if (entry.removed || !entry.revealed) continue;
      for (const slot of entry.slots) {
        slot.mesh.setMatrixAt(slot.index, masked ? ZERO : slot.matrix);
        this.dirty.add(slot.mesh);
      }
      for (const obj of entry.objects) obj.visible = !masked;
    }
    this.flush();
  }

  /** Etat du decor le plus proche de (x, z) a moins de `radius` cases (tests, 2026-11-22) : revele ou non par le
   *  brouillard, retire ; null sans decor. Lecture seule. */
  /** Instances masquees a dessein (setMasked), hors decors retires : toutes a l'echelle nulle, revelees ou non. */
  maskedCount(): number {
    let n = 0;
    for (const entry of this.entries) if (entry.masked && !entry.removed) n += entry.slots.length;
    return n;
  }

  stateAt(x: number, z: number, radius = 0.6): { revealed: boolean; removed: boolean } | null {
    let best: DecorEntry | null = null;
    let bestD = radius;
    for (const entry of this.entries) {
      const d = Math.hypot(entry.x - x, entry.z - z);
      if (d <= bestD) {
        best = entry;
        bestD = d;
      }
    }
    return best ? { revealed: best.revealed, removed: best.removed } : null;
  }

  /** Retire le decor le plus proche de (x, z) a moins de `radius` cases
   *  (ressource epuisee, edition locale). Vrai si un decor a ete retire. */
  hide(x: number, z: number, radius = 0.6): boolean {
    let best: DecorEntry | null = null;
    let bestD = radius;
    for (const entry of this.entries) {
      const d = Math.hypot(entry.x - x, entry.z - z);
      if (!entry.removed && d <= bestD) {
        best = entry;
        bestD = d;
      }
    }
    if (!best) return false;
    best.removed = true;
    for (const slot of best.slots) {
      slot.mesh.setMatrixAt(slot.index, ZERO);
      this.dirty.add(slot.mesh);
      if (best.revealed) {
        const left = (this.shown.get(slot.mesh) ?? 1) - 1;
        this.shown.set(slot.mesh, left);
        if (left <= 0 && this.hideEmpty) slot.mesh.visible = false;
      }
    }
    for (const obj of best.objects) obj.visible = false;
    this.flush();
    return true;
  }

  private flush(): void {
    for (const mesh of this.dirty) mesh.instanceMatrix.needsUpdate = true;
    this.dirty.clear();
  }
}
