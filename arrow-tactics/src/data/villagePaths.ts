import { obstacleBounds } from '../config/constants';
import { planFootprintBox, planParvis, type BuildingPlan } from '../config/buildingPlans';
import type { SurfaceCellDef } from '../config/groundSurfaces';
import { cellKey, resolveMapCells, type MapDef } from '../config/mapDef';
import { STARTING_BASE_WALLS_BUILT, startingBaseLayoutOf, type StartingBaseLayout } from '../config/startingBase';
import { distanceToOrientedBox, orientedBoxBounds, orientedBoxContains, type OrientedBox } from '../core/orientedBox';
import { buildingFootprintTiles } from './buildings';
import { boxShape, buildingDirtShapes, COMPACT_APRON, dirtCells, dirtDistance, entrancePoint, hasEntrance, JOIN, pathShapes, shapesBounds, smallHoles, type DirtShape } from './settlementShapes';
import { buildSurfaceIndex } from '../config/groundSurfaces';

/**
 * CHEMINS ET ABORDS DU VILLAGE (2026-11-23, demande d'Antoine ; idee tiree d'une image de reference, rien d'autre ;
 * reprise le meme jour : terre qui formait des renflements et des raccords irreguliers) : la terre battue du camp de
 * depart est calculee ICI, une fois, dans la carte : abords de chaque batiment (selon son emprise et son orientation,
 * avec un parvis devant l'entree), une PLACE autour de l'Hotel de ville, un chemin vers chaque porte de l'enceinte
 * initiale, et une courte liaison de chaque batiment vers ce reseau. Formes et union lissee : data/settlementShapes.ts.
 *
 * HABILLAGE SEULEMENT : surfaces peintes de la carte (MapDef.surfaceCells, `terre-battue`). La simulation ne lit des
 * surfaces que l'eau : aucune vitesse, aucune collision, aucune regle de navigation ni de construction ne change. Une
 * case deja peinte (eau, autre surface) n'est jamais repeinte ; rien n'est peint sous une ressource.
 *
 * Trace, a partir des positions REELLES du camp (config/startingBase.ts, startingBaseLayoutOf) :
 *  1. place : rectangle arrondi oriente comme l'Hotel de ville, PLAZA_MARGIN cases autour de son emprise ;
 *  2. pour chaque porte (ordre fixe : angle), puis pour chaque autre batiment (depuis son entree), le plus court
 *     chemin sur la grille vers la place ou le reseau deja trace. Interdits : emprises des batiments et de la
 *     Baliste, ressources de depart et murs hors portes, avec une marge ; leur abord immediat coute plus cher ; une
 *     case deja empruntee coute beaucoup moins (un seul reseau) ;
 *  3. lissage (Chaikin) VERIFIE : le trace lisse ne doit traverser aucune emprise ni ressource (sinon, moins de
 *     passes de lissage pour ce chemin) ; chaque chemin de porte traverse l'ouverture et deborde dehors ;
 *  4. demi-largeur progressive (HALF_WIDTH, variation lente, aucun bruit fin), puis union lissee de toutes les formes.
 * Reprise du 2026-11-29 (G77, retour d'Antoine : chemins tres larges qui retrecissent brutalement puis s'elargissent,
 * « plaques de terre retournee ») : chaque chemin est UNE forme d'epaisseur exacte (data/settlementShapes.ts) ; le
 * trace issu de la grille est simplifie (marches d'escalier retirees) puis lisse plus fort, avec une ondulation douce
 * qui s'annule a ses extremites (raccords et portes inchanges) ; tout trace qui traverserait une emprise est refuse
 * au profit d'un lissage plus faible. `maskShapes` : les memes chemins avec des abords compacts, pour l'habillage
 * continu du Sous-bois de nuit (render/pathMask.ts).
 *
 * Pur et deterministe : memes carte et camp -> memes cases ; aucun tirage (le reste du monde est genere avant,
 * inchange). Appele par run/survivalWorld.ts : l'apercu de Survie et la partie montrent la meme terre. La terre des
 * batiments construits en jeu suit les memes formes (render/settlementGround.ts). Valeurs PROVISOIRES.
 *
 * FORUM (2026-11-28, G85, batiments d'atelier) : un Hotel de ville a plan au sol (config/buildingPlans.ts) a pour
 * « place » son emprise entiere (sol de la cour et des galeries) et un PARVIS devant son ancre d'entree ; les chemins
 * des portes partent du parvis seulement et contournent l'emprise (interdite, rectangle oriente) : ils arrivent a la
 * facade, du cote ou elle s'ouvre. La place ronde autour du feu n'est plus tracee (le feu est dans la cour).
 */

