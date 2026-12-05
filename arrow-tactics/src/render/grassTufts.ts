import type { PathMask } from './pathMask';
import * as THREE from 'three';
import { obstacleBounds, type ObstacleBounds } from '../config/constants';
import { buildSurfaceIndex, groundMatiere } from '../config/groundSurfaces';
import { CAMP_CLEAR_RADIUS, cellKey, type MapDef, type TerrainCellDef } from '../config/mapDef';
import { getStartingBasePreset, inGateApproach, STARTING_BASE_WALLS_BUILT, startingBaseLayoutOf } from '../config/startingBase';
import type { TerrainHeightField } from '../config/terrainElevation';
import { Rng } from '../core/rng';
import { groundNoise } from './groundSurfaces';
import { hillHeightAt } from './hillShape';
import { applyContactShading } from './contactMap';
import { ambiance } from './ambiance';
import { biomeTuftDensity } from '../config/biomeGround';
import { groundNaturalField } from './groundDemo';
import { ESSAI_ETAT, ESSAI_G84, surEssai } from './essaiG84';
import { essaiTouffes } from './essaiTouffes';

/**
 * TOUFFES D'HERBE (2026-11-06, demande d'Antoine) : petits accents low-poly qui cassent le vide
 * du terrain herbeux. Purement visuel : ni la carte, ni la navigation, ni les collisions ne les
 * voient, et aucun pointage ne les touche. Deterministe : RNG a graine, propre a ce decor (celle
 * de la simulation n'est jamais lue), meme carte -> memes touffes. Valeurs PROVISOIRES.
 *
 * Deux geometries partagees (brins pointus, plante basse a trois feuilles), donc deux
 * InstancedMesh pour toute la carte, soit 2 draw calls, sans ombre projetee. Pas de morceaux : ils
 * ajouteraient des draw calls pour economiser quelques milliers de sommets. Au dezoom, seule une
 * partie des instances est dessinee (ordre melange a la construction, donc sans trou visible).
 *
 * Presence continue, sans alternance de zones nues et de zones decorees : le bruit de groupement
 * ne fait que moduler la densite. Trois tailles de brins (les hautes herbes restent minoritaires).
 *
 * Jamais sur l'eau, la terre, une pente, une falaise, un obstacle, une ressource, un camp neutre
 * ni aux abords d'une porte ; clairsemees dans la cour centrale du camp de depart, plus nombreuses
 * vers sa peripherie et contre les arbres. Les batiments, chantiers, murs et chemins apparaissent
 * en jeu : main.ts retire les touffes sous eux (clearFootprint, clearWall, clearCells).
 */

/** Part des cases qui portent un petit groupe de touffes, dans une zone fournie. */
const GROUP_DENSITY = 0.68;
/** Densite gardee sur les zones les moins fournies du bruit de groupement. */
const BALD_DENSITY = 0.5;
/** Facteur de densite contre un arbre (lisiere, bosquet). */
const NEAR_TREE_BOOST = 1.5;
/** Cour du camp : densite gardee au centre, rayons (cases) ou elle revient a 1, puis renfort sur la
 *  peripherie interieure, de ce rayon jusqu'aux murs (qui, avec les portes, y retirent deja
 *  beaucoup de touffes). */
const YARD_DENSITY = 0.3;
const YARD_RADII = [6, 12.5] as const;
const YARD_EDGE_BOOST = 1.5;
/** Part des groupes de plantes basses ; parts des hautes herbes et des herbes moyennes parmi les
 *  brins (le reste : petites touffes). */
const CLOVER_SHARE = 0.2;
const TALL_SHARE = 0.12;
const MEDIUM_SHARE = 0.43;
/** Ecart minimal (cases) d'une touffe a une case qui n'est pas de l'herbe, et rayon (cases) qui doit
 *  rester plat autour d'elle (pente, pied ou haut d'une falaise). */
const GRASS_MARGIN = 0.55;
const FLAT_RADIUS = 0.4;
/** Abords d'une porte du camp (cases) : demi-largeur, de part et d'autre de l'enceinte. */
const GATE_HALF_WIDTH = 3;
const GATE_REACH = 4;
// Camp sans palissade (2026-12-05, config/startingBase.ts STARTING_BASE_WALLS_BUILT) : ni couloir sans touffes aux anciennes
// portes (GATE_*), ni couronne plus fournie contre l'ancien mur (YARD_EDGE_BOOST, coupee net au rayon de l'enceinte) :
// les deux dessinaient l'enceinte disparue autour des bouts de chemin. La cour reste plus clairsemee au centre.
/** Marges (cases) autour d'une emprise ; rayons autour d'un mur et d'une porte. */
const FOOTPRINT_MARGIN = 0.35;
const WALL_RADIUS = 0.7;
const DOOR_RADIUS = 2.2;
/** Dessinees au dezoom : toutes jusqu'a LOD_FULL_VIEW (hauteur de vue), LOD_MIN_SHARE a LOD_FAR_VIEW. */
const LOD_FULL_VIEW = 22;
const LOD_FAR_VIEW = 31;
const LOD_MIN_SHARE = 0.75;

/** Teintes (lineaires) : pointe des brins ; la base est assombrie par la geometrie. Proches du sol
 *  affiche par `meadow` (render/groundLook.ts) : a remesurer si sa teinte change. */
const BLADE_TINTS: readonly (readonly [number, number, number])[] = [
  [0.17, 0.41, 0.09],
  [0.1, 0.3, 0.075],
  [0.21, 0.41, 0.09],
];
const CLOVER_TINTS: readonly (readonly [number, number, number])[] = [
  [0.075, 0.25, 0.07],
  [0.1, 0.3, 0.08],
];
/** Touffes de bord des chemins (planterBord) : l'herbe du lieu, aux teintes des brins de la prairie (maquette du
 *  27/11 : les grandes rosettes claires de la passe precedente se lisaient comme des taches jaunes). */
const BORD_TINTS: readonly (readonly [number, number, number])[] = [
  [0.19, 0.42, 0.09],
  [0.15, 0.36, 0.08],
  [0.21, 0.42, 0.09],
];

interface Tuft {
  x: number;
  z: number;
  y: number;
  yaw: number;
  width: number;
  height: number;
  tint: readonly [number, number, number];
  shade: number;
}

/** Sommets d'un triangle, normale vers le haut : les brins prennent la lumiere du sol, vus de
 *  n'importe quel cote, plutot que de virer au noir sur une face a l'ombre. */
function tuftGeometry(tris: readonly (readonly (readonly [number, number, number, number])[])[]): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  for (const tri of tris) {
    for (const [x, y, z, light] of tri) {
      position.push(x, y, z);
      normal.push(0, 1, 0);
      color.push(light, light, light);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geometry;
}

/** Quatre brins pointus (un triangle chacun), hauteur 1, largeur d'environ 1 : base sombre, pointe claire. */
function bladesGeometry(): THREE.BufferGeometry {
  const blades = [
    { angle: 0.5, height: 1, lean: 0.34, width: 0.3 },
    { angle: 2.2, height: 0.74, lean: 0.46, width: 0.34 },
    { angle: 3.7, height: 0.88, lean: 0.38, width: 0.28 },
    { angle: 5.3, height: 0.6, lean: 0.5, width: 0.32 },
  ];
  return tuftGeometry(blades.map(({ angle, height, lean, width }) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const bx = c * 0.1;
    const bz = s * 0.1;
    return [
      [bx - s * width / 2, 0, bz + c * width / 2, 0.55],
      [bx + s * width / 2, 0, bz - c * width / 2, 0.55],
      [c * lean, height, s * lean, 1.05],
    ] as const;
  }));
}

/** Plante basse : trois feuilles en losange (deux triangles chacune), rayon 1, hauteur 1. */
function cloverGeometry(): THREE.BufferGeometry {
  const tris: (readonly (readonly [number, number, number, number])[])[] = [];
  for (const angle of [0.3, 2.4, 4.4]) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const inner = [0, 0.15, 0, 0.72] as const;
    const left = [c * 0.55 - s * 0.36, 1, s * 0.55 + c * 0.36, 1] as const;
    const right = [c * 0.55 + s * 0.36, 1, s * 0.55 - c * 0.36, 1] as const;
    const tip = [c, 0.75, s, 1.08] as const;
    tris.push([inner, left, right], [left, tip, right]);
  }
  return tuftGeometry(tris);
}

