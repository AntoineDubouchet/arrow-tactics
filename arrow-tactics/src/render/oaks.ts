import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { obstacleBounds, obstacleCenter, type ObstacleDef } from '../config/constants';
import { resolveMapCells, type MapDef } from '../config/mapDef';

/**
 * CHENES DE LISIERE (2026-12-05, valides par Antoine apres l'essai jouable : « ca rend super bien, on garde les chenes en
 * grand ; tu peux remplacer les arbres ») : ses cinq modeles (GLB de `public/models/chenes/`, docs/ASSETS.md) REMPLACENT
 * le rendu de tous les arbres du jeu (obstacles `tree` : arbres recoltables de la carte, du camp de depart, des cartes
 * dessinees). Rendu seulement : chaque arbre garde sa case, sa collision, son bois, son brouillard et son abattage
 * (souche). `?arbres=anciens` remet les modeles d'avant (comparaison).
 *
 * Chargement : chaque GLB une seule fois (avec les decors, render/assetLibrary.ts) ; sa geometrie est partagee par tous
 * ses exemplaires, avec UN materiau commun aux cinq (couleurs de sommet, mat, deux faces). Le decor instancie
 * (render/decorInstancing.ts) en fait des InstancedMesh par morceau de carte.
 *
 * TAILLE : « Grands » de l'essai, 0,75 case par unite de modele pour les cinq (leurs proportions relatives gardees) :
 * chene commun de 4 cases de haut et 5 de large ; variation de +-10 % par arbre.
 *
 * COMPOSITION (composeOaks, avant la construction du plateau), selon l'emplacement de chaque arbre :
 *  - LISIERE (arbre qui borde un grand espace libre) : ~40 % deviennent des CHENES PENCHES, grand bras tourne vers
 *    l'espace libre (chemin compte double) ; deux penches ne sont jamais voisins ;
 *  - TROUEE (case libre entouree de bois) : les JEUNES CHENES s'y regroupent ; quelques-uns aussi dans le bois clairseme
 *    et parmi les arbres isoles ;
 *  - VIEUX CHENE CREUX : ~1 arbre sur 90, 16 cases d'ecart, en lisiere ouverte du cote de la camera par defaut, dans un
 *    bois peu serre, creux tourne vers l'espace libre ;
 *  - CHENE FRAPPE PAR L'ORAGE : ~1 sur 350, 36 cases d'ecart (10 d'un vieux chene creux), meme regle, bras feuillu
 *    tourne vers l'espace libre ;
 *  - CHENE COMMUN : tout le reste.
 * Tirages par hachage de la case : stables pour une meme graine. Un arbre hors composition (editeur, vignette) : chene
 * commun ou jeune, tire par sa position.
 */
export const OAKS_ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('arbres') !== 'anciens';

/** Echelle commune (cases par unite de modele), « Grands » de l'essai (0,62 « Moyens », 0,5 « Petits »). */
export const OAK_SCALE = 0.75;

/** Les cinq modeles. `face` : direction (radians, de +Z vers +X, repere du modele) a tourner vers l'espace libre :
 *  bras du penche (+95 degres, mesure : centre du feuillage), bras feuillu du frappe (-97 degres), creux du vieux chene
 *  (16 degres : `front` de sa source Blender). */
export const OAK_MODELS = [
  { id: 'commun', file: 'Chene-commun.glb', name: 'Chêne commun', face: null },
  { id: 'jeune', file: 'Jeune-chene.glb', name: 'Jeune chêne', face: null },
  { id: 'penche', file: 'Chene-penche.glb', name: 'Chêne penché', face: (95 * Math.PI) / 180 },
  { id: 'lisiere', file: 'Chene-de-la-lisiere.glb', name: 'Chêne de la lisière', face: (16 * Math.PI) / 180 },
  { id: 'orage', file: 'Chene-frappe-par-l-orage.glb', name: 'Chêne frappé par l’orage', face: (-97 * Math.PI) / 180 },
] as const;
type OakId = (typeof OAK_MODELS)[number]['id'];
const INDEX: Record<OakId, number> = { commun: 0, jeune: 1, penche: 2, lisiere: 3, orage: 4 };

let geometries: THREE.BufferGeometry[] | null = null;
let loading: Promise<void> | null = null;
const material = new THREE.MeshStandardMaterial({ name: 'chenes', vertexColors: true, roughness: 0.94, metalness: 0, side: THREE.DoubleSide });
const choices = new WeakMap<ObstacleDef, { model: number; yaw: number; size: number }>();
/** Composition de la derniere carte (controles) : arbres par modele, lisieres, trouees, arbres rares. */
export const oakStats = { trees: 0, byModel: [0, 0, 0, 0, 0], edge: 0, gap: 0, ms: 0, hollow: [] as { x: number; z: number }[], storm: [] as { x: number; z: number }[] };

