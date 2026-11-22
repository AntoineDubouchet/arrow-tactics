// Tests cibles SANS NAVIGATEUR du ralliement pose sur une ressource (2026-11-23) : drapeau sur un arbre, un gisement de
// pierre, un gisement d'or, un buisson de baies -> le Villageois qui sort recoit un ordre de RECOLTE de cette source (pas un
// deplacement), sans commande du joueur ; le drapeau du moment de la sortie compte, le changer ensuite ne detourne pas
// l'unite deja sortie ; regle de CAPACITE : Villageois et Heros recoltent, unite incapable de recolter : aucun ordre de
// recolte (l'appelant garde le deplacement) ; le Heros ne gagne aucune autonomie (source finie : Garde) ; source
// epuisee : voisine du meme type, visible seulement, sinon rien ; source sans emplacement : report ou arret, jamais d'unite
// bloquee ; determinisme.
// Usage : node tests/run-sim.mjs ralliement-ressource (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding } = await import(SRC + 'data/buildings.ts');
const { cargoTotal } = await import(SRC + 'data/resources.ts');
const { generateSurvivalMap } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
const map = generateSurvivalMap(12345);
const CARGO_OF: Record<string, string> = { wood: 'wood', stone: 'stone', gold: 'minedGold', food: 'food' };

/** Monde : carte generee, Hotel de ville du joueur pose a `dx` cases de la source `resource` la plus proche du centre. */
function setup(resource: string, seed = 3, grouped = false) {
  const w = new World(seed);
  w.setMap(map);
  w.harvestPermissions = { tools: ['axe', 'pickaxe'] };
  const same = [...w.resourceNodes.values()].filter((n: any) => n.resource === resource);
  // `grouped` : une source qui a une voisine du meme type a moins de 4 cases (source de repli).
  const node = same.filter((n: any) => !grouped || same.some((o: any) => o !== n && Math.hypot(o.x - n.x, o.z - n.z) < 4)).sort((a: any, b: any) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
  // Hotel de ville de la carte (camp de depart) : producteur du Villageois et point de collecte universel.
  let th = w.entities.find((e: any) => e.unitId === 'townhall' && e.team === 'player');
  const def = getBuilding('townhall');
  if (!th) th = w.spawnBuilding(def, 'player', 0.5, 0.5, { kind: 'building', x: 0.5, z: 0.5, tilesX: def.footprintTilesX, tilesZ: def.footprintTilesZ });
  return { w, node, th };
}
/** Fait sortir une unite `unitId` du batiment : commande en file, pas jusqu'a l'evenement de sortie, apparition, ordre de
 *  ralliement (meme enchainement que l'orchestration, main.ts). Renvoie l'unite, l'evenement et le resultat. */
function produce(w: any, th: any, unitId = 'villageois') {
  w.queueProduction(th.id, { kind: 'unit', unitId }, 0.2);
  for (let i = 0; i < 300; i++) {
    w.step(DT);
    const ev = w.productionSpawnEvents.find((e: any) => e.entityId === th.id);
    if (!ev) continue;
    const u = unitId === 'hero' ? w.spawnHero('player', ev.x, ev.z, { xp: 0, level: 1, deaths: 0 }) : w.spawn(ev.unitId, 'player', ev.x, ev.z);
    const harvested = ev.rally ? w.orderRallyHarvest(u.id, ev.rally) : false;
    // Deplacement : la commande s'applique au pas suivant.
    if (ev.rally && !harvested) { w.issueCommand({ kind: 'move', entityIds: [u.id], x: ev.rally.x, z: ev.rally.z }); w.step(DT); }
    return { u, ev, harvested };
  }
  return null;
}
const run = (w: any, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds * 30); i++) { w.step(DT); each?.(); } };

// --- Les quatre ressources.
for (const resource of ['wood', 'stone', 'gold', 'food']) {
  const { w, node, th } = setup(resource);
  w.queueRallyPoint(th.id, { x: node.x + 0.3, z: node.z - 0.2, nodeId: node.id });
  w.step(DT);
  const rally = th.rally;
  const out = produce(w, th)!;
  const orderAtExit = { ...out.u.order };
  const commands = w.commandResults.length;
  let carried = 0; let deposited = 0;
  run(w, 60, () => { carried = Math.max(carried, out.u.cargo[CARGO_OF[resource]!]); for (const ev of w.cargoEvents) if (ev.type === 'cargoDeposit' && ev.entityId === out.u.id) deposited += ev.amount; });
  check(`${resource} : drapeau POSE SUR LA SOURCE (centre, id et ressource memorises), Villageois sorti avec un ordre de RECOLTE de cette source, sans commande du joueur ; il recolte et depose`,
    rally?.node?.id === node.id && rally.node.resource === resource && rally.x === node.x && rally.z === node.z && out.harvested === true && orderAtExit.type === 'harvest' && orderAtExit.nodeId === node.id && commands === 0 && carried > 0 && deposited > 0,
    { rally, orderAtExit, commands, carried, deposited });
}