/** Partages par tous les plateaux, jamais liberes. `bord` : materiau des touffes de bord des chemins (planterBord). */
let shared: { blades: THREE.BufferGeometry; clover: THREE.BufferGeometry; material: THREE.MeshLambertMaterial; bord: THREE.MeshLambertMaterial } | null = null;

/** Graphic Lab V2 (render/visualPreset.ts, main.ts) : multiplicateur lineaire des teintes de toutes
 *  les touffes (couleur du materiau partage) ; neutre sans preset. Ni geometrie ni densite. */
let tuftTint: readonly [number, number, number] = [1, 1, 1];

/** Proposition d'essai `?ambiance=` (render/ambiance.ts) : teinte des touffes en plus ; [1, 1, 1] sans ambiance. */
const AMBIANCE_TUFTS = ambiance()?.tufts ?? ([1, 1, 1] as const);

export function setTuftTint(tint: readonly [number, number, number]): void {
  tuftTint = tint;
  for (const material of shared ? [shared.material, shared.bord] : []) material.color.setRGB(tint[0] * AMBIANCE_TUFTS[0], tint[1] * AMBIANCE_TUFTS[1], tint[2] * AMBIANCE_TUFTS[2], THREE.LinearSRGBColorSpace);
}

/** Materiau des touffes ; `bord` : celui des touffes de bord des chemins, que la regle « aucune touffe dans la terre
 *  qui avance » ne replie pas (render/essaiTouffes.ts). */
function tuftMaterial(bord: boolean): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.color.setRGB(tuftTint[0] * AMBIANCE_TUFTS[0], tuftTint[1] * AMBIANCE_TUFTS[1], tuftTint[2] * AMBIANCE_TUFTS[2], THREE.LinearSRGBColorSpace);
  // Deux faces sans retourner la normale (voir tuftGeometry).
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n\tnormal = normalize( vNormal );');
    // ESSAI G84 (`?essai`, render/essaiTouffes.ts) : vent, brins retires sous les sols d'essai.
    if (ESSAI_G84) essaiTouffes(shader, bord);
  };
  material.customProgramCacheKey = () => (ESSAI_G84 ? 'grass-tuft-essai-g84-suite' : 'grass-tuft') + (bord ? '-bord' : '');
  // Ombre de contact et voile de brume (render/contactMap.ts, rendu officiel 2026-11-07).
  applyContactShading(material);
  return material;
}

function sharedAssets(): NonNullable<typeof shared> {
  if (!shared) shared = { blades: bladesGeometry(), clover: cloverGeometry(), material: tuftMaterial(false), bord: tuftMaterial(true) };
  return shared;
}

/** Touffes de la carte `map`, dans un ordre melange (voir LOD). */
/** `extra` (ESSAI, etat `herbe`) : 0, les touffes du jeu ; 1 ou 2, un semis SUPPLEMENTAIRE de petites touffes (suite
 *  aleatoire propre, repartition par amas : zones calmes et zones fournies de quelques cases). */
function scatterTufts(map: MapDef, cells: readonly TerrainCellDef[], field: TerrainHeightField, paths: PathMask | null, extra = 0): { blades: Tuft[]; clover: Tuft[] } {
  const rng = new Rng((((map.generator?.seed ?? 0) ^ 0x2f6e2b1d) + extra * 0x9e3779b1) >>> 0);
  const painted = buildSurfaceIndex(map.surfaceCells);
  const grass = new Set<string>();
  for (const c of cells) {
    const key = cellKey(c.x, c.z);
    const surface = painted.get(key);
    // Matieres (G82) : touffes aussi, comme sur l'herbe de l'essai `?matieres=` (render/groundDemo.ts).
    if (c.terrain === 'grass' && (!surface || surface.startsWith('herbe-') || groundMatiere(surface) || paths?.hidden.has(key))) grass.add(key);
  }

  // Obstacles, ressources : rectangles rangees par case touchee.
  const blockedByCell = new Map<string, ObstacleBounds[]>();
  const block = (b: ObstacleBounds): void => {
    for (let z = Math.floor(b.minZ); z <= Math.floor(b.maxZ); z++) {
      for (let x = Math.floor(b.minX); x <= Math.floor(b.maxX); x++) {
        const key = cellKey(x, z);
        const list = blockedByCell.get(key);
        if (list) list.push(b);
        else blockedByCell.set(key, [b]);
      }
    }
  };
  const nearTree = new Set<string>();
  for (const o of map.obstacles) {
    const b = obstacleBounds(o);
    block({ minX: b.minX - FOOTPRINT_MARGIN, maxX: b.maxX + FOOTPRINT_MARGIN, minZ: b.minZ - FOOTPRINT_MARGIN, maxZ: b.maxZ + FOOTPRINT_MARGIN });
    if (o.kind !== 'tree') continue;
    const cx = Math.floor((b.minX + b.maxX) / 2);
    const cz = Math.floor((b.minZ + b.maxZ) / 2);
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) nearTree.add(cellKey(cx + dx, cz + dz));
  }
  const isBlocked = (x: number, z: number): boolean => (blockedByCell.get(cellKey(Math.floor(x), Math.floor(z))) ?? []).some((b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);

  const layout = startingBaseLayoutOf(map);
  const campRadius = layout ? getStartingBasePreset(layout.preset).enclosure.radius : 0;
  const nearCamp = (x: number, z: number): boolean => (map.camps ?? []).some((c) => Math.hypot(x - c.x, z - c.z) <= CAMP_CLEAR_RADIUS + 1.5);
  const onGrass = (x: number, z: number): boolean => [-GRASS_MARGIN, GRASS_MARGIN].every((dx) => [-GRASS_MARGIN, GRASS_MARGIN].every((dz) => grass.has(cellKey(Math.floor(x + dx), Math.floor(z + dz)))));
  // Bruit de groupement, decale par la graine : des zones plus fournies que d'autres, jamais nues.
  const nx = rng.next() * 512;
  const nz = rng.next() * 512;

  // Sol naturel d'un biome (render/groundDemo.ts, pose avant les touffes) : densite par case et teinte des touffes.
  const natural = groundNaturalField();
  const biomeTint = natural?.biome.tufts.tint ?? null;
  const blades: Tuft[] = [];
  const clover: Tuft[] = [];
  for (const c of cells) {
    const cx = c.x + 0.5;
    const cz = c.z + 0.5;
    if (!grass.has(cellKey(c.x, c.z)) || nearCamp(cx, cz)) continue;
    let yard = 1;
    if (layout) {
      const ox = c.x - Math.floor(layout.origin.x);
      const oz = c.z - Math.floor(layout.origin.z);
      if (STARTING_BASE_WALLS_BUILT && inGateApproach(ox, oz, campRadius - GATE_REACH + 1, GATE_HALF_WIDTH, campRadius + GATE_REACH)) continue;
      const d = Math.hypot(cx - layout.origin.x, cz - layout.origin.z);
      const t = (d - YARD_RADII[0]) / (YARD_RADII[1] - YARD_RADII[0]);
      yard = (YARD_DENSITY + (1 - YARD_DENSITY) * Math.min(1, Math.max(0, t))) * (STARTING_BASE_WALLS_BUILT && d >= YARD_RADII[1] && d < campRadius ? YARD_EDGE_BOOST : 1);
    }
    const t = (groundNoise((c.x + nx) * 0.6, (c.z + nz) * 0.6) - 0.34) / 0.3;
    const clump = BALD_DENSITY + (1 - BALD_DENSITY) * Math.min(1, Math.max(0, t));
    // Biome (G83, config/biomeGround.ts) : densite du biome (desert : pres de l'eau seulement).
    let density = GROUP_DENSITY * clump * yard * (nearTree.has(cellKey(c.x, c.z)) ? NEAR_TREE_BOOST : 1) * biomeTuftDensity(natural, c.x, c.z);
    // ESSAI (semis supplementaire) : par amas (bruit de 6 cases : de 0,3 a 1,7 fois la densite, moyenne proche de 1).
    if (extra > 0) density *= 0.3 + 1.4 * Math.min(1, Math.max(0, (groundNoise((c.x + nx) * 0.17 + extra * 31, (c.z + nz) * 0.17) - 0.3) / 0.4));
    if (rng.next() >= density) continue;

    // Petit groupe : 1 a 3 touffes de meme nature, serrees autour d'un point de la case.
    const gx = c.x + 0.2 + rng.next() * 0.6;
    const gz = c.z + 0.2 + rng.next() * 0.6;
    const isClover = rng.next() < CLOVER_SHARE;
    const countRoll = rng.next();
    const count = countRoll < 0.5 ? 1 : countRoll < 0.85 ? 2 : 3;
    const tints = isClover ? CLOVER_TINTS : BLADE_TINTS;
    const tint0 = tints[Math.floor(rng.next() * tints.length)]!;
    const tint = biomeTint ? ([tint0[0] * biomeTint[0], tint0[1] * biomeTint[1], tint0[2] * biomeTint[2]] as const) : tint0;
    for (let i = 0; i < count; i++) {
      const a = rng.next() * Math.PI * 2;
      const r = i === 0 ? 0 : 0.18 + rng.next() * 0.3;
      const x = gx + Math.cos(a) * r;
      const z = gz + Math.sin(a) * r;
      const yaw = rng.next() * Math.PI * 2;
      // ESSAI (semis supplementaire) : petites touffes seulement (aucune haute herbe), un peu plus basses.
      const size = (0.85 + rng.next() * 0.3) * (extra > 0 ? 0.86 : 1);
      const shade = 0.9 + rng.next() * 0.2;
      const kind = extra > 0 ? TALL_SHARE + rng.next() * (1 - TALL_SHARE) : rng.next();
      // Chemins (render/pathMask.ts) : aucune touffe ordinaire sur la terre (les touffes de bord sont a part, planterBord).
      if (isBlocked(x, z) || !onGrass(x, z) || paths?.coversDirt(x, z) || field.flatLevelOver(x - FLAT_RADIUS, x + FLAT_RADIUS, z - FLAT_RADIUS, z + FLAT_RADIUS) === null) continue;
      const y = hillHeightAt(field, x, z);
      if (isClover) clover.push({ x, z, y, yaw, width: 0.23 * size, height: 0.08 * size, tint, shade });
      else if (kind < TALL_SHARE) blades.push({ x, z, y, yaw, width: 0.24 * size, height: 0.52 * size, tint, shade });
      else if (kind < TALL_SHARE + MEDIUM_SHARE) blades.push({ x, z, y, yaw, width: 0.32 * size, height: 0.31 * size, tint, shade });
      else blades.push({ x, z, y, yaw, width: 0.25 * size, height: 0.19 * size, tint, shade });
    }
  }
  const shuffle = (list: Tuft[]): void => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
  };
  shuffle(blades);
  shuffle(clover);
  return { blades, clover };
}

