import { getBuilding, buildingFootprintTiles } from './buildings';

/**
 * FORMES DE LA TERRE BATTUE (2026-11-23, retour d'Antoine : renflements et raccords irreguliers, terre qui
 * n'accompagnait pas les batiments). Toute la terre du village est decrite par des formes CONTINUES, puis tracee en
 * cases (une case est peinte si son centre est dans la forme) :
 *  - ABORDS d'un batiment : rectangle arrondi qui suit son emprise ET son orientation (rotation visuelle), avec une
 *    marge reguliere (APRON_MARGIN) ;
 *  - PARVIS : petit rectangle arrondi devant l'entree (face +Z locale du modele, la convention des batiments), pour
 *    les batiments qui ont une porte (ni Baliste, ni Tour, ni piece de mur) ;
 *  - CHEMINS : une forme par chemin (polyligne a rayon progressif, distance exacte au trace) ; depuis le
 *    2026-11-29 (G77) : avant, un chapelet de capsules reunies deux a deux par l'union lissee — chaque union retirait
 *    jusqu'a JOIN/4 a la distance et les capsules superposees (nombreuses dans les courbes) s'additionnaient : chemins
 *    de 0,9 a 3,4 cases de large au lieu de 1,1.
 * Les formes sont reunies par une UNION LISSEE (smoothUnion, rayon JOIN) : une jonction devient une surface commune
 * arrondie, sans etranglement ni angle brusque ; aucun bruit n'est ajoute aux bords (le rendu des surfaces leur
 * donne deja leur bord legerement irregulier).
 *
 * Purement visuel et pur (aucun etat, aucun tirage) : memes formes -> memes cases. Utilise par la generation des
 * chemins du village (data/villagePaths.ts : batiments de depart, dans la carte, donc aussi dans l'apercu) et par la
 * terre des constructions du joueur en jeu (render/settlementGround.ts). Valeurs PROVISOIRES.
 */

export type DirtShape =
  | { kind: 'box'; x: number; z: number; halfW: number; halfD: number; cos: number; sin: number; radius: number }
  | { kind: 'capsule'; ax: number; az: number; bx: number; bz: number; ra: number; rb: number }
  | { kind: 'path'; points: readonly { x: number; z: number; r: number }[] };

/** Dimensions des abords et du parvis (cases). CELL_APRON : terre de la carte, tracee en cases (une rangee complete
 *  de cases autour de l'emprise). COMPACT_APRON (2026-11-29, G77) : habillage continu du Sous-bois de nuit
 *  (render/pathMask.ts), abords serres autour de l'emprise. */
export interface ApronStyle {
  margin: number;
  corner: number;
  parvisDepth: number;
  parvisHalfWidth: number;
  parvisCorner: number;
}

/** Marge (cases) des abords autour de l'emprise, et arrondi de leurs coins. Un peu plus d'une case : une rangee
 *  complete de cases autour de l'emprise, que son centre tombe sur un centre ou sur un bord de case. */
export const APRON_MARGIN = 1.05;
const APRON_CORNER = 1.25;
/** Parvis : profondeur (cases) devant l'emprise et demi-largeur maximale. */
const PARVIS_DEPTH = 1.2;
const PARVIS_HALF_WIDTH = 1.0;
/** Rayon de l'union lissee (cases) : arrondi des jonctions. */
export const JOIN = 0.7;
export const CELL_APRON: ApronStyle = { margin: APRON_MARGIN, corner: APRON_CORNER, parvisDepth: PARVIS_DEPTH, parvisHalfWidth: PARVIS_HALF_WIDTH, parvisCorner: 0.75 };
export const COMPACT_APRON: ApronStyle = { margin: 0.45, corner: 0.55, parvisDepth: 0.95, parvisHalfWidth: 0.75, parvisCorner: 0.5 };

/** Rectangle arrondi oriente : centre, demi-cotes (avant arrondi), rotation Three.js, rayon des coins. */
export function boxShape(x: number, z: number, halfW: number, halfD: number, rotationY: number, radius: number): DirtShape {
  return { kind: 'box', x, z, halfW, halfD, cos: Math.cos(rotationY), sin: Math.sin(rotationY), radius: Math.min(radius, halfW, halfD) };
}

/** Le batiment a-t-il une entree identifiable (porte face +Z) ? */
export function hasEntrance(buildingId: string): boolean {
  if (buildingId === 'ballista' || buildingId === 'tower') return false;
  return getBuilding(buildingId).wallPiece === undefined;
}

