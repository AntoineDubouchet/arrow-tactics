// Tests EN JEU du HUD V1 (2026-11-22, G67), run reelle graine 12345, carte de reference :
//  - depart SANS Heros : bandeau superieur (ville a gauche, vague au centre, economie a droite), minimap en bas a
//    droite, bloc Heros masque, aucune fiche, bouton Construire grise (aucun constructeur selectionne) ;
//  - premier puis second Heros : bloc Heros en bas a gauche, carte active detaillee, sorts SOUS la carte (quatre
//    emplacements fixes depuis le 2026-11-23 : Soin, Tourbillon, puis deux vides dont l'ultime), carte compacte du
//    Heros inactif au-dessus ; changement de Heros actif par le portrait ;
//    sort au clavier lance par le Heros actif seul ; inventaire du Heros actif (touche I, bouton) ;
//  - barre Construire (touche B) : tuiles illustrees par le vrai modele, nom, cout ; carte d'une tuile dans la fenetre ;
//    batiment verrouille : niveau requis et raison ecrits ;
//  - fiche contextuelle : unite, groupe, batiment producteur (recrutement illustre, refus faute de ressources avec la
//    raison ecrite, file de production), ressource (clic gauche) ; la cible d'un ordre de recolte (clic droit) ne
//    remplace pas la fiche des unites ;
//  - aucun clic, glisser ni molette ne traverse un panneau du HUD ; la minimap deplace toujours la camera ;
//  - annonces : le depot d'une boucle de recolte est silencieux, un depot commande s'annonce ;
//  - 1600 x 900 et 1024 x 640 : aucun recouvrement entre le bandeau, le bloc Heros, la barre Construire ouverte, la
//    fiche et la minimap ; tailles minimales des textes et des boutons ; six Heros ;
//  - disposition personnalisee : les reglages locaux des anciens blocs sont retires, celui de la minimap est garde.
// PREPARATION declaree : Villageois arretes (pas de reprise automatique), Heros crees sans Auberge (L.addTestHero),
// stocks fixes par window.arrowEconomy.set, cargo d'un Villageois rempli a la main pour les deux depots ; la Maison
// est exigee au niveau 2 de la ville le temps du controle du verrou (tous les batiments sont de niveau 1 dans les
// donnees actuelles ; meme procede que depart-sans-heros-jeu.cjs), puis remise a sa valeur.
// Usage : node tests/run-game.mjs hud-v1
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1500) : ''}`); };

const HELPERS = () => {
  const shown = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x0: Math.round(r.left), y0: Math.round(r.top), x1: Math.round(r.right), y1: Math.round(r.bottom) }; };
  window.__box = (sel) => { const el = document.querySelector(sel); return shown(el) ? rect(el) : null; };
  const img = (el) => !!el && !el.hidden && el.complete && el.naturalWidth > 0;
  /** Boites des blocs du HUD (null : bloc non affiche). */
  window.__boxes = () => ({ w: innerWidth, h: innerHeight, ville: window.__box('.town-xp'), vague: window.__box('.wave-indicator'), economie: window.__box('.economy-hud'), heros: window.__box('.hero-block'), construire: window.__box('.build-menu-button'), tuiles: window.__box('.build-menu-panel'), fiche: window.__box('.entity-info'), minimap: window.__box('.minimap') });
  /** Fiche contextuelle affichee, ou null. */
  window.__fiche = () => {
    const f = document.querySelector('.entity-info'); if (!shown(f)) return null;
    const hp = f.querySelector('.entity-info-hp');
    return {
      type: f.querySelector('.entity-info-kind')?.textContent ?? null, titre: f.querySelector('.entity-info-title')?.textContent ?? null, camp: f.querySelector('.entity-info-team')?.textContent ?? null,
      image: img(f.querySelector('.entity-info-illustration img')),
      jauge: hp && shown(hp) ? [hp.querySelector('.entity-info-label').textContent, hp.querySelector('.entity-info-value').textContent] : null,
      groupes: [...f.querySelectorAll('.entity-info-group-title')].map((e) => e.textContent),
      pastilles: [...f.querySelectorAll('.entity-info-composition-line')].map((l) => ({ texte: l.textContent, image: img(l.querySelector('img')) })),
      actions: [...f.querySelectorAll('.entity-info-action')].map((b) => ({ id: b.dataset.action, groupe: b.closest('.entity-info-group')?.querySelector('.entity-info-group-title')?.textContent ?? null, texte: b.textContent, grise: b.disabled, colonnes: b.classList.contains('entity-info-action--rich'), image: img(b.querySelector('.entity-info-action-icon')), raison: b.nextElementSibling && !b.nextElementSibling.hidden ? b.nextElementSibling.textContent : '', barre: !!b.querySelector('.entity-info-progress') })),
    };
  };
  /** Bloc Heros : cartes, emplacements de sort affiches, bouton Inventaire. */
  window.__heros = () => ({
    bloc: window.__box('.hero-block'), pile: window.__box('.hero-panels'), defile: getComputedStyle(document.querySelector('.hero-panels')).overflowY, pileDefile: document.querySelector('.hero-panels').classList.contains('hero-panels--scroll'),
    cartes: [...document.querySelectorAll('.hero-panels .hero-panel')].map((c) => ({ id: +c.dataset.heroId, active: c.classList.contains('hero-panel--active'), nom: c.querySelector('.hero-panel-name').textContent, nomVisible: shown(c.querySelector('.hero-panel-name')), niveau: c.querySelector('.hero-level-badge').textContent, pv: shown(c.querySelector('.hero-bar--hp')), mana: shown(c.querySelector('.hero-bar--mana')), portrait: img(c.querySelector('.hero-panel-portrait img')), ...rect(c) })),
    sorts: [...document.querySelectorAll('.hero-actions .hero-action-slot')].filter(shown).map((s) => ({ nom: s.title.split(' — ')[0], touche: s.querySelector('.hero-action-key').textContent, cout: s.querySelector('.hero-action-cost').textContent, grise: s.classList.contains('hero-action-slot--off'), actif: s.classList.contains('hero-action-slot--active'), vide: s.classList.contains('hero-action-slot--empty'), ultime: s.classList.contains('hero-action-slot--ultimate'), ...rect(s) })),
    barreDefile: (() => { const b = document.querySelector('.hero-actions'); return b.scrollWidth > b.clientWidth + 0.5; })(),
    emplacements: document.querySelectorAll('.hero-actions .hero-action-slot').length,
    barre: document.querySelector('.hero-actions').title,
    inventaire: window.__box('.hud-inventory-button'),
  });
  /** Tuiles de la barre Construire. */
  window.__tuiles = () => [...document.querySelectorAll('.build-menu-item')].map((b) => ({ id: b.dataset.buildingId, nom: b.querySelector('.build-menu-name').textContent, cout: b.querySelector('.build-menu-cost').textContent, image: img(b.querySelector('.build-menu-thumb img')), grise: b.disabled, verrou: b.classList.contains('build-menu-item--locked'), niveau: b.querySelector('.build-menu-unlock')?.textContent ?? null, raison: b.querySelector('.build-menu-reason')?.textContent ?? null, description: b.querySelector('.build-menu-description')?.textContent ?? null, ...rect(b) }));
  /** Carte de la tuile survolee (null : aucune affichee). */
  window.__carte = () => { const t = [...document.querySelectorAll('.build-menu-tip')].find(shown); return t ? { texte: t.textContent, ...rect(t) } : null; };
  window.__sel = () => JSON.stringify({ unites: window.arrowInspection.builders().slice().sort(), groupe: window.arrowInspection.group().slice().sort(), batiment: window.arrowInspection.primary() });
  window.__police = (sel) => { const el = [...document.querySelectorAll(sel)].find(shown); return el ? parseFloat(getComputedStyle(el).fontSize) : null; };
  window.__annonce = () => document.querySelector('.wave-indicator-notice')?.textContent ?? '';
};

const overlap = (a, b) => !!a && !!b && a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const BLOCS = ['ville', 'vague', 'economie', 'heros', 'construire', 'tuiles', 'fiche', 'minimap'];
/** Paires de blocs affiches qui se recouvrent, et blocs qui sortent de la fenetre. */
const clashes = (B) => { const out = []; for (let i = 0; i < BLOCS.length; i++) { const a = B[BLOCS[i]]; if (!a) continue; if (a.x0 < 0 || a.y0 < 0 || a.x1 > B.w || a.y1 > B.h) out.push(`${BLOCS[i]} hors fenetre`); for (let j = i + 1; j < BLOCS.length; j++) if (overlap(a, B[BLOCS[j]])) out.push(`${BLOCS[i]}/${BLOCS[j]}`); } return out; };
const mid = (b) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  let p = await L.openSurvival(ctx, '?seed=12345', errors);
  await p.evaluate(HELPERS);
  const toScreen = (x, z, lift = 0) => p.evaluate(([x, z, lift]) => window.__toScreen(x, z, window.__S.surfaceY(x, z) + lift), [x, z, lift]);
  const click = async (x, z, lift = 0, button = 'left') => { const s = await toScreen(x, z, lift); await p.mouse.click(s.x, s.y, { button }); await L.wait(p, 350); };
  const fiche = () => p.evaluate(() => window.__fiche());
  const boxes = () => p.evaluate(() => window.__boxes());
  const sel = () => p.evaluate(() => window.__sel());
  const escape = async () => { await p.keyboard.press('Escape'); await L.wait(p, 250); if (await p.evaluate(() => !!document.querySelector('.screen-pause.screen-overlay--visible'))) { await p.keyboard.press('Escape'); await L.wait(p, 250); } };
  /** Attend qu'une lecture de la page soit vraie (les vignettes arrivent une image apres leur demande). */
  const until = (fn, arg, timeout = 8000) => p.waitForFunction(fn, arg, { timeout, polling: 100 }).then(() => true).catch(() => false);

  // PREPARATION : Villageois immobiles, reperes du camp.
  const info = await p.evaluate(() => {
    const w = window.__world; const th = w.entities.find((e) => e.unitId === 'townhall');
    const vils = w.entities.filter((e) => e.worker && e.alive && e.team === 'player');
    w.issueCommand({ kind: 'stop', entityIds: vils.map((e) => e.id) });
    for (const e of vils) e.worker.autoRetryIn = 1e9;
    for (const e of w.entities) if (e.team === 'enemy') e.stats.damage = 0;
    const near = (res) => [...w.resourceNodes.values()].filter((n) => n.resource === res && !w.depletedResourceNodes.has(n.id)).sort((a, b) => Math.hypot(a.x - th.x, a.z - th.z) - Math.hypot(b.x - th.x, b.z - th.z))[0];
    const node = (n) => ({ id: n.id, x: n.x, z: n.z, bx: n.block ? n.block.maxX + 0.6 : n.x + 1.2 });
    return { th: { id: th.id, x: th.x, z: th.z }, vil: vils.map((e) => ({ id: e.id, x: e.x, z: e.z })), gold: node(near('gold')), wood: node(near('wood')) };
  });
  await p.mouse.move(800, 450); await L.wait(p, 300);

  // ---- 1. Depart sans Heros.
  const B0 = await boxes();
  // ATTENTE ADAPTEE (2026-12-05) : les compteurs Villageois et Militaires (classe economy-hud-item aussi) comptes a part.
  const start = await p.evaluate(() => ({ heros: window.arrowHeroes.list().length, ville: document.querySelector('.hero-xp-line').textContent, vague: document.querySelector('.wave-indicator').textContent, economie: [...document.querySelectorAll('.economy-hud-item:not(.economy-hud-counter)')].filter((e) => e.getClientRects().length > 0).length, compteurs: document.querySelectorAll('.economy-hud-counter').length, construireGrise: document.querySelector('.build-menu-button').disabled }));
  check('depart sans Heros : ville en haut a gauche (« Hôtel de ville · Niv. 1 », « Ville » avant le 04/12), vague au centre, economie en haut a droite (5 valeurs, puis les compteurs Villageois et Militaires depuis le 05/12), minimap en bas a droite, bouton Construire en bas au centre et grise ; ni bloc Heros ni fiche ; aucun recouvrement',
    start.heros === 0 && B0.heros === null && B0.fiche === null && B0.tuiles === null && !!B0.ville && B0.ville.x0 <= 20 && B0.ville.y0 <= 20 && /^Hôtel de ville · Niv\. 1/.test(start.ville)
      && !!B0.vague && Math.abs(mid(B0.vague).x - B0.w / 2) <= 2 && B0.vague.y0 <= 20 && /^Vague \d+/.test(start.vague) && !!B0.economie && B0.economie.x1 >= B0.w - 20 && B0.economie.y0 <= 20 && start.economie === 5 && start.compteurs === 2
      && !!B0.minimap && B0.minimap.x1 >= B0.w - 20 && B0.minimap.y1 >= B0.h - 20 && !!B0.construire && B0.construire.y1 >= B0.h - 20 && Math.abs(mid(B0.construire).x - B0.w / 2) < B0.w * 0.2 && start.construireGrise && clashes(B0).length === 0,
    { ...start, recouvrements: clashes(B0), boites: B0 });

  // ---- 2. Premier Heros, puis second : bloc Heros, sorts sous la carte active, Heros actif, clavier, inventaire.
  const h1 = await L.addTestHero(p, { x: info.th.x - 4, z: info.th.z + 7 });
  await until(() => window.__heros().cartes.every((c) => c.portrait));
  const one = await p.evaluate(() => window.__heros());
  const c1 = one.cartes[0];
  // ATTENTE ADAPTEE le 2026-11-23 (finition du HUD V1) : quatre emplacements fixes, TOUS affiches ; avant : six
  // emplacements dont seuls les deux occupes etaient affiches.
  check('premier Heros : bloc en bas a gauche ; carte detaillee (portrait, nom, niveau, PV, mana) ; quatre emplacements fixes SOUS la carte, entierement dans le bloc et sans defilement : Soin touche 1 et Tourbillon touche 2 utilisables (cout en mana), 3 et 4 vides sans cout, le 4 reserve a l ultime ; bouton Inventaire a droite des sorts, dans le bloc',
    !!one.bloc && one.bloc.x0 <= 20 && one.bloc.y1 >= B0.h - 20 && one.cartes.length === 1 && c1.id === h1 && c1.active && /^Paladin/.test(c1.nom) && c1.nomVisible && c1.niveau === '1' && c1.pv && c1.mana && c1.portrait
      && one.emplacements === 4 && one.sorts.length === 4 && one.sorts[0].nom === 'Soin' && one.sorts[0].touche === '1' && one.sorts[1].nom === 'Tourbillon' && one.sorts[1].touche === '2' && one.sorts.slice(0, 2).every((s) => /^\d+$/.test(s.cout) && !s.grise && !s.vide)
      && one.sorts.slice(2).every((s, i) => s.vide && s.cout === '' && s.touche === String(i + 3)) && one.sorts[3].ultime && !one.sorts[2].ultime && !one.barreDefile
      && one.sorts.every((s) => s.y0 >= c1.y1 - 1 && s.x0 >= one.bloc.x0 && s.x1 <= one.bloc.x1 && s.y1 <= one.bloc.y1 && s.x1 - s.x0 >= 44)
      && !!one.inventaire && one.inventaire.x0 >= one.sorts[3].x1 && one.inventaire.x1 <= one.bloc.x1 && one.inventaire.y1 <= one.bloc.y1 && one.inventaire.y0 >= c1.y1 - 1,
    one);
  const h2 = await L.addTestHero(p, { x: info.th.x + 3, z: info.th.z + 8 });
  await until(() => window.__heros().cartes.every((c) => c.portrait));
  const two = await p.evaluate(() => ({ ...window.__heros(), actif: window.arrowHeroes.activeId() }));
  const [a1, a2] = [two.cartes.find((c) => c.id === h1), two.cartes.find((c) => c.id === h2)];
  check('second Heros : le premier reste actif (carte detaillee) ; le second a une carte compacte au-dessus (portrait, PV, mana, sans nom) ; une seule barre de sorts',
    two.cartes.length === 2 && two.actif === h1 && a1.active && !a2.active && a2.y1 <= a1.y0 + 1 && (a2.x1 - a2.x0) < (a1.x1 - a1.x0) / 2 && a2.portrait && a2.pv && a2.mana && !a2.nomVisible && two.sorts.length === 4 && /Paladin 1$/.test(two.barre) && !two.pileDefile,
    { cartes: two.cartes, barre: two.barre, actif: two.actif });
  await p.screenshot({ path: L.OUT + 'hud-v1-deux-heros.png' });
  await p.locator(`.hero-panel[data-hero-id="${h2}"] .hero-panel-portrait`).click(); await L.blur(p); await L.wait(p, 400);
  const swap = await p.evaluate(() => ({ ...window.__heros(), actif: window.arrowHeroes.activeId(), selection: window.arrowInspection.builders() }));
  check('clic sur le portrait compact : ce Heros devient actif (carte detaillee, sorts « de Paladin 2 ») et selectionne ; l autre passe en carte compacte',
    swap.actif === h2 && J(swap.selection) === J([h2]) && swap.cartes.find((c) => c.id === h2).active && !swap.cartes.find((c) => c.id === h1).active && /Paladin 2$/.test(swap.barre) && swap.sorts.length === 4, { actif: swap.actif, selection: swap.selection, barre: swap.barre });
  const mana = await p.evaluate(([h1, h2]) => [window.__world.getById(h1).hero.mana, window.__world.getById(h2).hero.mana], [h1, h2]);
  await L.blur(p); await p.keyboard.press('Digit2'); await L.wait(p, 350);
  const cast = await p.evaluate(([h1, h2]) => ({ h1: !!window.__world.getById(h1).hero.whirlwind, h2: !!window.__world.getById(h2).hero.whirlwind, mana: [window.__world.getById(h1).hero.mana, window.__world.getById(h2).hero.mana], sorts: window.__heros().sorts.map((s) => [s.nom, s.actif]) }), [h1, h2]);
  check('touche 2 : Tourbillon lance par le Heros ACTIF seul (mana depense), emplacement surligne pendant le sort', cast.h2 && !cast.h1 && cast.mana[1] < mana[1] && cast.mana[0] >= mana[0] - 1e-6 && cast.sorts[1][1] === true && cast.sorts[0][1] === false, { cast, mana });
  await p.keyboard.press('KeyI'); await L.wait(p, 400);
  const inv1 = await p.evaluate(() => ({ ouvert: !document.querySelector('.hero-inventory').hidden, titre: document.querySelector('.hero-inventory-title').textContent }));
  await p.keyboard.press('KeyI'); await L.wait(p, 250);
  await p.locator('.hud-inventory-button').click(); await L.blur(p); await L.wait(p, 400);
  const inv2 = await p.evaluate(() => ({ ouvert: !document.querySelector('.hero-inventory').hidden, titre: document.querySelector('.hero-inventory-title').textContent }));
  await p.keyboard.press('KeyI'); await L.wait(p, 250);
  const inv3 = await p.evaluate(() => !document.querySelector('.hero-inventory').hidden);
  check('inventaire du Heros actif : touche I, puis bouton Inventaire du bloc ; touche I pour fermer', inv1.ouvert && /^Paladin 2/.test(inv1.titre) && inv2.ouvert && /^Paladin 2/.test(inv2.titre) && !inv3, { inv1, inv2, inv3 });
  await L.wait(p, 4200); // fin du Tourbillon

  // ---- 3. Barre Construire : tuiles illustrees, carte d'une tuile, verrou.
  await escape();
  await click(info.vil[0].x, info.vil[0].z, 0.5);
  const selVil = await p.evaluate(() => window.arrowInspection.builders());
  await p.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    const B = await import(urls.find((n) => n.includes('/src/data/buildings.ts')));
    const saved = B.BUILDINGS.house.requiredTownLevel;
    B.BUILDINGS.house.requiredTownLevel = 2;
    window.__restoreHouse = () => { B.BUILDINGS.house.requiredTownLevel = saved; };
  });
  await L.blur(p); await p.keyboard.press('KeyB'); await L.wait(p, 500);
  const thumbs = await until(() => window.__tuiles().length > 0 && window.__tuiles().every((t) => t.image), null, 15000);
  const tiles = await p.evaluate(() => window.__tuiles());
  const Bbuild = await boxes();
  const house = tiles.find((t) => t.id === 'house');
  check('Villageois selectionne, touche B : grille de tuiles (vignette du modele chargee, nom, cout) entre le bloc Heros et la minimap ; Maison exigee au niveau 2 (preparation) : verrouillee, grisee, « Débloqué au niveau : 2 » et raison ecrits dans sa carte',
    J(selVil) === J([info.vil[0].id]) && thumbs && tiles.length >= 8 && tiles.every((t) => t.image && t.nom.length > 2 && t.cout.length > 0) && !!house && house.verrou && house.grise && house.niveau === 'Débloqué au niveau : 2' && /niveau 2/.test(house.raison ?? '')
      && !!Bbuild.tuiles && clashes(Bbuild).length === 0,
    { selVil, tuiles: tiles.map((t) => [t.id, t.nom, t.cout, t.image, t.grise]), maison: house, recouvrements: clashes(Bbuild) });
  // La tuile est d'abord amenee dans la partie visible de la grille (elle defile dans une fenetre basse), puis survolee.
  const tipAt = async (t) => {
    const at = await p.evaluate((id) => { const el = document.querySelector(`.build-menu-item[data-building-id="${id}"]`); el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, t.id);
    await L.wait(p, 150); await p.mouse.move(at.x, at.y); await L.wait(p, 250);
    return p.evaluate((id) => { const r = document.querySelector(`.build-menu-item[data-building-id="${id}"]`).getBoundingClientRect(); return { carte: window.__carte(), tuileHaut: Math.round(r.top), w: innerWidth, h: innerHeight }; }, t.id);
  };
  const tipIn = (t) => !!t.carte && t.carte.x0 >= 0 && t.carte.y0 >= 0 && t.carte.x1 <= t.w && t.carte.y1 <= t.h;
  const tipFirst = await tipAt(tiles[0]); const tipLast = await tipAt(tiles[tiles.length - 1]); const tipHouse = await tipAt(house);
  await p.screenshot({ path: L.OUT + 'hud-v1-construire.png' });
  check('survol d une tuile (premiere, derniere, tuile grisee) : sa carte s affiche au-dessus, entierement dans la fenetre, avec le nom, le cout et la raison du blocage',
    tipIn(tipFirst) && tipFirst.carte.texte.startsWith(tiles[0].nom) && tipIn(tipLast) && tipLast.carte.texte.startsWith(tiles[tiles.length - 1].nom) && tipIn(tipHouse) && /Débloqué au niveau : 2/.test(tipHouse.carte.texte) && tipHouse.carte.y1 <= tipHouse.tuileHaut,
    { premiere: tipFirst.carte, derniere: tipLast.carte, maison: tipHouse.carte });
  await p.mouse.move(800, 300);
  await p.keyboard.press('KeyB'); await L.wait(p, 300);
  const closed = await p.evaluate(() => { window.__restoreHouse(); return document.querySelector('.build-menu-panel').hidden; });

  // ---- 4. Fiche contextuelle : unite, groupe, batiment producteur, refus, file, ressource.
  await until(() => window.__fiche()?.image === true);
  const fUnit = await fiche();
  check('touche B referme la grille ; fiche du Villageois : vignette du modele, « Villageois », type « Unité », camp « Allié », PV', closed && !!fUnit && /^Villageois/.test(fUnit.titre) && fUnit.type === 'Unité' && fUnit.camp === 'Allié' && fUnit.image && !!fUnit.jauge && fUnit.jauge[0] === 'PV' && /^\d+ \/ \d+$/.test(fUnit.jauge[1]), { closed, fUnit });
  await escape();
  const ga = await toScreen(info.th.x - 7, info.th.z + 1); const gb = await toScreen(info.th.x + 9, info.th.z + 11);
  await p.mouse.move(ga.x, ga.y); await p.mouse.down(); await p.mouse.move((ga.x + gb.x) / 2, (ga.y + gb.y) / 2, { steps: 4 }); await p.mouse.move(gb.x, gb.y, { steps: 4 }); await p.mouse.up(); await L.wait(p, 500);
  await until(() => { const f = window.__fiche(); return !!f && f.pastilles.length > 0 && f.pastilles.every((c) => c.image); });
  const fGroup = await fiche();
  check('rectangle de selection sur plusieurs unites : fiche « Groupe », une pastille par type d unite avec sa vignette et son effectif, PV cumules', !!fGroup && fGroup.type === 'Groupe' && fGroup.pastilles.length >= 1 && fGroup.pastilles.every((c) => c.image && /\d/.test(c.texte)) && !!fGroup.jauge, fGroup);
  await p.screenshot({ path: L.OUT + 'hud-v1-groupe.png' });
  await escape();
  await p.evaluate(() => window.arrowEconomy.set({ food: 0, wood: 30, stone: 5, gold: 60 }));
  await click(info.th.x, info.th.z + 1.2);
  if ((await p.evaluate(() => window.arrowInspection.primary())) !== info.th.id) await click(info.th.x, info.th.z + 1.2);
  await until(() => { const f = window.__fiche(); const a = f?.actions.find((x) => x.id === 'produceUnit'); return !!f && f.image && !!a && a.image; });
  const fHall = await fiche();
  const recruit = fHall?.actions.find((a) => a.id === 'produceUnit');
  const stock0 = await p.evaluate(() => window.arrowEconomy.stock());
  await L.blur(p); await p.keyboard.press('KeyA'); await L.wait(p, 400);
  const refused = await p.evaluate(() => ({ stock: window.arrowEconomy.stock(), file: window.__fiche().actions.filter((a) => a.id === 'cancelProduction').length }));
  check('Hotel de ville : fiche « Bâtiment » illustree, groupes « Recrutement » et « Commandes » ; ligne de recrutement en colonnes (vignette de l unite, « [A] Villageois — cout · duree ») ; nourriture a 0 : action grisee, raison ecrite sous l action, touche A sans effet (ni file ni depense)',
    !!fHall && fHall.type === 'Bâtiment' && /^Hôtel de ville/.test(fHall.titre) && fHall.camp === 'Allié' && fHall.image && fHall.groupes.includes('Recrutement') && fHall.groupes.includes('Commandes')
      && !!recruit && recruit.groupe === 'Recrutement' && recruit.colonnes && recruit.image && /^\[A\] Villageois — .+ · \d+ s$/.test(recruit.texte) && recruit.grise && recruit.raison.length > 4 && refused.file === 0 && J(refused.stock) === J(stock0),
    { titre: fHall?.titre, groupes: fHall?.groupes, recrutement: recruit, refused });
  await p.evaluate(() => window.arrowEconomy.set({ food: 300 }));
  await L.wait(p, 300);
  const stock1 = await p.evaluate(() => window.arrowEconomy.stock());
  await p.keyboard.press('KeyA'); await L.wait(p, 500);
  const queued = await p.evaluate(() => ({ stock: window.arrowEconomy.stock(), fiche: window.__fiche() }));
  const entry = queued.fiche.actions.find((a) => a.id === 'cancelProduction');
  await p.screenshot({ path: L.OUT + 'hud-v1-fiche-batiment.png' });
  check('nourriture suffisante : l action n est plus grisee ; touche A : la nourriture est payee et la commande apparait dans « File de production » avec sa barre de progression',
    !queued.fiche.actions.find((a) => a.id === 'produceUnit').grise && queued.stock.food < stock1.food && !!entry && entry.groupe === 'File de production' && entry.barre && queued.fiche.groupes.includes('File de production'), { avant: stock1, apres: queued.stock, commande: entry, groupes: queued.fiche.groupes });
  await p.locator('.entity-info .entity-info-action[data-action="cancelProduction"]').first().click(); await L.wait(p, 400);
  const cancelled = await p.evaluate(() => ({ file: window.__fiche().actions.filter((a) => a.id === 'cancelProduction').length, stock: window.arrowEconomy.stock(), batiment: window.arrowInspection.primary() }));
  check('clic sur la commande en file : elle est annulee et remboursee, l Hotel de ville reste selectionne', cancelled.file === 0 && cancelled.stock.food === stock1.food && cancelled.batiment === info.th.id, cancelled);
  await escape();
  await L.setView(p, { targetX: (info.gold.x + info.vil[1].x) / 2, targetZ: (info.gold.z + info.vil[1].z) / 2 }); await L.wait(p, 400);
  await click(info.gold.x, info.gold.z);
  await until(() => window.__fiche()?.image === true);
  const fRes = await fiche();
  check('clic gauche sur un gisement d or : fiche « Ressource » illustree, quantite « Reste N / M », aucun camp, aucune action', !!fRes && fRes.type === 'Ressource' && fRes.camp === null && fRes.image && !!fRes.jauge && fRes.jauge[0] === 'Reste' && /^\d+ \/ \d+$/.test(fRes.jauge[1]) && fRes.actions.length === 0, fRes);
  await p.screenshot({ path: L.OUT + 'hud-v1-ressource.png' });
  await escape();
  await click(info.vil[1].x, info.vil[1].z, 0.5);
  const beforeOrder = await fiche();
  await click(info.gold.x, info.gold.z, 0, 'right');
  const ordered = await p.evaluate((id) => ({ ordre: window.__world.getById(id).order.type, fiche: window.__fiche(), selection: window.arrowInspection.builders() }), info.vil[1].id);
  check('Villageois selectionne, clic droit sur le gisement : ordre de recolte, la fiche reste celle du Villageois (la cible d un ordre n a pas de fiche)', /^Villageois/.test(beforeOrder?.titre ?? '') && ordered.ordre === 'harvest' && /^Villageois/.test(ordered.fiche?.titre ?? '') && ordered.fiche?.type === 'Unité' && J(ordered.selection) === J([info.vil[1].id]), { ordre: ordered.ordre, fiche: ordered.fiche?.titre, selection: ordered.selection });
  await p.evaluate((id) => { const w = window.__world; w.issueCommand({ kind: 'stop', entityIds: [id] }); w.getById(id).worker.autoRetryIn = 1e9; }, info.vil[1].id);

  // ---- 5. Rien ne traverse un panneau : clics, glisser, molette ; la minimap deplace la camera.
  await escape();
  await L.setView(p, { targetX: info.th.x, targetZ: info.th.z + 4 }); await L.wait(p, 300);
  await click(info.vil[0].x, info.vil[0].z, 0.5);
  await L.wait(p, 300);
  const spots = await p.evaluate(() => { const c = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }; return { fiche: c('.entity-info-title'), heros: c('.hero-panel--active .hero-panel-name'), economie: c('.economy-hud'), ville: c('.town-xp'), construire: c('.build-menu-button'), zoomMinimap: c('.minimap-zoom--out') }; });
  const snap = () => p.evaluate((id) => { const v = window.__world.getById(id); return { sel: window.__sel(), ordre: JSON.stringify(v.order), vue: window.__R.getViewState().viewHeight, placement: window.arrowInspection.placing() }; }, info.vil[0].id);
  const s0 = await snap();
  const through = [];
  for (const [name, at] of Object.entries(spots)) {
    if (name !== 'construire') { await p.mouse.click(at.x, at.y); await L.wait(p, 200); const s = await snap(); if (s.sel !== s0.sel || s.ordre !== s0.ordre) through.push(`clic gauche ${name}`); }
    await p.mouse.click(at.x, at.y, { button: 'right' }); await L.wait(p, 200); const r = await snap(); if (r.sel !== s0.sel || r.ordre !== s0.ordre) through.push(`clic droit ${name}`);
    await p.mouse.move(at.x, at.y); await p.mouse.wheel(0, -360); await L.wait(p, 200); const w = await snap(); if (w.vue !== s0.vue) through.push(`molette ${name}`);
  }
  // Glisser parti de la fiche et relache sur le terrain, par-dessus des unites : aucun rectangle de selection.
  const ground = await toScreen(info.th.x - 7, info.th.z + 9);
  await p.mouse.move(spots.fiche.x, spots.fiche.y); await p.mouse.down(); await p.mouse.move((spots.fiche.x + ground.x) / 2, (spots.fiche.y + ground.y) / 2, { steps: 5 }); await p.mouse.move(ground.x, ground.y, { steps: 5 }); await p.mouse.up(); await L.wait(p, 300);
  const afterDrag = await snap(); if (afterDrag.sel !== s0.sel) through.push('glisser depuis la fiche');
  // Temoin : la molette agit bien sur le terrain.
  await p.mouse.move(800, 380); await p.mouse.wheel(0, -360); await L.wait(p, 300);
  const zoomed = await snap();
  await L.setView(p, { viewHeight: s0.vue });
  check('Villageois selectionne : clic gauche, clic droit et molette sur la fiche, le bloc Heros, l economie, la ville, le bouton Construire et le bouton « − » de la minimap, puis glisser parti de la fiche : selection, ordre et zoom inchanges (temoin : la molette sur le terrain change le zoom)',
    through.length === 0 && zoomed.vue !== s0.vue && s0.sel.includes(String(info.vil[0].id)), { traverses: through, zoomTemoin: [s0.vue, zoomed.vue], selection: s0.sel });
  const mm = await p.evaluate(() => window.__box('.minimap-canvas'));
  const v0 = await L.view(p);
  await p.mouse.click(mm.x0 + (mm.x1 - mm.x0) * 0.25, mm.y0 + (mm.y1 - mm.y0) * 0.3); await L.wait(p, 300);
  const v1 = await L.view(p); const selMm = await snap();
  check('clic sur la minimap : la camera se deplace, selection et ordre inchanges', Math.hypot(v1.targetX - v0.targetX, v1.targetZ - v0.targetZ) > 3 && selMm.sel === s0.sel && selMm.ordre === s0.ordre, { avant: [v0.targetX, v0.targetZ], apres: [v1.targetX, v1.targetZ] });
  await L.setView(p, { targetX: v0.targetX, targetZ: v0.targetZ });

  // ---- 6. Annonces de depot : boucle de recolte silencieuse, depot commande annonce.
  await escape();
  const loop = await p.evaluate(([v, t]) => { const w = window.__world; const u = w.getById(v.id); u.x = u.prevX = t.bx; u.z = u.prevZ = t.z + 0.3; for (const k of Object.keys(u.cargo)) if (typeof u.cargo[k] === 'number') u.cargo[k] = 0; u.cargo.wood = 9; w.issueCommand({ kind: 'harvest', entityIds: [u.id], nodeId: t.id }); return { bois: window.arrowEconomy.stock().wood, annonce: window.__annonce() }; }, [info.vil[1], info.wood]);
  let seen = false; let auto = null;
  for (let i = 0; i < 150; i++) { await L.wait(p, 200); auto = await p.evaluate(() => ({ bois: window.arrowEconomy.stock().wood, annonce: window.__annonce() })); if (/^Dépôt terminé/.test(auto.annonce)) seen = true; if (auto.bois >= loop.bois + 9) break; }
  await L.wait(p, 400);
  const autoEnd = await p.evaluate(() => window.__annonce());
  check('Villageois envoye couper du bois, cargo presque plein (9 bois) : il va deposer de lui-meme (au moins +9 bois au stock) SANS annonce « Dépôt terminé »', !!auto && auto.bois >= loop.bois + 9 && !seen && !/^Dépôt terminé/.test(autoEnd), { avant: loop, apres: auto, annonce: autoEnd });
  await p.evaluate((id) => { const w = window.__world; w.issueCommand({ kind: 'stop', entityIds: [id] }); w.getById(id).worker.autoRetryIn = 1e9; }, info.vil[1].id);
  const carrier = await p.evaluate(([v, th]) => { const w = window.__world; const u = w.getById(v.id); u.x = u.prevX = th.x - 1; u.z = u.prevZ = th.z + 4.5; for (const k of Object.keys(u.cargo)) if (typeof u.cargo[k] === 'number') u.cargo[k] = 0; u.cargo.wood = 5; return { bois: window.arrowEconomy.stock().wood }; }, [info.vil[0], info.th]);
  await L.wait(p, 500);
  const cs = await p.evaluate((id) => { const u = window.__world.getById(id); return window.__toScreen(u.x, u.z, window.__S.surfaceY(u.x, u.z) + 0.5); }, info.vil[0].id);
  await p.mouse.click(cs.x, cs.y); await L.wait(p, 300);
  const carrierSel = await p.evaluate(() => window.arrowInspection.builders());
  await click(info.th.x, info.th.z + 1.2, 0, 'right');
  let manual = null;
  for (let i = 0; i < 100; i++) { await L.wait(p, 200); manual = await p.evaluate(() => ({ bois: window.arrowEconomy.stock().wood, annonce: window.__annonce() })); if (manual.bois >= carrier.bois + 5) break; }
  await L.wait(p, 300);
  manual = await p.evaluate(() => ({ bois: window.arrowEconomy.stock().wood, annonce: window.__annonce() }));
  check('Villageois a l arret charge de 5 bois, selectionne, clic droit sur l Hotel de ville : +5 bois, annonce « Dépôt terminé — stock : … »', J(carrierSel) === J([info.vil[0].id]) && manual.bois === carrier.bois + 5 && /^Dépôt terminé — stock : /.test(manual.annonce), { carrierSel, manual });

  // ---- 7. Fenetre reduite 1024 x 640, puis six Heros.
  await p.setViewportSize({ width: 1024, height: 640 }); await L.wait(p, 800);
  await escape();
  await L.setView(p, { targetX: info.th.x, targetZ: info.th.z + 2 }); await L.wait(p, 300);
  await click(info.th.x, info.th.z + 1.2);
  if ((await p.evaluate(() => window.arrowInspection.primary())) !== info.th.id) await click(info.th.x, info.th.z + 1.2);
  await L.wait(p, 400);
  const Bsmall = await boxes();
  const smallFiche = await p.evaluate(() => { const b = document.querySelector('.entity-info-body'); const n = document.querySelector('.wave-indicator-notice'); const r = n.getBoundingClientRect(); return { titre: window.__fiche()?.titre, defile: getComputedStyle(b).overflowY, annonce: { x0: Math.round(r.left), y0: Math.round(r.top), x1: Math.round(r.right), y1: Math.round(r.bottom), texte: n.textContent } }; });
  check('1024 x 640, Hotel de ville selectionne : aucun recouvrement entre ville, vague, economie, bloc Heros, Construire, fiche et minimap ; la fiche s arrete au-dessus de la minimap (corps defilant) ; la pastille d annonce (dernier message) ne touche ni la fiche, ni la ville, ni l economie',
    /^Hôtel de ville/.test(smallFiche.titre ?? '') && clashes(Bsmall).length === 0 && Bsmall.fiche.y1 <= Bsmall.minimap.y0 - 4 && smallFiche.defile === 'auto' && smallFiche.annonce.texte.length > 20 && !overlap(smallFiche.annonce, Bsmall.fiche) && !overlap(smallFiche.annonce, Bsmall.ville) && !overlap(smallFiche.annonce, Bsmall.economie) && smallFiche.annonce.x0 >= 0 && smallFiche.annonce.x1 <= Bsmall.w,
    { recouvrements: clashes(Bsmall), fiche: Bsmall.fiche, minimap: Bsmall.minimap, annonce: smallFiche.annonce });
  await p.screenshot({ path: L.OUT + 'hud-v1-1024-fiche.png' });
  await escape();
  await p.evaluate(([v, th]) => { const u = window.__world.getById(v.id); u.x = u.prevX = th.x - 3; u.z = u.prevZ = th.z + 6; }, [info.vil[0], info.th]);
  await L.wait(p, 500);
  const cs2 = await p.evaluate((id) => { const u = window.__world.getById(id); return window.__toScreen(u.x, u.z, window.__S.surfaceY(u.x, u.z) + 0.5); }, info.vil[0].id);
  await p.mouse.click(cs2.x, cs2.y); await L.wait(p, 300);
  await L.blur(p); await p.keyboard.press('KeyB'); await L.wait(p, 500);
  await until(() => window.__tuiles().length > 0 && window.__tuiles().every((t) => t.image), null, 15000);
  const tilesS = await p.evaluate(() => window.__tuiles());
  const BsmallBuild = await boxes();
  const titleLines = await p.evaluate(() => { const t = document.querySelector('.entity-info-title'); return { texte: t.textContent, hauteur: Math.round(t.getBoundingClientRect().height), ligne: parseFloat(getComputedStyle(t).lineHeight) }; });
  const sizes = await p.evaluate(() => ({ nomTuile: window.__police('.build-menu-name'), coutTuile: window.__police('.build-menu-cost'), titreFiche: window.__police('.entity-info-title'), ligneFiche: window.__police('.entity-info-label'), economie: window.__police('.economy-hud-value'), vague: window.__police('.wave-indicator > span'), sort: (() => { const r = [...document.querySelectorAll('.hero-action-slot')].find((s) => s.getClientRects().length > 0).getBoundingClientRect(); return Math.round(Math.min(r.width, r.height)); })(), construire: (() => { const r = document.querySelector('.build-menu-button').getBoundingClientRect(); return Math.round(r.height); })() }));
  const tipS1 = tilesS.length ? await tipAt(tilesS[0]) : { carte: null }; const tipS2 = tilesS.length ? await tipAt(tilesS[tilesS.length - 1]) : { carte: null };
  await p.screenshot({ path: L.OUT + 'hud-v1-1024-construire.png' });
  check('1024 x 640, grille Construire ouverte (Villageois selectionne) : aucun recouvrement, grille dans la fenetre ; titre de la fiche (« Villageois — Niv. 1 ») sur une seule ligne ; tuiles d au moins 80 px, textes d au moins 11 px, sorts d au moins 44 px, bouton Construire d au moins 36 px ; cartes de la premiere et de la derniere tuile (grille defilee) dans la fenetre, au-dessus de leur tuile',
    tilesS.length >= 8 && !!BsmallBuild.tuiles && !!BsmallBuild.fiche && clashes(BsmallBuild).length === 0 && tilesS.every((t) => t.x1 - t.x0 >= 80) && sizes.nomTuile >= 11 && sizes.coutTuile >= 11 && sizes.titreFiche >= 14 && sizes.ligneFiche >= 12 && sizes.economie >= 13 && sizes.vague >= 14 && sizes.sort >= 44 && sizes.construire >= 36 && /^Villageois/.test(titleLines.texte) && titleLines.hauteur <= titleLines.ligne * 1.5 && tipIn(tipS1) && tipIn(tipS2) && tipS1.carte.y1 <= tipS1.tuileHaut && tipS2.carte.y1 <= tipS2.tuileHaut,
    { recouvrements: clashes(BsmallBuild), tailles: sizes, titre: titleLines, tuile: tilesS[0] && [tilesS[0].x1 - tilesS[0].x0, tilesS[0].y1 - tilesS[0].y0], cartes: [tipS1.carte && [tipS1.carte.x0, tipS1.carte.x1], tipS2.carte && [tipS2.carte.x0, tipS2.carte.x1]] });
  await p.mouse.move(512, 200);
  for (let i = 0; i < 4; i++) await L.addTestHero(p, { x: info.th.x - 6 + i * 1.5, z: info.th.z + 10 });
  await L.wait(p, 600);
  const six = await p.evaluate(() => ({ ...window.__heros(), boites: window.__boxes() }));
  const active6 = six.cartes.find((c) => c.active);
  // Cartes compactes : une rangee visible au moins, entierement au-dessus de la carte active ; les suivantes defilent.
  const chips6 = six.cartes.filter((c) => !c.active);
  const visibles6 = chips6.filter((c) => c.y0 >= six.pile.y0 - 1 && c.y1 <= active6.y0 + 1);
  check('six Heros a 1024 x 640 : la carte active reste ENTIEREMENT visible dans la pile, au-dessus des sorts ; cinq cartes compactes, dont une rangee au moins visible au-dessus d elle (les suivantes defilent) ; le bloc reste dans la fenetre, sans recouvrir la grille Construire, la ville ni la vague',
    six.cartes.length === 6 && six.cartes.filter((c) => c.active).length === 1 && active6.y0 >= six.pile.y0 - 1 && active6.y1 <= six.pile.y1 + 1 && active6.x0 >= six.pile.x0 - 1 && active6.x1 <= six.pile.x1 + 1 && six.sorts.every((s) => s.y0 >= active6.y1 - 1)
      && chips6.length === 5 && visibles6.length >= 4 && chips6.every((c) => c.x0 >= six.bloc.x0 && c.x1 <= six.bloc.x1) && six.defile === 'auto' && six.pileDefile === (visibles6.length < chips6.length) && six.sorts.length === 4 && six.sorts.every((s) => s.x1 <= six.bloc.x1) && clashes(six.boites).length === 0,
    { recouvrements: clashes(six.boites), bloc: six.bloc, pile: six.pile, active: [active6.x0, active6.y0, active6.x1, active6.y1], compactesVisibles: visibles6.length, pileDefile: six.pileDefile, cartes: six.cartes.map((c) => [c.id, c.active, c.x0, c.y0, c.x1, c.y1]) });
  await p.screenshot({ path: L.OUT + 'hud-v1-1024-six-heros.png' });
  await p.setViewportSize({ width: 1600, height: 900 }); await L.wait(p, 600);
  const Bback = await boxes();
  check('retour a 1600 x 900 (six Heros, grille ouverte) : aucun recouvrement', clashes(Bback).length === 0, { recouvrements: clashes(Bback) });

  // ---- 8. Disposition personnalisee : anciens blocs retires, minimap gardee.
  const savedMinimap = { fx: 0.9, fy: 0.9, w: 200, h: 200, ax: 'end', ay: 'end', ox: 40, oy: 60 };
  await p.evaluate((mm) => localStorage.setItem('arrow-tactics.hud-layout.v1', JSON.stringify({ hero: { fx: 0.5, fy: 0.5, w: 300, h: 90 }, spells: { fx: 0.4, fy: 0.2, w: 300, h: 60 }, build: { fx: 0.1, fy: 0.1, w: 150, h: 40 }, wave: { fx: 0.2, fy: 0.6, w: 200, h: 40 }, xp: { fx: 0.3, fy: 0.3, w: 300, h: 30 }, inventory: { fx: 0.6, fy: 0.6, w: 60, h: 60 }, action: { fx: 0.7, fy: 0.2, w: 200, h: 30 }, minimap: mm })), savedMinimap);
  await p.close();
  p = await L.openSurvival(ctx, '?seed=12345', errors);
  await p.evaluate(HELPERS);
  await L.addTestHero(p);
  await L.wait(p, 500);
  const prefs = await p.evaluate(() => ({ garde: JSON.parse(localStorage.getItem('arrow-tactics.hud-layout.v1') ?? '{}'), boites: window.__boxes() }));
  check('anciens reglages locaux (Heros, Sorts, Construire, Vague, XP, Inventaire, Action) presents au lancement : retires de la sauvegarde, la minimap garde le sien (deplacee : 40 px du bord droit, 60 px du bas) ; les blocs refondus sont a leur place par defaut, sans recouvrement',
    J(Object.keys(prefs.garde)) === J(['minimap']) && Object.keys(savedMinimap).every((k) => prefs.garde.minimap[k] === savedMinimap[k]) && Object.keys(prefs.garde.minimap).length === Object.keys(savedMinimap).length && Math.abs(prefs.boites.w - prefs.boites.minimap.x1 - 40) <= 2 && Math.abs(prefs.boites.h - prefs.boites.minimap.y1 - 60) <= 2
      && prefs.boites.heros.x0 <= 20 && prefs.boites.heros.y1 >= prefs.boites.h - 20 && prefs.boites.ville.x0 <= 20 && prefs.boites.ville.y0 <= 20 && Math.abs(mid(prefs.boites.vague).x - prefs.boites.w / 2) <= 2 && clashes(prefs.boites).length === 0,
    { sauvegarde: prefs.garde, minimap: prefs.boites.minimap, heros: prefs.boites.heros, recouvrements: clashes(prefs.boites) });
  await p.evaluate(() => localStorage.removeItem('arrow-tactics.hud-layout.v1'));

  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
