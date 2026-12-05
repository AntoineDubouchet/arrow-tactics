// Tests cibles SANS NAVIGATEUR de la nouvelle echelle des stats de combat (2026-11-22, G65) : une seule conversion
// interne -> affiche (HP_PER_PIP = 10, decision B2), grille de reference (Homme d'armes 120 PV / 8 degats), capacites
// et cadences inchangees, bonus fixes a l'echelle sans multiplier les pourcentages, precision interne conservee,
// Heros recrutes et montees de niveau (vivant et a terre) sans cumul, soins, defenses, ressources inchangees.
// Usage : node --import ../ts-register.mjs echelle-combat.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const C = await import(SRC + 'config/constants.ts');
const { World } = await import(SRC + 'sim/world.ts');
const { getUnit } = await import(SRC + 'data/units.ts');
const { getSpell } = await import(SRC + 'data/spells.ts');
const { getBuilding } = await import(SRC + 'data/buildings.ts');
const { getWallType, wallPieceMaxHp } = await import(SRC + 'data/walls.ts');
const { heroStatsForLevel, HERO_LEVELS, REPAIR_FULL_SECONDS } = await import(SRC + 'data/hero.ts');
const { HARVEST_NODE_KINDS } = await import(SRC + 'data/resources.ts');
const { TECHNOLOGIES } = await import(SRC + 'data/technologies.ts');
const { BALLISTA_UPGRADE } = await import(SRC + 'data/ballistaUpgrade.ts');
const { battleUnitInfo, heroSheetInfo } = await import(SRC + 'run/entityInfo.ts');
const { computePlayerUnitStats } = await import(SRC + 'run/playerUnitStats.ts');
const { computeEnemyUnitUpgradeEffects } = await import(SRC + 'run/enemyWaveEffects.ts');
const { effectiveBallistaMaxHp } = await import(SRC + 'run/ballistaUpgradeEffects.ts');
const { repairCost } = await import(SRC + 'run/buildingRepair.ts');
const { DEFAULT_META_PROGRESS } = await import(SRC + 'run/metaProgress.ts');
const { applyDamageToEntity } = await import(SRC + 'sim/damage.ts');
const DT = 1 / 30;
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
const P = C.HP_PER_PIP;
const MAP = { name: 'echelle', version: 1, width: 60, height: 60, obstacles: [], playerUnits: [], enemyUnits: [] };
const world = (seed = 1) => { const w = new World(seed); w.setMap(MAP); return w; };
const progress = (upgrades: Record<string, number> = {}) => ({ talents: { ...DEFAULT_META_PROGRESS, unlockedTalents: [], claimedWaveRewards: [] }, upgrades });
const row = (info: any, label: string) => info.rows.find((r: any) => r.label === label)?.value;
const steps = (w: any, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds * 30); i++) { w.step(DT); each?.(); } };

// ---- 1. Convention : stockage x10, une seule conversion a l'affichage.
{
  const w = world();
  const f = w.spawn('fantassin', 'player', 0.5, 0.5);
  const info = battleUnitInfo(f, 0);
  f.hp = 1173;
  const hurt = battleUnitInfo(f, 0);
  const hero = w.recruitHero('player', 4.5, 0.5);
  const sheet = heroSheetInfo(hero, 'Paladin', null);
  check('convention B2 conservee : HP_PER_PIP = 10 ; Homme d armes 1 200 / 80 internes -> fiche 120 PV, 8 degats (une seule division)', P === 10 && f.stats.maxHp === 1200 && f.stats.damage === 80 && info.hp.max === '120' && info.hp.current === '120' && row(info, 'Dégâts') === '8', { hp: info.hp, dmg: row(info, 'Dégâts') });
  check('PV actuels affiches en points entiers arrondis au-dessus (1 173 internes -> 118 / 120), precision interne intacte', hurt.hp.current === '118' && hurt.hp.max === '120' && f.hp === 1173, hurt.hp);
  check('Paladin recrute niv. 1 : 7 200 / 200 internes -> fiche 720 PV, 20 degats, PV pleins', hero.stats.maxHp === 7200 && hero.hp === 7200 && hero.stats.damage === 200 && sheet.hp.max === '720' && row(sheet, 'Dégâts') === '20', { hp: sheet.hp, dmg: row(sheet, 'Dégâts') });
}