/** Abords (et parvis) d'un batiment `buildingId` centre en (x, z), tourne de `rotationY` (rotation visuelle). */
export function buildingDirtShapes(buildingId: string, x: number, z: number, rotationY: number, style: ApronStyle = CELL_APRON): DirtShape[] {
  const { tilesX, tilesZ } = buildingFootprintTiles(buildingId);
  const shapes: DirtShape[] = [boxShape(x, z, tilesX / 2 + style.margin, tilesZ / 2 + style.margin, rotationY, style.corner)];
  if (hasEntrance(buildingId)) {
    // Avant du modele : axe local +Z, soit (sin, cos) dans le monde (core/orientedBox.ts).
    const fx = Math.sin(rotationY);
    const fz = Math.cos(rotationY);
    const d = tilesZ / 2 + style.margin + style.parvisDepth / 2 - 0.35;
    shapes.push(boxShape(x + fx * d, z + fz * d, Math.min(style.parvisHalfWidth, tilesX / 2), style.parvisDepth / 2, rotationY, style.parvisCorner));
  }
  return shapes;
}

/** Point devant l'entree d'un batiment (depart d'une liaison), ou son centre sans entree. */
export function entrancePoint(buildingId: string, x: number, z: number, rotationY: number, style: ApronStyle = CELL_APRON): { x: number; z: number } {
  if (!hasEntrance(buildingId)) return { x, z };
  const { tilesZ } = buildingFootprintTiles(buildingId);
  const d = tilesZ / 2 + style.margin + style.parvisDepth - 0.4;
  return { x: x + Math.sin(rotationY) * d, z: z + Math.cos(rotationY) * d };
}

/** Distance signee du point (px, pz) a la forme (negative dedans). */
export function shapeDistance(s: DirtShape, px: number, pz: number): number {
  if (s.kind === 'box') {
    const dx = px - s.x;
    const dz = pz - s.z;
    // Repere local (core/orientedBox.ts : monde = centre + lx.(cos, -sin) + lz.(sin, cos)).
    const lx = dx * s.cos - dz * s.sin;
    const lz = dx * s.sin + dz * s.cos;
    const qx = Math.abs(lx) - s.halfW + s.radius;
    const qz = Math.abs(lz) - s.halfD + s.radius;
    return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - s.radius;
  }
  if (s.kind === 'path') {
    // Distance exacte au trace (minimum sur ses troncons) : epaisseur constante, aucune union entre troncons.
    let d = Infinity;
    const p = s.points;
    for (let i = 0; i < p.length - 1; i++) d = Math.min(d, capsuleDistance(p[i]!.x, p[i]!.z, p[i + 1]!.x, p[i + 1]!.z, p[i]!.r, p[i + 1]!.r, px, pz));
    return p.length === 1 ? Math.hypot(px - p[0]!.x, pz - p[0]!.z) - p[0]!.r : d;
  }
  return capsuleDistance(s.ax, s.az, s.bx, s.bz, s.ra, s.rb, px, pz);
}

function capsuleDistance(ax: number, az: number, bx: number, bz: number, ra: number, rb: number, px: number, pz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const len2 = vx * vx + vz * vz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / len2)) : 0;
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t)) - (ra + (rb - ra) * t);
}

/** Mesures répétées sur une même forme (texture des chemins). Un groupe de tronçons
 *  ne peut pas améliorer la distance connue si son rectangle, même élargi de son
 *  plus grand rayon, est trop loin. Chaque tronçon retenu garde son calcul exact. */
export function prepareShapeDistance(shape: DirtShape): (x: number, z: number) => number {
  if (shape.kind !== 'path' || shape.points.length <= 9) return (x, z) => shapeDistance(shape, x, z);
  const points = shape.points;
  type Query = (x: number, z: number, best: number) => number;
  function group(first: number, last: number): Query {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity, maxRadius = 0;
    for (let i = first; i <= last; i++) {
      const p = points[i]!;
      minX = Math.min(minX, p.x);
      minZ = Math.min(minZ, p.z);
      maxX = Math.max(maxX, p.x);
      maxZ = Math.max(maxZ, p.z);
      maxRadius = Math.max(maxRadius, p.r);
    }
    let visit: Query;
    if (last - first <= 8) {
      visit = (x, z, best) => {
        for (let i = first; i < last; i++) {
          const a = points[i]!, b = points[i + 1]!;
          best = Math.min(best, capsuleDistance(a.x, a.z, b.x, b.z, a.r, b.r, x, z));
        }
        return best;
      };
    } else {
      const mid = (first + last) >>> 1;
      const left = group(first, mid), right = group(mid, last);
      // Visiter d'abord le côté probablement le plus proche donne une borne plus serrée.
      const a = points[(first + mid) >>> 1]!, b = points[(mid + last) >>> 1]!;
      const dx = b.x - a.x, dz = b.z - a.z;
      const midX = (a.x + b.x) / 2, midZ = (a.z + b.z) / 2;
      visit = (x, z, best) => (x - midX) * dx + (z - midZ) * dz > 0
        ? left(x, z, right(x, z, best))
        : right(x, z, left(x, z, best));
    }
    return (x, z, best) => {
      const reach = best + maxRadius;
      const dx = Math.max(minX - x, 0, x - maxX), dz = Math.max(minZ - z, 0, z - maxZ);
      if (reach < 0 || dx * dx + dz * dz > reach * reach + 1e-12) return best;
      return visit(x, z, best);
    };
  }
  const nearest = group(0, points.length - 1);
  return (x, z) => nearest(x, z, Infinity);
}