/** ESSAI (herbe x 6 a x 30, semis a la demande) : ce que lit le semis d'une carte, calcule une fois. Memes tests, dans le
 *  meme ordre et avec les memes calculs que scatterTufts (memes tirages, donc memes touffes), mais sur des grilles
 *  numeriques plutot que des cles texte, et sans objet par touffe (passe « herbe x 20 et x 30 » : scatterTufts coutait
 *  0,6 s par semis, et chaque touffe environ 340 octets de memoire). */
interface ContexteSemis {
  paths: PathMask | null;
  seed: number;
  cells: readonly TerrainCellDef[];
  field: TerrainHeightField;
  /** Par case de `cells` (meme ordre) : 1 si elle porte des touffes (herbe, hors camp neutre et abords d'une porte) ;
   *  facteur de la cour du camp ; contre un arbre ; densite du biome. */
  actif: Uint8Array;
  yard: Float64Array;
  arbre: Uint8Array;
  biome: Float64Array;
  /** Grilles sur les bornes de la carte, une case de marge (x0, z0 : coin) : herbe (0 / 1) ; niveau (NaN : pente). */
  x0: number;
  z0: number;
  w: number;
  h: number;
  herbe: Uint8Array;
  niveau: Float64Array;
  /** Obstacles et ressources (rectangles elargis), par case touchee : dans la grille (indice d'une liste, -1 : aucun),
   *  hors grille (cle numerique). */
  bloqueGrille: Int32Array;
  bloqueListes: ObstacleBounds[][];
  bloque: Map<number, ObstacleBounds[]>;
  /** Hauteur du sol, quand elle est la meme partout dans la case (NaN : la calculer au point), calculee a la premiere
   *  touffe de la case. */
  hauteur: Float64Array;
  hauteurConnue: Uint8Array;
  teinte: readonly [number, number, number] | null;
  /** Touffes d'un semis avant melange (brins, trefles) : PAS_SEMIS nombres par touffe, reutilises d'un semis a l'autre. */
  tampons: [Float64Array, Float64Array];
}

/** Cle numerique d'une case (ou d'un paquet de cases), coordonnees entre -4096 et 4095. */
const cleCase = (x: number, z: number): number => (x + 4096) * 8192 + (z + 4096);
/** x, z, y, lacet, largeur, hauteur, puis la couleur (r, g, b). */
const PAS_SEMIS = 9;

function contexteSemis(map: MapDef, cells: readonly TerrainCellDef[], field: TerrainHeightField, paths: PathMask | null): ContexteSemis {
  const painted = buildSurfaceIndex(map.surfaceCells);
  let minX = 0, maxX = 0, minZ = 0, maxZ = 0;
  cells.forEach((c, i) => {
    if (i === 0 || c.x < minX) minX = c.x;
    if (i === 0 || c.x > maxX) maxX = c.x;
    if (i === 0 || c.z < minZ) minZ = c.z;
    if (i === 0 || c.z > maxZ) maxZ = c.z;
  });
  const x0 = minX - 1;
  const z0 = minZ - 1;
  const w = maxX - minX + 3;
  const h = maxZ - minZ + 3;
  const herbe = new Uint8Array(w * h);
  for (const c of cells) {
    const key = cellKey(c.x, c.z);
    const surface = painted.get(key);
    if (c.terrain === 'grass' && (!surface || surface.startsWith('herbe-') || groundMatiere(surface) || paths?.hidden.has(key))) herbe[(c.z - z0) * w + (c.x - x0)] = 1;
  }
  const niveau = new Float64Array(w * h);
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      const e = field.entryAt(x + x0, z + z0);
      niveau[z * w + x] = e?.slope ? NaN : e?.level ?? 0;
    }
  }
  const bloque = new Map<number, ObstacleBounds[]>();
  const bloqueGrille = new Int32Array(w * h).fill(-1);
  const bloqueListes: ObstacleBounds[][] = [];
  const arbreGrille = new Uint8Array(w * h);
  for (const o of map.obstacles) {
    const b0 = obstacleBounds(o);
    const b = { minX: b0.minX - FOOTPRINT_MARGIN, maxX: b0.maxX + FOOTPRINT_MARGIN, minZ: b0.minZ - FOOTPRINT_MARGIN, maxZ: b0.maxZ + FOOTPRINT_MARGIN };
    for (let z = Math.floor(b.minZ); z <= Math.floor(b.maxZ); z++) {
      for (let x = Math.floor(b.minX); x <= Math.floor(b.maxX); x++) {
        const gx = x - x0;
        const gz = z - z0;
        if (gx >= 0 && gz >= 0 && gx < w && gz < h) {
          let li = bloqueGrille[gz * w + gx]!;
          if (li < 0) {
            li = bloqueListes.length;
            bloqueListes.push([]);
            bloqueGrille[gz * w + gx] = li;
          }
          bloqueListes[li]!.push(b);
          continue;
        }
        const key = cleCase(x, z);
        const list = bloque.get(key);
        if (list) list.push(b);
        else bloque.set(key, [b]);
      }
    }
    if (o.kind !== 'tree') continue;
    const cx = Math.floor((b0.minX + b0.maxX) / 2);
    const cz = Math.floor((b0.minZ + b0.maxZ) / 2);
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const gx = cx + dx - x0;
        const gz = cz + dz - z0;
        if (gx >= 0 && gz >= 0 && gx < w && gz < h) arbreGrille[gz * w + gx] = 1;
      }
    }
  }
  const layout = startingBaseLayoutOf(map);
  const campRadius = layout ? getStartingBasePreset(layout.preset).enclosure.radius : 0;
  const camps = map.camps ?? [];
  const natural = groundNaturalField();
  const actif = new Uint8Array(cells.length);
  const yard = new Float64Array(cells.length);
  const arbre = new Uint8Array(cells.length);
  const biome = new Float64Array(cells.length);
  cells.forEach((c, i) => {
    const cx = c.x + 0.5;
    const cz = c.z + 0.5;
    const g = (c.z - z0) * w + (c.x - x0);
    if (!herbe[g] || camps.some((k) => Math.hypot(cx - k.x, cz - k.z) <= CAMP_CLEAR_RADIUS + 1.5)) return;
    let f = 1;
    if (layout) {
      const ox = c.x - Math.floor(layout.origin.x);
      const oz = c.z - Math.floor(layout.origin.z);
      if (STARTING_BASE_WALLS_BUILT && inGateApproach(ox, oz, campRadius - GATE_REACH + 1, GATE_HALF_WIDTH, campRadius + GATE_REACH)) return;
      const d = Math.hypot(cx - layout.origin.x, cz - layout.origin.z);
      const t = (d - YARD_RADII[0]) / (YARD_RADII[1] - YARD_RADII[0]);
      f = (YARD_DENSITY + (1 - YARD_DENSITY) * Math.min(1, Math.max(0, t))) * (STARTING_BASE_WALLS_BUILT && d >= YARD_RADII[1] && d < campRadius ? YARD_EDGE_BOOST : 1);
    }
    actif[i] = 1;
    yard[i] = f;
    arbre[i] = arbreGrille[g]!;
    biome[i] = biomeTuftDensity(natural, c.x, c.z);
  });
  return {
    seed: map.generator?.seed ?? 0, cells, field, paths, actif, yard, arbre, biome, x0, z0, w, h, herbe, niveau, bloqueGrille, bloqueListes, bloque,
    hauteur: new Float64Array(w * h), hauteurConnue: new Uint8Array(w * h),
    teinte: natural?.biome.tufts.tint ?? null, tampons: [new Float64Array(PAS_SEMIS * 4096), new Float64Array(PAS_SEMIS * 4096)],
  };
}

