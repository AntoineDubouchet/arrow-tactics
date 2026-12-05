import * as THREE from 'three';
import { InstancedDecor } from './decorInstancing';
import { COLORS, obstacleCenter, PLACEMENT_ROWS, TILE } from '../config/constants';
import { cellKey, computeMapCellBounds, resolveMapCells, type MapDef, type TerrainCellDef } from '../config/mapDef';
import { buildSurfaceIndex } from '../config/groundSurfaces';
import { FLAT_TERRAIN, resolveMapHeightField, type TerrainHeightField } from '../config/terrainElevation';
import { resolveMapTerritory, type TerritoryCell, type TerritoryTeam } from '../config/territory';
import { ensureModels, loadEnvironmentAssets, obstacleModelKeys } from './assetLibrary';
import { box, freezeStaticTransforms, sealStaticSubtree } from './meshHelpers';
import { currentGroundLook, groundLookIsLiving, pathDirtColor, setGroundCanopy } from './groundLook';
import { PathMask, pathMaskExperiment, setActivePathMask } from './pathMask';
import { groundDemoActive, groundDemoMode, setGroundDemoSector, setGroundDemoVillage, setGroundNatural } from './groundDemo';
import { startingBaseLayoutOf } from '../config/startingBase';
import { buildingFootprintTiles } from '../data/buildings';
import { villageMask } from '../data/villagePaths';
import { GrassTufts } from './grassTufts';
import { GroundMist, groundMistMode, setActiveGroundMist } from './groundMist';
import { applyContactShadingTo, ContactMap, setActiveContactMap } from './contactMap';
import { setActiveWaterField, WaterField } from './waterField';
import { CHEMINS_DU_JEU, ESSAI_G84, essaiUniforms } from './essaiG84';
import { essaiEauActive, essaiPlateau } from './essaiGue';
import { cascadePied, essaiCascades } from './essaiCascade';
import { essaiTraces } from './essaiTraces';
import { essaiNeigeObjets } from './essaiNeigeObjets';
import { composeOaks, OAKS_ON } from './oaks';
import { essaiParoisActives } from './essaiParois';
import { EssaiCause, essaiCauseActive, essaiCauseDe, essaiSolsTexture } from './essaiSols';
import { ambianceId } from './ambiance';
import { hillHeightAt } from './hillShape';
import { buildObstacleMesh, placeObstacleMesh } from './obstacleFactory';
import { buildCellGridLines } from './terrainCells';
import { ChunkedTerrainView } from './terrainChunks';
import { appendCellSurfaceTriangles } from './terrainSurface';
import { teamColor } from './unitSelectionRing';

/** ESSAI (suite de G84) : correction de la terre des chemins par rendu (voir createBoard). */
const ESSAI_TERRE_CORRECTION: Record<string, readonly [number, number, number]> = { 'sousbois': [0.78, 0.755, 0.78], 'sousbois-nuit': [0.78, 0.755, 0.78], 'officiel': [0.92, 0.84, 0.79], 'cendres': [0.9, 0.84, 0.8] };

export interface Board {
  group: THREE.Group;
  /** Decors instancies de la carte generee (render/decorInstancing.ts),
   *  reveles par le brouillard ; null sur une carte dessinee. */
  decor: InstancedDecor | null;
  /** Quadrillage : utile pour viser une case pendant le placement, inutile et
   *  bruyant une fois la bataille lancee — l'appelant bascule sa visibilite. */
  gridLines: THREE.LineSegments;
  /** Teintes bleue/rouge des zones de camp : utiles pour se reperer pendant le
   *  placement, hors-propos pendant la bataille ou le terrain redevient vert. */
  zones: THREE.Group;
  /** Rochers/arbres du plateau EN COURS (celui charge au demarrage, hors
   *  editeur) — sous-groupe expose separement au cas ou un appelant veuille
   *  un jour les masquer independamment du reste. L'editeur de maps, lui,
   *  masque desormais `group` en entier (voir main.ts, enterEditor) plutot
   *  que ce sous-groupe seul : depuis le redimensionnement, il dessine son
   *  propre sol/grille/zones/obstacles a une taille de brouillon
   *  independante, donc plus rien du plateau EN COURS ne doit rester visible
   *  pendant l'edition. */
  obstacles: THREE.Group;
  /** Sol, en morceaux (render/terrainChunks.ts, memes sommets qu'un sol
   *  d'un seul tenant) : surfaces repeintes a chaud, morceaux touches
   *  seulement (terre battue du village, render/settlementGround.ts). */
  terrain: ChunkedTerrainView;
  /** Touffes d'herbe instanciees (render/grassTufts.ts), en `?groundLook=meadow` ; sinon null. */
  tufts: GrassTufts | null;
  /** Nappes de brume basse (render/groundMist.ts, voile par materiau), en `meadow` sauf `?groundMist=off` ; sinon null. */
  mist: GroundMist | null;
  /** Carte de contact (render/contactMap.ts : ombre de contact, hauteur du sol pour le voile). */
  contact: ContactMap;
  /** Champ de l'eau (G83, render/waterField.ts : rives, profondeur, courant ; berges humides). */
  water: WaterField;
  pathMask: PathMask | null;
}

