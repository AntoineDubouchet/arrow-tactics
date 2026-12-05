# Assets visuels

Ce document décrit les assets visuels d'Arrow Tactics **tels qu'ils existent
aujourd'hui** dans la branche `reprise-2026` : provenance, rangement,
chargement, conventions et pièges. En cas d'écart, le code et le contenu de
`public/` font foi.

Pour le pipeline de rendu en général, voir `ARCHITECTURE.md`. Pour le catalogue
de l'éditeur de maps, voir `EDITOR.md`. Pour les problèmes connus, voir
`KNOWN_ISSUES.md`.

## Sommaire

1. Vue d'ensemble
2. Arborescence de `public/`
3. Assets du jeu, famille par famille
4. Assets inutilisés / legacy
5. Chargement et cache
6. Conventions d'import et de rendu
7. Qui utilise quoi : jeu, éditeur, bâtiments gameplay
8. Sources et droits
9. Ajouter un nouvel asset
10. Pièges connus

**Trois statuts** sont utilisés dans tout le document :

| Statut | Signification |
|---|---|
| **Utilisé** | Affiché en partie normale : unités, Baliste, flèche, sol, ciel, VFX, icônes, décor de la carte de campagne, bâtiments gameplay |
| **Référencé / disponible** | Déclaré dans le code et chargé au démarrage, proposé dans le catalogue de l'éditeur, mais absent de la carte de campagne actuelle |
| **Inutilisé / legacy** | Présent dans `public/`, mais jamais chargé par le code |

---

## 1. Vue d'ensemble

> Les poids et nombres de fichiers de ce document sont un **instantané de
> l'audit actuel**. Ils changeront dès qu'un asset sera ajouté ou retiré.

- `public/` : environ **287 Mo**, **374 fichiers**.
- **Copie dans le build** : Vite copie `public/` tel quel dans `dist/`, sans
  tri. Le build pèse donc environ **288 Mo**, assets inutilisés compris (voir
  §4 et KI-16).
- **Versionnement** : tous les fichiers de `public/` sont suivis directement
  par Git. Le dépôt ne suit aucun fichier avec Git LFS et ne contient aucun
  `.gitattributes`.
- **Formats présents** : `.glb`, `.gltf` + `.bin`, `.obj` + `.mtl`, `.fbx`,
  `.png`, `.tga`. Les `.tga` ne sont jamais chargés.

## 2. Arborescence de `public/`

| Dossier | Fichiers | Poids | Formats | Contenu |
|---|---|---|---|---|
| `models/archer/` | 12 | ~78 Mo | .glb | Archer bleu / rouge : base, marche, 3 morts, attaque |
| `models/fantassin/` | 2 | ~19 Mo | .glb | Ancien Fantassin bleu / rouge (`?footman=v1`, repli du Footman V2) |
| `assets/units/footman_v2/` | 30 | ~58 Mo | .glb, .json, .png | Footman V2 (Fantassin par défaut) : corps, épée, boucliers, clips, textures PBR 2K |
| `assets/units/toon/` | 20, plus 4 dans `atelier/` | ~9,7 Mo, plus ~4,6 Mo | .glb, .png, .json | Unités Toon RTS humaines et barbares (Oracle, Piquier et Vengeur par défaut, les autres en laboratoire) et catalogues de l'Atelier de personnage : **locales, non versionnées** (§3.1) |
| `models/sentinel/` | 2 | ~20,5 Mo | .glb | Sentinelle bleue / rouge |
| `models/mage/` | 1 | ~4,4 Mo | .glb | Mage (maillage + 5 clips) |
| `models/ballista/fbx/` | 11 | ~150,7 Mo | .fbx, .png, .tga | Baliste actuelle, animations, textures |
| `models/ballista/` | 2 | ~0,02 Mo | .obj, .png | Ancienne baliste |
| `models/arrow/` | 1 | <0,01 Mo | .obj | Flèche du joueur |
| `models/nature/` | 110 | ~1 Mo | .glb | Décor Kenney |
| `models/kaykit/` | 217 | ~4,7 Mo | .gltf, .bin, .png | Décor KayKit : 40 modèles d'origine + 68 du pack EXTRA (§3.5), texture partagée |
| `models/buildings/` | 129 | ~7,5 Mo | .obj, .mtl, .png | Bâtiments KayKit (64 pièces + texture partagée) |
| `textures/ground/` | 2 | ~3 Mo | .png | Herbe, terre |
| `textures/` (racine) | 1 | ~1,5 Mo | .png | `sky_background.png` |
| `textures/vfx/` | 18 | ~1 Mo | .png | Textures d'effets |
| `textures/ui/battle-spells/` | 2 | ~0,04 Mo | .png | Icônes des parchemins |
| `projectiles.json` | 1 | ~1 Ko | .json | Apparence des projectiles (2026-12-01, exporté par l'éditeur d'équipement, section « Projectiles » ; format `data/projectileStyles.ts`). **Données**, à nous |
| `batiments/` | 15 | ~1,08 Mo | .json | Modèles des bâtiments d'atelier (G85, 2026-11-28) : `index.json` (tous les modèles, et `jeu` : ceux validés, qui remplacent les modèles achetés de leur type en survie normale) et un fichier par bâtiment (validés : l'Hôtel de ville, forum de 255 pièces, la Maison, 307 pièces, et depuis le 2026-11-29 l'Auberge, 344 pièces, la Palissade, 136 pièces, et la Porte de palissade, 215 pièces (231 depuis la correction du raccord de ses battants), ces deux dernières en modules de rempart habillant toutes les pièces de mur, puis la Caserne, 454 pièces, emprise 4 × 4, le Camp d'archerie, le Guet du Chêne, 512 pièces, emprise 4 × 4, la Scierie, 493 pièces, emprise 3 × 3, le Camp de mineurs, 585 pièces, emprise 3 × 3, et depuis le 2026-11-29 la Forge, 454 pièces, emprise 2 × 2, et l'Écurie, 847 pièces, emprise 4 × 4 ; et depuis le 2026-11-30 la Baliste, 814 pièces, emprise 2,4 × 2,4, dix niveaux générés et validés, et le Champ de la Maison, 91 pièces, 4 × 2, premier jet généré, posé derrière les Maisons cultivées ; plus de brouillon). **Données**, aucun asset tiers : les formes sont générées par le code (§3.8) |

Les chemins sont servis depuis la racine du site (`/models/...`,
`/textures/...`, `/batiments/...`).

## 3. Assets du jeu, famille par famille

### 3.1 Unités riggées — utilisées

Quatre unités jouables, toutes des `.glb` avec squelette (`SkinnedMesh`) :

