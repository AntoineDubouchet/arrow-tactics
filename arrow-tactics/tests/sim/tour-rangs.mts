// Tests cibles SANS NAVIGATEUR des rangs de la Tour (2026-11-30, decisions d'Antoine, valeurs PROVISOIRES) : rang
// commun a toutes les Tours, N1 a N10, bareme des rangs en pierre + or, rang N = ville au niveau N, +15 % de PV par
// rang ; par rang +5 % de degats, +5 % de vitesse de tir, +1 fleche par salve (chacune sur un ennemi different, les
// plus proches d'abord, les fleches en trop reprennent les memes cibles) et +2 cases de vision a tous les batiments
// termines du joueur (murs compris, chantiers exclus).
// Usage : node tests/run-sim.mjs tour-rangs (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding, buildingUpgradeScope } = await import(SRC + 'data/buildings.ts');
const { DEFAULT_MAP } = await import(SRC + 'config/mapDef.ts');
const { VISION_RADIUS } = await import(SRC + 'data/vision.ts');
const { visionRadiusOf } = await import(SRC + 'sim/vision.ts');
const { buildingUpgradeCost, upgradeRequiredTownLevel, isUpgradableBuilding, buildingLevelOf } = await import(SRC + 'run/buildingUpgrades.ts');
const { effectiveBuildingAttack, effectiveBuildingMaxHp, buildingAttackLaunchHeight } = await import(SRC + 'run/buildingUpgradeEffects.ts');
const { buildingVisionBonus, applyRankEffectsToWorld } = await import(SRC + 'run/rankEffects.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
const mk = (seed = 3) => { const w = new World(seed); w.setMap(DEFAULT_MAP); return w; };
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

// ---- 1. Rang de type, prix, niveau de ville, PV.
{
  const t = getBuilding('tower');
  const costs = [0, 1, 8].map((l) => buildingUpgradeCost('tower', l));
  check('Tour : rang commun au type, N1 a N10 (niveau interne max 9), ameliorable, modele qui suit le rang ; portee 25 cases (2026-11-30)',
    t.attack!.rangeTiles === 25 && buildingUpgradeScope('tower') === 'run' && t.maxUpgradeLevel === 9 && isUpgradableBuilding('tower') && t.modelLevelFollowsRank === true && t.upgradeGoldCostBase === undefined && t.hpPerLevel === undefined);
  check('prix : pierre + or, N2 100 + 80, N3 220 + 120, N10 1 060 + 400 ; ni bois ni nourriture',
    costs[0]!.stone === 100 && costs[0]!.gold === 80 && costs[1]!.stone === 220 && costs[1]!.gold === 120 && costs[2]!.stone === 1060 && costs[2]!.gold === 400 && costs.every((c: any) => c.wood === 0 && c.food === 0), costs);
  check('rang N = ville au niveau N (N2 : 2, N10 : 10)', upgradeRequiredTownLevel('tower', 0) === 2 && upgradeRequiredTownLevel('tower', 8) === 10);
  check('PV : 360 au N1, +15 % par rang (414 au N2, 846 au N10), plus de +120 par niveau',
    effectiveBuildingMaxHp('tower', 0) === 3600 && effectiveBuildingMaxHp('tower', 1) === 4140 && effectiveBuildingMaxHp('tower', 9) === 8460,
    [0, 1, 9].map((l) => effectiveBuildingMaxHp('tower', l)));
  check('niveau d’un exemplaire = rang du type (le niveau propre d’une ancienne Tour est ignore)',
    buildingLevelOf({ tower: 4 }, { buildingId: 'tower', level: 1 }) === 4 && buildingLevelOf({}, { buildingId: 'tower', level: 3 }) === 0);
}

// ---- 2. Attaque par rang.
{
  const a = [0, 1, 9].map((l) => effectiveBuildingAttack('tower', l)!);
  check('degats par fleche : 30, 31,5 au N2, 43,5 au N10 (+5 % par rang)', a[0]!.damage === 300 && a[1]!.damage === 315 && a[2]!.damage === 435, a);
  check('recharge : 2,5 s, 2,5 / 1,05 au N2, 2,5 / 1,45 = 1,72 s au N10 (+5 % de vitesse par rang)',
    near(a[0]!.cooldownSeconds, 2.5) && near(a[1]!.cooldownSeconds, 2.5 / 1.05) && near(a[2]!.cooldownSeconds, 2.5 / 1.45));
  check('fleches par salve : 1, 2 au N2, 10 au N10', a[0]!.arrows === 1 && a[1]!.arrows === 2 && a[2]!.arrows === 10);
  const dps10 = (a[2]!.damage / 10) * a[2]!.arrows / a[2]!.cooldownSeconds;
  check('degats par seconde au N10 (toutes fleches touchant) : environ 252, 21 fois le N1 (12)', Math.abs(dps10 - 252.3) < 0.1 && Math.abs(dps10 / 12 - 21.03) < 0.01, { dps10 });
  check('hauteur de depart visuelle : 1,9 du N1 au N6, 2,75 aux N7-N8, 3,8 aux N9-N10',
    buildingAttackLaunchHeight('tower', 0) === 1.9 && buildingAttackLaunchHeight('tower', 5) === 1.9 && buildingAttackLaunchHeight('tower', 6) === 2.75 && buildingAttackLaunchHeight('tower', 9) === 3.8);
}

// ---- 3. Salve dans la simulation : ennemis differents, plus proches d'abord, repartition, portee.
{
  // Le plateau est borne a +-9 cases : Tour dans un coin, ennemis alignes vers l'est ; 20 = le coin oppose (23 cases).
  const fired = (arrows: number, foes: number[]) => {
    const w = new World(3);
    const tower = w.spawnBuilding(getBuilding('tower'), 'player', -7.5, -7.5, undefined, undefined, undefined, { damage: 300, cooldownSeconds: 2.5, arrows });
    // Portee reduite a 12 pour ce cas seulement : la Tour porte a 25 cases depuis le 2026-11-30, plus que la diagonale
    // du plateau vide (borne a +-9 cases) ; la repartition de la salve ne depend pas de la valeur de la portee.
    tower.buildingAttack.rangeTiles = 12;
    const ids = foes.map((d) => { const f = d === 20 ? w.spawn('fantassin', 'enemy', 8, 8) : w.spawn('fantassin', 'enemy', -7.5 + d, -7.5); f.stats.damage = 0; f.stats.moveSpeed = 0; f.stats.maxHp = 1e6; f.hp = 1e6; return f.id; });
    w.step(DT);
    const ev = w.buildingAttackEvents.filter((e: any) => e.kind === 'fired' && e.attackerId === tower.id);
    const per = ids.map((id) => ev.filter((e: any) => e.targetId === id).length);
    return { n: ev.length, per, projectiles: w.buildingProjectiles.length };
  };
  const r1 = fired(5, [3, 4, 5, 20]);
  check('5 fleches, 3 ennemis a portee (et un a 20 cases) : 2 + 2 + 1, aucune hors de portee', r1.n === 5 && r1.per.join(',') === '2,2,1,0' && r1.projectiles === 5, r1);
  const r2 = fired(3, [6, 2, 4, 8, 9]);
  check('3 fleches, 5 ennemis : une sur chacun des 3 plus proches (2, 4, 6 cases)', r2.n === 3 && r2.per.join(',') === '1,1,1,0,0', r2);
  const r3 = fired(1, [3, 4]);
  check('N1 : une fleche, sur le plus proche', r3.n === 1 && r3.per.join(',') === '1,0', r3);
  const again = fired(5, [3, 4, 5, 20]);
  check('deterministe (meme graine, memes cibles)', JSON.stringify(again) === JSON.stringify(r1));
  // Cadence : une salve par recharge.
  const w = mk();
  const tower = w.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5, undefined, undefined, undefined, effectiveBuildingAttack('tower', 9)!);
  const f = w.spawn('fantassin', 'enemy', 4.5, 0.5); f.stats.damage = 0; f.stats.moveSpeed = 0; f.stats.maxHp = 1e6; f.hp = 1e6;
  let volleys = 0;
  for (let i = 0; i < 30 * 6; i++) { w.step(DT); if (w.buildingAttackEvents.some((e: any) => e.kind === 'fired' && e.attackerId === tower.id)) volleys++; }
  check('N10 : une salve toutes les 1,72 s (4 salves en 6 s), 10 fleches sur l’unique ennemi', volleys === 4 && tower.buildingAttack.arrows === 10, { volleys });
  // Rang achete pendant la partie : PV, degats, recharge et fleches mis a jour.
  const w2 = mk();
  const t2 = w2.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5);
  w2.applyBuildingStats(t2, effectiveBuildingMaxHp('tower', 2), effectiveBuildingAttack('tower', 2));
  check('rang achete (N3) : 3 fleches, 33 degats, recharge 2,5 / 1,1, PV 468',
    t2.buildingAttack.arrows === 3 && t2.buildingAttack.damage === 330 && near(t2.buildingAttack.cooldownSeconds, 2.5 / 1.1) && t2.stats.maxHp === 4680, t2.buildingAttack);
}