/**
 * Le plateau est genere par le code (dalles de terrain, grille, zones,
 * debris de bois) ; les decors (rochers, arbres, props, structures) viennent
 * de vrais modeles (Kenney Nature Kit, KayKit, voir assetLibrary.ts) : pour
 * les rochers, deux tentatives de geometrie
 * procedurale (boites empilees, puis masses facettees par deplacement
 * aleatoire de sommets) ont ete jugees insatisfaisantes, la seconde
 * produisant du bruit geometrique plutot qu'une masse rocheuse lisible.
 * Chargement asynchrone (fetch des .glb) : createBoard doit etre attendu par
 * l'appelant (voir main.ts) avant d'ajouter le plateau a la scene.
 *
 * Prend une MapDef en parametre (largeur, hauteur, obstacles) plutot que de
 * lire des constantes globales : premiere etape du chantier editeur de maps
 * (voir config/mapDef.ts) — le jeu doit pouvoir charger n'importe quelle
 * MapDef, pas seulement celle codee en dur a l'origine.
 */
/** Options du plateau (2026-11-18, apercu de la survie dans l'editeur) : `revealAll` rend tous les decors
 *  visibles sans exploration ; `groundMist: false` ne cree pas de voile de brume (et ne remplace pas celui
 *  du plateau du jeu, actif ailleurs). Absent : plateau du jeu, comme avant. */
export interface BoardOptions {
  revealAll?: boolean;
  groundMist?: boolean;
  /** Cote (cases) des paquets de decors instancies et des morceaux de sol : plus grands pour une carte
   *  vue en entier (moins d'appels de dessin, meme rendu). Absent : reglages du jeu (32 et 16). */
  decorChunk?: number;
  terrainChunk?: number;
  /** Chargement visible (2026-11-18) : progression de la construction, partie par partie (sol : morceaux
   *  faits / total ; decors : decors poses / total ; modeles, finitions : 0 puis 1). Peut renvoyer une
   *  promesse : la construction attend (pause pour afficher la progression). Absent : construction d'un
   *  seul tenant, comme avant. Meme plateau dans les deux cas. */
  onProgress?: (part: BoardBuildPart, done: number, total: number) => Promise<void> | void;
}

/** Parties de la construction du plateau, dans l'ordre (chargement visible). */
export type BoardBuildPart = 'terrain' | 'models' | 'obstacles' | 'decor' | 'finish';

/** Secteur de demonstration des matieres (G77, render/groundDemo.ts) : un batiment du camp de depart, la portion de
 *  chemin qui le borde, de l'herbe et la lisiere la plus proche. Lisiere : groupe d'arbres le plus dense a moins de 22
 *  cases du centre du camp ; batiment : celui du camp (hors Hotel de ville) le plus proche de ces arbres.
 *  Essai de la terre (G78, mode `terre`) : tout le village, enceinte comprise (portes, torches, parvis), fondu de 3
 *  cases au-dehors. Gamme de sols (G80, mode `gamme`) : meme secteur pour le temoin G79 ; les prototypes couvrent
 *  toute la carte (render/groundDemo.ts). */