const PATH_SURFACE = 'terre-battue' as const;
/** Marge (cases) de la place autour de l'emprise de l'Hotel de ville. */
const PLAZA_MARGIN = 1.0;
/** ESSAI (place du village, config/startingBase.ts `campfire`) : rayon (cases) de la place ronde autour du feu ; celui
 *  de l'habillage continu. PROVISOIRE. */
const PLACE_RAYON = 3.6;
const PLACE_MASK_RAYON = 3.3;
/** Place de l'habillage continu (render/pathMask.ts) : marge et arrondi. */
const PLAZA_MASK_MARGIN = 0.7;
const PLAZA_MASK_CORNER = 1.0;
/** Marges d'evitement (cases) autour des emprises des batiments, des ressources et des murs. */
const BUILDING_MARGIN = 0.4;
const RESOURCE_MARGIN = 0.35;
const WALL_MARGIN = 0.75;
/** Surcout d'une case voisine d'un interdit, remise sur une case deja empruntee. */
const NEAR_BLOCKED_COST = 2.5;
const SHARED_COST = 0.3;
/** Surcout pres des abords d'un batiment (hors Hotel de ville) : un chemin garde une bande d'herbe. */
const NEAR_BUILDING_COST = 1.6;
const NEAR_BUILDING_REACH = 1.4;
/** Demi-largeur des chemins (cases) : base et variation lente le long du chemin ; liaisons plus etroites. */
const HALF_WIDTH = 0.58;
const HALF_WIDTH_WAVE = 0.05;
const SPUR_HALF_WIDTH = 0.5;
/** Simplification du trace (cases) et ondulation douce : amplitude (cases), longueur d'onde (cases). */
const SIMPLIFY = 0.6;
const MEANDER_AMPLITUDE = 0.22;
const MEANDER_WAVELENGTH = 9;
/** Debord du chemin hors de l'enceinte, au-dela de la porte (cases). */
const OUTSIDE_REACH = 2.2;

interface Point {
  x: number;
  z: number;
}

/** Distance d'un point a un segment. */
function segmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

/** Simplification de Ramer-Douglas-Peucker (extremites conservees) : retire les marches du trace en cases. */
function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points;
  let worst = 0, at = -1;
  const a = points[0]!, b = points[points.length - 1]!;
  for (let i = 1; i < points.length - 1; i++) {
    const d = segmentDistance(points[i]!, a, b);
    if (d > worst) { worst = d; at = i; }
  }
  if (worst <= tolerance) return [a, b];
  return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}

/** Ondulation douce du trace (decalage lateral sinusoidal), nulle aux extremites ; trace reechantillonne tous les
 *  0,5 case. */
function meander(points: Point[], amplitude: number, wavelength: number, phase: number): Point[] {
  const out: Point[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) total += Math.hypot(points[i + 1]!.x - points[i]!.x, points[i + 1]!.z - points[i]!.z);
  if (total < 1) return points;
  let s = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!, b = points[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-6) continue;
    const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
    for (let t = 0; t < len; t += 0.5) {
      const at = s + t;
      const fade = Math.max(0, Math.min(1, at / 2.5, (total - at) / 2.5));
      const off = amplitude * Math.sin((2 * Math.PI * at) / wavelength + phase) * fade;
      out.push({ x: a.x + ((b.x - a.x) * t) / len + nx * off, z: a.z + ((b.z - a.z) * t) / len + nz * off });
    }
    s += len;
  }
  out.push(points[points.length - 1]!);
  return out;
}

/** Lissage de Chaikin, extremites conservees. */
function chaikin(points: Point[], passes: number): Point[] {
  let pts = points;
  for (let k = 0; k < passes && pts.length > 2; k++) {
    const out: Point[] = [pts[0]!];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!, b = pts[i + 1]!;
      out.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
    }
    out.push(pts[pts.length - 1]!);
    pts = out;
  }
  return pts;
}

