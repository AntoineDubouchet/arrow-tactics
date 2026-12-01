import { BALLISTA_TOWER_FOOTPRINT, BOARD_H, BOARD_W, PLACEMENT_ROWS, PLAYER_ARROW_CORNER_INSET, TILE, type ObstacleDef } from './constants';
import { startingBaseLayoutOf } from './startingBase';
import type { SurfaceCellDef } from './groundSurfaces';
import type { ResourcePileDef } from './resourceNodes';
import type { TerrainElevationCellDef } from './terrainElevation';
import type { TerrainBumpsDef } from './terrainBumps';
import type { CascadeSite } from './maps/essaiCascade';
import type { TerritoryCell } from './territory';
import type { EssaiMonde } from './essaiMonde';
import type { BuildingPlans } from './buildingPlans';

/**
 * Representation data-driven d'une map : ce qu'un futur editeur produira, ce
 * que le jeu charge pour construire le plateau et peupler la bataille.
 * Etape 1 du chantier editeur (voir echange avec Antoine, 2026-08-08) :
 * prouver que le jeu tourne a l'identique via cette structure, AVANT de
 * construire la moindre interface d'edition.
 *
 * Volontairement calque sur les interfaces qui existaient deja
 * (ObstacleDef, les formations {unitId,x,z}) plutot que d'inventer un
 * nouveau format : ca minimise le code de conversion entre "ancien" et
 * "nouveau" systeme.
 */

export interface MapUnitPlacement {
  unitId: string;
  x: number;
  z: number;
  /** Niveau d'unite explicite (data/unitLevels.ts), prioritaire sur toute
   *  regle. OPTIONNEL : absent = niveau 1 (toute carte anterieure). */
  level?: number;
}

/** Batiment GAMEPLAY de scenario (onglet « Bâtiments » de l'editeur) : un
 *  vrai batiment de data/buildings.ts, instancie par « Tester le scénario »
 *  avec ses PV, sa collision et sa fonction, au niveau 1. Distinct des
 *  decors (`obstacles`, y compris les batiments purement visuels) et de la
 *  Baliste (`ballista`). (x, z) = centre de l'emprise, meme convention que
 *  OwnedBuilding. Le Mode survie ne lit pas ce champ. */
export interface MapBuildingPlacement {
  buildingId: string;
  team: 'player' | 'enemy';
  x: number;
  z: number;
  /** Rotation visuelle (radians). Absente = 0 ; jamais ecrite pour 0
   *  (cartes existantes inchangees). */
  rotationY?: number;
}

/** Ligne de mur V2 (2026-11-02, data/walls.ts, core/wallLine.ts) : enregistree
 *  de facon GEOMETRIQUE (A, B, famille), jamais case par case ; la
 *  segmentation interne est reconstruite au chargement (segmentWallLine).
 *  `gates` : rangs (depuis A) des segments qui sont des portes. `team` :
 *  absent = joueur. */
export interface WallLineDef {
  type: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  team?: 'player' | 'enemy';
  gates?: number[];
  /** Portes posees OUVERTES (2026-11-04 : enceinte du camp de depart,
   *  config/startingBase.ts). Absent = fermees. */
  openGates?: boolean;
}

/** Batiments du Wall V1 (muraille case par case, porte, demi-segment,
 *  virages), supprime le 2026-11-02 : jamais convertis. */
const LEGACY_WALL_BUILDING_IDS: ReadonlySet<string> = new Set(['wall', 'wall_gate', 'wall_half', 'wall_corner_outside', 'wall_corner_inside']);

/** Batiments gameplay retires du jeu : la Mine (production d'or passive), retiree le 2026-11-30 a la demande
 *  d'Antoine. Une carte qui en pose la perd au chargement (dropLegacyWalls). */
const REMOVED_BUILDING_IDS: ReadonlySet<string> = new Set(['mine']);

/** Retire d'une liste de batiments de carte les murs du Wall V1 (rupture
 *  propre, pas de conversion vers la V2) et les batiments retires du jeu
 *  (REMOVED_BUILDING_IDS : Mine) ; journal de migration explicite s'il y en
 *  avait. La carte se charge normalement. */
