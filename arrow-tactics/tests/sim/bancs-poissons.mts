// Tests cibles SANS NAVIGATEUR des BANCS DE POISSONS (2026-12-04, demande d'Antoine : « une nouvelle façon de farm de
// la nourriture, les bancs de poissons. Ils spawn dans les rivières soit près du bord pour que les villageois les
// ramassent soit prochainement les navires. Donc au centre de la rivière ») :
//  - donnees : un decor `fish_school` est une source de nourriture « Banc de poissons » (500, 2,5 s par unite,
//    PROVISOIRE) ; une carte peut fixer sa quantite ;
//  - generateur (monde standard x20, graine 5 prairie, 12345, 42 foret) : des bancs sur chaque monde a rivieres, tous
//    sur une case d'eau profonde de riviere (ni lac, ni gue), FISH_GAP cases entre deux ; « rive » : une case de terre
//    praticable et atteinte depuis le camp a cote ; « centre » : au moins deux cases d'eau de chaque cote ;
//  - les bancs sont ajoutes EN FIN de liste des obstacles (indices des autres decors inchanges) ; deterministe. Le
//    reste de la carte identique a celui d'avant les bancs a ete prouve le 04/12 par empreinte (obstacles hors bancs et
//    reste de la carte, graines 5, 12345, 42 au x20 et 5 au x1), hors de ce script ;
//  - simulation : un Villageois pêche un banc de rive (nourriture deposee a l'Hotel de ville), puis en epuise un ; un banc du centre n'a
//    aucun emplacement de travail a pied : il reste plein, le Villageois reprend une autre source.
// Usage : node --import ../ts-register.mjs bancs-poissons.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { generateSurvivalMap, survivalRichness, SURVIVAL_STANDARD_AREA } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const { MONDE_REFERENCE } = await import(SRC + 'config/essaiMonde.ts');
const RN = await import(SRC + 'config/resourceNodes.ts');
const { FISH_SCHOOL, harvestNodeCapacity, harvestNodeName } = await import(SRC + 'data/resources.ts');
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1200) : ''}`); };

// ---- 1. Donnees.
{
  const o = { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: RN.FISH_SCHOOL_PROP_MODEL, x: 3.5, z: 4.5 };
  const [node] = RN.resourceNodesOf([o]);
  const [custom] = RN.resourceNodesOf([{ ...o, resourceAmount: 120 }]);
  check('donnees : un decor fish_school est une source de nourriture « Banc de poissons », 500 nourriture, 2,5 s par unite ; quantite de la carte respectee ; sa case bloquee',
    RN.resourceOfObstacle(o) === 'food' && node?.resource === 'food' && harvestNodeName(node) === 'Banc de poissons' && harvestNodeCapacity(node) === 500 && node.secondsPerUnit === 2.5
      && FISH_SCHOOL.amount === 500 && harvestNodeCapacity(custom) === 120 && RN.resourceNodeCells(o).length === 1, { node, custom });
}

// ---- 2. Generateur.
const cellKey = (x: number, z: number) => `${x},${z}`;
for (const [seed, biome] of [[5, 'prairie'], [12345, undefined], [42, 'foret']] as const) {
  const opts = { area: SURVIVAL_STANDARD_AREA, ...survivalRichness({ biome, monde: MONDE_REFERENCE }) };
  const map = generateSurvivalMap(seed, opts);
  const again = generateSurvivalMap(seed, opts);
  const fish = map.obstacles.map((o: any, i: number) => ({ o, i })).filter(({ o }: any) => o.kind === 'prop' && o.propModel === RN.FISH_SCHOOL_PROP_MODEL);
  const firstFish = fish.length > 0 ? fish[0].i : map.obstacles.length;
  const surface = new Map<string, string>((map.surfaceCells ?? []).map((c: any) => [cellKey(c.x, c.z), c.surface]));
  const isDeep = (x: number, z: number) => surface.get(cellKey(x, z)) === 'eau';
  const isWet = (x: number, z: number) => surface.has(cellKey(x, z));
  const blocked = RN.resourceNodeCellKeys(map.obstacles.filter((o: any) => !(o.kind === 'prop' && o.propModel === RN.FISH_SCHOOL_PROP_MODEL)));
  const spots = fish.map(({ o }: any) => ({ x: Math.floor(o.x), z: Math.floor(o.z) }));
  const near = (x: number, z: number, d: number) => { for (let dz = -d; dz <= d; dz++) for (let dx = -d; dx <= d; dx++) if (!isWet(x + dx, z + dz)) return false; return true; };
  const shore = spots.filter((s: any) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !isWet(s.x + dx!, s.z + dz!) && !blocked.has(cellKey(s.x + dx!, s.z + dz!))));
  const centre = spots.filter((s: any) => near(s.x, s.z, 1));
  let minGap = Infinity;
  for (let a = 0; a < spots.length; a++) for (let b = a + 1; b < spots.length; b++) minGap = Math.min(minGap, Math.hypot(spots[a].x - spots[b].x, spots[a].z - spots[b].z));
  check(`graine ${seed} (${biome ?? 'auto'}) : des bancs le long des rivieres (${fish.length}, ${shore.length} de rive, ${centre.length} au centre), tous en fin de liste, au centre de leur case, sur une case d'eau profonde ; ecart >= 6 ; deterministe`,
    fish.length >= 10 && shore.length >= 3 && centre.length >= 3 && shore.length + centre.length === fish.length && fish.every(({ i }: any) => i >= firstFish) && firstFish === map.obstacles.length - fish.length
      && fish.every(({ o }: any) => Math.abs(o.x % 1) === 0.5 && Math.abs(o.z % 1) === 0.5) && spots.every((s: any) => isDeep(s.x, s.z)) && minGap >= 6 && JSON.stringify(again.obstacles) === JSON.stringify(map.obstacles),
    { fish: fish.length, shore: shore.length, centre: centre.length, firstFish, total: map.obstacles.length, minGap });
}