// ---- 2. Grille de base (points affiches) et proprietes conservees.
{
  const grid: Record<string, [number, number]> = { villageois: [60, 0], piquier: [100, 6], fantassin: [120, 8], archer: [70, 9], mage: [120, 8], oracle: [70, 4], vengeur: [240, 16], sentinel: [1200, 8], cavalier: [430, 24], hero: [720, 20] };
  const got = Object.fromEntries(Object.keys(grid).map((id) => [id, [getUnit(id).stats.maxHp / P, getUnit(id).stats.damage / P]]));
  check('grille G65 (PV / degats affiches) : Villageois 60/0, Piquier 100/6, Homme d armes 120/8, Archer 70/9, Mage 120/8, Oracle 70/4, Vengeur 240/16, Sentinelle 1 200/8, Cavalier 430/24, Paladin 720/20', JSON.stringify(got) === JSON.stringify(grid), got);
  const same = (a: string, b: string) => JSON.stringify(getUnit(a).stats) === JSON.stringify(getUnit(b).stats);
  check('gardes et vagues : Maraudeur = Homme d armes, Ravageur = Vengeur, Traqueur = Archer, Feticheur = Mage, Colosse = Sentinelle, Razzieur = Cavalier', same('maraudeur', 'fantassin') && same('ravageur', 'vengeur') && same('traqueur', 'archer') && same('feticheur', 'mage') && same('colosse', 'sentinel') && same('razzieur', 'cavalier'));
  const kept = (id: string) => { const s = getUnit(id).stats; return [s.attackCooldown, s.attackRange, s.moveSpeed, s.aggroRange, s.missChance]; };
  const expectKept: Record<string, number[]> = { fantassin: [1, 0.95, 2.2, 9, 0.12], piquier: [1.2, 1.4, 2, 9, 0.08], archer: [2, 6, 2, 10, 0.05], mage: [2, 0.95, 1.8, 10, 0.3], oracle: [2, 0.95, 2, 10, 0.3], vengeur: [0.6, 0.95, 2.6, 9, 0.1], sentinel: [1.5, 0.95, 1.65, 9, 0.12], cavalier: [1.3, 1.2, 3.6, 10, 0.1], hero: [1.1, 1, 4.16, 9, 0.05], villageois: [1.6, 0.95, 2.2, 0, 0] };
  const gotKept = Object.fromEntries(Object.keys(expectKept).map((id) => [id, kept(id).map((v) => Math.round(v * 1000) / 1000)]));
  check('cadences, portees, vitesses, aggro et rates inchanges', JSON.stringify(gotKept) === JSON.stringify(expectKept), gotKept);
  const value = (id: string) => [getUnit(id).cost, JSON.stringify(getUnit(id).recruitCost ?? null), getUnit(id).populationCost];
  // ATTENTE ADAPTEE le 2026-11-30 (decision d'Antoine) : Villageois 40 nourriture (50 avant).
  check('valeur (XP, champ cost), prix de recrutement et population inchanges (Villageois 40 nourriture depuis le 2026-11-30)', JSON.stringify(['fantassin', 'archer', 'hero', 'villageois', 'mage'].map(value)) === JSON.stringify([[2, '{"food":80,"gold":30}', 1], [3, '{"food":60,"wood":40}', 1], [30, '{"food":150,"gold":50}', 2], [5, '{"food":40}', 1], [10, '{"food":100,"gold":60}', 3]]), ['fantassin', 'archer', 'hero', 'villageois', 'mage'].map(value));
  const fb = getUnit('mage').abilities![0] as any, heal = getUnit('oracle').abilities![0] as any, taunt = getUnit('sentinel').abilities![0] as any;
  check('capacites : Boule de feu 28 (recharge 5,5 s, 0,6 s, 2-6 cases, rayon 2) ; soin d Oracle 15 (4 s, 1 s, 4,5 cases) ; bouclier de Provocation 25 par ennemi', fb.damage === 280 && fb.cooldown === 5.5 && fb.castTime === 0.6 && fb.minRangeTiles === 2 && fb.maxRangeTiles === 6 && fb.radiusTiles === 2 && heal.amount === 150 && heal.cooldown === 4 && heal.castTime === 1 && heal.rangeTiles === 4.5 && taunt.baseShieldPerTarget === 250, { fb: fb.damage, heal: heal.amount, shield: taunt.baseShieldPerTarget });
  const s = getSpell('heal'), ww = getSpell('whirlwind');
  check('sorts : Soin 120 PV (12 mana, 2 s, 5 cases) ; Tourbillon inchange (15 mana, 5 s, 1 frappe / 0,5 s, rayon 2,25, 35 % de l attaque, recharge 15 s) ; tous deux au Paladin niv. 1', s.healAmount === 1200 && s.manaCost === 12 && s.castSeconds === 2 && s.rangeTiles === 5 && /120 PV/.test(s.description) && ww.manaCost === 15 && ww.whirlwind!.durationSeconds === 5 && ww.whirlwind!.pulseSeconds === 0.5 && ww.whirlwind!.radiusTiles === 2.25 && ww.whirlwind!.damageRatio === 0.35 && ww.cooldownSeconds === 15);
}

