// Tests cibles SANS NAVIGATEUR de la richesse du monde (2026-11-18, DESIGN_DECISIONS.md G56, valeurs de reference validees) :
// trois paliers independants (bois, pierre, or ; 1 Tres faible a 5 Tres forte ; absent ou invalide = 3 Moyenne).
//  - valeurs par defaut, paliers invalides, metadonnees de generation (paliers moyens omis), lecture d'une ancienne carte ;
//  - reproductibilite : meme graine + memes reglages = meme monde (JSON identique) ;
//  - un seul curseur a la fois (graine 12345 x20) : la quantite monte strictement avec le palier ; relief, eau, sol,
//    camps neutres, camp de depart (rotation) et or proche identiques ; un palier plus haut garde les gisements du palier
//    plus bas ; les autres ressources bougent peu (ajustements locaux) ;
//  - paliers extremes : 8 postes de recolte joignables par gisement, tas et camps relies, passages 3 x 3, sorties ;
//  - graines 117 (boisee) et 26 (ouverte) a x20, graines 12345 et 42 a x1 ;
//  - minimum jouable a tous les paliers : tas proches, or proche, abords du camp constructibles.
// Usage : node --import ../ts-register.mjs richesse-monde.mts (ou npm run test:sim)
import { createHash } from 'node:crypto';
const SRC = new URL('../../src/', import.meta.url).href;
const G = await import(SRC + 'config/maps/proceduralSurvival.ts');
const { generateSurvivalMap, survivalRichness, richnessLevel, richnessQuery, RICHNESS_LABELS, RICHNESS_DEFAULT, WOOD_FACTORS, STONE_FACTORS, GOLD_FACTORS, STONE_DEPOSITS_REF, GOLD_DEPOSITS_REF } = G;
const { expandMapCamps } = await import(SRC + 'data/campLayout.ts');
const SB = await import(SRC + 'config/startingBase.ts');
const { World } = await import(SRC + 'sim/world.ts');
const { cachedPathGrid, reachableTiles } = await import(SRC + 'sim/pathfinding.ts');
const { terrainObstacles } = await import(SRC + 'sim/geometry.ts');
const { resolveMapHeightField } = await import(SRC + 'config/terrainElevation.ts');
const RES = await import(SRC + 'data/resources.ts');
const { loadMapDefFromFile } = await import(SRC + 'editor/mapSerializer.ts');
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1500) : ''}`); };
const hash = (m: unknown) => createHash('sha256').update(JSON.stringify(m)).digest('hex').slice(0, 16);
type Rich = { wood?: number; stone?: number; gold?: number };

/** Sources d'une carte generee et signature de ce qu'un palier ne doit pas deplacer. */
function sources(raw: any) {
  const deposits = (gold: boolean) => raw.obstacles.filter((o: any) => o.kind === 'rock' && o.tilesX === 2 && (o.ore === 'gold') === gold);
  const keys = (list: any[]) => new Set<string>(list.map((o) => `${o.cornerX},${o.cornerZ}`));
  const gold = deposits(true);
  return {
    trees: new Set<string>(raw.obstacles.filter((o: any) => o.kind === 'tree').map((o: any) => `${Math.floor(o.x)},${Math.floor(o.z)}`)),
    stone: keys(deposits(false)), gold: keys(gold),
    piles: new Set<string>((raw.resourcePiles ?? []).map((p: any) => `${p.resource}:${Math.floor(p.x)},${Math.floor(p.z)}:${p.amount}`)),
    geo: { relief: hash(raw.elevationCells), eau: hash(raw.surfaceCells), sol: hash(raw.cells), camps: hash(raw.camps), depart: hash(raw.startingBase), orProche: [...keys(gold.filter((o: any) => Math.hypot(o.cornerX + 1, o.cornerZ + 1) <= 22))].join(' ') },
  };
}
const common = (a: Set<string>, b: Set<string>) => { let n = 0; for (const k of a) if (b.has(k)) n++; return n; };
const gen = (seed: number, area: number, r: Rich = {}) => generateSurvivalMap(seed, { area, ...r });

/** Monde joue : postes de recolte, tas, camps, passages 3 x 3 et abords du camp. */
function played(raw: any) {
  const map = SB.expandStartingBase(expandMapCamps(raw));
  const w = new World(1);
  w.setMap(map);
  const grid = cachedPathGrid(terrainObstacles(w.obstacles, w.entities), w.boardWidth, w.boardHeight);
  const L = SB.startingBaseLayoutOf(map)!;
  const reach = reachableTiles(grid, L.origin.x + 4.5, L.origin.z + 4.5)!;
  const W = grid.width, H = grid.height;
  const ti = (x: number, z: number) => (Math.floor(z) + grid.halfH) * W + (Math.floor(x) + grid.halfW);
  const deps = raw.obstacles.filter((o: any) => o.kind === 'rock' && o.tilesX === 2);
  const slots = deps.map((o: any) => [[0, -1], [1, -1], [0, 2], [1, 2], [-1, 0], [-1, 1], [2, 0], [2, 1]].filter(([dx, dz]) => reach[ti(o.cornerX + dx! + 0.5, o.cornerZ + dz! + 0.5)]).length);
  const edgeFree = (i: number, dx: number, dz: number) => { const b = grid.edges[i]!; return dx === 1 ? !(b & 1) : dx === -1 ? !(b & 2) : dz === 1 ? !(b & 4) : !(b & 8); };
  const fatOk = new Uint8Array(W * H);
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
    let ok = true;
    for (let dz = -1; dz <= 1 && ok; dz++) for (let dx = -1; dx <= 1 && ok; dx++) { const i = (z + dz) * W + x + dx; if (grid.blocked[i]) ok = false; else { if (dx < 1 && !edgeFree(i, 1, 0)) ok = false; if (dz < 1 && !edgeFree(i, 0, 1)) ok = false; } }
    if (ok) fatOk[z * W + x] = 1;
  }
  const fatFrom = (start: number) => {
    if (!fatOk[start]) return { cells: 0, farthest: 0 };
    const seen = new Uint8Array(W * H);
    const q = [start];
    seen[start] = 1;
    let farthest = 0;
    for (let h = 0; h < q.length; h++) { const i = q[h]!; farthest = Math.max(farthest, Math.hypot((i % W) - grid.halfW, Math.floor(i / W) - grid.halfH)); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = i + dz! * W + dx!; if (!seen[j] && fatOk[j] && edgeFree(i, dx!, dz!)) { seen[j] = 1; q.push(j); } } }
    return { cells: q.length, farthest };
  };
  let reached = 0;
  for (const c of raw.cells) { const i = ti(c.x + 0.5, c.z + 0.5); if (!grid.blocked[i] && reach[i]) reached++; }
  const fat = fatFrom(ti(L.origin.x + 4.5, L.origin.z + 4.5));
  const exits = [[26, 0], [-27, 0], [0, 26], [0, -27]].map(([x, z]) => { let best = 0; for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) best = Math.max(best, fatFrom(ti(x! + dx + 0.5, z! + dz + 0.5)).farthest); return Math.round(best); });
  const field = resolveMapHeightField(raw);
  let ring = 0, buildable = 0;
  for (const c of raw.cells) { const d = Math.hypot(c.x, c.z); if (d < 18 || d > 30) continue; ring++; const i = ti(c.x + 0.5, c.z + 0.5); if (!field.entryAt(c.x, c.z) && !grid.blocked[i] && reach[i]) buildable++; }
  const piles = (raw.resourcePiles ?? []) as any[];
  const nearAmount = (res: string) => piles.filter((p) => p.resource === res && Math.hypot(p.x, p.z) <= 18.5).reduce((s, p) => s + p.amount, 0);
  // Sources garanties dans l'enceinte (preset du camp de depart, derivees a la consommation de la carte).
  const inside = map.obstacles.filter((o: any) => Math.hypot((o.cornerX ?? o.x) - 0.5, (o.cornerZ ?? o.z) - 0.5) < 15);
  return {
    postesMin: slots.length ? Math.min(...slots) : 8, gisements: deps.length,
    tasRelies: piles.filter((p) => reach[ti(p.x, p.z)]).length === piles.length, campsRelies: (raw.camps ?? []).every((c: any) => reach[ti(c.x, c.z)]),
    groupe3x3: +(fat.cells / reached).toFixed(3), sorties: exits, abords: +(buildable / ring).toFixed(3),
    tasBoisProches: nearAmount('wood'), tasPierreProches: nearAmount('stone'),
    enceinte: { pierre: inside.filter((o: any) => o.kind === 'rock' && !o.ore).length, or: inside.filter((o: any) => o.kind === 'rock' && o.ore === 'gold').length, arbres: inside.filter((o: any) => o.kind === 'tree').length },
  };
}

// ---- 1. Valeurs par defaut, paliers invalides, metadonnees, lien de partie.
{
  check(`cinq paliers (${RICHNESS_LABELS.join(', ')}), palier par defaut ${RICHNESS_DEFAULT} = « ${RICHNESS_LABELS[RICHNESS_DEFAULT - 1]} » ; coefficients croissants, 1 au palier moyen`,
    RICHNESS_LABELS.length === 5 && RICHNESS_DEFAULT === 3 && [WOOD_FACTORS, STONE_FACTORS, GOLD_FACTORS].every((f: number[]) => f.length === 5 && f[2] === 1 && f.every((v, i) => i === 0 || v > f[i - 1]!)),
    { bois: WOOD_FACTORS, pierre: STONE_FACTORS, or: GOLD_FACTORS, gisementsReference: { pierre: STONE_DEPOSITS_REF, or: GOLD_DEPOSITS_REF } });
  check('palier absent, non entier, hors bornes ou non numerique = Moyenne ; chaine « 4 » (lien de jeu) = 4', [undefined, null, 0, 6, 2.5, NaN, 'x', '', '7'].every((v) => richnessLevel(v) === 3) && richnessLevel('4') === 4 && richnessLevel(1) === 1 && richnessLevel(5) === 5);
  const base = gen(12345, 1);
  check('sans reglage = tout a Moyenne = paliers invalides : meme monde ; metadonnees sans palier (comme une carte d avant)', hash(base) === hash(gen(12345, 1, { wood: 3, stone: 3, gold: 3 })) && hash(base) === hash(gen(12345, 1, { wood: 9, stone: 0, gold: 2.5 })) && JSON.stringify(base.generator) === JSON.stringify({ kind: 'survival-procedural', seed: 12345 }), base.generator);
  const custom = gen(12345, 20, { wood: 5, stone: 1, gold: 4 });
  check('metadonnees de generation : graine, surface et paliers differents de Moyenne ; lien de partie « wood=5&stone=1&gold=4 », vide si tout est moyen',
    JSON.stringify(custom.generator) === JSON.stringify({ kind: 'survival-procedural', seed: 12345, area: 20, wood: 5, stone: 1, gold: 4 }) && JSON.stringify(gen(12345, 1, { stone: 2 }).generator) === JSON.stringify({ kind: 'survival-procedural', seed: 12345, stone: 2 }) && richnessQuery(survivalRichness(custom.generator)) === 'wood=5&stone=1&gold=4' && richnessQuery(survivalRichness({})) === '', custom.generator);
  check('reproductibilite : meme graine, meme surface, memes paliers = meme monde (JSON identique)', hash(custom) === hash(gen(12345, 20, { wood: 5, stone: 1, gold: 4 })) && hash(custom) !== hash(gen(12345, 20)));
  // Lecture : paliers gardes, ancienne carte sans palier, paliers invalides ecartes.
  const read = async (generator: unknown) => (await loadMapDefFromFile(new File([JSON.stringify({ ...base, generator })], 'carte.json'))).generator;
  const kept = await read({ kind: 'survival-procedural', seed: 7, area: 20, wood: 5, stone: 1, gold: 4 });
  const old = await read({ kind: 'survival-procedural', seed: 7 });
  const bad = await read({ kind: 'survival-procedural', seed: 7, wood: 9, stone: 'forte', gold: 3 });
  check('carte enregistree puis relue : paliers conserves ; ancienne carte (sans palier) : lue telle quelle, Moyenne partout ; paliers invalides ou moyens : non ecrits',
    JSON.stringify(kept) === JSON.stringify({ kind: 'survival-procedural', seed: 7, area: 20, wood: 5, stone: 1, gold: 4 }) && JSON.stringify(old) === JSON.stringify({ kind: 'survival-procedural', seed: 7 }) && JSON.stringify(bad) === JSON.stringify({ kind: 'survival-procedural', seed: 7 }) && JSON.stringify(survivalRichness(old)) === JSON.stringify({ wood: 3, stone: 3, gold: 3 }), { kept, old, bad });
}

// ---- 2. Un seul curseur a la fois, graine 12345 a x20.
{
  const base = gen(12345, 20);
  const B = sources(base);
  const amount = { wood: RES.TREE_WOOD_AMOUNT, stone: RES.STONE_DEPOSIT_AMOUNT, gold: RES.GOLD_DEPOSIT_AMOUNT };
  for (const res of ['wood', 'stone', 'gold'] as const) {
    const own = res === 'wood' ? 'trees' : res;
    const levels = [1, 2, 3, 4, 5].map((lv) => (lv === 3 ? base : gen(12345, 20, { [res]: lv })));
    const S = levels.map(sources);
    const counts = S.map((s) => s[own].size);
    const rising = counts.every((n, i) => i === 0 || n > counts[i - 1]! * 1.15);
    const sameGeo = S.every((s) => JSON.stringify(s.geo) === JSON.stringify(B.geo));
    // Emboitement : part des sources d'un palier encore presentes au palier suivant.
    const nested = S.slice(0, 4).map((s, i) => +(common(s[own], S[i + 1]![own]) / s[own].size).toFixed(3));
    // Autres ressources : part des sources du monde moyen conservees.
    // ATTENTE ADAPTEE le 2026-11-23 (G69, tas de carte et or des ennemis retires) : les tas ne sont plus compares (il n'y en a plus).
    const others = (['trees', 'stone', 'gold'] as const).filter((k) => k !== own).map((k) => [k, Math.min(...S.map((s) => common(B[k], s[k]) / B[k].size))] as const);
    check(`graine 12345 x20, curseur ${res} seul : ${counts.join(' < ')} sources (${counts.map((n) => (n * amount[res]).toLocaleString('fr-FR')).join(' / ')} unites recoltables), au moins +15 % par palier ; relief, eau, sol, camps neutres, camp de depart et or proche identiques aux cinq paliers`,
      rising && sameGeo, { geo: S.map((s) => (JSON.stringify(s.geo) === JSON.stringify(B.geo) ? '=' : s.geo)) });
    check(`graine 12345 x20, curseur ${res} seul : un palier plus haut garde les sources du palier plus bas (${res === 'wood' ? '>= 80 % des arbres, mise en forme des forets' : 'tous les gisements'}) ; les autres ressources gardent au moins ${res === 'wood' ? '85' : '80'} % de leurs sources du monde moyen (ajustements locaux : arbres retires autour d'un gisement, gisement ou tas decale)`,
      nested.every((v) => v >= (res === 'wood' ? 0.8 : 1)) && others.every(([, v]) => v >= (res === 'wood' ? 0.85 : 0.8)), { emboitement: nested, autres: others.map(([k, v]) => [k, +v.toFixed(3)]) });
    for (const lv of [1, 5]) {
      const P = played(levels[lv - 1]);
      check(`graine 12345 x20, ${res} ${RICHNESS_LABELS[lv - 1]} : ${P.gisements} gisements avec leurs 8 postes de recolte joignables ; tas et camps relies ; groupe 3 x 3 sur ${(100 * P.groupe3x3).toFixed(0)} % du monde relie (>= 45 %), plus de 120 cases depuis chaque sortie`,
        P.postesMin === 8 && P.tasRelies && P.campsRelies && P.groupe3x3 >= 0.45 && P.sorties.every((d: number) => d >= 120), { sorties: P.sorties });
    }
  }
  const stone5 = sources(gen(12345, 20, { stone: 5 })).stone.size;
  check(`pierre au palier moyen : ${B.stone.size} gisements, nettement sous l'abondance d'avant (palier Tres forte : ${stone5}), au plus 45 %`, B.stone.size <= 0.45 * stone5);
}