/** Trace du village : formes de terre et lignes medianes des chemins (tests). */
export interface VillageLayoutDirt {
  shapes: DirtShape[];
  /** Memes chemins, place et abords compacts : habillage continu (render/pathMask.ts). */
  maskShapes: DirtShape[];
  /** Chemins (portes puis liaisons), lignes lissees. */
  lines: Point[][];
  /** Emprises dures (batiments, Baliste, ressources) que les lignes ne traversent pas. `box` (forum, G85) : rectangle
   *  oriente reel, la boite alignee n'en etant que l'englobante. */
  hard: { minX: number; maxX: number; minZ: number; maxZ: number; box?: OrientedBox }[];
}

/** Forum (G85) : bord de la place, en retrait du bord de l'emprise (cases), et arrondi de ses coins. PROVISOIRE. */
const FORUM_PLAZA_INSET = 0.05;
const FORUM_PLAZA_CORNER = 0.5;
const FORUM_MASK_INSET = 0.15;
/** Parvis de l'habillage continu (render/pathMask.ts) : facteur de taille par rapport au parvis des cases. */
const FORUM_MASK_PARVIS = 0.8;

/** Parvis du forum (forme), plein ou compact. */
function forumParvisShape(hall: { x: number; z: number; rotationY: number }, plan: BuildingPlan, scale = 1): DirtShape {
  const p = planParvis(hall, plan);
  return boxShape(p.x, p.z, p.halfW * scale, p.halfD * scale, p.rotationY, 0.8 * scale);
}