export function placeGroundDemo(map: Pick<MapDef, 'ballista' | 'survivalRules' | 'startingBase' | 'obstacles'>): void {
  const layout = startingBaseLayoutOf(map);
  // Sans camp de depart (carte dessinee sans Depart Survie) : aucune bande G79 (secteur vide).
  if (!layout) {
    setGroundDemoSector(0, 0, 0);
    return;
  }
  const o = layout.origin;
  if (groundDemoMode() === 'village' || groundDemoMode() === 'terre' || groundDemoMode() === 'gamme') {
    // Sol G79 prolonge autour du camp (G82) : bande courte puis fondu irregulier (render/groundDemo.ts G79_EXTENT).
    setGroundDemoVillage(o.x, o.z, (layout.bounds.maxX - layout.bounds.minX) / 2);
    return;
  }
  const trees = map.obstacles.filter((t) => t.kind === 'tree').map((t) => obstacleCenter(t)).filter((c) => Math.hypot(c.x - o.x, c.z - o.z) < 22);
  let best: { x: number; z: number; n: number } | null = null;
  for (const t of trees) {
    const n = trees.filter((u) => Math.hypot(u.x - t.x, u.z - t.z) < 4).length;
    if (!best || n > best.n) best = { x: t.x, z: t.z, n };
  }
  const buildings = layout.buildings.filter((b) => b.buildingId !== 'townhall');
  if (!best || buildings.length === 0) {
    setGroundDemoSector(o.x, o.z, 10);
    return;
  }
  const edge = best;
  const b = buildings.reduce((p, q) => (Math.hypot(q.x - edge.x, q.z - edge.z) < Math.hypot(p.x - edge.x, p.z - edge.z) ? q : p));
  const f = buildingFootprintTiles(b.buildingId);
  const d = Math.hypot(b.x - edge.x, b.z - edge.z);
  setGroundDemoSector((b.x + edge.x) / 2, (b.z + edge.z) / 2, Math.max(9, Math.min(13, d / 2 + Math.max(f.tilesX, f.tilesZ) + 3)));
}

