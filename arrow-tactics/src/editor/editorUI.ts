import { essaiMonde, mondeDeLAdresse, type EssaiMonde } from '../config/essaiMonde';
import { isBlockingMapObstacle, obstacleCenter, type ObstacleDef } from '../config/constants';
import { isSmallDeposit, resourceOfObstacle } from '../config/resourceNodes';
import { HARVEST_NODE_KINDS, harvestNodeCapacity } from '../data/resources';
import { BERRY_BUSH_PROP_MODEL, FISH_SCHOOL_PROP_MODEL } from '../config/resourceNodes';
import { VISUAL_FACTIONS } from '../config/factions';
import { GROUND_MATIERE_SECTIONS, GROUND_SURFACE_PALETTE, GROUND_TEXTURE_CATEGORIES, GROUND_TEXTURES, groundTextureDir, isWaterSurface, SURFACE_BRUSH_SIZES, WATER_SURFACE_IDS, type GroundTextureId, type SurfaceBrushSize } from '../config/groundSurfaces';
import type { TerrainType } from '../config/mapDef';
import { RICHNESS_DEFAULT, RICHNESS_LABELS, richnessLevel, richnessQuery, SURVIVAL_STANDARD_AREA, type SurvivalRichness } from '../config/maps/proceduralSurvival';
import { BIOME_IDS, BIOMES, biomeChoice } from '../data/biomes';
import { TERRAIN_LEVEL_MAX, TERRAIN_LEVEL_MIN, type ReliefBrushSize, type ReliefDelta } from '../config/terrainElevation';
import type { TerritoryTeam } from '../config/territory';
import { getBuilding, listBuyableBuildingIds } from '../data/buildings';
import { getWallType, WALL_TYPES } from '../data/walls';
import { segmentWallLine, wallLength } from '../core/wallLine';
import { HERO_UNIT_ID } from '../data/hero';
import { UNITS } from '../data/units';
import { groundLookIsLiving, groundSwatchUrl } from '../render/groundLook';
import { groundTextureUrl } from '../render/textures';
import { toonUnitThumbnail } from '../render/toonThumbnail';
import { toonFactionKind, type ToonUnitKind } from '../render/toonUnitRig';
import { teamColor } from '../render/unitSelectionRing';
import { campKindOfTemplate, type CellReliefOp, type EditorBuilding, type EditorFeature, type EditorFeatureTemplate, type EditorObstacle, type EditorSelection, type EditorTool, type EditorUnit, type EditorWallLine, type PlacementTemplate, type SurvivalValidation } from './editorState';
import { CAMP_KINDS, getCampKind } from '../data/camps';
import { FOREST_BRUSH_SIZES, FOREST_DENSITIES, FOREST_TREE_TYPES, type ForestBrushSize, type ForestDensity, type ForestTreeTypeId } from './forestBrush';

export interface EditorUIHandlers {
  /** Bouton "Sélection" (outil par défaut) — même effet qu'Échap ou le clic
   *  droit quand un autre outil est actif. */
  onSelectSelectTool: () => void;
  onSelectTemplate: (template: PlacementTemplate) => void;
  /** Carte "Unités" choisie dans l'asset browser — le camp n'est pas transmis
   *  ici, il est deduit de la position au moment de la pose (voir
   *  EditorState.placeUnitAt). */
  onSelectUnit: (unitId: string) => void;
  /** Bâtiment gameplay choisi dans l'onglet « Bâtiments » (pose continue). */
  onSelectBuilding: (buildingId: string) => void;
  /** Mur V2 (groupe « Murs ») : tracé A -> B, ou porte sur un segment (`gate`). */
  onSelectWallTool: (wallType: string, gate: boolean) => void;
  /** Outil "Ajouter case" (2026-08-16, chantier map irrégulière) — reste
   *  actif après chaque clic (tampon répétable), contrairement au placement
   *  d'obstacle/unité (voir EditorState.addCell). */
  onSelectAddCellTool: (terrain: TerrainType) => void;
  onSelectRemoveCellTool: () => void;
  /** Sculpture du relief : pinceaux continus Surelever (+1) / Abaisser (-1). */
  onSelectReliefBrushTool: (delta: ReliefDelta) => void;
  /** Outils explicites d'une case : Monter, Descendre, Pente. */
  onSelectCellReliefTool: (op: CellReliefOp) => void;
  /** Taille des pinceaux de sculpture (1×1 ou 4×4), commune a +1 et -1. */
  onSelectReliefBrushSize: (size: ReliefBrushSize) => void;
  /** Pinceau de territoire : `team` peint pour ce camp, `null` efface
   *  (case neutre). Reste actif apres chaque trait, comme "Ajouter case". */
  onSelectTerritoryTool: (team: TerritoryTeam | null) => void;
  /** Pinceau Surface (visuel) : `surface` peint le dessus des cases, `null`
   *  (Par defaut) efface la peinture. Reste actif apres chaque trait. */
  onSelectSurfaceTool: (surface: GroundTextureId | null) => void;
  /** Taille du pinceau Surface (1×1 ou 4×4). */
  onSelectSurfaceBrushSize: (size: SurfaceBrushSize) => void;
  /** Bord du pinceau Surface (G83) : net ou naturel (irregulier). */
  onSelectSurfaceEdge: (natural: boolean) => void;
  /** Pinceau Foret (editor/forestBrush.ts) : plante, ou gomme (`erase`). */
  onSelectForestTool: (erase: boolean) => void;
  /** Reglages du pinceau Foret : chacun active le pinceau. */
  onSelectForestTreeType: (treeType: ForestTreeTypeId) => void;
  onSelectForestDensity: (density: ForestDensity) => void;
  onSelectForestSize: (size: ForestBrushSize) => void;
  onRotate: () => void;
  /** Rotation du decor selectionne de `degrees` (boutons −15° / +15° du
   *  panneau) — meme operation que Ctrl+molette. */
  onRotateBy: (degrees: number) => void;
  onDelete: () => void;
  onExit: () => void;
  /** Bouton "Enregistrer" de la barre d'outils (etape 3 du chantier
   *  editeur) : declenche le telechargement du fichier .json, voir
   *  editor/mapSerializer.ts. */
  onSave: () => void;
  /** Fichier choisi via le bouton "Charger une carte" — le parsing/la
   *  validation restent dans mapSerializer.ts, l'UI ne fait que relayer le
   *  File choisi par Antoine. */
  onLoad: (file: File) => void;
  /** Avant d'ouvrir le choix de fichier de "Charger une carte" : faux pour
   *  ne rien ouvrir (brouillon non enregistre que l'utilisateur garde). */
  onRequestLoad: () => boolean;
  /** Bouton "Nouvelle carte" (la protection du brouillon est dans main.ts). */
  onNewMap: () => void;
  /** « Générer » (2026-11-03) : carte du vrai generateur de la Survie pour
   *  cette graine (la protection du brouillon est dans main.ts). */
  onGenerateProcedural: (seed: number, richness: SurvivalRichness) => void;
  /** « Vue globale » : camera sur toute la carte. */
  onGlobalView: () => void;
  /** « Aperçu survie » (2026-11-18) : monde de la Survie pour cette graine et ce multiplicateur de
   *  surface, en lecture seule (la protection du brouillon est dans main.ts). */
  onPreviewSurvival: (seed: number, area: number, richness: SurvivalRichness) => void;
  /** Bandeau de l'apercu : « Vue entière », « Centrer sur le camp », « Quitter l'aperçu ». */
  onPreviewFrame: () => void;
  onPreviewCamp: () => void;
  onPreviewClose: () => void;
  /** Element du groupe « Survie » (Depart, camp, baril), pose continue. */
  onSelectFeatureTool: (template: EditorFeatureTemplate) => void;
  /** Niveau d'un camp selectionne (champ de la fiche, 2026-11-03). */
  onSetCampLevel: (level: number) => void;
  /** Bouton "Appliquer" du controle de taille — largeur/hauteur en cases,
   *  deja validees comme des entiers positifs par l'UI (voir constructor). */
  onResizeMap: (width: number, height: number) => void;
  /** Bouton "Tester le scénario" — lance une vraie bataille avec la
   *  configuration actuelle de l'éditeur (voir main.ts, testScenario). */
  onTestScenario: () => void;
  /** Un panneau lateral vient d'etre replie ou deplie : la zone libre du
   *  plateau a change (voir getViewportInsets). */
  onLayoutChange: () => void;
}

interface AssetEntry {
  label: string;
  template: PlacementTemplate;
}

/** Gisements (`kind: 'rock'`, 2026-11-02) : pierre ou or, BLOQUANTS en jeu, rendus avec le « Rocher E »
 *  (render/rocks.ts). Reserves (data/resources.ts, 2026-11-24, G71) : normal 3 500 pierre / 5 000 or ; petit
 *  (`deposit: 'small'`, une case) 1 500 / 2 500. */
/** Buisson de baies (2026-11-22, G64) : source de nourriture, BLOQUANTE en jeu comme un arbre (render/props.ts). */
const BERRY_ASSETS: AssetEntry[] = [
  { label: 'Buisson de baies (nourriture)', template: { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: BERRY_BUSH_PROP_MODEL } },
  // Banc de poissons (2026-12-04) : a poser sur une case d'eau ; contre une rive praticable, les Villageois le pêchent.
  { label: 'Banc de poissons (nourriture, sur l’eau)', template: { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: FISH_SCHOOL_PROP_MODEL } },
];

const ROCK_ASSETS: AssetEntry[] = [
  { label: 'Gisement de pierre (2×2)', template: { kind: 'rock', tilesX: 2, tilesZ: 2 } },
  { label: 'Gisement de pierre (3×3)', template: { kind: 'rock', tilesX: 3, tilesZ: 3 } },
  { label: 'Gisement d’or (2×2)', template: { kind: 'rock', tilesX: 2, tilesZ: 2, ore: 'gold' } },
  { label: 'Petit gisement de pierre (1×1)', template: { kind: 'rock', tilesX: 1, tilesZ: 1, deposit: 'small' } },
  { label: 'Petit gisement d’or (1×1)', template: { kind: 'rock', tilesX: 1, tilesZ: 1, deposit: 'small', ore: 'gold' } },
];

/** Un bouton par modele d'arbre reellement disponible (voir
 *  render/assetLibrary.ts, TREE_MODELS + EXTRA_TREE_MODELS) — jamais de faux
 *  asset. Liste elargie le 2026-08-08 (demande d'Antoine : "importer un
 *  maximum d'elements interessants") avec les formes du Kenney Nature Kit
 *  complet ; les variantes de teinte "_dark"/"_fall" ont ete ecartees pour
 *  rester sur la palette d'ete actuelle. */
function tree(label: string, treeModel: string): AssetEntry {
  return { label, template: { kind: 'tree', tilesX: 1, tilesZ: 1, treeModel } };
}

const TREE_ASSETS: AssetEntry[] = [
  tree('Arbre — défaut', 'tree_default'),
  tree('Arbre — détaillé', 'tree_detailed'),
  tree('Arbre — chêne', 'tree_oak'),
  tree('Arbre — trapu', 'tree_fat'),
  tree('Arbre — blocs', 'tree_blocks'),
  tree('Arbre — conique', 'tree_cone'),
  tree('Arbre — plateau', 'tree_plateau'),
  tree('Arbre — simple', 'tree_simple'),
  tree('Arbre — petit', 'tree_small'),
  tree('Arbre — haut', 'tree_tall'),
  tree('Arbre — fin', 'tree_thin'),
  tree('Palmier', 'tree_palm'),
  tree('Palmier — courbé', 'tree_palmBend'),
  tree('Palmier — court détaillé', 'tree_palmDetailedShort'),
  tree('Palmier — haut détaillé', 'tree_palmDetailedTall'),
  tree('Palmier — court', 'tree_palmShort'),
  tree('Palmier — haut', 'tree_palmTall'),
  tree('Pin — défaut A', 'tree_pineDefaultA'),
  tree('Pin — défaut B', 'tree_pineDefaultB'),
  tree('Pin — bas A', 'tree_pineGroundA'),
  tree('Pin — bas B', 'tree_pineGroundB'),
  tree('Pin — rond A', 'tree_pineRoundA'),
  tree('Pin — rond B', 'tree_pineRoundB'),
  tree('Pin — rond C', 'tree_pineRoundC'),
  tree('Pin — rond D', 'tree_pineRoundD'),
  tree('Pin — rond E', 'tree_pineRoundE'),
  tree('Pin — rond F', 'tree_pineRoundF'),
  tree('Pin — petit A', 'tree_pineSmallA'),
  tree('Pin — petit B', 'tree_pineSmallB'),
  tree('Pin — petit C', 'tree_pineSmallC'),
  tree('Pin — petit D', 'tree_pineSmallD'),
  tree('Pin — haut A', 'tree_pineTallA'),
  tree('Pin — haut A détaillé', 'tree_pineTallA_detailed'),
  tree('Pin — haut B', 'tree_pineTallB'),
  tree('Pin — haut B détaillé', 'tree_pineTallB_detailed'),
  tree('Pin — haut C', 'tree_pineTallC'),
  tree('Pin — haut C détaillé', 'tree_pineTallC_detailed'),
  tree('Pin — haut D', 'tree_pineTallD'),
  tree('Pin — haut D détaillé', 'tree_pineTallD_detailed'),
];

/**
 * Props independants (voir render/props.ts, PROP_MODELS) : un seul modele
 * .glb chacun, pas de composition en grappe. `scale` calibre le rendu sur les
 * VRAIES proportions du modele — mesurees directement dans les .glb (script
 * Node lisant les accessors, meme methode que pour les rochers), pas devinees.
 * Necessaire car createPropObstacle met tout a l'echelle sur une empreinte
 * fixe (1 case) : sans ce `scale` relatif, une fleur et une tente sortaient
 * a peu pres a la MEME taille de rendu (bug trouve en repondant a la demande
 * d'Antoine d'afficher la taille a cote du nom — 2026-08-08). `scale` = 1
 * pour le plus grand prop mesure (log_large), les autres proportionnellement
 * plus petits. Le chiffre affiche entre parentheses est l'empreinte au sol
 * REELLEMENT rendue, en cases (0.85 × scale, voir props.ts) — exact, pas une
 * estimation, puisque rien d'aleatoire n'intervient dans la taille d'un prop
 * (contrairement aux arbres, volontairement laisses recales a une hauteur
 * commune malgre l'essence — voir tree() ci-dessus, pas de taille affichee
 * pour eux pour la meme raison : le chiffre serait quasi identique partout). */
function prop(label: string, propModel: string, scale: number): AssetEntry {
  return { label, template: { kind: 'prop', tilesX: 1, tilesZ: 1, propModel, scale } };
}

const MUSHROOM_ASSETS: AssetEntry[] = [
  prop('Champignons rouges (0.2 case)', 'mushroom_red', 0.2),
  prop('Champignons rouges — groupe (0.2 case)', 'mushroom_redGroup', 0.27),
  prop('Champignons rouges — hauts (0.1 case)', 'mushroom_redTall', 0.14),
  prop('Champignons bruns (0.2 case)', 'mushroom_tan', 0.22),
  prop('Champignons bruns — groupe (0.2 case)', 'mushroom_tanGroup', 0.27),
  prop('Champignons bruns — hauts (0.1 case)', 'mushroom_tanTall', 0.14),
];

const BUSH_ASSETS: AssetEntry[] = [
  prop('Buisson (0.3 case)', 'plant_bush', 0.4),
  prop('Buisson — détaillé (0.5 case)', 'plant_bushDetailed', 0.6),
  prop('Buisson — grand (0.3 case)', 'plant_bushLarge', 0.37),
  prop('Buisson — grand triangulaire (0.4 case)', 'plant_bushLargeTriangle', 0.47),
  prop('Buisson — petit (0.3 case)', 'plant_bushSmall', 0.38),
  prop('Buisson — triangulaire (0.3 case)', 'plant_bushTriangle', 0.41),
  prop('Plante basse (0.2 case)', 'plant_flatShort', 0.28),
  prop('Plante haute (0.2 case)', 'plant_flatTall', 0.27),
];

const FLOWER_ASSETS: AssetEntry[] = [
  prop('Fleurs violettes A (0.2 case)', 'flower_purpleA', 0.18),
  prop('Fleurs violettes B (0.2 case)', 'flower_purpleB', 0.24),
  prop('Fleurs violettes C (0.2 case)', 'flower_purpleC', 0.18),
  prop('Fleurs rouges A (0.2 case)', 'flower_redA', 0.18),
  prop('Fleurs rouges B (0.2 case)', 'flower_redB', 0.24),
  prop('Fleurs rouges C (0.2 case)', 'flower_redC', 0.18),
  prop('Fleurs jaunes A (0.2 case)', 'flower_yellowA', 0.18),
  prop('Fleurs jaunes B (0.2 case)', 'flower_yellowB', 0.24),
  prop('Fleurs jaunes C (0.2 case)', 'flower_yellowC', 0.18),
];