/** Formes de terre du camp de depart `layout` sur la carte `map`. */
export function villageDirt(map: MapDef, layout: StartingBaseLayout, canPaint: (x: number, z: number) => boolean): VillageLayoutDirt {
  const o = layout.origin;
  const reach = Math.ceil(Math.max(layout.bounds.maxX - o.x, layout.bounds.maxZ - o.z) + OUTSIDE_REACH + 3);
  const x0 = Math.floor(o.x - reach), z0 = Math.floor(o.z - reach);
  const size = 2 * reach + 1;
  const index = (x: number, z: number): number => (x < x0 || z < z0 || x >= x0 + size || z >= z0 + size ? -1 : (z - z0) * size + (x - x0));
  const center = (i: number): Point => ({ x: x0 + (i % size) + 0.5, z: z0 + Math.floor(i / size) + 0.5 });
  const cellOf = (p: Point): number => index(Math.floor(p.x), Math.floor(p.z));

  // ---- Interdits : emprises (batiments, Baliste), ressources, murs hors portes.
  const blocked = new Uint8Array(size * size);
  const hard: VillageLayoutDirt['hard'] = [];
  const markBox = (b: { minX: number; maxX: number; minZ: number; maxZ: number }, margin: number): void => {
    for (let z = Math.floor(b.minZ - margin); z <= Math.ceil(b.maxZ + margin); z++) {
      for (let x = Math.floor(b.minX - margin); x <= Math.ceil(b.maxX + margin); x++) {
        const i = index(x, z);
        if (i < 0) continue;
        const c = center(i);
        if (c.x > b.minX - margin && c.x < b.maxX + margin && c.z > b.minZ - margin && c.z < b.maxZ + margin) blocked[i] = 1;
      }
    }
  };
  const box = (x: number, z: number, tilesX: number, tilesZ: number) => ({ minX: x - tilesX / 2, maxX: x + tilesX / 2, minZ: z - tilesZ / 2, maxZ: z + tilesZ / 2 });
  /** Cases dont le centre est dans le rectangle oriente `b` elargi de `margin`. */
  const markOriented = (b: OrientedBox, margin: number): void => {
    const r = orientedBoxBounds(b, margin);
    for (let z = Math.floor(r.minZ); z <= Math.ceil(r.maxZ); z++) {
      for (let x = Math.floor(r.minX); x <= Math.ceil(r.maxX); x++) {
        const i = index(x, z);
        if (i >= 0 && distanceToOrientedBox(b, center(i).x, center(i).z) < margin) blocked[i] = 1;
      }
    }
  };
  const sites: { buildingId: string; x: number; z: number; rotationY: number; plan?: BuildingPlan }[] = [
    ...layout.buildings.map((b) => ({ buildingId: b.buildingId, x: b.x, z: b.z, rotationY: b.rotationY, ...(b.plan ? { plan: b.plan } : {}) })),
    { buildingId: 'ballista', x: layout.ballista.x, z: layout.ballista.z, rotationY: 0 },
  ];
  for (const s of sites) {
    // Forum (G85) : emprise reelle du plan, en rectangle oriente (son englobante deborderait sur le parvis).
    if (s.plan) {
      const ob = planFootprintBox(s, s.plan);
      hard.push({ ...orientedBoxBounds(ob), box: ob });
      markOriented(ob, BUILDING_MARGIN);
      continue;
    }
    const f = buildingFootprintTiles(s.buildingId);
    const fb = box(s.x, s.z, f.tilesX, f.tilesZ);
    hard.push(fb);
    markBox(fb, BUILDING_MARGIN);
  }
  for (const obstacle of map.obstacles) {
    const b = obstacleBounds(obstacle);
    if (b.maxX < x0 || b.minX > x0 + size || b.maxZ < z0 || b.minZ > z0 + size) continue;
    hard.push(b);
    markBox(b, RESOURCE_MARGIN);
  }
  const gates: { a: Point; b: Point }[] = [];
  for (const w of layout.walls) {
    const a = { x: w.ax, z: w.az }, b = { x: w.bx, z: w.bz };
    if (w.gates && w.gates.length > 0) {
      gates.push({ a, b });
      continue;
    }
    for (let i = 0; i < size * size; i++) if (segmentDistance(center(i), a, b) < WALL_MARGIN) blocked[i] = 1;
  }
  for (let i = 0; i < size * size; i++) {
    const c = center(i);
    if (!canPaint(Math.floor(c.x), Math.floor(c.z))) blocked[i] = 1;
  }
  const insideHard = (p: Point): boolean => hard.some((b) => (b.box ? orientedBoxContains(b.box, p.x, p.z) : p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ));

  // ---- Formes : place (Hotel de ville), abords et parvis des autres batiments.
  const shapes: DirtShape[] = [];
  const hall = layout.buildings.find((b) => b.buildingId === 'townhall');
  // Forum (G85) : la place est l'emprise du plan (sol de la cour et des galeries), son « second rond » le parvis devant
  // l'entree ; la place ronde du feu n'est pas tracee.
  const forum = hall?.plan;
  const plazaShape = hall
    ? forum
      ? boxShape(hall.x, hall.z, forum.largeur / 2 - FORUM_PLAZA_INSET, forum.profondeur / 2 - FORUM_PLAZA_INSET, hall.rotationY, FORUM_PLAZA_CORNER)
      : (() => { const f = buildingFootprintTiles('townhall'); return boxShape(hall.x, hall.z, f.tilesX / 2 + PLAZA_MARGIN, f.tilesZ / 2 + PLAZA_MARGIN, hall.rotationY, 1.3); })()
    : boxShape(o.x, o.z, 3.4, 3.4, 0, 1.6);
  shapes.push(plazaShape);
  // ESSAI (place du village) : place ronde autour du feu (fixe dans le monde), jointe au parvis de l'Hotel de ville par
  // l'union lissee ; les chemins des portes l'ont pour reseau. Sans feu fixe : rien (camp du jeu inchange).
  const feu = layout.campfire;
  const placeShape = hall && forum ? forumParvisShape(hall, forum) : feu ? boxShape(feu.x, feu.z, PLACE_RAYON, PLACE_RAYON, 0, PLACE_RAYON) : null;
  if (placeShape) shapes.push(placeShape);
  for (const s of sites) if (s.buildingId !== 'townhall') shapes.push(...buildingDirtShapes(s.buildingId, s.x, s.z, s.rotationY));
  const maskShapes: DirtShape[] = [
    hall
      ? forum
        ? boxShape(hall.x, hall.z, forum.largeur / 2 - FORUM_MASK_INSET, forum.profondeur / 2 - FORUM_MASK_INSET, hall.rotationY, FORUM_PLAZA_CORNER)
        : (() => { const f = buildingFootprintTiles('townhall'); return boxShape(hall.x, hall.z, f.tilesX / 2 + PLAZA_MASK_MARGIN, f.tilesZ / 2 + PLAZA_MASK_MARGIN, hall.rotationY, PLAZA_MASK_CORNER); })()
      : boxShape(o.x, o.z, 3, 3, 0, 1.4),
  ];
  if (hall && forum) maskShapes.push(forumParvisShape(hall, forum, FORUM_MASK_PARVIS));
  else if (feu) maskShapes.push(boxShape(feu.x, feu.z, PLACE_MASK_RAYON, PLACE_MASK_RAYON, 0, PLACE_MASK_RAYON));
  for (const s of sites) if (s.buildingId !== 'townhall') maskShapes.push(...buildingDirtShapes(s.buildingId, s.x, s.z, s.rotationY, COMPACT_APRON));

  // ---- Couts.
  const nearBlocked = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) {
    if (!blocked[i]) continue;
    const x = i % size, z = Math.floor(i / size);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, nz = z + dz;
      if (nx >= 0 && nz >= 0 && nx < size && nz < size) nearBlocked[nz * size + nx] = 1;
    }
  }
  const used = new Uint8Array(size * size);
  const network = new Uint8Array(size * size);
  // Abords des batiments (hors place) : un chemin les longe a distance, sauf pour les rejoindre.
  const nearBuilding = new Uint8Array(size * size);
  const aprons = shapes.slice(placeShape ? 2 : 1);
  for (let i = 0; i < size * size; i++) if (dirtDistance(aprons, center(i).x, center(i).z) < NEAR_BUILDING_REACH) nearBuilding[i] = 1;
  const cellCost = (i: number): number => {
    const base = 1 + (nearBlocked[i] ? NEAR_BLOCKED_COST : 0) + (nearBuilding[i] ? NEAR_BUILDING_COST : 0);
    return used[i] ? base * SHARED_COST : base;
  };
  // Forum (G85) : le reseau des chemins part du parvis seulement (raccord devant l'entree, jamais sur les murs).
  const plazaShapes = forum && placeShape ? [placeShape] : placeShape ? [plazaShape, placeShape] : [plazaShape];
  for (let i = 0; i < size * size; i++) if (!blocked[i] && dirtDistance(plazaShapes, center(i).x, center(i).z) < 0) network[i] = 1;

  /** Plus court chemin des cases `sources` jusqu'a une case `isGoal` ; null sans chemin. */
  const route = (sources: number[], isGoal: (i: number) => boolean): number[] | null => {
    const dist = new Float64Array(size * size).fill(Infinity);
    const from = new Int32Array(size * size).fill(-1);
    const done = new Uint8Array(size * size);
    const open: number[] = [];
    for (const i of sources) {
      if (i < 0) continue;
      dist[i] = 0;
      open.push(i);
    }
    let goal = -1;
    while (open.length > 0) {
      let k = 0;
      for (let j = 1; j < open.length; j++) if (dist[open[j]!]! < dist[open[k]!]!) k = j;
      const i = open[k]!;
      open[k] = open[open.length - 1]!;
      open.pop();
      if (done[i]) continue;
      done[i] = 1;
      if (isGoal(i)) {
        goal = i;
        break;
      }
      const x = i % size, z = Math.floor(i / size);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          const nx = x + dx, nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
          const j = nz * size + nx;
          if (done[j] || (blocked[j] && !isGoal(j))) continue;
          // Pas de diagonale entre deux interdits (le chemin ne frole pas un coin).
          if (dx !== 0 && dz !== 0 && (blocked[z * size + nx] || blocked[nz * size + x])) continue;
          const d = dist[i]! + cellCost(j) * (dx !== 0 && dz !== 0 ? Math.SQRT2 : 1);
          if (d < dist[j]!) {
            dist[j] = d;
            from[j] = i;
            open.push(j);
          }
        }
      }
    }
    if (goal < 0) return null;
    const cells: number[] = [];
    for (let i = goal; i >= 0; i = from[i]!) cells.push(i);
    return cells.reverse();
  };
  /** Trace le plus doux qui ne traverse aucune emprise dure : simplifie, lisse et ondule ; sinon simplifie et lisse ;
   *  sinon le lissage d'origine, de plus en plus faible. */
  const crossesHard = (line: Point[]): boolean => {
    for (let k = 0; k < line.length - 1; k++) {
      const a = line[k]!, b = line[k + 1]!;
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
      for (let t = 0; t <= n; t++) if (insideHard({ x: a.x + ((b.x - a.x) * t) / n, z: a.z + ((b.z - a.z) * t) / n })) return true;
    }
    return false;
  };
  let routeIndex = 0;
  const smoothSafe = (raw: Point[]): Point[] => {
    const base = simplify(raw, SIMPLIFY);
    const phase = (routeIndex++ * 2.39996) % (2 * Math.PI);
    const candidates = [chaikin(meander(chaikin(base, 2), MEANDER_AMPLITUDE, MEANDER_WAVELENGTH, phase), 2), chaikin(base, 4), chaikin(raw, 3), chaikin(raw, 2), chaikin(raw, 1)];
    for (const line of candidates) if (!crossesHard(line)) return line;
    return raw;
  };
  const lines: Point[][] = [];
  const addRoute = (cells: number[]): Point[] => {
    for (const i of cells) {
      used[i] = 1;
      network[i] = 1;
    }
    return smoothSafe(cells.map(center));
  };

  // ---- Chemins des portes (ordre fixe : angle depuis le centre du camp).
  const plaza: number[] = [];
  for (let i = 0; i < size * size; i++) if (network[i]) plaza.push(i);
  const ordered = gates
    .map((g) => ({ ...g, mid: { x: (g.a.x + g.b.x) / 2, z: (g.a.z + g.b.z) / 2 } }))
    .sort((p, q) => Math.atan2(p.mid.z - o.z, p.mid.x - o.x) - Math.atan2(q.mid.z - o.z, q.mid.x - o.x));
  ordered.forEach((g, gi) => {
    const out = { x: g.mid.x - o.x, z: g.mid.z - o.z };
    const len = Math.hypot(out.x, out.z) || 1;
    const n = { x: out.x / len, z: out.z / len };
    const goal = cellOf({ x: g.mid.x - n.x * 1.6, z: g.mid.z - n.z * 1.6 });
    if (goal < 0) return;
    const cells = route(plaza, (i) => i === goal);
    if (!cells) return;
    const line = addRoute(cells);
    line.push({ x: g.mid.x, z: g.mid.z }, { x: g.mid.x + n.x * OUTSIDE_REACH, z: g.mid.z + n.z * OUTSIDE_REACH });
    lines.push(line);
    const path = pathShapes(line, (s) => HALF_WIDTH + HALF_WIDTH_WAVE * Math.sin(s * 0.32 + gi * 1.9));
    shapes.push(...path);
    maskShapes.push(...path);
  });

  // ---- Liaisons : chaque autre batiment, depuis son entree, vers le reseau (si ses abords ne le touchent pas deja).
  for (const s of sites) {
    if (s.buildingId === 'townhall') continue;
    const own = buildingDirtShapes(s.buildingId, s.x, s.z, s.rotationY);
    let touching = false;
    for (let i = 0; i < size * size && !touching; i++) if (network[i] && dirtDistance(own, center(i).x, center(i).z) < JOIN * 0.5) touching = true;
    if (touching) continue;
    const start = entrancePoint(s.buildingId, s.x, s.z, s.rotationY);
    let sources = [cellOf(start)].filter((i) => i >= 0 && !blocked[i]);
    if (sources.length === 0) {
      // Sans entree libre : le pourtour des abords.
      sources = [];
      for (let i = 0; i < size * size; i++) {
        if (blocked[i]) continue;
        const d = dirtDistance(own, center(i).x, center(i).z);
        if (d > -0.5 && d < 0.8) sources.push(i);
      }
    }
    const cells = route(sources, (i) => network[i] === 1);
    if (!cells || cells.length < 2) continue;
    const line = addRoute(cells);
    lines.push(line);
    const path = pathShapes(line, () => SPUR_HALF_WIDTH);
    shapes.push(...path);
    maskShapes.push(...path);
  }
  return { shapes, maskShapes, lines, hard };
}

