// Tests cibles SANS NAVIGATEUR de l'amelioration « Pieux defensifs » (2026-11-24, G72, data/walls.ts WALL_SPIKES,
// sim/systems/wallSpikes.ts) : donnees centralisees ; recherche depuis une palissade ou une porte batie, payee une
// fois, une seule a la fois, annulable (rembourse), acquise au bout de 60 s de simulation, une fois par partie ;
// degats : 4 affiches par seconde et par ennemi au contact du cote exterieur seulement, jamais doubles a la
// jonction de deux pieces, intervalle non contournable en sortant de la zone, allies epargnes, porte ouverte et
// chantier inoffensifs, mur detruit inoffensif, murs sans PV supplementaires ; mort par les pieux : experience de
// la ville une fois, butin d'equipement, aucun or.
// Usage : node --import ../ts-register.mjs pieux-defensifs.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { HP_PER_PIP } = await import(SRC + 'config/constants.ts');
const { WALL_SPIKES, getWallType } = await import(SRC + 'data/walls.ts');
const { getTechnology, technologiesAt } = await import(SRC + 'data/technologies.ts');
const { wallOutwardSide } = await import(SRC + 'core/wallLine.ts');
const { isWallSpikeArmed, touchesWallSpikes } = await import(SRC + 'sim/systems/wallSpikes.ts');
const { createNewRun } = await import(SRC + 'run/runState.ts');
const { queueTechnologyOrder, queueUnitOrder, cancelOrder, cancelTownResearch, townResearchOrder, completeOrders, isTechnologyPending } = await import(SRC + 'run/productionOrders.ts');
const { getBuilding } = await import(SRC + 'data/buildings.ts');
const { PRODUCTION_QUEUE_MAX, unitProductionSeconds } = await import(SRC + 'data/production.ts');
const { isTechnologyAcquired } = await import(SRC + 'run/technologies.ts');
const { applyDamageToEntity } = await import(SRC + 'sim/damage.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
const flatMap = (size = 48) => ({ name: 'test', version: 1, width: size, height: size, obstacles: [], playerUnits: [], enemyUnits: [] });
const INTERIOR = { x: 0, z: 0 };
const rule = () => ({ damage: WALL_SPIKES.damagePerSecond * WALL_SPIKES.hitInterval, interval: WALL_SPIKES.hitInterval, reach: WALL_SPIKES.reach, interior: { ...INTERIOR } });
const HW = getWallType('palisade').halfWidth;
/** Unite immobile et inoffensive (elle ne vise ni ne frappe rien). */
function dummy(w: any, unitId: string, team: string, x: number, z: number): any {
  const e = w.spawn(unitId, team, x, z);
  e.stats = { ...e.stats, moveSpeed: 0, aggroRange: 0, damage: 0, maxHp: 100000 };
  e.hp = 100000;
  e.order = { type: 'guard' };
  return e;
}
const run = (w: any, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds * 30); i++) { each?.(); w.step(DT); } };

// ---- 1. Donnees.
{
  const def = getTechnology(WALL_SPIKES.techId);
  check('donnees centralisees : cout 300 bois, 200 pierre, 150 or ; 60 s ; 4 degats affiches par seconde ; technologie proposee par la palissade ET par la porte, par aucun autre batiment',
    def.resourceCost.wood === 300 && def.resourceCost.stone === 200 && def.goldCost === 150 && def.seconds === 60 && WALL_SPIKES.damagePerSecond === 4 * HP_PER_PIP && def.effects.length === 0
    && technologiesAt('palisade').some((t: any) => t.id === def.id) && technologiesAt('palisade_gate').some((t: any) => t.id === def.id) && !['forge', 'barracks', 'townhall', 'house'].some((b) => technologiesAt(b).some((t: any) => t.id === def.id)),
    { cout: [def.resourceCost, def.goldCost], s: def.seconds });
}