const WOOD_ASSETS: AssetEntry[] = [
  prop('Bûche (0.6 case)', 'log', 0.71),
  prop('Bûche — grande (0.9 case)', 'log_large', 1),
  prop('Tas de bûches (0.6 case)', 'log_stack', 0.71),
  prop('Tas de bûches — grand (0.6 case)', 'log_stackLarge', 0.71),
  prop('Souche — vieille (0.3 case)', 'stump_old', 0.37),
  prop('Souche — vieille haute (0.3 case)', 'stump_oldTall', 0.37),
  prop('Souche — ronde (0.3 case)', 'stump_round', 0.37),
  prop('Souche — ronde détaillée (0.3 case)', 'stump_roundDetailed', 0.37),
  prop('Souche — carrée (0.3 case)', 'stump_square', 0.36),
  prop('Souche — carrée détaillée (0.4 case)', 'stump_squareDetailed', 0.44),
  prop('Souche — carrée large détaillée (0.5 case)', 'stump_squareDetailedWide', 0.64),
];

const MISC_DECOR_ASSETS: AssetEntry[] = [
  prop('Cactus — court (0.3 case)', 'cactus_short', 0.34),
  prop('Cactus — haut (0.3 case)', 'cactus_tall', 0.4),
  prop('Feu de camp — briques (0.4 case)', 'campfire_bricks', 0.47),
  prop('Feu de camp — bûches (0.2 case)', 'campfire_logs', 0.29),
  prop('Feu de camp — planches (0.3 case)', 'campfire_planks', 0.35),
  prop('Feu de camp — pierres (0.5 case)', 'campfire_stones', 0.54),
  prop('Statue — bloc (0.3 case)', 'statue_block', 0.4),
  prop('Statue — colonne (0.3 case)', 'statue_column', 0.3),
  prop('Statue — colonne endommagée (0.3 case)', 'statue_columnDamaged', 0.3),
  prop('Statue — tête (0.6 case)', 'statue_head', 0.73),
  prop('Statue — obélisque (0.3 case)', 'statue_obelisk', 0.31),
  prop('Statue — anneau (0.5 case)', 'statue_ring', 0.6),
  prop('Pot — grand (0.5 case)', 'pot_large', 0.56),
  prop('Pot — petit (0.3 case)', 'pot_small', 0.32),
  prop('Panneau (0.3 case)', 'sign', 0.3),
  prop('Tente détaillée — fermée (0.7 case)', 'tent_detailedClosed', 0.87),
  prop('Tente détaillée — ouverte (0.7 case)', 'tent_detailedOpen', 0.87),
  prop('Tente simple — fermée (0.5 case)', 'tent_smallClosed', 0.64),
  prop('Tente simple — ouverte (0.6 case)', 'tent_smallOpen', 0.67),
];

/**
 * Premiere selection du pack KayKit "Medieval Hexagon Pack" (2026-08-14,
 * CC0 — voir render/assetLibrary.ts, KAYKIT_MODELS pour le detail complet
 * de ce qui a ete inclus/ecarte dans cette passe). Meme helper `prop()`
 * que les decors Kenney ci-dessus, meme methode de calibration (`scale`
 * mesure directement dans les .gltf, pas devine) — cle prefixee `kaykit_`
 * pour matcher assetLibrary.ts. Antoine a prevenu que cette bibliotheque
 * sera retravaillee bientot : selection volontairement pragmatique pour
 * l'instant (props/nature qui tiennent dans une case), pas les batiments
 * (echelle multi-cases, pas encore de support pour ca) ni les tuiles
 * hexagonales (systeme de terrain, hors sujet).
 */
const KAYKIT_NATURE_ASSETS: AssetEntry[] = [
  prop('KayKit — Rocher A (0.35 case)', 'kaykit_rock_single_A', 0.414),
  prop('KayKit — Rocher B (0.34 case)', 'kaykit_rock_single_B', 0.398),
  prop('KayKit — Rocher C (0.41 case)', 'kaykit_rock_single_C', 0.478),
  prop('KayKit — Rocher D (0.34 case)', 'kaykit_rock_single_D', 0.398),
  prop('KayKit — Rocher E (0.58 case)', 'kaykit_rock_single_E', 0.678),
  prop('KayKit — Arbre A (0.68 case)', 'kaykit_tree_single_A', 0.797),
  prop('KayKit — Arbre A coupé (0.20 case)', 'kaykit_tree_single_A_cut', 0.236),
  prop('KayKit — Arbre B (0.85 case)', 'kaykit_tree_single_B', 1),
  prop('KayKit — Arbre B coupé (0.22 case)', 'kaykit_tree_single_B_cut', 0.264),
  prop('KayKit — Nénuphar A (0.17 case)', 'kaykit_waterlily_A', 0.202),
  prop('KayKit — Nénuphar B (0.25 case)', 'kaykit_waterlily_B', 0.294),
  prop('KayKit — Plante aquatique A (0.26 case)', 'kaykit_waterplant_A', 0.3),
  prop('KayKit — Plante aquatique B (0.19 case)', 'kaykit_waterplant_B', 0.219),
  prop('KayKit — Plante aquatique C (0.26 case)', 'kaykit_waterplant_C', 0.3),
];

const KAYKIT_PROP_ASSETS: AssetEntry[] = [
  prop('KayKit — Tonneau (0.24 case)', 'kaykit_barrel', 0.28),
  prop('KayKit — Seau à flèches (0.17 case)', 'kaykit_bucket_arrows', 0.198),
  prop('KayKit — Seau vide (0.17 case)', 'kaykit_bucket_empty', 0.194),
  prop('KayKit — Seau d’eau (0.17 case)', 'kaykit_bucket_water', 0.194),
  prop('KayKit — Caisse A grande (0.25 case)', 'kaykit_crate_A_big', 0.292),
  prop('KayKit — Caisse A petite (0.17 case)', 'kaykit_crate_A_small', 0.194),
  prop('KayKit — Caisse B grande (0.25 case)', 'kaykit_crate_B_big', 0.292),
  prop('KayKit — Caisse B petite (0.17 case)', 'kaykit_crate_B_small', 0.194),
  prop('KayKit — Caisse longue A (0.47 case)', 'kaykit_crate_long_A', 0.555),
  prop('KayKit — Caisse longue B (0.47 case)', 'kaykit_crate_long_B', 0.555),
  prop('KayKit — Caisse longue C (0.47 case)', 'kaykit_crate_long_C', 0.555),
  prop('KayKit — Caisse longue vide (0.47 case)', 'kaykit_crate_long_empty', 0.555),
  prop('KayKit — Caisse ouverte (0.39 case)', 'kaykit_crate_open', 0.46),
  prop('KayKit — Drapeau bleu (0.31 case)', 'kaykit_flag_blue', 0.367),
  prop('KayKit — Drapeau vert (0.31 case)', 'kaykit_flag_green', 0.367),
  prop('KayKit — Drapeau rouge (0.31 case)', 'kaykit_flag_red', 0.367),
  prop('KayKit — Drapeau jaune (0.31 case)', 'kaykit_flag_yellow', 0.367),
  prop('KayKit — Échelle (0.30 case)', 'kaykit_ladder', 0.352),
  prop('KayKit — Palette (0.35 case)', 'kaykit_pallet', 0.417),
  prop('KayKit — Bois de ressource (0.81 case)', 'kaykit_resource_lumber', 0.953),
  prop('KayKit — Pierre de ressource (0.50 case)', 'kaykit_resource_stone', 0.585),
  prop('KayKit — Sac (0.19 case)', 'kaykit_sack', 0.222),
  prop('KayKit — Cible d’entraînement (0.28 case)', 'kaykit_target', 0.332),
  prop('KayKit — Tente (0.61 case)', 'kaykit_tent', 0.717),
  prop('KayKit — Râtelier d’armes (0.24 case)', 'kaykit_weaponrack', 0.278),
  prop('KayKit — Brouette (0.60 case)', 'kaykit_wheelbarrow', 0.702),
  // Pack KayKit complet (EXTRA), charges a la demande ; traversables.
  prop('KayKit — Ancre (0.22 case)', 'kaykit_anchor', 0.259),
  prop('KayKit — Barque (0.60 case)', 'kaykit_boat', 0.706),
  prop('KayKit — Râtelier à barques (0.39 case)', 'kaykit_boatrack', 0.459),
  prop('KayKit — Palette de boulets (0.34 case)', 'kaykit_cannonball_pallet', 0.4),
  prop('KayKit — Botte de foin (0.40 case)', 'kaykit_haybale', 0.471),
  prop('KayKit — Abreuvoir (0.20 case)', 'kaykit_trough', 0.235),
  prop('KayKit — Abreuvoir long (0.38 case)', 'kaykit_trough_long', 0.447),
];

/**
 * Batiments KayKit "Medieval Hexagon Pack" (2026-08-14, demande d'Antoine :
 * "intègre tout ce qu'il y a ici pour l'éditeur de map... tu devrais
 * trouver l'équivalent version rouge pour l'adversaire") — voir
 * render/assetLibrary.ts, TEAM_BUILDING_FAMILIES/NEUTRAL_BUILDING_FAMILIES
 * pour le detail des fichiers .obj/.mtl charges par famille.
 *
 * `tilesX`/`tilesZ` mesures par script (lecture directe des lignes "v x y z"
 * de chaque .obj, PAS a l'oeil, arrondis a l'entier superieur) — DIFFERENT
 * du `scale` des props ci-dessus : un batiment est mis a l'echelle pour
 * tenir dans un rectangle `tilesX x tilesZ` (voir render/buildings.ts,
 * cloneScaledToFootprint), calcule au CHARGEMENT depuis la vraie boite
 * englobante du modele — aucun facteur d'echelle a deviner/mesurer a la
 * main ici, contrairement aux props (mis a l'echelle sur leur seule
 * largeur). Decors purement visuels et traversables (voir
 * config/constants.ts, isBlockingMapObstacle).
 *
 * Trois catalogues distincts : BLUE/RED (18 batiments chacun, memes types,
 * juste la couleur — "l'équivalent rouge pour l'adversaire") et NEUTRAL (10
 * elements sans camp : ponts, ruine, échafaudage, estrades, parcelles de
 * terre/céréales, projectile de catapulte — "ils sont neutres ceux-là").
 * Murs et clotures du meme dossier source (`wall_*`/`fence_*`) : voir
 * WALL_DECOR_ASSETS/FENCE_ASSETS (decors). Les murs JOUABLES sont les murs V2
 * du groupe « Murs » (data/walls.ts).
 */
function building(label: string, buildingModel: string, tilesX: number, tilesZ: number): AssetEntry {
  return { label, template: { kind: 'building', tilesX, tilesZ, buildingModel } };
}

const BLUE_BUILDING_ASSETS: AssetEntry[] = [
  building('Champ de tir à l’arc (bleu)', 'blue_archeryrange', 2, 2),
  building('Caserne (bleu)', 'blue_barracks', 2, 2),
  building('Forge (bleu)', 'blue_blacksmith', 2, 2),
  building('Château (bleu)', 'blue_castle', 2, 3),
  building('Église (bleu)', 'blue_church', 2, 2),
  building('Maison A (bleu)', 'blue_home_A', 1, 1),
  building('Maison B (bleu)', 'blue_home_B', 1, 2),
  building('Scierie (bleu)', 'blue_lumbermill', 2, 2),
  building('Marché (bleu)', 'blue_market', 2, 2),
  building('Mine (bleu)', 'blue_mine', 2, 2),
  building('Taverne (bleu)', 'blue_tavern', 2, 2),
  building('Tour A (bleu)', 'blue_tower_A', 1, 2),
  building('Tour B (bleu)', 'blue_tower_B', 2, 2),
  building('Tour — base (bleu)', 'blue_tower_base', 1, 2),
  building('Tour à catapulte (bleu)', 'blue_tower_catapult', 1, 2),
  building('Moulin à eau (bleu)', 'blue_watermill', 2, 2),
  building('Puits (bleu)', 'blue_well', 1, 1),
  building('Moulin à vent (bleu)', 'blue_windmill', 2, 1),
  // Pack KayKit complet (EXTRA), charges a la demande.
  building('Quai (bleu)', 'blue_docks', 2, 1),
  building('Chantier naval (bleu)', 'blue_shipyard', 2, 2),
  building('Sanctuaire (bleu)', 'blue_shrine', 2, 2),
  building('Écuries (bleu)', 'blue_stables', 2, 3),
  building('Tente (bleu)', 'blue_tent', 2, 2),
  building('Tour à canon (bleu)', 'blue_tower_cannon', 1, 2),
  building('Hôtel de ville (bleu)', 'blue_townhall', 2, 2),
  building('Tour de guet (bleu)', 'blue_watchtower', 1, 1),
  building('Atelier (bleu)', 'blue_workshop', 2, 2),
];

const RED_BUILDING_ASSETS: AssetEntry[] = [
  building('Champ de tir à l’arc (rouge)', 'red_archeryrange', 2, 2),
  building('Caserne (rouge)', 'red_barracks', 2, 2),
  building('Forge (rouge)', 'red_blacksmith', 2, 2),
  building('Château (rouge)', 'red_castle', 2, 3),
  building('Église (rouge)', 'red_church', 2, 2),
  building('Maison A (rouge)', 'red_home_A', 1, 1),
  building('Maison B (rouge)', 'red_home_B', 1, 2),
  building('Scierie (rouge)', 'red_lumbermill', 2, 2),
  building('Marché (rouge)', 'red_market', 2, 2),
  building('Mine (rouge)', 'red_mine', 2, 2),
  building('Taverne (rouge)', 'red_tavern', 2, 2),
  building('Tour A (rouge)', 'red_tower_A', 1, 2),
  building('Tour B (rouge)', 'red_tower_B', 2, 2),
  building('Tour — base (rouge)', 'red_tower_base', 1, 2),
  building('Tour à catapulte (rouge)', 'red_tower_catapult', 1, 2),
  building('Moulin à eau (rouge)', 'red_watermill', 2, 2),
  building('Puits (rouge)', 'red_well', 1, 1),
  building('Moulin à vent (rouge)', 'red_windmill', 2, 1),
  // Pack KayKit complet (EXTRA), charges a la demande.
  building('Quai (rouge)', 'red_docks', 2, 1),
  building('Chantier naval (rouge)', 'red_shipyard', 2, 2),
  building('Sanctuaire (rouge)', 'red_shrine', 2, 2),
  building('Écuries (rouge)', 'red_stables', 2, 3),
  building('Tente (rouge)', 'red_tent', 2, 2),
  building('Tour à canon (rouge)', 'red_tower_cannon', 1, 2),
  building('Hôtel de ville (rouge)', 'red_townhall', 2, 2),
  building('Tour de guet (rouge)', 'red_watchtower', 1, 1),
  building('Atelier (rouge)', 'red_workshop', 2, 2),
];

/** `dirt`/`grain` mesures quasi plats (hauteur native 0.09/0.39) — probablement
 *  penses a l'origine comme des PATCHES DE SOL plutot que de vrais obstacles
 *  verticaux. Laisses `kind: 'building'` (donc collidables) par coherence
 *  avec le reste du lot plutot que deviner un traitement special non demande
 *  — a reclasser en `kind: 'prop'` (traversable) si Antoine juge que ces
 *  deux-la ne devraient pas bloquer le mouvement. */
/** Pack KayKit complet (EXTRA) : pieces de murailles du dossier « neutral »
 *  pensees pour des bords d'hexagone. Les angles (120°) ne se raccordent
 *  pas a angle droit sur la grille carree : poses comme DECORS bloquants,
 *  sans PV ni camp. Les murs jouables sont les murs V2 (groupe « Murs »). */
const WALL_DECOR_ASSETS: AssetEntry[] = [
  building('Angle de muraille A — intérieur', 'neutral_wall_corner_A_inside', 2, 2),
  building('Angle de muraille A — extérieur', 'neutral_wall_corner_A_outside', 2, 2),
  building('Angle de muraille A — avec porte', 'neutral_wall_corner_A_gate', 2, 2),
  building('Angle de muraille B — intérieur', 'neutral_wall_corner_B_inside', 1, 2),
  building('Angle de muraille B — extérieur', 'neutral_wall_corner_B_outside', 1, 2),
];

