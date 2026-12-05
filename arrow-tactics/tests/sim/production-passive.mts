// Tests cibles SANS NAVIGATEUR de la PRODUCTION PASSIVE des batiments militaires (2026-12-05, demande d'Antoine :
// « tout batiment militaire de production produira par exemple 1 archer niveau 1 par minute passivement. Puis 2 par
// minute niveau 2 etc. Si le batiment produit plusieurs types d'unites fais un mix. Les ameliorations de vitesse de
// production [...] s'appliquent a ce nouveau passif » ; ses choix : gratuit, en pause quand la population est pleine,
// vitesse de l'Auberge, rangs N10 pour la Caserne, le Camp d'archerie et l'Ecole de magie avec le bonus des unites du N2).
// Verifie : donnees ; rythme resolu par rang et par l'Auberge ; alternance ; sortie a la minute (rien a 59 s) ;
// gratuit ; pause et reprise selon la population (compte a rebours fige) ; recrutement commande prioritaire ; chantier
// sans production ; bonus des Archers plafonne au N2.
// Usage : node tests/run-sim.mjs production-passive (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { getBuilding, BUILDINGS, buildingFootprintTiles, buildingContinuousFootprint } = await import(SRC + 'data/buildings.ts');
const { applyDamageToEntity } = await import(SRC + 'sim/damage.ts');
const { passiveProductionSpecs, applyRankEffectsToWorld } = await import(SRC + 'run/rankEffects.ts');
const { computePlayerUnitStats } = await import(SRC + 'run/playerUnitStats.ts');
const { DEFAULT_META_PROGRESS } = await import(SRC + 'run/metaProgress.ts');
const DT = 1 / 30;
const J = (v: unknown) => JSON.stringify(v);
/** Batiment bati avec son emprise (cases de sortie des unites), comme tests/sim/file-population.mts. */
const built = (w: any, id: string, x: number, z: number, construction?: { progress: number; buildTime: number }) => { const t = buildingFootprintTiles(id); return w.spawnBuilding(getBuilding(id), 'player', x, z, { kind: 'building', tilesX: t.tilesX, tilesZ: t.tilesZ, x, z, rotationY: 0, footprint: buildingContinuousFootprint(id, x, z, 0) }, undefined, undefined, undefined, construction); };
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + J(extra).slice(0, 900) : ''}`); };
/** Avance de `s` secondes ; chaque unite sortie devient une vraie unite (comme main.ts), notee avec son pas. */
const run = (w: any, s: number, out: { unitId: string; tick: number; from: number }[]) => {
  for (let i = 0; i < Math.round(s * 30); i++) {
    w.step(DT);
    for (const ev of w.productionSpawnEvents as any[]) { w.spawn(ev.unitId, ev.team, ev.x, ev.z); out.push({ unitId: ev.unitId, tick: w.tick, from: ev.entityId }); }
  }
};

// ---- 1. Donnees.
{
  const passive = Object.values(BUILDINGS).filter((b: any) => b.passiveProduction).map((b: any) => b.id).sort();
  const caps = ['barracks', 'archery', 'shrine'].map((id) => getBuilding(id).maxUpgradeLevel);
  check('donnees : Caserne, Camp d archerie, Eglise, Ecole de magie, Ecurie ont une production passive de 1 par minute et par rang ; rangs N10 pour les trois anciens N2 ; Auberge et Hotel de ville sans passif',
    J(passive) === J(['archery', 'barracks', 'church', 'shrine', 'stables']) && passive.every((id: string) => getBuilding(id).passiveProduction.unitsPerMinutePerRank === 1) && J(caps) === '[9,9,9]' && getBuilding('archery').rosterBonusMaxLevel === 1 && getBuilding('shrine').rosterBonusMaxLevel === 1,
    { passive, caps });
}

// ---- 2. Rythme resolu.
{
  const at = (levels: Record<string, number>) => passiveProductionSpecs(levels);
  const n1 = at({});
  const n5 = at({ archery: 4, barracks: 1 });
  const auberge = at({ tavern: 9 });
  const secs = (s: any) => s.units.map((u: any) => `${u.unitId}:${Math.round(u.seconds * 100) / 100}`);
  check('N1 : 1 unite par minute (Archer 60 s ; Caserne : Piquier seul ; Eglise : Oracle et Vengeur a 60 s chacun)',
    J(secs(n1.archery)) === J(['archer:60']) && J(secs(n1.barracks)) === J(['piquier:60']) && J(secs(n1.church)) === J(['oracle:60', 'vengeur:60']) && J(secs(n1.stables)) === J(['cavalier:60']) && J(secs(n1.shrine)) === J(['mage:60']) && !n1.tavern && !n1.townhall,
    { archery: secs(n1.archery), barracks: secs(n1.barracks), church: secs(n1.church) });
  check('rang : Camp d archerie N5 -> 5 par minute (12 s) ; Caserne N2 -> Piquier et Homme d armes en alternance, 30 s chacun',
    J(secs(n5.archery)) === J(['archer:12']) && J(secs(n5.barracks)) === J(['piquier:30', 'fantassin:30']), { archery: secs(n5.archery), barracks: secs(n5.barracks) });
  check('Auberge N10 (+180 % de vitesse de recrutement) : Archer N1 en 60 / 2,8 = 21,43 s',
    J(secs(auberge.archery)) === J(['archer:21.43']), secs(auberge.archery));
}

// ---- 3. Sortie a la minute, gratuite, alternance.
{
  const w = new World(3);
  const archery = built(w, 'archery', 0.5, 0.5);
  const barracks = built(w, 'barracks', 12.5, 0.5);
  applyRankEffectsToWorld(w, { barracks: 1 });
  const out: { unitId: string; tick: number; from: number }[] = [];
  run(w, 59, out);
  const at59 = out.length;
  run(w, 1.1, out);
  const fromArchery = out.filter((o) => o.from === archery.id).map((o) => o.unitId);
  check('Camp d archerie N1 : rien a 59 s (seul le Piquier de la Caserne N2 est sorti, a 30 s), un Archer a 60 s', at59 === 1 &&J(fromArchery) === J(['archer']) && Math.abs(out.find((o) => o.from === archery.id)!.tick - 1800) <= 1, { at59, out });
  const fromBarracks = out.filter((o) => o.from === barracks.id).map((o) => o.unitId);
  check('Caserne N2 : Piquier a 30 s, Homme d armes a 60 s (alternance)', J(fromBarracks) === J(['piquier', 'fantassin']), out);
  check('production passive sans file ni cout : aucune commande en file', archery.productionOrders.length === 0 && barracks.productionOrders.length === 0);
}

// ---- 4. Population pleine : pause (compte a rebours fige), reprise ; recrutement commande prioritaire ; chantier.
{
  const w = new World(5);
  const archery = built(w, 'archery', 0.5, 0.5);
  const site = built(w, 'archery', 14.5, 0.5, { progress: 0.1, buildTime: 1e6 });
  applyRankEffectsToWorld(w, {});
  const units = Array.from({ length: 5 }, (_, i) => w.spawn('villageois', 'player', -6 + i * 1.5, 8));
  const out: { unitId: string; tick: number; from: number }[] = [];
  run(w, 90, out);
  check('5 / 5 : 90 s sans Archer, compteur en pause et fige a 0 s ; le chantier ne compte rien',
    out.length === 0 && archery.passiveProduction.paused === true && archery.passiveProduction.elapsed === 0 && site.passiveProduction.elapsed === 0,
    { out: out.length, state: archery.passiveProduction, site: site.passiveProduction });
  applyDamageToEntity(units[0], 1e6, 'physical');
  run(w, 59.5, out);
  const before = out.length;
  run(w, 1, out);
  check('une place liberee : l Archer sort 60 s plus tard, pas avant', before === 0 && out.length === 1 && out[0]!.unitId === 'archer', { before, out });
  // Une place libre, recrutement commande en cours : il passe d'abord, le passif attend.
  applyDamageToEntity(units[1], 1e6, 'physical');
  w.queueProduction(archery.id, { kind: 'unit', unitId: 'archer' }, 9);
  const t0 = out.length;
  run(w, 9.2, out);
  check('une place, Archer commande (9 s) en file : il sort le premier, le passif est en pause pendant ce temps',
    out.length === t0 + 1 && archery.passiveProduction.paused === true && archery.passiveProduction.elapsed < 1e-6, { out: out.slice(t0), state: archery.passiveProduction });
}

// ---- 5. Bonus des Archers plafonne au N2 (rangs du Camp d'archerie jusqu'au N10).
{
  const progress = (levels: Record<string, number>) => ({ talents: { ...DEFAULT_META_PROGRESS, unlockedTalents: [], claimedWaveRewards: [] }, upgrades: levels });
  const n2 = computePlayerUnitStats('archer', progress({ archery: 1 }));
  const n6 = computePlayerUnitStats('archer', progress({ archery: 5 }));
  check('Archers : meme bonus au N6 qu au N2 (+50 PV, +8 degats)', J(n2.statOverrides) === J(n6.statOverrides) && n2.statOverrides !== undefined, { n2: n2.statOverrides, n6: n6.statOverrides });
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