export async function createBoard(map: MapDef, spawnDepth?: number, options: BoardOptions = {}): Promise<Board> {
  const group = new THREE.Group();

  // Terrain PAR CELLULE (2026-08-16, chantier map irreguliere, voir
  // CLAUDE.md) — remplace l'ancien bloc de sol unique. `resolveMapCells`
  // retombe sur un rectangle plein "herbe" pour toute map SANS `cells`
  // explicite (toutes les maps actuelles) : visuellement equivalent a
  // avant, juste rendu en petites dalles instanciees plutot qu'une seule
  // grande boite.
  const cells = resolveMapCells(map);
  // Relief (config/terrainElevation.ts) : sol, grille, zones, debris et
  // decors suivent la hauteur de chaque case.
  const field = resolveMapHeightField(map);
  // Proposition d'essai `?ambiance=` (render/ambiance.ts) : couvert forestier de la carte, lu par le sol
  // (mousse, litiere). Sans ambiance : rien.
  setGroundCanopy(map.obstacles);
  // Surfaces peintes (MapDef.surfaceCells) : purement visuelles.
  const terrain = new ChunkedTerrainView(options.terrainChunk);
  const progress = options.onProgress;
  const surfaces = buildSurfaceIndex(map.surfaceCells);
  // INTEGRATION G84 : chemins du jeu (render/pathMask.ts). Les chemins generes gardent leurs cases dans la carte (minimap,
  // regles de jeu) ; a l'affichage, ces cases sont dessinees en herbe et le sol y peint la terre d'apres leur trace continu.
  let pathMask: PathMask | null = null;
  if (groundLookIsLiving() && ((map.generator && CHEMINS_DU_JEU) || pathMaskExperiment)) {
    const mask = villageMask(map, !CHEMINS_DU_JEU);
    pathMask = new PathMask(mask.shapes, mask.hidden, mask.plaza, mask.bare);
    for (const key of mask.hidden) surfaces.delete(key);
  }
  setActivePathMask(pathMask);
  // Sol G79 officiel autour du camp et sol naturel d'un biome (G83, render/groundDemo.ts), avant la construction du sol.
  setGroundNatural(map);
  if (groundDemoActive()) placeGroundDemo(map);
  // ESSAI (passe « finition 4194 », render/essaiParois.ts) : trace continu des parois du relief d'essai, sauf `parois4194`.
  if (ESSAI_G84) essaiParoisActives(map.generator?.essai?.relief === 'collines' && map.generator.essai.parois !== 'grille' ? cells : null, field);
  if (progress) await terrain.rebuildWithProgress(cells, field, surfaces, (done, total) => progress('terrain', done, total));
  else terrain.rebuild(cells, field, surfaces);
  group.add(terrain.group);

  // Zones de camp : le territoire de la map (config/territory.ts,
  // resolveMapTerritory — meme resolution que la validation du placement),
  // explicite ou, a defaut, les bandes historiques de profondeur
  // `spawnDepth` (2026-08-18, agrandissement progressif de la map : profondeur
  // REELLE pour la run en cours, voir run/mapExpansion.ts) — absent = retombe
  // sur PLACEMENT_ROWS (la constante de depart), pour l'editeur/testBoard, qui
  // n'ont aucun lien avec la progression d'une run reelle.
  const territory = resolveMapTerritory(map, spawnDepth ?? PLACEMENT_ROWS);

  // Grille UNIQUEMENT sur les cases colorees (territoire joueur et ennemi),
  // jamais sur le terrain neutre : memes cases que les zones, limitees aux
  // cellules de terrain existantes (aucun trait au-dessus d'un trou). Le
  // plateau est reconstruit a chaque agrandissement, la grille suit donc le
  // territoire.
  const cellKeys = new Set(cells.map((c) => cellKey(c.x, c.z)));
  const gridLines = buildCellGridLines(
    territory.filter((c) => cellKeys.has(cellKey(c.x, c.z))),
    COLORS.gridLine,
    field,
  );
  group.add(gridLines);

  // Zones de camp colorees (bleu / rouge) RETIREES du plateau de jeu le
  // 2026-11-02 (demande d'Antoine) : groupe vide garde pour les appelants.
  // Le territoire reste une donnee (placement des unites en preparation) et
  // l'editeur garde son propre affichage (createZonesGroup).
  const zones = new THREE.Group();
  group.add(zones);

  // Obstacles : rochers et arbres bloquent la ligne de tir ET les pas en
  // simulation (voir combatSystem, movementSystem) ; leur position vient de
  // la meme MapDef que la simulation recoit (voir World.setMap), pour que le
  // rendu et le gameplay ne divergent jamais. Modeles precharges une seule
  // fois et reutilises (clones) pour chaque obstacle, jamais rechargee
  // individuellement.
  await progress?.('models', 0, 1);
  const environmentAssets = await loadEnvironmentAssets();
  // Modeles a la demande utilises par cette carte (pack KayKit complet).
  await ensureModels(obstacleModelKeys(map.obstacles));
  // ESSAI (passe « finition 4194 », render/essaiNeigeObjets.ts) : neige des objets sur les materiaux partages des
  // arbres et du rocher des gisements, a chaud par un uniforme ; rien sans l'essai.
  if (ESSAI_G84) essaiNeigeObjets(environmentAssets);
  // Chenes de lisiere (2026-12-05, render/oaks.ts) : la foret est composee selon les emplacements des arbres de la carte,
  // avant leur construction (modeles charges avec les decors).
  if (OAKS_ON) composeOaks(map);
  const obstacles = new THREE.Group();
  for (let i = 0; i < map.obstacles.length; i++) {
    const obstacle = map.obstacles[i]!;
    const mesh = buildObstacleMesh(obstacle, environmentAssets);
    const center = obstacleCenter(obstacle);
    // Sol affiche (collines arrondies comprises, render/hillShape.ts).
    placeObstacleMesh(mesh, obstacle, hillHeightAt(field, center.x, center.z));
    obstacles.add(mesh);
    if (progress && (i & 255) === 255) {
      const pause = progress('obstacles', i + 1, map.obstacles.length);
      if (pause) await pause;
    }
  }
  group.add(obstacles);
  await progress?.('decor', 0, 1);
  // Carte de contact du plateau (render/contactMap.ts, rendu officiel 2026-11-07) : empreintes des
  // obstacles, hauteur du sol ; morceau de shader sur les materiaux des obstacles (les decors
  // instancies partagent ces materiaux).
  const contact = new ContactMap(cells, field, map.obstacles);
  // Air clair de l'enceinte du camp de depart (2026-11-28, render/mistClearance.ts) : brume admise, canal A.
  contact.setEnclosure(startingBaseLayoutOf(map)?.walls ?? []);
  applyContactShadingTo(obstacles);
  setActiveContactMap(contact);
  // Champ de l'eau (G83) : eau generee et eau peinte, lu par le shader de l'eau et les berges humides.
  const water = new WaterField(cells, map.surfaceCells, map.rivers);
  setActiveWaterField(water);
  // Carte generee (grande) : decors instancies par modele et par morceau,
  // caches tant que leur case n'est pas exploree (KI-34, KI-35).
  const decor = map.generator ? new InstancedDecor(obstacles, !options.revealAll, options.decorChunk) : null;
  if (decor) group.add(decor.group);

  // Carte generee : pas de debris de planches decoratifs (regle d'origine : on les confondait avec les petits tas de
  // bois a ramasser, retires le 2026-11-23, G69 ; comportement inchange).
  if (!map.generator) scatterDecoration(group, cells, field);

  await progress?.('finish', 0, 1);
  const tufts = currentGroundLook() === 'meadow' ? new GrassTufts(map, cells, field, pathMask) : null;
  if (tufts) group.add(tufts.group);
  // ESSAI G84 (`?essai`, render/essaiGue.ts) : pierres du gue d'essai, objets dans l'eau ; rien sans l'essai.
  if (ESSAI_G84) {
    // Passe « eau » : cascade du site d'essai (render/essaiCascade.ts), si la carte en porte une.
    const cascades = essaiCascades(map, field);
    if (cascades) group.add(cascades);
    // Ecume du pied dessinee par l'eau (bornee a l'eau visible) : render/waterField.ts.
    water.setCascade(cascadePied(map, field));
    // Passe « climat » : traces de pas dans la neige et le sable (render/essaiTraces.ts).
    group.add(essaiTraces(map));
    group.add(essaiPlateau(map, water, decor));
    essaiEauActive(water);
    essaiUniforms.uEssaiSols.value = essaiSolsTexture();
    // Albedo de la terre des chemins : facteur du materiau (ambiance comprise) x moyenne lineaire de terre-battue.png.
    { const d = pathDirtColor(); essaiUniforms.uEssaiDirt.value.set(d[0] * 0.197, d[1] * 0.096, d[2] * 0.036); }
    // SUITE : terre des chemins telle qu'elle est rendue. Mesure (graine 5, pres de l'Auberge : terre du lieu posee sur
    // l'herbe voisine contre terre du chemin, pixels a moins de 10 pixels de la frontiere, zone sans batiment) : la
    // valeur de G84 est un peu trop claire (rapport chemin / terre posee : 0,95 0,87 0,82 en rendu officiel ; 0,89
    // 0,86 0,87 en Sous-bois). Correction par rendu (PROVISOIRE). De nuit, le masque continu des chemins donne la
    // terre exacte au shader : ce repli n'y sert qu'aux materiaux sans masque.
    { const c = ESSAI_TERRE_CORRECTION[ambianceId() ?? 'officiel'] ?? [1, 1, 1]; const u = essaiUniforms.uEssaiDirt.value; essaiUniforms.uEssaiTerre.value.set(u.x * c[0], u.y * c[1], u.z * c[2]); }
    essaiCauseDe(water, new EssaiCause(water, map, cells));
    essaiCauseActive(water, cells);
  }
  // Voile de brume (render/groundMist.ts) : configuration du plateau, lue par tous les materiaux
  // patches ; aucun voile sans touffes (`rich`, editeur) ni en `?groundMist=off`.
  const mistMode = groundMistMode();
  const mist = tufts && mistMode !== 'off' && options.groundMist !== false ? new GroundMist(map, mistMode) : null;
  if (options.groundMist !== false) setActiveGroundMist(mist);
  // Plateau statique (2026-11-18, grand monde) : matrices calculees une fois (meshHelpers.ts). Les
  // morceaux de terrain reconstruits et les souches ajoutees plus tard gardent leur mise a jour.
  freezeStaticTransforms(group);
  // Sol et decors instancies scelles (2026-11-21, KI-88) : plus parcourus par la mise a jour des matrices
  // de chaque image ; le sol se signale lui-meme quand un morceau est reconstruit (terrainChunks.ts), les
  // decors ne bougent jamais (revelation et retrait : matrices d'instance). Souches, gravats et objets
  // ajoutes ensuite sous `group` restent parcourus.
  sealStaticSubtree(terrain.group);
  if (decor) sealStaticSubtree(decor.group);
  await progress?.('finish', 1, 1);

  return { group, gridLines, zones, obstacles, decor, terrain, tufts, mist, contact, water, pathMask };
}