/** Clotures (pack EXTRA) : decors bloquants d'une case, portail ferme. */
const FENCE_ASSETS: AssetEntry[] = [
  building('Clôture en pierre', 'neutral_fence_stone_straight', 1, 1),
  building('Clôture en pierre — portail', 'neutral_fence_stone_straight_gate', 1, 1),
  building('Clôture en bois', 'neutral_fence_wood_straight', 1, 1),
  building('Clôture en bois — portail', 'neutral_fence_wood_straight_gate', 1, 1),
];

/** Relief et forets (pack EXTRA) : pieces de la taille d'une tuile
 *  hexagonale, decors bloquants. Souches traversables (props). */
const HILL_ASSETS: AssetEntry[] = [
  building('Butte A', 'neutral_hill_single_A', 2, 1),
  building('Butte B', 'neutral_hill_single_B', 1, 2),
  building('Butte C', 'neutral_hill_single_C', 1, 2),
  building('Collines A', 'neutral_hills_A', 2, 2),
  building('Collines B', 'neutral_hills_B', 2, 2),
  building('Collines C', 'neutral_hills_C', 2, 2),
  building('Collines boisées A', 'neutral_hills_A_trees', 2, 2),
  building('Collines boisées B', 'neutral_hills_B_trees', 2, 2),
  building('Collines boisées C', 'neutral_hills_C_trees', 2, 2),
];
const MOUNTAIN_ASSETS: AssetEntry[] = [
  building('Montagne A', 'neutral_mountain_A', 2, 2),
  building('Montagne B', 'neutral_mountain_B', 2, 2),
  building('Montagne C', 'neutral_mountain_C', 2, 2),
  building('Montagne herbeuse A', 'neutral_mountain_A_grass', 2, 2),
  building('Montagne herbeuse B', 'neutral_mountain_B_grass', 2, 2),
  building('Montagne herbeuse C', 'neutral_mountain_C_grass', 2, 2),
  building('Montagne boisée A', 'neutral_mountain_A_grass_trees', 2, 2),
  building('Montagne boisée B', 'neutral_mountain_B_grass_trees', 2, 2),
  building('Montagne boisée C', 'neutral_mountain_C_grass_trees', 2, 2),
];
const GROVE_ASSETS: AssetEntry[] = [
  building('Bosquet A — grand', 'neutral_trees_A_large', 2, 2),
  building('Bosquet A — moyen', 'neutral_trees_A_medium', 2, 2),
  building('Bosquet A — petit', 'neutral_trees_A_small', 2, 2),
  building('Bosquet B — grand', 'neutral_trees_B_large', 2, 2),
  building('Bosquet B — moyen', 'neutral_trees_B_medium', 2, 2),
  building('Bosquet B — petit', 'neutral_trees_B_small', 2, 2),
  prop('KayKit — Souches A (1.68 case)', 'kaykit_trees_A_cut', 1.976),
  prop('KayKit — Souches B (1.46 case)', 'kaykit_trees_B_cut', 1.718),
];

/** Materiel militaire (dossier « units/neutral » du pack EXTRA, modeles
 *  statiques) : vehicules bloquants, banniere traversable. */
const MILITARY_ASSETS: AssetEntry[] = [
  building('Charrette', 'neutral_cart', 1, 2),
  building('Charrette marchande', 'neutral_cart_merchant', 1, 2),
  building('Catapulte', 'neutral_catapult', 1, 1),
  building('Canon', 'neutral_cannon', 1, 1),
  building('Navire', 'neutral_ship', 1, 3),
  prop('KayKit — Bannière (0.17 case)', 'kaykit_banner', 0.2),
];

const NEUTRAL_BUILDING_ASSETS: AssetEntry[] = [
  building('Pont A', 'neutral_bridge_A', 2, 2),
  building('Pont B', 'neutral_bridge_B', 2, 2),
  building('Bâtiment en ruine', 'neutral_destroyed', 2, 2),
  building('Parcelle de terre', 'neutral_dirt', 2, 2),
  building('Parcelle de céréales', 'neutral_grain', 2, 3),
  building('Échafaudage', 'neutral_scaffolding', 2, 3),
  building('Estrade A', 'neutral_stage_A', 1, 1),
  building('Estrade B', 'neutral_stage_B', 1, 2),
  building('Estrade C', 'neutral_stage_C', 2, 2),
  building('Projectile de catapulte', 'neutral_catapult_projectile', 1, 1),
];

/** Partie d'une categorie du catalogue : un des tableaux d'assets ci-dessus,
 *  jamais une copie. */
interface CatalogSection {
  label?: string;
  assets: AssetEntry[];
  /** Teinte d'une structure decorative, ajoutee a son nom affiche pour ne
   *  jamais la confondre avec un batiment de jeu (Mine, Caserne, Forge
   *  achetes en run). Presentation seulement. */
  tint?: 'bleu' | 'rouge' | 'neutre';
}

interface CatalogCategory {
  label: string;
  /** Ouverte au premier affichage ; les autres sont repliees. */
  open: boolean;
  sections: CatalogSection[];
}

/**
 * Categories du catalogue des decors (E2). Rangement seulement : les donnees
 * restent les tableaux ci-dessus, et la collision affichee (Bloquant /
 * Traversable) vient de isBlockingMapObstacle, comme en jeu : tout ce
 * catalogue est du decor traversable (« Structures décoratives » comprises,
 * jamais des batiments de jeu) ; les obstacles bloquants sont dans
 * OBSTACLE_CATALOG.
 */
const DECOR_CATALOG: CatalogCategory[] = [
  {
    label: 'Arbres et rochers',
    open: true,
    sections: [
      { label: 'Rochers', assets: ROCK_ASSETS },
      { label: 'Baies', assets: BERRY_ASSETS },
      { label: 'Arbres', assets: TREE_ASSETS },
    ],
  },
  {
    label: 'Végétation',
    open: false,
    sections: [
      { label: 'Buissons et plantes', assets: BUSH_ASSETS },
      { label: 'Champignons', assets: MUSHROOM_ASSETS },
    ],
  },
  { label: 'Fleurs', open: false, sections: [{ assets: FLOWER_ASSETS }] },
  { label: 'Bois', open: false, sections: [{ assets: WOOD_ASSETS }] },
  { label: 'Accessoires', open: false, sections: [{ assets: KAYKIT_PROP_ASSETS }] },
  { label: 'Nature', open: false, sections: [{ assets: KAYKIT_NATURE_ASSETS }] },
  {
    label: 'Relief et forêts',
    open: false,
    sections: [
      { label: 'Collines', assets: HILL_ASSETS },
      { label: 'Montagnes', assets: MOUNTAIN_ASSETS },
      { label: 'Bosquets', assets: GROVE_ASSETS },
    ],
  },
  { label: 'Militaire', open: false, sections: [{ assets: MILITARY_ASSETS }] },
  {
    label: 'Structures décoratives',
    open: false,
    sections: [
      { label: 'Teinte bleue', assets: BLUE_BUILDING_ASSETS, tint: 'bleu' },
      { label: 'Teinte rouge', assets: RED_BUILDING_ASSETS, tint: 'rouge' },
      { label: 'Neutres', assets: NEUTRAL_BUILDING_ASSETS, tint: 'neutre' },
    ],
  },
  { label: 'Divers', open: false, sections: [{ assets: MISC_DECOR_ASSETS }] },
];

/** « Obstacles / structures » (2026-10-28, choix d'Antoine) : les seuls
 *  objets poses qui BLOQUENT (voir BLOCKING_STRUCTURE_MODELS,
 *  isBlockingMapObstacle) ; tout le reste du catalogue est du decor
 *  traversable qui suit le relief. */
const OBSTACLE_CATALOG: CatalogCategory[] = [
  {
    label: 'Murailles et clôtures',
    open: true,
    sections: [
      { label: 'Angles de muraille', assets: WALL_DECOR_ASSETS },
      { label: 'Clôtures', assets: FENCE_ASSETS },
    ],
  },
];

