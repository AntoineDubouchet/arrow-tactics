// Tests cibles SANS NAVIGATEUR des reserves des gisements et des PETITS gisements (2026-11-24, G71, demande
// d'Antoine) : capacites exactes (pierre 3 500 / 1 500, or 5 000 / 2 500), reserves finies (decompte, epuisement),
// petite variante coherente (une case bloquee, emplacements de travail, recolte au contact), repartition du
// generateur (un tiers environ hors du camp, garantis du camp normaux, reste du monde identique), quantite
// personnalisee d'une carte editee. Vitesses, cargo et couts : inchanges (verifies ici sur la duree d'un cargo).
// Usage : node --import ../ts-register.mjs gisements.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding } = await import(SRC + 'data/buildings.ts');
const { HARVEST_NODE_KINDS, DEPOSIT_AMOUNTS, harvestNodeCapacity, harvestNodeName, STONE_DEPOSIT_AMOUNT, GOLD_DEPOSIT_AMOUNT, CARGO_CAPACITY } = await import(SRC + 'data/resources.ts');
const { resourceNodesOf, resourceNodeCells, isSmallDeposit } = await import(SRC + 'config/resourceNodes.ts');
const { generateSurvivalMap } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const { survivalWorldMap } = await import(SRC + 'run/survivalWorld.ts');
const { hash2 } = await import(SRC + 'config/maps/proceduralNoise.ts');
const { harvestStandSlots } = await import(SRC + 'sim/harvestStands.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };

// ---- 1. Capacites exactes, par type et par taille (donnees, puis monde charge).
{
  // ATTENTE ADAPTEE le 2026-12-05 (arbre a 450 bois, decision d'Antoine avec les grands chenes ; 250 avant) : ici et dans « monde charge ».
  check('donnees : gisement normal 3 500 pierre / 5 000 or, petit 1 500 / 2 500 ; arbre 450 (05/12) et buisson 350 (G72) ; rythmes inchanges (2 s, 2,5 s, 3 s) et cargo 10',
    HARVEST_NODE_KINDS.stone.amount === 3500 && HARVEST_NODE_KINDS.gold.amount === 5000 && STONE_DEPOSIT_AMOUNT === 3500 && GOLD_DEPOSIT_AMOUNT === 5000
    && DEPOSIT_AMOUNTS.stone.normal === 3500 && DEPOSIT_AMOUNTS.stone.small === 1500 && DEPOSIT_AMOUNTS.gold.normal === 5000 && DEPOSIT_AMOUNTS.gold.small === 2500
    && HARVEST_NODE_KINDS.wood.amount === 450 && HARVEST_NODE_KINDS.food.amount === 350 && HARVEST_NODE_KINDS.wood.seconds === 2 && HARVEST_NODE_KINDS.stone.seconds === 2.5 && HARVEST_NODE_KINDS.gold.seconds === 3 && CARGO_CAPACITY.villageois === 10);
  const obstacles = [
    { kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: 4, cornerZ: 0 },
    { kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: 8, cornerZ: 0, ore: 'gold' },
    { kind: 'rock', tilesX: 1, tilesZ: 1, cornerX: 4, cornerZ: 5, deposit: 'small' },
    { kind: 'rock', tilesX: 1, tilesZ: 1, cornerX: 8, cornerZ: 5, deposit: 'small', ore: 'gold' },
    { kind: 'rock', tilesX: 3, tilesZ: 3, cornerX: 12, cornerZ: 0 },
    { kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: -8, cornerZ: 0, resourceAmount: 420 },
    { kind: 'rock', tilesX: 1, tilesZ: 1, cornerX: -8, cornerZ: 5, deposit: 'small', ore: 'gold', resourceAmount: 77.9 },
    { kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: -12, cornerZ: 0, resourceAmount: -5 },
    { kind: 'tree', tilesX: 1, tilesZ: 1, x: 0.5, z: 8.5 },
  ];
  const w = new World(3);
  w.setMap({ name: 'gisements', version: 1, width: 40, height: 40, obstacles, playerUnits: [], enemyUnits: [] } as any);
  const amounts = obstacles.map((_, i) => w.resourceNodeAmounts.get(i));
  const nodes = resourceNodesOf(obstacles as any);
  check('monde charge : normal pierre 3 500, normal or 5 000, petit pierre 1 500, petit or 2 500, pierre 3 x 3 = normal (3 500) ; quantite de la carte gardee (420 ; 77 arrondi a l entier) ; quantite invalide ignoree (3 500) ; arbre 450',
    JSON.stringify(amounts) === JSON.stringify([3500, 5000, 1500, 2500, 3500, 420, 77, 3500, 450]), amounts);
  check('noms : « Gisement de pierre », « Gisement d’or », « Petit gisement de pierre », « Petit gisement d’or » ; capacite lue par la meme regle que le monde',
    nodes.map((n: any) => harvestNodeName(n)).slice(0, 4).join('|') === 'Gisement de pierre|Gisement d’or|Petit gisement de pierre|Petit gisement d’or' && nodes.every((n: any) => harvestNodeCapacity(n) === w.resourceNodeAmounts.get(n.id)),
    nodes.map((n: any) => harvestNodeName(n)));
  // Emprise : une case pour le petit, quatre pour le normal ; emplacements de travail autour de CETTE emprise.
  const small = nodes[2]!, normal = nodes[0]!;
  const cells = (i: number) => resourceNodeCells(obstacles[i] as any).length;
  const slots = (n: any) => harvestStandSlots(n.block, 0.3);
  const reach = (n: any) => Math.max(...slots(n).map((s: any) => Math.max(Math.abs(s.x - n.x), Math.abs(s.z - n.z))));
  check('petite variante : 1 case bloquee (4 pour un normal, 9 pour le 3 x 3), emplacements de travail autour de sa case (plus proches du centre que ceux d un normal)',
    cells(2) === 1 && cells(0) === 4 && cells(4) === 9 && isSmallDeposit(obstacles[2] as any) && !isSmallDeposit(obstacles[0] as any) && slots(small).length >= 4 && reach(small) < reach(normal) && small.size === 'small' && normal.size === undefined,
    { petit: { emplacements: slots(small).length, portee: +reach(small).toFixed(2) }, normal: { emplacements: slots(normal).length, portee: +reach(normal).toFixed(2) } });
}

// ---- 2. Recolte d'un petit gisement : au contact, decompte, cargo, puis epuisement (reserve reduite expres apres
// avoir verifie la capacite initiale).
for (const ore of [undefined, 'gold'] as const) {
  const w = new World(5);
  const rock: any = { kind: 'rock', tilesX: 1, tilesZ: 1, cornerX: 6, cornerZ: 0, deposit: 'small', ...(ore ? { ore } : {}) };
  w.setMap({ name: 'petit', version: 1, width: 40, height: 40, obstacles: [rock], playerUnits: [], enemyUnits: [] });
  w.spawnBuilding(getBuilding('townhall'), 'player', -4.5, 0.5, { kind: 'building', x: -4.5, z: 0.5, tilesX: 3, tilesZ: 3 });
  const v = w.spawn('villageois', 'player', 2.5, 0.5); v.worker.autoRetryIn = 1e9;
  const node = [...w.resourceNodes.values()][0]!;
  const capacity = w.resourceNodeAmounts.get(node.id);
  const key = ore ? 'minedGold' : 'stone';
  w.issueCommand({ kind: 'harvest', entityIds: [v.id], nodeId: node.id });
  let contact = Infinity; let firstUnitAt = -1; let deposited = 0;
  for (let i = 0; i < 30 * 60 && deposited < 10; i++) {
    w.step(DT);
    // ATTENTE ADAPTEE le 2026-11-25 : le contact se mesure jusqu'au VOLUME du rocher — ses cases, plus son debord
    // (ResourceBlock.pad) du cote de ses deux bouts (padAxis), ou une boite de collision le prolonge. Avant : jusqu'au
    // bord de la case seule, que le rocher agrandi de 30 % depasse.
    if (v.worker.working === 'mine') contact = Math.min(contact, Math.max(Math.abs(v.x - node.x) - (node.block.padAxis === 'x' ? node.block.pad : 0), Math.abs(v.z - node.z) - (node.block.padAxis === 'z' ? node.block.pad : 0)) - 0.5);
    if (firstUnitAt < 0 && v.cargo[key] > 0) firstUnitAt = i;
    for (const ev of w.cargoEvents) if (ev.type === 'cargoDeposit') deposited += ev.amount;
  }
  const afterTrip = w.resourceNodeAmounts.get(node.id);
  check(`petit gisement ${ore ? 'd or' : 'de pierre'} : capacite initiale ${ore ? 2500 : 1500} ; le Villageois mine au contact du rocher (centre a moins de 0,6 case de son volume, bouts compris, et jamais a moins de son rayon) ; un cargo de 10 depose, la reserve baisse de ce qui a ete extrait (10 deposes + cargo en cours)`,
    capacity === (ore ? 2500 : 1500) && node.block.pad > 0.2 && contact < 0.6 && contact >= v.stats.radius - 1e-6 && deposited === 10 && afterTrip === capacity - 10 - v.cargo[key] && firstUnitAt > 0, { capacity, contact: +contact.toFixed(2), deposited, afterTrip, cargo: v.cargo[key] });
  // Epuisement : reserve ramenee a 3.
  w.resourceNodeAmounts.set(node.id, 3);
  const blockedBefore = w.resourceNodes.has(node.id) && !w.depletedResourceNodes.has(node.id);
  let depletedEv: any = null;
  for (let i = 0; i < 30 * 40 && !depletedEv; i++) { w.step(DT); depletedEv = w.resourceDepletedEvents.find((e: any) => e.nodeId === node.id) ?? null; }
  check(`petit gisement ${ore ? 'd or' : 'de pierre'} : reserve finie — ramenee a 3, minee jusqu a 0 : evenement d epuisement, sa case est liberee, plus jamais recoltee`,
    blockedBefore && !!depletedEv && depletedEv.cells.length === 1 && w.resourceNodeAmounts.get(node.id) === 0 && w.depletedResourceNodes.has(node.id), { depletedEv, reste: w.resourceNodeAmounts.get(node.id) });
}

// ---- 3. Generateur : repartition, garantis du camp normaux, reste du monde identique a une generation sans petits
// gisements (chaque petit gisement est remis a sa place d'origine par le meme hachage, puis compare).
for (const [seed, area] of [[12345, 1], [42, 1], [117, 1], [12345, 20]] as const) {
  const raw = generateSurvivalMap(seed, { area });
  const rocks = raw.obstacles.filter((o: any) => o.kind === 'rock');
  const small = rocks.filter((o: any) => o.deposit === 'small');
  const wellFormed = small.every((o: any) => o.tilesX === 1 && o.tilesZ === 1 && Number.isInteger(o.cornerX) && Number.isInteger(o.cornerZ));
  // Choix par un hachage de la position seule (independant de tout autre tirage) : chaque petit gisement est
  // designe par son coin, et aucun gisement normal du monde ne l'est.
  const origins = small.map((o: any) => (hash2(seed + 211, o.cornerX, o.cornerZ) < 1 / 3 ? o : null));
  const normalOk = rocks.filter((o: any) => !o.deposit).every((o: any) => o.ore === 'gold' && hash2(seed + 211, o.cornerX, o.cornerZ) < 1 / 3 ? Math.hypot(o.cornerX + 1, o.cornerZ + 1) < 32 : hash2(seed + 211, o.cornerX, o.cornerZ) >= 1 / 3);
  // Le tirage est celui d'un hachage par position : part proche d'un tiers sur un grand nombre, jamais tous ni aucun.
  const share = small.length / Math.max(1, rocks.length);
  const full = survivalWorldMap(seed, area);
  const campRocks = full.obstacles.slice(raw.obstacles.length).filter((o: any) => o.kind === 'rock');
  const w = new World(1);
  w.setMap(full);
  const amounts: Record<string, number> = {};
  for (const n of w.resourceNodes.values()) { if (n.resource !== 'stone' && n.resource !== 'gold') continue; const k = `${n.resource}:${n.size ?? 'normal'}:${w.resourceNodeAmounts.get(n.id)}`; amounts[k] = (amounts[k] ?? 0) + 1; }
  const expected = new Set(['stone:normal:3500', 'stone:small:1500', 'gold:normal:5000', 'gold:small:2500']);
  check(`graine ${seed} x${area} : ${rocks.length} gisements du monde dont ${small.length} petits (${Math.round(share * 100)} %, environ un tiers) ; petits = une case, la premiere de leur emplacement, designes par le hachage de leur position ; gisements du camp de depart (${campRocks.length}) tous normaux ; quantites du monde charge : les quatre capacites seulement`,
    wellFormed && origins.every((o: any) => o !== null) && normalOk && small.length > 0 && small.length < rocks.length && share > (area === 1 ? 0.1 : 0.25) && share < (area === 1 ? 0.6 : 0.42)
    && campRocks.length >= 2 && campRocks.every((o: any) => !o.deposit && o.tilesX === 2) && Object.keys(amounts).every((k) => expected.has(k)),
    { amounts, part: +share.toFixed(2) });
  // Or proche garanti (dernier rocher d'or pose par le generateur avant les camps) : normal.
  const nearGold = raw.obstacles.filter((o: any) => o.kind === 'rock' && o.ore === 'gold' && Math.hypot(o.cornerX + 1, o.cornerZ + 1) < 32 && !o.deposit);
  check(`graine ${seed} x${area} : un gisement d or NORMAL reste a portee du camp (or proche garanti)`, nearGold.length >= 1, { proches: nearGold.length });
}

// ---- 9. Volume du rocher (2026-11-25) : cases + deux bouts. Jamais traverse, emplacements de travail dehors,
// points de cheminement dans l'espace libre.
{
  const { depositEndCaps, depositAxis, depositYaw, depositBodyPad } = await import(SRC + 'config/resourceNodes.ts');
  const PF = await import(SRC + 'sim/pathfinding.ts');
  const { navigationState } = await import(SRC + 'sim/systems/movement.ts');
  const boxDist = (x: number, z: number, b: any) => Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));
  const rows: any[] = [];
  for (const size of ['normal', 'small'] as const) for (const rotationY of [0, Math.PI / 2]) {
    const t = size === 'small' ? 1 : 2;
    const rock: any = { kind: 'rock', tilesX: t, tilesZ: t, cornerX: 0, cornerZ: 0, rotationY, ...(size === 'small' ? { deposit: 'small' } : {}) };
    const axis = depositAxis(rock);
    const caps = depositEndCaps(rock);
    const cells = { minX: 0, maxX: t, minZ: 0, maxZ: t };
    const volume = [cells, ...caps];
    const c = t / 2;
    // Traversee tentee selon le grand axe (contre les bouts) puis selon l'autre (contre les flancs), Heros (0,6)
    // et Villageois (0,4) : le centre du corps reste a un rayon du volume, l'unite arrive de l'autre cote.
    let minGap = Infinity; let arrived = 0; let trips = 0; let stuck = 0;
    for (const unit of ['hero', 'villageois'] as const) for (const along of ['x', 'z'] as const) {
      const w = new World(5);
      w.setMap({ name: 'volume', version: 1, width: 40, height: 40, obstacles: [rock], playerUnits: [], enemyUnits: [] });
      const from = along === 'x' ? { x: -3.5, z: c } : { x: c, z: -3.5 };
      const to = along === 'x' ? { x: t + 3.5, z: c } : { x: c, z: t + 3.5 };
      const u = unit === 'hero' ? w.spawnHero('player', from.x, from.z, { xp: 0, level: 1, deaths: 0 }) : w.spawn('villageois', 'player', from.x, from.z);
      if (u.worker) u.worker.autoRetryIn = 1e9;
      u.order = { type: 'guard' };
      w.issueCommand({ kind: 'move', entityIds: [u.id], x: to.x, z: to.z });
      trips++;
      let done = false;
      for (let i = 0; i < 30 * 20 && !done; i++) {
        w.step(DT);
        done = u.order.type !== 'move';
        minGap = Math.min(minGap, Math.min(...volume.map((b) => boxDist(u.x, u.z, b))) - u.stats.radius);
        stuck = Math.max(stuck, navigationState(u).stuckCount);
      }
      if (Math.hypot(u.x - to.x, u.z - to.z) < 0.6) arrived++;
    }
    // Emplacements de travail : le corps du Villageois et celui du Heros hors du volume, a 0,15 case devant.
    const node = [...(() => { const w = new World(5); w.setMap({ name: 'volume', version: 1, width: 40, height: 40, obstacles: [rock], playerUnits: [], enemyUnits: [] }); return w.resourceNodes.values(); })()][0]!;
    let standGapMin = Infinity, standGapMax = -Infinity, stands = 0;
    for (const radius of [0.4, 0.6]) for (const s of harvestStandSlots(node.block, radius)) { const g = Math.min(...volume.map((b) => boxDist(s.x, s.z, b))) - radius; standGapMin = Math.min(standGapMin, g); standGapMax = Math.max(standGapMax, g); stands++; }
    rows.push({ size, axis, yaw: +depositYaw(rock).toFixed(2), pad: depositBodyPad(rock), minGap: +minGap.toFixed(3), arrived, trips, stuck, stands, standGapMin: +standGapMin.toFixed(3), standGapMax: +standGapMax.toFixed(3) });
  }
  check('volume du rocher (cases + deux bouts), normal et petit, grand axe X puis Z : Heros et Villageois le contournent sans y entrer (bord du corps jamais a l interieur), arrivent de l autre cote, sans blocage',
    rows.every((r) => r.minGap > -0.02 && r.arrived === r.trips && r.stuck === 0), rows.map((r) => ({ t: r.size, axe: r.axis, ecart: r.minGap, arrives: r.arrived + '/' + r.trips, blocages: r.stuck })));
  check('rocher pose droit : grand axe X pour la rotation 0, Z pour le quart de tour ; debord 0,23 (normal) et 0,28 (petit)',
    rows.every((r) => r.axis === (r.yaw === 0 ? 'x' : 'z') && r.pad === (r.size === 'small' ? 0.28 : 0.23)), rows.map((r) => ({ t: r.size, axe: r.axis, lacet: r.yaw, debord: r.pad })));
  check('emplacements de travail : corps hors du volume du rocher, a 0,15 case devant lui (flancs) ou devant son bout',
    rows.every((r) => r.stands >= 8 && r.standGapMin > 0.1 && r.standGapMax < 0.45), rows.map((r) => ({ t: r.size, axe: r.axis, n: r.stands, min: r.standGapMin, max: r.standGapMax })));

  // Monde standard x20 : chaque point de cheminement d'une case mordue par un bout est tenable par un corps de
  // rayon 0,6 a moins de sa tolerance (0,3) ; aucune case libre n'est coupee de sa region par les cases fermees.
  const w = new World(12345);
  w.setMap(generateSurvivalMap(12345, { area: 20 }));
  const grid = PF.cachedPathGrid(w.obstacles, w.boardWidth, w.boardHeight);
  const caps = w.obstacles.filter((o: any) => o.bodyPad);
  let unreachable = 0; let worst = 0;
  for (const [i, s] of grid.waypointShift ?? []) {
    const tx = i % grid.width, tz = (i - tx) / grid.width;
    const px = PF.tileToWorldX(grid, tx) + s.x, pz = PF.tileToWorldZ(grid, tz) + s.z;
    // Plus petite distance au point depuis une position tenable : le corps (0,6) pousse contre les bouts voisins.
    let need = 0;
    for (const o of caps as any[]) { const b = { minX: o.x - o.tilesX / 2, maxX: o.x + o.tilesX / 2, minZ: o.z - o.tilesZ / 2, maxZ: o.z + o.tilesZ / 2 }; need = Math.max(need, 0.6 - boxDist(px, pz, b)); }
    worst = Math.max(worst, need);
    if (need > 0.3 - 1e-6) unreachable++;
  }
  check(`monde x20 (graine 12345) : ${caps.length} bouts de rocher, ${grid.waypointShift?.size ?? 0} cases de bord a point de cheminement decale, toutes tenables par un corps de rayon 0,6 dans sa tolerance (0,3)`,
    caps.length > 100 && (grid.waypointShift?.size ?? 0) > 100 && unreachable === 0, { unreachable, pire: +worst.toFixed(3) });
}

console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
