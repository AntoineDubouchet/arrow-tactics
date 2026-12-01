# Architecture d'Arrow Tactics

Ce document décrit comment le code d'Arrow Tactics est organisé **aujourd'hui**.
Il a été vérifié contre le code de la branche `reprise-2026`. Le code reste la
source de vérité : en cas de doute, vérifier dans les fichiers cités.

Il ne couvre ni l'équilibrage, ni les intentions de game design, ni les
décisions futures (voir les autres documents de `docs/`).

## Sommaire

1. Vue d'ensemble et dépôt
2. Couches et règles de dépendance
3. Boucle de jeu et pas fixe
4. Le monde de simulation (`World`)
5. Entités : unités et bâtiments
6. Ciblage, déplacement, collisions, pathfinding
7. Combat, capacités et dégâts
8. Circulation des événements simulation → rendu/UI
9. Système BUILDING
10. État de run, méta-progression, réglages
11. Rendu
12. UI HTML
13. Éditeur de maps
13 bis. Atelier de personnage
13 bis A. Bâtiments d'atelier et Atelier de bâtiments (aperçu)
14. Audio
15. Points chauds techniques
16. Pièges techniques confirmés
17. Vérifier une modification

---

## 1. Vue d'ensemble et dépôt

Le dépôt a deux niveaux :

```
<racine git>/
  CLAUDE.md, docs/, .claude/
  arrow-tactics/            ← projet npm
    package.json, index.html, vite.config.ts, tsconfig.json
    src/                    ← tout le code du jeu
    public/                 ← assets statiques (models/, textures/)
    src-tauri/              ← fenêtre Windows (Tauri 2, Rust) ; target/ ignoré
```

- Toutes les commandes npm se lancent depuis `arrow-tactics/`.
- Stack : **Three.js**, **TypeScript** (mode strict, `noUncheckedIndexedAccess`),
  **Vite**. Playwright est présent en devDependency. Les versions exactes sont
  dans `arrow-tactics/package.json`.
- Scripts : `dev` (serveur Vite), `build` (`tsc --noEmit && vite build`),
  `preview`, `desktop:dev` et `desktop:build` (fenêtre Windows, ci-dessous),
  `test:sim`, `test:game` et `test` (§17).
- **Fenêtre Windows (Tauri 2, 2026-11-14)** : `src-tauri/` (Rust minimal :
  `src/lib.rs` ouvre la fenêtre, aucune commande ni plugin ;
  `tauri.conf.json` ; `capabilities/default.json` : `core:default` et
  `core:window:allow-set-cursor-grab`). Même code et mêmes assets que le
  navigateur : `desktop:dev` charge le serveur Vite (lancé en mode
  `desktop` : port 1420 imposé, distinct du 5173 du navigateur, pas d'onglet,
  `vite.config.ts`) ;
  `desktop:build` (`tauri build --no-bundle`) lance `npm run build` puis
  embarque `dist/` dans `src-tauri/target/release/arrow-tactics.exe`, sans
  installateur. Vite ne surveille jamais `src-tauri/`. Côté jeu, seul
  `ui/desktopWindow.ts` connaît Tauri (`@tauri-apps/api`), et ne fait rien
  hors de la fenêtre Windows (`isTauri()`).
- Point d'entrée : `src/main.ts`, chargé par `index.html`.

## 2. Couches et règles de dépendance

| Dossier | Rôle |
|---|---|
| `core/` | Boucle à pas fixe, petites maths, RNG à graine, calcul pur du déplacement d'unités sur la grille (`gridGroupMove.ts`), géométrie pure des murs V2 (`wallLine.ts` : découpage A → B, capsules, cases A*, aimantation, vérification de pose) |
| `config/` | Constantes de réglage, types `ObstacleDef`, format de map `MapDef`, territoire par cases (`territory.ts`), arène du Mode survie (`maps/survivalArena.ts`) |
| `data/` | Définitions déclaratives : unités, bâtiments, objets, talents, capacités, upgrades (avec quelques lookups et calculs purs) |
| `sim/` | Simulation de bataille |
| `run/` | État d'une run, méta-progression, réglages, calcul des effets de talents/upgrades, statistiques effectives du joueur (`playerUnitStats.ts`, `ballistaStats.ts`), adaptateur de la fiche d'entité (`entityInfo.ts`), expansion de map |
| `render/` | Tout ce qui touche à Three.js : caméra, plateau, silhouettes, VFX |
| `ui/` | Overlays HTML/CSS par-dessus le canvas |
| `editor/` | Éditeur de maps (état, scène, UI, historique, sérialisation) |
| `workshop/` | Atelier de personnage : outil interne de composition des unités Toon RTS (§13 bis) |
| `buildingWorkshop/` | Atelier de bâtiments : outil interne de création des bâtiments en pièces générées (§13 bis A, aperçu du 2026-11-28) |
| `audio/` | Moteur audio procédural (actuellement déconnecté, voir §14) |
| `main.ts` | Orchestration : assemble toutes les couches |

Dépendances observées dans le code :

| Dossier | Importe |
|---|---|
| `core/` | `config` (constantes de la boucle) |
| `sim/` | `config`, `core`, `data` |
| `data/` | `config` |
| `run/` | `config`, `data`, types de `sim` |
| `render/` | `config`, `core` (petites maths), `data`, types de `sim` (plus `forwardDir` et `isCommandable`) |
| `ui/` | `config`, `core`, `data`, `run` (calculs d'affichage), `render`, types de `sim` |
| `editor/` | `config`, `data` (catalogue des unités), `render` (fabriques de meshes), types de `sim` |
| `workshop/` | `three` (et ses addons), `data/units` (noms des unités), `render/toonUnitRig` (matériau teinté, textures, presets fixes) |
| `buildingWorkshop/` | `three` (et ses addons : `OrbitControls`, `TransformControls`), `data/buildingModels` (format), `render/buildingKit` (constructeur), `render/buildingAtelier` (modèles du dépôt, essai), `editor/history` (annuler / rétablir) |
| `audio/` | `run/userSettings` |
| `main.ts` | tout, dont `core/gridGroupMove.ts` pour le déplacement d'unités de l'éditeur, et `core/wallLine.ts` pour la pose des murs (jeu et éditeur) |

Règle forte, vérifiée : **`sim/` n'importe jamais `three`, `render/`, `ui/`,
`editor/` ni `audio/`**. Elle n'accède ni au DOM, ni à `localStorage`, ni à
`Math.random`. Il en va de même pour `config/` et `data/`. C'est ce qui rend la
simulation exécutable sans navigateur (scripts Node ponctuels).

## 3. Boucle de jeu et pas fixe

`core/loop.ts` implémente une boucle à accumulateur :

- `onStep(SIM_STEP)` est appelé 0 à 8 fois par frame (`SIM_STEP = 1/SIM_HZ`,
  30 Hz). Au-delà de 8 pas, l'accumulateur est remis à zéro pour éviter la
  « spirale de la mort ».
- `onRender(alpha)` est appelé une fois par frame, avec `alpha` = fraction
  du pas suivant, pour interpoler l'affichage.
- `realDelta` est plafonné par `MAX_FRAME_DELTA` (0,25 s) : une longue image
  (chargement, compilation de shaders) ne fait jamais rattraper le temps.
  Depuis le 2026-11-19, un intervalle négatif compte pour zéro et l'horloge
  ne recule jamais : l'horodatage d'une image (`requestAnimationFrame`)
  peut précéder l'heure prise par `start()` (`performance.now()`) après un
  long travail du fil principal ; l'accumulateur devenait alors négatif et
  la partie restait figée quelques pas après sa reprise
  (`tests/sim/boucle-horloge.mts`). `start()` remet l'horloge à l'instant
  présent : `launchNewRun` s'en sert au retrait de l'écran de chargement.
- `timeScale` multiplie le temps accumulé : `0` = pause (aucun tick de
  simulation, le rendu continue), `2` = vitesse ×2.

Dans `main.ts` (`new Loop(...)`) :

- **`onStep(dt)`** : `world.step(dt)`, puis tir AUTO de chaque Baliste du joueur qui n'est pas reprise
  en main (`attemptBallistaAutoFire`, cible et point anticipé par `sim/ballistaAuto.ts`) ; Q tire la
  Baliste en manuel (`manualBallistaId`). Les deux passent par `fireBallistaAt` et la recharge de la
  Baliste qui tire (`World.fireArrowVolley(…, shooterId)`, recharges par id dans `sim/playerArrow.ts`,
  2026-12-01). Engins : celui de la Baliste de départ (`ballistaPlatform`) et ceux des Balistes
  construites (`render/ballista.ts`, `attachBallistaEngine`, gardés dans la racine de leur vue). Puis
  lecture des événements du tick (§8).
- **`onRender(alpha)`** : synchronisation des vues avec la simulation
  (interpolation `prevX/prevZ → x/z`), animations et VFX en temps réel
  (`realDt`), puis `renderer.render()`.

Les minuteurs de **gameplay** vivent dans la simulation (temps simulé). Les
animations et VFX utilisent le temps réel. Une pause gèle donc le gameplay
sans figer l'affichage.

## 4. Le monde de simulation (`World`)

`sim/world.ts`, classe `World` :

- `entities` : toutes les entités de la bataille. Une entité n'est **jamais
  retirée** du tableau : à sa mort, `alive` passe à `false`. `getById(id)` est
  un lookup O(1) via un index alimenté au spawn.
- `obstacles`, `boardWidth`, `boardHeight` : la géométrie de la carte chargée.
- Une RNG à graine (`core/rng.ts`, `seed` exposée pour le debug).
- L'état persistant entre deux ticks : `blasts` (projectiles de zone),
  `playerArrow` (cooldown et vols de la flèche du joueur). Les zones
  persistantes (`iceNovaZones`) et les projectiles d'ombre
  (`shadowProjectiles`) ont été retirés le 2026-11-04 avec les parchemins
  de bataille (`DESIGN_DECISIONS.md` G40).

Ordre de `World.step(dt)` :

```
prevX/prevZ ← x/z
targetingSystem → abilitySystem → movementSystem → combatSystem
→ zones persistantes → flèche du joueur → projectiles d'ombre
→ buildingProductionSystem → deathSystem → libération des emprises de bâtiments morts
→ renforts ennemis (stepEnemyReinforcements)
tick++, time += dt
```

`abilitySystem` passe avant `movementSystem` : une ruée en cours contrôle seule
la position de son entité pendant le tick.

**`setMap(map)`** :

- ne garde que les objets de la carte qui bloquent (`isBlockingMapObstacle`,
  `config/constants.ts` : seuls les « Obstacles / structures » de
  `BLOCKING_STRUCTURE_MODELS`) ; tout décor est exclu de la simulation mais
  reste rendu, à la hauteur de la surface sous son point d'ancrage
  (`buildObstacleMesh`, jamais stockée). Les obstacles synthétiques ajoutés
  ensuite (trous, falaises, emprises de bâtiments et de la Baliste) bloquent
  toujours : les systèmes qui lisent `World.obstacles` ne filtrent plus rien ;
- dérive des dimensions symétriques à partir des cellules de terrain
  (`resolveMapCells`, `computeMapCellBounds`, `config/mapDef.ts`) ;
- transforme chaque cellule absente en obstacle « vide » synthétique. Un trou
  dans la carte bloque ainsi exactement comme un rocher, sans que mouvement,
  ligne de tir ou pathfinding connaissent la notion de cellule ;
- relief (`MapDef.elevationCells`, voir §6) : ajoute une **falaise** par arête
  infranchissable entre deux cases existantes (`computeCliffObstacles`,
  `config/terrainElevation.ts`). Carte plate : aucune falaise, liste
  d'obstacles identique à avant le relief.

**`clear(seed?)`** réinitialise l'état de bataille (entités, projectiles,
événements, temps, RNG). Il ne change pas la carte chargée.

**Déterminisme** : la simulation n'utilise que sa RNG à graine
(`core/rng.ts` ne tire au hasard que la graine). Une bataille est reproductible
à graine **et** entrées du joueur identiques. Les actions du joueur sont
injectées par `main.ts` entre deux ticks, et il n'existe pas de mécanisme
d'enregistrement ou de rejeu.

## 5. Entités : unités et bâtiments

Une seule forme, `Entity` (`sim/entity.ts`), sert aux unités **et** aux
bâtiments. Elle regroupe :