// ---- 3. Autres graines et surface de reference : tout au plus bas, moyen, tout au plus haut.
for (const [seed, area] of [[117, 20], [26, 20], [12345, 1], [42, 1]] as const) {
  const worlds = [1, 3, 5].map((lv) => gen(seed, area, { wood: lv, stone: lv, gold: lv }));
  const S = worlds.map(sources);
  const P = worlds.map(played);
  const n = (k: 'trees' | 'stone' | 'gold') => S.map((s) => s[k].size);
  const up = (a: number[]) => a[0]! < a[1]! && a[1]! < a[2]!;
  check(`graine ${seed} x${area}, tout a Tres faible / Moyenne / Tres forte : arbres ${n('trees').join(' < ')}, pierre ${n('stone').join(' < ')}, or ${n('gold').join(' < ')} ; meme relief, meme eau, memes camps, meme camp de depart, meme or proche`,
    up(n('trees')) && up(n('stone')) && up(n('gold')) && S.every((s) => JSON.stringify(s.geo) === JSON.stringify(S[1]!.geo)));
  check(`graine ${seed} x${area}, trois niveaux : 8 postes de recolte joignables par gisement, tas et camps relies ; groupe 3 x 3 sur ${P.map((p) => (100 * p.groupe3x3).toFixed(0)).join(' / ')} % du monde relie (>= 40 %), sorties du camp ouvertes`,
    P.every((p) => p.postesMin === 8 && p.tasRelies && p.campsRelies && p.groupe3x3 >= 0.4 && p.sorties.every((d: number) => d >= (area === 1 ? 35 : 120))), P.map((p) => p.sorties));
  // Minimum jouable, hors reglage : sources de l'enceinte, tas proches, or proche, abords constructibles.
  // ATTENTE ADAPTEE le 2026-11-23 (G69, tas de carte et or des ennemis retires) : plus de tas proches (avant : bois >= 5 et pierre >= 3 a 18 cases) ; aucun ne doit rester.
  check(`graine ${seed} x${area}, minimum jouable aux trois niveaux : sources de l'enceinte (pierre, or, bosquet), aucun petit tas (G69), or proche garanti, ${P.map((p) => (100 * p.abords).toFixed(0)).join(' / ')} % de l'anneau 18-30 cases en plaine degagee et reliee (>= 60 %)`,
    P.every((p) => p.enceinte.pierre >= 1 && p.enceinte.or >= 1 && p.enceinte.arbres >= 6 && p.tasBoisProches === 0 && p.tasPierreProches === 0 && p.abords >= 0.6) && S.every((s) => s.geo.orProche !== '') && JSON.stringify(P[0]!.enceinte) === JSON.stringify(P[2]!.enceinte),
    P.map((p) => ({ enceinte: p.enceinte, tas: [p.tasBoisProches, p.tasPierreProches], abords: p.abords })));
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