export function dropLegacyWalls<T extends { buildingId: string }>(buildings: readonly T[]): T[] {
  const kept = buildings.filter((b) => !LEGACY_WALL_BUILDING_IDS.has(b.buildingId));
  if (kept.length < buildings.length) console.info(`[map] anciens murs ignorés : système de muraille V1 supprimé (${buildings.length - kept.length} pièce(s))`);
  // Batiments retires du jeu (Mine, 2026-11-30) : ignores de la meme facon, journal explicite.
  const current = kept.filter((b) => !REMOVED_BUILDING_IDS.has(b.buildingId));
  if (current.length < kept.length) console.info(`[map] bâtiments retirés du jeu ignorés : Mine (${kept.length - current.length})`);
  return current;
}

/** Types de terrain disponibles pour une cellule — herbe/terre pour
 *  l'instant (2026-08-16, chantier map irreguliere), extensible plus tard
 *  (peinture de terrain, voir CLAUDE.md etape 5 du chantier editeur). */
export type TerrainType = 'grass' | 'dirt';

/** Cellule de terrain, en coordonnees STABLES (memes conventions que
 *  ObstacleDef.cornerX/cornerZ : entier signe, coin bas-gauche de la case
 *  d'1x1, PAS un index de tableau 0..N) — voir resolveMapCells. */
export interface TerrainCellDef {
  x: number;
  z: number;
  terrain: TerrainType;
}

