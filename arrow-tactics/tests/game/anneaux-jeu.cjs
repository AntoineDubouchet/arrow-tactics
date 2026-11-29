// Test EN JEU (2026-11-23) des anneaux au sol (style commun, render/groundRing.ts) : survol leger sous le curseur, selection
// stable, meme regle de pointage pour les deux ; un seul etat de selection a la fois (unite, batiment, source) ; DEPOT
// AUTOMATIQUE ou COMMANDE d'un Villageois : aucun anneau jaune autour de l'Hotel de ville, selection du joueur inchangee ;
// Hotel de ville reellement selectionne : son anneau reste pendant un depot, son survol aussi ; clic droit de recolte : les
// unites restent la selection, la source n'est qu'une cible d'ordre (anneau jaune « order ») ; unite adverse
// inspectee qui passe dans le brouillard : son anneau disparait, aucun survol sur une unite cachee ni sur une ressource
// inexploree ; aucun programme de shader compile en partie par la premiere apparition d'un anneau.
// Les anneaux sont lus dans la scene : maillages visibles portant userData.groundRing ('selected', 'hover', 'order', 'rally').
// Usage : node tests/run-game.mjs anneaux
// ATTENTE ADAPTEE le 2026-11-27 (integration G84) : preparation et attentes liees au camp standard (cadrages, rayons de vision, positions relatives a l'Hotel de ville).
// Ce script garde son contrat sur le monde d'avant (camp standard), demande par `monde=` ; le monde de reference
// d'une partie ordinaire est couvert par construction-jeu, depart-jeu, depart-sans-heros-jeu et placement-jeu.
process.env.TEST_QUERY_EXTRA = [process.env.TEST_QUERY_EXTRA, 'monde='].filter(Boolean).join('&');
const L = require('./lib.cjs');
const J = (v) => JSON.stringify(v);
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + String(typeof extra === 'string' ? extra : J(extra)).slice(0, 1000) : ''}`); };
const ALLY = 0x58c8ff, ENEMY = 0xff6b45, OBJECT = 0xf6ecc8, ORDER = 0xffd23f;

(async () => {
  const { browser, ctx } = await L.launch(); const errors = [];
  const p = await L.openSurvival(ctx, '?seed=12345', errors);
  const info = await p.evaluate(() => {
    const w = window.__world; const th = w.entities.find((e) => e.unitId === 'townhall');
    // PREPARATION : Villageois de depart tenus inactifs, un Maraudeur inoffensif et immobile pose dans le camp, a
    // l'ecart des batiments ; la Baliste et la Tour le prennent pour cible : ses PV sont remis au maximum en continu
    // (PV max inchanges : une barre de vie a un milliard de PV fabriquerait des millions de graduations).
    const vils = w.entities.filter((e) => e.worker && e.alive);
    w.issueCommand({ kind: 'stop', entityIds: vils.map((e) => e.id) });
    for (const e of vils) e.worker.autoRetryIn = 1e9;
    const enemy = w.spawn('maraudeur', 'enemy', th.x + 8, th.z + 8.5);
    enemy.stats = { ...enemy.stats, damage: 0, moveSpeed: 0, aggroRange: 0 };
    setInterval(() => { if (enemy.alive) enemy.hp = enemy.stats.maxHp; }, 30);
    const explored = (n) => window.arrowPreview.decorAt('jeu', n.x, n.z)?.revealed === true;
    const nodes = [...w.resourceNodes.values()];
    const near = (res) => nodes.filter((n) => n.resource === res && explored(n)).sort((a, b) => Math.hypot(a.x - th.x, a.z - th.z) - Math.hypot(b.x - th.x, b.z - th.z))[0];
    const hidden = nodes.filter((n) => n.resource !== 'wood' && window.arrowPreview.decorAt('jeu', n.x, n.z)?.revealed === false).sort((a, b) => Math.hypot(a.x - th.x, a.z - th.z) - Math.hypot(b.x - th.x, b.z - th.z))[0];
    /** Anneaux visibles : role, couleur, position monde. `scan` faux : sans reparcourir la scene (releve a chaque
     *  image : la liste des maillages d'anneau du dernier parcours ; ceux qui existent des le lancement — cible
     *  d'ordre, survol — et ceux deja crees par les etapes precedentes y sont). */
    window.__ringMeshes = [];
    window.__rings = (scan = true) => {
      if (scan) { const l = []; window.__R.scene.traverse((m) => { if (m.userData?.groundRing) l.push(m); }); window.__ringMeshes = l; }
      const out = [];
      for (const m of window.__ringMeshes) { let visible = m.visible; for (let q = m.parent; q && visible; q = q.parent) if (!q.visible) visible = false; if (!visible) continue; const v = new window.THREE.Vector3(); m.getWorldPosition(v); out.push({ role: m.userData.groundRing, color: m.material.color.getHex(), x: +v.x.toFixed(2), z: +v.z.toFixed(2) }); }
      return out;
    };
    window.__programs = () => window.__R.renderer.info.programs.length;
    return { th: { id: th.id, x: th.x, z: th.z }, vil: vils.map((e) => ({ id: e.id, x: e.x, z: e.z })), enemy: { id: enemy.id, x: enemy.x, z: enemy.z }, gold: near('gold'), food: near('food'), hidden };
  });
  const view = await L.view(p);
  await L.setView(p, { ...view, targetX: info.th.x, targetZ: info.th.z + 3, viewHeight: 22 }); await L.wait(p, 900);
  const toScreen = (x, z, lift = 0) => p.evaluate(([x, z, lift]) => window.__toScreen(x, z, window.__S.surfaceY(x, z) + lift), [x, z, lift]);
  const rings = () => p.evaluate(() => window.__rings());
  const hover = async (x, z, lift = 0) => { const s = await toScreen(x, z, lift); await p.mouse.move(s.x, s.y, { steps: 3 }); await L.wait(p, 350); };
  const click = async (x, z, lift = 0, button = 'left') => { const s = await toScreen(x, z, lift); await p.mouse.click(s.x, s.y, { button }); await L.wait(p, 450); };
  const at = (r, o, d = 0.6) => Math.hypot(r.x - o.x, r.z - o.z) < d;
  const idle = { x: info.th.x - 3, z: info.th.z + 9 };

  await hover(idle.x, idle.z);
  const programs0 = await p.evaluate(() => window.__programs());
  check('rien de selectionne, curseur sur le terrain nu : aucun anneau', (await rings()).length === 0, await rings());

  // ---- Survol puis selection d'une unite alliee.
  const v0 = await p.evaluate((id) => { const e = window.__world.getById(id); return { x: e.x, z: e.z }; }, info.vil[0].id);
  await hover(v0.x, v0.z, 0.5);
  const hUnit = await rings();
  check('survol d un Villageois : UN anneau leger (survol), ton allie, sous lui ; aucune selection', hUnit.length === 1 && hUnit[0].role === 'hover' && hUnit[0].color === ALLY && at(hUnit[0], v0), hUnit);
  await click(v0.x, v0.z, 0.5);
  const sUnit = await rings();
  check('clic : anneau de selection (ton allie) sous le Villageois ; plus d anneau de survol sur l objet deja selectionne', sUnit.length === 1 && sUnit[0].role === 'selected' && sUnit[0].color === ALLY && at(sUnit[0], v0), sUnit);
  await L.shot(p, 'anneaux-unite');

  // ---- Batiment : survol (unite toujours selectionnee), puis selection (l'unite quitte la selection).
  await hover(info.th.x, info.th.z + 1.2);
  const hHall = await rings();
  check('survol de l Hotel de ville : anneau leger autour de son emprise, l anneau de selection du Villageois reste', hHall.some((r) => r.role === 'hover' && r.color === ALLY && at(r, info.th)) && hHall.some((r) => r.role === 'selected' && at(r, v0)) && hHall.length === 2, hHall);
  await click(info.th.x, info.th.z + 1.2);
  const sHall = await rings();
  check('clic sur l Hotel de ville : UN SEUL anneau de selection, le sien (ton allie) ; le Villageois n est plus selectionne', sHall.length === 1 && sHall[0].role === 'selected' && sHall[0].color === ALLY && at(sHall[0], info.th), sHall);
  await L.shot(p, 'anneaux-batiment');

  // ---- Source : survol et selection (ton objet).
  await hover(info.gold.x, info.gold.z);
  const hGold = await rings();
  check('survol du gisement d or : anneau leger, ton « objet du monde »', hGold.some((r) => r.role === 'hover' && r.color === OBJECT && at(r, info.gold)), hGold);
  await click(info.gold.x, info.gold.z);
  const sGold = await rings();
  check('clic sur le gisement : UN SEUL anneau de selection, le sien (ton objet) ; l Hotel de ville n est plus inspecte', sGold.length === 1 && sGold[0].role === 'selected' && sGold[0].color === OBJECT && at(sGold[0], info.gold) && await p.evaluate(() => window.arrowInspection.primary() === null), sGold);
  await L.shot(p, 'anneaux-ressource');
  await click(idle.x, idle.z);
  check('clic sur le terrain nu : plus aucun anneau', (await rings()).length === 0, await rings());
  const programs1 = await p.evaluate(() => window.__programs());
  check('premieres apparitions des anneaux (survol, selection d unite, de batiment, de source) : aucun programme de shader compile en partie', programs1 === programs0, { programs0, programs1 });

  // ---- Depot AUTOMATIQUE : aucun anneau autour de l'Hotel de ville, selection inchangee.
  /** PREPARATION : le Villageois est pose au contact du buisson avec une charge PLEINE de baies ; l'ordre de recolte le
   *  fait partir aussitot au depot par sa boucle automatique (CargoState.auto). Releve, a chaque image ou il est en route
   *  (ordre `deposit`), les anneaux a moins de 4 cases de l'Hotel de ville et l'inspection ; fini quand son cargo est
   *  vide (etat lu, pas l'evenement d'un pas : independant du rythme des images). */
  const autoDeposit = async () => {
    await p.evaluate(({ id, node, th }) => {
      const w = window.__world; const e = w.getById(id); const n = w.resourceNodes.get(node);
      e.x = e.prevX = n.x + 1.1; e.z = e.prevZ = n.z; e.path = null; e.cargo.food = 10;
      w.issueCommand({ kind: 'harvest', entityIds: [id], nodeId: node });
      const d = window.__dep = { frames: 0, auto: 0, near: [], inspected: 0, done: false };
      window.__rings();
      const tick = () => {
        if (e.order.type === 'deposit') { d.frames++; if (e.cargo.auto) d.auto++; d.near.push(window.__rings(false).filter((r) => Math.hypot(r.x - th.x, r.z - th.z) < 4).map((r) => r.role + ':' + r.color).join('+')); if (window.arrowInspection.primary() !== null) d.inspected++; }
        else if (d.frames > 0 && e.cargo.food === 0) { d.done = true; return; }
        requestAnimationFrame(tick);
      };
      tick();
    }, { id: info.vil[0].id, node: info.food.id, th: info.th });
    await p.waitForFunction(() => window.__dep.done, null, { timeout: 40000 });
    return p.evaluate(() => { const d = window.__dep; const kinds = {}; for (const k of d.near) kinds[k] = (kinds[k] ?? 0) + 1; return { frames: d.frames, auto: d.auto, inspected: d.inspected, anneaux: kinds }; });
  };
  await hover(idle.x, idle.z);
  const auto = await autoDeposit();
  check('depot AUTOMATIQUE d un Villageois (boucle de recolte, ~7 cases de trajet) : a chaque image du trajet et au depot, AUCUN anneau autour de l Hotel de ville, rien n est inspecte',
    auto.frames > 20 && auto.auto === auto.frames && J(Object.keys(auto.anneaux)) === '[""]' && auto.inspected === 0, auto);

  // ---- Hotel de ville reellement selectionne : son anneau reste, un depot automatique n'y ajoute rien.
  await click(info.th.x, info.th.z + 1.2);
  await hover(idle.x, idle.z);
  const kept = await autoDeposit();
  const primary = await p.evaluate(() => window.arrowInspection.primary());
  check('Hotel de ville REELLEMENT selectionne : son anneau de selection (ton allie), et lui seul, reste a chaque image du depot ; toujours inspecte apres',
    kept.frames > 20 && J(Object.keys(kept.anneaux)) === J(['selected:' + ALLY]) && kept.inspected === kept.frames && primary === info.th.id, { ...kept, primary });

  // ---- Depot COMMANDE : plus aucun anneau jaune (2026-11-23, decision d'Antoine) ; le survol de l'Hotel de ville reste.
  // PREPARATION : le Villageois est pose a 7 cases de l'Hotel de ville avec 5 baies : le trajet du depot dure ~2 s.
  await p.evaluate(({ id, node }) => { const w = window.__world; const e = w.getById(id); const n = w.resourceNodes.get(node); w.issueCommand({ kind: 'stop', entityIds: [id] }); e.x = e.prevX = n.x + 1.1; e.z = e.prevZ = n.z; e.path = null; e.cargo.food = 5; e.worker.autoRetryIn = 1e9; }, { id: info.vil[0].id, node: info.food.id });
  await L.wait(p, 400);
  const v1 = await p.evaluate((id) => { const e = window.__world.getById(id); return { x: e.x, z: e.z }; }, info.vil[0].id);
  await L.setView(p, { ...view, targetX: (v1.x + info.th.x) / 2, targetZ: (v1.z + info.th.z) / 2 + 2, viewHeight: 24 }); await L.wait(p, 500);
  await click(idle.x, idle.z);
  await click(v1.x, v1.z, 0.5);
  await p.evaluate(({ id, th, ORDER }) => {
    const w = window.__world; const e = w.getById(id); const d = window.__man = { frames: 0, manual: 0, yellow: 0, hover: 0, selected: 0, done: false };
    window.__rings();
    const tick = () => {
      if (e.order.type === 'deposit') { d.frames++; if (!e.cargo.auto) d.manual++; const rings = window.__rings(false); if (rings.some((r) => r.color === ORDER)) d.yellow++; if (rings.some((r) => r.role === 'hover' && Math.hypot(r.x - th.x, r.z - th.z) < 0.6)) d.hover++; if (window.arrowInspection.builders().includes(id)) d.selected++; }
      else if (d.frames > 0 && e.cargo.food === 0) { d.done = true; return; }
      requestAnimationFrame(tick);
    };
    tick();
  }, { id: info.vil[0].id, th: info.th, ORDER });
  await click(info.th.x, info.th.z + 1.2, 0, 'right');
  await p.waitForFunction(() => window.__man.done === true, null, { timeout: 30000 });
  const manual = await p.evaluate(() => window.__man);
  check('depot COMMANDE (Villageois selectionne, clic droit sur l Hotel de ville) : l ordre part (depot manuel), AUCUN anneau jaune a aucune image ; le Villageois reste la selection ; le survol de l Hotel de ville (curseur dessus) reste affiche',
    manual.frames > 20 && manual.manual === manual.frames && manual.yellow === 0 && manual.selected === manual.frames && manual.hover >= manual.frames - 8, manual);

  // ---- Clic droit de recolte : les unites restent LA selection ; la source n'est qu'une cible d'ordre (jaune).
  await L.setView(p, { ...view, targetX: info.th.x, targetZ: info.th.z + 3, viewHeight: 22 }); await L.wait(p, 500);
  await click(idle.x, idle.z);
  const v2 = await p.evaluate((id) => { const e = window.__world.getById(id); return { x: e.x, z: e.z }; }, info.vil[1].id);
  await click(v2.x, v2.z, 0.5);
  await click(info.gold.x, info.gold.z, 0, 'right');
  await hover(idle.x, idle.z);
  const ordered = await p.evaluate((id) => ({ rings: window.__rings(), builders: window.arrowInspection.builders(), primary: window.arrowInspection.primary(), order: JSON.parse(JSON.stringify(window.__world.getById(id).order)), label: document.querySelector('.pile-label')?.innerText ?? '' }), info.vil[1].id);
  check('Villageois selectionne, clic droit sur le gisement d or : il recoit l ordre de recolte et RESTE la selection (anneau de selection allie sous lui, aucun batiment inspecte)',
    ordered.order.type === 'harvest' && ordered.order.nodeId === info.gold.id && ordered.builders.includes(info.vil[1].id) && ordered.primary === null && ordered.rings.some((r) => r.role === 'selected' && r.color === ALLY), ordered);
  check('le gisement vise n est PAS selectionne : aucun anneau de selection (ton objet) sur lui, seulement l indication de cible d ordre (anneau jaune, role « order ») et son etiquette de contenu',
    !ordered.rings.some((r) => r.role === 'selected' && at(r, info.gold)) && ordered.rings.some((r) => r.role === 'order' && r.color === ORDER && at(r, info.gold)) && /Gisement d.or/.test(ordered.label), { rings: ordered.rings, label: ordered.label });
  // Nouvelle selection : l'indication de cible de la selection precedente disparait.
  await click(idle.x, idle.z);
  const cleared = await rings();
  check('selection videe (clic sur le terrain nu) : plus d indication de cible sur le gisement, alors que le Villageois continue sa recolte',
    !cleared.some((r) => at(r, info.gold)) && await p.evaluate((id) => window.__world.getById(id).order.type === 'harvest', info.vil[1].id), cleared);
  // Clic GAUCHE sur la source : la, c'est une selection (ton objet), et les unites ne le sont plus.
  await click(info.gold.x, info.gold.z);
  const picked = await p.evaluate(() => ({ rings: window.__rings(), builders: window.arrowInspection.builders() }));
  check('clic GAUCHE sur le gisement : selection de la source (anneau ton objet), aucune unite selectionnee', picked.builders.length === 0 && picked.rings.some((r) => r.role === 'selected' && r.color === OBJECT && at(r, info.gold)), picked);
  await click(idle.x, idle.z);

  // ---- Unite adverse : inspection, puis brouillard.
  await L.setView(p, { ...view, targetX: info.enemy.x, targetZ: info.enemy.z, viewHeight: 16 }); await L.wait(p, 500);
  await hover(info.enemy.x, info.enemy.z, 0.5);
  const hEnemy = await rings();
  check('survol du Maraudeur visible : anneau leger, ton adverse', hEnemy.some((r) => r.role === 'hover' && r.color === ENEMY && at(r, info.enemy)), hEnemy);
  await click(info.enemy.x, info.enemy.z, 0.5);
  const sEnemy = await rings();
  check('clic : anneau d inspection ton adverse, distinct du ton allie', sEnemy.some((r) => r.role === 'selected' && r.color === ENEMY && at(r, info.enemy)) && !sEnemy.some((r) => r.role === 'selected' && r.color === ALLY), sEnemy);
  await L.shot(p, 'anneaux-ennemi');
  // PREPARATION : le Maraudeur inspecte est deplace hors de toute vision du joueur (inexplore).
  const far = { x: info.hidden.x + 1.5, z: info.hidden.z };
  await p.evaluate(({ id, far }) => { const e = window.__world.getById(id); e.x = e.prevX = far.x; e.z = e.prevZ = far.z; }, { id: info.enemy.id, far });
  await L.setView(p, { ...view, targetX: far.x, targetZ: far.z, viewHeight: 16 }); await L.wait(p, 700);
  const fogged = await rings();
  check('le Maraudeur inspecte passe hors de la vision : son anneau disparait (aucun anneau ne revele une unite cachee)', !fogged.some((r) => at(r, far, 1.5)), fogged);
  await hover(far.x, far.z, 0.5);
  const hFog = await rings();
  check('curseur sur l unite cachee : aucun anneau de survol', !hFog.some((r) => r.role === 'hover'), hFog);
  await hover(info.hidden.x, info.hidden.z);
  const hNode = await rings();
  check('curseur sur une ressource INEXPLOREE : aucun anneau de survol', !hNode.some((r) => r.role === 'hover'), { hNode, hidden: info.hidden });

  check('aucune erreur de page', errors.length === 0, errors.slice(0, 3));
  console.log(failures ? failures + ' ECHEC(S)' : 'tout OK');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
