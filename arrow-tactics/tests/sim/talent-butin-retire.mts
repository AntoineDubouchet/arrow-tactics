// Tests cibles SANS NAVIGATEUR du retrait du talent « Butin de guerre » (2026-11-23, G70, decision d'Antoine) : la
// sauvegarde qui l'avait achete est migree au CHARGEMENT (run/metaProgress.ts, REMOVED_TALENT_REFUNDS) — son rang
// (1 point) est rembourse UNE seule fois, meme apres plusieurs chargements avec ou sans sauvegarde entre eux ; les
// autres talents (dont ceux achetes apres lui : Tir rapide, Mitraillette, Reflexes), les points disponibles et les
// records sont gardes ; aucune remise a zero du profil. Donnees de test : un localStorage en memoire (jamais celui
// du joueur).
// Usage : node --import ../ts-register.mjs talent-butin-retire.mts (ou npm run test:sim)
const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); },
};
const SRC = new URL('../../src/', import.meta.url).href;
const { TALENTS, listFounderTalents, talentsByTier } = await import(SRC + 'data/talents.ts');
const { loadMetaProgress, saveMetaProgress, canUnlockTalent, unlockTalent, resetTalentPoints, TALENT_TREE_VERSION } = await import(SRC + 'run/metaProgress.ts');
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
const KEY = 'arrow-tactics.meta-progress.v1';

// Sauvegarde d'avant la passe : racine, Butin de guerre, puis des talents achetes APRES lui (Tir rapide et son
// descendant Mitraillette, Reflexes), 3 points libres, records.
const old = {
  talentTreeVersion: TALENT_TREE_VERSION,
  talentPoints: 3,
  unlockedTalents: ['or_depart', 'butin_de_guerre', 'tir_rapide', 'mitraillette', 'reflexes_fantassin'],
  firstRunPointGranted: true,
  highestWaveReached: 14,
  claimedWaveRewards: [5, 10],
};
store.set(KEY, JSON.stringify(old));

{
  const a = loadMetaProgress();
  const b = loadMetaProgress();
  check('chargement : Butin de guerre retire et rembourse (3 + 1 = 4 points) ; Tir rapide, Mitraillette, Reflexes et la racine gardes, dans leur ordre ; records gardes (vague 14, paliers 5 et 10, premier point) ; pas de remise a zero',
    a.unlockedTalents.join(',') === 'or_depart,tir_rapide,mitraillette,reflexes_fantassin' && a.talentPoints === 4 && a.highestWaveReached === 14 && JSON.stringify(a.claimedWaveRewards) === '[5,10]' && a.firstRunPointGranted === true && a.talentTreeVersion === TALENT_TREE_VERSION, a);
  check('deux chargements SANS sauvegarde entre eux : meme resultat (4 points), aucun remboursement cumule', JSON.stringify(b) === JSON.stringify(a), b);
  saveMetaProgress(a);
  const saved = JSON.parse(store.get(KEY)!);
  const c = loadMetaProgress(); const d = loadMetaProgress();
  check('apres une sauvegarde : le JSON ne contient plus Butin de guerre ; chargements suivants : toujours 4 points (remboursement unique)',
    !saved.unlockedTalents.includes('butin_de_guerre') && saved.talentPoints === 4 && c.talentPoints === 4 && d.talentPoints === 4 && c.unlockedTalents.join(',') === a.unlockedTalents.join(','), { saved, c: c.talentPoints, d: d.talentPoints });
  // Acces aux talents : les descendants achetes restent utilisables et l'arbre reste coherent.
  check('arbre : Butin de guerre absent, 4 talents ; fondateurs Tir rapide et Reflexes (branche Economie vide ignoree), palier 2 Mitraillette sous Tir rapide',
    !('butin_de_guerre' in TALENTS) && Object.keys(TALENTS).length === 4 && listFounderTalents().map((t: any) => t.id).join(',') === 'tir_rapide,reflexes_fantassin' && talentsByTier()[1]!.map((t: any) => t.id).join(',') === 'mitraillette' && TALENTS.mitraillette.requires === 'tir_rapide');
  check('talents achetes : aucun ne redevient achetable (deja possedes) ; le talent retire n est plus achetable ; reinitialisation : rembourse 1 + 1 + 2 + 1 = 5 points, sans erreur',
    ['or_depart', 'tir_rapide', 'mitraillette', 'reflexes_fantassin'].every((id) => !canUnlockTalent(c, id)) && !canUnlockTalent(c, 'butin_de_guerre') && !unlockTalent(c, 'butin_de_guerre') && c.talentPoints === 4
      && (() => { const r = { ...c, unlockedTalents: [...c.unlockedTalents] }; resetTalentPoints(r); return r.talentPoints === 9 && r.unlockedTalents.length === 0; })());
}

// Profil neuf apres reinitialisation des talents : la racine puis les fondateurs restent achetables (acces aux branches).
{
  store.set(KEY, JSON.stringify({ ...old, unlockedTalents: ['or_depart', 'butin_de_guerre'], talentPoints: 0 }));
  const p = loadMetaProgress();
  const before = p.talentPoints;
  const t1 = unlockTalent(p, 'tir_rapide'); const t2 = !canUnlockTalent(p, 'mitraillette'); // 0 point restant apres Tir rapide
  check('sauvegarde avec racine + Butin de guerre seulement, 0 point : 1 point rembourse, Tir rapide achetable aussitot (branche accessible), Mitraillette ensuite faute de points',
    before === 1 && p.unlockedTalents.join(',') === 'or_depart,tir_rapide' && t1 && t2 && p.talentPoints === 0, { before, p });
}

// Sauvegarde sans Butin de guerre : inchangee.
{
  const plain = { ...old, unlockedTalents: ['or_depart', 'tir_rapide'], talentPoints: 2 };
  store.set(KEY, JSON.stringify(plain));
  const p = loadMetaProgress();
  check('sauvegarde sans Butin de guerre : chargee telle quelle (2 points, 2 talents, records)', p.talentPoints === 2 && p.unlockedTalents.join(',') === 'or_depart,tir_rapide' && p.highestWaveReached === 14, p);
}

console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