export interface MapDef {
  name: string;
  /** Permet de faire evoluer le format plus tard sans casser une map deja
   *  sauvegardee — un futur MapLoader pourra migrer une version 1 vers 2. */
  version: number;
  /** Taille NOMINALE — sert de reference pour la formation de placement/le
   *  coin de la baliste (voir computePlayerArrowOrigin ; la Mine est
   *  desormais un batiment ACHETABLE place librement par le joueur, plus une
   *  position fixe calculee depuis la map, voir main.ts requestPlaceBuilding)
   *  et, si `cells` est absent, pour synthetiser le
   *  rectangle plein de cellules "herbe" (voir resolveMapCells) reproduisant
   *  exactement le comportement d'AVANT le chantier map irreguliere. Une
   *  fois `cells` present, la VRAIE emprise jouable/rendue est celle des
   *  cellules elles-memes (potentiellement plus grande/irreguliere) — voir
   *  computeMapCellBounds. */
  width: number;
  height: number;
  /** Cellules de terrain REELLEMENT presentes (2026-08-16, chantier map
   *  irreguliere, voir CLAUDE.md) — SPARSE : une coordonnee (x, z) qui n'y
   *  figure pas represente le VIDE (aucun mesh, aucune navigation, aucun
   *  placement possible), pas une case "par defaut". ABSENT sur toute map
   *  sauvegardee avant cette date — `resolveMapCells` synthetise alors,
   *  SANS AUCUNE migration manuelle, un rectangle plein `width x height` de
   *  'grass' identique au comportement d'origine (sol uniforme). */
  cells?: TerrainCellDef[];
  obstacles: ObstacleDef[];
  /** Formation SUGGEREE pour la phase de placement : le joueur peut la
   *  deplacer avant de valider (voir main.ts, startPlacement/placementSlots) —
   *  contrairement a enemyUnits, qui est la position REELLE de depart. */
  playerUnits: MapUnitPlacement[];
  enemyUnits: MapUnitPlacement[];
  /** Depart Survie : centre du camp de depart (Hotel de ville depuis G50), et
   *  centre de la Baliste sans camp de depart (voir resolveBallistaOrigin), en
   *  coordonnees monde (meme convention que computePlayerArrowOrigin et que l'origine
   *  de computeBallistaObstacle),
   *  pose dans l'editeur de maps. OPTIONNEL : absent sur toute map anterieure
   *  et tant que la Baliste n'a pas ete deplacee dans l'editeur — repli
   *  computePlayerArrowOrigin(map), voir resolveBallistaOrigin. Sert a
   *  l'editeur et a "Tester le scenario" ; une vraie run garde son placement
   *  obligatoire de la tour (RunState.ballistaPosition). */
  ballista?: { x: number; z: number };
  /** Territoire EXPLICITE de la map (voir config/territory.ts) : cases
   *  appartenant a un camp, meme convention que `cells` ; une case absente
   *  est neutre. OPTIONNEL : absent sur toute map anterieure — repli sur les
   *  bandes historiques, voir resolveMapTerritory. Present mais vide (`[]`) =
   *  territoire explicitement vide, jamais remplace par le repli. */
  territory?: TerritoryCell[];
  /** Batiments gameplay de scenario (voir MapBuildingPlacement). OPTIONNEL :
   *  absent = aucun batiment de scenario (toute map anterieure). */
  buildings?: MapBuildingPlacement[];
  /** Murs V2 (voir WallLineDef), poses en Survie comme dans « Tester le
   *  scénario ». OPTIONNEL : absent = aucun mur. */
  walls?: WallLineDef[];
  /** Relief 2.5D (2026-10-28, voir config/terrainElevation.ts) : altitude ou
   *  pente des cases qui ne sont pas plates au niveau 0, meme convention de
   *  coordonnees que `cells`. OPTIONNEL et SPARSE : absent sur toute map
   *  anterieure, qui reste entierement plate au niveau 0. */
  elevationCells?: TerrainElevationCellDef[];
  /** ESSAI (recherche, config/terrainBumps.ts) : collines lisses, hauteur continue ajoutee au relief de la grille.
   *  OPTIONNEL : absent = aucune. Non repris par l'editeur de maps. */
  elevationBumps?: TerrainBumpsDef;
  /** Hauteurs LOGIQUES de cases (pinceaux Surelever /
   *  Abaisser de l'editeur, voir config/terrainElevation.ts ReliefLogic) :
   *  seulement les cases dont la hauteur logique differe de celle que
   *  l'on deduit du relief (deriveReliefLogic) — par exemple sous les
   *  anneaux de transition d'un creux ou d'un sommet niveau 2. Sert a garder la
   *  sculpture reversible apres un rechargement ; ignore par le jeu.
   *  OPTIONNEL : absent = tout se deduit du relief. */
  reliefLogic?: { x: number; z: number; level: number }[];
  /** Surfaces PEINTES (outil Surface de l'editeur, 2026-10-29, voir
   *  config/groundSurfaces.ts) : texture du dessus des cases peintes,
   *  identifiant stable. Purement visuel, jamais lu par la simulation.
   *  OPTIONNEL et SPARSE : une case absente garde la surface par defaut
   *  (herbe ou terre d'origine selon `terrain`, ou la palette `?sol=`) ;
   *  absent sur toute map anterieure, rendue a l'identique. */
  surfaceCells?: SurfaceCellDef[];
  /** OBSOLETE (2026-11-23, G69) : petits tas de bois et de pierre au sol (2026-11-01). Les tas ramassables de la
   *  carte sont retires du jeu : ce champ n'est plus ecrit (generateur, editeur) ni lu (World.setMap, plateau,
   *  editeur). Il reste declare pour qu'une ancienne carte qui en contient se charge telle quelle, ses tas ignores. */
  resourcePiles?: ResourcePileDef[];
  /** Camps neutres (2026-11-02, carte generee) : voir MapCampDef.
   *  OPTIONNEL : absent sur les cartes dessinees. */
  camps?: MapCampDef[];
  /** Objets neutres destructibles (2026-11-02 : barils ; type = BUILDINGS),
   *  poses sur la case de (x, z). OPTIONNEL : futurs camps, ruines,
   *  batiments, editeur. */
  destructibles?: { kind: string; x: number; z: number }[];
  /** Camp de depart (2026-11-04, config/startingBase.ts) : preset
   *  (STARTING_BASE_PRESETS, `none` = aucun) et rotation (quarts de tour)
   *  du petit camp joueur preconstruit autour du Depart Survie (`ballista`).
   *  Seule cette donnee est ecrite : batiments, enceinte, porte et unites de
   *  depart en sont DERIVES. OPTIONNEL : absent sur une carte de Survie =
   *  preset par defaut, rotation 0. `plans` (2026-11-28, G85, batiments
   *  d'atelier) : plans au sol des batiments a cour (config/buildingPlans.ts,
   *  forum de l'Hotel de ville), par batiment du jeu, tires des modeles au
   *  lancement : chemins du village, emprise reelle, murs, depot et sortie des
   *  recrues. Absent : batiments ordinaires. */
  startingBase?: { preset: string; rotation?: number; plans?: BuildingPlans };
  /** Carte produite par un generateur (config/maps/proceduralSurvival.ts) :
   *  sa graine. Origine seulement : les regles de jeu se lisent dans
   *  `survivalRules`, jamais ici. */
  /** `area` : multiplicateur de surface du monde (2026-11-18, `?worldArea`), absent a la taille de
   *  reference. */
  /** `wood`, `stone`, `gold` : paliers de richesse du monde (2026-11-18, G56 ; 1 a 5,
   *  config/maps/proceduralSurvival.ts RICHNESS_LABELS), absents au palier moyen (3) : une carte
   *  d'avant ces reglages se lit donc comme « Moyenne » partout. */
  /** `biome` (2026-11-24, G83, data/biomes.ts) : biome du monde genere (identifiant resolu), absent pour
   *  l'environnement de reference G79 ; `biomeAuto` : choisi par la graine (mode Automatique). Lu par le rendu
   *  (sol naturel, touffes) et la minimap ; la simulation ne le lit jamais. */
  generator?: { kind: 'survival-procedural'; seed: number; area?: number; wood?: number; stone?: number; gold?: number; biome?: string; biomeAuto?: true; essai?: EssaiMonde };
  /** COURS D'EAU generes (2026-11-24, G83, config/maps/proceduralWater.ts) : trace de chaque riviere (points x, z
   *  monde de l'amont vers l'aval, demi-largeurs en cases), pour le RENDU du courant seulement (render/waterField.ts) ;
   *  les cases d'eau restent celles de `surfaceCells`. OPTIONNEL : absent = eau calme partout. */
  rivers?: { pts: number[]; w: number[] }[];
  /** ESSAI (recherche, config/maps/essaiCascade.ts) : cascades, pour le rendu seulement (render/essaiCascade.ts).
   *  OPTIONNEL : absent = aucune. */
  waterfalls?: CascadeSite[];
  /** Regles de la Survie Hero RTS (2026-11-02) : formation autour de la
   *  Baliste, vagues sur l'anneau marchant vers elle, brouillard de guerre,
   *  pas d'agrandissement E4. Independant de l'origine de la carte : posees
   *  par le generateur aujourd'hui, par une carte dessinee demain (voir
   *  usesHeroRtsRules). OPTIONNEL : absent = regles de l'arene historique. */
  survivalRules?: 'hero-rts';
}

