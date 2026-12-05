// Tests cibles SANS NAVIGATEUR du rang de l'Hotel de ville qui suit le NIVEAU DE LA VILLE (2026-12-04, decision
// d'Antoine : « le niveau de ville fait augmenter naturellement notre hotel de ville », plus de bouton d'amelioration ;
// l'Hotel de ville est la seule exception, les autres batiments gardent le leur) :
//  - donnees : seul l'Hotel de ville est marque rankFollowsTownLevel (portee 'run', plafond N10) ;
//  - ville au niveau 1 : Hotel de ville N1, rien ne change ; niveau 3 : N3 aussitot, gratuit (stock intact), PV max
//    et PV actuels du rang, recolte des Villageois du rang ;
//  - jamais en baisse ; plafond N10 au-dela du niveau 10 de la ville ;
//  - commande d'amelioration refusee (rien en file, rien debite) ; fiche sans bouton « Améliorer », avec le rang
//    suivant et « Automatique : au niveau N de la ville » ; la Caserne garde son bouton.
// Usage : node --import ../ts-register.mjs hdv-niveau-ville.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { DEFAULT_MAP } = await import(SRC + 'config/mapDef.ts');
const { getBuilding, BUILDINGS } = await import(SRC + 'data/buildings.ts');
const { createNewRun } = await import(SRC + 'run/runState.ts');
const { DEFAULT_META_PROGRESS } = await import(SRC + 'run/metaProgress.ts');
const { runUpgradeLevel } = await import(SRC + 'run/runUpgrades.ts');
const { effectiveBuildingMaxHp } = await import(SRC + 'run/buildingUpgradeEffects.ts');
const { workerHarvestSpeedFactor } = await import(SRC + 'run/rankEffects.ts');
const { buildingUpgradeRowsAndAction } = await import(SRC + 'run/entityInfo.ts');
const PO = await import(SRC + 'run/productionOrders.ts');
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1200) : ''}`); };
const J = (v: unknown) => JSON.stringify(v);
const noTalents = () => ({ ...DEFAULT_META_PROGRESS, unlockedTalents: [], claimedWaveRewards: [] });

// ---- 1. Donnees.
{
  const marked = Object.values(BUILDINGS).filter((b: any) => b.rankFollowsTownLevel).map((b: any) => b.id);
  const d = getBuilding('townhall');
  check('donnees : seul l Hotel de ville suit le niveau de la ville (portee run, plafond N10)', J(marked) === '["townhall"]' && d.upgradeScope === 'run' && d.maxUpgradeLevel === 9, marked);
}

// ---- 2. Rang qui suit la ville, effets, plafond.
{
  const w = new World(5);
  w.setMap(DEFAULT_MAP);
  const run = createNewRun();
  run.gold = 5000; run.resources.stone = 5000; run.resources.wood = 5000; run.resources.food = 5000;
  const progress = { talents: noTalents(), upgrades: run.upgrades };
  const ledger = new Map();
  const at = (id: string, x: number, z: number) => { const d = getBuilding(id); return w.spawnBuilding(d, 'player', x, z, { kind: 'building', x, z, tilesX: d.footprintTilesX, tilesZ: d.footprintTilesZ }); };
  const hall = at('townhall', 0, -6);
  const barracks = at('barracks', -5.5, 2.5);
  const stock = () => J({ gold: run.gold, ...run.resources });
  const stock0 = stock();
  const hp0 = hall.hp;

  const c1 = PO.syncTownLevelRanks(run, progress, w);
  check('ville au niveau 1 : Hotel de ville N1, rien ne change', w.town.level === 1 && c1.length === 0 && runUpgradeLevel(run.upgrades, 'townhall') === 0 && hall.stats.maxHp === effectiveBuildingMaxHp('townhall', 0), { c1, maxHp: hall.stats.maxHp });

  const refused = PO.queueBuildingUpgradeOrder(run, w, ledger, hall, 0);
  check('commande d amelioration de l Hotel de ville refusee : rien en file, rien debite', refused === null && hall.productionOrders.length === 0 && stock() === stock0, { refused, orders: hall.productionOrders.length });

  hall.hp = hp0 - 1000;
  while (w.town.level < 3) w.addTownXp(5);
  const c3 = PO.syncTownLevelRanks(run, progress, w);
  check('ville au niveau 3 : Hotel de ville N3 aussitot, gratuit ; PV max du rang N3 et PV actuels du meme ecart ; recolte des Villageois +20 %',
    w.town.level === 3 && J(c3) === '[{"buildingId":"townhall","level":2}]' && runUpgradeLevel(run.upgrades, 'townhall') === 2 && stock() === stock0
      && hall.stats.maxHp === effectiveBuildingMaxHp('townhall', 2) && hall.hp === hp0 - 1000 + (effectiveBuildingMaxHp('townhall', 2) - effectiveBuildingMaxHp('townhall', 0))
      && Math.abs(workerHarvestSpeedFactor(run.upgrades) - 1.2) < 1e-9,
    { c3, maxHp: hall.stats.maxHp, hp: hall.hp, hp0, harvest: workerHarvestSpeedFactor(run.upgrades) });

  const again = PO.syncTownLevelRanks(run, progress, w);
  run.upgrades.townhall = 5;
  const lower = PO.syncTownLevelRanks(run, progress, w);
  check('jamais en baisse : un rang deja au-dessus du niveau de la ville reste ; aucun changement sans montee de niveau', again.length === 0 && lower.length === 0 && run.upgrades.townhall === 5, { again, lower, rank: run.upgrades.townhall });
  run.upgrades.townhall = 2;

  // ATTENTE ADAPTEE le 2026-12-05 (decision d'Antoine) : la ville s'arrete au niveau 10 (HERO_MAX_LEVEL) ; avant,
  // elle montait au niveau 14 ici, l'Hotel de ville restant N10.
  while (w.town.level < 10) w.addTownXp(50);
  w.addTownXp(100_000);
  const c14 = PO.syncTownLevelRanks(run, progress, w);
  check('plafond : ville au niveau 10 meme avec 100 000 XP de plus, Hotel de ville N10', w.town.level === 10 && J(c14) === '[{"buildingId":"townhall","level":9}]' && runUpgradeLevel(run.upgrades, 'townhall') === 9, { town: w.town.level, c14 });

  // ---- 3. Fiche.
  const hallMid = buildingUpgradeRowsAndAction('townhall', 2, run, { upgradePending: false, queueFull: false, townLevel: 3 });
  const hallMax = buildingUpgradeRowsAndAction('townhall', 9, run, { upgradePending: false, queueFull: false, townLevel: 14 });
  const barr = buildingUpgradeRowsAndAction('barracks', 0, run, { upgradePending: false, queueFull: false, townLevel: 3 });
  check('fiche de l Hotel de ville : aucun bouton ; rang suivant N4 et « Automatique : au niveau 4 de la ville » ; au N10 « Niveau maximum »',
    hallMid.actions.length === 0 && hallMid.rows[0]?.label === 'Niv. 4' && hallMid.rows[1]?.value === 'Automatique : au niveau 4 de la ville' && hallMax.actions.length === 0 && hallMax.rows[0]?.value === 'Niveau maximum', { hallMid, hallMax });
  check('les autres batiments gardent leur bouton (Caserne : « Améliorer Niv. 2 »)', barr.actions.length === 1 && barr.actions[0]?.id === 'upgradeBuilding' && /^Améliorer Niv\. 2/.test(barr.actions[0]?.label ?? '') && barracks.alive, barr.actions);
}

// ---- 4. Annonce de la montee de niveau (2026-12-04, banniere du centre de l'ecran, run/townLevelNews.ts).
{
  const { townLevelUpNews } = await import(SRC + 'run/townLevelNews.ts');
  const n2 = townLevelUpNews(2, 0), n3 = townLevelUpNews(3, 1), n10 = townLevelUpNews(10, 2), n11 = townLevelUpNews(11, 0), n12 = townLevelUpNews(12, 1);
  check('annonce : rang de l Hotel de ville et ses effets, ameliorations N du niveau, Heros ; rien au-dela du N10 hors Heros',
    J(n2) === J(['Hôtel de ville N2 : PV +15 %, récolte +10 %, recrutement +10 %', 'Améliorations N2 disponibles pour tes bâtiments'])
      && n3.length === 3 && n3[2] === 'Ton Héros passe au niveau 3' && n10[2] === 'Tes Héros passent au niveau 10' && n10[0]!.startsWith('Hôtel de ville N10')
      && n11.length === 0 && J(n12) === J(['Ton Héros passe au niveau 12']), { n2, n3, n10, n11, n12 });
}

console.log(failures === 0 ? '\nTous les controles passent.' : `\n${failures} controle(s) en echec.`);
process.exit(failures === 0 ? 0 : 1);