// ---- 2. Recherche de la VILLE (2026-11-25) : globale a la partie, hors de toute file de batiment.
// ATTENTE ADAPTEE le 2026-11-25 : avant, la recherche etait dans la file de la piece de mur d'ou elle etait lancee
// (annulation par cancelOrder sur cette piece, perdue avec elle). Elle est maintenant portee par le monde
// (World.townResearch) : memes cout, duree, paiement unique et achevement unique.
{
  const w = new World(3);
  w.setMap(flatMap());
  const pieces = w.spawnWallLine('player', 'palisade', { ax: -6, az: 8, bx: 6, bz: 8 }, { gates: [2] });
  const site = w.spawnWallLine('player', 'palisade', { ax: -6, az: 12, bx: -2, bz: 12 }, { construction: true })[0];
  const hallDef = getBuilding('townhall');
  const hall = w.spawnBuilding(hallDef, 'player', 0, -6, { kind: 'building', x: 0, z: -6, tilesX: hallDef.footprintTilesX, tilesZ: hallDef.footprintTilesZ });
  const houseDef = getBuilding('house');
  for (let i = 0; i < 2; i++) w.spawnBuilding(houseDef, 'player', -12.5 + i * 4, -12.5, { kind: 'building', x: -12.5 + i * 4, z: -12.5, tilesX: houseDef.footprintTilesX, tilesZ: houseDef.footprintTilesZ });
  w.step(DT);
  const seg = pieces[0], gate = pieces[2], other = pieces[4];
  const r = createNewRun();
  r.gold = 400; r.resources.wood = 700; r.resources.stone = 500; r.resources.food = 1000;
  const ledger = new Map();
  const stock = () => [r.resources.wood, r.resources.stone, r.gold];
  const progression = { talents: {} as any, upgrades: r.upgrades } as any;
  const poor = createNewRun(); poor.gold = 149; poor.resources.wood = 300; poor.resources.stone = 200;
  const refusedPoor = queueTechnologyOrder(poor, w, new Map(), seg, 0, WALL_SPIKES.techId);
  const refusedSite = queueTechnologyOrder(r, w, ledger, site, 0, WALL_SPIKES.techId);
  const refusedHall = queueTechnologyOrder(r, w, ledger, hall, 0, WALL_SPIKES.techId);
  // Achats SIMULTANES : quatre demandes au meme pas (meme piece, autre piece, porte, meme piece encore).
  const first = queueTechnologyOrder(r, w, ledger, seg, 0, WALL_SPIKES.techId);
  const afterFirst = stock();
  const second = queueTechnologyOrder(r, w, ledger, other, 0, WALL_SPIKES.techId);
  const third = queueTechnologyOrder(r, w, ledger, gate, 0, WALL_SPIKES.techId);
  const again = queueTechnologyOrder(r, w, ledger, seg, 0, WALL_SPIKES.techId);
  const inNoQueue = w.entities.every((e: any) => e.productionOrders.length === 0);
  check('achat : refuse sans les ressources, sur un chantier et depuis l Hotel de ville (pas un site de lancement) ; accepte sur une palissade batie, paye une fois (300 bois, 200 pierre, 150 or) ; achats simultanes (meme piece, autre piece, porte) : une seule recherche, un seul paiement',
    refusedPoor === null && refusedSite === null && refusedHall === null && first !== null && JSON.stringify(afterFirst) === '[400,300,250]' && second === null && third === null && again === null && JSON.stringify(stock()) === '[400,300,250]'
    && isTechnologyPending(w, WALL_SPIKES.techId) && w.townResearch.length === 1 && ledger.size === 1,
    { afterFirst, apres: stock(), recherches: w.townResearch.length });
  check('la recherche est portee par la ville : dans la file d aucun batiment (ni la piece de mur, ni l Hotel de ville) ; etat unique lu par toutes les fiches (townResearchOrder)',
    inNoQueue && townResearchOrder(w, WALL_SPIKES.techId)?.id === first && townResearchOrder(w, 'forge_weapons') === null, { inNoQueue });

  // Annulation depuis une AUTRE fiche (porte, Hotel de ville : meme appel, sans batiment) : rembourse une fois.
  for (let i = 0; i < 30 * 5; i++) w.step(DT);
  const wrongWay = cancelOrder(r, w, ledger, seg.id, first);
  const cancelled = cancelTownResearch(r, w, ledger, first);
  const refunded = stock();
  const cancelledTwice = cancelTownResearch(r, w, ledger, first);
  check('annulation depuis une autre fiche : or et stock rendus en entier, une seule fois (seconde annulation refusee, rien de plus rendu) ; plus aucune recherche en cours ; la file de la piece de lancement n y est pour rien',
    wrongWay === false && cancelled === true && JSON.stringify(refunded) === '[700,500,400]' && cancelledTwice === false && JSON.stringify(stock()) === '[700,500,400]' && !isTechnologyPending(w, WALL_SPIKES.techId) && w.townResearch.length === 0 && ledger.size === 0,
    { refunded, apres: stock() });

  // Relance depuis la PORTE ; l'Hotel de ville recrute des Villageois pendant ce temps.
  const fromGate = queueTechnologyOrder(r, w, ledger, gate, 0, WALL_SPIKES.techId);
  const paidAgain = stock();
  const villagers: (number | null)[] = [];
  for (let i = 0; i < PRODUCTION_QUEUE_MAX; i++) villagers.push(queueUnitOrder(r, w, ledger, hall, 0, 'villageois'));
  const overflow = queueUnitOrder(r, w, ledger, hall, 0, 'villageois');
  const hallQueue = hall.productionOrders.map((o: any) => o.kind);
  // Achevement apres 60 s de simulation ; la piece de LANCEMENT (la porte) est detruite a 10 s.
  const done: any[] = []; let t = 0; let doneAt = -1; let firstVillagerAt = -1; let spawned = 0; let remainingAtKill = -1; let stockAtKill: number[] = [];
  const hp0 = pieces.filter((p: any) => p !== gate).map((p: any) => [p.hp, p.stats.maxHp]);
  for (let i = 0; i < 30 * 62 && doneAt < 0; i++) {
    if (i === 30 * 10) { applyDamageToEntity(gate, 1e9, 'physical'); }
    w.step(DT); t += DT;
    if (i === 30 * 10 + 5) { remainingAtKill = townResearchOrder(w, WALL_SPIKES.techId)?.remaining ?? -1; stockAtKill = stock(); }
    if (w.productionSpawnEvents.length > 0) { spawned += w.productionSpawnEvents.length; if (firstVillagerAt < 0) firstVillagerAt = t; for (const ev of w.productionSpawnEvents) w.spawn(ev.unitId, ev.team, ev.x, ev.z); }
    const c = completeOrders(r, progression, w, ledger, w.productionUpgradeEvents, null, () => undefined);
    if (c.length > 0) { done.push(...c); doneAt = t; }
  }
  check('Hotel de ville : la recherche n occupe aucune place de sa file (' + PRODUCTION_QUEUE_MAX + ' Villageois acceptes pendant la recherche, le suivant refuse par la file pleine) et ne la retarde pas (premier Villageois sorti a sa duree de production, recherche en cours)',
    fromGate !== null && JSON.stringify(paidAgain) === '[400,300,250]' && villagers.every((v) => v !== null) && overflow === null && hallQueue.length === PRODUCTION_QUEUE_MAX && hallQueue.every((k: string) => k === 'unit')
    && Math.abs(firstVillagerAt - unitProductionSeconds('villageois')) < 0.1 && firstVillagerAt < doneAt && spawned >= 2,
    { hallQueue, premierVillageois: +firstVillagerAt.toFixed(2), duree: unitProductionSeconds('villageois'), sortis: spawned });
  check('mur detruit pendant la recherche (la porte d ou elle a ete lancee, a 10 s) : la recherche continue (il reste ~50 s), rien n est perdu ni rendu',
    !gate.alive && Math.abs(remainingAtKill - (60 - 10 - 6 * DT)) < 0.1 && JSON.stringify(stockAtKill) === '[400,300,250]', { porteVivante: gate.alive, reste: +remainingAtKill.toFixed(2), stockAtKill });
  const acquired = isTechnologyAcquired(r.upgrades, WALL_SPIKES.techId);
  const afterDone = queueTechnologyOrder(r, w, ledger, seg, 0, WALL_SPIKES.techId);
  const cancelAfterDone = cancelTownResearch(r, w, ledger, fromGate);
  // Meme fin presentee une seconde fois a l'orchestration : rien de plus.
  const replay = completeOrders(r, progression, w, ledger, [{ kind: 'townResearch', orderId: fromGate, techId: WALL_SPIKES.techId }], null, () => undefined);
  check('achevement : acquise au bout de 60 s de simulation (ni avant, ni deux fois), une seule fin de recherche, malgre la piece de lancement detruite ; ensuite ni achat ni annulation (aucun remboursement apres coup) ; PV des autres murs inchanges',
    Math.abs(doneAt - 60) < 0.1 && done.length === 1 && done[0].kind === 'research' && done[0].techId === WALL_SPIKES.techId && acquired && afterDone === null && cancelAfterDone === false && replay.length === 0
    && w.townResearch.length === 0 && r.upgrades[WALL_SPIKES.techId] === 1 && JSON.stringify(stock()) === '[400,300,250]'
    && JSON.stringify(pieces.filter((p: any) => p !== gate).map((p: any) => [p.hp, p.stats.maxHp])) === JSON.stringify(hp0), { doneAt: +doneAt.toFixed(2), done, niveau: r.upgrades[WALL_SPIKES.techId] });

  // Nouvelle partie : monde vide (recherche en cours comprise), run neuve.
  const w2 = new World(4);
  w2.setMap(flatMap());
  const p2 = w2.spawnWallLine('player', 'palisade', { ax: -6, az: 8, bx: 6, bz: 8 }, {});
  w2.step(DT);
  const r2 = createNewRun(); r2.gold = 400; r2.resources.wood = 700; r2.resources.stone = 500;
  const pending2 = queueTechnologyOrder(r2, w2, new Map(), p2[0], 0, WALL_SPIKES.techId);
  w2.clear(5);
  check('nouvelle partie : la recherche en cours disparait avec le monde (World.clear), la run neuve n a pas l amelioration',
    pending2 !== null && w2.townResearch.length === 0 && !isTechnologyPending(w2, WALL_SPIKES.techId) && !isTechnologyAcquired(createNewRun().upgrades, WALL_SPIKES.techId));
}

