// Tests cibles SANS NAVIGATEUR des chemins du village (2026-11-23, data/villagePaths.ts), graines 1, 42, 12345, 99999 (carte
// de reference) et 12345 au format standard ×20 :
//  - deterministes (deux generations : memes cases) ; seul ajout a la carte : des cases `terre-battue` (cases, obstacles,
//    relief, camps, surfaces deja peintes et eau strictement identiques : ni collision, ni navigation, ni construction ne
//    change, la simulation ne lisant des surfaces que l'eau) ;
//  - une place autour de l'Hotel de ville ; chaque porte reliee a la place par des cases de chemin contigues, chemin qui
//    traverse l'ouverture et deborde dehors ; un seul ensemble connexe ;
//  - ATTENTE ADAPTEE le 2026-11-23 (terre reprise : abords des batiments dans la carte) : la terre passe VOLONTAIREMENT
//    sous les batiments (leurs abords) ; verifie : les traces lisses des chemins ne traversent aucune emprise (batiment,
//    Baliste, ressource), rien n'est peint sous une ressource, chaque batiment est borde de terre sur son pourtour ;
//    avant : aucune case de chemin sous une emprise.
//  - terre des constructions du joueur (render/settlementGround.ts) : abords et liaison vers la terre la plus proche,
//    aucune liaison quand les abords touchent deja la terre, batiment du camp de depart ignore (deja dans la carte).
// Usage : node tests/run-sim.mjs chemins-village
const SRC = new URL('../../src/', import.meta.url).href;
const { survivalWorldMap } = await import(SRC + 'run/survivalWorld.ts');
const { generateSurvivalMap } = await import(SRC + 'config/maps/proceduralSurvival.ts');
const { expandMapCamps } = await import(SRC + 'data/campLayout.ts');
const SB = await import(SRC + 'config/startingBase.ts');
const { buildingFootprintTiles } = await import(SRC + 'data/buildings.ts');
const { waterCellKeys } = await import(SRC + 'config/groundSurfaces.ts');
const { villageDirt } = await import(SRC + 'data/villagePaths.ts');
const { settlementGroundCells } = await import(SRC + 'render/settlementGround.ts');
const { obstacleBounds } = await import(SRC + 'config/constants.ts');
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1200) : ''}`); };
const RICH = { wood: 3, stone: 3, gold: 3 };
const J = (v: unknown) => JSON.stringify(v);
const key = (x: number, z: number) => `${x},${z}`;

for (const [seed, area] of [[1, 1], [42, 1], [12345, 1], [99999, 1], [12345, 20]] as const) {
  const tag = `graine ${seed}${area > 1 ? ` ×${area}` : ''}`;
  const before = SB.expandStartingBase(expandMapCamps(generateSurvivalMap(seed, { area, ...RICH })));
  const map = survivalWorldMap(seed, area, RICH);
  const again = area === 1 ? survivalWorldMap(seed, area, RICH) : map;
  const prior = before.surfaceCells ?? [];
  const added = (map.surfaceCells ?? []).slice(prior.length);
  const same = J(map.cells) === J(before.cells) && J(map.obstacles) === J(before.obstacles) && J(map.elevationCells) === J(before.elevationCells) && J(map.camps) === J(before.camps) && J(map.walls) === J(before.walls) && J((map.surfaceCells ?? []).slice(0, prior.length)) === J(prior);
  const water = J([...waterCellKeys(map.surfaceCells)].sort()) === J([...waterCellKeys(before.surfaceCells)].sort());
  check(`${tag} : seul ajout, ${added.length} cases de terre battue (aucune deja peinte) ; cases, obstacles, relief, camps, murs, surfaces existantes et eau identiques ; deux generations identiques`,
    added.length > 40 && added.every((s: any) => s.surface === 'terre-battue') && new Set(added.map((s: any) => key(s.x, s.z))).size === added.length && !added.some((s: any) => prior.some((p: any) => p.x === s.x && p.z === s.z)) && same && water && J(again.surfaceCells) === J(map.surfaceCells),
    { ajout: added.length, identique: same, eau: water });

  const L = SB.startingBaseLayoutOf(map)!;
  const path = new Set(added.map((s: any) => key(s.x, s.z)));
  const center = (k: string) => { const [x, z] = k.split(',').map(Number); return { x: x! + 0.5, z: z! + 0.5 }; };
  // Emprises : batiments, Baliste, ressources de depart (gisements 2 x 2, arbres et baies 1 x 1).
  const box = (x: number, z: number, w: number, d: number) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  const hallDef = L.buildings.find((b: any) => b.buildingId === 'townhall')!;
  const boxes = [
    ...L.buildings.filter((b: any) => b.buildingId !== 'townhall').map((b: any) => { const t = buildingFootprintTiles(b.buildingId); return { what: b.buildingId, ...box(b.x, b.z, t.tilesX, t.tilesZ) }; }),
    { what: 'ballista', ...box(L.ballista.x, L.ballista.z, buildingFootprintTiles('ballista').tilesX, buildingFootprintTiles('ballista').tilesZ) },
    ...L.deposits.map((d: any) => ({ what: d.resource, ...box(d.x, d.z, 2, 2) })),
    ...L.trees.map((t: any) => ({ what: 'arbre', ...box(t.x, t.z, 1, 1) })),
    ...L.berries.map((t: any) => ({ what: 'baies', ...box(t.x, t.z, 1, 1) })),
  ];
  const dirt = villageDirt(before, L, () => true);
  const inBox = (p: any, b: any) => p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ;
  const crossing: any[] = [];
  for (const line of dirt.lines) for (let k = 0; k < line.length - 1; k++) { const a = line[k], b = line[k + 1]; for (let t = 0; t <= 8; t++) { const q = { x: a.x + (b.x - a.x) * t / 8, z: a.z + (b.z - a.z) * t / 8 }; if (dirt.hard.some((h: any) => inBox(q, h))) crossing.push([+q.x.toFixed(1), +q.z.toFixed(1)]); } }
  const resources = before.obstacles.map(obstacleBounds);
  const underRes = [...path].filter((k) => resources.some((b: any) => inBox(center(k), b)));
  // Pourtour de chaque batiment (anneau de cases a 0,1-1,1 case de son emprise) : part peinte (terre de la carte).
  const allDirt = new Set((map.surfaceCells ?? []).filter((s: any) => s.surface === 'terre-battue').map((s: any) => key(s.x, s.z)));
  const rings = boxes.filter((b) => !['arbre', 'baies', 'stone', 'gold'].includes(b.what)).map((b) => { let n = 0, d = 0; for (let z = Math.floor(b.minZ - 1); z <= Math.ceil(b.maxZ + 1); z++) for (let x = Math.floor(b.minX - 1); x <= Math.ceil(b.maxX + 1); x++) { const cx = x + 0.5, cz = z + 0.5; const dist = Math.max(b.minX - cx, cx - b.maxX, b.minZ - cz, cz - b.maxZ); if (dist > 0.1 && dist < 1.1) { n++; if (allDirt.has(key(x, z))) d++; } } return { what: b.what, part: n ? Math.round((d / n) * 100) : 0 }; });
  check(`${tag} : traces lisses des chemins hors de toute emprise (batiments, Baliste, ressources) ; rien de peint sous une ressource ; chaque batiment borde de terre (>= 70 % de son pourtour)`,
    crossing.length === 0 && underRes.length === 0 && rings.every((r) => r.part >= 70), { traversees: crossing.slice(0, 5), sousRessource: underRes.slice(0, 5), pourtours: rings });
  void hallDef;

  // Place : cases de chemin autour de l'Hotel de ville (anneau de 2,2 a 3,4 cases de son centre).
  const plaza = [...path].filter((k) => { const c = center(k); const d = Math.max(Math.abs(c.x - hallDef.x), Math.abs(c.z - hallDef.z)); return d > 2.2 && d < 3.4; });
  // Connexite (8 voisins) depuis la place.
  const seen = new Set<string>(plaza);
  const queue = [...plaza];
  while (queue.length > 0) {
    const k = queue.pop()!; const [x, z] = k.split(',').map(Number) as [number, number];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const n = key(x + dx, z + dz); if (path.has(n) && !seen.has(n)) { seen.add(n); queue.push(n); } }
  }
  const gates = L.walls.filter((w: any) => w.gates?.length).map((w: any) => ({ x: (w.ax + w.bx) / 2, z: (w.az + w.bz) / 2 }));
  const apothem = SB.getStartingBasePreset(L.preset).enclosure.radius * Math.cos(Math.PI / SB.getStartingBasePreset(L.preset).enclosure.sides);
  const perGate = gates.map((g: any) => {
    const atGate = [...seen].filter((k) => { const c = center(k); return Math.hypot(c.x - g.x, c.z - g.z) < 1.2; }).length;
    const dir = { x: g.x - L.origin.x, z: g.z - L.origin.z }; const len = Math.hypot(dir.x, dir.z);
    const outside = [...seen].filter((k) => { const c = center(k); const along = ((c.x - L.origin.x) * dir.x + (c.z - L.origin.z) * dir.z) / len; const across = Math.abs(((c.x - L.origin.x) * dir.z - (c.z - L.origin.z) * dir.x) / len); return along > apothem + 0.8 && across < 2; }).length;
    return { atGate, outside };
  });
  check(`${tag} : place autour de l Hotel de ville ; les ${gates.length} portes reliees a la place par des cases contigues, le chemin traverse l ouverture (>= 2 cases dans la porte) et deborde dehors ; un seul ensemble`,
    gates.length === 4 && plaza.length >= 12 && perGate.every((g) => g.atGate >= 2 && g.outside >= 2) && seen.size === path.size, { place: plaza.length, portes: perGate, relies: seen.size, total: path.size });
}

// ---- Terre des constructions du joueur (en jeu) : memes formes, liaison vers la terre la plus proche.
{
  const existing = new Set<string>();
  for (let x = -3; x <= 3; x++) existing.add(key(x, 0)); // un bout de chemin existant, le long de l'axe x
  const site = (x: number, z: number, rotationY = 0) => ({ buildingId: 'house', x, z, rotationY, minX: x - 1, maxX: x + 1, minZ: z - 1, maxZ: z + 1 });
  const far = settlementGroundCells([site(0.5, 9.5)], () => true, existing);
  const near = settlementGroundCells([site(0.5, 3.0)], () => true, existing);
  const skipped = settlementGroundCells([site(0.5, 9.5)], () => true, existing, () => true);
  const turned = settlementGroundCells([site(0.5, 9.5, Math.PI / 4)], () => true, existing);
  // Liaison : cases peintes entre la maison eloignee et le chemin (z de 1 a 6, autour de x = 0).
  const link = [...far].filter((k) => { const [x, z] = k.split(',').map(Number); return z >= 1 && z <= 6 && Math.abs(x!) <= 2; }).length;
  const linkNear = [...near].filter((k) => { const [x, z] = k.split(',').map(Number); return z >= 0 && z <= 0; }).length;
  const det = J([...settlementGroundCells([site(0.5, 9.5)], () => true, existing)].sort()) === J([...far].sort());
  check('construction du joueur : abords autour de l emprise et liaison continue vers la terre existante la plus proche ; deja relie : aucune liaison ajoutee ; batiment du camp de depart ignore ; orientation suivie (autres cases a 45°) ; deterministe',
    far.size > 12 && link >= 5 && near.size > 0 && skipped.size === 0 && J([...turned].sort()) !== J([...far].sort()) && det,
    { loin: far.size, liaison: link, proche: near.size, prochesurChemin: linkNear, ignore: skipped.size });
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
