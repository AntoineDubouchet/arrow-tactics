// Tests cibles SANS NAVIGATEUR de la fin de vague (2026-11-20, decision d'Antoine) : une vague repoussee ne donne
// plus RIEN (ni equipement, ni or, ni ressource, ni experience) ; elle prepare seulement la vague suivante. Remplace
// tests/sim/recompense.mts (recompense d'equipement de G46, retiree) ; les controles de niveau d'item de l'inventaire
// RPG, independants des vagues, sont conserves ici.
// Usage : node tests/run-sim.mjs fin-de-vague (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { createNewRun, applyWaveVictory, STARTING_GOLD } = await import(SRC + 'run/runState.ts');
const { createHeroInventory, addItem, applyInventoryAction, equipFromSlot, resolveEquipmentBonus } = await import(SRC + 'sim/inventory.ts');
const fs = await import('node:fs');
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };

// ---- 1. Vague repoussee : seule la vague suivante change dans la run.
{
  const run = createNewRun();
  run.mapSeed = 12345;
  const before = JSON.parse(JSON.stringify(run));
  const out = applyWaveVictory(run);
  const after = JSON.parse(JSON.stringify(run));
  const changed = Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(before[k]));
  check('vague 1 repoussee : rien n est rendu ni distribue ; dans la run, seul le numero de vague change (1 -> 2) : or, stock, Heros (XP, niveau, inventaire), armee, batiments identiques',
    out === undefined && JSON.stringify(changed) === '["waveNumber"]' && run.waveNumber === 2 && run.gold === STARTING_GOLD && !('pendingRewards' in run), { changed, or: run.gold, hero: run.hero });
  for (let i = 0; i < 9; i++) applyWaveVictory(run);
  const later = JSON.parse(JSON.stringify(run));
  check('dix vagues repoussees d affilee : vague 11, toujours aucun gain (or, bois, pierre, XP, inventaire inchanges)',
    run.waveNumber === 11 && later.gold === before.gold && JSON.stringify(later.resources) === JSON.stringify(before.resources) && JSON.stringify(later.hero) === JSON.stringify(before.hero), { vague: run.waveNumber, or: later.gold, stock: later.resources });
}

// ---- 2. Le systeme de recompense de vague n'existe plus dans les sources.
{
  const root = new URL('../../src/', import.meta.url);
  const gone = !fs.existsSync(new URL('run/waveRewards.ts', root)) && !fs.existsSync(new URL('ui/waveRewardPanel.ts', root));
  const main = fs.readFileSync(new URL('main.ts', root), 'utf8');
  check('modules de la recompense de vague retires (run/waveRewards.ts, ui/waveRewardPanel.ts) ; main.ts n annonce plus de recompense a la fin d une vague',
    gone && !/waveReward|pendingRewards|Récompense/.test(main), { gone });
}

// ---- 3. Niveaux d'item de l'inventaire RPG (independants des vagues, conserves).
{
  const inv = applyInventoryAction(createHeroInventory(), { type: 'add', itemId: 'starter_sword', level: 4 });
  check('item ajoute au sac avec son niveau', !!inv && inv.slots[0]?.itemId === 'starter_sword' && inv.slots[0]?.level === 4, inv?.slots[0]);
  const inv9 = equipFromSlot(addItem(createHeroInventory(), 'starter_sword', 9), 0)!;
  const bonus = resolveEquipmentBonus(inv9);
  check('Epee du debutant niveau 9 equipee : 24 + 4 x 8 = 56 points de degats physiques (560 internes, grille G65), niveau garde a l emplacement', bonus.damage === 560 && inv9.equippedLevels.mainHand === 9, { bonus: bonus.damage, levels: inv9.equippedLevels });
  const back = applyInventoryAction(inv9, { type: 'unequip', slot: 'mainHand' })!;
  check('retire : l item revient dans le sac avec son niveau 9', back.slots.find((s: any) => s?.itemId === 'starter_sword')?.level === 9 && back.equipped.mainHand === undefined, back.slots.filter(Boolean));
  const legacy: any = { slots: [{ kind: 'item', itemId: 'iron_helm' }, null], equipped: { shield: 'sturdy_shield' } };
  const lb = resolveEquipmentBonus(legacy);
  check('inventaire sans niveaux (ancienne sauvegarde) : lu comme niveau 1 (Bouclier robuste : +190 PV, grille G65)', lb.maxHp === 1900 && applyInventoryAction(legacy, { type: 'equip', from: 0 })!.equippedLevels.helmet === 1, lb);
}

console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
process.exit(failures ? 1 : 0);
