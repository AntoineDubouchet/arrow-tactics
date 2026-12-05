// Tests cibles SANS NAVIGATEUR de la progression jusqu'au niveau 100 : courbe d'XP (seuils 2 et 3 inchanges,
// +50 par niveau jusqu'a 10, +100 ensuite), bonus par niveau (PV, degats ; vitesse figee apres 3), montee jusqu'a 100,
// niveau d'entite. ATTENTES ADAPTEES le 2026-11-21 (G63) : l'experience appartient a la VILLE (World.town,
// sim/town.ts) ; le Heros suit le niveau de la ville (meme courbe, memes gains) ; plus de portee de 12 cases autour
// d'un Heros : toute unite ennemie tuee rapporte son XP a la ville. Usage : node --import ./ts-register.mjs heros-niveaux.mts
const SRC = new URL('../../src/', import.meta.url).href;
const { HERO_LEVELS, HERO_MAX_LEVEL, heroLevelBonus, heroLevelForXp, heroStatsForLevel, heroXpToNextLevel, HERO_UNIT_ID } = await import(SRC + 'data/hero.ts');
const { getUnit } = await import(SRC + 'data/units.ts');
const { World } = await import(SRC + 'sim/world.ts');
const { DEFAULT_MAP } = await import(SRC + 'config/mapDef.ts');
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 700) : ''}`); };

// ATTENTES ADAPTEES le 2026-12-05 (decision d'Antoine) : la ville, donc les Heros, s'arrete au niveau 10
// (HERO_MAX_LEVEL) ; avant, 100 paliers. La courbe et les gains au-dela de 10 restent des fonctions verifiees plus
// bas, mais aucun palier ne les atteint.
const xpAt = (l: number) => HERO_LEVELS[l - 1].xp;
check('niveau maximum 10 : 10 paliers consecutifs', HERO_MAX_LEVEL === 10 && HERO_LEVELS.length === 10 && HERO_LEVELS.every((l: any, i: number) => l.level === i + 1));
check('seuils : niveau 2 a 50 XP et 3 a 150 (inchanges), 10 a 2 250', xpAt(2) === 50 && xpAt(3) === 150 && xpAt(10) === 2250, [2, 3, 10].map(xpAt));
const steps = Array.from({ length: 99 }, (_, i) => heroXpToNextLevel(i + 1));
const growth = steps.slice(1).map((s, i) => s - steps[i]!);
check('chaque niveau un peu plus long : +50 XP par niveau jusqu au 10, puis +100 par niveau', growth.slice(0, 8).every((g) => g === 50) && growth.slice(8).every((g) => g === 100), { debut: steps.slice(0, 12), fin: steps.slice(-2) });
const base = getUnit(HERO_UNIT_ID).stats;
// ATTENTE ADAPTEE le 2026-11-22 (G65, nouvelle echelle des stats de combat) : tranches de la grille G65.
// Tranches (valeurs internes x10) : 2-10 +1800 / +50 ; 11-25 +1000 / +25 ; 26-50 +500 / +12 ; 51-100 +250 / +6.
const expect: Record<number, [number, number]> = { 2: [1800, 50], 3: [3600, 100], 10: [16200, 450], 11: [17200, 475], 25: [31200, 825], 26: [31700, 837], 50: [43700, 1125], 51: [43950, 1131], 100: [56200, 1425] };
const got: Record<number, [number, number, number]> = {};
// Depuis le 2026-12-05, heroStatsForLevel ne connait que les niveaux 1 a 10 : les tranches sont lues dans
// heroLevelBonus, et le niveau 10 est aussi controle par heroStatsForLevel (fiche + bonus).
for (const l of Object.keys(expect).map(Number)) { const g = heroLevelBonus(l); got[l] = [g.maxHpBonus, +g.damageBonus.toFixed(3), +g.moveSpeedBonus.toFixed(3)]; }
check('niveau 10 : fiche de base + bonus de sa tranche', heroStatsForLevel(10).maxHp - base.maxHp === got[10]![0] && Math.abs(heroStatsForLevel(10).damage - base.damage - got[10]![1]) < 1e-6);
check('bonus par tranche : niveaux 2-10 +180 PV / +5 ; 11-25 +100 / +2,5 ; 26-50 +50 / +1,2 ; 51-100 +25 / +0,6 (cumuls aux niveaux 10, 11, 25, 26, 50, 51, 100) ; vitesse figee a +0,48 apres le niveau 3',
  Object.entries(expect).every(([l, [hp, d]]) => got[+l]![0] === hp && Math.abs(got[+l]![1] - d) < 1e-6) && Object.keys(expect).map(Number).filter((l) => l >= 3).every((l) => got[l]![2] === 0.48), got);
const s10 = heroStatsForLevel(10);
check('heroLevelForXp : 2 249 XP -> 9, 2 250 -> 10, au-dela reste 10', heroLevelForXp(2249).level === 9 && heroLevelForXp(2250).level === 10 && heroLevelForXp(9e9).level === 10);
// Montee reelle dans la simulation : XP de la ville, suivie par le Heros.
const w = new World(2);
w.setMap(DEFAULT_MAP);
const h = w.spawnHero('player', 0.5, 0.5, { xp: 0, level: 1, deaths: 0 });
w.addTownXp(2250);
const at10 = { town: w.town.level, level: h.level, hero: h.hero.level, maxHp: h.stats.maxHp, hp: h.hp, ups: w.townEvents.filter((e: any) => e.type === 'levelUp').length };
w.addTownXp(2_000_000);
const at100 = { town: w.town.level, level: h.level, hero: h.hero.level, maxHp: h.stats.maxHp, hp: h.hp, ups: w.townEvents.filter((e: any) => e.type === 'levelUp').length };
check('simulation : ville a 2 250 XP -> niveau 10 (9 montees, Heros au niveau 10, PV pleins augmentes) ; 2 000 000 XP de plus -> toujours niveau 10, aucune montee de plus, Heros inchange, XP gardee',
  at10.town === 10 && at10.level === 10 && at10.hero === 10 && at10.ups === 9 && at10.maxHp === s10.maxHp && at10.hp === s10.maxHp && at100.town === 10 && at100.level === 10 && at100.hero === 10 && at100.ups === 9 && at100.maxHp === s10.maxHp && w.town.xp === 2_002_250, { at10, at100, xp: w.town.xp });


// ---- Portee de gain d'XP : la regle de zone (HERO_XP_RANGE = 12 cases d'un Heros vivant, G46) est retiree le
// 2026-11-21 (G63) : toute unite ennemie tuee rapporte son XP a la ville, avec ou sans Heros, a toute distance.
{
  const { heroXpForKill } = await import(SRC + 'data/hero.ts');
  const killAt = (d: number, withHero: boolean) => {
    const w2 = new World(5); w2.setMap({ name: 'xp', version: 1, width: 60, height: 60, obstacles: [], playerUnits: [], enemyUnits: [] });
    const hero = withHero ? w2.spawnHero('player', 0.5, 0.5, { xp: 0, level: 1, deaths: 0 }) : null;
    const foe = w2.spawn('fantassin', 'enemy', 0.5 + d, 0.5); foe.stats.damage = 0;
    foe.hp = 0; w2.step(1 / 30); w2.step(1 / 30);
    return { town: w2.town.xp, hero: hero?.hero.xp ?? null };
  };
  const r6 = killAt(6, true), r14 = killAt(14, true), r25 = killAt(25, false), one = heroXpForKill('fantassin');
  check(`XP de la ville a toute distance : kill a 6 cases d un Heros -> +${one} ; a 14 (au-dela de l ancienne portee) -> +${one} ; sans Heros a 25 -> +${one} ; le Heros affiche l XP de la ville`,
    r6.town === one && r14.town === one && r25.town === one && r6.hero === one && r14.hero === one && r25.hero === null && one > 0, { r6, r14, r25 });
}
console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