/** Vrai si la carte se joue avec les regles de la Survie Hero RTS, qu'elle
 *  soit dessinee a la main ou generee (MapDef.survivalRules). */
export function usesHeroRtsRules(map: Pick<MapDef, 'survivalRules'>): boolean {
  return map.survivalRules === 'hero-rts';
}

/** Rayon degage (cases) d'un camp neutre : ni arbre, ni eau, ni relief ;
 *  commun au generateur, a l'editeur et au decor derive (data/campLayout.ts). */
export const CAMP_CLEAR_RADIUS = 3.5;

/** Camp neutre d'une carte (2026-11-02 ; objet SEMANTIQUE depuis le
 *  2026-11-03) : UN seul objet logique, pose par le generateur
 *  (config/maps/proceduralSurvival.ts) ou a la main dans l'editeur. Le type
 *  (`kind`, data/camps.ts) dit qui le garde et ce qu'il rapporte ; coffre,
 *  postes de garde, feu, tente, bannieres, caisses et barils sont DERIVES de
 *  (kind, x, z, facing) par data/campLayout.ts (campLayoutOf), jamais ecrits
 *  dans `obstacles` ni `destructibles` (expandMapCamps les y ajoute pour le
 *  jeu). Un fichier plus ancien (chest, guardPosts, radius, decor dans
 *  obstacles) est converti au chargement (editor/mapSerializer.ts). */
export interface MapCampDef {
  kind: string;
  /** Centre (monde) : le feu de camp. */
  x: number;
  z: number;
  /** Niveau d'unite des gardes (data/unitLevels.ts) : ecrit par la carte
   *  dessinee (fiche de l'editeur) ou par le generateur, meme format.
   *  OPTIONNEL : absent = niveau 1. Une carte dessinee impose sa valeur. */
  level?: number;
  /** Orientation du dos du camp (radians, atan2(z, x)). OPTIONNEL : absent =
   *  a l'oppose de l'origine (convention du generateur, Baliste au centre). */
  facing?: number;
  /** Niveau propre a certains gardes (index = poste, futur chef / boss),
   *  prioritaire sur `level`. OPTIONNEL, sans interface pour l'instant. */
  guardOverrides?: { level?: number }[];
}

/** Cle stable d'une cellule — sert de cle de Map/Set (lookup O(1) "cette
 *  case existe-t-elle ?"), reutilisee par EditorState et World.setMap. */
export function cellKey(x: number, z: number): string {
  return `${x},${z}`;
}

