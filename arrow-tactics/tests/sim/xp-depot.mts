// Tests cibles SANS NAVIGATEUR de l'XP de la ville au depot (2026-11-30, demande d'Antoine : « chaque fois qu'un
// villageois pose 10 de ressource au dépôt, la ville prend 1 xp »). Regle (sim/town.ts, depositTownXpSystem) : 1 XP par
// tranche de 10 unites deposees par un Villageois du joueur, reste garde d'un depot a l'autre, ni le Heros ni un autre
// camp ; montee de niveau de la ville ; branchement dans le pas du monde (depot reel d'un Villageois).
// Usage : node tests/run-sim.mjs xp-depot (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { createTownProgress, depositTownXpSystem } = await import(SRC + 'sim/town.ts');
const { TOWN_XP_DEPOSIT_UNITS } = await import(SRC + 'data/hero.ts');
const { getBuilding } = await import(SRC + 'data/buildings.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };

check('regle : 1 XP par 10 ressources deposees', TOWN_XP_DEPOSIT_UNITS === 10);

// ---- 1. Regle seule.
{
  const w = new World(3);
  const v = w.spawn('villageois', 'player', 0.5, 0.5);
  const hero = w.spawnHero('player', 2.5, 0.5, { xp: 0, level: 1, deaths: 0 });
  const foe = w.spawn('villageois', 'enemy', 4.5, 0.5);
  const lookup = (id: number) => w.getById(id);
  const dep = (entityId: number, amount: number, resource = 'wood') => ({ type: 'cargoDeposit', entityId, resource, amount, remaining: 0, auto: true });
  const town = createTownProgress();
  const heroEvents: any[] = [], townEvents: any[] = [];
  let rest = depositTownXpSystem([dep(v.id, 7)], lookup, 0, town, w.entities, heroEvents, townEvents);
  check('Villageois : 7 deposes -> 0 XP, reste 7', town.xp === 0 && rest === 7, { xp: town.xp, rest });
  rest = depositTownXpSystem([dep(v.id, 7, 'stone')], lookup, rest, town, w.entities, heroEvents, townEvents);
  check('puis 7 de pierre -> 1 XP, reste 4 (toutes ressources, reste garde)', town.xp === 1 && rest === 4, { xp: town.xp, rest });
  rest = depositTownXpSystem([dep(hero.id, 10), dep(foe.id, 10)], lookup, rest, town, w.entities, heroEvents, townEvents);
  check('Heros et Villageois ennemi : aucune XP', town.xp === 1 && rest === 4, { xp: town.xp, rest });
  rest = depositTownXpSystem([dep(v.id, 26, 'food')], lookup, rest, town, w.entities, heroEvents, townEvents);
  check('26 de nourriture d’un coup (+ reste 4) -> 3 XP de plus, reste 0', town.xp === 4 && rest === 0, { xp: town.xp, rest });
  rest = depositTownXpSystem([{ type: 'cargoLost', entityId: v.id, resource: 'wood', amount: 10 } as any], lookup, rest, town, w.entities, heroEvents, townEvents);
  check('cargo perdu (pas un depot) : rien', town.xp === 4 && rest === 0);
  const t2 = createTownProgress();
  const ev2: any[] = [];
  depositTownXpSystem([dep(v.id, 500)], lookup, 0, t2, w.entities, [], ev2);
  check('500 deposes -> 50 XP : la ville passe au niveau 2 (evenement levelUp)', t2.xp === 50 && t2.level === 2 && ev2.some((e) => e.type === 'levelUp' && e.level === 2), { xp: t2.xp, level: t2.level });
}

// ---- 2. Dans le monde : un vrai depot de Villageois a l'Hotel de ville.
{
  const w = new World(5);
  const hall = w.spawnBuilding(getBuilding('townhall'), 'player', 0.5, 0.5);
  const v = w.spawn('villageois', 'player', 3.2, 0.5);
  v.cargo!.wood = 10;
  w.issueCommand({ kind: 'deposit', entityIds: [v.id], targetEntityId: hall.id } as any);
  let deposits = 0;
  for (let i = 0; i < 30 * 8 && w.town.xp === 0; i++) { w.step(DT); deposits += w.cargoEvents.filter((e: any) => e.type === 'cargoDeposit').length; }
  check('Villageois qui depose 10 bois a l’Hotel de ville : la ville gagne 1 XP', w.town.xp === 1 && deposits >= 1 && v.cargo!.wood === 0, { xp: w.town.xp, deposits, cargo: v.cargo });
  w.clear(5);
  check('nouvelle partie : XP de la ville a 0', w.town.xp === 0);
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