// ---- 3. Degats au contact. Mur est-ouest a z = 8 (le camp est au sud... interieur (0, 0) : l'exterieur est z > 8).
{
  const w = new World(5);
  w.setMap(flatMap());
  const pieces = w.spawnWallLine('player', 'palisade', { ax: -6, az: 8, bx: 6, bz: 8 });
  const sideOf = wallOutwardSide(pieces[0].wall, INTERIOR);
  const foe = dummy(w, 'maraudeur', 'enemy', -4.8, 8 + HW + 0.5);
  const r = foe.stats.radius;
  foe.z = foe.prevZ = 8 + HW + r + 0.02;                              // colle au mur, dehors
  const inside = dummy(w, 'maraudeur', 'enemy', 0.6, 8 - HW - r - 0.02);   // colle au mur, DEDANS
  const far = dummy(w, 'maraudeur', 'enemy', 3.6, 8 + WALL_SPIKES.reach + r + 0.25); // dehors, hors de portee des pieux
  const ally = dummy(w, 'fantassin', 'player', -1.2, 8 + HW + 0.5);
  ally.z = ally.prevZ = 8 + HW + ally.stats.radius + 0.02;
  // Jonction de deux pieces (x = -3,6 pour 5 segments de 2,4) : meme cadence.
  const joint = dummy(w, 'maraudeur', 'enemy', pieces[0].wall.bx, 8 + HW + r + 0.02);
  // Sans la regle : rien.
  run(w, 1);
  const none = 100000 - foe.hp;
  w.wallSpikes = rule();
  const hp0 = { foe: foe.hp, inside: inside.hp, far: far.hp, ally: ally.hp, joint: joint.hp };
  const wall0 = pieces.map((p: any) => p.hp);
  run(w, 10);
  const lost = { foe: hp0.foe - foe.hp, inside: hp0.inside - inside.hp, far: hp0.far - far.hp, ally: hp0.ally - ally.hp, joint: hp0.joint - joint.hp };
  const perSecond = lost.foe / HP_PER_PIP / 10;
  check('contact : sans la regle aucun degat ; avec : 4 degats affiches par seconde sur l ennemi colle au mur dehors (20 impacts de 2 en 10 s) ; rien sur l ennemi colle au mur DEDANS, sur l ennemi hors de portee des pieux, sur l allie au contact ; ennemi a la JONCTION de deux pieces : meme cadence, jamais le double ; PV du mur inchanges',
    none === 0 && sideOf !== 0 && perSecond === 4 && lost.inside === 0 && lost.far === 0 && lost.ally === 0 && lost.joint === lost.foe && touchesWallSpikes(pieces[0].wall, rule(), joint.x, joint.z, r) && touchesWallSpikes(pieces[1].wall, rule(), joint.x, joint.z, r)
    && JSON.stringify(pieces.map((p: any) => p.hp)) === JSON.stringify(wall0), { lost, parSeconde: perSecond });
}