/**
 * Cellules REELLES d'une map, TOUJOURS resolues (jamais `undefined`) —
 * synthetise un rectangle plein de 'grass' pour toute map SANS `cells`
 * explicite (retro-compatibilite totale, voir MapDef.cells). Coordonnees
 * dans la MEME convention "entier signe centre sur l'origine" que
 * `ObstacleDef.cornerX/cornerZ` (ex. x dans [-9, 8] pour un plateau de
 * largeur 18) — jamais un index de tableau 0..N.
 */
export function resolveMapCells(map: Pick<MapDef, 'width' | 'height' | 'cells'>): TerrainCellDef[] {
  if (map.cells) return map.cells;
  const halfW = Math.floor(map.width / 2);
  const halfH = Math.floor(map.height / 2);
  const cells: TerrainCellDef[] = [];
  for (let iz = 0; iz < map.height; iz++) {
    for (let ix = 0; ix < map.width; ix++) {
      cells.push({ x: ix - halfW, z: iz - halfH, terrain: 'grass' });
    }
  }
  return cells;
}

/** Table de recherche O(1) "existe-t-il une cellule a (x, z) ?" — clee par
 *  cellKey. Construite UNE FOIS par appelant (World.setMap, EditorState),
 *  jamais reconstruite par frame. */
export function buildCellIndex(cells: TerrainCellDef[]): Map<string, TerrainCellDef> {
  const index = new Map<string, TerrainCellDef>();
  for (const c of cells) index.set(cellKey(c.x, c.z), c);
  return index;
}

export interface MapBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Emprise (monde) de l'ensemble des cellules — pour un rectangle plein
 *  (toute map anterieure au chantier map irreguliere), reproduit EXACTEMENT
 *  l'ancien `[-halfW, halfW] x [-halfH, halfH]` derive de width/height. Une
 *  cellule occupe `[x, x+1) x [z, z+1)`, d'ou le `+1` sur les bornes max —
 *  jamais juste le point (x, z) lui-meme. */
export function computeMapCellBounds(cells: TerrainCellDef[]): MapBounds {
  if (cells.length === 0) return { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const c of cells) {
    minX = Math.min(minX, c.x);
    maxX = Math.max(maxX, c.x + 1);
    minZ = Math.min(minZ, c.z);
    maxZ = Math.max(maxZ, c.z + 1);
  }
  return { minX, maxX, minZ, maxZ };
}

/**
 * Decor de la carte de campagne "vague1-20" (2026-08-10, fournie par Antoine
 * depuis l'editeur de maps — voir CLAUDE.md, chantier map de campagne) :
 * remplace l'ancien decor OBSTACLES minimal (config/constants.ts, garde tel
 * quel mais plus lu ici) comme decor du jeu REEL, valable jusqu'a la vague
 * 20 — au-dela, une carte differente est prevue pour le mode survie (pas
 * encore fournie/construit, voir CLAUDE.md).
 */
