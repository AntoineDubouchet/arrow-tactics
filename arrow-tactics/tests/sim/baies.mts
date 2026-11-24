// Tests cibles SANS NAVIGATEUR des buissons de baies (2026-11-22, G64, demande d'Antoine) :
//  - donnees : source finie de nourriture (100 par buisson, 2 s par unite, sans outil, geste de cueillette), Hotel de
//    ville seul point de collecte de la nourriture, stock de depart 200 ;
//  - generation deterministe : meme graine = memes baies ; tout le reste de la carte (relief, eau, sol, forets,
//    gisements, decors, tas, camps, camp de depart) EXACTEMENT celui d'avant les baies (empreintes figees le 2026-11-22
//    sur le generateur d'avant la passe, 4 cas) ; baies ajoutees apres tous les autres obstacles ;
//  - groupes : 5 a 7 buissons, au moins deux groupes « autour du camp » (27 a 48 cases) sur plusieurs graines a x1 et x20,
//    cases libres, plates, hors zone du camp et anneau des vagues, deux cases degagees autour (aucun passage d'une case) ;
//  - groupe garanti dans l'enceinte (4 rotations) : six buissons, hors batiments, Baliste, gisements, bosquet, places
//    d'apparition et axes des portes, a deux cases au moins de la Baliste et de l'enceinte ;
//  - acces : chaque buisson (groupe interieur compris) a un poste de travail relie a la cour du camp, graines x1 et x20 ;
//  - recolte reelle : Villageois -> cueillette -> cargo -> depot a l'Hotel de ville -> retour ; epuisement complet
//    (100 exactement, cases liberees, source suivante du meme groupe) ; interruption puis reprise ; quatre Villageois sur un
//    groupe sans duplication ni blocage durable ; Paladin recolteur ; cargo de nourriture perdu a la mort ;
//  - sauvegarde et chargement (editeur) : baies conservees telles quelles ; ancienne carte sans baies chargeable, sans
//    baie ajoutee a sa sauvegarde (seul le groupe du camp de depart est derive au jeu, comme le bosquet).
// Usage : node --import ../ts-register.mjs baies.mts (ou npm run test:sim)
import { createHash } from 'node:crypto';
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding } = await import(SRC + 'data/buildings.ts');
const RES = await import(SRC + 'data/resources.ts');
const { generateSurvivalMap, BERRY_GROUP_SIZE, ENEMY_SPAWN_RING_RADIUS } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const SB = await import(SRC + 'config/startingBase.ts');
const RN = await import(SRC + 'config/resourceNodes.ts');
const { expandMapCamps } = await import(SRC + 'data/campLayout.ts');
const { cachedPathGrid, reachableTiles } = await import(SRC + 'sim/pathfinding.ts');
const { terrainObstacles } = await import(SRC + 'sim/geometry.ts');
const { harvestReservationOf } = await import(SRC + 'sim/harvestStands.ts');
const { STARTING_RESOURCES, createNewRun } = await import(SRC + 'run/runState.ts');
const { EditorState } = await import(SRC + 'editor/editorState.ts');
const { exportMapDef, loadMapDefFromFile } = await import(SRC + 'editor/mapSerializer.ts');
const { resolveMapHeightField } = await import(SRC + 'config/terrainElevation.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1200) : ''}`); };
const h16 = (v: unknown) => createHash('sha1').update(JSON.stringify(v)).digest('hex').slice(0, 16);
const isBerry = (o: any) => o.kind === 'prop' && o.propModel === RN.BERRY_BUSH_PROP_MODEL;
const cellOf = (o: any) => `${Math.floor(o.x)},${Math.floor(o.z)}`;

// ---- 1. Donnees.
{
  const k = RES.HARVEST_NODE_KINDS.food;
  // ATTENTE ADAPTEE le 2026-11-24 (G72, reserves des arbres et des baies, gisements agrandis) : 350 nourriture par buisson (100 avant).
  check('donnees : buisson de baies = 350 nourriture, 2 s par unite, sans outil (toujours recoltable), geste de cueillette ; cargo 10 (inchange)',
    k.amount === 350 && k.seconds === 2 && k.tool === null && k.working === 'forage' && RES.canHarvestResource({ tools: [] }, 'food') && RES.CARGO_CAPACITY.villageois === 10 && RES.CARGO_CAPACITY.hero === 10, k);
  check('donnees : nourriture transportee (cargo, derniere des ressources : egalites d avant inchangees) ; Hotel de ville seul point qui l accepte',
    JSON.stringify(RES.CARGO_RESOURCES) === '["wood","stone","minedGold","food"]' && JSON.stringify(getBuilding('townhall').dropOff) === '["wood","stone","minedGold","food"]'
    && !getBuilding('sawmill').dropOff!.includes('food') && !getBuilding('miner_camp').dropOff!.includes('food') && getBuilding('ballista').dropOff === undefined);
  check('donnees : stock de depart 200 nourriture, 0 bois, 0 pierre, 20 or ; nouvelle partie remise a neuf (copie, jamais la reference)',
    STARTING_RESOURCES.food === 200 && STARTING_RESOURCES.wood === 0 && STARTING_RESOURCES.stone === 0 && (() => { const a = createNewRun(); a.resources.food = 3; const b = createNewRun(); return b.resources.food === 200 && b.gold === 20 && STARTING_RESOURCES.food === 200; })());
  check('donnees : un decor `berry_bush` est une source de nourriture ; le buisson vide d une source epuisee et les buissons decoratifs n en sont pas',
    RN.resourceOfObstacle({ kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'berry_bush', x: 0.5, z: 0.5 }) === 'food' && RN.resourceOfObstacle({ kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'berry_bush_empty', x: 0.5, z: 0.5 }) === null
    && RN.resourceOfObstacle({ kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushDetailed', x: 0.5, z: 0.5 }) === null);
}

// ---- 2. Generation : determinisme et rien d'autre ne bouge.
// Empreintes du generateur AVANT les baies (2026-11-22, meme hachage) : obstacles hors baies, relief, tas, camps, depart.
// ATTENTE ADAPTEE le 2026-11-23 (G69, tas de carte et or des ennemis retires) : la carte ne pose plus de petits tas (`piles` : 'aucun', empreintes
// d'avant G69 : b9df904f..., 9b3c36e4..., dd2881f2..., 113a31a1...) ; les buissons de baies, tires apres les tas sur les
// cases encore libres, sont figes a leur empreinte d'AVANT la suppression (`berries`, mesuree sur les sources d'avant) :
// la suppression ne decale ni les baies ni rien d'autre.
// ATTENTE ADAPTEE le 2026-11-24 (G83, refonte de l'eau : lacs, rivieres, gues, abords de l'eau) : l'eau change TOUT ce
// qui est decide apres elle (forets, couloirs, camps, gisements, decors, rotation du camp) ; relief et cases de terrain
// restent identiques. Empreintes recalees sur le generateur G83 (meme verification qu'avant : les baies ne decalent rien).
const FROZEN: Record<string, Record<string, string>> = {
  '12345x1': { obstacles: 'e58f8255585db871', relief: 'f900c9ed8e5e6575', piles: 'aucun', camps: '04c210ddd6abe7e9', startingBase: 'f9ea323e56ee4c14', surfaces: '9a0933ac20c8ff33', cells: 'e8483738cc7e7a1a', berries: 'b800e63fd5042e30' },
  '42x1': { obstacles: '4c30c6f008f08f31', relief: '9499b1e809939313', piles: 'aucun', camps: '5489561aaf6776ef', startingBase: '3ea8009b6c8480f6', surfaces: '3499bdc187a1b4da', cells: 'a1b731344371a057', berries: 'dd35f0550357478d' },
  '117x1': { obstacles: 'bd96fea89b37f3d0', relief: 'dc0a64f1c73cb0df', piles: 'aucun', camps: '43f6810068d305a4', startingBase: '3ea8009b6c8480f6', surfaces: '1ce36c2a6f5933af', cells: '119cb054f3395a39', berries: '92e27d127bc9b37f' },
  '12345x20': { obstacles: 'a767b9e094b53261', relief: '553842b789e8b38f', piles: 'aucun', camps: 'ea7446880c3a426b', startingBase: 'e5b3582c5732b8ea', surfaces: '11d751b2cda974d1', cells: '1d57e35b9f32bbc5', berries: '176710f5f72707b8' },
};
// ATTENTE ADAPTEE le 2026-11-24 (G71, reserves des gisements et petits gisements) : environ un tiers des gisements du monde sont
// desormais PETITS (une case, `deposit: 'small'`), choisis en dernier par un hachage de leur position. Pour comparer
// aux empreintes d'AVANT, chaque petit gisement est remis en gisement 2 x 2 a son coin (il occupe la premiere case
// de son emplacement) : la liste retrouvee doit etre identique octet pour octet — emplacements, nombre et tout le
// reste du monde inchanges.
const withoutSmallDeposits = (obstacles: any[]): any[] => obstacles.map((o) => (o.kind === 'rock' && o.deposit === 'small' ? { kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: o.cornerX, cornerZ: o.cornerZ, ...(o.ore ? { ore: o.ore } : {}) } : o));
const maps = new Map<string, any>();
const mapOf = (seed: number, area: number) => { const k = `${seed}x${area}`; if (!maps.has(k)) maps.set(k, generateSurvivalMap(seed, { area })); return maps.get(k); };
for (const [key, want] of Object.entries(FROZEN)) {
  const [seed, area] = key.split('x').map(Number) as [number, number];
  const m = mapOf(seed, area);
  const got = { obstacles: h16(withoutSmallDeposits(m.obstacles).filter((o: any) => !isBerry(o))), relief: h16(m.elevationCells), piles: m.resourcePiles === undefined ? 'aucun' : h16(m.resourcePiles), camps: h16(m.camps), startingBase: h16(m.startingBase), surfaces: h16(m.surfaceCells), cells: h16(m.cells), berries: h16(m.obstacles.filter(isBerry)) };
  const firstBerry = m.obstacles.findIndex(isBerry);
  const tail = firstBerry >= 0 && m.obstacles.slice(firstBerry).every(isBerry);
  check(`generation ${key} : relief, eau, sol, forets, gisements, decors, camps et camp de depart identiques a avant les baies ; aucun petit tas (G69) ; baies aux memes places qu'avant la suppression des tas ; baies ajoutees apres tous les autres obstacles (${m.obstacles.length - firstBerry} buissons)`,
    JSON.stringify(got) === JSON.stringify(want) && tail, { got, want, firstBerry });
}
{
  const a = generateSurvivalMap(42), b = generateSurvivalMap(42);
  check('generation : meme graine = memes baies (positions, ordre), deux fois de suite', JSON.stringify(a.obstacles.filter(isBerry)) === JSON.stringify(b.obstacles.filter(isBerry)) && a.obstacles.filter(isBerry).length > 0);
  const c = generateSurvivalMap(42, { wood: 5, stone: 1, gold: 4 });
  check('generation : les curseurs de richesse ne changent pas les regles des baies (groupes toujours presents a tous les paliers)', c.obstacles.filter(isBerry).length >= BERRY_GROUP_SIZE.min * 2);
}

/** Groupes (composantes 4-connexes) des buissons d'une carte generee. */
function groupsOf(m: any): { cells: [number, number][]; cx: number; cz: number; d: number }[] {
  const cells = new Set<string>(m.obstacles.filter(isBerry).map(cellOf));
  const seen = new Set<string>();
  const out: { cells: [number, number][]; cx: number; cz: number; d: number }[] = [];
  for (const k of cells) {
    if (seen.has(k)) continue;
    const q = [k];
    seen.add(k);
    const list: [number, number][] = [];
    for (let i = 0; i < q.length; i++) {
      const [x, z] = q[i]!.split(',').map(Number) as [number, number];
      list.push([x, z]);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = `${x + dx!},${z + dz!}`; if (cells.has(n) && !seen.has(n)) { seen.add(n); q.push(n); } }
    }
    const cx = list.reduce((s, c) => s + c[0] + 0.5, 0) / list.length, cz = list.reduce((s, c) => s + c[1] + 0.5, 0) / list.length;
    out.push({ cells: list, cx, cz, d: Math.hypot(cx, cz) });
  }
  return out;
}

// ---- 3. Groupes exterieurs : forme, place, degagement (graines x1 et x20).
const CASES: [number, number][] = [[12345, 1], [42, 1], [117, 1], [1, 1], [7, 1], [12345, 20], [117, 20]];
for (const [seed, area] of CASES) {
  const m = mapOf(seed, area);
  const groups = groupsOf(m);
  const sizesOk = groups.every((g) => g.cells.length >= BERRY_GROUP_SIZE.min && g.cells.length <= BERRY_GROUP_SIZE.max);
  const near = groups.filter((g) => g.d >= 26 && g.d <= 48).length;
  const trees = new Set<string>(m.obstacles.filter((o: any) => o.kind === 'tree').map(cellOf));
  const deposits = new Set<string>();
  for (const o of m.obstacles) if (o.kind === 'rock') for (let dz = 0; dz < o.tilesZ; dz++) for (let dx = 0; dx < o.tilesX; dx++) deposits.add(`${o.cornerX + dx},${o.cornerZ + dz}`);
  const water = new Set<string>((m.surfaceCells ?? []).map((s: any) => `${s.x},${s.z}`));
  const piles = new Set<string>((m.resourcePiles ?? []).map(cellOf));
  const props = new Set<string>(m.obstacles.filter((o: any) => o.kind === 'prop' && !isBerry(o)).map(cellOf));
  const field = resolveMapHeightField(m);
  const bad: string[] = [];
  for (const g of groups) for (const [x, z] of g.cells) {
    const k = `${x},${z}`;
    if (trees.has(k) || deposits.has(k) || water.has(k) || piles.has(k) || props.has(k)) bad.push(`occupe ${k}`);
    if (field.entryAt(x, z)?.slope) bad.push(`pente ${k}`);
    const d = Math.hypot(x, z);
    if (d < 18.5 || Math.abs(d - ENEMY_SPAWN_RING_RADIUS) < 4) bad.push(`zone ${k} d=${d.toFixed(1)}`);
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const n = `${x + dx},${z + dz}`; if (trees.has(n) || deposits.has(n) || water.has(n)) bad.push(`degagement ${k}->${n}`); }
  }
  const minGap = Math.min(...groups.flatMap((a, i) => groups.slice(i + 1).map((b) => Math.hypot(a.cx - b.cx, a.cz - b.cz))));
  check(`groupes ${seed} x${area} : ${groups.length} groupes de ${BERRY_GROUP_SIZE.min} a ${BERRY_GROUP_SIZE.max} buissons, ${near} autour du camp (>= 2), cases libres (ni arbre, gisement, eau, tas, decor, pente, zone du camp, anneau des vagues), deux cases degagees autour, groupes ecartes`,
    groups.length >= (area === 20 ? 30 : 3) && sizesOk && near >= 2 && bad.length === 0 && minGap >= 9, { groups: groups.length, near, sizes: groups.map((g) => g.cells.length).slice(0, 20), bad: bad.slice(0, 10), minGap });
}

// ---- 4. Groupe garanti dans l'enceinte (4 rotations).
{
  const preset = SB.getStartingBasePreset('basic-camp');
  const apothem = preset.enclosure.radius * Math.cos(Math.PI / preset.enclosure.sides);
  const issues: string[] = [];
  for (let r = 0; r < 4; r++) {
    const L = SB.startingBaseLayoutAt({ x: 0.5, z: 0.5 }, 'basic-camp', r);
    const obs = SB.startingBaseObstacles(L);
    const bushes = obs.filter(isBerry);
    if (bushes.length !== 6) issues.push(`r${r} ${bushes.length} buissons`);
    const cells = new Set<string>(bushes.map(cellOf));
    const box = (x: number, z: number, w: number, d: number) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    const gap = (a: any, b: any) => Math.hypot(Math.max(0, a.minX - b.maxX, b.minX - a.maxX), Math.max(0, a.minZ - b.maxZ, b.minZ - a.maxZ));
    const bushBoxes = bushes.map((b: any) => box(b.x, b.z, 1, 1));
    const others = [
      ...L.buildings.map((b: any) => { const d = getBuilding(b.buildingId); return { name: b.buildingId, box: box(b.x, b.z, d.footprintTilesX ?? 1, d.footprintTilesZ ?? 1), min: 1 }; }),
      { name: 'ballista', box: box(L.ballista.x, L.ballista.z, 3, 3), min: 2 },
      ...L.deposits.map((d: any) => ({ name: `gisement ${d.resource}`, box: box(d.x, d.z, 2, 2), min: 1 })),
      ...L.trees.map((t: any) => ({ name: 'arbre', box: box(t.x, t.z, 1, 1), min: 1 })),
      ...[L.hero, ...L.units].map((u: any) => ({ name: 'apparition', box: box(u.x, u.z, 1.2, 1.2), min: 1.5 })),
    ];
    for (const bb of bushBoxes) {
      for (const o of others) if (gap(bb, o.box) < o.min - 1e-9) issues.push(`r${r} trop pres de ${o.name} (${gap(bb, o.box).toFixed(2)})`);
      const far = Math.max(...[[bb.minX, bb.minZ], [bb.maxX, bb.minZ], [bb.minX, bb.maxZ], [bb.maxX, bb.maxZ]].map(([x, z]) => Math.hypot(x! - L.origin.x, z! - L.origin.z)));
      if (far > apothem - 2) issues.push(`r${r} a moins de deux cases de l enceinte (${far.toFixed(2)})`);
      const lx = Math.min(Math.abs(bb.minX - L.origin.x), Math.abs(bb.maxX - L.origin.x)), lz = Math.min(Math.abs(bb.minZ - L.origin.z), Math.abs(bb.maxZ - L.origin.z));
      const onAxis = (bb.minX - L.origin.x) * (bb.maxX - L.origin.x) <= 0 || (bb.minZ - L.origin.z) * (bb.maxZ - L.origin.z) <= 0;
      if (onAxis || Math.min(lx, lz) < 3) issues.push(`r${r} pres d un axe de porte (${Math.min(lx, lz).toFixed(2)})`);
    }
    if (cells.size !== bushes.length) issues.push(`r${r} doublon`);
  }
  check('groupe garanti dans l enceinte : 6 buissons (4 rotations), hors batiments, places d apparition, gisements et bosquet, a 2 cases de la Baliste et de l enceinte, a 3 cases au moins des axes des portes', issues.length === 0, issues);
  const raw = generateSurvivalMap(12345);
  const expanded = SB.expandStartingBase(raw);
  check('groupe garanti : derive a la consommation (expandStartingBase), jamais ecrit dans la carte generee', raw.obstacles.filter(isBerry).length + 6 === expanded.obstacles.filter(isBerry).length);
}

// ---- 5. Acces : un poste de travail relie a la cour pour chaque buisson (graines x1 et x20).
for (const [seed, area] of [[12345, 1], [42, 1], [117, 1], [12345, 20], [117, 20]] as [number, number][]) {
  const map = SB.expandStartingBase(expandMapCamps(mapOf(seed, area)));
  const w = new World(1);
  w.setMap(map);
  const grid = cachedPathGrid(terrainObstacles(w.obstacles, w.entities), w.boardWidth, w.boardHeight);
  const L = SB.startingBaseLayoutOf(map)!;
  const reach = reachableTiles(grid, L.origin.x + 4.5, L.origin.z + 4.5)!;
  const ti = (x: number, z: number) => (Math.floor(z) + grid.halfH) * grid.width + (Math.floor(x) + grid.halfW);
  const food = [...w.resourceNodes.values()].filter((n: any) => n.resource === 'food');
  const stuck = food.filter((n: any) => ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => reach[ti(n.x + dx!, n.z + dz!)]));
  const inner = food.filter((n: any) => Math.hypot(n.x - L.origin.x, n.z - L.origin.z) < 15);
  check(`acces ${seed} x${area} : ${food.length} buissons dont ${inner.length} dans l enceinte, chacun a un poste de travail relie a la cour (0 injoignable)`, food.length > 6 && inner.length === 6 && stuck.length === 0, { stuck: stuck.slice(0, 5).map((n: any) => [n.x, n.z]) });
}

// ---- 6. Recolte reelle dans le camp de depart (graine 12345 x1).
const map = SB.expandStartingBase(expandMapCamps(mapOf(12345, 1)));
const L = SB.startingBaseLayoutOf(map)!;
function camp(seed = 3) {
  const w = new World(seed);
  w.setMap(map);
  const th = L.buildings.find((b: any) => b.buildingId === 'townhall')!;
  const townhall = w.spawnBuilding(getBuilding('townhall'), 'player', th.x, th.z);
  const food = [...w.resourceNodes.values()].filter((n: any) => n.resource === 'food' && Math.hypot(n.x - L.origin.x, n.z - L.origin.z) < 15);
  return { w, townhall, food };
}
function run(w: any, seconds: number, onStep?: () => void) {
  const deposits: any[] = [];
  const depleted: number[] = [];
  for (let i = 0; i < Math.round(seconds * 30); i++) {
    w.step(DT);
    for (const ev of w.cargoEvents) if (ev.type === 'cargoDeposit') deposits.push(ev);
    for (const ev of w.resourceDepletedEvents) depleted.push(ev.nodeId);
    onStep?.();
  }
  return { deposits, depleted };
}
{
  const { w, townhall, food } = camp();
  const bush = food[0]!;
  const v = w.spawn('villageois', 'player', L.units[0]!.x, L.units[0]!.z);
  w.issueCommand({ kind: 'harvest', entityIds: [v.id], nodeId: bush.id });
  let forage = 0, maxCargo = 0, depositTarget = '', maxGap = 0;
  const b = bush.block!;
  const r = run(w, 45, () => {
    if (v.worker.working === 'forage') {
      forage++;
      maxGap = Math.max(maxGap, Math.hypot(Math.max(0, b.minX - v.x, v.x - b.maxX), Math.max(0, b.minZ - v.z, v.z - b.maxZ)) - v.stats.radius);
    }
    maxCargo = Math.max(maxCargo, v.cargo.food);
    if (v.order.type === 'deposit') depositTarget = w.getById(v.order.targetEntityId)?.unitId ?? '?';
  });
  const res = harvestReservationOf(v);
  const food1 = r.deposits.filter((d: any) => d.resource === 'food' && d.entityId === v.id).reduce((s: number, d: any) => s + d.amount, 0);
  check('recolte : ordre sur un buisson du camp -> cueillette au contact (geste forage) -> cargo 10 -> depot a l Hotel de ville (evenement cargoDeposit food) -> retour au buisson',
    forage > 30 && maxCargo === 10 && depositTarget === 'townhall' && food1 >= 10 && food1 % 10 === 0 && v.order.type === 'harvest' && (v.order as any).nodeId === bush.id, { forage, maxCargo, depositTarget, food1, order: v.order, left: w.resourceNodeAmounts.get(bush.id) });
  check(`recolte : au travail a un poste reserve autour du buisson, au contact (bord du corps a ${maxGap.toFixed(2)} case au plus du bord du buisson, < 0,35)`, !!res && res.resourceNodeId === bush.id && maxGap < 0.35, { res, maxGap });
  void townhall;
}
{
  // Epuisement complet : 100 exactement, cases liberees, source suivante du meme groupe.
  // ATTENTE ADAPTEE le 2026-11-24 (G72, reserves des arbres et des baies, gisements agrandis) : la reserve du buisson (350) est ramenee a 100 pour l'essai, apres
  // verification de sa capacite initiale.
  const { w, food } = camp(5);
  const bush = food[0]!;
  const initialBush = w.resourceNodeAmounts.get(bush.id);
  w.resourceNodeAmounts.set(bush.id, 100);
  const v = w.spawn('villageois', 'player', L.units[0]!.x, L.units[0]!.z);
  w.issueCommand({ kind: 'harvest', entityIds: [v.id], nodeId: bush.id });
  const cell = `${Math.floor(bush.x)},${Math.floor(bush.z)}`;
  const before = w.resourceCells.has(cell);
  let nextNode: number | null = null;
  let deposited = 0;
  let t = 0;
  for (; t < 30 * 320; t++) {
    w.step(DT);
    for (const ev of w.cargoEvents) if (ev.type === 'cargoDeposit' && ev.resource === 'food') deposited += ev.amount;
    if (w.depletedResourceNodes.has(bush.id) && (v.order.type === 'harvest' && (v.order as any).nodeId !== bush.id || (v.order.type === 'deposit' && v.cargo.returnTo?.kind === 'node' && v.cargo.returnTo.nodeId !== bush.id))) {
      nextNode = v.order.type === 'harvest' ? (v.order as any).nodeId : v.cargo.returnTo.nodeId;
      if (v.order.type === 'harvest') break;
    }
  }
  const next = nextNode !== null ? w.resourceNodes.get(nextNode) : undefined;
  const fromBush = deposited + v.cargo.food - (next ? RES.BERRY_BUSH_FOOD_AMOUNT - (w.resourceNodeAmounts.get(next.id) ?? 0) : 0);
  check(`epuisement : buisson vide a 0 (${fromBush} nourriture tiree, 100 attendues), ses cases liberees (deplacement et construction), plus d ordre possible dessus, le Villageois passe au buisson voisin du meme groupe`,
    initialBush === 350 && w.resourceNodeAmounts.get(bush.id) === 0 && w.depletedResourceNodes.has(bush.id) && before && !w.resourceCells.has(cell) && fromBush === 100 && !!next && next.resource === 'food' && Math.hypot(next.x - bush.x, next.z - bush.z) <= 6,
    { left: w.resourceNodeAmounts.get(bush.id), deposited, cargo: v.cargo.food, next: next ? [next.x, next.z] : null, seconds: t / 30 });
  w.issueCommand({ kind: 'harvest', entityIds: [v.id], nodeId: bush.id });
  w.step(DT);
  check('epuisement : un ordre de recolte sur le buisson vide est refuse', w.commandResults.some((c: any) => c.rejection) || v.order.type !== 'harvest' || (v.order as any).nodeId !== bush.id, w.commandResults);
}
{
  // Interruption et reprise.
  const { w, food } = camp(7);
  const bush = food[1]!;
  const v = w.spawn('villageois', 'player', L.units[1]!.x, L.units[1]!.z);
  w.issueCommand({ kind: 'harvest', entityIds: [v.id], nodeId: bush.id });
  let t = 0;
  for (; t < 30 * 40 && v.cargo.food < 4; t++) w.step(DT);
  const mid = v.cargo.food;
  w.issueCommand({ kind: 'move', entityIds: [v.id], x: L.origin.x, z: L.origin.z + 3 });
  run(w, 3);
  const interrupted = { order: v.order.type, cargo: v.cargo.food, working: v.worker.working, returnTo: v.cargo.returnTo };
  const left0 = w.resourceNodeAmounts.get(bush.id);
  run(w, 2);
  const stillLeft = w.resourceNodeAmounts.get(bush.id);
  w.issueCommand({ kind: 'harvest', entityIds: [v.id], nodeId: bush.id });
  const r = run(w, 40);
  const got = r.deposits.filter((d: any) => d.resource === 'food').reduce((s: number, d: any) => s + d.amount, 0);
  check('interruption : un ordre de deplacement arrete la cueillette (cargo garde, boucle oubliee, plus rien preleve) ; un nouvel ordre la reprend : cargo complete a 10, depot, retour',
    mid >= 4 && interrupted.order !== 'harvest' && interrupted.cargo === mid && interrupted.returnTo === null && left0 === stillLeft && got >= 10 && (v.order.type === 'harvest' || (v.order.type === 'deposit' && v.cargo.returnTo?.kind === 'node' && v.cargo.returnTo.nodeId === bush.id)), { mid, interrupted, left0, stillLeft, got, order: v.order.type });
}
{
  // Quatre Villageois sur un groupe : conservation, aucun blocage durable.
  const { w, food } = camp(9);
  const total0 = food.reduce((s: number, n: any) => s + (w.resourceNodeAmounts.get(n.id) ?? 0), 0);
  const vs = [0, 1, 2, 3].map((i) => w.spawn('villageois', 'player', L.origin.x - 1.5 + i, L.origin.z + 4.8));
  w.issueCommand({ kind: 'harvest', entityIds: vs.map((v: any) => v.id), nodeId: food[2]!.id });
  const worked = new Map<number, number>();
  let negative = false;
  const r = run(w, 90, () => {
    for (const v of vs) if (v.worker.working === 'forage') worked.set(v.id, (worked.get(v.id) ?? 0) + 1);
    for (const n of food) if ((w.resourceNodeAmounts.get(n.id) ?? 0) < 0) negative = true;
  });
  const deposited = r.deposits.filter((d: any) => d.resource === 'food').reduce((s: number, d: any) => s + d.amount, 0);
  const carried = vs.reduce((s: number, v: any) => s + v.cargo.food, 0);
  const left = food.reduce((s: number, n: any) => s + Math.max(0, w.resourceNodeAmounts.get(n.id) ?? 0), 0);
  const stands = vs.map((v: any) => harvestReservationOf(v)).filter(Boolean).map((s: any) => `${s.resourceNodeId}:${s.slot}`);
  check(`plusieurs recolteurs : 4 Villageois sur le groupe interieur, 90 s : chacun a cueilli (${[...worked.values()].map((n) => Math.round(n / 30)).join(', ')} s), conservation exacte (depose ${deposited} + porte ${carried} + reste ${left} = ${total0}), jamais negatif, postes reserves distincts`,
    worked.size === 4 && [...worked.values()].every((n) => n > 30 * 10) && deposited + carried + left === total0 && !negative && new Set(stands).size === stands.length && deposited >= 60,
    { worked: [...worked.entries()], deposited, carried, left, total0, stands });
}
{
  // Heros recolteur, cargo perdu a la mort.
  const { w, food } = camp(11);
  const hero = w.recruitHero('player', L.hero.x, L.hero.z);
  w.issueCommand({ kind: 'harvest', entityIds: [hero.id], nodeId: food[3]!.id });
  let forage = 0, maxCargo = 0;
  run(w, 40, () => { if (hero.hero.working === 'forage') forage++; maxCargo = Math.max(maxCargo, hero.cargo.food); });
  check('Paladin : meme ordre de recolte sur les baies (geste forage, x1,25 plus lent qu un Villageois), cargo de nourriture rempli', forage > 30 && maxCargo >= 6, { forage, maxCargo });
  const v = w.spawn('villageois', 'player', food[4]!.x + 1.5, food[4]!.z);
  v.cargo.food = 7;
  v.hp = 0;
  const lost: any[] = [];
  for (let i = 0; i < 3; i++) { w.step(DT); for (const ev of w.cargoEvents) if (ev.type === 'cargoLost') lost.push(ev); }
  check('mort d un porteur : sa nourriture est perdue (evenement cargoLost food 7), comme le reste du cargo', lost.length === 1 && lost[0].food === 7 && v.cargo.food === 0, lost);
}
{
  // Autonomie : un Villageois inactif peut choisir la nourriture (ressource la moins travaillee).
  const { w } = camp(13);
  const busy = ['wood', 'stone', 'gold'].map((r, i) => {
    const n = [...w.resourceNodes.values()].filter((x: any) => x.resource === r).sort((a: any, b: any) => Math.hypot(a.x - L.origin.x, a.z - L.origin.z) - Math.hypot(b.x - L.origin.x, b.z - L.origin.z))[0];
    const u = w.spawn('villageois', 'player', L.origin.x - 2 + i, L.origin.z + 5);
    w.issueCommand({ kind: 'harvest', entityIds: [u.id], nodeId: n.id });
    return u;
  });
  const idle = w.spawn('villageois', 'player', L.origin.x + 2, L.origin.z + 5);
  // Une unite creee hors de l'orchestration part en assaut : Stop, comme le jeu (holdPlayerUnitsInGuard).
  w.issueCommand({ kind: 'stop', entityIds: [idle.id] });
  run(w, 8);
  const chosen = idle.order.type === 'harvest' ? w.resourceNodes.get((idle.order as any).nodeId)?.resource : idle.order.type;
  check('autonomie : bois, pierre et or deja travailles, un Villageois inactif choisit seul la nourriture (regle commune : la moins travaillee, puis la plus proche)', chosen === 'food', { chosen, busy: busy.map((b: any) => b.order.type) });
}

// ---- 7. Sauvegarde, chargement, ancienne carte.
{
  const raw = mapOf(42, 1);
  const state = new EditorState(raw);
  const saved = exportMapDef(state, raw);
  const loaded = await loadMapDefFromFile(new File([JSON.stringify(saved)], 'carte.json'));
  const berries = (m: any) => JSON.stringify(m.obstacles.filter(isBerry).map((o: any) => [o.x, o.z, o.propModel]));
  check('sauvegarde : les buissons de baies d une carte passent tels quels par l editeur, l export et le chargement (memes positions, meme modele)', berries(saved) === berries(raw) && berries(loaded) === berries(raw) && raw.obstacles.filter(isBerry).length > 0);
  // Ancienne carte : la meme sans aucun buisson (format d'avant la passe).
  const old = { ...raw, obstacles: raw.obstacles.filter((o: any) => !isBerry(o)) };
  const oldLoaded = await loadMapDefFromFile(new File([JSON.stringify(old)], 'ancienne.json'));
  const oldState = new EditorState(oldLoaded);
  const resaved = exportMapDef(oldState, oldLoaded);
  const w = new World(1);
  w.setMap(SB.expandStartingBase(oldLoaded));
  const foodNodes = [...w.resourceNodes.values()].filter((n: any) => n.resource === 'food');
  check('ancienne carte sans baies : chargee, aucune baie ajoutee a la carte ni a sa sauvegarde (pas de regeneration) ; au jeu, seul le groupe garanti du camp de depart (6 buissons, derive du preset comme le bosquet)',
    oldLoaded.obstacles.filter(isBerry).length === 0 && resaved.obstacles.filter(isBerry).length === 0 && foodNodes.length === 6 && oldLoaded.generator?.seed === 42, { food: foodNodes.length });
}

console.log(failures ? `\n${failures} ECHEC(S)` : '\nTout OK');
process.exit(failures ? 1 : 0);