| Unité | Fichiers chargés | Teinte d'équipe | Animations |
|---|---|---|---|
| Fantassin (Footman V2, par défaut) | `assets/units/footman_v2/` : `footman_{blue,red}.glb`, `sword.glb`, `shield_{blue,red}.glb`, clips JSON, textures PNG | Un rig et des textures par camp | Marche et Left Slash depuis les clips JSON (Spartan Kick conservé, non joué) |
| Fantassin V1 (`?footman=v1`, repli si un asset V2 manque) | `fantassin_{blue,red}_base.glb` | Deux exports déjà teintés | Marche et attaque générées par le code |
| Archer | `archer_{blue,red}_base.glb` + `_walk`, `_death`, `_death_forward`, `_death_slow` | Deux exports déjà teintés | Marche et 3 morts depuis les fichiers ; attaque générée par le code |
| Mage | `mage_biped.glb` | Teinte par le code (couleur d'équipe éclaircie) | `Walking`, `Attack`, `mage_soell_cast_4` depuis le fichier |
| Sentinelle | `sentinel_{blue,red}.glb` | Deux exports déjà teintés | Marche, attaques et Provocation générées par le code |

- Le fichier du Mage contient aussi `Running` et `mage_soell_cast_7`, qui ne
  sont pas utilisés.
- Fichiers : `render/fantassinV2Rig.ts` (Footman V2, assets produits par
  `tools/footman-v2/`), `fantassinRig.ts`, `archerRig.ts`, `mageRig.ts`,
  `sentinelRig.ts`, et `render/riggedGltf.ts` pour le chargement commun.

**En laboratoire (2026-11-01), jamais par défaut** : Fantassin, Archer, Mage
et Sentinelle **Toon RTS**, `public/assets/units/toon/`, chargés seulement
avec `?toonUnits=human` (les quatre) ou une liste
(`?toonUnits=fantassin,sentinelle`) ;
`&toonMix=1` n'en remplace qu'un sur deux ; `&toonColors=green,orange`
choisit les palettes du joueur et de l'ennemi.

**Oracle, Piquier et Vengeur** (2026-11-01) : sans modèle officiel, ils
sont en Toon RTS **par défaut** dès que leur GLB est présent (`defaultOn`,
jamais alternés par `toonMix`), et font partie de `?toonUnits=human`. Sans
leur fichier, l'Oracle reprend le modèle du Mage officiel, le Piquier et
le Vengeur celui du Fantassin officiel (replis PROVISOIRES). Par défaut,
ces trois unités Toon côtoient donc les modèles officiels des autres
(styles mélangés).

**Barbares** (2026-11-01, laboratoire, pack Toon RTS **Barbarians**) :
- `?toonUnits=barbarian` habille, dans les deux camps :
  - le Fantassin en **Guerrier** ;
  - le Vengeur en **Berserker** ;
  - l'Archer en **Chasseur** ;
  - le Mage en **Chaman** ;
  - la Sentinelle en **Brute**.
- `?toonUnits=human,barbarian` garde les humains pour le joueur et met les
  barbares en face.
- Purement visuel : stats, capacités et simulation sont celles de l'unité
  habillée.
- GLB `barbarian_*.glb` et textures partagées `brb_albedo.png` /
  `brb_team_mask.png`, mêmes palettes que les humains.
- Sans un GLB barbare, l'unité garde son modèle humain Toon s'il est
  demandé, sinon son modèle officiel.

- Un GLB par unité (`human_footman`, `human_archer`, `human_mage`,
  `human_sentinel`, `human_oracle`, `human_pikeman`, `human_avenger`, `human_hero`, `human_light_cavalry` : un maillage skinné de 390 à 490 triangles, un
  matériau, squelette de 29 os, **tous** les clips du pack ; Sentinelle
  affichée 15 % plus grande, rendu seulement ; Héros : trois outils en maillages séparés (2026-11-02 : unité
  **mixte** composée dans l'Atelier, pièces et marteau barbares, hache et pioche WK ; un outil peut venir d'une
  autre source, `{"piece", "source"}`) ; unité mixte : un matériau par source (`<unité>` puis
  `<unité>__<textures>`), le jeu applique l'atlas désigné par ce suffixe (`render/toonUnitRig.ts`) ; cavaleries : FBX
  « single mesh » `*_Light_B`, squelette de 46 os (cheval + cavalier), cheval humain en maillage séparé avec sa
  texture `wk_horse.png` ; voir le README de `tools/toon-units/`) et deux PNG 1024 **partagés** : atlas neutre et
  masque des zones d'équipe (`wk_albedo.png`, `wk_team_mask.png`).
- Couleur d'équipe : l'atlas neutre est multiplié par la teinte d'une palette
  dans les zones du masque (shader, `TOON_PALETTES` : bleu, rouge, vert,
  violet, orange, neutre…) ; la palette est choisie par camp, distincte de
  l'identité du camp.
- Produits par `tools/toon-units/` (Blender en ligne de commande, une unité =
  des pièces du FBX modulaire et un dossier d'animations, voir `units.json`)
  depuis le pack Toon RTS Units ; voir son README pour les pièces, les clips
  et l'ajout d'une faction. Fichier : `render/toonUnitRig.ts`.
- **Assets commerciaux, jamais dans Git** : le pack Toon RTS Units est un
  pack payant du Unity Asset Store, et le dépôt est public. Ses sources (FBX,
  atlas TGA, PSD) restent hors du dépôt, dans
  `C:\Users\antoi\ToonRTS_Test\Assets\Toon_RTS\WesternKingdoms\` et
  `...\Toon_RTS\Barbarians\` (chemins lus dans `tools/toon-units/units.json`,
  champ `pack`). Les sorties
  (`public/assets/units/toon/`) en sont dérivées : elles sont ignorées par
  Git (`.gitignore` à la racine), restent locales et se reconstruisent depuis
  `arrow-tactics/` :
  `"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" -b --factory-startup --python-exit-code 1 --python tools/toon-units/build_toon_unit.py -- --config tools/toon-units/units.json --out public/assets/units/toon --all`.
  Seuls le script, sa configuration et sa documentation sont versionnés.
- **Atelier de personnage** (2026-11-01, outil interne, menu principal) :
  il lit `toon/atelier/<source>_atelier.glb` et `.json`. Ce sont toutes les
  pièces du FBX modulaire, séparées, avec les clips des dossiers
  `atelier_animations`. Ils sont produits par la même commande, avec
  `--atelier public/assets/units/toon/atelier` (README de
  `tools/toon-units/`). Mêmes droits, également ignorés par Git. Sans eux,
  l'Atelier affiche « Catalogue indisponible » et un bouton « Fermer »
  (d'après le code, non testé). Le jeu n'en dépend pas.
- Sans ces fichiers (autre machine, clone neuf), le build et le jeu par
  défaut fonctionnent ; avec `?toonUnits=`, chaque unité absente garde son
  modèle officiel, l'Oracle prend celui du Mage, le Piquier et le Vengeur
  celui du Fantassin (avertissement dans la console, y compris sans
  paramètre pour ces trois unités).

### 3.2 Baliste et tour — utilisées

- **Baliste** :
  - fichiers chargés dans `models/ballista/fbx/` : `Ballista.fbx` (corps riggé),
    `Ballista_Shot_Anim.fbx`, `Ballista_AfterShot_Anim.fbx` ;
  - textures : `T_Ballista_C.png` (couleur), `T_Ballista_N.png` (normales),
    `T_Ballista_ORM.png` (occlusion / rugosité / métal) ;
  - code : `render/ballista.ts`.
- **Tour** : la Baliste est posée au sommet du bâtiment KayKit
  `blue_tower_base` (§3.6).

### 3.3 Flèche du joueur — utilisée

- `models/arrow/arrow_bow.obj`, sans `.mtl`. Le fichier mentionne un
  `arrow_bow.mtl` absent ; il est ignoré.
- La couleur est posée par le code, sommet par sommet : pointe, bois,
  empennage. Code : `render/playerArrowView.ts`.

### 3.4 Décor Kenney (`models/nature/`)

- Les 110 fichiers sont déclarés dans `render/assetLibrary.ts` et **chargés au
  démarrage**.
- **Utilisés sur la carte de campagne** :
  - rochers (pools de masses, d'accents plats et de débris) ;
  - arbres (pool aléatoire `TREE_MODELS` + modèles imposés, surtout des pins) ;
  - props : buissons, plantes, fleurs, souches, bûches, champignons, feux de
    camp, pot, panneau.
- **Référencés / disponibles** : les autres arbres et props, posables depuis
  l'éditeur.

### 3.4 bis Chênes de lisière (`models/chenes/`, 2026-12-05)

- Cinq GLB d'Antoine (Chêne commun, Jeune chêne, Chêne penché, Chêne de la lisière, Chêne frappé par l'orage),
  copiés tels quels depuis son dossier de travail `arbres-lisiere` (hors dépôt : planche, catalogue et sources
  `fabriquer.py` / script Blender 4.3). Géométrie et couleurs de sommet seulement, axe vertical Y, origine au pied du
  tronc, échelle commune aux cinq ; 3 000 à 4 400 triangles chacun.
- **Droits** : modèles faits par Antoine pour le jeu (ses propres scripts), aucune licence tierce.
- Chargés une fois avec les décors (`render/oaks.ts`, `loadOaks`), géométrie partagée, un matériau commun
  (`MeshStandardMaterial`, couleurs de sommet, deux faces) ; le matériau d'origine des GLB (dont le
  `KHR_materials_specular` du vieux chêne) n'est pas utilisé. Orientation : la composition tourne le bras du penché
  (+95 degrés dans son repère), le bras du frappé (−97) et le creux du vieux chêne (+16) vers l'espace libre.
- Ils remplacent le rendu des arbres Kenney ci-dessus (`?arbres=anciens` les remet).

### 3.5 Décor KayKit (`models/kaykit/`)

- 40 modèles `.gltf` + `.bin` (rochers, arbres, plantes aquatiques, caisses,
  tonneaux, drapeaux, tente…) et une texture partagée,
  `hexagons_medieval.png`.
- **Référencés / disponibles** : tous sont chargés au démarrage et proposés
  dans l'éditeur (groupe « KayKit (médiéval) »). Aucun n'est posé sur la carte
  de campagne actuelle.

**Pack complet KayKit (Medieval Hexagon Pack 1.0 EXTRA, CC0)** — source
locale d'Antoine (dossier hors dépôt, jamais référencé par le jeu). Audit :
404 modèles `.gltf` ; le pack FREE (221) y est entièrement inclus. Les 86
modèles déjà présents dans le projet sont identiques au pack (hors fins de
ligne), sauf 4 versions différentes **non remplacées** : ponts A/B et moulin
à eau bleu/rouge (décors seulement ; aucun modèle gameplay ne change).

- **68 modèles ajoutés** (`.gltf` + `.bin`, même texture partagée,
  `LAZY_KAYKIT_BUILDINGS` / `LAZY_KAYKIT_PROPS` de
  `render/assetLibrary.ts`) :
  - murailles (7) et clôtures (4) du dossier `neutral` : segment droit et
    porte = murailles jouables (`data/buildings.ts`) ; angles et clôtures =
    décors bloquants ;
  - 9 bâtiments d'équipe absents du FREE, en bleu et rouge (18) : quai,
    chantier naval, sanctuaire, écuries, tente, tour à canon, hôtel de
    ville, tour de guet, atelier (décors) ;
  - relief et forêts (24 bloquants, 2 souches traversables) : buttes,
    collines, montagnes, bosquets ;
  - props traversables (7) : ancre, barque, râtelier à barques, palette de
    boulets, botte de foin, abreuvoirs ;
  - matériel militaire statique (6) : charrette, charrette marchande,
    catapulte, canon, navire (bloquants), bannière (traversable).
- **Chargés à la demande** (§5), jamais au démarrage, sauf les deux
  murailles jouables.
- **Échelle** : 1 unité KayKit ≈ 1 case. Les bâtiments se calent sur leur
  emprise (`cloneScaledToFootprint`, arrondi supérieur de la boîte mesurée
  avec 0,1 de tolérance) ; les props gardent leur taille native (facteur
  mesuré). Base au sol et centrage par `recenterOnFootprint`, aucune
  correction d'orientation nécessaire.
- **Exclus** : 61 tuiles hexagonales (terrain incompatible avec la grille
  carrée), 54 bâtiments verts et jaunes (aucune faction dans le jeu), ~131
  « unités » (pions, chevaux, armes et casques isolés, variantes colorées),
  2 nuages, 2 icônes d'interface, et les 221 doublons du pack FREE.
- **Angles de muraille** (pensés pour des hexagones ; mesurés en rendu,
  vue de dessus) : ce sont des **arcs**. Entrée commune (−1 ; 0) vers +X.
  - `wall_corner_A_*` : sortie (0,5 ; −0,87) vers −60° — le mur tourne de
    **60°** (angle intérieur 120°), rayon √3 ≈ 1,73, corde 1,73.
  - `wall_corner_B_*` : sortie (−0,5 ; −0,87) vers −120° — le mur tourne de
    **120°** (angle intérieur 60°), rayon ≈ 0,58, corde 1,0.
  - `*_outside` : créneaux sur le côté **bombé** ; `*_inside` : créneaux sur
    le côté **concave** (face bombée lisse).
  - Aucun coin à 90° (ni « turn », ni « 90 »). Ces arcs servaient de
    virages au Wall V1, **supprimé le 2026-11-02**.
  - **A non utilisé** : sa corde (1,73) le fait entrer de ~0,7 case dans
    chaque segment droit voisin.
  - Les angles restent posables comme décors dans l'éditeur.
- **Porte (`wall_straight_gate`)** : le pack ne contient **aucune animation**
  (aucun bloc `animations` dans les 625 `.gltf`, aucun `AnimationStack` ni
  `AnimationCurve` dans les 1 250 `.fbx` des packs FREE et EXTRA). Le modèle
  a deux nœuds séparés, `wall_straight_gate_door_left` (pivot x = +0,45) et
  `wall_straight_gate_door_right` (pivot x = −0,45), pivots sur les gonds :
  ils étaient animés par code pour la porte du Wall V1 (supprimé le
  2026-11-02) ; le modèle reste un décor.
- **Murs jouables** (2026-11-02) : la **Palissade V2** n'utilise **aucun**
  asset KayKit. Rendu **procédural** (`render/palisade.ts`) : pieux taillés,
  traverses, poteaux d'extrémité, porte à deux battants de planches dont les
  nœuds `palisade_door_left` / `palisade_door_right` (pivots sur les gonds)
  sont tournés par `BuildingView.setDoorOpenness` (quart de tour adouci).
  Un futur asset acheté se branche en remplaçant ce fichier (mêmes noms de
  nœuds pour les battants).

### 3.6 Bâtiments KayKit (`models/buildings/`)

- 64 pièces `.obj` + `.mtl` (27 bleues, 27 rouges, 10 neutres) et une texture
  partagée, `hexagons_medieval.png` (même image que celle de `kaykit/`).
- Elles forment 46 bâtiments : 18 familles × 2 couleurs + 10 neutres. Une
  famille peut regrouper plusieurs pièces, par exemple un toit ou les pales
  d'un moulin.
- **Reflet réduit au chargement** (2026-11-06) : les `.mtl` exportés de Blender
  donnent `Ks 0.5` et `Ns 250` (`specular` 0,214 et `shininess` 250 en Phong) ; un
  pan de toit entier passait au blanc à certains angles. `loadBuildingPart`
  impose 0,06 et 80 (`render/assetLibrary.ts`), fichiers intacts.
- **Utilisés en jeu** :
  - `blue_tower_base` : la tour de la Baliste ;
  - `blue_mine` : le bâtiment gameplay Mine ;
  - `blue_barracks` : le bâtiment gameplay Caserne.
- **Référencés / disponibles** : tous les autres, posables comme simples
  obstacles décoratifs dans l'éditeur.
- Les **murs et clôtures** du pack d'origine n'ont pas été importés.

### 3.7 Textures — utilisées

| Fichier(s) | Usage | Code |
|---|---|---|
| `textures/ground/ground_grass.png`, `ground_dirt.png` | Sol du plateau (texture répétée) | `render/textures.ts` |
| `textures/ground/variants/*.png` (10) | Lot de sol (herbes, terres, mixtes), peignable dans l'éditeur (outil Surface) et comparable avec `?sol=` ; généré par `tools/ground-textures/generate.mjs` (procédural, déterministe, sans source externe) | `config/groundSurfaces.ts` (définitions), `render/groundSurfaces.ts`, `render/textures.ts`, vignettes de `editor/editorUI.ts` |
| `textures/sky_background.png` | Ancien fond de la scène, **plus chargé** depuis le 2026-11-02 (fond noir uni) | — |
| `textures/vfx/*.png` (16 sur 18) | Effets : Boule de feu, projectiles d'ombre, soin, Nova de glace, Blizzard, aura Recyclage | `render/vfxTextures.ts` et les vues d'effets |
| `textures/ui/battle-spells/*.png` | Icônes du parchemin de soin et de la Nova de glace | `ui/itemIcons.ts` |

### 3.8 Ce qui reste généré par le code

Ces éléments n'ont aucun fichier d'asset :

- icône de pièce (SVG pixel, `ui/pixelIcon.ts`) ;
- icônes de repli des objets sans image (SVG, `ui/itemIcons.ts`) ;
- anneaux de sélection, télégraphes, aperçus de cases, fantômes de placement ;
- la plupart des formes des effets (sphères, anneaux), en complément des
  textures VFX ;
- les animations de marche et d'attaque citées en §3.1 ;
- la palissade en rondins bruts (`render/palisade.ts`) ;
- les **bâtiments d'atelier** (G85 : modèles validés dans le jeu ordinaire,
  brouillons avec `batiments=atelier`) : chaque
  pièce (seize formes : rondin, pieu, demi-rondin, poutre, planche,
  contrefiche, trois pans de toiture, quatre pierres, tonneau, toile, et depuis le 2026-12-01 la torche à vrai feu,
  dont le jeu pose la torche des portes de palissade, `render/fireProps.ts`) est
  une forme générée par `render/buildingKit.ts`, colorée par
  sommet, sans texture ni modèle importé. Les fichiers de
  `public/batiments/` ne contiennent que la liste des pièces d'un bâtiment
  (format : `data/buildingModels.ts`). Ils sont à nous : ni licence ni
  attribution. Ils s'écrivent avec l'Atelier de bâtiments (CURRENT_STATE.md
  §16 quater) ; aucune des conventions d'import des §6 et §9 ne s'y
  applique (ni clonage de rig, ni correction d'orientation, ni matériau
  importé).

## 4. Assets inutilisés / legacy

Fichiers présents dans `public/` mais jamais chargés par le code. Ils sont
copiés dans `dist/` à chaque build, environ **150 Mo** au total (instantané).

| Fichier(s) | Poids | Constat |
|---|---|---|
| `models/ballista/fbx/T_Ballista_C.tga`, `_N.tga`, `_ORM.tga` | 3 × 48 Mo | Textures sources ; le jeu charge les versions PNG réduites |
| `models/archer/archer_blue_attack.glb`, `archer_red_attack.glb` | ~13 Mo | Clip retiré, l'attaque est générée par le code |
| `models/ballista/fbx/Ballista_Idle_Anim.fbx` | ~0,09 Mo | Jamais chargé |
| `models/ballista/fbx/Ballista_Arrow.fbx` | ~0,05 Mo | Jamais chargé |
| `models/ballista/ballista_level1.obj`, `ballista_level1_texture.png` | ~0,02 Mo | Ancienne baliste (Blockbench) |
| `textures/vfx/fire_01.png`, `magic_01.png` | ~0,18 Mo | Jamais référencés |

Ce document ne propose aucun nettoyage. Le sujet est suivi dans
`KNOWN_ISSUES.md` (KI-16).

## 5. Chargement et cache

Détail du préchargement et de l'ordre de démarrage : voir `ARCHITECTURE.md`.

- **Décor et bâtiments** : `loadEnvironmentAssets()`
  (`render/assetLibrary.ts`).
  - Charge **une seule fois** tous les modèles Kenney, KayKit et les bâtiments
    (une promesse en cache).
  - Chaque objet posé est ensuite un **clone** ; le même objet n'est jamais
    ajouté deux fois à la scène.
  - `THREE.Cache.enabled = true` : la texture KayKit partagée n'est téléchargée
    qu'une fois. Le **premier** modèle KayKit est chargé seul, les autres
    ensuite (`loadKaykitModel`) : avec ce cache, three.js ne donne l'image
    qu'au premier chargement, et ceux lancés en même temps recevaient une
    texture vide (décors KayKit noirs, corrigé le 2026-10-30).
- **Pack KayKit complet, à la demande** : `ensureModels(keys)` charge une
  fois les modèles demandés et les range dans `buildingsByName` /
  `propsByName`, le rendu restant synchrone. Appelé au démarrage pour les
  bâtiments gameplay (murailles), à l'ouverture de l'éditeur et au
  chargement d'une carte (`obstacleModelKeys`), au choix d'un gabarit du
  catalogue, et par `render/board.ts` avant de construire un plateau. Un
  modèle demandé avant son chargement s'affiche comme une boîte translucide
  (`createMissingModelPlaceholder`), jamais une erreur.
- **Unités et flèche** : préchargées au démarrage dans `main.ts`, en parallèle
  de la construction du plateau.
  - Fonctions : `preloadMageModel`, `preloadFantassinModel`,
    `preloadArcherModel`, `preloadSentinelModel`, `preloadPlayerArrowModel`.
  - Ensuite, `build*Model()` est **synchrone** et lève une erreur si le
    préchargement n'a pas eu lieu.
- **Baliste** : instance unique, construite par `buildBallistaTowerPlatform`
  après `loadEnvironmentAssets`. Elle n'est jamais clonée.
- **Textures VFX** : cache partagé par nom de fichier (`loadVfxTexture`).
- **Textures du sol** : une instance par fichier, chargée une fois puis
  partagée par tous les plateaux (`render/textures.ts`) ; jamais libérée.

## 6. Conventions d'import et de rendu

### Formats et chargeurs

| Format | Chargeur | Utilisé pour | Particularité |
|---|---|---|---|
| `.glb` | `GLTFLoader` | Kenney, unités | Fichier autonome |
| `.gltf` + `.bin` | `GLTFLoader` | KayKit | La texture est référencée en chemin relatif : elle doit être dans le **même dossier** |
| `.obj` + `.mtl` | `OBJLoader` + `MTLLoader` | Bâtiments | Pièces regroupées sans décalage (coordonnées déjà absolues) |
| `.obj` seul | `OBJLoader` | Flèche | Matériau entièrement posé par le code |
| `.fbx` | `FBXLoader` | Baliste | Matériau PBR reconstruit à partir des PNG ; textures d'origine ignorées |

### Squelettes et animations

- **Clips dans des fichiers séparés** : `loadRiggedPrototype`
  (`render/riggedGltf.ts`) fusionne des clips venant d'autres `.glb`. Les
  pistes se lient **par nom d'os**, il faut donc des noms identiques.
- **Baliste** : les noms d'os des clips ne correspondent pas à ceux du corps.
  `retargetClipToBody` réécrit leur préfixe.
- **Clonage** : `SkeletonUtils.clone` est **obligatoire** pour toute unité
  riggée. Un `Object3D.clone()` laisserait le clone animer le squelette de
  l'original.

### Orientation

- Convention du projet : **-Z = avant**.
- **Unités riggées** : les quatre modèles reçoivent une rotation de π
  (`facingFix`). Elle a été constatée nécessaire pour le Mage, et appliquée
  par cohérence aux trois autres, issus du même pipeline d'export. Elle est
  posée sur un **groupe enfant**, jamais sur la racine : `UnitViews.sync`
  réécrit `rotation.y` de la racine à chaque frame.
- **Flèche** : rotation de π posée sur le clone, à l'intérieur d'un groupe
  parent.
- **Baliste** : aucune correction ; l'axe de tir est déduit du squelette.
- **Bâtiments** (gameplay et décoratifs, `createBuildingObstacle`,
  `render/buildings.ts`) : le modèle recentré est placé dans un groupe
  d'orientation, lui-même dans une racine posée au **centre exact de
  l'emprise**. La rotation enregistrée (`rotationY`) est appliquée à la
  racine : un bâtiment tourne autour du centre de son emprise, jamais autour
  de l'origine de son fichier.
  - Une correction **native par modèle** (`BUILDING_MODEL_ROTATION_OFFSET`)
    est appliquée au groupe d'orientation, sans changer l'angle enregistré
    ni la collision. `blue_mine` : +45°, pour qu'à 0° l'entrée de la Mine
    fasse face à la caméra par défaut (lacet 45°), dans le jeu comme dans
    l'éditeur.
- **Arbres et props** : la rotation s'applique encore au modèle recentré
  lui-même, donc autour de l'origine de son fichier (`KNOWN_ISSUES.md`,
  KI-26).

### Échelle

- **Unités** : une constante par modèle (`MAGE_MODEL_SCALE`,
  `FANTASSIN_MODEL_SCALE`, `ARCHER_MODEL_SCALE`, `SENTINEL_MODEL_SCALE`),
  appliquée à la **racine**, que `UnitViews.sync` ne modifie pas.
- **Flèche** : `ARROW_MODEL_SCALE`.
- **Baliste** : `BALLISTA_SCALE = 0,005`, car l'unité native du FBX est très
  différente.
- **Décor** :
  - `cloneScaledTo` met à l'échelle sur la largeur ou la hauteur (rochers,
    arbres, props) ;
  - `cloneScaledToFootprint` fait tenir le modèle dans une emprise en cases
    (bâtiments) ;
  - dans les deux cas, l'échelle est **uniforme**, le modèle est recentré en
    X/Z et son point le plus bas posé à `y = 0`.
- Le facteur `scale` des props dans le catalogue de l'éditeur a été mesuré
  dans les fichiers.

### Matériaux

- **Unités riggées** (les 4) :
  - matériau **cloné pour chaque instance**, car le flash d'impact et le fondu
    de mort le modifient ;
  - `metalness = 0` : les quatre `.glb` n'ont pas de `metallicFactor`, et glTF
    vaut alors 1 par défaut, ce qui rend le modèle quasi noir sans carte
    d'environnement ;
  - émissif remis à 0 (`emissive`, `emissiveMap`, `emissiveIntensity`), car le
    flash d'impact suppose un émissif nul au repos. Le Mage et l'Archer ont un
    émissif dans leur fichier ; le Fantassin et la Sentinelle n'en ont pas, la
    remise à 0 est sans effet pour eux.
- **Espace couleur** :
  - `SRGBColorSpace` pour les textures de couleur : sol, ciel, VFX, texture
    des bâtiments (que `MTLLoader` ne règle pas), couleur de la Baliste ;
  - les cartes de normales et ORM de la Baliste restent en espace linéaire.
- **Bâtiments gameplay** : `BuildingView` clone les matériaux de la Mine et de
  la Caserne, pour que leur flash ne touche pas un bâtiment décoratif du même
  modèle.

## 7. Qui utilise quoi : jeu, éditeur, bâtiments gameplay

| Catégorie | Données | Rendu | Dans l'éditeur |
|---|---|---|---|
| Décor (rocher, arbre, prop, bâtiment décoratif) | `ObstacleDef` (`config/constants.ts`) | `render/obstacleFactory.ts`, partagé par le plateau du jeu **et** l'éditeur | Posable |
| Unités | `data/units.ts` | `buildUnit` (`render/unitMesh.ts`), partagé par le combat, l'aperçu de placement et l'éditeur | Posable |
| Bâtiments gameplay (Mine 2×2, Caserne 3×3, Forge 2×2) | `data/buildings.ts` | Modèles KayKit `blue_mine` / `blue_barracks` / `blue_blacksmith` + `BuildingView` | Non posables |
| Baliste et tour | Instance unique | `render/ballista.ts` | Non posable, mais déplaçable (`EDITOR.md`, §16) |

Un bâtiment KayKit posé dans l'éditeur est un **simple obstacle**, même s'il
utilise le même modèle que la Mine ou la Caserne (voir `EDITOR.md`, §16).

## 8. Sources et droits

**Dans le dépôt** : aucun fichier de licence ni de crédits n'est archivé
(pas de `LICENSE`, `License.txt` ni `CREDITS` à côté des assets).

**Confirmé par Antoine** :
- les modèles Meshy proviennent de son compte, avec l'option d'usage commercial
  sélectionnée à la génération ;
- les autres assets ont été choisis parce qu'ils autorisaient leur
  utilisation dans le jeu.

| Assets | Provenance | Droits d'usage | Licence exacte | Preuve |
|---|---|---|---|---|
| Fantassin, Archer, Mage, Sentinelle | Compte Meshy d'Antoine | Droits commerciaux confirmés par Antoine lors de la génération | Non précisée (pas de mention CC0 confirmée) : on s'en tient à « droits commerciaux confirmés » | Générations retrouvables dans l'historique du compte Meshy |
| `models/nature/` | Kenney, Nature Kit | Autorisés | CC0 selon les commentaires du code | Aucun fichier de licence archivé dans le dépôt |
| `textures/vfx/` | Kenney, Particle Pack | Autorisés | CC0 selon les commentaires du code | Aucun fichier de licence archivé dans le dépôt |
| `models/kaykit/`, `models/buildings/` | KayKit (Kay Lousberg), Medieval Hexagon Pack | Autorisés | CC0 selon les commentaires du code | Aucun fichier de licence archivé dans le dépôt |
| `assets/units/toon/` (laboratoire) | Pack commercial Toon RTS Units — Western Kingdoms et Barbarians (Unity Asset Store), pièces listées dans `tools/toon-units/units.json` ; sources hors du dépôt (`C:\Users\antoi\ToonRTS_Test\`) | **À vérifier** : aucun fichier de licence dans le pack local | Probablement l'EULA standard de l'Asset Store (usage dans un jeu, pas de redistribution des assets eux-mêmes) | Facture ou page du pack ; sorties **non versionnées** (`.gitignore`), le dépôt étant public |
| Baliste (`models/ballista/fbx/`) | Non documentée dans le dépôt (le corps a été exporté depuis Maya, les animations avec un exporteur FBX d'Unreal) | Utilisation dans le jeu autorisée (confirmé par Antoine) | Non documentée | À archiver |
| Flèche (`arrow_bow.obj`) | Non documentée (fichier issu d'un projet Blender « Adventurers_2.0_Accessories_Export ») | Utilisation dans le jeu autorisée (confirmé par Antoine) | Non documentée | À archiver |
| Sol, ciel, icônes de parchemins | Fournis par Antoine | Utilisation dans le jeu autorisée (confirmé par Antoine) | Non documentée | À archiver |
| Ancienne baliste (`ballista_level1.*`, inutilisée) | Blockbench, fournie par Antoine | Sans objet tant qu'elle reste inutilisée | — | — |

**Buisson de baies (2026-11-22, G64)** : aucun modèle de buisson de baies dans les assets du projet (Kenney
Nature Kit : les six `plant_bush*` sont des plantes à feuilles pointues, sombres, déjà utilisées en décor ;
KayKit : rien d'équivalent). Représentation **procédurale provisoire** dans `render/props.ts` (aucun fichier
importé, aucun droit en jeu). Depuis le 2026-11-23 (G66) : trois silhouettes, six volumes de feuillage à
facettes irréguliers en dégradé (couleurs par sommet), baies en grappes, jupe sombre au sol ; buisson vide
(source épuisée) : même silhouette amaigrie, olive, sans baies, brindilles nues. Une géométrie fusionnée par
silhouette et par état, un seul `MeshStandardMaterial` (`vertexColors`, `flatShading`). À remplacer par un vrai
modèle si un asset convient (KI-92).

**Gisement d'or (2026-11-23, G66)** : le rocher reste le « Rocher E » KayKit ; son habillage est **procédural**
(`render/rocks.ts`, aucun fichier importé) : éclats de roche sombre, amas de pépites et de cristaux, filons,
pépites au pied. Deux géométries fusionnées par variante (trois variantes), deux matériaux.

**Icônes des ressources (2026-11-23, G66)** : cinq dessins vectoriels originaux (nourriture, bois, pierre, or,
population), écrits à la main pour le projet, en SVG `data:` dans `ui/style.css` (variables `--res-icon-*`).
Aucun fichier importé, aucun droit tiers.

**Vignettes du HUD (2026-11-22, G67)** : images calculées en jeu à partir des modèles déjà chargés
(`render/hudThumbnails.ts`), gardées en mémoire pour la session ; aucun fichier ajouté. Depuis le 2026-11-23, tout
le catalogue est préparé au lancement d'une partie (`prepareHudThumbnails`, `main.ts` `hudThumbnailCatalog`) :
une nouvelle apparence (bâtiment, variante, unité, source) doit y figurer pour ne pas être rendue au clic. Pictogrammes du HUD
(bouclier de la ville, sac, marteau, cadenas ; les épées de la vague sont retirées depuis le 2026-11-23) : dessins vectoriels originaux en SVG `data:`
dans `ui/hud.css`. Aucun droit tiers.

**Anneaux au sol (2026-11-23, G66)** : géométries procédurales (`render/groundRing.ts`), aucune texture.

> Avant une commercialisation publique, conserver/archiver les justificatifs
> de provenance et de droits des assets importants (historique Meshy, pages de
> licence des packs, fichiers LICENSE, etc.).

## 9. Ajouter un nouvel asset

Pratique actuelle, telle qu'elle se dégage du code :

- **Décor (rocher, arbre, prop)** :
  1. copier le fichier dans `public/models/nature/` (`.glb`) ou
     `public/models/kaykit/` (`.gltf` + `.bin`, à côté de la texture
     partagée) ;
  2. ajouter son nom à la liste correspondante de `render/assetLibrary.ts` ;
  3. ajouter une entrée au tableau d'assets correspondant de
     `editor/editorUI.ts`, rangé dans une catégorie de `DECOR_CATALOG`
     (voir `EDITOR.md` §6).
- **Modèle KayKit `.gltf` à la demande** : copier `.gltf` + `.bin` dans
  `public/models/kaykit/`, déclarer la clé dans `LAZY_KAYKIT_BUILDINGS`
  (obstacle `kind: 'building'`) ou `LAZY_KAYKIT_PROPS` (prop), puis
  l'entrée du catalogue (`editor/editorUI.ts`).
- **Bâtiment** : copier les `.obj` / `.mtl` dans `public/models/buildings/`,
  puis déclarer la famille et ses pièces dans `TEAM_BUILDING_FAMILIES` ou
  `NEUTRAL_BUILDING_FAMILIES`. L'emprise en cases se déclare dans le
  catalogue de l'éditeur.
- **Ne pas** ajouter de modèle aux pools tirés au hasard (`TREE_MODELS`,
  pools de rochers) : les objets déjà placés sans modèle imposé changeraient
  d'apparence.
- **Unité riggée** : suivre le modèle d'un fichier `*Rig.ts` existant :
  - préchargement ;
  - `SkeletonUtils.clone` ;
  - matériau cloné, `metalness = 0`, émissif à 0 ;
  - `facingFix` sur un enfant, échelle sur la racine ;
  - appel du préchargement dans `main.ts`.
- **Texture d'effet** : copier le PNG dans `public/textures/vfx/` et le charger
  par `loadVfxTexture(nom)`.
- **Droits** : noter la provenance et archiver la preuve de droits dès l'ajout
  (§8).

## 9 bis. Fenêtres des bâtiments (atlas `hexagons_medieval.png`, 2026-11-28)

- Tous les bâtiments du joueur (OBJ de `models/buildings/`, glTF KayKit chargés à la demande) n'ont qu'un
  matériau : l'atlas de nuanciers 8 × 4. Inspection (rendu des faces par case de l'atlas, passe G76) : la plupart des
  **vitres** (toutes sauf les ouvertures en arc, voir ci-dessous) utilisent la même bande étroite de la colonne 7,
  ligne 2 (v ≈ 0,60 à 0,64 dans les OBJ, lus avec `flipY` ; 1 − v dans les glTF). Mesure G79 : leurs UV vont en fait de
  0,549 à 0,708, et le masque couvre depuis toute la case (voir « Vitre entière »). Aucune autre pièce des bâtiments du
  joueur ne l'utilise ; les cadrans d'horloge
  (Hôtel de ville), les cibles (camp de tir) et l'entrée de la mine sont sur d'autres cases.
- **Correction du 2026-11-23 (G78)** : les ouvertures en arc des tours, que G76 prenait pour des meurtrières, sont les
  **mêmes fenêtres** que celles des maisons (même éventail de 10 points d'UV, 9 triangles), placées sur une autre case
  de l'atlas (3 colonnes à gauche, 1 ligne plus haut : u − 0,375, v + 0,25 ; case ardoise de la colonne 4, ligne 1).
  C'est le cas de la tour de la Baliste (`building_tower_base_blue.obj`, 10 ouvertures, allumées depuis G78), de la
  base de la Tour (`building_tower_A_blue`) et de `building_tower_B_blue`, de `building_tower_catapult_blue`, de la
  Caserne (13 ouvertures) et de 4 fenêtres du Camp d'archerie. Cette bande décalée touche aussi des cheminées (maisons,
  Hôtel de ville), la forge, l'entrée de la mine et le bas de l'Écurie et du Camp de mineur : elle ne s'applique qu'au
  modèle `tower_base`.
- **Vitre entière (2026-11-24, G79)** : chaque vitre est un éventail de 9 triangles dont le sommet central a une UV
  HORS du contour de la vitre (v 0,708 pour un contour de 0,549 à 0,613 dans la case des vitres). Une bande étroite
  n'allume donc qu'un anneau ; le masque couvre maintenant toute la case de chaque famille. Mesure sur tous les
  modèles : dans les bâtiments du jeu, la case des vitres ne porte que des vitres ; la case ardoise, allumée sur la
  seule tour de la Baliste, n'y porte que ses ouvertures (elle porte d'autres pièces ailleurs, voir ci-dessus). Les
  décors d'éditeur marqués qui ont d'autres faces dans la case des vitres (auvent du Marché, caisse du Chantier naval)
  ne reçoivent jamais l'émission.
- Usage : émission des fenêtres en mode nuit (`render/windowGlow.ts`). **Aucun fichier de modèle ni d'UV
  modifié** ; les sources restent celles du pack. Si un nouveau bâtiment utilise cette case pour autre chose que
  des vitres, il s'allumera aussi : le vérifier à l'import.

## 9 ter. Matières d'essai du sol (`textures/ground/matieres/`, 2026-11-29)

| Fichier | Matière | Taille | Cases par image |
|---|---|---|---|
| `terre-tassee.png` | terre de chemin tassée : mottes moyennes, cailloux, rares fissures | 512 | 4 |
| `herbe-mousse.png` | herbe clairsemée (touffes, trouées de terre), plaques de mousse sombre | 512 | 4 |
| `litiere.png` | litière forestière : humus, aiguilles, feuilles, brindilles, points de mousse | 512 | 4 |
| `terre-mate.png` | (G78) terre tassée mate, brun-gris légèrement chaud, grain fin, environ deux petits cailloux par case, sans plaques | 512 | 4 |

- **Provenance** : création du projet, générées par `tools/ground-textures/generate-matieres.mjs` (procédural, graine
  fixe, sans dépendance, raccordables). Aucune source extérieure, aucune licence tierce.
- **Usage** : secteur de démonstration du Sous-bois de nuit seulement (`render/groundDemo.ts`, `?matieres=demo` ;
  `?matieres=terre` pour la comparaison des deux terres, G78).
- **Examiné, non importé** (2026-11-23) : `dirt.png` de Drummyfish, « 4 hand-painted ground textures »
  (OpenGameArt, licence CC0, attribution non requise ; 512 × 512, SHA-256 `356c83de…`). Argile craquelée en plaques
  d'environ 0,8 case, sans cailloux : à l'échelle du jeu, elle se lit comme un dallage. Rien n'est copié dans le dépôt.
- **Ce qui manque pour aller plus loin** : aucune texture peinte à la main de ce style dans le dépôt (les variantes de
  `textures/ground/variants/` sont aussi procédurales et plus simples) ; des textures dessinées par un artiste, ou un
  pack libre au style low-poly cohérent, donneraient des formes plus riches (touffes, feuilles) que la génération.

## 9 quater. Gamme de sols, prototypes (`textures/ground/gamme/`, 2026-11-24, G80)

- 18 PNG de 512 pixels (4 cases par image), environ 8,5 Mo en tout : `h1-vert-frais.png` à `h6-vert-pale.png`,
  `t1-herbe-terre-brune.png` à `t6-terre-chaude.png`, `s1-herbe-sable-beige.png` à `s6-sable-dore.png`.
- **Provenance** : création du projet, `tools/ground-textures/generate-matieres.mjs` (procédural, graine fixe par
  prototype, raccordables). Aucune source extérieure, aucune licence tierce.
- **Usage** : essai `?matieres=gamme` (`render/groundDemo.ts`) et, depuis le 2026-11-24 (G82, les 18 validés par
  Antoine), **matières peignables de l'éditeur** (`config/groundSurfaces.ts`, identifiants `sol-…`) ; couleur
  finale dans la texture (teinte neutre), calibrée pour le Sous-bois de nuit et de jour.
- **Poids** : copiés dans chaque build (`public/`), environ 8,5 Mo ; tous gardés (validés).
- **Motif G79** (G82, `textures/ground/matieres/`) : `g79-verdoyante.png`, `g79-naturelle.png`, `g79-seche.png`, même
  dessin que `herbe-mousse.png` (même générateur, même graine), zones de terre changées en herbe ; essai seulement
  en G82. `herbe-mousse.png` est aussi la texture de la matière « G79 Herbe d'essai » de l'éditeur (teinte 1,55 ; 1,6 ;
  1,42) et, depuis G83, du **sol officiel de la Survie** autour du camp. Depuis G83 (2026-11-24, validés par Antoine) :
  matières de l'éditeur M1 à M3 (`sol-m1-prairie-verdoyante`, `sol-m2-prairie-naturelle`, `sol-m3-prairie-seche`,
  même teinte que G79) et sols des biomes (`data/biomes.ts`). Les 7 fichiers de `textures/ground/matieres/` et les
  18 de `textures/ground/gamme/` sont tous utilisés par le code (vérifié à la clôture de G83) et versionnés.

## 9 quinquies. Eau et biomes (2026-11-24, G83)

- **Aucun nouveau fichier** : la texture des ondulations de l'eau est calculée au chargement (bruit périodique, 128 ×
  128, `render/waterField.ts`) ; le fond visible en eau peu profonde réutilise `variants/sable.png` ; la surface garde
  `variants/eau.png` en détail atténué.
- **Décors réutilisés** : palmiers, pins, feuillus, cactus, champignons, rondins, souches et fleurs du Kenney Nature Kit
  (`assetLibrary.ts`, déjà importés) ; roseaux `kaykit_waterplant_A/B/C` et nénuphars `kaykit_waterlily_A/B` (KayKit,
  déjà importés) ; petits rochers Kenney `rock_small*` et `rock_smallFlat*` (déjà chargés pour les gisements) désormais
  aussi posables comme décors traversables (`propsByName`, pierres des gués et décors des biomes).

## 9 sexies. Sols du chantier G84 (`textures/ground/essai/`, 2026-11-27)

- 6 PNG de 512 pixels (4 cases par image), environ 2 Mo en tout : `essai-litiere-aiguilles.png`,
  `essai-terre-pietinee.png`, `essai-berge.png`, `essai-plaine-minerale.png`, `essai-galets.png`,
  `essai-galets-gravier.png`.
- **Provenance** : création du projet, `tools/ground-textures/generate-essai.mjs` (procédural, graine fixe par
  texture, raccordables ; deux exécutions donnent les mêmes fichiers). Aucune source extérieure, aucune licence
  tierce.
- **Usage** : sols en situation du rendu intégré le 2026-11-27 (`render/essaiSols.ts` : litière sous les sapins,
  berge humide, plaine minérale, galets des gués et des hauts-fonds, grain de l'usure aux portes), chargés dans toute
  partie depuis l'intégration (ils ne l'étaient qu'avec `?essai` pendant la recherche). Identifiants séparés des
  22 matières : rien n'entre dans la palette de l'éditeur.
- **Aucun autre fichier nouveau** pour le chantier G84 : cascade, pierres des chemins, pieux inclinés, flammes et
  braises sont dessinés par le code (maillages et shaders) ; la terre des chemins réutilise `matieres/terre-mate.png`
  (lue à un niveau de détail fixe : sa teinte sans ses galets plats).

## 10. Pièges connus

| Symptôme | Cause | Parade appliquée |
|---|---|---|
| Unité riggée quasi noire | `metallicFactor` absent : glTF le considère à 1 | `metalness = 0` sur le matériau cloné |
| Tous les exemplaires flashent ou s'estompent ensemble | Matériau partagé entre instances | Cloner le matériau par instance |
| Le clone n'anime pas son propre squelette | `Object3D.clone()` sur un `SkinnedMesh` | `SkeletonUtils.clone` |
| L'unité tourne le dos ou la correction d'orientation disparaît | Rotation posée sur la racine, réécrite à chaque frame | `facingFix` sur un groupe enfant |
| La lueur d'origine disparaît au premier coup reçu | Le flash suppose un émissif nul au repos | Émissif mis à 0 au chargement |
| Un clip venant d'un autre fichier ne bouge rien | Noms d'os différents | Noms identiques, ou réécriture des pistes (Baliste) |
| Texture KayKit introuvable | `.gltf` et texture dans des dossiers différents | Texture copiée à côté des `.gltf` |
| Décors KayKit noirs (tonneaux, caisses, rochers, arbres A/B) ; three.js : « Texture marked for update but no image data found » | `THREE.Cache` actif et plusieurs `.gltf` chargeant la même texture en même temps : seul le premier reçoit l'image | Premier modèle KayKit chargé seul, les suivants après (`loadKaykitModel`) |
| Couleurs délavées ou trop sombres | Espace couleur incorrect | `SRGBColorSpace` sur les textures de couleur uniquement |
| Texture vide après un clone | Texture clonée avant la fin de son chargement | Jamais de clone : une instance partagée par fichier (sol, VFX) |
| Sol noir un instant à chaque reconstruction du plateau | Texture du sol rechargée à chaque construction | Instance partagée chargée une seule fois (`render/textures.ts`) |
| Rocher en « totem », décor qui change au hasard | Mauvais modèles dans un pool aléatoire | Pools restreints, modèles mesurés |
| Modèle déformé | Échelle non uniforme | Toujours `setScalar` |
| Clip d'animation qui « téléporte » en boucle | Déplacement intégré au clip (root motion) | Préférer un clip de marche sur place |
