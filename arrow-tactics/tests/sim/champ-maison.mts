// Tests cibles SANS NAVIGATEUR du CHAMP DE LA MAISON (2026-11-30, demande d'Antoine, valeurs PROVISOIRES reprises de
// l'essai Ferme, qu'il remplace) : plus de Ferme au menu Construire ; chaque Maison a une parcelle de 4 x 2 derriere
// elle (zone de pose 4 x 4) ; « Cultiver le champ » (60 bois) quand la Maison est au rang N2 ; cultivee : source de
// nourriture SANS LIMITE (aucune quantite enregistree), 2 Villageois au plus, 3 s par unite, depot a l'Hotel de ville ;
// pas de champ sur un chantier ; source retiree quand la Maison disparait.
// Usage : node tests/run-sim.mjs champ-maison (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World, FARM_NODE_ID_BASE } = await import(SRC + 'sim/world.ts');
const { BUILDINGS, getBuilding, listBuyableBuildingIds, buildingPlacementArea, fieldPlotBox, buildingContinuousFootprint } = await import(SRC + 'data/buildings.ts');
const { buildingPlacementBox } = await import(SRC + 'run/buildingPlacement.ts');
const { houseFieldRowsAndAction } = await import(SRC + 'run/entityInfo.ts');
const { applyDamageToEntity } = await import(SRC + 'sim/damage.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const house = getBuilding('house');
const footprintAt = (x: number, z: number, rotationY: number) => ({ kind: 'building', tilesX: 2, tilesZ: 2, x, z, rotationY, footprint: buildingContinuousFootprint('house', x, z, rotationY) });

// ---- 1. Donnees et geometrie.
{
  const plot = house.fieldPlot;
  check('plus de Ferme (ni definition, ni menu Construire) ; Maison : parcelle 4 x 2, 60 bois, rang N2, 2 Villageois, 3 s par unite, emprise 2 x 2 inchangee',
    BUILDINGS['farm'] === undefined && !listBuyableBuildingIds().includes('farm') && !!plot && plot.width === 4 && plot.depth === 2 && plot.resourceCost.wood === 60 && plot.minRankLevel === 1 && plot.maxWorkers === 2 && plot.secondsPerUnit === 3 && house.footprintTilesX === 2 && house.footprintTilesZ === 2);
  const a = buildingPlacementArea('house');
  const box = buildingPlacementBox('house', 10, 10, 0);
  check('zone de pose de la Maison : 4 x 4, centre une case derriere elle ; autres batiments : leur emprise', a.width === 4 && a.depth === 4 && a.offsetZ === -1 && near(box.x, 10) && near(box.z, 9) && box.halfW === 2 && box.halfD === 2
    && buildingPlacementArea('tavern').offsetZ === 0, { a, box });
  const f0 = fieldPlotBox('house', 0, 0, 0)!;
  const f90 = fieldPlotBox('house', 0, 0, Math.PI / 2)!;
  check('parcelle : derriere la Maison, bord contre bord (face +Z : centre en z - 2 ; face +X : centre en x - 2), 4 de large, 2 de profondeur ; aucune pour l Auberge',
    near(f0.x, 0) && near(f0.z, -2) && f0.halfW === 2 && f0.halfD === 1 && near(f90.x, -2) && near(f90.z, 0) && fieldPlotBox('tavern', 0, 0, 0) === null, { f0, f90 });
}

// ---- 2. Simulation : chantier, cultiver, source, orientation.
{
  const w = new World(3);
  const site = w.spawnBuilding(house, 'player', 4.5, 0.5, footprintAt(4.5, 0.5, 0) as any, undefined, undefined, undefined, { progress: 0, buildTime: 5 });
  w.step(DT);
  const onSite = w.cultivateField(site.id);
  site.construction = null;
  w.step(DT);
  const before = w.farmNodeOf(site.id);
  const first = w.cultivateField(site.id);
  const again = w.cultivateField(site.id);
  w.step(DT);
  const node = w.farmNodeOf(site.id);
  check('chantier : pas de champ ; Maison batie : rien avant « cultiver », puis une source « Champ de la Maison » sur la parcelle (centre 2 cases derriere), sans quantite ; une 2e fois : refuse',
    onSite === false && before === undefined && first === true && again === false && !!node && node.id === FARM_NODE_ID_BASE + site.id && node.resource === 'food' && node.name === 'Champ de la Maison'
    && near(node.x, 4.5) && near(node.z, -1.5) && node.block!.minX === 2.5 && node.block!.maxX === 6.5 && node.block!.minZ === -2.5 && node.block!.maxZ === -0.5 && !w.resourceNodeAmounts.has(node.id) && w.isFieldCultivated(site.id), node);
  const turned = w.spawnBuilding(house, 'player', 20.5, 0.5, footprintAt(20.5, 0.5, Math.PI / 2) as any);
  w.cultivateField(turned.id);
  w.step(DT);
  const tn = w.farmNodeOf(turned.id)!;
  check('Maison tournee vers +X : son champ est a l ouest (centre x - 2), 2 de large en x, 4 en z', !!tn && near(tn.x, 18.5) && near(tn.z, 0.5) && near(tn.block!.maxX - tn.block!.minX, 2) && near(tn.block!.maxZ - tn.block!.minZ, 4), tn);
  check('un autre batiment n a pas de champ (Auberge)', w.cultivateField(w.spawnBuilding(getBuilding('tavern'), 'player', -10.5, 0.5).id) === false);
}

// ---- 3. Recolte : 3 Villageois envoyes, 2 au plus au champ, nourriture deposee sans fin a l'Hotel de ville.
{
  const w = new World(5);
  const hall = w.spawnBuilding(getBuilding('townhall'), 'player', -3.5, 0.5);
  const h = w.spawnBuilding(house, 'player', 4.5, 3.5, footprintAt(4.5, 3.5, 0) as any);
  w.cultivateField(h.id);
  w.step(DT);
  const node = w.farmNodeOf(h.id)!;
  const vs = [0, 1, 2].map((k) => w.spawn('villageois', 'player', 0.5, -1.5 + k * 1.5));
  w.issueCommand({ kind: 'harvest', entityIds: vs.map((v) => v.id), nodeId: node.id } as any);
  let deposited = 0;
  let maxAtWork = 0;
  const seconds = 150;
  for (let i = 0; i < 30 * seconds; i++) {
    w.step(DT);
    for (const e of w.cargoEvents as any[]) if (e.type === 'cargoDeposit' && e.resource === 'food') deposited += e.amount;
    const atWork = vs.filter((v) => v.worker?.working === 'forage' && v.order.type === 'harvest' && (v.order as any).nodeId === node.id).length;
    maxAtWork = Math.max(maxAtWork, atWork);
  }
  check(`3 Villageois envoyes : ${maxAtWork} au plus recoltent le champ en meme temps (plafond 2)`, maxAtWork >= 1 && maxAtWork <= 2, { maxAtWork });
  check(`${seconds} s : ${deposited} nourriture deposee a l'Hotel de ville, au plus 2 x ${seconds} / 3 (rythme de 3 s), source toujours la, sans quantite`,
    deposited >= 30 && deposited <= Math.ceil((2 * seconds) / 3) && !!w.farmNodeOf(h.id) && !w.resourceNodeAmounts.has(node.id), { deposited, hall: hall.id });
  applyDamageToEntity(h, h.hp + 1000, 'physical');
  for (let i = 0; i < 5; i++) w.step(DT);
  check('Maison detruite : la source de son champ disparait', !h.alive && w.farmNodeOf(h.id) === undefined);
}

// ---- 4. Fiche : bouton « Cultiver le champ ».
{
  const run = (wood: number) => ({ gold: 0, resources: { food: 0, wood, stone: 0 } });
  const locked = houseFieldRowsAndAction('house', false, 0, run(100));
  const ok = houseFieldRowsAndAction('house', false, 1, run(100));
  const poor = houseFieldRowsAndAction('house', false, 1, run(10));
  const done = houseFieldRowsAndAction('house', true, 1, run(100));
  check('Maison N1 : « Champ : En friche », bouton « Cultiver le champ — 60 bois » grise, « Requiert la Maison au rang N2 »',
    locked.rows[0]?.value === 'En friche' && locked.actions[0]?.id === 'cultivateField' && locked.actions[0]?.label === 'Cultiver le champ — 60 bois' && locked.actions[0]?.enabled === false && locked.actions[0]?.hint === 'Requiert la Maison au rang N2', locked);
  check('Maison N2, 100 bois : bouton actif ; 10 bois : grise, manque en note', ok.actions[0]?.enabled === true && poor.actions[0]?.enabled === false && /bois/i.test(poor.actions[0]?.hint ?? ''), { ok: ok.actions, poor: poor.actions });
  check('champ cultive : « Cultivé — nourriture sans limite », 2 Villageois au plus, 1 nourriture / 3 s, plus de bouton ; Auberge : rien',
    done.rows.map((r: any) => r.value).join(' | ') === 'Cultivé — nourriture sans limite | 2 Villageois au plus | 1 nourriture / 3 s' && done.actions.length === 0 && houseFieldRowsAndAction('tavern', false, 9, run(999)).rows.length === 0, done.rows);
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