/** ESSAI : semis supplementaire `extra` (> 0), touffe pour touffe celui de scatterTufts(map, cells, field, extra) et dans
 *  le meme ordre (memes melanges) ; `poser(sorte, tampon, debut)` recoit chaque touffe (0 brins, 1 trefles ; PAS_SEMIS
 *  nombres a partir de `debut`). */
function semerEssai(ctx: ContexteSemis, extra: number, poser: (sorte: 0 | 1, d: Float64Array, o: number) => void): void {
  const { cells, field, actif, yard, arbre, biome, x0, z0, w, h, herbe, niveau, bloqueGrille, bloqueListes, bloque, hauteur, hauteurConnue, teinte } = ctx;
  const rng = new Rng(((ctx.seed ^ 0x2f6e2b1d) + extra * 0x9e3779b1) >>> 0);
  const nx = rng.next() * 512;
  const nz = rng.next() * 512;
  const compte: [number, number] = [0, 0];
  const garder = (s: 0 | 1, x: number, z: number, y: number, yaw: number, wd: number, ht: number, r: number, g: number, b: number): void => {
    let d = ctx.tampons[s];
    const o = compte[s] * PAS_SEMIS;
    if (o + PAS_SEMIS > d.length) {
      const plus = new Float64Array(d.length * 2);
      plus.set(d);
      ctx.tampons[s] = d = plus;
    }
    d[o] = x; d[o + 1] = z; d[o + 2] = y; d[o + 3] = yaw; d[o + 4] = wd; d[o + 5] = ht; d[o + 6] = r; d[o + 7] = g; d[o + 8] = b;
    compte[s]++;
  };
  const herbeEn = (x: number, z: number): boolean => {
    const gx = x - x0;
    const gz = z - z0;
    return gx >= 0 && gz >= 0 && gx < w && gz < h && herbe[gz * w + gx] === 1;
  };
  const surHerbe = (x: number, z: number): boolean => herbeEn(Math.floor(x - GRASS_MARGIN), Math.floor(z - GRASS_MARGIN)) && herbeEn(Math.floor(x - GRASS_MARGIN), Math.floor(z + GRASS_MARGIN))
    && herbeEn(Math.floor(x + GRASS_MARGIN), Math.floor(z - GRASS_MARGIN)) && herbeEn(Math.floor(x + GRASS_MARGIN), Math.floor(z + GRASS_MARGIN));
  const bloqueEn = (x: number, z: number): boolean => {
    const cx = Math.floor(x);
    const cz = Math.floor(z);
    const gx = cx - x0;
    const gz = cz - z0;
    let list: ObstacleBounds[] | undefined;
    if (gx >= 0 && gz >= 0 && gx < w && gz < h) {
      const li = bloqueGrille[gz * w + gx]!;
      if (li < 0) return false;
      list = bloqueListes[li];
    } else list = bloque.get(cleCase(cx, cz));
    if (!list) return false;
    for (const b of list) if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return true;
    return false;
  };
  // hillHeightAt(field, x, z), pour une touffe sur une case sans pente (verifie par `plat`) : field.heightAt(x, z),
  // constant sur la case sans collines lisses, ou quand ses quatre coins sont a la meme hauteur.
  const hauteurEn = (x: number, z: number): number => {
    const cx = Math.floor(x);
    const cz = Math.floor(z);
    const gx = cx - x0;
    const gz = cz - z0;
    if (gx < 0 || gz < 0 || gx >= w || gz >= h) return hillHeightAt(field, x, z);
    const k = gz * w + gx;
    if (!hauteurConnue[k]) {
      hauteurConnue[k] = 1;
      const e = field.entryAt(cx, cz);
      if (e?.slope) hauteur[k] = NaN;
      else if (field.hasBumps) {
        const c4 = field.cornerHeights(cx, cz);
        hauteur[k] = c4[0] === c4[1] && c4[0] === c4[2] && c4[0] === c4[3] ? c4[0] : NaN;
      } else hauteur[k] = field.heightAt(cx + 0.5, cz + 0.5);
    }
    const v = hauteur[k]!;
    return Number.isNaN(v) ? hillHeightAt(field, x, z) : v;
  };
  // TerrainHeightField.flatLevelOver(...) !== null, sur la grille des niveaux (la carte du champ hors grille).
  const plat = (minX: number, maxX: number, minZ: number, maxZ: number): boolean => {
    let level: number | null = null;
    for (let cz = Math.floor(minZ); cz < maxZ; cz++) {
      for (let cx = Math.floor(minX); cx < maxX; cx++) {
        const gx = cx - x0;
        const gz = cz - z0;
        let l: number;
        if (gx >= 0 && gz >= 0 && gx < w && gz < h) {
          l = niveau[gz * w + gx]!;
          if (Number.isNaN(l)) return false;
        } else {
          const e = field.entryAt(cx, cz);
          if (e?.slope) return false;
          l = e?.level ?? 0;
        }
        if (level === null) level = l;
        else if (level !== l) return false;
      }
    }
    return true;
  };
  for (let i = 0; i < cells.length; i++) {
    if (!actif[i]) continue;
    const c = cells[i]!;
    const t = (groundNoise((c.x + nx) * 0.6, (c.z + nz) * 0.6) - 0.34) / 0.3;
    const clump = BALD_DENSITY + (1 - BALD_DENSITY) * Math.min(1, Math.max(0, t));
    let density = GROUP_DENSITY * clump * yard[i]! * (arbre[i] ? NEAR_TREE_BOOST : 1) * biome[i]!;
    density *= 0.3 + 1.4 * Math.min(1, Math.max(0, (groundNoise((c.x + nx) * 0.17 + extra * 31, (c.z + nz) * 0.17) - 0.3) / 0.4));
    if (rng.next() >= density) continue;
    const gx = c.x + 0.2 + rng.next() * 0.6;
    const gz = c.z + 0.2 + rng.next() * 0.6;
    const isClover = rng.next() < CLOVER_SHARE;
    const countRoll = rng.next();
    const count = countRoll < 0.5 ? 1 : countRoll < 0.85 ? 2 : 3;
    const tints = isClover ? CLOVER_TINTS : BLADE_TINTS;
    const tint0 = tints[Math.floor(rng.next() * tints.length)]!;
    const tr = teinte ? tint0[0] * teinte[0] : tint0[0];
    const tg = teinte ? tint0[1] * teinte[1] : tint0[1];
    const tb = teinte ? tint0[2] * teinte[2] : tint0[2];
    for (let k = 0; k < count; k++) {
      const a = rng.next() * Math.PI * 2;
      const r = k === 0 ? 0 : 0.18 + rng.next() * 0.3;
      const x = gx + Math.cos(a) * r;
      const z = gz + Math.sin(a) * r;
      const yaw = rng.next() * Math.PI * 2;
      const size = (0.85 + rng.next() * 0.3) * 0.86;
      const shade = 0.9 + rng.next() * 0.2;
      const kind = TALL_SHARE + rng.next() * (1 - TALL_SHARE);
      // Meme regle que scatterTufts : aucune touffe ordinaire sur la terre d'un chemin.
      if (bloqueEn(x, z) || !surHerbe(x, z) || ctx.paths?.coversDirt(x, z) || !plat(x - FLAT_RADIUS, x + FLAT_RADIUS, z - FLAT_RADIUS, z + FLAT_RADIUS)) continue;
      const y = hauteurEn(x, z);
      if (isClover) garder(1, x, z, y, yaw, 0.23 * size, 0.08 * size, tr * shade, tg * shade, tb * shade);
      else if (kind < TALL_SHARE) garder(0, x, z, y, yaw, 0.24 * size, 0.52 * size, tr * shade, tg * shade, tb * shade);
      else if (kind < TALL_SHARE + MEDIUM_SHARE) garder(0, x, z, y, yaw, 0.32 * size, 0.31 * size, tr * shade, tg * shade, tb * shade);
      else garder(0, x, z, y, yaw, 0.25 * size, 0.19 * size, tr * shade, tg * shade, tb * shade);
    }
  }
  // Melange de scatterTufts (brins puis trefles, meme suite), applique a des indices.
  const ordre = (n: number): Int32Array => {
    const p = new Int32Array(n);
    for (let i = 0; i < n; i++) p[i] = i;
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const v = p[i]!;
      p[i] = p[j]!;
      p[j] = v;
    }
    return p;
  };
  const ordres = [ordre(compte[0]), ordre(compte[1])] as const;
  for (const s of [0, 1] as const) for (const i of ordres[s]) poser(s, ctx.tampons[s], i * PAS_SEMIS);
}

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
/** ESSAI : cote (cases) d'un paquet de l'index spatial des touffes (voir GrassTufts.clearWhere). */
const TUFT_BUCKET = 8;
/** ESSAI (etat `herbe`) : semis supplementaires dessines par niveau (x 1, x 3, x 6, x 10, x 20, x 30 : le temoin plus 0,
 *  2, 5, 9, 19 ou 29 semis de la meme densite moyenne). Les deux premiers sont semes au chargement (x 3, reference) ;
 *  les suivants au premier choix d'un niveau plus dense (passes « finition 4194 » et « herbe x 20 et x 30 ») : une seule
 *  reconstruction des maillages, puis a chaud. */