// ---- 4. Vision des batiments.
{
  check('+2 cases par rang de Tour (N2 : 2, N10 : 18) ; 0 sans rang', buildingVisionBonus({}) === 0 && buildingVisionBonus({ tower: 1 }) === 2 && buildingVisionBonus({ tower: 9 }) === 18);
  const w = mk();
  const tower = w.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5);
  const house = w.spawnBuilding(getBuilding('house'), 'player', 10.5, 0.5);
  const wall = w.spawnBuilding(getBuilding('palisade'), 'player', 20.5, 0.5);
  const site = w.spawnBuilding(getBuilding('house'), 'player', 30.5, 0.5, undefined, undefined, undefined, undefined, { progress: 0, buildTime: 5 });
  const unit = w.spawn('fantassin', 'player', 40.5, 0.5);
  const foeHouse = w.spawnBuilding(getBuilding('house'), 'enemy', 50.5, 0.5);
  applyRankEffectsToWorld(w, { tower: 9 });
  check('Tour N10 : batiments termines +18 (Tour 36, Maison 22, palissade 22) ; chantier 3 ; unite 8,4 ; batiment ennemi 4',
    visionRadiusOf(tower) === VISION_RADIUS.tower + 18 && visionRadiusOf(house) === VISION_RADIUS.building + 18 && visionRadiusOf(wall) === VISION_RADIUS.building + 18
    && visionRadiusOf(site) === VISION_RADIUS.site && visionRadiusOf(unit) === VISION_RADIUS.unit && visionRadiusOf(foeHouse) === VISION_RADIUS.building,
    { tour: visionRadiusOf(tower), maison: visionRadiusOf(house), mur: visionRadiusOf(wall), chantier: visionRadiusOf(site), unite: visionRadiusOf(unit), ennemi: visionRadiusOf(foeHouse) });
  const later = w.spawnBuilding(getBuilding('forge'), 'player', 60.5, 0.5);
  site.construction = null;
  check('batiment pose apres le rang : bonus aussi ; chantier termine : vision de batiment + bonus', visionRadiusOf(later) === VISION_RADIUS.building + 18 && visionRadiusOf(site) === VISION_RADIUS.building + 18);
  w.setMap(DEFAULT_MAP);
  const fresh = w.spawnBuilding(getBuilding('house'), 'player', 0.5, 0.5);
  check('nouvelle carte : bonus remis a zero', visionRadiusOf(fresh) === VISION_RADIUS.building);
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