// --- Drapeau deplace apres la sortie : l'unite deja sortie garde son ordre ; la suivante prend le nouveau drapeau.
{
  const { w, node, th } = setup('wood');
  w.queueRallyPoint(th.id, { x: node.x, z: node.z, nodeId: node.id });
  w.step(DT);
  const first = produce(w, th)!;
  w.queueRallyPoint(th.id, { x: th.x + 6, z: th.z + 6 });
  run(w, 2);
  const firstOrder = { ...first.u.order };
  const second = produce(w, th)!;
  run(w, 0.2);
  check('drapeau deplace : le Villageois deja sorti garde sa recolte ; le suivant marche vers le nouveau POINT (aucune source identifiee, aucun ordre de recolte)',
    (firstOrder.type === 'harvest' || firstOrder.type === 'deposit') && th.rally?.node === undefined && second.harvested === false && second.u.order.type === 'move',
    { firstOrder, rally: th.rally, second: second.u.order });
}

// --- Unite incapable de recolter : deplacement vers le point de ralliement.
{
  const { w, node, th } = setup('wood');
  w.queueRallyPoint(th.id, { x: node.x, z: node.z, nodeId: node.id });
  w.step(DT);
  const soldier = w.spawn('fantassin', 'player', th.x + 4, th.z + 4);
  const a = w.orderRallyHarvest(soldier.id, th.rally);
  w.issueCommand({ kind: 'move', entityIds: [soldier.id], x: th.rally.x, z: th.rally.z });
  run(w, 12);
  const d = Math.hypot(soldier.x - node.x, soldier.z - node.z);
  check('unite incapable de recolter (Homme d armes) : aucun ordre de recolte ; le deplacement vers le drapeau l amene au bord de la source, puis Garde',
    a === false && soldier.order.type === 'guard' && d < 2.5, { a, order: soldier.order, d });
}

// --- Heros : capable de recolter, il recoit l'ordre de recolte a la sortie ; aucune autonomie nouvelle.
{
  const { w, node, th } = setup('wood');
  w.queueRallyPoint(th.id, { x: node.x, z: node.z, nodeId: node.id });
  w.step(DT);
  // Il ne reste que 4 unites de bois : la source sera epuisee pendant l'essai.
  w.resourceNodeAmounts.set(node.id, 4);
  const out = produce(w, th, 'hero')!;
  const orderAtExit = { ...out.u.order };
  const commands = w.commandResults.length;
  let carried = 0; let deposited = 0; const orders = new Set<string>();
  run(w, 60, () => { carried = Math.max(carried, out.u.cargo.wood); orders.add(out.u.order.type === 'harvest' ? `harvest:${out.u.order.nodeId}` : out.u.order.type); for (const ev of w.cargoEvents) if (ev.type === 'cargoDeposit' && ev.entityId === out.u.id) deposited += ev.amount; });
  check('Heros sorti d un batiment dont le drapeau est sur un arbre : ordre de RECOLTE de cet arbre a la sortie, sans commande du joueur ; il coupe et depose',
    out.harvested === true && out.u.hero !== null && orderAtExit.type === 'harvest' && orderAtExit.nodeId === node.id && commands === 0 && carried > 0 && deposited === 4, { orderAtExit, commands, carried, deposited });
  check('aucune autonomie nouvelle du Heros : source epuisee -> depot puis Garde, jamais une autre source choisie seul',
    out.u.order.type === 'guard' && [...orders].every((o) => o === `harvest:${node.id}` || o === 'deposit' || o === 'guard'), { final: out.u.order, orders: [...orders] });
}