// ---- 3. Bonus fixes a l'echelle, pourcentages intacts, precision interne.
{
  const arch = computePlayerUnitStats('archer', progress({ forge_weapons: 1 }));
  const fant = computePlayerUnitStats('fantassin', progress({ barracks_training: 1, forge_armor: 1 }));
  const archLvl = computePlayerUnitStats('archer', progress({ archery: 1 }));
  check('Armes forgees +10 % : Archer 90 -> 99 internes (9,9 affiches, aucune troncature a 9) ; pourcentage toujours 10', arch.statOverrides?.damage === 99 && (TECHNOLOGIES.forge_weapons.effects[0]!.bonus as any).attackPercent === 10 && (TECHNOLOGIES.forge_armor.effects[0]!.bonus as any).hpPercent === 10, arch.statOverrides);
  check('Entrainement (+70 PV, +8) puis Armures +10 % : Homme d armes (1 200 + 700) x 1,1 = 2 090 PV, 160 degats', fant.maxHp === 2090 && fant.statOverrides?.damage === 160, { max: fant.maxHp, dmg: fant.statOverrides?.damage });
  check('Camp d archerie Niv. 2 : Archer +50 PV, +8 degats (1 200 / 170 internes)', archLvl.maxHp === 1200 && archLvl.statOverrides?.damage === 170, archLvl);
  // ATTENTE ADAPTEE le 2026-12-05 (un niveau de renfort toutes les trois vagues, decision d'Antoine ; toutes les deux
  // avant) : le niveau 3 arrive a la vague 10 (vague 6 avant) ; vague 3 encore au niveau 0, vague 4 au niveau 1.
  const w6 = computeEnemyUnitUpgradeEffects('fantassin', 10), w1 = computeEnemyUnitUpgradeEffects('fantassin', 1), m6 = computeEnemyUnitUpgradeEffects('mage', 10);
  const w3 = computeEnemyUnitUpgradeEffects('fantassin', 3), w4 = computeEnemyUnitUpgradeEffects('fantassin', 4);
  check('renfort de vague (un niveau toutes les trois vagues) : vagues 1 et 3 inchangees ; vague 4 (niveau 1) 144 PV ; vague 10 (niveau 3) Maraudeur 120 + 3 x 24 = 192 PV, 8 + 8 = 16 degats ; Feticheur +8 a la Boule de feu', w1.statOverrides.maxHp === 1200 && w1.statOverrides.damage === undefined && w3.statOverrides.maxHp === 1200 && w4.statOverrides.maxHp === 1440 && w6.statOverrides.maxHp === 1920 && w6.statOverrides.damage === 160 && m6.abilityDamageBonus === 80, { w1, w3, w4, w6, m6 });
  const w = world();
  const hero = w.recruitHero('player', 0.5, 0.5);
  w.queueHeroEquipment(hero.id, { maxHp: 190 * P, maxMana: 0, manaRegen: 0, damage: 24 * P, magicDamage: 0, attackSpeed: 0, moveSpeed: 0, procs: [] });
  w.step(DT);
  check('equipement (points affiches x HP_PER_PIP une fois) : Bouclier robuste +190, Epee +24 -> Paladin 910 PV, 44 degats', hero.stats.maxHp === 9100 && hero.stats.damage === 440, { max: hero.stats.maxHp, dmg: hero.stats.damage });
}