/** Hauteur des zones au-dessus du sol (sous la grille, a 0.012). */
const ZONE_HEIGHT = 0.006;
/** Un materiau par camp, partage et jamais modifie ni libere. */
const zoneMaterials = new Map<TerritoryTeam, THREE.MeshBasicMaterial>();

function zoneMaterial(team: TerritoryTeam): THREE.MeshBasicMaterial {
  let material = zoneMaterials.get(team);
  if (!material) {
    material = new THREE.MeshBasicMaterial({ color: teamColor(team), transparent: true, opacity: 0.16, depthWrite: false });
    zoneMaterials.set(team, material);
  }
  return material;
}

/** Zones de camp, une case d'overlay par case de territoire (`x → x+1`,
 *  `z → z+1`) : trous, formes irregulieres et camps melanges sont rendus
 *  tels quels, une case neutre n'a aucun overlay. Une geometrie par camp
 *  present (deux triangles par case, sur la surface du relief), soit au plus
 *  deux draw calls. Chaque mesh est place au centre de ses cases : l'ordre de
 *  tri des objets transparents (zones, grille) reste celui des anciennes
 *  bandes. Recoit les cases deja resolues (resolveMapTerritory) — aucun
 *  calcul de zone ici. */
export function createZonesGroup(cells: readonly TerritoryCell[], field: TerrainHeightField = FLAT_TERRAIN): THREE.Group {
  const zones = new THREE.Group();
  for (const team of ['player', 'enemy'] as const) {
    const teamCells = cells.filter((c) => c.team === team);
    if (teamCells.length > 0) zones.add(buildZoneLayer(teamCells, zoneMaterial(team), field));
  }
  return zones;
}