// ---- 3. Simulation : pêche d'un banc de rive, banc du centre hors de portee (monde standard, graine 12345).
{
  const { World } = await import(SRC + 'sim/world.ts');
  const { getBuilding } = await import(SRC + 'data/buildings.ts');
  const { cargoTotal } = await import(SRC + 'data/resources.ts');
  const DT = 1 / 30;
  const map = generateSurvivalMap(12345, { area: SURVIVAL_STANDARD_AREA, ...survivalRichness({ monde: MONDE_REFERENCE }) });
  const CARD = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  const setup = () => {
    const w = new World(4);
    w.setMap(map);
    w.spawnBuilding(getBuilding('townhall'), 'player', 0.5, 0.5);
    w.harvestPermissions = { tools: ['axe', 'pickaxe'] };
    const fish = [...w.resourceNodes.values()].filter((n: any) => harvestNodeName(n) === 'Banc de poissons').sort((a: any, b: any) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    return { w, fish };
  };
  // Banc de rive le plus proche du camp : un Villageois pose sur sa case de terre voisine, ordre de recolte.
  {
    const { w, fish } = setup();
    const shore = fish.find((n: any) => CARD.some(([dx, dz]) => !w.isWaterAt(n.x + dx, n.z + dz)))!;
    const land = CARD.map(([dx, dz]) => ({ x: shore.x + dx, z: shore.z + dz })).find((p) => !w.isWaterAt(p.x, p.z))!;
    const u = w.spawn('villageois', 'player', land.x, land.z);
    const amount0 = w.resourceNodeAmounts.get(shore.id);
    w.issueCommand({ kind: 'harvest', entityIds: [u.id], nodeId: shore.id });
    let food = 0, maxCargo = 0, worked = false;
    for (let i = 0; i < 30 * 240 && food < 10; i++) {
      w.step(DT);
      maxCargo = Math.max(maxCargo, cargoTotal(u.cargo));
      if (u.hero?.working || (u as any).working || u.order?.type === 'harvest') worked = true;
      for (const ev of w.cargoEvents) if (ev.type === 'cargoDeposit' && ev.entityId === u.id && ev.resource === 'food') food += ev.amount;
    }
    const left = w.resourceNodeAmounts.get(shore.id);
    check('banc de rive : un Villageois le pêche depuis la terre voisine (cargo de 10 nourriture), depose a l Hotel de ville ; le banc perd ce qui a ete pêche',
      worked && maxCargo >= 10 && food >= 10 && amount0 === 500 && left !== undefined && left <= 490, { banc: [shore.x, shore.z], terre: land, maxCargo, food, amount0, left });
  }
  // Banc de rive presque vide (3 nourriture) : la pêche l'epuise ; evenement d'epuisement de ce banc (le rendu le
  // retire sans rien laisser sur l'eau : main.ts), plus aucune reserve, le Villageois rapporte ses 3 nourriture.
  {
    const { w, fish } = setup();
    const shore = fish.find((n: any) => CARD.some(([dx, dz]) => !w.isWaterAt(n.x + dx, n.z + dz)))!;
    const land = CARD.map(([dx, dz]) => ({ x: shore.x + dx, z: shore.z + dz })).find((p) => !w.isWaterAt(p.x, p.z))!;
    const u = w.spawn('villageois', 'player', land.x, land.z);
    w.resourceNodeAmounts.set(shore.id, 3);
    w.issueCommand({ kind: 'harvest', entityIds: [u.id], nodeId: shore.id });
    let depleted: any = null, food = 0;
    for (let i = 0; i < 30 * 120 && food < 3; i++) {
      w.step(DT);
      for (const ev of w.resourceDepletedEvents) if (ev.nodeId === shore.id) depleted = ev;
      for (const ev of w.cargoEvents) if (ev.type === 'cargoDeposit' && ev.entityId === u.id && ev.resource === 'food') food += ev.amount;
    }
    check('banc epuise : evenement d epuisement de ce banc (ressource nourriture), plus de reserve, les 3 dernieres nourritures deposees',
      !!depleted && depleted.resource === 'food' && (w.resourceNodeAmounts.get(shore.id) ?? 0) === 0 && food === 3, { depleted, reste: w.resourceNodeAmounts.get(shore.id), food });
  }
  // Banc du centre : que de l'eau autour, aucun emplacement a pied (capacite 0) ; le banc reste plein. Regle commune
  // des sources sans place (sim/harvestStands.ts, sim/systems/workers.ts) : l'ordre ne tient pas et le Villageois
  // reprend son travail autonome sur une source voisine (constate : un arbre de la rive), jamais sur le banc du centre.
  {
    const { w, fish } = setup();
    const centre = fish.find((n: any) => CARD.every(([dx, dz]) => w.isWaterAt(n.x + dx, n.z + dz)) && CARD.every(([dx, dz]) => w.isWaterAt(n.x + 2 * dx, n.z + 2 * dz)))!;
    // Villageois sur la terre la plus proche du banc.
    let land: { x: number; z: number } | null = null;
    for (let r = 2; r < 8 && !land; r++) for (const [dx, dz] of CARD) if (!land && !w.isWaterAt(centre.x + dx * r, centre.z + dz * r)) land = { x: centre.x + dx * r, z: centre.z + dz * r };
    const u = w.spawn('villageois', 'player', land!.x, land!.z);
    const amount0 = w.resourceNodeAmounts.get(centre.id);
    w.issueCommand({ kind: 'harvest', entityIds: [u.id], nodeId: centre.id });
    let maxCargo = 0;
    const worked = new Set<number>();
    for (let i = 0; i < 30 * 40; i++) {
      w.step(DT);
      maxCargo = Math.max(maxCargo, cargoTotal(u.cargo));
      if (u.order?.type === 'harvest' && cargoTotal(u.cargo) > 0) worked.add(u.order.nodeId);
    }
    check('banc du centre : aucun emplacement a pied, il reste plein (reserve aux futurs navires) ; l ordre ne tient pas, le Villageois reprend une source voisine, jamais lui',
      !!centre && w.resourceNodeAmounts.get(centre.id) === amount0 && amount0 === 500 && !worked.has(centre.id) && u.alive,
      { banc: [centre?.x, centre?.z], terre: land, maxCargo, sourcesTravaillees: [...worked].map((id) => { const n: any = w.resourceNodes.get(id); return n ? [harvestNodeName(n), n.x, n.z] : id; }), ordre: u.order?.type });
  }
}

console.log(failures === 0 ? '\nTous les controles passent.' : `\n${failures} controle(s) en echec.`);
process.exit(failures === 0 ? 0 : 1);
