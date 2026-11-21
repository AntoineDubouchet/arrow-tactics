# Problèmes connus

Ce fichier recense les bugs, limitations techniques, incohérences entre
documentation et code, et fragilités connues d'Arrow Tactics, d'après le code
de la branche `reprise-2026`.

Il ne contient ni fonctionnalités futures (voir la roadmap) ni questions de
game design.

**Statuts**

- **Confirmé** : comportement incorrect démontré par le code ou par une
  mesure. Quand une entrée n'a été établie que par lecture du code, sans
  reproduction en jeu, c'est indiqué.
- **À vérifier** : suspicion sérieuse, pas encore reproduite. Ne pas traiter
  comme un bug établi.
- **Dette** : fonctionne aujourd'hui, mais fragile ou source probable de
  dérive.

Les pistes de correction sont indicatives : rien n'est implémenté ici.

## Tableau récapitulatif

| ID | Titre | Statut |
|---|---|---|
| KI-02 | Placement en jeu sans test direct des cellules | Dette (atténuée) |
| KI-03 | Bâtiment potentiellement inatteignable | À vérifier |
| KI-04 | Contrat implicite « ordre de spawn = ordre de l'armée » | Dette |
| KI-09 | Descriptions de talents aux valeurs codées en dur | Dette (réduite à 2 talents) |
| KI-11 | Nom trompeur `MAGE_UNLOCK_WAVE` | Dette |
| KI-12 | Sens implicite du « record de vague » | Dette |
| KI-15 | Aucune suite de tests automatisée | Corrigé en partie (2026-11-04 : `tests/`, `npm test`) |
| KI-16 | Assets inutilisés copiés dans le build | Confirmé (mesuré) |
| KI-20 | Validation partielle des positions dans l'éditeur | Dette |
| KI-21 | Justificatifs de provenance et de droits des assets non archivés | Dette |
| KI-22 | Assets suivis directement par Git, sans Git LFS | Dette |
| KI-23 | Raycast sur un modèle animé avant son premier rendu | Dette |
| KI-24 | Espace réactive le bouton qui a gardé le focus | Confirmé (éditeur) / Corrigé en jeu pour Espace |
| KI-26 | Arbres et props pivotent autour de l'origine de leur modèle | Dette (lecture du code) |
| KI-27 | L'agrandissement de run ne déplace ni le relief ni les surfaces | Sans objet (agrandissement retiré le 2026-11-04, G40) |
| KI-28 | Faces de raccord sombres aux coins d'un bord qui change de niveau | Confirmé (rendu par défaut ; absent de `?relief=`) |
| KI-29 | Lave peignable mais franchissable (eau corrigée le 2026-11-01) | Limite assumée (lave : rendu seulement) |
| KI-30 | Cadence d'attaque allongée d'un pas par l'arrondi flottant | Confirmé (mesuré) |
| KI-31 | Ennemis officiels toujours rouges alors que le camp adverse est Neutre (brun) | Limite assumée (GLB pré-teintés) |
| KI-32 | Héros sans son GLB local : modèle de Sentinelle, sans outils ni gestes de travail | Limite assumée (assets hors Git) |
| KI-33 | Chantier semi-transparent sans écriture de profondeur | À vérifier (rendu) |
| KI-34 | Grande carte : un maillage par décor, des milliers d'appels de dessin | Atténué (décors instanciés, mesuré ; grand monde mesuré le 2026-11-18) |
| KI-35 | Brouillard v1 : silhouettes d'arbres au bord, tir automatique hors vision | Corrigé (2026-11-01) |
| KI-36 | FBX modulaire de cavalerie illisible par l'import Blender | Confirmé (contourné) |
| KI-37 | Toon RTS : une seule zone de couleur d'équipe | Limite assumée (masque à un canal) |
| KI-38 | Objet tenu en miroir dans la main gauche : gestes de bouclier des clips | Limite assumée (observé dans l'Atelier) |
| KI-39 | Rampe d'une case : infranchissable pour un corps de rayon > 0,5 (Héros, Cavalier) | Corrigé (2026-11-02) |
| KI-40 | Carte générée : ~2 000 cases vides en obstacles 1 × 1, coût par pas de simulation | Corrigé (2026-11-02, mesuré) |
| KI-41 | Gros rochers (décors non bloquants) : un bâtiment s'y pose | Remplacé (2026-11-03 : gisements bloquants, G25) |
| KI-42 | Héros : aucun clip d'incantation dans son GLB (Soin en garde de combat) | Limite assumée (assets) |
| KI-43 | Ombres portées limitées à une boîte fixe : d'abord au centre de la carte, puis carré visible autour du point visé dès que la vue montre plus de terrain | Corrigé (2026-11-18 : ombres qui suivent la vue ; 2026-11-20 : boîte ajustée à la vue, mesuré) ; **rendu à juger par Antoine** (netteté à hauteur de jeu, fondu en vue très éloignée) |
| KI-44 | Équipement : casque, épaulières, torse, bras, jambes et objets de main secondaire sans visuel en jeu (modèle du Héros fusionné ; banque de 18 items depuis le 2026-11-05, G46) | Limite assumée |
| KI-46 | Camps neutres : état non sauvegardé si le monde était reconstruit en cours de run | Hypothèse (pas de cas aujourd'hui) |
| KI-47 | Or au sol non ramassé : les tas restent toute la run (aucune disparition) | Voulu (Antoine) ; fusion des tas proches à envisager |
| KI-51 | Baril : pas encore posable dans l'éditeur de maps (`MapDef.destructibles` prêt) | À faire |
| KI-52 | Éditeur : `survivalRules` et niveaux des unités de scénario non modifiables (camps : posables, déplaçables, niveau modifiable depuis le 2026-11-04) | À faire (en partie fait) |
| KI-53 | Sol du plateau en morceaux : ~35 morceaux (169 meshes) ; repeinte de 25 à 47 ms à la pose d'un bâtiment | Limite assumée (à surveiller) |
| KI-55 | Palissade : les vagues frappent le premier mur ou la première porte rencontrés (une porte ouverte les bloque aussi), sans choisir leur cible ; un mur ennemi de carte les bloquerait sans être attaqué | Limite assumée |
| KI-56 | Palissade : éditeur sans retrait d'une porte ni édition partielle d'une ligne (supprimer la ligne entière) ; aucun mur en préparation (legacy) | À faire (si besoin) |
| KI-57 | Palissade : sur un terrain irrégulier, les traverses vont droit d'un bout à l'autre du segment (pieux au sol) ; ombre de contact au pied depuis le 2026-11-07 (`render/contactMap.ts`) | Limite assumée (visuel provisoire) |
| KI-58 | Cartes dessinées : leurs `rock` deviennent des gisements bloquants ; carte générée : placement des gisements changé (mêmes graines, autres cartes) | Limite assumée (2026-11-03) |
| KI-59 | Écurie : modèle KayKit 2 × 3 ajusté à l'emprise 3 × 3, un peu petit et plat ; gisement d'or : pépites procédurales | Limite assumée (visuels provisoires) |
| KI-60 | Maison B : variante seulement pour les Maisons posées en jeu ; une Maison de scénario de l'éditeur reste A | Limite assumée |
| KI-62 | Tourbillon : rotation du modèle entier (5 tours/s), sans clip dédié (arme et jambes figées dans le clip courant) ; VFX procédural provisoire (arcs, cercle de zone) | Limite assumée (prototype) |
| KI-64 | Villageois : coupe et minage sur les clips Worker du Héros depuis le 2026-11-05 (G43) ; ramassage et dépôt toujours sur la pose de repos, sans geste accroupi dédié | Limite assumée (assets), réduite |
| KI-74 | Montée de niveau : particules et étincelles sous le pixel, caméra orthographique | Confirmé (lecture du code) |
| KI-73 | Placement libre : grille prudente, un passage suffisant mais mal calé peut être fermé pour A* ; plusieurs calculs passent par la boîte englobante d'un bâtiment tourné | Limite assumée |
| KI-72 | `camp-boucle.cjs` : 3 vérifications en échec, déjà présentes avant G47 (coffre non exploré à 8 cases, annonce de nettoyage écrasée) | Confirmé (test) ; depuis la vision du Paladin à 11,7 (2026-11-20, G58), plus que l'annonce de nettoyage en échec |
| KI-66 | Pathfinding : la grille A* ignore le rayon des corps ; un passage d'une case (posé à la main dans l'éditeur : gisement, arbre, baril contre un obstacle ou une falaise) paraît praticable et le Héros y oscille ; le générateur n'en produit plus (G39) | Limite assumée |
| KI-77 | Barres HTML de combat (vie, mana, files) visibles devant ou à travers un bâtiment qui masque leur porteur | Confirmé (préexistant) ; parking |
| KI-78 | Grand monde (format standard ×20 depuis le 2026-11-19) : préparation ~18 s (cache chaud), faite au lancement depuis le 2026-11-19 (menu en ~3 s) ; tas JS ~225 Mo ; chaque run régénère la carte et reconstruit tout le plateau | Confirmé (mesuré) ; atténué le 2026-11-19 (écran de chargement, préparation à la demande ; durée de préparation inchangée) |
| KI-79 | Éditeur : la carte éditable « Générer » reste à la taille de référence ; un grand monde ne s'ouvre qu'en aperçu (lecture seule) | En partie traité (2026-11-18 : aperçu à toute taille, `generator.area` conservé) |
| KI-81 | Groupe de 20 unités sur le monde ×20 : pics de pas de simulation quand le groupe reçoit un ordre, coût de chaque pas pendant une longue marche, images figées au premier camp découvert ; attente de 8 s aux portes non reproduite | Atténué le 2026-11-19 (mesuré : calcul réduit, comportement identique) ; **passage dans les bois validé par Antoine** dans le scénario essayé (2026-11-19) ; suites : KI-82 |
| KI-82 | Ordres de déplacement successifs : petits arrêts quand un obstacle sépare l'unité de sa destination ; groupe qui se disperse (unités rapides devant) | Arrêts : cause établie et corrigée le 2026-11-19 (mesuré). Dispersion : cohésion souple ajoutée le 2026-11-19 (G57, PROVISOIRE). **Ressenti des deux à valider par Antoine** |
| KI-85 | Ennemis des vagues créés sous les yeux du joueur (anneau d'apparition à 22 cases, dans la zone vue et explorée du camp) | Corrigé (2026-11-20 : cases jamais explorées seulement, mesuré) ; **carte entièrement explorée : vague en attente, cas non résolu, Ouverte (G59)** |
| KI-86 | Minimap, première version : limites (monde entier petit en début de partie, arbres abattus toujours dessinés, pas de repère pour le butin ni les camps) | Ouverte (2026-11-20), à juger par Antoine |
| KI-87 | Mages et Archers immobiles sans attaquer près d'un obstacle : cible sous la portée minimale de la Boule de feu, tir coupé par un bâtiment, cible hors de portée derrière une porte verrouillée ; Féticheur ennemi inactif devant une palissade | Corrigé (2026-11-20, simulation ; mesuré et testé en jeu) ; **validé par Antoine après essai en jeu (2026-11-21)** ; **limites Ouvertes (G60)** : unités de mêlée inchangées, sorties par une porte automatique (Garde) |
| KI-84 | Brouillard hors vision : grandes trouées presque transparentes à côté de nappes denses (cimes et plateaux au-dessus des nappes, trous du bruit) | Corrigé (2026-11-20, rendu seul, mesuré) ; **rendu validé visuellement par Antoine** (2026-11-20) |
| KI-83 | Marqueur d'un ordre de déplacement invisible dans le brouillard (assombri dans le gris, noyé dans le noir) | Corrigé (2026-11-20, rendu seul ; vérifié à l'écran par un test) ; ressenti à juger par Antoine |
| KI-80 | `placement-jeu.cjs` : attente antérieure à G53 (Auberge sans production), en échec au commit 93e05bf ; `editeur-procedural.cjs` recalé le 2026-11-18 | Confirmé (test) ; en partie corrigé |

Les identifiants ne sont pas réutilisés : une entrée traitée est retirée
(c'est le cas de KI-05, KI-06, KI-07, KI-08, KI-13, KI-14, KI-17, KI-18, KI-19,
KI-25 et KI-45, butin couché depuis le 2026-11-02 ; KI-48, comportement
voulu par Antoine : une unité militaire sélectionnée reçoit les ordres ;
KI-54, arbre épuisé : abattu, souche, cases libérées depuis le 2026-11-02 ;
KI-49 et KI-50, sans objet depuis la suppression du Wall V1 le 2026-11-02 :
la Palissade V2 est au menu Construire du temps réel, à tout angle ;
KI-61, Villageois avec son propre modèle, ses outils et son sac depuis le
2026-11-03, G32 ; KI-63, piles de ressources retirées de l'inventaire RPG le
2026-11-03, G33 ; KI-65, passages d'une case des cartes générées supprimés le
2026-11-04, G39 : `camp.mts` et `camp-boucle.cjs` repassent ; KI-10,
`buyUnitFive` supprimé avec la Boutique le 2026-11-04, G40 ; KI-67, KI-68
et KI-69, résolus le 2026-11-05 par G41 : déblocage par victoire retiré,
démarrage direct sans pas d'ouverture, Camp d'archerie Niv. 2 = Archers
+2 PV, +1 dégâts ; KI-70 et KI-71, tranchés le 2026-11-05 : amélioration
placeholder de l'Église retirée, plafond Niv. 5 de la Baliste).

Retirées lors de la refonte de l'éditeur, résolues côté code :

- **KI-06** (R / « Tourner 90° » hors historique et départ à 0°) : R et
  « +90° (R) » partent de l'orientation réellement affichée et créent une
  entrée d'historique ; annuler la première rotation rend son orientation
  d'origine à un décor jamais tourné (`EDITOR.md` §9 et §11).
- **KI-19** (raccourcis actifs pendant la saisie) : une garde centrale en
  tête de l'écouteur `keydown` de `main.ts` (`isTypingInField`) ignore tous
  les raccourcis du jeu et de l'éditeur quand le focus est dans un champ ;
  seul Échap fait sortir du champ, puis garde son rôle habituel.

Retirée avec les bâtiments de scénario de l'éditeur, résolue côté code :

- **KI-07** (« Tester le scénario » sans Mine ni Caserne) : la carte peut
  désormais contenir des bâtiments gameplay de scénario (`MapDef.buildings`,
  groupe « Bâtiments » de l'éditeur) — Mine, Caserne, Forge, Maison, Tour,
  Église. `setupTestBattle` les instancie comme de vrais bâtiments au
  niveau 1 (PV, collision, sélection et fiche, fonction : la Tour tire, la
  Caserne produit…), en plus des unités de la carte et de la Baliste
  (`EDITOR.md` §15-§16). La Mine n'y produit pas d'or, le test n'ayant pas
  de run.

Retirée avec l'arène du Mode survie, résolue côté code :

- **KI-05** (l'annulation d'un déplacement au gizmo réorientait un décor) :
  l'annulation et le rétablissement restaurent maintenant exactement la
  rotation précédente, y compris son absence pour un décor jamais tourné, et
  le décor retrouve son aspect d'origine (aspect fixé par la position,
  `DESIGN_DECISIONS.md` E6). Aucun `rotationY = 0` n'est plus écrit.

Retirées avec MapV2 et l'étape C symétrique, résolues côté code :

- **KI-25** (bordure neutre asymétrique après l'étape C) : l'étape C recule
  désormais chaque camp d'une case vers son bord (`centerExpansionZOffset`,
  `run/mapExpansion.ts` ; `DESIGN_DECISIONS.md` E4). Vérifié par script sur
  l'arène jusqu'à la vague 12 : bordure neutre d'une case des quatre côtés
  de chaque zone, deux zones de même taille, territoire seulement sur des
  cases existantes, Baliste et bâtiments dans la zone joueur.
- **KI-13** (commentaires de code périmés) : les commentaires listés (talent
  « Le temps, c'est de l'argent », Cavalier léger, plafond de la Caserne,
  `PLAYER_ARROW_SPEED = 9`, `License.txt`, en-têtes de `render/board.ts` et
  `config/territory.ts`, `ASSET_GROUPS`) ont été corrigés ou ont disparu
  avec le code qu'ils décrivaient, ainsi que ceux qui décrivaient encore le
  placement manuel de la tour, `DEFAULT_MAP` comme carte de l'éditeur ou
  l'arène 20 × 36.

---

## A. Simulation et gameplay

### KI-01 — Cache des bornes d'obstacles et emprises de bâtiments modifiées en place

- **Statut** : **Résolu** (confirmé puis corrigé avec les murailles du Wall
  V1 : une muraille détruite continuait de repousser les unités ; même
  mécanisme pour les pièces de la Palissade V2). `spawnBuilding` et
  `releaseDeadBuildingFootprints` remplacent désormais le tableau
  `World.obstacles`. Entrée conservée pour l'historique ci-dessous ; à
  retirer au prochain tri.
- **Statut d'origine** : À vérifier. Hypothèse tirée de la lecture du code,
  non reproduite.
- **Risque** : après la destruction d'un bâtiment en cours de bataille :
  - son emprise pourrait continuer à bloquer physiquement les unités ;
  - la ligne de tir pourrait lire des bornes décalées pour d'autres
    obstacles ;
  - le pathfinding, lui, considérerait déjà la case comme libre.
- **Code concerné** :
  - `sim/geometry.ts` : `getObstacleBoundsList` / `getShrunkObstacleBoundsList`
    mettent les bornes en cache par **référence de tableau** (`WeakMap`) ;
  - `sim/world.ts` : `spawnBuilding` (`push`) et
    `releaseDeadBuildingFootprints` (`splice`) modifient ce même tableau
    `World.obstacles` en place ;
  - `sim/systems/movement.ts`, `resolveObstacleCollisions`, parcourt la liste
    en cache ; `findBlockingObstacle` associe `obstacles[i]` à
    `boundsList[i]` ;
  - `sim/pathfinding.ts`, `buildPathGrid`, recalcule à chaque appel, sans
    cache.
- **Impact actuel** : ne concernerait que les batailles où un bâtiment est
  détruit, et seulement jusqu'à la bataille suivante (`setMap` recrée le
  tableau).
- **Vérification** : script Node jetable utilisant un vrai `World` :
  1. spawner un bâtiment avec emprise, puis faire un `step` ;
  2. tuer le bâtiment, puis faire un `step` ;
  3. placer une unité dans l'ancienne emprise, puis faire un `step` ;
  4. observer si l'unité est repoussée, et tester `findBlockingObstacle` à
     travers l'ancienne emprise.
- **Piste** : invalider le cache quand la liste change (nouveau tableau au
  lieu d'une mutation en place, ou clé de version).

### KI-02 — Placement en jeu sans test direct des cellules

- **Statut** : Dette, atténuée par le territoire.
- **Risque** : `isValidPlacementTile` (`main.ts`) vérifie le placement des
  unités et des bâtiments. Il teste les obstacles et le
  **territoire** (la case doit appartenir au joueur), jamais `MapDef.cells`
  directement.
- **Atténuation** : un trou n'a normalement pas de territoire, donc il est
  refusé :
  - le repli historique (`deriveLegacyTerritory`) ne couvre que les cases
    existantes ;
  - dans l'éditeur, supprimer une case retire aussi son entrée de territoire
    explicite.
- **Reste possible** : un `territory` explicite écrit à la main (ou issu d'un
  autre outil) peut couvrir une case absente ; le chargement ne le vérifie
  pas. On pourrait alors poser un élément au-dessus d'un vide.
- **Impact actuel** : aucun constaté. L'arène du Mode survie (MapV2, 21 × 36)
  a 64 trous et un territoire dessiné, mais aucune case de territoire ne
  tombe sur un trou, au départ comme après chaque étape A/B/C (vérifié par
  script jusqu'à la vague 12 ; l'agrandissement transforme cases et
  territoire ensemble). La simulation bloque déjà les trous
  (`computeVoidObstacles`, `sim/world.ts`).
- **Vérification** : par script, comparer le territoire et les cases de la
  carte courante après chaque étape d'agrandissement.
- **Piste** : faire tenir compte des cellules à `isValidPlacementTile`
  (`buildCellIndex`, `config/mapDef.ts`), ou filtrer le territoire sur les
  cellules au chargement.

### KI-03 — Bâtiment potentiellement inatteignable

- **Statut** : À vérifier.
- **Risque** : un bâtiment entouré d'autres bâtiments ou d'obstacles pourrait
  n'avoir aucune case d'approche. Des ennemis verrouillés sur lui pourraient
  alors stagner.
- **Code concerné** :
  - `sim/systems/targeting.ts` : une cible verrouillée est gardée tant
    qu'elle reste valide ;
  - `sim/pathfinding.ts` : `findPath` se rabat sur la « case libre la plus
    proche ».
- **Impact actuel** : inconnu.
- **Vérification** : en jeu, entourer une Mine de bâtiments, puis observer si
  des ennemis restent bloqués sans jamais l'atteindre ni changer de cible.
- **Piste** : à définir seulement si le blocage est reproduit.

### KI-04 — Contrat implicite « ordre de spawn = ordre de l'armée »

- **Statut** : Dette.
- **Risque** : `applyBattleOutcome` (`run/runState.ts`) associe chaque entité
  du joueur à son `OwnedUnit` par **index**. Un changement de l'ordre de spawn
  dans `onValidatePlacement` (`main.ts`) décalerait silencieusement les PV des
  survivants.
- **Impact actuel** : aucun. L'ordre est respecté, et les bâtiments sont
  exclus de la correspondance de l'armée.
- **Même contrat pour les bâtiments** : `applyBattleOutcome` reporte leurs
  PV, et `main.ts` (`ownedBuildingIndexByEntityId`) relie chaque Mine ou
  Caserne de la bataille à son niveau propre, tous deux par l'ordre de spawn
  de `currentRun.buildings`.
- **Vérification** : relire `onValidatePlacement` et `applyBattleOutcome` à
  chaque modification de l'un des deux.
- **Piste** : un identifiant explicite reliant `OwnedUnit` et entité.

### KI-27 — L'agrandissement de run ne déplace ni le relief ni les surfaces

- **Statut** : **Sans objet depuis le 2026-11-04** : l'agrandissement a été
  retiré du code (`run/mapExpansion.ts` supprimé, `DESIGN_DECISIONS.md`
  G40). L'entrée reste pour mémoire, au cas où un agrandissement serait
  réintroduit depuis l'historique Git. Avant : Confirmé, mesuré sur
  l'arène candidate (`config/maps/islandArena.ts`) avec les fonctions du
  jeu (`applyMapExpansionStep`). Sans effet sur l'arène officielle, plate
  et sans surface peinte.
- **Cause** : `expandedMap` transforme `cells`, `territory`, décors et
  unités, mais recopie `elevationCells`, `reliefLogic` et `surfaceCells`
  sans les déplacer (`EDITOR.md`, « Surfaces et agrandissement de run »).
  Le relief et les chemins restent sur leurs anciennes coordonnées pendant
  que des rangées et des colonnes de cases sont décalées ou dupliquées.
- **Mesure** (arène candidate, départ : 14 arêtes de falaise, une seule zone
  accessible) :
  - étape A (vague 1) : rien ne bouge, aucun dégât ;
  - étape B (vague 2) : 55 arêtes de falaise, 13 zones dont 12 poches
    isolées, 4 cases de chemin hors carte, 2 décors au-dessus du vide ;
  - étape C (vague 3) : 63 arêtes de falaise, 6 poches isolées.
- **Impact** : falaises inattendues, poches de terrain inaccessibles,
  chemins décalés par rapport aux pentes, silhouette de plus en plus
  rectangulaire. Bloque l'adoption d'une arène avec relief ou surfaces
  peintes en Mode survie.
- **Piste** : faire suivre au relief et aux surfaces les déplacements de
  cases, ou repenser l'agrandissement pour une arène ronde (décision de
  design, à trancher avec la passe des zones de spawn).

### KI-30 — Cadence d'attaque allongée d'un pas par l'arrondi flottant

- **Statut** : Confirmé, mesuré le 2026-11-01 (duel contre une cible
  passive, pas de 1/30 s).
- **Cause** : `combatSystem` (`sim/systems/combat.ts`) retire `dt` de
  `attackTimer` à chaque pas et n'attaque que lorsque `attackTimer > 0` est
  faux. Selon le cooldown, la soustraction répétée laisse un reste positif
  infime et l'attaque part un pas plus tard.
- **Mesure** : Fantassin 1 s → 31 pas (1,033 s) ; Vengeur 0,6 s → 19 pas
  (0,633 s) ; Sentinelle 1,5 s → 45 pas, Archer 2 s → 60 pas et Piquier
  1,2 s → 36 pas tombent juste.
- **Impact** : cadences réelles légèrement plus lentes que les valeurs
  affichées, de façon déterministe. Les gestes du Vengeur (0,58 s) tiennent
  dans sa période réelle.
- **Piste** : comparer à une tolérance (`attackTimer > 1e-9`). Cela changerait
  le rythme de combat existant (Fantassin), donc à décider avec Antoine.

## B. Éditeur de maps

### KI-20 — Validation partielle des positions dans l'éditeur

- **Statut** : Dette. Confirmé par lecture du code.
- **Emprises de plusieurs cases réduites à leur case centrale** :
  - `canPlaceUnitAt` (`editor/editorState.ts`) compare uniquement la case
    qui contient le **centre** d'un obstacle bloquant
    (`floor(obstacleCenter(o))`) à la case testée ;
  - `canRemoveCell` refuse désormais la case sous le centre de **tout**
    décor (props traversables compris), mais seulement cette case ;
  - la pose et le déplacement d'un décor (`canPlaceObstacleAt`) n'exigent
    qu'une case existante sous son **centre** ;
  - conséquence : on peut retirer une case de terrain sous le bord d'un
    rocher ou d'un bâtiment de plusieurs cases, y poser ou y déplacer une
    unité, ou poser un gros décor qui déborde sur un trou ou hors du
    plateau.
- **Résolu** : l'ancienne asymétrie entre pose et déplacement d'unités a
  disparu. Les déplacements utilisent désormais `canPlaceUnitAt` (voir
  `EDITOR.md` §8), et deux unités ne peuvent plus finir sur la même case.
- **Impact actuel** : une carte peut contenir des unités posées sur le bord
  d'un gros obstacle, sans avertissement.
- **Vérification** : poser ou déplacer une unité sur une case de bord d'un
  rocher 2×2 ; retirer une case au bord d'un bâtiment 2×2.
- **Piste** : tester toute l'emprise d'un obstacle (`obstacleBounds`). Pour
  les décors, l'arène actuelle compte des rochers de bordure qui débordent
  volontairement du plateau : une règle d'emprise complète devrait en tenir
  compte.
- **Hors de cette entrée** : la Baliste teste toute son emprise
  (`obstacleBounds`), et le jeu réel aussi (`isValidPlacementTile`) ; la
  divergence ne concerne que les règles de l'éditeur citées plus haut.
- Voir aussi `EDITOR.md` §8 et §18.

### KI-24 — Espace réactive le bouton qui a gardé le focus

- **Mise à jour** (2026-11-01) : en jeu, Espace est devenu une touche de jeu
  (Héros ↔ Baliste). Constaté en test : après « Lancer quand même »,
  Espace réactivait ce bouton. Corrigé pour Espace en jeu (le bouton perd
  le focus avant la bascule) ; l'éditeur n'a pas changé.

- **Statut** : Confirmé dans l'éditeur (reproduit dans le navigateur) ; à
  vérifier sur les boutons du jeu.
- **Mécanisme** : un bouton HTML cliqué à la souris garde le focus. Espace
  réinitialise la caméra (écouteur `keydown` de `main.ts`), mais le
  navigateur active aussi le bouton qui a le focus, comme un second clic.
- **Cas connus** :
  - éditeur, reproduit : cliquer une catégorie du catalogue puis appuyer sur
    Espace la referme aussitôt. Les autres boutons de la colonne de gauche
    (outils, valeurs du territoire) sont dans la même situation ;
  - pas concernés : les chevrons de repli des panneaux (ils rendent le focus
    après un clic souris) et les boutons du panneau de propriétés quand leur
    action reconstruit le panneau (par exemple « +90° (R) ») ;
  - jeu : boutique, Forge ou autres boutons cliqués juste avant Espace,
    effet non vérifié.
- **Impact actuel** : action répétée involontaire ; gêne surtout dans
  l'éditeur, où Espace sert souvent.
- **Vérification** : dans l'éditeur, ouvrir la catégorie « Fleurs » à la
  souris, puis appuyer sur Espace.
- **Piste** : rendre le focus après un clic souris sur ces boutons, ou
  empêcher l'action par défaut d'Espace quand elle sert à la caméra.

### KI-29 — Lave peignable mais franchissable (eau corrigée)

- **Statut** : limite assumée pour la lave ; **l'eau est infranchissable
  depuis le 2026-11-01** (`DESIGN_DECISIONS.md` E9, tests ciblés de la
  passe : contournement, destination refusée, pose refusée, tirs libres).
- **Constat** : la lave est animée mais ne bloque rien : une unité la
  traverse, et on peut y poser une unité, un bâtiment, un mur ou la
  Baliste.
- **Impact** : une coulée se lit comme un obstacle qui n'en est pas un.
  L'eau comme la lave suivent le dessus de la case : sur une pente, elles
  sont en pente.
- **Suite** : `ROADMAP.md` §7 (lave) ; décision d'Antoine (bloque ou
  blesse).