const SEMIS_PAR_NIVEAU = [0, 2, 5, 9, 19, 29] as const;
type NiveauHerbe = 0 | 1 | 2 | 3 | 4 | 5;
const SEMIS_AU_CHARGEMENT = 2;
/** ESSAI : au-dela de ce nombre de touffes retirees d'un coup, le tampon des matrices part en entier vers la carte
 *  graphique (sinon, morceau par morceau : a x 30, le tampon entier pese environ 110 Mo). */
const ENVOI_MORCEAUX_MAX = 4096;
/** ESSAI : touffes du plateau en cours (densification a la demande). */
let touffesEnCours: GrassTufts | null = null;
if (ESSAI_G84) surEssai(() => touffesEnCours?.densifier(ESSAI_ETAT.herbe));

/** Part des touffes dessinee a cette camera (voir LOD_*). */
function lodShare(camera: THREE.Camera): number {
  if (!(camera instanceof THREE.OrthographicCamera)) return 1;
  const t = ((camera.top - camera.bottom) / camera.zoom - LOD_FULL_VIEW) / (LOD_FAR_VIEW - LOD_FULL_VIEW);
  return 1 + (LOD_MIN_SHARE - 1) * Math.min(1, Math.max(0, t));
}

/** Bornes monde d'une zone de retrait. */
interface Bornes { minX: number; maxX: number; minZ: number; maxZ: number }

/** Un maillage de touffes (brins ou trefles) et, avec l'essai, de quoi le densifier et en retirer des touffes. */
interface Couche {
  mesh: THREE.InstancedMesh;
  /** Touffes du chargement ; avec l'essai, videe une fois les maillages construits (positions dans `xz`). */
  tufts: Tuft[];
  sorte: 'blades' | 'clover';
  /** ESSAI : nombre de touffes du maillage apres k semis supplementaires. */
  prefix: number[];
  /** ESSAI : nombre de touffes du maillage ; position (x, z) de chacune ; touffes retirees (1) ; tampon des matrices a
   *  envoyer en entier a la carte graphique (trop de morceaux, voir ENVOI_MORCEAUX_MAX). */
  n: number;
  xz: Float64Array | null;
  retiree: Uint8Array | null;
  envoiComplet: boolean;
}

export class GrassTufts {
  readonly group = new THREE.Group();
  /** `sorte`, `prefix` (ESSAI) : brins ou trefles ; nombre de touffes du maillage apres k semis supplementaires. */
  private readonly layers: Couche[] = [];
  /** ESSAI : carte du plateau (semis supplementaires a la demande), semis deja faits, contexte du semis (calcule au
   *  premier semis a la demande). */
  private source: { map: MapDef; cells: readonly TerrainCellDef[]; field: TerrainHeightField } | null = null;
  private semis = 0;
  private contexte: ContexteSemis | null = null;
  /** ESSAI : retraits faits, rejoues sur les touffes semees plus tard : bornes (batiments, chantiers, murs, portes) ;
   *  sans bornes (aucun appelant aujourd'hui) ; cases (terre battue, chemins : leur union et les paquets qu'elle touche). */
  private readonly retraitsBornes: { hit: (x: number, z: number) => boolean; near: Bornes }[] = [];
  private readonly retraitsLibres: ((x: number, z: number) => boolean)[] = [];
  private readonly casesRetirees = new Set<string>();
  private readonly paquetsCases = new Set<number>();

  /** Champ des chemins du plateau (render/pathMask.ts) : terre nue et touffes de bord ; null : aucun. */
  private readonly paths: PathMask | null;
  /** TOUFFES DE BORD des chemins (passe « chemins du 4199 », planterBord) : maillage a part, jamais reduit au dezoom ;
   *  pied (x, z) de la touffe de chaque instance ; position et rayon (x, z, rayon) de chaque instance ; instances
   *  retirees (1) ; retraits deja faits (batiments, murs, cases), rejoues quand le champ des chemins change.
   *  `bordSol` : relief et obstacles de la carte. */
  private bord: { mesh: THREE.InstancedMesh; xz: Float64Array; pose: Float64Array; retiree: Uint8Array } | null = null;
  private readonly bordRetraits: ((x: number, z: number) => boolean)[] = [];
  private readonly bordSol: { field: TerrainHeightField; obstacles: readonly ObstacleBounds[] };

