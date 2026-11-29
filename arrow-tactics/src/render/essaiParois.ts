import * as THREE from 'three';
import type { TerrainCellDef } from '../config/mapDef';
import type { TerrainHeightField } from '../config/terrainElevation';

/**
 * ESSAI (recherche, passe « finition 4194 » du 2026-11-26, demande d'Antoine : « reprends surtout les diagonales, ou la
 * grille se voit encore dans le contour en dents de scie ; donne aux parois un trace plus continu et irregulier,
 * coherent avec les limites que les unites rencontrent reellement ») : TRACE CONTINU DES PAROIS. Rendu seulement.
 *
 * Une DEFORMATION PLANE du sol affiche, nulle partout sauf aux COINS DE PAROI : un sommet de la grille ou une seule des
 * quatre cases voisines differe des trois autres (coin saillant d'un plateau, coin rentrant) recule de 0,2 a 0,3 case
 * vers cette case isolee. Sur une diagonale en escalier, coins saillants et rentrants alternent : ils viennent sur la
 * meme ligne, la paroi devient un trace continu ; un coin isole est arrondi. Le deplacement est interpole dans les
 * cases voisines (bilineaire) : dessus, parois, jupes, transitions et eau bougent ensemble, rien ne se dechire ni ne
 * se replie. Les hauteurs ne changent pas.
 *
 * Exclus : un sommet ou se touchent trois niveaux ou plus, une pente, une case absente (bord de carte, trou).
 *
 * COHERENCE AVEC LA SIMULATION (inchangee : la falaise reste l'arete de la grille, sim/geometry.ts) : le trace affiche
 * s'ecarte d'au plus 0,35 case de l'arete, dans le COIN d'une case ; le corps d'une unite (rayon 0,4 a 0,7) est tenu
 * a distance des falaises : aucun centre d'unite n'atteint ces coins. Les touffes ne poussent pas a moins de leur rayon
 * de plat d'un changement de niveau ; arbres et rochers sont au centre de leurs cases.
 * Deterministe (hachage des coordonnees du sommet). PROVISOIRE.
 */

/** Deplacement d'un coin (cases, sur chaque axe) : saillant et rentrant, minimum et maximum tires par sommet. */
const SAILLANT = [0.2, 0.3] as const;
const RENTRANT = [0.16, 0.26] as const;

interface Parois {
  field: TerrainHeightField;
  x0: number;
  z0: number;
  /** Sommets par ligne. */
  w: number;
  h: number;
  dx: Float32Array;
  dz: Float32Array;
  /** Sommets deplaces (controle). */
  coins: number;
}

let actives: Parois | null = null;

function hash(a: number, b: number): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Calcule et active le trace continu des parois pour ce sol (null : aucun). Renvoie le nombre de coins deplaces. */
export function essaiParoisActives(cells: readonly TerrainCellDef[] | null, field: TerrainHeightField | null): number {
  actives = null;
  if (!cells || !field || cells.length === 0) return 0;
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  const has = new Set<number>();
  for (const c of cells) {
    if (c.x < minX) minX = c.x;
    if (c.z < minZ) minZ = c.z;
    if (c.x > maxX) maxX = c.x;
    if (c.z > maxZ) maxZ = c.z;
  }
  const cw = maxX - minX + 1;
  for (const c of cells) has.add((c.z - minZ) * cw + (c.x - minX));
  const w = cw + 1, h = maxZ - minZ + 2;
  const dx = new Float32Array(w * h), dz = new Float32Array(w * h);
  /** Niveau d'une case plate (null : absente ou en pente). */
  const flat = (x: number, z: number): number | null => {
    if (x < minX || z < minZ || x > maxX || z > maxZ || !has.has((z - minZ) * cw + (x - minX))) return null;
    if (field.slopeAt(x, z)) return null;
    return field.levelAt(x, z);
  };
  let coins = 0;
  for (let vz = minZ; vz <= maxZ + 1; vz++) {
    for (let vx = minX; vx <= maxX + 1; vx++) {
      // Cases autour du sommet (vx, vz) : nord-ouest, nord-est, sud-ouest, sud-est.
      const around = [flat(vx - 1, vz - 1), flat(vx, vz - 1), flat(vx - 1, vz), flat(vx, vz)];
      if (around.some((v) => v === null)) continue;
      const lv = around as number[];
      const distinct = [...new Set(lv)];
      if (distinct.length !== 2) continue;
      const lone = distinct.find((v) => lv.filter((u) => u === v).length === 1);
      if (lone === undefined) continue;
      const k = lv.indexOf(lone);
      // Case isolee : direction de son centre depuis le sommet.
      const sx = k === 1 || k === 3 ? 1 : -1;
      const sz = k >= 2 ? 1 : -1;
      // Saillant : la case isolee est plus haute (coin d'un plateau) ; rentrant : plus basse.
      const higher = lone > lv[(k + 1) % 4]!;
      const range = higher ? SAILLANT : RENTRANT;
      const amount = range[0] + (range[1] - range[0]) * hash(vx, vz);
      const i = (vz - minZ) * w + (vx - minX);
      dx[i] = sx * amount;
      dz[i] = sz * amount;
      coins++;
    }
  }
  actives = { field, x0: minX, z0: minZ, w, h, dx, dz, coins };
  return coins;
}

