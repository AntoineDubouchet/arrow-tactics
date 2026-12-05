// Tests cibles SANS NAVIGATEUR des rangs de la Baliste (2026-11-30, decisions d'Antoine, valeurs PROVISOIRES) : rang de
// la run N1 a N10, bareme des rangs en pierre + or, rang N = ville au niveau N, +10 % de degats du carreau et +15 % de
// PV par rang, cadence inchangee par le rang, modele qui suit le rang ; commandes par la file de la Baliste
// (run/productionOrders.ts, comme main.ts) jusqu'au plafond ; fiche (bouton, ligne du rang suivant, note).
// Usage : node tests/run-sim.mjs baliste-rangs (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { DEFAULT_MAP } = await import(SRC + 'config/mapDef.ts');
const { getBuilding } = await import(SRC + 'data/buildings.ts');
const { BUILDING_UPGRADE_SECONDS } = await import(SRC + 'data/production.ts');
const { BALLISTA_UPGRADE } = await import(SRC + 'data/ballistaUpgrade.ts');
const C = await import(SRC + 'config/constants.ts');
const { createNewRun } = await import(SRC + 'run/runState.ts');
const { DEFAULT_META_PROGRESS } = await import(SRC + 'run/metaProgress.ts');
const { runUpgradeLevel, canBallistaLevelUp } = await import(SRC + 'run/runUpgrades.ts');
const { ballistaUpgradeCost, effectiveBallistaMaxHp } = await import(SRC + 'run/ballistaUpgradeEffects.ts');
const { effectivePlayerArrowDamage, effectivePlayerArrowCooldown } = await import(SRC + 'run/ballistaStats.ts');
const { battleBallistaInfo } = await import(SRC + 'run/entityInfo.ts');
const PO = await import(SRC + 'run/productionOrders.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
const noTalents = () => ({ ...DEFAULT_META_PROGRESS, unlockedTalents: [], claimedWaveRewards: [] });
const progressAt = (level: number) => ({ talents: noTalents(), upgrades: level > 0 ? { ballista: level } : {} });

// ---- 1. Donnees, prix, PV, degats, cadence.
{
  const b = getBuilding('ballista');
  check('Baliste : N1 a N10 (niveau interne max 9), +10 % de degats et +15 % de PV par rang, modele qui suit le rang, 600 PV de base',
    BALLISTA_UPGRADE.maxLevel === 9 && BALLISTA_UPGRADE.damagePercentPerLevel === 10 && BALLISTA_UPGRADE.hpPercentPerLevel === 15 && b.modelLevelFollowsRank === true && b.maxHp === 6000);
  const costs = [0, 1, 8].map((l) => ballistaUpgradeCost(l));
  // ATTENTE ADAPTEE le 2026-12-05 (premiers rangs a moitie prix, decision d'Antoine) : N2 50 + 40 et N3 110 + 60 (100 + 80 et
  // 220 + 120 avant), N4 et au-dela inchanges.
  check('prix : pierre + or, N2 50 + 40, N3 110 + 60 (moitie prix, 05/12), N10 1 060 + 400 ; ni bois ni nourriture',
    costs[0]!.stone === 50 && costs[0]!.gold === 40 && costs[1]!.stone === 110 && costs[1]!.gold === 60 && costs[2]!.stone === 1060 && costs[2]!.gold === 400 && costs.every((c: any) => c.wood === 0 && c.food === 0), costs);
  check('PV : 600 au N1, 690 au N2, 1 410 au N10', effectiveBallistaMaxHp({}) === 6000 && effectiveBallistaMaxHp({ ballista: 1 }) === 6900 && effectiveBallistaMaxHp({ ballista: 9 }) === 14100,
    [0, 1, 9].map((l) => effectiveBallistaMaxHp(l ? { ballista: l } : {})));
  const dmg = [0, 1, 9].map((l) => effectivePlayerArrowDamage(progressAt(l)));
  // ATTENTE ADAPTEE le 2026-12-01 (tir brutal, decision d'Antoine) : 60 de base (24 avant).
  check('degats du carreau : 60 au N1, 66 au N2, 114 au N10 (+10 % de la base par rang)', dmg[0] === C.PLAYER_ARROW_DAMAGE && dmg[0] === 600 && dmg[1] === 660 && dmg[2] === 1140, dmg);
  check('cadence inchangee par le rang (plus de +20 % par niveau) : meme recharge au N1 et au N10',
    effectivePlayerArrowCooldown(progressAt(0)) === C.PLAYER_ARROW_COOLDOWN && effectivePlayerArrowCooldown(progressAt(9)) === C.PLAYER_ARROW_COOLDOWN);
}

// ---- 2. Commandes par la file de la Baliste : ville requise, echelle complete, plafond.
{
  const w = new World(7);
  w.setMap(DEFAULT_MAP);
  const run = createNewRun();
  run.gold = 3000; run.resources.stone = 6000; run.resources.wood = 0; run.resources.food = 0;
  const progress = { talents: noTalents(), upgrades: run.upgrades };
  const ledger = new Map();
  const ballista = w.spawnBuilding(getBuilding('ballista'), 'player', 0.5, 0.5, { kind: 'building', x: 0.5, z: 0.5, tilesX: 1, tilesZ: 1 });
  const completed: any[] = [];
  const step = () => { w.step(DT); completed.push(...PO.completeOrders(run, progress, w, ledger, w.productionUpgradeEvents, () => undefined)); };
  const runFor = (seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += DT) step(); };
  const refused = PO.queueBallistaUpgradeOrder(run, w, ledger, ballista);
  check('ville au niveau 1 : le rang N2 est refuse, rien n est debite', w.town.level === 1 && refused === null && run.gold === 3000 && run.resources.stone === 6000 && ballista.productionOrders.length === 0, { town: w.town.level });
  ballista.hp = 4800;
  while (w.town.level < 2) w.addTownXp(10);
  const first = PO.queueBallistaUpgradeOrder(run, w, ledger, ballista);
  const dup = PO.queueBallistaUpgradeOrder(run, w, ledger, ballista);
  check('ville au niveau 2 : N2 commande (50 pierre + 40 or depuis le 05/12), un seul a la fois', typeof first === 'number' && dup === null && run.gold === 2960 && run.resources.stone === 5950);
  runFor(BUILDING_UPGRADE_SECONDS + 0.1);
  check('N2 termine : niveau de run 1, PV max 690, PV actuels du meme ecart (480 -> 570) ; N3 refuse (ville au niveau 2)',
    runUpgradeLevel(run.upgrades, 'ballista') === 1 && ballista.stats.maxHp === 6900 && ballista.hp === 5700 && PO.queueBallistaUpgradeOrder(run, w, ledger, ballista) === null && completed.some((c) => c.kind === 'ballistaUpgrade' && c.level === 1), { hp: ballista.hp, max: ballista.stats.maxHp });
  while (w.town.level < 10) w.addTownXp(10);
  const ids: (number | null)[] = [];
  for (let n = 3; n <= 10; n++) { ids.push(PO.queueBallistaUpgradeOrder(run, w, ledger, ballista)); runFor(BUILDING_UPGRADE_SECONDS + 0.1); }
  const eleventh = PO.queueBallistaUpgradeOrder(run, w, ledger, ballista);
  // Total paye N2 a N10 : pierre 50 + 110 + 340 + ... + 1 060 = 5 060, or 40 + 60 + 160 + ... + 400 = 2 060 (N2 et N3 a moitie
  // prix depuis le 2026-12-05 ; 5 220 et 2 160 avant).
  check('ville au niveau 10 : N3 a N10 acceptes, N10 = plafond (11e commande refusee, rien n est debite) ; PV max 1 410 ; total paye 5 060 pierre + 2 060 or',
    ids.every((id) => typeof id === 'number') && runUpgradeLevel(run.upgrades, 'ballista') === 9 && !canBallistaLevelUp(9) && eleventh === null && ballista.stats.maxHp === 14100 && run.resources.stone === 6000 - 5060 && run.gold === 3000 - 2060 && ballista.productionOrders.length === 0,
    { ids, eleventh, level: run.upgrades.ballista, max: ballista.stats.maxHp, stone: run.resources.stone, gold: run.gold });
}

