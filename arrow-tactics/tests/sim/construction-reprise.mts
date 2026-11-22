// Tests cibles SANS NAVIGATEUR de la reprise d'un chantier et de la distance de travail (2026-11-21, demande d'Antoine) :
//  - reprise : un chantier commence par le Heros est repris par un Villageois (et inversement) quand le premier recoit un
//    autre ordre, meurt ou est arrete (Garde) ; la progression continue d'ou elle etait, jamais remise a zero ; le
//    batiment est termine par le second (evenement `built`) ; le chantier ne garde aucune trace de son premier constructeur ;
//  - contribution simultanee (regle existante, inchangee) : chaque constructeur au contact avance le chantier de
//    dt / duree par pas, sans bonus ni plafond (deux constructeurs : deux fois plus vite) ;
//  - distance de travail : Heros et Villageois travaillent CONTRE l'emprise (corps a moins de 0,25 case de son bord),
//    jamais dedans, sur les quatre cotes, pour une Maison (2 x 2), une Caserne (3 x 3), une Ecurie (4 x 4 depuis ce
//    jour), un segment de palissade, en construction et en reparation ; avant : ~0,8 case (arret des la portee) ;
//  - plusieurs constructeurs sur un petit chantier : tous au travail (un constructeur gene travaille a portee) ;
//  - Ecurie : emprise 4 x 4, modelScale 0,9 (modele x 1,20 du modele d'avant, dans son emprise ; rendu verifie en jeu).
// Usage : node --import ../ts-register.mjs construction-reprise.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { DEFAULT_MAP } = await import(SRC + 'config/mapDef.ts');
const { getBuilding, buildingContinuousFootprint, buildingFootprintTiles } = await import(SRC + 'data/buildings.ts');
const { BUILD_REACH } = await import(SRC + 'data/hero.ts');
const { distanceToSite } = await import(SRC + 'sim/workStand.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
const r2 = (v: number) => +v.toFixed(2);
const MAP = { ...DEFAULT_MAP, width: 60, height: 60, obstacles: [] };
// ATTENTE ADAPTEE le 2026-11-22 (G65, nouvelle echelle des stats de combat) : chantier a 40 % de ses PV (40 sur 100 avant, valeur fixe).
const site = (w: any, x: number, z: number, buildTime: number, id = 'house', progress = 0) => {
  const t = buildingFootprintTiles(id);
  return w.spawnBuilding(getBuilding(id), 'player', x, z, { kind: 'building', tilesX: t.tilesX, tilesZ: t.tilesZ, x, z, rotationY: 0, footprint: buildingContinuousFootprint(id, x, z, 0) }, Math.round(getBuilding(id).maxHp * 0.4), undefined, undefined, progress >= 1 ? undefined : { progress, buildTime });
};
const builder = (w: any, kind: string, x: number, z: number) => { const u = kind === 'hero' ? w.spawnHero('player', x, z, { xp: 0, level: 1, deaths: 0 }) : w.spawn('villageois', 'player', x, z); u.order = { type: 'guard' }; if (u.worker) u.worker.autoRetryIn = 1e9; return u; };
const working = (u: any) => (u.hero ?? u.worker).working === 'build';
const run = (w: any, seconds: number, until?: () => boolean) => { for (let i = 0; i < seconds * 30; i++) { w.step(DT); if (until?.()) return true; } return false; };
const built = (w: any, s: any) => { let by: number | null = null; for (let i = 0; i < 30 * 30 && s.construction; i++) { w.step(DT); for (const e of w.heroEvents) if (e.type === 'built' && e.buildingId === s.id) by = e.heroId; } return by; };

// ---- 1. Reprise : premier constructeur occupe ailleurs, mort ou en Tourbillon ; un autre reprend et termine.
for (const [first, second, how] of [['hero', 'villageois', 'autre ordre'], ['villageois', 'hero', 'autre ordre'], ['hero', 'villageois', 'mort'], ['villageois', 'hero', 'mort'], ['hero', 'villageois', 'arret (Garde)']] as const) {
  const w = new World(7); w.setMap(MAP);
  const s = site(w, 0.3, 0.2, 6);
  const a = builder(w, first, 0.3, -4);
  const b = builder(w, second, 6, 6);
  w.issueCommand({ kind: 'build', entityIds: [a.id], targetEntityId: s.id });
  run(w, 4, () => s.construction.progress > 0.25);
  const p1 = s.construction.progress;
  if (how === 'autre ordre') w.issueCommand({ kind: 'move', entityIds: [a.id], x: -12, z: -12 });
  else if (how === 'mort') { a.hp = 0; }
  else w.issueCommand({ kind: 'stop', entityIds: [a.id] });
  run(w, 1);
  const p2 = s.construction.progress;
  const keys = Object.keys(s.construction).sort().join(',');
  w.issueCommand({ kind: 'build', entityIds: [b.id], targetEntityId: s.id });
  const accepted = w.commandResults.length === 0 || w.commandResults.some((r: any) => r.command.kind === 'build' && r.rejection === null);
  let minProgress = Infinity;
  let by: number | null = null;
  for (let i = 0; i < 30 * 30 && s.construction; i++) { w.step(DT); if (s.construction) minProgress = Math.min(minProgress, s.construction.progress); for (const e of w.heroEvents) if (e.type === 'built' && e.buildingId === s.id) by = e.heroId; }
  check(`reprise ${first} -> ${second} (${how}) : progression gardee (${r2(p1)} -> ${r2(p2)}, jamais en dessous ensuite), le second construit et termine, le chantier ne retient aucun constructeur`,
    p1 > 0.2 && p2 >= p1 - 1e-9 && p2 <= p1 + 0.01 && minProgress >= p2 - 1e-9 && accepted && s.construction === null && by === b.id && keys === 'buildTime,progress' && s.hp === s.stats.maxHp,
    { p1: r2(p1), p2: r2(p2), min: r2(minProgress), by, b: b.id, keys, hp: s.hp });
}

// ---- 2. Contribution simultanee : deux constructeurs, deux fois plus vite (sans bonus ni plafond).
{
  const rate = (n: number) => {
    const w = new World(7); w.setMap(MAP);
    const s = site(w, 0.3, 0.2, 10);
    const us = [builder(w, 'hero', 0.3, -4), builder(w, 'villageois', 0.3, 4)].slice(0, n);
    w.issueCommand({ kind: 'build', entityIds: us.map((u: any) => u.id), targetEntityId: s.id });
    run(w, 12, () => us.every(working));
    const p0 = s.construction.progress;
    run(w, 2);
    return (s.construction.progress - p0) / 2;
  };
  const one = rate(1), two = rate(2);
  check(`contribution simultanee : 1 constructeur ${r2(one * 10)} chantier/10 s, 2 constructeurs ${r2(two * 10)} (x ${r2(two / one)}) : chacun dt / duree, sans bonus`, Math.abs(one - 0.1) < 0.005 && Math.abs(two / one - 2) < 0.05, { one, two });
}

// ---- 3. Distance de travail : contre l'emprise, jamais dedans, quatre cotes, plusieurs tailles, construction et reparation.
{
  const rows: any[] = [];
  const sides: [string, number, number][] = [['ouest', -1, 0], ['est', 1, 0], ['nord', 0, -1], ['sud', 0, 1]];
  for (const id of ['house', 'barracks', 'stables', 'palisade']) {
    for (const kind of ['hero', 'villageois']) {
      for (const [side, sx, sz] of sides) {
        for (const mode of ['build', 'repair']) {
          const w = new World(7); w.setMap(MAP);
          let s: any;
          if (id === 'palisade') {
            [s] = w.spawnWallLine('player', 'palisade', { ax: -1.5, az: 0.2, bx: 2.1, bz: 0.2 }, mode === 'build' ? { construction: true } : {});
            if (mode === 'build') s.construction.buildTime = 1e6;
          } else s = site(w, 0.3, 0.2, 1e6, id, mode === 'build' ? 0 : 1);
          if (mode === 'repair') s.hp = s.stats.maxHp * 0.4;
          const u = builder(w, kind, 0.3 + sx * 7, 0.2 + sz * 7);
          w.issueCommand(mode === 'build' ? { kind: 'build', entityIds: [u.id], targetEntityId: s.id } : { kind: 'repair', entityIds: [u.id], targetEntityId: s.id, repairId: 1, budgetHp: 1e6 });
          const ok = run(w, 15, () => working(u));
          let inside = Infinity;
          for (let i = 0; i < 20; i++) { w.step(DT); inside = Math.min(inside, distanceToSite(u, s)); }
          const gap = distanceToSite(u, s) - u.stats.radius;
          rows.push({ id, kind, side, mode, ok, gap: r2(gap), inside: r2(inside - u.stats.radius) });
        }
      }
    }
  }
  const bad = rows.filter((r) => !r.ok || r.gap > 0.25 || r.inside < -0.03);
  check(`distance de travail : ${rows.length} cas (Maison, Caserne, Ecurie, palissade ; Heros, Villageois ; 4 cotes ; construction, reparation) : corps a ${Math.min(...rows.map((r) => r.gap))} - ${Math.max(...rows.map((r) => r.gap))} case du bord (au plus 0,25 ; avant ~0,8), jamais dans l'emprise`, bad.length === 0, bad);
}

// ---- 4. Trois constructeurs sur une Maison, partis du meme cote : tous au travail, a portee.
{
  const w = new World(7); w.setMap(MAP);
  const s = site(w, 0.3, 0.2, 1e6);
  const us = [builder(w, 'hero', -5, 0.5), builder(w, 'villageois', -5.9, 0.5), builder(w, 'villageois', -6.8, 0.5)];
  w.issueCommand({ kind: 'build', entityIds: us.map((u: any) => u.id), targetEntityId: s.id });
  const ok = run(w, 15, () => us.every(working));
  run(w, 1);
  const gaps = us.map((u: any) => r2(distanceToSite(u, s) - u.stats.radius));
  check(`trois constructeurs, meme cote : tous au travail, a portee (ecarts ${gaps.join(' / ')} ; portee ${BUILD_REACH})`, ok && us.every(working) && gaps.every((g) => g <= BUILD_REACH + 0.01 && g >= -0.03), { gaps, working: us.map(working) });
}

// ---- 5. Ecurie : emprise 4 x 4, modele a 0,9 de l'emprise (x 1,20 du modele d'avant, ajuste a 3 x 3).
{
  const def = getBuilding('stables');
  const t = buildingFootprintTiles('stables');
  check('Ecurie : emprise 4 x 4 (3 x 3 avant), modelScale 0,9 : grand cote du modele 4 x 0,9 = 3,6 cases = 1,2 x 3,0', t.tilesX === 4 && t.tilesZ === 4 && def.modelScale === 0.9 && Math.abs(4 * 0.9 - 1.2 * 3) < 1e-9, { t, scale: def.modelScale });
}

console.log(failures === 0 ? 'Tous les controles passent.' : `${failures} ECHEC(S)`);
if (failures) process.exit(1);