const CAMPAIGN_OBSTACLES: ObstacleDef[] = [
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineDefaultA', cornerX: -4, cornerZ: -1 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineGroundB', cornerX: -5, cornerZ: 0 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineGroundA', cornerX: -5, cornerZ: -1 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineRoundA', cornerX: -4, cornerZ: 1 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineSmallA', cornerX: -4, cornerZ: 0 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineRoundE', cornerX: 5, cornerZ: -5 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineRoundF', cornerX: 1, cornerZ: -1 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineSmallA', cornerX: -3, cornerZ: -6 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineRoundF', cornerX: -7, cornerZ: -5 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineSmallB', cornerX: -9, cornerZ: 5 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineSmallC', cornerX: 8, cornerZ: 5 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineRoundF', cornerX: 8, cornerZ: -3 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineRoundD', cornerX: 2, cornerZ: 3 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineRoundE', cornerX: 3, cornerZ: 3 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'mushroom_tanTall', scale: 0.14, cornerX: -7, cornerZ: 4 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'mushroom_tanTall', scale: 0.14, cornerX: -9, cornerZ: -2 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'mushroom_tan', scale: 0.22, cornerX: -5, cornerZ: -11 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'mushroom_tanGroup', scale: 0.27, cornerX: 4, cornerZ: -12 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'mushroom_tanGroup', scale: 0.27, cornerX: -1, cornerZ: 6 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushLarge', scale: 0.37, cornerX: -2, cornerZ: 2 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushLarge', scale: 0.37, cornerX: -4, cornerZ: 8 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushLarge', scale: 0.37, cornerX: 1, cornerZ: -3 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'mushroom_tanTall', scale: 0.14, cornerX: -9, cornerZ: -2 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatShort', scale: 0.28, cornerX: 2, cornerZ: -9 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatTall', scale: 0.27, cornerX: -5, cornerZ: -9 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatShort', scale: 0.28, cornerX: 5, cornerZ: 8 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatTall', scale: 0.27, cornerX: 2, cornerZ: 8 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatShort', scale: 0.28, cornerX: -3, cornerZ: 9 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatShort', scale: 0.28, cornerX: -8, cornerZ: 11 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatTall', scale: 0.27, cornerX: -7, cornerZ: 6 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushSmall', scale: 0.38, cornerX: -7, cornerZ: -1 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'log_stackLarge', scale: 0.71, cornerX: 4, cornerZ: -3 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'log', scale: 0.71, cornerX: 7, cornerZ: 5 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'log_large', scale: 1, cornerX: -3, cornerZ: -5, rotationY: Math.PI },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'sign', scale: 0.3, cornerX: -5, cornerZ: 1 },
  { kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: -4, cornerZ: 2 },
  { kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: 2, cornerZ: -6 },
  { kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: -9, cornerZ: -1 },
  { kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: 7, cornerZ: 1 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_fat', cornerX: -9, cornerZ: 12 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_tall', cornerX: -9, cornerZ: -13 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineGroundB', cornerX: 8, cornerZ: -13 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineRoundA', cornerX: 1, cornerZ: -13 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: -1, cornerZ: 5 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: -3, cornerZ: -1 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: -5, cornerZ: -5 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: -3, cornerZ: -8 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: -8, cornerZ: -10 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: -5, cornerZ: -11 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: -1, cornerZ: -11 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: 3, cornerZ: -11 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushLargeTriangle', scale: 0.47, cornerX: 6, cornerZ: -8 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatShort', scale: 0.28, cornerX: 0, cornerZ: 4 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatShort', scale: 0.28, cornerX: -6, cornerZ: 2 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatShort', scale: 0.28, cornerX: -6, cornerZ: 9 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatShort', scale: 0.28, cornerX: 3, cornerZ: 10 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatShort', scale: 0.28, cornerX: 4, cornerZ: -1 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatShort', scale: 0.28, cornerX: -1, cornerZ: -8 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatShort', scale: 0.28, cornerX: 7, cornerZ: -10 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_flatTall', scale: 0.27, cornerX: 6, cornerZ: -12 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'flower_purpleA', scale: 0.18, cornerX: 0, cornerZ: 11 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'flower_purpleB', scale: 0.24, cornerX: -4, cornerZ: 4 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'flower_purpleC', scale: 0.18, cornerX: 4, cornerZ: 0 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'flower_purpleB', scale: 0.24, cornerX: -6, cornerZ: -7 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'flower_purpleA', scale: 0.18, cornerX: 0, cornerZ: -10 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'flower_purpleA', scale: 0.18, cornerX: -4, cornerZ: -11 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'flower_purpleA', scale: 0.18, cornerX: 5, cornerZ: -10 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'flower_purpleA', scale: 0.18, cornerX: 6, cornerZ: -2 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'flower_yellowA', scale: 0.18, cornerX: -5, cornerZ: 4 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'stump_round', scale: 0.37, cornerX: 3, cornerZ: 4 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'stump_round', scale: 0.37, cornerX: 6, cornerZ: -6 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'stump_squareDetailedWide', scale: 0.64, cornerX: -7, cornerZ: 2 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'pot_small', scale: 0.32, cornerX: 3, cornerZ: -5 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'campfire_bricks', scale: 0.47, cornerX: -3, cornerZ: -4 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'log_large', scale: 1, cornerX: -4, cornerZ: -4, rotationY: Math.PI / 2 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'campfire_planks', scale: 0.35, cornerX: -3, cornerZ: -4 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'campfire_bricks', scale: 0.47, cornerX: -3, cornerZ: -4 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'campfire_logs', scale: 0.29, cornerX: -3, cornerZ: -4 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineTallC_detailed', cornerX: 2, cornerZ: 4 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineTallC_detailed', cornerX: 1, cornerZ: -2 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineTallC_detailed', cornerX: 5, cornerZ: -4 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineTallC_detailed', cornerX: -9, cornerZ: -12 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineTallC_detailed', cornerX: 8, cornerZ: -2 },
  { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel: 'tree_pineTallD', cornerX: -9, cornerZ: -3 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'stump_roundDetailed', scale: 0.37, cornerX: -6, cornerZ: 10 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'stump_square', scale: 0.36, cornerX: 8, cornerZ: -8 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: -2, cornerZ: 7 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: -5, cornerZ: 6 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: -7, cornerZ: -10 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: -3, cornerZ: -11 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: 2, cornerZ: -9 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: -1, cornerZ: 6 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: 6, cornerZ: 7 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: 5, cornerZ: 2 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bush', scale: 0.4, cornerX: 8, cornerZ: -1 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushDetailed', scale: 0.6, cornerX: -8, cornerZ: -6 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushDetailed', scale: 0.6, cornerX: -9, cornerZ: -4 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushDetailed', scale: 0.6, cornerX: -1, cornerZ: -7 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushDetailed', scale: 0.6, cornerX: -7, cornerZ: -9 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushDetailed', scale: 0.6, cornerX: 1, cornerZ: -10 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushDetailed', scale: 0.6, cornerX: 7, cornerZ: 12 },
  { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'plant_bushDetailed', scale: 0.6, cornerX: -2, cornerZ: 12 },
];

/**
 * Formations joueur/ennemi : la map fournie par Antoine ne definissait que
 * le decor (playerUnits/enemyUnits vides a l'export) — on reprend donc les
 * MEMES formules que l'ancien decor par defaut (basees sur BOARD_H/
 * PLACEMENT_ROWS, valables sans changement ici puisque la largeur/hauteur
 * de cette carte est identique, 18x26). Rappel : ces deux tableaux ne
 * pilotent plus le jeu REEL (qui calcule sa propre formation/composition,
 * voir main.ts) — seulement l'editeur et « Tester le scenario », si cette
 * carte y est chargee.
 */
function buildDefaultMap(): MapDef {
  const halfH = (BOARD_H * TILE) / 2;

  const playerFrontZ = halfH - PLACEMENT_ROWS * TILE + 0.5;
  const playerBackZ = playerFrontZ + TILE;
  const enemyFrontZ = -halfH + PLACEMENT_ROWS * TILE - 0.5;

  return {
    name: 'vague1-20',
    version: 1,
    width: BOARD_W,
    height: BOARD_H,
    obstacles: CAMPAIGN_OBSTACLES,
    playerUnits: [
      { unitId: 'fantassin', x: -2.5, z: playerFrontZ },
      { unitId: 'fantassin', x: -1.5, z: playerFrontZ },
      { unitId: 'fantassin', x: -0.5, z: playerFrontZ },
      { unitId: 'fantassin', x: 0.5, z: playerFrontZ },
      { unitId: 'archer', x: -1.5, z: playerBackZ },
      { unitId: 'archer', x: 0.5, z: playerBackZ },
    ],
    // Un seul fantassin, comme le joueur (demande d'Antoine, 2026-08-10) —
    // remplace l'ancienne composition fixe "3 fantassins + 1 archer".
    // ATTENTION : cette valeur ne pilote plus la vague 1 du jeu REEL, qui
    // calcule desormais sa composition dynamiquement depuis le numero de
    // vague (voir main.ts, computeEnemyWavePlacements + run/runState.ts,
    // computeEnemyWaveComposition — 1 fantassin en vague 1, +1 par vague
    // jusqu'a 3, puis +1 archer par vague a partir de la vague 4). Reste
    // utilisee par setupTestBattle() (raccourci de dev) et par l'editeur de
    // maps (carte de depart, "Tester le scenario") : gardee coherente avec
    // la vague 1 reelle par simplicite, pas parce qu'un lien de code existe
    // entre les deux.
    enemyUnits: [{ unitId: 'fantassin', x: 0, z: enemyFrontZ }],
  };
}

/** Carte historique « vague1-20 » (18 × 26) : ne sert plus que de reference
 * de taille a « Nouvelle carte » (et de valeur par defaut d'EditorState).
 * Le Mode survie part de SURVIVAL_BASE_MAP et l'editeur s'ouvre sur
 * SURVIVAL_ARENA_MAP (config/maps/survivalArena.ts). */
export const DEFAULT_MAP: MapDef = buildDefaultMap();

/**
 * Coin (+X, +Z) du plateau, a PLAYER_ARROW_CORNER_INSET cases du bord —
 * calculee depuis la taille REELLE de la map plutot que codee en dur, pour
 * que la baliste du joueur reste dans le coin quelle que soit la taille du
 * plateau charge (demande d'Antoine, 2026-08-08 : "elle doit se replacer
 * lors de l'agrandissement de la carte"). Pour le plateau par defaut
 * (18×26), reproduit exactement l'ancienne coordonnee fixe (8, 12).
 */
export function computePlayerArrowOrigin(map: Pick<MapDef, 'width' | 'height'>): { x: number; z: number } {
  const halfW = (map.width * TILE) / 2;
  const halfH = (map.height * TILE) / 2;
  return { x: halfW - PLAYER_ARROW_CORNER_INSET, z: halfH - PLAYER_ARROW_CORNER_INSET };
}

/** Position de la Baliste d'une map : avec un camp de depart (2026-11-06, G50), sa
 *  place dans le noyau, a cote de l'Hotel de ville ; sans camp, le Depart pose dans
 *  l'editeur (MapDef.ballista) si present, sinon le repli historique du coin
 *  (computePlayerArrowOrigin). SOURCE UNIQUE pour l'editeur, "Tester le
 *  scenario" et le depart d'une run du Mode survie (startNewRun, sur
 *  SURVIVAL_BASE_MAP) : le joueur ne place plus la tour. */
export function resolveBallistaOrigin(map: Pick<MapDef, 'width' | 'height' | 'ballista' | 'survivalRules' | 'startingBase'>): { x: number; z: number } {
  const base = startingBaseLayoutOf(map);
  if (base) return { ...base.ballista };
  return map.ballista ? { x: map.ballista.x, z: map.ballista.z } : computePlayerArrowOrigin(map);
}

/** Cote, en cases ENTIERES, de la grille de placement de la Baliste dans
 *  l'editeur : BALLISTA_TOWER_FOOTPRINT (2,4) arrondi au-dessus, soit 3×3. */
export const BALLISTA_PLACEMENT_TILES = Math.ceil(BALLISTA_TOWER_FOOTPRINT);

/** Centre de la Baliste cale sur la grille 3×3 la plus proche du point
 *  (x, z) (coin arrondi, centre = coin + 1,5). */
export function snapBallistaOrigin(x: number, z: number): { x: number; z: number } {
  const half = BALLISTA_PLACEMENT_TILES / 2;
  return { x: Math.round(x - half) + half, z: Math.round(z - half) + half };
}

/**
 * Footprint de collision/placement de la plateforme tour+Baliste (2026-08-16,
 * architecture BUILDING : la Baliste devient un bâtiment gameplay
 * destructible, voir data/buildings.ts) — PUREMENT une empreinte de
 * collision (jamais passée à buildObstacleMesh/le rendu : le visuel de la
 * plateforme existe déjà séparément, voir render/ballista.ts,
 * buildBallistaTowerPlatform). Centrée sur computePlayerArrowOrigin, emprise
 * carrée BALLISTA_TOWER_FOOTPRINT — SOURCE UNIQUE partagée avec la mise à
 * l'échelle visuelle réelle de la tour, jamais une valeur dupliquée.
 */
/**
 * `origin` (2026-08-18, placement libre de la tour au debut d'une run —
 * "la tour ne doit plus être bloquée dans le coin, elle doit pouvoir être
 * placée librement dans la zone de spawn") : PRIS EN PARAMETRE plutot que
 * derive en interne d'une `map` — cette fonction ne sait plus OU se trouve
 * la tour, seulement calculer son empreinte de collision une fois qu'on le
 * lui dit. L'appelant (main.ts) passe soit `computePlayerArrowOrigin(map)`
 * (repli formule fixe, toujours utilise par l'editeur de maps/"Tester le
 * scenario", sans lien avec une run reelle), soit la position REELLEMENT
 * choisie par le joueur (`currentRun.ballistaPosition`/`playerArrowOrigin`).
 */
export function computeBallistaObstacle(origin: { x: number; z: number }): ObstacleDef {
  return {
    kind: 'building',
    tilesX: BALLISTA_TOWER_FOOTPRINT,
    tilesZ: BALLISTA_TOWER_FOOTPRINT,
    x: origin.x,
    z: origin.z,
    // Position via x/z (pas cornerX/cornerZ) : meme convention "libre" que
    // le reste du chantier placement libre (voir obstacleCenter). Aucune
    // rotationY : l'obstacle carre est deja symetrique, jamais rendu de
    // toute facon (voir le commentaire de fonction ci-dessus).
  };
}