// ---- 3 bis. Cote exterieur : independant du sens dans lequel la ligne a ete tracee (lignes du joueur).
{
  const w = new World(4);
  w.setMap(flatMap());
  const east = w.spawnWallLine('player', 'palisade', { ax: 10, az: -3, bx: 10, bz: 3 });   // tracee du nord au sud
  const west = w.spawnWallLine('player', 'palisade', { ax: -10, az: 3, bx: -10, bz: -3 }); // tracee du sud au nord
  const rev = w.spawnWallLine('player', 'palisade', { ax: 14, az: 3, bx: 14, bz: -3 });    // meme cote que east, sens inverse
  const p = rule();
  const out = (list: any[], x: number) => list.every((e: any) => touchesWallSpikes(e.wall, p, x, (e.wall.az + e.wall.bz) / 2, 0.05));
  check('cote exterieur stable : une ligne a l est du camp a ses pieux a l est, une ligne a l ouest a l ouest, quel que soit le sens du trace (A -> B ou B -> A) ; jamais du cote du camp',
    out(east, 10.5) && !out(east, 9.5) && out(west, -10.5) && !out(west, -9.5) && out(rev, 14.5) && !out(rev, 13.5) && wallOutwardSide(east[0].wall, INTERIOR) === -wallOutwardSide(rev[0].wall, INTERIOR));
}

