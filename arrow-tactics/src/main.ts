import './ui/index.css';
// Gamme de sols (2026-11-24, G80, essai `?matieres=gamme`) : panneau de choix, absent hors essai.
import './ui/groundRangePanel';
import { trialHooks, trialVision } from './ui/trialPanel';
import { ESSAI_ETAT, ESSAI_G84, surEssai } from './render/essaiG84';
import { essaiImage, essaiTerreDuJoueur } from './render/essaiSols';
import { essaiTracesImage } from './render/essaiTraces';
import { shapesBounds, entrancePoint, hasEntrance } from './data/settlementShapes';

import * as THREE from 'three';
import {
  ARCHER_ATTACK_RELEASE_FRACTION,
  ARCHER_PROJECTILE_DURATION,
  BALLISTA_TOWER_FOOTPRINT,
  CAMERA,
  COLORS,
  HP_PER_PIP,
  isBlockingMapObstacle,
  obstacleAppearanceSeed,
  obstacleCenter,
  PLAYER_ARROW_RANGE,
  GRID_MOVE_SEARCH_RADIUS,
  type ObstacleDef,
  PLACEMENT_ROWS,
  TILE,
  obstacleBounds,
  obstacleContainsPoint,
  SIM_HZ,
  SURVIVAL_FIRST_WAVE_DELAY_SECONDS,
  SURVIVAL_NEXT_WAVE_DELAY_SECONDS,
} from './config/constants';
import { PRODUCTION_HOTKEYS, PRODUCTION_QUEUE_MAX, productionHotkey, producibleUnits } from './data/production';
import { teamVision, visionRadiusOf } from './sim/vision';
import { closestPointOnSite } from './sim/workStand';
import {
  BALLISTA_PLACEMENT_TILES,
  computeBallistaObstacle,
  cellKey,
  CAMP_CLEAR_RADIUS,
  computeMapCellBounds,
  resolveMapCells,
  resolveBallistaOrigin,
  snapBallistaOrigin,
  usesHeroRtsRules,
  type MapBuildingPlacement,
  type MapDef,
} from './config/mapDef';
import { resolveUnitLevel, unitLevelFromUpgradeLevel } from './data/unitLevels';
import { SURVIVAL_ARENA_MAP, SURVIVAL_BASE_MAP } from './config/maps/survivalArena';
import { createBlankMap } from './config/maps/blankMap';
import { loadCameraSpeed, loadHudGrid, loadHudLayout, loadHudUnlocked, loadInventoryWindowPosition, saveCameraSpeed, saveHudGrid, saveHudLayout, saveHudUnlocked, saveInventoryWindowPosition } from './run/userSettings';
import { HUD_OBSOLETE_BLOCKS, officialHudLayout } from './ui/hudDefaultLayout';
import { hudThumbnail, hudThumbnailStats, prepareHudThumbnails, type ThumbnailSpec } from './render/hudThumbnails';
import { CameraGlide } from './render/cameraGlide';
import { HudLayout, type HudResize } from './ui/hudLayout';
import { ISLAND_ARENA_MAP } from './config/maps/islandArena';
import { generateSurvivalMap, richnessQuery, waveSpawnZones, RICHNESS_LABELS, SURVIVAL_STANDARD_AREA, survivalRichness, survivalWorldDims, type SurvivalRichness } from './config/maps/proceduralSurvival';
import { essaiMondeQuery, MONDE_REFERENCE, mondeDeLAdresse } from './config/essaiMonde';
import { generateSurvivalWorld, SURVIVAL_GEN_LABELS } from './run/survivalWorld';
import { LoadingScreen, nextPaint, paintSlicer, type LoadingStage } from './ui/loadingScreen';
import type { TerritoryCell } from './config/territory';
import { Loop } from './core/loop';
import { dist } from './core/math';
import { clampToCellsDistance, type CellCorner } from './core/cameraBounds';
import { populationOfEntities } from './data/population';
import { isNoopGridMove, planGridGroupMove, type GridGroupMovePlan, type GridMoveMember } from './core/gridGroupMove';
import { BUILDINGS, BUILDING_NAVIGATION_PADDING, BUILDING_ROTATION_STEP, buildingAttackRangeTiles, buildingContinuousFootprint, buildingFootprintTiles, buildingPlacementArea, buildingRequiredTownLevel, buildTimeOf, fieldPlotBox, getBuilding, listBuyableBuildingIds } from './data/buildings';
import { checkBuildingPlacement, type BuildingPlacementWorld } from './run/buildingPlacement';
import { getUnit, UNITS, WAVE_UNIT_BY_ROLE, type UnitStats } from './data/units';
import { ENEMY_LOOT_TABLES } from './data/loot';
import {
  EDITOR_BALLISTA_OWNER,
  EditorState,
  type ReliefStrokeStart,
  buildingBoundsAt,
  snapBuildingCenter,
  type EditorMapShapeSnapshot,
  type EditorObjectsSnapshot,
  type CellReliefOp,
  type EditorTool,
  type EditorFeature,
  campKindOfTemplate,
  featurePosition,
} from './editor/editorState';
import { EditorHistory } from './editor/history';
import { forestBrushCells, type ForestBrushSize, type ForestDensity, type ForestTreeTypeId } from './editor/forestBrush';
import { buildSurfaceIndex, liquidCellKeys, surfaceBrushOrigin, type GroundTextureId, type SurfaceBrushSize, type SurfaceCellDef } from './config/groundSurfaces';
import { leavesSettlementGround, SETTLEMENT_SURFACE, settlementGroundCells, settlementGroundShapes, type SettlementSite } from './render/settlementGround';
import { setActivePathMask } from './render/pathMask';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import {
  buildCellPreview,
  buildFootprintPreview,
  buildReliefBrushPreview,
  buildSurfaceBrushPreview,
  buildGhost,
  buildObstacleView,
  buildUnitGhost,
  buildUnitView,
  createSelectionRing as createEditorSelectionRing,
  createSelectionRingHitArea,
  makeGhostTransparent,
  TERRITORY_ERASE_PREVIEW_COLOR,
} from './editor/editorScene';
import { EditorUI, type PropertiesSubject } from './editor/editorUI';
import { downloadMapDef, exportMapDef, loadMapDefFromFile } from './editor/mapSerializer';
import { attachBallistaEngine, buildBallistaTowerPlatform, cloneBallistaForThumbnail, playBallistaShot, tickBallista } from './render/ballista';
import { BallistaImpactVfx } from './render/ballistaImpactVfx';
import { atelierBuildingPlans, atelierFactionOfKey, atelierModelOf, atelierShownLevel, createAtelierInstance, loadAtelierModels, setAtelierRankLevel } from './render/buildingAtelier';
import { planExitPoint, planFootprintBox, planRectBox, planToWorld } from './config/buildingPlans';
import { BattleSelection, isInScreenRect, pickEntityAtScreen, selectableUnitsInScreenRect, type ScreenRect } from './render/battleSelection';
import { attachUnitSelectionRing, createUnitSelectionRing, exposeRingsForShaderWarmup, placeUnitSelectionRing, teamColor, unitRingTone } from './render/unitSelectionRing';
import { ensureModels, loadEnvironmentAssets, obstacleModelKeys, type EnvironmentAssets } from './render/assetLibrary';
import { createBoard, createZonesGroup, placeGroundDemo, type Board, type BoardOptions } from './render/board';
import { groundDemoActive, setGroundNatural } from './render/groundDemo';
import { BIOMES, isBiomeId } from './data/biomes';
import { BuildingView } from './render/buildingView';
import { addPalisadeGateSpikes, buildPalisadeSegmentSpikes, buildWallPieceView, disposeWallPieceView, removePalisadeSpikes, tintWallGhost } from './render/palisade';
import { createHeroDeathEffect, type HeroDeathEffect } from './render/heroDeathVfx';
import { createProceduralLevelUpEffect, type LevelUpEffect } from './render/levelUpVfx';
import { BuildingNova } from './render/buildingNova';
import { createProceduralWhirlwindEffect, type WhirlwindEffect } from './render/whirlwindVfx';
import { planWallLine, segmentWallLine, WALL_ISSUE_LABELS, wallLength, wallOutwardSide, wallSegmentAt, type WallLinePlan, type WallPlacementContext, type WallPoint } from './core/wallLine';
import { ESSAI_PIEUX_INCLINES_REACH, getWallType, WALL_SPIKES, WALL_TYPES, wallGateCost, wallLineCost } from './data/walls';
import { isTechnologyAcquired, technologyCost } from './run/technologies';
import { crossesTerrainCliff } from './sim/geometry';
import { buildObstacleMesh, obstaclePlacementOffset, placeObstacleMesh } from './render/obstacleFactory';
import { GROUND_PALETTES, setGroundPalette } from './render/groundSurfaces';
import { buildCellGridLines, setTerrainRenderMode, TERRAIN_RENDER_MODES } from './render/terrainCells';
import { ChunkedTerrainView } from './render/terrainChunks';
import { HILL_SHAPES, setHillShape } from './render/hillShape';
import { setSurfaceBlendMode, setSurfaceBorder, SURFACE_BLEND_MODES, SURFACE_BORDERS, surfaceBlendSubdivisions } from './render/surfaceBlend';
import { LOOK_PRESETS, lookSettings, setLookPreset } from './render/look';
import { GROUND_LOOKS, setGroundLook, setGroundPresetTint, setGroundSwatchLight, setGroundVariation } from './render/groundLook';
import { VISUAL_PRESET_SETTINGS, VISUAL_PRESETS, type VisualPresetSettings } from './render/visualPreset';
import { setTuftTint } from './render/grassTufts';
import { mistShared, setActiveGroundMist, setMistLights, tickMistClock } from './render/groundMist';
import { dayNightCycleSeconds, nightFactorAt } from './render/dayNight';
import { setNightGlow } from './render/buildingKit';
import { BuildingDebris, type DebrisSource } from './render/buildingDebris';
import { OAK_MODELS, OAKS_ON, oakStats } from './render/oaks';
import { wallModelFor } from './render/wallModels';
import { piecesAtLevel } from './data/buildingModels';
import { LOCAL_PLAYER_COLOR } from './config/factions';
import { AMBIANCE_SETTINGS, ambiance } from './render/ambiance';
import { applyContactShadingTo, boxStamp, BUILDING_FEATHER, BUILDING_INSET, setActiveContactMap, wallStamp, type ContactStamp } from './render/contactMap';
import { setActiveWaterField, WaterField } from './render/waterField';
import { BERRY_BUSH_EMPTY_MODEL } from './render/props';
import { RELIEF_LOOKS, setReliefLook, setReliefShadows } from './render/reliefLook';
import { activeTerrain, intersectSculptSurface, intersectTerrain, setActiveTerrain, surfaceY } from './render/terrainSurface';
import { reliefBrushCore, reliefBrushOrigin, resolveMapHeightField, type ReliefBrushSize, type ReliefDelta, type SlopeDirection, type TerrainElevationCellDef, type TerrainHeightField } from './config/terrainElevation';
import { UnitMovePreview, type UnitMovePreviewItem } from './render/unitMovePreview';
import { DEFAULT_LAUNCH_HEIGHT, PlayerArrowView, preloadPlayerArrowModel } from './render/playerArrowView';
import { Projectiles } from './render/projectiles';
import { TowerArchers, type GarrisonedTower } from './render/towerArchers';
import { Renderer, type CameraViewState } from './render/renderer';
import { installPerfProbe, perfProbeRequested } from './render/perfProbe';
import { WarmLights } from './render/warmLights';
import { mistCloudUniforms, mistUnitMaskOn, setMistClearanceMap, setMistCloudsScene, setMistCloudUnits } from './render/mistClouds';
import { MistClearanceMap, mistClearanceSource, type ClearanceSource } from './render/mistClearance';
import { buildUnit } from './render/unitMesh';
import { UnitViews } from './render/unitViews';
import { preloadMageModel } from './render/mageRig';
import { preloadFantassinModel } from './render/fantassinRig';
import { preloadFantassinV2Model } from './render/fantassinV2Rig';
import { configureToonUnits, preloadToonFaction, preloadToonUnits, type ToonPaletteId, type ToonUnitKind } from './render/toonUnitRig';
import { preloadArcherModel } from './render/archerRig';
import { preloadSentinelModel } from './render/sentinelRig';
import { TelegraphView } from './render/telegraph';
import { FireballView } from './render/fireballView';
import { loadProjectileStyles } from './render/projectileStyles';
import { HealVfxView } from './render/healVfx';
import { SpellCastVfxView } from './render/spellCastVfx';
import { toonUnitPortrait } from './render/toonThumbnail';
import { MoveOrderFeedback } from './render/moveOrderFeedback';
import { AttackOrderFeedback } from './render/attackOrderFeedback';
import { SpellTargetFeedback } from './render/spellTargetFeedback';
import { TauntVfxView } from './render/tauntVfx';
import { VfxManager } from './render/vfx/VfxManager';
import {
  grantFirstRunPointIfNeeded,
  loadMetaProgress,
  registerWaveReached,
  resetMetaProgress,
  resetTalentPoints,
  saveMetaProgress,
  unlockTalent,
} from './run/metaProgress';
import { computeStartingGoldBonus } from './run/talentEffects';
import { computeEnemyUnitUpgradeEffects, enemyUnitUpgradeLevel } from './run/enemyWaveEffects';
import { effectiveBallistaMaxHp } from './run/ballistaUpgradeEffects';
import { buildingLevelOf, isUpgradableBuilding, typeRankLevel } from './run/buildingUpgrades';
import { depositCredit } from './run/depositBonus';
import { orderSeconds, recruitSeconds } from './run/orderSpeed';
import { canAffordCost, formatCost, formatMissingFor, payCost, stockCost, unitRecruitCost } from './run/stockCost';
import {
  cancelOrder,
  cancelTownResearch,
  completeOrders,
  heroLimitReason,
  isAnyBallistaUpgradePending,
  isBuildingUpgradePending,
  orderProgress,
  isTechnologyPending,
  queueBallistaUpgradeOrder,
  queueBuildingUpgradeOrder,
  queueTechnologyOrder,
  queueUnitOrder,
  syncTownLevelRanks,
  townResearchOrder,
  type OrderLedger,
} from './run/productionOrders';
import { applyRankEffectsToWorld } from './run/rankEffects';
import { getTechnology } from './data/technologies';
import { FOG_GRID_MARGIN, FOG_GUESSED_EXTRA, FogOfWar, markGameplayOverlay, type VisionSource } from './render/fogOfWar';
import { boxShape, circleShape, createRingMesh, drapedRingGeometry, OrderTargetRing, RING_LIFT, ringMaterial, setRingZoom, StaticRings, type OrderRingTarget, type RingShape, type StaticRingTarget } from './render/groundRing';
import { randomSeed } from './core/rng';
import { buildingAttackLaunchHeight, effectiveBuildingAttack, effectiveBuildingAttackRange, effectiveBuildingMaxHp, getEffectiveBuildingCost } from './run/buildingUpgradeEffects';
import { buildingAttackReach } from './sim/systems/buildingAttack';
import { buildingMaterialCost, canAffordMaterials, payMaterials } from './run/buildingCosts';
import { computePlayerUnitStats, playerUnitMaxHp } from './run/playerUnitStats';
import {
  effectivePlayerArrowCooldown,
  effectivePlayerArrowDamage,
  effectivePlayerArrowSpeed,
  effectivePlayerArrowStun,
  type BallistaFireMode,
} from './run/ballistaStats';
import { predictBallistaAimPoint, selectBallistaAutoTarget } from './sim/ballistaAuto';
import {
  battleBallistaInfo,
  type EntityInfoAction,
  battleBuildingInfo,
  battleGroupInfo,
  battleUnitInfo,
  courtFootprintTiles,
  formatOrderSeconds,
  heroCardInfo,
  heroSheetInfo,
  ownedBuildingInfo,
  buildingUpgradeRowsAndAction,
  houseFieldRowsAndAction,
  passiveProductionRows,
  type EntityInfoViewModel,
  resourceNodeInfo,
} from './run/entityInfo';
import {
  applyWaveVictory,
  computeEnemyWaveComposition,
  createNewRun,
  formatGold,
  roundGold,
  type OwnedBuilding,
  type RunState,
} from './run/runState';
import { displayedUpgradeLevel, runUpgradeLevel, type PlayerProgression, type RunUpgradeLevels } from './run/runUpgrades';
import { type Entity, type Team } from './sim/entity';
import { canRepair, type PlayerCommand } from './sim/orders';
import { playerArrowCooldown, playerArrowInFlight, type ArrowShotSpec } from './sim/playerArrow';
import { FARM_NODE_ID_BASE, World } from './sim/world';
import type { EnemyReinforcementPlan, EnemyReinforcementSpawn } from './sim/systems/enemyReinforcements';
import { enemyEmptyFieldSpawnTicks, enemyGroupDelayTicks, splitEnemyWaveComposition } from './run/enemyWaveGroups';
import { initAudio, persistAudioSettings } from './audio';
import { BuildingRotationHint } from './ui/buildingRotationHint';
import { DesktopCursorConfinement } from './ui/desktopWindow';
import { WaveIndicator } from './ui/waveIndicator';
import { BallistaIndicator, type BallistaStatus } from './ui/ballistaIndicator';
import { EntityInfoPanel } from './ui/entityInfoPanel';
import { CharacterWorkshop } from './workshop/workshopUI';
import { BuildingWorkshop } from './buildingWorkshop/buildingWorkshopUI';
import { mountAtelierPreviewPanel } from './ui/atelierPreviewPanel';
import { heroActionShortcutSlot, HeroHud, type HeroCardState, type HeroHudState } from './ui/heroHud';
import { TownLevelBanner } from './ui/townLevelBanner';
import { townLevelUpNews } from './run/townLevelNews';
import { HeroInventoryPanel } from './ui/heroInventory';
import { ItemEditor } from './itemEditor/itemEditorUI';
import { equippedHandVisuals } from './run/heroEquipment';
import { createHeroInventory, inventoryItems, type HeroInventory, type InventoryAction } from './sim/inventory';
import { CARGO_LABELS, cargoTotal, HARVEST_NODE_KINDS, harvestNodeCapacity, harvestNodeName } from './data/resources';
import { EconomyHud, type UnitCounterKind } from './ui/economyHud';
import { ActionProgressBar } from './ui/actionProgress';
import { EQUIPMENT, type EquipmentSlot } from './data/equipment';
import { applyHeroEquipmentVisual } from './render/heroEquipmentView';
import { ItemDropViews } from './render/itemDropViews';
import { BuildMenu, type BuildChoice, type BuildMenuGroup } from './ui/buildMenu';
import { KeyHighlights } from './ui/keyHighlight';
import { buildMinimapTerrain, Minimap, type BuildingMark, type MinimapDot, type MinimapFrame, type MinimapTerrain } from './ui/minimap';
import { makeOrientedBox } from './core/orientedBox';
import { WorldLabel } from './ui/worldLabel';
import { DEFAULT_HERO_ID, getHero, HEROES, heroForUnit, heroKit, type HeroDef } from './data/heroes';
import { getSpell } from './data/spells';
import { INITIAL_EXPLORED_RADIUS, setCampVisionBonus } from './data/vision';
import { REPAIR_FULL_SECONDS, CHEST_OPEN_SECONDS, CONSTRUCTION_START_HP_FRACTION, HERO_HARVEST_FACTOR, HERO_LEVELS, HERO_UNIT_ID, PICKUP_SECONDS } from './data/hero';
import { campLayoutOf, expandMapCamps } from './data/campLayout';
import { expandStartingBase, STARTING_BASE_WALLS_BUILT, startingBaseGrow, startingBaseObstacles, startingBaseLayoutOf, type StartingBaseDisc, type StartingBaseLayout } from './config/startingBase';
import { CAMP_KINDS, getCampKind } from './data/camps';
import { campSpecOf } from './run/camps';
import { isChestLocked, type Chest } from './sim/systems/camps';
import { CampViews } from './render/campViews';
import { RallyMarkers } from './render/rallyMarkers';
import { formatRepairCost, repairCost, repairRefund, type RepairCost } from './run/buildingRepair';
import { DestructibleViews } from './render/destructibleViews';
import { FISH_SCHOOL_PROP_MODEL, isFishSchoolObstacle, isSmallDeposit, resourceOfObstacle, type ResourceKind, type ResourceNode } from './config/resourceNodes';
import type { HeroEvent } from './sim/systems/hero';
import { CombatOverlay } from './ui/combatOverlay';
import { spawnCoinPopup } from './ui/coinPopup';
import { DebugPanel } from './ui/debug';
import { Screens } from './ui/screens';
import { SelectionBox } from './ui/selectionBox';
import { TalentPointToast } from './ui/talentPointToast';
import { WaveTransition } from './ui/waveTransition';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new Renderer(canvas);
const world = new World();
const unitViews = new UnitViews();
// Cap du rendu vers la source pendant un geste de recolte (2026-11-05) : la
// position de la source de l'ordre `harvest`, lue ici (le rendu ne connait
// pas World).
unitViews.setWorkTargetResolver((e) => {
  if (e.order.type === 'harvest') return world.resourceNodes.get(e.order.nodeId) ?? null;
  // Chantier, reparation (2026-11-21) : le constructeur regarde le mur qu'il frappe.
  if (e.order.type === 'build' || e.order.type === 'repair') {
    const site = world.getById(e.order.targetEntityId);
    return site ? closestPointOnSite(e, site) : null;
  }
  return null;
});
// Cap de combat vers une cible batiment ou palissade (2026-11-23) : unitViews.sync ne recoit que les unites ;
// le point de l'emprise le plus proche de l'attaquant (rendu seulement, aucune regle de combat).
unitViews.setFacingTargetResolver((e, targetId) => {
  const target = world.getById(targetId);
  return target?.alive ? closestPointOnSite(e, target) : null;
});
const combatOverlay = new CombatOverlay(renderer);
const projectiles = new Projectiles();
const playerArrowView = new PlayerArrowView();
const waveIndicator = new WaveIndicator();
const buildingRotationHint = new BuildingRotationHint();

// Pendant la bataille, le joueur est toujours en controle RTS : clic gauche
// pour selectionner, clic droit pour ordonner. La Baliste tire avec Q (voir
// fireBallistaFromKey) ; un seul HUD affiche son etat, sa recharge et la
// selection.
const ballistaIndicator = new BallistaIndicator();
const entityInfoPanel = new EntityInfoPanel((id, payload) => onEntityInfoAction(id, payload));
// Les unites selectionnees ont l'anneau commun (render/unitSelectionRing.ts).
const battleSelection = new BattleSelection();
renderer.scene.add(battleSelection.group);
// Unites ENNEMIES inspectees (clic ou rectangle sans allie) : meme mecanique
// d'ids et d'anneaux que la selection, mais une instance a part, jamais lue
// par un ordre RTS (clic droit, S, groupe : tous lisent battleSelection).
// Jamais active en meme temps que battleSelection.
const battleEnemyInspection = new BattleSelection();
renderer.scene.add(battleEnemyInspection.group);
/** HUD du Heros : encart haut a gauche (portrait, PV, mana, sort en cours,
 *  sorts, inventaire), barre d'XP en bas, sac et stocks (ui/heroHud.ts). */
const heroHud = new HeroHud((heroId) => onHeroPortrait(heroId), (spellId) => armSpellTargeting(spellId), () => toggleHeroInventory());
/** Surbrillance clavier des boutons du HUD (sorts, Inventaire, Construire ; ui/keyHighlight.ts). */
const keyHighlights = new KeyHighlights();
/** Inventaire du Heros (touche I, bouton du HUD) : statistiques, sorts,
 *  equipement ; remplace sa fiche (ui/heroInventory.ts). */
const heroInventory = new HeroInventoryPanel(
  () => heroInventory.close(),
  (action) => heroInventoryAction(action),
  loadInventoryWindowPosition(),
  saveInventoryWindowPosition,
  (message) => waveIndicator.flash(message),
);
/** Ligne economique permanente (stock utilisable, population), en haut a droite. */
const economyHud = new EconomyHud();
// Compteurs Villageois et Militaires (2026-12-05) : une unite du type au hasard, selectionnee, camera centree.
economyHud.onPick = (kind) => pickRandomUnit(kind);
/** Barre d'action globale, centree au-dessus de la barre d'XP. */
const actionProgressBar = new ActionProgressBar();
// HUD V1 : l'action en cours du Heros actif s'affiche dans son bloc, au-dessus de ses sorts.
actionProgressBar.mount(heroHud.actionMount());
const telegraphView = new TelegraphView();
const fireballView = new FireballView();
const healVfxView = new HealVfxView();
// Retour visuel des ordres de deplacement acceptes (voir le consommateur de
// world.commandResults dans onStep).
const moveOrderFeedback = new MoveOrderFeedback();
// Ordre d'attaque accepte : anneau d'unite commun qui clignote brievement
// sous la cible (meme taille que la selection et l'inspection).
const attackOrderFeedback = new AttackOrderFeedback();
const spellTargetFeedback = new SpellTargetFeedback();
const tauntVfxView = new TauntVfxView();
const vfxManager = new VfxManager(fireballView);

// Map actuellement chargee : premiere etape du chantier editeur (voir
// config/mapDef.ts) — le jeu lit desormais une MapDef plutot que des
// constantes codees en dur, pour qu'une map produite par un futur editeur
// soit directement chargeable ici sans rien changer d'autre. `let` (pas
// `const`) depuis "Tester le scenario" (voir testScenario) : le temps du
// test, currentMap devient temporairement la map en cours d'edition, puis
// revient a la map d'avant le test au retour dans l'editeur — le Mode survie
// ne doit jamais voir la map de test. Carte de depart du Mode survie :
// survivalBaseMap ci-dessous, jamais mutee (l'expansion produit de nouvelles
// MapDef).
// Carte du Mode survie (2026-11-01, Hero RTS) : PROCEDURALE par defaut
// (config/maps/proceduralSurvival.ts), une nouvelle graine par run ; `?seed=N`
// fixe la graine. `?map=arena` garde l'ancienne arene officielle
// (SURVIVAL_BASE_MAP, avec son agrandissement E4), `?map=island` l'arene
// candidate (config/maps/islandArena.ts, sans ses unites de scenario).
// Debogage, jamais enregistre ; l'editeur s'ouvre toujours sur l'arene
// officielle.
const survivalUrl = new URLSearchParams(location.search);
const survivalMapParam = survivalUrl.get('map');
const survivalUrlSeed = survivalUrl.get('seed') !== null ? Number(survivalUrl.get('seed')) >>> 0 : null;
// Taille du monde (2026-11-18, G55) : `?worldArea=N` multiplie la surface de la carte procedurale ;
// absent : format standard SURVIVAL_STANDARD_AREA (×20 : disque de rayon 208 dans 420 x 420, valide
// par Antoine) ; `?worldArea=1` : carte de reference 96 x 96 (comparaisons, tests). Toutes les runs de
// la page gardent cette taille.
const survivalWorldArea = survivalWorldDims(Number(survivalUrl.get('worldArea') ?? SURVIVAL_STANDARD_AREA)).area;
// Richesse du monde (2026-11-18, G56, paliers valides par Antoine) : `?wood=N&stone=N&gold=N`, paliers 1 (Tres faible)
// a 5 (Tres forte) ; absent ou invalide : 3 (Moyenne). Toutes les runs de la page gardent ces paliers.
// Biome (G83, data/biomes.ts) : ?biome=prairie|clairiere|foret|aride|desert|auto ; absent : reference G79.
// ESSAI (recherche) : options de monde de l'essai (config/essaiMonde.ts) : ?monde=collines,camp,biomes,cascade ;
// passe « rivieres, relief et pieux » : absent avec essai=tout, le monde de reference (mondeDeLAdresse).
const survivalWorldRichness = survivalRichness({ wood: survivalUrl.get('wood') ?? undefined, stone: survivalUrl.get('stone') ?? undefined, gold: survivalUrl.get('gold') ?? undefined, biome: survivalUrl.get('biome') ?? undefined, monde: mondeDeLAdresse(survivalUrl) });
/** Carte de depart d'une run (2026-11-18 : generation hors du fil principal, run/survivalWorld.ts ;
 *  `?map=island` et `?map=arena` : cartes fixes, rien a generer). `onProgress` : etapes de la generation. */
function survivalMapFor(seed: number, onProgress: (fraction: number, label: string) => void): Promise<MapDef> {
  if (survivalMapParam === 'island') return Promise.resolve({ ...ISLAND_ARENA_MAP, playerUnits: [], enemyUnits: [] });
  if (survivalMapParam === 'arena') return Promise.resolve(SURVIVAL_BASE_MAP);
  return generateSurvivalWorld(seed, survivalWorldArea, withBuildingPlans(survivalWorldRichness), (fraction, step) => onProgress(fraction, `Génération du monde : ${SURVIVAL_GEN_LABELS[step]}`));
}
/** BATIMENTS D'ATELIER (G85, 2026-11-28) : plans au sol des modeles a collisions que le jeu montre (forum de l'Hotel
 *  de ville, valide), lus des modeles charges, joints aux reglages du monde : ils voyagent jusqu'au Worker (chemins du
 *  village) et sont notes dans la carte (MapDef.startingBase.plans), ou la partie les relit (courtBuildingObstacle).
 *  Partie, carte procedurale et apercu de la survie de l'editeur : le meme monde. Aucun modele a collisions : rien. */
function withBuildingPlans(richness: SurvivalRichness): SurvivalRichness {
  const plans = atelierBuildingPlans();
  return plans ? { ...richness, plans } : richness;
}
/** Lien de partie qui rejoue ce monde : graine, surface (toujours ecrite, 2026-11-18 : le lien ne depend
 *  pas du format standard du moment) et paliers hors valeurs par defaut. */
function survivalGameLink(seed: number, area: number, richness: SurvivalRichness): string {
  // INTEGRATION G84 (2026-11-27) : le monde d'une partie ordinaire est le monde de reference (config/essaiMonde.ts) : il
  // s'ecrit SANS parametre `monde` (lien court, comme avant). Un monde sans aucune option (camp standard, relief du jeu
  // d'avant) s'ecrit `monde=` (vide) ; tout autre, avec ses mots. La hauteur du relief n'est notee que si l'adresse en
  // impose une (essais).
  const monde = essaiMondeQuery(richness.essai);
  const parts = [`seed=${seed}`, `worldArea=${area}`, richnessQuery({ ...richness, essai: undefined }), monde === `monde=${MONDE_REFERENCE}` ? '' : monde || 'monde='];
  const height = survivalUrl.get('hauteur');
  if (height) parts.push(`hauteur=${height}`);
  return `${location.origin}${location.pathname}?${parts.filter((q) => q !== '').join('&')}`;
}
/** Biome d'une carte generee (G83) : son libelle, ou null (carte sans biome : reference G79). */
const generatedBiome = (g: MapDef['generator']): string | null => (g?.biome && isBiomeId(g.biome) ? BIOMES[g.biome].label : null);
const richnessText = (r: SurvivalRichness): string => `bois ${RICHNESS_LABELS[r.wood - 1]!.toLowerCase()} · pierre ${RICHNESS_LABELS[r.stone - 1]!.toLowerCase()} · or ${RICHNESS_LABELS[r.gold - 1]!.toLowerCase()}${r.biome ? ` · biome ${r.biome === 'auto' ? 'automatique' : BIOMES[r.biome].label.toLowerCase()}` : ''}`;
/** Parametres d'un monde de Survie, en clair (ecrans de chargement). */
function survivalWorldText(seed: number, area: number, richness: SurvivalRichness): string {
  if (survivalMapParam === 'island' || survivalMapParam === 'arena') return `carte fixe (?map=${survivalMapParam})`;
  const size = survivalWorldDims(area).size;
  return `graine ${seed} · surface ×${area} · ${size} × ${size}\n${richnessText(richness)}`;
}

// ---- Ecran de chargement (2026-11-18, ui/loadingScreen.ts) ------------------------------------------
// Affiche par index.html des le debut du chargement de la page ; repris ici pour l'ouverture du jeu,
// le lancement d'une partie et l'apercu de la survie dans l'editeur. Parts des etapes : durees mesurees
// (×20, mode dev, Edge, cache des shaders chaud : ouverture ~18 s, lancement 2 a 4 s, partie suivante
// avec un nouveau monde ~18 s ; KNOWN_ISSUES.md KI-78). Aucune touche du jeu pendant un chargement (sauf sur l'ecran
// lui-meme : bouton d'une erreur).
const loadingScreen = new LoadingScreen();
/** Rendu de la scene suspendu pendant un chargement, jusqu'a l'etape « Preparation de l'affichage » :
 *  l'ecran couvre tout, et une image d'un etat intermediaire (partie a moitie mise en place) compilait
 *  pour rien ses propres shaders (~8 s sans cache, mesure). La simulation et l'ecran continuent. */
let sceneRenderHeld = false;
(window as unknown as { arrowLoading: unknown }).arrowLoading = { state: () => loadingScreen.state(), log: loadingScreen.log };
window.addEventListener('keydown', (event) => {
  if (!loadingScreen.active || (event.target instanceof Node && document.getElementById('loading-screen')?.contains(event.target))) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
/** Etapes de la construction d'un plateau (createBoard), dans l'ordre. */
const BOARD_STAGES: readonly LoadingStage[] = [
  { id: 'terrain', label: 'Construction du sol', weight: 50 },
  { id: 'board-models', label: 'Modèles des décors', weight: 1 },
  { id: 'obstacles', label: 'Pose des décors', weight: 2 },
  { id: 'decor', label: 'Regroupement des décors', weight: 8 },
  { id: 'finish', label: 'Herbe et brume', weight: 4 },
];
const GENERATION_STAGE: LoadingStage = { id: 'generation', label: 'Génération du monde', weight: 12 };
const DISPLAY_STAGE: LoadingStage = { id: 'display', label: 'Préparation de l’affichage', weight: 9 };
/** Progression de createBoard vers l'ecran de chargement, avec une pause d'affichage toutes les ~60 ms. */
function boardLoadingProgress(): NonNullable<BoardOptions['onProgress']> {
  const slice = paintSlicer();
  return (part, done, total) => {
    const within = total > 0 ? done / total : 1;
    if (part === 'terrain') loadingScreen.stage('terrain', within);
    else if (part === 'obstacles') loadingScreen.stage('obstacles', within);
    else if (part === 'models') loadingScreen.stage('board-models', null);
    else loadingScreen.stage(part, done >= total ? 1 : null);
    return part === 'terrain' || part === 'obstacles' ? slice() : nextPaint();
  };
}
/** Echec du chargement a l'ouverture du jeu (modeles, interface) : message et rechargement de la page ; la
 *  suite du chargement ne reprend jamais. */
function bootFailure(error: unknown): Promise<never> {
  loadingScreen.fail(`Le jeu n’a pas pu être chargé.\n${error instanceof Error ? error.message : String(error)}`, 'Recharger la page', () => location.reload());
  console.error(error);
  return new Promise<never>(() => undefined);
}

// Ouverture du jeu (2026-11-19) : le menu ne depend d'aucun monde de Survie. Aucune generation ici, meme
// avec `?seed`, `?worldArea` ou des paliers (lus plus haut, appliques au lancement) : le monde est prepare
// au clic sur « Lancer la partie » (launchNewRun), ou dans l'editeur sur « Aperçu survie ». Etapes de
// l'ouverture : scripts, modeles des unites, des batiments, premieres images.
loadingScreen.extend('Arrow Tactics', '', [
  { id: 'scripts', label: 'Chargement du jeu', weight: 30 },
  { id: 'models', label: 'Modèles des unités', weight: 30 },
  { id: 'buildings', label: 'Modèles des bâtiments', weight: 10 },
  DISPLAY_STAGE,
]);
loadingScreen.stage('models', 0);
await nextPaint();
/** Carte du menu (2026-11-19) : petit disque vierge (aucun generateur, aucun decor), seulement pour que le
 *  plateau, la simulation et la Baliste aient une carte avant la premiere partie ; jamais jouee. Fond des
 *  ecrans du menu opaque tant qu'aucune partie n'a ete lancee (classe `no-world` du body, ui/style.css). */
const MENU_MAP: MapDef = { ...createBlankMap(8), name: 'Menu' };
document.body.classList.add('no-world');
/** Carte de depart de la run suivante : MENU_MAP jusqu'au premier lancement (alors generee). */
let survivalBaseMap: MapDef = MENU_MAP;
/** Vrai une fois la carte de depart utilisee par une run : la suivante en
 *  genere une nouvelle (carte procedurale). */
let survivalMapUsed = false;
/** Numero de la derniere preparation de monde demandee (lancement, apercu de l'editeur) : le resultat d'une
 *  preparation plus ancienne n'est jamais applique (2026-11-19). */
let worldRequest = 0;
let currentMap: MapDef = survivalBaseMap;
world.setMap(currentMap);
// Panneau d'essai G83 (`?essai`, ui/trialPanel.ts) : camera, carte en cours.
trialHooks.goTo = (x, z) => renderer.setViewState({ ...renderer.getViewState(), targetX: x, targetZ: z });
trialHooks.view = () => renderer.getViewState();
trialHooks.map = () => currentMap;
trialHooks.buildable = (cellX, cellZ) => buildingPlacementWorld().isBuildableCell(cellX, cellZ);
trialHooks.placement = (buildingId, x, z, rotationY) => checkBuildingPlacement(buildingId, x, z, rotationY, buildingPlacementWorld());
// ESSAI (suite de G84) : pieux defensifs poses sans attendre la recherche (aide du panneau d'essai, pour juger les
// portes ameliorees tout de suite ; degats compris, comme apres la recherche). Sans `?essai` : jamais.
let essaiPieux = false;
trialHooks.pieux = (on) => { essaiPieux = on; syncWallSpikesRule(); };
// ESSAI (passe « rivieres, relief et pieux ») : pieux inclines (etat `pieuxInclines`) : la zone de degats suit leurs
// pointes (data/walls.ts ESSAI_PIEUX_INCLINES_REACH) ; regle refaite a chaque reglage de l'essai (sans effet sans regle).
if (ESSAI_G84) surEssai(() => { if (world.wallSpikes) syncWallSpikesRule(); });
// ESSAI (passe « relief, eau, climat, camp ») : la partie est lancee (un « Aller a » du panneau tient), et groupe
// d'essai pose devant l'Hotel de ville (un Paladin s'il n'y en a pas, huit fantassins, sans cout) pour juger tout de
// suite les pentes, les detours d'escarpement et les traces de pas. Aides du panneau : sans `?essai`, jamais.
trialHooks.inGame = () => inBattlePhase();
trialHooks.groupe = () => {
  if (!inBattlePhase() || !usesHeroRtsRules(currentMap)) return 0;
  const hasHero = world.entities.some((e) => e.alive && e.team === 'player' && !!e.hero);
  const ids = [...(hasHero ? [] : [HERO_UNIT_ID]), ...Array.from({ length: 8 }, () => 'fantassin')];
  const slots = computeArmyFormation(ids, currentMap);
  ids.forEach((unitId, i) => {
    const at = slots[i] ?? currentMap.ballista ?? { x: 0.5, z: 0.5 };
    if (unitId === HERO_UNIT_ID) createPlayerHero(unitId, at.x, at.z);
    else rememberPlayerUnitLevel(world.spawn(unitId, 'player', at.x, at.z, undefined, ...playerUnitSpawnArgs(unitId)));
  });
  return ids.length;
};

/** Relief de la carte en jeu (currentMap), pour les regles de pose des
 *  batiments et des murs. */
function gameTerrain(): TerrainHeightField {
  return resolveMapHeightField(currentMap);
}

let groundVariationMap: MapDef | null | undefined;
// Preset visuel actif en jeu (render/visualPreset.ts ; null hors `meadow`) et dernier etat applique
// aux lumieres (true : lumieres officielles de l'editeur, false : celles du preset).
let activeVisualPreset: VisualPresetSettings | null = null;
let editorLightsApplied: boolean | null = null;

/** Surface active du rendu (render/terrainSurface.ts) : le brouillon dans
 *  l'editeur, sinon la carte en jeu (y compris pendant « Tester le
 *  scénario »). Appelee a chaque frame et apres chaque changement de carte
 *  ou de relief, avant de (re)construire des meshes poses au sol. */
function syncActiveTerrain(): void {
  setActiveTerrain(survivalPreview ? survivalPreview.field : inEditorMode && editorState ? editorState.heightField() : gameTerrain());
  // Brume atmospherique : en jeu seulement, l'editeur reste un outil net sur fond noir.
  renderer.setAtmosphereActive(!inEditorMode);
  // Lumieres : celles du preset visuel en jeu ; l'editeur garde toujours les lumieres officielles
  // (`atmospheric`), meme sous `?visualPreset=clear|moody` (environnement de travail neutre).
  if (activeVisualPreset && editorLightsApplied !== inEditorMode) {
    editorLightsApplied = inEditorMode;
    renderer.applyVisualPreset(inEditorMode ? VISUAL_PRESET_SETTINGS.atmospheric : activeVisualPreset);
  }
  // Variantes de l'herbe (render/groundLook.ts) : celles de la carte en jeu, neutres dans l'editeur.
  // Apercu de la survie (2026-11-18) : les variantes de la carte apercue, comme en jeu.
  const variationMap = survivalPreview ? survivalPreview.map : inEditorMode ? null : currentMap;
  if (variationMap !== groundVariationMap) {
    groundVariationMap = variationMap;
    setGroundVariation(variationMap?.generator?.seed ?? 0, variationMap ? startingBaseLayoutOf(variationMap)?.origin ?? null : null);
  }
}

// Limite du deplacement de la camera en jeu : le point vise reste a moins de
// CAMERA.maxTargetDistanceFromTerrain cases du terrain de la carte courante.
// Ni dans l'editeur ni pendant son test.
let cameraBoundsMap: MapDef | null = null;
let cameraBoundsCells: readonly CellCorner[] = [];
/** Cases de la carte (cles), pour accepter sans balayage un point vise au-dessus du terrain
 *  (2026-11-18, grand monde : 136 000 cases parcourues a chaque deplacement de camera). */
let cameraBoundsKeys = new Set<string>();
renderer.setTargetConstraint((x, z) => {
  if (inEditorMode || inTestMode) return null;
  if (cameraBoundsMap !== currentMap) {
    cameraBoundsMap = currentMap;
    cameraBoundsCells = resolveMapCells(currentMap);
    cameraBoundsKeys = new Set(cameraBoundsCells.map((c) => cellKey(c.x, c.z)));
  }
  if (cameraBoundsKeys.has(cellKey(Math.floor(x), Math.floor(z)))) return { x, z };
  return clampToCellsDistance(cameraBoundsCells, x, z, CAMERA.maxTargetDistanceFromTerrain);
});

// Direction graphique OFFICIELLE (2026-11-02, choix d'Antoine) : ces
// reglages sont les valeurs par defaut ; chaque parametre d'URL reste une
// surcharge de laboratoire (`?look=baseline`, `?groundLook=baseline`,
// `?surfaceBlend=irregular`, `?relief=baseline`, `?surfaceBorder=off` rendent
// l'ancien rendu). `?hills=organic` reste experimental, jamais par defaut.
// Le fond reste noir (render/renderer.ts) hors brume.
// 2026-11-06 (demande d'Antoine) : `meadow` remplace `rich` (prairie et touffes) ; `?groundLook=rich` rend le sol d'avant.
// 2026-11-06 (Graphic Lab V2 clos) : preset visuel `atmospheric` officiel (lumieres, brume, fond ; ci-dessous).
const OFFICIAL_LOOK = { look: 'stylized', groundLook: 'meadow', surfaceBlend: 'organic', relief: 'hybrid', surfaceBorder: 'marquee' } as const;

// Sol : herbe classique par defaut ; `?sol=<palette>` pour comparer les
// variantes visuelles (render/groundSurfaces.ts : variee, stylisee, pixel,
// catalogue, ou une texture du lot seule, ex. `?sol=herbe-dense`), en
// attendant le choix d'Antoine. Avant toute construction de plateau.
const groundParam = new URLSearchParams(location.search).get('sol');
const groundPalette = GROUND_PALETTES.find((p) => p === groundParam);
if (groundPalette) setGroundPalette(groundPalette);
// Rendu du terrain : `faceted-plus` par defaut (render/terrainStylized.ts) ;
// temoins de comparaison `?terrain=grid` (case par case), `faceted` et
// `faceted-plus-shadow` (ombres du terrain, experimental).
// Purement visuel, jamais enregistre dans une carte.
const terrainParam = new URLSearchParams(location.search).get('terrain');
const terrainMode = TERRAIN_RENDER_MODES.find((m) => m === terrainParam);
if (terrainMode) setTerrainRenderMode(terrainMode);
// Transitions entre surfaces du dessus : `organic` par defaut (OFFICIAL_LOOK), `irregular` avant
// (render/surfaceBlend.ts) ; temoin `?surfaceBlend=hard` (frontiere case par
// case) ; `lisiere`, `melange` et `organic` en comparaison. Purement visuel.
const blendParam = new URLSearchParams(location.search).get('surfaceBlend') ?? OFFICIAL_LOOK.surfaceBlend;
const blendMode = SURFACE_BLEND_MODES.find((m) => m === blendParam);
if (blendMode) setSurfaceBlendMode(blendMode);
// Collines : `grid` par defaut (pentes planes) ; `?hills=organic`
// EXPERIMENTAL (render/hillShape.ts) : pentes en S et coins arrondis, meme
// grille, memes niveaux et falaises. Rendu facette seulement (pas le temoin
// `?terrain=grid`). Purement visuel. Apres le mode des transitions : meme
// sous-grille.
const hillsParam = new URLSearchParams(location.search).get('hills');
const hillShape = HILL_SHAPES.find((s) => s === hillsParam);
if (hillShape && terrainMode !== 'grid') setHillShape(hillShape, surfaceBlendSubdivisions());
// Bordure de contact en `organic` : `marquee` par defaut (OFFICIAL_LOOK) ; `off`, `subtile`
// et `marquee` en comparaison. Purement visuel.
const borderParam = new URLSearchParams(location.search).get('surfaceBorder') ?? OFFICIAL_LOOK.surfaceBorder;
const borderLevel = SURFACE_BORDERS.find((b) => b === borderParam);
if (borderLevel) setSurfaceBorder(borderLevel);
// Lookdev : `stylized` par defaut (OFFICIAL_LOOK) ; `baseline` (ancien rendu), `?look=stylized` et
// `?look=stylized-strong` (render/look.ts) reglent lumieres, fond et teintes
// du sol ; `stylized` est celui de la combinaison de reference (avec
// `?groundLook=living`). Purement visuel.
const lookParam = new URLSearchParams(location.search).get('look') ?? OFFICIAL_LOOK.look;
const lookPreset = LOOK_PRESETS.find((l) => l === lookParam);
if (lookPreset) {
  setLookPreset(lookPreset);
  renderer.applyLook(lookSettings());
}
// Matiere du sol : `meadow` par defaut (OFFICIAL_LOOK) ; `baseline` (ancien rendu), `?groundLook=macro`,
// `layered`, `living` (render/groundLook.ts ; `living` = direction
// retenue), `rich` et `organic` (en comparaison). Purement visuel, avant toute
// construction de plateau.
// Eclairement de la scene : vignettes de l'outil Surface en `living`.
const groundLookParam = new URLSearchParams(location.search).get('groundLook') ?? OFFICIAL_LOOK.groundLook;
const groundLook = GROUND_LOOKS.find((l) => l === groundLookParam);
if (groundLook) setGroundLook(groundLook);
// Preset visuel (render/visualPreset.ts). DECIDE (Antoine, 2026-11-06, Graphic Lab V2 clos) :
// `atmospheric` est le rendu OFFICIEL, sans parametre d'URL ; `?visualPreset=clear` et `moody` restent
// des variantes de developpement et de comparaison. Un preset regle lumieres (apres `?look=`), brume
// et fond, teintes du sol et des touffes, avec `meadow` seulement ; `rich` et les autres temoins n'en
// recoivent rien. L'editeur garde les lumieres d'`atmospheric` (syncActiveTerrain). La brume
// (render/look.ts) : `?atmosphere=clear` la retire de tout preset, comparaison de developpement,
// jamais un reglage du joueur.
const visualPresetParam = new URLSearchParams(location.search).get('visualPreset');
const visualPreset = VISUAL_PRESETS.find((p) => p === visualPresetParam) ?? 'atmospheric';
const presetSettings = groundLook === 'meadow' ? VISUAL_PRESET_SETTINGS[visualPreset] : null;
if (presetSettings) {
  activeVisualPreset = presetSettings;
  editorLightsApplied = false;
  renderer.applyVisualPreset(presetSettings);
  setGroundPresetTint(presetSettings.groundTint, presetSettings.grassTint);
  setTuftTint(presetSettings.tuftTint);
}
setGroundSwatchLight(renderer.groundIrradiance());
if (presetSettings && new URLSearchParams(location.search).get('atmosphere') !== 'clear') renderer.enableAtmosphere(presetSettings.atmosphere);
// Voile de brume basse (render/groundMist.ts, rendu officiel 2026-11-07) : `?groundMist=` est lu par
// le module lui-meme a l'import (des materiaux partages sont crees avant ce point) ; `fog` par defaut.
// Habillage du relief : `hybrid` par defaut (OFFICIAL_LOOK) ; `baseline` (ancien rendu), `?relief=roche`,
// `?relief=massif` et `?relief=hybrid` (render/reliefLook.ts), en
// comparaison ; `&reliefShadows=on|off` force les ombres du relief. Purement
// visuel, avant toute construction de plateau.
const reliefParam = new URLSearchParams(location.search).get('relief') ?? OFFICIAL_LOOK.relief;
const reliefLook = RELIEF_LOOKS.find((l) => l === reliefParam);
if (reliefLook) setReliefLook(reliefLook);
const reliefShadowsParam = new URLSearchParams(location.search).get('reliefShadows');
if (reliefShadowsParam === 'on' || reliefShadowsParam === 'off') setReliefShadows(reliefShadowsParam === 'on');

// Chargement asynchrone : les rochers/arbres viennent de vrais modeles .glb
// (voir render/assetLibrary.ts), pas de geometrie generee — le reste de
// l'initialisation attend que le plateau soit pret (top-level await, natif
// aux modules ES que Vite sert). Le Mage et le Fantassin riggés (voir
// render/mageRig.ts, render/fantassinRig.ts) sont precharges EN PARALLELE
// ici : `buildUnit`/`buildMage`/`buildFantassin` doivent rester synchrones
// ensuite (l'apercu de placement ET l'editeur de maps les appellent sans
// savoir qu'un chargement reseau est en jeu), donc ce chargement doit etre
// termine avant que le menu principal ne devienne interactif.
// `board` reste mutable : reassigne par rebuildGameBoardVisuals quand une
// nouvelle run change de carte (carte procedurale, nouvelle graine) — le
// tout premier plateau charge ici est celui de la premiere carte generee.
const footmanParam = new URLSearchParams(location.search).get('footman');
// Laboratoire unites Toon RTS : `?toonUnits=human` (Fantassin, Archer, Mage)
// ou une liste (`fantassin,mage`), `barbarian`, `human,barbarian` (humains
// contre barbares) ; `&toonMix=1` (une sur deux, avec les
// unites officielles) ; `&toonColors=green,orange` (palettes du joueur et de
// l'ennemi). Purement visuel, voir toonUnitRig.ts.
const labParams = new URLSearchParams(location.search);
configureToonUnits(labParams.get('toonUnits'), labParams.get('toonMix') === '1', labParams.get('toonColors'));
const bootPreloads = Promise.all([
  preloadMageModel(),
  preloadFantassinModel(),
  // Footman V2 par defaut ; `?footman=v1` revient explicitement a l'ancien
  // Fantassin. Ne rejette jamais (repli V1 si un asset manque, voir
  // fantassinV2Rig.ts).
  footmanParam === 'v1' ? Promise.resolve() : preloadFantassinV2Model(),
  preloadToonUnits(),
  // Unites neutres barbares (data/units.ts) : leurs modeles Toon RTS, quel
  // que soit `?toonUnits=` ; ne rejette jamais (repli : modele humain).
  preloadToonFaction('barbarian'),
  preloadArcherModel(),
  preloadSentinelModel(),
  preloadPlayerArrowModel(),
]);
// Plateau de la carte du menu (petit disque vierge), pendant le chargement des modeles des unites.
let board: Board = await createBoard(currentMap).catch(bootFailure);
loadingScreen.stage('models', null);
await bootPreloads.catch(bootFailure);
renderer.scene.add(board.group);
renderer.scene.add(unitViews.group);
// Tas de ressources au sol (vues, selection, survol, ramassage) : retires le 2026-11-23 (G69 puis G70).
/** Items au sol (butin, World.itemDrops). */
const itemDropViews = new ItemDropViews();
renderer.scene.add(itemDropViews.group);
/** Points de ralliement des producteurs : marqueur, ligne si selectionne. */
const rallyMarkers = new RallyMarkers();
renderer.scene.add(rallyMarkers.group);
/** Objets destructibles (barils) : modele, tremblement, eclats. */
const destructibleViews = new DestructibleViews(() => environmentAssets);
renderer.scene.add(destructibleViews.group);
/** Camps neutres : feux (flammes, lumiere) et coffres. */
const campViews = new CampViews();
renderer.scene.add(campViews.group);
/** Sources chaudes du camp du joueur (render/warmLights.ts) : porte de l'Hotel de ville et porte de
 *  palissade, posees au lancement d'une run (rendu seulement). */
const warmLights = new WarmLights();
renderer.scene.add(warmLights.group);
/** Camps deja decouverts (brouillard) de la bataille en cours, par id. */
const discoveredCamps = new Set<number>();
/** Anneau jaune de la CIBLE D'UN ORDRE sur un batiment : bref pulse a l'acceptation d'un ordre de REPARATION.
 *  Un depot, automatique ou commande, n'allume plus aucun anneau (2026-11-23, decision d'Antoine). */
const buildingOrderRing = new OrderTargetRing();
renderer.scene.add(buildingOrderRing.mesh);
/** Incantation en cours d'un sort de Heros (cercle au sol, anneau de la cible). */
const spellCastVfxView = new SpellCastVfxView();
renderer.scene.add(spellCastVfxView.group);
renderer.scene.add(projectiles.group);
// Archers de la Tour (2026-12-04, rendu seulement : render/towerArchers.ts).
const towerArchers = new TowerArchers(renderer.scene);
renderer.scene.add(playerArrowView.group);
renderer.scene.add(telegraphView.group);
renderer.scene.add(fireballView.group);
renderer.scene.add(healVfxView.group);
renderer.scene.add(moveOrderFeedback.group);
renderer.scene.add(attackOrderFeedback.group);
renderer.scene.add(spellTargetFeedback.group);
renderer.scene.add(tauntVfxView.group);
// Impact du tir brutal de la Baliste et etoiles d'etourdissement (2026-12-01).
const ballistaImpactVfx = new BallistaImpactVfx();
renderer.scene.add(ballistaImpactVfx.group);

// Baliste du joueur : a la position definie par la carte (MapDef.ballista,
// voir resolveBallistaOrigin — sinon repli historique du coin), orientee vers
// le centre du plateau. Meme convention de cap que le reste du
// rendu (voir UnitViews.computeFacing) : l'unite locale -Z est "l'avant" de
// la baliste.
let playerArrowOrigin = resolveBallistaOrigin(currentMap);
// Essai "baliste sur tour" (2026-08-14, demande d'Antoine — voir
// render/ballista.ts, buildBallistaTowerPlatform) : la baliste est posee au
// sommet d'une tour KayKit agrandie plutot que directement au sol.
// `ballistaPlatform` (tour + baliste, ne tourne JAMAIS) est ce qui se
// positionne/s'ajoute a la scene desormais ; `ballista` (la baliste seule,
// meme groupe qu'avant) reste ce que vise/anime le reste du code
// (tickBallista/playBallistaShot/rotation de visee) — voir le commentaire de
// BallistaTowerPlatform pour pourquoi la rotation locale de la baliste reste
// valide sans changement.
loadingScreen.stage('buildings', null);
const environmentAssets = await loadEnvironmentAssets();
// Modeles des batiments gameplay charges a la demande : necessaires des le
// lancement d'une run (camp de depart), charges une fois au demarrage.
await ensureModels(Object.values(BUILDINGS).flatMap((def) => (def.buildingModel ? [def.buildingModel] : [])));
// Batiments d'atelier (`batiments=atelier`, render/buildingAtelier.ts) : modeles JSON de public/batiments, lus une fois
// avant la construction du premier batiment ; sans le parametre, rien n'est charge.
await loadAtelierModels();
// Apparence des projectiles (2026-12-01, editeur d'equipement, section « Projectiles ») : public/projectiles.json.
await loadProjectileStyles();
const { platform: ballistaPlatform, ballista, mountHeight, onMountHeightChange: onBallistaMountChange } = await buildBallistaTowerPlatform(environmentAssets);
// Correctif (2026-08-14, Antoine : "le tir de la baliste semble partir de la
// base de la tour... il faut que cela parte bien de la baliste") : le trait
// visuel du tir (render/playerArrowView.ts) partait toujours d'une hauteur
// FIXE pensee pour une baliste au sol — desormais relevee de `mountHeight`
// (le sommet de la tour, voir buildBallistaTowerPlatform) en plus de la
// hauteur de mecanisme d'origine, pour que le trait parte visuellement de
// la VRAIE position (surelevee) de la baliste.
playerArrowView.setLaunchHeight(mountHeight + DEFAULT_LAUNCH_HEIGHT);
// Baliste d'atelier a plateforme montante (2026-11-30) : le trait part de l'engin, a la hauteur de son niveau, et la
// barre de vie reste au-dessus de l'engin (1,25 au-dessus du pivot : 2,21 au N1, comme les 2,2 des donnees ; 4,91 au
// N10). Ancienne tour achetee : hauteur des donnees.
const BALLISTA_HP_BAR_ABOVE_MOUNT = 1.25;
let ballistaHpBarHeight = onBallistaMountChange ? mountHeight + BALLISTA_HP_BAR_ABOVE_MOUNT : getBuilding('ballista').hpBarHeight;
onBallistaMountChange?.((height) => {
  playerArrowView.setLaunchHeight(height + DEFAULT_LAUNCH_HEIGHT);
  ballistaHpBarHeight = height + BALLISTA_HP_BAR_ABOVE_MOUNT;
  // La fumee de degats relit la taille de la plate-forme (pilotis au N1, tour au N10), Balistes construites comprises.
  ballistaBuildingView.modelChanged();
  for (const [id, view] of buildingViewsByEntityId) if (id !== ballistaEntityId && world.getById(id)?.unitId === 'ballista') view.modelChanged();
});

/** Replace/reoriente la plateforme baliste+tour sur playerArrowOrigin —
 *  appelee au demarrage et chaque fois que currentMap change de taille (voir
 *  testScenario, returnToEditorAfterTest), puisque le coin du plateau bouge
 *  avec elle. Seule la baliste (pas la tour) s'oriente : la plateforme
 *  elle-meme ne tourne jamais. */
function repositionBallista(origin: { x: number; z: number } = playerArrowOrigin): void {
  ballistaPlatform.position.set(origin.x, surfaceY(origin.x, origin.z), origin.z);
  ballista.rotation.y = Math.atan2(origin.x, origin.z);
}

repositionBallista();
renderer.scene.add(ballistaPlatform);

/**
 * Architecture BUILDING (2026-08-16, demande d'Antoine) : Mine, Caserne et
 * Baliste sont des bâtiments GAMEPLAY (voir data/buildings.ts) — de vraies
 * Entity destructibles (World.spawnBuilding), pas seulement des obstacles
 * visuels. `ballistaObstacleDef` est PUREMENT une empreinte de collision
 * (jamais passée au rendu, contrairement au visuel de la baliste qui existe
 * déjà séparément, voir ballistaPlatform ci-dessus) : source unique
 * partagée avec buildBallistaTowerPlatform (voir config/constants.ts,
 * BALLISTA_TOWER_FOOTPRINT). La Baliste reste un SINGLETON (toujours
 * présente, jamais achetée) — inchangée par le chantier ci-dessous.
 *
 * REFONTE 2026-08-17 (demande explicite d'Antoine — "je ne veux plus que des
 * bâtiments soient posés automatiquement par des talents, je veux en faire
 * une vraie catégorie d'achat") : la Mine perd sa position FIXE et son
 * talent — comme la nouvelle Caserne, elle est désormais achetée puis posée
 * MANUELLEMENT par le joueur dans sa zone de placement (voir
 * run/runState.ts, RunState.buildings/OwnedBuilding). Contrairement à
 * l'ancien mesh UNIQUE de la Mine (réutilisé d'une bataille à l'autre), le
 * NOMBRE de bâtiments possédés varie au fil d'une run : `ownedBuildingViews`
 * est entièrement RECONSTRUIT (jamais patché) au lancement d'une run et au
 * retour au menu — leur nombre reste toujours petit (quelques unités), une
 * reconstruction complète reste largement assez rapide ; en jeu, un
 * chantier pose ajoute sa vue a la volee (spawnOwnedBuildingRealtime).
 */
// `let` : recalculee par rebuildGameBoardVisuals/applyRunBallistaPosition au
// lancement d'une run — valeur de repli ici (avant meme qu'une run existe)
// sans consequence, voir computeBallistaObstacle.
let ballistaObstacleDef: ObstacleDef = computeBallistaObstacle(playerArrowOrigin);
// Groupe dedie aux debris de destruction (voir render/buildingView.ts) —
// meme convention que les autres vues VFX du jeu (fireballView.group, etc.).
const buildingVfxGroup = new THREE.Group();
renderer.scene.add(buildingVfxGroup);
const ballistaBuildingView = new BuildingView(ballistaPlatform, buildingVfxGroup);
let ballistaEntityId: number | null = null;

interface OwnedBuildingView {
  mesh: THREE.Object3D;
  view: BuildingView;
}
/** Un mesh + BuildingView par entree de `currentRun.buildings`, MEME ORDRE
 *  (index i <-> index i) — voir refreshOwnedBuildingViews ; en jeu, chaque
 *  vue est reliee a une Entity reelle (voir buildingViewsByEntityId plus
 *  bas). */
const ownedBuildingViews: OwnedBuildingView[] = [];

function clearOwnedBuildingViews(): void {
  for (const b of [...ownedBuildingViews, ...destroyedOwnedBuildingViews]) {
    renderer.scene.remove(b.mesh);
    b.view.dispose();
  }
  ownedBuildingViews.length = 0;
  destroyedOwnedBuildingViews.length = 0;
}

/** ObstacleDef d'UN bâtiment possédé — position CONTINUE (x/z, voir
 *  config/constants.ts, ObstacleDef, chantier "placement libre") derivee de
 *  OwnedBuilding.x/z, jamais cornerX/cornerZ (le joueur choisit une position
 *  quelconque dans sa zone, pas necessairement alignee sur un coin de bloc
 *  pair). Empreinte continue (2026-11-06, G48) : rectangle oriente reel pour la
 *  collision, la ligne de vue et la grille de navigation. */
function ownedBuildingObstacle(owned: OwnedBuilding): ObstacleDef {
  const rotationY = owned.rotationY ?? 0;
  const base = gameplayBuildingObstacle(owned.buildingId, owned.x, owned.z, rotationY, owned.modelVariant);
  return courtBuildingObstacle(base, owned.buildingId, owned.x, owned.z, rotationY) ?? { ...base, footprint: buildingContinuousFootprint(owned.buildingId, owned.x, owned.z, rotationY) };
}

/** BATIMENT A COUR (2026-11-28, G85, batiments d'atelier : forum de l'Hotel de ville) : obstacle du batiment
 *  `buildingId` pose en (x, z), tourne de `rotationY`, d'apres le plan au sol de la carte (MapDef.startingBase.plans,
 *  config/buildingPlans.ts) : l'EMPRISE DU MODELE devient l'emprise reelle (pose, selection, portee, depot au clic) et
 *  sa cour (ObstacleDef.court) porte les murs de collision, le point de depot, l'apparition et la sortie des recrues,
 *  en monde. null sans plan pour ce batiment (emprise de data/buildings.ts, comme avant). */
function courtBuildingObstacle(base: ObstacleDef, buildingId: string, x: number, z: number, rotationY: number): ObstacleDef | null {
  const plan = currentMap.startingBase?.plans?.[buildingId];
  if (!plan) return null;
  const at = { x, z, rotationY };
  const navigationPadding = BUILDING_NAVIGATION_PADDING;
  const parts: ObstacleDef[] = plan.murs.map((r) => {
    const box = planRectBox(at, r);
    return { kind: 'building', tilesX: r.largeur, tilesZ: r.profondeur, x: box.x, z: box.z, rotationY, footprint: { ...box, navigationPadding } };
  });
  return {
    ...base,
    tilesX: plan.largeur,
    tilesZ: plan.profondeur,
    footprint: { ...planFootprintBox(at, plan), navigationPadding },
    court: { parts, depot: planToWorld(at, plan.depot.x, plan.depot.z), spawn: planToWorld(at, plan.recrues.x, plan.recrues.z), exit: planExitPoint(at, plan) },
  };
}

/** Batiment a cour : son rayon de jeu (portee des attaques, sim) suit son emprise reelle, la moitie de son plus grand
 *  cote, comme l'Hotel de ville 4 x 4 de rayon 2 (data/buildings.ts). Sans cour : rien. */
function applyCourtRadius(entity: Entity): void {
  const f = entity.footprintObstacle;
  if (f?.court && f.footprint) entity.stats.radius = Math.max(f.footprint.halfW, f.footprint.halfD);
}

// --- Vignettes du HUD (render/hudThumbnails.ts, HUD V1) ----------------------
// Image fixe du VRAI modele, construite par les fabriques du jeu, une fois par cle (cache de la session) ; null
// tant qu'elle n'est pas prete : l'interface la relit a son prochain rafraichissement.

// CATALOGUE (2026-11-23) : chaque vignette est decrite par une spec (cle = type et variante visuelle, fabrique) ;
// la meme spec sert a la preparation au lancement (hudThumbnailCatalog) et a l'affichage (cache seulement).
const thumbnailRead = (spec: ThumbnailSpec | null): string | null => (spec ? hudThumbnail(spec.key, spec.factory, spec.options) : null);

/** Batiment gameplay (modele du jeu, variante `modelVariant` : Maison A ou B) ; Baliste : sa tour ; palissade et
 *  porte : une piece de 3 cases. */
function buildingThumbnailSpec(buildingId: string, modelVariant?: number): ThumbnailSpec | null {
  if (buildingId === 'ballista') {
    // Rangs N1 a N10 (2026-11-30) : une vignette par rang montre (la plate-forme clonee montre le niveau en scene).
    const rank = thumbnailRankLevel('ballista');
    return { key: `b:ballista${rank !== null && rank > 1 ? `@${rank}` : ''}`, factory: () => cloneBallistaForThumbnail(ballistaPlatform) };
  }
  const wallType = Object.values(WALL_TYPES).find((t) => t.segmentBuildingId === buildingId || t.gateBuildingId === buildingId);
  if (wallType) {
    const gate = wallType.gateBuildingId === buildingId;
    // Une vignette par rang (2026-12-01) : la piece construite montre le niveau de son type au moment de la vignette.
    const rank = thumbnailRankLevel(buildingId);
    return { key: `w:${buildingId}${rank !== null && rank > 1 ? `@${rank}` : ''}`, factory: () => buildWallPieceView({ ax: -1.5, az: 0, bx: 1.5, bz: 0 }, gate) };
  }
  if (!BUILDINGS[buildingId]?.buildingModel) return null;
  const variant = BUILDINGS[buildingId]!.modelVariants && modelVariant !== undefined ? modelVariant : undefined;
  // Rang visuel (G85) : une vignette par niveau montre, pour le menu Construire et la fiche apres l'amelioration.
  const rank = thumbnailRankLevel(buildingId);
  return { key: `b:${buildingId}${variant !== undefined ? `:${variant}` : ''}${rank !== null && rank > 1 ? `@${rank}` : ''}`, factory: () => buildObstacleMesh(gameplayBuildingObstacle(buildingId, 0, 0, 0, variant), environmentAssets) };
}

function buildingThumbnail(buildingId: string, modelVariant?: number): string | null {
  return thumbnailRead(buildingThumbnailSpec(buildingId, modelVariant));
}

/** Choix du menu Construire : batiment, ou piece de mur (identifiants prefixes, wallChoices). */
function buildChoiceThumbnail(choiceId: string): string | null {
  const wallId = choiceId.startsWith(WALL_GATE_CHOICE_PREFIX) ? WALL_TYPES[choiceId.slice(WALL_GATE_CHOICE_PREFIX.length)]?.gateBuildingId
    : choiceId.startsWith(WALL_CHOICE_PREFIX) ? WALL_TYPES[choiceId.slice(WALL_CHOICE_PREFIX.length)]?.segmentBuildingId
    : choiceId;
  return wallId ? buildingThumbnail(wallId) : null;
}

/** Unite (modele du camp : bleu pour le joueur), en pied, de trois quarts face. Deux unites du meme type et du
 *  meme camp partagent leur image. */
function unitThumbnailSpec(unitId: string, team: Team): ThumbnailSpec | null {
  if (!UNITS[unitId]) return null;
  return { key: `u:${unitId}:${team}`, factory: () => buildUnit(unitId, team), options: { view: [0.5, 0.42, -1], margin: 0.92, ownMaterials: true } };
}

function unitThumbnail(unitId: string, team: Team): string | null {
  return thumbnailRead(unitThumbnailSpec(unitId, team));
}

/** Source de ressource : le decor de la carte lui-meme (meme modele, meme variante), recentre. Une image par
 *  apparence (ressource, modele, emprise), quelle que soit la source. */
function resourceThumbnailSpec(def: ObstacleDef): ThumbnailSpec | null {
  const resource = resourceOfObstacle(def);
  if (!resource) return null;
  const key = `r:${resource}:${def.kind}:${def.treeModel ?? def.propModel ?? def.buildingModel ?? ''}:${def.tilesX}x${def.tilesZ}${def.ore ? `:${def.ore}` : ''}${def.deposit ? `:${def.deposit}` : ''}`;
  return { key, factory: () => buildObstacleMesh({ ...def, x: 0, z: 0, rotationY: def.rotationY ?? 0.6 }, environmentAssets) };
}

function resourceNodeThumbnail(node: ResourceNode): string | null {
  const def = currentMap.obstacles[node.id];
  if (!def || resourceOfObstacle(def) !== node.resource) return null;
  return thumbnailRead(resourceThumbnailSpec(def));
}

/**
 * CATALOGUE des vignettes du HUD pour la carte `map` (2026-11-23), prepare au lancement d'une partie : batiments
 * (chaque variante visuelle), Baliste, pieces de mur, unites que le joueur peut avoir (depart, recrutement : tous
 * les batiments, y compris ceux construits plus tard) et unites adverses possibles (toutes les unites du jeu, camp
 * adverse), apparences des sources de la carte (une par modele et emprise). Depend des donnees et des apparences de
 * la carte, jamais du nombre d'entites presentes.
 */
function hudThumbnailCatalog(map: MapDef): ThumbnailSpec[] {
  const specs: (ThumbnailSpec | null)[] = [buildingThumbnailSpec('ballista')];
  for (const def of Object.values(BUILDINGS)) {
    if (def.modelVariants) def.modelVariants.forEach((_, i) => specs.push(buildingThumbnailSpec(def.id, i)));
    else specs.push(buildingThumbnailSpec(def.id));
  }
  for (const type of Object.values(WALL_TYPES)) specs.push(buildingThumbnailSpec(type.segmentBuildingId), buildingThumbnailSpec(type.gateBuildingId));
  const playerUnits = new Set<string>(['villageois', 'hero']);
  for (const def of Object.values(BUILDINGS)) for (const id of def.recruitmentUnlock?.unitIds ?? []) playerUnits.add(id);
  for (const id of playerUnits) specs.push(unitThumbnailSpec(id, 'player'));
  for (const id of Object.keys(UNITS)) specs.push(unitThumbnailSpec(id, 'enemy'));
  for (const def of map.obstacles) specs.push(resourceThumbnailSpec(def));
  const byKey = new Map<string, ThumbnailSpec>();
  for (const s of specs) if (s && !byKey.has(s.key)) byKey.set(s.key, s);
  return [...byKey.values()];
}

/** Illustrations de la fiche : vignette de l'objet selectionne, des unites d'un groupe et des unites recrutables. */
function withIllustrations(info: EntityInfoViewModel | null): EntityInfoViewModel | null {
  if (!info) return null;
  if (info.kind === 'unit') info.illustration = unitThumbnail(info.unitId, info.team);
  else if (info.kind === 'building') {
    // Variante visuelle du batiment inspecte (Maison A ou B) : celle de son modele.
    const inspected = battleInspectedEntityId !== null ? world.getById(battleInspectedEntityId) : undefined;
    const model = inspected?.footprintObstacle?.buildingModel;
    const variants = BUILDINGS[info.buildingId]?.modelVariants;
    const variant = model && variants ? variants.indexOf(model) : -1;
    info.illustration = buildingThumbnail(info.buildingId, variant >= 0 ? variant : undefined);
  }
  else if (info.kind === 'ballista') info.illustration = buildingThumbnail('ballista');
  else if (info.kind === 'group') info.compositionIcons = info.compositionUnitIds.map((id) => unitThumbnail(id, info.team));
  else if (info.kind === 'resource') {
    const node = selectedResourceNodeId !== null ? world.resourceNodes.get(selectedResourceNodeId) : undefined;
    info.illustration = node ? resourceNodeThumbnail(node) : null;
  }
  for (const action of info.actions ?? []) if (action.id === 'produceUnit' && action.payload) action.icon = unitThumbnail(action.payload, 'player');
  return info;
}

/** Emprise de collision et modele d'un batiment GAMEPLAY centre en (x, z) :
 *  la meme pour un batiment possede, un batiment de scenario de l'editeur
 *  et son instance dans « Tester le scénario ». */
function gameplayBuildingObstacle(buildingId: string, x: number, z: number, rotationY = 0, modelVariant?: number): ObstacleDef {
  const def = getBuilding(buildingId);
  const { tilesX, tilesZ } = buildingFootprintTiles(buildingId);
  // Entree du modele d'atelier de ce type (G85, 2026-11-29 : Caserne) : seuil et sortie en monde, avec la rotation du
  // batiment ; les unites produites sortent devant (sim/systems/buildingProduction.ts).
  const entree = atelierModelOf(buildingId)?.ancres.entree;
  const at = entree ? planToWorld({ x, z, rotationY }, entree.x, entree.z) : null;
  const exitAngle = rotationY + ((entree?.angle ?? 0) * Math.PI) / 180;
  return {
    kind: 'building',
    // Type du batiment (G85, 2026-11-28) : un modele d'atelier valide de ce type remplace le modele achete
    // (render/buildings.ts) — camp de depart, menu Construire, fantome de pose, vignettes, apercus.
    buildingId,
    // Variante visuelle (Maison A/B, 2026-11-03) : meme batiment de jeu.
    buildingModel: (modelVariant !== undefined ? def.modelVariants?.[modelVariant] : undefined) ?? def.buildingModel,
    tilesX,
    tilesZ,
    x,
    z,
    rotationY,
    scale: def.modelScale,
    ...(def.blocksShots === false ? { blocksShots: false } : {}),
    ...(at ? { entrance: { x: at.x, z: at.z, dirX: Math.sin(exitAngle), dirZ: Math.cos(exitAngle) } } : {}),
  };
}

/** Toutes les empreintes de collision actives pour la run en cours — TOUS
 *  les bâtiments possédés (voir currentRun.buildings) PLUS la plateforme
 *  Baliste (toujours presente). Utilisee par isValidPlacementTile (pose d'un
 *  batiment ou d'un mur, jamais dans un batiment existant). Jamais utilisee
 *  par setupTestBattle/testScenario (carte d'editeur, sans lien avec la
 *  progression d'une run reelle). */
function activeBuildingObstacles(): ObstacleDef[] {
  return [...currentRun.buildings.map(ownedBuildingObstacle), ballistaObstacleDef];
}

/** Reconstruit un mesh + BuildingView par bâtiment REELLEMENT possédé (voir
 *  currentRun.buildings) — au lancement d'une run (camp de depart) et au
 *  retour au menu principal ; en jeu, un chantier pose ajoute sa propre vue
 *  (spawnOwnedBuildingRealtime). */
function refreshOwnedBuildingViews(): void {
  syncAtelierRankLevels();
  clearOwnedBuildingViews();
  currentRun.buildings.forEach((owned, i) => {
    const mesh = buildObstacleMesh(ownedBuildingObstacle(owned), environmentAssets);
    // Index dans currentRun.buildings, pour relier la vue a son entree.
    mesh.userData['ownedBuildingIndex'] = i;
    renderer.scene.add(mesh);
    if (owned.buildingId === 'ballista') attachOwnedBallistaEngine(mesh);
    const view = new BuildingView(mesh, buildingVfxGroup);
    view.setConstruction(owned.constructionProgress ?? null);
    ownedBuildingViews.push({ mesh, view });
  });
}
/** Engin d'une Baliste CONSTRUITE (2026-12-01) : pose des qu'il est pret (render/ballista.ts, attachBallistaEngine),
 *  garde dans les donnees de sa racine (ballistaEngineOf). */
function attachOwnedBallistaEngine(mesh: THREE.Object3D): void {
  void attachBallistaEngine(mesh).then((engine) => {
    if (engine) mesh.userData['ballistaEngine'] = engine;
  });
}

/** Engin (groupe a orienter et animer) de la Baliste `entityId` et cap de sa racine : Baliste de depart (plateforme
 *  qui ne tourne jamais) ou Baliste construite (engin pose sur sa racine, tournee comme le batiment). null : engin
 *  pas encore pret, ou pas une Baliste. */
function ballistaEngineOf(entityId: number): { engine: THREE.Group; parentYaw: number } | null {
  if (entityId === ballistaEntityId) return { engine: ballista, parentYaw: 0 };
  const index = ownedBuildingIndexByEntityId.get(entityId);
  const mesh = index !== undefined ? ownedBuildingViews[index]?.mesh : undefined;
  const engine = mesh?.userData['ballistaEngine'] as THREE.Group | undefined;
  return engine && mesh ? { engine, parentYaw: mesh.rotation.y } : null;
}

/** PV max d'un batiment possede : une Baliste construite (2026-12-01) a ceux du rang de la Baliste, commun a toutes ;
 *  les autres, ceux de leur niveau. */
function ownedBuildingMaxHp(buildingId: string, level: number): number {
  return buildingId === 'ballista' ? effectiveBallistaMaxHp(currentRun.upgrades) : effectiveBuildingMaxHp(buildingId, level);
}

/** RANG VISUEL (G85, 2026-11-29, Camp d'archerie) : les types dont le modele d'atelier suit le rang
 *  (data/buildings.ts modelLevelFollowsRank, portee 'run') montrent leur niveau affiche de la run en cours (N1, puis N2
 *  apres l'amelioration) sur tous leurs exemplaires, ceux construits ensuite compris (render/buildingAtelier.ts). A
 *  appeler a chaque nouvelle run (refreshOwnedBuildingViews) et a la fin d'une amelioration (handleProductionUpgrades). */
function syncAtelierRankLevels(): void {
  for (const def of Object.values(BUILDINGS)) {
    if (def.modelLevelFollowsRank) setAtelierRankLevel(def.id, atelierRankHolds.get(def.id) ?? displayedUpgradeLevel(typeRankLevel(currentRun.upgrades, def.id)));
  }
}

/** Rang VISUEL retenu par type (2026-12-05, nova de montee de niveau) : le modele garde ce niveau jusqu'a ce que la
 *  nova couvre le batiment (handleTownEvents) ; vide hors nova. */
const atelierRankHolds = new Map<string, number>();

/** Rang visuel de `buildingId` pour la cle de sa vignette : son niveau affiche s'il suit son rang, sinon null. */
function thumbnailRankLevel(buildingId: string): number | null {
  return BUILDINGS[buildingId]?.modelLevelFollowsRank ? displayedUpgradeLevel(typeRankLevel(currentRun.upgrades, buildingId)) : null;
}

// PAS d'appel eager ici : `currentRun` n'est declare que plus bas dans ce
// fichier (TDZ — provoquait "Cannot access 'currentRun' before
// initialization" au chargement de la page, trouve en testant en direct).
// `refreshOwnedBuildingViews()` est deja appelee explicitement partout ou
// c'est necessaire (startSurvivalWorld, returnToEditorAfterTest, quitToMenu)
// — currentRun.buildings est de toute facon toujours vide au tout premier
// chargement (createNewRun()).

/**
 * Reconstruit le plateau visuel REEL (sol/grille/zones/obstacles) et
 * repositionne la Baliste, a partir de `currentMap` ACTUELLE — appelee par
 * resetGameBoardToSurvivalMap quand une nouvelle run change de carte (carte
 * procedurale, nouvelle graine). N'appelle JAMAIS world.setMap()/
 * refreshOwnedBuildingViews() elle-meme — l'appelant sait ce qui est
 * necessaire en plus.
 */
async function rebuildGameBoardVisuals(onProgress?: BoardOptions['onProgress']): Promise<void> {
  // Position de la Baliste de la run (currentRun.ballistaPosition, fixee au
  // demarrage depuis la carte, voir startNewRun) ; hors run, celle de la
  // carte.
  playerArrowOrigin = currentRun.ballistaPosition ?? resolveBallistaOrigin(currentMap);
  ballistaObstacleDef = computeBallistaObstacle(playerArrowOrigin);
  repositionBallista();

  // Grille masquee en jeu ; les zones de territoire restent affichees.
  renderer.scene.remove(board.group);
  board.tufts?.dispose();
  board.contact.dispose();
  board.water.dispose();
  board.pathMask?.dispose();
  contactSignature = '';
  board = await createBoard(currentMap, undefined, onProgress ? { onProgress } : {});
  board.gridLines.visible = false;
  renderer.scene.add(board.group);
}

/**
 * Remet le plateau REEL a la carte de depart de la run (survivalBaseMap) :
 * `currentMap` est un module partage entre runs ; apres une run sur une
 * carte procedurale, la suivante en genere une nouvelle (voir startNewRun),
 * et le plateau visuel, la Baliste et la simulation doivent la suivre.
 */
async function resetGameBoardToSurvivalMap(onProgress?: BoardOptions['onProgress']): Promise<void> {
  currentMap = survivalBaseMap;
  await rebuildGameBoardVisuals(onProgress);
  world.setMap(currentMap);
}

/** Id d'Entity gameplay -> BuildingView, pour LA BATAILLE en cours — regroupe
 *  Mine/Caserne (voir ownedBuildingViews) ET la Baliste (singleton) dans un
 *  SEUL point de dispatch generique (2026-08-17) : remplace les anciens
 *  `if (target.id === mineEntityId) ... else if (target.id === ballistaEntityId) ...`
 *  codes en dur, desormais inadaptes puisque le nombre de bâtiments varie.
 *  Vide hors jeu (aucune Entity n'existe). */
const buildingViewsByEntityId = new Map<number, BuildingView>();

/** Flash blanc de degats pour n'importe quelle entite touchee : batiment
 *  gameplay (BuildingView) ou unite (UnitViews, qui ne connait pas les
 *  batiments). Point d'entree unique pour toutes les sources de degats. */
function playHitFlash(entityId: number): void {
  const buildingView = buildingViewsByEntityId.get(entityId);
  if (buildingView) buildingView.playHit();
  else if (world.getById(entityId)?.destructible) destructibleViews.hit(entityId);
  else unitViews.playHit(entityId);
}

/** Vrai des que la run est perdue (Baliste detruite) ou que le test de
 *  l'editeur est termine : la simulation est figee, la fin se joue. */
let battleOver = false;

/** Fleche visuelle en attente de depart, retardee pour se caler sur le clip
 *  d'attaque riggé de l'Archer ("tir a l'arc", voir render/archerRig.ts) —
 *  2026-08-11, demande explicite d'Antoine : "fais en sorte que son
 *  projectile se calibre bien sur l'animation". Les degats sont DEJA
 *  resolus au tick de simulation ou l'evenement de combat est survenu
 *  (combatSystem, instantane) — ce delai est purement cosmetique, en temps
 *  REEL, et ne retarde jamais l'application des degats, seulement
 *  l'apparition visuelle de la fleche. */
interface PendingArrowSpawn {
  elapsed: number;
  delay: number;
  /** Id de l'archer, pour retrouver la position REELLE de sa main au moment
   *  du depart (voir UnitViews.getBoneWorldPosition, 2026-08-11 — corrige
   *  "le projectile ne part pas de l'archer, il part un metre devant") —
   *  x/z ci-dessous ne servent plus que de repli si l'os/l'entite a disparu
   *  d'ici la (mort, fin de bataille). */
  attackerId: number;
  x: number;
  z: number;
  /** Id de la CIBLE a suivre jusqu'au depart reel de la fleche (2026-08-13,
   *  correctif "les archers ratent presque toujours leur cible") — `null`
   *  pour un tir BLOQUE (le point vise est un point d'impact fixe sur un
   *  obstacle, voir plus bas, jamais une entite a suivre). Voir
   *  targetX/targetZ pour le pourquoi de ce champ. */
  targetId: number | null;
  /** Position de la cible CAPTUREE au moment de la resolution du combat
   *  (instantanee) — sert de secours si `targetId` est null (tir bloque) ou
   *  si l'entite a disparu d'ici la ; sinon REMPLACEE par la position REELLE
   *  et ACTUELLE de la cible au moment ou la fleche part vraiment (voir
   *  plus bas) : le delai cosmetique avant depart (ARCHER_ATTACK_RELEASE_FRACTION,
   *  jusqu'a ~1.2s) laissait largement le temps a la cible de deriver (force
   *  de separation entre corps) voire de mourir et disparaitre — viser une
   *  position vieille d'une seconde+ faisait rater visuellement la plupart
   *  des tirs pourtant bien resolus en combat. */
  targetX: number;
  targetZ: number;
  team: Team;
}
const pendingArrowSpawns: PendingArrowSpawn[] = [];

/** Progression PERMANENTE (chantier sauvegarde, 2026-08-09) — chargee une
 *  seule fois au demarrage, contrairement a currentRun qui se recree a
 *  chaque nouvelle run. Voir run/metaProgress.ts. */
const metaProgress = loadMetaProgress();

/** Moteur audio (2026-08-12, DESACTIVE le 2026-08-13 — voir CLAUDE.md,
 *  demande d'Antoine : "retire tout les sons pour l'instant... on verra plus
 *  tard"). `audio` reste construit (l'ecran Parametres, onglet Son, garde
 *  ses handlers onSetMasterVolume etc. qui ecrivent dans `AudioSettings` et
 *  sauvegardent — inoffensif) mais AUCUN AudioContext n'est jamais cree :
 *  `unlock()` n'est plus appele nulle part, donc `AudioManager.play()`
 *  reste un no-op garanti (`if (!this.ctx) return;`) quel que soit
 *  l'appelant. Rien n'a ete supprime (catalogue de sons, moteur, ecran
 *  Parametres) — juste debranche, pour pouvoir reprendre facilement plus
 *  tard sans repartir de zero. */
const audio = initAudio();

/** Patch de stats a appliquer a une unite ENNEMIE fraichement spawnee —
 *  buff de difficulte PAR VAGUE (2026-08-13, demande d'Antoine : "les
 *  unités ennemies doivent être améliorées, même buff que boutique
 *  améliorations, une fois toutes les 3 vagues") — MEMES formules que la
 *  boutique d'amelioration du joueur, mais jamais lues depuis metaProgress
 *  (voir run/enemyWaveEffects.ts, computeEnemyUnitUpgradeEffects). Vagues
 *  1 a 3 : statOverrides vide (undefined), comportement STRICTEMENT
 *  inchange. Uniquement branchee sur les vagues d'une run REELLE
 *  (spawnEnemyReinforcements, currentRun.waveNumber) — jamais sur
 *  setupTestBattle ("Tester le scenario" de l'editeur, qui lit
 *  currentMap.enemyUnits sans lien avec une progression de run reelle). */
function enemyStatOverrides(unitId: string, waveNumber: number): Partial<UnitStats> | undefined {
  const overrides = computeEnemyUnitUpgradeEffects(unitId, waveNumber).statOverrides;
  return Object.keys(overrides).length > 0 ? overrides : undefined;
}

function enemyAbilityDamageBonus(unitId: string, waveNumber: number): number {
  return computeEnemyUnitUpgradeEffects(unitId, waveNumber).abilityDamageBonus;
}

/** Niveau d'unite (Entity.level, data/unitLevels.ts) d'un ennemi de vague :
 *  son niveau de renfort de vague (memes spawns que enemyStatOverrides),
 *  1 pour un type sans renfort. Presentation seulement : les stats viennent
 *  de enemyStatOverrides, inchangees. */
function rememberEnemyUnitLevel(entity: Entity, waveNumber: number, role: string = entity.unitId): void {
  entity.level = unitLevelFromUpgradeLevel(enemyUnitUpgradeLevel(role, waveNumber) ?? 0);
}

/** Unite du joueur : niveau d'unite 1, ou `explicit` (carte). Donnee de
 *  presentation sans effet (data/unitLevels.ts) : depuis le 2026-11-05 la
 *  progression (technologies, niveaux de producteurs) est globale a la run
 *  et retroactive, aucune unite ne porte plus de niveau propre. Jamais pour
 *  le Heros (niveau de sa progression). */
function rememberPlayerUnitLevel(entity: Entity, explicit?: number): void {
  if (entity.hero) return;
  entity.level = resolveUnitLevel(explicit);
}

/** Arguments de World.spawn pour une unite du joueur aux stats effectives
 *  de la run (run/playerUnitStats.ts). */
function playerUnitSpawnArgs(unitId: string): [Partial<UnitStats> | undefined, number, number] {
  const s = computePlayerUnitStats(unitId, playerProgression());
  return [s.statOverrides, s.abilityDamageBonus, s.tauntShieldBonus];
}

// --- Economie / progression de run ------------------------------------------
//
// L'or, le stock, les batiments et la progression du Heros vivent le temps
// d'une run (temps reel continu). Une nouvelle run (reset complet) ne
// demarre qu'au clic sur "Mode survie" depuis le menu principal (voir
// startNewRun).
let currentRun = createFreshRun();

/** Nouvelle run : aucune amelioration (elles s'achetent en Or a la Forge
 *  pendant la run) ; aucun niveau n'est conserve d'une run a l'autre. Aucun
 *  Heros depuis le 2026-11-21 (G63) : ils se recrutent a l'Auberge. */
function createFreshRun(): RunState {
  const upgrades: RunUpgradeLevels = {};
  return createNewRun(computeStartingGoldBonus(metaProgress), upgrades);
}

/** Camp de depart (2026-11-04, config/startingBase.ts) : ses batiments
 *  deviennent des batiments POSSEDES, termines, a pleins PV et gratuits
 *  (aucun cout deduit), dans l'ordre du preset (Maisons A puis B : le
 *  compteur de pose suit, la Maison construite ensuite est A) ; ses unites
 *  (Villageois) rejoignent l'armee de depart, a pleins PV. Le stock de
 *  depart n'est pas touche. L'enceinte vient de la carte (murs derives,
 *  survivalMapFor). */
function applyStartingBaseToRun(): void {
  const layout = startingBaseLayoutOf(survivalBaseMap);
  if (!layout) return;
  for (const b of layout.buildings) {
    currentRun.buildings.push({ buildingId: b.buildingId, x: b.x, z: b.z, hp: effectiveBuildingMaxHp(b.buildingId, 0), rotationY: b.rotationY, ...(b.modelVariant !== undefined ? { modelVariant: b.modelVariant } : {}) });
    if (getBuilding(b.buildingId).modelVariants) currentRun.placedBuildingCounts[b.buildingId] = (currentRun.placedBuildingCounts[b.buildingId] ?? 0) + 1;
  }
  for (const u of layout.units) currentRun.army.push({ unitId: u.unitId, hp: playerUnitMaxHp(u.unitId, playerProgression()) });
}

/** SOURCE UNIQUE de la progression du joueur pour les statistiques
 *  effectives : talents permanents (metaProgress) et niveaux d'amelioration
 *  de la run (currentRun.upgrades). "Tester le scenario", qui n'est pas une
 *  run, se joue sans amelioration. Toujours relue : currentRun change a
 *  chaque nouvelle run. */
function playerProgression(): PlayerProgression {
  return { talents: metaProgress, upgrades: inTestMode ? {} : currentRun.upgrades };
}

/** Partie de "Tester le scenario" : partie immediate avec les unites de la
 *  carte et une VRAIE Baliste (batiment de simulation : PV, collision,
 *  condition de defaite), exactement comme en vraie run. `playerArrowOrigin`
 *  et `ballistaObstacleDef` doivent avoir ete calcules par l'appelant (voir
 *  testScenario), apres world.setMap. */
function setupTestBattle(): void {
  resetBattleControls();
  world.clear();
  forgetBattleBuildings();
  pendingArrowSpawns.length = 0;
  unitViews.clear();
  combatOverlay.clear();
  projectiles.clear();
  towerArchers.clear();
  playerArrowView.clear();
  telegraphView.clear();
  fireballView.clear();
  healVfxView.clear();
  moveOrderFeedback.clear();
  tauntVfxView.clear();
  battleOver = false;

  // Heros places dans le scenario (MapDef.playerUnits) : conserves (2026-11-21, G63), au niveau de la ville
  // (niveau 1 au debut du test, World.recruitHero).
  for (const pos of currentMap.playerUnits) {
    const spawned = pos.unitId === HERO_UNIT_ID ? world.recruitHero('player', pos.x, pos.z) : world.spawn(pos.unitId, 'player', pos.x, pos.z, undefined, ...playerUnitSpawnArgs(pos.unitId));
    rememberPlayerUnitLevel(spawned, pos.level);
  }
  // Survie Hero RTS (2026-11-03) : le Heros apparait a cote du Depart
  // Survie, sauf si la carte le place deja comme unite de scenario. Camp
  // de depart (2026-11-04) : ses unites (Villageois) a leurs places.
  // 2026-11-21 (G63) : la vraie Survie commence SANS Heros ; « Tester le
  // scenario » garde ce Heros d'essai, sans changement (decision a prendre par
  // Antoine), au niveau de la ville du test.
  const startingBase = startingBaseLayoutOf(currentMap);
  if (usesHeroRtsRules(currentMap) && currentMap.ballista && !currentMap.playerUnits.some((u) => u.unitId === HERO_UNIT_ID)) {
    const at = computeArmyFormation([HERO_UNIT_ID], currentMap)[0];
    if (at) world.recruitHero('player', at.x, at.z);
  }
  for (const u of startingBase?.units ?? []) rememberPlayerUnitLevel(world.spawn(u.unitId, 'player', u.x, u.z, undefined, ...playerUnitSpawnArgs(u.unitId)));
  // Niveau explicite de la carte (MapUnitPlacement.level), sinon 1.
  for (const pos of currentMap.enemyUnits) world.spawn(pos.unitId, 'enemy', pos.x, pos.z).level = resolveUnitLevel(pos.level);
  // Batiments gameplay du scenario (editeur, MapDef.buildings) : de VRAIES
  // entites au niveau 1 (PV, collision, fonction), apres les unites comme
  // les batiments possedes en vraie bataille.
  clearScenarioBuildingMeshes();
  // Camp de depart (2026-11-04) : memes batiments que la vraie run, termines,
  // en batiments de scenario (Maison B comprise).
  const startingBuildings: (MapBuildingPlacement & { modelVariant?: number; faceCamera?: boolean })[] = (startingBase?.buildings ?? []).map((b) => ({ buildingId: b.buildingId, team: 'player', x: b.x, z: b.z, rotationY: b.rotationY, modelVariant: b.modelVariant, ...(b.faceCamera ? { faceCamera: true } : {}) }));
  for (const placed of [...startingBuildings, ...((currentMap.buildings ?? []) as (MapBuildingPlacement & { modelVariant?: number; faceCamera?: boolean })[])]) {
    const aligned = gameplayBuildingObstacle(placed.buildingId, placed.x, placed.z, placed.rotationY ?? 0, placed.modelVariant);
    // Tourne d'un angle quelconque (Hotel de ville) : sa collision tourne avec lui, comme en run. Batiment a cour (plan
    // au sol de la carte, G85) : meme emprise et memes murs qu'en run.
    const court = placed.faceCamera ? courtBuildingObstacle(aligned, placed.buildingId, placed.x, placed.z, placed.rotationY ?? 0) : null;
    const obstacle = court ?? (placed.faceCamera ? { ...aligned, footprint: buildingContinuousFootprint(placed.buildingId, placed.x, placed.z, placed.rotationY ?? 0) } : aligned);
    const entity = world.spawnBuilding(getBuilding(placed.buildingId), placed.team, placed.x, placed.z, obstacle);
    applyCourtRadius(entity);
    const mesh = buildObstacleMesh(obstacle, environmentAssets);
    renderer.scene.add(mesh);
    scenarioBuildingMeshes.push(mesh);
    buildingViewsByEntityId.set(entity.id, new BuildingView(mesh, buildingVfxGroup));
    scenarioBuildingEntityIds.add(entity.id);
  }
  // Murs V2 du scenario (MapDef.walls), bâtis.
  spawnMapWalls();
  // Camps neutres et barils de la carte (2026-11-03) : meme creation qu'en
  // vraie partie (carte generee, dessinee ou hybride).
  for (const def of currentMap.camps ?? []) world.addCamp(campSpecOf(def));
  for (const d of currentMap.destructibles ?? []) world.addDestructible(d.kind, d.x, d.z);
  campViews.setCamps(currentMap.camps ?? []);
  // Apres les unites, comme en vraie run (voir startSurvivalWorld).
  spawnBallistaBuilding();
  // Unites du joueur en Garde des le depart (2026-11-05 : plus de pas
  // d'ouverture herite du jeu en manches).
  holdPlayerUnitsInGuard();
}

/** Unites du joueur en Garde (commande `stop`, appliquee au prochain pas) :
 *  elles restent sur place et ne reagissent qu'a un ennemi entrant dans leur
 *  aggro, ou a un ordre. Les ennemis gardent leur avance autonome
 *  (`assault`). Sans `entityIds`, toutes les unites vivantes du joueur. */
function holdPlayerUnitsInGuard(entityIds?: readonly number[]): void {
  const ids = entityIds ?? world.entities.filter((e) => e.alive && e.team === 'player' && !e.isBuilding).map((e) => e.id);
  if (ids.length > 0) world.issueCommand({ kind: 'stop', entityIds: ids });
}

// --- Formation de depart et vagues ------------------------------------------
//
// L'armee de depart vient de la run (run/runState.ts, currentRun.army :
// Heros et unites du camp de depart) ; les vagues viennent de la composition
// de run/runState.ts, placees en secteurs autour de la Baliste. Les fonctions
// de formation en rangs ne servent plus qu'aux arenes de debogage
// (`?map=arena|island`) et a la formation ennemie de ces arenes.

/** Distingue melee (rangees avant) de distance (rangees arriere), voir
 *  layoutFormation — demande d'Antoine, 2026-08-10. Base sur la portee
 *  d'attaque plutot qu'une liste d'id codee en dur : un futur chevalier
 *  (melee) tombera naturellement du bon cote tant que sa portee reste
 *  courte comme celle du fantassin, sans rien a maintenir ici.
 *  `engageRange` (2026-08-11, voir data/units.ts) prime sur `attackRange`
 *  quand present : le Mage a un `attackRange` de repli au corps a corps
 *  (0.95, comme le fantassin) mais une portee d'ENGAGEMENT de 6 (sa Boule
 *  de feu) — sans ce champ, il tomberait a tort dans les rangees avant. */
function isRangedUnit(unitId: string): boolean {
  const stats = getUnit(unitId).stats;
  return (stats.engageRange ?? stats.attackRange) > 2;
}

/**
 * Range `unitIds` en rangees successives centrees sur x=0, MELEE D'ABORD
 * (rangees les plus proches de `frontZ`) puis DISTANCE ENSUITE (rangees
 * suivantes, plus loin du front) — demande d'Antoine, 2026-08-10 : "les
 * fantassins doivent apparaitre sur les lignes avant, les archers sur les
 * lignes plutot arriere", pour les achats du joueur ET la generation
 * ennemie. `rowStep` porte le signe de la direction "reculer" (TILE pour le
 * joueur, qui recule vers +Z ; -TILE pour l'ennemi, qui recule vers -Z).
 * Position renvoyee dans le MEME ORDRE que `unitIds` (pas l'ordre de tri
 * melee/distance interne), pour rester directement zippable avec le tableau
 * d'origine par l'appelant.
 *
 * Purement une disposition de DEPART.
 */
function layoutFormation(unitIds: string[], frontZ: number, rowStep: number, perRow: number): { x: number; z: number }[] {
  const meleeIndices: number[] = [];
  const rangedIndices: number[] = [];
  unitIds.forEach((id, i) => (isRangedUnit(id) ? rangedIndices : meleeIndices).push(i));

  const positions: { x: number; z: number }[] = new Array(unitIds.length);
  let row = 0;

  for (const indices of [meleeIndices, rangedIndices]) {
    for (let i = 0; i < indices.length; ) {
      const rowCount = Math.min(perRow, indices.length - i);
      // Centres de case (demi-entiers, meme convention que handleEmptyTileClick,
      // tileX = floor(x) + 0.5) : `col - (rowCount-1)/2` tombait exactement sur
      // une ligne de grille des que rowCount etait IMPAIR (ex. un seul
      // fantassin) — (rowCount-1)/2 devient alors un entier au lieu d'un
      // demi-entier. Repartir d'une case entiere de gauche (floor(rowCount/2))
      // puis ajouter +0.5 garantit un demi-entier quelle que soit la parite.
      const leftTile = -Math.floor(rowCount / 2);
      for (let col = 0; col < rowCount; col++, i++) {
        positions[indices[i]!] = { x: leftTile + col + 0.5, z: frontZ + row * rowStep };
      }
      row++;
    }
  }

  return positions;
}

/**
 * Positions de depart pour l'armee du joueur (variable, plus un roster fixe
 * a 6 emplacements) — voir layoutFormation pour la logique melee/distance.
 */
function computeArmyFormation(unitIds: string[], map: MapDef): { x: number; z: number }[] {
  // Survie Hero RTS : en rangs au sud du centre du camp ; avec un camp de depart
  // (2026-11-04), le Heros et les unites du preset a leurs places, les autres en
  // rangs, devant l'Hotel de ville (G50).
  if (usesHeroRtsRules(map) && map.ballista) {
    const formation = layoutFormation(unitIds, map.ballista.z + 3.5, TILE, 6).map((p) => ({ x: p.x + map.ballista!.x - 0.5, z: p.z }));
    const base = startingBaseLayoutOf(map);
    if (!base) return formation;
    const slots = [...base.units];
    return unitIds.map((unitId, i) => {
      if (unitId === HERO_UNIT_ID) return { ...base.hero };
      const k = slots.findIndex((s) => s.unitId === unitId);
      if (k < 0) return formation[i]!;
      const slot = slots.splice(k, 1)[0]!;
      return { x: slot.x, z: slot.z };
    });
  }
  // Arenes de debogage : bandes historiques de PLACEMENT_ROWS rangees.
  const halfH = (map.height * TILE) / 2;
  const frontZ = halfH - PLACEMENT_ROWS * TILE + 0.5;
  const perRow = Math.max(1, map.width - 2);
  return layoutFormation(unitIds, frontZ, TILE, perRow);
}

/**
 * Composition ET positions du camp ennemi pour la vague N (demande
 * d'Antoine, 2026-08-10 : le camp rouge commence a 1 fantassin comme le
 * joueur, gagne 1 fantassin par vague jusqu'a 3, puis 1 archer par vague a
 * partir de la vague 4 — voir run/runState.ts, computeEnemyWaveComposition
 * pour les effectifs). Meme logique melee-devant/distance-derriere que
 * computeArmyFormation (layoutFormation), miroir cote z (le front ennemi est
 * le z le MOINS negatif de sa zone, donc on recule vers z plus negatif).
 * Remplace `currentMap.enemyUnits` (fixe) dans le flux de jeu REEL —
 * `setupTestBattle` (raccourci de dev/test map de l'editeur) continue lui de
 * lire `currentMap.enemyUnits` tel quel, sans lien avec la progression d'une
 * run.
 */
function computeEnemyWavePlan(waveNumber: number, map: MapDef): EnemyReinforcementPlan {
  // Mini-vagues : composition inchangee, decoupee en groupes de 5 au plus
  // (run/enemyWaveGroups.ts). Chaque groupe garde sa propre formation
  // centree au front de la zone ennemie (melee devant, distance derriere,
  // voir layoutFormation) ; la simulation decale une unite sur la case libre
  // la plus proche si sa place est prise (sim/systems/enemyReinforcements.ts).
  const groups = splitEnemyWaveComposition(computeEnemyWaveComposition(waveNumber));
  if (usesHeroRtsRules(map) && map.ballista) return ringEnemyWavePlan(waveNumber, groups, map.ballista, map);
  const halfW = (map.width * TILE) / 2;
  const halfH = (map.height * TILE) / 2;
  // Arenes de debogage : bande historique de PLACEMENT_ROWS rangees.
  const spawnDepth = PLACEMENT_ROWS;
  const enemyFrontZ = -halfH + spawnDepth * TILE - 0.5;
  const perRow = Math.max(1, map.width - 2);
  return {
    groups: groups.map((unitIds) => {
      const positions = layoutFormation(unitIds, enemyFrontZ, -TILE, perRow);
      return unitIds.map((unitId, i) => ({ unitId, x: positions[i]!.x, z: positions[i]!.z }));
    }),
    delayTicks: enemyGroupDelayTicks(groups.length),
    emptyFieldTicks: enemyEmptyFieldSpawnTicks(),
    zone: { minX: -halfW, maxX: halfW, minZ: -halfH, maxZ: -halfH + spawnDepth * TILE },
  };
}

/** Vagues de la carte procedurale (choix d'Antoine, 2026-11-01) : un secteur
 *  autour du camp, dont la direction tourne a chaque vague (angle d'or,
 *  deterministe) ; groupes en carre autour du centre du secteur, la
 *  simulation les decale sur les cases libres RELIEES au camp.
 *  2026-11-20 (demande d'Antoine) : chaque ennemi nait sur une case JAMAIS
 *  EXPLOREE (`unexploredOnly`, memoire d'exploration de la simulation,
 *  controlee case par case au tick reel de l'apparition) ; les zones
 *  candidates partent de l'ancien anneau et s'eloignent du camp
 *  (waveSpawnZones) : la premiere qui convient est gardee. Aucune : le
 *  groupe reste en attente (World.blockedReinforcementGroup). */
function ringEnemyWavePlan(waveNumber: number, groups: string[][], center: { x: number; z: number }, map: MapDef): EnemyReinforcementPlan {
  const [main, ...alternates] = waveSpawnZones(waveNumber, center, (map.width * TILE) / 2, (map.height * TILE) / 2, startingBaseGrow(map.startingBase?.preset));
  const { x: cx, z: cz } = main!;
  return {
    groups: groups.map((unitIds) => unitIds.map((unitId, i) => ({ unitId, x: cx + (i % 3) - 1, z: cz + Math.floor(i / 3) - 1 }))),
    delayTicks: enemyGroupDelayTicks(groups.length),
    emptyFieldTicks: enemyEmptyFieldSpawnTicks(),
    zone: main!.zone,
    alternateZones: alternates.map((s) => s.zone),
    unexploredOnly: true,
  };
}

/** Diagnostic (2026-11-02) : une unite de vague sans AUCUN chemin vers le
 *  camp, ou un groupe de renforts sans case reliee au camp, est signale une
 *  fois dans la console (cause structurelle a corriger, jamais masquee). */
let loggedBlockedReinforcementGroup: number | null = null;

function logPathDiagnostics(): void {
  for (const f of world.pathFailures) {
    console.warn(`[vagues] ${f.unitId} #${f.entityId} : aucun chemin vers le camp depuis (${f.x.toFixed(1)}, ${f.z.toFixed(1)}).`);
  }
  const blocked = world.blockedReinforcementGroup;
  if (blocked !== null && blocked !== loggedBlockedReinforcementGroup) {
    console.warn(`[vagues] vague ${waveInProgress()}, groupe ${blocked + 1} : aucune case jamais exploree, libre et reliee au camp dans les zones d'apparition ; le groupe reste en attente.`);
  }
  // Passage en attente (ou fin de l'attente) : l'indicateur de vague le dit aussitot.
  if (blocked !== loggedBlockedReinforcementGroup && survivalWaveActive) refreshWaveIndicator();
  loggedBlockedReinforcementGroup = blocked;
}

/** Cree les ennemis d'un groupe de renfort avec les stats de la vague en
 *  cours — meme traitement que l'ancien spawn d'un bloc de la vague.
 *  2026-11-02 : `spawn.unitId` est un ROLE de la composition, joue par le
 *  barbare de meme role (WAVE_UNIT_BY_ROLE) ; renfort de vague, niveau, or et
 *  butin restent ceux du role (equilibrage des vagues inchange). */
function spawnEnemyReinforcements(spawns: EnemyReinforcementSpawn[]): void {
  for (const spawn of spawns) {
    const role = spawn.unitId;
    const enemy = world.spawn(
      WAVE_UNIT_BY_ROLE[role] ?? role,
      'enemy',
      spawn.x,
      spawn.z,
      undefined,
      enemyStatOverrides(role, spawn.tag ?? waveInProgress()),
      enemyAbilityDamageBonus(role, spawn.tag ?? waveInProgress()),
    );
    enemy.lootTableId = ENEMY_LOOT_TABLES[role] ?? null;
    rememberEnemyUnitLevel(enemy, spawn.tag ?? waveInProgress(), role);
  }
}

/** Indicateur de vague : compte a rebours de la prochaine vague, groupes
 *  restants pendant une vague. */
function refreshWaveIndicator(): void {
  const pending = world.pendingEnemyGroups();
  // Compte a rebours de la prochaine vague, toujours en cours depuis le 2026-11-30 (file d'attente) ; groupes encore
  // a venir des vagues lancees a la suite.
  if (!inTestMode && survivalNextWaveTick !== null) {
    const seconds = Math.max(0, Math.ceil((survivalNextWaveTick - world.tick) / SIM_HZ));
    const blocked = pending > 0 && world.blockedReinforcementGroup !== null;
    const extra = pending === 0 ? '' : blocked ? ` · en attente : aucune zone inexplorée accessible (${pending} groupe${pending > 1 ? 's' : ''})` : ` · renforts : ${pending} groupe${pending > 1 ? 's' : ''}`;
    waveIndicator.update(currentRun.waveNumber, `dans ${seconds} s${extra}`);
    return;
  }
  // Groupe en attente faute de case jamais exploree (2026-11-20) : dit au joueur, la vague n'est pas finie.
  if (pending > 0 && world.blockedReinforcementGroup !== null) {
    waveIndicator.update(currentRun.waveNumber, `en attente : aucune zone inexplorée accessible (${pending} groupe${pending > 1 ? 's' : ''})`);
    return;
  }
  waveIndicator.update(currentRun.waveNumber, pending > 0 ? `Renforts : ${pending} groupe${pending > 1 ? 's' : ''}` : undefined);
}

/** Seuil (px ecran) au-dela duquel un clic gauche maintenu devient un
 *  rectangle de selection (en jeu et dans l'editeur), jamais un clic. */
const UNIT_DRAG_THRESHOLD_PX = 6;

/** Fenetre du double-clic MANUEL (en jeu et dans l'editeur) — pas de
 *  mecanisme base sur l'evenement natif 'dblclick', abandonne le 2026-08-10
 *  apres un bug remonte par Antoine (le premier clic selectionnait puis le
 *  second desselectionnait, la selection de groupe n'apparaissait jamais). */
const DOUBLE_CLICK_WINDOW_MS = 400;

/** Detection manuelle du double-clic dans l'editeur de maps (2026-08-11,
 *  demande d'Antoine : "double clic pour selectionner une unite" —
 *  comprendre "toutes celles du meme type", voir
 *  selectVisibleSameTypeEditorUnits). Etat separe de celui de la selection
 *  en jeu (lastBattleUnitClickId). */
let lastEditorUnitClickId: number | null = null;
let lastEditorUnitClickTime = 0;

/** Apercu de deplacement d'unites sur la grille (empreintes vertes/rouges et
 *  silhouettes translucides) de l'editeur : voir updateMovePreview. */
const unitMovePreview = new UnitMovePreview();
renderer.scene.add(unitMovePreview.group);

/** Reticule de vise au sol pour la fleche du joueur : suit la souris pendant
 *  la bataille, s'assombrit pendant le cooldown pour signaler qu'un tir n'est
 *  pas encore possible (voir updateAimReticle). */
/** Vrai si le point (x, z) est a portee de la Baliste `shooter` (PLAYER_ARROW_RANGE). */
function isBallistaAimInRange(shooter: { x: number; z: number }, x: number, z: number): boolean {
  return dist(shooter.x, shooter.z, x, z) <= PLAYER_ARROW_RANGE;
}

/** Teinte du reticule quand le point vise est hors de portee. */
const AIM_RETICLE_OUT_OF_RANGE_COLOR = 0xd9534f;

function createAimReticle(): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.4, 24),
    new THREE.MeshBasicMaterial({ color: COLORS.playerArrowAccent, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  ring.visible = false;
  return ring;
}

/**
 * Demarrage du monde d'une run Hero RTS (2026-11-04, remplace l'ancien
 * `onValidatePlacement` du jeu en manches) : vide le monde et les vues,
 * pose la carte, puis cree directement, dans cet ordre, l'armee de depart
 * (Heros avec sa progression, Villageois du camp de depart, aux places du
 * preset — computeArmyFormation), les batiments possedes (camp de depart :
 * Baliste exclue, voir spawnBallistaBuilding), la Baliste, les camps
 * neutres, les murs de la carte (enceinte du camp de depart comprise), les
 * barils, puis les reglages de run (tas entames, bonus d'or des talents,
 * compte a rebours de la premiere vague). Aucune phase de preparation, aucun
 * placement : la simulation tourne des le retour.
 */
function startSurvivalWorld(): void {
  resetBattleControls();
  cancelBuildingPlacement();
  board.gridLines.visible = false;

  world.clear();
  forgetBattleBuildings();
  pendingArrowSpawns.length = 0;
  unitViews.clear();
  combatOverlay.clear();
  projectiles.clear();
  towerArchers.clear();
  playerArrowView.clear();
  telegraphView.clear();
  fireballView.clear();
  healVfxView.clear();
  moveOrderFeedback.clear();
  tauntVfxView.clear();
  battleOver = false;

  // world.setMap n'injecte pas l'empreinte des batiments : World.spawnBuilding
  // s'en charge, ce qui lui permet de la retirer automatiquement des que le
  // batiment meurt (World.releaseDeadBuildingFootprints).
  world.setMap(currentMap);
  // Abords du camp explores d'avance, meme disque que le brouillard du rendu (startNewRun) : memoire
  // d'exploration de la simulation, lue par l'apparition des vagues (2026-11-20).
  const exploredCentre = usesHeroRtsRules(currentMap) ? currentMap.ballista : undefined;
  // ESSAI (camp agrandi) : vision des sources du camp et disque explore reculent avec l'enceinte.
  setCampVisionBonus(startingBaseGrow(currentMap.startingBase?.preset));
  if (exploredCentre && !inTestMode) world.exploreDisc(exploredCentre.x, exploredCentre.z, INITIAL_EXPLORED_RADIUS + startingBaseGrow(currentMap.startingBase?.preset));
  minimap.setTerrain(usesHeroRtsRules(currentMap) && !inTestMode ? minimapTerrainOf(currentMap) : null);

  // Armee de depart (RunState.army) : unites du preset (Villageois) a leurs
  // places ; aucun Heros depuis le 2026-11-21 (G63 : recrutement a l'Auberge).
  const formation = computeArmyFormation(currentRun.army.map((u) => u.unitId), currentMap);
  currentRun.army.forEach((unit, i) => {
    const at = formation[i]!;
    rememberPlayerUnitLevel(world.spawn(unit.unitId, 'player', at.x, at.z, unit.hp, ...playerUnitSpawnArgs(unit.unitId)));
  });
  // Survie en temps reel continu (2026-11-01) : aucune vague au lancement ;
  // la premiere arrive apres un compte a rebours en temps de simulation
  // (stepSurvivalWaves).
  survivalWaveActive = false;
  lastLaunchedWave = 0;
  survivalNextWaveTick = Math.round(SURVIVAL_FIRST_WAVE_DELAY_SECONDS * SIM_HZ);
  refreshWaveIndicator();

  // Batiments POSSEDES (camp de depart, voir applyStartingBaseToRun) : une
  // vue par entree, PUIS une vraie Entity pour chacune, dans le MEME ORDRE
  // que currentRun.buildings (ownedBuildingIndexByEntityId). PV ACTUELS
  // reels (owned.hp). buildingViewsByEntityId (dispatch generique du flash/
  // de la destruction) regroupe ces batiments ET la Baliste.
  buildingViewsByEntityId.clear();
  refreshOwnedBuildingViews();
  currentRun.buildings.forEach((owned, i) => {
    // PV max et degats (Tour) du niveau effectif du batiment.
    const level = buildingLevelOf(currentRun.upgrades, owned);
    const entity = world.spawnBuilding(
      getBuilding(owned.buildingId),
      'player',
      owned.x,
      owned.z,
      ownedBuildingObstacle(owned),
      owned.hp,
      ownedBuildingMaxHp(owned.buildingId, level),
      effectiveBuildingAttack(owned.buildingId, level) ?? undefined,
      // Chantier : a construire par le Heros.
      owned.constructionProgress !== undefined ? { progress: owned.constructionProgress, buildTime: buildTimeOf(owned.buildingId) } : undefined,
    );
    applyCourtRadius(entity);
    // Champ de la Maison deja cultive (2026-11-30).
    if (owned.fieldCultivated) world.cultivateField(entity.id);
    const view = ownedBuildingViews[i]!.view;
    view.reset();
    buildingViewsByEntityId.set(entity.id, view);
    ownedBuildingIndexByEntityId.set(entity.id, i);
  });
  // La Baliste est TOUJOURS presente (jamais construite, contrairement aux
  // batiments ci-dessus).
  spawnBallistaBuilding();
  // Effets de rang resolus des le lancement (2026-12-05) : la production passive des batiments militaires tourne des
  // le N1 (avant : seulement apres une premiere montee de rang, les autres effets valant ceux du N1 par defaut). Mode
  // test compris : les rangs y changent aussi (syncTownLevelRanks, completeOrders), le passif y suit la meme regle.
  applyRankEffectsToWorld(world, currentRun.upgrades);
  // Camps neutres de la carte (2026-11-02) : gardes a leurs postes et
  // coffre, parametres resolus depuis data/camps.ts.
  for (const def of currentMap.camps ?? []) world.addCamp(campSpecOf(def));
  // Murs V2 de la carte (MapDef.walls, enceinte du camp de depart), bâtis.
  spawnMapWalls();
  // Objets destructibles de la carte (barils des camps).
  for (const d of currentMap.destructibles ?? []) world.addDestructible(d.kind, d.x, d.z);
  campViews.setCamps(currentMap.camps ?? []);
  warmLights.place(startingBaseLayoutOf(currentMap));
  // Mist Clouds (render/mistClouds.ts, rendu officiel) : graine du bruit.
  setMistCloudsScene(currentMap.generator?.seed ?? 0);
  discoveredCamps.clear();
  // Demarrage direct (2026-11-05, KI-68 resolue) : monde charge, camp de
  // depart, Heros et Villageois en Garde, simulation en temps reel. Plus de
  // pas d'ouverture de formation herite du jeu en manches.
  holdPlayerUnitsInGuard();

  loop.timeScale = 1;
}

/** Cree le batiment de simulation de la Baliste pour la partie en cours —
 *  SOURCE UNIQUE partagee par une vraie run (startSurvivalWorld) et
 *  "Tester le scenario" (setupTestBattle). A `playerArrowOrigin`, avec
 *  l'empreinte `ballistaObstacleDef` (meme position que le modele visuel et
 *  l'origine du tir : les trois doivent avoir ete calcules juste avant).
 *  PV max EFFECTIFS (2026-08-16, amelioration permanente "+10 PV/niveau" —
 *  voir run/ballistaUpgradeEffects.ts) : `hp` omis expres pour retomber sur
 *  ce plafond EFFECTIF (voir World.spawnBuilding) — sans ca, une Baliste
 *  amelioree apparaitrait avec plus de PV MAX mais pas plus de PV ACTUELS.
 *  Remet aussi le visuel a neuf (une Baliste detruite lors d'une partie
 *  precedente redevient visible). */
function spawnBallistaBuilding(): void {
  ballistaBuildingView.reset();
  ballistaEntityId = world.spawnBuilding(
    getBuilding('ballista'),
    'player',
    playerArrowOrigin.x,
    playerArrowOrigin.z,
    ballistaObstacleDef,
    undefined,
    effectiveBallistaMaxHp(playerProgression().upgrades),
  ).id;
  buildingViewsByEntityId.set(ballistaEntityId, ballistaBuildingView);
}

/** Index dans currentRun.buildings de chaque batiment possede spawne pour la
 *  partie en cours, par id d'entite (meme ordre de spawn, voir
 *  startSurvivalWorld ; chantiers poses en jeu : spawnOwnedBuildingRealtime) :
 *  relie une Mine ou une Caserne en jeu a son niveau propre
 *  (OwnedBuilding.level). */
const ownedBuildingIndexByEntityId = new Map<number, number>();

/** Niveau effectif d'un batiment possede de la partie en cours (exemplaire
 *  ou type, run/buildingUpgrades.ts), ou null (Baliste, batiment hors run). */
function battleOwnedBuildingLevel(entity: Entity): number | null {
  if (scenarioBuildingEntityIds.has(entity.id)) return 0;
  // Piece de mur du joueur (2026-11-30) : rang partage par toutes les pieces de la famille.
  if (entity.wall && entity.team === 'player' && isUpgradableBuilding(entity.unitId)) return typeRankLevel(currentRun.upgrades, entity.unitId);
  const index = ownedBuildingIndexByEntityId.get(entity.id);
  const owned = index !== undefined ? currentRun.buildings[index] : undefined;
  return owned ? buildingLevelOf(currentRun.upgrades, owned) : null;
}

/** Batiments de scenario (MapDef.buildings) de « Tester le scénario » : ids
 *  d'entite (niveau 1 dans la fiche) et maillages, retires au retour a
 *  l'editeur. */
const scenarioBuildingEntityIds = new Set<number>();
const scenarioBuildingMeshes: THREE.Object3D[] = [];

function clearScenarioBuildingMeshes(): void {
  for (const mesh of scenarioBuildingMeshes) renderer.scene.remove(mesh);
  scenarioBuildingMeshes.length = 0;
}

function forgetBattleBuildings(): void {
  ballistaEntityId = null;
  levelUpVfx.clear();
  townLevelVfx.clear();
  // Nova en cours : son rappel ne viendra plus ; le rang visuel retenu est rendu (2026-12-05).
  townNova.clear();
  atelierRankHolds.clear();
  // Debris des batiments detruits (2026-12-05) : rien ne passe d'une partie a l'autre.
  buildingDebris.clear();
  debrisSpawned.clear();
  debrisChecked.clear();
  townLevelBanner.hide();
  ballistaImpactVfx.clear();
  whirlwindVfx.clear();
  heroDeathVfx.clear();
  cancelWallPlacement();
  clearWallViews();
  buildingViewsByEntityId.clear();
  ownedBuildingIndexByEntityId.clear();
  orderLedger.clear();
  scenarioBuildingEntityIds.clear();
  ballistaBuildingView.reset();
}

/** Remet a zero les vues et modes de pose qui vivent hors de RunState. A
 *  appeler apres `currentRun = createNewRun(...)` : refreshOwnedBuildingViews
 *  reconstruit depuis la nouvelle run. */
function resetRunViews(): void {
  cancelBuildingPlacement();
  refreshOwnedBuildingViews();
}

/** Clic sur "Mode survie" au menu principal : demarre une run TOUTE NEUVE (or,
 *  stock, camp de depart — voir createNewRun, applyStartingBaseToRun) directement
 *  en jeu, sans choix ni Heros (2026-11-21, G63 : ecran de choix retire, Heros
 *  recrutes a l'Auberge). */
/** Lancement en cours (2026-11-18) : un second clic ne relance rien. */
let runLaunching = false;
/** Fiche en cours de preparation d'affichage (warmHudPanels) : sa mise a jour ordinaire est suspendue. */
let hudPanelWarmup = false;

/**
 * PREPARATION DE L'AFFICHAGE DES FICHES (2026-11-23) : la premiere fiche affichee figeait encore l'image ~0,2 s
 * apres la preparation des vignettes. Trace du navigateur : le temps est passe dans son processus GPU, a
 * RASTERISER la page (premiers degrades, ombres et arrondis du HUD : le navigateur compile alors ses programmes de
 * dessin), pas dans le WebGL du jeu. La fiche reelle est donc affichee une fois par sorte (batiment producteur avec
 * ses actions, unite, groupe, ressource) AU-DESSUS de l'ecran de chargement, presque transparente (classe
 * `hud-panel-warmup`, ui/hud.css), le temps de quelques images : sa rastérisation a lieu pendant le chargement.
 * Puis la fiche est videe. Aucun etat de jeu n'est touche (fiches construites en lecture seule).
 */
async function warmHudPanels(): Promise<void> {
  const samples: EntityInfoViewModel[] = [];
  const hall = world.entities.find((e) => e.alive && e.team === 'player' && e.unitId === 'townhall');
  if (hall) samples.push(withRealtimeActions(battleBuildingInfo(hall, battleOwnedBuildingLevel(hall))));
  const units = world.entities.filter((e) => e.alive && e.team === 'player' && !e.isBuilding && !e.hero && e.unitId);
  if (units[0]) samples.push(battleUnitInfo(units[0], world.time));
  if (units.length >= 2) samples.push(battleGroupInfo(units.slice(0, 2)));
  const gold = HARVEST_NODE_KINDS.gold;
  samples.push(resourceNodeInfo(gold.name, gold.unit, gold.amount, gold.amount));
  hudPanelWarmup = true;
  document.body.classList.add('hud-panel-warmup');
  try {
    for (const info of samples) {
      entityInfoPanel.update(withIllustrations(info));
      for (let i = 0; i < 3; i++) await nextPaint();
    }
  } finally {
    entityInfoPanel.update(null);
    document.body.classList.remove('hud-panel-warmup');
    hudPanelWarmup = false;
  }
}

/** Derniere preparation des vignettes au lancement : vignettes ajoutees et duree (ms). Lecture seule (tests). */
let lastThumbnailPreparation: { added: number; ms: number; panelsMs: number } | null = null;
(window as unknown as Record<string, unknown>)['arrowThumbnails'] = {
  stats: () => ({ ...hudThumbnailStats, preparation: lastThumbnailPreparation }),
};
function startNewRun(): void {
  if (runLaunching) return;
  runLaunching = true;
  void launchNewRun().finally(() => {
    runLaunching = false;
  });
}

/** Lancement d'une run derriere l'ecran de chargement (2026-11-18) : nouveau monde genere hors du fil
 *  principal (run suivante d'une carte procedurale), plateau reconstruit avec sa progression, mise en
 *  place de la partie, premieres images ; l'ecran se retire quand la partie est jouable. Echec : message
 *  et retour au menu. */
async function launchNewRun(): Promise<void> {
  // Premier lancement (carte du menu) ou run suivante d'une carte procedurale : nouveau monde.
  const regenerate = survivalBaseMap === MENU_MAP || (survivalMapUsed && !!survivalBaseMap.generator);
  const request = ++worldRequest;
  const seed = regenerate ? survivalUrlSeed ?? randomSeed() : survivalBaseMap.generator?.seed ?? 0;
  const rebuild = regenerate || currentMap !== survivalBaseMap;
  loadingScreen.begin('Lancement de la partie', survivalWorldText(seed, survivalWorldArea, survivalWorldRichness), [
    ...(regenerate ? [GENERATION_STAGE] : []),
    ...(rebuild ? BOARD_STAGES : []),
    { id: 'setup', label: 'Mise en place de la partie', weight: 10 },
    { id: 'thumbnails', label: 'Vignettes de l’interface', weight: 6 },
    DISPLAY_STAGE,
  ]);
  sceneRenderHeld = true;
  await nextPaint();
  try {
    if (regenerate) {
      const map = await survivalMapFor(seed, (fraction, label) => loadingScreen.stage('generation', fraction, label));
      // Une demande plus recente a pris la main : ce monde n'est pas applique.
      if (request !== worldRequest) return;
      survivalBaseMap = map;
    }
    if (rebuild) loadingScreen.stage('terrain', 0);
    else loadingScreen.stage('setup', null);
    await nextPaint();
    await prepareNewRun(rebuild ? boardLoadingProgress() : undefined);
    // Temps de partie (2026-11-19) : la partie mise en place reste en pause (loop.timeScale, comme le menu
    // Pause) pendant ses premieres images, qui peuvent durer plusieurs secondes sans cache des shaders ;
    // elle demarre au retrait de l'ecran, au tick 0 : compte a rebours de la premiere vague complet,
    // unites et economie dans leur etat de depart. La boucle plafonne l'ecart entre deux images
    // (MAX_FRAME_DELTA, 0,25 s) ; au retrait, son horloge repart de cet instant (Loop.start) : la derniere
    // image de chargement (souvent longue sans cache) n'est pas comptee comme temps de partie.
    loop.timeScale = 0;
    // Vignettes et portraits du HUD (2026-11-23), APRES la mise en pause (aucun pas de simulation pendant ce
    // travail) : tout le catalogue, derriere l'ecran ; une selection ne rend plus rien (avant : moteur de rendu cree
    // et materiaux compiles au premier clic sur un type, ~0,5 s de gel). Une seconde partie ne refait que les cles
    // nouvelles.
    loadingScreen.stage('thumbnails', 0);
    const thumbnails = await prepareHudThumbnails(hudThumbnailCatalog(currentMap), (f) => loadingScreen.stage('thumbnails', f));
    await prepareHeroPortraits();
    const warmStart = performance.now();
    await warmHudPanels();
    lastThumbnailPreparation = { added: thumbnails.added, ms: Math.round(thumbnails.ms), panelsMs: Math.round(performance.now() - warmStart) };
    // Premieres images de la partie derriere l'ecran : shaders compiles, y compris ceux des decors encore
    // caches par le brouillard (InstancedDecor.exposeForShaderWarmup), puis etat normal.
    loadingScreen.stage('display', null);
    sceneRenderHeld = false;
    const restoreDecor = board.decor?.exposeForShaderWarmup();
    // Anneaux de selection et d'ordre (2026-11-21, G63) : plus aucune unite selectionnee au lancement ; quelques
    // anneaux visibles derriere l'ecran pendant ces images preparent leurs programmes (render/unitSelectionRing.ts).
    const ringCentre = currentMap.ballista ?? currentRun.ballistaPosition;
    const restoreRings = ringCentre ? exposeRingsForShaderWarmup(renderer.scene, ringCentre.x, ringCentre.z) : undefined;
    // Buisson vide d'une source de nourriture epuisee (2026-11-22, G64) : meme preparation, sous l'Hotel de ville.
    const restoreRemains = ringCentre ? exposeRemainsForShaderWarmup(ringCentre.x, ringCentre.z) : undefined;
    // Banc de poissons (2026-12-04) : ses deux materiaux instancies (poissons, rides) ; les bancs sont des decors
    // gardes hors du decor instancie, caches par le brouillard, que exposeForShaderWarmup ne montre pas.
    const restoreFish = ringCentre ? exposeFishSchoolForShaderWarmup(ringCentre.x, ringCentre.z) : undefined;
    // Effet de montee de niveau (2026-12-04, Hotel de ville et Heros : memes programmes) : pose immobile le temps de
    // ces images, ses materiaux restent en vie ensuite (LevelUpEffect.warmUp) ; sans lui, le premier passage de
    // niveau de la partie compilait deux programmes (mesure).
    const restoreLevelFx = ringCentre ? townLevelVfx.warmUp({ x: ringCentre.x, y: surfaceY(ringCentre.x, ringCentre.z), z: ringCentre.z }) : undefined;
    // Nova de l'Hotel de ville (2026-12-05) : memes programmes que l'eclair, preparee aussi par securite.
    const restoreNova = ringCentre ? townNova.warmUp({ x: ringCentre.x, y: surfaceY(ringCentre.x, ringCentre.z) + 2, z: ringCentre.z }) : undefined;
    // Debris d'un batiment detruit (2026-12-05) : un petit tas sous l'Hotel de ville le temps de ces images.
    const restoreDebris = ringCentre ? buildingDebris.exposeForShaderWarmup(ringCentre.x, surfaceY(ringCentre.x, ringCentre.z), ringCentre.z) : undefined;
    // Pieux defensifs (2026-11-24, G72) : un rang de pieux pose le temps de ces images (geometrie et materiau
    // prets) ; la premiere amelioration en pleine partie ne prepare plus rien.
    const restoreSpikes = ringCentre ? exposeSpikesForShaderWarmup(ringCentre.x, ringCentre.z) : undefined;
    // Chantier (2026-11-29) : variante translucide du materiau des batiments d'atelier (BuildingView.setConstruction),
    // preparee ici ; sans elle, le premier chantier de la partie figeait l'image pres de 2 s (navigateur sans cache).
    const restoreSite = ringCentre ? exposeConstructionForShaderWarmup(ringCentre.x, ringCentre.z) : undefined;
    // Fantome de pose (2026-11-30) : variante translucide et sans brume du meme materiau (premier fantome : ~1,4 s).
    const restoreGhost = ringCentre ? exposeGhostForShaderWarmup(ringCentre.x, ringCentre.z) : undefined;
    // Archer anime de la Tour (2026-12-04, render/towerArchers.ts) : sa premiere apparition, a la premiere Tour
    // terminee, compilait un programme en plus de 2 s (mesure, navigateur sans cache). Meme modele que l'Archer recrute.
    const restoreTowerArcher = ringCentre ? towerArchers.exposeForShaderWarmup(ringCentre.x, surfaceY(ringCentre.x, ringCentre.z) + 0.5, ringCentre.z) : undefined;
    // Lueurs des fenetres (2026-12-05, cycle jour/nuit) : allumees le temps de ces images (Hotel de ville et Maisons du
    // camp), leur programme est pret avant le premier crepuscule.
    setNightGlow(1);
    await nextPaint();
    await nextPaint();
    // Shaders des objets encore caches (camps, unites sous le brouillard) : prepares ici plutot qu'au
    // premier camp decouvert en pleine partie (KI-81, Renderer.compileHiddenShaders) ; avec eux, un
    // carreau de Baliste et un butin caches (aucun tir ni butin n'existe encore : leur premiere
    // apparition figeait l'image, 2026-11-19 ; rendu seulement, rien dans la simulation).
    const restoreArrow = playerArrowView.exposeForShaderWarmup();
    // Impact du tir brutal de la Baliste et etoiles d'etourdissement (2026-12-01) : meme principe.
    const restoreImpact = ballistaImpactVfx.exposeForShaderWarmup();
    const restoreDrop = await itemDropViews.exposeForShaderWarmup();
    await renderer.compileHiddenShaders();
    restoreDrop();
    restoreArrow();
    restoreImpact();
    restoreRings?.();
    restoreRemains?.();
    restoreFish?.();
    restoreLevelFx?.();
    restoreNova?.();
    restoreDebris?.();
    restoreSpikes?.();
    restoreSite?.();
    restoreGhost?.();
    restoreTowerArcher?.();
    setNightGlow(dayNightFactor);
    restoreDecor?.();
    loadingScreen.hide();
    loop.stop();
    loop.start();
    loop.timeScale = 1;
  } catch (error) {
    console.error(error);
    sceneRenderHeld = false;
    loadingScreen.fail(`La partie n’a pas pu être préparée.\n${error instanceof Error ? error.message : String(error)}`, 'Retour au menu', () => {
      loadingScreen.hide();
      quitToMenu();
    });
  }
}

/** Mise en place d'une run toute neuve sur survivalBaseMap (ancien corps de startNewRun) ; `boardProgress` :
 *  plateau a reconstruire (nouvelle carte), progression affichee. */
async function prepareNewRun(boardProgress?: BoardOptions['onProgress']): Promise<void> {
  survivalMapUsed = true;
  currentRun = createFreshRun();
  applyStartingBaseToRun();
  resetSettlementGround();
  // `?items=demo` : les items de demonstration iront au premier Heros recrute (2026-11-21, G63).
  demoItemsPending = demoItems;
  activeHeroId = null;
  currentRun.mapSeed = survivalBaseMap.generator?.seed ?? 0;
  // Brouillard de guerre (Survie Hero RTS) : rien d'explore au lancement.
  fogOfWar?.dispose();
  fogOfWar = usesHeroRtsRules(survivalBaseMap) ? new FogOfWar(survivalBaseMap.width + 2 * FOG_GRID_MARGIN, survivalBaseMap.height + 2 * FOG_GRID_MARGIN) : null;
  // Clairiere des batiments construits dans les Mist Clouds (render/mistClearance.ts, rendu seul) :
  // meme rectangle que la grille du brouillard, remplie par syncMistClearance.
  mistClearance?.dispose();
  mistClearance = fogOfWar ? new MistClearanceMap(fogOfWar.minX, fogOfWar.minZ, fogOfWar.width, fogOfWar.height) : null;
  mistClearanceSignature = '';
  setMistClearanceMap(mistClearance);
  heroCameraLock = false;
  heroCameraHeroId = null;
  // Baliste native (Mode survie) : creee directement a sa place dans le camp de
  // depart (G50), derivee de la carte, sans placement par le joueur.
  currentRun.ballistaPosition = resolveBallistaOrigin(survivalBaseMap);
  // Abords du camp deja explores (terrain memorise, pas visible), un peu
  // au-dela de la vision de l'Hotel de ville (data/vision.ts), autour du centre.
  const campCentre = survivalBaseMap.ballista ?? currentRun.ballistaPosition;
  fogOfWar?.exploreDisc(campCentre.x, campCentre.z, INITIAL_EXPLORED_RADIUS + startingBaseGrow(survivalBaseMap.startingBase?.preset));
  // Couronne devinee (2026-11-28, render/fogOfWar.ts showDisc) : au-dela, une couronne AFFICHEE comme connue, sans
  // exploration de jeu (camps, ressources, coffres, minimap et vagues inchanges).
  fogOfWar?.showDisc(campCentre.x, campCentre.z, INITIAL_EXPLORED_RADIUS + startingBaseGrow(survivalBaseMap.startingBase?.preset) + FOG_GUESSED_EXTRA);
  resetRunViews();
  // currentMap est un module partage entre runs : une nouvelle carte
  // generee (ou le retour d'un test de l'editeur) exige de reconstruire le
  // plateau AVANT de lancer la run (jamais en parallele), derriere l'ecran
  // de chargement (launchNewRun, 2026-11-18) ; carte deja en place : mise
  // en place seule.
  // Camera : cadrage du camp au lancement (aucun Heros a suivre depuis le 2026-11-21, G63).
  if (currentMap === survivalBaseMap) {
    applyRunBallistaPosition();
    frameRunCamera();
  } else {
    await resetGameBoardToSurvivalMap(boardProgress);
    frameRunCamera();
  }
  loadingScreen.stage('setup', null);
  await nextPaint();
  startSurvivalRealtime();
}

/** Cadrage de la carte en jeu (debut de run) : angle par defaut,
 *  carte courante entiere dans la zone visible, entre les marges du HUD
 *  (l'arene du Mode survie, 21 × 36, depasse le zoom par defaut). */
function frameRunCamera(): void {
  // Survie Hero RTS : cadrage large fixe, sur le centre du camp, pas toute la
  // carte (aucun suivi de Heros au lancement depuis le 2026-11-21, G63).
  const campCentre = usesHeroRtsRules(currentMap) ? currentMap.ballista : undefined;
  if (campCentre) {
    renderer.resetCamera(CAMERA.survivalYawDeg, CAMERA.survivalViewHeight);
    renderer.setViewState({ ...renderer.getViewState(), targetX: campCentre.x, targetZ: campCentre.z });
    return;
  }
  renderer.resetCamera(CAMERA.survivalYawDeg);
  renderer.frameBox({ ...computeMapCellBounds(resolveMapCells(currentMap)), height: 2 }, CAMERA.gameFrameMarginsPx);
}

// --- Brouillard de guerre (2026-11-01, Hero RTS) ----------------------------

/** Grille d'exploration de la run (carte procedurale), null sinon. Rendu et
 *  information seulement : la simulation ne la lit jamais. */
let fogOfWar: FogOfWar | null = null;

/** Clairiere des batiments construits du joueur dans les Mist Clouds (render/mistClearance.ts) :
 *  creee avec la grille du brouillard, recalculee seulement quand la liste des batiments eligibles
 *  change (signature des ids ; un chantier y entre a la fin de sa construction, un batiment detruit
 *  en sort). Lecture seule du monde, rendu seulement : ni la vision ni la grille n'en dependent. */
let mistClearance: MistClearanceMap | null = null;
let mistClearanceSignature = '';

function syncMistClearance(): void {
  if (!mistClearance) return;
  let signature = '';
  const sources: ClearanceSource[] = [];
  for (const e of world.entities) {
    const s = mistClearanceSource(e);
    if (!s) continue;
    signature += `${e.id},`;
    sources.push(s);
  }
  if (signature === mistClearanceSignature) return;
  mistClearanceSignature = signature;
  mistClearance.refresh(sources);
}

function fogActive(): boolean {
  return fogOfWar !== null && !inEditorMode && !inTestMode && usesHeroRtsRules(currentMap);
}

/** Unite adverse hors de la vision actuelle du joueur. */
function hiddenByFog(e: Entity): boolean {
  return fogActive() && e.team !== 'player' && !fogOfWar!.isVisible(e.x, e.z);
}

/** Entites que le joueur peut viser ou inspecter a l'ecran. */
function pickableEntities(): Entity[] {
  return fogActive() ? world.entities.filter((e) => !hiddenByFog(e)) : world.entities;
}

/** Sources de vision du joueur : entites vivantes en bataille ; Baliste,
 *  emplacements de l'armee et batiments possedes en preparation. Rayons :
 *  render/fogOfWar.ts (VISION_RADIUS). */
function visionSources(): VisionSource[] {
  const out: VisionSource[] = [];
  for (const e of world.entities) {
    if (!e.alive || e.team !== 'player') continue;
    const p = e.isBuilding ? e : (unitViews.getPosition(e.id) ?? e);
    out.push({ x: p.x, z: p.z, radius: visionRadiusOf(e) });
  }
  // Essai G83 (`?essai`, « Vision libre ») : une source de vision au centre de la vue.
  const trial = trialVision();
  if (trial) out.push(trial);
  return out;
}

/** Compteur de frames du reveil des decors (toutes les 6 frames). */
let decorRevealFrame = 0;

/** Signature (ids) des empreintes dynamiques deja tamponnees dans la carte de contact. */
let contactSignature = '';

/** Carte de contact (render/contactMap.ts) : empreintes des batiments poses et pieces de palissade,
 *  re-tamponnees quand leur liste change. Lecture seule du monde, rendu seulement. */
function syncContactMap(): void {
  const contact = board.contact;
  let signature = '';
  const stamps: ContactStamp[] = [];
  for (const e of world.entities) {
    if (!e.isBuilding || !e.alive || !e.footprintObstacle) continue;
    signature += `${e.id},`;
    // Forces validees le 2026-11-07 (A5 ; batiments 0,48, murs 0,38) : ne pas renforcer. Formes
    // revues le 2026-11-08 : capsule sur le segment reel d'une piece de mur, rectangle a bord
    // rentre pour un batiment (render/contactMap.ts, ContactStamp).
    const line = e.footprintObstacle.line;
    // Batiment a cour (G85) : l'ombre de contact suit ses murs, la cour reste claire.
    if (e.footprintObstacle.court) for (const part of e.footprintObstacle.court.parts) stamps.push(boxStamp(part, BUILDING_INSET, BUILDING_FEATHER, 0.48));
    else stamps.push(e.wall && line ? wallStamp(line, 0.38) : boxStamp(e.footprintObstacle, BUILDING_INSET, BUILDING_FEATHER, 0.48));
  }
  if (signature === contactSignature) return;
  contactSignature = signature;
  contact.refresh(stamps);
}

/** Une frame : vision du moment, unites adverses masquees, butin explore. */
function updateFogOfWar(): void {
  const on = fogActive();
  renderer.setFogOfWar(on ? fogOfWar : null);
  // Voile de brume (render/groundMist.ts) : grille du brouillard en lecture seule (mode `fog`),
  // horloge cosmetique, puis feux des camps et sources chaudes du camp dans la brume (8 au plus
  // depuis G81, les plus proches du point vise) ; empreintes de contact.
  board.mist?.setFogOfWar(on ? fogOfWar : null);
  tickMistClock();
  const view = renderer.getViewState();
  // Sources chaudes (render/warmLights.ts) : portes de palissade vivantes du joueur (lumieres
  // partagees et brume), point vise et champ de la camera pour le choix des portes eclairees (G81).
  warmLights.syncGates(world.entities.filter((e) => e.alive && e.team === 'player' && e.wall?.door).map((e) => e.wall!));
  // Foyers (2026-11-29, Forge) : braises et flammes sur l'ancre `foyer` des batiments termines du joueur.
  warmLights.syncHearths(world.entities.filter((e) => e.alive && e.isBuilding && e.team === 'player' && !e.construction && e.footprintObstacle).map((e) => {
    const c = obstacleCenter(e.footprintObstacle!);
    return { key: `${e.id}:${c.x}:${c.z}`, buildingId: e.unitId, x: c.x, z: c.z, rotationY: e.footprintObstacle!.rotationY ?? 0 };
  }));
  warmLights.setFocus(view.targetX, view.targetZ, renderer.camera);
  setMistLights([...campViews.fireLights(), ...warmLights.sources()], view.targetX, view.targetZ);
  // Mist Clouds, debug `?mistUnitMask=on` seulement (non retenu en rendu normal) : unites visibles les plus
  // proches du point vise (masque local de densite autour de leur silhouette, render/mistClouds.ts) ;
  // jamais une unite cachee par le brouillard. Sinon, aucun travail.
  if (mistUnitMaskOn()) {
    const near = world.entities
      .filter((e) => e.alive && e.unitId && !e.isBuilding && !(on && hiddenByFog(e)))
      .map((e) => ({ e, d: Math.hypot(e.x - view.targetX, e.z - view.targetZ) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 12);
    setMistCloudUnits(near.map(({ e }) => ({ x: e.x, z: e.z, y: surfaceY(e.x, e.z), radius: e.stats.radius })));
  }
  syncContactMap();
  syncMistClearance();
  if (on) {
    // Horloge du mouvement du brouillard (rendu seulement) arretee en pause.
    fogOfWar!.paused = loop.timeScale === 0;
    fogOfWar!.update(visionSources());
  }
  // Decors instancies (carte generee) : reveles a l'exploration (KI-35), et dans la couronne devinee du lancement
  // (2026-11-28 : affichage seulement ; les ressources n'y deviennent pas cliquables, isExplored).
  if (on && board.decor && ++decorRevealFrame % 6 === 0) board.decor.reveal((x, z) => fogOfWar!.isShown(x, z));
  unitViews.hiddenFilter = on ? hiddenByFog : null;
  // Butin : visible une fois explore.
  itemDropViews.group.visible = !inEditorMode;
  itemDropViews.sync(world.itemDrops, on ? (x, z) => fogOfWar!.isExplored(x, z) : undefined);
  // Barils : reveles a l'exploration, comme le decor.
  destructibleViews.group.visible = !inEditorMode;
  destructibleViews.sync(world.entities, on ? (x, z) => fogOfWar!.isExplored(x, z) : undefined);
  // Camps : feu et coffre reveles a l'exploration ; annonce a la decouverte.
  campViews.group.visible = !inEditorMode;
  campViews.sync(world.chests, (chest) => isChestLocked(chest, world.camps), on ? (x, z) => fogOfWar!.isExplored(x, z) : undefined);
  if (on && !inEditorMode) {
    for (const camp of world.camps) {
      if (discoveredCamps.has(camp.id) || !fogOfWar!.isExplored(camp.x, camp.z)) continue;
      discoveredCamps.add(camp.id);
      waveIndicator.flash(`${getCampKind(camp.kind).name} découvert !`, 'important');
    }
  }
}

// --- Heros : sorts, HUD, Construire, tas selectionne (2026-11-02) ----------
// 2026-11-21 (G63, demande d'Antoine) : plus d'ecran de choix ni de Heros au depart ; les Heros se recrutent
// a l'Auberge, plusieurs a la fois. Le HEROS ACTIF (activeHeroId) est un etat de l'INTERFACE seulement : il
// porte la barre de sorts, les raccourcis 1 a 6, l'inventaire (I) et la barre d'action ; la SELECTION reelle
// (battleSelection) reste seule a recevoir les ordres (deplacement, construction, recolte...).

/** Portrait d'un Heros (vignette Toon RTS cadree sur la tete), null si son
 *  modele n'est pas une unite Toon. */
function heroPortrait(def: HeroDef): Promise<string> | null {
  return toonUnitPortrait(def.model.kind as ToonUnitKind, def.model.palette as ToonPaletteId);
}

/** Portraits par Heros (data/heroes.ts), calcules une fois a la premiere demande : HUD et fiche. */
const heroPortraitUrls = new Map<string, string | null>();

/** Portraits decodes gardes en memoire (prepareHeroPortraits) : le premier affichage ne decode plus rien. */
const heroPortraitImages: HTMLImageElement[] = [];

/** Portraits de tous les Heros du jeu, prepares au lancement d'une partie (2026-11-23, avec les vignettes du HUD) :
 *  le premier recrutement n'en calcule plus aucun. Une fois pour la session. */
async function prepareHeroPortraits(): Promise<void> {
  await Promise.all(HEROES.map(async (def) => {
    if (heroPortraitUrls.get(def.id)) return;
    heroPortraitUrls.set(def.id, null);
    const url = await (heroPortrait(def) ?? Promise.resolve(null)).catch(() => null);
    if (!url) return;
    heroPortraitUrls.set(def.id, url);
    const img = new Image();
    img.src = url;
    heroPortraitImages.push(img);
    await img.decode().catch(() => undefined);
  }));
}

function heroPortraitUrl(heroId: string): string | null {
  if (!heroPortraitUrls.has(heroId)) {
    heroPortraitUrls.set(heroId, null);
    void heroPortrait(getHero(heroId))?.then((url) => heroPortraitUrls.set(heroId, url)).catch(() => undefined);
  }
  return heroPortraitUrls.get(heroId) ?? null;
}

/** Heros du joueur (entites du monde, debout ou a terre), dans l'ordre de recrutement (id croissant). */
function playerHeroes(): Entity[] {
  return world.entities.filter((e) => e.hero !== null && e.team === 'player');
}

/** Nom affiche d'un Heros : « Paladin » ; avec plusieurs Heros du meme type, numerote dans l'ordre de
 *  recrutement (« Paladin 2 »). */
function heroDisplayName(hero: Entity): string {
  const heroId = hero.hero!.heroId;
  const same = playerHeroes().filter((e) => e.hero!.heroId === heroId);
  const name = getHero(heroId).name;
  return same.length > 1 ? `${name} ${same.indexOf(hero) + 1}` : name;
}

/** Heros actif de l'interface (id d'entite), null sans Heros. Voir updateActiveHero. */
let activeHeroId: number | null = null;

/** Heros actif (debout ou a terre), null sans Heros recrute. */
function activeHero(): Entity | null {
  const e = activeHeroId !== null ? world.getById(activeHeroId) : undefined;
  return e?.hero && e.team === 'player' ? e : null;
}

/** Garde un Heros actif coherent, a chaque image : le premier Heros recrute devient actif ; un Heros actif
 *  a terre cede la place au premier Heros debout (s'il y en a un), pour que la barre de sorts reste
 *  utilisable ; sinon il reste actif, carte grisee et compte a rebours visibles. Ne touche jamais a la
 *  selection. */
function updateActiveHero(): void {
  const heroes = playerHeroes();
  const current = activeHero();
  if (heroes.length === 0) {
    activeHeroId = null;
    return;
  }
  if (!current) {
    activeHeroId = (heroes.find((e) => e.alive) ?? heroes[0]!).id;
    return;
  }
  if (!current.alive) {
    const standing = heroes.find((e) => e.alive);
    if (standing) activeHeroId = standing.id;
  }
}

/** Selection explicite (clic, cadre, double-clic, portrait) : si elle contient des Heros, l'un d'eux devient
 *  actif (le Heros actif s'il en fait partie, sinon le premier selectionne). */
function activateSelectedHero(): void {
  const selected = battleSelection.ids.map((id) => world.getById(id)).filter((e): e is Entity => !!e?.hero && e.team === 'player');
  if (selected.length === 0 || selected.some((e) => e.id === activeHeroId)) return;
  activeHeroId = selected[0]!.id;
}

/** Clic sur le portrait d'une carte de Heros : ce Heros devient actif, il est selectionne et la camera le
 *  suit ; pendant le ciblage d'un sort, le Heros actif le lance sur ce Heros (cible). */
function onHeroPortrait(heroId: number): void {
  const hero = world.getById(heroId);
  if (!hero?.hero || hero.team !== 'player' || !inBattlePhase()) return;
  const caster = spellCaster();
  if (spellTargeting && caster && hero.alive && canIssueRtsOrder()) {
    world.issueCommand({ kind: 'cast', entityIds: [caster.id], spellId: spellTargeting.spellId, targetEntityId: hero.id });
    cancelSpellTargeting();
    return;
  }
  activeHeroId = hero.id;
  // Selection explicite, camera recentree sur le Heros et suivi (portrait,
  // seul geste de retour au Heros depuis le 2026-11-20). A terre : actif seulement.
  if (hero.alive) followHero(hero.id);
}

/** Heros cree pour le joueur (Auberge, ou outils et tests) : au niveau de la ville, items de demonstration
 *  (`?items=demo`) pour le premier seulement. La selection et la camera ne changent pas (2026-11-21 : un
 *  recrutement ne vole jamais la selection du joueur). */
function createPlayerHero(unitId: string, x: number, z: number): Entity {
  const def = heroForUnit(unitId) ?? getHero(DEFAULT_HERO_ID);
  const inventory = demoItemsPending ? createHeroInventory(Object.keys(EQUIPMENT)) : undefined;
  demoItemsPending = false;
  const hero = world.recruitHero('player', x, z, heroKit(def.id), inventory);
  heroPortraitUrl(def.id);
  return hero;
}

/** `?items=demo` encore a donner au premier Heros recrute de la run. */
let demoItemsPending = false;

/** Sort de Heros en attente de sa cible (fiche : Soin) : clic gauche sur le
 *  Heros ou une unite alliee ; clic droit ou Echap : annule. */
let spellTargeting: { spellId: string; casterId: number } | null = null;

/** Lanceur du sort en attente de cible (le Heros actif au moment du raccourci), s'il est encore debout. */
function spellCaster(): Entity | null {
  const e = spellTargeting ? world.getById(spellTargeting.casterId) : undefined;
  return e?.hero && e.alive ? e : null;
}

/** Vitesse de la camera (Parametres, multiplicateur sauvegarde). */
let cameraSpeed = loadCameraSpeed();

/** Defilement par les bords (2026-11-02, RTS) : curseur a moins de
 *  EDGE_SCROLL_MARGIN px d'un bord DU CANEVAS de jeu (pas d'un panneau
 *  d'interface pose dessus) -> la camera glisse dans cette direction,
 *  diagonales comprises, a EDGE_SCROLL_SPEED px d'ecran par seconde x la
 *  vitesse des Parametres (temps reel : independant du framerate), dans les
 *  limites de la camera (Renderer.pan). Jamais avec une fenetre ouverte
 *  (inventaire, menu, parametres), dans l'editeur, ni souris hors fenetre, ni
 *  fenetre sans le focus (Alt+Tab, 2026-11-14 : sans nouveau mouvement de souris,
 *  le dernier point connu au bord ne fait plus defiler).
 *  2026-11-24 (G71) : mise en mouvement, changement de direction et arret LISSES (render/cameraGlide.ts : la
 *  vitesse rejoint la vitesse visee par un filtre court, integre sur le temps reel de l'image ; avant, elle sautait
 *  de 0 a 900 px/s en une image). Vitesse de croisiere inchangee. Pause, chargement, editeur, fenetre ouverte,
 *  perte du focus, glisser de la camera : mouvement annule AUSSITOT ; curseur sorti du bord ou passe sur le HUD :
 *  arret court (freinage). */
const EDGE_SCROLL_MARGIN = 14;
const EDGE_SCROLL_SPEED = 900;
let edgePointer: { x: number; y: number; overCanvas: boolean } | null = null;
window.addEventListener('mousemove', (e) => {
  edgePointer = { x: e.clientX, y: e.clientY, overCanvas: e.target === canvas };
});
document.documentElement.addEventListener('mouseleave', () => (edgePointer = null));
/** Mouvement lisse du defilement par les bords : une VITESSE seulement, jamais une destination. */
const cameraGlide = new CameraGlide();
window.addEventListener('blur', () => {
  edgePointer = null;
  cameraGlide.stop();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) cameraGlide.stop();
});

/** Fenetre Windows (Tauri) : curseur confine a la fenetre pendant une partie active, libere par
 *  Echap ou en quittant la fenetre, repris au premier clic (ui/desktopWindow.ts). Navigateur : rien. */
const desktopCursor = new DesktopCursorConfinement(() => isBattleTimeRunning() && !inEditorMode && !screens.hasVisibleOverlay());

function updateEdgeScroll(realDt: number): void {
  // Aucun mouvement possible ici : tout elan est annule aussitot (pas de glisse sous un menu, a la pause, pendant
  // le chargement, dans l'editeur, fenetre sans le focus, ni pendant un glisser de la camera, qui reste exact).
  if (!document.hasFocus() || inEditorMode || pauseMenuOpen || loadingScreen.active || heroInventory.isOpen() || hudLayout.isDragging() || hudLayout.isCalibrating() || cameraDrag !== null || !inBattlePhase() || document.querySelector('.screen-overlay--visible')) {
    cameraGlide.stop();
    return;
  }
  // Direction visee : curseur au bord DU CANEVAS ; sur le HUD, hors du bord ou hors de la fenetre : aucune (freinage).
  const m = EDGE_SCROLL_MARGIN;
  const over = edgePointer?.overCanvas ? edgePointer : null;
  const dirX = !over ? 0 : over.x <= m ? 1 : over.x >= innerWidth - 1 - m ? -1 : 0;
  const dirY = !over ? 0 : over.y <= m ? 1 : over.y >= innerHeight - 1 - m ? -1 : 0;
  if (dirX === 0 && dirY === 0 && !cameraGlide.moving) return;
  const speed = EDGE_SCROLL_SPEED * cameraSpeed;
  const { dx, dy } = cameraGlide.step(dirX * speed, dirY * speed, realDt);
  if (dx !== 0 || dy !== 0) renderer.pan(dx, dy);
}

/** Ciblage d'un sort (2026-11-02) : curseur normal entoure d'un petit cercle
 *  jaune qui le suit tant que le joueur cherche sa cible ; masque des la
 *  validation (le retour de cible validee est sous l'unite,
 *  render/spellTargetFeedback.ts). Rendu seulement. */
const spellCursorRing = document.createElement('div');
spellCursorRing.className = 'spell-cursor-ring';
spellCursorRing.hidden = true;
document.body.appendChild(spellCursorRing);
let lastPointer = { x: innerWidth / 2, y: innerHeight / 2 };
window.addEventListener('mousemove', (e) => {
  lastPointer = { x: e.clientX, y: e.clientY };
  if (!spellCursorRing.hidden) placeSpellCursorRing();
});
function placeSpellCursorRing(): void {
  spellCursorRing.style.transform = `translate(${lastPointer.x}px, ${lastPointer.y}px)`;
}

/** Curseur de travail (2026-11-21, demande d'Antoine) : petit marteau (canvas--work-cursor, ui/style.css)
 *  au survol d'un chantier allie que la selection peut poursuivre (Heros hors Tourbillon, Villageois), ou
 *  d'un batiment allie bati et endommage qu'elle peut reparer (canRepair). Memes cibles et memes priorites
 *  que l'ordre du clic droit (issueRightClickOrder : ennemi vise -> attaque ; reparation avant chantier) ;
 *  capacite et etat de la cible seulement, aucune recherche de chemin. Evalue au plus une fois par image,
 *  quand le curseur a bouge, et toutes les WORK_CURSOR_REFRESH_MS (chantier fini, PV qui changent). */
const WORK_CURSOR_REFRESH_MS = 200;
let workCursorKind: 'build' | 'repair' | null = null;
let workCursorAt = -Infinity;
let workCursorPointer = { x: -1, y: -1 };
function updateWorkCursor(now: number): void {
  const moved = lastPointer.x !== workCursorPointer.x || lastPointer.y !== workCursorPointer.y;
  if (!moved && now - workCursorAt < WORK_CURSOR_REFRESH_MS) return;
  workCursorAt = now;
  workCursorPointer = { ...lastPointer };
  const kind = edgePointer?.overCanvas ? workTargetUnderCursor(lastPointer.x, lastPointer.y) : null;
  if (kind === workCursorKind) return;
  workCursorKind = kind;
  canvas.classList.toggle('canvas--work-cursor', kind !== null);
  canvas.dataset['workCursor'] = kind ?? '';
}

function workTargetUnderCursor(clientX: number, clientY: number): 'build' | 'repair' | null {
  if (!canIssueRtsOrder() || inEditorMode || buildingPlacementMode || wallPlacement || spellTargeting || pauseMenuOpen) return null;
  const units = rtsCommandIds().map((id) => world.getById(id)).filter((e): e is Entity => e !== undefined);
  const canBuild = units.some((e) => (e.hero !== null && !e.hero.whirlwind) || e.worker !== null);
  const canFix = units.some((e) => canRepair(e));
  if (!canBuild && !canFix) return null;
  const picked = pickEntityAtScreen(pickableEntities(), clientX, clientY, worldToScreen, (id) => unitViews.getPosition(id));
  if (picked !== null && picked.team !== 'player') return null;
  setRaycasterFromClient(clientX, clientY);
  if (!intersectTerrain(raycaster.ray, groundHit)) return null;
  const x = groundHit.x;
  const z = groundHit.z;
  if (canFix) {
    const building = picked !== null && picked.isBuilding ? picked : battlePlayerBuildingAt(x, z);
    if (building && !building.construction && !building.destructible && building.hp < building.stats.maxHp - 1e-6) return 'repair';
  }
  if (canBuild && (picked !== null && picked.construction ? picked : battleChantierAt(x, z))) return 'build';
  return null;
}

/** Raccourci ou emplacement de sort : le sort du HEROS ACTIF seulement, jamais de tous les Heros
 *  selectionnes (2026-11-21, G63). */
function armSpellTargeting(spellId: string): void {
  const hero = activeHero();
  if (!hero?.alive || !hero.hero?.spells.some((s) => s.id === spellId) || !canIssueRtsOrder()) return;
  if (buildingPlacementMode) cancelBuildingPlacement();
  cancelWallPlacement();
  buildMenu.close();
  // Sort sur soi (Tourbillon, 2026-11-03) : lance aussitot, sans ciblage.
  if (getSpell(spellId).targeting === 'self') {
    cancelSpellTargeting();
    world.issueCommand({ kind: 'cast', entityIds: [hero.id], spellId, targetEntityId: hero.id });
    return;
  }
  spellTargeting = { spellId, casterId: hero.id };
  buildingRotationHint.setText(`${getSpell(spellId).name} (${heroDisplayName(hero)}) : clic sur un Héros (ou son portrait) ou un allié — clic droit ou Échap pour annuler`);
  buildingRotationHint.setVisible(true);
  canvas.classList.add('canvas--spell-target');
  placeSpellCursorRing();
  spellCursorRing.hidden = false;
}

/** Fin du ciblage (annule ou valide) : le cercle du curseur disparait
 *  aussitot, sans animation. */
function cancelSpellTargeting(): void {
  if (!spellTargeting) return;
  spellTargeting = null;
  buildingRotationHint.setVisible(false);
  canvas.classList.remove('canvas--spell-target');
  spellCursorRing.hidden = true;
}

/** Clic gauche pendant le ciblage : ordre `cast` sur l'unite alliee (ou le
 *  Heros) sous le curseur ; ailleurs, le ciblage reste arme. */
function useSpellOnClick(event: MouseEvent): void {
  const hero = spellCaster();
  const spellId = spellTargeting!.spellId;
  if (!hero?.alive || !canIssueRtsOrder()) {
    cancelSpellTargeting();
    return;
  }
  const picked = pickEntityAtScreen(pickableEntities().filter((e) => !e.isBuilding), event.clientX, event.clientY, worldToScreen, (id) => unitViews.getPosition(id));
  if (!picked || picked.team !== 'player' || !picked.alive) {
    waveIndicator.flash('Cible invalide : le Héros ou une unité alliée');
    return;
  }
  world.issueCommand({ kind: 'cast', entityIds: [hero.id], spellId, targetEntityId: picked.id });
  cancelSpellTargeting();
}

/** Bouton Construire (bas a droite) : panneau des batiments, Villageois ou Heros selectionne. */
const buildMenu = new BuildMenu(toggleBuildMenu, (buildingId) => {
  cancelSpellTargeting();
  requestPlaceBuilding(buildingId);
});

/** Reperes des batiments allies sur la minimap (2026-12-05, minimap validee par Antoine, patch 02-minimap adapte) :
 *  aux deux paliers rapproches, dans l'emprise orientee du batiment des que la place le permet. Deux epees croisees
 *  pour l'armee, un bouclier pour la defense (memes groupes que le menu Construire) ; quatre ailes reservees au
 *  Moulin, pas encore dans le jeu (`mill`). Les autres batiments n'ont pas de symbole. */
const MINIMAP_ARMY_BUILDINGS: readonly string[] = ['barracks', 'archery', 'stables', 'tavern', 'shrine', 'church'];
const MINIMAP_DEFENSE_BUILDINGS: readonly string[] = ['tower', 'ballista'];
function buildingMark(id: string): BuildingMark | undefined {
  if (MINIMAP_ARMY_BUILDINGS.includes(id)) return 'swords';
  if (MINIMAP_DEFENSE_BUILDINGS.includes(id)) return 'shield';
  return id === 'mill' ? 'mill' : undefined;
}
/** Minimap (2026-11-20, ui/minimap.ts) : bas a droite, Survie seulement. Elle lit la visibilite de jeu
 *  (FogOfWar.state, la meme que l'affichage et la selection des ennemis), jamais le brouillard affiche. */
const minimap = new Minimap(minimapFrame, (x, z) => {
  // Clic ou glisser : la camera va au point, zoom et orientation conserves ; le suivi du Heros est
  // lache ; la selection n'est jamais touchee. Tout elan du defilement est annule (la camera reste au point).
  heroCameraLock = false;
  heroCameraLastTarget = null;
  cameraGlide.stop();
  renderer.setViewState({ ...renderer.getViewState(), targetX: x, targetZ: z });
});
const minimapTerrains = new WeakMap<MapDef, MinimapTerrain>();
/** Terrain de la minimap pour `map`, calcule une fois par carte. */
function minimapTerrainOf(map: MapDef): MinimapTerrain {
  let terrain = minimapTerrains.get(map);
  if (!terrain) {
    terrain = buildMinimapTerrain(map, board.pathMask?.hidden);
    minimapTerrains.set(map, terrain);
  }
  return terrain;
}
const minimapCorner = new THREE.Vector3();
const minimapForward = new THREE.Vector3();
function minimapPlot(obstacle: ObstacleDef) {
  if (obstacle.footprint) return obstacle.footprint;
  const c = obstacleCenter(obstacle);
  return makeOrientedBox(c.x, c.z, obstacle.tilesX, obstacle.tilesZ, obstacle.rotationY ?? 0);
}
/** Contenu de la minimap a cet instant (appele par elle quand un dessin est du, ~10 fois par
 *  seconde) : reperes du joueur, ennemis sur une case VISIBLE seulement (hiddenByFog : etat de la
 *  grille a l'instant, sans le delai du brouillard affiche), sol vu par la camera. */
function minimapFrame(): MinimapFrame {
  const dots: MinimapDot[] = [];
  for (const e of world.entities) {
    if (!e.alive || !e.unitId || e.destructible) continue;
    if (e.team === 'player') {
      if (e.wall) {
        dots.push({ x: e.x, z: e.z, kind: 'wall', line: e.wall, doorOpen: e.wall.door?.open });
      } else if (e.isBuilding) {
        const o = e.footprintObstacle;
        const plots = o?.court ? o.court.parts.map(minimapPlot) : o ? [minimapPlot(o)] : undefined;
        dots.push({ x: e.x, z: e.z, kind: e.unitId === 'townhall' ? 'townhall' : 'building', plots, mark: buildingMark(e.unitId) });
      } else {
        dots.push({ x: e.x, z: e.z, kind: e.hero ? 'hero' : e.worker ? 'worker' : 'unit' });
      }
    }
    else if (!hiddenByFog(e)) dots.push({ x: e.x, z: e.z, kind: e.isBuilding ? 'enemyBuilding' : 'enemy' });
  }
  // Quatre coins de l'ecran projetes sur le sol (y = 0) le long de la direction de vue.
  const camera = renderer.camera;
  camera.getWorldDirection(minimapForward);
  const view: { x: number; z: number }[] = [];
  if (Math.abs(minimapForward.y) > 1e-4) {
    for (const [nx, ny] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) {
      minimapCorner.set(nx, ny, -1).unproject(camera);
      const t = -minimapCorner.y / minimapForward.y;
      view.push({ x: minimapCorner.x + minimapForward.x * t, z: minimapCorner.z + minimapForward.z * t });
    }
  }
  const target = renderer.getViewState();
  // Camps neutres : seulement ceux que le joueur a DECOUVERTS (meme regle que l'annonce « camp decouvert ») ; sans
  // brouillard, tous.
  const fogOn = fogActive();
  const camps = world.camps.filter((c) => !fogOn || discoveredCamps.has(c.id)).map((c) => ({ x: c.x, z: c.z, cleared: c.state === 'cleared' }));
  return { fog: fogOn ? fogOfWar : null, paths: board.pathMask?.cartographicField, dots, camps, view: view.length === 4 ? view : null, focus: { x: target.targetX, z: target.targetZ } };
}

/** HUD (ui/hudLayout.ts) : un bloc par element du HUD ; layout officiel
 *  (ui/hudDefaultLayout.ts), reglages locaux eventuels, outil de calibration
 *  (MAJ + glisser) seulement une fois deverrouille dans les Parametres. */
const hudLayout = new HudLayout(
  (
    [
      // HUD V1 (2026-11-22) : un seul bloc Heros (cartes, action en cours, sorts, inventaire), la barre
      // Construire, la minimap, puis le bandeau superieur (ville, vague, economie). Identifiants NOUVEAUX pour
      // les blocs refondus : un ancien reglage local (ui/hudDefaultLayout.ts, HUD_OBSOLETE_BLOCKS) ne s'y
      // applique pas.
      ['heroBlock', 'Héros', '.hero-block'],
      ['buildBar', 'Construire', '.build-menu', '.build-menu-button'],
      ['minimap', 'Minimap', '.minimap'],
      ['economy', 'Économie', '.economy-hud'],
      ['waveBar', 'Vague', '.wave-indicator'],
      ['town', 'Hôtel de ville', '.town-xp'],
    ] as const
  ).flatMap(([id, label, selector, handle]: readonly [string, string, string, string?]) => {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) return [];
    const handleEl = handle ? document.querySelector<HTMLElement>(handle) ?? undefined : undefined;
    // Taille (PROVISOIRE) : echelle uniforme pour tous les blocs.
    const resize: HudResize = { mode: 'scale' };
    return [{ id, label, element, resize, ...(handleEl ? { handle: handleEl } : {}) }];
  }),
  currentHudLayoutSave(),
  saveHudLayout,
  { grid: loadHudGrid(), saveGrid: saveHudGrid, unlocked: loadHudUnlocked(), saveUnlocked: saveHudUnlocked, defaults: officialHudLayout },
);

/** Reglages locaux de la disposition du HUD, sans ceux des blocs de l'ancienne disposition (HUD V1) : seules les
 *  preferences concernees sont retirees, une fois ; minimap et economie gardent les leurs. */
function currentHudLayoutSave(): ReturnType<typeof loadHudLayout> {
  const saved = loadHudLayout();
  const obsolete = HUD_OBSOLETE_BLOCKS.filter((id) => id in saved);
  if (obsolete.length === 0) return saved;
  for (const id of obsolete) delete saved[id];
  saveHudLayout(saved);
  return saved;
}

function toggleBuildMenu(): void {
  if (buildMenu.isOpen()) {
    buildMenu.close();
    return;
  }
  // Un Heros ou un Villageois selectionne construit (G46, G47).
  if (builderIds().length === 0) return;
  buildMenu.open(buildMenuGroups());
}

// --- Equipement du Heros (2026-11-02, run/heroEquipment.ts) -----------------

/** Action sur l'inventaire du Heros ACTIF (glisser-deposer, console) : chaque
 *  Heros a son propre sac (2026-11-21, G63) ; appliquee par la simulation au
 *  prochain pas fixe (sim/inventory.ts) ; stats et visuel suivent. */
function heroInventoryAction(action: InventoryAction): void {
  const hero = activeHero();
  if (hero?.hero) world.queueInventoryAction(hero.id, action);
  heroInventoryRefreshAt = 0;
}

/** Inventaire du Heros actif (sac vide sans Heros recrute). */
function heroInventoryState(): HeroInventory {
  return activeHero()?.hero?.inventory ?? createHeroInventory();
}

/** Equipe le premier exemplaire de `itemId` du sac (console). */
function equipHeroItem(itemId: string): boolean {
  const from = heroInventoryState().slots.findIndex((s) => s?.kind === 'item' && s.itemId === itemId);
  if (from >= 0) heroInventoryAction({ type: 'equip', from });
  return from >= 0;
}

/** Acces developpeur (console) : `arrowItems.give('ember_blade')`,
 *  `arrowItems.equip(...)`, `arrowItems.unequip('mainHand')`, `arrowItems.list()`
 *  (`inventory.items` : equipements du sac, `inventory.equipped`). */
(window as unknown as Record<string, unknown>)['arrowItems'] = {
  give: (itemId: string) => heroInventoryAction({ type: 'add', itemId }),
  equip: equipHeroItem,
  unequip: (slot: EquipmentSlot) => heroInventoryAction({ type: 'unequip', slot }),
  move: (from: number, to: number) => heroInventoryAction({ type: 'move', from, to }),
  list: () => {
    const inventory = heroInventoryState();
    return { catalogue: Object.keys(EQUIPMENT), inventory: { ...inventory, items: inventoryItems(inventory) } };
  },
};

/** Acces developpeur (console, tests) : stock utilisable de la run
 *  (`arrowEconomy.stock()`, `arrowEconomy.set({ gold: 0 })`) ; ce que le
 *  Heros porte reste dans son inventaire (`arrowItems.list()`). */
/** Acces developpeur (console, tests) : etat des vagues de la Survie. `arrowWaves.hurry()` ramene le
 *  compte a rebours de la prochaine vague a zero (elle part au prochain pas, par le chemin normal). */
(window as unknown as Record<string, unknown>)['arrowWaves'] = {
  state: () => ({ wave: currentRun.waveNumber, active: survivalWaveActive, nextInTicks: survivalNextWaveTick === null ? null : survivalNextWaveTick - world.tick, pendingGroups: world.pendingEnemyGroups(), blockedGroup: world.blockedReinforcementGroup }),
  hurry: () => { if (survivalNextWaveTick !== null) survivalNextWaveTick = world.tick; },
};
// Apercu de la survie dans l'editeur (2026-11-18) : etat et carte apercue, lecture seule (tests).
(window as unknown as Record<string, unknown>)['arrowPreview'] = {
  open: () => survivalPreview !== null,
  busy: () => survivalPreviewBusy,
  state: () => (survivalPreview ? { seed: survivalPreview.seed, area: survivalPreview.area, richness: { ...survivalPreview.richness }, link: survivalGameLink(survivalPreview.seed, survivalPreview.area, survivalPreview.richness), buildMs: Math.round(survivalPreview.buildMs), timeScale: loop.timeScale, editing: editorState !== null } : null),
  map: () => survivalPreview?.map ?? null,
  /** Unites et batiments du depart dessines par l'apercu (`startUnit`, `startBuilding`), tries : comparaison avec
   *  les entites d'une nouvelle partie (2026-11-21, G63 : aucun Heros). */
  start: () => {
    if (!survivalPreview) return null;
    const units: string[] = [];
    const buildings: string[] = [];
    survivalPreview.overlay.traverse((o) => {
      if (typeof o.userData['startUnit'] === 'string') units.push(o.userData['startUnit']);
      if (typeof o.userData['startBuilding'] === 'string') buildings.push(o.userData['startBuilding']);
    });
    return { units: units.sort(), buildings: buildings.sort() };
  },
  /** Instances de decor masquees (echelle nulle) : du plateau de l'apercu, ou du plateau du jeu. */
  hiddenDecor: (which: 'apercu' | 'jeu') => {
    const decor = which === 'apercu' ? survivalPreview?.board.decor : board.decor;
    if (!decor) return null;
    const m = new THREE.Matrix4();
    let hidden = 0, total = 0;
    decor.group.traverse((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (!mesh.isInstancedMesh) return;
      for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); total++; if (m.elements[0] === 0 && m.elements[5] === 0) hidden++; }
    });
    // Integration G84 : les dalles des gues remplacees par les pierres du gue (InstancedDecor.setMasked) sont masquees
    // a dessein, brouillard ou non : elles ne comptent pas parmi les decors caches.
    const masked = decor.maskedCount();
    return { hidden: hidden - masked, total, masked };
  },
  /** Decor instancie le plus proche de (x, z) : revele par le brouillard, retire (2026-11-22, G64 : buissons de baies,
   *  tests) ; null sans decor a cet endroit. */
  decorAt: (which: 'apercu' | 'jeu', x: number, z: number) => (which === 'apercu' ? survivalPreview?.board.decor : board.decor)?.stateAt(x, z) ?? null,
};
/** Acces developpeur (console, tests ; 2026-11-21, G63) : progression de la ville. `arrowTown.grantXp(n)`
 *  ajoute n points tout de suite (World.addTownXp : memes montees de niveau, suivies par tous les Heros) ;
 *  outil seulement, aucune source d'experience du jeu. */
(window as unknown as Record<string, unknown>)['arrowTown'] = {
  state: () => ({ ...world.town }),
  grantXp: (amount: number) => world.addTownXp(amount),
};
/** Acces developpeur (console, tests ; 2026-11-21, G63) : Heros du joueur et Heros actif de l'interface.
 *  `arrowHeroes.create(x?, z?)` cree un Paladin au niveau de la ville, SANS passer par l'Auberge ni payer :
 *  preparation explicite des tests d'une mecanique de Heros. Sans position : l'ancienne place du Heros de
 *  depart (computeArmyFormation, camp de depart). Hors de la limite d'un seul Heros (2026-12-05, MAX_HEROES) : les
 *  tests de l'interface a plusieurs Heros (scenarios de l'editeur) s'en servent. */
(window as unknown as Record<string, unknown>)['arrowHeroes'] = {
  list: () => playerHeroes().map((e) => ({ id: e.id, name: heroDisplayName(e), alive: e.alive, level: e.hero!.level, hp: e.hp, mana: e.hero!.mana, deaths: e.hero!.deaths, respawnIn: e.hero!.respawnTimer, items: inventoryItems(e.hero!.inventory).length })),
  activeId: () => activeHeroId,
  create: (x?: number, z?: number) => {
    const slot = computeArmyFormation([HERO_UNIT_ID], currentMap)[0] ?? currentRun.ballistaPosition ?? { x: 0, z: 0 };
    const hero = createPlayerHero(HERO_UNIT_ID, x ?? slot.x, z ?? slot.z);
    holdPlayerUnitsInGuard([hero.id]);
    return hero.id;
  },
};
(window as unknown as Record<string, unknown>)['arrowInspection'] = {
  // Archers de la Tour (2026-12-04) : nombre par Tour et relevé des lachers (controles).
  towerArchers: () => towerArchers.inspect(),
  // Anneaux des drapeaux de ralliement (2026-12-05, clignotement a la pose).
  rallyRings: () => rallyMarkers.inspect(),
  // Nova de l'Hotel de ville (2026-12-05) : etat, et rang visuel retenu en attendant qu'elle couvre le batiment.
  nova: () => ({ novas: townNova.inspect(), retenus: Object.fromEntries(atelierRankHolds), ondes: townLevelVfx.activeCount() }),
  /** Debris des batiments detruits (2026-12-05) : tas presents. */
  debris: () => buildingDebris.inspect(),
  /** Chenes de lisiere (2026-12-05, render/oaks.ts) : composition de la carte (arbres par modele, arbres rares). */
  chenes: () => ({ actifs: OAKS_ON, arbres: oakStats.trees, parModele: Object.fromEntries(OAK_MODELS.map((m, i) => [m.id, oakStats.byModel[i]])), lisieres: oakStats.edge, trouees: oakStats.gap, creux: oakStats.hollow, orages: oakStats.storm, ms: oakStats.ms }),
  // Controle image par image de la nova : la retenir (elle n'avance plus seule), puis l'avancer de `dt` secondes.
  novaTenir: (on: boolean) => { townNova.held = on; },
  novaAvancer: (dt: number) => townNova.advance(dt),
  // Unites selectionnees (2026-12-05, controle des compteurs Villageois / Militaires).
  selection: () => [...battleSelection.ids],
  primary: () => battleInspectedEntityId,
  group: () => [...battleInspectedGroupIds],
  placing: () => buildingPlacementMode?.buildingId ?? null,
  // Angle de la pose en cours, en degres (2026-12-05, ecart au hasard), null hors pose.
  placingAngle: () => (buildingPlacementMode ? Math.round((buildingPlacementMode.rotationY * 180) / Math.PI) : null),
  // Trace de mur en cours (2026-12-04, controle du menu Construire) : type et porte, ou null.
  wallPlacing: () => (wallPlacement ? { wallType: wallPlacement.wallType, gate: wallPlacement.gate } : null),
  builders: () => builderIds(),
};
(window as unknown as Record<string, unknown>)['arrowEconomy'] = {
  stock: () => ({ food: currentRun.resources.food, wood: currentRun.resources.wood, stone: currentRun.resources.stone, gold: currentRun.gold }),
  set: (s: { food?: number; wood?: number; stone?: number; gold?: number }) => {
    if (s.food !== undefined) currentRun.resources.food = s.food;
    if (s.wood !== undefined) currentRun.resources.wood = s.wood;
    if (s.stone !== undefined) currentRun.resources.stone = s.stone;
    if (s.gold !== undefined) currentRun.gold = s.gold;
  },
};

/** `?items=demo` : les items de demonstration dans le sac au lancement (test). */
const demoItems = survivalUrl.get('items') === 'demo';
/** `?loot=demo` : les memes items poses au sol autour de la Baliste. */
const demoLoot = survivalUrl.get('loot') === 'demo';

/** Inventaire du Heros actif : ouvert seulement en Survie, avec un Heros recrute (sans Heros, I ne fait
 *  rien). */
function toggleHeroInventory(): void {
  if (heroInventory.isOpen()) {
    heroInventory.close();
    return;
  }
  const info = heroSheet();
  if (info) heroInventory.open(info);
}

/** Feuille du Heros actif (inventaire), null sans Heros ou hors de la Survie en cours. Niveau et
 *  experience : ceux de la ville. */
function heroSheet(): ReturnType<typeof heroSheetInfo> | null {
  const hero = activeHero();
  if (!hero?.hero || !inBattlePhase() || inTestMode) return null;
  const next = HERO_LEVELS.find((l) => l.level === world.town.level + 1);
  return { ...heroSheetInfo(hero, heroDisplayName(hero), next ? next.xp : null), gold: currentRun.gold };
}

/** Emprise au sol de l'anneau d'un batiment (2026-11-23, regle unique : selection, survol, cible d'ordre) :
 *  piece de palissade, sa longueur ; batiment pose librement, son rectangle oriente ; sinon son rectangle de
 *  cases ; Baliste et entite sans emprise : un cercle. */
function buildingRingFootprint(entity: Entity): { x: number; z: number; shape: RingShape; rotationY: number } {
  const f = entity.footprintObstacle;
  if (entity.unitId === 'ballista') return { x: entity.x, z: entity.z, shape: circleShape(BALLISTA_TOWER_FOOTPRINT * 0.7), rotationY: 0 };
  if (f?.line) {
    const { ax, az, bx, bz, halfWidth } = f.line;
    const length = Math.hypot(bx - ax, bz - az) || 1;
    return { x: (ax + bx) / 2, z: (az + bz) / 2, shape: boxShape(length / 2, halfWidth, 0.2), rotationY: Math.atan2(-(bz - az) / length, (bx - ax) / length) };
  }
  if (f?.footprint) return { x: f.footprint.x, z: f.footprint.z, shape: boxShape(f.footprint.halfW, f.footprint.halfD), rotationY: Math.atan2(f.footprint.sin, f.footprint.cos) };
  if (f) return { x: entity.x, z: entity.z, shape: boxShape(f.tilesX / 2, f.tilesZ / 2), rotationY: 0 };
  return { x: entity.x, z: entity.z, shape: circleShape(entity.stats.radius + 0.3), rotationY: 0 };
}

/** Anneau de cible d'ordre du batiment `entity` (reparation), null s'il n'existe plus. */
function buildingOrderTarget(entity: Entity | undefined): OrderRingTarget | null {
  return entity?.alive ? buildingRingFootprint(entity) : null;
}

/** Etiquette de la source selectionnee ou visee (« Arbre — 75 bois ») ; nom et classe historiques (petits tas,
 *  retires le 2026-11-23). */
const pileLabel = new WorldLabel('pile-label');
/** Source de ressource SELECTIONNEE (2026-11-02, demande d'Antoine) : arbre, gisement ou buisson (id de
 *  World.resourceNodes), au CLIC GAUCHE seulement ; anneau de selection (ton objet) et ce qu'elle contient dans
 *  l'etiquette des tas. Exclusive de la selection d'unites. */
let selectedResourceNodeId: number | null = null;
/** CIBLE DE RECOLTE des unites selectionnees (2026-11-23, decision d'Antoine) : source visee par leur ordre de
 *  recolte au CLIC DROIT. Ce n'est PAS une selection : la selection principale (les unites) est inchangee ; c'est
 *  une indication de cible — anneau JAUNE (ton des ordres, harvestOrderRing) et etiquette du contenu — tant qu'une
 *  unite selectionnee travaille cette source (recolte, ou depot avec retour vers elle). Avant, le clic droit
 *  ecrivait la source dans selectedResourceNodeId : meme etat et meme anneau qu'une selection. */
let harvestTargetNodeId: number | null = null;
/** Pas de simulation du dernier clic droit de recolte : l'ordre n'est applique qu'au pas suivant. */
let harvestTargetTick = 0;
/** Source selectionnee encore valide a cette image (updateHeroUi), null sinon : son anneau de selection. */
let shownResourceNode: ResourceNode | null = null;
/** Anneau jaune de la source visee par un ordre de recolte MANUEL : bref pulse a l'acceptation, fixe tant
 *  qu'elle reste la cible de recolte des unites selectionnees (harvestTargetNodeId). Pas une selection. */
const harvestOrderRing = new OrderTargetRing();
renderer.scene.add(harvestOrderRing.mesh);
/**
 * ANNEAUX DES OBJETS FIXES (2026-11-23, style commun render/groundRing.ts). Quatre notions distinctes :
 *  - SELECTION reelle du joueur (clic gauche) : anneau stable, flash a l'activation — unites
 *    (battleSelection), unites adverses inspectees (battleEnemyInspection), batiments inspectes, source ou tas
 *    selectionnes (selectedObjectRings) ;
 *  - SURVOL : anneau leger sous le curseur (hoverUnitRing, hoverObjectRings), memes regles de pointage que le
 *    clic gauche (pickBattleObject) ;
 *  - CIBLE D'UN ORDRE manuel : jaune — source visee par l'ordre de recolte des unites selectionnees
 *    (harvestTargetNodeId, harvestOrderRing : indication de cible, jamais une selection), tas vise, reparation
 *    (buildingOrderRing), attaque (attackOrderFeedback), sort (spellTargetFeedback) ; aucun pour un depot ;
 *  - RETOUR D'UNE ACTION : bref pulse des memes anneaux jaunes.
 * Un comportement automatique (depot d'un Villageois, source choisie seule) n'allume aucun anneau.
 */
const selectedObjectRings = new StaticRings('selected');
renderer.scene.add(selectedObjectRings.group);
/** Cercle de PORTEE des batiments selectionnes qui tirent (2026-12-04, demande d'Antoine : « lors de la selection d'un
 *  batiment qui a une range d'attaque, afficher sa portee ») : Tour, Baliste ; le cercle de la pose
 *  (buildingAttackRangeTiles, centre sur le batiment), sans le flash de selection. */
const selectedRangeRings = new StaticRings('selected');
renderer.scene.add(selectedRangeRings.group);
const hoverObjectRings = new StaticRings('hover');
renderer.scene.add(hoverObjectRings.group);
const hoverUnitRing = createUnitSelectionRing('player', 'hover');
hoverUnitRing.visible = false;
renderer.scene.add(hoverUnitRing);
let buildMenuRefreshAt = 0;
let heroInventoryRefreshAt = 0;

/** Une frame : bouton Construire (actif si le Heros est selectionne),
 *  ciblage d'un sort encore valide, tas selectionne et son etiquette. */
function updateHeroUi(): void {
  const survival = inBattlePhase() && !inTestMode;
  // Construire (2026-11-05, G46) : un Villageois ou un Heros commande (un
  // Villageois selectionne construit avec les memes regles que le Heros).
  const builderSelected = builderIds().length > 0;
  buildMenu.setEnabled(survival && builderSelected, 'Sélectionnez un Villageois ou un Héros pour construire');
  if (buildMenu.isOpen() && performance.now() >= buildMenuRefreshAt) {
    buildMenuRefreshAt = performance.now() + 250;
    buildMenu.refresh(buildMenuGroups());
  }
  updateActiveHero();
  if (spellTargeting && (!spellCaster() || !inBattlePhase())) cancelSpellTargeting();
  // Equipement visible (objets tenus) : vue de chaque Heros, sans effet si rien n'a change.
  for (const hero of playerHeroes()) {
    const heroView = unitViews.getView(hero.id);
    if (heroView) applyHeroEquipmentVisual(heroView, equippedHandVisuals(hero.hero!.inventory));
  }
  if (heroInventory.isOpen() && performance.now() >= heroInventoryRefreshAt) {
    heroInventoryRefreshAt = performance.now() + 250;
    const sheet = heroSheet();
    if (sheet) heroInventory.update(sheet);
    else heroInventory.close();
  }
  // Source (arbre, rocher) : retiree si epuisee ou hors bataille ; une
  // nouvelle selection d'unites la retire aussi (setBattleSelection), mais pas
  // l'ordre donne au Heros deja selectionne (clic droit).
  const source = selectedResourceNodeId !== null ? world.resourceNodes.get(selectedResourceNodeId) : undefined;
  // Quantite restante ; absente : inepuisable (rocher).
  const sourceLeft = source ? world.resourceNodeAmounts.get(source.id) : undefined;
  if (!source || (sourceLeft !== undefined && sourceLeft <= 0) || !inBattlePhase()) selectedResourceNodeId = null;
  const shownSource = selectedResourceNodeId !== null ? source : undefined;
  shownResourceNode = shownSource ?? null;
  // Cible de recolte (clic droit) : gardee tant qu'une unite SELECTIONNEE travaille cette source ; retiree si la
  // source est epuisee, si la selection change (setBattleSelection) ou si plus aucune unite selectionnee n'y
  // travaille (autre ordre, report vers une autre source). Jamais ecrite dans la selection.
  const target = harvestTargetNodeId !== null ? world.resourceNodes.get(harvestTargetNodeId) : undefined;
  const targetLeft = target ? world.resourceNodeAmounts.get(target.id) : undefined;
  const worked = (id: number): boolean => {
    const e = world.getById(id);
    if (!e || !e.alive) return false;
    const back = e.cargo?.returnTo ?? null;
    return (e.order.type === 'harvest' && e.order.nodeId === harvestTargetNodeId) || (e.order.type === 'deposit' && back?.kind === 'node' && back.nodeId === harvestTargetNodeId);
  };
  if (!target || (targetLeft !== undefined && targetLeft <= 0) || !inBattlePhase() || (world.tick > harvestTargetTick + 1 && !battleSelection.ids.some(worked))) harvestTargetNodeId = null;
  const targetSource = harvestTargetNodeId !== null ? target : undefined;
  harvestOrderRing.setTarget(targetSource ? { x: targetSource.x, z: targetSource.z, shape: circleShape(resourceRingRadius(targetSource)) } : null);
  // Animation (pulse d'un ordre de recolte accepte) : dans la boucle de rendu,
  // avec le temps reel, juste apres cette mise a jour.
  const labelled = shownSource ?? targetSource;
  if (labelled) {
    const at = worldToScreen(labelled.x, labelled.z);
    const labelledLeft = shownSource ? sourceLeft : targetLeft;
    // Source sans quantite (champ d'une Ferme, 2026-11-30) : inepuisable.
    pileLabel.show(`${harvestNodeName(labelled)} — ${labelledLeft === undefined ? 'sans limite' : `${labelledLeft} ${HARVEST_NODE_KINDS[labelled.resource].unit}`}`, at.x, at.y - 22);
  } else {
    pileLabel.hide();
  }
}

/** Rayon de l'anneau d'une source : emprise d'un arbre (arbre isole,
 *  bosquet) plus un peu de marge ; rocher : rayon fixe. */
function resourceRingRadius(source: ResourceNode): number {
  const b = source.block;
  // Gisement agrandi (G72) : l'anneau entoure le rocher, marge comprise.
  return b ? Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + (b.pad ?? 0) + 0.3 : 0.9;
}

// --- Camera : suivi du Heros (2026-11-02) ----------------------------------

/** Camera suivant le Heros, et dernier point vise par ce suivi. Actif des le
 *  lancement d'une run (le Heros est l'avatar du joueur) ; un deplacement
 *  MANUEL de la camera (bords, glisser : cible differente de celle posee par
 *  le suivi) le lache, la camera reste alors libre ; le portrait le rend
 *  (followHero). 2026-11-20 : Espace centre sur l'Hotel de ville et lache le suivi. */
let heroCameraLock = false;
let heroCameraLastTarget: { x: number; z: number } | null = null;
/** Heros suivi par la camera (portrait clique), null : aucun (2026-11-21, G63 : plus de suivi automatique au
 *  lancement, aucun Heros n'existe encore ; un Heros recrute ne deplace jamais la camera). */
let heroCameraHeroId: number | null = null;

/** Position rendue du Heros suivi (debout), null sinon. */
function heroCameraPoint(): { x: number; z: number } | null {
  const hero = heroCameraHeroId !== null ? world.getById(heroCameraHeroId) : undefined;
  return hero?.hero && hero.alive ? (unitViews.getPosition(hero.id) ?? { x: hero.x, z: hero.z }) : null;
}

/** Espace en partie (2026-11-20) : camera centree sur l'Hotel de ville vivant du joueur, sinon sur le
 *  centre initial du camp (point « Baliste » de la carte). Zoom, pivot et inclinaison conserves ;
 *  selection inchangee ; le suivi du Heros est lache (aucun suivi permanent de la ville). */
function centerCameraOnTown(): void {
  const hall = world.entities.find((e) => e.alive && e.team === 'player' && e.unitId === 'townhall');
  const point = hall ?? (usesHeroRtsRules(currentMap) ? currentMap.ballista : undefined) ?? currentRun.ballistaPosition;
  if (!point) return;
  heroCameraLock = false;
  heroCameraLastTarget = null;
  cameraGlide.stop();
  renderer.setViewState({ ...renderer.getViewState(), targetX: point.x, targetZ: point.z });
}

/** Compteur d'unites de la ligne economique (2026-12-05) dont `e` fait partie : Villageois (travailleur) ou militaire
 *  (ni travailleur, ni Heros, ni batiment, ni objet destructible) ; null sinon. Unites vivantes du joueur seulement. */
function unitCounterKindOf(e: Entity): UnitCounterKind | null {
  if (!e.alive || e.team !== 'player' || e.isBuilding || e.destructible !== null || e.hero) return null;
  return e.worker ? 'villagers' : 'military';
}

/** Derniere unite choisie par un compteur : le clic suivant en prend une autre quand il y en a plusieurs. */
let lastPickedUnitId: number | null = null;

/** Clic sur un compteur d'unites (2026-12-05, demande d'Antoine ; son choix : selectionner et centrer) : une unite de
 *  ce type prise au hasard (jamais la meme deux fois de suite quand il y en a plusieurs) devient la selection, et la
 *  camera se centre sur elle (zoom, pivot et inclinaison gardes ; suivi du Heros lache, comme Espace). Hasard de
 *  l'interface (Math.random), jamais de la simulation. */
function pickRandomUnit(kind: UnitCounterKind): void {
  if (inEditorMode || !inBattlePhase()) return;
  const candidates = world.entities.filter((e) => unitCounterKindOf(e) === kind);
  if (candidates.length === 0) return;
  const pool = candidates.length > 1 ? candidates.filter((e) => e.id !== lastPickedUnitId) : candidates;
  const unit = pool[Math.floor(Math.random() * pool.length)]!;
  lastPickedUnitId = unit.id;
  setBattleSelection([unit.id]);
  entityInfoSelectionKey = '';
  const at = unitViews.getPosition(unit.id) ?? { x: unit.x, z: unit.z };
  heroCameraLock = false;
  heroCameraLastTarget = null;
  cameraGlide.stop();
  renderer.setViewState({ ...renderer.getViewState(), targetX: at.x, targetZ: at.z });
}

/** Retour au Heros `heroId` : camera centree sur lui et suivi actif, et ce Heros devient
 *  la selection (portrait ; plus Espace depuis le 2026-11-20, plus le lancement depuis le
 *  2026-11-21). La selection reste ensuite libre (2026-11-05, G47) : rien ne la lui rend
 *  apres une commande. */
function followHero(heroId: number): void {
  const hero = world.getById(heroId);
  if (!hero?.hero || !hero.alive) return;
  setBattleSelection([hero.id]);
  heroCameraHeroId = hero.id;
  heroCameraLock = true;
  heroCameraLastTarget = null;
  cameraGlide.stop();
  updateHeroCameraLock();
}

/** Une frame de suivi du Heros ; lache le suivi si la camera a ete deplacee
 *  a la main depuis la frame precedente. */
function updateHeroCameraLock(): void {
  if (!heroCameraLock) return;
  const view = renderer.getViewState();
  if (heroCameraLastTarget && Math.hypot(view.targetX - heroCameraLastTarget.x, view.targetZ - heroCameraLastTarget.z) > 0.05) {
    heroCameraLock = false;
    heroCameraLastTarget = null;
    return;
  }
  const point = heroCameraPoint();
  if (!point) return;
  renderer.setViewState({ ...view, targetX: point.x, targetZ: point.z });
  // Cible REELLEMENT posee (bornee aux limites de la camera) : pres d'un bord,
  // l'ecart avec le Heros n'est pas un deplacement manuel.
  const placed = renderer.getViewState();
  heroCameraLastTarget = { x: placed.targetX, z: placed.targetZ };
}

// --- Survie en temps reel continu (2026-11-01) -------------------------------

/** Tick de simulation de la prochaine vague (compte a rebours), null pendant
 *  une vague ; vrai tant qu'une vague est en cours. */
let survivalNextWaveTick: number | null = null;
let survivalWaveActive = false;
/** Numero de la DERNIERE vague lancee (0 avant la vague 1) ; currentRun.waveNumber est celui de la PROCHAINE
 *  (2026-11-30, vagues en file d'attente : la suivante est programmee des le lancement). */
let lastLaunchedWave = 0;
/** Vague dont les ennemis sont au combat (stats des renforts sans etiquette, niveau d'une unite ennemie produite) :
 *  la derniere lancee, la vague 1 avant tout lancement. */
function waveInProgress(): number {
  return Math.max(1, lastLaunchedWave);
}

/** Lancement d'une run : directement en jeu, sans preparation ni bouton de
 *  lancement. HUD de jeu affiche, monde cree (startSurvivalWorld), la
 *  simulation tourne ; la premiere vague suit un compte a rebours (choix
 *  d'Antoine, 120 s). */
function startSurvivalRealtime(): void {
  screens.hideAll();
  waveIndicator.setVisible(true);
  heroHud.setVisible(true); actionProgressBar.setVisible(true);
  // Ligne economique (stock utilisable, population) en haut a droite.
  economyHud.setVisible(true);
  buildMenu.setVisible(true);
  startSurvivalWorld();
  minimap.setVisible(usesHeroRtsRules(currentMap));
  // `?loot=demo` : les items de demonstration au sol autour de la Baliste (test du butin).
  const ballista = world.entities.find((e) => e.alive && e.team === 'player' && e.unitId === 'ballista');
  if (demoLoot && ballista) Object.keys(EQUIPMENT).forEach((itemId, i, all) => {
    const a = (i / all.length) * Math.PI * 2 + 0.4;
    world.dropItem(itemId, ballista.x + Math.cos(a) * 4.2, ballista.z + Math.sin(a) * 4.2);
  });
  // Vagues : sans cible, les ennemis marchent vers le coeur du camp par le terrain (sim/systems/movement.ts,
  // marchToGoal) et n'apparaissent que sur des cases reliees a lui. Coeur du camp (2026-12-01, decision d'Antoine) :
  // l'Hotel de ville, condition de defaite ; a defaut, la Baliste.
  const heart = world.entities.find((e) => e.alive && e.team === 'player' && e.unitId === 'townhall') ?? ballista;
  if (usesHeroRtsRules(currentMap) && heart) world.assaultGoal = { x: heart.x, z: heart.z };
}

/** Apres chaque pas : declenche la vague attendue a son tick exact. FILE D'ATTENTE (2026-11-30, demande d'Antoine) :
 *  la vague suivante est programmee des le lancement (SURVIVAL_NEXT_WAVE_DELAY_SECONDS, 110 s), meme si des ennemis
 *  de la precedente vivent encore ; une vague compte comme passee quand la suivante part (paliers de talents). */
function stepSurvivalWaves(): void {
  if (inTestMode || battleOver || survivalNextWaveTick === null || world.tick < survivalNextWaveTick) return;
  const wave = currentRun.waveNumber;
  lastLaunchedWave = wave;
  survivalWaveActive = true;
  // Etiquette de vague : les groupes de cette vague gardent ses stats, meme s'ils entrent apres le lancement de la suivante.
  spawnEnemyReinforcements(world.startEnemyReinforcements({ ...computeEnemyWavePlan(wave, currentMap), tag: wave }));
  // Prochaine vague, des maintenant.
  applyWaveVictory(currentRun);
  survivalNextWaveTick = world.tick + Math.round(SURVIVAL_NEXT_WAVE_DELAY_SECONDS * SIM_HZ);
  const talentPointsBefore = metaProgress.talentPoints;
  if (registerWaveReached(metaProgress, wave)) saveMetaProgress(metaProgress);
  if (metaProgress.talentPoints > talentPointsBefore) talentPointToast.show(metaProgress.talentPoints - talentPointsBefore);
  refreshWaveIndicator();
  waveIndicator.flash(`Vague ${wave} !`);
}

/** Terrain vide (plus aucun ennemi de vague, tous les groupes entres) : annonce seulement. Depuis le 2026-11-30
 *  (vagues en file d'attente), la vague suivante est deja programmee et rien d'autre ne depend de cette fin ; aucun
 *  gain de fin de vague (2026-11-20). */
function completeSurvivalWave(): void {
  survivalWaveActive = false;
  refreshWaveIndicator();
  waveIndicator.flash(`Vague ${lastLaunchedWave} repoussée !`);
}

/** Tours a garnir d'archers (2026-12-04, render/towerArchers.ts) : batiments vivants qui tirent, a garnison et modele
 *  d'atelier, avec la racine de leur modele et le niveau qu'il affiche. */
function garrisonedTowers(): GarrisonedTower[] {
  const out: GarrisonedTower[] = [];
  for (const e of world.entities) {
    if (!e.isBuilding || !e.alive || !e.buildingAttack) continue;
    const config = getBuilding(e.unitId).attack?.garrison;
    const model = atelierModelOf(e.unitId);
    const mesh = buildingViewsByEntityId.get(e.id)?.root;
    if (!config || !model || !mesh) continue;
    out.push({ entity: e, mesh, config, level: atelierShownLevel(model) });
  }
  return out;
}

/** Batiment possede `index` de la run, cree en jeu (chantier pose en temps
 *  reel) : vue, entite, correspondances. */
function spawnOwnedBuildingRealtime(index: number): Entity {
  const owned = currentRun.buildings[index]!;
  const obstacle = ownedBuildingObstacle(owned);
  const mesh = buildObstacleMesh(obstacle, environmentAssets);
  mesh.userData['ownedBuildingIndex'] = index;
  renderer.scene.add(mesh);
  if (owned.buildingId === 'ballista') attachOwnedBallistaEngine(mesh);
  const view = new BuildingView(mesh, buildingVfxGroup);
  ownedBuildingViews[index] = { mesh, view };
  const level = buildingLevelOf(currentRun.upgrades, owned);
  const entity = world.spawnBuilding(
    getBuilding(owned.buildingId),
    'player',
    owned.x,
    owned.z,
    obstacle,
    owned.hp,
    ownedBuildingMaxHp(owned.buildingId, level),
    effectiveBuildingAttack(owned.buildingId, level) ?? undefined,
    owned.constructionProgress !== undefined ? { progress: owned.constructionProgress, buildTime: buildTimeOf(owned.buildingId) } : undefined,
  );
  applyCourtRadius(entity);
  view.reset();
  view.setConstruction(owned.constructionProgress ?? null);
  buildingViewsByEntityId.set(entity.id, view);
  ownedBuildingIndexByEntityId.set(entity.id, index);
  return entity;
}

/** Vues des batiments detruits en temps reel : gardees dans la scene le temps
 *  de l'effondrement, retirees avec les autres (clearOwnedBuildingViews). */
const destroyedOwnedBuildingViews: OwnedBuildingView[] = [];

/** Temps reel : un batiment possede detruit quitte la run (population,
 *  deblocages, emprise) ; les correspondances suivantes sont decalees. */
function pruneDestroyedOwnedBuildings(): void {
  if (inTestMode) return;
  const dead: number[] = [];
  for (const [entityId, index] of ownedBuildingIndexByEntityId) {
    if (world.getById(entityId)?.alive === false) dead.push(index);
  }
  if (dead.length === 0) return;
  for (const index of dead.sort((a, b) => b - a)) {
    currentRun.buildings.splice(index, 1);
    const [views] = ownedBuildingViews.splice(index, 1);
    if (views) destroyedOwnedBuildingViews.push(views);
  }
  for (const [entityId, index] of [...ownedBuildingIndexByEntityId]) {
    if (dead.includes(index)) ownedBuildingIndexByEntityId.delete(entityId);
    else ownedBuildingIndexByEntityId.set(entityId, index - dead.filter((d) => d < index).length);
  }
}

/** Batiment possede inspecte en jeu (fiche), index dans la run, ou null. */
function inspectedOwnedBuilding(): { entity: Entity; index: number; owned: OwnedBuilding } | null {
  if (battleInspectedEntityId === null) return null;
  const entity = world.getById(battleInspectedEntityId);
  const index = entity ? ownedBuildingIndexByEntityId.get(entity.id) : undefined;
  if (!entity || !entity.alive || index === undefined) return null;
  const owned = currentRun.buildings[index];
  return owned ? { entity, index, owned } : null;
}

/** Batiments proposes au Heros (bouton Construire) : cout, disponibilite ;
 *  puis les murs V2 (trace A -> B, porte sur un segment). */
function buildChoices(): BuildChoice[] {
  return [...buildingChoices(), ...wallChoices()].map((choice) => ({ ...choice, icon: buildChoiceThumbnail(choice.id) }));
}

/** Menu Construire en TROIS GROUPES (2026-12-04, demande d'Antoine) : ordre exact de chaque groupe, rangee par rangee
 *  (deux rangees de sept cartes sur ordinateur). Chaque carte garde sa place, disponible ou non. Un choix absent de
 *  ces groupes (nouveau type de batiment) va dans « Autres », a la fin. */
function buildMenuGroups(): BuildMenuGroup[] {
  const layout: readonly { title: string; columns: number; ids: readonly string[] }[] = [
    { title: 'Village & économie', columns: 2, ids: ['house', 'forge', 'sawmill', 'miner_camp'] },
    { title: 'Armée', columns: 3, ids: ['barracks', 'archery', 'stables', 'tavern', 'shrine', 'church'] },
    { title: 'Défense', columns: 2, ids: [WALL_CHOICE_PREFIX + 'palisade', WALL_GATE_CHOICE_PREFIX + 'palisade', 'tower', 'ballista'] },
  ];
  const choices = buildChoices();
  const byId = new Map(choices.map((choice) => [choice.id, choice]));
  const used = new Set<string>();
  const groups: BuildMenuGroup[] = layout
    .map((group) => ({ title: group.title, columns: group.columns, choices: group.ids.flatMap((id) => { const choice = byId.get(id); if (!choice) return []; used.add(id); return [choice]; }) }))
    .filter((group) => group.choices.length > 0);
  const rest = choices.filter((choice) => !used.has(choice.id));
  if (rest.length > 0) groups.push({ title: 'Autres', columns: Math.min(rest.length, 3), choices: rest });
  return groups;
}

/** Niveau de ville requis d'un choix du menu (2026-11-21, G63) : niveau affiche, et raison du verrou tant
 *  que la ville ne l'a pas (regle de la simulation, World.canStartConstruction). */
function townLevelGate(buildingId: string): { unlockLevel: number; lockedHint: string | null } {
  const unlockLevel = buildingRequiredTownLevel(buildingId);
  if (!world.canStartConstruction('player', buildingId)) return { unlockLevel, lockedHint: `Verrouillé : la ville doit atteindre le niveau ${unlockLevel}` };
  return { unlockLevel, lockedHint: rankGateHint(buildingId) };
}

/** Rang d'un autre type requis pour construire (2026-11-30, ESSAI : la Ferme demande la Maison N2), ou null. */
function rankGateHint(buildingId: string): string | null {
  const need = getBuilding(buildingId).requiresRank;
  if (!need || typeRankLevel(currentRun.upgrades, need.buildingId) >= need.level) return null;
  return `Verrouillé : ${getBuilding(need.buildingId).displayName} au rang N${need.level + 1}`;
}

function buildingChoices(): BuildChoice[] {
  return listBuyableBuildingIds()
    .map((id) => {
      const gold = getEffectiveBuildingCost(id);
      const res = buildingResourceCost(id);
      // Cout complet (G64) : meme ordre et meme formulation que les recrutements (run/stockCost.ts).
      const full = stockCost({ ...res, gold });
      const cost = formatCost(full);
      const gate = townLevelGate(id);
      const affordable = currentRun.gold >= gold && canAffordBuildingResources(id);
      const enabled = gate.lockedHint === null && affordable;
      const description = getBuilding(id).description;
      const hint = gate.lockedHint ?? (affordable ? undefined : formatMissingFor(currentRun, full));
      return { id, name: getBuilding(id).displayName, cost, enabled, unlockLevel: gate.unlockLevel, locked: gate.lockedHint !== null, ...(hint ? { hint } : {}), ...(description ? { description } : {}) };
    });
}

/** Commandes en file d'un batiment du joueur, pour sa fiche : un clic sur
 *  une commande l'annule (or et stock rendus). `level` : niveau effectif du
 *  batiment (libelle de son amelioration). */
/** Nom d'une unite produite : le Heros recrute (« Paladin », 2026-11-21) ou l'unite. */
function producedUnitName(unitId: string): string {
  return heroForUnit(unitId)?.name ?? getUnit(unitId).name;
}

function queuedOrderActions(entity: Entity, level: number): EntityInfoAction[] {
  return entity.productionOrders.map((order, i) => {
    const what = order.kind === 'unit' ? producedUnitName(order.unitId) : order.kind === 'research' ? getTechnology(order.techId).name : `Amélioration du bâtiment — Niv. ${displayedUpgradeLevel(level + 1)}`;
    // Ordre courant (2026-11-05, G47) : barre commune a l'action du Heros,
    // duree restante dedans ; les suivants attendent, sans barre.
    // Recrutement en pause faute de population (2026-11-30) : la barre reste figee, la raison est dite.
    const paused = i === 0 && order.kind === 'unit' && entity.productionPausedForPopulation;
    const label = i === 0 ? (paused ? `1. ${what} — en pause : population pleine ✕` : `1. ${what} ✕`) : `${i + 1}. ${what} — en attente ✕`;
    // Affichage compact (2026-12-05, demande d'Antoine) : vignette de l'unite ou du batiment ameliore (abreviation
    // tant qu'elle manque, ou pour une recherche) ; l'infobulle porte le libelle complet.
    const icon = order.kind === 'unit' ? unitThumbnail(order.unitId, 'player') : order.kind === 'upgrade' ? buildingThumbnail(entity.unitId) : undefined;
    const short = order.kind === 'upgrade' ? `N${displayedUpgradeLevel(level + 1)}` : what.slice(0, 2);
    const base = { id: 'cancelProduction' as const, payload: String(order.id), enabled: true, hint: `${label.replace(/ ✕$/, '')} — clic : annuler (or et stock rendus)`, label, ...(icon !== undefined ? { icon } : {}), queue: { position: i + 1, name: what, paused, short, capacity: PRODUCTION_QUEUE_MAX } };
    return i === 0 ? { ...base, progress: orderProgress(order) } : base;
  });
}

/** Actions de la fiche en temps reel (batiment possede bati, Baliste) :
 *  produire, commandes en file, ralliement, reparation, amelioration et
 *  technologies (run/entityInfo.ts, ownedBuildingInfo) — toutes par la file
 *  temps reel du batiment, rien ne fige le jeu (2026-11-05). Le Heros n'a
 *  plus de fiche : construction par le bouton Construire, sorts et
 *  inventaire dans son HUD (2026-11-02). */
function withRealtimeActions(info: EntityInfoViewModel): EntityInfoViewModel {
  // Reparation (2026-11-02) : tout batiment allie bati et endommage, Baliste
  // comprise (sa fiche est de type 'ballista' : oubliee jusqu'au 2026-11-03).
  const repair = info.kind === 'building' || info.kind === 'ballista' ? repairAction() : null;
  if (info.kind === 'ballista') {
    // Baliste (2026-11-05) : son amelioration (deja dans `info`) et sa file.
    const ballista = battleInspectedEntityId !== null ? world.getById(battleInspectedEntityId) : undefined;
    const queued = ballista ? queuedOrderActions(ballista, runUpgradeLevel(currentRun.upgrades, 'ballista')) : [];
    return { ...info, actions: [...(info.actions ?? []), ...queued, ...(repair ? [repair] : [])] };
  }
  const inspected = info.kind === 'building' ? inspectedOwnedBuilding() : null;
  if (!inspected || inspected.entity.construction) {
    // Porte de mur batie (2026-11-08, decision d'Antoine) : AUTO ou
    // VERROUILLEE FERMEE, rien d'autre (pas de « forcer ouverte »).
    const gate = inspectedPlayerBuilding();
    const door = gate && !gate.construction ? gate.wall?.door ?? null : null;
    const gateActions: EntityInfoAction[] = door
      ? [door.locked
        ? { id: 'unlockGate', label: 'Mode automatique', enabled: true, hint: 'La porte s’ouvre devant un allié qui approche et se ferme devant un ennemi' }
        : { id: 'lockGate', label: 'Fermer et verrouiller', enabled: true, hint: 'La porte reste fermée, même pour les alliés, jusqu’au retour en mode automatique' }]
      : [];
    // Pieux defensifs (2026-11-24, G72) : piece de mur batie du joueur.
    const spikes = gate?.wall && !gate.construction ? wallSpikesFiche('wall') : null;
    // Rang des murs (2026-11-30) : « Améliorer Niv. N » sur toute piece batie, file de la piece.
    const wallLevel = gate?.wall && !gate.construction && gate.team === 'player' && isUpgradableBuilding(gate.unitId) ? typeRankLevel(currentRun.upgrades, gate.unitId) : null;
    const wallUpgrade = gate && wallLevel !== null
      ? buildingUpgradeRowsAndAction(gate.unitId, wallLevel, currentRun, { upgradePending: isBuildingUpgradePending(world, gate), queueFull: gate.productionOrders.length >= PRODUCTION_QUEUE_MAX, townLevel: world.town.level })
      : null;
    const wallQueue = gate && wallLevel !== null ? queuedOrderActions(gate, wallLevel) : [];
    const extraRows = [...(wallUpgrade?.rows ?? []), ...(spikes?.rows ?? [])];
    return gateActions.length > 0 || repair || spikes || wallUpgrade
      ? { ...info, ...(extraRows.length > 0 && info.kind === 'building' ? { rows: [...info.rows, ...extraRows] } : {}), actions: [...(info.actions ?? []), ...wallQueue, ...gateActions, ...(spikes?.actions ?? []), ...(repair ? [repair] : []), ...(wallUpgrade?.actions ?? [])] }
      : info;
  }
  const { entity, owned } = inspected;
  const level = buildingLevelOf(currentRun.upgrades, owned);
  const actions: EntityInfoAction[] = [];
  // File de production (2026-11-02) : unites, amelioration et recherches
  // dans l'ordre des clics, PRODUCTION_QUEUE_MAX au plus.
  const full = entity.productionOrders.length >= PRODUCTION_QUEUE_MAX;
  for (const unitId of producibleUnits(owned.buildingId, level)) {
    // Cout complet du recrutement (2026-11-22, G64) : la meme definition que la commande (run/stockCost.ts,
    // unitRecruitCost) ; message de manque nomme la ressource qui manque (nourriture, bois, or).
    const cost = unitRecruitCost(unitId);
    const affordable = canAffordCost(currentRun, cost);
    // Un seul Heros (2026-12-05, decision d'Antoine) : bouton grise avec sa raison (deja recrute, a terre, en file).
    const heroLimit = getUnit(unitId).hero ? heroLimitReason(world, entity.team) : null;
    const enabled = affordable && !full && heroLimit === null;
    // Raccourci (G50) : affiche sur le bouton, meme action (activateProductionHotkey).
    const hotkey = productionHotkey(owned.buildingId, unitId) ?? undefined;
    // Heros (Auberge, 2026-11-21) : « Recruter : Paladin », cout et population de la fiche de l'unite.
    const verb = getUnit(unitId).hero ? 'Recruter : ' : 'Produire : ';
    actions.push({ id: 'produceUnit', payload: unitId, ...(hotkey ? { hotkey } : {}), label: `${hotkey ? `[${hotkey}] ` : verb}${producedUnitName(unitId)} — ${formatCost(cost)} · ${formatOrderSeconds(recruitSeconds(currentRun.upgrades, unitId))}`, enabled, hint: heroLimit ?? (full ? `File pleine (${PRODUCTION_QUEUE_MAX})` : affordable ? undefined : formatMissingFor(currentRun, cost)) });
  }
  actions.push(...queuedOrderActions(entity, level));
  // Point de ralliement (2026-11-02) : batiment producteur (toute unite
  // produite par sa file : Caserne, Sanctuaire, Ecurie, Eglise... 2026-11-03).
  if (producibleUnits(owned.buildingId, level).length > 0) {
    actions.push({ id: 'setRally', label: entity.rally ? 'Ralliement : déplacer' : 'Ralliement', enabled: true, hint: 'Puis clic sur le terrain (ou directement clic droit) : les unités produites y marchent. Sur un arbre, un gisement ou un buisson de baies : les Villageois et les Héros produits le récoltent' });
    if (entity.rally) actions.push({ id: 'clearRally', label: 'Retirer le ralliement', enabled: true });
  }
  if (repair) actions.push(repair);
  // Amelioration et technologies du batiment possede (run/entityInfo.ts) :
  // etat de la file fourni ici (run/productionOrders.ts).
  const owned_ = ownedBuildingInfo(owned, level, currentRun, {
    upgradePending: isBuildingUpgradePending(world, entity),
    queueFull: full,
    townLevel: world.town.level,
    technologyPending: (techId) => isTechnologyPending(world, techId),
  }, courtFootprintTiles(entity.footprintObstacle));
  // Hotel de ville (2026-11-25) : etat et annulation de la recherche de la ville (pieux defensifs), hors de sa file.
  const town = owned.buildingId === 'townhall' ? wallSpikesFiche('townhall') : null;
  // Champ de la Maison (2026-11-30) : etat de la parcelle et bouton « Cultiver le champ ».
  const field = houseFieldRowsAndAction(owned.buildingId, world.isFieldCultivated(entity.id), typeRankLevel(currentRun.upgrades, owned.buildingId), currentRun);
  // Production passive (2026-12-05) : rythme, unite suivante et temps restant, ou pause faute de population.
  const passive = passiveProductionRows(world.passiveProduction?.[owned.buildingId], entity.passiveProduction);
  return { ...info, rows: [...passive, ...owned_.rows, ...field.rows, ...(town?.rows ?? [])], actions: [...actions, ...(town?.actions ?? []), ...(owned_.actions ?? []), ...field.actions] };
}

/** « Cultiver le champ » (2026-11-30, demande d'Antoine) : Maison batie inspectee, rang du type suffisant, prix paye
 *  (60 bois) ; sa parcelle devient une source de nourriture sans limite (World.cultivateField), notee dans la run. */
function cultivateInspectedField(): void {
  const inspected = inspectedOwnedBuilding();
  if (!inspected || inspected.entity.construction) return;
  const { entity, owned } = inspected;
  const plot = getBuilding(owned.buildingId).fieldPlot;
  if (!plot || world.isFieldCultivated(entity.id) || typeRankLevel(currentRun.upgrades, owned.buildingId) < plot.minRankLevel) return;
  const cost = stockCost({ ...plot.resourceCost });
  if (!canAffordCost(currentRun, cost) || !world.cultivateField(entity.id)) return;
  payCost(currentRun, cost);
  owned.fieldCultivated = true;
  waveIndicator.flash('Champ cultivé');
  entityInfoSelectionKey = '';
}

/** Orientation (radians) d'un batiment de la simulation : celle de son emprise (rectangle oriente), 0 sinon. */
function entityRotationY(e: Entity): number {
  const fp = e.footprintObstacle?.footprint;
  return fp && !Array.isArray(fp) && 'cos' in fp ? Math.atan2(fp.sin, fp.cos) : 0;
}

/** CHAMPS DE MAISON (2026-11-30) : le modele d'atelier du champ (type `house_field`, public/batiments/champ.json),
 *  pose sur la parcelle de chaque batiment au champ cultive, tourne comme lui ; retire avec le batiment. Sans modele
 *  charge : rien (la source de nourriture existe quand meme). */
const fieldViews = new Map<number, THREE.Object3D>();
function syncFieldViews(): void {
  for (const [id, view] of fieldViews) {
    if (world.getById(id)?.alive && world.isFieldCultivated(id)) continue;
    renderer.scene.remove(view);
    view.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    fieldViews.delete(id);
  }
  const model = atelierModelOf('house_field');
  if (!model) return;
  for (const e of world.entities) {
    if (!e.alive || !e.isBuilding || fieldViews.has(e.id) || !world.isFieldCultivated(e.id)) continue;
    const rotationY = entityRotationY(e);
    const box = fieldPlotBox(e.unitId, e.x, e.z, rotationY);
    if (!box) continue;
    const view = createAtelierInstance(model).group;
    view.name = 'house-field';
    view.position.set(box.x, surfaceY(box.x, box.z), box.z);
    view.rotation.y = rotationY;
    renderer.scene.add(view);
    fieldViews.set(e.id, view);
  }
}

/** Batiment allie inspecte en jeu (Baliste comprise), null sinon. */
function inspectedPlayerBuilding(): Entity | null {
  const e = battleInspectedEntityId !== null ? world.getById(battleInspectedEntityId) : undefined;
  return e && e.alive && e.isBuilding && e.team === 'player' && !e.destructible ? e : null;
}

/** Reparateur envoye par le bouton « Reparer » de la fiche : le Heros actif s'il est debout, sinon le
 *  Villageois vivant le plus proche du batiment (2026-11-21, G63 : la partie commence sans Heros ; avant,
 *  le Heros unique seulement). Null : aucun constructeur disponible. */
function cardRepairer(building: Entity): Entity | null {
  const hero = activeHero();
  if (hero?.alive) return hero;
  let best: Entity | null = null;
  for (const e of world.entities) {
    if (!e.alive || e.team !== 'player' || !e.worker) continue;
    if (!best || Math.hypot(e.x - building.x, e.z - building.z) < Math.hypot(best.x - building.x, best.z - building.z)) best = e;
  }
  return best;
}

/** Action « Reparer » de la fiche : batiment bati et endommage ; cout
 *  (run/buildingRepair.ts) paye sur le stock ; le Heros actif, ou un Villageois, s'en charge. */
function repairAction(): EntityInfoAction | null {
  const e = inspectedPlayerBuilding();
  if (!e || e.construction || e.hp >= e.stats.maxHp - 1e-6 || !inBattlePhase() || inTestMode) return null;
  const cost = repairCost(e.unitId, (e.stats.maxHp - e.hp) / e.stats.maxHp, wallPieceLength(e));
  const repairer = cardRepairer(e);
  const busy = [...repairLedger.values()].some((r) => r.buildingId === e.id);
  const affordable = canPayRepair(cost);
  const enabled = !!repairer && affordable && !busy;
  const who = repairer?.hero ? heroDisplayName(repairer) : 'Un Villageois';
  const hint = !repairer ? 'Aucun Héros debout ni Villageois pour réparer' : busy ? 'Réparation en cours' : affordable ? `${who} va réparer le bâtiment` : formatMissingFor(currentRun, stockCost(cost));
  return { id: 'repairBuilding', label: `Réparer — ${formatRepairCost(cost)}`, enabled, hint };
}

function canPayRepair(cost: RepairCost): boolean {
  return currentRun.gold >= cost.gold && currentRun.resources.wood >= cost.wood && currentRun.resources.stone >= cost.stone;
}

/** Reparations payees en cours (id -> paiement, budget de PV, batiment) :
 *  remboursement de la part non utilisee a leur fin (repairEnd) ou si la
 *  simulation refuse l'ordre. */
const repairLedger = new Map<number, { paid: RepairCost; budgetHp: number; buildingId: number }>();
let nextRepairId = 1;

function startRepairOfInspected(): void {
  const e = inspectedPlayerBuilding();
  const repairer = e ? cardRepairer(e) : null;
  if (!e || !repairer || e.construction || e.hp >= e.stats.maxHp || [...repairLedger.values()].some((r) => r.buildingId === e.id)) return;
  const budgetHp = e.stats.maxHp - e.hp;
  const cost = repairCost(e.unitId, budgetHp / e.stats.maxHp, wallPieceLength(e));
  if (!canPayRepair(cost)) return;
  currentRun.gold = roundGold(currentRun.gold - cost.gold);
  currentRun.resources.wood -= cost.wood;
  currentRun.resources.stone -= cost.stone;
  const repairId = nextRepairId++;
  repairLedger.set(repairId, { paid: cost, budgetHp, buildingId: e.id });
  world.issueCommand({ kind: 'repair', entityIds: [repairer.id], targetEntityId: e.id, repairId, budgetHp });
  entityInfoSelectionKey = '';
}

/** Rend la part non utilisee d'une reparation (`unused` : 0..1 du budget). */
function settleRepair(repairId: number, unused: number, done: boolean): void {
  const entry = repairLedger.get(repairId);
  if (!entry) return;
  repairLedger.delete(repairId);
  const refund = repairRefund(entry.paid, unused);
  currentRun.gold = roundGold(currentRun.gold + refund.gold);
  currentRun.resources.wood += refund.wood;
  currentRun.resources.stone += refund.stone;
  const back = refund.gold + refund.wood + refund.stone > 0 ? ` — rendu : ${formatRepairCost(refund)}` : '';
  waveIndicator.flash(done ? `Réparation terminée${back}` : `Réparation interrompue${back}`);
  entityInfoSelectionKey = '';
}

/** Point de ralliement en attente de sa cible (fiche d'un producteur). */
let rallyTargeting: { buildingId: number } | null = null;

function armRallyTargeting(): void {
  const e = inspectedPlayerBuilding();
  if (!e) return;
  cancelSpellTargeting();
  rallyTargeting = { buildingId: e.id };
  buildingRotationHint.setText('Point de ralliement : clic sur le terrain — clic droit ou Échap pour annuler');
  buildingRotationHint.setVisible(true);
}

function cancelRallyTargeting(): void {
  if (!rallyTargeting) return;
  rallyTargeting = null;
  buildingRotationHint.setVisible(false);
}

/** Cible d'un ralliement au clic (2026-11-23) : la SOURCE de ressource exploree sous le curseur (arbre, gisement
 *  de pierre ou d'or, buisson de baies : meme pointage que l'ordre de recolte, resourceNodeAtClick, qui ne
 *  retient jamais une source inexploree), sinon le point du terrain. Un drapeau pose dans l'inexplore reste
 *  donc un simple point : il n'identifie aucune ressource cachee. */
function rallyTargetAt(event: MouseEvent): { x: number; z: number; nodeId?: number; label: string } | null {
  const point = computeGroundPoint(event);
  if (!point) return null;
  const node = resourceNodeAtClick(event.clientX, event.clientY, point);
  if (!node) return { x: point.x, z: point.z, label: 'Point de ralliement placé' };
  return { x: node.x, z: node.z, nodeId: node.id, label: `Ralliement sur une ressource : ${harvestNodeName(node)} — les Villageois et les Héros produits la récoltent` };
}

function useRallyOnClick(event: MouseEvent): void {
  const target = rallyTargetAt(event);
  const buildingId = rallyTargeting!.buildingId;
  cancelRallyTargeting();
  if (!target) return;
  world.queueRallyPoint(buildingId, target);
  // L'anneau du drapeau clignote a la pose (2026-12-05).
  rallyMarkers.blink([buildingId]);
  waveIndicator.flash(target.label);
  entityInfoSelectionKey = '';
}

/** Clic droit sur le terrain, batiments producteurs selectionnes : le meme
 *  point de ralliement pour tous, sans passer par un mode (2026-11-05, G47 ;
 *  premiere commande groupee de batiments). */
function setRallyOfSelectedProducers(event: MouseEvent): void {
  const producers = selectedProducerIds();
  const target = producers.length > 0 ? rallyTargetAt(event) : null;
  if (!target) return;
  for (const id of producers) world.queueRallyPoint(id, target);
  // L'anneau du drapeau clignote a la pose (2026-12-05).
  rallyMarkers.blink(producers);
  waveIndicator.flash(producers.length > 1 ? `${target.label} (${producers.length} bâtiments)` : target.label);
  entityInfoSelectionKey = '';
}

/** Ce que chaque commande en file a coute (id -> or, bois, pierre), rendu a
 *  l'annulation (run/productionOrders.ts). Une file perdue avec son batiment
 *  n'est pas remboursee. Vide a chaque world.clear() (forgetBattleBuildings). */
const orderLedger: OrderLedger = new Map();

/** Commande de production au batiment inspecte : payee, puis l'unite sort a
 *  la fin de sa duree (sim/systems/buildingProduction.ts). */
function produceAtInspectedBuilding(unitId: string): void {
  const inspected = inspectedOwnedBuilding();
  if (!inspected || inspected.entity.construction) return;
  if (queueUnitOrder(currentRun, world, orderLedger, inspected.entity, buildingLevelOf(currentRun.upgrades, inspected.owned), unitId) === null) return;
  entityInfoSelectionKey = '';
}

/**
 * Raccourcis de production A, Z, E, R (2026-11-06, G50, decision d'Antoine) : le
 * bouton correspondant de la fiche du producteur selectionne, donc memes regles
 * (ressources, paiement, file, niveau, unlocks). Vrai si la touche est consommee :
 * le bouton existe, meme grise. Sinon la touche garde son role (zoom A / E, R de la
 * camera) : jamais en placement, en ciblage (ralliement, sort), dans l'editeur, ni
 * sous un ecran, l'inventaire ou une recompense. Selection de plusieurs batiments :
 * le batiment principal, comme le bouton. Un appui maintenu n'agit qu'une fois.
 */
function activateProductionHotkey(event: KeyboardEvent): boolean {
  const key = event.key.toUpperCase();
  if (!PRODUCTION_HOTKEYS.includes(key) || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return false;
  if (inEditorMode || !inBattlePhase() || pauseMenuOpen || screens.hasVisibleOverlay() || heroInventory.isOpen()) return false;
  if (buildingPlacementMode || wallPlacement || rallyTargeting || spellTargeting) return false;
  const action = currentEntityInfo()?.actions?.find((a) => a.id === 'produceUnit' && a.hotkey === key);
  if (!action) return false;
  if (action.enabled && !event.repeat) onEntityInfoAction(action.id, action.payload);
  // Refus (2026-11-22, G64) : la raison du bouton grise (ressource qui manque, file pleine), rien d'autre.
  else if (!action.enabled && !event.repeat && action.hint) waveIndicator.flash(action.hint);
  return true;
}

/** Annule une commande de la file du batiment inspecte (Baliste comprise) :
 *  or et stock rendus. */
function cancelProductionAtInspectedBuilding(orderId: number): void {
  const e = inspectedPlayerBuilding();
  if (!e) return;
  // Recherche de la ville (pieux defensifs, 2026-11-25) : elle n'est dans la file d'aucun batiment ; elle s'annule
  // depuis toute fiche qui l'affiche (palissade, porte, Hotel de ville), remboursee une seule fois.
  const done = world.townResearch.some((o) => o.id === orderId)
    ? cancelTownResearch(currentRun, world, orderLedger, orderId)
    : cancelOrder(currentRun, world, orderLedger, e.id, orderId);
  if (!done) return;
  entityInfoSelectionKey = '';
}

/** Souche d'un arbre abattu et gravats d'un gisement vide : decors non
 *  bloquants (jamais dans la simulation ni dans la carte). PROVISOIRE. */
const STUMP_MODEL = 'stump_roundDetailed';
const STUMP_SCALE = 0.55;
const RUBBLE_SCALE = 0.45;
/** Gravats d'un gisement epuise (pierre, or) : petit rocher KayKit, decor
 *  non bloquant (2026-11-02). */
const RUBBLE_MODEL = 'kaykit_rock_single_B';

/** Sources epuisees (apres chaque pas, World.resourceDepletedEvents) : l'arbre
 *  ou le rocher disparait du plateau (decor instancie, ou maillage d'une carte
 *  dessinee) ; une souche decorative remplace l'arbre (une par case liberee
 *  d'un bosquet), un petit rocher (gravats) le gisement. Rendu seulement :
 *  cases et pathfinding sont deja a jour dans la simulation. */
// --- Stock direct : or (2026-11-02), bois et pierre (2026-11-03) ------------

/** Ajoute au stock de la run : or (monnaie) ou nourriture / bois / pierre. Rien pendant
 *  « Tester le scénario ». */
function creditStock(resource: 'gold' | ResourceKind, amount: number): void {
  if (amount <= 0 || inTestMode) return;
  if (resource === 'gold') currentRun.gold = roundGold(currentRun.gold + amount);
  else currentRun.resources[resource] += amount;
}

/** Cargo economique (2026-11-03, sim/systems/cargo.ts) : depots au point de
 *  collecte (bois, pierre, or extrait -> stock / monnaie), cargo plein
 *  sans point, cargo perdu a la mort. Le HUD ne lit que le stock : il ne bouge qu'au depot. */
function handleCargoEvents(): void {
  for (const ev of world.cargoEvents) {
    if (ev.type === 'cargoDeposit') {
      // Bonus de depot du rang de la Scierie (bois) et du Camp de mineur (pierre, or extrait), 2026-11-29 :
      // quantite creditee, restes fractionnaires gardes dans la run (run/depositBonus.ts).
      const credited = depositCredit(currentRun, ev.resource, ev.amount);
      creditStock(ev.resource === 'minedGold' ? 'gold' : ev.resource, credited);
      if (ev.resource === 'minedGold') spawnCoinPopup(economyHud.goldElement, credited);
      // Annonce reservee au depot COMMANDE par le joueur (HUD V1, 2026-11-22 ; KI-94) : les depots de la boucle
      // de recolte (Villageois autonomes, retour d'une recolte meme commandee) occupaient la ligne en continu ;
      // la ligne economique montre deja le stock.
      if (ev.remaining === 0 && !ev.auto) waveIndicator.flash(`Dépôt terminé — stock : ${currentRun.resources.food} nourriture, ${currentRun.resources.wood} bois, ${currentRun.resources.stone} pierre, ${formatGold(currentRun.gold)} or`);
    } else if (ev.type === 'cargoFullNoDropOff') {
      const e = world.getById(ev.entityId);
      if (e?.hero) waveIndicator.flash(`Aucun point de collecte pour déposer : ${cargoParts(e.cargo!)}`);
    } else if (ev.type === 'cargoLost') {
      const e = world.getById(ev.entityId);
      waveIndicator.flash(`${e?.hero ? 'Héros' : 'Villageois'} à terre : ${cargoParts(ev)} perdus`);
    }
  }
}

/** « 3 nourriture, 4 bois, 2 pierre, 1 or » d'un cargo (ou d'un evenement qui en a la forme). */
function cargoParts(c: { wood: number; stone: number; minedGold: number; food: number }): string {
  return [c.food > 0 ? `${c.food} nourriture` : '', c.wood > 0 ? `${c.wood} bois` : '', c.stone > 0 ? `${c.stone} pierre` : '', c.minedGold > 0 ? `${c.minedGold} or` : ''].filter(Boolean).join(', ');
}

/** Decor non bloquant laisse par une source epuisee : souche (arbre), gravats (gisement), buisson VIDE, sans
 *  baies (buisson de baies, 2026-11-22, G64 : render/props.ts, BERRY_BUSH_EMPTY_MODEL ; jamais une source). */
function depletedRemains(resource: ResourceNode['resource'], x: number, z: number, source?: ObstacleDef): ObstacleDef {
  if (resource === 'wood') return { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: STUMP_MODEL, scale: STUMP_SCALE, x, z };
  // Buisson vide (2026-11-23) : aspect du buisson plein qu'il remplace (`source` : son decor) — meme silhouette,
  // meme orientation, meme taille : le joueur voit le meme buisson, cueilli.
  if (resource === 'food') return { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: BERRY_BUSH_EMPTY_MODEL, x, z, ...(source ? { appearanceSeed: obstacleAppearanceSeed(source), ...(source.rotationY !== undefined ? { rotationY: source.rotationY } : {}), ...(source.scale !== undefined ? { scale: source.scale } : {}) } : {}) };
  return { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: RUBBLE_MODEL, scale: RUBBLE_SCALE, x, z };
}

/** Prechauffage (2026-11-22, G64) : un buisson vide pose le temps de la compilation des shaders du lancement
 *  (meme materiau que le feuillage, mais hors decor instancie : son programme n'existait pas encore) ; le
 *  premier buisson epuise en pleine partie n'en compile aucun. Rendu seulement. Renvoie le retrait. */
function exposeRemainsForShaderWarmup(x: number, z: number): () => void {
  const remains = depletedRemains('food', x, z);
  const mesh = buildObstacleMesh(remains, environmentAssets);
  placeObstacleMesh(mesh, remains);
  applyContactShadingTo(mesh);
  board.group.add(mesh);
  return () => {
    board.group.remove(mesh);
  };
}

/** Prechauffage (2026-12-04) : un banc de poissons pose le temps de la compilation des shaders du lancement (sous
 *  l'Hotel de ville) ; le premier banc decouvert en pleine partie n'en compile aucun. Rendu seulement. Renvoie le
 *  retrait. */
function exposeFishSchoolForShaderWarmup(x: number, z: number): () => void {
  const def: ObstacleDef = { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: FISH_SCHOOL_PROP_MODEL, x, z };
  const mesh = buildObstacleMesh(def, environmentAssets);
  placeObstacleMesh(mesh, def);
  board.group.add(mesh);
  return () => {
    board.group.remove(mesh);
  };
}

/** Prechauffage (2026-11-24, G72) : pieux defensifs d'un segment fictif, poses le temps de la compilation des
 *  shaders du lancement. Rendu seulement. Renvoie le retrait. */
function exposeSpikesForShaderWarmup(x: number, z: number): () => void {
  const mesh = buildPalisadeSegmentSpikes({ ax: x - 1, az: z, bx: x + 1, bz: z }, 1);
  mesh.position.set(x, surfaceY(x, z), z);
  renderer.scene.add(mesh);
  return () => {
    renderer.scene.remove(mesh);
    mesh.geometry.dispose();
  };
}

/** Prechauffage du CHANTIER (2026-11-29) : une Maison d'atelier en chantier (sa vraie BuildingView, materiaux clones
 *  et translucides comme ceux d'un chantier pose) cachee sous le point donne le temps des images derriere l'ecran de
 *  chargement. Ses materiaux ne sont pas liberes : le programme reste pret pour le premier chantier de la partie. */
function exposeConstructionForShaderWarmup(x: number, z: number): () => void {
  if (!atelierModelOf('house')) return () => {};
  const mesh = buildObstacleMesh(gameplayBuildingObstacle('house', x, z), environmentAssets);
  renderer.scene.add(mesh);
  new BuildingView(mesh, buildingVfxGroup).setConstruction(0.5);
  return () => {
    renderer.scene.remove(mesh);
    mesh.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
  };
}

/** Prechauffage du FANTOME DE POSE (2026-11-30, demande d'Antoine) : le fantome d'une Maison d'atelier (buildGhost :
 *  materiaux clones, translucides et sans brume, comme celui qui suit la souris apres Construire), cache sous le point
 *  donne le temps des images derriere l'ecran de chargement. Sans lui, le premier fantome d'un batiment d'atelier de
 *  la partie compilait cette variante (~1,4 s de gel, navigateur sans cache). Ses materiaux ne sont pas liberes : le
 *  programme reste pret pour le premier fantome. */
function exposeGhostForShaderWarmup(x: number, z: number): () => void {
  if (!atelierModelOf('house')) return () => {};
  const mesh = buildGhost(gameplayBuildingObstacle('house', x, z), x, z, environmentAssets);
  buildingPlacementGroup.add(mesh);
  return () => {
    buildingPlacementGroup.remove(mesh);
    mesh.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
  };
}

function handleDepletedResources(): void {
  for (const depleted of world.resourceDepletedEvents) {
    // Minimap : l'arbre abattu quitte le fond (mise a jour locale), le gisement ou le buisson perd son symbole.
    minimap.resourceDepleted(depleted.nodeId);
    if (!board.decor?.hide(depleted.x, depleted.z)) {
      const mesh = board.obstacles.children.find((c) => Math.hypot(c.position.x - depleted.x, c.position.z - depleted.z) < 0.8 && c.visible);
      if (mesh) mesh.visible = false;
    }
    // Banc de poissons epuise (2026-12-04) : il disparait, rien ne reste sur l'eau (pas de buisson vide).
    if (isFishSchoolObstacle(currentMap.obstacles[depleted.nodeId])) continue;
    const spots = depleted.cells.length > 1 ? depleted.cells.map((c) => ({ x: c.x + 0.5, z: c.z + 0.5 })) : [{ x: depleted.x, z: depleted.z }];
    for (const spot of spots) {
      const sourceDef = currentMap.obstacles[depleted.nodeId];
      const remains = depletedRemains(depleted.resource, spot.x, spot.z, sourceDef && resourceOfObstacle(sourceDef) === depleted.resource ? sourceDef : undefined);
      const mesh = buildObstacleMesh(remains, environmentAssets);
      placeObstacleMesh(mesh, remains);
      // Buisson vide (G64) : ombre de contact du decor, comme au prechauffage (souches et gravats : inchanges).
      if (depleted.resource === 'food') applyContactShadingTo(mesh);
      mesh.userData[depleted.resource === 'wood' ? 'stump' : depleted.resource === 'food' ? 'emptyBush' : 'rubble'] = depleted.nodeId;
      board.group.add(mesh);
    }
  }
}

/** Ameliorations et recherches terminees dans une file (apres chaque pas),
 *  deja payees a la commande : appliquees par run/productionOrders.ts
 *  (niveau de l'exemplaire ou du type, Baliste, technologie ; stats des
 *  unites presentes recalculees), annoncees ici. */
function handleProductionUpgrades(): void {
  if (world.productionUpgradeEvents.length === 0) return;
  const ownedOf = (entityId: number): OwnedBuilding | undefined => {
    const index = ownedBuildingIndexByEntityId.get(entityId);
    return index !== undefined ? currentRun.buildings[index] : undefined;
  };
  for (const done of completeOrders(currentRun, playerProgression(), world, orderLedger, world.productionUpgradeEvents, ownedOf)) {
    // Pieux defensifs acquis : la regle entre dans la simulation, les pieux apparaissent sur les murs batis.
    if (done.kind === 'research' && done.techId === WALL_SPIKES.techId) syncWallSpikesRule();
    if (done.kind === 'research') waveIndicator.flash(`Recherche terminée : ${getTechnology(done.techId).name}`);
    else if (done.kind === 'ballistaUpgrade') waveIndicator.flash(`Baliste — Niv. ${displayedUpgradeLevel(done.level)}`);
    else waveIndicator.flash(`${getBuilding(done.buildingId).displayName} — Niv. ${displayedUpgradeLevel(done.level)}${done.scope === 'run' ? ' (tous)' : ''}`);
  }
  // Rang visuel : les camps deja batis prennent le visuel du nouveau rang (G85, Camp d'archerie).
  syncAtelierRankLevels();
  entityInfoSelectionKey = '';
}

/**
 * PIEUX DEFENSIFS (2026-11-24, G72, data/walls.ts WALL_SPIKES) : fournit a la simulation la regle deja resolue
 * (World.wallSpikes) quand la run a acquis l'amelioration, sinon aucune. Point interieur du camp : son centre
 * initial (point « Baliste » de la carte) — les pieux et leur zone sont du cote oppose de chaque piece de mur. A
 * appeler au lancement d'une partie (aucune amelioration : regle absente) et a la fin de la recherche.
 */
function syncWallSpikesRule(): void {
  const interior = (usesHeroRtsRules(currentMap) ? currentMap.ballista : undefined) ?? currentRun.ballistaPosition;
  world.wallSpikes = interior && (isTechnologyAcquired(currentRun.upgrades, WALL_SPIKES.techId) || (ESSAI_G84 && essaiPieux))
    ? { damage: WALL_SPIKES.damagePerSecond * WALL_SPIKES.hitInterval, interval: WALL_SPIKES.hitInterval, reach: survivalUrl.has('essai') && ESSAI_ETAT.pieuxInclines ? ESSAI_PIEUX_INCLINES_REACH : WALL_SPIKES.reach, interior: { x: interior.x, z: interior.z } }
    : null;
}

/**
 * Fiche de l'amelioration « Pieux defensifs » — recherche de la VILLE (2026-11-25 ; World.townResearch) : son etat
 * est celui de la partie, le meme sur toutes les fiches qui l'affichent.
 *  - `site` 'wall' : piece de mur BATIE (palissade ou porte) — acquise : une ligne ; en recherche : progression et
 *    annulation (or et stock rendus, une fois) ; sinon le bouton de recherche (cout et duree de data/walls.ts) ;
 *  - `site` 'townhall' : Hotel de ville — meme etat et meme annulation, sans bouton de lancement ; rien tant que
 *    la recherche n'a pas ete lancee. Elle n'entre pas dans la file de l'Hotel de ville : le recrutement des
 *    Villageois continue.
 * Une seule recherche pour toute la partie (run/productionOrders.ts, queueTechnologyOrder) : plusieurs clics ou
 * plusieurs fiches n'en lancent et n'en paient qu'une.
 */
function wallSpikesFiche(site: 'wall' | 'townhall'): { rows: { label: string; value: string }[]; actions: EntityInfoAction[] } {
  const def = getTechnology(WALL_SPIKES.techId);
  if (isTechnologyAcquired(currentRun.upgrades, def.id)) return { rows: [{ label: def.name, value: `Terminé — ${def.description}` }], actions: [] };
  const order = townResearchOrder(world, def.id);
  if (order) {
    return {
      rows: [{ label: def.name, value: 'En recherche (ville)' }],
      actions: [{ id: 'cancelProduction', payload: String(order.id), enabled: true, hint: 'Clic : annuler (or et stock rendus)', label: `${def.name} ✕`, progress: orderProgress(order) }],
    };
  }
  if (site === 'townhall') return { rows: [], actions: [] };
  const cost = technologyCost(def.id);
  const affordable = canAffordCost(currentRun, cost);
  const hint = affordable ? def.description : `${def.description} — ${formatMissingFor(currentRun, cost)}`;
  return { rows: [], actions: [{ id: 'research', payload: def.id, label: `Rechercher : ${def.name} — ${formatCost(cost)} · ${formatOrderSeconds(orderSeconds(currentRun.upgrades, def.seconds))}`, enabled: affordable, hint }] };
}

/** Amelioration ou recherche depuis la fiche d'un batiment possede, Baliste
 *  depuis sa fiche : a la file du batiment, payee maintenant, appliquee a
 *  sa fin (handleProductionUpgrades). Le jeu continue. */
function realtimeBuildingAction(id: 'upgradeBuilding' | 'research' | 'upgradeBallista', payload?: string): void {
  if (pauseMenuOpen || buildingPlacementMode) return;
  // Pieux defensifs : recherche de la ville, lancee depuis une piece de mur batie (elle n'est pas un batiment
  // « possede ») ; elle n'entre dans aucune file (run/productionOrders.ts).
  if (id === 'research' && payload === WALL_SPIKES.techId) {
    const piece = inspectedPlayerBuilding();
    if (!piece?.wall || piece.construction || queueTechnologyOrder(currentRun, world, orderLedger, piece, 0, payload) === null) return;
    entityInfoSelectionKey = '';
    return;
  }
  if (id === 'upgradeBallista') {
    const ballista = inspectedPlayerBuilding();
    if (!ballista || ballista.unitId !== 'ballista' || queueBallistaUpgradeOrder(currentRun, world, orderLedger, ballista) === null) return;
    entityInfoSelectionKey = '';
    return;
  }
  // Rang des murs (2026-11-30) : commande a la file de la piece de mur inspectee (elle n'est pas « possedee »).
  if (id === 'upgradeBuilding') {
    const piece = inspectedPlayerBuilding();
    if (piece?.wall && !piece.construction && isUpgradableBuilding(piece.unitId)) {
      if (queueBuildingUpgradeOrder(currentRun, world, orderLedger, piece, typeRankLevel(currentRun.upgrades, piece.unitId)) === null) return;
      entityInfoSelectionKey = '';
      return;
    }
  }
  const inspected = inspectedOwnedBuilding();
  if (!inspected || inspected.entity.construction) return;
  const { entity, owned } = inspected;
  const level = buildingLevelOf(currentRun.upgrades, owned);
  const orderId = id === 'upgradeBuilding'
    ? queueBuildingUpgradeOrder(currentRun, world, orderLedger, entity, level)
    : payload ? queueTechnologyOrder(currentRun, world, orderLedger, entity, level, payload) : null;
  if (orderId === null) return;
  entityInfoSelectionKey = '';
}

/** Atelier de personnage (outil interne, src/workshop) : ecran dedie ouvert
 *  depuis le menu principal, cree a la premiere ouverture ; « Fermer » revient
 *  au menu. Aucune incidence sur une run. */
let characterWorkshop: CharacterWorkshop | null = null;

function openCharacterWorkshop(): void {
  screens.hideAll();
  characterWorkshop ??= new CharacterWorkshop(() => screens.show('menu'));
  void characterWorkshop.open();
}

/** Atelier de batiments (outil interne, src/buildingWorkshop) : meme principe que l'Atelier de personnage ;
 *  « Fermer » revient au menu. Aucune incidence sur une run. Lien direct : `?atelier=batiments[&modele=][&niveau=]`. */
let buildingWorkshop: BuildingWorkshop | null = null;

function openBuildingWorkshop(modelId?: string, level?: number): void {
  screens.hideAll();
  buildingWorkshop ??= new BuildingWorkshop(() => screens.show('menu'));
  void buildingWorkshop.open(modelId, level);
}

/** Editeur d'items (outil interne, src/itemEditor) : meme principe que
 *  l'Atelier ; « Fermer » revient au menu. Aucune incidence sur une run. */
let itemEditor: ItemEditor | null = null;

function openItemEditor(): void {
  screens.hideAll();
  itemEditor ??= new ItemEditor(() => screens.show('menu'));
  void itemEditor.open();
}

/** Place la Baliste (modele, origine des tirs, collision) a la position de
 *  la run en cours, sans reconstruire le plateau. */
function applyRunBallistaPosition(): void {
  playerArrowOrigin = currentRun.ballistaPosition ?? resolveBallistaOrigin(currentMap);
  ballistaObstacleDef = computeBallistaObstacle(playerArrowOrigin);
  repositionBallista();
}

/** Action de la fiche d'entite (ui/entityInfoPanel.ts). */
function onEntityInfoAction(id: EntityInfoAction['id'], payload?: string): void {
  if (id === 'buildStructure' && payload) {
    requestPlaceBuilding(payload);
    return;
  }
  if (id === 'produceUnit' && payload) {
    produceAtInspectedBuilding(payload);
    return;
  }
  if (id === 'cancelProduction' && payload) {
    cancelProductionAtInspectedBuilding(Number(payload));
    return;
  }
  if (id === 'setRally') {
    armRallyTargeting();
    return;
  }
  if (id === 'clearRally') {
    const e = inspectedPlayerBuilding();
    if (e) world.queueRallyPoint(e.id, null);
    entityInfoSelectionKey = '';
    return;
  }
  if (id === 'repairBuilding') {
    startRepairOfInspected();
    return;
  }
  if (id === 'lockGate' || id === 'unlockGate') {
    const e = inspectedPlayerBuilding();
    if (e) world.setDoorLocked(e.id, id === 'lockGate', 'player');
    entityInfoSelectionKey = '';
    return;
  }
  if (id === 'cultivateField') {
    cultivateInspectedField();
    return;
  }
  if (inBattlePhase() && (id === 'upgradeBuilding' || id === 'research' || id === 'upgradeBallista')) {
    realtimeBuildingAction(id, payload);
    return;
  }
  if (id === 'toggleBallistaMode' && battleInspectedEntityId !== null) toggleBallistaFireMode(battleInspectedEntityId);
}

// --- Editeur de maps (chantier en cours — voir CLAUDE.md) ---------------
//
// Accessible depuis le menu principal. A son PROPRE sol/grille/zones/
// obstacles (editorBoardGroup/editorObjectsGroup), independants de ceux de
// la partie en cours (board), depuis l'ajout du redimensionnement — mais
// construits avec les memes fonctions de rendu que le jeu reel (createBoard,
// createRock/createTreeObstacle, via board.ts/editorScene.ts) : ce qu'on
// voit dans l'editeur reste exactement ce qu'on verra en jeu.

let inEditorMode = false;
/** Vrai pendant une bataille lancee depuis "Tester le scenario" (voir
 *  testScenario) : la sim/le rendu de bataille tournent normalement (memes
 *  regles, meme flux que le jeu reel), seule la reaction a la fin de la
 *  bataille change (retour a l'editeur plutot que l'ecran de fin de vague,
 *  voir la boucle plus bas). Distinct de inEditorMode : les deux ne sont
 *  jamais vrais en meme temps (le clic editeur est desactive pendant le test,
 *  exactement comme pendant une bataille normale). */
let inTestMode = false;
let editorState: EditorState | null = null;
let editorAssets: EnvironmentAssets | null = null;
let editorGhost: THREE.Object3D | null = null;
// Map d'origine de la session d'edition en cours : l'arene officielle du Mode
// survie complete (SURVIVAL_ARENA_MAP, unites de scenario comprises) par defaut,
// remplacee par le fichier charge via "Charger une carte" (voir onLoad) —
// c'est elle qui fournit le nom et la version au moment d'exporter (voir
// mapSerializer.ts, exportMapDef) ; tout le reste vient de l'EditorState.
let editorBaseMap: MapDef = SURVIVAL_ARENA_MAP;

/** Brouillon de l'editeur "propre" (E5) : export canonique de la carte au
 *  dernier etat ouvert, charge ou enregistre — null pour une carte jamais
 *  enregistree (Nouvelle carte). La carte est "non enregistree" des que son
 *  export actuel en differe : seule compte la donnee reellement sauvegardee
 *  (pas la selection, la camera, l'outil, la recherche...), et un Ctrl+Z
 *  qui revient a cet etat la rend propre de nouveau. */
let editorCleanExport: string | null = null;

/** Export de la carte en cours, cellules et territoire tries : deux etats
 *  egaux ne different jamais par le seul ordre de ces listes (une case
 *  supprimee puis restauree par Ctrl+Z revient a la fin de la liste). */
function editorExportKey(): string | null {
  if (!editorState) return null;
  const map = exportMapDef(editorState, editorBaseMap);
  const byZX = (a: { x: number; z: number }, b: { x: number; z: number }) => a.z - b.z || a.x - b.x;
  return JSON.stringify({ ...map, cells: [...(map.cells ?? [])].sort(byZX), territory: map.territory ? [...map.territory].sort(byZX) : undefined });
}

function isEditorDirty(): boolean {
  if (!editorState) return false;
  return editorCleanExport === null || editorExportKey() !== editorCleanExport;
}

/** La carte en cours devient l'etat propre (ouverture, chargement,
 *  enregistrement). */
function markEditorClean(): void {
  editorCleanExport = editorExportKey();
  updateEditorMapStatus();
}

function updateEditorMapStatus(): void {
  if (editorState) editorUI.setMapStatus(editorBaseMap.name, isEditorDirty());
}

/** Indicateur de la barre du haut recalcule une fois par image au plus
 *  (les rafraichissements de l'editeur peuvent s'enchainer, par exemple
 *  pendant un glisser). */
let editorMapStatusPending = false;
function scheduleEditorMapStatus(): void {
  if (editorMapStatusPending) return;
  editorMapStatusPending = true;
  requestAnimationFrame(() => {
    editorMapStatusPending = false;
    updateEditorMapStatus();
  });
}

/** Protection du brouillon, commune a Retour au menu, Charger une carte et
 *  Nouvelle carte : vrai si l'action peut continuer (carte propre, ou
 *  abandon confirme). `action` complete la question. */
function confirmDiscardEditorDraft(action: string): boolean {
  if (!isEditorDirty()) return true;
  return window.confirm(`Des modifications ne sont pas enregistrées.
${action} et les perdre ?`);
}

/** Carte procedurale dans l'editeur (2026-11-03) : le VRAI generateur de la
 *  Survie (generateSurvivalMap, meme graine = meme carte qu'en jeu), chargee
 *  comme une MapDef ordinaire (editable, enregistree telle quelle). Elle
 *  remplace le brouillon : historique remis a zero (point de depart),
 *  jamais enregistree tant qu'elle ne l'a pas ete ; vue globale ensuite.
 *  Le Heros, les vagues et les minuteurs ne sont pas dans la carte : ils
 *  naissent au lancement d'une partie (la Baliste n'y est qu'une position). */
async function generateEditorMap(seed: number, richness: SurvivalRichness): Promise<void> {
  const map = generateSurvivalMap(seed, withBuildingPlans(richness));
  await ensureModels(obstacleModelKeys(expandMapCamps(map).obstacles));
  resetEditorWithMap(map);
  editorCleanExport = null;
  updateEditorMapStatus();
  resetEditorCamera();
}

// --- Apercu de la survie dans l'editeur (2026-11-18, DESIGN_DECISIONS.md G55) ---------------------

/** Apercu en LECTURE SEULE du monde exact d'une partie de Survie (graine, multiplicateur de surface) :
 *  meme carte que la partie (run/survivalWorld.ts), meme plateau (createBoard), tous les decors reveles,
 *  sans brouillard de guerre (aucun en editeur), sans voile de brume ni brume atmospherique. Camp de
 *  depart (batiments, palissade, Heros et Villageois), camps neutres (gardes, coffre), barils et petits
 *  tas par les marqueurs de l'editeur. `editorState` vaut null : aucun outil d'edition n'agit.
 *  Simulation suspendue (timeScale 0). Camera : recul et plans de coupe etendus (Renderer.setDepthReach),
 *  vue entiere haute, zoom proportionnel qui retrouve l'inclinaison du jeu. */
interface SurvivalPreview {
  seed: number;
  area: number;
  richness: SurvivalRichness;
  map: MapDef;
  field: TerrainHeightField;
  board: Board;
  overlay: THREE.Group;
  /** Generation et construction du plateau (ms). */
  buildMs: number;
  /** La molette fait suivre l'inclinaison au zoom (jusqu'a un geste d'inclinaison a la main). */
  autoTilt: boolean;
  timeScaleBefore: number;
}
let survivalPreview: SurvivalPreview | null = null;
let survivalPreviewBusy = false;
/** Inclinaison de la vue entiere, hauteur de vue a partir de laquelle elle est atteinte au zoom,
 *  facteur de zoom par cran de molette. */
const PREVIEW_OVERVIEW_PITCH = 70;
const PREVIEW_TILT_HEIGHT = 140;
const PREVIEW_ZOOM_FACTOR = 1.15;
/** Paquets de decors et morceaux de sol de l'apercu (cases) : vue entiere en ~1 000 appels de dessin
 *  au lieu de ~10 000 (meme rendu). Hauteur de vue au-dela de laquelle les marqueurs detailles (gardes,
 *  coffres, barils, tas : moins d'un pixel) laissent place aux disques des camps. */
const PREVIEW_DECOR_CHUNK = 128;
const PREVIEW_TERRAIN_CHUNK = 64;
const PREVIEW_DETAIL_HEIGHT = 160;

async function openSurvivalPreview(seedInput: number, areaInput: number, richnessInput: SurvivalRichness): Promise<void> {
  if (survivalPreviewBusy || !inEditorMode || !editorAssets) return;
  const seed = seedInput >>> 0;
  const dims = survivalWorldDims(areaInput);
  const area = dims.area;
  // Memes parametres : rien a regenerer, seulement le cadrage.
  const richness = survivalRichness(richnessInput);
  if (survivalPreview && survivalPreview.seed === seed && survivalPreview.area === area && richnessQuery(survivalPreview.richness) === richnessQuery(richness)) {
    frameSurvivalPreview();
    return;
  }
  if (!confirmDiscardEditorDraft('Ouvrir l’aperçu de la survie')) return;
  survivalPreviewBusy = true;
  editorUI.setSeed(seed);
  editorUI.setArea(area);
  editorUI.setRichness(richness);
  // Ecran de chargement commun (2026-11-18, ui/loadingScreen.ts), affiche avant tout travail : generation
  // hors du fil principal (run/survivalWorld.ts), puis plateau construit avec sa progression.
  loadingScreen.begin('Aperçu de la survie', `graine ${seed} · surface ×${area} · ${dims.size} × ${dims.size}\n${richnessText(richness)}`, [GENERATION_STAGE, ...BOARD_STAGES, { id: 'overlay', label: 'Marqueurs de l’aperçu', weight: 2 }, DISPLAY_STAGE]);
  sceneRenderHeld = true;
  await nextPaint();
  const t0 = performance.now();
  let failed = false;
  try {
    const request = ++worldRequest;
    const map = await generateSurvivalWorld(seed, area, withBuildingPlans(richness), (fraction, step) => loadingScreen.stage('generation', fraction, `Génération du monde : ${SURVIVAL_GEN_LABELS[step]}`));
    // Une demande plus recente a pris la main : cet apercu n'est pas construit.
    if (request !== worldRequest) return;
    loadingScreen.stage('terrain', 0);
    await nextPaint();
    closeSurvivalPreview(false);
    clearEditorForPreview();
    const field = resolveMapHeightField(map);
    // Relief et variantes du sol de cette carte avant toute pose au sol.
    setActiveTerrain(field);
    groundVariationMap = map;
    setGroundVariation(map.generator?.seed ?? 0, startingBaseLayoutOf(map)?.origin ?? null);
    const previewBoard = await createBoard(map, undefined, { revealAll: true, groundMist: false, decorChunk: PREVIEW_DECOR_CHUNK, terrainChunk: PREVIEW_TERRAIN_CHUNK, onProgress: boardLoadingProgress() });
    loadingScreen.stage('overlay', null);
    await nextPaint();
    previewBoard.gridLines.visible = false;
    previewBoard.zones.visible = false;
    // Aucun voile de brume dans l'apercu (celui du plateau du jeu est rendu a la sortie).
    setActiveGroundMist(null);
    const overlay = buildSurvivalPreviewOverlay(map, editorAssets);
    renderer.scene.add(previewBoard.group, overlay);
    survivalPreview = { seed, area, richness, map, field, board: previewBoard, overlay, buildMs: performance.now() - t0, autoTilt: true, timeScaleBefore: loop.timeScale };
    loop.timeScale = 0;
    renderer.setDepthReach(dims.radius + 40);
    editorUI.setPreviewMode(`Aperçu de la survie (lecture seule)\ngraine ${seed} · surface ×${area} · ${map.width} × ${map.height} · ${resolveMapCells(map).length.toLocaleString('fr-FR')} cases\n${richnessText(richness)}`, { seed, area, richness, link: survivalGameLink(seed, area, richness) });
    editorUI.setGenerationInfo(survivalPreviewInfoLines(survivalPreview));
    editorUI.setMapStatus(`Aperçu survie · graine ${seed} · ×${area}`, false);
    frameSurvivalPreview();
    // Fin : premieres images de l'apercu rendues (shaders compiles).
    loadingScreen.stage('display', null);
    sceneRenderHeld = false;
    await nextPaint();
    await nextPaint();
  } catch (err) {
    failed = true;
    console.error(err);
    loadingScreen.fail(`L’aperçu n’a pas pu être préparé.\n${err instanceof Error ? err.message : String(err)}`, 'Fermer', () => loadingScreen.hide());
    if (survivalPreview) closeSurvivalPreview(true);
    else {
      // Echec avant l'apercu : etat du jeu rendu, carte vierge editable.
      setActiveContactMap(board.contact);
      restoreBoardGround();
      setActiveGroundMist(board.mist ?? null);
      groundVariationMap = undefined;
      editorBoardGroup.visible = true;
      resetEditorWithMap(createBlankMap());
      markEditorClean();
    }
  } finally {
    survivalPreviewBusy = false;
    sceneRenderHeld = false;
    if (!failed) loadingScreen.hide();
  }
}

/** Retire le brouillon de l'editeur (etat, maillages, marqueurs, historique) avant un apercu. */
function clearEditorForPreview(): void {
  editorState = null;
  ringRotateDrag = null;
  editorObjectsGroup.clear();
  editorMeshes.clear();
  retiredEditorMeshes.clear();
  editorUnitsGroup.clear();
  editorUnitMeshes.clear();
  editorUnitMeshTeams.clear();
  editorBuildingsGroup.clear();
  editorBuildingMeshes.clear();
  for (const child of [...editorWallsGroup.children]) disposeWallPieceView(child);
  editorWallsGroup.clear();
  editorWallsKey = '';
  clearEditorFeatureViews();
  clearEditorGhost();
  transformControls.detach();
  editorHistory.clear();
  editorSelectionRing.visible = false;
  editorUI.hideProperties();
  editorBoardGroup.clear();
  editorBoardGroup.visible = false;
  editorCleanExport = null;
}

/** Ferme l'apercu : plateau et marqueurs liberes, ombre de contact et voile de brume du jeu rendus,
 *  camera et simulation remises ; `reloadBlank` : l'editeur repart d'une carte vierge editable. */
function closeSurvivalPreview(reloadBlank: boolean): void {
  const p = survivalPreview;
  if (!p) return;
  survivalPreview = null;
  renderer.scene.remove(p.board.group, p.overlay);
  p.board.tufts?.dispose();
  p.board.contact.dispose();
  p.board.water.dispose();
  p.board.pathMask?.dispose();
  p.board.terrain.dispose();
  p.board.gridLines.geometry.dispose();
  p.board.decor?.group.traverse((o) => {
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
  p.overlay.traverse((o) => {
    if (!o.userData['editorMarker']) return;
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    (mesh.material as THREE.Material | undefined)?.dispose?.();
  });
  setActiveContactMap(board.contact);
  restoreBoardGround();
  setActiveGroundMist(board.mist ?? null);
  renderer.setDepthReach(0);
  loop.timeScale = p.timeScaleBefore;
  groundVariationMap = undefined;
  editorUI.setPreviewMode(null);
  editorUI.setGenerationInfo(null);
  editorBoardGroup.visible = true;
  if (reloadBlank) {
    resetEditorWithMap(createBlankMap());
    markEditorClean();
  }
}

/** Camp de depart (batiments, palissade, Villageois), camps neutres (marqueur, gardes, coffre), barils et
 *  petits tas : ce que le plateau ne dessine pas (entites et vues de la partie). Aucun Heros depuis le
 *  2026-11-21 (G63) : la Survie commence sans Heros, l'apercu montre le meme depart qu'une nouvelle partie. */
function buildSurvivalPreviewOverlay(map: MapDef, assets: EnvironmentAssets): THREE.Group {
  const root = new THREE.Group();
  if (map.ballista) root.add(editorStartMarker(map.ballista.x, map.ballista.z, startingBaseLayoutOf(map), assets, false, false));
  // Detail (hauteur de vue sous PREVIEW_DETAIL_HEIGHT) : camps (gardes, coffre, marqueur), barils.
  const detail = new THREE.Group();
  detail.name = 'preview-detail';
  let id = -1;
  for (const camp of map.camps ?? []) detail.add(editorFeatureView({ id: id--, kind: 'camp', camp }, false, assets, false));
  for (const destructible of map.destructibles ?? []) detail.add(editorFeatureView({ id: id--, kind: 'destructible', destructible }, false, assets));
  // Vue haute : un disque par camp neutre (rouge : grand, orange : petit), lisible a l'echelle de la carte.
  const overview = new THREE.Group();
  overview.name = 'preview-overview';
  overview.visible = false;
  for (const camp of map.camps ?? []) {
    const large = getCampKind(camp.kind).layout !== 'small';
    const disc = markerMesh(new THREE.CircleGeometry(large ? 6 : 5, 32), new THREE.MeshBasicMaterial({ color: large ? 0xe0412f : 0xf39c12, transparent: true, opacity: 0.8, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(camp.x, surfaceY(camp.x, camp.z) + 2.5, camp.z);
    overview.add(disc);
  }
  root.add(detail, overview);
  return root;
}

/** Niveau de detail des marqueurs de l'apercu selon la hauteur de vue (chaque image). */
function updateSurvivalPreviewDetail(): void {
  const p = survivalPreview;
  if (!p) return;
  const far = renderer.getViewState().viewHeight > PREVIEW_DETAIL_HEIGHT;
  const detail = p.overlay.getObjectByName('preview-detail');
  const overview = p.overlay.getObjectByName('preview-overview');
  if (detail) detail.visible = !far;
  if (overview) overview.visible = far;
}

function survivalPreviewInfoLines(p: SurvivalPreview): string[] {
  const m = p.map;
  const count = (test: (o: ObstacleDef) => boolean) => m.obstacles.filter(test).length;
  const camps = m.camps ?? [];
  const small = camps.filter((c) => getCampKind(c.kind).layout === 'small').length;
  return [
    `Graine ${p.seed} · surface ×${p.area} · ${m.width} × ${m.height} · ${resolveMapCells(m).length.toLocaleString('fr-FR')} cases`,
    `Richesse : ${richnessText(p.richness)}${p.richness.biome === 'auto' && generatedBiome(m.generator) ? ` (${generatedBiome(m.generator)!.toLowerCase()})` : ''}`,
    `Arbres ${count((o) => o.kind === 'tree')} · gisements : pierre ${count((o) => o.kind === 'rock' && !o.ore)}, or ${count((o) => o.kind === 'rock' && o.ore === 'gold')}`,
    `Camps ${camps.length} (petits ${small}, grands ${camps.length - small}) · barils ${(m.destructibles ?? []).length} · préparé en ${(p.buildMs / 1000).toFixed(1).replace('.', ',')} s`,
  ];
}

/** « Vue entière » : toute la carte, petite marge, vue haute, orientation de la Survie. */
function frameSurvivalPreview(): void {
  const p = survivalPreview;
  if (!p) return;
  p.autoTilt = true;
  renderer.setViewState({ ...renderer.getViewState(), yawDeg: CAMERA.survivalYawDeg, pitchDeg: PREVIEW_OVERVIEW_PITCH });
  renderer.frameBox({ ...computeMapCellBounds(resolveMapCells(p.map)), height: 4 }, 24);
}

/** « Centrer sur le camp » : le village, a hauteur et inclinaison de jeu. */
function centerSurvivalPreviewOnCamp(): void {
  const p = survivalPreview;
  if (!p) return;
  const c = startingBaseLayoutOf(p.map)?.origin ?? p.map.ballista ?? { x: 0, z: 0 };
  p.autoTilt = true;
  renderer.setViewState({ yawDeg: CAMERA.survivalYawDeg, pitchDeg: CAMERA.pitchDeg, viewHeight: CAMERA.survivalViewHeight, targetX: c.x, targetZ: c.z });
}

/** Molette dans l'apercu : zoom proportionnel (un cran = x1,15) et, tant qu'aucune inclinaison n'a
 *  ete choisie a la main, inclinaison du jeu a hauteur de jeu, vue haute en vue entiere. */
function zoomSurvivalPreview(direction: number): void {
  const p = survivalPreview;
  if (!p || direction === 0) return;
  const { viewHeight, min, max } = renderer.zoomRange();
  const next = Math.min(max, Math.max(min, viewHeight * (direction > 0 ? PREVIEW_ZOOM_FACTOR : 1 / PREVIEW_ZOOM_FACTOR)));
  renderer.adjustZoom(next - viewHeight);
  if (!p.autoTilt) return;
  const t = Math.min(1, Math.max(0, (next - CAMERA.survivalViewHeight) / (PREVIEW_TILT_HEIGHT - CAMERA.survivalViewHeight)));
  renderer.setViewState({ ...renderer.getViewState(), pitchDeg: CAMERA.pitchDeg + (PREVIEW_OVERVIEW_PITCH - CAMERA.pitchDeg) * t });
}

/** Comptes de la carte EN COURS d'edition (panneau d'informations de
 *  l'editeur, 2026-11-03) : toujours l'etat actuel, jamais une statistique
 *  figee de la graine (ajout, suppression, generation, chargement). */
function editorInfoLines(state: EditorState): string[] {
  let trees = 0, stone = 0, gold = 0, berries = 0, smallStone = 0, smallGold = 0;
  for (const o of state.obstacles) {
    const r = resourceOfObstacle(o);
    if (r === 'wood') trees++;
    else if (r === 'stone') { stone++; if (isSmallDeposit(o)) smallStone++; }
    else if (r === 'gold') { gold++; if (isSmallDeposit(o)) smallGold++; }
    else if (r === 'food') berries++;
  }
  const smallNote = (n: number) => (n > 0 ? ` (dont ${n} petit${n > 1 ? 's' : ''})` : '');
  const camps = state.features.filter((f): f is Extract<EditorFeature, { kind: 'camp' }> => f.kind === 'camp');
  const barrels = state.features.filter((f) => f.kind === 'destructible').length + camps.reduce((n, f) => n + campLayoutOf(f.camp).barrels.length, 0);
  const small = camps.filter((f) => getCampKind(f.camp.kind).layout === 'small').length;
  const relief = state.elevationCells.filter((e) => e.level > 0 || e.slope).length;
  const ramps = state.elevationCells.filter((e) => e.slope).length;
  const levels = camps.map((f) => f.camp.level ?? 1);
  return [
    `Graine ${state.generator?.seed ?? '—'}${generatedBiome(state.generator) ? ` · Biome ${generatedBiome(state.generator)}${state.generator?.biomeAuto ? ' (tiré de la graine)' : ''}` : ''} · Départ Survie ${state.ballistaExplicit ? `(${state.ballista.x.toFixed(1)} ; ${state.ballista.z.toFixed(1)})` : 'absent'}`,
    `Arbres ${trees} · gisements : pierre ${stone}${smallNote(smallStone)}, or ${gold}${smallNote(smallGold)} · buissons de baies ${berries}`,
    `Barils ${barrels}`,
    `Camps ${camps.length} (petits ${small}, grands ${camps.length - small})${levels.length > 0 ? ` · niveaux ${Math.min(...levels)}–${Math.max(...levels)}` : ''}`,
    `Relief : ${relief} cases surélevées, dont ${ramps} rampes`,
  ];
}

/** Panneau d'informations et validation de Survie, refaits a chaque
 *  changement de la carte (refreshEditorObjects) ; DOM retouche seulement
 *  quand le texte change. */
let editorInfoKey = '';
function refreshEditorInfo(): void {
  if (!editorState) return;
  const lines = editorInfoLines(editorState);
  const validation = editorState.survivalValidation();
  const key = JSON.stringify([lines, validation]);
  if (key === editorInfoKey) return;
  editorInfoKey = key;
  editorUI.setGenerationInfo(lines, validation);
}

/** Vues des elements de carte Survie (2026-11-03) : camp = disque de sa
 *  clairiere, mat, et TOUT ce qui en derive (decor, coffre, gardes, barils :
 *  data/campLayout.ts), cliquable d'un bloc ; tas = pastille (bois /
 *  pierre) ; baril = petit cylindre ; Depart Survie = anneau et fanion bleus
 *  sous la Baliste. Selection : jaune. Reconstruites quand la liste, une
 *  position, un niveau, la selection ou le depart changent. Rendu de
 *  l'editeur seulement. */
function syncEditorFeatureViews(): void {
  if (!editorState || !editorAssets) return;
  const sel = editorState.selection?.kind === 'feature' ? editorState.selection.id : null;
  const key = JSON.stringify([editorState.features.map((f) => [f.id, f.kind, featurePosition(f), f.kind === 'camp' ? [f.camp.kind, f.camp.level ?? 1, f.camp.facing ?? null] : null]), sel, editorState.ballistaExplicit ? editorState.ballista : null, editorState.startingBase ?? null]);
  if (key === editorFeaturesKey) return;
  clearEditorFeatureViews();
  editorFeaturesKey = key;
  for (const f of editorState.features) editorFeaturesGroup.add(editorFeatureView(f, f.id === sel, editorAssets));
  if (editorState.ballistaExplicit) editorFeaturesGroup.add(editorStartMarker(editorState.ballista.x, editorState.ballista.z, editorState.startingBaseLayout, editorAssets));
}

/** Libere les marqueurs propres a l'editeur (tagges `editorMarker`) ; les
 *  modeles partages (decor, unites, barils) ne sont jamais liberes. */
function clearEditorFeatureViews(): void {
  for (const child of editorFeaturesGroup.children) {
    child.traverse((o) => {
      if (!o.userData['editorMarker']) return;
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      (mesh.material as THREE.Material | undefined)?.dispose?.();
    });
  }
  editorFeaturesGroup.clear();
  editorFeaturesKey = '';
}

function markerMesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData['editorMarker'] = true;
  return mesh;
}

/** Marqueur du Depart Survie (position de la Baliste principale) : anneau bleu au sol et fanion ; camp de
 *  depart derive (2026-11-04, config/startingBase.ts) : batiments, enceinte et porte, Villageois tels qu'au
 *  lancement, et contour bleu de l'emprise reservee. `withHero` : le Heros d'essai a sa place (layout.hero),
 *  celui que « Tester le scenario » cree (setupTestBattle) ; faux pour l'apercu de la Survie, qui commence
 *  sans Heros depuis le 2026-11-21 (G63). Unites et batiments dessines portent `startUnit` / `startBuilding`
 *  (identifiant, rendu seulement : comparaison avec une partie, tests). Tout le groupe est tague
 *  `startMarker` : un clic sur l'une de ses pieces selectionne le Depart. */
function editorStartMarker(x: number, z: number, layout: StartingBaseLayout | null, assets: EnvironmentAssets, withSources = true, withHero = true): THREE.Object3D {
  const root = new THREE.Group();
  root.userData['startMarker'] = true;
  const group = new THREE.Group();
  group.position.set(x, surfaceY(x, z), z);
  const ring = markerMesh(new THREE.RingGeometry(2.0, 2.35, 48), new THREE.MeshBasicMaterial({ color: 0x4aa3ff, transparent: true, opacity: 0.55, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  const mast = markerMesh(new THREE.CylinderGeometry(0.07, 0.07, 3.6, 8), new THREE.MeshBasicMaterial({ color: 0x1d5fa8 }));
  mast.position.set(-1.6, 1.8, -1.6);
  const flag = markerMesh(new THREE.BoxGeometry(0.8, 0.45, 0.04), new THREE.MeshBasicMaterial({ color: 0x4aa3ff }));
  flag.position.set(-1.2, 3.3, -1.6);
  group.add(ring, mast, flag);
  root.add(group);
  if (!layout) return root;
  root.add(reservedOutline(layout.reserved, 0x4aa3ff));
  for (const b of layout.buildings) {
    const o = gameplayBuildingObstacle(b.buildingId, b.x, b.z, b.rotationY, b.modelVariant);
    const mesh = buildObstacleMesh(o, assets);
    placeObstacleMesh(mesh, o);
    mesh.rotation.y = b.rotationY;
    mesh.userData['startBuilding'] = b.buildingId;
    root.add(mesh);
  }
  // Camp sans palissade depuis le 2026-12-05 (config/startingBase.ts, STARTING_BASE_WALLS_BUILT) : l'editeur ne la montre plus.
  for (const line of STARTING_BASE_WALLS_BUILT ? layout.walls : []) {
    const type = getWallType(line.type);
    segmentWallLine(line, type.segmentLength).forEach((s, i) => root.add(buildWallPieceView(s, line.gates?.includes(i) === true)));
  }
  // Gisements et bosquet garantis (2026-11-05) : memes rochers et arbres
  // que ceux de la carte, derives du Depart (ils le suivent), jamais des
  // objets de l'editeur.
  // Apercu de la survie (withSources faux) : ces sources sont deja dans le plateau de la carte etendue.
  for (const o of withSources ? startingBaseObstacles(layout) : []) {
    const mesh = buildObstacleMesh(o, assets);
    placeObstacleMesh(mesh, o);
    if (o.kind === 'tree') mesh.userData['startTree'] = true;
    else if (resourceOfObstacle(o) === 'food') mesh.userData['startBerry'] = true;
    else mesh.userData['startDeposit'] = o.ore ?? 'stone';
    root.add(mesh);
  }
  for (const u of [...(withHero ? [{ unitId: HERO_UNIT_ID, ...layout.hero }] : []), ...layout.units]) {
    const mesh = buildUnit(u.unitId, 'player');
    mesh.position.set(u.x, surfaceY(u.x, u.z), u.z);
    mesh.userData['startUnit'] = u.unitId;
    root.add(mesh);
  }
  return root;
}

/** Contour (au sol) du disque reserve au camp de depart. Marqueur de
 *  l'editeur (libere avec les autres). */
function reservedOutline(disc: StartingBaseDisc, color: number): THREE.Object3D {
  const y = (px: number, pz: number) => surfaceY(px, pz) + 0.08;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const px = disc.x + Math.cos(a) * disc.radius;
    const pz = disc.z + Math.sin(a) * disc.radius;
    pts.push(new THREE.Vector3(px, y(px, pz), pz));
  }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 }));
  line.userData['editorMarker'] = true;
  return line;
}

function editorFeatureView(f: EditorFeature, selected: boolean, assets: EnvironmentAssets, withCampDecor = true): THREE.Object3D {
  const { x, z } = featurePosition(f);
  const group = new THREE.Group();
  group.userData['featureId'] = f.id;
  const mat = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color: selected ? 0xffd34d : color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  if (f.kind === 'camp') {
    // Marqueurs (clairiere, mat) au centre ; tout le derive en coordonnees
    // monde, pour que cliquer un garde, le coffre, la tente, le feu ou un
    // baril selectionne le camp entier.
    const layout = campLayoutOf(f.camp);
    const kind = getCampKind(f.camp.kind);
    const center = new THREE.Group();
    center.position.set(x, surfaceY(x, z), z);
    const zone = markerMesh(new THREE.CircleGeometry(layout.radius, 40), mat(0xc0392b, 0.22));
    zone.rotation.x = -Math.PI / 2;
    zone.position.y = 0.04;
    const mast = markerMesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8), mat(0x7a2418));
    mast.position.y = 1.2;
    const flag = markerMesh(new THREE.BoxGeometry(0.7, 0.4, 0.04), mat(0xe74c3c));
    flag.position.set(0.38, 2.15, 0);
    center.add(zone, mast, flag);
    group.add(center);
    // Apercu de la survie (withCampDecor faux) : decor dans le plateau, barils de la carte etendue a part.
    for (const o of withCampDecor ? layout.props : []) {
      const mesh = buildObstacleMesh(o, assets);
      placeObstacleMesh(mesh, o);
      if (o.rotationY !== undefined) mesh.rotation.y = o.rotationY;
      group.add(mesh);
    }
    for (const b of withCampDecor ? layout.barrels : []) {
      const o: ObstacleDef = { kind: 'prop', tilesX: 1, tilesZ: 1, propModel: 'kaykit_barrel', x: b.x, z: b.z, scale: 0.28 };
      const mesh = buildObstacleMesh(o, assets);
      placeObstacleMesh(mesh, o);
      group.add(mesh);
    }
    const chest = markerMesh(new THREE.BoxGeometry(0.7, 0.45, 0.45), mat(0x8a5a2a));
    chest.position.set(layout.chest.x, surfaceY(layout.chest.x, layout.chest.z) + 0.23, layout.chest.z);
    chest.rotation.y = layout.chest.rotationY;
    group.add(chest);
    kind.guards.forEach((unitId, i) => {
      const post = layout.guardPosts[i];
      if (!post) return;
      const mesh = buildUnit(unitId, 'enemy');
      mesh.position.set(post.x, surfaceY(post.x, post.z), post.z);
      mesh.rotation.y = Math.PI;
      group.add(mesh);
    });
    return group;
  }
  group.position.set(x, surfaceY(x, z), z);
  const barrel = markerMesh(new THREE.CylinderGeometry(0.28, 0.28, 0.6, 12), mat(0x8b5a2b));
  barrel.position.y = 0.3;
  group.add(barrel);
  return group;
}

/** Remplace la carte de l'editeur (chargement, nouvelle carte) : etat,
 *  maillages et historique repartent de zero. */
function resetEditorWithMap(map: MapDef): void {
  closeSurvivalPreview(false);
  editorBaseMap = map;
  ringRotateDrag = null;
  editorState = new EditorState(map);
  editorObjectsGroup.clear();
  editorMeshes.clear();
  retiredEditorMeshes.clear();
  editorUnitsGroup.clear();
  editorUnitMeshes.clear();
  editorUnitMeshTeams.clear();
  editorBuildingsGroup.clear();
  editorBuildingMeshes.clear();
  clearEditorFeatureViews();
  clearEditorGhost();
  transformControls.detach();
  editorHistory.clear();
  editorInfoKey = '';
  if (map.generator) {
    editorUI.setSeed(map.generator.seed);
    editorUI.setRichness(survivalRichness(map.generator));
  }
  rebuildEditorBoard();
  editorUI.setMapSize(editorState.width, editorState.height);
  refreshEditorObjects();
  frameEditorMap();
}

// Fermeture / rechargement de l'onglet avec un brouillon non enregistre
// (editeur ou test du scenario) : avertissement standard du navigateur.
window.addEventListener('beforeunload', (event) => {
  if ((inEditorMode || inTestMode) && isEditorDirty()) {
    event.preventDefault();
    event.returnValue = '';
  }
});

// Plateau visuel de la bataille de test ("Tester le scenario") — separe de
// `board` (le plateau du jeu reel, jamais touche par un test) pour ne pas
// avoir a le reconstruire a chaque aller-retour. Construit a l'entree du
// test, retire de la scene au retour dans l'editeur.
let testBoard: Board | null = null;
/** Map REELLE active juste avant "Tester le scenario" (voir testScenario),
 *  restauree au retour : le plateau visuel du jeu (`board`, masque mais
 *  jamais reconstruit pendant le test) a ete construit pour elle. */
let mapBeforeTest: MapDef = survivalBaseMap;

// Mesh par id d'obstacle deja construit, pour eviter de rappeler
// createRock/createTreeObstacle (qui tirent leur composition/orientation au
// hasard a CHAQUE appel) sur un objet que rien n'a modifie — voir
// refreshEditorObjects. Sans ce cache, n'importe quel clic ailleurs sur le
// plateau faisait "sauter" tous les arbres/rochers deja poses (bug remonte
// par Antoine).
const editorMeshes = new Map<number, THREE.Group>();
/** Maillages des decors retires de la carte (suppression, pose annulee),
 *  gardes pour etre reutilises si l'historique les remet : un decor sans
 *  rotationY garde ainsi l'orientation aleatoire tiree a sa creation.
 *  Vide en meme temps que editorMeshes (chargement, sortie de l'editeur). */
const retiredEditorMeshes = new Map<number, THREE.Group>();

// Meme principe pour les unites, plus une trace du dernier camp rendu par id :
// une unite trainee de l'autre cote du plateau doit changer de couleur, ce
// qui n'est possible qu'en reconstruisant son mesh (buildUnit fabrique des
// boites deja teintees, la couleur n'est pas une propriete qu'on peut changer
// en place) — mais seulement quand son camp a REELLEMENT change, pas a
// chaque frame.
const editorUnitMeshes = new Map<number, THREE.Group>();
const editorUnitMeshTeams = new Map<number, Team>();
/** Anneau de selection de chaque unite selectionnee, seule ou en groupe
 *  (voir EditorState.selectUnits) : l'anneau commun aux unites
 *  (render/unitSelectionRing.ts), a la couleur de son camp, ajoute comme
 *  enfant du mesh de cette unite. Distinct de editorSelectionRing, reserve
 *  aux decors et a la Baliste. */
const editorUnitRings = new Map<number, THREE.Mesh>();

const editorObjectsGroup = new THREE.Group();
const editorUnitsGroup = new THREE.Group();
const editorGhostGroup = new THREE.Group();
/** Batiments gameplay du scenario (onglet « Bâtiments ») : groupe et
 *  maillages propres, distincts des decors (editorObjectsGroup). */
const editorBuildingsGroup = new THREE.Group();
const editorBuildingMeshes = new Map<number, THREE.Object3D>();
/** Murs V2 du brouillon (render/palisade.ts, memes pieces qu'en jeu),
 *  reconstruits quand la liste des lignes change. */
const editorWallsGroup = new THREE.Group();
let editorWallsKey = '';
/** Elements de carte Survie (2026-11-03) : marqueurs des camps (zone et
 *  centre), petits tas et barils ; reconstruits quand la liste ou la
 *  selection change. */
const editorFeaturesGroup = new THREE.Group();
editorFeaturesGroup.name = 'editor-features';
let editorFeaturesKey = '';
renderer.scene.add(editorObjectsGroup, editorUnitsGroup, editorBuildingsGroup, editorWallsGroup, editorFeaturesGroup, editorGhostGroup);

// Sol/grille/zones PROPRES a l'editeur, distincts de ceux de la partie en
// cours (board.group) : necessaire pour le redimensionnement (Antoine,
// 2026-08-08) — changer la taille d'un brouillon dans l'editeur ne doit pas
// changer la taille du plateau reellement en jeu tant que la carte n'est pas
// explicitement testee/chargee (fonctionnalite pas encore construite). Toute
// la partie en cours (board.group, qui inclut son sol/grille/zones/obstacles/
// decor) est masquee en entrant dans l'editeur et reaffichee en sortant.
const editorBoardGroup = new THREE.Group();
editorBoardGroup.visible = false;
renderer.scene.add(editorBoardGroup);

/** Reconstruit entierement le sol/la grille/les zones de l'editeur a la
 *  taille courante de editorState — pas de mise a jour incrementale
 *  (meme logique que refreshEditorObjects pour les obstacles : la taille ne
 *  change pas a chaque frame, reconstruire au clic sur "Appliquer" est bien
 *  assez rare pour rester simple). */
function rebuildEditorBoard(): void {
  if (!editorState) return;
  syncActiveTerrain();
  // Les dalles et la grille sont reconstruites a chaque changement de case
  // (y compris pendant un trait de pinceau) : leurs geometries et materiaux
  // sont liberes. Les textures du sol sont partagees (render/textures.ts) et
  // les zones utilisent des ressources partagees : jamais liberees ici.
  for (const child of editorBoardGroup.children) {
    if (child === editorZonesGroup || child === editorTerrainView?.group) continue;
    child.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.geometry) return;
      mesh.geometry.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) material?.dispose();
    });
  }
  editorBoardGroup.clear();
  // Terrain PAR CELLULE (2026-08-16, chantier map irreguliere) : reflete
  // exactement editorState.cells, y compris les trous crees via l'outil
  // Supprimer case — jamais un simple rectangle width x height.
  const cells = editorState.cells;
  const field = editorState.heightField();
  // Sol en morceaux (render/terrainChunks.ts) : un coup de pinceau Surface
  // ne reconstruira que les morceaux touches ; la meme vue est gardee, et un
  // nouveau relief (memes cases, memes surfaces) ne reconstruit que les
  // morceaux proches des cases changees.
  if (!editorTerrainView) editorTerrainView = new ChunkedTerrainView();
  editorTerrainView.rebuild(cells, field, editorState.surfaceIndex);
  refreshEditorWaterField();
  editorBoardGroup.add(editorTerrainView.group);
  editorBoardGroup.add(buildCellGridLines(cells, COLORS.gridLine, field));
  editorZonesGroup = null;
  refreshEditorZones();
  // Hauteur des objets derivee de la surface : apres tout changement du
  // relief (pinceau, annuler / retablir), les decors suivent leur case.
  refreshEditorObjects();
}

/** Zones de l'editeur actuellement affichees (enfant de editorBoardGroup). */
let editorZonesGroup: THREE.Group | null = null;
/** Sol de l'editeur actuellement affiche (son groupe est enfant de editorBoardGroup). */
let editorTerrainView: ChunkedTerrainView | null = null;

/** Met a jour seulement le sol de l'editeur — apres un coup de pinceau
 *  Surface (ou son annulation), purement visuel : seuls les morceaux du sol
 *  autour des cases repeintes sont reconstruits ; ni grille, ni zones, ni
 *  objets, ni relief, ni rien de la simulation ne sont recalcules. */
function refreshEditorTerrainSurfaces(): void {
  if (!editorState || !editorTerrainView) return;
  editorTerrainView.updateSurfaces(editorState.surfaceIndex);
  refreshEditorWaterField();
  scheduleEditorMapStatus();
}

/** Champ de l'eau de l'editeur (G83, render/waterField.ts) : l'eau peinte a la main recoit le meme rendu que l'eau
 *  generee (profondeur, rives, berges humides) ; recalcule apres chaque changement de surfaces (petite carte : rapide).
 *  Avec lui, le sol naturel du brouillon (biome de la carte generee) et la bande G79 de son camp de depart. */
let editorWaterField: WaterField | null = null;
function refreshEditorWaterField(): void {
  if (!editorState) return;
  setActivePathMask(null);
  editorWaterField?.dispose();
  editorWaterField = new WaterField(editorState.cells, editorState.surfaceCells, editorState.rivers);
  setActiveWaterField(editorWaterField);
  const draft = { ballista: editorState.ballista, survivalRules: editorState.survivalRules, startingBase: editorState.startingBase, obstacles: editorState.obstacles, generator: editorState.generator, surfaceCells: editorState.surfaceCells, cells: editorState.cells, width: editorState.width, height: editorState.height, playerUnits: [], enemyUnits: [], name: '', version: 1 } as MapDef;
  setGroundNatural(draft);
  if (groundDemoActive()) placeGroundDemo(draft);
}

/** Eau, sol naturel et bande G79 du plateau affiche (G83 : uniformes partages) : le brouillon dans l'editeur, sinon le
 *  plateau de jeu. Apres un apercu, un test de scenario ou la sortie de l'editeur. */
function restoreBoardGround(): void {
  if (inEditorMode && editorState) {
    refreshEditorWaterField();
    return;
  }
  setActiveWaterField(board.water);
  setActivePathMask(board.pathMask);
  setGroundNatural(currentMap);
  if (groundDemoActive()) placeGroundDemo(currentMap);
}

/** Remplace seulement les zones de l'editeur — apres un coup de pinceau de
 *  territoire, sans reconstruire sol ni grille. Territoire explicite du
 *  brouillon, sinon repli historique (EditorState.resolvedTerritory).
 *  Le camp des unites posees ou deplacees suit ce meme territoire
 *  (EditorState.territoryOwnerAt). */
function refreshEditorZones(): void {
  if (!editorState) return;
  if (editorZonesGroup) editorBoardGroup.remove(editorZonesGroup);
  editorZonesGroup = createZonesGroup(editorState.resolvedTerritory(), editorState.heightField());
  editorBoardGroup.add(editorZonesGroup);
  scheduleEditorMapStatus();
}

// Anneau reutilise pour toute selection : construit une fois a rayon unite,
// puis mis a l'echelle selon l'emprise de l'objet selectionne (voir
// refreshEditorObjects) plutot que de reconstruire la geometrie a chaque fois.
const editorSelectionRing = createEditorSelectionRing(1);
editorSelectionRing.visible = false;
renderer.scene.add(editorSelectionRing);
// Materiau propre a cet anneau (createEditorSelectionRing en cree un par
// anneau) : sa couleur peut changer sans toucher aux autres. Dore pour un
// decor (neutre) ; couleur du camp proprietaire pour la Baliste, meme source
// que l'anneau des unites (render/unitSelectionRing.ts, teamColor).
const editorSelectionRingMaterial = editorSelectionRing.material as THREE.MeshBasicMaterial;
const EDITOR_DECOR_RING_COLOR = editorSelectionRingMaterial.color.getHex();
// Zone de saisie (invisible, plus large que le trait) qui fait de l'anneau la
// poignee de rotation d'un decor selectionne — voir tryStartRingRotate.
const editorRingHitArea = createSelectionRingHitArea();
editorSelectionRing.add(editorRingHitArea);

/**
 * Historique d'annulation de l'éditeur (2026-08-16, Part U de la demande) —
 * voir editor/history.ts. Vidé à chaque changement de carte (entrer dans
 * l'éditeur, charger un fichier) : annuler vers une carte qui n'est plus
 * celle en cours d'édition n'aurait aucun sens. Scope actuel (V1) :
 * déplacement/rotation libres d'un obstacle via TransformControls
 * ci-dessous — la demande d'Antoine porte explicitement sur "le déplacement
 * précis" et "la rotation", pas sur la placement/suppression, laissés
 * inchangés pour cette passe.
 */
const editorHistory = new EditorHistory();

/**
 * Déplacement/rotation précis des décors (2026-08-16, Part M/N de la
 * demande — "si TransformControls est déjà disponible/facile à intégrer,
 * utilise-le proprement"). Attaché UNIQUEMENT à l'obstacle sélectionné (voir
 * refreshEditorObjects) — jamais à une unité, qui reste grid-snappée par
 * clic. Toujours en translation, plan XZ seulement (les décors restent au
 * sol, jamais soulevés) : la rotation passe par l'anneau de sélection (voir
 * ringRotateDrag) et Ctrl+molette, pas par un mode du gizmo.
 */
const transformControls = new TransformControls(renderer.camera, canvas);
transformControls.size = 0.65;
transformControls.showY = false;
transformControls.showXY = false;
transformControls.showYZ = false;
renderer.scene.add(transformControls.getHelper());

/** Vrai tant qu'un glisser de gizmo est en cours (voir 'dragging-changed') —
 *  garde nos propres listeners de clic/pan (qui tournent sur le MEME
 *  canvas) de reagir au clic qui sert a saisir une poignee du gizmo. Le
 *  navigateur livre 'pointerdown' (ecoute en interne par TransformControls)
 *  AVANT 'mousedown' (nos propres listeners) pour un meme clic physique,
 *  donc ce flag est deja a jour au moment ou nos listeners s'executent. */
let transformDragging = false;

/** Transform capture au dernier 'mouseDown' du gizmo — sert a construire UNE
 *  SEULE commande d'annulation au relachement (Part U : "pendant un drag de
 *  2 secondes, ne cree pas 300 entrees Undo"), jamais une par 'objectChange'. */
/** `rotationY` absent = decor jamais tourne (orientation fixee par sa graine
 *  d'aspect) : l'annulation remet cette absence, jamais un 0 (KI-05). */
let transformDragStart: { id: number; x: number; z: number; rotationY: number | undefined } | null = null;

transformControls.addEventListener('dragging-changed', (event) => {
  transformDragging = Boolean(event.value);
});

transformControls.addEventListener('mouseDown', () => {
  const obstacle = editorState?.selectedObstacle;
  if (!obstacle) return;
  const center = obstacleCenter(obstacle);
  transformDragStart = { id: obstacle.id, x: center.x, z: center.z, rotationY: obstacle.rotationY };
});

transformControls.addEventListener('objectChange', () => {
  const obstacle = editorState?.selectedObstacle;
  const object = transformControls.object;
  if (!editorState || !obstacle || !object) return;
  // Les decors restent au sol, jamais de hauteur — defensif en plus du
  // masquage des poignees Y/XY/YZ (showY=false ci-dessus n'empeche pas
  // absolument tout, une securite directe est plus sure qu'un raisonnement
  // implicite sur les poignees visibles). Le gizmo ne fait que deplacer : il
  // n'ecrit jamais rotationY.
  // La racine du mesh porte le decalage de pose du modele (recentrage) :
  // le centre du decor est sa position moins ce decalage. Centre au-dessus du
  // vide : le decor reste a sa derniere position valide. Repose ensuite sur
  // la surface (refreshEditorObjects, placeObstacleMesh).
  const offset = obstaclePlacementOffset(object);
  editorState.moveSelected(object.position.x - offset.x, object.position.z - offset.z);
  refreshEditorObjects();
});

transformControls.addEventListener('mouseUp', () => {
  const start = transformDragStart;
  transformDragStart = null;
  const obstacle = editorState?.selectedObstacle;
  if (!start || !editorState || !obstacle || obstacle.id !== start.id) return;

  const end = { id: obstacle.id, x: obstacle.x ?? start.x, z: obstacle.z ?? start.z, rotationY: obstacle.rotationY };
  // Rien n'a reellement bouge (un simple clic sur une poignee sans glisser) :
  // ne pousse aucune commande vide dans l'historique.
  if (end.x === start.x && end.z === start.z && end.rotationY === start.rotationY) return;

  editorHistory.push({
    undo: () => {
      applyEditorObstacleTransform(start);
      rebuildEditorObstacleMesh(start.id);
      refreshEditorObjects();
    },
    redo: () => {
      applyEditorObstacleTransform(end);
      rebuildEditorObstacleMesh(end.id);
      refreshEditorObjects();
    },
  });
  rebuildEditorObstacleMesh(end.id);
  refreshEditorObjects();
});

/** Position et rotation d'un decor pour annuler / retablir un deplacement :
 *  une rotation absente reste absente. */
function applyEditorObstacleTransform(t: { id: number; x: number; z: number; rotationY: number | undefined }): void {
  if (!editorState) return;
  editorState.setObstacleTransform(t.id, t.x, t.z, t.rotationY ?? 0);
  if (t.rotationY === undefined) editorState.clearObstacleRotation(t.id);
}

/** L'aspect d'un decor depend de sa position (obstacleAppearanceSeed) : apres
 *  un deplacement, son mesh est reconstruit au prochain rafraichissement pour
 *  montrer exactement l'aspect qu'il aura en jeu. */
function rebuildEditorObstacleMesh(id: number): void {
  const mesh = editorMeshes.get(id);
  if (mesh) {
    editorObjectsGroup.remove(mesh);
    editorMeshes.delete(id);
  }
  retiredEditorMeshes.delete(id);
}

/**
 * Rotation d'un decor par l'anneau de selection : clic gauche maintenu sur
 * l'anneau, puis glisser autour de l'objet. L'angle est toujours calcule
 * depuis le repere capture au clic (jamais accumule), donc aucun saut au
 * passage 0°/360°. Une seule commande d'historique par glisser, poussee au
 * relachement (voir endRingRotateDrag).
 */
interface RingRotateDrag {
  id: number;
  startRotation: number;
  /** rotationY du decor au debut du glisser (undefined : orientation
   *  aleatoire jamais fixee), restauree telle quelle par l'annulation. */
  startRotationY: number | undefined;
  startPointerAngle: number;
  currentRotation: number;
}
let ringRotateDrag: RingRotateDrag | null = null;

/** Orientation actuelle d'un decor : rotationY si elle a ete fixee, sinon
 *  l'orientation aleatoire tiree a sa creation, portee par la racine de son
 *  mesh — partir de 0 le ferait sauter au premier mouvement. */
function currentObstacleRotation(obstacle: { id: number; rotationY?: number }): number {
  return obstacle.rotationY ?? editorMeshes.get(obstacle.id)?.rotation.y ?? 0;
}

/** Angle du curseur autour de (cx, cz) sur le plan du sol, dans la meme
 *  convention que rotation.y (tourner de +θ ajoute θ a atan2(x, z)). */
function pointerAngleAround(event: MouseEvent, cx: number, cz: number): number | null {
  setRaycasterFromEvent(event);
  if (!intersectTerrain(raycaster.ray, groundHit)) return null;
  return Math.atan2(groundHit.x - cx, groundHit.z - cz);
}

/** Demarre un glisser de rotation si le clic touche l'anneau d'un DECOR
 *  selectionne (jamais une unite) en outil selection. Renvoie true si le
 *  clic est consomme. Les fleches du gizmo restent prioritaires : un clic
 *  sur une fleche n'arrive jamais ici (transformDragging deja vrai). */
function tryStartRingRotate(event: MouseEvent): boolean {
  if (!editorState || editorState.tool.type !== 'select') return false;
  const obstacle = editorState.selectedObstacle;
  if (!obstacle) return false;
  setRaycasterFromEvent(event);
  editorSelectionRing.updateMatrixWorld(true);
  if (raycaster.intersectObject(editorRingHitArea, false).length === 0) return false;
  const center = obstacleCenter(obstacle);
  const pointerAngle = pointerAngleAround(event, center.x, center.z);
  if (pointerAngle === null) return false;
  const startRotation = currentObstacleRotation(obstacle);
  ringRotateDrag = { id: obstacle.id, startRotation, startRotationY: obstacle.rotationY, startPointerAngle: pointerAngle, currentRotation: startRotation };
  return true;
}

function updateRingRotateDrag(event: MouseEvent): void {
  if (!ringRotateDrag || !editorState) return;
  const drag = ringRotateDrag;
  const obstacle = editorState.obstacles.find((o) => o.id === drag.id);
  if (!obstacle) return;
  const center = obstacleCenter(obstacle);
  const pointerAngle = pointerAngleAround(event, center.x, center.z);
  if (pointerAngle === null) return;
  editorState.setObstacleRotation(drag.id, drag.startRotation + pointerAngle - drag.startPointerAngle);
  drag.currentRotation = obstacle.rotationY ?? drag.startRotation;
  refreshEditorObjects();
}

/** Valide le glisser en cours : UNE seule commande d'historique, et seulement
 *  si l'angle a reellement change (un simple clic sur l'anneau ne pousse rien). */
function endRingRotateDrag(): void {
  const drag = ringRotateDrag;
  ringRotateDrag = null;
  if (!drag || drag.currentRotation === drag.startRotation) return;
  pushObstacleRotationCommand(drag.id, drag.startRotation, drag.startRotationY, drag.currentRotation);
}

/** Rotation deja appliquee : UNE entree d'historique. Annuler restaure
 *  exactement l'etat d'avant — un decor qui n'avait pas de rotationY (angle
 *  aleatoire tire a la creation de son mesh) la perd de nouveau, et son mesh
 *  reprend l'angle affiche avant (`from`) : l'export redevient identique. */
function pushObstacleRotationCommand(id: number, from: number, fromRotationY: number | undefined, to: number): void {
  editorHistory.push({
    undo: () => {
      if (fromRotationY === undefined) {
        editorState?.clearObstacleRotation(id);
        const mesh = editorMeshes.get(id);
        if (mesh) mesh.rotation.y = from;
      } else {
        editorState?.setObstacleRotation(id, fromRotationY);
      }
      refreshEditorObjects();
    },
    redo: () => {
      editorState?.setObstacleRotation(id, to);
      refreshEditorObjects();
    },
  });
}

/** Pose ou suppression deja appliquee : UNE entree d'historique qui
 *  restaure les objets et la selection d'avant / d'apres (voir
 *  EditorState.objectsSnapshot) — memes objets, jamais une nouvelle pose. */
function pushEditorObjectsCommand(before: EditorObjectsSnapshot, after: EditorObjectsSnapshot): void {
  editorHistory.push({
    undo: () => {
      editorState?.restoreObjects(before);
      refreshEditorObjects();
    },
    redo: () => {
      editorState?.restoreObjects(after);
      refreshEditorObjects();
    },
  });
}

/** Supprime la selection (decor, unite ou groupe) — Suppr, Retour arriere et
 *  le bouton du panneau : une seule entree d'historique, meme pour un groupe ;
 *  annuler restaure aussi la selection. */
function deleteEditorSelection(): void {
  if (!editorState) return;
  const before = editorState.objectsSnapshot();
  editorState.deleteSelected();
  if (
    editorState.obstacles.length !== before.obstacles.length ||
    editorState.units.length !== before.units.length ||
    editorState.buildings.length !== before.buildings.length ||
    editorState.walls.length !== before.walls.length ||
    editorState.features.length !== before.features.length
  ) {
    pushEditorObjectsCommand(before, editorState.objectsSnapshot());
  }
  refreshEditorObjects();
}

/** Applique un etat de taille (changement de taille, annuler, retablir). */
function applyEditorMapShape(shape: EditorMapShapeSnapshot): void {
  if (!editorState) return;
  editorState.restoreMapShape(shape);
  rebuildEditorBoard();
  editorUI.setMapSize(editorState.width, editorState.height);
  // Une Baliste jamais deplacee suit le coin du nouveau plateau.
  refreshEditorObjects();
}

/** Ctrl+molette (±15°) / Ctrl+Maj+molette (±1°) sur le decor selectionne —
 *  une commande d'historique par cran. */
function rotateSelectedObstacleBy(deltaRad: number): void {
  const obstacle = editorState?.selectedObstacle;
  if (!editorState || !obstacle) return;
  const from = currentObstacleRotation(obstacle);
  const fromRotationY = obstacle.rotationY;
  editorState.setObstacleRotation(obstacle.id, from + deltaRad);
  pushObstacleRotationCommand(obstacle.id, from, fromRotationY, obstacle.rotationY ?? from);
  refreshEditorObjects();
}

window.addEventListener('mousemove', (event) => {
  if (ringRotateDrag) updateRingRotateDrag(event);
});
window.addEventListener('mouseup', (event) => {
  if (event.button === 0 && ringRotateDrag) endRingRotateDrag();
});
window.addEventListener('blur', () => {
  if (ringRotateDrag) endRingRotateDrag();
});

const editorUI = new EditorUI({
  onSelectSelectTool: () => {
    if (!editorState) return;
    if (editorState.tool.type !== 'select') editorState.setTool({ type: 'select' });
    clearEditorGhost();
    refreshEditorObjects();
  },
  onSelectTemplate: (template) => {
    if (!editorState) return;
    editorState.setTool({ type: 'place-obstacle', template });
    clearEditorGhost();
    // Modele a la demande : charge au premier choix, puis fantome rafraichi.
    void ensureModels(obstacleModelKeys([template])).then(() => {
      if (editorState?.tool.type === 'place-obstacle' && editorState.tool.template === template) updateEditorGhost(lastEditorGhostX, lastEditorGhostZ);
    });
    // Bug corrige (2026-08-16, "les batiments KayKit ne peuvent plus etre
    // places") : setTool() vide bien editorState.selection en interne, mais
    // le GIZMO VISUEL (transformControls) restait attache a l'ancien objet
    // selectionne jusqu'au PROCHAIN refreshEditorObjects() — qui n'etait
    // jamais appele ici. Choisir un nouvel asset juste apres avoir place le
    // precedent (deja auto-selectionne, voir EditorState.placeAt) laissait
    // donc un gizmo fantome pleinement interactif superpose au plateau : un
    // clic de placement qui atterrissait dessus etait intercepte par
    // TransformControls (deplacement/rotation de l'ANCIEN objet) au lieu de
    // poser le nouveau — reproduit et confirme en isolant exactement cette
    // sequence. refreshEditorObjects() detache immediatement le gizmo des
    // que selectedObstacle redevient null.
    refreshEditorObjects();
  },
  onSelectUnit: (unitId) => {
    if (!editorState) return;
    editorState.setTool({ type: 'place-unit', unitId });
    clearEditorGhost();
    refreshEditorObjects();
  },
  onSelectBuilding: (buildingId) => {
    if (!editorState) return;
    editorState.setTool({ type: 'place-building', buildingId });
    clearEditorGhost();
    refreshEditorObjects();
  },
  onSelectWallTool: (wallType, gate) => {
    if (!editorState) return;
    editorState.setTool(gate ? { type: 'place-wall-gate', wallType } : { type: 'place-wall', wallType });
    clearEditorGhost();
    refreshEditorObjects();
  },
  onSelectAddCellTool: (terrain) => {
    if (!editorState) return;
    editorState.setTool({ type: 'add-cell', terrain });
    clearEditorGhost();
    refreshEditorObjects();
  },
  onSelectRemoveCellTool: () => {
    if (!editorState) return;
    editorState.setTool({ type: 'remove-cell' });
    clearEditorGhost();
    refreshEditorObjects();
  },
  onSelectCellReliefTool: (op) => {
    if (!editorState) return;
    editorState.setTool({ type: 'cell-relief', op });
    editorUI.setCellReliefRefusal(null);
    clearEditorGhost();
    refreshEditorObjects();
  },
  onSelectReliefBrushTool: (delta: ReliefDelta) => {
    if (!editorState) return;
    editorState.setTool({ type: 'relief-brush', delta, size: editorReliefSize });
    clearEditorGhost();
    refreshEditorObjects();
  },
  onSelectReliefBrushSize: (size: ReliefBrushSize) => {
    editorReliefSize = size;
    editorUI.setReliefBrushSize(size);
    if (!editorState || editorState.tool.type !== 'relief-brush') return;
    editorState.setTool({ ...editorState.tool, size });
    refreshEditorObjects();
    updateEditorGhost(lastEditorGhostX, lastEditorGhostZ);
  },
  onSelectTerritoryTool: (team) => {
    if (!editorState) return;
    editorState.setTool({ type: 'paint-territory', team });
    clearEditorGhost();
    refreshEditorObjects();
  },
  onSelectSurfaceTool: (surface) => {
    if (!editorState) return;
    editorState.setTool({ type: 'paint-surface', surface, size: editorSurfaceSize, natural: editorSurfaceNatural });
    // Matieres recentes (G83) : changer de matiere d'un clic.
    editorUI.noteRecentSurface(surface);
    clearEditorGhost();
    refreshEditorObjects();
  },
  onSelectSurfaceBrushSize: (size) => {
    editorSurfaceSize = size;
    editorUI.setSurfaceBrushSize(size);
    if (!editorState || editorState.tool.type !== 'paint-surface') return;
    editorState.setTool({ ...editorState.tool, size });
    refreshEditorObjects();
    updateEditorGhost(lastEditorGhostX, lastEditorGhostZ);
  },
  onSelectSurfaceEdge: (natural) => {
    editorSurfaceNatural = natural;
    editorUI.setSurfaceEdge(natural);
    if (!editorState || editorState.tool.type !== 'paint-surface') return;
    editorState.setTool({ ...editorState.tool, natural });
    refreshEditorObjects();
    updateEditorGhost(lastEditorGhostX, lastEditorGhostZ);
  },
  onSelectForestTool: (erase) => {
    if (!editorState) return;
    editorState.setTool({ type: 'forest-brush', ...editorForest, erase });
    clearEditorGhost();
    refreshEditorObjects();
  },
  onSelectForestTreeType: (treeType) => setEditorForestOptions({ treeType }),
  onSelectForestDensity: (density) => setEditorForestOptions({ density }),
  onSelectForestSize: (size) => setEditorForestOptions({ size }),
  onRotate: () => rotateSelectedObstacleBy(Math.PI / 2),
  onRotateBy: (degrees) => rotateSelectedObstacleBy(THREE.MathUtils.degToRad(degrees)),
  onDelete: () => deleteEditorSelection(),
  onExit: () => {
    if (confirmDiscardEditorDraft('Quitter l’éditeur')) exitEditor();
  },
  onSave: () => {
    if (!editorState) return;
    downloadMapDef(exportMapDef(editorState, editorBaseMap));
    // Enregistre : la carte actuelle devient l'etat propre. L'historique est
    // conserve (annuler apres un enregistrement reste possible).
    markEditorClean();
  },
  onRequestLoad: () => confirmDiscardEditorDraft('Charger une autre carte'),
  onLoad: async (file) => {
    try {
      const map = await loadMapDefFromFile(file);
      // Modeles a la demande de la carte (pack KayKit complet) avant tout rendu.
      await ensureModels(obstacleModelKeys(expandMapCamps(map).obstacles));
      resetEditorWithMap(map);
      markEditorClean();
    } catch (err) {
      // Pas de systeme de notification dans l'UI de l'editeur pour l'instant
      // (voir CLAUDE.md, etapes 2-3) : une alerte navigateur suffit pour un
      // outil de dev utilise par Antoine seul, tant qu'un fichier invalide
      // reste rare.
      alert(`Impossible de charger cette carte : ${err instanceof Error ? err.message : String(err)}`);
    }
  },
  onGenerateProcedural: (seed, richness) => {
    if (!confirmDiscardEditorDraft('Générer une carte procédurale')) return;
    void generateEditorMap(seed, richness);
  },
  onGlobalView: () => resetEditorCamera(),
  onPreviewSurvival: (seed, area, richness) => void openSurvivalPreview(seed, area, richness),
  onPreviewFrame: () => frameSurvivalPreview(),
  onPreviewCamp: () => centerSurvivalPreviewOnCamp(),
  onPreviewClose: () => closeSurvivalPreview(true),
  onSelectFeatureTool: (template) => {
    if (!editorState) return;
    editorState.setTool({ type: 'place-feature', feature: template });
    clearEditorGhost();
    refreshEditorObjects();
    updateEditorGhost(lastEditorGhostX, lastEditorGhostZ);
  },
  onSetCampLevel: (level) => {
    if (!editorState) return;
    const f = editorState.selectedFeature;
    if (!f || f.kind !== 'camp') return;
    const before = editorState.objectsSnapshot();
    if (editorState.setCampLevel(f.id, level)) pushEditorObjectsCommand(before, editorState.objectsSnapshot());
    refreshEditorObjects();
  },
  onNewMap: () => {
    if (!confirmDiscardEditorDraft('Créer une nouvelle carte')) return;
    // Carte reellement vierge (2026-11-03) : meme disque de 96 x 96 qu a
    // l ouverture, regles de la Survie, sans Depart Survie impose.
    resetEditorWithMap(createBlankMap());
    // Jamais enregistree : non enregistree tant qu'elle ne l'a pas ete.
    editorCleanExport = null;
    updateEditorMapStatus();
  },
  onResizeMap: (width, height) => {
    if (!editorState) return;
    const before = editorState.mapShapeSnapshot();
    editorState.setSize(width, height);
    const after = editorState.mapShapeSnapshot();
    // Historise exactement ce que fait setSize (taille, cases ajoutees,
    // Baliste jamais deplacee qui suit le coin), seulement si quelque chose
    // a change.
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      editorHistory.push({ undo: () => applyEditorMapShape(before), redo: () => applyEditorMapShape(after) });
    }
    applyEditorMapShape(after);
  },
  onTestScenario: () => testScenario(),
  onLayoutChange: () => {
    if (inEditorMode) updateEditorViewport();
  },
});

// --- Cadrage de l'editeur (E6) ---
// La camera de l'editeur cadre le plateau dans la zone laissee libre par les
// barres et les panneaux (mesuree sur le DOM, voir EditorUI.getViewportInsets),
// jamais dans toute la fenetre. Le jeu garde son propre cadrage : il est
// sauvegarde a l'entree et restaure a la sortie de l'editeur.
let cameraBeforeEditor: CameraViewState | null = null;

/** Recalcule la zone libre : ouverture, repli d'un panneau, redimensionnement
 *  de la fenetre, retour d'un test. Jamais pendant le test (UI masquee). */
function updateEditorViewport(): void {
  renderer.setViewportInsets(editorUI.getViewportInsets());
}

/** Cadre toute la carte de l'editeur dans la zone libre, sans changer
 *  l'orientation ni l'inclinaison de la camera. */
function frameEditorMap(): void {
  if (!editorState) return;
  const cells = editorState.cells;
  const bounds = cells.length > 0
    ? computeMapCellBounds(cells)
    : { minX: -editorState.width / 2, maxX: editorState.width / 2, minZ: -editorState.height / 2, maxZ: editorState.height / 2 };
  // height : marge pour les decors hauts (arbres) du fond de la carte.
  renderer.frameBox({ ...bounds, height: 2 });
}

/** Espace dans l'editeur (et pendant son test) : angle par defaut, carte
 *  entiere recadree dans la zone libre actuelle. */
function resetEditorCamera(): void {
  if (survivalPreview) {
    frameSurvivalPreview();
    return;
  }
  renderer.resetCamera();
  frameEditorMap();
}

window.addEventListener('resize', () => {
  if (inEditorMode) updateEditorViewport();
});

function clearEditorGhost(): void {
  // Plus de case survolee : la ligne d'etat du pinceau de relief se vide.
  editorUI.setReliefBrushInfo(null);
  if (!editorGhost) return;
  editorGhostGroup.remove(editorGhost);
  editorGhost = null;
}

function refreshEditorObjects(): void {
  if (!editorState || !editorAssets) return;
  syncEditorFeatureViews();
  refreshEditorInfo();

  const liveIds = new Set(editorState.obstacles.map((o) => o.id));
  for (const [id, mesh] of editorMeshes) {
    if (liveIds.has(id)) continue;
    editorObjectsGroup.remove(mesh);
    editorMeshes.delete(id);
    retiredEditorMeshes.set(id, mesh);
  }

  for (const o of editorState.obstacles) {
    const cached = editorMeshes.get(o.id);
    if (!cached) {
      const mesh = retiredEditorMeshes.get(o.id) ?? buildObstacleView(o, editorAssets);
      retiredEditorMeshes.delete(o.id);
      editorMeshes.set(o.id, mesh);
      editorObjectsGroup.add(mesh);
      continue;
    }
    // Objet deja construit : on retransforme le meme mesh (deplacement)
    // plutot que d'en reconstruire un, et on ne touche a la rotation que si
    // elle a ete explicitement fixee (voir rotateSelectedObstacleBy) —
    // sinon on ecraserait l'orientation aleatoire tiree une seule fois a la
    // creation.
    // Centre et surface actuels (relief compris), decalage de pose du
    // modele conserve : meme pose que sur le plateau du jeu.
    placeObstacleMesh(cached, o);
    if (o.rotationY !== undefined) cached.rotation.y = o.rotationY;
  }

  const liveUnitIds = new Set(editorState.units.map((u) => u.id));
  for (const [id, mesh] of editorUnitMeshes) {
    if (liveUnitIds.has(id)) continue;
    editorUnitsGroup.remove(mesh);
    editorUnitMeshes.delete(id);
    editorUnitMeshTeams.delete(id);
  }

  for (const u of editorState.units) {
    const cached = editorUnitMeshes.get(u.id);
    // Un changement de camp (unite trainee de l'autre cote du plateau) doit
    // reconstruire le mesh : buildUnit fabrique des boites deja teintees a la
    // couleur du camp, ce n'est pas une propriete qu'on peut basculer en
    // place comme la position.
    if (!cached || editorUnitMeshTeams.get(u.id) !== u.team) {
      if (cached) editorUnitsGroup.remove(cached);
      const mesh = buildUnitView(u);
      editorUnitMeshes.set(u.id, mesh);
      editorUnitMeshTeams.set(u.id, u.team);
      editorUnitsGroup.add(mesh);
      // L'ancien anneau (le cas echeant) etait un enfant du mesh qu'on vient
      // de retirer — invalide l'entree pour que la synchro ci-dessous en
      // recree un, a la couleur du nouveau camp, sur le NOUVEAU mesh dans
      // cette meme passe.
      editorUnitRings.delete(u.id);
    }
    editorUnitMeshes.get(u.id)!.position.set(u.x, surfaceY(u.x, u.z), u.z);
  }

  // Anneaux des unites selectionnees, seules ou en groupe — un par unite,
  // enfant de son mesh.
  const selection = editorState.selection;
  const selectedUnitIds = new Set<number>(
    selection?.kind === 'unit' ? [selection.id] : selection?.kind === 'unit-group' ? selection.ids : [],
  );
  for (const [id, ring] of editorUnitRings) {
    if (selectedUnitIds.has(id)) continue;
    ring.removeFromParent();
    editorUnitRings.delete(id);
  }
  for (const id of selectedUnitIds) {
    if (editorUnitRings.has(id)) continue;
    const unitMesh = editorUnitMeshes.get(id);
    const unit = editorState.units.find((u) => u.id === id);
    if (!unitMesh || !unit) continue;
    editorUnitRings.set(id, attachUnitSelectionRing(unitMesh, unit.team, getUnit(unit.unitId).stats.radius));
  }

  // Batiments gameplay du scenario : un maillage par batiment (le modele du
  // jeu), tague pour le clic (findEditorBuildingId).
  const liveBuildingIds = new Set(editorState.buildings.map((b) => b.id));
  for (const [id, mesh] of editorBuildingMeshes) {
    if (liveBuildingIds.has(id)) continue;
    editorBuildingsGroup.remove(mesh);
    editorBuildingMeshes.delete(id);
  }
  for (const b of editorState.buildings) {
    // Batiment deplace ou tourne : reconstruit.
    const key = JSON.stringify([b.buildingId, b.x, b.z, b.rotationY ?? 0]);
    const existing = editorBuildingMeshes.get(b.id);
    if (existing && existing.userData['placementKey'] === key) continue;
    if (existing) editorBuildingsGroup.remove(existing);
    const mesh = buildObstacleMesh(gameplayBuildingObstacle(b.buildingId, b.x, b.z, b.rotationY ?? 0), editorAssets);
    mesh.userData['placementKey'] = key;
    mesh.userData['editorBuildingId'] = b.id;
    editorBuildingMeshes.set(b.id, mesh);
    editorBuildingsGroup.add(mesh);
  }

  // Murs V2 du brouillon : segments et portes, tagues pour le clic.
  const wallsKey = JSON.stringify(editorState.walls.map((w) => [w.id, w.type, w.ax, w.az, w.bx, w.bz, w.gates ?? []]));
  if (wallsKey !== editorWallsKey) {
    editorWallsKey = wallsKey;
    for (const child of [...editorWallsGroup.children]) {
      editorWallsGroup.remove(child);
      disposeWallPieceView(child);
    }
    for (const piece of editorState.wallPieces()) {
      const view = buildWallPieceView(piece.segment, piece.gate);
      view.userData['editorWallId'] = piece.line.id;
      editorWallsGroup.add(view);
    }
  }

  // Baliste du brouillon : le modele (partage avec le jeu, voir
  // ballistaPlatform) suit la position de l'editeur, la seule enregistree (dans le
  // noyau du camp de depart, G50) ;
  // sans Depart Survie pose (carte vierge), il n'y a rien a montrer.
  repositionBallista(editorState.startingBaseLayout?.ballista ?? editorState.ballista);
  ballistaPlatform.visible = editorState.ballistaExplicit;

  const selectedObstacle = editorState.selectedObstacle;
  const selectedBuilding = editorState.selectedBuilding;
  const selectedWall = editorState.selectedWall;
  const ballistaSelected = editorState.selection?.kind === 'ballista';
  editorSelectionRing.visible = selectedObstacle !== null || ballistaSelected || selectedBuilding !== null || selectedWall !== null;
  if (selectedWall) {
    // Ligne de mur : anneau au milieu, a la mesure de sa longueur.
    const mx = (selectedWall.ax + selectedWall.bx) / 2;
    const mz = (selectedWall.az + selectedWall.bz) / 2;
    editorSelectionRing.position.set(mx, 0.02 + surfaceY(mx, mz), mz);
    editorSelectionRing.scale.setScalar(Math.max(1, wallLength(selectedWall) / 2) * 0.7);
    editorSelectionRingMaterial.color.setHex(teamColor(selectedWall.team ?? 'player'));
  }
  if (selectedBuilding) {
    // Meme convention d'echelle que les decors, sur l'emprise reelle.
    const def = getBuilding(selectedBuilding.buildingId);
    editorSelectionRing.position.set(selectedBuilding.x, 0.02 + surfaceY(selectedBuilding.x, selectedBuilding.z), selectedBuilding.z);
    editorSelectionRing.scale.setScalar(Math.max(def.footprintTilesX ?? 1, def.footprintTilesZ ?? 1) * 0.7);
    editorSelectionRingMaterial.color.setHex(teamColor(selectedBuilding.team));
  }
  if (selectedObstacle) {
    const center = obstacleCenter(selectedObstacle);
    editorSelectionRing.position.set(center.x, 0.02 + surfaceY(center.x, center.z), center.z);
    editorSelectionRing.scale.setScalar(Math.max(selectedObstacle.tilesX, selectedObstacle.tilesZ) * 0.7);
    editorSelectionRingMaterial.color.setHex(EDITOR_DECOR_RING_COLOR);
  } else if (ballistaSelected) {
    // Meme convention d'echelle que les decors, sur l'empreinte reelle.
    editorSelectionRing.position.set(editorState.ballista.x, 0.02 + surfaceY(editorState.ballista.x, editorState.ballista.z), editorState.ballista.z);
    editorSelectionRing.scale.setScalar(BALLISTA_TOWER_FOOTPRINT * 0.7);
    editorSelectionRingMaterial.color.setHex(teamColor(EDITOR_BALLISTA_OWNER));
  }
  // Panneau de proprietes (toujours present) : decrit la selection courante.
  editorUI.showProperties(editorPropertiesSubject(editorState));

  // TransformControls (2026-08-16, Part N de la demande) : attache
  // UNIQUEMENT a l'obstacle/decor selectionne — jamais a une unite, qui
  // reste deplacee par clic + snap sur la grille (Part Q : "ne permets pas
  // accidentellement a une unite de rester entre deux cases"). Detache dans
  // tous les autres cas.
  if (selectedObstacle) {
    const mesh = editorMeshes.get(selectedObstacle.id);
    if (mesh && transformControls.object !== mesh) transformControls.attach(mesh);
  } else if (transformControls.object) {
    transformControls.detach();
  }
  // Outil actif et ligne d'etat de l'interface (surbrillance, aide).
  editorUI.syncTool(editorState.tool, editorState.selection);
  scheduleEditorMapStatus();
  refreshMovePreview();
}

/** Selection courante telle que la decrit le panneau de proprietes : le
 *  decor (avec son orientation reellement affichee), les unites (avec le
 *  proprietaire actuel de leur case) ou la Baliste. */
function editorPropertiesSubject(state: EditorState): PropertiesSubject {
  const obstacle = state.selectedObstacle;
  if (obstacle) return { kind: 'obstacle', obstacle, rotationRad: currentObstacleRotation(obstacle) };
  const ids = state.selectedUnitIds;
  if (ids.length > 0) {
    const units = ids.map((id) => state.units.find((u) => u.id === id)).filter((u): u is NonNullable<typeof u> => u !== undefined);
    return { kind: 'units', units: units.map((unit) => ({ unit, territory: state.territoryOwnerAt(unit.x, unit.z) })) };
  }
  if (state.selection?.kind === 'ballista') return { kind: 'ballista', x: state.ballista.x, z: state.ballista.z };
  const building = state.selectedBuilding;
  if (building) return { kind: 'building', building };
  const wall = state.selectedWall;
  if (wall) return { kind: 'wall', wall };
  const feature = state.selectedFeature;
  if (feature) return { kind: 'feature', feature };
  return { kind: 'none' };
}

async function enterEditor(): Promise<void> {
  screens.hideAll();
  inEditorMode = true;
  // Le plateau du jeu (sol/grille/zones/obstacles/decor) est entierement
  // masque : l'editeur affiche sa PROPRE copie (editorBoardGroup +
  // editorObjectsGroup), a la taille du brouillon en cours, independante de
  // la taille de la partie reellement en jeu (currentMap/board ne changent
  // que le temps d'un "Tester le scenario", voir testScenario).
  board.group.visible = false;
  editorBoardGroup.visible = true;
  editorUI.setVisible(true);
  cameraBeforeEditor = renderer.getViewState();

  if (!editorAssets) editorAssets = await loadEnvironmentAssets();
  // Ouverture sur une carte VIERGE de 96 x 96 (2026-11-02, disque de la
  // carte Hero RTS, config/maps/blankMap.ts) ; les anciennes cartes restent
  // chargeables (Charger). DEFAULT_MAP ne sert plus qu'aux dimensions de
  // "Nouvelle carte".
  editorBaseMap = createBlankMap();
  // Decor derive des camps (data/campLayout.ts) : pour les camps poses a la
  // main comme pour ceux d'une carte chargee.
  await ensureModels(obstacleModelKeys(Object.keys(CAMP_KINDS).flatMap((kind) => campLayoutOf({ kind, x: 0, z: 0 }).props)));
  editorState = new EditorState(editorBaseMap);
  editorHistory.clear();
  rebuildEditorBoard();
  editorUI.setMapSize(editorState.width, editorState.height);
  refreshEditorObjects();
  markEditorClean();
  updateEditorViewport();
  frameEditorMap();
}

function exitEditor(): void {
  closeSurvivalPreview(false);
  inEditorMode = false;
  ballistaPlatform.visible = true;
  ringRotateDrag = null;
  editorState = null;
  syncActiveTerrain();
  editorCleanExport = null;
  editorObjectsGroup.clear();
  editorMeshes.clear();
  retiredEditorMeshes.clear();
  editorUnitsGroup.clear();
  editorUnitMeshes.clear();
  editorUnitMeshTeams.clear();
  editorUnitRings.clear();
  editorBuildingsGroup.clear();
  editorBuildingMeshes.clear();
  for (const child of [...editorWallsGroup.children]) disposeWallPieceView(child);
  editorWallsGroup.clear();
  editorWallsKey = '';
  clearEditorFeatureViews();
  editorBoardGroup.clear();
  editorBoardGroup.visible = false;
  clearEditorGhost();
  transformControls.detach();
  editorHistory.clear();
  editorSelectionRing.visible = false;
  editorUI.setVisible(false);
  editorUI.hideProperties();
  renderer.setViewportInsets(null);
  if (cameraBeforeEditor) renderer.setViewState(cameraBeforeEditor);
  cameraBeforeEditor = null;
  board.group.visible = true;
  // Eau et sol naturel du plateau de jeu (G83) : l'editeur avait les siens.
  editorWaterField?.dispose();
  editorWaterField = null;
  restoreBoardGround();
  // Le modele de la Baliste suivait la position de l'editeur : retour a
  // celle du jeu.
  repositionBallista();
  screens.show('menu');
}

/**
 * "Tester le scenario" (demande d'Antoine, 2026-08-08) : lance une bataille
 * REELLE (memes systemes, memes regles que le jeu normal — pas une
 * simulation a part) a partir de la configuration actuelle de l'editeur
 * (obstacles + unites + taille), sans quitter l'editeur pour de bon. Le
 * brouillon (`editorState`) n'est ni efface ni remplace pendant le test — on
 * y revient tel quel (voir returnToEditorAfterTest), exactement la demande
 * d'Antoine : "en memoire la configuration de depart".
 */
async function testScenario(): Promise<void> {
  if (!editorState || !editorAssets) return;
  // Validation de Survie (2026-11-03) : une erreur (aucun Depart Survie,
  // depart ou camp invalide) bloque le test ; un avertissement non.
  const validation = editorState.survivalValidation();
  if (validation.errors.length > 0) {
    refreshEditorInfo();
    window.alert(`Tester le scénario refusé :\n- ${validation.errors.join('\n- ')}`);
    return;
  }
  // Decor et barils des camps derives de leurs objets semantiques, enceinte
  // et gisements du camp de depart : comme pour une vraie run (survivalMapFor).
  const testMap = expandStartingBase(expandMapCamps(exportMapDef(editorState, editorBaseMap)));

  // Masque l'editeur (mais garde editorState intact) et bascule dans les
  // memes conditions qu'une bataille normale : inEditorMode a false laisse
  // inBattlePhase() (voir plus bas) redevenir vrai naturellement, donc vise/
  // tir/baliste marchent sans code special.
  editorBoardGroup.visible = false;
  editorObjectsGroup.visible = false;
  editorUnitsGroup.visible = false;
  editorBuildingsGroup.visible = false;
  editorWallsGroup.visible = false;
  editorFeaturesGroup.visible = false;
  editorGhostGroup.visible = false;
  clearEditorGhost();
  editorSelectionRing.visible = false;
  transformControls.detach();
  // Seule la ligne d'etat reste visible : elle indique comment revenir.
  editorUI.setTestMode(true);
  editorUI.hideProperties();
  inEditorMode = false;
  inTestMode = true;
  // Bâtiments possédés (Mine/Caserne) jamais injectés pendant "Tester le
  // scénario" — une carte d'éditeur n'a aucun lien avec la progression d'une
  // run réelle. Seule la Baliste, toujours présente, est créée (voir
  // setupTestBattle).

  mapBeforeTest = currentMap;
  currentMap = testMap;
  world.setMap(currentMap);
  syncActiveTerrain();

  if (testBoard) {
    renderer.scene.remove(testBoard.group);
    testBoard.tufts?.dispose();
    testBoard.contact.dispose();
    testBoard.water.dispose();
    testBoard.pathMask?.dispose();
  }
  testBoard = await createBoard(testMap);
  testBoard.gridLines.visible = false;
  testBoard.zones.visible = false;
  renderer.scene.add(testBoard.group);

  // Origine de tir, modele visuel et collision de la Baliste a la meme
  // position, calculee comme en vraie bataille (voir spawnBallistaBuilding) :
  // le Depart Survie pose dans l'editeur (la validation ci-dessus l'exige).
  ballistaPlatform.visible = true;
  playerArrowOrigin = resolveBallistaOrigin(currentMap);
  ballistaObstacleDef = computeBallistaObstacle(playerArrowOrigin);
  repositionBallista();

  setupTestBattle();
  loop.timeScale = 1;
}

/** Retour a l'editeur declenche par la fin de bataille (derniere unite d'un
 *  camp abattue, voir la boucle plus bas) ou par Echap pendant le test (voir
 *  le listener clavier plus bas) — jamais par exitEditor/le menu, pour ne pas
 *  perdre editorState. */
function returnToEditorAfterTest(): void {
  if (!inTestMode) return;
  inTestMode = false;
  battleOver = false;

  world.clear();
  clearScenarioBuildingMeshes();
  campViews.setCamps([]);
  warmLights.clear();
  // Remet aussi le modele de la Baliste a neuf si elle a ete detruite pendant
  // le test (voir forgetBattleBuildings).
  forgetBattleBuildings();
  pendingArrowSpawns.length = 0;
  unitViews.clear();
  combatOverlay.clear();
  projectiles.clear();
  towerArchers.clear();
  playerArrowView.clear();
  telegraphView.clear();
  fireballView.clear();
  healVfxView.clear();
  moveOrderFeedback.clear();
  tauntVfxView.clear();

  // La partie REELLE (menu -> Mode survie) ne doit jamais heriter de la map
  // de test : on revient a la map active AVANT le test, comme si le test
  // n'avait pas eu lieu.
  currentMap = mapBeforeTest;
  world.setMap(currentMap);
  syncActiveTerrain();
  playerArrowOrigin = resolveBallistaOrigin(currentMap);
  ballistaObstacleDef = computeBallistaObstacle(playerArrowOrigin);
  repositionBallista();
  refreshOwnedBuildingViews();

  if (testBoard) {
    renderer.scene.remove(testBoard.group);
    testBoard.tufts?.dispose();
    testBoard.contact.dispose();
    testBoard.water.dispose();
    testBoard.pathMask?.dispose();
    // Retour au plateau de jeu : ses materiaux relisent sa carte de contact et sa brume.
    setActiveContactMap(board.contact);
    setActiveGroundMist(board.mist);
    testBoard = null;
  }

  inEditorMode = true;
  editorBoardGroup.visible = true;
  editorObjectsGroup.visible = true;
  editorUnitsGroup.visible = true;
  editorBuildingsGroup.visible = true;
  editorWallsGroup.visible = true;
  editorFeaturesGroup.visible = true;
  // Masque par testScenario : sans cette ligne, plus aucun apercu de
  // l'editeur (fantomes, cases, pinceau, Baliste) ne s'affichait apres un test.
  editorGhostGroup.visible = true;
  editorUI.setTestMode(false);
  editorUI.setVisible(true);
  // La fenetre a pu changer de taille pendant le test.
  updateEditorViewport();
  // editorState n'a jamais ete touche pendant le test : on retrouve
  // exactement la configuration de depart, comme demande. Surface active =
  // le brouillon (inEditorMode vient de repasser a vrai) AVANT de reposer
  // decors et unites, sinon ils retombent a la hauteur de la carte de jeu.
  syncActiveTerrain();
  // Eau et sol naturel du brouillon (G83) : le plateau de test avait les siens.
  restoreBoardGround();
  refreshEditorObjects();
}

/** Id du batiment de scenario de l'editeur dont fait partie l'objet touche
 *  (tag pose par refreshEditorObjects), ou null. */
function findEditorBuildingId(object: THREE.Object3D | null): number | null {
  for (let current = object; current; current = current.parent) {
    const id = current.userData['editorBuildingId'];
    if (typeof id === 'number') return id;
  }
  return null;
}

/** Remonte la hierarchie Three.js depuis l'objet touche jusqu'au groupe qui
 *  porte le tag pose par buildObstacleView (meme principe que findSlotIndex
 *  plus haut pour la phase de placement). */
function findEditorObstacleId(object: THREE.Object3D | null): number | null {
  let current = object;
  while (current) {
    const id = current.userData['editorId'];
    if (typeof id === 'number') return id;
    current = current.parent;
  }
  return null;
}

/** Meme principe que findEditorObstacleId, pour les unites (tag distinct —
 *  voir buildUnitView, editorUnitId). */
function findEditorUnitId(object: THREE.Object3D | null): number | null {
  let current = object;
  while (current) {
    const id = current.userData['editorUnitId'];
    if (typeof id === 'number') return id;
    current = current.parent;
  }
  return null;
}

/** Centre de la case sous (x, z) — meme convention que la phase de placement
 *  en jeu (voir handlePlacementClick, tileX = floor(x) + 0.5) : une unite
 *  posee dans l'editeur doit tomber sur la meme grille que celle du jeu reel. */
function snapToTileCenter(v: number): number {
  return Math.floor(v) + 0.5;
}

/** Derniere position du fantome de l'editeur : R (rotation de l'outil
 *  Batiment) le rafraichit sans attendre un mouvement de souris. */
let lastEditorGhostX = 0;
let lastEditorGhostZ = 0;

function updateEditorGhost(x: number, z: number): void {
  if (!editorState || !editorAssets) return;
  lastEditorGhostX = x;
  lastEditorGhostZ = z;
  clearEditorGhost();
  if (editorState.tool.type === 'place-obstacle') {
    // Placement LIBRE (2026-08-16, demande d'Antoine — decors/props/rochers/
    // arbres/batiments, placementMode "free") : le fantome suit exactement
    // l'intersection raycaster -> terrain, aucun arrondi vers une case.
    // Case sous le centre du decor : verte si la pose est possible, rouge
    // au-dessus du vide (meme regle que le clic, canPlaceObstacleAt).
    const combined = new THREE.Group();
    combined.add(buildCellPreview(Math.floor(x), Math.floor(z), editorState.canPlaceObstacleAt(x, z)));
    combined.add(buildGhost(editorState.tool.template, x, z, editorAssets));
    editorGhost = combined;
    editorGhostGroup.add(editorGhost);
  } else if (editorState.tool.type === 'place-unit') {
    // Le camp du fantome est celui de la case survolee dans le territoire :
    // Antoine voit la couleur AVANT de cliquer. Case neutre : pose
    // impossible, seul l'apercu de case rouge (invalide) est montre.
    const unitX = snapToTileCenter(x);
    const unitZ = snapToTileCenter(z);
    const team = editorState.unitTeamAt(editorState.tool.unitId, unitX, unitZ);
    // Preview de case (2026-08-16, demande explicite d'Antoine : "je veux
    // désormais matérialiser clairement LA CASE sur laquelle elle sera
    // posée... case verte/rouge translucide") — meme buildCellPreview que
    // les outils Ajouter/Supprimer case ci-dessous, meme source de verite
    // que le clic reel (EditorState.canPlaceUnitAt, jamais un second calcul
    // qui pourrait diverger). Regroupe avec le fantome 3D de l'unite dans un
    // seul Group : editorGhost reste un objet UNIQUE (voir clearEditorGhost),
    // les deux disparaissent donc toujours ensemble.
    const cellX = Math.floor(unitX);
    const cellZ = Math.floor(unitZ);
    const valid = editorState.canPlaceUnitAt(unitX, unitZ, undefined, editorState.tool.unitId);
    const combined = new THREE.Group();
    combined.add(buildCellPreview(cellX, cellZ, valid));
    if (team) combined.add(buildUnitGhost(editorState.tool.unitId, team, unitX, unitZ));
    editorGhost = combined;
    editorGhostGroup.add(editorGhost);
  } else if (editorState.tool.type === 'place-building') {
    // Emprise REELLE du batiment (BuildingDef), centre cale sur la grille :
    // chaque case verte si la pose est possible, rouge sinon (meme regle que
    // le clic, canPlaceBuildingAt), plus le modele du jeu en fantome.
    const buildingId = editorState.tool.buildingId;
    const rotationY = editorState.tool.rotationY ?? 0;
    const center = snapBuildingCenter(buildingId, x, z);
    const valid = editorState.canPlaceBuildingAt(buildingId, center.x, center.z);
    const bounds = buildingBoundsAt(buildingId, center.x, center.z);
    const combined = new THREE.Group();
    for (let cz = Math.floor(bounds.minZ); cz < bounds.maxZ; cz++) {
      for (let cx = Math.floor(bounds.minX); cx < bounds.maxX; cx++) combined.add(buildCellPreview(cx, cz, valid));
    }
    combined.add(buildGhost(gameplayBuildingObstacle(buildingId, center.x, center.z, rotationY), center.x, center.z, editorAssets));
    editorGhost = combined;
    editorGhostGroup.add(editorGhost);
  } else if (editorState.tool.type === 'place-wall' || editorState.tool.type === 'place-wall-gate') {
    // Murs V2 : memes pieces et memes regles qu'en jeu (core/wallLine.ts).
    const tool = editorState.tool;
    const type = getWallType(tool.wallType);
    const group = new THREE.Group();
    if (tool.type === 'place-wall-gate') {
      const piece = editorState.wallPieceAt(x, z);
      if (piece) {
        const ghost = buildWallPieceView(piece.segment, true);
        tintWallGhost(ghost, !piece.gate);
        group.add(ghost);
      }
    } else if (!tool.start) {
      const a = planWallLine({ x, z }, { x, z }, type, editorState.wallPlacementContext()).line;
      const ghost = buildWallPieceView({ ax: a.ax - 0.01, az: a.az, bx: a.ax + 0.01, bz: a.az }, false);
      tintWallGhost(ghost, editorState.hasCellAt(Math.floor(a.ax), Math.floor(a.az)));
      group.add(ghost);
    } else {
      const plan = editorState.planWallTo(x, z);
      if (plan && plan.length > 0.05) {
        for (const s of segmentWallLine(plan.line, type.segmentLength)) {
          const ghost = buildWallPieceView(s, false);
          tintWallGhost(ghost, plan.issue === null);
          group.add(ghost);
        }
      }
    }
    editorGhost = group;
    editorGhostGroup.add(editorGhost);
  } else if (editorState.tool.type === 'place-feature') {
    const template = editorState.tool.feature;
    const campKind = campKindOfTemplate(template);
    if (template === 'start') {
      editorGhost = buildStartPreview(snapBallistaOrigin(x, z));
    } else if (campKind !== null) {
      const cx = Math.floor(x) + 0.5;
      const cz = Math.floor(z) + 0.5;
      editorGhost = buildCampPreview(cx, cz, editorState.campPlacementIssue(cx, cz) === null);
    } else {
      const cellX = Math.floor(x);
      const cellZ = Math.floor(z);
      editorGhost = buildCellPreview(cellX, cellZ, editorState.hasCellAt(cellX, cellZ) && !editorState.isWaterCell(cellX, cellZ));
    }
    editorGhostGroup.add(editorGhost);
  } else if (editorState.tool.type === 'add-cell') {
    // Toujours alignee sur la grille (Part AG) : coin de case le plus
    // proche, jamais une position continue comme les obstacles/props.
    const cellX = Math.floor(x);
    const cellZ = Math.floor(z);
    editorGhost = buildCellPreview(cellX, cellZ, editorState.canAddCell(cellX, cellZ));
    editorGhostGroup.add(editorGhost);
  } else if (editorState.tool.type === 'remove-cell') {
    const cellX = Math.floor(x);
    const cellZ = Math.floor(z);
    editorGhost = buildCellPreview(cellX, cellZ, editorState.canRemoveCell(cellX, cellZ));
    editorGhostGroup.add(editorGhost);
  } else if (editorState.tool.type === 'relief-brush') {
    // Surface finale de tout le trait (cases deja peintes + ce tampon,
    // mesurees sur le terrain du debut du trait) en vert ; liaisons
    // diagonales en orange ; tampon refuse ou a la limite : son carre (dans
    // la carte) en rouge, raison dans la ligne d'etat. Hors carte : coupe ;
    // entierement dans le vide : rien (jamais rouge).
    const stroke = reliefStroke;
    const plan = editorState.reliefBrushPlan(x, z, editorState.tool.delta, editorState.tool.size, stroke?.painted ?? new Set(), stroke?.start ?? editorState.reliefStrokeStart());
    editorGhost = buildReliefBrushPreview(plan.cells, plan.status.ok, new Set(plan.bridged));
    editorGhostGroup.add(editorGhost);
    editorUI.setReliefBrushInfo({ levels: plan.levels, refusal: plan.status.ok ? null : plan.status.reason, bridged: plan.bridged.length });
  } else if (editorState.tool.type === 'paint-surface') {
    // Cases qui seront peintes (contour leger, la texture actuelle reste
    // visible) ; hors carte et trous : rien.
    const cells = editorState.surfaceBrushCells(editorState.tool.size, x, z, editorState.tool.natural === true);
    if (cells.length === 0) return;
    editorGhost = buildSurfaceBrushPreview(cells, editorState.tool.surface === null);
    editorGhostGroup.add(editorGhost);
  } else if (editorState.tool.type === 'cell-relief') {
    // Case visee, verte si l'outil s'y applique (Pente : orientation par les
    // voisines tant qu'on ne glisse pas).
    const cellX = Math.floor(x);
    const cellZ = Math.floor(z);
    if (!editorState.hasCellAt(cellX, cellZ)) return;
    const plan = editorState.planCellRelief(cellX, cellZ, editorState.tool.op, cellReliefPress ? cellReliefDragDir(cellReliefPress, x, z) : null);
    editorGhost = buildCellPreview(cellX, cellZ, plan.ok);
    editorGhostGroup.add(editorGhost);
  } else if (editorState.tool.type === 'forest-brush') {
    // Disque du pinceau Foret (cases de la carte seulement) ; gomme : contour
    // d'effacement.
    const cells = forestBrushCells(editorState.tool.size, x, z).filter((c) => editorState!.hasCellAt(c.x, c.z));
    if (cells.length === 0) return;
    editorGhost = buildSurfaceBrushPreview(cells, editorState.tool.erase);
    editorGhostGroup.add(editorGhost);
  } else if (editorState.tool.type === 'paint-territory') {
    // Case qui sera peinte, teintee de la couleur du pinceau (gris pour
    // Effacer) ; aucun apercu sur une case absente, impossible a peindre.
    const cellX = Math.floor(x);
    const cellZ = Math.floor(z);
    if (!editorState.canPaintTerritoryAt(cellX, cellZ)) return;
    const team = editorState.tool.team;
    editorGhost = buildCellPreview(cellX, cellZ, true, team ? teamColor(team) : TERRITORY_ERASE_PREVIEW_COLOR);
    editorGhostGroup.add(editorGhost);
  }
}

/** Trait de pinceau en cours (bouton gauche maintenu) des outils
 *  repetables sur les cases : peindre le territoire, ajouter ou supprimer
 *  une case. Chaque case survolee est traitee au plus une fois ; tout le
 *  trait forme UNE entree d'historique, creee au relachement s'il a change
 *  quelque chose. `before` : territoire (et forme de la carte pour les
 *  outils de case) a l'appui. */

/** Trait d'un pinceau de relief (Surelever / Abaisser, bouton gauche
 *  maintenu) : union des coeurs des tampons valides (`painted`), relief
 *  recalcule a CHAQUE tampon depuis le terrain du debut du trait (`start`) :
 *  une case repassee dans le meme trait ne change qu'une fois d'une couche.
 *  Applique en direct (les decors suivent), une seule entree d'historique au
 *  relachement. `applied` : resultat applique ; `last` : coin du dernier
 *  tampon, pour interpoler. */
interface ReliefStroke {
  before: EditorMapShapeSnapshot;
  start: ReliefStrokeStart;
  delta: ReliefDelta;
  size: ReliefBrushSize;
  painted: Set<string>;
  applied: TerrainElevationCellDef[];
  last: { x: number; z: number } | null;
  changed: boolean;
}
let reliefStroke: ReliefStroke | null = null;

/** Taille des pinceaux Surelever / Abaisser (selection « Taille »). */
let editorReliefSize: ReliefBrushSize = 4;

/** Hauteur du plan de travail des pinceaux de relief loin de toute case :
 *  celle du dernier point vise (terrain ou plan de travail), pour qu'en
 *  s'eloignant de la carte le pinceau continue sans sauter. */
let reliefPlaneY = 0;

/** Pointage des pinceaux de relief (raycaster deja place) : le terrain du
 *  debut du trait en cours (sinon le terrain affiche), prolonge dans le vide
 *  par le plan de travail (intersectSculptSurface) — le pinceau garde une
 *  case de grille partout, meme hors de la carte. Ecrit dans groundHit. */
function pickReliefPoint(): boolean {
  if (!editorState) return false;
  const state = editorState;
  const hit = intersectSculptSurface(raycaster.ray, groundHit, reliefStroke?.start.field ?? activeTerrain(), (cx, cz) => state.hasCellAt(cx, cz), reliefPlaneY);
  if (hit !== null) reliefPlaneY = groundHit.y;
  return hit !== null;
}

function startReliefStroke(delta: ReliefDelta, size: ReliefBrushSize): void {
  if (!editorState) return;
  if (reliefStroke) endReliefStroke();
  reliefStroke = { before: editorState.mapShapeSnapshot(), start: editorState.reliefStrokeStart(), delta, size, painted: new Set(), applied: [], last: null, changed: false };
}

/** Ajoute au trait le tampon sous (x, z) et, si la souris a saute plusieurs
 *  cases, tous les tampons intermediaires de la grille (aucun trou). Un
 *  tampon refuse (case a changer bloquee : objet, unite…) ou entierement
 *  dans le vide est ignore : le reste du trait est conserve. */
function reliefStrokeAt(x: number, z: number): void {
  const stroke = reliefStroke;
  if (!editorState || !stroke) return;
  const target = reliefBrushOrigin(stroke.size, x, z);
  const origins = strokeOriginsBetween(stroke.last, target);
  stroke.last = target;
  let next: { cells: TerrainElevationCellDef[]; logic: Map<string, number> } | null = null;
  for (const o of origins) {
    const core = reliefBrushCore(stroke.size, o.x, o.z);
    if (core.every((key) => stroke.painted.has(key))) continue;
    // Meme validation que l'apercu (reliefBrushPlanAt) : refus et limite
    // atteinte sautent le tampon ; la partie hors carte est coupee.
    const plan = editorState.reliefBrushPlanAt(o.x, o.z, stroke.delta, stroke.size, stroke.painted, stroke.start);
    if (!plan.status.ok) continue;
    for (const key of plan.core) stroke.painted.add(key);
    next = { cells: plan.cells, logic: plan.logic };
  }
  if (!next) return;
  // Champ logique : change meme quand la surface ne bouge pas (historique).
  editorState.setReliefLogic(next.logic);
  stroke.changed = true;
  if (editorState.applyReliefCells(stroke.start.field, stroke.applied, next.cells)) rebuildEditorBoard();
  stroke.applied = next.cells;
}

/** Appui de l'outil Pente : case et point vises (orientation au relachement). */
let cellReliefPress: { cell: { x: number; z: number }; x: number; z: number } | null = null;

/** Direction de montee d'un glisser de l'outil Pente (axe dominant), ou null
 *  sous un tiers de case (clic simple : orientation par les voisines). */
function cellReliefDragDir(press: { x: number; z: number }, x: number, z: number): SlopeDirection | null {
  const dx = x - press.x;
  const dz = z - press.z;
  if (Math.max(Math.abs(dx), Math.abs(dz)) < 0.35) return null;
  return Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 'E' : 'W') : dz > 0 ? 'S' : 'N';
}

function releaseCellReliefSlope(event: MouseEvent): void {
  const press = cellReliefPress;
  cellReliefPress = null;
  if (!editorState || !press || editorState.tool.type !== 'cell-relief') return;
  setRaycasterFromEvent(event);
  const dir = pickReliefPoint() ? cellReliefDragDir(press, groundHit.x, groundHit.z) : null;
  applyEditorCellRelief(press.cell.x, press.cell.z, 'slope', dir);
}

/** Outil explicite de relief sur une case (EditorState.planCellRelief) : une
 *  entree d'historique (forme de la carte, relief et champ logique compris),
 *  refus affiche dans la ligne d'etat. */
function applyEditorCellRelief(x: number, z: number, op: CellReliefOp, dir: SlopeDirection | null): void {
  if (!editorState) return;
  const plan = editorState.planCellRelief(x, z, op, dir);
  editorUI.setCellReliefRefusal(plan.ok ? null : plan.reason);
  if (!plan.ok) return;
  const before = editorState.mapShapeSnapshot();
  if (!editorState.applyCellRelief(plan)) return;
  const after = editorState.mapShapeSnapshot();
  rebuildEditorBoard();
  refreshEditorObjects();
  editorHistory.push({ undo: () => applyEditorMapShape(before), redo: () => applyEditorMapShape(after) });
}

/** Fin du trait : une seule entree d'historique s'il a change le relief. */
function endReliefStroke(): void {
  const stroke = reliefStroke;
  reliefStroke = null;
  if (!editorState || !stroke?.changed) return;
  const before = stroke.before;
  const after = editorState.mapShapeSnapshot();
  editorHistory.push({ undo: () => applyEditorMapShape(before), redo: () => applyEditorMapShape(after) });
}

/** Coins de tampon d'un trait de pinceau entre le tampon precedent `from`
 *  (null : debut du trait) et `target`, `target` compris : un par case de
 *  grille parcourue, pour qu'une souris rapide ne laisse aucun trou. */
function strokeOriginsBetween(from: { x: number; z: number } | null, target: { x: number; z: number }): { x: number; z: number }[] {
  const start = from ?? target;
  const steps = Math.max(Math.abs(target.x - start.x), Math.abs(target.z - start.z));
  if (steps === 0) return [target];
  const origins: { x: number; z: number }[] = [];
  for (let k = 1; k <= steps; k++) origins.push({ x: start.x + Math.round(((target.x - start.x) * k) / steps), z: start.z + Math.round(((target.z - start.z) * k) / steps) });
  return origins;
}

/** Taille du pinceau Surface (1×1 : details, 4×4 : zones, 8 et 16 : grandes etendues, G83) et bord naturel. */
let editorSurfaceSize: SurfaceBrushSize = 4;
let editorSurfaceNatural = false;

/** Trait du pinceau Surface (bouton gauche maintenu) : purement visuel,
 *  applique en direct (seul le sol est reconstruit), une seule entree
 *  d'historique au relachement. Hors carte et trous ignores sans
 *  interrompre le trait. `before` : surfaces a l'appui ; `last` : coin du
 *  dernier tampon, pour interpoler. */
interface SurfaceStroke {
  before: SurfaceCellDef[];
  surface: GroundTextureId | null;
  size: SurfaceBrushSize;
  /** Bord naturel (G83, surfaceBrushKeeps). */
  natural: boolean;
  last: { x: number; z: number } | null;
  changed: boolean;
}
let surfaceStroke: SurfaceStroke | null = null;

function startSurfaceStroke(surface: GroundTextureId | null, size: SurfaceBrushSize, natural = false): void {
  if (!editorState) return;
  if (surfaceStroke) endSurfaceStroke();
  surfaceStroke = { before: editorState.surfaceCells, surface, size, natural, last: null, changed: false };
}

/** Peint le tampon sous (x, z) et les tampons intermediaires si la souris a
 *  saute des cases ; seul le sol est reconstruit, et seulement si une case
 *  a change. */
function surfaceStrokeAt(x: number, z: number): void {
  const stroke = surfaceStroke;
  if (!editorState || !stroke) return;
  const target = surfaceBrushOrigin(stroke.size, x, z);
  let changed = false;
  for (const o of strokeOriginsBetween(stroke.last, target)) {
    for (const c of editorState.surfaceBrushCellsAt(stroke.size, o.x, o.z, stroke.natural)) {
      if (editorState.paintSurfaceCell(c.x, c.z, stroke.surface)) changed = true;
    }
  }
  stroke.last = target;
  if (!changed) return;
  stroke.changed = true;
  refreshEditorTerrainSurfaces();
}

/** Fin du trait : une seule entree d'historique, qui restaure toutes les
 *  surfaces d'avant (annuler) ou d'apres (retablir) le trait. */
function endSurfaceStroke(): void {
  const stroke = surfaceStroke;
  surfaceStroke = null;
  if (!editorState || !stroke?.changed) return;
  const before = stroke.before;
  const after = editorState.surfaceCells;
  const apply = (surfaces: SurfaceCellDef[]) => {
    editorState?.restoreSurfaces(surfaces);
    refreshEditorTerrainSurfaces();
  };
  editorHistory.push({ undo: () => apply(before), redo: () => apply(after) });
}

/** Reglages du pinceau Foret (editor/forestBrush.ts), gardes d'un trait a
 *  l'autre. PROVISOIRE : valeurs par defaut. */
const editorForest: { treeType: ForestTreeTypeId; density: ForestDensity; size: ForestBrushSize } = { treeType: 'mixte', density: 'moyenne', size: 5 };
editorUI.setForestOptions(editorForest);

/** Change un reglage du pinceau Foret et active le pinceau : un type ou une
 *  densite repasse en plantation, une taille garde la gomme si elle est
 *  active. */
function setEditorForestOptions(patch: Partial<typeof editorForest>): void {
  Object.assign(editorForest, patch);
  editorUI.setForestOptions(editorForest);
  if (!editorState) return;
  const erase = patch.size !== undefined && editorState.tool.type === 'forest-brush' && editorState.tool.erase;
  editorState.setTool({ type: 'forest-brush', ...editorForest, erase });
  refreshEditorObjects();
  updateEditorGhost(lastEditorGhostX, lastEditorGhostZ);
}

/** Trait du pinceau Foret (bouton gauche maintenu) : plante (ou gomme) les
 *  arbres des cases survolees, une seule entree d'historique au relachement.
 *  Seuls les arbres nouveaux sont construits (refreshEditorObjects est
 *  incremental) : ni le sol ni les autres objets ne sont reconstruits.
 *  `visited` : cases deja traitees par ce trait ; `last` : case du dernier
 *  tampon, pour interpoler une souris rapide. */
interface ForestStroke {
  before: EditorObjectsSnapshot;
  visited: Set<string>;
  last: { x: number; z: number } | null;
  changed: boolean;
}
let forestStroke: ForestStroke | null = null;

function startForestStroke(): void {
  if (!editorState) return;
  if (forestStroke) endForestStroke();
  forestStroke = { before: editorState.objectsSnapshot(), visited: new Set(), last: null, changed: false };
}

function forestStrokeAt(x: number, z: number): void {
  const stroke = forestStroke;
  if (!editorState || !stroke || editorState.tool.type !== 'forest-brush') return;
  const tool = editorState.tool;
  const target = { x: Math.floor(x), z: Math.floor(z) };
  let changed = false;
  for (const o of strokeOriginsBetween(stroke.last, target)) {
    for (const c of forestBrushCells(tool.size, o.x, o.z)) {
      const key = cellKey(c.x, c.z);
      if (stroke.visited.has(key)) continue;
      stroke.visited.add(key);
      if (tool.erase ? editorState.eraseForestCell(c.x, c.z) : editorState.plantForestCell(c.x, c.z, tool.treeType, tool.density)) changed = true;
    }
  }
  stroke.last = target;
  if (!changed) return;
  stroke.changed = true;
  refreshEditorObjects();
}

/** Fin du trait : une seule entree d'historique (tout le trait). */
function endForestStroke(): void {
  const stroke = forestStroke;
  forestStroke = null;
  if (!editorState || !stroke?.changed) return;
  pushEditorObjectsCommand(stroke.before, editorState.objectsSnapshot());
}

type BrushTool = 'paint-territory' | 'add-cell' | 'remove-cell';
interface BrushStroke {
  tool: BrushTool;
  visited: Set<string>;
  changed: boolean;
  beforeTerritory: TerritoryCell[] | undefined;
  beforeShape: EditorMapShapeSnapshot | null;
}
let brushStroke: BrushStroke | null = null;

function isBrushTool(type: EditorTool['type']): type is BrushTool {
  return type === 'paint-territory' || type === 'add-cell' || type === 'remove-cell';
}

/** Commence un trait avec l'outil actif (appui gauche au sol). */
function startBrushStroke(tool: BrushTool): void {
  if (!editorState) return;
  brushStroke = {
    tool,
    visited: new Set(),
    changed: false,
    beforeTerritory: editorState.territorySnapshot(),
    beforeShape: tool === 'paint-territory' ? null : editorState.mapShapeSnapshot(),
  };
}

/** Applique l'outil du trait a la case sous (x, z), une seule fois par case
 *  pendant le trait. Le plateau n'est reconstruit que si la case change
 *  reellement. */
function brushAt(x: number, z: number): void {
  const stroke = brushStroke;
  if (!editorState || !stroke || editorState.tool.type !== stroke.tool) return;
  const cellX = Math.floor(x);
  const cellZ = Math.floor(z);
  const key = `${cellX},${cellZ}`;
  if (stroke.visited.has(key)) return;
  stroke.visited.add(key);
  const tool = editorState.tool;
  if (tool.type === 'paint-territory') {
    if (editorState.paintTerritoryCell(cellX, cellZ, tool.team)) {
      stroke.changed = true;
      refreshEditorZones();
    }
    return;
  }
  // Memes regles qu'un clic isole (addCell / removeCell, qui retire aussi le
  // territoire explicite de la case supprimee), chaque case une seule fois
  // par trait.
  const changed = tool.type === 'add-cell' ? editorState.addCell(cellX, cellZ, tool.terrain) : editorState.removeCell(cellX, cellZ);
  if (!changed) return;
  stroke.changed = true;
  rebuildEditorBoard();
  updateEditorGhost(x, z);
}

/** Termine le trait en cours : une entree d'historique s'il a change quelque
 *  chose. Annuler revient exactement a l'etat d'avant le trait (cases et
 *  territoire, y compris "aucun territoire explicite" pour une ancienne
 *  map) ; retablir rejoue le trait entier. */
function endBrushStroke(): void {
  const stroke = brushStroke;
  brushStroke = null;
  if (!editorState || !stroke?.changed) return;
  const beforeTerritory = stroke.beforeTerritory;
  const afterTerritory = editorState.territorySnapshot();
  const beforeShape = stroke.beforeShape;
  if (!beforeShape) {
    editorHistory.push({
      undo: () => {
        editorState?.restoreTerritory(beforeTerritory);
        refreshEditorZones();
      },
      redo: () => {
        editorState?.restoreTerritory(afterTerritory);
        refreshEditorZones();
      },
    });
    return;
  }
  const afterShape = editorState.mapShapeSnapshot();
  editorHistory.push({
    undo: () => {
      editorState?.restoreMapShape(beforeShape);
      editorState?.restoreTerritory(beforeTerritory);
      rebuildEditorBoard();
    },
    redo: () => {
      editorState?.restoreMapShape(afterShape);
      editorState?.restoreTerritory(afterTerritory);
      rebuildEditorBoard();
    },
  });
}

window.addEventListener('mousemove', (event) => {
  if ((!brushStroke && !reliefStroke && !surfaceStroke && !forestStroke) || !inEditorMode) return;
  setRaycasterFromEvent(event);
  // Trait de sculpture : on vise le terrain du DEBUT du trait, sinon le
  // relief qui monte sous le curseur intercepte le rayon et le pinceau
  // derive vers la camera a chaque mouvement ; le vide prolonge ce terrain
  // (pickReliefPoint), le trait n'est jamais interrompu.
  // Pinceau Surface : meme pointage (le trait traverse trous et bord).
  if (!(reliefStroke || surfaceStroke || forestStroke ? pickReliefPoint() : intersectTerrain(raycaster.ray, groundHit))) return;
  if (reliefStroke) {
    reliefStrokeAt(groundHit.x, groundHit.z);
    updateEditorGhost(groundHit.x, groundHit.z);
  } else if (surfaceStroke) {
    surfaceStrokeAt(groundHit.x, groundHit.z);
    updateEditorGhost(groundHit.x, groundHit.z);
  } else if (forestStroke) {
    forestStrokeAt(groundHit.x, groundHit.z);
    updateEditorGhost(groundHit.x, groundHit.z);
  } else {
    brushAt(groundHit.x, groundHit.z);
  }
});
window.addEventListener('mouseup', (event) => {
  if (event.button === 0 && brushStroke) endBrushStroke();
  if (event.button === 0 && reliefStroke) endReliefStroke();
  if (event.button === 0 && surfaceStroke) endSurfaceStroke();
  if (event.button === 0 && forestStroke) endForestStroke();
  if (event.button === 0 && cellReliefPress) releaseCellReliefSlope(event);
});
window.addEventListener('blur', () => {
  if (brushStroke) endBrushStroke();
  if (reliefStroke) endReliefStroke();
  if (surfaceStroke) endSurfaceStroke();
  if (forestStroke) endForestStroke();
});

function handleEditorClick(event: MouseEvent): void {
  if (!editorState || !editorAssets) return;
  setRaycasterFromEvent(event);
  // Pinceaux de relief : un trait peut commencer dans le vide.
  if (!(editorState.tool.type === 'relief-brush' || editorState.tool.type === 'paint-surface' || editorState.tool.type === 'forest-brush' || editorState.tool.type === 'cell-relief' ? pickReliefPoint() : intersectTerrain(raycaster.ray, groundHit))) return;

  if (editorState.tool.type === 'place-obstacle') {
    // Placement LIBRE : position exacte du clic, jamais arrondie a une case
    // (voir updateEditorGhost, meme regle pour l'apercu).
    const before = editorState.objectsSnapshot();
    if (editorState.placeAt(groundHit.x, groundHit.z)) pushEditorObjectsCommand(before, editorState.objectsSnapshot());
    clearEditorGhost();
    refreshEditorObjects();
    return;
  }

  // Pose CONTINUE (unites, batiments de scenario) : l'outil et son apercu
  // restent actifs apres chaque pose ; clic droit ou Echap reviennent a la
  // Selection.
  if (editorState.tool.type === 'place-unit') {
    const before = editorState.objectsSnapshot();
    if (editorState.placeUnitAt(snapToTileCenter(groundHit.x), snapToTileCenter(groundHit.z))) pushEditorObjectsCommand(before, editorState.objectsSnapshot());
    refreshEditorObjects();
    updateEditorGhost(groundHit.x, groundHit.z);
    return;
  }

  if (editorState.tool.type === 'place-feature') {
    if (editorState.tool.feature === 'start') {
      // Depart Survie : unique, un nouveau placement remplace l'ancien
      // (historique de la Baliste) ; retour a la selection, depart selectionne.
      if (moveEditorBallista(groundHit.x, groundHit.z)) {
        editorState.setTool({ type: 'select' });
        editorState.select({ kind: 'ballista' });
        clearEditorGhost();
      }
      refreshEditorObjects();
      return;
    }
    const before = editorState.objectsSnapshot();
    if (editorState.placeFeatureAt(editorState.tool.feature, groundHit.x, groundHit.z)) pushEditorObjectsCommand(before, editorState.objectsSnapshot());
    refreshEditorObjects();
    updateEditorGhost(groundHit.x, groundHit.z);
    return;
  }

  if (editorState.tool.type === 'place-building') {
    const before = editorState.objectsSnapshot();
    if (editorState.placeBuildingAt(groundHit.x, groundHit.z)) pushEditorObjectsCommand(before, editorState.objectsSnapshot());
    refreshEditorObjects();
    updateEditorGhost(groundHit.x, groundHit.z);
    return;
  }

  // Murs V2 : point A puis point B (une entree d'historique par ligne
  // posee) ; porte : clic sur un segment.
  if (editorState.tool.type === 'place-wall' || editorState.tool.type === 'place-wall-gate') {
    const before = editorState.objectsSnapshot();
    const changed = editorState.tool.type === 'place-wall' ? editorState.wallClick(groundHit.x, groundHit.z) !== null : editorState.placeGateAt(groundHit.x, groundHit.z);
    if (changed) pushEditorObjectsCommand(before, editorState.objectsSnapshot());
    refreshEditorObjects();
    updateEditorGhost(groundHit.x, groundHit.z);
    return;
  }

  // Pinceaux de relief : l'appui commence un trait (premier tampon), le
  // glisser l'etend (mousemove), le relachement le termine (une entree
  // d'historique) ; les decors suivent la surface en direct.
  if (editorState.tool.type === 'relief-brush') {
    startReliefStroke(editorState.tool.delta, editorState.tool.size);
    reliefStrokeAt(groundHit.x, groundHit.z);
    updateEditorGhost(groundHit.x, groundHit.z);
    return;
  }

  // Pinceau Surface : meme geste (appui, glisser, relachement : une entree
  // d'historique) ; jamais bloque par un objet pose sur la case.
  if (editorState.tool.type === 'paint-surface') {
    // Pipette (G83) : Alt + clic reprend la surface de la case (peinte, sinon « Par defaut »).
    if (event.altKey) {
      const picked = editorState.surfaceIndex.get(cellKey(Math.floor(groundHit.x), Math.floor(groundHit.z))) ?? null;
      editorState.setTool({ type: 'paint-surface', surface: picked, size: editorSurfaceSize, natural: editorSurfaceNatural });
      editorUI.noteRecentSurface(picked);
      clearEditorGhost();
      refreshEditorObjects();
      updateEditorGhost(groundHit.x, groundHit.z);
      return;
    }
    startSurfaceStroke(editorState.tool.surface, editorState.tool.size, editorState.tool.natural === true);
    surfaceStrokeAt(groundHit.x, groundHit.z);
    updateEditorGhost(groundHit.x, groundHit.z);
    return;
  }

  // Outils explicites de relief : Monter / Descendre au clic ; Pente au
  // relachement (orientation par le glisser, sinon par les voisines).
  if (editorState.tool.type === 'cell-relief') {
    const cell = { x: Math.floor(groundHit.x), z: Math.floor(groundHit.z) };
    if (editorState.tool.op === 'slope') cellReliefPress = { cell, x: groundHit.x, z: groundHit.z };
    else applyEditorCellRelief(cell.x, cell.z, editorState.tool.op, null);
    updateEditorGhost(groundHit.x, groundHit.z);
    return;
  }

  // Pinceau Foret : meme geste (une entree d'historique par trait).
  if (editorState.tool.type === 'forest-brush') {
    startForestStroke();
    forestStrokeAt(groundHit.x, groundHit.z);
    updateEditorGhost(groundHit.x, groundHit.z);
    return;
  }

  // Outils REPETABLES (+ Case, - Case, Territoire) : ne reviennent jamais
  // seuls a l'outil Selection. L'appui commence un trait, le glisser traite
  // les cases survolees, le relachement le termine (un seul Ctrl+Z).
  if (isBrushTool(editorState.tool.type)) {
    if (brushStroke) endBrushStroke();
    startBrushStroke(editorState.tool.type);
    brushAt(groundHit.x, groundHit.z);
    updateEditorGhost(groundHit.x, groundHit.z);
    return;
  }

  // Outil selection : un clic sur un objet/unite pose le selectionne ; un
  // clic sur le sol avec quelque chose deja selectionne le deplace ; un clic
  // dans le vide deselectionne.
  const picked = pickEditorObjectAt(event);

  if (picked?.kind === 'ballista') {
    editorState.select({ kind: 'ballista' });
  } else if (picked?.kind === 'building') {
    editorState.select({ kind: 'building', id: picked.id });
  } else if (picked?.kind === 'wall') {
    editorState.select({ kind: 'wall', id: picked.id });
  } else if (picked?.kind === 'feature') {
    editorState.select({ kind: 'feature', id: picked.id });
  } else if (picked?.kind === 'obstacle') {
    editorState.select({ kind: 'obstacle', id: picked.id });
  } else if (picked === null && !event.shiftKey && editorState.selection?.kind === 'ballista') {
    // Baliste selectionnee + appui au sol : tentative de deplacement des
    // l'appui, jamais un rectangle de selection. Resolu au relachement, un
    // leger mouvement de la souris pendant le clic (au-dela du seuil du
    // rectangle) vidait la selection sans deplacer la Baliste.
    moveEditorBallista(groundHit.x, groundHit.z);
  } else if (picked === null && !event.shiftKey && editorState.selection?.kind === 'feature') {
    // Element de Survie selectionne (camp entier, tas, baril) + appui au
    // sol : deplacement valide, meme patron que la Baliste.
    moveEditorFeature(editorState.selection.id, groundHit.x, groundHit.z);
  } else {
    // Unite ou sol : resolu au relachement, clic simple ou rectangle de
    // selection selon le deplacement (voir resolveEditorPointerClick).
    editorPointer = {
      startClientX: event.clientX,
      startClientY: event.clientY,
      dragging: false,
      shift: event.shiftKey,
      unitId: picked?.kind === 'unit' ? picked.id : null,
      groundX: groundHit.x,
      groundZ: groundHit.z,
    };
    return;
  }
  refreshEditorObjects();
}

/** Objet de l'editeur sous le curseur (decor, unite ou Baliste), ou null
 *  pour le sol : ce qu'un clic de l'outil selection viserait. En cas de
 *  double hit (rare, objets tres proches), le plus proche de la camera
 *  plutot qu'une priorite arbitraire. */
function pickEditorObjectAt(
  event: MouseEvent,
): { kind: 'ballista' } | { kind: 'obstacle'; id: number } | { kind: 'unit'; id: number } | { kind: 'building'; id: number } | { kind: 'wall'; id: number } | { kind: 'feature'; id: number } | null {
  setRaycasterFromEvent(event);
  // Elements de carte Survie (2026-11-03) : leurs marqueurs passent avant le
  // decor (le feu d'un camp est un decor ; son marqueur designe le camp).
  // Camp de depart derive (2026-11-04) : un clic dessus selectionne le
  // Depart ; une fois le Depart selectionne, il ne capte plus le clic (le sol
  // dessous reste une destination de deplacement, meme a deux cases).
  const startSelected = editorState?.selection?.kind === 'ballista';
  for (const featureHit of raycaster.intersectObjects(editorFeaturesGroup.children, true)) {
    if ((featureHit.object as THREE.Line).isLine) continue;
    let o: THREE.Object3D | null = featureHit.object;
    while (o && o.userData['featureId'] === undefined && !o.userData['startMarker']) o = o.parent;
    if (o?.userData['startMarker']) {
      if (startSelected) continue;
      return { kind: 'ballista' };
    }
    if (o) return { kind: 'feature', id: o.userData['featureId'] as number };
    break;
  }
  const obstacleHit = raycaster.intersectObjects(editorObjectsGroup.children, true)[0];
  const unitHit = raycaster.intersectObjects(editorUnitsGroup.children, true)[0];
  const buildingHit = raycaster.intersectObjects(editorBuildingsGroup.children, true)[0];
  const wallHit = raycaster.intersectObjects(editorWallsGroup.children, true)[0];
  // La Baliste (modele partage avec le jeu, voir ballistaPlatform) est aussi
  // cliquable directement.
  const ballistaHit = editorState?.ballistaExplicit ? raycaster.intersectObject(ballistaPlatform, true)[0] : undefined;
  const hit = [obstacleHit, unitHit, buildingHit, wallHit, ballistaHit].reduce<THREE.Intersection | undefined>(
    (best, h) => (h && (!best || h.distance < best.distance) ? h : best),
    undefined,
  );
  if (!hit) return null;
  if (hit === ballistaHit) return { kind: 'ballista' };
  if (hit === buildingHit) {
    const buildingId = findEditorBuildingId(hit.object);
    if (buildingId !== null) return { kind: 'building', id: buildingId };
  }
  if (hit === wallHit) {
    for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
      const id = o.userData['editorWallId'];
      if (typeof id === 'number') return { kind: 'wall', id };
    }
  }
  const obstacleId = findEditorObstacleId(hit.object);
  if (obstacleId !== null) return { kind: 'obstacle', id: obstacleId };
  const unitId = findEditorUnitId(hit.object);
  return unitId !== null ? { kind: 'unit', id: unitId } : null;
}

/** Plan de deplacement des unites selectionnees de l'editeur, le centre de
 *  la formation venant au point `target`. Regles de l'editeur
 *  (canPlaceUnitAt : case existante, hors Baliste, sans obstacle bloquant ni
 *  autre unite, case non neutre), sans compter les cases actuelles des unites
 *  deplacees. Le camp montre est celui que le deplacement donnera : le
 *  proprietaire de la case d'arrivee (EditorState.territoryOwnerAt). */
function editorUnitMoveProposal(target: { x: number; z: number }): UnitMoveProposal | null {
  if (!editorState) return null;
  const state = editorState;
  const ids = new Set(state.selectedUnitIds);
  const units = state.units.filter((u) => ids.has(u.id));
  if (units.length === 0) return null;
  const members = units.map((u) => ({ key: u.id, x: u.x, z: u.z }));
  const plan = planGridGroupMove(members, target, {
    isFree: (id, x, z) => state.canPlaceUnitAt(x, z, ids, units.find((u) => u.id === id)?.unitId),
    searchRadius: GRID_MOVE_SEARCH_RADIUS,
    tile: TILE,
  });
  const items = plan.destinations.map((d, i) => ({ unitId: units[i]!.unitId, team: state.unitTeamAt(units[i]!.unitId, d.x, d.z) ?? units[i]!.team, x: d.x, z: d.z, valid: d.placed }));
  return { members, plan, items };
}

/** Deplacement propose par le curseur dans l'editeur, ou null si un clic a
 *  cet endroit ne deplacerait pas d'unites (outil de pose, aucune unite
 *  selectionnee, curseur sur un objet qu'un clic selectionnerait, rectangle,
 *  gizmo ou rotation en cours). */
function editorHoverMoveProposal(event: MouseEvent): UnitMoveProposal | null {
  if (!inEditorMode || !editorState || editorState.tool.type !== 'select') return null;
  if (editorPointer?.dragging || transformDragging || ringRotateDrag) return null;
  if (editorState.selectedUnitIds.length === 0) return null;
  if (pickEditorObjectAt(event) !== null) return null;
  const point = computeGroundPoint(event);
  return point ? editorUnitMoveProposal(point) : null;
}

/** Applique un plan de l'editeur valide : une seule entree d'historique pour
 *  tout le groupe, avec la position et le camp de chaque unite avant et
 *  apres. La selection est ensuite videe et l'apercu masque : l'etat redevient
 *  neutre (annuler / retablir ne restaure pas la selection). */
function applyEditorUnitMove(proposal: UnitMoveProposal): void {
  if (!editorState || !proposal.plan.valid) return;
  const { before, after } = editorState.moveUnits(proposal.plan.destinations.map((d) => ({ id: d.key, x: d.x, z: d.z })));
  editorHistory.push({
    undo: () => {
      editorState?.setUnitStates(before);
      refreshEditorObjects();
    },
    redo: () => {
      editorState?.setUnitStates(after);
      refreshEditorObjects();
    },
  });
  editorState.select(null);
  unitMovePreview.hide();
}

/** Appui gauche de l'outil selection sur une unite ou sur le sol de
 *  l'editeur, en attente de son relachement : sous UNIT_DRAG_THRESHOLD_PX
 *  c'est un clic (resolveEditorPointerClick), au-dela un rectangle de
 *  selection d'unites (meme SelectionBox qu'en bataille et en preparation),
 *  jamais les deux. Decors et Baliste restent selectionnes des l'appui. */
interface EditorPointerState {
  startClientX: number;
  startClientY: number;
  dragging: boolean;
  shift: boolean;
  /** Unite sous le curseur a l'appui, null pour le sol. */
  unitId: number | null;
  /** Point du sol vise a l'appui : destination d'un deplacement au clic. */
  groundX: number;
  groundZ: number;
}
let editorPointer: EditorPointerState | null = null;

function cancelEditorPointer(): void {
  if (editorPointer?.dragging) selectionBox.hide();
  editorPointer = null;
}

/** Clic (sans glisser) de l'outil selection de l'editeur. Sur une unite :
 *  sans Maj elle devient l'unique selection, un double-clic selectionne les
 *  unites visibles du meme type et du meme camp, Maj l'ajoute ou la retire.
 *  Sur le sol : Maj ne fait rien ; sans Maj, comportement inchange (la
 *  selection d'unites ou la Baliste s'y deplace, sinon deselection). */
function resolveEditorPointerClick(pointer: EditorPointerState, event: MouseEvent): void {
  if (!editorState) return;
  if (pointer.unitId !== null) {
    if (pointer.shift) {
      editorState.toggleUnitSelection(pointer.unitId);
      lastEditorUnitClickId = null;
      return;
    }
    const now = performance.now();
    if (pointer.unitId === lastEditorUnitClickId && now - lastEditorUnitClickTime < DOUBLE_CLICK_WINDOW_MS) {
      lastEditorUnitClickId = null;
      selectVisibleSameTypeEditorUnits(pointer.unitId);
    } else {
      lastEditorUnitClickId = pointer.unitId;
      lastEditorUnitClickTime = now;
      editorState.selectUnits([pointer.unitId]);
    }
    return;
  }

  if (pointer.shift) return;
  if (editorState.selectedUnitIds.length > 0) {
    // Deplacement selon le plan montre par l'apercu, au point de
    // relachement (meme calcul). Reussite : selection videe (voir
    // applyEditorUnitMove). Echec : rien ne bouge, la selection reste.
    const proposal = editorHoverMoveProposal(event);
    if (proposal && proposal.plan.valid && !isNoopGridMove(proposal.members, proposal.plan)) applyEditorUnitMove(proposal);
  } else {
    editorState.select(null);
  }
}

/** Double-clic sur une unite de l'editeur : toutes les unites du meme type
 *  ET du meme camp visibles a l'ecran (projetees dans le canvas), comme en
 *  bataille et en preparation. */
function selectVisibleSameTypeEditorUnits(anchorId: number): void {
  if (!editorState) return;
  const anchor = editorState.units.find((u) => u.id === anchorId);
  if (!anchor) return;
  const viewport = canvas.getBoundingClientRect();
  const visible = editorState.units.filter(
    (u) => u.unitId === anchor.unitId && u.team === anchor.team && isInScreenRect(worldToScreen(u.x, u.z), viewport),
  );
  editorState.selectUnits([anchorId, ...visible.map((u) => u.id)]);
}

/** Rectangle de selection relache dans l'editeur : remplace la selection
 *  par les unites (des deux camps) encadrees a l'ecran ; jamais un decor ni
 *  la Baliste. */
function selectEditorUnitsInRect(rect: ScreenRect): void {
  if (!editorState) return;
  editorState.selectUnits(editorState.units.filter((u) => isInScreenRect(worldToScreen(u.x, u.z), rect)).map((u) => u.id));
}

window.addEventListener('mousemove', (event) => {
  if (!editorPointer) return;
  if (!editorPointer.dragging) {
    const moved = Math.hypot(event.clientX - editorPointer.startClientX, event.clientY - editorPointer.startClientY);
    if (moved < UNIT_DRAG_THRESHOLD_PX) return;
    editorPointer.dragging = true;
    selectionBox.show();
  }
  selectionBox.update(editorPointer.startClientX, editorPointer.startClientY, event.clientX, event.clientY);
});

window.addEventListener('mouseup', (event) => {
  if (event.button !== 0 || !editorPointer) return;
  const pointer = editorPointer;
  cancelEditorPointer();
  if (!inEditorMode || !editorState) return;
  if (pointer.dragging) selectEditorUnitsInRect(selectionBox.toRect(pointer.startClientX, pointer.startClientY, event.clientX, event.clientY));
  else resolveEditorPointerClick(pointer, event);
  refreshEditorObjects();
});

/** Baliste selectionnee + clic au sol : deplacement cale sur sa grille 3×3
 *  s'il est valide (voir EditorState.moveBallista, canPlaceBallistaAt) ;
 *  sinon rien ne change et la Baliste reste selectionnee. Un deplacement
 *  reussi entre dans l'historique, statut explicite compris (meme patron que
 *  le deplacement d'un decor, voir le 'mouseUp' de transformControls). */
/** Element de Survie selectionne + clic au sol : deplacement d'un bloc
 *  (camp : coffre, gardes, decor et barils derives suivent), valide par
 *  EditorState.moveFeatureTo ; une entree d'historique (objets). */
function moveEditorFeature(id: number, x: number, z: number): void {
  if (!editorState) return;
  const before = editorState.objectsSnapshot();
  if (!editorState.moveFeatureTo(id, x, z)) return;
  pushEditorObjectsCommand(before, editorState.objectsSnapshot());
  refreshEditorObjects();
}

function moveEditorBallista(x: number, z: number): boolean {
  if (!editorState) return false;
  const from = { position: { ...editorState.ballista }, explicit: editorState.ballistaExplicit, base: editorState.startingBase ? { ...editorState.startingBase } : undefined };
  if (!editorState.moveBallista(x, z)) return false;
  const to = { position: { ...editorState.ballista }, explicit: editorState.ballistaExplicit, base: editorState.startingBase ? { ...editorState.startingBase } : undefined };
  editorHistory.push({
    undo: () => {
      editorState?.setBallista(from.position, from.explicit, from.base);
      refreshEditorObjects();
    },
    redo: () => {
      editorState?.setBallista(to.position, to.explicit, to.base);
      refreshEditorObjects();
    },
  });
  return true;
}

// Raycast souris : sert a la fois a detecter un clic sur une unite et, a
// defaut, a trouver la case du sol vise — la surface VISIBLE du relief
// (intersectTerrain, render/terrainSurface.ts), le plan y = 0 sur une carte
// plate.
const raycaster = new THREE.Raycaster();
const groundHit = new THREE.Vector3();

function setRaycasterFromEvent(event: MouseEvent): void {
  setRaycasterFromClient(event.clientX, event.clientY);
}

function setRaycasterFromClient(clientX: number, clientY: number): void {
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, renderer.camera);
}

// --- Vise et tir de la fleche du joueur ---------------------------------
//
// Vise libre au sol (decision d'Antoine) : le point vise est le sol sous le
// curseur, Q tire vers ce point exact — pas un verrouillage sur une unite, la
// cible peut donc bouger et esquiver un tir mal anticipe.

const aimReticle = createAimReticle();
renderer.scene.add(aimReticle);
let playerAimX = 0;
let playerAimZ = 0;

/** Derniere position ecran connue du curseur (tout mousemove, quelle que
 *  soit la phase), null tant que la souris n'a jamais bouge. La visee est
 *  recalculee depuis elle (voir aimAtPointer) plutot que figee au dernier
 *  mousemove : une rotation ou un deplacement de camera sans mouvement de
 *  souris change le point du sol sous le curseur. */
let lastPointerClient: { x: number; y: number } | null = null;

/** Recalcule playerAimX/Z : rayon camera -> sol sous la derniere position
 *  connue du curseur, ou sous le centre du canvas si la souris n'a jamais
 *  bouge. Appelee a chaque frame de bataille (reticule, orientation de la
 *  Baliste) et juste avant chaque tir. */
function aimAtPointer(): void {
  const rect = canvas.getBoundingClientRect();
  const x = lastPointerClient?.x ?? rect.left + rect.width / 2;
  const y = lastPointerClient?.y ?? rect.top + rect.height / 2;
  setRaycasterFromClient(x, y);
  if (!intersectTerrain(raycaster.ray, groundHit)) return;
  playerAimX = groundHit.x;
  playerAimZ = groundHit.z;
}

/** Vrai uniquement pendant une partie en cours (run de Survie ou « Tester
 *  le scenario » ; ni menu, ni editeur, ni fin de partie) : la seule phase
 *  ou viser, tirer, ordonner ou construire a un sens. */
// ---- Cycle jour/nuit (2026-12-05, demande d'Antoine ; render/dayNight.ts) --------------------------------------------
// Purement visuel : facteur de nuit tire du temps de partie (World.time), applique aux lumieres, a la brume de distance
// et au fond (Renderer.setNightFactor), aux foyers (WarmLights), aux nappes de brume et aux lueurs des fenetres
// (render/buildingKit.ts). Jour force dans l'editeur, l'apercu de carte, sans partie et sous une ambiance d'essai.
/** Decalage du cycle (crochet de controle arrowDayNight.regler) : s ajoutees au temps de partie. */
let dayNightOffset = 0;
let dayNightFactor = 0;
const dayMistColor = mistShared.uMistColor.value.clone();
const dayCloudColor = mistCloudUniforms.uCloudColor.value.clone();
const nightMist = AMBIANCE_SETTINGS['sousbois-nuit'].mist;
const nightMistColor = new THREE.Color(nightMist.color);
const nightCloudColor = new THREE.Color(nightMist.clouds);

function updateDayNight(): void {
  const on = !ambiance() && !inEditorMode && survivalPreview === null && world.entities.length > 0;
  const f = on ? nightFactorAt(world.time + dayNightOffset) : 0;
  if (f === dayNightFactor) return;
  dayNightFactor = f;
  renderer.setNightFactor(f);
  warmLights.setNightFactor(f);
  setNightGlow(f);
  mistShared.uMistColor.value.lerpColors(dayMistColor, nightMistColor, f);
  mistCloudUniforms.uCloudColor.value.lerpColors(dayCloudColor, nightCloudColor, f);
}

(window as unknown as Record<string, unknown>)['arrowDayNight'] = {
  /** Temps de partie, decalage, facteur de nuit applique, duree du cycle (s). */
  etat: () => ({ temps: world.time, decalage: dayNightOffset, nuit: dayNightFactor, cycle: dayNightCycleSeconds() }),
  /** Place le cycle a `secondes` (0 : debut du jour ; 420 : debut de la nuit, cycle normal). */
  regler: (secondes: number) => { dayNightOffset = secondes - world.time; },
};

function inBattlePhase(): boolean {
  return !inEditorMode && !battleOver && world.entities.length > 0;
}

/** Balistes du joueur en etat de tirer (2026-12-01, Baliste constructible) : la Baliste de depart et chaque Baliste
 *  construite, vivantes et baties. */
function playerBallistas(): Entity[] {
  return world.entities.filter((e) => e.alive && e.team === 'player' && e.unitId === 'ballista' && !e.construction);
}

/** Baliste du joueur `id`, vivante et batie, sinon null. */
function livePlayerBallista(id: number | null): Entity | null {
  const e = id !== null ? world.getById(id) : undefined;
  return e && e.alive && e.team === 'player' && e.unitId === 'ballista' && !e.construction ? e : null;
}

/** TIR de la Baliste `shooter` vers (aimX, aimZ) — SOURCE UNIQUE de « tirer », partagee par Q (Baliste en manuel) et
 *  le tir automatique de chaque Baliste. TIR BRUTAL (2026-12-01, decisions d'Antoine) : un seul carreau, degats et
 *  etourdissement du rang (run/ballistaStats.ts). World.fireArrowVolley reste la seule autorite sur « cette Baliste
 *  peut-elle tirer » (sa recharge, aucun de ses carreaux en vol). Hors de portee : tir refuse, recharge intacte. */
function fireBallistaAt(shooter: Entity, aimX: number, aimZ: number): boolean {
  if (!isBallistaAimInRange(shooter, aimX, aimZ)) return false;
  const progress = playerProgression();
  const shots: ArrowShotSpec[] = [{ originX: shooter.x, originZ: shooter.z, targetX: aimX, targetZ: aimZ, damage: effectivePlayerArrowDamage(progress), stunSeconds: effectivePlayerArrowStun(progress) }];
  const fired = world.fireArrowVolley(shots, effectivePlayerArrowCooldown(), effectivePlayerArrowSpeed(), shooter.id);
  // Anime l'engin UNIQUEMENT sur un tir REELLEMENT parti.
  const mount = ballistaEngineOf(shooter.id);
  if (fired && mount) playBallistaShot(mount.engine);
  return fired;
}

/** Combat actif, temps en marche : ni pause (menu ou timeScale 0), ni
 *  transition de fin de vague (battleOver, timeScale 0), ni hors bataille
 *  (placement, editeur, menu). Seul etat ou une commande clavier du joueur
 *  (tir, ordre, vitesse) peut agir sur la simulation. */
function isBattleTimeRunning(): boolean {
  return inBattlePhase() && !pauseMenuOpen && loop.timeScale > 0;
}

/** La Baliste ne tire que pendant un combat actif, temps en marche : jamais en
 *  pause (menu ou timeScale 0), pendant la transition de fin de vague
 *  (battleOver) ni hors bataille (placement, editeur, menu). Le clavier
 *  n'etant pas bloque par l'overlay de pause, contrairement a la souris, ce
 *  garde-fou est indispensable : sans lui, une volee preparee pendant la
 *  pause partirait a la reprise. */
function canFireBallista(): boolean {
  return isBattleTimeRunning();
}

/** Baliste REPRISE EN MAIN (2026-12-01, decision d'Antoine : « Passer en manuel » sur la fiche d'UNE Baliste, une a
 *  la fois) : elle tire sur Q vers le curseur, les autres restent en automatique. null : toutes en automatique. Remise
 *  a null au debut de chaque bataille (resetBattleControls). */
let manualBallistaId: number | null = null;

/** Cible AUTO de chaque Baliste (id de Baliste -> id de cible), gardee tant qu'elle reste valide
 *  (selectBallistaAutoTarget). */
const ballistaAutoTargets = new Map<number, number>();

function ballistaFireModeOf(id: number): BallistaFireMode {
  return manualBallistaId === id ? 'manual' : 'auto';
}

/** Appui sur Q (hors repetition automatique du clavier) : tir de la Baliste en manuel vers le sol sous le curseur,
 *  rayon recalcule a cet instant. Q est inactif sans Baliste en manuel (decision d'Antoine). Ne touche ni a la
 *  selection RTS, ni a un rectangle en cours, ni a un objet arme. */
function fireBallistaFromKey(): void {
  const shooter = livePlayerBallista(manualBallistaId);
  if (!canFireBallista() || !shooter) return;
  aimAtPointer();
  fireBallistaAt(shooter, playerAimX, playerAimZ);
}

/** Bascule AUTO / MANUEL de la Baliste `id` depuis sa fiche : la passer en manuel rend l'automatique a celle qui
 *  l'etait. Ne touche jamais aux recharges (World.playerArrow) : basculer ne permet aucun tir supplementaire. */
function toggleBallistaFireMode(id: number): void {
  if (!inBattlePhase() || !livePlayerBallista(id)) return;
  manualBallistaId = manualBallistaId === id ? null : id;
  ballistaAutoTargets.delete(id);
  entityInfoSelectionKey = '';
}

/** Tir AUTOMATIQUE de chaque Baliste qui n'est pas en manuel, une fois par pas de simulation fixe : cible = unite
 *  ennemie valide la plus proche de CETTE Baliste, gardee tant qu'elle reste valide ; point vise anticipe
 *  (sim/ballistaAuto.ts). Cadence : celle de World.fireArrowVolley, par Baliste. Vision gameplay (sim/vision.ts) :
 *  une cible hors de la vision du joueur n'est ni acquise ni gardee ; un carreau deja tire poursuit sa course. */
function attemptBallistaAutoFire(dt: number): void {
  if (!canFireBallista()) return;
  let vision: ReturnType<typeof teamVision> | null = null;
  for (const shooter of playerBallistas()) {
    if (shooter.id === manualBallistaId) continue;
    const currentId = ballistaAutoTargets.get(shooter.id);
    const current = currentId !== undefined ? world.getById(currentId) : undefined;
    vision ??= teamVision(world.entities, 'player');
    const target = selectBallistaAutoTarget(world.entities, shooter.x, shooter.z, current, PLAYER_ARROW_RANGE, vision);
    if (!target) {
      ballistaAutoTargets.delete(shooter.id);
      continue;
    }
    ballistaAutoTargets.set(shooter.id, target.id);
    if (playerArrowCooldown(world.playerArrow, shooter.id) > 0 || playerArrowInFlight(world.playerArrow, shooter.id)) continue;
    const aim = predictBallistaAimPoint(shooter.x, shooter.z, target, effectivePlayerArrowSpeed(), dt);
    fireBallistaAt(shooter, aim.x, aim.z);
  }
}

/** Etat de tir de la Baliste `id` (fiche, HUD de « Tester le scénario ») : « prete » exactement quand
 *  fireArrowVolley accepterait son tir (recharge terminee, aucun de ses carreaux en vol). */
function ballistaStatusOf(id: number | null): BallistaStatus {
  const e = id !== null ? world.getById(id) : undefined;
  if (!e || !e.alive) return { kind: 'destroyed' };
  const cooldown = playerArrowCooldown(world.playerArrow, e.id);
  if (cooldown > 0) return { kind: 'reloading', cooldownSeconds: cooldown, totalSeconds: effectivePlayerArrowCooldown() };
  if (playerArrowInFlight(world.playerArrow, e.id)) return { kind: 'inFlight' };
  return { kind: 'ready' };
}

/** Fiche d'entite (ui/entityInfoPanel.ts) : visible seulement pendant une
 *  partie, hors editeur, menus, pause et fin de partie (inBattlePhase est
 *  faux des que battleOver). */
function isEntityInfoContextActive(): boolean {
  return !inEditorMode && !pauseMenuOpen && inBattlePhase();
}

/** Modele de la fiche pour la selection courante, ou null sans selection.
 *  Lit les entites de simulation (stats deja effectives) ; en run, les
 *  actions du batiment inspecte s'y ajoutent (withRealtimeActions). Une
 *  unite morte a deja ete retiree de battleSelection par sync(). */
function currentEntityInfo(): EntityInfoViewModel | null {
  const info = currentEntityInfoBase();
  return info && !inTestMode ? withRealtimeActions(info) : info;
}

function currentEntityInfoBase(): EntityInfoViewModel | null {
  if (!inBattlePhase()) return null;
  if (battleInspectedEntityId !== null) {
    const inspected = world.getById(battleInspectedEntityId);
    if (!inspected) return null;
    if (inspected.unitId === 'ballista' && inspected.team === 'player' && !inspected.construction) {
      // Amelioration de la Baliste depuis sa fiche (vraie run seulement) ; rang commun a toutes les Balistes.
      const upgrade = inTestMode ? null : { gold: currentRun.gold, resources: currentRun.resources, pending: isAnyBallistaUpgradePending(world, 'player'), queueFull: inspected.productionOrders.length >= PRODUCTION_QUEUE_MAX, townLevel: world.town.level };
      return battleBallistaInfo(inspected, ballistaStatusOf(inspected.id), playerProgression(), ballistaFireModeOf(inspected.id), upgrade);
    }
    const info = battleBuildingInfo(inspected, battleOwnedBuildingLevel(inspected));
    // Groupe homogene (double-clic, G46) : « Maisons ×4 » ; fiche et actions
    // restent celles du batiment principal.
    return battleInspectedGroupIds.size > 1 ? { ...info, title: `${info.title} ×${battleInspectedGroupIds.size}` } : info;
  }
  const aliveEntities = (ids: number[]): Entity[] => ids.map((id) => world.getById(id)).filter((e): e is Entity => e !== undefined && e.alive);
  // Ennemis inspectes (jamais dans battleSelection, donc jamais commandes) :
  // memes fiches qu'une selection alliee, stats de simulation, niveau
  // d'unite (Entity.level).
  const enemies = aliveEntities(battleEnemyInspection.ids);
  if (enemies.length > 0) {
    return enemies.length === 1 ? battleUnitInfo(enemies[0]!, world.time) : battleGroupInfo(enemies);
  }
  const units = aliveEntities(battleSelection.ids);
  if (units.length === 0) {
    // Source SELECTIONNEE (clic gauche) : sa fiche (HUD V1). La cible d'un ordre de recolte (clic droit) n'en a
    // jamais : les unites restent la selection (G66), et leur fiche reste affichee.
    const node = selectedResourceNodeId !== null ? world.resourceNodes.get(selectedResourceNodeId) : undefined;
    if (!node) return null;
    // Reserve restante sur la reserve INITIALE de cette source (taille du gisement, quantite de la carte : G71).
    const capacity = harvestNodeCapacity(node);
    return resourceNodeInfo(harvestNodeName(node), HARVEST_NODE_KINDS[node.resource].unit, world.resourceNodeAmounts.get(node.id) ?? capacity, capacity, fishSchoolHarvestNote(node));
  }
  // Heros seul selectionne (2026-11-06, G50, decision d'Antoine ; aucune fiche depuis
  // le 2026-11-02) : portrait et nom ; ses statistiques sont dans son HUD et son
  // inventaire (touche I). Dans un groupe, la fiche du groupe reste.
  if (units.length === 1 && units[0]!.hero) return heroCardInfo(units[0]!, heroDisplayName(units[0]!), heroPortraitUrl(units[0]!.hero.heroId));
  return units.length === 1 ? battleUnitInfo(units[0]!, world.time) : battleGroupInfo(units);
}

/** Cadence de la fiche : PV, recharges et minuteries n'ont pas besoin d'etre
 *  relus a chaque image ; un changement de selection, lui, est immediat. */
const ENTITY_INFO_REFRESH_MS = 100;
let entityInfoSelectionKey = '';
let entityInfoLastRefresh = 0;

function updateEntityInfoPanel(now: number): void {
  // Preparation de l'affichage au lancement (warmHudPanels) : la fiche montre ses exemples.
  if (hudPanelWarmup) return;
  if (!isEntityInfoContextActive()) {
    entityInfoSelectionKey = '';
    entityInfoPanel.update(null);
    return;
  }
  const key = `b:${battleSelection.ids.join(',')}:${battleEnemyInspection.ids.join(',')}:${battleInspectedEntityId}:${selectedResourceNodeId}`;
  if (key === entityInfoSelectionKey && now - entityInfoLastRefresh < ENTITY_INFO_REFRESH_MS) return;
  entityInfoSelectionKey = key;
  entityInfoLastRefresh = now;
  entityInfoPanel.update(withIllustrations(currentEntityInfo()));
}

/** Clic gauche maintenu en jeu, en attente de son relachement :
 *  sous UNIT_DRAG_THRESHOLD_PX c'est un clic (voir resolveBattleSelectionClick),
 *  au-dela un rectangle de selection (meme SelectionBox que l'editeur),
 *  jamais les deux. */
interface CommandDragState {
  startClientX: number;
  startClientY: number;
  dragging: boolean;
}
let commandDrag: CommandDragState | null = null;

function cancelCommandDrag(): void {
  if (commandDrag?.dragging) selectionBox.hide();
  commandDrag = null;
}

/** Double-clic MANUEL en jeu (deux clics sur la meme unite en moins de
 *  DOUBLE_CLICK_WINDOW_MS) ; etat separe de celui de l'editeur. */
let lastBattleUnitClickId: number | null = null;
let lastBattleUnitClickTime = 0;
/** Double-clic sur un batiment allie (2026-11-05, G46) : etat separe de celui
 *  des unites. */
let lastBattleBuildingClickId: number | null = null;
let lastBattleBuildingClickTime = 0;
/** Groupe homogene de batiments inspectes (meme camp, meme type, visibles a
 *  l'ecran au double-clic) : anneaux sur tous, fiche et actions sur le
 *  batiment principal (battleInspectedEntityId) seulement. Vide hors groupe. */
let battleInspectedGroupIds = new Set<number>();

/** Double-clic sur un batiment allie : tous les batiments vivants du meme
 *  camp et du meme type (BuildingDef.id) visibles a l'ecran (viewport, hors
 *  brouillard) ; le batiment clique reste le principal. */
function inspectVisibleSameTypeBuildings(anchor: Entity): void {
  const rect = canvas.getBoundingClientRect();
  const ids = world.entities.filter((e) => e.alive && e.isBuilding && !e.destructible && e.team === anchor.team && e.unitId === anchor.unitId && !hiddenByFog(e) && isInScreenRect(worldToScreen(e.x, e.z), rect)).map((e) => e.id);
  setBattleSelection([]);
  battleInspectedEntityId = anchor.id;
  battleInspectedGroupIds = new Set(ids.length > 0 ? ids : [anchor.id]);
  battleInspectionPulseStart = performance.now();
  selectedResourceNodeId = null;
}

/** Clic gauche (sans glisser) en bataille. Sans Shift : l'unite
 *  alliee vivante sous le curseur devient l'unique selection, un clic
 *  ailleurs (terrain, ennemi, batiment) vide la selection, un double-clic
 *  selectionne les unites visibles du meme type. Une unite ennemie ou un
 *  bâtiment allie cliques sont inspectes (bascule), jamais selectionnes.
 *  Avec Shift : ajoute ou retire l'unite, ne change rien ailleurs. Aucun
 *  ordre n'est transmis. */
function resolveBattleSelectionClick(event: MouseEvent): void {
  const pick = pickBattleObject(event);
  const unit = pick?.kind === 'unit' ? pick.entity : null;

  if (event.shiftKey) {
    if (unit) {
      battleSelection.toggle(unit.id);
      battleSelection.pulse();
      battleEnemyInspection.clear();
      battleInspectedEntityId = null;
    }
    lastBattleUnitClickId = null;
    return;
  }
  if (!unit) {
    lastBattleUnitClickId = null;
    // Unite ennemie sous le curseur : inspection seule ; un second clic sur
    // l'ennemi deja seul inspecte la retire.
    const enemyUnit = pick?.kind === 'enemy' ? pick.entity : null;
    if (enemyUnit) {
      const alreadyAlone = battleEnemyInspection.size === 1 && battleEnemyInspection.has(enemyUnit.id);
      setBattleEnemyInspection(alreadyAlone ? [] : [enemyUnit.id]);
      return;
    }
    // Bâtiment allie ou Baliste : bascule de l'inspection ; double-clic
    // (2026-11-05, G46) : tous les batiments allies du meme type visibles.
    const building = pick?.kind === 'building' ? pick.entity : null;
    const nowB = performance.now();
    if (building !== null && building.team === 'player' && building.id === lastBattleBuildingClickId && nowB - lastBattleBuildingClickTime < DOUBLE_CLICK_WINDOW_MS) {
      lastBattleBuildingClickId = null;
      inspectVisibleSameTypeBuildings(building);
      return;
    }
    lastBattleBuildingClickId = building ? building.id : null;
    lastBattleBuildingClickTime = nowB;
    battleInspectedGroupIds = new Set();
    const next = building !== null && building.id !== battleInspectedEntityId ? building.id : null;
    // Arbre (tronc ou feuillage), gisement ou buisson explore : selection (anneau, contenu) ; un second clic
    // dessus la retire.
    const source = pick?.kind === 'node' ? pick.node : null;
    setBattleSelection([]);
    battleInspectedEntityId = next;
    selectedResourceNodeId = source && source.id !== selectedResourceNodeId ? source.id : null;
    // Flash de selection : vrai evenement du joueur, pour un batiment comme pour une source.
    if (next !== null || selectedResourceNodeId !== null) battleInspectionPulseStart = performance.now();
    return;
  }

  const now = performance.now();
  if (unit.id === lastBattleUnitClickId && now - lastBattleUnitClickTime < DOUBLE_CLICK_WINDOW_MS) {
    lastBattleUnitClickId = null;
    // Unites du meme type visibles a l'ecran : le viewport sert de rectangle.
    const visible = selectableUnitsInScreenRect(world.entities, canvas.getBoundingClientRect(), worldToScreen, (id) => unitViews.getPosition(id));
    setBattleSelection(visible.filter((e) => e.unitId === unit.unitId).map((e) => e.id));
    return;
  }
  lastBattleUnitClickId = unit.id;
  lastBattleUnitClickTime = now;
  setBattleSelection([unit.id]);
}

/** Rectangle de selection relache en bataille. Priorite au joueur, quel
 *  que soit l'ordre des entites : s'il encadre au moins une unite alliee,
 *  il selectionne toutes les unites alliees encadrees et ignore les
 *  ennemis ; sinon il inspecte tous les ennemis encadres ; vide, il
 *  efface tout. */
function selectBattleUnitsInRect(rect: ScreenRect): void {
  const renderedPosition = (e: Entity): { x: number; z: number } => unitViews.getPosition(e.id) ?? { x: e.x, z: e.z };
  const players = selectableUnitsInScreenRect(world.entities, rect, worldToScreen, (id) => unitViews.getPosition(id));
  if (players.length > 0) {
    setBattleSelection(players.map((e) => e.id));
    return;
  }
  const enemies = world.entities.filter((e) => {
    if (!e.alive || e.isBuilding || e.team === 'player') return false;
    const pos = renderedPosition(e);
    return isInScreenRect(worldToScreen(pos.x, pos.z), rect);
  });
  if (enemies.length > 0) setBattleEnemyInspection(enemies.map((e) => e.id));
  else setBattleSelection([]);
}

/** Remplace toute selection et toute inspection de bataille par la
 *  selection commandable des unites alliees `entityIds` (vide : plus rien). */
function setBattleSelection(entityIds: Iterable<number>): void {
  battleSelection.set(entityIds);
  // Flash de selection : evenement explicite du joueur (clic, rectangle, double-clic, suivi du
  // Heros), jamais a la synchronisation par image ; une selection vide ne pulse pas.
  if (battleSelection.size > 0) battleSelection.pulse();
  battleEnemyInspection.clear();
  battleInspectedEntityId = null;
  // Nouvelle selection d'unites : la source selectionnee est retiree.
  if (battleSelection.size > 0) selectedResourceNodeId = null;
  // La cible de recolte etait celle de la selection precedente.
  harvestTargetNodeId = null;
  // Heros selectionne : il devient le Heros actif de l'interface (2026-11-21, G63).
  activateSelectedHero();
}

/** Remplace toute selection et toute inspection de bataille par
 *  l'inspection des unites ennemies `entityIds` : jamais commandable. */
function setBattleEnemyInspection(entityIds: Iterable<number>): void {
  battleEnemyInspection.set(entityIds);
  battleSelection.clear();
  battleInspectedEntityId = null;
  // Etat coherent (2026-11-23) : inspecter un ennemi retire aussi la source selectionnee.
  if (battleEnemyInspection.size > 0) selectedResourceNodeId = null;
}

/** Objet du monde sous le curseur, pour le joueur. */
type BattlePick =
  /** Unite alliee vivante (selectionnable, commandable). */
  | { kind: 'unit'; entity: Entity }
  /** Unite adverse vivante et VISIBLE (inspectable, jamais commandable). */
  | { kind: 'enemy'; entity: Entity }
  /** Batiment allie ou Baliste (inspectable). */
  | { kind: 'building'; entity: Entity }
  /** Source de ressource exploree et non epuisee. */
  | { kind: 'node'; node: ResourceNode };

/**
 * REGLE COMMUNE du clic gauche et du survol (2026-11-23) : ce que le joueur designe a l'ecran, dans cet ordre —
 * une unite (alliee ou adverse visible ; elle garde la priorite sur un batiment proche, la Baliste notamment,
 * dont le rayon de pointage a l'ecran est large), un batiment allie (silhouette ou emprise au sol), une source
 * exploree (arbre : tronc ou feuillage ; gisement, buisson : au sol). Jamais une
 * entite adverse hors de la vision (pickableEntities), ni un objet d'une case inexploree.
 */
function pickBattleObject(event: MouseEvent): BattlePick | null {
  const pickable = pickableEntities();
  const picked = pickEntityAtScreen(pickable, event.clientX, event.clientY, worldToScreen, (id) => unitViews.getPosition(id));
  const pickedUnit = picked !== null && picked.isBuilding ? pickEntityAtScreen(pickable.filter((e) => !e.isBuilding), event.clientX, event.clientY, worldToScreen, (id) => unitViews.getPosition(id)) : picked;
  if (pickedUnit !== null) return { kind: pickedUnit.team === 'player' ? 'unit' : 'enemy', entity: pickedUnit };
  const building = pickBattleInspectableBuilding(event, picked);
  if (building !== null) return { kind: 'building', entity: building };
  const ground = computeGroundPoint(event);
  const source = resourceNodeAtClick(event.clientX, event.clientY, ground);
  return source ? { kind: 'node', node: source } : null;
}

/** Anneaux de SELECTION des objets fixes de cette image : batiments inspectes (principal et groupe), source
 *  selectionnee. */
function selectedObjectRingTargets(): StaticRingTarget[] {
  const targets: StaticRingTarget[] = [];
  if (battleInspectedEntityId !== null) {
    const ids = battleInspectedGroupIds.size > 0 ? battleInspectedGroupIds : [battleInspectedEntityId];
    for (const id of ids) {
      const entity = world.getById(id);
      if (entity) targets.push({ key: `e${id}`, ...buildingRingFootprint(entity), tone: unitRingTone(entity.team) });
    }
  }
  if (shownResourceNode) targets.push({ key: `n${shownResourceNode.id}`, x: shownResourceNode.x, z: shownResourceNode.z, shape: circleShape(resourceRingRadius(shownResourceNode)), tone: 'object' });
  return targets;
}

/** Cercles de portee des batiments selectionnes qui tirent (selectedRangeRings) : un par batiment du groupe. */
function selectedRangeRingTargets(): StaticRingTarget[] {
  const targets: StaticRingTarget[] = [];
  if (battleInspectedEntityId === null) return targets;
  const ids = battleInspectedGroupIds.size > 0 ? battleInspectedGroupIds : [battleInspectedEntityId];
  for (const id of ids) {
    const entity = world.getById(id);
    // Tour : portee effective (au plus sa vision moins une case, 2026-12-05) ; Baliste : sa portee.
    const range = entity?.alive && entity.unitId ? (entity.buildingAttack ? buildingAttackReach(entity) : buildingAttackRangeTiles(entity.unitId)) : null;
    if (entity && range !== null) targets.push({ key: `r${id}`, x: entity.x, z: entity.z, shape: circleShape(range), tone: unitRingTone(entity.team) });
  }
  return targets;
}

/** Rayon de l'anneau de la source d'un ralliement (render/rallyMarkers.ts), null si elle n'existe plus ou est
 *  epuisee : le drapeau redevient un simple point. */
function rallySourceRadius(nodeId: number): number | null {
  const node = world.resourceNodes.get(nodeId);
  return node && (world.resourceNodeAmounts.get(node.id) ?? 1) > 0 ? resourceRingRadius(node) : null;
}

// --- Survol (2026-11-23) ------------------------------------------------------

/** Dernier mouvement de souris au-dessus du canvas (null : curseur ailleurs). */
let hoverPointer: MouseEvent | null = null;
/** Objet survole retenu au dernier pointage. */
let hoverPick: BattlePick | null = null;
let hoverNextAt = 0;
/** Vrai depuis le dernier mouvement de souris pas encore pointe. */
let hoverMoved = false;
/** Cadence du pointage de survol (ms) : au plus un pointage toutes les HOVER_PICK_MS quand la souris bouge, et
 *  un toutes les HOVER_IDLE_MS curseur immobile (le monde bouge sous lui). Rien n'impose de pointer a chaque
 *  image : un pointage parcourt les entites visibles et les sources (mesure, monde x20 : ~1,6 ms). */
const HOVER_PICK_MS = 80;
const HOVER_IDLE_MS = 250;

/**
 * Survol : anneau LEGER sous l'objet que le curseur designe, avec les memes regles que le clic gauche
 * (pickBattleObject). Jamais pendant un placement, un glisser (rectangle, camera), une pause ou sous un ecran ;
 * jamais sur un objet deja selectionne (son anneau de selection suffit). Rendu seulement : aucun etat de
 * selection, aucun ordre.
 */
function updateHover(now: number): void {
  const active = hoverPointer !== null && !inEditorMode && inBattlePhase() && !pauseMenuOpen && !screens.hasVisibleOverlay()
    && !buildingPlacementMode && !wallPlacement && cameraDrag === null && !(commandDrag?.dragging);
  if (!active) hoverPick = null;
  else if (now >= hoverNextAt + (hoverMoved ? 0 : HOVER_IDLE_MS - HOVER_PICK_MS)) {
    hoverNextAt = now + HOVER_PICK_MS;
    hoverMoved = false;
    hoverPick = pickBattleObject(hoverPointer!);
  }
  const pick = hoverPick;
  const objects: StaticRingTarget[] = [];
  let unit: Entity | null = null;
  if (pick?.kind === 'unit' || pick?.kind === 'enemy') {
    const e = pick.entity;
    if (e.alive && !hiddenByFog(e) && !battleSelection.has(e.id) && !battleEnemyInspection.has(e.id)) unit = e;
  } else if (pick?.kind === 'building') {
    const e = pick.entity;
    if (e.alive && e.id !== battleInspectedEntityId && !battleInspectedGroupIds.has(e.id)) objects.push({ key: `e${e.id}`, ...buildingRingFootprint(e), tone: unitRingTone(e.team) });
  } else if (pick?.kind === 'node') {
    const n = pick.node;
    if (n.id !== selectedResourceNodeId && n.id !== harvestTargetNodeId && (world.resourceNodeAmounts.get(n.id) ?? 1) > 0) objects.push({ key: `n${n.id}`, x: n.x, z: n.z, shape: circleShape(resourceRingRadius(n)), tone: 'object' });
  }
  hoverObjectRings.sync(objects);
  if (unit) {
    const pos = unitViews.getPosition(unit.id) ?? unit;
    placeUnitSelectionRing(hoverUnitRing, unit.team, pos.x, pos.z, unit.stats.radius);
  } else hoverUnitRing.visible = false;
}

/** Bâtiment allie (Mine, Caserne) ou Baliste inspecte en bataille : sa fiche
 *  est affichee, mais il n'entre jamais dans battleSelection, donc dans
 *  aucun ordre RTS (clic droit, S). Exclusif avec la selection d'unites et
 *  l'inspection d'ennemis (battleEnemyInspection). Id d'entite de la
 *  bataille en cours : abandonne quand l'entite disparait (world.clear())
 *  et a la destruction d'une Mine ou d'une Caserne, voir
 *  syncBattleInspection. */
let battleInspectedEntityId: number | null = null;
/** Flash de selection des OBJETS FIXES (batiment ou groupe de batiments, source, tas ; render/groundRing.ts,
 *  selectionPulseScale) : instant de la derniere selection explicite ; leurs anneaux gonflent brievement puis
 *  reviennent. Les anneaux eux-memes : selectedObjectRings (selectedObjectRingTargets). */
let battleInspectionPulseStart = -Infinity;

/** A chaque image, apres syncBattleInspection : le groupe suit le batiment
 *  principal (vide des que l'inspection change ou se vide, membres morts
 *  retires). */
function syncBattleInspectionGroup(): void {
  if (battleInspectedEntityId === null || !battleInspectedGroupIds.has(battleInspectedEntityId)) battleInspectedGroupIds = new Set();
  for (const id of battleInspectedGroupIds) { const e = world.getById(id); if (!e || !e.alive) battleInspectedGroupIds.delete(id); }
}

/** Bâtiment allie vivant sous le curseur : la Mine ou la Caserne pointee,
 *  sinon celui dont l'empreinte au sol contient le point vise. La Baliste
 *  n'est retenue que par son empreinte au sol, jamais par sa silhouette. */
function pickBattleInspectableBuilding(event: MouseEvent, picked: Entity | null): Entity | null {
  if (picked !== null && picked.team === 'player' && picked.isBuilding && picked.unitId !== 'ballista') return picked;
  const point = computeGroundPoint(event);
  if (!point) return null;
  for (const e of world.entities) {
    if (!e.alive || !e.isBuilding || e.team !== 'player' || !e.footprintObstacle) continue;
    if (obstacleContainsPoint(e.footprintObstacle, point.x, point.z)) return e;
  }
  return null;
}

/** A chaque image : abandonne une inspection devenue invalide (entite
 *  disparue apres world.clear(), Mine ou Caserne detruite — la Baliste
 *  detruite reste inspectable, son etat DÉTRUITE etant deja celui du HUD).
 *  L'anneau d'inspection est pose par selectedObjectRings (style commun,
 *  2026-11-23). L'inspection survit a la transition de fin de partie, comme
 *  la barre de PV qui en depend. */
function syncBattleInspection(): void {
  if (battleInspectedEntityId !== null) {
    const entity = world.getById(battleInspectedEntityId);
    if (!entity || (!entity.alive && entity.id !== ballistaEntityId)) battleInspectedEntityId = null;
  }
}

/** Debut de chaque bataille (reelle ou "Tester le scenario") : aucune
 *  selection, aucun ordre au clic droit en attente, Q relache, visee
 *  recalculee sous le curseur. */
function resetBattleControls(): void {
  setBattleSelection([]);
  cancelCommandDrag();
  lastBattleUnitClickId = null;
  pendingRightClickOrder = false;
  manualBallistaId = null;
  ballistaAutoTargets.clear();
  aimAtPointer();
}

/** Un ordre RTS ne peut etre emis que pendant un combat actif, temps en
 *  marche : jamais en pause (menu ou timeScale 0), pendant la transition de
 *  fin de vague (timeScale 0, battleOver) ni hors bataille. Empeche de mettre
 *  le jeu en pause pour programmer un ordre execute a la reprise. */
function canIssueRtsOrder(): boolean {
  return isBattleTimeRunning();
}

/** Unites qui recoivent les ordres (clic droit, S) : les unites alliees
 *  SELECTIONNEES, et elles seules (2026-11-05, G47, decision d'Antoine : le
 *  Heros n'est plus commande implicitement). Sans selection, aucun ordre. Le
 *  HUD du Heros (portrait, PV, mana, sorts, inventaire) ne depend pas de sa
 *  selection RTS. */
function rtsCommandIds(): number[] {
  return battleSelection.ids.filter((id) => {
    const e = world.getById(id);
    return e !== undefined && e.alive && e.team === 'player' && !e.isBuilding;
  });
}

/** Quelque chose est selectionne ou inspecte en bataille. */
function hasBattleSelection(): boolean {
  return battleSelection.size > 0 || battleEnemyInspection.size > 0 || battleInspectedEntityId !== null;
}

/** Batiments producteurs selectionnes, bâtis et a soi (fiche inspectee, ou tout
 *  le groupe du double-clic) : ils prennent le ralliement au clic droit
 *  (2026-11-05, G47). Meme regle que le bouton « Ralliement » de la fiche. */
function selectedProducerIds(): number[] {
  if (inTestMode || battleInspectedEntityId === null) return [];
  const ids = battleInspectedGroupIds.size > 0 ? [...battleInspectedGroupIds] : [battleInspectedEntityId];
  return ids.filter((id) => {
    const e = world.getById(id);
    const index = e ? ownedBuildingIndexByEntityId.get(e.id) : undefined;
    const owned = index !== undefined ? currentRun.buildings[index] : undefined;
    return !!e && e.alive && e.team === 'player' && !e.construction && !!owned && producibleUnits(owned.buildingId, buildingLevelOf(currentRun.upgrades, owned)).length > 0;
  });
}

/** Constructeurs commandes : Heros et Villageois vivants parmi les unites
 *  qui recoivent les ordres (2026-11-05, G46). */
function builderIds(): number[] {
  return rtsCommandIds().filter((id) => {
    const e = world.getById(id);
    return e !== undefined && e.alive && (e.hero !== null || e.worker !== null);
  });
}

/** Clic droit seul en bataille, en attente de son relachement : il
 *  devient un ordre au relachement, quel que soit le mouvement de la souris
 *  entre-temps. Annule si un clic gauche s'y ajoute (pan, voir cameraDrag) ;
 *  jamais pose pour Maj + clic droit (rotation). */
let pendingRightClickOrder = false;

/** Clic droit court en bataille, pour toute la selection : attaque
 *  ciblee de la meme entite si une entite hostile vivante est sous le curseur
 *  (unite ou batiment ennemi), sinon deplacement de groupe autour du point du
 *  sol — l'orchestration n'envoie que ce point, la simulation repartit les
 *  destinations (voir assignGroupDestinations, sim/orders.ts). La simulation
 *  valide encore la commande (unites vivantes du joueur, cible hostile
 *  vivante ou destination dans le plateau) au debut du prochain pas.
 *  Priorites (2026-11-05, G47) : unites selectionnees -> ordre d'unite ;
 *  batiments producteurs selectionnes sans unite -> point de ralliement ;
 *  rien de selectionne -> rien (plus aucun ordre implicite au Heros). */
function issueRightClickOrder(event: MouseEvent): void {
  if (!canIssueRtsOrder()) return;
  const entityIds = rtsCommandIds();
  if (entityIds.length === 0) {
    setRallyOfSelectedProducers(event);
    return;
  }

  const picked = pickEntityAtScreen(pickableEntities(), event.clientX, event.clientY, worldToScreen, (id) => unitViews.getPosition(id));
  if (picked !== null && picked.team !== 'player') {
    world.issueCommand({ kind: 'attack', entityIds, targetEntityId: picked.id });
    return;
  }

  const point = computeGroundPoint(event);
  if (!point) return;
  // Reparation manuelle (2026-11-08, decision d'Antoine) : batiment allie
  // bati et ENDOMMAGE vise, avec au moins une unite capable de reparer dans
  // la selection (sim/orders.ts canRepair : Heros, Villageois) -> ordre de
  // reparation ; prioritaire sur le depot et le deplacement vers ce
  // batiment. Jamais automatique : seulement ce clic.
  const repairerIds = entityIds.filter((id) => { const e = world.getById(id); return e !== undefined && canRepair(e); });
  if (repairerIds.length > 0) {
    const building = picked !== null && picked.team === 'player' && picked.isBuilding ? picked : battlePlayerBuildingAt(point.x, point.z);
    if (building && !building.construction && !building.destructible && building.hp < building.stats.maxHp - 1e-6) {
      const started = startRepairByUnits(building, repairerIds);
      if (started !== null) {
        const others = entityIds.filter((id) => id !== started);
        if (others.length > 0) world.issueCommand({ kind: 'move', entityIds: others, x: point.x, z: point.z });
      }
      return;
    }
  }
  // Heros : chantier allie vise -> construire ; arbre ou rocher vise ->
  // recolter. Villageois (2026-11-03) : source visee -> recolter, depot vise
  // -> deposer. Les autres unites selectionnees s'y deplacent.
  const heroIds = entityIds.filter((id) => world.getById(id)?.hero);
  const workerIds = entityIds.filter((id) => world.getById(id)?.worker);
  if (heroIds.length > 0 || workerIds.length > 0) {
    const others = entityIds.filter((id) => !heroIds.includes(id) && !workerIds.includes(id));
    const depot = picked !== null && picked.team === 'player' && !picked.construction && picked.isBuilding && (getBuilding(picked.unitId).dropOff?.length ?? 0) > 0 ? picked : battleDepotAt(point.x, point.z);
    const site = depot ? null : picked !== null && picked.team === 'player' && picked.construction ? picked : battleChantierAt(point.x, point.z);
    const chest = depot || site ? null : chestNear(point.x, point.z);
    // Coffre d'un camp encore defendu : refuse avec la raison, le Heros ne bouge pas.
    if (chest && isChestLocked(chest, world.camps)) {
      waveIndicator.flash('Camp encore défendu');
      return;
    }
    const drop = depot || site || chest ? null : itemDropNear(point.x, point.z);
    // Maison au champ cultive visee (2026-11-30) : la source de son champ.
    const farmNode = picked !== null && picked.team === 'player' && picked.alive && !picked.construction ? world.farmNodeOf(picked.id) ?? null : null;
    const node = depot || site || chest || drop ? null : farmNode ?? resourceNodeAtClick(event.clientX, event.clientY, point);
    // Depot manuel (2026-11-03) : clic droit sur un point de collecte avec
    // une ressource qu'il accepte (BuildingDef.dropOff) ; seules les unites
    // concernees y vont, rien n'est vide en silence.
    const accepted = depot ? getBuilding(depot.unitId).dropOff ?? [] : [];
    const canDeposit = (id: number): boolean => { const c = world.getById(id)?.cargo; return !!c && accepted.some((r) => c[r] > 0); };
    const carries = (ids: readonly number[]): boolean => ids.some((id) => { const c = world.getById(id)?.cargo; return !!c && cargoTotal(c) > 0; });
    const depositHeroIds = heroIds.filter(canDeposit);
    const heroCargo = depositHeroIds.length > 0;
    const command: PlayerCommand | null = heroIds.length === 0 ? null : depot
      ? (heroCargo ? { kind: 'deposit', entityIds: depositHeroIds, targetEntityId: depot.id } : null)
      : site
        ? { kind: 'build', entityIds: heroIds, targetEntityId: site.id }
        : chest
          ? { kind: 'openChest', entityIds: heroIds, chestId: chest.id }
          : drop
          ? { kind: 'pickupItem', entityIds: heroIds, dropId: drop.id }
          : node
            ? { kind: 'harvest', entityIds: heroIds, nodeId: node.id }
            : null;
    const depositWorkerIds = workerIds.filter(canDeposit);
    const workerCargo = depositWorkerIds.length > 0;
    // Chantier allie vise (2026-11-21, demande d'Antoine) : le Villageois le construit ou le reprend, comme le
    // Heros. Avant, ce cas manquait ici : le Villageois ne recevait qu'un deplacement vers le point, alors que
    // la simulation accepte l'ordre `build` pour lui (sim/orders.ts). Un chantier ne retient pas son premier
    // constructeur : progression et cout deja paye restent les siens.
    const workerCommand: PlayerCommand | null = workerIds.length === 0 ? null
      : depot ? (workerCargo ? { kind: 'deposit', entityIds: depositWorkerIds, targetEntityId: depot.id } : null)
      : site ? { kind: 'build', entityIds: workerIds, targetEntityId: site.id }
      : node ? { kind: 'harvest', entityIds: workerIds, nodeId: node.id }
      : null;
    if (depot && !heroCargo && !workerCargo && (heroIds.length > 0 || workerIds.length > 0)) {
      waveIndicator.flash(carries(heroIds) || carries(workerIds)
        ? `Aucune ressource acceptée — ${getBuilding(depot.unitId).displayName} : ${accepted.map((r) => CARGO_LABELS[r].toLowerCase()).join(', ')}`
        : 'Rien à déposer');
    }
    if (command || workerCommand) {
      if (node) {
        // Source visee : CIBLE de l'ordre (anneau jaune, etiquette), jamais une selection : les unites restent
        // la selection principale (2026-11-23).
        harvestTargetNodeId = node.id;
        harvestTargetTick = world.tick;
        // Bois, pierre et or s'exploitent des le depart (2026-11-05, G37) :
        // aucun outil a debloquer, aucun refus.
      }
      if (command) world.issueCommand(command);
      if (workerCommand) world.issueCommand(workerCommand);
      else if (workerIds.length > 0) world.issueCommand({ kind: 'move', entityIds: workerIds, x: point.x, z: point.z });
      if (others.length > 0) world.issueCommand({ kind: 'move', entityIds: others, x: point.x, z: point.z });
      return;
    }
  }
  world.issueCommand({ kind: 'move', entityIds, x: point.x, z: point.z });
}

/** Chantier du joueur dont l'emprise contient (x, z), ou null. */
function battleChantierAt(x: number, z: number): Entity | null {
  return world.entities.find((e) => {
    if (!e.alive || e.team !== 'player' || !e.construction || !e.footprintObstacle) return false;
    return obstacleContainsPoint(e.footprintObstacle, x, z);
  }) ?? null;
}

/** Depot de ressources du joueur (Hotel de ville, Scierie, Camp de mineur ;
 *  BuildingDef.dropOff) dont l'emprise contient (x, z). */
function battleDepotAt(x: number, z: number): Entity | null {
  return world.entities.find((e) => {
    if (!e.alive || e.team !== 'player' || !e.isBuilding || e.construction || !e.footprintObstacle || !(getBuilding(e.unitId).dropOff?.length)) return false;
    return obstacleContainsPoint(e.footprintObstacle, x, z);
  }) ?? null;
}

/** Batiment du joueur (bati ou chantier, Baliste comprise) dont l'emprise
 *  contient (x, z), ou null. */
function battlePlayerBuildingAt(x: number, z: number): Entity | null {
  return world.entities.find((e) => e.alive && e.team === 'player' && e.isBuilding && e.footprintObstacle !== null && obstacleContainsPoint(e.footprintObstacle, x, z)) ?? null;
}

/** Reparation manuelle au clic droit (2026-11-08) : paiement d'avance de tout
 *  le manque de PV (run/buildingRepair.ts, meme regle que le bouton « Reparer »
 *  de la fiche), ordre `repair` a l'unite capable de reparer LA PLUS PROCHE du
 *  batiment (une seule a la fois par batiment : un seul paiement, un seul
 *  budget). Renvoie l'id de cette unite, ou null (deja en reparation, stock
 *  insuffisant : message, aucun ordre, aucun pulse). */
function startRepairByUnits(building: Entity, repairerIds: readonly number[]): number | null {
  if ([...repairLedger.values()].some((r) => r.buildingId === building.id)) {
    waveIndicator.flash('Réparation déjà en cours');
    return null;
  }
  const budgetHp = building.stats.maxHp - building.hp;
  const cost = repairCost(building.unitId, budgetHp / building.stats.maxHp, wallPieceLength(building));
  if (!canPayRepair(cost)) {
    waveIndicator.flash(`Stock insuffisant pour réparer — ${formatRepairCost(cost)}`);
    return null;
  }
  const repairer = repairerIds
    .map((id) => world.getById(id))
    .filter((e): e is Entity => e !== undefined && e.alive)
    .sort((a, b) => Math.hypot(a.x - building.x, a.z - building.z) - Math.hypot(b.x - building.x, b.z - building.z) || a.id - b.id)[0];
  if (!repairer) return null;
  currentRun.gold = roundGold(currentRun.gold - cost.gold);
  currentRun.resources.wood -= cost.wood;
  currentRun.resources.stone -= cost.stone;
  const repairId = nextRepairId++;
  repairLedger.set(repairId, { paid: cost, budgetHp, buildingId: building.id });
  world.issueCommand({ kind: 'repair', entityIds: [repairer.id], targetEntityId: building.id, repairId, budgetHp });
  entityInfoSelectionKey = '';
  return repairer.id;
}

/** Coffre pas encore ouvert le plus proche de (x, z) a moins de 0,8 case, explore. */
function chestNear(x: number, z: number): Chest | null {
  let best: Chest | null = null;
  let bestD = 0.8;
  for (const c of world.chests) {
    if (c.opened || (fogActive() && !fogOfWar!.isExplored(c.x, c.z))) continue;
    const dist = Math.hypot(c.x - x, c.z - z);
    if (dist < bestD) {
      bestD = dist;
      best = c;
    }
  }
  return best;
}

/** Item au sol (butin) le plus proche de (x, z) a moins de 0,9 case, explore. */
function itemDropNear(x: number, z: number): { id: number } | null {
  let best: { id: number } | null = null;
  let bestD = 0.9;
  for (const d of world.itemDrops) {
    if (d.taken || (fogActive() && !fogOfWar!.isExplored(d.x, d.z))) continue;
    const dist = Math.hypot(d.x - x, d.z - z);
    if (dist < bestD) {
      bestD = dist;
      best = d;
    }
  }
  return best;
}

/** Source de ressource (arbre, rocher) la plus proche de (x, z) a moins d'une
 *  case, ou null. */
function resourceNodeNear(x: number, z: number): ResourceNode | null {
  let best: ResourceNode | null = null;
  let bestD = 1.1;
  for (const n of world.resourceNodes.values()) {
    // Arbre epuise : plus une source.
    if ((world.resourceNodeAmounts.get(n.id) ?? 1) <= 0) continue;
    // Champ de Maison (2026-11-30) : tout son rectangle compte, pas seulement son centre.
    const inField = n.id >= FARM_NODE_ID_BASE && n.block !== undefined && x >= n.block.minX && x <= n.block.maxX && z >= n.block.minZ && z <= n.block.maxZ;
    const d = inField ? 0 : Math.hypot(n.x - x, n.z - z);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

/** Ligne « Récolte » de la fiche d'un BANC DE POISSONS (2026-12-04) : depuis la rive (une case de terre a cote), ou
 *  au large (que de l'eau autour : reserve aux futurs navires). Autre source : undefined (ligne commune). */
function fishSchoolHarvestNote(node: ResourceNode): string | undefined {
  if (!isFishSchoolObstacle(currentMap.obstacles[node.id])) return undefined;
  const offshore = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).every(([dx, dz]) => world.isWaterAt(node.x + dx, node.z + dz));
  return offshore ? 'Au large : hors de portée à pied (futurs navires)' : 'Depuis la rive : clic droit avec un Villageois ou un Héros';
}

/** Source de ressource exploree visee par un clic : arbre (tronc ou
 *  feuillage, a l'ecran), sinon arbre ou rocher au sol (resourceNodeNear). */
function resourceNodeAtClick(clientX: number, clientY: number, ground: { x: number; z: number } | null): ResourceNode | null {
  const tree = treeAtScreen(clientX, clientY, ground);
  if (tree) return tree;
  const near = ground ? resourceNodeNear(ground.x, ground.z) : null;
  const node = near ? world.resourceNodes.get(near.id) : undefined;
  return node && (!fogActive() || fogOfWar!.isExplored(node.x, node.z)) ? node : null;
}

/** Pointage d'un arbre a l'ecran : tronc, milieu et couronne (hauteurs
 *  au-dessus du sol), a moins de TREE_PICK_PX du curseur. PROVISOIRE. */
const TREE_PICK_HEIGHTS = [0.3, 1.2, 2.2];
const TREE_PICK_PX = 28;

/** Arbre (bois restant > 0) explore le plus proche du curseur a l'ecran,
 *  parmi ceux a moins de 6 cases du point vise au sol (le feuillage cache le
 *  sol derriere lui). */
function treeAtScreen(clientX: number, clientY: number, ground: { x: number; z: number } | null): ResourceNode | null {
  if (!ground) return null;
  const rect = canvas.getBoundingClientRect();
  let best: ResourceNode | null = null;
  let bestD = TREE_PICK_PX;
  for (const n of world.resourceNodes.values()) {
    if (n.resource !== 'wood' || (world.resourceNodeAmounts.get(n.id) ?? 0) <= 0) continue;
    if (Math.hypot(n.x - ground.x, n.z - ground.z) > 6) continue;
    if (fogActive() && !fogOfWar!.isExplored(n.x, n.z)) continue;
    for (const h of TREE_PICK_HEIGHTS) {
      const v = new THREE.Vector3(n.x, h + surfaceY(n.x, n.z), n.z).project(renderer.camera);
      const d = Math.hypot(rect.left + (v.x * 0.5 + 0.5) * rect.width - clientX, rect.top + (-v.y * 0.5 + 0.5) * rect.height - clientY);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
  }
  return best;
}

/** Evenements du Heros d'un pas : bois et pierre au stock de la run, annonces
 *  (niveau, mort, retour). */
/** Camps neutres (apres chaque pas) : annonce du nettoyage, butin d'un ennemi. */
function handleCampEvents(): void {
  for (const ev of world.campEvents) {
    if (ev.type !== 'campCleared') continue;
    // Plus d'or au sol au nettoyage (2026-11-23, G70) : l'annonce ne parle que du coffre.
    const camp = world.camps[ev.campId]!;
    waveIndicator.flash(`${getCampKind(camp.kind).name} nettoyé ! Le coffre peut être ouvert`, 'important');
  }
  for (const ev of world.lootEvents) {
    if (ev.source === 'enemy') waveIndicator.flash(`Butin au sol : ${EQUIPMENT[ev.itemId]?.name ?? ev.itemId}`);
  }
}

// --- Montee de niveau du Heros (2026-11-02) ----------------------------------

/** Effet 3D de montee de niveau (render/levelUpVfx.ts) : PROVISOIRE et
 *  remplacable — seule cette ligne choisit l'implementation ; le
 *  declenchement vient de l'evenement de la simulation (HeroEvent 'levelUp'),
 *  jamais du rendu. */
const levelUpVfx: LevelUpEffect = createProceduralLevelUpEffect(renderer.scene);
/** Meme effet, en grand et plus long, sur l'Hotel de ville a chaque montee de niveau de la ville (2026-12-04 :
 *  onde au sol de ~7 cases, colonne de lumiere de ~10 de haut, 2,4 s) ; PROVISOIRE, comme levelUpVfx. */
const townLevelVfx: LevelUpEffect = createProceduralLevelUpEffect(renderer.scene, { scale: 3, duration: 2.4 });
/** Nova de l'Hotel de ville (2026-12-05, render/buildingNova.ts) : elle couvre tout le batiment, son nouveau rang
 *  s'affiche dessous, puis elle s'estompe et lance townLevelVfx (handleTownEvents). */
const townNova = new BuildingNova(renderer.scene);

/** Debris des batiments detruits (2026-12-05, render/buildingDebris.ts). */
const buildingDebris = new BuildingDebris();
renderer.scene.add(buildingDebris.group);
/** Batiments dont le tas est deja pose, et batiments vivants deja passes sur les tas (une fois chacun). */
const debrisSpawned = new Set<number>();
const debrisChecked = new Set<number>();

/** Tas d'un batiment detruit : pieces de son modele d'atelier au rang montre (piece de mur : module du rempart etire a
 *  sa longueur), sinon tas commun a la taille de son emprise. Un chantier inacheve ne laisse rien. */
function debrisSourceOf(e: Entity): DebrisSource | null {
  if (e.construction) return null;
  const w = e.wall;
  if (w) {
    const length = Math.hypot(w.bx - w.ax, w.bz - w.az);
    const x = (w.ax + w.bx) / 2, z = (w.az + w.bz) / 2;
    const model = wallModelFor(w.door !== null, w.wallType);
    const faction = e.team === 'player' ? LOCAL_PLAYER_COLOR : 'red';
    const base = { halfX: length / 2, halfZ: 0.45, faction, x, y: surfaceY(x, z), z, yaw: -Math.atan2(w.bz - w.az, w.bx - w.ax) } as const;
    return model?.moduleRempart ? { ...base, pieces: piecesAtLevel(model, atelierShownLevel(model)), stretchX: length / model.moduleRempart.longueurNominale } : { ...base, pieces: [] };
  }
  const fp = e.footprintObstacle;
  const centre = fp ? obstacleCenter(fp) : { x: e.x, z: e.z };
  const model = atelierModelOf(e.unitId);
  const pieces = model ? piecesAtLevel(model, atelierShownLevel(model)) : [];
  // Demi-emprise : celle des pieces du modele, bornee par l'emprise du jeu (une case de marge) ; sans modele, l'emprise.
  const tilesX = fp?.tilesX ?? 2, tilesZ = fp?.tilesZ ?? 2;
  let halfX = tilesX / 2, halfZ = tilesZ / 2;
  if (pieces.length > 0) {
    let mx = 0, mz = 0;
    for (const p of pieces) {
      mx = Math.max(mx, Math.abs(p.position[0]) + p.taille[0] / 2);
      mz = Math.max(mz, Math.abs(p.position[2]) + p.taille[2] / 2);
    }
    halfX = Math.min(mx, tilesX / 2 + 1);
    halfZ = Math.min(mz, tilesZ / 2 + 1);
  }
  return { pieces, halfX, halfZ, faction: atelierFactionOfKey(fp?.buildingModel), x: centre.x, y: surfaceY(centre.x, centre.z), z: centre.z, yaw: entityRotationY(e) };
}

/** Rectangle au sol (monde) d'un batiment ou d'une piece de mur, pour effacer les debris qu'il recouvre. */
function buildingGroundRect(e: Entity): { minX: number; maxX: number; minZ: number; maxZ: number } | null {
  const w = e.wall;
  if (w) return { minX: Math.min(w.ax, w.bx) - 0.5, maxX: Math.max(w.ax, w.bx) + 0.5, minZ: Math.min(w.az, w.bz) - 0.5, maxZ: Math.max(w.az, w.bz) + 0.5 };
  return e.footprintObstacle ? obstacleBounds(e.footprintObstacle) : null;
}
/** Banniere de montee de niveau de la ville (ui/townLevelBanner.ts, 2026-12-04). */
const townLevelBanner = new TownLevelBanner();

/** Montees de niveau d'UN pas, agregees par Heros (niveau final) : un seul
 *  effet 3D par Heros debout, meme si plusieurs niveaux tombent ensemble. La
 *  reaction du HUD (badges, barre de la ville) vient de la montee de niveau de
 *  la ville (handleTownEvents, 2026-11-21). */
function playLevelUps(levels: ReadonlyMap<number, number>): void {
  for (const [heroId] of levels) {
    const hero = world.getById(heroId);
    if (!hero || hero.team !== 'player' || !hero.alive) continue;
    levelUpVfx.play(heroId, () => {
      const p = unitViews.getPosition(heroId) ?? world.getById(heroId);
      return p ? { x: p.x, y: surfaceY(p.x, p.z), z: p.z } : null;
    });
  }
}

/** Effet 3D du Tourbillon (render/whirlwindVfx.ts) : PROVISOIRE et
 *  remplacable, comme levelUpVfx ; declenche par les evenements de la
 *  simulation (spellStart, whirlwindPulse, whirlwindEnd). */
const whirlwindVfx: WhirlwindEffect = createProceduralWhirlwindEffect(renderer.scene);
/** Effet 3D de la mort du Heros (render/heroDeathVfx.ts), declenche par son
 *  evenement de mort ; le jeu fonctionne sans lui. */
const heroDeathVfx: HeroDeathEffect = createHeroDeathEffect(renderer.scene, () => renderer.renderer.domElement.height / renderer.viewHeight);

function startWhirlwindVfx(heroId: number): void {
  whirlwindVfx.start(heroId, () => {
    const hero = world.getById(heroId);
    if (!hero?.alive || !hero.hero?.whirlwind) return null;
    const p = unitViews.getPosition(heroId) ?? hero;
    return { x: p.x, y: surfaceY(p.x, p.z), z: p.z };
  });
}

function handleHeroEvents(events: readonly HeroEvent[]): void {
  const levelUps = new Map<number, number>();
  for (const ev of events) {
    // Transport (2026-11-01) : la recolte et le ramassage remplissent le sac ;
    // seul le depot a un point de collecte (Hotel de ville, Scierie, Camp de mineur) remplit le stock de la run.
    // Ressources : voir handleCargoEvents (cargo economique, 2026-11-03).
    if (ev.type === 'itemPickup') {
      waveIndicator.flash(`Butin : ${EQUIPMENT[ev.itemId]?.name ?? ev.itemId}${ev.equipped ? ' — équipé' : ''}`);
      heroInventoryRefreshAt = 0;
    } else if (ev.type === 'itemPickupFull') {
      waveIndicator.flash(`Sac plein — ${EQUIPMENT[ev.itemId]?.name ?? ev.itemId} reste au sol`);
    } else if (ev.type === 'chestOpened') {
      // Le butin tombe au sol devant le coffre (World.dropItem) : a ramasser.
      waveIndicator.flash(ev.itemId ? `Coffre ouvert : ${EQUIPMENT[ev.itemId]?.name ?? ev.itemId}` : 'Coffre vide');
    } else if (ev.type === 'repairEnd') {
      settleRepair(ev.repairId, ev.budgetHp > 0 ? 1 - ev.restoredHp / ev.budgetHp : 0, ev.reason === 'done');
    } else if (ev.type === 'chestLocked') {
      waveIndicator.flash('Camp encore défendu');
    } else if (ev.type === 'built') {
      const index = ownedBuildingIndexByEntityId.get(ev.buildingId);
      const owned = index !== undefined ? currentRun.buildings[index] : undefined;
      if (owned) delete owned.constructionProgress;
    } else if (ev.type === 'levelUp') {
      // VFX et badge (2026-11-02) a la place de l'ancien bandeau texte.
      levelUps.set(ev.heroId, Math.max(levelUps.get(ev.heroId) ?? 0, ev.level));
    } else if (ev.type === 'death') {
      // Mort heroique (2026-11-06, G48) : effet unique, a la mort seulement ; la
      // partie continue tant que la Baliste existe. Chaque Heros a son propre
      // delai (2026-11-21) : les autres restent utilisables.
      heroDeathVfx.play(ev.x, surfaceY(ev.x, ev.z), ev.z);
      const fallen = world.getById(ev.heroId);
      waveIndicator.flash(`${fallen ? heroDisplayName(fallen) : 'Le Héros'} est tombé — retour dans ${Math.round(ev.respawnIn)} s · la partie continue`);
    } else if (ev.type === 'respawn') {
      const back = world.getById(ev.heroId);
      waveIndicator.flash(`${back ? heroDisplayName(back) : 'Le Héros'} revient à la Baliste`);
    } else if (ev.type === 'spellStart' && getSpell(ev.spellId).whirlwind) {
      startWhirlwindVfx(ev.heroId);
    } else if (ev.type === 'whirlwindPulse') {
      whirlwindVfx.pulse(ev.x, surfaceY(ev.x, ev.z), ev.z, getSpell('whirlwind').whirlwind!.radiusTiles);
      // Degats du Tourbillon : meme flash blanc que tout coup qui touche,
      // sur CHAQUE cible de la frappe (2026-11-05 ; applyDamageToEntity cote
      // simulation, evenement whirlwindPulse.hits cote rendu).
      for (const id of ev.hits) playHitFlash(id);
    } else if (ev.type === 'whirlwindEnd') {
      whirlwindVfx.stop(ev.heroId);
    } else if (ev.type === 'spellCancel') {
      const name = getSpell(ev.spellId).name;
      const why = ev.reason === 'out-of-range' ? 'cible hors de portée' : ev.reason === 'target' ? 'cible perdue' : ev.reason === 'no-mana' ? 'mana insuffisant' : ev.reason === 'death' ? 'Héros à terre' : ev.reason === 'taunt' ? 'Héros provoqué' : 'interrompu';
      if (ev.reason !== 'death') waveIndicator.flash(`${name} annulé — ${why}${ev.refunded > 0 ? ' (mana rendu)' : ''}`);
    }
  }
  if (levelUps.size > 0) playLevelUps(levelUps);
}

/** Evenements de la ville d'un pas (World.townEvents, 2026-11-21, G63) : une montee de niveau fait briller
 *  la barre de la ville et les badges des Heros, une seule fois par pas (niveau final). */
function handleTownEvents(): void {
  // Hotel de ville (2026-12-04, decision d'Antoine) : son rang suit le niveau de la ville, sans bouton ; il change
  // ici, avec ses effets, dans toutes les phases (run/productionOrders.ts syncTownLevelRanks).
  const shownBefore = new Map(Object.values(BUILDINGS).filter((d) => d.rankFollowsTownLevel).map((d) => [d.id, displayedUpgradeLevel(typeRankLevel(currentRun.upgrades, d.id))]));
  const changed = syncTownLevelRanks(currentRun, playerProgression(), world);
  const hall = world.entities.find((e) => e.alive && e.team === 'player' && e.unitId === 'townhall');
  const hallModel = hall ? buildingViewsByEntityId.get(hall.id)?.root : undefined;
  if (changed.length > 0) {
    // NOVA (2026-12-05, demande d'Antoine : « il faut que la nova recouvre completement le batiment et que les
    // nouveaux effets visuels n'apparaissent que lorsque la nova s'estompe ») : en partie, le modele garde son ancien
    // rang (atelierRankHolds) jusqu'a ce que la nova le couvre entierement, puis prend le nouveau sous elle ; l'onde,
    // la colonne et les particules partent quand elle s'estompe. Hors partie : visuel tout de suite.
    if (hall && hallModel && inBattlePhase()) {
      for (const c of changed) if (!atelierRankHolds.has(c.buildingId)) atelierRankHolds.set(c.buildingId, shownBefore.get(c.buildingId) ?? 1);
      const at = { x: hall.x, y: surfaceY(hall.x, hall.z), z: hall.z };
      townNova.play(hall.id, hallModel, {
        onCovered: () => {
          atelierRankHolds.clear();
          syncAtelierRankLevels();
        },
        onFade: () => townLevelVfx.play(hall.id, () => at),
      });
    }
    syncAtelierRankLevels();
    entityInfoSelectionKey = '';
  }
  let level = 0;
  for (const ev of world.townEvents) if (ev.type === 'levelUp') level = Math.max(level, ev.level);
  if (level === 0 || !inBattlePhase()) return;
  heroHud.pulseLevelUp(level);
  // Montee de niveau bien visible (2026-12-04, demande d'Antoine : « Il faut que le joueur le sache ») : banniere au
  // centre haut de l'ecran avec ce que le niveau apporte (remplace l'annonce du bandeau de vague) ; nova et effet sur
  // l'Hotel de ville ci-dessus.
  const heroes = world.entities.filter((e) => e.hero && e.team === 'player').length;
  townLevelBanner.show(level, townLevelUpNews(level, heroes));
}

/** Carte du HUD d'un Heros recrute. */
function heroCardState(hero: Entity, active: boolean): HeroCardState {
  const h = hero.hero!;
  const whirl = hero.alive ? h.whirlwind : null;
  const cast = h.spellCast && hero.cast ? { name: getSpell(h.spellCast.spellId).name, progress: hero.cast.elapsed / Math.max(hero.cast.duration, 1e-6) }
    : whirl ? { name: getSpell(whirl.spellId).name, progress: whirl.elapsed / whirl.durationSeconds } : null;
  return {
    id: hero.id,
    name: heroDisplayName(hero),
    portrait: heroPortraitUrl(h.heroId),
    level: h.level,
    hp: hero.hp,
    maxHp: hero.stats.maxHp,
    mana: h.mana,
    maxMana: h.maxMana,
    cast,
    respawnIn: !hero.alive && h.respawnTimer > 0 ? h.respawnTimer : null,
    active,
  };
}

/** Etat du HUD : ville (toujours), une carte par Heros recrute, sorts et action du Heros actif. */
function heroHudState(): HeroHudState {
  const inGame = inBattlePhase() || inTestMode;
  const heroes = inGame ? playerHeroes() : [];
  const hero = inGame ? activeHero() : null;
  const h = hero?.hero;
  const whirl = hero?.alive ? h?.whirlwind ?? null : null;
  return {
    town: { level: world.town.level, xp: world.town.xp },
    heroes: heroes.map((e) => heroCardState(e, e.id === hero?.id)),
    activeName: hero ? heroDisplayName(hero) : null,
    action: hero?.alive && h ? heroActionProgress(hero) : null,
    spells: (h?.spells ?? []).map((spell) => {
      const casting = h?.spellCast?.spellId === spell.id;
      // Tourbillon en cours : aucun sort (2026-11-03).
      const spinning = !!whirl;
      // Recharge (2026-11-03) : apres la fin de l'effet.
      const cooldown = h?.spellCooldowns[spell.id] ?? 0;
      const enabled = !!hero?.alive && !casting && !spinning && cooldown <= 0 && !!h && h.mana >= spell.manaCost && isBattleTimeRunning();
      const why = !hero?.alive ? 'Héros à terre' : casting ? 'Incantation en cours' : spinning ? 'Tourbillon en cours' : cooldown > 0 ? `Recharge : ${Math.ceil(cooldown)} s` : h && h.mana < spell.manaCost ? 'Mana insuffisant' : '';
      const ww = spell.whirlwind;
      const details = ww
        ? `${spell.manaCost} mana · ${ww.durationSeconds} s · ${Math.round(ww.damageRatio * 100)} % des dégâts d’attaque par frappe (1 / ${ww.pulseSeconds} s, rayon ${String(ww.radiusTiles).replace('.', ',')})${spell.cooldownSeconds ? ` · recharge ${spell.cooldownSeconds} s après l’effet` : ''}`
        : `${spell.manaCost} mana · ${spell.castSeconds} s · portée ${spell.rangeTiles}`;
      return {
        id: spell.id,
        name: spell.name,
        cost: spell.manaCost,
        icon: spell.icon,
        enabled,
        hint: `${spell.name} — ${details}. ${spell.description}${why ? ` (${why})` : ''}`,
        castProgress: casting && hero?.cast ? Math.min(1, hero.cast.elapsed / Math.max(hero.cast.duration, 1e-6))
          : whirl?.spellId === spell.id ? Math.min(1, whirl.elapsed / whirl.durationSeconds)
          : cooldown > 0 && spell.cooldownSeconds ? Math.max(0, 1 - cooldown / spell.cooldownSeconds) : null,
        cooldown: cooldown > 0 ? Math.ceil(cooldown) : null,
        // Surbrillance du sort actif (2026-11-20) : etat reel de la simulation, jamais une minuterie de
        // l'interface. Soin : incantation (HeroState.spellCast, de son debut a portee jusqu'a son effet ou
        // son annulation) ; Tourbillon : effet canalise (HeroState.whirlwind, du lancement a sa fin ou a
        // la mort). Un lancement refuse ne cree aucun de ces etats.
        active: !!hero?.alive && (casting || whirl?.spellId === spell.id),
      };
    }),
  };
}

/** Action en cours du Heros (barre de progression du HUD, sans nature) :
 *  incantation, ramassage d'un item, cycle de recolte (une unite toutes les
 *  HARVEST_NODE_KINDS[r].seconds x HERO_HARVEST_FACTOR), construction du
 *  chantier vise ; null sinon. */
function heroActionProgress(hero: Entity): { progress: number; remaining: number } | null {
  const h = hero.hero!;
  if (hero.cast) return { progress: Math.min(1, hero.cast.elapsed / Math.max(hero.cast.duration, 1e-6)), remaining: hero.cast.duration - hero.cast.elapsed };
  if (h.whirlwind) return { progress: Math.min(1, h.whirlwind.elapsed / h.whirlwind.durationSeconds), remaining: h.whirlwind.durationSeconds - h.whirlwind.elapsed };
  if (h.working === 'gather') {
    // Ramassage, ou ouverture d'un coffre (plus longue).
    const total = hero.order.type === 'openChest' ? CHEST_OPEN_SECONDS : PICKUP_SECONDS;
    return { progress: Math.min(1, h.workTimer / total), remaining: total - h.workTimer };
  }
  if (h.working === 'chop' || h.working === 'mine' || h.working === 'forage') {
    const node = hero.order.type === 'harvest' ? world.resourceNodes.get(hero.order.nodeId) : undefined;
    const interval = (node ? HARVEST_NODE_KINDS[node.resource].seconds : HARVEST_NODE_KINDS.wood.seconds) * HERO_HARVEST_FACTOR;
    return { progress: Math.min(1, h.workTimer / interval), remaining: interval - h.workTimer };
  }
  // Depot : instantane au contact (2026-11-04), aucune barre.
  if (h.working === 'build' && hero.order.type === 'repair' && h.repairJob) {
    // Reparation : part du budget de PV rendue, au rythme de REPAIR_FULL_SECONDS.
    const target = world.getById(h.repairJob.targetId);
    const left = h.repairJob.budgetHp - h.repairJob.restoredHp;
    if (target) return { progress: h.repairJob.restoredHp / Math.max(h.repairJob.budgetHp, 1e-6), remaining: left / (target.stats.maxHp / REPAIR_FULL_SECONDS) };
  }
  if (h.working === 'build' && hero.order.type === 'build') {
    const site = world.getById(hero.order.targetEntityId)?.construction;
    if (site) return { progress: site.progress, remaining: (1 - site.progress) * site.buildTime };
  }
  return null;
}

/** Bois et pierre que coute `buildingId` (BuildingDef.resourceCost),
 *  `times` fois ; verification et debit : run/buildingCosts.ts (purs,
 *  testes par tests/sim/couts.mts). */
function buildingResourceCost(buildingId: string, times = 1): Record<ResourceKind, number> {
  return buildingMaterialCost(buildingId, times);
}

function canAffordBuildingResources(buildingId: string, times = 1): boolean {
  return canAffordMaterials(currentRun.resources, buildingId, times);
}

function payBuildingResources(buildingId: string, times = 1): void {
  payMaterials(currentRun.resources, buildingId, times);
}

/** S en bataille : interrompt l'ordre de toutes les unites
 *  selectionnees, qui passent en Garde. */
function issueStopOrder(): void {
  const entityIds = rtsCommandIds();
  if (entityIds.length === 0 || !canIssueRtsOrder()) return;
  world.issueCommand({ kind: 'stop', entityIds });
}

/** Vrai si le focus clavier est dans un champ de saisie : un raccourci de
 *  jeu ne doit pas se declencher pendant une frappe (voir KI-19). */
function isTypingInField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target.isContentEditable;
}

/** Point du sol (position REELLE du clic, pas alignee sur une case) sous le
 *  curseur, ou null si le rayon ne touche pas le plan. */
function computeGroundPoint(event: MouseEvent): { x: number; z: number } | null {
  setRaycasterFromEvent(event);
  if (!intersectTerrain(raycaster.ray, groundHit)) return null;
  return { x: groundHit.x, z: groundHit.z };
}

/** Ce qui occupe le terrain pour la pose libre d'un batiment
 *  (run/buildingPlacement.ts, 2026-11-06, G48) : pas sur un obstacle bloquant, un
 *  batiment possede ou la Baliste, pas sur l'eau ni une source debout, sur des
 *  cases existantes de la carte (plus de limite de territoire depuis le
 *  2026-11-02, demande d'Antoine), loin des murs et des unites vivantes. */
function buildingPlacementWorld(): BuildingPlacementWorld {
  return {
    // Eau et gues (isWaterTile) : ni batiment, ni mur.
    isBuildableCell: (cellX, cellZ) => isMapTile(cellX + 0.5, cellZ + 0.5) && !isWaterTile(cellX + 0.5, cellZ + 0.5),
    // ESSAI (recherche, collines lisses) : au-dela de 0,12 case d'ecart sous l'emprise, c'est une pente.
    flatLevelOver: (minX, maxX, minZ, maxZ) => (gameTerrain().bumpSpanOver(minX, maxX, minZ, maxZ) > 0.12 ? null : gameTerrain().flatLevelOver(minX, maxX, minZ, maxZ)),
    // Les DECORS (arbres, rochers, vegetation, structures decoratives…) sont
    // purement visuels depuis le 2026-10-28 (voir config/constants.ts,
    // isBlockingMapObstacle) : un batiment se pose dessus. Batiments possedes,
    // chantiers, plateforme Baliste et destructibles bloquent toujours.
    blockers: [
      ...currentMap.obstacles.filter(isBlockingMapObstacle),
      ...activeBuildingObstacles(),
      ...world.entities.filter((e) => e.alive && !e.wall && e.footprintObstacle).map((e) => e.footprintObstacle!),
      // Parcelles de champ des Maisons (2026-11-30) : reservees a la pose, cultivees ou non, chantiers compris.
      ...world.entities.flatMap((e): ObstacleDef[] => {
        if (!e.alive || !e.isBuilding) return [];
        const box = fieldPlotBox(e.unitId, e.x, e.z, entityRotationY(e));
        return box ? [{ kind: 'building', tilesX: box.halfW * 2, tilesZ: box.halfD * 2, x: box.x, z: box.z, footprint: { ...box, navigationPadding: 0 } }] : [];
      }),
    ],
    // Source debout (arbre, gros gisement de pierre ou d'or, 2026-11-02) : sa
    // case bloque les unites terrestres, donc aussi toute pose — regle unique
    // (config/resourceNodes.ts, resourceNodeCellKeys). Source epuisee : de
    // nouveau constructible.
    sources: [...world.resourceCells].map((k) => {
      const [x, z] = k.split(',').map(Number) as [number, number];
      return { minX: x, maxX: x + 1, minZ: z, maxZ: z + 1 };
    }),
    // Lignes de mur et portes V2 : meme ecart que la pose d'un mur pres d'un batiment.
    walls: world.entities.filter((e) => e.alive && e.wall).map((e) => {
      const type = getWallType(e.wall!.wallType);
      return { segment: e.wall!, clearance: type.halfWidth + type.buildingClearance };
    }),
    bodies: world.entities.filter((e) => e.alive && !e.isBuilding).map((e) => ({ x: e.x, z: e.z, radius: e.stats.radius })),
  };
}

/** Pas de simulation du dernier message d'ordre impossible : jamais de rafale,
 *  quand un groupe echoue a la suite. */
let lastUnreachableFlashTick = Number.NEGATIVE_INFINITY;
const UNREACHABLE_FLASH_TICKS = 90;

/** Ordre manuel qui n'a pas pu aboutir (source enfermee, chantier ou destination
 *  hors d'atteinte, 2026-11-06, G49) : l'unite s'est arretee seule, feedback
 *  discret, une fois. Les ordres automatiques n'emettent aucun evenement. */
function flashUnreachableOrders(): void {
  const failed = world.orderEvents.find((ev) => ev.outcome === 'failed' && (ev.reason === 'unreachable' || ev.reason === 'no-work-stand') && world.getById(ev.entityId)?.team === 'player');
  if (!failed || world.tick - lastUnreachableFlashTick < UNREACHABLE_FLASH_TICKS) return;
  lastUnreachableFlashTick = world.tick;
  const site = failed.order === 'build' || failed.order === 'repair';
  waveIndicator.flash(failed.reason === 'no-work-stand' ? 'Aucun emplacement de travail disponible' : failed.order === 'harvest' ? 'Aucun accès à cette ressource' : site ? 'Impossible d’atteindre le chantier' : failed.order === 'attack' ? 'Impossible d’atteindre la cible' : 'Impossible d’atteindre la destination');
}

/** Cases existantes de `currentMap` (resolveMapCells), recalculees quand la
 *  carte change. */
let mapTilesCache: { map: MapDef; cells: unknown; keys: Set<string> } | null = null;

/** Vrai si le point (x, z) est sur une case existante de la carte courante. */
function isMapTile(x: number, z: number): boolean {
  if (!mapTilesCache || mapTilesCache.map !== currentMap || mapTilesCache.cells !== currentMap.cells) {
    mapTilesCache = { map: currentMap, cells: currentMap.cells, keys: new Set(resolveMapCells(currentMap).map((c) => cellKey(c.x, c.z))) };
  }
  return mapTilesCache.keys.has(cellKey(Math.floor(x), Math.floor(z)));
}

/** Cases d'eau ou de gue de `currentMap` (liquidCellKeys ; G83 : un gue est praticable mais jamais constructible),
 *  recalculees quand sa liste de surfaces change. Regles de POSE seulement (la navigation est celle de la simulation). */
let waterTilesCache: { cells: readonly SurfaceCellDef[] | undefined; keys: Set<string> } | null = null;

/** Vrai si le point (x, z) est sur une case d'eau ou de gue de la carte courante. */
function isWaterTile(x: number, z: number): boolean {
  const cells = currentMap.surfaceCells;
  if (!waterTilesCache || waterTilesCache.cells !== cells) waterTilesCache = { cells, keys: liquidCellKeys(cells) };
  return waterTilesCache.keys.has(cellKey(Math.floor(x), Math.floor(z)));
}

// --- Sol du village (2026-11-02, demande d'Antoine) ----------------------

/** Terre battue sous les batiments du joueur et chemins entre batiments
 *  proches (render/settlementGround.ts) : purement visuel, derive des
 *  batiments poses (chantiers compris), dans leur ordre de pose. Un batiment
 *  detruit garde sa terre battue jusqu'au plateau suivant ou a la run
 *  suivante. Plateau de la Survie seulement (ni editeur, ni « Tester le
 *  scenario »). Verification toutes les SETTLEMENT_CHECK_SECONDS (temps
 *  reel) ; repeint seulement si un batiment est apparu. */
const SETTLEMENT_CHECK_SECONDS = 0.2;
let settlementBoard: typeof board | null = null;
const settlementSites = new Map<string, SettlementSite>();
let settlementCheckIn = 0;
let settlementMapCells: { map: MapDef; keys: Set<string> } | null = null;

function updateSettlementGround(realDt: number): void {
  if (inEditorMode || inTestMode) return;
  settlementCheckIn -= realDt;
  if (settlementCheckIn > 0) return;
  settlementCheckIn = SETTLEMENT_CHECK_SECONDS;
  if (settlementBoard !== board) {
    settlementBoard = board;
    settlementSites.clear();
  }
  let added = false;
  for (const e of world.entities) {
    if (!e.isBuilding || e.team !== 'player' || !e.footprintObstacle || !leavesSettlementGround(e.unitId)) continue;
    const b = obstacleBounds(e.footprintObstacle);
    const key = `${b.minX},${b.minZ},${b.maxX},${b.maxZ}`;
    if (settlementSites.has(key)) continue;
    // Centre et rotation VISUELLE (2026-11-23) : la terre suit l'orientation du batiment.
    const centre = obstacleCenter(e.footprintObstacle);
    settlementSites.set(key, { buildingId: e.unitId, x: centre.x, z: centre.z, rotationY: e.footprintObstacle.rotationY ?? 0, ...b });
    added = true;
  }
  if (added) repaintSettlementGround();
}

/** Surfaces de la carte + terre battue du village (jamais sur l'eau ni hors
 *  de la carte), seuls les morceaux de sol touches sont reconstruits. Les batiments du camp de depart sont deja
 *  traces dans la carte (data/villagePaths.ts) : seuls les autres recoivent leur terre ici (2026-11-23). */
function repaintSettlementGround(): void {
  if (settlementMapCells?.map !== currentMap) settlementMapCells = { map: currentMap, keys: new Set(resolveMapCells(currentMap).map((c) => cellKey(c.x, c.z))) };
  const inMap = settlementMapCells.keys;
  const painted = buildSurfaceIndex(currentMap.surfaceCells);
  const existing = new Set<string>();
  for (const [key, surface] of painted) if (surface === SETTLEMENT_SURFACE) existing.add(key);
  const layout = startingBaseLayoutOf(currentMap);
  const starting = layout ? [...layout.buildings.map((b) => ({ id: b.buildingId, x: b.x, z: b.z })), { id: 'ballista', x: layout.ballista.x, z: layout.ballista.z }] : [];
  const fromMap = (site: SettlementSite): boolean => starting.some((s) => s.id === site.buildingId && Math.abs(s.x - site.x) < 0.6 && Math.abs(s.z - site.z) < 0.6);
  const sites = [...settlementSites.values()];
  const dirt = settlementGroundCells(sites, (x, z) => inMap.has(cellKey(x, z)) && !isWaterTile(x + 0.5, z + 0.5), existing, fromMap);
  if (board.pathMask) {
    const shapes = settlementGroundShapes(sites, (x, z) => existing.has(cellKey(x, z)), fromMap);
    // Seuils de ces constructions : lieux de passage, sans touffe de bord (render/pathMask.ts).
    const seuils = sites.filter((s) => hasEntrance(s.buildingId) && !fromMap(s)).map((s) => ({ ...entrancePoint(s.buildingId, s.x, s.z, s.rotationY), radius: 1.7 }));
    board.pathMask.setSettlementShapes(shapes, seuils);
    for (const key of board.pathMask.hidden) painted.delete(key);
    if (shapes.length) board.tufts?.clearPaths(board.pathMask, shapesBounds(shapes, 1));
  } else {
    for (const key of dirt) painted.set(key, SETTLEMENT_SURFACE);
    board.tufts?.clearCells(dirt);
  }
  if (ESSAI_G84) {
    const entrances = sites.filter((s) => hasEntrance(s.buildingId) && !fromMap(s)).map((s) => {
      const e = entrancePoint(s.buildingId, s.x, s.z, s.rotationY);
      return { x: e.x, z: e.z, r: 1.7, v: 1 };
    });
    essaiTerreDuJoueur([...existing, ...dirt], entrances);
  }
  board.terrain.updateSurfaces(painted);
}

/** Touffes d'herbe (render/grassTufts.ts) retirees sous tout batiment, chantier, mur ou porte
 *  apparu sur le plateau affiche, y compris ceux du camp de depart. Purement visuel, une fois par
 *  entite ; une touffe retiree ne repousse pas. */
let tuftsClearedBoard: Board | null = null;
let tuftsClearedEntities = new WeakSet<Entity>();

function updateGrassTufts(): void {
  const shown = inTestMode ? testBoard : board;
  if (inEditorMode || !shown?.tufts) return;
  if (tuftsClearedBoard !== shown) {
    tuftsClearedBoard = shown;
    tuftsClearedEntities = new WeakSet();
  }
  for (const e of world.entities) {
    if (!e.isBuilding || tuftsClearedEntities.has(e)) continue;
    tuftsClearedEntities.add(e);
    if (e.wall) shown.tufts.clearWall(e.wall.ax, e.wall.az, e.wall.bx, e.wall.bz, e.wall.door !== null);
    else if (e.footprintObstacle) shown.tufts.clearFootprint(obstacleBounds(e.footprintObstacle));
  }
}

/** Nouvelle run : plus aucune terre battue des batiments de la precedente
 *  (le sol est repeint a la verification suivante, Baliste comprise, sur le
 *  plateau alors en place). */
function resetSettlementGround(): void {
  settlementSites.clear();
  settlementCheckIn = 0;
}

// --- Achat/placement de batiments (2026-08-17, chantier "batiments
// achetables") -----------------------------------------------------------
//
// Choisir un batiment dans le menu Construire n'achete rien immediatement :
// ca entre en mode de POSE (fantome + apercu vert/rouge qui suit le
// curseur), l'or et les ressources ne sont deduits qu'au clic de
// CONFIRMATION sur une case valide — annuler (Echap/clic droit) ne coute
// donc jamais rien, puisque rien n'a encore ete depense. Reutilise
// entierement l'infrastructure de l'editeur de maps (buildGhost/
// buildCellPreview, editor/editorScene.ts) et la validation de case
// (isValidPlacementTile), plutot que de dupliquer une deuxieme logique de
// validite. Un batiment pose ne se deplace plus ensuite.

interface BuildingPlacementMode {
  buildingId: string;
  /** Orientation courante (radians) : R ou Ctrl+molette la tournent par pas de
   *  15° (2026-11-06, G48), voir rotateBuildingPlacement. L'empreinte reelle
   *  suit cette rotation (OwnedBuilding.rotationY). */
  rotationY: number;
  /** Ecart au hasard compris dans `rotationY` (2026-12-05, placementJitter) : retire puis retire au sort a chaque
   *  pose repetee (Maj), les tours de R du joueur gardes. */
  jitter: number;
}

/** Ecart d'orientation au hasard a chaque pose (2026-12-05, demande d'Antoine : villes plus organiques ; son choix
 *  parmi trois propositions) : -30 a +30 degres par pas de rotation (15 degres), la facade reste tournee vers la
 *  camera a 30 degres pres ; R le change. Rendu de l'orchestration seulement (la simulation recoit l'angle resolu).
 *  `?pose=droite` : aucun ecart (tests en jeu, comparaisons). */
const PLACEMENT_JITTER_STEPS = new URLSearchParams(location.search).get('pose') === 'droite' ? 0 : 2;
function placementJitter(): number {
  const k = Math.floor(Math.random() * (2 * PLACEMENT_JITTER_STEPS + 1)) - PLACEMENT_JITTER_STEPS;
  const full = Math.round((2 * Math.PI) / BUILDING_ROTATION_STEP);
  return (((k % full) + full) % full) * BUILDING_ROTATION_STEP;
}

/** Mode de pose de batiment actif, ou null. */
let buildingPlacementMode: BuildingPlacementMode | null = null;

/** Camp du joueur de la run : proprietaire des bâtiments possedes et de la
 *  Baliste. */

/** Derniere position (sol) connue du fantome de placement — memorisee a
 *  chaque appel de updateBuildingPlacementGhost pour pouvoir rafraichir
 *  IMMEDIATEMENT le fantome apres une rotation Ctrl+molette (qui n'a pas de
 *  coordonnees monde propres, contrairement a un mousemove), sans attendre
 *  que la souris rebouge. */
let lastBuildingGhostGroundX = 0;
let lastBuildingGhostGroundZ = 0;

/** Fantome 3D + apercu de cases (vert/rouge) du batiment en cours de
 *  placement — un seul groupe, vide tant qu'aucun placement n'est en cours.
 *  Ajoute a la scene une fois pour toutes, comme buildingVfxGroup. */
const buildingPlacementGroup = new THREE.Group();
buildingPlacementGroup.name = 'building-placement';
renderer.scene.add(buildingPlacementGroup);

/** Pose libre (2026-11-06, G48) : le centre du batiment est le point vise, sans
 *  aucun arrondi ; la regle unique est run/buildingPlacement.ts. */
function canPlaceBuildingAt(buildingId: string, x: number, z: number, rotationY: number): boolean {
  return checkBuildingPlacement(buildingId, x, z, rotationY, buildingPlacementWorld()) === null;
}

/** Choix d'un batiment dans le menu Construire : entre en mode de pose —
 *  AUCUN or depense ici (voir confirmBuildingPlacement). Refuse
 *  silencieusement si l'or ou les ressources manquent (garde-fou en plus du
 *  bouton deja desactive cote UI, voir buildingChoices). */
function requestPlaceBuilding(buildingId: string): void {
  // Murs V2 (menu Construire) : mode de trace propre, sans grille.
  if (buildingId.startsWith(WALL_CHOICE_PREFIX) || buildingId.startsWith(WALL_GATE_CHOICE_PREFIX)) {
    startWallPlacement(buildingId.slice(buildingId.indexOf(':') + 1), buildingId.startsWith(WALL_GATE_CHOICE_PREFIX));
    return;
  }
  // Niveau de ville requis (2026-11-21, G63) : regle de la simulation (World.canStartConstruction).
  if (!world.canStartConstruction('player', buildingId)) return;
  // Rang requis (2026-11-30, ESSAI : Ferme, Maison N2).
  if (rankGateHint(buildingId) !== null) return;
  // Cout EFFECTIF (voir getEffectiveBuildingCost, SOURCE UNIQUE partagee
  // avec l'affichage du menu Construire ET confirmBuildingPlacement).
  if (currentRun.gold < getEffectiveBuildingCost(buildingId)) return;
  if (!canAffordBuildingResources(buildingId)) return;
  const jitter = placementJitter();
  buildingPlacementMode = { buildingId, rotationY: jitter, jitter };
  buildingRotationHint.setText(placementHintText());
  buildingRotationHint.setVisible(true);
}

/** R ou Ctrl+molette pendant un placement de batiment : tourne le fantome et
 *  son empreinte par pas de 15° (2026-11-06, G48 ; 45° avant), cumulatif — jamais
 *  la rotation par pas de 90° de l'editeur de maps (bouton "Tourner"/R, systeme
 *  distinct). Rafraichit le fantome IMMEDIATEMENT via la derniere position sol
 *  connue, sans attendre un mousemove. */
function rotateBuildingPlacement(direction: number): void {
  if (!buildingPlacementMode) return;
  const step = BUILDING_ROTATION_STEP;
  const turns = Math.round(buildingPlacementMode.rotationY / step) + direction;
  const full = Math.round((Math.PI * 2) / step);
  buildingPlacementMode.rotationY = (((turns % full) + full) % full) * step;
  updateBuildingPlacementGhost(lastBuildingGhostGroundX, lastBuildingGhostGroundZ);
}

/** Annule une pose de batiment en cours (Echap/clic droit) — aucun or n'a
 *  jamais ete depense, rien a rembourser. Sans effet si aucune pose n'etait
 *  en cours. */
function cancelBuildingPlacement(): void {
  buildingPlacementMode = null;
  clearBuildingPreview();
  buildingRotationHint.setVisible(false);
}

/** Apercu de pose : modele du jeu en fantome (reconstruit seulement si le
 *  batiment, sa rotation ou son modele charge changent) et plaque verte / rouge
 *  de l'empreinte reelle. */
let placementGhost: { key: string; mesh: THREE.Group } | null = null;
let placementPlate: THREE.Mesh | null = null;
/** Cercle de PORTEE d'attaque du batiment pose (2026-11-30, demande d'Antoine : Tour, et tout batiment qui tire),
 *  au style commun des anneaux au sol (render/groundRing.ts : contour allie, drape sur le relief, repere
 *  prioritaire) ; null pour un batiment sans attaque. Geometrie refaite a chaque deplacement, materiau partage. */
let placementRangeRing: THREE.Mesh | null = null;

function disposePlacementRangeRing(): void {
  if (!placementRangeRing) return;
  buildingPlacementGroup.remove(placementRangeRing);
  placementRangeRing.geometry.dispose();
  placementRangeRing = null;
}

function clearBuildingPreview(): void {
  disposePlacementRangeRing();
  buildingPlacementGroup.clear();
  placementGhost = null;
  if (placementPlate) {
    placementPlate.geometry.dispose();
    (placementPlate.material as THREE.Material).dispose();
    placementPlate = null;
  }
}

/** Fantome et plaque sous le curseur, sans saut de case (2026-11-06, G48) :
 *  appele a chaque mousemove tant qu'un placement de batiment est en cours. */
function updateBuildingPlacementGhost(x: number, z: number): void {
  if (!buildingPlacementMode) return;
  lastBuildingGhostGroundX = x;
  lastBuildingGhostGroundZ = z;
  const mode = buildingPlacementMode;
  const def = getBuilding(mode.buildingId);
  // Batiment d'atelier sans modele achete (Baliste, 2026-12-01) : son fantome vient de son modele d'atelier.
  if (!def.buildingModel && !atelierModelOf(mode.buildingId)) return;
  const valid = canPlaceBuildingAt(mode.buildingId, x, z, mode.rotationY);
  const obstacle = gameplayBuildingObstacle(mode.buildingId, x, z, mode.rotationY);
  const key = `${mode.buildingId}:${mode.rotationY}:${!def.buildingModel || environmentAssets.buildingsByName[def.buildingModel] ? 1 : 0}`;
  if (placementGhost?.key !== key) {
    clearBuildingPreview();
    placementGhost = { key, mesh: buildGhost(obstacle, x, z, environmentAssets) };
    placementGhost.mesh.name = 'building-placement-ghost';
    // Baliste (2026-12-01, au menu Construire) : son engin sur la plate-forme du rang, translucide comme le fantome.
    if (mode.buildingId === 'ballista') {
      const ghostMesh = placementGhost.mesh;
      void attachBallistaEngine(ghostMesh).then((engine) => {
        if (engine) makeGhostTransparent(engine);
      });
    }
    buildingPlacementGroup.add(placementGhost.mesh);
  } else {
    placeObstacleMesh(placementGhost.mesh, obstacle);
  }
  if (placementPlate) {
    buildingPlacementGroup.remove(placementPlate);
    placementPlate.geometry.dispose();
    (placementPlate.material as THREE.Material).dispose();
  }
  // Zone de pose (2026-11-30) : l'emprise et, pour la Maison, la parcelle de son champ derriere elle.
  const area = buildingPlacementArea(mode.buildingId);
  placementPlate = buildFootprintPreview(x + area.offsetZ * Math.sin(mode.rotationY), z + area.offsetZ * Math.cos(mode.rotationY), area.width, area.depth, mode.rotationY, valid);
  placementPlate.name = 'building-placement-plate';
  // Repere prioritaire : vert / rouge rendus apres brouillard et nappes (render/fogOfWar.ts).
  markGameplayOverlay(placementPlate);
  buildingPlacementGroup.add(placementPlate);
  // Portee d'attaque (Tour : 25 cases) : cercle centre sur le batiment, drape sur le relief.
  disposePlacementRangeRing();
  // Tour : portee effective au rang du type (au plus sa vision moins une case, 2026-12-05).
  const range = BUILDINGS[mode.buildingId]?.attack ? effectiveBuildingAttackRange(mode.buildingId, typeRankLevel(currentRun.upgrades, mode.buildingId)) : buildingAttackRangeTiles(mode.buildingId);
  if (range !== null) {
    const shape = circleShape(range);
    placementRangeRing = createRingMesh(drapedRingGeometry(shape, 'selected', x, z), ringMaterial('ally', 'selected'), 'selected');
    placementRangeRing.name = 'building-placement-range';
    placementRangeRing.position.set(x, surfaceY(x, z) + RING_LIFT, z);
    buildingPlacementGroup.add(placementRangeRing);
  }
}

/** Indication de placement d'un batiment pose a l'unite. */
function placementHintText(): string {
  return 'R — tourner (15°) · Maj — poser plusieurs · Échap — annuler';
}

/** Clic de confirmation pendant une pose de batiment : deduit l'or et les
 *  ressources SEULEMENT si la case visee est valide (sinon, no-op silencieux,
 *  le mode reste arme pour un nouvel essai). Renvoie `true` si un chantier a
 *  REELLEMENT ete pose, `false` sinon (case invalide, or insuffisant...). */
function confirmBuildingPlacement(event: MouseEvent): boolean {
  if (!buildingPlacementMode) return false;
  setRaycasterFromEvent(event);
  if (!intersectTerrain(raycaster.ray, groundHit)) return false;
  const def = getBuilding(buildingPlacementMode.buildingId);
  // Position exacte du curseur, jamais arrondie a la grille (2026-11-06, G48).
  const x = groundHit.x;
  const z = groundHit.z;
  const rotationY = buildingPlacementMode.rotationY;
  if (!canPlaceBuildingAt(def.id, x, z, rotationY)) return false;
  // Niveau de ville requis : verifie avant tout paiement (le chantier serait refuse par la simulation).
  if (!world.canStartConstruction('player', def.id)) {
    cancelBuildingPlacement();
    waveIndicator.flash(`${def.displayName} : débloqué au niveau ${def.requiredTownLevel} de la ville`);
    return false;
  }

  // Cout EFFECTIF — voir requestPlaceBuilding, meme source unique
  // (getEffectiveBuildingCost) : le prix retire ICI doit toujours
  // correspondre exactement a celui affiche/verifie dans le menu Construire.
  const cost = getEffectiveBuildingCost(buildingPlacementMode.buildingId);
  if (currentRun.gold < cost || !canAffordBuildingResources(buildingPlacementMode.buildingId)) {
    cancelBuildingPlacement();
    return false;
  }
  currentRun.gold = Math.max(0, roundGold(currentRun.gold - cost));
  payBuildingResources(buildingPlacementMode.buildingId);
  // Variante visuelle alternee (Maison A, B, A... ; 2026-11-03) : d'apres le
  // nombre d'exemplaires deja POSES pendant la run, jamais d'apres ceux
  // encore debout (une destruction ne change aucune autre Maison).
  const placed = currentRun.placedBuildingCounts[def.id] ?? 0;
  currentRun.placedBuildingCounts[def.id] = placed + 1;
  const modelVariant = def.modelVariants ? placed % def.modelVariants.length : undefined;
  // CHANTIER (direction Hero RTS) : le Heros le construit.
  currentRun.buildings.push({
    buildingId: def.id,
    x,
    z,
    hp: Math.max(1, Math.round(def.maxHp * CONSTRUCTION_START_HP_FRACTION)),
    rotationY,
    ...(modelVariant !== undefined ? { modelVariant } : {}),
    constructionProgress: 0,
  });
  if (cost > 0) spawnCoinPopup(economyHud.goldElement, -cost);
  // Maj maintenue au clic (2026-11-05, G46, pose repetee facon RTS) : le
  // mode de pose reste actif avec le meme batiment, chaque pose validee et
  // payee separement ; sans Maj, sortie du mode comme avant.
  const keep = event.shiftKey;
  if (!keep) cancelBuildingPlacement();
  // Chantier cree tout de suite (attaquable) ; les constructeurs selectionnes
  // (Heros ou Villageois, G46) partent le construire. Aucun ordre implicite
  // (G47) : sans constructeur, le chantier attend un clic droit.
  const site = spawnOwnedBuildingRealtime(currentRun.buildings.length - 1);
  const builders = builderIds();
  if (builders.length > 0) world.issueCommand({ kind: 'build', entityIds: builders, targetEntityId: site.id });
  if (keep) {
    if (currentRun.gold < getEffectiveBuildingCost(def.id) || !canAffordBuildingResources(def.id) || !world.canStartConstruction('player', def.id)) {
      cancelBuildingPlacement();
      waveIndicator.flash(`Ressources insuffisantes pour un autre bâtiment : ${def.displayName}`);
    } else {
      // Nouvel ecart au hasard pour la pose suivante (2026-12-05), tours de R gardes.
      const mode = buildingPlacementMode;
      if (mode) {
        const jitter = placementJitter();
        const full = 2 * Math.PI;
        mode.rotationY = (((mode.rotationY - mode.jitter + jitter) % full) + full) % full;
        mode.jitter = jitter;
      }
      updateBuildingPlacementGhost(lastBuildingGhostGroundX, lastBuildingGhostGroundZ);
    }
  }
  return true;
}

// --- Murs V2 : Palissade (2026-11-02) ---------------------------------------
//
// Pose RTS classique, sans grille (core/wallLine.ts, data/walls.ts) : choisir
// « Palissade » dans le menu Construire, clic gauche = point A (aimante a un
// mur proche), apercu de la ligne A -> curseur (segments, vert / rouge,
// longueur, cout), second clic = point B. Chaque segment est un chantier
// (World.spawnWallLine) que le Heros bâtit de A vers B. « Porte de
// palissade » : clic sur un segment, il est remplace par une porte (chantier).
// Cout preleve sur le STOCK depose uniquement, jamais sur le sac.

/** Choix du menu Construire : `wall:<famille>` (trace), `wallgate:<famille>` (porte). */
const WALL_CHOICE_PREFIX = 'wall:';
const WALL_GATE_CHOICE_PREFIX = 'wallgate:';
/** Duree de l'animation des battants (rendu seul). */
const DOOR_ANIMATION_SECONDS = 0.35;

interface WallPlacementMode {
  wallType: string;
  /** Vrai : pose d'une porte sur un segment existant. */
  gate: boolean;
  /** Point A une fois pose (trace), null avant. */
  start: WallPoint | null;
  /** Cle du dernier apercu construit (pas de reconstruction inutile). */
  ghostKey: string;
}

let wallPlacement: WallPlacementMode | null = null;
const wallPlacementGroup = new THREE.Group();
renderer.scene.add(wallPlacementGroup);
let lastWallGhostX = 0;
let lastWallGhostZ = 0;

/** Vues des pieces de mur en jeu (segments, portes) : groupe 3D, vue de
 *  batiment (flash, chantier, fumee, effondrement) et ouverture affichee. */
const wallViews = new Map<number, { group: THREE.Group; view: BuildingView; openness: number; spikes: boolean }>();

/** Pieux defensifs d'une piece de mur (2026-11-24, G72) : presents quand la regle est active (World.wallSpikes)
 *  et que la piece est vivante et batie, du cote exterieur du camp (meme calcul que la simulation) ; retires
 *  sinon. Porte : pieux fixes aux vantaux, ils tournent avec eux. Rendu seulement. */
function syncWallSpikeView(entity: Entity): void {
  const v = wallViews.get(entity.id);
  if (!v || !entity.wall) return;
  const rule = world.wallSpikes;
  const want = rule !== null && entity.alive && !entity.construction;
  if (want === v.spikes) return;
  v.spikes = want;
  if (!want) {
    removePalisadeSpikes(v.group);
    return;
  }
  const side = wallOutwardSide(entity.wall, rule!.interior);
  if (entity.wall.door) addPalisadeGateSpikes(v.group, entity.wall, side);
  else v.group.add(buildPalisadeSegmentSpikes(entity.wall, side, ESSAI_G84 ? essaiPortesAuxBouts(entity.wall) : undefined));
}
/** ESSAI (pieux allonges, render/palisade.ts) : bouts du segment qui touchent une porte vivante (passage degage). */
function essaiPortesAuxBouts(s: { ax: number; az: number; bx: number; bz: number }): { a: boolean; b: boolean } {
  const touche = (x: number, z: number): boolean => world.entities.some((e) => e.alive && !!e.wall && !!e.wall.door && (Math.hypot(e.wall.ax - x, e.wall.az - z) < 0.05 || Math.hypot(e.wall.bx - x, e.wall.bz - z) < 0.05));
  return { a: touche(s.ax, s.az), b: touche(s.bx, s.bz) };
}
/** Segment masque par l'apercu d'une porte (setGatePreviewHidden), null sinon. */
let gatePreviewHiddenId: number | null = null;

/** Cote exterieur du camp d'une piece de mur (remparts d'atelier, render/wallModels.ts : face exterieure du modele) :
 *  meme point interieur que les pieux defensifs (syncWallSpikesRule) ; +1 sans camp. */
function wallOutward(s: { ax: number; az: number; bx: number; bz: number }): 1 | -1 {
  const interior = (usesHeroRtsRules(currentMap) ? currentMap.ballista : undefined) ?? currentRun.ballistaPosition;
  return interior ? wallOutwardSide(s, interior) : 1;
}

function addWallPieceView(entity: Entity): void {
  const w = entity.wall!;
  // Piece vivante : ses raccords en onglet suivent ses voisines (render/wallModels.ts).
  const group = buildWallPieceView(w, w.door !== null, { outward: wallOutward(w), live: true });
  renderer.scene.add(group);
  const view = new BuildingView(group, buildingVfxGroup);
  view.setConstruction(entity.construction ? entity.construction.progress : null);
  const openness = w.door?.open ? 1 : 0;
  view.setDoorOpenness(openness);
  wallViews.set(entity.id, { group, view, openness, spikes: false });
  buildingViewsByEntityId.set(entity.id, view);
}

function removeWallPieceView(entityId: number): void {
  const v = wallViews.get(entityId);
  if (!v) return;
  renderer.scene.remove(v.group);
  v.view.dispose();
  disposeWallPieceView(v.group);
  wallViews.delete(entityId);
  buildingViewsByEntityId.delete(entityId);
}

function clearWallViews(): void {
  for (const id of [...wallViews.keys()]) removeWallPieceView(id);
  gatePreviewHiddenId = null;
}

/** Enceinte du camp de depart d'avant le 2026-12-05 (`?palissadeDepart=1`) : le camp est sans palissade depuis (decision
 *  d'Antoine, config/startingBase.ts STARTING_BASE_WALLS_BUILT) ; ce parametre repose son trace en vrais murs, pour
 *  comparer et pour les tests en jeu des murs du camp (pieux defensifs, portes). */
const PALISSADE_DEPART = new URLSearchParams(location.search).get('palissadeDepart') === '1';

/** Murs de la carte courante (MapDef.walls) : bâtis, portes fermees. */
function spawnMapWalls(): void {
  const starting = PALISSADE_DEPART && !STARTING_BASE_WALLS_BUILT ? startingBaseLayoutOf(currentMap)?.walls ?? [] : [];
  for (const line of [...(currentMap.walls ?? []), ...starting]) {
    if (!WALL_TYPES[line.type]) continue;
    for (const e of world.spawnWallLine(line.team ?? 'player', line.type, line, { gates: line.gates, openGates: line.openGates })) addWallPieceView(e);
  }
}

/** Longueur d'une piece de mur (cout de reparation), undefined sinon. */
function wallPieceLength(e: Entity): number | undefined {
  return e.wall ? wallLength(e.wall) : undefined;
}

/** Choix « Palissade » et « Porte de palissade » du menu Construire. */
function wallChoices(): BuildChoice[] {
  return Object.values(WALL_TYPES).flatMap((type) => {
    const perTile = type.costPerTile.wood ?? 0;
    const minimum = wallLineCost(type, type.minLength);
    const gate = wallGateCost(type);
    const lineOk = currentRun.resources.wood >= minimum.wood && currentRun.resources.stone >= minimum.stone;
    const gateOk = currentRun.resources.wood >= gate.wood && currentRun.resources.stone >= gate.stone;
    const hasWall = world.entities.some((e) => e.alive && e.team === 'player' && e.wall && !e.wall.door && e.wall.wallType === type.id);
    // Niveau de ville requis (2026-11-21, G63) : celui du segment pour la ligne, celui de la porte pour la porte.
    const lineGate = townLevelGate(type.segmentBuildingId);
    const doorGate = townLevelGate(type.gateBuildingId);
    const lineHint = lineGate.lockedHint ?? (lineOk ? undefined : 'Bois déposé insuffisant');
    const doorHint = doorGate.lockedHint ?? (!hasWall ? `Construisez d’abord une ${type.displayName.toLowerCase()}` : gateOk ? undefined : 'Bois déposé insuffisant');
    return [
      { id: WALL_CHOICE_PREFIX + type.id, name: type.displayName, cost: `${String(perTile).replace('.', ',')} bois / case`, enabled: lineGate.lockedHint === null && lineOk, unlockLevel: lineGate.unlockLevel, locked: lineGate.lockedHint !== null, ...(lineHint ? { hint: lineHint } : {}), description: 'Tracé libre : clic au départ, clic à l’arrivée' },
      { id: WALL_GATE_CHOICE_PREFIX + type.id, name: `Porte de ${type.displayName.toLowerCase()}`, cost: `${gate.wood} bois`, enabled: doorGate.lockedHint === null && gateOk && hasWall, unlockLevel: doorGate.unlockLevel, locked: doorGate.lockedHint !== null, ...(doorHint ? { hint: doorHint } : {}), description: 'Remplace un segment d’une palissade' },
    ];
  });
}

function startWallPlacement(wallType: string, gate: boolean): void {
  if (!WALL_TYPES[wallType] || !inBattlePhase()) return;
  if (buildingPlacementMode) cancelBuildingPlacement();
  setGatePreviewHidden(null);
  wallPlacement = { wallType, gate, start: null, ghostKey: '' };
  buildingRotationHint.setVisible(true);
  updateWallPlacementGhost(lastWallGhostX, lastWallGhostZ);
}

function cancelWallPlacement(): void {
  setGatePreviewHidden(null);
  if (!wallPlacement) return;
  wallPlacement = null;
  clearWallGhost();
  buildingRotationHint.setVisible(false);
}

/** Apercu d'une porte (2026-11-21, demande d'Antoine) : la vue du segment qu'elle remplacerait est masquee,
 *  pour montrer la future ouverture ; elle reapparait des que l'apercu vise un autre segment, plus aucun, ou
 *  que le mode est quitte. Rendu seulement : simulation, collisions et passage dans le mur inchanges. */
function setGatePreviewHidden(id: number | null): void {
  if (gatePreviewHiddenId === id) return;
  if (gatePreviewHiddenId !== null) {
    const shown = wallViews.get(gatePreviewHiddenId);
    if (shown) shown.group.visible = true;
  }
  gatePreviewHiddenId = id;
  const hidden = id !== null ? wallViews.get(id) : undefined;
  if (hidden) hidden.group.visible = false;
}

/** Echap / clic droit : annule le trace en cours (point A), sinon quitte le mode. */
function cancelWallTraceOrMode(): void {
  if (wallPlacement?.start) {
    wallPlacement.start = null;
    wallPlacement.ghostKey = '';
    updateWallPlacementGhost(lastWallGhostX, lastWallGhostZ);
    return;
  }
  cancelWallPlacement();
}

function clearWallGhost(): void {
  for (const child of [...wallPlacementGroup.children]) {
    wallPlacementGroup.remove(child);
    disposeWallPieceView(child);
  }
}

/** Ce que la pose d'un mur lit du jeu : cases de la carte, eau, falaises,
 *  arbres debout, structures bloquantes et gros gisements, batiments et
 *  chantiers (Baliste comprise), murs existants, corps des unites. Memes
 *  regles que l'editeur (core/wallLine.ts, checkWallLine). */
function runtimeWallContext(): WallPlacementContext {
  // Sources debout (arbres, gros gisements) : la ligne ne les traverse pas.
  const sources = [...world.resourceCells].map((k) => {
    const [x, z] = k.split(',').map(Number) as [number, number];
    return { minX: x, maxX: x + 1, minZ: z, maxZ: z + 1 };
  });
  const blocking = currentMap.obstacles.filter(isBlockingMapObstacle).map(obstacleBounds);
  return {
    isCell: (x, z) => isMapTile(x, z),
    isWater: (x, z) => isWaterTile(x, z),
    crossesCliff: (s) => crossesTerrainCliff(s.ax, s.az, s.bx, s.bz, world.obstacles),
    obstacles: [...sources, ...blocking],
    buildings: world.entities.filter((e) => e.alive && e.isBuilding && !e.wall && e.footprintObstacle).map((e) => obstacleBounds(e.footprintObstacle!)),
    walls: world.entities.filter((e) => e.alive && e.wall).map((e) => e.wall!),
    bodies: world.entities.filter((e) => e.alive && !e.isBuilding).map((e) => ({ x: e.x, z: e.z, r: e.stats.radius })),
  };
}

/** Ligne proposee de A au curseur (meme calcul pour l'apercu et la pose). */
function planRuntimeWall(x: number, z: number): WallLinePlan | null {
  const mode = wallPlacement;
  if (!mode?.start) return null;
  return planWallLine(mode.start, { x, z }, getWallType(mode.wallType), runtimeWallContext());
}

/** Segment de mur du joueur vise pour une porte (a moins de 0,6 case de sa
 *  ligne, pas deja une porte), ou null. */
function wallSegmentForGate(x: number, z: number): Entity | null {
  const candidates = world.entities.filter((e) => e.alive && e.team === 'player' && e.wall && !e.wall.door && e.wall.wallType === wallPlacement?.wallType);
  const i = wallSegmentAt(x, z, candidates.map((e) => e.wall!), 0.6);
  return i >= 0 ? candidates[i]! : null;
}

function canAffordWood(cost: { wood: number; stone: number }): boolean {
  return currentRun.resources.wood >= cost.wood && currentRun.resources.stone >= cost.stone;
}

/** Apercu : avant le point A, un poteau sous le curseur ; ensuite toute la
 *  ligne (segments internes reels) en vert ou rouge, et l'indication
 *  (longueur, cout, raison d'un refus). Porte : le segment vise. */
function updateWallPlacementGhost(x: number, z: number): void {
  const mode = wallPlacement;
  if (!mode) return;
  lastWallGhostX = x;
  lastWallGhostZ = z;
  const type = getWallType(mode.wallType);
  if (mode.gate) {
    const target = wallSegmentForGate(x, z);
    const cost = wallGateCost(type);
    const affordable = canAffordWood(cost);
    setGatePreviewHidden(target?.id ?? null);
    const key = `gate|${target?.id ?? -1}|${affordable}`;
    if (key !== mode.ghostKey) {
      mode.ghostKey = key;
      clearWallGhost();
      if (target) {
        const ghost = buildWallPieceView(target.wall!, true, { outward: wallOutward(target.wall!) });
        tintWallGhost(ghost, affordable);
        wallPlacementGroup.add(ghost);
      }
    }
    buildingRotationHint.setText(target ? `Porte de ${type.displayName.toLowerCase()} — ${cost.wood} bois${affordable ? '' : ' · bois déposé insuffisant'} · clic — construire · clic droit / Échap — quitter` : `Porte : survolez un segment de ${type.displayName.toLowerCase()} · clic droit / Échap — quitter`);
    return;
  }
  if (!mode.start) {
    // Avant le point A : poteau sous le curseur (aimante a un mur proche).
    const a = planWallLine({ x, z }, { x, z }, type, runtimeWallContext()).line;
    const valid = isMapTile(a.ax, a.az) && !isWaterTile(a.ax, a.az);
    const key = `start|${a.ax.toFixed(2)}|${a.az.toFixed(2)}|${valid}`;
    if (key !== mode.ghostKey) {
      mode.ghostKey = key;
      clearWallGhost();
      const ghost = buildWallPieceView({ ax: a.ax - 0.01, az: a.az, bx: a.ax + 0.01, bz: a.az }, false, { outward: wallOutward({ ax: a.ax - 0.01, az: a.az, bx: a.ax + 0.01, bz: a.az }) });
      tintWallGhost(ghost, valid);
      wallPlacementGroup.add(ghost);
    }
    buildingRotationHint.setText(`${type.displayName} : clic — point de départ · clic droit / Échap — quitter`);
    return;
  }
  const plan = planRuntimeWall(x, z)!;
  const cost = wallLineCost(type, plan.length);
  const affordable = canAffordWood(cost);
  const valid = plan.issue === null && affordable;
  const l = plan.line;
  const key = `line|${l.ax.toFixed(2)},${l.az.toFixed(2)},${l.bx.toFixed(2)},${l.bz.toFixed(2)}|${valid}`;
  if (key !== mode.ghostKey) {
    mode.ghostKey = key;
    clearWallGhost();
    if (plan.length > 0.05) {
      for (const s of segmentWallLine(l, type.segmentLength)) {
        // Meme rendu que la piece batie : face exterieure, raccords en onglet avec les murs deja poses.
        const ghost = buildWallPieceView(s, false, { outward: wallOutward(s), joints: true });
        tintWallGhost(ghost, valid);
        wallPlacementGroup.add(ghost);
      }
    }
  }
  const length = plan.length.toFixed(1).replace('.', ',');
  const issue = plan.issue ? ` · ${WALL_ISSUE_LABELS[plan.issue]}` : !affordable ? ' · bois déposé insuffisant' : '';
  const join = plan.snappedB ? ' · jonction' : '';
  buildingRotationHint.setText(`${type.displayName} : ${length} cases — ${cost.wood} bois${join}${issue} · clic — construire · clic droit / Échap — annuler le tracé`);
}

/** Clic gauche du mode Mur : point A, puis point B (pose si la ligne est
 *  valide et payable : stock seulement), ou porte sur le segment vise. */
function confirmWallPlacement(event: MouseEvent): void {
  const mode = wallPlacement;
  if (!mode) return;
  setRaycasterFromEvent(event);
  if (!intersectTerrain(raycaster.ray, groundHit)) return;
  const x = groundHit.x;
  const z = groundHit.z;
  const type = getWallType(mode.wallType);
  // Constructeurs selectionnes (G46, G47 : jamais d'ordre implicite au Heros).
  const builders = builderIds();
  if (mode.gate) {
    const target = wallSegmentForGate(x, z);
    const cost = wallGateCost(type);
    if (!target || !canAffordWood(cost)) return;
    const gate = world.replaceWallSegmentWithGate(target.id);
    if (!gate) return;
    payWallCost(cost);
    setGatePreviewHidden(null);
    removeWallPieceView(target.id);
    addWallPieceView(gate);
    if (builders.length > 0) world.issueCommand({ kind: 'build', entityIds: builders, targetEntityId: gate.id });
    cancelWallPlacement();
    return;
  }
  if (!mode.start) {
    const a = planWallLine({ x, z }, { x, z }, type, runtimeWallContext()).line;
    if (!isMapTile(a.ax, a.az) || isWaterTile(a.ax, a.az)) return;
    mode.start = { x: a.ax, z: a.az };
    mode.ghostKey = '';
    updateWallPlacementGhost(x, z);
    return;
  }
  const plan = planRuntimeWall(x, z)!;
  const cost = wallLineCost(type, plan.length);
  // Niveau de ville requis (2026-11-21, G63) : verifie avant de payer (World.spawnWallLine le refuserait).
  if (plan.issue !== null || !canAffordWood(cost) || !world.canStartConstruction('player', type.segmentBuildingId)) return;
  payWallCost(cost);
  const pieces = world.spawnWallLine('player', type.id, plan.line, { construction: true });
  for (const e of pieces) addWallPieceView(e);
  // Les constructeurs bâtissent la ligne de A vers B (World : segment suivant d'abord).
  if (builders.length > 0 && pieces[0]) world.issueCommand({ kind: 'build', entityIds: builders, targetEntityId: pieces[0].id });
  // Le mode reste actif pour une nouvelle ligne.
  mode.start = null;
  mode.ghostKey = '';
  updateWallPlacementGhost(x, z);
}

/** Preleve un cout de mur sur le stock depose (jamais sur le sac). */
function payWallCost(cost: { wood: number; stone: number }): void {
  currentRun.resources.wood = Math.max(0, currentRun.resources.wood - cost.wood);
  currentRun.resources.stone = Math.max(0, currentRun.resources.stone - cost.stone);
}

/** Deplacement d'unites sur la grille de l'editeur, pret a etre affiche
 *  (apercu) ou applique (clic, relachement d'un glisser) : les deux passent
 *  toujours par le meme calcul (core/gridGroupMove.ts), l'apercu montre donc
 *  exactement ce que le clic fera. */
interface UnitMoveProposal {
  members: GridMoveMember[];
  plan: GridGroupMovePlan;
  items: UnitMovePreviewItem[];
}

/** Dernier evenement souris, pour recalculer l'apercu quand l'etat change
 *  sans que la souris bouge (selection, deplacement, annuler, zoom). */
let movePreviewPointer: MouseEvent | null = null;
/** L'apercu est recalcule une fois par image, juste APRES le rendu (voir la
 *  boucle) : les modeles reconstruits (refreshEditorObjects) doivent avoir
 *  ete rendus avant tout lancer de rayon. Avant le premier rendu, les os
 *  d'un modele anime ont des matrices nulles ; un rayon lance a ce moment
 *  calcule et garde en cache une sphere englobante de rayon nul, et l'unite
 *  ne serait plus jamais cliquable. */
let movePreviewDirty = false;

/** Apercu de deplacement sous le curseur (editeur) : le meme calcul que le
 *  clic qui suivrait. Masque si un clic n'y deplacerait rien, si le plan ne
 *  change aucune position, pendant un geste camera ou au-dessus de
 *  l'interface. */
function updateMovePreview(event: MouseEvent): void {
  let proposal: UnitMoveProposal | null = null;
  if (event.target === canvas && cameraDrag === null && inEditorMode) proposal = editorHoverMoveProposal(event);
  if (!proposal || isNoopGridMove(proposal.members, proposal.plan)) unitMovePreview.hide();
  else unitMovePreview.show(proposal.items);
}

/** Demande un recalcul de l'apercu apres le prochain rendu. */
function refreshMovePreview(): void {
  movePreviewDirty = true;
}

window.addEventListener('mousemove', (event) => {
  movePreviewPointer = event;
  movePreviewDirty = true;
  // Survol (2026-11-23) : seulement au-dessus du canvas, jamais sous un panneau du HUD.
  hoverPointer = event.target === canvas ? event : null;
  hoverMoved = true;
});

/** Projette une position monde (sol) vers des coordonnees ecran (pixels),
 *  pour tester quelles unites tombent dans le rectangle de selection glisse
 *  a la souris (voir selectUnitsInRect). Vise un point legerement au-dessus
 *  du sol (le corps de l'unite, pas ses pieds) pour rester intuitif : encadrer
 *  la silhouette a l'ecran doit suffire, pas viser precisement sa base. */
function worldToScreen(x: number, z: number): { x: number; y: number } {
  const v = new THREE.Vector3(x, 0.5 + surfaceY(x, z), z);
  v.project(renderer.camera);
  const rect = canvas.getBoundingClientRect();
  return {
    x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
    y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
  };
}

// --- Boucle et systemes de combat --------------------------------------

let lastRealTime = performance.now();

const loop = new Loop(
  (dt) => {
    // Visibilite du camp du joueur pour la simulation (autonomie des
    // Villageois, 2026-11-05) : le brouillard de guerre du jeu, resolu ici ;
    // sans brouillard (test de l'editeur), tout est visible.
    world.visibility = fogActive() ? (x, z) => fogOfWar!.isVisible(x, z) : null;
    world.step(dt);
    handleCargoEvents();
    flashUnreachableOrders();
    logPathDiagnostics();
    stepSurvivalWaves();
    // Ordres acceptes pendant CE pas : commandResults est remplace a chaque
    // pas (plusieurs pas peuvent s'enchainer par image), il est donc lu ici
    // et jamais depuis le rendu. Un ordre refuse n'affiche rien.
    for (const result of world.commandResults) {
      if (result.command.kind === 'attack' && result.rejection === null) attackOrderFeedback.spawn(result.command.targetEntityId);
      // Ordres MANUELS acceptes (2026-11-08, decision d'Antoine) : bref pulse
      // de l'anneau jaune de la cible — source (arbre, rocher, gisement),
      // batiment a reparer. Seules les commandes du joueur passent ici : une
      // source choisie seule par un Villageois, un report automatique ou une
      // reaffectation interne n'emettent aucun CommandResult, donc aucun pulse.
      if (result.command.kind === 'harvest' && result.rejection === null) {
        const source = world.resourceNodes.get(result.command.nodeId);
        if (source) harvestOrderRing.pulse({ x: source.x, z: source.z, shape: circleShape(resourceRingRadius(source)) });
      }
      if (result.command.kind === 'repair' && result.rejection === null) {
        const ring = buildingOrderTarget(world.getById(result.command.targetEntityId));
        if (ring) buildingOrderRing.pulse(ring);
      }
      // Depot commande : aucun anneau (2026-11-23, decision d'Antoine) ; l'annonce du depot reste.
      // Sort accepte : bref flash jaune de l'anneau sous la cible.
      if (result.command.kind === 'cast' && result.rejection === null) spellTargetFeedback.spawn(result.command.targetEntityId);
      if (result.command.kind === 'cast' && result.rejection !== null) {
        const spellName = getSpell(result.command.spellId).name;
        // Recharge du lanceur (premier Heros de la commande : le Heros actif, 2026-11-21).
        const left = Math.ceil(world.getById(result.command.entityIds[0] ?? -1)?.hero?.spellCooldowns[result.command.spellId] ?? 0);
        waveIndicator.flash(result.rejection === 'no-mana' ? `Mana insuffisant pour ${spellName}` : result.rejection === 'channeling' ? 'Tourbillon en cours' : result.rejection === 'cooldown' ? `${spellName} : recharge (${left} s)` : 'Cible invalide : le Héros ou une unité alliée');
      } else if (result.rejection === 'channeling') waveIndicator.flash('Tourbillon en cours : seulement se déplacer');
      if (result.command.kind !== 'move' || result.rejection !== null || !result.destinations) continue;
      const owner = result.acceptedEntityIds.map((id) => world.getById(id)).find((e) => e !== undefined);
      if (!owner) continue;
      // Visible dans le brouillard (2026-11-20) : repere prioritaire ; terrain inexplore jamais trahi.
      moveOrderFeedback.spawn(result.command.x, result.command.z, result.destinations, owner.team, fogActive() ? (x, z) => fogOfWar!.isExplored(x, z) : null);
    }
    // Tir automatique des Balistes — DANS le pas de simulation FIXE, jamais dans le rendu (variable) : le rythme reel
    // des tirs reste cadence a SIM_STEP pres, jamais au framerate.
    attemptBallistaAutoFire(dt);

    // Fleches des batiments defensifs (Tour) : flash sur l'ennemi touche a
    // l'impact, comme un coup d'Archer ; « raté » au point d'arrivee sinon
    // (tir non guide, 2026-12-04).
    for (const event of world.buildingAttackEvents) {
      // Archers de la Tour : l'archer dont c'est le tour lache la corde a ce pas.
      if (event.kind === 'fired') {
        const shot = world.buildingProjectiles.find((p) => p.id === event.projectileId);
        towerArchers.onFired(event.attackerId, event.projectileId, shot?.aimX !== undefined && shot.aimZ !== undefined ? { x: shot.aimX, z: shot.aimZ } : null);
        continue;
      }
      if (event.hit) playHitFlash(event.targetId);
      else combatOverlay.spawnMissText(event.x, event.z);
    }
    // Alertes de la minimap (2026-11-23) : unite ou batiment du joueur qui a reellement encaisse des degats a ce
    // pas ; seule sa position (connue) est signalee, jamais l'attaquant. Regroupement : ui/minimap.ts.
    for (const ev of world.damageEvents) {
      const target = world.getById(ev.entityId);
      if (target && target.team === 'player' && target.unitId && !target.destructible) minimap.alert(target.x, target.z);
    }

    const procTextsThisStep = new Map<number, number>();
    for (const event of world.combatEvents) {
      // Lookup O(1) (World.getById, 2026-08-13) plutot qu'une recherche
      // lineaire dans world.entities — cout croissant avec le nombre
      // d'evenements de combat par tick sur les grosses vagues.
      const attacker = world.getById(event.attackerId);
      const target = world.getById(event.targetId);
      if (!attacker || !target) continue;
      // Attaque a elan (UnitStats.attackWindup) : le geste part au debut de
      // l'elan, le coup (rate, flash) a sa fin ; un elan annule ne montre rien
      // de plus (l'animation est coupee par UnitViews si c'est un ordre).
      if (event.result === 'cancelled') continue;
      if (event.result === 'windup') {
        unitViews.playAttack(attacker.id, attacker.x, attacker.z);
        continue;
      }
      // Effet d'arme (2026-11-05, G47) : retour de degats commun (flash, texte
      // par ecole), jamais un geste d'attaque de plus. Decale d'un cran par
      // declenchement du meme pas sur la meme cible, pour rester lisible.
      if (event.result === 'proc') {
        const stacked = procTextsThisStep.get(target.id) ?? 0;
        procTextsThisStep.set(target.id, stacked + 1);
        combatOverlay.spawnSchoolText(target.x + stacked * 0.3, target.z, Math.round((event.damage / HP_PER_PIP) * 100) / 100, event.damageSchool);
        playHitFlash(target.id);
        continue;
      }

      // Le geste d'attaque se joue qu'il touche, rate ou finisse dans un
      // obstacle. Un arc ne se brandit pas comme une epee : l'archer tire une
      // fleche (visant le point d'impact si le tir est bloque), le fantassin frappe.
      const aimX = event.result === 'blocked' ? event.impactX : target.x;
      const aimZ = event.result === 'blocked' ? event.impactZ : target.z;

      // playAttack declenche le clip d'attaque du modele riggé s'il en a un
      // (voir UnitViews.playAttack — sans effet pour une unite sans
      // squelette anime) — appele INCONDITIONNELLEMENT desormais (2026-08-11,
      // Archer riggé) : avant, seule la branche "non-archer" l'appelait,
      // puisque l'archer en boites n'avait pas de bras anime a declencher.
      // Le tir de fleche visuel (projectile separe) reste EN PLUS, pas a la
      // place — les deux effets sont independants.
      if (!('windup' in event)) unitViews.playAttack(attacker.id, attacker.x, attacker.z);
      if (getUnit(attacker.unitId).visual.kit === 'archer') {
        // Retarde le depart VISUEL de la fleche pour le caler sur le clip
        // d'attaque riggé (voir pendingArrowSpawns) — les degats sont deja
        // resolus a cet instant (combatSystem, plus haut dans world.step),
        // ce delai ne change rien au resultat du combat.
        pendingArrowSpawns.push({
          elapsed: 0,
          delay: ARCHER_ATTACK_RELEASE_FRACTION * getUnit('archer').stats.attackCooldown,
          attackerId: attacker.id,
          x: attacker.x,
          z: attacker.z,
          // null sur un tir BLOQUE : `aimX/aimZ` est deja le point d'impact
          // fixe sur l'obstacle dans ce cas, jamais une entite a suivre.
          targetId: event.result === 'blocked' ? null : target.id,
          targetX: aimX,
          targetZ: aimZ,
          team: attacker.team,
        });
      }

      // Ni un miss ni une esquive ne changent de PV : sans ce texte, rien
      // d'autre ne le signalerait. Libelles distincts (2026-08-10) : "raté"
      // est un echec DE L'ATTAQUANT, "esquivé" une reaction DE LA CIBLE
      // (talent "Réflexes de vétéran").
      if (event.result === 'miss') combatOverlay.spawnMissText(target.x, target.z);
      if (event.result === 'dodge') combatOverlay.spawnDodgeText(target.x, target.z);
      // "Game feel" (2026-08-09) : flash sur la cible qui vient d'encaisser
      // un coup, sans quoi un hit ne se voit qu'a la baisse (lente, par pips
      // de HP_PER_PIP) de la barre de PV. Batiments gameplay (2026-08-16) :
      // routes vers BuildingView plutot que UnitViews (qui ne les connait
      // pas — pas d'effet, pas d'erreur, simple id absent de sa propre Map).
      if (event.result === 'hit') playHitFlash(target.id);
    }

    // Capacites (Charge du Cavalier leger...) — voir sim/systems/abilities.ts.
    // Le "petit effet d'impact" demande par Antoine reutilise directement le
    // flash existant (playHit) : aucun nouveau systeme VFX necessaire, la
    // ruee elle-meme (deplacement direct, deja tres rapide) fait l'essentiel
    // du travail de lisibilite ("accélération très nette").
    for (const event of world.abilityEvents) {
      if (event.type === 'charge-impact') playHitFlash(event.targetId);
      // Boule de feu du Mage (2026-08-11) : meme flash blanc que tout autre
      // impact, applique a CHAQUE cible touchee dans le rayon (pas seulement
      // la position visee) + l'onde/flash au sol (voir FireballView).
      if (event.type === 'blast-impact') {
        vfxManager.spawn('fireballImpact', { x: event.x, z: event.z, radiusTiles: event.radiusTiles });
        for (const id of event.hitIds) playHitFlash(id);
      }
      // Provocation de la Sentinelle (2026-08-14) : geste procedural sur la
      // Sentinelle elle-meme (voir UnitViews.playTaunt — priorite sur une
      // attaque en cours) + onde au sol + petit flash au moment ou le
      // Shield est gagne (visible meme si `targetIds` est vide en pratique,
      // impossible ici puisque tryTriggerTaunt ne declenche jamais sans au
      // moins une cible reelle) — voir sim/systems/abilities.ts.
      if (event.type === 'taunt') {
        unitViews.playTaunt(event.entityId, event.x, event.z);
        tauntVfxView.spawnTauntWave(event.x, event.z, event.radiusTiles);
        tauntVfxView.spawnShieldGain(event.x, event.z);
      }
      // Soin de l'Oracle ou du Heros (2026-11-01) : PV deja rendus par la
      // simulation a la FIN de l'incantation (sim/systems/abilities.ts).
      // Ici : retour visuel. Un soin perdu ('heal-lost') n'affiche rien.
      if (event.type === 'heal' && event.healed > 0) {
        // Points entiers (grille G65 : 120 PV pour un Homme d'armes), au moins 1.
        combatOverlay.spawnHealText(event.x, event.z, Math.max(1, Math.round(event.healed / HP_PER_PIP)));
        const pos = unitViews.getPosition(event.targetId) ?? { x: event.x, z: event.z };
        healVfxView.spawnHeal(pos.x, pos.z);
      }
    }

    // Renforts ennemis (mini-vagues) : un groupe entier arrive ce tick.
    if (world.enemyReinforcementSpawns.length > 0) {
      spawnEnemyReinforcements(world.enemyReinforcementSpawns);
      refreshWaveIndicator();
      waveIndicator.flash('Renforts ennemis');
    }

    handleHeroEvents(world.heroEvents);
    handleTownEvents();
    handleCampEvents();
    // Reparation refusee par la simulation (Heros ou batiment perdu entre le
    // clic et le pas) : remboursement integral.
    for (const r of world.commandResults) {
      if (r.command.kind === 'repair' && r.rejection !== null) settleRepair(r.command.repairId, 1, false);
    }
    handleProductionUpgrades();
    handleDepletedResources();
    // Unites sorties des files de production (sim/systems/buildingProduction.ts) :
    // le sim pousse un evenement par unite — consomme ici pour creer une
    // VRAIE Entity avec les stats effectives.
    for (const event of world.productionSpawnEvents) {
      // Stats effectives de la run au spawn (run/playerUnitStats.ts) ; les
      // unites deja presentes suivent les memes bonus (retroactif).
      const isPlayer = event.team === 'player';
      // Heros recrute (Auberge, 2026-11-21, G63) : un vrai Heros (sorts, mana, sac, cargo), au niveau de la
      // ville (createPlayerHero) ; une unite ordinaire sinon.
      const spawned = isPlayer && getUnit(event.unitId).hero
        ? createPlayerHero(event.unitId, event.x, event.z)
        : isPlayer
        ? world.spawn(event.unitId, event.team, event.x, event.z, undefined, ...playerUnitSpawnArgs(event.unitId))
        : world.spawn(event.unitId, event.team, event.x, event.z, undefined, enemyStatOverrides(event.unitId, waveInProgress()), enemyAbilityDamageBonus(event.unitId, currentRun.waveNumber));
      if (!isPlayer) rememberEnemyUnitLevel(spawned, waveInProgress());
      else {
        rememberPlayerUnitLevel(spawned);
        // Unite produite du joueur : point de ralliement du batiment
        // (2026-11-02) : l'unite sort devant lui puis y marche ; sinon Garde
        // des son apparition.
        // Ralliement sur une source (2026-11-23) : une unite capable de recolter (Villageois, Heros) recoit son
        // ordre de recolte a la sortie (World.orderRallyHarvest : source du drapeau, sinon voisine du meme
        // type) ; toute autre unite, ou aucune source exploitable : deplacement vers le point de ralliement.
        if (event.rally && !world.orderRallyHarvest(spawned.id, event.rally)) world.issueCommand({ kind: 'move', entityIds: [spawned.id], x: event.rally.x, z: event.rally.z });
        // Batiment a cour (G85) : apparue dans la cour, l'unite sans ralliement sort par la facade jusqu'au point de
        // sortie, devant l'entree.
        else if (!event.rally && event.exit) world.issueCommand({ kind: 'move', entityIds: [spawned.id], x: event.exit.x, z: event.exit.z });
        else if (!event.rally) holdPlayerUnitsInGuard([spawned.id]);
      }
    }

    // Ennemis vaincus : aucun compteur (2026-11-05, deblocage par victoire
    // retire) et plus aucun or (2026-11-23, G69 : le tas d'or lache au sol est
    // supprime, sans credit a la place). Restent l'XP de la ville et le butin
    // d'equipement (World.rollDeathLoot).

    // Fin de vague et defaite. countCombatants (architecture BUILDING) : une
    // entite compte pour la survie de sa faction selon Entity.countsForDefeat
    // (unites ; batiments selon BuildingDef ; jamais les chantiers, les murs,
    // les barils ni les gardes de camp).
    if (!battleOver && world.entities.length > 0) {
      const enemyAlive = world.countCombatants('enemy');
      // Contrat de defaite (2026-11-02, coeur de la base) : HOTEL DE VILLE DETRUIT = defaite depuis le 2026-12-01
      // (decision d'Antoine ; la Baliste avant, sim/world.ts isBaseLost) ; le Heros mort revient tant qu'il tient. 2026-11-04 :
      // l'ancien terme « plus aucun combattant joueur » (jeu en manches) a
      // ete retire — la Baliste compte elle-meme pour la defaite, il etait
      // redondant tant qu'elle existe. « Tester le scenario » sans Depart
      // Survie n'a pas de Baliste : pas de defaite possible, seule Echap ou
      // la fin des ennemis termine le test.
      const defeated = world.isBaseLost('player');
      // Carte de Survie Hero RTS testee depuis l'editeur (2026-11-03) : pas de
      // vague, les gardes des camps ne comptent pas (countsForDefeat) ; seule
      // la defaite, ou Echap, termine le test.
      const waveCleared = enemyAlive === 0 && world.allEnemyGroupsSpawned() && !(inTestMode && usesHeroRtsRules(currentMap));
      // Survie en temps reel continu (2026-11-01) : une vague repoussee ne
      // change pas de phase (completeSurvivalWave) ; seule la defaite
      // termine la run. « Tester le scenario » garde sa fin immediate.
      if (!inTestMode && !defeated && waveCleared) {
        if (survivalWaveActive) completeSurvivalWave();
      } else if (defeated || waveCleared) {
        battleOver = true;
        loop.timeScale = 0;
        if (inTestMode) {
          // Demande d'Antoine : "Tester le scenario" revient a l'editeur des
          // que la derniere unite tombe — raccourci de dev, pas concerne par
          // la sequence ci-dessous.
          returnToEditorAfterTest();
        } else {
          endSurvivalRun();
        }
      }
    }

    // Un trait qui vient d'atterrir sans toucher personne merite le meme
    // retour visuel qu'un coup rate ordinaire : sans ce texte, un tir mal
    // vise ne se distinguerait pas d'un tir qui a simplement touche dans le
    // vide sans consequence visible.
    // 2026-08-14 : world.playerArrowEvents est desormais un TABLEAU (0 a N,
    // talent "Mitraillette" peut faire resoudre plusieurs carreaux le meme
    // tick) — boucle plutot qu'un seul evenement, meme traitement par
    // carreau qu'avant.
    for (const event of world.playerArrowEvents) {
      if (event.hit) {
        // Meme flash que le combat automatique (voir plus haut) — ici la
        // resolution EST au moment de l'arrivee visuelle du trait
        // (stepPlayerArrow attend la fin du vol simule), donc pas de
        // decalage a corriger contrairement au combat automatique.
        playHitFlash(event.targetId);
      } else {
        combatOverlay.spawnMissText(event.x, event.z);
      }
      // Tir brutal (2026-12-01) : impact au sol, touche ou non ; la camera ne tremble que pour la Baliste reprise en
      // main (plusieurs Balistes en automatique la secoueraient sans cesse).
      ballistaImpactVfx.spawn(event.x, event.z, event.hit);
      if (event.hit && event.shooterId === manualBallistaId) renderer.shake(0.14, 0.32);
    }
  },
  (alpha) => {
    const now = performance.now();
    const realDt = (now - lastRealTime) / 1000;
    lastRealTime = now;
    desktopCursor.update();
    updateSurvivalPreviewDetail();

    // HUD lu a chaque frame depuis l'etat (callback de RENDU, qui tourne quel
    // que soit `timeScale`), jamais sur evenement.
    const hudState = heroHudState();
    heroHud.update(hudState);
    actionProgressBar.update(hudState.action);
    // Touches tenues : surbrillance retiree des que le contexte ne permet plus les raccourcis du HUD
    // (pause, ecran par-dessus, editeur, fin de partie) ; le focus perdu est traite par KeyHighlights.
    minimap.update(now);
    updateWorkCursor(now);
    if (keyHighlights.any() && (inEditorMode || inTestMode || pauseMenuOpen || !inBattlePhase() || screens.hasVisibleOverlay())) keyHighlights.releaseAll();
    // Ligne economique : stock utilisable (jamais le sac), population des
    // entites vivantes (unite morte, Maison detruite...).
    const economyPop = populationOfEntities(world.entities, world.populationBonuses);
    // Compteurs d'unites (2026-12-05) : Villageois et Militaires vivants du joueur.
    let villagers = 0;
    let military = 0;
    for (const e of world.entities) {
      const kind = unitCounterKindOf(e);
      if (kind === 'villagers') villagers++;
      else if (kind === 'military') military++;
    }
    economyHud.update({ food: currentRun.resources.food, wood: currentRun.resources.wood, stone: currentRun.resources.stone, gold: formatGold(currentRun.gold), popUsed: economyPop.used, popMax: economyPop.max, villagers, military });
    // Compte a rebours de la prochaine vague (Survie en temps reel).
    if (survivalNextWaveTick !== null && !inTestMode) refreshWaveIndicator();
    // Relief : surface active du rendu (brouillon de l'editeur ou carte en
    // jeu) avant tout placement vertical de la frame.
    syncActiveTerrain();

    // Batiments gameplay (Mine, Baliste) EXCLUS des systemes de rendu qui
    // supposent une vraie unite (getUnit(entity.unitId), voir data/units.ts)
    // — 2026-08-16, bug reel trouve en testant : UnitViews.sync appelle
    // buildUnit()/getUnit() pour toute entite qu'elle n'a encore jamais vue,
    // ce qui levait "Unite inconnue : ballista" en boucle des la premiere
    // bataille reelle. Calcule UNE FOIS par frame, reutilise par
    // combatOverlay.sync plus bas (voir render/buildingView.ts +
    // combatOverlay.syncBuildings pour le rendu/les PV des batiments,
    // gere separement).
    const nonBuildingEntities = world.entities.filter((e) => !e.isBuilding);

    // simulationFrozen (2026-08-13, correctif "les jambes continuent de
    // marcher dans le vide" a la victoire/defaite) : loop.timeScale === 0
    // couvre a la fois la pause manuelle (Echap) et le rideau de transition
    // de fin de vague (voir waveTransition.play, qui pose timeScale=0 avant
    // meme de jouer sa sequence) — les deux figent world.step() sans figer
    // ce rendu (realDt continu), voir UnitViews.sync pour le detail du bug.
    updateFogOfWar();
    unitViews.sync(nonBuildingEntities, alpha, realDt, loop.timeScale === 0);
    // ESSAI G84 (`?essai`) : horloge des rafales, sillage des unites dans l'eau (lecture seule du jeu).
    if (ESSAI_G84) {
      const v = renderer.getViewState();
      essaiImage(nonBuildingEntities, (id) => unitViews.getPosition(id), isWaterTile, { x: v.targetX, z: v.targetZ });
      // Traces de pas : posees seulement la ou le joueur voit l'unite a cet instant (brouillard de guerre).
      essaiTracesImage(nonBuildingEntities, (id) => unitViews.getPosition(id), isWaterTile, (x, z) => !fogActive() || fogOfWar!.isVisible(x, z));
    }
    updateHeroCameraLock();
    pruneDestroyedOwnedBuildings();

    // Selection RTS : APRES unitViews.sync pour suivre la position rendue de
    // ce frame. Hors partie en cours, aucune selection ne survit (fin de
    // partie, menu, editeur). Une entite morte ou disparue apres
    // world.clear() est abandonnee par sync() lui-meme. Synchronisees aussi
    // pendant la transition de fin de partie : une unite tuee au dernier pas
    // quitte la selection ou l'inspection, avec son anneau.
    // Epaisseur des anneaux au sol constante a l'ecran (render/groundRing.ts).
    setRingZoom(renderer.getViewState().viewHeight);
    battleSelection.sync((id) => world.getById(id), (id) => unitViews.getPosition(id));
    // Unite adverse inspectee repassee dans le brouillard (2026-11-23) : elle quitte l'inspection, son anneau
    // ne doit pas la suivre hors de la vision du joueur.
    if (battleEnemyInspection.size > 0 && fogActive()) {
      const seen = battleEnemyInspection.ids.filter((id) => { const e = world.getById(id); return e !== undefined && !hiddenByFog(e); });
      if (seen.length !== battleEnemyInspection.size) battleEnemyInspection.set(seen);
    }
    battleEnemyInspection.sync((id) => world.getById(id), (id) => unitViews.getPosition(id));
    // L'apercu de deplacement n'existe que dans l'editeur.
    if (!inEditorMode) unitMovePreview.hide();
    else setBattleSelection([]);
    // Survie en temps reel : plus d'encart « AUTO BALISTE — prete »
    // (2026-11-02), la barre d'XP occupe le bas de l'ecran ; reste dans
    // « Tester le scenario ».
    ballistaIndicator.update(inBattlePhase() && !pauseMenuOpen && inTestMode, ballistaStatusOf(ballistaEntityId), battleSelection.size, ballistaEntityId !== null ? ballistaFireModeOf(ballistaEntityId) : 'auto');
    syncBattleInspection();
    syncBattleInspectionGroup();
    updateEntityInfoPanel(now);

    // Fait avancer les fleches en attente de depart (voir pendingArrowSpawns) :
    // temps REEL, independant de la simulation — une fleche part des que son
    // delai cosmetique s'ecoule, meme si la bataille est mise en pause entre
    // temps (coherent avec le reste du rendu, deja pilote par realDt).
    // APRES unitViews.sync (2026-08-11, correctif "le projectile ne part pas
    // de l'archer, il part un metre devant") : l'origine reelle vient
    // desormais de la main qui tient la corde (RightHand, voir
    // UnitViews.getBoneWorldPosition/archerRig.ts) au lieu du centre
    // approximatif de l'unite — ca suppose que la pose de CE frame (mixer +
    // correction de visee) a deja ete calculee, donc sync() doit tourner
    // avant cette boucle, pas apres comme precedemment.
    for (let i = pendingArrowSpawns.length - 1; i >= 0; i--) {
      const pending = pendingArrowSpawns[i]!;
      // Ordre joueur > attaque (2026-11-01) : un Archer qui a recu un ordre de
      // deplacement ne lache pas de fleche fantome apres son depart. Le coup,
      // deja resolu par la simulation, n'est pas annule.
      const shooter = world.getById(pending.attackerId);
      if (shooter && shooter.order.type === 'move' && shooter.tauntSourceId === null) {
        pendingArrowSpawns.splice(i, 1);
        continue;
      }
      pending.elapsed += realDt;
      if (pending.elapsed < pending.delay) continue;
      const hand = unitViews.getBoneWorldPosition(pending.attackerId, 'RightHand');
      const fromX = hand?.x ?? pending.x;
      const fromZ = hand?.z ?? pending.z;
      // Vise la position ACTUELLE de la cible au moment ou la fleche part
      // vraiment, pas celle capturee ~1.2s plus tot a la resolution du
      // combat (2026-08-13, correctif "les archers ratent presque toujours
      // leur cible") — l'entite n'est jamais retiree de world.entities
      // (morte = alive:false, position figee a l'endroit ou elle est
      // tombee), donc ce lookup reste valable meme sur une cible deja morte ;
      // repli sur la position capturee UNIQUEMENT pour un tir bloque
      // (targetId null, point d'impact fixe sur un obstacle).
      const liveTarget = pending.targetId !== null ? world.getById(pending.targetId) : undefined;
      const toX = liveTarget?.x ?? pending.targetX;
      const toZ = liveTarget?.z ?? pending.targetZ;
      projectiles.spawn(fromX, fromZ, toX, toZ, ARCHER_PROJECTILE_DURATION, pending.team, pending.targetId);
      pendingArrowSpawns.splice(i, 1);
    }

    // Suit la cible en vol (2026-08-14, voir render/projectiles.ts) — position
    // idealement INTERPOLEE (unitViews.getPosition), meme convention que le
    // reste du rendu (combatOverlay, indicateurs de givre...), avec repli sur
    // la position brute de simulation si l'unite riggee n'a pas de vue.
    projectiles.sync(realDt, (id) => {
      const entity = world.getById(id);
      if (!entity) return undefined;
      return unitViews.getPosition(id) ?? { x: entity.x, z: entity.z };
    });
    // Archers de la Tour (2026-12-04) : places et animes AVANT les fleches, qui partent de leur main. Temps de partie
    // (vitesse de jeu, pause) pour rester synchrones avec les tirs simules.
    towerArchers.sync(garrisonedTowers(), (id) => world.getById(id), realDt * loop.timeScale, (alpha / SIM_HZ) * loop.timeScale);
    projectiles.syncSimulated(
      world.buildingProjectiles.map((p) => {
        const attacker = world.getById(p.attackerId);
        const attack = attacker ? getBuilding(attacker.unitId).attack : undefined;
        // Depart a la plateforme du modele montre (Tour N1 a N10 : la hauteur suit le rang du joueur, 2026-11-30).
        const shownLevel = attacker && attacker.team === 'player' && BUILDINGS[attacker.unitId]?.modelLevelFollowsRank ? typeRankLevel(currentRun.upgrades, attacker.unitId) : 0;
        const fromY = attacker ? buildingAttackLaunchHeight(attacker.unitId, shownLevel) : 0;
        const start = towerArchers.arrowStart(p.id);
        return { ...p, fromY, fromOutset: attack?.launchOutset ?? 0, team: attacker?.team ?? 'player', ...(start ? { start } : {}) };
      }),
      alpha,
      (id) => {
        const entity = world.getById(id);
        if (!entity) return undefined;
        return unitViews.getPosition(id) ?? { x: entity.x, z: entity.z };
      },
    );
    towerArchers.forgetArrows(new Set(world.buildingProjectiles.map((p) => p.id)));
    playerArrowView.sync(world.playerArrow.flights, alpha);
    telegraphView.sync(world.entities);
    fireballView.sync(world.blasts, realDt);
    // VFX de soin (Oracle, Heros) — voir render/healVfx.ts.
    healVfxView.sync(realDt);
    moveOrderFeedback.sync(realDt);
    itemDropViews.animate(realDt);
    campViews.animate(realDt);
    updateDayNight();
    warmLights.animate(realDt);
    destructibleViews.animate(realDt);
    // Marqueur net pour tout batiment selectionne (groupe du double-clic compris).
    rallyMarkers.sync(world.entities, battleInspectedGroupIds.size > 0 ? battleInspectedGroupIds : new Set(battleInspectedEntityId !== null ? [battleInspectedEntityId] : []), !inEditorMode && inBattlePhase(), rallySourceRadius);
    updateEdgeScroll(realDt);
    // Aucun anneau pour un depot, automatique ou commande (2026-11-23 : l'anneau jaune entourait l'Hotel de ville
    // a chaque depot, comme une fausse selection). Reste le pulse d'un ordre de reparation.
    buildingOrderRing.animate(realDt);
    spellCastVfxView.sync(inBattlePhase() ? world.entities : [], (id) => unitViews.getPosition(id), realDt);
    updateHeroUi();
    harvestOrderRing.animate(realDt);
    selectedObjectRings.sync(selectedObjectRingTargets(), battleInspectionPulseStart);
    selectedRangeRings.sync(inBattlePhase() ? selectedRangeRingTargets() : []);
    updateHover(now);
    attackOrderFeedback.sync(realDt, (id) => world.getById(id), (id) => unitViews.getPosition(id));
    updateSettlementGround(realDt);
    updateGrassTufts();
    spellTargetFeedback.sync(realDt, (id) => world.getById(id), (id) => unitViews.getPosition(id));
    // VFX de Provocation (Sentinelle, 2026-08-14) — voir render/tauntVfx.ts.
    // Meme resolution de position que les cristaux de givre ci-dessus, pour
    // que l'indicateur au-dessus d'une unite provoquee la suive meme si
    // elle est bousculee par la separation.
    tauntVfxView.sync(realDt);
    tauntVfxView.syncTauntIndicators(world.entities, (e) => unitViews.getPosition(e.id) ?? { x: e.x, z: e.z });
    ballistaImpactVfx.tick(realDt, loop.timeScale === 0, world.entities, (e) => unitViews.getPosition(e.id) ?? { x: e.x, z: e.z });
    // Le rendu doit avoir lieu avant la projection ecran de la barre de PV :
    // c'est ce qui met a jour la matrice de la camera pour CE frame. Sinon,
    // pendant qu'on bouge la camera, la barre se projette avec la matrice du
    // frame precedent et se decale visiblement de l'unite.
    if (!sceneRenderHeld) renderer.render();
    // Fond opaque des ecrans du menu tant que la carte en place est celle du menu (aucun monde a montrer).
    document.body.classList.toggle('no-world', currentMap === MENU_MAP);
    if (movePreviewDirty) {
      movePreviewDirty = false;
      if (movePreviewPointer) updateMovePreview(movePreviewPointer);
      else unitMovePreview.hide();
    }
    // Batiments gameplay (Mine, Baliste) EXCLUS de sync() : cette methode
    // suppose une vraie unite (getUnit(entity.unitId) pour hpBarHeight) —
    // voir syncBuildings juste en dessous, qui prend radius/hpBarHeight
    // directement depuis BuildingDef. Reutilise nonBuildingEntities (deja
    // filtre plus haut pour UnitViews.sync), pas un second filtre.
    // Regle unique des barres de PV (unites, bâtiments, Baliste, deux camps) :
    // visible si l'entite est blessee (condition dynamique, rien a memoriser)
    // ou selectionnee / inspectee. Les morts sont deja masquees par
    // l'overlay ; selection et inspection sont nettoyees plus haut.
    const isHealthBarShown = (e: Entity): boolean =>
      !hiddenByFog(e) && (e.hp < e.stats.maxHp || battleSelection.has(e.id) || battleEnemyInspection.has(e.id) || e.id === battleInspectedEntityId);
    combatOverlay.sync(nonBuildingEntities, (e) => unitViews.getPosition(e.id) ?? { x: e.x, z: e.z }, isHealthBarShown);
    // Batiments gameplay (2026-08-17, generalise depuis l'ancien couple
    // Mine/Baliste code en dur) : un seul point de dispatch sur
    // buildingViewsByEntityId, quel que soit le nombre reel de Mines/
    // Casernes possedees par le joueur ce combat-la. playDestroy() est
    // idempotent (BuildingView.destroyed), donc l'appeler chaque frame pour
    // une Entity deja morte ne rejoue jamais le VFX de destruction.
    {
      const buildings: { entity: Entity; radius: number; hpBarHeight: number }[] = [];
      for (const [entityId, view] of buildingViewsByEntityId) {
        const entity = world.getById(entityId);
        if (!entity) continue;
        const def = getBuilding(entity.unitId);
        // TOUJOURS pousser l'entite, morte ou vivante (correctif 2026-08-17,
        // "sa barre de vie vide reste affichee") : syncBuildings gere deja
        // elle-meme le cas !entity.alive (masque la barre, meme mecanisme
        // que sync() pour les unites) — mais seulement pour une entite qui
        // lui est REELLEMENT passee. Filtrer les mortes ICI les excluait de
        // ce garde-fou, laissant leur barre figee a son dernier etat affiche
        // (quasi vide juste avant la mort) pour toujours, jamais masquee.
        buildings.push({ entity, radius: def.radius, hpBarHeight: entity.unitId === 'ballista' ? ballistaHpBarHeight : def.hpBarHeight });
        // Fumee selon les PV restants, effondrement a la destruction ; figes
        // pendant la pause (render/buildingDamageFx.ts).
        const current = buildingViewsByEntityId.get(entityId) ?? view;
        // Porte de palissade : battants animes vers l'etat de la simulation.
        if (entity.wall) syncWallSpikeView(entity);
        const wallView = entity.wall?.door ? wallViews.get(entityId) : undefined;
        if (wallView && loop.timeScale !== 0) {
          const target = entity.wall!.door!.open ? 1 : 0;
          wallView.openness += Math.sign(target - wallView.openness) * Math.min(Math.abs(target - wallView.openness), realDt / DOOR_ANIMATION_SECONDS);
          current.setDoorOpenness(wallView.openness);
        }
        current.setConstruction(entity.construction ? entity.construction.progress : null);
        // Baliste construite en chantier (2026-12-01) : son engin n'apparait qu'a la fin des travaux.
        if (entity.unitId === 'ballista' && entityId !== ballistaEntityId) {
          const mount = ballistaEngineOf(entityId);
          if (mount) mount.engine.visible = !entity.construction;
        }
        // Chantier de mur V2 : ses PV bas sont l'avancement, pas des degats
        // (pas de fumee sur une ligne en construction).
        current.setHealthFraction(!entity.alive ? 0 : entity.wall && entity.construction ? 1 : entity.hp / entity.stats.maxHp);
        current.tick(realDt, loop.timeScale === 0);
        if (!entity.alive) current.playDestroy();
        // Debris (2026-12-05, decision d'Antoine) : un batiment detruit laisse un tas de ses propres pieces, garde
        // jusqu'a ce qu'on construise par-dessus ; tout batiment ou piece de mur qui apparait efface ce qu'il couvre.
        if (!entity.alive) {
          if (!debrisSpawned.has(entityId)) {
            debrisSpawned.add(entityId);
            const source = debrisSourceOf(entity);
            if (source) buildingDebris.spawn(source);
          }
        } else if (!debrisChecked.has(entityId)) {
          debrisChecked.add(entityId);
          const b = buildingGroundRect(entity);
          if (b) buildingDebris.clearInside(b.minX, b.maxX, b.minZ, b.maxZ);
        }
      }
      combatOverlay.syncBuildings(buildings, (e) => ({ x: e.x, z: e.z }), isHealthBarShown);
      // Champs de Maison cultives (2026-11-30).
      syncFieldViews();
    }
    // Montee de niveau : effet 3D (temps reel, fige en pause).
    levelUpVfx.tick(realDt, loop.timeScale === 0);
    townLevelVfx.tick(realDt, loop.timeScale === 0);
    townNova.tick(realDt, loop.timeScale === 0);
    // Fumee legere des debris (2026-12-05) : figee en pause, assombrie la nuit.
    buildingDebris.tick(loop.timeScale === 0 ? 0 : realDt, dayNightFactor);
    whirlwindVfx.tick(realDt, loop.timeScale === 0);
    heroDeathVfx.tick(realDt, loop.timeScale === 0);
    debugPanel.update(realDt);

    const inBattle = inBattlePhase();
    // Visee permanente pendant la partie (tir sur Q) : point du sol sous le
    // curseur recalcule a chaque frame, la camera ayant pu bouger sans
    // mouvement de souris. Reticule discret pour ne pas gener la selection
    // RTS : plus visible quand la Baliste est prete, presque transparent
    // pendant la recharge, masque si elle est detruite.
    // Balistes (2026-12-01, plusieurs Balistes) : chacune regarde sa cible AUTO ; celle reprise en main suit le curseur
    // (reticule discret : plus visible quand elle est prete, presque transparent pendant sa recharge, rouge hors de
    // portee). Convention de cap du rendu (UnitViews.computeFacing) : l'avant de l'engin est -Z local, cap monde
    // atan2(-dx, -dz), moins le cap de sa racine (Baliste construite tournee).
    const manualShooter = inBattle ? livePlayerBallista(manualBallistaId) : null;
    aimReticle.visible = manualShooter !== null;
    if (manualShooter) {
      aimAtPointer();
      aimReticle.position.x = playerAimX;
      aimReticle.position.z = playerAimZ;
      aimReticle.position.y = 0.02 + surfaceY(playerAimX, playerAimZ);
      const ready = playerArrowCooldown(world.playerArrow, manualShooter.id) <= 0 && !playerArrowInFlight(world.playerArrow, manualShooter.id);
      const reticleMaterial = aimReticle.material as THREE.MeshBasicMaterial;
      reticleMaterial.opacity = ready ? 0.55 : 0.15;
      reticleMaterial.color.setHex(isBallistaAimInRange(manualShooter, playerAimX, playerAimZ) ? COLORS.playerArrowAccent : AIM_RETICLE_OUT_OF_RANGE_COLOR);
    }
    if (inBattle) {
      for (const shooter of playerBallistas()) {
        const mount = ballistaEngineOf(shooter.id);
        if (!mount) continue;
        let aim: { x: number; z: number } | null = null;
        if (shooter === manualShooter) aim = { x: playerAimX, z: playerAimZ };
        else {
          const targetId = ballistaAutoTargets.get(shooter.id);
          const target = targetId !== undefined ? world.getById(targetId) : undefined;
          if (target?.alive) aim = { x: target.x, z: target.z };
        }
        if (!aim) continue;
        const dx = aim.x - shooter.x;
        const dz = aim.z - shooter.z;
        if (Math.hypot(dx, dz) > 1e-4) mount.engine.rotation.y = Math.atan2(-dx, -dz) - mount.parentYaw;
      }
    }
    // Anime les engins (FBX rigge) — temps REEL, comme le reste des animations cosmetiques ; inconditionnel, pour
    // laisser le clip « apres-tir » se terminer meme hors visee.
    tickBallista(ballista, realDt);
    for (const v of ownedBuildingViews) {
      const engine = v.mesh.userData['ballistaEngine'] as THREE.Group | undefined;
      if (engine) tickBallista(engine, realDt);
    }
  },
);

// Sonde de performance (2026-11-21, diagnostic du chantier performance) : `?perf` seulement, sinon rien n'est
// installe. Chronometre des sections existantes et expose window.arrowPerf (render/perfProbe.ts, tests/perf).
if (perfProbeRequested()) {
  installPerfProbe({
    renderer,
    loop,
    world,
    timed: [
      { object: heroHud, method: 'update', section: 'hud' },
      { object: economyHud, method: 'update', section: 'hud' },
      { object: actionProgressBar, method: 'update', section: 'hud' },
      { object: minimap, method: 'update', section: 'minimap' },
      { object: unitViews, method: 'sync', section: 'units' },
      { object: combatOverlay, method: 'sync', section: 'hpBars' },
      { object: combatOverlay, method: 'syncBuildings', section: 'hpBars' },
      { object: projectiles, method: 'sync', section: 'projectiles' },
      { object: projectiles, method: 'syncSimulated', section: 'projectiles' },
      { object: itemDropViews, method: 'sync', section: 'worldViews' },
      { object: destructibleViews, method: 'sync', section: 'worldViews' },
      { object: campViews, method: 'sync', section: 'worldViews' },
    ],
    handles: { board: () => board, map: () => currentMap, fog: () => fogOfWar, preview: () => survivalPreview },
  });
}

const debugPanel = new DebugPanel(loop, world, renderer);
// Compteur FPS et detail : mode debug seulement (?debug, ou F3), 2026-11-02 :
// la ligne economique occupe le haut a droite.
document.body.classList.toggle('debug-mode', survivalUrl.has('debug'));
window.addEventListener('keydown', (e) => {
  if (e.key !== 'F3') return;
  e.preventDefault();
  document.body.classList.toggle('debug-mode');
});

// --- Pause (Echap) ------------------------------------------------------
//
// Demande d'Antoine : pouvoir mettre la bataille en cours en pause via Echap
// (menu avec un bouton Continuer), et pouvoir Quitter pour revenir au menu
// principal — l'etat "au lancement du jeu", d'ou "Jouer" repart directement
// a la vague 1 puisqu'il n'existe pas encore de sauvegarde de run entre deux
// vagues (voir CLAUDE.md, boutique/talents encore des stubs).

let pauseMenuOpen = false;

/** Contexte de retour de l'ecran Parametres (2026-08-12) — fixe par
 *  onOpenSettingsFromMenu/onOpenSettingsFromPause juste avant d'afficher
 *  l'ecran, lu par onCloseSettings ET par le routage Echap ci-dessous. */
let settingsReturnTo: 'menu' | 'pause' = 'menu';

/** Pause (Echap) pendant une partie : fige la simulation et affiche le menu
 *  Pause. */
function openPauseMenu(): void {
  if (inEditorMode || pauseMenuOpen || !inBattlePhase()) return;
  pauseMenuOpen = true;
  loop.timeScale = 0;
  screens.show('pause');
}

function resumeFromPause(): void {
  pauseMenuOpen = false;
  screens.hideAll();
  loop.timeScale = 1;
}

/** Garde-fou d'idempotence (2026-08-16, demande explicite d'Antoine, point
 *  5 : "evite qu'un double clic puisse appeler plusieurs fois la
 *  destruction de la run / navigation") pour confirmQuitRun ci-dessous —
 *  remis a false a chaque nouvelle demande de confirmation (requestQuitRun),
 *  pas seulement une fois pour toute la session, pour qu'une future run
 *  puisse a nouveau declencher une confirmation normalement. */
let quitRunConfirmationInFlight = false;

/** Bouton "Quitter" du menu Pause (2026-08-16, demande d'Antoine : "une
 *  vraie confirmation avant de quitter une run en cours") — ouvre la
 *  confirmation au lieu d'appeler quitToMenu directement. Le menu Pause
 *  n'etant accessible QUE depuis une partie en cours (voir openPauseMenu),
 *  ce bouton represente toujours "quitter une run en cours" : aucune
 *  verification de contexte supplementaire necessaire (le menu principal,
 *  l'arbre de talents et la Forge n'ont pas ce bouton, voir point 6 de la
 *  demande). */
function requestQuitRun(): void {
  quitRunConfirmationInFlight = false;
  screens.showQuitRunConfirm();
}

/** "Annuler" de la confirmation — retourne au menu PAUSE (pas une reprise du
 *  jeu, point 7 de la demande explicite : la partie doit rester en pause
 *  jusqu'a un vrai clic sur "Continuer"). `loop.timeScale`/`pauseMenuOpen`
 *  restent inchanges tout du long (deja poses par openPauseMenu avant que
 *  cette confirmation n'ait jamais pu s'ouvrir) — rien a re-appliquer ici. */
function cancelQuitRun(): void {
  screens.show('pause');
}

/** "Quitter" (rouge) de la confirmation — appelle reellement quitToMenu.
 *  Garde par quitRunConfirmationInFlight : un double-clic sur ce bouton (ou
 *  un Entree qui suivrait un premier clic avant que l'ecran ne change)
 *  n'appelle jamais quitToMenu une seconde fois. */
function confirmQuitRun(): void {
  if (quitRunConfirmationInFlight) return;
  quitRunConfirmationInFlight = true;
  quitToMenu();
}

/** Vide le monde et les vues de la partie en cours (fin de run, abandon). */
function clearBattleWorld(): void {
  world.clear();
  forgetBattleBuildings();
  pendingArrowSpawns.length = 0;
  unitViews.clear();
  combatOverlay.clear();
  projectiles.clear();
  towerArchers.clear();
  playerArrowView.clear();
  telegraphView.clear();
  fireballView.clear();
  healVfxView.clear();
  moveOrderFeedback.clear();
  tauntVfxView.clear();
}

/** Masque le HUD de jeu (fin de run, retour au menu). */
function hideGameHud(): void {
  waveIndicator.setVisible(false);
  heroHud.setVisible(false); actionProgressBar.setVisible(false);
  buildMenu.setVisible(false);
  minimap.setVisible(false);
  economyHud.setVisible(false);
}

/** Defaite (Baliste detruite) : sequence de transition (2026-08-09, demande
 *  d'Antoine : la bascule etait instantanee, "trop brusque") — le champ de
 *  bataille reste visible (fige par timeScale=0) pendant que la banniere
 *  apparait, PUIS le rideau se ferme ; c'est seulement au moment ou l'ecran
 *  est plein noir (onBlackout) que le monde est vide et que l'ecran « Partie
 *  terminee » s'affiche (voir ui/waveTransition.ts). La progression
 *  permanente est sauvegardee ici : record de vague (registerWaveReached,
 *  avec la vague en cours, jamais repoussee) et point de la premiere run
 *  (grantFirstRunPointIfNeeded — precision d'Antoine, 2026-08-10 : le tout
 *  PREMIER point de talent d'une sauvegarde ne depend d'aucun palier de
 *  vague). Un abandon manuel (Echap -> Quitter) ne sauvegarde rien, voir
 *  quitToMenu. */
function endSurvivalRun(): void {
  const label = `Vague ${waveInProgress()} — Défaite`;
  waveTransition.play(label, () => {
    const talentPointsBefore = metaProgress.talentPoints;
    if (registerWaveReached(metaProgress, waveInProgress())) saveMetaProgress(metaProgress);
    if (grantFirstRunPointIfNeeded(metaProgress)) saveMetaProgress(metaProgress);
    clearBattleWorld();
    talentPointToast.show(metaProgress.talentPoints - talentPointsBefore);
    hideGameHud();
    screens.showGameOver(metaProgress.highestWaveReached);
  });
}

function quitToMenu(): void {
  pauseMenuOpen = false;
  cancelBuildingPlacement();
  clearBattleWorld();
  battleOver = false;
  loop.timeScale = 1;
  // La run abandonnee (ou perdue) se termine ici : sans cela, ses batiments
  // (meshes ajoutes a la scene, hors du plateau) restaient visibles dans le
  // menu et l'editeur, et un retour de "Tester le scenario" les
  // reconstruisait depuis currentRun. Une run vierge les remplace ;
  // resetRunViews retire leurs vues.
  currentRun = createFreshRun();
  resetRunViews();
  board.gridLines.visible = false;
  board.zones.visible = false;
  hideGameHud();
  screens.show('menu');
}

const screens = new Screens({
  // Mode survie : lancement direct, sans choix de Heros (2026-11-21, G63).
  onPlay: () => startNewRun(),
  onOpenTalents: () => screens.showTalents(metaProgress),
  onCloseTalents: () => screens.show('menu'),
  onUnlockTalent: (id) => {
    if (unlockTalent(metaProgress, id)) {
      saveMetaProgress(metaProgress);
      screens.refreshTalents(metaProgress);
    }
  },
  // Reset des talents (2026-08-11, demande d'Antoine : "rajoute également
  // une option reset point de talent") — rembourse les points depenses
  // (respec), ne touche a rien d'autre. Sauvegarde IMMEDIATE, meme motif
  // qu'un achat de talent.
  onRequestResetTalents: () => screens.show('resetTalentsConfirm'),
  onCancelResetTalents: () => screens.showTalents(metaProgress),
  onConfirmResetTalents: () => {
    resetTalentPoints(metaProgress);
    saveMetaProgress(metaProgress);
    screens.showTalents(metaProgress);
  },
  // Bouton de DEBUG (2026-08-14, demande explicite d'Antoine : "rajoute moi
  // un bouton pour m'auto attribuer un point de talent... ce bouton sera
  // retiré, c'est juste pour tester les talents") — accorde 1 point
  // IMMEDIATEMENT, sans passer par une run/un palier de vague, meme motif
  // de sauvegarde immediate qu'un achat de talent. A RETIRER (ce handler,
  // le bouton dans ui/screens.ts, et le style .talent-debug-button) une
  // fois les tests termines.
  onDebugGrantTalentPoint: () => {
    metaProgress.talentPoints += 1;
    saveMetaProgress(metaProgress);
    screens.refreshTalents(metaProgress);
  },
  onOpenEditor: () => enterEditor(),
  onOpenWorkshop: () => openCharacterWorkshop(),
  onOpenBuildingWorkshop: () => openBuildingWorkshop(),
  onOpenItemEditor: () => openItemEditor(),
  onResume: resumeFromPause,
  onQuit: quitToMenu,
  onRequestQuitRun: requestQuitRun,
  onCancelQuitRun: cancelQuitRun,
  onConfirmQuitRun: confirmQuitRun,
  onRequestResetSave: () => screens.show('resetConfirm'),
  onCancelResetSave: () => screens.show('menu'),
  onConfirmResetSave: () => {
    resetMetaProgress(metaProgress);
    screens.show('menu');
  },
  // Ecran Parametres (2026-08-12) — voir settingsReturnTo, plus bas, pour le
  // routage Echap/"Retour" selon le contexte d'ouverture.
  onOpenSettingsFromMenu: () => {
    settingsReturnTo = 'menu';
    screens.showSettings(audio.getSettings(), cameraSpeed, hudLayout.gridEnabled(), hudLayout.isUnlocked());
  },
  onOpenSettingsFromPause: () => {
    settingsReturnTo = 'pause';
    screens.showSettings(audio.getSettings(), cameraSpeed, hudLayout.gridEnabled(), hudLayout.isUnlocked());
  },
  onCloseSettings: () => screens.show(settingsReturnTo === 'pause' ? 'pause' : 'menu'),
  onSetMasterVolume: (v) => {
    audio.setMasterVolume(v);
    persistAudioSettings(audio);
  },
  onResetHudLayout: () => hudLayout.reset(),
  onCopyHudLayout: () => {
    const text = hudLayout.exportLayout();
    void navigator.clipboard?.writeText(text).catch(() => undefined);
    return text;
  },
  onLoadHudLayout: (text) => {
    try {
      return `Disposition chargée (${hudLayout.importLayout(text)} blocs)`;
    } catch (error) {
      return `Disposition refusée : ${(error as Error).message}`;
    }
  },
  onSetHudGrid: (on) => hudLayout.setGrid(on),
  onSetHudUnlocked: (on) => hudLayout.setUnlocked(on),
  onSetCameraSpeed: (v) => {
    cameraSpeed = v;
    saveCameraSpeed(v);
  },
  onSetMusicVolume: (v) => {
    audio.setMusicVolume(v);
    persistAudioSettings(audio);
  },
  onSetSfxVolume: (v) => {
    audio.setSfxVolume(v);
    persistAudioSettings(audio);
  },
  onSetMuted: (m) => {
    audio.setMuted(m);
    persistAudioSettings(audio);
  },
}, {
  click: () => audio.play('ui.click'),
  hover: () => audio.play('ui.hover'),
});

const selectionBox = new SelectionBox();
const waveTransition = new WaveTransition();
const talentPointToast = new TalentPointToast();

window.addEventListener('keydown', (event) => {
  // Saisie dans un champ (recherche du catalogue, Taille de l'editeur,
  // Parametres) : aucun raccourci du jeu ni de l'editeur ne s'applique — la
  // touche reste au champ (KI-19). Seul Echap fait sortir du champ, puis
  // garde son role habituel (outil Selection, fermeture d'un ecran...).
  if (isTypingInField(event.target)) {
    if (event.key !== 'Escape') return;
    (event.target as HTMLElement).blur();
  }

  // Touches 1 a 4 (6 jusqu'au 2026-11-23, quatre emplacements fixes) : barre d'action du Heros (sorts), meme action qu'un clic
  // sur l'emplacement. Seulement en run, sans ecran par-dessus ; un appui
  // maintenu n'agit qu'une fois.
  const actionSlot = heroActionShortcutSlot(event.code);
  if (actionSlot !== null && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && !inEditorMode && !screens.hasVisibleOverlay() && inBattlePhase() && !inTestMode) {
    if (!event.repeat) heroHud.activateSlot(actionSlot);
    // Surbrillance du survol tant que la touche est tenue (2026-11-20, ui/keyHighlight.ts).
    const slot = heroHud.slotButton(actionSlot);
    if (slot) keyHighlights.press(event.code, slot);
    return;
  }

  // Undo/Redo de l'editeur (2026-08-16, Part U) — Ctrl+Z / Ctrl+Y (et
  // Ctrl+Maj+Z, convention alternative courante), UNIQUEMENT en mode
  // editeur : pas de conflit possible avec le reste du jeu, qui n'a pas de
  // notion d'annulation. Verifie AVANT le switch principal (combinaison de
  // touches, pas une simple touche seule).
  if (inEditorMode && (event.ctrlKey || event.metaKey) && !event.altKey) {
    // Un trait de territoire en cours est d'abord enregistre : annuler /
    // retablir agit toujours sur un historique complet.
    if (brushStroke) endBrushStroke();
    if (surfaceStroke) endSurfaceStroke();
    if (forestStroke) endForestStroke();
    if (event.key === 'z' || event.key === 'Z') {
      event.preventDefault();
      if (event.shiftKey) editorHistory.redo();
      else editorHistory.undo();
      return;
    }
    if (event.key === 'y' || event.key === 'Y') {
      event.preventDefault();
      editorHistory.redo();
      return;
    }
  }

  // Raccourcis de l'editeur (E1) : V -> outil Selection ; 1 / 2 / 3 -> camp
  // du pinceau quand l'outil Territoire est actif. Jamais pendant une saisie
  // dans un champ (Taille), ni avec un modificateur.
  if (inEditorMode && editorState && !event.ctrlKey && !event.metaKey && !event.altKey && !isTypingInField(event.target)) {
    if (event.key === 'v' || event.key === 'V') {
      if (editorState.tool.type !== 'select') editorState.setTool({ type: 'select' });
      clearEditorGhost();
      refreshEditorObjects();
      return;
    }
    const team = ({ '1': 'player', '2': 'enemy', '3': null } as const)[event.key as '1' | '2' | '3'];
    if (team !== undefined && editorState.tool.type === 'paint-territory') {
      editorState.setTool({ type: 'paint-territory', team });
      clearEditorGhost();
      refreshEditorObjects();
      return;
    }
  }

  if (activateProductionHotkey(event)) return;

  switch (event.key) {
    case 'ArrowLeft':
      renderer.adjustYaw(-5);
      break;
    case 'ArrowRight':
      renderer.adjustYaw(5);
      break;
    case 'ArrowUp':
      renderer.adjustPitch(2);
      break;
    case 'ArrowDown':
      renderer.adjustPitch(-2);
      break;
    case 'a':
    case 'A':
      renderer.adjustZoom(-2);
      break;
    case 'e':
    case 'E':
      renderer.adjustZoom(2);
      break;
    case 'r':
    case 'R':
      // En mode editeur, R tourne l'objet selectionne plutot que de
      // reinitialiser la camera (voir CLAUDE.md, conflit identifie des
      // l'etape 2) — la camera reste pilotable normalement par ailleurs.
      if (inEditorMode) {
        rotateSelectedObstacleBy(Math.PI / 2);
      } else if (buildingPlacementMode) {
        // Pose d'un batiment : rotation de 15° (2026-11-06, G48).
        rotateBuildingPlacement(1);
      } else if (inTestMode) {
        renderer.resetCamera();
      } else {
        renderer.resetCamera(CAMERA.survivalYawDeg, CAMERA.survivalViewHeight);
      }
      break;
    case ' ':
      // Espace (2026-08-13, demande d'Antoine) : reinitialise la camera,
      // meme action que R hors editeur — Espace n'a aucun autre role dans le
      // jeu depuis le retrait de la pause au clavier (voir CLAUDE.md,
      // "Panneau de debug allege, pause a l'espace retiree"), donc pas de
      // conflit a gerer meme en mode editeur. Dans l'editeur (E6), la carte
      // est recadree dans la zone libre ; en jeu, la carte courante est
      // recadree dans la zone visible (frameRunCamera), R garde le simple
      // retour a la camera par defaut.
      // preventDefault : Espace ne doit pas EN PLUS activer le bouton qui a
      // le focus (ex. un bouton de la fiche apres un clic).
      // KI-24 : le bouton qui garde le focus serait active au relachement
      // d'Espace, touche de jeu depuis le 2026-11-01 : il perd le focus
      // d'abord.
      event.preventDefault();
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      if (inEditorMode || inTestMode) resetEditorCamera();
      // Espace en partie (2026-11-20, demande d'Antoine) : centre la camera sur l'Hotel de ville, et
      // rien d'autre (ni selection, ni suivi, ni zoom, ni orientation). Avant : retour au Heros
      // (selection, centrage, suivi, cadrage par defaut) ; le portrait du Heros garde ce role.
      // Jamais hors d'une partie ni sous un ecran (pause, parametres).
      else if (inBattlePhase() && !screens.hasVisibleOverlay()) centerCameraOnTown();
      break;
    case 'Delete':
    case 'Backspace':
      if (inEditorMode) deleteEditorSelection();
      break;
    case 'Escape':
      if (inTestMode) {
        // Sortie rapide du test, sans passer par le menu pause normal (qui
        // renverrait au menu principal et romprait le cycle editer/tester) —
        // le brouillon reste intact (voir returnToEditorAfterTest).
        returnToEditorAfterTest();
      } else if (inEditorMode && editorState) {
        if (editorState.tool.type === 'place-wall' && editorState.tool.start) {
          // Trace de mur en cours : Echap annule le point A, l'outil reste.
          editorState.setTool({ type: 'place-wall', wallType: editorState.tool.wallType });
          clearEditorGhost();
          refreshEditorObjects();
        } else if (editorState.tool.type !== 'select') {
          editorState.setTool({ type: 'select' });
          clearEditorGhost();
          refreshEditorObjects();
        } else {
          editorState.select(null);
          refreshEditorObjects();
        }
      } else if (spellTargeting) {
        cancelSpellTargeting();
      } else if (rallyTargeting) {
        cancelRallyTargeting();
      } else if (heroInventory.isOpen()) {
        heroInventory.close();
      } else if (buildMenu.isOpen()) {
        buildMenu.close();
      } else if (wallPlacement) {
        // Mur V2 : Echap annule le trace en cours, puis quitte le mode.
        cancelWallTraceOrMode();
      } else if (buildingPlacementMode) {
        // Mode de pose d'un BATIMENT (2026-08-17, point 10 de la demande :
        // "Escape ou clic droit -> annule le placement, aucun Gold dépensé").
        cancelBuildingPlacement();
      } else if (screens.isQuitRunConfirmOpen()) {
        // Echap dans la confirmation "Quitter" (2026-08-16, point 28 de la
        // demande d'Antoine) : toujours equivalent a "Annuler", jamais une
        // reprise du jeu — meme routage prioritaire que Parametres
        // ci-dessous, verifie AVANT pauseMenuOpen (qui reste vrai pendant
        // que cette confirmation est affichee par-dessus le menu Pause).
        cancelQuitRun();
      } else if (screens.isSettingsOpen()) {
        // Ferme Parametres en PREMIER (retour au menu Pause s'il etait
        // ouvert depuis la, jamais une reprise accidentelle du combat — voir
        // CLAUDE.md, demande explicite d'Antoine sur ce point precis).
        screens.show(settingsReturnTo === 'pause' ? 'pause' : 'menu');
      } else if (pauseMenuOpen) {
        resumeFromPause();
      } else if (inBattlePhase() && hasBattleSelection() && !desktopCursor.enabled) {
        // Selection RTS (2026-11-05, G47) : Echap la vide, puis ouvre la pause. Fenetre Windows
        // (2026-11-14, G54) : un seul appui ouvre la pause et libere la souris, selection conservee.
        setBattleSelection([]);
      } else {
        openPauseMenu();
      }
      break;
    case 'i':
    case 'I':
      // Inventaire du Heros (Survie en cours).
      if (!event.repeat && !inEditorMode && !screens.hasVisibleOverlay()) toggleHeroInventory();
      // Surbrillance du bouton Inventaire tant que I est tenue (2026-11-20) ; le maintien ne rouvre rien.
      if (!inEditorMode && !screens.hasVisibleOverlay() && inBattlePhase() && !inTestMode) {
        const button = heroHud.shownInventoryButton();
        if (button) keyHighlights.press(event.code, button);
      }
      break;
    case 'b':
    case 'B':
      // Construire (2026-11-20, demande d'Antoine) : exactement le clic du bouton, donc les memes
      // conditions (bouton actif : Heros ou Villageois selectionne, Survie en cours) ; sans modificateur
      // (Maj sert au calage du HUD, Ctrl/Alt au navigateur), jamais dans l'editeur ni sous un ecran. Un
      // appui maintenu n'agit qu'une fois ; surbrillance du bouton tant que B est tenue. Aucune autre
      // commande n'utilise B (production : A Z E R ; camera : A E R, fleches, Espace ; tir : Q ; stop : S).
      if (!event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && !inEditorMode && !screens.hasVisibleOverlay() && inBattlePhase() && !inTestMode) {
        if (!event.repeat) buildMenu.pressFromKey();
        const button = buildMenu.shownButton();
        if (button) keyHighlights.press(event.code, button);
      }
      break;
    case 'x':
    case 'X':
      // Vitesse x2 / x1 seulement quand le temps de bataille avance deja :
      // jamais une reprise apres la fin de bataille, en pause ou hors combat.
      // Outil de debug (2026-11-02) : seulement en mode debug (?debug, F3),
      // plus dans le HUD joueur.
      if (document.body.classList.contains('debug-mode') && isBattleTimeRunning()) loop.timeScale = loop.timeScale === 2 ? 1 : 2;
      break;
    case 'q':
    case 'Q':
      // Tir de la Baliste en manuel : jamais dans un champ de saisie (voir KI-19), jamais sur la repetition
      // automatique du clavier (plus de tir maintenu depuis le retrait du talent Tir rapide, 2026-12-01).
      if (!event.repeat && !isTypingInField(event.target)) fireBallistaFromKey();
      break;
    case 's':
    case 'S':
      if (!isTypingInField(event.target)) issueStopOrder();
      break;
  }
});

// Camera a la souris, trois intentions distinguees par les boutons et Maj au
// moment de l'appui (jamais par un seuil de deplacement) :
//  - clic droit seul : action ponctuelle (ordre RTS en bataille, desarmer un
//    objet, annuler un placement, annuler/deselectionner dans l'editeur),
//    jamais de mouvement de camera ;
//  - Maj + clic droit maintenu : rotation/inclinaison ;
//  - clic gauche + clic droit maintenus : deplacement (pan).
// Molette : zoom. Le bouton du milieu n'est pas utilise.
//
// Menu contextuel du navigateur supprime PARTOUT dans l'interface (2026-08-15,
// chantier polish/equilibrage, demande explicite d'Antoine) — pas seulement
// sur le canvas comme avant : `document.body` sert de racine (ce projet n'a
// pas de conteneur `<div id="game-root">` dedie, voir index.html — chaque
// overlay HTML s'attache directement a `document.body`, voir ui/screens.ts et
// consorts), donc un seul listener couvre le menu titre, tous les
// `.screen-panel` (Parametres, Pause, arbre de talents, boutique
// d'amelioration, "Effacer la sauvegarde", boutique de run...), l'inventaire
// ET l'editeur de maps en une seule fois. Intercepte UNIQUEMENT l'evenement
// `contextmenu` (menu du navigateur) — n'a AUCUN effet sur `mousedown`/
// `pointerdown` (event.button === 2), le mecanisme completement independant
// dont depend deja tout le clic droit du JEU lui-meme (ordre RTS,
// annulation du ciblage d'un objet arme, clic droit de l'editeur qui annule
// un placement en cours — voir plus bas) : preventDefault() sur contextmenu
// ne bloque jamais la DELIVRANCE d'un autre type d'evenement.
document.body.addEventListener('contextmenu', (event) => event.preventDefault());

/** Geste camera en cours, decide une fois pour toutes au mousedown qui le
 *  demarre (voir plus bas) : `rotate` (Maj + clic droit) ou `pan` (clic
 *  gauche + clic droit). Tant qu'il est actif, aucun clic gauche ne demarre
 *  de geste de jeu (placement, selection, tir, editeur) et aucun ordre n'est
 *  emis. */
let cameraDrag: 'rotate' | 'pan' | null = null;
let lastMouseX = 0;
let lastMouseY = 0;

function startCameraDrag(mode: 'rotate' | 'pan', event: MouseEvent): void {
  cameraDrag = mode;
  // Le glisser reste exact : aucun elan du defilement par les bords ne s'y ajoute.
  cameraGlide.stop();
  unitMovePreview.hide();
  lastMouseX = event.clientX;
  lastMouseY = event.clientY;
  pendingRightClickOrder = false;
}

/** Vrai si un clic gauche doit etre ignore par les gestes de jeu : un geste
 *  camera est en cours, ou le clic droit est deja enfonce (ce clic gauche
 *  demarre alors un pan, voir le mousedown camera). */
function leftClickReservedForCamera(event: MouseEvent): boolean {
  return cameraDrag !== null || (event.buttons & 2) !== 0;
}

/** Abandonne net tout geste du clic gauche en cours (rectangle de selection
 *  en jeu ou dans l'editeur) : un autre bouton qui s'ajoute ne doit jamais
 *  laisser le cadre de selection suivre le curseur en parallele. */
function cancelLeftPointerGestures(): void {
  cancelCommandDrag();
  cancelEditorPointer();
  unitMovePreview.hide();
}

// Clic droit deja enfonce, puis clic gauche : pan. Le clic droit en attente
// n'emettra plus d'ordre (voir startCameraDrag) ; les gestes de jeu du clic
// gauche l'ignorent (voir leftClickReservedForCamera).
canvas.addEventListener('mousedown', (event) => {
  if (event.button !== 0 || !(event.buttons & 2)) return;
  startCameraDrag('pan', event);
});

canvas.addEventListener('mousedown', (event) => {
  if (event.button !== 2) return;

  // Clic gauche deja enfonce (`event.buttons`, masque des boutons
  // ACTUELLEMENT enfonces) : pan. Le geste gauche en cours (rectangle de
  // selection, glisser d'unite) est abandonne d'abord
  // (2026-08-11, bug remonte par Antoine : "si je clique gauche en premier
  // puis droit... la grille de multi selection apparait") ; aucune action
  // ponctuelle du clic droit.
  if (event.buttons & 1) {
    cancelLeftPointerGestures();
    startCameraDrag('pan', event);
    return;
  }
  // Maj + clic droit : rotation, decidee ici pour tout le geste (relacher ou
  // appuyer Maj ensuite ne change rien) ; aucune action ponctuelle.
  if (event.shiftKey) {
    startCameraDrag('rotate', event);
    return;
  }

  // Clic droit = annule un ciblage en cours (sort du Heros, ralliement) —
  // meme effet que Echap, et rien d'autre. Trace de mur en cours : le clic
  // droit l'annule (puis quitte le mode).
  const cancelledTargeting = spellTargeting !== null || wallPlacement !== null || rallyTargeting !== null;
  if (wallPlacement) cancelWallTraceOrMode();
  if (spellTargeting) cancelSpellTargeting();
  if (rallyTargeting) cancelRallyTargeting();

  // RTS : en jeu, avec une unite selectionnee, ce clic droit devient un ordre
  // (attaque ou deplacement) a son relachement (voir le mouseup plus bas), meme
  // si la souris a un peu bouge ; avec des batiments producteurs selectionnes,
  // un point de ralliement. Jamais si ce clic vient d'annuler un ciblage, ni
  // si un clic gauche s'y ajoute ensuite (pan). Sans selection : rien (G47).
  pendingRightClickOrder = !cancelledTargeting && !buildingPlacementMode && (rtsCommandIds().length > 0 || selectedProducerIds().length > 0) && canIssueRtsOrder();

  // Mode de pose d'un BATIMENT (2026-08-17, demande explicite d'Antoine,
  // point 10 : "Escape ou clic droit -> annule le placement, aucun Gold
  // dépensé").
  if (buildingPlacementMode) cancelBuildingPlacement();

  // Editeur de maps (2026-08-16, demande d'Antoine) : clic droit dans le vide
  // annule d'abord le PLACEMENT en cours ("objet/unité/prop en main"), sinon
  // désélectionne l'objet actuellement sélectionné — même règle, même ordre
  // de priorité que la touche Échap en mode éditeur (voir plus haut, listener
  // clavier) : ne supprime jamais rien. Le menu contextuel du navigateur est
  // déjà empêché sur toute l'interface (2026-08-15, voir le listener
  // `contextmenu` sur `document.body` plus haut), donc rien de plus à faire
  // ici pour "ne pas ouvrir le menu contextuel".
  if (inEditorMode && editorState) {
    if (editorState.tool.type === 'place-wall' && editorState.tool.start) {
      editorState.setTool({ type: 'place-wall', wallType: editorState.tool.wallType });
      clearEditorGhost();
      refreshEditorObjects();
    } else if (editorState.tool.type !== 'select') {
      editorState.setTool({ type: 'select' });
      clearEditorGhost();
      refreshEditorObjects();
    } else if (editorState.selection !== null) {
      editorState.select(null);
      refreshEditorObjects();
    }
  }
});

canvas.addEventListener('mousedown', (event) => {
  if (event.button !== 0 || inEditorMode || leftClickReservedForCamera(event) || !inBattlePhase()) return;
  // Un mur V2 en cours de pose prend le clic (point A, B, porte).
  if (wallPlacement) {
    confirmWallPlacement(event);
    return;
  }
  // Un batiment en cours de pose prend le clic (chantier).
  if (buildingPlacementMode) {
    confirmBuildingPlacement(event);
    return;
  }
  // Clic gauche en jeu : un ciblage en cours (sort, ralliement) prend le
  // clic ; sinon selection RTS, resolue au relachement : clic simple ou
  // rectangle selon le deplacement (voir le mousemove et le mouseup plus
  // bas). Le tir de Baliste est sur Q.
  // Sort de Heros en attente de cible (fiche : Soin).
  if (spellTargeting) {
    useSpellOnClick(event);
    return;
  }
  // Point de ralliement en attente de sa cible (fiche d'un producteur).
  if (rallyTargeting) {
    useRallyOnClick(event);
    return;
  }
  // Menu Construire ouvert (2026-11-02, demande d'Antoine) : un clic gauche
  // sur le terrain le ferme, et rien d'autre (ni selection, ni deselection).
  if (buildMenu.isOpen()) {
    buildMenu.close();
    return;
  }
  commandDrag = { startClientX: event.clientX, startClientY: event.clientY, dragging: false };
});

// pointercancel/blur : cas ou aucun mouseup/keyup n'arrive du tout (alt-tab,
// geste tactile interrompu...) — aucun tir maintenu ne doit survivre.
window.addEventListener('pointercancel', () => {
  if (buildingPlacementMode) cancelBuildingPlacement();
});
window.addEventListener('blur', () => {
  pendingRightClickOrder = false;
  cameraDrag = null;
  cancelCommandDrag();
  cancelEditorPointer();
  if (buildingPlacementMode) cancelBuildingPlacement();
});

canvas.addEventListener('mousedown', (event) => {
  // transformDragging : le clic sert a saisir une poignee du gizmo
  // TransformControls (voir plus haut) — ne pas interferer avec la
  // selection/le placement/le deplacement normal de l'editeur pendant ce
  // temps (le navigateur livre 'pointerdown' avant 'mousedown' pour un
  // meme clic, ce flag est donc deja a jour ici, voir son commentaire).
  if (event.button !== 0 || !inEditorMode || leftClickReservedForCamera(event) || transformDragging) return;
  if (tryStartRingRotate(event)) return;
  handleEditorClick(event);
});

window.addEventListener('mouseup', (event) => {
  if (event.button === 2) {
    // Fin d'un geste camera (rotation ou pan), sinon clic droit seul relache
    // (prototype RTS) : attaque ou deplacement, au point de relachement.
    const pending = pendingRightClickOrder;
    pendingRightClickOrder = false;
    if (cameraDrag !== null) cameraDrag = null;
    else if (pending && !(event.buttons & 1)) issueRightClickOrder(event);
  }
  // Le pan exige les deux boutons : relacher le gauche y met fin.
  if (event.button === 0 && cameraDrag === 'pan') cameraDrag = null;
});

// Clic gauche relache en jeu (selection RTS) : clic simple sous
// le seuil, rectangle de selection au-dela — un vrai glisser ne produit
// jamais de clic. Abandonne si la bataille s'est terminee entre-temps.
window.addEventListener('mouseup', (event) => {
  if (event.button !== 0 || !commandDrag) return;
  const drag = commandDrag;
  cancelCommandDrag();
  if (!inBattlePhase()) return;
  if (drag.dragging) selectBattleUnitsInRect(selectionBox.toRect(drag.startClientX, drag.startClientY, event.clientX, event.clientY));
  else resolveBattleSelectionClick(event);
});

window.addEventListener('mousemove', (event) => {
  if (!commandDrag) return;
  if (!commandDrag.dragging) {
    const moved = Math.hypot(event.clientX - commandDrag.startClientX, event.clientY - commandDrag.startClientY);
    if (moved < UNIT_DRAG_THRESHOLD_PX) return;
    commandDrag.dragging = true;
    selectionBox.show();
  }
  selectionBox.update(commandDrag.startClientX, commandDrag.startClientY, event.clientX, event.clientY);
});

// Derniere position du curseur, lue par aimAtPointer (visee de la Baliste).
window.addEventListener('mousemove', (event) => {
  lastPointerClient = { x: event.clientX, y: event.clientY };
});

window.addEventListener('mousemove', (event) => {
  if (!inEditorMode || !editorState) return;
  if (editorState.tool.type === 'select') {
    updateEditorBallistaMovePreview(event);
    updateEditorFeatureMovePreview(event);
    return;
  }
  setRaycasterFromEvent(event);
  // Pinceaux de relief : meme pointage que le trait (terrain de son debut,
  // prolonge dans le vide) ; l'apercu suit le curseur hors de la carte.
  if (!(editorState.tool.type === 'relief-brush' || editorState.tool.type === 'paint-surface' || editorState.tool.type === 'forest-brush' || editorState.tool.type === 'cell-relief' ? pickReliefPoint() : intersectTerrain(raycaster.ray, groundHit))) return;
  updateEditorGhost(groundHit.x, groundHit.z);
});

/** Baliste selectionnee, outil selection : apercu (vert/rouge) des cases de
 *  placement 3×3 ou un clic au sol la deplacerait — meme regle que le clic
 *  (EditorState.canMoveBallistaTo : geometrie + territoire joueur). Rien si
 *  le curseur vise un objet, qu'un clic selectionnerait au lieu de deplacer. */
/** Apercu du Depart Survie centre sur `target` (deja cale) : emprise 3 × 3
 *  de la Baliste et emprise reservee du camp de depart (2026-11-04), vertes
 *  ou rouges selon EditorState.canMoveBallistaTo (toute l'emprise). */
function buildStartPreview(target: { x: number; z: number }): THREE.Group {
  const valid = editorState?.canMoveBallistaTo(target.x, target.z) ?? false;
  const cornerX = Math.round(target.x - BALLISTA_PLACEMENT_TILES / 2);
  const cornerZ = Math.round(target.z - BALLISTA_PLACEMENT_TILES / 2);
  const group = new THREE.Group();
  for (let dz = 0; dz < BALLISTA_PLACEMENT_TILES; dz++) {
    for (let dx = 0; dx < BALLISTA_PLACEMENT_TILES; dx++) group.add(buildCellPreview(cornerX + dx, cornerZ + dz, valid));
  }
  const layout = editorState?.startingBaseLayoutFor(target.x, target.z) ?? null;
  if (layout) {
    const r = layout.reserved;
    const plane = new THREE.Mesh(new THREE.CircleGeometry(r.radius, 48), new THREE.MeshBasicMaterial({ color: valid ? 0x3ddc84 : 0xff5a4e, transparent: true, opacity: 0.18, depthWrite: false }));
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(r.x, surfaceY(target.x, target.z) + 0.07, r.z);
    group.add(plane, reservedOutline(r, valid ? 0x3ddc84 : 0xff5a4e));
    // Enceinte et porte a la position visee (plus posees depuis le 2026-12-05 : STARTING_BASE_WALLS_BUILT).
    for (const line of STARTING_BASE_WALLS_BUILT ? layout.walls : []) {
      const type = getWallType(line.type);
      for (const [i, s] of segmentWallLine(line, type.segmentLength).entries()) {
        const ghost = buildWallPieceView(s, line.gates?.includes(i) === true);
        tintWallGhost(ghost, valid);
        group.add(ghost);
      }
    }
  }
  return group;
}

/** Apercu d'un camp : sa clairiere (CAMP_CLEAR_RADIUS), verte si la pose ou
 *  le deplacement est possible (EditorState.campPlacementIssue), rouge sinon. */
function buildCampPreview(x: number, z: number, valid: boolean): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, surfaceY(x, z) + 0.06, z);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(CAMP_CLEAR_RADIUS, 48), new THREE.MeshBasicMaterial({ color: valid ? 0x3ddc84 : 0xff5a4e, transparent: true, opacity: 0.3, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2;
  const ring = new THREE.Mesh(new THREE.RingGeometry(CAMP_CLEAR_RADIUS - 0.12, CAMP_CLEAR_RADIUS, 48), new THREE.MeshBasicMaterial({ color: valid ? 0x3ddc84 : 0xff5a4e, transparent: true, opacity: 0.8, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  group.add(disc, ring);
  return group;
}

/** Element de Survie selectionne : apercu de sa destination sous le curseur
 *  (camp : clairiere verte / rouge ; tas, baril : case). */
function updateEditorFeatureMovePreview(event: MouseEvent): void {
  if (!editorState || editorState.selection?.kind !== 'feature' || event.target !== canvas) return;
  const f = editorState.selectedFeature;
  if (!f || pickEditorObjectAt(event) !== null) return;
  setRaycasterFromEvent(event);
  if (!intersectTerrain(raycaster.ray, groundHit)) return;
  const cx = Math.floor(groundHit.x) + 0.5;
  const cz = Math.floor(groundHit.z) + 0.5;
  clearEditorGhost();
  if (f.kind === 'camp') editorGhost = buildCampPreview(cx, cz, editorState.campPlacementIssue(cx, cz, f.id) === null);
  else editorGhost = buildCellPreview(Math.floor(cx), Math.floor(cz), editorState.hasCellAt(Math.floor(cx), Math.floor(cz)) && !editorState.isWaterCell(Math.floor(cx), Math.floor(cz)));
  editorGhostGroup.add(editorGhost);
}

function updateEditorBallistaMovePreview(event: MouseEvent): void {
  clearEditorGhost();
  if (!editorState || editorState.selection?.kind !== 'ballista' || event.target !== canvas) return;
  if (pickEditorObjectAt(event) !== null) return;
  setRaycasterFromEvent(event);
  if (!intersectTerrain(raycaster.ray, groundHit)) return;
  // Meme apercu que l'outil Depart Survie : Baliste et emprise du camp.
  editorGhost = buildStartPreview(snapBallistaOrigin(groundHit.x, groundHit.z));
  editorGhostGroup.add(editorGhost);
}

// Fantome de pose d'un BATIMENT (2026-08-17) — meme technique que le fantome
// de l'editeur juste au-dessus (raycast sur le sol), mais un mode
// ENTIEREMENT distinct (buildingPlacementMode, jamais inEditorMode).
window.addEventListener('mousemove', (event) => {
  if (!buildingPlacementMode) return;
  setRaycasterFromEvent(event);
  if (!intersectTerrain(raycaster.ray, groundHit)) return;
  updateBuildingPlacementGhost(groundHit.x, groundHit.z);
});

// Apercu d'un mur V2 en cours de pose (ligne A -> curseur, ou porte).
window.addEventListener('mousemove', (event) => {
  if (!wallPlacement) return;
  setRaycasterFromEvent(event);
  if (!intersectTerrain(raycaster.ray, groundHit)) return;
  updateWallPlacementGhost(groundHit.x, groundHit.z);
});

window.addEventListener('mousemove', (event) => {
  if (cameraDrag === null) return;
  // Bouton relache hors de la fenetre (aucun mouseup recu) : `event.buttons`
  // (masque des boutons ACTUELLEMENT enfonces) ne contient plus les boutons
  // du geste, il s'arrete.
  const required = cameraDrag === 'pan' ? 3 : 2;
  if ((event.buttons & required) !== required) {
    cameraDrag = null;
    return;
  }
  const dx = event.clientX - lastMouseX;
  const dy = event.clientY - lastMouseY;
  lastMouseX = event.clientX;
  lastMouseY = event.clientY;
  // Clic gauche + droit (pan, 2026-08-11, demande d'Antoine : "pouvoir
  // deplacer la camera... pour aller admirer certains details de la
  // bataille") ; Maj + clic droit : rotation/inclinaison.
  if (cameraDrag === 'pan') {
    renderer.pan(dx, dy);
  } else {
    renderer.adjustYaw(dx * CAMERA.mouseYawSensitivity);
    renderer.adjustPitch(-dy * CAMERA.mousePitchSensitivity);
    // Inclinaison choisie a la main : la molette de l'apercu ne la change plus.
    if (survivalPreview && dy !== 0) survivalPreview.autoTilt = false;
  }
});

canvas.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    // Ctrl+molette pendant un placement de batiment (2026-08-17, demande
    // explicite d'Antoine) : tourne le fantome par pas de 45° au lieu de
    // zoomer — voir rotateBuildingPlacement. Direction du signe alignee sur
    // le zoom existant (deltaY > 0 = "vers le bas/loin" -> un sens de
    // rotation constant, arbitraire mais previsible).
    if (buildingPlacementMode && event.ctrlKey) {
      rotateBuildingPlacement(Math.sign(event.deltaY));
      return;
    }
    // Editeur : Ctrl+molette tourne le decor selectionne (±15°, ±1° avec Maj)
    // au lieu de zoomer — preventDefault ci-dessus empeche aussi le zoom du
    // navigateur. Avec Maj, Windows transforme le defilement en horizontal
    // (deltaY = 0, valeur dans deltaX), d'ou le repli sur deltaX.
    if (inEditorMode && event.ctrlKey && !ringRotateDrag && editorState?.selectedObstacle) {
      const wheelDelta = event.deltaY || event.deltaX;
      if (wheelDelta !== 0) rotateSelectedObstacleBy(-Math.sign(wheelDelta) * THREE.MathUtils.degToRad(event.shiftKey ? 1 : 15));
      return;
    }
    if (survivalPreview) {
      zoomSurvivalPreview(Math.sign(event.deltaY));
      return;
    }
    renderer.adjustZoom(Math.sign(event.deltaY) * CAMERA.wheelZoomStep);
    refreshMovePreview();
  },
  { passive: false },
);

// Le menu principal s'affiche par defaut (voir constructeur de Screens) ;
// aucune bataille tant que le joueur n'a pas clique sur Jouer.
// Chargement (2026-11-18) : l'ecran se retire apres les deux premieres images (plateau rendu, shaders
// compiles) : la carte est alors prete a etre affichee et utilisee.
loadingScreen.stage('display', null);
loop.start();
await nextPaint();
await nextPaint();
loadingScreen.hide();
// Passe « batiments originaux » (2026-11-28) : petit panneau de l'apercu du camp (`batiments=atelier` : niveau
// visuel, lien vers l'atelier), lien direct vers l'Atelier de batiments (`atelier=batiments`), et lancement direct
// de la partie (`lancer=1`, pose par « Essayer dans le camp » de l'atelier). Sans ces parametres : rien.
mountAtelierPreviewPanel();
if (survivalUrl.get('atelier') === 'batiments') openBuildingWorkshop(survivalUrl.get('modele') ?? undefined, Number(survivalUrl.get('niveau')) || undefined);
else if (survivalUrl.get('lancer') === '1') startNewRun();
