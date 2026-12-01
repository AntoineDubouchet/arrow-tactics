// Tests cibles SANS NAVIGATEUR de la Baliste « tir brutal » et constructible (2026-12-01, decisions d'Antoine, valeurs
// PROVISOIRES) : un carreau toutes les 5 s, 60 degats + 10 % par rang ; la cible touchee est etourdie 0,5 s + 0,05 s
// par rang (ni deplacement, ni attaque, ni capacite) ; une recharge PAR Baliste ; talents « Tir rapide » et
// « Mitraillette » retires et rembourses ; Baliste au menu Construire ; defaite et retour du Heros a l'Hotel de ville
// (la Baliste pour un camp sans Hotel de ville) ; rang commun a toutes les Balistes (une amelioration a la fois, PV de
// toutes).
// Usage : node tests/run-sim.mjs baliste-brutale (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { DEFAULT_MAP } = await import(SRC + 'config/mapDef.ts');
const { getBuilding, listBuyableBuildingIds } = await import(SRC + 'data/buildings.ts');
const { BUILDING_UPGRADE_SECONDS } = await import(SRC + 'data/production.ts');
const C = await import(SRC + 'config/constants.ts');
const { TALENTS } = await import(SRC + 'data/talents.ts');
const { REMOVED_TALENT_REFUNDS, stripRemovedTalents, DEFAULT_META_PROGRESS } = await import(SRC + 'run/metaProgress.ts');
const { effectivePlayerArrowCooldown, effectivePlayerArrowDamage, effectivePlayerArrowStun } = await import(SRC + 'run/ballistaStats.ts');
const { playerArrowCooldown, playerArrowInFlight } = await import(SRC + 'sim/playerArrow.ts');
const { applyDamageToEntity } = await import(SRC + 'sim/damage.ts');
const { createNewRun } = await import(SRC + 'run/runState.ts');
const PO = await import(SRC + 'run/productionOrders.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
const steps = (w: any, seconds: number, each?: () => void) => { for (let t = 0; t < seconds - 1e-9; t += DT) { w.step(DT); each?.(); } };
const progressAt = (level: number) => ({ talents: { ...DEFAULT_META_PROGRESS, unlockedTalents: [], claimedWaveRewards: [] }, upgrades: level > 0 ? { ballista: level } : {} });
const box = (x: number, z: number, n = 1) => ({ kind: 'building', x, z, tilesX: n, tilesZ: n });
const world = () => { const w = new World(7); w.setMap(DEFAULT_MAP); return w; };
const tough = (e: any) => { e.stats.maxHp = 1e7; e.hp = 1e7; return e; };
// Cible immobile (un ennemi part de lui-meme a l'assaut).
const rooted = (e: any) => { e.stats.moveSpeed = 0; return e; };

// ---- 1. Valeurs : tir brutal, etourdissement par rang, Baliste constructible, talents retires.
{
  const dmg = [0, 9].map((l) => effectivePlayerArrowDamage(progressAt(l)));
  const stun = [0, 1, 9].map((l) => effectivePlayerArrowStun(progressAt(l)));
  check('tir brutal : recharge 5 s, 60 degats au N1 (114 au N10), etourdissement 0,5 s au N1, 0,55 au N2, 0,95 au N10',
    C.PLAYER_ARROW_COOLDOWN === 5 && effectivePlayerArrowCooldown() === 5 && dmg[0] === 600 && dmg[1] === 1140 && stun[0] === 0.5 && stun[1] === 0.55 && stun[2] === 0.95, { dmg, stun });
  const b = getBuilding('ballista');
  check('Baliste au menu Construire : 30 or, 20 bois, 50 pierre, ville niveau 1, emprise 2,4 cases',
    listBuyableBuildingIds().includes('ballista') && b.cost === 30 && b.resourceCost?.wood === 20 && b.resourceCost?.stone === 50 && b.requiredTownLevel === 1 && b.footprintTilesX === 2.4 && b.footprintTilesZ === 2.4, { cost: b.cost, res: b.resourceCost });
  const { unlockedTalents, talentPoints } = stripRemovedTalents(['or_depart', 'tir_rapide', 'mitraillette', 'reflexes_fantassin'], 0);
  check('talents « Tir rapide » et « Mitraillette » retires de l arbre et rembourses (1 + 2 points), les autres gardes',
    !('tir_rapide' in TALENTS) && !('mitraillette' in TALENTS) && REMOVED_TALENT_REFUNDS.tir_rapide === 1 && REMOVED_TALENT_REFUNDS.mitraillette === 2 && unlockedTalents.join(',') === 'or_depart,reflexes_fantassin' && talentPoints === 3, { unlockedTalents, talentPoints });
}

// ---- 2. Carreau : degats et etourdissement de la cible, tireur dans l'evenement.
{
  const w = world();
  const foe = rooted(tough(w.spawn('fantassin', 'enemy', 6, 0.5)));
  const before = foe.hp;
  const fired = w.fireArrowVolley([{ originX: 0, originZ: 0.5, targetX: 6, targetZ: 0.5, damage: 600, stunSeconds: 0.55 }], 5, C.PLAYER_ARROW_SPEED, 41);
  const events: any[] = [];
  steps(w, 1, () => events.push(...w.playerArrowEvents));
  const hit = events.find((e) => e.hit);
  check('carreau : la cible perd 600 PV internes (60 affiches) ; evenement avec le tireur (41) et l etourdissement (0,55 s)',
    fired && !!hit && hit.targetId === foe.id && hit.shooterId === 41 && hit.stunSeconds === 0.55 && before - foe.hp === 600, { hit, lost: before - foe.hp });
  check('la cible a ete etourdie puis l etourdissement s est ecoule (decompte du pas de mouvement)', foe.stunTimer >= 0 && foe.stunTimer < 0.55, { stun: foe.stunTimer });
  const w2 = world();
  const foe2 = rooted(tough(w2.spawn('fantassin', 'enemy', 6, 0.5)));
  w2.fireArrowVolley([{ originX: 0, originZ: 0.5, targetX: 6, targetZ: 0.5, damage: 600, stunSeconds: 0.55 }], 5, C.PLAYER_ARROW_SPEED, 41);
  let stunAtHit = -1;
  for (let t = 0; t < 30 && stunAtHit < 0; t++) { w2.step(DT); if (w2.playerArrowEvents.some((e: any) => e.hit)) stunAtHit = foe2.stunTimer; }
  check('au pas de l impact : etourdie entre 0,5 et 0,55 s', stunAtHit > 0.5 - 1e-9 && stunAtHit <= 0.55 + 1e-9, { stunAtHit });
  const w3 = world();
  const weak = rooted(w3.spawn('fantassin', 'enemy', 6, 0.5));
  weak.hp = 100;
  const ev3: any[] = [];
  w3.fireArrowVolley([{ originX: 0, originZ: 0.5, targetX: 6, targetZ: 0.5, damage: 600, stunSeconds: 0.55 }], 5, C.PLAYER_ARROW_SPEED, 9);
  steps(w3, 1, () => ev3.push(...w3.playerArrowEvents));
  check('cible tuee par le carreau : pas d etourdissement annonce', !weak.alive && ev3.some((e) => e.hit && e.stunSeconds === 0), ev3);
}

// ---- 3. Etourdie : ne bouge pas, n'attaque pas, puis reprend.
{
  const w = world();
  const u = tough(w.spawn('fantassin', 'player', -6, 0.5));
  w.issueCommand({ kind: 'move', entityIds: [u.id], x: 6, z: 0.5 });
  steps(w, 0.5);
  const x0 = u.x, z0 = u.z;
  u.stunTimer = 0.5;
  steps(w, 0.45);
  const still = Math.hypot(u.x - x0, u.z - z0);
  steps(w, 1);
  const moved = Math.hypot(u.x - x0, u.z - z0);
  check('deplacement : immobile pendant l etourdissement (0,45 s), reprend ensuite son ordre', still < 1e-6 && moved > 0.5 && u.order.type === 'move', { still, moved, order: u.order.type });

  const w2 = world();
  const attacker = tough(w2.spawn('fantassin', 'enemy', 0.5, 0.5));
  const dummy = tough(w2.spawn('fantassin', 'player', 1.4, 0.5));
  dummy.stats.damage = 0;
  let firstHit = false;
  for (let t = 0; t < 30 * 6 && !firstHit; t++) { w2.step(DT); firstHit = dummy.hp < 1e7; }
  attacker.stunTimer = 1;
  const hp0 = dummy.hp;
  steps(w2, 0.95);
  const hpStunned = dummy.hp;
  steps(w2, 3);
  check('combat : aucun coup pendant l etourdissement (1 s), les coups reprennent ensuite', firstHit && hpStunned === hp0 && dummy.hp < hp0,{ firstHit, hp0, hpStunned, after: dummy.hp });
}

// ---- 4. Recharge PAR Baliste.
{
  const w = world();
  const shot = (shooter: number) => w.fireArrowVolley([{ originX: 0, originZ: 0, targetX: 3, targetZ: 0, damage: 1, stunSeconds: 0 }], 5, C.PLAYER_ARROW_SPEED, shooter);
  const a1 = shot(1), a2 = shot(1), b1 = shot(2);
  check('deux Balistes : chacune tire ; la meme ne retire pas pendant sa recharge', a1 && !a2 && b1 && playerArrowCooldown(w.playerArrow, 1) === 5 && playerArrowCooldown(w.playerArrow, 2) === 5 && playerArrowInFlight(w.playerArrow, 1) && playerArrowInFlight(w.playerArrow, 2));
  steps(w, 4.9);
  const early = shot(1);
  steps(w, 0.2);
  check('recharge de 5 s : refuse a 4,9 s, accepte apres 5 s ; une Baliste jamais tiree est prete (0 s)', !early && shot(1) && playerArrowCooldown(w.playerArrow, 3) === 0 && !playerArrowInFlight(w.playerArrow, 3));
}

// ---- 5. Defaite et retour du Heros : l'Hotel de ville.
{
  const w = world();
  const th = w.spawnBuilding(getBuilding('townhall'), 'player', 10, 10, box(10, 10, 4));
  const b = w.spawnBuilding(getBuilding('ballista'), 'player', -10, -10, box(-10, -10));
  check('camp intact : pas de defaite', !w.isBaseLost('player'));
  applyDamageToEntity(b, 1e7); w.step(DT);
  check('Baliste detruite, Hotel de ville debout : la partie continue', !b.alive && !w.isBaseLost('player'));
  const hero = w.spawnHero('player', -6, -6, { xp: 0, level: 1, deaths: 0 });
  applyDamageToEntity(hero, 1e7); w.step(DT);
  let back = false;
  for (let t = 0; t < 30 * 120 && !back; t++) { w.step(DT); back = hero.alive; }
  check('Heros mort : il revient pres de l Hotel de ville', back && Math.hypot(hero.x - th.x, hero.z - th.z) < 6, { back, at: [hero.x, hero.z] });
  applyDamageToEntity(th, 1e7); w.step(DT);
  check('Hotel de ville detruit : defaite', !th.alive && w.isBaseLost('player'));

  const w2 = world();
  const b2 = w2.spawnBuilding(getBuilding('ballista'), 'player', 0.5, 0.5, box(0.5, 0.5));
  applyDamageToEntity(b2, 1e7); w2.step(DT);
  check('camp sans Hotel de ville (« Tester le scénario ») : la Baliste detruite reste la defaite', w2.isBaseLost('player'));
}

// ---- 6. Rang commun : une amelioration a la fois, PV de toutes les Balistes.
{
  const w = world();
  const run = createNewRun();
  run.gold = 1000; run.resources.stone = 1000;
  const progress = { talents: progressAt(0).talents, upgrades: run.upgrades };
  const ledger = new Map();
  const first = w.spawnBuilding(getBuilding('ballista'), 'player', 0.5, 0.5, box(0.5, 0.5));
  const built = w.spawnBuilding(getBuilding('ballista'), 'player', 8.5, 0.5, box(8.5, 0.5));
  while (w.town.level < 2) w.addTownXp(10);
  const order = PO.queueBallistaUpgradeOrder(run, w, ledger, built);
  const second = PO.queueBallistaUpgradeOrder(run, w, ledger, first);
  check('amelioration commandee depuis une Baliste construite : la Baliste de depart ne peut pas en commander une seconde', typeof order === 'number' && second === null && PO.isAnyBallistaUpgradePending(w, 'player'));
  const done: any[] = [];
  steps(w, BUILDING_UPGRADE_SECONDS + 0.1, () => done.push(...PO.completeOrders(run, progress, w, ledger, w.productionUpgradeEvents, () => undefined)));
  check('rang N2 : niveau de run 1, PV max 690 pour les DEUX Balistes', run.upgrades.ballista === 1 && first.stats.maxHp === 6900 && built.stats.maxHp === 6900 && done.some((c) => c.kind === 'ballistaUpgrade'), { a: first.stats.maxHp, b: built.stats.maxHp });
}

console.log(failures ? `\n${failures} ECHEC(S)` : '\nTous les controles passent.');
if (failures) process.exit(1);