// ---- 4. Intervalle non contournable : l'ennemi sort de la zone et y rentre a chaque pas.
{
  const w = new World(6);
  w.setMap(flatMap());
  w.spawnWallLine('player', 'palisade', { ax: -6, az: 8, bx: 6, bz: 8 });
  w.wallSpikes = rule();
  const foe = dummy(w, 'maraudeur', 'enemy', 0.6, 12);
  const near = 8 + HW + foe.stats.radius + 0.02;
  let i = 0;
  run(w, 10, () => { const z = i++ % 2 === 0 ? near : 14; foe.z = foe.prevZ = z; });
  const lost = (100000 - foe.hp) / HP_PER_PIP;
  // Cadence d'ordonnancement : dans la zone un pas sur deux, l'impact suivant attend au plus un pas de plus.
  check('sortir et rentrer a chaque pas : jamais plus d impacts qu en restant dans la zone (au plus 4 degats affiches par seconde)', lost > 20 && lost <= 40 + 1e-9, { degats10s: lost });
}

// ---- 5. Porte, chantier, mur detruit.
{
  const w = new World(7);
  w.setMap(flatMap());
  const pieces = w.spawnWallLine('player', 'palisade', { ax: -6, az: 8, bx: 6, bz: 8 }, { gates: [2] });
  const site = w.spawnWallLine('player', 'palisade', { ax: 8, az: 8, bx: 10.4, bz: 8 }, { construction: true })[0];
  w.step(DT);
  w.wallSpikes = rule();
  const gate = pieces[2];
  const mid = { x: (gate.wall.ax + gate.wall.bx) / 2 };
  const foe = dummy(w, 'maraudeur', 'enemy', mid.x, 12);
  const r = foe.stats.radius;
  const atGate = 8 + HW + r + 0.02;
  // Porte fermee : dangereuse.
  foe.z = foe.prevZ = atGate;
  run(w, 2);
  const closed = { lost: (100000 - foe.hp) / HP_PER_PIP, open: gate.wall.door.open, armed: isWallSpikeArmed(gate) };
  // Porte ouverte (etat pose pour l'essai) : passage libre, aucun degat, meme au milieu de l'ouverture.
  gate.wall.door.open = true; gate.wall.door.wantOpen = true;
  const hp1 = foe.hp;
  let stayedOpen = true;
  run(w, 2, () => { gate.wall.door.open = true; gate.wall.door.wantOpen = true; foe.z = foe.prevZ = 8; foe.x = foe.prevX = mid.x; });
  stayedOpen = gate.wall.door.open;
  const opened = { lost: (hp1 - foe.hp) / HP_PER_PIP, armed: isWallSpikeArmed(gate) };
  // Chantier : inoffensif.
  const foe2 = dummy(w, 'maraudeur', 'enemy', 9.2, atGate);
  run(w, 2);
  const onSite = { lost: (100000 - foe2.hp) / HP_PER_PIP, armed: isWallSpikeArmed(site), chantier: !!site.construction };
  // Segment detruit : inoffensif.
  const seg = pieces[0];
  const foe3 = dummy(w, 'maraudeur', 'enemy', (seg.wall.ax + seg.wall.bx) / 2, atGate);
  run(w, 1);
  const before = (100000 - foe3.hp) / HP_PER_PIP;
  applyDamageToEntity(seg, 1e9, 'physical');
  run(w, 0.2);
  const hp3 = foe3.hp;
  run(w, 3);
  const destroyed = { avant: before, apres: (hp3 - foe3.hp) / HP_PER_PIP, vivant: seg.alive, armed: isWallSpikeArmed(seg) };
  check('porte fermee : dangereuse (8 degats en 2 s) ; porte ouverte : piece desarmee, aucun degat dans l ouverture ; chantier : aucun degat ; segment detruit : plus aucun degat',
    Math.abs(closed.lost - 8) <= 2 && closed.armed && !closed.open && opened.lost === 0 && !opened.armed && stayedOpen && onSite.lost === 0 && !onSite.armed && onSite.chantier
    && destroyed.avant >= 2 && destroyed.apres === 0 && !destroyed.vivant && !destroyed.armed, { closed, opened, onSite, destroyed });
}