// ---- 4. Heros : recrutement a un niveau de ville avance, montee de niveau vivant et a terre, aucun cumul.
{
  const w = world(3);
  w.spawnBuilding(getBuilding('ballista'), 'player', 12.5, 12.5, { kind: 'building', x: 12.5, z: 12.5, tilesX: 2, tilesZ: 2 } as any);
  w.addTownXp(HERO_LEVELS[4]!.xp);
  const a = w.recruitHero('player', 0.5, 0.5);
  const b = w.recruitHero('player', 3.5, 0.5);
  const l5 = heroStatsForLevel(5);
  check('Heros recrute ville niv. 5 : stats du niveau 5 une seule fois (720 + 4 x 180 = 1 440 PV, 20 + 4 x 5 = 40 degats), PV pleins', w.town.level === 5 && a.hero.level === 5 && a.stats.maxHp === 14400 && a.hp === 14400 && a.stats.damage === 400 && l5.maxHp === 14400 && b.stats.maxHp === 14400, { lvl: w.town.level, max: a.stats.maxHp, hp: a.hp, dmg: a.stats.damage });
  a.hp = 7000;
  applyDamageToEntity(b, 1e9, 'physical');
  w.step(DT);
  w.addTownXp(HERO_LEVELS[5]!.xp - w.town.xp);
  w.step(DT);
  const l6 = heroStatsForLevel(6);
  check('montee au niveau 6 : vivant -> PV max +180 et PV actuels du meme ecart (700 -> 880), a terre -> PV max a jour, toujours 0', w.town.level === 6 && a.stats.maxHp === 16200 && a.hp === 8800 && a.stats.damage === 450 && !b.alive && b.hp === 0 && b.stats.maxHp === l6.maxHp, { a: [a.stats.maxHp, a.hp], b: [b.alive, b.hp, b.stats.maxHp] });
  steps(w, 16);
  check('retour en jeu du Heros a terre : PV pleins au maximum du niveau 6, sans gain ajoute une 2e fois', b.alive && b.hp === 16200 && b.stats.maxHp === 16200 && b.stats.damage === 450 && a.stats.maxHp === 16200, { b: [b.alive, b.hp, b.stats.maxHp, b.stats.damage] });
  w.addTownXp(1);
  w.step(DT);
  check('XP gagnee sans changement de niveau : aucun gain recalcule ni cumule', a.stats.maxHp === 16200 && b.stats.maxHp === 16200 && a.hp === 8800, { a: a.stats.maxHp, b: b.stats.maxHp, hp: a.hp });
}

// ---- 5. Soins reellement appliques.
{
  const w = world();
  const hero = w.recruitHero('player', 0.5, 0.5);
  hero.hp = 3000;
  w.issueCommand({ kind: 'cast', entityIds: [hero.id], spellId: 'heal', targetEntityId: hero.id });
  steps(w, 2.3);
  const w2 = world();
  w2.spawn('oracle', 'player', 0.5, 0.5);
  const ally = w2.spawn('fantassin', 'player', 2.5, 0.5);
  ally.order = { type: 'guard' };
  ally.hp = 200;
  let healed = 0;
  steps(w2, 1.5, () => { for (const e of w2.abilityEvents) if (e.type === 'heal') healed += e.healed; });
  check('Soin du Paladin : +1 200 internes (300 -> 420 PV affiches) ; Oracle : +150 (15 PV) sur un Homme d armes blesse', hero.hp === 4200 && healed === 150 && ally.hp === 350, { hero: hero.hp, healed, ally: ally.hp });
}

