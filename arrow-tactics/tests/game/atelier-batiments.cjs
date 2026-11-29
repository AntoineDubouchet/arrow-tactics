// Test EN JEU de l'Atelier de batiments et de l'apercu du camp (2026-11-28, passe « batiments originaux »), vraie
// interface : lien direct, modele du depot ouvert tel quel, piece choisie a la souris, poignees de deplacement et de
// taille (aimant de la grille, annuler / retablir), matiere, export (vrai telechargement) puis reimport (vrai selecteur
// de fichier) a l'identique, niveaux 1 a 10 (apparition, « jusqu'a », « remplace », prolongation du dernier niveau
// defini), « Essayer dans le camp » : le camp affiche la geometrie du modele de l'atelier (empreintes), et son panneau
// change le niveau visuel des batiments en place.
// Reprise du meme jour (kit etendu, format version 2) : ALLER-RETOUR D'UNE NOUVELLE PIECE. Un demi-rondin est ajoute
// par « Pieces de depart », regle par les champs (place, lacet, taille, matiere, variante), exporte, recharge, puis
// essaye dans le camp : dans la boite ou l'atelier l'a pose, les maisons du camp ont exactement ses sommets en plus
// de celles du temoin.
// Le test ne suppose RIEN du contenu des modeles (ils sont faits pour etre retouches) : il lit le fichier servi et en
// deduit ses attentes, avec sa propre lecture de la regle des niveaux. Seule supposition : un modele `maison` habille
// le batiment `house` et possede au moins un pan de toiture (rangs, planches ou bardeaux) au niveau 1.
// Usage : VITE_BASE=http://localhost:5174/ node tests/game/atelier-batiments.cjs (serveur de developpement ou build servi)
const fs = require('fs');
const L = require('./lib.cjs');
const OUT = L.OUT;
const BASE = process.env.VITE_BASE || 'http://localhost:5177/';
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 900) : ''}`); };

/** Egalite de deux valeurs JSON, sans tenir compte de l'ordre des cles. */
function egal(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => egal(a[k], b[k]));
}

/** Regle des niveaux, relue ici independamment du jeu : presente si niveau <= n <= jusqu, sauf si une piece presente la remplace. */
function visiblesAu(model, n) {
  const present = model.pieces.filter((p) => (p.niveau ?? 1) <= n && (p.jusqu === undefined || n <= p.jusqu));
  const remplacees = new Set(present.filter((p) => p.remplace).map((p) => p.remplace));
  return present.filter((p) => !remplacees.has(p.id)).map((p) => p.id).sort();
}

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  await ctx.routeWebSocket(/.*/, () => {});
  const listen = (page, name) => {
    page.on('pageerror', (e) => errors.push(`${name} : ${String(e).slice(0, 300)}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404 \(Not Found\)/.test(m.text())) errors.push(`${name} : ${m.text().slice(0, 300)}`); });
  };
  const p = await ctx.newPage(); listen(p, 'atelier');
  const state = () => p.evaluate(() => window.arrowBuildingWorkshop.state());
  const pieceOf = async (id) => (await state()).modele.pieces.find((q) => q.id === id) ?? null;
  /** Poignee d'axe du mode courant, cote positif : centre de sa zone de prise (transformation cuite dans la geometrie),
   *  et origine de la poignee, a l'ecran. */
  const handle = (axis) => p.evaluate((a) => {
    const w = window.arrowBuildingWorkshop; const scene = w.scene(); const camera = w.camera();
    let g = null; scene.traverse((o) => { if (o.isTransformControlsGizmo) g = o; });
    scene.updateMatrixWorld(true);
    const k = { X: 'x', Y: 'y', Z: 'z' }[a];
    let pick = null, best = -Infinity;
    for (const c of g.picker[g.mode].children) {
      if (c.name !== a) continue;
      c.geometry.computeBoundingBox();
      const v0 = c.geometry.boundingBox.getCenter(c.position.clone())[k];
      if (v0 > best) { best = v0; pick = c; }
    }
    const v = pick.geometry.boundingBox.getCenter(pick.position.clone()).applyMatrix4(pick.matrixWorld).project(camera);
    const o = pick.position.clone().set(0, 0, 0).applyMatrix4(pick.matrixWorld).project(camera);
    const r = document.querySelector('.bw .workshop-canvas').getBoundingClientRect();
    const px = (q) => ({ x: r.left + ((q.x + 1) / 2) * r.width, y: r.top + ((1 - q.y) / 2) * r.height });
    return { ...px(v), origin: px(o) };
  }, axis);
  /** Tire la poignee vers l'exterieur (de son origine vers sa zone de prise). */
  const drag = async (axis, pixels) => {
    const h = await handle(axis); const n = Math.hypot(h.x - h.origin.x, h.y - h.origin.y) || 1; const ux = (h.x - h.origin.x) / n, uy = (h.y - h.origin.y) / n;
    await p.mouse.move(h.x, h.y, { steps: 4 }); await L.wait(p, 120);
    await p.mouse.down(); await L.wait(p, 60);
    for (let k = 1; k <= 12; k++) { await p.mouse.move(h.x + ux * pixels * (k / 12), h.y + uy * pixels * (k / 12)); await L.wait(p, 25); }
    await p.mouse.up(); await L.wait(p, 250);
  };

  // ---- 1. Lien direct, modele du depot ouvert tel quel.
  const depot = (await (await p.request.get(`${BASE}batiments/maison.json`)).text()).replace(/\r\n/g, '\n');
  const fichier = JSON.parse(depot);
  await p.goto(`${BASE}?atelier=batiments&modele=maison`);
  await p.waitForFunction(() => window.arrowBuildingWorkshop && window.arrowBuildingWorkshop.state().modele.id === 'maison' && window.arrowBuildingWorkshop.state().visibles.length > 0, null, { timeout: 300000 });
  await L.wait(p, 600);
  const s1 = await state();
  check('lien direct `?atelier=batiments&modele=maison` : atelier ouvert sur la Maison, niveau 1, pieces visibles = regle des niveaux', s1.niveau === 1 && s1.modele.pieces.length === fichier.pieces.length && J([...s1.visibles].sort()) === J(visiblesAu(fichier, 1)), { pieces: s1.modele.pieces.length, visibles: s1.visibles.length, attendu: visiblesAu(fichier, 1).length });
  // Contenu identique au fichier du depot (a la version pres : un fichier de version anterieure se reecrit dans la
  // version courante) ; au caractere pres quand le fichier du depot est deja dans la version courante.
  const ouvert = JSON.parse(s1.json);
  check('le modele ouvert est le fichier du depot (un export sans retouche rend son contenu ; son texte au caractere pres a version egale)', egal({ ...ouvert, version: 0 }, { ...fichier, version: 0 }) && ouvert.version >= fichier.version && (ouvert.version !== fichier.version || s1.json === depot), { export: s1.json.length, depot: depot.length, versions: [fichier.version, ouvert.version] });
  const panel = await p.evaluate(() => ({ pieces: [...document.querySelectorAll('.bw [data-action^="ajouter-"]')].map((b) => b.dataset.action.slice(8)), familles: [...document.querySelectorAll('.bw .bw-family-name')].map((n) => n.textContent), niveaux: document.querySelectorAll('.bw [data-action^="niveau-"]').length, vues: !!document.querySelector('.bw [data-action="vue-jeu"]') && !!document.querySelector('.bw [data-action="vue-libre"]'), aimant: [...document.querySelector('.bw [data-field="aimant"]').options].map((o) => o.value) }));
  check('panneau : pieces de depart (planche, poutre, rondin, pan de toiture, pierre…), dix niveaux, vue libre et vue du jeu, aimant reglable', ['planche', 'poutre', 'rondin', 'toit', 'pierre'].every((k) => panel.pieces.includes(k)) && panel.niveaux === 10 && panel.vues && panel.aimant.length >= 3 && panel.aimant.includes('0'), panel);
  check('pieces de depart de la reprise, rangees par familles : demi-rondin, contrefiche, pans de planches et de bardeaux, pierres de calage, plate et ronde', ['demi-rondin', 'contrefiche', 'toit-planches', 'toit-bardeaux', 'pierre-cale', 'pierre-plate', 'pierre-ronde'].every((k) => panel.pieces.includes(k)) && panel.familles.length >= 4, { pieces: panel.pieces, familles: panel.familles });

  // ---- 2. Selection a la souris, puis retouche d'un pan de toiture (celui qui regarde la camera de l'atelier).
  // Maison validee du 2026-11-28 (soir) : au niveau 1, toit a un pan fait de dosses (poutres) ; sans pan de toiture a
  // ce niveau, la piece de toit est la poutre (ou planche) la plus haute.
  const n1 = visiblesAu(fichier, 1);
  const toit = fichier.pieces.filter((q) => /^toit/.test(q.type) && n1.includes(q.id)).sort((a, b) => b.position[0] - a.position[0])[0]
    ?? fichier.pieces.filter((q) => (q.type === 'poutre' || q.type === 'planche') && n1.includes(q.id)).sort((a, b) => b.position[1] - a.position[1])[0];
  if (!toit) throw new Error('le modele `maison` n’a pas de piece de toiture au niveau 1');
  const c0 = await p.evaluate((id) => window.arrowBuildingWorkshop.screenOf(id), toit.id);
  await p.mouse.click(c0.x, c0.y); await L.wait(p, 300);
  const clicked = (await state()).selection;
  check('un clic dans la vue selectionne une piece (celle sous le curseur)', !!clicked && clicked.kind === 'piece', clicked);
  if (!clicked || clicked.id !== toit.id) { await p.locator(`.bw [data-action="piece-${toit.id}"]`).click(); await L.wait(p, 250); }
  check('la piece de toiture est selectionnee (clic dans la vue, ou dans la liste si une autre piece la masque)', ((await state()).selection || {}).id === toit.id);
  const before = await pieceOf(toit.id);
  await drag('Y', 80);
  const moved = await pieceOf(toit.id);
  const onGrid = Math.abs(moved.position[1] / 0.05 - Math.round(moved.position[1] / 0.05)) < 1e-6;
  check('poignee de deplacement (axe Y) : la piece monte, aimantee sur la grille de 0,05 case, X et Z inchanges', moved.position[1] > before.position[1] + 0.1 && onGrid && moved.position[0] === before.position[0] && moved.position[2] === before.position[2], { avant: before.position, apres: moved.position });
  await p.locator('.bw [data-action="annuler"]').click(); await L.wait(p, 250);
  const undone = await pieceOf(toit.id);
  const redoEnabled = await p.locator('.bw [data-action="retablir"]').isEnabled();
  await p.locator('.bw [data-action="retablir"]').click(); await L.wait(p, 250);
  const redone = await pieceOf(toit.id);
  check('Annuler rend la position de depart et active Retablir ; Retablir rend la position deplacee ; la selection est gardee', J(undone.position) === J(before.position) && redoEnabled && J(redone.position) === J(moved.position) && ((await state()).selection || {}).id === toit.id, { annule: undone.position, retabli: redone.position, redoEnabled });
  await p.locator('.bw [data-action="mode-scale"]').click(); await L.wait(p, 300);
  await drag('Z', 40);
  const sized = await pieceOf(toit.id);
  check('poignee de taille (axe Z) : le rampant du pan s’allonge (taille ecrite dans le modele), largeur et epaisseur inchangees', sized.taille[2] > before.taille[2] + 0.02 && sized.taille[0] === before.taille[0] && sized.taille[1] === before.taille[1], { avant: before.taille, apres: sized.taille });
  const matter = before.matiere === 'bois-clair' ? 'bois-sombre' : 'bois-clair';
  await p.locator('.bw select[data-field="matiere"]').selectOption(matter); await L.wait(p, 250);
  const rx = +(sized.rotation[0] + 6).toFixed(3);
  await p.locator('.bw input[data-field="rotation-x"]').fill(String(rx)); await p.locator('.bw input[data-field="rotation-x"]').press('Tab'); await L.wait(p, 250);
  const tuned = await pieceOf(toit.id);
  const focusAfterTab = await p.evaluate(() => document.activeElement?.dataset?.field ?? null);
  check('matiere (liste) et rotation (saisie) prises en compte ; Tab valide la saisie et passe au champ suivant (rotation Y)', tuned.matiere === matter && tuned.rotation[0] === rx && focusAfterTab === 'rotation-y', { matiere: tuned.matiere, rotation: tuned.rotation, focus: focusAfterTab });
  // Dupliquer puis supprimer la copie : une piece de plus, puis le compte de depart.
  await p.locator('.bw [data-action="dupliquer"]').click(); await L.wait(p, 250);
  const dup = await state();
  await p.locator('.bw [data-action="supprimer"]').click(); await L.wait(p, 250);
  const del = await state();
  check('Dupliquer ajoute une copie selectionnee (meme type, meme matiere, decalee) ; Supprimer la retire', dup.modele.pieces.length === fichier.pieces.length + 1 && dup.selection.id !== toit.id && dup.modele.pieces.find((q) => q.id === dup.selection.id).matiere === matter && del.modele.pieces.length === fichier.pieces.length && del.selection === null, { apresCopie: dup.modele.pieces.length, apresSuppression: del.modele.pieces.length });
  await p.screenshot({ path: OUT + 'atelier-batiments-toiture.png' });

  // ---- 2 bis. Une NOUVELLE piece du kit : un demi-rondin, ajoute par « Pieces de depart », regle par les champs.
  await p.locator('.bw [data-action="ajouter-demi-rondin"]').click(); await L.wait(p, 300);
  const added = await state();
  const nid = added.selection ? added.selection.id : null;
  const fresh = added.modele.pieces.find((q) => q.id === nid);
  check('« Pieces de depart » : le demi-rondin s’ajoute, selectionne, visible, au niveau affiche, avec sa matiere et sa taille de depart', added.modele.pieces.length === fichier.pieces.length + 1 && !!fresh && fresh.type === 'demi-rondin' && fresh.niveau === 1 && fresh.matiere === 'ecorce' && J(fresh.taille) === J([1.2, 0.13, 0.28]) && added.visibles.includes(nid), fresh);
  // Devant l'entree (ancre du modele), en biais : place, lacet, taille, matiere ; puis une autre variante.
  const entree = fichier.ancres.entree;
  const cible = { position: [+(entree.x - 0.55).toFixed(3), 0.2, +(entree.z + 0.14).toFixed(3)], rotation: [0, 20, 0], taille: [0.7, 0.14, 0.26] };
  const saisir = async (field, v) => { const f = p.locator(`.bw input[data-field="${field}"]`); await f.fill(String(v)); await f.press('Enter'); await L.wait(p, 120); };
  for (const [i, a] of ['x', 'y', 'z'].entries()) await saisir(`position-${a}`, cible.position[i]);
  await saisir('rotation-y', cible.rotation[1]);
  for (const [i, a] of ['x', 'y', 'z'].entries()) await saisir(`taille-${a}`, cible.taille[i]);
  await p.locator('.bw select[data-field="matiere"]').selectOption('bois-clair'); await L.wait(p, 200);
  const avantTirage = await state();
  await p.locator('.bw [data-action="autre-tirage"]').click(); await L.wait(p, 250);
  const apresTirage = await state();
  const reglee = apresTirage.modele.pieces.find((q) => q.id === nid);
  const graine0 = avantTirage.modele.pieces.find((q) => q.id === nid).graine;
  check('reglee par les champs : place devant l’entree, lacet, taille et matiere ; « Autre tirage » donne une autre variante (graine + 1, autre empreinte) sans toucher place ni taille', J(reglee.position) === J(cible.position) && J(reglee.rotation) === J(cible.rotation) && J(reglee.taille) === J(cible.taille) && reglee.matiere === 'bois-clair' && reglee.graine === graine0 + 1 && apresTirage.empreinte !== avantTirage.empreinte, reglee);
  // Le type se change en gardant place, taille et matiere ; retour au demi-rondin.
  const types = await p.evaluate(() => [...document.querySelector('.bw select[data-field="type"]').options].map((o) => o.value));
  await p.locator('.bw select[data-field="type"]').selectOption('pierre-plate'); await L.wait(p, 200);
  const enPierre = await pieceOf(nid);
  await p.locator('.bw select[data-field="type"]').selectOption('demi-rondin'); await L.wait(p, 200);
  const enBois = await pieceOf(nid);
  check('liste « Type » (quinze formes) : la piece change de forme en gardant place, taille et matiere, puis redevient un demi-rondin', types.length === 15 && enPierre.type === 'pierre-plate' && J([enPierre.position, enPierre.taille, enPierre.matiere]) === J([reglee.position, reglee.taille, reglee.matiere]) && enBois.type === 'demi-rondin' && (await state()).empreinte === apresTirage.empreinte, { types: types.length, enPierre: enPierre.type, enBois: enBois.type });
  const boite = await p.evaluate((id) => window.arrowBuildingWorkshop.boxOf(id), nid);
  check('boite de la nouvelle piece dans le repere du modele : centree sur la place saisie, sommets comptes', !!boite && !boite.tourelle && Math.abs((boite.min[0] + boite.max[0]) / 2 - cible.position[0]) < 0.04 && Math.abs((boite.min[2] + boite.max[2]) / 2 - cible.position[2]) < 0.04 && Math.abs((boite.min[1] + boite.max[1]) / 2 - cible.position[1]) < 0.04 && boite.sommets >= 24, boite);
  await p.screenshot({ path: OUT + 'atelier-batiments-nouvelle-piece.png' });

  // ---- 3. Export (vrai telechargement), modele vide, reimport (vrai selecteur de fichier).
  const [download] = await Promise.all([p.waitForEvent('download'), p.locator('.bw [data-action="exporter"]').click()]);
  const saved = OUT + 'atelier-batiments-maison.json';
  await download.saveAs(saved);
  const text = fs.readFileSync(saved, 'utf8');
  const exported = JSON.parse(text);
  const inFile = exported.pieces.find((q) => q.id === toit.id);
  check('export : fichier `maison.json`, JSON versionne (format, version) avec pieces, transformations, matieres, niveaux et ancres', download.suggestedFilename() === 'maison.json' && exported.format === 'arrow-tactics-batiment' && Number.isInteger(exported.version) && exported.version >= 2 && exported.version >= fichier.version && !!exported.ancres.entree && exported.pieces.every((q) => q.position.length === 3 && q.rotation.length === 3 && q.taille.length === 3 && typeof q.matiere === 'string' && q.niveau >= 1), { nom: download.suggestedFilename(), format: exported.format, version: exported.version });
  check('export : la piece de toiture y est telle que reglee', J([inFile.position, inFile.rotation, inFile.taille, inFile.matiere, inFile.niveau]) === J([tuned.position, tuned.rotation, tuned.taille, tuned.matiere, tuned.niveau]), inFile);
  const newInFile = exported.pieces.find((q) => q.id === nid);
  check('export : la nouvelle piece y est, avec son type, sa place, sa taille, sa matiere et sa variante', !!newInFile && newInFile.type === 'demi-rondin' && J([newInFile.position, newInFile.rotation, newInFile.taille, newInFile.matiere, newInFile.niveau, newInFile.graine]) === J([reglee.position, reglee.rotation, reglee.taille, reglee.matiere, reglee.niveau, reglee.graine]), newInFile);
  const printEdited = (await state()).empreinte;
  await p.locator('.bw [data-action="nouveau"]').click(); await L.wait(p, 300);
  const empty = await state();
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.bw [data-action="importer"]').click()]);
  await chooser.setFiles(saved); await L.wait(p, 700);
  const back = await state();
  const found = back.modele.pieces.find((q) => q.id === toit.id);
  check('reimport apres « Nouveau modele vide » : la piece est retrouvee exactement comme reglee', empty.modele.pieces.length === 0 && !!found && J([found.position, found.rotation, found.taille, found.matiere, found.niveau]) === J([tuned.position, tuned.rotation, tuned.taille, tuned.matiere, tuned.niveau]), found);
  check('reimport : modele entier identique (nouvel export au caractere pres, meme empreinte de construction)', back.json === text && back.empreinte === printEdited, { memeTexte: back.json === text, empreinte: back.empreinte, attendue: printEdited });
  const newBack = back.modele.pieces.find((q) => q.id === nid);
  const boiteRelue = await p.evaluate((id) => window.arrowBuildingWorkshop.boxOf(id), nid);
  check('reimport : la nouvelle piece est retrouvee telle quelle, a la meme place (meme boite, memes sommets)', !!newBack && egal(newBack, newInFile) && J(boiteRelue) === J(boite), { piece: newBack, boite: boiteRelue });
  // Un fichier qui n'est pas un modele est refuse, le modele en cours est garde.
  const bad = OUT + 'atelier-batiments-refus.json';
  fs.writeFileSync(bad, JSON.stringify({ format: 'autre-chose', version: 1, pieces: [] }));
  const [chooser2] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.bw [data-action="importer"]').click()]);
  await chooser2.setFiles(bad); await L.wait(p, 400);
  const afterBad = await state();
  const notice = await p.locator('.bw .workshop-notice').textContent();
  check('import d’un fichier qui n’est pas un modele : refus explique, modele en cours garde', afterBad.json === text && /Import refusé/.test(notice), notice);

  // ---- 4. Niveaux 1 a 10 dans l'atelier.
  const prints = {};
  for (let n = 1; n <= 10; n++) { await p.locator(`.bw [data-action="niveau-${n}"]`).click(); await L.wait(p, 150); const s = await state(); prints[n] = { print: s.empreinte, visibles: [...s.visibles].sort() }; if (n === 2) await p.screenshot({ path: OUT + 'atelier-batiments-niveau2.png' }); }
  await p.locator('.bw [data-action="niveau-1"]').click(); await L.wait(p, 250);
  const levelsOk = Object.entries(prints).every(([n, v]) => J(v.visibles) === J(visiblesAu(exported, Number(n))));
  check('niveaux 1 a 10 : les pieces visibles suivent la regle (apparition a `niveau`, presence « jusqu’a », `remplace`)', levelsOk, Object.fromEntries(Object.entries(prints).map(([n, v]) => [n, v.visibles.length])));
  const replacing = exported.pieces.filter((q) => q.remplace);
  check('`remplace` : a partir de son niveau, la piece prend la place de celle qu’elle nomme', replacing.every((q) => prints[q.niveau].visibles.includes(q.id) && !prints[q.niveau].visibles.includes(q.remplace)) && (replacing.length === 0 || replacing.some((q) => q.niveau > 1 && prints[q.niveau - 1].visibles.includes(q.remplace))), replacing.map((q) => `${q.id} -> ${q.remplace} (niveau ${q.niveau})`));
  const defined = [...new Set([1, ...exported.pieces.map((q) => q.niveau), ...exported.pieces.filter((q) => q.jusqu !== undefined && q.jusqu < 10).map((q) => q.jusqu + 1)])].sort((a, b) => a - b);
  let carry = true; for (let n = 2; n <= 10; n++) if (!defined.includes(n) && prints[n].print !== prints[n - 1].print) carry = false;
  check('un niveau sans evolution definie prolonge l’apparence du dernier niveau defini (meme empreinte)', carry && defined.every((n, i) => i === 0 || prints[n].print !== prints[defined[i - 1]].print), { definis: defined, empreintes: Object.fromEntries(Object.entries(prints).map(([n, v]) => [n, v.print])) });
  const dots = await p.evaluate(() => [...document.querySelectorAll('.bw [data-action^="niveau-"]')].filter((b) => b.textContent.includes('•')).map((b) => Number(b.dataset.action.slice(7))));
  check('les niveaux ou une evolution est definie sont marques d’un point', J(dots) === J(defined), { points: dots, definis: defined });

  // ---- 5. Essayer dans le camp : le camp montre le modele de l'atelier.
  const ready = () => window.arrowLoading && !window.arrowLoading.state().active && window.arrowBatiments && window.arrowBatiments.etat().instances >= 1 && (document.querySelector('.economy-hud')?.getClientRects().length ?? 0) > 0;
  const [camp] = await Promise.all([ctx.waitForEvent('page'), p.locator('.bw [data-action="essayer"]').click()]);
  listen(camp, 'camp');
  await camp.waitForFunction(ready, null, { timeout: 420000 });
  await L.wait(camp, 3000);
  const url = new URL(camp.url());
  const c1 = await camp.evaluate(() => window.arrowBatiments.etat());
  check('« Essayer dans le camp » : apercu ouvert (graine 5, prairie, batiments d’atelier, essai du modele), partie lancee', url.searchParams.get('seed') === '5' && url.searchParams.get('biome') === 'prairie' && url.searchParams.get('batiments') === 'atelier' && url.searchParams.get('essaiModele') === '1' && url.searchParams.get('lancer') === '1', camp.url());
  check('le camp a charge la variante de l’atelier pour la Maison, et seulement pour elle', c1.modeles.filter((m) => m.essai).map((m) => m.id).join() === 'maison', c1.modeles.map((m) => `${m.id}${m.essai ? ' (essai)' : ''}`));
  check('les maisons du camp affichent la geometrie du modele de l’atelier (empreinte en scene = empreinte de l’atelier, niveau 1)', J(c1.empreintes.maison) === J([prints[1].print]), { camp: c1.empreintes.maison, atelier: prints[1].print });
  await camp.screenshot({ path: OUT + 'atelier-batiments-camp-niveau1.png' });
  const dansEssai = await camp.evaluate(([min, max]) => window.arrowBatiments.sommetsDans('maison', min, max), [boite.min, boite.max]);
  // Temoin : le meme camp sans l'essai montre la Maison du depot ; les autres batiments sont les memes.
  const witness = await ctx.newPage(); listen(witness, 'temoin');
  await witness.goto(`${BASE}?seed=5&biome=prairie&batiments=atelier&lancer=1&worldArea=1`);
  await witness.waitForFunction(ready, null, { timeout: 420000 });
  const w1 = await witness.evaluate(() => window.arrowBatiments.etat());
  const dansTemoin = await witness.evaluate(([min, max]) => window.arrowBatiments.sommetsDans('maison', min, max), [boite.min, boite.max]);
  const others = Object.keys(c1.empreintes).filter((id) => id !== 'maison');
  check('temoin sans essai : Maison du depot (autre empreinte), autres batiments identiques', w1.empreintes.maison[0] !== c1.empreintes.maison[0] && others.length >= 1 && others.every((id) => J(w1.empreintes[id]) === J(c1.empreintes[id])) && w1.modeles.every((m) => !m.essai), { temoin: w1.empreintes, essai: c1.empreintes });
  check('la nouvelle piece apparait AU BON ENDROIT dans le camp : dans la boite ou l’atelier l’a posee, les maisons de l’essai ont exactement ses sommets en plus de celles du temoin', dansEssai !== null && dansTemoin !== null && dansEssai - dansTemoin === boite.sommets, { essai: dansEssai, temoin: dansTemoin, sommetsDeLaPiece: boite.sommets, boite: [boite.min, boite.max] });
  await witness.close();

  // ---- 6. Niveau visuel dans le camp.
  const second = defined.find((n) => n > 1);
  if (second) {
    await camp.locator(`.atelier-apercu [data-niveau="${second}"]`).click(); await L.wait(camp, 900);
    const c2 = await camp.evaluate(() => window.arrowBatiments.etat());
    await camp.screenshot({ path: OUT + 'atelier-batiments-camp-niveau2.png' });
    await camp.locator('.atelier-apercu [data-niveau="1"]').click(); await L.wait(camp, 900);
    const c3 = await camp.evaluate(() => window.arrowBatiments.etat());
    check(`camp : le niveau ${second} change les maisons en place (empreinte = atelier), le retour au niveau 1 rend celles du niveau 1`, c2.niveau === second && J(c2.empreintes.maison) === J([prints[second].print]) && c3.niveau === 1 && J(c3.empreintes.maison) === J([prints[1].print]), { niveau: c2.empreintes.maison, retour: c3.empreintes.maison });
  } else check('camp : niveau visuel (le modele ne definit aucune evolution : rien a basculer)', true);
  check('aucune erreur de page ni de console', errors.length === 0, errors.slice(0, 6));
  console.log(failures === 0 ? 'atelier-batiments : tout est conforme' : `atelier-batiments : ${failures} echec(s)`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