- position et position précédente (pour l'interpolation), PV, `alive` ;
- `stats` : copie modifiable de `UnitStats`, éventuellement patchée au spawn ;
- l'état de ciblage et de déplacement (cible, chemin, anti-blocage) ;
- les capacités (`abilityCooldowns`, `dash`, `cast`) et les statuts
  (`rootTimer`, `tauntTimer`, `shield`) ;
- les drapeaux de bâtiment (`isBuilding`, `countsForDefeat`,
  `footprintObstacle`, champs de production).

**`World.spawn(unitId, team, x, z, hp?, statOverrides?, abilityDamageBonus?, tauntShieldBonus?)`**
crée une unité depuis `data/units.ts`, avec `stats = { ...def.stats,
...statOverrides }`. Les bonus (talents, améliorations de Forge de la run,
renforcement des ennemis par vague) sont calculés hors de la simulation. Ils arrivent sous
forme de nombres finaux : la simulation ne sait jamais *pourquoi* une stat
diffère de la base.

- Pour une unité du joueur, ces trois paramètres viennent de
  `run/playerUnitStats.ts` (§10, `computePlayerUnitStats`), à chaque site
  d'apparition : lancement, « Tester le scénario », production des
  bâtiments ; et sont **réappliqués** aux unités présentes quand la
  progression de la run change (`World.applyUnitStats`, PV à la même
  fraction ; 2026-11-05).
- Pour un ennemi, `main.ts` les calcule à partir de
  `computeEnemyUnitUpgradeEffects` (`run/enemyWaveEffects.ts`).

Les capacités d'une unité sont lues à chaque tick via
`getUnit(e.unitId).abilities` (`sim/systems/abilities.ts`). Les bâtiments
sont explicitement exclus de cette boucle, puisque leur `unitId` n'existe pas
dans `data/units.ts`.

**`World.spawnBuilding(...)`** crée un bâtiment depuis une `BuildingDef` :
voir §9.

## 6. Ciblage, déplacement, collisions, pathfinding

- **Ciblage** (`sim/systems/targeting.ts`) :
  - une cible verrouillée est conservée tant qu'elle reste valide, et une
    provocation (`tauntTimer`) la force en priorité ;
  - balayage direct par camp, avec une grille spatiale (`sim/spatialGrid.ts`)
    au-delà d'un seuil d'entités vivantes ;
  - un bâtiment a une portée d'aggro nulle : ce système ne lui donne jamais
    de cible, mais il est ciblable. Les bâtiments défensifs (Tour) ont leur
    propre ciblage, voir §9.
- **Déplacement** (`sim/systems/movement.ts`) :
  - les bâtiments sont filtrés une seule fois en tête de système ;
  - pour une cible verrouillée : ligne directe si elle est dégagée, sinon un
    chemin A* en cache (recalculé si la cible change de case) ;
  - sans cible (« marche neutre ») : évitement local, avec un repli A* si la
    progression stagne ;
  - puis séparation entre corps (directe ou par grille), collision avec les
    obstacles (`resolveObstacleCollisions`) et limites du plateau ;
  - un `Root` bloque le mouvement, mais pas l'attaque.
  - un ordre `move` marqué `exact` (`sim/orders.ts`) arrive au point près :
    `followMoveOrder` pose l'unité sur sa destination quand le reste du
    trajet tient dans un sous-pas. Plus aucun appelant dans `main.ts` depuis
    le retrait du pas d'ouverture (2026-11-05, G41) ; primitive conservée.
- **Pathfinding** (`sim/pathfinding.ts`) : grille par case reconstruite à
  chaque appel du système de déplacement, A* en 8 directions sans couper les
  coins, et repli sur la case libre la plus proche si la case visée est
  bloquée. Le relief y ajoute des **arêtes bloquées** (`PathGrid.edges`, un
  masque de 4 bits par case) : un obstacle `terrainCliff` ne bloque aucune
  case, seulement le passage entre ses deux voisines ; une diagonale exige
  les quatre arêtes autour du coin franchi libres.
- **Relief 2.5D** (`config/terrainElevation.ts`, module pur partagé par
  `sim/`, `render/` et `editor/`) :
  - données : `MapDef.elevationCells`, liste **sparse** `{x, z, level,
    slope?}` (case absente = plate au niveau 0) ; niveaux 0 à
    `TERRAIN_LEVEL_MAX` (3, limite unique : sculpture, validation du
    chargement, plan de pointage), `TERRAIN_ELEVATION_STEP` = 0,5 case ; une pente
    monte de `level` à `level + 1` : cardinale (`slope` N / E / S / W, N = −Z)
    ou de **coin** (`slope` NE / NW / SE / SW : seul ce coin est haut) ;
    hauteurs des 4 coins (NW, NE, SW, SE) = `cornerHeightsOf`, seule source de
    vérité géométrique ;
  - triangulation (`cellTriangles`) : diagonale NE ↔ SW, sauf pente de coin
    haut NW / SE (NW ↔ SE), pour relier le coin extérieur bas au coin
    intérieur haut. `heightAt` interpole dans le triangle qui contient le
    point (`surfaceHeightInCell`), jamais en bilinéaire : la hauteur gameplay
    est exactement le mesh (vérifié par rayons verticaux, écart < 1e-15) ;
  - coins intérieurs (`slope` NEi / NWi / SEi / SWi : trois coins hauts, un
    seul bas, qui donne son nom) : nécessaires au creux d'un contour concave ;
    diagonale par le coin « différent », comme les coins extérieurs ;
  - `classifyCellFromCornerLevels` : forme d'une case d'après les niveaux de
    ses 4 coins (plate, cardinale, coin, coin intérieur, ou « selle ») —
    inverse exact de `cornerHeightsOf` sur les 12 formes ;
  - sculpture : source de vérité = **hauteur logique de chaque case**
    (`ReliefLogic`, en niveaux, 0 par défaut). `sculptRelief(ctx, painted,
    delta)` ajoute ou retire une couche aux cases peintes (une fois par
    trait, bornée 0..2, mesurée sur le début du trait) : ±1 est un inverse
    exact. La surface est le **rendu canonique** `renderReliefLogic(logic,
    cells)`, qui ne dépend que des couches et des cases existantes : (1)
    régions de même hauteur (4-connexité), profondeur depuis le vide (bord,
    trou) ; (2) chaque sommet prend la hauteur de la case la plus
    prioritaire qui le touche (profondeur, puis hauteur) — une région
    enclavée garde son plat, les transitions vont dans celle qui l'entoure,
    butte comme creux ; (3) écart de plus d'un niveau : les sommets les
    moins prioritaires sont rapprochés (deux anneaux) ; selle : la paire la
    moins prioritaire s'aligne (liaison diagonale). Le vide n'impose rien
    (face verticale au bord). Seules les cases dont le rendu change sont
    réécrites ; une case verrouillée rend `blocked` ; le vide (hors carte,
    trou) n'impose rien et ne reçoit jamais de donnée. Pur, déterministe ;
  - couches au chargement : `deriveReliefLogic(field, cells)` (niveau d'une
    case plate, bas d'une pente), corrigé par `MapDef.reliefLogic` (seules
    les cases dont la couche diffère de cette déduction — sous les pentes
    d'un creux, autour d'un sommet 2) ;
  - pinceau : `ReliefBrushSize` (1 ou 4), `reliefBrushOrigin`,
    `reliefBrushCore` (cœur logique : 1 case ou 2 × 2). Éditeur :
    `renderedRelief` (rendu en cache),
    `reliefStrokeStart`, `reliefBrushPlan` / `reliefBrushPlanAt` (cœur
    coupé aux cases de terrain existantes, aperçu, niveaux, refus, limites : source unique de
    l'aperçu et de la pose), `applyReliefCells`, `setReliefLogic`,
    `reliefLogicEntries` (export) ; les instantanés d'historique incluent
    les couches. Trait `ReliefStroke` dans `main.ts` (début figé, taille,
    tampons interpolés, tampon refusé ignoré, relief appliqué en direct,
    pointage sur le terrain de départ via `intersectTerrain(ray, target,
    field)`, une entrée d'historique au relâchement) ;
  - `TerrainHeightField` (`resolveMapHeightField(map)`, en cache par
    tableau) : hauteurs des 4 coins d'une case, `heightAt(x, z)` (linéaire
    sur une pente), `edgeMatches` (même hauteur aux deux extrémités de
    l'arête commune = passage à pied), `flatLevelOver` (emprise plate à un
    seul niveau) ;
  - simulation : la seule connaissance du relief est la liste de falaises
    injectée par `World.setMap`. Une falaise est une arête dont les profils
    ne se raccordent pas (`edgeProfile` / `edgeMatches` : hauteurs des deux
    cases aux deux extrémités de l'arête, dérivées des coins NW, NE, SW, SE ;
    aucune règle propre aux « côtés de pente » : plat ↔ plat, plat ↔ pente
    et pente ↔ pente suivent le même test, deux pentes parallèles se
    raccordent). Ce sont des obstacles **sans épaisseur** (`kind: 'rock'`,
    `terrainCliff: true`, `blocksShots: false`) posés sur la partie de
    l'arête où l'écart atteint `SLOPE_SIDE_BLOCK_THRESHOLD` (un quart de niveau :
    rien au pied d'un flanc de pente, où l'écart est nul), fusionnés par
    ligne : collision cercle / segment exacte (une pente d'une case garde
    toute sa largeur, soit le diamètre d'un Fantassin), trajets
    (`findBlockingObstacle`, contournement local, A* qui bloque l'arête
    entière), ruée de Charge. La **ligne de tir reste 2D** (falaise ignorée
    par `findBlockingObstacle(..., forShot)`), et aucun système de combat ne
    lit la hauteur ;
  - corps à corps (`isMeleeAttack`, seul point de décision : `attackRange` ≤
    `MELEE_CONTACT_RANGE`, 1,5 case, `config/constants.ts`) : `combatSystem` ne frappe jamais à travers une falaise
    (`crossesTerrainCliff`, mêmes segments) et `movementSystem`
    (`isEngaged`) ne considère pas une unité de corps à corps comme
    engagée dans ce cas : elle continue de chercher une rampe ;
  - ligne droite ou A* (`followMoveOrder`, `pursueTargetWithPathfinding`) :
    pour les falaises seulement, le test tient compte du **corps**
    (`bodyPathNearTerrainCliff`, rayon moins 0,05) : une ligne entre centres
    qui frôle le bout d'un mur de flanc passe par l'A* (centres de case)
    au lieu de buter dessus. Une unité au contact d'une autre au début du
    tick (`touchingEntityIds`) garde le test entre centres, comme avant le
    relief : sinon deux unités côte à côte devant une rampe d'une case
    visent le même point de passage et se bloquent ;
  - production (`buildingProduction.ts`) : une case libre séparée de
    l'emprise par une falaise n'est jamais choisie ;
  - la simulation reste en 2D (x, z) : la hauteur d'une unité n'existe que
    dans le rendu.
- **Géométrie** (`sim/geometry.ts`) :
  - `obstacleBounds` (`config/constants.ts`) donne le rectangle exact d'un
    obstacle. Cette fonction pure vit dans `config/`, à côté
    d'`obstacleCenter`, parce qu'elle est partagée par la simulation,
    l'éditeur (validation de la Baliste) et `main.ts`. L'éditeur ne dépend
    donc toujours de `sim/` que pour des types ;
  - `obstacleCenter` (`config/constants.ts`) préfère la position libre
    `x`/`z` à l'ancien coin de grille `cornerX`/`cornerZ` ;
  - `findBlockingObstacle` teste la ligne de tir (méthode des tranches), avec
    un paramètre `ignore` pour exclure l'emprise de la cible elle-même ;
  - **index spatial** (2026-11-18, grand monde) : `boundsInBox(bounds, …)`
    rend, en ordre croissant, les indices des bornes qui coupent un
    rectangle (seaux de 4 cases, en cache par référence de tableau, comme
    `getObstacleBoundsList` ; une borne inversée, comme la borne rétrécie
    d'une falaise d'épaisseur nulle, compte pour son intervalle remis dans
    l'ordre). Utilisé au-delà de 1 024 obstacles seulement
    (`BOUNDS_INDEX_MIN` : la carte de référence garde le parcours complet)
    par `findBlockingObstacle`, `crossesTerrainCliff`,
    `bodyPathNearTerrainCliff`, `bodyFitsAt` (`sim/workStand.ts`) et, dans
    `sim/systems/movement.ts`, `resolveObstacleCollisions` (candidats à
    r + 2 cases ; au-delà de 2 cases de poussée cumulée, parcours complet du
    reste), `findSteeringPoint` et `sideBlockedByObstacle`. Mêmes
    obstacles, même ordre : même résultat qu'un parcours complet (vérifié
    par `tests/sim/grande-carte.mts`). Sans lui, ~35 000 obstacles
    coûtaient ~25 s de simulation pour 3 s de jeu.
  - **le long d'un segment** (2026-11-19, KI-81) : `boundsNearSegment(bounds,
    ax, az, bx, bz, pad)` ne parcourt que les seaux traversés par la bande du
    segment élargie de `pad` (au lieu de tout son rectangle) ; sur-ensemble
    trié des bornes que le segment peut toucher : même premier obstacle,
    mêmes obstacles bloquants. Utilisé par `findBlockingObstacle`,
    `crossesTerrainCliff`, `bodyPathNearTerrainCliff` et la première requête
    de `findSteeringPoint`. Un ordre lointain refaisait, par unité et par
    sous-pas, le test de ligne droite sur des milliers d'obstacles.

### Arbres bloquants, marche des vagues (2026-11-02)

- `World.setMap` ajoute un obstacle synthétique `terrainResource` (ex-
  `terrainTree`, 2026-11-03 : arbres ET gros gisements de pierre et d'or)
  par rangée de cases de source (`config/resourceNodes.ts`,
  `resourceNodeCellKeys` / `resourceNodeCells` : cases dont le centre est
  dans l'emprise ; `World.resourceCells` = sources debout) :
  collision et trajets, jamais les tirs. La même règle refuse la pose
  (`main.ts`, `buildingPlacementWorld`). Vide hors carte, eau et arbres
  passent par une seule fusion par rangée (`rowSpanObstacles`, KI-40).
- `sim/pathfinding.ts` : A* à tas binaire (même ordre que l'ancien tableau
  trié : f puis rang d'insertion, chemins identiques, mesuré), grilles en
  cache par référence de tableau d'obstacles (`cachedPathGrid`),
  accessibilité par inondation (`reachableTiles`). Depuis le 2026-11-19
  (KI-81) : tableaux de recherche réutilisés d'une recherche à l'autre
  (estampille par recherche, un jeu par module) et tas à tableaux plats ;
  heuristique euclidienne et ordre inchangés, chemins identiques (vérifié
  par `tests/sim/deplacement-groupe.mts` contre une copie de l'ancien
  algorithme). `pathSearchStats.expanded` compte les cases développées.
- `World.assaultGoal` (posé par `main.ts` en Survie : la Baliste) : un
  ennemi en assaut sans cible marche vers ce point
  (`sim/systems/movement.ts`, `marchToGoal`) sur le terrain seul
  (`terrainObstacles` : sans emprises de bâtiments). Un chemin en cache est
  recalculé dès qu'une de ses cases devient bloquée ; la tolérance d'un
  point de cheminement grandit avec le rayon au-delà de 0,5.
- Renforts (`sim/systems/enemyReinforcements.ts`) : seules les cases reliées
  au but comptent ; zones candidates fournies par `main.ts`
  (`waveSpawnZones`, `config/maps/proceduralSurvival.ts` : anneaux de plus en
  plus larges autour du camp ; `ringSpawnSectors`, l'ancien anneau unique,
  n'est plus appelé). **Apparition en zone jamais explorée** (2026-11-20) :
  `EnemyReinforcementPlan.unexploredOnly` ; `World` passe le prédicat
  `neverExplored` (mémoire d'exploration `sim/exploration.ts`,
  `ExplorationGrid` : disques de vision des entités vivantes du joueur
  marqués à chaque pas quand leur case change, `World.exploreDisc` pour les
  abords du camp, marge `WAVE_SPAWN_UNEXPLORED_MARGIN`), appliqué case par
  case au pas de l'apparition ; groupe sans case admissible : rien, nouvel
  essai `BLOCKED_GROUP_RETRY_TICKS` plus tard. La simulation ne lit jamais
  le brouillard du rendu. Couronne devinée du lancement (2026-11-28) :
  `FogOfWar.showDisc` (`render/fogOfWar.ts`, rayon exploré +
  `FOG_GUESSED_EXTRA`) ne marque que l'ensemble AFFICHÉ (`known`, texture),
  jamais `state` : `isExplored` / `isVisible`, la minimap et la mémoire de
  la simulation l'ignorent ; `isShown` (affiché comme connu) ne sert qu'à la
  révélation du décor instancié (`main.ts`). Diagnostics du pas : `World.pathFailures`,
  `World.blockedReinforcementGroup`, écrits en console par `main.ts`.
- Générateur (`config/maps/proceduralSurvival.ts`, `shapeForests`) :
  goulets, poches et couloirs sur une grille typée ; règles de pas lues sur
  le relief généré (depuis le 2026-11-18 : `passE` / `passS`, arêtes
  raccordées, exactement `edgeMatches` de `config/terrainElevation.ts`) ;
  la connexité réelle est vérifiée en test avec la grille de la simulation.
  Modules de la génération « monde naturel » (2026-11-18, G55, purs et
  déterministes, sans RNG) : `proceduralNoise.ts` (bruits et quantiles,
  déplacés de `proceduralSurvival.ts`), paliers de richesse (G56 : `survivalRichness`,
  `richnessQuery`, lus par `main.ts`, `editor/editorUI.ts` et `editor/mapSerializer.ts`),
  `proceduralRelief.ts`
  (`generateRelief` : massifs, morphologie, sommets doux ou falaise,
  formes de case par `classifyCellFromCornerLevels`, accès des plateaux),
  `proceduralPaths.ts` (`createRouter` : A* 8 directions sans couper un
  coin ni franchir une falaise, `carvePath`, `corridorLinks` : graphe de
  Gabriel + arbre couvrant). `proceduralSurvival.ts` orchestre : relief,
  mares, champ des forêts, couloirs, arbres, gisements, tas, camps, liens
  des camps, or proche ; les arbres ne sont écrits dans `obstacles` qu'à la
  fin. Depuis le 2026-11-18,
  les goulets ne réexaminent que les cases dont le voisinage 3 × 3 a changé
  (`dirty`, mêmes décisions dans le même ordre) et les zigzags passent par
  des grilles typées : mêmes cartes, génération de référence ~0,1–0,3 s
  (0,3–0,5 s avant), grand monde ~2 s (9,6 s avant).
- **Taille du monde** (2026-11-18, ×20 validé par Antoine, G55) : `generateSurvivalMap(seed,
  { area })`, `survivalWorldDims(area)` (rayon 46,5 × √aire arrondi à la
  demi-case, côté 2 × ⌈rayon + 1,5⌉, aire bornée à [1 ; 32]). `grow` (cases
  ajoutées au rayon) étend les anneaux de tirage ; `ringScale` multiplie
  les nombres et les tentatives (1 exactement à l'aire 1).
  `outerCampCount` / `searchNear` (camps lointains, spirale à angle d'or).
  (`regionalForestShift` retiré le 2026-11-18 : champ boisé des règles
  « monde naturel ».)
  `MapDef.generator.area` n'est écrit qu'au-delà de 1 (absent = 1 : le
  générateur garde 1 par défaut). `main.ts` lit `?worldArea`
  (`survivalWorldArea`) pour toutes les runs de la page ; absent :
  `SURVIVAL_STANDARD_AREA` (20, format standard depuis le 2026-11-19, G55),
  aussi valeur initiale du champ « Surface × » de l'éditeur.
- **Génération et chargement visibles** (2026-11-19) :
  - `generateSurvivalMap` accepte `onStep` (étapes `SURVIVAL_GEN_STEPS`, sans
    effet sur la carte) ;
  - `run/survivalWorld.ts` : `survivalWorldMap` (carte jouée : génération,
    camps, camp de départ ; déplacée de `main.ts`) et
    `generateSurvivalWorld`, qui la calcule dans un Worker
    (`run/survivalWorld.worker.ts`, même code, aucun DOM ni three) et
    renvoie la progression pondérée ; repli sur le fil principal si le
    Worker est refusé ;
  - `render/board.ts` : `BoardOptions.onProgress` (sol morceau par morceau,
    `ChunkedTerrainView.rebuildWithProgress`, décors par paquets de 256 ;
    même plateau qu'avant) ;
  - `ui/loadingScreen.ts` : `LoadingScreen` (étapes pondérées, attente
    animée, erreur avec action, trace `log` lue par les tests via
    `window.arrowLoading`), `nextPaint`, `paintSlicer` ; balisage et
    styles dans `index.html` ;
  - `main.ts` : ouverture sans monde (modèles, plateau de `MENU_MAP`, petit disque
    vierge jamais joué ; classe `no-world` du body tant que cette carte est en place),
    `launchNewRun` / `prepareNewRun` (un lancement à la fois ; génération au
    premier lancement puis à chaque run suivante ; `worldRequest` : le résultat
    d'une préparation plus ancienne n'est jamais appliqué), aperçu de
    l'éditeur ; `sceneRenderHeld` suspend le rendu de la scène pendant un
    chargement jusqu'à l'étape « Préparation de l'affichage » (aucune image
    d'un état intermédiaire) ; `launchNewRun` garde la partie en pause
    (`loop.timeScale = 0`) jusqu'au retrait de l'écran, puis relance la boucle
    (`loop.stop()` / `loop.start()` : horloge remise à l'instant du retrait)
    et la reprend (tick 0 à la première image jouable) ;
    `InstancedDecor.exposeForShaderWarmup` fait compiler,
    derrière l'écran, les shaders des décors encore cachés par le
    brouillard ; depuis le 2026-11-19 (KI-81),
    `Renderer.compileHiddenShaders` prépare en plus le programme de chaque
    matériau de la scène, objets cachés compris (camps, unités),
    pour la cible de la passe du brouillard (`FogOfWarPass.sceneTarget` :
    sortie linéaire), par `WebGLRenderer.compileAsync`. Objets qui
    n'existent qu'en cours de partie : pendant cette préparation, un
    carreau de Baliste caché (`PlayerArrowView.exposeForShaderWarmup`) et
    une vue de butin cachée construite comme un vrai butin
    (`ItemDropViews.exposeForShaderWarmup`) sont posés puis retirés (rendu
    seulement, rien dans la simulation). Depuis le 2026-11-29, une Maison
    d'atelier en chantier cachée (`main.ts`, `exposeConstructionForShaderWarmup` :
    vraie `BuildingView`, `setConstruction`) prépare la variante translucide du
    matériau des bâtiments d'atelier. Un autre objet créé plus tard et de
    matériau inédit compilerait encore à son premier affichage.

### Héros : mana et sorts (2026-11-02)

- Données : `data/heroes.ts` (`HeroDef` : unité, modèle et portrait, mana,
  rayon de vision facultatif `visionRadiusTiles`, sorts, équipement de
  départ ; `heroKit` résout mana, vision (défaut `VISION_RADIUS.hero`) et
  sorts) et `data/spells.ts` (`SpellDef`). `World.spawnHero` reçoit le kit
  résolu et le copie dans `Entity.hero` (`heroId`, `mana`, `maxMana`,
  `manaRegen`, `visionRadius`, `spells`, `spellCast`) : la simulation ne
  relit jamais `HEROES`. Vision (2026-11-20) : `sim/vision.ts`
  (`visionRadiusOf`) lit `Entity.hero.visionRadius` ; le brouillard du rendu
  passe par la même fonction (`visionSources`, `main.ts`).
- Ordre `cast` (`sim/orders.ts`) : ordre de travail (ni ciblage ni
  combat), validé à l'application (sort connu, mana — en comptant celui
  d'une incantation en cours, rendu par ce nouvel ordre —, cible alliée
  vivante ;
  refus `no-mana` / `invalid-target`). `workGoal` mène le Héros à portée ;
  `heroWorkSystem` lance l'incantation (`startSpell` : mana retenu,
  `Entity.cast.heal`).
- Ordre d'un pas : commandes → `interruptHeroSpells` (ordre changé, mort,
  Provocation, cible morte : annulation, mana rendu) → `abilitySystem`
  (avance l'incantation, donne le soin, événement `heal` / `heal-lost`) →
  `heroSpellSystem` (fin du sort, mana rendu si perdu, Garde ;
  régénération du mana) → déplacement → travail. Événements
  `spellStart` / `spellCancel` / `spellEnd` (`HeroEvent`).
- Rendu et UI : `render/spellCastVfx.ts` (cercle au sol, lu sur
  `Entity.cast`), rôle `cast` du Héros (`render/toonUnitRig.ts`),
  `ui/heroHud.ts` (portrait `render/toonThumbnail.ts`,
  `toonUnitPortrait` ; barre d'action, touches 1 à 6 via
  `heroActionShortcutSlot` — le nom `inventoryShortcutSlot` écrit ici
  jusqu'au 2026-11-20 n'existait plus dans le code ; sort actif :
  `HeroHudState.spells[].active`, calculé dans `main.ts` depuis
  `spellCast` et `whirlwind`, classe `hero-action-slot--active`),
  `ui/keyHighlight.ts` (2026-11-20 : surbrillance des boutons dont le
  raccourci est tenu, classe `hud-key-held`, suivie par
  `KeyboardEvent.code` ; `main.ts` appelle `press` dans son `keydown` et
  `releaseAll` quand le contexte change), `ui/heroInventory.ts` (feuille
  `run/entityInfo.ts`, `heroSheetInfo`), `ui/heroSelect.ts` (retiré le
  2026-11-21, G63 : plus d'écran de choix ; cartes multiples et barre de la
  ville : §13 quatervicies),
  `ui/buildMenu.ts` (touche B : `pressFromKey`, le clic même du bouton),
  `ui/worldLabel.ts`, anneau du dépôt
  (`render/resourcePiles.ts`, `DepotTargetRing`) ; orchestration dans
  `main.ts` (ciblage du sort, bouton Construire, tas sélectionné, Héros
  sans fiche).

## 7. Combat, capacités et dégâts

**Point d'entrée unique des dégâts** : `applyDamageToEntity` (`sim/damage.ts`),
avec un **type** (`DamageType` : `physical` | `magic`, 2026-11-05, G46 ;
mêlée, armes, projectiles de bâtiment, flèche du joueur, Charge et Tourbillon
physiques ; Boule de feu et effets d'arme magiques ; aucune résistance :
même quantité brute, le type est porté par les événements) et, pour un dégât
magique, une **école** facultative (`DamageSchool`, `data/damageTypes.ts`,
G47). Les effets d'arme passent par `advanceWeaponProcs` (`systems/combat.ts`,
appelé seulement en fin de `resolveStrike`), §13 octodecies.
Le bouclier absorbe d'abord, puis les PV baissent. Les appelants :

| Source | Fichier |
|---|---|
| Attaque automatique | `sim/systems/combat.ts` |
| Boule de feu (zone) | `sim/systems/abilities.ts` (`advanceBlasts`) |
| Charge | `sim/systems/abilities.ts` (`advanceDash`) |
| Flèche du joueur | `sim/playerArrow.ts` |
| Tir de la Tour | `sim/systems/buildingAttack.ts` |

- **Combat** : le raté et l'esquive passent par la RNG. La ligne de tir est
  testée par `findBlockingObstacle` ; un tir bloqué provoque un petit
  déplacement latéral (*sidestep*).
- **Règles d'attaque partagées** (2026-11-20, G60, KI-87) : `sim/attackRules.ts`
  (`inBasicAttackRange`, `meleeCliffBetween`, `shotBlocker`) et
  `inAreaBlastRange` (`sim/systems/abilities.ts`) sont la source unique des
  conditions d'attaque, lues par `combatSystem`, `abilitySystem` **et**
  `movementSystem` :
  - `isEngaged` (arrêt de la poursuite) = à distance d'arrêt et attaque
    permise d'ici. Ne jamais y remettre un critère de distance seule : l'unité
    s'arrêterait là où le combat refuse de frapper ;
  - `pursueRanged` (unités à distance) : poursuite habituelle, sinon point de
    tir (`findFiringStand` : recherche bornée autour de la cible, liaison lue
    dans les régions de la grille, sans A*), sinon échec : l'unité tient sa
    position et la cible rejoint `Entity.unreachableTargets`
    (`targetingSystem` l'écarte `RANGED_TARGET_RETRY_SECONDS`) ;
  - `Entity.fireStand` (point de tir visé pendant le pas) : `combatSystem`
    retient le tir bloqué, `targetingSystem` garde la cible, les filets
    anti-blocage ne jugent pas ce trajet à la distance qui le sépare de la
    cible ;
  - l'état du repositionnement (`NavState.fire`) est remis à zéro quand la
    cible change de case ou que la liste d'obstacles du camp est remplacée
    (porte verrouillée ou rouverte, obstacle posé ou détruit).
- **Élan** (`UnitStats.attackWindup`, opt-in) : au départ du coup,
  `Entity.pendingAttack` verrouille la cible ; le jet et les dégâts arrivent
  à la fin de l'élan. Sans cible (ordre de déplacement), l'élan est annulé
  et la recharge rendue. Événements `windup` (début du geste, joué par le
  rendu) et `cancelled` ; les coups issus d'un élan portent `windup: true`.
  Côté rendu, `UnitViews` coupe l'attaque visible d'une unité sous ordre de
  déplacement, et `main.ts` supprime la flèche visuelle en attente d'un
  Archer parti.
- **Capacités** : `AbilityDef` est une union (`charge` | `area-blast` |
  `taunt` | `heal`, `data/abilities.ts`), configurée directement sur chaque unité dans
  `data/units.ts`. Elle est exécutée par le système générique
  `sim/systems/abilities.ts`. Les projectiles de zone sont stockés dans
  `World` et non sur leur lanceur : ils survivent à sa mort.
- **Soins de simulation** : `applyHealToEntity` (`sim/damage.ts`), seul
  point d'entrée ; utilisé par le soin de l'Oracle, appliqué à la fin de son
  incantation (`Entity.cast.heal`, événements `heal` / `heal-lost`), par le
  Soin du Héros et par le soin de l'Église (`main.ts`). `applyPlayerHeal`
  (`sim/damage.ts`, soin de zone des anciens parchemins) n'a plus
  d'appelant depuis le 2026-11-04.
- **Hors entités** : la flèche du joueur (`sim/playerArrow.ts`, une volée de
  un ou plusieurs carreaux sous un cooldown commun). Les effets des
  parchemins déclenchés depuis `main.ts` (`applyIceNovaRoot`,
  `createBlizzardZone`, `spawnShadowProjectiles`) ont été retirés le
  2026-11-04 ; `Entity.rootTimer` (immobilisation) reste comme statut
  générique, sans source aujourd'hui.
- **Mort** : `sim/systems/death.ts` passe `alive` à `false`.

## 8. Circulation des événements simulation → rendu/UI

La simulation émet des **faits** ; `main.ts` décide des réactions (visuelles,
économiques, de progression).

- **Tableaux d'événements, vidés et remplis à chaque tick** :
  `combatEvents`, `abilityEvents`, `playerArrowEvents`,
  `productionSpawnEvents`, `productionUpgradeEvents`,
  `enemyReinforcementSpawns`, `buildingAttackEvents`, `heroEvents`,
  `resourceDepletedEvents`, `cargoEvents`, `campEvents`, `lootEvents`,
  `orderEvents`. (`areaEffectEvents` et `shadowProjectileEvents` ont
  disparu le 2026-11-04 avec les parchemins.)
- **État lu directement par le rendu** : `entities`, `blasts`,
  `playerArrow.flights`, `buildingProjectiles`.

Consommation dans `main.ts` (`onStep`, après `world.step`) :

- **Flash de dégâts** : `playHitFlash(entityId)` route vers la vue du
  bâtiment (`BuildingView`) si l'id en est un, sinon vers `UnitViews`. Toutes
  les sources de dégâts passent par ce point.
- **Textes et VFX d'impact** : textes « raté » / « esquivé »
  (`combatOverlay`), impacts via `VfxManager` (`render/vfx/`).
- **Or par kill** : détecté par **transition** `alive → false` (un ensemble
  d'ids déjà récompensés), quelle que soit la source de la mort ; aucun
  événement de mort n'est émis.
- **Production des bâtiments** (Caserne, Camp d'archerie) : la simulation
  décide *quand* et *où* ;
  `main.ts` appelle `world.spawn` avec les stats effectives
  (`run/playerUnitStats.ts`).
- **Renforts ennemis** (mini-vagues) : `main.ts` construit le plan de la
  vague (`computeEnemyWavePlan` : groupes de `run/enemyWaveGroups.ts`,
  positions de formation, délais en ticks, zone de spawn) et le passe à
  `World.startEnemyReinforcements`, qui renvoie le premier groupe. Ensuite,
  `sim/systems/enemyReinforcements.ts` décide à chaque tick si le groupe
  suivant arrive (délai atteint ou 1 s de terrain vide) et sur quelles cases
  libres ; `main.ts` crée les entités (`spawnEnemyReinforcements`, stats de
  la vague). État explicite : `World.enemyReinforcements`
  (`nextGroupIndex`, `nextSpawnTick`, `emptySinceTick`),
  `pendingEnemyGroups()`, `allEnemyGroupsSpawned()`.
- **Fin de bataille** : `world.countCombatants(team)` détecte qu'un camp
  n'a plus de combattant ; la victoire exige aussi
  `world.allEnemyGroupsSpawned()`. Puis `applyBattleOutcome`
  (`pendingEnemyGroups` en paramètre, même règle)
  (`run/runState.ts`), puis une séquence de transition (`ui/waveTransition.ts`)
  dont le callback `onBlackout` peut être asynchrone.

## 9. Système BUILDING

- **Entité** : un bâtiment gameplay (Mine, Caserne, Forge, Baliste) est une vraie
  `Entity` (`isBuilding: true`), créée par `World.spawnBuilding` depuis une
  `BuildingDef` (`data/buildings.ts`), jamais depuis `data/units.ts`. Ses stats
  sont neutres : aggro, vitesse et dégâts nuls.
- **Tir** (Tour) : une `BuildingDef` avec `attack` donne à l'entité un
  `buildingAttack` (dégâts du niveau propre, portée, cadence, cible).
  `sim/systems/buildingAttack.ts` (après `combatSystem`) choisit l'unité
  ennemie la plus proche à portée, tire des flèches simulées
  (`World.buildingProjectiles`) et applique les dégâts à l'impact via
  `applyDamageToEntity`. Le rendu (`Projectiles.syncSimulated`) les affiche
  avec le modèle de flèche de l'Archer.
- **Emprise** : l'`ObstacleDef` du bâtiment est ajoutée à `World.obstacles`
  (même référence que `Entity.footprintObstacle`). Elle bloque ainsi
  mouvement, ligne de tir et pathfinding. Elle est retirée à la mort par
  `releaseDeadBuildingFootprints`, juste après `deathSystem`. Ajout et
  retrait **remplacent** le tableau `World.obstacles` (jamais de mutation en
  place) : les bornes sont mises en cache par identité de tableau
  (`sim/geometry.ts`).
  - `blocksShots: false` (pièces de mur, eau, arbres) : l'emprise bloque le
    déplacement mais pas la ligne de tir (`findBlockingObstacle(..., forShot)`,
    utilisé par `combatSystem` ; la trajectoire de Charge et la poursuite
    restent bloquées).
  - `line` (pièce de mur V2, 2026-11-02) : emprise en **capsule** (segment
    A → B, demi-épaisseur), `x`/`z`/`tilesX`/`tilesZ` = sa boîte
    englobante (caches, tests grossiers). Lue exactement par la collision
    des corps (`movementSystem`, `pushOutOfCapsule`), la ligne dégagée
    (`findBlockingObstacle` → `segmentHitsCapsule`), la grille A*
    (`buildPathGrid` → `wallLineCells` : ligne et épaisseur, sans les bouts
    arrondis) et le test « corps contre mur » de la ligne droite
    (`bodyPathNearStructure`). Voir §13 octies.
  - `door` (porte de mur V2) : propriétaire et état, même objet que
    `Entity.wall.door` ; l'emprise reste **toujours** dans
    `World.obstacles`. `obstaclesForUnit(obstacles, unit, crossesWater)`
    (en cache par tableau et par camp) retire l'eau pour une unité qui la
    traverse et les portes qu'elle peut franchir :
    `canUnitPassGate(unit, door)` (`sim/relations.ts`) = porte bâtie, **non
    verrouillée** (`door.locked`, 2026-11-08) ET
    `areAllied(unit.team, door.owner)`. Aucun camp codé en dur :
    `areAllied` (même camp aujourd'hui) est le point d'extension des
    factions / alliances. `World.setDoorLocked(id, locked, issuer)` pose le
    verrou, force la fermeture demandée et renouvelle `World.obstacles`
    (listes par camp et grilles A* en cache par identité de tableau) ;
    `doorDemandSystem` ignore une porte verrouillée.
- **Ciblage** : un bâtiment n'acquiert jamais de cible (`targetingSystem`) ;
  la Tour tire par `buildingAttack`.
- **Survie d'un camp** : `countsForDefeat` (porté par la `BuildingDef`) fait
  compter un bâtiment dans `countCombatants`.
- **Production** (Caserne, Camp d'archerie, Sanctuaire, Église, Écurie,
  Hôtel de ville — Villageois depuis le 2026-11-08, l'Auberge n'a plus de
  `recruitmentUnlock`) : une seule règle depuis le 2026-11-04, la **file payée** en
  temps réel. `main.ts` (`produceAtInspectedBuilding`) débite l'or et
  appelle `World.queueProduction(entityId, { kind: 'unit', unitId }, durée)`
  (durée de `data/production.ts`, au plus `PRODUCTION_QUEUE_MAX` ordres) ;
  `tickProductionOrders` (`sim/systems/buildingProduction.ts`) décompte
  les durées et pousse les unités prêtes dans `Entity.productionQueue`
  (tampon d'attente) ; `buildingProductionSystem` les fait sortir dès que
  la population (`productionWaitingForPopulation`) et une case libre
  autour de l'emprise le permettent, et émet `productionSpawnEvents`
  (§8). Les améliorations de bâtiment passent par la même file
  (`{ kind: 'upgrade' }`, `handleProductionUpgrades`). L'ancien quota
  gratuit « par manche » (`UnitProductionConfig`, `unitsByLevel`,
  `productionRemaining`, `unitsProducedPerWave`, surcharge `production`
  de `spawnBuilding`) a été retiré (`DESIGN_DECISIONS.md` G40).
- **Unités productibles** : champ `recruitmentUnlock` de la `BuildingDef`
  (`unitIds`, `minLevels`), lu par `producibleUnits` (`data/production.ts`)
  pour les boutons « Produire » de la fiche (`main.ts`) et par
  `World.setRallyPoint` (un point de ralliement n'a de sens que sur un
  bâtiment qui produit ; avant le 2026-11-04, la garde lisait `production`
  et refusait à tort le ralliement de l'Auberge, du Sanctuaire, de
  l'Église et de l'Écurie). `run/recruitment.ts` a disparu avec la
  Boutique.
- **Rendu** :
  - `render/buildingView.ts` gère le flash, la destruction et les débris, sur
    des matériaux clonés ;
  - `main.ts` maintient `buildingViewsByEntityId` ;
  - la Baliste est un singleton au rendu dédié (`render/ballista.ts`).
- **Run** : `RunState.buildings` (`OwnedBuilding`) conserve position,
  rotation, PV, niveau propre et avancement de chantier de chaque bâtiment
  de la run ; `startSurvivalWorld` (`main.ts`) les instancie au démarrage
  et `ownedBuildingIndexByEntityId` relie ensuite chaque entité à son
  `OwnedBuilding`. La position de la Baliste, `RunState.ballistaPosition`,
  est fixée au démarrage de la run depuis la carte de départ
  (`resolveBallistaOrigin`, voir §10) ; plus rien ne la déplace depuis le
  retrait de l'agrandissement (2026-11-04).
- **Production de la Mine** : retirée avec la Mine le 2026-11-30 (elle était gérée par `main.ts`, minuteur et tirage
  à graine, hors simulation) ; `config/mapDef.ts` (`REMOVED_BUILDING_IDS`, lu par `dropLegacyWalls`) écarte les
  Mines des anciennes cartes.
- **Bâtiments décoratifs** : dans l'éditeur et sur les cartes, ce sont de
  simples `ObstacleDef` `kind: 'building'`, jamais des entités.

## 10. État de run, méta-progression, réglages

- **`RunState`** (`run/runState.ts`) : or, armée possédée, inventaire, vague,
  bâtiments, position de la Baliste, état d'expansion de la carte, niveaux
  d'amélioration de la run (`upgrades`). En mémoire uniquement, **jamais
  sauvegardé**. `createNewRun` part de `upgrades = {}` ; `spendGold(run,
  montant)` est le débit centralisé (refus si montant invalide ou Or
  insuffisant, jamais d'Or négatif), utilisé par l'achat d'améliorations.
- **Contrat d'ordre de spawn** : `applyBattleOutcome` recolle chaque `Entity`
  du joueur à son `OwnedUnit` par **ordre de spawn**. Les unités du joueur
  doivent être spawnées dans l'ordre de `run.army` ; les bâtiments sont
  exclus de cette correspondance. Ce contrat est implicite, documenté
  seulement par un commentaire.
- **`MetaProgress`** (`run/metaProgress.ts`) : progression **permanente**
  seulement — talents et points de talent, record de vague, paliers de
  points accordés, ennemis vaincus. Il ne contient aucune amélioration ni
  monnaie (plus de Runes).
  - Stocké dans `localStorage` sous une clé versionnée.
  - Chargement défensif : retour aux valeurs par défaut en cas de donnée
    invalide. Les clés inconnues d'une ancienne sauvegarde (`upgradeRunes`,
    `unitUpgrades`, `unlockedUnits`, `defeatedEnemyUnitIds`) sont ignorées.
  - Migrations appliquées à chaque chargement (`migrateToV2`,
    `stripRemovedTalents`). `stripRemovedTalents`
    retire les talents supprimés de l'arbre et rembourse leur coût
    (`REMOVED_TALENT_REFUNDS` : `temps_argent`, `maitre_forge`).
  - Les fonctions de mutation ne sauvegardent jamais elles-mêmes : l'appelant
    appelle `saveMetaProgress`.
- **Réglages** (`run/userSettings.ts`) : clé `localStorage` séparée, non
  touchée par l'effacement de la sauvegarde.
- **Améliorations de run** (`run/runUpgrades.ts`) : niveaux de toutes les
  progressions **globales à la run** (2026-11-05, G41) — Baliste
  (`ballista`), technologies (`data/technologies.ts`) et niveaux des
  producteurs à portée « run » (id = id du bâtiment).
  - `RunUpgradeLevels` (id → niveau), `runUpgradeLevel(levels, id)` (0 si
    absent), `grantRunUpgradeLevel` (niveau + 1, déjà payé).
  - Séparation explicite des deux sources de progression :

    ```
    PlayerProgression
    ├── talents: MetaProgress        (permanent)
    └── upgrades: RunUpgradeLevels   (RunState.upgrades, propre à la run)
    ```

    `main.ts` la construit à la demande (`playerProgression()`, jamais
    stockée) ; « Tester le scénario » se joue avec `upgrades = {}`.
  - Baliste : `ballistaUpgradeCost(niveau)` (`run/ballistaUpgradeEffects.ts`, depuis le 2026-11-30 : barème des
    rangs en pierre + or, `BALLISTA_UPGRADE.costLadder` ; 1 × 2^niveau en or avant), `canBallistaLevelUp`
    (`BALLISTA_UPGRADE.maxLevel` = 9, soit N10) ; le rang N demande la ville au niveau N
    (`queueBallistaUpgradeOrder`). Aucun talent n'intervient.
  - Niveaux affichés : les niveaux internes partent de 0 ;
    `displayedUpgradeLevel` (niveau + 1) est la seule conversion vers
    l'affichage « Niv. N ».
- **Technologies** (`data/technologies.ts`, `run/technologies.ts`) :
  définitions pures (site, coût or + stock, durée, effets `UnitBonus` sur
  les unités militaires ou une unité nommée, niveau de site requis) ;
  `isTechnologyAcquired`, `isTechnologyAvailable`, `canAffordTechnology`,
  `technologyStatusesAt(site, run, niveau, pending)` (fiche),
  `technologyUnitBonus(levels, unitId)` (bonus cumulé).
- **Améliorations de bâtiment** (`run/buildingUpgrades.ts`,
  `BuildingDef.upgradeScope`) : portée « instance » (`OwnedBuilding.level` :
  Mine, Tour) ou « run » (`RunState.upgrades[buildingId]` :
  producteurs) ; `buildingLevelOf(levels, owned)` donne le niveau effectif.
  - Coût `buildingUpgradeGoldCost(buildingId, niveau)` =
    `upgradeGoldCostBase` × 2^niveau, ou × (niveau + 1) avec
    `upgradeCostGrowth: 'linear'` (Scierie, Camp de mineur, 2026-11-29) ;
    `buildingUpgradeCost` ajoute la nourriture et le bois ou la pierre
    (`upgradeResourceCostBase`) ; plafond facultatif
    `BuildingDef.maxUpgradeLevel` (`isBuildingAtMaxLevel`) ;
    `canAffordBuildingUpgrade`, `applyBuildingUpgrade(levels, owned, id)`
    (niveau + 1 de l'exemplaire ou du type, déjà payé).
  - Effets : `run/buildingUpgradeEffects.ts`
    (PV, dégâts), `data/production.ts` (unités débloquées),
    `BuildingDef.rosterBonusPerLevel` (bonus du roster, via
    `run/playerUnitStats.ts`), `BuildingDef.depositBonusPerLevel` (bonus de
    dépôt, `run/depositBonus.ts` : `depositPercent`, `creditedWithRemainder`,
    `depositCredit` ; appelé par `main.ts` `handleCargoEvents` sur chaque
    `cargoDeposit` ; restes dans `RunState.depositRemainders` ; la simulation
    ne connaît pas ce bonus), `BuildingDef.orderSpeedPerLevel` (vitesse des
    montées de rang et des recherches, Forge, 2026-11-29 : `run/orderSpeed.ts`,
    `orderSpeedPercent`, `orderSeconds` ; appelé par `run/productionOrders.ts`
    à la mise en file : la simulation reçoit la durée déjà calculée),
    `BuildingDef.moveSpeedPerLevel` (vitesse de déplacement de toutes les unités
    du joueur, Écurie, 2026-11-29 : `run/moveSpeedBonus.ts`,
    `playerMoveSpeedPercent`, `playerMoveSpeedFactor` ; unités ordinaires par
    `computePlayerUnitStats` ; Héros par `World.setHeroMoveSpeedFactor`, appelé
    par `refreshPlayerUnitStats`, facteur porté par `HeroState.moveSpeedFactor` et
    appliqué par `refreshHeroStats` ; remis à 1 par `World.setMap`). Depuis le 2026-11-30 :
    `BuildingDef.recruitSpeedPerLevel` (`run/orderSpeed.ts`, `recruitSpeedPercent`, `recruitSeconds`, appelé par
    `queueUnitOrder`), `harvestSpeedPerLevel`, `populationPerLevel` et le facteur de PV des murs
    (`run/rankEffects.ts`, `applyRankEffectsToWorld`, appelé par `completeOrders` : `World.setWorkerHarvestSpeedFactor`
    lu par `HeroWorkContext.workerHarvestSpeed` dans `sim/systems/cargo.ts`, `World.setPopulationBonuses` lu par
    `populationOfEntities`, `World.setWallHpFactor` lu par `spawnWallPiece` ; tous remis à zéro par `World.setMap`),
    `BuildingDef.upgradeRankOf` et `buildingRankId` (rang partagé : porte → palissade ; `typeRankLevel`), +15 % de PV
    par rang (`BUILDING_RANK_HP_PERCENT`, `buildingRankHpFactor`, dans `effectiveBuildingMaxHp`). Barème des rangs
    (2026-11-30, soir) : `BuildingDef.upgradeCostLadder` (base + pas par ressource, lu par `buildingUpgradeCost`) et
    niveau de ville requis (`upgradeRequiredTownLevel`, vérifié par `queueBuildingUpgradeOrder` sur
    `World.town.level` et affiché par `buildingUpgradeRowsAndAction`, `BuildingQueueState.townLevel`). Tour N1 à N10
    (2026-11-30) : attaque résolue par `effectiveBuildingAttack` (dégâts, recharge, flèches par salve) et donnée à la
    simulation par `World.spawnBuilding` (`BuildingAttackOverride`) et `World.applyBuildingStats` ; salve dans
    `sim/systems/buildingAttack.ts` (`BuildingAttackState.arrows`) ; vision des bâtiments résolue par
    `buildingVisionBonus` (`run/rankEffects.ts`) et donnée par `World.setBuildingVisionBonus` (`Entity.visionBonus`,
    lu par `visionRadiusOf`, remis à zéro par `World.setMap`). Vagues en file d'attente (2026-11-30) : `World` suit les
    renforts de la vague en cours (`enemyReinforcements`) et ceux des vagues précédentes encore incomplètes
    (`earlierReinforcements`), avancés au même pas ; `EnemyReinforcementPlan.tag` (numéro de vague) est recopié dans
    chaque apparition, `main.ts` en tire les stats de la vague.
- **Commandes de la file** (`run/productionOrders.ts`, 2026-11-05) :
  SOURCE UNIQUE du paiement, de la mise en file, de l'annulation et de la
  fin pour les quatre sortes de commandes de `Entity.productionOrders`
  (unité, amélioration de bâtiment, amélioration de la Baliste, recherche) :
  `queueUnitOrder`, `queueBuildingUpgradeOrder`, `queueBallistaUpgradeOrder`,
  `queueTechnologyOrder`, `cancelOrder` (tout rendu), `isBuildingUpgradePending`
  (exemplaire ou type), `isTechnologyPending`, `completeOrders` (applique
  niveaux et technologies depuis `World.productionUpgradeEvents`, puis
  `refreshPlayerUnitStats` si la progression des unités a changé) ;
  `OrderLedger` (id → or, bois, pierre payés). Pur de tout DOM : les
  tests sans navigateur l'exercent (`tests/sim/technologies.mts`).
  `main.ts` ne fait que relayer les actions de fiche
  (`realtimeBuildingAction`) et les événements (`handleProductionUpgrades`,
  annonces).
  - `ownedBuildingIndexByEntityId` (`main.ts`) relie chaque entité de
    bâtiment à son `OwnedBuilding`, par l'ordre de spawn.
- Le bilan de fin de vague (`run/battleSummary.ts`, `showWaveComplete`)
  a été retiré le 2026-11-04 avec la boucle en manches ; l'écran de la
  Forge (`unitUpgradeShop`, jeu figé) et `run/churchHeal.ts` le 2026-11-05.
- **Calcul des effets** (`run/*Effects.ts`, `run/talentEffects.ts`) :
  seuls `run/` et `main.ts` connaissent talents, technologies et
  niveaux. Les prix de bâtiments (`getEffectiveBuildingCost`) et d'unités
  (`UnitDef.cost`) ne dépendent d'aucun niveau. L'achat et l'affichage
  utilisent les mêmes fonctions. `computeEnemyUnitUpgradeEffects`
  (`run/enemyWaveEffects.ts`) utilise un barème séparé
  (`ENEMY_WAVE_UPGRADES`, `data/enemyWaveUpgrades.ts`) pour le
  renforcement par vague, indépendant du joueur.
- **Statistiques effectives du joueur** : fonctions pures de la progression,
  source commune du gameplay et de l'interface. Elles combinent talents
  permanents et progression de la run ; aucune de ces formules n'est
  dupliquée dans `ui/` ni dans `main.ts`.
  - `run/playerUnitStats.ts` — **une seule hiérarchie** (2026-11-05) :
    - `computePlayerUnitStats(unitId, progression)` : base + talents
      (esquive) + bonus du producteur × niveau de run + technologies
      acquises ; bonus fixes puis pourcentages ; renvoie `statOverrides`
      (pour `World.spawn` / `World.applyUnitStats`), `abilityDamageBonus`
      (Boule de feu), `tauntShieldBonus` (0), `maxHp`, `mainAttack`,
      `bonus` (affichage) ;
    - `playerUnitRunBonus(levels, unitId)`, `playerUnitMaxHp` ;
    - la progression est **globale et rétroactive** : aucune unité ne porte
      plus de niveau propre (`OwnedUnit.productionLevel` retiré).
  - `run/ballistaStats.ts` :
    - `effectivePlayerArrowDamage` et `effectivePlayerArrowStun` (étourdissement) reçoivent une
      `PlayerProgression` (rang de la Baliste) ; `effectivePlayerArrowCooldown` et
      `effectivePlayerArrowSpeed` sont fixes depuis le retrait des talents de Baliste (2026-12-01) ;
    - le type `BallistaStatus`, ses libellés (`BALLISTA_STATUS_LABELS`) et
      le format de la recharge restante (`formatBallistaCooldownSeconds`),
      partagés par le HUD de la Baliste et la fiche d'entité.
  - Restent dans `main.ts` : l'état courant de la Baliste
    (`currentBallistaStatus`, qui lit le `World`), la géométrie d'une volée
    (`buildBallistaVolleyShots`) et les bonus des ennemis.
- **Fiche d'entité** (`run/entityInfo.ts`) : adaptateur **pur**, sans DOM ni
  Three.js (voir §12).
  - Il reçoit explicitement ses données : emplacement de préparation
    (`unitId`, PV), bâtiment possédé, entité de simulation, progression,
    état de la Baliste.
  - Il rend un `EntityInfoViewModel` (`UnitInfo | GroupInfo | BuildingInfo
    | BallistaInfo`) : `kind`, titre, camp, PV (texte et fraction), lignes,
    sections (capacités), statut ; composition pour un groupe ; `actions`
    facultatives (données pures : `id`, libellé, activé). Seules les fiches
    de préparation en portent : `openForge` (Forge), `upgradeBuilding`
    (Mine, Caserne, Tour, Église), `healArmy` et `openChurchUpgrades`
    (Église) ; en bataille, seule la Baliste en porte (`toggleBallistaMode`).
  - Il n'affiche un niveau (`displayedUpgradeLevel`) que pour ce qui en a
    un : unités et Baliste du joueur (niveau de la Forge), Mine et Caserne
    (niveau propre), ennemis renforcés en bataille réelle.
  - En préparation, il recalcule les valeurs avec les fonctions ci-dessus
    (même fusion que `World.spawn`). En bataille, il lit l'entité (`stats`,
    `hp`, `abilityDamageBonus`, `tauntShieldBonus`, `abilityCooldowns`,
    `shield`, champs de production).
  - Il convertit les PV et dégâts internes en points affichés
    (`HP_PER_PIP`) et formate les durées.
- **Carte de départ du Mode survie** (`config/maps/survivalArena.ts`) :
  `SURVIVAL_ARENA_MAP` est la transcription exacte de la carte exportée de
  l'éditeur ; `SURVIVAL_BASE_MAP` en est la version jouée, sans unités de
  scénario (`playerUnits`/`enemyUnits` vides), avec cases, décors,
  territoire et `ballista`. `main.ts` part de `currentMap =
  SURVIVAL_BASE_MAP` ; `startNewRun` fixe `currentRun.ballistaPosition`
  depuis cette carte, remet la carte de départ si une run précédente l'avait
  agrandie, cadre la caméra (`frameRunCamera`) puis lance la préparation.
  `createInitialMapExpansionState` part de ses dimensions. L'éditeur s'ouvre
  sur `SURVIVAL_ARENA_MAP` (`enterEditor`, copie de travail dans
  `EditorState`). `DEFAULT_MAP` (`config/mapDef.ts`) ne fournit plus que les
  dimensions de « Nouvelle carte » (et le paramètre par défaut, inutilisé, du
  constructeur d'`EditorState`). Aucune de ces cartes n'est jamais mutée.
  `config/maps/islandArena.ts` (`ISLAND_ARENA_MAP`) : arène candidate, même
  convention (transcription d'un export de l'éditeur) ; `main.ts` la prend
  comme carte de départ du Mode survie (`survivalBaseMap`) seulement avec le
  paramètre de débogage `?map=island`, et la passe à `createNewRun` pour les
  compteurs d'agrandissement ; voir `CURRENT_STATE.md` §11.
- **Expansion de map** : retirée le 2026-11-04 (`run/mapExpansion.ts`
  supprimé, `RunState.mapExpansion` disparu, `DESIGN_DECISIONS.md` G40).
  La carte d'une run ne change plus après le démarrage ; `MapDef.spawnDepth`
  et le territoire restent ceux de la carte.
- **Territoire** (`config/territory.ts`, module pur sans DOM ni Three.js) :
  - `TerritoryCell = { x, z, team: 'player' | 'enemy' }`, dans la
    convention de `MapDef.cells` (coin entier de la case). Une case sans
    entrée est neutre ; neutre n'est pas un `TerritoryTeam`. Le type est un
    littéral local, structurellement identique à `Team` (`config/`
    n'importe jamais `sim/`) ;
  - `MapDef.buildings?` (`MapBuildingPlacement` : `buildingId`, `team`,
    centre `x`, `z`) : bâtiments gameplay de scénario de l'éditeur,
    séparés des décors (`obstacles`) et de la Baliste (`ballista`) ; absent
    = aucun. Instanciés par `setupTestBattle` (« Tester le scénario ») via
    `World.spawnBuilding`, au niveau 1 ; ignorés par le Mode survie ;
  - `MapDef.territory?` : absent = repli historique ; `[]` = territoire
    explicitement vide, sans repli. `resolveMapTerritory(map, spawnDepth)`
    est la **seule** source du repli (`deriveLegacyTerritory` : bandes de
    `spawnDepth` rangées comptées depuis l'emprise réelle des cellules,
    limitées aux cellules existantes) ;
  - `buildTerritoryIndex` (lookup O(1)), `territoryOwnerAtPoint`,
    `isFootprintOwnedBy` (toute l'empreinte doit appartenir au camp).
- **Territoire courant du jeu** : depuis le 2026-11-02 (construction libre,
  G12) la pose en jeu n'est plus limitée au territoire, et l'index de
  territoire de `main.ts` (`currentTerritory`,
  `rebuildCurrentTerritoryIndex`), qui ne servait qu'au placement, a été
  retiré le 2026-11-04 avec lui (G40). La pose d'un bâtiment (`checkBuildingPlacement`,
  G48) ne teste que les obstacles, les bâtiments, l'eau, les sources debout, les
  murs, les unités et l'existence des cases. Le territoire d'une carte (`MapDef.territory`)
  sert au rendu des zones, au camp des unités de l'éditeur et aux
  vagues ; il n'existe pas de `RunState.territory`. La simulation ne
  connaît pas le territoire.

## 11. Rendu

- **Caméra** : `render/renderer.ts`, caméra orthographique inclinée (yaw,
  pitch, zoom, déplacement).
  - Zone d'affichage partielle, utilisée par l'éditeur seulement :
    `setViewportInsets` (marges en pixels mesurées sur le DOM) centre la vue
    dans l'espace libre ; le frustum couvre toujours tout le canvas, donc le
    raycast et les projections ne changent pas. `frameBox` cadre une
    emprise sans changer l'orientation, et la recadre au changement de zone
    tant que la caméra n'a pas été touchée.
  - `getViewState` / `setViewState` : l'éditeur sauvegarde la vue du jeu à
    l'entrée et la restaure à la sortie. Sans marges, le calcul est celui du
    jeu.
  - Au démarrage d'une run, `frameRunCamera` (`main.ts`) remet l'angle par
    défaut puis appelle `frameBox` sur toute la carte de départ (sans
    marges) : l'arène 21 × 36 dépasse le zoom par défaut.
- **Unités** :
  - `render/unitViews.ts` crée une vue par entité, interpole sa position,
    joue les animations, le flash de dégâts et la mort ;
  - `render/unitMesh.ts` délègue aux rigs (`*Rig.ts`, modèles glTF riggés
    chargés via `riggedGltf.ts`) ;
  - attaques procédurales : `proceduralAttackAnimator.ts`, `proceduralSwing.ts`.
- **Plateau** : `render/board.ts` (sol, grille, zones), `terrainCells.ts`
  (géométrie du sol : une fusionnée par surface présente, plus une pour
  tous les flancs), `groundSurfaces.ts` (surfaces visuelles), `textures.ts`.
  - Cases : chaque case n'a que son dessus (deux triangles `cellTriangles` :
    plat, en pente ou en pente de coin, à la hauteur de
    son niveau) et ses faces latérales visibles — vers une voisine plus
    basse (falaise, entre les deux hauteurs) ou vers une case absente (bord,
    trou : jusqu'à −`CELL_THICKNESS`, 0,45). Aucune face cachée, aucune
    dalle superposée. Forme et apparence séparées : le dessus prend la
    surface visuelle de la case (`groundSurfaceAt` : la surface **peinte**
    de la case si elle en a une, `MapDef.surfaceCells` passé par
    `buildSurfaceIndex` au paramètre `painted` de `buildTerrainCellsView` ;
    sinon la palette active, `setGroundPalette`, choisie par `main.ts`
    d'après `?sol=` ; bruit de valeur déterministe sur x, z, jamais
    `Math.random`), les flancs la
    surface de flanc de la palette (`groundFlankSurface` ; par défaut
    `ground_dirt.png` teinte (1, 0,9, 0,8)), assombrie vers le pied. Une
    palette choisit la surface de l'herbe, de la terre et des flancs ;
    toute texture du lot est aussi une palette à elle seule. Le lot est
    défini **une seule fois** dans `config/groundSurfaces.ts`
    (`GROUND_TEXTURES` : identifiant stable, libellés, famille, fichier,
    cycle, filtrage), lu par le rendu, l'éditeur (liste, vignettes) et la
    sauvegarde (validation). UV en coordonnées monde divisées par le cycle de la
    surface (cases par répétition) : dessus (x, −z) (continu, pente et coin
    compris), flancs (position le long du bord, y).
    Couleur de sommet du dessus : +15 % par niveau (rien sous y = 0),
    −`SLOPE_SHADE` (18 %) proportionnel à l'inclinaison. Matériaux
    `MeshLambertMaterial` par clé (`TerrainMaterials` : dessus d'une
    surface, flancs, transition), un seul par clé pour tout un plateau ;
    textures partagées jamais libérées (PNG chargés une fois ; lot
    exploratoire `public/textures/ground/variants/` via
    `loadGroundVariantTexture`, `NearestFilter` en agrandissement pour les
    pixelisées). Plateau du jeu (`board.ts`) : un seul morceau, un draw call
    par surface présente plus un pour les flancs et un par surface qui
    déborde (transitions).
  - Construction par morceau : `buildTerrainChunk(cells, ctx)` dessine les
    cases `cells` en lisant la carte entière par un `TerrainContext`
    (`terrainContext` : présence des cases, surface visuelle, champ de
    hauteur, matériaux) ; `buildTerrainCellsView` = un morceau couvrant
    tout. Tout calcul de voisinage (sommets décalés, arêtes libres, jupes,
    transitions) est une fonction de la carte et de positions monde : un
    morceau a exactement les triangles du plateau d'un seul tenant.
  - Sol de l'éditeur (`render/terrainChunks.ts`, `ChunkedTerrainView`) :
    morceaux de `TERRAIN_CHUNK_SIZE` (16) cases de côté, matériaux partagés.
    `rebuild` (forme, relief, chargement : `rebuildEditorBoard`, qui garde
    désormais la même vue) refait tout, sauf si seules des hauteurs ont
    changé (mêmes cases, mêmes surfaces) : il ne refait alors que les
    morceaux à `RELIEF_REACH` (4) cases ou moins d'une case changée ;
    `updateSurfaces` (coup de pinceau Surface, annuler / rétablir :
    `refreshEditorTerrainSurfaces`, `main.ts`) compare les surfaces au
    dernier rendu et ne refait que les morceaux contenant une case
    repeinte ou une voisine (rayon 1 : ce que lit une transition ; 2 en
    `lisiere`, `melange`, `organic` et en `living`). Ni
    grille, ni zones, ni objets, ni relief, ni rien de la simulation ne
    sont recalculés. Précondition : forme et relief inchangés depuis le
    dernier `rebuild`. Mesuré (Edge, 64×64 très peinte, `faceted-plus` +
    `irregular`) : un coup de pinceau 1×1 coûte environ 5 ms (pire cas
    15 ms) contre 100 ms quand tout le sol était reconstruit ; un long
    trait, environ 4 ms par case, sans dérive ; une reconstruction
    complète, environ 55 ms. Contrepartie : un mesh par surface et par
    morceau (84 meshes et environ 60 draw calls de plus sur cette carte).
  - Modes de rendu (`TerrainRenderMode`, `setTerrainRenderMode`, choisi
    par `main.ts` d'après `?terrain=`) : `faceted-plus` (défaut),
    `faceted` et `faceted-plus-shadow` = `render/terrainStylized.ts`
    (`buildStylizedTerrain`, réglages centralisés dans
    `TERRAIN_STYLE_PARAMS`) ; `grid` (témoin) = le code case par case
    ci-dessus. Bande irrégulière (« lèvre », exportée par case pour les
    transitions : `TerrainLips`) vers le vide sur chaque arête
    libre (sommets de bord décalés une fois, partagés ; débord réduit dans
    un vide d'une case de large), falaise facettée jusqu'à
    −`CELL_THICKNESS`, falaises intérieures subdivisées. `faceted-plus` :
    jupe des ruptures intérieures d'au moins un niveau (arête horizontale
    des deux côtés ; sommets décalés vers la case basse seulement si les 4
    cases sont plates et ne prennent que deux hauteurs), pied enfoncé de
    2 cm dans le sol bas ; flanc de rampe inchangé. `faceted-plus-shadow` :
    `castShadow` sur les meshes du terrain. Hash déterministe, aucun T de
    jonction sur les arêtes de la grille, mêmes matériaux et mêmes surfaces
    que `grid`. Rien d'autre ne
    lit ce mode : le pointage (`intersectTerrain`), la pose et les hauteurs
    d'objets restent sur `TerrainHeightField`.
  - Transitions (`render/surfaceBlend.ts`, `setSurfaceBlendMode`,
    `?surfaceBlend=`) : `appendSurfaceBlend` ajoute, après le dessus (tout
    mode de terrain), un mesh par surface qui déborde : sous-grille 6 × 6
    des cases voisines d'une surface prioritaire (`BLEND_PRIORITY`), alignée
    sur leur diagonale (sol exact), alpha par sommet (distance aux cases
    prioritaires, arrondi des coins rentrants, bruit déterministe ; coupé
    par `alphaTest`), texture et ombrage de la surface, décalage de
    profondeur croissant avec la priorité. Réglages centralisés
    (`SURFACE_BLEND_PARAMS`). Les lèvres facettées d'une case (bord de
    carte, trou, jupe) sont subdivisées de même, leur alpha étant celui du
    point ramené sur le bord de la case. Débord seulement à travers un
    raccord continu, jamais hors du dessus dessiné. `irregular` (défaut) ;
    `hard` (témoin) : rien. `lisiere` et `melange` (`appendLisiere`) : dans
    chaque case dont le voisinage 3 × 3 continu porte plusieurs surfaces,
    score par surface au sommet de la sous-grille (part des cases après flou
    gaussien séparable, flou propre à la matière ; débord, bruit propre ;
    ponts le long des diagonales et biseaux des coins, propriétés des
    sommets dont les quatre cases sont au même niveau), alpha = 0,5 + marge
    sur le meilleur des autres : chaque surface est redessinée là où elle
    l'emporte, celle de la case seulement dans sa bande de lisière ; teinte
    de lisière par sommet selon la famille de la voisine
    (`SURFACE_EDGE_STYLES`, `SURFACE_LISIERE_PARAMS`). Coût : valeurs par
    point d'une zone calculées une fois (`PointCache`) ; contextes des
    morceaux de l'éditeur (`TerrainContext.reuseCells`) : triangles d'une
    case mémorisés avec la signature des surfaces à 2 cases ou moins, rejoués
    à l'identique. `organic` : mêmes scores et mêmes alphas que `lisiere`
    (mêmes contours) ; seule la teinte des sommets change, par couple de
    familles (`SURFACE_ORGANIC_EDGES`, `SURFACE_ORGANIC_PARAMS`) : contact
    selon la marge, zone selon la distance octogonale du point aux cases de
    la voisine (fenêtre 3 × 3, jamais plus de `reach` < 1 case : une case
    hors de portée n'est jamais redessinée), bruits en coordonnées monde ; la
    surface de la case est redessinée là où sa teinte n'est pas neutre.
    Bordure de contact (`setSurfaceBorder`, `?surfaceBorder=` lu par
    `main.ts`, `organic` seulement) : teinte par matière
    (`SURFACE_BORDER_TINTS`, `SURFACE_BORDER_PARAMS`) selon la vraie
    distance du point au contour de sa surface (marge nulle), extrait par
    carrés de la sous-grille de la case prolongée de 2 points (1/3 de case)
    dans les cases voisines continues ; mêmes lectures que les ponts et
    biseaux, donc même signature de mémo et même portée.
    `surfaceBlendReach()` : 2 en `lisiere`, `melange` et `organic` (ponts et
    biseaux lus à 2 cases), lu avec `groundRepaintReach()` par
    `ChunkedTerrainView.updateSurfaces`.
  - Lookdev (`render/look.ts`, `setLookPreset`, `?look=` lu par
    `main.ts`) : `LOOK_SETTINGS` ne donne que des écarts au rendu actuel
    (`baseline` : aucun). `Renderer.applyLook` règle les intensités des
    lumières, `scene.backgroundIntensity` et le voile du fond
    (`createBackgroundVeil` : quad au fond du champ de la caméra, testé en
    profondeur, jamais raycasté) ; `lookSurfaceTint` multiplie la couleur
    des matériaux du sol (`groundMaterial`, matériaux de transition) à leur
    création, lu au travers de `groundLookTint` (`render/groundLook.ts`).
    Rien d'autre ne le lit.
  - Matière du sol (`render/groundLook.ts`, `setGroundLook`, `?groundLook=`
    lu par `main.ts`) : `groundSurfaceDef(id)` remplace `GROUND_SURFACES[id]`
    pour la texture, le cycle et la couleur de base des dessus (matériaux,
    UV des dessus, des lèvres et des transitions) ; en `macro` et `layered`,
    une herbe ou une terre prend la matière principale de sa famille à sa
    propre couleur moyenne (linéaire, mesurée sur le PNG, `TEXTURE_MEAN`).
    `groundMacro(id, x, z)` multiplie la couleur de sommet des dessus, des
    lèvres et des transitions : champs de bruit de valeur lissés, réseau
    tourné, en coordonnées monde (réglages : `GROUND_LOOK_PARAMS`).
    `applyGroundLayer` (`layered`) : `onBeforeCompile` du matériau, seconde
    lecture de `map` dans le même repère UV. Flancs exclus ; `baseline` : ni
    remplacement, ni variation, ni shader modifié.
    `living` :
    - `groundRenderSurface(id)` : surface dessinée (toutes les herbes, puis
      toutes les terres, ne font qu'une ; meshes, matériaux et rangs des
      transitions).
    - `groundLookTint(id)` : une teinte par famille.
    - `GroundStates` : attribut de sommet `groundState`, calculé aux coins de
      la grille depuis la carte entière (part dense, part prairie, proximité
      d'une terre) et interpolé ; absent hors de `living`.
    - `applyGroundLayer` : en plus, contour bruité des états, usure et
      accents en polygones (hash entier de la position monde, uniformes par
      matériau et partagés dans `material.userData.groundLiving`).
    - `groundRepaintReach()` : rayon de reconstruction des morceaux de
      l'éditeur (`render/terrainChunks.ts`).
    - `groundSwatchUrl(id)` : vignette de la palette simplifiée
      (`GROUND_SURFACE_PALETTE`, `config/groundSurfaces.ts`, lue par
      `editor/editorUI.ts`). Elle utilise l'éclairement d'un sol plat que
      `main.ts` reçoit de `Renderer.groundIrradiance()`.
    `rich` (`groundLookIsLiving()` vrai, comme `living`) : `applyGroundLayer`
    définit `GROUND_PATCHES` (plaques de matière, `GROUND_LOOK_PARAMS.rich`).
    `organic` : de même, avec les tons d'herbe de
    `GROUND_LOOK_PARAMS.organicGrass` (uniformes seulement, mêmes sommets).
    Matières minérales (pavés, sable, roche, sol volcanique) : variation
    macro et seconde lecture (sauf pavés et roche) en `living` et `rich`.
    Eau et lave (`applyLiquid`, tous les modes) : shader animé ;
    `attachGroundClock(group)` (appelé par `buildTerrainChunk`) avance
    l'horloge partagée avant le rendu de leurs meshes ; au bord, la marge
    portée par l'alpha des sommets (`lisiere`, `melange`, `organic`) donne
    l'écume et la croûte refroidie.
  - Ancrage et brume (2026-11-07, `DESIGN_DECISIONS.md` A5) :
    `render/contactMap.ts` (`ContactMap` : texture en espace monde construite
    par `createBoard` à partir des obstacles de la carte, `refresh` avec les
    empreintes dynamiques que `main.ts` calcule depuis les bâtiments et les
    tas du `World` ; `applyContactShading` : morceau de shader injecté par
    `onBeforeCompile` dans les matériaux éclairés, ombre de contact puis
    voile de brume ; `setActiveContactMap` : uniforms partagés ; canaux R
    ombre de contact, G hauteur du sol, B couverture de la carte, A brume
    admise depuis le 2026-11-28, voir les Mist Clouds ci-dessous) ;
    `render/groundMist.ts` (mode `?groundMist=` lu à l'import du module car
    des matériaux partagés sont créés avant `main.ts` ; `mistShared` et
    `MIST_GLSL` : uniforms et fonctions des nappes de bruit, partagés par tous
    les matériaux ; `GroundMist` : configuration d'un plateau, activée par
    `setActiveGroundMist` ; `setFogOfWar` : lecture seule de la grille du
    brouillard ; `setMistLights` : 8 sources au plus depuis G81, dans deux paires de
    `mat4` partagées `uMistLightPos` / `uMistLightPos2` et `uMistLightCol` / `uMistLightCol2`,
    relues par `render/mistClouds.ts`) ;
    `render/warmLights.ts` (`WarmLights` : `PointLight` du feu de camp et
    réservoir de 4 `PointLight` de portes depuis G81, placées depuis
    `startingBaseLayoutOf`, sources pour la brume ; depuis le 2026-11-29,
    `syncHearths` : braises et flammes sans lumière sur l'ancre `foyer` des
    bâtiments terminés du joueur — la Forge —, `render/fireProps.ts`
    `buildHearthFire`).
    Le rendu ne lit le `World` que pour les empreintes et les feux ; la
    simulation ignore tout cela.
  - Mist Clouds et repères depth-aware (2026-11-08, `DESIGN_DECISIONS.md`
    A6) : `render/mistClouds.ts` (modes `?mistClouds=` et `?mistCloudsRes=`
    lus à l'import ; `mistCloudUniforms` ; `MIST_CLOUDS_GLSL` : fonctions
    GLSL `cloudFogLevel` (facteur de densité par état de la grille du
    brouillard de guerre, `tCloudFog` et `uCloudFogRect` remplis par la
    passe : visible faible, exploré hors vision fort, inexploré sur le noir
    avec surface ignorée ; depuis le 2026-11-09, lecture des distances
    signées aux lisières portées par la grille, déplacées par
    `fogEdgeShift`, densité visible atteinte à `uFogEdge.w` cases à
    l'intérieur), `mistCloudsLayers` (couleur prémultipliée et couverture des
    trois couches situées devant la surface) et `mistClouds` ;
    `setMistCloudsScene` : graine, appelé par `main.ts` au chargement d'une
    carte ; `tickMistClouds` : horloge cosmétique ; les 4 sources chaudes de
    `mistShared` sont lues, rien d'autre n'est partagé avec la Ground Mist :
    voile au sol par matériau d'un côté, masses aériennes dans la passe de
    l'autre). Second facteur de densité (2026-11-08) :
    `render/mistClearance.ts` (`MistClearanceMap` : texture R8 en espace
    monde, 2 texels par case sur le rectangle de la grille du brouillard,
    `refresh(sources)` = union des fondus par distance signée à l'empreinte,
    `strengthAt` pour les contrôles ; `mistClearanceSource(entité)` /
    `isMistClearanceBuilding` : prédicat générique, bâtiment vivant du
    joueur, `construction === null`, `wall === null`, `destructible ===
    null`, empreinte `footprintObstacle` ou disque `stats.radius` ;
    `CLEARANCE_INNER` / `CLEARANCE_OUTER`). `setMistCloudsScene` est
    complété par `setMistClearanceMap(carte | null)` (uniforms
    `tCloudClear`, `uCloudClearRect`, `uCloudClear` = (actif, niveau cible
    `CLEARANCE_LEVEL`)) ; GLSL `cloudClearance(xz)` (lecture de la texture,
    seuils ondulés) appliqué dans `cloudFogLevel` : `mix(level, min(level,
    cible), clairière × explored)`, donc nul en inexploré ; la cible (0,08)
    est sous le niveau visible (0,22), une case visible comme une case
    explorée hors vision sont ramenées vers elle. `main.ts` crée la carte avec la grille du brouillard
    (`mistClearance`, même rectangle) et la recalcule dans `updateFogOfWar`
    par `syncMistClearance` seulement quand la signature des ids éligibles
    change ; la grille du brouillard et la vision ne la lisent jamais.
    Air clair de l'enceinte du camp (2026-11-28, `DESIGN_DECISIONS.md` A6 et
    G84), troisième facteur : `render/mistClearance.ts` porte la règle
    (`enclosureSignedDistance` : distance signée au tracé fermé des lignes de
    mur, parité des croisements ; `enclosureMistKeep` : brume admise 0..1,
    `ENCLOSURE_CLEAR_BAND`, `ENCLOSURE_CLEAR_RAMP`, `ENCLOSURE_*_WOBBLE`,
    `ENCLOSURE_CLEAR_REACH`) ; `createBoard` appelle
    `ContactMap.setEnclosure(startingBaseLayoutOf(map)?.walls ?? [])`, qui
    écrit la brume admise dans le canal **A** de la carte de contact (libre
    jusque-là, 255 partout ; `mistKeepAt` pour les contrôles). Dans
    `applyContactShading`, `contactKeep` (canal A) multiplie la couverture du
    voile de brume et le facteur de la brume de distance : le morceau
    `fog_fragment` de three.js est remplacé par `CONTACT_FOG_FRAGMENT`, la même
    ligne avec `fogFactor * contactKeep` (avertissement en console si le
    morceau de three.js change de forme). `setActiveContactMap` transmet aussi
    la texture aux nappes (`setMistCloudsKeepMap` : uniforms `tCloudKeep`,
    `uCloudKeepRect`, `uCloudKeepOn`) ; GLSL `cloudKeep(xz)`, appliqué en fin
    de `cloudFogLevel` (`level × mix(1, keep, explored)`), lu à la position de
    la surface reconstruite par la passe, puis sortie anticipée exacte de
    `mistCloudsLayers` quand le niveau est nul. Aucune texture de plus dans
    les matériaux (la carte de contact y est déjà lue) ; une de plus dans la
    passe des nappes. Ni la grille du brouillard, ni la vision, ni les
    lumières ne lisent cette valeur.
    Lisière (2026-11-09) : `render/fogEdge.ts` (`FOG_EDGE` : amplitude,
    biais vers l'intérieur, demi-largeur du fondu, largeur de la densité
    visible, PROVISOIRES ; `fogEdgeUniforms` ; `FOG_EDGE_GLSL` : bruit de
    lisière en espace monde `fogEdgeShift(xz)` toujours ≤ 0, décodage
    `fogEdgeDistances(texel)` ; `setFogEdgeSeed`, appelé par
    `setMistCloudsScene`). `FogOfWar.texture` est RGBA : R état (0, 128,
    255), G et B distances signées (cases, 128 + d × 15, bornées à ±8) aux
    lisières du visible et de l'explore, positives à l'intérieur, calculées
    par transformée de distance (chamfer, deux balayages) dans
    `edgeField`, seulement quand un ensemble de cases change
    (`refreshTargets` ; `lastEdgeMs` pour le contrôle). Mouvement
    (2026-11-09, `FOG_EDGE_TIMING`, validé) : ces canaux portent les
    valeurs **affichées** ; `update(sources, dt?)` tient, en plus de l'état
    exact (`state`, seul lu par le jeu), une vision retenue (`held`,
    `holdLeft`), un délai après retour en vision (`graceLeft`), et par canal
    cible, valeur affichée et vitesse ; `animateChannel` avance les rampes
    à chaque image tant qu'une case n'est pas arrivée, dans la bande
    `FOG_EDGE_ANIM_BAND` où la distance change l'image ; `paused` (posé par
    `main.ts` quand `timeScale` vaut 0) arrête l'horloge ; `dt` imposé :
    contrôles déterministes (`tests/game/lisiere-brouillard-jeu.cjs`). La composition lit ces distances
    déplacées (`seenT` : fondu asymétrique `uFogEdgeFade`, 0,6 case vers
    l'extérieur et 2,4 vers l'intérieur, `FOG_EDGE_DARK_FADE` ; `knownT` :
    fondu du noir `uFogEdgeBlack`, 0,6 case vers l'inconnu et 2,4 vers
    l'exploré, élevé à la puissance 2,5, `FOG_EDGE_BLACK_FADE`) au lieu de
    l'état en bilinéaire ; `FogOfWar.isVisible` (canal R, état) reste la seule source
    de la visibilité gameplay. `FOG_EDGE_GLSL` est inclus avant
    `MIST_CLOUDS_GLSL` dans les trois matériaux de la passe.
    **Aucun mesh** : les nappes sont évaluées dans `FogOfWarPass`
    (`render/fogOfWar.ts`) à partir de la DepthTexture de la scène et
    composées **avant** l'assombrissement du brouillard de guerre
    (assombries comme le sol couvert ; en inexploré, posées atténuées,
    `uCloudUnseen`, sur la couleur du noir). Traitement half-res (défaut)
    : `cloudMaterial` rend les couches dans `cloudTarget` (HalfFloat, moitié
    de la taille, recréé au redimensionnement), puis `halfMaterial` compose
    l'image : lecture du brouillard d'abord (rien n'est relu sur un pixel
    jamais exploré), `cloudsUpsample` (4 texels, poids bilinéaires atténués
    par l'écart de profondeur), repli exact `mistCloudsLayers` sur les pixels
    de contour sans voisin compatible. `material` reste la composition pleine
    résolution (`?mistCloudsRes=full` ; `cloudsHalfRes` commutable à chaud) ;
    en `?mistClouds=off`, le shader historique est inchangé. Couche gameplay
    overlay : `GAMEPLAY_OVERLAY_LAYER` (couche 1) ; `markGameplayOverlay(objet,
    facteur)` met un objet sur cette couche et rend ses matériaux depth-aware
    (`makeOverlayDepthAware` : `onBeforeCompile`, `discard` du fragment situé
    derrière la profondeur opaque lue dans `overlayDepthUniforms`, biais
    `OVERLAY_DEPTH_BIAS` converti en profondeur normalisée et multiplié par
    le facteur du matériau, uniform `uOverlayBiasScale` : 1 par défaut, 0,1
    pour les anneaux d'unité ; un matériau cloné doit être re-marqué).
    Marqueur d'ordre de déplacement (`render/moveOrderFeedback.ts`,
    2026-11-20) : sur cette couche, deux matériaux par marqueur, choisis à
    l'ordre selon la case (`spawn(..., explored)`) : terrain connu,
    depth-aware ; case jamais explorée, `depthTest: false` et pastilles à la
    hauteur du point cliqué (rien du relief inexploré ne transparaît).
    `FogOfWarPass.render` rend la couche 0 dans sa cible, compose, puis rend
    la couche 1 par-dessus avec la DepthTexture de la cible, et coupe le test
    ensuite. Sans passe (éditeur, test de scénario), la caméra a la couche 1
    activée (`Renderer`) et ces objets se rendent comme les autres. Utilisé
    par `render/unitSelectionRing.ts` (qui expose aussi `selectionPulseScale`
    : échelle du flash de sélection, appliquée par `BattleSelection.sync`
    après `pulse()` et par `main.ts` sur les anneaux d'inspection),
    `render/resourcePiles.ts`, `render/rallyMarkers.ts` et la plaque de
    placement (`main.ts`). Tests : `tests/game/overlay-profondeur-jeu.cjs`,
    `mist-clouds-fog-jeu.cjs`, `selection-flash-jeu.cjs`.
  - Sources chaudes avec supports (2026-11-08) : `render/fireProps.ts`
    (`buildCampfire`, `buildTorch` : un mesh éclairé fusionné à couleurs par
    sommet et un mesh de flammes par objet ; `flameMaterial` partagé, cônes
    animés en vertex shader par `tickFlames` ; `disposeFireProp` ; matériaux
    partagés marqués `userData.sharedMaterial`, jamais libérés par
    `disposeWallPieceView`). `render/palisade.ts` ajoute deux torches par
    porte dans un sous-groupe `palisade_torches`, face intérieure des
    montants (−Z local, côté des traverses). `render/warmLights.ts` pose le
    feu de camp depuis la disposition du camp (`place`, point local
    `CAMPFIRE_LOCAL` = (+0,8 ; +3,0) de l'Hôtel de ville, convention
    `core/orientedBox.ts` ; sous l'axe du clocher depuis le 2026-11-08),
    reçoit chaque image
    les portes vivantes du joueur (`syncGates`, `main.ts`), le point visé et
    la caméra de l'image (`setFocus(x, z, renderer.camera)` : champ de vue,
    G81), affecte un réservoir de quatre PointLights (`GATE_LIGHT_POOL`) aux
    portes dont la portée atteint le cadre puis aux plus proches (`animate` :
    jamais d'échange entre deux portes utiles ; lumière libérée aussitôt quand
    sa portée quitte le cadre ; chaque lumière suit sa porte par la position du
    segment, `anchorKey`), et fournit feu et portes comme `MistLightSource`
    (`sources`). Le rendu ne lit du `World` que les segments de porte
    vivants.
  - Habillage du relief (`render/reliefLook.ts`, `setReliefLook`,
    `?relief=` lu par `main.ts`), rendu `faceted-plus` seulement :
    `reliefParams()` (null en `baseline` : aucun calcul, rendu inchangé ;
    `setReliefShadows`, `&reliefShadows=on|off`, n'en force que
    `castShadow`). `reliefShadingOf(ctx, ...)` : un ombrage par contexte de
    terrain, partagé par les morceaux d'une même carte.
    `buildStylizedTerrain` émet alors les parois en roche (`rockFacetColor`,
    matériau `rock` sans texture, couleur par facette) au lieu des flancs :
    bords libres (`emitRockEdge`), jupes et autres ruptures ; une bande
    d'herbe sous la crête (dessus de la case, assombri) ; un sommet de bord
    verrouillé n'est plus décalé. `reliefShading` donne, aux coins des cases
    et par hauteur (surface continue), un facteur de couleur (contact au
    pied d'une falaise, creux et bosses) et une normale lissée, interpolés
    dans le triangle de la case ; `buildStylizedTerrain` les applique aux
    dessus et aux lèvres, `appendSurfaceBlend` aux transitions (même
    valeur au même point). Les sommets des dessus ne bougent jamais.
  - Surface active (`render/terrainSurface.ts`) : le champ de hauteur de la
    carte affichée (brouillon de l'éditeur, sinon `currentMap`), fixé par
    `syncActiveTerrain` (`main.ts`) à chaque image et à chaque changement
    de carte ou de relief. Tout élément posé au sol part de `surfaceY(x, z)` :
    unités (`unitViews`, à la position rendue), barres de PV
    (`combatOverlay.project`), décors et bâtiments (`buildObstacleMesh`),
    Baliste, anneaux, apercus de l'éditeur (`buildCellPreview` épouse la
    case par `cellSurfaceMatrix`), zones, grille, débris (cases plates
    seulement), projectiles (départ et arrivée au-dessus de leur sol),
    effets au sol. `intersectTerrain` remplace l'ancien plan y = 0 pour tout
    le pointage à la souris (marche le long du rayon puis bissection ; plan
    exact sur une carte plate). Pinceaux de relief : `intersectSculptSurface`
    (même marche, `marchToSurface`, jusqu'au bas des flancs) : le vide —
    hors carte, trou — est transparent pour le terrain et prolongé par un
    plan de travail à la hauteur des cases voisines (moyenne pondérée par
    l'inverse du carré de la distance, 2 cases de portée,
    `nearestCellHeight`), sinon du dernier point visé (`main.ts`,
    `pickReliefPoint`, `reliefPlaneY`) ; le plan passe devant une case
    touchée plus loin sur le rayon (face d'un flanc vue depuis le vide).
    Renvoie 'terrain' ou 'void', jamais d'interruption du trait. Flèche de la Baliste terminée : posée à sa
    pose d'arrivée (`PlayerArrowView.pose(…, 1)`, fichée au sol de l'impact),
    plus à la dernière image affichée, qui pouvait la laisser en l'air.
    Effets au sol (Soin, Nova, Boule de feu) : disques plats à la hauteur de
    leur centre.
  - Débris de bois décoratifs (`render/board.ts`) : semés seulement sur des
    cases existantes, avec une marge, jamais au-dessus d'un trou.
  - Textures du sol : une seule instance par texture, chargée au premier
    appel puis partagée par tous les plateaux, jamais libérée. Un nouveau
    chargement à chaque reconstruction rendait le sol noir le temps du
    décodage (flash à chaque case ajoutée ou supprimée dans l'éditeur).
    `rebuildEditorBoard` (`main.ts`) libère les géométries et matériaux des
    anciennes dalles et de l'ancienne grille, pas les textures ni les
    ressources partagées des zones.
  - Zones : `createZonesGroup(cells, field)` rend un territoire déjà résolu,
    deux triangles par case sur la surface (`appendCellSurfaceTriangles`,
    mêmes triangles que le sol) et une géométrie par camp, aux couleurs de
    `teamColor`. Partagé par le plateau du jeu (`createBoard`, même
    résolution que la validation du placement) et celui de l'éditeur.
  - Visibilité sur le plateau du jeu : zones visibles en préparation, en
    bataille et pendant la transition de victoire (seule la grille est
    masquée en bataille) ; masquées au retour au menu. Le plateau de
    « Tester le scénario » (`testBoard`) les masque.
- **Décor** : `render/assetLibrary.ts` (chargement et cache des modèles
  glTF/OBJ/FBX) et `obstacleFactory.ts` (construction selon `kind`), partagés
  par le jeu et l'éditeur.
  - Pose : `buildObstacleMesh` mémorise le décalage de pose du modèle
    (recentrage X/Z, base posée au sol en Y, `cloneScaledTo`) ;
    `placeObstacleMesh` place la racine au centre + ce décalage, à la hauteur
    de la surface. Seule fonction de pose (plateau, éditeur, gizmo) : la base
    du modèle est exactement sur le sol, dans l'éditeur comme en jeu.
  - Aspect déterministe : `buildObstacleMesh` crée un `Rng` (`core/rng.ts`)
    à partir de `obstacleAppearanceSeed` (`config/constants.ts` :
    `appearanceSeed` s'il est fixé, sinon hachage du type, du modèle, de la
    taille et de la position du centre). Les fabriques (`rocks.ts`,
    `trees.ts`, `props.ts`, `pickRandom`) tirent tout leur hasard de ce
    générateur : orientation sans `rotationY`, composition des rochers,
    hauteur et modèle des arbres. Une `rotationY` explicite reste
    prioritaire. Le hasard purement cosmétique du plateau (débris au sol)
    reste libre.
- **VFX** : `render/vfx/` (`VfxManager`, `lightPool`, `orbitingSprites`,
  `radialBurst`, `vfxMaterials`) et les vues dédiées (`fireballView`,
  `healVfx`, `tauntVfx`, `telegraph`, `projectiles`, `playerArrowView`,
  `levelUpVfx`, `buildingDamageFx`). `iceNova`, `shadowProjectileView` et
  `recyclageAura` ont été retirés le 2026-11-04 ; `VfxManager` ne gère
  plus que l'impact de Boule de feu.
- **Préchargement** : les modèles riggés sont préchargés au démarrage
  (`main.ts`), pour que la construction d'une silhouette reste synchrone
  ensuite.
- **Sélection et déplacement des unités** :
  - `render/unitSelectionRing.ts` : l'anneau de sélection commun aux unités,
    utilisé par l'éditeur, la préparation et `BattleSelection`.
    - Sa couleur est celle du camp ; la table camp → couleur est le seul
      point à étendre pour d'autres joueurs.
    - La géométrie est partagée, avec un matériau par couleur jamais modifié.
    - L'anneau ignore les rayons, et l'échelle à la racine des modèles est
      compensée.
    - Décors, Baliste et parchemins gardent leurs propres indicateurs. La
      cible d'un ordre d'attaque clignote avec la même géométrie d'anneau
      (`render/attackOrderFeedback.ts`). L'anneau de la Baliste dans l'éditeur garde sa
      forme, mais prend la couleur de son camp via `teamColor` (même règle
      que les unités) ; celui des décors reste doré.
    - Un bâtiment ou la Baliste sélectionnés en préparation
      (`updateBuildingSelectionRing`) ou inspectés en bataille
      (`syncBattleInspection`) portent le même anneau que l'éditeur
      (`createSelectionRing` de `editor/editorScene.ts`, appelé par
      `main.ts`), à la couleur du camp.
  - `render/unitMovePreview.ts` : l'aperçu de déplacement (éditeur et
    préparation).
    - Il affiche des empreintes vertes ou rouges (deux matériaux partagés) et
      des silhouettes translucides, gardées en réserve par classe et par
      camp, réutilisées et masquées, jamais reconstruites au survol.
    - Les matériaux des silhouettes sont des **clones** : une vraie unité
      n'est jamais rendue translucide.
  - `core/gridGroupMove.ts` : le calcul pur et déterministe du plan
    (centre de la formation au point visé, repli dans
    `GRID_MOVE_SEARCH_RADIUS`, tout ou rien). `main.ts` l'appelle avec les
    règles de chaque contexte (`isValidPlacementForUnit` en préparation,
    `canPlaceUnitAt` dans l'éditeur). L'aperçu et le clic utilisent le même
    plan.
  - L'aperçu est recalculé une fois par image, **après** le rendu (voir
    §16 et KI-23).
  - Coût : avec environ 40 unités animées sélectionnées en préparation,
    l'aperçu fait passer d'environ 130-180 à 75-90 images par seconde. Ce
    coût vient du rendu des silhouettes, pas du calcul du plan (moins de
    0,1 ms).

## 12. UI HTML

- Toute l'UI est en DOM par-dessus le canvas, stylée par `ui/style.css`.
- **`DesktopCursorConfinement`** (`ui/desktopWindow.ts`, 2026-11-14) :
  dans la fenêtre Windows seulement, curseur confiné à la fenêtre
  (`Window.setCursorGrab`) tant que la condition fournie par `main.ts` est
  vraie (`isBattleTimeRunning()`, hors éditeur et hors écran plein) ;
  libéré par Échap, par la perte du focus (`blur` et `onFocusChanged`),
  repris au premier clic dans la fenêtre ; `update()` à chaque image du
  rendu ; console `arrowDesktop.cursorGrabbed()`. Dans le navigateur :
  aucun effet.
- **`Screens`** (`ui/screens.ts`) : menus, choix du Héros, arbre de
  talents, paramètres, confirmations, fin de run. Il reçoit des callbacks
  (`ScreenHandlers`) depuis `main.ts` et lit `MetaProgress` pour
  l'affichage. La Boutique de run, l'écran de fin de manche et
  l'avertissement d'or restant ont été retirés le 2026-11-04 (G40) ;
  l'écran de la Forge (`unitUpgradeShop`, jeu figé) le 2026-11-05 (G41) :
  les améliorations, technologies et la Baliste se commandent depuis les
  fiches (`run/entityInfo.ts` : `ownedBuildingInfo(owned, level, run,
  queue)`, `battleBallistaInfo(…, upgrade)` ; actions `upgradeBuilding`,
  `research`, `upgradeBallista`, `cancelProduction`), sans rien figer.
- **HUD et composants** : `economyHud` (or, bois, pierre, population ;
  `goldElement` ancre les popups de pièces), `heroHud`, `waveIndicator`,
  `buildMenu`, `selectionBox`, toasts, `combatOverlay`
  (barres de PV et textes flottants positionnés par projection monde →
  écran ; les textes flottants partagent la classe `floating-text` et la
  durée `MISS_TEXT_DURATION`), `ballistaIndicator` (HUD de la Baliste), `entityInfoPanel`
  (fiche d'entité), `debug` (panneau de debug).
- **Fiche d'entité** : un flux à sens unique.

  ```
  état du jeu (sélection, emplacements, RunState, MetaProgress, World)
    → run/entityInfo.ts (adaptateur pur, §10)
    → EntityInfoViewModel
    → ui/entityInfoPanel.ts (rendu DOM)
  ```

  - `ui/entityInfoPanel.ts` ne calcule aucune statistique : il reçoit
    `EntityInfoViewModel | null`, crée, met à jour ou masque le panneau. Il
    ne reconstruit le DOM que si la forme du modèle change (type, libellés,
    sections) ; sinon il ne réécrit que les textes et largeurs modifiés. La
    barre de PV réutilise les classes de `combatOverlay`
    (`health-bar-track`, `shield-bar`). Les `actions` du modèle deviennent
    des boutons (seuls éléments cliquables du panneau) ; un clic transmet
    seulement l'`id` au rappel fourni par `main.ts` (`onEntityInfoAction`).
  - `main.ts` choisit la sélection courante (`currentEntityInfo`) et décide
    de la visibilité (`isEntityInfoContextActive`). `updateEntityInfoPanel`,
    appelé dans `onRender`, recalcule la fiche immédiatement quand la
    sélection change, sinon au plus toutes les 100 ms.
  - L'inspection d'un bâtiment en bataille (`battleInspectedEntityId`) est
    distincte de `BattleSelection` : un bâtiment n'entre jamais dans la
    sélection RTS, donc dans aucun ordre. `pickBattleInspectableBuilding`
    retient une Mine, une Caserne ou une Forge pointée, ou le bâtiment dont l'empreinte
    au sol contient le point visé (seul critère pour la Baliste) ; une unité
    sous le curseur passe avant. L'id est abandonné hors bataille, puisque
    les ids repartent de 1 après `world.clear()`.
  - L'éditeur n'utilise pas la fiche.
- **Disposition** (Survie, 2026-11-02) : HUD du Héros en haut à gauche,
  indicateur de vague en haut au centre, debug replié (FPS) en haut à
  droite avec la fiche dessous, barre d'XP du Héros en bas sur toute la
  largeur, bouton Construire en bas à droite, HUD économique à côté ; dans
  « Tester le scénario » : HUD de la Baliste en bas au centre. Les HUD
  d'or et de population séparés, le panneau de placement, la zone
  « Vendre » et la barre d'inventaire (`goldHud`, `populationHud`,
  `placementPanel`, `sellZone`, `inventoryBar`, `unitUnlockToast`) ont
  été supprimés le 2026-11-04.
- **Règles transversales** :
  - pas de dialogue natif (`alert`/`confirm`), sauf dans l'éditeur : alerte
    de carte invalide, confirmation avant de perdre une carte non
    enregistrée, et avertissement `beforeunload` du navigateur ;
  - menu contextuel du navigateur désactivé sur `document.body` (`main.ts`) ;
  - `user-select: none` global, sauf pour les champs de saisie.

## 13. Éditeur de maps

| Fichier | Rôle |
|---|---|
| `editor/editorState.ts` | État pur : obstacles, unités, bâtiments de scénario (`buildings`, emprise lue dans `data/buildings.ts`, `canPlaceBuildingAt`), cellules, territoire explicite (`territory`, `undefined` tant qu'il n'a pas été modifié) avec index résolu en cache (`territoryOwnerAt`, invalidé à chaque changement de cellule ou de territoire), position de la Baliste (`ballista`, `ballistaExplicit`), sélection, outil actif ; instantanés pour l'historique (`objectsSnapshot`, `mapShapeSnapshot`, `territorySnapshot`) |
| `editor/editorScene.ts` | Construction des meshes (réutilise les fabriques du jeu), fantômes des outils de pose, aperçus de cellule, anneau de sélection des décors (doré) et de la Baliste (couleur de son camp, fixée par `main.ts`) |
| `editor/editorUI.ts` | Interface DOM : barre du haut, colonne de gauche (outils, catalogue `DECOR_CATALOG`, recherche), panneau de propriétés, ligne d'état, panneaux repliables, mesure de l'espace libre (`getViewportInsets`) |
| `editor/history.ts` | Pile de commandes undo/redo (`{undo, redo}`) ; la coalescence d'un geste en une commande est faite par l'appelant |
| `editor/mapSerializer.ts` | `MapDef` ↔ JSON (export par téléchargement, import par fichier) ; `territory` et `ballista` écrits seulement s'ils sont explicites, `buildings`, `elevationCells` et `surfaceCells` (triés par z puis x, entrées invalides écartées au chargement) seulement s'il y en a |

L'orchestration reste dans `main.ts` :

- cache de meshes par id d'obstacle, réutilisés tant que le décor ne bouge
  pas ; après un déplacement au gizmo (et son annulation ou rétablissement),
  le mesh est reconstruit (`rebuildEditorObstacleMesh`) pour montrer
  l'aspect qu'aura le décor à sa nouvelle position. L'annulation remet
  aussi l'absence de `rotationY` (`applyEditorObstacleTransform`) ;
- `TransformControls` en translation seule ;
- rotation par l'anneau de sélection, Ctrl+molette, boutons du panneau et R ;
- historique : une commande par geste, par instantanés de l'état
  (`pushEditorObjectsCommand`, `pushObstacleRotationCommand`,
  `applyEditorMapShape` pour la Taille) ;
- relief : `EditorState` garde `elevationMap` (sparse) et un
  `heightField()` en cache ; la sculpture (`reliefBrushPlanAt` →
  `sculptRelief`, `isLocked`) refuse de changer une case occupée
  (`isCellOccupied` : bâtiment, Baliste, obstacle / structure, unité) ; `canPlaceBuildingAt`,
  `canPlaceBallistaAt` et `canPlaceObstacleFootprintAt` (décor de plus d'une
  case) exigent une emprise plate (`flatLevelOver`) ; `mapShapeSnapshot`
  inclut le relief. Murs V2 : les cases de leur ligne verrouillent le relief
  (`isCellOccupied`) ; une ligne ne franchit jamais une falaise
  (`checkWallLine`, `crossesCliff`) ;
- pinceaux (Territoire, + Case, − Case) : un seul mécanisme de trait
  (`startBrushStroke`, `brushAt`, `endBrushStroke`). Chaque case survolée est
  traitée une fois par trait, le plateau n'est reconstruit que si une case
  change, et le relâchement crée une seule commande d'historique
  (instantanés `territorySnapshot`, plus `mapShapeSnapshot` pour les
  cases) ;
- camp des unités : `EditorState.territoryOwnerAt` à la pose et au
  déplacement ; une case neutre est refusée par `canPlaceUnitAt` ;
- état non enregistré : `editorCleanExport` mémorise l'export (JSON, cases
  et territoire triés) du dernier état enregistré ; `isEditorDirty` le
  compare à l'export courant, recalculé au plus une fois par image.
  `confirmDiscardEditorDraft` centralise les confirmations ; l'historique
  n'intervient pas dans ce calcul ;
- cadrage : `updateEditorViewport` transmet les marges de l'interface à la
  caméra (ouverture, repli d'un panneau, redimensionnement, retour de test),
  `frameEditorMap` cadre la carte ;
- sélection et déplacement des unités :
  - clic, Maj + clic, rectangle et double-clic ;
  - plan calculé par `core/gridGroupMove.ts` avec `canPlaceUnitAt` ;
  - une commande d'historique par déplacement de groupe ;
  - `editor/` lui-même n'importe pas `core/` ;
- « Tester le scénario » bascule temporairement `currentMap` et lance une
  vraie bataille. La Baliste y est créée par la même fonction qu'en partie
  (`spawnBallistaBuilding`), à `resolveBallistaOrigin(map)` (`config/mapDef.ts`) ;
- le modèle unique de la Baliste (`ballistaPlatform`) est partagé entre le
  jeu, l'éditeur et le test : il est replacé à chaque transition.

Le détail d'usage relève de `EDITOR.md`.

## 13 bis. Atelier de personnage

Outil interne (CURRENT_STATE.md §16 bis), indépendant d'une run.

| Fichier | Rôle |
|---|---|
| `workshop/workshopConfig.ts` | Types purs : emplacements, catalogue, `WorkshopConfig` (pièces `PieceRef` : nom, source, échelle) ; conversion entrée `units.json` ↔ config (`configFromEntry`, `entryFromConfig`), export / import texte |
| `workshop/workshopModel.ts` | Chargement d'un catalogue (`<source>_atelier.json` + `.glb`), `WorkshopModel` : squelette et clips de la source de base, pièces des autres sources liées aux os de même nom (un matériau par source), échelle par pièce (`scaledSkinnedGeometry`), objets tenus (rigides, attachés à l'os : `boneInverse · ajustement · (miroir) · bindMatrix`), teinte, mixer, statistiques |
| `workshop/workshopUI.ts` | `CharacterWorkshop` : écran DOM, renderer et caméra orbitale propres, presets (dont presets fixes de cavalerie via `buildToonUnitModel`) |

- `main.ts` crée l'Atelier à la première ouverture (`openCharacterWorkshop`)
  et revient au menu à sa fermeture. Le menu ne l'expose que par
  `ScreenHandlers.onOpenWorkshop`.
- Le pipeline (`tools/toon-units/build_toon_unit.py`, `hand_piece`) et
  l'aperçu font le même calcul : miroir par le plan sagittal des mains au
  repos, ajustement `T(prise + décalage) · Rx · Ry · Rz · S · T(−prise)`
  en axes glTF du modèle. Même chose pour l'échelle d'une pièce
  (`scale_piece` / `scaledSkinnedGeometry`) : `v' = c + s·(v − c)`, où `c`
  est la moyenne des articulations au repos pondérée par les poids du
  sommet (4 plus forts, normalisés). Les os ne changent pas.
- Unité mixte : le pipeline importe le FBX de chaque autre source et passe
  ses pièces sur l'armature de l'unité, avec un matériau par source. Dans
  l'aperçu, les maillages des autres sources sont liés aux os de base en
  liaison « attached », ce qui rend leur place dans la scène sans effet.
- Le renderer de l'Atelier tourne seulement quand l'écran est ouvert ; la
  boucle du jeu n'est pas modifiée.

## 13 bis A. Bâtiments d'atelier et Atelier de bâtiments (2026-11-28)

Bâtiments faits de nos propres pièces (CURRENT_STATE.md §16 quater,
DESIGN_DECISIONS.md G85). **Jeu ordinaire** (depuis le soir du 2026-11-28) :
les modèles **validés** (`public/batiments/index.json`, liste `jeu` :
l'Hôtel de ville, la Maison, et depuis le 2026-11-29 l'Auberge, la palissade,
sa porte et la Caserne, puis les suivants, dont la Baliste le 2026-11-30) remplacent les modèles achetés ou le rendu procédural de leur
type de bâtiment, sans paramètre. **Aperçu**
`batiments=atelier` : les brouillons (aucun depuis le 2026-11-30), les variantes
d'essai et le panneau du niveau visuel. Le modèle d'un bâtiment se choisit par son **type** : l'obstacle
d'un bâtiment gameplay porte `ObstacleDef.buildingId` (posé par
`main.ts`, `gameplayBuildingObstacle`), et `render/buildings.ts` prend
`atelierModelOf(buildingId)` (essai, puis modèle validé, puis brouillon) ;
un décor de carte (sans type) garde son modèle acheté.

| Fichier | Rôle |
|---|---|
| `data/buildingModels.ts` | Format pur, sans rendu : `BuildingModel` (JSON versionné, `format: 'arrow-tactics-batiment'`, `version: 3` à l'écriture, versions 1 à 3 à la lecture), `PIECE_KINDS` (seize formes : libellé, famille, matière et taille de départ, aide d'orientation ; **l'identifiant d'un type est celui du fichier, ne jamais le renommer** ; `torche` depuis le 2026-12-01 : aucune géométrie fusionnée, `render/buildingKit.ts` pose à sa place la torche de `render/fireProps.ts` (`buildTorch`, flammes animées dans le shader, aucune lumière), dans `BuiltBuilding.torches` en jeu et en enfant du maillage de la pièce dans l'atelier ; refaite à chaque niveau), `PIECE_FAMILIES`, `PIECE_MATTERS` (quatorze matières, dont `toile-faction`, et `terre`, `feuillage` depuis le 2026-11-30), pièces (`type`, `matiere`, `position`, `rotation` en degrés XYZ, `taille`, `niveau`, `jusqu`, `remplace`, `partie: 'tourelle'`, `graine`), ancres (`entree`, `foyer`, `visee` — avec `hauteurs` facultatives depuis le 2026-11-30 : hauteur du pivot à chaque niveau, lue par `viseeAtLevel` —, `tir`, et pour un bâtiment à cour `depot`, `recrues`), `collisions` facultatives (rectangles au sol), `moduleRempart` facultatif (2026-11-29 : pièce de mur — longueur de référence, face extérieure, battants `articulations` avec préfixe des pièces, gond et ouverture), `parseBuildingModel` (validation, erreurs lisibles), `serializeBuildingModel` (une pièce par ligne, valeurs au millième), `piecesAtLevel` (règle des niveaux), `definedLevels`, `buildingPlanOf` (plan au sol d'un modèle à collisions) |
| `config/buildingPlans.ts` | **Plan au sol** d'un bâtiment à cour (2026-11-28, forum), pur, sans `data/` : `BuildingPlan` (emprise, ancre d'entrée, murs, dépôt, recrues, repère du bâtiment), `BuildingPlans` (par bâtiment du jeu) ; passage en monde, rotation comprise : `planToWorld`, `planRectBox`, `planFootprintBox`, `planEntrance`, `planExitDirection`, `planExitPoint` (sortie d'une recrue), `planParvis` (raccord des chemins) |
| `render/buildingKit.ts` | Constructeur **unique** : géométrie générée de chaque pièce (`pieceGeometry`, déterministe : tirages de la graine et du nom de la pièce), un générateur par forme (rondin et pieu, poutre et planche, demi-rondin, contrefiche, pans en rangs, à clin et en bardeaux, quatre pierres, tonneau, toile), palettes par matière ; **toile de faction** : palette tirée de `config/factions.ts` à la construction (`factionClothPalette`, option `faction`, Bleu par défaut, gardée dans `BuiltBuilding.faction` pour les reconstructions) ; `buildBuildingModel(model, niveau, { separe, faction })` : pièces fusionnées (jeu : un maillage `atelier_corps`, plus `atelier_tourelle` posée sur l'ancre `visee`) ou un maillage par pièce (atelier) ; `rebuildBuildingModel` (autre niveau sans toucher aux maillages) ; `buildingFingerprint(model, niveau, faction)` / `geometryFingerprint` (contrôle) |
| `render/buildingAtelier.ts` | Chargement des modèles (`loadAtelierModels`) : `public/batiments/index.json` (`fetchRepositoryIndex` : `modeles`, `jeu`), puis les modèles validés (jeu ordinaire) ou tous (aperçu `batiments=atelier`, lu dans l'adresse), variante d'essai du stockage local (`essaiModele=1`, clé `arrowTactics.batiments.essai`), `atelierModelOf(type)`, `atelierFactionOfKey` (faction du propriétaire d'après la clé d'équipe du modèle acheté remplacé : `blue_` = le joueur), `atelierBuildingPlans` (plans au sol des modèles à collisions, lus par `main.ts` avant la génération du monde), instances suivies (`createAtelierInstance(model, faction)`), niveau visuel commun (`setAtelierVisualLevel`, niveau choisi qui passe avant les rangs), rang visuel par type (`setAtelierRankLevel`, depuis le 2026-11-29 : Camp d'archerie, Scierie et Camp de mineur, donné par `main.ts` `syncAtelierRankLevels` pour les types `BuildingDef.modelLevelFollowsRank`), contrôles en lecture seule `window.arrowBatiments` : `etat()` (modèles, niveau, niveau choisi, rangs, niveaux montrés en scène, empreintes des géométries en scène), `sommetsDans(id, min, max)` (sommets du corps en scène d'un modèle dans une boîte de son repère : une pièce essayée est-elle au bon endroit ?), `couleursDans(id, min, max)` (couleurs de ces sommets : pierre grise, toile bleue…) et `plans()` |
| `buildingWorkshop/buildingWorkshopUI.ts` | `BuildingWorkshop` : écran DOM (styles `.workshop` de l'Atelier de personnage, compléments `.bw-*`), renderer propre, caméra orbitale ou « vue du jeu » orthographique, poignées `TransformControls`, historique `EditorHistory`, pièces de départ par familles, type et variante d'une pièce, couleur d'aperçu des toiles de faction (jamais enregistrée), ancres de dépôt et de recrues, collisions (rectangles rouges au sol, champs réglables), import / export, essai dans le camp ; contrôles en lecture seule `window.arrowBuildingWorkshop` (`state()` avec `faction`, `screenOf(id)`, `boxOf(id)` : boîte exacte et sommets d'une pièce, `colorsOf(id)` : couleurs d'une pièce, `scene()`, `camera()`) |
| `ui/atelierPreviewPanel.ts` | Petit panneau de l'aperçu du camp (niveau visuel 1 à 10, lien vers l'atelier), absent sans `batiments=atelier` |
| `render/wallModels.ts` | **Remparts d'atelier** (2026-11-29, palissade et porte validées) : une pièce de mur (segment ou porte, ligne A → B) habillée par le modèle à `moduleRempart` de son type (`wallModelFor`, par `atelierModelOf`), appelé par `render/palisade.ts` (`buildWallPieceView`, options `outward`, `live`, `joints`). Morceaux du modèle par niveau (cadre fixe et battants, calculés une fois, `mergedPiecesGeometry` de `render/buildingKit.ts`), adaptés à chaque pièce : face extérieure hors du camp (demi-tour sinon), nombre de modules et étirement le long de X, onglets aux jonctions entre pièces vivantes (cisaillement, mis à jour quand une voisine apparaît), pied qui suit le sol ; battants dans des groupes posés sur le **pivot du fichier**, comme dans l'atelier (noms des nœuds du fichier, `userData.doorOpenAngle` lu par `BuildingView` ; `userData.leafDepth` : milieu de l'épaisseur du battant depuis son gond, où se posent ses pieux défensifs ; l'assemblage battant / poteau — montant d'appui, rive, gond — est dans le modèle de la porte), torches sur la face intérieure du cadre ; géométries refaites en place à un changement de niveau visuel (`onAtelierLevelChange`). Contrôles en lecture seule `window.arrowRemparts` : `etat()` (pièces en scène et leur adaptation, gond de chaque battant), `empreinte(porte, niveau)` |

- **Mêmes données, même constructeur.** L'atelier et le jeu lisent le même
  `BuildingModel` et appellent le même `buildBuildingModel`. La seule
  différence est l'assemblage : un maillage par pièce dans l'atelier (pour la
  sélection et les poignées), pièces fusionnées en jeu (un appel de dessin par
  bâtiment). Les géométries de pièces sont identiques.
- **Branchements dans le jeu** (actifs pour un type qui a un modèle validé,
  ou pour un brouillon dans l'aperçu ; sinon, modèle acheté) :
  `render/buildings.ts` (`createBuildingObstacle` : modèle d'atelier du type
  du bâtiment à la place du modèle KayKit, sans mise à l'échelle de l'emprise),
  `render/ballista.ts` (`buildBallistaTowerPlatform` : socle et tourelle
  d'atelier, mêmes pivots — `ballista.rotation.y`, hauteur de départ du tir —,
  recul bref au tir ; sans pièces `tourelle` (2026-11-30, Baliste en dix
  niveaux), `mountEngineOnPlatform` pose l'engin FBX du jeu (`buildBallista`) sur
  le pivot du niveau montré et le remonte à chaque changement de niveau
  (`onAtelierLevelChange`) ; `main.ts` relève alors le départ du trait
  (`onMountHeightChange`) ; modèle validé depuis le 2026-11-30), `render/palisade.ts`
  (`buildWallPieceView` : rempart d'atelier du type de la pièce de mur,
  `render/wallModels.ts` ; pieux défensifs posés sur ses battants d'après leur
  sens et leur largeur), `render/buildingView.ts` (angle d'ouverture d'un
  battant lu dans `userData.doorOpenAngle`), `render/warmLights.ts`
  (feu de camp et sa lumière posés sur l'ancre `foyer` de l'Hôtel de ville),
  `config/essaiMonde.ts` (`MONDE_REFERENCE` : le camp `village` depuis le soir
  du 2026-11-28 ; `MONDE_ATELIER` en est un alias), `config/startingBase.ts`
  (préréglage `village` : l'Hôtel de ville au centre du camp, sur le feu),
  `main.ts` (`loadAtelierModels` avant la première construction,
  `withBuildingPlans` pour la partie et l'éditeur, bouton du menu,
  `?atelier=batiments`, `?lancer=1` ; depuis le 2026-11-29,
  `gameplayBuildingObstacle` pose aussi `ObstacleDef.entrance`, l'ancre
  `entree` du modèle du type en monde, rotation comprise),
  `sim/systems/buildingProduction.ts` (`findFreeAdjacentCells` : sortie des
  unités produites devant cette entrée, la case la plus proche du seuil
  d'abord ; la simulation ne connaît que le point et la direction),
  `run/entityInfo.ts` (emprise réelle d'un bâtiment à cour dans sa fiche).
- **Repère d'un modèle** : origine au centre de l'emprise, au sol ; entrée vers
  `+Z` (la façade des bâtiments du jeu) ; unité : la case. Une pièce de la
  partie `tourelle` est exprimée dans le repère du pivot `visee`, avant vers
  `−Z` (sens de tir de la Baliste du jeu).
- **Niveaux** : purement visuels dans cette passe. `piecesAtLevel` ne connaît
  que le modèle ; aucun lien avec `buildingLevelOf` ni avec la simulation.
- **Bâtiment à cour** (2026-11-28, forum de l'Hôtel de ville). Chemin des
  données, une seule source, le modèle :
  1. `main.ts` (`survivalMapFor`) lit `atelierBuildingPlans()` après
     `loadAtelierModels` et joint les plans aux réglages du monde
     (`SurvivalRichness.plans`) ;
  2. la génération (Worker compris, où l'adresse est vide : KI-118) les note
     tels quels dans `MapDef.startingBase.plans` ;
     `startingBaseLayoutAt` les rattache aux bâtiments du camp
     (`StartingBaseLayout.buildings[].plan`) ;
  3. `data/villagePaths.ts` en tire la terre du forum (emprise entière et
     parvis devant l'ancre d'entrée ; les chemins des portes partent du parvis
     et contournent l'emprise, rectangle orienté) ;
  4. `main.ts` (`courtBuildingObstacle`, `applyCourtRadius`) résout l'obstacle
     du bâtiment : emprise du modèle (pose, sélection, portée : rayon = demi
     grand côté) et `ObstacleDef.court` en coordonnées monde (pièces de
     collision, point de dépôt, apparition et sortie des recrues).

  La **simulation** ne sait pas d'où vient la cour : `World.spawnBuilding` met
  dans `World.obstacles` les pièces de la cour à la place de l'emprise
  (`blockingPartsOf`), et les retire à la destruction. Un tir ou une poursuite
  vers le bâtiment ignore ses pièces comme son emprise (`isOwnObstacle`,
  `sim/geometry.ts`). `terrainObstacles` les retire aussi. Le dépôt vise le
  point de dépôt (`workGoal`, `point`, portée `COURT_DEPOT_REACH`). Les unités
  produites apparaissent dans la cour (`courtSpawnPoints`). Sans ralliement,
  l'orchestration leur donne l'ordre d'aller au point de sortie
  (`ProductionSpawnEvent.exit`). Sans cour, rien ne change.
- Le renderer de l'atelier ne tourne que lorsque l'écran est ouvert. Tant
  qu'il l'est, ses touches sont interceptées en phase de capture et ne
  parviennent pas aux raccourcis du jeu.

## 13 ter. Équipement, items, butin, Éditeur d'items

- Données : `data/equipment.ts` (raretés, emplacements, format d'item,
  **banque** `EQUIPMENT` : 2 items par emplacement, `archetype`, `stats`
  au niveau 1 + `scaling` par niveau, `statsAtLevel`, `ItemInstance` ;
  2026-11-05, G46), `data/loot.ts` (sources et tables de butin, tirage
  déterministe).
- Récompense de vague : **retirée le 2026-11-20** (`run/waveRewards.ts`,
  `ui/waveRewardPanel.ts`, `RunState.pendingRewards`, `takeWaveReward`
  supprimés) ; `applyWaveVictory(run)` ne fait plus qu'incrémenter la vague.
  L'action d'inventaire `acquire` (règle unique d'acquisition, §13
  octodecies) reste, sans appelant côté vagues.
- Run : `run/heroEquipment.ts` (inventaire pur et sérialisable,
  `resolveEquipmentBonus` → `HeroEquipmentBonus` en unités internes,
  visuels tenus, description des items).
- Simulation : `Entity.hero.equipment` (bonus résolus, jamais d'id
  d'item), `World.queueHeroEquipment` (appliqué au début du pas suivant),
  `refreshHeroStats` (`sim/systems/hero.ts`), `Entity.onHit` (compteurs des
  effets d'arme, `combatSystem`), `World.itemDrops` / `dropItem` et ordre `pickupItem`.
- Rendu : `render/toonCatalogue.ts` (catalogues et objets tenus, partagé
  avec l'Atelier : `createHeldPiece`), `render/heroEquipmentView.ts` (arme
  / bouclier du Héros, outil temporaire), `render/itemDropViews.ts`.
- Outils : `workshop/workshopStage.ts` (scène d'aperçu partagée Atelier /
  Éditeur d'items), `itemEditor/` (`itemEditorConfig.ts` pur, UI ; section « Projectiles » depuis le 2026-12-01).
- **Apparence des projectiles** (2026-12-01) : `data/projectileStyles.ts` (pur : quatre familles `archer`, `tower`,
  `ballista`, `fireball`, styles d'origine, lecture bornée et export de `public/projectiles.json`) ;
  `render/projectileStyles.ts` (styles en vigueur, chargés par `main.ts` au démarrage, remplacés en direct par
  l'éditeur ; `buildArrowMesh`, flèche réglable en trois boîtes, identique à l'ancienne avec les réglages
  d'origine). Lus par `render/projectiles.ts` (Archers, Tour), `render/playerArrowView.ts` (carreau : modèle importé
  recoloré ou flèche réglable) et `render/fireballView.ts` (taille, couleurs, arc). Rendu seulement : la simulation
  ne lit aucun style.

## 13 quater. Camps neutres et coffres

- Carte : `MapDef.camps` (`MapCampDef`, objet **sémantique** depuis le
  2026-11-04 : `kind`, `x`, `z`, `level?`, `facing?` = dos du camp,
  `guardOverrides?`), produit par `placeCamps`
  (`config/maps/proceduralSurvival.ts`, liste `CAMP_SITES`) ou posé dans
  l'éditeur. **Tout le dérivé** (rayon `CAMP_CLEAR_RADIUS`, coffre, postes
  de garde, décor en props traversables, barils) vient d'une seule fonction,
  `campLayoutOf` (`data/campLayout.ts`), partagée par le générateur,
  l'éditeur et le jeu ; `expandMapCamps(map)` ajoute décor et barils aux
  listes concrètes **une fois**, à la consommation (`survivalMapFor`, carte
  de « Tester le scénario »), jamais dans le fichier. Un fichier plus ancien
  (coffre, postes, décor écrits) est converti par `mapSerializer.ts`
  (`readLegacyCampCleanup`). `CampKindDef.layout` (`small` / `large`) et
  `shortName` (catalogue) complètent `data/camps.ts`.
- Données : `data/camps.ts` (`CAMP_KINDS` : gardes, détection, laisse,
  régénération, table du coffre, or), `data/loot.ts` (tables,
  `ENEMY_LOOT_TABLES`).
- Résolution : `run/camps.ts` (`campSpecOf` : objet sémantique + type +
  `campLayoutOf` → `CampSpec`, niveau des gardes = override, sinon niveau
  du camp, sinon 1), appelée par `main.ts` à la mise en place de la
  bataille.
- Simulation : `sim/systems/camps.ts` (`campSystem` avant le ciblage,
  `campClearSystem` après les morts, `isChestLocked`),
  `World.addCamp / camps / chests / campEvents / lootEvents`, butin à la
  mort (`Entity.lootTableId`, tiré une fois), ordre `openChest` (travail
  du Héros). Champs génériques d'entité : `campGuard` (poste, retour,
  calme), `huntZone` (zone de chasse lue par `targetingSystem` à la place
  de l'aggro).
- Rendu : `render/campViews.ts` (flammes, lumière, coffres). La
  découverte d'un camp (brouillard) reste côté `main.ts`.
- Extensible : plusieurs camps par carte (ids = indices), types de camp
  et tables par niveau, coffres sans camp (`Chest.campId` null).

## 13 quinquies. Inventaire unique, économie, contrôles

- `sim/inventory.ts` : inventaire RPG pur (cases d'équipement seulement :
  aucune ressource, KI-63 close le 2026-11-03 ; les ressources vont dans
  `Entity.cargo`, §13 nonies), actions (`InventoryAction`),
  `resolveEquipmentBonus` (données fixes des items au niveau de l'exemplaire :
  `InventorySlot.level`, `equippedLevels` ; `HeroEquipmentBonus.damage` =
  physique, `magicDamage` à part ; un inventaire sans niveaux vaut 1). État : `Entity.hero.inventory` ; l'interface
  passe par `World.queueInventoryAction` (pas suivant) ; `run/heroEquipment`
  ne garde que descriptions et visuels.
- Données : `data/resources.ts` (sources, outils, cargo), `data/hero.ts`
  (`HERO_INVENTORY_SLOTS`), `data/loot.ts` (`ENEMY_GOLD_DROPS`),
  `data/equipment.ts` (`BODY_LAYOUT`, torse / bras / jambes).
- Or au sol : `World.dropGold` (tas = `resourcePiles`, ressource `gold`),
  `World.goldDropBonus` (talent résolu par `main.ts`).
- Interface : `ui/economyHud.ts`, `ui/heroInventory.ts` (grille,
  silhouette, glisser-déposer HTML5, infobulle) ; `main.ts` :
  `rtsCommandIds` (unités sélectionnées seulement depuis G47), `updateEdgeScroll`, cercle du Soin,
  `arrowEconomy` (console). `run/userSettings.ts` : vitesse caméra (clé
  propre). `config/maps/blankMap.ts` : carte vierge de l'éditeur.

## 13 sexies. Destructibles, production, réparation

- Barils : `BUILDINGS.barrel`, `World.addDestructible` (entité bâtiment
  de l'équipe adverse, `Entity.destructible`), butin `DESTRUCTIBLE_LOOT`
  (`World.dropResource`), ciblage automatique exclu (`targeting.ts`),
  rendu `render/destructibleViews.ts`. Carte : `MapDef.destructibles`.
- Production : `buildingProduction.ts` (cases devant le bâtiment ; devant
  son entrée, `ObstacleDef.entrance`, pour un bâtiment habillé par un modèle
  d'atelier, depuis le 2026-11-29),
  `Entity.rally`, `World.queueRallyPoint`, `ProductionSpawnEvent.rally`
  (ordre de déplacement donné par `main.ts` à l'apparition) ;
  `render/rallyMarkers.ts`.
- Réparation : ordre `repair` (capacité générique `canRepair` de
  `sim/orders.ts` : Héros et Villageois ; `RepairJobState` porté par
  `HeroState.repairJob` ou `WorkerState.repairJob`, suivi partagé
  `syncRepairJob` / `repairAtSite` dans `sim/systems/hero.ts`, appelé par
  `heroWorkSystem` et `workerSystem` ; événement `repairEnd`, `heroId` =
  unité réparatrice), coût `run/buildingRepair.ts`, paiement et
  remboursement dans `main.ts` (registre par `repairId`, refus de commande
  remboursé ; bouton de fiche `startRepairOfInspected` et clic droit
  `startRepairByUnits`, réparateur sélectionné le plus proche).
- Dépôt des ressources : `BuildingDef.dropOff` seul décide (Hôtel de ville
  universel depuis le 2026-11-08, Scierie, Camp de mineur ; la Baliste n'en
  a plus) ; `nearestDropOff` (`sim/systems/cargo.ts`) et `WorkLookups.isDepot`
  ne connaissent aucun id. Sans point valide : `cargoFullNoDropOff`, cargo
  gardé.
- Défense locale (2026-11-08) : `sim/damage.ts` cumule les dégâts reçus dans
  `Entity.damageTaken` ; `sim/systems/localDefense.ts` (après toutes les
  sources de dégâts du pas, avant `deathSystem`) le consomme et remet à
  zéro, alerte au plus une fois par seconde par bâtiment
  (`World.defenseAlerts`), et donne l'ordre `defend` (`UnitOrder`, point
  d'approche `defenseApproachPoint`) aux unités de `canDefendLocally`
  dans `LOCAL_DEFENSE_RADIUS` (22 cases, constante de simulation).
  `movementSystem` suit `defend` comme un `move` tant que `targetId` est
  nul (arrivée : Garde, sans événement) ; `targetingSystem` le traite comme
  la Garde ; fin par le système (bâtiment perdu, `LOCAL_DEFENSE_TIMEOUT`,
  `LOCAL_DEFENSE_LEAVE_RADIUS`) ou par le watchdog de navigation.
- Retour jaune des ordres manuels : `main.ts` lit `World.commandResults`
  (seules les commandes du joueur y passent) et pulse `resourceSelectionRing`
  (récolte), `resourcePileViews` (tas), `depotTargetRing` (dépôt,
  réparation) ; une décision automatique de la simulation ne produit aucun
  `CommandResult`, donc aucun pulse.
- Portes manuelles : `Entity.wall.door.locked`, `World.setDoorLocked`,
  actions `lockGate` / `unlockGate` de la fiche (`withRealtimeActions`,
  `onEntityInfoAction`), ligne « Porte » dans `battleBuildingInfo`.
- Murailles diagonales : supprimées avec le Wall V1 (2026-11-02, §13 octies).
- Défaite : `World.isBaseLost` (Hôtel de ville depuis le 2026-12-01 ; la Baliste pour un camp sans Hôtel de ville).
  Étourdissement : `Entity.stunTimer`, posé par `sim/playerArrow.ts`, décompté par `movementSystem`, respecté par
  le mouvement, le combat et les capacités. HUD : `ui/actionProgress.ts`.

## 13 septies. Niveau d'unité, règles de survie, sol du village, HUD officiel

- Niveau d'unité : `data/unitLevels.ts` (`normalizeUnitLevel`,
  `resolveUnitLevel` : explicite > règle > 1, `unitLevelFromUpgradeLevel`),
  `Entity.level`. La simulation reçoit un niveau **résolu** et n'en dérive
  aucune stat : `World.spawn` / `spawnBuilding` → 1, `spawnHero` →
  niveau de la progression (synchronisé par `gainHeroXp`), `addCamp` →
  `CampSpec.guards[].level`. Résolution : `run/camps.ts` (`campSpecOf` :
  poste > camp > 1), `main.ts` (`rememberPlayerUnitLevel`,
  `rememberEnemyUnitLevel`, `setupTestBattle` pour `MapUnitPlacement.level`).
  Fiche : `run/entityInfo.ts` (`battleUnitInfo`, `battleGroupInfo` lisent
  `Entity.level` ; l'ancienne table `battleUnitLevels` de `main.ts` est
  supprimée).
- Format de carte : `MapUnitPlacement.level`, `MapCampDef.level`,
  `guardPosts[].level`, `MapDef.survivalRules` et `usesHeroRtsRules`
  (`config/mapDef.ts`). Les règles de la Survie Hero RTS se lisent par
  `usesHeroRtsRules`, jamais par `MapDef.generator` (graine seulement).
  Générateur : `config/maps/proceduralSurvival.ts` (`generatedCampLevel`,
  point d'entrée d'une future difficulté procédurale). Éditeur :
  `editor/editorState.ts` et `editor/mapSerializer.ts` conservent le niveau
  des unités.
- Sol du village : `render/settlementGround.ts` (calcul pur des cases),
  `Board.terrain` = `ChunkedTerrainView` (`render/board.ts`,
  `render/terrainChunks.ts`, `updateSurfaces` : morceaux touchés
  seulement), `main.ts` (`updateSettlementGround` toutes les 0,2 s en
  temps réel, emprises dans l'ordre de pose, remise à zéro à chaque run).
- HUD : `ui/hudDefaultLayout.ts` (`officialHudLayout(largeur)`, format de
  l'export), `ui/hudLayout.ts` (verrou, layout officiel par bloc,
  `ResizeObserver` : un bloc qui change de taille est reposé sur son ancre,
  export depuis la position affichée), `run/userSettings.ts`
  (`arrow-tactics.hud-unlocked.v1`, `arrow-tactics.inventory-window.v1`),
  `ui/heroInventory.ts` (déplacement de la fenêtre), `ui/buildMenu.ts`
  (panneau au-dessus du bouton), `render/spellTargetFeedback.ts` (flash de
  cible validée, groupe `spell-target-feedback`).
- Arbres : `TREE_WOOD_AMOUNT` (`data/resources.ts`),
  `World.resourceNodeAmounts` (bois restant par source, arbres seulement),
  décompte dans `heroWorkSystem` (`HeroWorkContext.nodeAmounts`), ordre
  refusé sur un arbre épuisé (`applyCommands`). Sélection d'une source
  (arbre ou rocher) : `main.ts` (`selectedResourceNodeId`,
  `resourceNodeAtClick` : feuillage à l'écran puis sol, anneau
  `DepotTargetRing`).
- Sources de ressources (2026-11-02) : `HARVEST_NODE_KINDS`, `canHarvestResource`,
  `STONE_DEPOSIT_AMOUNT` (`data/resources.ts`) ; droits :
  `World.harvestPermissions`, à sa valeur de départ (hache et pioche, or
  compris) depuis le 2026-11-05 — aucun bâtiment n'en ajoute plus
  (`run/harvestPermissions.ts` retiré) ; `HeroWorkContext.canHarvest`
  (`workGoal` : outil absent = arrêt, sauf l'unité en cours d'extraction,
  règle générique conservée) ; épuisement générique
  `World.depleteResourceNode` (toute source : obstacles recalculés depuis
  les sources debout, cases libérées) →
  `World.resourceDepletedEvents` → `main.ts` (`handleDepletedResources` :
  souche ou gravats).
- Arbres abattus : `World.fellTree` (appelé quand la récolte vide un arbre,
  `HeroWorkContext.depleted`) → `World.felledTrees`, `World.treeCells` (cases
  d'arbre debout : construction dans `main.ts`), obstacles `terrainTree`
  recalculés et `World.obstacles` remplacé (grille de pathfinding et cases
  reliées au camp recalculées, caches par tableau) ;
  `World.treeFelledEvents` → `main.ts` (`handleFelledTrees` : décor retiré par
  `InstancedDecor.hide`, souche `stump_roundDetailed` ajoutée au plateau).
- Héros : `heroLevelBonus` (`data/hero.ts`, tranches `HERO_LEVEL_GAINS`),
  seule source des gains par niveau.
- Vagues : `WAVE_UNIT_BY_ROLE` (`data/units.ts`) ; `spawnEnemyReinforcements`
  (`main.ts`) crée le barbare et résout renfort, niveau, or
  (`Entity.goldDrop`, lu par `World.rollDeathLoot`) et butin
  (`Entity.lootTableId`) d'après le rôle.
- File de production : `Entity.productionOrders` (`ProductionOrder` :
  unité ou amélioration), `World.queueProduction` / `cancelProduction`,
  `tickProductionOrders` (seule la tête avance) →
  `World.productionUpgradeEvents` ; `PRODUCTION_QUEUE_MAX`,
  `BUILDING_UPGRADE_SECONDS` (`data/production.ts`). Paiement, annulation
  et niveau appliqué : `main.ts` (`productionPayments`,
  `handleProductionUpgrades`, `applyOwnedBuildingUpgrade` dans
  `run/buildingUpgrades.ts`).

## 13 octies. Murs V2 (Palissade) et VFX de montée de niveau

**Wall V1 supprimé** (2026-11-02) : `core/wallTrace.ts`,
`render/wallVisuals.ts`, `sim/systems/gates.ts`, les bâtiments `wall*`,
les champs `placementMode`, `placeOverBuildingId`, `traceCorners`,
`traceHalf`, `modelLengthScale`, `nativeModelPose`,
`outerFaceTowardHostiles`, `footprintFollowsRotation`, `gate`
(`BuildingDef`), `passableForTeam`, `passageOpen`, `modelFacingYaw`,
`wallJoin` (`ObstacleDef`), `Entity.gate`, le mode Muraille de la
préparation et le tracé de l'éditeur. Les modèles KayKit `neutral_wall_*`
restent comme décors (« Obstacles / structures »).

**Palissade V2, géométrique et sans grille** :

| Couche | Rôle |
|---|---|
| `core/wallLine.ts` | pur : `segmentWallLine` (n = ⌊L / nominal⌋ segments égaux), `wallSegmentObstacle` (capsule), distances et intersections, `wallLineCells` (cases A*), `snapWallPoint` / `planWallLine` / `checkWallLine` (aimantation, refus), `wallSegmentAt` (porte, sélection). Aucune donnée de jeu : longueurs et épaisseurs en paramètres. |
| `data/walls.ts` | familles (`WALL_TYPES`, `WallTypeDef`) : épaisseur, segment nominal, longueurs, PV, coût et durée par case, porte. Extensible (pierre, fortifié…) sans code propre. |
| `data/buildings.ts` | pièces `palisade` / `palisade_gate` (`BuildingDef.wallPiece`), pour tout le générique bâtiment (fiche, PV, ciblage, réparation, mort). Sans `cost` : jamais en boutique. |
| `config/mapDef.ts` | `MapDef.walls` (`WallLineDef` : famille, A, B, camp, rangs des portes) ; `dropLegacyWalls` retire les pièces V1 au chargement (journal `[map] anciens murs ignorés`). |
| `sim/world.ts` | `spawnWallLine` (une entité par segment, `Entity.wall` : ligne, rang, A, B, porte), `replaceWallSegmentWithGate`, `setDoorWanted` (camp demandeur allié du propriétaire), `refreshDoorPassages` (nouveau tableau d'obstacles, même contenu). |
| `sim/systems/doors.ts` | portes au pas fixe, avant le mouvement : ouverture immédiate ; fermeture différée tant qu'un corps allié touche la capsule ; chaque changement remplace `World.obstacles` (caches par camp) ; `doorDemandSystem` (automatisme) ignore une porte verrouillée (`door.locked`, 2026-11-08). |
| `sim/systems/localDefense.ts` | défense locale des bâtiments (2026-11-08) : consomme `Entity.damageTaken`, alerte au plus une fois par seconde par bâtiment, ordre `defend` aux unités militaires libres à moins de `LOCAL_DEFENSE_RADIUS` (22 cases), fin d'intervention (bâtiment perdu, temps mort, éloignement). Après toutes les sources de dégâts du pas, avant les morts. |
| `sim/attackRules.ts` | Conditions de l'attaque de base (portée, falaise en mêlée, ligne de tir), partagées par le combat et le déplacement (G60). |
| `sim/relations.ts` | `areAllied` (relation entre camps, extensible) et `canUnitPassGate` (porte ouverte et alliée). |
| `sim/geometry.ts` | `targetDistance` (portée jusqu'à la ligne d'une pièce de mur, ciblage / combat / Tour / engagement), `bodyPathNearStructure`, capsule dans `findBlockingObstacle`. |
| `sim/systems/movement.ts` | collision capsule ; `findPathFrom` (départ A* hors d'une case bloquée, du bon côté) ; `wallApproachPoint` (poursuite d'une pièce de mur : point du mur le plus proche, de son côté, loin des jonctions). |
| `sim/systems/hero.ts` | portée de chantier jusqu'à la capsule ; enchaînement sur le segment suivant de la même ligne (A → B). |
| `render/palisade.ts` | rendu procédural (un mesh fusionné par segment, porte refaite le 2026-11-05 : deux montants sans linteau + deux vrais vantaux `*_door_left/right` construits chacun dans son sens, animés par `BuildingView.setDoorOpenness`), aperçu teinté (`tintWallGhost`). |
| `main.ts` | menu Construire (`wallChoices`), mode de pose (`wallPlacement`, `runtimeWallContext`, aperçu, paiement sur le stock), vues (`wallViews`), `spawnMapWalls`, fiche « Ouvrir / Fermer » (`doorAction`, action `toggleDoor`) ; éditeur : outils `place-wall` / `place-wall-gate`, groupe `editorWallsGroup`. |
| `editor/editorState.ts` | `walls` (historique : `objectsSnapshot`), `wallPieces`, `wallPlacementContext`, `planWallTo`, `wallClick`, `placeGateAt`, sélection `wall`. Même `core/wallLine.ts` que le jeu. |
| `run/buildingRepair.ts` | coût de réparation d'une pièce de mur au prorata de sa longueur. |
| `render/battleSelection.ts` | clic sur une pièce de mur : distance au segment projeté. |

**VFX de montée de niveau** (PROVISOIRE, remplaçable) : la simulation émet
déjà `HeroEvent` `levelUp` (`gainHeroXp`) ; `main.ts`
(`handleHeroEvents` → `playLevelUps`) agrège les niveaux d'un même pas
par Héros, fait réagir le badge (`HeroHud.pulseLevelUp`) et lance
`levelUpVfx.play` (Héros vivant seulement). `render/levelUpVfx.ts`
expose l'interface `LevelUpEffect` (`play`, `tick`, `clear`) et une
implémentation procédurale (`createProceduralLevelUpEffect`, `three`
seul) ; remplacer l'effet = fournir une autre implémentation, sans toucher
à l'XP ni à la simulation.

## 13 nonies. Or monnaie, outils de la Forge, variantes, Sanctuaire, Écurie (2026-11-03)

- **Cargo économique** (2026-11-03, remplace le stock direct) :
  `data/resources.ts` (`CargoResource` = wood | stone | minedGold,
  `ResourceCargo`, `CARGO_CAPACITY`, `cargoResourceOf`), `Entity.cargo`
  (`CargoState` : compteurs, capacité, `returnTo` = tâche à reprendre après
  un dépôt automatique, `auto` = dépôt lancé par la boucle, qui enchaîne
  sur d'autres points). `sim/systems/cargo.ts` (`cargoWork`) : une seule
  boucle récolte → plein → dépôt → retour, partagée par le Héros
  (`heroWorkSystem` appelle `cargoWork` **avant** son repli « cible perdue
  → Garde », pour que le cargo gère lui-même un point détruit) et le
  Villageois (`workerSystem`) ; mort : `loseCargoOnDeath`. **Points de
  collecte par données** : `BuildingDef.dropOff` (Baliste : tout ; Scierie :
  bois ; Camp de mineur : pierre, or extrait), `nearestDropOff(e, entités,
  ressource)` (allié, terminé, vivant, le plus proche), aucun test d'id ;
  `goDeposit` essaie les ressources portées de la plus à la moins portée et
  prend le premier point trouvé ; fin d'un dépôt automatique partiel
  (`auto`) → `goDeposit(…, 'chain')` vers le point suivant, silencieux
  sans point ; point perdu en chemin → `goDeposit(…, 'reroute')`.
  `sim/orders.ts` remet `returnTo` et `auto` à zéro sur tout ordre manuel.
  La simulation ne crédite jamais : elle publie
  `World.cargoEvents` (`cargoDeposit`, `lootGold`, `pilePickup`,
  `cargoFullNoDropOff`, `cargoLost`) ; `main.ts` (`handleCargoEvents`,
  `creditStock`) crédite `RunState.resources` ou `RunState.gold` ; le
  clic droit sur un point de collecte n'envoie `deposit` qu'aux unités qui
  portent une ressource acceptée (sinon message). L'inventaire RPG
  (`sim/inventory.ts`) ne connaît plus les ressources (KI-63 close).
  Rendu : `updateCarryBundle(view, cargo)` ; fiche : `dropOffRows`
  (`run/entityInfo.ts`).
- **Outils** : `data/resources.ts` (`HARVEST_TOOLS` : `axe`, `pickaxe` ;
  `STARTING_HARVEST_TOOLS` = les deux, à tout camp dès le départ, l'or des
  gisements à la pioche depuis le 2026-11-05 (G37) ;
  `STARTING_HARVEST_PERMISSIONS`, valeur par défaut de
  `World.harvestPermissions` ; `HARVEST_NODE_KINDS` : outil, geste, unité,
  quantité). Plus de `goldPickaxe`, de `BuildingDef.unlocksTools` ni
  d'annonce d'outil ; la simulation ne lit que `World.harvestPermissions`.
- **Gisement d'or** : `ObstacleDef.ore: 'gold'` sur un `rock` ; rendu
  `render/rocks.ts` (Rocher E + pépites procédurales, graine = position).
- **Variantes visuelles** : `BuildingDef.modelVariants`,
  `OwnedBuilding.modelVariant`, `RunState.placedBuildingCounts` ;
  `gameplayBuildingObstacle(…, modelVariant)` choisit le modèle.
- **Technologies et niveaux de producteurs** (2026-11-05, G41) :
  `TechnologyDef.site` (id du bâtiment), `BuildingDef.upgradeScope` et
  `rosterBonusPerLevel` ; action de fiche `research` ; voir §10.
- **Producteurs** : tout bâtiment à `recruitmentUnlock` produit par sa file
  (`data/production.ts`) et reçoit le ralliement ; Sanctuaire, Écurie et
  Auberge n'ajoutent aucun code de production.
- **Villageois** : `UnitDef.worker: true` → `Entity.worker` (`WorkerState` :
  geste, minuteur) et `Entity.cargo` (capacité 10, `CARGO_CAPACITY`, 5
  avant le 2026-11-05). Temps par unité : `HARVEST_NODE_KINDS[r].seconds`
  (`data/resources.ts`), × `HERO_HARVEST_FACTOR` (`data/hero.ts`) pour le
  Héros, lus par `cargoWork` ; cadence des clips chop / mine calée dessus
  par `UnitViews` (`HARVEST_STROKES_PER_UNIT`). `sim/systems/workers.ts`
  (`workerSystem`, après `heroWorkSystem`) appelle `cargoWork` ;
  `sim/orders.ts` accepte `harvest`, `pickup` et `deposit` des entités à
  `worker`. Aucune attaque : `damage` 0, `aggroRange` 0 (`data/units.ts`).
  Rendu : kit `villageois` (`toonUnitRig.ts`, `human_villager.glb`, outils
  `tool_axe` / `tool_pick` montrés par `setWorkerTool` selon `working` ;
  rôles `chop` / `mine` sur l'estoc, `gather` / `deposit` sur le repos) ;
  un clip partagé par plusieurs rôles reçoit une action par rôle
  (`buildToonUnitModel`), pour que `UnitViews` distingue l'attaque du
  geste de travail.

## 13 decies. Tourbillon (2026-11-03)

- Données : `data/spells.ts` (`SpellDef.whirlwind`, `WhirlwindEffect`,
  `targeting: 'self'`), `data/heroes.ts` (Paladin : `['heal', 'whirlwind']`).
- Simulation : `HeroState.whirlwind` (`WhirlwindState` : temps, frappes,
  dégâts figés). Lancement (2026-11-05) : `applyCommands` (`sim/orders.ts`)
  ne remplace PAS l'ordre du Héros pour un sort `whirlwind` : il pose
  `HeroState.pendingWhirlwind`, que `heroWhirlwindSystem` (après
  `movementSystem`, avant `heroWorkSystem`) démarre au même pas (mana,
  snapshot, `spellStart`), après avoir avancé les effets en cours ; le
  déplacement et le chemin continuent. Frappes toutes les
  `pulseSeconds` (0,5 s, 10 par effet) par `applyDamageToEntity` ;
  `combatSystem` saute un Héros en Tourbillon ; `applyCommands` refuse
  `cast` et le travail (`'channeling'`), et un sort en recharge
  (`'cooldown'`). Recharge : `SpellDef.cooldownSeconds`,
  `HeroState.spellCooldowns` (posée à la fin de l'effet, décomptée dans
  `heroWhirlwindSystem` pour tout Héros, vivant ou à terre). Événements `spellStart`,
  `whirlwindPulse` (`hits` : cibles touchées, d'où le flash blanc par
  cible dans `main.ts`, `playHitFlash`), `whirlwindEnd`.
- Rendu : `render/whirlwindVfx.ts` (`WhirlwindEffect`, implémentation
  procédurale remplaçable, comme `LevelUpEffect`) ; rotation visuelle dans
  `UnitViews` (`whirlwindSpin`, ajoutée à `rotation.y`, jamais à
  `facing`), vitesse partagée avec les arcs de l'effet
  (`WHIRLWIND_SPIN_RAD_PER_S`). UI : `main.ts` (`heroHudState`, `heroActionProgress`,
  sort sur soi lancé sans ciblage), icône `paladin_whirlwind`
  (`ui/itemIcons.ts`).

## 13 undecies. Éditeur : carte procédurale et éléments de Survie (2026-11-03)

- `main.ts` (`generateEditorMap`) appelle `generateSurvivalMap`
  (`config/maps/proceduralSurvival.ts`) puis `resetEditorWithMap` : une
  seule implémentation du générateur pour le jeu et l'éditeur.
- **Aperçu de la survie** (2026-11-18, `EDITOR.md` §1 ter) : `main.ts`
  `openSurvivalPreview` construit `survivalWorldMap(seed, area)` (la
  fonction de `survivalMapFor`, donc la carte de la partie ; dans un Worker
  depuis le 2026-11-19, `run/survivalWorld.ts`) et un plateau
  `createBoard(map, undefined, { revealAll, groundMist: false, decorChunk:
  128, terrainChunk: 64 })` (`render/board.ts` `BoardOptions`), plus des
  marqueurs (`buildSurvivalPreviewOverlay` : `editorStartMarker` sans les
  sources dérivées, `editorFeatureView` sans le décor des camps, niveau de
  détail `updateSurvivalPreviewDetail`). Pendant l'aperçu, `editorState`
  vaut **null** (tous les gestes d'édition s'arrêtent d'eux-mêmes),
  `loop.timeScale` vaut 0, `setActiveGroundMist(null)`, terrain actif et
  variantes du sol de la carte aperçue (`syncActiveTerrain`),
  `Renderer.setDepthReach(rayon + 40)` (recul et plan lointain) ; la molette
  passe par `zoomSurvivalPreview` (`Renderer.zoomRange`).
  `closeSurvivalPreview` libère le plateau (sol, décors instanciés, touffes,
  ombre de contact, marqueurs) et rend l'ombre de contact et le voile du
  plateau du jeu, la portée de profondeur 0 et le `timeScale` d'avant ;
  appelé aussi par `resetEditorWithMap` et `exitEditor`. Crochet de lecture
  `window.arrowPreview` (état, carte, décors masqués ; tests). Le
  sérialiseur garde `generator.area` (`editor/mapSerializer.ts`).
- `EditorState.features` (`EditorFeature` : camp, tas, destructible),
  sélection `{ kind: 'feature' }`, gabarits `EditorFeatureTemplate`
  (`pile-wood`, `pile-stone`, `barrel`, `start`, `camp:<kind>` ;
  `campKindOfTemplate`), `placeFeatureAt` (camp : `campPlacementIssue`,
  niveau 1, `campFacingFrom` à l'opposé du Départ ; `start` :
  `moveBallista`), `moveFeatureTo` (camp entier, tas, baril ; nouvel objet,
  jamais une mutation, pour les instantanés), `setCampLevel`,
  `startPlacementIssue` (`canMoveBallistaTo` ne demande plus le
  territoire), `survivalValidation` (erreurs / avertissements), constantes
  PROVISOIRES `CAMP_MIN_SPACING`, `CAMP_START_CLEARANCE`,
  `CAMP_RING_OPEN_MIN` ; `survivalRules` et `generator` gardés tels quels.
  `exportMapDef` réécrit `camps` (sémantiques), `resourcePiles`,
  `destructibles` ; `loadMapDefFromFile` les relit (entrées invalides
  écartées, anciens camps convertis).
- Vues : `editorFeaturesGroup` (`syncEditorFeatureViews`, clé = liste,
  positions, niveaux, sélection, Départ) ; un camp = marqueurs (clairière,
  mât) + décor dérivé (`buildObstacleMesh`), coffre, gardes (`buildUnit`),
  barils, tous sous un groupe tagué `featureId` (clic sur une pièce =
  camp entier, avant les décors) ; seuls les marqueurs tagués
  `editorMarker` sont libérés. Marqueur du Départ Survie
  (`editorStartMarker`) ; `ballistaPlatform` visible seulement si
  `ballistaExplicit`. Aperçus : `buildCampPreview`, `buildStartPreview`,
  `updateEditorFeatureMovePreview`. Panneau d'informations :
  `editorInfoLines(state)` + validation (`refreshEditorInfo`, à chaque
  `refreshEditorObjects`). Fiche : `PropertiesSubject` `feature`, champ
  `fields` (`campLevel`, handler `onSetCampLevel`). « Nouvelle carte » =
  `createBlankMap` (sans `ballista`, règles `hero-rts`). Vue globale =
  `resetEditorCamera` (`Renderer.frameBox` sur l'emprise des cases).
- « Tester le scénario » (`testScenario`) : `survivalValidation` bloque sur
  erreur ; carte = `expandMapCamps(exportMapDef(...))` ; `setupTestBattle`
  crée camps et barils comme `startBattle`, et le Héros à côté du Départ
  (`computeArmyFormation`) sur une carte `hero-rts` sans Héros de
  scénario ; la fin « plus de combattant adverse » est ignorée en test sur
  une carte `hero-rts` (défaite ou Échap seulement).

## 13 duodecies. Camp de départ, vitesse, générateur (2026-11-04)

- **Vitesse** : `UNIT_MOVE_SPEED_MULTIPLIER` et `withEffectiveMoveSpeed`
  (`data/units.ts`) appliqués là où la simulation résout les stats d'une
  entité : `World.spawn` (base + overrides d'amélioration) et
  `refreshHeroStats` (niveau + équipement) ; toute lecture de
  `Entity.stats.moveSpeed` (mouvement, prédiction de la Baliste, fiches)
  voit donc la vitesse finale ; `UNITS` garde les valeurs de base. Rendu :
  `UnitViews.createView` multiplie le `timeScale` du clip `walk` de tout
  kit riggé ; cycle procédural (`WALK_CYCLE_SPEED`) idem.
- **Camp de départ** : `config/startingBase.ts` (dans `config/`, car le
  générateur s'en sert ; aucun import de `data/`) : `STARTING_BASE_PRESETS`
  (`basic-camp` : bâtiments relatifs avec façade et variante, enceinte
  polygonale `enclosure = { type, sides, radius, gateLength }` dont les
  lignes de mur V2 sont dérivées (porte = ligne dédiée centrée sur +z,
  `gates: [0]`, `openGates`), unités, Héros), `DEFAULT_STARTING_BASE_PRESET`,
  `STARTING_BASE_MARGIN` ;
  `startingBaseLayoutAt(origin, preset, rotation)` (quarts de tour) ;
  `startingBaseLayoutOf(map)` (`MapDef.ballista` + `MapDef.startingBase`,
  défaut pour une carte `hero-rts`, `none` = aucun) ;
  `startingBaseRotationFor(origin, preset, isOpen)` (porte vers le côté le
  plus dégagé) ; zone réservée en **disque** (`StartingBaseDisc`,
  `startingBaseReservedAt`, `reservedCells`, `reservedContainsCell`,
  `reservedOverlapsDisc`), `bounds` = boîte englobante ; gisements et
  bosquet garantis (2026-11-05 : `preset.deposits` → `layout.deposits`,
  `preset.trees` → `layout.trees` (centres de cases entières, ≥ 6),
  `startingBaseObstacles(layout)` = obstacles ordinaires `rock` 2 × 2
  (`ore: 'gold'` pour l'or) et `tree` 1 × 1, quantités de
  `data/resources.ts`) ;
  `expandStartingBase(map)` (enceinte ajoutée à `MapDef.walls`, gisements
  et arbres à `MapDef.obstacles` à la consommation, comme `expandMapCamps` ;
  rien n'est sérialisé). Éditeur : `editorStartMarker` (`main.ts`) affiche
  les rochers (`userData.startDeposit`) et les arbres
  (`userData.startTree`) ; `startPlacementIssue` compte leurs cases comme
  occupées.
  `WallLineDef.openGates` → `World.spawnWallLine(…, { openGates })`
  (`spawnMapWalls`). Consommateurs : `survivalMapFor` (murs) ;
  `applyStartingBaseToRun` (`main.ts` : bâtiments → `RunState.buildings`
  à pleins PV avec `modelVariant` et `placedBuildingCounts`, unités →
  `RunState.army`) ; `computeArmyFormation` (places du Héros et des
  unités du preset) ; `setupTestBattle` (mêmes bâtiments en bâtiments de
  scénario, mêmes unités) ; éditeur (`EditorState.startingBase`,
  `startingBaseLayoutFor`, `startingBaseLayout`, `startPlacementIssue`
  sur toute l'emprise, `campPlacementIssue` refuse l'emprise ;
  `editorStartMarker` affiche le camp dérivé et le contour, groupe tagué
  `startMarker` = sélection du Départ, ignoré par `pickEditorObjectAt`
  quand le Départ est déjà sélectionné (le clic devient un déplacement) ; `buildStartPreview` montre
  l'emprise et l'enceinte ; `setBallista` restaure la rotation ;
  sérialiseur : `startingBase` lu / écrit, `openGates` des murs conservé).
- **Générateur** (`config/maps/proceduralSurvival.ts`) : zone du camp de
  départ (toutes rotations) en `keepClear`, sans décor ni tas ;
  gisements posés **après** une première `shapeForests` et **avant** une
  seconde qui les voit comme de l'eau (obstacles fixes), avec un anneau
  d'une case gardé dégagé et deux cases sans eau, relief, rampe ni autre
  gisement ; candidat refusé déplacé localement (spirale de 4 cases) ;
  goulets : un « mur » est toute case non accessible depuis le passage
  (flancs de rampe compris) ; `reached` recalculé avec arbres **et**
  gisements ; camps neutres : abords stricts (2,5 cases sans eau, colline,
  rampe ni bord), recherche fine puis repli, arbres retirés jusqu'à 2 cases
  au-delà de la clairière, écart entre camps mesuré de centre à centre ;
  `MapDef.startingBase` écrit avec la rotation choisie.

## 13 sedecies. Passe gameplay du 2026-11-05 (Villageois autonomes, or au contact)

- **Villageois autonomes** : `sim/systems/workers.ts` (`workerSystem`,
  `chooseWork`) ; état dans `WorkerState` (`idleSeconds`, `autoRetryIn`,
  `autoNodeId`, `autoWorked`) ; constantes `WORKER_IDLE_SECONDS` (1) et
  `WORKER_AUTO_RETRY_SECONDS` (5) dans `data/hero.ts`. Inactif = ordre
  `guard`, aucun geste, `cargo.returnTo` nul. Choix : parmi les sources
  valides **et visibles** (`HeroWorkContext.isVisible(x, z)`, 2026-11-05,
  G43), ressource la moins
  travaillée (recolte / dépôt / tas dont la boucle revient à une source),
  puis source visible valide la plus proche, puis id ; ordre `harvest` posé
  directement avec `resetNavigation` (exportée de `sim/orders.ts`). Aucun
  pathfinding spéculatif : un échec (rien récolté) écarte la source au
  prochain essai, après `WORKER_AUTO_RETRY_SECONDS`.
- **Visibilité résolue par l'orchestration** (G43) : `World.visibility`
  (`((x, z) => boolean) | null`, null = tout visible) est posée par
  `main.ts` avant chaque `world.step` à partir du brouillard de guerre du
  rendu (`fogActive()` → `fogOfWar.isVisible`), comme
  `harvestPermissions` ; `World.heroWork()` l'expose en `isVisible`. La
  simulation ne connaît ni `render/fogOfWar.ts` ni l'origine de la
  visibilité ; sans brouillard (tests, « Tester le scénario »), tout est
  visible. Aucun second système de vision.
- **Récolte au contact** (G43) : `workGoal` (`sim/systems/hero.ts`) rend
  aussi `box` (cases bloquantes de la source) et une tolérance par unité
  (`WORKER_HARVEST_REACH` 0,3 pour un Villageois, `HARVEST_REACH` 0,7 pour
  le Héros, `data/hero.ts`) ; `movementSystem` vise `harvestStandPoint`
  (`sim/systems/movement.ts`) : milieu d'une case libre contre un côté de
  la boîte, à `rayon + HARVEST_STAND_GAP` (0,15) du bord, la plus proche de
  l'unité (jamais un coin, jamais le centre : plus d'oscillation en
  diagonale) ; le point retenu doit être **atteignable** : ligne droite
  dégagée, sinon sa case est reliée à l'unité (`reachableHarvestStand`, même grille
  et mêmes obstacles que la poursuite, aucun A* depuis G49, une
  seule fois par ordre, résultat mémorisé dans `NavState`). Aucun côté
  libre ou atteignable (source enfermée, région coupée), ou route perdue
  en chemin : aucun point de travail,
  l'ordre s'arrête au premier pas — ordre manuel (Héros ou Villageois) :
  `finishOrder` avec `OrderEndEvent` `harvest` / `failed` / `unreachable`,
  message « Aucun accès à cette ressource » (`main.ts`, après `world.step`) ;
  source choisie seule par un Villageois : retour en Garde sans événement,
  `autoNodeId` gardé et `autoWorked` faux, donc évitée au choix suivant
  (`workerSystem`), qui a lieu aussitôt après 1 s d'inactivité.
- **Orientation et gestes de travail** (G43, rendu) :
  `UnitViews.setWorkTargetResolver` (posé par `main.ts` : position de la
  source de l'ordre `harvest` dans `World.resourceNodes`) ; `renderedFacing`
  vise cette source dès que l'unité est à l'arrêt en `chop` / `mine` (cap
  fixe, virage progressif, ni `forwardDir` ni animation ne l'écrasent).
  `ClipRole.from` (`render/toonUnitRig.ts`) prête un clip du GLB d'une
  autre unité humaine du pack (mêmes os) : le Villageois joue `workingA`
  (hache) et `workingB` (pioche) du GLB du Héros à 0,65 ; `clipsOfFile`
  charge et met en cache les animations d'un fichier une seule fois.
- **Or de butin au contact** : `heroWorkSystem` (`sim/systems/hero.ts`),
  avant `workGoal` : tout tas `gold` à `rayon + PICKUP_REACH` est vidé,
  événement `lootGold` (`World.cargoEvents`, crédité par `main.ts`
  `handleCargoEvents`), un ordre `pickup` sur ce tas s'achève ; `cargoWork`
  ne ramasse plus l'or (un Villageois qui y est envoyé repasse en Garde).

## 13 septdecies. Passe du 2026-11-05 (G46) : XP, camp agrandi, constructeurs, ergonomie, dégâts, loot

- **XP** : `HERO_XP_RANGE` (`data/hero.ts`, 12) remplace
  `HERO_XP_SHARE_RADIUS`.
- **Camp de départ** : preset `basic-camp` rayon 15 (`config/startingBase.ts`,
  éléments repoussés en périphérie, `nearbyGold.distance`) ; générateur :
  zone de départ définie avant collines et mares (celles qui mordraient sur
  la zone réservée sont abandonnées après le tirage, sans changer les
  autres), or proche posé après le choix de la rotation (hors axe de la
  porte, 4 × 4 libre, sans couper de chemin), gisements injoignables
  reposés, **zigzags d'une case** entre arbres élargis (un corps de rayon
  0,6 s'y coinçait), `CAMP_START_CLEARANCE` 21 dans l'éditeur ; camps
  neutres : site strict sans gisement ni tas à 2,5 cases ;
  `expandMapCamps` omet un baril qui pincerait un gisement (KI-65) ;
  `VISION_RADIUS.ballista` 21, `INITIAL_EXPLORED_RADIUS` 25.
- **Villageois constructeurs** : `applyCommands` accepte `build` pour un
  `worker` ; `constructSite` (`sim/systems/hero.ts`) partagé par
  `heroWorkSystem` et `workerSystem` (événement `built`, `heroId` = unité
  constructrice) ; `WorkerState.working` accepte `build` ; rendu : rôle
  `build` du Villageois (`workingC` du Héros), hache en main.
- **main.ts** : `builderIds()` (Héros ou Villageois commandés) pour le
  menu Construire et l'ordre de construction ; `confirmBuildingPlacement`
  garde le mode avec Maj (`event.shiftKey`) et vérifie à nouveau le coût ;
  double-clic bâtiment : `inspectVisibleSameTypeBuildings`,
  `battleInspectedGroupIds` (groupe homogène, anneaux par
  `syncBattleInspectionGroup`, titre « ×N »), actions sur le principal ;
  crochets console `arrowRewards`, `arrowInspection`.
- **Item Editor** : `archetype`, section « Progression par niveau »,
  export / import avec `scaling` ; ancien champ `damage` relu comme
  `physicalDamage`.

## 13 octodecies. Passe du 2026-11-05 (G47) : acquisition, sélection, files, ralliement, effets d'arme

- **Acquisition** : `acquisitionPlan(inv, itemId, heroId)` (`'equip' | 'bag' |
  null`) et `acquireItem` (`sim/inventory.ts`) sont la seule règle ; le plan
  servait à la mention de la carte de récompense de vague (retirée le
  2026-11-20). Consommateurs : action `acquire`
  (`applyInventoryAction`), ramassage (`sim/systems/hero.ts`, événement
  `itemPickup` avec `equipped`). L'action `add` reste « vers le sac ».
  Portabilité : `canHeroEquipItem(heroId, item)` (`data/heroes.ts`), contrôlée
  aussi par `equipFromSlot`. `World` transmet `hero.hero.heroId` et recalcule
  les bonus si `equipped` **ou** `equippedLevels` change.
- **Icônes** : `ui/slotIcons.ts`, `SLOT_ICON_PATHS: Record<EquipmentSlot, string>`,
  masque CSS `--icon`. Le type impose une icône par emplacement, sans repli.
- **Sélection** : `rtsCommandIds()` ne renvoie que la sélection ; plus
  d'`implicitId` dans `render/battleSelection.ts`. `hasBattleSelection()` décide
  de l'Échap. `builderIds()` n'a plus de repli sur le Héros. `followHero()`
  sélectionne (lancement, portrait ; Espace appelle `centerCameraOnTown()`
  depuis le 2026-11-20 : centrage sur l'Hôtel de ville, sans sélection ni
  suivi). Minimap (2026-11-20) : `ui/minimap.ts` (`Minimap`,
  `buildMinimapTerrain`, `minimapSize`), canvas 2D ; `main.ts` lui fournit
  à la demande (`minimapFrame`, ~10 fois par seconde) la grille du
  brouillard, les repères (ennemis filtrés par `hiddenByFog`) et le sol vu
  par la caméra, et reçoit ses navigations.
- **Ralliement** : `issueRightClickOrder` → sans unité,
  `setRallyOfSelectedProducers` (`selectedProducerIds()` : fiche inspectée ou
  groupe du double-clic, même règle que le bouton), qui passe par
  `World.queueRallyPoint`. `render/rallyMarkers.ts` reçoit un ensemble d'ids.
- **Barres** : `ui/actionProgress.ts` expose `createProgressBar` /
  `setProgressBar`, utilisés par `ActionProgressBar` et `entityInfoPanel`.
  `.progress-track` porte le visuel, `.hero-progress` et
  `.entity-info-progress` le placement. `orderProgress`
  (`run/productionOrders.ts`) calcule l'avancement ; `EntityInfoAction.progress`
  le transporte ; `structureKey` n'en retient que la présence.
- **Clics d'interface** : `.entity-info` en `pointer-events: auto` ;
  `heroInventory.rightClick` fait `preventDefault` et `stopPropagation`. Le
  `contextmenu` global existant sur `document.body` est conservé.
- **Effets d'arme** : données `TriggeredEffect { every, repeat, effect, amount }`,
  `ITEM_EFFECTS`, union extensible par `kind` (`data/equipment.ts`). `sim/` ne
  voit pas les items : `resolveEquipmentBonus` produit
  `HeroEquipmentBonus.procs` (`ResolvedWeaponProc`, clé
  `slot:id:index`, montant en unités internes). `refreshHeroStats` reconstruit
  `Entity.onHit` (`WeaponProcState`) et garde le compteur des clés encore
  portées. Événement `{ result: 'proc', damage, damageType: 'magic',
  damageSchool }`, un par déclenchement ; `main.ts` l'affiche
  (`CombatOverlay.spawnSchoolText`, flash). Déterministe, sans RNG, pas de
  récursion : le déclenchement n'appelle pas `resolveStrike`.
- **Item Editor** : `readEffects` (tableau, ou ancien `onHit.fireDamage`) et
  `cleanItem` (`itemEditor/itemEditorConfig.ts`) ; champs `effect-N-*`.

## 13 novodecies. Passe du 2026-11-06 (G48) : placement libre, chantiers, 4 portes, mort du Héros

- **Principe** : **placement continu, navigation en grille dérivée**. Carte,
  génération, terrain, ressources, camps et A* restent en cases.
- **Géométrie** : `core/orientedBox.ts` (pur) : `OrientedBox` (centre, demi-tailles,
  cos / sin de la rotation Three.js), `ContinuousFootprint` (+ `navigationPadding`),
  chevauchement par axes séparateurs, distance, segment, poussée d'un cercle.
- **Données** : `buildingFootprint(id)` (`data/buildings.ts`) lit largeur et
  profondeur dans `footprintTilesX / Z`, sans les dupliquer ;
  `BUILDING_PLACEMENT_PADDING`, `BUILDING_NAVIGATION_PADDING` (0,2) ;
  `BUILDING_ROTATION_STEP` (15°) ; `AUTO_CONSTRUCT_RANGE` (`data/hero.ts`).
- **Obstacle** : `ObstacleDef.footprint` (`buildingContinuousFootprint`) n'est posé
  que par `ownedBuildingObstacle` (`main.ts`) : bâtiments possédés, camp de départ
  compris. Sans lui, `rotationY` reste visuelle et l'emprise reste alignée
  (décors, bâtiments de carte de l'éditeur et de « Tester le scénario »).
  `obstacleBounds` rend sa boîte englobante, simple filtre ; le test exact est dans
  `findBlockingObstacle`, `resolveObstacleCollisions`, `buildPathGrid`,
  `distanceToSite`, `obstacleContainsPoint` (sélection). Conservateur par sa boîte :
  sortie de production, terre battue, tracé de mur près d'un bâtiment tourné.
- **Validation** : `run/buildingPlacement.ts`, `checkBuildingPlacement` (pure, renvoie
  la raison du refus) ; `buildingPlacementWorld()` (`main.ts`) fournit le terrain.
- **Grille** : `rasterizeFootprint` (`sim/pathfinding.ts`) bloque toute case touchée
  par l'empreinte + marge. `bodyPathNearStructure` (`sim/geometry.ts`, ex
  `bodyPathNearWall`) force A* quand la ligne droite passe mais pas le corps. Voir aussi
  §13 vicies.
  `findPathFrom` cherche un départ libre jusqu'à 3 anneaux. `pursueTargetWithPathfinding` :
  case libre la plus proche fermée par les voisins → `nearestReachableTile` ; déjà
  sur la bonne case et ligne libre → approche directe (l'évitement réactif oscillait).
- **Chantiers** : `nextBuildOrder` (`sim/systems/hero.ts`), appelée par
  `constructSite` et quand un autre constructeur a fini le chantier visé ;
  `canReachSite` : inondation depuis l'unité, case libre reliée à moins de 2,5 cases
  du chantier, sans obstacle entre les deux (`HeroWorkContext.canReachSite`).
- **4 portes** : `enclosureLines` (`config/startingBase.ts`) découpe un côté sur
  `sides / 4` ; `inGateApproach` et `GATE_APPROACH_*` (générateur) gardent les couloirs
  en `keepClear` ; `placeCamps` (site strict) évite les axes. `startingBaseRotationFor`
  n'oriente plus que la cour.
- **Mort du Héros** : événement `death` (avec `x`, `z`), `createHeroDeathEffect`
  (`render/heroDeathVfx.ts`, même forme que `levelUpVfx`) ; `main.ts` lance `play`, `tick`
  et `clear`. Aucune dépendance de la simulation vers le rendu.

## 13 vicies. Passe corrective du 2026-11-06 (G49) : aucune boucle de navigation

- **Cause mesurée** : `pursueTargetWithPathfinding` relançait A* à chaque sous-pas tant
  qu'il n'y avait pas de chemin (150 fois par seconde pour une unité, ~5 ms par échec sur
  96 × 96) ; `wallApproachPoint` recalculait le point visé et son côté à chaque sous-pas ;
  les ordres de travail échappaient à toute détection de blocage. Avant : 14 cas sur 60
  sans fin en 25 s ; 3 750 A* et 19 s de calcul pour 25 s de jeu dans le pire.
- **Régions** : `walkRegions` (`sim/pathfinding.ts`), en cache sur la grille, donc
  recalculées seulement quand les obstacles changent. `findPath` rejette un but d'une
  autre région sans recherche. `pathSearchStats` compte, aucune règle ne le lit.
- **Point de travail** : `sim/workStand.ts`, `chooseWorkStand` : candidats autour de la
  cible, `bodyFitsAt`, `bodyPathClear` (le corps passe, pas seulement la ligne de vue),
  coût = distance à pied (`walkDistances`, une inondation, aucun A*) ; à défaut, toute case
  reliée à portée de travail. La case de route (`routeX`, `routeZ`) est le but d'A*, la
  fin se fait en ligne droite. `canReachSite` suit la même règle.
- **État** : `NavState` (`sim/systems/movement.ts`, WeakMap par unité) : point gardé par clé
  ordre + cible (`workStandKey`), points en échec, recherches, watchdog. Revalidé une fois
  quand la liste d'obstacles change (bâtiment posé, porte fermée). Choix bornés
  (`WORK_STAND_MAX_CHOICES`). Attaque d'un mur : `wallApproachPoint` reste, limité par A*.
- **Watchdog** : `navigationWatchdog`, une fois par pas, `movementGoal` décide si l'unité doit
  avancer. Se termine toujours : seule une route plus courte que la meilleure de l'ordre
  (`orderBest`) annule un blocage. Il ne lance aucune recherche. `orderMadeNoProgress` ne
  sert plus qu'à l'attaque. Abandon : `abandonOrder` (silencieux pour `auto`, Villageois).
- **Limite A*** : `mayRepath` + `routedPath`, `PATH_SEARCH_COOLDOWN`,
  `MAX_PATH_SEARCHES_PER_STEP`. Une unité sans recherche permise garde son chemin ou attend
  (ordre de déplacement, depuis le 2026-11-19 : route provisoire, §13 duovicies).
- **Feedback** : `OrderEndEvent` couvre tous les ordres de travail ; `flashUnreachableOrders`
  (`main.ts`), un message à la fois, 3 s au moins entre deux.

## 13 unvicies. Passe du 2026-11-06 (G50) : noyau de départ, stands de récolte, raccourcis

- **Départ ≠ Baliste** : `MapDef.ballista` reste le **Départ Survie**, centre du camp et de
  l'Hôtel de ville. La vraie Baliste vient du preset (`StartingBasePreset.ballista`,
  `StartingBaseLayout.ballista`, `startingBaseBallistaAt`), et `resolveBallistaOrigin`
  (`config/mapDef.ts`) reste la source unique : run, « Tester le scénario » et l'éditeur la
  lisent. Restent sur le centre : anneau des vagues, cadrage, exploration initiale, or proche.
  Le but de marche des vagues (`assaultGoal`) est l'entité Baliste.
- **Décalages entiers** dans le noyau : une emprise bloque toute case qu'elle touche
  (`buildPathGrid`), et un couloir étroit que la ligne droite accepte mais pas A* fait osciller
  entre les deux (G49 l'arrête, mais l'ordre est perdu) : deux cases avec un centre de case au
  milieu, dans les quatre rotations (`tests/sim/noyau-depart.mts`).
- **Stands** : `sim/harvestStands.ts`. État par unité (`WeakMap<Entity, HarvestReservation>`,
  comme `NavState`), aucune table par monde : les prises se relisent sur les entités à chaque
  choix. `syncHarvestReservations` (une fois par pas, `movementSystem`) libère tout ce qui n'a plus
  lieu d'être. `workGoal` (`sim/systems/hero.ts`) ne déclare une source bloquante atteinte qu'à son
  emplacement ; `settleOnHarvestStand` finit le placement ; `applySeparationPair` ancre
  (`isHarvestAnchored`). Choix : `usableStands` puis `walkDistances` (une inondation, aucun A*,
  seulement s'il reste une place). `nav.stand` n'est qu'un point d'approche avant la
  réservation. Plus de place : `findRedirectHarvestSource` (une inondation, aucun A*, ordre manuel), sinon
  `abandonOrder` ; aucune attente depuis G52. `harvestSourceSaturated` : `chooseWork`, `nextNode`, ce report.
- **Raccourcis** : `activateProductionHotkey` (`main.ts`, avant le `switch` du clavier) lit
  l'action `produceUnit` de `currentEntityInfo()` (`hotkey`) et passe par `onEntityInfoAction` :
  aucune seconde voie de production, aucune règle par bâtiment.
- **Fiche Héros** : `HeroCardInfo` (`kind: 'hero'`, `run/entityInfo.ts`), sans bloc PV au panneau.
- **Tas** : `placePile(..., placed)`, `PILE_DRAWS` : le budget décide des tas posés, les tirages et
  `pileCells` restent ceux de l'ancien budget (camps et or proche lisent `pileCells`).

## 13 duovicies. Passe du 2026-11-19 (KI-82, G57) : ordres successifs, cohésion des déplacements communs

- **Cause mesurée** : `resetNavigation` effaçait le trajet à chaque ordre ; `followMoveOrder` laissait
  l'unité sur place tant que sa recherche n'était pas permise (`mayRepath` : délai par unité, limite par
  pas) : 33 à 200 ms d'arrêt par ordre répété, et à chaque fois que la ligne droite se refermait.
- **Route provisoire** (`followMoveOrder`, recherche différée) : dans l'ordre,
  - `Entity.routeCarry` (posé par `applyCommands` via `resetNavigation(entity, carry)` quand
    `continuesRoute` : ordre `move` qui remplace un `move`, écart des destinations ≤
    `ROUTE_CARRY_MAX_DEVIATION` × distance restante, hors Provocation et hors arrivée exacte) : `path` et
    `pathGoalTile*` gardés ; le chemin n'est suivi que si `cachedPathBlocked` est faux ; lié à l'objet
    `order`, donc sans effet pour un ordre suivant ou pour `defend` ;
  - `NavState.dropped` : chemin abandonné parce que la ligne droite venait de se dégager, repris si elle
    se referme avant la recherche suivante (prochain point à ≤ 1,5 case, même case de but ou route
    provisoire) ;
  - `NavState.straight` : dernière destination suivie en ligne droite ; même direction tant que le
    tronçon de `PROVISIONAL_STRAIGHT_PROBE` cases devant l'unité passe les trois tests de ligne ;
  - sinon l'unité attend, comme avant. Toute recherche efface ces trois états.
  - `navigationWatchdog` : un nouvel ordre `move` sans route provisoire remet `searchCooldown` à zéro
    (la limite par pas reste).
- **Déplacement commun** : `UnitOrder.group` (numéro donné par `applyCommands` à une commande `move`
  d'au moins deux unités acceptées ; compteur `World.moveGroupSeq`, remis à zéro avec le monde).
  `updateGroupCohesion` (une fois par pas, après le watchdog) regroupe les unités mobiles par numéro, hors
  Provocation ; `paceGroup` écrit `NavState.pace` (allure en cases/s, liée à l'objet `order`), que
  `followMoveOrder` passe à `moveStraightTowards`. Aucun état de groupe ailleurs. Règles : G57.
  - `groupRemaining` : route restante comparable d'une unité à l'autre (chemin en cache, distance octile
    pour les tronçons en ligne droite ; somme du chemin en cache dans `NavState.route*`).
  - Colonne triée par route restante puis id ; cœur du groupe = tronçon contenant le milieu, coupé aux
    trous de plus de `GROUP_COHESION_LEASH` ; unité sans progrès depuis `GROUP_COHESION_STALL_SECONDS`
    hors colonne. Hors cœur : vitesse propre.
  - `navigationState(e).pace` : lecture pour les tests.
- **Rendu** : `UnitViews.tickGroupWalkRate` : cadence du cycle de marche (clip `walk`, jambes
  procédurales) = vitesse réelle du dernier pas / vitesse propre, bornée (0,4 à 1) et lissée, seulement
  pour une unité en déplacement commun ; `view.userData.walkBaseTimeScale` garde la cadence normale.
- **Déterminisme** : aucun hasard ; mêmes entrées, mêmes positions (`tests/sim/deplacement-cohesion.mts`).
  `sim/` reste isolé (aucune lecture du rendu).

## 13 tervicies. Passe du 2026-11-21 (G62) : reprise de chantier, contact de travail, curseur, porte, vision

- **Reprise d'un chantier** : `ConstructionState` ne garde que `progress` et `buildTime` ; tout constructeur
  allié au contact l'avance (`constructSite`, dt / durée par constructeur et par pas). L'ordre contextuel des
  Villageois (`issueRightClickOrder`, `main.ts`) a désormais le cas « chantier » (`build`), après ressource,
  bâtiment endommagé et dépôt. Rien n'a changé dans `sim/` pour la reprise elle-même (KI-89).
- **Approche du contact** (KI-90) : `Entity.workApproach` (point de travail visé, ou `null`), effacé par
  `resetNavigation`. `workGoal` (`sim/systems/hero.ts`) ne déclare un ordre `build`/`repair` atteint qu'à
  portée **et** sans approche en cours. `updateWorkApproach` (`sim/systems/movement.ts`, avant chaque but de
  travail, ordres `build` et `repair` seulement) : choisit le point une fois par ordre (`NavState.approachOrder`
  lié à l'objet `order`, pour ne pas garder le point d'un ordre précédent sur la même cible) ; fin à
  `WORK_APPROACH_DONE` du point (`NavState.approachDone`) ; à portée sans progrès de
  `WORK_APPROACH_PROGRESS` pendant `WORK_APPROACH_STALL` : travail sur place ; hors de portée, à moins de
  `WORK_STAND_NEAR` du point, sans progrès pendant `WORK_STAND_FAIL` : point mis en échec et nouveau choix
  (constantes dans `data/hero.ts`). Aucune recherche de chemin supplémentaire : le choix reste
  `chooseWorkStand` (une inondation).
- **Préférence du contact** (`sim/workStand.ts`) : `standCandidates` rend un handicap par candidat
  (`STAND_GAP_PENALTY` : 0 au contact, 1,5 case pour l'écart de 0,6) ajouté au coût de marche ; repli sur une
  case à portée : `FALLBACK_TILE_PENALTY` (2,5). `closestPointOnSite` (point de l'emprise le plus proche :
  segment de mur ou boîte orientée) sert au cap du geste dans le rendu (`setWorkTargetResolver`, `main.ts`,
  ordres `build` et `repair` ; `UnitViews` tourne aussi vers la cible pour `build`).
- **Curseur marteau** (`main.ts`, `updateWorkCursor`, appelé par `onRender` après la minimap) : au plus une
  fois par image et toutes les `WORK_CURSOR_REFRESH_MS` (200 ms) ; `workTargetUnderCursor` reprend les cibles
  du clic droit (`pickEntityAtScreen`, `battleChantierAt`), réparation d'abord pour un bâtiment construit
  endommagé ; aucune recherche de chemin. Classe `canvas--work-cursor` (`ui/style.css`, SVG en ligne) et
  `canvas.dataset.workCursor` (`build`, `repair` ou vide, lu par les tests).
- **Aperçu de porte** : `gatePreviewHiddenId` + `setGatePreviewHidden` (`main.ts`) masquent la vue du segment
  que la porte remplacerait (`wallViews`) ; rétablie au déplacement de l'aperçu, à l'annulation, à la sortie du
  placement ; remise à zéro par `clearWallViews`. Rendu seul : segment, collisions et grille inchangés jusqu'à
  la pose.
- **Écurie** : emprise 4 × 4, `modelScale` 0,9, rayon 2,0 (`data/buildings.ts`) ; le modèle suit
  `cloneScaledToFootprint` comme les autres bâtiments.
- **Vision** : `VISION_RADIUS` (`data/vision.ts`) unité 8,4 et Héros par défaut 12,6 ; Paladin 16,38
  (`data/heroes.ts`). Toujours lu par `visionRadiusOf` : brouillard du rendu, exploration du `World`,
  `teamVision`, minimap (qui lit le brouillard) ; l'anneau des vagues lit l'exploration.
- **Références de mesure** (`arrow-tactics/tests/perf/references/`, ignoré par Git) : sources figées et builds
  « avant » et « après » des corrections de rendu de KI-88, à comparer entre eux seulement
  (`tests/perf/README.md`).

## 13 quatervicies. Passe du 2026-11-21 (G63) : départ sans Héros, Auberge, ville, plusieurs Héros

- **Ville** (`sim/town.ts`) : `TownProgress { xp, level }` dans `World.town` (remis à zéro par `World.clear`),
  `World.townEvents` (`xp`, `levelUp`) par pas. `townXpSystem` (dans `World.step`, après `deathSystem` et le
  butin, avant `heroDeathSystem`) : chaque unité non joueur morte ce pas (ni bâtiment, ni destructible, ni Héros)
  donne `heroXpForKill` une fois. `aliveBefore` est désormais toujours calculé. `gainTownXp` monte la ville et
  appelle `syncHeroWithTown` pour chaque Héros du joueur (niveau, `Entity.level`, XP affichée,
  `refreshHeroStats` 'add' debout, 'ratio' à terre ; événement `levelUp` par Héros debout). `World.addTownXp`
  (outils, tests) passe par le même chemin, hors d'un pas : ses événements sont effacés au pas suivant avant
  d'être lus par `main.ts`. L'ancien gain par Héros (`gainHeroXp`, `HERO_XP_RANGE`, événement `xp`) est retiré.
- **Héros recrutés** : `World.recruitHero(team, x, z, kit, inventory?)` = `spawnHero` au niveau et à l'XP de la
  ville. `RunState.hero` et `HeroProgress` sont retirés ; `createNewRun` n'a plus de paramètre de Héros.
  Production : `data/buildings.ts` (Auberge, `recruitmentUnlock: ['hero']`), coût et population sur
  `UNITS.hero`, durée dans `data/production.ts` ; la simulation émet un `ProductionSpawnEvent` ordinaire ;
  `main.ts` crée le Héros (`createPlayerHero` : `heroForUnit`, `heroKit`, items `?items=demo` au premier) au lieu
  d'un `world.spawn`. Paiement, refus, annulation : `run/productionOrders.ts`, inchangé.
- **Résurrection** : `heroSpawnPoint` évite aussi les autres Héros debout (deux retours au même pas).
- **Niveau de ville requis** : `BuildingDef.requiredTownLevel` (obligatoire, 1 partout),
  `buildingRequiredTownLevel`, `isBuildingUnlocked` (`sim/town.ts`), `World.canStartConstruction(team, id)`
  (joueur seulement). `World.spawnBuilding` avec chantier lève une erreur pour un bâtiment verrouillé,
  `spawnWallLine` (chantier) aussi, avant toute pièce ; `replaceWallSegmentWithGate` renvoie null. `main.ts`
  vérifie avant de payer (`requestPlaceBuilding`, `confirmBuildingPlacement` et la pose répétée,
  `confirmWallPlacement`) ; menu : `townLevelGate` → `BuildChoice.unlockLevel` / `locked`, ligne
  `.build-menu-unlock` (`ui/buildMenu.ts`), rafraîchie toutes les 250 ms menu ouvert.
- **Interface** (`main.ts`) : `playerHeroes()` (ordre des ids), `heroDisplayName` (numéro dès deux Héros du même
  type), `activeHeroId` + `activeHero()` + `updateActiveHero()` (chaque image, dans `updateHeroUi`) +
  `activateSelectedHero()` (fin de `setBattleSelection`) + `onHeroPortrait(id)`. Le Héros actif ne sert qu'à
  l'interface : sorts (`armSpellTargeting`, `spellTargeting.casterId`, `spellCaster()`), inventaire
  (`heroInventoryAction`, `heroSheet`, `arrowItems`), barre d'action ; les ordres lisent `rtsCommandIds()`.
  Caméra : `heroCameraHeroId` (suivi seulement après un clic de portrait). Fiche « Réparer » : `cardRepairer`.
  Événements : `handleTownEvents` (pulse et message), `playLevelUps` (effet 3D par Héros). HUD :
  `ui/heroHud.ts` réécrit (`HeroHudState { town, heroes: HeroCardState[], activeName, spells, action }`,
  conteneur `.hero-panels` en `column-reverse`, cartes `.hero-panel[data-hero-id]`, `.hero-panel--active`,
  `.hero-actions-owner`, barre `.hero-xp.town-xp`) ; bloc « Héros » du HUD : `.hero-panels`.
  Outils : `arrowTown`, `arrowHeroes` (window).
- **Préchauffage des anneaux** : sans Héros, plus aucune unité n'est sélectionnée au lancement ; le premier anneau
  affiché en partie (sélection, ordre d'attaque, cible d'un sort) compilait deux variantes de programme de repère
  prioritaire (`overlayDepth`) en pleine partie. `exposeRingsForShaderWarmup` (`render/unitSelectionRing.ts`) affiche
  un anneau de sélection du joueur et deux anneaux animés au centre du camp pendant les premières images derrière
  l'écran de chargement (`launchNewRun`), puis les retire (matériaux gardés, programmes en cache). Vérifié par
  `tests/game/prechauffage-jeu.cjs` (apparition du premier Paladin, première sélection, combats, butin).
- **Retiré** : `ui/heroSelect.ts`, ses styles, `openHeroSelect`, `selectedHeroId`, `playerHero()`, le suivi
  automatique de caméra au lancement. « Tester le scénario » garde son Héros d'essai (`recruitHero`).
- **Aperçu de la Survie** (retouche du 2026-11-21) : `editorStartMarker(..., withSources, withHero)` ;
  `buildSurvivalPreviewOverlay` passe `withHero` faux (plus de Héros à `layout.hero`), le marqueur du Départ en
  édition le garde (Héros d'essai de `setupTestBattle`). Unités et bâtiments dessinés portent `startUnit` /
  `startBuilding` (rendu seul) ; `arrowPreview.start()` les liste pour comparer l'aperçu à une partie
  (`tests/game/apercu-survie-jeu.cjs`).

## 13 quinvicies. Passe du 2026-11-22 (G64) : nourriture, buissons de baies, coûts à plusieurs ressources

- **Ressource** : `ResourceKind` = `'wood' | 'stone' | 'food'` (stock `RunState.resources`, coûts des bâtiments,
  murs et technologies : tout `Record<ResourceKind, number>` porte `food`) ; `RESOURCE_KINDS` / `RESOURCE_LABELS`
  pour les boucles. Les petits tas gardent leur type (`PileMaterial` = bois ou pierre). Cargo :
  `CargoResource` + `'food'` (en dernier : les égalités de dépôt d'avant ne changent pas), `ResourceCargo.food`,
  `cargoTotal`, événement `cargoLost.food`. Crédit au dépôt : `handleCargoEvents` → `creditStock('food')`.
- **Source** : un décor `kind: 'prop'`, `propModel: 'berry_bush'` (`BERRY_BUSH_PROP_MODEL`,
  `isBerryBushPropModel`) est une source `food` (`resourceOfObstacle`) : même chemin que les arbres et gisements
  (`resourceNodesOf`, cases bloquantes `terrainResource`, `World.resourceNodeAmounts`, emplacements de travail
  `sim/harvestStands.ts`, épuisement `World.depleteResourceNode`). `HARVEST_NODE_KINDS.food` : `tool: null`
  (`canHarvestResource` vrai sans outil), geste `forage` (`HarvestGesture`). Aucun code par ressource ajouté
  dans la simulation, hors : `WORK_RESOURCES` de l'autonomie (`sim/systems/workers.ts`, nourriture en dernier)
  et `autoWorked` (geste `forage`).
- **Génération** : `config/startingBase.ts` (preset `berries`, `StartingBaseLayout.berries`,
  `startingBaseObstacles` → appliqué par `expandStartingBase` à la consommation) ;
  `config/maps/proceduralSurvival.ts` (bloc « Buissons de baies » à la fin de l'étape `piles`, suites
  `stream(6, groupe)` et `stream(7, groupe)`, constantes `BERRY_GROUP_SIZE`, `BERRY_GROUPS`, cases des petits
  décors `propCells` lues seulement par les baies ; obstacles ajoutés après les arbres : indices des autres
  sources inchangés). Rien d'autre ne lit les baies dans le générateur.
- **Coûts** : `run/stockCost.ts` (nouveau, pur) : `StockCost { food, wood, stone, gold }`, `stockCost`,
  `unitRecruitCost` (lit `UnitDef.recruitCost`), `missingResources`, `canAffordCost`, `payCost` (tout ou
  rien), `refundCost`, `formatCost` (ordre nourriture, bois, pierre, or), `formatMissing(For)`.
  `run/productionOrders.ts` : `OrderPayment = StockCost`, paiement et remboursement par ces fonctions ;
  `queueUnitOrder` lit `unitRecruitCost` (plus `UnitDef.cost`). `run/buildingUpgrades.ts` :
  `buildingUpgradeFoodCost`, `buildingUpgradeCost`, `canAffordBuildingUpgrade(id, level, run)`.
  `run/technologies.ts` : `technologyCost`. Interface (`main.ts` : production, menu Construire, réparation ;
  `run/entityInfo.ts` : améliorations, recherches, « Coût » d'une unité) : mêmes fonctions.
  `UnitDef.cost` reste la valeur d'une unité (`heroXpForKill`).
- **Rendu** : `render/props.ts` dessine `berry_bush` et `berry_bush_empty` (`BERRY_BUSH_EMPTY_MODEL`) en
  procédural (géométries et matériaux partagés `MeshStandardMaterial` à facettes : instanciés par
  `InstancedDecor` comme les autres décors) ; `main.ts` `depletedRemains` (souche, gravats, buisson vide) et
  `exposeRemainsForShaderWarmup` (buisson vide posé pendant la compilation des shaders du lancement).
  `render/toonUnitRig.ts` : rôle `forage` (Villageois : `workingC` du Héros ; Héros : `workingC`) ;
  `render/unitViews.ts` : clip et cap vers la source pour `forage` ; `render/resourcePiles.ts` : baies sur le sac.
  `InstancedDecor.stateAt(x, z)` (lecture, tests) et `arrowPreview.decorAt('apercu' | 'jeu', x, z)`.
- **Interface** : `ui/economyHud.ts` (entrée `food`, nom dans `.economy-hud-label`, masqué sous 1200 px par
  `ui/style.css`) ; `ui/minimap.ts` (`COLORS.food`) ; touche de production refusée : message du bouton
  (`activateProductionHotkey`). Outils : `arrowEconomy.stock()` / `set({ food })`.
- **Éditeur** : `editor/editorUI.ts` (section « Baies »), `editor/editorState.ts` (validation et libellés),
  `main.ts` `editorInfoLines` et marqueur du Départ (`startBerry`). Sérialisation inchangée (décor ordinaire).

## 13 sexvicies. Passe du 2026-11-22 (G65) : échelle des statistiques de combat

- **Convention inchangée** (B2) : PV, dégâts, soins, boucliers et bonus fixes sont stockés ×10
  (`HP_PER_PIP = 10`). Les données s'écrivent en **points affichés × `HP_PER_PIP`** (`data/units.ts`,
  `data/hero.ts`, `data/buildings.ts`, `data/walls.ts`, `data/spells.ts`, `config/constants.ts`) ; les bonus en
  points affichés (équipement, technologies, niveaux de producteurs, renforts de vague, Baliste) sont convertis
  une seule fois là où ils étaient déjà convertis (`sim/inventory.ts`, `run/playerUnitStats.ts`,
  `run/enemyWaveEffects.ts`, `run/ballistaUpgradeEffects.ts`). Une seule division vers l'affichage :
  `run/entityInfo.ts` (`toDisplayPoints`), `ui/heroHud.ts`, textes flottants de `main.ts`.
- **Changements de code** (hors valeurs) : `EnemyWaveUpgradeDef.attackPerStep` (attaque ajoutée par palier, en
  points affichés ; `+1` était écrit en dur dans `computeEnemyUnitUpgradeEffects`) ; `formatCurrentHp` arrondit
  au point supérieur (au dixième avant) ; texte de soin flottant en points entiers (au moins 1) ;
  `HEALTH_BAR_SEGMENT_INTERVAL` / `_MIN_PIPS` 250 / 500 (même découpage qu'avant).
- **Ce qui ne dépend pas de l'échelle** (vérifié) : construction (avancement en `dt / buildTime`, PV du chantier
  en fraction du maximum), réparation (`REPAIR_FULL_SECONDS` pour 100 %, coût par proportion manquante,
  `run/buildingRepair.ts`), régénération des gardes (fraction par seconde), Tourbillon (fraction de l'attaque
  figée), choix de la cible d'un soin (part de PV), quantités de ressources (`HARVEST_NODE_KINDS`, aucun champ
  de PV). Aucune troncature ajoutée : les arrondis existants (`Math.round` en unités internes) portent sur des
  nombres 24 fois plus grands.
- **Test** : `tests/sim/echelle-combat.mts`.

## 13 septvicies. Nuit du 2026-11-23 : corrections ciblées

- **Ligne d'annonce** : `WaveIndicator.flash(message, priority = 'normal' | 'important')`
  (`ui/waveIndicator.ts`). Une annonce `important` garde la ligne `NOTICE_MS` (1 600 ms, durée de l'animation
  CSS `wave-indicator-notice`) ; un message `normal` arrivé pendant ce temps est mis en attente (le dernier
  seulement) et montré à la fin (`setTimeout` de l'interface, jamais de la simulation). Seuls appels
  `important` : découverte et nettoyage d'un camp (`main.ts`). KI-72.
- **Tests** : `brouillard-ordre-vision-jeu.cjs` mesure le marqueur par 8 captures alternées et pixels corrélés
  à sa bascule (`window.__corr`, KI-83) ; `placement-jeu.cjs` choisit un point de pose valide pour le jeu
  (KI-80).

## 13 octovicies. Passe du 2026-11-23 (G66) : ralliement sur ressource, anneaux au sol, visuels

- **Ralliement** : `RallyPoint` (`sim/entity.ts`) = point, plus `node` (id et ressource) quand le drapeau est
  sur une source. `World.queueRallyPoint(id, { x, z, nodeId? })` résout la source au pas suivant ;
  `ProductionSpawnEvent.rally` en porte une copie ; `World.orderRallyHarvest(entityId, rally)` donne l'ordre
  de récolte à l'unité sortie si elle sait récolter (`canGather`, `sim/orders.ts` : Villageois, Héros ;
  `sim/systems/workers.ts`, `rallyHarvestNode` : source du drapeau, sinon voisine du même type, visible). `main.ts` identifie la source (`rallyTargetAt`, sources explorées) et
  garde le déplacement pour les autres unités. La simulation ne lit toujours ni le brouillard du rendu ni
  l'interface.
- **Cap de combat** : `UnitViews.setFacingTargetResolver` (fourni par `main.ts`, `closestPointOnSite`) pour
  une cible absente de la liste de `sync` (bâtiment, palissade).
- **Anneaux** : `render/groundRing.ts` — formes (`RingShape`, `circleShape`, `boxShape`), géométries en cache
  par forme et par rôle, matériaux partagés par ton et par rôle (un seul programme de shader : couleur de
  sommet avec alpha, profondeur de la scène relue, décalage `ringOffset` × `uRingZoom`), `StaticRings`
  (réserve d'anneaux d'objets fixes, drapés sur le relief) et `OrderTargetRing` (cible d'ordre, pulse).
  `render/unitSelectionRing.ts` n'en garde que le propre d'une unité (taille, pose, pente, ton du camp).
  `main.ts` : `pickBattleObject` (pointage commun du clic gauche et du survol), `selectedObjectRingTargets`,
  `updateHover`, `buildingRingFootprint` ; `setRingZoom` à chaque image. États distincts :
  `selectedResourceNodeId` (source sélectionnée, clic gauche) et `harvestTargetNodeId` (cible de l'ordre de
  récolte des unités sélectionnées, clic droit, anneau `harvestOrderRing`) ; `buildingOrderRing` ne sert plus
  qu'au pulse d'un ordre de réparation (aucun anneau de dépôt).
- **Décors** : `render/props.ts` (buisson : une géométrie fusionnée par silhouette et par état, un matériau)
  et `render/rocks.ts` (or : deux géométries par variante, calculées une fois dans le repère du modèle, deux
  matériaux) restent compatibles avec `render/decorInstancing.ts`.
- **Icônes** : variables CSS `--res-icon-*` (`ui/style.css`) ; `ui/resourceIcons.ts`
  (`setTextWithResourceIcons`) transforme à l'affichage les coûts produits en texte par `run/stockCost.ts`.

## 13 novovicies. Passe du 2026-11-22 (G67) : HUD V1 de la partie

- **Style** : `ui/index.css` importe `ui/style.css` dans la couche CSS `base` puis `ui/hud.css` hors couche.
  Toute règle de `hud.css` l'emporte donc sur l'ancien style, quelle que soit la spécificité ; les éléments
  refondus sont d'abord remis à zéro (`all: unset`). `hud.css` ne vise que des classes du HUD de partie.
  `main.ts` importe `ui/index.css`.
- **Blocs** : `ui/heroHud.ts` (bloc Héros `.hero-block` : cartes, classe `.hero-panels--scroll` posée quand
  la pile des cartes défile, montage de la barre d'action
  `ActionProgressBar.mount`, sorts, inventaire ; progression de la ville `.town-xp`), `ui/waveIndicator.ts`
  (vague et pastille d'annonce), `ui/economyHud.ts`, `ui/entityInfoPanel.ts` (fiche : illustration, type,
  actions regroupées par `id`, lignes « quoi — coût · durée » mises en colonnes), `ui/buildMenu.ts` (tuiles
  et cartes, `placeTips`), `ui/minimap.ts` (publie `--hud-right` et `--hud-minimap`).
- **Modèle de la fiche** (`run/entityInfo.ts`) : champs facultatifs `illustration`, `EntityInfoAction.icon`,
  `GroupInfo.compositionUnitIds` / `compositionIcons`, et type `ResourceInfo` (`resourceNodeInfo`). Toujours
  pur : les images sont fournies par `main.ts` (`withIllustrations`).
- **Vignettes** : `render/hudThumbnails.ts` (`hudThumbnail(clé, fabrique, options)`) — moteur de rendu hors
  écran créé à la demande, file, cache par clé, libération quand la file est vide ; matériaux clonés (sauf
  unités, qui portent la teinte du camp). Fabriques dans `main.ts` : `buildingThumbnail`, `unitThumbnail`,
  `resourceNodeThumbnail`, `buildChoiceThumbnail`, avec les fonctions de construction du jeu.
- **Simulation** : seul ajout, le champ `auto` de l'événement `cargoDeposit` (`sim/systems/cargo.ts`), lu par
  `main.ts` pour n'annoncer que les dépôts commandés. Aucune règle modifiée.
- **Disposition** : `ui/hudDefaultLayout.ts` n'impose plus de position (celles de `hud.css`) ;
  `HUD_OBSOLETE_BLOCKS` liste les blocs dont les réglages locaux sont retirés (`currentHudLayoutSave`).
- **Finition du 2026-11-23** :
  - `ui/minimap.ts` : `.minimap` (boîte sans événements) contient `.minimap-disc` (canvas découpé en cercle) et
    les boutons `.minimap-zoom--in` / `--out`. Une seule transformation monde → disque (`MinimapView` : centre
    et rayon de vue en cases) sert au terrain (partie vue de l'image d'un pixel par case, jamais recalculée au
    zoom), aux repères, au cadre de la caméra, aux alertes et au pointeur ; `frozen` la fige pendant un
    glisser. `MinimapFrame.focus` (point visé par la caméra) vient de `main.ts`. Lecture pour les tests :
    `zoomState`, `canvasOf`, `clientOf`.
  - Alertes : `Minimap.alert(x, z)`, appelée par `main.ts` dans le pas de simulation pour chaque entité du
    joueur de `World.damageEvents`. Ce tableau (`sim/world.ts`) relève `Entity.damageTaken` juste avant la
    défense locale, qui le remet à zéro : lecture seule pour l'interface, aucune règle ne s'en sert.
  - `ui/heroHud.ts` : quatre emplacements (`HERO_ACTION_SLOTS`, raccourcis `Digit1` à `Digit4`), le quatrième
    marqué `hero-action-slot--ultimate` ; un emplacement vide garde `hero-action-slot--empty` et
    `aria-disabled`. Médaillon : masque = le bouton rond, anneau = `::after` intérieur.
- **Complément du 2026-11-23 (G68)** :
  - `render/fogOfWar.ts` : le test des repères (`makeOverlayDepthAware`) ajoute `OVERLAY_DEPTH_SLOPE` ×
    `fwidth(gl_FragCoord.z)` au biais (profondeur de la scène multi-échantillonnée, KI-97). Un seul endroit :
    tous les repères prioritaires en profitent.
  - `render/groundRing.ts` : `ownRingMaterial(couleur, rôle, masqué)` — matériau d'anneau propre à un marqueur
    animé, avec ou sans test de profondeur ; l'épaisseur suivant le zoom est factorisée (`addRingZoom`).
  - `render/moveOrderFeedback.ts` : l'anneau du point visé réutilise `ringGeometry` ; pastilles en disque à
    alpha par sommet. Même cycle de vie et mêmes règles de brouillard.
  - Reprise du 2026-11-23 : `data/settlementShapes.ts` (formes de terre : abords orientés, parvis, capsules,
    union lissée `smoothUnion`, tracé `dirtCells`, îlots `smallHoles`) partagé par `data/villagePaths.ts`
    (`villageDirt` : terre du camp de départ dans la carte) et `render/settlementGround.ts` (constructions du
    joueur ; les sites du camp de départ sont ignorés, `main.ts` `repaintSettlementGround`).
  - Vignettes : `render/hudThumbnails.ts` `prepareHudThumbnails(specs)` (file, un moteur auxiliaire, images
    décodées, compteurs `hudThumbnailStats`) ; `main.ts` `hudThumbnailCatalog` (specs partagées avec l'affichage),
    `prepareHeroPortraits`, `warmHudPanels` (fiches types affichées derrière l'écran, classe `hud-panel-warmup`),
    étape de chargement `thumbnails` dans `launchNewRun` ; lecture `window.arrowThumbnails.stats()`.
  - `data/villagePaths.ts` (`withVillagePaths`, `villagePathCells`) : chemins du village calculés depuis
    `startingBaseLayoutOf`, ajoutés en `surfaceCells` par `run/survivalWorld.ts` (`survivalWorldMap`, donc
    aperçu, partie et Worker de génération). `data/` peut lire `config/` ; `config/` reste sans `data/`.

## 13 tricies. Passe du 2026-11-23 (G69) : or des ennemis et petits tas de carte retires

- `data/loot.ts` : `ENEMY_GOLD_DROPS` supprime ; `sim/entity.ts` : `Entity.goldDrop` supprime ; `sim/world.ts` :
  `goldDropBonus` et `applyResourcePileAmounts` supprimes, `setMap` ignore `MapDef.resourcePiles` (champ garde dans
  `config/mapDef.ts`, marque OBSOLETE, pour lire les anciennes cartes). `World.resourcePiles`, `dropGold`,
  `dropResource`, l'ordre `pickup` et les evenements `lootGold` / `pilePickup` restaient pour l'or des camps et
  les barils : supprimes par G70 (§13 untricies).
- `run/runState.ts` : `resourcePileAmounts` et `TalentEconomyHooks` supprimes ; `run/talentEffects.ts` :
  `computeTalentEconomyHooks` supprime (« Butin de guerre » sans effet).
- `config/maps/proceduralSurvival.ts` : l'etape `piles` ne fait plus que reserver les cases des anciens tas
  (`reservePileCell`, memes suites aleatoires) ; aucune sortie `resourcePiles`.
- Editeur : `EditorFeature` sans `pile`, gabarits `pile-wood` / `pile-stone` retires, `mapSerializer` ne lit
  ni n'ecrit plus de tas.

## 13 untricies. Passe du 2026-11-23 (G70) : mecanisme des tas au sol supprime, « Butin de guerre » retire

- Simulation : `World.resourcePiles`, `dropGold`, `dropResource`, `dropCampGold` supprimes ; `rollDeathLoot` ne
  traite plus que les tables d'equipement (un baril a `lootPending = false`) ; `DESTRUCTIBLE_LOOT` (`data/loot.ts`)
  et `clearGold` (`data/camps.ts`, `CampSpec`, `CampState`) supprimes ; evenement `campCleared` sans `gold` ;
  `LootDropEvent.source` = `chest | enemy`. `sim/orders.ts` : ordre et commande `pickup` supprimes
  (`WorkLookups.hasPile` aussi) ; `sim/systems/cargo.ts` : plus de branche tas, `CargoState.returnTo` ne vise
  qu'une source ; `sim/systems/hero.ts` : `ResourcePile`, `HeroWorkContext.piles` et le ramassage d'or au contact
  supprimes ; `CargoEvent` sans `lootGold` / `pilePickup` ; `data/resources.ts` : `PileResource` supprime.
- Jeu (`main.ts`) : `resourcePileViews`, `selectedPileId`, `resourcePileNear`, choix `pile` de `BattlePick`, anneau de
  survol, clic droit, empreinte de contact et annonces des tas supprimes ; `pileLabel` (classe `pile-label`) reste
  l'etiquette des sources. `render/resourcePiles.ts` ne garde que le sac porte (`updateCarryBundle`, modele interne
  `buildBundleModel`) ; `ResourcePileViews`, eclats, anneaux et modele de pieces d'or supprimes.
- Talents : `butin_de_guerre` retire de `TALENTS`, ajoute a `REMOVED_TALENT_REFUNDS` (1) ; `listFounderTalents`
  ignore une branche sans talent (Economie). `TALENT_TREE_VERSION` inchange.

## 13 duotricies. Passe du 2026-11-24 (G71) : gisements, defilement de la camera, minimap

- Gisements : `ObstacleDef.deposit` (`'small'`) et `ObstacleDef.resourceAmount` (`config/constants.ts`) ;
  `ResourceNode.size` / `amount` et `isSmallDeposit` (`config/resourceNodes.ts`) ; `DEPOSIT_AMOUNTS`,
  `harvestNodeCapacity` (REGLE UNIQUE de la reserve initiale : carte, sinon taille, sinon type) et
  `harvestNodeName` (`data/resources.ts`) ; `World.setMap` lit `harvestNodeCapacity`. Generateur : choix des
  petits gisements en fin de `generateSurvivalMap` (`SMALL_DEPOSIT_SHARE`, hachage `hash2(seed + 211, coin)`).
  Rendu : `render/rocks.ts` (`SMALL_DEPOSIT_WIDTH`). Anneaux, emplacements de travail et vignettes derivent de
  l'emprise et de la definition du decor, sans cas particulier.
- Camera : `render/cameraGlide.ts` (module pur : `CameraGlide.step(vitesse visee, dt)` rend le deplacement de
  l'image, `stop()`) ; `main.ts` `updateEdgeScroll` fournit la vitesse visee et applique `Renderer.pan`. Les
  recentrages (`centerCameraOnTown`, `followHero`, clic sur la minimap), le glisser, la perte du focus appellent
  `cameraGlide.stop()`.
- Minimap (`ui/minimap.ts`) : `buildMinimapTerrain` produit des DONNEES par case (classe de sol, niveau, arbres,
  sources), immuables et mises en cache par carte ; `Minimap` en tire un fond en cache (`renderBase`, champs
  adoucis `softField`, `minimapBasePixels` pixels par case), une image de brouillard d'un pixel par case
  (`refreshFog`, lignes modifiees seulement), puis dessine symboles et reperes. `Minimap.resourceDepleted(id)`
  (appele par `handleDepletedResources`) met a jour le fond localement ou retire le symbole. `MinimapFrame.camps` :
  camps decouverts fournis par `main.ts` ; `MinimapDot.line` : segment d'une piece de mur.

## 13 tertricies. Passe du 2026-11-24 (G72) : reserves, gisements agrandis, pieux defensifs

- Reserves : `HARVEST_NODE_KINDS` (bois 250, nourriture 350). Taille des rochers : `config/resourceNodes.ts`
  (`DEPOSIT_MODEL_SCALE`, `depositModelWidth`, lu par `render/rocks.ts` ; `depositBodyPad` -> `ResourceBlock.pad`,
  affichage seulement : anneaux). Collisions et emplacements de travail inchanges.
- Pieux defensifs : donnees `data/walls.ts` (`WALL_SPIKES`) ; technologie `wall_spikes`
  (`data/technologies.ts`, `extraSites` / `isTechnologySite` : plusieurs batiments pour une meme recherche) ;
  simulation `sim/systems/wallSpikes.ts` (`wallSpikeSystem`, apres les deplacements et avant le releve des degats ;
  `Entity.spikeCooldown` ; `World.wallSpikes`, parametres resolus poses par `main.ts` `syncWallSpikesRule`) ;
  cote exterieur `core/wallLine.ts` `wallOutwardSide` (meme calcul pour la simulation et le rendu) ; rendu
  `render/palisade.ts` (`buildPalisadeSegmentSpikes`, `addPalisadeGateSpikes`, `removePalisadeSpikes`), vues
  tenues par `main.ts` `syncWallSpikeView` ; fiche et achat `main.ts` (`wallSpikesFiche`,
  `realtimeBuildingAction`, annulation depuis toute piece).
- Propositions d'ambiance (`?ambiance=`) : voir `render/ambiance.ts`.

## 13 quaterquadragies. Passe du 2026-11-24 (G83) : éditeur de terrain, biomes, refonte de l'eau

- **Eau générée** : `config/maps/proceduralWater.ts` `generateWater` (pur, suites aléatoires propres, sels 901 et 911) :
  lacs (forme anisotrope, domaine déformé, rive modulée, lissage, composante unique sans trou), rivières et fleuves
  (routeur de `proceduralPaths.ts` sur les basses terres, coût de méandre, fond de vallée, bord du monde évité ; tracé
  lissé, méandres, rééchantillonné à une case ; largeur variable), gués (`eau-gue`, tranches de 5 cases mesurées le long
  du cours), garantie de connexité (BFS du camp avec les pas du relief ; poche < 10 cases comblée, sinon gué de 5 cases
  le long du plus court passage), `chamfer` exporté. Appelé par `generateSurvivalMap` à l'étape `water` : `water` (eau
  profonde : navigation de la génération), `fords`, `wet` (les deux : règles de pose), `waterDist` (oasis, rives).
  Distance au camp : 38 cases (rayon ≥ 90), 31 sinon.
- **Données de carte** : surface `eau-gue` (catégorie `gue`, `isFordSurface`, `isLiquidWaterSurface`, `liquidCellKeys`
  dans `config/groundSurfaces.ts`) ; `MapDef.rivers` (points et demi-largeurs, rendu du courant) et
  `MapDef.generator.biome` / `biomeAuto` (`editor/mapSerializer.ts` `readRivers`, `readBiome` ; `EditorState.rivers`).
  Règles : la simulation ne bloque que `eau` (`waterCellKeys`) ; `main.ts` `isWaterTile` et `EditorState.isWaterCell`
  lisent eau et gué (pose des bâtiments, murs, Baliste, terre du village).
- **Biomes** : `data/biomes.ts` (données : sols, essences, forêt, oasis, décors, rives, touffes, eau, bosquets garantis ;
  `biomeChoice`, `biomeDef`) ; `config/biomeGround.ts` `biomeGroundField(map)` (poids des couches par case : bruit,
  abords de l'eau, sous-bois, clairières ; densité des touffes), `biomeGroundAt`, `biomeTuftDensity`. Générateur :
  `SurvivalWorldOptions.biome`, `SurvivalRichness.biome` (plombé par `survivalWorld.ts`, le worker, `?biome=`, l'éditeur),
  `stream(950)` pour `auto`, `pickDecor`, bosquets `stream(8, g)`, abords de l'eau (roseaux, nénuphars, pierres des gués).
- **Sol naturel et G79 officiel** (`render/groundDemo.ts`) : mode `village` par défaut (`?matieres=off` pour le sol
  d'avant) ; `setGroundNatural(map)` (texture des poids `natWeights`, matières `natTex0..3`, teintes, `natOn`, sol du
  village du biome), `groundNaturalField()` ; `OFFICIAL_EXPOSURE` (`natExposure`). GLSL (`render/groundLook.ts`) :
  `groundNatural` (lectures `textureGrad`, couches sautées quand leur poids est nul) ; l'herbe `living` reçoit
  `GROUND_DEMO` sans masque des chemins ; `applyMatiere` multiplie par `matiereExposure`. `render/board.ts` :
  `setGroundNatural` puis `placeGroundDemo` (exporté) à chaque plateau ; `main.ts` `restoreBoardGround`,
  `refreshEditorWaterField` (éditeur).
- **Rendu de l'eau** (`render/waterField.ts`) : `WaterField` (texture RGBA, 2 texels par case : rive signée, profondeur,
  courant), `setActiveWaterField`, `waterUniforms`, `WATER_PARAMS` et `applyWaterParams` (réglages à chaud) ;
  `applyWater` (matériau Lambert : `WATER_MAP`, `WATER_NORMAL`, `RE_Direct_Water`, `WATER_AFTER_LIGHTS`) choisi par
  `applyGroundLayer` pour l'eau et le gué (le gué est dessiné comme l'eau : `groundRenderSurface`) ; `applyWetBank`
  (berge humide) sur les matériaux du sol et des transitions. `Board.water`, réactivé avec la carte de contact.
- **Éditeur** : `SURFACE_BRUSH_SIZES`, `surfaceBrushKeeps` (disque, bord naturel), `EditorUI.setSurfaceEdge`,
  `noteRecentSurface`, `attachSurfacePreview`, sélecteur de biome (ligne « Biome » du panneau « Richesse »,
  `buildRichnessPanel` : dans la barre du haut, il la faisait déborder à 1 280 px) ; biome de la carte générée dans
  le panneau d'informations (`editorInfoLines`, `survivalPreviewInfoLines` de `main.ts`) ; `groundSwatchUrl(id,
  { px, crop })` ; pipette dans `handleEditorClick` (Alt).
- **Divers** : `ui/minimap.ts` (classe `G_FORD`, sol du biome) ; `render/grassTufts.ts` (densité et teinte du biome) ;
  `render/assetLibrary.ts` (petits rochers Kenney aussi dans `propsByName`) ; `ui/trialPanel.ts` (`?essai`,
  `trialHooks`, `trialVision`).
- Tests : `tests/sim/eau-biomes.mts` ; `tests/game/sols-editeur-jeu.cjs` (22 matières, eau, gué).

## 13 triquadragies. Passe du 2026-11-24 (G82) : matières de sol dans l'éditeur, G79 prolongé, motif G79

- `config/groundSurfaces.ts` : 19 entrées `GROUND_TEXTURES` de catégories `sol-herbe`, `sol-terre`, `sol-sable`,
  avec `dir` (dossier de la texture : `gamme`, `matieres`) et `matiere` (`tint` linéaire, classe `minimap`) ;
  `groundMatiere(id)`, `groundTextureDir(t)`, `GROUND_MATIERE_SECTIONS` (sections de l'outil Surface).
- Rendu « matière » (`render/groundLook.ts` `applyMatiere`) : `applyGroundLayer` le choisit pour toute matière, dans
  tous les modes ; `MATIERE_MAP_FRAGMENT` (deux lectures en coordonnées monde, `vGroundXZ`, cycle `matiereTiles`,
  variation lente) ; `groundLookTint` neutre pour une matière (couleur du matériau = sa teinte,
  `render/groundSurfaces.ts`) ; masque des chemins de nuit et terre du secteur d'essai par-dessus quand ils sont
  actifs (`PATH_MASK_GLSL`, `GROUND_DEMO_GLSL`, `PATH_MASK_COLOR_FRAGMENT`, `pathMaskShaderUniforms`, partagés avec
  l'herbe `living`). Vignettes : `groundSwatchUrl` lit le dossier de la texture.
- `render/textures.ts` `loadGroundVariantTexture(file, nearest, dir)` (anisotropie 8 hors `variants`) ;
  `render/surfaceBlend.ts` `BLEND_PRIORITY` : matières entre les herbes et les terres ; `render/grassTufts.ts` :
  touffes sur les matières ; `ui/minimap.ts` `surfaceClass` : classe de la matière ; `editor/editorUI.ts` : sections
  sous « Eau » (rendus `living`), chemin `dir/fichier` des vignettes hors `living`.
- Secteur d'essai (`render/groundDemo.ts`) : uniforme `demoEdge` (fondu, irrégularité ; `groundDemoWeight` bruité) ;
  `setGroundDemoVillage` et `G79_EXTENT` (bande 5, fondu 7, bruit 2,5) pour `terre` et `gamme` (`render/board.ts`
  `placeGroundDemo`) ; `GROUND_RANGE` : famille `motif` (M1 à M3, `dir: 'matieres'`), même teinte et même étendue que
  le témoin (`villageLook`).
- Générateur : `sparseGrassMoss(soil, grain)` et `G79_MOTIF` (`--motif`) ; `herbe-mousse.png` inchangé octet pour octet.
- Test : `tests/game/sols-editeur-jeu.cjs` ; carte de contrôle `tests/maps/controle-sols.json`.

## 13 duoquadragies. Passe du 2026-11-24 (G80) : gamme de sols (essai)

- Essai `?matieres=gamme` (`render/groundDemo.ts`, mode `gamme`) : actif avec `ambiance=sousbois-nuit` (nuit) ou
  `ambiance=sousbois` (jour ; `render/ambiance.ts` `ambianceId()`). `GROUND_RANGE` (témoin G79 et 18 prototypes :
  identifiant, nom, famille, fichier de `public/textures/ground/gamme/`) ; `selectGroundRange(id)` (appliqué quand la
  texture est chargée, le dernier choix l'emporte), `stepGroundRange(±1)`, `groundRangeCurrent`,
  `onGroundRangeChange`. Valeurs d'uniformes seulement (`demoGrass`, `demoGrassTint`, `demoSector`) : ni
  reconstruction, ni recompilation, ni mouvement de caméra. Témoin : herbe d'essai G79 et secteur du village (comme
  `terre`) ; prototype : teinte neutre (couleur finale dans la texture) et secteur étendu à toute la carte.
  Terre mate G78 des chemins dans les deux cas. Textures préchargées au lancement de l'essai.
- `render/pathMask.ts` : masque continu des chemins actif aussi en `gamme` de jour (`groundDemoMode`) ;
  `render/board.ts` `placeGroundDemo` : `gamme` place le secteur du village comme `terre`.
- `ui/groundRangePanel.ts` (importé par `main.ts`, inactif hors essai) : panneau de choix par famille, F7 / Maj+F7,
  bouton jour / nuit (recharge la page avec `?sol=`) ; `window.arrowMatieres.choisir`, `liste`, `pret`, `panneau`.
- Générateur : `tools/ground-textures/generate-matieres.mjs` (`GROUND_RANGE` du générateur : couleurs CIELAB,
  couvertures ; `--gamme`).

## 13 unquadragies. Passe du 2026-11-24 (G81) : éclairage des portes stable en mouvement

- `render/warmLights.ts` : `GATE_LIGHT_POOL` = 4 (2 avant). `setFocus(x, z, camera?)` calcule le champ de la caméra
  (`THREE.Frustum`) ; `animate` classe les portes (portée de lumière `LIGHT_DISTANCE` contre le champ, puis distance
  au point visé), garde la lumière de toute porte voulue ou dont la portée atteint le cadre, libère aussitôt une
  lumière dont la portée quitte le cadre ; sans caméra, ancienne extinction en fondu. `GateLight.anchorKey` : position
  du segment, relue par `syncGates` quand la liste des portes change.
- `render/groundMist.ts` : `MIST_LIGHT.maxLights` = 8 ; `mistShared` gagne `uMistLightPos2` et `uMistLightCol2`
  (sources 5 à 8, `mat4` comme les deux premières : valeurs gardées en cache par three.js) ; `mistLitColor` boucle sur 8.
  `render/mistClouds.ts` : `uCloudLightPos2` / `uCloudLightCol2`, même boucle.
- `main.ts` (`updateFogOfWar`) : `warmLights.setFocus(view.targetX, view.targetZ, renderer.camera)`.

## 13 quadragies. Passe du 2026-11-24 (G79) : vitres entières, Auberge agrandie et décalée

- Fenêtres : `render/windowGlow.ts` `BANDS` couvre toute la case de l'atlas de chaque famille (u 0,751 à 0,874 et
  `vFlip` 0,501 à 0,749 pour `glass` ; u 0,376 à 0,499 et `vFlip` 0,751 à 0,999 pour `tower`) ; facteur d'émission
  constant `GLOW_FACTOR` (0,8) au lieu de 0,55 + 0,9 × luminance du texel ; même clé de programme `|windows`.
- Auberge : `data/buildings.ts` `tavern` en 3 × 3, rayon 1,5, barre 3,9 (le modèle suit l'emprise par
  `render/assetLibrary.ts` `cloneScaledToFootprint`) ; `config/startingBase.ts` `basic-camp` : Auberge en (6 ; 5).
- Chemins : `data/villagePaths.ts` inchangé ; le parvis de l'Auberge en 3 × 3 rejoint sa liaison dans le masque de nuit
  sans forme ajoutée.

## 13 novies tricies. Passe du 2026-11-23 (G78) : terre des chemins, fenêtres de la tour

- Essai de la terre : `render/groundDemo.ts`, mode `terre` (`?matieres=terre`, `groundDemoMode`) : texture
  `terre-mate.png` et sa teinte posées dans les uniformes `demoEarth` / `demoEarthTint` au chargement ; F7 les échange
  avec la terre G77 (valeurs d'uniformes seulement : shader de l'herbe inchangé). Secteur : tout le village
  (`render/board.ts` `placeGroundDemo`, enceinte + 3 cases). Mode `demo` (G77) inchangé.
- Fenêtres : `render/windowGlow.ts` `WindowAtlasKind` (`glass` | `tower`) : `markWindowAtlas(root, kind)` écrit la
  famille dans `userData.windowAtlas` ; `applyWindowGlow` choisit la bande et le gain de la famille. Même GLSL et même
  clé de programme `|windows` pour toutes les familles : seules les valeurs des uniformes du matériau changent.
  `render/assetLibrary.ts` `loadBuildingFamily` marque `tower_base` (plateforme de la Baliste) en `tower`.
  `render/buildingView.ts` `reset` rallume les vitres (vue unique de la Baliste, remise à zéro entre les batailles).

## 13 octies tricies. Passe du 2026-11-29 (G77) : chemins continus, essai de matieres

- Sol G76 retire de `render/groundLook.ts` et `render/ambiance.ts` (plus de `soil`, de `GROUND_SOIL` ni de 5e valeur
  de `GroundStates`).
- Formes : `data/settlementShapes.ts` (forme `path` : distance exacte a une polyligne ; `ApronStyle`,
  `CELL_APRON`, `COMPACT_APRON`) ; `data/villagePaths.ts` (simplification, lissage, ondulation ; `maskShapes` ;
  `villageMask`) ; `render/settlementGround.ts` `settlementGroundShapes`.
- Habillage continu : `render/pathMask.ts` (distance signee en texture R8, 4 points par case, paquets de formes ;
  cases cachees). Branche par `render/board.ts` (village, a la construction du plateau) et `main.ts`
  `repaintSettlementGround` (constructions) ; shader de l'herbe `GROUND_PATHMASK` (apres `color_fragment`).
  Actif seulement avec `AmbianceSettings.pathMask` (Sous-bois de nuit).
- Essai de matieres : `render/groundDemo.ts` (`?matieres=demo`, uniformes et textures, F7), shader de l'herbe
  `GROUND_DEMO` ; secteur choisi par `render/board.ts` `placeGroundDemo`.

## 13 septies tricies. Passe du 2026-11-28 (G76) : matiere des sols, fenetres allumees

- **Sol retire le 2026-11-29 (G77)** ; le reste de cette section (fenetres) reste valable.

- Sols : `AmbianceSettings.soil` (`render/ambiance.ts`) ; shader du sol `render/groundLook.ts` : bloc GLSL
  `GROUND_SOIL` (`soilFacetAt`, `groundSoil`, uniformes `soil*`), normales inclinees apres
  `normal_fragment_maps` (`groundFacetTilt`), cle de programme `-soil`. `GroundStates` : 5e valeur par coin
  (proximite de l'herbe), 2e canal de la terre ; portee comprise dans `groundRepaintReach`.
- Fenetres : `render/windowGlow.ts` (`markWindowAtlas` au chargement des batiments du joueur dans
  `render/assetLibrary.ts` ; `applyWindowGlow` sur les materiaux clones de `render/buildingView.ts`, avant
  l'ombre de contact ; etat par vue : chantier, termine, detruit). Aucune lumiere, aucun appel de dessin en plus.

## 13 sexies tricies. Passe du 2026-11-27 (G75) : Sous-bois de nuit

- Troisieme jeu de valeurs du meme systeme (`render/ambiance.ts`, id `sousbois-nuit`) : aucune logique nouvelle
  pour la nuit (lumieres, brume, sols, foyers, minimap passent par les accroches de G74).
- Vignettes : `AmbianceSettings.thumbnailLift`, applique par `render/hudThumbnails.ts` aux materiaux clones dont le
  nom est dans `AMBIANCE_TINTED_MATERIALS` (`render/assetLibrary.ts`).
- Tests en jeu : `TEST_QUERY_EXTRA` (`tests/game/lib.cjs`) ajoute un parametre d'adresse a toutes les pages.

## 13 quinquetricies. Passe du 2026-11-26 (G74) : ambiances sombres, systeme commun

- Palettes : `render/ambiance.ts` (`AmbianceSettings`, `ambiance()` lu une fois a l'import, null sans
  `?ambiance=`). Aucune logique de rendu dans ce module ; chaque point d'accroche garde sa valeur d'origine sans
  ambiance.
- Sol : `render/groundLook.ts` — `groundMacro` (grandes nuances `broad`), `setGroundCanopy` (proximite des
  arbres par case, appelee par `render/board.ts` `createBoard` avant le sol), `GroundStates` (etat « dense »
  de l'herbe = max(herbe dense, couvert) ; terre : part de terre battue dans le 1er canal), shader `living`
  (`GROUND_AMBIANCE` : litiere, calme des chemins ; cle de programme `-ambiance`).
- Vegetation : `render/assetLibrary.ts` `tintNatureModel` (materiaux Kenney `leafsGreen`, `leafsDark`,
  `woodBark`, `woodBarkDark`, `grass`, au chargement) ; buissons de baies `render/props.ts`.
- Lumieres chaudes `render/warmLights.ts` ; minimap `ui/minimap.ts` (fond seulement).

## 13 quatertricies. Passe du 2026-11-25 (G73) : recherche de la ville, volume des rochers, points de passage

- Recherche de la ville : `World.townResearch` (liste de `TownResearchOrder`, `sim/entity.ts`),
  `World.queueTownResearch` / `cancelTownResearch`, avancee par `tickTownResearch`
  (`sim/systems/buildingProduction.ts`) au meme endroit du pas que les files des batiments ; fin signalee dans
  `World.productionUpgradeEvents` (variante `townResearch`, sans batiment hote) ; videe par `World.clear`. La
  simulation ne connait ni le cout ni l'effet (`techId` opaque). Orchestration : `run/productionOrders.ts`
  (`queueTechnologyOrder` aiguille selon `TechnologyDef.town`, `cancelTownResearch`, `townResearchOrder`,
  `isTechnologyPending`, `completeOrders`) ; fiches : `main.ts` `wallSpikesFiche('wall' | 'townhall')`.
- Volume des rochers : `config/resourceNodes.ts` (`depositAxis`, `depositYaw`, `depositBodyPad`,
  `depositEndCaps`, `ResourceBlock.pad` / `padAxis`) ; collision : obstacles synthetiques `bodyPad`
  (`World.setMap`, `computeResourceObstacles`) ; grille : `sim/pathfinding.ts` `buildPathGrid` (cases de bord
  fermees si le passage restant est trop etroit, sinon `PathGrid.waypointShift`, applique par `findPath`) ;
  emplacements : `sim/harvestStands.ts` `harvestStandSlots` ; rendu : `render/rocks.ts` `createRock`.
- Points de passage : `sim/systems/movement.ts` `waypointReached` (a portee du centre, ou dans la case et deja
  depasse vers le point suivant) remplace le seul test de distance sur les cinq sites de suivi de chemin.

## 14. Audio

- `audio/` contient un moteur complet : `AudioManager` (bus, budget de voix,
  catalogue de sons nommés), `synthesis.ts`, `sounds/*`.
- Il est **présent mais déconnecté** : `main.ts` n'appelle jamais `unlock()`.
  Aucun `AudioContext` n'est créé et `play()` ne fait rien.
- Les volumes sont lus et écrits via `run/userSettings.ts` (écran
  Paramètres).

## 15. Points chauds techniques

- **`main.ts`** est de loin le plus gros fichier du projet (8 068 lignes
  le 2026-11-04 après la passe de modernisation 1 ; 10 536 avant). Il
  contient :
  - l'état global de session (`world`, `currentRun`, `currentMap`,
    `metaProgress`) ;
  - tous les écouteurs d'entrée ;
  - le démarrage et la fin d'une run de Survie (`startSurvivalWorld`,
    `endSurvivalRun`) ;
  - les sélections et le branchement de la fiche d'entité ;
  - la consommation des événements de simulation ;
  - chantiers, files de production, murs, Forge, Église ;
  - le Héros (sorts, récolte, cargo, inventaire) ;
  - l'orchestration de l'éditeur.

  Beaucoup d'états de module y sont partagés, et l'ordre de déclaration y
  compte (initialisation au chargement du module). Le code de l'ancienne
  boucle en manches (placement, Boutique, fin de manche, agrandissement,
  parchemins ; `inPlacementPhase` apparaissait 32 fois) a été retiré le
  2026-11-04.
- **`ui/screens.ts`** est le deuxième plus gros fichier : il regroupe tous
  les écrans et leurs calculs d'affichage (prix, effets).
- **Chantier G84, intégré le 2026-11-27** (`DESIGN_DECISIONS.md` G84) :
  - `render/essaiG84.ts` porte l'état des réglages (`ESSAI_ETAT`, préréglages,
    uniformes partagés). `ESSAI_G84` est vrai dans toute page : le code des
    modules `render/essai*.ts` (sols, gué, cascade, arbres, parois, traces,
    touffes, neige des objets) est toujours compilé ; une partie ordinaire
    part de `ESSAI_REFERENCE`. Le nom « essai » est resté : ces modules
    servent aussi le panneau de comparaison (`ui/trialPanel.ts`, `?essai`).
  - `config/essaiMonde.ts` décrit les options de monde (relief, camp,
    biomes, cascade) ; elles voyagent avec les paliers de richesse
    (`SurvivalRichness.essai`) jusqu'au générateur, sur le fil principal
    comme dans le Worker, et sont notées dans `MapDef.generator.essai`.
    La simulation ne les lit pas : elle reçoit la carte générée.
  - `render/pathMask.ts` : un champ des chemins **par plateau** (`Board.pathMask`,
    libéré avec lui), activé par `setActivePathMask` comme le champ de l'eau
    (`setActiveWaterField`). Les touffes d'herbe le lisent sur l'unité
    centrale (`coversDirt`), le shader du sol dans une texture.
    **Touffes de bord** (2026-11-27) : le champ propose des emplacements
    (`PathMask.clumps`, tirage par mailles ancrées au monde, hors des lieux
    de passage donnés par `villageMask().bare` et par
    `setSettlementShapes`) ; correctif de pose (2026-11-29) : `rasterize` garde
    le champ du village seul (`fondVillage`) et, pour une pose dont le
    rectangle ne change pas, ne recalcule que les paquets atteints par les
    nouvelles formes ; distances préparées par `prepareShapeDistance`
    (`data/settlementShapes.ts`) ; `GrassTufts.planterBord` y plante les touffes
    (maillage et matériau à part : jamais réduites au dézoom, non repliées
    par la règle des bords vivants de `render/essaiTouffes.ts`) et rend au
    champ celles qui sont en place (`PathMask.setPlanted` : canal G, ombre
    de contact). Tout retrait de touffes (`clearFootprint`, `clearWall`,
    `clearCells`) passe aussi par elles ; `clearPaths` les refait.
    **Bord dessiné** (2026-11-27) : le shader dessine le bord de la terre
    `PATH_AVANCE` case au-delà du contour des formes (`PATH_ELARGI`, exporté
    par `render/pathMask.ts` et repris tel quel par le shader, plus la moitié
    du fondu des raccords) ; le semis des touffes (`coversDirt`) et les
    emplacements des touffes de bord se règlent sur ce bord-là : changer
    l'avancée dans le shader sans changer la constante laisserait des
    touffes sur la terre. Canal A du champ : 1 sur un chemin, 0 sur une
    place ou un abord (les lignes de passage ne suivent que les chemins).
    **Teinte et lignes** (2026-11-27 au soir) : la teinte de la terre est
    une constante du shader (`PATH_TEINTE`), celle de la texture de terre
    n'est plus lue (seule sa clarté l'est) ; la force des lignes de passage
    vient de l'état d'essai `cheminLignes` (`render/essaiG84.ts`, uniforme
    `uEssaiPose2.z`, réglé au panneau). Le morceau de shader des sols
    d'essai (`render/essaiSols.ts`) s'applique après la terre des chemins,
    dans le même fragment : tout procédé qui reconnaît un sol à sa couleur
    doit en exclure la terre du champ (`essaiPathCouv`), comme la plaine
    minérale depuis cette date (`KNOWN_ISSUES.md` KI-123).
  - `render/waterField.ts` dessine aussi l'écume du pied de la cascade
    (`WaterField.setCascade`, uniformes `uEssaiCasc`).
  - Lectures de l'adresse hors de `main.ts` : `KNOWN_ISSUES.md` KI-118.
- Autres fichiers volumineux : `sim/systems/movement.ts` (déplacement,
  évitement, anti-blocage, collisions) et `ui/style.css`.

## 16. Pièges techniques confirmés

- **Matrices du rendu** (2026-11-18, grand monde) : `Renderer.scene.matrixAutoUpdate`
  est **faux** (la scène ne force plus le recalcul de tous ses descendants à
  chaque image). Un objet à `matrixAutoUpdate` vrai (défaut) se met à jour
  avec ses enfants comme avant ; le plateau statique est figé une fois
  (`freezeStaticTransforms`, `render/meshHelpers.ts`, appelé par
  `createBoard` ; une branche avec un squelette garde sa mise à jour), et,
  depuis le 2026-11-21, son sol et ses décors instanciés sont scellés (plus
  parcourus, `sealStaticSubtree`) ; la scène n'est mise à jour qu'une fois
  par image, par `Renderer.render` (`scene.matrixWorldAutoUpdate` faux) ; une
  vue d'unité ou un tas masqué saute ses matrices
  (`skipMatrixUpdatesWhileHidden`) ; au-delà de 1 500 paquets
  (`HIDE_EMPTY_MIN`, `render/decorInstancing.ts`), un paquet de décors
  sans décor révélé est masqué (en dessous, le masquer reportait la
  préparation de ses shaders au lancement de la partie). Un nouvel objet à `matrixAutoUpdate`
  faux posé directement sous la scène doit appeler lui-même
  `updateMatrixWorld`. Ombres (2026-11-20, KI-43) : `Renderer.fitShadow`,
  appelé par `render()`, ajuste à chaque image la caméra d'ombre du soleil
  à la vue : coins de la caméra orthographique projetés sur les plans
  `SHADOW_RECEIVER_MIN_Y` et `SHADOW_RECEIVER_MAX_Y`, boîte dans des axes
  alignés sur la vue (`shadow.camera.up`), demi-tailles sur une échelle de
  crans (`SHADOW_SIZE_STEP`), centre calé sur un texel, plans de profondeur
  et position du soleil recalculés (direction fixe, `sunBack`), biais
  proportionnel au texel ; en vue éloignée, `shadow.intensity` décroît puis
  `shadow.autoUpdate` passe à faux (aucun shader recompilé, `castShadow`
  ne change jamais). `shadowState()` : lecture pour les tests. Les hauteurs
  sont des constantes de `render/renderer.ts`, à relever si un relief ou un
  objet dépasse 6 (reçoit) ou 9 cases (porte).
- **Sol en morceaux sur une grande carte** : au-delà de 20 000 cases
  (`MEMO_ALL_CELLS`, `render/terrainChunks.ts`), les transitions de
  surface ne sont gardées (`TerrainContext.memoizeCell`,
  `render/surfaceBlend.ts`) que pour les morceaux déjà reconstruits une
  fois ; les garder toutes retenait ~470 Mo de tableaux sur 136 000 cases.
- **Brouillard par tuiles** (`render/fogOfWar.ts`) : après la première mise
  à jour (complète), seules les tuiles actives sont reprises ; `fullScan`
  rend le parcours complet (comparaison en test).

- **Matériaux partagés** : `Object3D.clone()` ne clone pas les matériaux.
  Toute vue qui modifie un matériau (flash, fondu, transparence) clone d'abord
  les siens (`buildingView.ts`, rigs, fantômes de l'éditeur, silhouettes de
  `unitMovePreview.ts`).
- **Rigs** :
  - `SkeletonUtils.clone` est obligatoire pour un modèle riggé (un clone
    simple partagerait le squelette) ;
  - la correction d'orientation se pose sur un **enfant**, jamais sur la
    racine, que `UnitViews` réécrit à chaque frame.
- **Modèles glTF** : `metalness` est forcé, et l'émissive intégrée est
  neutralisée (le flash de dégâts suppose une émissive de repos nulle).
- **Lumières** : aucune `PointLight` n'est ajoutée ni retirée en cours de
  partie (réserve fixe, `render/vfx/lightPool.ts`). Changer le nombre de
  lumières force une recompilation des shaders. Toute lumière ajoutée à la
  scène du jeu passe par `shareLightWithOverlays` (`render/fogOfWar.ts`,
  2026-11-21, ci-dessous).
- **Montants fractionnaires** : l'or passe par `roundGold` pour éviter la
  dérive de virgule flottante.
- **Raycast** : `THREE.Raycaster` ignore `visible`. Un mesh invisible reste
  donc touchable (c'est le principe de la zone de saisie de l'anneau de
  l'éditeur). Les indicateurs qui ne doivent pas l'être (anneaux de
  sélection d'unité, silhouettes et empreintes de l'aperçu) neutralisent
  leur méthode `raycast`.
- **Raycast avant le premier rendu d'un modèle animé** : ne jamais lancer de
  rayon sur un modèle riggé tout juste créé, avant qu'il ait été rendu. Sa
  sphère englobante peut être calculée avec des os pas encore mis à jour,
  puis gardée en cache, et le modèle devient impossible à toucher. Voir
  **KI-23**.
- **État de session hors `RunState`** (vues, sélections, minuteurs de
  Mine, correspondances entité ↔ bâtiment possédé) : il est remis à zéro à
  chaque nouvelle run et à chaque fin de run (`resetRunViews`,
  `clearBattleWorld`, `main.ts`).
- **Cache des bornes d'obstacles** (`sim/geometry.ts`) : les bornes sont
  mises en cache par **référence de tableau**, ce qui suppose une liste
  d'obstacles stable pendant une bataille. Or les emprises de bâtiments sont
  ajoutées et retirées **en place** dans `World.obstacles`. Hypothèse **non
  testée** : après la destruction d'un bâtiment en cours de bataille, les
  collisions et la ligne de tir pourraient encore lire des bornes périmées.
  À vérifier.
- **Coûts de three.js par appel de rendu** (mesurés le 2026-11-21, KI-88 ;
  three 0.185) :
  - `WebGLRenderer.render` appelle `scene.updateMatrixWorld()` à chaque appel
    quand `scene.matrixWorldAutoUpdate` est vrai, et la récursion visite
    **tous** les descendants, figés et masqués compris : un objet à
    `matrixAutoUpdate` faux n'est plus recalculé, mais reste visité. Le jeu
    rend la scène deux fois par image (scène principale, puis repères de la
    couche 1). **Corrigé le 2026-11-21** : `scene.matrixWorldAutoUpdate` faux,
    une mise à jour par image dans `Renderer.render` (après `fitShadow`, qui
    déplace le soleil) ; sol et décors instanciés scellés
    (`meshHelpers.sealStaticSubtree`, `markStaticSubtreeDirty` appelé par
    `ChunkedTerrainView` quand un morceau change). Un objet qui doit bouger ne
    se place jamais sous un sous-arbre scellé ; une nouvelle passe de rendu
    de la scène n'a pas à refaire la mise à jour ;
  - l'état des lumières est propre à la scène : un rendu de la même scène
    avec un autre ensemble de lumières (passe des repères, couche 1, sans
    lumière) change sa version et force, au rendu suivant, la réévaluation
    du programme de chaque matériau éclairé (`getParameters`,
    `getProgram`), à chaque image. **Corrigé le 2026-11-21** : toute lumière
    de la scène du jeu passe par `fogOfWar.shareLightWithOverlays` à sa
    création (couche des repères en plus), et la passe des repères ne
    recalcule pas la carte d'ombre (`shadowMap.autoUpdate` faux le temps de
    cette passe). Une lumière ajoutée sans cet appel réintroduit le coût
    (contrôle : `tests/game/couts-rendu-jeu.cjs`) ;
  - chaque `PointLight` visible entre dans tous les shaders éclairés, même
    d'intensité nulle : les feux des camps (une lumière par camp,
    `render/campViews.ts`) font varier les shaders avec la graine et la
    taille du monde, et tout changement de leur nombre recompile tous les
    matériaux éclairés (8,9 s d'image figée mesurée sans cache).

## 17. Vérifier une modification

- `npm run build` (depuis `arrow-tactics/`) vérifie les types puis construit
  le bundle. C'est la vérification de référence.
- **Tests dans le dépôt** (depuis le 2026-11-04, `arrow-tactics/tests/`,
  mode d'emploi dans `tests/README.md`) :
  - `npm run test:sim` : scripts `tests/sim/*.mts` exécutés par Node
    (24+, suppression native des types via `tests/ts-register.mjs`), sans
    navigateur ni Vite, qui importent directement `src/sim`, `src/run`,
    `src/data` et `src/config` (le générateur de carte compris). Environ
    80 s. `node tests/run-sim.mjs nom` filtre par nom de fichier ;
  - `npm run test:game` : scripts `tests/game/*.cjs` (Playwright, Edge
    par `channel: 'msedge'`) : le lanceur démarre un Vite dédié sur le
    port `TEST_VITE_PORT` (5177), sauf si `VITE_BASE` est défini, et
    l'arrête à la fin ; chaque script ouvre le jeu et pilote le DOM et
    `window.__world`. Plusieurs minutes ; `node tests/run-game.mjs nom`
    filtre ;
  - `npm test` enchaîne les deux. Un test échoue si son processus sort en
    erreur ou si sa sortie contient « ECHEC ». Les captures vont dans
    `tests/game/out/` (ignoré par Git).
  - Ce n'est **pas** une couverture complète : les tests fixent des
    contrats (démarrage, production, talents, technologies et
    améliorations — `tests/sim/technologies.mts`, `tests/game/forge-jeu.cjs`
    —, défaite, cargo, camps, murs, générateur) ; une modification
    d'équilibrage peut légitimement en changer un, à documenter.
- Playwright est installé comme dépendance, mais son navigateur ne l'est pas
  forcément sur la machine. Sous Windows, `channel: 'msedge'` permet
  d'utiliser Edge à la place ; c'est ce que font les tests.
- **Mesures de performance** (2026-11-21, KI-88, G61) : sonde
  `render/perfProbe.ts`, installée par `main.ts` seulement avec `?perf` dans
  l'adresse (sans ce paramètre, rien n'est installé). Elle enveloppe des
  méthodes existantes (pas de simulation, `World.step`, HUD, minimap, vues des
  unités, `Renderer.render`, chaque appel WebGL étiqueté par passe, carte
  d'ombre) et expose `window.arrowPerf` : intervalle entre images, temps CPU
  exclusif par section, appels de dessin de l'image complète
  (`renderer.info.autoReset` faux sous la sonde), temps GPU par passe en
  option (`EXT_disjoint_timer_query_webgl2`), inventaire de la scène et
  mémoire. Protocole et scénarios : `arrow-tactics/tests/perf/README.md`
  (build de production, Edge au premier plan) ; hors de `npm test`.
