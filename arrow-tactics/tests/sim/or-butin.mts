// Tests cibles SANS NAVIGATEUR de l'or et des ressources au sol (2026-11-05 ; revus le 2026-11-23, G69 puis G70,
// decisions d'Antoine) : plus AUCUN tas au sol — ni or a la mort d'un ennemi (G69), ni butin de baril, ni or d'un camp
// nettoye (G70) — et rien n'est credite a la place ; le mecanisme des tas (World.resourcePiles, dropGold,
// dropResource, ordre pickup) n'existe plus. L'or EXTRAIT d'un gisement reste du cargo (minedGold -> depot). Restent
// aussi : experience de la ville, butin d'equipement, coffre d'un camp nettoye.
// ATTENTE ADAPTEE le 2026-11-23 (G70, tas au sol des barils et des camps retires, mecanisme des tas supprime) : les anciennes sections 1 a 3 (or ramasse au contact, ordre pickup sur l'or, Villageois)
// et le tas de bois de la section 4 sont retirees avec le mecanisme.
// Usage : node --import ../ts-register.mjs or-butin.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding } = await import(SRC + 'data/buildings.ts');
const { applyDamageToEntity } = await import(SRC + 'sim/damage.ts');
const { campSpecOf } = await import(SRC + 'run/camps.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };

function mk(obstacles: any[] = [], seed = 4) {
  const w = new World(seed);
  w.setMap({ name: 'test', version: 1, width: 40, height: 40, obstacles, playerUnits: [], enemyUnits: [] });
  w.spawnBuilding(getBuilding('townhall'), 'player', -6.5, -6.5, { kind: 'building', x: -6.5, z: -6.5, tilesX: 3, tilesZ: 3 }); // depot = Hotel de ville (2026-11-08)
  const hero = w.spawnHero('player', 0.5, 0.5, { xp: 0, level: 1, deaths: 0 });
  hero.order = { type: 'guard' };
  return { w, hero };
}

// ---- 1. Or EXTRAIT d'un gisement : cargo (minedGold), depot ; seul evenement de cargo : le depot.
{
  const { w, hero } = mk([{ kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: 3, cornerZ: -1, ore: 'gold' }]);
  const node = [...w.resourceNodes.values()].find((n: any) => n.resource === 'gold');
  w.issueCommand({ kind: 'harvest', entityIds: [hero.id], nodeId: node.id });
  let loot = 0; let deposited = 0; let mined = 0;
  for (let i = 0; i < 30 * 40; i++) {
    w.step(DT);
    mined = Math.max(mined, hero.cargo.minedGold);
    for (const ev of w.cargoEvents) { if (ev.type !== 'cargoDeposit') loot++; if (ev.type === 'cargoDeposit' && ev.resource === 'minedGold') deposited += ev.amount; }
  }
  check('or extrait d un gisement : va dans le cargo (minedGold, jusqu a 10), depose a l Hotel de ville (cargoDeposit minedGold), aucun autre evenement de cargo', mined === 10 && deposited >= 10 && loot === 0, { mined, deposited, loot });
}

// ---- Ennemis abattus (2026-11-23, G69, decision d'Antoine) : plus aucun or au sol ni credite. Mesure ISOLEE des
// recoltes : aucun Villageois, aucun Heros, aucune source, aucun point de collecte dans la scene. L'experience de la
// ville et le butin d'equipement restent.
{
  const w = new World(9);
  w.setMap({ name: 'kills', version: 1, width: 40, height: 40, obstacles: [], playerUnits: [], enemyUnits: [] });
  const kinds = ['fantassin', 'archer', 'mage', 'sentinel', 'oracle', 'vengeur', 'maraudeur', 'traqueur', 'feticheur', 'ravageur', 'colosse', 'razzieur'];
  const foes = kinds.map((u, i) => { const e = w.spawn(u, 'enemy', -12 + i * 2, 6); e.order = { type: 'guard' }; return e; });
  // Butin d'equipement verifie sur une table toujours tiree (coffre de petit camp, chance 1) posee sur un Maraudeur.
  const looter = foes[6]!; looter.lootTableId = 'camp_chest_small';
  const xp0 = w.town.xp;
  for (const e of foes) applyDamageToEntity(e, 1e6, 'physical');
  const cargo: string[] = [];
  for (let i = 0; i < 30 * 3; i++) { w.step(DT); for (const ev of w.cargoEvents) cargo.push(ev.type); }
  const items = w.itemDrops.filter((d: any) => !d.taken).length;
  check('12 ennemis de types differents abattus : aucun tas au sol (mecanisme absent), aucun evenement de credit ou de depot ; experience de la ville gagnee ; butin d equipement toujours lache (table forcee)',
    foes.every((e: any) => !e.alive) && w.resourcePiles === undefined && cargo.length === 0 && w.town.xp > xp0 && items >= 1 && w.lootEvents.length === 0,
    { tas: w.resourcePiles, cargo, xp: [xp0, w.town.xp], items });
}

// ---- Mecanisme des tas supprime (2026-11-23, G70) : aucune API de creation, aucun etat de tas.
{
  const { w, hero } = mk();
  const tas = { resourcePiles: (w as any).resourcePiles, dropGold: typeof (w as any).dropGold, dropResource: typeof (w as any).dropResource };
  check('plus de tas au sol : World sans resourcePiles, dropGold ni dropResource', tas.resourcePiles === undefined && tas.dropGold === 'undefined' && tas.dropResource === 'undefined' && !!hero, tas);
}

// ---- Barils (2026-11-23, G70) : toujours destructibles, plus aucun butin (ni tas, ni or, ni evenement de butin).
{
  const w = new World(11);
  w.setMap({ name: 'barils', version: 1, width: 40, height: 40, obstacles: [], playerUnits: [], enemyUnits: [] });
  const barrels = Array.from({ length: 30 }, (_, i) => w.addDestructible('barrel', -14.5 + (i % 10) * 3, -6.5 + Math.floor(i / 10) * 4));
  const xp0 = w.town.xp;
  const loot: any[] = []; const cargo: string[] = [];
  for (const b of barrels) applyDamageToEntity(b, 1e6, 'physical');
  for (let i = 0; i < 30 * 2; i++) { w.step(DT); loot.push(...w.lootEvents); for (const ev of w.cargoEvents) cargo.push(ev.type); }
  check('30 barils detruits : tous detruits (objet destructible conserve), aucun tas au sol, aucun butin (lootEvents vides), aucun credit, aucun item, pas d experience de la ville',
    barrels.every((b: any) => !b.alive) && (w as any).resourcePiles === undefined && loot.length === 0 && cargo.length === 0 && w.itemDrops.length === 0 && w.town.xp === xp0,
    { vivants: barrels.filter((b: any) => b.alive).length, loot, cargo, items: w.itemDrops.length, xp: [xp0, w.town.xp] });
}

// ---- Camp nettoye (2026-11-23, G70) : plus d'or au sol ni credite ; experience de la ville, coffre et son item conserves.
{
  const w = new World(5);
  w.setMap({ name: 'camp', version: 1, width: 60, height: 60, obstacles: [], playerUnits: [], enemyUnits: [] });
  const camp = w.addCamp(campSpecOf({ kind: 'raiders_small', x: 10.5, z: 10.5 }));
  const hero = w.spawnHero('player', -10.5, -10.5, { xp: 0, level: 1, deaths: 0 });
  hero.order = { type: 'guard' };
  const xp0 = w.town.xp;
  for (const id of camp.guardIds) applyDamageToEntity(w.getById(id)!, 1e6, 'physical');
  const campEvents: any[] = []; const cargo: string[] = [];
  for (let i = 0; i < 30; i++) { w.step(DT); campEvents.push(...w.campEvents); for (const ev of w.cargoEvents) cargo.push(ev.type); }
  const cleared = campEvents.filter((e) => e.type === 'campCleared');
  const chest = w.chests[0]!;
  w.issueCommand({ kind: 'openChest', entityIds: [hero.id], chestId: chest.id });
  let opened: any = null;
  for (let i = 0; i < 30 * 30 && !opened; i++) { w.step(DT); opened = w.heroEvents.find((e: any) => e.type === 'chestOpened') ?? null; for (const ev of w.cargoEvents) cargo.push(ev.type); }
  const drop = opened && opened.dropId !== null ? w.itemDrops[opened.dropId] : null;
  check('petit camp nettoye : un evenement campCleared sans or, aucun tas au sol, aucun credit ; experience de la ville gagnee ; coffre ouvert ensuite, un item d equipement pose devant lui',
    camp.state === 'cleared' && cleared.length === 1 && !('gold' in cleared[0]) && (w as any).resourcePiles === undefined && cargo.length === 0 && w.town.xp > xp0 && chest.opened && !!drop && drop.itemId === opened.itemId,
    { state: camp.state, cleared, cargo, xp: [xp0, w.town.xp], opened, drop });
}

console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
