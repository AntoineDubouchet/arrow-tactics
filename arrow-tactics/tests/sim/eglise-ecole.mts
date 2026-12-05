// Tests cibles SANS NAVIGATEUR de l'Eglise des Veilleurs et de l'Ecole de magie (2026-12-04, modeles valides par
// Antoine, dix niveaux chacun, 2 x 2) :
//  - modeles : fichiers lisibles par le parseur du jeu, type de batiment (church, shrine), dix niveaux definis, emprise
//    egale a celle du batiment du jeu, ancre d'entree ; listes `modeles` et `jeu` de index.json ;
//  - Eglise : rangs N1 a N10 (decision d'Antoine, meme jour) au bareme bois + pierre, modele qui suit le rang, +15 % de
//    PV par rang seulement ; vraie commande : refusee tant que la ville n'a pas le niveau 2, puis payee (100 bois +
//    80 pierre), terminee en 20 s, rang N2 et PV x 1,15 pour TOUTES les Eglises ; Oracle et Vengeur inchanges ;
//  - Ecole de magie (le Sanctuaire renomme) : memes effets et meme amelioration plafonnee au N2 (Mages +70 PV, +14 de
//    Boule de feu), modele qui suit le rang ; identifiant `shrine` inchange.
// Usage : node --import ../ts-register.mjs eglise-ecole.mts (ou npm run test:sim)
import { readFileSync } from 'node:fs';
const SRC = new URL('../../src/', import.meta.url).href;
const PUB = new URL('../../public/batiments/', import.meta.url);
const { World } = await import(SRC + 'sim/world.ts');
const { DEFAULT_MAP } = await import(SRC + 'config/mapDef.ts');
const { getBuilding, buildingUpgradeScope } = await import(SRC + 'data/buildings.ts');
const { parseBuildingModel, definedLevels } = await import(SRC + 'data/buildingModels.ts');
const { producibleUnits, BUILDING_UPGRADE_SECONDS } = await import(SRC + 'data/production.ts');
const { createNewRun } = await import(SRC + 'run/runState.ts');
const { DEFAULT_META_PROGRESS } = await import(SRC + 'run/metaProgress.ts');
const { runUpgradeLevel } = await import(SRC + 'run/runUpgrades.ts');
const { isUpgradableBuilding, buildingUpgradeCost, isBuildingAtMaxLevel } = await import(SRC + 'run/buildingUpgrades.ts');
const { effectiveBuildingMaxHp } = await import(SRC + 'run/buildingUpgradeEffects.ts');
const PO = await import(SRC + 'run/productionOrders.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1200) : ''}`); };
const J = (v: unknown) => JSON.stringify(v);

// ---- 1. Modeles.
{
  const index = JSON.parse(readFileSync(new URL('index.json', PUB), 'utf8'));
  for (const [file, type, pieces] of [['eglise', 'church', 2134], ['ecole-de-magie', 'shrine', 1232]] as const) {
    const m = parseBuildingModel(JSON.parse(readFileSync(new URL(`${file}.json`, PUB), 'utf8')));
    const d = getBuilding(type);
    check(`modele ${file} : type ${type}, ${pieces} pieces, niveaux 1 a 10, emprise ${d.footprintTilesX} x ${d.footprintTilesZ} du batiment, ancre d entree ; liste dans modeles et jeu`,
      m.id === file && m.batiment === type && m.pieces.length === pieces && J(definedLevels(m)) === J([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
        && m.emprise.largeur === d.footprintTilesX && m.emprise.profondeur === d.footprintTilesZ && m.ancres.entree !== undefined
        && index.modeles.includes(file) && index.jeu.includes(file),
      { id: m.id, batiment: m.batiment, pieces: m.pieces.length, niveaux: definedLevels(m), emprise: m.emprise, entree: m.ancres.entree });
  }
}

// ---- 2. Donnees.
{
  const c = getBuilding('church') as any;
  const n2 = buildingUpgradeCost('church', 0), n10 = buildingUpgradeCost('church', 8);
  // ATTENTE ADAPTEE le 2026-12-05 (premiers rangs a moitie prix, decision d'Antoine) : N2 50 + 40 (100 + 80 avant).
  check('Eglise : rangs N1 a N10 de portee run, modele qui suit le rang, bareme bois + pierre (N2 50 bois + 40 pierre depuis le 05/12, N10 1060 + 400), ni or ni nourriture ; PV N10 = x 2,35 ; Oracle et Vengeur',
    isUpgradableBuilding('church') && buildingUpgradeScope('church') === 'run' && c.maxUpgradeLevel === 9 && c.modelLevelFollowsRank === true
      && isBuildingAtMaxLevel('church', 9) && !isBuildingAtMaxLevel('church', 8)
      && n2.wood === 50 && n2.stone === 40 && !n2.gold && !n2.food && n10.wood === 1060 && n10.stone === 400
      && Math.abs(effectiveBuildingMaxHp('church', 9) - c.maxHp * 2.35) <= 1 && J(producibleUnits('church', 0)) === '["oracle","vengeur"]',
    { n2, n10, hp: [c.maxHp, effectiveBuildingMaxHp('church', 9)] });
  const s = getBuilding('shrine') as any;
  // ATTENTE ADAPTEE le 2026-12-05 (decision d'Antoine, production passive) : rangs jusqu'au N10 (N2 au plus avant), bonus
  // des Mages plafonne au N2 (rosterBonusMaxLevel 1).
  check('Ecole de magie : nom affiche, identifiant shrine, memes effets (Mages +70 PV, +14, au N2 seulement), rangs jusqu au N10, modele qui suit le rang',
    s.id === 'shrine' && s.displayName === 'École de magie' && s.maxUpgradeLevel === 9 && s.rosterBonusMaxLevel === 1 && s.modelLevelFollowsRank === true
      && J(s.rosterBonusPerLevel) === '{"mage":{"hp":70,"attack":14}}' && J(producibleUnits('shrine', 0)) === '["mage"]' && s.description === 'Produit le Mage',
    { displayName: s.displayName, max: s.maxUpgradeLevel, roster: s.rosterBonusPerLevel });
}

// ---- 3. Vraie commande du rang N2 de l'Eglise.
{
  const w = new World(5);
  w.setMap(DEFAULT_MAP);
  const run = createNewRun();
  run.gold = 0; run.resources.wood = 150; run.resources.stone = 100; run.resources.food = 0;
  const progress = { talents: { ...DEFAULT_META_PROGRESS, unlockedTalents: [], claimedWaveRewards: [] }, upgrades: run.upgrades };
  const ledger = new Map();
  const owned = new Map<number, any>();
  const at = (id: string, x: number, z: number) => { const d = getBuilding(id); const e = w.spawnBuilding(d, 'player', x, z, { kind: 'building', x, z, tilesX: d.footprintTilesX, tilesZ: d.footprintTilesZ }); owned.set(e.id, { buildingId: id, x, z, hp: e.hp }); return e; };
  const a = at('church', -4, 3), b = at('church', 4, 3);
  const completed: any[] = [];
  const runFor = (seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += DT) { w.step(DT); completed.push(...PO.completeOrders(run, progress, w, ledger, w.productionUpgradeEvents, (id: number) => owned.get(id))); } };
  const refused = PO.queueBuildingUpgradeOrder(run, w, ledger, a, 0);
  check('commande refusee tant que la ville n a pas le niveau 2 (rien en file, rien debite)', refused === null && a.productionOrders.length === 0 && run.resources.wood === 150 && run.resources.stone === 100, { refused, town: w.town.level });
  while (w.town.level < 2) w.addTownXp(5);
  const order = PO.queueBuildingUpgradeOrder(run, w, ledger, a, 0);
  check('ville au niveau 2 : commande acceptee, 50 bois + 40 pierre payes (moitie prix, 05/12)', order !== null && run.resources.wood === 100 && run.resources.stone === 60, { order, stock: run.resources });
  runFor(BUILDING_UPGRADE_SECONDS - 0.5);
  const before = runUpgradeLevel(run.upgrades, 'church');
  runFor(1);
  const hpN2 = effectiveBuildingMaxHp('church', 1);
  check(`terminee en ${BUILDING_UPGRADE_SECONDS} s : rang N2 du type, PV max x 1,15 sur les DEUX Eglises`,
    before === 0 && runUpgradeLevel(run.upgrades, 'church') === 1 && Math.abs(hpN2 - getBuilding('church').maxHp * 1.15) <= 1
      && a.stats.maxHp === hpN2 && b.stats.maxHp === hpN2 && completed.some((c) => c.kind === 'buildingUpgrade' && c.buildingId === 'church' && c.level === 1),
    { before, rank: runUpgradeLevel(run.upgrades, 'church'), a: a.stats.maxHp, b: b.stats.maxHp, hpN2, completed });
}

console.log(failures === 0 ? '\nTous les controles passent.' : `\n${failures} controle(s) en echec.`);
process.exit(failures === 0 ? 0 : 1);
