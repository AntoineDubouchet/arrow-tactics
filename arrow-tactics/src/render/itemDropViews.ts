import * as THREE from 'three';
import { EQUIPMENT, getEquipment, RARITIES } from '../data/equipment';
import type { ItemDrop } from '../sim/systems/hero';
import { surfaceY } from './terrainSurface';
import { cataloguePieceMesh, loadToonCatalogue } from './toonCatalogue';
import { createToonUnitMaterial } from './toonUnitRig';

/**
 * Items au sol (butin, 2026-11-02) : la piece de l'item (catalogue Toon RTS,
 * couchee sur sa face la plus large, legerement inclinee, orientation fixe
 * tiree de son id — KI-45), un anneau et une colonne de lumiere a
 * la couleur de sa rarete, visibles de loin. Rendu seulement : la simulation
 * tient World.itemDrops. Un item jamais explore n'est pas affiche.
 */
interface DropView {
  root: THREE.Group;
  holder: THREE.Group;
  ring: THREE.Mesh;
  beam: THREE.Mesh;
}

const ringGeometry = new THREE.RingGeometry(0.34, 0.44, 32);
ringGeometry.rotateX(-Math.PI / 2);
const beamGeometry = new THREE.CylinderGeometry(0.05, 0.12, 1.8, 10, 1, true);
beamGeometry.translate(0, 0.9, 0);

export class ItemDropViews {
  readonly group = new THREE.Group();
  private readonly views = new Map<number, DropView>();
  private time = 0;

  sync(drops: readonly ItemDrop[], exploredAt: (x: number, z: number) => boolean = () => true): void {
    for (const drop of drops) {
      let view = this.views.get(drop.id);
      if (drop.taken) {
        if (view) {
          this.group.remove(view.root);
          this.views.delete(drop.id);
        }
        continue;
      }
      if (!view) view = this.create(drop);
      view.root.visible = exploredAt(drop.x, drop.z);
    }
    for (const [id, view] of this.views) {
      if (drops[id]) continue;
      this.group.remove(view.root);
      this.views.delete(id);
    }
  }

  animate(realDt: number): void {
    this.time += realDt;
    for (const view of this.views.values()) {
      (view.beam.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.07 * Math.sin(this.time * 3);
    }
  }

  clear(): void {
    this.group.clear();
    this.views.clear();
  }

  /** Prechauffage des shaders (2026-11-19) : une vue de butin CACHEE, construite exactement comme celle
   *  d'un vrai butin (anneau, colonne, piece de l'item en maillage simple), posee le temps de la
   *  preparation de l'ecran de chargement (Renderer.compileHiddenShaders parcourt aussi les objets
   *  caches). Aucun butin n'existe au lancement : sans elle, le premier item au sol compilait le shader
   *  de sa piece (materiau Toon sur un maillage NON skinne, variante absente des unites) en pleine
   *  partie, image figee ~1,3 s (navigateur sans cache). Rendu seulement : aucun butin dans la
   *  simulation. Renvoie la fonction qui la retire ; en cas d'echec, rien a retirer. */
  async exposeForShaderWarmup(): Promise<() => void> {
    const sample = Object.keys(EQUIPMENT).find((id) => EQUIPMENT[id]!.visual !== null);
    if (!sample) return () => undefined;
    const view = this.buildView(sample, 0);
    view.root.visible = false;
    this.group.add(view.root);
    try {
      await this.attachPiece(sample, view.holder, () => true);
    } catch (error) {
      console.warn('Butin : prechauffage indisponible.', error);
    }
    return () => {
      this.group.remove(view.root);
    };
  }

  private create(drop: ItemDrop): DropView {
    const view = this.buildView(drop.itemId, drop.id);
    view.root.position.set(drop.x, surfaceY(drop.x, drop.z), drop.z);
    view.root.userData['itemDropId'] = drop.id;
    this.group.add(view.root);
    this.views.set(drop.id, view);
    void this.attachPiece(drop.itemId, view.holder, () => this.views.has(drop.id)).catch((error: unknown) => console.warn('Butin : visuel indisponible.', error));
    return view;
  }

  /** Anneau, colonne de lumiere et support de la piece, a la couleur de la rarete. */
  private buildView(itemId: string, dropId: number): DropView {
    const def = getEquipment(itemId);
    const color = new THREE.Color(RARITIES[def.rarity].color);
    const root = new THREE.Group();
    const ring = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.y = 0.03;
    const beam = new THREE.Mesh(beamGeometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    const holder = new THREE.Group();
    // Orientation fixe et deterministe (id du butin), cosmetique.
    holder.rotation.y = ((dropId * 2.399963) % (Math.PI * 2));
    root.add(ring, beam, holder);
    return { root, holder, ring, beam };
  }

  /** Piece de l'item (catalogue Toon RTS), posee dans `holder` une fois chargee si `wanted()` est encore
   *  vrai. */
  private async attachPiece(itemId: string, holder: THREE.Group, wanted: () => boolean): Promise<void> {
    const visual = getEquipment(itemId).visual;
    if (visual) {
      await loadToonCatalogue(visual.source)
        .then(({ catalogue, gltf }) => {
          const source = cataloguePieceMesh(gltf, visual.piece);
          if (!source || !wanted()) return;
          // Piece a sa place de liaison, recentree, couchee : son axe le plus
          // fin a la verticale (l'axe long d'une piece au repos varie d'un
          // modele a l'autre), puis legerement inclinee (KI-45).
          const mesh = new THREE.Mesh(source.geometry, createToonUnitMaterial(catalogue.textures, 'neutral'));
          mesh.matrixAutoUpdate = false;
          mesh.matrix.copy(source.bindMatrix);
          mesh.castShadow = true;
          const box = new THREE.Box3().setFromBufferAttribute(source.geometry.getAttribute('position') as THREE.BufferAttribute).applyMatrix4(source.bindMatrix);
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const pivot = new THREE.Group();
          pivot.add(mesh);
          pivot.position.copy(center).multiplyScalar(-1);
          const flat = new THREE.Group();
          flat.add(pivot);
          const thin = Math.min(size.x, size.y, size.z);
          if (thin === size.z) flat.rotation.x = Math.PI / 2;
          else if (thin === size.x) flat.rotation.z = Math.PI / 2;
          const scale = Math.min(1.1, 0.9 / Math.max(size.x, size.y, size.z, 1e-3)) * visual.scale;
          flat.scale.setScalar(scale);
          const tilt = new THREE.Group();
          tilt.add(flat);
          tilt.rotation.x = 0.22;
          tilt.position.y = (thin * scale) / 2 + 0.05;
          holder.add(tilt);
        });
    }
  }
}