/** Union lissee de deux distances (polynomiale, rayon k). */
export function smoothUnion(a: number, b: number, k = JOIN): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Distance du point a l'union lissee des formes (Infinity sans forme). */
export function dirtDistance(shapes: readonly DirtShape[], px: number, pz: number, k = JOIN): number {
  let d = Infinity;
  for (const s of shapes) {
    const e = shapeDistance(s, px, pz);
    d = d === Infinity ? e : smoothUnion(d, e, k);
  }
  return d;
}

/** Boite englobante (monde) des formes, `pad` cases autour. */
export function shapesBounds(shapes: readonly DirtShape[], pad = 1): { minX: number; maxX: number; minZ: number; maxZ: number } {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of shapes) {
    if (s.kind === 'path') {
      for (const p of s.points) { minX = Math.min(minX, p.x - p.r); maxX = Math.max(maxX, p.x + p.r); minZ = Math.min(minZ, p.z - p.r); maxZ = Math.max(maxZ, p.z + p.r); }
      continue;
    }
    const r = s.kind === 'box' ? Math.hypot(s.halfW, s.halfD) : Math.max(s.ra, s.rb);
    const xs = s.kind === 'box' ? [s.x] : [s.ax, s.bx];
    const zs = s.kind === 'box' ? [s.z] : [s.az, s.bz];
    for (const x of xs) { minX = Math.min(minX, x - r); maxX = Math.max(maxX, x + r); }
    for (const z of zs) { minZ = Math.min(minZ, z - r); maxZ = Math.max(maxZ, z + r); }
  }
  return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
}

/** Chemin (polyligne) : UNE forme, demi-largeur progressive `halfWidth(abscisse)` (2026-11-29, G77 : avant, un
 *  chapelet de capsules, voir l'en-tete). */
export function pathShapes(line: readonly { x: number; z: number }[], halfWidth: (s: number) => number): DirtShape[] {
  if (line.length === 0) return [];
  const points: { x: number; z: number; r: number }[] = [];
  let s = 0;
  for (let i = 0; i < line.length; i++) {
    if (i > 0) s += Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.z - line[i - 1]!.z);
    points.push({ x: line[i]!.x, z: line[i]!.z, r: halfWidth(s) });
  }
  return [{ kind: 'path', points }];
}

/** Petits trous d'herbe (au plus `maxSize` cases, entierement entoures de terre, voisinage par les cotes) dans
 *  `bounds` : cases a ajouter a la terre. Un ilot d'une ou deux cases au milieu d'une place ne se lit pas comme de
 *  l'herbe mais comme un defaut. */
export function smallHoles(
  isDirt: (x: number, z: number) => boolean,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  maxSize = 4,
): { x: number; z: number }[] {
  const x0 = Math.floor(bounds.minX) - 1, x1 = Math.ceil(bounds.maxX) + 1;
  const z0 = Math.floor(bounds.minZ) - 1, z1 = Math.ceil(bounds.maxZ) + 1;
  const w = x1 - x0 + 1, h = z1 - z0 + 1;
  const seen = new Uint8Array(w * h);
  const out: { x: number; z: number }[] = [];
  for (let sz = 0; sz < h; sz++) {
    for (let sx = 0; sx < w; sx++) {
      if (seen[sz * w + sx] || isDirt(x0 + sx, z0 + sz)) continue;
      const comp: number[] = [];
      let open = false;
      const stack = [sz * w + sx];
      seen[sz * w + sx] = 1;
      while (stack.length > 0) {
        const i = stack.pop()!;
        comp.push(i);
        const x = i % w, z = Math.floor(i / w);
        if (x === 0 || z === 0 || x === w - 1 || z === h - 1) open = true;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = x + dx, nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
          const j = nz * w + nx;
          if (seen[j] || isDirt(x0 + nx, z0 + nz)) continue;
          seen[j] = 1;
          stack.push(j);
        }
      }
      if (!open && comp.length <= maxSize) for (const i of comp) out.push({ x: x0 + (i % w), z: z0 + Math.floor(i / w) });
    }
  }
  return out;
}

/** Cases (coordonnees entieres) dont le centre est dans l'union lissee des formes, dans `bounds`, plus une
 *  distance supplementaire facultative (`extra`, deja signee : terre existante) unie de la meme facon. */
export function dirtCells(
  shapes: readonly DirtShape[],
  canPaint: (x: number, z: number) => boolean,
  extra?: (x: number, z: number) => number,
  bounds = shapesBounds(shapes),
): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (let z = Math.floor(bounds.minZ); z <= Math.ceil(bounds.maxZ); z++) {
    for (let x = Math.floor(bounds.minX); x <= Math.ceil(bounds.maxX); x++) {
      let d = dirtDistance(shapes, x + 0.5, z + 0.5);
      if (extra) d = smoothUnion(d, extra(x, z));
      if (d < 0 && canPaint(x, z)) out.push({ x, z });
    }
  }
  return out;
}