function buildZoneLayer(cells: TerritoryCell[], material: THREE.MeshBasicMaterial, field: TerrainHeightField): THREE.Mesh {
  let cx = 0;
  let cz = 0;
  for (const c of cells) {
    cx += c.x + TILE / 2;
    cz += c.z + TILE / 2;
  }
  cx /= cells.length;
  cz /= cells.length;

  // Relief : chaque case epouse sa surface (memes triangles que le sol,
  // pente de coin comprise). Geometrie reconstruite avec le plateau.
  const positions: number[] = [];
  for (const c of cells) appendCellSurfaceTriangles(field, c.x, c.z, 0, positions, cx, cz);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(cx, ZONE_HEIGHT, cz);
  return mesh;
}

/** Densites calibrees sur le tout premier plateau (14x18) : le nombre
 *  d'elements suit desormais la surface, pour que le decor ne s'eclaircisse
 *  pas quand le plateau grandit. */
const REFERENCE_AREA = 14 * 18;
/** Divisee par 3 par rapport a l'ancienne densite de "plaques de terre"
 *  (7 / REFERENCE_AREA) : la silhouette en planches de bois (voir
 *  createWoodDebris) est plus marquante a l'oeil qu'un simple aplat brun,
 *  il en faut donc nettement moins pour ne pas surcharger le plateau —
 *  demande explicite d'Antoine. */
const WOOD_DEBRIS_DENSITY = 7 / REFERENCE_AREA / 3;

/**
 * Debris de bois : seul decor generique restant genere par le code (les
 * arbres/rochers/props, eux, sont des obstacles de la carte venant de vrais
 * modeles, voir render/obstacleFactory.ts) — jamais dans MapDef.obstacles,
 * donc jamais de collision avec les unites.
 *
 * Touffes d'herbe/buissons/cailloux en boites RETIRES ENTIEREMENT le
 * 2026-08-14 (demande explicite d'Antoine : "au tout debut du developpement
 * du jeu tu as mis des petits cubes verts pour faire des buissons et des
 * petits traits pour simuler de l'herbe, il faudrait les retirer... egalement
 * les petits cubes de pierre gris") — createGrassTuft/createBush/createPebble
 * et leurs constantes de densite (GRASS_DENSITY/BUSH_DENSITY/PEBBLE_DENSITY)
 * supprimes, pas juste desactives. La texture d'herbe peinte SUR le sol
 * (createGrassTexture, voir textures.ts — desormais une vraie image PNG,
 * plus un canvas procedural, voir CLAUDE.md 2026-08-14) est un mecanisme
 * totalement DIFFERENT (une texture appliquee au sol, pas des objets 3D
 * scatter) — non concernee par cette demande, laissee telle quelle. Les touffes
 * de render/grassTufts.ts (2026-11-06, demande d'Antoine) sont une autre chose :
 * quelques triangles instancies, jamais des cubes, jamais sur les obstacles.
 */