/** Point (x, z) du sol deforme (deplacement interpole des quatre sommets voisins). */
function deplacement(p: Parois, x: number, z: number, out: [number, number]): void {
  const fx = x - p.x0, fz = z - p.z0;
  const ix = Math.floor(fx), iz = Math.floor(fz);
  const tx = fx - ix, tz = fz - iz;
  let ox = 0, oz = 0;
  for (const [cx, cz, wgt] of [[ix, iz, (1 - tx) * (1 - tz)], [ix + 1, iz, tx * (1 - tz)], [ix, iz + 1, (1 - tx) * tz], [ix + 1, iz + 1, tx * tz]] as const) {
    if (wgt <= 0 || cx < 0 || cz < 0 || cx >= p.w || cz >= p.h) continue;
    const i = cz * p.w + cx;
    ox += p.dx[i]! * wgt;
    oz += p.dz[i]! * wgt;
  }
  out[0] = ox;
  out[1] = oz;
}

/** Applique le trace continu aux maillages d'un morceau de sol construit sur `field` (rien si inactif ou si le sol est
 *  celui d'une autre carte). Normales des triangles deplaces recalculees (rendu facette). */
export function essaiParoisGroupe(group: THREE.Object3D, field: TerrainHeightField): void {
  const p = actives;
  if (!p || p.field !== field || p.coins === 0) return;
  const d: [number, number] = [0, 0];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !(mesh.geometry instanceof THREE.BufferGeometry)) return;
    const geometry = mesh.geometry;
    const pos = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;
    // Repere : les sommets du sol sont en coordonnees monde (morceau non deplace) ; sinon, on passe par la matrice.
    mesh.updateWorldMatrix(true, false);
    const identity = mesh.matrixWorld.equals(new THREE.Matrix4());
    const inv = identity ? null : mesh.matrixWorld.clone().invert();
    const moved = new Uint8Array(pos.count);
    const v = new THREE.Vector3();
    let any = false;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (!identity) v.applyMatrix4(mesh.matrixWorld);
      deplacement(p, v.x, v.z, d);
      if (Math.abs(d[0]) < 1e-6 && Math.abs(d[1]) < 1e-6) continue;
      v.x += d[0];
      v.z += d[1];
      if (inv) v.applyMatrix4(inv);
      pos.setXYZ(i, v.x, v.y, v.z);
      moved[i] = 1;
      any = true;
    }
    if (!any) return;
    pos.needsUpdate = true;
    const normal = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
    if (normal && !geometry.index) {
      // Triangles independants (rendu facette) : normale de face recalculee pour les triangles touches, orientee comme
      // l'ancienne (aucun triangle ne se retourne : la deformation ne replie rien).
      for (let t = 0; t + 2 < pos.count; t += 3) {
        if (!moved[t] && !moved[t + 1] && !moved[t + 2]) continue;
        a.fromBufferAttribute(pos, t);
        b.fromBufferAttribute(pos, t + 1);
        c.fromBufferAttribute(pos, t + 2);
        n.subVectors(b, a).cross(c.sub(a));
        if (n.lengthSq() < 1e-14) continue;
        n.normalize();
        const old = new THREE.Vector3().fromBufferAttribute(normal, t);
        if (old.dot(n) < 0) n.negate();
        for (let k = 0; k < 3; k++) normal.setXYZ(t + k, n.x, n.y, n.z);
      }
      normal.needsUpdate = true;
    } else if (normal) geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
  });
}

/** Controle : sommets deplaces du trace actif (0 : inactif). */
export function essaiParoisCoins(): number {
  return actives?.coins ?? 0;
}
