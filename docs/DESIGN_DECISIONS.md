# Décisions de design

Ce document répond à une question :

> Quelles décisions importantes ont été prises au cours du développement,
> pourquoi, et quel est leur statut aujourd'hui ?

Il sert à éviter qu'un développeur ou un agent **répète une ancienne
direction** ou **prenne une ancienne intention pour une règle actuelle**.

**Règles de lecture**

- **Le code fait foi pour l'état actuel.** L'archive
  `docs/archive/CLAUDE_LEGACY_2026.md` sert seulement à comprendre le
  « pourquoi ».
- Une ancienne intention n'est **jamais** une décision actuelle par défaut
  (voir « Anciennes intentions non actées »).
- Pas de dates précises : seul l'ordre des événements est indiqué, quand il
  est sûr.
- Ce n'est pas une chronologie exhaustive. Les réglages d'équilibrage isolés
  n'ont pas de fiche.

Documents liés : `CURRENT_STATE.md` (état actuel), `GAME_DESIGN.md` (vision et
principes), `ROADMAP.md` (chantiers), `ARCHITECTURE.md` (organisation du
code).

## Statuts

| Statut | Signification |
|---|---|
| **Active** | Décision encore cohérente avec le jeu et la vision actuels |
| **Remplacée / abandonnée** | Ancienne décision volontairement remplacée par autre chose |
| **Historique** | Utile pour comprendre le projet, mais ce n'est pas une règle actuelle |
| **Ouverte** | Arbitrage identifié, mais pas encore tranché |

Une fiche peut porter deux statuts quand une décision a deux volets, par
exemple un ancien choix remplacé par un nouveau qui, lui, est actif.

## Format d'une fiche

- **Statut**
- **Contexte** : le problème de départ.
- **Décision** : ce qui a été choisi.
- **Raison connue** : seulement ce que l'archive établit ; sinon, la raison est
  marquée comme non documentée.
- **Aujourd'hui** : l'état actuel, vérifié dans le code ou dans
  `CURRENT_STATE.md`.
- **À ne pas faire** : quand une réintroduction automatique serait une erreur.
- **Sources** : où lire l'historique, où vérifier l'état actuel.

## Index

| # | Décision | Statut |
|---|---|---|
| A1 | Unités : des boîtes aux modèles riggés | Remplacée (boîtes) / Active (modèles riggés) |
| A2 | Décor : du procédural aux assets importés | Remplacée |
| A3 | Rendu instancié des unités retiré | Historique |
| A4 | Retour d'impact : flash conservé, recul retiré | Active (flash) / Remplacée (recul) |
| A5 | Graphic Lab « ancrage et lumière » clos : contact map, Ground Mist liée au brouillard en soft intersection, deux sources chaudes, lumière dans la brume ; `shadow` non retenu | Active (2026-11-07, valeurs provisoires) |
| A6 | Graphic Lab « Mist Clouds » clos : nappes aériennes en espace monde dans la passe du brouillard, densité pilotée par la grille du brouillard de guerre (clair, brume forte, noir), calcul half-res, repères gameplay depth-aware, feu de camp et torches réels ; relief interne, poche centrée sur le camp et masque unités non retenus. Complément 2026-11-08 : clairière esthétique des bâtiments construits (niveau cible 0,08 sous le niveau visible ; palissades et portes exclues), feu de camp recentré sous le clocher. Complément 2026-11-28 : air clair dans l'enceinte du camp (aucune brume dedans, bande claire puis retour progressif au-dehors, sur le tracé du mur) | Active (2026-11-08) ; complément du 2026-11-28 **demandé par Antoine**, valeurs provisoires |
| B1 | Retrait du Cavalier léger | Remplacée (cavalerie revenue, G8) |
| B2 | PV et dégâts stockés ×10, affichés en pips | Active |
| B3 | La case comme unité de mesure | Active |
| B4 | Identité du combat automatique | Historique (intention d'origine) / Ouverte (évolution) |
| B5 | Début de bataille défensif pour le joueur | Active |
| B6 | Vagues ennemies en mini-groupes | Active (mécanique) / Ouverte (courbe des vagues tardives) |
| B7 | Oracle, soutien soigneur de l'Église | Active (rôle, Église, 15 or, soin en fin d'incantation) / Ouverte (autres valeurs, apparence) |
| B8 | Piquier, recrue de base de la Caserne | Active (rôle, Caserne Niv. 1 / Fantassin Niv. 2, production) / Ouverte (valeurs) |
| B9 | Vengeur, combattant à deux épées de l'Église | Active (rôle, Église, deux épées) / Ouverte (valeurs, animations) |
| B10 | Ordre de déplacement prioritaire sur l'attaque de base, élan opt-in | Active (règle) / Ouverte (élan des unités existantes) |
| C1 | Grand arbre de talents abandonné | Remplacée |
| C2 | Exclusivités dans l'arbre de talents | Remplacée (fondateurs) / Active (talents frères) |
| C3 | Attribution des points de talent | Active (forme actuelle) / Remplacée (formes antérieures) |
| C4 | Déblocage d'une unité en battant cet ennemi | Retirée (2026-11-05, G41) |
| D1 | Bâtiments gameplay achetés plutôt qu'accordés par un talent | Active |
| D2 | Bâtiments gameplay et bâtiments décoratifs distincts | Active |
| D3 | Placement obligatoire de la tour en début de run | Remplacée (Baliste définie par la carte) |
| D4 | Sauvegarde d'une run en cours | Ouverte |
| D5 | Or monnaie unique, Runes supprimées, améliorations achetées à la Forge | Active (Or monnaie, améliorations propres à la run) / Remplacée par G41 (niveau de production des unités, surcoût de recrutement, écran de la Forge) |
| D6 | Améliorations de la Mine et de la Caserne propres à chaque bâtiment | Active (Mine, Tour) / Remplacée par G41 pour les producteurs (niveau par type, global à la run) ; Église sans amélioration |
| D7 | Départ de run, population et bâtiments de recrutement | Active |
| D8 | Murailles du joueur (Wall V1) | Abandonnée le 2026-11-02, remplacée par G23 |
| E1 | Manipulation directe pendant le placement | Remplacée (placement retiré, G40) / Active (gestes RTS directs en jeu et dans l'éditeur) |
| E2 | Collision des décors : emprise rectangulaire, props traversables | Remplacée (décors bloquants) / Active (emprise rectangulaire des obstacles) |
| E3 | Rotation des décors dans l'éditeur | Remplacée (W/E) / Active (anneau et Ctrl+molette) |
| E4 | Agrandissement progressif de la carte | Retirée du code (2026-11-04, G40) ; runs longues toujours Ouvertes |
| E5 | Territoire par cases, couche séparée du terrain | Active (territoire de la carte) / Ouverte (territoire de run) |
| E6 | Aspect des décors fixé par leur position | Active |
| E7 | Relief 2.5D : falaises infranchissables, pentes, combat 2D | Active (prototype) / Ouverte (avantage de hauteur, ligne de vue, grande carte) |
| E8 | Décors purement visuels, traversables, adaptatifs au relief | Active / Remplacée pour les arbres (G11) |
| F1 | Intégration audio mise en pause après expérimentation | Historique / Ouverte |
| G11 | Arbres bloquants, ressources rares, vagues reliées au camp, Mine toutes les 60 s | Active (valeurs provisoires) |
| G23 | Palissade V2 : murs géométriques A → B, sans grille | Active (valeurs provisoires) |
| G24 | VFX de montée de niveau du Héros | Active (provisoire, remplaçable) |
| G25 | Or monnaie, Forge = outils, gisements bloquants | Active (valeurs provisoires) |
| G26 | Maison A/B, Sanctuaire, Écurie | Active (valeurs provisoires) |
| G27 | Éditeur : maps authored, procédurales et hybrides | Direction active (génération faite ; mode définitif Ouvert) |
| G28 | Auberge et Villageois : première unité économique | Active (valeurs provisoires ; transport rétabli par G32, modèle dédié) |
| G29 | Tourbillon du Paladin (prototype) | Active (valeurs et VFX provisoires) / Amendée par G42 (10 frappes de 35 %, lancé sans interrompre le déplacement, flash par cible) |
| G30 | Stock direct : bois et pierre comme l'or | Remplacée le jour même (G32) |
| G32 | Cargo économique : inventaire RPG ≠ sac de ressources ; or de gisement = cargo, or de butin = monnaie | Active (valeurs provisoires ; amendée par G33) |
| G33 | Points de collecte spécialisés : Scierie = bois, Camp de mineur = pierre + or extrait, Baliste universelle de départ ; inventaire RPG sans ressource (KI-63) | Active (valeurs provisoires ; rôle de la Baliste à revoir) |
| G31 | Caméra de jeu verrouillée sur le Héros | Retirée (essai d'un jour, retour à la vue RTS libre) |
| G34 | Éditeur de Survie : camp = objet sémantique authorable avec niveau, Départ Survie explicite, validation | Active (valeurs provisoires) |
| G35 | Dépôt des ressources instantané au contact du point de collecte | Active |
| G36 | Vitesse de déplacement ×1,4 pour toutes les unités mobiles (multiplicateur central) | Active (valeur provisoire) |
| G37 | Bois et pierre récoltables dès le départ ; l'or aussi depuis G41 | Active (tranchée le 2026-11-05 : or libre) |
| G38 | Départ Survie = petit camp joueur préconstruit (preset dérivé), enceinte arrondie | Active (valeurs provisoires) |
| G39 | Générateur : gisements avant la mise en forme des forêts, aucun passage d'une case (KI-65) | Active |
| G40 | Passe de modernisation 1 : retrait du legacy de la boucle en manches (placement, Boutique, parchemins, fin de manche, agrandissement, quota par manche, 4 talents), tests dans le dépôt | Active (2026-11-04) |
| G41 | Passe de modernisation 2 : Forge = technologies militaires globales, améliorations d'unité = bâtiment producteur (rétroactives), recherches en temps réel par la file, Baliste depuis sa fiche, or libre, plus de pas d'ouverture ni de déblocage par victoire, plus de soin de l'armée | Active (2026-11-05, valeurs provisoires) |
| G42 | Passe gameplay : Villageois autonomes (idle > 1 s, ressource la moins travaillée), Tourbillon compatible avec le déplacement (10 tics / 5 s, 35 %, flash par tic), or de butin ramassé au contact du Héros, Porte de palissade refaite (sans arche, deux vrais vantaux), pierre + or garantis dans le camp de départ | Active (2026-11-05, valeurs provisoires) / Amendée par G43 (sources visibles seulement, récolte au contact, quantités 75 / 250 / 250, bosquet garanti) |
| G43 | Passe corrective après l'autonomie : autonomie limitée aux ressources visibles, récolte au contact visuellement crédible, Villageois regardant sa source, animation worker descendante (plus d'estoc), arbre = 75 bois, gisements = 250 pierre / 250 or, camp de départ = bosquet garanti d'au moins 6 arbres + pierre + or | Active (2026-11-05, valeurs provisoires) |
| G44 | Passe économie : cargo Villageois 10, temps par unité par ressource (bois 2 s, pierre 2,5 s, or 3 s), Héros ×1,25 plus lent, cadence visuelle depuis les données ; Mine et coûts inchangés | Active (2026-11-05, valeurs provisoires) |
| G45 | Coûts des bâtiments et technologies recalés autour d'un cargo Villageois de 10 (Maison 10 bois sans or, économique 1 à 2 cargaisons, militaire 2 à 4, avancé 3 à 6 ; bois léger / pierre lourd / mixte militaire) ; Mine 10 bois + 5 pierre ; Palissade inchangée | Active (2026-11-05, valeurs provisoires) |
| G46 | XP du Héros à 12 cases ; camp de départ de rayon 15 ; 2 gisements d'or visibles au départ ; Villageois constructeurs ; Maj = pose répétée ; double-clic = bâtiments du même type visibles ; DamageType physique / magique (Tourbillon physique) ; banque d'items curated (2 par emplacement, niveaux, tank / physique / magique) ; fin de vague = choix entre 2 items du niveau de la vague ; +5 or de vague supprimé | Active (2026-11-05, valeurs provisoires) ; **récompense de fin de vague retirée le 2026-11-20 (G59)** |
| G47 | Loot portable + slot vide = auto-équipement ; clic droit inventaire = équiper / déséquiper ; une icône par EquipmentSlot ; Héros désélectionnable, HUD RPG indépendant de la sélection RTS ; ProductionOrders affiche une barre commune à celle des actions ; bâtiment producteur + clic droit terrain = ralliement ; DamageType reste physical / magic, DamageSchool magique ; effet d'arme = toutes les N attaques réussies, K déclenchements déterministes ; Feu à chaque coup devient N = 1 / K = 1 / fire | Active (2026-11-05, valeurs provisoires) |
| G48 | Map, navigation et génération restent en grille ; placement joueur des bâtiments continu ; navigation dérivée de l'empreinte continue ; rotation par pas de 15° ; fin d'un chantier : le constructeur cherche un autre chantier allié proche ; camp de départ à 4 portes ouvertes, une par côté ; mort du Héros : VFX blanc héroïque montant vers le ciel | Active (2026-11-06, valeurs provisoires) |
| G49 | Aucune unité ne reste indéfiniment dans une boucle de navigation : point de travail verrouillé, watchdog (1,5 s, 0,2 case ; premier blocage : récupération, second : abandon), A* limité ; rejet sans recherche d'une destination sans route | Active (2026-11-06, valeurs provisoires) |
| G50 | Hôtel de ville central préconstruit, Baliste dans le noyau (défaite inchangée) ; Maison +5 ; producteurs A Z E R ; stands de récolte réservés ; Héros seul : portrait + nom ; tas / 2 | Active (2026-11-06, valeurs provisoires) / Ouverte (bâtiment principal de défaite) |
| G51 | Portes automatiques : un allié qui approche ouvre, sinon un hostile proche ferme | Active (2026-11-06, valeurs provisoires) |
| G52 | Finalisation : Baliste portée 22,6 ; surplus manuel reporté aussitôt sur une source voisine du même type ; caméra de Survie à 28 ; Hôtel de ville de trois-quarts (27°) ; portes sans boutons | Active (2026-11-06, valeurs provisoires) |
| G53 | Passe gameplay du 2026-11-08 : Hôtel de ville dépôt universel et producteur du Villageois (la Baliste n'est plus un dépôt, l'Auberge ne produit plus) ; réparation au clic droit par Héros et Villageois (`canRepair`) ; pulse jaune des ordres manuels ; défense locale des bâtiments (22 cases, jamais un ordre manuel) ; portes posées fermées, AUTO ou verrouillée fermée | Active (2026-11-08, valeurs provisoires) |
| G54 | Version fenêtre Windows (Tauri 2) et confinement du curseur pendant une partie | Active (2026-11-14) ; version Windows **reportée** le même jour, développement dans le navigateur ; choix de la passe à valider à la reprise |
| G55 | Grand monde : `?worldArea=20`, ~20 fois la surface de la carte procédurale, camp de départ inchangé, monde à découvrir sous le brouillard ; aperçu en lecture seule dans l'éditeur ; règles de génération « monde naturel » (relief en massifs, forêts à plusieurs densités, couloirs, gisements partout) | Active (2026-11-18), partiellement validée : **×20 format standard des nouveaux mondes de Survie depuis le 2026-11-19** (adresse normale du jeu, aperçu de l'éditeur ; `?worldArea=1` reste possible) ; taille ×20, ressenti des déplacements et aperçu de survie de l'éditeur validés par Antoine ; ressources réglées par les curseurs validés de G56 ; couloirs en bonne voie (travail à poursuivre) ; relief, passages et camps lointains PROVISOIRES, à affiner ; équilibrage des camps à examiner |
| G56 | Richesse du monde : trois réglages indépendants (bois, pierre, or) à cinq paliers, dans l'aperçu de l'éditeur et le lien de partie ; pierre « Moyenne » nettement allégée | Active (2026-11-18) : paliers et coefficients validés par Antoine après essai dans l'aperçu, valeurs de référence ; équilibrage économique d'une partie complète à évaluer |
| G57 | Cohésion souple des déplacements communs : les unités qui reçoivent ensemble un ordre de déplacement voyagent à l'allure de la plus lente, referment les trous de la colonne et n'attendent pas indéfiniment un retardataire | Active (2026-11-19), demandée par Antoine ; **règles et valeurs PROVISOIRES, ressenti à valider** ; regroupement en bloc après un passage étroit : **Ouverte** |
| G58 | Retours de jeu du 2026-11-20 : vision du Paladin × 1,30 (11,7 cases), touche B pour Construire, surbrillance du survol pour les touches tenues et les sorts actifs, carte du Paladin allégée | Active (2026-11-20), demandée par Antoine ; ressenti à valider |
| G59 | Vagues créées seulement sur des cases jamais explorées ; minimap (première version) ; plus aucun gain de fin de vague ; Espace centre sur l'Hôtel de ville | Active (2026-11-20), demandée par Antoine ; choix de la passe PROVISOIRES ; **Ouverte** : vagues quand toute la carte est explorée, points de talent au record de vague, cadrage de la minimap |
| G85 | Bâtiments d'atelier, **en aperçu** : premiers bâtiments faits de nos propres pièces générées, dans l'esprit de la palissade (Hôtel de ville bâti autour du feu, Maison aux niveaux 1 et 2, Auberge, Baliste) ; camp de départ `village` (Hôtel de ville au centre, sur le foyer) ; Atelier de bâtiments (pièces de départ, poignées, grille aimantée, annuler / rétablir, niveaux visuels 1 à 10, ancres, import / export JSON versionné, essai dans le camp) ; **reprise du même jour** : niveau 1 « rudimentaire, solide, déjà habitable » (épaisseurs de la palissade, Maison couverte de planches, halle à auvent bas, raccords de l'Auberge, socle de la Baliste), kit porté à quinze formes ; **le soir, forum de l'Hôtel de ville validé par Antoine** (son modèle 7 × 7 en U, dix niveaux) intégré : emprise réelle 7 × 7, cour praticable entre trois murs de collision, dépôt et sortie des recrues dans la cour, chemins raccordés à l'ancre d'entrée, matière « Toile de faction » (format en version 3) ; **puis le forum et sa Maison validée (307 pièces) dans le jeu ordinaire**, modèle choisi par type de bâtiment, camp `village` dans le monde de référence ; **la nuit suivante, son Auberge validée (344 pièces, 3 × 3) aussi, puis la palissade et sa porte validées (dix niveaux chacune) sur toutes les pièces de mur** (enceinte, lignes et portes du joueur ; adaptation à la longueur, onglets, battants articulés ; gonds du N1 corrigés : les battants ouverts s'appuient sur leurs poteaux), **puis sa Caserne validée (454 pièces), passée de 3 × 3 à 4 × 4, recrues sorties par l'entrée du modèle** | **Demandé par Antoine** (2026-11-28, passe autonome, puis reprise l'après-midi après son essai de l'outil, puis intégration de son forum le soir, puis passage du forum et de la Maison en survie normale, puis de l'Auberge la nuit suivante, puis de la palissade et de sa porte, puis de la Caserne en 4 × 4) ; **règle d'Antoine** : un modèle validé remplace l'ancien de son type en survie normale dans la même livraison (`CLAUDE.md` §9) ; Baliste en dix niveaux **validée par Antoine** et passée en survie normale (2026-11-30, KI-146) ; silhouettes, matières, camp `village` et Hôtel de ville au centre : **à juger** ; forum : dessin **validé par Antoine**, collisions, points de dépôt et de sortie, feu sans collision : **à juger** ; Auberge : orientation à la caméra de départ (comptoir caché sur la graine 5 en prairie) **à juger** (KI-129) ; palissade et porte : limites de l'adaptation **à juger** (KI-130) ; Caserne : emprise 4 × 4 **décidée par Antoine**, fantôme et sortie en rotation **à juger** (KI-131) ; Camp d'archerie (le Guet du Chêne) : emprise 4 × 4 **décidée par Antoine**, rayon 2,0, visuel relié au rang N1 → N2 du type (**demandé**) ; Scierie et Camp de mineurs validés (3 × 3) et rangs N1 → N10 de la Scierie et du Camp de mineur, +20 % par rang aux dépôts de leurs ressources, prix linéaire (**décidés par Antoine**, valeurs PROVISOIRES) ; Forge validée (2 × 2) et son rang N1 → N10, +35 % de vitesse des améliorations et des recherches par rang (**décidés par Antoine**, 29/11), tarif d'essai repris du Camp de mineur (PROVISOIRE) ; Écurie validée (4 × 4) et son rang N1 → N10, +5 % de vitesse de déplacement par rang pour toutes les unités du joueur, ancien bonus des Cavaliers retiré (**décidés par Antoine**, 29/11), tarif prolongeant le N2 (PROVISOIRE) ; rangs N1 → N10 de la Maison, de l'Hôtel de ville, de l'Auberge et des murs, +15 % de PV par rang pour tous les bâtiments à rang, sections « Amélioration du bâtiment » et « Recherches » (**décidés par Antoine**, 30/11), tarifs PROVISOIRES ; lien entre niveau visuel et niveau de jeu, valeurs, coûts, règles de progression : **Ouverts** (Antoine les définira) ; niveaux des unités : **proposition** seulement (`ROADMAP.md`) |
| G84 | Chantier graphique intégré dans le jeu : monde de référence (relief selon la graine, grandes parois rehaussées, grand camp et place du village, transitions de biomes, cascade), hauteur du relief × 2,2, préréglage de rendu « Référence » du build 4197 (eau, sols, herbe × 10, feu, palissades, pieux inclinés), chemins de terre battue ocre, écume de la cascade bornée à l'eau ; anciennes variantes à l'historique d'essai (`?essai`), monde d'avant par `?monde=` | **Intégration décidée par Antoine** (2026-11-27, passe autonome) ; conséquences de jeu du grand camp **à juger** (Baliste et portes, vision, enceinte de 60 pièces) ; chemins repris trois fois le 2026-11-27 (au matin : terre lisse, touffes de bord ; l'après-midi : rapprochés d'une maquette d'Antoine, cœur clair, liseré, contour lisse, **contours appréciés** ; le soir : teinte brun beige **choisie par Antoine** posée partout, lignes de passage **à confirmer**) : **à juger** ; brume dans le camp **tranchée par Antoine** le 2026-11-28 (air clair dans l'enceinte, courte bande claire puis retour progressif sur le tracé du mur ; valeurs provisoires, **à juger**) ; couronne sombre du lancement élargie à 43 cases, à l'affichage seulement (2026-11-28, **demandée par Antoine**, provisoire) ; place ronde et herbe, écarts restants avec cette maquette : **ouverts** ; portée des pieux, gués et rivières près des parois **laissés inchangés, ouverts** |
| G83 | Éditeur de terrain (22 matières en quatre familles, cartes et aperçu agrandi, pinceau de 1 à 16 cases à bord net ou naturel, récentes, pipette, gué) ; sol G79 officiel de la Survie ; biomes (cinq, choix manuel ou automatique par graine) ; refonte de la génération de l'eau (lacs, rivières, fleuves, gués, connexité) ; nouveau rendu de l'eau ; panneau d'essai G83 | Demandé par Antoine (2026-11-24, passe autonome) ; 22 matières **validées** ; G79 officiel **décidé par Antoine** ; tout le reste **PROVISOIRE, à juger ensemble** (liste des réglages dans la section G83) |
| G82 | Les 18 sols G80 et l'herbe d'essai G79 dans l'outil Surface (sections Herbe, Terre et herbe, Sable et herbe), rendus avec leur propre texture ; carte de contrôle ; sol G79 prolongé autour du camp ; famille « Motif G79 » (M1 à M3) dans l'essai ; biomes par graine : proposition | Demandé par Antoine (2026-11-24) ; palette **validée** (les 18 sols) ; bande G79 et motif : **à juger** (PROVISOIRES) ; motifs à ajouter à l'éditeur : **choix d'Antoine** ; biomes : **à décider** (rien d'implémenté) |
| G80 | Gamme de sols : 18 prototypes (herbes H1 à H6, herbes terreuses T1 à T6, herbes sableuses et sables S1 à S6), essai `?matieres=gamme` avec sélecteur sans rechargement (nuit et jour), planches comparées au témoin G79 | Demandé par Antoine (2026-11-24) ; les 18 sols **validés par Antoine** (G82) et ajoutés à la palette de l'éditeur ; panneau d'essai gardé |
| G81 | Éclairage des portes de palissade stable en mouvement : réservoir de 4 lumières de portes (2 avant), choisies selon le cadre ; brume éclairée par 8 sources (4 avant) | Demandé par Antoine (2026-11-24) ; cause mesurée, correctif vérifié en mouvement ; ressenti **à juger** ; coût mesuré PC chargé (environ +0,1 ms de GPU par image), **à confirmer** PC libre ; au-delà de 4 portes utiles à la fois (KI-104) : **Ouverte** |
| G79 | Fenêtres de nuit allumées sur toute la vitre ; Auberge agrandie ×1,5 (3 × 3) et Auberge de départ décalée de 2 cases vers l'est pour dégager le feu de camp | Demandés par Antoine (2026-11-24) ; aspect et valeurs **à juger** (PROVISOIRES) ; parvis de l'Auberge raccordé par l'agrandissement, sans tronçon ; feu de camp dans les autres rotations du camp (rotation 2 : flamme cachée par la tour de la Baliste ; rotations 1 et 3 : une Maison devant le feu, flamme visible de justesse, calcul non vérifié en jeu) : **Ouverte** |
| G78 | Essai de la terre des chemins et des parvis (`matieres=terre`, F7 : terre mate / terre G77) ; fenêtres de la tour de la Baliste allumées en mode nuit | Herbe d'essai et tracé G77 appréciés par Antoine (2026-11-23), gardés comme référence ; terre G77 refusée ; terre mate et fenêtres de la tour : **à juger** ; extension aux ouvertures identiques (Tour, Caserne, Camp d'archerie) : **Ouverte** ; raccord des parvis au chemin (défaut G77, KI-102) : correctif proposé, **à décider** (Auberge : raccordée en G79 par son agrandissement ; Maisons : à décider) |
| G77 | Sol G76 retiré ; chemins du village corrigés (forme continue, largeur régulière, abords compacts, habillage continu de nuit) ; essai limité de matières (`matieres=demo`, F7) | Retrait : demandé par Antoine (2026-11-29) ; chemins et matières : **à juger** sur captures et à l'essai avant toute généralisation |
| G76 | Éclairage du Sous-bois de nuit validé ; matière des sols (facettes, usure, détails) et fenêtres allumées en mode nuit | Éclairage : **validé par Antoine** (2026-11-28) ; fenêtres : à juger ; sols : **refusés, retirés (G77)** ; mode nuit toujours d'essai (`?ambiance=sousbois-nuit`) |
| G75 | Sous-bois crépusculaire retenu comme base de travail ; variante d'essai Sous-bois de nuit (nuit fixe, `?ambiance=sousbois-nuit`) | Active (2026-11-27), décision d'Antoine pour la base ; **rendu final non validé** ; nuit fixe d'essai, sans effet de jeu ; cycle jour/nuit : chantier distinct |
| G74 | Ambiances sombres abouties (Sous-bois crépusculaire, Terres cendrées) : système commun de palettes, sols, végétation, minimap, foyers chauds | Propositions à l'essai (2026-11-26), demandées par Antoine ; **aucune retenue** : choix artistique **ouvert**, rendu actuel conservé comme référence |
| G73 | Recherche des Pieux défensifs portée par la ville (globale à la partie, hors de toute file) ; rochers des gisements posés droit avec deux bouts de collision ; franchissement des points de passage revu (KI-98) | Active (2026-11-25), demandée par Antoine ; recherche de la ville **validée** (continue sans Hôtel de ville ; lancement depuis les murs, consultation et annulation aussi à l'Hôtel de ville) ; plusieurs recherches globales simultanées : **ouvert** ; coût, durée et dégâts des pieux toujours PROVISOIRES ; ressenti des passages et aspect des gisements à juger en partie |
| G72 | Arbre 250 bois, buisson 350 nourriture ; gisements agrandis de 30 % ; amélioration « Pieux défensifs » (palissades et portes, 4 dégâts par seconde au contact) ; deux propositions d'ambiance sombre à l'essai | Active (2026-11-24), demandée par Antoine ; coûts, délais, dégâts PROVISOIRES ; direction artistique **ouverte** (deux propositions, aucune retenue) |
| G71 | Réserves des gisements (pierre 3 500, or 5 000) et petits gisements (1 500 / 2 500, une case, un tiers des emplacements hors du camp) ; défilement de la caméra lissé ; contenu de la minimap redessiné (carte tactique) | Active (2026-11-24), demandée par Antoine ; répartition, réglages de lissage et dessin PROVISOIRES ; caméra et minimap **à juger en partie** |
| G70 | Fin des anciens ramassages : plus de butin de baril ni d'or de camp nettoyé, mécanisme des tas au sol supprimé ; talent « Butin de guerre » retiré et remboursé | Active (2026-11-23), décision d'Antoine ; remplace les exceptions de G69 ; aucune compensation ; effet sur l'économie à juger en partie |
| G69 | Or lâché par les ennemis et petits tas de bois et de pierre de la carte retirés, sans compensation | Active (2026-11-23), décision d'Antoine (ramassages peu agréables) ; effet sur l'économie à juger en partie ; exceptions (barils, or des camps) et talent « Butin de guerre » tranchés par G70 |
| G68 | Chemins de terre battue du village (place autour de l'Hôtel de ville, un chemin vers chaque porte de l'enceinte initiale), habillage déterministe ; marqueur de déplacement au dessin des anneaux ; anneaux continus en vue éloignée | Active (2026-11-23), demandée par Antoine ; chemins **purement visuels** (aucune règle) ; valeurs du tracé et de l'animation **provisoires** |
| G67 | HUD V1 de la partie : bandeau supérieur (ville, vague et annonces, économie), bloc Héros en bas à gauche (cartes, sorts, inventaire), fiche contextuelle illustrée à droite, barre Construire en tuiles en bas au centre, minimap ; dépôts automatiques silencieux. Finition (2026-11-23) : minimap ronde avec zoom et alertes, quatre emplacements de sorts (trois classiques et un ultime), médaillon corrigé, vague sans pictogramme | Active (2026-11-22, finition le 2026-11-23), demandée par Antoine d'après sa capture de référence ; **direction générale et panneau Construire appréciés** par Antoine (2026-11-23) ; réglages de zoom et d'alerte **provisoires**, à juger à l'essai |
| G66 | Ralliement d'un producteur sur une ressource (le Villageois sort avec un ordre de récolte) ; style commun des anneaux au sol (sélection, survol, cible d'ordre), plus d'anneau au dépôt automatique ; orientation des unités qui frappent un bâtiment ; passe visuelle des buissons de baies, des gisements d'or et des icônes de ressources | Active (2026-11-23), demandée par Antoine ; rendu présenté pour G66 **validé par Antoine** (« cela rend très bien », 2026-11-23) ; règles du ralliement, du clic droit et du dépôt tranchées par Antoine le 2026-11-23 |
| G65 | Échelle des statistiques de combat : Homme d'armes 120 PV et 8 dégâts (5 et 1 avant), PV ×24 et dégâts ×8 en relatif, soins et boucliers comme les dégâts, bâtiments et murs comme les PV, convention ×10 conservée | Active (2026-11-22), demandée par Antoine ; **grille PROVISOIRE** (duels, scénarios et trois premières vagues sans joueur mesurés, aucune partie complète) ; rythme des combats, Baliste, Tourbillon, réparation : **Ouvertes** |
| G64 | Nourriture : ressource commune payée à la commande (recrutement de toutes les unités, quelques améliorations), 200 au départ, buissons de baies finis récoltés par les mécanismes existants, première grille de coûts | Active (2026-11-22), demandée par Antoine ; **version acceptée pour poursuivre** ; valeurs PROVISOIRES, équilibrage d'une partie complète **ouvert** |
| G63 | Départ sans Héros, Paladin recruté à l'Auberge (plusieurs possibles), expérience et niveau de la VILLE partagés par tous les Héros, interface multi-Héros (Héros actif), niveau de ville requis par bâtiment (1 partout) | Active (2026-11-21), demandée par Antoine ; coûts et choix de la passe PROVISOIRES, économie non équilibrée sur une partie complète ; « Tester le scénario » : **Ouverte** ; unicité des Héros tranchée le 2026-12-05 (un seul Héros) |
| G62 | Construction, placement et vision : reprise d'un chantier par un autre constructeur (ordre contextuel du Villageois), curseur marteau (chantier, réparation), travail au contact de l'emprise, aperçu de porte qui masque le segment remplacé, Écurie ×1,20 (emprise 4 × 4), vision des unités mobiles ×1,40 | Active (2026-11-21), demandée par Antoine ; choix de la passe PROVISOIRES ; **appréciation visuelle d'Antoine attendue** (distance de travail, curseur, aperçu de porte, taille de l'Écurie) |
| G61 | Chantier performance des grandes cartes : objectif de travail 60 images/s en partie sur la machine de référence, plan en trois étapes (coûts fixes du rendu, affichage par régions et chargement graphique à la demande, simulation à grande échelle) | **Active en partie** (2026-11-21) : repère de travail fixé par Antoine (cadence régulière autour de 60 images/s à ×20 sur son PC, ×32 pour suivre les coûts) ; étape 1 faite **sans** la réserve de lumières des camps (état des lumières entre les passes, matrices ; vérifiée ; **gain mesuré le 2026-11-23** : CPU par image −25 à −31 %, +31 à +44 % d'images/s entre les références figées, KI-88) ; **Ouverte** : réserve de lumières des camps, ordre des étapes 2 et 3 |
| G60 | Combat à distance près des obstacles : arrêt seulement si l'attaque est permise, repositionnement vers un point de tir, échec propre (cible écartée 2 s) | Active (2026-11-20), demandée par Antoine ; **comportement implémenté validé par Antoine après essai en jeu (2026-11-21)** ; valeurs numériques PROVISOIRES ; **Ouverte** : unités de mêlée derrière une porte verrouillée, unités en Garde qui sortent par une porte automatique |
| H1 | Atelier de personnage : outil interne, export vers `units.json` | Active |

Les choix d'architecture (séparation simulation / rendu, pas de temps fixe,
cartes décrites par des données `MapDef`, capacités d'unité génériques) ne
sont pas listés ici : voir `ARCHITECTURE.md`.

---

## A. Représentation et rendu

### A1 — Unités : des boîtes aux modèles riggés

- **Statut** : Remplacée (silhouettes en boîtes) / Active (modèles riggés).
- **Contexte** : les unités étaient d'abord construites en boîtes, générées par
  le code.
- **Décision** :
  - les silhouettes en boîtes ont été conservées malgré un retour les jugeant
    trop « Minecraft » ;
  - un essai en capsules et icosaèdres a été tenté puis abandonné ;
  - les unités sont ensuite passées, une par une, à des modèles riggés fournis
    par Antoine.
- **Raison connue** : l'essai en capsules a été jugé « moins élégant ». Ce qui
  a motivé le passage aux modèles riggés, et le choix de l'outil utilisé pour
  les générer, n'est pas documenté au-delà de la fourniture des modèles par
  Antoine.
- **Aujourd'hui** : les quatre unités jouables sont des modèles riggés et
  animés. Aucune unité n'est plus construite en boîtes.
- **À ne pas faire** : ne pas réappliquer l'ancienne règle « tout en boîtes
  pour les unités » ; elle est obsolète.
- **Sources** : historique dans l'archive (« Silhouettes ») ; état actuel dans
  `render/unitMesh.ts`, les fichiers `render/*Rig.ts` et `ASSETS.md`.

### A2 — Décor : du procédural aux assets importés

- **Statut** : Remplacée.
- **Contexte** : le décor (rochers, arbres, petits objets) et le sol étaient
  générés par le code.
- **Décision** :
  - après deux tentatives procédurales pour les rochers, de vrais modèles
    low-poly ont été importés ;
  - le petit décor en boîtes (herbe, buissons, cailloux) a été retiré ;
  - les textures de sol dessinées par code ont été remplacées par des images.
- **Raison connue** :
  - les boîtes empilées étaient « trop Minecraft » ;
  - les masses facettées produisaient « un tas de débris » plutôt qu'une masse
    rocheuse lisible ;
  - plutôt qu'une troisième tentative sans pouvoir voir le résultat, on a
    utilisé des modèles conçus par un artiste ;
  - le petit décor en boîtes a été retiré à la demande d'Antoine.
- **Aujourd'hui** :
  - décor issu de packs Kenney et KayKit ;
  - sol en textures PNG ;
  - seuls quelques débris de bois restent générés.
  Le décor peut être plus détaillé que les unités : la priorité de lisibilité
  porte sur les éléments de gameplay.
- **À ne pas faire** : ne pas relancer une génération procédurale de rochers
  ou d'arbres sans demande explicite.
- **Sources** : archive (« Décor : de vrais modèles », Stack) ;
  `render/assetLibrary.ts`, `render/board.ts`, `render/textures.ts`,
  `ASSETS.md`.

### A3 — Rendu instancié des unités retiré

- **Statut** : Historique.
- **Contexte** : l'objectif était d'afficher de très grands effectifs avec
  fluidité. Les unités en boîtes avaient été regroupées en rendu instancié pour
  réduire le nombre d'appels de dessin.
- **Décision** : en passant aux modèles riggés, le rendu instancié a été
  abandonné.
- **Raison connue** : un squelette animé ne se prête pas au rendu instancié
  standard. Antoine a explicitement accepté ce **compromis de performance** par
  rapport à l'ancien objectif de très grands effectifs.
- **Aujourd'hui** :
  - chaque unité est rendue individuellement ;
  - les limites réelles en nombre d'unités **n'ont pas été mesurées** et
    devront l'être ;
  - le nombre maximal d'ennemis visé reste une question ouverte
    (`GAME_DESIGN.md` §15).
- **Sources** : archive (« Chantier rendu instancié », « Modèle riggé du
  Fantassin ») ; `render/unitViews.ts`.

### A4 — Retour d'impact : flash conservé, recul retiré

- **Statut** : Active (flash blanc au coup reçu) / Remplacée (recul
  cosmétique).
- **Contexte** : il fallait que les coups se sentent davantage (« game feel »).
- **Décision** : garder le flash blanc sur un coup qui touche ; essayer un
  recul cosmétique de la cible, puis le retirer.
- **Raison connue** : au jugement d'Antoine, le flash seul était « plus sympa
  visuellement ».
- **Aujourd'hui** : flash sur les coups qui touchent, unités et bâtiments
  gameplay. Pas de recul cosmétique.
- **À ne pas faire** : ne pas réintroduire le recul cosmétique sans demande
  explicite.
- **Sources** : archive (« Où on en est », section Combat) ;
  `render/unitViews.ts`, `render/buildingView.ts`, `main.ts`.

### A5 — Graphic Lab « ancrage et lumière » clos : rendu officiel ancré et brumeux

- **Statut** : Active (Antoine, 2026-11-07). Valeurs **PROVISOIRES**.
- **Contexte** : après le choix d'`atmospheric` (E7, Graphic Lab V2), une
  image de référence d'Antoine montrait ce qui manquait encore : des objets
  posés sur une nappe plutôt qu'ancrés, une brume qui coupait les objets
  d'un trait net, aucune poche de chaleur dans un monde froid. Un laboratoire
  en trois passes (2026-11-06 et 2026-11-07, briques activables par
  `?lab=…`) a comparé sur un même état de jeu : ombre de contact, voile par
  matériau (« soft intersection »), lumière dans la brume, feux plus
  présents, ombres adoucies, sources chaudes temporaires dans le camp.
- **Décision** (Antoine) :
  - **contact map plutôt que SSAO** : une texture en espace monde
    d'empreintes douces (arbres, rochers, props, bâtiments, pièces de
    palissade, tas), lue par les matériaux éclairés et appliquée au sol et au
    bas des objets. Raison : caméra orthographique, scène basse et lisible,
    coût fixe (une texture de 4 texels par case, re-tamponnée seulement quand
    un bâtiment ou un tas change), aucune passe plein écran, aucun bruit ni
    halo sombre autour des unités. Forces réduites en fin de lab pour rendre
    du contraste au Héros et aux Villageois près des bâtiments (arbres 0,52,
    props 0,42, rochers 0,48, bâtiments 0,48, murs 0,38, tas 0,34) : ce
    niveau est validé, **ne pas le renforcer**. **Jamais d'ombre de contact
    sur les unités** (silhouettes d'abord). Forme des empreintes revue le
    2026-11-08 (carrés sous les rochers, bandes et jonctions plus sombres sous
    la palissade : rochers, structures et pièces de mur recevaient la boîte
    englobante de leur emprise) : capsule sur le segment réel d'une pièce de
    mur, ellipse sous un rocher, rectangle à bord rentré sous un bâtiment,
    et union (maximum) entre structures au lieu d'une accumulation ; forces
    inchangées, l'ombre reste collée au socle ;
  - **faux soft intersection plutôt qu'un depth prepass** : la brume n'est pas
    un plan testé contre la profondeur mais un voile que chaque matériau
    calcule à partir de sa hauteur au-dessus du sol (hauteur du sol lue dans
    la même texture) et des mêmes nappes de bruit. Raison : aucun rendu
    supplémentaire de la scène, pas de lecture de profondeur, et un fondu qui
    suit la forme de l'objet (pieu, tronc, socle) au lieu d'une ligne. Les
    plans de brume de l'ancien prototype ne sont plus dans le chemin de
    rendu ; les **unités** ne sont voilées que sur leurs 30 premiers
    centimètres, à demi-force, pour supprimer la rupture net/voilé sans
    toucher à la lisibilité ;
  - **Ground Mist liée au brouillard de guerre** (mode `fog`, défaut) :
    discrète en zone visible (gain 0,50, monté de 0,35 en fin de lab pour se
    rapprocher de la référence dans la cour), dense et vivante en zone
    explorée hors vision, nulle dans l'inexploré ; lecture seule de la
    grille, aucune logique de visibilité modifiée ;
  - **deux sources chaudes officielles** dans le camp du joueur : devant la
    porte de l'Hôtel de ville (marches, sol et tonneau réchauffés) et sur un
    montant de la porte de palissade la plus proche du Héros (bois chaud,
    contraste « civilisation chaude / extérieur froid »). `PointLight` ambre,
    portée courte, décroissance quadratique, pas d'ombre ; la source
    temporaire devant l'**Auberge** n'est **pas** retenue pour l'instant
    (parking). Indicateur : petits cônes de flamme de la famille du feu de
    camp ; aucun asset de torche ou de lanterne créé (parking) ;
  - **lumière dans la brume** (`mistlight`) : feux des camps et sources du
    camp réchauffent et éclaircissent localement le voile ; **plafond de 4
    `MistLightSource`** envoyées au shader (les plus proches du point visé),
    conservé ;
  - **pas de bloom** : la lumière existe par le sol éclairé et le halo dans la
    brume ; aucun post-traitement ;
  - **`shadow` non retenu** : soleil −15 % / ambiance +15 % n'apportait pas
    assez une fois contact et brume présents. Les ombres directionnelles
    restent exactement celles d'avant le lab ;
  - les **feux des camps neutres** gardent leurs valeurs du 2026-11-02 : le
    réglage `lights` du lab (intensité 12, portée 9) n'a été ni validé ni
    écarté ; à revoir à l'œil si besoin.
- **Contrainte documentée** : avec 14 `PointLight` déjà dans la scène (feux
  des camps, 16 avec les deux sources), le système n'est **pas** prévu pour
  une lumière par bâtiment. Si le nombre de sources chaudes augmente, passer
  par une approximation dans le shader du sol et de la brume (fausse lumière
  par position et rayon, comme le voile le fait déjà) ou limiter aux sources
  les plus proches, plutôt que d'ajouter des `PointLight`.
- **Parking** (voir aussi `ROADMAP.md` §7) : vrais assets pour les deux
  sources chaudes (un vrai petit feu de camp devant l'Hôtel de ville, une
  vraie torche ou lanterne fixée au montant de la porte ; les cônes actuels
  sont des indicateurs provisoires) ; volumétrie lumineuse verticale (halo dans l'air au-dessus du
  sol, hors de portée d'un voile au sol) ; Auberge comme troisième source à
  réévaluer ; stratégie si le nombre de lumières augmente fortement.
- **À ne pas faire** : ne pas réintroduire les plans de brume comme rendu
  normal ; ne pas ajouter d'ombre de contact aux unités ; ne pas pousser
  `shadow` ; ne pas ajouter de bloom ; ne pas multiplier les `PointLight`.
- **Sources** : `render/contactMap.ts`, `render/groundMist.ts`,
  `render/warmLights.ts`, `render/campViews.ts`, `render/board.ts`,
  `render/unitViews.ts`, `main.ts` (`syncContactMap`, `updateFogOfWar`) ;
  `CURRENT_STATE.md` §11 (rendu officiel) et §18.

### A6 — Graphic Lab « Mist Clouds » clos : nappes aériennes half-res pilotées par le brouillard, repères depth-aware, feu et torches

- **Statut** : Active (Antoine, 2026-11-08).
- **Contexte** : après A5, l'image manquait encore de grandes masses
  aériennes, de profondeur et d'environnement autour du village : la Ground
  Mist reste un voile au ras du sol. Un laboratoire en plusieurs passes
  (2026-11-08, variantes activables par `?mistClouds=`, comparées sur un
  même état de jeu et par captures) a réglé la distribution, la poche du
  village, les trois hauteurs, la couche haute, l'interaction avec les
  WarmLights, puis essayé un relief interne et un masque de densité autour
  des unités, vérifié la lisibilité gameplay, découvert et corrigé un
  comportement « rayons X » des repères, et terminé par une passe de
  performance.
- **Décision** (Antoine) :
  - **Mist Clouds officielles**, variante REFERENCE : trois couches (0,2 à
    1,0 ; 0,8 à 1,9 ; 1,5 à 2,8), alpha 0,75 / 0,5 / **0,22**, distribution
    actuelle, WarmLight alpha additionnel **0,15**, **aucun relief interne**,
    **aucun plafond de couverture**, **aucune baisse globale de densité**,
    masque unités **OFF**. Actives sans paramètre d'URL ; `off` conservé pour
    comparer ;
  - **densité pilotée par le brouillard de guerre** (règle principale,
    décidée le 2026-11-08 en deux temps : trois niveaux d'abord, puis lecture
    « clair, brume forte, noir ») : la grille déjà résolue du brouillard est
    l'unique source de vérité, aucune logique parallèle. Case **visible** par
    une source de vision alliée : nappes faibles (0,22 de REFERENCE) ; case
    **explorée hors vision** : nappes fortes (1,0), la bande atmosphérique
    principale ; case **jamais explorée** : le noir reste souverain, nappes
    atténuées posées dessus comme matière, surface ignorée. Raisons : le
    joueur doit sentir que **ses unités repoussent le brouillard parce
    qu'elles voient**, avec Héros, Villageois, soldats, bâtiments et Baliste
    sans distinction ; un camp réellement visible ne doit jamais rester noyé.
    La **poche claire centrée sur le camp**, rayon esthétique fixe, est
    retirée : elle faisait doublon et pouvait contredire la vision réelle.
    L'état intermédiaire « moyen » essayé pour la zone explorée a été
    abandonné : trop peu lisible entre le clair et le noir. La case du pixel
    fait foi pour la vision (pas de densité héritée des voisines explorées),
    le côté brume est adouci sur trois cases et ondulé par un bruit, la
    frontière gameplay de l'assombrissement reste exacte (**remplacé le
    2026-11-09** par la lisière déplacée, voir le complément ci-dessous :
    la frontière de l'assombrissement est désormais elle aussi irrégulière,
    déplacée vers l'intérieur ; seule la grille reste exacte pour le
    gameplay) ;
  - **aucun mesh ni draw call monde pour les nappes** : elles sont calculées
    dans la passe plein écran du brouillard de guerre, à partir de la
    profondeur déjà résolue. Raisons : parallaxe correcte (forme lue à la
    position monde de la couche), absorption progressive de l'épaisseur
    devant la surface sans ligne de coupe, intégration au brouillard gratuite
    (composées avant l'assombrissement : assombries ou noires comme le sol
    couvert, rien de révélé), aucun tri de transparence ni objet à gérer dans
    la scène ;
  - **calcul par pixel non retenu** : +1,8 à +2,2 ms GPU médian (1600 × 900)
    dans la session mesurée, au-dessus de l'objectif de +1,0 ms. Les
    sorties anticipées exactes n'apportaient aucun gain fiable (la couche
    basse couvre presque tout le sol) ; les couches simplifiées (1 ou 2
    octaves sur la couche haute ou moyenne) changeaient le détail interne
    partout (25 à 76 % des pixels de plus de 2 niveaux) pour un gain instable ;
    une texture de bruit précalculée aurait changé la distribution (bruit à
    rendre périodique, dérive non bornée) ;
  - **half-res retenu** : nappes évaluées dans une cible HalfFloat de la
    moitié de la taille (un draw call, un programme et une texture de plus),
    recomposées par un suréchantillonnage bilinéaire pondéré par la
    similarité de profondeur, avec une évaluation exacte pleine résolution
    sur les seuls pixels de contour : aucune frange sur les cimes, les pieux
    ni les silhouettes. Surcoût +0,2 à +0,45 ms, soit environ 80 % de moins,
    pour une image dont la masse, la distribution, les silhouettes des bancs
    et l'intégration des objets sont identiques (écart moyen inférieur à 0,4
    niveau, au niveau du bruit de mesure d'un témoin exact). **Pas de quart
    de résolution.** La mesure a été faite sur un GPU partagé avec une
    application tierce : les valeurs absolues sont contaminées, seules les
    comparaisons A/B/C entrelacées dans la même session font foi ; ce n'est
    pas un benchmark matériel universel ;
  - **pas de relief interne** : un ombrage directionnel du bruit a été
    essayé puis retiré : il ajoutait un grain interne et du coût sans
    améliorer la lecture des masses ; la grande forme et les trois couches
    suffisent ;
  - **masque unités non retenu en production** : réduction locale de la
    densité autour des unités visibles (surfaces au-dessus de leur sol
    seulement). Coût GPU d'une boucle par fragment non mesuré, ne sauvait
    pas les unités basses, cœurs opaques rares, et les informations
    prioritaires sont déjà protégées par les repères rendus après la passe.
    Les nappes très denses peuvent donc volontairement masquer fortement une
    silhouette ; **aucune exception par type d'unité**. `?mistUnitMask=on`
    reste un outil de comparaison tant que son code reste simple ;
  - **repères gameplay depth-aware via la DepthTexture existante** : plaque
    de placement, anneaux de sélection, anneau de dépôt et marqueurs de
    ralliement sont rendus après la composition brouillard + nappes (jamais
    voilés ni assombris) mais chaque matériau abandonne les fragments situés
    derrière la profondeur opaque de la scène, relue dans la DepthTexture que
    la passe possède déjà. Le comportement « rayons X » précédent (repères
    visibles à travers les bâtiments) est corrigé. **Pas de nouvelle depth
    prepass**, aucune passe, aucun draw call ni texture supplémentaire.
    **Biais par type** (2026-11-08) : 0,01 unité pour la plaque, l'anneau de
    dépôt et les marqueurs ; un dixième (0,001) pour les anneaux d'unité.
    Diagnostic : la hauteur de l'anneau (0,03), la DepthTexture, les matériaux
    et l'ordre de rendu étaient corrects ; seul le biais entier empêchait les
    pieds, à quelques millimètres de profondeur de l'arc avant de l'anneau,
    de le masquer, d'où un anneau qui semblait peint devant les jambes. La
    hauteur de l'anneau suffit à l'écarter du terrain, aucun scintillement ;
  - **flash de sélection** : à une vraie sélection du joueur (clic, Maj +
    clic, rectangle, double-clic, suivi du Héros, inspection d'un bâtiment
    ou d'un groupe), les anneaux gonflent de 22 % puis reviennent en 240 ms,
    ensemble pour un groupe ; lié à l'événement, jamais à la synchronisation
    par image : le maintien de la sélection ne pulse pas ;
  - **vrais supports pour les sources chaudes** (parking d'A5 levé) : feu de
    camp low-poly devant l'Hôtel de ville (position dérivée de l'orientation
    réelle du bâtiment, de côté pour laisser l'axe des marches aux unités,
    PointLight ancrée sur les flammes) et torche sur chaque montant de porte
    de palissade, fixée à la face **intérieure** du poteau (côté défendu,
    celui des traverses : règle valable pour toute porte, construite
    comprise), le tout dans `render/fireProps.ts`. Flammes existantes
    réutilisées (cônes additifs), fusionnées en un mesh par foyer et animées
    en vertex shader : aucun second moteur de particules, aucun registre.
    **Budget de lumières** : les torches visuelles peuvent être nombreuses,
    mais les PointLights restent un réservoir de deux lumières partagées pour
    les portes (centre de la paire de torches des deux portes les plus
    proches du point visé, hystérésis, fondu) plus une pour le feu : jamais
    une PointLight par torche, nombre constant, aucune recompilation
    (2026-11-24, G81 : réservoir porté à quatre lumières, choisies selon le
    cadre ; voir G81) ;
  - **barres HTML** : hors périmètre, inchangées. Elles peuvent toujours
    passer devant un bâtiment : problème préexistant et séparé (KI-77,
    parking) ;
  - **Ground Mist** : strictement inchangée. Rôles distincts et documentés :
    Ground Mist = intégration basse, pieds des objets, fog exploré, ancrage ;
    Mist Clouds = grandes masses aériennes, profondeur, environnement autour
    du village. Seuls les uniforms des 4 sources chaudes sont partagés, en
    lecture ;
  - **WarmLights** : interaction conservée, les deux sources officielles
    (Hôtel de ville, porte de palissade) colorent légèrement les nappes.
    Aucune nouvelle lumière.
- **Parking** (voir `ROADMAP.md` §7) : volumes ou filaments internes des
  nappes, seulement si un besoin apparaît à l'œil ; overlays HTML de combat
  depth-aware ; lanterne à la place d'une torche si l'œil le demande.
- **Complément du 2026-11-08 (Antoine ; validé)** : un **second facteur**
  s'ajoute à la grille du brouillard : la **présence locale de nos
  bâtiments construits** (`render/mistClearance.ts`). Antoine veut que la
  **zone bâtie donne l'impression d'être épargnée par le brouillard**.
  Règles décidées : effet **esthétique seulement** (aucune vision gameplay,
  grille, exploration, ciblage, détection et IA intacts : un bâtiment hors
  vision peut éclaircir localement les nappes d'une zone déjà explorée,
  mais cette zone reste assombrie par le vrai brouillard de guerre) ;
  bâtiments reconnus par une propriété générique (bâtiment du joueur,
  chantier terminé), **palissades et portes exclues** (les nappes viennent
  encore contre l'enceinte, pas de grand cercle propre le long des murs),
  chantiers, fantômes et destructibles exclus ; distance à l'empreinte
  réelle, fondu doux (1,75 à 5,5 cases), bordure ondulée, **union** entre
  bâtiments et jamais une somme ; chemin half-res conservé ; masque en
  espace monde recalculé au changement de la liste, aucune boucle shader
  par bâtiment. **Niveau cible officiel : 0,08** (`CLEARANCE_LEVEL`), sous
  le niveau d'une case visible (0,22) : la hiérarchie voulue est **cœur
  bâti très légèrement brumeux** → **zone visible non bâtie légèrement
  brumeuse** → **zone explorée hors vision fortement brumeuse** → **inconnu
  noir**. Un premier essai à 0,26 (au-dessus du visible, case visible
  inchangée) n'avait aucun effet dans le camp de départ, entièrement vu par
  l'Hôtel de ville et la Baliste (vision 21), et a été abandonné le même
  jour. Ce n'est pas le retour de la poche centrée sur le camp (rayon fixe,
  indépendant du bâti) : la clarté dérive de la **visibilité réelle** (grille
  du brouillard) et de la **clairière esthétique des bâtiments réellement
  construits**, deux choses distinctes.
- **Complément du 2026-11-09 (Antoine ; réglages PROVISOIRES, à valider
  en jeu) : lisière du brouillard.** Constat d'Antoine sur capture : le bord
  gris derrière les arbres laissait suivre les marches des cases, et un
  ennemi qui entrait dans sa première case visible apparaissait d'un coup,
  entièrement net. Décisions : (1) une **lisière continue et irrégulière**,
  banc de brume avec avancées et creux, qui peut déborder par endroits sur
  le terrain réellement visible ; (2) **critère principal : l'apparition
  d'un ennemi** : encore enveloppé de brume dans sa première case visible,
  silhouette qui se précise en avançant, qui se perd dans la nappe avant de
  quitter la vision en reculant, le voile couvrant le corps de l'unité ;
  (3) la **grille reste seule juge** de la visibilité gameplay (affichage,
  barres, sélection, aggro, Baliste AUTO) : un ennemi hors vision n'est
  trahi par rien, un ennemi visible peut être ciblable alors que la brume le
  voile encore ; (4) clairière 0,08 et densités de référence (0,22 visible,
  1,0 exploré hors vision, inexploré opaque) conservées loin de la lisière.
  Choix de la passe (`render/fogEdge.ts`) : distance signée à la lisière
  portée par la grille (transformée de distance CPU, recalcul seulement
  quand une case change), déplacée par un bruit en espace monde **biaisé
  vers l'intérieur** (la brume déborde sur le visible, jamais l'inverse :
  aucun terrain hors vision éclairci, aucun inexploré dévoilé), appliquée à
  l'assombrissement ET aux nappes (une seule frontière visuelle : un simple
  flou des nappes aurait laissé deviner l'escalier de l'assombrissement) ;
  densité visible atteinte à 3,5 cases à l'intérieur de la lisière
  déplacée. Ce complément remplace la règle A6 « la frontière gameplay de
  l'assombrissement reste exacte » : c'est l'état (R) qui reste exact, pas
  son dessin. **Validé par Antoine le 2026-11-09** : la forme organique de
  la lisière (amplitude 3 cases, biais 1,6) et la façon dont les ennemis
  émergent du nuage. **Retouche du même jour, PROVISOIRE jusqu'au retour
  d'Antoine sur les captures : le dégradé.** Constat : la démarcation entre
  brume légère (0,22) et brume dense (1,0) restait trop tranchée. Cause
  mesurée (profil de luminance sur une traversée) : le fondu de
  l'assombrissement, symétrique ±0,6 case, tombait là où les nappes sont
  encore à leur densité explorée ; la nappe claire (non assombrie) à
  l'intérieur et la nappe assombrie à l'extérieur se touchaient sur une case,
  d'où une bosse claire puis une chute de 30 points de luminance. Réglage :
  fondu de l'assombrissement **asymétrique**, 0,6 case vers l'extérieur
  (inchangé : la brume ne s'avance pas plus loin vers la palissade) et
  **2,4 cases vers l'intérieur** (`FOG_EDGE_DARK_FADE`), réparti dans la
  bande de 3,5 cases où la densité des nappes décroît déjà ; la bande n'a
  pas été élargie. Références loin de la transition, clairière 0,08,
  opacité de l'inexploré et règles de la grille inchangées. **Ce dégradé
  visible → exploré convient à Antoine (2026-11-09).**
- **Retouche du 2026-11-09 (suite), réglage C validé par Antoine le même
  jour : passage au noir.** Constat d'Antoine : la ligne où le noir prend le
  dessus sur la brume grise se suit encore du regard. Cause mesurée (profil
  de luminance sur le tronçon est) : le fondu du noir était symétrique
  ±0,6 case et **linéaire**, or le mélange vers le noir se fait en lumière
  linéaire : la clarté perçue variant comme la racine de la luminance, tout
  le changement perçu se concentrait contre le noir (chute de 52 points en
  1,25 case, pente maximale 18 par quart de case). Réglage
  (`FOG_EDGE_BLACK_FADE`) : fondu **asymétrique**, 0,6 case vers l'inconnu
  (inchangé : aucun élément de l'inconnu ne devient perceptible avant sa
  découverte, le noir profond reste opaque) et **2,4 cases vers le terrain
  déjà exploré**, avec une **courbe en puissance 2,5** qui répartit la
  variation perçue sur toute la largeur : pente maximale 12,7. Cinq
  réglages ont été comparés sur la même image ; 3 cases avec une courbe 3
  descend à 9,3 mais forme un halo sombre qui mange presque toute la bande
  grise du départ (4 cases d'exploré autour de la vision de 21), écarté.
  Le dégradé visible → exploré (0,6 / 2,4), le tracé organique de la
  lisière, la clairière 0,08 et les règles de la grille sont inchangés.
- **Complément du 2026-11-09 (Antoine ; validé en jeu) : le brouillard
  bouge.** La forme de la lisière et les deux dégradés sont validés ; ce qui
  accrochait l'œil, c'est le terrain qui se découvrait case par case.
  Décisions : (1) à l'ouverture, **le banc de brume se retire devant le
  Héros** d'un mouvement continu, le noir, l'assombrissement, les nappes et
  la Ground Mist ensemble, environ **0,5 s** ; si le Héros continue
  d'avancer, le mouvement repart de l'aspect déjà affiché ; (2) quand une
  portion de terrain perd sa dernière source de vision, **2 s de délai**
  local, puis **1,5 s de retour** à la brume grise, réglables séparément ;
  un demi-tour pendant l'attente ne referme rien, un retour pendant la
  reformation repart de la densité courante ; un terrain exploré revient au
  gris et garde ses décors ; (3) ces délais sont **purement visuels** : un
  ennemi hors de la vision réelle cesse à l'instant d'être affiché,
  sélectionnable et ciblable, sa barre disparaît avec lui ; rien ne se
  dévoile avant que la grille l'autorise. Choix de la passe : la texture
  porte désormais le champ **affiché**, animé par case vers sa cible, et
  `FogOfWar.state` reste seul lu par le jeu ; la lisière du visible est
  calculée sur une **vision retenue** (case vue maintenant ou depuis moins de
  2 s), recalculée seulement quand un ensemble de cases change, y compris à
  l'expiration du délai (donc jamais à chaque image) ; rampes linéaires à
  vitesse fixée au changement de cible, réparties sur la partie de la
  distance qui change réellement l'image (sinon une ouverture ou un retour
  ne dureraient visuellement qu'une fraction de leur durée) ; une case qui
  revient en vision ne se referme pas pendant 2 s, sinon elle se refermait
  devant le Héros en train de revenir. **Observation** : la barre de vie
  d'un ennemi blessé apparaît dès que la grille l'autorise, donc au plus
  0,5 s sur un terrain encore sombre ; conforme à la règle, aucune action
  prévue. **Validé par Antoine après essai en jeu (2026-11-09)** : découverte
  fluide, rythme du retour au gris retenu. Valeurs de référence de
  `FOG_EDGE_TIMING` : `open` 0,5 s pour l'ouverture, `hold` 2 s d'attente
  après la perte de la dernière source de vision, `close` 1,5 s pour le
  retour progressif à la brume grise.
- **Complément du 2026-11-20 (retour d'Antoine sur de grandes trouées hors
  vision ; correction de la passe, rendu **validé visuellement par Antoine**
  le même jour après essai en jeu)** : en zone
  **explorée hors vision**, des endroits paraissaient très peu masqués à
  côté de nappes denses. Causes mesurées (bruit gelé, même cadrage,
  `KNOWN_ISSUES.md` KI-84) : les couches sont à hauteur absolue et seule
  l'épaisseur devant la surface compte, donc les **cimes** (au-dessus de
  2,8) et les **plateaux** n'y recevaient presque rien ; et le **bruit**
  laissait par moments de grandes zones sans nappe. Deux règles, limitées à
  la part hors vision (le fondu de l'assombrissement de la lisière) :
  - la hauteur de la surface n'entre plus dans l'épaisseur traversée
    (comme déjà en zone inexplorée) : cimes et plateaux reçoivent le voile du
    sol bas ;
  - la forme du bruit garde au moins **0,2** par couche : couverture
    d'environ 0,27 à 0,90 au lieu de 0 à 0,90, variations organiques
    intactes au-dessus.
  Ce n'est ni un niveau « moyen » (la densité explorée reste 1,0), ni un
  plafond, ni une baisse de densité. Zone visible (cimes nettes, troncs
  fondus), inexploré, clairière à 0,08 et ses exclusions, dégradés et
  animation inchangés.
- **Complément du 2026-11-28 (demande d'Antoine ; `KNOWN_ISSUES.md` KI-122
  tranchée ; valeurs PROVISOIRES)** : **air clair dans l'enceinte du camp de
  départ**. À l'intérieur de l'enceinte, la clarté d'un rendu sans brume,
  jusque sur les toits et au pied des palissades, même quand une nappe
  extérieure passe devant le camp à l'écran ; dehors, une courte bande
  d'air clair puis le retour progressif de la brume, en suivant le tracé de
  l'enceinte. C'est un **troisième facteur**, après la grille et la
  clairière des bâtiments : la « brume admise » (0 dans l'enceinte et la
  bande claire, 1 au-delà du retour), lue à la position de la surface vue
  par le pixel, sur le terrain connu seulement ; il s'applique aussi à la
  Ground Mist (A5) et à la brume de distance. **Retour voulu par Antoine**
  sur la poche claire retirée le 2026-11-08 : la nouvelle zone suit le tracé
  du mur (pas un rayon fixe) et va jusqu'à zéro. Détail, réglages et
  mesures : G84 (« Air clair dans l'enceinte »).
- **À ne pas faire** : ne pas réintroduire le relief interne ni une poche
  claire centrée sur le camp à rayon fixe (l'air clair de l'enceinte, du
  2026-11-28, suit le tracé du mur), ni une liste d'unités comme
  source de clarté (la grille du brouillard, la clairière des bâtiments
  construits et l'air clair de l'enceinte sont les trois seules sources) ; ne pas remettre un niveau
  « moyen » en zone explorée ; pas de plafond de couverture ni de baisse
  globale de densité ; pas de quart de résolution ; pas de depth prepass ;
  pas de masque unités par défaut ni d'exception par type d'unité ; ne pas
  modifier la Ground Mist pour un effet qui relève des Mist Clouds ; ne pas
  ajouter de mesh de nuage dans la scène ; pas de PointLight par torche ;
  pas de pulse de sélection en boucle.
- **Sources** : `render/mistClouds.ts`, `render/fogOfWar.ts` (`FogOfWarPass`,
  `GAMEPLAY_OVERLAY_LAYER`, `makeOverlayDepthAware`, `markGameplayOverlay`),
  `render/fireProps.ts`, `render/warmLights.ts`, `render/palisade.ts`,
  `render/renderer.ts`, `render/unitSelectionRing.ts`,
  `render/battleSelection.ts`, `render/resourcePiles.ts`,
  `render/rallyMarkers.ts`, `main.ts` (`setMistCloudsScene`, plaque de
  placement, `syncGates`, flash d'inspection) ;
  `tests/game/overlay-profondeur-jeu.cjs`, `mist-clouds-fog-jeu.cjs`,
  `selection-flash-jeu.cjs` ; `CURRENT_STATE.md` §11 et §18 ;
  `ARCHITECTURE.md` §11.

---

## B. Unités et combat

### B1 — Retrait du Cavalier léger

- **Statut** : Remplacée.
- **Contexte** : une unité mobile de charge et de contournement avait été
  ajoutée. Elle était représentée par un placeholder en boîtes.
- **Décision** : retirer complètement le Cavalier léger : données, boutique,
  rendu, déblocage.
- **Raison connue** : « trop complexe à modéliser et à rigger ».
- **Aujourd'hui** :
  - l'unité n'existe plus ;
  - la capacité générique de Charge est conservée dans le moteur, mais aucune
    unité ne l'utilise ;
  - le retour éventuel d'une unité montée est une question ouverte.
- **Suite** (2026-11-01) : à la **demande explicite d'Antoine**, une
  cavalerie légère revient sous une forme nouvelle (G8) : modèle Toon riggé
  (la raison du retrait ne tient plus), bestiaire et éditeur seulement.
- **À ne pas faire** : ne pas étendre la cavalerie (recrutement, vagues,
  Charge) sans décision d'Antoine.
- **Sources** : archive (« Jambes figées… retrait complet du Cavalier léger ») ;
  `data/units.ts`, `data/abilities.ts`.

### B2 — PV et dégâts stockés ×10, affichés en pips

- **Statut** : Active.
- **Contexte** : de petits nombres (quelques PV, un dégât) rendaient
  l'équilibrage grossier.
- **Décision** : stocker les PV et les dégâts multipliés par 10 en interne, et
  les afficher en pips.
- **Raison connue** : pouvoir équilibrer finement sans casser les nombres
  entiers.
- **Aujourd'hui** : appliqué partout ; la conversion se fait par une constante
  dédiée. L'affichage en barre de PV a évolué depuis, mais l'échelle interne
  reste la même. Depuis la grille G65 (2026-11-22), les valeurs affichées sont
  plus grandes (Homme d'armes 120 PV, 8 dégâts) et s'écrivent dans les données
  en points affichés × `HP_PER_PIP` ; la convention ×10 est inchangée.
- **À ne pas faire** : ne pas revenir à des valeurs internes non multipliées.
- **Sources** : archive (« Échelle des nombres ») ; `config/constants.ts`.

### B3 — La case comme unité de mesure

- **Statut** : Active.
- **Contexte** : les portées et distances étaient exprimées en unités
  abstraites.
- **Décision** : une unité de simulation vaut exactement une case ; portées,
  distances et marges se décrivent en cases.
- **Raison connue** : garder un vocabulaire commun avec ce qui se voit à
  l'écran.
- **Aujourd'hui** : appliqué dans le code et la documentation.
- **Sources** : archive (« Unité de mesure : la case ») ;
  `config/constants.ts`.

### B4 — Identité du combat automatique

- **Statut** : Historique (intention d'origine) / Ouverte (évolution future).
- **Contexte** : il fallait que le combat produise une bataille lisible sans
  code de formation.
- **Décision d'origine** :
  - les deux camps avancent ;
  - l'aggro choisit une cible, la portée arrête l'unité ;
  - une unité n'attaque pas en marchant ;
  - une répulsion entre corps fait se bousculer la foule.
- **Raison connue** : qu'une ligne de front se forme d'elle-même ; l'effet
  « blob » était assumé.
- **Aujourd'hui** :
  - ce comportement reste celui des ennemis ; le camp du joueur, lui,
    commence la bataille en Garde et n'avance plus de lui-même (B5) ;
  - le pathfinding en grille a été ajouté depuis pour contourner les
    obstacles ;
  - il n'a pas été reconfirmé récemment comme principe immuable :
    `GAME_DESIGN.md` le décrit comme l'identité actuelle.
- **Sources** : archive (« Comportement des unités », « Séparation entre
  corps ») ; `sim/systems/`, `GAME_DESIGN.md` §11 et §15.

### B5 — Début de bataille défensif pour le joueur

- **Statut** : Active (Garde dès le départ) / Remplacée (le pas d'ouverture
  d'une case, retiré le 2026-11-05 par G41, KI-68 close).
- **Contexte** : au lancement de la bataille, les unités du joueur
  avançaient d'elles-mêmes vers l'ennemi, comme lui.
- **Décision** (demande d'Antoine) :
  - les ennemis avancent toujours ; les unités du joueur sont en défense :
    elles attendent qu'un ennemi entre dans leur aggro, ou un ordre ;
  - (remplacé) pour ne pas paraître figée, la formation faisait d'abord un
    pas d'ouverture d'exactement une case vers l'ennemi, tout ou rien, puis
    passait en Garde ;
  - les unités produites ensuite passent directement en Garde.
- **Aujourd'hui** : une run Hero RTS démarre directement (menu → Héros →
  monde chargé → camp de départ → caméra sur le Héros → simulation) ; les
  unités présentes sont en Garde dès le premier pas, en vraie run comme
  dans « Tester le scénario » (`CURRENT_STATE.md` §2). Une
  animation ou une introduction, si elle est voulue, sera conçue à part.
- **Sources** : `main.ts` (`startSurvivalWorld`, `setupTestBattle`,
  `holdPlayerUnitsInGuard`), `sim/orders.ts`.

### B6 — Vagues ennemies en mini-groupes

- **Statut** : Active (mécanique). Ouverte : le total des vagues tardives,
  à rééquilibrer après playtest.
- **Contexte** : toute la vague apparaissait au même tick (jusqu'à 114
  ennemis à la vague 20).
- **Décision** (demande d'Antoine) :
  - total, composition, niveau et récompenses inchangés ; seule l'arrivée
    change ;
  - groupes de **5 au plus**, tailles **équilibrées** (pas de reste du type
    [5, 1]) ;
  - types répartis sur toute la vague (unités lourdes étalées, Mage et
    Sentinelle séparés, premier groupe léger), sans hasard ;
  - cadence **logarithmique** : `clamp(5,8 − 1,05 × ln G, 1,3 ; 4,8)` s
    entre deux arrivées (ajustée en octobre 2026 : plus de respiration en
    milieu de run, chevauchement conservé en fin de run ; à réévaluer avec
    la future carte circulaire) ;
  - **chevauchement autorisé** : un groupe n'attend pas la mort du
    précédent ;
  - **1,5 s de terrain vide** fait arriver le groupe suivant plus tôt ;
  - **victoire seulement après tous les groupes** ;
  - la Mine ne produit pas pendant un temps mort (aucun ennemi, renforts
    attendus).
- **Raison connue** : faire monter la pression progressivement sans faire
  apparaître des dizaines d'ennemis au même tick.
- **À ne pas faire** : ne pas déduire la fin de vague du seul nombre
  d'ennemis vivants.
- **Sources** : `run/enemyWaveGroups.ts`, `sim/systems/enemyReinforcements.ts`,
  `config/constants.ts`, `main.ts` (`computeEnemyWavePlan`),
  `CURRENT_STATE.md` §10.

### B7 — Oracle, soutien soigneur de l'Église

- **Statut** : Active (rôle, Église, 15 or, soin appliqué à la fin de
  l'incantation). Ouverte : toutes les autres valeurs et règles ci-dessous,
  **PROVISOIRES** tant qu'elles n'ont pas été jouées, et l'apparence.
- **Contexte** : aucune unité de soutien ; les soins ne venaient que du
  joueur (parchemins, soin de l'armée à l'Église).
- **Décision** (demande d'Antoine, 2026-11-01) :
  - unité humaine **Oracle**, recrutée à l'**Église** (avec le Mage),
    **15 or** ; soutien fragile, presque pur, qui soigne ses alliés ;
  - le soin est appliqué par la simulation **à la fin de l'incantation**,
    jamais au début ; déterministe, sans hasard, au pas fixe de 30 Hz ;
  - pas de changement de phase.
- **Valeurs et règles PROVISOIRES** (proposées à l'implémentation) :
  - population 2 ; 3 PV ; 2 cases/s ; rayon 0,44 ; joueur seulement (absent
    des vagues ennemies) ; aucun niveau de production à la Forge ;
  - soin de 2 PV, portée 4,5 cases, incantation 1 s, recharge 4 s comptée
    depuis le **début** de l'incantation (0,5 PV/s par Oracle) ;
  - cible : allié vivant et blessé à portée, jamais lui-même ni un
    bâtiment ; priorité à la plus faible part de PV, puis aux PV les plus
    bas, puis au plus proche, puis au plus petit id. Les soins déjà en
    incantation par un autre Oracle comptent comme rendus ;
  - sans allié blessé : pas d'incantation, recharge non consommée. Il se
    tient à 3,5 cases de son ennemi (`engageRange`) et ne frappe qu'au
    contact (0,5, 30 % de ratés) ;
  - fin d'incantation : cible morte, devenue invalide ou à plus de
    5,5 cases (portée + 1 de tolérance) → soin **perdu**, recharge
    conservée, aucune autre cible ; Oracle mort pendant l'incantation →
    incantation annulée ;
  - PV plafonnés aux PV max, aucun surplus ; ne déclenche pas « Soins
    excédentaires » ; peut faire repasser une unité au-dessus du seuil
    d'« Aux petits oignons » ;
  - apparence Toon RTS (capuche, robe, bâton doré), proche du Mage par la
    robe ; sans l'asset local, il reprend le modèle du Mage.
- **Raison connue** : demande d'Antoine pour le rôle, le bâtiment, le coût
  et le moment du soin. Les autres valeurs ne sont pas encore validées.
- **Aujourd'hui** : `data/units.ts` (`oracle`), `data/abilities.ts`
  (`HealAbility`), `sim/systems/abilities.ts` (`findHealTarget`,
  `tryTriggerHeal`, `resolveHeal`), `sim/damage.ts` (`applyHealToEntity`),
  `data/buildings.ts` (`recruitmentUnlock.unitIds`), `CURRENT_STATE.md` §3
  et §4.
- **À ne pas faire** : appliquer le soin au début de l'incantation ; tirer
  la cible au hasard ; modifier des PV de simulation hors de
  `applyHealToEntity` / `applyDamageToEntity`.
- **Sources** : demande d'Antoine du 2026-11-01 ; code ci-dessus.

### B8 — Piquier, recrue de base de la Caserne

- **Statut** : Active (rôle, lance et petit bouclier, Caserne : verrou du
  Fantassin et production). Ouverte : valeurs **PROVISOIRES** (validées
  pour le prototype).
- **Décision** (demande d'Antoine, 2026-11-01) : soldat de base de la
  Caserne, lance et petit bouclier, plus léger et plus commun que le
  Fantassin ; à terme, le Fantassin devient une unité plus avancée. Pas de
  mécanique anti-cavalerie pour l'instant. Armée de départ inchangée.
- **Valeurs PROVISOIRES** : 1,5 or, population 1, 4 PV, 0,8 dégât toutes
  les 1,2 s (élan 0,3 s, B10), portée 1,4, 8 % de ratés, 2 cases/s, rayon
  0,45 ; joueur seulement.
  - Plus faible seul que le Fantassin (5 PV, 1 dégât par seconde) et moins
    cher ; fiable (peu de ratés).
  - Intéressant en nombre : sa portée lui permet de frapper depuis le
    deuxième rang.
- **Caserne** (décision d'Antoine, 2026-11-01) : Niv. 1, Piquier
  recrutable et Fantassin verrouillé, production d'1 Piquier par manche ;
  Niv. 2, Fantassin recrutable, production d'1 Piquier et d'1 Fantassin.
  Les 4 Fantassins de l'armée de départ restent (soldats déjà
  disponibles). Verrou : `RecruitmentUnlockConfig.minLevels`.
- **Aujourd'hui** (2026-11-04, G40) : la production « par manche »
  (`UnitProductionConfig.unitsByLevel`) n'existe plus ; le Piquier et, au
  Niv. 2, l'Homme d'armes se produisent dans la file payée de la Caserne.
  L'armée de départ n'a plus de Fantassin (G38).
- **Sources** : `data/units.ts` (`piquier`), `data/buildings.ts`
  (`barracks`), `data/production.ts`, `CURRENT_STATE.md` §3 et §4.

### B9 — Vengeur, combattant à deux épées de l'Église

- **Statut** : Active (rôle, Église, une épée dans chaque main). Ouverte :
  valeurs **PROVISOIRES**, choix des animations.
- **Décision** (demande d'Antoine, 2026-11-01) : combattant religieux
  offensif, rapide, DPS de mêlée brutal ; ni tank, ni bon marché ;
  branche offensive de l'Église, qui ne soigne pas.
- **Valeurs PROVISOIRES** : 25 or, population 3, 10 PV, 2 dégâts toutes les
  0,6 s (élan 0,2 s, B10 ; cadence réelle 0,633 s, KI-30), portée 0,95,
  10 % de ratés, 2,6 cases/s, rayon 0,5 ; aucun prérequis au-delà de
  l'Église ; joueur seulement.
  - Avantages : meilleurs dégâts par seconde au contact, rapide.
  - Faiblesses : cher en or et en population, 10 PV sans bouclier ni
    capacité (la Sentinelle en a 50), aucune attaque à distance.
- **Animations** : le pack n'a pas de clip à deux armes. Retenus :
  - gestes de l'Infantry (repos, garde, course, morts) ;
  - attaque alternée, côté rendu seulement : la frappe à deux mains du
    Worker (les deux lames montent et retombent ensemble), puis le revers
    `attackB` de l'Infantry ;
  - limites : main gauche passive dans la garde et dans le revers ;
    acceptée pour le prototype (Antoine, 2026-11-01), à reprendre en
    polish.
- **Sources** : `data/units.ts` (`vengeur`), `render/toonUnitRig.ts`,
  `tools/toon-units/units.json` (`offhand_weapon`, `extra_animations`).

### B10 — Ordre de déplacement prioritaire sur l'attaque de base, élan opt-in

- **Statut** : Active (règle). Ouverte : donner un élan aux unités
  existantes.
- **Contexte** : une attaque de base était résolue dès son premier pas
  (dégâts, raté, esquive), puis l'animation se jouait après coup. La flèche
  visible de l'Archer partait environ 1,2 s après ses dégâts. Il n'existait
  aucune phase « avant impact » à annuler.
- **Décision** (Antoine, 2026-11-01, option « élan opt-in ») :
  - nouvelle stat `attackWindup` (0 par défaut) : le coup est résolu à la
    fin de l'élan. Un ordre de déplacement pendant l'élan l'annule sans
    dégât ni tirage et rend la recharge. Une cible sortie du contact de plus
    de 0,2 case à la fin de l'élan fait rater le coup (sans tirage).
    Activée seulement pour le Piquier et le Vengeur, calée sur l'impact de
    leur clip ;
  - toutes les unités : sous un ordre de déplacement, l'animation d'attaque
    est coupée net et la flèche visuelle en attente d'un Archer est
    supprimée. Les dégâts déjà validés restent ;
  - sorts, soin de l'Oracle et Provocation ne sont pas concernés.
- **Aujourd'hui** : les batailles sans Piquier ni Vengeur sont identiques à
  avant la règle (vérifié par instantanés à graine fixe).
- **Sources** : `sim/systems/combat.ts`, `render/unitViews.ts`, `main.ts`,
  `CURRENT_STATE.md` §2 et §3.

---

## C. Progression

### C1 — Grand arbre de talents abandonné

- **Statut** : Remplacée.
- **Contexte** : un arbre de talents détaillé avait été construit, avec une
  branche d'une vingtaine de nœuds, des rangs multiples, des paliers et des
  prérequis.
- **Décision** : retirer ce système et revenir à un arbre compact. Seuls
  quelques talents et les noms de spécialisation ont été conservés.
- **Raison connue** : après l'avoir vu fonctionner en jeu, Antoine a jugé qu'il
  y avait « trop de talents mineurs, trop de petits rangs, trop de prérequis ».
  C'était un problème de **philosophie**, pas d'équilibrage.
- **Aujourd'hui** :
  - arbre compact : un talent racine, des fondateurs par branche et quelques
    talents de second palier ;
  - la vision demande un arbre « beaucoup plus riche », et sa forme reste
    ouverte (`GAME_DESIGN.md` §15).
- **À ne pas faire** : ne pas reconstruire un arbre dilué en nombreux petits
  bonus et rangs ; « plus riche » ne veut pas dire « plus de nœuds mineurs ».
- **Sources** : archive (« ROLLBACK — retour à une base simple ») ;
  `data/talents.ts`.

### C2 — Exclusivités dans l'arbre de talents

- **Statut** : Remplacée (fondateurs exclusifs) / Active (exclusivité entre
  talents frères).
- **Contexte** : à l'origine, choisir un fondateur verrouillait définitivement
  les autres spécialisations.
- **Décision** :
  - les fondateurs sont devenus librement cumulables ;
  - plus tard, un mécanisme a été ajouté : deux talents qui dépendent du même
    parent sont mutuellement exclusifs (un choix de second palier).
- **Raison connue** :
  - fondateurs : retour d'Antoine en voyant l'écran ;
  - exclusivité entre frères : conçue pour un choix précis entre deux talents
    de second palier, dont l'un a été retiré depuis (voir D1). **Sa pertinence
    générale n'a pas été rediscutée.**
- **Aujourd'hui** : le mécanisme entre frères existe toujours, mais il n'a
  aucun effet : chaque parent n'a actuellement qu'un seul enfant.
- **Sources** : archive (« Fondateurs sans exclusivité », « Premier palier
  2 ») ; `run/metaProgress.ts` (`canUnlockTalent`).

### C3 — Attribution des points de talent

- **Statut** : Active (forme actuelle) / Remplacée (formes antérieures).
- **Contexte** : il fallait décider comment le joueur gagne des points de
  talent entre les runs.
- **Décisions successives** :
  1. un point automatique à chaque run terminée — remplacé ;
  2. des paliers débloqués en battant son record de vague — remplacé ;
  3. des seuils de vague choisis par Antoine, plus un premier point offert
     après la toute première run — **forme actuelle**.
- **Raison connue** :
  - le système par record ne donnait jamais de point, faute de contenu, et
    Antoine en rejetait le principe (« c'est moi qui établirai à quelle vague
    le prochain point est disponible ») ;
  - le premier point existe parce que n'en recevoir aucun après une première
    run courte paraissait « pas naturel ».
- **Aujourd'hui** :
  - points accordés aux seuils définis, sans pouvoir être regagnés en
    rejouant la même vague ;
  - un abandon manuel ne donne rien ;
  - les seuils eux-mêmes relèvent de l'équilibrage.
- **Sources** : archive (« Retrait du système de paliers à record de vague »,
  « Premier point de talent garanti ») ; `run/metaProgress.ts`.

### C4 — Déblocage d'une unité en battant ce type d'ennemi

- **Statut** : Retirée (2026-11-05, G41, décision d'Antoine).
- **Contexte** : certaines unités devaient se débloquer au fil de la
  progression ; au début, c'était à un numéro de vague précis.
- **Décision** : une unité marquée comme telle devient recrutable dès que le
  joueur a vaincu au moins une fois ce type d'unité **en tant qu'ennemi**.
- **Raison connue** : la sauvegarde enregistre un fait (« ce type a été
  vaincu ») plutôt qu'une conclusion. Ce fait reste réutilisable plus tard,
  par exemple pour un bestiaire ou des succès.
- **Aujourd'hui** : **retiré** — `playerUnlockMode`,
  `defeatedEnemyUnitIds`, `registerEnemyDefeat`, `canPlayerRecruitUnit`,
  le toast et la migration `unlockedUnits` n'existent plus. Une unité se
  produit dès que son bâtiment existe (D7) : le Mage au Sanctuaire ; la
  Sentinelle reste définie et **dormante** (aucun bâtiment, rôle et coût à
  décider, `ROADMAP.md` §6 quater). Une ancienne sauvegarde se charge
  normalement (clés ignorées).
- **À ne pas faire** : ne pas réintroduire un déblocage par victoire sans
  nouvelle décision ; ne rien inventer pour la Sentinelle.
- **Sources** : archive (« Système générique de déblocage d'unités ») ;
  `data/units.ts`, `run/metaProgress.ts`, G41.

---

## D. Économie et bâtiments

### D1 — Bâtiments gameplay achetés plutôt qu'accordés par un talent

- **Statut** : Active. L'ancien talent « Le temps, c'est de l'argent » est
  Remplacé.
- **Contexte** : la Mine apparaissait automatiquement grâce à un talent ; le
  joueur ne choisissait ni sa présence ni son emplacement.
- **Décision** :
  - les bâtiments deviennent une catégorie d'achat de la boutique de run :
    le joueur les achète puis les place lui-même ;
  - le talent est supprimé, et son coût remboursé lors du chargement des
    anciennes sauvegardes ;
  - la Caserne a été ajoutée dans le même cadre.
- **Raison connue** : le joueur doit décider **s'il** construit, **lequel**,
  **quand** et **où**.
- **Aujourd'hui** :
  - Mine, Caserne et Forge achetables et déplaçables pendant le placement ;
  - plusieurs exemplaires possibles ;
  - aucun talent ne crée de bâtiment automatiquement.
- **À ne pas faire** : ne pas recréer de talent qui place un bâtiment sans
  décision du joueur.
- **Sources** : archive (« Bâtiments comme catégorie d'achat en cours de
  run ») ; `data/buildings.ts`, `run/metaProgress.ts`
  (`REMOVED_TALENT_REFUNDS`).

### D2 — Bâtiments gameplay et bâtiments décoratifs distincts

- **Statut** : Active.
- **Contexte** : le même pack fournit des bâtiments utilisés comme décor et
  d'autres utilisés en jeu.
- **Décision** :
  - les bâtiments **gameplay** (Mine, Caserne, Forge, Baliste) sont des entités de
    simulation : ciblables, destructibles, avec des PV ;
  - les bâtiments **décoratifs** de l'éditeur restent de simples obstacles.
- **Raison connue** : garder le décor neutre ; seuls les bâtiments posés par
  le joueur participent au combat et comptent pour la défaite.
- **Aujourd'hui** :
  - la partie continue tant qu'il reste au joueur une unité **ou** un bâtiment
    gameplay ;
  - un bâtiment décoratif n'est jamais ciblé.
- **Sources** : archive (« Éditeur : correctif de placement + architecture
  BUILDING ») ; `data/buildings.ts`, `sim/world.ts`, `EDITOR.md` §16.

### D3 — Placement obligatoire de la tour en début de run

- **Statut** : Remplacée : la Baliste est désormais définie par la carte.
- **Contexte** : la tour de la Baliste était fixée dans un coin du plateau.
- **Décision d'origine** : au début de chaque run, le joueur devait placer la
  tour dans sa zone avant toute autre action. Sa position était ensuite
  conservée pendant la run.
- **Raison connue** : **insuffisamment documentée** au-delà de la demande
  d'Antoine.
- **Remplacement** : avec l'arène officielle du Mode survie, Antoine a
  décidé de supprimer ce placement manuel. La Baliste est créée directement
  à la position définie par la carte (`MapDef.ballista`, (0.5, 15.5) pour
  l'arène actuelle), qui devient le cœur initial de la base ; la préparation
  commence aussitôt. La position n'est pas recalculée (pas de « centre »
  automatique du territoire) ; elle recule seulement d'une case avec le camp
  joueur à chaque étape C de l'agrandissement (E4).
- **Aujourd'hui** : le Mode survie, l'éditeur et « Tester le scénario »
  utilisent tous la position de la carte, sinon le repli historique du coin.
  Le choix de cette position se fait dans l'éditeur (règle 3×3 en
  territoire joueur).
- **À ne pas faire** : ne pas coder la position de la Baliste en dur dans le
  jeu ; elle appartient à la carte.
- **Sources** : archive (« Placement obligatoire de la tour ») ; `main.ts`
  (`startNewRun`), `config/maps/survivalArena.ts`, `CURRENT_STATE.md` §2
  et §5.

### D4 — Sauvegarde d'une run en cours

- **Statut** : Ouverte.
- **État actuel** : seule la méta-progression est sauvegardée (talents,
  déblocages, record). Quitter en cours de run perd l'or, l'armée,
  l'inventaire, les bâtiments et les améliorations de Forge de la run.
- **Historique** : l'archive qualifie ce comportement de « voulu, pas un
  oubli », sans plus d'argument. **La raison de fond n'est pas établie.**
- **Enjeu** : la question devient particulièrement importante si les runs
  s'allongent, ce que vise la survie sans fin.
- **Sources** : archive (chantier « Sauvegarde & progression permanente ») ;
  `run/metaProgress.ts`, `CURRENT_STATE.md` §15, `GAME_DESIGN.md` §15.

### D5 — Or monnaie unique, Runes supprimées, améliorations achetées à la Forge

- **Statut** : Active (Or seule monnaie ; améliorations propres à la run,
  jamais sauvegardées). Remplacée : la monnaie Rune, la boutique
  d'amélioration permanente du menu principal, le talent « Maître de la
  forge » ; et, par **G41** (2026-11-05), le niveau de production des
  unités, le surcoût de recrutement et l'écran de la Forge — la Forge porte
  désormais des technologies militaires globales, les améliorations
  d'unité appartiennent au bâtiment producteur, la Baliste à sa fiche. La
  règle « une amélioration n'augmente pas le prix de ce qu'elle améliore »
  est **de nouveau active**.
- **Contexte** : les améliorations de statistiques s'achetaient avec des
  Runes gagnées à chaque victoire, dans une boutique du menu principal, et
  restaient acquises d'une run à l'autre. Elles ne créaient aucun arbitrage
  pendant la partie, et faisaient doublon avec la progression des talents.
- **Décision** :
  - l'**Or** est la seule monnaie de la run : recrutement, parchemins,
    bâtiments et améliorations ;
  - les Runes sont supprimées (gain, solde, prix, boutique du menu) ;
  - les améliorations deviennent **propres à la run** (`RunState.upgrades`,
    remises à zéro à chaque nouvelle run, jamais sauvegardées) ;
  - elles s'achètent uniquement depuis une **Forge**, un bâtiment construit
    par le joueur, en préparation. La Forge est un point d'accès à une
    boutique globale, pas une source de bonus : plusieurs Forges ne
    cumulent rien ; si toutes sont détruites, les améliorations acquises
    restent actives mais aucun nouvel achat n'est possible avant
    reconstruction ;
  - une amélioration n'augmente plus le prix de ce qu'elle améliore (unité,
    bâtiment, parchemin) — **remplacé pour les unités**, voir « Évolution » ;
  - « Maître de la forge », qui ne réduisait que le coût en Runes, est retiré
    de l'arbre ; ses points sont remboursés au chargement des anciennes
    sauvegardes.
- **Évolution** :
  - la Mine et la Caserne ne s'améliorent plus à la Forge, mais chacune
    depuis sa propre fiche (D6) ;
  - **niveau de production des unités** (refonte « escarmouches » : moins
    d'unités, plus puissantes) :
    - une amélioration d'unité à la Forge élève le niveau auquel les
      **futures** unités de ce type sont produites (boutique, Caserne,
      Camp d'archerie) ;
      elle ne modifie jamais une unité déjà créée ;
    - une unité conserve à vie le niveau, les statistiques et le coût de
      production de sa création (`OwnedUnit.productionLevel`) ;
    - chaque niveau est un vrai gain de puissance et **augmente le coût de
      recrutement des futures recrues** (Fantassin et Archer +1 or, Mage
      +3, Sentinelle +10 par niveau) ;
    - un niveau coûte `7 × 2^niveau` à la Forge (7 / 14 / 28…) ;
    - les bâtiments et les parchemins gardent leurs règles (pas de
      surcoût, barème 1 / 2 / 4…).
- **Raison connue** : créer une vraie tension économique pendant la run —
  investir dans une amélioration **ou** acheter des unités et des bâtiments
  pour survivre — et séparer clairement les rôles : talents pour la
  progression permanente et les règles, Forge pour l'investissement
  économique de la run.
- **Aujourd'hui** (voir G41 pour le modèle complet) :
  - Or de départ 20 (25 avec « Or de départ », voir D7) ; Forge 10,
    Mine 20, Caserne 15, Camp d'archerie 15, Maison 5, Tour 20, Église 35 ;
  - la Forge recherche Armes forgées I et Armures forgées I ; la Baliste
    s'améliore depuis sa fiche (1 / 2 / 4 / 8… or) ; les unités tirent leurs
    bonus du niveau de leur producteur et des technologies, à coût de
    recrutement fixe ;
  - `MetaProgress` ne contient plus que la progression permanente ; les clés
    `upgradeRunes` / `unitUpgrades` des anciennes sauvegardes sont ignorées.
- **À ne pas faire** :
  - ne pas réintroduire de monnaie permanente qui achèterait des
    améliorations de statistiques hors de la run ;
  - ne pas faire dépendre la puissance des améliorations du nombre de Forges ;
  - ne pas réintroduire un surcoût de recrutement lié à la puissance sans
    décision explicite (G41).
- **Sources** : `run/runUpgrades.ts`, `run/runState.ts`,
  `run/metaProgress.ts` (`REMOVED_TALENT_REFUNDS`), `data/buildings.ts`,
  `CURRENT_STATE.md` §6, §7 et §14 ; G41.

### D6 — Améliorations de la Mine et de la Caserne propres à chaque bâtiment

- **Statut** : Active pour la Mine et la Tour (niveau par exemplaire ;
  l'Église n'a plus d'amélioration) ; **remplacée par G41** (2026-11-05)
  pour les producteurs
  (Caserne, Camp d'archerie, Sanctuaire, Écurie) : un seul niveau par type,
  global à la run, qui améliore leur roster.
- **Contexte** : la Mine et la Caserne s'amélioraient à la Forge, d'un
  niveau global partagé par tous les exemplaires.
- **Décision** (demande d'Antoine) :
  - chaque Mine et chaque Caserne a son **propre niveau**, acheté depuis sa
    fiche, en préparation (règle étendue ensuite au Camp d'archerie, à la
    Tour et à l'Église) ;
  - deux bâtiments du même type peuvent avoir des niveaux différents ;
  - la Mine garde l'ancien barème, compté par bâtiment : 25 / 50 / 100… La
    Caserne et le Camp d'archerie n'ont plus qu'une amélioration,
    Niv. 1 → Niv. 2 pour 20 or (D7).
- **Raison connue** : les bâtiments doivent porter leur propre logique de
  fiche et d'amélioration ; la Forge doit tendre vers les améliorations
  d'unités (D5).
- **Aujourd'hui** : Mine : 3 à 7 or toutes les 60 s de simulation au niveau
  1 (Survie en temps réel, G11), +2 / +2 par niveau, sans plafond, par la
  file de la Mine (20 s, G41) ; Caserne et Camp d'archerie : voir D7 et
  G41. Ces valeurs sont de l'équilibrage, pas une décision.
- **Sources** : `run/buildingUpgrades.ts`, `run/mineUpgradeEffects.ts`,
  `data/buildings.ts`, `CURRENT_STATE.md` §6.

### D7 — Départ de run, population et bâtiments de recrutement

- **Statut** : Active.
- **Contexte** : la run commençait avec 1 Fantassin, 15 or et 10 places de
  population ; toutes les unités de base se recrutaient sans condition, et
  la Caserne produisait des Fantassins à intervalle régulier pendant la
  bataille.
- **Décision** (demande d'Antoine) :
  - **départ** : 20 or, **3 Hommes d'armes** (unité `fantassin` renommée à
    l'affichage, 2026-11-01 ; 4 Fantassins avant) de niveau 1, population maximale
    **5** (`PLAYER_BASE_POPULATION`), aucun bâtiment. La run commence donc à
    **4 / 5** (2026-11-01 : 3 / 5 avec 3 Hommes d'armes et le Héros, puis
    0 / 5 avec le Héros seul et la Baliste, G6) ;
  - **Maison** : 5 or, +2 de population maximale (5, 7, 9…), aucune Maison
    gratuite.
    Avec une seule place libre au départ, elle est la première réponse à la
    contrainte de population ;
  - **recrutement** : un bâtiment possédé est requis pour recruter
    certaines unités. Fantassin → Caserne, Archer → Camp d'archerie, Mage
    → Église ; la Sentinelle garde sa règle (C4). Sans le bâtiment, le
    bouton reste visible mais désactivé, avec la raison en infobulle ; la
    même règle est vérifiée à l'achat. Les unités déjà possédées, dont
    l'armée de départ, ne sont jamais retirées ;
  - **Caserne** : 15 or, 3 × 3, débloque le Fantassin et en produit 1 par
    manche au Niv. 1, 2 au Niv. 2. Une seule amélioration, 20 or, Niv. 2
    maximum, sans PV ni autre bonus. Depuis le 2026-11-01 (B8) : Piquier au
    Niv. 1 (1 Piquier produit), Fantassin au Niv. 2 (1 Piquier et 1
    Fantassin produits) ;
  - **Camp d'archerie** : mêmes règles pour l'Archer (15 or, 3 × 3, 1 puis
    2 Archers par manche, amélioration 20 or, Niv. 2 maximum) ;
  - **production** : une fois par manche, au début de la bataille, sans
    minuteur. Le quota est limité par la population et les cases libres ;
    un **lot partiel est volontaire** (une place pour un quota de 2 →
    1 unité produite, l'autre attend et sort si une place se libère pendant
    la bataille). Le quota restant est perdu à la fin de la bataille, sans
    report ;
  - **Église** : 35 or ; elle débloque désormais le recrutement du Mage,
    en plus de son soin et de ses améliorations (et ceux de l'Oracle et du
    Vengeur depuis le 2026-11-01, B7 et B9). Depuis le 2026-11-01, la
    Caserne débloque le Piquier, et le Fantassin seulement au Niv. 2 (B8,
    PROVISOIRE).
- **Raison connue** :
  - le départ à 4 / 5 force un choix immédiat : Maison + Caserne ou Maison
    + Camp d'archerie (20 or ; 16 et 14 bois depuis G5, à ramasser et
    déposer d'abord depuis G6 / G7). Caserne + Camp d'archerie (30 or) est
    volontairement impossible au départ ;
  - le Mage devient une unité plus tardive, derrière une Église plus chère.
- **Aujourd'hui** : valeurs dans `config/constants.ts`
  (`PLAYER_BASE_POPULATION`), `run/runState.ts` (`STARTING_GOLD`,
  `STARTING_FANTASSIN_COUNT`) et `data/buildings.ts` (`production`,
  `recruitmentUnlock`, `maxUpgradeLevel`). Le talent « Or de départ »
  ajoute toujours 5 or. Les montants restent de l'équilibrage.
- **À ne pas faire** :
  - ne pas donner de Maison gratuite au départ ;
  - ne pas réintroduire de production à intervalle régulier ;
  - ne pas disperser les conditions de recrutement dans l'interface : elles
    viennent des données (`BuildingDef.recruitmentUnlock`, lues par
    `producibleUnits` de `data/production.ts` depuis le retrait de
    `run/recruitment.ts`, G40).
- **Sources** : `data/buildings.ts`, `data/production.ts`,
  `sim/systems/buildingProduction.ts`, `run/runState.ts`,
  `config/constants.ts`, `CURRENT_STATE.md` §2, §4 et §6.

### D8 — Murailles du joueur

- **Statut** : **Abandonnée** le 2026-11-02 (décision d'Antoine : système
  devenu trop complexe et incohérent). Tout le code du Wall V1 est supprimé
  et remplacé par la Palissade V2 (G23) ; les anciens murs des cartes sont
  ignorés au chargement, jamais convertis. Ce qui suit est **historique**.
- **2026-11-01 — unité canonique d'une case** (demande d'Antoine, migration
  choisie par lui) : **1 segment logique = 1 case** (données, PV, pose,
  sauvegarde, sélection, destruction) ; 25 PV et 0,5 or par case (même
  densité, même prix) ; la **porte** reste une pièce de 2 cases posée sur
  deux cases de mur alignées ; le rendu apparie deux cases voisines d'une
  ligne avec le modèle long natif ; les anciennes cartes sont migrées au
  chargement. Les points ci-dessous qui parlent de segments 2 × 1 et de
  demi-segments sont historiques.
- **Décision** (demande d'Antoine, choix tranchés avec lui) :
  - murailles KayKit du dossier « neutral » = constructions du **joueur**
    (visuel non teinté), 50 PV, rôle unique : bloquer le déplacement ;
  - segment droit **2 × 1** à l'échelle native (historique, voir ci-dessus), pose par **tracé continu**
    (une portion par clic, axe dominant, tout ou rien par portion, fermeture
    sur le point de départ ; préparation et éditeur) ;
  - un **mur** bloque **les deux camps** (on contourne ou on passe par une
    porte) ; les tirs passent ;
  - une **porte** est un passage pour **son** camp seulement : ouverture
    automatique à l'approche d'un allié, trajets alliés à travers même
    fermée, collision seulement une fois assez ouverte ; toujours fermée pour
    l'adversaire, qui doit la détruire. Remplaçable sur un segment de mur
    (prix de la porte, mur non remboursé) ;
  - virages = vraies pièces de coin KayKit `wall_corner_B_outside` /
    `_inside` (arc de 120° ajusté dans une case, choix d'Antoine), emprise
    1 × 1, comptées comme un segment ;
  - longueur EXACTE demandée (choix d'Antoine, remplace l'aimantage) :
    tronçon impair complété par un demi-segment d'une case (`wall_half`,
    segment KayKit comprimé à mi-longueur, le pack n'ayant aucun mur d'une
    case) ; ½ or par case droite ; extrémités d'un tracé ouvert finalisées en
    pièces droites à la sortie du tracé ;
  - **reprise** d'une extrémité existante (préparation et éditeur) :
    connecteurs dérivés des pièces posées (aucun champ de sauvegarde), même
    découpage qu'un tracé en une fois, coût net, PV en pourcentage
    conservés ; pas de jonction en T ; une porte n'est jamais recomposée ;
  - créneaux vers l'**extérieur** : enceinte fermée = intérieur du
    polygone ; tracé ouvert = côté de la Baliste (portion la plus proche),
    un seul côté pour tout le tracé — **priorité à la continuité**, jamais un
    bras retourné au passage d'un coin (décision d'Antoine) ;
  - les ennemis les ciblent **comme tout bâtiment** (cible la plus proche),
    sans IA dédiée ;
  - elles ne comptent pas pour la défaite ;
  - coût **provisoire** : 1 or par segment (`BuildingDef.cost`).
- **Raison connue** : construire des enceintes sans multiplier les clics et
  sans nouvelle IA.
- **Historique** : une première version laissait les alliés traverser les
  murs (règle par équipe) ; remplacée à la demande d'Antoine par des murs
  bloquants pour tous et des portes par équipe.
- **Animation de porte** : le pack KayKit n'a **aucun** clip ; les deux
  battants du modèle sont tournés par code (décision d'Antoine, `ASSETS.md`).
- **À ne pas faire** : ne pas ajouter d'attaque, d'aura ou d'effet aux
  murailles sans nouvelle décision.
- **Sources** (supprimées le 2026-11-02) : `core/wallTrace.ts`,
  `render/wallVisuals.ts`, `sim/systems/gates.ts`, mode Muraille de
  `main.ts`.

---

## E. Placement, carte et éditeur

### E1 — Manipulation directe pendant le placement

- **Statut** : Remplacée pour le placement (la phase de placement a été
  retirée du code le 2026-11-04, G40) ; Active comme principe : les
  gestes directs (clic, glisser, rectangle, double-clic) sont ceux du jeu
  en temps réel et de l'éditeur.
- **Contexte** : le premier placement passait par un bandeau de jetons à
  cliquer, à côté du plateau.
- **Décision** : manipuler directement les unités 3D : clic pour
  sélectionner, clic sur une case pour déplacer. Le glisser-déposer, la
  sélection multiple et la vente par glisser ont été ajoutés ensuite.
- **Raison connue** : le bandeau était jugé « pas naturel ».
- **Aujourd'hui** : appliqué aux unités et aux bâtiments du joueur.
- **À ne pas faire** : ne pas revenir à un bandeau de jetons séparé du
  plateau.
- **Sources** : archive (« Phase de placement ») ; `main.ts`,
  `CURRENT_STATE.md`.

### E2 — Collision des décors : emprise rectangulaire, props traversables

- **Statut** : Remplacée pour les décors par E8 (plus aucun décor ne
  bloque) ; Active pour l'emprise rectangulaire des obstacles qui bloquent
  encore (« Obstacles / structures »).
- **Contexte** : les premiers obstacles avaient une emprise approximative ;
  plus tard, des props décoratifs bloquaient le placement.
- **Décision** :
  - la collision d'un obstacle bloquant est un **rectangle de cases** qui
    correspond à ce que le joueur voit occupé ; il bloque à la fois le
    mouvement et la ligne de tir ;
  - les **props** sont traversables ; rochers, arbres et bâtiments restent
    bloquants.
- **Raison connue** :
  - la collision doit correspondre à l'emprise visible ;
  - un prop qui empêchait de déplacer une unité était un bug, d'où la décision
    de rendre les props traversables.
- **Évolution** :
  - la position d'un décor est désormais libre (plus forcément alignée sur un
    coin de case) ;
  - sa rotation est purement visuelle ;
  - le principe « emprise rectangulaire » demeure.
- **Sources** : archive (« Obstacles », « Props traversables ») ;
  `config/constants.ts` (`isCollidableObstacle`, `obstacleCenter`,
  `obstacleBounds`), `sim/geometry.ts`.

### E3 — Rotation des décors dans l'éditeur

- **Statut** : Remplacée (mode gizmo W/E) / Active (anneau et Ctrl+molette).
- **Contexte** : la rotation libre passait par un mode du gizmo, basculé avec
  W/E, devenu inutilisable.
- **Décision** :
  - remplacer ce mode par un anneau à glisser autour du décor ;
  - ajouter Ctrl+molette (pas fin avec Maj) ;
  - conserver R / « Tourner 90° ».
- **Raison connue** : l'ancien mode n'offrait plus de poignée utilisable.
- **Aujourd'hui** : comportement décrit dans `EDITOR.md` §9. R / « +90° (R) »
  partent désormais de l'orientation affichée et sont annulables, comme
  l'anneau et Ctrl+molette.
- **Sources** : `editor/`, `main.ts`, `EDITOR.md`.

### E4 — Agrandissement progressif de la carte

- **Statut** : **Retirée du code** le 2026-11-04 (G40 ; `run/mapExpansion.ts`
  supprimé, `RunState.mapExpansion` disparu, KI-27 sans objet). La
  question des runs longues (plusieurs cartes, biomes) reste Ouverte ; une
  réintroduction se ferait depuis l'historique Git, pas depuis ce qui
  suit, qui décrit le comportement retiré.
- **Contexte** : il fallait que la carte accompagne la croissance de la
  bataille.
- **Décision** :
  - la carte s'agrandit après chaque vague gagnée, selon un cycle de trois
    étapes (profondeur des zones de spawn, largeur, champ de bataille) ;
  - à l'étape C (champ de bataille), **chaque camp recule d'une case** vers
    son bord, avec tout ce qu'il contient (territoire, décors, bâtiments,
    Baliste) ; les deux nouvelles rangées vont au champ de bataille.
- **Remplacé** : la règle d'origine gardait le camp joueur fixe et reculait le
  camp ennemi de deux cases (Antoine préférait alors translater le camp
  ennemi plutôt qu'étirer la carte). Sur un plateau centré, elle épaississait
  la bordure derrière le joueur et rognait la zone ennemie (ancien KI-25).
  Antoine a choisi l'étape C symétrique.
- **Raison connue** : garder une bordure neutre d'une case autour de chaque
  zone de camp, et deux camps de même taille, à toutes les étapes. La logique
  d'ensemble du cycle reste **peu documentée**.
- **Aujourd'hui** : appliqué au jeu réel uniquement, sur l'arène du Mode
  survie, dont la forme (trous) et le territoire dessiné suivent chaque
  étape. Son rôle sur les runs longues reste ouvert. **Désactivé dans
  toute la Survie** depuis le passage en temps réel continu (choix
  d'Antoine, 2026-11-01, G6 puis G10), arène comprise (`?map=arena`) ; le
  code de `run/mapExpansion.ts` reste.
- **Sources** : archive (« Agrandissement progressif de la map ») ;
  `run/mapExpansion.ts`, `CURRENT_STATE.md` §11.

### E5 — Territoire par cases, couche séparée du terrain

- **Statut** : Active (territoire de la carte et éditeur) / Ouverte
  (territoire dynamique de run).
- **Contexte** : la zone de placement du joueur était un rectangle recalculé
  à partir de la taille de la carte et de la profondeur de spawn, et le camp
  d'une unité de l'éditeur dépendait de la moitié du plateau (`z ≥ 0`). Ces
  deux règles divergeaient, et aucune ne pouvait décrire une carte
  irrégulière ni un territoire qui s'étend.
- **Décision** :
  - le territoire est une **liste creuse de cases** avec un camp
    (`MapDef.territory`), **séparée du terrain** (`cells`) et dans la même
    convention de coordonnées ;
  - une case **sans entrée est neutre** ; neutre n'est pas un troisième camp ;
  - une carte **sans** territoire garde les **bandes historiques** en repli,
    calculées à la volée ; `[]` est un territoire explicitement vide ;
  - le repli n'est **jamais matérialisé** par un simple enregistrement ; il
    l'est au premier vrai changement, puis la modification s'applique ;
  - le même territoire sert au placement en jeu, au rendu des zones et au
    camp des unités de l'éditeur ;
  - dans l'éditeur, le camp d'une unité est fixé **à la pose et au
    déplacement** par le territoire de sa case ; une case neutre est
    interdite ; les unités et la Baliste déjà présentes sont **conservées**
    telles quelles, même hors de leur territoire, jusqu'à leur prochain
    déplacement ;
  - la Baliste de l'éditeur appartient au joueur ; un déplacement exige une
    empreinte 3×3 entièrement en territoire joueur.
- **Raison connue** : retenue à l'audit du chantier Territory :
  - même grille exacte que le placement, et vérification d'une emprise case
    par case ;
  - extension future par simple ajout de cases ;
  - séparer le territoire du terrain évite de réécrire le terrain quand le
    territoire change, et de devoir synthétiser des cellules pour une carte
    qui n'en a pas ;
  - le repli et la conservation des entités existantes gardent les anciennes
    cartes valides sans les modifier en silence.
- **Aujourd'hui** :
  - appliqué au placement en préparation (unités, bâtiments), au rendu des
    zones et à l'éditeur ;
  - le Mode survie utilise le territoire dessiné de son arène. Il suit
    l'agrandissement A/B/C : la carte agrandie porte un territoire
    transformé (A et B élargissent les zones en repoussant la bordure
    neutre, C fait reculer la zone ennemie avec la partie ennemie). Une carte
    sans territoire garde le repli par bandes ;
  - les zones restent visibles en préparation et en bataille ;
  - **ouvert** : territoire propre à la run (`RunState.territory`) et
    croissance ou conquête réelle du territoire au fil des vagues.
- **À ne pas faire** :
  - ne pas revenir à un camp déduit de la position (`z ≥ 0`) ;
  - ne pas fusionner le territoire dans `cells` ;
  - ne pas matérialiser le repli à l'enregistrement, ni changer en silence
    le camp ou la position d'entités chargées.
- **Sources** : `config/territory.ts`, `config/mapDef.ts`,
  `editor/editorState.ts`, `editor/mapSerializer.ts`, `main.ts`
  (`isValidPlacementTile`), `render/board.ts`, `EDITOR.md` §4,
  `CURRENT_STATE.md` §11 (le suivi du territoire par
  `run/mapExpansion.ts` a disparu avec l'agrandissement, G40).

### E6 — Aspect des décors fixé par leur position

- **Statut** : Active.
- **Contexte** : un décor sans rotation enregistrée (la grande majorité)
  tirait au hasard son orientation, la forme d'un rocher ou la hauteur d'un
  arbre à chaque affichage. L'éditeur, « Tester le scénario » et le jeu ne
  montraient donc pas la même chose, et l'arène changeait d'une session à
  l'autre.
- **Décision** (choisie par Antoine parmi trois options) : l'aspect d'un
  décor est tiré d'une graine calculée à partir de sa position, de son type,
  de son modèle et de sa taille. Une `rotationY` explicite reste
  prioritaire.
- **Conséquence acceptée** : déplacer un décor dans l'éditeur lui donne un
  nouvel aspect ; pour fixer un angle, le tourner (il est alors enregistré).
- **Aujourd'hui** : même aspect dans l'éditeur, « Tester le scénario », le
  Mode survie et d'une session à l'autre ; l'agrandissement de la carte
  fige la graine (`appearanceSeed`) des décors qu'il déplace.
- **À ne pas faire** : ne pas réintroduire `Math.random` dans les fabriques
  de décors.
- **Sources** : `config/constants.ts` (`obstacleAppearanceSeed`),
  `render/obstacleFactory.ts`, `EDITOR.md` §6 (le cas « objet déplacé par
  l'agrandissement » n'existe plus depuis G40).

### E7 — Relief 2.5D : falaises infranchissables, pentes, combat 2D

- **Statut** : Active (prototype). Ouverte : avantage de hauteur, ligne de
  vue en 3D, usage sur la future grande carte circulaire.
- **Contexte** : préparer une grande carte circulaire avec du relief, sans
  toucher aux vagues, au combat ni à l'équilibrage.
- **Décision** (cahier des charges d'Antoine) :
  - une altitude par case (niveaux 0 à 2 au départ, 0 à 3 depuis le
    2026-10-29 ; un niveau = une demi-case), jamais
    d'empilement ; champ `elevationCells` optionnel et sparse, toute carte
    ancienne reste plate ;
  - falaise infranchissable entre deux niveaux, pente traversable d'un
    niveau au suivant dans les deux sens, quatre orientations ; pathfinding
    déterministe qui connaît les deux ;
  - **continuité dérivée des coins** (correction d'Antoine) : chaque case a
    une hauteur à ses coins NW, NE, SW, SE ; deux cases se raccordent si
    leur arête commune a les mêmes hauteurs aux deux extrémités, sinon c'est
    une falaise. Aucune règle propre aux côtés de pente : deux pentes
    parallèles forment une rampe large ; une diagonale n'est franchissable
    que si les quatre arêtes autour du coin se raccordent ;
  - **pas de corps à corps à travers une falaise**, même critère d'arête ;
  - bâtiments et Baliste seulement sur une emprise plate à un seul niveau ;
    une palissade (G23) suit le relief mais ne franchit pas une falaise ;
  - **aucun avantage de hauteur** et **ligne de tir 2D** : le combat est
    inchangé, seule la trajectoire visuelle des projectiles suit le relief ;
  - pas de pont, d'escalier ni de chute ;
  - **pentes de coin** (demande d'Antoine, dessin de référence) : un coin
    haut, triangulation coin extérieur bas ↔ coin intérieur haut, hauteur
    gameplay calculée sur les mêmes triangles que le mesh ; premier outil :
    pinceau « Plateau niv.1 — 4×4 » (générateur générique, seul 4 × 4 / 0 → 1
    exposé ; depuis remplacé par Surélever / Abaisser) ;
  - **pinceau continu et autotiling** (demande d'Antoine, validés) : la
    forme est l'union des cœurs peints, le contour est re-tuilé par un
    autotiler unique fondé sur les hauteurs de coins ;
  - **UX de sculpture** (demande d'Antoine) : deux outils principaux,
    **+1 Surélever** / **−1 Abaisser** (une couche par trait, empilables
    trait après trait, 0 à 2 à l'époque), qui fabriquent eux-mêmes
    plateaux, pentes et coins ; Pente, Coin extérieur et Coin intérieur
    deviennent des ajustements secondaires (retirés depuis, voir
    2026-10-29 ci-dessous) ; Monter / Descendre retirés de l'interface ;
    un seul algorithme (`sculptRelief`) pour butte et creux ; une liaison
    diagonale bloquée par une case occupée refuse le tampon (plus de
    falaise silencieuse) ;
  - **coins intérieurs** NEi / NWi / SEi / SWi (un coin bas, validés par
    Antoine) : au creux d'une forme en L, la case de transition a 3 coins
    hauts, sans forme sans falaise parmi les autres types ; ~~posables aussi à
    la main (outils Coin extérieur / Coin intérieur)~~ (outils retirés, voir
    ci-dessous) ;
  - **Décidé** par Antoine (2026-10-29) : **quatre niveaux, 0 à 3**
    (`TERRAIN_LEVEL_MAX` = 3, pas inchangé : niveau 3 à y = 1,5), sans type
    spécial pour le niveau 3 ; **2026-11-01 : Monter une case, Descendre une
    case et Pente restaurés** (demande d'Antoine, en complément des pinceaux,
    sur le même modèle de cases et le même verrou, sans autotuilage) ;
    outils manuels **Pente**, **Coin extérieur**
    et **Coin intérieur** retirés de l'éditeur : l'autotiling de la
    sculpture est la seule façon de produire pentes et coins. Les formes
    (pentes cardinales, coins extérieurs et intérieurs) restent dans le
    moteur, et une ancienne carte qui en contient se charge à l'identique.
- **Validé provisoirement** : une « selle » (deux zones de plateau qui ne se
  touchent que par un coin) est comblée en plateau plutôt que d'ajouter un
  type ; la case comblée est signalée dans l'aperçu (orange).
- **Validé** par Antoine (coins manuels) : l'outil exige que les quatre
  arêtes se raccordent (pentes cardinales avant le coin) ; deux outils
  (Coin extérieur, Coin intérieur), déduction limitée à la famille choisie.
- **Décidé** par Antoine (sculpture) : +1 / −1 réellement réversibles et
  terrain canonique (il ne dépend que des hauteurs logiques, pas de
  l'historique) ; tailles 1×1 et 4×4 ; sculpture autorisée jusqu'au bord de
  carte, pinceau coupé à la carte, bord vertical accepté — **annule** la
  décision précédente « transition hors carte = tampon refusé » ;
  ~~propagation dans le sens du trait, +1 jusqu'au point haut d'une pente~~
  (passe précédente) : remplacés par les couches logiques par case.
- **Validé** par Antoine (sculpture) : hauteur logique **par case** (une
  couche par trait ; par sommet de grille, elle créait une arête de niveau 2
  à la jonction de deux traits voisins) ; géométrie entièrement dérivée des
  couches ; changement de côté d'une pente lors d'une canonicalisation,
  s'il est visible dans l'aperçu ; +1 au niveau 2 sans effet, puis −1 =
  descente normale ; **sculpter une zone ancienne la normalise** (une
  falaise ancienne touchée devient définitivement canonique) ; un **trou**
  n'est plus jamais bloquant : bord local, comme le bord de carte (face
  verticale, aucune transition ni donnée dans le trou, toujours
  infranchissable) — **annule** « transition touchant un trou = tampon
  refusé ».
- **Choix d'implémentation à valider** (sculpture) :
  - où vont les pentes (règle du rendu canonique) : une zone enclavée garde
    son plat, les pentes vont dans la zone qui l'entoure (profondeur depuis
    le bord ou un trou) ; à égalité, la plus haute garde son plat. Effets :
    rogner le bord d'un plateau (zone ouverte sur la plaine) met la pente
    dans la case rognée ; un creux qui finit par rejoindre la plaine, le
    bord ou un trou change de côté de pente sur tout son pourtour (visible
    dans l'aperçu) ;
  - donnée persistante minimale : `MapDef.reliefLogic`, seulement les cases
    dont la couche diffère de celle déduite du relief (niveau d'une case
    plate, bas d'une pente) ;
  - pendant un trait, le pinceau vise le terrain du début du trait ; dans
    le vide (hors carte, trou), il suit un plan de travail à la hauteur des
    cases voisines ; un pinceau entièrement dans le vide est
    neutre (ni aperçu, ni refus, ni entrée d'historique).
- **Choix d'implémentation à valider** (pris pendant le chantier) :
  - une case portant un objet (bâtiment, Baliste, obstacle / structure,
    unité) ne change pas d'altitude dans l'éditeur (règle recommandée par
    Antoine) ; depuis E8, un décor ne verrouille plus rien ;
  - ~~les côtés d'une pente sont des falaises sur toute leur longueur~~ :
    **annulé** par Antoine, remplacé par la continuité dérivée des coins ;
  - seuil de raccord physique `SLOPE_SIDE_BLOCK_THRESHOLD` (un quart de
    niveau, **validé provisoirement** par Antoine) :
    le mur de collision commence là où l'écart l'atteint (pas de mur
    invisible au pied d'un flanc de pente) ; le pathfinding bloque l'arête
    entière ;
  - corps à corps = portée d'attaque ≤ `MELEE_CONTACT_RANGE` (1,5 case,
    aucun champ dédié dans `data/units.ts`), via `isMeleeAttack` ; plateau
    sans rampe hors d'atteinte du corps à corps : **validé** par Antoine ;
  - ~~outil Pente : orientation déduite des voisins quand une seule
    convient~~ (outil retiré le 2026-10-29) ;
  - falaises sans épaisseur (segments) : une pente d'une case laisse passer
    exactement un Fantassin (rayon 0,5) ;
  - les plateaux sont éclaircis de 15 % par niveau pour rester lisibles vus
    du dessus ;
  - lisibilité sans grille : flancs (falaises, bord, trous) en terre sombre
    assombrie vers le pied, au lieu de l'herbe ; pentes voilées de 18 % à
    pleine inclinaison (sinon une pente face au soleil se confond avec un
    plat) ; éclairage de la scène inchangé ;
  - surfaces visuelles du sol séparées du relief (`render/groundSurfaces.ts`),
    choix automatique déterministe par case ; palette
    **classique** par défaut ; lot exploratoire de 10 textures générées
    (`tools/ground-textures/`) et palettes `variee`, `stylisee`, `pixel`,
    `catalogue` seulement pour comparaison (`?sol=`). **Ouvert** : textures
    et palette à garder (tranché pour la matière `living`, voir plus bas) ;
  - **peinture manuelle des surfaces** dans l'éditeur (2026-10-29, outil
    Surface) : donnée optionnelle et clairsemée (`MapDef.surfaceCells`,
    seulement les cases peintes, identifiants stables) ; la surface
    peinte prime, `?sol=` ne sert plus que de repli de debug sur les cases
    non peintes ; la peinture n'habille que le **dessus** des cases, les
    flancs gardent leur logique propre (une falaise ne change pas quand on
    peint le plateau) ; « Par défaut » = la surface d'origine du jeu, jamais
    écrite ; `terre-strates` seulement dans la section Expérimental (elle
    raye un dessus de case). Purement visuel, sans effet de jeu ;
  - **rendu du terrain** (2026-10-29, `?terrain=`) : « grille logique ≠
    silhouette visuelle », même carte et mêmes règles, seul le mesh affiché
    change. **Décidé** (Antoine) : `faceted-plus` (bords et trous facettés,
    jupe des vraies ruptures intérieures) est le rendu par défaut ; la jupe
    ne traite que les vraies ruptures verticales, les anneaux de pentes de
    la sculpture et les rampes restent fidèles ; `organic` (facettes sur les
    plats) abandonné, gain invisible à la caméra de jeu ; `grid` et
    `faceted` restent des témoins de comparaison et de debug.
    **Ouvert** : ombres portées du terrain (`faceted-plus-shadow`,
    expérimental, jamais par défaut), à juger sur une vraie carte chargée ;
  - **transitions entre surfaces** (2026-10-29, `?surfaceBlend=`) : rendu
    seulement, dérivé de `surfaceCells` (aucune donnée, outil Surface
    inchangé) ; **priorité visuelle** centralisée (`BLEND_PRIORITY`,
    `render/surfaceBlend.ts`) : terre au-dessus des herbes, herbes
    travaillées au-dessus de l'herbe par défaut, jamais l'ordre de peinture.
    **Décidé** (Antoine) : `irregular` (bord net, polygonal, sans
    transparence) est la transition par défaut ; `feather` (fondu) abandonné,
    trop flou pour la direction low-poly ; `hard` reste un témoin. Largeur
    visée d'un chemin 1×1 : environ 1,1 à 1,3 case (emprise logique encore
    crédible) ; une surface peinte jusqu'au bord ou jusqu'à un trou continue
    sur la lèvre facettée, la falaise garde le matériau de flanc ;
  - **matière du sol** (2026-10-30, `?groundLook=`, `?look=`) : rendu
    seulement, rien n'est enregistré. **Décidé** (Antoine) : `living` est la
    direction retenue — variation macro en coordonnées monde, seconde
    lecture de texture, Irregular, herbes unifiées (herbe classique ; dense
    et prairie claire sont des états de la même herbe), terre battue comme
    terre principale, accents matière, usure discrète au bord des chemins,
    palette Surface simplifiée aux vignettes calculées. Combinaison de
    référence : `?look=stylized&groundLook=living`, toujours par l'URL (le
    rendu sans paramètre n'a pas changé). Les paramètres de debug
    (`look=baseline`, `stylized`, `stylized-strong` ; `groundLook=baseline`,
    `layered`, `living`) restent tant que la direction artistique n'est pas
    terminée ; `groundLook=macro`, étape intermédiaire, existe encore (son
    retrait n'est pas décidé). Les anciens identifiants de surface, masqués
    dans la palette `living`, se chargent, se rendent et s'enregistrent sans
    migration ni changement de sens. **Règle artistique** : pas d'accents
    3D automatiques ; seulement quelques rochers KayKit posés à la main,
    rares, d'au moins 0,6 case environ ; fleurs, champignons, plantes
    Kenney, plantes aquatiques et cailloux Kenney ne sont pas utilisés pour
    l'instant. Points parqués : `ROADMAP.md` §7 ;
  - **habillage du relief** (2026-10-31, `?relief=`) : rendu seulement,
    dessus inchangés (sol logique exact), rien n'est enregistré.
    Direction provisoire (Antoine, 2026-10-31) : `hybrid` (collines et
    roche de `massif`, bords d'île de la profondeur de `roche`).
    **Ouvert** : ombres du relief activées ou non (`&reliefShadows=`) ;
    `roche` et `massif` restent en comparaison ; le rendu par défaut reste
    `baseline` tant qu'Antoine n'a pas validé ;
  - **catalogue élargi, richesse et lisières** (2026-10-31) : pavés, sable,
    sol rocheux, sol volcanique, lave et eau sont des surfaces comme les
    autres (rendu seulement, identifiants stables dans `surfaceCells`).
    **Règle maintenue** : une surface ne bloque rien, eau et lave comprises ;
    les rendre bloquantes changerait cette règle (cadrage : `ROADMAP.md`,
    surfaces bloquantes). Direction visuellement validée (Antoine,
    2026-10-31) : `look=stylized`, `groundLook=rich`, `surfaceBlend=lisiere`,
    `relief=hybrid` ; consolidée le même jour (biseaux low-poly, diagonales
    continues, alternance de deux tons, coût de l'éditeur). `lisiere` est retenue
    devant `melange` (qui reste un témoin). **Décidé** (Antoine,
    2026-11-02) : rendu **par défaut** `look=stylized`, `groundLook=rich`,
    `surfaceBlend=organic`, `relief=hybrid`, `surfaceBorder=marquee`
    (`main.ts`, `OFFICIAL_LOOK`) ; les paramètres restent des surcharges de
    laboratoire ; `hills=organic` reste expérimental, jamais par défaut.
    **Décidé** (Antoine, 2026-11-06) : `groundLook=meadow` remplace `rich` comme
    rendu par défaut (herbe plus profonde, variantes organiques, touffes
    instanciées, brume atmosphérique en jeu avec fond assorti) ; `rich` reste
    disponible comme comparaison et débogage, sans touffes ni brume, et
    `?atmosphere=clear` compare sans brume. L'éditeur garde un fond noir, sans
    brume ni touffes, pour rester un outil lisible.
    **Décidé** (Antoine, 2026-11-06, Graphic Lab V2 clos) : après
    comparaison de trois presets sur le même état de jeu (`clear`,
    `atmospheric`, `moody` ; `render/visualPreset.ts`), **`atmospheric` est le
    rendu officiel par défaut**, sans paramètre d'URL : `meadow`, densité
    d'herbe actuelle (environ 3 300 à 3 500 touffes selon la graine, valeur
    de référence), brume et lumières `atmospheric` telles quelles (la brume
    est subtile à dessein), fond assorti, correction des reflets des `.obj`
    (plus de retour aux anciens highlights blancs). `clear` et `moody`
    restent des presets de développement et de comparaison, jamais le rendu
    officiel ; `moody` pourra servir plus tard de base (biome, événement,
    ambiance, variante de carte) sans qu'aucune mécanique n'en dépende. Pas
    de bloom ni de post-traitement. L'éditeur garde les lumières
    d'`atmospheric` quel que soit le preset. Les anciennes questions
    `surfaceBlend=organic` contre `lisiere`, `groundLook=organic` contre
    `rich` et `surfaceBorder` sont closes par les décisions du 2026-11-02 et
    du 2026-11-06 ci-dessus ; `lisiere`, `melange`, `rich`, `organic` et
    `subtile` restent des témoins historiques et de débogage ;
  - **éditeur** : le sol est découpé en morceaux pour qu'un coup de pinceau
    Surface ne reconstruise que la zone touchée ; organisation du rendu
    seulement, sans incidence sur la carte ni le jeu.
- **Conséquences acceptées** : une falaise n'arrête aucun tir ; un
  plateau sans rampe est hors d'atteinte du corps à corps (seuls les tirs
  l'atteignent).
- **Limites connues du prototype** : deux ordres de déplacement qui arrivent
  ensemble devant un passage d'une case (rampe d'une case, comme tout
  passage étroit) peuvent se bloquer, les ordres de déplacement n'ayant pas
  de manœuvre de dégagement (la poursuite en a une) — préférer des rampes
  de deux cases ; les disques d'effets au sol restent plats, à la hauteur
  de leur centre, et coupent le relief sur une pente ou au bord d'une
  falaise.
- **À ne pas faire** : ne pas faire lire la hauteur à `sim/` hors des
  obstacles de falaise ; ne pas ajouter de bonus de hauteur ni de ligne de
  vue 3D sans décision d'Antoine ; ne pas disperser automatiquement des
  accents 3D (plantes, rochers) sur le sol.
- **Sources** : `config/terrainElevation.ts`, `sim/world.ts`,
  `sim/pathfinding.ts`, `render/terrainSurface.ts`,
  `render/terrainCells.ts`, `render/groundLook.ts`, `EDITOR.md` §3,
  `CURRENT_STATE.md` §11.

---

### E8 — Décors purement visuels, traversables, adaptatifs au relief

- **Statut** : Active, sauf pour les **arbres** : leurs cases bloquent le
  passage depuis le 2026-11-02 (G11, demande d'Antoine).
- **Contexte** : des éléments posés pour embellir la carte (arbres,
  rochers, structures) créaient des obstacles invisibles, détournaient les
  unités et bloquaient l'édition du relief.
- **Décision** (Antoine, familles choisies par lui) :
  - « Décor » = purement visuel : jamais bloquant (passage, trajets, tirs,
    placement), il n'empêche pas d'éditer le relief et suit la hauteur du
    terrain à son point d'ancrage (pente comprise, sans inclinaison) ;
  - deviennent des décors : arbres et rochers, relief et forêts, structures
    décoratives, militaire (les buissons, fleurs et accessoires l'étaient
    déjà) ;
  - reclassés en « Obstacles / structures » (bloquants, verrou du relief) :
    angles de muraille décoratifs et clôtures
    (`BLOCKING_STRUCTURE_MODELS`).
- **Conséquences acceptées** : l'arène du Mode survie perd ses 24 arbres et
  7 rochers bloquants (passage, tirs, placement) — changement
  d'équilibrage ; un bâtiment ou une unité peut se poser sur un décor (le
  modèle peut alors traverser visuellement le bâtiment).
- **À ne pas faire** : ne pas redonner une collision à un décor ; un objet
  qui doit bloquer va dans « Obstacles / structures ». Ne pas enregistrer
  d'altitude de décor.
- **Sources** : `config/constants.ts` (`isBlockingMapObstacle`,
  `BLOCKING_STRUCTURE_MODELS`), `sim/world.ts`, `editor/editorState.ts`,
  `editor/editorUI.ts` (`OBSTACLE_CATALOG`), `EDITOR.md` §3 et §6.

### E9 — L'eau, surface infranchissable mais transparente aux tirs

- **Statut** : Active.
- **Contexte** : eau et lave étaient peignables mais franchissables
  (`KNOWN_ISSUES.md` KI-29) ; un lac se lisait comme un obstacle qui n'en
  était pas un.
- **Décision** (Antoine) : l'eau devient un obstacle de **déplacement**,
  sans être confondue avec un bâtiment ou un mur :
  - famille de surfaces `eau` extensible (`isWaterSurface`) ;
  - infranchissable pour toute unité sans `UnitStats.canTraverseWater`
    (faux par défaut pour toutes les unités actuelles) : trajets,
    destination d'un ordre, IA, apparitions ;
  - ne bloque **jamais** les tirs ni la ligne de vue ;
  - aucune unité, aucun bâtiment, aucun mur, pas de Baliste sur
    l'eau (règles centrales de pose étendues).
- **Conséquence** : la règle « une surface ne bloque rien » (E7) a désormais
  une exception, l'eau ; la simulation lit les cases d'eau de la carte
  (`World.setMap`). La lave reste visuelle (ouverte, `ROADMAP.md` §7).
- **À ne pas faire** : ne pas rendre l'eau bloquante pour les tirs ; ne pas
  ajouter de variante d'eau hors de la famille `eau` (elle ne bloquerait
  pas).
- **Sources** : `config/groundSurfaces.ts`, `sim/world.ts`, `sim/geometry.ts`,
  `sim/orders.ts`, `main.ts` (`isValidPlacementTile`), `editor/editorState.ts`.

---

## F. Audio

### F1 — Intégration audio mise en pause après expérimentation

- **Statut** : Historique (mise en pause) / Ouverte (direction future).
- **Contexte** : un moteur audio procédural avait été construit, avec des
  catégories de volume et un écran Paramètres, et des sons de combat et
  d'interface ajoutés.
- **Décision** : ne pas poursuivre l'intégration pour l'instant. Les sons ont
  été débranchés **sans supprimer le moteur**.
- **Raison connue** : le rendu des sons ne convenait pas (« ça ne rend pas
  bien… on verra plus tard »).
- **Aujourd'hui** : moteur présent mais **déconnecté** ; les réglages de son
  existent encore sans effet audible.
- **À ne pas faire** : ne pas présenter l'audio comme définitivement abandonné.
- **Sources** : archive (« Système audio entièrement désactivé ») ; `audio/`,
  `main.ts`, `GAME_DESIGN.md` §15.

---

## G. Direction « Hero RTS Survival »

### G1 — Direction future : Héros, ressources physiques, économie RTS

- **Statut** : Ouverte (direction d'architecture). Une première fondation
  est construite (G4, G5) ; le reste demeure une direction.
- **Direction** (Antoine, 2026-11-01) : le joueur commencera probablement
  avec un **Héros**, quelques soldats et peu ou pas de base. Le Héros
  combat, explore, récupère des ressources, porte une grande part de la
  microgestion et permet l'expansion de la ville. Ressources envisagées :
  **bois, pierre, or**. À terme, économie plus classique de RTS : bâtiments,
  production, améliorations, ressources physiques.
- **Conséquences** : la Boutique actuelle n'est probablement **pas** le
  modèle final ; ne pas l'étendre d'une façon qui la rendrait difficile à
  remplacer.
- **À ne pas faire maintenant** : ne pas retirer la Boutique ; pas
  d'économie RTS complète, de multi-joueur ni de monde ouvert
  (`ROADMAP.md` §6 bis). Héros, bois et pierre : fondation provisoire
  depuis le 2026-11-01 (G4, G5).

### G2 — Camps : quatre couleurs joueur et un camp Neutre ; allégeance séparée de la faction visuelle

- **Statut** : Active (fondations).
- **Décision** (Antoine, 2026-11-01) : camps joueurs **Rouge, Bleu, Vert,
  Jaune** ; camp **Neutre** (occupants de la carte, camps PvE, unités à
  farmer, à terme ressources ou objectifs), couleurs **brun + gris**, jamais
  une couleur choisie par un joueur. L'**allégeance** (à qui appartient une
  unité) est séparée de la **faction visuelle** (famille d'assets : humains,
  barbares, plus tard squelettes, orcs...). Palettes centralisées
  (`config/factions.ts`).
- **Choix d'architecture** (option retenue par Antoine) : la simulation
  garde ses deux côtés (`player` / `enemy`) ; une couche d'allégeance les
  traduit (joueur = Bleu, côté adverse = Neutre). Aucune migration de carte
  ni de sauvegarde. Les GLB officiels pré-teintés restent bleu / rouge
  (`KNOWN_ISSUES.md` KI-31).
- **À ne pas faire** : ne pas lier « barbare » à un camp ou à une couleur.

### G3 — Unités neutres provisoires

- **Statut** : Active, **provisoire**.
- **Décision** (Antoine, 2026-11-01) : les cinq modèles barbares deviennent
  des unités **Neutres** aux noms de jeu propres : Maraudeur (Guerrier /
  Pillard), Ravageur (Berserker), Traqueur (Chasseur), Féticheur (Chaman),
  Colosse (Brute). Couche de nom affiché ; fichiers et identifiants des
  modèles inchangés. Stats, capacités et comportement : ceux du rôle habillé,
  provisoires. Toujours du camp Neutre dans l'éditeur (option retenue par
  Antoine), posables en territoire ennemi ou neutre.
- **Sources** : `data/units.ts` (`NEUTRAL_UNIT_IDS`), `render/unitMesh.ts`,
  `editor/editorState.ts` (`unitTeamAt`).

### G4 — Héros : fondation provisoire

- **Statut** : Active, **provisoire** (valeurs et visuel).
- **Décisions d'Antoine** (2026-11-01) :
  - départ **1 Héros + 3 Hommes d'armes** ; Héros très lisible, grand
    marteau, stats fortes ;
  - **XP en zone partagée, gardée sur la run** : toute unité adverse tuée
    près du Héros lui donne de l'XP, même tuée par un allié (remplacé le
    2026-11-21 par l'XP de la ville, G63 ; départ sans Héros depuis la même date) ;
  - **mort** : délai de retour pendant lequel le joueur ne peut plus
    l'utiliser, 15 s la première fois, 30 s la deuxième, 1 min la troisième,
    puis 1 min 30 au plus ; XP et niveaux gardés ; il revient à la Baliste ;
    **Héros et Baliste à terre = partie perdue**.
- **Choix provisoires** (non validés) : 30 PV, 2,5 dégâts, vitesse 2,6
  (portée à 4,16 le 2026-11-02, +60 %, demande d'Antoine ; bonus de niveau
  0,24 / 0,48) ;
  niveaux 2 et 3 à 50 et 150 XP (2026-11-02 : niveau 100 maximum, **ramené au niveau 10 le 2026-12-05** avec la ville,
  voir G85 « Niveau de la ville plafonné à 10 » ; 50 × niveau
  jusqu'au 10 puis +100 XP par niveau ; PV et dégâts par tranches de
  niveaux, dégressifs : 2-10, 11-25, 26-50, 51-100 ; vitesse figée après le 3 ;
  demandes d'Antoine) ; XP = max(4, coût × 4) dans un rayon de
  6 cases, **plafonnée à 30 par mort** (demande d'Antoine, 2026-11-01) ; morts comptées **sur la run** (pas par bataille) ; Héros hors
  population, gratuit, invendable ; visuel Toon (tête E, corps D,
  épaulières B, marteau B ×1,6, échelle 1,3).
- **Sources** : `data/hero.ts`, `data/units.ts`, `sim/systems/hero.ts`,
  `sim/world.ts` (`spawnHero`, `isHeroDefeat`), `ui/heroHud.ts`.
- **À ne pas faire** : pas d'arbre de compétences ni de capacités du Héros
  dans cette fondation.

### G5 — Bois, pierre et chantiers bâtis par le Héros

- **Statut** : Active, **provisoire** (valeurs).
- **Décisions d'Antoine** (2026-11-01) :
  - **bois et pierre en plus de l'or** dans le prix des bâtiments ;
    murailles en pierre, case par case ; stock affiché, gardé sur la run,
    avec un stock de départ ;
  - **chantiers bâtis en bataille** : un bâtiment acheté en préparation est
    posé en chantier non fonctionnel ; en bataille, le Héros le construit
    (clic droit). Sans Héros vivant, rien ne se construit. Murailles
    incluses, case par case. La Boutique est conservée.
- **Choix provisoires** : coûts et durées (`CURRENT_STATE.md` §6 bis),
  chantier à 25 % de PV, enchaînement à 3 cases. **Remplacé par G6 / G7**
  (2026-11-01) : départ 0 / 0, petits tas finis, transport et dépôt à la
  Baliste ; arbres et rochers verrouillés.
- **Sources** : `config/resourceNodes.ts`, `data/buildings.ts`,
  `run/runState.ts`, `main.ts` (paiement, clic droit), `sim/orders.ts`
  (ordres `harvest` et `build`).
- **Ouvert** : épuisement des sources, transport et porteurs, ouvriers,
  récolte hors bataille (`ROADMAP.md` §6 bis).

### G6 — Départ Héros + Baliste, carte procédurale, brouillard de guerre

- **Statut** : Active, **provisoire** (valeurs).
- **Demande d'Antoine** (2026-11-01) : départ avec **1 Héros et 1 Baliste**
  seulement, stock 0 / 0 pour forcer l'exploration ; grande carte de Survie
  **procédurale**, ronde, déterministe par graine, camp au centre, monde de
  plus en plus sauvage ; **brouillard de guerre** à trois états, Héros à
  +50 % de vision d'une unité.
- **Choix d'Antoine** (questions de la passe) : vagues sur un **anneau
  proche dont la direction tourne** à chaque vague ; **E4 désactivé** sur la
  carte procédurale (il reste sur l'arène) ; exploration et ramassage
  **pendant la bataille** (la boucle des manches ne change pas).
- **Choix provisoires** : 96 × 96, centre de 11 cases, territoire de 8, anneau
  à 22 cases, vision 6 / 8 / 9 (unité / Baliste / Héros ; Baliste et Tour
  36 depuis G11), une graine par run.
  Le brouillard est un système de présentation : la simulation ne le lit
  pas. Depuis G10, la simulation a sa propre **vision gameplay**
  (`sim/vision.ts`, mêmes rayons, positions simulées) pour le tir
  automatique de la Baliste.
- **Sources** : `config/maps/proceduralSurvival.ts`, `render/fogOfWar.ts`,
  `main.ts`.

### G7 — Transport et dépôt ; récolte avancée verrouillée

- **Statut** : Active, **provisoire** (valeurs). Remplace la récolte directe
  de G5 (arbres et rochers inépuisables, crédit immédiat au stock).
- **Demande d'Antoine** (2026-11-01) : au début, le Héros ne ramasse que de
  **petits tas** de planches et de cailloux, finis ; il les **porte** et les
  **dépose à la Baliste** ; seul le dépôt remplit le stock, et seul le stock
  déposé paie les chantiers. Couper les arbres et exploiter les gros
  gisements reste **verrouillé** (`canHarvestTrees`, `canMineDeposits`),
  pour une future **Scierie** et un futur **Camp de mineur**.
- **Choix provisoires** : sac de 6 unités, ramassage 0,6 s, dépôt de tout le
  sac d'un coup, sac gardé à la mort ; crochet `BuildingDef.unlocksHarvest`
  lu par `run/harvestPermissions.ts`, transmis résolu à la simulation
  (`World.harvestPermissions`) ; dépôt = `BuildingDef.resourceDepot` (la
  Baliste).
- **À ne pas faire** : ne pas créer l'économie de la Scierie ni du Camp de
  mineur sans décision (`ROADMAP.md` §6 bis).

### G8 — Cavaleries légères (humaine et barbare)

- **Statut** : Active, **provisoire** (stats non imposées, place dans le jeu).
- **Demande d'Antoine** (2026-11-01) : un **Cavalier léger** humain et une
  **cavalerie légère barbare**, deux unités réellement distinctes (pas un
  habillage) : 15 or, 18 PV, 3 dégâts imposés ; pas de bonus contre un type
  d'unité. Choix de la passe : **bestiaire et éditeur seulement** (ni
  recrutement ni vagues).
- **Choix provisoires** : nom « Razzieur » pour la cavalerie barbare ; portée
  1,2, cadence 1,3 s, vitesse 3,6, rayon 0,7, 10 % de raté, population 2 ;
  modèles « Light B » (lance, petit bouclier) en « single mesh » (le FBX
  modulaire de cavalerie ne s'importe pas dans Blender, KI-36).
- **Sources** : `data/units.ts`, `render/toonUnitRig.ts`,
  `tools/toon-units/units.json`.

### G9 — Orientation des unités et caméra Espace

- **Statut** : Active.
- **Demande d'Antoine** (2026-11-01) : plus de marche à reculons — une unité
  regarde dans le sens de son déplacement, garde ce cap à l'arrêt, se tourne
  vers sa cible en attaque, reste figée à la mort. **Espace** bascule entre
  le Héros (sélection, centrage, suivi) et la Baliste.
- **Choix de la passe** : virage progressif (10 rad/s) ; un déplacement
  manuel de la caméra lâche le suivi, et le prochain Espace ramène au Héros
  (comportement à valider par Antoine).
- **Sources** : `render/unitViews.ts` (`renderedFacing`), `main.ts`
  (`toggleHeroCamera`, `updateHeroCameraLock`).

### G10 — Survie en temps réel continu

- **Statut** : Active ; valeurs **provisoires**.
- **Décision d'Antoine** (2026-11-01) : la direction est définitivement un
  Hero RTS Survival en **temps réel continu** : plus de boucle préparation →
  bataille → préparation ; explorer, récolter, construire, produire,
  combattre et améliorer sans changement de phase. Les vagues restent, comme
  **événements** dans le temps.
- **Choix d'Antoine** (questions de la passe) : première vague à **120 s**,
  puis **90 s** après chaque vague ; **tout en temps réel**, quelle que soit
  la carte (E4 désactivé partout en Survie) ; améliorations, Forge et Église
  **sur la fiche, en direct** (écran Forge / Église = jeu en pause) ;
  **murailles reportées** (faites le 2026-11-02 : Palissade V2, G23).
- **Règles de la passe** : construction = commandes du Héros (fiche),
  chantier payé et créé en direct ; production = commandes du bâtiment
  (fiche), une à la fois, durée par unité (`data/production.ts`) ; la
  Boutique globale est legacy et masquée en Survie ; la Baliste n'acquiert
  que des cibles vues (vision gameplay déterministe, `sim/vision.ts`).
- **À ne pas faire** : ne pas réintroduire de phase de préparation en
  Survie ; ne pas faire dépendre la simulation du brouillard du rendu.
- **Sources** : `main.ts`, `data/production.ts`, `sim/vision.ts`,
  `sim/systems/buildingProduction.ts` (`tickProductionOrders`).

### G13 — Équipement du Héros, items, butin (fondation)

- **Statut** : Active ; valeurs **provisoires**.
- **Demande d'Antoine** (2026-11-02) : éditeur d'items, raretés, slots,
  visuel réutilisant l'Atelier, stats de base + bonus = finales, effet de
  feu générique, valeur de vente, items de démonstration, équiper /
  remplacer / retirer, outil de travail temporaire, fondation du butin et
  de l'inventaire ; Marché, camps, Scierie, Camp de mineur : architecture
  seulement.
- **Choix de la passe** :
  - stats et effets des items en **points affichés** (« +3 dégâts » =
    +3 points, 30 internes) : l'Épée du débutant fait passer le Paladin de
    2,5 à 5,5 dégâts ;
  - PV / mana actuels **en proportion** quand l'équipement change (pas de
    soin par équiper / retirer) ;
  - main secondaire et bouclier exclusifs (même main) ;
  - inventaire : ids d'items (doublons possibles), sac de 12 ;
  - au travail, seule l'arme principale cède sa place à l'outil (le
    bouclier reste) ;
  - pièces de corps (casque, épaulières) : stats seulement en jeu (modèle
    fusionné), visibles dans l'aperçu de l'éditeur ;
  - butin : pas de tables ; `?loot=demo` pour tester ; item non ramassé si
    le sac d'objets est plein.
- **Effets d'équilibrage** : les bonus de dégâts sont forts à l'échelle
  actuelle des unités (un Homme d'armes a 5 PV) ; à revoir avec les camps.
- **Sources** : `data/equipment.ts`, `data/loot.ts`, `run/heroEquipment.ts`,
  `sim/systems/hero.ts`, `sim/systems/combat.ts`, `render/heroEquipmentView.ts`,
  `render/itemDropViews.ts`, `src/itemEditor/`.

### G14 — Camps neutres, coffres, première boucle d'exploration

- **Statut** : Active ; valeurs **provisoires**.
- **Demande d'Antoine** (2026-11-02) : explorer → découvrir un camp →
  combattre → XP / récompense → coffre → item → l'équiper → repartir plus
  fort ; un bon camp et une architecture multiple plutôt que dix camps.
- **Choix de la passe** :
  - camps et vagues distincts : gardes hors du compte de fin de vague,
    jamais d'ordre `assault`, stats de base sans montée par vague ;
  - gardes liés au camp : détection, laisse, retour au poste,
    régénération au calme (pas d'usure par allers-retours) ;
  - **camp au calme jamais ciblé automatiquement** par le joueur : sans
    cette règle, le Héros en Garde (aggro 9 = sa vision) chargeait tout
    camp qu'il voyait, et découvrir sans combattre était impossible ;
  - coffre verrouillé tant qu'un garde vit ; ouverture d'1 s ; butin au sol
    (pas directement au sac) ;
  - or au nettoyage (8 / 15), pas de prime par kill ;
  - petit camp gagnable au niveau 1, grand camp seulement au niveau 2 avec
    un premier item (mortel avant) ;
  - décor traversable (règle du décor du 2026-10-28), une lumière par camp ;
  - un item Rare ajouté (Hache du chef pillard) pour que la table ait ses
    trois raretés.
- **Effets d'équilibrage** : nouvelles sources d'XP (58 / 100), d'or et
  d'items ; le grand camp peut tuer un Héros niveau 1 qui l'attaque.
- **Sources** : `data/camps.ts`, `data/loot.ts`, `run/camps.ts`,
  `sim/systems/camps.ts`, `sim/world.ts`, `config/maps/proceduralSurvival.ts`,
  `render/campViews.ts`, `main.ts`.
- **Validation** (2026-11-02) : Antoine valide la règle « camp au calme
  jamais ciblé automatiquement ».

### G15 — Inventaire unique, or physique, Héros permanent

- **Statut** : Active ; valeurs **provisoires**. **Or physique remplacé** le
  2026-11-03 : l’or est une monnaie (G25) ; le reste est inchangé.
- **Demande d'Antoine** (2026-11-02) : un seul inventaire de 20 cases
  (ressources empilables par 5, équipements, butin), or trouvé physique
  (sol → sac → dépôt → stock), seul le stock se dépense, Mine au stock
  directement, HUD économique, sac 3D, silhouette d'équipement et
  glisser-déposer, défilement caméra par les bords, éditeur vierge, Héros
  contrôle primaire permanent (bâtiment = contexte secondaire).
- **Choix de la passe** :
  - inventaire = état de simulation (ramassage partiel décidé dans le pas
    fixe), recopié dans la run ; l'interface agit au pas suivant ;
  - dépôt dans l'ordre bois, pierre, or ; pile retirée par la fin ;
  - or des ennemis = ancienne prime arrondie en tas (`ENEMY_GOLD_DROPS`) ;
    or du camp en tas de 5 ;
  - **restent versés au stock** : Mine, or de départ, bonus de vague
    repoussée (récompense système, pas trouvée dans le monde) — à trancher ;
  - Héros permanent : il prend les ordres dès qu'aucune unité n'est
    sélectionnée ; une unité militaire sélectionnée garde la main (pas de
    contrôle mixte Héros + armée pour l'instant) ; **remplacé par G47**
    (2026-11-05 : Héros désélectionnable, aucun ordre implicite) ;
  - encart du Héros déplacé en haut à droite sous la ligne économique
    (description d'Antoine) ;
  - vitesse caméra : défilement par les bords seulement (le glisser suit la
    souris, la rotation n'est pas un déplacement).
- **Effets d'équilibrage** : l'or n'arrive plus instantanément ; aller
  chercher l'or des vagues prend du temps et du risque ; le Héros porte au
  plus 100 unités de ressources (20 piles de 5).
- **Sources** : `sim/inventory.ts`, `data/resources.ts`, `sim/systems/hero.ts`,
  `sim/world.ts`, `ui/heroInventory.ts`, `ui/economyHud.ts`, `main.ts`.
- **Validations d'Antoine** (2026-11-02) : le bonus de vague reste versé au
  stock (récompense système, comme la Mine) ; or des ennemis, des camps et
  des destructibles physique ; une unité militaire sélectionnée reçoit les
  ordres (voulu) ; les tas d'or restent au sol jusqu'au ramassage.

### G16 — Briques RTS : destructibles, production, réparation, défaite

- **Statut** : Active ; valeurs **provisoires**.
- **Demande d'Antoine** (2026-11-02) : barils destructibles à butin, Mine
  3 × 3, sortie devant les producteurs, point de ralliement, murailles
  diagonales étanches (supprimées avec le Wall V1, G23), réparation payante par le Héros, Baliste détruite =
  défaite, HUD final (économie haut droit, Héros bas gauche, barre d'action
  centrée).
- **Choix de la passe** :
  - baril = entité bâtiment neutre (équipe adverse, hors fin de vague,
    jamais ciblé automatiquement), 4 PV, butin 30 % (1-2 ressources) ;
  - devant d'un bâtiment = face +Z du modèle tournée par `rotationY` ;
  - ralliement stocké dans le bâtiment (simulation), ordre de marche donné à
    l'apparition ;
  - diagonale = cases 1 × 1 qui se touchent par un coin (étanche), modèle
    étiré ; pas de coin KayKit aux virages diagonaux ;
  - réparation : paiement d'avance, remboursement de la part non utilisée
    (arrondi inférieur), 10 s pour 100 % ; Baliste : base de coût propre ;
  - défaite : la seule Baliste (`World.isBaseLost`).
- **Effets d'équilibrage** : réparer coûte ; la Baliste devient la cible
  décisive ; les barils ajoutent un peu de ressources dans les camps.
- **Sources** : `data/buildings.ts`, `data/loot.ts`, `sim/world.ts`,
  `sim/systems/buildingProduction.ts`, `sim/systems/hero.ts`,
  `core/wallTrace.ts` (supprimé depuis), `run/buildingRepair.ts`, `render/destructibleViews.ts`,
  `render/rallyMarkers.ts`, `ui/actionProgress.ts`, `main.ts`.

### G17 — HUD officiel verrouillé, outil de calibration conservé

- **Statut** : Active ; positions **provisoires**.
- **Demande d'Antoine** (2026-11-02) : la disposition réalisée à la main
  devient le layout officiel (Héros bas gauche ; Inventaire, sorts,
  Construire en bas ; XP pleine largeur ; Vague haut centre ; Économie haut
  droite) ; l'outil de calibration est gardé mais désactivé par défaut ;
  « Réinitialiser » revient au nouveau layout ; X2 retiré du HUD joueur.
- **Choix de la passe** :
  - layout officiel écrit dans le **format de l'export**
    (`ui/hudDefaultLayout.ts`) : un export de la disposition d'Antoine
    peut le remplacer tel quel. Sa disposition locale exacte n'a pas pu être
    lue (stockage du navigateur) : les valeurs suivent la direction écrite,
    mesurées à 1600 × 900 ;
  - variante compacte sous 1 200 px (le groupe centré toucherait l'encart du
    Héros) ;
  - panneau Construire ouvert au-dessus du bouton (signalé par Antoine : il
    recouvrait la barre des sorts) ;
  - touche X gardée comme outil de debug invisible (mode debug seulement) ;
  - fenêtre d'inventaire déplaçable par le joueur (clic maintenu sur le
    fond), indépendante de l'outil de calibration.
- **Sources** : `ui/hudDefaultLayout.ts`, `ui/hudLayout.ts`,
  `ui/heroInventory.ts`, `ui/buildMenu.ts`, `ui/screens.ts`, `main.ts`.

### G18 — Niveau d'unité générique, scaling plus tard

- **Statut** : Active.
- **Demande d'Antoine** (2026-11-02) : toute unité de combat a un niveau
  valide (1 par défaut), affiché dans sa fiche ; le niveau des unités non
  Héros est une donnée de difficulté et de présentation ; pas de
  multiplicateur de stats dans cette passe.
- **Choix de la passe** :
  - `Entity.level` porté par toute entité, résolu hors de la simulation ;
  - les niveaux d'amélioration existants deviennent ce niveau (production du
    joueur, renfort de vague ennemi : niveau = amélioration + 1), sans
    changer leurs stats : un seul niveau affiché, jamais deux vérités ;
  - le Héros garde sa progression ; son niveau d'entité en est une copie ;
  - priorité : valeur explicite de la carte > règle (future difficulté
    procédurale) > 1 ; jamais un niveau déduit de la seule distance au
    centre.
- **À ne pas faire** : multiplier les stats par le niveau sans formule
  décidée (parking : ROADMAP §6 octies).
- **Sources** : `data/unitLevels.ts`, `sim/entity.ts`, `sim/world.ts`,
  `run/camps.ts`, `run/entityInfo.ts`, `main.ts`.

### G19 — Survie : cartes dessinées et cartes générées

- **Statut** : Active (direction) ; seule la carte générée existe.
- **Demande d'Antoine** (2026-11-02) : pouvoir dessiner ses cartes de Survie
  (camps, zones, niveaux, butin) et garder la génération procédurale ; même
  format de sortie ; le gameplay ignore l'origine de la carte ; plusieurs
  cartes de survie possibles plus tard.
- **Choix de la passe** :
  - `MapDef` reste le seul format : le générateur écrit les niveaux des camps
    et `survivalRules` comme le ferait une carte dessinée ;
  - règles de la Survie Hero RTS lues dans `MapDef.survivalRules`, plus dans
    `MapDef.generator` ;
  - pas d'éditeur de zones ni de sélection de carte dans cette passe.
- **Sources** : `config/mapDef.ts`, `config/maps/proceduralSurvival.ts`,
  `main.ts`.

### G20 — Sol du village : terre battue et chemins

- **Statut** : Active ; valeurs **provisoires**.
- **Demande d'Antoine** (2026-11-02) : à la pose d'un bâtiment, terre battue
  dessous et sur une case autour ; chemin d'une case de terre battue entre
  deux bâtiments à 20 cases ou moins.
- **Choix de la passe** (validés par Antoine le 2026-11-02, terre conservée après
  destruction, Survie seulement) :
  - chaque nouveau bâtiment est relié au **plus proche** des bâtiments déjà
    posés (à 20 cases ou moins), pas à tous : un réseau en arbre plutôt
    qu'une toile de chemins ;
  - Baliste comprise ; pièces de mur exclues ;
  - chemin en ligne droite de cases reliées par un côté, qui saute l'eau ;
  - anneau aux coins arrondis ; terre battue gardée après une destruction,
    jusqu'à la run suivante ; purement visuel.
- **Sources** : `render/settlementGround.ts`, `render/board.ts`,
  `render/terrainChunks.ts`, `main.ts`.

### G21 — Arbres à 20 bois, vagues barbares, file de production

- **Statut** : Active ; valeurs **provisoires**.
- **Demandes d'Antoine** (2026-11-02) : sélectionner un arbre (anneau jaune),
  un arbre vaut 20 bois ; vagues jouées par les barbares ; Archer du Camp
  d'archerie en nouveau modèle ; menu Construire fermé par un clic sur le
  terrain ; file de production de plusieurs unités, amélioration comprise,
  dans l'ordre des clics.
- **Choix de la passe** :
  - quantité décomptée par la simulation ; arbre à 0 **abattu** (décision
    d'Antoine) : souche décorative, cases non bloquantes et constructibles,
    pathfinding mis à jour aussitôt — abattre une forêt peut ouvrir un
    chemin aux vagues ;
  - vagues (validé) : barbare du même rôle ; stats, renfort, or et butin du
    rôle de vague ; camps et vagues restent deux systèmes distincts ;
  - roster humain Toon RTS par défaut (Homme d'armes, Archer, Mage,
    Sentinelle), anciens modèles en repli ;
  - file (validé) : 5 commandes (10 depuis le 2026-12-05), paiement au clic, annulation avec or rendu,
    file perdue sans remboursement à la destruction ; amélioration en file
    (20 s, provisoire) pour les producteurs seulement, une à la fois ; Mine et
    Tour : amélioration immédiate ;
  - **ressource verrouillée** (arbre sans Scierie, gros gisement sans Camp de
    mineur), règle d'Antoine : clic droit = interaction reconnue + déplacement
    autorisé (sélection, raison rappelée, le Héros va au pied de la
    ressource, aucune récolte) ; jamais « interaction impossible = clic
    consommé » pour une ressource.
- **Sources** : `data/resources.ts`, `data/units.ts`, `data/production.ts`,
  `sim/world.ts`, `sim/systems/hero.ts`, `sim/systems/buildingProduction.ts`,
  `run/buildingUpgrades.ts`, `render/toonUnitRig.ts`, `main.ts`.

### G22 — Scierie et Camp de mineur

- **Statut** : **Remplacée** le 2026-11-03 par G25 pour les droits de
  récolte (la Forge donne les outils) ; Scierie et Camp de mineur sont des
  **points de collecte** depuis le même jour (G33).
- **Demande d'Antoine** (2026-11-02) : mettre en jeu la Scierie (coupe des
  arbres) et le Camp de mineur (gros gisements), gisements finis (40 pierre),
  même philosophie que l'arbre ; progression petits tas → dépôt → Scierie /
  Camp de mineur → grosses ressources.
- **Choix de la passe** :
  - 10 or + 8 bois (Scierie), 10 or + 6 bois + 4 pierre (Camp de mineur),
    3 × 3, 15 PV, 8 s ; modèles KayKit « lumbermill » et « workshop » ;
  - droits recalculés avant chaque pas d'après les bâtiments terminés du
    monde (une seule règle pour toutes les cartes) ;
  - droit perdu (dernier bâtiment détruit) : l'unité en cours d'extraction
    est finie, puis arrêt ; en chemin : arrêt immédiat ;
  - sources factorisées (`HARVEST_NODE_KINDS` : quantité, bâtiment requis,
    geste) ; gisement vidé : gravats, rien à débloquer (rochers non
    bloquants, KI-41) ;
  - pas de dépôt local : la Baliste reste le seul dépôt.
- **Sources** : `data/resources.ts`, `data/buildings.ts`,
  `run/harvestPermissions.ts`, `sim/world.ts`, `sim/systems/hero.ts`,
  `main.ts`.

### G23 — Palissade V2 : murs géométriques A → B, sans grille

- **Statut** : Active ; valeurs **provisoires**.
- **Demande d'Antoine** (2026-11-02) : abandonner complètement la muraille
  V1 (trop complexe, incohérente) et repartir de zéro ; première famille :
  **Palissade en bois**, posée comme dans un RTS classique (clic A, aperçu,
  clic B), à n'importe quel angle, avec une porte ; constructible en Survie
  temps réel et dans l'éditeur, même architecture ; carte enregistrée de
  façon géométrique ; anciens murs ignorés, sans convertisseur ; format
  extensible (pierre, fortifié…).
- **Choix de la passe** :
  - **collision en capsule** (segment + demi-épaisseur 0,15), exacte à tout
    angle ; segments voisins à extrémités partagées (barrière continue aux
    jonctions) ; A* : cases couvertes par la ligne et son épaisseur ;
  - **segment nominal de 2 cases** (⌊L / 2⌋ segments égaux, 2 à 4 cases) :
    une brèche d'un segment laisse passer un Cavalier (rayon 0,7) ; avec
    1 case, la brèche serait plus étroite que la plupart des unités ;
  - **chantier par segment**, le Héros bâtit de A vers B ;
  - **porte = un segment remplacé** (même géométrie), ouverture / fermeture
    manuelles ; porte bâtie **fermée** ; fermeture différée tant qu'un allié
    occupe l'ouverture ;
  - **porte ouverte = passage pour le propriétaire et ses alliés seulement**
    (correctif d'Antoine, 2026-11-02, remplace « tout le monde passe ») :
    elle bloque toujours les hostiles, vagues comprises, qui contournent ou
    l'attaquent. Règle générique de relation (`sim/relations.ts` :
    `areAllied`, `canUnitPassGate`), sans camp codé en dur, compatible
    avec de futures factions ; l'ancien `passableForTeam` du V1 n'est pas
    réintroduit. Pas d'ouverture ni de fermeture automatique pour l'instant ;
  - tirs **traversants** (comme l'ancienne muraille) ;
  - coût **0,5 bois / case** (longueur au dixième, arrondi au-dessus), porte
    4 bois, stock déposé seulement ; 15 PV / case (porte 20) ; 1,5 s / case
    (porte 4 s) ;
  - jonctions bout à bout, en T et prolongement acceptées ; croisement franc
    et chevauchement refusés ; arbres, gros gisements, eau, falaises,
    bâtiments (écart 0,15) et corps d'unités refusés ;
  - portée jusqu'à la **ligne** d'une pièce de mur (`targetDistance`) ;
  - rendu procédural (aucun asset adapté), un mesh par segment.
- **Effets d'équilibrage** : les enceintes deviennent possibles en temps
  réel et bon marché en bois ; les vagues les percent (fragiles) ; une
  porte ouverte ne profite qu'au joueur.
- **Sources** : `core/wallLine.ts`, `data/walls.ts`, `data/buildings.ts`,
  `config/mapDef.ts`, `sim/world.ts`, `sim/systems/doors.ts`, `sim/relations.ts`,
  `sim/geometry.ts`, `sim/pathfinding.ts`, `sim/systems/movement.ts`,
  `render/palisade.ts`, `editor/editorState.ts`, `main.ts`.

### G24 — VFX de montée de niveau du Héros

- **Statut** : Active ; **provisoire** (sera probablement remplacé par un
  VFX acheté).
- **Demande d'Antoine** (2026-11-02) : rendre la montée de niveau
  immédiatement perceptible (flash, onde au sol, particules, colonne de
  lumière, étincelles dorées), 1 à 1,5 s, dans le monde 3D, plus une
  réaction discrète du badge ; remplaçable sans toucher au système d'XP.
- **Choix de la passe** : effet de 1,3 s qui **suit** le Héros pendant sa
  durée ; **agrégation** (un seul effet par Héros : plusieurs niveaux d'un
  même pas = un effet, niveau final ; un niveau pendant l'effet le relance) ;
  Héros à terre : badge seulement ; l'ancien bandeau « Héros : niveau N ! »
  est remplacé par « NIVEAU N » au-dessus du portrait. Interface
  `LevelUpEffect` (rendu) séparée du déclenchement (événement de
  simulation `levelUp`).
- **Sources** : `render/levelUpVfx.ts`, `ui/heroHud.ts`, `ui/style.css`,
  `main.ts` (`playLevelUps`).

### G25 — Or monnaie, Forge = outils, gisements bloquants

- **Statut** : Active ; valeurs **provisoires** ; **amendée** le
  2026-11-04 par G37 (la Forge ne débloque plus le bois ni la pierre), G39
  (placement des gisements), puis le 2026-11-05 par G41 (la Forge ne
  débloque plus rien : or libre, Forge = technologies).
- **Demande d'Antoine** (2026-11-03) :
  - **Or = monnaie** : plus un objet du sac ; tas ramassés d'un clic,
    instantanément (remplacé le même jour : le Héros va le ramasser, voir
    G30) ; gisement d'or extrait à la pioche, crédité directement ; Mine
    inchangée ;
  - **Forge = déblocage des outils** : une Forge terminée donne la Hache de
    bûcheron et la Pioche de mineur ; message unique ; sans Forge :
    sélection, message, déplacement, pas d'extraction ; dernière Forge
    détruite : l'unité en cours est finie, puis arrêt ;
  - **Scierie / Camp de mineur ne contrôlent plus les permissions** (en
    attente d'une nouvelle fonction) ;
  - gros gisements (pierre « Rocher E », or) **bloquants** pour le
    déplacement et la construction (remplace KI-41).
- **Choix de la passe** : gisement d'or 25 or, 2 × 2 ; 6 gisements d'or et
  26 de pierre sur la carte générée (bloc 4 × 4 libre autour de chacun) ;
  annonce « Nouveaux outils disponibles » une fois par partie ; pépites
  d'or procédurales (aucun asset dédié).
- **Sources** : `data/resources.ts`, `data/buildings.ts`,
  `run/harvestPermissions.ts`, `config/resourceNodes.ts`, `sim/world.ts`,
  `sim/systems/hero.ts`, `render/rocks.ts`, `main.ts`.

### G26 — Maison A/B, Sanctuaire, Écurie

- **Statut** : Active ; valeurs **provisoires**.
- **Demande d'Antoine** (2026-11-03) : Maison alternée A/B (déterministe,
  stockée) ; Sanctuaire = magie (Mage, parchemins), l'Église garde Oracle,
  Vengeur et le soin ; Écurie = Cavalier léger (unité existante),
  amélioration testée dans la file.
- **Choix de la passe** :
  - alternance d'après les Maisons **posées** dans la run (pas celles encore
    debout) : une destruction ne change rien aux autres ;
  - Sanctuaire 25 or + 8 bois + 8 pierre, 2 × 2, 20 PV, 10 s ; Écurie
    20 or + 12 bois, 3 × 3, 25 PV, 10 s ; Cavalier léger 12 s ;
    amélioration Niv. 2 de chacun : +5 PV du bâtiment (provisoire, sert
    surtout à éprouver unité → amélioration → unité) ;
  - ralliement proposé à tout producteur par file (Église comprise).
- **Rappel** : le Cavalier avait été retiré du recrutement ; il revient ici
  **sur demande explicite** d'Antoine (Écurie).
- **Sources** : `data/buildings.ts`, `data/production.ts`,
  `run/runState.ts`, `run/runUpgrades.ts`, `run/entityInfo.ts`, `main.ts`.

### G28 — Auberge et Villageois : première unité économique

- **Statut** : Active ; valeurs **provisoires**. Transport (porter 5,
  déposer, revenir) supprimé puis **rétabli le 2026-11-03** (G32, cargo de
  5) ; modèle dédié `human_villager` et aucune attaque (G32).
- **Demande d'Antoine** (2026-11-03) : Auberge (producteur standard) qui
  produit le Villageois ; récolte bois, pierre et or avec la permission de
  la Forge ; transport simple (≈ 5) au dépôt, retour à la ressource ; or
  crédité directement ; pas d'inventaire RPG, d'XP ni de mana ; pas de
  grosse IA autonome.
- **Choix de la passe** :
  - Villageois 5 or, 8 s, 2,5 PV, 0,2 dégât, vitesse 2,2, population 1,
    charge 5 ; Auberge 15 or + 8 bois, 2 × 2, 20 PV ;
  - dépôt au dépôt allié **le plus proche** (`resourceDepot`), une unité
    / 0,5 s (instantané depuis le 2026-11-04, G35) ; source épuisée : même
    type à 6 cases au plus, sinon Garde ;
  - **asymétrie provisoire** : l'or n'est jamais porté (monnaie), le bois
    et la pierre le sont ;
  - aucun modèle de paysan : modèle du Piquier en attendant.
- **Sources** : `data/units.ts`, `data/buildings.ts`,
  `sim/systems/workers.ts`, `sim/orders.ts`, `sim/world.ts`, `main.ts`.

### G29 — Tourbillon du Paladin (prototype)

- **Statut** : Active ; valeurs **provisoires** ; VFX provisoire.
- **Demande d'Antoine** (2026-11-03) : 15 mana, 5 s, une frappe par
  seconde à 75 % des dégâts d'attaque figés au lancement, rayon ≈ 2,25,
  déplacement autorisé, attaque et sorts bloqués, mort = arrêt.
- **Choix de la passe** :
  - frappes à 1, 2, 3, 4, 5 s (exactement 5 ; aucune au lancement) ;
  - portée mesurée jusqu'au **bord du corps** de la cible (2,25 + rayon) ;
  - **recharge de 15 s** à partir de la fin de l'effet (terminé ou mort),
    demande d'Antoine du 2026-11-03 (avant : aucune) ; case désactivée
    pendant la recharge (comme sans mana), la simulation refuse aussi
    (`'cooldown'`) ;
  - rotation à 5 tours/s et effet circulaire (arcs de taille, cercle de
    zone), demande d'Antoine du 2026-11-03 (« pas assez visuel ») ;
  - (remplacé par G42) la commande de lancement remplaçait l'ordre en
    cours : le Héros s'arrêtait ; depuis le 2026-11-05 l'ordre et le
    chemin sont conservés ;
  - à la fin, l'attaque de base peut reprendre dans le même pas que la
    dernière frappe ;
  - ramassage, coffres et dépôt sont aussi refusés pendant l'effet (même
    règle que le travail).
- **Sources** : `data/spells.ts`, `sim/systems/hero.ts`,
  `sim/systems/combat.ts`, `sim/orders.ts`, `render/whirlwindVfx.ts`,
  `render/unitViews.ts`, `main.ts`.

### G30 — Stock direct : bois et pierre comme l'or

- **Statut** : **Remplacée** le 2026-11-03, le jour même, par G32 (cargo
  économique) : le bois, la pierre et l'or de gisement sont de nouveau
  transportés ; seul l'or de butin reste une monnaie directe.
- **Demande d'Antoine** (2026-11-03) : le bois et la pierre n'ont plus besoin
  d'être stockés (déposés) ni empilés dans l'inventaire.
- **Choix de la passe** :
  - toute récolte (Héros, Villageois) crédite le stock à chaque unité ;
    tous les tas (bois, pierre, **or**) ramassés **en y allant** avec le
    Héros (geste de ramassage d'avant, tas entier crédité ; corrections
    d'Antoine du 2026-11-03 : rien à distance) ;
  - le sac ne contient plus que les équipements ;
  - **Villageois** : sa boucle « porter 5, déposer, revenir » (G28) est
    supprimée par cohérence (plus de dépôt) ; il récolte en continu ;
  - l'ordre `deposit` reste dans la simulation mais n'est plus émis par
    l'interface (KI-63).
- **Remplace** : l'or physique de G15 (déjà remplacé par G25), le transport
  et le dépôt de G15 et de G28.
- **Sources** : `sim/systems/hero.ts` (`HeroWorkContext.mined`),
  `sim/systems/workers.ts`, `sim/world.ts` (`minedEvents`, `collectPile`),
  `main.ts` (`creditStock`, `collectPile`, `creditMinedResources`).

### G32 — Cargo économique : inventaire RPG ≠ sac de ressources

- **Statut** : Active ; valeurs **provisoires** ; amendée le soir même par
  G33 (points de collecte spécialisés, chaînage des dépôts, inventaire RPG
  nettoyé, gestes du Villageois).
- **Demande d'Antoine** (2026-11-03) : distinguer les ressources économiques
  transportées (bois, pierre, or **extrait d'un gisement**) de l'or de
  butin (monnaie directe) ; ne pas remettre les ressources dans les 20
  cases de l'inventaire ; un sac de ressources séparé (Héros 10,
  Villageois 5, capacité totale) ; dépôt automatique au point de collecte
  le plus proche, retour à la source ; dépôt manuel ; points de collecte
  configurés par données (Baliste seule pour l'instant ; futurs Scierie et
  Camp de mineur non activés) ; pas de téléportation ; cargo perdu à la
  mort ; Villageois avec son propre modèle, sans arme, hache / pioche
  temporaires, aucune attaque.
- **Choix de la passe** :
  - un seul système (`sim/systems/cargo.ts`) pour le Héros et le Villageois,
    l'ancien dépôt du Héros (lié au sac RPG) remplacé plutôt que ressuscité ;
  - point de collecte choisi d'après la ressource la **plus portée** (à
    défaut la suivante, G33) ; les ressources non acceptées restent dans le
    cargo ;
  - source épuisée : dépôt **d'abord**, puis source voisine (Villageois) ou
    Garde (Héros) ; outil perdu : unité finie, dépôt, Garde ;
  - tout ordre manuel oublie la tâche à reprendre (cargo gardé) ;
  - mort : ressources perdues, pas de sac au sol (**PROVISOIRE**) ;
  - Villageois : dégâts 0 et aggro 0 (aucune attaque), clips Spearman, estoc
    = coup de hache / de pioche ; ramassage et dépôt sur le repos (G33).
- **Sources** : `data/resources.ts`, `data/buildings.ts` (`dropOff`),
  `data/units.ts`, `sim/entity.ts`, `sim/systems/cargo.ts`,
  `sim/systems/hero.ts`, `sim/systems/workers.ts`, `sim/world.ts`,
  `sim/orders.ts`, `render/toonUnitRig.ts`, `render/heroEquipmentView.ts`,
  `render/unitViews.ts`, `render/resourcePiles.ts`, `run/entityInfo.ts`,
  `ui/heroInventory.ts`, `main.ts`, `tools/toon-units/units.json`
  (`human_villager`).

### G33 — Points de collecte spécialisés et inventaire RPG sans ressource

- **Statut** : Active ; valeurs **provisoires**. **Ouvert** : la Baliste
  garde-t-elle son rôle de point universel une fois Scierie et Camp de
  mineur construits ? (décision d'Antoine, plus tard).
- **Demande d'Antoine** (2026-11-03, soir) : terminer KI-63 (plus aucune
  ressource économique comme `InventoryItem`, sans toucher à l'inventaire
  générique : équipements, butin, consommables, glisser-déposer) ; activer la
  Scierie (bois seul) et le Camp de mineur (pierre, or extrait) comme points
  de collecte, chantier exclu, bâtiment terminé allié seulement ; Baliste
  conservée comme point universel de départ ; choix du point valide le plus
  proche pour la ressource à déposer, par `BuildingDef.dropOff`, jamais par
  id ; cargo mixte : un point ne prend que ce qu'il accepte, dépôt
  automatique enchaîné jusqu'à cargo vide ou aucune destination (pas de
  blocage à 9 / 10) ; dépôt manuel refusé explicitement (« Aucune ressource
  acceptée »), jamais vidé en silence ; point détruit en chemin → suivant ;
  Villageois : estoc seulement pour couper et miner, geste neutre pour
  ramasser et déposer ; sac 3D du Villageois vérifié en gros plan ; fiche
  des bâtiments « Point de collecte : … » ; Forge = accès aux outils, sans
  mélange avec les points de collecte ; coûts, emprises, modèles, PV et
  réparation inchangés.
- **Direction officielle** : **Forge = accès aux outils** ; **Scierie =
  dépôt du bois** ; **Camp de mineur = dépôt de la pierre et de l'or
  extrait** ; **Baliste = dépôt universel de départ** ; **inventaire RPG ≠
  cargo économique**.
- **Choix de la passe** :
  - `sim/inventory.ts` ne connaît plus que des cases d'équipement
    (`InventorySlot` = item | null) ; `RESOURCE_ITEMS`, `CarriedResource`,
    `addResource`, `removeOneResource`, `resourceCount`, `roomFor`,
    `maxStackOf`, `carriedResourceTotal`, la fusion de piles de `moveSlot`,
    la case « ressource » de la fenêtre et son CSS, et
    `HarvestNodeKind.currency` sont retirés ; déplacer / échanger / équiper /
    retirer / ajouter inchangés ; KI-63 close ;
  - `dropOff` sur la Scierie (`['wood']`) et le Camp de mineur
    (`['stone', 'minedGold']`), rien d'autre dans leurs données ;
  - choix du point : pour chaque ressource portée, de la plus à la moins
    portée, le point allié terminé le plus proche qui l'accepte ; le premier
    trouvé gagne (une unité avec 6 pierre et 4 bois devant une Scierie seule
    y dépose son bois) ;
  - `CargoState.auto` distingue le dépôt de la boucle (chaînage) du dépôt
    manuel (un seul point) ; tout ordre manuel (`sim/orders.ts`) remet
    `returnTo` et `auto` à zéro ;
  - chaînage silencieux : une ressource sans point reste dans le cargo, la
    boucle de la source continue ; l'alerte « Aucun point de collecte pour
    déposer : … » ne sort que quand rien de ce qu'elle porte n'a de point ;
  - `heroWorkSystem` délègue au cargo **avant** son repli « cible perdue →
    Garde » (sinon le Héros passait en Garde au lieu de rejoindre le point
    suivant ; le Villageois le faisait déjà) ;
  - clic droit sur un point : l'ordre `deposit` ne part qu'aux unités qui
    portent une ressource acceptée ; message « Aucune ressource acceptée —
    Scierie : bois » ou « Rien à déposer » ;
  - fiche : ligne « Point de collecte » (Bois / Pierre, Or / Toutes
    ressources), aussi sur la Baliste ;
  - Villageois : rôles `gather` et `deposit` sur le clip `idle` (le set
    Spearman n'a pas de geste accroupi, aucune animation Blender créée) ;
    sac 3D observé en gros plan (vide : absent ; 3 / 5 et 5 / 5 : dans le
    dos, proportionné, sans traverser le corps) : aucun réglage propre au
    Villageois n'a été nécessaire, le sac du Héros est inchangé.
- **Sources** : `sim/inventory.ts`, `data/resources.ts`,
  `data/buildings.ts`, `sim/entity.ts`, `sim/world.ts`, `sim/orders.ts`,
  `sim/systems/cargo.ts`, `sim/systems/hero.ts`, `render/toonUnitRig.ts`,
  `run/entityInfo.ts`, `ui/heroInventory.ts`, `ui/style.css`, `main.ts`.

### G36 — Vitesse de déplacement ×1,4

- **Statut** : Active (2026-11-04) ; valeur **provisoire**.
- **Demande d'Antoine** : +40 % de vitesse de déplacement effective pour
  toutes les unités mobiles (Héros, Villageois, infanterie, archers, mages,
  cavalerie, neutres, barbares des camps, vagues), proportions conservées ;
  multiplicateur central plutôt qu'unité par unité ; bonus existants
  conservés ; ni attaque, ni sort, ni récolte, ni construction, ni
  projectile, ni recharge ; Héros inclus, sans croissance de vitesse après
  le niveau 3 ; animations de marche ajustées si besoin.
- **Choix de la passe** : `UNIT_MOVE_SPEED_MULTIPLIER = 1.4`
  (`data/units.ts`), appliqué à la vitesse finale quand la simulation
  résout les stats d'une entité (`World.spawn`, `refreshHeroStats`) ; les
  données gardent leurs valeurs de base ; clip `walk` et cycle
  procédural accélérés d'autant ; Charge du Cavalier inchangée (vitesse
  propre). Mesuré : vitesse réelle ×1,40 (7 unités, joueur, neutres,
  vague), même distance d'arrêt qu'avant, aucun dépassement, aucune
  oscillation, palissade jamais traversée.
- **Effet de jeu** : vagues et gardes arrivent aussi plus vite ; la
  première vague, les allers-retours de récolte et l'exploration sont plus
  courts. Change le rythme : à rejouer.
- **Sources** : `data/units.ts`, `sim/world.ts`, `sim/systems/hero.ts`,
  `run/entityInfo.ts`, `render/unitViews.ts`.

### G37 — Bois et pierre récoltables dès le départ

- **Statut** : Active (2026-11-04) ; **tranchée le 2026-11-05** (G41,
  décision d'Antoine) : l'**or des gisements est libre** lui aussi.
- **Demande d'Antoine** : la Forge ne débloque plus la coupe du bois ni
  l'extraction de la pierre ; Héros et Villageois ont hache et pioche dès le
  début ; plus de message « il faut une Forge » pour un arbre ou un
  gisement de pierre ; l'or extrait garde sa règle actuelle ; ne pas
  inventer de nouvelle fonction à la Forge.
- **Choix de la passe (2026-11-04, remplacé)** : `STARTING_HARVEST_TOOLS` =
  hache + pioche de mineur ; le gisement d'or demandait une Pioche de
  prospecteur donnée par la Forge.
- **Décision (2026-11-05)** : la Forge ne conditionne plus l'exploitation
  des gisements d'or ; Héros et Villageois les exploitent dès le début avec
  la pioche ordinaire. `goldPickaxe`, `BuildingDef.unlocksTools`,
  `run/harvestPermissions.ts`, l'annonce « Nouvel outil » et le message
  « il faut une Forge » sont retirés. La Forge devient entièrement
  militaire / technologique (G41).
- **Sources** : `data/resources.ts`, `data/buildings.ts`, `sim/world.ts`,
  `main.ts`.

### G38 — Départ Survie = petit camp joueur préconstruit

- **Statut** : Active (2026-11-04) ; composition et dimensions
  **provisoires**.
- **Demande d'Antoine** : commencer dans un petit camp construit autour du
  Départ Survie : Baliste, Auberge, deux Maisons (A et B), deux Villageois,
  petite enceinte de Palissade V2 avec une porte ouverte ; tout construit,
  gratuit, stock inchangé ; donnée sémantique (preset) dérivée plutôt que
  des objets sérialisés ; architecture extensible (autres presets plus
  tard, sans interface pour l'instant) ; aperçu de l'emprise dans
  l'éditeur ; même camp dans « Tester le scénario » ; caméra sur le Héros ;
  défaite inchangée (Baliste).
- **Choix de la passe** :
  - `STARTING_BASE_PRESETS` (`config/startingBase.ts`, preset
    `basic-camp`), `MapDef.startingBase = { preset, rotation }` ; défaut
    pour une carte de Survie sans champ ; `none` = aucun camp ;
  - layout : Baliste au centre, Maison A au nord-ouest, Maison B à
    l'ouest, Auberge à l'est (toutes contre l'enceinte), cour au sud, porte
    au milieu du côté sud (repère local) ; la rotation (quart de tour)
    ouvre la porte vers le côté le plus dégagé (générateur ; éditeur à
    chaque pose du Départ) ;
  - **enceinte arrondie** (addendum du 2026-11-04, à la place du rectangle
    de 15 × 11 cases) : dodécagone régulier de rayon 10,5 cases dérivé de
    `enclosure = { sides, radius, gateLength }`, soit un diamètre de 21,
    environ 330 cases dedans (165 avant) et 25 pièces (22 segments de
    2,7 cases, deux bouts de 1,5 et une porte de 2,4 posée ouverte) ;
    douze côtés car un quart de tour ramène le polygone sur lui-même ;
    les bâtiments restent à plus de 1,6 case des murs ; environ 310
    cases libres pour les constructions suivantes, sans sortir de
    l'enceinte ; zone réservée = disque de rayon 12,5 (enceinte + 2) ;
  - en run, les bâtiments deviennent des bâtiments **possédés** (fiche,
    production, amélioration, réparation, destruction) et les Villageois
    entrent dans l'armée ; l'enceinte vient des murs de la carte ;
  - éditeur : emprise complète (disque : enceinte + 2 cases) validée pour
    le Départ ; aucun camp neutre dedans ; camp neutre à 17 cases au moins
    du Départ (14 avant : le disque réservé plus la clairière d'un camp
    font 16) ;
  - le générateur réserve l'emprise de toutes les rotations.
- **Effet de jeu** : début de partie plus rapide et plus « base » (deux
  ouvriers, 4 places de population de plus, Auberge immédiate) ; à
  rejouer.
- **Plus tard** : départ minimal, départ fortifié, autre faction, choix du
  preset.
- **Sources** : `config/startingBase.ts`, `config/mapDef.ts`,
  `config/maps/proceduralSurvival.ts`, `main.ts`, `editor/editorState.ts`,
  `editor/mapSerializer.ts`.

### G39 — Générateur : aucun passage d'une case (KI-65)

- **Statut** : Active (2026-11-04).
- **Constat** : la grille A* ne connaît pas le rayon des corps ; un passage
  d'une case lui paraît praticable alors que le Héros (rayon 0,6) n'y passe
  pas et oscille. Trois sources sur les cartes générées : gisement posé
  avec une seule case libre contre un arbre (KI-65), arbre contre le flanc
  d'une rampe, baril de camp contre une falaise.
- **Choix de la passe** : gisements posés avant une seconde mise en forme
  des forêts qui les traite en obstacles fixes (goulets élargis en
  retirant des arbres, poches reliées) ; deux cases sans eau, relief,
  rampe ni autre gisement autour ; flanc de rampe compté comme mur dans la
  détection des goulets ; abords stricts des camps neutres ; connexité
  recalculée avec les gisements ; densité gardée par déplacement local des
  candidats. Mesuré sur 12 graines : 312 / 312 gisements de pierre, 72 / 72
  d'or, 24 camps, 457 tas contre 458, −3,9 % d'arbres, génération ~250 ms
  (~140 avant).
- **Limite** : un passage d'une case posé à la main dans l'éditeur reste
  possible (KI-66).

### G40 — Passe de modernisation 1 : retrait du legacy de la boucle en manches

- **Statut** : Active (2026-11-04).
- **Contexte** : depuis G10 (temps réel continu), la Survie n'empruntait
  plus la boucle préparation → bataille → fin de manche, mais tout son code
  restait : `main.ts` à 10 536 lignes, 32 `inPlacementPhase`, une Boutique
  masquée, un inventaire de parchemins masqué, un agrandissement désactivé,
  un quota de production « par manche » encore appliqué, quatre talents
  sans effet possible. L'audit préalable (rapport Fable 5.1) l'a listé.
- **Demande d'Antoine** : retirer ce qui est clairement mort ou trompeur,
  sans changer l'équilibrage général, sans refaire `sim/`, sans toucher à
  Cargo, Camps, Palissade V2, StartingBase, MapDef, Éditeur de Survie ni
  au pipeline de stats du Héros ; mettre d'abord un filet de sécurité
  (tests dans le dépôt).
- **Retiré** : phase de placement (emplacements, aperçus, panneau « Prêt
  pour la bataille », avertissement d'or restant) ; Boutique de run
  (achat ×1 / ×5, annulation, vente, onglets, « +100 or ») ; parchemins de
  bataille et inventaire de run (`data/items.ts`, `RunState.inventory`,
  barre d'inventaire, armement) avec leurs primitives de simulation
  (zones persistantes, projectiles d'ombre, `applyIceNovaRoot`) ; écran
  de fin de manche et bilan (`run/battleSummary.ts`) ; agrandissement de
  la carte (`run/mapExpansion.ts`, E4) ; quota gratuit « par manche »
  (`UnitProductionConfig`, `unitsProducedPerWave`) ; améliorations de
  parchemins de l'Église puis du Sanctuaire ; talents Aux petits oignons,
  Blizzard, Soins excédentaires et Recyclage (remboursés,
  `REMOVED_TALENT_REFUNDS`) ; HUD d'or et de population séparés, zone
  « Vendre », toast « Unité débloquée », `run/population.ts`,
  `run/recruitment.ts`, `render/iceNova.ts`, `render/recyclageAura.ts`,
  `render/shadowProjectileView.ts`.
- **Conservé** : l'inventaire RPG du Héros et l'Éditeur d'items ; les
  sorts du Héros ; la Forge (unités + Baliste) ; le Sanctuaire (Mage,
  Niv. 2) ; l'architecture de l'arbre de talents et ses 5 talents ;
  `Entity.rootTimer` (statut générique sans source) ; `countsForDefeat`
  (information) ; le pas d'ouverture `openBattleWithFormationStep` au
  démarrage (candidat au retrait, KI-68) et l'enregistrement du déblocage
  par victoire (C4, KI-67) — tous deux retirés ensuite par G41 (2026-11-05).
- **Corrigé au passage** (bugs latents révélés par le retrait) : la Forge
  refusait tout achat en Survie (garde de préparation) ; le point de
  ralliement était refusé sur l'Auberge, le Sanctuaire, l'Église et
  l'Écurie (garde sur `production` au lieu de `recruitmentUnlock`) ; la
  Forge n'était pas déclarée `runUpgradeSite: 'forge'`.
- **Changements de ressenti signalés** : plus d'unité gratuite au début
  d'une vague (le quota « par manche ») ; le Camp d'archerie n'est plus
  améliorable (son Niv. 2 ne faisait que doubler ce quota ; à redéfinir
  en Pass 2, KI-69) ; plus de revente d'unités.
- **Filet de sécurité** : `arrow-tactics/tests/` (`npm run test:sim`,
  `npm run test:game`, `npm test`), scripts repris des passes précédentes
  plus `tests/sim/modernisation.mts`, `tests/game/forge-jeu.cjs` et
  `tests/game/defaite-jeu.cjs` ; voir `ARCHITECTURE.md` §17.
- **Mesure** : `main.ts` 10 536 → 8 068 lignes, `inPlacementPhase` 32 → 0
  (une mention en commentaire), `ui/screens.ts` 2 333 → 1 173,
  `ui/style.css` 4 025 → 3 487.
- **À ne pas faire** : ne pas réintroduire une phase de préparation, une
  Boutique globale ou un quota gratuit par vague sans décision explicite ;
  ne pas reprendre les parchemins depuis le code supprimé sans repenser
  leur place (G10, `GAME_DESIGN.md` §7).
- **Sources** : `main.ts` (`startSurvivalWorld`, `endSurvivalRun`,
  `realtimeBuildingAction`), `run/runState.ts`, `run/runUpgrades.ts`,
  `run/metaProgress.ts`, `data/talents.ts`, `data/buildings.ts`,
  `sim/world.ts`, `tests/`.

### G41 — Passe de modernisation 2 : modèle d'améliorations du Hero RTS

- **Statut** : Active (2026-11-05). Toutes les valeurs sont
  **PROVISOIRES**.
- **Contexte** : après G40, la Forge restait une boutique d'améliorations
  par type d'unité (niveaux de production non rétroactifs, surcoût de
  recrutement, écran modal qui figeait le jeu), le Camp d'archerie n'avait
  plus de Niv. 2, le Sanctuaire et l'Écurie un Niv. 2 placeholder (+5 PV du
  bâtiment), l'Église un soin instantané de toute l'armée contre de l'or,
  l'or des gisements dépendait de la Forge (G37 ouvert), le démarrage
  gardait un pas d'ouverture (KI-68) et le déblocage par victoire était
  enregistré sans consommateur (KI-67).
- **Décisions d'Antoine** :
  - **Forge = technologies militaires globales** : « Armes forgées I »
    (+10 % dégâts) et « Armures forgées I » (+10 % PV max) pour toutes les
    unités militaires, présentes et futures ; jamais le Héros, le
    Villageois, la Baliste ni les bâtiments ; un seul palier chacune (II /
    III possibles plus tard, non implémentés) ; coûts 20 or + stock, 30 s ;
  - **améliorations spécifiques = bâtiment producteur**, un seul niveau par
    type, global à la run, rétroactif : Camp d'archerie Niv. 2 → Archers
    +2 PV, +1 dégâts (KI-69 close) ; Sanctuaire Niv. 2 → Mages +3 PV, +2
    Boule de feu ; Écurie Niv. 2 → Cavaliers +5 PV, +5 % vitesse (dans la
    chaîne normale des stats, avant le ×1,4 global) ; Caserne Niv. 2 →
    Homme d'armes, plus la technologie « Entraînement des hommes d’armes »
    (+3 PV, +1 dégâts, 7 or : l'ancien niveau de Forge, sans surcoût de
    recrutement) ;
  - **Héros = progression séparée** (niveau, équipement, futur arbre) ;
  - **or naturel exploitable dès le départ** (G37 tranchée) ;
  - **toutes les recherches en temps réel**, par la file de production du
    bâtiment (commande `research`, mêmes règles que les unités : payée à
    la commande, annulable, perdue avec le bâtiment sans remboursement) ;
    une technologie terminée reste acquise ; deux Forges partagent la
    recherche ; aucun écran ne fige le jeu (écran de la Forge retiré) ;
    Mine et Tour passent aussi par la file (20 s) ;
  - **Baliste** : amélioration depuis sa propre fiche, par sa file ; valeurs
    inchangées ; **plafond Niv. 5** (4 améliorations, `maxLevel` = 4,
    provisoire ; finalisation du 2026-11-05) : « Niveau maximum atteint »,
    aucune commande acceptée au-delà ;
  - **Église** : soin instantané de l'armée retiré (rythme de l'ancien jeu
    en manches ; Paladin, Oracle et futurs supports) ; son Niv. 2 (+5 PV du
    bâtiment) retiré lui aussi (finalisation du 2026-11-05) : bâtiment de
    production seul (Oracle, Vengeur), progression à redéfinir plus tard
    avec le gameplay soutien ;
  - **une seule hiérarchie de stats** : base + niveau explicite éventuel
    + niveau du producteur + technologies = stats finales ; le coût de
    recrutement ne dépend jamais de la puissance (l'ancien modèle
    « plus fort et plus cher » est abandonné) ; `Entity.level` reste une
    donnée sans scaling ;
  - **démarrage direct** (KI-68 close) et **déblocage par victoire retiré**
    (KI-67 close, C4) ; la Sentinelle reste dormante.
- **Retiré** : `openBattleWithFormationStep` ; `playerUnlockMode`,
  `defeatedEnemyUnitIds`, `registerEnemyDefeat`, `canPlayerRecruitUnit`,
  migration `unlockedUnits` ; `data/unitUpgrades.ts` (partie joueur),
  `OwnedUnit.productionLevel`, surcoût de recrutement ; écran de la Forge
  (`unitUpgradeShop`, CSS, handlers), `purchaseRunUpgrade` ;
  `run/churchHeal.ts`, `armyHeal`, action `healArmy` ; `goldPickaxe`,
  `unlocksTools`, `run/harvestPermissions.ts`, annonce et message
  « il faut une Forge » ; `hpPerLevel` du Sanctuaire et de l'Écurie ;
  amélioration instantanée des bâtiments.
- **Ajouté** : `data/technologies.ts`, `data/unitBonus.ts`,
  `BuildingDef.upgradeScope` / `rosterBonusPerLevel`, `UnitDef.hero`,
  `isMilitaryUnit` ; `run/technologies.ts`, `run/productionOrders.ts`
  (source unique des commandes), `run/playerUnitStats.ts` réécrit
  (`computePlayerUnitStats`), `run/buildingUpgrades.ts` réécrit
  (portées) ; commande `research` et événements typés dans
  `sim/systems/buildingProduction.ts`, `World.applyUnitStats` (PV à la
  même fraction) et `World.applyBuildingStats` ; fiches (`research`,
  `upgradeBallista`, lignes « Terminé / En recherche », « Niv. 2 |
  Archers : +2 PV, +1 dégâts », « débloque : Homme d’armes »).
- **Renommé** : `data/unitUpgrades.ts` → `data/enemyWaveUpgrades.ts`,
  `run/unitUpgradeEffects.ts` → `run/enemyWaveEffects.ts` (renfort des
  vagues, inchangé).
- **Changements de ressenti signalés** : les améliorations deviennent
  rétroactives (unités présentes incluses) ; plus de surcoût de
  recrutement ; Mine et Tour s'améliorent en 20 s au lieu d'instantanément
  ; le soin de l'Église disparaît ; l'or des gisements est disponible dès
  le départ ; la Forge coûte toujours 10 or / 5 bois / 5 pierre mais n'a
  d'intérêt qu'avec une armée militaire.
- **Filet de sécurité** : `tests/sim/technologies.mts` (données, Forge,
  destruction, deux Forges, producteurs, Caserne, Baliste, file unique,
  Héros / Villageois exclus), `tests/game/forge-jeu.cjs` réécrit (fiche de
  la Forge, recherche en jeu sans écran, Archer présent amélioré, Baliste
  et Camp d'archerie depuis leurs fiches) ; `modernisation.mts`,
  `depart-camp.mts`, `cargo.mts`, `collecte.mts`, `depart-jeu.cjs`
  adaptés aux décisions (or libre, Forge sans outil).
- **À ne pas faire** : ne pas remettre d'amélioration par type d'unité à
  la Forge ; ne pas créer de niveaux infinis de technologie (I → II → III
  se déclarent une entrée à la fois) ; ne pas figer la simulation pour une
  commande ; ne pas lier la puissance au coût de recrutement ; ne rien
  inventer pour la Sentinelle ni un arbre pour l'Église sans décision.
- **Sources** : `data/technologies.ts`, `data/unitBonus.ts`,
  `data/buildings.ts`, `data/units.ts`, `data/resources.ts`,
  `run/productionOrders.ts`, `run/playerUnitStats.ts`,
  `run/buildingUpgrades.ts`, `run/technologies.ts`, `run/runUpgrades.ts`,
  `run/entityInfo.ts`, `sim/world.ts`, `sim/systems/buildingProduction.ts`,
  `main.ts`, `CURRENT_STATE.md` §2, §4, §6 et §14, `tests/`.

### G35 — Dépôt des ressources instantané

- **Statut** : Active (2026-11-04).
- **Demande d'Antoine** : supprimer la temporisation du dépôt (1 unité /
  0,5 s) : à l'arrivée à un point de collecte valide, tout ce qu'il accepte
  est transféré **immédiatement** (Villageois avec 5 bois à la Scierie →
  +5 bois d'un coup ; Héros avec 3 pierre + 2 or au Camp de mineur → +5
  d'un coup). Aucune barre ni attente. Toutes les autres règles restent
  (acceptation par point, dépôt partiel, cargo mixte, chaînage, retour à la
  source, dépôt manuel, reroutage).
- **Choix de la passe** : `DEPOSIT_SECONDS_PER_ITEM` supprimé
  (`data/hero.ts`) ; `cargoWork` transfère au premier pas au contact, un
  évènement `cargoDeposit` par ressource avec sa quantité ; le geste
  `deposit` n'existe plus (`working` sans `'deposit'` ; le rôle d'animation
  reste défini dans les kits, inutilisé) ; la barre d'action du Héros n'a
  plus de cas « dépôt ».
- **Sources** : `sim/systems/cargo.ts`, `data/hero.ts`, `sim/entity.ts`,
  `main.ts`.

### G31 — Caméra de jeu verrouillée sur le Héros (essai retiré)

- **Statut** : **Retirée** le 2026-11-03, le jour même (demande d'Antoine :
  « avec un peu de recul, repasse sur la vue RTS libre »). Le code est
  revenu à la caméra libre d'avant (suivi du Héros lâché par les bords ou
  le pan, zoom et inclinaison libres, Maj + clic droit pour pivoter).
- **Essai** : suivi jamais lâché, vue figée (hauteur 18, inclinaison 28°),
  rotation seule au clic droit maintenu + glisser. Rien n'en reste dans
  le code.

### G27 — Éditeur : maps authored, procédurales et hybrides

- **Statut** : Direction **active** (demande d'Antoine, 2026-11-03) ;
  génération dans l'éditeur **faite** le 2026-11-03. Le mode de carte
  définitif de la Survie reste **Ouvert** (décision d'Antoine).
- **Direction** : l'éditeur doit permettre une carte dessinée (authored),
  une carte générée (procédurale, le vrai générateur de la Survie, graine
  modifiable) et une carte générée puis retouchée à la main (hybride) ; la
  carte vide, le chargement et l'édition manuelle restent.
- **Choix de la passe** : le vrai générateur est appelé (aucune copie) ;
  la carte générée est une MapDef ordinaire enregistrée avec son état
  concret, la graine n'étant qu'une métadonnée ; la carte décrit le monde,
  jamais l'état d'une partie (Héros, vagues, minuteurs) ; génération =
  nouveau point de départ de l'historique ; tas et barils posables ; camps
  posables, déplaçables et à niveau depuis G34 (2026-11-04).

### G34 — Éditeur de Survie : camps authorables, Départ Survie, validation

- **Statut** : Active ; valeurs **provisoires** (distances, rayon des
  abords, niveau par défaut).
- **Demande d'Antoine** (2026-11-04) : faire de l'éditeur un vrai outil de
  création de cartes de Survie : camps (Petit / Grand, rosters existants)
  posables, un **camp = un seul objet logique** (type, position, niveau,
  données de reconstruction ; gardes, coffre, feu, tente, barils et décor
  dérivés), architecture **partagée** avec le générateur (pas de copie),
  sélection par n'importe quelle pièce, déplacement d'un bloc validé,
  suppression entière avec Ctrl+Z, **niveau** (1 par défaut) qui circule
  jusqu'aux gardes, override futur par unité préparé sans interface, camps
  procéduraux inchangés (niveau 1, pas de « distance = niveau »),
  **Départ Survie** explicite (position de la Baliste, le Héros à côté, un
  seul, remplaçable, validé), carte vierge réellement vierge, validation
  légère (erreurs bloquantes, avertissements), sauvegarde / rechargement
  sans déplacement, panneau de statistiques vivant, propriété claire des
  décors (un décor posé à la main à côté n'est pas supprimé avec le camp),
  même pipeline pour « Tester le scénario » ; pas de scaling de
  difficulté ; pas de retouche de l'économie.
- **Direction officielle** : **Map Survie = authored, procédurale ou
  hybride** ; **Camp = objet sémantique authorable avec niveau** ;
  **Départ Survie = donnée explicite de la carte**.
- **Choix de la passe** :
  - `MapCampDef` réduit à `{ kind, x, z, level?, facing?, guardOverrides? }` ;
    `campLayoutOf` (`data/campLayout.ts`) dérive rayon, coffre, postes,
    décor et barils — **géométrie identique** à celle du générateur du
    2026-11-02 (vérifié sur la graine 12345) ; le générateur n'écrit plus
    de décor de camp, `expandMapCamps` l'ajoute à la consommation ;
  - propriété : le décor et les barils d'un camp n'existent **que** par
    dérivation (jamais dans la carte) ; un décor ou un baril posé à part
    est indépendant. Les deux petits tas près d'un camp généré restent des
    tas indépendants ;
  - anciens fichiers : type, centre et niveau repris, décor et barils de la
    clairière retirés au chargement (avertissement console) ;
  - validation de pose (`campPlacementIssue`) : mêmes critères que le
    générateur, sans sa connexité exacte (les « abords ouverts » remplacent
    le test de liaison à la Baliste) ; écarts provisoires : 10 cases entre
    camps à la main (20 au générateur), 17 cases au Départ (14 avant le
    camp de départ arrondi), 12 cases libres
    dans la couronne ; un arbre dans la clairière est refusé (le générateur
    en abattait jusqu'à 4) ;
  - Départ Survie = le champ `ballista` existant, outil dédié, marqueur
    bleu, **territoire joueur plus exigé** (une carte dessinée pose son
    départ avant de peindre) ; la Baliste n'est affichée que posée ;
    « Nouvelle carte » = disque vierge de 96 × 96, règles `hero-rts`, sans
    Départ (la carte 18 × 26 historique disparaît) ;
  - orientation : dos du camp à l'opposé du Départ (générateur : de
    l'origine) ; un camp déplacé garde son orientation ;
  - « Tester le scénario » : validation bloquante, Héros à côté du Départ,
    fin seulement par la défaite ou Échap sur une carte `hero-rts` (les
    gardes ne comptent pas) ;
  - niveau des gardes : `resolveUnitLevel(guardOverrides[i].level,
    camp.level)` ; aucune formule de difficulté, aucun scaling.
- **Ouvert** : scaling par niveau (G20), difficulté procédurale,
  `survivalRules` et niveaux des unités dans l'interface (KI-52), un
  troisième type de camp, la Baliste comme Départ définitif ou non.
- **Sources** : `config/mapDef.ts`, `data/camps.ts`, `data/campLayout.ts`,
  `config/maps/proceduralSurvival.ts`, `config/maps/blankMap.ts`,
  `run/camps.ts`, `editor/editorState.ts`, `editor/editorUI.ts`,
  `editor/mapSerializer.ts`, `main.ts`, `ui/style.css`.

---

### G42 — Passe gameplay du 2026-11-05 : Villageois autonomes, Tourbillon, or au contact, porte, gisements du camp

- **Statut** : Active (2026-11-05). Valeurs **PROVISOIRES**.
- **Décisions d'Antoine** (2026-11-05) :
  - **Villageois idle > 1 s → travail autonome**, priorité à la ressource
    **la moins travaillée** par les autres Villageois (bois, pierre, or ;
    comptés en récolte, dépôt ou retour vers cette ressource ; jamais le
    Héros ni un Villageois libre) ; égalités : source valide la plus
    proche, puis identifiant ; déterministe, sans `Math.random` ; aucun
    rééquilibrage une fois affecté (il garde son cycle) ; tout ordre du
    joueur reste prioritaire, autonomie 1 s après sa fin ; sans source :
    inactif, nouvel essai périodique seulement ;
  - **Tourbillon compatible avec le déplacement** : lancé sans
    interrompre l'ordre en cours (ordre et chemin conservés, aucun
    `move` recréé), tout le reste inchangé (5 s, mobile, mort = fin,
    recharge 15 s à la fin, snapshot, rayon 2,25, cibles, blocages des
    autres actions) ; **10 tics / 5 s** (toutes les 0,5 s, aucun à t = 0),
    **35 %** des dégâts d'attaque figés par tic (350 % sur la durée ;
    avant : 5 × 75 %) ; **flash blanc normal sur chaque cible à chaque
    tic** (pipeline de dégâts normal, pas de hack de rendu) ; VFX conservé
    (pulse au rythme des tics) ;
  - **or de butin : ramassage automatique du Héros au contact** (corps +
    rayon de collecte), monnaie créditée aussitôt, pile supprimée ; plus
    de geste de 0,6 s, ni barre, ni ordre obligatoire (un clic droit sur
    la pile n'y envoie que le Héros) ; seul le Héros (les Villageois ne
    détournent pas leur boucle) ; l'or **extrait** d'un gisement reste du
    cargo (`minedGold` → dépôt) ;
  - **Porte de palissade refaite** : nouveau visuel simple, bois brut,
    pieux verticaux, traverses et écharpe, **sans arche ni poutre haute**
    (dessus ouvert entre deux montants), **deux vrais vantaux** gauche /
    droite, aucune face miroir ; règles de jeu intactes (collision,
    ouverture, fermeture, passage allié, blocage ennemi, construction,
    réparation, PV, largeur) ; animation et pivots conservés ;
  - **camp de départ : pierre + or garantis dans l'enceinte**, accessibles
    tout de suite, vers la périphérie intérieure, hors bâtiments / Baliste
    / porte / places d'apparition / axe de la porte, sans se chevaucher ni
    gêner la circulation ni la construction ; dérivés du preset
    `basic-camp` (même source de vérité que la Baliste, l'Auberge, les
    Maisons, les Villageois et la Palissade), **jamais écrits dans les
    maps** (aucun doublon à l'export, au rechargement, en « Tester le
    scénario ») ; même chose en run, en test et dans l'aperçu de
    l'éditeur, où ils suivent le Départ ; gisements ordinaires (quantité,
    cargo, épuisement, gravats, cases libérées).
- **Choix de la passe** :
  - `WorkerState.idleSeconds / autoRetryIn / autoNodeId / autoWorked` ;
    `WORKER_IDLE_SECONDS` = 1, `WORKER_AUTO_RETRY_SECONDS` = 5 ; une source
    choisie qui n'a rien donné est évitée à l'essai suivant (seule
    protection contre une source injoignable, sans pathfinding
    spéculatif) ; un Stop du joueur compte comme un ordre terminé ;
  - `HeroState.pendingWhirlwind` posé par `applyCommands`, démarré par
    `heroWhirlwindSystem` au même pas (après les frappes du pas : la
    première frappe tombe exactement 0,5 s après le lancement) ;
  - or au contact dans `heroWorkSystem` (avant tout travail), portée
    `rayon + PICKUP_REACH` (0,5) ; `cargoWork` ne ramasse plus l'or ;
  - porte : `GATE_POST_HEIGHT` 1,42, vantaux de pieux (rayon 0,07,
    hauteur 0,95) ; le vantail droit s'étend vers −X dans son repère au
    lieu d'être tourné de π ;
  - gisements du camp : `preset.deposits` (pierre à (4,5 ; −5,5), or à
    (−4,5 ; 5,5) en local, coins à ≈ 8,5 cases du centre, ≈ 1,6 case libre
    devant l'enceinte, aucun passage d'une case), `expandStartingBase`
    remplace `expandStartingBaseWalls` ; l'éditeur compte leurs cases dans
    la validation du Départ.
- **Changements de ressenti signalés** : les Villageois de départ se
  mettent au travail seuls (bois d'abord s'il est le plus proche, puis
  pierre et or) ; le Tourbillon frappe plus souvent et moins fort (total
  350 % au lieu de 375 %) et ne stoppe plus le Héros ; l'or se ramasse en
  passant ; deux gisements de plus près de la Baliste au départ (25 or et
  40 pierre en plus, à portée immédiate ; 250 / 250 depuis G43).
- **Filet de sécurité** : `tests/sim/villageois-autonomie.mts`,
  `tests/sim/or-butin.mts`, `tests/sim/tourbillon.mts` (mis à jour : 10
  tics, lancement en marchant), `tests/sim/depart-camp.mts` (gisements
  garantis, 12 graines), `tests/sim/cargo.mts` (fenêtres d'observation
  sous 1 s) ; en jeu : `tests/game/porte-jeu.cjs` (structure, captures),
  `tests/game/tourbillon-jeu.cjs` (flash par cible, déplacement conservé),
  `tests/game/depart-jeu.cjs` et `tests/game/editeur-procedural.cjs`
  (gisements du camp, aperçu, déplacement du Départ, sauvegarde).
- **À ne pas faire** : ne pas faire changer de ressource un Villageois en
  cours de cycle ; ne pas recréer d'ordre `move` au lancement du
  Tourbillon ; ne pas faire ramasser l'or de butin par les Villageois ; ne
  pas écrire les gisements du camp dans une `MapDef` ; ne pas remettre de
  linteau à la porte.
- **Sources** : `sim/systems/workers.ts`, `sim/systems/hero.ts`,
  `sim/systems/cargo.ts`, `sim/orders.ts`, `sim/entity.ts`,
  `data/spells.ts`, `data/hero.ts`, `render/palisade.ts`,
  `config/startingBase.ts`, `editor/editorState.ts`, `main.ts`,
  `CURRENT_STATE.md` §6 bis, §6 nonies, §6 decies, §6 octies, §6
  duodecies, `ARCHITECTURE.md` §13 decies, §13 sedecies.

### G43 — Passe corrective du 2026-11-05 : autonomie visible, récolte au contact, gestes de travail, quantités, bosquet du camp

- **Statut** : Active (2026-11-05). Valeurs **PROVISOIRES**.
- **Décisions d'Antoine** (2026-11-05) :
  - **autonomie des Villageois limitée aux ressources visibles** : un
    Villageois inactif ne choisit qu'une source actuellement visible, avec
    la même vérité que le jeu (brouillard de guerre du rendu, résolu par
    l'orchestration dans `World.visibility`), sans second système de
    vision ni « radar économique » ; une ressource sans source visible ne
    participe pas au minimum ; une fois affecté, perdre la vision ne fait
    pas lâcher le travail ; ordres du joueur toujours prioritaires ; les
    ressources du camp attirent les Villageois naturellement (visibilité,
    compte, distance), sans priorité artificielle ;
  - **récolte au contact visuellement crédible** : le Villageois travaille
    presque collé au bord de la source (bord du corps à ≤ 0,3 case du bord
    géométrique de l'arbre 1 × 1 ou du gisement 2 × 2), via un point
    d'approche sur un **côté** de la source (jamais le coin, jamais le
    centre), sans frapper de loin, sans entrer dans le rocher, sans
    oscillation ; la portée du Héros (0,7) n'est pas touchée (portée
    centralisée par unité dans `workGoal`) ;
  - **le Villageois regarde toujours sa source pendant le travail** : cap
    du rendu calculé vers la source au début du geste et gardé, sans
    tremblement ; ni direction de marche, ni `forwardDir`, ni animation ne
    l'écrasent ;
  - **animation worker descendante, plus d'estoc de lance** : hache = outil
    levé puis coup vers le tronc, pioche = coup descendant vers le
    gisement ; clips retenus : `workingA` (coup vertical debout) et
    `workingB` (coup penché vers le sol) du GLB du Héros, prêtés au rig du
    Villageois (même squelette, 29 os ciblés tous présents) ; cadence 0,65
    pour suivre le rythme de récolte (≈ 1,4 s par coup, 1 unité / 1,5 s ;
    depuis G44 : cadence calculée depuis le temps par unité) ;
    outils inchangés (mains vides hors travail, hache / pioche retirées à
    la fin, sac de cargo indépendant) ; aucune chaîne Blender ;
  - **arbre = 75 bois**, **gisement de pierre = 250**, **gisement d'or =
    250** (`HARVEST_NODE_KINDS`, seule source de vérité ; tas au sol et
    règles d'épuisement inchangés) ;
  - **StartingBase = bosquet garanti d'au moins 6 arbres + pierre + or** :
    7 arbres groupés (amas irrégulier) près d'un bord intérieur, hors
    cour, porte, axe principal, Baliste, Auberge, Maisons, gisements et
    places d'apparition ; dérivés du preset `basic-camp` (ni codés dans
    `main.ts`, ni sérialisés), identiques en run, en « Tester le
    scénario » et dans l'aperçu de l'éditeur, où ils suivent le Départ ;
    validation et générateur réservent leurs cases ; navigation du camp
    préservée (aucun passage d'une case).
- **Choix de la passe** :
  - `World.visibility` (null = tout visible) posée par `main.ts` avant
    `world.step` (`fogActive() ? fogOfWar.isVisible : null`),
    `HeroWorkContext.isVisible`, filtre dans `chooseWork` ;
  - `WORKER_HARVEST_REACH` = 0,3 ; `HARVEST_STAND_GAP` = 0,15 ;
    `workGoal` rend `box`, `harvestStandPoint` dans `movementSystem` ;
    le Héros profite aussi du point d'approche (il n'oscille plus en
    diagonale) avec sa portée inchangée ; **aucun repli** : une source sans
    côté libre n'a aucun point de travail, l'ordre s'arrête au premier pas
    (manuel : événement `unreachable`, message « Aucun accès à cette
    ressource » ; autonome : abandon silencieux, source évitée, autre
    source choisie) ; ramassage et dépôt restent sur la pose de repos
    (décision d'Antoine, polish animation worker en parking) ;
  - `UnitViews.setWorkTargetResolver` + `renderedFacing` ; `ClipRole.from`
    + `clipsOfFile` dans `toonUnitRig.ts` ;
  - bosquet : `preset.trees` = (−2, −8) (−1, −8) (0, −8) (1, −8) (−2, −7)
    (−1, −7) (0, −7) en local (deux rangs décalés, 4 + 3), à 2 cases de la
    Maison A et du gisement de pierre, ≈ 1,6 case de l'enceinte ;
    `startingBaseObstacles` remplace `startingBaseDepositObstacles`.
- **Changements de ressenti signalés** : les Villageois n'explorent plus
  « à l'aveugle » (sans source visible, ils attendent) ; ils coupent et
  minent collés à la source, face à elle, avec de vrais coups de hache /
  pioche ; les sources durent beaucoup plus longtemps (×3,75 pour le bois,
  ×6,25 pierre, ×10 or : 525 bois + 250 pierre + 250 or disponibles dans
  l'enceinte dès le départ) ; le camp de départ est plus boisé.
- **Filet de sécurité** : `tests/sim/villageois-autonomie.mts` (sections 7
  à 9 : visibilité, portée, quantités / décompte / épuisement / tas),
  `tests/sim/depart-camp.mts` (bosquet : géométrie 4 rotations, 12 graines,
  chaque source atteinte, aucun passage d'une case) ; en jeu :
  `tests/game/recolte-jeu.cjs` (contact, orientation sur plusieurs côtés,
  clips `workingA` / `workingB`, outils, cadence, captures),
  `tests/game/depart-jeu.cjs` et `tests/game/editeur-procedural.cjs`
  (bosquet en run, aperçu, déplacement du Départ, sauvegarde, « Tester le
  scénario »).
- **À ne pas faire** : ne pas faire choisir une source invisible à un
  Villageois ; ne pas créer un second système de vision côté simulation ;
  ne pas réduire `HARVEST_REACH` du Héros ; ne pas coder le bosquet dans
  `main.ts` ni l'écrire dans une `MapDef` ; ne pas dupliquer 75 / 250 /
  250 hors de `data/resources.ts`.
- **Sources** : `sim/world.ts`, `sim/systems/workers.ts`,
  `sim/systems/hero.ts`, `sim/systems/movement.ts`, `data/hero.ts`,
  `data/resources.ts`, `render/unitViews.ts`, `render/toonUnitRig.ts`,
  `config/startingBase.ts`, `editor/editorState.ts`, `main.ts`,
  `CURRENT_STATE.md` §6 bis, §6 nonies, §6 duodecies, §16,
  `ARCHITECTURE.md` §13 sedecies, `EDITOR.md`, `KNOWN_ISSUES.md` KI-64.

### G44 — Passe économie du 2026-11-05 : cargo 10, temps par ressource, Héros ouvrier modéré

- **Statut** : Active (2026-11-05). Valeurs **PROVISOIRES**, pas une
  balance compétitive : une économie agréable pour continuer à développer.
- **Mesures avant** (camp de départ, graine 12345, simulation) : un
  Villageois remplissait son cargo de 5 en 7,5 s et rentrait toutes les
  9 à 10 s (≈ 30 unités / min) ; le Héros (cargo 10) faisait 25 à 37 / min
  et était le meilleur ouvrier ; un gisement de 250 se vidait en 8 min avec
  un seul Villageois, en moins de 4 min avec deux.
- **Décisions** :
  - **cargo Villageois 10** (Héros 10 inchangé) : trajets divisés par
    deux, le Villageois reste 20 à 25 s à sa source ;
  - **temps par unité par ressource** (`HARVEST_NODE_KINDS[r].seconds`) :
    bois 2 s, pierre 2,5 s, or 3 s (1,5 s pour tout avant ; or 2,5 s
    dans la première version de la passe, porté à 3 s à la finalisation :
    l'or un peu plus lent sans gonfler les réserves de toutes les cartes) ;
    un seul rythme pour tout n'était pas pertinent (le minage doit être
    plus lent que la coupe, et les gisements durer) ; la cadence de la
    pioche suit la ressource de l'ordre ;
  - **Héros ×1,25** (`HERO_HARVEST_FACTOR`) : il aide et récolte en
    exploration, les Villageois restent la vraie économie ; ses stats de
    combat ne bougent pas ;
  - **cadence visuelle** : deux coups d'outil par unité, à la vitesse
    naturelle du clip (`HARVEST_STROKES_PER_UNIT`), calculée au lancement
    du geste par le rendu ;
  - **Mine inchangée** (3 à 7 or / 60 s, ≈ 5 or / min) : passive, sans
    population ni micro-gestion, durable ; le rapport ≈ ×3 avec un mineur
    actif (16 à 17 or / min) est accepté provisoirement (Antoine) ;
  - coûts des bâtiments, Scierie, Camp de mineur, dépôt instantané,
    autonomie : inchangés.
- **Mesures après** : Villageois 26 bois / min, 20 pierre / min,
  16 à 17 or / min à 3 s (20 / min mesurés à 2,5 s ; 11 trajets en 5 min
  au lieu de 32) ; Héros 20 / 17 / 13 ;
  2 Villageois autonomes sur 5 min : 110 pierre + 110 or (ils prennent
  les deux gisements, plus proches de la cour que le bosquet) ; 3 : 125
  bois + 110 pierre + 110 or ; 5 : 245 / 110 / 220, l'or presque vide
  (29) à 5 min avec deux mineurs ; 20 Villageois autonomes : 3,1 ms par
  pas de simulation.
- **Points ouverts** : les bâtiments coûtent moins d'un trajet de
  Villageois en bois / pierre (Maison 6 bois = 12 s de coupe) : **les
  coûts bois / pierre sont trop faibles par rapport à un cargo de 10**,
  passe séparée à venir (`ROADMAP.md`) ; le gisement d'or du camp reste
  vidable en 15 min par un Villageois, 8 min par deux.
- **Filet de sécurité** : `tests/sim/economie.mts` (mesure légère :
  temps à la source, cycle, rendement, répartition à 3 Villageois),
  `cargo.mts`, `collecte.mts`, `vitesse.mts`, `modernisation.mts`,
  `depart-camp.mts`, `villageois-autonomie.mts` (durées recalées) ;
  en jeu : `cargo-jeu.cjs`, `villageois-jeu.cjs`, `recolte-jeu.cjs`
  (cadence depuis les données), `depart-jeu.cjs`.
- **Sources** : `data/resources.ts`, `data/hero.ts`, `sim/systems/cargo.ts`,
  `render/unitViews.ts`, `render/toonUnitRig.ts`, `main.ts`
  (`heroActionProgress`), `CURRENT_STATE.md` §6 bis, §6 nonies, §6
  undecies, `ARCHITECTURE.md` §13 decies.

### G45 — Coûts recalés autour d'un cargo Villageois de 10

- **Statut** : Active (2026-11-05). Valeurs **PROVISOIRES**, pas une
  balance définitive : bois et pierre doivent compter comme de vraies
  ressources RTS, l'or rester utile sans être la seule contrainte.
- **Constat** (G44) : tout bâtiment coûtait 5 à 12 bois / pierre, moins
  d'un trajet de Villageois (10 unités en 23 à 27 s) ; l'or était la seule
  contrainte, Scierie et Camp de mineur sans enjeu.
- **Échelle** : petit bâtiment économique 1 à 2 cargaisons de matière,
  militaire standard 2 à 4, avancé / spécialisé 3 à 6 ; bois pour les
  bâtiments légers (Maison, Auberge, Scierie, Camp d'archerie, Palissade),
  pierre pour les lourds (Tour, Forge, Église, Sanctuaire), mixte pour le
  militaire (Caserne, Écurie). Ordres de grandeur, pas des règles.
- **Décisions** (`data/buildings.ts`, `data/technologies.ts`) : Maison
  0 or + 10 bois ; Scierie 5 or + 15 bois ; Camp de mineur 5 or + 10 bois
  + 10 pierre ; Mine 20 or + 10 bois + 5 pierre (une Mine passive ne coûte
  pas moins de matière qu'une Maison) ; Auberge 10 or + 20 bois ; Caserne
  15 or + 20 bois + 10 pierre ; Camp d'archerie 15 or + 25 bois + 5 pierre ;
  Forge 10 or + 15 bois + 20 pierre ; Tour 15 or + 10 bois + 25 pierre ;
  Sanctuaire 25 or + 15 bois + 20 pierre ; Écurie 20 or + 25 bois + 15
  pierre ; Église 35 or + 15 bois + 25 pierre ; Armes forgées I 20 or + 20
  bois + 10 pierre ; Armures forgées I 20 or + 10 bois + 20 pierre ;
  Entraînement des hommes d'armes 7 or + 10 bois + 5 pierre. Palissade
  inchangée (0,5 bois par case : l'enceinte de départ vaut 33 bois, un peu
  plus d'un trajet). Rendements, cargo, autonomie, stats, vagues : rien.
- **Début de partie mesuré** (G44, 3 Villageois autonomes dès le départ,
  stock 20 or) : 1 min 20 bois / 20 pierre / 30 or → Maison et Scierie ;
  2 min 50 / 40 / 50 → Caserne ou Forge en plus ; 5 min 125 / 110 / 110 →
  Maison + Caserne + Forge + Tour laissent 70 bois / 55 pierre / 70 or :
  l'ensemble Caserne + Forge + Sanctuaire + Tour + Écurie (85 bois, 90
  pierre, 85 or) demande les cinq minutes complètes et des choix. Avec deux
  Villageois seuls (pierre + or, 0 bois) seule la Mine ou la Tour reste
  payable : le troisième Villageois (5 or) est la vraie première décision.
- **Non touché, à auditer plus tard** : améliorations de bâtiments
  (Caserne, Camp d'archerie, Mine, Tour, Sanctuaire, Écurie) et de la
  Baliste payées en or seul (matière absente : ajouter un coût matière
  demande un passage dans `run/productionOrders.ts`) ; coûts des unités
  en or seul (Villageois 5, Homme d'armes 2, Archer 3) cohérents avec les
  nouveaux prix, balance des unités plus tard.
- **Filet de sécurité** : `run/buildingCosts.ts` (coût matière, payable,
  débit exact ; purs) et `tests/sim/couts.mts` ; `collecte.mts`,
  `technologies.mts`, `forge-jeu.cjs` (débits exacts) recalés.
- **Sources** : `data/buildings.ts`, `data/technologies.ts`,
  `run/buildingCosts.ts`, `main.ts`, `CURRENT_STATE.md` §6 bis, §6 nonies,
  §14.

### G46 — Passe du 2026-11-05 : XP, grand camp, or visible, Villageois constructeurs, Maj, double-clic, types de dégâts, banque d'items, récompense de vague

- **Statut** : Active (2026-11-05). Valeurs **PROVISOIRES**.
- **Décisions d'Antoine** (2026-11-05) :
  - **XP du Héros : portée ≈ 12** (`HERO_XP_RANGE`, 6 avant) ; quantité,
    courbe, partage et règles de kill inchangés (portée retirée le 2026-11-21,
    G63 : XP de la ville, toute mort ennemie) ;
  - **StartingBase beaucoup plus grande** : enceinte de rayon 15 (10,5
    avant), même langage visuel (dodécagone, porte, Baliste, Auberge, deux
    Maisons, deux Villageois, bosquet, pierre, or), éléments repoussés vers
    la périphérie, grande cour constructible (549 cases libres contre
    241) ; emprise, aperçu, validation, générateur, navigation, sauvegarde
    et « Tester le scénario » suivent le même modèle dérivé ;
  - **2 gisements d'or visibles au départ minimum** : celui de l'enceinte
    et un second dehors, accessible, hors murs, eau et falaise, à l'écart
    des camps, réellement dans la vision initiale (garantie du générateur
    `nearbyGold`, avertissement de l'éditeur sur une carte dessinée) ; la
    vision de la Baliste passe à 21 pour l'assurer ;
  - **les Villageois peuvent construire**, avec exactement les règles du
    Héros (une seule architecture de construction) ; ordre manuel
    prioritaire sur l'autonomie, qui reprend 1 s après ;
  - **Maj = placement répété** (chaque pose validée et payée séparément ;
    ressources insuffisantes → sortie propre ; Échap quitte toujours ;
    Héros et Villageois) ; tracé de Palissade inchangé ;
  - **double-clic sur un bâtiment allié = sélection des bâtiments du même
    type visibles à l'écran** (viewport, hors brouillard) ; anneaux sur
    tous, fiche « Maisons ×N » ; actions attachées au bâtiment principal
    (pas de commandes groupées dans cette passe) ;
  - **DamageType = physical / magic**, une seule voie de dégâts, sans
    résistances pour l'instant ; **Tourbillon = physique** ; Boule de feu
    et feu des coups = magiques ; le Soin n'est pas un dégât ;
  - **loot = banque d'items curated**, aucune stat aléatoire par run :
    ItemDef fixe + `itemLevel` + progression déterministe = ItemInstance ;
    **2 items par slot pour l'instant** ; **stuff tank / dégâts physiques /
    dégâts magiques** ; la banque est visible et modifiable dans l'Éditeur
    d'items ;
  - **fin de vague = choix entre 2 items du niveau de la vague**, panneau
    non bloquant (pas de retour à l'écran de fin de manche), sac plein →
    la récompense attend, plusieurs vagues → file ;
  - **ancien +5 or de vague supprimé** (loot des ennemis, Mine, camps
    inchangés).
- **Choix de la passe** : enceinte 15 plutôt que 14 (géométrie propre, 36
  pièces) avec vision 21 ; anneau des vagues laissé à 22 (un anneau à 26
  déplaçait collines et mares et cassait l'accès de 3 graines sur 12 :
  les vagues apparaissent à ~7 cases des murs, à revoir avec les Vagues
  V2) ; or proche à 18,5 cases, hors ±60° de la porte ; bonus magique
  porté par `HeroEquipmentBonus.magicDamage` sans consommateur (aucun sort
  offensif du Héros) ; Hache du chef pillard retirée (2 items par
  emplacement), remplacée par la Cuirasse de plates (rare) dans les
  coffres ; objets de main secondaire et pièces de corps sans visuel
  (KI-44) ; niveau d'item dans les cases du sac et `equippedLevels`,
  anciennes sauvegardes lues comme niveau 1 ; tirage des récompenses =
  `Rng` sur graine de carte + vague.
- **Changements de ressenti signalés** : le Héros gagne l'XP de loin ; le
  camp est bien plus vaste et les vagues arrivent plus près des murs ; la
  Baliste voit plus loin ; un second or est à portée immédiate ; les
  Villageois construisent ; plus d'or de fin de vague mais un équipement ;
  les items montent en puissance avec les vagues.
- **Filet de sécurité** : `tests/sim/loot-bank.mts`, `degats-types.mts`,
  `recompense.mts`, `heros-niveaux.mts` (portée), `villageois-autonomie.mts`
  (section 12), `depart-camp.mts` (rayon 15, or proche, cour libre),
  `camps-authored.mts`, `camp.mts`, `cargo.mts`, `mana-soin.mts`
  (recalés) ; en jeu : `construction-jeu.cjs` (Villageois constructeur,
  Maj, double-clic), `recompense-jeu.cjs`, `depart-jeu.cjs`,
  `editeur-procedural.cjs`, `equipement-jeu.cjs` (18 items).
- **À ne pas faire** : ne pas regénérer d'item à stats aléatoires ; ne pas
  créer une seconde banque ni des ItemDef invisibles à l'éditeur ; ne pas
  dédoubler la voie de dégâts ; ne pas ajouter de bonus de vitesse de
  construction à plusieurs ; ne pas remettre d'or de fin de vague.
- **Sources** : `data/hero.ts`, `data/equipment.ts`, `data/loot.ts`,
  `data/vision.ts`, `sim/damage.ts`, `sim/inventory.ts`, `sim/orders.ts`,
  `sim/systems/hero.ts`, `sim/systems/workers.ts`, `sim/systems/combat.ts`,
  `sim/systems/abilities.ts`, `sim/systems/buildingAttack.ts`,
  `sim/playerArrow.ts`, `run/runState.ts`, `run/waveRewards.ts`,
  `config/startingBase.ts`, `config/maps/proceduralSurvival.ts`,
  `data/campLayout.ts`, `editor/editorState.ts`, `ui/waveRewardPanel.ts`,
  `itemEditor/*`, `main.ts`, `CURRENT_STATE.md` §2, §6 bis, §6 ter, §6
  quinquies, §6 duodecies, §7, §16, `ARCHITECTURE.md` §7, §13 ter, §13
  quinquies, §13 septdecies, `GAME_DESIGN.md` §8.

### G47 — Passe du 2026-11-05 : acquisition, clic droit d'inventaire, icônes, Héros désélectionnable, barres de file, ralliement direct, effets d'arme

- **Statut** : Active (2026-11-05). Valeurs **PROVISOIRES**.
- **Décisions d'Antoine** (2026-11-05) :
  - **Loot portable + slot vide = auto-équipement** ; une seule règle
    d'acquisition pour récompense, coffre et futur drop ; **jamais** de
    remplacement d'une pièce portée ni de comparaison de puissance ; mention
    jaune « Emplacement vide — sera équipé automatiquement » avant de choisir ;
  - **Clic droit inventaire = équiper / déséquiper** ; échange dans la case
    libérée ; sac plein au retrait : refus, « Inventaire plein » ;
  - **Une icône par EquipmentSlot**, table unique, pas de nouveaux slots ;
  - **Héros désélectionnable ; HUD RPG indépendant de la sélection RTS** ;
    clic gauche sur terrain vide = aucune sélection ; aucun ordre implicite ;
    pas de resélection automatique ; politique de caméra inchangée ;
  - **ProductionOrders affiche une barre de progression commune à celle des
    actions** ; seul le premier ordre progresse ;
  - **Bâtiment producteur sélectionné + clic droit terrain = ralliement** ;
    groupe homogène : même point ; priorités UI → unités → producteurs → rien ;
  - **DamageType reste physical / magic ; DamageSchool magique = fire / frost /
    arcane / nature / holy / shadow** ; Tourbillon et attaques d'armes
    physiques ; une seule voie `applyDamageToEntity` ;
  - **Effet d'arme = toutes les N attaques réussies, K déclenchements d'un
    effet déterministe** ; dégâts par déclenchement : valeur + bonus
    `magicDamage` (provisoire) ; pas d'effet de statut ;
  - **Ancien Feu à chaque coup devient N = 1 / K = 1 / fire** ; import
    converti, export au nouveau format.
- **Choix de la passe** (à valider ou corriger) : Héros sélectionné au
  lancement ; sac plein : carte active si son emplacement est vide (aucune
  case n'est nécessaire) ; « Réparer » d'une fiche ordonne toujours au Héros ;
  sans constructeur sélectionné, Construire est grisé et un chantier existant
  attend ; `contextmenu` global conservé ; la fiche d'entité prend les clics
  (nécessaire à « UI → UI seulement ») ; montant d'un effet fixe, sans
  progression par niveau ; cible à 0 PV : compteur consommé, sans dégâts ;
  `arrowItems.give` reste vers le sac (outil de test).
- **Changements de ressenti et d'équilibrage signalés** : la première pièce de
  chaque emplacement agit sans passer par l'inventaire ; un clic sur le terrain
  désélectionne le Héros, et un clic droit ensuite ne fait rien (le plus gros
  changement d'habitude) ; plus de clic à travers la fiche, ni de zoom molette
  au-dessus ; `magicDamage` n'était lu par rien et augmente maintenant les
  déclenchements de la Lame des braises (seule arme à effet) : équilibrage
  légèrement changé dès qu'un bonus magique est porté.
- **À trancher** : aucun item magique de la banque n'a d'effet déclenché, donc
  `magicDamage` n'agit aujourd'hui que via la Lame des braises, une arme
  physique : l'orientation magique reste faible tant qu'aucune arme magique ou
  sort offensif n'existe.
- **Filet de sécurité** : `tests/sim/acquisition.mts`, `effets-arme.mts`,
  `file-prod.mts`, `degats-types.mts`, `camp.mts` ; en jeu :
  `ergonomie-jeu.cjs`, `item-editeur.cjs`, `recompense-jeu.cjs`,
  `equipement-jeu.cjs`, `forge-jeu.cjs`, `construction-jeu.cjs`,
  `camp-boucle.cjs` (KI-72).
- **À ne pas faire** : pas de seconde règle d'acquisition par source ; pas
  d'ordre implicite au Héros ; pas de nouvelle voie de dégâts ; pas de compteur
  d'effet pour un item du sac ; pas de hasard dans un déclenchement ; ne pas
  commencer les Vagues V2 ici.
- **Sources** : `data/damageTypes.ts`, `data/equipment.ts`, `data/heroes.ts`,
  `sim/inventory.ts`, `sim/damage.ts`, `sim/entity.ts`, `sim/world.ts`,
  `sim/systems/combat.ts`, `sim/systems/hero.ts`, `run/entityInfo.ts`,
  `run/heroEquipment.ts`, `run/productionOrders.ts`, `render/battleSelection.ts`,
  `render/rallyMarkers.ts`, `ui/slotIcons.ts`, `ui/heroInventory.ts`,
  `ui/actionProgress.ts`, `ui/entityInfoPanel.ts`, `ui/waveRewardPanel.ts`,
  `ui/combatOverlay.ts`, `itemEditor/*`, `main.ts`, `CURRENT_STATE.md` Fiche
  d'entité, §2, §6 ter, §6 quinquies, §6 sexies, §16 ter, `ARCHITECTURE.md` §7,
  §13 ter, §13 quinquies, §13 octodecies, `GAME_DESIGN.md` §7, §8.

### G48 — Passe du 2026-11-06 : placement libre, enchaînement des chantiers, 4 portes, mort du Héros

- **Statut** : Active (2026-11-06). Valeurs **PROVISOIRES**.
- **Décisions d'Antoine** (2026-11-06) :
  - **Map, navigation et génération restent en grille** ; l'éditeur et le
    générateur gardent la leur ;
  - **placement joueur des bâtiments = continu** : centre à coordonnées
    flottantes, sans snap, pour tous les bâtiments standards (Palissade non migrée) ;
  - **navigation dérivée de l'empreinte continue**, pas de navigation continue ;
  - **rotation par pas de 15°**, touche R, l'empreinte suit ; Maj réservée à la
    pose répétée ;
  - **fin d'un chantier → le constructeur cherche un autre chantier allié proche**
    (`AUTO_CONSTRUCT_RANGE` 12) : réellement inachevé, au joueur, atteignable, le plus
    proche, id le plus bas ; ordre manuel prioritaire, pas de nouveau bonus ;
  - **camp de départ = 4 portes ouvertes, une par côté**, le même système de porte ;
  - **mort du Héros = VFX blanc héroïque montant vers le ciel**, à la mort seulement,
    sans cinématique ni changement du retour ; audio parqué.
- **Choix de la passe** (à valider ou corriger) : marge de pose 0,2 ; marge de
  navigation 0,2 (0,5 + 0,2 = 0,7, rayon du Cavalier, corps le plus large) ; toute case
  touchée est bloquée (prudent, KI-73) ; `AUTO_CONSTRUCT_RANGE` mesuré depuis le
  constructeur ; Ctrl+molette gardé au même pas de 15° ; rotation conservée entre deux
  poses en Maj, remise à 0 à chaque nouveau choix au menu ; R hors pose garde la caméra ;
  empreinte continue aussi pour les bâtiments préconstruits du camp ; bâtiments de carte
  de l'éditeur non migrés ; couloirs de portes 5 × 10 cases ; or proche à plus de 25° des
  axes ; camps neutres hors de l'axe (site strict) ; barils désormais refusés sous une
  pose.
- **Changements de ressenti et d'équilibrage signalés** : base plus compacte possible,
  donc plus de bâtiments dans la même enceinte ; 4 portes ouvertes au départ, à défendre
  ou fermer une à une : les ennemis ne franchissent pas une porte ouverte mais ont quatre
  cibles de plus ; le constructeur enchaîne sur 12 cases au lieu de 3 : un Villageois peut
  partir plus loin construire plutôt que récolter ; forêts et gisements un peu différents
  pour une même graine (couloirs, or proche, camps déplacés) ; Maisons et Auberge déplacées ;
  bosquet et pierre déplacés.
- **Filet de sécurité** : `tests/sim/placement-libre.mts`, `auto-construction.mts`,
  `camp-portes.mts`, `depart-camp.mts` (recalé) ; en jeu : `placement-jeu.cjs`,
  `mort-heros-jeu.cjs`, `depart-jeu.cjs`, `editeur-procedural.cjs` (recalés).
- **À ne pas faire** : ne pas valider une pose en disant seulement « ces cases sont libres » ;
  ne pas remplacer le pathfinding par une navigation continue ; ne pas lancer de test de
  connectivité globale à chaque mouvement de souris ; ne pas migrer la Palissade ; ne pas
  dupliquer largeur et profondeur hors de `BuildingDef` ; pas de logique Three.js en `sim/` ;
  ne pas écrire les portes dans une `MapDef` ; ne pas ajouter de bonus de construction.
- **Sources** : `core/orientedBox.ts`, `config/constants.ts`, `config/startingBase.ts`,
  `config/maps/proceduralSurvival.ts`, `data/buildings.ts`, `data/hero.ts`,
  `run/buildingPlacement.ts`, `run/runState.ts`, `sim/geometry.ts`, `sim/pathfinding.ts`,
  `sim/world.ts`, `sim/systems/movement.ts`, `sim/systems/hero.ts`, `sim/systems/workers.ts`,
  `sim/systems/buildingProduction.ts`, `render/heroDeathVfx.ts`, `editor/editorScene.ts`,
  `main.ts`, `CURRENT_STATE.md` §2, §6, §6 bis, §6 duodecies, `ARCHITECTURE.md` §13
  novodecies, `GAME_DESIGN.md` §7, §8, `EDITOR.md`, `KNOWN_ISSUES.md` KI-66, KI-73.

### G49 — Passe corrective du 2026-11-06 : aucune boucle de navigation

- **Statut** : Active (2026-11-06). Valeurs **PROVISOIRES**.
- **Décisions d'Antoine** (2026-11-06) : aucune unité ne reste indéfiniment dans une boucle ;
  point de travail mémorisé pour les chantiers, verrouillé pour l'ordre ; watchdog générique
  1,5 s / 0,2 case ; premier blocage : une récupération, second : ordre terminé
  `failed / unreachable` ; message unique pour un ordre manuel, rien pour un ordre automatique ;
  A* limité ; pas de faux positif pendant une action.
- **Choix de la passe** (à valider ou corriger) : fenêtre doublée au contact d'une autre unité
  (`STUCK_CROWD_FACTOR`) ; second critère : route qui ne raccourcit plus depuis 6 s, pour les
  hésitations de grande amplitude que le déplacement seul ne voit pas ; déplacement arrêté à moins
  d'une case du but : arrivé, sans message ; réparation traitée comme un chantier ; 1 recherche par
  unité toutes les 0,2 s, 6 par pas ; le déplacement manuel passe au watchdog (`no-progress` ne
  concerne plus que l'attaque).
- **Changements de ressenti signalés** : une unité dont la destination est impossible s'arrête
  aussitôt avec un message, au lieu de tenter ; une destination dans un bâtiment se termine
  3 s environ après l'avoir atteint (2 s avant), et affiche maintenant le message ; dans une foule très dense et immobile, un
  ordre peut s'abandonner après 6 s ; les vagues nombreuses répartissent leurs recherches sur quelques pas.
- **Filet de sécurité** : `tests/sim/navigation-boucle.mts`, `tests/game/navigation-jeu.cjs`.
- **À ne pas faire** : ne pas recalculer le point de travail à chaque pas ; ne pas relancer A* sans
  passer par `mayRepath` ; ne pas faire lancer de recherche au watchdog ; ne pas compter un ordre
  comme bloqué pendant une action au contact.
- **Sources** : `sim/workStand.ts`, `sim/pathfinding.ts`, `sim/orders.ts`, `sim/world.ts`,
  `sim/systems/movement.ts`, `sim/systems/hero.ts`, `config/constants.ts`, `main.ts`,
  `CURRENT_STATE.md` §6, `ARCHITECTURE.md` §13 vicies, `KNOWN_ISSUES.md` KI-66, KI-73.

### G50 — Passe du 2026-11-06 : noyau de départ, Maison +5, A Z E R, stands de récolte, fiche du Héros, tas / 2

- **Statut** : Active (2026-11-06). Valeurs **PROVISOIRES**.
- **Décisions d'Antoine** (2026-11-06) :
  - **Hôtel de ville** = nouveau bâtiment central préconstruit : cœur visuel, architecture prête
    pour plus tard, sans production, technologie, niveau, ressource passive ni nouveau menu ;
  - **Baliste déplacée** dans le noyau de bâtiments, condition de défaite inchangée
    provisoirement ; elle garde le dépôt universel, l'Hôtel de ville n'en est pas un ;
  - **Maison = +5 population**, coût inchangé (G45) ;
  - **producteurs : A Z E R** selon l'ordre réel des unités, même action que le bouton ;
    R : placement > producteur à 4 unités > caméra ;
  - **récolte multi-Villageois = stands réservés**, pas de compétition pour le même point, le
    watchdog ne sert pas de solution normale ;
  - **fiche contextuelle du Héros = portrait + nom**, le HUD RPG porte les statistiques ;
  - **tas de bois et de pierre procéduraux = quantité de spawns divisée par deux**.
- **Hôtel de ville de trois-quarts** (décision d'Antoine, 2026-11-06, capture fournie, **choix artistique, à
  ne pas ramener à 0°**), sans toucher au reste du camp : caméra de la Survie à 18°, bâtiment à 45° monde, soit
  27° de biais, porte du côté caméra. Une caméra orthographique voit la même face où qu'elle
  vise. Un carré tourné de 45° occupe un losange : collision et navigation le suivent, c'est voulu.
- **Décision provisoire confirmée par Antoine** : la Baliste reste l'unique bâtiment dont la destruction
  provoque la défaite. **Décision ouverte pour plus tard** : **Hôtel de ville ou Baliste comme bâtiment
  principal à défendre ?** **Tranché par Antoine le 2026-12-01** : l'Hôtel de ville (voir G85, « Baliste
  constructible »). L'Hôtel de ville n'a encore ni production, ni technologie, ni dépôt, ni fonction
  économique, ni capacité défensive.
- **Choix de la passe** (à valider ou corriger) :
  - noyau en tourniquet, voir `CURRENT_STATE.md` §6 duodecies : Baliste au nord-ouest, le côté qui
    change le moins les trajets vers le bosquet, la pierre et l'or ;
  - Hôtel de ville : 30 PV, vision 21, réparation 30 or, 20 bois, 20 pierre ;
  - une unité de la boucle de récolte traverse un Villageois ancré (KI-75) : un ancré bloquant
    provoquait 2 à 19 blocages en 60 s, car les chemins ne voient pas les corps ;
  - réservation à 6 cases de la source, travail à 0,2 case de son emplacement ;
  - un ordre automatique renonce tout de suite, sans attendre ;
  - raccourci conservé pour une unité pas encore débloquée (rang dans la liste complète) ;
  - tirages et cases de l'ancien budget conservés à la génération, pour que les gisements et
    les camps ne bougent pas : sans cela, 9 graines sur 12 déplaçaient un camp, et 4 l'or proche.
- **Changements d'équilibrage et de ressenti signalés** :
  - population : 2 / 15 au départ (2 / 9), chaque Maison vaut 2,5 fois plus pour le même coût ;
  - trajets au dépôt (cycle complet, un Villageois, graine 12345) : bois 23,8 → 22,8 s, pierre
    29,5 → 31,2 s, or 34,4 → 36,5 s ;
  - la Baliste décentrée de 6,4 cases, portée portée à 22,6 (voir G52) ; les vagues marchent vers elle, donc de biais ;
  - aire libre : 501 cases (526), répartie autour du noyau au lieu d'une cour centrale ;
  - 4 Villageois au plus sur un arbre, 8 sur un gisement : en bosquet serré, un arbre en a parfois
    moins (3 à 1) : le surplus se reporte aussitôt sur les arbres voisins (G52) ;
  - moins de bois et de pierre au sol : début de partie plus dépendant de la récolte ;
  - A et E ne zooment plus quand un producteur est sélectionné (la molette reste).
- **Corrections d'écarts signalés en G48** : rayon réservé **17** (12,5 restait écrit dans
  `CURRENT_STATE.md` et `EDITOR.md`) ; une vague repoussée ne donne plus d'or depuis G46
  (`GAME_DESIGN.md` §3, `CURRENT_STATE.md` §6 quinquies).
- **Filet de sécurité** : `tests/sim/farm-stands.mts`, `tests/sim/noyau-depart.mts`,
  `tests/game/noyau-jeu.cjs`.
- **À ne pas faire** : ne pas viser le même point pour deux unités ; ne pas relancer de recherche
  pendant l'attente d'un emplacement ; ne pas décaler le noyau d'une fraction de case ;
  ne pas écrire de règle de raccourci par bâtiment ; ne pas poser un dépôt ou une production sur
  l'Hôtel de ville sans nouvelle décision.
- **Sources** : `config/startingBase.ts`, `config/mapDef.ts`, `config/maps/proceduralSurvival.ts`,
  `data/buildings.ts`, `data/production.ts`, `data/hero.ts`, `data/vision.ts`, `sim/harvestStands.ts`,
  `sim/systems/movement.ts`, `sim/systems/hero.ts`, `sim/systems/workers.ts`, `sim/systems/cargo.ts`,
  `run/buildingRepair.ts`, `run/entityInfo.ts`, `ui/entityInfoPanel.ts`, `editor/editorState.ts`, `main.ts`,
  `CURRENT_STATE.md` §2, §6, §6 duodecies, `ARCHITECTURE.md` §13 unvicies, `KNOWN_ISSUES.md` KI-75, KI-76.

### G51 — Portes automatiques (2026-11-06)

- **Statut** : Active. Valeurs **PROVISOIRES**.
- **Décision d'Antoine** : un adversaire proche d'une porte alliée la ferme ; un allié qui
  approche d'une porte alliée fermée l'ouvre.
- **Choix de la passe** (à valider ou corriger) :
  - l'allié gagne si les deux conditions sont vraies : un hostile ne franchit jamais une porte,
    même ouverte, alors qu'un allié laissé dehors resterait coincé ;
  - 2,5 cases pour l'allié, 5 pour l'hostile ; un allié immobile ne retient pas la porte ;
  - sans personne, la porte reste comme elle est ; elle ne se rouvre pas au départ de l'ennemi ;
  - boutons Ouvrir / Fermer retirés depuis (G52).
- **Changement de ressenti signalé** : l'état ouvert ou fermé devient visuel pour le combat et les
  trajets. Les hostiles étaient déjà bloqués par une porte ouverte, et un allié n'est plus jamais
  bloqué par la sienne : **fermer une porte ne sert plus à garder ses unités à l'intérieur**.
- **À ne pas faire** : ne pas refaire dépendre les chemins de l'état ouvert ou fermé (une unité ne se
  dirigerait plus vers une porte fermée) ; ne pas remplacer `World.obstacles` à chaque ouverture.
- **Sources** : `sim/systems/doors.ts`, `sim/relations.ts`, `sim/world.ts`, `data/walls.ts`,
  `CURRENT_STATE.md` §6 octies.

### G52 — Finalisation avant commit (2026-11-06)

- **Statut** : Active. Valeurs **PROVISOIRES**.
- **Décisions d'Antoine** :
  - **Baliste** : portée 18 → 22,5, 23 au plus, la plus petite valeur suffisante. Retenu : **22,6** (ennemi
    contre le bout de palissade le plus lointain : 22,58 cases). Dégâts, cadence, acquisition, vision,
    améliorations et projectiles inchangés ;
  - **surplus manuel** : plus d'attente de 8 s, report immédiat sur une source proche du même type, jamais
    d'un type à l'autre ; rien : fin d'ordre, message unique, Garde, autonomie après 1 s ;
  - **caméra de Survie** : hauteur de vue ≈ 28 au lancement et au reset, pivot 18°, inclinaison et suivi conservés ;
  - **Hôtel de ville** : biais de ≈ 27°, **choix artistique** ;
  - **portes** : entièrement automatiques, boutons retirés, aucun verrou pour l'instant ;
  - **défaite** : la Baliste seule, la question de l'Hôtel de ville reste ouverte pour plus tard.
- **Choix de la passe** (à valider ou corriger) :
  - portée de report mesurée depuis la source visée par le joueur (8 cases), et limite à pied de 16 cases :
    à vol d'oiseau, un arbre derrière la palissade restait à portée et aurait fait sortir du camp ;
  - le Héros suit la même règle de report qu'un Villageois ;
  - Espace revient au cadrage complet, en gardant le suivi ; le clic sur le portrait recentre sans changer le zoom ;
  - `World.setDoorWanted` reste, pour les tests seulement.
- **À ne pas faire** : ne pas remettre d'attente sur une source pleine ; ne pas ramener l'Hôtel de ville
  face caméra ; ne pas réaligner sa collision sur la grille ; ne pas rajouter de bouton de porte sans
  vraie décision de verrouillage.
- **Sources** : `config/constants.ts`, `sim/harvestStands.ts`, `sim/systems/movement.ts`, `sim/orders.ts`, `data/hero.ts`,
  `render/renderer.ts`, `main.ts`, `CURRENT_STATE.md` §5, §6, §6 duodecies.

### G53 — Passe gameplay du 2026-11-08 : Hôtel de ville, réparation, pulse, défense locale, portes manuelles

- **Statut** : Active. Valeurs **PROVISOIRES**.
- **Décisions d'Antoine** :
  - **dépôt** : la Baliste n'est plus un point de collecte ; l'**Hôtel de ville** reçoit bois,
    pierre et or extrait (Villageois, Héros, tout futur porteur) ; la Baliste n'est jamais un
    repli ; sans dépôt valide, le porteur garde son cargo et s'arrête proprement ;
  - **Villageois** produit à l'Hôtel de ville par la file standard (coût, durée, population,
    ralliement inchangés) ; l'entrée de l'Auberge est retirée ;
  - **réparation manuelle** : clic droit d'un Héros ou d'un constructeur sur un bâtiment allié
    endommagé ; jamais déclenchée par la proximité ; capacité générique plutôt qu'un test de type ;
  - **pulse jaune** de l'anneau de la cible pour tout ordre manuel accepté (ressource, tas,
    dépôt, réparation), jamais pour une décision automatique, jamais pour un ordre refusé ;
  - **défense locale** : un bâtiment allié qui encaisse des dégâts appelle les unités militaires
    proches (`LOCAL_DEFENSE_RADIUS = 22`, unités de simulation, jamais la caméra) ; Villageois
    exclus ; un ordre manuel n'est jamais écrasé ; réaction minimale (rejoindre le bâtiment), pas de
    révélation du brouillard ; défense bornée (ennemi éliminé, plus de menace, temps mort,
    sortie de zone) ;
  - **portes** : toutes posées **fermées**, mode **AUTO** ; le joueur peut **verrouiller fermée**
    une porte (alliés bloqués, collision et trajets la traitent comme fermée) ou la remettre en
    AUTO ; pas de mode « forcée ouverte » ; une porte à la fois ;
  - la Baliste reste la condition de défaite.
- **Choix de la passe** (à valider ou corriger) :
  - `canRepair(e)` = Héros ou Villageois (`sim/orders.ts`), source unique pour la simulation et
    `main.ts` ; la réparation garde la règle économique existante (50 % du prix pour 100 % des PV,
    payé d'avance, remboursement du reste) ; un seul réparateur et un seul paiement par bâtiment à la
    fois : au clic droit, le réparateur sélectionné le plus proche prend l'ordre, les autres unités
    se déplacent vers le point ; un bâtiment endommagé visé par un réparateur l'emporte sur le dépôt
    (un porteur avec du cargo répare d'abord) ;
  - la fiche garde le bouton « Réparer » (Héros) ;
  - l'**Auberge** reste au menu Construire sans aucune fonction (rôle à décider, `ROADMAP.md`) ;
  - **défense locale** : événement réel = `Entity.damageTaken` cumulé par `applyDamageToEntity`
    (toutes sources), consommé chaque pas, au lieu d'un balayage bâtiments × ennemis ; éligibles =
    unités non bâtiments avec `damage > 0`, sans `worker`, hors gardes de camp, en `guard` ou
    `assault`, sans cible verrouillée ni Provocation ; le Héros compte s'il est libre ; une unité en
    `defend` garde sa première intervention ; temps mort d'alerte 1 s par bâtiment ; ordre `defend`
    distinct (aucun `OrderEndEvent`, donc aucun message), suivi comme un déplacement tant qu'aucune
    cible n'est verrouillée, ciblage normal en chemin ; fin : arrivée, bâtiment perdu, 20 s, plus de
    30 cases du point, ou watchdog de navigation ; destination = bord de l'emprise du côté de
    l'unité ;
  - une porte verrouillée redevient un obstacle pour ses alliés : un allié dans l'ouverture est
    repoussé par la collision (comme tout obstacle) puis la porte se ferme ; elle ne se ferme jamais
    sur un corps ; `World.setDoorLocked` renouvelle `World.obstacles` (les trajets dépendent donc du
    verrou, pas de l'état ouvert / fermé, G51) ;
  - l'état initial fermé vaut pour tout preset de camp (`config/startingBase.ts` sans `openGates`) ;
    `MapDef.walls[].openGates` reste pris en charge pour les cartes.
- **Changements de ressenti signalés** : le Villageois qui revient de récolte marche jusqu'à
  l'Hôtel de ville (4 × 4, centre du camp) et plus jusqu'à la Baliste ; les portes fermées au
  départ s'ouvrent au premier passage d'un allié ; des unités en Garde près d'un bâtiment attaqué
  bougent désormais d'elles-mêmes (puis chassent dans leur aggro comme toute Garde) ; un allié
  sorti pendant qu'une porte est verrouillée ne rentre plus par elle.
- **À ne pas faire** : ne pas rendre à la Baliste un `dropOff` « de secours » ; ne pas tester les
  types d'unités pour la réparation (étendre `canRepair`) ; ne pas lire la caméra dans la
  simulation ; ne pas faire écraser un ordre manuel par une alerte ; ne pas ajouter de mode
  « forcée ouverte » ; ne pas pulser l'anneau pour une décision automatique.
- **Sources** : `data/buildings.ts`, `config/startingBase.ts`, `config/constants.ts`, `sim/entity.ts`,
  `sim/orders.ts`, `sim/damage.ts`, `sim/relations.ts`, `sim/systems/doors.ts`,
  `sim/systems/localDefense.ts`, `sim/systems/hero.ts`, `sim/systems/workers.ts`,
  `sim/systems/movement.ts`, `sim/world.ts`, `run/entityInfo.ts`, `main.ts`,
  `tests/sim/{hotel-de-ville,reparation,defense-locale,porte-verrou}.mts`,
  `CURRENT_STATE.md` §6 sexies, §6 octies, §6 undecies, §6 duodecies ; `ARCHITECTURE.md` §13 sexies.

### G54 — Version fenêtre Windows (Tauri 2) et confinement du curseur

- **Statut** : Active (2026-11-14) ; **version Windows reportée** le même
  jour (voir « Report » et « Note de reprise ») ; choix de la passe à
  valider à la reprise.
- **Contexte** : dans le navigateur, en fenêtre non maximisée, la souris
  sortait facilement de la zone de jeu pendant le défilement par les bords.
  Antoine veut développer et essayer le jeu dans sa propre fenêtre Windows,
  puis lancer une version de test par double-clic sur un `.exe`.
- **Décision d'Antoine** :
  - Tauri 2 intégré au projet Vite existant ; même code et mêmes assets que
    la version navigateur, qui reste `npm run dev` ;
    `npm run desktop:dev` et `npm run desktop:build` (exécutable de test
    local, sans installateur pour cette première passe) ;
  - pendant une partie active, le curseur reste visible et ne sort pas de
    la fenêtre : défilement contre chacun des quatre bords, sélection,
    rectangle, clics dans le HUD ;
  - Échap ouvre le menu et libère la souris ; dans la fenêtre Windows, **un
    seul appui** suffit, même avec le Paladin sélectionné (précision
    d'Antoine, même jour) ; Alt+Tab libère aussi la souris et arrête le
    défilement ; la capture reprend quand Antoine revient volontairement au
    jeu ;
  - sensibilité de défilement inchangée, pour juger le confinement seul ;
  - le **Contrôle intelligent des applications reste activé** sur le PC
    d'Antoine (2026-11-14) : la compilation passe par un environnement
    séparé, et l'essai de l'exécutable sur son matériel par une signature
    reconnue par Windows ; la désactivation n'est pas une étape du projet.
- **Report (décision d'Antoine, 2026-11-14)** : la version Windows est
  reportée. Les passes suivantes se développent et s'essaient dans le
  navigateur avec `npm run dev`. Le prototype Tauri reste en l'état.
- **Note de reprise** (état au 2026-11-14) :
  - **prototype** : `src-tauri/` (Tauri 2, fenêtre 1600 × 900, permission
    `setCursorGrab`), `ui/desktopWindow.ts` (confinement), branchements
    dans `main.ts` et `vite.config.ts` (port 1420 en mode `desktop`),
    scripts `desktop:dev` et `desktop:build`. Vérifié dans le navigateur
    seulement : le prototype n'y fait rien, sauf la garde du focus sur le
    défilement par les bords, commune aux deux versions ;
  - **blocage** : Rust, Visual Studio C++ et le SDK Windows sont installés
    et l'édition de liens fonctionne. Le Contrôle intelligent des
    applications refuse `build_script_build.exe`, le petit programme que
    Cargo compile puis lance pour préparer une bibliothèque (`proc-macro2`,
    `serde_core`, `thiserror`, `icu_properties_data`). Il refuserait aussi
    `arrow-tactics.exe`, non signé. Aucun exécutable n'a été produit ;
    `src-tauri/target/` ne contient qu'une compilation partielle (ignorée
    par Git) ;
  - **pour reprendre** : un environnement séparé pour compiler (sur ce PC,
    une machine virtuelle Hyper-V, possible après activation de la
    virtualisation Intel VMX dans le micrologiciel, désactivée au
    2026-11-14), puis une signature d'une autorité reconnue par Microsoft
    pour lancer l'exécutable sur le PC d'Antoine ;
  - **essais restant à faire sous Windows** : Mode survie → Paladin → camp
    jouable dans l'exécutable ; souris confinée contre les quatre bords, y
    compris du côté du second écran ; sélection et rectangle ; Échap en un
    seul appui avec le Paladin sélectionné ; Alt+Tab (souris libérée,
    défilement arrêté) puis reprise au premier clic ; saccades sur le même
    parcours que la mesure du build navigateur (médiane 8,3 ms, maximum
    25 à 29 ms, aucune image au-delà de 34 ms) ; enfin, validation des
    « Choix de la passe » ci-dessous.
- **Choix de la passe (à valider)** :
  - retour volontaire = **premier clic** dans la fenêtre, jamais le simple
    retour du focus (le curseur peut alors être sur la barre des tâches) ;
  - dans la fenêtre Windows, Échap ne vide plus la sélection : il ouvre
    directement la pause et la sélection est conservée ; une annulation en
    cours (sort, ralliement, inventaire, menu Construire, pose) passe
    toujours avant le menu, mais libère déjà la souris ; dans le navigateur,
    la chaîne d'Échap (annuler, vider la sélection, puis pause) est
    inchangée ;
  - partie active = temps de jeu en marche (`isBattleTimeRunning`), hors
    éditeur et hors écran plein ; l'inventaire et le panneau de récompense
    ne libèrent pas la souris ;
  - le défilement par les bords exige aussi le focus de la fenêtre, dans
    les deux versions ;
  - exécutable sans installateur (`tauri build --no-bundle`), fenêtre
    1600 × 900 redimensionnable (minimum 1024 × 640).
- **Effets à surveiller** : curseur confiné, la barre de titre est hors
  d'atteinte : Échap avant de déplacer ou redimensionner la fenêtre. L'
  exécutable embarque tout `dist/` (environ 367 Mo, dont des assets
  inutilisés, KI-16).
- **À ne pas faire** : pas de verrouillage du pointeur (curseur caché) ;
  pas de reprise automatique de la capture au retour du focus ; pas de
  logique Tauri hors de `ui/desktopWindow.ts` et `src-tauri/`.
- **Sources** : `arrow-tactics/src-tauri/`, `src/ui/desktopWindow.ts`,
  `src/main.ts` (`desktopCursor`, `updateEdgeScroll`), `vite.config.ts`,
  `arrow-tactics/README.md` ; `CURRENT_STATE.md` §6 quinquies ;
  `ARCHITECTURE.md` §1, §12 ; `ROADMAP.md` §7.

### G55 — Grand monde (essai) : ~20 fois la surface, densités de la référence

- **Statut** : Active (2026-11-18), **partiellement validée**.
  - **Validé par Antoine** (2026-11-18, après ses essais) :
    - **taille du monde ×20** (`?worldArea=20`), devenue le **format standard** le 2026-11-19
      (ci-dessous) ;
    - **ressenti des déplacements** sur cette grande carte ;
    - **aperçu de survie dans l'éditeur** ;
    - **richesse en bois, pierre et or** : curseurs et coefficients validés dans **G56**, qui
      remplacent les densités de ressources de cette fiche.
  - **Couloirs** : retour favorable d'Antoine sur leur amélioration, le travail continue dans cette
    direction ; leurs valeurs restent PROVISOIRES.
  - **Restent PROVISOIRES, à affiner** :
    - paramètres détaillés du **relief** (massifs, versants, accès des plateaux) ;
    - **passages** : couloirs (grille, largeurs, traversées des bois, liens des camps) et goulets
      des forêts ;
    - **camps lointains** : nombre, répartition, niveau ; leur équilibrage (difficulté par distance,
      `ROADMAP.md` §6 octies) reste à examiner ;
    - **sans retour spécifique** : formes des régions boisées (classes, lisières, clairières ; leur
      abondance suit le curseur de bois de G56), mares, tas lointains.
- **Contexte** : Antoine veut préparer un monde beaucoup plus vaste à découvrir, parcourable avec le
  Paladin dans le navigateur. Les nouveaux modèles d'Orcs et de Squelettes viendront dans une passe
  ultérieure.
- **Décision d'Antoine** :
  - cible d'essai : environ **20 fois la surface jouable** actuelle, à taille de case identique
    (environ 4,5 fois les dimensions) ; taille ×20 validée par Antoine (2026-11-18) ;
  - taille accessible par un paramètre d'URL ; la taille actuelle reste la référence (sans
    paramètre) ; même graine et mêmes paramètres = même monde ;
  - terrain, relief et assets existants ; règles de survie actuelles ; brouillard validé
    (0,5 s / 2 s / 1,5 s) sur toute la carte ; visibilité logique inchangée (affichage, sélection
    et ciblage des ennemis).
- **Choix de la passe** (taille ×20 validée ; le reste selon le statut ci-dessus) :
  - paramètre explicite `?worldArea=N`, **multiplicateur de surface** (borné à [1 ; 32]) ;
    `?worldArea=20` : disque de rayon **208** dans **420 × 420**, **135 877 cases** (×20,03 ;
    référence : rayon 46,5, 96 × 96, 6 785 cases) ;
  - **camp de départ et abords inchangés** : plaine de 11 cases, territoire, anneau des vagues à 22,
    couloirs des portes, or proche, tas proches, deux camps de référence à 31–38 cases, zone
    explorée au départ ; la carte de référence restait identique à celle d'avant pour toute graine
    jusqu'à la passe « monde naturel » (ci-dessous), qui change la géographie de toutes les
    graines, à toutes les tailles ;
  - **même densité que la référence** pour le reste (extrapolation ; PROVISOIRE pour les mares,
    les tas lointains et les petits décors ; arbres et gisements : remplacés par les règles « monde
    naturel » ci-dessous, puis réglés par les curseurs validés de G56) : arbres, petits
    décors et plaques de terre case par case (le monde lointain prend donc la densité du bord de la
    référence, ~0,26 arbre par case contre 0,11–0,14 en moyenne sur la carte de référence) ;
    collines, mares, gisements de pierre et d'or, tas lointains : nombres multipliés par le rapport
    des surfaces de leur anneau de tirage (pierre ×25,5, or ×35 : l'anneau de l'or commence à
    25 cases) ;
  - **camps neutres** : en plus des deux camps de référence, des deux types existants en
    alternance, au **niveau 1**, pour une densité de 2 camps par disque de référence (40 visés,
    32 à 34 posés : un point sans clairière à 9 cases est abandonné), au-delà du rayon de
    référence, répartis en spirale à angle d'or ; aucune difficulté par distance (parking,
    `ROADMAP.md` §6 octies) ; paramètres des camps lointains PROVISOIRES, à affiner ;
  - **régions** : au-delà du rayon de référence, le seuil des forêts variait lentement (bruit de
    60 cases, ±0,15, fondu sur 30 cases) ; remplacé par le champ boisé des règles « monde
    naturel » ;
  - corrections ciblées de performance, sans changement de règle (même résultat, mesuré ou
    vérifié en test) : index spatial des obstacles en simulation, brouillard par tuiles, matrices
    du plateau figées, unités masquées non animées, memo du sol limité, génération accélérée ;
    ombres portées qui suivent la vue (KI-43, rendu seul).
- **Format standard** (2026-11-19, décision d'Antoine) : **×20 est le format standard des nouveaux
  mondes de Survie**. Depuis l'adresse normale du jeu, sans paramètre, Mode survie → Paladin →
  Lancer la partie joue un monde ×20 ; l'aperçu de survie de l'éditeur propose **Surface × 20** par
  défaut. Valeur unique : `SURVIVAL_STANDARD_AREA` (`config/maps/proceduralSurvival.ts`), lue par
  `main.ts` (`?worldArea` absent) et par le champ de l'éditeur. Un paramètre explicite reste
  prioritaire (`?worldArea=1` : carte de référence 96 × 96, pour les comparaisons et les tests).
  Paliers de richesse : ceux de G56, **Moyenne** par défaut. Le générateur garde 1 quand `area` est
  absent : une carte enregistrée sans `generator.area` reste décrite comme carte de référence, et
  toute carte enregistrée garde ses dimensions et son contenu. Le lien de partie écrit désormais
  toujours la surface (`&worldArea=N`, aussi à ×1). Chargement visible (même jour) : écran de
  chargement à l'ouverture du jeu, au lancement d'une partie et dans l'aperçu (`CURRENT_STATE.md`,
  KI-78). **Préparation à la demande** (même jour, demande d'Antoine) : l'ouverture ne prépare aucun
  monde, même avec des paramètres d'URL ; le monde ×20 est généré au clic sur « Lancer la partie »
  (ou sur « Aperçu survie » dans l'éditeur) ; menu sur fond opaque tant qu'aucune partie n'a été
  lancée. Le temps de préparation est déplacé vers le lancement, pas réduit (`CURRENT_STATE.md`).
- **Aperçu dans l'éditeur** (2026-11-18, demande d'Antoine pour examiner la géographie,
  `EDITOR.md` §1 ter) : graine et multiplicateur de surface, génération sur action explicite,
  monde exact de la partie (même carte, même plateau), entièrement révélé, lecture seule,
  simulation suspendue ; vue entière et centrage sur le camp. **Validé par Antoine** (2026-11-18).
  Choix de la passe : lecture seule (l'éditeur ordinaire dessine un maillage par décor, inutilisable à ~38 000 décors) ;
  petits tas en disques ; vue entière à 70° ; inclinaison qui suit le zoom ; disques des camps en
  vue haute.
- **Règles de génération « monde naturel »** (2026-11-18, demande d'Antoine : monde plus naturel et
  agréable à parcourir avec de nombreuses unités ; même générateur pour la partie et l'aperçu ; une
  graine change de géographie, à toutes les tailles). Statut par règle :
  - **relief** (`config/maps/proceduralRelief.ts` ; paramètres PROVISOIRES, à affiner) : massifs
    d'un bruit à grande échelle (longueur d'onde 36 cases, domaine déformé de ±14 cases, variation régionale de 110 cases), **14 à 24 %**
    des cases en relief selon la graine (hors fondu), dont **30 %** au niveau 2 ; rien à moins de
    **27 cases** du camp (fondu sur 14 cases) ni à moins de **6 cases** du bord ; ouverture
    morphologique (disque de rayon 2) des hauteurs puis des basses terres : ni lanière, ni
    prolongement, ni vallée de moins de **5 cases** ; plateaux de moins de **70 cases**, sommets de
    niveau 2 de moins de **40**, cuvettes de moins de **70** et creux de niveau 1 de moins de **150**
    supprimés ; niveau 2 au moins **3 cases** à l'intérieur du niveau 1 ;
  - **versants** (paramètres du relief et accès des plateaux, PROVISOIRES, à affiner) : chaque
    sommet de grille est doux ou falaise selon un bruit de **22 cases** (~**55 %** doux) : une case basse dont un sommet doux touche une case plus haute devient une
    pente (cardinale, de coin, de coin intérieure), sinon falaise ; une selle devient falaise d'un
    côté. Chaque plateau a au moins **un accès large d'au moins 4 cases** (chaîne d'arêtes
    praticables mesurée d'un bout à l'autre), **un de plus par 110 arêtes** de pourtour ; à défaut,
    sommets forcés doux sur ~6 cases du côté du camp (puis loin des accès existants) ; toute région
    isolée par des falaises reçoit un accès ; dernier recours : massif aplani (jamais atteint sur
    les graines mesurées) ;
  - **forêts** (formes PROVISOIRES, sans retour spécifique ; goulets : passages à affiner ;
    abondance : curseur de bois de G56, validé) : part boisée par graine dans **[15 % ; 75 %]** de la surface hors camp (arbres
    espacés à forêt dense), dont **64 %** au moins en bois moyen et **34 %** en forêt dense ; champ
    boisé = bois locaux (**30 cases**) + régions (**80 cases**) + lisières (**6 cases**) ;
    probabilité d'arbre par classe : prairie **0,006**, arbres espacés **0,08**, bois moyen
    **0,26**, forêt dense **0,48**, cœur **0,62**, interpolée entre les classes (lisières en
    dégradé, sur **0,04** de champ côté prairie) ; clairières (bruit de 9 cases, seuil 0,75,
    ×0,08) ; abords du camp ×0,3 à 1 sur 22 cases, anneau des vagues ×0,35, versants ×0,5 ; goulet
    d'une case comblé seulement au **cœur** de la forêt dense (**75 %** de la classe), élargi
    ailleurs ;
  - **couloirs** (`config/maps/proceduralPaths.ts` ; retour favorable d'Antoine sur leur
    amélioration, travail à poursuivre ; valeurs PROVISOIRES) : sorties des 4 portes, points de région
    (grille de **44 cases** décalée par la graine, entre 36 cases et le bord moins 8), graphe de
    Gabriel jusqu'à **72 cases** plus arbre couvrant ; du haut de l'accès de chaque plateau au
    réseau ; une traversée de chaque bois d'au moins **160 cases** selon son grand axe (deux
    au-delà de **900**) ; chaque camp neutre relié au réseau (demi-largeur **1,6**) ; demi-largeur
    variable **1,4 à 2,6** (couloirs de 3 à 5 cases) ; coût : bois, versants, abords de falaise,
    d'eau et du bord, bruit de 16 cases ;
  - **gisements** : tirés uniformément sur la **surface** de leur anneau (avant : uniformément en
    distance, plus serrés près du camp) ; plaines, clairières, bois (arbres retirés) et plateaux
    accessibles ; emprise et anneau d'une case plats au même niveau, deux cases autour sans eau,
    gisement ni falaise ; nombres inchangés à cette passe (26 pierre et 6 or par disque de
    référence), **réglés depuis par les curseurs de G56** (validés : 10 pierre et 6 or au palier
    moyen) ;
  - **mares** (PROVISOIRE, sans retour spécifique) : uniformément sur la surface, en basses terres
    plates ; **camps neutres** (PROVISOIRE ; camps lointains à affiner) :
    clairière plate au même niveau, plaine ou plateau ; abords (2,5 cases) sans eau, vide ni
    falaise, une pente praticable admise (règle de KI-65 étendue au relief) ; repli intermédiaire
    avant le repli libre : au moins ni eau, ni vide, ni falaise (graine 2024 ×1 : barils d'un camp
    de repli contre une mare, passage d'une case où le Héros restait coincé, trouvé par
    `tests/sim/depart-camp.mts`) ;
  - mesuré à ×20 (graines 12345 / 1 / 42 / 117) : plateaux 48 / 26 / 34 / 38, taille médiane
    273 à 406 cases (avant : 273 collines de 21 à 25 cases) ; arbres sur 8,9 à 13 % des terres
    (graine 26 : 2,5 % ; avant : 26 à 29 %) ; un groupe de 3 × 3 cases atteint 54 à 62 % du monde
    relié (avant : 2,6 à 2,8 %) ; 110 à 160 gisements sur un plateau (avant : aucun) ; 37 à 38
    camps (avant : 32 à 34) ; 20 unités font 5 trajets longs par graine sans blocage (avant :
    deux trajets sur 15 en échec, KI-81).
- **Effets à surveiller** : chargement long (KI-78) ; abondance d'or loin du camp (209 gisements),
  gisements désormais aussi denses au loin qu'au près ; camps nombreux au même niveau ; marche
  longue (environ 33 s pour 180 cases à vol d'oiseau) ; à ×1, le relief se réduit à 1 ou 2
  plateaux (anneau étroit entre la plaine du camp et la marge du bord ; avant : 10 petites
  collines) ; relief peu lisible en vue haute (niveaux de 0,5 case, observé sur captures) ;
  attente aux portes du camp pour un grand groupe (KI-81).
- **À ne pas faire** : ne pas revenir à la carte de référence par défaut sans décision d'Antoine ; ne
  pas faire dépendre le sens d'une carte enregistrée ou d'un lien du format standard du moment
  (`generator.area` absent = 1, lien avec `worldArea` explicite) ; ne pas changer le camp de départ ;
  ne pas lire le brouillard dans la simulation.
- **Sources** : `config/maps/proceduralSurvival.ts` (`survivalWorldDims`, `ringScale`,
  `outerCampCount`, forêts, couloirs, gisements), `config/maps/proceduralRelief.ts`,
  `config/maps/proceduralPaths.ts`, `config/maps/proceduralNoise.ts`, `main.ts` (`survivalWorldArea`),
  `sim/geometry.ts` (`boundsInBox`), `render/fogOfWar.ts`, `render/meshHelpers.ts`,
  `render/renderer.ts` (`followShadow`), `render/terrainChunks.ts`,
  `tests/sim/grande-carte.mts`, `tests/sim/brouillard-tuiles.mts`, `tests/sim/monde-naturel.mts` ;
  `CURRENT_STATE.md` (Carte procédurale, Brouillard de guerre) ; `KNOWN_ISSUES.md` KI-34, KI-39,
  KI-43, KI-76, KI-78, KI-79, KI-81.

### G56 — Richesse du monde : bois, pierre et or réglables séparément

- **Statut** : Active (2026-11-18). **Validée par Antoine après essai dans l'aperçu** (2026-11-18) :
  les trois curseurs et les cinq paliers sont bien ajustés, notamment la nouvelle densité moyenne de
  pierre. Les coefficients ci-dessous sont les **valeurs de référence**. La validation porte sur les
  réglages de génération et leur ressenti visuel ; l'**équilibrage économique d'une partie
  complète reste à évaluer**.
- **Contexte** : après la passe « monde naturel » (G55), Antoine juge les couloirs et la génération
  en bonne voie, mais trouve qu'il y a **beaucoup trop de pierre**. Il veut régler séparément la
  richesse du monde en bois, pierre et or, et comparer les réglages sans que tout le monde change.
- **Décision d'Antoine** :
  - **trois réglages indépendants**, à **cinq paliers** : Très faible, Faible, Moyenne, Forte, Très
    forte ; plus le palier monte, plus le monde contient de cette ressource ;
  - bois = population d'**arbres récoltables** ; pierre et or = **gisements** ; la quantité par
    source et la vitesse de récolte ne changent pas (`data/resources.ts` : arbre 75 bois, gisement
    250 pierre ou 250 or) ;
  - densité **moyenne de pierre nettement sous l'abondance d'avant** ;
  - pierre et or dans toutes les régions (plaines, bois, plateaux accessibles) ;
  - à graine et surface identiques, un réglage **ne déplace pas** le relief, l'eau, les grandes
    régions boisées, le village ni les principaux passages ;
  - les **ressources garanties du départ** et l'**espace constructible du village** sont le
    **minimum jouable**, y compris aux paliers faibles ;
  - mêmes réglages dans l'aperçu et dans la partie ; lien de partie reproductible ; réglages gardés
    dans les métadonnées de génération.
- **Paliers et coefficients (valeurs de référence, validées le 2026-11-18)**,
  `config/maps/proceduralSurvival.ts` :

  | Palier | Valeur | Bois (× probabilité d'arbre) | Pierre (× 10 gisements de référence) | Or (× 6 gisements de référence) |
  |---|---|---|---|---|
  | Très faible | 1 | 0,35 | 0,4 (4) | 0,35 (2) |
  | Faible | 2 | 0,65 | 0,7 (7) | 0,65 (4) |
  | Moyenne (défaut) | 3 | 1 | 1 (10) | 1 (6) |
  | Forte | 4 | 1,5 | 1,6 (16) | 1,5 (9) |
  | Très forte | 5 | 2,2 | 2,6 (26) | 2,2 (13) |

  - entre parenthèses : gisements tirés pour la carte de référence (×1) ; un grand monde garde la
    même densité (`ringScale`). La **pierre « Très forte » est l'abondance d'avant** (26) ; la
    pierre « Moyenne » en est à **38 %** ; l'**or « Moyenne » est inchangé** (6) ;
  - bois : la probabilité d'arbre de chaque case est multipliée (plafond 0,9). Les classes de forêt,
    les lisières et les clairières restent les mêmes, plus ou moins fournies.
- **Valeurs absentes** : un palier absent, non entier ou hors de 1–5 vaut **3 (Moyenne)**. Les
  paliers moyens ne sont pas écrits (lien de partie, métadonnées).
- **Hors réglage (minimum jouable)** : sources de l'enceinte du camp de départ (pierre, or,
  bosquet), **or proche** garanti, **petits tas** (dont les tas proches du camp), zone du camp,
  couloirs des portes, plaine du village. Mesuré aux paliers extrêmes (graines 12345, 42, 117, 26) :
  tas proches inchangés, 89 à 98 % de l'anneau 18–30 cases en plaine dégagée et reliée
  (82 % au plus bas pour la graine 117, « Très forte » partout).
- **Comparer sans déplacer le monde** (réorganisation du générateur) :
  - **camps neutres**, **or proche** et **rotation du camp de départ** sont décidés **avant** les
    arbres et les gisements, sur la densité de forêt de référence (palier moyen), sans lire les
    arbres tirés ; les camps reçoivent leur lien au réseau de couloirs à ce moment ;
  - **gisements avant les arbres** : or, puis pierre ; ils ne lisent plus les arbres ;
  - **une suite aléatoire par usage** (or, pierre, remplacements, chaque tas) : un palier ne décale
    aucun autre tirage ; les mares gardent la suite principale ;
  - arbres : tirage par case sur un hachage fixe ; un palier plus haut garde les arbres du palier
    plus bas ;
  - conséquence : la géographie des ressources de **toutes les graines a changé une fois** (camps,
    gisements, tas), à toutes les tailles.
- **Ajustements locaux qui restent** (mesurés, graine 12345 ×20, un curseur à la fois) :
  - relief, eau, sol, camps neutres, camp de départ et or proche : **identiques** aux cinq paliers ;
  - gisements de la ressource réglée : **emboîtés** (100 % des gisements d'un palier présents au
    palier suivant) ;
  - arbres : 90 à 93 % des arbres d'un palier restent au palier suivant (mise en forme des forêts :
    goulets élargis ou comblés, poches reliées) ;
  - pierre selon l'or : 87 % des gisements de pierre gardent leur place (un gisement de pierre qui
    tombe sur un nouvel or est décalé de 4 cases au plus, ou abandonné) ; l'or ne lit pas la pierre ;
  - arbres selon la pierre ou l'or : 85 à 91 % (aucun arbre sur l'emprise ni l'anneau d'un gisement) ;
  - petits tas : 91 à 98 % gardent leur place ; un tas dont la case est prise est retiré ailleurs
    (lui seul).
- **Quantités mesurées** (graine 12345, ×20) :

  | Palier | Arbres (bois récoltable) | Gisements de pierre (pierre) | Gisements d'or (or) |
  |---|---|---|---|
  | Très faible | 8 988 (674 100) | 102 (25 500) | 74 (18 500) |
  | Faible | 13 263 (994 725) | 179 (44 750) | 136 (34 000) |
  | Moyenne | 15 965 (1 197 375) | 255 (63 750) | 209 (52 250) |
  | Forte | 20 516 (1 538 700) | 408 (102 000) | 313 (78 250) |
  | Très forte | 27 408 (2 055 600) | 664 (166 000) | 459 (114 750) |

  - avant cette passe : 13 860 arbres, **664** gisements de pierre, 209 d'or ; pierre « Moyenne » :
    **255, soit −62 %** ;
  - l'or compte le gisement proche garanti ;
  - les arbres « Moyenne » passent de 13 860 à 15 965 : moins de gisements de pierre, donc moins
    d'arbres retirés autour d'eux ;
  - aucun palier n'est limité par le placement : chaque nombre visé est atteint.
- **Autres graines et taille de référence** (tout à Très faible / Moyenne / Très forte) :
  - 117 ×20 (boisée) : 12 440 / 19 825 / 26 946 arbres ; 26 ×20 (ouverte) : 2 454 / 4 050 / 5 818 ;
    pierre 102 / 255 / 664 et or 74 / 209 / 459 pour les deux ;
  - 12345 ×1 : 326 / 551 / 768 arbres, pierre 4 / 10 / 26, or 3 / 7 / 14 ; 42 ×1 : 367 / 712 / 921.
- **Passages** : les couloirs, les abords des accès de plateau, les sorties du camp et les clairières
  des camps restent sans arbre ni gisement à tous les paliers. Un groupe de 3 × 3 cases atteint
  69 / 60 / 54 % du monde relié (bois Très faible / Moyenne / Très forte, 12345 ×20) et 45 % au
  plus bas mesuré (117 ×20, tout à Très forte). Les 8 postes de récolte de chaque gisement restent
  joignables à tous les paliers mesurés. Groupe de 20 unités sur le monde le plus riche (12345 ×20,
  tout à Très forte) : village → bois → plateau → village, tous arrivés, aucune unité immobile.
- **Interface** : bouton **« Richesse B3 P3 O3 »** de la barre de l'éditeur ; il ouvre un panneau
  compact à trois curseurs à crans avec leur valeur. Rien ne se génère au déplacement d'un
  curseur : « Aperçu survie » (ou « Générer ») reste l'action explicite. Pendant l'aperçu, le
  panneau dit si le monde affiché correspond aux curseurs. Le bandeau de l'aperçu affiche les
  paliers du monde présenté et le **lien de partie**.
- **Lien de partie** : `?seed=N&worldArea=N&wood=N&stone=N&gold=N` (paliers 1 à 5, moyens omis).
- **Métadonnées** : `MapDef.generator` garde `wood`, `stone`, `gold` (absents au palier moyen) ;
  une carte d'avant se lit sans eux, donc « Moyenne » partout. Ces métadonnées décrivent l'origine :
  une carte enregistrée contient son état concret, elle n'est jamais régénérée. Une ancienne carte
  enregistrée garde donc ses gisements d'origine, même si son étiquette implicite est « Moyenne ».
- **Effets sur l'économie (à surveiller ; équilibrage d'une partie complète non évalué, hors de la
  validation du 2026-11-18)** :
  - pierre « Moyenne » : 2,6 fois moins de pierre en gisements qu'avant dans le monde ; le camp de
    départ garde son gisement d'enceinte et ses tas ; premier gisement de pierre hors enceinte à
    26 cases sur la graine 12345 (27,5 au palier Très faible) ;
  - aux paliers faibles, pierre et or deviennent des raisons d'explorer ; aux paliers forts, le
    monde est plus encombré de rochers et la récolte moins contrainte ;
  - le bois reste très abondant à tous les paliers (674 000 bois au plus bas à ×20).
- **Performance** : génération seule 1,8 à 2,3 s à ×20 quel que soit le palier (Node). Le coût de
  rendu suit le nombre d'arbres : « Très forte » (27 400 arbres) reste sous les 34 000 à 38 000
  arbres d'avant G55, déjà mesurés (KI-78).
- **À ne pas faire** : ne pas brancher ces paliers sur la capacité ou la vitesse de récolte ; ne pas
  lire les arbres tirés pour choisir un camp, l'or proche ou la rotation du camp (un palier les
  déplacerait) ; ne pas tirer deux ressources sur la même suite aléatoire.
- **Sources** : `config/maps/proceduralSurvival.ts` (`RICHNESS_LABELS`, `WOOD_FACTORS`,
  `STONE_FACTORS`, `GOLD_FACTORS`, `STONE_DEPOSITS_REF`, `GOLD_DEPOSITS_REF`, `survivalRichness`,
  `richnessQuery`, `placeCampSites`), `config/mapDef.ts` (`generator`), `editor/mapSerializer.ts`,
  `editor/editorUI.ts` (panneau), `main.ts` (`survivalWorldRichness`, `survivalGameLink`),
  `ui/style.css` ; `tests/sim/richesse-monde.mts`, `tests/sim/monde-naturel.mts`,
  `tests/game/apercu-survie-jeu.cjs` ; `EDITOR.md` §1 ter.

### G57 — Cohésion souple des déplacements communs

- **Statut** : Active (2026-11-19). Comportement demandé par Antoine après son essai du groupe de 20 ; les
  règles ci-dessous sont celles proposées par la passe, **PROVISOIRES : ressenti à valider par Antoine**.
  Un volet reste **Ouvert** (regroupement en bloc, plus bas).
- **Contexte** : sur le monde ×20, les unités rapides distancent les lentes et le groupe se disperse
  pendant le trajet (`KNOWN_ISSUES.md` KI-82 : Fantassins 2,90 cases/s contre 2,30 pour les Sentinelles,
  10,7 s entre la première et la dernière arrivée).
- **Demande d'Antoine** : un groupe qui voyage ensemble ; aucune augmentation de la vitesse des unités
  lentes ; ajustements progressifs, sans arrêts et redémarrages permanents ; étirement admis dans les portes
  et passages étroits, regroupement à la sortie ; aucune formation rigide ; aucun blocage indéfini de
  l'armée à cause d'une unité coincée ; limité aux déplacements communs ; vitesses individuelles, combat et
  récolte préservés ; une unité qui reçoit un autre ordre ou meurt ne contraint plus le groupe.
- **Règles retenues** (`sim/systems/movement.ts`, `updateGroupCohesion`) :
  - **groupe** : les unités acceptées par une même commande de déplacement d'au moins deux unités
    (`UnitOrder.group`). Attaque, récolte, construction, sort, ralliement, ordre à une unité seule : jamais.
    Rien n'est mémorisé : une unité qui arrive, meurt ou reçoit un autre ordre quitte le groupe au pas
    suivant ; restée seule, elle reprend sa vitesse ;
  - **colonne** : les unités sont rangées par route restante jusqu'à leur destination, de la tête à la
    queue, quel que soit le chemin de chacune ;
  - **1. allure commune** : la vitesse de l'unité la plus lente du groupe. Personne ne dépasse sa propre
    vitesse ;
  - **2. colonne sans trou** : tant que deux unités qui se suivent sont à moins de 2 cases de route,
    aucun ajustement ;
  - **3. trou dans la colonne** : toutes les unités placées devant le trou ralentissent ensemble, jusqu'à
    60 % de l'allure commune pour un trou de 6 cases, jamais jusqu'à l'arrêt ; celles placées derrière
    marchent à leur propre vitesse pour le refermer ;
  - **3 bis. file serrée** (porte, couloir) : une unité que touche celle qui la suit marche à sa propre
    vitesse, même devant un trou : elle dégage le passage ; elle reprend l'allure commune dès qu'elle
    n'est plus touchée ;
  - **4. retardataires** : une unité qui ne progresse plus depuis 3 s, ou séparée du groupe par un trou de
    plus de 12 cases, n'est plus attendue ; elle garde son ordre et sa vitesse propre, et compte de nouveau
    dès qu'elle revient à moins de 12 cases. Le groupe est la partie de la colonne qui contient son
    milieu ; une unité déjà loin devant quand l'ordre est donné n'est pas retenue non plus ;
  - **5. progressivité** : l'allure d'une unité varie d'au plus 3 cases/s par seconde.
- **Raison connue** : essais mesurés de la passe (KI-82). Une première règle, « la tête ralentit dès que
  le groupe s'étire de plus de 4 cases », allongeait les trajets de 30 % et créait des bouchons : en forêt
  et aux portes, 20 unités forment une file de 12 à 20 cases qui ne peut pas se raccourcir. Sans la règle
  3 bis, le groupe arrivé d'un bloc à une porte y attendait jusqu'à 2,8 s (3,6 % du temps à l'arrêt contre
  0,8 %). Limiter une unité à l'allure de celle qu'elle touche devant elle a été essayé puis retiré (file
  plus lente).
- **Aujourd'hui** : effets mesurés et limites dans `KNOWN_ISSUES.md` KI-82. Conséquences à connaître :
  les unités rapides d'un groupe mixte mettent plus de temps qu'avant (elles n'arrivent plus en avance) ;
  l'unité la plus lente perd ~5 % ; le Héros sélectionné avec une armée marche à l'allure de l'armée (le
  sélectionner seul lui rend sa vitesse).
- **Ouverte** : regroupement en **bloc** après une porte ou un sentier. Aujourd'hui la file se referme mais
  reste une file, chaque unité suivant le même chemin de cases. L'obtenir demanderait des trajets décalés
  par unité (chacune garde sa place dans le groupe le long du chemin, à côté de ses voisines quand le
  terrain le permet) : changement de navigation plus profond, à décider par Antoine.
- **À ne pas faire** : ne pas augmenter la vitesse d'une unité lente pour suivre ; ne pas arrêter une unité
  pour en attendre une autre (plancher à 60 %) ; ne pas étendre l'allure commune au combat, à la récolte
  ou aux ordres individuels ; ne pas mémoriser d'état de groupe hors des ordres.
- **Sources** : `sim/orders.ts` (`UnitOrder.group`, `applyCommands`), `sim/systems/movement.ts`
  (`updateGroupCohesion`, `paceGroup`, `groupRemaining`), `config/constants.ts`
  (`GROUP_COHESION_*`), `render/unitViews.ts` (cadence de marche) ; `tests/sim/deplacement-cohesion.mts` ;
  `KNOWN_ISSUES.md` KI-82.

### G58 — Retours de jeu du 2026-11-20 : vision du Paladin, touche B, surbrillance des raccourcis

- **Statut** : Active (2026-11-20), demandée par Antoine ; **ressenti à valider en jeu**.
- **Décisions d'Antoine** :
  - **vision du Paladin** : rayon × 1,30, soit **11,7 cases** (9 avant). Le rayon, pas la surface (qui
    passe à ~1,69 fois l'ancienne), valeur exacte sans arrondi. Paladin seul : les autres sources (unités 6,
    Baliste et Hôtel de ville 21, Tour 18, bâtiments 4, chantiers 3) et les portées d'attaque (1), d'aggro
    (9) et de sorts (Soin 5, Tourbillon 2,25) ne changent pas ;
  - **touche B** = bouton Construire, mêmes conditions, raccourci affiché sur le bouton ;
  - **surbrillance** : les boutons à raccourci (Inventaire, Construire, sorts) prennent la surbrillance du
    survol quand leur touche est tenue ; un sort reste éclairé pendant toute son incantation ou sa
    canalisation (Tourbillon), quel que soit le lancement ;
  - **carte du Paladin allégée** à l'écran de choix (ni statistiques, ni mana, ni sorts).
- **Effet de jeu à connaître (signalé)** : la vision est aussi celle de la simulation (`sim/vision.ts`,
  même rayon que le brouillard). La Baliste en mode AUTO peut donc viser un ennemi vu par le Paladin entre 9
  et 11,7 cases de lui, s'il est à sa portée ; le joueur découvre plus de terrain, de camps et de butin en
  marchant. Aucune portée de combat ne change.
- **Choix de la passe** (à contester) : rayon propre à chaque Héros (`HeroDef.visionRadiusTiles`, résolu
  dans `heroKit`), 9 par défaut, plutôt que de changer la constante commune `VISION_RADIUS.hero` ; appui
  bref affiché au moins 150 ms ; B sans modificateur (Maj sert au calage du HUD) ; un bouton grisé ne
  s'allume pas plus au clavier qu'au survol.
- **À ne pas faire** : piloter l'éclairage d'un sort par une minuterie de l'interface (seul l'état de la
  simulation fait foi) ; laisser la répétition du clavier relancer une action.
- **Sources** : `data/heroes.ts`, `data/vision.ts`, `sim/vision.ts`, `ui/keyHighlight.ts`,
  `ui/heroHud.ts`, `ui/buildMenu.ts`, `ui/heroSelect.ts`, `ui/style.css`, `main.ts` ;
  `tests/sim/vision-paladin.mts`, `tests/game/raccourcis-hud-jeu.cjs`,
  `tests/game/brouillard-ordre-vision-jeu.cjs`.

### G69 — Passe du 2026-11-23 : or des ennemis et petits tas retirés

- **Statut** : Active (2026-11-23), **décision d'Antoine** : l'or lâché au sol par les ennemis et les petits tas de bois
  (planches) et de pierre ramassables sont supprimés ; ces ramassages étaient peu agréables en pratique.
- **Ce qui est retiré** : la création (pas seulement les modèles). Ennemis : plus d'or à la mort (`ENEMY_GOLD_DROPS`,
  `Entity.goldDrop`, `World.goldDropBonus` supprimés), aucun crédit à la place. Carte : plus de `resourcePiles`
  générés ni posés (`World.setMap` les ignore) ; éditeur : catalogue, inspecteur, panneau, aperçu, enregistrement.
- **Conservé** : arbres, gisements, baies ; récolte, cargo, dépôt ; décors ; butin d'équipement des ennemis, coffres ;
  expérience de la ville ; or d'un camp nettoyé ; **butin des barils** (bois, pierre ou or au sol, même mécanisme que
  l'or des ennemis : gardé, comme demandé, et signalé). Le mécanisme des tas au sol reste donc pour ces deux sources.
- **Équilibrage** : volontairement **aucune compensation** (stocks de départ, rendements, coûts, coffres, G65, vagues,
  richesse inchangés). Effet à juger en partie.
- **Génération** : les cases des anciens tas sont toujours calculées (mêmes suites aléatoires) et réservées, sans rien
  y poser : à graine égale, arbres, gisements, baies, relief et camps sont identiques (vérifié octet pour octet).
- **Ancienne carte** : se charge, tas ignorés, fichier non réécrit (choix demandé). Le champ `MapDef.resourcePiles`
  reste déclaré, marqué obsolète.
- **Ouvert** (tranché le même jour par G70) : le talent « Butin de guerre » (+1 or par tas d'ennemi) n'avait plus
  d'objet ; il restait dans l'arbre, sans effet. **Décision d'Antoine (G70)** : retiré, avec remboursement.

### G70 — Passe du 2026-11-23 : fin des anciens ramassages

- **Statut** : Active (2026-11-23), **décision d'Antoine**, qui **remplace** les exceptions gardées par G69 (butin des
  barils, or des camps).
- **Gains économiques retirés, sans compensation** : un baril détruit ne pose plus de tas (avant : une chance sur
  trois de 1 ou 2 bois, pierre ou or) ; un camp nettoyé ne pose plus ses 8 / 15 or près du feu ; aucun crédit
  automatique ni autre récompense à la place. Le baril reste destructible. Stocks de départ, rendements, coûts,
  coffres, vagues, G65 inchangés.
- **Conservés** : coffres et équipement, butin d'équipement des ennemis, expérience de la ville, annonces de camp
  (découvert, nettoyé — sans mention d'or), progression des vagues ; récolte, cargo, dépôts.
- **Nettoyage technique** : sans source restante, le mécanisme des tas au sol est supprimé (simulation : tas, ordre
  `pickup`, événements ; jeu : vues, sélection, survol, clic droit, annonces). Le sac porté et le butin d'équipement,
  qui partagent du code avec lui, restent.
- **Talent « Butin de guerre »** : retiré de l'arbre ; sauvegarde remboursée au chargement (1 point, rang unique),
  une seule fois (dérivé des données brutes à chaque chargement, effacé du fichier à la sauvegarde suivante), sans
  toucher aux autres talents, aux points ni aux records ; pas de changement de `TALENT_TREE_VERSION` (qui remettrait
  tout le profil à zéro). Aucun talent ne l'avait pour prérequis. La branche Économie reste déclarée, vide, non
  affichée ; l'arbre garde Or de départ en racine et deux fondateurs.
- **Cartes et graines** : comme G69 (anciennes cartes lisibles, cases des anciens tas toujours réservées).
- **À juger en partie** : l'or ne vient plus que des gisements, des Mines et de l'or de départ.

### G85 — Bâtiments d'atelier et Atelier de bâtiments (2026-11-28, aperçu)

- **Statut** : **demandé par Antoine** (2026-11-28, passe autonome : « créer à terme tous les bâtiments d'Arrow
  Tactics » ; première passe : un camp redessiné au niveau 1, et un atelier où il retouche lui-même les modèles).
  **En aperçu** : tout est derrière le paramètre d'adresse `batiments=atelier`. Sans lui, le jeu ne charge aucun de
  ces modèles, garde ses modèles achetés et son camp (`grand-camp`). Rien n'est rééquilibré. (Jusqu'au soir du
  2026-11-28 : depuis, le forum et la Maison validés sont dans le jeu ordinaire, puis l'Auberge validée la nuit
  suivante, la palissade, sa porte et la Caserne ; voir « Dans le jeu ordinaire », « Auberge validée », « Palissade
  et porte validées » et « Caserne validée ».)
- **Principe** : un bâtiment est un fichier JSON versionné (`public/batiments/<id>.json`, liste dans `index.json`)
  qui décrit des **pièces** simples, toutes générées par le code, sans asset. Quinze formes : rondin, pieu taillé,
  demi-rondin, poutre, planche, contrefiche, pan de toiture en rangs, pan de planches, pan de bardeaux, pierre en
  bloc, pierre de calage, pierre plate, pierre ronde, tonneau, toile. Onze matières (écorce, bois brut, bois clair,
  bois sombre, bois vieilli, chaume, pierre, toile sombre, toile rouge, fer, corde). Les formes reprennent la
  palissade : fûts à sept pans, bois taillé à la hache en bout, facettes à plat, couleurs par sommet. **Le même
  fichier et le même constructeur** servent à l'atelier et au jeu (`render/buildingKit.ts`) ; `ARCHITECTURE.md`
  §13 bis A.
- **Reprise du même jour (après-midi, retour d'Antoine après essai de l'outil)** : « je veux que les bâtiments de
  niveau 1 aient l'air rudimentaires, solides et déjà habitables », la palissade pour repère des épaisseurs, des
  coupes et de l'irrégularité des assemblages, le résultat lisible au dézoom du jeu. Ce qui a changé :
  - **épaisseurs** prises à la palissade (pieux de 0,14 à 0,22 case, poteaux de 0,30) : les perches de 0,07 à 0,11
    des premiers modèles sont abandonnées ; aplombs, hauteurs et bouts qui dépassent tirés pièce par pièce ;
  - **kit** : sept formes de plus, demandées pour être réutilisées dans ses propres modèles (demi-rondin pour un
    seuil ou un banc, contrefiche pour un auvent, planches à clin et bardeaux irréguliers pour un toit, trois
    pierres de calage), et une matière, le **bois vieilli** (planches aux tons inégaux, brunes : un premier essai
    plus gris virait à l'ardoise dans l'ombre froide du jeu) ; **format en version 2** (un fichier de version 1 se
    lit toujours) ;
  - les quatre modèles sont **refaits** (ci-dessous) ; ceux du matin restent dans
    `../arrow-tactics-sauvegardes/G85-batiments/modeles/` et sur le build 4204.
- **Les quatre modèles** (choix de silhouette, **PROVISOIRES, à juger**) :
  - **Maison** (51 pièces dont 16 du niveau 2, emprise 2 × 2) : hutte en A **close et couverte dès le niveau 1**.
    Deux fermes de perches croisées dont les pointes dépassent le faîtage, sablières calées sur des pierres plates,
    **toiture complète en planches à clin** (bois vieilli) dont les bouts inégaux débordent aux pignons, pignon
    arrière en pieux, pignon avant fermé autour d'une porte basse (une peau), seuil en demi-rondin, pierres de
    calage. **Niveau 2**, la même maison améliorée : vraie porte de planches à la place de la peau, cheminée de
    pierres adossée au pignon arrière, faîtière de planches claires.
  - **Hôtel de ville** (100 pièces, emprise 4 × 4) : **première halle autour du feu**. Un auvent bas de bardeaux
    couvre le fond et le côté droit, en L (le fond un peu plus haut que le côté), porté par deux pannes sur poteaux
    à contrefiches et par deux murs de pieux à sablière et traverse, comme la palissade ; le côté gauche n'a qu'un
    muret de deux rondins ; l'entrée est un grand portique ouvert (linteau, perches croisées, bannières aux bouts du
    linteau, pieds calés de pierres, seuil de demi-rondins). Bancs de demi-rondins sous l'auvent, billots, bûches,
    tonneaux, mât à bannière. Le feu reste à ciel ouvert, au centre (ancre `foyer`, `render/warmLights.ts`) :
    **l'auvent est du côté opposé à la caméra du jeu et l'entrée reste dégagée, pour que la flamme se voie depuis
    le chemin au zoom habituel** (vérifié en jeu).
  - **Auberge** (78 pièces, emprise 3 × 3) : cabane de rondins **croisés aux angles** (bouts qui dépassent), toit
    bas de chaume gardé, pignons fermés par des rondins de plus en plus courts, faîtage et pannes apparents ;
    **auvent de planches glissé sous l'égout du chaume**, contre une lambourde, porté par une sablière sur poteaux
    à contrefiches ; cheminée de pierres par assises ; **tonnelet pendu au grand mât** gardé (il porte aussi l'angle
    de l'auvent), gros fût sous l'auvent.
  - **Baliste** (52 pièces, emprise 2,4 × 2,4) : socle en **cage de gros rondins croisés**, calée de pierres, tenue
    par quatre pieux d'angle et des contrefiches, plancher de demi-rondins sombres, échelle ; **tourelle** (affût
    sombre, arc de bois clair, corde, carreau à pointe de fer, treuil) autour de l'ancre `visee`. L'arc clair se
    détache du plancher sombre : il donne l'orientation de la machine au dézoom. Pivots du jeu repris : lacet écrit
    par le jeu sur la tourelle, avant vers `−Z`, départ du tir à la hauteur de l'ancre `tir` (pointe du carreau).
- **Camp `village`** (`config/startingBase.ts`, pris avec `batiments=atelier`) : celui de `grand-camp` (même
  enceinte, mêmes portes, mêmes ressources, Baliste, Maisons et Auberge aux mêmes places), avec **l'Hôtel de ville
  au centre, sur le foyer**. Positions **PROVISOIRES**.
- **Niveaux visuels 1 à 10** : une pièce apparaît à son `niveau`, reste jusqu'au bout ou jusqu'à `jusqu`, et peut en
  remplacer une autre (`remplace`). Un niveau sans évolution définie prolonge l'apparence du dernier niveau défini.
  **Purement visuel** dans cette passe : dans l'aperçu, un petit panneau règle un niveau commun à tous les bâtiments
  d'atelier. Aucun lien avec le niveau de jeu d'un bâtiment (`buildingLevelOf`), les statistiques ou les coûts :
  **Ouverts**, Antoine les définira.
- **Atelier de bâtiments** (menu principal, ou `?atelier=batiments[&modele=][&niveau=]`) : `CURRENT_STATE.md`
  §16 quater.
- **Conséquences de jeu de l'aperçu, À JUGER** (elles viennent du camp `village`, pas des modèles ; celles de
  l'Hôtel de ville ont changé le soir avec le forum, voir « Forum de l'Hôtel de ville » ci-dessous) :
  - l'Hôtel de ville (emprise 4 × 4, infranchissable) occupe le **carrefour** des quatre chemins : les unités qui
    traversent le camp le contournent ;
  - le **point de collecte** est au centre du camp (avant : 6,8 cases au nord-ouest du feu) : trajets de récolte et
    vision de l'Hôtel de ville déplacés d'autant ;
  - le feu, au cœur de la halle, n'est plus accessible (il n'a ni collision ni usage en jeu) ;
  - un bâtiment d'atelier n'est pas mis à l'échelle de son emprise : c'est le modèle qui doit tenir dans l'emprise
    (l'atelier la dessine au sol).
- **Suivent par construction** (même fabrique de modèle, `buildObstacleMesh`) : une Maison ou une Auberge posée en
  partie par le joueur, et les vignettes (vue sur la fiche de l'Hôtel de ville). **Non observés** dans cette passe :
  l'effet de chantier et la destruction d'un bâtiment d'atelier, le menu Construire.
- **Hors de la passe** : tous les autres bâtiments du jeu (Caserne, Forge, Mine, Tour…), des états de chantier et de
  ruine propres à ces modèles, l'ambiance de nuit propre à ces modèles (fenêtres), la généralisation au jeu
  ordinaire.
- **Forum de l'Hôtel de ville (2026-11-28, soir ; brief d'Antoine « G85 — Intégrer l'Hôtel de ville validé »)** :
  - **Modèle validé par Antoine** : son fichier `hotel-de-ville-forum-niveaux-1-a-10.json` (255 pièces, emprise
    7 × 7) devient `public/batiments/hotel-de-ville.json`. Dessin inchangé, pièce par pièce : deux ailes et une
    halle au fond encadrent la cour ; la façade s'ouvre sur le chemin ; le feu est au centre, le comptoir de
    recrutement au fond ; la pierre arrive dans les soubassements au niveau 4, prend la place du bois, et le
    niveau 10 est un forum fortifié à halle à fronton. Seuls ajouts : les cinq bannières en « Toile de faction »,
    les ancres de dépôt et de recrues, trois rectangles de collision ; écrit par le sérialiseur du jeu (le texte
    est celui d'un export de l'atelier). L'Hôtel de ville de la reprise reste dans
    `../arrow-tactics-sauvegardes/G85-batiments-reprise/modeles/` et sur le build 4205.
  - **Format en version 3** : matière « Toile de faction », collisions et ancres `depot` / `recrues`
    facultatives. Les fichiers de version 1 et 2 se lisent toujours, toiles de couleur fixe comprises ; un build
    d'avant (4204, 4205) refuse un fichier de version 3 avec un message de version.
  - **Toile de faction** : en jeu, la couleur de la faction du propriétaire du bâtiment (`config/factions.ts`,
    source unique des couleurs ; le joueur est Bleu). Le même modèle sert à toutes les factions. Dans l'atelier,
    une couleur d'aperçu (Bleu présélectionné, Rouge, Vert, Jaune, Neutre), jamais enregistrée dans le modèle.
  - **Plan au sol** (`config/buildingPlans.ts`) : un modèle à collisions donne au jeu son emprise de pose, son
    entrée, ses murs, son point de dépôt et l'apparition de ses recrues. Pour l'Hôtel de ville du camp `village` :
    **l'emprise réelle de pose est le 7 × 7 du modèle** (pose, sélection, portée des attaques : rayon 3,5) ;
    **seuls trois murs arrêtent** les unités, les trajets et les tirs (les deux ailes et la halle du fond) ; la
    cour, ouverte sur toute la largeur de la façade (3,4 cases entre les ailes), est praticable. Le plan est tiré
    du modèle au lancement et voyage avec la génération du monde, jusqu'aux chemins du village.
  - **Ancres** : le feu existant et sa lumière se posent sur l'ancre du foyer (déjà en place à la reprise) ;
    l'ancre d'entrée oriente le raccord des chemins (un parvis devant la façade, d'où partent tous les chemins
    des portes : ils contournent les murs), l'entrée des Villageois et la sortie des recrues, rotation du
    bâtiment comprise.
  - **Dépôt** : un Villageois (ou le Héros) qui dépose entre par la façade et va jusqu'au point de dépôt, à
    côté du feu, côté droit de la cour (visible de la caméra du jeu). **Recrues** : un Villageois produit
    apparaît au fond, près du comptoir, côté gauche, et sort tout droit par la façade jusqu'à 1,1 case devant
    elle (ou va à son point de ralliement). Les deux couloirs passent à plus d'une case du centre du feu.
  - **Le feu n'a toujours pas de collision** (comme au camp du jeu). Dans la cour tournée de 45 degrés, la
    grille de navigation ne garde qu'une chaîne de cases dans l'axe, qui passe par le feu : les points de dépôt
    et d'apparition sont posés pour que les trajets les rejoignent en ligne droite par les couloirs latéraux.
    **À juger** : donner une collision au feu (elle couperait la grille de la cour à cette orientation).
  - **La partie démarre au niveau visuel 1** ; les dix variantes sont dans le sélecteur de l'atelier et dans
    celui de l'aperçu. Règles de progression et statistiques : **leur propre passe** (Antoine).
  - **Conséquences de jeu de l'aperçu, À JUGER** (`batiments=atelier` seulement) : emprise de l'Hôtel de ville
    4 × 4 → 7 × 7 ; dépôt au fond de la cour au lieu du bord de l'emprise (un aller-retour un peu plus long) ;
    les ennemis peuvent entrer dans la cour (portée mesurée au centre, rayon 3,5) ; la place ronde de terre
    autour du feu n'est plus tracée (le feu est dans la cour), les chemins arrivent au parvis.
- **Dans le jeu ordinaire (2026-11-28, tard le soir ; brief d'Antoine : « le forum en U du 4206 et la dernière
  Maison sont validés »)** :
  - **Maison validée** : son fichier `maison-niveaux-1-a-10.json` devient `public/batiments/maison.json`, octet
    pour octet (307 pièces, emprise 2 × 2, dix niveaux ; lu en entier par le jeu, niveaux, matières et
    variantes compris). L'ancienne Maison de la reprise reste dans `../arrow-tactics-sauvegardes/G85-batiments-reprise/modeles/`.
  - **Le forum et la Maison remplacent les anciens modèles en survie normale**, sans paramètre d'adresse. Le
    modèle se choisit par le **type** du bâtiment (`ObstacleDef.buildingId`, `render/buildings.ts`) : camp de
    départ, menu Construire (fantôme, chantier, bâtiment fini), vignettes. Les modèles validés sont listés dans
    `index.json` (`jeu`) ; l'Auberge (jusqu'à la nuit suivante, voir « Auberge validée ») et la Baliste restent
    des brouillons (aperçu `batiments=atelier`).
  - **Règle d'Antoine** (consignée dans `CLAUDE.md` §9) : dès qu'un modèle est validé et ajouté au jeu, il
    remplace l'ancien pour ce type de bâtiment en survie normale, dans la même livraison ; l'atelier sert à
    préparer et essayer les brouillons.
  - **Monde de référence** : son camp est désormais `village` (forum au centre, autour du feu), avec
    l'implantation validée sur 4206 : emprise 7 × 7, cour ouverte, dépôt et sortie des recrues dans la cour,
    bannières à la couleur du propriétaire. `monde=collines,camp,biomes,cascade` rend la place du village d'avant.
  - **Conséquences de jeu, À JUGER**, désormais en partie ordinaire : celles du forum ci-dessus (emprise 7 × 7,
    dépôt dans la cour, ennemis dans la cour, feu sans collision : KI-127), et l'Hôtel de ville au centre du
    camp au lieu du nord-ouest (point de collecte et vision déplacés d'environ 6,8 cases). Maison : rien ne
    change en jeu (même emprise 2 × 2, mêmes coûts) ; la Maison démarre au niveau visuel 1. Statistiques, coûts,
    déblocages et lien avec le niveau visuel : leur propre passe (Antoine).
- **Auberge validée (nuit du 28 au 29/11 ; brief d'Antoine : « Je valide l'Auberge de la planche jointe »)** :
  - **Modèle** : son fichier `auberge-niveaux-1-a-10.json` devient `public/batiments/auberge.json`, octet pour
    octet (format en version 2, 344 pièces, emprise 3 × 3, dix niveaux, ancre d'entrée (−0,618 ; 1,34) ; lu en
    entier par le jeu, niveaux, matières et graines compris). Pour garder ses dimensions telles quelles, le
    lecteur des modèles garde désormais les tailles au millième, la précision du format (une pièce de 0,009 case
    était lue à 0,01 ; `data/buildingModels.ts`). L'ancien brouillon reste dans
    `../arrow-tactics-sauvegardes/G85-auberge/modeles-avant/`.
  - **Dans le jeu ordinaire** : `auberge` rejoint la liste `jeu` d'`index.json`. Par la règle de `CLAUDE.md` §9,
    l'Auberge du camp de départ et toute Auberge bâtie (fantôme de pose, chantier, vignette compris) prennent ce
    fichier et le constructeur de l'atelier, au niveau visuel 1 ; aucun code propre à l'Auberge.
  - **Règles inchangées** : emprise 3 × 3, sélection, coûts (10 or, 20 bois), file de production, recrutement du
    Paladin. Un Paladin recruté apparaît devant la façade, côté chemin, et rejoint son ralliement. Aucune
    conséquence de jeu : changement visuel seulement.
  - **Orientation, À JUGER** (KI-129) : inchangée, façade vers la cour du camp, où passe son chemin. Graine 5 en
    prairie, la caméra de départ voit son flanc : enseigne de profil, comptoir caché. Piste : la tourner vers la
    caméra de départ comme l'Hôtel de ville (`faceCamera`).
- **Palissade et porte validées (nuit du 28 au 29/11 ; brief d'Antoine : « Je valide les dix niveaux de la palissade
  et les dix niveaux de sa porte »)** :
  - **Modèles** : `palissade.json` (136 pièces, type `palisade`) et `porte-de-palissade.json` (215 pièces, type
    `palisade_gate`), octet pour octet ; lus en entier (pièces, matières, graines, niveaux). Ils portent un **module
    de rempart** (`moduleRempart`, `data/buildingModels.ts`) : longueur de référence (2 et 2,4 cases), face
    extérieure (+Z), et pour la porte deux battants (préfixe de leurs pièces, gond, ouverture de ±90°). Le format le
    lit et le réécrit à l'export de l'atelier (clé `rotationYDegrés` comprise). L'atelier les classe « dans le jeu ».
  - **Toutes les pièces de mur** prennent ces modèles en survie normale (`render/wallModels.ts`, appelé par
    `render/palisade.ts` `buildWallPieceView`) : enceinte du camp, lignes et portes du menu Construire, aperçu de pose,
    chantier, vignettes, éditeur. Le rendu procédural reste le repli sans modèle. Niveau visuel 1 en survie normale ;
    le panneau de l'aperçu `batiments=atelier` règle d'un coup bâtiments, murs et portes.
  - **Adaptation à chaque pièce A → B** : longueur et orientation de la pièce ; un segment prend le nombre de modules
    qui le déforme le moins, étirés le long de l'axe ; la porte en prend un ; aucune déformation en hauteur. Face
    extérieure hors du camp (même centre que les pieux défensifs). Raccords en onglet (bissectrice de l'angle) entre
    deux pièces vivantes, recalculés quand une voisine apparaît ; pied qui suit le sol.
  - **Battants** : groupes sur leurs gonds, au nom des nœuds du fichier ; l'angle d'ouverture du fichier passe à
    l'animation du jeu (`BuildingView`, `userData.doorOpenAngle`). Torches sur la face intérieure du cadre.
  - **Règles inchangées** : simulation intacte (collision, passage des unités, portes automatiques, commande « Fermer
    et verrouiller », pieux défensifs). Changement visuel seulement.
  - **À JUGER** (KI-130) : déformations de l'adaptation (segments resserrés à 0,72 de part et d'autre des portes du
    camp, longue porte du joueur étirée jusqu'à 1,6 fois) ; barres de PV des pièces (hauteurs des données) sous la
    haute muraille aux niveaux élevés (aperçu seulement aujourd'hui).
  - **Correction des gonds (même nuit ; message d'Antoine : « la porte n'est pas dans ses gonds », deux captures de
    portes ouvertes au N1)** : première réponse, dans le code (un gond recalculé au N1 contre la face avant du poteau,
    `render/rampartHinge.ts`) ; elle laissait la porte fermée telle quelle et faisait diverger le jeu de l'atelier.
    **Remplacée** par la correction suivante, dans le modèle (le module est retiré).
  - **Raccord battant / poteau corrigé dans le modèle (même nuit ; brief d'Antoine « Corriger le raccord des battants
    en survie normale », capture rapprochée de la porte fermée : une bande de chemin et d'herbe entre le dernier pieu du
    battant droit et le poteau de torche)** :
    - **Cause** (géométrie réelle du kit) : au N1, le dernier pieu s'arrête 0,025 à 0,09 case avant le poteau (de bas
      en haut : le pieu s'affine, le poteau penche) et le battant pend 0,17 à 0,19 case devant lui ; rien ne les relie.
      À la caméra de départ (lacet 18°), on voit le sol entre eux à droite (0,18 case de large ; à gauche, la
      perspective le cache) ; même défaut du N2 au N10 (0,13 à 0,30 case selon l'angle). Les battants et les barres de
      gond étaient dessinés pour le plan des piliers de pierre (face avant à z ≈ 0,29), le poteau en rondin du N1 s'arrête
      à 0,15 : la pièce en cause est l'appui du poteau aux N1 à N4.
    - **Correction**, à la demande d'Antoine dans son modèle (`porte-de-palissade.json`, édité en texte depuis son
      dernier export, qui était le fichier du dépôt ; ses 215 pièces gardent toutes leurs valeurs, sauf la barre de gond
      du N2) :
      - `fixe-n1/n3/n6-montant-g/d` : un **montant d'appui** contre la face avant de chaque poteau (x 1,09 à 1,18,
        z 0,05 à 0,296), à la hauteur du battant de chaque niveau ; noyé dans les piliers de pierre dès qu'ils
        l'atteignent ;
      - `vantail-*-n1/n3/n6/n7-rive` : une **planche de rive** sur chaque battant (bois sombre, comme ses traverses),
        qui recouvre le montant de 0,03 case avec un jeu de 0,012 à 0,018 case ;
      - **gonds** (`moduleRempart`) : de (±1,06 ; 0 ; 0,424) à (±1,12 ; 0 ; 0,304), sur la ligne d'appui au bord de la
        rive ;
      - `fixe-n2-gond-haut-g/d` réduite à sa partie fixe sur le montant, et `vantail-*-n2-penture-haute` : la partie
        posée sur le battant, qui le suit désormais (ouverte, aucune barre ne reste dans le passage).
      Fermée : le battant et le joint central ne bougent pas. Le jeu et l'atelier tournent les battants sur le pivot du
      fichier : même assemblage partout ; les pieux défensifs des battants se posent au milieu de leur épaisseur.
    - **Mesures hors navigateur** (avant → après) : bande au raccord, N1 à N6 (lacets 18°, 30° et 45°), 0,18 à 0,30
      case → 0 ; N7 à N10 → 0 à 18°, au plus 0,014 à 45° ; battant ouvert au contact de son cadre (0,27 case → 0 au
      N1) ; aucun bois de battant dans le cadre, fermé, entrouvert, à mi-course, aux trois quarts ou ouvert, du N1 au
      N10.
- **Caserne validée (nuit du 28 au 29/11 ; brief d'Antoine : « Je valide la Caserne 4 × 4 et ses dix niveaux »)** :
  - **Modèle** : son fichier `caserne-niveaux-1-a-10.json` devient `public/batiments/caserne.json`, octet pour octet
    (version 3, identifiant `caserne`, type `barracks`, 454 pièces, emprise 4 × 4, dix niveaux, ancre d'entrée
    (0 ; 1,892) au milieu du seuil sur rue ; neuf toiles de faction ; toits en bois, la matière de la Maison et du
    forum). Ajouté à `modeles` et à `jeu` d'`index.json` ; l'atelier le classe « dans le jeu », au type « Caserne ». Le
    drapeau qui semble traverser le toit aux N9 et N10 est laissé tel quel : Antoine le reprend lui-même dans
    l'atelier (aucune compensation dans le rendu).
  - **Emprise 4 × 4** (demandée : le modèle est composé en 4 × 4) : `data/buildings.ts` `footprintTilesX/Z` 3 → 4 ;
    pose, plaque de pose, chantier, sélection, navigation et fiche suivent. **Rayon d'atteinte 1,6 → 2,0**, comme les
    autres bâtiments 4 × 4 (Hôtel de ville, Écurie) : sans lui, des attaquants au corps à corps n'auraient plus atteint
    l'emprise agrandie ; les attaquants l'atteignent depuis son bord comme avant (0,1 case plus près qu'en 3 × 3).
    **Conservés** : coûts (15 or, 20 bois, 10 pierre), 600 PV, construction en 8 s, Piquier, Homme d'armes au Niv. 2,
    amélioration et technologie, hauteur de la barre de PV. **Conséquence de jeu** : la Caserne occupe 16 cases au
    lieu de 9 (place dans le camp, passages entre bâtiments) ; un ordre de marche vers le centre d'une Caserne se
    termine en 9 s au lieu de 6 s, comme pour les autres 4 × 4.
  - **Sortie des recrues par l'entrée** (`ObstacleDef.entrance`, posée par `main.ts` `gameplayBuildingObstacle` d'après
    l'ancre `entree` du modèle d'atelier du type, avec la rotation du bâtiment ; lue par
    `sim/systems/buildingProduction.ts`) : une unité produite sort devant l'entrée, la case libre la plus proche du
    seuil d'abord, sans l'ancien ordre d'anneau (qui, la première rangée trop près du bord, faisait sortir la recrue
    au coin d'un bâtiment tourné). Vaut aussi pour l'**Auberge**, dont l'ancre est à x = −0,618 : le Paladin sort
    devant son entrée plutôt qu'au milieu de la façade (au plus une case d'écart). La simulation ne sait pas d'où
    vient l'entrée. Navigation ordinaire : la cour, ouverte à l'œil, reste fermée à la marche.
  - **Vérifié** : voir `CURRENT_STATE.md` §16 quater. **À juger** (KI-131) : lisibilité du fantôme de pose (plaque
    4 × 4 et abri bien visibles, mannequins translucides peu lisibles) ; sortie à 1,5–1,8 case de l'axe de la porte
    quand la Caserne est tournée de 45° ou 135° (toujours devant la façade) ; un test de simulation à adapter.
- **Camp d'archerie : le Guet du Chêne validé (29/11 ; brief d'Antoine « Intégrer le troisième Camp d'archerie · Le
  Guet du Chêne »)** :
  - **Modèle** : son fichier `camp-archerie-guet-du-chene.json` est installé tel quel, octet pour octet, dans
    `public/batiments/` (version 3, identifiant `camp-archerie-guet-du-chene`, type `archery`, 512 pièces, emprise
    4 × 4, dix niveaux, ancre d'entrée (0,062 ; 1,918), angle 0 ; dix toiles de faction ; toits en bois, la matière
    du forum et de la Maison). Ajouté à `modeles` et à `jeu` d'`index.json` ; l'atelier le classe « dans le jeu », au
    type « Camp d'archerie ». Il remplace le modèle acheté `blue_archeryrange` en survie normale (qui reste la clé
    d'équipe et le repli sans modèle d'atelier). L'arbre, les cibles et la tour de guet sont du décor du modèle : pas
    de ressource, pas de tir, pas de vision.
  - **Emprise 4 × 4** (demandée) : `footprintTilesX/Z` 3 → 4, même calcul d'emprise et de sortie que la Caserne
    (pose, plaque, réservation, chantier, sélection, navigation, fiche ; sortie des Archers par l'entrée du modèle,
    tournée avec le camp). **Rayon d'atteinte 1,6 → 2,0** : mesuré, l'ancien rayon empêchait le **Colosse** ennemi
    (corps 0,6, portée 0,95) de toucher le camp 4 × 4 par n'importe quel côté (il s'arrête au contact du bord, à 2,6
    du centre, hors de 1,6 + 0,95) ; avec 2,0, Colosse et Homme d'armes le touchent par chaque côté et par un coin.
    **Conservés**, vérifiés avant toute modification et égaux à l'audit des améliorations : 15 or, 25 bois, 5 pierre,
    600 PV, chantier de 8 s, Archer en 9 s ; amélioration Niv. 2 à 20 or + 50 nourriture, 20 s, une seule fois pour
    tous les camps de la partie, Archers présents et futurs +50 PV max et +8 dégâts. **Conséquence de jeu** : le camp
    occupe 16 cases au lieu de 9.
  - **Visuel au rang** (demandé : « Relie le visuel au rang effectif qui existe déjà ») : nouveau champ
    `BuildingDef.modelLevelFollowsRank` (portée `run`), mis sur le seul Camp d'archerie. `main.ts`
    (`syncAtelierRankLevels`) donne le niveau affiché du type (1 + niveau de run) à `render/buildingAtelier.ts`
    (`setAtelierRankLevel`) à chaque nouvelle partie et à la fin d'une amélioration : les camps bâtis sont
    reconstruits au N2, ceux posés ensuite (fantôme, chantier, vignette du menu et de la fiche) naissent au N2. Un
    niveau **choisi** (panneau de l'aperçu, `niveauBatiments`) passe avant le rang : l'aperçu visite N1 à N10. Les N3
    à N10 restent des variantes graphiques pour la future passe d'améliorations. La **Caserne** (son N2 existe aussi)
    garde le niveau visuel commun : la relier tient en une ligne de données, **à la décision d'Antoine** ; la décision
    du 29/11 sur les rangs partagés N1 → N10 de tous les types (audit des améliorations) n'est pas encore appliquée.
  - **Vérifié** : voir `CURRENT_STATE.md` §16 quater et le rapport de la passe.
- **Scierie validée et rangs de dépôt (29/11 ; brief d'Antoine « Intègre la Scierie validée en survie normale », précisé le même jour)** :
  - **Point de sauvegarde** : avant la passe, commit local `98001dc` de toute la copie de travail (G84, G85 jusqu'au
    Guet du Chêne), à la demande d'Antoine ; sans push.
  - **Modèle** : son fichier `scierie-niveaux-1-a-10.json` devient `public/batiments/scierie.json`, octet pour octet
    (version 3, identifiant `scierie`, type `sawmill`, 493 pièces, emprise 3 × 3, entrée (0,032 ; 1,446), dix niveaux),
    déclaré dans `modeles` et `jeu` ; il remplace `blue_lumbermill` (repli et clé d'équipe). Emprise et rôle de dépôt
    de bois inchangés.
  - **Rang N1 → N10 partagé par type** pour la Scierie et le Camp de mineur (portée `run`, `maxUpgradeLevel` 9) :
    toutes les Scieries, existantes et futures, montrent le rang de leur type (`modelLevelFollowsRank`). Prix
    **linéaire** (**choix d'Antoine**, PROVISOIRE) : rang r = 10 × (r − 1) or + 20 × (r − 1) bois (Scierie) ou pierre
    (Camp de mineur), 20 s ; nouveaux champs `upgradeCostGrowth: 'linear'` et `upgradeResourceCostBase`.
  - **Bonus de dépôt** (**décision d'Antoine**, précisée le 29/11) : +20 % par rang après le N1, déterminé par la
    ressource déposée et non par le lieu : Scierie → bois, Camp de mineur → pierre et or extrait, baies sans bonus ;
    tous les porteurs (Villageois et Paladin, **choix d'Antoine**) ; une seule fois au dépôt ; plusieurs exemplaires =
    un seul ; restes fractionnaires gardés par ressource (`run/depositBonus.ts`, `RunState.depositRemainders`). La
    simulation est inchangée : `main.ts` applique le bonus à l'événement `cargoDeposit`.
  - **Conséquence de jeu** : levier économique fort (+180 % au N10 sur le bois, la pierre et l'or extrait) ; le prix
    croissant le freine. Le rang reste acquis si tous les bâtiments du type disparaissent (point ouvert de l'audit :
    à trancher par Antoine). Le niveau de ville ne conditionne pas encore l'achat d'un rang.
- **Camp de mineurs validé (29/11, même jour ; Antoine envoie son modèle et sa planche des dix niveaux)** : son fichier
  `camp-de-mineurs-depot-niveaux-1-a-10.json` devient `public/batiments/camp-de-mineurs.json`, octet pour octet
  (version 3, identifiant `camp-de-mineurs`, type `miner_camp`, 585 pièces, emprise 3 × 3, entrée (0,04 ; 1,454)),
  déclaré dans `modeles` et `jeu` ; il remplace `blue_workshop` (repli et clé d'équipe), selon la règle du modèle
  validé (`CLAUDE.md` §9). Son visuel suit le rang N1 → N10 du type (`modelLevelFollowsRank`), comme la Scierie.
  Règles, prix et bonus de dépôt inchangés.
- **Forge validée, vitesse des améliorations et correctif de pose (29/11 ; brief d'Antoine « Livre le correctif de
  pose et la Forge en survie normale sur 4173 »)** :
  - **Correctif de pose** : le patch d'Antoine `Correctif-pose-chemins.patch` (champ des chemins repris du fond
    du village, distances élaguées, distance de l'essai sur le rectangle de la terre) appliqué tel quel. Mesure :
    la repeinte du sol passe de ~1,1 s à ~0,09 s par pose. Elle a montré une **seconde cause** de la pause, hors du
    patch : le premier chantier de la partie compilait la variante translucide du matériau des bâtiments
    d'atelier (1,5 à 2,2 s). **Ajout de la passe** : cette variante est préparée derrière l'écran de
    chargement (une Maison d'atelier en chantier cachée, comme les pieux défensifs), **à valider par Antoine**.
  - **Modèle** : son fichier `forge-niveaux-1-a-10.json` devient `public/batiments/forge.json`, octet pour octet
    (version 3, identifiant `forge`, type `forge`, 454 pièces, emprise 2 × 2, entrée (0,045 ; 0,96), ancre `foyer`
    sur le brasier, toile de faction au N10), déclaré dans `modeles` et `jeu` ; il remplace `blue_blacksmith`
    (repli et clé d'équipe). Emprise, PV, coût et rôle inchangés ; barre de PV relevée de 1,7 à 2,1 (cheminée
    du N10 à 1,91).
  - **Rang N1 → N10 partagé** (portée `run`, `maxUpgradeLevel` 9, `modelLevelFollowsRank`) : un achat fait
    évoluer toutes les Forges, les suivantes naissent au rang acquis. **Tarif** : aucun tarif de Forge fixé depuis
    l'audit ; celui du Camp de mineur repris pour l'essai, **comme demandé** (rang r = 10 × (r − 1) or +
    20 × (r − 1) pierre, 20 s de base), PROVISOIRE.
  - **Vitesse** (**décision d'Antoine**) : +35 % de la vitesse de base par rang après le N1, aux montées de rang
    des bâtiments et à toutes les recherches (Armes forgées, Armures forgées, Entraînement des hommes d'armes,
    Pieux défensifs) ; une seule fois quel que soit le nombre de Forges ; effet à la fin de l'amélioration du
    rang. Nouveau champ `BuildingDef.orderSpeedPerLevel`, `run/orderSpeed.ts` ; la simulation reçoit la durée
    déjà calculée. **Choix d'essai de la passe** (points ouverts de l'audit, **à trancher par Antoine**) :
    durée fixée à la commande (une commande en file garde sa durée) ; la Baliste et la Tour comptent parmi les
    « montées de rang des bâtiments » ; le rang reste acquis sans Forge ; les unités ne sont pas accélérées.
  - **Foyer** : braises et petites flammes sur l'ancre `foyer` de la Forge bâtie, sans lumière (lecture de
    « respecte le foyer » : sur la planche d'Antoine, le brasier brûle ; une lumière par Forge changerait le
    nombre de lumières des shaders éclairés), **à juger par Antoine**.
- **Écurie validée et vitesse de déplacement (29/11, soir ; brief d'Antoine « Intégrer l'Écurie N1 à N10 en survie
  normale »)** :
  - **Modèle** : son fichier `ecurie-niveaux-1-a-10.json` devient `public/batiments/ecurie.json`, octet pour
    octet (version 3, identifiant `ecurie`, type `stables`, 847 pièces, emprise 4 × 4, entrée (0,13 ; 1,914),
    chevaux décoratifs, toiles de faction), déclaré dans `modeles` et `jeu` ; il remplace `blue_stables` (repli et
    clé d'équipe), selon la règle du modèle validé (`CLAUDE.md` §9). Emprise, PV, coût de construction et
    recrutement inchangés ; barre de PV relevée de 2,6 à 3,2 (girouette du N10 à 2,96).
  - **Rang N1 → N10 partagé** (portée `run`, `maxUpgradeLevel` 9, `modelLevelFollowsRank`) : un achat fait évoluer
    toutes les Écuries, les suivantes naissent au rang acquis. **Tarif** : aucun barème N3–N10 fixé dans la copie ;
    le N2 d'avant (20 or + 60 nourriture, 20 s) prolongé linéairement, **comme demandé** (rang r = 20 × (r − 1) or
    + 60 × (r − 1) nourriture), PROVISOIRE.
  - **Vitesse** (**décision d'Antoine**) : +5 % de la vitesse de déplacement de base par rang après le N1, pour
    toutes les unités mobiles du joueur, présentes et futures (Villageois, Paladin, Cavaliers compris) ; facteur
    propre 1 + 0,05 × (rang − 1), une seule fois quel que soit le nombre d'Écuries ; marche seulement (trajets de
    récolte compris), jamais les ennemis ni les durées de récolte, d'attaque ou de recrutement. **Retiré** :
    l'ancien Niv. 2 des Cavaliers (+120 PV, +5 % individuel). Nouveau champ `BuildingDef.moveSpeedPerLevel`,
    `run/moveSpeedBonus.ts`. **Choix de la passe** : le facteur multiplie la vitesse **finale** (pour le Paladin :
    niveau et équipement compris), si bien que chaque unité marche exactement ×1,05 au N2 ; le Héros reçoit le
    facteur déjà résolu (`World.setHeroMoveSpeedFactor`), appliqué par `refreshHeroStats` sans jamais se cumuler.
- **Préchauffage du fantôme de pose (30/11, demande d'Antoine : « on a toujours cette seconde de freeze à la
  première pose »)** : le premier fantôme d'un bâtiment d'atelier compilait sa variante translucide sans brume
  (~1,4 s, défaut antérieur à la passe Écurie). Un fantôme de Maison est préparé derrière l'écran de chargement,
  avec le chantier (`exposeGhostForShaderWarmup`, `main.ts`) ; chargement plus long d'environ 1 s à froid.
- **Rangs de tous les bâtiments (30/11, demande d'Antoine : « un bouton améliorer au niveau 2 doit être disponible
  pour chacun d'entre eux » ; « tous nos bâtiments auront un bouton cliquable avec 10 niveaux d'amélioration »)** :
  - **Décisions d'Antoine** (questions de la passe) : tous les bâtiments gagnent **15 % de PV par rang** ;
    Hôtel de ville : **+10 % de vitesse de recrutement des Villageois et +10 % de vitesse de récupération des
    ressources pour les Villageois** par rang ; Auberge : **+20 % de vitesse de production de toutes les unités** par
    rang ; Maison : +1 place par rang (sa règle du 29/11) ; fiche en **deux sections**, « Amélioration du
    bâtiment » et « Recherches ».
  - **Choix de la passe** (à juger par Antoine, KI-137) : tarifs PROVISOIRES proposés et acceptés sans
    remarque (10 × (r − 1) or + 20 × (r − 1) bois pour la Maison et les murs, pierre pour l'Hôtel de ville,
    30 × (r − 1) nourriture pour l'Auberge) ; un seul rang pour toutes les pièces de mur (porte comprise) ; vitesses
    de recrutement additionnées sur la base, durée fixée à la commande ; « récupération des ressources » lue comme
    le geste de récolte (pas la marche, pas le dépôt) ; +15 % de PV réservés aux rangs de type (la Tour garde son
    niveau propre) ; Caserne, Camp d'archerie et Sanctuaire laissés au N2 (effets N3 → N10 non définis).
  - **Simulation isolée** : elle reçoit des paramètres déjà résolus (`World.setWorkerHarvestSpeedFactor`,
    `setPopulationBonuses`, `setWallHpFactor`, `run/rankEffects.ts`) et les durées de recrutement déjà calculées.
- **Première vague reculée (30/11, demande d'Antoine : « la vague 1 arrive très tôt, ne nous permettant pas de nous
  établir, nous allons reculer son arrivée d'au moins 3 minutes »)** : `SURVIVAL_FIRST_WAVE_DELAY_SECONDS` passe de
  120 à **300 s** (+3 minutes, le minimum demandé) ; les vagues suivantes gardent 90 s après la fin de la précédente.
  **Conséquence de jeu** : 3 minutes de plus pour récolter, construire et explorer avant le premier combat ; la ville
  arrive plus développée face à une vague 1 inchangée. Les vagues naissent sur des cases jamais explorées (G59) : plus
  d'exploration avant la vague 1 les fait naître plus loin. À juger en partie.
- **Barème des rangs, niveau de ville requis, recrutements moins chers (30/11, demandes d'Antoine)** :
  - « Augmenter le coût de chaque amélioration de bâtiment, un départ coûtant 100 et 80 de ressources, puis 220 et 120 ;
    une amélioration ça se mérite » ; « les améliorations à nourriture ne font pas très amélioration de bâtiment :
    bois et pierre » ; « l'amélioration 3 de palissade demande le niveau 3 de la ville ». **Choix d'Antoine** aux
    questions de la passe : la ressource vaut 100 et l'or 80 (Maison N2 : 100 bois + 80 or) ; anciens bâtiments à
    nourriture : 100 bois + 80 pierre, sans or ; progression **linéaire** (+120 et +40 par rang, N10 : 1 060 + 400) ;
    rang N = ville au niveau N.
  - Recrutements : Piquier **50 nourriture + 20 bois** (60 avant), Villageois **40 nourriture** (50 avant).
  - **Conséquences de jeu** : les rangs deviennent un investissement important (le N2 vaut environ dix allers-retours
    de récolte) et attendent les premiers combats (XP de la ville) ; Villageois et Piquiers 20 % moins chers en
    nourriture. Tour, Mine, Baliste et recherches inchangées : **à décider par Antoine** (KI-138).
- **Tour N1 à N10 (30/11, demande d'Antoine)** : « intégrer la Tour comme les autres bâtiments, 10 niveaux ; chaque
  niveau augmente ses dégâts, sa vitesse de tir et le nombre de flèches tirées de 1 (petite salve à terme) ; son
  amélioration procure 2 cases de vision max en plus à chaque bâtiment ». Modèle joint `Tour-N1-N10.json` (1 234 pièces,
  version 3, identifiant `tour`, type `tower`, emprise 2 × 2) installé octet pour octet dans `public/batiments/tour.json`
  et ajouté à `modeles` et `jeu` (règle du modèle validé). **Choix d'Antoine** aux questions de la passe (toutes les
  recommandations) : +5 % de dégâts et +5 % de vitesse de tir par rang ; flèches d'une salve sur des ennemis
  différents ; +2 cases par rang à tous les bâtiments terminés, murs compris ; rangs en pierre + or, rang commun au
  type, rang N = ville au niveau N, +15 % de PV par rang (à la place de +120 PV et +15 dégâts par niveau d'exemplaire).
  **Conséquences de jeu** : la Tour monte fort (N10 : 10 flèches, environ 252 dégâts/s au total contre 12 au N1) et la
  vision des bâtiments lève une grande part du brouillard autour du camp (Maison à 22 cases au N10). Valeurs
  PROVISOIRES, **à juger en partie par Antoine** (KI-139).
- **Mine retirée du jeu (30/11, demande d'Antoine)** : « La mine est toujours visible dans le menu construction. C'est
  un vieux bâtiment qui n'a plus trop de sens aujourd'hui : nous voulons le supprimer définitivement du jeu et retirer
  son bouton dans le menu de construction. » Retirés : la définition, le bouton du menu Construire, la production
  d'or passive (3 à 7 or par minute et par Mine, +2 par niveau), la fiche et l'amélioration. Les cartes qui posaient
  une Mine la perdent au chargement. Gardés : les gisements d'or, le geste de minage, le Camp de mineurs, et les décors
  KayKit « Mine » de l'éditeur (simples décors, **à confirmer par Antoine**). **Conséquence de jeu** : plus aucun revenu
  d'or passif ; l'or vient des gisements récoltés, des barils et de l'or de départ (KI-141).
- **Palissade mise à jour (30/11, modèle d'Antoine)** : « petite mise à jour sur la palissade, visible principalement en
  rang 3 et 4 » ; son `palissade.json` (137 pièces, version 3) remplace l'ancien (136, version 2) octet pour octet :
  écharpe du rang 3 ramenée dans le plan des pieux et deuxième écharpe croisée (`p137`) ; rien d'autre ne change.
  Le même soir (« une toute petite modif des palissades »), son fichier suivant (138 pièces) ajoute `p138`, planche à
  la couleur de faction à 0,8 de haut à travers les pieux dès le rang 1 (cachée par le parement de pierre à partir
  du rang 5), et passe à la couleur de faction la rangée de briques du rang 5 à 0,91 de haut ; les pièces de mur
  prennent la couleur du joueur local (`render/wallModels.ts`, faction par défaut de `buildingKit`).
  Plus tard le même soir (« nouvelle version de la palissade », 21 h 55), son troisième fichier (toujours 138 pièces)
  passe onze pièces de l'écorce au bois brut (pieux 0, 1, 4, 5 et 8 du rang 1, les deux poteaux du rang 2, les deux
  perches hautes et la rehausse 2 du rang 3 : bois brut et écorce alternent désormais), rapproche des pieux la
  traverse extérieure du rang 2 (de 0,126 à 0,1), et descend `p138` de 0,8 à 0,25 de haut, 5 cm vers l'extérieur :
  la planche de faction est cachée par le soubassement de pierre dès le rang 4 (au rang 5 avant). La porte de
  palissade n'a pas changé : ses pieux des rangs 1 et 3 restent en écorce.
- **Nouvel Hôtel de ville (30/11, modèle d'Antoine)** : « voici notre nouvel hôtel de ville ». Son fichier
  `hotel-de-ville-tour-de-guet-N1-N10.json` (3 610 pièces, version 3, même identifiant `hotel-de-ville`) remplace le
  forum en U (255 pièces) octet pour octet (`CLAUDE.md` §9) : halle et tour de guet, de bois au N1 à un donjon
  couronné au N10 (8 de haut). Le **plan au sol est tiré du modèle** au chargement (`config/buildingPlans.ts`) :
  le jeu prend donc aussi ses sept rectangles de collision, son dépôt, l'apparition des recrues et l'entrée, qui
  passent de la cour du forum à un parvis devant la porte ; le feu du camp suit l'ancre `foyer` (avant gauche).
  **Conséquence de jeu** : trajets autour de l'Hôtel de ville et points de dépôt et de sortie différents ;
  mesuré sur une minute au départ (graine 5) : même récolte déposée qu'avec le forum, aucun Villageois dans un
  mur (KI-145).
- **Caserne, Camp d'archerie et Maison mis à jour (30/11, modèles d'Antoine)** : « petite update pour la caserne,
  modif de drapeau », « pareil, petite mise à jour sur le camp d'archerie », « mise à jour de la maison ». Ses trois
  fichiers remplacent les anciens octet pour octet (`CLAUDE.md` §9). **Caserne** (454 → 452 pièces) : fanion de la
  cour (N1) déplacé au coin arrière gauche sur une hampe de 3,5 (1,34 avant), ses deux liens retirés ; enseigne de
  l'instructeur (N9) relevée sur une hampe de 3 (1,6 avant). La Caserne garde en jeu le niveau visuel commun (N1,
  KI-132) : l'enseigne N9 ne se voit qu'avec `niveauBatiments=9` ou dans l'atelier. **Camp d'archerie** (512 pièces) :
  grand cercle de la cible ronde en écorce (bois sombre avant) et rentré de 8 cm dans le paillon, deux bouts de branche
  abaissés de 2 à 3 cm ; le reste n'est qu'un arrondi des cotes au millimètre. **Maison** (307 → 308 pièces, version 2
  → 3) : bannière de faction ajoutée sur le mur gauche (N1) ; sablières, traverses des pignons (N4) et coiffe de la
  cheminée (N5) à la couleur de faction. Les deux hampes de la Caserne descendent sous le sol (pièces centrées) :
  invisible, mais la boîte du modèle, qui place les fumées d'un bâtiment endommagé et la poussière de son
  effondrement (`render/buildingDamageFx.ts`), s'étend de −1,05 à +2,45 au lieu de 0 à 1,6 (non observé).
- **Auberge mise à jour (30/11, modèle d'Antoine)** : « mise à jour de l'auberge ». Son `auberge.json` (351 pièces,
  version 3) remplace l'ancien (344, version 2) octet pour octet. Ajouts : toile de faction sous le tonnelet de
  l'enseigne et rondin de 2 au niveau 1, trois tonneaux au fond à gauche au niveau 3, poutres aux niveaux 6 et 9.
  Changements : dosses du toit du niveau 1 toutes à 1,2 de haut (1,14 à 1,16 avant), mât de l'enseigne de 2 (1,71
  avant, même centre), deux briques du niveau 6 déplacées, cloisons du niveau 7, plancher, balustres et main courante
  du niveau 8, cadre du grenier du niveau 10 en bois clair ou en écorce.
- **Portée 25 et cercle de portée à la pose (30/11, demande d'Antoine)** : « Lorsqu'un bâtiment a une range d'attaque
  comme la tour ou la baliste, il faut afficher avant construction au moment de la pose son radius d'attaque. Au
  passage on passe la tour et la baliste à 25 de portée. » Tour 12 → 25, Baliste 22,6 → 25. **Conséquence de jeu** : la
  Tour couvre presque tout le camp et tire au-delà de sa vision au N1 (18 cases) ; à juger (KI-142).
- **Vagues en file d'attente (30/11, demande d'Antoine)** : « on doit avoir fini la vague pour que la suivante lance son
  compte à rebours ; on peut garder un soldat en vie pour gagner du temps. Nous passons à un système où la vague
  suivante est directement en file d'attente ; on rajoute 20 secondes entre chaque vague. » Lecture retenue : la
  vague suivante part 110 s (90 + 20) après le LANCEMENT de la précédente ; les paliers de talents comptent une vague
  comme passée quand la suivante part (KI-142).
- **XP de la ville au dépôt (30/11, demande d'Antoine)** : « chaque fois qu'un villageois pose 10 de ressource au dépôt,
  la ville prend 1 xp. » Lecture retenue : 1 XP par tranche de 10 unités déposées (le reste est gardé d'un dépôt à
  l'autre), quantité portée avant les bonus de dépôt, toutes ressources, Villageois seulement (pas le Héros).
  **Conséquence de jeu** : l'économie fait monter la ville ; les rangs N2 et suivants arrivent sans combat (KI-143).
- **ESSAI Ferme (30/11)** : idée d'Antoine (« augmenter la taille des maisons pour leur permettre au rang 2 d'acquérir
  une ferme, un champ cultivable ; stock sans limite ; une autre source de nourriture »). Avis donné : une source
  renouvelable manque (baies finies, ROADMAP), mais lier le champ à chaque Maison ferait suivre la nourriture au nombre
  de Maisons (rang commun au type), toucherait son modèle validé et le camp de départ, et un stock sans frein
  supprimerait la tension qui fait sortir du camp. **Recommandation retenue par Antoine** (« Oui fais un premier
  essai ») : bâtiment Ferme à part, débloqué par la Maison N2, champ 3 × 3 payé en bois (60), sans limite mais plus
  lent que les baies (3 s par unité contre 2), 2 Villageois au plus, dépôt à l'Hôtel de ville. Valeurs **à juger en
  partie** (KI-144).
  **Remplacé le même soir par le champ de la Maison, décidé par Antoine** : plus de Ferme au menu Construire ; chaque
  Maison a une parcelle de 4 × 2 derrière elle (zone de pose 4 × 4, maison 2 × 2 devant au centre ; camp de départ
  compris) ; bouton « Cultiver le champ » sur chaque Maison, **60 bois** (« prix du bouton : 60 bois »), quand la
  Maison est au rang N2 ; même source sans limite (2 Villageois, 3 s par unité) ; champ rectangulaire aux fruits
  façon buissons à baies, **premier jet généré** avec les pièces d'atelier (« yes »), à retoucher par Antoine dans
  l'atelier (type « Champ de la Maison ») sans toucher au modèle de la Maison. Choix faits ici, **à juger** : champ
  praticable (récolteurs sur son pourtour), culture immédiate au clic, deux matières ajoutées au kit (« Terre »,
  « Feuillage »), Maisons du camp de départ rapprochées du centre de 2 cases. **Conséquence de jeu** : la nourriture
  suit le nombre de Maisons cultivées (environ 20 à 40 par minute et par champ, trajets compris) ; la ville devient
  plus serrée (zone 4 × 4 par Maison au lieu de 2 × 2).
- **Baliste constructible, défaite à l'Hôtel de ville, aperçu au rang (01/12, demande d'Antoine)** : « je te
  laisse faire le tir brutal de la baliste et réajuster ses dégâts […] la baliste n'est plus notre condition de
  défaite en survie, ce rôle est désormais attribué à l'hôtel de ville. La baliste elle devient un bâtiment
  disponible dans le menu construction […] il faut que la prévisualisation de ce dernier soit raccord avec le
  niveau du bâtiment ». **Décidé par Antoine** (réponses du 01/12) : le camp de départ **garde une Baliste
  déjà bâtie** ; **automatique + reprise en main** (chaque Baliste tire seule ; « Passer en manuel » sur une
  Baliste la fait tirer sur Q, une à la fois) ; prix **deux fois la Tour** (30 or, 20 bois, 50 pierre), ville
  niveau 1, **sans limite** (provisoire). **Fait** : tir brutal (5 s, 60 dégâts, étourdissement 0,5 s + 0,05 s
  par rang, impact visuel), talents retirés et remboursés ; défaite, retour du Héros et marche des vagues vers
  l'Hôtel de ville (la Baliste pour un camp sans Hôtel de ville) ; recharge, cible et engin par Baliste ; rang
  commun. **Choix faits ici, à juger** (KI-149) : secousse de caméra sur les seuls coups de la Baliste reprise
  en main ; Héros de retour au point d'apparition des recrues de la cour ; 12 s de chantier ; plus de tir
  maintenu sur Q. **Aperçu au rang** : la Maison et les autres bâtiments à rang le montraient déjà au rang
  (vérifié en jeu) ; corrigés : vignettes de la palissade et de la porte (figées au N1), Caserne (son modèle en
  dix niveaux suit désormais son rang), vignette et fantôme de la Baliste.
- **Projectiles dans l'éditeur d'équipement (01/12, demande d'Antoine)** : « dans l'éditeur d'équipement rajoute-moi
  une section projectile que je puisse modifier les flèches et projectiles de chaque unité ou bâtiment ». **Décidé
  par Antoine** (réponses du 01/12) : **apparence seulement** ; **flèche réglable** (curseurs, pas de pièces
  d'atelier) ; quatre familles : flèches des Archers, flèches de la Tour, carreau de la Baliste, boules de feu des
  sorts. Circuit des fichiers comme les bâtiments : l'éditeur exporte `projectiles.json`, Antoine l'envoie, il va
  dans `public/`. Choix faits ici, **à juger** : une apparence par famille (tous les Archers, toutes les Tours) ;
  carreau de la Baliste au modèle d'origine par défaut ; flammes tournantes et explosion de la boule de feu non
  réglables (KI-148).
- **Torche à vrai feu dans l'atelier de bâtiments (01/12, demande d'Antoine)** : « sur les palissades nous avons des
  torches avec du vrai feu, donne-moi la possibilité de les placer dans l'éditeur de bâtiments ». Nouveau type de
  pièce **Torche (feu réel)** (famille *Divers*) : le jeu pose à sa place la torche des portes de palissade (flamme
  animée), à la position, à la rotation et à la taille de la pièce, en suivant ses niveaux, en jeu comme dans
  l'atelier. Choix faits ici, **à juger** : **aucune lumière** (comme le foyer de la Forge : une lumière de plus
  recompile les shaders éclairés ; les portes ont un réservoir de quatre lumières partagées) ; la matière n'est pas
  lue ; les torches ne sont pas encore prises en charge dans les pièces de mur (palissade, porte), qui ont leurs
  propres torches.
- **Hôtel de ville en maison forte (04/12, modèle d'Antoine)** : « nouvelle version mise à jour pour l'hôtel de
  ville ». Son fichier `hotel-de-ville-maison-forte-N1-N10.json` (4 421 pièces, version 3, même identifiant
  `hotel-de-ville`) remplace la halle à tour de guet (3 610 pièces) octet pour octet (`CLAUDE.md` §9) : maison forte
  de bois au N1, ailes du greffe (N2) et du conseil (N6), salle haute (N3), soubassement de pierre (N4), oriel (N5),
  tourelle d'escalier (N7), archives (N8), pignon à redents (N9), forteresse du conseil au N10 ; 2,9 de haut au N1 et
  4,4 au N10 (5,1 et 8,0 pour la tour de guet). Le plan au sol suit le modèle (`config/buildingPlans.ts`) : huit
  rectangles de collision au lieu de sept ; entrée, feu, dépôt et apparition des recrues restent sur un parvis devant
  la porte, déplacés de 0,2 à 0,65 case (dépôt). Aucun code changé. **Conséquence de jeu** : trajets autour de l'Hôtel de ville
  et point de dépôt légèrement différents ; la tour ne masque plus le camp derrière elle (KI-150).
  **Mise à jour du même jour** (« voici une version encore un peu mise à jour de l'hôtel de ville ») : son fichier
  `hotel-de-ville.json` (4 415 pièces) remplace le précédent octet pour octet. Les flammes en pièces fixes des deux
  torches du N5 deviennent deux pièces `torche` (vrai feu animé, comme les portes de palissade), avancées sur leurs
  consoles ; les tas de bois et trois étoffes de faction sont déplacés. Emprise, ancres et collisions inchangées : même
  plan au sol. Aucun code changé.
- **Tir de la Baliste plus rapide et plus tendu (04/12, demande d'Antoine)** : « le tir de la baliste n'est pas assez
  brutal et rapide. son projectile doit avoir une courbe plus droite et sa vitesse de projectile doit être bien plus
  rapide. » Valeurs choisies ici, **provisoires** : vitesse du carreau **40 cases/s** (13,5 avant, 18 pour la Tour) et
  hauteur de l'arc **0,6** (3,5 avant ; deux fois celle d'une flèche d'Archer), dans `public/projectiles.json` et
  en valeur d'origine du code. **Conséquence de jeu** : en manuel, une cible qui bouge a moins le temps de sortir du
  rayon d'impact (tir plus facile) ; en automatique, la visée anticipait déjà la cible (KI-151).
- **Cercle de portée à la sélection (04/12, demande d'Antoine)** : « lors de la sélection d'un bâtiment qui a une range
  d'attaque, afficher sa portée lors de la sélection ». Le cercle de la pose (30/11) entoure aussi chaque Tour ou
  Baliste sélectionnée, un par bâtiment pour une sélection au double-clic ; choix faits ici : pas de flash de
  sélection sur ce grand cercle, rien pour une Baliste détruite (KI-152).
- **Six matières de l'Atelier de bâtiments (04/12, demande d'Antoine)** : Or vieilli (`or-vieilli`, #C69B50), Marbre
  blanc (`marbre-blanc`, #DEDCD3), Enduit à la chaux (`enduit-chaux`, #CDBB98), Cuivre patiné (`cuivre-patine`,
  #63877B), Émail bleu nuit (`email-bleu-nuit`, #354869) et Verre grenat (`verre-grenat`, #873D4C), au sélecteur de
  chaque pièce, à la lecture et à l'export JSON, au constructeur partagé par l'atelier et le jeu. **Décidé par
  Antoine** : libellés, identifiants, teintes de base, teintes fixes pour toutes les factions (« Toile de faction »
  reste celle des drapeaux), passe limitée à la palette. Choix faits ici (KI-158) : tons de corps à quelques pour cent
  de la base, arêtes plus claires pour l'or, cuivrées pour le cuivre ; veines du marbre sur les grandes faces des
  poutres et planches seulement ; un ton par facette pour le verre ; aucune brillance propre (un seul matériau à
  couleurs par sommet pour tout le bâtiment) ; format gardé en version 3. Les tirages des matières d'avant ne changent
  pas : empreintes des 16 modèles du dépôt identiques aux dix niveaux, en Bleu et en Rouge.
- **Tour : N10 remplacé (04/12, demande d'Antoine)** : « on met uniquement à jour le N10 de la tour ». Son nouveau
  `tour.json` remplace le précédent : seules les pièces du N10 changent (237 retirées, 142 ajoutées : « chemin de ronde
  à ciel ouvert », parapet en encorbellement, échauguettes d'angle, fanion de faction en coin), N1 à N9, emprise et
  ancres identiques, contrôlé pièce par pièce. Aucun code changé ; départ des flèches du N10 inchangé (chemin de ronde à
  3,51).
- **Tour : mise à jour du N10 (04/12 au soir, demande d'Antoine)** : « petite mise à jour pour le N10 de la tour ». Son
  `tour.json` (1 143 pièces) remplace le précédent octet pour octet : au N10, quatre pinacles en or vieilli (première
  pièce du jeu dans une des six matières) et seize couvertines et linteaux passés de la pierre au fer ; au N9, la pierre
  `n9-baie-0-3-retour-0` est remplacée par `p1140`, au même endroit à 7 mm près. N1 à N8 identiques. Effet de bord
  signalé, non corrigé (son fichier fait foi) : la pierre retirée masquait `n7-merlon-dalle-2-1`, qui revient aux
  N9-N10 (KI-159).
- **Tour : salve étalée, dégâts dégressifs, tir non guidé (04/12 au soir, demande d'Antoine)** : « la tour est
  actuellement trop forte ». Demandé : 0,3 s entre chaque flèche ajoutée par les rangs (« aspect salve, ou même tir avec
  un délai irrégulier »), −25 % de dégâts pour chaque nouvelle flèche par rapport à la précédente, plus de tir
  autoguidé (« une salve qui tire sur une zone et touche ce qu'elle touche », « raté » affiché), projectiles plus
  rapides, vitesse irrégulière. **Choix d'Antoine** aux questions de la passe (toutes les recommandations) : salve
  suivante jamais avant la fin de la précédente, visée anticipée + dispersion, dispersion 0,6 case, 30 cases/s ± 15 %.
  Choix faits ici : délai de 0,2 à 0,4 s au hasard ; dégressivité géométrique (×0,75 par flèche, lecture de « par
  rapport au précédent ») ; une flèche touche au plus un ennemi, celui dont le corps couvre son point d'arrivée.
  **Changement d'équilibrage fort**, signalé : au N10, environ 61 dégâts/s si tout touche, contre 252 (−76 %), puis
  environ 70 % de touches sur une cible seule ; N1 inchangé hors ratés (12/s). PROVISOIRE (KI-160).
- **Tour : archers synchronisés avec le tir (04/12 au soir, demande d'Antoine)** : « mettre au moins un archer dans la
  tour et qui synchronise son animation avec le tir de la tour ». **Choix d'Antoine** aux questions de la passe : 1 à
  4 archers selon le rang (autant que de flèches par salve, 4 au plus, chacun son tour : un archer seul ne peut pas
  suivre une flèche toutes les 0,3 s), flèches qui partent de la main de l'archer. Rendu seulement (aucun changement
  de jeu). Choix faits ici : archers Toon RTS à l'échelle 0,8, postes fixes sur la plateforme, bandage en 0,6 s,
  geste lancé à l'avance d'après les minuteries de la simulation (KI-161).
- **Tour : ronde des archers (05/12, demande d'Antoine)** : « il faudrait quand même que l'archer dans la tour ait une
  petite ronde, pas grand-chose mais juste assez pour que ça donne vie un peu à la garde ». Choix faits ici : tour de
  la plateforme au pas, pauses aux coins regard vers l'extérieur, circuit commun décalé dans le temps (aucun croisement),
  plus large aux N7-N10 ; tir sur place pendant le combat (KI-161).
- **Cycle jour/nuit et lueurs des fenêtres (05/12, demande d'Antoine)** : « une texture lumineuse pour aller derrière
  les fenêtres en mode nuit […] à moins que tu n'aies une autre idée […] sans mettre de plaque sombre le jour » et « un
  mode jour nuit qui alterne toutes les 7 minutes ? Fais une transition, on verra bien ce que ça donne pour le départ ».
  **Choix d'Antoine** : pièce « Lueur de fenêtre (nuit) » invisible le jour ; en attendant qu'il en pose, fonds de
  fenêtre actuels allumés automatiquement (reconnus à leur nom, fichiers inchangés) ; 7 min de jour, 7 min de nuit.
  Choix faits ici : crépuscule et aube de 45 s compris dans les 7 min, partie qui commence de jour, éclairage de
  « Sous-bois de nuit », aucun effet de jeu (KI-163).
- **Portée des tireurs : au plus la vision moins une case (05/12, règle d'Antoine)** : « pour les unités range on veut
  toujours une case de moins que la vision pour portée d'attaque. Je ferai peut-être des exceptions mais te le dirai ».
  **Choix d'Antoine** : un maximum (les tireurs déjà en deçà ne changent pas : Archer et Traqueur 6, Boule de feu 6,
  Baliste 25 pour une vision de 27 dans le camp normal) ; Tour plafonnée à 25 (17 au N1, 25 dès le N5). Le test
  `tour-rangs` vérifie la règle pour toute unité à distance. **Équilibrage** : Tour moins portante du N1 au N4.
- **Tour et camps neutres (05/12)** : la Tour ne vise plus un garde de camp au calme ni un destructible (règle des
  unités) ; trouvé en cherchant pourquoi l'archer d'une Tour N1 ne faisait pas sa ronde.
- **Orientation des bâtiments à la pose (05/12, demande d'Antoine, son choix parmi trois propositions)** : écart au
  hasard de −30° à +30° par pas de 15°, R toujours disponible ; `?pose=droite` le coupe.
- **Cinq Villageois au départ (05/12, demande d'Antoine)** : deux avant ; camp « village » de la partie normale.
  **Équilibrage** : démarrage économique nettement plus rapide.
- **Ralliement (05/12, demande d'Antoine)** : l'anneau du drapeau clignote à la pose.
- **Niveau de la ville plafonné à 10, Héros compris (05/12, décision d'Antoine)** : « j'ai réussi à passer mon hôtel de
  ville niveau 11 ce qui n'est pas normal. Ce niveau est lié à l'hôtel de ville qui ne peut pas aller plus que niveau
  10 ». Tranche KI-153 (2). **Choix d'Antoine** à la question de la passe : les Héros, qui ont le niveau de la ville
  (G63), s'arrêtent aussi au niveau 10 (proposé : qu'ils continuent seuls au-delà). `HERO_MAX_LEVEL` passe de 100 à
  10 ; l'XP continue de s'accumuler sans effet (encart « N XP (niveau max) »). **Équilibrage** : les Héros perdent tous
  les gains des niveaux 11 à 100 (+100 PV et +2,5 dégâts par niveau du 11 au 25, etc.) ; un Héros de fin de partie
  reste à 2 340 PV et 65 dégâts (niveau 10) hors équipement. Remplace la décision du 02/11 (« une progression quasi
  sans fin »).
- **Tour : archers étalés sur les rangs, deux étages aux N9-N10 (05/12, demandes d'Antoine)** : « Dans les tours vers le
  niveau 7 il y a 4 archers [...] ils n'ont plus la place de bouger. Cap cela à trois archers par tour. Et à la limite
  rajoute ces archers de façon plus étalée sur les niveaux », puis « à partir du niveau 9 de la tour tu peux mettre deux
  archers au premier étage et deux archers au second, actuellement les 4 sont au second ». Choix faits ici : 1 archer du
  N1 au N3, 2 du N4 au N6, 3 aux N7-N8 (le troisième arrive avec la terrasse, plus grande), 4 aux N9-N10 répartis 2 en
  haut et 2 dans la salle à baies (un sur deux dans l'ordre de tir) ; au premier étage, ronde d'une baie à l'autre,
  arrêt face à l'ouverture. Rendu seulement (KI-165).
- **Production passive des bâtiments militaires (05/12, demande d'Antoine)** : « tout bâtiment militaire de production
  produira par exemple 1 archer niveau 1 par minute passivement. Puis 2 par minute niveau 2 etc... Si le bâtiment
  produit plusieurs types d'unités fais un mix. Les améliorations de vitesse de production [...] s'appliquent à ce
  nouveau passif. Nous allons redynamiser les unités militaires actuellement trop peu présentes. » **Choix d'Antoine**
  aux questions de la passe, tous recommandés :
  - rangs N10 pour la Caserne, le Camp d'archerie et l'École de magie (N2 avant), bonus des unités du N2 seulement ;
  - passif gratuit, en pause quand la population est pleine ;
  - la vitesse de recrutement de l'Auberge accélère le passif (il n'y a pas d'« armurerie » dans le jeu) ;
  - clic sur un compteur : sélectionner une unité au hasard et centrer la caméra.

  Choix faits ici : recrutements commandés prioritaires sur le passif ; un compteur par bâtiment ; compteurs dans la
  ligne économique (un bloc sous elle chevauchait la fiche). **Équilibrage** : beaucoup plus d'unités militaires,
  gratuites ; la population devient le frein (KI-166).
- **Un seul Héros (05/12, décision d'Antoine)** : « on va limiter le nombre de héros à un ». Tranche la question
  Ouverte de G63 (unicité des Héros). Choix faits ici : comptent le Héros debout, à terre (il reviendra) et en file
  de n'importe quelle Auberge ; refus sans débit, bouton grisé avec sa raison ; l'outil de test et les scénarios de
  l'éditeur n'y sont pas soumis (l'interface à plusieurs Héros reste en place). **Équilibrage** : plus de deuxième
  Paladin (KI-176).
- **Minimap validée dans la survie (05/12, demande d'Antoine)** : patch `02-minimap` adapté, sans le Moulin (pas
  encore intégré : son symbole est réservé). Ses consignes : pas de flèches de courant ; rives, gués et cascade
  lisibles ; carte sobre à la vue de départ ; aux deux paliers rapprochés, symboles dans l'emprise orientée des
  bâtiments alliés dès que la place le permet (épées croisées pour l'armée, bouclier pour la défense, ailes pour le
  Moulin) ; brouillard, alertes et clic respectés. Choix fait ici : les symboles des bâtiments du village prévus par
  le patch (maison, enclume, rondins, pioche) ne sont pas repris, la consigne n'en citant que trois (KI-177).
- **Barbares : un niveau toutes les trois vagues (05/12, décision d'Antoine)** : « les barbares prennent un niveau à
  chaque vague, ce qui est trop rapide ; fais-leur prendre un niveau général toutes les trois vagues ». Le code leur en
  donnait un toutes les deux vagues (`floor(v / 2)`) ; désormais `floor((v − 1) / 3)` : niveau 0 aux vagues 1 à 3,
  niveau 1 aux vagues 4 à 6. Barème par niveau inchangé (+24 PV, +8 dégâts tous les 3 niveaux, donc toutes les neuf
  vagues). **Équilibrage** : vague 30 au niveau 9 au lieu de 15 (+216 PV au lieu de +360, +24 dégâts au lieu de +40)
  (KI-173).
- **Chênes de lisière dans le jeu (05/12, décision d'Antoine après l'essai jouable)** : « ça rend super bien, on garde
  les chênes en grand ; tu peux remplacer les arbres ». Ses cinq chênes remplacent le rendu de tous les arbres, taille
  « Grands » (0,75), composition de l'essai (penchés en lisière, jeunes dans les trouées, vieux creux et frappés rares,
  ceux-ci en lisière ouverte vers la caméra). `?arbres=anciens` garde les modèles d'avant pour comparer. Coût
  d'affichage nettement plus élevé (KI-170).
- **450 bois par arbre (05/12, décision d'Antoine)** : « maintenant que nos arbres sont plus grands, cela fait sens de
  leur donner plus de ressources par arbre » (250 avant, G72). **Équilibrage** : +80 % de bois par arbre, moins de
  trajets entre arbres.
- **Camp de départ : 3 arbres, sans palissade (05/12, décisions d'Antoine)** : « réduire le nombre d'arbres dans la base
  du joueur à 3 pour l'instant, ils se rentrent trop dedans » (7 avant, camp `village` de la partie normale ; les
  autres presets gardent les leurs) et « retirer les palissades autour de notre base ; on garde cependant la même ligne
  de vision de départ ». Choix faits ici : arbres espacés de 4 à 6,7 cases ; l'enceinte n'est plus posée pour aucun
  preset (`STARTING_BASE_WALLS_BUILT`), son tracé reste (chemins, air clair sans brume, zone réservée) ; la vision de
  départ ne dépendait pas des murs. **Équilibrage** : plus aucun mur au départ, les vagues entrent dans le camp sans
  brèche à ouvrir ; bois de départ à engager si le joueur veut des murs (KI-171).
- **Départ varié selon la graine (05/12, décision d'Antoine)** : « on spawn toujours dans cette petite clairière avec le
  même sol ». Règle vérifiée : camp toujours au centre du monde, et la transition plaçait la clairière pure au centre
  pour toute graine. **Choix d'Antoine** parmi trois propositions (décaler les biomes, un biome par partie, camp
  ailleurs) : décaler et tourner les biomes par graine. Choix faits ici : un tiers des graines en lisière de forêt, un
  tiers en clairière, un tiers au bord de la plaine sèche ; les trois biomes restent dans chaque monde (KI-172).
- **Premiers rangs à moitié prix (05/12, décision d'Antoine)** : « réduire le coût des améliorations de chaque bâtiment
  jusqu'au niveau 3, il faut que ce soit plus simple sur les premiers niveaux ». **Choix d'Antoine** : moitié prix
  (proposés aussi : un tiers en moins, -70 %). N2 50 + 40, N3 110 + 60, N4 et au-delà inchangés, Baliste comprise.
  **Équilibrage** : 160 + 100 de moins pour atteindre le N3.
- **Débris des bâtiments détruits (05/12, demande d'Antoine)** : « quand un bâtiment est détruit qu'il laisse au moins
  pendant un temps derrière lui des débris, voire tout le temps jusqu'à reconstruction par-dessus ». **Choix d'Antoine**
  aux questions de la passe, tous deux recommandés : débris **jusqu'à reconstruction** (ni effacement avec le temps,
  ni blocage) et faits de **ses propres pièces** (plutôt qu'un tas commun ou une base en ruine). Choix faits ici :
  souches de poteaux et fondations laissées en place, reste du tas couché dans l'emprise, 4,5 pièces par case, bois
  noirci ; une construction n'efface que les pièces sous son emprise ; un chantier détruit ne laisse rien ; tas commun
  pour les bâtiments sans modèle d'atelier. Rendu seulement (KI-169). **Fumée et sol brûlé** (même jour, demande
  d'Antoine : « un petit peu de fumée qui sort des débris, un truc très léger à deux trois endroits sur le débris.
  Rajoute également en dessous une petite couche sombre pour simuler un peu l'incendie ») : choix faits ici, à juger,
  fumée tant que le tas est là, 1 filet pour une pièce de mur, 2 ou 3 pour un bâtiment, tache de suie un peu plus
  large que l'emprise (KI-174).
- **File de production à 10 commandes, affichage compact (05/12, demande d'Antoine)** : « on va augmenter la file
  possible de création d'unités à 10 au lieu de 5. Et faire un nouvel affichage pour la file de production moins
  envahissant dans la sélection du bâtiment ». `PRODUCTION_QUEUE_MAX` passe de 5 à 10 (remplace le « 5 commandes »
  validé en G21). Choix faits ici : commande en cours sur une ligne (vignette, nom, barre, croix), suivantes en
  vignettes numérotées de 28 px sur une rangée (les neuf tiennent dans la fiche), remplissage « N/10 » à droite du
  titre, croix rouge au survol ; une file pleine passe d'une dizaine de lignes à environ 100 px. **Équilibrage** : on
  peut payer d'avance jusqu'à 10 recrues par bâtiment (KI-168).
- **Nova de montée de niveau de l'Hôtel de ville (05/12, demande d'Antoine)** : « il faut que la nova recouvre
  complètement le bâtiment et que les nouveaux effets visuels n'apparaissent que lorsque la nova s'estompe ». Choix faits
  ici : boule opaque blanc chaud ajustée au modèle, changement de modèle sous elle, onde et colonne au début du fondu,
  1,5 s en tout. Rendu seulement (KI-167).
- **Menu Construire en trois groupes (04/12, demande d'Antoine)** : les 14 cartes en « Village & économie » (Maison,
  Forge / Scierie, Camp de mineur), « Armée » (Caserne, Camp d'archerie, Écurie / Auberge, École de magie, Église) et
  « Défense » (Palissade, Porte de palissade / Tour, Baliste), deux rangées de sept sur ordinateur, groupes qui passent
  à la ligne avec leur titre sur un écran étroit ; titre « Bâtiments » retiré ; noms sur deux lignes, coûts au bas
  des cartes ; un clic lance la pose, y compris en pleine vague. **Décidé par Antoine** (ordre exact et groupes).
  Choix faits ici (KI-157) : cartes mises à jour sur place au lieu d'un panneau reconstruit à chaque changement de
  stock (cause des clics perdus) ; un bâtiment futur absent des groupes irait dans un groupe « Autres » ; nom
  « Camp de mineur » gardé tel qu'affiché (Antoine écrit « Camp de mineurs », le nom du modèle).
- **Église et École de magie (04/12, demande d'Antoine)** : « Voici la mise à jour de l'église avec ses dix niveaux,
  intègre-la à notre jeu », puis « la nouvelle école de magie est prête également, elle vient remplacer le sanctuaire
  mais avec les mêmes effets et amélioration ». **Décidé par Antoine** (questions de la passe) : l'Église reçoit les
  **rangs N1 à N10** avec seulement **+15 % de PV par rang** (règle commune des rangs ; aucun effet de soutien propre
  pour l'instant), son modèle suit le rang ; le Sanctuaire est **renommé « École de magie »** dans le jeu (identifiant
  `shrine` inchangé). Choix faits ici (KI-156) : barème des rangs bois + pierre pour l'Église (celui du Sanctuaire et
  de l'Écurie) ; l'École suit son rang plafonné au N2, comme la Caserne (ses N3 à N10 ne se voient pas en partie) ;
  Oracle, Vengeur et Mage sortent par l'entrée des modèles. **Conséquence de jeu** : l'Église devient améliorable
  (PV jusqu'à ×2,35 au N10, contre bois et pierre).
- **Montée de niveau bien visible (04/12, demande d'Antoine)** : « Il faut rajouter un effet plus visuel lors du
  passage de niveau. Il faut que le joueur le sache. » Choix faits ici, **à juger** (KI-155) : bannière au centre haut
  de l'écran (~3,6 s, niveau en grand et ce que le niveau apporte) qui remplace l'annonce du bandeau de vague, et
  l'effet de montée de niveau des Héros en grand sur l'Hôtel de ville ; ni son (moteur audio déconnecté), ni pause,
  ni mouvement de caméra.
- **Bancs de poissons (04/12, demande d'Antoine)** : « je te laisse avancer sur une nouvelle façon de farm de la
  nourriture, les bancs de poissons. Ils spawn dans les rivières soit près du bord pour que les villageois les
  ramassent soit prochainement les navires. Donc au centre de la rivière. » **Décidé** : bancs de poissons dans les
  rivières, de rive (Villageois) ou du centre (futurs navires). Choix faits ici, **à juger** (KI-154) : bancs posés à
  la génération (pas d'apparition en cours de partie), rivières seulement, 500 nourriture à 2,5 s par unité, un banc
  tous les ~14 cases, 60 % de rive, finis sans réapparition, geste de cueillette, rendu procédural.
- **Tuiles de l'Hôtel de ville en écorce (04/12, demande d'Antoine)** : « passe les tuiles du toit de l'hôtel de ville
  en matière écorce ». Ses 1 285 tuiles (tavillons, bardeaux des tours et rives, pans `toit-bardeaux`) passent de
  « bois » à « écorce », seule cette matière change dans son modèle ; la charpente reste en bois (choix fait ici).
- **Hôtel de ville au niveau de la ville (04/12, décision d'Antoine)** : « On va se baser désormais sur l'expérience de
  la ville pour monter notre hôtel de ville, il n'y aura plus de bouton amélioration pour l'hôtel de ville. Désormais
  le niveau de ville fait augmenter naturellement notre hôtel de ville, seuls les autres bâtiments ont un bouton
  améliorable. L'hôtel de ville est la seule exception. Ce choix est fait pour visualiser notre niveau de ville plus
  facilement. » Puis : « Il faut également renommer cet encart : hôtel de ville » (l'encart « Ville · Niv. N »).
  **Décidé** : rang de l'Hôtel de ville = niveau de la ville, sans coût ; encart « Hôtel de ville · Niv. N ». Choix
  faits ici (KI-153) : plafond N10, gratuit et immédiat, mêmes effets qu'un rang acheté ; texte de montée et annonce
  renommés avec l'encart ; encart élargi.
- **Baliste « tir brutal » en dix niveaux (30/11, demande d'Antoine)** : « On va refaire la baliste exclusivement
  ensemble. On garde le modèle […] de la baliste, […] une baliste qui commence au sol sur pilotis et qui finit en haut
  d'une tour […] une cadence de tir réduite mais un tir avec beaucoup d'impact qui va infliger de gros dégâts à une
  cible. Un tir brutal », puis « fais comme pour les autres bâtiments : génère les dix niveaux de la baliste ».
  **Décidé par Antoine** (réponses du 30/11) :
  - rangs N1 à N10 comme les autres bâtiments, le modèle suit le rang ; rang N exige la ville au niveau N ;
  - tir de base : un tir toutes les 5 s, 60 dégâts ;
  - impact : gros effet visuel et étourdissement de la cible (0,5 s), sans recul ;
  - talents « Tir rapide » et « Mitraillette » retirés (points rendus) ;
  - par rang : +10 % de dégâts et +0,05 s d'étourdissement (N10 : 114 dégâts, 0,95 s), en plus des +15 % de PV de
    tous les bâtiments à rang ;
  - prix en pierre et en or (barème des rangs).
  **Fait** : le modèle des dix niveaux, **validé par Antoine** le même soir (« pour la baliste c'est validé, on la
  passe en mode survie ») et passé en survie normale (`index.json`, `jeu`) : il remplace l'ancienne tour achetée, au
  N1 tant que les rangs n'existent pas (KI-146). **Conséquence visible** : au départ, la Baliste est une plate-forme
  sur pilotis (engin à 0,96 de haut) au lieu d'une tour de pierre (engin à 3,04). **Fait aussi** (même soir, « tu peux
  ajouter son bouton d'amélioration et ses différents visuels ») : les **rangs N1 → N10** remplacent l'ancienne
  amélioration (Niv. 5 au plus) : barème des rangs en pierre + or, rang N = ville au niveau N, +10 % de dégâts et +15 %
  de PV par rang, modèle qui suit le rang (KI-147). **Fait le 2026-12-01** : le tir brutal (cadence 5 s et 60
  dégâts, étourdissement dans la simulation et +0,05 s par rang, effet d'impact, retrait des talents). **Conséquence de jeu attendue** : la Baliste passe d'environ 24 dégâts toutes les 2,3 s
  (≈ 10 par seconde) à 60 toutes les 5 s (12 par seconde au N1) ; elle cesse de nettoyer les petits groupes et
  devient une arme contre les grosses cibles.

### G84 — Chantier graphique du 2026-11-25 au 2026-11-27, intégré dans le jeu le 2026-11-27

- **Statut** : **intégration décidée par Antoine** (2026-11-27, passe autonome de nuit : « intégrer le chantier
  graphique G84 dans le jeu »). La recherche s'était faite hors du dépôt (copie de recherche, builds d'essai 4191 à
  4198 servis à part, dossier `../arrow-tactics-sauvegardes/`). Base de l'intégration : le préréglage « Référence » du
  build 4197 et le patch d'intégration du build 4198 (écrit par un autre assistant ; appliqué une seule fois, puis
  repris : voir « Chemins » et « Corrections de l'intégration »).
- **Ce qu'une partie ordinaire joue désormais** (adresse sans `essai`, `monde` ni `hauteur` ; graine et biome
  restent ceux de l'adresse ou du tirage) :
  - **monde de référence** (`config/essaiMonde.ts`, `MONDE_REFERENCE`) : relief d'essai (collines lisses ou montagne à
    grands escarpements selon la graine, grandes parois rehaussées, tracé continu des parois), **grand camp** avec sa
    **place du village**, **transitions de biomes**, **site de cascade** ;
  - **hauteur du relief × 2,2** (`config/terrainElevation.ts`, constante ; géométrie seulement) ;
  - **préréglage de rendu « Référence »** (`render/essaiG84.ts`, `ESSAI_REFERENCE`) : eau calme, courant des rivières
    en sens commun, clapotis des lacs, jonction rivière–lac, berges, gués, remous et sillages ; sols, roche, ancrage ;
    herbe × 10 (semis optimisé) ; arbres témoins ; feu (flammes, braises, lumière) ; palissades en rondins, pieux
    inclinés et croisés ; traces de pas (sable ; neige seulement à l'essai) ; chemins du jeu ; écume de la cascade
    bornée à l'eau.
- **Anciennes variantes** : gardées dans l'historique d'essai. `?essai` ouvre le panneau de comparaison
  (`ui/trialPanel.ts`) ; `?essai=tout` : la référence avec le panneau ; `?essai` seul : témoin G83 ; `?essai=finition`,
  `monde`, `raccords`, `suite`, `g84` : préréglages des builds 4196 à 4191. `?monde=` (vide) : le monde d'avant (camp
  standard de 36 pièces, relief du jeu, un seul biome), avec le rendu intégré ; `?hauteur=1` ou `1.5` : anciennes
  amplitudes. La neige complète et les variantes écartées (arbres « Étages » et « Détails », densités d'herbe autres que
  × 10) restent des essais.
- **Chemins** (direction donnée par Antoine sur des maquettes ; trois reprises le 2026-11-27 : au matin sur sa
  capture du build 4199 ; l'après-midi sur une **maquette construite sur sa capture du build 4200**, « quelque chose
  de plus proche de ça » ; le soir, « aller plus loin » vers cette maquette, avec la teinte « moins orangée » qu'il a
  retenue sur une portion du chemin sud) : terre battue d'**une seule teinte, fixe**, brun beige (158, 126, 89 à
  l'écran au cœur d'un chemin, sans brume : **choisie par Antoine** le 2026-11-27), la même partout ; sa clarté est
  celle de la terre mate du lieu, ramenée aux trois quarts vers une clarté de référence ; **cœur clair et flancs
  sombres** : du cœur vers le bord, sur 0,7 case, la terre s'assombrit jusqu'à un **liseré brun** au ras de l'herbe,
  et l'herbe elle-même s'assombrit sur un quart de case ; **contour presque lisse** (ondulation du bord divisée par
  deux ; lobes des « bords vivants » gardés à 30 % et remplacés par une avancée constante de 0,085 case : largeur
  moyenne inchangée ; débord et marque sombre de l'« usure liée aux lieux » retirés sur ces chemins) : contours
  **appréciés par Antoine** sur le build 4201, inchangés depuis ; **lignes de passage** (reprise du soir, d'après
  les gros plans de la maquette) : de fins sillons le long d'un chemin, à 0,32 et 0,56 case de chaque bord, creux
  sombre et bourrelet clair ; chacun a sa force propre, qui change en deux ou trois cases (interruptions ; les deux
  côtés d'un chemin ne portent pas les mêmes ; le second sillon manque plus d'une fois sur deux), sa profondeur
  dérive et ondule ; le long des chemins seulement (ni sur la place ni sur les abords des bâtiments). **À CONFIRMER
  PAR ANTOINE** : ce sont des traces en long, alors qu'il avait écarté « trace de roue et double sillon » avant de
  donner pour cible une maquette qui en porte. Réglage au panneau d'essai (`?essai=tout`, « Comparaisons
  ouvertes », « Chemins : lignes de passage » : Sans, **Légères** (référence), Marquées ; état `cheminLignes`,
  `render/essaiG84.ts`). **Marbrure** douce de la terre, de près seulement (elle s'efface au dézoom) ; grain fin de
  près seulement ; quelques **mottes**
  de terre à contour net et **petits cailloux** gris chaud ou beige à demi enfouis, seuls, par deux ou par trois
  (inchangés) ; **touffes de bord** : de loin en loin, une petite touffe (un tiers de case, faite des brins
  ordinaires de la prairie, à leur teinte) pousse au ras du bord, dans le liseré (ombre de contact) ; entre deux
  touffes (2,1 cases au moins) le bord reste net ; aucune sur les lieux de passage (seuils des bâtiments, bouts des
  chemins, portes) ni près du feu. De nuit (`ambiance=sousbois-nuit`) : la même terre.
  **Constat de la reprise du soir** : la teinte retenue par Antoine venait d'un effet non voulu. La « plaine
  minérale » (sols d'essai, prévue pour les sols sableux des biomes arides, `render/essaiSols.ts`) reconnaît le
  sable à sa couleur, et l'ocre des chemins passait ce test : elle recouvrait la terre des chemins par plaques de
  plusieurs cases (teinte et grain d'une autre matière, à la même clarté, jusqu'à 85 %). D'où, depuis l'intégration,
  des portions de chemin beiges et tachetées parmi des chemins orange, et une teinte de chemin que les réglages ne
  commandaient qu'à moitié. **Corrigé** : la terre dessinée par le champ des chemins n'est plus traitée comme un sol
  sableux ; la teinte retenue est posée partout par le shader de la terre ; le grain tacheté et ses points bleutés
  ne sont pas repris (à dire si Antoine y tenait).
  **Écartés** : ornières régulières et anneaux autour du feu (build 4198), pavage et pointillés clairs (galets
  plats de la texture `terre-mate`), relief « moutonné » de la première passe, plages d'herbe sous les touffes de
  bord, mottes plates cernées d'ombre ; **de la passe du matin** : plages de deux tons (tassées ou à grain fin :
  lues comme des taches à la vue d'ensemble), grandes rosettes d'herbe claire avancées sur la terre (lues comme des
  taches jaunes), puis la rosette elle-même, même petite (ses feuilles couchées remplissaient un pixel entier au
  dézoom et y scintillaient quand la vue glisse, là où les brins dressés de l'herbe restent plus fins que le
  pixel), arrondi plus large des jonctions (essayé : jonctions pâteuses) ; **de la passe de l'après-midi** : teinte
  ocre orangée tirée de la texture de terre (Antoine préfère le brun beige), traînées larges et floues (remplacées
  par les lignes) ; **de la passe du soir** : bord de terre plus net (essayé, retiré : les contours du 4201 sont
  gardés tels quels), lisière d'herbe jaunie (sans effet visible), lignes continues et larges (essayées : deux
  rails trop nets vus de près), terre tout à fait lisse (lue comme une matière plastique au zoom avant maximal). **Reviennent sur des choix validés, à confirmer
  par Antoine** : « Bords vivants » et « Usure liée aux lieux » (validés sur le build 4193) ne marquent presque
  plus les chemins du camp ; ils restent entiers au panneau d'essai pour la terre des cartes fixes, et « Bords
  vivants » y commande toujours l'avancée de la terre. **Non changés, questions ouvertes** : la place en disque de
  3,6 cases de rayon autour du feu et les abords larges des bâtiments (la maquette dessine un carrefour évasé,
  traversé par les lignes, et des abords serrés) ; l'herbe (plus claire et plus unie dans la maquette) ; la
  **brume** dans le camp, premier écart avec la maquette (KI-122 ; tranchée le 2026-11-28 : voir « Air clair dans
  l'enceinte » ci-dessous). **Correction de la première passe** : ses
  « petites touffes qui avancent » étaient semées mais jamais affichées (le shader des touffes replie tout brin
  planté dans la terre des bords vivants) ; les touffes de bord ont leur propre maillage et leur propre matériau.
  Valeurs **PROVISOIRES**, **à juger par Antoine** sur l'avant / après
  (`../arrow-tactics-sauvegardes/G84-chemins-lignes/` ; version de l'après-midi, **gardée à sa demande** :
  `G84-chemins-maquette/` ; passe du matin : `G84-chemins/`). Purement visuel : grille, largeur praticable, entrées
  et minimap inchangées (`render/pathMask.ts`, `render/groundLook.ts`, `render/essaiSols.ts`,
  `render/grassTufts.ts`, `render/essaiTouffes.ts`, `data/villagePaths.ts`).
- **Air clair dans l'enceinte (2026-11-28, décision d'Antoine ; KI-122 tranchée)** : à l'intérieur de l'enceinte du
  camp de départ, **aucune brume visuelle**, jusque sur les toits et au pied des palissades : ni brume au sol (A5), ni
  nappes aériennes (A6), ni brume de distance (`THREE.Fog`), même quand une nappe extérieure passe devant le camp à
  l'écran. Dehors, une **courte bande d'air clair** le long du rempart (1,6 case depuis la ligne du mur, ± 0,3), puis
  la brume **revient progressivement** jusqu'à sa densité habituelle (retour sur 6 cases, ± 1,2 : densité retrouvée
  entre 7 et 9 cases du mur). La limite suit le **tracé de l'enceinte** (distance signée à ses lignes de mur, portes
  comprises), jamais un cercle ; un bruit lent décale un peu le début et la fin du retour. Technique : une « brume
  admise » par point du sol, calculée une fois par plateau (`render/mistClearance.ts`, `enclosureMistKeep`) et rangée
  dans le canal libre (A) de la carte de contact (`render/contactMap.ts`) ; chaque matériau éclairé la lit à sa propre
  position (brume au sol, brume de distance), la passe des nappes à la position de la **surface vue** par le pixel
  (`render/mistClouds.ts`) ; aucune texture de plus dans les matériaux (15 unités au plus, nuit comprise). **Règles du
  brouillard de guerre inchangées** : grille, vision, exploration et assombrissement ne la lisent jamais ; les nappes
  ne lui obéissent que sur le terrain connu. **Éclairage inchangé** (soleil, feu, torches) ; seul effet visible : le
  halo chaud que le feu et les torches donnaient à la brume disparaît là où il n'y a plus de brume (la lumière au sol
  reste, et la brume qui reprend au-delà des portes reste teintée par les torches). **Revient sur une décision** :
  la poche claire du camp retirée le 2026-11-08 (A6), cette fois à la demande d'Antoine, sur le tracé du mur et
  jusqu'à zéro. Fixe pour la partie : une pièce de mur détruite ou un mur construit ailleurs ne la change pas.
  Valeurs **PROVISOIRES, à juger par Antoine**. Mesures (graine 5, prairie, dézoom maximal, instant de sa capture du
  2026-11-27 à 14:18) : dans l'enceinte, l'image est celle du rendu sans aucune brume (99,9 % des pixels à 1 niveau
  près) ; au-delà du retour, celle d'avant (écart maximal 1 niveau) ; la vue de gauche de sa capture du 2026-11-28
  (rendu sans brume) diffère de l'après de 3,4 niveaux en moyenne dans l'enceinte, autant que le rendu sans brume
  calculé ici (vent, unités et interface à un autre instant), sans écart d'ensemble du haut au bas du camp (± 0,5
  niveau). Temps de la carte graphique par image inchangé à la précision de la mesure (deux passes alternées sur
  les sources d'avant et d'après : 5,54 → 5,50 ms au dézoom maximal, 5,75 → 5,78 ms au zoom habituel, 5,81 → 5,63 ms
  sur la place vue de près). Avant / après et passage filmé devant la porte sud :
  `../arrow-tactics-sauvegardes/G84-brume-camp/`.
- **Couronne devinée au lancement (2026-11-28, demande d'Antoine ; option « couronne visuelle » choisie par lui)** :
  autour du même centre de camp, quatre zones dès le lancement : camp à l'air clair, abords visibles où la brume
  revient, couronne sombre où l'on devine le terrain, noir. Avant, la couronne n'existait qu'au sud (environ 6 cases)
  et à peine sur les côtés : au nord, la vision du camp (Baliste et Hôtel de ville, + 6 cases) porte à 36 cases, plus
  loin que le disque exploré du lancement (31). Le brouillard du **rendu** affiche désormais comme connu un disque de
  31 + 12 = **43 cases** (`render/fogOfWar.ts`, `showDisc`, `FOG_GUESSED_EXTRA`) : même aspect qu'une zone explorée
  hors vision (assombrie, brume forte, décor visible), couronne d'au moins 6,5 cases au nord. **Pour le jeu, la bande
  ajoutée reste inexplorée** : vision, détection des ennemis (un ennemi posé dans la bande reste invisible),
  découverte des camps (les deux premiers camps de pillards, générés entre 37 et 44 cases, ne sont pas découverts),
  ressources, coffres, barils, minimap et apparition des vagues inchangés. Choix fait avec Antoine contre une vraie
  exploration à 43 cases, qui aurait découvert ces deux camps dès le lancement. Conséquence : à la caméra du
  lancement, le noir est hors de l'écran ; au dézoom maximal, il n'apparaît qu'aux coins. Valeur **PROVISOIRE**.
  Avant / après : `../arrow-tactics-sauvegardes/G84-couronne/`.
- **Cascade** : l'écume du pied (bouillon, rides, flocons) est dessinée par l'eau elle-même, donc bornée à chaque
  instant par le contour de l'eau visible ; brume ramenée à la largeur de la nappe ; bas de la nappe effrangé. L'écume
  d'avant (nappe à plat qui débordait sur la berge et la roche) reste à l'historique (état `cascadeEcume`).
- **Laissés inchangés à la demande d'Antoine (décisions séparées, ouvertes)** : portée des Pieux défensifs (**0,78**
  case en partie ordinaire ; 1,1 seulement sous `?essai`, avec les pieux inclinés) ; profondeur des gués ; tracé des
  rivières près des parois.
- **Corrections de l'intégration** (écarts du patch 4198 avec la référence validée) : niveau maximal du relief
  (`TERRAIN_LEVEL_MAX` passe de 3 à 6, constante : la teinte des hauts plateaux redevient celle du 4197) ; liens de
  partie (le monde de référence s'écrit sans `monde`, le monde d'avant avec `monde=`) ; dalles des gués masquées par
  les pierres du gué non comptées parmi les décors cachés (aperçu de l'éditeur).
- **Conséquences de jeu, À JUGER** (elles viennent avec le grand camp et le relief ; rien n'a été rééquilibré) :
  - enceinte de **60 pièces** (36 avant), rayon 21 cases (15 avant) : périmètre et distances de défense plus grands ;
  - **Baliste** : portée inchangée (22,6 cases) ; depuis sa place, deux portes sur quatre sont hors de portée
    (26,5 et 30,9 cases) : `KNOWN_ISSUES.md` KI-113 ;
  - **vision** de la Baliste et de l'Hôtel de ville : + 6 cases (croissance du rayon de l'enceinte, `data/vision.ts`
    `setCampVisionBonus`), disque exploré au départ agrandi d'autant ;
  - relief (collines, escarpements, cascade) : trajets et goulets différents ; berges étroites au pied de certaines
    parois (KI-114) ;
  - **biome choisi ignoré par les transitions** : avec l'option `biomes` du monde de référence, toute carte est
    forêt → clairière → plaine sèche, quel que soit `?biome=` (KI-115) : à trancher.
- **Coût mesuré** (2026-11-27, protocole `tests/perf/`, `comparer.cjs`, builds de production, monde × 20, graine 12345,
  3 passages par variante, Edge au premier plan ; le Chrome d'Antoine occupait environ 20 % du moteur 3D pendant toutes
  les sessions) : caméra fixe sur le village, **147,1 → 131,6 images/s** (intervalle médian 6,4 → 7,6 ms, p95 9,0 → 9,4) ;
  défilement par le bord, 132,5 → 123,6 images/s (6,6 → 7,4 ms, p95 12,3 → 12,7) ; aucune image de plus de 50 ms ;
  566 000 → 3 159 000 triangles (herbe × 10), 439 → 495 appels de dessin, processeur par image inchangé (6,4 → 6,7 ms).
  **Lancement** : 25 → 23 s cache des shaders chaud ; **53 → 95 s la toute première fois** (cache froid : programmes
  du rendu G84 à compiler). Éditeur dans le monde d'avant : KI-119.
  **Reprise des chemins du 2026-11-27 au matin** (autre protocole : requêtes de temps WebGL autour du rendu, Edge
  sans fenêtre, simulation figée, graine 5, fenêtre de 1600 × 769, deux passes alternées avant / après, médianes sur
  plus de 800 images) : temps de la carte graphique par image **5,26 → 5,29 ms** au dézoom maximal, 5,47 → 5,51 ms au
  zoom habituel, 5,45 → 5,52 ms sur la place vue de près ; un appel de dessin de plus (66 rosettes), 65 programmes de
  shader (64) ; chargement sans fenêtre inchangé (72 s, cache froid). Scintillement quand la vue glisse d'un
  demi-pixel (horloge figée, écart à la moyenne des deux positions voisines) : terre nue 0,66 (0,83 avant), herbe
  2,02 (référence, inchangée) ; les brins des touffes de bord se comportent comme ceux de l'herbe.
  **Seconde reprise des chemins (2026-11-27, après-midi)**, mêmes protocoles : temps de la carte graphique par image
  inchangé (**5,54 → 5,54 ms** au dézoom maximal, 5,77 → 5,77 ms au zoom habituel, 5,79 → 5,79 ms sur la place vue
  de près ; la machine était plus chargée que le matin, avant et après sont mesurés en alternance dans la même
  séance) ; 65 programmes de shader, tous liés, 15 unités de texture au plus. Scintillement au demi-pixel : sur
  un chemin et ses deux bords, **1,63** (1,85 avant la reprise ; herbe 2,00) ; terre nue de la place 0,79 (0,66
  avant) pour une terre un dixième plus claire ; près d'une motte de la place 2,16 (1,76 avant : la même motte, sur
  une terre plus claire). Avec une rosette en touffe de bord, le chemin montait à 2,44 (une feuille couchée
  remplissait un pixel) : d'où les brins ordinaires.
  **Troisième reprise des chemins (2026-11-27, soir)** : temps de la carte graphique par image
  inchangé à la précision de la mesure (moyennes de deux passes alternées : 6,23 → 6,26 ms au dézoom maximal,
  6,46 → 6,45 ms au zoom habituel, 6,51 → 6,58 ms sur la place vue de près ; machine plus chargée que le matin) ;
  65 programmes de shader, tous liés, 15 unités de texture au plus. Scintillement au demi-pixel, cette fois à
  horloge de brume égale pour les deux versions (552 s : les nappes changent le contraste, les chiffres ne se
  comparent donc pas à ceux des reprises précédentes) : sur un chemin et ses deux bords **0,93** (1,06 pour la
  version de l'après-midi ; herbe 1,37 dans les deux cas), terre de la place près d'une motte 1,50 (1,83), terre nue
  de la place 0,29 (0,69 : la plaine minérale n'y pose plus son grain). Premier jet des lignes de passage, mesuré à l'horloge
  courante comme les reprises précédentes : 2,02 sur le chemin, contre 1,63 pour la version de l'après-midi (un
  creux et son bourrelet clair d'un pixel chacun, côte à côte) ; corrigé en étalant les lignes sur un pixel et demi
  et en effaçant le bourrelet au dézoom.
- **Réversibilité** : tout est local, non commité. Revenir au monde d'avant pour une partie : `?monde=`. Revenir au
  rendu G83 : `?essai` (témoin). Retirer l'intégration : `git checkout -- .` et suppression des fichiers non suivis
  listés par `git status` (sauf `AGENTS.md`).

### Clôture de G83 (2026-11-24) : sauvegarde et phase de test par le joueur

- **Statut** : décision d'Antoine. Le travail de G67 à G83 est sauvegardé ensemble (commit « feat: expand terrain
  editor, biomes and water (G83) », branche `reprise-2026`). Ouverture d'une **phase de test par le joueur** : Antoine
  joue pour évaluer le plaisir de jeu, l'équilibrage, l'ergonomie, les performances et les bugs ; pas de nouveau
  chantier avant ses retours.
- **Décisions validées par Antoine** (rappel ; détail dans chaque passe) :
  - or des ennemis, petits tas, butin des barils, or des camps et anciens ramassages retirés (G69, G70) ;
  - capacités des gisements : pierre 3 500 / 1 500, or 5 000 / 2 500 (G71) ; réserves : arbre 250, buisson 350 (G72) ;
  - Sous-bois crépusculaire retenu comme base de travail, rendu final non validé (G75) ; éclairage de nuit validé
    (G76) ; matière de sol G76 refusée et retirée (G77) ; herbe d'essai G79 et tracé des chemins gardés comme
    référence, terre d'essai G77 refusée (G78) ;
  - 18 sols de la gamme G80 validés (G82) ; herbe G79 et déclinaisons M1 à M3 validées : 22 matières (G83) ;
  - herbe G79 **sol officiel de la Survie** (G83), avec la bande de 5 cases et le fondu de 7 comme réglages de départ.
- **Encore provisoire, à juger pendant la phase de test** :
  - HUD V1 (G67, appréciation d'Antoine en partie attendue) ; répartition et forme des petits gisements, lissage de la
    caméra, dessin de la minimap (G71, KI-86) ; Pieux défensifs (G72, `WALL_SPIKES`) ; aspect des rochers posés droit
    (G73) ;
  - variante Sous-bois de nuit (G75) ; fenêtres allumées et vitres entières (G76, G79), fenêtres de la tour et terre
    mate des chemins (G78) ; chemins corrigés (G77) ; Auberge agrandie et décalée (G79) ; éclairage des portes (G81) ;
    éclaircissement du rendu officiel de jour (KI-110) ;
  - biomes (sols, essences, densités, décors, bois disponible : désert 10 à 20 fois moins d'arbres) ; génération de
    l'eau (lacs, rivières, gués, distance au camp) et son rendu ; vignettes et bord naturel de l'éditeur : réglages
    détaillés dans G83 ci-dessous.
- **Ouvertes** (inchangées) : gué qui ralentit, courant de l'eau peinte, biome par défaut, bois des biomes pauvres
  (G83) ; suites de la direction artistique (`ROADMAP.md` §6 bis).

### G83 — Passe du 2026-11-24 : éditeur de terrain, biomes, refonte de l'eau

- **Statut** : demandé par Antoine (passe autonome pendant son absence). Les 22 matières sont **validées** (18 sols G80,
  herbe G79, M1 à M3) ; le **sol G79 devient le sol officiel de la Survie** (décision d'Antoine). Tout le reste est
  **provisoire, à juger ensemble** : réglages ci-dessous.
- **Éditeur** : outil Surface en quatre familles (Herbes ; Herbes terreuses ; Herbes sableuses et sables ; Motif G79 et
  déclinaisons), cartes de trois par ligne (vignette recadrée sur deux cases et demie de la texture, à sa teinte), aperçu
  agrandi au survol (motif entier, nom, famille, identifiant). Pinceau : tailles 1, 2, 4, 8, 16 (disque à partir de 8),
  bord net ou naturel (contour irrégulier tiré de la case du monde), six matières récentes, pipette (Alt + clic). Gué dans
  la section Eau. **Palette distincte du catalogue** : retirer une matière de la palette ne la retire jamais d'une carte.
  Biome de la génération : liste « Biome » du panneau « Richesse » (dans la barre du haut, elle la faisait déborder à
  1 280 px de large).
- **Sol G79 officiel** : sans paramètre, dans tous les rendus, sur toute carte à camp de départ (partie, aperçu, test de
  scénario, éditeur) : bande de 5 cases au-delà de l'enceinte, fondu irrégulier de 7 cases (réglages G82). `?matieres=off`
  : sol d'avant. Rendu officiel de jour : herbe G79 et matières éclaircies (KI-110).
- **Biomes** (`data/biomes.ts`) : sans choix, environnement de **référence G79** (forêts, essences, décors d'avant, terre par
  plaques). **Automatique** : biome tiré de la graine par une suite dédiée (même monde que ce biome choisi à la main ; aucun
  autre tirage décalé). Cinq biomes :

  | Biome | Sol de base | Couches | Village | Arbres | Part boisée |
  |---|---|---|---|---|---|
  | Prairie verdoyante | M1 | H2 (plaques), M2 (plaques), H1 (abords de l'eau) | M1 | feuillus, quelques pins ronds | 12 à 30 % |
  | Clairière | G79 | M2 (plaques), T1 (sous les bosquets) | G79 | feuillus, quelques pins | 25 à 42 % |
  | Forêt | H3 | H4 (plaques), T3 (sous-bois), T1 (clairières) | T1 | pins et sapins, chênes, cônes | 55 à 78 % |
  | Plaine aride | S2 | M3 (plaques), S4 (zones sèches), H5 (abords de l'eau) | M3 | arbres plats, simples, petits, fins | 10 à 20 % |
  | Désert | S5 | S6 (dunes), S3 et S1 (abords de l'eau) | S3 | palmiers, surtout près de l'eau (oasis) | 4 à 8 % |

  Chaque biome règle aussi les petits décors (fleurs, buissons, champignons, souches, rondins, cactus, rochers), les
  abords de l'eau (roseaux KayKit, nénuphars), la densité et la teinte des touffes d'herbe (désert : près de l'eau
  seulement) et la quantité d'eau (lacs et rivières). Plaine aride et désert : **bosquets garantis** près du camp (4 × 11 et
  5 × 12 arbres, à 26-45 cases), pour un démarrage jouable.
- **Bois** (monde × 20, graines 12345 / 2024 / 7 ; arbres au total, joignables à moins de 45 cases du camp, à moins de
  90 cases ; 250 bois par arbre) :

  | Biome | Arbres | ≤ 45 cases | ≤ 90 cases |
  |---|---|---|---|
  | Référence G79 | 9 200 à 14 600 | 134 à 352 | 836 à 1 594 |
  | Prairie | 4 300 à 5 900 | 57 à 156 | 462 à 808 |
  | Clairière | 7 200 à 8 700 | 99 à 202 | 689 à 989 |
  | Forêt | 16 700 à 17 800 | 250 à 453 | 1 347 à 1 955 |
  | Plaine aride | 1 900 à 2 400 | 46 à 104 | 267 à 414 |
  | Désert | 700 à 1 100 | 44 à 61 | 114 à 272 |

  **Différence d'équilibrage à juger** : le démarrage reste jouable partout (≥ 44 arbres, soit ≥ 11 000 bois, à moins de
  45 cases), mais le bois du monde est 3 fois moindre en prairie et 10 à 20 fois moindre dans le désert qu'en référence.
- **Eau** (`config/maps/proceduralWater.ts`) : lacs continus à rives irrégulières (2 à 6,5 % du monde extérieur, grand lac
  possible près du camp une graine sur deux sur les grands mondes) ; rivières et fleuves à partir d'un rayon de 90 cases
  (0 à 3 cours, fleuve une fois sur trois au-delà de 150), tracés sur les basses terres (vallées préférées, relief évité
  avec une berge de 2 cases, jamais le long du bord), méandres, largeur variable, d'un bord à l'autre ou vers un lac ; gués
  de 5 cases tous les 26 à 40 cases, aux endroits les plus étroits ; **garantie** : toute terre reliée au camp (gué de
  5 cases au besoin). Jamais d'eau à moins de 38 cases du camp (31 sur la carte de référence × 1, qui n'a ni rivière ni
  grands lacs : surface des lacs × 0,55).
- **Gués** : surface `eau-gue`, **praticables sans ralentissement**, interdits à la construction ; dessinés comme de l'eau
  peu profonde (fond de galets, remous) et marqués de pierres plates (décor).
- **Rendu de l'eau** (`render/waterField.ts`) : profondeur (claire aux rives et sur les gués, profonde au centre), fond
  visible en eau peu profonde, ondulations animées (calmes dans les lacs, transportées par le courant le long des
  rivières générées), reflets du soleil, de la lune et des lumières (ombres comprises) et du ciel, liseré d'écume, berges
  humides sur la terre. Eau peinte dans l'éditeur : même rendu, sans courant (KI-108). **Coût** (monde × 20, 1920 × 1080,
  fleuve à l'écran) : environ +0,1 ms GPU au zoom habituel et +0,2 ms en vue large face au même maillage en matériau
  simple, dans le bruit de mesure (images de 10,5 à 12 ms).
- **Effets de jeu** : les rivières allongent les trajets (passage aux gués) ; les vagues ennemies trouvent les gués (même
  recherche de chemin) ; génération × 20 environ 2,6 à 2,9 s (étape de l'eau 0,2 à 0,5 s).
- **Réglages provisoires à juger** : distance de l'eau au camp (38 / 31 cases) ; part des lacs, grand lac près du camp ;
  nombre de rivières et part des fleuves ; espacement et longueur des gués, pierres sur 30 % de leurs cases ; couleurs,
  profondeur pleine à 2,2 cases, ondulations, reflets et berge humide de l'eau (réglables à chaud dans le panneau
  `?essai=1`) ; matières, essences, densités, décors et bosquets de chaque biome ; éclaircissement du rendu officiel
  (KI-110) ; vignettes de l'éditeur (2,5 cases) et bord naturel du pinceau.
- **Ouvertes** : ralentir les unités dans un gué ? ; courant de l'eau peinte (KI-108) ; biome par défaut (référence G79
  ou Automatique) ; équilibrage du bois des biomes pauvres ; carte de référence × 1 sans rivière.

### G82 — Passe du 2026-11-24 : les sols dans l'éditeur, G79 prolongé, motif G79, biomes (proposition)

- **Statut** : demandé par Antoine. Les 18 sols de la gamme G80 sont **validés** (H1 à H6, T1 à T6, S1 à S6) et
  rejoignent l'outil Surface avec l'herbe d'essai G79. Bande G79 et motif G79 : **à juger**. Biomes : proposition
  seulement.
- **Éditeur** : trois sections (Herbe : G79 et H1 à H6 ; Terre et herbe ; Sable et herbe), vignette tirée de la
  texture de chaque matière, identifiants stables `sol-…` (nom du fichier de texture ; jamais renommés ni retirés). Rendu
  « matière » : la texture et la teinte de la surface, deux lectures comme dans l'essai, sans les variations de l'herbe
  du jeu ni les teintes de rendu ou d'ambiance (avant cette passe, une herbe peinte aurait repris la texture de
  l'herbe classique). Choix de la passe : transitions et bordure de contact de la famille herbe ; priorité au-dessus
  des herbes du jeu et sous les terres (un chemin déborde sur une matière) ; touffes d'herbe en relief sur toutes les
  matières (comme dans l'essai) ; minimap : herbe, sauf T5 et T6 (terre) et S3 à S6 (sable).
- **Contrastes gardés** : chaque matière garde sa couleur ; les sables gardent leur chemin plus sombre que le sol,
  plus discret sous les torches (constat G80, voulu : ces matières serviront à des cartes très différentes).
- **Sol G79 prolongé** : herbe d'essai pleine jusqu'à 5 cases au-delà de l'enceinte, puis fondu de 7 cases vers le
  terrain sauvage, bord irrégulier (essai `matieres=terre`, témoin et motif de `matieres=gamme`). Avant : fondu de 3
  cases dès l'enceinte (anneau d'herbe vive autour de la palissade). Le rendu officiel sans paramètre n'a pas
  d'herbe d'essai : faire du sol G79 le sol par défaut hors essai serait une décision à part (**tranché en G83** :
  sol officiel de la Survie, décision d'Antoine).
- **Motif G79** : même texture d'origine que l'herbe d'essai, régénérée avec la même graine (mêmes contours, mêmes
  emplacements, même échelle, même teinte), zones de terre changées en herbe claire et fraîche (M1 Prairie
  verdoyante, proposition principale), herbe claire plus douce (M2 Prairie naturelle), herbe pâle tirant vers la
  paille (M3 Prairie sèche) ; un grain d'herbe fin est ajouté dans ces zones par un générateur à part (le dessin
  n'est pas touché). Mesure de nuit : écart de couleur avec le témoin de 5,6 (M3) à 9,5 (M1) ; contraste interne du
  motif 1,65 (M1), 1,43 (M3), 1,02 (M2, le plus doux) contre 1,36 pour G79 ; le chemin devient plus sombre que le
  sol, lisible par sa couleur. **Ouverte** : lesquels rejoignent l'éditeur (**tranché en G83** : M1, M2 et M3,
  décision d'Antoine).
- **Biomes par graine (proposition, rien d'implémenté)** :
  - Prairie : sol G79 (ou M1, H2), feuillus Kenney et quelques pins en lisière, buissons, fleurs, touffes denses.
  - Plaine aride : S2 en base, avec H5 ou M3 par plaques ; arbres plus rares (plateau, simple, petit), souches,
    rondins, herbes plates ; touffes moins denses.
  - Désert : S5 ou S6 ; palmiers en petits bosquets près de l'eau, cactus, rochers KayKit ; végétation clairsemée.
  - Point d'intégration : biome choisi à part (`SurvivalWorldOptions.biome`, ou « auto ») et, en automatique, tiré de
    la graine par un flux dédié (`stream(8)` de `config/maps/proceduralSurvival.ts`, sel libre) : le flux principal
    (étangs) et les autres étapes ne bougent pas, donc la carte du biome par défaut reste identique (empreintes des
    tests inchangées). Enregistré dans `MapDef.generator.biome` (seulement hors défaut ; à ajouter à la liste
    blanche du chargeur, au message du worker et à la clé de l'aperçu). Sol : palette de rendu par carte pour les
    cases non peintes (jamais des milliers de `surfaceCells`). Végétation : listes de modèles d'arbres et de décors
    par biome (choisies par position : mêmes emplacements) et facteur de densité comme `woodFactor`. Sans biome : le
    sol actuel de la Survie, inchangé (herbe d'essai G79 dans l'essai `matieres=terre`).
  - Effet de jeu à surveiller : une végétation plus rare change le bois disponible ; à décider avec Antoine.

### G80 — Passe du 2026-11-24 : gamme de sols (essai)

- **Statut** : demandé par Antoine ; rien n'est retenu. Prototypes, essai et planches pour qu'il choisisse ; les sols
  retenus rejoindront ensuite la palette de l'éditeur (étape suivante, après son choix).
- **Familles** : herbes H1 à H6 (même dessin, même couverture, seule la couleur change) ; herbes terreuses T1 à T6
  (herbe dominante, mélange, terre dominante × terre brune neutre / chaude) ; herbes sableuses et sables S1 à S6
  (herbe sur fond sablonneux, clairsemée, sable dominant × sable beige / doré).
- **Choix de la passe** (à signaler) : témoin = scène G79 exacte (herbe d'essai dans le village) ; un prototype
  couvre toute la carte (le caractère d'une carte se juge au-delà de l'enceinte) ; jour = Sous-bois crépusculaire,
  chemins tracés par le même masque que la nuit ; couleurs données en CIELAB et luminance calibrée par couche ; terres
  plus sombres que l'herbe (le chemin reste plus clair) et sables plus clairs que le chemin (il s'y lit en trace
  sombre). Poussées après mesure en jeu : T2 (à peine distincte de T1 la nuit : écart de couleur 2,0, puis 3,4), terre
  chaude plus rousse, herbe claire pour S1 et S2 et touffes plus vertes pour S3 à S6 (sinon même clarté que le
  chemin), H5 plus sombre et H6 plus pâle (ils avaient la clarté du chemin).
- **Mesures** (graine 12345, caméra de départ, lumières figées, éclairage des portes G81) : rapport de luminance
  chemin / sol le long des bords et écart de couleur, sous la lune et sous les feux, de nuit et de jour ; grain fin,
  moyen et large ; écart entre variantes. Toutes se distinguent au zoom de jeu (les paires de couverture des sables,
  proches en couleur moyenne, diffèrent par leur grain). Aucune couture visible ; indice de raccord de 0,82 à 1,19.
- **Favoris proposés** (à juger) : H2 (chemin le plus net sans assombrir la scène : ×1,43 sous la lune, ×1,67 sous
  les feux) ; T3 (terre lisible en petites trouées, sans plaques ; chemin ×1,62) ; S2 (prairie sèche, sable
  perceptible sans désert). Variantes à problème : H6 (chemin presque de la clarté du sol), S1, S3 et S4 (sous les
  torches et au feu, chemin de la même clarté que le sol), S4 (très marbré), S6 (impression de désert) ; T4 et T6
  (chemin de la même teinte que la terre chaude, lu par sa clarté seulement), H3 et T5 (sols très sombres la nuit).
- **Éditeur** (constaté, rien de modifié) : dans le rendu par défaut (`meadow`), l'outil Surface montre une palette
  simplifiée sans sections, et une herbe peinte s'affiche avec la texture de l'herbe classique (jamais son propre
  PNG). Intégrer les sols retenus demandera donc un rendu « matière » pour ces surfaces (leur texture et leur teinte,
  comme dans l'essai), des sections « Herbe », « Terre et herbe », « Sable et herbe », des vignettes tirées de leur
  propre texture, et leurs entrées dans les tables de transitions et de minimap. Nouveaux identifiants seulement :
  cartes existantes et sol par défaut inchangés.
- **Ouvertes** : choix des sols ; intégration à l'éditeur ; retrait des prototypes non retenus (8,5 Mo dans chaque
  build tant qu'ils restent).

### G81 — Passe du 2026-11-24 : éclairage des portes stable en mouvement

- **Statut** : demandé par Antoine (essai G79, `?seed=12345&ambiance=sousbois-nuit&matieres=terre`) ; ressenti **à
  juger**. Attendu : les quatre portes éclairées ensemble quand elles sont dans le cadre, une porte déjà éclairée en
  y entrant, vacillement des flammes et ambiance G79 conservés.
- **Cause** (mesurée image par image sur le parcours d'Antoine : recul maximal, balayage gauche-droite et retour) :
  - flammes des torches : hors de cause, toujours affichées et animées ;
  - lumière au sol : `render/warmLights.ts` n'avait que **2 PointLights** pour les portes, données aux 2 portes les
    plus proches du **point visé** ; les quatre portes à l'écran, le couple changeait avec le point visé (fondu
    d'extinction puis d'allumage : « à tour de rôle »), et la porte nord n'était jamais éclairée ;
  - halo de brume : `setMistLights` gardait **4 sources** sur 5 (feu et quatre portes), les plus proches du point
    visé, sans fondu : le halo d'une porte s'éteignait d'un coup (jusqu'à 10 000 pixels nettement changés autour
    d'une porte en 1280 × 720).
  - Aucun seuil de visibilité en cause ; une torche hors cadre dont le halo touche le terrain visible n'était pas
    prise en compte (choix par distance au point visé seulement).
- **Correctif** : 4 lumières de portes ; choix d'abord des portes dont la portée de lumière atteint le champ de la
  caméra, puis par distance au point visé ; jamais d'échange entre deux portes utiles ; chaque lumière suit sa porte
  par sa position. Brume et nappes : 8 sources. Réglages de lumière (intensité, portée, couleur, vacillement)
  inchangés.
- **Coût** : 2 PointLights de plus dans une scène qui en compte 56 ; environ +0,1 ms de GPU par image en
  1920 × 1080 (médiane sur 10 positions des deux parcours, variantes alternées ; bruit ±0,15 ms, mesure faite
  pendant qu'une autre application 3D tournait : **à confirmer** PC libre). Coût des 8 sources de brume non isolé
  (boucle de 8 au lieu de 4, sources vides sautées).
- **Ouverte** : plus de quatre portes utiles à la fois (portes construites par le joueur) : les suivantes attendent
  qu'une lumière se libère (mesuré sur un essai à 6 portes : une porte entrée à 89 % de sa lumière pendant 2
  images). Pistes : réservoir plus grand ou approximation shader (A5). Aucune décision sans Antoine.

### G79 — Passe du 2026-11-24 : vitres entières, Auberge agrandie et décalée

- **Statut** : demandés par Antoine ; résultats **à juger**, valeurs PROVISOIRES.
- **Vitres** : cause mesurée du « point noir » : le sommet central de l'éventail de chaque vitre a une UV hors du
  contour, et la bande étroite de G76 n'allumait qu'un anneau. Masque étendu à toute la case de l'atlas (sûr dans les
  bâtiments du jeu, encadrements hors masque) et émission constante : lueur ambrée uniforme. Choix de la passe : uniforme
  plutôt que dégradée (l'ancienne formule aurait éclairé le centre plus que les bords). Effet à signaler : les vitres
  paraissent plus présentes (surface allumée ×1,75 à ×2, même éclat).
- **Auberge** : modèle ×1,5 sur les trois axes ; emprise 2 × 2 → 3 × 3 (le modèle est ajusté à son emprise : collision
  cohérente avec le volume visible), rayon 1,5 (sinon le combat rapproché ne l'atteint plus), barre de vie 3,9.
  Changement de ressenti à signaler : une Auberge construite occupe 9 cases au lieu de 4, même coût et mêmes PV.
- **Auberge de départ** : décalée de (4 ; 5) à (6 ; 5), plus petit décalage vers la palissade qui dégage la flamme
  animée du feu de camp avec une marge visible depuis la caméra de départ (feu, autres bâtiments et caméra fixes) ;
  parvis raccordé au chemin par l'agrandissement lui-même : en 3 × 3, il rejoint la liaison dans le masque de nuit
  (mesuré). Un court tronçon limité à l'Auberge a été essayé puis retiré, inutile (KI-102 reste ouvert pour les
  Maisons).
- **Ouverte** : dans les autres rotations du camp (autres graines), le feu n'est pas dégagé : rotation 2, la tour de
  la Baliste cache la flamme ; rotations 1 et 3, une Maison est devant le feu et la flamme ne se voit que de justesse
  (environ 7 et 12 px, calcul non vérifié en jeu). Aucun changement sans décision d'Antoine.

### G78 — Passe du 2026-11-23 : terre des chemins et des parvis, fenêtres de la tour

- **Statut** : retour d'Antoine sur G77 : herbe d'essai appréciée, tracé des chemins jugé meilleur, gardés comme
  référence ; terre d'essai G77 refusée (grandes taches grises et noires, « couche de crasse »). Terre mate et
  fenêtres de la tour de la Baliste : **à juger**.
- **Cause** (mesurée) : les taches viennent de la texture G77 (mélange sombre / clair à plateaux, dérive grise), ni
  du shader ni de la lumière. Correction par une nouvelle texture plus homogène, une des deux voies proposées par
  Antoine, plutôt qu'une retouche de l'ancienne.
- **Choix de la passe** : grain et cailloux juste perceptibles au zoom habituel (une case = 39 × 18 pixels en
  1920 × 1080) ; teinte réglée pour que le passage à l'herbe d'essai (plus sombre que l'herbe actuelle) ait le
  contraste du sol de nuit actuel : chemin 1,24 fois plus clair que l'herbe voisine, contre 1,23 (douceur à juger) ;
  secteur étendu à tout le village pour montrer la porte du haut, un parvis et les torches avec la même herbe.
  Fenêtres : la tour de la Baliste seule, comme demandé.
- **Ouverte** : allumer aussi les ouvertures identiques de la Tour, de la Caserne et du Camp d'archerie (même éventail
  de fenêtre, autre case de l'atlas). Moyens : Tour, marquage par pièce (son sommet a des vitres ordinaires) ;
  Caserne, simple marquage `tower` ; Camp d'archerie, seconde bande dans le shader (ses deux sortes de fenêtres sont
  dans la même pièce).
- **À décider** : raccord des parvis au chemin (`KNOWN_ISSUES.md` KI-102). Défaut G77 rendu visible par la terre
  plus claire : les parvis des deux Maisons et de l'Auberge du camp sont des îles. Cause (vérifiée en instrumentant le
  calcul) : chaque bâtiment reçoit bien sa liaison, mais `data/villagePaths.ts` la fait partir de l'entrée des grands
  abords en cases (`entrancePoint` sans `COMPACT_APRON`), trop loin du parvis compact que dessine le masque de nuit.
  Correctif proposé : ajouter aux seules formes du masque un court tronçon droit de l'entrée compacte au début de la
  liaison, comme pour les constructions (`render/settlementGround.ts`), sans toucher aux cases (rendu officiel,
  minimap et éditeur inchangés). Non appliqué : le tracé est gardé comme référence. Suite (G79) : l'Auberge est
  raccordée par son agrandissement en 3 × 3, sans ce tronçon ; Maisons : à décider.
- **Examiné, non retenu** : `dirt.png` de Drummyfish (CC0) : argile craquelée en plaques, sans cailloux.

### G77 — Passe du 2026-11-29 : chemins corrigés, essai de matières

- **Statut** : matière des sols G76 **refusée par Antoine** (grandes facettes artificielles, chemins peu harmonieux)
  et retirée ; éclairage de nuit et fenêtres conservés. Chemins corrigés et essai de matières : **à juger**.
- **Cause des chemins** (mesurée) : union lissée appliquée entre les capsules successives d'un même chemin (retraits
  cumulés : largeur 0,92 à 3,44 cases), puis passage aux cases (0,96 à 8 cases), abords d'une case de marge
  (3,9 × l'emprise). Détail : `KNOWN_ISSUES.md` KI-101.
- **Choix de la passe** : la forme est corrigée dans les données (toutes ambiances : chemins réguliers, même en cases) ;
  l'habillage continu (distance aux formes, abords compacts) est réservé au Sous-bois de nuit, base de travail ;
  minimap, éditeur, construction et navigation gardent les cases. Ondulation douce du tracé (0,22 case).
- **Essai de matières** : trois textures stylisées produites par le projet (aucune ressource adaptée dans le dépôt :
  ni herbe clairsemée avec mousse, ni litière), dans un seul secteur, bascule F7. Généralisation au monde : décision
  d'Antoine après jugement.

### G76 — Passe du 2026-11-28 : sols et fenêtres du Sous-bois de nuit

- **Statut** : **éclairage de nuit validé par Antoine** (2026-11-28) et conservé comme base. Fenêtres allumées : **à
  juger**. Matière des sols : **refusée et retirée le 2026-11-29 (G77)**. Référence artistique d'Antoine : sol facetté et
  fenêtres éclairées (travail des sols et des fenêtres seulement).
- **Choix de la passe** : relief visuel par le shader du sol (tons et normales des facettes) plutôt que par la
  géométrie — aucun risque pour l'appui des unités, les bâtiments, les anneaux et les règles de déplacement ; détails
  effacés quand ils deviennent trop petits à l'écran ; fenêtres par un masque de l'atlas (bande des vitres) plutôt
  que par une retouche des modèles ; vitres éteintes pendant le chantier ; fenêtres des bâtiments du joueur
  seulement (les camps ennemis restent sombres).
- **Hors passe, inchangés** : eau et flaques, interface, décors, brouillard de guerre, cycle jour/nuit.

### G75 — Passe du 2026-11-27 : Sous-bois retenu comme base, variante de nuit

- **Statut** : Active (2026-11-27). **Décision d'Antoine** : Sous-bois crépusculaire retenu comme base de travail,
  jugé encore trop clair ; son rendu final n'est pas validé. Variante **Sous-bois de nuit** à l'essai
  (`?ambiance=sousbois-nuit`), à valider par Antoine en jeu.
- **Nuit fixe**, purement graphique : vision, brouillard de guerre, informations révélées, vagues, combat et
  économie inchangés. Le **cycle jour/nuit** et ses effets de jeu éventuels sont un chantier distinct.
- **Choix de la passe** : foyers chauds par les lumières existantes (aucune nouvelle source, aucune ombre de plus) ;
  fenêtres lumineuses écartées faute de matière isolable dans les modèles ; lecture des unités par la lumière
  diffuse et le remplissage plutôt que par une auto-illumination (essayée : unités délavées) ; vignettes à
  éclairage de présentation, feuillages éclaircis dans les vignettes seulement.
- **À juger** : niveau de nuit, chaleur et portée des foyers, lecture des unités sous les cimes, ton des chemins.
  **Éclairage validé le 2026-11-28 (G76).** Fenêtres : **faites le 2026-11-28 (G76)** par un masque de l'atlas.

### G74 — Passe du 2026-11-26 : ambiances sombres abouties (propositions)

- **Statut** : propositions à l'essai (2026-11-26), demandées par Antoine. **Ouvert** : choix entre Sous-bois
  crépusculaire, Terres cendrées, une autre voie ou le rendu actuel, après retour d'Antoine sur les images et en
  jeu. Toutes les valeurs sont PROVISOIRES (`render/ambiance.ts`).
- **Système commun** plutôt que deux implémentations : une structure de palette, des points d'accroche neutres sans
  `?ambiance=` (rendu actuel identique, vérifié au pixel dans le bruit des animations).
- **Choix de la passe** : sous-bois identifié par la proximité des arbres de la carte (aucune nouvelle donnée de
  carte) ; chemins distingués de la terre sauvage par leur surface déjà existante (terre battue) ; détails du sol
  par le shader du sol existant (aucun objet ajouté) ; feuillages recolorés sur les matériaux partagés des modèles
  (aucune géométrie) ; baies plus rouges sous ambiance pour rester lisibles ; foyers chauds renforcés plutôt que de
  nouvelles lumières.
- **Hors passe, inchangés** : eau et flaques, ennemis (futurs squelettes), interface, brouillard de guerre.
- **Ressenti à juger** : densité de la litière, sombre des conifères, chaleur du village, lisibilité de la
  vignette de l'arbre.

### G73 — Passe du 2026-11-25 : recherche de la ville, encombrement des rochers, réactivité des groupes

- **Statut** : Active (2026-11-25), demandée par Antoine. Réserves, tailles ×1,30, pieux (coût 300 bois / 200
  pierre / 150 or, 60 s, dégâts) et propositions d'ambiance : **inchangés**.
- **Règle de recherche globale** : une recherche marquée « de la ville » (`TechnologyDef.town` ; aujourd'hui les
  seuls Pieux défensifs) appartient à la **partie**. Elle se lance depuis ses sites (palissade ou porte bâtie),
  mais n'entre dans la file d'aucun bâtiment : elle avance à côté des productions, n'en bloque aucune, survit à la
  destruction de la pièce de lancement, s'affiche et s'annule depuis toute fiche concernée (pièces de mur, Hôtel
  de ville). Paiement au lancement, remboursement unique à l'annulation volontaire, application unique à la fin,
  remise à zéro à chaque nouvelle partie. Les autres technologies (Forge, Caserne) gardent la file de leur
  bâtiment.
- **Validé par Antoine (2026-11-25)** :
  - la recherche des pieux reste portée par la ville : elle **continue même si l'Hôtel de ville est détruit**,
    tant que la partie continue ;
  - le **lancement** se fait depuis les palissades et les portes ; l'**Hôtel de ville** permet de consulter la
    recherche et de l'annuler, pas de la lancer.
- **Ouvert — plusieurs recherches de la ville en même temps** : à définir lors de l'ajout d'une deuxième recherche
  globale (simultanées, file commune, ou une seule à la fois). Ce n'est **pas** une règle validée. Le code actuel
  les ferait avancer côte à côte (`World.townResearch`, une seule recherche existe aujourd'hui) : comportement
  technique par défaut, à revoir à ce moment-là.
- **Rochers** : ×1,30 conservé, emprises conservées. Rocher posé droit, deux bouts de collision, chemins et
  emplacements de travail alignés sur ce volume (`KNOWN_ISSUES.md` KI-99). Le 3 × 3 généralisé est écarté : il
  changeait les cartes et les passages du village sans nécessité. **Changement visuel** : les rochers n'ont plus
  que 4 orientations. **Aspect des gisements à juger par Antoine en partie.**
- **Réactivité des groupes** (KI-98) : la cause était un blocage mutuel sur le point de passage d'une porte, pas
  les petits gisements. Règle de franchissement des points de passage complétée ; seuils du test inchangés ;
  aucun changement de vitesse. Mesuré en simulation seulement : **ressenti des passages (portes, couloirs d'une
  case, abords des gisements) à juger par Antoine en partie.**

### G72 — Passe du 2026-11-24 : réserves, gisements agrandis, Pieux défensifs, ambiance

- **Statut** : Active (2026-11-24), demandée par Antoine. Réserves : **valeurs d'Antoine** (arbre 250, buisson 350 ;
  minerais de G71 confirmés). Pieux : choix de travail proposés par Antoine, PROVISOIRES, centralisés
  (`data/walls.ts`, `WALL_SPIKES`).
- **Gisements ×1,30** : le modèle entier grandit (composition des pépites conservée). La collision reste celle des
  cases : élargir la collision à la taille du rocher bloquait des groupes en déplacement et supprimait des points
  de récolte entre deux gisements voisins (essayé, mesuré, retiré). Conséquence assumée : le rocher déborde de ses
  cases d'un quart de case. **À décider par Antoine si le frôlement gêne** : passer les gisements normaux en
  emprise 3 × 3 (change les cartes générées) ou accepter. **Traité le 2026-11-25 (G73)** : rocher posé droit et
  bouts de collision, emprises conservées.
- **Pieux défensifs** : amélioration globale, hébergée par la pièce de mur cliquée (file commune). Règle de
  dégâts dans la simulation, paramètres résolus fournis par l'orchestration (`World.wallSpikes`), intervalle par
  ennemi (pas par pièce), côté extérieur par géométrie. **Point à juger** : la recherche est perdue sans
  remboursement si la pièce qui la porte est détruite (règle commune des files) ; pour une amélioration chère
  lancée depuis un mur, cela peut être frustrant — l'héberger à l'Hôtel de ville serait une alternative.
  **Remplacé le 2026-11-25 (G73)** : recherche portée par la ville, plus par une pièce de mur.
  **Équilibrage** : dégâts gratuits et permanents contre tout ennemi de mêlée qui attaque un mur ; à juger en vague.
- **Direction artistique** (ouverte) : RTS de survie sombre et mystérieux, squelettes comme ennemis principaux à
  terme. Deux propositions de sols à l'essai (`?ambiance=sousbois`, `?ambiance=cendres`), rendu par défaut
  inchangé ; aucune n'est retenue. **Eau, intention consignée, non réalisée** : de futures flaques peu profondes
  compatibles avec la construction, traitement distinct des eaux profondes (rivières, lacs) ; chantier séparé.
  Remplacement des ennemis par des squelettes : passe ultérieure.

### G71 — Passe du 2026-11-24 : réserves des gisements, caméra lissée, minimap redessinée

- **Statut** : Active (2026-11-24), demandée par Antoine. Capacités : **décidées par Antoine** (pierre 3 500 / 1 500,
  or 5 000 / 2 500). Choix de la passe, PROVISOIRES : répartition des petits gisements, forme du petit gisement,
  constantes du lissage, dessin de la minimap.
- **Gisements** : réserves finies, vitesses, cargo et coûts inchangés. Petit gisement = rocher d'UNE case marqué
  `deposit: 'small'` (collision, emplacements de travail et anneaux suivent l'emprise, comme pour toute source) ;
  la taille est un champ explicite, pas l'emprise (des rochers 3 × 3 existent, de capacité normale). Générateur :
  garantis du camp et or proche normaux ; ailleurs un tiers environ, choisi EN DERNIER par un hachage de la
  position (aucun autre tirage décalé : le reste du monde est identique à avant). Le petit gisement tient sur la
  première case de son emplacement 2 × 2 (les marges garanties autour de l'emplacement restent valables).
  Quantité personnalisée par source possible dans une carte (`resourceAmount`), prioritaire.
- **Caméra** : la rugosité venait de sauts de vitesse (0 ↔ 900 px/s en une image) ; lissage par filtre du premier
  ordre sur la VITESSE (pas de position visée : aucun retour possible vers une ancienne destination ; pas
  d'oscillation), intégré sur le temps réel. Le glisser reste exact. L'irrégularité des images (mesurée, non
  traitée) est un sujet de performance distinct, volontairement non masqué.
- **Minimap** : fond cartographique 2D mis en cache (aucun rendu 3D), mises à jour locales, brouillard dans une
  image à part lissée au dessin, symboles et repères par-dessus. Aucune information inconnue montrée : symboles
  des sources sur case explorée seulement, camps découverts seulement, ennemis visibles seulement, noir qui
  déborde sur le connu plutôt que l'inverse. Vue de départ au palier 36.
- **À juger par Antoine** : sensation de la caméra (constantes 0,07 s / 0,045 s), lisibilité de la minimap en
  partie, part d'un tiers et silhouette des petits gisements, effet des grandes réserves sur l'économie.

### G68 — Complément du 2026-11-23 : anneaux, marqueur de déplacement, chemins du village

- **Statut** : Active (2026-11-23), demandée par Antoine en complément de la finition du HUD V1. Simulation,
  économie, collisions et navigation **inchangées**.
- **Retour d'Antoine (2026-11-23)** : il apprécie le **style des anneaux** actuels (G66). Rien n'y est changé,
  hors du défaut de profondeur ci-dessous.
- **Anneaux rognés** (KI-97) : défaut de rendu, pas de hauteur du sol ni de superposition des couches. La
  profondeur relue par les repères vient d'un rendu multi-échantillonné ; l'écart qui en résulte grandit avec le
  dézoom et dépassait la marge fixe des repères. Correction dans le mécanisme partagé (`makeOverlayDepthAware`,
  `render/fogOfWar.ts`) : tolérance d'un pixel de pente de profondeur. Sélection, survol, cible d'ordre,
  anneaux d'unité, plaque de placement et marqueurs en profitent ; hauteur de pose (0,03) et biais de référence
  inchangés, l'occultation par les bâtiments et obstacles est gardée.
- **Marqueur de déplacement** : même dessin que les anneaux, au ton de la relation ; l'anneau du point visé
  converge puis s'estompe (~0,6 s) pour se distinguer d'une sélection ; pastilles de groupe pleines, cernées du
  même ton. Choix de la passe : la couleur suit le ton des anneaux (bleu cyan pour le joueur) plutôt que la
  couleur saturée du camp. Brouillard, ancrage et destinations inchangés.
- **Chemins du village** : idée tirée d'une image de référence générée, rien d'autre (ni ses bâtiments, ni sa
  composition). Surfaces `terre-battue` ajoutées à la carte par `data/villagePaths.ts` après tout le reste de
  la génération, sans tirage : même monde par ailleurs, mêmes chemins dans l'aperçu et la partie. Choix de la
  passe : place en carré arrondi de 3,4 cases autour du centre de l'Hôtel de ville ; plus court chemin pondéré
  (abords des obstacles plus chers, cases déjà empruntées bien moins chères pour former un réseau, léger bruit
  fixe) ; lissage de Chaikin ; demi-largeur 0,92 case ± 0,22 (vague) ± 0,12 (irrégularité). Les chemins ne
  donnent aucun bonus de vitesse.
- **Ouvert** : appréciation à l'essai (largeur des chemins, durée et convergence du marqueur).

#### Reprise du 2026-11-23 (gel, terre, boutons de zoom, or)

- **Gel des premières sélections** : solution locale proposée et retenue par Antoine — les vignettes du HUD sont
  produites pendant le chargement de la partie, derrière l'écran existant. Choix de la passe : catalogue tiré des
  données (bâtiments et variantes, unités du joueur possibles par le recrutement, toutes les unités pour le camp
  adverse) et des apparences de la carte, jamais du nombre d'entités ; un seul moteur auxiliaire, libéré à la fin ;
  images décodées d'avance ; cache de la session (une deuxième partie ne refait rien). La mesure a montré une
  seconde cause (premier dessin des fiches par le navigateur) : les fiches types sont affichées une fois derrière
  l'écran, presque transparentes.
- **Terre du village** (retour d'Antoine : renflements, raccords irréguliers) : formes continues (abords orientés,
  parvis, chemins à largeur progressive) réunies par une union lissée, sans bruit ajouté ; la terre des bâtiments
  de départ passe dans la carte (aperçu et partie identiques) ; même fonction pour les constructions du joueur.
  Remplace l'anneau d'une case et les ruelles d'une case vers le bâtiment le plus proche. Valeurs **provisoires**.
- **Boutons de zoom de la minimap** (demande d'Antoine) : « − » et « + » accolés dans une pastille au-dessus du
  disque ; place réservée dans le HUD.
- **Gisement d'or** (retour d'Antoine : pépites trop grosses, trop regroupées) : or réparti en petits amas
  irréguliers sur les faces, les interstices et le pied, pépites plus petites et plus plates, moins nombreuses ; la
  roche reprend la silhouette. Quantités, emprise, interactions inchangées.

### G67 — Passe du 2026-11-22 : HUD V1 de la partie

- **Statut** : Active (2026-11-22), demandée par Antoine. Première version jouable, branchée sur les fonctions
  et les données existantes ; simulation, économie et statistiques G65 **inchangées**. Rendu contrôlé sur
  captures (1600 × 900 et 1024 × 640) ; **appréciation d'Antoine en partie attendue**.
- **Référence** : capture fournie par Antoine. Repris : organisation en cinq zones, panneaux sombres à contour
  doré, sorts sous le portrait du Héros actif, fiches et barre de construction illustrées. **Non repris**, faute
  d'exister dans le jeu : objectifs, limite à six vagues, « employés », rendements « +N/t », troisième sort,
  boutons de vitesse et de paramètres, onglets Unités / Économie / Défense / Recherche, zoom et couches de la
  minimap.
- **Choix de la passe** :
  - le bloc Héros regroupe cartes, action en cours, sorts et inventaire ; les Héros inactifs sont des cartes
    compactes dans le même bloc ; le libellé « Sorts : Nom » disparaît (les sorts sont sous la carte active) ;
  - seuls les emplacements de sort occupés sont affichés (touches 1 à 6 inchangées) ;
  - la fiche garde une seule colonne, sans onglets : le contenu actuel n'en justifie pas ; les actions
    existantes sont seulement regroupées et titrées ;
  - une source sélectionnée au clic gauche a maintenant une fiche ; un tas garde son étiquette seule ;
  - les annonces restent une ligne, un message à la fois, dans une pastille sous le compteur de vague ;
  - un dépôt ne s'annonce que s'il est commandé (réponse à KI-94) ;
  - vignettes : images fixes des vrais modèles, par un petit moteur de rendu hors écran créé à la demande et
    libéré ensuite, comme les portraits ; aucune scène animée par bouton.
- **Technique** : `ui/hud.css` porte tout le style du HUD de partie, hors couche ; `ui/style.css` est chargé
  dans la couche `base` (`ui/index.css`) : le nouveau style l'emporte sans retoucher l'ancien fichier. Les
  classes fonctionnelles des éléments (fiche, menu Construire, cartes, sorts, vague, économie) sont conservées.
- **Ouvert** : appréciation en partie ; nettoyage des anciennes règles du HUD dans `ui/style.css` ; infobulles
  riches pour les sorts et les actions de la fiche ; fiche d'un tas ; fenêtres plus étroites que 1 024 px.

#### Finition du 2026-11-23 (présentation du HUD et minimap)

- **Retour d'Antoine (2026-11-23)** : il apprécie la **direction générale** du HUD V1 et le **panneau
  Construire**. Ce retour porte sur ces deux points ; les nouveaux réglages de zoom et d'alerte restent à juger
  à l'essai.
- **Direction retenue par Antoine pour les futurs Héros** : trois sorts classiques et un quatrième de type
  **ultime**. Le bloc Héros présente donc quatre emplacements fixes (touches 1 à 4) ; le Paladin garde Soin en 1
  et Tourbillon en 2, les emplacements 3 et 4 restent vides et inactifs — aucun sort, coût ni condition de
  déblocage inventé. **Remplace** « seuls les emplacements de sort occupés sont affichés (touches 1 à 6) ». Le
  bouton Inventaire devient carré pour ne pas comprimer la barre.
- **Minimap** (choix de travail d'Antoine pour cette version) : disque à contour doré ; zoom propre à la
  minimap (boutons « + » et « − », molette) ; départ en vue régionale autour du village ; dézoom jusqu'au monde
  entier ; en vue rapprochée, suit la zone visée par la caméra, nord en haut ; vue figée pendant un
  clic-glisser. **Remplace** « zoom de la minimap non repris » de la passe précédente. Paliers choisis dans la
  passe (**provisoires**) : rayon de vue de 24, 36, 48, 80 et 130 cases puis le monde ; départ à 48.
- **Alertes de la minimap** (première version demandée par Antoine) : un allié qui encaisse réellement des
  dégâts pulse environ 3 s ; une même zone (10 cases) ne se réactive qu'une fois toutes les 5 s ; hors du disque,
  flèche au bord ; clic : caméra sur le lieu, sélection inchangée. Valeurs **provisoires** (point de départ du
  brief). La simulation relève seulement les dégâts encaissés par pas (`World.damageEvents`, lecture seule
  pour l'interface) ; aucune règle ne change.
- **Choix techniques de la passe** : les coins de la boîte de la minimap, hors du disque, laissent passer les
  clics vers le terrain (ce qu'on voit là est le monde) ; les alertes comptent en temps de l'interface (une
  pause ne les fige pas) ; regroupement par distance à une alerte récente, pas par entité.

### G66 — Passe du 2026-11-23 : interactions, sélection et visuels des ressources

- **Statut** : Active (2026-11-23), demandée par Antoine. Statistiques G65 et économie **inchangées**. La
  refonte globale du HUD attend son prochain brief : seule la famille d'icônes des ressources a été faite.
- **Validation du rendu** : retour d'Antoine sur le rendu présenté pour G66 : « cela rend très bien »
  (2026-11-23). Ce retour valide ce rendu ; il ne porte ni sur les réglages de combat G65 ni sur
  l'équilibrage d'une partie complète, qui restent ouverts.
- **Ralliement sur une ressource** : le ralliement distingue un point du terrain d'une source identifiée
  (`RallyPoint.node`, `sim/entity.ts`). Choix techniques : la source est identifiée par l'interface avec le
  même pointage que l'ordre de récolte (sources explorées seulement) ; la simulation donne l'ordre de récolte
  à la sortie (`World.orderRallyHarvest`), sans commande du joueur ; ce n'est pas une « source choisie
  seule » : report vers une voisine du même type quand il n'y a plus de place, arrêt signalé quand elle est
  inaccessible, puis l'autonomie reprend.
- **Tranché par Antoine (2026-11-23) — capacité de récolter** : l'ordre de récolte à la sortie va à toute unité
  capable de récolter (Villageois **et Héros**, `canGather`, `sim/orders.ts`) ; les autres marchent vers le
  point. Cela ne vaut que pour un ralliement explicitement posé sur une ressource : aucune autonomie nouvelle
  des Héros.
- **Tranché par Antoine (2026-11-23) — clic droit et sélection** : le clic droit garde la sélection principale
  des unités et leur donne un ordre ; la source visée devient une **cible d'ordre** (anneau jaune, étiquette),
  jamais une sélection. Remplace la règle du 2026-11-02 pour le clic droit (il écrivait la source dans l'état
  de sélection, avec le même anneau) ; le clic gauche sélectionne toujours une source.
- **Tranché par Antoine (2026-11-23) — dépôt** : plus aucun anneau jaune lié au dépôt, automatique ou commandé ;
  l'anneau de sélection et le survol de l'Hôtel de ville restent ; les retours des autres ordres (récolte,
  réparation, ramassage, attaque, sort) restent.
- **Couleur adverse** : l'orange rouge est conservé pour une cible hostile (Antoine, 2026-11-23).
- **Orientation en attaque** : défaut du rendu, pas des modèles ni de la simulation — `UnitViews.sync` ne
  reçoit que les unités, une cible bâtiment était introuvable ; corrigé par un résolveur fourni par
  l'orchestration (point de l'emprise le plus proche). Aucune rotation globale des modèles, aucune règle de
  combat modifiée.
- **Anneaux** : couleur des anneaux = ton de la relation (allié bleu cyan, adverse orange rouge), plus claire
  que la couleur du camp (qui reste celle des barres de vie, des zones et de la fiche) ; ivoire pour les
  objets du monde ; jaune réservé aux cibles d'ordre. Rectangle arrondi pour les bâtiments, cercle pour les
  unités et les ressources. Le survol est nouveau. L'anneau jaune qui entourait l'Hôtel de ville à chaque
  dépôt est retiré.
- **Visuels** : buissons et gisements d'or restent procéduraux (aucun asset dédié), dessinés pour la hauteur
  de jeu. Icônes : silhouettes choisies pour 14 à 18 px ; l'or est représenté par des pièces (les tas d'or au
  sol), la nourriture par une grappe de baies.
- **Référence du futur HUD** (capture d'Antoine du 2026-11-23) : retenus pour plus tard — sorts sous le
  portrait du Héros actif avec ses PV et son mana, fiches contextuelles illustrées, aperçus des bâtiments et
  unités tirés des vrais modèles, coûts, durées et états lisibles. Non repris : les trois sorts, les six
  vagues, les « employés » et les rendements de l'image. Rien de cela n'est construit dans cette passe.

### G65 — Passe du 2026-11-22 : nouvelle échelle des statistiques de combat

- **Statut** : Active (2026-11-22), demandée par Antoine. **Grille PROVISOIRE** : mesurée sur des duels et
  scénarios reproductibles (avant / après, mêmes conditions) et sur les trois premières vagues jouées sans
  joueur ; aucune partie complète. Équilibrage économique et de combat d'une partie complète : **ouvert**.
- **Demande d'Antoine** : valeurs plus lisibles et plus faciles à régler, de l'ordre de **120 PV et 8 dégâts**
  pour l'Homme d'armes de niveau 1 (sans équipement ni amélioration) ; les autres unités, ennemis et gardes des
  camps placés selon leurs rôles ; Héros toujours intéressants sans rendre inutiles les unités ordinaires ;
  mécaniques des sorts (conditions, portées, mana, incantation, canalisation, cadence des effets), temps de
  production, population, vitesses, portées, cadences d'attaque, XP (`cost`), prix (`recruitCost`) et
  quantités de ressources **inchangés** ; Soin et Tourbillon au Paladin niv. 1 ; aucune troncature ajoutée.
- **Convention** : B2 conservée (`HP_PER_PIP = 10`, stockage ×10) ; données écrites en points affichés ×
  `HP_PER_PIP` ; une seule conversion vers l'affichage. Seuls changements d'affichage : PV actuels de la fiche
  et texte de soin au point entier (au dixième avant), traits des barres de PV tous les 250 PV au-delà de 500
  (même découpage qu'avant).
- **Principes retenus (choix de la passe)** :
  - **PV ×24, dégâts ×8** par rapport à l'ancienne grille (5 PV, 1 dégât) : les rapports entre unités, dont
    plusieurs fixés par Antoine (Sentinelle 10 fois un Homme d'armes, Vengeur 2 fois, Paladin 6 fois et 2,5 fois
    ses dégâts, Cavalier 18 PV et 3 dégâts), sont conservés ; chaque dégât est arrondi pour garder le nombre de
    coups pour tuer ×3 des duels courants : l'ancienne échelle arrondissait beaucoup (1,2 dégât contre 5 PV
    demandait 5 coups, comme 1) ;
  - **soins et boucliers suivent les dégâts** (×8) : ils compensent des dégâts ; ×24 rendrait un Homme
    d'armes soigné par un Oracle immortel face à un Maraudeur ;
  - **bonus fixes** : PV ×24, dégâts ×8 ; **pourcentages inchangés** ;
  - **bâtiments et murs ×24** comme les PV des unités : les défenses tiennent autant de temps RELATIF face aux
    attaquants, qui vivent eux aussi 3 fois plus longtemps.
- **Grille** (points affichés, ancienne valeur entre parenthèses) : Villageois 60 (2,5), 0 dégât ; Piquier 100
  / 6 (4 / 0,8) ; **Homme d'armes 120 / 8** (5 / 1) ; Archer 70 / 9 (3 / 1,2) ; Mage 120 / 8, Boule de feu 28
  (5 / 1, 4) ; Oracle 70 / 4, soin 15 (3 / 0,5, 2) ; Vengeur 240 / 16 (10 / 2) ; Sentinelle 1 200 / 8, bouclier
  25 par ennemi (50 / 1, 3) ; Cavalier léger et Razzieur 430 / 24 (18 / 3) ; **Paladin niv. 1 720 / 20** (30 /
  2,5), +180 PV et +5 dégâts par niveau jusqu'au 10 (+7,5 et +0,6), puis +100 / +2,5, +50 / +1,2, +25 / +0,6 ;
  Soin 120 (15) ; gardes des camps et vagues : mêmes stats que leur rôle ; renfort de vague +24 PV par niveau
  et +8 attaque tous les 3 niveaux (+1, +1) ; Tour 360 PV (+120 / niv.), 30 dégâts (+15 / niv.) (15, +5 ; 4,
  +2) ; Baliste 600 PV (+240 / niv.), carreau 24 (+24 Tir rapide, +12 par palier) (25, +10 ; 2, +2, +1) ;
  palissade 360 PV par case, porte 480 (15, 20) ; Hôtel de ville 720 (30) ; autres bâtiments ×24 ; Baril 40
  (4) ; équipement PV ×24 (arrondis à 5), dégâts ×8 ; technologie de l'Homme d'armes +70 PV, +8 ; Archers +50,
  +8 ; Mages +70, Boule de feu +14 ; Cavaliers +120.
- **Exceptions argumentées** : **Baliste ×12** (à ×8, 8 carreaux visés à la main par Maraudeur au lieu de 3 ;
  24 en demande 5) ; **Baril 40** (garde « deux coups du Paladin ») ; **Tour 30** au lieu de 32 et Boule de feu
  28 au lieu de 32 (même nombre de coups ou plus proche de l'ancien) ; Archer 9 au lieu de 9,6 ; soin d'Oracle
  15 au lieu de 16 ; gains de niveau arrondis (+4 % de dégâts au niveau 10).
- **Mesures avant / après** (scénarios reproductibles, 40 graines, aucune amélioration, Héros recrutés au niveau
  de la ville) : Homme d'armes contre Maraudeur 5 → 15 coups, 4,7 → 15,9 s, 43 → 48 % de victoires (graines ;
  symétrique) ; Paladin niv. 1 contre Maraudeur 2 → 6 coups, 1,6 → 6,4 s ; Archer contre Maraudeur immobile 5 →
  14 flèches ; Boule de feu sur 4 Maraudeurs groupés 4 → 11 boules ; Baliste contre Maraudeur 3 → 5 carreaux
  (5,4 → 10,1 s) ; Tour 2 → 4 flèches ; segment de palissade par un Homme d'armes 35 → 105 s, par trois 11,7 →
  35,1 s ; Soin : 17 s de dégâts d'un Maraudeur compensées avant comme après, 50 → 17 % des PV du Paladin ;
  Oracle : 57 → 53 % des dégâts d'un Maraudeur ; Tourbillon niv. 1 : 100 → 64 % des PV d'un Maraudeur par
  lancement (niv. 5 : achève de nouveau trois Maraudeurs).
- **Essai des premières vagues** : Survie ×20, graine 12345, économie et règles G64 normales, aucune action du joueur (Baliste
  automatique, enceinte et portes automatiques, Villageois autonomes), temps de partie accéléré ×4 par le script de
  mesure (pas fixe inchangé), mêmes conditions sur une copie des sources G64 ; durées G64 → G65 : vague 1 (2
  Maraudeurs) 13,6 → 22,9 s, 6 → 10 carreaux ; vague 2 (4 Maraudeurs niv. 1) 35,9 → 61,5 s, 14 → 25 carreaux,
  pièces de palissade perdues 1 → 0 ; vague 3 (4 Maraudeurs, 2 Traqueurs) 39,5 → 76,8 s, 17 → 33 carreaux, 1 → 1
  pièce perdue (brèche 17,6 → 57,5 s après le début) ; la Baliste abat seule tous les ennemis dans les deux
  versions, aucun bâtiment ni Villageois perdu. Avec un Paladin créé en préparation et laissé en Garde : vague 3
  18,7 → 31,8 s, il en achève 5 sur 6 dans les deux cas, sans mourir ; G65 ne perd aucune pièce de palissade.
  Ce n'est **pas** une validation de l'équilibrage d'une partie.
- **Questions Ouvertes** (à trancher par Antoine) : **rythme** (garder 120 / 8, qui triple la durée des
  combats, ou rapprocher le rapport PV / dégâts de l'ancien, par exemple 120 PV et 24 dégâts) ; **Baliste**
  (24, ou 16 en stricte proportion) ; **Tourbillon** (35 % : un groupe de Maraudeurs n'est plus achevé en un
  lancement au niveau 1) ; **réparation** (10 s pour 100 %, relativement 3 fois plus efficace sous les coups) ;
  **Soin** (17 % des PV du Paladin) ; PV du Mage (toujours ceux de l'Homme d'armes, valeur donnée par Antoine au 2026-08-11, déjà signalée « à rediscuter » dans `data/units.ts`).
- **Sources** : `data/units.ts`, `data/hero.ts`, `data/spells.ts`, `data/buildings.ts`, `data/walls.ts`,
  `data/equipment.ts`, `data/technologies.ts`, `data/enemyWaveUpgrades.ts`, `data/ballistaUpgrade.ts`,
  `data/talents.ts`, `config/constants.ts`, `run/enemyWaveEffects.ts`, `run/entityInfo.ts`, `main.ts` ; test
  `tests/sim/echelle-combat.mts` ; `KNOWN_ISSUES.md` KI-93.

### G64 — Passe du 2026-11-22 : nourriture, buissons de baies, première grille de coûts

- **Statut** : Active (2026-11-22), demandée par Antoine ; **version acceptée par Antoine pour poursuivre
  (2026-11-22)**. Toutes les **valeurs économiques restent PROVISOIRES** : le démarrage a été vérifié (simulation
  et partie réelle), pas l'équilibre d'une partie complète, qui reste un **travail ouvert**. Refonte des PV,
  dégâts et soins : passe suivante (G65).
- **Décisions d'Antoine** :
  - la **nourriture** est une ressource commune de la ville (stock, HUD, coûts, descriptions, messages de
    manque), payée **à la commande** : recrutement de **toutes** les unités, Héros compris, et quelques
    améliorations existantes ; **aucune faim** ni consommation permanente ;
  - **200 nourriture** au départ d'une Survie (2 Villageois, 20 or et autres règles de départ inchangés) ;
  - première source : **buissons de baies** finis (sans ferme ni repousse), un **groupe garanti dans
    l'enceinte** et plusieurs groupes autour du camp, accessibles, sans bloquer portes, passages ni
    emplacements du départ ; génération déterministe sans redistribuer le reste d'une graine ; **trois
    curseurs de richesse inchangés, aucun quatrième** ;
  - récolte par les **mécanismes existants** (ordre, poste de travail, cargo, dépôt, interruption, source
    suivante), Héros récolteurs compris ; aucun versement direct au stock ; ramassage de l'or de butin et des
    objets inchangé ;
  - **Villageois 50 nourriture**, **Homme d'armes 80 nourriture + 30 or** (valeurs de référence) ; grille
    provisoire pour les autres unités, chacune avec de la nourriture ; **temps de recrutement, population et
    stats de combat inchangés** ; points de talent permanents inchangés ; une même définition des coûts pour
    l'interface et la commande ;
  - éditeur et sérialisation par les mécanismes existants ; anciennes cartes chargeables **sans régénération**.
- **Choix de la passe (PROVISOIRES)** :
  - **buisson** : 100 nourriture, 2 s par unité (comme le bois), sans outil, 1 × 1 **bloquant** comme un arbre
    (épuisé : case libérée, buisson vide décoratif) ; seul l'**Hôtel de ville** accepte la nourriture ;
  - **groupes** : 6 buissons garantis dans l'enceinte (preset du camp, ouest-nord-ouest, derrière la Baliste) ;
    groupes de 5 à 7 buissons, 3 entre 27 et 40 cases du centre (juste au-delà de l'anneau des vagues, hors de
    la vision de départ : il faut sortir un peu) et des groupes dispersés à la densité de la carte de
    référence (3 par anneau de référence) ; posés en dernier par le générateur ;
  - **grille** : Piquier 60 + 20 bois ; Archer 60 + 40 bois ; Mage 100 + 60 or ; Oracle 80 + 60 or ; Vengeur
    120 + 80 or ; Cavalier léger 120 + 60 or ; **Paladin 150 nourriture + 50 or** (30 or seuls avant) ;
    principe : nourriture pour tous, bois pour les unités de base « à hampe ou à arc », or pour la magie, le
    soutien, la cavalerie, l'Homme d'armes et le Héros ;
  - **améliorations à nourriture** : les niveaux de producteurs qui renforcent les troupes (Caserne +60,
    Camp d'archerie +50, Sanctuaire +50, Écurie +60 ; or inchangé) et la technologie « Entraînement des
    hommes d'armes » (+40) ; Forge (métal), Mine, Tour et Baliste sans nourriture ;
  - **`UnitDef.cost`** garde son ancienne valeur, qui ne sert plus qu'à l'**XP de la ville** à la mort d'un
    ennemi : les nouveaux prix n'ont pas modifié l'XP des vagues ;
  - **autonomie des Villageois** : la nourriture entre dans la règle commune (la ressource la moins
    travaillée, puis la plus proche, sources visibles) ;
  - **affichage** : un seul format de coût, « nourriture, bois, pierre, or » ; messages de manque nommant la
    ressource et la quantité ; noms des ressources masqués dans la ligne économique sous 1200 px de large ;
  - **visuel provisoire** : buisson rond procédural (quatre sphères à facettes) et baies rouges, faute de
    modèle de baies dans les assets ; geste de cueillette = petits gestes accroupis du Héros, sans outil ;
  - **anciennes cartes** : rien n'est ajouté à leur sauvegarde ; en jeu, seul le groupe garanti du camp de
    départ (dérivé du preset, comme le bosquet) s'y ajoute.
- **Effets à connaître (mesurés au démarrage seulement)** : un Villageois coûte 50 nourriture au lieu de 5 or :
  l'or n'entre plus dans l'expansion économique ; avec 2 Villageois aux baies, environ un Villageois de plus
  par minute (10 à 5 min, sans vague) ; le premier Paladin demande 30 or de plus que l'or de départ (un voyage
  et demi au gisement d'or) et 150 des 200 nourriture ; une ancienne carte dessinée n'a que 800 nourriture pour
  toute la partie ; le groupe intérieur prend une partie de la cour (un emplacement de bâtiment utilisé par
  un test a dû être déplacé) ; la nourriture est finie sur la carte (pas de ferme) ; dès le départ, l'un des
  deux Villageois autonomes part seul aux baies du camp (observé en jeu).
- **Questions Ouvertes** (à trancher par Antoine) : la nourriture doit-elle entrer dans l'autonomie des
  Villageois (choix de la passe : oui) ? ; un autre point de collecte (moulin) et une source renouvelable
  (ferme) ; quantité de baies par carte et curseur dédié (refusé pour cette version) ; nourriture des
  bâtiments (aucun aujourd'hui) ; « Coût » d'une unité jamais recrutable (« — »).
- **Sources** : `data/resources.ts`, `config/resourceNodes.ts`, `config/startingBase.ts`,
  `config/maps/proceduralSurvival.ts`, `data/units.ts`, `data/buildings.ts`, `data/technologies.ts`,
  `run/stockCost.ts`, `run/productionOrders.ts`, `run/buildingUpgrades.ts`, `run/technologies.ts`,
  `run/buildingCosts.ts`, `run/runState.ts`, `run/entityInfo.ts`, `sim/systems/workers.ts`,
  `sim/systems/cargo.ts`, `render/props.ts`, `render/resourcePiles.ts`, `render/toonUnitRig.ts`,
  `render/unitViews.ts`, `ui/economyHud.ts`, `ui/minimap.ts`, `editor/editorUI.ts`, `editor/editorState.ts`,
  `main.ts` ; tests `tests/sim/baies.mts`, `tests/sim/nourriture-couts.mts`, `tests/sim/demarrage-economie.mts`,
  `tests/game/nourriture-jeu.cjs`.

### G63 — Passe du 2026-11-21 : départ sans Héros, Auberge, ville, plusieurs Héros

- **Statut** : Active (2026-11-21), demandée par Antoine. Les règles sont les siennes ; les valeurs et les
  modalités marquées « choix de la passe » sont PROVISOIRES. L'économie n'est **pas présentée comme
  équilibrée** : aucune partie complète n'a été mesurée. Nourriture et refonte des PV, dégâts et coûts :
  passes séparées (non commencées).
- **Décisions d'Antoine** :
  - la Survie commence **sans Héros** et sans choix (écran retiré) ; autres unités, ressources, défaite,
    vagues et cadence inchangées ; les Héros placés dans un scénario de l'éditeur restent ;
  - le **Paladin se recrute à l'Auberge** par la production existante (coût réellement payé, refus et
    répétitions sans création gratuite ni double débit) ; **plusieurs Paladins** provisoirement permis (ne
    fixe pas l'unicité des futurs Héros) ;
  - l'**expérience appartient à la ville** pour la partie : niveau 1 au départ, gain sans Héros, victoires de
    l'armée et de la Baliste comprises, une fois par événement quel que soit le nombre de Héros, tous les
    Héros au niveau de la ville (recrutés directement à ce niveau, montées suivies), remise à zéro à chaque
    partie ; aucune nouvelle source (construction, récolte), pas de récompense de fin de vague ; points de
    talent permanents distincts ; barre de la ville visible dès le début ;
  - **interface** : rien de propre aux Héros avant le premier recrutement ; une carte par Héros, empilées ;
    une seule barre de sorts, liée à un **Héros actif** identifiable (portrait ou sélection dans le monde) ;
    un recrutement ne vole pas la sélection ; un raccourci de sort n'agit que sur le Héros actif ; les ordres
    suivent la sélection ; états propres à chaque Héros ; mort et retour par Héros ; Soin et Tourbillon dès
    le niveau 1 ;
  - **niveau de ville requis** dans les données de chaque bâtiment, « Débloqué au niveau : X » sous la
    description, 1 pour tous ; indication et verrou de l'interface, contrôle dans la simulation, prise en
    compte immédiate ; aucun palier d'âge.
- **Choix de la passe (PROVISOIRES)** :
  - **Paladin** : **30 or, 20 s, 2 places de population** (or seul, comme toute unité ; 20 or au départ : un
    voyage d'un Villageois au gisement d'or proche suffit pour le premier ; deux Paladins = 60 or) ; prix
    remplacé le 2026-11-22 par 150 nourriture + 50 or (G64) ;
  - **aucun ajustement du départ** : pas d'impasse (Auberge déjà bâtie dans le camp, or minable par les
    Villageois dès le départ) ;
  - **événement éligible** : la mort de toute unité ennemie (vague, garde de camp), ni bâtiment, ni baril,
    ni Héros ennemi ; sans suivi du tueur, car le camp adverse ne meurt que de la main du joueur (deux camps
    seulement dans la simulation) ; la portée de 12 cases autour d'un Héros (G46) est retirée ;
  - **Héros actif** : le premier recruté ; un clic de portrait ; une sélection contenant des Héros (celui
    déjà actif s'il en fait partie, sinon le premier sélectionné) ; un Héros actif à terre cède la barre au
    premier Héros debout ; noms numérotés (« Paladin 1 », « Paladin 2 ») dès deux Héros du même type ;
  - **cartes** : la première en bas (place de l'ancien encart), les suivantes au-dessus ; carte active bordée
    d'or ; « Sorts : Nom » au-dessus de la barre ;
  - **caméra** : plus de suivi au lancement ; suivi seulement après un clic de portrait ;
  - **fiche « Réparer »** : Héros actif debout, sinon Villageois le plus proche ;
  - **résurrection** : un point libre aussi des autres Héros ;
  - **`?items=demo`** : au premier Héros recruté seulement (aucune copie d'objet) ;
  - **préchauffage des anneaux** : sans unité sélectionnée au lancement, des anneaux affichés derrière l'écran de
    chargement préparent leurs shaders (sinon : compilation au premier anneau, en pleine partie).
- **Effets à connaître (non mesurés sur une partie complète)** : début de partie plus fragile (aucun Héros
  avant 30 or et 20 s) ; la ville gagne de l'XP sur toutes les morts ennemies, partout, donc plus vite que
  l'ancien Héros (qui devait être à 12 cases) ; deux Paladins coûtent 4 places de population.
- **Questions Ouvertes** (à trancher par Antoine) : « Tester le scénario » garde son Héros d'essai automatique
  (inchangé, au niveau de la ville du test) — doit-il suivre la Survie ? ; unicité des futurs Héros (**tranchée
  le 2026-12-05** : un seul Héros) ;
  population du Paladin ; l'or de butin au sol n'est ramassé que par un Héros (les Villageois n'y touchent
  pas) : sans Héros, il reste au sol. (L'aperçu de la Survie dans l'éditeur, qui dessinait encore un Héros,
  est corrigé le 2026-11-21 : il montre le départ réel, sans Héros ; le marqueur du Départ de l'éditeur garde
  le Héros d'essai de « Tester le scénario ».)
- **Sources** : `sim/town.ts`, `sim/world.ts`, `sim/systems/hero.ts`, `data/buildings.ts`, `data/units.ts`,
  `data/production.ts`, `data/heroes.ts`, `data/hero.ts`, `run/runState.ts`, `main.ts`, `ui/heroHud.ts`,
  `ui/buildMenu.ts`, `ui/style.css` ; tests `tests/sim/ville-heros.mts`, `tests/game/depart-sans-heros-jeu.cjs`,
  `tests/game/auberge-heros-jeu.cjs`.

### G62 — Passe du 2026-11-21 : construction, placement et vision

- **Statut** : Active (2026-11-21), demandée par Antoine. Les règles sont les siennes ; les modalités
  marquées « choix de la passe » sont PROVISOIRES. Corrections vérifiées par les tests (plus bas) ;
  **appréciation visuelle d'Antoine encore attendue**.
- **Décisions d'Antoine** :
  - un Villageois peut reprendre un chantier commencé par le Héros, et inversement ; le chantier garde
    sa progression et son coût déjà payé, quel que soit son premier constructeur ;
  - petit marteau sur le curseur au survol d'un chantier allié que l'unité sélectionnée peut poursuivre,
    ou d'un bâtiment allié endommagé qu'elle peut réparer ; l'ordre contextuel habituel agit ;
  - Héros et Villageois travaillent au contact de la structure (les coups frappaient le vide), sans
    entrer dans les obstacles ; portées de combat non concernées ;
  - pendant l'aperçu d'une porte, le segment de palissade remplacé est masqué ; il réapparaît dès que
    l'aperçu bouge ou s'annule ; simulation, collisions et passage inchangés ;
  - Écurie agrandie de 20 %, uniformément ; emprise changée si le modèle l'exige ;
  - vision des unités mobiles × 1,40, Héros et Villageois compris (Paladin 11,7 → 16,38) ; portées
    d'attaque, de sorts et d'aggro, sources des bâtiments (Hôtel de ville, Baliste) inchangées.
- **Diagnostics** :
  - reprise : la simulation acceptait déjà l'ordre `build` du Villageois sur tout chantier allié, et un
    chantier ne retient que son avancement et sa durée ; c'est l'**ordre contextuel** (`main.ts`,
    `issueRightClickOrder`) qui n'avait pas le cas « chantier » pour le Villageois : il ne recevait
    qu'un déplacement (reproduit sur l'état d'avant, `tests/game/reprise-chantier-jeu.cjs`) ;
  - distance de travail (mesurée en jeu) : arrêt dès l'entrée à portée de travail (0,8 case du bord),
    point de travail le plus court à pied (souvent à 0,6 case, ou une simple case à portée), et cap gardé
    de la marche d'arrivée : corps à 0,77–0,80 case du bord, jusqu'à ~1,1 case du modèle visible.
- **Choix de la passe (PROVISOIRES)** :
  - **approche du contact** (`Entity.workApproach`, `sim/systems/movement.ts` `updateWorkApproach`) :
    point de travail choisi dès le début de l'ordre, même à portée ; travail seulement une fois au point
    (0,1 case près) ; gêné à portée 0,5 s : travail là où il est (plusieurs constructeurs restent
    possibles) ; point que le corps ne rejoint pas (à moins de 3 cases, sans progrès 1 s) : écarté ;
  - **préférence du contact** (`sim/workStand.ts`) : handicap de 1,5 case pour le point à 0,6 case, de
    2,5 pour une case à portée (avant : seul le coût de marche) ;
  - **cap** : vers le point le plus proche de l'emprise (`closestPointOnSite`) pendant le geste ;
  - **curseur** : flèche + marteau (SVG), mêmes cibles et priorités que le clic droit, évalué au plus une
    fois par image et toutes les 200 ms, sans recherche de chemin ;
  - **Écurie** : emprise **3 × 3 → 4 × 4**, `modelScale` 0,9 (modèle 3,14 × 3,6 cases, exactement × 1,20 ;
    à × 1,20 dans 3 × 3, il débordait de 0,07 et 0,3 case), rayon 1,6 → 2,0 ; il faut plus de place pour la
    poser (changement de jeu) ;
  - **vision** : unité 6 → 8,4, Héros par défaut 9 → 12,6, Paladin 16,38, valeurs exactes.
- **Effets à connaître** : construction un peu plus longue à démarrer (l'unité va au contact, quelques
  dixièmes de seconde) ; exploration plus rapide, donc vagues un peu plus lointaines (elles naissent sur
  l'inexploré) ; Écurie plus encombrante.
- **Limites** : le Villageois tient une hache pour construire (aucun marteau dans son modèle, KI-64) ;
  Maison et Tour restent plus petites que leur emprise (`modelScale` 0,8) : le corps touche l'emprise, le
  modèle est à ~0,26–0,31 case ; le curseur ne dit pas si le stock permet la réparation.
- **Sources** : `main.ts` (ordre contextuel, curseur, aperçu de porte), `sim/systems/movement.ts`,
  `sim/systems/hero.ts` (`workGoal`), `sim/workStand.ts`, `sim/entity.ts`, `data/hero.ts`,
  `data/buildings.ts`, `data/vision.ts`, `data/heroes.ts`, `render/unitViews.ts`, `ui/style.css` ;
  `tests/sim/construction-reprise.mts`, `tests/game/reprise-chantier-jeu.cjs`.

### G61 — Chantier performance des grandes cartes (proposé le 2026-11-21)

- **Statut** : **active en partie**. Plan proposé après le diagnostic en production (`KNOWN_ISSUES.md`
  KI-88). Le 2026-11-21, Antoine fixe le repère et demande l'étape 1 sans la réserve de lumières des camps :
  état des lumières entre les passes et mises à jour des matrices **faits et vérifiés** (KI-88,
  « Correction du 2026-11-21 ») ; mesure du gain reportée à sa demande (PC occupé), protocole prêt
  (`tests/perf/comparer.cjs`). Réserve de lumières des camps, étapes 2 et 3 : non commencées.
- **Repère de travail (décision d'Antoine, 2026-11-21)** : une cadence régulière autour de 60 images/s à
  ×20 sur son PC ; ×32 sert à vérifier la progression des coûts avec la taille du monde. La régularité
  prime : temps d'image médian, p95, images longues et gels, en plus des images/s moyennes. Objectifs de
  travail, pas des performances garanties.
- **But d'Antoine** : continuer à agrandir les cartes et à ajouter des détails sans dégrader
  progressivement la fluidité ; pas de refonte du moteur, pas de changement des règles du jeu.
- **Objectif de travail, à discuter** : 60 images/s en partie sur la machine de référence (i9-9900K,
  RTX 2070, écran à 239 Hz). Mesuré : ×20 au-dessus en médiane dans tous les scénarios (bataille
  artificielle : 63–69 images/s, p95 19–23 ms) ; ×32 en dessous dès qu'un groupe bouge (55–62) et en
  bataille (43–48).
- **Principes à préserver** : les données du monde restent indépendantes de leur représentation
  graphique ; un arbre récolté ou un bâtiment détruit garde son état après un changement de région (la
  région relit le monde, jamais l'inverse) ; les unités hors écran continuent leurs actions ; un détail
  visuel ne modifie ni les ressources ni la visibilité de jeu ; déterminisme des graines et
  comportements validés conservés.
- **Étape 1 — coûts fixes du rendu par image** (risque faible, gain mesuré par expérience). **Faite le
  2026-11-21 pour l'état des lumières et les matrices** (code ci-dessous : `fogOfWar.ts`
  `shareLightWithOverlays` et passe des repères, `renderer.ts`, `meshHelpers.ts` `sealStaticSubtree`,
  `terrainChunks.ts`, `board.ts`, création des lumières dans `campViews.ts`, `warmLights.ts`,
  `vfx/lightPool.ts`) ; image inchangée et contrats vérifiés ; gain à mesurer. **Réserve de lumières des
  camps : non faite**, décision séparée (point 2 ci-dessous) :
  - *problème* : état des lumières qui change deux fois par image (passe des repères sans lumières :
    programme de chaque matériau éclairé réévalué) ; matrices de toute la scène recalculées à chaque
    rendu de la scène, plateau figé compris ; une lumière ponctuelle par camp (variantes de shaders liées
    à la graine et à la taille, recompilation de tout au moindre changement de leur nombre) ;
  - *code* : `render/fogOfWar.ts` (`FogOfWarPass.render`, passe des repères), `render/renderer.ts`
    (une seule mise à jour des matrices par image), `render/meshHelpers.ts` (`freezeStaticTransforms` :
    sous-arbres statiques sautés, recalcul explicite quand un morceau est reconstruit :
    `render/terrainChunks.ts`, souches), `render/campViews.ts` et `main.ts` (feux des camps) ;
  - *changement* : passe des repères rendue avec le même état des lumières et sans recalcul de la carte
    d'ombre ; matrices mises à jour une fois par image, statiques ignorées ; feux des camps sur une
    réserve fixe de lumières attribuées aux camps explorés les plus proches du point visé (comme
    `WarmLights` et `lightPool`) — **changement visuel** : un feu lointain n'éclaire plus le sol ;
  - *vérification* : `tests/perf/session-jeu.cjs` à ×20 et ×32, passages alternés avant / après (au
    moins deux par variante) : CPU médian et p95 par image, images/s, appels de dessin et triangles
    inchangés ; captures des tests de rendu (`ombres-vue-jeu`, `overlay-profondeur-jeu`,
    `mist-clouds-fog-jeu`, `selection-flash-jeu`) ; nombre de programmes et durée de « Préparation de
    l'affichage » sur deux graines et deux tailles ; trace d'une bataille ×32. Expérience de diagnostic
    (sans la réserve de lumières) : −2,6 ms par image à ×20 (village 100 → 137 images/s, forêt 91 → 123).
- **Étape 2 — affichage par régions et chargement graphique à la demande** (risque moyen) :
  - *problème* : sol et décors construits en entier au lancement (sol : 53 % du lancement), gardés,
    puis parcourus et testés à chaque passe ; tableaux des géométries gardés (~243 Mo estimés à ×20) ;
    monde quitté gardé au menu ;
  - *code* : `render/terrainChunks.ts`, `render/board.ts`, `render/decorInstancing.ts`,
    `render/grassTufts.ts`, `render/renderer.ts` (empreinte de la vue et boîte d'ombre déjà calculées par
    `fitShadow`), `main.ts` (chargement, fin de partie) ;
  - *changement* : morceaux de sol et paquets de décors regroupés par région (par exemple 64 × 64 cases),
    chaque région activée ou non selon l'empreinte de la vue et de la boîte d'ombre (une décision par
    région, pas un test par objet) ; sol d'une région construit à l'approche de l'exploration (marge,
    tâche de fond) à partir de la carte et de l'état du monde ; tableaux CPU libérés une fois envoyés
    s'ils ne sont plus relus ; monde quitté libéré au retour au menu. Niveaux de détail seulement si les
    mesures le justifient après cette étape : en partie le GPU ne limite pas ; l'aperçu en vue entière
    (3 874 et 6 053 appels) est le cas candidat ;
  - *vérification* : même cadrage à ×20 et ×32 (l'écart de rendu lié à la taille doit disparaître),
    étapes du chargement (`tests/perf/chargement.cjs`), mémoire, aperçu (`tests/perf/apercu.cjs`), aucun
    élément qui apparaît à l'écran au bord d'une région pendant un défilement (captures), tests de rendu
    et de chargement existants (`apercu-survie-jeu`, `standard-jeu`, `prechauffage-jeu`).
- **Étape 3 — simulation à grande échelle** (risque moyen : déterminisme) :
  - *problème* : ciblage qui compare chaque entité à toutes les autres (20 % du pas à ×32) ;
    séparation et collisions de toutes les unités, gardes au repos comprises ; vues de toutes les
    entités parcourues à chaque image ; pics de recherche de chemin en combat ;
  - *code* : `sim/systems/targeting.ts` (recherche par la grille spatiale existante,
    `sim/spatialGrid.ts`), `sim/systems/movement.ts` (unités au repos sans voisin en mouvement),
    `render/unitViews.ts` (parcours limité aux vues utiles) ;
  - *changement* : mêmes résultats au bit près, seulement moins de calcul inutile ;
  - *vérification* : `tests/perf/simulation.mts` (pas au repos à ×1, ×20, ×32), `npm run test:sim`,
    trajectoires comparées au bit près sur des scénarios fixés (méthode de KI-81), sessions groupe,
    camp et bataille à ×32 (images de plus de 50 ms).
- **À trancher par Antoine** :
  1. ~~objectif~~ : tranché le 2026-11-21 (repère de travail ci-dessus) ; une machine plus modeste reste
     à définir si besoin ;
  2. réserve de lumières des camps (étape 1) : accepter qu'un feu lointain n'éclaire plus le sol (décision
     séparée, demandée par Antoine ; lumières des camps inchangées en attendant) ;
  3. ordre des étapes 2 et 3. Recommandation : 1, puis 2, puis 3 (le rendu domine le coût mesuré) ;
  4. limite du générateur : rester à ×32 pendant le chantier (aucune extension dans cette passe).

### G60 — Passe du 2026-11-20 : combat à distance près des obstacles

- **Statut** : Active (2026-11-20), demandée par Antoine après un blocage observé en partie (KI-87).
  Le comportement attendu est le sien ; les modalités sont des choix de la passe.
- **Validation** : le 2026-11-21, après essai en jeu, Antoine valide le correctif **tel qu'il est
  implémenté** (arrêt harmonisé, point de tir, échec propre, tir retenu, cible gardée, approche au
  bâton du Mage en terrain ouvert, même règle pour les deux camps). Les valeurs numériques
  (`RANGED_TARGET_RETRY_SECONDS`, `FIRING_STAND_RANGE_MARGIN`, `FIRING_STAND_FAIL_WAIT`,
  `UNREACHABLE_TARGETS_MAX`) restent marquées PROVISOIRES dans le code. Les propositions
  supplémentaires sur la **mêlée** et la **Garde** (points 2 et 3 plus bas) restent **Ouvertes** ; les
  limites connues (KI-87) ne sont pas validées comme voulues.
- **Décisions d'Antoine** :
  - une unité qui peut légalement attaquer d'où elle est attaque à sa cadence normale ;
  - si elle ne le peut pas et qu'une position de tir accessible existe, elle continue de se
    repositionner ; elle ne reste pas immobile parce qu'elle est seulement assez proche ;
  - elle réagit au déplacement de la cible, à l'ouverture ou à la fermeture d'une porte, à la
    destruction d'un obstacle ; un ordre du joueur reste prioritaire ;
  - portées, visibilité, tir, collisions et incantation inchangés ; aucun obstacle rendu traversable ;
    heuristique A* inchangée ;
  - sans position de tir accessible : échec, sans boucle permanente ni recherche coûteuse à chaque pas.
- **Choix de la passe (PROVISOIRES)** :
  - **arrêt** : à distance d'arrêt et attaque permise d'ici, par les tests du combat lui-même
    (`sim/attackRules.ts`, `inAreaBlastRange`) ;
  - **Mage sous sa portée minimale** : il finit l'approche jusqu'au contact du bâton quand la voie est
    libre (repli au corps à corps déjà prévu), et recule à portée de tir seulement quand un obstacle
    l'en empêche. Raison : ne pas introduire une fuite devant chaque ennemi qui le charge (l'archive
    écartait le *kiting* pour la première version) ; en terrain ouvert, rien ne change ;
  - **point de tir** : case libre reliée à pied la plus proche de l'unité, à vol d'oiseau, avec
    0,25 case de marge sur la portée ;
  - **échec** : cible écartée 2 s pour une poursuite automatique, puis reconsidérée ; huit cibles au
    plus ; une cible revenue à distance d'arrêt n'est plus écartée ; attaque ciblée : ordre en échec
    « inaccessible », comme avant ;
  - **tir retenu** : une unité en route vers un point de tir ne tire pas dans l'obstacle (avant : un tir
    perdu à chaque cadence) ; hors de ce cas, le tir bloqué et son pas de côté restent ;
  - **cible gardée** pendant le trajet vers un point de tir, même au-delà de l'aggro ;
  - **même règle pour les deux camps** : Traqueurs et Féticheurs ennemis partagent le code ; un
    Féticheur se place désormais à portée réelle d'une palissade (KI-87, cas 4).
- **Questions posées par la passe** (points 1 et 4 : comportement actuel compris dans la validation du
  2026-11-21 ; points 2 et 3 : **Ouverts, à trancher par Antoine**) :
  1. **Mage sous sa portée minimale en terrain ouvert** : garder l'approche au bâton (choix actuel), ou
     le faire toujours reculer pour lancer ? Le recul rend le Mage plus fort et plus vivant, mais il
     fuirait une à deux cases devant chaque ennemi isolé qui le charge avant d'être rattrapé.
     Recommandation : garder l'approche tant que le *kiting* n'est pas voulu pour toutes les unités.
     **Comportement actuel (approche) validé à l'essai le 2026-11-21** ; le recul systématique n'a pas
     été demandé ;
  2. **Ouvert — unités de mêlée derrière une porte verrouillée** : elles piétinent toujours contre la palissade
     (KI-87). Les arrêter net les empêcherait de frapper à travers la palissade un ennemi collé de
     l'autre côté. Recommandation : leur donner l'équivalent d'un point de tir (« position de
     contact » le long du mur), dans une passe dédiée ;
  3. **Ouvert — porte automatique (Garde)** : une unité à distance sort du camp pour se mettre à
     portée, parce que sa route passe par la porte. Faut-il qu'elle préfère une position de tir à l'intérieur quand il en
     existe une ? Recommandation : oui pour les unités en Garde, à décider avec le rôle voulu des portes ;
  4. **tir retenu pendant le repositionnement** : garder (choix actuel) ou revenir au tir perdu visible
     (flèche plantée dans l'obstacle) ? **Comportement actuel (tir retenu) validé à l'essai le
     2026-11-21.**
- **Écartés** : augmenter une portée ; laisser tirer à travers les bâtiments ; traverser un obstacle ;
  modifier l'heuristique A* ; étendre la correction aux unités de mêlée sans décision.
- **Sources** : `sim/attackRules.ts`, `sim/systems/movement.ts` (`isEngaged`, `pursueRanged`,
  `findFiringStand`), `sim/systems/combat.ts`, `sim/systems/abilities.ts` (`inAreaBlastRange`),
  `sim/systems/targeting.ts` (`isSetAside`), `sim/entity.ts` (`fireStand`, `unreachableTargets`),
  `config/constants.ts` (`RANGED_TARGET_RETRY_SECONDS`, `FIRING_STAND_RANGE_MARGIN`,
  `FIRING_STAND_FAIL_WAIT`, `UNREACHABLE_TARGETS_MAX`).

### G59 — Passe du 2026-11-20 : vagues en zone noire, minimap, fin de vague sans gain, Espace sur la ville

- **Statut** : Active (2026-11-20), demandée par Antoine. Les règles sont les siennes ; les modalités
  marquées « choix de la passe » sont PROVISOIRES. Trois points restent **Ouverts** (plus bas).
- **Décisions d'Antoine** :
  - **vagues** : chaque ennemi créé par une vague naît dans une zone **non visible et jamais explorée** ;
    une zone explorée grise n'est pas admise ; la position effective est contrôlée au moment réel de
    l'apparition ; sans emplacement noir accessible, aucun ennemi n'est créé et la vague reste en attente,
    sans être terminée ni gagnée. Effectifs, vitesses et cadence inchangés ;
  - **minimap** en bas à droite : nord en haut, terrain découvert, trois états du brouillard, bâtiments et
    unités du joueur, Paladin et Hôtel de ville distincts, ennemis seulement s'ils sont réellement visibles,
    zone cadrée par la caméra, clic gauche et glisser pour déplacer la caméra sans changer la sélection ;
  - **fin de vague** : plus d'équipement ni d'autre gain du seul fait qu'une vague est terminée (la
    récompense de G46 est retirée, avec son panneau et ses annonces) ; butin et expérience des combats,
    coffres des camps et autres récompenses indépendantes des vagues conservés ;
  - **Espace** en partie : centre la caméra sur l'Hôtel de ville, sans rien sélectionner, sans suivi, zoom
    et orientation conservés ; centre initial du camp si l'Hôtel de ville n'existe plus ; « Vue entière »
    conservée dans l'éditeur.
- **Cause établie pour les vagues** (`KNOWN_ISSUES.md` KI-85) : création réelle, pas un affichage tardif.
  Les groupes naissaient sur un anneau à 22 cases du centre du camp, dans le disque exploré de départ (25)
  et à portée de vue de la Baliste (21) : relevé en jeu, deux Maraudeurs créés à 23 cases sur des cases
  visibles.
- **Choix de la passe** (à contester) :
  - la règle est tenue par une **mémoire d'exploration de la simulation** (`sim/exploration.ts`), calculée
    depuis les positions simulées avec les rayons du brouillard, et non par le brouillard du rendu : la
    simulation reste déterministe et ne lit pas le rendu (`CLAUDE.md` §5). Une **marge de 2 cases** couvre
    l'écart d'une frange de case entre les deux grilles ;
  - recherche **par anneaux** autour du camp, de l'ancien anneau (22) vers le bord, par pas de 3 cases ; sur
    un anneau, la direction de la vague d'abord, puis ses voisines. Conséquence : la vague vient de la zone
    noire accessible **la plus proche du camp**, de préférence dans sa direction. L'autre ordre possible
    (s'éloigner d'abord dans la direction de la vague) gardait mieux la direction mais faisait arriver les
    vagues très tard quand le joueur a exploré loin dans cette direction ;
  - une tentative par seconde tant qu'un groupe est bloqué ; indicateur « en attente : aucune zone
    inexplorée accessible » ;
  - minimap du **monde entier** à échelle fixe (repères de taille fixe), rafraîchie 10 fois par seconde au
    plus (brouillard 5 fois) ; taille : la place libre à droite du bouton Construire, 96 à 240 px ; bloc du
    HUD déplaçable ; terrain de la carte à sa création ;
  - modules de la récompense de vague **supprimés** (pas seulement débranchés).
- **Effets à connaître (signalés)** :
  - les vagues naissent plus loin : 28 à 31 cases du centre au départ (22 à 23 avant), soit environ 3 s de
    marche de plus ; la distance grandit avec l'exploration. **Explorer retarde donc l'arrivée des vagues**
    (et tout explorer les suspend) : effet direct de la règle demandée, exploitable par le joueur ;
  - une vague dont la direction a été explorée vient d'une direction voisine ;
  - sans récompense de vague, l'équipement ne vient plus que du butin des ennemis et des coffres des
    camps : la progression d'équipement du Héros ralentit (équilibrage non revu) ;
  - Espace ne remet plus le cadrage par défaut (R le fait) et ne sélectionne plus le Héros (portrait).
- **Ouverte** (à trancher par Antoine) :
  - **carte entièrement explorée** : aujourd'hui la vague attend indéfiniment (cas **non résolu**).
    Comportements possibles : (a) naissance au bord du monde, sur la case non visible la plus éloignée de
    toute source de vision ; (b) naissance en zone explorée grise la plus éloignée, hors de toute vision
    (assouplit la règle) ; (c) une zone explorée non revue depuis un certain temps redevient inexplorée
    (change la règle du brouillard) ; (d) des entrées fixes au bord de la carte. Recommandation de la
    passe : (a), qui garde « jamais sous les yeux du joueur » sans toucher au brouillard ;
  - **points de talent** : ils sont accordés quand une vague est repoussée pour la première fois
    (`registerWaveReached`, méta-progression permanente, record de vague). Ce déclencheur est distinct de
    la récompense d'équipement ; la passe ne l'a **pas** retiré. À dire s'il doit l'être aussi ;
  - **cadrage de la minimap** : le monde ×20 entier tient en ~0,56 px par case, le camp de départ y fait
    ~28 px. Un cadrage sur la zone explorée, élargi par paliers, serait plus lisible en début de partie mais
    changerait d'échelle en cours de jeu.
- **À ne pas faire** : faire lire le brouillard du rendu par la simulation ; créer un ennemi de vague sur
  une case explorée « faute de mieux » ; afficher un ennemi sur la minimap d'après le brouillard affiché
  (son délai de 2 s) au lieu de la visibilité de jeu ; redonner un gain à la fin d'une vague sans décision.
- **Sources** : `sim/exploration.ts`, `sim/systems/enemyReinforcements.ts`, `sim/world.ts`,
  `config/maps/proceduralSurvival.ts` (`waveSpawnZones`), `ui/minimap.ts`, `run/runState.ts`
  (`applyWaveVictory`), `main.ts` (`ringEnemyWavePlan`, `minimapFrame`, `centerCameraOnTown`,
  `completeSurvivalWave`) ; `tests/sim/vagues-inexplore.mts`, `tests/sim/fin-de-vague.mts`,
  `tests/game/vagues-inexplore-jeu.cjs`, `tests/game/minimap-espace-jeu.cjs`.

## H. Outils internes

### H1 — Atelier de personnage : outil interne, export vers `units.json`

- **Statut** : Active.
- **Contexte** : composer une unité Toon RTS demandait d'écrire des noms de
  pièces dans `units.json` à l'aveugle, puis de relancer Blender pour voir
  le résultat.
- **Décision** (demande d'Antoine, 2026-11-01) : un écran dédié, ouvert
  depuis le menu principal (pas l'éditeur de maps) :
  - aperçu 3D, pièces par emplacement, mains totalement libres avec
    échelle, rotation et décalage, couleurs, échelle, animations et
    presets ;
  - export d'une entrée `units.json` que le pipeline construit tel quel ;
  - pas d'éditeur d'items.
- **Choix de la passe** :
  - le catalogue est **produit par le pipeline** (`--atelier`) et lu par
    l'Atelier, sans liste en dur : une nouvelle source se déclare dans
    `units.json` (`atelier_animations`) ;
  - le format `pieces.hands` (une pièce, une échelle, une rotation et un
    décalage par main) généralise `weapon` / `offhand` /
    `offhand_weapon`. Les anciennes entrées restent valides et sont lues
    par l'Atelier ;
  - l'aperçu reproduit le calcul du pipeline (miroir des mains, ajustement
    autour de la prise) : même géométrie au repos, vérifiée.
- **Suite (demande d'Antoine, 2026-11-01)** : source **All** et échelle par
  pièce.
  - Une pièce connaît sa source. Le format de `units.json` est étendu sur
    place : un nom reste un nom (source de l'unité, échelle 1), sinon
    `{"piece", "source", "scale"}`. Il n'y a pas de structure parallèle.
  - Mélange libre des packs : un matériau par source, sans fusion d'atlas.
    La fidélité aperçu = Blender passe avant `1 maillage / 1 matériau`.
  - Échelle d'une pièce skinnée autour de ses articulations (moyenne
    pondérée par les poids) : os, poids et clips inchangés, correcte dans
    toutes les poses. Elle ne rallonge pas le squelette.
- **À ne pas faire** :
  - ne pas faire dépendre une run de l'Atelier ou de ses catalogues ;
  - ne pas présenter le mélange de couleurs comme une seconde zone (KI-37).
- **Sources** : `src/workshop/`, `tools/toon-units/build_toon_unit.py`
  (`build_atelier`, `hand_piece`), CURRENT_STATE.md §16 bis.

---

### G11 — Arbres bloquants, ressources rares, vagues reliées au camp, Mine toutes les 60 s

- **Statut** : Active ; valeurs **provisoires**.
- **Demande d'Antoine** (2026-11-02, passe Hero RTS) :
  - **arbres** : la case d'un arbre bloque les unités terrestres (Héros,
    infanterie, cavalerie, neutres), sans changer encore les futures unités
    spéciales ; les bosquets bloquent toutes leurs cases. Remplace E8 pour
    les arbres ;
  - **générateur** : forêts en massifs séparés par sentiers, clairières et
    passages, jamais de mur infranchissable ; connexité contrôlée avec
    l'eau, le relief et les arbres ;
  - **vagues** : apparition seulement sur une route vers le camp (sinon un
    autre point), recalcul propre si la route devient invalide, diagnostic
    si une unité n'a vraiment aucun chemin ; jamais de suppression
    automatique d'un ennemi ;
  - **ressources** : petits tas environ trois fois plus rares, garantie de
    départ raisonnable, scintillement discret selon le brouillard,
    indicateur au clic ;
  - **vision** : Baliste environ 36 cases, Tour une grande vision ; portées
    d'attaque inchangées (ramenées à 18 / 18 par G12) ;
  - **Mine** : une tranche toutes les 60 s de simulation, sans plafond
    (l'ancien quota par manche venait du jeu en manches) ;
  - **sac** du Héros sur le dos, **fond** noir.
- **Choix de la passe** :
  - arbres : obstacles de **déplacement** (comme l'eau), pas de tir ; la
    pose y est refusée depuis la passe corrective ;
  - Tour terminée : même rayon que la Baliste (36), lecture de « la même
    chose pour la Tour » ;
  - ennemi sans cible : marche vers la Baliste par A* sur le terrain
    (bâtiments exclus), au lieu de la marche « vers +z » du jeu en couloirs,
    cause des vagues qui ne finissaient pas ;
  - garantie de départ : au moins 10 bois et 6 pierres à 9–18 cases ;
  - passe corrective (2026-11-02) : rampes de 3 cases (KI-39), 34 à 36 tas
    (au moins trois fois plus rares), et une case d'arbre refuse aussi toute
    pose (bâtiment, chantier, mur, Baliste, unité) ;
  - forêt : goulet d'une case comblé dans une forêt, élargi ailleurs ;
    poche isolée de moins de 8 cases comblée, sinon couloir de 2 cases ;
  - **2026-11-18 (G55, règles « monde naturel »)** : sentiers et rampes de 3 cases remplacés par
    des couloirs de 3 à 5 cases, des versants doux et des accès de plateau d'au moins 4 cases ;
    goulet comblé seulement au cœur des forêts denses.
- **Effets d'équilibrage à surveiller** : la Mine rapporte bien moins
  qu'avant (3 à 7 or par minute contre jusqu'à 35 or par vague) ; une vision
  de 36 cases découvre l'essentiel de la carte dès le lancement, ce qui
  réduit l'exploration voulue par la rareté des tas.
- **À ne pas faire** : ne pas supprimer un ennemi bloqué pour finir une
  vague ; ne pas redonner aux ennemis la marche vers +z en Survie.
- **Sources** : `sim/world.ts` (`computeTreeObstacles`, `assaultGoal`),
  `sim/systems/movement.ts` (`marchToGoal`), `sim/pathfinding.ts`,
  `sim/systems/enemyReinforcements.ts`, `config/maps/proceduralSurvival.ts`,
  `data/vision.ts`, `data/mineUpgrade.ts`, `render/resourcePiles.ts`.

### G12 — Choix du Héros, mana et Soin, HUD du Héros, construction libre

- **Statut** : Active ; valeurs **provisoires**.
- **Demande d'Antoine** (2026-11-02, passe « UX du Héros ») :
  - écran « Choisir votre Héros » avant la Survie (retiré le 2026-11-21, G63 :
    Héros recrutés à l'Auberge), un seul choix (Paladin,
    le Héros actuel), structure prête pour plusieurs héros (id, nom,
    portrait, modèle, stats, mana, sorts, équipement de départ) ;
  - **mana** pour les héros seulement : Paladin 100 max, 100 au départ,
    +2 / s, dans la simulation déterministe, figé en pause ;
  - sort **Soin** : 2 s d'incantation, +5 PV (15 PV depuis le 2026-11-02,
    demande d'Antoine), portée environ 5 cases, sur
    soi ou un allié ; un ordre de déplacement pendant l'incantation
    l'annule sans effet ; préférence : mana rendu ;
  - **HUD** permanent en haut à droite (portrait rond gris, PV vert, mana
    bleu, rien d'autre), barre d'XP violette fine tout en bas ; retirer
    « Auto Baliste prête » et les 6 emplacements d'inventaire ;
  - bouton **Construire** à la place de Boutique / Vendre, petit panneau de
    bâtiments, même pose qu'avant ;
  - **construction** n'importe où sur une case valide (plus de territoire) ;
    zones bleues / rouges retirées, camps gardés ;
  - **vision** Baliste 18, Tour 18 ; disque **exploré** d'environ 22 cases
    au départ ;
  - tas plus gros (bois +40 %, pierre +60 %), sélectionnables (anneau
    jaune), pulse au ramassage, éclats refaits ; légère baisse de lumière.
- **Choix de la passe** :
  - coût du Soin : **20 mana** (proposé, accepté par la demande) ;
  - mana **retenu au début** de l'incantation, **rendu** à toute annulation
    avant l'effet : tout nouvel ordre accepté (même un nouveau Soin, qui
    repart de zéro), mort, Provocation, cible morte, cible à plus de
    5 + 1 cases à la fin (soin perdu) ;
  - le Héros s'approche à 5 cases puis incante **sur place** ; les dégâts
    reçus n'interrompent pas ;
  - mana **plein** au retour après une mort (comme les PV) ;
  - le Soin réutilise l'incantation de l'Oracle (`Entity.cast`,
    `abilitySystem`) ; l'annulation est vérifiée juste après les commandes,
    **avant** `abilitySystem` (aucun soin fantôme possible) ;
  - pas de clip d'incantation dans le GLB du Héros : garde de combat
    parcourue pendant les 2 s, cercle runique au sol ;
  - pose de bâtiment : refus hors carte, eau, arbre, obstacle bloquant,
    bâtiment / chantier, unité, sol non plat ; le territoire ne sert plus
    qu'au placement des unités en préparation (legacy) ;
  - impulsion au sol du clic de ramassage remplacée par le pulse de
    l'anneau jaune ;
  - lumière : un facteur unique 0,92 sur les trois lumières ;
  - suites de la même passe (demandes d'Antoine) : Héros sans fiche à sa
    sélection, **inventaire** (touche I) pour ses statistiques, ses sorts
    et son futur équipement ; **barre d'action** 1 à 6 en bas à gauche
    (sorts du Héros, Soin en 1, mêmes touches que l'ancien inventaire) ;
    anneau jaune et pulse sur le dépôt ; éclats plus gros, plus fréquents,
    répartis sur le tas ; sac +25 % ; vitesse du Héros +60 % ;
  - choix de la passe : le bouton Soin quitte l'encart du Héros pour la
    barre d'action ; l'inventaire ne met pas le jeu en pause ;
  - ensuite (demandes d'Antoine) : modèle du Héros composé dans l'Atelier
    (pièces barbares, marteau barbare ×1,4 ; hache, pioche et gestes de
    travail gardés) ; essai du clip `charge` pour son déplacement ;
    **mana 20 au niveau 1**, **Soin 12 mana**, icône propre au Paladin ;
    barre de progression de l'action au-dessus de l'XP ; **dépôt 0,5 s par
    unité** (unité par unité, interruptible ; instantané depuis le
    2026-11-04, G35) ;
  - choix : un nouveau sort pendant une incantation compte le mana qui va
    être rendu (sinon le premier sort continuait faute de mana) ; l'échelle
    1,4 du bloc `atelier` reste un réglage d'aperçu (le jeu garde 1,3).
- **Effets d'équilibrage et de ressenti à surveiller** : le Soin rend le
  Héros plus durable : avec 20 mana et un Soin à 12, un Soin d'avance puis
  un toutes les 6 s (+2 / s) ; le dépôt de 3 s par sac ralentit l'économie ; la construction
  libre permet des tours avancées loin du camp ; la vision 18 (contre 36)
  rend l'exploration plus nécessaire.
- **Ouvert** : mana des niveaux 2 et 3 (inchangé pour l'instant).
- **Sources** : `data/heroes.ts`, `data/spells.ts`, `data/vision.ts`,
  `sim/systems/hero.ts` (`interruptHeroSpells`, `heroSpellSystem`),
  `sim/orders.ts` (ordre `cast`), `ui/heroSelect.ts`, `ui/heroHud.ts`,
  `ui/buildMenu.ts`, `render/spellCastVfx.ts`, `render/resourcePiles.ts`,
  `render/renderer.ts` (`LIGHT_LEVEL`), `main.ts`.

---

## Anciennes intentions non actées

Ces points apparaissent dans l'archive avec une valeur ou une orientation,
mais **ne sont pas des décisions actuelles**. Ce sont des questions ouvertes
ou de l'équilibrage, suivis dans `GAME_DESIGN.md` §15 et `ROADMAP.md`.

| Ancienne intention | Statut réel |
|---|---|
| Taux de raté autour de 10–15 % | Ancienne intention, non actée — question ouverte |
| Poids de la flèche du joueur (« environ 20 % des dégâts d'une vague ») et cadence d'origine | Ancienne intention, non actée — question ouverte |
| Ancienne formule de production de la Caserne | Équilibrage, remplacée depuis — pas une décision |
| Économie des Runes (coûts, gains) | Obsolète : Runes supprimées (voir D5) |
| Sentinelle ennemie renforcée ou non au fil des vagues | Question ouverte |
| Persistance des unités produites par la Caserne | Question ouverte |
| Forme exacte de la survie infinie et courbe des vagues | Question ouverte |
| Réglages historiques de la caméra | Réglage d'UX — pas une décision |
| Arc de l'archer en arc de tore, « tout en boîtes » pour les unités | Obsolète (voir A1) |