/** Marge (cases) autour d'un debris : ses planches ne depassent jamais de
 *  leur case vers une case absente. */
const WOOD_DEBRIS_MARGIN = 0.6;

/** Seme les debris UNIQUEMENT sur le terrain existant : un point est garde
 *  si les cases sous lui et a WOOD_DEBRIS_MARGIN autour existent. Avant, le
 *  tirage couvrait tout le rectangle `largeur x hauteur` (symetrique,
 *  decale d'une demi-case sur une largeur impaire) sans regarder les cases :
 *  sur une arene a trous, des planches flottaient au-dessus du vide. Nombre
 *  proportionnel aux cases reelles ; quelques essais par debris au plus. */
function scatterDecoration(group: THREE.Group, cells: TerrainCellDef[], field: TerrainHeightField): void {
  if (cells.length === 0) return;
  const present = new Set(cells.map((c) => cellKey(c.x, c.z)));
  const bounds = computeMapCellBounds(cells);
  const onTerrain = (x: number, z: number): boolean =>
    [-WOOD_DEBRIS_MARGIN, WOOD_DEBRIS_MARGIN].every((dx) =>
      [-WOOD_DEBRIS_MARGIN, WOOD_DEBRIS_MARGIN].every((dz) => present.has(cellKey(Math.floor(x + dx), Math.floor(z + dz)))),
    );

  const woodDebrisCount = Math.round(cells.length * TILE * TILE * WOOD_DEBRIS_DENSITY);
  for (let i = 0; i < woodDebrisCount; i++) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const x = bounds.minX + WOOD_DEBRIS_MARGIN + Math.random() * (bounds.maxX - bounds.minX - 2 * WOOD_DEBRIS_MARGIN);
      const z = bounds.minZ + WOOD_DEBRIS_MARGIN + Math.random() * (bounds.maxZ - bounds.minZ - 2 * WOOD_DEBRIS_MARGIN);
      if (!onTerrain(x, z)) continue;
      // Relief : jamais sur une pente ni a cheval sur deux niveaux.
      const level = field.flatLevelOver(x - WOOD_DEBRIS_MARGIN, x + WOOD_DEBRIS_MARGIN, z - WOOD_DEBRIS_MARGIN, z + WOOD_DEBRIS_MARGIN);
      if (level === null) continue;
      const debris = createWoodDebris(x, z);
      debris.position.y = field.heightAt(x, z);
      group.add(debris);
      break;
    }
  }
}

/** Debris de planches de bois tombees au sol : 2 ou 3 planches paralleles,
 *  longueur et teinte legerement variees pour un aspect abandonne plutot
 *  qu'une plaque uniforme, l'ensemble tourne d'un angle aleatoire comme s'il
 *  etait tombe la. Remplace l'ancienne plaque de terre plate a la demande
 *  d'Antoine — la silhouette doit se lire comme du bois, pas comme un aplat
 *  de terre. */
function createWoodDebris(x: number, z: number): THREE.Group {
  const debris = new THREE.Group();
  const plankCount = 2 + Math.floor(Math.random() * 2);
  const plankWidth = 0.11 + Math.random() * 0.04;
  const gap = 0.03;

  for (let i = 0; i < plankCount; i++) {
    const length = 0.5 + Math.random() * 0.4;
    const color = Math.random() < 0.5 ? COLORS.wood : COLORS.bark;
    const offset = (i - (plankCount - 1) / 2) * (plankWidth + gap);
    const plank = box(length, 0.03, plankWidth, color, (Math.random() - 0.5) * 0.08, 0.016, offset);
    plank.rotation.y = (Math.random() - 0.5) * 0.2;
    plank.receiveShadow = true;
    debris.add(plank);
  }

  debris.position.set(x, 0, z);
  debris.rotation.y = Math.random() * Math.PI;
  return debris;
}
