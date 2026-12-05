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
  // ATTENTE ADAPTEE le 2026-12-05 (premiers rangs a moitie prix, decision d'Antoine) : N2 50 + 40 et N3 110 + 60 (100 + 80 et
  // 220 + 120 avant), N4 et au-dela inchanges.
  check('prix : pierre + or, N2 50 + 40, N3 110 + 60 (moitie prix, 05/12), N10 1 060 + 400 ; ni bois ni nourriture',
    costs[0]!.stone === 50 && costs[0]!.gold === 40 && costs[1]!.stone === 110 && costs[1]!.gold === 60 && costs[2]!.stone === 1060 && costs[2]!.gold === 400 && costs.every((c: any) => c.wood === 0 && c.food === 0), costs);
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
  // Salve etalee et degats degressifs (2026-12-04, demande d'Antoine) : chaque fleche a 75 % de la precedente, une
  // fleche toutes les 0,3 s en moyenne, salve suivante jamais avant la fin de la precedente (N10 : 2,7 s > 1,72 s).
  const t = getBuilding('tower').attack!;
  const volley10 = (a[2]!.damage / 10) * (1 - Math.pow(t.volleyDamageFactor!, 10)) / (1 - t.volleyDamageFactor!);
  const dps10 = volley10 / Math.max(a[2]!.cooldownSeconds, 9 * t.volleyShotDelaySeconds!);
  check('degats par seconde au N10 (toutes fleches touchant) : environ 61 (252 avant le 2026-12-04), 5 fois le N1 (12)', Math.abs(dps10 - 60.8) < 0.1 && Math.abs(dps10 / 12 - 5.07) < 0.01, { dps10, volley10 });
  check('hauteur de depart visuelle : 1,9 du N1 au N6, 2,75 aux N7-N8, 3,8 aux N9-N10',
    buildingAttackLaunchHeight('tower', 0) === 1.9 && buildingAttackLaunchHeight('tower', 5) === 1.9 && buildingAttackLaunchHeight('tower', 6) === 2.75 && buildingAttackLaunchHeight('tower', 9) === 3.8);
}

// ---- 3. Salve dans la simulation : ennemis differents, plus proches d'abord, repartition, portee. Salve etalee depuis le
// 2026-12-04 : les fleches sont comptees sur 2 s (une salve de 5 dure de 0,8 a 1,6 s, recharge 2,5 s).
{
  // Le plateau est borne a +-9 cases : Tour dans un coin, ennemis alignes vers l'est ; 20 = le coin oppose (23 cases).
  const fired = (arrows: number, foes: number[]) => {
    const w = new World(3);
    const tower = w.spawnBuilding(getBuilding('tower'), 'player', -7.5, -7.5, undefined, undefined, undefined, { damage: 300, cooldownSeconds: 2.5, arrows });
    // Portee reduite a 12 pour ce cas seulement : la Tour porte a 25 cases depuis le 2026-11-30, plus que la diagonale
    // du plateau vide (borne a +-9 cases) ; la repartition de la salve ne depend pas de la valeur de la portee.
    tower.buildingAttack.rangeTiles = 12;
    const ids = foes.map((d) => { const f = d === 20 ? w.spawn('fantassin', 'enemy', 8, 8) : w.spawn('fantassin', 'enemy', -7.5 + d, -7.5); f.stats.damage = 0; f.stats.moveSpeed = 0; f.stats.maxHp = 1e6; f.hp = 1e6; return f.id; });
    const ev: any[] = [];
    for (let i = 0; i < 60; i++) { w.step(DT); ev.push(...w.buildingAttackEvents.filter((e: any) => e.kind === 'fired' && e.attackerId === tower.id)); }
    const per = ids.map((id) => ev.filter((e: any) => e.targetId === id).length);
    return { n: ev.length, per, projectiles: ev.length };
  };
  const r1 = fired(5, [3, 4, 5, 20]);
  check('5 fleches, 3 ennemis a portee (et un a 20 cases) : 2 + 2 + 1, aucune hors de portee', r1.n === 5 && r1.per.join(',') === '2,2,1,0' && r1.projectiles === 5, r1);
  const r2 = fired(3, [6, 2, 4, 8, 9]);
  check('3 fleches, 5 ennemis : une sur chacun des 3 plus proches (2, 4, 6 cases)', r2.n === 3 && r2.per.join(',') === '1,1,1,0,0', r2);
  const r3 = fired(1, [3, 4]);
  check('N1 : une fleche, sur le plus proche', r3.n === 1 && r3.per.join(',') === '1,0', r3);
  const again = fired(5, [3, 4, 5, 20]);
  check('deterministe (meme graine, memes cibles)', JSON.stringify(again) === JSON.stringify(r1));
  // Cadence : une salve par recharge au N1 ; au N10, la salve (2,7 s en moyenne) dure plus que la recharge (1,72 s) et
  // la suivante attend sa fin (2026-12-04) : 20 fleches en 6 s au plus, 10 par salve sur l'unique ennemi.
  const w = mk();
  const tower = w.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5, undefined, undefined, undefined, effectiveBuildingAttack('tower', 9)!);
  const f = w.spawn('fantassin', 'enemy', 4.5, 0.5); f.stats.damage = 0; f.stats.moveSpeed = 0; f.stats.maxHp = 1e6; f.hp = 1e6;
  let arrows = 0;
  for (let i = 0; i < 30 * 6; i++) { w.step(DT); arrows += w.buildingAttackEvents.filter((e: any) => e.kind === 'fired' && e.attackerId === tower.id).length; }
  check('N10 : 10 fleches par salve, salve suivante apres la fin de la precedente (20 a 30 fleches en 6 s ; plus de 30 si les salves se chevauchaient)', arrows >= 20 && arrows <= 30 && tower.buildingAttack.arrows === 10, { arrows });
  const w1 = mk();
  const t1 = w1.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5, undefined, undefined, undefined, effectiveBuildingAttack('tower', 0)!);
  const f1 = w1.spawn('fantassin', 'enemy', 4.5, 0.5); f1.stats.damage = 0; f1.stats.moveSpeed = 0; f1.stats.maxHp = 1e6; f1.hp = 1e6;
  let shots1 = 0;
  for (let i = 0; i < 30 * 6; i++) { w1.step(DT); shots1 += w1.buildingAttackEvents.filter((e: any) => e.kind === 'fired' && e.attackerId === t1.id).length; }
  check('N1 : une fleche toutes les 2,5 s (3 en 6 s)', shots1 === 3, { shots1 });
  // Rang achete pendant la partie : PV, degats, recharge et fleches mis a jour.
  const w2 = mk();
  const t2 = w2.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5);
  w2.applyBuildingStats(t2, effectiveBuildingMaxHp('tower', 2), effectiveBuildingAttack('tower', 2));
  check('rang achete (N3) : 3 fleches, 33 degats, recharge 2,5 / 1,1, PV 468',
    t2.buildingAttack.arrows === 3 && t2.buildingAttack.damage === 330 && near(t2.buildingAttack.cooldownSeconds, 2.5 / 1.1) && t2.stats.maxHp === 4680, t2.buildingAttack);
}