/** Habillage continu de la terre du village (render/pathMask.ts) : formes compactes, et cases de terre battue de la
 *  carte qu'elles remplacent a l'affichage. Sans camp de depart : rien. `bare` : lieux de passage (seuils des
 *  batiments, bouts des chemins : les memes que l'usure de render/essaiSols.ts), ou aucune touffe de bord n'est posee. */
export function villageMask(map: MapDef, compact = false): { shapes: DirtShape[]; hidden: Set<string>; plaza?: { x: number; z: number; radius: number }; bare: { x: number; z: number; radius: number }[] } {
  const layout = startingBaseLayoutOf(map);
  if (!layout) return { shapes: [], hidden: new Set(), bare: [] };
  const inMap = new Set(resolveMapCells(map).map((c) => cellKey(c.x, c.z)));
  const painted = buildSurfaceIndex(map.surfaceCells);
  const canPaint = (x: number, z: number): boolean => inMap.has(cellKey(x, z)) && (!painted.has(cellKey(x, z)) || painted.get(cellKey(x, z)) === PATH_SURFACE);
  const dirt = villageDirt(map, layout, canPaint);
  const hidden = new Set<string>();
  for (const c of villageCellsOfShapes(map, dirt.shapes, canPaint)) if (painted.get(cellKey(c.x, c.z)) === PATH_SURFACE) hidden.add(cellKey(c.x, c.z));
  const plaza = layout.campfire ? { x: layout.campfire.x, z: layout.campfire.z, radius: compact ? PLACE_MASK_RAYON : PLACE_RAYON } : undefined;
  const bare: { x: number; z: number; radius: number }[] = [];
  // Forum (G85) : le seuil est le parvis, devant l'ancre d'entree.
  for (const b of layout.buildings) {
    if (!hasEntrance(b.buildingId)) continue;
    const at = b.plan ? planParvis(b, b.plan) : entrancePoint(b.buildingId, b.x, b.z, b.rotationY);
    bare.push({ x: at.x, z: at.z, radius: 1.7 });
  }
  for (const line of dirt.lines) {
    const first = line[0], last = line[line.length - 1];
    if (first) bare.push({ x: first.x, z: first.z, radius: 1.5 });
    if (last) bare.push({ x: last.x, z: last.z, radius: 1.6 });
  }
  // Portes de l'enceinte : le sol y est pietine, et les touffes y sont retirees a l'apparition des murs. Camp sans
  // palissade (2026-12-05, STARTING_BASE_WALLS_BUILT) : aucune porte, le bord des chemins garde ses touffes (sinon un
  // disque nu restait a la place de chaque ancienne porte, autour des bouts de chemin).
  if (STARTING_BASE_WALLS_BUILT) for (const w of layout.walls) if (w.gates && w.gates.length > 0) bare.push({ x: (w.ax + w.bx) / 2, z: (w.az + w.bz) / 2, radius: 2.8 });
  return { shapes: compact ? dirt.maskShapes : dirt.shapes, hidden, plaza, bare };
}