/** Minuscules sans accents, pour une recherche tolerante. */
function normalizeSearch(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

interface AssetPresentation {
  /** Nom affiche (lisible, sans taille ni prefixe de pack). */
  name: string;
  /** Ligne secondaire : taille ou emprise, puis collision. */
  size: string;
  blocking: boolean;
  /** Texte normalise ou chercher : nom, libelle d'origine, identifiant
   *  technique, categorie et section. */
  search: string;
}

/** Presentation d'une entree du catalogue, derivee de son libelle et de son
 *  gabarit existants (aucune donnee modifiee). La taille deja ecrite dans
 *  le libelle d'un prop ("(0.2 case)") passe sur la ligne secondaire ;
 *  sinon c'est l'emprise en cases. */
function presentAsset(asset: AssetEntry, section: CatalogSection, category: CatalogCategory): AssetPresentation {
  const template = asset.template;
  let name = asset.label;
  let size = `${template.tilesX}×${template.tilesZ}`;
  const caseSize = /\s*\(([\d.]+) case\)$/.exec(name);
  if (caseSize) {
    name = name.slice(0, caseSize.index);
    size = `${caseSize[1]!.replace('.', ',')} case`;
  }
  name = name.replace(/^KayKit — /, '');
  if (template.kind === 'rock') name = `${template.deposit === 'small' ? 'Petit gisement' : 'Gisement'} ${template.ore === 'gold' ? 'd’or' : 'de pierre'}`;
  if (section.tint) name = `${name.replace(/ \((bleu|rouge)\)$/, '')} — décor ${section.tint}`;
  const blocking = isBlockingMapObstacle(template as ObstacleDef);
  const id = template.treeModel ?? template.propModel ?? template.buildingModel ?? template.kind;
  return {
    name,
    size,
    blocking,
    search: normalizeSearch([name, asset.label, id, section.label ?? '', category.label].join(' ')),
  };
}

/** Ce que le panneau de proprietes sait d'un decor : la presentation du
 *  catalogue (meme nom, taille et collision) et sa categorie. */
interface DecorInfo {
  presentation: AssetPresentation;
  category: string;
  /** Structure decorative (modele KayKit bleu/rouge/neutre). */
  structure: boolean;
}

/** Cle d'un decor : son type et son modele (ou, pour un rocher, son emprise, son minerai et sa taille de
 *  gisement : 2026-11-24, G71 ; avant, l'or et la pierre de meme emprise partageaient une cle),
 *  commune aux gabarits du catalogue et aux obstacles poses ou charges. */
function decorKey(o: Pick<ObstacleDef, 'kind' | 'treeModel' | 'propModel' | 'buildingModel' | 'tilesX' | 'tilesZ' | 'ore' | 'deposit'>): string {
  return `${o.kind}:${o.treeModel ?? o.propModel ?? o.buildingModel ?? `${o.tilesX}x${o.tilesZ}${o.ore ? `:${o.ore}` : ''}${o.deposit ? `:${o.deposit}` : ''}`}`;
}

/** Reserve initiale d'une source posee (« 3 500 pierre »), null pour un decor sans ressource. Meme regle que la
 *  simulation (data/resources.ts, harvestNodeCapacity) : quantite de la carte, sinon taille, sinon type. */
function reserveOfObstacle(o: ObstacleDef): string | null {
  const resource = resourceOfObstacle(o);
  if (!resource) return null;
  const custom = typeof o.resourceAmount === 'number' && Number.isFinite(o.resourceAmount) && o.resourceAmount >= 1 ? Math.floor(o.resourceAmount) : undefined;
  const amount = harvestNodeCapacity({ resource, ...(isSmallDeposit(o) ? { size: 'small' as const } : {}), ...(custom !== undefined ? { amount: custom } : {}) });
  return `${amount.toLocaleString('fr-FR')} ${HARVEST_NODE_KINDS[resource].unit}${custom !== undefined ? ' (quantité de la carte)' : ''}`;
}

/** Index des objets du catalogue (decors et obstacles / structures),
 *  construit une fois. */
const DECOR_INFO = new Map<string, DecorInfo>();
for (const category of [...OBSTACLE_CATALOG, ...DECOR_CATALOG]) {
  for (const section of category.sections) {
    for (const asset of section.assets) {
      DECOR_INFO.set(decorKey(asset.template), {
        presentation: presentAsset(asset, section, category),
        category: section.label ? `${category.label} · ${section.label}` : category.label,
        structure: section.tint !== undefined,
      });
    }
  }
}

/** Presentation d'un obstacle pose ; un modele absent du catalogue (carte
 *  chargee) garde son identifiant comme nom. */
function describeDecor(obstacle: ObstacleDef): DecorInfo {
  const known = DECOR_INFO.get(decorKey(obstacle));
  if (known) return known;
  const id = obstacle.treeModel ?? obstacle.propModel ?? obstacle.buildingModel ?? obstacle.kind;
  const blocking = isBlockingMapObstacle(obstacle);
  return { presentation: { name: id, size: `${obstacle.tilesX}×${obstacle.tilesZ}`, blocking, search: '' }, category: 'Hors catalogue', structure: false };
}

/** Selection decrite par le panneau de proprietes (voir showProperties). */
export type PropertiesSubject =
  | { kind: 'none' }
  /** `rotationRad` : orientation reellement affichee (voir main.ts,
   *  currentObstacleRotation), pas seulement rotationY. */
  | { kind: 'obstacle'; obstacle: EditorObstacle; rotationRad: number }
  /** `territory` : proprietaire actuel de la case de chaque unite. */
  | { kind: 'units'; units: { unit: EditorUnit; territory: TerritoryTeam | null }[] }
  | { kind: 'ballista'; x: number; z: number }
  | { kind: 'building'; building: EditorBuilding }
  | { kind: 'wall'; wall: EditorWallLine }
  /** Element de Survie (2026-11-03) : camp (niveau modifiable), tas, baril. */
  | { kind: 'feature'; feature: EditorFeature };

interface PropertiesView {
  name: string;
  kind: string;
  /** Identifiant technique, en info-bulle seulement. */
  technicalId?: string;
  sections: { label: string; rows: [string, string][]; notes: string[] }[];
  /** Champs modifiables (2026-11-03) : niveau d'un camp. */
  fields?: { id: 'campLevel'; label: string; value: number; min: number; max: number }[];
  actions: ('rotate' | 'delete')[];
}

function teamName(team: TerritoryTeam | null): string {
  return team === 'player' ? 'Joueur' : team === 'enemy' ? 'Ennemi' : 'Neutre';
}

/** Bulle d'aide d'une surface d'eau. */
const FORD_HINT = 'Gué : eau peu profonde, PRATICABLE à pied (passage d’une rive à l’autre) ; aucun bâtiment, mur ni Baliste dessus.';
const WATER_HINT = 'Eau : infranchissable pour les unités (déplacement, destination, pose), sans bloquer les tirs ; aucun bâtiment, mur ni Baliste dessus.';

/** Nom d'une surface : celui de la palette simplifiee en
 *  `?groundLook=living`, sinon son libelle complet. */
function surfaceLabel(id: GroundTextureId): string {
  const simple = groundLookIsLiving() ? GROUND_SURFACE_PALETTE.find((e) => e.id === id) : undefined;
  return simple?.label ?? GROUND_TEXTURES.find((t) => t.id === id)?.label ?? id;
}

/** Coordonnee lisible : au plus deux decimales, virgule decimale. */
function formatCoord(value: number): string {
  return String(Number(value.toFixed(2))).replace('.', ',');
}

/** Contenu du panneau pour une selection. */
function describeProperties(subject: PropertiesSubject): PropertiesView {
  const teamNote = 'Le camp est déterminé par le territoire lors de la pose ou du déplacement.';
  switch (subject.kind) {
    case 'none':
      return { name: 'Aucune sélection', kind: '', sections: [{ label: '', rows: [], notes: ['Sélectionnez un objet ou une unité sur la carte.'] }], actions: [] };
    case 'obstacle': {
      const o = subject.obstacle;
      const info = describeDecor(o);
      const center = obstacleCenter(o);
      // Toujours entre 0 et 359 (un arrondi de 359,6° donnerait sinon 360).
      const degrees = ((Math.round((subject.rotationRad * 180) / Math.PI) % 360) + 360) % 360;
      return {
        name: info.presentation.name,
        kind: info.structure ? 'Structure décorative' : 'Décor',
        technicalId: o.treeModel ?? o.propModel ?? o.buildingModel ?? o.kind,
        sections: [
          {
            label: info.structure ? 'Structure' : 'Décor',
            rows: [
              ['Catégorie', info.category],
              ['Taille', info.presentation.size],
              ['Collision', info.presentation.blocking ? 'Bloquant' : 'Traversable'],
              ...(reserveOfObstacle(o) ? [['Réserve', reserveOfObstacle(o)!] as [string, string]] : []),
            ],
            notes: info.structure ? ['Aucun effet de jeu : simple obstacle.'] : [],
          },
          { label: 'Position', rows: [['X', formatCoord(center.x)], ['Z', formatCoord(center.z)]], notes: [] },
          { label: 'Rotation', rows: [['Angle', `${degrees}°`]], notes: [] },
        ],
        actions: ['rotate', 'delete'],
      };
    }
    case 'units': {
      const units = subject.units;
      if (units.length === 1) {
        const { unit, territory } = units[0]!;
        const rows: [string, string][] = [['Camp', teamName(unit.team)]];
        if (territory !== unit.team) rows.push(['Territoire actuel', teamName(territory)]);
        return {
          name: UNITS[unit.unitId]?.name ?? unit.unitId,
          kind: 'Unité du scénario',
          sections: [
            { label: 'Camp', rows, notes: [teamNote] },
            { label: 'Position', rows: [['X', formatCoord(unit.x)], ['Z', formatCoord(unit.z)]], notes: [] },
          ],
          actions: ['delete'],
        };
      }
      const byType = new Map<string, number>();
      for (const { unit } of units) byType.set(unit.unitId, (byType.get(unit.unitId) ?? 0) + 1);
      const players = units.filter((u) => u.unit.team === 'player').length;
      const enemies = units.length - players;
      const campRows: [string, string][] =
        players === 0 || enemies === 0 ? [['Camp', players > 0 ? 'Joueur' : 'Ennemi']] : [['Joueur', `${players}`], ['Ennemi', `${enemies}`]];
      const misplaced = units.filter((u) => u.territory !== u.unit.team).length;
      if (misplaced > 0) campRows.push(['Hors de leur territoire', `${misplaced}`]);
      return {
        name: `${units.length} unités sélectionnées`,
        kind: 'Unités du scénario',
        sections: [
          { label: 'Composition', rows: [...byType].map(([id, n]) => [UNITS[id]?.name ?? id, `×${n}`] as [string, string]), notes: [] },
          { label: 'Camp', rows: campRows, notes: [teamNote] },
        ],
        actions: ['delete'],
      };
    }
    case 'building': {
      const b = subject.building;
      const def = getBuilding(b.buildingId);
      return {
        name: def.displayName,
        kind: 'Bâtiment du scénario',
        technicalId: def.id,
        sections: [
          { label: 'Camp', rows: [['Camp', teamName(b.team)]], notes: [] },
          { label: 'Position', rows: [['X', formatCoord(b.x)], ['Z', formatCoord(b.z)]], notes: [] },
          {
            label: 'Emprise',
            rows: [['Taille', `${def.footprintTilesX ?? 1}×${def.footprintTilesZ ?? 1}`]],
            notes: ['Vrai bâtiment au niveau 1 dans « Tester le scénario » ; ignoré par le Mode survie.'],
          },
        ],
        actions: ['delete'],
      };
    }
    case 'wall': {
      const w = subject.wall;
      const type = getWallType(w.type);
      const length = wallLength(w);
      const segments = segmentWallLine(w, type.segmentLength).length;
      const gates = w.gates?.length ?? 0;
      return {
        name: type.displayName,
        kind: 'Mur du scénario',
        technicalId: w.type,
        sections: [
          { label: 'Tracé', rows: [['Longueur', `${formatCoord(length)} cases`], ['Segments', `${segments}`], ['Portes', `${gates}`]], notes: ['Ligne A → B, segmentée au chargement ; posée en Survie et dans « Tester le scénario ».'] },
          { label: 'Extrémités', rows: [['A', `${formatCoord(w.ax)} ; ${formatCoord(w.az)}`], ['B', `${formatCoord(w.bx)} ; ${formatCoord(w.bz)}`]], notes: [] },
        ],
        actions: ['delete'],
      };
    }
    case 'feature': {
      const f = subject.feature;
      if (f.kind === 'camp') {
        const kind = getCampKind(f.camp.kind);
        return {
          name: kind.shortName,
          kind: 'Camp neutre (objet de Survie)',
          technicalId: kind.id,
          sections: [
            { label: 'Camp', rows: [['Type', kind.name], ['Niveau', `${f.camp.level ?? 1}`], ['Gardes', `${kind.guards.length}`], ['Butin', 'coffre']], notes: ['Les gardes prennent le niveau du camp. Coffre, feu, tente, barils et décor suivent le camp.'] },
            { label: 'Position', rows: [['X', formatCoord(f.camp.x)], ['Z', formatCoord(f.camp.z)]], notes: ['Clic au sol : déplacer le camp entier (position validée).'] },
          ],
          fields: [{ id: 'campLevel', label: 'Niveau du camp', value: f.camp.level ?? 1, min: 1, max: 99 }],
          actions: ['delete'],
        };
      }
      return {
        name: 'Baril',
        kind: 'Objet destructible (Survie)',
        sections: [{ label: 'Baril', rows: [['X', formatCoord(f.destructible.x)], ['Z', formatCoord(f.destructible.z)]], notes: ['Indépendant : ne suit aucun camp. Clic au sol : déplacer.'] }],
        actions: ['delete'],
      };
    }
    case 'ballista':
      return {
        name: 'Départ Survie (Baliste)',
        kind: 'Objectif gameplay',
        sections: [
          { label: 'Camp', rows: [['Camp', 'Joueur']], notes: [] },
          { label: 'Position', rows: [['X', formatCoord(subject.x)], ['Z', formatCoord(subject.z)]], notes: [] },
          { label: 'Emprise', rows: [['Placement', '3×3']], notes: ['Position de la Baliste principale ; le Héros apparaît à côté. Clic au sol : déplacer (emprise plate, hors eau, loin des camps).'] },
        ],
        actions: [],
      };
  }
}

/** Etat d'affichage d'une categorie du catalogue (voir applyCatalogFilter). */
interface CatalogCategoryView {
  category: CatalogCategory;
  toggle: HTMLButtonElement;
  count: HTMLElement;
  body: HTMLElement;
  total: number;
  /** Ouverte hors recherche (bascule par l'utilisateur). */
  open: boolean;
  /** Ouverte pendant la recherche en cours (toutes le sont a chaque
   *  nouvelle recherche ; l'utilisateur peut en replier une). */
  openInSearch: boolean;
  sections: { header: HTMLElement | null; entries: { button: HTMLButtonElement; search: string }[] }[];
}

interface UnitAssetEntry {
  label: string;
  unitId: string;
}

/**
 * Bestiaire du jeu (voir data/units.ts) : une carte par unite REELLEMENT
 * jouable, construite dynamiquement depuis UNITS plutot qu'une liste codee en
 * dur — une nouvelle unite ajoutee a data/units.ts apparait ici sans toucher
 * a l'editeur (meme principe que "creer une unite = une entree dans
 * data/units.ts, rien d'autre", voir CLAUDE.md). Pas de camp choisi ici : la
 * couleur depend d'ou l'unite est posee sur le plateau (voir EditorUIHandlers
 * .onSelectUnit, EditorState.placeUnitAt) — demande explicite d'Antoine,
 * 2026-08-08, pour pouvoir composer des vagues d'ennemis directement dans
 * l'editeur et me renvoyer le JSON resultant.
 */
// Le Heros (2026-11-01) vient de la run (spawnHero, XP, recolte) : jamais
// pose depuis l'editeur.
const UNIT_ASSETS: UnitAssetEntry[] = Object.values(UNITS)
  .filter((def) => !def.neutral && def.id !== HERO_UNIT_ID)
  .map((def) => ({ label: def.name, unitId: def.id }));

/** Apparence des unites neutres du bestiaire (texte de fiche). */
const NEUTRAL_LOOKS: Readonly<Record<string, string>> = {
  maraudeur: 'Hache, bouclier rond en bois',
  ravageur: 'Deux haches',
  traqueur: 'Arc et carquois',
  feticheur: 'Robe, bâton à crâne',
  colosse: 'Casque à cornes, épaulières lourdes, marteau',
  razzieur: 'À cheval, lance légère, petit bouclier',
};

/**
 * Interface HTML/CSS de l'editeur, par-dessus le canvas (regle du projet,
 * jamais dessine dans la scene 3D) : asset browser a gauche, panneau
 * proprietes a droite, barre d'etat en bas. Etape 2 du chantier (voir
 * CLAUDE.md) — pas de miniatures pour l'instant (juste le nom, l'asset
 * browser prevoit deja la place pour en ajouter plus tard sans tout
 * reecrire), pas d'onglets Terrain/Gameplay/Environment (viendront avec
 * leurs outils respectifs).
 */
export class EditorUI {
  readonly root: HTMLElement;
  private readonly propertiesPanel: HTMLElement;
  private readonly propertiesBody: HTMLElement;
  /** Contenu actuellement affiche par le panneau (evite de reconstruire le
   *  DOM a chaque rafraichissement, par exemple pendant un glisser). */
  private propertiesKey = '';
  private readonly handlers: EditorUIHandlers;
  private readonly widthInput: HTMLInputElement;
  private readonly heightInput: HTMLInputElement;
  private readonly statusLine: HTMLElement;
  private readonly mapTitle: HTMLElement;
  private readonly mapName: HTMLElement;
  private readonly mapDirty: HTMLElement;
  // Elements qui bordent la zone libre du plateau (voir getViewportInsets).
  private readonly toolbar: HTMLElement;
  private readonly browser: HTMLElement;
  private readonly statusBar: HTMLElement;
  private readonly leftToggle: HTMLButtonElement;
  private readonly rightToggle: HTMLButtonElement;
  private leftCollapsed = false;
  private rightCollapsed = false;

  // Boutons d'outils, pour la mise en surbrillance de l'outil actif (voir
  // syncTool) — l'etat de l'outil reste celui d'EditorState.tool.
  private readonly selectButton: HTMLButtonElement;
  private readonly addGrassButton: HTMLButtonElement;
  private readonly addDirtButton: HTMLButtonElement;
  private readonly removeCellButton: HTMLButtonElement;
  private readonly raiseReliefButton: HTMLButtonElement;
  private readonly lowerReliefButton: HTMLButtonElement;
  private readonly cellReliefButtons = new Map<CellReliefOp, HTMLButtonElement>();
  /** Dernier refus d'un outil explicite de relief (ligne d'etat), ou null. */
  private cellReliefRefusal: string | null = null;
  private readonly reliefSizeButtons = new Map<ReliefBrushSize, HTMLButtonElement>();
  private readonly territoryButton: HTMLButtonElement;
  private readonly territoryValueButtons = new Map<TerritoryTeam | null, HTMLButtonElement>();
  private readonly surfaceButton: HTMLButtonElement;
  private readonly surfaceValueButtons = new Map<GroundTextureId | null, HTMLButtonElement>();
  private readonly surfaceSizeButtons = new Map<SurfaceBrushSize, HTMLButtonElement>();
  private readonly surfaceEdgeButtons = new Map<boolean, HTMLButtonElement>();
  /** Matieres recentes (G83) : dernieres surfaces choisies, la plus recente d'abord. */
  private readonly recentSurfaces: GroundTextureId[] = [];
  private readonly recentGrid = document.createElement('div');
  /** Apercu agrandi d'une matiere au survol de sa vignette (G83). */
  private readonly surfacePreview = document.createElement('div');
  private readonly forestButton: HTMLButtonElement;
  private readonly forestEraseButton: HTMLButtonElement;
  private readonly forestTypeButtons = new Map<ForestTreeTypeId, HTMLButtonElement>();
  private readonly forestDensityButtons = new Map<ForestDensity, HTMLButtonElement>();
  private readonly forestSizeButtons = new Map<ForestBrushSize, HTMLButtonElement>();
  /** Surface que reprend le bouton "Peindre la surface" : la derniere choisie. */
  private surfaceValue: GroundTextureId | null = 'herbe-classique';
  private readonly unitCards = new Map<string, HTMLButtonElement>();
  private readonly buildingCards = new Map<string, HTMLButtonElement>();
  /** Cartes du groupe « Murs » : `<famille>:line` et `<famille>:gate`. */
  private readonly wallCards = new Map<string, HTMLButtonElement>();
  /** Graine de la generation procedurale (2026-11-03). */
  private readonly seedInput = document.createElement('input');
  /** Multiplicateur de surface de l'apercu de la survie (2026-11-18, `?worldArea` en jeu). */
  private readonly areaInput = document.createElement('input');
  /** Biome du monde genere (G83, data/biomes.ts) : reference G79 (vide), automatique ou un biome. */
  private readonly biomeSelect = document.createElement('select');
  /** Richesse du monde genere (2026-11-18, G56) : panneau a trois curseurs a crans (bois, pierre,
   *  or ; paliers 1 a 5), ouvert par le bouton « Richesse » de la barre ; sert a « Aperçu survie »
   *  et a « Générer ». `previewShown` : parametres du monde affiche par l'apercu, ou null. */
  private readonly richnessPanel = document.createElement('div');
  private readonly richnessButton = document.createElement('button');
  private readonly richnessInputs = new Map<keyof SurvivalRichness, HTMLInputElement>();
  private readonly richnessValues = new Map<keyof SurvivalRichness, HTMLElement>();
  private readonly richnessNote = document.createElement('div');
  private readonly previewLink = document.createElement('input');
  private worldOptions: EssaiMonde | undefined = essaiMonde({ monde: mondeDeLAdresse(new URLSearchParams(location.search)) });
  private previewShown: { seed: number; area: number; richness: SurvivalRichness; link: string } | null = null;
  /** Bandeau de l'apercu (titre et actions) et ecran de chargement. */
  private readonly previewBar = document.createElement('div');
  private readonly previewTitle = document.createElement('div');
  private previewMode = false;
  /** Petit panneau d'informations de la carte generee. */
  private readonly generationInfo = document.createElement('div');
  /** Cartes du groupe « Survie » (tas, baril). */
  private readonly featureCards = new Map<EditorFeatureTemplate, HTMLButtonElement>();
  private readonly assetCards = new Map<PlacementTemplate, { button: HTMLButtonElement; label: string }>();
  /** Camp que reprend le bouton "Peindre le territoire" : le dernier choisi. */
  private territoryValue: TerritoryTeam | null = 'player';
  private activeButtons: HTMLButtonElement[] = [];
  /** Dernier outil et derniere selection recus par syncTool. */
  private lastTool: EditorTool = { type: 'select' };
  private lastSelection: EditorSelection = null;
  /** Pinceau de relief sur la position survolee (main.ts) : changement de
   *  niveau, raison du refus, cases comblees par une liaison diagonale. */
  private reliefBrushInfo: { levels: string; refusal: string | null; bridged: number } | null = null;
  private testMode = false;
  /** Catalogue des decors : recherche et categories repliables (E2). Le
   *  filtrage ne touche qu'au DOM du catalogue. */
  private readonly searchInput: HTMLInputElement;
  private readonly catalogEmpty: HTMLElement;
  private readonly catalogViews: CatalogCategoryView[] = [];

  constructor(handlers: EditorUIHandlers) {
    this.handlers = handlers;
    this.root = document.createElement('div');
    this.root.className = 'editor-ui';
    this.root.style.display = 'none';

    const toolbar = document.createElement('div');
    toolbar.className = 'editor-toolbar';
    this.toolbar = toolbar;
    const exitButton = document.createElement('button');
    exitButton.type = 'button';
    exitButton.className = 'editor-button';
    exitButton.textContent = '← Retour au menu';
    exitButton.addEventListener('click', handlers.onExit);
    toolbar.appendChild(exitButton);

    const newButton = document.createElement('button');
    newButton.type = 'button';
    newButton.className = 'editor-button';
    newButton.textContent = 'Nouvelle carte';
    newButton.addEventListener('click', handlers.onNewMap);
    toolbar.appendChild(newButton);

    // Generation procedurale (2026-11-03) : graine, Generer, Nouvelle graine.
    const seedLabel = document.createElement('label');
    seedLabel.className = 'editor-seed';
    seedLabel.textContent = 'Graine ';
    this.seedInput.type = 'number';
    this.seedInput.min = '0';
    this.seedInput.step = '1';
    this.seedInput.className = 'editor-seed-input';
    this.seedInput.value = '12345';
    this.seedInput.title = 'Graine du générateur de la Survie : même graine = même carte';
    seedLabel.appendChild(this.seedInput);
    toolbar.appendChild(seedLabel);
    const generateButton = document.createElement('button');
    generateButton.type = 'button';
    generateButton.className = 'editor-button editor-generate';
    generateButton.textContent = 'Générer';
    generateButton.title = 'Remplace la carte éditée par la carte procédurale de cette graine (vrai générateur de la Survie)';
    generateButton.addEventListener('click', () => {
      const seed = Number(this.seedInput.value);
      if (Number.isInteger(seed) && seed >= 0) handlers.onGenerateProcedural(seed >>> 0, this.richness());
    });
    toolbar.appendChild(generateButton);
    const rerollButton = document.createElement('button');
    rerollButton.type = 'button';
    rerollButton.className = 'editor-button editor-new-seed';
    rerollButton.textContent = 'Nouvelle graine';
    rerollButton.title = 'Tire une graine au hasard et génère';
    rerollButton.addEventListener('click', () => {
      const seed = Math.floor(Math.random() * 1_000_000);
      this.seedInput.value = String(seed);
      this.refreshRichness();
      handlers.onGenerateProcedural(seed, this.richness());
    });
    toolbar.appendChild(rerollButton);
    // Apercu de la survie (2026-11-18) : meme graine, multiplicateur de surface, lecture seule.
    const areaLabel = document.createElement('label');
    areaLabel.className = 'editor-seed';
    areaLabel.textContent = 'Surface ×';
    this.areaInput.type = 'number';
    this.areaInput.min = '1';
    this.areaInput.max = '32';
    this.areaInput.step = '1';
    this.areaInput.className = 'editor-area-input';
    // Format standard des nouveaux mondes (2026-11-18, G55 : ×20) ; 1 : carte de reference.
    this.areaInput.value = String(SURVIVAL_STANDARD_AREA);
    this.areaInput.title = `Multiplicateur de surface du monde de la Survie (${SURVIVAL_STANDARD_AREA} : format standard ; 1 : carte de référence)`;
    areaLabel.appendChild(this.areaInput);
    toolbar.appendChild(areaLabel);
    this.seedInput.addEventListener('input', () => this.refreshRichness());
    this.areaInput.addEventListener('input', () => this.refreshRichness());
    // Richesse (2026-11-18, G56) : bouton de la barre (resume B/P/O) et panneau a trois curseurs ; depuis G83, le
    // choix du biome est dans ce panneau (dans la barre, il la faisait deborder a 1280 px de large).
    this.richnessButton.type = 'button';
    this.richnessButton.className = 'editor-button editor-richness-toggle';
    this.richnessButton.title = 'Richesse du monde généré en bois, pierre et or (cinq paliers) et biome : ouvre ou ferme les réglages';
    this.richnessButton.addEventListener('click', () => {
      this.richnessPanel.hidden = !this.richnessPanel.hidden;
      this.placeRichnessPanel();
    });
    toolbar.appendChild(this.richnessButton);
    this.buildRichnessPanel();
    const previewButton = document.createElement('button');
    previewButton.type = 'button';
    previewButton.className = 'editor-button editor-preview-survival';
    previewButton.textContent = 'Aperçu survie';
    previewButton.title = 'Ouvre en lecture seule le monde exact d’une partie de Survie avec cette graine et cette surface, entièrement révélé';
    previewButton.addEventListener('click', () => {
      const seed = Number(this.seedInput.value);
      const area = Number(this.areaInput.value);
      if (Number.isFinite(seed) && seed >= 0 && Number.isFinite(area)) handlers.onPreviewSurvival(Math.floor(seed) >>> 0, area, this.richness());
    });
    toolbar.appendChild(previewButton);
    const globalButton = document.createElement('button');
    globalButton.type = 'button';
    globalButton.className = 'editor-button editor-global-view editor-edit-only';
    globalButton.textContent = 'Vue globale';
    globalButton.title = 'Cadre toute la carte (puis zoom normal à la molette)';
    globalButton.addEventListener('click', handlers.onGlobalView);
    toolbar.appendChild(globalButton);

    const saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.className = 'editor-button editor-edit-only';
    saveButton.textContent = 'Enregistrer';
    saveButton.addEventListener('click', handlers.onSave);
    toolbar.appendChild(saveButton);

    const loadButton = document.createElement('button');
    loadButton.type = 'button';
    loadButton.className = 'editor-button';
    loadButton.textContent = 'Charger une carte';
    const loadInput = document.createElement('input');
    loadInput.type = 'file';
    loadInput.accept = '.json,application/json';
    loadInput.style.display = 'none';
    loadInput.addEventListener('change', () => {
      const file = loadInput.files?.[0];
      if (file) handlers.onLoad(file);
      loadInput.value = '';
    });
    loadButton.addEventListener('click', () => {
      if (handlers.onRequestLoad()) loadInput.click();
    });
    toolbar.appendChild(loadButton);
    toolbar.appendChild(loadInput);

    const testButton = document.createElement('button');
    testButton.type = 'button';
    testButton.className = 'editor-button editor-edit-only';
    testButton.textContent = 'Tester le scénario';
    testButton.addEventListener('click', handlers.onTestScenario);
    toolbar.appendChild(testButton);

    const title = document.createElement('span');
    title.className = 'editor-toolbar-title editor-toolbar-title--main';
    // Nom de la carte et etat "non enregistre" (voir setMapStatus).
    this.mapName = document.createElement('span');
    this.mapName.className = 'editor-map-name';
    this.mapDirty = document.createElement('span');
    this.mapDirty.className = 'editor-map-dirty';
    this.mapDirty.textContent = ' • non enregistré';
    this.mapDirty.hidden = true;
    title.append('Éditeur de maps · ', this.mapName, this.mapDirty);
    this.mapTitle = title;
    toolbar.appendChild(title);
    this.root.appendChild(toolbar);
    // Informations de la carte generee (2026-11-03), sous la barre d'outils.
    this.generationInfo.className = 'editor-generation-info';
    this.generationInfo.hidden = true;
    this.root.appendChild(this.generationInfo);
    this.root.appendChild(this.richnessPanel);
    // Apercu de la survie (2026-11-18) : bandeau (titre, actions) et ecran de chargement.
    this.previewBar.className = 'editor-preview-bar';
    this.previewBar.hidden = true;
    this.previewTitle.className = 'editor-preview-title';
    const previewButtons = document.createElement('div');
    previewButtons.className = 'editor-preview-actions';
    for (const [label, cls, onClick, title] of [
      ['Vue entière', 'editor-preview-frame', handlers.onPreviewFrame, 'Cadre toute la carte, vue haute (Espace)'],
      ['Centrer sur le camp', 'editor-preview-camp', handlers.onPreviewCamp, 'Revient au village, à hauteur de jeu'],
      ['Quitter l’aperçu', 'editor-preview-close', handlers.onPreviewClose, 'Revient à une carte vierge éditable'],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `editor-button ${cls}`;
      b.textContent = label;
      b.title = title;
      b.addEventListener('click', (event) => {
        onClick();
        if (event.detail > 0) b.blur();
      });
      previewButtons.appendChild(b);
    }
    // Lien de partie du monde affiche (graine, surface, paliers) : champ en lecture seule, selectionne au clic.
    const linkRow = document.createElement('label');
    linkRow.className = 'editor-preview-link';
    linkRow.textContent = 'Lien de partie ';
    this.previewLink.type = 'text';
    this.previewLink.readOnly = true;
    this.previewLink.title = 'Ouvre une partie de Survie dans ce même monde (même graine, même surface, mêmes paliers)';
    this.previewLink.addEventListener('focus', () => this.previewLink.select());
    linkRow.appendChild(this.previewLink);
    this.previewBar.append(this.previewTitle, linkRow, previewButtons);
    this.root.appendChild(this.previewBar);

    const browser = document.createElement('div');
    browser.className = 'editor-asset-browser';
    browser.id = 'editor-catalog-panel';
    this.browser = browser;

    // Outil Selection : toujours visible (colle en haut de la colonne, meme
    // quand le catalogue defile). Echap et clic droit y ramenent aussi.
    const pinned = document.createElement('div');
    pinned.className = 'editor-tools-pinned';
    this.selectButton = this.toolCard('Sélection', handlers.onSelectSelectTool);
    this.selectButton.title = 'V';
    pinned.appendChild(this.selectButton);
    browser.appendChild(pinned);

    // Carte : taille du plateau et cases de terrain (outils repetables).
    browser.appendChild(this.groupHeader('Carte'));
    browser.appendChild(this.categoryHeader('Taille'));
    const sizeRow = document.createElement('div');
    sizeRow.className = 'editor-size-row';
    this.widthInput = document.createElement('input');
    this.widthInput.type = 'number';
    this.widthInput.min = '1';
    this.widthInput.className = 'editor-size-input';
    this.widthInput.setAttribute('aria-label', 'Largeur');
    const sizeSeparator = document.createElement('span');
    sizeSeparator.className = 'editor-size-separator';
    sizeSeparator.textContent = '×';
    this.heightInput = document.createElement('input');
    this.heightInput.type = 'number';
    this.heightInput.min = '1';
    this.heightInput.className = 'editor-size-input';
    this.heightInput.setAttribute('aria-label', 'Hauteur');
    const applySizeButton = document.createElement('button');
    applySizeButton.type = 'button';
    applySizeButton.className = 'editor-button';
    applySizeButton.textContent = 'Appliquer';
    applySizeButton.addEventListener('click', () => {
      const width = parseInt(this.widthInput.value, 10);
      const height = parseInt(this.heightInput.value, 10);
      if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
        handlers.onResizeMap(width, height);
      }
    });
    sizeRow.append(this.widthInput, sizeSeparator, this.heightInput, applySizeButton);
    browser.appendChild(sizeRow);
    browser.appendChild(this.categoryHeader('Cases'));
    this.addGrassButton = this.toolCard('+ Case (Herbe)', () => handlers.onSelectAddCellTool('grass'));
    this.addDirtButton = this.toolCard('+ Case (Terre)', () => handlers.onSelectAddCellTool('dirt'));
    this.removeCellButton = this.toolCard('− Supprimer case', handlers.onSelectRemoveCellTool);
    this.removeCellButton.classList.add('editor-asset-card--danger');
    browser.append(this.addGrassButton, this.addDirtButton, this.removeCellButton);
    // Relief 2.5D (config/terrainElevation.ts) : la sculpture est la seule
    // facon de modeler le terrain ; pentes et coins sont automatiques.
    browser.appendChild(this.categoryHeader('Relief'));
    const levels = `Niveaux ${TERRAIN_LEVEL_MIN}–${TERRAIN_LEVEL_MAX} · pentes et coins automatiques · case occupée : relief verrouillé`;
    this.raiseReliefButton = this.toolCard('+1 Surélever', () => handlers.onSelectReliefBrushTool(1));
    this.lowerReliefButton = this.toolCard('−1 Abaisser', () => handlers.onSelectReliefBrushTool(-1));
    this.raiseReliefButton.title = levels;
    this.lowerReliefButton.title = levels;
    browser.append(this.raiseReliefButton, this.lowerReliefButton);
    // Outils explicites d'une case (restaures le 2026-11-01, en complement
    // des pinceaux) : meme modele de relief, sans autotuilage.
    for (const [op, label, hint] of [
      ['raise', 'Monter une case', 'Clic : la case monte d’un niveau (plat), sans pentes automatiques : marche ou falaise'],
      ['lower', 'Descendre une case', 'Clic : la case descend d’un niveau (plat) ; une pente devient le plat de son pied'],
      ['slope', 'Pente', 'Glisser dans le sens de la montée (ou clic : vers la seule voisine plus haute) : pente du niveau de la case au suivant'],
    ] as const) {
      const button = this.toolCard(label, () => handlers.onSelectCellReliefTool(op));
      button.title = `${hint} · ${levels}`;
      this.cellReliefButtons.set(op, button);
      browser.appendChild(button);
    }
    // Taille : une seule selection pour +1 et -1.
    const brushSizeRow = document.createElement('div');
    brushSizeRow.className = 'editor-segmented';
    const sizeLabel = document.createElement('span');
    sizeLabel.className = 'editor-segmented-label';
    sizeLabel.textContent = 'Taille';
    brushSizeRow.appendChild(sizeLabel);
    for (const size of [1, 4] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'editor-segment';
      button.textContent = `${size}×${size}`;
      button.addEventListener('click', () => handlers.onSelectReliefBrushSize(size));
      this.reliefSizeButtons.set(size, button);
      brushSizeRow.appendChild(button);
    }
    browser.appendChild(brushSizeRow);
    this.setReliefBrushSize(4);

    // Surface : habillage VISUEL du dessus des cases (config/groundSurfaces.ts),
    // independant du relief et du gameplay. UN outil, une taille, une valeur.
    browser.appendChild(this.groupHeader('Surface'));
    this.surfaceButton = this.toolCard('Peindre la surface', () => handlers.onSelectSurfaceTool(this.surfaceValue));
    this.surfaceButton.title = 'Visuel uniquement : dessus des cases, flancs inchangés · ni hauteur, ni trajets, ni territoire · se peint sous les objets';
    browser.appendChild(this.surfaceButton);
    const surfaceSizeRow = document.createElement('div');
    surfaceSizeRow.className = 'editor-segmented';
    const surfaceSizeLabel = document.createElement('span');
    surfaceSizeLabel.className = 'editor-segmented-label';
    surfaceSizeLabel.textContent = 'Taille';
    surfaceSizeRow.appendChild(surfaceSizeLabel);
    for (const size of SURFACE_BRUSH_SIZES) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'editor-segment';
      button.textContent = String(size);
      button.title = `Pinceau de ${size} × ${size} cases${size >= 8 ? ' (disque : grandes étendues)' : size === 1 ? ' (retouches précises)' : ''}`;
      button.addEventListener('click', () => handlers.onSelectSurfaceBrushSize(size));
      this.surfaceSizeButtons.set(size, button);
      surfaceSizeRow.appendChild(button);
    }
    browser.appendChild(surfaceSizeRow);
    this.setSurfaceBrushSize(4);
    // Bord du pinceau (G83) : net, ou naturel (bord irregulier, transitions organiques entre matieres).
    const edgeRow = document.createElement('div');
    edgeRow.className = 'editor-segmented';
    const edgeLabel = document.createElement('span');
    edgeLabel.className = 'editor-segmented-label';
    edgeLabel.textContent = 'Bord';
    edgeRow.appendChild(edgeLabel);
    for (const [natural, label, hint] of [[false, 'Net', 'Carré plein (disque à partir de 8)'], [true, 'Naturel', 'Bord irrégulier : le contour se fond dans la matière voisine (à partir de 4)']] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'editor-segment';
      button.textContent = label;
      button.title = hint;
      button.addEventListener('click', () => handlers.onSelectSurfaceEdge(natural));
      this.surfaceEdgeButtons.set(natural, button);
      edgeRow.appendChild(button);
    }
    browser.appendChild(edgeRow);
    this.setSurfaceEdge(false);
    // Matieres recentes (G83) : un clic pour revenir a une surface deja utilisee ; Alt + clic sur la carte : pipette.
    this.recentGrid.className = 'editor-surface-grid editor-surface-recent';
    browser.append(this.subcategoryHeader('Récentes · Alt + clic sur la carte : pipette'), this.recentGrid);
    this.surfacePreview.className = 'editor-surface-preview';
    this.surfacePreview.hidden = true;
    document.body.appendChild(this.surfacePreview);
    // `?groundLook=living` et `rich` (render/groundLook.ts) : palette simplifiee
    // (une herbe, deux de ses etats, une terre, puis le catalogue elargi),
    // vignettes de la matiere rendue ;
    // les autres surfaces restent valides dans les cartes, sans etre proposees.
    const living = groundLookIsLiving();
    const defaultGrid = document.createElement('div');
    defaultGrid.className = 'editor-surface-grid';
    defaultGrid.appendChild(this.surfaceSwatch(null, 'Par défaut', living ? groundSwatchUrl('grass') : 'ground_grass.png', 'Efface la peinture : la case reprend la surface par défaut du jeu (rien n’est enregistré).'));
    browser.appendChild(defaultGrid);
    if (living) {
      const grid = document.createElement('div');
      grid.className = 'editor-surface-grid';
      for (const entry of GROUND_SURFACE_PALETTE) grid.appendChild(this.surfaceSwatch(entry.id, entry.label, groundSwatchUrl(entry.id), entry.hint));
      browser.appendChild(grid);
      // Eau : toutes ses variantes (WATER_SURFACE_IDS), section a part.
      browser.appendChild(this.subcategoryHeader('Eau'));
      const water = document.createElement('div');
      water.className = 'editor-surface-grid';
      for (const id of WATER_SURFACE_IDS) water.appendChild(this.surfaceSwatch(id, surfaceLabel(id), groundSwatchUrl(id), WATER_HINT));
      // Gue (G83) : eau peu profonde, praticable a pied.
      water.appendChild(this.surfaceSwatch('eau-gue', 'Gué', groundSwatchUrl('eau-gue'), FORD_HINT));
      browser.appendChild(water);
      // Matieres (2026-11-24, G82 ; familles G83) : par famille, en cartes plus grandes (vignette recadree a l'echelle
      // du jeu, nom dessous) ; au survol, apercu agrandi (motif entier, nom, famille, identifiant).
      for (const section of GROUND_MATIERE_SECTIONS) {
        browser.appendChild(this.subcategoryHeader(section.label));
        const grid = document.createElement('div');
        grid.className = 'editor-surface-grid editor-matiere-grid';
        for (const id of section.ids) {
          const t = GROUND_TEXTURES.find((v) => v.id === id)!;
          const card = this.surfaceSwatch(id, t.short, groundSwatchUrl(id, { px: 112, crop: 0.625 }), `${t.label} : matière peinte (visuel uniquement)`);
          card.classList.add('editor-matiere-card');
          this.attachSurfacePreview(card, id, section.label);
          grid.appendChild(card);
        }
        browser.appendChild(grid);
      }
    }
    for (const category of living ? [] : GROUND_TEXTURE_CATEGORIES) {
      browser.appendChild(this.subcategoryHeader(category.label));
      const grid = document.createElement('div');
      grid.className = 'editor-surface-grid';
      for (const t of GROUND_TEXTURES) {
        if (t.category !== category.id) continue;
        const hint = t.id === 'terre-strates' ? 'Conçue pour les flancs de falaise : sur le dessus d’une case, elle forme des rayures.' : isWaterSurface(t.id) ? WATER_HINT : t.label;
        grid.appendChild(this.surfaceSwatch(t.id, t.short, `${groundTextureDir(t)}/${t.file}`, hint, 'nearest' in t && t.nearest));
      }
      browser.appendChild(grid);
    }

    // Foret : pinceau d'arbres-decors (editor/forestBrush.ts) et sa gomme.
    browser.appendChild(this.groupHeader('Forêt'));
    this.forestButton = this.toolCard('Pinceau Forêt', () => handlers.onSelectForestTool(false));
    this.forestButton.title = 'Clic / glisser : plante des arbres (décors traversables) en groupes naturels, jamais sur l’eau, une unité, un bâtiment ou la Baliste';
    browser.appendChild(this.forestButton);
    this.forestEraseButton = this.toolCard('Gomme à arbres', () => handlers.onSelectForestTool(true));
    this.forestEraseButton.title = 'Clic / glisser : retire les arbres des cases survolées (Suppr reste possible sur une sélection)';
    browser.appendChild(this.forestEraseButton);
    browser.appendChild(this.segmentRow('Type', FOREST_TREE_TYPES.map((t) => ({ value: t.id, label: t.label })), this.forestTypeButtons, (v) => handlers.onSelectForestTreeType(v)));
    browser.appendChild(this.segmentRow('Taille', FOREST_BRUSH_SIZES.map((v) => ({ value: v, label: String(v) })), this.forestSizeButtons, (v) => handlers.onSelectForestSize(v)));
    browser.appendChild(this.segmentRow('Densité', FOREST_DENSITIES.map((d) => ({ value: d.id, label: d.label })), this.forestDensityButtons, (v) => handlers.onSelectForestDensity(v)));

    // Territoire : UN outil (le pinceau) et une valeur (le camp peint).
    browser.appendChild(this.groupHeader('Territoire'));
    this.territoryButton = this.toolCard('Peindre le territoire', () => handlers.onSelectTerritoryTool(this.territoryValue));
    this.territoryButton.title = 'Bleu : unités joueur · Rouge : unités ennemies · Neutre : aucune unité · Baliste : 3×3 en territoire joueur';
    browser.appendChild(this.territoryButton);
    const segmented = document.createElement('div');
    segmented.className = 'editor-segmented';
    for (const [label, team] of [
      ['Joueur', 'player'],
      ['Ennemi', 'enemy'],
      ['Neutre', null],
    ] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'editor-segment';
      const swatch = document.createElement('span');
      swatch.className = 'editor-swatch';
      if (team) swatch.style.background = `#${teamColor(team).toString(16).padStart(6, '0')}`;
      else swatch.classList.add('editor-swatch--neutral');
      button.append(swatch, label);
      button.addEventListener('click', () => handlers.onSelectTerritoryTool(team));
      this.territoryValueButtons.set(team, button);
      segmented.appendChild(button);
    }
    browser.appendChild(segmented);

    browser.appendChild(this.groupHeader('Unités'));
    browser.appendChild(this.categoryHeader('Bestiaire'));
    browser.appendChild(this.subcategoryHeader('Humains'));
    for (const unit of UNIT_ASSETS) browser.appendChild(this.unitAssetCard(unit, handlers.onSelectUnit));
    browser.appendChild(this.neutralBestiary(handlers.onSelectUnit));

    // Batiments GAMEPLAY du scenario (jamais des decors) : ceux qu'un joueur
    // peut construire, lus dans data/buildings.ts. La Baliste garde son outil
    // dedie (unique, toujours presente, MapDef.ballista).
    // Groupe de chaque construction : BuildingDef.editorGroup, « Bâtiments »
    // par defaut, dans l'ordre des donnees.
    const buildingGroups = new Map<string, string[]>();
    for (const buildingId of listBuyableBuildingIds()) {
      const group = getBuilding(buildingId).editorGroup ?? 'Bâtiments';
      buildingGroups.set(group, [...(buildingGroups.get(group) ?? []), buildingId]);
    }
    for (const [group, ids] of buildingGroups) {
      browser.appendChild(this.groupHeader(group));
      for (const buildingId of ids) browser.appendChild(this.buildingAssetCard(buildingId, handlers.onSelectBuilding));
    }
    // Murs V2 (data/walls.ts) : trace A -> B et porte, memes regles qu'en jeu.
    // Elements de carte Survie (2026-11-03) : Depart Survie, camps (un par
    // type de data/camps.ts) et baril. Les petits tas de bois et de pierre sont retires (2026-11-23, G69).
    browser.appendChild(this.groupHeader('Survie'));
    const survivalCards: [EditorFeatureTemplate, string, string][] = [
      ['start', 'Départ Survie', 'Position de la Baliste principale (le Héros apparaît à côté). Un seul par carte : un nouveau placement remplace l’ancien.'],
      ...Object.values(CAMP_KINDS).map((kind): [EditorFeatureTemplate, string, string] => [`camp:${kind.id}`, kind.shortName, `${kind.name} : ${kind.guards.length} gardes, coffre. Clairière plate de ${CAMP_KINDS[kind.id]!.layout === 'large' ? '7' : '7'} cases, loin de l’eau, des camps et du Départ.`]),
      ['barrel', 'Baril', ''],
    ];
    for (const [template, label, title] of survivalCards) {
      const card = this.toolCard(label, () => handlers.onSelectFeatureTool(template));
      if (title) card.title = title;
      this.featureCards.set(template, card);
      browser.appendChild(card);
    }
    browser.appendChild(this.groupHeader('Murs'));
    for (const type of Object.values(WALL_TYPES)) {
      const line = this.toolCard(type.displayName, () => handlers.onSelectWallTool(type.id, false));
      line.title = 'Clic : point A · second clic : point B';
      this.wallCards.set(`${type.id}:line`, line);
      browser.appendChild(line);
      const gate = this.toolCard(`Porte — ${type.displayName.toLowerCase()}`, () => handlers.onSelectWallTool(type.id, true));
      gate.title = 'Clic sur un segment : il devient une porte';
      this.wallCards.set(`${type.id}:gate`, gate);
      browser.appendChild(gate);
    }

    // Obstacles / structures : seuls objets poses qui bloquent.
    browser.appendChild(this.groupHeader('Obstacles / structures'));
    for (const category of OBSTACLE_CATALOG) browser.appendChild(this.catalogCategory(category, handlers.onSelectTemplate));

    // Decors (E2) : purement visuels, traversables, suivent le relief.
    // Recherche (decors et obstacles) + categories repliables.
    browser.appendChild(this.groupHeader('Décors'));
    this.searchInput = document.createElement('input');
    this.searchInput.type = 'search';
    this.searchInput.className = 'editor-search';
    this.searchInput.placeholder = 'Rechercher un décor…';
    this.searchInput.setAttribute('aria-label', 'Rechercher un décor');
    this.searchInput.addEventListener('input', () => {
      for (const view of this.catalogViews) view.openInSearch = true;
      this.applyCatalogFilter();
    });
    browser.appendChild(this.searchInput);
    for (const category of DECOR_CATALOG) browser.appendChild(this.catalogCategory(category, handlers.onSelectTemplate));
    this.catalogEmpty = document.createElement('div');
    this.catalogEmpty.className = 'editor-catalog-empty';
    this.catalogEmpty.hidden = true;
    browser.appendChild(this.catalogEmpty);
    this.applyCatalogFilter();
    this.root.appendChild(browser);

    // Proprietes (E3) : panneau toujours present, contenu selon la selection
    // (voir showProperties).
    this.propertiesPanel = document.createElement('div');
    this.propertiesPanel.className = 'editor-properties';
    this.propertiesPanel.id = 'editor-properties-panel';
    const propertiesTitle = document.createElement('div');
    propertiesTitle.className = 'editor-properties-title';
    propertiesTitle.textContent = 'Propriétés';
    this.propertiesPanel.appendChild(propertiesTitle);
    this.propertiesBody = document.createElement('div');
    this.propertiesBody.className = 'editor-properties-body';
    this.propertiesPanel.appendChild(this.propertiesBody);
    this.root.appendChild(this.propertiesPanel);
    this.hideProperties();

    // Ligne d'etat CONTEXTUELLE : outil actif et gestes utiles (voir
    // syncTool), ou le test du scenario (voir setTestMode).
    const status = document.createElement('div');
    status.className = 'editor-status';
    this.statusLine = document.createElement('div');
    status.appendChild(this.statusLine);
    this.root.appendChild(status);
    this.statusBar = status;

    // Repli des panneaux lateraux (E6) : un chevron discret au bord
    // interieur de chaque panneau, qui reste a l'ecran une fois le panneau
    // replie. Le panneau reste dans le DOM (contenu et selection conserves).
    this.leftToggle = this.panelToggle('editor-catalog-panel', 'editor-panel-toggle--left', () => this.setPanelCollapsed('left', !this.leftCollapsed));
    this.rightToggle = this.panelToggle('editor-properties-panel', 'editor-panel-toggle--right', () => this.setPanelCollapsed('right', !this.rightCollapsed));
    this.syncPanelToggles();

    document.body.appendChild(this.root);
  }

  /** Replie ou deplie un panneau lateral ; le plateau recupere l'espace
   *  (voir main.ts, onLayoutChange). */
  setPanelCollapsed(side: 'left' | 'right', collapsed: boolean): void {
    if (side === 'left') this.leftCollapsed = collapsed;
    else this.rightCollapsed = collapsed;
    this.syncPanelToggles();
    this.handlers.onLayoutChange();
  }

  /** Marges (pixels CSS) entre les bords de la fenetre et la zone libre du
   *  plateau, mesurees sur le DOM : barre du haut, ligne d'etat et panneaux
   *  ouverts. A n'appeler que lorsque l'editeur est affiche. */
  getViewportInsets(): { top: number; right: number; bottom: number; left: number } {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Apercu de la survie : panneaux lateraux masques (leur rectangle est vide).
    return {
      top: Math.max(this.toolbar.getBoundingClientRect().bottom, 0),
      bottom: Math.max(h - this.statusBar.getBoundingClientRect().top, 0),
      left: this.leftCollapsed || this.previewMode ? 0 : Math.max(this.browser.getBoundingClientRect().right, 0),
      right: this.rightCollapsed || this.previewMode ? 0 : Math.max(w - this.propertiesPanel.getBoundingClientRect().left, 0),
    };
  }

  private panelToggle(controls: string, modifier: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `editor-panel-toggle ${modifier}`;
    button.setAttribute('aria-controls', controls);
    button.addEventListener('click', (event) => {
      onClick();
      // Clic souris : le focus ne reste pas sur le chevron, sinon Espace
      // (reinitialisation de la camera) le reactiverait aussitot. Au
      // clavier (detail = 0), le focus reste pour enchainer.
      if (event.detail > 0) button.blur();
    });
    this.root.appendChild(button);
    return button;
  }

  private syncPanelToggles(): void {
    this.root.classList.toggle('editor-ui--left-collapsed', this.leftCollapsed);
    this.root.classList.toggle('editor-ui--right-collapsed', this.rightCollapsed);
    const sync = (button: HTMLButtonElement, collapsed: boolean, panel: string, open: string, close: string) => {
      button.textContent = collapsed ? open : close;
      button.setAttribute('aria-expanded', String(!collapsed));
      const label = `${collapsed ? 'Afficher' : 'Masquer'} ${panel}`;
      button.title = label;
      button.setAttribute('aria-label', label);
    };
    sync(this.leftToggle, this.leftCollapsed, 'le catalogue', '›', '‹');
    sync(this.rightToggle, this.rightCollapsed, 'les propriétés', '‹', '›');
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? '' : 'none';
    this.syncBodyClass();
  }

  /** Interface complete de l'editeur affichee (hors test) : l'aide de debug
   *  du jeu, en bas a gauche, ne depasse pas sous un panneau replie. */
  private syncBodyClass(): void {
    document.body.classList.toggle('editor-layout', this.root.style.display !== 'none' && !this.testMode);
  }

  /** Nom de la carte et etat "non enregistré" dans la barre du haut. */
  setMapStatus(name: string, dirty: boolean): void {
    if (this.mapName.textContent !== name) this.mapName.textContent = name;
    if (this.mapDirty.hidden !== !dirty) this.mapDirty.hidden = !dirty;
    const label = dirty ? `${name} — modifications non enregistrées` : `${name} — enregistrée`;
    this.mapTitle.title = label;
    this.mapTitle.setAttribute('aria-label', `Éditeur de maps · ${label}`);
  }

  /** Reflete l'outil actif (EditorState.tool) : surbrillance du bouton
   *  correspondant et ligne d'etat contextuelle. Appele apres chaque
   *  rafraichissement de l'editeur (voir main.ts, refreshEditorObjects). */
  syncTool(tool: EditorTool, selection: EditorSelection): void {
    this.lastTool = tool;
    this.lastSelection = selection;
    if (this.testMode) return;
    if (tool.type === 'paint-territory') this.territoryValue = tool.team;
    if (tool.type === 'paint-surface') this.surfaceValue = tool.surface;
    const active: HTMLButtonElement[] = [];
    let status: string;
    switch (tool.type) {
      case 'select':
        active.push(this.selectButton);
        status = selectStatus(selection);
        break;
      case 'place-unit': {
        const card = this.unitCards.get(tool.unitId);
        if (card) active.push(card);
        status = `Outil : Unité — ${UNITS[tool.unitId]?.name ?? tool.unitId} · Clic : poser (l'outil reste actif ; camp = territoire de la case, neutre interdit) · Clic droit ou Échap : Sélection`;
        break;
      }
      case 'place-building': {
        const card = this.buildingCards.get(tool.buildingId);
        if (card) active.push(card);
        const def = getBuilding(tool.buildingId);
        status = `Outil : Bâtiment — ${def.displayName} (${def.footprintTilesX ?? 1}×${def.footprintTilesZ ?? 1}) · Clic : poser (l'outil reste actif) · Clic droit ou Échap : Sélection`;
        break;
      }
      case 'place-wall': {
        const card = this.wallCards.get(`${tool.wallType}:line`);
        if (card) active.push(card);
        const name = getWallType(tool.wallType).displayName;
        status = tool.start
          ? `Outil : ${name} — point A posé · Clic : point B (ligne verte seulement) · Clic droit ou Échap : annuler le tracé`
          : `Outil : ${name} — Clic : point A (s’aimante à un mur proche) · second clic : point B · Clic droit ou Échap : Sélection`;
        break;
      }
      case 'place-wall-gate': {
        const card = this.wallCards.get(`${tool.wallType}:gate`);
        if (card) active.push(card);
        status = `Outil : Porte — ${getWallType(tool.wallType).displayName} · Clic sur un segment : il devient une porte · Clic droit ou Échap : Sélection`;
        break;
      }
      case 'place-obstacle': {
        const entry = this.assetCards.get(tool.template);
        if (entry) active.push(entry.button);
        status = `Outil : Décor — ${entry?.label ?? 'objet'} · Clic : poser · Échap : Sélection`;
        break;
      }
      case 'add-cell':
        active.push(tool.terrain === 'grass' ? this.addGrassButton : this.addDirtButton);
        status = `Outil : + Case — ${tool.terrain === 'grass' ? 'Herbe' : 'Terre'} · Clic : ajouter une case · Échap : Sélection`;
        break;
      case 'remove-cell':
        active.push(this.removeCellButton);
        status = 'Outil : − Case · Clic : supprimer une case · Échap : Sélection';
        break;
      case 'cell-relief': {
        const button = this.cellReliefButtons.get(tool.op);
        if (button) active.push(button);
        const name = tool.op === 'raise' ? 'Monter une case' : tool.op === 'lower' ? 'Descendre une case' : 'Pente';
        const how = tool.op === 'slope' ? 'Glisser dans le sens de la montée, ou clic : vers la seule voisine plus haute' : 'Clic : une case, un niveau';
        const refusal = this.cellReliefRefusal ? ` · refusé : ${this.cellReliefRefusal}` : '';
        status = `Outil : ${name}${refusal} · ${how} · niveaux ${TERRAIN_LEVEL_MIN}–${TERRAIN_LEVEL_MAX} · Ctrl+Z : annuler · Échap : Sélection`;
        break;
      }
      case 'relief-brush': {
        active.push(tool.delta > 0 ? this.raiseReliefButton : this.lowerReliefButton);
        const info = this.reliefBrushInfo;
        const name = tool.delta > 0 ? 'Surélever +1' : 'Abaisser −1';
        const levels = info?.levels ? ` : ${info.levels}` : '';
        const refusal = info?.refusal ? ` · refusé : ${info.refusal}` : '';
        const count = info?.bridged ?? 0;
        const bridged = count > 0 ? ` · liaison diagonale comblée : ${count} case${count > 1 ? 's' : ''} (orange)` : '';
        status = `Outil : ${name} (${tool.size}×${tool.size})${levels}${refusal}${bridged} · Clic / glisser : une couche ${tool.delta > 0 ? 'de plus' : 'de moins'}, pentes et coins automatiques, jusqu'au bord de la carte · nouveau trait : couche suivante · décors conservés · Échap : Sélection`;
        break;
      }
      case 'paint-territory': {
        active.push(this.territoryButton);
        const value = this.territoryValueButtons.get(tool.team);
        if (value) active.push(value);
        const name = tool.team === 'player' ? 'Joueur' : tool.team === 'enemy' ? 'Ennemi' : 'Neutre';
        status = `Outil : Territoire — ${name} · Clic / glisser : peindre · 1 / 2 / 3 : Joueur / Ennemi / Neutre · Échap : Sélection`;
        break;
      }
      case 'paint-surface': {
        active.push(this.surfaceButton);
        const value = this.surfaceValueButtons.get(tool.surface);
        if (value) active.push(value);
        const name = tool.surface ? surfaceLabel(tool.surface) : 'Par défaut (effacer)';
        status = `Outil : Surface — ${name} (${tool.size}×${tool.size}${tool.natural && tool.size >= 4 ? ', bord naturel' : ''}) · Clic / glisser : peindre · Alt + clic : pipette · visuel uniquement, sauf l’eau (infranchissable, jamais sous une unité ou un bâtiment ; le gué reste praticable) · Échap : Sélection`;
        break;
      }
      case 'place-feature': {
        const card = this.featureCards.get(tool.feature);
        if (card) active.push(card);
        const campKind = campKindOfTemplate(tool.feature);
        status = tool.feature === 'start'
          ? 'Outil : Départ Survie · Clic : poser la Baliste principale (3 × 3 plat, hors eau, loin des camps ; remplace l’ancien départ) · Échap : Sélection'
          : campKind !== null
            ? `Outil : ${getCampKind(campKind).shortName} · Clic : poser le camp (aperçu vert / rouge : clairière plate, hors eau, loin des camps et du Départ) · Échap : Sélection`
            : 'Outil : Baril · Clic : poser sur la case (pose continue) · Échap : Sélection';
        break;
      }
      case 'forest-brush': {
        active.push(tool.erase ? this.forestEraseButton : this.forestButton);
        const type = FOREST_TREE_TYPES.find((t) => t.id === tool.treeType)?.label ?? tool.treeType;
        const density = FOREST_DENSITIES.find((d) => d.id === tool.density)?.label ?? tool.density;
        status = tool.erase
          ? `Outil : Gomme à arbres (${tool.size} cases) · Clic / glisser : retirer les arbres · Ctrl+Z : annule tout le trait · Échap : Sélection`
          : `Outil : Forêt — ${type}, ${density} (${tool.size} cases) · Clic / glisser : planter · repasser n’empile pas · décors traversables · Ctrl+Z : annule tout le trait · Échap : Sélection`;
        break;
      }
    }
    for (const button of this.activeButtons) {
      if (active.includes(button)) continue;
      button.classList.remove('is-active');
      button.setAttribute('aria-pressed', 'false');
    }
    for (const button of active) {
      button.classList.add('is-active');
      button.setAttribute('aria-pressed', 'true');
    }
    this.activeButtons = active;
    if (this.statusLine.textContent !== status) this.statusLine.textContent = status;
  }

  /** Reglages du pinceau Foret (main.ts) : boutons actifs. */
  setForestOptions(options: { treeType: ForestTreeTypeId; density: ForestDensity; size: ForestBrushSize }): void {
    const mark = <K>(buttons: Map<K, HTMLButtonElement>, value: K) => {
      for (const [v, button] of buttons) {
        button.classList.toggle('is-active', v === value);
        button.setAttribute('aria-pressed', String(v === value));
      }
    };
    mark(this.forestTypeButtons, options.treeType);
    mark(this.forestDensityButtons, options.density);
    mark(this.forestSizeButtons, options.size);
  }

  /** Rangee de boutons segmentes (libelle, une valeur par bouton). */
  private segmentRow<K>(label: string, entries: readonly { value: K; label: string }[], buttons: Map<K, HTMLButtonElement>, onSelect: (value: K) => void): HTMLElement {
    const row = document.createElement('div');
    row.className = 'editor-segmented';
    const caption = document.createElement('span');
    caption.className = 'editor-segmented-label';
    caption.textContent = label;
    row.appendChild(caption);
    for (const entry of entries) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'editor-segment';
      button.textContent = entry.label;
      button.addEventListener('click', () => onSelect(entry.value));
      buttons.set(entry.value, button);
      row.appendChild(button);
    }
    return row;
  }

  /** Taille du pinceau Surface choisie (main.ts) : bouton actif. */
  setSurfaceBrushSize(size: SurfaceBrushSize): void {
    for (const [s, button] of this.surfaceSizeButtons) {
      button.classList.toggle('is-active', s === size);
      button.setAttribute('aria-pressed', String(s === size));
    }
  }

  /** Bord du pinceau Surface choisi (G83) : bouton actif. */
  setSurfaceEdge(natural: boolean): void {
    for (const [n, button] of this.surfaceEdgeButtons) {
      button.classList.toggle('is-active', n === natural);
      button.setAttribute('aria-pressed', String(n === natural));
    }
  }

  /** Surface choisie (G83) : en tete des recentes (six au plus, sans doublon ; « Par defaut » n'y entre pas). */
  noteRecentSurface(surface: GroundTextureId | null): void {
    if (!surface) return;
    const i = this.recentSurfaces.indexOf(surface);
    if (i === 0) return;
    if (i > 0) this.recentSurfaces.splice(i, 1);
    this.recentSurfaces.unshift(surface);
    this.recentSurfaces.length = Math.min(this.recentSurfaces.length, 6);
    this.recentGrid.replaceChildren(...this.recentSurfaces.map((id) => {
      const t = GROUND_TEXTURES.find((v) => v.id === id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'editor-surface-swatch';
      button.title = t?.label ?? id;
      const thumb = document.createElement('span');
      thumb.className = 'editor-surface-thumb';
      void groundSwatchUrl(id).then((url) => (thumb.style.backgroundImage = `url("${url}")`));
      button.append(thumb, t && 'matiere' in t ? t.short : surfaceLabel(id));
      button.addEventListener('click', () => this.handlers.onSelectSurfaceTool(id));
      return button;
    }));
  }

  /** Apercu agrandi d'une matiere au survol de sa carte (G83) : motif entier (quatre cases), a sa couleur rendue. */
  private attachSurfacePreview(card: HTMLElement, id: GroundTextureId, family: string): void {
    const t = GROUND_TEXTURES.find((v) => v.id === id)!;
    card.addEventListener('mouseenter', () => {
      const r = card.getBoundingClientRect();
      const p = this.surfacePreview;
      const img = document.createElement('div');
      img.className = 'editor-surface-preview-img';
      void groundSwatchUrl(id, { px: 240, crop: 1 }).then((url) => (img.style.backgroundImage = `url("${url}")`));
      const name = document.createElement('div');
      name.className = 'editor-surface-preview-name';
      name.textContent = t.label;
      const meta = document.createElement('div');
      meta.className = 'editor-surface-preview-meta';
      meta.textContent = `${family} · ${id}`;
      p.replaceChildren(img, name, meta);
      p.style.left = `${Math.round(r.right + 10)}px`;
      p.style.top = `${Math.round(Math.min(window.innerHeight - 320, Math.max(8, r.top - 60)))}px`;
      p.hidden = false;
    });
    card.addEventListener('mouseleave', () => (this.surfacePreview.hidden = true));
  }

  /** Bouton d'une surface : vignette de la texture (`texture` : PNG du sol,
   *  voir groundTextureUrl, ou image calculee, voir groundSwatchUrl) et nom
   *  court ; choisit la surface et active le pinceau. */
  private surfaceSwatch(surface: GroundTextureId | null, label: string, texture: string | Promise<string>, hint: string, pixelated = false): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'editor-surface-swatch';
    button.title = hint;
    const thumb = document.createElement('span');
    thumb.className = 'editor-surface-thumb';
    if (typeof texture === 'string') thumb.style.backgroundImage = `url("${groundTextureUrl(texture)}")`;
    else void texture.then((url) => (thumb.style.backgroundImage = `url("${url}")`));
    if (pixelated) thumb.classList.add('editor-surface-thumb--pixel');
    button.append(thumb, label);
    button.addEventListener('click', () => this.handlers.onSelectSurfaceTool(surface));
    this.surfaceValueButtons.set(surface, button);
    return button;
  }

  /** Taille des pinceaux de sculpture choisie (main.ts) : bouton actif. */
  setReliefBrushSize(size: ReliefBrushSize): void {
    for (const [s, button] of this.reliefSizeButtons) {
      button.classList.toggle('is-active', s === size);
      button.setAttribute('aria-pressed', String(s === size));
    }
  }

  /** Pinceau de relief a la position survolee (main.ts, voir
   *  EditorState.reliefBrushPlan), ou null hors survol. */
  setReliefBrushInfo(info: { levels: string; refusal: string | null; bridged: number } | null): void {
    if (JSON.stringify(this.reliefBrushInfo) === JSON.stringify(info)) return;
    this.reliefBrushInfo = info;
    if (this.lastTool.type === 'relief-brush') this.syncTool(this.lastTool, this.lastSelection);
  }

  /** Refus du dernier geste d'un outil explicite de relief (main.ts), ou
   *  null. */
  setCellReliefRefusal(reason: string | null): void {
    if (this.cellReliefRefusal === reason) return;
    this.cellReliefRefusal = reason;
    if (this.lastTool.type === 'cell-relief') this.syncTool(this.lastTool, this.lastSelection);
  }

  /** Pendant "Tester le scénario" : seule la ligne d'etat reste affichee,
   *  avec la facon de revenir a l'editeur. */
  setTestMode(active: boolean): void {
    this.testMode = active;
    this.root.classList.toggle('editor-ui--testing', active);
    this.syncBodyClass();
    if (active) this.statusLine.textContent = 'Test du scénario · Échap : revenir à l’éditeur';
  }

  /** Synchronise les champs largeur/hauteur avec l'etat reel — appele en
   *  entrant dans l'editeur et apres le chargement d'une carte, pour ne
   *  jamais laisser les champs afficher une taille perimee. */
  /** Informations de la carte generee (graine, comptes), ou null pour les
   *  masquer (carte vierge ou chargee). */
  /** Panneau d'informations (haut de la vue) : comptes de la carte EN
   *  COURS d'edition et validation de Survie (erreurs en rouge,
   *  avertissements en orange) ; null : masque. */
  setGenerationInfo(lines: string[] | null, validation: SurvivalValidation | null = null): void {
    this.generationInfo.hidden = lines === null;
    const nodes = (lines ?? []).map((l) => Object.assign(document.createElement('div'), { textContent: l }));
    for (const e of validation?.errors ?? []) nodes.push(Object.assign(document.createElement('div'), { textContent: `Erreur : ${e}`, className: 'editor-validation-error' }));
    for (const w of validation?.warnings ?? []) nodes.push(Object.assign(document.createElement('div'), { textContent: `Avertissement : ${w}`, className: 'editor-validation-warning' }));
    this.generationInfo.replaceChildren(...nodes);
  }

  /** Graine affichee dans le champ (carte generee ou chargee avec sa graine). */
  setSeed(seed: number): void {
    this.seedInput.value = String(seed);
  }

  /** Multiplicateur de surface affiche (apercu ouvert : valeur effectivement utilisee). */
  setArea(area: number): void {
    this.areaInput.value = String(area);
    this.refreshRichness();
  }

  /** Paliers de richesse choisis (curseurs). */
  richness(): SurvivalRichness {
    const of = (k: 'wood' | 'stone' | 'gold') => richnessLevel(Number(this.richnessInputs.get(k)?.value ?? RICHNESS_DEFAULT));
    const biome = biomeChoice(this.biomeSelect.value);
    return { wood: of('wood'), stone: of('stone'), gold: of('gold'), ...(biome ? { biome } : {}), ...(this.worldOptions ? { essai: this.worldOptions } : {}) };
  }

  /** Paliers affiches par les curseurs (monde apercu, carte generee ou chargee avec ses paliers). */
  setRichness(r: SurvivalRichness): void {
    this.worldOptions = r.essai;
    for (const k of ['wood', 'stone', 'gold'] as const) {
      const input = this.richnessInputs.get(k);
      if (input) input.value = String(richnessLevel(r[k]));
    }
    // Biome de la carte (G83) : garde le choix (un biome, ou Automatique), reference sinon.
    this.biomeSelect.value = r.biome ?? '';
    this.refreshRichness();
  }

  private buildRichnessPanel(): void {
    this.richnessPanel.className = 'editor-richness';
    this.richnessPanel.hidden = true;
    const title = document.createElement('div');
    title.className = 'editor-richness-title';
    title.textContent = 'Richesse et biome du monde';
    this.richnessPanel.appendChild(title);
    for (const [k, label] of [['wood', 'Bois'], ['stone', 'Pierre'], ['gold', 'Or']] as const) {
      const row = document.createElement('label');
      row.className = `editor-richness-row editor-richness-row--${k}`;
      const name = document.createElement('span');
      name.className = 'editor-richness-name';
      name.textContent = label;
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '1';
      input.max = String(RICHNESS_LABELS.length);
      input.step = '1';
      input.value = String(RICHNESS_DEFAULT);
      input.className = 'editor-richness-input';
      input.dataset['resource'] = k;
      input.addEventListener('input', () => this.refreshRichness());
      const value = document.createElement('span');
      value.className = 'editor-richness-value';
      row.append(name, input, value);
      this.richnessInputs.set(k, input);
      this.richnessValues.set(k, value);
      this.richnessPanel.appendChild(row);
    }
    // Biome (G83) : reglage de la generation, comme la richesse ; « Référence G79 » : la Survie sans biome.
    const biomeRow = document.createElement('label');
    biomeRow.className = 'editor-richness-row editor-richness-row--biome';
    const biomeName = document.createElement('span');
    biomeName.className = 'editor-richness-name';
    biomeName.textContent = 'Biome';
    this.biomeSelect.className = 'editor-biome-select';
    this.biomeSelect.title = 'Biome du monde généré : sols, essences d’arbres, végétation, décors et eau ; Automatique : tiré de la graine (même graine, même biome)';
    for (const [value, label] of [['', 'Référence G79'], ['auto', 'Automatique'], ...BIOME_IDS.map((id) => [id, BIOMES[id].label] as const)] as const) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      this.biomeSelect.appendChild(option);
    }
    this.biomeSelect.addEventListener('change', () => this.refreshRichness());
    biomeRow.append(biomeName, this.biomeSelect);
    this.richnessPanel.appendChild(biomeRow);
    this.richnessNote.className = 'editor-richness-note';
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'editor-button editor-richness-reset';
    reset.textContent = 'Tout à Moyenne';
    reset.addEventListener('click', () => this.setRichness({ ...this.richness(), wood: RICHNESS_DEFAULT, stone: RICHNESS_DEFAULT, gold: RICHNESS_DEFAULT }));
    this.richnessPanel.append(this.richnessNote, reset);
    this.refreshRichness();
  }

  /** Valeurs lisibles, resume du bouton et etat (reglages appliques ou a relancer). */
  private refreshRichness(): void {
    const r = this.richness();
    for (const k of ['wood', 'stone', 'gold'] as const) {
      const value = this.richnessValues.get(k);
      if (value) value.textContent = RICHNESS_LABELS[r[k] - 1]!;
    }
    this.richnessButton.textContent = `Richesse B${r.wood} P${r.stone} O${r.gold}`;
    const shown = this.previewShown;
    const same = shown !== null && richnessQuery(shown.richness) === richnessQuery(r) && Number(this.seedInput.value) === shown.seed && Number(this.areaInput.value) === shown.area;
    this.richnessNote.textContent = shown === null ? 'S’applique à « Aperçu survie » et à « Générer ».' : same ? 'Monde affiché : ces réglages.' : 'Réglages modifiés : cliquer « Aperçu survie » pour régénérer.';
    this.richnessNote.classList.toggle('editor-richness-note--stale', shown !== null && !same);
  }

  /** Panneau sous la barre, aligne sur son bouton, toujours dans la fenetre. */
  private placeRichnessPanel(): void {
    if (this.richnessPanel.hidden) return;
    const b = this.richnessButton.getBoundingClientRect();
    const w = this.richnessPanel.offsetWidth || 280;
    this.richnessPanel.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, b.left))}px`;
  }

  /** Apercu de la survie : null le quitte (panneaux d'edition rendus), sinon titre du bandeau. Les
   *  panneaux lateraux et les boutons d'edition sont masques ; la zone libre change (onLayoutChange). */
  setPreviewMode(title: string | null, shown: { seed: number; area: number; richness: SurvivalRichness; link: string } | null = null): void {
    this.previewMode = title !== null;
    this.previewShown = title !== null ? shown : null;
    this.previewLink.value = this.previewShown?.link ?? '';
    this.refreshRichness();
    this.root.classList.toggle('editor-ui--preview', this.previewMode);
    this.previewBar.hidden = !this.previewMode;
    this.previewTitle.textContent = title ?? '';
    if (this.previewMode) this.statusLine.textContent = 'Aperçu en lecture seule · molette : zoom · clic gauche + droit : déplacer · Maj + clic droit : tourner, incliner · Espace : vue entière';
    this.handlers.onLayoutChange();
  }

  setMapSize(width: number, height: number): void {
    this.widthInput.value = String(width);
    this.heightInput.value = String(height);
  }

  /** Panneau de proprietes (E3) : toujours present, il decrit la selection
   *  courante. Appele a chaque rafraichissement de l'editeur (voir main.ts,
   *  refreshEditorObjects) ; le DOM n'est reconstruit que si le contenu
   *  change. Les actions appellent les operations existantes de l'editeur. */
  showProperties(subject: PropertiesSubject): void {
    const view = describeProperties(subject);
    const key = JSON.stringify(view);
    if (key === this.propertiesKey) return;
    this.propertiesKey = key;
    const body = this.propertiesBody;
    body.replaceChildren();

    const name = document.createElement('div');
    name.className = 'editor-prop-name';
    name.textContent = view.name;
    if (view.technicalId) name.title = view.technicalId;
    body.appendChild(name);
    if (view.kind) {
      const kind = document.createElement('div');
      kind.className = 'editor-prop-kind';
      kind.textContent = view.kind;
      body.appendChild(kind);
    }

    for (const section of view.sections) {
      const el = document.createElement('div');
      el.className = 'editor-prop-section';
      if (section.label) {
        const label = document.createElement('div');
        label.className = 'editor-prop-label';
        label.textContent = section.label;
        el.appendChild(label);
      }
      for (const [key, value] of section.rows) {
        const row = document.createElement('div');
        row.className = 'editor-prop-row';
        const k = document.createElement('span');
        k.className = 'editor-prop-key';
        k.textContent = key;
        const v = document.createElement('span');
        v.className = 'editor-prop-value';
        v.textContent = value;
        v.title = value;
        row.append(k, v);
        el.appendChild(row);
      }
      for (const note of section.notes) {
        const n = document.createElement('div');
        n.className = 'editor-prop-note';
        n.textContent = note;
        el.appendChild(n);
      }
      body.appendChild(el);
    }

    for (const field of view.fields ?? []) {
      const el = document.createElement('div');
      el.className = 'editor-prop-section';
      const row = document.createElement('label');
      row.className = 'editor-prop-row editor-prop-field';
      const k = document.createElement('span');
      k.className = 'editor-prop-key';
      k.textContent = field.label;
      const input = document.createElement('input');
      input.type = 'number';
      input.className = 'editor-prop-input';
      input.min = String(field.min);
      input.max = String(field.max);
      input.step = '1';
      input.value = String(field.value);
      input.setAttribute('aria-label', field.label);
      const commit = () => {
        const value = Math.round(Number(input.value));
        if (!Number.isFinite(value) || value < field.min || value > field.max) {
          input.value = String(field.value);
          return;
        }
        if (field.id === 'campLevel') this.handlers.onSetCampLevel(value);
      };
      input.addEventListener('change', commit);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); commit(); input.blur(); }
        e.stopPropagation();
      });
      row.append(k, input);
      el.appendChild(row);
      body.appendChild(el);
    }

    if (view.actions.length > 0) {
      const actions = document.createElement('div');
      actions.className = 'editor-prop-section';
      const label = document.createElement('div');
      label.className = 'editor-prop-label';
      label.textContent = 'Actions';
      actions.appendChild(label);
      if (view.actions.includes('rotate')) {
        const row = document.createElement('div');
        row.className = 'editor-prop-buttons';
        row.append(
          this.propertyButton('−15°', () => this.handlers.onRotateBy(-15)),
          this.propertyButton('+15°', () => this.handlers.onRotateBy(15)),
          this.propertyButton('+90° (R)', this.handlers.onRotate),
        );
        actions.appendChild(row);
      }
      if (view.actions.includes('delete')) {
        const del = this.propertyButton('Supprimer (Suppr)', this.handlers.onDelete);
        del.classList.add('editor-button--danger', 'editor-prop-delete');
        actions.appendChild(del);
      }
      body.appendChild(actions);
    }
  }

  /** Aucune selection (panneau toujours present). */
  hideProperties(): void {
    this.showProperties({ kind: 'none' });
  }

  private propertyButton(label: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'editor-button';
    button.textContent = label;
    button.addEventListener('click', onClick);
    return button;
  }

  private groupHeader(label: string): HTMLElement {
    const h = document.createElement('div');
    h.className = 'editor-asset-group';
    h.textContent = label;
    return h;
  }

  /** Sous-titre d'une categorie (Surface : Herbe, Terre…). */
  private subcategoryHeader(label: string): HTMLElement {
    const h = document.createElement('div');
    h.className = 'editor-asset-subcategory';
    h.textContent = label;
    return h;
  }

  private categoryHeader(label: string): HTMLElement {
    const h = document.createElement('div');
    h.className = 'editor-asset-category';
    h.textContent = label;
    return h;
  }

  /** Categorie repliable du catalogue : en-tete (bascule) et contenu. */
  private catalogCategory(category: CatalogCategory, onSelect: (template: PlacementTemplate) => void): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'editor-catalog-category';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'editor-catalog-toggle';
    const label = document.createElement('span');
    label.className = 'editor-catalog-label';
    label.textContent = category.label;
    const count = document.createElement('span');
    count.className = 'editor-catalog-count';
    toggle.append(label, count);
    const body = document.createElement('div');
    body.className = 'editor-catalog-body';
    const view: CatalogCategoryView = { category, toggle, count, body, total: 0, open: category.open, openInSearch: true, sections: [] };
    for (const section of category.sections) {
      const header = section.label ? this.categoryHeader(section.label) : null;
      if (header) body.appendChild(header);
      const entries = section.assets.map((asset) => {
        const presentation = presentAsset(asset, section, category);
        const button = this.assetCard(asset, presentation, onSelect);
        body.appendChild(button);
        return { button, search: presentation.search };
      });
      view.total += entries.length;
      view.sections.push({ header, entries });
    }
    toggle.addEventListener('click', () => {
      if (this.searchInput.value.trim()) view.openInSearch = !view.openInSearch;
      else view.open = !view.open;
      this.applyCatalogFilter();
    });
    this.catalogViews.push(view);
    wrapper.append(toggle, body);
    return wrapper;
  }

  /** Applique la recherche et l'etat replie/ouvert : sans recherche, chaque
   *  categorie suit sa bascule ; avec une recherche, seules les entrees qui
   *  correspondent restent, et les categories qui en contiennent s'ouvrent
   *  (sans changer leur etat hors recherche). Tous les mots doivent figurer
   *  dans le texte de l'entree. */
  private applyCatalogFilter(): void {
    const query = this.searchInput.value.trim();
    const words = normalizeSearch(query).split(/\s+/).filter(Boolean);
    let found = 0;
    for (const view of this.catalogViews) {
      let matches = 0;
      for (const section of view.sections) {
        let sectionMatches = 0;
        for (const entry of section.entries) {
          const match = words.every((w) => entry.search.includes(w));
          entry.button.hidden = !match;
          if (match) sectionMatches++;
        }
        if (section.header) section.header.hidden = sectionMatches === 0;
        matches += sectionMatches;
      }
      found += matches;
      const searching = words.length > 0;
      const expanded = searching ? matches > 0 && view.openInSearch : view.open;
      view.toggle.hidden = searching && matches === 0;
      view.body.hidden = !expanded;
      view.toggle.setAttribute('aria-expanded', String(expanded));
      view.toggle.classList.toggle('is-open', expanded);
      view.count.textContent = searching ? `${matches}` : `${view.total}`;
    }
    this.catalogEmpty.hidden = !(words.length > 0 && found === 0);
    this.catalogEmpty.textContent = `Aucun décor ne correspond à « ${query} ».`;
  }

  private assetCard(asset: AssetEntry, presentation: AssetPresentation, onSelect: (template: PlacementTemplate) => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'editor-asset-card editor-decor-card';
    const name = document.createElement('span');
    name.className = 'editor-asset-name';
    name.textContent = presentation.name;
    const meta = document.createElement('span');
    meta.className = 'editor-asset-meta';
    const badge = document.createElement('span');
    badge.className = presentation.blocking ? 'editor-badge editor-badge--blocking' : 'editor-badge';
    badge.textContent = presentation.blocking ? 'Bloquant' : 'Traversable';
    meta.append(`${presentation.size} · `, badge);
    button.append(name, meta);
    button.title = presentation.name;
    button.setAttribute('aria-label', `${presentation.name} — ${presentation.size} · ${badge.textContent}`);
    button.addEventListener('click', () => onSelect(asset.template));
    this.assetCards.set(asset.template, { button, label: `${presentation.name} (${presentation.size}, ${badge.textContent.toLowerCase()})` });
    return button;
  }

  private toolCard(label: string, onSelect: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'editor-asset-card';
    button.textContent = label;
    button.addEventListener('click', onSelect);
    return button;
  }

  private buildingAssetCard(buildingId: string, onSelect: (buildingId: string) => void): HTMLElement {
    const def = getBuilding(buildingId);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'editor-asset-card';
    button.textContent = def.displayName;
    button.title = `${def.footprintTilesX ?? 1}×${def.footprintTilesZ ?? 1}`;
    button.addEventListener('click', () => onSelect(buildingId));
    this.buildingCards.set(buildingId, button);
    return button;
  }

  /** Section NEUTRES du bestiaire (2026-11-01) : unites du camp Neutre
   *  (UnitDef.neutral), posables comme les autres (toujours dans le camp
   *  Neutre, EditorState.unitTeamAt). Repliee : les vignettes des modeles ne
   *  sont rendues qu'a la premiere ouverture. Chaque carte : vignette, nom,
   *  faction visuelle et role ; sa fiche (stats PROVISOIRES du role) se
   *  deplie dessous. */
  private neutralBestiary(onSelect: (unitId: string) => void): HTMLElement {
    const neutrals = Object.values(UNITS).filter((def) => def.neutral);
    const section = document.createElement('details');
    section.className = 'editor-bestiary-faction';
    const title = document.createElement('summary');
    title.className = 'editor-asset-subcategory';
    title.textContent = `Neutres (${neutrals.length})`;
    title.title = 'Camp Neutre : occupants de la carte (PvE). Toujours du camp Neutre, posables en territoire ennemi ou neutre. Noms et stats PROVISOIRES.';
    section.appendChild(title);
    const thumbnails: { kind: ToonUnitKind; img: HTMLImageElement }[] = [];
    for (const def of neutrals) {
      const role = UNITS[def.visual.kit];
      const factionLabel = VISUAL_FACTIONS[def.visual.faction ?? 'human'].label;
      const entry = document.createElement('div');
      entry.className = 'editor-bestiary-entry';
      entry.dataset['unitId'] = def.id;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'editor-bestiary-head';
      const img = document.createElement('img');
      img.className = 'editor-bestiary-thumb';
      img.alt = def.name;
      const text = document.createElement('span');
      text.className = 'editor-bestiary-text';
      const name = document.createElement('span');
      name.className = 'editor-bestiary-name';
      name.textContent = def.name;
      const sub = document.createElement('span');
      sub.className = 'editor-bestiary-role';
      sub.textContent = `Neutre · ${factionLabel} · rôle : ${role?.name ?? 'unité propre'}`;
      text.append(name, sub);
      card.append(img, text);
      card.addEventListener('click', () => onSelect(def.id));
      this.unitCards.set(def.id, card);
      entry.appendChild(card);
      const sheet = document.createElement('details');
      sheet.className = 'editor-bestiary-sheet';
      const sheetTitle = document.createElement('summary');
      sheetTitle.textContent = 'Fiche';
      sheet.appendChild(sheetTitle);
      const st = def.stats;
      for (const line of [
        `Camp : Neutre · faction visuelle : ${factionLabel}`,
        `Apparence : ${NEUTRAL_LOOKS[def.id] ?? '—'}`,
        role ? `Rôle : celui de l’${role.name} (comportement, capacités)` : 'Rôle : unité propre (stats et modèle dédiés)',
        `Stats PROVISOIRES : PV ${st.maxHp} · dégâts ${formatCoord(st.damage)} · portée ${formatCoord(st.engageRange ?? st.attackRange)}`,
        `attaque toutes les ${formatCoord(st.attackCooldown)} s · vitesse ${formatCoord(st.moveSpeed)} case/s`,
      ]) {
        const row = document.createElement('div');
        row.textContent = line;
        sheet.appendChild(row);
      }
      entry.appendChild(sheet);
      section.appendChild(entry);
      const kind = def.visual.faction ? toonFactionKind(def.visual.kit, def.visual.faction) : null;
      if (kind) thumbnails.push({ kind, img });
      else img.classList.add('is-missing');
    }
    section.addEventListener('toggle', () => {
      if (!section.open) return;
      for (const { kind, img } of thumbnails) {
        if (img.src) continue;
        toonUnitThumbnail(kind, 'faction_neutral')
          .then((url) => (img.src = url))
          .catch(() => img.classList.add('is-missing'));
      }
    });
    return section;
  }

  private unitAssetCard(unit: UnitAssetEntry, onSelect: (unitId: string) => void): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'editor-asset-card';
    button.textContent = unit.label;
    button.addEventListener('click', () => onSelect(unit.unitId));
    this.unitCards.set(unit.unitId, button);
    return button;
  }
}

/** Ligne d'etat de l'outil Selection, selon ce qui est selectionne. */
function selectStatus(selection: EditorSelection): string {
  if (!selection) return 'Outil : Sélection · Clic : sélectionner · Glisser : sélection multiple · Ctrl+Z / Ctrl+Y : annuler / rétablir · Maj+clic droit : tourner la vue';
  switch (selection.kind) {
    case 'obstacle':
      return 'Outil : Sélection — décor · Flèches : déplacer · Anneau ou Ctrl+molette : tourner · R : +90° · Suppr : supprimer · Échap : désélectionner';
    case 'unit':
    case 'unit-group': {
      const count = selection.kind === 'unit' ? 1 : selection.ids.length;
      return `Outil : Sélection — ${count} unité${count > 1 ? 's' : ''} · Clic au sol : déplacer (camp = territoire d'arrivée) · Suppr : supprimer · Échap : désélectionner`;
    }
    case 'building':
      return 'Outil : Sélection — bâtiment du scénario · Suppr : supprimer · Échap : désélectionner';
    case 'wall':
      return 'Outil : Sélection — mur (ligne entière) · Suppr : supprimer · Échap : désélectionner';
    case 'feature':
      return 'Outil : Sélection — élément de Survie (camp entier, tas ou baril) · Clic au sol : déplacer · Suppr : supprimer · Échap : désélectionner';
    case 'ballista':
      return 'Outil : Sélection — Départ Survie (Baliste) · Clic au sol : déplacer (3×3 plat, hors eau, loin des camps) · Échap : désélectionner';
  }
}