// ---- 6. Defenses, fortifications, travail, ressources.
{
  const t = getBuilding('tower');
  const wt = getWallType('palisade');
  check('Tour 360 PV, fleche 30, 2,5 s (rangs : +15 % de PV, +5 % de degats et de cadence, +1 fleche, 2026-11-30, tests/sim/tour-rangs) ; Baliste 600 PV, 960 au Niv. 5 (+15 % par rang depuis le 2026-11-30 ; 1 560 avant) ; carreau 60 toutes les 5 s, +10 % par rang (tir brutal, 2026-12-01 ; 24 toutes les 2,3 s et Tir rapide avant)', t.maxHp === 3600 && t.hpPerLevel === undefined && t.attack!.damage === 300 && t.attack!.damagePercentPerLevel === 5 && t.attack!.attackSpeedPercentPerLevel === 5 && t.attack!.arrowsPerLevel === 1 && t.attack!.cooldownSeconds === 2.5 && t.attack!.rangeTiles === 25 && getBuilding('ballista').maxHp === 6000 && effectiveBallistaMaxHp({ ballista: 4 }) === 9600 && C.PLAYER_ARROW_DAMAGE === 600 && BALLISTA_UPGRADE.damagePercentPerLevel === 10 && C.PLAYER_ARROW_COOLDOWN === 5);
  check('Palissade 360 PV par case (720 le segment de 2), porte 480 par case ; Hotel de ville 720 PV', wallPieceMaxHp(wt, 'segment', 2) === 7200 && wallPieceMaxHp(wt, 'gate', 2) === 9600 && getBuilding('townhall').maxHp === 7200);
  const w = world();
  const hero = w.recruitHero('player', 0.5, 0.5);
  const barrel = w.addDestructible('barrel', 1.9, 0.5);
  w.issueCommand({ kind: 'attack', entityIds: [hero.id], targetEntityId: barrel.id });
  let hits = 0;
  steps(w, 6, () => { for (const e of w.combatEvents) if (e.attackerId === hero.id && e.result === 'hit') hits++; });
  check('Baril 40 PV : le Paladin niv. 1 le casse toujours en deux coups', getBuilding('barrel').maxHp === 400 && !barrel.alive && hits === 2, { hits, alive: barrel.alive });
  const rc = repairCost('townhall', 0.5);
  check('reparation : cout par PROPORTION reparee inchange (Hotel de ville a 50 % : 7,5 or, 5 bois, 5 pierre), 10 s pour 100 %', rc.gold === 7.5 && rc.wood === 5 && rc.stone === 5 && REPAIR_FULL_SECONDS === 10, rc);
  // ATTENTE ADAPTEE le 2026-11-24 (G71, reserves des gisements et petits gisements) : pierre 3 500 et or 5 000 (250 / 250 avant) ; G65 lui-meme ne touche pas aux ressources.
  // ATTENTE ADAPTEE le 2026-12-05 (arbre a 450 bois, decision d'Antoine avec les grands chenes ; 250 avant).
  check('ressources (hors G65) : arbre 450 bois (05/12), pierre 3 500, or 5 000 (G71), buisson de baies 350 nourriture (G72)', HARVEST_NODE_KINDS.wood.amount === 450 && HARVEST_NODE_KINDS.stone.amount === 3500 && HARVEST_NODE_KINDS.gold.amount === 5000 && HARVEST_NODE_KINDS.food.amount === 350);
  const segments = (maxHp: number) => { const pips = Math.round(maxHp / P); let n = 0; if (pips >= C.HEALTH_BAR_SEGMENT_MIN_PIPS) for (let hp = C.HEALTH_BAR_SEGMENT_INTERVAL; hp < pips; hp += C.HEALTH_BAR_SEGMENT_INTERVAL) n++; return n; };
  check('barres de PV : meme decoupage qu avant (Homme d armes et Cavalier sans trait, Paladin 2, Sentinelle 4)', segments(1200) === 0 && segments(4300) === 0 && segments(7200) === 2 && segments(12000) === 4, [segments(1200), segments(4300), segments(7200), segments(12000)]);
}

// ---- 7. Duels de reference : coups pour tuer.
{
  const hitsOf = (attacker: string, seed: number) => {
    const w = world(seed);
    const a = attacker === 'hero' ? w.recruitHero('player', 0.5, 0.5) : w.spawn(attacker, 'player', 0.5, 0.5);
    const foe = w.spawn('maraudeur', 'enemy', 3.5, 0.5);
    let hitsA = 0, hitsF = 0;
    for (let i = 0; i < 30 * 60 && a.alive && foe.alive; i++) { w.step(DT); for (const e of w.combatEvents) if (e.result === 'hit') { if (e.attackerId === a.id) hitsA++; else if (e.attackerId === foe.id) hitsF++; } }
    return { winner: a.alive ? 'a' : 'foe', hits: a.alive ? hitsA : hitsF };
  };
  const duels = [1, 2, 3, 4, 5, 6].map((s) => hitsOf('fantassin', s));
  const hero = [1, 2, 3].map((s) => hitsOf('hero', s));
  check('Homme d armes contre Maraudeur : le vainqueur tue en 15 coups exactement (5 avant)', duels.every((d) => d.hits === 15), duels);
  check('Paladin niv. 1 contre Maraudeur : vainqueur, 6 coups (2 avant)', hero.every((d) => d.winner === 'a' && d.hits === 6), hero);
}

if (failures) console.log(`${failures} ECHEC(S)`);
else console.log('tout OK');