/** Cases de terre du camp de depart (sans les cases ou `canPaint` refuse, ni sous une ressource). */
export function villagePathCells(map: MapDef, layout: StartingBaseLayout, canPaint: (x: number, z: number) => boolean): { x: number; z: number }[] {
  return villageCellsOfShapes(map, villageDirt(map, layout, canPaint).shapes, canPaint);
}

function villageCellsOfShapes(map: MapDef, shapes: readonly DirtShape[], canPaint: (x: number, z: number) => boolean): { x: number; z: number }[] {
  const bounds = shapesBounds(shapes);
  const resources = map.obstacles.map(obstacleBounds).filter((b) => b.maxX >= bounds.minX && b.minX <= bounds.maxX && b.maxZ >= bounds.minZ && b.minZ <= bounds.maxZ);
  const underResource = (x: number, z: number): boolean => resources.some((b) => x + 0.5 > b.minX && x + 0.5 < b.maxX && z + 0.5 > b.minZ && z + 0.5 < b.maxZ);
  const paintable = (x: number, z: number): boolean => canPaint(x, z) && !underResource(x, z);
  const cells = dirtCells(shapes, paintable, undefined, bounds);
  // Petits ilots d'herbe enfermes dans la terre : combles (seulement la ou l'on peut peindre).
  const keys = new Set(cells.map((c) => cellKey(c.x, c.z)));
  for (const c of smallHoles((x, z) => keys.has(cellKey(x, z)) || !paintable(x, z), bounds)) if (paintable(c.x, c.z)) cells.push(c);
  return cells;
}

/** Carte avec la terre du village de son camp de depart (inchangee sans camp). Les cases deja peintes (eau, autre
 *  surface) et hors de la carte sont laissees telles quelles. */
export function withVillagePaths(map: MapDef): MapDef {
  const layout = startingBaseLayoutOf(map);
  if (!layout) return map;
  const inMap = new Set(resolveMapCells(map).map((c) => cellKey(c.x, c.z)));
  const painted = new Map((map.surfaceCells ?? []).map((s) => [cellKey(s.x, s.z), s.surface] as const));
  const cells = villagePathCells(map, layout, (x, z) => inMap.has(cellKey(x, z)) && !painted.has(cellKey(x, z)));
  if (cells.length === 0) return map;
  const added: SurfaceCellDef[] = cells.map((c) => ({ x: c.x, z: c.z, surface: PATH_SURFACE }));
  return { ...map, surfaceCells: [...(map.surfaceCells ?? []), ...added] };
}