  constructor(map: MapDef, cells: readonly TerrainCellDef[], field: TerrainHeightField, paths: PathMask | null = null) {
    this.paths = paths;
    this.bordSol = { field, obstacles: paths ? map.obstacles.map((o) => obstacleBounds(o)) : [] };
    this.group.name = 'grassTufts';
    const { blades, clover } = scatterTufts(map, cells, field, paths);
    // ESSAI (`?essai`, etat `herbe`) : touffes x 3. Deux semis supplementaires A LA SUITE de ceux du temoin : le temoin
    // dessine le debut de chaque maillage (exactement ses touffes), l'essai le maillage entier.
    const base = { blades: blades.length, clover: clover.length };
    const prefixes = { blades: [blades.length], clover: [clover.length] };
    if (ESSAI_G84) {
      this.source = { map, cells, field };
      for (let k = 1; k <= SEMIS_AU_CHARGEMENT; k++) {
        const more = scatterTufts(map, cells, field, paths, k);
        blades.push(...more.blades);
        clover.push(...more.clover);
        prefixes.blades.push(blades.length);
        prefixes.clover.push(clover.length);
      }
      this.semis = SEMIS_AU_CHARGEMENT;
      touffesEnCours = this;
    }
    const assets = sharedAssets();
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const color = new THREE.Color();
    for (const [geometry, tufts] of [[assets.blades, blades], [assets.clover, clover]] as const) {
      if (tufts.length === 0) continue;
      const mesh = new THREE.InstancedMesh(geometry, assets.material, tufts.length);
      mesh.receiveShadow = true;
      mesh.raycast = () => {};
      tufts.forEach((t, i) => {
        matrix.compose(position.set(t.x, t.y, t.z), rotation.setFromAxisAngle(up, t.yaw), scale.set(t.width, t.height, t.width));
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color.setRGB(t.tint[0] * t.shade, t.tint[1] * t.shade, t.tint[2] * t.shade));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      const total = tufts.length;
      const witness = tufts === blades ? base.blades : base.clover;
      const sorte: 'blades' | 'clover' = tufts === blades ? 'blades' : 'clover';
      const entry: Couche = { mesh, tufts, sorte, prefix: prefixes[sorte], n: total, xz: null, retiree: null, envoiComplet: false };
      mesh.onBeforeRender = (_renderer, _scene, camera) => {
        mesh.count = Math.round((ESSAI_G84 ? this.dessinees(entry.prefix, total) : witness) * lodShare(camera));
      };
      this.group.add(mesh);
      this.layers.push(entry);
    }
    if (ESSAI_G84) {
      // ESSAI (passe « herbe x 20 et x 30 ») : positions de toutes les touffes (retraits, semis a la demande) ; les
      // objets Tuft ne servent plus.
      for (const c of this.layers) {
        const xz = new Float64Array(c.n * 2);
        c.tufts.forEach((t, i) => { xz[i * 2] = t.x; xz[i * 2 + 1] = t.z; });
        c.xz = xz;
        c.retiree = new Uint8Array(c.n);
        c.tufts = [];
        this.essaiSuivreEnvoi(c);
      }
      this.densifier(ESSAI_ETAT.herbe);
    }
    this.planterBord();
  }

  /**
   * TOUFFES DE BORD des chemins (passe « chemins du 4199 », 2026-11-27) : une touffe au pied de chaque emplacement
   * pose par le champ des chemins (PathMask.clumps), et pour deux sur trois une compagne plus petite du cote de
   * l'herbe. Refait a chaque changement du champ (terre d'une construction) : les memes touffes aux memes endroits, la
   * ou la terre n'a pas change. Maquette du 27/11 : petites (un tiers de case), de la teinte de l'herbe du lieu, au
   * ras du bord de la terre, et faites des BRINS ORDINAIRES de la prairie. Ecartees : les grandes rosettes claires de
   * la premiere version (lues comme des taches), puis la rosette elle-meme : ses feuilles couchees remplissaient un
   * pixel entier au dezoom et y brillaient plus que l'herbe, dont les brins dresses restent plus fins que le pixel
   * (un point clair qui scintillait quand la vue glisse).
   * Jamais sur un obstacle, une pente, ni la ou un batiment, un mur ou une porte a deja retire les touffes. Densite du
   * biome respectee (aucune touffe de bord la ou le biome n'a pas d'herbe). Valeurs PROVISOIRES.
   */
  private planterBord(): void {
    if (this.bord) {
      this.group.remove(this.bord.mesh);
      this.bord.mesh.dispose();
      this.bord = null;
    }
    const clumps = this.paths?.clumps ?? [];
    if (clumps.length === 0) {
      this.paths?.setPlanted([]);
      return;
    }
    const { field, obstacles } = this.bordSol;
    const natural = groundNaturalField();
    const biomeTint = natural?.biome.tufts.tint ?? null;
    const libre = (x: number, z: number): boolean =>
      field.flatLevelOver(x - FLAT_RADIUS, x + FLAT_RADIUS, z - FLAT_RADIUS, z + FLAT_RADIUS) !== null
      && !obstacles.some((b) => x >= b.minX - FOOTPRINT_MARGIN && x <= b.maxX + FOOTPRINT_MARGIN && z >= b.minZ - FOOTPRINT_MARGIN && z <= b.maxZ + FOOTPRINT_MARGIN)
      && !this.bordRetraits.some((hit) => hit(x, z));
    const touffes: (Tuft & { px: number; pz: number })[] = [];
    for (const c of clumps) {
      if (!libre(c.x, c.z) || c.u[3] >= biomeTuftDensity(natural, Math.floor(c.x), Math.floor(c.z))) continue;
      const tint0 = BORD_TINTS[Math.floor(c.u[2] * BORD_TINTS.length)]!;
      const tint = biomeTint ? ([tint0[0] * biomeTint[0], tint0[1] * biomeTint[1], tint0[2] * biomeTint[2]] as const) : tint0;
      const y = hillHeightAt(field, c.x, c.z);
      // Maquette du 27/11 : petites touffes (un tiers de case), au ras du bord.
      const width = 0.32 + 0.08 * c.u[0];
      const height = 0.3 + 0.1 * c.u[1];
      touffes.push({ px: c.x, pz: c.z, x: c.x, z: c.z, y, yaw: c.u[1] * Math.PI * 2, width, height, tint, shade: 0.94 + 0.12 * c.u[0] });
      // Compagne (deux touffes sur trois) : plus petite, entre la touffe et l'herbe, un peu de cote.
      if ((c.u[3] * 7.31) % 1 >= 0.66) continue;
      const side = (c.u[2] - 0.5) * 0.3;
      const x = c.x + c.ox * 0.22 - c.oz * side;
      const z = c.z + c.oz * 0.22 + c.ox * side;
      if (libre(x, z)) touffes.push({ px: c.x, pz: c.z, x, z, y: hillHeightAt(field, x, z), yaw: c.u[0] * Math.PI * 2, width: width * 0.75, height: height * 0.7, tint, shade: 0.9 + 0.1 * c.u[1] });
    }
    // Le champ des chemins dessine l'ombre de contact des seules touffes plantees.
    this.paths?.setPlanted(touffes.map((t) => ({ x: t.x, z: t.z, radius: t.width * 0.8 })));
    if (touffes.length === 0) return;
    const assets = sharedAssets();
    const mesh = new THREE.InstancedMesh(assets.blades, assets.bord, touffes.length);
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const color = new THREE.Color();
    const xz = new Float64Array(touffes.length * 2);
    const pose = new Float64Array(touffes.length * 3);
    touffes.forEach((t, i) => {
      matrix.compose(position.set(t.x, t.y, t.z), rotation.setFromAxisAngle(up, t.yaw), scale.set(t.width, t.height, t.width));
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.setRGB(t.tint[0] * t.shade, t.tint[1] * t.shade, t.tint[2] * t.shade));
      xz[i * 2] = t.px;
      xz[i * 2 + 1] = t.pz;
      pose[i * 3] = t.x;
      pose[i * 3 + 1] = t.z;
      pose[i * 3 + 2] = t.width * 0.8;
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    this.group.add(mesh);
    this.bord = { mesh, xz, pose, retiree: new Uint8Array(touffes.length) };
  }

  /** Retire les touffes de bord touchees (pied de la touffe), et garde le retrait pour les touffes de bord refaites. */
  private retirerBord(hit: (x: number, z: number) => boolean): void {
    this.bordRetraits.push(hit);
    const bord = this.bord;
    if (!bord) return;
    let changed = false;
    for (let i = 0; i < bord.mesh.count; i++) {
      if (bord.retiree[i] || !hit(bord.xz[i * 2]!, bord.xz[i * 2 + 1]!)) continue;
      bord.retiree[i] = 1;
      bord.mesh.setMatrixAt(i, HIDDEN);
      changed = true;
    }
    if (!changed) return;
    bord.mesh.instanceMatrix.needsUpdate = true;
    // L'ombre de contact des touffes retirees disparait avec elles.
    const pieds: { x: number; z: number; radius: number }[] = [];
    for (let i = 0; i < bord.mesh.count; i++) if (!bord.retiree[i]) pieds.push({ x: bord.pose[i * 3]!, z: bord.pose[i * 3 + 1]!, radius: bord.pose[i * 3 + 2]! });
    this.paths?.setPlanted(pieds);
  }

  /** ESSAI : un envoi du tampon des matrices a la carte graphique a eu lieu (complet ou par morceaux). */
  private essaiSuivreEnvoi(c: Couche): void {
    const mesh = c.mesh;
    mesh.instanceMatrix.onUpload(() => { if (c.mesh === mesh) c.envoiComplet = false; });
  }

  /** ESSAI : touffes a dessiner pour l'etat `herbe` (debut du maillage : le temoin, puis les semis supplementaires dans
   *  leur ordre ; `prefix[k]` : nombre de touffes apres k semis). */
  private dessinees(prefix: readonly number[], total: number): number {
    const k = Math.min(SEMIS_PAR_NIVEAU[ESSAI_ETAT.herbe] ?? 0, this.semis);
    return Math.min(total, prefix[k] ?? total);
  }

  /** ESSAI (passes « finition 4194 » et « herbe x 20 et x 30 ») : seme les semis supplementaires qui manquent pour le
   *  niveau `herbe`, puis reconstruit les maillages (les touffes deja retirees restent retirees ; les nouvelles subissent
   *  les memes retraits). Memes touffes, dans le meme ordre, qu'au build 4195 (semis de scatterTufts, objets Tuft) ;
   *  mais les touffes vont droit dans les tableaux des maillages, l'existant est recopie tel quel. */
  densifier(niveau: number): void {
    const voulu = SEMIS_PAR_NIVEAU[niveau as NiveauHerbe] ?? 0;
    if (!this.source || voulu <= this.semis || this.layers.length === 0) return;
    const { map, cells, field } = this.source;
    const ctx = (this.contexte ??= contexteSemis(map, cells, field, this.paths));
    const ajout = voulu - this.semis;
    // Tableaux agrandis : l'existant recopie (touffes retirees comprises), de la place pour les nouveaux semis (estimee
    // d'apres le dernier, agrandie au besoin).
    type Dest = { m: Float32Array; col: Float32Array; xz: Float64Array; retiree: Uint8Array; n: number; debut: number };
    const dest: Dest[] = this.layers.map((c) => {
      const dernier = c.prefix.length >= 2 ? c.prefix[c.prefix.length - 1]! - c.prefix[c.prefix.length - 2]! : c.n;
      const cap = c.n + Math.ceil(dernier * 1.1 * ajout) + 1024;
      const m = new Float32Array(cap * 16);
      m.set((c.mesh.instanceMatrix.array as Float32Array).subarray(0, c.n * 16));
      const col = new Float32Array(cap * 3);
      col.set((c.mesh.instanceColor!.array as Float32Array).subarray(0, c.n * 3));
      const xz = new Float64Array(cap * 2);
      xz.set(c.xz!.subarray(0, c.n * 2));
      const retiree = new Uint8Array(cap);
      retiree.set(c.retiree!.subarray(0, c.n));
      return { m, col, xz, retiree, n: c.n, debut: c.n };
    });
    const agrandir = (D: Dest): void => {
      const cap = Math.ceil(D.retiree.length * 1.25) + 1024;
      const m = new Float32Array(cap * 16);
      m.set(D.m);
      const col = new Float32Array(cap * 3);
      col.set(D.col);
      const xz = new Float64Array(cap * 2);
      xz.set(D.xz);
      const retiree = new Uint8Array(cap);
      retiree.set(D.retiree);
      Object.assign(D, { m, col, xz, retiree });
    };
    const parSorte: [Dest | null, Dest | null] = [null, null];
    this.layers.forEach((c, l) => { parSorte[c.sorte === 'blades' ? 0 : 1] = dest[l]!; });
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    for (let k = this.semis + 1; k <= voulu; k++) {
      semerEssai(ctx, k, (s, d, o) => {
        const D = parSorte[s];
        if (!D) return;
        if (D.n >= D.retiree.length) agrandir(D);
        const i = D.n++;
        // Comme setMatrixAt(compose(...)) et setColorAt(setRGB(...)) au build 4195 (Matrix4.toArray recopie a la main :
        // appele de partout dans three.js, il ecrit tres lentement dans ce tableau).
        matrix.compose(position.set(d[o]!, d[o + 2]!, d[o + 1]!), rotation.setFromAxisAngle(up, d[o + 3]!), scale.set(d[o + 4]!, d[o + 5]!, d[o + 4]!));
        const te = matrix.elements;
        const m = D.m;
        const b = i * 16;
        for (let q = 0; q < 16; q++) m[b + q] = te[q]!;
        D.col[i * 3] = d[o + 6]!;
        D.col[i * 3 + 1] = d[o + 7]!;
        D.col[i * 3 + 2] = d[o + 8]!;
        D.xz[i * 2] = d[o]!;
        D.xz[i * 2 + 1] = d[o + 1]!;
      });
      this.layers.forEach((c, l) => c.prefix.push(dest[l]!.n));
    }
    this.semis = voulu;
    // Maillages reconstruits a la nouvelle taille (geometries et materiau partages ; tableaux a la taille exacte).
    const assets = sharedAssets();
    this.layers.forEach((c, l) => {
      const D = dest[l]!;
      const old = c.mesh;
      const mesh = new THREE.InstancedMesh(c.sorte === 'blades' ? assets.blades : assets.clover, assets.material, 0);
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(D.m.subarray(0, D.n * 16), 16);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(D.col.subarray(0, D.n * 3), 3);
      mesh.count = D.n;
      mesh.receiveShadow = old.receiveShadow;
      mesh.raycast = () => {};
      // Maillage de toute la carte, toujours dans la vue (sa sphere englobante couvrait la carte) : pas de sphere a
      // calculer sur des millions d'instances.
      mesh.frustumCulled = false;
      const total = D.n;
      mesh.onBeforeRender = (_renderer, _scene, camera) => {
        mesh.count = Math.round(this.dessinees(c.prefix, total) * lodShare(camera));
      };
      this.group.remove(old);
      old.dispose();
      this.group.add(mesh);
      c.mesh = mesh;
      c.n = D.n;
      c.xz = D.xz;
      c.retiree = D.retiree;
      c.envoiComplet = false;
      this.essaiSuivreEnvoi(c);
    });
    // Index spatial complete, puis retraits deja faits rejoues sur les seules nouvelles touffes (avant le premier envoi :
    // le tampon part en entier).
    const debut = dest.map((D) => D.debut);
    if (this.buckets) this.layers.forEach((c, l) => this.essaiIndexer(c, this.buckets![l]!, debut[l]!));
    for (const r of this.retraitsBornes) this.essaiRetirer(r.hit, r.near, debut);
    if (this.casesRetirees.size > 0) this.essaiRetirerCases(this.casesRetirees, this.paquetsCases, debut);
    for (const hit of this.retraitsLibres) {
      this.layers.forEach((c, l) => {
        for (let i = debut[l]!; i < c.n; i++) if (!c.retiree![i] && hit(c.xz![i * 2]!, c.xz![i * 2 + 1]!)) this.essaiCacher(c, i, false);
      });
    }
    for (const c of this.layers) c.mesh.instanceMatrix.clearUpdateRanges();
  }

  /** Retire les touffes sur l'emprise (bornes monde) d'un batiment ou d'un chantier. */
  clearFootprint(b: ObstacleBounds): void {
    this.clearWhere((x, z) => x >= b.minX - FOOTPRINT_MARGIN && x <= b.maxX + FOOTPRINT_MARGIN && z >= b.minZ - FOOTPRINT_MARGIN && z <= b.maxZ + FOOTPRINT_MARGIN,
      { minX: b.minX - FOOTPRINT_MARGIN, maxX: b.maxX + FOOTPRINT_MARGIN, minZ: b.minZ - FOOTPRINT_MARGIN, maxZ: b.maxZ + FOOTPRINT_MARGIN });
  }

  /** Retire les touffes contre un segment de mur, ou aux abords d'une porte. */
  clearWall(ax: number, az: number, bx: number, bz: number, door: boolean): void {
    const radius = door ? DOOR_RADIUS : WALL_RADIUS;
    const dx = bx - ax;
    const dz = bz - az;
    const lengthSq = dx * dx + dz * dz || 1;
    this.clearWhere((x, z) => {
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lengthSq));
      return Math.hypot(x - ax - dx * t, z - az - dz * t) <= radius;
    }, { minX: Math.min(ax, bx) - radius, maxX: Math.max(ax, bx) + radius, minZ: Math.min(az, bz) - radius, maxZ: Math.max(az, bz) + radius });
  }