// ---- 3. Fiche : bouton, ligne du rang suivant, ville requise, plafond.
{
  const w = new World(7);
  w.setMap(DEFAULT_MAP);
  const b = w.spawnBuilding(getBuilding('ballista'), 'player', 0.5, 0.5, { kind: 'building', x: 0.5, z: 0.5, tilesX: 1, tilesZ: 1 });
  const state = (townLevel: number, gold = 500, stone = 500) => ({ gold, resources: { food: 0, wood: 0, stone }, pending: false, queueFull: false, townLevel });
  const info = (level: number, s: any) => battleBallistaInfo(b, { kind: 'ready' }, progressAt(level), 'auto', s);
  const ok = info(0, state(2));
  const up = ok.actions.find((a: any) => a.id === 'upgradeBallista');
  // ATTENTE ADAPTEE le 2026-12-01 (tir brutal) : le rang suivant annonce aussi son etourdissement.
  check('fiche N1, ville au niveau 2 : « Améliorer Niv. 2 — 50 pierre, 40 or · 20 s » actif (moitie prix, 05/12) ; ligne « Niv. 2 : +10 % dégâts, +15 % PV, +0,05 s d’étourdissement »',
    !!up && up.label === 'Améliorer Niv. 2 — 50 pierre, 40 or · 20 s' && up.enabled === true && ok.rows.some((r: any) => r.label === 'Niv. 2' && r.value === '+10 % dégâts, +15 % PV, +0,05 s d’étourdissement'), { up, rows: ok.rows });
  const town = info(0, state(1)).actions.find((a: any) => a.id === 'upgradeBallista');
  check('ville au niveau 1 : bouton grise, note « Requiert le niveau 2 de la ville »', !!town && town.enabled === false && town.hint === 'Requiert le niveau 2 de la ville', town);
  // ATTENTE ADAPTEE le 2026-12-05 : stock 30 / 30 (50 / 50 avant : il paie desormais le N2 a 50 pierre + 40 or).
  const poor = info(0, state(2, 30, 30)).actions.find((a: any) => a.id === 'upgradeBallista');
  check('stock insuffisant : bouton grise, manque en note', !!poor && poor.enabled === false && typeof poor.hint === 'string' && poor.hint.length > 0, poor);
  const max = info(9, state(10));
  check('N10 : « Niveau maximum atteint », plus de bouton d’amelioration ; titre « Baliste — Niv. 10 »',
    max.rows.some((r: any) => r.value === 'Niveau maximum atteint') && !max.actions.some((a: any) => a.id === 'upgradeBallista') && /Niv\. 10/.test(max.title), { title: max.title, actions: max.actions.map((a: any) => a.id) });
}

console.log(failures ? `\n${failures} ECHEC(S)` : '\nTous les controles passent.');
if (failures) process.exit(1);
