// Tests cibles SANS NAVIGATEUR des couts a plusieurs ressources (2026-11-22, G64, demande d'Antoine) :
//  - grille provisoire : chaque unite recrutable demande de la nourriture (Villageois 50 ; Homme d'armes 80 + 30 or ;
//    Paladin 150 + 50 or...) ; temps de recrutement, population et stats de combat inchanges ; valeur `cost` (XP) inchangee ;
//  - interface et commande lisent la meme definition (unitRecruitCost) ;
//  - paiement de toutes les ressources en une operation, rien preleve si une ressource manque, aucun double debit
//    (ordres repetes, refuses), remboursement une seule fois a l'annulation ;
//  - recrutement reel d'un Villageois, d'un Homme d'armes et d'un Paladin (unite sortie de la file) ;
//  - ameliorations et technologie a nourriture (Caserne, Camp d'archerie, Sanctuaire, Ecurie Niv. 2 ; Entrainement des
//    hommes d'armes), les autres inchangees ; messages de manque (« Nourriture insuffisante (manque 20) ») ;
//  - nouvelle partie : stock remis a 200 nourriture.
// ATTENTES ADAPTEES le 2026-11-30 (decisions d'Antoine) : Villageois 40 nourriture (50 avant), Piquier 50 + 20 bois
// (60 avant) ; les rangs des batiments se paient au bareme (Caserne, Camp d'archerie, Sanctuaire, Ecurie N2 : 100 bois
// + 80 pierre, plus de nourriture ni d'or) et demandent la ville au niveau du rang.
// Usage : node --import ../ts-register.mjs nourriture-couts.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { DEFAULT_MAP } = await import(SRC + 'config/mapDef.ts');
const { getBuilding, BUILDINGS } = await import(SRC + 'data/buildings.ts');
const { getUnit } = await import(SRC + 'data/units.ts');
const { producibleUnits, unitProductionSeconds } = await import(SRC + 'data/production.ts');
const { unitPopulationCost } = await import(SRC + 'data/population.ts');
const { getTechnology } = await import(SRC + 'data/technologies.ts');
const { createNewRun } = await import(SRC + 'run/runState.ts');
const SC = await import(SRC + 'run/stockCost.ts');
const PO = await import(SRC + 'run/productionOrders.ts');
const { buildingUpgradeCost } = await import(SRC + 'run/buildingUpgrades.ts');
const { technologyCost } = await import(SRC + 'run/technologies.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1200) : ''}`); };
const J = (v: unknown) => JSON.stringify(v);

// ---- 1. Grille et donnees inchangees.
const GRID: Record<string, { food: number; wood: number; stone: number; gold: number; seconds: number; pop: number; value: number }> = {
  villageois: { food: 40, wood: 0, stone: 0, gold: 0, seconds: 8, pop: 1, value: 5 },
  fantassin: { food: 80, wood: 0, stone: 0, gold: 30, seconds: 8, pop: 1, value: 2 },
  piquier: { food: 50, wood: 20, stone: 0, gold: 0, seconds: 6, pop: 1, value: 1.5 },
  archer: { food: 60, wood: 40, stone: 0, gold: 0, seconds: 9, pop: 1, value: 3 },
  mage: { food: 100, wood: 0, stone: 0, gold: 60, seconds: 14, pop: 3, value: 10 },
  oracle: { food: 80, wood: 0, stone: 0, gold: 60, seconds: 14, pop: 2, value: 15 },
  vengeur: { food: 120, wood: 0, stone: 0, gold: 80, seconds: 16, pop: 3, value: 25 },
  cavalier: { food: 120, wood: 0, stone: 0, gold: 60, seconds: 12, pop: 2, value: 15 },
  hero: { food: 150, wood: 0, stone: 0, gold: 50, seconds: 20, pop: 2, value: 30 },
};
{
  const recruitable = new Set<string>(Object.values(BUILDINGS).flatMap((b: any) => (b.recruitmentUnlock?.unitIds ?? []) as string[]));
  const rows = [...recruitable].map((id) => ({ id, cost: SC.unitRecruitCost(id), seconds: unitProductionSeconds(id), pop: unitPopulationCost(id), value: getUnit(id).cost }));
  check('grille : toutes les unites recrutables (9) ont un cout de recrutement, et chacune demande de la nourriture', recruitable.size === 9 && rows.every((r) => r.cost.food > 0), rows.map((r) => [r.id, r.cost.food]));
  const diff = rows.filter((r) => { const g = GRID[r.id]; return !g || g.food !== r.cost.food || g.wood !== r.cost.wood || g.stone !== r.cost.stone || g.gold !== r.cost.gold || g.seconds !== r.seconds || g.pop !== r.pop || g.value !== r.value; });
  check('grille provisoire : Villageois 40 ; Homme d armes 80 + 30 or ; Piquier 50 + 20 bois ; Archer 60 + 40 bois ; Mage 100 + 60 or ; Oracle 80 + 60 or ; Vengeur 120 + 80 or ; Cavalier 120 + 60 or ; Paladin 150 + 50 or ; temps de recrutement, population et valeur (XP de la ville) inchanges', diff.length === 0, diff);
  check('donnees : statistiques de combat de la grille G65, la nourriture ne les touche pas (Homme d armes 120 PV / 8 degats, Paladin 720 / 20, Villageois 60 / 0)',
    getUnit('fantassin').stats.maxHp === 1200 && getUnit('fantassin').stats.damage === 80 && getUnit('hero').stats.maxHp === 7200 && getUnit('hero').stats.damage === 200 && getUnit('villageois').stats.maxHp === 600 && getUnit('villageois').stats.damage === 0);
  check('donnees : unites jamais recrutees par le joueur sans cout de recrutement (Sentinelle, unites neutres)', getUnit('sentinel').recruitCost === undefined && getUnit('maraudeur').recruitCost === undefined && getUnit('razzieur').recruitCost === undefined);
}

// ---- 2. Messages et formats.
{
  const run = createNewRun();
  run.gold = 10;
  const fantassin = SC.unitRecruitCost('fantassin');
  run.resources.food = 60;
  const both = SC.formatMissingFor(run, fantassin);
  run.gold = 40;
  const foodOnly = SC.formatMissingFor(run, fantassin);
  run.resources.food = 100;
  run.gold = 5;
  const goldOnly = SC.formatMissingFor(run, fantassin);
  check('messages : « Nourriture insuffisante (manque 20 nourriture) », « Or insuffisant (manque 25 or) », « Nourriture et or insuffisants (...) » ; jamais « Or insuffisant » quand seule la nourriture manque',
    foodOnly === 'Nourriture insuffisante (manque 20 nourriture)' && goldOnly === 'Or insuffisant (manque 25 or)' && both === 'Nourriture et or insuffisants (manque 20 nourriture, 20 or)', { foodOnly, goldOnly, both });
  check('formats : « 80 nourriture, 30 or », « 60 nourriture, 40 bois », « 40 nourriture » (ordre nourriture, bois, pierre, or)',
    SC.formatCost(fantassin) === '80 nourriture, 30 or' && SC.formatCost(SC.unitRecruitCost('archer')) === '60 nourriture, 40 bois' && SC.formatCost(SC.unitRecruitCost('villageois')) === '40 nourriture');
}

// ---- 3. Paiements reels par la file de production.
function setup() {
  const w = new World(3);
  w.setMap(DEFAULT_MAP);
  const at = (id: string, x: number, z: number) => { const d = getBuilding(id); return w.spawnBuilding(d, 'player', x, z, { kind: 'building', x, z, tilesX: d.footprintTilesX, tilesZ: d.footprintTilesZ }); };
  const townhall = at('townhall', 0, -6);
  const barracks = at('barracks', -5.5, 2.5);
  const tavern = at('tavern', 5, 2);
  const archery = at('archery', 5.5, 7.5);
  for (let i = 0; i < 3; i++) at('house', -6 + i * 3, 9);
  const run = createNewRun();
  const ledger = new Map();
  return { w, run, ledger, townhall, barracks, tavern, archery };
}
const snap = (run: any) => ({ food: run.resources.food, wood: run.resources.wood, stone: run.resources.stone, gold: run.gold });
{
  const { w, run, ledger, townhall, barracks, tavern } = setup();
  check('depart de partie : 200 nourriture, 0 bois, 0 pierre, 20 or', J(snap(run)) === J({ food: 200, wood: 0, stone: 0, gold: 20 }), snap(run));
  // Villageois : nourriture seule.
  const v1 = PO.queueUnitOrder(run, w, ledger, townhall, 0, 'villageois');
  check('Villageois commande a l Hotel de ville : 40 nourriture debitees, rien d autre (200 -> 160, or 20)', v1 !== null && J(snap(run)) === J({ food: 160, wood: 0, stone: 0, gold: 20 }), snap(run));
  // Homme d'armes : Caserne Niv. 2, 80 nourriture + 30 or ; refuse a 20 or : rien preleve.
  const refused = PO.queueUnitOrder(run, w, ledger, barracks, 1, 'fantassin');
  check('Homme d armes a 20 or (30 requis) : refuse, AUCUN prelevement (ni nourriture ni or), rien en file', refused === null && J(snap(run)) === J({ food: 160, wood: 0, stone: 0, gold: 20 }) && barracks.productionOrders.length === 0, snap(run));
  run.gold = 35;
  const f1 = PO.queueUnitOrder(run, w, ledger, barracks, 1, 'fantassin');
  check('Homme d armes a 35 or : accepte, nourriture ET or payes en une operation (160 -> 80 nourriture, 35 -> 5 or)', f1 !== null && J(snap(run)) === J({ food: 80, wood: 0, stone: 0, gold: 5 }), snap(run));
  // Ordres repetes : aucun double debit, jamais negatif.
  const before = snap(run);
  const again = [PO.queueUnitOrder(run, w, ledger, barracks, 1, 'fantassin'), PO.queueUnitOrder(run, w, ledger, barracks, 1, 'fantassin')];
  check('ordres repetes sans les moyens (80 nourriture, 5 or) : tous refuses, stock intact, jamais negatif', again.every((x) => x === null) && J(snap(run)) === J(before), { again, s: snap(run) });
  // Stock ramene a 70 nourriture (2026-11-30) : avec un Villageois a 40, un seul des deux tient.
  run.resources.food = 70;
  const v2 = PO.queueUnitOrder(run, w, ledger, townhall, 0, 'villageois');
  const v3 = PO.queueUnitOrder(run, w, ledger, townhall, 0, 'villageois');
  check('deux Villageois de plus a 70 nourriture : le premier accepte (30 restants), le second refuse (rien preleve)', v2 !== null && v3 === null && run.resources.food === 30, snap(run));
  // Annulation : remboursement une seule fois.
  const okCancel = PO.cancelOrder(run, w, ledger, barracks.id, f1!);
  const twice = PO.cancelOrder(run, w, ledger, barracks.id, f1!);
  check('annulation de l Homme d armes : 80 nourriture et 30 or rendus UNE fois (la seconde annulation ne rend rien)', okCancel && !twice && J(snap(run)) === J({ food: 110, wood: 0, stone: 0, gold: 35 }), snap(run));
  // Paladin : 150 nourriture + 50 or.
  run.resources.food = 140;
  run.gold = 60;
  const p0 = PO.queueUnitOrder(run, w, ledger, tavern, 0, 'hero');
  run.resources.food = 150;
  const p1 = PO.queueUnitOrder(run, w, ledger, tavern, 0, 'hero');
  check('Paladin a l Auberge : refuse a 140 nourriture (rien preleve), accepte a 150 : 150 nourriture et 50 or debites (30 or seuls avant G64)', p0 === null && p1 !== null && J(snap(run)) === J({ food: 0, wood: 0, stone: 0, gold: 10 }), snap(run));
  // Recrutement reel : les unites sortent de la file (Villageois x2, Paladin).
  const spawned: string[] = [];
  for (let i = 0; i < 30 * 30; i++) { w.step(DT); for (const e of w.productionSpawnEvents) spawned.push(e.unitId); }
  check('recrutement reel : deux Villageois (Hotel de ville) et un Paladin (Auberge) sortent de leur file ; stock inchange apres la sortie (paye a la commande seulement)',
    spawned.filter((u) => u === 'villageois').length === 2 && spawned.includes('hero') && J(snap(run)) === J({ food: 0, wood: 0, stone: 0, gold: 10 }), { spawned, s: snap(run) });
  // Homme d'armes recrute jusqu'au bout.
  run.resources.food = 80;
  run.gold = 30;
  const f2 = PO.queueUnitOrder(run, w, ledger, barracks, 1, 'fantassin');
  let out = false;
  for (let i = 0; i < 30 * 12 && !out; i++) { w.step(DT); out = w.productionSpawnEvents.some((e: any) => e.unitId === 'fantassin'); }
  check('recrutement reel d un Homme d armes : 80 nourriture et 30 or payes a la commande, unite sortie de la Caserne', f2 !== null && out && run.resources.food === 0 && run.gold === 0, { out, s: snap(run) });
}
{
  // Population pleine : la file attend (regle inchangee), rien n'est rembourse ni debite deux fois.
  const w = new World(3);
  w.setMap(DEFAULT_MAP);
  const d = getBuilding('townhall');
  const th = w.spawnBuilding(d, 'player', 0, -6, { kind: 'building', x: 0, z: -6, tilesX: d.footprintTilesX, tilesZ: d.footprintTilesZ });
  for (let i = 0; i < 5; i++) w.spawn('villageois', 'player', -3 + i, 3);
  const run = createNewRun();
  const ledger = new Map();
  const id = PO.queueUnitOrder(run, w, ledger, th, 0, 'villageois');
  for (let i = 0; i < 30 * 12; i++) w.step(DT);
  check('population pleine (5 / 5) : Villageois paye une fois (160 restants), recrutement EN PAUSE (2026-11-30 : compte a rebours arrete, ordre toujours en file, rien de termine), aucun remboursement', id !== null && run.resources.food === 160 && th.productionPausedForPopulation === true && th.productionOrders.length === 1 && th.productionQueue.length === 0, { food: run.resources.food, waiting: th.productionWaitingForPopulation, queue: th.productionQueue.length });
}

// ---- 4. Ameliorations et technologie.
{
  const producers = ['barracks', 'archery', 'shrine', 'stables'].map((id) => [id, buildingUpgradeCost(id, 0)] as const);
  const tower = buildingUpgradeCost('tower', 0);
  // ATTENTE ADAPTEE le 2026-12-05 (premiers rangs a moitie prix, decision d'Antoine) : N2 50 + 40 (100 + 80 avant).
  check('ameliorations des producteurs au bareme (2026-11-30) : Caserne, Camp d archerie, Sanctuaire, Ecurie N2 = 50 bois + 40 pierre (moitie prix, 05/12), ni nourriture ni or ; Tour N2 = 50 pierre + 40 or (rangs de la Tour) ; Mine retiree du jeu',
    producers.every(([, c]) => c.wood === 50 && c.stone === 40 && c.food === 0 && c.gold === 0) && tower.stone === 50 && tower.gold === 40 && tower.food === 0 && tower.wood === 0, { producers, tower });
  check('technologies : Entrainement des hommes d armes 40 nourriture + 10 bois + 5 pierre + 7 or ; Armes et Armures forgees sans nourriture (inchangees)',
    J(technologyCost('barracks_training')) === J({ food: 40, wood: 10, stone: 5, gold: 7 }) && technologyCost('forge_weapons').food === 0 && technologyCost('forge_armor').food === 0 && getTechnology('forge_weapons').goldCost === 20);
  const { w, run, ledger, barracks } = setup();
  // Niveau de ville requis (2026-11-30) : N2 demande la ville au niveau 2, refus sans rien prelever avant.
  run.gold = 100; run.resources.food = 50; run.resources.wood = 100; run.resources.stone = 80;
  const townRefused = PO.queueBuildingUpgradeOrder(run, w, ledger, barracks, 0);
  const townSnap = snap(run);
  w.addTownXp(50);
  // ATTENTE ADAPTEE le 2026-12-05 (premiers rangs a moitie prix, decision d'Antoine) : N2 50 + 40 (100 + 80 avant). Refus a 49 bois, achat a 50.
  run.resources.wood = 49;
  const refused = PO.queueBuildingUpgradeOrder(run, w, ledger, barracks, 0);
  const hint = SC.formatMissingFor(run, buildingUpgradeCost('barracks', 0));
  run.resources.wood = 50;
  const ok = PO.queueBuildingUpgradeOrder(run, w, ledger, barracks, 0);
  const paid = snap(run);
  const back = PO.cancelOrder(run, w, ledger, barracks.id, ok!);
  check('Caserne Niv. 2 : refusee a la ville niveau 1 (rien preleve) ; ville niveau 2 : refusee a 49 bois (« Bois insuffisant (manque 1 bois) »), acceptee a 50 bois + 40 pierre (or et nourriture intacts), rendue a l annulation',
    townRefused === null && J(townSnap) === J({ food: 50, wood: 100, stone: 80, gold: 100 }) && w.town.level === 2 && refused === null && hint === 'Bois insuffisant (manque 1 bois)' && ok !== null && J(paid) === J({ food: 50, wood: 0, stone: 40, gold: 100 }) && back && J(snap(run)) === J({ food: 50, wood: 50, stone: 80, gold: 100 }), { townSnap, hint, paid, after: snap(run) });
  run.resources.wood = 10; run.resources.stone = 5; run.gold = 7; run.resources.food = 39;
  const t0 = PO.queueTechnologyOrder(run, w, ledger, barracks, 1, 'barracks_training');
  run.resources.food = 40;
  const t1 = PO.queueTechnologyOrder(run, w, ledger, barracks, 1, 'barracks_training');
  check('technologie de la Caserne : refusee a 39 nourriture, acceptee a 40 : nourriture, bois, pierre et or payes ensemble', t0 === null && t1 !== null && J(snap(run)) === J({ food: 0, wood: 0, stone: 0, gold: 0 }), snap(run));
}

// ---- 5. payCost : tout ou rien.
{
  const run = createNewRun();
  const cost = SC.stockCost({ food: 10, wood: 5, gold: 1 });
  const s0 = snap(run);
  const refused = SC.payCost(run, cost);
  check('payCost : bois manquant -> rien preleve (ni nourriture, ni or)', !refused && J(snap(run)) === J(s0));
  run.resources.wood = 5;
  const ok = SC.payCost(run, cost);
  SC.refundCost(run, cost);
  check('payCost puis refundCost : tout paye d un coup, puis rendu exactement', ok && J(snap(run)) === J({ ...s0, wood: 5 }), snap(run));
}

console.log(failures ? `\n${failures} ECHEC(S)` : '\nTout OK');
process.exit(failures ? 1 : 0);