  /** Les semis futurs consultent deja le champ des chemins. Ici, seuls les brins deja en place sont retires ; les
   *  touffes de bord sont refaites d'apres le champ. */
  clearPaths(paths: PathMask, near: Bornes): void {
    const hit = (x: number, z: number) => paths.coversDirt(x, z);
    if (ESSAI_G84) this.essaiRetirer(hit, near, null);
    else this.clearWhere(hit, near, false);
    this.planterBord();
  }

  /** Retire les touffes des cases donnees (cles cellKey : terre battue du village, chemins). */
  clearCells(cells: ReadonlySet<string>): void {
    this.retirerBord((x, z) => cells.has(cellKey(Math.floor(x), Math.floor(z))));
    if (ESSAI_G84) {
      // ESSAI (passe « herbe x 20 et x 30 ») : par l'index spatial (meme resultat qu'un parcours de toutes les touffes,
      // dont le cout croissait avec la densite : appele a chaque nouveau chantier) ; cases gardees pour les touffes
      // semees plus tard.
      const paquets = new Set<number>();
      for (const key of cells) {
        this.casesRetirees.add(key);
        const sep = key.indexOf(',');
        const p = cleCase(Math.floor(Number(key.slice(0, sep)) / TUFT_BUCKET), Math.floor(Number(key.slice(sep + 1)) / TUFT_BUCKET));
        paquets.add(p);
        this.paquetsCases.add(p);
      }
      this.essaiRetirerCases(cells, paquets, null);
      return;
    }
    this.clearWhere((x, z) => cells.has(cellKey(Math.floor(x), Math.floor(z))), undefined, false);
  }