### KI-31 — Ennemis officiels rouges, camp adverse Neutre brun

- **Statut** : limite assumée (2026-11-01, `DESIGN_DECISIONS.md` G2).
- **Constat** : le côté adverse a la palette Neutre (anneaux, barres de vie,
  territoire, unités Toon et neutres en brun / gris), mais les modèles
  officiels humains (Fantassin, Archer, Mage, Sentinelle) sont des GLB
  pré-teintés bleu / rouge : un ennemi officiel reste rouge.
- **Suite** : teinte par palette pour ces modèles, ou vagues composées
  d'unités neutres (décision d'Antoine).

### KI-32 — Héros sans son GLB local

- **Statut** : limite assumée (2026-11-01, `DESIGN_DECISIONS.md` G4).
- **Constat** : `human_hero.glb` dérive d'un pack commercial et reste hors
  Git. Sur un clone neuf, le Héros prend le modèle de la Sentinelle, sans
  hache, pioche, marteau visible ni gestes de travail. La simulation est
  identique.
- **Suite** : reconstruire le GLB (`tools/toon-units/`), ou un modèle
  définitif du Héros.

### KI-34 — Grande carte : un maillage par décor, des milliers d'appels de dessin

- **Statut** : confirmé (mesuré le 2026-11-01, Edge, carte procédurale
  96 × 96, graine 12345).