// ---- 6. Mort par les pieux : experience de la ville une fois, butin d'equipement, aucun or au sol.
{
  const w = new World(9);
  w.setMap(flatMap());
  w.spawnWallLine('player', 'palisade', { ax: -6, az: 8, bx: 6, bz: 8 });
  w.wallSpikes = rule();
  const foe = dummy(w, 'maraudeur', 'enemy', 0.6, 8 + HW + 0.6);
  foe.z = foe.prevZ = 8 + HW + foe.stats.radius + 0.02;
  foe.hp = 3 * HP_PER_PIP;                    // deux impacts de 2
  foe.lootTableId = 'camp_chest_small';        // table toujours tiree : butin d'equipement verifiable
  const xp0 = w.town.xp;
  let xpEvents = 0; let deaths = 0; let wasAlive = true;
  run(w, 4, () => { if (wasAlive && !foe.alive) { deaths++; wasAlive = false; } });
  for (let i = 0; i < 30; i++) { w.step(DT); for (const ev of w.townEvents) if (ev.type === 'xp') xpEvents++; }
  const gained = w.town.xp - xp0;
  const items = w.itemDrops.filter((d: any) => !d.taken).length;
  check('mort par les pieux : l ennemi meurt, experience de la ville gagnee une seule fois, butin d equipement lache, aucun tas ni or au sol',
    !foe.alive && gained > 0 && xpEvents === 0 && items === 1 && (w as any).resourcePiles === undefined && deaths <= 1, { vivant: foe.alive, xp: gained, items });
  // Une fois : le meme mort ne redonne rien ensuite.
  const xp1 = w.town.xp; run(w, 3);
  check('experience attribuee une seule fois (rien de plus ensuite)', w.town.xp === xp1, { xp1, apres: w.town.xp });
}

console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