/** Charge les cinq GLB (une fois) ; leur geometrie seule est gardee. Echec : arbres d'avant (oakFor renvoie null). */
export function loadOaks(): Promise<void> {
  if (!loading) {
    const loader = new GLTFLoader();
    loading = Promise.all(OAK_MODELS.map((m) => loader.loadAsync(`/models/chenes/${m.file}`)))
      .then((gltfs) => {
        geometries = gltfs.map((gltf) => {
          let geometry: THREE.BufferGeometry | null = null;
          gltf.scene.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (mesh.isMesh && !geometry) {
              mesh.updateWorldMatrix(true, false);
              geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
            }
          });
          if (!geometry) throw new Error('Chêne sans maillage');
          (geometry as THREE.BufferGeometry).computeBoundingSphere();
          return geometry;
        });
      })
      .catch((error: unknown) => {
        console.error('Chênes non chargés, arbres d’avant', error);
        geometries = null;
      });
  }
  return loading;
}

/** Cote d'ou regarde la camera du jeu (angle par defaut CAMERA.survivalYawDeg = 18 degres) : vers +Z, un peu +X. */
const FACE_CAMERA = { x: Math.sin((18 * Math.PI) / 180), z: Math.cos((18 * Math.PI) / 180) };

function hash(x: number, z: number, k: number): number {
  let h = Math.imul(x * 73856093 ^ (z * 19349663) ^ (k * 83492791), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Composition de la foret de la carte (voir l'en-tete) : un modele, une orientation et une taille par arbre. */
export function composeOaks(map: MapDef): void {
  const t0 = performance.now();
  const K = (x: number, z: number) => (x + 4096) * 8192 + (z + 4096);
  const terrain = new Map<number, string>();
  for (const c of resolveMapCells(map)) terrain.set(K(c.x, c.z), c.terrain);
  const trees = new Map<number, ObstacleDef>();
  const occupied = new Set<number>();
  for (const o of map.obstacles) {
    if (o.kind === 'tree') {
      const c = obstacleCenter(o);
      trees.set(K(Math.floor(c.x), Math.floor(c.z)), o);
    } else if (o.kind === 'rock' || o.kind === 'building') {
      const b = obstacleBounds(o);
      for (let x = Math.floor(b.minX); x < Math.ceil(b.maxX); x++) for (let z = Math.floor(b.minZ); z < Math.ceil(b.maxZ); z++) occupied.add(K(x, z));
    }
  }
  const free = (x: number, z: number) => { const k = K(x, z); return terrain.has(k) && !trees.has(k) && !occupied.has(k); };
  const isTree = (x: number, z: number) => trees.has(K(x, z));
  const density = (x: number, z: number, r: number) => {
    let n = 0, a = 0;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if ((dx === 0 && dz === 0) || dx * dx + dz * dz > r * r) continue;
      n++;
      if (isTree(x + dx, z + dz)) a++;
    }
    return a / n;
  };
  interface Place { def: ObstacleDef; x: number; z: number; vx: number; vz: number; edge: boolean; gap: boolean; dens: number }
  const places: Place[] = [];
  for (const [k, def] of trees) {
    const x = Math.floor(k / 8192) - 4096, z = (k % 8192) - 4096;
    // Direction de l'espace libre : cases libres a 4 cases au plus, chemin compte double.
    let vx = 0, vz = 0;
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
      const d2 = dx * dx + dz * dz;
      if (d2 === 0 || d2 > 16 || !free(x + dx, z + dz)) continue;
      const w = (terrain.get(K(x + dx, z + dz)) === 'dirt' ? 2 : 1) / Math.sqrt(d2);
      vx += (dx / Math.sqrt(d2)) * w;
      vz += (dz / Math.sqrt(d2)) * w;
    }
    const n = Math.hypot(vx, vz);
    const freeNeighbours: [number, number][] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if ((dx || dz) && free(x + dx, z + dz)) freeNeighbours.push([x + dx, z + dz]);
    // Lisiere : un voisin libre et l'espace reste libre a 2 et 3 cases dans la direction de l'ouverture.
    const ux = n > 0 ? vx / n : 0, uz = n > 0 ? vz / n : 0;
    const edge = freeNeighbours.length > 0 && n > 1.5 && free(Math.round(x + ux * 2), Math.round(z + uz * 2)) && free(Math.round(x + ux * 3), Math.round(z + uz * 3));
    // Trouee : un voisin libre entoure de bois (plus de la moitie des cases a 3 cases de lui sont des arbres).
    const gap = !edge && freeNeighbours.some(([fx, fz]) => density(fx, fz, 3) >= 0.5);
    places.push({ def, x, z, vx: ux, vz: uz, edge, gap, dens: density(x, z, 2) });
  }
  // Ordre stable (independant de l'ordre des obstacles).
  places.sort((a, b) => a.x - b.x || a.z - b.z);
  const model = new Map<Place, OakId>();
  const at = new Map<number, Place>();
  for (const p of places) at.set(K(p.x, p.z), p);
  // Penches en lisiere (pas deux voisins).
  for (const p of places) {
    if (!p.edge || hash(p.x, p.z, 1) >= 0.4) continue;
    let neighbour = false;
    for (let dx = -1; dx <= 1 && !neighbour; dx++) for (let dz = -1; dz <= 1; dz++) { const q = at.get(K(p.x + dx, p.z + dz)); if (q && q !== p && model.get(q) === 'penche') { neighbour = true; break; } }
    if (!neighbour) model.set(p, 'penche');
  }
  // Jeunes chenes : trouees (groupes), bois clairseme, arbres isoles.
  for (const p of places) {
    if (model.has(p)) continue;
    const h = hash(p.x, p.z, 2);
    if ((p.gap && h < 0.8) || (!p.edge && p.dens < 0.5 && h < 0.35) || (p.dens < 0.15 && h < 0.4)) model.set(p, 'jeune');
  }
  // Vieux chenes creux puis chenes frappes : rares, espaces, en lisiere ouverte vers la camera par defaut, dans un bois
  // peu serre (leur tronc se voit : dans un bois serre ou au bord d'une trouee, les cimes voisines les cachaient).
  const rare = (id: OakId, k: number, share: number, spacing: number, awayFrom: Place[], awaySpacing: number): Place[] => {
    const taken: Place[] = [];
    const max = Math.max(1, Math.round(places.length * share));
    const candidates = places.filter((p) => p.edge && p.dens <= 0.5 && p.vx * FACE_CAMERA.x + p.vz * FACE_CAMERA.z > 0.25 && model.get(p) !== 'lisiere').sort((a, b) => hash(a.x, a.z, k) - hash(b.x, b.z, k));
    for (const p of candidates) {
      if (taken.length >= max) break;
      if (taken.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < spacing) || awayFrom.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < awaySpacing)) continue;
      taken.push(p);
      model.set(p, id);
    }
    return taken;
  };
  const hollow = rare('lisiere', 3, 1 / 90, 16, [], 0);
  const storm = rare('orage', 4, 1 / 350, 36, hollow, 10);
  oakStats.trees = places.length;
  oakStats.byModel = [0, 0, 0, 0, 0];
  oakStats.edge = places.filter((p) => p.edge).length;
  oakStats.gap = places.filter((p) => p.gap).length;
  oakStats.hollow = hollow.map((p) => ({ x: p.x + 0.5, z: p.z + 0.5 }));
  oakStats.storm = storm.map((p) => ({ x: p.x + 0.5, z: p.z + 0.5 }));
  for (const p of places) {
    const id = model.get(p) ?? 'commun';
    const m = OAK_MODELS[INDEX[id]]!;
    oakStats.byModel[INDEX[id]]!++;
    const jitter = (hash(p.x, p.z, 5) - 0.5) * (id === 'lisiere' ? 1 : 0.7);
    const yaw = m.face !== null && (p.edge || p.gap) ? Math.atan2(p.vx, p.vz) - m.face + jitter : hash(p.x, p.z, 6) * Math.PI * 2;
    choices.set(p.def, { model: INDEX[id], yaw, size: 0.9 + hash(p.x, p.z, 7) * 0.2 });
  }
  oakStats.ms = Math.round(performance.now() - t0);
}

/** Chene d'un arbre (decor) : maillage pose au pied (origine du GLB), oriente et mis a l'echelle ; null si les chenes
 *  sont coupes (`?arbres=anciens`) ou pas charges. */
export function oakFor(def: ObstacleDef): THREE.Mesh | null {
  if (!OAKS_ON || !geometries) return null;
  const c = obstacleCenter(def);
  const x = Math.floor(c.x), z = Math.floor(c.z);
  const pick = choices.get(def) ?? { model: hash(x, z, 2) < 0.3 ? 1 : 0, yaw: hash(x, z, 6) * Math.PI * 2, size: 0.9 + hash(x, z, 7) * 0.2 };
  const mesh = new THREE.Mesh(geometries[pick.model]!, material);
  mesh.rotation.y = pick.yaw;
  // `def.scale` (variation des arbres generes, 0,9 a 1,15) n'est pas appliquee : la taille validee est celle de l'essai,
  // variation propre de +-10 %.
  mesh.scale.setScalar(OAK_SCALE * pick.size);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = OAK_MODELS[pick.model]!.id;
  return mesh;
}