- **Constat** : chaque arbre, rocher ou petit décor est un clone de modèle
  (2 907 maillages, 239 k triangles ; plateau construit en ~650 ms contre
  62 ms pour l'arène). Vue de jeu (camp) : 969 appels de dessin, 6,4 ms par
  frame ; carte entière : 3 578 appels, 13,2 ms. La passe de brouillard et
  sa mise à jour (0,05 ms) sont négligeables.
- **Suite** : décors instanciés ou fusionnés par modèle et par morceau de
  16 cases ; plateau de jeu en morceaux (`ChunkedTerrainView` de l'éditeur) ;
  puis chargement par zones si la carte grandit au-delà de 96 cases.
- **Mise à jour** (2026-11-01) : décors **instanciés** par (géométrie,
  matériau, morceau de 32 cases) sur la carte générée
  (`render/decorInstancing.ts`). Mesuré (même graine, même méthode) :
  maillages 2 907 → 432 ; vue de jeu 969 → ~500 appels, 6,4 → 4,1 ms ; carte
  entière 3 578 → 715 appels, 13,2 → 4,1 ms ; construction du plateau
  ~650 → ~790 ms. Reste : plateau d'un seul tenant, unités et ombres ; le
  morceau de 16 cases donnait 1 195 appels (moins bon que 32 ici).
- **Mise à jour** (2026-11-18, grand monde `?worldArea=20`, 420 × 420,
  graine 12345, Edge, RTX 2070, 1600 × 900) : 6 528 paquets instanciés et
  ~3 500 objets de sol ; sans correction, ~11 ms par image rien qu'à
  recalculer les matrices de la scène et ~3 ms à animer ~200 gardes de camps
  cachés. Corrigé : plateau figé, scène qui ne force plus ses descendants,
  vues masquées sautées, paquets sans décor révélé masqués. Build de
  production : image médiane 12,8–12,9 ms en marche (référence 6,9–7,2 ms),
  p95 18–20 ms (référence 14,3–14,5 ms). Reste : sol d'un seul niveau de
  détail, chargement (KI-78).

### KI-35 — Brouillard v1 : silhouettes d'arbres au bord, tir automatique hors vision

- **Statut** : limite assumée (2026-11-01, `DESIGN_DECISIONS.md` G6).
- **Constat** : la passe noircit le décor jamais exploré mais garde sa
  forme : en vue très large, les arbres du bord du disque dessinent des
  silhouettes noires sur le ciel. La simulation ignore le brouillard : la
  Baliste en tir automatique peut viser un ennemi hors vision.
- **Suite** : masquer les décors jamais explorés (ou un voile au-dessus) ;
  décider si le tir automatique doit respecter la vision (règle de
  simulation, à trancher).
- **Corrigé** (2026-11-01) : les décors d'une case jamais explorée ne sont
  plus dessinés (instances masquées jusqu'à l'exploration) ; la Baliste en
  AUTO n'acquiert que des cibles vues (vision gameplay `sim/vision.ts`,
  G10). Restent : les unités acquièrent encore leurs cibles à leur portée
  d'aggro sans regarder la vision ; vision gameplay au point près, brouillard
  à la case près (écart d'une demi-case possible au bord).

### KI-36 — FBX modulaire de cavalerie illisible par l'import Blender

- **Statut** : confirmé, contourné (2026-11-01).
- **Constat** : `WK_Cavalry_customizable.FBX` (et l'équivalent barbare) fait
  échouer l'import FBX de Blender 5.2 (`KeyError: Bip001Model`). Les
  cavaleries utilisent les FBX « single mesh » `*_Light_B` : pièces fixes
  (lance, petit bouclier), pas d'assemblage pièce par pièce.
- **Suite** : réparer l'import (conversion intermédiaire, ou correctif du
  lien armature-maillage). En attendant, l'Atelier de personnage
  (CURRENT_STATE.md §16 bis) montre le Cavalier léger et le Razzieur en
  presets fixes, sans édition des pièces ni des mains.

### KI-37 — Toon RTS : une seule zone de couleur d'équipe

- **Statut** : limite assumée (2026-11-01).
- **Constat** : `<textures>_team_mask.png` n'a qu'un canal : les pixels qui
  varient entre les atlas de couleur du pack. Le shader fait `rgb *=
  mix(1, teinte, masque × intensité)`, donc une teinte pour toute la zone.
  Dans l'Atelier, la « seconde couleur » et le « mélange » donnent une
  teinte uniforme intermédiaire, pas deux zones.
- **Suite** (architecture proposée, rien n'est construit) :
  - un masque à plusieurs canaux (R, G, B = zones : tabard, bordures,
    métal…), dérivé des atlas de couleur du pack quand leurs différences
    le permettent, sinon peint à la main ;
  - N teintes en uniformes ;
  - l'export de l'Atelier écrirait une couleur par zone.

### KI-38 — Objet tenu en miroir dans la main gauche : gestes de bouclier des clips

- **Statut** : limite assumée (observé dans l'Atelier, 2026-11-01).
- **Constat** : une arme de main droite tenue en miroir dans la main gauche
  (`offhand_weapon`, ou `pieces.hands.left` dans l'Atelier) suit le bras de
  bouclier des clips `Infantry` : au repos et en attaque, elle pointe vers
  le haut ou reste passive. C'est le même mécanisme que le Vengeur du jeu.
  Aucun clip du pack n'est prévu pour deux armes.
- **Suite** : corriger la pose avec la rotation de main de l'Atelier (par
  configuration), choisir un dossier de clips adapté (`Worker` pour
  `attackDouble`), ou animer une variante à deux armes.

### KI-39 — Rampe d'une case : infranchissable pour un corps de rayon > 0,5

- **Statut** : confirmé (mesuré en simulation, 2026-11-02), antérieur aux
  arbres bloquants.
- **Constat** : la rampe d'une colline fait une case de large, entre deux
  falaises. Le Fantassin (rayon 0,5) y passe ; le Héros (0,6) et le
  Cavalier (0,7) restent bloqués au pied, alors que A* (grille par case)
  trouve la route. Constaté en envoyant un Héros au sommet d'une colline de
  la carte générée (graine 7).
- **Corrigé** (2026-11-02) : rampes de 3 cases dans le générateur, abords
  dégagés ; une colline sans place pour sa rampe n'est pas créée. Mesuré :
  rayons 0,5 / 0,6 / 0,7 et un groupe de 4 montent et descendent les 10
  collines de 3 graines (240 essais). Les rampes d'une case restent
  possibles dans l'éditeur (même limite pour les gros corps).
- **2026-11-18** (G55, règles « monde naturel ») : le générateur n'a plus de
  rampes de 3 cases : versants doux et accès de plateau d'au moins 4 cases,
  vérifiés avec les règles de pas réelles (`tests/sim/monde-naturel.mts`).
  Essai avant la passe : 3 Sentinelles (rayon 0,6) d'un groupe de 20
  restaient bloquées pour de bon au pied d'une rampe de 3 cases (graine
  12345, ×20) ; plus aucun cas sur 4 graines après (KI-81).

### KI-40 — Carte générée : ~2 000 cases vides en obstacles 1 × 1

- **Statut** : dette, mesurée en simulation sans navigateur (2026-11-02).
- **Constat** : hors du disque de la carte générée, chaque case absente
  devient un obstacle synthétique 1 × 1 (`computeVoidObstacles`, environ
  2 050), que chaque unité parcourt à chaque sous-pas (collision, ligne
  droite, contournement). Avec 60 ennemis en marche : environ 21 ms par pas
  sans arbres bloquants, 25 à 28 ms avec (les arbres ajoutent environ 20 à
  30 %).
- **Corrigé** (2026-11-02) : cases vides fusionnées par rangée
  (`rowSpanObstacles`, règle commune du vide, de l'eau et des arbres) :
  environ 2 555 obstacles de simulation ramenés à environ 662 ; pas à 60
  ennemis : environ 28 ms → 8,7 ms. Grille A*, chemins et trajectoires des
  vagues identiques à la représentation 1 × 1 (mesuré, 3 et 6 graines).

### KI-41 — Gros rochers : un bâtiment s'y pose

- **Statut** : **remplacé** le 2026-11-03 : les gros gisements (pierre et
  or) bloquent déplacement et construction, comme les arbres
  (`DESIGN_DECISIONS.md` G25). Historique ci-dessous.
- **Statut d'origine** : limite assumée (mesurée en jeu, 2026-11-02).
- **Constat** : les 26 gros rochers de la carte générée sont des décors non
  bloquants (règle E8 du 2026-10-28) : ni la simulation ni la pose ne les
  voient. Depuis que la construction n'est plus limitée au territoire, une
  Maison se pose sur un gros rocher (test en jeu, graine 12345).
- **Suite** : à trancher par Antoine : rochers bloquants pour la pose
  (comme les arbres), ou acceptés tels quels.

### KI-42 — Héros sans clip d'incantation

- **Statut** : limite assumée (assets).
- **Constat** : `human_hero.glb` n'a pas de clip de sort ; le Soin joue la
  garde de combat (`combatIdle`, clip cloné pour une action propre) sur les
  2 s, avec un cercle runique au sol (`render/spellCastVfx.ts`).
- **Suite** : un clip d'incantation dans le pipeline Toon RTS
  (`tools/toon-units`), si un pack en fournit un.

### KI-44 — Casque et épaulières sans visuel en jeu

- **Statut** : limite assumée (2026-11-02).
- **Constat** : le GLB du Héros fusionne ses pièces de corps ; un item de
  corps ne peut pas remplacer une pièce en jeu. Ses stats s'appliquent ;
  l'aperçu de l'Éditeur d'items le montre (composition de l'Atelier).
- **Suite** : composer le Héros en jeu à partir du catalogue (comme
  l'Atelier), ou exporter les pièces de corps séparées par le pipeline.

### KI-47 — Or au sol qui s'accumule

- **Statut** : limite assumée (2026-11-02).
- **Constat** : chaque ennemi abattu laisse un tas d'or ; un tas non
  ramassé reste jusqu'à la fin de la run (`World.resourcePiles` grandit
  d'une entrée par mort, parcourue chaque frame par le rendu). Depuis le
  2026-11-05 (G42) le Héros les ramasse au contact en passant, ce qui
  réduit l'accumulation sans la supprimer. Sans effet mesurable aux
  volumes actuels ; à revoir (fusion des tas proches, disparition, aimant)
  si les vagues grossissent.

### KI-51 — Baril dans l'éditeur

- **Statut** : à faire (2026-11-02).
- **Constat** : les barils viennent de la carte générée
  (`MapDef.destructibles`) ; l'éditeur ne les propose pas encore.

### KI-52 — Cartes de survie dans l'éditeur

- **Statut** : à faire, **en grande partie fait** : 2026-11-03, camps,
  petits tas, barils, `survivalRules` et `generator` lus, affichés,
  supprimables et réenregistrés, tas et barils posables ; 2026-11-04 (G34),
  camps **posés, déplacés, supprimés d'un bloc, niveau modifiable**, Départ
  Survie explicite, validation. Restent : `survivalRules` et niveaux des
  **unités** de scénario non modifiables dans l'interface.
- **Constat d'origine** : le format porte les niveaux (`MapUnitPlacement.level`,
  `MapCampDef.level`, postes) et les règles (`MapDef.survivalRules`),
  mais l'éditeur ne lit ni n'écrit les camps ni `survivalRules`, et ne
  permet pas de modifier un niveau (il conserve seulement celui des unités
  au chargement et à la sauvegarde). Une carte de survie dessinée passe
  aujourd'hui par le JSON.

### KI-75 — Récolte : une unité de la boucle traverse un Villageois au travail

- **Constat** (G50) : un Villageois ou le Héros en route vers son emplacement, ou vers le dépôt,
  n'est pas repoussé par une unité ancrée à son emplacement : il la traverse un instant.
- **Pourquoi** : les chemins A* ne voient pas les corps. Une unité ancrée bloquante sur la route
  coinçait le passant contre la source (2 à 19 blocages en 60 s, mesuré), et l'ordre s'abandonnait.
- **Impact** : visuel, une fraction de seconde, surtout pour un emplacement de l'autre côté de la
  source : la plus proche à pied est choisie d'abord. Aucun chevauchement entre deux
  unités au travail. Non observé comme une gêne, mais à regarder en jeu.
- **Piste** : une approche finale qui contourne les emplacements occupés.

### KI-76 — Tas proches : garantie de départ faible

- **Constat** (G50, déjà vrai à d58bd14) : les tas « proches » sont visés à 9–18 cases du centre, mais
  la zone réservée au camp fait 17 cases : seul un anneau d'une case reste, et beaucoup de tirages
  échouent. Bois au sol à moins de 22 cases du centre, 12 graines : 4 à 21 avant G50, 1 à 11 depuis.
- **Impact** : faible, le bosquet et les gisements du camp suffisent pour démarrer, mais
  `NEAR_WOOD` et `NEAR_STONE` promettent plus qu'ils ne donnent.
- **Piste** : décaler l'anneau au-delà de la zone réservée. Non fait : cela changerait les tirages,
  donc les cartes de chaque graine.
- **Grand monde** (2026-11-18) : même faiblesse, tirages différents. Graine 12345 : aucun tas de bois
  à moins de 18,5 cases (2 à la référence), mais 5 tas de bois entre 20 et 23 cases, dans la zone
  explorée au départ. Sur 12 graines : 1 sans bois proche, 3 sans pierre proche (référence, 40
  graines : 3 et 9). Le test `grande-carte` vérifie donc les sources du camp, l'or proche et au moins
  un tas de bois et un de pierre dans la zone explorée au départ (25 cases).

### KI-74 — Montée de niveau : particules sous le pixel

- **Statut** : Confirmé par lecture du code et par le même défaut observé sur la mort du
  Héros (2026-11-06) ; l'effet de montée de niveau lui-même n'a pas été observé pour ça.
- **Constat** : la caméra du jeu est orthographique : `PointsMaterial.size` s'y exprime en
  pixels, pas en cases. `render/levelUpVfx.ts` utilise 0,22 et 0,16 : ses particules et
  étincelles ne se voient pas ; flash, ondes et colonne ne sont pas concernés.
- **Piste** : la conversion de `render/heroDeathVfx.ts` (`pixelsPerCase`). Non corrigé : hors
  de la passe G48.

### KI-73 — Placement libre : grille prudente et boîte englobante

- **Statut** : limite assumée (2026-11-06, G48).
- **Constat** : toute case touchée par l'empreinte + 0,2 est bloquée. Un passage de moins
  de 1,4 case est toujours fermé ; entre 1,4 et 2,4 cases, il est ouvert ou fermé selon
  son calage sur la grille. Un passage fermé pour A* reste franchissable en ligne droite
  s'il est assez large pour le corps : sinon les unités contournent. Un enclos formé par
  des bâtiments assez proches peut donc être refusé (`unreachable`) alors qu'on le croit
  ouvert. Un chantier entouré de voisins très proches sur tous ses côtés n'est pas pris par
  l'enchaînement automatique ; un ordre manuel s'arrête proprement depuis G49.
- **Boîte englobante** d'un bâtiment tourné, donc prudente : sortie de production, terre
  battue, tracé d'un mur à côté, évitement réactif.
- **Piste** : grille plus fine autour des bâtiments, ou couloirs par rayon (KI-66).

### KI-66 — Pathfinding sans rayon : passages d'une case

- **Statut** : limite assumée (2026-11-04).
- **Constat** : la grille A* (`sim/pathfinding.ts`) marque une case bloquée
  ou libre, sans tenir compte du rayon de l'unité (Héros 0,6, Cavalier
  0,7). Un passage d'une case entre deux obstacles (ou un obstacle et une
  falaise) est donc proposé comme chemin, mais le corps n'y passe pas : il
  oscille sur place. Le générateur n'en produit plus (G39, vérifié sur 12
  graines : 0 passage d'une case contre un gisement, chaque gisement et
  chaque camp atteint en vrai déplacement) ; une carte dessinée à la main
  peut encore en contenir. Les bâtiments posés en jeu n'ont pas ce défaut depuis
  G48 : leur marge de navigation ferme ce qui est trop étroit (KI-73). Depuis G49, le
  corps qui oscillerait dans un tel passage s'arrête : watchdog, deux blocages au plus.