// --- Source epuisee.
{
  const { w, node, th } = setup('wood', 3, true);
  w.queueRallyPoint(th.id, { x: node.x, z: node.z, nodeId: node.id });
  w.step(DT);
  w.resourceNodeAmounts.set(node.id, 0);
  const out = produce(w, th)!;
  const next = out.u.order.type === 'harvest' ? w.resourceNodes.get(out.u.order.nodeId) : null;
  check('source du drapeau epuisee a la sortie : ordre de recolte sur une source VOISINE du meme type (a 6 cases du drapeau), reports suivants autour du drapeau',
    out.harvested === true && !!next && next.id !== node.id && next.resource === 'wood' && Math.hypot(next.x - node.x, next.z - node.z) <= 6 + 1e-9 && out.u.order.redirectFrom?.x === node.x,
    { order: out.u.order, next });
  // Connaissance du joueur : aucune voisine visible -> aucun ordre de recolte (deplacement vers le drapeau).
  const { w: w2, node: node2, th: th2 } = setup('wood', 3, true);
  w2.queueRallyPoint(th2.id, { x: node2.x, z: node2.z, nodeId: node2.id });
  w2.step(DT);
  w2.resourceNodeAmounts.set(node2.id, 0);
  w2.visibility = () => false;
  const hidden = produce(w2, th2)!;
  check('source epuisee et aucune voisine VISIBLE : aucune source cachee n est choisie, le Villageois marche vers le drapeau', hidden.harvested === false && hidden.u.order.type === 'move', hidden.u.order);
  // Drapeau pose sur une source deja epuisee : simple point du terrain.
  const { w: w3, node: node3, th: th3 } = setup('wood');
  w3.resourceNodeAmounts.set(node3.id, 0);
  w3.queueRallyPoint(th3.id, { x: node3.x, z: node3.z, nodeId: node3.id });
  w3.step(DT);
  check('drapeau pose sur une source deja epuisee : point du terrain, aucune source memorisee', th3.rally !== null && th3.rally.node === undefined, th3.rally);
  // Aucune voisine a portee : faux (deplacement), une seule recherche.
  const { w: w4, node: node4, th: th4 } = setup('wood', 3, true);
  w4.queueRallyPoint(th4.id, { x: node4.x, z: node4.z, nodeId: node4.id });
  w4.step(DT);
  for (const n of w4.resourceNodes.values()) if (n.resource === 'wood' && Math.hypot(n.x - node4.x, n.z - node4.z) <= 6.5) w4.resourceNodeAmounts.set(n.id, 0);
  const none = produce(w4, th4)!;
  check('toutes les sources du meme type a 6 cases epuisees : aucun ordre de recolte, deplacement vers le drapeau', none.harvested === false && none.u.order.type === 'move', none.u.order);
}

// --- Source sans emplacement de travail (encerclee) : report ou arret, jamais d'unite bloquee ni de recherche sans fin.
{
  const { w, th } = setup('wood');
  // Arbre 1 x 1 ISOLE (aucun autre arbre a 2 cases), le plus proche de l'Hotel de ville.
  const trees = [...w.resourceNodes.values()].filter((n: any) => n.resource === 'wood');
  const lone = trees.filter((n: any) => n.block && n.block.maxX - n.block.minX === 1 && !trees.some((o: any) => o !== n && Math.hypot(o.x - n.x, o.z - n.z) < 2.2)).sort((a: any, b: any) => Math.hypot(a.x - th.x, a.z - th.z) - Math.hypot(b.x - th.x, b.z - th.z))[0];
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) w.addDestructible('barrel', lone.x + dx, lone.z + dz);
  w.queueRallyPoint(th.id, { x: lone.x, z: lone.z, nodeId: lone.id });
  w.step(DT);
  const out = produce(w, th)!;
  let failed = 0; const orders = new Set<string>();
  run(w, 90, () => { for (const ev of w.orderEvents) if (ev.entityId === out.u.id && ev.outcome === 'failed') failed++; const o = out.u.order; orders.add(o.type === 'harvest' ? `harvest:${o.nodeId}` : o.type); });
  const final = out.u.order;
  const working = final.type === 'harvest' && final.nodeId !== lone.id || final.type === 'deposit' || final.type === 'guard';
  check('source encerclee (aucun emplacement) : ordre donne a la sortie, puis report sur une autre source ou arret signale une seule fois ; le Villageois ne reste pas bloque sur la source du drapeau',
    out.harvested === true && working && failed <= 1 && orders.size <= 6, { final, failed, orders: [...orders], cargo: cargoTotal(out.u.cargo) });
}

// --- Determinisme.
{
  const trace = () => {
    const { w, node, th } = setup('food', 9);
    w.queueRallyPoint(th.id, { x: node.x, z: node.z, nodeId: node.id });
    w.step(DT);
    const out = produce(w, th)!;
    run(w, 30);
    return JSON.stringify([out.u.x, out.u.z, out.u.order, out.u.cargo.food, w.tick]);
  };
  const a = trace(); const b = trace();
  check('determinisme : deux executions identiques', a === b, a);
}

console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
process.exit(failures ? 1 : 0);
