// Tests cibles SANS NAVIGATEUR : vision des unites mobiles (2026-11-20 puis 2026-11-21, demandes d'Antoine). Le RAYON de
// vision du Paladin est passe de 9 a 9 x 1,30 = 11,7 cases (2026-11-20), puis la vision de toutes les unites mobiles a ete
// multipliee par 1,40 (2026-11-21) : Paladin 11,7 x 1,40 = 16,38, Heros par defaut 9 -> 12,6, unite (Villageois compris)
// 6 -> 8,4 ; valeurs exactes, sans arrondi, par les definitions (data/vision.ts, data/heroes.ts) et le kit resolu ; la
// simulation les lit (sim/vision.ts), le brouillard du rendu par la meme fonction. ATTENTES ADAPTEES le 2026-11-21 (ancien
// contrat : 11,7 / 9 / 6). Verifie : valeurs, sources des batiments inchangees, vision de camp reelle (teamVision) au bord
// du nouveau rayon, portees d'attaque, d'aggro et de sorts inchangees, determinisme.
// Usage : node tests/run-sim.mjs vision-paladin (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { World } = await import(SRC + 'sim/world.ts');
const { heroKit, getHero } = await import(SRC + 'data/heroes.ts');
const { VISION_RADIUS } = await import(SRC + 'data/vision.ts');
const { visionRadiusOf, teamVision } = await import(SRC + 'sim/vision.ts');
const { getUnit } = await import(SRC + 'data/units.ts');
const { getBuilding } = await import(SRC + 'data/buildings.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };

// ---- 1. Valeurs : Paladin 9 x 1,30 x 1,40 = 16,38 ; Heros par defaut 12,6 ; unite 8,4.
const kit = heroKit('paladin');
check('Paladin : rayon de vision 16,38 cases = 11,7 x 1,40 (= 9 x 1,30 x 1,40 ; rayon, pas surface ; aucun arrondi), declare par sa definition et resolu dans son kit',
  getHero('paladin').visionRadiusTiles === 16.38 && kit.visionRadius === 16.38 && Math.abs(kit.visionRadius - 11.7 * 1.4) < 1e-9 && Math.abs(kit.visionRadius - 9 * 1.3 * 1.4) < 1e-9,
  { definition: getHero('paladin').visionRadiusTiles, kit: kit.visionRadius, surfaceVsAvant: +((16.38 / 11.7) ** 2).toFixed(3) });
check('unites mobiles x 1,40 : unite 6 -> 8,4, Heros par defaut 9 -> 12,6',
  VISION_RADIUS.unit === 8.4 && Math.abs(VISION_RADIUS.unit - 6 * 1.4) < 1e-9 && VISION_RADIUS.hero === 12.6 && Math.abs(VISION_RADIUS.hero - 9 * 1.4) < 1e-9,
  { unite: VISION_RADIUS.unit, herosParDefaut: VISION_RADIUS.hero });

// ---- 2. Sources : unites a 8,4 (Villageois compris), batiments inchanges.
{
  const w = new World(7);
  const hero = w.spawnHero('player', 0.5, 0.5, { xp: 0, level: 1, deaths: 0 });
  const heroDefault = w.spawnHero('player', 40.5, 0.5, { xp: 0, level: 1, deaths: 0 }, undefined, { ...kit, heroId: 'autre', visionRadius: VISION_RADIUS.hero });
  const unit = w.spawn('fantassin', 'player', 10.5, 10.5);
  const archer = w.spawn('archer', 'player', 12.5, 10.5);
  const villager = w.spawn('villageois', 'player', 14.5, 10.5);
  const ballista = w.spawnBuilding(getBuilding('ballista'), 'player', -10.5, -10.5, { kind: 'rock', x: -11, z: -11, w: 1, d: 1 } as any);
  const tower = w.spawnBuilding(getBuilding('tower'), 'player', 20.5, -10.5, { kind: 'rock', x: 20, z: -11, w: 1, d: 1 } as any);
  check('vision des sources : unites et Villageois 8,4 ; batiments inchanges (Baliste 21, Tour 18 ; Hotel de ville 21, batiment 4, chantier 3) ; un Heros sans rayon propre prend 12,6',
    visionRadiusOf(hero) === 16.38 && visionRadiusOf(unit) === 8.4 && visionRadiusOf(archer) === 8.4 && visionRadiusOf(villager) === 8.4 && visionRadiusOf(ballista) === 21 && visionRadiusOf(tower) === 18
      && VISION_RADIUS.ballista === 21 && VISION_RADIUS.townhall === 21 && VISION_RADIUS.tower === 18 && VISION_RADIUS.building === 4 && VISION_RADIUS.site === 3
      && visionRadiusOf(heroDefault) === 12.6,
    { paladin: visionRadiusOf(hero), unite: visionRadiusOf(unit), villageois: visionRadiusOf(villager), baliste: visionRadiusOf(ballista), tour: visionRadiusOf(tower), herosParDefaut: visionRadiusOf(heroDefault) });
}

// ---- 3. Vision de camp reelle (teamVision) : Paladin seul, isole.
{
  const w = new World(7);
  const hero = w.spawnHero('player', 0.5, 0.5, { xp: 0, level: 1, deaths: 0 });
  const seen = teamVision(w.entities, 'player');
  const dirs = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2);
  const at = (d: number) => dirs.every((a) => seen(hero.x + Math.cos(a) * d, hero.z + Math.sin(a) * d));
  const none = (d: number) => dirs.every((a) => !seen(hero.x + Math.cos(a) * d, hero.z + Math.sin(a) * d));
  check('vision de camp du Paladin seul : vu a 11,75 et 16,33 cases dans 16 directions (hors vision avant : rayon 11,7) ; non vu a 16,43',
    at(11.75) && at(16.33) && none(16.43), { a1175: at(11.75), a1633: at(16.33), horsA1643: none(16.43) });
}

// ---- 4. Portees inchangees (attaque, aggro, sorts).
{
  const w = new World(7);
  const hero = w.spawnHero('player', 0.5, 0.5, { xp: 0, level: 1, deaths: 0 });
  const base = getUnit('hero').stats;
  const heal = kit.spells.find((s: any) => s.id === 'heal')!;
  const ww = kit.spells.find((s: any) => s.id === 'whirlwind')!;
  check('portees du Paladin inchangees : attaque 1, aggro 9 (fiche et entite), Soin portee 5, Tourbillon rayon 2,25',
    base.attackRange === 1 && base.aggroRange === 9 && hero.stats.attackRange === 1 && hero.stats.aggroRange === 9 && heal.rangeTiles === 5 && ww.whirlwind.radiusTiles === 2.25,
    { attaque: hero.stats.attackRange, aggro: hero.stats.aggroRange, soin: heal.rangeTiles, tourbillon: ww.whirlwind.radiusTiles });
}

// ---- 5. Determinisme : deux mondes identiques, meme trace.
{
  const run = () => {
    const w = new World(11);
    const hero = w.spawnHero('player', 0.5, 0.5, { xp: 0, level: 1, deaths: 0 });
    w.spawn('fantassin', 'enemy', 10.5, 0.5);
    w.issueCommand({ kind: 'move', entityIds: [hero.id], x: 6.5, z: 2.5 });
    for (let i = 0; i < 120; i++) w.step(DT);
    return JSON.stringify(w.entities.map((e: any) => [e.id, +e.x.toFixed(6), +e.z.toFixed(6), +e.hp.toFixed(4)]));
  };
  check('determinisme : deux executions identiques', run() === run());
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