- **2026-11-18** (G55) : nouveau cas trouvé dans le générateur par `depart-camp.mts` (graine 2024,
  ×1) : camp neutre posé par le repli libre, barils contre une mare ; le Héros s'arrêtait dans le
  passage d'une case. Corrigé dans le générateur : abords des camps sans eau, vide ni falaise jusque
  dans un repli intermédiaire ; le dernier repli libre existe encore (même nombre de camps).
- **Piste** : grille d'accessibilité par rayon (ou dilatation des
  obstacles) dans le pathfinding, à discuter (coût, comportements de
  mouvement existants) ; ou une alerte de l'éditeur.

### KI-53 — Sol du plateau en morceaux

- **Statut** : limite assumée (2026-11-02), à surveiller.
- **Constat** : pour repeindre la terre battue à chaud, le sol du plateau
  est découpé en morceaux de 16 × 16 (comme l'éditeur) : environ 35
  morceaux et 169 meshes sur la carte générée, au lieu d'un sol d'un seul
  tenant. Une pose de bâtiment reconstruit 2 à 4 morceaux, 25 à 47 ms
  mesurés (Edge, machine de test). Ni la fréquence d'images en partie ni
  l'à-coup ressenti n'ont été mesurés sur la machine d'Antoine.

### KI-55 — Vagues et portes de palissade

- **Statut** : limite assumée (2026-11-02).
- **Constat** : la marche des vagues vers le camp ignore les emprises
  d'entités (`terrainObstacles`) : elles foncent tout droit, butent sur la
  première palissade ou la première porte et la frappent jusqu'à la
  brèche. Depuis le 2026-11-02, une porte **ouverte** du joueur les bloque
  comme le mur (elle ne laisse passer que ses alliés) ; elles ne choisissent
  pas pour autant la porte plutôt qu'un segment, ni un détour. Un mur du
  camp ennemi posé sur une carte (`MapDef.walls`, `team: 'enemy'`) les
  arrêterait sans être attaqué (aucune carte n'en a).

### KI-56 — Palissade : édition fine

- **Statut** : à faire si besoin (2026-11-02).
- **Constat** : dans l'éditeur, une porte ne se retire pas seule et une
  ligne ne se modifie pas en partie (déplacer A ou B) : il faut la
  supprimer et la retracer.

### KI-58 — Gisements bloquants sur les cartes existantes

- **Statut** : limite assumée (2026-11-03).
- **Constat** : tout obstacle `rock` d'une carte dessinée devient un
  gisement de pierre bloquant (250 pierre depuis G43) ; le générateur place
  autrement ses gisements (bloc 4 × 4 libre, 6 d'or), donc une graine
  donne une autre carte qu'avant.
- **À retenir** : **les anciennes graines ne garantissent plus exactement
  la même géométrie qu'avant la refonte des ressources** (2026-11-03). Ce
  n'est pas un bug à corriger maintenant ; quand le générateur sera
  stabilisé, son algorithme pourra être versionné (par exemple
  `generator.version`) si des cartes doivent rester reproductibles.

### KI-59 — Visuels provisoires (Écurie, gisement d'or)

- **Statut** : limite assumée.
- **Constat** : l'Écurie (modèle 2 × 3) est ajustée à l'emprise 3 × 3 des
  producteurs ; le gisement d'or est le Rocher E avec des pépites
  procédurales (aucun asset dédié).

### KI-60 — Maison A/B hors de la Survie

- **Statut** : limite assumée.
- **Constat** : l'alternance s'applique aux Maisons posées pendant une run ;
  les Maisons de scénario de l'éditeur gardent le modèle A (« Maison B »
  reste disponible comme décor).

### KI-64 — Villageois : gestes empruntés au Piquier

- **Statut** : limite assumée (assets), réduite le 2026-11-03 (G33) puis
  le 2026-11-05 (G43).
- **Constat** : le set Spearman du Villageois n'a ni coup de hache, ni coup
  de pioche, ni geste accroupi. Depuis le 2026-11-05, la coupe et le
  minage jouent les clips Worker du GLB du Héros (`workingA` coup vertical,
  `workingB` coup penché, prêtés au rig : mêmes os ; `ClipRole.from`) ;
  plus d'estoc de lance. Reste : le ramassage d'un tas et le dépôt jouent
  la pose de repos. Un futur set d'ouvrier dédié (ou `workingC` du Héros,
  1,33 s, non retenu) remplacerait les rôles `gather` / `deposit` du kit
  `villageois`. Une source sans aucun côté libre n'est pas travaillée :
  abandon immédiat (autonomie : source évitée ; ordre manuel : « Aucun
  accès à cette ressource »).

### KI-57 — Palissade : rendu sur relief

- **Statut** : limite assumée (2026-11-02), visuel provisoire.
- **Constat** : chaque pieu est posé à la hauteur du sol sous lui, mais les
  deux traverses vont en ligne droite d'un bout du segment à l'autre : sur
  une pente irrégulière, elles peuvent flotter ou entrer un peu dans le sol.

### KI-46 — État des camps non sauvegardé

- **Statut** : hypothèse (2026-11-02), aucun cas aujourd'hui.
- **Constat** : camps nettoyés et coffres ouverts vivent dans `World` ; la
  Survie en temps réel ne reconstruit pas le monde pendant une run, donc
  aucun retour des gardes. Si un jour le monde est reconstruit en cours de
  run (sauvegarde, manches), il faudra garder cet état dans la run (comme
  `resourcePileAmounts`).

### KI-43 — Ombres limitées au centre de la carte générée

- **Statut** : confirmé (observé en jeu, 2026-11-02, graine 12345).
- **Constat** : la caméra d'ombre du soleil est fixe, centrée sur l'origine,
  ±20,8 cases (`render/renderer.ts` : 0,8 × max(BOARD_W, BOARD_H), réglée
  pour l'ancienne arène). Sur le disque de 96 cases, un bosquet à 15 cases
  porte ses ombres, un bosquet à 40 cases n'en porte aucune.
- **Suite** : caméra d'ombre qui suit le point visé par la caméra de jeu
  (même taille, texels stables), ou cascades ; à traiter avec l'éclairage
  (cycle jour / nuit, ROADMAP).
- **Corrigé** (2026-11-18, passe « grand monde », où presque toute la carte
  était concernée) : `Renderer.followShadow` recentre la caméra d'ombre sur
  le point visé à chaque image, même étendue (±20,8 cases), même direction du
  soleil, centre calé sur un texel de la carte d'ombre. Observé sur des
  captures fixes (ombres des arbres à 150 cases du camp) ; l'absence de
  scintillement en mouvement n'a pas été jugée à l'œil. Reste : une vue très
  dézoomée dépasse l'étendue de la carte d'ombre (bords sans ombre portée).
- **Carré visible** (2026-11-20, signalé par Antoine en jeu et dans l'aperçu de survie de l'éditeur,
  graine 12345 ×20) : en dézoomant, on distinguait un carré, ombres à l'intérieur, aucune à l'extérieur.
  - **Cause confirmée** : c'est l'emprise au sol de la caméra d'ombre, tracée en rouge sur des captures de
    diagnostic (outil retiré) : elle coïncide avec la frontière. Sa taille était fixe (± 20,8 cases, réglée
    pour l'ancienne arène) alors que la vue de jeu par défaut montre déjà ~50 × 60 cases de sol : 141 points
    visibles sur 324 tombaient hors de la boîte (`tests/game/ombres-vue-jeu.cjs`). Le suivi du point visé
    (2026-11-18) et les limites de profondeur ne sont pas en cause : la boîte était bien centrée, simplement
    trop petite.
  - **Correction** (`Renderer.fitShadow`, rendu seul) : à chaque image, la boîte de la caméra d'ombre couvre
    tout ce que la vue montre (coins de la vue projetés du sol le plus bas aux cimes, − 1,5 à 6 cases de
    haut). Elle est alignée sur la vue (la carte d'ombre tourne autour de la direction du soleil), ce qui la
    garde serrée quel que soit le pivot. Tailles prises sur une échelle de crans de 10 %, centre calé sur un
    texel, profondeur étendue jusqu'aux objets hauts de 9 cases, biais proportionnel au texel. La direction
    du soleil ne change jamais. Carte d'ombre inchangée (2048²).
  - **Vue très éloignée** (aperçu de l'éditeur) : une ombre ne fait plus que quelques pixels et la boîte
    couvrirait tout le monde (3,7 millions de triangles de plus par image). L'intensité des ombres baisse
    progressivement entre 11 et 7 pixels d'écran par case (hauteur de vue ~80 à ~130 sur un écran de 900
    pixels), puis la carte d'ombre n'est plus calculée. En jeu ce seuil n'est jamais atteint (29 pixels par
    case au dézoom maximal). **Compromis à juger par Antoine** : au-delà, plus aucune ombre portée (les
    forêts paraissent plus claires, comme hors de l'ancien carré).
  - **Mesuré** (Edge sans fenêtre, 1600 × 900, carte graphique partagée avec un jeu tiers, deux essais
    alternés par version au calme) :
    - netteté : texel de 0,020 case avant ; après, 0,030 × 0,037 à hauteur de jeu (28), 0,016 × 0,019 au
      zoom maximal (plus net qu'avant), 0,044 au pire (dézoom 31, inclinaison 25°) ;
    - coût en jeu : 733 → ~950 appels de dessin et 0,85 → 0,95 million de triangles par image à hauteur de
      jeu (plus d'objets dans la passe d'ombre) ; temps GPU 10,0 → 10,1 à 10,7 ms, jusqu'à 11,6 ms au
      dézoom maximal incliné ; temps CPU du rendu 9,5 → 10,3 ms ; au zoom maximal, moins qu'avant
      (473 → 390 appels) ;
    - coût dans l'aperçu (réglage final du fondu) : hauteur 28 : 13,7 → 13,6 ms GPU ; hauteur 60 :
      16,8 → 17,2 ms (1 466 → 2 066 appels, CPU 15,5 → 17,1 ms) ; hauteur 95, fondu en cours : 16,7 →
      20,5 ms (1 877 → 2 852 appels) : le cadrage le plus coûteux ; hauteur 130 et vue entière, sans passe
      d'ombre : pas plus cher qu'avant (vue entière 18,3 → 16,9 ms, 6,3 → 4,8 millions de triangles) ;
    - mémoire : inchangée (carte de 2048²). Une carte de 3072² a été essayée puis écartée : +2 ms de GPU par
      image et ~42 Mo de plus pour un gain peu visible à hauteur de jeu.
  - **Stabilité** (vérifiée sur la géométrie réellement utilisée par le rendu, pas à l'œil) : en déplaçant
    la vue, la taille de la boîte ne change pas et son centre reste calé sur un texel ; au zoom (12 à 31),
    13 changements de cran ; à l'inclinaison (25 à 85°), 11 ; sur un tour complet de pivot, 24, et la
    grille de texels tourne avec la vue.
  - **Limites** : ombres un peu plus douces à hauteur de jeu (texels 1,5 à 1,8 fois plus gros), décollement
    au pied proportionnel ; petit changement de netteté à chaque cran de zoom ; pendant une rotation, les
    bords d'ombre sont redessinés à chaque image (**non jugé en mouvement**, captures fixes seulement) ;
    aperçu aux zooms intermédiaires plus coûteux ; hauteurs supposées (sol ≥ − 1,5, cimes ≤ 6, objets ≤ 9
    cases) : un relief ou un objet plus haut demanderait de relever ces constantes.

### KI-33 — Chantier semi-transparent sans écriture de profondeur

- **Statut** : à vérifier (lecture du code, non observé en jeu).
- **Constat** : un chantier est dessiné transparent (opacité 0,3 à 0,8
  selon l'avancement), sans écriture de profondeur
  (`BuildingView.setConstruction`). Des parties du modèle, ou des
  volutes de fumée, peuvent se dessiner dans un ordre approximatif.
- **Suite** : contrôler en jeu ; sinon, un effet d'échafaudage opaque.

## C. Incohérences entre documentation et code

### KI-09 — Descriptions de talents aux valeurs codées en dur

- **Statut** : Dette.
- **Risque** : les textes de `data/talents.ts` écrivent leurs valeurs en dur :
  - Tir rapide : 60 % et 100 % ;
  - Réflexes de vétéran : 30 %.

  (Aux petits oignons, Recyclage et Blizzard ont été retirés le 2026-11-04,
  G40.) Ces textes ne suivent pas les constantes de `config/constants.ts`.
- **Impact actuel** : les textes sont exacts pour les valeurs **de base**.
- **Vérification** : comparer chaque description aux constantes
  correspondantes.
- **Piste** : construire les descriptions à partir des constantes.

### KI-11 — Nom trompeur `MAGE_UNLOCK_WAVE`

- **Statut** : Dette.
- **Écart** : `MAGE_UNLOCK_WAVE` (`config/constants.ts`) ne règle que
  l'**apparition des Mages ennemis**. Le Mage du joueur vient du
  Sanctuaire, sans déblocage (2026-11-05).
- **Impact actuel** : risque de confusion à la lecture.
- **Piste** : renommer la constante pour refléter son rôle réel.

### KI-12 — Sens implicite du « record de vague »

- **Statut** : Dette.
- **Écart** : `registerWaveReached` (`run/metaProgress.ts`) reçoit
  `currentRun.waveNumber` **après** l'incrément dû à une victoire. Après avoir
  gagné la vague 5, le record vaut donc 6, une vague pas encore jouée.
  L'affichage parle de « meilleure vague atteinte ».
- **Impact actuel** : affichage seulement, cohérent avec le mot « atteinte ».
  Le sens n'est documenté nulle part ailleurs.
- **Piste** : fixer et documenter un sens explicite.

## D. Outillage et dépôt

### KI-15 — Aucune suite de tests automatisée

- **Statut** : Corrigé en partie (2026-11-04, G40).
- **État** : `arrow-tactics/tests/` contient les scripts repris des passes
  précédentes et ceux de la passe de modernisation : `npm run test:sim`
  (Node, sans navigateur, ~80 s), `npm run test:game` (Playwright + Edge,
  Vite dédié sur le port 5177, plusieurs minutes), `npm test` (les deux).
  Voir `ARCHITECTURE.md` §17 et `tests/README.md`.
- **Reste** : pas de couverture systématique ; aucun test unitaire fin ;
  les tests en jeu dépendent d'Edge installé et de temporisations.

### KI-72 — `camp-boucle.cjs` : 3 vérifications en échec avant G47

- **Statut** : Confirmé (2026-11-05) : mêmes échecs reproduits sur une copie
  propre de `b1a985f`, avant G47. Aucun effet de jeu établi ; le test n'a pas
  été modifié sur ces points.
- **Constat** : le Héros placé à 8 cases du centre du camp (graine 12345)
  révèle les gardes mais pas le coffre après 900 ms (`chest: false`). Le clic
  droit suivant sur le coffre donne donc un déplacement au lieu de « Camp
  encore défendu » : `chestNear` ignore un coffre non exploré. Après
  le nettoyage, l'annonce lue est « +3 or » au lieu de « nettoyé ! 8 or au sol ».
- **Hypothèses** : l'approche du test ne suit plus la disposition des camps
  depuis un changement de générateur ; l'annonce de nettoyage est remplacée par
  le ramassage d'or au contact (G42). Non vérifié plus avant.
- **Piste** : placer le Héros à portée de vision du coffre, relire l'annonce
  au bon moment ; dire si l'annonce écrasée gêne le joueur.
- **Mise à jour** (2026-11-20, vision du Paladin portée à 11,7 cases, G58) : plus
  qu'**un** échec sur trois. Le Héros placé à 8 cases du camp voit désormais le
  coffre : « coffre révélé » et « Camp encore défendu » passent, sans modification
  du test (effet direct et attendu du rayon plus grand, qui confirme la cause
  supposée ci-dessus). Reste l'annonce de nettoyage lue « +3 or » au lieu de
  « nettoyé ! 8 or au sol » : inchangée, non diagnostiquée.

### KI-16 — Assets inutilisés copiés dans le build

- **Statut** : Confirmé (mesuré).
- **Fichiers** :
  - `public/models/ballista/fbx/T_Ballista_C.tga`, `T_Ballista_N.tga`,
    `T_Ballista_ORM.tga` : environ 48 Mo chacun, le code charge les
    versions `.png` ;
  - `public/models/archer/archer_blue_attack.glb` et
    `archer_red_attack.glb` : environ 13 Mo au total, l'attaque de l'Archer
    est procédurale ;
  - `public/models/ballista/ballista_level1.obj` et sa texture, remplacés par
    le modèle FBX ;
  - `public/models/ballista/fbx/Ballista_Idle_Anim.fbx` et
    `Ballista_Arrow.fbx` : jamais chargés ;
  - `public/textures/vfx/fire_01.png` et `magic_01.png` : jamais référencés.
- **Détail** : voir `ASSETS.md` §4.
- **Impact actuel** : Vite copie tout `public/` dans `dist/`. Le build mesuré
  pèse environ 288 Mo, dont environ 150 Mo jamais chargés. Le dépôt Git est
  alourdi d'autant.
- **Vérification** : taille de `dist/` après `npm run build`, et absence de
  référence à ces fichiers dans `src/`.
- **Piste** : retirer ces fichiers de `public/`, ou les archiver ailleurs.

### KI-21 — Justificatifs de provenance et de droits des assets non archivés

- **Statut** : Dette (documentaire).
- **Écart** :
  - la provenance et les droits d'usage sont connus pour plusieurs familles
    d'assets (voir `ASSETS.md` §8) : modèles Meshy avec droits commerciaux
    confirmés par Antoine, packs Kenney et KayKit, autres assets dont
    l'utilisation dans le jeu est confirmée ;
  - aucun justificatif n'est archivé dans le dépôt : pas de fichier `LICENSE`,
    `License.txt` ou `CREDITS` à côté des assets, aucune trace des pages de
    licence ni de l'historique Meshy.
- **Impact actuel** : aucun sur le jeu. Ces preuves seront nécessaires avant
  une commercialisation publique.
- **Piste** : archiver les licences des packs et les preuves de provenance
  (historique Meshy, pages de licence), et compléter les provenances encore
  non documentées dans `ASSETS.md` §8.

### KI-22 — Assets suivis directement par Git, sans Git LFS

- **Statut** : Dette.
- **Écart** :
  - aucun suivi Git LFS n'est configuré et aucun `.gitattributes`
    correspondant n'existe ;
  - les fichiers d'assets de `public/` sont suivis directement par Git :
    374 fichiers d'assets au moment de l'audit.
- **Ordres de grandeur** (instantané de l'audit) : environ 287 Mo pour le
  dossier `public/`, environ 169 Mo pour le stockage compressé de Git (pack).
  Ce sont deux mesures distinctes.
- **Impact actuel** : le dépôt grossit à chaque ajout ou remplacement d'un
  asset lourd, et l'historique conserve les anciennes versions.
- **Piste** : décider d'un mode de stockage des assets lourds (Git LFS ou
  autre) avant d'en ajouter beaucoup d'autres. Indépendant de KI-16.

## E. Rendu

### KI-23 — Raycast sur un modèle animé avant son premier rendu

- **Statut** : Dette (précaution technique). Le piège a été reproduit
  pendant le développement de l'aperçu de déplacement, puis évité. Aucun
  effet n'est visible aujourd'hui en jeu.
- **Mécanisme** :
  - un modèle riggé (`SkinnedMesh`) calcule sa sphère englobante au premier
    raycast, avec les matrices de ses os, puis la garde en cache ;
  - avant le premier rendu, ces matrices ne sont pas encore à jour ;
  - un raycast lancé à ce moment calcule une sphère dégénérée, et le
    modèle peut ensuite rester **impossible à sélectionner** (les rayons le
    manquent).
- **Cas rencontré** : les modèles de la préparation sont reconstruits à
  chaque changement de sélection (`refreshPlayerPreview`). Un calcul d'aperçu
  lancé juste après cette reconstruction rendait l'unité impossible à
  cliquer : Maj + clic ne la retirait plus de la sélection.
- **Protection actuelle** : l'aperçu de déplacement est recalculé une fois
  par image, **après** `renderer.render()` (indicateur `movePreviewDirty`,
  `main.ts`). Les clics, eux, ne visent que des modèles déjà affichés.
- **Risque futur** : tout nouveau code qui lancerait un rayon sur un modèle
  riggé tout juste créé (pendant un rafraîchissement, dans le même
  gestionnaire d'événement) reproduirait le problème.
- **Piste** : différer le raycast après le rendu, ou forcer la mise à jour
  des matrices et du squelette (`updateMatrixWorld`, `skeleton.update`)
  avant le premier raycast.
- Voir aussi `ARCHITECTURE.md` §16.

### KI-26 — Arbres et props pivotent autour de l'origine de leur modèle

- **Statut** : Dette. Établi par lecture du code ; l'ampleur visible dépend
  du pivot de chaque modèle et n'a pas été mesurée.
- **Mécanisme** : `cloneScaledTo` (`render/assetLibrary.ts`) recentre un
  modèle en décalant sa **position** ; `createTreeObstacle` et
  `createPropObstacle` appliquent ensuite la rotation à ce même objet. Il
  tourne donc autour de l'origine de son fichier, pas du centre de son
  emprise : un pivot excentré déplace le décor quand on le tourne.
  - Dans l'éditeur, `refreshEditorObjects` réécrit ensuite la position d'un
    décor déjà construit au centre exact, ce qui annule ce recentrage : le
    même décor peut s'afficher légèrement différemment dans l'éditeur et en
    jeu.
- **Corrigé pour les bâtiments** : `createBuildingObstacle`
  (`render/buildings.ts`) place le modèle recentré dans un groupe posé au
  centre exact de l'emprise ; c'est ce groupe qui tourne (`ASSETS.md`).
- **Impact actuel** : aucun signalé ; les arbres et props sont petits et la
  plupart des modèles ont un pivot proche de leur centre.
- **Piste** : le même emballage que les bâtiments pour les arbres et les
  props.

### KI-28 — Faces de raccord sombres aux coins d'un bord qui change de niveau

- **Statut** : Confirmé (2026-10-31, rayon lancé depuis la caméra sur la
  carte labo du relief).
- **Symptôme** : de petits carrés presque noirs au bord de l'île, là où des
  terrasses de niveaux différents arrivent au bord (labo : bord ouest des
  terrasses 0 → 3).
- **Mécanisme** : un sommet de bord « verrouillé » (deux hauteurs le long
  du bord) qui est aussi un coin rentrant est décalé en diagonale
  (`render/terrainStylized.ts`, `dispAt`) ; la face de raccord verticale
  qui comble l'écart regarde alors exactement vers la caméra de jeu (lacet
  45°), sans soleil ni lumière de remplissage.
- **Impact** : cosmétique, visible à la caméra normale sur les cartes à
  terrasses en bord d'île.
- **Correction disponible** : les variantes `?relief=roche`,
  `?relief=massif` et `?relief=hybrid` (`render/reliefLook.ts`) laissent
  ces sommets en place, sans face de raccord. Le rendu par défaut n'est pas modifié tant
  qu'aucune variante n'est retenue.

### KI-78 — Grand monde : chargement long, plateau reconstruit à chaque run

- **Statut** : confirmé (mesuré le 2026-11-18, build de production, Edge, RTX 2070, cache des
  shaders chaud ; graine 12345, `?worldArea=20`).
- **Constat** : chargement de la page ~20 s (référence ~4 s), lancement d'une partie ~2,7 s
  (~1,1 s), tas JS ~225 Mo après le lancement (~68 Mo). Répartition du chargement (mode dev, à
  froid) : sol en morceaux ~11 s, dont transitions de surface (lisière) ~7,9 s et relief stylisé
  ~2,8 s ; génération ~2 s ; premier rendu ~7 s de compilation des shaders sans cache (aussi ~10 s
  à la référence à froid). Une nouvelle run régénère la carte (même graine avec `?seed`) et
  reconstruit tout le plateau. Premier déplacement manuel de la caméra : ~24 ms une fois (index
  des cases). Avant la limite du memo des transitions, ~700 Mo de tas et deux arrêts de 1,3 et
  1,5 s observés une fois en marche (ramasse-miettes probable, non reproduit depuis).
- **2026-11-18, règles « monde naturel »** (G55 ; mode dev, Edge, cache chaud, essais alternés
  avant / après dans la même session, graine 12345) : page jusqu'au menu 18,7–18,9 s → 18,2–18,3 s
  (moins d'arbres) ; lancement 2,4 s → 2,5–2,6 s ; aperçu de l'éditeur 17,5–18,1 s → 16,4–16,5 s ;
  génération seule 2,1–2,2 s → 2,4–2,5 s (Node) ; images ~11 ms au repos et Héros en marche, avant
  comme après.
- **2026-11-19, préparation à la demande** : l'ouverture ne prépare plus de monde ; mesuré (graine 12345,
  ×20, Vite dev, Edge, RTX 2070, un jeu tiers partageant la carte graphique, profil persistant, cache
  chaud) : menu 3,0–3,5 s ; « Lancer la partie » → partie jouable 17,7–18,5 s (génération 2,2–2,3 s,
  sol 9,8–9,9 s, décors ~2,5 s, mise en place 0,4 s, premières images 2,4–3,1 s) ; aperçu 18,8–19,4 s.
  Profil neuf (cache froid) : menu 6,0 s, lancement 38,4 s (premières images 22,6 s), aperçu 23,8 s.
  Temps déplacé de l'ouverture vers le lancement : ouverture + premier lancement ~21–22 s, comme avant
  (18,1–18,3 + 2,2–3,9 s) ; gain réel seulement pour qui ouvre le menu sans jouer (éditeur, talents).
- **2026-11-19, format standard et chargement visible** (G55) : ×20 est désormais la taille sans
  paramètre ; l'attente est affichée (écran de chargement, `CURRENT_STATE.md`) mais pas raccourcie.
  Génération dans un Worker (2,3–2,9 s, la page reste libre). Mesuré en dernier (Vite dev, Edge,
  RTX 2070, graines au hasard, profil persistant, cache des shaders chaud) : ouverture 18,1–18,3 s
  (génération 2,5–2,9 s, sol 10,7–11,1 s, décors ~2,4 s, premières images ~0,5 s) ; lancement de la
  première partie 2,2–3,9 s (mise en place ~0,4 s, premières images 1,8–3,4 s) ; partie suivante
  avec un nouveau monde 17,4–18,2 s. Profil neuf (cache froid, `tests/game/standard-jeu.cjs`) :
  ouverture ~25 s (premières images ~6,3 s), lancement ~26 s (première image ~25 s). Les pauses
  d'affichage ajoutent ~0,5 s au plus (même ordre de grandeur que les écarts entre essais). Sans
  cache, deux pièges corrigés : une image d'un état intermédiaire de la mise en place compilait ses
  propres shaders (~8 s ; rendu de la scène suspendu pendant le chargement, `sceneRenderHeld`), et
  la compilation du shader des écorces au premier arbre révélé figeait ~4,9 s juste après le
  lancement (elle se fait derrière l'écran, `InstancedDecor.exposeForShaderWarmup`). Après un
  lancement à froid, quelques images de 100 à 200 ms pendant ~1,5 s ; aucune à chaud. Le premier
  lancement dans un profil déjà utilisé avant cette passe prend une fois ~23 s (shaders des décors
  jamais compilés dans ce profil), puis 2 à 4 s.
- **Suite** : construire le sol par zones à l'approche de l'exploration (ou en tâche de fond), et
  garder le plateau d'une run à l'autre quand la carte ne change pas ; précompiler les shaders.

### KI-85 — Ennemis des vagues créés sous les yeux du joueur

- **Origine** : retour d'Antoine (2026-11-20) : en Survie, après avoir exploré autour du village, des
  unités ennemies apparaissaient directement dans son champ de vision.
- **Diagnostic** (mesuré en jeu, graine 12345 ×20, avant correction) : **création réelle**, pas l'affichage
  tardif d'ennemis déjà présents. À la vague 1 (pas 3600), deux Maraudeurs sont créés à 23 cases du centre
  du camp, sur des cases à l'état **visible**. Cause dans le code : l'anneau d'apparition était à 22 cases
  du centre, alors que la Baliste et l'Hôtel de ville voient à 21 cases et que le disque exploré de départ
  en fait 25. Un ennemi déjà présent, lui, est bien révélé à l'instant où sa case devient visible.
- **Correction** (2026-11-20, `DESIGN_DECISIONS.md` G59) : chaque ennemi d'une vague ne peut naître que sur
  une case jamais explorée (mémoire d'exploration de la simulation, marge de 2 cases), reliée au camp,
  contrôlée case par case au pas réel de l'apparition ; la zone noire accessible la plus proche du camp est
  cherchée par anneaux (liste bornée : 128 zones sur la carte de référence, 844 sur le
  monde ×20), de façon déterministe.
- **Mesuré** : simulation, 12 vagues : créations à 27,2 à 30,6 cases du centre, toutes valides ; en jeu,
  après une exploration de 30 cases au nord et le retour du Paladin : vague 1 créée à 28,7 et 29,5 cases
  (direction voisine, le nord étant exploré), brouillard du rendu noir sur la case et ses 8 voisines, aucun
  modèle affiché à la création ; vague 2 après un déplacement à l'est : même contrôle. Délai d'arrivée :
  ~3 s de marche de plus au départ, davantage quand le joueur a exploré.
- **Limite non résolue** : quand **aucune case noire accessible** n'existe (carte entièrement explorée, ou
  zones noires toutes isolées), aucun ennemi n'est créé et la vague reste active, en attente, sans jamais
  être gagnée : la succession des vagues s'arrête tant que rien ne redevient admissible (rien ne le
  redevient aujourd'hui). Indicateur de vague « en attente : aucune zone inexplorée accessible ». Comportement
  alternatif à choisir : G59 (naissance au bord du monde hors de toute vision, recommandée).
- **Autres limites** : explorer retarde l'arrivée des vagues (effet de la règle, exploitable) ; l'écart
  d'une frange de case entre la mémoire de la simulation et le brouillard du rendu est couvert par la
  marge, vérifié sur deux vagues en jeu seulement ; les camps et leurs gardes ne sont pas concernés (ils
  existent dès la génération de la carte).

### KI-87 — Mages et Archers immobiles sans attaquer près d'un obstacle

- **Statut** : Corrigé le 2026-11-20 dans la simulation (décision G60), mesuré, testé en simulation et en
  jeu. **Validé par Antoine le 2026-11-21 après essai en jeu** : la validation porte sur le comportement
  implémenté décrit ci-dessous ; les limites restantes (plus bas) ne sont pas validées comme voulues, et
  les propositions sur la mêlée et la Garde restent **Ouvertes** (G60). La vidéo jointe au signalement
  n'a pas été reçue : les situations ci-dessous sont celles que sa description permet de reproduire
  (unités à distance près d'une porte, cible de l'autre côté de la palissade, segment détruit), pas
  l'extrait lui-même.
- **Cause commune** : le déplacement s'arrêtait sur un critère de **distance** (`isEngaged`) pendant que
  le combat (`combatSystem`, `abilitySystem`) refusait encore l'attaque. L'unité, « à portée », ne
  bougeait plus et ne frappait jamais. Quatre situations établies, toutes mesurées avant correction :
  1. **Mage sous sa portée minimale** : arrêt à moins de 6 cases (`engageRange`), mais la Boule de feu
     exige 2 à 6 cases et le bâton 0,95 case + le rayon de la cible (1,45 case pour un Maraudeur). Entre
     1,45 et 2 cases : 0 attaque et 0 déplacement en 30 s. En terrain ouvert l'ennemi finit son approche
     et le cas passe inaperçu ; derrière une palissade il ne peut pas approcher, le blocage est permanent
     tant qu'aucun autre ennemi n'est entre 2 et 6 cases. La limite était écrite dans `data/units.ts`
     (« zone morte rare ») ;
  2. **Archer, tir coupé par un bâtiment** dans un espace resserré (entre deux palissades) : arrêt à
     portée, 20 tirs perdus dans le bâtiment et 0 attaque en 40 s ; le pas de côté du tir bloqué butait
     contre la palissade. En terrain ouvert, le pas de côté suffisait (2 tirs perdus, premier tir à 4 s) ;
  3. **porte verrouillée, cible à portée d'aggro mais hors de portée d'attaque** (Archer, Mage) : aucune
     route, repli sur l'évitement local, donc poussée contre la palissade : 50 à 55 cases parcourues sur
     place, 13 à 14 manœuvres de dégagement et 0 attaque en 40 s, 127 demandes de chemin (toutes rejetées
     d'emblée, donc peu coûteuses) ;
  4. **désaccord de mesure face à une palissade** (Féticheur ennemi) : arrêt à 6 cases de la *ligne* du
     segment, alors que la Boule de feu mesure 6 cases jusqu'à son *centre* : 0 lancement en 40 s dès
     que le Féticheur n'était pas exactement en face du milieu du segment.
- **Écartés** : la cohésion de groupe ne joue pas (elle ne s'applique qu'aux ordres de déplacement, plus
  après l'arrivée) ; les palissades et les portes ne coupent pas les tirs (`blocksShots: false`) ;
  une porte automatique reste franchissable par ses alliés, ouverte ou fermée ; aucune recherche A*
  coûteuse répétée (rejet immédiat par régions).
- **Correction** (`sim/attackRules.ts`, `sim/systems/movement.ts`, `combat.ts`, `abilities.ts`,
  `targeting.ts`) :
  - **arrêt harmonisé** : une unité s'arrête si elle est à distance d'arrêt **et** peut légalement
    attaquer d'où elle est, avec les tests mêmes du combat (portée, ligne de tir, portées de la Boule de
    feu, contact du bâton), désormais partagés ;
  - **point de tir** : une unité à distance qui ne peut pas attaquer rejoint la case libre la plus
    proche, reliée à pied, d'où son attaque est permise (recherche bornée à ~17 × 17 cases autour de la
    cible, sans A*). Le Mage sous sa portée minimale finit son approche si la voie est libre (bâton,
    comme avant), sinon recule à portée de tir ;
  - **échec propre** : sans route ni point de tir, l'unité ne bouge plus et écarte la cible 2 s
    (`RANGED_TARGET_RETRY_SECONDS`), le temps de voir si une porte s'ouvre, un obstacle tombe ou la
    cible approche ; une attaque ciblée échoue (« inaccessible ») comme avant ;
  - pendant le trajet vers un point de tir, l'unité ne tire plus dans l'obstacle (attaque gardée prête)
    et garde sa cible même si le détour sort un instant de l'aggro.
- **Mesures après correction** (mêmes scènes) : 1. le Mage recule et lance à sa cadence (4 à 8 Boules
  de feu) ; 2. l'Archer rejoint un point de tir, 18 attaques en 40 s, 0 tir perdu ; 3. 0 case parcourue,
  0 dégagement, 2 demandes de chemin en 40 s, et l'unité attaque dès que la cible est à portée, que la
  porte est déverrouillée ou qu'un segment est détruit ; 4. le Féticheur lance (7 en 40 s). Détecteur de
  blocage sur 40 graines (4 unités à distance dans une enceinte, vague mixte) : 0 blocage, porte
  automatique comme verrouillée (avant : 11 blocages sur 12 graines porte verrouillée).
- **Coût** (monde ×20, 40 unités à distance contre 60 ennemis, 20 s) : 0,60 à 0,63 ms par pas avant comme
  après ; bataille en terrain ouvert strictement identique (mêmes attaques, mêmes survivants). Douze
  unités sans position de tir : 9 demandes de chemin en 30 s (avant : 670), aucun dégagement (avant : 80).
- **Effets à connaître (équilibrage, ressenti)** :
  - les Archers ne perdent plus de tirs dans un bâtiment pendant qu'ils se décalent : légèrement plus
    efficaces près des bâtiments ;
  - les Mages reculent d'une demi-case à une case quand un ennemi est collé à une palissade : plus
    efficaces derrière un mur ;
  - **les Féticheurs ennemis bombardent réellement les palissades** (cas 4) : les vagues qui en comptent
    sont un peu plus dangereuses pour un camp fortifié ;
  - une unité à distance enfermée attend sans bouger au lieu de piétiner : elle ne se rapproche pas du
    mur tant qu'aucune position de tir n'existe.
- **Limites restantes** :
  - **unités de mêlée inchangées** (Paladin, Hommes d'armes) : porte verrouillée et cible hors d'atteinte,
    elles piétinent toujours contre la palissade (mesuré : 61 cases, 14 dégagements, 0 attaque en 40 s).
    Non traité ici : la poussée leur sert aussi à frapper à travers la palissade un ennemi collé
    de l'autre côté ; les arrêter demande de définir une « position de contact » (G60, Ouverte) ;
  - **porte automatique** : la route d'une unité à distance passe par la porte, elle sort donc du camp
    pour se mettre à portée (règle d'avant, G60 Ouverte) ; un détour ordinaire (hors point de tir) qui
    sort de l'aggro fait toujours perdre la cible ;
  - le point de tir est choisi à vol d'oiseau : derrière un obstacle intérieur, le trajet réel peut
    être plus long qu'un autre point ; il est lu au centre des cases (plus trois avancées vers la cible) ;
  - une cible écartée qui redevient accessible sans changer de case ni d'obstacle est reprise au bout
    de 2 s au plus ; huit cibles écartées au plus par unité ;
  - à portée, tir coupé et aucun point de tir relié (poche fermée) : tirs perdus et pas de côté d'avant ;
  - le Mage en mouvement incante toujours en marchant (inchangé).
- **Tests** : `tests/sim/tir-repositionnement.mts` (17 vérifications en échec sur l'état d'avant),
  `tests/game/tir-palissade-jeu.cjs` (jeu réel, camp de départ ; non lancé sur l'état d'avant).

### KI-86 — Minimap, première version : limites

- **Statut** : Ouverte (2026-11-20), première version livrée (`CURRENT_STATE.md` §6 quinquies, G59).
- **Limites connues** :
  - le monde ×20 entier est affiché à ~0,56 px par case : en début de partie, la zone connue est une
    tache d'environ 28 px ; les repères ont une taille fixe et se recouvrent dans le camp ; un clic vise à
    environ 2 cases près ;
  - le terrain est celui de la carte à sa création : un arbre abattu ou un gisement épuisé reste dessiné ;
  - pas de repère pour le butin au sol, les tas, les coffres ni les camps découverts ; pas de signal
    d'attaque ni de point de ralliement ; les murs sont de simples points ;
  - le cadre de la caméra est la projection de l'écran sur le sol plat (y = 0) : légèrement décalé sur un
    relief ;
  - en fenêtre étroite (1024 px), le menu Construire ouvert recouvre en partie la minimap ;
  - coût mesuré dans un navigateur sans fenêtre, carte graphique partagée : valeurs indicatives.

### KI-84 — Brouillard : grandes trouées hors vision à côté de nappes denses

- **Origine** : retour d'Antoine (2026-11-20, capture) : dans certaines zones le terrain paraissait très
  peu masqué alors que les nappes voisines étaient beaucoup plus denses. La capture n'a pas été reçue par
  la passe : relevés sur des scènes **comparables**, pas sur les zones entourées (graine 12345 ×20, Paladin
  qui quitte le village vers le nord, et plateau proche du camp).
- **Méthode** : serveur Vite neuf (aucun module périmé : 0 adresse `?t=`) ; couverture réelle des nappes
  lue dans la cible demi-résolution sous chaque point du sol à l'écran ; état de la grille, état affiché,
  source de vision, clairière, hauteur du relief ; bruit naturel à plusieurs instants, pendant la marche
  puis après stabilisation (au moins 6 s : ouverture 0,5 s, retenue 2 s, retour 1,5 s), puis bruit gelé
  pour comparer au même instant ; essai complémentaire à bruit forcé (nappes pleines).
- **Ce qui n'est pas un défaut** :
  - les cases proches du Paladin sont **réellement visibles** (rayon 11,7 depuis G58 ; relevé : case à
    11,6 cases, état visible, vue par le Paladin). Le disque clair est 1,69 fois plus grand qu'avant ;
  - juste après une perte de vision, les cases quittées restent affichées claires pendant le délai du
    brouillard (relevé pendant la marche : 62 à 74 % de points sous 0,15 dans cette bande), puis
    reviennent à la brume : **transition temporaire** normale ;
  - aucune clairière de bâtiment dans les zones relevées ; la couche des repères prioritaires (marqueur,
    anneaux) ne contient que des repères, aucun terrain ni décor ; l'inexploré reste couvert (médiane
    0,58 à 0,75).
- **Causes établies** (zone explorée hors vision stabilisée) :
  - **décors hauts** : les couches de nappes sont à hauteur absolue (0,2 à 2,8) et seule l'épaisseur
    devant la surface compte ; une cime d'arbre les dépasse et ne reçoit que l'assombrissement. Bruit gelé,
    trois instants : couverture moyenne 0,20 à 0,25 avec les arbres, 0,57 à 0,66 sans ; 59 à 71 % des
    points perdent plus de 0,25 à cause d'un arbre. Cause principale des grandes trouées en forêt ;
  - **relief** : un plateau perd les couches basses. Bruit forcé : couverture 0,90 au niveau 0, 0,83 au
    niveau 0,5, 0,63 au niveau 1 ; bruit naturel : 0,49, 0,38, 0,23 ;
  - **bruit** : même sans arbre ni relief, le bruit laisse par moments de grandes zones sans nappe (sur
    11 instants : jusqu'à 168 cases connexes sous 0,15).
- **Correction** (`render/mistClouds.ts`, rendu seul, PROVISOIRE ; `DESIGN_DECISIONS.md` A6, complément
  du 2026-11-20) : dans la part hors vision (fondu de l'assombrissement de la lisière), la hauteur de la
  surface n'entre plus dans l'épaisseur traversée (`HIDDEN_SURFACE_KEEP` 0, comme l'inexploré) et la
  forme du bruit garde au moins 0,2 par couche (`HIDDEN_NOISE_FLOOR`). Visible, inexploré, clairière,
  dégradés, animation : inchangés.
- **Mesuré après** (même page, même cadrage, 11 instants du bruit gelé ; la formule « avant » rend la même
  image que l'ancien code, à 5 à 8 pixels près) :
  - scène nord : couverture explorée 0,36 → 0,61, points sous 0,15 : 27 % → 1 %, plus grande trouée par
    instant 16 à 63 cases → 0 à 10 ;
  - scène du plateau : 0,34 → 0,54, sous 0,15 : 26 % → 2,6 %, trouée 30 à 185 → 0 à 20 cases ; niveau 1
    0,27 → 0,51 (sol bas 0,55) ;
  - inexploré : identique ; cœur visible : identique (écart maximal 0,0001 en vue de dessus,
    `tests/game/nappes-hors-vision-jeu.cjs`) ;
  - bande visible de lisière déjà assombrie : les cimes y sont voilées dans la mesure de leur
    assombrissement (relevé en vue de jeu : couverture 0,12 → 0,37). Un premier essai qui suivait le
    fondu de densité (3,5 cases) voilait aussi des cimes encore claires (aspect fantomatique) : écarté.
- **Validation** (2026-11-20) : après essai en jeu, Antoine indique que le nouveau rendu du brouillard lui
  convient visuellement. La correction des nappes hors vision (hauteur ignorée, plancher 0,2) est retenue.
- **Limites** : arbres hors vision vus comme des silhouettes pâles dans la brume (plus du tout nets) ;
  relevés faits sur des scènes comparables seulement (capture non reçue).

### KI-83 — Marqueur d'ordre de déplacement invisible dans le brouillard

- **Origine** : retour d'Antoine (2026-11-20) : un ordre de déplacement accepté dans le brouillard ne
  montrait aucun marqueur.
- **Cause** (code) : la pulsation et les pastilles (`render/moveOrderFeedback.ts`) étaient dessinées avec
  la scène, **avant** l'assombrissement du brouillard : assombries dans la zone explorée grise, noyées dans
  le noir de l'inexploré. Les autres repères (anneaux, ralliement) étaient déjà sur la couche des repères
  prioritaires, dessinée après.
- **Correction** (rendu seul, 2026-11-20) : le marqueur rejoint la couche des repères prioritaires (même
  aspect, même animation, ancré au monde). Ce qu'il montre est l'ordre du joueur seulement : les pastilles
  d'un groupe sont une grille autour du point cliqué (`assignGroupDestinations` ne consulte ni obstacle ni
  unité). Sur une case **jamais explorée**, il n'est ni découpé par la scène (pas de test de profondeur) ni
  posé à la hauteur de son propre sol (les pastilles prennent celle du point cliqué) : aucun relief caché ne
  transparaît. Règles d'autorisation et de validation des ordres inchangées.
- **Vérifié à l'écran** (`tests/game/brouillard-ordre-vision-jeu.cjs`, Edge sans fenêtre, 1 600 × 900,
  marqueur figé à 0,2 s de son animation) : dans les trois états, environ 1 660 pixels changent dans son
  emprise entre les captures avec et sans marqueur, rien de plus que le bruit d'animation ailleurs ; après un
  déplacement de la caméra, il est à la nouvelle projection de sa destination ; en zone noire, un ennemi
  caché sous le point visé ne change aucun pixel du marqueur (il reste masqué, la case reste inexplorée).
- **Limites** : sur une case jamais explorée, le marqueur se dessine aussi par-dessus un relief ou un décor
  situé devant lui (rien n'y est connu du joueur) ; une grille de groupe qui déborde du bord du monde y est
  ramenée par la simulation, ce qui situerait ce bord s'il n'est pas encore exploré (cas non vérifié,
  hypothèse). Non jugé en jeu par Antoine.

### KI-82 — Ordres successifs : petits arrêts ; groupe qui se disperse

- **Origine** : retour d'Antoine après son essai du 2026-11-19 (graine 12345 ×20, groupe de 20). Le passage
  dans les bois lui convient (KI-81). Deux points restaient : en franchissant une porte et en cliquant
  plusieurs fois sur une destination extérieure au village, les unités s'arrêtent une fraction de seconde,
  surtout quand un obstacle les sépare de leur destination ; les unités rapides distancent les lentes.
- **Statut** : arrêts : cause **confirmée** (mesure sans navigateur, puis en jeu) et corrigée ; dispersion :
  cohésion souple ajoutée (`DESIGN_DECISIONS.md` G57). **Ressenti des deux à valider par Antoine.**

#### Petits arrêts à la réception des ordres

- **Diagnostic** (script ponctuel sans navigateur, 8 Fantassins, 6 Archers, 3 Piquiers, 3 Sentinelles ou
  une unité seule ; ordre unique, puis redonné toutes les 0,5 s et toutes les 0,1 s, vers le même point puis
  vers des points voisins ; trois cas : sortie du village par une porte, trajet entièrement dégagé, arbres
  entre le groupe et sa destination, sans porte) :
  - ce sont des **arrêts de locomotion**, pas un ralentissement du rendu : ils existent dans la simulation
    seule, sans aucun affichage ; en jeu (clics droits réels toutes les 0,3 s, Edge sans fenêtre), la
    simulation garde ses 30 pas par seconde et les images arrivent au même rythme avant et après, pendant que
    9 à 10 % des pas d'unité sont à l'arrêt ;
  - **cause** : tout nouvel ordre effaçait le trajet de l'unité (`resetNavigation`). Quand la ligne droite
    vers la destination est bloquée, l'unité a besoin d'une recherche de chemin ; or les recherches sont
    limitées à 6 par pas pour tout le monde (20 unités : 4 pas) et à une toutes les 0,2 s par unité.
    `followMoveOrder` laissait alors l'unité **sur place**, sans chemin, jusqu'à son tour : 33 à 100 ms par
    ordre dans un groupe, jusqu'à 200 ms pour une unité seule sous des clics rapprochés ;
  - trajet **dégagé** : aucun arrêt, quel que soit le rythme des ordres (aucune recherche nécessaire) ;
  - la **porte** n'y est pour rien en elle-même : son état ne change pas pendant les ordres répétés (ouverte
    devant le groupe, jamais fermée près de lui) ; elle compte seulement parce que la palissade bloque la
    ligne droite, comme le font des arbres ;
  - **même cause sans nouvel ordre** : une unité qui longe un arbre voit sa ligne droite se dégager (le
    chemin est abandonné) puis se refermer un instant après ; la recherche suivante n'étant pas encore
    permise, elle attendait 33 à 200 ms (9 arrêts en 7 s pour 20 unités dans les arbres).
- **Mesuré avant** (groupe de 20, pas d'unité arrêtés faute de chemin, hors départ) : porte, 16 ordres en
  8 s : 155 à 166 arrêts de 33 à 100 ms ; 76 ordres en 8 s : 653 arrêts, le groupe ne tient plus que 41 % de
  son allure ; arbres : 36 à 41 arrêts (jusqu'à 200 ms) puis 340 ; unité seule sous un ordre toutes les
  0,1 s : 33 arrêts de 170 à 200 ms, 39 % de sa vitesse (28 % dans les arbres). En jeu : 441 à 489 pas
  d'unité à l'arrêt sur 4 700, dont 429 à 482 sans chemin.
- **Correction** (`sim/orders.ts`, `sim/systems/movement.ts`, `Entity.routeCarry`) : la marche continue
  tant qu'une route **praticable** existe, la recherche du nouveau trajet venant dès qu'elle est permise :
  - nouvel ordre de déplacement dans la **même direction** (écart entre les deux destinations d'au plus
    35 % de la distance restante, `ROUTE_CARRY_MAX_DEVIATION`) : le trajet de l'ordre précédent est gardé
    comme route provisoire ; il n'est suivi que si aucune de ses cases n'est devenue bloquée (bâtiment posé,
    porte verrouillée), sinon l'unité attend comme avant ;
  - ligne droite refermée juste après s'être dégagée : le chemin abandonné est repris tel quel si son
    prochain point est encore à moins de 1,5 case ;
  - unité qui marchait en ligne droite : même direction tant que le tronçon de 1,5 case devant elle reste
    dégagé ;
  - nouvel ordre dans une **autre direction** : la recherche n'attend plus le délai de l'unité (la limite
    de 6 par pas reste) ; un groupe attend donc toujours 1 à 3 pas, comme au départ.
  - Heuristique d'A*, géographie et caractéristiques des unités inchangées.
- **Mesuré après** : ordres répétés, porte et arbres, 0,5 s ou 0,1 s : plus aucun arrêt faute de chemin après
  le départ (il reste l'échelonnement du premier ordre, 33 à 100 ms, les unités étant alors à l'arrêt) ;
  unité seule sous un ordre toutes les 0,1 s : 100 % de sa vitesse ; au plus 6 recherches par pas. En jeu :
  84 à 106 pas d'unité à l'arrêt sur 4 700 (contact à la porte), aucun sans chemin.
- **Limites** :
  - mesure en jeu faite dans Edge sans fenêtre, vue haute, carte graphique partagée : ~14 images par
    seconde avant comme après ; le rythme d'image réel de la partie d'Antoine n'a pas été mesuré ;
  - au premier ordre, les unités d'un groupe partent toujours sur 1 à 4 pas (33 à 130 ms) : départ
    échelonné, pas une interruption ;
  - une unité au contact d'une autre vise en ligne droite sans marge de corps (règle existante) : elle peut
    glisser lentement contre le coin d'un arbre (un cas de 0,4 s relevé) ;
  - toujours sans cause établie : premier ordre coûteux d'une session, images isolées de ~500 ms, message
    d'arrivée sur une place occupée (KI-81).

#### Dispersion du groupe

- **Constat mesuré** (5 trajets du parcours village → forêt → plateau → village, 3 dispositions de départ,
  15 trajets par version) : avant, Fantassins à 2,90 cases/s en moyenne contre 2,30 pour les Sentinelles ;
  première et dernière arrivées séparées de 10,7 s ; étirement à pied de 19,6 cases en médiane, 34,3 au pire.
- **Changement** : cohésion souple des déplacements communs, règles dans `DESIGN_DECISIONS.md` G57.
- **Mesuré après** (mêmes 15 trajets) : Fantassins 2,40 cases/s, Sentinelles 2,19 ; écart d'arrivée 8,3 s
  (−22 %) ; étirement médian 17,8 cases (−9 %), pire 27,1 (−21 %) ; dernière arrivée 34,9 s contre 32,9
  (+6 %) ; 0,8 % du temps à l'arrêt dans les deux cas ; coût du pas inchangé (médiane 0,43 ms contre 0,41,
  p95 0,79 contre 0,74). Sur terrain dégagé (`tests/sim/deplacement-cohesion.mts`) : arrivées en 0,4 s
  au lieu de 10,7 s quand les mêmes unités sont commandées une à une.
- **Limites** :
  - le groupe ne redevient **pas un bloc** après une porte ou un sentier : 20 unités y forment une file de
    12 à 20 cases, parce que chacune suit le même chemin de cases ; l'allure commune empêche la file de
    s'allonger et les trous se referment, mais la file reste une file. La resserrer demanderait des trajets
    décalés par unité (décision ouverte, G57) ;
  - le village a quatre portes : un groupe peut sortir par deux portes et voyager en deux colonnes qui se
    rejoignent plus loin ;
  - l'unité la plus lente perd ~5 % de vitesse moyenne (attente d'un retardataire, files) ; les écarts d'un
    essai à l'autre restent grands (± 4 s sur un trajet de 35 s) ;
  - le Héros sélectionné avec une armée marche à l'allure de l'armée ;
  - cadence de l'animation de marche ajustée à l'allure (`render/unitViews.ts`) : **non observée à l'œil**.

### KI-81 — Groupe de 20 unités : attente aux portes, pics de pas à l'ordre

- **Retour d'Antoine après essai (2026-11-19)** : le passage dans les bois lui convient dans le scénario
  essayé (graine 12345 ×20, groupe de 20, village → forêt → plateau → retour). Les deux points qu'il a
  relevés ensuite (petits arrêts aux ordres répétés, dispersion du groupe) sont suivis dans **KI-82**.

- **2026-11-19, passe « déplacements de groupe »** (graine 12345 ×20, ressources Moyenne puis bois
  Très forte ; 8 Fantassins, 6 Archers, 3 Piquiers, 3 Sentinelles ; village → bois → plateau →
  village, puis trajet lointain de ~175 cases avec changement d'ordre à 8 s, puis retour).
  - **Causes établies** (profils CPU, simulation sans navigateur puis en jeu) :
    - surtout le **test de ligne droite** de `followMoveOrder` (`findBlockingObstacle`), refait par
      chaque unité à chaque sous-pas tant que la ligne vers sa destination est bloquée : l'index
      spatial (`boundsInBox`) rendait tous les obstacles du **rectangle** du segment, des milliers
      pour un trajet de 180 cases (60 % du pas d'ordre, 75 % du pas de marche) ;
    - les recherches A* (6 par pas, plafond inchangé) : chacune allouait et remplissait trois
      tableaux de 175 000 cases ;
    - au premier camp découvert, la **compilation des shaders** de ses objets (bâtiments
      `hexagons_medieval`, autres matériaux), cachés par le brouillard au lancement : images figées
      1,1 à 2,9 s (profil neuf, cache des shaders froid) ;
    - le premier ordre d'une session reste plus cher (~40 ms, compilation à la volée du
      JavaScript) : non corrigé.
  - **Corrections** : requête `boundsNearSegment` (`sim/geometry.ts`, seaux traversés par la bande
    du segment ; mêmes obstacles retenus, même premier obstacle touché : 16 500 vérifications contre
    l'ancienne version, aucun écart) pour la ligne de tir et de trajet, les falaises et le
    contournement ; A* à tampons réutilisés et tas à tableaux plats (chemins identiques) ;
    préchauffage de tous les shaders de la scène derrière l'écran de chargement
    (`Renderer.compileHiddenShaders`). **Comportement des unités inchangé** : trajectoires
    identiques à celles d'avant sur 15 trajets (3 réglages de ressources), au bit près.
  - **Mesuré en simulation** (Node, essais alternés avec le commit `965aed1`) : pas d'ordre médian
    13 → 7 ms, maximal 35 → 24 ms ; pas de marche médian 3,1 → 0,85 ms, p95 4,8 → 1,1 ms. Sur le
    trajet lointain : pic à l'ordre 29 → 17 à 20 ms.
  - **Mesuré en jeu** (Edge, Vite de développement, RTX 2070, un jeu tiers ouvert partageant la
    carte graphique ; ennemis retirés et unités invulnérables pour isoler la marche ; 3 essais
    alternés par version, profil neuf) : pas à l'ordre lointain 27 à 29 → 19 à 20 ms (image la plus
    longue 43 à 55 → 33 à 35 ms) ; retour au village 13 à 15 → 8 à 10 ms ; p95 du pas en marche
    lointaine 5 à 6 → 1,4 à 1,6 ms ; images médianes 13 à 15 → 11 à 13 ms ; gels à la découverte du
    premier camp (2 à 3 par essai, 1,1 à 2,9 s) → aucun. Réaction à l'ordre inchangée (médiane
    0,1 à 0,25 s, première unité en mouvement). Arrivées comparables. Étape « premières images »
    du lancement à froid : 24,1 à 24,2 → 22,6 à 22,8 s (le préchauffage ne l'allonge pas).
  - **Non reproduits** : l'attente de plus de 8 s dans une porte (au plus 3 s d'immobilité dans le
    village, attente normale au passage) ; une Sentinelle « bloquée » 163 s et 14 unités « sans
    réaction » vues au premier essai en jeu étaient **mortes** près d'un camp (montage d'essai
    corrigé) ; un délai de 3 s au changement d'ordre venait de la mesure à vol d'oiseau (à pied :
    0,6 s médiane, 1,0 s au plus, 2 cases de marche comprises).
  - **Reste** :
    - le premier ordre d'une session (~40 ms, image de 70 à 80 ms) ;
    - ~~un objet créé en cours de partie compile encore son shader~~ : traité le même jour (passe
      « première apparition du butin », ci-dessous) ;
    - en fin de trajet vers le centre encombré du village, une unité dont la place assignée est
      prise ou bloquée abandonne son ordre à ~1,5 case (« Impossible d'atteindre la destination »),
      dans les deux versions (1 essai sur 2 environ) : faux échec visible, non corrigé (règle du
      watchdog, à décider) ;
    - deux images isolées de ~500 ms (hors pas et hors rendu) dans 2 essais modifiés sur 5, non
      reproduites dans 2 essais instrumentés ; cause non établie ;
    - heuristique octile pour l'A* (2 à 3 fois moins de cases développées, pic à l'ordre lointain
      ~9 ms au lieu de ~20 en simulation) ; chemins de même longueur mais choisis autrement : sur 60
      trajets, une Sentinelle gênée 8 s par une autre dans un passage de forêt (`monde-naturel.mts`
      en échec), aucune avec l'heuristique actuelle. **Non retenue par Antoine** (2026-11-19, pour
      cette passe, à cause de cette attente supplémentaire) : le calcul actuel des chemins et les
      trajectoires restent inchangés.
  - Tests : `tests/sim/deplacement-groupe.mts`, `tests/game/prechauffage-jeu.cjs`.
- **2026-11-19, première apparition du butin** (même jour, demande d'Antoine).
  - **Correction d'un constat de la passe précédente** : le gel de ~1,2 s attribué alors au butin
    du montage d'essai venait en fait du **premier carreau de la Baliste** (programme compilé utilisé
    par le seul modèle `arrow_bow`, matériau à couleurs par sommet). Établi en profil neuf : un
    ennemi tué près du village par le Héros, la Baliste tire ; image figée 1,15 à 1,35 s, un seul
    nouveau programme, aucun au tir suivant.
  - **Butin, cas établi** : le premier **objet** au sol (Maraudeur, table de butin) compile le
    shader de sa pièce (matériau Toon sur un maillage NON skinné, variante absente des unités) :
    image figée 1,16 à 1,57 s, un seul nouveau programme ; le second objet, 35 à 40 ms, aucun. L'or
    au sol, les tas et le sac porté par le Héros ne compilent rien (même matériau que les tas de la
    carte, déjà préparés).
  - **Correction** (même cause, même solution) : pendant l'étape « premières images » du
    chargement, un carreau caché (`PlayerArrowView.exposeForShaderWarmup`) et une vue de butin
    cachée construite comme un vrai butin (`ItemDropViews.exposeForShaderWarmup`) sont posés le temps
    de `Renderer.compileHiddenShaders`, puis retirés. Rendu seulement : aucun tir ni butin dans la
    simulation. Apparition, aspect, position et ramassage du butin inchangés (vérifiés en test).
  - **Mesuré** (profil neuf, Vite de développement, un jeu tiers ouvert ; 2 essais alternés par
    version, Maraudeurs tués par le Héros jusqu'à deux objets au sol) : premier carreau 1 285 /
    1 153 ms → aucun programme compilé ; premier objet 1 566 / 1 156 ms → 41 / 36 ms ; second objet
    38 / 40 → 82 / 35 ms. Chargement (étape « premières images ») : 25,5 / 22,3 → 26,3 / 23,4 s,
    soit ~1 s de plus : travail **déplacé** vers le chargement (en partie absorbé par la compilation
    parallèle), contre 2,3 à 2,8 s d'images figées retirées de la partie.
  - **Limites** : d'autres objets créés en cours de partie (effets de sorts, projectiles d'unités
    ou de tours ennemies…) n'ont pas été examinés un par un ; ceux observés pendant les essais n'ont
    compilé aucun programme. Les images isolées de ~500 ms et le premier ordre coûteux restent sans
    cause établie.

- **2026-11-18 (G56)** : essai refait sur le monde le plus riche (graine 12345 ×20, bois, pierre et
  or « Très forte ») : village → bois (98 cases) → plateau → village (131 cases), tous arrivés en
  46 / 16 / 61 s, aucune unité immobile 8 s, aucune attente aux portes relevée sur ce trajet.

- **Statut** : confirmé (essai en simulation, 2026-11-18 : `tests/sim/monde-naturel.mts` et
  script ponctuel ; 4 graines à ×20, 5 trajets par graine ; 8 Fantassins, 6 Archers, 3 Piquiers,
  3 Sentinelles, effectif PROVISOIRE ; village complet avec portes automatiques).
- **Constat** :
  - en sortant du camp, une Sentinelle (rayon 0,6) reste immobile plus de 8 s dans une porte de la
    palissade (2,4 cases) pendant que le groupe passe, puis arrive (graine 12345) ;
  - le pas de simulation monte à 57–89 ms (médiane 0,6 à 1 ms, p95 7 à 13 ms) quand les 20 unités
    reçoivent leur ordre (recherches A*) ; même ordre de grandeur avant la passe (50 à 118 ms) ;
  - une fois sur 20 trajets, une unité fait un détour de ×1,6 par rapport au chemin A* du groupe
    (graine 117, bois → plateau), sans blocage.
- **Avant la passe** (même essai, carte d'avant) : 3 Sentinelles bloquées pour de bon au pied d'une
  rampe de 3 cases (graine 12345) et 3 Sentinelles arrêtées en route vers une région lointaine,
  ordre abandonné (graine 1) ; ces deux cas ont disparu avec les règles « monde naturel » (G55).
- **Suite** : à juger avec un vrai groupe en jeu ; pistes : portes plus larges ou ouverture de
  plusieurs portes pour un grand groupe, recherches A* étalées sur plusieurs pas (à mesurer).

### KI-80 — Deux tests en jeu non recalés sur G53

- **Statut** : confirmé le 2026-11-18 : mêmes échecs sur une copie propre du commit `93e05bf` (sans les
  modifications locales) et sur la branche de travail.
- **Constat** : `editeur-procedural.cjs` attend « les mêmes 4 portes, ouvertes » dans « Tester le
  scénario » (`testGates` : quatre portes fermées, posées fermées depuis G53). `placement-jeu.cjs` passe
  toutes ses vérifications puis attend 30 s le bouton de production de l'Auberge (`produceUnit`), qui
  n'existe plus depuis G53 (`TimeoutError`, dernière étape non jouée).
- **Piste** : recaler ces deux attentes (portes fermées ; production à l'Hôtel de ville). Non fait : hors
  de la passe « grand monde ».
- **Mise à jour** (2026-11-20, passe G59 : vagues en zone noire, minimap, fin de vague sans gain, Espace) :
  suite `test:game` complète sur un serveur Vite neuf, 34 OK sur 36. `placement-jeu.cjs` : mêmes échec et
  `TimeoutError` (ligne 182) ; `camp-boucle.cjs` : l'annonce de nettoyage (KI-72) et, une fois, « butin au sol
  (KI-45) » (pièce mesurée 0 × 0, intermittent déjà noté ci-dessous) : relancé seul 2 fois, seul l'échec de KI-72
  reste. `recompense-jeu.cjs` est supprimé avec la récompense de vague ; les tests qui sélectionnaient le Héros
  par Espace passent par son portrait (`tests/README.md`). Après cette suite, seuls deux commentaires de
  `render/mistClouds.ts` ont changé (validation du brouillard) ; build relancé.
- **Mise à jour** (2026-11-20, passe des retours de jeu, KI-83 et G58) : suite `test:game` complète sur un
  serveur Vite neuf, 32 OK sur 34. `placement-jeu.cjs` : mêmes échec et `TimeoutError` (ligne 182) ;
  `camp-boucle.cjs` : plus qu'un échec sur trois (KI-72, effet de la vision du Paladin). Lancés d'abord sur
  le serveur de développement resté ouvert pendant les modifications, `lisiere-brouillard-jeu.cjs` et
  `overlay-profondeur-jeu.cjs` échouaient : ils importent `/src/render/unitViews.ts` et
  `/src/render/fogOfWar.ts` sans le suffixe `?t=` que Vite ajoute aux modules invalidés, et lisent donc une
  autre instance du module (`vue: null`, matériaux « non depth-aware »). Sur le serveur neuf, OK tous deux.
  Défaut d'outillage connu, tests non modifiés.
- **Mise à jour** (2026-11-19, passe KI-82, ordres successifs et cohésion) : suite `test:game` complète,
  29 OK sur 31. `camp-boucle.cjs` : les 3 échecs de KI-72. `placement-jeu.cjs` : outre le `TimeoutError`
  final, la vérification « Villageois sélectionné : … Maison terminée » échoue. La pose est refusée
  (fantôme rouge) : le point choisi par le test (position du Villageois plus un décalage fixe) tombe sur
  la Maison que le test a posée plus tôt (3,27 / 8,63). **Même échec, mêmes positions, sur une copie du
  commit `965aed1`** et sur la copie d'avant la passe : antérieur à la passe, sans lien avec les
  déplacements. Les mises à jour ci-dessous (« toutes ses vérifications passées ») n'en faisaient pas
  état : **écart de documentation signalé ici** ; date d'apparition non recherchée, test non recalé.
- **Mise à jour** (2026-11-19, échecs intermittents de la suite complète) : causes établies et corrigées
  dans les tests, sans défaut du jeu.
  - `selection-flash-jeu.cjs` : l'échantillonnage commençait après le retour du clic Playwright ; sous
    charge (images de ~55 ms), le premier échantillon arrivait après la fin du flash (240 ms). Reproduit
    avec le processeur ralenti ×4 (CDP). L'animation était correcte (temps réel, début au clic).
  - `overlay-profondeur-jeu.cjs` : pose du Héros non maîtrisée (clip de déplacement figé, jambe en avant,
    après la téléportation), donc plus ou moins d'anneau caché par ses jambes devant le bâtiment ; échec
    4 fois sur 4 avec le lanceur avant la stabilisation, 3 réussites sur 3 après (217 à 219 pixels).
  - Conditions : pendant ces vérifications, un jeu tiers ouvert partageait la carte graphique (images de
    50 à 65 ms au lieu de 5 à 18 ms) ; les deux tests passent 3 fois sur 3 dans ces conditions.
  - Observation non tranchée : sous cette charge, la première image après le clic sur l'Hôtel de ville
    arrive 120 à 200 ms après le clic (une partie du flash d'inspection n'est pas affichée) ; sans charge,
    12 à 17 ms. Cause non recherchée.
  - Détail et vérifications : `tests/README.md`.
  - Suite complète ensuite : 28 OK sur 30 ; `placement-jeu.cjs` (KI-80) et `camp-boucle.cjs` (KI-72) comme avant,
    plus, une fois, « butin au sol (KI-45) » de `camp-boucle.cjs` (pièce mesurée 0 × 0, modèle probablement pas
    encore chargé) ; OK 2 fois sur 2 relancé seul. Non diagnostiqué.
  - Suite complète après la préparation à la demande (2026-11-19, serveur neuf) : 27 OK sur 30 ;
    `camp-boucle.cjs` (3 échecs de KI-72) et `placement-jeu.cjs` (KI-80) comme avant ; `ergonomie-jeu.cjs`
    a de nouveau échoué une fois (icônes du sac : 3 distinctes sur 20, comme le 2026-11-18), OK 2 fois sur 2
    relancé seul : instabilité toujours **non expliquée**.
- **Mise à jour** (2026-11-18, passe « richesse du monde », G56) : suite `test:game` complète, 25 OK sur 29.
  `placement-jeu.cjs` (même `TimeoutError`) et `camp-boucle.cjs` (3 échecs de KI-72) inchangés.
  `mist-clouds-fog-jeu.cjs` échouait sur ses points fixes, passés dans un bois (cimes devant les nappes) :
  recalé (graine 26, points choisis par une règle), OK ensuite 3 fois. `ergonomie-jeu.cjs` a échoué une fois
  dans la suite complète (icônes du sac : 3 distinctes sur 20) et passe relancé seul : instabilité **non
  expliquée**, à surveiller. Recalés aussi : `editeur-procedural.cjs`, `townhall-face-jeu.cjs`,
  `tests/sim/noyau-depart.mts`.
- **Mise à jour** (2026-11-18, passe « monde naturel ») : `placement-jeu.cjs` échoue toujours au même
  endroit (bouton de production de l'Auberge, `TimeoutError` ligne 182), toutes ses vérifications
  passées avant ; `camp-boucle.cjs` garde ses 3 échecs de KI-72 (mêmes échecs sur la copie d'avant la
  passe). Recalés pour la nouvelle géographie (G55) : `mist-clearance-jeu.cjs` (point lointain sur sol
  dégagé) et `townhall-face-jeu.cjs` (graines des 4 rotations) ; `tests/sim/noyau-depart.mts` (arbres
  et camps de référence).
- **Mise à jour** (2026-11-18, passe « aperçu ») : `editeur-procedural.cjs` **recalé** sur G53 (règle
  validée) : il attend désormais les 4 portes du camp de départ posées fermées en mode automatique
  (`open` et `locked` faux), comme `depart-jeu` ; ancienne attente : 4 portes ouvertes. Le reste du
  test passe sans changement. `placement-jeu.cjs` n'est pas recalé (hors de la passe).

### KI-79 — Éditeur : taille du monde ignorée

- **Statut** : confirmé (lecture du code), hors de l'essai ; **en partie traité le 2026-11-18**.
- **Constat** : « Générer » dans l'éditeur appelle `generateSurvivalMap(seed)` (taille de
  référence) ; le sérialiseur ne relit ni n'écrit `generator.area`.
- **Traité** : **Aperçu survie** (`EDITOR.md` §1 ter) : toute graine et tout multiplicateur de
  surface (1 à 32), monde exact de la partie, **lecture seule** ; le sérialiseur garde
  `generator.area` (> 1) au chargement.
- **Non traité** : éditer ou enregistrer un grand monde (« Générer » reste à 96 × 96 ; l'éditeur
  dessine un maillage par décor, ~38 000 à ×20) ; feux de camp et lumières des portes absents de
  l'aperçu ; petits tas en disques.

### KI-77 — Barres HTML de combat visibles devant ou à travers un bâtiment

- **Statut** : Confirmé (2026-11-08, observé pendant le Graphic Lab « Mist
  Clouds »). Problème préexistant et séparé des repères 3D ; **parking**
  (`ROADMAP.md` §7).
- **Constat** : les barres de vie, de mana et de file de production sont des
  éléments HTML projetés en coordonnées d'écran, sans aucun test de
  profondeur contre la scène. Quand une unité ou un bâtiment est caché par
  un bâtiment plus proche de la caméra, sa barre reste dessinée par-dessus.
- **Périmètre** : les repères rendus dans la scène (plaque de placement,
  anneaux de sélection et de dépôt, marqueurs de ralliement) sont, eux,
  testés contre la DepthTexture de la passe du brouillard depuis le
  2026-11-08 (`DESIGN_DECISIONS.md` A6, `tests/game/overlay-profondeur-jeu.cjs`).
  Les barres HTML ne sont pas concernées par ce correctif : décision
  explicite de ne rien y changer pour l'instant.
- **Piste** : masquer ou atténuer une barre dont le point d'ancrage est
  occulté (lecture ponctuelle de la profondeur, ou test contre les emprises
  des bâtiments en espace écran), à juger contre le coût et la lisibilité.
