// Tests cibles SANS NAVIGATEUR de la passe du 2026-11-21 (G63, demandes d'Antoine) : depart sans Heros, recrutement a
// l'Auberge, experience et niveau de la VILLE, plusieurs Heros, niveau de ville requis des batiments.
//  1. nouvelle run : aucun Heros dans l'armee de depart, aucune progression de Heros dans la run ;
//  2. Auberge : recrute le Paladin (unite `hero`) par sa file ordinaire ; commande payee une fois (150 nourriture + 50 or depuis G64 ; 30 or avant), refusee sans
//     debit (or insuffisant), annulee avec remboursement ; le Heros attend la population (2 places) ; UN SEUL HEROS
//     (2026-12-05, decision d'Antoine) : un Heros en file, debout ou a terre bloque tout autre recrutement, a toute Auberge ;
//  3. experience de la ville SANS Heros : une unite ennemie tuee (par l'armee, en combat reel) rapporte son XP une fois ;
//     une mort loin de tout Heros compte aussi ; barils et batiments ne rapportent rien ;
//  4. aucune multiplication : la meme mort rapporte la meme XP avec 0, 1 ou 3 Heros a cote ;
//  5. niveau commun : une montee de niveau de la ville monte tous les Heros (stats du niveau, PV augmentes du meme ecart),
//     y compris un Heros a terre (qui revient a pleins PV du nouveau niveau) ;
//  6. Heros recrute quand la ville a progresse : il arrive directement au niveau et a l'XP de la ville ;
//  7. etats independants : mana, recharge, sac, morts, delai de retour propres a chaque Heros ; deux Heros revenant au
//     meme pas ne reapparaissent pas au meme point ;
//  8. nouvelle partie (World.clear) : la ville revient au niveau 1 sans XP ;
//  9. niveau de ville requis : tous les batiments reels a 1 ; une exigence de 2 (posee dans ce test seulement) verrouille
//     le chantier dans la simulation (canStartConstruction faux, spawnBuilding et spawnWallLine refusent sans rien
//     creer, porte refusee), puis la montee de niveau le deverrouille aussitot ;
// 10. determinisme.
// Usage : node tests/run-sim.mjs ville-heros (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { DEFAULT_MAP } = await import(SRC + 'config/mapDef.ts');
const { BUILDINGS, getBuilding, buildingContinuousFootprint, buildingFootprintTiles, listBuyableBuildingIds } = await import(SRC + 'data/buildings.ts');
const { HERO_LEVELS, heroStatsForLevel, heroXpForKill } = await import(SRC + 'data/hero.ts');
const { heroKit, heroForUnit } = await import(SRC + 'data/heroes.ts');
const { getUnit } = await import(SRC + 'data/units.ts');
const { unitProductionSeconds, producibleUnits } = await import(SRC + 'data/production.ts');
const { createNewRun } = await import(SRC + 'run/runState.ts');
const { queueUnitOrder, cancelOrder, heroLimitReason } = await import(SRC + 'run/productionOrders.ts');
const { MAX_HEROES } = await import(SRC + 'data/heroes.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
const MAP = { ...DEFAULT_MAP, width: 60, height: 60, obstacles: [] };
const newWorld = () => { const w = new World(7); w.setMap(MAP); return w; };
const run = (w: any, seconds: number, until?: () => boolean) => { for (let i = 0; i < seconds * 30; i++) { w.step(DT); if (until?.()) return true; } return false; };
const built = (w: any, id: string, x: number, z: number) => { const t = buildingFootprintTiles(id); return w.spawnBuilding(getBuilding(id), 'player', x, z, { kind: 'building', tilesX: t.tilesX, tilesZ: t.tilesZ, x, z, rotationY: 0, footprint: buildingContinuousFootprint(id, x, z, 0) }); };
const kill = (w: any, e: any) => { e.hp = 0; w.step(DT); };
const level = (l: number) => HERO_LEVELS.find((h: any) => h.level === l)!;

// ---- 1. Nouvelle run sans Heros.
{
  const r: any = createNewRun();
  check('nouvelle run : aucun Heros dans l armee de depart, aucune progression de Heros dans la run (RunState.hero retire)',
    !r.army.some((u: any) => getUnit(u.unitId).hero) && !('hero' in r), { army: r.army, keys: Object.keys(r) });
}

// ---- 2. Auberge : recrutement, paiement, refus, annulation, population.
{
  const w = newWorld();
  const tavern = built(w, 'tavern', 0.5, 0.5);
  const r: any = createNewRun();
  const ledger = new Map();
  const hero = getUnit('hero');
  check(`Auberge : recrute le Paladin (unite hero, valeur ${hero.cost}, ${hero.populationCost} places, ${unitProductionSeconds('hero')} s) ; Hotel de ville sans Heros`,
    JSON.stringify(producibleUnits('tavern', 0)) === '["hero"]' && heroForUnit('hero')?.id === 'paladin' && hero.cost === 30 && hero.populationCost === 2 && unitProductionSeconds('hero') === 20 && !producibleUnits('townhall', 0).includes('hero'),
    { tavern: producibleUnits('tavern', 0), cost: hero.cost, pop: hero.populationCost, s: unitProductionSeconds('hero') });
  // ATTENTE ADAPTEE le 2026-11-22 (G64) : le Paladin coute 150 nourriture et 50 or (30 or avant) ; la preparation fournit
  // la nourriture et l'or des commandes repetees (1000 nourriture, 400 or).
  r.gold = 20;
  const refused = queueUnitOrder(r, w, ledger, tavern, 0, 'hero');
  check('or insuffisant (20 < 50, nourriture 200 suffisante) : commande refusee, rien debite (ni or ni nourriture), rien en file', refused === null && r.gold === 20 && r.resources.food === 200 && tavern.productionOrders.length === 0 && ledger.size === 0, { refused, gold: r.gold, food: r.resources.food });
  // ATTENTE ADAPTEE le 2026-12-05 (decision d'Antoine : un seul Heros ; avant, 11 Paladins demandes, 10 acceptes jusqu'a
  // la file pleine) : une commande acceptee, toute autre refusee sans debit, a la meme Auberge comme a une autre.
  r.gold = 800;
  r.resources.food = 2000;
  const tavern2 = built(w, 'tavern', 8.5, 0.5);
  const first = queueUnitOrder(r, w, ledger, tavern, 0, 'hero');
  const again = queueUnitOrder(r, w, ledger, tavern, 0, 'hero');
  const other = queueUnitOrder(r, w, ledger, tavern2, 0, 'hero');
  check(`un seul Heros (MAX_HEROES = ${MAX_HEROES}) : premiere commande acceptee (150 nourriture et 50 or debites) ; une deuxieme refusee sans debit, a la meme Auberge comme a une autre ; raison « Un seul Héros : Paladin déjà en file »`,
    MAX_HEROES === 1 && first !== null && again === null && other === null && r.gold === 750 && r.resources.food === 1850 && tavern.productionOrders.length === 1 && tavern2.productionOrders.length === 0 && heroLimitReason(w, 'player') === 'Un seul Héros : Paladin déjà en file',
    { first, again, other, gold: r.gold, food: r.resources.food, reason: heroLimitReason(w, 'player') });
  const cancelled = cancelOrder(r, w, ledger, tavern.id, first!);
  const cancelledAgain = cancelOrder(r, w, ledger, tavern.id, first!);
  check('annulation : 150 nourriture et 50 or rendus une fois (une seconde annulation ne rend rien) ; le recrutement est de nouveau permis',
    cancelled && !cancelledAgain && r.gold === 800 && r.resources.food === 2000 && tavern.productionOrders.length === 0 && heroLimitReason(w, 'player') === null, { gold: r.gold, food: r.resources.food, reason: heroLimitReason(w, 'player') });
  const second = queueUnitOrder(r, w, ledger, tavern2, 0, 'hero');
  // Production reelle : il sort apres 20 s (evenement unitId hero, le jeu cree le Heros a la sortie).
  const events: any[] = [];
  run(w, 21, () => { events.push(...w.productionSpawnEvents); return events.length > 0; });
  check('apres 20 s : un evenement de sortie `hero` pres de l Auberge (main.ts le transforme en Heros au niveau de la ville)', second !== null && events.length === 1 && events[0].unitId === 'hero' && Math.hypot(events[0].x - tavern2.x, events[0].z - tavern2.z) < 4, events);
  // Ce que fait main.ts a la sortie : le Heros entre dans le monde ; il compte, debout puis a terre.
  const paladin = w.recruitHero('player', events[0]?.x ?? 8.5, events[0]?.z ?? 3.5);
  const up = { reason: heroLimitReason(w, 'player'), order: queueUnitOrder(r, w, ledger, tavern, 0, 'hero') };
  paladin.hp = 0;
  w.step(DT);
  const down = { alive: paladin.alive, reason: heroLimitReason(w, 'player'), order: queueUnitOrder(r, w, ledger, tavern, 0, 'hero') };
  check('Heros sorti : nouveau recrutement refuse sans debit (« Un seul Héros : Paladin déjà recruté ») ; a terre aussi, puisqu il reviendra (« Un seul Héros : Paladin à terre, il reviendra ») ; files vides, stock inchange',
    up.reason === 'Un seul Héros : Paladin déjà recruté' && up.order === null && !down.alive && down.reason === 'Un seul Héros : Paladin à terre, il reviendra' && down.order === null && tavern.productionOrders.length === 0 && r.gold === 750 && r.resources.food === 1850,
    { up, down, gold: r.gold, food: r.resources.food });
  // Population : 5 de base, aucune Maison ; 4 Villageois (4) -> le Heros (2) attend.
  // ATTENTE ADAPTEE le 2026-12-05 (un seul Heros) : la population etait remplie par 2 Villageois et un premier Heros.
  const w2 = newWorld();
  const t2 = built(w2, 'tavern', 0.5, 0.5);
  for (let i = 0; i < 4; i++) w2.spawn('villageois', 'player', 6 + i, 6);
  const r2: any = createNewRun(); r2.gold = 100; // 200 nourriture de depart : de quoi payer un Paladin (150).
  queueUnitOrder(r2, w2, new Map(), t2, 0, 'hero');
  const ev2: any[] = [];
  run(w2, 25, () => { ev2.push(...w2.productionSpawnEvents); return false; });
  check('population pleine (4 / 5, un Heros en demande 2) : le recrutement est en pause (2026-11-30), aucun Heros ne sort', ev2.length === 0 && t2.productionPausedForPopulation === true && t2.productionOrders.length === 1, { ev2: ev2.length, paused: t2.productionPausedForPopulation, orders: t2.productionOrders.length });
}

// ---- 3. Experience de la ville sans Heros, combat reel de l'armee.
{
  const w = newWorld();
  const soldiers = [w.spawn('fantassin', 'player', 0.5, 0.5), w.spawn('fantassin', 'player', 1.5, 0.5), w.spawn('fantassin', 'player', 0.5, 1.5)];
  const enemy = w.spawn('fantassin', 'enemy', 2.5, 0.5);
  for (const s of soldiers) s.order = { type: 'guard' };
  let xpEvents: any[] = [];
  run(w, 40, () => { xpEvents.push(...w.townEvents.filter((e: any) => e.type === 'xp')); return !enemy.alive; });
  run(w, 1, () => { xpEvents.push(...w.townEvents.filter((e: any) => e.type === 'xp')); return false; });
  check(`sans aucun Heros : l Homme d armes ennemi tue par l armee rapporte ${heroXpForKill('fantassin')} XP a la ville, une seule fois`,
    !enemy.alive && w.entities.every((e: any) => !e.hero) && w.town.xp === heroXpForKill('fantassin') && xpEvents.length === 1 && xpEvents[0].sourceId === enemy.id, { xp: w.town.xp, events: xpEvents });
  // Mort loin de tout : compte aussi (plus de zone autour d'un Heros) ; baril et batiment ennemis : rien.
  const far = w.spawn('archer', 'enemy', 25, 25);
  const before = w.town.xp;
  kill(w, far);
  check(`mort a 25 cases de toute unite du joueur : +${heroXpForKill('archer')} XP (ancienne regle : 12 cases d un Heros)`, w.town.xp === before + heroXpForKill('archer'), { before, after: w.town.xp });
  const barrel = w.spawnBuilding(getBuilding('barrel'), 'enemy', -10.5, -10.5);
  const xp2 = w.town.xp;
  kill(w, barrel);
  check('batiment ou baril detruit : aucune XP', w.town.xp === xp2, { xp2, after: w.town.xp });
}

// ---- 4. Aucune multiplication avec plusieurs Heros.
{
  const gain = (heroes: number) => {
    const w = newWorld();
    for (let i = 0; i < heroes; i++) w.recruitHero('player', 0.5 + i, 3.5);
    const e = w.spawn('mage', 'enemy', 1.5, 1.5);
    kill(w, e);
    return w.town.xp;
  };
  const g = [gain(0), gain(1), gain(3)];
  check(`la meme mort (Mage) rapporte la meme XP avec 0, 1 ou 3 Heros a cote : ${g.join(' / ')} (= ${heroXpForKill('mage')})`, g.every((x) => x === heroXpForKill('mage')), g);
}

// ---- 5. Montee de niveau commune, Heros a terre compris ; 6. recrutement a un niveau atteint.
{
  const w = newWorld();
  built(w, 'ballista', 0.5, -6.5);
  const a = w.recruitHero('player', 0.5, 3.5);
  const b = w.recruitHero('player', 3.5, 3.5);
  a.hp = a.stats.maxHp - 50;
  b.hp = 0;
  w.step(DT);
  const deadB = !b.alive && b.hero.respawnTimer > 0;
  const hpA = a.hp;
  const levelUps: any[] = [];
  w.addTownXp(level(3).xp);
  levelUps.push(...w.heroEvents.filter((e: any) => e.type === 'levelUp'));
  const s3 = heroStatsForLevel(3);
  check(`montee de niveau de la ville (niveau 3, ${level(3).xp} XP) : les deux Heros au niveau 3, stats du niveau, PV du Heros debout augmentes du meme ecart`,
    w.town.level === 3 && a.hero.level === 3 && b.hero.level === 3 && a.level === 3 && b.level === 3 && a.stats.maxHp === s3.maxHp && b.stats.maxHp === s3.maxHp && Math.abs(a.hp - (hpA + (s3.maxHp - heroStatsForLevel(1).maxHp))) < 1e-6 && a.hero.xp === w.town.xp && b.hero.xp === w.town.xp,
    { town: w.town, a: [a.hero.level, a.hp, a.stats.maxHp], b: [b.hero.level, b.hp, b.stats.maxHp] });
  check('Heros a terre pendant la montee : niveau suivi, reste a terre (0 PV), aucun effet de montee pour lui ; le Heros debout a le sien',
    deadB && !b.alive && b.hp === 0 && levelUps.some((e) => e.heroId === a.id) && !levelUps.some((e) => e.heroId === b.id), { levelUps });
  run(w, 20, () => b.alive);
  check('le Heros a terre revient a pleins PV du nouveau niveau, pres de la Baliste', b.alive && b.hp === s3.maxHp, { alive: b.alive, hp: b.hp });
  const c = w.recruitHero('player', 6.5, 3.5);
  check('Heros recrute apres la progression : directement au niveau 3, XP de la ville, stats du niveau 3, PV pleins',
    c.hero.level === 3 && c.level === 3 && c.hero.xp === w.town.xp && c.stats.maxHp === s3.maxHp && c.hp === s3.maxHp && c.hero.deaths === 0, { level: c.hero.level, xp: c.hero.xp, hp: c.hp });
}

// ---- 7. Etats independants.
{
  const w = newWorld();
  built(w, 'ballista', 0.5, -6.5);
  const a = w.recruitHero('player', 0.5, 3.5);
  const b = w.recruitHero('player', 4.5, 3.5);
  const ally = w.spawn('fantassin', 'player', 1.5, 3.5);
  ally.order = { type: 'guard' };
  ally.hp = 40;
  w.issueCommand({ kind: 'cast', entityIds: [a.id], spellId: 'heal', targetEntityId: ally.id });
  run(w, 3);
  w.queueInventoryAction(a.id, { type: 'add', itemId: Object.keys((await import(SRC + 'data/equipment.ts')).EQUIPMENT)[0] });
  w.issueCommand({ kind: 'cast', entityIds: [b.id], spellId: 'whirlwind', targetEntityId: b.id });
  run(w, 1);
  const manaA = a.hero.mana, manaB = b.hero.mana;
  check('sorts et mana propres : Soin de A (allie soigne), Tourbillon de B en cours (mana de B seul retenu) ; sac propre (item donne a A seulement)',
    ally.hp > 40 && manaB < manaA - 5 && !a.hero.whirlwind && !!b.hero.whirlwind && a.hero.inventory.slots.some((s: any) => s) && !b.hero.inventory.slots.some((s: any) => s),
    { allyHp: ally.hp, manaA, manaB, whirlA: !!a.hero.whirlwind, whirlB: !!b.hero.whirlwind });
  run(w, 8);
  check('recharges propres : celle du Tourbillon chez B seulement, apres son effet', (b.hero.spellCooldowns.whirlwind ?? 0) > 0 && !(a.hero.spellCooldowns.whirlwind > 0), { cdA: a.hero.spellCooldowns, cdB: b.hero.spellCooldowns });
  a.hp = 0; b.hp = 0;
  w.step(DT);
  check('morts propres : chacun son compte de morts et son delai', a.hero.deaths === 1 && b.hero.deaths === 1 && a.hero.respawnTimer > 0 && b.hero.respawnTimer > 0, { a: [a.hero.deaths, a.hero.respawnTimer], b: [b.hero.deaths, b.hero.respawnTimer] });
  run(w, 20, () => a.alive && b.alive);
  check(`retour au meme pas : deux points differents pres de la Baliste (ecart ${Math.hypot(a.x - b.x, a.z - b.z).toFixed(2)})`, a.alive && b.alive && Math.hypot(a.x - b.x, a.z - b.z) >= a.stats.radius + b.stats.radius - 1e-6, { a: [a.x, a.z], b: [b.x, b.z] });
}

// ---- 8. Nouvelle partie.
{
  const w = newWorld();
  w.addTownXp(level(4).xp);
  const before = { ...w.town };
  w.clear(3);
  check('nouvelle partie (World.clear) : ville au niveau 1, 0 XP', before.level === 4 && w.town.level === 1 && w.town.xp === 0, { before, after: w.town });
}

// ---- 9. Niveau de ville requis.
{
  const ids = Object.keys(BUILDINGS);
  check(`niveau requis : les ${ids.length} batiments a 1 dans cette version (aucun reglage superieur)`, ids.every((id) => BUILDINGS[id].requiredTownLevel === 1), ids.filter((id) => BUILDINGS[id].requiredTownLevel !== 1));
  const saved = { house: BUILDINGS.house.requiredTownLevel, palisade: BUILDINGS.palisade.requiredTownLevel, gate: BUILDINGS.palisade_gate.requiredTownLevel };
  try {
    // Exigence de 2, posee pour ce test seulement.
    BUILDINGS.house.requiredTownLevel = 2;
    BUILDINGS.palisade.requiredTownLevel = 2;
    BUILDINGS.palisade_gate.requiredTownLevel = 2;
    const w = newWorld();
    const n0 = w.entities.length;
    const t = buildingFootprintTiles('house');
    const site = () => w.spawnBuilding(getBuilding('house'), 'player', 0.5, 0.5, { kind: 'building', tilesX: t.tilesX, tilesZ: t.tilesZ, x: 0.5, z: 0.5, rotationY: 0, footprint: buildingContinuousFootprint('house', 0.5, 0.5, 0) }, 40, undefined, undefined, { progress: 0, buildTime: 5 });
    let houseThrown = false, wallThrown = false;
    try { site(); } catch { houseThrown = true; }
    try { w.spawnWallLine('player', 'palisade', { ax: -6.5, az: 4.2, bx: -2.5, bz: 4.2 }, { construction: true }); } catch { wallThrown = true; }
    const enemySite = w.spawnBuilding(getBuilding('house'), 'enemy', 12.5, 12.5, undefined, undefined, undefined, undefined, { progress: 0, buildTime: 5 });
    const builtLine = w.spawnWallLine('player', 'palisade', { ax: -6.5, az: -8.2, bx: -2.5, bz: -8.2 });
    const gate = w.replaceWallSegmentWithGate(builtLine[0].id);
    check('exigence 2, ville niveau 1 : chantier refuse par la simulation (Maison, palissade), rien cree ; porte refusee, segment conserve ; batiment deja construit et camp ennemi non concernes',
      !w.canStartConstruction('player', 'house') && houseThrown && wallThrown && gate === null && builtLine[0].alive && w.entities.filter((e: any) => e.construction && e.team === 'player').length === 0 && !!enemySite && w.entities.length === n0 + 1 + builtLine.length,
      { canStart: w.canStartConstruction('player', 'house'), houseThrown, wallThrown, gate, entities: w.entities.length - n0 });
    w.addTownXp(level(2).xp);
    const s = site();
    const line = w.spawnWallLine('player', 'palisade', { ax: -6.5, az: 4.2, bx: -2.5, bz: 4.2 }, { construction: true });
    const gate2 = w.replaceWallSegmentWithGate(builtLine[1]?.id ?? builtLine[0].id);
    check('montee au niveau 2 : deverrouille aussitot (Maison, palissade, porte)', w.town.level === 2 && w.canStartConstruction('player', 'house') && !!s?.construction && line.length > 0 && !!gate2, { level: w.town.level, line: line.length, gate: !!gate2 });
    check('menu : les batiments achetables portent tous leur niveau requis', listBuyableBuildingIds().every((id: string) => typeof getBuilding(id).requiredTownLevel === 'number'));
  } finally {
    BUILDINGS.house.requiredTownLevel = saved.house;
    BUILDINGS.palisade.requiredTownLevel = saved.palisade;
    BUILDINGS.palisade_gate.requiredTownLevel = saved.gate;
  }
}

// ---- 10. Determinisme.
{
  const trace = () => {
    const w = new World(11); w.setMap(MAP);
    w.recruitHero('player', 0.5, 0.5); w.recruitHero('player', 2.5, 0.5);
    for (let i = 0; i < 4; i++) w.spawn('fantassin', 'enemy', 4.5 + i, 0.5);
    run(w, 15);
    return JSON.stringify([w.town, w.entities.map((e: any) => [e.id, +e.x.toFixed(5), +e.z.toFixed(5), +e.hp.toFixed(3), e.level])]);
  };
  check('determinisme : deux executions identiques (combat de deux Heros, XP de la ville)', trace() === trace());
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