// ---- 3 bis. Portee au plus vision - 1 (2026-12-05, regle d'Antoine ; Tour plafonnee a 25, son choix).
{
  const { effectiveBuildingAttackRange } = await import(SRC + 'run/buildingUpgradeEffects.ts');
  const ranges = [0, 1, 2, 3, 4, 5, 9].map((l) => effectiveBuildingAttackRange('tower', l));
  check('portee de la Tour : vision - 1, plafonnee a 25 (17, 19, 21, 23, 25 au N5, 25 au N6 et au N10)', JSON.stringify(ranges) === JSON.stringify([17, 19, 21, 23, 25, 25, 25]), ranges);
  const shoots = (d: number, bonus: number) => {
    const w = new World(3);
    w.setMap({ name: 't', version: 1, width: 64, height: 64, obstacles: [], playerUnits: [], enemyUnits: [] } as any);
    const t = w.spawnBuilding(getBuilding('tower'), 'player', 0.5, 0.5);
    if (bonus) w.setBuildingVisionBonus('player', bonus);
    const f = w.spawn('fantassin', 'enemy', 0.5 + d, 0.5); f.stats.damage = 0; f.stats.moveSpeed = 0; f.stats.maxHp = 1e6; f.hp = 1e6;
    let n = 0; for (let i = 0; i < 30 * 3; i++) { w.step(DT); n += w.buildingAttackEvents.filter((e: any) => e.kind === 'fired' && e.attackerId === t.id).length; }
    return n;
  };
  const r = { n1a16: shoots(16, 0), n1a19: shoots(19, 0), n3a20: shoots(20, 4), n3a23: shoots(23, 4) };
  check('simulation : Tour N1 (vision 18) tire a 16 cases, pas a 19 ; vision +4 (N3) : tire a 20, pas a 23', r.n1a16 > 0 && r.n1a19 === 0 && r.n3a20 > 0 && r.n3a23 === 0, r);
  const { UNITS } = await import(SRC + 'data/units.ts');
  const { VISION_RADIUS, campVisionRadius } = await import(SRC + 'data/vision.ts');
  const { PLAYER_ARROW_RANGE } = await import(SRC + 'config/constants.ts');
  const { startingBaseGrow } = await import(SRC + 'config/startingBase.ts');
  const ranged = Object.values(UNITS as Record<string, any>).map((u: any) => {
    const blast = (u.abilities ?? []).find((a: any) => a.maxRangeTiles !== undefined);
    const reach = Math.max(u.stats.attackRange > 1.5 ? u.stats.attackRange : 0, blast?.maxRangeTiles ?? 0);
    return { id: u.id, reach };
  }).filter((u) => u.reach > 0);
  const over = ranged.filter((u) => u.reach > VISION_RADIUS.unit - 1);
  const ballistaVision = VISION_RADIUS.ballista + startingBaseGrow('village');
  check(`unites a distance : portee au plus vision - 1 (${VISION_RADIUS.unit - 1} cases) ; Baliste du camp normal : ${PLAYER_ARROW_RANGE} au plus ${ballistaVision - 1}`, ranged.length > 0 && over.length === 0 && PLAYER_ARROW_RANGE <= ballistaVision - 1, { ranged, over });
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