  /** ESSAI (touffes x 3) : index spatial des touffes, par paquets de TUFT_BUCKET cases (un tableau d'indices par
   *  paquet et par maillage, croissants), construit au premier retrait, complete a chaque semis a la demande. */
  private buckets: Map<number, number[]>[] | null = null;

  private essaiPaquets(): Map<number, number[]>[] {
    if (!this.buckets) {
      this.buckets = this.layers.map((c) => {
        const map = new Map<number, number[]>();
        this.essaiIndexer(c, map, 0);
        return map;
      });
    }
    return this.buckets;
  }

  /** ESSAI : range dans l'index les touffes de la couche a partir de l'indice `from`. */
  private essaiIndexer(c: Couche, map: Map<number, number[]>, from: number): void {
    const xz = c.xz!;
    for (let i = from; i < c.n; i++) {
      const k = cleCase(Math.floor(xz[i * 2]! / TUFT_BUCKET), Math.floor(xz[i * 2 + 1]! / TUFT_BUCKET));
      const list = map.get(k);
      if (list) list.push(i);
      else map.set(k, [i]);
    }
  }

  /** ESSAI : retire la touffe `i` (matrice nulle). `vivant` : maillage deja envoye a la carte graphique, seul ce morceau
   *  repart (le tampon entier au-dela de ENVOI_MORCEAUX_MAX morceaux). */
  private essaiCacher(c: Couche, i: number, vivant: boolean): void {
    c.retiree![i] = 1;
    c.mesh.setMatrixAt(i, HIDDEN);
    if (!vivant || c.envoiComplet) return;
    const at = c.mesh.instanceMatrix;
    if (at.updateRanges.length >= ENVOI_MORCEAUX_MAX) {
      at.clearUpdateRanges();
      c.envoiComplet = true;
    } else at.addUpdateRange(i * 16, 16);
  }

  /** ESSAI : retrait borne (touffes des paquets que `near` touche) ; `debut` : seulement les touffes semees depuis (par
   *  couche), sans envoi (maillage neuf). */
  private essaiRetirer(hit: (x: number, z: number) => boolean, near: Bornes, debut: readonly number[] | null): void {
    const buckets = this.essaiPaquets();
    this.layers.forEach((c, l) => {
      const from = debut ? debut[l]! : 0;
      const xz = c.xz!;
      let n = 0;
      for (let bz = Math.floor(near.minZ / TUFT_BUCKET); bz <= Math.floor(near.maxZ / TUFT_BUCKET); bz++) {
        for (let bx = Math.floor(near.minX / TUFT_BUCKET); bx <= Math.floor(near.maxX / TUFT_BUCKET); bx++) {
          const list = buckets[l]!.get(cleCase(bx, bz));
          if (!list) continue;
          for (let j = list.length - 1; j >= 0; j--) {
            const i = list[j]!;
            if (i < from) break;
            if (c.retiree![i] || !hit(xz[i * 2]!, xz[i * 2 + 1]!)) continue;
            this.essaiCacher(c, i, !debut);
            n++;
          }
        }
      }
      if (n > 0 && !debut) c.mesh.instanceMatrix.needsUpdate = true;
    });
  }

  /** ESSAI : retrait des touffes posees sur les cases `cells` (cles cellKey), dans les paquets `paquets` qu'elles touchent. */
  private essaiRetirerCases(cells: ReadonlySet<string>, paquets: Iterable<number>, debut: readonly number[] | null): void {
    const buckets = this.essaiPaquets();
    const listes = [...paquets];
    this.layers.forEach((c, l) => {
      const from = debut ? debut[l]! : 0;
      const xz = c.xz!;
      let n = 0;
      for (const p of listes) {
        const list = buckets[l]!.get(p);
        if (!list) continue;
        for (let j = list.length - 1; j >= 0; j--) {
          const i = list[j]!;
          if (i < from) break;
          if (c.retiree![i] || !cells.has(cellKey(Math.floor(xz[i * 2]!), Math.floor(xz[i * 2 + 1]!)))) continue;
          this.essaiCacher(c, i, !debut);
          n++;
        }
      }
      if (n > 0 && !debut) c.mesh.instanceMatrix.needsUpdate = true;
    });
  }

  /** `near` : bornes monde de la zone visee, quand l'appelant les connait. Sans `?essai`, elles sont ignorees (parcours
   *  d'origine de toutes les touffes). Avec `?essai`, seules les touffes des paquets que ces bornes touchent sont
   *  examinees : meme resultat, mais le cout ne depend plus du nombre de touffes de la carte (trois fois plus avec
   *  l'essai : 6 s de chargement et une saccade a chaque mur pose sur le monde x 20). */
  private clearWhere(hit: (x: number, z: number) => boolean, near?: Bornes, bord = true): void {
    // Touffes de bord des chemins : memes retraits (sauf celui de la terre des chemins, ou elles sont posees expres).
    if (bord) this.retirerBord(hit);
    if (ESSAI_G84) {
      // ESSAI : retrait garde, pour les touffes semees plus tard (herbe x 6 a x 30), puis fait par l'index spatial.
      if (near) {
        this.retraitsBornes.push({ hit, near });
        this.essaiRetirer(hit, near, null);
        return;
      }
      this.retraitsLibres.push(hit);
      for (const c of this.layers) {
        let n = 0;
        for (let i = 0; i < c.n; i++) {
          if (c.retiree![i] || !hit(c.xz![i * 2]!, c.xz![i * 2 + 1]!)) continue;
          this.essaiCacher(c, i, true);
          n++;
        }
        if (n > 0) c.mesh.instanceMatrix.needsUpdate = true;
      }
      return;
    }
    for (const { mesh, tufts } of this.layers) {
      let changed = false;
      tufts.forEach((t, i) => {
        if (!hit(t.x, t.z)) return;
        mesh.setMatrixAt(i, HIDDEN);
        changed = true;
      });
      if (changed) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Libere les instances du plateau (geometries et materiau partages, jamais liberes). */
  dispose(): void {
    for (const { mesh } of this.layers) mesh.dispose();
    this.bord?.mesh.dispose();
    if (touffesEnCours === this) touffesEnCours = null;
    this.contexte = null;
  }
}
