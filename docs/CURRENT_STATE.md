# État actuel d'Arrow Tactics

Ce document décrit ce que le jeu **contient et fait aujourd'hui**, d'après le
code de la branche `reprise-2026`. Les valeurs sont celles observées dans le
code au moment de la rédaction : **en cas d'écart, les fichiers sources cités
font foi**.

Les PV et dégâts sont donnés en **valeurs affichées au joueur**. En interne,
ils sont multipliés par 10 (`HP_PER_PIP`, `config/constants.ts`). Depuis le
2026-11-22, ce sont ceux de la grille de combat G65 (§6 quindecies) : un
Homme d'armes a 120 PV et 8 dégâts (5 et 1 avant).

Pour l'organisation technique, voir `ARCHITECTURE.md`. Ce document ne
contient ni intentions de design ni décisions futures.

**Phase actuelle (depuis le 2026-11-24, clôture de G83) : test par le
joueur.** Le travail de G67 à G83 est sauvegardé (commit « feat: expand
terrain editor, biomes and water (G83) ») ; Antoine joue pour évaluer le
plaisir de jeu, l'équilibrage, l'ergonomie, les performances et les bugs.
Inventaire à la clôture : §6 trevicies. **Depuis le 2026-11-27**, le code
local porte en plus l'intégration du chantier graphique G84 (monde de
référence, relief × 2,2, chemins, cascade : §6 quatervicies), non commitée à
la rédaction.

## Sommaire

1. Résumé
2. Déroulé d'une run
3. Unités
4. Déblocage des unités
5. La Baliste (tour du joueur)
6. Bâtiments gameplay : Caserne, Camp d'archerie, Forge, Tour et Église (Mine retirée le 2026-11-30)
6 bis. Héros, ressources, carte procédurale
6 ter. Équipement, items et butin du Héros
6 quater. Camps neutres et coffres
6 quinquies. Inventaire unique, or physique, HUD et contrôles
6 sexies. Barils, production, ralliement, réparation
6 septies. Niveau d'unité, cartes de survie, sol du village
6 octies. Palissade V2 (murs géométriques)
6 nonies. Or monnaie, gisements, Maison A/B, Sanctuaire, Écurie
6 decies. Tourbillon du Paladin (prototype)
6 undecies. Cargo économique : inventaire RPG ≠ sac de ressources
6 duodecies. Camp de départ, vitesse ×1,4, bois et pierre libres
6 tredecies. Départ sans Héros, Auberge, ville et plusieurs Héros
6 quattuordecies. Nourriture, buissons de baies et coûts de recrutement
6 quindecies. Échelle des statistiques de combat (grille G65)
6 sexdecies. Ralliement sur une ressource, anneaux au sol, visuels des ressources (G66)
6 septdecies. HUD V1 de la partie (G67)
6 octodecies. Chemins du village (G68)
6 novodecies. Or des ennemis et petits tas retirés (G69)
6 vicies. Butin des barils, or des camps et « Butin de guerre » retirés (G70)
6 unvicies. Réserves des gisements, petits gisements, caméra lissée, minimap redessinée (G71)
6 duovicies. Réserves des arbres et des baies, gisements agrandis, Pieux défensifs, propositions d'ambiance (G72), puis ville, ambiance Sous-bois, fenêtres, chemins, sols, biomes et eau (G73 à G83)
6 trevicies. Inventaire à la clôture de G83 : phase de test par le joueur
6 quatervicies. Chantier graphique G84 intégré : monde de référence, relief × 2,2, chemins, cascade
6 quinvicies. Cycle jour/nuit et lueurs des fenêtres
7. Économie d'or
8. Boutique de run (retirée le 2026-11-04)
9. Inventaire et parchemins de bataille (retirés le 2026-11-04)
10. Vagues ennemies
11. Arène et territoire (agrandissement retiré le 2026-11-04)
12. Talents
13. Méta-progression : points de talent
14. Technologies et améliorations de run (Forge, producteurs, Baliste)
15. Sauvegarde : ce qui persiste
16. Éditeur de maps
16 bis. Atelier de personnage
16 ter. Éditeur d'items
16 quater. Bâtiments d'atelier et Atelier de bâtiments (aperçu)
17. Audio
18. Outils de debug présents
19. Absent ou retiré

---

## 1. Résumé

Roguelite tactique web en vue 3/4. Le mode jouable, le **Mode survie**, se
joue en **temps réel continu** (2026-11-01, §6 bis) sur une grande carte
procédurale (une par run ; l'ancienne arène reste accessible par
`?map=arena`) : le joueur explore, récolte, construit, produit et combat
sans changement de phase ; les vagues sont des événements dans le temps.
Il intervient avec le Héros (sorts, construction, récolte), la Baliste et
des ordres à ses unités. Depuis la **passe de modernisation 1**
(2026-11-04, `DESIGN_DECISIONS.md` G40), l'ancienne boucle en manches
(préparation, Boutique, parchemins de bataille, fin de manche,
agrandissement, quota de production « par manche ») n'existe plus dans le
code.

- L'**Or** est la monnaie principale de la run. Il sert à produire des
  unités dans les bâtiments, construire des bâtiments et commander des
  améliorations et des technologies depuis la fiche d'un bâtiment, par sa
  file temps réel (§14 ; passe de modernisation 2, 2026-11-05,
  `DESIGN_DECISIONS.md` G41). Aucun écran ne fige plus le jeu pour cela.
- **Direction Hero RTS** (provisoire, §6 bis) : la run commence dans un
  **petit camp préconstruit** (2026-11-04, §6 duodecies : Hôtel de ville, Baliste, Auberge,
  deux Maisons, deux Villageois, enceinte de Palissade et 4 portes posées
  fermées, automatiques ; **sans palissade depuis le 2026-12-05**, décision d'Antoine : le tracé de l'enceinte reste
  pour les chemins, l'air clair et la zone réservée, et la vision de départ est inchangée ; `?palissadeDepart=1` repose
  l'enceinte d'avant, pour comparer et pour les tests des murs du camp ; l'herbe ne garde plus la forme de l'enceinte
  (couloirs sans touffes aux anciennes portes, couronne plus fournie contre l'ancien mur, disques nus au bord des
  chemins : retirés le 2026-12-05, `grassTufts.ts`, `villagePaths.ts`), les chemins de départ restent ; 3 arbres dans le camp de la partie normale, 7
  avant) avec le **Héros**. Le Héros explore sous un **brouillard de
  guerre**, gagne de l'XP, récolte du **bois**, de la **pierre** et de l'or
  des gisements dans son **sac de ressources** (cargo de 10, séparé de
  l'inventaire RPG), les **dépose à un point de collecte** (Hôtel de ville pour
  tout depuis le 2026-11-08, Scierie pour le bois, Camp de mineur pour la pierre et l'or
  extrait : seul chemin vers le stock, §6 undecies ; la Baliste n'est plus un dépôt ; le stock s'ajoute à
  l'or dans le prix des bâtiments) et
  bâtit en bataille les **chantiers**.
- La run continue tant que le joueur gagne ; elle s'arrête à la première
  défaite.
- Seuls les talents et la progression générale (record, ennemis vaincus…)
  sont conservés entre les runs. Les améliorations sont propres à la run.
  Il n'y a plus de Runes.

## 2. Déroulé d'une run

Fonctions concernées dans `main.ts` : `startNewRun`, `createFreshRun`,
`startSurvivalRealtime`, `startSurvivalWorld`, `completeSurvivalWave`,
`endSurvivalRun`, boucle de jeu.

> Depuis le 2026-11-01, la Survie se joue en **temps réel continu** (§6 bis).
> Depuis le 2026-11-04 (passe de modernisation 1, `DESIGN_DECISIONS.md`
> G40), l'ancienne boucle en manches n'existe plus dans le code : ni phase
> de placement, ni Boutique de run, ni écran de fin de manche, ni
> agrandissement de la carte, ni parchemins de bataille. Il n'y a qu'un
> seul chemin, décrit ici.

1. **Nouvelle run** (menu → **Mode survie**, lancement direct depuis le
   2026-11-21, G63 : plus d'écran de choix du Héros ; `createFreshRun` →
   `createNewRun`) :
   - armée de départ : **cinq Villageois** depuis le 2026-12-05 (demande d'Antoine ; deux avant ; camp de départ
     « village » du monde de référence, §6 duodecies ; les camps d'essai plus anciens en gardent deux),
     avec la Baliste ; **aucun Héros** depuis le 2026-11-21 (G63 : les Héros
     se recrutent à l'Auberge, §6 tredecies ; avant, le Héros choisi était
     donné au départ, hors population) ; `STARTING_FANTASSIN_COUNT` = 0 Homme
     d'armes (3 puis 4 avant). « Homme d'armes » est le nom affiché de l'unité
     `fantassin` (identifiant, stats et cartes inchangés) ;
   - ville au **niveau 1**, 0 XP (§6 tredecies) ;
   - or de départ : **20** (`STARTING_GOLD`), 25 avec le talent Or de départ
     (+5, `TALENT_STARTING_GOLD_BONUS`) ;
   - population : **5 / 15** depuis le 2026-12-05 (base `PLAYER_BASE_POPULATION` = 5, + 5 par
     Maison du camp de départ depuis G50, 5 Villageois ; 2 / 15 avant, 2 / 9 avant G50) ;
   - stock de départ : **200 nourriture, 0 bois, 0 pierre** (`STARTING_RESOURCES`,
     provisoire ; nourriture depuis le 2026-11-22, §6 quattuordecies) : il faut explorer et
     déposer avant tout chantier ;
   - bâtiments : ceux du camp de départ (Hôtel de ville, Auberge, deux
     Maisons), terminés et gratuits ; aucune amélioration de run
     (`upgrades = {}`), vague 1.

   **Début de run** : 200 nourriture, 20 or, 0 bois, 0 pierre, cinq Villageois (deux avant le 2026-12-05) et la
   Baliste dans le camp de départ (et six buissons de baies), Pop. 5 / 15, aucun Héros (premier Paladin :
   150 nourriture et 50 or à l'Auberge du camp depuis G64, 30 or avant ; §6 tredecies et quattuordecies). Aucun chantier n'est
   possible avant le premier dépôt de ressources (bois et pierre se
   récoltent dès le départ, sans Forge). Produire une unité exige le
   bâtiment correspondant (§4, §6 sexies) : Piquier → Caserne, Homme
   d'armes → Caserne Niv. 2, Archer → Camp d'archerie, Mage → Sanctuaire,
   Oracle et Vengeur → Église, Cavalier léger → Écurie (2026-11-03,
   §6 nonies). Maison + Caserne ou Maison + Camp d'archerie tiennent dans
   les 20 or (16 et 14 bois, à ramasser d'abord) ; Caserne + Camp
   d'archerie (30 or) non. Tout bâtiment acheté est d'abord un chantier,
   bâti par le Héros (§6 bis).

   **Population** (`data/population.ts`) : maximum 5 + 5 par Maison vivante
   et terminée (5, 10, 15, 20… ; +2 avant G50) ; chaque unité en occupe `populationCost`
   (Piquier, Fantassin, Archer et Villageois 1, Oracle 2, Mage et Vengeur 3,
   Sentinelle 5). Affichée par le HUD économique « Pop. N / M ». Une
   production qui dépasserait le maximum attend une place (§6 sexies).
2. **Démarrage direct** (`startSurvivalRealtime` → `startSurvivalWorld`) :
   le HUD de jeu s'affiche, puis le monde est peuplé depuis la run :
   armée en formation autour de la Baliste (`computeArmyFormation`),
   Baliste à la position de la carte (`MapDef.ballista`, plus de placement
   manuel), bâtiments possédés (camp de départ), camps neutres, murs et
   barils de la carte, butin de démonstration éventuel (`?loot=demo`). La
   caméra reprend son angle par défaut sur le camp, et la première vague
   est décomptée (§10). Les unités présentes au lancement (Héros,
   Villageois) sont simplement en **Garde** : plus aucun pas d'ouverture
   depuis le 2026-11-05 (G41, KI-68 close).
3. **Jeu en temps réel, sans phase**. Le joueur explore, récolte et dépose
   (§6 bis, §6 undecies), pose des chantiers par le menu Construire (§6
   bis), produit des unités dans ses bâtiments (file payée, §6 sexies),
   améliore un bâtiment, recherche une technologie ou améliore la Baliste
   depuis leur fiche (§6, §14 : même file, même temps réel), répare, place
   des points de ralliement. Seuls la pause et les menus figent la
   simulation ; l'inventaire du Héros et les fiches ne la figent pas.

   **Sélection des unités**, mêmes gestes que dans l'éditeur :
   - clic gauche pour une sélection simple ;
   - Maj + clic pour ajouter ou retirer (Maj + clic dans le vide ne change
     rien) ;
   - glisser depuis le sol pour un rectangle de sélection ;
   - double-clic pour les unités du même type **visibles à l'écran**.

   **Sélection des bâtiments et de la Baliste** : un clic sur un bâtiment
   possédé l'inspecte (fiche d'entité, ci-dessous) ; un second clic le
   désélectionne. La Baliste se sélectionne par un clic sur sa **base**
   (son empreinte au sol), jamais par le haut de la tour. L'élément
   sélectionné est entouré d'un anneau à la couleur du camp. Les
   sélections sont **exclusives** : unités, ou un bâtiment, ou la Baliste,
   jamais deux familles à la fois.
4. **Bataille automatique**. Le joueur intervient avec le Héros, la
   Baliste et des ordres à ses unités. Le contrôle RTS est
   **permanent** ; il n'y a pas de mode à basculer :
   - **clic gauche** : sélectionner une unité alliée, Maj + clic pour
     ajouter ou retirer, glisser pour un rectangle de sélection, double-clic
     pour les unités visibles du même type ;
   - **clic gauche sur un bâtiment allié ou la Baliste** :
     inspection seule (fiche d'entité, ci-dessous), avec un anneau à la
     couleur du camp. Un bâtiment inspecté n'est **jamais commandable** : il
     ne reçoit ni ordre au clic droit ni Stop. L'inspection vide la sélection
     d'unités, et un clic sur une unité ou un rectangle la retire. Un second
     clic sur le même bâtiment la retire aussi. La Baliste n'est retenue que
     par son empreinte au sol, et une unité sous le curseur reste
     prioritaire ;
   - **clic gauche sur une unité ennemie** : inspection seule (fiche), un
     second clic la retire. Un **rectangle de sélection** qui contient au
     moins une unité alliée ne sélectionne que les alliés ; sans allié, il
     inspecte tous les ennemis encadrés. Un ennemi inspecté n'est **jamais
     commandable** (ni clic droit, ni S, ni ordre de groupe). Sélection
     alliée et inspection (ennemis ou bâtiment) ne coexistent jamais :
     l'une remplace l'autre ;
   - chaque unité sélectionnée ou ennemi inspecté porte l'**anneau d'unité
     commun**, identique en préparation et dans l'éditeur, proportionnel au
     rayon de l'unité. Sa couleur est celle du camp (bleu pour le joueur,
     rouge pour l'ennemi), pas une couleur de validation. Un ordre d'attaque
     accepté fait **clignoter** brièvement (environ 1 s) un anneau rouge de
     même taille sous la cible ; il n'y a plus d'anneau permanent sous une
     cible ;
   - **barres de PV** (unités, bâtiments et Baliste, des deux camps, en
     préparation comme en bataille) : visibles seulement pour une entité
     **blessée** ou **sélectionnée / inspectée** ; une entité intacte et non
     sélectionnée n'en a pas. Le remplissage prend la couleur du camp ;
   - **clic droit** : ordre aux unités sélectionnées (attaque si un ennemi
     est sous le curseur, sinon déplacement de groupe) ;
   - **ordre de déplacement > attaque de base** (2026-11-01) : l'unité
     n'attaque plus en chemin, et son attaque de base visible est coupée
     net (animation quittée à la frame suivante, fondu de 0,05 s) :
     - attaque **à élan** (`attackWindup` : Piquier, Vengeur) encore en
       cours : annulée **avant l'impact**, sans dégât ni tirage, recharge
       rendue ;
     - attaque déjà résolue (toutes les autres unités, dont le coup part au
       premier pas, ou élan terminé) : dégâts conservés ; la flèche visuelle
       qu'un Archer n'a pas encore lâchée est supprimée ;
     - la Provocation reste prioritaire sur l'ordre ; sorts (Boule de feu,
       soin de l'Oracle) et Provocation ne sont pas interrompus ;
   - **S** : Stop, les unités sélectionnées passent en Garde ;
   - **Q** : tir de la Baliste en mode MANUEL, sans effet en AUTO (voir §5) ;
   - caméra : Maj + clic droit pour pivoter, clic gauche + clic droit pour
     déplacer, molette pour zoomer (détail dans `EDITOR.md`, §13).

   **Début de partie** (vraie run et « Tester le scénario ») : les
   ennemis avancent (en Mode survie, seul le premier groupe de la vague est
   présent, les autres arrivent en renfort, §10) ; les unités du joueur
   présentes au lancement sont en **Garde** dès le premier pas : elles
   restent sur place et ne réagissent qu'à un ennemi entrant dans leur
   aggro, ou à un ordre (le pas d'ouverture d'une case de l'ancien jeu en
   manches a été retiré le 2026-11-05, G41). Les unités produites ensuite par
   une Caserne ou un Camp d'archerie passent directement en Garde, sans ce
   pas.
5. **Vague repoussée** (`completeSurvivalWave`) : quand tous les groupes
   de la vague sont apparus et qu'aucun ennemi ne reste, la run
   **continue sans écran** et **sans aucun gain** (2026-11-20, G59 : la
   récompense d'équipement de G46 est retirée ; ni or, ni ressource, ni
   expérience, ni item ; l'ancien +5 or avait déjà disparu), record de
   vague et point de talent éventuels enregistrés (méta-progression, autre
   déclencheur : voir G59), bannière « Vague N repoussée ! », compte à
   rebours de la vague suivante (§10). Aucun
   agrandissement de la carte, aucun bilan de manche (retirés le
   2026-11-04, `DESIGN_DECISIONS.md` G40).
6. **Défaite** (`endSurvivalRun`) : immédiate dès que la base du joueur
   est perdue, c'est-à-dire l'**Hôtel de ville détruit** depuis le 2026-12-01
   (décision d'Antoine ; la Baliste du 2026-11-02 au 2026-12-01 ; un camp sans
   Hôtel de ville, « Tester le scénario », garde la Baliste ; `World.isBaseLost` ;
   `countsForDefeat` et `countCombatants` ne servent plus qu'à l'information).
   La mort du Héros ne termine rien : il revient à l'Hôtel de ville, au point
   d'apparition des recrues de sa cour (§6 bis) ; l'armée, les Balistes et les
   autres bâtiments peuvent tomber entièrement. Bannière « Vague N — Défaite »,
   record et premier point de talent sauvegardés, monde vidé, HUD masqué, écran
   « Partie terminée » (« L'Hôtel de ville est tombé ») puis « Retour au menu
   principal ». Les vagues marchent sur l'Hôtel de ville.
7. **Abandon** (Échap → Quitter → confirmation) : retour au menu. Les gains de
   méta-progression déjà obtenus pendant la run restent acquis (ils sont
   sauvegardés à chaque vague repoussée), mais **aucune récompense
   supplémentaire n'est accordée à l'abandon**.
### Fiche d'entité

Sources : `run/entityInfo.ts`, `ui/entityInfoPanel.ts`, `main.ts`
(`currentEntityInfo`, `updateEntityInfoPanel`).

Une fiche compacte décrit ce que le joueur a sélectionné. Elle n'existe pas
dans l'éditeur.

**Héros seul sélectionné** (2026-11-06, G50, décision d'Antoine ; aucune fiche du
2026-11-02 à G50) : **portrait et nom seulement**, ni PV, ni statistiques, ni bonus. Le HUD
RPG (barres, sorts, inventaire) et le bouton Construire ne changent pas ; ses statistiques
sont dans l'inventaire (touche I). Dans un groupe, la fiche du groupe reste.

**Raccourcis de production** (2026-11-06, G50, décision d'Antoine) : sur tout producteur
sélectionné, les unités de sa liste prennent **A, Z, E, R** dans l'ordre
(`PRODUCTION_HOTKEYS`, `productionHotkey`, `data/production.ts`), affichés sur le bouton
(« [A] Villageois — 50 nourriture · 8 s » depuis G64 ; 5 or avant) : même action que le bouton (ressources, paiement, file,
niveau, unlocks). Une unité garde sa touche quand une autre se débloque ; la 5e n'en a pas.
Inactifs dans un champ de saisie, l'éditeur, sous un écran, l'inventaire, une récompense,
en placement ou en ciblage (ralliement, sort). **Priorité** : la touche va à la production
seulement si le bouton existe, même grisé ; sinon elle garde son rôle : **A / E zooment**
(conflit assumé : un producteur sélectionné ne zoome plus au clavier, la molette reste),
**R** tourne en placement, recentre la caméra sinon. Plusieurs bâtiments du même type
sélectionnés : le bâtiment principal seulement, comme le bouton (limite).

> Depuis le 2026-11-04, il n'y a plus de préparation : là où cette section
> distingue encore « en préparation » et « en bataille », lire « en jeu,
> sur un bâtiment terminé » pour les boutons (améliorer, rechercher,
> produire) et « en jeu » pour les états dynamiques.

- **Sélections prises en charge** :
  - préparation : unité seule, groupe, Mine, Caserne, Forge, Baliste ;
  - bataille : unité alliée seule, groupe allié, unité ennemie inspectée,
    groupe d'ennemis inspectés, Mine, Caserne, Forge, Baliste (voir
    ci-dessus).
- **Valeurs** : ce sont celles réellement utilisées par le jeu, à l'**échelle
  du joueur** (PV et dégâts divisés par 10, comme les barres de vie), jamais
  les valeurs internes ×10. En préparation, elles sont recalculées avec les
  mêmes fonctions que l'apparition en bataille. En bataille, elles sont lues
  sur l'entité.
- **Niveau** : le titre devient « Nom — Niv. N » pour une entité qui a
  réellement un niveau d'amélioration : unités du joueur (niveau de
  production propre à chaque unité, §14), Baliste (niveau de Forge), chaque
  Mine et Caserne (niveau propre, §6), et en vraie
  bataille les Fantassins, Archers et Mages ennemis (niveau de vague,
  §10). Le niveau interne commence à 0 ; l'affichage commence à **Niv. 1**.
  Pas de niveau pour la Forge, la Sentinelle ennemie, ni les ennemis de
  « Tester le scénario ». Un groupe d'un seul type reprend ce niveau sur sa
  ligne de composition, seulement si tous ses membres ont le même. Une
  unité du joueur affiche aussi son **coût** (celui de son niveau) et sa
  population.
- **Contenu** (titre, camp, PV actuels / max avec une barre de PV) :
  - **Fantassin, Archer, Sentinelle, Piquier, Vengeur** : dégâts, portée (« Mêlée » ou en
    cases), cadence, vitesse, et l'esquive quand elle est non nulle. Ni rayon,
    ni aggro, ni chance de rater ;
  - **Mage** : PV et vitesse, puis la section **Attaque — Boule de feu**,
    son attaque affichée : dégâts (amélioration comprise), portée 2–6 cases,
    recharge. Son coup de repli au contact n'est pas affiché ;
  - **Sentinelle** : section **Provocation** : recharge, rayon, bouclier
    par ennemi provoqué (amélioration comprise) ;
  - **Oracle** : dégâts de repli, portée, cadence et vitesse comme le
    Fantassin, puis la section **Soin** : soin, portée, incantation,
    recharge ;
  - en bataille, chaque capacité indique son état (Prête, Recharge x.x s,
    Incantation, « Dans x.x s » pendant le verrou initial de la
    Provocation), et un bouclier actif s'affiche sous la barre de PV ;
  - **Mine** : PV, production (« 3 à 7 or »), fréquence (« toutes les
    60 s »), en jeu « Prochaine tranche : dans N s », et emprise. En préparation, aussi l'effet du niveau suivant et le bouton
    **« Améliorer la mine — N or »** (§6) ;
  - **Caserne / Camp d'archerie / Sanctuaire / Église / Écurie / Hôtel de ville**
    (bâtiments de production, 2026-11-04 ; l'Hôtel de ville produit le
    Villageois depuis le 2026-11-08 ; l'Auberge recrute le Paladin depuis le 2026-11-21, G63,
    « [A] Paladin — 150 nourriture, 50 or · 20 s » depuis G64) : « Nom — Niv. N » (Caserne,
    Sanctuaire, Église), PV, unités produites, emprise, puis les boutons de
    la **file de production** (« [A] Nom — N or · T s », un par
    unité productible, désactivé si l'or manque ou si la file est pleine),
    les ordres en cours (unités, amélioration, recherche ; clic : annuler,
    or et stock rendus), la ligne du niveau suivant (« Niv. 2 | débloque :
    Homme d’armes » à la Caserne, « Niv. 2 | Archers : +50 PV, +8 dégâts »
    au Camp d'archerie, bonus du Mage au Sanctuaire, du Cavalier à
    l'Écurie), **« Améliorer Niv. 2 — N or · 20 s »**, point de ralliement
    et réparation (§6 sexies). La Caserne Niv. 2 liste aussi sa
    technologie « Entraînement des hommes d’armes » (§14). Plus aucune
    mention « par manche » ni « En attente : N » ;
  - **Forge** : PV, emprise et ses **technologies** (§14) : une ligne par
    technologie avec son état (« Terminé — effet », « En recherche ») ou un
    bouton **« Rechercher : Armes forgées I — 20 or, 20 bois, 10 pierre ·
    30 s »** ; un chantier n'a rien de tout cela. Plus d'écran « Ouvrir la
    Forge » (2026-11-05) ;
  - **Tour** : « Tour — Niv. N », PV, dégâts, portée, cadence (« 1 tir /
    2.5 s ») et emprise. En préparation, aussi l'effet du niveau suivant
    (« +120 PV, +15 dégâts ») et le bouton **« Améliorer — N or »** (§6) ;
  - **Église** : « Église », PV, unités produites (Oracle, Vengeur) et
    emprise ; plus d'amélioration (placeholder retiré le 2026-11-05) ni de
    soin de l'armée (G41) ; le bouton « Améliorations de l'Église »
    (parchemins) n'existe plus (§9) ;
  - **Baliste** : PV, dégâts par carreau, portée (« 25 cases » depuis le 2026-11-30), recharge,
    carreaux par volée. En préparation : PV max / max,
    « Mode : Automatique au début de la bataille » et « Prête pour la
    bataille ». En bataille : PV de l'entité, mode de tir (« Automatique ·
    Cible : Ennemi le plus proche » ou « Manuel · Tir : Q vers le
    curseur »), ligne « Niv. N+1 | +10 % dégâts, +15 % PV » et
    bouton **« Améliorer Niv. N+1 — pierre, or · 20 s »** (§14, 2026-11-05 ; rangs N1 → N10 depuis le
    2026-11-30 : grisé avec « Requiert le niveau N+1 de la ville » tant que la ville n'y est pas ; ses
    ordres en file s'annulent comme ceux d'un producteur), bouton
    **« Passer en manuel » / « Passer en
    automatique »** (désactivé si elle est détruite), et état dynamique
    `PRÊTE`, `RECHARGE x.x s`, `EN VOL` ou `DÉTRUITE`, issu de la même
    source que le HUD de la Baliste ;
  - **Groupe** (allié sélectionné ou ennemis inspectés) : nombre d'unités,
    composition par classe (« 3 Fantassins »), PV cumulés actuels / max et
    nombre de blessées. Aucune moyenne de dégâts, de portée ou de vitesse.
    En bataille, seules les unités vivantes encore sélectionnées ou
    inspectées comptent.
- **Durées** : au dixième, sans « .0 » superflu (`0.4 s`, `5.5 s`, `12 s`).
  Les durées restantes suivent le format du HUD de la Baliste (`1.7 s`).
- **Héros** (2026-11-02) : **aucune fiche** quand il est sélectionné seul (un
  groupe qui le contient garde la fiche du groupe) ; ses statistiques sont
  dans son **inventaire** (touche **I** ou bouton « Inventaire (I) » de son
  encart) : PV, mana, dégâts, portée, cadence, vitesse, expérience, sac,
  sorts, et une section **Équipement** (vide : « les objets récupérés
  pendant la run apparaîtront ici »). Le jeu continue pendant qu'il est
  ouvert ; I, Échap ou × le referment (`ui/heroInventory.ts`).
- **Emplacement** : en haut à **droite** depuis le 2026-11-02, sous le compteur
  FPS (`right: 12px; top: 40px` ; en haut à gauche avant), 354 px de
  large, même style sombre que le HUD de la Baliste, liseré à la couleur du
  camp. Le titre est en grand (18 px) ; les lignes et les boutons sont à la
  taille du reste de l'interface (13 px).
- **Visibilité** : masquée sans sélection, en pause, sous la boutique ou la
  Forge,
  pendant le placement d'un bâtiment, pendant la transition de
  fin de vague, dans les menus et dans l'éditeur.
- **Clics** (2026-11-05, G47) : la fiche prend les clics posés sur elle ; un
  clic droit sur la fiche ne commande rien au monde. Avant, elle laissait
  passer les clics hors de ses boutons. La molette sur la fiche ne zoome plus.
- **Mise à jour** : immédiate à chaque changement de sélection, sinon environ
  10 fois par seconde. Le DOM n'est reconstruit que si la forme de la fiche
  change.
- **Morts et destructions** : une unité morte quitte la sélection ou
  l'inspection, avec son anneau et sa barre ; la fiche disparaît quand plus
  rien n'est sélectionné. Une Mine, une Caserne ou une Forge détruite n'est
  plus inspectée. La Baliste détruite reste inspectable, avec l'état
  `DÉTRUITE`.

## 3. Unités

Sources : `data/units.ts`, `run/runState.ts` (`KILL_REWARD`).

Sept unités existent. Les quatre premières sont communes au joueur et à
l'ennemi ; l'Oracle, le Piquier et le Vengeur sont réservés au joueur. Le
**Héros**, unique et gratuit, est décrit au §6 bis, comme les deux
cavaleries (Cavalier léger, Razzieur), présentes seulement dans le
bestiaire et l'éditeur.

Grille G65 (2026-11-22, PROVISOIRE, §6 quindecies). « Coût de base » est la
valeur de l'unité (XP de la ville à sa mort) ; le prix de recrutement est
`recruitCost` (§6 quattuordecies).

| Unité | Coût de base | PV | Dégâts | Portée / aggro | Cadence | Raté |
|---|---|---|---|---|---|---|
| Fantassin (Homme d'armes) | 2 | 120 | 8 | 0,95 / 9 | 1,0 s | 12 % |
| Archer | 3 | 70 | 9 | 6 / 10 | 2,0 s | 5 % |
| Mage | 10 | 120 | 8 (mêlée de repli) | 0,95 / 10 | 2,0 s | 30 % |
| Sentinelle | 20 | 1 200 | 8 | 0,95 / 9 | 1,5 s | 12 % |
| Oracle | 15 | 70 | 4 (mêlée de repli) | 0,95 / 10 | 2,0 s | 30 % |
| Piquier | 1,5 | 100 | 6 | 1,4 / 9 | 1,2 s (élan 0,3 s) | 8 % |
| Vengeur | 25 | 240 | 16 | 0,95 / 9 | 0,6 s (élan 0,2 s) | 10 % |
| Villageois (2026-11-03) | 5 | 60 | 0 (aucune attaque) | 0,95 / 0 | 1,6 s | 0 % |
| Cavalier léger (Écurie, 2026-11-03) | 15 | 430 | 24 | 1,2 / 10 | 1,3 s | 10 % |

- **Mage** :
  - s'arrête à 6 cases de sa cible (`engageRange`) **s'il peut attaquer
    d'où il est** (2026-11-20, G60) : cible entre 2 et 6 cases, ou au contact
    du bâton, ou une autre cible valide de la Boule de feu ;
  - capacité **Boule de feu** : 28 dégâts (4 avant G65) à chaque ennemi touché, rayon 2,
    portée 2 à 6, recharge 5,5 s, incantation 0,6 s, recul d'une case.
- **Unités à distance près d'un obstacle** (Archer, Mage ; Traqueur et
  Féticheur ennemis, même code ; 2026-11-20, G60, KI-87 ; **validé par
  Antoine après essai en jeu le 2026-11-21**) :
  - une unité à distance s'arrête seulement si son attaque est permise d'où
    elle est (portée, et ligne de tir dégagée pour l'Archer) ;
  - sinon elle rejoint le **point de tir** accessible le plus proche (Archer
    dont le tir est coupé par un bâtiment ; Mage à moins de 2 cases d'une
    cible derrière une palissade, qui recule ; cible sans aucune route) ;
    pendant ce trajet, elle ne tire pas dans l'obstacle et garde sa cible ;
  - Mage à moins de 2 cases d'une cible sans obstacle entre eux : il finit
    l'approche et frappe au bâton (repli au corps à corps) ;
  - sans route ni point de tir (porte verrouillée, cible hors de portée de
    tout l'intérieur) : elle ne bouge plus et écarte cette cible 2 s, puis
    la reconsidère ; une attaque ciblée échoue (« inaccessible ») ;
  - palissades et portes ne coupent toujours pas les tirs ; les unités de
    mêlée gardent leur poursuite d'avant (limites : `KNOWN_ISSUES.md` KI-87).
- **Poursuite autonome au corps à corps et détours** (2026-12-05, vidéo d'Antoine, KI-162) : une unité de mêlée qui
  poursuit seule une cible (Garde, défense locale, assaut ; pas un ordre d'attaque du joueur, ni une Provocation, ni
  un garde de camp) ne suit plus une route dont un point s'éloigne de la cible au-delà de son aggro (le ciblage la
  lui ferait lâcher en chemin) : elle écarte cette cible 2 s, comme une unité à distance sans route, et la reprend
  tout de suite si elle revient à sa portée d'attaque. Les détours qui restent dans l'aggro ne changent pas ; sans
  aucune route, repli d'avant (évitement local).
- **Sentinelle**, capacité **Provocation** :
  - force les ennemis proches à la cibler (rayon dérivé de celui de la
    Boule de feu, environ 4,6 cases) ;
  - gagne un bouclier de 25 par ennemi provoqué (3 avant G65), pendant 10 s ;
  - recharge 12 s, et indisponible pendant les 7 premières secondes de la
    bataille.
- **Oracle** (2026-11-01, valeurs PROVISOIRES sauf le coût, voir
  `DESIGN_DECISIONS.md` B7) : population 2, vitesse 2 cases/s, rayon 0,44 ;
  s'arrête à 3,5 cases de sa cible ennemie (`engageRange`) ; capacité
  **Soin** :
  - soigne l'allié blessé à 4,5 cases ou moins dont la part de PV est la
    plus faible (puis le moins de PV, le plus proche, le plus petit id) ;
    jamais lui-même ni un bâtiment ; un soin déjà en incantation par un
    autre Oracle compte comme rendu ;
  - incantation de 1 s, puis **15 PV rendus à la fin** (2 avant G65) de l'incantation
    (plafonnés aux PV max) ; recharge 4 s depuis le début de l'incantation ;
  - cible morte, invalide ou à plus de 5,5 cases à la fin : soin perdu,
    recharge conservée. Oracle tué pendant l'incantation : rien n'est
    soigné ;
  - sans allié blessé, il n'incante pas et garde sa recharge ;
  - halo doré et « +15 » sur l'allié soigné (`render/healVfx.ts`), Oracle
    tourné vers lui pendant l'incantation ; pas de télégraphe au sol.
- **Piquier** (2026-11-01, valeurs PROVISOIRES, `DESIGN_DECISIONS.md` B8) :
  population 1, 2 cases/s, rayon 0,45. Lance et petit bouclier ; sa portée
  de 1,4 lui permet de frapper depuis le deuxième rang. Coup d'estoc
  résolu 0,3 s après le début du geste (élan).
- **Vengeur** (2026-11-01, valeurs PROVISOIRES, B9) : population 3,
  2,6 cases/s, rayon 0,5. Deux épées ; coup résolu 0,2 s après le début du
  geste, 16 dégâts par coup, environ 25 par seconde (cadence réelle 0,633 s, voir
  `KNOWN_ISSUES.md` KI-30). Ni bouclier ni capacité.
- **Élan** (`attackWindup`, Piquier et Vengeur seulement) : le rate,
  l'esquive et les dégâts arrivent à la fin de l'élan, sur la cible
  verrouillée au départ, si elle est vivante et à portée (+0,2 case) ;
  sinon le coup est perdu. Le cooldown part au début du geste. Un ordre
  de déplacement pendant l'élan l'annule (§2). Les autres unités frappent
  toujours au premier pas.
- **Valeur au kill et à la revente** (`KILL_REWARD`) : Fantassin 1, Archer
  1,5, Mage 5, Sentinelle 20, Oracle 7,5, Piquier 0,75, Vengeur 12,5.
- Le coût payé en partie est le **coût de base** de l'unité, fixe : aucune
  technologie ni aucun niveau ne le change (2026-11-05, G41 ; avant, le
  niveau de production de la Forge le renchérissait). La fiche du bâtiment
  producteur l'affiche (« [A] Nom — N or · T s »).

## 4. Déblocage des unités

Sources : `data/buildings.ts` (`recruitmentUnlock`), `data/production.ts`
(`producibleUnits`).

Depuis le 2026-11-04, une unité du joueur ne s'obtient que par la **file de
production d'un bâtiment** (§6 sexies) : la seule condition est de
posséder ce bâtiment, terminé et vivant, au niveau requis
(`RecruitmentUnlockConfig.minLevels`), et de payer son coût. C'est la
**seule** règle depuis le 2026-11-05 : le déblocage par victoire a été
retiré (G41).

| Unité | Bâtiment |
|---|---|
| Piquier | Caserne |
| Homme d'armes | Caserne Niv. 2 (décision d'Antoine) |
| Archer | Camp d'archerie |
| Mage | Sanctuaire (Église jusqu'au 2026-11-03) |
| Oracle, Vengeur | Église |
| Cavalier léger | Écurie (§6 nonies) |
| Villageois | Hôtel de ville (2026-11-08 ; Auberge du 2026-11-03 au 2026-11-08, §6 nonies) |
| Sentinelle | Aucun bâtiment ne la produit : unité **dormante** (définie, jamais recrutée) tant que son bâtiment, son rôle et son coût ne sont pas décidés (`ROADMAP.md` §6 quater) |

- **Déblocage par victoire : retiré** (2026-11-05, G41, décision
  d'Antoine) : `playerUnlockMode`, `defeatedEnemyUnitIds`,
  `registerEnemyDefeat` et `canPlayerRecruitUnit` n'existent plus ; une
  ancienne sauvegarde qui contenait `defeatedEnemyUnitIds` se charge
  normalement (clé ignorée).
- `MAGE_UNLOCK_WAVE` (`config/constants.ts`) ne règle que l'**apparition des
  Mages ennemis**.

## 5. La Baliste (tour du joueur)

Sources : `config/constants.ts` (`PLAYER_ARROW_*`), `data/buildings.ts`, `data/ballistaUpgrade.ts`,
`run/ballistaStats.ts` (valeurs effectives du tir), `sim/playerArrow.ts`, `sim/ballistaAuto.ts` (mode
AUTO), `render/ballista.ts`, `render/ballistaImpactVfx.ts`, `main.ts`.

- **Bâtiment** : 600 PV de base (25 avant G65). Une fois détruite, elle ne tire plus. Depuis le 2026-12-01
  (décisions d'Antoine), elle n'est **plus la condition de défaite** (l'Hôtel de ville, §2) et elle est
  **au menu Construire** : 30 or, 20 bois, 50 pierre (deux fois la Tour), ville niveau 1, sans limite de
  nombre, 12 s de chantier, emprise 2,4 × 2,4 (valeurs provisoires). Le camp de départ garde la sienne,
  déjà bâtie. Chaque Baliste construite porte son propre engin (clone de l'engin du jeu), sur la
  plate-forme de son rang, caché pendant le chantier ; son fantôme de pose aussi.
- **Plusieurs Balistes** (2026-12-01) : chacune tire **seule** (mode AUTO), avec **sa** cible et **sa**
  recharge (`PlayerArrowState.cooldowns`, par id de Baliste). Le rang est commun à toutes (une seule
  amélioration à la fois, commandée depuis n'importe laquelle ; PV de toutes mis à jour).
- **Position** : celle de la carte (`MapDef.ballista`, sinon le repli
  historique du coin), dans le Mode survie comme dans l'éditeur et « Tester
  le scénario ». Pour l'arène du Mode survie : (0.5, 15.5). Le joueur ne la
  place ni ne la déplace ; pendant la run, elle ne bouge qu'à l'étape C de
  l'agrandissement, en reculant d'une case avec le camp joueur (§11).
  Voir `EDITOR.md` §16 pour l'éditeur.
- **Tir** : un carreau en arc vers un point du sol, résolu à l'arrivée
  (ennemi le plus proche du point visé dans le rayon d'impact).
  - **Tir brutal** (2026-12-01, décisions d'Antoine, valeurs provisoires) : **60 dégâts** toutes les
    **5 s** (`PLAYER_ARROW_DAMAGE`, `PLAYER_ARROW_COOLDOWN` ; 24 dégâts toutes les 2,31 s avant), un
    seul carreau, +10 % de dégâts par rang (N10 : 114).
  - **Étourdissement** : la cible touchée qui survit est étourdie **0,5 s, +0,05 s par rang** (N10 :
    0,95 s ; `Entity.stunTimer`) : elle ne bouge plus, n'attaque plus (un élan en cours est perdu) et ne
    lance aucune capacité. Pas de recul.
  - **Impact** (rendu seulement) : onde au sol, éclats de terre et de pierre, nuage de poussière, étoiles
    jaunes qui tournent au-dessus des unités étourdies ; légère secousse de la caméra sur les coups de la
    Baliste **reprise en main** seulement (plusieurs Balistes en automatique la secoueraient sans cesse).
  - **Vitesse 40 cases/s** et **trait tendu** depuis le 2026-12-04 (demande d'Antoine, valeurs provisoires ;
    `PLAYER_ARROW_SPEED`, 13,5 avant) : 0,25 s de vol à 10 cases, 0,63 s à la portée maximale (1,85 s avant).
    Hauteur de l'arc au sommet : **0,6** (3,5 avant), purement visuelle, lue dans `public/projectiles.json`
    (éditeur d'équipement, section Projectiles ; valeur d'origine `PLAYER_ARROW_ARC_HEIGHT`). Rayon d'impact 0,63.
  - **Portée maximale fixe de 25 cases** depuis le 2026-11-30 (décision d'Antoine, comme la Tour ; 22,6 avant,
    `PLAYER_ARROW_RANGE`, 18 avant le 2026-11-06), la même en AUTO et en MANUEL, mesurée du centre de la Baliste au
    point visé. Depuis sa place dans le noyau, elle atteint toute l'enceinte : ennemi
    devant les 4 portes à 11,4, 12,7, 20,3 et 21,1 cases, contre le bout de palissade
    le plus lointain à 22,58 cases, dans les 4 rotations. Un tir hors de portée est refusé sans toucher à la
    recharge.
  - Le tir d'une Baliste est refusé pendant **sa** recharge et tant que son carreau précédent est
    encore en vol.
  - La Baliste ne tire jamais hors bataille, en pause ni pendant la
    transition de fin de vague.
- **Modes de tir** : chaque bataille commence en **AUTO** pour toutes les Balistes (y compris
  « Tester le scénario »). « Passer en manuel » sur la fiche d'**une** Baliste (clic sur sa base) la
  reprend en main : elle seule tire sur Q, les autres restent en AUTO ; passer une autre Baliste en
  manuel rend l'automatique à la première (décision d'Antoine du 2026-12-01). Les deux modes utilisent
  la **même fonction de tir** et la **même recharge** : changer de mode ne modifie jamais la recharge et
  ne donne aucun tir supplémentaire.
- **Mode AUTO** (`sim/ballistaAuto.ts`, décidé à chaque pas fixe) :
  - chaque Baliste cible l'unité ennemie vivante valide la plus proche d'**elle** **dans
    sa portée** (jamais un bâtiment ; égalité tranchée par l'id) ; personne
    à portée : aucun tir ;
  - une cible acquise est conservée tant qu'elle reste valide et à portée ;
    à sa mort ou si elle sort de portée, la plus proche suivante à portée
    est choisie ;
  - un point anticipé au-delà de la portée n'est pas tiré : la Baliste
    attend le pas suivant ;
  - tir anticipé déterministe : la vitesse de la cible est celle observée
    au dernier pas fixe (`(x − prevX) / dt`, plafonnée à 2 × sa vitesse
    de marche) ; la prédiction résout l'interception carreau / cible en
    ligne droite (plus petite racine positive de
    `|P + V·t − O| = vitesse du carreau × t`, repli sur distance / vitesse
    sans solution) et vise `P + V·t`, avec `t` plafonné à 2,5 s. Une
    cible qui change de direction après le tir peut être ratée ;
  - Q est sans effet ; le réticule est masqué et la Baliste s'oriente vers
    sa cible.
- **Mode MANUEL** : aucun tir automatique. Un appui sur **Q** tire vers le
  point du sol sous le curseur, recalculé au moment de l'appui (la caméra a
  pu bouger depuis le dernier mouvement de souris).
  - Point visé au-delà de la portée : tir refusé, recharge intacte ; le
    réticule devient rouge.
  - Q est sans effet quand le focus est dans un champ de saisie. La
    répétition automatique du clavier ne déclenche pas de tir.
  - Tirer ne modifie ni la sélection des unités, ni un rectangle de
    sélection en cours, et n'émet aucun ordre.
- **Talents « Tir rapide » et « Mitraillette »** : retirés le 2026-12-01 avec le tir brutal (points
  rendus, §12). Maintenir Q ne tire qu'une fois.
- **Amélioration de Forge « Baliste »** : voir §14.
- **Réticule** (MANUEL seulement) : un anneau doré discret suit le sol sous
  le curseur pendant la bataille, plus visible quand la Baliste est prête,
  presque transparent pendant la recharge, masqué si elle est détruite. La
  Baliste s'oriente vers lui.
- **HUD de la Baliste** (`ui/ballistaIndicator.ts`), unique, en bas au
  centre, visible en bataille hors pause :
  - `AUTO BALISTE — <état>` (préfixe vert) en AUTO, `[Q] BALISTE — <état>`
    en MANUEL, avec l'état `PRÊTE`, le temps de recharge
    restant (`1.4 s`), `EN VOL` (recharge terminée mais volée précédente
    encore en vol) ou `DÉTRUITE` (bloc grisé) ;
  - une barre de recharge intégrée, calculée sur la recharge **effective**
    (bonus de cadence compris) : pleine et dorée quand la Baliste est
    prête, pleine en vol, vide si elle est détruite ;
  - en petit, le nombre d'unités sélectionnées (ligne masquée quand rien
    n'est sélectionné).

## 6. Bâtiments gameplay : Caserne, Camp d'archerie, Forge, Tour et Église (Mine retirée le 2026-11-30)

Sources : `data/buildings.ts`, `run/buildingUpgrades.ts`, `data/production.ts`,
`run/buildingUpgradeEffects.ts`, `sim/systems/buildingProduction.ts`,
`sim/systems/buildingAttack.ts` (tir de la Tour), `render/projectiles.ts`,
`run/productionOrders.ts` (commandes de la file : unités, améliorations,
technologies, Baliste), `main.ts`.

Ils s'achètent en Or, bois et pierre par le menu **Construire** du temps
réel (§6 bis) ; la Boutique et son onglet « Bâtiments » n'existent plus
(2026-11-04, §8).

- **Achat** : choisir le bâtiment dans le menu Construire passe en mode
  placement ; le coût n'est payé qu'au clic de confirmation sur un
  emplacement valide ; Échap ou clic droit annule sans rien payer. Le
  bâtiment est d'abord un **chantier**, bâti par le Héros (§6 bis).
- **Placement libre** (2026-11-06, G48, décision d'Antoine) : la grille reste
  technique (carte, terrain, obstacles, ressources, navigation), elle ne
  contraint plus la pose. Le centre d'un bâtiment est le point visé, à
  coordonnées flottantes, sans arrondi ; le fantôme suit la souris en continu,
  plaque verte / rouge de l'**empreinte réelle** dessous. Pour tous les
  bâtiments standards (la Palissade garde son tracé A → B). Refus par géométrie
  continue (`run/buildingPlacement.ts`) : autre bâtiment, chantier, structure
  bloquante, baril, source debout, mur, porte, unité vivante ; eau, pente, hors
  carte d'après les cases que l'empreinte touche vraiment. **Marge de pose
  0,2 case** (PROVISOIRE) : deux bâtiments peuvent être très proches sans se
  traverser. Héros et Villageois : une seule voie.
- **Rotation** : **R** pendant le placement, par pas de **15°**, cumulatif
  (Ctrl+molette aussi, dans les deux sens ; 45° avant). L'empreinte suit :
  collision, ligne de vue, sélection et navigation utilisent le rectangle
  tourné. Hors placement, R remet la caméra, comme avant. Maj reste réservée à
  la pose répétée. **Écart au hasard** (2026-12-05, demande d'Antoine, son choix : villes plus organiques, façades
  lisibles) : chaque pose démarre à −30°, −15°, 0°, +15° ou +30° tiré au hasard ; en pose répétée (Maj), nouvel
  écart à chaque bâtiment, tours de R gardés ; `?pose=droite` : toujours 0° (tests en jeu, qui l'ajoutent d'office).
- **Navigation** : toujours en grille, dérivée de l'empreinte : toute case
  touchée par l'empreinte + **marge de navigation 0,2** (PROVISOIRE) est
  bloquée, chantier compris. Le centre d'une case libre est donc à 0,7 case au
  moins du bâtiment, le corps le plus large du jeu : un passage trop étroit se
  ferme de lui-même. Limite : KI-73. **Couloirs entre bâtiments** (2026-12-05, KI-175) : une case bloquée par la
  seule marge, pincée entre deux obstacles différents (voisins opposés), est rouverte si un point de la case est à
  0,7 case au moins de tout bâtiment et des cases pleines voisines ; le chemin passe par ce point. Un écart de 1,5
  case laisse ainsi passer un Cavalier, quel que soit son calage sur la grille.
- **Récolte à plusieurs : emplacements réservés** (2026-11-06, G50, valeurs PROVISOIRES,
  `sim/harvestStands.ts`) : arbre 1 × 1, **4 emplacements** cardinaux ; gisement 2 × 2, **8**, deux
  par côté ; jamais un coin ni le même point. Une unité (Héros compris) réserve le plus proche
  à pied (6 cases de la source), s'y place et y reste **ancrée** : la séparation ne la pousse plus.
  Une unité de la boucle de récolte qui passe (vers son emplacement, vers le dépôt) traverse
  un Villageois ancré (KI-75). Libéré à l'annulation, au départ au dépôt, à l'épuisement, à la mort,
  à un autre ordre ; au retour, il en reprend un, pas forcément le même. **Surplus manuel**
  (`findRedirectHarvestSource`) : sans attente, il se reporte sur une source du **même type** (jamais
  du bois vers la pierre ou l'or), visible, non saturée, à 8 cases au plus de la source visée
  (`HARVEST_REDIRECT_RANGE`) et 16 cases à pied au plus (`HARVEST_REDIRECT_MAX_WALK`) ; la plus proche à
  pied, égalité : l'id. Rien : Garde et « Aucun emplacement de travail disponible » (un message à la fois),
  puis autonomie après 1 s. **Autonome** : une source dont les emplacements sont tous engagés n'est pas proposée.
  En bosquet, les arbres voisins ferment des emplacements : le bosquet garanti du camp en a 12 pour 7
  arbres (1 à 3 par arbre), dont 11 utilisables à la fois (deux arbres voisins partagent un point) ; sur la carte de la graine 12345, 278 arbres intérieurs n'en ont aucun.
  Mesuré, 60 s, avant → après : 4 sur un arbre 89 → 0 tick de chevauchement ; 8 sur un gisement
  1 408 → 0, 50 → 80 déposés ; 20 sur 6 sources 10 728 → 0, 170 → 34 A*, 75 → 332 déposés ; 0 blocage.
- **Aucune boucle de navigation** (2026-11-06, G49, valeurs PROVISOIRES) : pour
  construire ou réparer, une unité choisit une fois un **point de travail**, le plus
  proche à pied parmi ceux où son corps tient et qu'elle peut rejoindre (des deux côtés
  d'un segment de palissade, sur les quatre côtés d'un bâtiment), et le garde pour
  l'ordre. **Au contact depuis le 2026-11-21** (G62) : le point contre l'emprise
  (0,1 case) passe avant le point à 0,6 case (+1,5 case de marche) et qu'une
  simple case à portée (+2,5) ; l'unité le rejoint avant de travailler, même
  déjà à portée (avant : arrêt dès la portée de 0,8, coups dans le vide) ;
  gênée à portée 0,5 s (place prise), elle travaille là où elle est ; un
  point que son corps ne rejoint pas (à moins de 3 cases, sans progrès 1 s)
  est écarté pour un autre. Pendant le geste, elle regarde le mur frappé. **Watchdog** pour tout ordre qui demande de se déplacer : fenêtre de 1,5 s
  (3 s au contact d'une autre unité), bloquée si elle a bougé de moins de 0,2 case, ou si
  sa route ne raccourcit plus depuis 6 s. Premier blocage : une récupération (nouveau
  chemin, autre point de travail) ; second : ordre abandonné, Garde. Jamais pendant
  une action au contact, un sort, une attaque à portée, un Root, une Provocation ou un
  Tourbillon. Message discret et unique pour un ordre manuel : « Impossible d'atteindre
  le chantier », « la destination » ou « la cible » ; rien pour un ordre automatique.
  **A* limité** : 1 recherche par unité toutes les 0,2 s, 6 par pas de simulation au total ;
  une destination sans route est rejetée sans recherche. **Coût sur le monde ×20** (2026-11-19,
  KI-81, comportement des unités inchangé) : recherches et tests de ligne droite moins chers ;
  groupe de 20 unités mesuré en jeu : pas à l'ordre lointain ~20 ms au lieu de ~28, pas en
  marche p95 ~1,5 ms au lieu de ~5 ; le premier ordre d'une session reste à ~40 ms.
  **Ordres de déplacement successifs** (2026-11-19, KI-82) : un ordre redonné dans la même direction ne
  fait plus s'arrêter l'unité en attendant son nouveau trajet ; elle continue sur le trajet précédent,
  jamais à travers une case devenue bloquée (bâtiment posé, porte verrouillée). Dans une autre direction,
  la recherche part au premier pas disponible.
  **Déplacement commun** (2026-11-19, G57, PROVISOIRE, ressenti à valider) : les unités qui reçoivent
  ensemble un ordre de déplacement (clic droit au sol avec plusieurs unités sélectionnées) voyagent à
  l'allure de la plus lente ; un trou dans la colonne se referme (la tête ralentit jusqu'à 60 %, les
  suivantes rattrapent à leur vitesse) ; une file serrée n'est jamais ralentie ; une unité immobile depuis
  3 s ou à plus de 12 cases n'est plus attendue ; une unité qui arrive, meurt ou reçoit un autre ordre
  quitte le groupe. Le Héros sélectionné avec une armée marche à l'allure de l'armée. Le groupe ne se
  reforme pas en bloc après un passage étroit (file de 12 à 20 cases pour 20 unités en forêt).
- **Déplacement** : aucun ; un bâtiment posé ne se déplace plus (le
  glisser de l'ancienne préparation a disparu avec elle).
- **Persistance** : les bâtiments restent toute la run, avec leurs PV ; un
  bâtiment détruit disparaît de la run. Plusieurs exemplaires de chaque
  bâtiment sont possibles.
- **Survie du camp** : seul l'**Hôtel de ville** compte pour la défaite depuis le 2026-12-01 (la Baliste
  avant ; §2) ; `countsForDefeat` ne sert plus qu'au décompte des combattants.

**Murs** : le **Wall V1** (muraille case par case, porte KayKit, virages,
tracé sur grille) est **supprimé** depuis le 2026-11-02. Le seul mur jouable
est la **Palissade V2**, géométrique et sans grille : voir §6 octies.

- **Dégâts et destruction des bâtiments** (2026-11-01,
  `render/buildingDamageFx.ts`, rendu seul) : fumée légère à 75 % de PV ou
  moins, épaisse et sombre à 40 % ou moins ; foyers, débit et taille des
  volutes proportionnés à l'emprise du modèle. Renforcée le 2026-11-01 :
  légère, gris clair, 1 à 3 foyers, 2 volutes / s / foyer, opacité 0,8
  (gris moyen, 1 à 2 foyers, 0,9 volute / s et 0,35 avant) ; épaisse,
  3,4 volutes / s / foyer, opacité 0,85, plus sombre, plus haute et plus
  large (2,4 et 0,6 avant) ; 48 volutes au plus par bâtiment. À la destruction : secousse,
  affaissement, nuage de poussière, débris low-poly, puis disparition (la
  simulation a déjà retiré le bâtiment). Hasard visuel à graine ; flash,
  fumée et effondrement figés pendant la pause. **Débris** (2026-12-05, demande et choix
  d'Antoine, `render/buildingDebris.ts`, rendu seul) : le bâtiment détruit laisse un **tas de ses propres pièces**
  (modèle d'atelier au rang montré : une partie des poteaux coupés bas et des pierres de fondation restent en place,
  les autres pièces, raccourcies, sont couchées dans l'emprise, plus haut au centre ; 14 à 90 pièces, 4,5 par case),
  couleurs assombries (bois noirci), ombre de contact et brume ; un bâtiment sans modèle d'atelier laisse un tas
  commun de rondins, poutres, planches et pierres ; une pièce de mur laisse les pièces de son module étirées sur sa
  longueur ; un chantier inachevé ne laisse rien. Les débris **restent toute la partie** et ne bloquent rien ; un
  bâtiment, un chantier ou une pièce de mur posé ensuite efface les pièces du tas que couvre son emprise (le reste
  demeure). Rien ne passe d'une partie à l'autre. **Incendie** (2026-12-05, demande d'Antoine) : sous chaque tas, une
  tache de suie translucide drapée sur le relief (charbon, cendre, bord roussi), 0,7 case plus large que l'emprise ;
  1 à 3 filets de fumée très pâle sur les pièces les plus hautes (pièce de mur 1, bâtiment 2, plus de 9 cases 3), une
  volute toutes les 0,9 à 1,7 s, assombrie la nuit, figée en pause, tant que le tas est là ; une construction posée
  par-dessus efface tas, tache et filets couverts (KI-174).
| | Mine | Caserne | Camp d'archerie | Maison | Forge | Tour | Église |
|---|---|---|---|---|---|---|---|
| Coût en partie | 20 | 15 | 15 | 5 | 10 | 20 | 35 |
| PV / emprise | 15 / 2×2 | 25 / 3×3 | 25 / 3×3 | 10 / 2×2 | 15 / 2×2 | 15 / 2×2 | 15 / 2×2 |
| Effet | Produit de l'or (voir ci-dessous) | Produit des Piquiers, et des Hommes d'armes au Niv. 2 (file payée, voir ci-dessous) ; technologie « Entraînement des hommes d’armes » au Niv. 2 (§14) | Produit des Archers (file payée, voir ci-dessous) ; Niv. 2 : Archers +2 PV, +1 dégâts (§14) | +2 population maximale (§2) | Technologies militaires globales : Armes forgées I, Armures forgées I (§14) ; aucun outil, aucun effet passif | Tire des flèches sur les unités ennemies (voir ci-dessous) | Produit l'Oracle et le Vengeur (§4 ; le Mage : Sanctuaire, §6 nonies) ; plus de soin de l'armée (2026-11-05) |

Le coût d'achat est fixe : il ne dépend d'aucune amélioration (une Mine
coûte toujours 20, une Caserne toujours 15).

**Amélioration des bâtiments** (règle du 2026-11-05, G41) :

- deux **portées** (`BuildingDef.upgradeScope`, `run/buildingUpgrades.ts`) :
  - **par exemplaire** (`OwnedBuilding.level`) : Mine (et la Tour jusqu'au 2026-11-30 ; rang de type depuis, voir
    « Tir de la Tour ») — l'effet
    porte sur le bâtiment lui-même ; deux Mines peuvent avoir des
    niveaux différents ; le niveau disparaît avec le bâtiment ;
  - **par type, global à la run** (`RunState.upgrades[buildingId]`) :
    Caserne, Camp d'archerie, Sanctuaire, Écurie — un seul niveau pour tous
    les exemplaires, acquis pour la run (reconstruire ne le perd pas), une
    seule amélioration en file à la fois pour le type ; l'effet porte sur
    leur **roster** (§14) ;
- elle se commande depuis la fiche du bâtiment, en jeu, sur un bâtiment
  terminé (« Améliorer la mine — N or · 20 s », « Améliorer Niv. 2 — N or
  · 20 s » pour les autres ; bouton désactivé si l'or manque, si une
  amélioration est déjà en file ou si la file est pleine) ; **toute**
  amélioration entre dans la file de production du bâtiment, payée au
  clic, et s'applique au bout de `BUILDING_UPGRADE_SECONDS` (20 s,
  provisoire ; §6 sexies) — plus aucune amélioration instantanée (Mine et
  Tour comprises). Le jeu continue ;
- prix : base × 2^niveau, la base étant propre au bâtiment
  (`BuildingDef.upgradeGoldCostBase`) : 25 / 50 / 100 / 200… or pour la
  Mine, 5 / 10 / 20 / 40… pour la Tour ; Caserne, Camp
  d'archerie et Écurie 20 or, Sanctuaire 15 or, pour leur **unique**
  niveau (Niv. 1 → Niv. 2, `BuildingDef.maxUpgradeLevel`) ;
- effets : Mine (tranche d'or) ; Tour (+120 PV, +15 dégâts) ; Caserne Niv. 2 :
  production de l'Homme d'armes
  et accès à sa technologie ; Camp d'archerie Niv. 2 : Archers +50 PV, +8
  dégâts ; Sanctuaire Niv. 2 : Mages +70 PV, +14 Boule de feu ; Écurie : rang
  N1 → N10, +5 % de vitesse de déplacement par rang pour toutes les unités du joueur (depuis le 2026-11-29 ;
  Cavaliers +120 PV, +5 % vitesse avant) — tous **rétroactifs** (unités présentes
  et futures, §14). Valeurs provisoires ;
- un niveau qui augmente les PV max (Tour) augmente aussi les PV
  actuels du même écart : les PV manquants restent les mêmes ; une file
  perdue avec son bâtiment n'est pas remboursée.

**Mine retirée du jeu le 2026-11-30** (décision d'Antoine : « un vieux bâtiment qui n'a plus trop de sens ») : plus
de bouton dans le menu Construire, plus de définition (`BUILDINGS.mine`), plus de production d'or passive
(`data/mineUpgrade.ts` et `run/mineUpgradeEffects.ts` supprimés), plus de fiche ni d'amélioration. Une carte qui posait
une Mine la perd au chargement, avec un message dans le journal (`dropLegacyWalls`, `REMOVED_BUILDING_IDS`). L'or
vient désormais des gisements d'or (or extrait déposé, +20 % par rang du Camp de mineurs), des barils et de l'or de
départ. Les décors KayKit « Mine (bleu) » et « Mine (rouge) » de l'éditeur restent posables comme simples décors.
Ce qui suit décrit la Mine d'avant, pour mémoire.

Production de la Mine (Survie en temps réel, 2026-11-02, jusqu'au 2026-11-30) :

- toutes les **60 s de simulation**, chaque Mine **terminée** et vivante
  produit un montant entier tiré dans la tranche de son niveau : 3 à 7 or au
  niveau 1, puis +2 / +2 par niveau (5 à 9, 7 à 11…) ; premier versement
  60 s après la fin du chantier, puis indéfiniment, **sans plafond** ni lien
  avec les vagues ; la pause arrête le minuteur ;
- le tirage est pseudo-aléatoire et déterministe (générateur à graine,
  re-semé depuis la graine de la bataille) ;
- « +N or » s'affiche au-dessus de la Mine ;
- l'ancien plafond de 5 productions par manche et la pause entre deux
  groupes de renforts (jeu en manches) n'existent plus. La fiche indique
  « Prochaine tranche : dans N s » ;
- un chantier de Mine ne produit rien ; jamais dans « Tester le
  scénario » ; une Mine détruite s'arrête aussitôt.

Production de la Caserne, du Camp d'archerie et des autres bâtiments de
recrutement (Sanctuaire, Église, Écurie, Hôtel de ville depuis le
2026-11-08 ; Auberge : le Paladin depuis le 2026-11-21, G63, §6 tredecies) :

- **Une seule règle depuis le 2026-11-04** : la **file de production
  payée** de la fiche du bâtiment (§6 sexies, `World.queueProduction`,
  `sim/systems/buildingProduction.ts`, `run/productionOrders.ts`). Chaque
  ordre coûte l'or de l'unité (coût de base, fixe) et dure
  `data/production.ts` secondes ; au plus `PRODUCTION_QUEUE_MAX` ordres par
  bâtiment, améliorations et recherches comprises ; une annulation rend
  l'or (et le stock d'une recherche). Même règle en jeu et dans « Tester le
  scénario ».
- **Retiré** : l'ancien quota gratuit « par manche » (`unitsByLevel`,
  `unitsProducedPerWave`, « 1 Piquier par manche », « En attente : N »)
  n'existe plus, ni dans le code ni dans les fiches (`DESIGN_DECISIONS.md`
  G40). Plus aucune unité n'apparaît gratuitement au début d'une vague.
- **Population et cases** : une unité dont la durée est écoulée attend
  une place de population libre et une case libre autour de l'emprise ;
  elle sort dès que les deux sont réunies. Les bâtiments se servent dans
  l'ordre stable des entités. Ordre des cases (`findFreeAdjacentCells`) :
  devant la façade d'abord (face +Z du modèle tournée avec le bâtiment),
  puis les côtés, l'arrière en dernier. Depuis le 2026-11-29, un bâtiment
  habillé par un modèle d'atelier (Caserne, Auberge) sort ses unités devant
  son **entrée** (ancre `entree` du modèle, avec sa rotation : la case
  libre la plus proche du seuil d'abord) ; sinon, l'anneau proche d'abord,
  puis le milieu de la façade.
- **Bonus** : les unités produites reçoivent les stats effectives de la
  run (talents, niveau de leur producteur, technologies, §14) ; les unités
  déjà présentes les reçoivent aussi quand la run progresse (rétroactif).
- **Comportement** : elles passent directement en Garde, ou marchent vers
  le point de ralliement s'il existe (§6 sexies).
- **Persistance** : ils **ne rejoignent pas** l'armée qui persiste entre les
  vagues.
- **Modèles** : la **Caserne** et le **Camp d'archerie** sont en **4 × 4**
  depuis le 2026-11-29, habillés en survie normale par leurs modèles
  d'atelier validés (`caserne.json` et `camp-archerie-guet-du-chene.json`,
  §16 quater ; `blue_barracks` et `blue_archeryrange`, ajustés à leur
  emprise, restent les modèles de repli). Aucun des deux n'est posé
  automatiquement sur la carte du Mode survie.

Tir de la Tour (depuis le 2026-11-30 : modèle d'atelier validé d'Antoine, `tour.json`, 1 143 pièces depuis le
2026-12-04 au soir — son N10 « chemin de ronde à ciel ouvert » remplacé l'après-midi (1 139 pièces, N1 à N9
inchangés ; 1 234 avant), puis, le soir, quatre pinacles en or vieilli et couvertines et linteaux du N10 en fer,
une pierre de façade du N9 remplacée (une dalle de merlon du N7 revient aux N9-N10, KI-159) —, dix
niveaux, emprise 2 × 2, qui suit le rang ; `blue_tower_A` à 0,8 de son emprise reste le modèle de repli) :

- **Rangs N1 à N10** (2026-11-30, décisions d'Antoine, PROVISOIRES) : un **rang commun à toutes les Tours**
  (`upgradeScope` `run`, `maxUpgradeLevel` 9), barème des rangs en **pierre + or** (N2 : 100 pierre + 80 or,
  N10 : 1 060 + 400 ; 5 220 pierre + 2 160 or du N2 au N10), rang N = ville au niveau N, +15 % de PV par rang
  (360 → 846 PV). Par rang : **+5 % de dégâts** par flèche, **+5 % de vitesse de tir**, **+1 flèche par salve**
  et **+2 cases de vision à tous les bâtiments terminés du joueur** (murs, portes, Hôtel de ville, Baliste et
  Tour compris ; pas les chantiers). N1 : 30 dégâts, 1 tir / 2,5 s, 1 flèche (12 dégâts/s) ; N2 : 31,5, 2,38 s,
  2 flèches ; N10 : 43,5 pour la 1re flèche, 1,72 s, **10 flèches** et
  +18 cases de vision (une Maison voit à 22 cases, la Tour à 36). Remplace le niveau propre à chaque Tour
  (5 or doublés, +120 PV et +15 dégâts par niveau, G65). Données : `BuildingAttackConfig.damagePercentPerLevel`,
  `attackSpeedPercentPerLevel`, `arrowsPerLevel`, `BuildingDef.buildingVisionPerLevel` ; attaque résolue par
  `effectiveBuildingAttack` ; vision par `buildingVisionBonus` et `World.setBuildingVisionBonus`. **Portée** :
  au plus sa vision moins une case depuis le 2026-12-05 (règle d'Antoine pour tous les tireurs ; son choix :
  plafonnée à 25, la portée du 2026-11-30) : 17 au N1, 19 au N2, 21 au N3, 23 au N4, 25 du N5 au N10 (vision
  18 + 2 cases par rang) ; fiche, cercle de pose et cercle de sélection suivent (`buildingAttackReach`,
  `effectiveBuildingAttackRange`). Elle ne vise jamais un garde de camp neutre **au calme** ni un objet destructible
  (2026-12-05, même règle que les unités : avant, une Tour proche d'un camp lui tirait dessus sans fin et ses archers
  restaient en combat) ; un camp réveillé redevient une cible.
  Puissance depuis le 2026-12-04 (salve étalée et non guidée, ci-dessous) : environ 61 dégâts/s au N10 si toutes
  les flèches touchent (5 fois le N1 ; 252 avant, 21 fois le N1).
- **Cercle de portée à la pose** (2026-11-30, demande d'Antoine) : pendant la pose d'un bâtiment qui tire (Tour ;
  Baliste depuis qu'elle se construit, 2026-12-01), un cercle de sa portée entoure le fantôme, au style
  des anneaux de sélection (contour allié bleu, drapé sur le relief, repère prioritaire : `buildingAttackRangeTiles`,
  `placementRangeRing` dans `main.ts`). Il suit le curseur et disparaît avec la pose.
- **Cercle de portée à la sélection** (2026-12-04, demande d'Antoine) : le même cercle entoure chaque Tour ou Baliste
  sélectionnée (clic, ou double-clic qui sélectionne celles du même type à l'écran : un cercle par bâtiment), au ton
  de son camp, sans le flash de sélection (`selectedRangeRings` dans `main.ts`) ; aucun pour un bâtiment qui ne tire
  pas ni pour une Baliste détruite ; il disparaît avec la sélection.
- **Ciblage** : l'unité ennemie vivante la plus proche à portée (jamais un
  bâtiment ; égalité tranchée par l'id), conservée tant qu'elle reste
  vivante et à portée ; sinon la plus proche suivante. Aucun mode manuel.
- **Salve** (2026-11-30) : une flèche sur la cible suivie, puis une sur chacun des autres ennemis à portée, les
  plus proches d'abord ; s'il y a moins d'ennemis que de flèches, les flèches restantes reprennent les mêmes
  cibles dans le même ordre (10 flèches sur 3 ennemis : 4, 3 et 3). La cible de chaque flèche est relue à son
  départ.
- **Salve étalée et dégâts dégressifs** (2026-12-04, demande d'Antoine : « la tour est actuellement trop forte » ;
  PROVISOIRE) : les flèches d'une salve partent l'une après l'autre, **0,3 s en moyenne** entre deux (au hasard de
  0,2 à 0,4 s) ; chaque flèche fait **75 % des dégâts de la précédente** (N10 : 43,5 ; 32,6 ; 24,5 ... 3,3, soit
  3,8 flèches pleines par salve au lieu de 10). La recharge compte depuis la 1re flèche et la salve suivante **ne
  part jamais avant la fin de la précédente** (choix d'Antoine) : rien ne change du N1 au N7 ; une salve toutes les
  2,1, 2,4 et 2,7 s environ aux N8, N9 et N10 (recharge : 1,85, 1,79 et 1,72 s). Une Tour détruite en pleine salve
  ne tire plus les flèches restantes ; une salve sans ennemi à portée s'arrête. Données :
  `volleyShotDelaySeconds`, `volleyShotDelayJitterSeconds`, `volleyDamageFactor` (`BuildingAttackConfig`).
  Fiche : « Dégâts (1re flèche) », « 1 salve / N s » (cadence réelle, au moins (flèches − 1) × 0,3 s), « Salve :
  N flèches, ennemis différents, une toutes les 0.3 s environ, −25 % de dégâts à chaque flèche », « Tir : non
  guidé : vise la zone, peut rater » ; rang suivant : « dégâts +N % · vitesse de tir +N % · N
  flèches par salve · vision de tous tes bâtiments +N cases ». Départ visuel des flèches à la plateforme du
  modèle montré (1,9 du N1 au N6, 2,75 aux N7 et N8, 3,8 aux N9 et N10, `launchHeightByLevel`).
- **Flèche non guidée** (2026-12-04, demande d'Antoine ; choix d'Antoine : visée anticipée, dispersion 0,6 case,
  30 cases/s ; PROVISOIRE) : vrai projectile simulé qui part sous l'avant-toit, du côté de la cible, vers un **point
  au sol fixé au tir** : la position **anticipée** de sa cible à l'arrivée (vitesse du moment, même calcul que la
  Baliste automatique, `predictBallistaAimPoint`), plus un écart au hasard dans un disque de **0,6 case**. À
  l'arrivée, elle **touche l'ennemi dont le corps couvre ce point** (le plus proche du point), qu'il soit la cible
  visée ou un voisin ; sinon elle est **ratée** et « raté » s'affiche au point d'arrivée (aucun dégât). Vitesse
  **30 cases/s ± 15 %** au hasard pour chaque flèche (18 cases/s et flèche guidée avant). Hasard par la RNG du
  `World` : déterministe à graine égale. Mesuré (`tour-salve`) : environ 70 % de touches sur une cible seule
  immobile, 67 % en marche droite. Données : `projectileSpeed`, `projectileSpeedJitter`, `aimSpreadTiles`. Pas de
  ligne de tir.
- **Archers de la Tour** (2026-12-04, demande d'Antoine ; choix d'Antoine : 1 à 4 archers selon le rang, flèches qui
  partent de leur main ; rendu seulement, `render/towerArchers.ts`) : archers Toon RTS à l'échelle 0,8, **étalés sur
  les rangs** depuis le 2026-12-05 (demande d'Antoine : « Cap cela à trois archers par tour [...] de façon plus étalée
  sur les niveaux », puis deux au premier étage et deux au second à partir du N9) : **1 du N1 au N3, 2 du N4 au N6, 3
  aux N7-N8, 4 aux N9-N10** (`garrison.archersByLevel`, jamais plus que de flèches par salve ; avant : un par flèche, 4
  au plus, soit 4 dès le N4). Postés sur la plateforme du modèle d'atelier au niveau affiché : plancher de guet du N1 au
  N6, terrasse aux N7-N8 ; aux N9-N10, **2 sur le chemin de ronde et 2 au premier étage**, dans la salle à baies sous
  le chemin de ronde (plancher de la terrasse, `garrison.lowerFloor`), un sur deux dans l'ordre de tir. Ils tirent **chacun leur tour** et le geste est **synchronisé** avec le tir
  simulé : le rendu lit le temps restant avant la prochaine flèche (`volley.timer`, ou la recharge quand la Tour
  a une cible) et lance le geste de l'archer suivant pour qu'il lâche la corde au pas du tir (bandage en 0,6 s de
  partie) ; une flèche non annoncée fait jouer le geste depuis le lâcher. La flèche part de sa main de corde (repère
  `RightHand`), l'archer se tourne vers la cible de la Tour, puis vers son point visé. Garde en combat quand la Tour a
  une cible, repos sinon. Animations au temps de partie (vitesse de jeu, pause). Pas d'archers pendant le chantier ni
  après la destruction, ni sur le modèle de repli. Crochet de contrôle : `arrowInspection.towerArchers()`.
  **Ronde** (2026-12-05, demande d'Antoine : « une petite ronde ») : sans cible, les archers font le tour de la
  plateforme au pas (clip `walk` du modèle, 0,35 case/s) et s'arrêtent à chaque coin (1 à 2 s, regard vers
  l'extérieur) ; même circuit pour tous, décalé d'un tour / nombre d'archers ; circuit du guet du N1 au N6, plus large
  le long du parapet aux N7-N8 et du chemin de ronde aux N9-N10 (`garrison.round`) ; au premier étage des N9-N10, ronde
  d'une baie à l'autre (six baies), arrêt face à l'ouverture : l'archer se voit par les baies ; avec une cible, ils tirent là où
  ils sont et reprennent la ronde au même point. Le programme de l'archer animé est préparé derrière l'écran de
  chargement (sa première compilation figeait l'image 2,3 s à la première Tour terminée).
- **Destruction** : une Tour détruite ne tire plus et oublie sa cible ; ses
  flèches déjà en vol arrivent normalement.
- La Tour n'apporte aucune population.

Église (modèle validé d'atelier `eglise.json` depuis le 2026-12-04, « Église des Veilleurs », `blue_church` en repli ;
emprise 2 × 2) :

- **Soin de l'armée : retiré** (2026-11-05, G41, décision d'Antoine) : le
  bouton « Soigner l'armée — N or », le calcul « PV par or » et
  `run/churchHeal.ts` n'existent plus ; ce soin instantané de toute
  l'armée contre de l'or appartenait au rythme de l'ancien jeu en manches.
  Les soins passent par le Paladin, l'Oracle et de futurs supports.
- **Rangs N1 à N10** (2026-12-04, décision d'Antoine ; aucune amélioration du 2026-11-05 au 2026-12-04, l'ancien
  Niv. 2 « +5 PV du bâtiment » ayant été retiré comme placeholder) : un rang commun à toutes les Églises
  (`upgradeScope` `run`, `maxUpgradeLevel` 9), montré par leur modèle, barème des rangs **bois + pierre** (N2 :
  100 bois + 80 pierre, N10 : 1 060 + 400), rang N = ville au niveau N, durée de 20 s accélérée par la Forge.
  Effet : **seulement +15 % de PV par rang** (règle commune des rangs) ; aucun effet de soutien propre pour
  l'instant, à définir avec le gameplay soutien (`ROADMAP.md` §6 quater). Valeurs PROVISOIRES.
- **Production** : l'Église produit l'Oracle et le Vengeur (§4), qui sortent devant l'entrée de son modèle
  (`ObstacleDef.entrance`) ; le Mage est à l'École de magie (le Sanctuaire, renommé le 2026-12-04).
- Une Église détruite disparaît de la run comme les autres bâtiments.

La Forge (modèle validé d'atelier `forge.json` depuis le 2026-11-29, `blue_blacksmith` en repli) est un vrai
bâtiment : ciblable,
destructible, collidable. Elle n'a ni production ni revenu ; toutes les
Forges ouvrent le **même** écran d'améliorations (§14), sans bonus par
exemplaire. Elle n'améliore plus la Mine ni la Caserne. Si toutes les Forges sont détruites, les améliorations déjà
achetées restent actives, mais aucun nouvel achat n'est possible tant
qu'une Forge n'est pas reconstruite. Depuis le 2026-11-29, son **rang** N1 → N10, partagé par toutes les
Forges, accélère les montées de rang et les recherches de toute la ville (§14, §16 quater) ; il reste acquis sans
Forge.

## 6 bis. Héros, ressources, carte procédurale (direction Hero RTS, provisoire)

Sources : `data/hero.ts`, `sim/systems/hero.ts`, `config/resourceNodes.ts`,
`config/maps/proceduralSurvival.ts`, `run/runState.ts`,
`render/fogOfWar.ts`, `render/resourcePiles.ts`,
`ui/heroHud.ts`, `main.ts` (`toggleHeroCamera`, `updateFogOfWar`,
`ringEnemyWavePlan`). Choix d'Antoine et valeurs provisoires :
`DESIGN_DECISIONS.md` G4 à G9.

**Départ** (2026-11-04, §6 duodecies) : le **Héros** et **deux
Villageois** dans le **camp de départ préconstruit** (Hôtel de ville au centre
de la carte, Baliste, Auberge, deux Maisons tout autour depuis G50, enceinte de
Palissade, 4 portes posées fermées, automatiques).
Aucun Homme d'armes, stock **0 bois, 0 pierre**, 20 or, Pop. 2 / 15. Depuis le
2026-11-08 (G53), l'**Hôtel de ville** est le point de dépôt universel et
produit le Villageois ; la Baliste n'est plus un dépôt mais reste un point de
vision. Depuis le 2026-12-01 (décision d'Antoine, `DESIGN_DECISIONS.md` G50), le
**cœur de la base** est l'**Hôtel de ville** : sa destruction est une défaite
immédiate et le Héros y revient ; la Baliste détruite ne termine plus rien
(cœur de la base du 2026-11-02 au 2026-12-01).

**Héros** (`hero`) :

- unique, gratuit, hors population, jamais vendu. Il reste dans l'armée de
  la run même s'il est à terre en fin de manche, et revient alors à pleins
  PV ; vivant, il garde ses PV comme les autres unités (l'Église le soigne
  jusqu'aux PV de son niveau) ;
- stats affichées : 720 PV, 20 dégâts (30 et 2,5 avant G65), portée 1, aggro 9, cadence 1,1 s,
  5 % de raté, vitesse **4,16** (2,6 avant le 2026-11-02 : +60 %, demande
  d'Antoine ; **5,82** en jeu depuis le 2026-11-04, ×1,4 comme toutes les
  unités, §6 duodecies), rayon 0,6 ;
- **niveaux** (2026-11-02, provisoire, `data/hero.ts`) : **niveau 10 maximum depuis le 2026-12-05** (décision
  d'Antoine : le Héros a le niveau de la ville, qui s'arrête au niveau 10 comme l'Hôtel de ville ; 100 du 2026-11-02 au
  2026-12-05, 3 avant). Les valeurs au-delà du niveau 10 ci-dessous restent dans les fonctions de `data/hero.ts`, mais
  aucun palier ne les atteint plus. XP pour le niveau suivant : 50 × niveau jusqu'au
  niveau 10 (50, 100, 150… 450 : niveaux 2 et 3 toujours à 50 et 150 XP),
  puis 100 XP de plus à chaque niveau (10 → 11 : 550, 20 → 21 : 1 550). Total :
  niveau 10 à 2 250 XP, 20 à 12 250, 50 à 102 250, 100 à 452 250. Gains par
  niveau, par tranche (`heroLevelBonus`, provisoire) : niveaux 2 à 10, +180 PV
  et +5 dégâts ; 11 à 25, +100 et +2,5 ; 26 à 50, +50 et +1,2 ; 51 à 100, +25
  et +0,6 (grille G65 ; +7,5 et +0,6, +4 et +0,3, +2 et +0,15, +1 et +0,08 avant). Vitesse +0,24 aux niveaux 2 et 3 seulement (figée ensuite).
  Totaux : niveau 10, 2 340 PV et 65 dégâts ; 25, 3 840 et 102,5 ; 50, 5 090
  et 132,5 ; 100, 6 340 et 162,5. Médaillon du portrait : rond jusqu'à 99,
  pilule un peu plus large à 100 ;
- **montée de niveau** (2026-11-02, VFX **provisoire**,
  `render/levelUpVfx.ts`) : effet 3D d'environ 1,3 s sur le Héros (flash
  blanc-doré, onde au sol dorée et bleue, colonne de lumière, particules
  qui montent, étincelles), qui suit sa position affichée ; le médaillon
  pulse, la barre d'XP brille et « NIVEAU N » apparaît brièvement au-dessus
  du portrait (rien n'interrompt la partie ; l'ancien bandeau « Héros :
  niveau N ! » est retiré). **Agrégation** : plusieurs niveaux d'un même pas
  = un seul effet, niveau final ; un niveau pendant l'effet le relance (un
  seul effet par Héros). Héros à terre : badge seulement, pas d'effet 3D.
  Déclenché par l'événement de simulation `levelUp` existant ; le rendu
  est remplaçable sans toucher à l'XP (`LevelUpEffect`) ;
- **mort du Héros** (2026-11-06, G48) : effet noble et lumineux d'environ 2,2 s
  (`render/heroDeathVfx.ts`), blanc dominant, légèrement doré : flash doux,
  halo et cercle au sol, colonne de lumière, lueur et particules qui **montent
  vers le ciel**, puis tout s'efface. Une seule fois, à la mort, sur l'événement
  `death` de la simulation : rien pendant l'attente, rien au retour. Aucune
  cinématique, caméra libre, jeu jamais bloqué ; message « Le Héros est tombé —
  retour dans N s · la partie continue ». Règles de retour inchangées ;
- **Champ de la Maison (2026-11-30, demande d'Antoine, valeurs PROVISOIRES ; remplace l'essai Ferme du même jour,
  retiré du menu Construire)** : chaque Maison a une **parcelle de 4 × 2 derrière elle** (`BuildingDef.fieldPlot`).
  Sa **zone de pose** fait donc 4 × 4 (`buildingPlacementArea` : la maison 2 × 2 devant, au centre, la parcelle
  derrière, plaque verte ou rouge de l'aperçu comprise) ; l'emprise et la collision de la Maison restent 2 × 2, la
  parcelle est réservée à la pose (aucun bâtiment dessus) mais **praticable**. Fiche de la Maison : « Champ : En
  friche » et bouton **« Cultiver le champ — 60 bois »** (section « Amélioration du bâtiment »), grisé avec
  « Requiert la Maison au rang N2 » tant que les Maisons sont au N1. Cultivé (aussitôt, `World.cultivateField`,
  noté dans la run : `OwnedBuilding.fieldCultivated`) : le modèle d'atelier du champ (`champ.json`, type
  `house_field`, premier jet généré : sillons, plants à baies, bordure) apparaît sur la parcelle, tourné comme la
  Maison, et la parcelle devient une **source de nourriture sans limite** (`World.syncFarmNodes`, id
  `FARM_NODE_ID_BASE` + id de la Maison, aucune quantité enregistrée) : **2 Villageois au plus** à la fois
  (`ResourceNode.maxWorkers`), **1 nourriture toutes les 3 s** (2 s pour les baies), dépôt à l'Hôtel de ville ; les
  récolteurs se tiennent sur son pourtour. Clic droit sur la Maison ou n'importe où sur le champ avec des Villageois :
  récolte ; les Villageois autonomes peuvent aussi le choisir. Maison détruite : la source disparaît. Fiche :
  « Champ : Cultivé — nourriture sans limite », « Récolteurs : 2 Villageois au plus », « Rythme : 1 nourriture /
  3 s ». Les deux Maisons du camp de départ sont rapprochées du centre de 2 cases pour que leurs champs tiennent dans
  l'enceinte ;
- **XP de la VILLE** (2026-11-21, G63 ; avant : XP de chaque Héros vivant à
  12 cases au plus de la mort, `HERO_XP_RANGE`, retiré) : chaque unité ennemie
  (vague ou garde de camp ; ni bâtiment ni baril) qui meurt donne **une fois**
  max(4, coût × 4) XP, **30 au plus par mort**, à la ville (`World.town`,
  `sim/town.ts`), à toute distance, qui que soit le tueur (armée, Baliste,
  Héros) et quel que soit le nombre de Héros (Maraudeur 8, Traqueur 12,
  Féticheur, Colosse, Ravageur et Razzieur 30). **Depuis le 2026-11-30** (demande d'Antoine), la ville gagne aussi
  **1 XP par tranche de 10 ressources déposées par un Villageois** du joueur : quantité portée, avant les bonus de
  dépôt, toutes ressources, reste gardé d'un dépôt à l'autre, jamais le Héros (`depositTownXpSystem`,
  `TOWN_XP_DEPOSIT_UNITS`). Mesuré en partie : 2 Villageois de départ, environ 3,7 XP par minute. La ville en gagne
  sans aucun Héros. Courbe et gains de niveau ci-dessus : niveau de la ville ; **tous les
  Héros ont le niveau de la ville**, suivent chaque montée (PV et mana d'un
  Héros debout augmentés du même écart ; un Héros à terre revient à pleins
  PV du nouveau niveau) et un Héros recruté arrive à ce niveau. Une nouvelle
  partie remet la ville au niveau 1 (`World.clear`). Pas d'XP de
  construction, de récolte ni de fin de vague. Morts et délais de retour :
  propres à chaque Héros ;
- **mort** : retour près de la Baliste après 15 s (première mort de la run),
  30 s, 60 s, puis 90 s au plus, à pleins PV et en Garde, tant que la
  Baliste tient. **Défaite** dès que la Baliste est détruite, Héros vivant
  ou mort (2026-11-02) ;
- **Héros joué** (données `data/heroes.ts`) : un seul aujourd'hui, le
  **Paladin** (le Héros ci-dessus). Depuis le 2026-11-21 (G63), il se
  **recrute à l'Auberge** (§6 tredecies), un seul à la fois depuis le 2026-12-05 ; l'écran
  « Choisir votre Héros » d'avant chaque partie (2026-11-02, `ui/heroSelect.ts`)
  est retiré ;
- **mana** (2026-11-02, PROVISOIRE) : Paladin **20** au niveau 1 (100 le
  matin même), 20 au recrutement, **+2 / s** de simulation (figé en pause),
  plein au retour après une mort ; les niveaux ne le changent pas encore ;
  propre à chaque Héros (`Entity.hero.mana`) ;
- **Soin** (2026-11-02, PROVISOIRE, `data/spells.ts`) : **12 mana** (20
  avant), icône propre (bouclier argenté, croix dorée, rayons de lumière
  sacrée ; SVG dessiné par code, `ui/itemIcons.ts`, `paladin_heal`), 2 s
  d'incantation, **+120 PV** (5 PV avant le 2026-11-02, demande d'Antoine, puis 15 jusqu'à G65 ;
  sans dépasser le maximum), portée 5 cases, sur
  le Héros lui-même ou une unité alliée vivante (jamais un bâtiment).
  **Barre d'action** (emplacement 1, touche **1**, ou clic) → clic sur la
  cible (ou sur le portrait du HUD pour le Héros) ; clic droit / Échap :
  annule.
  Le Héros s'approche à 5 cases, puis incante sur place (garde de combat,
  cercle runique au sol, anneau sous la cible, « Soin » et sa jauge dans le
  HUD). Le mana est **retenu au début** de l'incantation et **rendu** si
  elle est annulée avant son effet : nouvel ordre (déplacement, arrêt,
  autre Soin…), mort du Héros, Provocation, cible morte, ou cible à plus de
  6 cases à la fin (soin perdu). Aucun soin après une annulation ;
- **HUD** (2026-11-02, `ui/heroHud.ts`) : encart **permanent en haut à
  gauche** (la fiche de sélection est à droite), même si autre chose est
  sélectionné :
  portrait rond sur fond gris (rendu du modèle, `toonUnitPortrait` ; clic :
  sélectionne le Héros), **PV** (barre verte), **mana** (barre bleue), sort
  en cours, bouton « Inventaire (I) » ; à terre, portrait grisé et compte
  à rebours. **Barre d'action** en bas à gauche, au-dessus de la barre
  d'XP : 6 emplacements, touches **1 à 6** (les mêmes que l'ancien
  inventaire de parchemins), sorts du Héros dans l'ordre de
  `data/heroes.ts` : **Soin** en 1 (icône du parchemin de soin, coût 20),
  grisé sans mana ou pendant l'incantation (voile qui descend avec
  l'avancement), 2 à 6 vides. **Barre d'XP**
  violette en bas, presque toute la largeur (« Niv. N … X / Y XP ») ;
  juste au-dessus, au centre, une **barre de progression** dorée de
  l'action en cours du Héros (incantation, ramassage, cycle de récolte,
  construction, dépôt) : avancement et secondes restantes, jamais le nom de
  l'action ; masquée sans action. Barre d'XP :
  12 px de haut, à 18 px du bas, légèrement transparente (opacité 0,8). Encart des
  ressources (colonne de droite) : **sac** et stocks déposés ;
- **visuel** : Toon RTS (`human_hero.glb`, local, hors Git), échelle 1,4 ;
  config de l’Atelier d’Antoine (mise à jour du 2026-11-03) : tête WK « H »
  (barbu à capuche, ×0,9), corps barbare E (×0,8), bras barbares C, jambes
  WK C (×1,1), épaulières barbares B, **marteau barbare ×1,4** ; hache et
  pioche WK pour couper et miner, marteau sinon.
  Chaque pièce garde l'atlas de sa source (unité mixte, voir
  `docs/ASSETS.md`). Déplacement : **essai** du clip `charge` au lieu de
  `run` (×1,3, à confirmer) ;
  geste accroupi pour construire et ramasser ; **sac de toile sur le dos**
  quand le sac n'est pas vide (2026-11-02) : attaché à un os du dos, il suit
  repos, course, attaque, travail et chute ; planches et cailloux dépassent
  de son ouverture, il grossit un peu avec la charge, **+25 %** depuis le
  2026-11-02 (demande d'Antoine) ; masqué quand le sac
  est vide (rendu, `render/resourcePiles.ts`). Sans le GLB : modèle de la
  Sentinelle ;
- absent de la palette d'unités de l'éditeur.

**Ressources, transport et dépôt** (⚠️ règle du 2026-11-03 : le transport
passe par le **cargo économique**, jamais par l'inventaire RPG, voir
§6 undecies ; les mentions de « sac » ci-dessous désignent ce cargo) :

- **petits tas au sol** (`MapDef.resourcePiles`) : **retirés le 2026-11-23** (G69, §6 novodecies) — la carte n'en
  pose plus ; avant : planches (bois) et petits cailloux (pierre), finis (1 à 4 unités), générés avec la carte ;
- **lisibilité** (2026-11-02, refaite à la passe suivante) : tas affichés
  plus gros (**bois ×1,4, pierre ×1,6**, visuel seulement) ; un tas
  **visible** (vision actuelle) a des **éclats** ponctuels : toutes les 0,9
  à 2,2 s, 2 ou 3 étoiles blanches apparaissent vite à des **endroits
  différents** du tas, grossissent (jusqu'à 0,62 case), dérivent un peu et
  s'éteignent (≈ 0,55 s) ; rien sur un tas jamais exploré ni hors de la
  vision. **Clic gauche** sur un tas exploré :
  sélection, **anneau jaune** et étiquette « Bois — N » / « Pierre — N ».
  **Clic droit** accepté (ramassage) : **bref pulse** de l'anneau jaune,
  puis anneau fixe tant que l'ordre dure (plus de clignotement). Même
  anneau jaune et même pulse sur le **dépôt** (Hôtel de ville depuis le
  2026-11-08 ; Baliste avant) au clic droit de
  dépôt, à la taille de son emprise, fixe pendant le trajet, retiré après
  le dépôt (`DepotTargetRing`). Depuis le 2026-11-08 (G53), tout **ordre
  manuel accepté** sur une cible pulse ainsi son anneau jaune : source
  (arbre, rocher, gisement), tas, dépôt, bâtiment à réparer ; jamais pour
  un choix automatique (Villageois autonome, report, réaffectation).
  **Depuis le 2026-11-23 (G66, §6 sexdecies)** : plus aucun anneau pour un
  dépôt, automatique ou commandé ; l'anneau d'un tas ou d'une source
  **sélectionnés** (clic gauche) est ivoire, le jaune est réservé aux
  cibles d'ordre ;
- **boucle** : clic droit du Héros sur un tas → il y va → ramassage
  (0,6 s) → **sac** (6 unités au plus, bois et pierre confondus) → clic droit
  sur l'**Hôtel de ville** (la Baliste jusqu'au 2026-11-08) → dépôt **instantané** au contact (depuis le
  2026-11-04 ; avant : 0,5 s par unité, geste accroupi ; annonce « Dépôt
  terminé — stock : … ») → stock de la run. Le stock
  n'augmente **qu'au dépôt** ; un tas vidé disparaît et ne revient pas
  (quantités gardées dans la run). Sac plein : le Héros s'arrête et un
  message invite à déposer. Le sac est gardé à la mort et entre les manches ;
- **constructions** : elles se paient avec le stock **déposé**, jamais avec
  le sac ;
- **récolte** (règle du 2026-11-05, G37 tranchée ; avant : Forge pour
  l'or) : couper les arbres (**Hache de bûcheron**), extraire la pierre et
  l'**or des gisements** (**Pioche de mineur**) sont possibles **dès le
  départ**, sans aucun bâtiment : Héros et Villageois utilisent la pioche
  ordinaire. Aucun bâtiment ne débloque plus d'outil (`BuildingDef.unlocksTools`
  et `run/harvestPermissions.ts` n'existent plus ; `World.harvestPermissions`
  reste le point générique de la simulation, à sa valeur de départ). La
  Scierie et le Camp de mineur sont des points de collecte (§6 undecies).
  Points de collecte : Baliste (tout), Scierie (bois), Camp de mineur
  (pierre, or extrait). La **Mine** (or toutes les 60 s) est inchangée.
  **Clic droit sur un arbre ou un gisement** : la source devient la cible de
  l'ordre (anneau jaune, étiquette ; depuis le 2026-11-23 ce n'est plus une
  sélection, les unités restent sélectionnées), puis déplacement à portée et récolte
  automatique (hache pour un arbre, pioche pour un gisement) ; plus aucun
  message « il faut une Forge ». La récolte
  remplit le sac (bois : 1 unité / 2 s, pierre : 1 / 2,5 s, or : 1 / 3 s
  pour un Villageois, ×1,25 pour le Héros, passe économie du 2026-11-05,
  G44 ;
  piles de 5), jamais le stock ; sac plein :
  seulement ce qui entre, rien n'est perdu (la source garde le reste) ; un
  arbre étant bloquant, sa portée se mesure jusqu'à sa case ;
- **gros gisements de pierre** (2026-11-02) : **3 500 pierre** chacun depuis le 2026-11-24 (G71, §6 unvicies ;
  petit gisement : 1 500 ; 250 du 2026-11-05 au 2026-11-23)
  (`STONE_DEPOSIT_AMOUNT`, provisoire ; 40 jusqu'au 2026-11-05, G43 ;
  inépuisables avant), même logique que
  les arbres (`HARVEST_NODE_KINDS`, `data/resources.ts`, **seule source de
  vérité** des quantités : simulation, générateur, camp de départ et
  éditeur la lisent ; les petits tas au sol gardent leurs propres
  quantités). Sélection :
  « **Gisement de pierre — 3 500 pierre** » (quantité restante ; 250 avant G71). À 0 : extraction
  arrêtée, rocher retiré, **gravats** décoratifs à sa place. Depuis le
  2026-11-03, les gros gisements (pierre et or) **bloquent** le déplacement
  et la construction comme les arbres ; épuisés, leurs cases sont libérées
  (pathfinding recalculé, construction possible). KI-41 est remplacé ;
- **arbres** (2026-11-02) : chaque arbre (arbre isolé ou bosquet) vaut
  **75 bois** en tout (`TREE_WOOD_AMOUNT`, provisoire ; 20 jusqu'au
  2026-11-05, G43), décomptés par la
  simulation à chaque unité coupée (`World.resourceNodeAmounts`). **À 0,
  l'arbre est abattu** (décision d'Antoine) : la coupe s'arrête définitivement,
  l'arbre disparaît et une **souche** décorative le remplace (une par case
  libérée d'un bosquet) ; ses cases ne bloquent plus et redeviennent
  constructibles ; le pathfinding en tient compte dès le pas suivant
  (`World.fellTree`). Volontaire : abattre une forêt peut ouvrir un chemin,
  aux vagues aussi. Une case partagée par deux arbres reste bloquée tant que
  l'autre est debout. **Sélection** : clic gauche sur un arbre
  exploré (tronc ou feuillage) → **anneau jaune** autour (même anneau que le
  dépôt et les tas) et « **Arbre — 75 bois** » (bois restant) ; gisement
  exploré : même anneau, « **Gisement de pierre — 3 500 pierre** » (« Petit gisement de pierre — 1 500 pierre ») ; un second clic, un clic
  ailleurs ou une nouvelle sélection d'unités le retire. Depuis le
  2026-11-23 : anneau de sélection ivoire (§6 sexdecies) ;
- seul le Héros ramasse et dépose, et seulement en bataille.

**Coûts des bâtiments** et **durées de construction** (2026-11-05, G45 :
coûts **provisoirement recalés autour d'un cargo Villageois de 10** — un
trajet ≈ 10 bois en 23 s ou 10 pierre en 27 s ; petit bâtiment économique
1 à 2 cargaisons, militaire standard 2 à 4, avancé 3 à 6 ; bois pour les
bâtiments légers, pierre pour les lourds ; aucune prétention à une balance
finale) :

| Bâtiment | Or | Bois | Pierre | Construction |
|---|---|---|---|---|
| Maison | 0 | 10 | — | 5 s |
| Scierie (3 × 3, 360 PV ; point de collecte : bois ; rang N1 → N10 depuis le 2026-11-29) | 5 | 15 | — | 8 s |
| Camp de mineur (3 × 3, 360 PV ; point de collecte : pierre, or extrait ; rang N1 → N10 depuis le 2026-11-29) | 5 | 10 | 10 | 8 s |
| Mine (retirée le 2026-11-30 ; 20 or, 10 bois, 5 pierre, 6 s avant) | — | — | — | — |
| Auberge (recrute le Paladin depuis le 2026-11-21, G63 ; sans production du 2026-11-08 au 2026-11-21) | 10 | 20 | — | 8 s |
| Caserne (4 × 4 depuis le 2026-11-29, 3 × 3 avant ; 600 PV) | 15 | 20 | 10 | 8 s |
| Camp d'archerie (4 × 4 depuis le 2026-11-29, 3 × 3 avant ; 600 PV) | 15 | 25 | 5 | 8 s |
| Forge (2 × 2, 360 PV ; rang N1 → N10 depuis le 2026-11-29 : vitesse des améliorations et des recherches) | 10 | 15 | 20 | 8 s |
| Tour | 15 | 10 | 25 | 10 s |
| Baliste (2,4 × 2,4, 600 PV ; au menu depuis le 2026-12-01, sans limite ; rang N1 → N10 commun à toutes) | 30 | 20 | 50 | 12 s |
| Sanctuaire (2 × 2, 480 PV) | 25 | 15 | 20 | 10 s |
| Écurie (4 × 4 depuis le 2026-11-21, 3 × 3 avant ; 600 PV ; rang N1 → N10 depuis le 2026-11-29 : vitesse de déplacement de toutes les unités du joueur) | 20 | 25 | 15 | 10 s |
| Église | 35 | 15 | 25 | 12 s |
| Palissade (par case de longueur) | — | 0,5 | — | 1,5 s |
| Porte de palissade | 4 | — | 4 s |

**Aperçu au rang** (2026-12-01, demande d'Antoine : « si j'ai la Maison rang 3, je dois voir la Maison rang 3 ») :
la vignette du menu Construire et le fantôme de pose montrent le modèle du **rang actuel** du type (une
vignette par rang). Déjà vrai pour les bâtiments dont le modèle suit le rang ; corrigé le même jour pour la
**palissade et la porte** (vignette figée au N1) et la **Caserne** (son modèle en dix niveaux suit désormais son
rang, N1 ou N2, en scène aussi).

**Chantiers** : posés en temps réel depuis le bouton **Construire** (ci-dessous),
25 % de leurs PV, semi-transparents, sans aucune fonction tant que le Héros
ne les a pas bâtis ; attaquables pendant la construction. **Enchaînement**
(2026-11-06, G48 ; 3 cases avant) : un Héros ou un Villageois qui vient de finir
un chantier va de lui-même au chantier allié inachevé et atteignable le plus
proche à moins de `AUTO_CONSTRUCT_RANGE` (12 cases, PROVISOIRE ; égalité : id le
plus bas, déterministe). Chantier injoignable : le suivant. Aucun : Garde pour
le Héros, autonomie après 1 s pour le Villageois. Un ordre du joueur reste
prioritaire ; une ligne de mur finit d'abord ses segments. Plusieurs constructeurs
peuvent choisir le même chantier, sans bonus nouveau.

**Carte procédurale** (`config/maps/proceduralSurvival.ts`) :

- **format standard ×20** depuis le 2026-11-19 (`DESIGN_DECISIONS.md` G55 ; « grand monde »
  ci-dessous) ; carte de **référence** (`?worldArea=1`) : disque de 96 × 96 cases (6 785 cases) ;
  **une nouvelle graine par run** (`?seed=N` la fixe ; `?map=arena` rend l'ancienne arène, `?map=island`
  l'arène candidate) ; même graine = même carte ;
- **centre** : plaine plate et sèche de 11 cases de rayon, sans arbre ni
  rocher ; territoire du joueur = disque de 8 cases (donnée gardée, ni
  affichée ni exigée pour construire depuis le 2026-11-02) ; Baliste en
  (0,5 ; 0,5) ;
- **monde extérieur** (règles « monde naturel » du 2026-11-18, `DESIGN_DECISIONS.md` G55, à
  toutes les tailles ; relief, passages et camps lointains **PROVISOIRES**, à affiner ; couloirs
  en bonne voie ; ressources réglées par les curseurs validés de G56 ; elles ont changé la géographie de toutes les
  graines) : relief en massifs, forêts à plusieurs densités, couloirs, jusqu'à 6 mares, 10 gros
  gisements de pierre (26 avant G56) et 6 d'or (référence, palier moyen), petits décors, plaques
  de terre ;
- **richesse du monde** (2026-11-18, G56, coefficients validés par Antoine après essai dans
  l'aperçu ; équilibrage d'une partie complète à évaluer) : trois paliers indépendants de 1 (Très
  faible) à 5 (Très forte), 3 (Moyenne) par défaut, pour le **bois** (probabilité d'arbre × 0,35 /
  0,65 / 1 / 1,5 / 2,2), la **pierre** (gisements × 0,4 / 0,7 / 1 / 1,6 / 2,6) et l'**or**
  (gisements × 0,35 / 0,65 / 1 / 1,5 / 2,2). En partie : `?wood=N&stone=N&gold=N`, avec `?seed` et
  `?worldArea` ; dans l'éditeur : panneau « Richesse » (`EDITOR.md` §1 ter). Un palier ne déplace
  ni le relief, ni l'eau, ni les camps neutres, ni le camp de départ, ni l'or proche. Hors réglage :
  sources de l'enceinte, or proche, petits tas. Mesuré, graine 12345 ×20, paliers 1 à 5 :
  arbres 8 988 / 13 263 / 15 965 / 20 516 / 27 408 ; pierre 102 / 179 / 255 / 408 / 664 ; or
  74 / 136 / 209 / 313 / 459 ;
- **relief** (`config/maps/proceduralRelief.ts`) : massifs d'un bruit à grande échelle, 14 à 24 %
  des cases selon la graine, sur deux niveaux ; rien à moins de 27 cases du camp ni à moins de
  6 cases du bord ; aucune forme fine (lanière, prolongement ou vallée de moins de 5 cases),
  petits plateaux et cuvettes supprimés, niveau 2 au moins 3 cases à l'intérieur du niveau 1.
  **Versants** doux (pentes cardinales, de coin, de coin intérieures) ou **falaises**, par longues
  sections ; **chaque plateau a au moins un accès large d'au moins 4 cases** (un de plus par
  110 arêtes de pourtour), forcé du côté du camp s'il le faut ; toute région isolée par des
  falaises reçoit un accès. Mesuré (`tests/sim/monde-naturel.mts`, règles de pas réelles :
  `edgeMatches`, grille A* de la simulation) : à ×20, 26 à 48 plateaux de taille médiane 273 à
  406 cases, tous reliés au camp, aucun accès de moins de 4 cases, formes fines ≤ 3 % ; à ×1,
  1 plateau sur les graines mesurées (avant : 10 collines de 21 à 31 cases à rampe de 3 cases) ;
- **construction** : une case d'arbre refuse toute pose (bâtiment,
  chantier, palissade, Baliste, unité) : règle unique
  `treeCellKeys` (`config/resourceNodes.ts`), partagée avec la simulation ;
- **arbres bloquants** (2026-11-02) et **forêts à plusieurs densités** (2026-11-18) : part
  boisée tirée par graine (15 à 75 % de la surface hors camp) ; prairies, arbres espacés, bois
  moyens et forêts denses dans une même carte (bois de ~30 cases, régions de ~80 cases), lisières
  irrégulières et progressivement plus claires, clairières ; abords du camp, anneau des vagues et
  versants plus clairs. Un goulet d'une case est comblé au **cœur** d'une forêt dense, élargi
  ailleurs (un arbre retiré) ; une poche isolée est comblée (moins de 8 cases) ou reliée au camp
  par un **couloir de 2 cases**. Mesuré à ×20 : arbres sur 8,9 à 13 % des terres (graine 117, la
  plus boisée des 400 premières : 13 % ; graine 26 : 2,5 % ; avant : 26 à 29 %) ;
- **couloirs** (`config/maps/proceduralPaths.ts`, 2026-11-18) : réseau dégagé, sans arbre ni
  gisement, entre les 4 sorties du camp, des points de région (tous les ~44 cases), le haut de
  l'accès de chaque plateau et chaque camp neutre, plus une traversée de chaque grand bois ; tracé
  qui suit le paysage (courbes, jamais par une falaise), 3 à 5 cases de large. Mesuré à ×20 : un
  groupe de 3 × 3 cases atteint 54 à 62 % du monde relié au camp (avant : 2,6 à 2,8 %) ; essai de
  20 unités (8 Fantassins, 6 Archers, 3 Piquiers, 3 Sentinelles) sur 5 trajets longs par graine
  (village → bois → plateau → village, puis ~180 cases aller-retour), 4 graines : tous arrivés,
  aucun retardataire (limites : KI-81) ;
- **gisements** (2026-11-18) : placés avant les arbres depuis G56 (or, puis pierre, une suite
  aléatoire chacun) ; partout, tirés uniformément sur la surface de leur anneau (pierre
  dès 16 cases, or dès 25) : plaines, clairières, bois (arbres retirés) et plateaux accessibles ;
  emprise et anneau plats au même niveau, deux cases autour sans eau, gisement ni falaise ; les
  8 postes de récolte de chacun joignables (mesuré). À ×20 : 110 à 160 sur un plateau ;
- **camps neutres** (2026-11-18) : choisis avant les arbres et les gisements depuis G56 (densité
  de forêt de référence : 7 arbres attendus au plus dans la clairière, sauf dernier repli), reliés
  au réseau de couloirs, clairière et abords gardés sans arbre, gisement ni tas tiré ; 39 à 40 camps
  à ×20 (37 à 38 avant) ; clairière plate au même niveau, en plaine ou sur un plateau ;
  abords sans eau, vide ni falaise à 2,5 cases (pente praticable admise), y compris pour le repli
  intermédiaire ; dernier repli libre inchangé (même nombre de camps) ;
- **petits tas** (**retirés le 2026-11-23**, G69 : leurs cases restent réservées, plus aucun tas posé) : **16 à 18** (35 à 38 avant G50, mesuré sur 12 graines : ratio 0,46 à
  0,50 ; 111 avant le 2026-11-02), toujours sur une case reliée au camp ; quantité par
  tas inchangée ; **tirages conservés** : les tirages de l'ancien budget réservent encore
  leur case pendant la génération, donc arbres, gisements et camps d'une graine ne bougent
  pas. Tas à 9–18 cases du centre visés jusqu'à 5 bois et 3 pierres, mais cette garantie
  est faible (KI-76) ; le reste dispersé, un peu plus fourni au loin ;
- pas de débris de planches décoratifs (on les confondrait avec les tas) ;
- **vagues** : la direction tourne à chaque vague (angle d'or), zone de
  9 × 9 cases. **Depuis le 2026-11-20 (G59, KI-85)** chaque ennemi d'une
  vague naît sur une case **jamais explorée** (ni visible, ni grise), reliée
  au camp, contrôlée case par case au pas réel de l'apparition : la
  simulation tient sa propre mémoire d'exploration (`sim/exploration.ts`,
  mêmes sources et rayons que le brouillard, abords du camp explorés
  d'avance) et exige une marge de 2 cases ; les zones candidates partent de
  l'ancien anneau de 22 cases et s'éloignent du camp par pas de 3 (anneau
  par anneau, la direction de la vague d'abord, puis ses voisines) : la zone
  noire accessible la plus proche est gardée. Au départ, les vagues naissent
  ainsi à 28 à 31 cases du centre (22 à 23 avant, sous les yeux de la
  Baliste), plus loin à mesure que le joueur explore. **Aucune case noire
  accessible** : aucun ennemi n'est créé, la vague reste active et en
  attente (indicateur « en attente : aucune zone inexplorée accessible »),
  une tentative par seconde ; **cas non résolu**, voir KI-85. Avant : un
  anneau à 22 cases du centre, gardé sans relief ni eau.
  2026-11-02 : une unité n'apparaît que sur une case **reliée au camp** à
  pied ; sinon le groupe prend le secteur de repli suivant (11 autour de
  l'anneau). Sans cible, un ennemi **marche vers la Baliste** par le plus
  court chemin (A* sur le terrain, bâtiments exclus : il attaque ce qu'il
  trouve en arrivant), au lieu de l'ancienne marche « vers l'avant » (+z),
  héritée du jeu en couloirs, qui envoyait une vague apparue au nord vers le
  bord de la carte (vague qui ne finissait jamais). Chemin recalculé si une
  case de la route devient bloquée ou si l'unité ne progresse plus. Une unité
  sans aucun chemin ou un groupe sans case reliée est signalé dans la console
  (`[vagues]`), jamais supprimé ;
- **pas d'agrandissement E4** en Survie (temps réel continu) ;
- cadrage au lancement : le camp, pas tout le disque ;
- **grand monde** (2026-11-18, `DESIGN_DECISIONS.md` G55 ; **taille ×20, ressenti des
  déplacements et aperçu de l'éditeur validés par Antoine** ; **format standard** depuis le
  2026-11-19) : `?worldArea=N` multiplie la **surface** de la carte (`generateSurvivalMap(seed,
  { area })`, `survivalWorldDims`). Sans le paramètre : **×20** (`SURVIVAL_STANDARD_AREA`), disque
  de **rayon 208** dans **420 × 420**, **135 877 cases** (×20,03) ; `?worldArea=1` : la carte de
  référence 96 × 96 (comparaisons, tests). Paliers de richesse moyens par défaut (G56). Même graine + même aire = même monde ; mêmes
  règles de génération à toutes les tailles (ci-dessus). Le camp et ses abords ne changent pas
  (plaine, territoire, anneau des vagues à 22, couloirs des portes, or proche, tas proches, deux
  camps à 31–38 cases, zone explorée au départ). Mares, gisements et tas lointains : nombres
  multipliés par le rapport des surfaces de leur anneau (même densité que la référence ;
  gisements réglés par les curseurs validés de G56, mares et tas lointains PROVISOIRES) ; camps
  neutres en plus (paramètres des camps lointains PROVISOIRES, à affiner), des deux types
  existants, au niveau 1 (2 par disque de
  référence : 40 visés, 37 à 38 posés sur 4 graines). Nombres à ×20 (graines 12345 / 1 / 42 /
  117) : plateaux 48 / 26 / 34 / 38 ; arbres 13 860 / 11 820 / 13 906 / 17 194 ; gisements
  664 de pierre et 209 d'or ; tas ~334 ; camps 37 / 37 / 37 / 38. Vérifié
  (`tests/sim/grande-carte.mts`, `tests/sim/monde-naturel.mts`) : zone du camp et couloirs des
  portes dégagés, 4 sorties, sources du camp, camps, or proche et tas joignables à pied, monde
  praticable relié au camp, régions à 185 cases atteignables, déplacements longs menés à leur
  terme. Génération ~2,5 s (0,1 s à la référence), **hors du fil principal** depuis le 2026-11-19
  (`run/survivalWorld.ts` et son Worker, même carte ; repli sur le fil principal si le navigateur
  refuse le Worker) ; chargement et lancement plus longs (KI-78).
- **préparation à la demande** (2026-11-19) : l'ouverture du jeu ne prépare aucun monde de Survie,
  même avec `?seed`, `?worldArea` ou des paliers dans l'adresse (lus à l'ouverture, appliqués au
  lancement) : elle charge l'interface et les modèles (unités, bâtiments) sur une petite carte vierge
  interne (`MENU_MAP`, jamais jouée), puis affiche le menu. Le monde est généré au clic sur
  « Mode survie » (« Lancer la partie » après le choix du Héros jusqu'au 2026-11-21), derrière l'écran de chargement : génération, sol,
  décors, mise en place, premières images ; une seule génération par lancement. Une partie suivante
  (retour au menu, nouveau lancement) génère un nouveau monde, comme avant. Dans l'éditeur, seul
  « Aperçu survie » prépare un monde ; « Générer » reste la carte éditable ×1. Une préparation plus
  ancienne n'est jamais appliquée à la place d'une plus récente (`worldRequest`). Fond du menu : tant
  qu'aucune partie n'a été lancée, les écrans du menu ont un fond opaque (dégradé
  sombre de l'écran de chargement, classe `no-world`) au lieu du monde flou d'avant ; après une
  partie, le monde reste visible derrière, comme avant. Mesuré (graine 12345, ×20, Vite dev, Edge, RTX 2070, un jeu tiers partageant la
  carte graphique) : cache des shaders chaud, ouverture jusqu'au menu 3,0–3,5 s (avant : 18,1–18,3 s,
  monde compris), « Lancer la partie » jusqu'à la partie jouable 17,7–18,5 s (avant : 2,2–3,9 s, le
  monde étant déjà prêt), aperçu ×20 18,8–19,4 s ; profil neuf (cache froid) : 6,0 s, 38,4 s et
  23,8 s. Le temps de préparation est déplacé de l'ouverture vers le lancement, pas réduit : le menu,
  l'éditeur et les autres écrans sont accessibles ~15 s plus tôt, et aucun monde n'est construit si
  l'on ne joue pas ;
- **écran de chargement** (2026-11-19, `ui/loadingScreen.ts`, balisage et styles dans
  `index.html`) : affiché dès le début de la page (avant les scripts ; étapes : scripts, modèles des
  unités, des bâtiments, premières images), au lancement d'une partie (génération comprise) et
  dans l'aperçu de la survie de l'éditeur. Titre, paramètres du monde (graine, surface, dimensions,
  paliers), **barre** et **étape en cours** avec pourcentage. La barre avance avec le travail réel :
  étapes de la génération (forme, relief, mares, forêts, couloirs, camps, gisements, arbres, mise en
  forme des forêts, petits tas, camp de départ), morceaux du sol construits, décors posés ; parts des
  étapes = durées mesurées (×20, graine 12345). Étapes non mesurables (préparation de la simulation,
  modèles, mise en place de la partie, premières images) : bande animée et intitulé. La barre ne
  recule jamais ; la page se rafraîchit pendant la construction (pause d'affichage toutes les ~60 ms)
  et l'animation continue pendant un calcul. La scène n'est pas dessinée derrière l'écran avant
  l'étape « Préparation de l'affichage ». **Préchauffage des shaders** (2026-11-19, KI-81) : pendant
  cette étape, les shaders de tous les objets de la scène, y compris ceux encore cachés par le
  brouillard (camps, unités), sont préparés ; avant, le premier camp découvert figeait l'image 1,1 à
  2,9 s (navigateur sans cache des shaders). Mesuré : étape inchangée (22,6 à 24,2 s à froid).
  Même jour : un carreau de Baliste et un butin cachés, posés le temps de cette préparation, couvrent
  le premier tir de la Baliste et le premier objet au sol (avant : 1,2 à 1,6 s d'image figée chacun ;
  ~1 s de plus au chargement à froid). Depuis le 2026-11-21 (G63, partie sans Héros, donc sans unité
  sélectionnée au lancement) : quelques anneaux de sélection et d'ordre, visibles au centre du camp
  pendant ces images, préparent leurs shaders ; sans eux, la première sélection ou le premier combat en
  compilait deux en pleine partie (mesuré par test : 2 programmes ; 0 après). L'apparition du premier
  Paladin recruté n'en compile aucun. Depuis le 2026-11-29, une Maison d'atelier en chantier (translucide),
  cachée sous l'Hôtel de ville pendant ces images, prépare la variante des chantiers : le premier chantier de la
  partie compilait ce programme en pleine partie (1,5 à 2,2 s d'image figée mesurés à la pose de la première
  Caserne). Depuis le 2026-11-30, le **fantôme de pose** d'une Maison d'atelier (translucide, sans brume), caché de
  même, prépare la variante des fantômes : le premier fantôme d'un bâtiment d'atelier de la partie, au passage de
  la souris sur le terrain après Construire, figeait l'image ~1,4 s (66 à 77 ms au plus après ; chargement plus
  long d'environ 1 s, cache de shaders vide). **Temps de partie** (2026-11-19) : la partie mise en place
  reste en pause (`loop.timeScale = 0`, comme le menu Pause) pendant ses premières images, puis
  démarre au retrait de l'écran, quand les commandes deviennent disponibles : tick 0, compte à
  rebours de la première vague complet (« dans 300 s » depuis le 2026-11-30, 120 s avant), unités et stock de départ ; l'horloge de la
  boucle repart de cet instant (`Loop.start`), et la boucle plafonne de toute façon l'écart entre
  deux images (0,25 s) : aucun rattrapage du temps de chargement. Mesuré (×20, cache froid, deux
  parties de suite depuis le menu, dernière image de chargement allongée de 300 ms par le test) :
  première image jouable 10 à 15 ms après le retrait, 0 pas compté ; puis 30 pas/s. Correction
  annexe de la boucle (même jour) : un horodatage d'image antérieur à la reprise ne fige plus la
  partie (2 à 3 pas perdus avant ; `ARCHITECTURE.md` §3). Avant cette correction, après
  ~23 s de chargement à froid, la partie avait déjà fait 10 pas (0,33 s) au retrait de l'écran et
  17 (0,57 s) à la première image jouable. L'écran se retire après les premières images rendues
  (shaders compilés ; au lancement, aussi ceux des décors encore cachés par le brouillard). Pendant
  un chargement : aucune touche du jeu, un seul lancement (double clic sans effet). Échec : message
  (« … n'a pas pu être préparé » et la cause) et bouton (« Recharger la page » à l'ouverture,
  « Retour au menu » au lancement, « Fermer » dans l'éditeur). Temps observés (×20, Vite dev, Edge,
  RTX 2070, cache des shaders chaud) : ouverture ~18 s, lancement de la première partie 2 à 4 s,
  partie suivante (nouveau monde) ~18 s ; profil neuf (cache froid) : ouverture ~25 s, lancement
  ~26 s (KI-78).
  En jeu (graine 12345, ×20) : un Villageois récolte un gisement d'or à 80 cases du camp et le
  rapporte (or livré en 84 s) ; une Maison posée par le menu Construire à 46 cases du camp, sur
  une plaine, est construite. L'éditeur l'ouvre en
  **aperçu en lecture seule** (2026-11-18, `EDITOR.md` §1 ter : graine,
  surface, monde exact de la partie entièrement révélé) ; sa carte
  éditable « Générer » reste à la taille de référence (KI-79).

**Brouillard de guerre** (`render/fogOfWar.ts`, présentation seulement, jamais
lu par la simulation) :

- trois états par case : **jamais explorée** (noire), **explorée hors
  vision** (terrain mémorisé, assombri et désaturé), **visible** ;
- vision (cases) : **unités mobiles × 1,40 depuis le 2026-11-21** (G62) :
  unité **8,4** (6 avant ; Villageois compris), **Héros** : rayon propre
  au Héros joué (`HeroDef.visionRadiusTiles`, résolu dans son kit),
  **Paladin 16,38** (11,7 × 1,40 ; 11,7 = 9 × 1,30 depuis le 2026-11-20),
  **12,6** par défaut pour un Héros sans rayon propre (9 avant) ;
  bâtiments inchangés : **Baliste 21** (18 le 2026-11-02, 36 à la
  passe précédente ; 21 depuis le 2026-11-05, G46), **Hôtel de ville 21**
  (G50), **Tour terminée 18** (portées d'attaque inchangées), autre
  bâtiment 4, chantier 3 (`data/vision.ts`) ; depuis le 2026-11-30, +2 cases par rang de la Tour à tous les
  bâtiments terminés du joueur (N10 : +18, `Entity.visionBonus`). Portées d'attaque, de sorts et
  d'aggro inchangées ; simulation, exploration, brouillard et minimap
  lisent les mêmes rayons (`sim/vision.ts`). En
  préparation : Baliste, emplacements de l'armée, bâtiments ;
- **abords du camp** : au lancement, un disque de **25 cases** (22 avant
  le 2026-11-05) autour du point « Baliste » de la carte, c'est-à-dire
  l'origine du camp (la Baliste elle-même en est décalée depuis G50), est
  déjà **exploré** (terrain mémorisé, assombri), sans être visible
  (`INITIAL_EXPLORED_RADIUS`, `FogOfWar.exploreDisc`). Valeurs 21 et 25
  vérifiées dans `data/vision.ts` et `main.ts` le 2026-11-20 ; le
  paragraphe indiquait encore 18 et 22 ;
- une unité adverse hors vision n'est ni affichée, ni sélectionnable, ni
  dotée de barre de vie ; un tas jamais exploré n'est pas affiché ;
- rendu par une passe plein écran qui relit la profondeur (tout le décor,
  sans toucher aux matériaux) ; actif sur la carte procédurale, hors
  éditeur et « Tester le scénario » ; remis à zéro à chaque run ;
- **lisière** (2026-11-09, `render/fogEdge.ts`, réglages **PROVISOIRES**) :
  la frontière visuelle entre visible et exploré (assombrissement) et entre
  exploré et inexploré (noir) ne suit plus les bords des cases. La grille
  porte, par case, la **distance signée** à chaque lisière (canaux G et B
  de sa texture, recalculés par transformée de distance seulement quand une
  case change d'état, environ 1,3 ms par recalcul) ; le shader la déplace
  par un bruit en espace monde (ancré au terrain, graine de la carte ;
  amplitude 3 cases) **biaisé vers l'intérieur** (1,6 case) : la lisière
  est continue et irrégulière, avancées et creux, et déborde sur le terrain
  réellement visible, jamais l'inverse (aucun terrain hors vision éclairci,
  aucun terrain inexploré dévoilé). Fondu de l'assombrissement
  **asymétrique** (retouche du 2026-11-09, PROVISOIRE) : 0,6 case vers
  l'extérieur, **2,4 cases vers l'intérieur**, réparti dans la bande où la
  densité des nappes décroît ; le fondu symétrique ±0,6 tombait là où les
  nappes étaient encore à leur densité explorée et dessinait un trait net
  entre nappe assombrie et nappe claire (profil de luminance mesuré : bosse
  de +20 puis chute de 30 sur une case ; après la retouche, descente
  régulière). Ce dégradé visible → exploré **convient à Antoine**
  (2026-11-09). **Fondu du noir** (lisière de l'exploré ; réglage validé par
  Antoine le 2026-11-09) : asymétrique lui aussi, 0,6 case vers l'inconnu
  (inchangé : rien de l'inconnu ne devient perceptible avant sa
  découverte) et **2,4 cases vers le terrain exploré**, avec une **courbe
  en puissance 2,5** appliquée au fondu avant le mélange : le mélange vers
  le noir se fait en lumière linéaire et concentrerait sinon tout le
  changement perçu contre le noir (ligne nette même avec un fondu large).
  Mesure sur le tronçon est : pente maximale 12,7 points de luminance par
  quart de case au lieu de 18 ; un réglage plus large (3 cases, courbe 3)
  descend à 9,3 mais mange presque toute la bande grise du départ. La
  forme irrégulière de la lisière (amplitude, biais) est **validée** par
  Antoine.
  La **grille reste seule juge** de la visibilité gameplay : affichage des ennemis, barres de
  vie, sélection, aggro et Baliste AUTO lisent `isVisible` comme avant ; un
  ennemi peut donc être ciblable alors que la brume voile encore sa
  silhouette (voulu : voir les Mist Clouds, §6 septies) ;
- **mouvement du brouillard** (2026-11-09, `FOG_EDGE_TIMING`, durées
  validées par Antoine en jeu, rendu seulement) : la texture de la grille porte le champ
  **affiché**, animé par case. Une case nouvellement vue se dégage en
  **0,5 s** (noir, assombrissement, Mist Clouds et Ground Mist ensemble), à
  partir de l'aspect déjà affiché si le Héros continue d'avancer. Une case
  qui perd sa dernière source de vision reste affichée telle quelle pendant
  **2 s** (délai local), puis revient à la brume grise en **1,5 s** ; elle
  garde ses décors connus. Demi-tour pendant le délai : rien ne se referme ;
  retour pendant la reformation : la brume repart de sa densité courante.
  Partie en pause : le mouvement s'arrête. L'état de jeu, lui, change à
  l'image près : un ennemi hors de la vision réelle n'est plus affiché ni
  sélectionnable ni ciblable, sa barre disparaît, même si le terrain reste
  clair un instant, et rien ne se dévoile avant la grille. Distances
  recalculées seulement quand un ensemble de cases change (vision, délai
  expiré, exploration), jamais à chaque image ; une fois le Héros arrêté et
  la brume stabilisée, le rendu est exactement le rendu validé. Depuis le
  2026-11-18 (grand monde), ce travail ne porte que sur les **tuiles** de
  16 cases actives (vision, délai, animation) et les distances sont
  recalculées autour des seules tuiles changées : résultat identique à
  l'octet près au parcours complet (`tests/sim/brouillard-tuiles.mts`),
  0,3 à 0,4 ms par image en marche sur la grille de 468 × 468 (10 à 15 ms
  avant) ;
- les **décors** (arbres, rochers, petits décors) d'une case jamais explorée
  ne sont pas dessinés du tout (plus de silhouettes noires) ; ils
  apparaissent à l'exploration (`render/decorInstancing.ts`). Depuis le
  2026-11-18, sur le grand monde seulement (plus de 1 500 paquets), un
  paquet instancié sans aucun décor révélé est masqué en entier (ni parcouru
  ni testé pour le rendu et les ombres) ; à la référence (387 paquets), tous
  restent visibles : masqués, leurs shaders n'étaient préparés qu'au
  lancement de la partie (~1,5 s de simulation en moins au départ) ; une unité
  adverse masquée par le brouillard n'est plus animée (elle repart du repos
  une fois visible) ;
- **ombres portées** (KI-43) : depuis le 2026-11-20, la boîte de la caméra
  d'ombre du soleil est ajustée à chaque image à ce que la vue montre
  (alignée sur la vue, centre calé sur un texel, même direction du soleil,
  carte de 2048²) : plus de carré visible en dézoomant. À hauteur de jeu,
  texels de ~0,03 case (0,02 avant). En vue très éloignée (aperçu de
  l'éditeur), les ombres s'estompent entre 11 et 7 pixels d'écran par case
  puis ne sont plus calculées. Avant : boîte fixe de ± 20,8 cases, autour du
  centre de la carte puis du point visé (2026-11-18). Rendu à juger par
  Antoine.

**Caméra et Héros** (2026-11-02, demande d'Antoine ; depuis le 2026-11-21,
G63, la partie commence sans Héros : cadrage du camp au lancement, aucun suivi
automatique, un recrutement ne déplace pas la caméra) : le **portrait** d'une
carte de Héros centre la caméra sur ce Héros et le **suit** (position
affichée interpolée : fluide, sans à-coup), le sélectionne et le rend actif.
Un déplacement manuel de la caméra (défilement aux bords, glisser) lâche le
suivi : la caméra reste libre. **Espace** (en jeu, depuis le 2026-11-20, G59) : centre la
caméra sur l'**Hôtel de ville** du joueur et rien d'autre : zoom, pivot,
inclinaison et sélection (ou absence de sélection) conservés, aucun suivi
(le suivi du Héros est lâché) ; sans Hôtel de ville vivant, sur le centre
initial du camp ; sans effet hors d'une partie et sous un écran (pause,
paramètres). Avant : retour au Héros avec le cadrage par défaut. Le bouton
qui gardait le focus le perd d'abord (KI-24). Dans l'éditeur et « Tester le
scénario », Espace recadre comme avant ; R garde la caméra par défaut.

**Orientation des unités** (rendu) : une unité regarde dans le sens réel de
son déplacement (virage progressif), garde ce cap à l'arrêt, se tourne vers
sa cible quand elle attaque, lance un sort ou attend à l'arrêt, et reste
figée à sa mort. Vaut pour tous les modèles (Toon et officiels).

**Cavaleries** (bestiaire et éditeur seulement : ni recrutement ni vagues) :

| Unité | Camp | Coût | PV | Dégâts | Portée | Cadence | Vitesse | Rayon | Raté | Pop. |
|---|---|---|---|---|---|---|---|---|---|---|
| Cavalier léger (`cavalier`) | joueur (éditeur) | 15 | 430 | 24 | 1,2 | 1,3 s | 3,6 | 0,7 | 10 % | 2 |
| Razzieur (`razzieur`) | Neutre | 15 (valeur) | 430 | 24 | 1,2 | 1,3 s | 3,6 | 0,7 | 10 % | 2 |

Deux unités distinctes (identifiants, kits `cavalier` / `cavalier_barbare`,
modèles). Aucun bonus contre un type d'unité. Modèles Toon RTS « Light B »
(cheval, lance, petit bouclier), clips `Cavalry_Spear` : repos, garde, galop,
coup de lance, deux chutes. Le cheval humain a sa propre texture.

**Fond** (2026-11-02) : noir uni, plus d'image de ciel (montagnes, forêt,
horizon) derrière la carte ronde ; même rendu dans l'éditeur.

**Survie en temps réel continu** (2026-11-01, `main.ts` :
`startSurvivalRealtime`, `stepSurvivalWaves`, `completeSurvivalWave`,
`withRealtimeActions`) :

- **lancement** : « Mode survie » lance la partie (2026-11-21, G63 : plus
  d'écran « Choisir votre Héros ») ; Villageois et Baliste apparaissent et la
  simulation tourne aussitôt, **sans Héros** ; aucun écran de préparation ni
  de Boutique. On peut tout de suite récolter, construire, recruter le premier
  Paladin à l'Auberge (150 nourriture et 50 or depuis G64, §6 quattuordecies), explorer, combattre ;
- **vagues** : la première arrive **300 s** de simulation après le
  lancement (120 s avant le 2026-11-30, reculée de 3 minutes à la demande d'Antoine). **File d'attente** depuis le
  2026-11-30 (demande d'Antoine : garder un ennemi en vie ne doit plus faire gagner de temps) : chaque vague suivante
  part **110 s après le lancement de la précédente** (90 s après sa fin avant, + 20 s), sans attendre qu'elle soit
  repoussée ; deux vagues peuvent donc être en jeu ensemble, chaque groupe gardant les stats de sa vague (étiquette
  de vague des renforts, `EnemyReinforcementPlan.tag`, plusieurs renforts suivis par la simulation). Indicateur
  toujours « Vague N · dans X s », suivi de « · renforts : k groupes » tant que des groupes doivent encore entrer
  (la pause fige le compte). Une vague compte comme passée quand la suivante part (paliers de talents,
  `registerWaveReached`) ; « Vague N repoussée ! » s'affiche quand le terrain est vidé, sans autre effet ; la défaite
  affiche la dernière vague lancée. Seule la défaite termine la run ;
- **construction** (2026-11-02) : bouton **Construire** en bas à droite (à
  la place de l'ancien bloc Boutique / Vendre), actif quand le Héros est
  sélectionné ; il ouvre un petit panneau des bâtiments (nom, coût or /
  bois / pierre, disponible ou non ; pas d'icône, aucune n'existe). Choisir
  arme la pose (stock **déposé** uniquement) ; un clic gauche pose le
  chantier (payé, créé tout de suite dans la simulation), le Héros ou les
  Villageois sélectionnés partent le construire (sans constructeur
  sélectionné, le menu Construire reste grisé, G47) ; clic droit / Échap : annule. **N'importe où sur la
  carte**, à position libre (G48, §6) : plus de limite de territoire ; refusé hors
  carte, sur l'eau, une source debout, un obstacle bloquant, un bâtiment ou
  chantier, un mur, une unité, un sol non plat (pente, rampe). Les gros rochers, décors non bloquants,
  l'acceptent (règle du 2026-10-28, inchangée). La fiche du Héros n'a plus
  la liste « Construire : … ». **Palissade** et **Porte de palissade** au
  menu depuis le 2026-11-02 (tracé A → B, §6 octies) ;
- **production** (`data/production.ts`) : la fiche d'un bâtiment bâti
  propose « [A] <unité> — or · durée » (raccourci, voir « Raccourcis de production », §2, Fiche d'entité) pour les unités qu'il
  débloque (Caserne : Piquier, + Homme d'armes au Niv. 2 ; Camp d'archerie :
  Archer ; Église : Mage, Oracle, Vengeur). **File de production**
  (2026-11-02) : jusqu'à **10 commandes** par bâtiment (5 jusqu'au 2026-12-05, demande d'Antoine ;
  unités et amélioration du bâtiment mélangées), traitées **dans l'ordre des clics**,
  l'une après l'autre ; chacune est payée au clic (or) ; la fiche montre la file en **affichage compact**
  (2026-12-05) : la commande en cours sur une ligne (vignette, nom, barre avec le temps restant, croix ; « en pause :
  population pleine » en rouge), les suivantes en **petites vignettes numérotées** sur une rangée (abréviation tant
  que la vignette manque, « N3 » pour une amélioration sans vignette), remplissage « 3/10 » à droite du titre « File de
  production » ; l'infobulle d'une commande donne son libellé complet (« 2. Archer — en attente — clic : annuler ») ;
  un clic sur une commande l'annule, or **rendu** en entier ; file pleine :
  boutons « Produire » grisés, « File pleine (10) ». Une file perdue avec son bâtiment n'est pas
  remboursée. L'unité sort à la fin de sa durée (Piquier 6 s, Homme d'armes
  8 s, Archer 9 s, Mage et Oracle 14 s, Vengeur 16 s, provisoires), près du
  bâtiment, en Garde, si la population le permet. La production automatique
  de début de manche n'est plus utilisée ;
- **améliorations, technologies, Baliste** : depuis la fiche du bâtiment
  bâti (ou de la Baliste), en temps réel, **toujours par sa file** (20 s
  pour une amélioration, 30 s pour une technologie de Forge, provisoire ; durées de base, divisées depuis le
  2026-11-29 par la vitesse du rang de la Forge, §14 ;
  payée au clic, appliquée à sa fin ; une seule amélioration et une seule
  recherche d'une technologie donnée à la fois). Aucun écran ne fige plus
  le jeu (2026-11-05, §14) ;
- **menu Construire** : un clic gauche sur le terrain le ferme, sans rien
  faire d'autre (2026-11-02) ;
- **Boutique globale** et **inventaire de parchemins** : supprimés du code
  le 2026-11-04 (§8, §9 ; masqués en Survie depuis le 2026-11-02) ;
- encart **« AUTO BALISTE — prête »** : masqué en Survie (2026-11-02) ;
  il reste dans « Tester le scénario » ;
- **Baliste en mode AUTO** : n'acquiert et ne garde que des cibles **vues**
  par le camp du joueur (vision gameplay `sim/vision.ts`, mêmes rayons que
  le brouillard, positions simulées). Sa vision (18) égale sa portée (18).
  Un carreau déjà tiré poursuit sa course ;
- **Espace** : centre sur l'Hôtel de ville (2026-11-20, G59 ; retour au Héros et suivi avant) ;
- **décors instanciés** (KI-34) : sur la carte générée, arbres, rochers et
  petits décors sont regroupés par modèle et par morceau de 32 cases.

## 6 ter. Équipement, items et butin du Héros

Depuis le 2026-11-02 (valeurs PROVISOIRES) ; **banque d'items unique,
niveaux d'item et deux types de dégâts** depuis le 2026-11-05 (G46) ; la
récompense de vague de la même passe est **retirée** depuis le 2026-11-20
(G59) :

- **banque d'items** (`data/equipment.ts`, `EQUIPMENT`) : tout le loot vient
  d'un catalogue conçu à la main, **exactement 2 items par emplacement**
  (9 emplacements, 18 items), id stable, **aucune stat aléatoire** : un
  exemplaire porte un **niveau** (`ItemInstance`) et ses stats valent
  stats de base + progression × (niveau − 1) (`statsAtLevel`,
  déterministe ; deux exemplaires du même item au même niveau sont
  identiques). Trois **orientations** (`archetype`) : tank (PV max…),
  dégâts physiques (attaque de base, Tourbillon), dégâts magiques (mana,
  sorts offensifs) ; chaque emplacement n'en a pas forcément trois, la
  banque entière les propose. Le hasard ne porte que sur le choix de
  l'item (RNG déterministe du jeu) ;
- **deux types de dégâts** (`DamageType`, `sim/damage.ts`) : **physique**
  (mêlée, armes, flèches d'Archer, carreaux de Baliste et de Tour, Charge,
  **Tourbillon**) et **magique** (Boule de feu du Mage, effets d'arme,
  futurs sorts). Depuis G47, un dégât magique peut porter une **école**
  (`DamageSchool`, `data/damageTypes.ts` : feu, givre, arcane, nature, sacré,
  ombre) ; le type reste physique ou magique. Une seule voie de dégâts
  (`applyDamageToEntity` avec le type), aucune résistance pour l'instant :
  même quantité brute ; le type est porté par les événements et les données
  (équipement, talents, résistances et interface futures). Stats d'items :
  `physicalDamage` (s'ajoute à l'attaque de base, donc au Tourbillon qui la
  fige) et `magicDamage` (jamais à l'attaque de base ni au Tourbillon ;
  s'ajoute à chaque déclenchement d'un effet d'arme, G47, PROVISOIRE ; aucun
  sort offensif du Héros ne la lit encore). Le Soin n'est pas un dégât ;
- **récompense de vague : retirée** (2026-11-20, G59, décision d'Antoine).
  Une vague repoussée ne donne plus rien : ni choix entre deux items, ni
  panneau, ni annonce de gain (`run/waveRewards.ts`, `ui/waveRewardPanel.ts`
  et `RunState.pendingRewards` supprimés ; `applyWaveVictory` ne fait plus
  que passer à la vague suivante). Butin et or lâchés par les ennemis,
  expérience des combats, coffres des camps, Mine : inchangés.
  Console : `arrowRewards.grant / pending`.

- **items** (`data/equipment.ts`) : id, nom, description, **rareté**
  (Commune blanc, Peu commune vert, Rare bleu, Épique violet, Légendaire
  orange : couleur du nom et du cadre), type, **emplacement** (arme
  principale, main secondaire, bouclier, casque, épaulières, cape ; main
  secondaire et bouclier partagent la main gauche), **visuel** (source de
  pièces — Western Kingdoms, Barbares, futures —, pièce, échelle, rotation,
  décalage : format des mains de l'Atelier), **orientation**, **stats** au
  niveau 1 en points affichés (PV max, mana max, régénération de mana,
  dégâts physiques, dégâts magiques, vitesse d'attaque en %, vitesse de
  déplacement), **progression par niveau** (mêmes clés), **effets**
  déclenchés (ci-dessous), **Héros autorisés** (`allowedHeroes`, absent = tous ;
  aucun item restreint aujourd'hui), **valeur de vente** (or, futur Marché) ;
- **banque actuelle** (2 par emplacement, valeurs provisoires) : arme
  principale Épée du débutant (physique, +24 dégâts physiques, +4 par
  niveau ; grille G65, +3 et +0,5 avant) et Lame des braises (physique, +32, feu +24) ; main secondaire
  Dague de chasse (physique) et Orbe de concentration (magique) ; bouclier
  Bouclier robuste (tank, +190 PV) et Targe runique (magique) ; casque Heaume
  de fer (tank) et Diadème du sage (magique) ; épaulières Épaulières de
  garde (tank) et Spallières du berserker (physique) ; torse Cuirasse de
  plates (tank, rare) et Cotte de bataille (physique) ; bras Gantelets
  lourds (physique) et Manches du tisseur (magique) ; jambes Grèves de
  marche (tank) et Chausses légères (physique) ; cape Cape de laine (tank)
  et Mante arcanique (magique, rare). La Hache du chef pillard est retirée
  (la Cuirasse de plates la remplace dans les coffres) ;
- **inventaire** : depuis le 2026-11-02, inventaire unique de 20 cases
  (`sim/inventory.ts`, §6 quinquies) : équipements et ressources dans les
  mêmes cases, items équipés par emplacement ; équiper, remplacer (l'ancien
  revient au sac), retirer ; jamais d'item perdu ni dupliqué ;
- **acquisition** (2026-11-05, G47, une seule règle : `acquireItem`,
  `acquisitionPlan`, `sim/inventory.ts`) : le butin ramassé
  (coffre compris) passe par elle (la récompense de vague aussi, jusqu'à son retrait le 2026-11-20). Pièce **portable** (`canHeroEquipItem`)
  et **emplacement vide** : équipée directement, sans passer par le sac.
  Emplacement occupé (ou main gauche prise par l'autre type) ou pièce non
  portable : **sac**, sans jamais remplacer une pièce portée ni comparer les
  puissances. Sac plein : refus, rien n'est perdu ; le butin reste au sol. Un
  emplacement vide n'exige aucune case ;
- **stats finales** = fiche du niveau + bonus d'équipement, recalculées
  d'un bloc (`refreshHeroStats`) : rien ne se cumule ; PV et mana actuels
  gardent la même proportion du maximum quand l'équipement change (équiper
  puis retirer ne soigne jamais), augmentent du même écart à la montée de
  niveau ; mort et retour gardent l'équipement ;
- **effets d'arme** (2026-11-05, G47, PROVISOIRE ; remplace « feu à chaque
  coup ») : « toutes les **N** attaques, **K** déclenchements » d'un effet,
  aujourd'hui des dégâts magiques d'une des six écoles. Comptées : les attaques
  de base qui **touchent** ; jamais un raté, une esquive, un élan annulé, le
  Tourbillon, un sort, un dégât périodique ni un autre déclenchement. Au seuil,
  compteur remis à 0, K événements de dégâts distincts au même pas, sans
  hasard. Dégâts par déclenchement : **valeur + bonus `magicDamage` du Héros**,
  jamais `physicalDamage`. Le compteur appartient à l'effet porté : conservé
  à la montée de niveau et au changement d'une autre pièce, perdu si l'arme est
  retirée. Le montant ne monte pas avec le niveau de l'exemplaire. Aucun effet
  de statut (le givre ne ralentit pas). Lame des braises : N = 1, K = 1, feu 3,
  jeu inchangé hors bonus magique. Retour : texte de l'école à l'impact (feu
  « 🔥3 » conservé) et flash de coup ;
- **interface** : inventaire du Héros (touche I) avec ses emplacements
  (« Retirer ») et son sac d'objets (« Équiper »), cartes à la couleur de la
  rareté ; chaque carte montre le **niveau** de l'exemplaire et son
  orientation. Console : `arrowItems.give / equip / unequip / list` (`give`
  va toujours au sac, c'est un outil de test).
  `?items=demo` met les items du catalogue dans le sac au lancement ;
- **ergonomie RTS** (2026-11-05, G46) : **Maj + clic** pendant la pose d'un
  bâtiment place, paie et **reste en mode de pose** du même bâtiment
  (fantôme prêt pour le suivant ; chaque pose validée et payée à part ;
  ressources insuffisantes → sortie avec « Ressources insuffisantes » ;
  Échap quitte toujours ; Héros et Villageois constructeurs) ; le tracé de
  Palissade est inchangé. **Double-clic** sur un bâtiment allié : tous les
  bâtiments alliés **du même type visibles à l'écran** (viewport, hors
  brouillard) sont inspectés en groupe (anneau sur chacun, fiche
  « Maison ×4 ») ; la fiche et les actions restent celles du bâtiment
  cliqué (pas de commandes groupées, limite documentée) ;
- **visuel en jeu** : l'arme et le bouclier équipés apparaissent dans les
  mains du Héros (même placement que l'Atelier, pièces de toute source). Au
  travail, l'outil (hache, pioche, marteau de chantier) remplace l'arme le
  temps du travail ; sans arme, le marteau du Paladin reste son arme. Les
  pièces de corps (casque, épaulières) ne sont **pas encore** affichées en
  jeu (KI-44) : leurs stats s'appliquent ;
- **butin (fondation)** : item au sol (`World.dropItem`), pièce de l'item,
  anneau et colonne de lumière à la couleur de la rareté, caché tant que
  sa case n'est pas explorée ; clic droit du Héros → ramassage (0,6 s,
  barre de progression) → sac d'objets (« Butin : … ») ; sac plein : l'item
  reste au sol. `?loot=demo` pose les items du catalogue autour de la
  Baliste. La pièce est couchée sur sa face la plus large, légèrement
  inclinée, orientation fixe tirée de son id (KI-45 corrigé le 2026-11-02) ;
- **butin branché** (2026-11-02, `data/loot.ts`, RNG du monde) : coffres
  des camps neutres (§6 quater) et Maraudeur abattu (12 %, item commun,
  une fois par mort) ; l'item tombe au sol et se ramasse comme ci-dessus ;
- **items de coffre** : tables de `data/loot.ts` (Épée du débutant,
  Épaulières de garde, Bouclier robuste, Lame des braises, Cuirasse de
  plates en rare) ; un item lâché ou donné par la console est de niveau 1.

## 6 quater. Camps neutres et coffres

Première boucle d'exploration (2026-11-02, valeurs PROVISOIRES,
`DESIGN_DECISIONS.md` G14) :

- **génération** (`placeCamps`, carte procédurale seulement) : un **petit
  camp** (toujours) et un **grand camp** (sur la plupart des graines, à
  plus de 20 cases du petit), à 31-38 cases du centre : hors de la zone
  explorée au départ (22) et de l'anneau des vagues, loin du bord.
  Clairière de rayon 3,5 sans eau, relief, rampe, rocher ni tas ; au plus
  4 arbres, retirés ; abords ouverts et reliés à pied à la Baliste.
  Déterministe sans tirer dans la RNG de la carte : le reste du terrain
  d'une graine est inchangé. Un petit tas à côté (3 bois, ou 2 pierre pour le camp suivant ; G50) ;
- **décor** : feu de camp, tente, bannière, caisses, tonneau, tas de bois,
  râtelier d'armes (seconde tente et seconde bannière pour le grand camp),
  en props **traversables** comme tout décor ; flammes et **une lumière
  ponctuelle** par camp, éteinte tant que le camp n'est pas découvert ;
- **gardes** (`data/camps.ts`) : petit camp 2 Maraudeurs, 1 Traqueur,
  1 Féticheur ; grand camp 2 Maraudeurs, 1 Ravageur, 2 Traqueurs,
  1 Féticheur. Stats de base (pas de montée par vague). Ils ne comptent
  pas pour la fin d'une vague et ne marchent jamais vers la Baliste ;
- **comportement** (`sim/systems/camps.ts`) : au calme, à leur poste ; un
  adversaire dans la **zone de détection** (6 / 6,5 cases du centre) ou un
  garde blessé met le camp en **alerte** : tous les gardes chassent dans la
  **laisse** (11 / 12 cases) ; l'alerte retombe quand plus personne n'y est,
  les gardes **rentrent** à leur poste (adversaires ignorés en chemin) et
  s'y régénèrent (10 % des PV max par seconde) ;
- **camp au calme** : jamais ciblé automatiquement par les unités du
  joueur (un Héros en Garde qui voit un camp ne fonce pas dessus) ; un
  ordre d'attaque, l'entrée dans la zone de détection ou une blessure
  lancent le combat ;
- **brouillard** : rien du camp n'est visible avant exploration (gardes,
  coffre, flammes, lumière ; le décor est noirci par la passe de
  brouillard) ; ensuite mémoire normale, gardes visibles seulement dans la
  vision ; annonce « Camp de pillards découvert ! » ;
- **états** : non découvert (présentation, `main.ts`), actif, nettoyé
  (tous les gardes morts : annonce, coffre ouvrable, pas de retour des gardes
  pendant la run ; plus d'or au sol depuis le 2026-11-23, G70 : avant 8 / 15) ;
- **annonces prioritaires** (2026-11-23, KI-72) : « … découvert ! » et
  « … nettoyé ! Le coffre peut être ouvert » (« … N or au sol » avant G70) gardent la ligne d'annonce pendant leur
  affichage (1,6 s) ; un message ordinaire arrivé entre-temps s'affiche juste après
  (le dernier seulement), il n'est plus perdu ni n'efface l'annonce du camp ;
- **XP** : système existant (zone de partage, plafond par kill) : 58 XP
  pour le petit camp (le Paladin passe niveau 2). Pas de prime d'or par
  kill pour ces unités (barème `KILL_REWARD` sans elles) ;
- **coffre** (`World.chests`) : low-poly (bois, ferrures, serrure dorée) ;
  camp défendu → clic droit refusé (« Camp encore défendu ») ; nettoyé →
  anneau doré qui pulse, clic droit → le Héros y va et l'ouvre en **1 s**
  (barre d'action), couvercle relevé, une seule fois ; l'item tiré de la
  table du camp tombe au sol devant le coffre (« Coffre ouvert : … ») ;
- **tables** : petit coffre Commune 60 %, Peu commune 30 %, Rare 10 % ;
  grand coffre 30 / 50 / 20 %. Toujours un item ;
- **difficulté mesurée** (simulation, Paladin seul) : petit camp gagné au
  niveau 1 avec 55-69 % des PV ; grand camp mortel au niveau 1, gagné au
  niveau 2 avec l'Épée du débutant (~40 % des PV).
- Règle **validée par Antoine** (2026-11-02) : un camp au calme n'est jamais
  ciblé automatiquement par les unités du joueur.

## 6 quinquies. Inventaire unique, or physique, HUD et contrôles

Depuis le 2026-11-02 (valeurs PROVISOIRES, `DESIGN_DECISIONS.md` G15) :

- **inventaire unique du Héros** (`sim/inventory.ts`, `Entity.hero.inventory`,
  recopié dans la run) : **20 cases** ; bois, pierre et or en **piles de 5**
  (`RESOURCE_ITEMS.maxStack`), un équipement par case ; les items portés
  sont dans les emplacements et ne prennent pas de case. Plus de sac de 6
  ni de sac d'objets de 12. Ajout : piles entamées d'abord (ordre des
  cases), puis cases libres ; sac plein : ramassage **partiel**, le reste
  reste au sol ; un équipement qui va au sac exige une case libre (règle
  d'acquisition, §6 ter) ; rien ne disparaît ;
- **or** : depuis le 2026-11-03, l'or est une **monnaie** (§6 nonies). **Plus aucun tas d'or au sol depuis
  le 2026-11-23** : ni à la mort d'un ennemi (G69, §6 novodecies ; avant : `ENEMY_GOLD_DROPS`), ni au nettoyage
  d'un camp (avant : 8 / 15 or en tas de 5 près du feu), ni dans un baril (G70, §6 vicies) ; rien n'est crédité
  à la place. (Avant : tas ramassé automatiquement par le Héros au contact, G42.) **Sources d'or** : gisements
  (extrait, déposé), **Mine** (infrastructure,
  tranche toutes les 60 s), or de départ (une vague repoussée ne donne plus d'or depuis G46) ;
- **dépôt** à la Baliste : **supprimé le 2026-11-03** (§6 undecies) ; les
  équipements restent dans le sac ;
- **stock** : bâtiments, recrutement, améliorations ne lisent que le stock
  (nourriture depuis G64, bois, pierre, or) ; jamais le sac ni le sol ;
- **HUD** (layout officiel du 2026-11-02, `ui/hudDefaultLayout.ts`) :
  ligne économique permanente en haut à droite (Nourriture depuis G64 | Bois | Pierre | Or | Pop.
  utilisée / maximum, valeurs **stockées** ; puis, depuis le 2026-12-05, deux petits onglets cliquables
  **Villageois N** et **Militaires N**, demande d'Antoine : unités vivantes du joueur, ni Héros ni bâtiment ; un
  clic sélectionne une unité de ce type au hasard, jamais la même deux fois de suite, et centre la caméra dessus,
  zoom et angle gardés ; onglet grisé à 0 ; `ui/economyHud.ts`, `main.ts` `pickRandomUnit` ; **largeur** : sous
  1 800 px de large, les deux onglets n'ont plus que leur icône et leur nombre (libellé dans l'infobulle), sous
  1 500 px toute la ligne perd ses libellés, sous 1 200 px ses écarts se resserrent — avec ses libellés, la ligne
  chevauchait l'indicateur de vague sous ~1 800 px, KI-168), seule en haut à droite avec la
  fiche d'une sélection dessous ; **Vague** en haut au centre ; **cartes des
  Héros en bas à gauche** juste au-dessus de la barre d'XP, une par Héros
  recruté, les suivantes empilées au-dessus (depuis le 2026-11-21, G63 ;
  portrait rond avec **médaillon du niveau** à cheval sur son bord bas droit,
  nom, PV, mana ; aucune avant le premier recrutement, §6 tredecies) ;
  en bas, bouton **Inventaire** (sac, touche I), **barre des 6 sorts**
  centrée, bouton **Construire** (touche **B** depuis le 2026-11-20, affichée
  sur le bouton comme le I de l'Inventaire ; exactement l'action du bouton,
  sans effet s'il est grisé, sans modificateur, jamais sous un écran ni dans
  l'éditeur ; aucune autre commande n'utilisait B), à 12 px les uns des autres, boutons
  centrés sur la barre des sorts ; **surbrillance** (2026-11-20) : la
  surbrillance dorée du survol (contour et halo, règle commune des boutons)
  vient aussi de la **touche du raccourci** tenue (I, B, 1 à 6 ; au moins
  150 ms pour un appui bref, jusqu'au relâchement en maintien, la
  répétition du clavier ne relance aucune action ; retirée à la perte de
  focus, onglet masqué, pause, écran, éditeur ; `ui/keyHighlight.ts`) et du
  **sort actif** : emplacement éclairé pendant toute l'incantation du Soin
  et tout l'effet du Tourbillon, d'où que vienne le lancement, lu sur
  l'état de la simulation (`spellCast`, `whirlwind`), rien pour un
  lancement refusé ; les trois sources se cumulent ; **barre d'action globale**
  (`ui/actionProgress.ts`) juste au-dessus des sorts, même largeur,
  absente sans action ; **barre d'XP de la ville** presque pleine largeur
  tout en bas (« Ville · Niv. N » à gauche, progression à droite ; celle du
  Héros jusqu'au 2026-11-21). Barre des sorts, Inventaire et cartes : seulement
  avec un Héros recruté (sorts et inventaire du Héros actif). Sous 1 200 px de large,
  Inventaire, sorts et Construire s'alignent à 12 px après l'encart du
  Héros au lieu d'être centrés (variante compacte, même ordre). Le panneau
  **Construire** s'ouvre au-dessus du bouton, aligné sur son bord gauche
  (sur son bord droit près du bord de l'écran) : il ne recouvre plus la
  barre des sorts ;
- **minimap** (2026-11-20, G59, première version ; `ui/minimap.ts`) : en
  bas à droite, au-dessus de la barre d'XP, à droite du bouton Construire ;
  carré de 96 à 240 px selon la fenêtre (234 px à 1600 × 900, 114 px à
  1024 × 640). Le **monde entier**, nord en haut, orientation fixe. Terrain
  (herbe, terre, eau, relief plus clair, arbres, pierre, or) dessiné une
  fois par carte, un pixel par case ; **inexploré noir** (rien du terrain),
  **exploré hors vision** assombri, **visible** en clair, lus sur la grille
  de visibilité de jeu ; repères : unités (points clairs) et bâtiments
  (carrés bleus) du joueur, **Hôtel de ville** (grand carré bleu cerné de
  blanc), **Paladin** (losange doré), ennemis en rouge **seulement sur une
  case visible à l'instant** (ils disparaissent dès la perte de vision, sans
  attendre le retour de la brume affichée) ; cadre blanc de la zone vue par
  la caméra. **Clic gauche ou glisser** : la caméra va au point (zoom et
  orientation conservés, suivi du Héros lâché) ; ni sélection, ni ordre ;
  clic droit sans effet ; rien n'atteint le terrain derrière elle. Bloc du
  HUD déplaçable par l'outil de calibration. Coût mesuré sur le monde ×20
  (173 889 cases) : relecture du brouillard ~1,1 ms 5 fois par seconde au
  plus, dessin ~0,06 ms 10 fois par seconde au plus, soit ~5 ms de travail
  par seconde. Limites : KI-86 ;
- **disposition du HUD verrouillée** par défaut (2026-11-02) : MAJ ne
  fait rien, ni poignée ni guide. Paramètres > **HUD** > « Disposition du
  HUD » : « **Déverrouiller la disposition du HUD** » (décochée par défaut,
  mémorisée localement) rend disponible l'**outil de calibration**
  (`ui/hudLayout.ts`), inchangé : MAJ maintenue = mode calibration (cadre
  léger, noms des blocs après 0,4 s, poignée de taille, barre d'action
  fantôme, grille optionnelle). MAJ + glisser le fond ou le cadre d'un bloc
  (Héros, Sorts, Action, Inventaire, Construire, Économie, Vague, XP) le
  déplace ; jamais depuis un bouton, un sort ou un item d'un bloc composé.
  Poignée bas droit : échelle uniforme 65–175 % (Héros, Sorts, Inventaire,
  Construire, Économie, Vague), largeur 160–900 et hauteur 8–32 px
  (Action), largeur 200–4000 et hauteur de barre 6–24 px (XP). Pendant le
  glisser : guides du centre de l'écran, alignements sur les bords et
  centres des autres blocs, équidistance entre 3 blocs (« N px = N px »),
  distances au voisin et aux bords, infobulle (X/Y en %, L/H en px,
  échelle) ; aimantation à 8 px, ALT = sans aimantation. Réglage d'un bloc
  sauvegardé en ancre (début, centre, fin par axe) + décalage en px, au
  moins 24 px à l'écran, sauvegarde locale automatique ; un réglage local
  passe avant le layout officiel, bloc par bloc. « Réinitialiser la
  disposition du HUD » revient au **layout officiel** (pas à l'ancien) ;
  « Copier la disposition du HUD » (JSON, même format que le layout
  officiel, position affichée de chaque bloc), « Charger une
  disposition », grille de calibration (10 px). Pas de défilement caméra
  pendant MAJ (déverrouillé) ni pendant le glisser. Valeurs provisoires ;
  compteur FPS seulement en mode debug (`?debug` ou F3) ; mesures de
  performance avec `?perf` (outil de diagnostic, 2026-11-21 : sonde
  `window.arrowPerf`, sans effet sur le jeu ; `arrow-tactics/tests/perf/`) ;
- **fenêtre du personnage** (I) : silhouette (tête, épaules, torse, bras,
  main droite, main gauche = main secondaire ou bouclier, jambes, cape),
  statistiques, sorts, sac en grille 5 × 4 (icône, quantité, cadre de
  rareté ; **une icône par emplacement réel** depuis G47, table unique
  `ui/slotIcons.ts`, commune à la récompense et à l'Éditeur d'items),
  infobulles (ressource : nom, quantité ; équipement : nom,
  rareté, emplacement, type, stats, effet, valeur). Glisser-déposer :
  déplacer, échanger, fusionner les piles ; équiper vers un emplacement
  compatible ; remplacer (l'ancien item revient dans la case d'origine) ;
  retirer vers le sac ; double-clic : équiper / retirer. **Clic droit**
  (G47) : sur une pièce du sac, équiper (emplacement occupé : l'ancienne pièce
  revient dans la case libérée ; non portable : refus avec message) ; sur une
  pièce portée, retirer vers une case libre (sac plein : elle reste portée,
  « Inventaire plein »). Le clic droit reste dans la fenêtre : ni menu du
  navigateur, ni ordre au monde derrière. Emplacements torse, bras, jambes : données, stats et interface (pas de visuel, KI-44) ;
  **déplaçable** par le joueur (2026-11-02) : clic maintenu sur son fond
  puis glisser (jamais depuis une case, un item ou un bouton) ; au moins
  80 px à l'écran, en-tête jamais au-dessus du bord haut ; position
  mémorisée localement ;
- **Héros désélectionnable** (2026-11-05, G47, remplace le « Héros
  permanent » de G15) : la sélection peut être le Héros, des unités, des
  Villageois, des bâtiments ou **rien**. Clic gauche sur un terrain vide, hors
  mode spécial : vide la sélection. **Échap** : annule d'abord un placement ou
  un ciblage, sinon vide la sélection, sinon ouvre la pause. Sans sélection, un
  clic droit ne commande personne ; les ordres ne vont qu'aux unités
  sélectionnées ; rien ne resélectionne le Héros après un ordre. Il est
  sélectionné au lancement (PROVISOIRE), puis par clic sur lui ou sur le
  portrait (qui recentre aussi la caméra et reprend le suivi ; plus par Espace depuis le 2026-11-20). Le **HUD RPG**
  (portrait, PV, mana, niveau, sorts, inventaire) ne dépend pas de sa
  sélection. Construire exige un constructeur sélectionné (Héros ou
  Villageois) ; « Réparer » d'une fiche ordonne toujours au Héros (PROVISOIRE).
  Politique de caméra inchangée ;
- **caméra** : défilement par les bords (4 bords, coins), temps réel,
  limites de la caméra ; jamais sur un panneau d'interface, ni avec
  l'inventaire, un menu ou les Paramètres ouverts, ni quand la fenêtre n'a
  plus le focus (Alt+Tab, 2026-11-14 : le dernier point connu au bord ne
  fait plus défiler). Les pixels extrêmes des quatre bords sont toujours le
  canevas, quelle que soit la taille de la fenêtre (vérifié en 1600 × 900,
  1280 × 720 et 1100 × 700). **Fenêtre Windows** (Tauri 2, 2026-11-14,
  `ui/desktopWindow.ts`) : pendant une partie active, le curseur reste
  visible et confiné à la fenêtre ; il est libéré par Échap, par la perte
  du focus et dès que la partie s'arrête (menu de pause, écran de fin) ; il
  est repris au premier clic dans la fenêtre. Dans la fenêtre Windows, un
  seul appui sur Échap ouvre le menu de pause même avec une sélection (le
  Paladin sélectionné au lancement), qui est conservée ; une annulation en
  cours (sort, ralliement, inventaire, menu Construire, pose) passe toujours
  avant le menu, mais la souris est libérée dès cet appui. Dans le
  navigateur, la chaîne d'Échap ne change pas (le premier appui vide la
  sélection). Sensibilité inchangée. Au 2026-11-14, l'exécutable n'a pas
  encore pu être produit ni essayé : la compilation Rust est bloquée sur le
  poste d'Antoine par le Contrôle intelligent des applications de
  Windows 11, qu'il garde activé (`build_script_build.exe` refusé) ; comportement vérifié dans le code et, pour la partie
  navigateur, en jeu. Paramètres > Caméra :
  « Vitesse de déplacement de la caméra » (25 à 250 %, sauvegardée) ;
- **Soin** : curseur normal entouré d'un petit cercle jaune pendant que
  le joueur cherche sa cible ; dès la validation, ce cercle disparaît (plus
  de pulse : il dérivait vers la droite) et un **bref flash jaune** de
  l'anneau d'unité, sous la cible, confirme le clic (0,25 s, à la position
  rendue de l'unité, suit une cible qui bouge ;
  `render/spellTargetFeedback.ts`) ; l'incantation prend le relais ;
- **sac 3D** : Paladin à l'échelle visuelle 1,4 (rayon de jeu inchangé) ;
  sac plus gros, attaché à l'os du dos, visible dès que le Héros porte du
  bois, de la pierre ou de l'or ;
- **Éditeur de maps** : ouverture sur une carte vierge 96 × 96 (disque de
  la carte Hero RTS, herbe plate, rien d'autre que la Baliste au centre) ;
  les anciennes cartes restent chargeables. **Aperçu survie** (2026-11-18,
  `EDITOR.md` §1 ter) : monde exact d'une partie pour une graine et un
  multiplicateur de surface, en lecture seule, entièrement révélé,
  simulation suspendue, vue entière et centrage sur le camp. Son camp de
  départ dessine les mêmes unités et bâtiments qu'une nouvelle partie
  (depuis le 2026-11-21, G63 : 2 Villageois, aucun Héros) ; le marqueur du
  Départ en édition garde le Héros d'essai de « Tester le scénario ».

## 6 sexies. Barils, production, ralliement, réparation

Depuis le 2026-11-02 (valeurs PROVISOIRES, `DESIGN_DECISIONS.md` G16) :

- **barils** (`barrel`, `MapDef.destructibles`) : objets neutres
  destructibles, une case bloquante, 40 PV (4 avant G65 ; le Paladin les casse toujours en deux
  coups), jamais ciblés automatiquement (seulement sur ordre d'attaque),
  ni XP, ni prime, hors du compte de fin de vague. Petit tremblement à
  chaque coup, éclats de bois à la destruction. Visibles une fois la case
  explorée. **Aucun butin depuis le 2026-11-23** (G70, §6 vicies ; avant : 30 % de chance d'une ressource au
  sol, 1 ou 2 bois, pierre ou or, RNG du monde) ; jamais d'équipement. Ceux des
  camps (2 au petit, 3 au grand) sont **dérivés** du camp (2026-11-04,
  `data/campLayout.ts`) ; un baril posé dans l'éditeur est indépendant ;
- **Mine 3 × 3** : emprise logique (collision, pose, chantier, sélection,
  pathfinding, destruction) et modèle calé sur l'emprise ; production
  inchangée (tranche toutes les 60 s) ;
- **production passive des bâtiments militaires** (2026-12-05, demande d'Antoine : « tout bâtiment militaire de
  production produira par exemple 1 archer niveau 1 par minute passivement. Puis 2 par minute niveau 2 etc. »,
  pour redonner de la place aux unités militaires ; ses choix : gratuit, en pause quand la population est pleine,
  vitesse de l'Auberge, rangs N10 pour les trois bâtiments plafonnés au N2) : chaque **Caserne, Camp d'archerie,
  École de magie, Église et Écurie** bâtie fait sortir **gratuitement N unités par minute au rang N** (N1 : une
  toutes les 60 s ; N10 : une toutes les 6 s), chaque exemplaire pour lui-même. Unités de son roster **à tour de
  rôle** : Caserne N1 Piquier seul, puis Piquier et Homme d'armes ; Église Oracle et Vengeur. Accéléré comme les
  recrutements (Auberge : +20 % par rang ; Auberge N10 : une toutes les 21,4 s au N1). Le compteur avance seulement
  s'il reste une place de population après les unités qui attendent leur sortie et les recrutements commandés
  (qui passent d'abord) ; sinon il est **en pause** et reprend où il en était. L'unité sort comme une recrue
  (entrée, ralliement). Pas pendant le chantier. Fiche : « Production passive : 1 par minute, gratuit : Archer ·
  prochain dans 37 s » (ou « en pause : population pleine ») ; le rang suivant indique « production passive N + 1
  unités / min ». `BuildingDef.passiveProduction`, `run/rankEffects.ts` (`passiveProductionSpecs`, donné à la
  simulation dès le lancement et à chaque changement de rang), `sim/systems/buildingProduction.ts`
  (`tickPassiveProduction`) ; test `production-passive`. **Équilibrage** : beaucoup plus d'unités militaires ;
  la population (Maisons) devient le vrai frein ;
- **sortie de production** : une unité produite apparaît DEVANT son
  bâtiment (face +Z du modèle tournée par sa rotation), case la plus proche
  du milieu de la façade ; façade bloquée : deuxième rangée devant, puis les
  côtés ; derrière en dernier recours ;
- **point de ralliement** (`Entity.rally`, simulation) : **clic droit sur le
  terrain** avec le producteur sélectionné (2026-11-05, G47 ; plusieurs
  producteurs du même type au double-clic : le même point pour tous), ou
  bouton « Ralliement » (petit carré translucide, conservé pour l'instant)
  sous sa fiche puis clic sur le terrain ; chaque unité produite sort devant
  puis y marche. À la pose (clic), **l'anneau du drapeau clignote** (2026-12-05, demande d'Antoine : 0,9 s, allumé et
  éteint toutes les 0,15 s, grossi de 40 % au départ ; contour de la source pour un ralliement sur une ressource). Priorités du clic droit : interface → interface seulement ;
  unités sélectionnées → ordre d'unité ; producteurs sans unité → ralliement ;
  rien de sélectionné → rien. Jamais ralliement et déplacement du Héros ensemble. Gardé jusqu'à un nouveau point, « Retirer le ralliement » ou la
  destruction du bâtiment. Drapeau au sol et ligne pointillée quand le
  bâtiment est sélectionné, marqueur très discret sinon ;
- **barre de progression des files** (2026-11-05, G47) : sur la fiche, le
  premier ordre (unité, recherche, amélioration, Baliste) affiche « 1. Nom ✕ »
  et la barre d'action du Héros (même composant, durée restante) ; les suivants
  « 2. Nom — en attente ✕ », sans barre. Ordre terminé : le suivant repart de
  0 ; annulation : la barre disparaît ;
- **murailles diagonales** : supprimées avec tout le Wall V1 le
  2026-11-02 (remplacé par la Palissade V2, §6 octies) ;
- **réparation** : bouton « Réparer — coût » sur la fiche d'un bâtiment
  allié bâti et endommagé (Baliste comprise), ou, depuis le 2026-11-08
  (G53), **clic droit** d'un Héros ou d'un Villageois sélectionné sur un
  bâtiment allié endommagé (capacité générique `canRepair`, `sim/orders.ts` :
  toute unité qui construit répare ; jamais une unité militaire). Coût : 50 % du prix de
  construction pour 100 % des PV, proportionnel aux PV manquants (or au
  demi supérieur, bois et pierre arrondis ; Baliste : base 30 or, 10 bois,
  10 pierre ; Hôtel de ville : 30 or, 20 bois, 20 pierre), payé d'avance sur
  le stock, une seule réparation à la fois par bâtiment (clic droit : le
  réparateur sélectionné le plus proche la prend, les autres unités se
  déplacent vers le point ; bâtiment intact : aucun ordre ; stock
  insuffisant ou réparation en cours : message). Le réparateur va au
  bâtiment et le répare (geste de chantier ; barre d'action pour le
  Héros), 10 s pour 100 %, même vitesse pour les deux. Ordre
  manuel, mort du réparateur ou perte du bâtiment : arrêt, et la part non
  utilisée est rendue (or au dixième, bois et pierre à l'unité
  inférieure). Jamais automatique : seul un clic lance une réparation ;
- **défense locale des bâtiments** (2026-11-08, G53,
  `sim/systems/localDefense.ts`, valeurs provisoires) : quand un bâtiment
  allié **encaisse des dégâts** (toutes sources, `Entity.damageTaken` posé
  par `applyDamageToEntity`), les unités **militaires** (dégâts > 0, jamais
  un Villageois ni un garde de camp) **inactives** (Garde ou comportement
  autonome, sans cible, hors Provocation) à moins de **22 cases** de
  simulation (jamais la caméra) reçoivent un ordre `defend` : elles
  rejoignent le bord du bâtiment du côté où elles sont, en combattant ce
  qu'elles rencontrent (ciblage normal), puis repassent en Garde à
  l'arrivée. Un ordre du joueur (déplacement, attaque, travail, sort) n'est
  **jamais** écrasé ; une unité déjà en défense garde son intervention ; au
  plus une alerte par bâtiment par seconde ; fin aussi si le bâtiment
  disparaît, après 20 s, ou si l'unité s'est éloignée de plus de 30 cases
  du point (poursuite) ; le watchdog de navigation l'arrête sans message si
  elle n'avance plus. Le Héros participe s'il est libre. Aucune révélation
  du brouillard, aucun événement d'ordre ;
- **défaite** : Hôtel de ville détruit = défaite immédiate (Baliste détruite jusqu'au 2026-12-01 ; un
  camp sans Hôtel de ville garde cette règle).

## 6 septies. Niveau d'unité, cartes de survie, sol du village

Depuis le 2026-11-02 (valeurs PROVISOIRES, `DESIGN_DECISIONS.md` G18 à
G20) :

- **niveau d'unité** (`Entity.level`, `data/unitLevels.ts`) : toute
  entité a un niveau entier d'au moins 1 (1 par défaut ; une valeur
  absente, nulle, négative ou invalide retombe à 1). Donnée de
  **difficulté et de présentation** : aucune stat n'en dépend pour
  l'instant (aucun multiplicateur). Origine :
  - Héros : copie de sa progression (XP, niveaux 1 à 100), suit ses montées
    de niveau ;
  - unité du joueur : 1 (depuis le 2026-11-05, la progression de la run —
    technologies, niveaux de producteurs — est globale et rétroactive,
    aucune unité ne porte plus de niveau propre), ou le niveau explicite
    de la carte ;
  - ennemi de vague : niveau de renfort de vague + 1 (stats du renfort
    calculées comme avant) ;
  - garde de camp : son override (`MapCampDef.guardOverrides[i].level`,
    sans interface), sinon le **niveau du camp** (`MapCampDef.level`,
    modifiable dans l'éditeur depuis le 2026-11-04 ; la carte dessinée
    impose sa valeur), sinon 1 ; les deux camps générés sont au niveau 1
    (`generatedCampLevel`, jamais « distance = niveau ») ;
  - unité placée par une carte (`MapUnitPlacement.level`, « Tester le
    scénario ») : sa valeur, sinon 1 ; l'éditeur la conserve au chargement
    et à la sauvegarde, sans permettre de la modifier ;
  - bâtiments : 1, jamais affiché (leur niveau d'amélioration reste côté
    run).
  Fiche d'inspection : « Maraudeur — Niv. 1 », « Piquier — Niv. 1 », pour
  toute unité (avant : seulement les types améliorables) ; groupe d'un seul
  type et d'un seul niveau : niveau rappelé. Aucun label permanent au-dessus
  des unités ; le Héros garde son médaillon ;
- **cartes de survie dessinées ou générées** : les règles de la Survie Hero
  RTS (formation autour de la Baliste, vagues sur l'anneau qui marchent vers
  elle, brouillard de guerre, pas d'agrandissement E4, cadrage du camp) se
  lisent dans `MapDef.survivalRules: 'hero-rts'` (`usesHeroRtsRules`),
  plus dans l'origine de la carte : `MapDef.generator` ne sert plus qu'à
  la graine et à la nouvelle carte de chaque run. Le générateur écrit ce
  champ et le niveau de chaque camp dans le même format qu'une carte
  dessinée. Aujourd'hui : une seule carte générée (`?map=arena` et
  `?map=island` gardent les règles historiques), aucune sélection de
  carte ; l'éditeur pose, déplace et enregistre les camps et le Départ
  Survie (§16) mais ne modifie pas `survivalRules` (KI-52) ;
- **sol du village** (`render/settlementGround.ts`) : à la pose d'un
  bâtiment du joueur (chantier compris ; Baliste comprise, dès le
  lancement), le sol est repeint en **terre battue** sous son emprise et sur
  un anneau d'une case autour (coins arrondis) ; un **chemin** de terre
  battue d'une case de large (cases reliées par un côté) relie chaque
  nouveau bâtiment au plus proche des bâtiments déjà posés, s'il est à
  **20 cases** ou moins. Jamais sur l'eau ni hors de la carte (un chemin
  saute les cases d'eau) ; palissades et portes : ni terre battue ni chemin.
  Purement visuel (ni simulation, ni pathfinding, ni `MapDef`). Un bâtiment
  détruit garde sa terre battue jusqu'à la run suivante. Plateau de la
  Survie seulement (ni éditeur, ni « Tester le scénario »). Le sol du
  plateau est désormais découpé en morceaux de 16 × 16 cases
  (`Board.terrain`, comme dans l'éditeur) : une pose ne reconstruit que
  les morceaux touchés (25 à 47 ms mesurés, 2 à 4 morceaux ; KI-53).
  **Correctif de pose** (2026-11-29, patch d'Antoine) : le champ des chemins (`render/pathMask.ts`) reprend le
  fond du village et ne recalcule que les paquets que les nouvelles formes atteignent ; les longs chemins sont
  mesurés par groupes de tronçons élagués (`prepareShapeDistance`) ; la distance aux chemins de l'essai
  (`render/essaiSols.ts`, `chemins`) se calcule sur le seul rectangle de la terre, marge comprise. Dessin
  identique (vérifié hors navigateur, octet pour octet). Mesuré à la pose d'une Caserne puis d'un Camp
  d'archerie (graine 5, prairie, build livré, profil CPU) : repeinte du sol de 1 111 et 1 080 ms avant, 90 et
  94 ms après ; plus longue image dans la seconde qui suit le clic : 2 256 à 2 966 ms pour la Caserne (première pose de la partie : compilation du chantier puis repeinte) et 1 044 à 1 124 ms pour le Camp d'archerie avant, 104 à 129 ms et 108 à 195 ms après
  (avec le préchauffage du chantier : §6 bis, « écran de chargement »).

## 6 nonies. Or monnaie, gisements, Maison A/B, Sanctuaire, Écurie

Depuis le 2026-11-03 (valeurs PROVISOIRES) :

- **Or = monnaie** : `RunState.gold`, jamais un objet du sac (le sac ne
  contient que bois et pierre ; aucune case d'or). Affiché sous la grille de
  l'inventaire (« 🪙 N », même valeur que le HUD). Tas d'or au sol (ennemis,
  camps nettoyés, barils) : **retirés le 2026-11-23** (G69, G70) ; avant, depuis le 2026-11-05 (G42), ramassés
  automatiquement par le Héros au contact.
  Mine inchangée (versement toutes les
  60 s). Toutes les dépenses lisent le même or.
- **Gisement d'or** : gros rocher (« Rocher E ») veiné d'or, 2 × 2,
  **5 000 or** depuis le 2026-11-24 (G71, §6 unvicies ; petit gisement d'une case : 2 500 ; 250 du 2026-11-05 au
  2026-11-23 ; `HARVEST_NODE_KINDS.gold` ; 25 jusqu'au 2026-11-05, G43),
  extrait à la pioche, 1 or / 3 s (Villageois ; Héros 3,75 s ; G44)
  **crédité directement** (`World.goldMinedEvents`, `creditMinedGold`),
  jamais porté. Étiquette « Gisement d'or — N or ». Épuisé : gravats, cases
  libérées. Carte procédurale : 6 gisements d'or (anneau 26 à 44 cases du
  centre) et 26 de pierre, chacun avec un bloc 4 × 4 libre autour.
  Éditeur : « Gisement d'or (2×2) » (`ore: 'gold'` sur un `rock`).
- **Gisement de pierre** : nouveau visuel « Rocher E » KayKit (250 pierre
  depuis le 2026-11-05, G43). Les gros gisements **bloquent** déplacement et construction
  (cellules `terrainResource`, `config/resourceNodes.ts`), y compris dans
  l'éditeur.
- **Forge = technologies militaires** (2026-11-05, G41 ; G37 tranchée) :
  la Forge ne donne plus aucun outil — l'or des gisements s'extrait dès le
  départ avec la pioche ordinaire, comme le bois et la pierre (§6 bis). Sa
  fiche porte les recherches Armes forgées I et Armures forgées I (§14).
  La Pioche de prospecteur, son annonce et le message « il faut une Forge »
  n'existent plus.
- **Scierie et Camp de mineur** : **points de collecte** spécialisés depuis
  le 2026-11-03 (Scierie : bois ; Camp de mineur : pierre et or extrait ;
  §6 undecies). Coûts, emprises, modèles et PV inchangés.
- **Maison A / B** : même bâtiment de jeu, modèle alterné à la pose
  (1re A, 2e B, 3e A…) d'après le nombre de Maisons posées dans la run
  (`RunState.placedBuildingCounts`) ; la variante est stockée sur le
  bâtiment (`OwnedBuilding.modelVariant`) et conservée d'une vague à
  l'autre ; une destruction ne change aucune autre Maison.
- **Sanctuaire** (`blue_shrine`, 2 × 2 ; **École de magie** depuis le 2026-12-04, même identifiant `shrine`, même
  rôle et même amélioration, modèle validé `ecole-de-magie.json`, §16 quater) : producteur standard (chantier,
  file de 5, ralliement, amélioration Niv. 2 par la file, réparation, terre
  battue). Produit le **Mage** (retiré de l'Église). Le bouton
  « Parchemins du Sanctuaire » et ses améliorations de run (soin, Nova de
  glace, Ombre) ont été retirés le 2026-11-04 avec les parchemins (§9) ;
  son Niv. 2 améliore les **Mages** (+70 PV, +14 Boule de feu depuis G65 ; +3 et +2 au 2026-11-05,
  §14), plus les PV du bâtiment.
- **Église** : Oracle et Vengeur ; plus de soin de l'armée (2026-11-05, §6).
- **Écurie** (`blue_stables`, **4 × 4** depuis le 2026-11-21, G62 : modèle
  agrandi de 20 %, 2,62 × 3,0 → 3,14 × 3,6 cases ; il débordait de l'ancienne
  emprise 3 × 3, d'où 4 × 4 et `modelScale` 0,9 ; rayon 2,0) : producteur standard ; produit le
  **Cavalier léger** (unité `cavalier` existante, 15 or, 12 s) ;
  amélioration Niv. 2 par la file (Cavaliers +120 PV et +5 % de vitesse depuis G65 ; les « +5 PV du bâtiment » d'origine sont remplacés depuis le 2026-11-05, §14), qui s'intercale
  entre deux unités (unité → amélioration → unité vérifié). **Depuis le 2026-11-29** : modèle validé
  d'Antoine (`ecurie.json`, §16 quater), rang N1 → N10 du type, +5 % de vitesse de déplacement par rang pour
  **toutes** les unités du joueur (§14) ; le Niv. 2 propre aux Cavaliers (+120 PV, +5 %) est retiré.
- **Ralliement** : proposé à tout bâtiment qui produit des unités par sa
  file (Église et Sanctuaire compris), plus seulement aux producteurs
  legacy.
- **Auberge** (`blue_tavern`, 3 × 3 depuis le 2026-11-24 — modèle agrandi ×1,5, 2 × 2 avant —, rayon 1,5, 10 or +
  20 bois depuis G45, 480 PV, 8 s ; en survie normale, l'Auberge d'atelier validée remplace ce modèle depuis le
  2026-11-29, mêmes règles, §16 quater) :
  producteur standard du **Villageois** (5 or, 8 s) jusqu'au 2026-11-08 ;
  recrute le **Paladin** depuis le 2026-11-21 (§6 tredecies).
- **Villageois** (première unité économique) : humain fragile (60 PV),
  **aucune attaque** (dégâts 0, aucune acquisition de cible ; ciblable et
  tuable), vitesse 2,2, population 1 ; ni XP, ni mana, ni équipement.
  Modèle dédié `human_villager` (2026-11-03, Atelier d'Antoine : tête WK A,
  corps barbare D, bras et jambes WK A, ni épaulière ni arme, clips
  Spearman au repos et en marche) : **mains vides** au repos et en marche ;
  **hache** en main pendant la coupe, **pioche** pendant le minage (pierre,
  or), retirées dès la fin du travail. **Gestes de travail** (2026-11-05,
  G43) : plus d'estoc de lance ; les clips du dossier Worker du Héros sont
  prêtés au rig du Villageois (mêmes os) — `workingA`, coup vertical
  debout par-dessus la tête, pour la **hache** ; `workingB`, coup penché
  vers le sol, pour la **pioche** ; cadence réglée au lancement du geste
  depuis les données (`HARVEST_STROKES_PER_UNIT` = 2 coups par unité :
  1 s par coup pour un bois toutes les 2 s, 1,25 s pour une pierre toutes
  les 2,5 s, 1,5 s pour un or toutes les 3 s, selon la source de l'ordre ;
  ni rafale, ni outil figé).
  Pendant le geste, le Villageois **regarde sa source** (cap du rendu
  vers l'arbre ou le gisement, figé, sans oscillation ; la direction de
  marche ne reprend qu'au départ). Ramassage d'un tas et dépôt restent sur
  la pose de repos (KI-64). **Récolte au contact** (G43) : il rejoint un
  point d'approche au milieu d'une case libre contre un **côté** de la
  source (jamais un coin, jamais le centre bloqué) et travaille quand le
  bord de son corps est à moins de **0,3** case du bord géométrique de
  l'arbre (1 × 1) ou du gisement (2 × 2) (`WORKER_HARVEST_REACH` ; le
  Héros garde sa portée de 0,7). Se sélectionne et se commande comme une
  unité. **Clic droit**
  sur un arbre, un gisement de pierre ou d'or : récolte (bois, pierre et or
  dès le départ, comme le Héros) ; deux Villageois sont présents dès le
  départ (camp de départ, §6 duodecies) ; sur un point de
  collecte qui accepte ce qu'il porte : dépôt (plus de tas au sol à ramasser depuis le 2026-11-23, G70).
  **Autonomie** (2026-11-05, G42, `sim/systems/workers.ts`) : un Villageois
  réellement inactif — en Garde, sans ordre du joueur, sans boucle de cargo
  — pendant plus de **1 s** se choisit seul une source, **parmi les
  sources actuellement visibles** (2026-11-05, G43 : le brouillard de
  guerre du jeu, résolu par `main.ts` dans `World.visibility` avant chaque
  pas ; sans brouillard, tout est visible ; aucun radar économique, rien
  n'est révélé) : la ressource
  (bois, pierre, or) qui a au moins une source visible valide et est la
  **moins travaillée** par les autres Villageois
  (comptés en récolte, en dépôt ou en retour vers une source de cette
  ressource ; jamais le Héros ni un Villageois libre ; une ressource sans
  source visible ne participe pas) ; à égalité, la
  source visible valide la plus proche, puis l'identifiant le plus bas
  (aucun hasard). La visibilité ne compte qu'au choix : une source qui
  repasse dans le brouillard ne fait pas lâcher le travail en cours. Les
  ressources du camp de départ (bosquet, pierre, or) attirent les
  Villageois naturellement (visibles, proches, peu travaillées), sans
  priorité artificielle. Il garde ensuite son cycle sans rééquilibrage ; tout ordre du
  joueur reste prioritaire, et il redevient autonome 1 s après la fin d'un
  ordre manuel (un Stop compris). Sans source valide, ou si la source
  choisie n'a rien donné (injoignable) : il reste inactif et réessaie
  5 s plus tard, en évitant cette source. **Source enfermée** (aucun côté
  libre, donc aucun point de travail) : abandon immédiat dès le premier
  pas, retour en Garde, source évitée et autre source visible choisie
  aussitôt après 1 s ; sur un ordre manuel (Villageois ou Héros), l'ordre
  s'arrête proprement avec le message « Aucun accès à cette ressource »,
  sans tic de récolte ni tour de la source. Même contrat pour une source
  dont un côté est libre mais qu'aucun chemin n'atteint (région coupée) :
  le point de travail est choisi une fois par ordre parmi les côtés que la
  navigation atteint réellement ; un simple détour est suivi normalement.
  **Construction** (2026-11-05, G46) : un Villageois sélectionné ouvre le
  menu Construire, pose un chantier et le **construit** avec exactement les
  règles du Héros (coût, validation, chantier, durée, interruption,
  enchaînement du chantier proche, §6 bis : `constructSite`, `sim/systems/hero.ts`) ;
  plusieurs constructeurs sur un même chantier l'avancent chacun, sans
  bonus de vitesse (chacun ajoute durée⁻¹ par seconde : deux constructeurs,
  deux fois plus vite). **Reprise** (2026-11-21, G62) : un chantier ne
  retient pas son premier constructeur (seulement avancement et durée) ;
  clic droit d'un Villageois sélectionné sur un chantier allié → ordre de
  construction (avant : simple déplacement, ce cas manquait à l'ordre
  contextuel ; le Héros l'avait déjà) ; progression et coût déjà payé
  gardés. **Curseur** : petit marteau au survol d'un chantier allié que la
  sélection peut poursuivre (Héros hors Tourbillon, Villageois) ou d'un
  bâtiment allié endommagé qu'elle peut réparer ; mêmes cibles que le clic
  droit, sans recherche de chemin. L'ordre manuel est prioritaire : aucune autonomie
  pendant la marche ni la construction ; fini, annulé ou perdu → Garde,
  puis autonomie après 1 s. Geste : petits coups accroupis (`workingC` du
  Héros), hache en main (pas de marteau dans son GLB, KI-64).
  Cargo de **10** (§6 undecies ; 5 jusqu'au 2026-11-05, G44 : un
  Villageois reste 20 à 25 s à sa source avant de rentrer) : plein → dépôt
  automatique au point de
  collecte le plus proche (Scierie pour le bois, Camp de mineur pour la
  pierre et l'or, Baliste sinon) → retour à la source. Source
  épuisée : dépôt du cargo, puis la source voisine du même type à 6 cases,
  sinon Garde. Outil perdu : l'unité en cours est finie, dépôt, Garde.
  Fiche : « Transport : 3 / 10 — Pierre 3 ».

## 6 decies. Tourbillon du Paladin (prototype)

Depuis le 2026-11-03 (valeurs PROVISOIRES, `DESIGN_DECISIONS.md` G29) :

- **Case 2** de la barre des sorts (icône provisoire dessinée par code) ;
  un clic (ou la touche 2) le lance **sur le Héros**, sans ciblage.
- **15 mana**, retirés une fois au lancement, jamais rendus ; refus si le
  mana est insuffisant.
- **Recharge de 15 s** (demande d'Antoine) qui commence quand l'effet
  **s'arrête** (10e frappe ou mort du Héros), jamais au lancement ; elle
  court aussi pendant la résurrection. Case grisée avec les secondes
  restantes au centre, infobulle « Recharge : N s ».
- **5 s**, **10 frappes** toutes les **0,5 s** (0,5 ; 1 ; … ; 5 s après le
  lancement, pas fixe de la simulation, jamais à t = 0 ; 2026-11-05, G42 ;
  avant : 5 frappes à 1 s), puis fin. Chaque frappe touche **une fois**
  chaque hostile vivant dont le corps est à **2,25 cases** (ni le Héros,
  ni les alliés, ni les barils, ni un bâtiment non ciblable), pour **35 %
  des dégâts d'attaque finaux figés au lancement** (350 % sur la durée ;
  niveau et équipement ; un changement d'équipement pendant l'effet ne
  change rien), par `applyDamageToEntity` (morts et XP comme d'habitude) ;
  chaque cible touchée reçoit à chaque frappe le **même flash blanc** que
  pour tout coup (par cible, pipeline de dégâts normal).
- **Lancé sans interrompre le déplacement** (2026-11-05) : un Héros en
  marche garde son ordre et son chemin, continue vers sa destination et ne
  passe jamais en Garde ; le sort est demandé par la commande et démarré
  par la simulation au même pas, sans toucher à l'ordre. Pendant l'effet :
  déplacement libre (un clic droit ne coupe pas l'effet, qui suit le
  Héros) ; **pas** d'attaque de base, de Soin, d'autre sort, de récolte,
  de construction, de réparation, de ramassage (« Tourbillon en cours »).
  À la fin : contrôles normaux (l'attaque de base peut reprendre dès le
  pas de la dernière frappe).
- **Mort** du Héros : arrêt immédiat, aucune frappe ensuite, aucun effet
  visuel pendant la résurrection.
- Rendu : le modèle tourne sur lui-même à **5 tours/s** (2,5 avant ;
  rotation **visuelle** seulement : orientation logique, déplacement et
  emprises inchangés ; orientation normale dès la fin) ; **effet
  circulaire** : deux arcs de taille lumineux (lame et traînée) à hauteur
  d'arme qui tournent avec le modèle, cercle de la zone de frappe
  (2,25 cases) au sol qui palpite ; anneau de poussière, traits de vent,
  onde brève à chaque frappe, soit toutes les 0,5 s (`render/whirlwindVfx.ts`,
  provisoire, inchangé). Ligne « Tourbillon » sous la barre de mana et
  barre d'action globale (temps restant).

## 6 undecies. Cargo économique : inventaire RPG ≠ sac de ressources

Depuis le 2026-11-03 (demande d'Antoine, `DESIGN_DECISIONS.md` G32 ; remplace
le « stock direct » G30 du même jour) :

- **Deux sacs distincts.** L'**inventaire RPG** du Héros (20 cases) ne
  contient que des équipements et du butin : aucun bois, aucune pierre,
  aucun or n'y apparaît jamais. Le **sac de ressources** (cargo,
  `Entity.cargo` : `wood`, `stone`, `minedGold`, `capacity`) transporte les
  ressources économiques ; capacité **totale** PROVISOIRE : **Héros 10**,
  **Villageois 5** (6 bois + 3 pierre + 1 or = plein).
- **Or de gisement ≠ or de butin.** L'or **extrait d'un gisement** est une
  ressource transportée (`minedGold`) : il ne devient de la monnaie qu'au
  dépôt. L'or de **butin** au sol (monstres, camps, barils) n'existe plus depuis le 2026-11-23 (G69, G70 ;
  avant : monnaie créditée au contact du Héros, jamais dans le cargo).
- **Récolte** (arbre : hache ; gisement de pierre ou d'or : pioche, Forge
  terminée) : chaque unité (bois 2 s, pierre 2,5 s, or 3 s ; Héros ×1,25 ;
  G44) entre dans le cargo, le **stock et le
  HUD ne bougent pas**. Cargo plein → **dépôt automatique** au point de
  collecte allié le plus proche qui accepte la ressource la **plus portée**
  (à défaut la suivante) → retour à la source → reprise. Un ordre manuel
  pendant le trajet annule la boucle (le cargo est gardé).
- **Tas** de bois / pierre : **retirés le 2026-11-23** (G69 pour ceux de la carte, G70 pour le butin des barils) ;
  l'ordre de ramassage d'un tas n'existe plus (avant : clic droit, geste 0,6 s, reste au sol, retour au tas).
- **Bonus de dépôt** (depuis le 2026-11-29, décision d'Antoine ; `run/depositBonus.ts`) : le **rang** de la
  Scierie et celui du Camp de mineur, de N1 à N10, partagés par tous les exemplaires du type, ajoutent chacun
  **+20 % par rang après le N1** à la quantité **créditée au stock** quand un porteur (Villageois **ou** Héros)
  dépose. C'est la **ressource déposée** qui décide, quel que soit le point de collecte (Forum compris) : Scierie →
  **bois** ; Camp de mineur → **pierre** et **or extrait** ; les **baies** n'ont aucun bonus. Pour 10 unités
  rapportées : 10 au N1, 12 au N2, 14 au N3… 28 au N10. Appliqué une seule fois, au dépôt (la simulation ne connaît
  pas ce bonus : `main.ts` le calcule sur l'événement `cargoDeposit`) ; plusieurs exemplaires donnent le même
  bonus qu'un seul. Bois, pierre et nourriture sont des entiers : la part fractionnaire est gardée par ressource
  (`RunState.depositRemainders`, en centièmes) ; cinq dépôts de 1 au N2 rapportent 6. L'or garde ses dixièmes. Le
  rang reste acquis si tous les bâtiments du type sont détruits (comme les autres rangs de run).
- **Points de collecte** (`BuildingDef.dropOff`, liste des ressources
  acceptées par un bâtiment **terminé et allié** ; un chantier ne compte
  pas ; jamais le butin RPG), depuis le 2026-11-03 soir (G33) :
  - **Hôtel de ville** : bois, pierre, or extrait, et nourriture des buissons de baies (seul point qui
    l'accepte, 2026-11-22, G64) (point **universel de
    départ** depuis le 2026-11-08, G53 ; la Baliste l'était du 2026-11-03 au
    2026-11-08 et n'accepte plus rien : jamais choisie, même plus proche,
    jamais un repli) ;
  - **Scierie** : **bois** seulement ;
  - **Camp de mineur** : **pierre** et **or extrait** seulement ;
  - la **Forge** n'en est pas un (elle donne les outils).
  Aucune règle par bâtiment dans la simulation : seule la liste `dropOff`
  compte. Fiche du bâtiment : « Point de collecte : Bois » / « Pierre, Or »
  / « Toutes ressources ».
- **Dépôt** : automatique (sac plein, source épuisée, outil perdu) ou
  **manuel** (clic droit sur un point de collecte qui accepte au moins une
  ressource portée ; « Rien à déposer » à cargo vide ; « Aucune ressource
  acceptée — Scierie : bois » quand il n'accepte rien de ce qu'on porte :
  rien n'est jamais vidé en silence) ; **instantané** au premier pas au
  contact (2026-11-04 : plus de temporisation, aucune barre d'action ni
  geste de dépôt) ; le stock (HUD) monte d'un coup ; « Dépôt terminé —
  stock : … » ; retour à la tâche en cours s'il y en avait une, qui peut
  commencer aussitôt.
- **Cargo mixte** (ex. 4 bois, 3 pierre, 2 or) : un point ne prend que ce
  qu'il accepte, le reste demeure dans le cargo. Dépôt **manuel** : ce
  point seulement (Scierie → les 4 bois, puis Garde). Dépôt
  **automatique** : après un dépôt partiel, l'unité enchaîne sur le prochain
  point acceptant ce qui reste (Scierie → Camp de mineur), jusqu'à cargo
  vide ou aucune destination, puis retourne à sa source ; une ressource
  sans point reste dans le cargo sans bloquer la boucle (pas d'arrêt à
  9 / 10).
- **Aucun point valide** pour ce qu'elle porte : l'unité garde son cargo,
  s'arrête pleine, rien n'est perdu (« Aucun point de collecte pour
  déposer : 10 pierre ») ; un point détruit en chemin → le suivant pour
  ces ressources (Scierie détruite → Hôtel de ville), sinon Garde (sans
  Hôtel de ville, le porteur garde son cargo et s'arrête : jamais de dépôt
  « magique » ailleurs, la Baliste n'est pas un repli).
- **Mort** avec un cargo : ressources **perdues** (message), aucun sac au
  sol ; le Héros revient à cargo vide. PROVISOIRE.
- **Affichage** : sac 3D sur le dos dès qu'une ressource est transportée
  (Héros et Villageois) ; fenêtre du Héros : « Ressources transportées :
  7 / 10 — Bois 4 · Pierre 2 · Or 1 » sous la grille ; fiche du Villageois, ligne
  « Transport ».
- **Réparation de la Baliste** (correctif du 2026-11-03) : sa fiche propose
  « Réparer » quand elle est endommagée ; coût : 50 % de 30 or, 10 bois,
  10 pierre, au prorata des PV manquants.

## 6 octies. Palissade V2 (murs géométriques)

Depuis le 2026-11-02 (valeurs PROVISOIRES, `DESIGN_DECISIONS.md` G23). Le
Wall V1 (muraille et porte KayKit case par case, virages, diagonales, tracé
sur grille) est supprimé ; ses anciens murs ne sont jamais convertis.

- **Familles** (`data/walls.ts`, `WALL_TYPES`) : une seule aujourd'hui, la
  **Palissade** en bois. Pièces : `palisade` (segment) et `palisade_gate`
  (porte), bâtiments de `data/buildings.ts` (`BuildingDef.wallPiece`).
- **Pose en jeu** (menu **Construire**, Héros sélectionné) : « Palissade »,
  puis clic gauche au point **A** (aimanté à moins de 0,6 case d'une
  extrémité ou d'un flanc de palissade existante), aperçu de toute la ligne
  **A → curseur** (segments réels, vert ou rouge, indication « L cases — N
  bois », « jonction », raison d'un refus), second clic au point **B**. Tout
  angle, sans grille ni directions cardinales. Le mode reste actif pour une
  nouvelle ligne ; clic droit / Échap annulent le point A, puis quittent le
  mode.
- **Segmentation interne** (`core/wallLine.ts`, `segmentWallLine`) :
  n = max(1, ⌊L / 2⌋) segments égaux (2 à 4 cases ; une ligne de moins de
  2 cases = un segment). Chaque segment est une entité (PV, chantier,
  destruction, réparation) ; le joueur voit une ligne continue.
- **Coût** : 0,5 bois par case de longueur (longueur au dixième, arrondi
  au-dessus sur la ligne entière), prélevé sur le **stock déposé**
  uniquement (jamais le sac). Porte : 4 bois. Aucun or.
- **Chantiers** : chaque segment est un chantier (25 % des PV, 1,5 s par
  case) ; le Héros reçoit l'ordre de bâtir le segment de A, puis enchaîne
  sur le segment suivant de la même ligne (A → B), puis sur le chantier
  voisin. Un chantier bloque déjà le passage (sans fumée de dégâts).
- **PV** : 360 PV par case (segment nominal de 2 cases : 720 PV ; 15 et 30 avant G65) ; porte :
  480 PV par case. Ne compte pas pour la défaite.
- **Collision** (`ObstacleDef.line`, capsule de demi-épaisseur 0,15) :
  vrai obstacle terrestre pour tous (Héros, infanterie, Cavalier, ennemis,
  vagues), à tout angle ; deux segments voisins partagent leur extrémité,
  la barrière est continue aux jonctions et aux angles. Les **tirs
  passent** par-dessus (`blocksShots: false`). Grille A* : cases couvertes
  par la ligne et son épaisseur ; une unité collée au mur repart du bon
  côté ; un passage plus étroit que l'unité entre deux murs est contourné.
- **Portée** : une pièce de mur se frappe sur toute sa longueur (distance
  à sa ligne, `targetDistance`) ; on la poursuit vers le point du mur le
  plus proche, de son côté.
- **Brèche** : un segment détruit disparaît seul (effondrement, puis ses débris restent sur la ligne, 2026-12-05), son
  emprise est retirée, le passage et le pathfinding s'ouvrent aussitôt
  (une brèche de 2 cases laisse passer un Cavalier).
- **Vagues** : elles marchent sur le camp en ignorant les murs, butent sur
  la palissade ou une porte (même ouverte), les ciblent, ouvrent une brèche
  et entrent.
- **Porte** : « Porte de palissade » au menu (une palissade doit exister),
  puis clic sur un segment : il est remplacé par une porte de même
  géométrie, en chantier (qui bloque tout le monde). Pendant l'aperçu
  (2026-11-21, G62), le segment visé est **masqué à l'écran** pour montrer
  la future ouverture ; il réapparaît dès que l'aperçu vise un autre
  segment, plus aucun, ou que le mode est quitté (rendu seulement :
  simulation, collisions et passage inchangés). Porte bâtie, ouverte ou
  fermée : passage pour son **propriétaire et ses alliés** seulement ;
  elle reste un obstacle pour les **hostiles** (vagues comprises), qui la
  contournent si une route existe, sinon l'attaquent comme la palissade
  (`sim/relations.ts`, `canUnitPassGate`). **Automatique** (2026-11-06, G51,
  `sim/systems/doors.ts`, valeurs provisoires) : un allié qui se rapproche à moins de
  **2,5 cases** l'ouvre ; sinon, un hostile à moins de **5 cases** la ferme ; l'allié passe
  en premier ; sans personne, elle reste comme elle est. Toute porte est
  **posée fermée** (camp de départ compris, depuis le 2026-11-08 ; ouvertes
  de G48 à G52), en mode **automatique**. **Deux modes seulement**
  (2026-11-08, G53, `Entity.wall.door.locked`, `World.setDoorLocked`) :
  AUTO, ou **verrouillée fermée** par le bouton « Fermer et verrouiller » de
  la fiche de la porte (bouton « Mode automatique » pour revenir ; ligne
  « Porte : Automatique — ouverte / fermée » ou « Verrouillée fermée »).
  Verrouillée : plus aucune ouverture automatique, et elle **bloque aussi
  ses alliés** (trajets et collision la traitent comme fermée : un allié
  dans l'ouverture est repoussé comme par tout obstacle, puis elle se
  ferme) ; pas de mode « forcée ouverte ». Détruite : vraie brèche,
  tout le monde passe. Fermeture demandée avec un allié dans l'ouverture :
  elle **attend** et se fait au premier pas libre, sans jamais se fermer sur
  un corps ; un hostile plaqué contre la porte ne la retient pas. Battants
  animés (0,35 s).
- **Refus de pose** : moins d'une case ou plus de 30, hors carte, eau,
  falaise, arbre debout, gros gisement de pierre, structure bloquante, à
  moins de 0,15 case d'un bâtiment ou chantier (Baliste comprise), corps
  d'une unité sur le tracé, **croisement** franc d'une palissade,
  **chevauchement** (ligne trop proche d'une autre ailleurs qu'à une
  jonction). Jonctions acceptées : bout à bout, en T, prolongement (angle
  d'au moins ~18°). Les bâtiments ne se posent pas sur une palissade.
- **Réparation** : bouton « Réparer » générique (50 % du prix du segment ou
  de la porte pour 100 % des PV).
- **Rendu** (`render/palisade.ts`, procédural) : pieux taillés en pointe
  (hauteurs légèrement variées), deux traverses côté intérieur, poteau plus
  massif à chaque extrémité (partagé aux jonctions) ; **porte refaite le
  2026-11-05** (G42) : deux montants nettement plus hauts que le mur, **dessus ouvert**
  (plus de linteau ni d'arche ; rehaussée le 2026-11-06 pour se distinguer : montants 2,2,
  vantaux 1,6, mur 1,05), deux **vrais vantaux** gauche / droite de
  pieux pointus avec deux traverses et une écharpe côté
  intérieur, chacun construit dans son sens (aucune face miroir : volumes
  réels corrects de l'intérieur, de l'extérieur et de côté), même famille
  visuelle que les segments voisins ; pivot sur les gonds, animation
  d'ouverture conservée. Un mesh par segment (trois par porte).
- **Depuis le 2026-11-29** (G85, §16 quater) : en survie normale, segments et
  portes prennent les **modèles d'atelier validés par Antoine** (palissade et
  porte de palissade, dix niveaux visuels, `render/wallModels.ts`) au lieu de
  ce rendu procédural, qui reste le repli quand aucun modèle n'est chargé.
  Règles inchangées (collision, passage, portes automatiques, commande de
  porte, pieux défensifs). Raccord battant / poteau corrigé dans le modèle de
  la porte (montant d'appui, rive, gond ; même jour, §16 quater).
- **Carte** : `MapDef.walls` enregistre chaque ligne de façon géométrique
  (famille, A, B, camp, rangs des portes) ; la segmentation est
  reconstruite au chargement. Posées bâties (portes fermées) en Survie et
  dans « Tester le scénario ».
- **Anciennes cartes** : les pièces du Wall V1 (`wall`, `wall_gate`,
  `wall_half`, virages) sont retirées au chargement avec le journal
  « [map] anciens murs ignorés : système de muraille V1 supprimé » ; la
  carte se charge normalement.
- **Préparation (legacy)** : aucun mur.

## 6 duodecies. Camp de départ, vitesse ×1,4, bois et pierre libres

Depuis le 2026-11-04 (demande d'Antoine, `DESIGN_DECISIONS.md` G36 à G39 ;
valeurs **provisoires**) :

- **Vitesse ×1,4** : toutes les unités mobiles (Héros, Villageois, armée,
  Cavalier, neutres et gardes des camps, vagues) se déplacent 40 % plus
  vite, proportions conservées. Un multiplicateur unique
  (`UNIT_MOVE_SPEED_MULTIPLIER`, `data/units.ts`) s'applique à la vitesse
  **finale** (base, améliorations, niveau et équipement du Héros compris) ;
  les vitesses écrites ailleurs dans ce document sont les valeurs de base
  (Héros 4,16 → **5,82** en jeu, Homme d'armes et Villageois 2,2 → 3,08,
  Archer 2 → 2,8, Cavalier 3,6 → 5,04). Attaque, sorts, récolte,
  construction, projectiles, recharges et Charge du Cavalier inchangés ; pas
  de croissance de vitesse du Héros après le niveau 3. Les clips de marche
  et de course jouent 1,4 fois plus vite (pas de glissement des pieds).
  Arrivée, collisions et palissades : comportement identique à avant
  (vérifié : même distance d'arrêt, aucun dépassement).
- **Bois, pierre et or libres** : hache et pioche de mineur sont des outils
  de **départ** ; l'or des gisements l'est aussi depuis le 2026-11-05 (G37
  tranchée, §6 bis).
- **Camp de départ préconstruit** (preset `basic-camp`,
  `config/startingBase.ts`) autour du Départ Survie : **Hôtel de ville** au
  centre exact et **noyau compact** autour de lui (G50, voir ci-dessous), où
  apparaissent le **Héros** et **deux Villageois**, enceinte **arrondie** de **Palissade
  V2** : dodécagone de **rayon 15** (2026-11-05, G46 ; 10,5 avant :
  apothème 14,5, diamètre 30, 36 pièces, 585 cases à plus d'une case des
  murs dont **501 libres** depuis G50, 526 avant, contre 277 / 241 avant G46) avec **4 portes posées fermées, automatiques** (ouvertes de G48 à G52)
  de 2,4 cases (2026-11-06, G48 ; une seule avant), une au milieu des côtés nord,
  est, sud et ouest, à 90° l'une de l'autre, qui suivent la rotation du camp :
  même Porte de Palissade (PV, largeur, animation, collision, règles, réparation),
  automatiques depuis G51 ; toute la couronne autour du noyau reste libre pour les
  constructions suivantes. **Couloirs** : 5 cases de large sur 10 au-delà de
  l'enceinte sans arbre ni gisement (générateur), pour des sorties lisibles.
  **Noyau** (2026-11-06, G50, repère local, valeurs **provisoires**) : Hôtel de ville (0 ; 0),
  4 × 4 ; Baliste (−4 ; −5), Maison A (−5 ; 4), Maison B (5 ; −4), Auberge (6 ; 5) en 3 × 3 (G79 :
  (4 ; 5) en 2 × 2 avant), en tourniquet, à 7,8 cases du centre au plus, jamais collés (1,97 case au moins),
  décalages entiers (mêmes passages dans les 4 rotations). **Auberge agrandie et décalée** (2026-11-24, G79,
  demande d'Antoine) : vue de la caméra de départ, elle cachait déjà la base du feu de camp et environ la moitié de sa
  flamme ; agrandie ×1,5, elle l'aurait cachée entièrement. Décalée de 2 cases vers l'est : plus petit décalage vers la palissade qui
  dégage la flamme animée avec une marge visible (18 px en 1920 × 1080, mesurée sur 16 instants de l'animation) ;
  4,7 cases jusqu'à la palissade. Vérifié en jeu : un Paladin recruté sort devant l'Auberge et rejoint la place de
  l'Hôtel de ville ; une unité passe entre l'Auberge et la palissade. Feu, autres bâtiments et caméra inchangés. Limite
  (calcul non vérifié en jeu) : dans les autres rotations du camp (autres graines), rotation 2, la tour de la Baliste
  cache la flamme ; rotations 1 et 3, une Maison est devant le feu et la flamme ne se voit que de justesse (environ
  7 et 12 px). **Or proche garanti** (G46) : au moins un **second gisement
  d'or** hors de l'enceinte mais dans la vision initiale de l'Hôtel de ville
  (`preset.nearbyGold`, 18,5 cases du centre, jamais devant une porte : à plus
  de 25° des quatre axes, 4 × 4 cases libres et arbres retirés à deux cases, posé
  par le générateur ; l'éditeur avertit une carte
  dessinée qui n'en a pas). Vision de la Baliste **21** cases (18 avant), et de l'Hôtel de ville aussi, et
  disque exploré au départ 25 autour du centre (22 avant) ; anneau des vagues inchangé
  (22 : les vagues apparaissent à environ 7 cases des murs). **Gisements et bosquet
  garantis** (2026-11-05, G42 puis G43) : un **gisement de pierre**
  (est-nord-est, 9,5 ; −6,5), un **gisement d'or** (sud-ouest, 7,5 ; 8,5, dans la
  cour) et un **bosquet de 7 arbres** (nord-nord-est, à 2,5 cases de l'axe de la
  porte nord : deux rangs décalés, à 2 cases des
  bâtiments et gisements, sans case
  enclavée ni passage d'une case, 525 bois en tout) dans
  l'enceinte, vers la périphérie, hors bâtiments, Baliste, portes, places
  d'apparition et axes des portes, la cour restant libre pour construire ;
  sources
  ordinaires (quantités, cargo, épuisement, gravats et souches identiques à
  celles de la
  carte), dérivées du preset comme le reste et ajoutées à la carte à sa
  consommation (jamais écrites dans une `MapDef`) ; l'éditeur les affiche
  et les déplace avec le Départ ; vérifié sur 12 graines (chaque arbre et
  gisement atteint depuis la cour). Tout est terminé, à pleins PV et **gratuit** (stock
  de départ inchangé). Les bâtiments sont des bâtiments possédés ordinaires
  (fiche, amélioration, réparation, destruction) : l'Hôtel de ville produit des
  Villageois et reçoit tout le cargo (2026-11-08 ; l'Auberge produisait
  avant et n'a plus de rôle), les Maisons donnent leur population (Pop. 2 / 15) et la
  prochaine Maison construite est A ; les portes suivent les règles habituelles
  (alliés passent, ennemis non, automatiques depuis G51). Terre battue sous les
  bâtiments et quelques chemins courts. La caméra suit le Héros au
  lancement. La cour est tournée vers le côté le plus dégagé (rotation choisie
  par le générateur, ou par l'éditeur à la pose du Départ) ; les 4 portes restent
  sur les axes. La carte n'écrit
  que le preset et sa rotation (`MapDef.startingBase`) : le reste est
  dérivé, en run comme dans « Tester le scénario » et l'aperçu de
  l'éditeur.
- **Hôtel de ville** (`townhall`, 2026-11-06, G50, valeurs **provisoires**) : bâtiment
  préconstruit au centre du camp, 720 PV, emprise 4 × 4, modèle `blue_townhall`, vision 21 ;
  **façade de trois-quarts, 27° de biais par rapport à la caméra de la Survie : choix artistique
  d'Antoine, pas une approximation**, quelle que soit la rotation du camp
  (`startingBaseFaceCameraRotationY`). Rotation monde 45° : son emprise
  est un losange de 2,83 cases de pointe sur les axes, collision et navigation suivent, en run comme
  dans « Tester le scénario » ; l'aperçu de l'éditeur montre le même angle du bâtiment ;
  sélection, collision, navigation et réparation ordinaires (base 30 or, 20 bois, 20 pierre).
  Depuis le 2026-11-08 (G53) : **dépôt universel** (bois, pierre, or extrait) et
  **production du Villageois** (file standard, touche A, ralliement standard) ;
  toujours ni technologie, ni niveau, ni ressource passive ; jamais au menu
  Construire. Il peut être attaqué et détruit : ce n'est **pas** la défaite, qui reste
  la destruction de la **Baliste** (décision ouverte). Sans Hôtel de ville, plus aucun
  dépôt universel (les porteurs gardent leur cargo) et plus de Villageois produits.
- **Caméra de la Survie** (2026-11-06, décision d'Antoine) : pivot 18° (`CAMERA.survivalYawDeg`, 45° avant),
  inclinaison 28°, hauteur de vue 28 (`CAMERA.survivalViewHeight`, environ 18 avant), au lancement
  et à R (Espace ne touche plus au cadrage depuis le 2026-11-20 : il centre seulement sur l'Hôtel de ville). Le clic sur le portrait recentre sans changer le zoom. L'éditeur
  garde 45° et 20.
- **Écarts dus au déplacement de la Baliste** (mesurés, graine 12345, un Villageois, cycle
  complet avant → après) : bois 23,8 → 22,8 s, pierre 29,5 → 31,2 s, or 34,4 → 36,5 s.
- **Générateur** : l'emprise du camp de départ (disque : enceinte + 2
  cases, rayon 17, la même pour toute rotation) reste sans arbre,
  gisement, tas ni décor ; les gisements sont
  posés **avant** la mise en forme finale des forêts (KI-65 résolue :
  aucun passage d'une case contre un gisement, un flanc de rampe ou un baril
  de camp) ; même nombre de gisements (26 pierre, 6 or) et de camps, un
  tas de moins sur 12 graines, −3,9 % d'arbres (goulets élargis). Vérifié
  sur 12 graines : portes utilisables, Héros et Villageois sortent, petit et
  grand camps et chaque gisement atteints en vrai déplacement, ennemi
  bloqué par les portes. Sur 4 graines (`camp-portes.mts`) : sortie par chacune des
  4 portes, Héros, Villageois et Cavalier. Camps neutres hors des axes des portes.

## 6 tredecies. Départ sans Héros, Auberge, ville et plusieurs Héros (2026-11-21, G63)

Demandes d'Antoine. Valeurs **PROVISOIRES** ; l'économie n'est **pas équilibrée sur
une partie complète** (aucune mesure de partie entière). Nourriture et refonte
des PV, dégâts et coûts : passes séparées.

- **Départ** : « Mode survie » lance la partie directement (l'écran « Choisir
  votre Héros » et `ui/heroSelect.ts` sont retirés). **Aucun Héros** n'est créé :
  deux Villageois, la Baliste, le camp de départ ; le reste du départ (or 20,
  stock vide, unités, cadence des vagues, défaite à la Baliste détruite) est
  inchangé. Les Villageois récoltent seuls, ouvrent Construire (bouton, touche B)
  et construisent ; l'Auberge du camp est déjà bâtie (une autre se construit :
  10 or, 20 bois). Aucun ajustement de départ n'a été nécessaire : le premier
  Paladin (30 or) demande 10 or de plus que l'or de départ, soit environ un
  voyage d'un Villageois au gisement d'or proche.
- **Auberge** : recrute le **Paladin** (unité `hero`) par sa file de production
  ordinaire : **30 or, 20 s, 2 places de population** (PROVISOIRE ; avant : donné
  au départ, coût 0, hors population ; **prix porté à 150 nourriture et 50 or le
  2026-11-22**, §6 quattuordecies). « [A] Paladin — 30 or · 20 s » sur sa
  fiche, touche A ; paiement à la commande, refus sans débit (or insuffisant,
  file pleine de 5), annulation remboursée, attente de population, sortie devant
  l'Auberge, ralliement. Le Paladin recruté est un vrai Héros (sorts, mana,
  sac, cargo, récolte, construction), au niveau de la ville. **Un seul Héros**
  depuis le 2026-12-05 (décision d'Antoine ; plusieurs Paladins avant) : tant qu'un
  Héros est debout, à terre (il reviendra) ou en file d'une Auberge, quelle
  qu'elle soit, le bouton est grisé avec sa raison (« Un seul Héros : Paladin
  déjà recruté », « … à terre, il reviendra », « … déjà en file ») et la commande
  est refusée sans débit (`MAX_HEROES`, `run/productionOrders.ts`
  `heroLimitReason`). L'outil de test `arrowHeroes.create` et les Héros d'un
  scénario de l'éditeur n'y sont pas soumis : l'interface à plusieurs Héros
  ci-dessous reste en place pour eux. Un recrutement ne touche ni la sélection
  ni la caméra.
- **Ville** : barre « **Hôtel de ville · Niv. N** » (« Ville · Niv. N » jusqu'au 2026-12-04) (expérience « X / Y XP »),
  en haut à gauche depuis le HUD V1, dès le début de la partie, même sans Héros ; à chaque montée, elle brille,
  « HÔTEL DE VILLE NIVEAU N » apparaît sous elle (« VILLE NIVEAU N » avant le 2026-12-04), l'Hôtel de ville prend le
  rang N, les médaillons des Héros pulsent et chaque Héros debout a son effet 3D. Règles : XP de la ville (§6 bis),
  courbe des Héros (`HERO_LEVELS`). **Niveau 10 maximum** depuis le 2026-12-05 (décision d'Antoine : comme l'Hôtel de
  ville N10 ; avant, la ville montait jusqu'au niveau 100 et l'encart affichait « Niv. 11 », « Niv. 12 »…) : au-delà,
  l'XP continue de s'accumuler sans effet et l'encart affiche « N XP (niveau max) », barre pleine. Points de talent
  permanents : inchangés. **Montée bien visible** (2026-12-04,
  demande d'Antoine : « Il faut que le joueur le sache ») :
  - **bannière** au centre haut de l'écran (`ui/townLevelBanner.ts`), visible où que regarde la caméra, ~3,6 s, sans
    capter les clics : blason, « HÔTEL DE VILLE », « NIVEAU N » en grand (doré, éclat qui passe, halo), puis ce que le
    niveau apporte, lu dans les données (`run/townLevelNews.ts`) : rang de l'Hôtel de ville et ses effets
    (« Hôtel de ville N2 : PV +15 %, récolte +10 %, recrutement +10 % »), « Améliorations N2 disponibles pour tes
    bâtiments », Héros au niveau de la ville (plus aucune montée au-delà du N10 depuis le 2026-12-05). Elle remplace l'annonce du bandeau
    de vague (« L'Hôtel de ville passe au niveau N », « La ville passe au niveau N » avant le 2026-12-04) ;
  - **nova sur l'Hôtel de ville** (2026-12-05, demande d'Antoine : « il faut que la nova recouvre complètement le
    bâtiment et que les nouveaux effets visuels n'apparaissent que lorsque la nova s'estompe » ; `render/buildingNova.ts`) :
    une boule de lumière blanc chaud, **opaque**, avec un halo doré, grandit depuis le centre du bâtiment en 0,35 s
    jusqu'à l'envelopper entièrement (ellipsoïde ajusté à tous les sommets visibles du modèle, marge 0,25 case) ; le
    modèle garde son **ancien rang** jusque-là, prend le nouveau sous la nova à 0,42 s, puis la nova s'estompe en
    0,8 s en s'élargissant un peu (fin à 1,5 s) ; mesuré : 99,3 % des pixels du bâtiment couverts, le reste étant son
    liseré doré ;
  - **effet 3D sur l'Hôtel de ville** : celui des Héros (`render/levelUpVfx.ts`) trois fois plus grand et étiré à 2,4 s
    (éclair, double onde au sol de ~7 cases, colonne de lumière de ~10 de haut, particules), lancé **quand la nova
    commence à s'estomper** (au même instant que le changement de modèle jusqu'au 2026-12-05). Ses programmes de shader sont préparés au lancement et gardés
    (`LevelUpEffect.warmUp`) : aucune compilation au premier passage de niveau (deux avant, mesuré), Héros compris ;
    la nova utilise les mêmes (aucune compilation, mesuré).
- **Interface des Héros** : rien avant le premier recrutement (ni carte, ni
  barre de sorts, ni bouton Inventaire ; touches 1 à 6 et I sans effet). Ensuite,
  **une carte par Héros** en bas à gauche (portrait, nom — « Paladin », puis
  « Paladin 1 », « Paladin 2 »… dès qu'il y en a deux —, médaillon du niveau, PV,
  mana, sort en cours ; à terre : carte grisée, « à terre », compte à rebours),
  les suivantes **empilées au-dessus** de la première. **Une seule barre de
  sorts**, celle du **Héros actif** (« Sorts : Paladin 2 » au-dessus ; carte
  active bordée d'or) ; Soin et Tourbillon dès le niveau 1. Le Héros actif est un
  état de l'interface : premier Héros recruté ; clic sur un portrait (il devient
  actif, sélectionné, caméra qui le suit) ; sélection dans le monde d'un Héros
  (celui déjà actif s'il en fait partie). Un Héros actif à terre cède la barre
  au premier Héros debout. Les **ordres** (déplacement, construction, récolte…)
  suivent toujours la **sélection** ; les touches 1 à 6 n'agissent que sur le
  Héros actif, même avec plusieurs Héros sélectionnés ; I ouvre l'inventaire du
  Héros actif. Surbrillances du clavier, des incantations et des canalisations
  inchangées.
- **États propres** à chaque Héros : PV, mana, sorts, recharges, sac et
  équipement (objets ramassés par ce Héros, aucune copie), morts, délai et
  retour près de la Baliste (deux Héros revenant au même pas ne reviennent pas
  au même point). Or au sol et stock restent ceux de la ville.
- **Fiche « Réparer »** d'un bâtiment : le Héros actif s'il est debout, sinon le
  Villageois le plus proche (avant : le Héros seul).
- **Niveau de ville requis** (`BuildingDef.requiredTownLevel`) : **1 pour tous les
  bâtiments** dans cette version ; « **Débloqué au niveau : X** » dans le menu
  Construire (sous la description quand il y en a une) ; un bâtiment verrouillé
  est grisé, avec sa raison, et la simulation refuse son chantier
  (`World.canStartConstruction`, chantier, ligne de palissade, porte) ; une
  montée de niveau le débloque aussitôt (menu ouvert compris). Aucun palier d'âge.
- **« Tester le scénario »** : inchangé, garde son Héros d'essai (et les Héros
  placés dans la carte), au niveau de la ville du test (décision à prendre,
  `DESIGN_DECISIONS.md` G63).
- **Outils** (console, tests) : `arrowTown.state()`, `arrowTown.grantXp(n)` ;
  `arrowHeroes.list()`, `arrowHeroes.activeId()`, `arrowHeroes.create(x?, z?)`
  (Paladin créé sans Auberge ni paiement, pour les tests). `?items=demo` : les
  items de démonstration vont au premier Héros recruté.

## 6 quattuordecies. Nourriture, buissons de baies et coûts de recrutement (2026-11-22, G64)

Demandes d'Antoine. Toutes les valeurs économiques sont **PROVISOIRES** ; le démarrage a été vérifié,
l'économie d'une partie complète **n'est pas équilibrée** (aucune partie entière mesurée). Refonte des PV,
dégâts et soins : passe suivante.

- **Nourriture** : ressource commune de la ville (`RunState.resources.food`), comme le bois, la pierre et
  l'or. Stock de départ **200** (`STARTING_RESOURCES`, remis à neuf à chaque nouvelle partie) ; 2 Villageois
  et 20 or inchangés. Payée **à la commande** (recrutements, quelques améliorations) ; **aucune faim** ni
  consommation permanente. Ligne économique : « **Nourriture** » en premier, icône de baie rouge ; sous
  1200 px de large (HUD compact), les noms des ressources se masquent (icônes, valeurs et infobulles
  restent), sinon la ligne touchait l'indicateur de vague à 1024 px.
- **Buissons de baies** (source ordinaire, `HARVEST_NODE_KINDS.food`) : **100 nourriture** par buisson,
  **2 s** par unité (comme le bois), **sans outil**, cargo de 10 (inchangé) ; buisson 1 × 1 **bloquant**
  (comme un arbre), source finie, ni ferme ni repousse. Épuisé : il disparaît, sa case est libérée
  (déplacement, construction), un **buisson vide** (olive, plus petit, sans baies, non bloquant) reste à sa
  place. Décor de jeu : `ObstacleDef` `kind: 'prop'`, `propModel: 'berry_bush'` (vide : `berry_bush_empty`).
- **Où** : un **groupe garanti de 6 buissons dans l'enceinte** (preset du camp de départ, à l'ouest-nord-ouest
  derrière la Baliste ; dérivé à la consommation comme le bosquet et les gisements, jamais écrit dans la
  carte), plus des **groupes de 5 à 7 buissons** posés par le générateur : **3 « autour du camp »** (27 à 40
  cases du centre, juste au-delà de l'anneau des vagues ; hors de la vision de départ) et des groupes
  dispersés (même densité à toutes les tailles : 4 à 6 groupes à ×1, ~50 à 65 à ×20, mesurés). Posés **en
  dernier**, chacun sur sa suite aléatoire : relief, eau, forêts, gisements, tas, décors, camps et rotation
  du camp d'une graine sont **identiques** à avant (empreintes vérifiées, 6 graines ×1 et 2 graines ×20).
  Règles de place : cases reliées au camp, plates, hors couloirs, abords d'accès, sentiers des portes,
  camps neutres, anneau des vagues, zone du camp, tas et décors ; deux cases dégagées autour (ni arbre, ni
  gisement, ni eau, ni falaise) ; aucun buisson enfermé par les autres ; groupes à 12 cases au moins. Les
  trois curseurs de richesse n'ont pas d'effet sur les baies (aucun quatrième curseur).
- **Récolte** : Villageois et Héros, mêmes mécanismes que le bois (ordre de récolte, emplacement de travail
  réservé autour du buisson, cueillette au contact, cargo, dépôt automatique à l'**Hôtel de ville** — seul
  point de collecte de la nourriture —, retour, buisson voisin du même groupe quand le sien est fini,
  interruption par tout autre ordre). Le Héros cueille 1,25 fois plus lentement. Geste : **petits gestes
  accroupis sans outil** (`forage`, clip `workingC` du Héros prêté au Villageois). **Autonomie** : la
  nourriture s'ajoute à la règle des Villageois inactifs (ressource la moins travaillée, puis la plus
  proche, sources visibles seulement). Cargo de nourriture perdu à la mort, comme le reste. Sac porté :
  quelques baies rouges sur le sac.
- **Coûts de recrutement** (`UnitDef.recruitCost`, payés en **une** opération, `run/stockCost.ts`) :
  Villageois **40 nourriture** (50 avant le 2026-11-30) ; Homme d'armes **80 nourriture + 30 or** ; Piquier 50 + 20 bois (60 avant le
  2026-11-30) ; Archer
  60 + 40 bois ; Mage 100 + 60 or ; Oracle 80 + 60 or ; Vengeur 120 + 80 or ; Cavalier léger 120 + 60 or ;
  **Paladin 150 nourriture + 50 or** (30 or avant). Temps de recrutement, population et stats inchangés.
  `UnitDef.cost` (ancien prix en or) ne sert plus qu'à la **valeur** d'une unité (XP de la ville à la mort
  d'un ennemi) : l'XP des vagues est inchangée.
- **Améliorations à nourriture** (jusqu'au 2026-11-30 ; depuis, barème des rangs en bois et pierre, §14) : Caserne Niv. 2 (+60), Camp d'archerie Niv. 2 (+50),
  Sanctuaire Niv. 2 (+50), Écurie Niv. 2 (+60 ; depuis le 2026-11-29, rang r : 60 × (r − 1)) (`BuildingDef.upgradeFoodCostBase`) ; technologie
  « Entraînement des hommes d'armes » (+40). Forge, Mine, Tour, Baliste : sans nourriture.
- **Affichage des coûts** : un seul format partout (recrutements, améliorations, recherches, menu
  Construire), **nourriture, bois, pierre, or** : « [A] Villageois — 50 nourriture · 8 s », « Rechercher :
  Armes forgées I — 20 bois, 10 pierre, 20 or · 30 s ». Message de manque précis : « Nourriture insuffisante
  (manque 20 nourriture) », « Or insuffisant (manque 30 or) », « Nourriture et or insuffisants (…) » (bouton
  grisé ; touche de production : même message à l'écran, rien débité). Fiche d'une unité du joueur :
  « Coût » = prix de recrutement.
- **Brouillard** : un buisson d'une zone jamais explorée n'est pas dessiné (décor masqué), ni cliquable, ni
  choisi par l'autonomie ; minimap : points rouges sous le brouillard habituel.
- **Éditeur** : « Buisson de baies (nourriture) » dans « Arbres et rochers » (section « Baies ») ; compte
  « buissons de baies » dans les informations ; validation du camp de départ et des camps neutres. Les
  baies se sauvegardent comme tout décor. **Anciennes cartes** (sans baies) : chargées telles quelles, rien
  n'est ajouté à leur sauvegarde ; en jeu, elles reçoivent le groupe garanti de 6 buissons de leur camp de
  départ (Survie Hero RTS avec Départ) et les 200 nourriture de départ, et c'est tout : 600 + 200 nourriture
  pour toute la partie, soit ~16 Villageois. Une carte de Survie sans Départ n'a aucune nourriture hors des
  200 de départ.
- **Bancs de poissons** (2026-12-04, demande d'Antoine : « une nouvelle façon de farm de la nourriture ») : seconde
  source de nourriture du monde, sur l'eau. Valeurs **PROVISOIRES** (`data/resources.ts` `FISH_SCHOOL`) : **500
  nourriture** par banc, **2,5 s** par unité (un cargo de 10 en 25 s), sans outil, geste de cueillette (pas encore de
  geste de pêche), source finie sans réapparition.
  - **Décor de jeu** : `ObstacleDef` `kind: 'prop'`, `propModel: 'fish_school'`, au centre d'une case d'eau profonde ;
    sa case reste bloquée (c'est de l'eau). Fiche « Banc de poissons », « Reste N / 500 ».
  - **Où** (générateur, `config/maps/proceduralFish.ts`) : **rivières seulement** (ni lac, ni gué ni ses abords, 3
    cases), un banc tous les **14 cases** environ le long de chaque cours, **6 cases** au moins entre deux ; chacun
    tiré **« rive »** (60 %) ou **« centre »**. Rive : case d'eau qui touche une case de terre libre, praticable et reliée
    au camp ; centre : la case la plus loin des berges (au moins deux cases d'eau de chaque côté), absente là où la
    rivière est trop étroite. Tirés par hachage de la graine et ajoutés **en dernier** à la liste des obstacles : tout
    le reste de la carte d'une graine est **identique** (empreintes : graines 5, 12345, 42 au ×20 et 5 au ×1). Mesuré
    au monde standard : 23 bancs (16 de rive) pour la graine 5 en prairie, 92 pour 12345, 47 pour 42 en forêt ;
    aucun au ×1 (pas de rivière).
  - **Récolte** : un banc de **rive** se pêche depuis la case de terre voisine, mêmes mécanismes que les baies
    (ordre, emplacement réservé, cargo, dépôt à l'Hôtel de ville, autonomie des Villageois inactifs : constaté en
    partie) ; fiche « Depuis la rive : clic droit avec un Villageois ou un Héros ». Un banc du **centre** n'a aucun
    emplacement à pied : il reste plein, l'ordre ne tient pas (le Villageois reprend une autre source) ; fiche « Au
    large : hors de portée à pied (futurs navires) ». Épuisé, un banc disparaît sans rien laisser.
  - **Rendu** (`render/fishSchools.ts`) : six poissons sombres à fleur d'eau qui tournent lentement dans la case
    (chacun son rayon, sa vitesse, un à contre-sens, battement de queue) et deux rides claires qui s'élargissent ;
    animé à l'affichage seulement (rien hors de l'écran ni sous le brouillard), deux appels de dessin par banc à
    l'écran, deux matériaux partagés, préparés au lancement (`exposeFishSchoolForShaderWarmup` : aucun programme
    compilé à la première vue d'un banc, mesuré). Minimap : petit poisson bleu clair. Éditeur : « Banc de poissons
    (nourriture, sur l'eau) » à côté du buisson de baies.
- **Démarrage mesuré** (simulation, graine 12345 ×1, 2 Villageois aux baies du camp, un Villageois commandé
  dès que possible, sans vague) : 6 Villageois à 1 min (les 200 de départ), puis environ un de plus par
  minute grâce à la cueillette, 10 à 5 min ; stock jamais négatif (`tests/sim/demarrage-economie.mts`).

## 6 quindecies. Échelle des statistiques de combat (2026-11-22, G65)

Valeurs PROVISOIRES (`DESIGN_DECISIONS.md` G65, limites : `KNOWN_ISSUES.md` KI-93).

- **Référence** : l'Homme d'armes de niveau 1 a **120 PV et 8 dégâts** (5 et 1 avant). Les PV des unités, des
  bâtiments et des murs ont été multipliés par 24, les dégâts, soins et boucliers par 8, puis arrondis ; les
  cadences, portées, vitesses, durées, coûts en mana, temps de production, population, XP et prix n'ont pas
  changé. Les valeurs de chaque unité, du Paladin, des défenses et des bonus sont données aux sections
  concernées (§3, §5, §6, §6 bis, §6 ter, §6 sexies, §6 octies, §10, §14).
- **Stockage** : toujours ×10 en interne (`HP_PER_PIP`) : 1 200 PV internes pour 120 affichés. La fiche
  affiche les PV actuels au point supérieur (au dixième avant) ; les dégâts avec un bonus en pourcentage
  gardent leur dixième (Archer et Armes forgées : 9.9). Le texte de soin flottant est en points entiers.
- **Barres de PV** : un trait tous les 250 PV au-delà de 500 (Paladin niv. 1 : 2 traits ; Sentinelle : 4 ;
  Homme d'armes et Cavalier : aucun), comme avant.
- **Combats mesurés** (simulation, 40 graines, `tests/sim/echelle-combat.mts` et mesures de la passe) : un
  Homme d'armes tue un Maraudeur en 15 coups (environ 16 s ; 5 coups et 5 s avant) ; le Paladin niv. 1 en 6
  coups ; la Baliste en 5 carreaux, la Tour en 4 flèches ; un Homme d'armes perce un segment de palissade
  (720 PV) en environ 105 s ; le Soin rend 120 PV (17 % d'un Paladin niv. 1) ; le Tourbillon niv. 1 retire
  environ 64 % des PV d'un Maraudeur par lancement.
- **Inchangé par l'échelle** : durée de construction, réparation (10 s pour 100 %, coût selon la part
  manquante), régénération des gardes, Tourbillon (35 % de l'attaque), quantités de ressources (bois 75, pierre
  250, or 250, baies 100).
- **Premières vagues** (essai sans joueur) : Survie ×20 graine 12345, règles normales, aucune action du joueur : les trois
  premières vagues durent environ 1,7 à 1,9 fois plus longtemps qu'avant (vague 3 : 39,5 → 76,8 s) ; la Baliste
  automatique les abat seule (33 carreaux à la vague 3 contre 17) ; la palissade cède une pièce à la vague 3
  seulement (aux vagues 2 et 3 avant). Essai de la passe, pas un équilibrage.

## 6 sexdecies. Ralliement sur une ressource, anneaux au sol, visuels des ressources (2026-11-23, G66)

Décision : `DESIGN_DECISIONS.md` G66 ; limites : `KNOWN_ISSUES.md` KI-95.

- **Ralliement sur une ressource.** Le drapeau d'un bâtiment producteur se pose sur le terrain (comme avant)
  ou sur une **source explorée** : arbre, gisement de pierre, gisement d'or, buisson de baies (clic droit
  avec le producteur sélectionné, ou bouton Ralliement puis clic). Sur une source, l'annonce est
  « Ralliement sur une ressource : … » et le drapeau est planté au bord de la source, un contour fin autour
  d'elle. Un clic dans l'inexploré donne toujours un simple point : aucune ressource cachée n'est identifiée.
- **Sortie.** Règle de capacité : une unité **capable de récolter** (Villageois, Héros) qui sort d'un bâtiment
  dont le drapeau est sur une source reçoit aussitôt un ordre de **récolte** de cette source
  (`World.orderRallyHarvest`), sans commande du joueur (aucun retour visuel d'ordre). C'est le drapeau du
  moment de la sortie qui compte : le déplacer ensuite ne détourne pas les unités déjà sorties. Une unité
  incapable de récolter (soldat) marche vers le point, comme avant. Le Héros n'y gagne aucune autonomie :
  source épuisée, il dépose puis reste en Garde. Le bâtiment reste sélectionné après la pose du drapeau (clic
  droit ou bouton Ralliement) : une production peut être commandée aussitôt.
- **Source épuisée ou sans place.** Épuisée à la sortie : la source du même type la plus proche du drapeau
  (6 cases, visible, non saturée) ; aucune : l'unité marche vers le drapeau (un Villageois retrouve ensuite son
  autonomie).
  Sans emplacement de travail libre ou inaccessible : règles ordinaires d'un ordre de récolte (report vers
  une voisine du même type, sinon arrêt signalé une fois). Le drapeau posé sur une source déjà épuisée, ou
  dont la source s'épuise ensuite, s'affiche comme un simple point.
- **Orientation en attaque.** Une unité qui frappe un bâtiment ou une pièce de palissade lui fait face (point
  de l'emprise le plus proche). Avant, elle gardait son dernier cap de déplacement, souvent dos au mur.
- **Anneaux au sol** (`render/groundRing.ts`) : un seul style — contour fin, petit halo intérieur, quatre
  repères, épaisseur constante à l'écran quel que soit le zoom ; cercle pour une unité ou une ressource,
  rectangle arrondi orienté pour un bâtiment ou une pièce de palissade.
  - **Sélection** : anneau stable, bref gonflement à l'activation ; bleu cyan pour le joueur, orange rouge
    pour une unité adverse inspectée, ivoire pour une source ou un tas sélectionnés.
  - **Survol** : contour seul, plus fin et plus transparent, sous l'objet que le curseur désigne (mêmes règles
    de pointage que le clic gauche) ; jamais sur un objet déjà sélectionné, une unité cachée par le brouillard
    ou une ressource inexplorée.
  - **Cible d'un ordre** : jaune — réparation commandée (bref pulse), source visée par l'ordre de récolte des
    unités sélectionnées, tas visé, cible d'une attaque (clignotement) ou d'un sort (flash).
  - **Clic droit de récolte** : les unités restent la sélection principale ; la source visée n'est **pas**
    sélectionnée. Elle porte une indication de cible distincte — anneau jaune et étiquette de son contenu — tant
    qu'une unité sélectionnée y travaille ; elle disparaît quand la sélection change. Seul le clic gauche
    sélectionne une source (anneau ivoire).
  - Un **dépôt**, automatique ou commandé, n'allume aucun anneau autour de l'Hôtel de ville ; son anneau de
    sélection et son survol restent normaux. Une unité adverse inspectée qui repasse dans le brouillard quitte
    l'inspection, avec son anneau.
  - **Profondeur** (corrigé le 2026-11-23, KI-97) : en vue éloignée (hauteur de vue au-delà d'environ 28), le
    bord des anneaux disparaissait par endroits, même sur un sol plat. Le test de profondeur des repères tolère
    désormais un pixel de pente de profondeur : l'anneau reste continu sur le sol visible, à toutes les hauteurs
    de vue et inclinaisons essayées ; un bâtiment, un tronc ou une unité devant lui le masquent toujours.
- **Marqueur d'un ordre de déplacement** (harmonisé le 2026-11-23) : même dessin que les anneaux (contour fin,
  halo intérieur, quatre repères), au ton de la relation (bleu cyan pour le joueur). L'anneau du point visé
  **converge** (1,5 fois sa taille vers sa taille finale en environ 0,15 s), reste un instant puis s'estompe
  (environ 0,6 s en tout) : il confirme l'ordre et ne ressemble pas à une sélection, fixe et persistante. Pour un
  groupe, chaque destination reçoit une petite **pastille pleine** cernée d'un liseré du même ton. Ancrage au
  monde, comportement dans le brouillard et destinations inchangés.
- **Buissons de baies** : trois silhouettes, feuillage à facettes en dégradé, baies en grappes ; buisson
  épuisé : même silhouette amaigrie, feuillage olive, sans baies, brindilles nues. Quantités, positions,
  récolte et traversabilité inchangées.
- **Gisements d'or** : rocher habillé d'éclats de roche sombre ; l'or est réparti (2026-11-23, retour d'Antoine)
  en quelques petits amas irréguliers de pépites aplaties, de tailles variées — un petit amas décentré au sommet,
  deux sur d'autres faces supérieures, une grappe sur un flanc, de petits amas dans les interstices au pied des
  éclats —, un filon fin, et deux ou trois petits groupes au pied ; la roche reprend la silhouette (environ 32
  pépites au lieu de 45, plus petites et plus plates). Emprise, quantités, collisions et génération inchangées.
- **Icônes des ressources** : grappe de baies (nourriture), deux bûches (bois), bloc de roche (pierre), pièces
  d'or (or), buste (population). Mêmes images dans la ligne économique, les coûts des boutons de la fiche, la
  ligne « Coût » et le menu Construire ; le mot de la ressource reste dans le document (infobulles, lecteurs
  d'écran), masqué à l'écran dans les coûts.

## 6 septdecies. HUD V1 de la partie (2026-11-22, G67)

Décision : `DESIGN_DECISIONS.md` G67 ; limites : `KNOWN_ISSUES.md` KI-96. Cette section **remplace** les
descriptions de disposition du HUD des sections précédentes (§6 quinquies, §6 tredecies) ; les règles de
sélection, de sorts, d'inventaire, de coûts et de files n'ont pas changé. Finition du 2026-11-23 : bandeau de
vague sans pictogramme, minimap ronde avec zoom et alertes, quatre emplacements de sorts, médaillon corrigé.

- **Style** : panneaux bleu nuit, fin contour doré, angles arrondis, texte sans empattement. Survol, focus,
  touche tenue et sort en cours : même halo doré ; action indisponible : grisée, coût en rouge, raison écrite.
- **Bandeau supérieur.**
  - À gauche, la **ville** : « Hôtel de ville · Niv. N » (« Ville · Niv. N » jusqu'au 2026-12-04, renommé à la demande
    d'Antoine : le niveau de la ville est aussi le rang de l'Hôtel de ville), points d'expérience et barre ; 336 px
    de large (276 avant ; 232 en fenêtre étroite, 214 avant). Toujours visible, même sans Héros.
  - Au centre, la **vague** : numéro, puis état (« dans N s », renforts, attente), centrés, sans pictogramme
    (les épées croisées sont retirées le 2026-11-23). Les **annonces** s'affichent
    dans une pastille séparée, juste dessous : le compteur de vague reste lisible. Un long message passe à la
    ligne plutôt que de recouvrir la fiche.
  - À droite, l'**économie** : nourriture, bois, pierre, or, population (icônes G66).
  - Un **dépôt** ne s'annonce plus que s'il est commandé par le joueur. Les dépôts de la boucle de récolte
    (Villageois autonomes, retour d'une récolte même commandée) restent silencieux.
- **Bloc Héros**, en bas à gauche, masqué tant qu'aucun Héros n'est recruté :
  - carte du Héros **actif** : portrait, nom, niveau, PV, mana, sort en cours. Le portrait est un médaillon rond
    dont l'anneau doré est dessiné à l'intérieur du cercle (rien ne déborde, rien n'est rogné) ; il s'éclaire au
    survol, rougit quand le Héros est à terre ;
  - barre de l'action en cours, puis **quatre emplacements de sorts fixes**, toujours affichés (touches 1 à 4) :
    trois sorts classiques puis un sort **ultime** (direction retenue pour les futurs Héros, G67). Le Paladin a
    Soin en 1 et Tourbillon en 2 ; 3 et 4 sont vides et inactifs (pointillés, ni coût ni condition), le 4 est
    légèrement distingué (liseré violet, petit losange). Les touches 5 et 6 ne font plus rien ;
  - à droite des sorts, le bouton **Inventaire**, carré (sac et touche I, nom dans l'infobulle) ;
  - les **autres Héros** : petites cartes au-dessus (portrait, fines barres de PV et de mana), sur une rangée
    qui passe à la ligne puis défile (la carte du Héros actif reste toujours visible) ; un clic sur un portrait
    rend ce Héros actif et le sélectionne.
- **Fiche contextuelle**, à droite, pour l'objet réellement sélectionné : vignette du vrai modèle, nom, type
  (Unité, Groupe, Bâtiment, Défense, Héros, Ressource), camp, PV, lignes d'information, puis les actions
  existantes rangées en groupes : Recrutement (vignette de l'unité, touche, coût en icônes, durée), File de
  production (commande en cours avec sa barre, clic pour annuler), Commandes (ralliement, réparation, porte,
  mode de la Baliste), Améliorations (amélioration, recherches). La raison d'un blocage est écrite sous l'action,
  l'effet d'une recherche aussi ; l'effet du niveau suivant d'un bâtiment est une ligne de la fiche.
  - **Groupe** : une pastille par type d'unité (vignette et effectif), PV cumulés, blessées.
  - **Ressource** sélectionnée au clic gauche : vignette de la source, quantité restante sur la quantité
    initiale. La cible d'un ordre de récolte (clic droit) n'a pas de fiche : celle des unités reste affichée.
  - La fiche ne descend jamais sur la minimap : son corps défile.
- **Barre Construire**, en bas au centre, entre le bloc Héros et la fiche : le bouton « Construire » (touche B,
  actif avec un Villageois ou un Héros sélectionné) ouvre les cartes des bâtiments — vignette du bâtiment, nom (sur
  deux lignes au plus), coût en icônes au bas de la carte ; un cadenas marque un bâtiment verrouillé par le niveau
  de la ville. Depuis le 2026-12-04 (demande d'Antoine), les 14 cartes sont rangées en **trois groupes titrés**,
  côte à côte, tous visibles dès l'ouverture : « Village & économie » (2 colonnes : Maison, Forge / Scierie, Camp
  de mineur), « Armée » (3 colonnes : Caserne, Camp d'archerie, Écurie / Auberge, École de magie, Église),
  « Défense » (2 colonnes : Palissade, Porte de palissade / Tour, Baliste) ; deux rangées de sept cartes sur
  ordinateur, un groupe passe à la ligne avec son titre sur un écran étroit (`main.ts` `buildMenuGroups`,
  `ui/buildMenu.ts`). Chaque carte garde sa place, disponible ou non. Les cartes sont mises à jour **sur place**
  (coût, disponibilité, vignette) : avant, le panneau était reconstruit dès qu'un coût ou le stock changeait, et
  un clic tombé pendant une reconstruction était perdu (fréquent en pleine vague). Le survol ou le focus d'une
  tuile affiche sa carte : nom, coût, description, niveau de ville requis, raison du blocage. La carte reste
  dans la fenêtre.
- **Minimap**, en bas à droite, **ronde** depuis le 2026-11-23 : disque à contour doré (diamètre : au plus 26 %
  de la hauteur, 20 % de la largeur, 240 px), nord toujours en haut ; terrain, brouillard, repères, cadre de la
  caméra et alertes sont dessinés avec la même transformation et découpés dans le cercle.
  - **Zoom** propre à la minimap (la caméra ne bouge pas) : boutons « − » et « + » accolés dans une petite
    pastille au-dessus du disque (2026-11-23 ; place réservée dans le HUD, la fiche s'arrête au-dessus), molette au-dessus du disque (un palier par cran). Paliers **provisoires** : rayon de vue de 12 (depuis le
    2026-12-05), 24, 36, 48, 80 et 130 cases, puis le monde entier ; un palier proche de la taille du monde est
    omis. Départ : vue régionale de 36 cases depuis le 2026-11-24 (G71 ; 48 avant) ; sur la carte de référence des
    tests (rayon 47), le monde entier.
  - En vue rapprochée, le disque **suit le point visé par la caméra** (borné pour rester dans le monde) ; au
    palier du monde, il est fixe. Pendant un clic-glisser, la vue est **figée** : la carte ne bouge pas sous le
    pointeur. Clic et glisser : caméra au point, à chaque palier, y compris près du bord du monde.
  - Les coins de la boîte hors du disque ne sont pas à la minimap : un clic y atteint le terrain. Disque et
    boutons arrêtent tous leurs événements : ni ordre, ni sélection, ni zoom de la caméra. Clic droit : rien.
  - **Alertes** : quand une unité ou un bâtiment du joueur encaisse réellement des dégâts, deux anneaux orange
    pulsent environ 3 s à sa position. Les coups à moins de 10 cases d'une alerte de moins de 5 s sont
    regroupés avec elle ; une autre zone attaquée donne sa propre alerte. Hors du disque rapproché : flèche
    orange au bord, dans la direction du lieu. Un clic sur une alerte centre la caméra sur le lieu, sans toucher
    à la sélection. Seule la position de l'allié est signalée (jamais l'attaquant, un camp ou une apparition dans
    le brouillard). Alertes vidées en quittant la partie et à chaque nouvelle partie. Valeurs **provisoires**.
  - **Carte validée** (2026-12-05, minimap validée par Antoine, patch `02-minimap` adapté ; `ui/minimap.ts`) :
    palette plus douce (herbe, terre claire, eau bleu-vert, gués clairs) ; relief nuancé avec une ligne discrète à
    mi-hauteur des gradins ; cimes des arbres en facettes ; galets dans les gués ; trait de chute aux cascades ;
    chemins tirés du tracé du sol (`render/pathMask.ts`, `cartographicField`), donc de la même forme qu'en jeu ;
    palissade en trait de bois sur fond sombre, portes marquées par leurs deux montants (ouverte : la ligne
    s'interrompt) ; bâtiments alliés dans leur **emprise orientée** dès que le palier donne au moins 1,65 px d'écran
    par case (Hôtel de ville : les pièces de sa cour) ; Villageois en petits points pâles, autres unités alliées en
    losanges. **Symboles** aux deux paliers rapprochés (12 et 24 cases), dans l'emprise dès qu'ils y tiennent
    (7 px au moins) : **deux épées croisées** pour l'armée (Caserne, Camp d'archerie, Écurie, Auberge, École de
    magie, Église), un **bouclier** pour la défense (Tour, Baliste) ; **quatre ailes** réservées au Moulin, pas
    encore dans le jeu. Les autres bâtiments n'ont pas de symbole. Au palier de départ, carte sobre (emprises sans
    symbole). Pas de flèches de courant. Brouillard, alertes et clic inchangés (KI-177).
- **Vignettes** : images fixes des vrais modèles (bâtiments et leurs variantes, unités des deux camps, palissade,
  sources de la carte). Depuis le 2026-11-23, tout ce catalogue est préparé au lancement d'une partie, derrière
  l'écran de chargement (étape « Vignettes de l'interface », environ 2 s au premier lancement, rien ensuite : cache
  de la session), avec les portraits des Héros ; les fiches types y sont aussi affichées une fois. Une sélection ne
  produit plus aucune image : la fiche et sa vignette s'affichent tout de suite.
- **Fenêtre étroite** (moins de 1 200 px) : mêmes blocs ; les libellés de l'économie et le texte d'XP
  disparaissent, les tailles de texte ne changent pas. Vérifié à 1600 × 900 et 1024 × 640.
- **Disposition personnalisée** (Paramètres > HUD) : les blocs réglables sont Héros, Construire, Minimap,
  Économie, Vague et Ville. Les anciens réglages locaux des blocs refondus ne sont plus appliqués ; ceux de la
  minimap et de l'économie sont gardés.

## 6 octodecies. Chemins du village (2026-11-23, G68)

Source : `data/villagePaths.ts` (appelé par `run/survivalWorld.ts`, `survivalWorldMap`) ; formes communes :
`data/settlementShapes.ts`. **Reprise le 2026-11-23** (renflements et raccords irréguliers) : toute la terre du
village — abords des bâtiments, place, chemins, liaisons, terre des constructions du joueur — est décrite par des
formes continues réunies par une union lissée, puis tracée en cases :
- **abords** : rectangle arrondi qui suit l'emprise et l'orientation du bâtiment, environ une case autour ;
  **parvis** devant l'entrée (bâtiments à porte : ni Baliste, ni Tour, ni mur) ;
- **chemins** : demi-largeur 0,56 case qui varie lentement, sans bruit fin ; liaisons plus étroites (0,48) ;
- **jonctions** arrondies par l'union lissée ; les petits îlots d'herbe (quatre cases au plus) enfermés dans la terre
  sont comblés ;
- le routage évite de longer les abords d'un bâtiment (bande d'herbe gardée), et chaque autre bâtiment du camp est
  relié au réseau depuis son entrée ; le lissage est vérifié : aucun tracé ne traverse une emprise ;
- les bâtiments du camp de départ sont tracés dans la carte (donc aussi dans l'aperçu) ; une construction du joueur
  reçoit en jeu les mêmes abords et une liaison droite vers la terre la plus proche si elle n'y touche pas.

- Des **chemins de terre battue** relient une petite **place** autour de l'Hôtel de ville à chacune des quatre
  **portes** de l'enceinte initiale ; chaque chemin traverse l'ouverture et déborde d'environ deux cases dehors.
- Tracé à partir des positions réelles du camp : le plus court chemin sur la grille contourne les emprises des
  bâtiments et de la Baliste, les ressources de départ (gisements, bosquet, baies) et les murs, longe leurs
  abords sans les raser, et rejoint un chemin déjà tracé plutôt que de courir à côté : un seul réseau. Courbes
  lissées, largeur d'une à deux cases qui varie doucement ; le bord irrégulier habituel des surfaces s'y ajoute.
- **Habillage seulement** : ce sont des surfaces peintes de la carte (`terre-battue`). Aucune vitesse, aucune
  collision, aucune règle de navigation ni de construction ne change (la simulation ne lit des surfaces que
  l'eau). Une case déjà peinte n'est jamais repeinte.
- Déterministe, sans tirage : le reste du monde est généré avant, inchangé. L'aperçu de Survie et la partie
  passent par la même fonction : mêmes chemins à graine identique. Le tracé ne dépend que du camp, donc il est
  le même d'une graine à l'autre, à la rotation du camp près.
- La minimap montre cette terre en couleur de terre. Au cœur du camp, l'Hôtel de ville et une Maison sont à environ
  deux cases l'un de l'autre : leurs abords se rejoignent en une place commune (à juger). L'Auberge en était aussi à
  environ deux cases ; depuis G79 (agrandie et décalée vers la palissade), elle en est à environ trois cases (2,9 entre
  emprises, 2,2 avant) et reste reliée au réseau depuis son entrée.

## 6 novodecies. Or des ennemis et petits tas retirés (2026-11-23, G69)

Décision : `DESIGN_DECISIONS.md` G69 (Antoine : ces ramassages étaient peu agréables en pratique).

- **Ennemis abattus** : plus aucun or au sol (vagues, gardes des camps, toutes unités) et **aucun crédit
  automatique** à la place. Restent : l'**expérience de la ville**, le **butin d'équipement** (tables de butin,
  Maraudeur), les **coffres** et leur item. (L'or d'un camp nettoyé et le butin des barils, gardés par cette passe,
  sont retirés ensuite par G70, §6 vicies.)
- **Petits tas de bois et de pierre de la carte** (planches, cailloux) : plus générés ni posés. Le générateur calcule
  encore leurs cases, sans rien y poser, pour que tout le reste du monde (arbres, gisements, buissons de baies,
  relief, camps) reste identique à graine égale (vérifié octet pour octet sur quatre cartes, dont ×20).
- **Éditeur** : plus de « Tas de bois (5) » ni « Tas de pierre (5) » dans le catalogue, plus de tas à l'inspecteur,
  au panneau d'informations ni à l'aperçu. Une **ancienne carte** qui en contient se charge : ses tas sont ignorés
  (éditeur, aperçu, partie), le reste est intact, son fichier n'est pas réécrit ; un nouvel enregistrement ne les
  contient plus.
- **Talent « Butin de guerre »** : il ajoutait 1 or au tas d'un ennemi tué ; laissé sans effet par cette passe, puis
  **retiré et remboursé** par G70 (§6 vicies).
- **Conservés** : arbres, gisements de pierre et d'or, buissons de baies, récolte, transport, dépôt, décors (pierres
  et bois purement décoratifs). Équilibrage inchangé : aucune compensation (stocks de départ, rendements, coûts,
  coffres, G65, vagues, paliers de richesse).

## 6 vicies. Butin des barils, or des camps et « Butin de guerre » retirés (2026-11-23, G70)

Décision : `DESIGN_DECISIONS.md` G70 (Antoine : fin de la suppression des anciens ramassages ; remplace les exceptions
gardées par G69).

- **Gains économiques retirés** (sans rien à la place : aucun crédit, aucune compensation) :
  - **baril détruit** : plus de tas de bois, de pierre ou d'or (avant : une chance sur trois d'un tas de 1 ou 2) ; le
    baril reste un objet destructible (40 PV, ordre d'attaque, éclats), sans XP ni butin ;
  - **camp nettoyé** : plus les 8 or (petit camp) / 15 or (grand camp) posés près du feu ; l'annonce devient « Camp
    de pillards nettoyé ! Le coffre peut être ouvert » ;
  - **talent « Butin de guerre »** (1 point, Économie) : retiré de l'arbre.
- **Conservés** : coffres et leur item d'équipement, butin d'équipement des ennemis (Maraudeur), expérience de la
  ville, annonces de camp découvert / nettoyé, progression des vagues ; récolte classique, cargo des Villageois et du
  Héros, dépôts. Équilibrage : stocks de départ, rendements, coûts, coffres, vagues et G65 inchangés.
- **Sauvegarde** : « Butin de guerre » acheté → retiré et **remboursé (1 point) au chargement**, une seule fois
  (calcul refait à chaque chargement depuis les données brutes, le talent disparaît du fichier à la prochaine
  sauvegarde) ; les autres talents (Tir rapide, Mitraillette, Réflexes, achetés après lui ou non), les points
  disponibles et les records (meilleure vague, paliers, premier point) sont gardés ; aucune remise à zéro du profil.
  Aucun talent ne l'avait pour prérequis. L'arbre a désormais **deux** fondateurs (Tir rapide, Réflexes de vétéran)
  sous Or de départ ; la branche Économie reste déclarée mais n'a plus de talent (elle n'est pas affichée).
- **Nettoyage technique** (aucun effet de jeu de plus) : mécanisme des tas au sol supprimé — `World.resourcePiles`,
  `dropGold`, `dropResource`, ordre `pickup` (Héros, Villageois), événements `lootGold` / `pilePickup`,
  `DESTRUCTIBLE_LOOT`, `clearGold` des camps ; côté jeu, vues des tas (modèles, éclats, anneaux), sélection, survol,
  étiquette et clic droit sur un tas, empreinte de contact au sol, annonces « +N or » et « +N bois dans le sac ».
  Gardés : le sac porté par les unités (planches, cailloux, baies : `render/resourcePiles.ts`, nom historique),
  l'étiquette des sources, le butin d'équipement au sol et son ramassage.
- **Cartes** : inchangé depuis G69 (ancienne carte avec des tas : chargée, tas ignorés ; cases des anciens tas
  toujours réservées par le générateur, graines stables).

## 6 unvicies. Réserves des gisements, petits gisements, caméra lissée, minimap redessinée (2026-11-24, G71)

Décision : `DESIGN_DECISIONS.md` G71. Trois demandes d'Antoine ; valeurs de répartition, de lissage et de dessin
PROVISOIRES ; caméra et minimap **à juger en partie**.

**Gisements**

| Ressource | Gisement normal | Petit gisement |
|---|---:|---:|
| Pierre | 3 500 | 1 500 |
| Or | 5 000 | 2 500 |

- Réserves **finies** (décompte par unité extraite, épuisement à 0 : rocher retiré, gravats). Vitesses de récolte
  (pierre 2,5 s, or 3 s), cargo (10), coûts : **inchangés**. **Équilibrage** : les réserves sont multipliées par 14
  (pierre) et 20 (or) ; un gisement ne s'épuise plus en quelques minutes.
- **Petit gisement** (`deposit: 'small'` sur un rocher) : **une case** bloquée (quatre pour un normal), rocher de
  1,2 case de large (1,9 pour un normal), anneau de sélection, de survol et d'ordre à sa taille, emplacements de
  travail autour de sa case (quatre au lieu de huit) ; le Villageois mine au contact. Nom : « Petit gisement de
  pierre », « Petit gisement d'or » (étiquette, fiche « Reste N / 1 500 », ralliement). Vignette propre, préparée au
  chargement avec les autres (aucun rendu au premier clic).
- **Répartition** (générateur, PROVISOIRE) : les gisements garantis du camp de départ (pierre, or) et l'or proche
  restent **normaux** ; ailleurs, environ **un tiers** des emplacements deviennent de petits gisements (12345 ×20 :
  151 sur 464). Le nombre d'emplacements reste celui des curseurs de richesse. Le choix se fait en dernier, par un
  hachage de la position de l'emplacement, indépendant de tous les autres tirages : arbres, baies, relief, camps et
  emplacements sont identiques à avant, octet pour octet (vérifié sur quatre cartes). Le petit gisement occupe la
  première des quatre cases de son emplacement, les trois autres restent libres.
- **Éditeur** : « Petit gisement de pierre (1×1) » et « Petit gisement d'or (1×1) » au catalogue ; la fiche d'un
  gisement posé donne son nom exact et sa **réserve** ; le panneau d'informations compte les petits (« pierre 10
  (dont 1 petit) »). Une carte peut porter une **quantité personnalisée** par source (`resourceAmount`, entier
  positif) : elle est prioritaire sur la taille, lue par la simulation, affichée (« quantité de la carte ») et
  réécrite telle quelle à l'enregistrement. Aucune carte existante n'en porte : les cartes éditées prennent les
  nouvelles capacités de leur type. Pas de champ de saisie de cette quantité dans l'éditeur pour l'instant.
- **Aperçu de Survie** : même générateur, mêmes obstacles : l'aperçu montre les petits gisements de la partie.

**Caméra**

- **Diagnostic** : le défilement par les bords passait de 0 à 900 px/s en UNE image (et retour), à l'entrée, à la
  sortie du bord et au changement de direction : c'est la rugosité de la commande. Séparément, les images ne sont
  pas régulières sur la machine de référence (fenêtre d'essai, monde ×20 : médiane 13 ms, 95 % sous 21 ms, pires
  images à 38 ms pendant un défilement) : ce second point n'est **pas** traité ni masqué par cette passe.
- **Défilement par les bords** : la vitesse rejoint la vitesse visée par un filtre court (`render/cameraGlide.ts`),
  intégré exactement sur le temps réel de chaque image. Mise en mouvement et changement de direction : constante
  de 0,07 s (50 % de la vitesse à 0,05 s, 95 % à 0,2 s) ; arrêt : constante de 0,045 s (glisse d'environ 40 px
  d'écran à pleine vitesse, immobile en un quart de seconde). Vitesse de croisière inchangée (900 px/s × réglage des
  Paramètres). Même trajet à 30, 60, 144 ou 240 images par seconde. Aucun dépassement ni oscillation possibles.
- **Glisser** (clic gauche + droit) : inchangé, exact, sans élan. Zoom, pivot et inclinaison : inchangés.
- **Aucune destination mémorisée** (une vitesse seulement) : Espace, clic sur la minimap, suivi du Héros posent la
  caméra et annulent l'élan ; rien ne la ramène ailleurs. Pause, chargement, éditeur, fenêtre ouverte, perte du
  focus, onglet masqué : élan annulé aussitôt. Curseur sur le HUD : aucun défilement (freinage s'il y en avait un).

**Minimap** (`ui/minimap.ts`, contenu redessiné ; disque doré, boutons « − » « + », alertes, clic et glisser
conservés)

- **Fond cartographique en cache** : image de 3 à 8 pixels par case selon la taille du monde (8 sur la carte de
  référence, 4 en ×20), calculée une fois par carte (≈ 170 ms en ×20, pendant le chargement). Les limites entre
  herbe, terre battue, sable, roche et eau sont des courbes continues (plus de marches d'escalier) ; chemins
  continus à fin liseré ; eau à rive claire ; relief suggéré (clarté par niveau, ombrage des pentes, lumière du
  nord-ouest) ; forêts en masses (lisière sombre, intérieur nuancé), arbres isolés en petits points.
- **Brouillard** : inexploré noir, exploré hors vision assombri, visible clair, transitions adoucies. Le noir
  déborde d'une case sur le terrain connu : une case inexplorée reste entièrement noire, rien de l'inconnu ne
  transparaît (le fondu est dans le terrain connu).
- **Symboles** (sur une case explorée et montrée seulement) : gisement de pierre (roche grise), d'or (pépite
  dorée), plus petits pour les petits gisements, buisson de baies (baie rouge), camp neutre **découvert** (tente
  rouge, grise une fois nettoyé). Une source **épuisée** perd son symbole ; un **arbre abattu** quitte le fond par
  une mise à jour locale (plus de reconstruction).
- **Repères** : Hôtel de ville (blason bleu cerné de blanc), Héros (losange doré), bâtiments (carrés bleus), murs
  (trait bleu continu le long de l'enceinte), unités (cyan), ennemis (rouge orangé, seulement visibles). Unités et
  symboles proches à l'écran sont **regroupés** ; tout rétrécit en vue éloignée.
- **Cadre de la caméra** : même géométrie, trait fin et discret. **Repère du nord** (flèche dorée et « N ») en haut.
- **Vue de départ** : palier **36 cases** (48 avant ; le monde entier sur une petite carte) : le village et la zone
  explorée remplissent le disque. Le choix du joueur est gardé ensuite ; « − » va jusqu'au monde entier.
- Limites : le butin au sol n'a pas de symbole ; le fond est lissé au-delà de ses pixels en vue la plus proche sur
  un écran à forte densité ; le nord de la minimap est l'axe −Z du monde (la caméra de jeu est tournée de 45°).

## 6 duovicies. Réserves des arbres et des baies, gisements agrandis, Pieux défensifs, propositions d'ambiance (2026-11-24, G72)

Décision : `DESIGN_DECISIONS.md` G72. Coûts, délais, dégâts et tailles : PROVISOIRES.

**Réserves par source** (valeurs d'Antoine)

| Source | Réserve |
|---|---:|
| Arbre (toute apparence, bosquet compris) | 450 bois (250 avant le 2026-12-05, avec les grands chênes ; 75 avant G72) |
| Buisson de baies | 350 nourriture (100 avant) |
| Gisement de pierre | 3 500 (petit : 1 500) |
| Gisement d'or | 5 000 (petit : 2 500) |

**Chênes de lisière** (2026-12-05, validés par Antoine après l'essai jouable, `render/oaks.ts`) : tous les arbres du jeu
(arbres récoltables de la carte, du camp de départ, des cartes dessinées) sont rendus par ses cinq chênes
(`public/models/chenes/`) à la taille « Grands » (0,75 case par unité de modèle : chêne commun de 4 cases de haut et 5 de
large, ±10 % par arbre). Composition selon l'emplacement : chêne commun dominant, jeunes chênes groupés au bord des
trouées et dans le bois clairsemé, ~40 % de chênes penchés en lisière (grand bras vers l'espace libre ou le chemin),
vieux chêne creux (~1 sur 90) et chêne frappé par l'orage (~1 sur 350) en lisière ouverte vers la caméra. Chaque arbre
garde sa case, sa collision, son bois, son brouillard et son abattage (souche) ; les pins et les autres essences des
biomes sont aussi remplacés. `?arbres=anciens` rend les modèles Kenney d'avant. Coût d'affichage : 3 000 à 4 400
triangles par chêne (50 à 400 avant), ~4 fois plus de triangles par image en forêt (KI-170).

Vitesses de récolte, cargaisons, stocks de départ et nombre de sources inchangés. Génération, simulation, fiche,
étiquette, éditeur et aperçu lisent la même règle (`harvestNodeCapacity`). Une quantité personnalisée enregistrée
dans une carte (`resourceAmount`) reste prioritaire. **Équilibrage** : un arbre dure 3,3 fois plus longtemps, un
buisson 3,5 fois.

**Gisements agrandis de 30 %** (normal et petit, même écart entre eux)

- Rocher d'un gisement 2 × 2 : 2,47 cases de large (1,9 avant) ; petit gisement : 1,56 case (1,2 avant). Tout le
  rocher est mis à l'échelle : éclats, filon et pépites du gisement d'or gardent leur composition.
- Anneaux de sélection, de survol et d'ordre agrandis avec le rocher. Vignettes de la fiche refaites au chargement.
- **Encombrement du rocher** (2026-11-25, G73 ; `KNOWN_ISSUES.md` KI-99) : le rocher est posé **droit** (grand axe
  sur X ou Z, quart de tour fixé par sa position). Il dépasse de ses cases par ses deux bouts seulement : 0,23 case
  (0,28 pour un petit). Ces deux bouts ont une **collision** : aucune unité ne traverse le volume principal du
  rocher ; restent dehors des arêtes de moins de 0,07 case. Les tirs ne sont pas concernés.
- **Chemins** : une case qui borde un bout est fermée quand le passage restant est trop étroit pour un corps ;
  sinon son point de passage est décalé dans sa partie libre.
- **Points de récolte** : reculés de la profondeur du bout devant les deux bouts, inchangés sur les flancs ; le
  travailleur se tient à 0,15 case du rocher, jamais dedans. Même nombre d'emplacements (8 pour un normal, 4 pour
  un petit).
- Emprises inchangées (2 × 2 et 1 × 1), aucun gisement déplacé. Monde standard, graines 12345 et 99999 : aucune
  case de passage fermée ; accès aux gisements et passages du village conservés.
- **À juger en partie** : aspect des rochers posés droit et ressenti des passages autour des gisements et des
  portes (mesures en simulation seulement).

**Pieux défensifs** (`data/walls.ts` `WALL_SPIKES`, toutes valeurs PROVISOIRES)

- Amélioration **globale**, une fois par partie, lancée depuis la fiche d'une **palissade ou d'une porte
  terminée** : **300 bois, 200 pierre, 150 or**, **60 s** de simulation, payés au lancement.
- **Recherche de la ville** (2026-11-25, G73) : sa progression appartient à la partie, pas à la pièce de mur
  cliquée ni à aucun bâtiment.
  - Elle n'entre dans **aucune file** : elle avance seule, et le recrutement des Villageois à l'Hôtel de ville
    continue pendant ce temps (sa file garde ses 5 places).
  - **Pièce de lancement détruite** : la recherche continue, rien n'est perdu ni rendu.
  - **Même état partout** : toute palissade, toute porte et l'**Hôtel de ville** affichent « Pieux défensifs — En
    recherche (ville) » avec la progression et le bouton d'annulation. L'Hôtel de ville ne propose pas le
    lancement.
  - **Annulation volontaire** : rend les 300 bois, 200 pierre et 150 or, une seule fois, depuis n'importe laquelle
    de ces fiches.
  - **Une seule recherche** : des clics répétés ou des achats depuis plusieurs fiches n'en lancent et n'en paient
    qu'une. Terminée, elle est appliquée une fois ; ensuite ni achat ni annulation.
  - Elle continue même si l'Hôtel de ville est détruit, tant que la partie continue (la défaite reste décidée
    par la Baliste). Ce point et le partage lancement (murs) / consultation et annulation (murs et Hôtel de ville)
    sont **validés par Antoine** (2026-11-25, `DESIGN_DECISIONS.md` G73).
  - Plusieurs recherches de la ville en même temps : **non défini** (une seule existe) ; à décider lors de l'ajout
    d'une deuxième recherche globale.
- Terminée, elle équipe **toutes** les pièces de mur bâties, présentes et futures (une pièce en chantier reçoit ses
  pieux à la fin de sa construction). Remise à zéro à chaque nouvelle partie.
- **Pieux visibles** sur la face **extérieure** : deux rangs de pieux inclinés. L'extérieur est le côté opposé au
  centre initial du camp, calculé sur la géométrie de chaque pièce : stable, identique pour une ligne tracée dans
  un sens ou dans l'autre. Porte : pieux fixés aux vantaux, ils pivotent avec eux.
- **Dégâts** : **4 dégâts affichés par seconde et par ennemi au contact** (un impact de 2 toutes les 0,5 s),
  dégâts physiques par la voie commune. Zone : de l'axe du mur à 0,78 case côté extérieur, la place des pieux
  dessinés. Un ennemi à la jonction de deux pièces n'est blessé qu'une fois par intervalle ; sortir et rentrer ne
  raccourcit pas l'intervalle ; les alliés ne sont jamais blessés ; un ennemi collé au mur côté intérieur non plus.
- **Porte ouverte** : aucune zone dangereuse. **Chantier** ou **pièce détruite** : aucun dégât. Les pieux ne
  changent ni les PV, ni l'emprise, ni la réparation, ni le passage des alliés.
- Mort par les pieux : expérience de la ville une fois, butin d'équipement, aucun or au sol (règles communes).
- Pieux préparés au chargement (géométrie et matériau du bois des palissades) : pas de gel à la première
  amélioration.
- Limites : les ennemis ne contournent pas les pieux et ne les ciblent pas (ils attaquent le mur comme avant, en
  prenant les dégâts) ; les unités à distance ne sont pas touchées ; aucun son ni effet d'impact propre.

**Propositions d'ambiance sombre** (à l'essai ; `render/ambiance.ts`). Depuis le 2026-11-27 (G75), **Sous-bois
crépusculaire retenu comme base de travail** par Antoine ; son rendu final n'est pas validé.

- Réglage d'essai par l'adresse : `?ambiance=sousbois` (Sous-bois crépusculaire : herbe olive et mousse
  désaturées, terre brun grisé plus claire que l'herbe, roche gris-bleu froide, lumière et brume refroidies) ou
  `?ambiance=cendres` (Terres cendrées : sol gris-kaki sec, terre gris-brun cendré, plus de plaques de terre nue,
  roche neutre plus contrastée). Sans paramètre : rendu actuel, réglages identiques à avant.
- **Abouties le 2026-11-26 (G74)**, toujours à l'essai, aucune retenue. Un **système commun** : une seule
  structure de palette (`AmbianceSettings`), les mêmes points d'accroche, deux jeux de valeurs.
- **Sol** : grandes nuances de l'herbe (champ lisse d'environ 26 à 30 cases, entre deux teintes) ; **couvert
  forestier** : à moins de 2 cases d'un arbre, herbe assombrie (mousse froide dans le sous-bois, cendre grise dans
  les terres cendrées) et taches de litière (aiguilles, feuilles, brindilles ; un tiers de case, sans scintillement
  au déplacement) ; **chemins du village** (terre battue de la carte et des bâtiments) plus clairs et plus lisses que
  la **terre sauvage**, elle plus irrégulière ; raccords aux bâtiments et entre chemins inchangés (mêmes formes).
- **Végétation** : feuillus, conifères, troncs et petites plantes recolorés pour chaque palette (une teinte par
  modèle de feuillu, variation mesurée entre silhouettes) ; feuillage des buissons de baies accordé, **baies d'un
  rouge plus franc** pour rester visibles à l'ombre. Pierre et or inchangés.
- **Lumière** : foyers chauds du village (feu de camp, portes) plus intenses et un peu plus étendus (×1,35 et ×1,2
  dans le sous-bois ; ×1,2 et ×1,1 dans les terres cendrées) ; extérieur froid (lumières de G72).
- **Minimap** : fond (herbe, terre, sable, minéral, forêt) accordé à chaque palette ; eau, symboles, alliés,
  ennemis, Héros et alertes inchangés.
- **Vignettes** : celles du HUD clonent les matériaux du jeu et suivent donc la palette ; préparation au
  chargement et cache inchangés.
- Inchangés : tailles, collisions, points de récolte, navigation, tracés, relief, surfaces constructibles,
  brouillard de guerre (règles et teinte), eau, ennemis, interface, couleurs d'équipe. Aucune flaque.
- Coût mesuré (monde ×20, navigateur de test) : appels de dessin et temps d'image identiques au rendu actuel ;
  chargement identique (environ 18,4 s) ; relevé du couvert forestier 18 à 29 ms, une fois, derrière l'écran de
  chargement.
- Limites : dans l'éditeur, le couvert forestier est celui du dernier plateau construit (pas mis à jour en
  peignant des arbres) ; calibré pour le rendu officiel seulement ; la litière se lit comme des taches, pas comme des
  aiguilles distinctes. Vignette de l'arbre trop sombre : **corrigée le 2026-11-27** (feuillages éclaircis dans les
  vignettes seulement, `thumbnailLift` ; préparation et cache inchangés).
- **Sous-bois de nuit** (`?ambiance=sousbois-nuit`, 2026-11-27, G75 ; variante d'essai, **nuit fixe**) : même
  palette que le Sous-bois, sous la lune. **Éclairage de nuit validé par Antoine le 2026-11-28** (G76) ; fenêtres
  allumées à juger ; matière des sols G76 refusée et retirée (G77) ; chemins corrigés et essai de matières (G77) ;
  essai de la terre des chemins et fenêtres de la tour de la Baliste (G78).
  - Lumière principale froide bleu-gris désaturée (ombres et volumes conservés), lumière diffuse et remplissage
    réduits ; sols et chemins nettement plus sombres, terres brun froid grisé, chemins toujours distincts de
    l'herbe ; feuillages un peu plus clairs que le jour, pour garder leur volume.
  - Brume de distance, fond et nappes bleu nuit (plus de halo pâle autour du village) ; opacités, transitions et
    règles du brouillard de guerre inchangées.
  - Foyers du village (feu de camp, torches des portes) : mêmes lumières, intensité ×2,3 et portée ×1,6 ; aucune
    lumière ni ombre calculée de plus. Les foyers n'éclairent que le rendu : aucune vision, aucune révélation.
  - **Fenêtres allumées** (2026-11-28, G76) : émission ambrée discrète des vitres des bâtiments du joueur, sans
    lumière dynamique, en mode nuit seulement. La plupart des vitres des bâtiments du joueur utilisent une même
    case de l'atlas de nuanciers, que rien d'autre n'utilise dans ces bâtiments. **Vitre entière depuis le
    2026-11-24 (G79)** : la bande étroite de G76 n'allumait qu'un anneau (51 à 57 % de chaque vitre, point sombre au
    centre, bas éteint) ; le masque couvre maintenant toute la case et l'émission est constante : lueur ambrée
    uniforme sur toute la vitre, même éclat moyen qu'avant, encadrements toujours sombres et lisibles. Les vitres
    paraissent plus présentes (surface allumée ×1,75 à ×2).
    Bâtiment en chantier : éteint ; terminé : allumé ; détruit : éteint. Aucun fichier de modèle modifié
    (`docs/ASSETS.md`). Enceinte, camps ennemis et vignettes : pas de fenêtres allumées.
  - **Tour de la Baliste** (2026-11-23, G78, demande d'Antoine) : ses 10 ouvertures en arc s'allument aussi, avec le
    même éclat que les maisons. **Écart corrigé** : G76 les comptait parmi les meurtrières ; ce sont les mêmes
    fenêtres que celles des maisons, sur une autre case de l'atlas (mesure des modèles). Elles se rallument quand la
    Baliste est remise à zéro entre deux batailles. Les mêmes ouvertures existent sur la Tour, la Caserne et une partie
    du Camp d'archerie : elles restent éteintes (extension non décidée).
  - **Matière des sols G76 : refusée** par Antoine (grandes facettes artificielles) et **retirée le 2026-11-29**
    (G77) : le sol de G75 est retrouvé (prairie, couvert forestier, terre). Éclairage de nuit et fenêtres conservés.
  - **Chemins du village corrigés** (2026-11-29, G77). Cause (mesurée, graine 12345 ×20) :
    - forme : chaque chemin était un chapelet de petites capsules réunies deux à deux par l'union lissée des
      carrefours ; chaque union retire jusqu'à 0,175 case et ces retraits s'additionnaient là où les capsules se
      superposent (courbes) : 0,92 à 3,44 cases de large au lieu de 1,12 ;
    - grille : une case est peinte si son centre est dans la forme, puis les petits trous sont comblés : largeur
      peinte de 0,96 à 8 cases (écart-type 1,32) ;
    - abords : marge d'une case, coins et parvis : 3,9 fois l'emprise des bâtiments, d'où les « plaques ».
  - Correction de la forme (toutes ambiances, données de la carte) : une forme par chemin, d'épaisseur exacte ; tracé
    en cases simplifié (marches retirées), lissé, légèrement ondulé (0,22 case, nul aux extrémités) ; aucun tracé ne
    traverse une emprise. Largeur mesurée : médiane 1,16 case, 80 % des mesures entre 1,04 et 1,24 ; plus large aux
    carrefours seulement. Le rendu officiel et les autres ambiances, qui dessinent encore les cases, ont des chemins
    plus étroits et réguliers ; abords inchangés pour eux. Grille de construction et de navigation inchangée.
  - **Habillage continu** (Sous-bois de nuit) : les cases de chemin sont dessinées en herbe et le shader de l'herbe y
    peint la terre d'après la distance aux formes (texture de 4 points par case) : bord régulier, légèrement
    irrégulier, indépendant de la taille des cases ; abords compacts (0,45 case autour de l'emprise, petit parvis) ;
    les constructions du joueur reçoivent les mêmes abords et une liaison continue. Minimap et éditeur gardent les
    cases. Masque calculé en 38 ms derrière l'écran de chargement, puis à chaque construction.
  - **Essai de matières** (à juger, limité à un secteur) : `?ambiance=sousbois-nuit&matieres=demo`. Dans un disque
    autour d'un bâtiment du camp et de la lisière la plus proche, trois textures stylisées remplacent le sol : herbe
    clairsemée avec mousse, litière forestière sous couvert (transition irrégulière), terre tassée sur les chemins.
    **F7** bascule entre ces matières et le sol actuel (même scène, même caméra). Textures générées par le projet
    (`tools/ground-textures/generate-matieres.mjs`, `docs/ASSETS.md` §9 ter). Deux lectures à échelles et
    rotations différentes, choisies par un bruit lent : pas de répétition visible ; textures fixées au sol.
  - **Essai de la terre des chemins et des parvis** (2026-11-23, G78, à juger) : `?ambiance=sousbois-nuit&matieres=terre`.
    Avis d'Antoine sur G77 : herbe d'essai appréciée et tracé des chemins meilleur, gardés comme référence ; terre
    d'essai refusée (« couche de crasse »).
    - Cause des taches (mesurée) : elles sont dans la texture `terre-tassee.png` elle-même, ni dans le shader ni dans
      la lumière. Son mélange sombre / clair à plateaux (plaques d'un tiers de case) porte 99 % de sa variance à
      grande échelle et toutes ses plaques sombres ; sa dérive vers un gris froid ajoute des taches grises de couleur.
      En jeu, lumière retirée, environ 20 % de la terre est en plaques sombres ; sous la lune, elles sortent plus
      sombres que l'herbe voisine.
    - Nouvelle terre `terre-mate.png` (générée par le projet) : brun-gris légèrement chaud, mate, grain fin et
      discret, environ deux petits cailloux par case, aucune plaque (0 % en jeu, contre environ 20 % pour la terre G77).
      Teinte de nuit calibrée sur les captures (même image figée, feux et torches figés) : brun-gris légèrement chaud
      sous la lune, brun orangé un peu plus saturé que le sol actuel sous les torches et au feu de camp. Douceur du
      passage à l'herbe (à juger) : chemin 1,24 fois plus clair que l'herbe voisine, contre 1,23 pour le sol de nuit
      actuel (sous l'éclairage validé) et 1,17 pour la terre G77 ; même ordre que le sol actuel sous la lune, aux
      torches des portes et au feu (écarts de −7 % à +2 %).
    - Le secteur couvre tout le village, enceinte comprise ; **F7** compare la terre mate (au chargement) et la terre
      G77, avec la même herbe, le même tracé et le même éclairage. `?matieres=demo` (G77) est inchangé.
    - `dirt.png` de Drummyfish (OpenGameArt, CC0) examiné et non retenu : argile craquelée en plaques, sans cailloux,
      lue comme un dallage à l'échelle du jeu.
    - Limites : au zoom habituel (vue d'ouverture), une case fait 39 × 18 pixels en 1920 × 1080 ; les cailloux y sont
      tout juste perceptibles et se voient surtout en rapprochant la caméra. Teinte calibrée pour la nuit seulement.
      Les parvis des deux Maisons du camp ne touchent pas le chemin (défaut du masque de nuit G77, `KNOWN_ISSUES.md`
      KI-102) ; celui de l'Auberge le touche depuis G79 : agrandie (emprise 3 × 3), elle rejoint la liaison sans tronçon
      ajouté. Coût de cet essai non mesuré.
  - Coût de l'habillage continu et de l'essai G77 (monde ×20, navigateur de test) : 408 appels de dessin par image (417 avant : moins de maillages de terre),
    médiane 8,3 ms, premiers affichages inchangés.
  - Minimap : même palette, plus claire que la scène ; symboles, alertes et brouillard inchangés. HUD inchangé.
  - Aucun effet de jeu : vagues, combat, économie, vision et unités cachées inchangés. Rendu actuel, Sous-bois et
    Terres cendrées conservés.
  - Limites : sous des cimes denses, une unité non sélectionnée reste sombre (lisible par ses reflets et ses
    couleurs d'équipe, pas détachée du fond) ; une auto-illumination des unités a été essayée et retirée (elle
    rallume l'émission intégrée aux textures des modèles : unités pâles).
  - **Gamme de sols, essai** (2026-11-24, G80, demande d'Antoine ; les 18 sols validés par Antoine en G82, rejoints
    par la palette de l'éditeur, ci-dessous) :
    `?seed=12345&ambiance=sousbois-nuit&matieres=gamme` (nuit) ou `ambiance=sousbois` (jour, même tracé des chemins).
    Panneau de choix à gauche (`ui/groundRangePanel.ts`), F7 / Maj+F7 : témoin G79, **motif G79** (G82 : M1 Prairie
    verdoyante, M2 Prairie naturelle, M3 Prairie sèche, à choisir par Antoine) et 18 prototypes, en familles (herbes
    H1 à H6, herbes terreuses T1 à T6, herbes sableuses et sables S1 à S6), changés sans relancer la
    partie ni bouger la caméra ; bouton jour / nuit (recharge la page sur la même matière, `?sol=`). Un prototype
    remplace l'herbe sur toute la carte ; le témoin et le motif G79 gardent l'étendue du sol G79 (village et bande
    autour, ci-dessous). Le motif G79 reprend exactement le dessin de l'herbe d'essai (mêmes contours, mêmes
    emplacements, même échelle, même teinte) et change seulement la matière de ses zones de terre : herbe claire et
    fraîche (M1), herbe claire plus douce (M2), herbe pâle tirant vers la paille (M3).
    Terre mate G78 des chemins et des parvis, tracé, litière sous les arbres (texture G77) et lumières identiques
    d'une matière à l'autre. Inchangés : terre sauvage et surfaces peintes hors herbe, touffes d'herbe en relief,
    minimap.
  - **Sol G79 prolongé autour du camp** (2026-11-24, G82, demande d'Antoine ; essai `matieres=terre` et témoin de
    `matieres=gamme`) : l'herbe d'essai ne s'arrête plus au bord des palissades. Pleine jusqu'à 5 cases au-delà de
    l'enceinte, puis fondu de 7 cases vers le terrain sauvage, bord irrégulier (bruit lent, aucun cercle visible).
    Avant : fondu de 3 cases dès l'enceinte, qui laissait un anneau d'herbe vive autour de la palissade. Terre mate,
    tracé, litière et éclairage inchangés. Contrôlé sur les graines 12345 et 42. Valeurs PROVISOIRES. **Depuis G83
    (2026-11-24, décision d'Antoine), c'est le sol officiel de la Survie** : voir « Sol G79 officiel » ci-dessous.
  - **Sol G79 officiel de la Survie** (2026-11-24, G83) : sans paramètre et dans tous les rendus (officiel, Sous-bois de
    jour et de nuit), toute carte à camp de départ (partie, aperçu de l'éditeur, « Tester le scénario », éditeur) a l'herbe
    G79 autour du camp : bande de 5 cases au-delà de l'enceinte, fondu irrégulier de 7 cases. De nuit, terre mate des
    chemins et litière comme dans l'essai `matieres=terre` (qui reste disponible, avec F7). Rendu officiel de jour : herbe
    G79 éclaircie (réglage provisoire, KI-110). `?matieres=off` : sol d'avant (comparaison).
  - **Biomes** (2026-11-24, G83 ; PROVISOIRE) : réglage de génération `?biome=prairie|clairiere|foret|aride|desert|auto`
    (et liste « Biome » du panneau « Richesse » de l'éditeur, voir `EDITOR.md`) ; sans réglage, environnement de
    référence G79. Un biome change le sol naturel
    (matières en couches : bruit lent, abords de l'eau, sous-bois, clairières ; sol du village), les essences d'arbres, la
    part boisée et les densités, les petits décors, les abords de l'eau (roseaux, nénuphars), les touffes d'herbe et la
    quantité d'eau. Automatique : biome tiré de la graine (même graine et mêmes réglages, même monde). Plaine aride et
    désert : bosquets garantis près du camp. Bois du monde : voir DESIGN_DECISIONS G83 (désert 10 à 20 fois moins
    d'arbres que la référence, démarrage jouable).
  - **Eau** (2026-11-24, G83, refonte ; PROVISOIRE) : lacs à rives irrégulières (grand lac possible près du camp),
    rivières et fleuves sinueux à largeur variable sur les grands mondes (rayon ≥ 90 cases), d'un bord du monde à l'autre
    ou vers un lac, tracés dans les basses terres ; **gués** praticables (5 cases, tous les 26 à 40 cases, pierres plates)
    ; toute terre reliée au camp ; jamais d'eau à moins de 38 cases du camp (31 sur la carte × 1, sans rivière). Rendu :
    profondeur, fond visible en eau peu profonde, ondulations, courant des rivières, reflets (soleil, lune, lumières,
    ciel), écume, berges humides ; eau peinte dans l'éditeur : même rendu, sans courant. Minimap : gués en bleu clair.
  - **Panneau d'essai G83** (`?essai=1`, à droite) : biome et lumière (rechargent la page), courant, ondulations,
    reflets et profondeur de l'eau (à chaud), « Aller à » (camp, lac, rivière, gué), vision libre (le brouillard se
    lève où l'on regarde), bande G79 avec ou sans.
  - **Éclairage des portes stable** (2026-11-24, G81, demande d'Antoine) : les quatre portes du camp de départ
    gardent leur lumière au sol et leur halo de brume en permanence, y compris en balayant le village. Avant :
    deux lumières seulement, données aux deux portes les plus proches du point visé ; en déplaçant la caméra,
    l'éclairage passait d'une porte à l'autre (la porte nord n'était jamais éclairée), et le halo de brume d'une porte
    s'éteignait d'un coup (4 sources pour 5 : feu et quatre portes). Mesuré sur le même parcours avant / après : plus
    aucune porte à l'écran sans pleine lumière, plus aucun basculement ; feu de camp allumé tout du long. Flammes des
    torches inchangées (elles étaient déjà toujours affichées et animées). Coût mesuré : environ +0,1 ms de GPU par
    image en 1920 × 1080 (PC chargé par une autre application : à confirmer PC libre).
  - Coût mesuré (monde ×20, mesures alternées) : mêmes appels de dessin et mêmes temps d'image que le Sous-bois de
    jour et le rendu actuel ; premiers affichages équivalents.

## 6 trevicies. Inventaire à la clôture de G83 : phase de test par le joueur (2026-11-24)

Ce que le jeu contient en plus depuis le commit du 2026-11-22 (G61 à G66), au début de la phase de test par le
joueur. Le détail est dans les sections citées ; décisions validées et réglages encore provisoires :
`DESIGN_DECISIONS.md`, « Clôture de G83 ».

- **Partie** : HUD V1 (§6 septdecies, G67) ; anneaux au sol, marqueur de déplacement, chemins du village (§6
  octodecies, G68) ; or des ennemis, petits tas, butin des barils, or des camps et « Butin de guerre » retirés (§6
  novodecies et vicies, G69, G70) ; réserves des gisements, des arbres et des baies, petits gisements, gisements
  agrandis, caméra lissée, minimap redessinée (§6 unvicies et duovicies, G71, G72) ; Pieux défensifs et recherche de
  la ville (§6 duovicies, G72, G73).
- **Village et ambiance** (§6 duovicies) : ambiances Sous-bois et Sous-bois de nuit (`?ambiance=sousbois`,
  `?ambiance=sousbois-nuit`, G74 à G76 ; le rendu sans paramètre reste l'ambiance officielle) ; fenêtres allumées,
  vitres entières, ouvertures de la tour de la Baliste (G76, G78, G79) ; terre des chemins et des parvis (G77, G78) ;
  Auberge agrandie (× 1,5, emprise 3 × 3) et décalée pour dégager le feu de camp (G79) ; éclairage des portes stable
  en mouvement (G81).
- **Sols** : 18 sols de la gamme G80, herbe G79 et ses déclinaisons M1 à M3, soit 22 matières dans l'éditeur (G80,
  G82, G83) ; herbe G79 sol officiel de la Survie autour du camp, dans tous les rendus (G83).
- **Éditeur** (§16 et `EDITOR.md`) : outil Surface en quatre familles, vignettes et aperçu au survol, pinceau de 1 à
  16 cases, bord net ou naturel, matières récentes, pipette, gué ; biome de la génération dans le panneau
  « Richesse ».
- **Monde** (G83) : biomes (Référence G79 par défaut, Automatique, cinq biomes) ; lacs, rivières, fleuves et gués ;
  nouveau rendu de l'eau.
- **Outils d'essai** : gamme de sols (`?matieres=gamme`, G80) ; panneau d'essai G83 (`?essai=1`) ; outils de
  captures et de mesure des passes (`arrow-tactics/tests/README.md`).
- **Tests à la clôture** (bilan exact : `arrow-tactics/tests/README.md`, passe G83) : simulation complète, 54 scripts
  sur 56 (échecs consignés : KI-106, KI-107) ; tous les scripts en jeu lancés pendant la passe réussis à leur dernier
  passage.
- **Phase de test par le joueur** : Antoine évalue le plaisir de jeu, l'équilibrage, l'ergonomie, les performances et
  les bugs ; les améliorations reprennent après ses retours. Build d'essai G83 servi sur le port 4190 ; copie
  permanente hors dépôt, avec son lanceur, à côté du dossier du dépôt (`../arrow-tactics-sauvegardes/G83/`).

## 6 quatervicies. Chantier graphique G84 intégré : monde de référence, relief × 2,2, chemins, cascade (2026-11-27)

État du code local après l'intégration du 2026-11-27 (**non commitée** à la rédaction ; décisions et points à juger :
`DESIGN_DECISIONS.md` G84 ; problèmes connus : KI-113 à KI-118).

**Une partie de Survie ordinaire** (accueil, « Mode survie », adresse sans `essai`, `monde` ni `hauteur`) :

- **Monde généré** (`config/essaiMonde.ts`, `MONDE_REFERENCE`, noté dans `MapDef.generator.essai`) :
  - relief d'essai (`config/maps/proceduralReliefCollines.ts`) : caractère tiré de la graine (collines lisses aux
    pentes progressives, ou montagne à grands escarpements et terrasses) ; niveaux 0 à 3, collines lisses par-dessus
    (`MapDef.elevationBumps`), grandes parois rehaussées à l'affichage (niveau 2 à 2,25 pas, niveau 3 à 3,55 pas) ;
    la grille de la simulation garde ses arêtes ;
  - **grand camp** (`config/startingBase.ts`, preset `grand-camp`) : enceinte de rayon 21 cases à seize côtés,
    60 pièces de palissade dont 4 portes ; **place du village** (terre battue ronde autour du feu, au centre),
    Hôtel de ville reculé au nord-ouest et tourné vers le foyer, chemins jusqu'aux bâtiments et aux portes ;
    Maison agrandie de 20 % (rendu) ; vision de la Baliste et de l'Hôtel de ville + 6 cases, disque exploré au
    départ agrandi d'autant. **Depuis le soir du 2026-11-28** (G85, §16 quater) : camp `village`, la même
    enceinte et les mêmes places, mais l'Hôtel de ville (le forum validé) **au centre, autour du feu**, et la
    place ronde remplacée par la cour du forum et un parvis ; `monde=collines,camp,biomes,cascade` rend le grand
    camp d'avant ;
  - **transitions de biomes** (`config/essaiBiomes.ts`) : forêt d'un côté, clairière au milieu, plaine sèche de
    l'autre, fondues ; le biome demandé par `?biome=` est alors ignoré par la génération (KI-115). **Départ varié**
    (2026-12-05, décision d'Antoine) : l'axe de la transition est tourné par graine (0 à 360 degrés) et décalé ; le camp,
    toujours au centre du monde, démarre une fois sur trois en lisière de forêt, en clairière ou au bord de la plaine
    sèche (sols, essences et densité des bois autour de lui changent d'une partie à l'autre) ; avant, forêt à l'ouest
    et clairière pure au camp pour toute graine (`transitionFrame`, KI-172) ;
  - **cascade** (`config/maps/essaiCascade.ts`, `MapDef.waterfalls`) : un site par carte (15 graines contrôlées),
    ruisseau sur un plateau, chute, bassin, raccord au cours d'eau.
- **Hauteur du relief** : un niveau vaut 1,1 case de haut (× 2,2 ; `TERRAIN_ELEVATION_STEP`), dans tout le jeu
  (cartes fixes et éditeur compris). Niveau maximal accepté : 6 (`TERRAIN_LEVEL_MAX` ; le générateur reste entre 0
  et 3).
- **Rendu** (`render/essaiG84.ts`, préréglage `ESSAI_REFERENCE`, compilé dans toute page) : eau « calme » avec berge en
  creux, courant des rivières dans un sens commun de l'amont vers l'aval, clapotis des lacs, jonction rivière–lac
  progressive, gués, remous, sillages ; sols d'essai en situation, roche placée, ancrage au pied des objets ;
  herbe × 10 (605 830 touffes dessinées à la vue de départ, graine 5, dont 61 touffes de bord des chemins) ; arbres
  du jeu ; feu à flammes et braises ; palissades en rondins bruts ;
  Pieux défensifs inclinés et croisés (après la recherche ; portée de dégâts inchangée, 0,78 case) ; traces de pas
  dans le sable.
- **Chemins** (`render/pathMask.ts`, `render/groundLook.ts`, `render/grassTufts.ts`) : les cases de terre battue du
  village restent dans la carte (minimap, règles) mais sont dessinées en herbe ; le sol y peint la terre d'après le
  tracé continu des chemins : terre d'une seule teinte fixe, brun beige, la même sur tous les chemins, la place et
  les abords des bâtiments ; cœur clair et flancs plus sombres jusqu'à un liseré brun au ras de l'herbe ; contour
  presque lisse ; de fines lignes de passage le long des chemins (irrégulières, interrompues ; pas sur la place ni
  sur les abords ; réglage « Chemins : lignes de passage » du panneau `?essai=tout` : Sans, Légères par défaut,
  Marquées) ; marbrure douce et grain fin de près ; quelques mottes à contour net, petits cailloux à demi enfouis
  (seuls, par deux ou par trois ; décor). La « plaine minérale » des sols sableux ne recouvre plus la terre des
  chemins (elle le faisait par plaques depuis l'intégration : `DESIGN_DECISIONS.md` G84). **Touffes de bord**
  (passes du 2026-11-27) : de loin en loin, une petite touffe basse (un tiers de case, teinte de l'herbe) au ras du
  bord de la terre ; entre deux touffes le bord reste net ; aucune sur les seuils, aux bouts des chemins, aux portes
  ni près du feu ; retirées
  sous un bâtiment, un mur ou une porte ; refaites quand la terre d'une construction s'ajoute (les autres ne bougent
  pas) ; absentes là où le biome n'a pas d'herbe. Toujours dessinées, à tout zoom (37 emplacements, 34 touffes en
  place à la graine 5). Aucune touffe ordinaire sur la terre. La terre autour des constructions du joueur suit les
  mêmes règles.
- **Cascade** (`render/essaiCascade.ts`, `render/waterField.ts`) : nappe qui tombe, brume au pied ; écume du pied
  dessinée par l'eau, bornée à l'eau visible.
- **Air clair dans l'enceinte** (2026-11-28, `render/mistClearance.ts`, `render/contactMap.ts`,
  `render/mistClouds.ts`) : dans l'enceinte du camp de départ, aucune brume visuelle (brume au sol, nappes aériennes,
  brume de distance), toits et pieds des palissades compris, même quand une nappe extérieure passe devant le camp à
  l'écran ; au-dehors, une bande d'air clair de 1,6 case depuis la ligne du mur, puis la brume revient jusqu'à sa
  densité habituelle entre 7 et 9 cases du mur, en suivant le tracé de l'enceinte (portes comprises). Calculé une
  fois par plateau d'après le tracé du camp de départ (une pièce de mur détruite ou un mur construit ailleurs n'y
  change rien) ; vaut aussi de nuit et dans le monde d'avant (`?monde=`, enceinte de rayon 15). Purement visuel :
  brouillard de guerre (grille, vision, exploration, assombrissement) et lumières inchangés.
- **Couronne devinée au lancement** (2026-11-28, `render/fogOfWar.ts` `showDisc`) : le brouillard du rendu affiche
  comme connu un disque de 43 cases autour du centre du camp (31 explorées pour le jeu, plus 12) : couronne sombre
  (assombrie, brume forte, arbres et rochers visibles) tout autour du camp, au moins 6,5 cases au nord, puis le noir.
  Affichage seulement : la bande ajoutée reste inexplorée pour le jeu (ennemis invisibles, camps non découverts,
  ressources non cliquables, coffres et barils cachés, minimap et vagues inchangées).
- **Adresses** : `?monde=` (vide) joue le monde d'avant (camp standard de 36 pièces, relief du jeu, un biome) avec le
  même rendu ; `?essai…` ouvre le panneau de comparaison et l'historique des variantes ; `?hauteur=1|1.5` : anciennes
  amplitudes. Le lien de partie affiché par l'aperçu de l'éditeur n'écrit `monde` que pour un monde autre que celui de
  référence.
- **Éditeur** : « Générer » et « Aperçu survie » produisent le monde de l'adresse (monde de référence par défaut) ;
  pinceaux de relief jusqu'au niveau 6.
- **Inchangé** : règles de combat, économie, vagues, coûts, sauvegarde (aucune clé de sauvegarde modifiée).

## 6 quinvicies. Cycle jour/nuit et lueurs des fenêtres (2026-12-05)

Demande d'Antoine ; choix d'Antoine : 7 min de jour, 7 min de nuit ; pièce « Lueur » ; allumage automatique en
attendant. **Purement visuel** : vision, brouillard de guerre, vagues, combat et économie inchangés.

- **Cycle** (`render/dayNight.ts`) : fonction du temps de partie (`World.time` : suit la vitesse de jeu, arrêté en
  pause, remis à zéro à chaque partie). La partie commence de jour ; 7 min de jour puis 7 min de nuit, crépuscule
  pendant les 45 dernières secondes du jour et aube pendant les 45 dernières de la nuit (fondu doux). `?cycle=N` :
  cycle complet de N secondes (essai rapide) ; `?cycle=0` : toujours jour. Jour forcé dans l'éditeur, l'aperçu de
  carte et sous une ambiance d'essai `?ambiance=`. Crochet : `arrowDayNight.etat()`, `arrowDayNight.regler(s)`.
- **Nuit** : éclairage validé de « Sous-bois de nuit » (`render/ambiance.ts`, 2026-11-28) appliqué en direct :
  lumières (clair de lune bleu-gris), brume de distance et fond, nappes de brume, foyers chauds (feu de camp,
  torches des portes) renforcés (`Renderer.setNightFactor`, `WarmLights.setNightFactor`). Les teintes du sol et de
  la végétation, calculées au chargement, restent celles du jour.
- **Lueurs des fenêtres** (`render/buildingKit.ts`) : maillage à part de chaque bâtiment d'atelier, matériau additif
  commun (`nightGlowMaterial`), non dessiné le jour, éteint pendant un chantier, après une destruction et dans le
  fantôme de pose. Pièces `lueur` du modèle ; sans aucune, **allumage automatique** des fonds de fenêtre reconnus à
  leur nom (nom de fenêtre et de fond ou de verre, matière sombre ou de vitrail, sans plombs, meneaux ni volets) :
  Hôtel de ville (4 au N1, 104 au N10), Église (vitraux, dès le N2), École de magie (dès le N6), Maison (dès le
  N4), Auberge (dès le N7). Ambre ; vitrail rouge plus chaud, verre clair plus pâle. Programme préparé derrière
  l'écran de chargement. Fichiers des modèles inchangés.

## 7. Économie d'or

Sources : `run/runState.ts`, `run/talentEffects.ts`, `run/runUpgrades.ts`,
`main.ts`.

L'Or est la **monnaie principale** de la run. Il sert à produire des
unités (§6 sexies), construire des bâtiments (§6 bis) et acheter des
améliorations (Forge §14, fiche des bâtiments §6). Bois et pierre s'y
ajoutent pour les bâtiments (§6 bis, §6 undecies).

Gains :

- or de départ (§2) ;
- **kill ennemi** : `KILL_REWARD`, versé en temps réel ; +1 avec Butin de
  guerre ;
- **Mines** : une tranche toutes les 60 s de simulation par Mine terminée,
  sans plafond (§6) ;
- **vague repoussée** : aucun gain (plus d'or depuis le 2026-11-05 ; plus
  de récompense d'équipement depuis le 2026-11-20, G59) ; rien à la défaite ;
- **or de gisement** extrait et déposé au Camp de mineur (§6 undecies) ;
- **annulation** d'une production en file : or rendu (§6 sexies).

Il n'y a plus de revente d'unités depuis le 2026-11-04 (§8).

Tous les montants d'or sont arrondis au dixième (`roundGold`).

## 8. Boutique de run

**Retirée le 2026-11-04** (passe de modernisation 1, `DESIGN_DECISIONS.md`
G40). Il n'existe plus de Boutique (onglets Unités / Bâtiments /
Parchemins, achat ×1 / ×5, « Annuler le dernier achat », « Vendre »,
bouton « +100 or (debug) »). Ce qu'elle vendait passe par :

- les **unités** : la file de production payée de chaque bâtiment
  (§6 sexies) ;
- les **bâtiments** : le menu **Construire** du temps réel (§6 bis) ;
- les **améliorations** : la fiche du bâtiment (§6) ou la Forge (§14).

Il n'y a plus de revente d'unités.

## 9. Inventaire et parchemins de bataille

**Retirés le 2026-11-04** (G40) : les parchemins de bataille (Parchemin de
soin mineur, Nova de glace), l'inventaire de 12 emplacements de la run
(`RunState.inventory`, `INVENTORY_CAPACITY`), la barre d'inventaire du
bas de l'écran, l'armement d'un objet au clic, et les primitives de
simulation qui ne servaient qu'à eux (immobilisation par la Nova, zones
persistantes du Blizzard, projectiles d'ombre des Soins excédentaires).

Les touches **1 à 6** commandent désormais les **actions du Héros** de son
encart (§6 bis, `ui/heroHud.ts`). L'**inventaire RPG** du Héros (équipement,
objets de butin, touche I) est un autre système, conservé (§6 ter).

Le talent Blizzard, les talents Aux petits oignons et Soins excédentaires,
et les améliorations de parchemins de l'Église puis du Sanctuaire ont
disparu avec eux (§12, §14). Les sorts du Héros (Soin, Tourbillon) ne
sont pas concernés (§6 bis, §6 decies).

## 10. Vagues ennemies

Sources : `run/runState.ts` (`computeEnemyWaveComposition`),
`run/enemyWaveEffects.ts` (`enemyUpgradeLevelForWave`,
`computeEnemyUnitUpgradeEffects`), `data/enemyWaveUpgrades.ts`, `config/constants.ts`
(`MAGE_UNLOCK_WAVE`, `EXTRA_ENEMY_MAGE_*`, `ENEMY_SENTINEL_*`).

Fantassins et Archers :

| Vague | 1 | 2 | 3 | 4 | 5 | 6 | 7 et plus |
|---|---|---|---|---|---|---|---|
| Fantassins | 2 | 4 | 4 | 5 | 10 | 20 | `round(20 × 1,1^(v − 6))` |
| Archers | 0 | 0 | 2 | 2 | 4 | 8 | `round(8 × 1,1^(v − 6))` |

- **Mages** : 1 à partir de la vague 8. À partir de la vague 10, s'y ajoutent
  `1 + floor((v − 10) / 3)` Mages supplémentaires.
- **Sentinelles** : `1 + floor((v − 10) / 5)` à partir de la vague 10.
- **Renforcement par vague** : les ennemis reçoivent un niveau d'amélioration
  égal à `floor((v − 1) / 3)` depuis le 2026-12-05 (décision d'Antoine : un niveau toutes les trois vagues ; vagues 1
  à 3 au niveau 0, 4 à 6 au niveau 1 ; `floor(v / 2)` avant, `ENEMY_WAVES_PER_LEVEL`) (+24 PV par niveau, +8 attaque tous les 3 niveaux depuis G65, soit +1 et +1
  de l'ancienne échelle : l'ancien barème des améliorations d'unités, conservé tel quel en relatif et
  indépendant de la progression du joueur).
  - Ce renforcement s'applique aux Fantassins, Archers et Mages.
  - Il ne s'applique pas à la Sentinelle, qui n'a pas d'entrée dans
    `ENEMY_WAVE_UPGRADES`.
  - La fiche d'un ennemi inspecté affiche ce niveau à partir de 1
    (`floor(v / 2) + 1`), en vraie bataille seulement.
- **Formation** : mêlée devant, unités à distance derrière, pour chaque
  groupe (voir ci-dessous).

**Mini-vagues** (`run/enemyWaveGroups.ts`,
`sim/systems/enemyReinforcements.ts`, constantes `ENEMY_GROUP_*` et
`ENEMY_EMPTY_FIELD_SPAWN_SECONDS` de `config/constants.ts`). Une vague reste
une seule vague (même total, même composition, même niveau), mais ses
ennemis arrivent par groupes :

- **Groupes** : `G = ceil(total / 5)`, tailles **équilibrées** (écart d'au
  plus 1, les plus grands d'abord) : 2 → [2], 6 → [3, 3], 7 → [4, 3],
  14 → [5, 5, 4], 28 → [5, 5, 5, 5, 4, 4].
- **Répartition des types**, déterministe : Sentinelles puis Mages dans le
  groupe le moins chargé (poids S 20, M 5, A 1,5, F 1, rapporté à la taille
  du groupe), au plus près de leur place régulière dans la vague ; Archers
  au prorata de la place restante ; Fantassins pour compléter. Un Mage et
  une Sentinelle évitent le même groupe ; le premier groupe reste léger.
- **Cadence** : le premier groupe est présent au lancement ; les suivants
  arrivent toutes les `clamp(5,8 − 1,05 × ln G, 1,3 ; 4,8)` secondes,
  arrondies en ticks (30 Hz) : 4,8 s pour 2 groupes, 4,65 s pour 3, 3,92 s
  pour 6, 3,49 s pour 9, 2,96 s pour 15, 2,51 s pour 23, 1,54 s pour 58.
  Un groupe **n'attend pas** la mort du précédent (chevauchement).
- **Terrain vide** : après **1,5 s** sans aucun ennemi vivant, le groupe
  suivant arrive sans attendre son délai ; le délai suivant repart de cette
  arrivée.
- **Positions** : chaque groupe garde sa formation, centrée au front de la
  zone de spawn ennemie ; une unité dont la case est prise (obstacle, trou,
  unité) prend la case libre la plus proche de la zone, dans un ordre
  stable. Sans place pour tout le groupe, il réessaie au tick suivant.
- **Victoire** : seulement quand plus aucun ennemi n'est en vie **et** que
  tous les groupes sont apparus.
- **Récompenses inchangées** : or au kill, Butin de guerre, bonus de
  victoire et bilan portent sur la vague entière (pas de bilan
  intermédiaire).
- **Interface** : en préparation, seul le premier groupe est visible sur la
  carte ; l'indicateur affiche « Vague N · X ennemis · G groupes ». En
  bataille, il affiche les groupes restants, et « Renforts ennemis »
  apparaît brièvement à chaque arrivée.
- « Tester le scénario » n'a pas de mini-vagues (ennemis de la carte).

## 11. Arène et territoire (agrandissement retiré)

Sources : `config/maps/survivalArena.ts`, `config/territory.ts`,
`main.ts` (`startNewRun`, `isValidPlacementTile`).

Depuis le 2026-11-01, le Mode survie se joue par défaut sur la **carte
procédurale** (§6 bis : disque de 96 cases, territoire central fixe).
Cette section décrit l'**arène** dessinée, toujours accessible par
`?map=arena`.

> **L'agrandissement progressif de la carte (étapes A / B / C, E4) a été
> retiré du code le 2026-11-04** (`run/mapExpansion.ts` supprimé,
> `RunState.mapExpansion` disparu, `DESIGN_DECISIONS.md` G40) : aucune
> carte ne s'agrandit plus, arène comprise. Les paragraphes ci-dessous
> qui décrivent les étapes A / B / C, `expansionAnchors`, `spawnDepth`
> après agrandissement ou `offsetForZ` sont **historiques** ; seuls la
> carte elle-même, son territoire dessiné et la position de la Baliste
> restent en vigueur.

**Arène du Mode survie**

- Carte officielle (« MapV2 », fournie par Antoine depuis l'éditeur) :
  21 × 36 cases, dont 64 trous (le champ de bataille central est plus
  étroit que les bases), 100 décors (24 arbres, 7 rochers, 69 props), tous
  **traversables** depuis le 2026-10-28 : ils ne bloquent plus ni le passage
  ni les tirs ni le placement (changement d'équilibrage de l'arène, voir
  `DESIGN_DECISIONS.md` E8). Exception depuis le 2026-11-02 : la case d'un
  **arbre** bloque le passage (pas les tirs), ici aussi, et la pose de
  bâtiments, chantiers, palissades et unités. `SURVIVAL_ARENA_MAP` est la carte complète ;
  `SURVIVAL_BASE_MAP` est la même, sans unités de scénario.
- Le Mode survie en lit le terrain (`cells`), les décors (`obstacles`), le
  territoire dessiné (`territory`) et la position de la Baliste
  (`ballista`, (0.5, 15.5)). Il **ignore** `playerUnits` et `enemyUnits`
  (1 Fantassin allié en (0.5, 10.5), 1 Fantassin ennemi en (0.5, −14.5)),
  réservées au scénario de test de l'éditeur : l'armée de départ et les
  vagues restent celles du mode (§2, §10).
- La carte officielle n'est jamais modifiée : chaque run repart d'elle, sans
  bâtiment, destruction ni agrandissement d'une run précédente.
- La carte historique « vague1-20 » (18 × 26, `DEFAULT_MAP`) n'est plus
  utilisée en run ni à l'ouverture de l'éditeur, qui affiche l'arène
  complète (unités de scénario comprises, `SURVIVAL_ARENA_MAP`) ; elle ne
  fournit plus que les dimensions de « Nouvelle carte ».

**Arène candidate (île ronde)** — `config/maps/islandArena.ts`,
`ISLAND_ARENA_MAP`, 2026-10-30, transcription d'un export de l'éditeur.
**Pas utilisée par défaut** : le Mode survie part de l'arène ci-dessus.
Débogage : `?map=island` (par exemple `http://localhost:5173/?map=island`)
fait partir le Mode survie de l'arène candidate, sans ses unités de
scénario ; combinable avec `?terrain=` et `?surfaceBlend=`. L'éditeur
s'ouvre toujours sur l'arène officielle.

- 34 × 34, 860 cases, silhouette ronde irrégulière (avancées, anses), 3 trous
  (crevasse au nord-est).
- Relief 0 à 3 : massif ouest (niveau 1, crête de niveau 2, sommet rocheux
  de niveau 3), colline est (niveaux 1 et 2), deux petites hauteurs de
  niveau 1. Plusieurs versants praticables par relief ; 14 arêtes de
  falaise, sur les faces nord (posées dans `elevationCells` : l'éditeur les
  conserve à l'enregistrement mais ne sait pas en créer).
- Camp joueur au sud : territoire joueur de 159 cases, toutes plates
  (111 emplacements 3×3) ; Baliste en (0.5, 14.5) ; aucun territoire
  ennemi. Chemins et aire tassée en terre battue, herbes de zone, 59 décors
  composés à la main (32 arbres KayKit, 3 bosquets, 17 rochers, 7 petits).
- Testée en Mode survie réel sans modifier le dépôt : construction de tous
  les bâtiments et d'une enceinte avec porte dans le camp, vague 1 gagnée.
- **Bloque son adoption** : l'agrandissement de run ne déplace ni le relief
  ni les surfaces (`KNOWN_ISSUES.md` KI-27). Les ennemis apparaissent
  toujours dans la bande nord (§10) : les autres accès de l'île ne servent
  pas encore.

**Territoire**

- Chaque case appartient au joueur, à l'ennemi, ou à personne (neutre).
- En préparation, le **territoire joueur** est la zone de placement des
  unités. Les **bâtiments** (toute l'emprise) se posent depuis le 2026-11-02
  sur **toute case de la carte**, sans limite de territoire (contraintes
  physiques gardées, voir §6 bis).
- Arène : territoire dessiné, 152 cases par camp. Zone joueur : rangées
  z 9 à 16, colonnes x −9 à 9 ; zone ennemie symétrique (z −17 à −10). Une
  bordure neutre d'une case entoure chaque zone.
- Une carte sans territoire utilise le **repli historique** : deux bandes de
  7 rangées à l'arrière de chaque camp, le centre neutre.
- **Affichage** : les zones bleue et rouge du plateau de jeu sont
  **retirées** (2026-11-02, demande d'Antoine ; `render/board.ts`, groupe
  vide). Le territoire reste une donnée de la carte ; l'éditeur l'affiche
  toujours pour le peindre. Les camps (Rouge, Bleu, Vert, Jaune, Neutre)
  ne changent pas.

**Expansion**

- **Après chaque victoire**, la carte s'agrandit d'une étape, selon un cycle
  A → B → C. Avec le territoire dessiné de l'arène :
  - **A** : une rangée de plus à l'arrière de chaque camp ; la bordure
    neutre arrière recule d'une case et la zone reprend la rangée libérée ;
  - **B** : une colonne de plus de chaque côté ; les zones s'élargissent de
    même. Les encoches latérales de l'arène se creusent : le champ de
    bataille central garde sa largeur ;
  - **C** : le champ de bataille s'allonge de deux rangées. Chaque camp
    recule d'une case vers son bord, avec son territoire et ses décors (et,
    côté joueur, ses bâtiments et la Baliste) ; les deux nouvelles rangées
    vont au champ de bataille.
- Zone de chaque camp : 152 cases au départ, puis 171 (A), 189 (B), 189 (C),
  les deux camps restant de même taille. La bordure neutre d'une case est
  conservée à chaque étape, des deux côtés.
- Les trous et le terrain de la carte sont conservés à chaque étape ; aux
  étapes A et B, aucun décor ne bouge ; aucun centre de décor ne sort du
  terrain.
- Une carte sans territoire dessiné garde le comportement historique : bandes
  recalculées à chaque étape.
- Pas de territoire propre à la run : il n'y a ni `RunState.territory`, ni
  croissance ou conquête réelle du territoire au fil des vagues.
- La carte repart de son état initial à chaque nouvelle run.

**Relief (2.5D)**

Sources : `config/terrainElevation.ts`, `sim/world.ts` (`setMap`),
`sim/pathfinding.ts`, `render/terrainCells.ts`, `render/terrainSurface.ts`.

- Une carte peut définir une altitude par case (`elevationCells`) : niveaux
  0, 1, 2 et 3, un niveau valant une demi-case de hauteur (niveau 3 :
  y = 1,5). Une case est plate
  ou en **pente** (d'un niveau au suivant, dans une direction). L'arène du
  Mode survie est entièrement plate ; seule l'arène candidate
  (`islandArena.ts`, utilisée en run seulement avec `?map=island`) en a.
  Sinon, le relief ne se voit en jeu qu'avec une carte de l'éditeur
  (« Tester le scénario »).
- **Raccord** : chaque case a une hauteur à ses quatre coins ; deux cases
  voisines se raccordent si leur arête commune a la même hauteur aux deux
  extrémités (plat ↔ plat au même niveau, pied et sommet d'une pente,
  pentes parallèles côte à côte).
- **Falaise** : toute arête qui ne se raccorde pas (niveaux différents,
  flanc d'une pente contre un plat ou une pente d'une autre orientation).
  Infranchissable à pied, pour les deux camps ; le pathfinding contourne par
  les pentes. Sans pente, une unité en bas ne monte jamais (vérifié en
  simulation). Au pied d'un flanc de pente, là où l'écart de hauteur est
  presque nul (moins d'un quart de niveau), il n'y a pas de mur de
  collision : une unité qui entre de biais ne bute pas sur le coin.
- **Pente de coin** : un seul coin haut (NE, NW, SE ou SW) ; elle raccorde deux
  pentes perpendiculaires au coin d'un plateau (aucune falaise, aucun saut),
  praticable dans tous les sens, y compris pour monter directement par le
  coin. **Coin intérieur** (un seul coin bas) : au creux d'un plateau en L.
  Produites par les pinceaux Surélever / Abaisser (contour automatique),
  jamais posées à la main.
- **Pente** : quatre orientations (montée vers le nord, l'est, le sud ou
  l'ouest), praticable dans les deux sens ; l'unité s'élève progressivement.
  Des pentes parallèles côte à côte forment une rampe large (2, 3 cases…) :
  déplacement latéral libre, un groupe y monte de front. Une pente d'une
  case est un passage exact pour un Fantassin (rayon 0,5).
- **Combat** : aucun bonus de hauteur ; ligne de tir et portées restent 2D
  (une falaise n'arrête pas les tirs). **Corps à corps** (portée ≤ 1,5 case :
  Fantassin, Sentinelle, repli du Mage) : aucun coup à travers une falaise ;
  l'unité cherche une rampe au lieu de s'arrêter au pied. Projectiles :
  trajectoire visuelle seulement ajustée aux hauteurs de départ et
  d'arrivée.
- **Pose** : tous les bâtiments (Maison, Mine, Caserne, Camp d'archerie,
  Forge, Tour, Église) et la Baliste exigent une emprise plate à un seul
  niveau (ni pente, ni falaise sous l'emprise) ; une palissade suit le
  relief (chaque pieu au niveau du sol) mais ne franchit jamais une falaise. Les unités se posent sur n'importe
  quelle case, pente comprise. Une unité produite n'apparaît jamais de
  l'autre côté d'une falaise collée à son bâtiment.
- **Flanc de pente** : une unité qui entre de biais au pied ne bute pas ; une
  unité poussée contre le milieu ou le haut d'un flanc ne le traverse jamais
  (vérifié en simulation, foule comprise).
- **Affichage** : plateaux, pentes et falaises en géométrie low-poly ;
  dessus en herbe (ou terre), légèrement plus clairs par niveau (+15 %),
  pentes légèrement voilées (−18 % à pleine inclinaison, en plus de
  l'éclairage) ; flancs (falaises, bord de carte, trous) en terre sombre,
  assombrie vers le pied ; unités, barres de PV, anneaux,
  bâtiments, décors, zones, grille, aperçus et effets suivent la hauteur ;
  le pointage à la souris vise la surface visible.
- **Camps et factions** (2026-11-01, `config/factions.ts`) : quatre couleurs
  de joueur (Rouge, Bleu, Vert, Jaune) et le camp **Neutre** (brun + gris),
  palettes centralisées. La simulation garde deux côtés ; le joueur est Bleu,
  le côté adverse est le Neutre (anneaux, barres de vie, territoire, teinte
  des unités Toon). La faction visuelle d'une unité (`UnitVisual.faction` :
  humains, barbares) est indépendante de son camp. Unités **neutres**
  (`data/units.ts`, provisoires) : Maraudeur, Ravageur, Traqueur,
  Féticheur, Colosse, modèles barbares Toon RTS, stats et comportement du
  rôle habillé (Homme d'armes, Vengeur, Archer, Mage, Sentinelle) ; jamais
  recrutées par le joueur. **Vagues** (2026-11-02) : chaque rôle de la
  composition est joué par le barbare de même rôle (Fantassin → Maraudeur,
  Archer → Traqueur, Mage → Féticheur, Sentinelle → Colosse,
  `WAVE_UNIT_BY_ROLE`) ; renfort de vague, niveau, or et butin restent ceux
  du rôle (équilibrage des vagues inchangé : un Maraudeur de vague ne lâche
  pas d'objet, un Féticheur de vague lâche l'or d'un Mage).
- **roster humain en Toon RTS par défaut** (2026-11-02) : Homme d'armes
  (`human_footman.glb`), Archer, Mage, Sentinelle, comme le Piquier, le
  Vengeur, l'Oracle, le Cavalier et le Héros. Les anciens modèles (Footman
  V2 / V1, Archer, Mage et Sentinelle Meshy) ne sont plus que des replis si
  un fichier Toon manque.
- **Collines arrondies, EXPÉRIMENTAL** (`?hills=organic`,
  `render/hillShape.ts`, 2026-11-01 ; rendu facetté seulement) : pentes
  en S (épaule et pied adoucis), coins de colline arrondis (profil radial
  autour du coin) ; une arête de pente qui touche une falaise, un flanc de
  rampe, un bord ou un trou garde son profil linéaire, d'où des raccords
  inchangés. Rendu seulement : niveaux, falaises, trajets et simulation
  identiques (vérifié), unités et décors posés sur le sol affiché. Coût :
  dessus d'une pente en sous-grille 6 × 6 (celle des transitions), environ
  +45 à +170 % de triangles de sol selon la part de pentes, construction
  du sol environ ×1,7 à ×3. Défaut inchangé (`grid`).
- **Arbres ×1,4** (2026-11-01, `render/trees.ts`, `TREE_VISUAL_SCALE`) :
  arbres Kenney, arbres isolés KayKit et bosquets ; souches inchangées.
  Rendu seul.
- **Mort d'une unité** (2026-11-01, `render/unitViews.ts`) : lacet et
  position figés à la première image de la mort ; la chute (clip
  deathA/deathB, knockdown ou bascule procédurale) se joue sur place, sans
  se tourner vers une cible encore vivante ni glisser vers la position
  simulée.
- **Surfaces visuelles du sol** (`render/groundSurfaces.ts`) : apparence du
  dessus des cases, indépendante du relief et sans effet de jeu (passage,
  trajets, hauteur, territoire). Par défaut, palette **classique** : l'herbe
  `ground_grass.png` partout, comme avant. Lot exploratoire de 10
  textures (6 herbes dont 2 pixelisées, 2 terres, 2 mixtes ;
  `public/textures/ground/variants/`, générées par
  `tools/ground-textures/generate.mjs`), comparables dans l'URL :
  `?sol=variee` (herbes classique, prairie et dense en plaques, taches de
  terre), `?sol=stylisee`, `?sol=pixel`, `?sol=catalogue` (les 10 en
  bandes de 2 cases) ou une texture seule (`?sol=herbe-dense`…) ; flancs
  en `terre-strates` hors défaut. Choix automatique et déterministe par
  case (bruit sur x, z, plaques de 4 cases) : même sol à chaque chargement.
- **Peinture des surfaces** (outil Surface de l'éditeur, `EDITOR.md` §3) :
  le designer peint le **dessus** des cases avec l'une des 16 textures
  (10 d'origine, plus pavés, sable, sol rocheux, sol volcanique, lave et
  eau depuis le 2026-10-31 ; pinceau 1×1 ou 4×4, « Par défaut » pour
  effacer), ou depuis le 2026-11-24 (G82) l'une des **matières** : depuis G83, **22 matières** (les 18 sols de la
  gamme G80, l'herbe G79 et ses déclinaisons M1 à M3) en quatre familles (Herbes, Herbes terreuses, Herbes sableuses et
  sables, Motif G79 et déclinaisons), en cartes à vignette agrandie avec aperçu au survol, chacune affichée avec sa propre
  texture et sa teinte dans l'éditeur, « Tester le scénario » et le jeu ; et le **gué** (eau peu profonde praticable,
  G83). Pinceau Surface depuis G83 : tailles 1 à 16, bord net ou naturel, matières récentes, pipette (Alt + clic). La carte enregistre
  seulement les cases peintes (`MapDef.surfaceCells`, `{ x, z, surface }`,
  identifiants de `config/groundSurfaces.ts`). Une surface peinte l'emporte
  toujours ; `?sol=` ne décide que des cases non peintes. Les flancs gardent
  la surface de flanc de la palette. Purement visuel : ni hauteur, ni
  trajets, ni territoire, ni règles de pose, **sauf l'eau** (ci-dessous).
  L'arène du Mode survie n'a pas de `surfaceCells` : son sol est
  inchangé.
- **Eau infranchissable** (2026-11-01) : toute surface de la famille `eau`
  (`isWaterSurface`, `config/groundSurfaces.ts` ; une seule variante
  aujourd'hui, une nouvelle = une entrée de plus dans cette famille) est un
  obstacle de déplacement, jamais un obstacle de tir :
  - `World.setMap` injecte des obstacles synthétiques `terrainWater`
    (`blocksShots: false`, rangées de cases contiguës fusionnées) : trajets
    A*, contournement, collision, ruée de Charge, apparitions (renforts,
    production) les évitent ;
  - destination d'un ordre de déplacement sur l'eau refusée
    (`invalid-destination`) ; une destination de groupe tombée dans l'eau
    est ramenée au point sec le plus proche (`sim/orders.ts`) ;
  - pose refusée sur l'eau : unités et bâtiments en préparation
    (`isValidPlacementTile`), palissades (`checkWallLine`), et dans
    l'éditeur unités, bâtiments, palissades, Baliste ; l'éditeur ne peint jamais d'eau sous une unité, un
    bâtiment, une structure bloquante ou la Baliste ;
  - `UnitStats.canTraverseWater` (absent = faux pour toutes les unités
    actuelles) retire l'eau des trajets, de la collision et du refus de
    destination, pour de futures unités ;
  - la lave reste visuelle.
- **Lumière globale** (2026-11-02) : les trois lumières de la scène (ambiance,
  remplissage, soleil) sont multipliées par **0,92** (`Renderer.LIGHT_LEVEL`,
  preset compris) : stylized 0,6 / 0,45 / 2,1 → 0,552 / 0,414 / 1,932.
  Luminance moyenne de la vue du camp : −3,8 % (mesurée). Couleurs, ombres et
  matériaux inchangés ; l'éditeur partage ce rendu ;
- **Terrain herbeux avec variantes organiques et touffes instanciées**
  (2026-11-06, purement visuel) : `groundLook=meadow` remplace `rich` par
  défaut. Herbe plus profonde et moins jaune ; variantes `grassDark`,
  `grassDry` et `grassEarth` en taches irrégulières au pixel
  (`render/groundLook.ts`), décalées par la graine, atténuées autour du noyau
  du camp. Environ 3 400 touffes et plantes basses low-poly sur la carte de
  Survie (`render/grassTufts.ts`), en trois tailles de brins : présence
  continue sur tout le terrain valide, 2 draw calls, déterministes (RNG à
  graine), 75 % dessinées au dézoom maximal, absentes sous les bâtiments,
  chantiers, murs, ressources, chemins et abords des portes, clairsemées dans
  la cour centrale ; pas dans l'éditeur. Aucune incidence sur la carte, la
  navigation ou les collisions. `?groundLook=rich` rend le sol d'avant, sans
  touffes ni brume ;
- **Brume atmosphérique** (2026-11-06, purement visuelle, sans rapport avec le
  brouillard de guerre) : `THREE.Fog` du rendu `meadow` (début et fin fixés,
  fondu en courbe douce), gris-vert froid `#9db2a8` (`render/look.ts`). Début
  et fin comptés en profondeur de vue depuis le point visé (+6 et +70 cases),
  la caméra étant à 120 unités : à zoom 28, rien jusqu'au point visé, environ
  4 % au mur du fond du camp, 30 % en haut de l'écran (36 % au dézoom
  maximal). Le fond prend la même couleur ; le
  brouillard de guerre lui applique ses trois états comme au sol (grille
  élargie de 24 cases autour de la carte, `FOG_GRID_MARGIN`) : il ne dessine
  jamais la silhouette d'une carte inexplorée. Les matériaux non éclairés
  (anneaux, barres, effets) et le fantôme de construction restent hors brume.
  Éditeur : ni brume ni fond assorti, fond noir. `?atmosphere=clear` compare
  sans brume (développement seulement) ;
- **Reflet des bâtiments** (2026-11-06) : `specular` 0,06 et `shininess` 80
  au chargement des `.obj` (0,214 et 250 venant des `.mtl`) : plus de pan de
  toit blanc à certains angles (`render/assetLibrary.ts`) ;
- **Rendu officiel : preset visuel `atmospheric`** (2026-11-06, Graphic
  Lab V2 clos, choix d'Antoine) : sans aucun paramètre d'URL, le jeu rend
  `meadow` avec les lumières de `stylized`, la brume ci-dessus (subtile,
  voulue telle quelle), son fond assorti et la correction des reflets.
  `?visualPreset=clear` (lisible, lumineux, brume presque nulle) et
  `?visualPreset=moody` (plus sombre, plus froid, brume plus présente)
  restent des variantes de développement et de comparaison
  (`render/visualPreset.ts`) : elles ne règlent que des paramètres de rendu
  avec `meadow` (lumières, brume et fond, teintes du sol et des touffes) ;
  géométrie, densité des touffes, caméra, brouillard de guerre, interface et
  matériaux des bâtiments ne changent pas. L'éditeur garde les lumières
  d'`atmospheric` quel que soit le preset (`main.ts`, `syncActiveTerrain`).
  Aucun bloom ni post-traitement ;
- **Rendu officiel ancré et brumeux** (2026-11-07, Graphic Lab « ancrage et
  lumière » clos, choix d'Antoine ; `DESIGN_DECISIONS.md` A5). Sans aucun
  paramètre d'URL, en plus d'`atmospheric`, `meadow` et la densité d'herbe
  ci-dessus, le jeu rend :
  - **ombre de contact** (`render/contactMap.ts`) : une texture en espace
    monde (4 texels par case) accumule des empreintes douces sous les arbres
    (force 0,52), props (0,42), rochers (0,48), bâtiments posés (0,48), pièces
    de palissade (0,38) et tas de ressources (0,34), plancher 0,4 ; les
    matériaux éclairés du monde (sol, touffes, décors, palissades, bâtiments,
    tas, coffres, pièces et rochers d'or, eau, lisières) la lisent à la
    position monde du fragment et s'assombrissent au sol et sur leurs 0,8
    premières unités de hauteur. Les **unités n'en reçoivent jamais**.
    Empreintes dynamiques re-tamponnées quand la liste des bâtiments ou des
    tas change (`main.ts`, `syncContactMap`). Pas de SSAO ;
  - **Ground mist liée au brouillard de guerre** (`render/groundMist.ts`,
    mode `fog` par défaut) : deux couches de bruit (hauteurs 0,32 et 0,7,
    dérive très lente, décalage par graine), gain **0,50** en zone visible,
    1,3 avec seuil abaissé et bruit vivant en zone explorée hors vision, rien
    dans l'inexploré ; la grille du brouillard est lue seule, rien n'est
    révélé, aucune logique de visibilité ne change ; sans brouillard actif
    (éditeur, test de scénario), comme `on`. Rendue en **soft intersection** :
    aucun plan, chaque matériau calcule son propre voile selon sa hauteur
    au-dessus du sol (profil par couche), eau, lisières, décors, palissades et
    bâtiments compris ; les **unités** ne sont voilées que sur leurs 30
    premiers centimètres, à demi-force, torse et tête nets ;
  - **sources chaudes du camp du joueur** (`render/warmLights.ts`) : deux
    `PointLight` ambre (`0xffa040`, intensité 9, portée 7, décroissance
    quadratique, scintillement, sans ombre) posées au lancement de la run
    devant la porte de l'Hôtel de ville et sur un montant de la porte de
    palissade la plus proche du Héros ; indicateur : deux petits cônes de
    flamme additifs de la famille du feu de camp. Pas d'asset de torche ni de
    lanterne, pas de source devant l'Auberge (parking, `ROADMAP.md` §7). Les
    feux des camps neutres gardent leurs valeurs du 2026-11-02 ;
  - **lumière dans la brume** (`setMistLights`) : feux des camps et sources du
    camp alimentent le voile, **8 sources au plus** depuis le 2026-11-24 (G81 ;
    4 avant : feu et quatre portes n'y tenaient pas ensemble) (les plus proches du point
    visé), halo local (rayon 5 cases pour une source, 6 pour un feu,
    décroissance quadratique), teinte 0,8 et alpha +0,8 au cœur. Contrainte
    documentée : le système n'est pas prévu pour une `PointLight` par
    bâtiment (`DESIGN_DECISIONS.md` A5) ;
  - **débogage** : `?groundMist=off` (aucun voile), `on` (densité uniforme,
    sans lecture du brouillard), `strong` (limites). L'ombre de contact et les
    sources n'ont pas d'interrupteur. Ombres directionnelles inchangées (le
    réglage `shadow` du lab n'est pas retenu). Toujours aucun bloom ni
    post-traitement ;
- **Mist Clouds et repères gameplay depth-aware** (2026-11-08, Graphic Lab
  « Mist Clouds » clos, choix d'Antoine ; `DESIGN_DECISIONS.md` A6). Sans
  aucun paramètre d'URL, en plus de ce qui précède, le jeu rend :
  - **Mist Clouds en espace monde** (`render/mistClouds.ts`) : grandes nappes
    de brume aériennes, distinctes de la Ground Mist. Les deux systèmes ont
    des rôles séparés : la **Ground Mist** fait l'intégration basse (pieds des
    objets, fog exploré, ancrage) ; les **Mist Clouds** font les grandes
    masses aériennes, la profondeur, l'environnement, et sont la
    **représentation visuelle du brouillard de guerre**. Aucun mesh ni draw
    call dans le monde : **trois couches atmosphériques** horizontales
    épaisses (hauteurs 0,2 à 1,0, 0,8 à 1,9 et 1,5 à 2,8 unités au-dessus du
    sol ; alpha 0,75, 0,5 et **0,22** ; grande forme de 22, 30 et 40 cases ;
    bruit de valeur à 3 octaves, seuils 0,40 à 0,78 ; dérive lente et
    décalage propres à chaque couche) sont intersectées par la ligne de vue
    dans la passe plein écran du brouillard de guerre : la part de
    l'épaisseur située devant la surface rendue donne l'absorption (un pieu
    ou un tronc disparaît progressivement vers le bas, une cime ou un toit
    au-dessus de la couche reste net, aucune ligne de coupe), et la forme est
    lue à la position **monde** de la couche sur cette ligne de vue
    (parallaxe correcte quand la caméra tourne). Couleur `#b9cac6`, de la
    famille de la Ground Mist. Aucun relief interne, aucun plafond de
    couverture, aucune baisse globale de densité : une nappe dense peut
    volontairement voiler fortement une silhouette ; les informations
    gameplay prioritaires restent lisibles par les repères ci-dessous et les
    barres HTML. Aucune exception par type d'unité. Déterministe : décalage
    du bruit tiré de la graine de la carte ;
  - **trois niveaux pilotés par la grille du brouillard de guerre**
    (2026-11-08, lecture **clair, brume forte, noir**) : la densité des nappes
    suit l'état de la case du pixel dans la grille déjà résolue du brouillard,
    la même que l'assombrissement de la passe, aucune logique parallèle (ni
    centre de camp, ni liste d'unités, ni rayon esthétique) :
    - case **visible** par une source de vision alliée (Héros, Villageois,
      unités, bâtiments, Baliste, toute source future) : nappes **faibles**,
      **0,22** de REFERENCE, un peu d'humidité et quelques nappes fines,
      terrain, unités et bâtiments lisibles ; le cœur du village couvert par
      ses sources de vision reste clair ;
    - case **explorée hors vision** : nappes **fortes**, **1,0** de
      REFERENCE, la bande atmosphérique principale entre la vision réelle et
      le noir, assombrie avec le terrain qu'elle couvre (×0,55). Depuis le
      2026-11-20 (KI-84, rendu validé par Antoine) : la hauteur de la surface n'y compte
      plus (cimes d'arbres et plateaux voilés comme le sol bas, au lieu de
      percer les couches) et le bruit garde au moins 0,2 par couche
      (couverture d'environ 0,27 à 0,90, plus de grande ouverture presque
      transparente) ; bascule au rythme du fondu de l'assombrissement ;
    - case **jamais explorée** : le noir du brouillard reste souverain ; des
      nappes atténuées (couleur ×0,22) sont posées dessus comme matière
      atmosphérique, jamais plus présentes que la bande explorée, et la
      surface est ignorée (hauteur ramenée au sol) : ni silhouette, ni toit,
      ni relief ne module l'épaisseur, rien n'est deviné.
    Transitions (**lisière**, 2026-11-09, `render/fogEdge.ts`, réglages
    PROVISOIRES) : la densité est pilotée par la **distance signée à la
    lisière** portée par la grille, déplacée par le même bruit en espace
    monde, biaisé vers l'intérieur, que l'assombrissement (une seule
    frontière visuelle, continue et irrégulière, plus de marches de cases).
    La densité **visible** n'est atteinte qu'à **3,5 cases à l'intérieur**
    de la lisière déplacée (soit environ 4 à 6,5 cases à l'intérieur de la
    vraie frontière de vision) : un ennemi qui entre dans sa première case
    visible est affiché mais encore **enveloppé** par les nappes (densité
    lue au pied de la surface rendue, son corps compris : mesure à bruit
    plein, couverture 0,90 dans la première case visible comme en zone
    explorée, 0,22 sept cases plus loin) ; il se précise en avançant vers le
    village et se perd dans la nappe avant de quitter la vision en reculant.
    La réaction suit la grille image par image : une unité qui arrive dans
    une ancienne zone la dégage ; quand elle repart, la brume revient après le
    délai du mouvement du brouillard (2 s, puis 1,5 s) ;
  - **clairière des bâtiments construits** (2026-11-08, second facteur de
    densité ; `render/mistClearance.ts`) : nos bâtiments **construits**
    repoussent visuellement les nappes autour d'eux, jusqu'à un niveau sous
    celui d'une case visible : la zone bâtie paraît épargnée par la brume. Éligibles par propriété générique, aucune liste d'identifiants :
    tout bâtiment gameplay vivant du joueur dont le chantier est terminé
    (Hôtel de ville, Maisons, Auberge, bâtiments économiques et de
    production, Baliste, tout futur bâtiment du même système) ; **exclus** :
    segments et portes de palissade (les nappes viennent encore contre
    l'enceinte et derrière elle), chantiers, fantômes de placement, objets
    neutres. Force 1 jusqu'à 1,75 case de l'**empreinte réelle** (rectangle
    orienté, disque de collision pour la Baliste), fondu doux jusqu'à 0 à
    5,5 cases : un grand bâtiment influence naturellement plus loin qu'une
    Maison ; plusieurs bâtiments proches font une **union** (maximum), jamais
    une somme. Dans le shader, la densité d'une case connue est ramenée
    progressivement vers le niveau cible **0,08** (`CLEARANCE_LEVEL`,
    décision du 2026-11-08, `DESIGN_DECISIONS.md` A6) : une case **visible**
    passe de 0,22 à 0,08 au contact d'un bâtiment, une case **explorée hors
    vision** de 1,0 à 0,08 (elle reste assombrie par le vrai brouillard de
    guerre) ; en zone **inexplorée** le facteur est nul (rien n'est nettoyé
    ni révélé, noir souverain). Hiérarchie obtenue : cœur bâti très
    légèrement brumeux, zone visible non bâtie légèrement brumeuse, zone
    explorée hors vision fortement brumeuse, inconnu noir. Bordure ondulée
    par le bruit lent de la frontière du brouillard. Effet **esthétique
    seulement** : ni la vision gameplay, ni la grille du brouillard, ni
    l'exploration, ni la détection ne la lisent. Mesure à bruit forcé plein
    (couverture des nappes dans la cible demi-résolution, graine 12345) : au
    pied d'un bâtiment visible 0,10 contre 0,27 en zone visible non bâtie ;
    au pied d'une Maison explorée hors vision 0,125 contre 0,90 au loin et
    0,895 au pied d'un segment de palissade. Technique : une texture R8 en espace monde de 2 texels
    par case sur le rectangle de la grille du brouillard (288 × 288, 83 Ko
    pour une carte de 96 cases), recalculée seulement quand la liste des
    bâtiments éligibles change (signature des ids ; environ 0,2 ms pour le
    camp de départ, 2 ms pour 65 bâtiments), une lecture de texture et un
    bruit de plus par fragment demi-résolution, aucune boucle par bâtiment
    dans le shader ;
  - **air clair de l'enceinte du camp** (2026-11-28, troisième facteur,
    demande d'Antoine ; `DESIGN_DECISIONS.md` A6 et G84) : la densité est
    multipliée par la « brume admise » lue à la position de la surface vue
    (canal A de la carte de contact) : nulle dans l'enceinte du camp de
    départ et sa bande claire, retour progressif au-dehors (détail : §6
    quatervicies) ; sur le terrain connu seulement. La même valeur supprime
    la Ground Mist et la brume de distance dans l'enceinte. Depuis, la
    palissade du camp n'est plus voilée (le pied d'un segment mesuré à 0,895
    ci-dessus vaut 0) ;
  - **sources chaudes** : les deux sources officielles colorent légèrement
    les nappes (mêmes 4 sources que la Ground Mist, lecture seule ; au cœur
    d'une source : alpha +0,15, teinte chaude 0,85, luminance +0,45, portée
    verticale ; nulles en zone inexplorée). Elles ont maintenant de vrais
    supports (`render/fireProps.ts`, 2026-11-08) : un **feu de camp**
    low-poly devant l'Hôtel de ville (cercle de pierres, quatre bûches,
    braises, flammes ; diamètre environ 1 case, flammes à environ 0,9 ;
    position dérivée de l'orientation réelle du bâtiment : **x local +0,8,
    z local +3,0**, soit 1 case devant la façade, sous l'axe du clocher et à
    droite des marches, hors du socle (recentré le 2026-11-08 depuis
    x −1,9, jugé trop à gauche par Antoine) ; sa PointLight est ancrée sur le
    cœur des flammes) et une **torche** par montant de porte de palissade,
    fixée à la face **intérieure** du poteau, côté défendu, inclinée vers
    l'intérieur du camp (toute porte en porte deux, camp de départ comme
    porte construite). Flammes de la famille des feux de camps neutres,
    fusionnées en un mesh par foyer et animées dans le vertex shader
    (aucun travail CPU par torche). Budget de lumières : 1 PointLight pour le
    feu et un **réservoir de 4 PointLights** (2 avant le 2026-11-24, G81) partagées
    pour les portes, posées au centre de la paire de torches : d'abord les portes
    dont la lumière atteint le cadre (sphère de portée contre le champ de la
    caméra : une porte encore hors cadre est déjà éclairée quand elle entre), puis
    par distance au point visé ; une porte dont la lumière atteint le cadre ne la
    perd jamais au profit d'une autre ; nombre constant quel que soit le nombre de
    portes. Au-delà de quatre portes utiles à la fois (portes construites), les
    suivantes attendent qu'une lumière se libère (`KNOWN_ISSUES.md` KI-104). Feu et
    chaque porte vivante alimentent la brume et les nappes (8 sources au plus en
    shader depuis G81). Purement décoratifs : ni collision, ni
    interaction, ni effet sur le pathfinding ;
  - **calcul half-res** : les nappes sont évaluées dans une passe dédiée de la
    moitié de la taille (cible HalfFloat d'un quart de l'écran, un draw call
    et un programme de plus), puis recomposées par un suréchantillonnage
    bilinéaire pondéré par la similarité de profondeur, avec une évaluation
    exacte pleine résolution sur les seuls pixels de contour : aucune frange
    sur les cimes, les pieux et les silhouettes. Masse, distribution,
    silhouettes des bancs et intégration des objets identiques au calcul par
    pixel (écart moyen mesuré inférieur à 0,4 niveau, au scintillement des
    lumières près). Pas de quart de résolution ;
  - **performance** (sessions du 2026-11-08, 1600 × 900, RTX 2070 partagée
    avec une application tierce : valeurs absolues contaminées, mais
    comparaisons entrelacées cohérentes ; ce n'est pas un benchmark matériel
    universel) : calcul par pixel environ +1,8 à +2,2 ms GPU, half-res
    environ +0,2 à +0,6 ms selon la vue (lecture de la grille comprise), soit
    environ 75 à 80 % de moins ; les supports des sources chaudes ajoutent
    environ 15 draw calls et 1 100 triangles ;
  - **repères gameplay depth-aware** (`GAMEPLAY_OVERLAY_LAYER`,
    `render/fogOfWar.ts`) : plaque de placement, anneaux de sélection,
    anneau de dépôt des ressources, marqueurs de ralliement et, depuis le
    2026-11-20, **marqueur d'ordre de déplacement** (pulsation et pastilles
    d'un groupe, même aspect et même animation ; visible dans le gris et
    dans le noir ; sur une case jamais explorée, ni test de profondeur ni
    hauteur de son propre sol, pour ne rien montrer du relief caché ; les
    pastilles sont une grille autour du clic, aucun obstacle ni ennemi n'y
    entre) sont rendus
    **après** la composition brouillard + nappes (jamais voilés ni
    assombris) **mais** testés contre la DepthTexture de la scène déjà
    rendue (`makeOverlayDepthAware`) : un anneau derrière l'Hôtel de ville
    est masqué par le bâtiment. L'ancien comportement « rayons X » (repères
    visibles à travers les bâtiments) est corrigé. Biais de référence 0,01
    unité pour la plaque, l'anneau de dépôt et les marqueurs ; les **anneaux
    d'unité** n'en prennent qu'un dixième (0,001), car l'arc avant de
    l'anneau et les pieds de l'unité ne sont séparés que de quelques
    millimètres de profondeur : avec 0,01 entier les pieds ne le masquaient
    plus et l'anneau semblait peint devant les jambes (corrigé le
    2026-11-08 : l'anneau passe sous les pieds, le terrain reste derrière,
    un bâtiment devant le masque). Aucune passe, aucun draw call ni texture
    supplémentaire. Les **barres HTML** (vie, mana, files) ne sont pas
    concernées et peuvent toujours passer devant un bâtiment (KI-77,
    préexistant) ;
  - **flash de sélection** (2026-11-08) : à une vraie sélection du joueur
    (clic, Maj + clic, rectangle, double-clic, suivi du Héros, inspection
    d'un bâtiment ou d'un groupe de bâtiments), les anneaux concernés
    gonflent de 22 % puis reviennent en 240 ms, tous ensemble pour un
    groupe ; jamais en boucle, le simple maintien de la sélection ne pulse
    pas (`render/unitSelectionRing.ts`, `selectionPulseScale`) ;
  - **débogage** : `?mistClouds=off` (passe du brouillard strictement
    identique à celle d'avant les nappes), `subtle`, `strong` (limites) ;
    `?mistCloudsRes=full` (nappes calculées par pixel, comparaison) ;
    `?mistUnitMask=on` (masque local de densité autour des 12 unités visibles
    les plus proches du point visé, outil de comparaison non retenu) ;
    `?overlayDepth=off` (repères à travers les bâtiments, comparaison).
    Tests permanents : `tests/game/overlay-profondeur-jeu.cjs`,
    `mist-clouds-fog-jeu.cjs`, `selection-flash-jeu.cjs` ;
- **Direction graphique officielle par défaut** (2026-11-02, choix
  d'Antoine) : `look=stylized`, `groundLook=rich` (`meadow` depuis le
  2026-11-06), `surfaceBlend=organic`,
  `relief=hybrid`, `surfaceBorder=marquee`, sans aucun paramètre d'URL
  (`main.ts`, `OFFICIAL_LOOK`), en jeu comme dans l'éditeur, carte générée
  comprise (mêmes surfaces, frontières, eau, relief : aucun chemin propre à
  une arène). Chaque paramètre reste une surcharge de laboratoire :
  `?look=baseline&groundLook=baseline&surfaceBlend=irregular&relief=baseline&surfaceBorder=off`
  rend l'ancien rendu. `?hills=organic` reste expérimental, jamais par
  défaut. Fond noir (couleur de la brume en jeu depuis le 2026-11-06). Les
  « par défaut » des paragraphes suivants décrivent
  les valeurs d'avant cette date.
- **Rendu du terrain** (`render/terrainStylized.ts`, 2026-10-29) : par
  défaut `faceted-plus`, en jeu comme dans l'éditeur (arène du Mode survie
  comprise). Les bords libres (bord de carte, trous) reçoivent une bande
  irrégulière qui prolonge le dessus vers le vide (sa « lèvre »), et une
  falaise facettée ; les falaises intérieures sont subdivisées ; une vraie
  rupture de niveau intérieure (falaise d'au moins un niveau, comme dans
  une ancienne carte) reçoit une jupe facettée qui déborde de quelques
  centimètres au-dessus de la case basse ; les anneaux de pentes produits
  par la sculpture et les flancs de rampe restent fidèles. Témoins de
  comparaison : `?terrain=grid` (l'ancien rendu case par case, inchangé),
  `?terrain=faceted` (sans jupe) et `?terrain=faceted-plus-shadow` (même
  géométrie, le terrain projette ses ombres ; expérimental, jamais activé
  par défaut). (La piste `organic`, facettes sur les plats, a été retirée.)
  Purement visuel : carte, cases, relief logique, surfaces, pointage, règles
  de pose, grille, territoire et simulation sont identiques dans tous les
  modes.
- **Transitions entre surfaces** (`render/surfaceBlend.ts`, 2026-10-29) :
  par défaut `irregular`. À une frontière, la surface prioritaire (terre
  au-dessus des herbes, herbes travaillées au-dessus de l'herbe par défaut)
  déborde sur sa voisine avec un bord net, polygonal, de largeur variable
  (un chemin peint en 1×1 paraît large de 1,1 à 1,3 case) ; un coin
  rentrant (marche d'escalier, intérieur d'un virage) est arrondi. Le
  débord suit exactement le sol (pentes et coins compris), jamais
  par-dessus une falaise ; au bord de la carte et autour d'un trou, il
  continue sur la lèvre facettée de la case, jamais dans le vide ; le cœur
  des zones reste intact. Témoin : `?surfaceBlend=hard` (frontière case par
  case). (`feather`, bande de fondu, a été abandonné.) Tout se déduit de
  `surfaceCells` : rien de nouveau n'est enregistré, l'outil Surface est
  inchangé.
- **Lookdev** (`render/look.ts`, 2026-10-30) : par défaut
  `baseline`, le rendu actuel, sans aucun réglage. `?look=stylized` et
  `?look=stylized-strong` (par exemple
  `http://localhost:5173/?map=island&look=stylized`) changent seulement
  l'intensité des trois lumières (couleurs et directions inchangées),
  celle de l'image de fond (`stylized-strong` : plus un voile uni devant le
  fond, jamais devant le plateau) et la couleur des surfaces de l'arène
  ronde (herbe par défaut, classique, dense, terre battue) et des flancs.
  Mêmes textures, aucun shader ni tone mapping ; géométrie, cartes et jeu
  inchangés. Les autres textures du lot ne sont pas réglées. Purement
  visuel, éditeur compris. `stylized` est le preset de la combinaison de
  référence (voir Matière du sol) ; `baseline` et `stylized-strong` restent
  des témoins de debug.
- **Matière du sol** (`render/groundLook.ts`, 2026-10-30) : par
  défaut `baseline`, le rendu actuel, rien ne change. `?groundLook=macro` :
  les herbes et les terres prennent leur matière principale (herbe
  classique, terre battue) à la couleur moyenne de la surface peinte, et
  une variation de grande échelle (4 à 12 cases), calculée en coordonnées
  monde, les éclaircit, les assombrit, les réchauffe ou les sèche par larges
  zones douces (couleur de sommet : même point, même valeur, quels que
  soient la case, le morceau, la pente ou la lèvre). `?groundLook=layered`
  ajoute une seconde lecture de la même texture, tournée et plus grande
  (deux lectures de texture au lieu d'une), et de rares accents larges.
  Flancs, textures mixtes et terre en strates inchangés. Rien n'est
  enregistré dans la carte ; vaut aussi dans l'éditeur (en `macro` et
  `layered`, les vignettes de l'outil Surface montrent toujours les PNG
  d'origine).
  `?groundLook=living` (seconde passe, même jour) : `layered`, plus :
  - une seule herbe : herbe par défaut, classique, dense, prairie et herbes
    écartées sous la même texture et la même teinte (celle de l'herbe par
    défaut). Dense (plus sombre, plus riche) et prairie (plus claire, plus
    sèche) sont des états portés par les sommets, au contour doux et
    irrégulier ; plus aucune transition Irregular entre deux herbes. La
    terre par défaut est rendue comme la terre battue ;
  - de rares accents de 1,5 à 5 cases, calculés au pixel en coordonnées
    monde (plaque sèche, herbe plus claire, herbe usée ; terre tassée, plus
    claire, plus rouge). Ils couvrent environ 10 % de l'herbe, avec des
    zones calmes, et 20 % de la terre ;
  - une herbe un peu plus sèche, par endroits seulement, au bord des terres
    (chemins, cours).

  Mixtes et terre en strates gardent leur PNG. Dans l'éditeur, `living`
  propose une palette Surface simplifiée (Herbe, Herbe dense, Prairie
  claire, Terre battue), aux vignettes calculées depuis la matière rendue.
  Les autres surfaces restent valides dans les cartes : elles se chargent,
  se rendent et s'enregistrent telles quelles.

  **Direction retenue** (Antoine, 2026-10-30) : `living`. Combinaison de
  référence : `?look=stylized&groundLook=living` (par exemple
  `http://localhost:5173/?map=island&look=stylized&groundLook=living`),
  toujours par l'URL : le rendu sans paramètre n'a pas changé. Les autres
  valeurs restent comme témoins de debug. Aucun accent 3D n'est posé
  automatiquement (règle : `DESIGN_DECISIONS.md` E7) ; points parqués :
  `ROADMAP.md` §7.
- **Catalogue élargi, richesse et lisières** (2026-10-31, en comparaison) :
  - six surfaces nouvelles, peignables dans tous les modes (palette `living`
    comprise) : **Pavés**, **Sable**, **Sol rocheux**, **Sol volcanique**,
    **Lave**, **Eau** (`config/groundSurfaces.ts`, textures générées par
    `tools/ground-textures/generate.mjs`). Accordées au preset `stylized`.
    L'eau (reflets qui glissent) et la lave (croûte qui dérive, fissures
    incandescentes qui pulsent) sont animées. La lave ne bloque rien ;
    l'eau est infranchissable depuis le 2026-11-01 (ci-dessus) ;
  - `?groundLook=rich` : `living`, plus des plaques de matière à
    l'intérieur de chaque surface, au pixel, en coordonnées monde, jamais
    par case. Calibrage du 2026-10-31 (consolidation) : l'herbe et la terre
    alternent deux tons proches par grandes formes calmes d'environ 4 cases
    (herbe plus verte / plus olive, avec de rares zones plus claires ;
    terre tassée / sèche, avec de rares zones plus rouges) ; le sable aussi,
    plus doucement ; tons propres aux pavés, à la roche et au sol
    volcanique ; léger mouchetis ;
  - `?surfaceBlend=lisiere` : frontières organiques dans les deux sens,
    toujours nettes, avec une **lisière** selon les deux surfaces (herbe
    plus sèche au bord d'un chemin, plus grasse au bord de l'eau, roussie
    près de la lave ; terre tassée, bordure de pavés, sable mouillé, écume,
    croûte refroidie). Direction low-poly (consolidation) : les coins sont
    **biseautés** plutôt qu'arrondis (un angle reste un angle, une case
    isolée devient un octogone, un escalier une bande droite) ; un chemin
    en diagonale (cases qui se touchent par un coin) reste un tracé continu
    de largeur régulière ; la forme dépend des deux matières : rivages de
    l'eau et de la lave plus arrondis, sable plus doux, chemins et pierre
    plus nets. `?surfaceBlend=melange` : la même chose, plus de petits îlots
    épars des deux surfaces près de la frontière (suit les réglages de
    `lisiere`).
  - surfaces (consolidation) : pavés plus gros (environ 0,3 case) aux
    joints plus fins et moins contrastés ; sol rocheux en grandes masses
    aux fissures rares (plus de dallage), de la teinte des falaises
    `hybrid` ; sol volcanique moins sombre ; reflets de l'eau plus fins.
  - `?surfaceBlend=organic` (2026-10-31, en comparaison avec `lisiere`) :
    les mêmes frontières (mêmes formes), mais la lisière devient une
    **zone de transition par couple de matières**, en deux teintes douces :
    un **contact** étroit collé à la frontière et une **zone** plus large
    (jusqu'à environ 0,6 case), de profondeur et de force irrégulières (par
    taches). Herbe moins verte, plus terreuse au bord d'un chemin, chemin
    plus sombre et tassé à son bord ; pavés salis de terre au bord ; herbe
    poussiéreuse près du sable, sable un peu plus sombre face à l'herbe ;
    herbe plus grasse, terre boueuse et sable mouillé au bord de l'eau, eau
    plus claire au bord (avec l'écume) ; sol brûlé autour de la lave, sol
    volcanique plus chaud à son contact ; un peu de mousse au bord de la
    roche. Jamais de contour noir ni de trait.
  - `&surfaceBorder=subtile` et `&surfaceBorder=marquee` (2026-10-31, en
    comparaison, avec `?surfaceBlend=organic` seulement ; `off` par
    défaut) : **bordure de contact** qui rend les limites plus lisibles,
    sans trait. Une bande douce, mesurée depuis la frontière visible
    (environ 0,2 case en `subtile`, 0,32 case en `marquee`), pleine au bord
    et fondue vers l'intérieur ; le centre des surfaces ne change pas.
    Herbe plus sombre près de toute autre matière (le chemin, la roche, la
    berge s'y posent), sable un peu plus chaud au bord, liseré clair de
    l'eau, croûte plus sombre de la lave, roche à peine. Une teinte par
    matière (pas par couple). Même nombre de draw calls et de programmes ;
    quelques triangles de plus (moins de 1 % sur l'île, 2 % sur la vitrine)
    et une construction du sol plus longue (environ 25 %).
  - `?groundLook=organic` (2026-10-31, en comparaison avec `rich`) : `rich`,
    l'herbe un peu plus variée (vert plus franc, olive plus chaud, ton rare
    terreux au lieu de clair) ; le reste identique.
  Les dessus restent le sol logique ; carte, relief, trajets, pose et
  simulation inchangés ; rien de nouveau n'est enregistré (les surfaces
  nouvelles s'écrivent dans `surfaceCells` avec leur identifiant). Le rendu
  sans paramètre n'a pas changé à cette date. Ces propositions sont
  tranchées depuis : `surfaceBlend=organic` et `surfaceBorder=marquee` sont
  le rendu par défaut (2026-11-02), `groundLook=meadow` a remplacé `rich`
  (2026-11-06) ; `lisiere`, `melange`, `rich` et `organic` (matière du sol)
  ne sont plus des options ouvertes et restent des témoins historiques et de
  débogage.
- **Habillage du relief** (`render/reliefLook.ts`, 2026-10-31, en
  comparaison) : par défaut `baseline`, le rendu actuel, rien ne change.
  Trois variantes du rendu `faceted-plus`, par exemple
  `http://localhost:5173/?map=island&look=stylized&groundLook=living&relief=massif` :
  - `?relief=roche` : falaises, bords d'île et trous en roche low-poly
    (facettes à plat, couleur par facette, gris chaud proche des rochers
    KayKit, terre sous la crête, pied plus sombre) ; bande d'herbe qui
    déborde sous la crête, crête légèrement arrondie ; bords d'île plus
    profonds (environ 0,85 case sous le sol) au pied irrégulier ; ombre de
    contact au pied des falaises ; collines à l'ombrage à moitié lissé
    (arêtes de pente adoucies, facettes encore lisibles) ;
  - `?relief=massif` : la même roche, plus massive (bords d'île profonds
    d'environ 1,55 case qui se resserrent vers le bas, strates) ; collines
    à l'ombrage lissé (les anneaux de pente ne se lisent presque plus),
    creux plus sombres et bosses plus claires ; le relief projette ses
    ombres ;
  - `?relief=hybrid` : `massif` (collines, ombrage, roche, falaises
    intérieures, ombres), mais des bords d'île et de trous de la
    profondeur de `roche` (environ 0,85 case), au pied irrégulier et à la
    base un peu resserrée.

  `&reliefShadows=off` (ou `on`) force les ombres du relief de la variante,
  sans autre différence (comparaison). Les dessus restent exactement le sol
  logique (mêmes triangles : unités, grille, pose et pointage inchangés) ;
  seuls l'ombrage des dessus et les parois changent. Carte, relief,
  collisions, trajets et simulation inchangés ; rien n'est enregistré. Vaut
  aussi dans l'éditeur. Les trois variantes corrigent les faces de raccord
  sombres (KI-28).
- **Sol de l'éditeur en morceaux** (`render/terrainChunks.ts`) : découpé en
  carrés de 16 × 16 cases ; un coup de pinceau Surface (ou son annulation)
  ne reconstruit que les morceaux qui contiennent une case repeinte ou une
  voisine (à deux cases en `?groundLook=living`). Depuis le 2026-10-31
  (consolidation) : une sculpture ne reconstruit que les morceaux à moins
  de 4 cases d'une case dont le relief a changé (une modification de forme
  reconstruit toujours tout) ; dans un morceau reconstruit, une case dont
  les surfaces voisines n'ont pas changé rejoue ses transitions déjà
  calculées ; l'ombrage du relief est partagé par tous les morceaux. Même
  sol, triangle pour triangle, que le plateau d'un seul tenant du jeu.

## 12. Talents

Sources : `data/talents.ts`, `run/metaProgress.ts` (`canUnlockTalent`,
`resetTalentPoints`, `REMOVED_TALENT_REFUNDS`, `stripRemovedTalents`).

**Cinq talents** restent actifs depuis le 2026-11-04 (passe de
modernisation 1 ; neuf avant). L'architecture de l'arbre (racine, paliers,
prérequis, exclusivités, branches `economie` / `precision` / `armee`) est
conservée pour la suite (`ROADMAP.md` L2). Il n'y a pas encore d'arbre
propre au Paladin.

- **Racine** : **Or de départ** (coût 1, +5 or de départ). Il doit être
  débloqué avant tout autre talent.

Palier I (coût 1 chacun, débloquables indépendamment les uns des autres) :

| Branche | Talent | Effet |
|---|---|---|
| Armée | Réflexes de vétéran | +30 % de chance d'esquive pour les Hommes d'armes du joueur |

Palier II : aucun talent depuis le 2026-12-01 (« Mitraillette », sous « Tir rapide », retiré avec lui ;
la branche Précision est vide et ignorée).

- **Talents retirés**, remboursés au chargement d'une ancienne sauvegarde
  (`REMOVED_TALENT_REFUNDS`, appliqué par `stripRemovedTalents` dans
  `loadMetaProgress`) : « Le temps, c'est de l'argent » (2 points),
  « Maître de la forge » (2), et depuis le 2026-11-04 « Aux petits
  oignons » (1), « Blizzard » (1), « Soins excédentaires » (2) et
  « Recyclage » (2), qui dépendaient des parchemins de bataille ou de la
  revente d'unités (§8, §9), et depuis le 2026-11-23 « Butin de guerre » (1 ; G70, §6 vicies : sans effet depuis
  G69 ; la branche Économie n'a plus de talent). Les autres talents sont conservés.
- **Exclusivité** : une exclusivité existe entre talents qui partagent le
  même prérequis ; aucun talent actuel n'est concerné.
- **Réinitialisation** : « Réinitialiser les talents » rembourse tous les
  points dépensés.

## 13. Méta-progression : points de talent

Source : `run/metaProgress.ts`.

Points de talent (chaque source est accordée une seule fois par sauvegarde) :

- **+1** à la toute première fin de run de la sauvegarde. Il s'agit d'une
  défaite : un abandon ne compte pas.
- **+1** la première fois que la vague 4 est gagnée (`TALENT_POINT_WAVES`).
- **+1** la première fois que chacune des vagues 6, 8, 10, 12… est gagnée
  (`TALENT_POINT_RECURRING_START`, `TALENT_POINT_RECURRING_INTERVAL`).

Autres éléments :

- **Record** : le plus haut numéro de vague atteint est conservé et affiché.

## 14. Technologies et améliorations de run (Forge, producteurs, Baliste)

Sources : `data/technologies.ts`, `data/unitBonus.ts`, `data/buildings.ts`
(`upgradeScope`, `rosterBonusPerLevel`), `data/ballistaUpgrade.ts`,
`run/runUpgrades.ts` (`RunUpgradeLevels`), `run/technologies.ts`,
`run/buildingUpgrades.ts`, `run/playerUnitStats.ts`,
`run/productionOrders.ts`, `run/ballistaUpgradeEffects.ts`,
`run/entityInfo.ts`, `sim/world.ts` (`applyUnitStats`,
`applyBuildingStats`), `main.ts` (`realtimeBuildingAction`,
`handleProductionUpgrades`).

Modèle du 2026-11-05 (passe de modernisation 2, `DESIGN_DECISIONS.md` G41),
valeurs **PROVISOIRES** :

- **Direction** : Forge = technologies militaires **globales** ;
  améliorations propres à une unité = son **bâtiment producteur** ; Héros =
  progression séparée (niveau, équipement) ; toutes les recherches se
  déroulent **en temps réel**, par la file du bâtiment, sans écran modal.
- **État de run** : tout vit dans `RunState.upgrades` (id → niveau, remis à
  `{}` à chaque nouvelle run, jamais sauvegardé) : `ballista` (niveaux
  répétés), les technologies (`forge_weapons`, `forge_armor`,
  `barracks_training` : 1 = acquise ; un palier II/III serait un niveau de
  plus, non implémenté), les niveaux des producteurs à portée « run »
  (`barracks`, `archery`, `shrine`, `stables`), et depuis le 2026-11-29 les
  rangs de la Scierie et du Camp de mineur (`sawmill`, `miner_camp`, N1 → N10,
  bonus de dépôt, §6 undecies), et depuis le 2026-11-29 celui de la Forge (`forge`, N1 → N10, vitesse des
  améliorations et des recherches). Une technologie acquise
  reste acquise pour la run même si tous ses sites sont détruits ; deux
  Forges partagent la même recherche (la seconde affiche « Terminé »).
- **File unique** : une recherche est une commande `research` de la file
  du bâtiment (`Entity.productionOrders`), comme une unité ou une
  amélioration, dans l'ordre des clics (Forge : Armes puis Armures ;
  Sanctuaire : Mage, Niv. 2, Mage…), au plus `PRODUCTION_QUEUE_MAX` ;
  payée à la commande (or **et** stock), annulable (tout rendu) ; une file
  perdue avec son bâtiment n'est pas remboursée. Une même technologie ne
  peut être en recherche qu'une fois à la fois.
- **Fiche** (pas de gros écran) : une ligne par technologie du site —
  « Rechercher : Nom — coût · durée » (désactivé : or ou stock insuffisant,
  file pleine), « En recherche », « Requiert Niv. 2 », « Terminé — effet ».
- **Vitesse de la Forge** (2026-11-29, décision d'Antoine ; `run/orderSpeed.ts`, `BuildingDef.orderSpeedPerLevel`) :
  chaque rang de la Forge après le N1 ajoute 35 % de la vitesse de base aux montées de rang des bâtiments (fiche de
  n'importe quel bâtiment, Tour et Baliste comprises) et à toutes les recherches (Forge, Caserne, recherche de la
  ville) : vitesse = 1 + 0,35 × (rang − 1), durée = durée de base / vitesse. Armes forgées : 30 s, 22,22 s au N2 ;
  Pieux défensifs : 60 s, 14,46 s au N10 ; montée de rang : 20 s, 14,81 s au N2. Une seule fois, quel que soit le
  nombre de Forges ; rang gardé si toutes les Forges disparaissent. La durée est **fixée à la commande** : un rang
  qui se termine vaut pour les commandes passées ensuite ; une commande déjà en file garde la sienne (choix
  d'essai, point ouvert, KI-134). Les fiches affichent la durée réelle au centième (« · 22,22 s »). La
  production des unités n'est pas accélérée.
- **Technologies** (`data/technologies.ts`) :

| Technologie | Site | Coût | Durée | Effet |
|---|---|---|---|---|
| Armes forgées I | Forge | 20 or, 20 bois, 10 pierre (G45) | 30 s | unités militaires : +10 % dégâts d'attaque |
| Armures forgées I | Forge | 20 or, 10 bois, 20 pierre (G45) | 30 s | unités militaires : +10 % PV max |
| Entraînement des hommes d’armes | Caserne Niv. 2 | 7 or, 10 bois, 5 pierre (G45) | 20 s | Hommes d'armes : +70 PV, +8 dégâts (l'ancien niveau de Forge ; +3 et +1 avant G65) |

- **Unités militaires** (`isMilitaryUnit`, `data/units.ts`) : toute unité
  de combat recrutable — Piquier, Homme d'armes, Archer, Mage, Oracle,
  Vengeur, Cavalier, Sentinelle si elle est un jour produite ; jamais le
  Héros, le Villageois ni une unité neutre. Règle dérivée de la définition
  (`hero`, `worker`, `neutral`), pas une liste.
- **Niveaux de producteurs** (§6) : Camp d'archerie Niv. 2 → Archers +50 PV,
  +8 dégâts ; Sanctuaire Niv. 2 → Mages +70 PV, +14 Boule de feu ; Caserne Niv. 2 → Homme d'armes et sa
  technologie. L'Écurie n'a plus de bonus de roster depuis le 2026-11-29 (Cavaliers +120 PV, +5 % vitesse
  avant) : son rang accélère toutes les unités (ci-dessous).
- **Vitesse de l'Écurie** (2026-11-29, décision d'Antoine ; `run/moveSpeedBonus.ts`,
  `BuildingDef.moveSpeedPerLevel`) : chaque rang de l'Écurie après le N1 ajoute 5 % de la vitesse de
  déplacement de base à **toutes les unités mobiles du joueur**, présentes et futures (Villageois, Paladin,
  Cavaliers et autres) : facteur propre = 1 + 0,05 × (rang − 1) — ×1,00 au N1, ×1,05 au N2, ×1,45 au N10 —,
  appliqué une fois à la vitesse finale (base, niveau et équipement du Héros compris), avant le ×1,4 global.
  Une seule fois quel que soit le nombre d'Écuries ; effet à la fin de l'amélioration du rang ; rang gardé sans
  Écurie (règle commune des rangs). Seule la marche change (trajets de récolte compris) : durées de récolte,
  d'attaque et de recrutement intactes ; jamais les ennemis. Unités ordinaires : `computePlayerUnitStats`,
  rétroactif (`refreshPlayerUnitStats`) ; Héros : facteur déjà résolu donné à la simulation
  (`World.setHeroMoveSpeedFactor`, `HeroState.moveSpeedFactor`), appliqué par `refreshHeroStats` à chaque
  recalcul (niveau, équipement), jamais cumulé. Le cycle de marche des modèles n'est pas accéléré avec.
- **Rangs de tous les bâtiments** (2026-11-30, décisions d'Antoine) : en survie normale, la fiche de chaque bâtiment
  du jeu propose son amélioration. La Maison, l'Hôtel de ville, l'Auberge, la palissade et sa porte ont désormais
  un rang N1 → N10 partagé par tous leurs exemplaires et montré par leur modèle (la porte suit le rang de la
  palissade : `BuildingDef.upgradeRankOf`, un seul rang pour toutes les pièces de mur, acheté depuis n'importe
  laquelle, `buildingRankId`). Tarifs PROVISOIRES du matin, rang r, 20 s de base (remplacés le même jour par le barème
  des rangs, ci-dessous) :
  - Maison : 10 × (r − 1) or + 20 × (r − 1) bois ; +1 place par Maison bâtie et par rang (N2 : 6, N10 : 14 ;
    `populationPerLevel`, valeurs résolues données à la simulation : `World.setPopulationBonuses`) ;
  - Hôtel de ville : 10 × (r − 1) or + 20 × (r − 1) pierre ; +10 % de vitesse de recrutement des Villageois et
    +10 % de vitesse du geste de récolte des Villageois par rang (pas le Héros, pas la marche ;
    `World.setWorkerHarvestSpeedFactor`). Distinct du niveau de la ville (expérience) ;
  - Auberge : 10 × (r − 1) or + 30 × (r − 1) nourriture ; +20 % de vitesse de recrutement de toutes les unités
    par rang, Héros compris ;
  - palissade et porte : 10 × (r − 1) or + 20 × (r − 1) bois.
  **Tous les bâtiments à rang** (portée `run`, pièces de mur comprises) gagnent **+15 % de PV par rang**
  (`BUILDING_RANK_HP_PERCENT`, `buildingRankHpFactor` : ×1,15 au N2, ×2,35 au N10 ; Caserne, Camp d'archerie et
  Sanctuaire au N2 compris) ; la Tour garde son niveau propre (+120 PV, +15 dégâts) et la Baliste sa règle. Pièces
  de mur : PV selon leur longueur, facteur résolu donné à la simulation (`World.setWallHpFactor`), PV manquants
  gardés. **Recrutement** : les vitesses s'additionnent sur la base (Villageois avec l'Hôtel de ville N2 et
  l'Auberge N2 : 8 s / 1,3 = 6,15 s), durée fixée à la commande (`run/orderSpeed.ts`, `recruitSeconds`) et affichée
  au centième sur le bouton. Fiche : deux sections, « Amélioration du bâtiment » (rang, Baliste) et
  « Recherches » (technologies, Pieux défensifs) ; en file : « Amélioration du bâtiment — Niv. N ». PV max affichés
  au même arrondi que les PV actuels (une pièce de mur affichait « 738 / 737.5 »). La Caserne, le Camp d'archerie
  et le Sanctuaire (École de magie) sont restés plafonnés au N2 jusqu'au 2026-12-05 ; depuis, **rangs N1 à N10**
  (décision d'Antoine, avec la production passive, §6 sexies) au barème des rangs : N3 à N10 ajoutent la production
  passive et les +15 % de PV du rang ; le bonus des Archers (+50 PV, +8 dégâts) et des Mages (+70 PV, +14) reste
  celui du N2 (`BuildingDef.rosterBonusMaxLevel`).
- **Barème des rangs et niveau de ville** (2026-11-30, décisions d'Antoine : « une amélioration ça se mérite ») :
  chaque rang de bâtiment coûte une ressource **principale** et une **seconde** ; N2 : 100 + 80, puis +120 et +40 par
  rang (N3 : 220 + 120 ; N10 : 1 060 + 400 ; du N2 au N10 : 5 220 + 2 160). **Premiers rangs à moitié prix depuis le
  2026-12-05** (décision d'Antoine, `RANK_COST_EARLY_FACTORS`, `rankLadderCost`) : N2 50 + 40, N3 110 + 60, N4 et
  au-delà inchangés (du N2 au N10 : 5 060 + 2 060), pour tous les bâtiments du barème et la Baliste. Maison, Scierie, palissade et porte :
  bois + or ; Forge, Camp de mineur, Hôtel de ville : pierre + or ; Caserne, Camp d'archerie, Sanctuaire, Écurie,
  Auberge : bois + pierre, plus de nourriture ni d'or (`BuildingDef.upgradeCostLadder`, `rankCostLadder`,
  `RANK_COST_PRIMARY` et `RANK_COST_SECONDARY`, PROVISOIRES). **Niveau de ville requis** : le rang N demande la ville au
  niveau N (N2 : niveau 2, 50 XP ; N10 : niveau 10, 2 250 XP ; `upgradeRequiredTownLevel`) ; bouton visible, grisé,
  « Requiert le niveau N de la ville » ; la commande est refusée sans rien prélever. L'XP de la ville vient
  des ennemis tués et, depuis la passe suivante du 2026-11-30, des dépôts des Villageois (1 XP par 10 ressources) :
  le N2 (50 XP) devient possible avant les premiers combats. La Mine et la
  Baliste gardent leurs prix et ne demandent aucun niveau de ville ; la Tour (niveau propre ce soir-là) suit le
  barème en pierre + or depuis la passe suivante du 2026-11-30 (« Tir de la Tour »). Les recherches ne changent
  pas (Entraînement des hommes d'armes : 40 nourriture + 10 bois + 5 pierre + 7 or).
- **Hôtel de ville au niveau de la ville** (2026-12-04, décision d'Antoine : « le niveau de ville fait augmenter
  naturellement notre hôtel de ville », pour voir le niveau de la ville sur le bâtiment) : l'Hôtel de ville est la
  **seule exception** aux rangs achetés. Sa fiche n'a plus de bouton « Améliorer » ; son rang est le niveau de la ville
  (N1 au niveau 1, N3 au niveau 3…), jusqu'au N10 (la ville s'arrête au niveau 10 depuis le 2026-12-05 ; elle montait
  jusqu'au niveau 100 avant), gratuit et immédiat, jamais
  en baisse (`BuildingDef.rankFollowsTownLevel`, `syncTownLevelRanks` après chaque pas). Mêmes effets qu'un rang
  acheté : +15 % de PV par rang (PV manquants gardés), recrutement et récolte des Villageois +10 % par rang, modèle du
  rang. Fiche : le rang suivant et « Automatique : au niveau N de la ville », puis « Niveau maximum » au N10 ; la
  commande d'amélioration est refusée. Son barème (pierre + or) n'est plus payé nulle part, gardé dans les données
  (KI-153). Les autres bâtiments gardent leur bouton et le niveau de ville requis.
- **Une seule hiérarchie de stats** (`run/playerUnitStats.ts`,
  `computePlayerUnitStats`) : base `UnitDef` + talents + bonus du
  producteur × son niveau + technologies acquises ; bonus fixes d'abord,
  puis pourcentages cumulés ; l'attaque principale est `damage` ou la
  Boule de feu (`abilityDamageBonus`). Le coût de recrutement n'en dépend
  jamais.
- **Rétroactivité** : à la fin d'une recherche ou d'un niveau de producteur,
  les unités **présentes** reçoivent leurs nouvelles stats avec les PV
  actuels à la **même fraction** (10 / 20 → 11 / 22, `World.applyUnitStats`,
  comme l'équipement du Héros) ; les unités **futures** apparaissent avec.
  Les bâtiments gardent la convention « même écart » (PV manquants
  inchangés).
- **Baliste** : son amélioration se commande depuis **sa propre fiche**
  (« Améliorer Niv. N+1 — pierre, or · 20 s »), par sa file, plus depuis la
  Forge. Depuis le 2026-11-30, ce sont ses **rangs N1 → N10** (décisions d'Antoine, valeurs provisoires) : prix du
  barème des rangs en pierre + or (N2 : 100 pierre + 80 or ; N10 : 1 060 + 400), le rang N demande la ville au
  niveau N (bouton grisé, niveau en note), +10 % de dégâts du carreau, +15 % de PV et +0,05 s d'étourdissement par
  rang (N10 : 114 dégâts depuis le tir brutal du 2026-12-01, 1 410 PV, 0,95 s) ; le rang ne touche plus la cadence.
  Commun à toutes les Balistes : une seule amélioration à la fois, PV de toutes mis à jour. Au N10, la fiche affiche « Niveau maximum atteint », sans
  bouton, et la file refuse toute commande de plus. Le **modèle suit le rang** (pilotis au N1, tour couronnée au
  N10) ; l'engin, le départ du trait, la barre de vie et la fumée de dégâts suivent sa hauteur ; la vignette de la
  fiche montre le rang. Avant : +240 PV et +20 % de cadence par niveau, +12 dégâts tous les 3 niveaux, prix
  1 / 2 / 4 / 8 or, plafond Niv. 5 (KI-147).
- **Retiré** : l'écran de la Forge (`unitUpgradeShop`, jeu figé), les
  niveaux de production par unité (`data/unitUpgrades.ts`,
  `OwnedUnit.productionLevel`, surcoût de recrutement), la Pioche de
  prospecteur. `Entity.level` des unités du joueur reste 1 (donnée sans
  effet, §6 septies).

## 15. Sauvegarde : ce qui persiste

Sources : `run/metaProgress.ts`, `run/userSettings.ts`.

**Persistant** (dans le navigateur, `localStorage`) :

- points de talent et talents débloqués ;
- record de vague ;
- paliers de points de talent déjà accordés ;
- réglages (clé séparée).

**Non persistant** : toute la run en cours (or, bois et pierre, armée,
XP, niveau, morts et sac du Héros, inventaire, bâtiments, leurs niveaux et
l'avancement des chantiers, technologies et niveaux de run, vague, graine
et état de la carte, tas entamés, exploration du brouillard).
Quitter ou recharger la page la fait perdre.

Une ancienne sauvegarde contenant des Runes (`upgradeRunes`), des niveaux
d'amélioration permanents (`unitUpgrades`) ou les déblocages par victoire
(`defeatedEnemyUnitIds`, `unlockedUnits`, retirés le 2026-11-05) se charge
normalement : ces clés sont ignorées, puis disparaissent à la sauvegarde
suivante.

**« Effacer la sauvegarde »** (menu principal) remet toute la
méta-progression à zéro, après confirmation. Les réglages sont conservés.

## 16. Éditeur de maps

Accessible depuis le menu principal ; le détail d'usage est dans
`EDITOR.md`. **2026-11-04, suite** (G38) : le **Départ Survie** porte le
camp de départ (preset `basic-camp`) : camp dérivé affiché dans l'éditeur
(gisements et bosquet garantis compris depuis le 2026-11-05 : deux rochers
et sept arbres qui
suivent le Départ, jamais sauvegardés ; Hôtel de ville sur le Départ, Baliste dans le noyau
depuis G50 ; enceinte de rayon 15, zone réservée
17, camp neutre à 21 cases au moins ; avertissement si aucun gisement d'or
n'est visible hors de l'enceinte), emprise complète validée (eau,
relief, arbres, gisements, objets, camps neutres), porte orientée
automatiquement, aperçu de l'emprise au
déplacement, clic sur une pièce du camp = Départ sélectionné ; « Tester le
scénario » crée le même camp qu'en run. **2026-11-04** (`EDITOR.md` §1 bis, `DESIGN_DECISIONS.md`
G34) : l'éditeur est un vrai outil de création de cartes de Survie
(authored, procédurale ou hybride). **Camps authorables** : « Petit camp »
et « Grand camp » du groupe Survie (mêmes rosters qu'en jeu), objets
sémantiques (type, centre, niveau, orientation) dont coffre, gardes, feu,
tente, bannières, caisses et barils sont dérivés par une fonction commune
au générateur, à l'éditeur et au jeu (`data/campLayout.ts`) ; sélection
par n'importe quelle pièce, déplacement d'un bloc au clic au sol
(validé : clairière plate, hors eau, sans obstacle ni gisement, loin des
camps et du Départ, abords ouverts), suppression entière et Ctrl+Z, **niveau**
modifiable dans la fiche (les gardes le prennent). **Départ Survie** : outil
qui pose la Baliste principale (un seul, remplace l'ancien, marqueur bleu) ;
la carte vierge n'en a plus, « Tester le scénario » l'exige. **Validation**
(erreurs bloquantes, avertissements) et panneau d'informations vivant.
Format de carte : camps sémantiques (anciens fichiers convertis). « Tester
le scénario » : Héros à côté du Départ, camps au niveau authored, fin
seulement par la défaite ou Échap. **2026-11-03** (`EDITOR.md` §1 bis) : **Générer** une carte
procédurale (vrai générateur de la Survie, champ Graine, Nouvelle graine,
panneau d'informations), **Vue globale**, camps / barils (petits tas jusqu'au 2026-11-23, G69)
affichés, sélectionnables, supprimables et enregistrés (tas et barils
posables), `survivalRules` et `generator` conservés ; le chargement garde
désormais camps, tas, barils, règles et graine ; « Tester le scénario »
crée les camps et les barils de la carte (avant : ignorés). 2026-11-01 (suite) : section **Neutres** du bestiaire (cinq
unités posables, toujours du camp Neutre), outils **Monter une case**,
**Descendre une case** et **Pente** restaurés, murailles d'une case (Wall V1,
supprimé le 2026-11-02).
2026-11-01 : pinceau **Forêt** (et gomme à arbres),
section **Eau** de l'outil Surface, bestiaire en deux sections (Humains ;
Barbares — aperçu, cinq fiches non posables). Une run ne charge aucune carte enregistrée depuis l'éditeur :
ces cartes servent à « Tester le scénario ». L'arène du Mode survie est une
carte exportée de l'éditeur puis intégrée au code (§11).

- **Relief** : catégorie « Relief » réduite à deux pinceaux continus,
  **+1 Surélever** et **−1 Abaisser**, taille **1×1** (une case) ou **4×4**
  (cœur 2 × 2) ; une couche par trait, niveaux 0 à 3, réversibles (−1 sur
  un +1 redonne le terrain exact, +1 ×3 puis −1 ×3 aussi) ; un sommet 3
  sur du 0 reçoit trois anneaux de pentes (2 → 3, 1 → 2, 0 → 1) ; plateaux,
  pentes, coins extérieurs et intérieurs automatiques, butte comme creux ;
  liaisons diagonales comblées et signalées en orange ; le pinceau peut
  dépasser de la carte ou chevaucher un trou (seules les cases de terrain
  s'appliquent ; un relief collé au bord ou à un trou s'arrête sur une face
  verticale) ; le pinceau suit le curseur dans le vide (plan de travail à
  la hauteur des cases voisines) : un trait peut commencer
  hors carte, contourner un coin ou traverser un trou ; un trait resté dans
  le vide ne fait rien (aucune entrée d'historique) ; tampon refusé
  seulement si une case à changer est occupée. Les outils manuels Pente,
  Coin extérieur et Coin intérieur ont été retirés (2026-10-29) : pentes et
  coins viennent uniquement de la sculpture ; les formes restent dans le
  moteur et les anciennes cartes qui en contiennent se chargent à
  l'identique. Une case portant un bâtiment, la
  Baliste, un obstacle / structure ou une unité ne change pas d'altitude ; un décor ne
  verrouille rien et suit la nouvelle surface ; enregistré dans la carte
  (`elevationCells`), annulable, testé par « Tester le scénario ». Détail :
  `EDITOR.md` §3.

- **Décors et obstacles** : tout le catalogue « Décors » (arbres, rochers,
  végétation, relief et forêts, structures décoratives, militaire,
  accessoires…) est purement visuel et traversable ; seule la rubrique
  « Obstacles / structures » (angles de muraille décoratifs, clôtures)
  bloque. Exception (2026-11-02) : dans « Tester le scénario » comme en
  jeu, la case d'un **arbre** (arbre, arbre isolé, bosquet : toutes ses
  cases) bloque le passage des unités terrestres. La hauteur d'un décor dérive du relief (pente comprise, sans
  inclinaison), jamais enregistrée.

- **Aspect des décors** : un même décor a le même aspect (orientation,
  forme des rochers, hauteur des arbres) dans l'éditeur, dans « Tester le
  scénario », dans le Mode survie et d'une session à l'autre. Sans
  `rotationY`, son orientation dépend de sa position ; une `rotationY`
  explicite reste prioritaire.

- **Interface** : barre du haut (Retour au menu, Nouvelle carte, Enregistrer,
  Charger, Tester le scénario, nom de la carte et indicateur « non
  enregistré »), colonne de gauche (Sélection, Carte, Territoire, Unités,
  catalogue des décors avec recherche), panneau de propriétés à droite,
  ligne d'état en bas. Les deux panneaux latéraux se replient ; la caméra
  cadre le plateau dans l'espace libre restant.
- **Territoire** : peint case par case (Joueur, Ennemi, Neutre) et
  enregistré dans la carte. Une carte qui n'en définit pas utilise le repli
  historique, matérialisé seulement au premier coup de pinceau.
- **État non enregistré** : comparaison avec le dernier export enregistré ;
  confirmation avant Retour au menu, Charger et Nouvelle carte ;
  avertissement du navigateur à la fermeture de l'onglet.
- **Historique** : annuler / rétablir couvre toutes les modifications de la
  carte (poses, suppressions, déplacements, rotations, Baliste, cases,
  territoire, Taille).

- **Décors** : rochers, arbres, props et bâtiments décoratifs, en placement
  libre (position et rotation). Le **centre** d'un décor doit tomber sur une
  case existante, à la pose comme au déplacement : jamais au-dessus d'un
  trou ni hors du plateau (`KNOWN_ISSUES.md`, KI-20, pour les grosses
  emprises).
- **Unités** : du bestiaire, alignées sur la grille. Leur camp est celui du
  territoire de la case où elles sont posées ; une case neutre est
  interdite.
  - **Sélection** : mêmes gestes qu'en préparation et en bataille (clic,
    Maj + clic, rectangle), pour les deux camps. Le double-clic prend les
    unités visibles du même type et du même camp. Décors et Baliste restent
    des sélections distinctes, jamais mélangées aux unités.
  - **Déplacement** : même aperçu et même calcul qu'en préparation.
    - Un déplacement réussi vide la sélection et masque l'aperçu ; un
      refus conserve la sélection et l'aperçu.
    - Deux unités ne peuvent plus finir sur la même case.
    - Un déplacement de groupe est **une seule entrée** d'annuler /
      rétablir, qui restaure positions et camps.
    - Le camp est recalculé à l'arrivée selon le territoire : une unité
      amenée en territoire adverse change de camp. Une unité déjà posée garde
      son camp tant qu'elle n'est pas déplacée.
- **Terrain** : ajout et suppression de cellules au pinceau (clic maintenu
  et glisser ; un trait = une seule entrée d'annuler / rétablir, territoire
  des cases supprimées compris), taille du plateau modifiable. Une case ne
  peut pas être supprimée sous une unité, sous la Baliste, ni sous le centre
  d'un décor (props compris).
- **Baliste** : sélectionnable et déplaçable, calée sur une grille de 3×3
  cases. Le déplacement est refusé si l'empreinte 3×3 n'est pas entièrement
  en territoire joueur, ou si la tour sortirait du plateau ou recouvrirait un
  trou, un obstacle bloquant ou une unité. Une Baliste chargée hors du
  territoire joueur est conservée telle quelle. Aucune unité ne
  peut ensuite être posée ou déplacée dans son empreinte, ni aucune case
  supprimée sous elle ; Suppr et R sont sans effet sur elle.
  - Sélectionnée, elle est entourée d'un anneau à la couleur de son camp
    (bleu, le joueur) ; les décors gardent leur anneau doré. Elle reste un
    objet distinct des unités.
  - Avec la Baliste sélectionnée, un appui au sol tente aussitôt de la
    déplacer : un glisser ne trace pas de rectangle de sélection d'unités.
  - Son centre est enregistré dans `MapDef.ballista?: { x, z }`, écrit
    seulement si la position a été définie explicitement. Une carte sans ce
    champ garde le repli historique du coin, et reste sans champ si on la
    réenregistre sans déplacer la Baliste.
  - Annuler / rétablir restaure la position et ce statut ; enregistrer puis
    charger conserve la position.
- **Outils** : annuler / rétablir ; nouvelle carte ; enregistrer et
  charger une carte en JSON.
- **« Tester le scénario »** : lance une vraie bataille sur la carte éditée,
  puis revient à l'éditeur.
  - La Baliste y est un **vrai bâtiment** (PV, collision, destruction, état
    `DÉTRUITE` du HUD), à la position de la carte : modèle, origine des tirs,
    bâtiment et collision coïncident exactement.
  - Les bâtiments de scénario de la carte y deviennent de vrais
    bâtiments, au niveau 1 (voir ci-dessous).
- **Bâtiments de scénario** : groupe « Bâtiments » de la bibliothèque (Mine,
  Caserne, Camp d'archerie, Forge, Maison, Tour, Église) ; pose continue selon l'emprise réelle
  du bâtiment, refusée hors du plateau, sur un trou, sur un autre bâtiment,
  la Baliste, un décor bloquant ou une unité, sans règle de territoire ;
  camp joueur ; enregistrés dans `MapDef.buildings` (absent = aucun),
  ignorés par le Mode survie. La Baliste garde son outil dédié.
- **Pose d'unités** : continue, l'outil reste actif après chaque pose ; clic
  droit ou Échap reviennent à Sélection.

## 16 bis. Atelier de personnage

Outil interne de conception (2026-11-01, `src/workshop/`) : composer une
unité Toon RTS pièce par pièce, puis en exporter la configuration pour
`tools/toon-units/units.json`. **Aucune incidence sur une run** : aperçu
seulement, aucune donnée de jeu ni sauvegarde modifiée.

- **Accès** : bouton « Atelier de personnage » du menu principal, après
  « Éditeur de maps ». Il ouvre un écran dédié : panneau de réglages à
  gauche, aperçu 3D à droite. « Fermer » revient au menu.
- **Aperçu** :
  - renderer et canvas propres ;
  - caméra orbitale (OrbitControls) avec zoom et rotation automatique
    facultative ;
  - fond neutre gris-bleu et disque de sol ;
  - lumière hémisphérique, soleil avec ombres et lumière d'appoint.
- **Source** : « Humains — Western Kingdoms », « Barbares —
  Barbarians » ou **« All — toutes les sources »**. Le catalogue est lu
  dans `assets/units/toon/atelier/<source>_atelier.json` et `.glb`,
  produits par le pipeline (`--atelier`, ASSETS.md §3.1), sans liste de
  pièces en dur.
  - **All** : chaque liste (emplacements, extras, mains) contient les
    pièces des deux sources, groupées par source et étiquetées `[Humain]` /
    `[Barbare]`, sans restriction de mélange. Passer en All garde le
    personnage affiché.
  - Repasser sur une source seule garde le personnage s'il n'utilise que ses
    pièces ; sinon, le premier preset de cette source est chargé.
  - Chaque pièce connaît sa source. Le squelette et les clips sont ceux de
    la **source de base** (celle du preset) ; les pièces des autres sources
    s'y rattachent par nom d'os (même squelette Biped, même repos).
- **Emplacements** :
  - tête, corps, bras, jambes et épaulières, chacun avec « Aucun » ;
  - **échelle par pièce** : curseur de 0,5 à 2, saisie libre (minimum
    0,05), valeur affichée (×1.100) et « Reset » par emplacement, plus
    « Échelles des pièces : tout à 1 ». Chaque sommet est mis à l'échelle
    autour des articulations qui le portent (moyenne pondérée par ses
    poids). Le squelette, les poids et les clips ne changent pas, et la
    pièce suit ses os dans toutes les poses. Le calcul est le même que dans
    le pipeline ;
  - casque et cape : emplacements présents mais désactivés, signalés
    « Aucune pièce séparée dans ce pack » (casques et capuches sont des
    têtes) ;
  - accessoires (sac, carquois, bois) par cases à cocher ;
  - tout changement est immédiat.
- **Mains libres** :
  - main droite et main gauche acceptent n'importe quelle pièce tenue du
    pack (armes, boucliers, bâtons, arc), y compris la même dans les deux
    mains ;
  - une pièce placée dans l'autre main que la sienne est affichée en miroir
    sur l'os symétrique, comme `offhand_weapon` ;
  - par main : échelle, rotation X/Y/Z (degrés), décalage X/Y/Z, et
    « Réinitialiser ».
- **Échelle du personnage** : saisie libre et raccourcis 0,8 / 1 / 1,1 /
  1,2 / 1,3, aperçu seulement. Un preset prend l'échelle de jeu de l'unité
  (Sentinelle 1,15, Héros 1,3…).
- **Couleurs** :
  - palettes du jeu (`TOON_PALETTES` : rouge, bleu, vert, jaune, neutre
    brun / gris, violet, orange, gris clair, brun, ocre, noir) ou couleur
    libre (« Personnalisée ») ;
  - seconde couleur et mélange de 0 à 1 : mélange **uniforme** des deux
    teintes, pas une seconde zone ;
  - intensité de 0 (atlas neutre) à 1 ;
  - **une seule zone d'équipe** : le masque n'a qu'un canal (KI-37) ;
  - personnage mixte : un matériau par source utilisée, avec son atlas et
    son masque d'équipe ; la même teinte s'applique à tous.
- **Animations** : les 64 clips des dossiers `Infantry`, `Spearman`,
  `Archer`, `Mage` et `Worker`, groupés par dossier (repos, repos de combat,
  marche, course, attaques, sorts, mort, travail…).
- **Infos techniques** : sources utilisées (« Sources : Humain +
  Barbare ») et source de base, triangles, sommets, os, matériaux, clips,
  échelle du personnage et des pièces, noms des pièces affichées.
- **Presets** :
  - Humains : Homme d'armes, Archer, Mage, Sentinelle, Oracle, Piquier,
    Vengeur et Héros ;
  - Barbares : Maraudeur, Ravageur, Traqueur, Féticheur et Colosse ;
  - lus dans `units.json`. Chaque preset composé a exactement les
    triangles de son GLB de jeu ;
  - **Cavalier léger** et **Razzieur** : presets **fixes**, affichés depuis
    leur GLB de jeu. Pièces et mains non éditables (FBX modulaire illisible,
    KI-36) ; couleurs, échelle et animation réglables.
- **Export** :
  - « Copier la config » (presse-papiers) et « Exporter (.json) »
    (téléchargement `<nom>.json`) produisent le même texte : `{"<nom>":
    <entrée units.json>}`, avec `source`, `pieces` (dont `pieces.hands`),
    `animations` (dossier du clip d'aperçu) et un bloc `atelier` (couleur,
    échelle, clip, `toutes_sources`), que le pipeline ignore ;
  - une pièce de la source de base à l'échelle 1 reste un nom (format
    historique, anciennes configs compatibles). Sinon elle devient
    `{"piece", "source"?, "scale"?}`, et une main reçoit `"source"` si elle
    vient d'une autre source ;
  - « Charger » relit une config collée dans la zone de texte et
    reproduit le personnage à l'identique, sélecteur All compris ;
  - une config exportée, construite par le pipeline, donne la même
    géométrie que l'aperçu. C'est vérifié sur une double hache, et sur une
    config mixte avec échelles au repos et en idle, course, attaque et mort.
- **Limites** (KNOWN_ISSUES.md KI-37, KI-38) :
  - une seule zone de couleur ;
  - une unité mixte construite par le pipeline a deux matériaux. Le jeu
    (`render/toonUnitRig.ts`) n'applique qu'un atlas par unité : il n'est
    pas encore prêt à afficher une unité mixte ;
  - un objet tenu dans la main gauche en miroir suit les gestes de bouclier
    des clips `Infantry` (même mécanisme que le Vengeur du jeu) ;
  - pas d'éditeur d'items (ROADMAP.md §6 ter).

## 16 ter. Éditeur d'items

Outil interne (2026-11-02, `src/itemEditor`), bouton « Éditeur d'items »
du menu principal, écran distinct de l'Atelier et de l'éditeur de maps :

- champs : partir d'un item du catalogue, nom, identifiant, description,
  rareté, type, emplacement (le type et une pièce plausible suivent),
  valeur de vente, source, pièce (objets tenus ou pièces de corps de
  l'emplacement), échelle, rotation et décalage (objets tenus), stats et
  progression par niveau, « Portable par » (`allowedHeroes`), **effets
  déclenchés** (2026-11-05, G47) : « Toutes les … attaques », « Déclenche …
  fois », « Effet », « Dégâts », « + Ajouter un effet », « Retirer cet effet ».
  N et K sont des entiers ≥ 1 ; un effet à 0 dégât n'est pas exporté ;
- aperçu : le Paladin (preset `human_hero` du catalogue) porte l'item, dans
  la scène de l'Atelier ; carte de l'item (nom et cadre à la couleur de la
  rareté, lignes de stats, valeur) ;
- **Copier la config**, **Exporter JSON** (`<id>.json`), **Charger config**
  (texte collé, validé : valeurs inconnues remplacées par défaut, texte
  illisible refusé avec un message). Format : `{ "<id>": <item> }`, celui de
  `EQUIPMENT` (data/equipment.ts), prêt à y être collé. **Migration** : un
  ancien `effects.onHit.fireDamage` importé devient
  `{ every: 1, repeat: 1, effect: 'fireDamage', amount }` ; l'export n'écrit
  que le nouveau format.
- **Section « Projectiles »** (2026-12-01, demande d'Antoine) : boutons « Équipement / Projectiles » en tête du
  panneau. **Apparence seulement** (décision d'Antoine : dégâts, portée, cadence et vitesse du vol inchangés) de
  quatre familles, choisies par « Tireur » : **flèches des Archers** (unités à arc, joueur et ennemis), **flèches de
  la Tour**, **carreau de la Baliste** (« Modèle » : modèle d'origine importé, recoloré et à l'échelle, ou flèche
  réglable) et **boule de feu** des sorts. Flèche réglable : longueur, épaisseur du fût, pointe, empennage, échelle,
  hauteur de l'arc, couleurs de la pointe, du fût et de l'empennage, « Empennage du camp » (bleu clair du joueur,
  rouge des ennemis, comme avant). Boule de feu : taille, hauteur de l'arc, couleurs du cœur, de la coque, du halo,
  du halo extérieur et de la traînée (les flammes qui tournent et l'explosion gardent les leurs). Aperçu : le
  projectile agrandi qui tourne et un exemplaire à sa taille en vol, en boucle ; le Paladin et la carte sont cachés.
  « Apparence d'origine », « Tout d'origine », **Copier**, **Exporter projectiles.json**, **Charger** (texte collé,
  validé). Les réglages s'appliquent aussitôt aux projectiles de la page (partie lancée ensuite depuis le menu) ; le
  jeu lit `public/projectiles.json` au démarrage (`data/projectileStyles.ts`, `render/projectileStyles.ts`), livré à
  l'apparence d'origine.

## 16 quater. Bâtiments d'atelier et Atelier de bâtiments (2026-11-28, G85)

**Dans le jeu ordinaire depuis le soir du 2026-11-28** : l'**Hôtel de ville**
(le forum) et la **Maison**, validés par Antoine, remplacent leurs anciens
modèles en survie normale, sans paramètre d'adresse (règle d'Antoine : un
modèle validé remplace l'ancien de son type dans la même livraison ;
`CLAUDE.md` §9). L'**Auberge**, validée la nuit suivante (29/11), les a
rejoints, puis la **palissade** et sa **porte** (même nuit) : l'enceinte du
camp, les lignes et les portes posées par le joueur ; puis la **Caserne**
(même nuit), passée de 3 × 3 à 4 × 4 ; puis le **Camp d'archerie** (le
Guet du Chêne, 29/11), passé lui aussi de 3 × 3 à 4 × 4 ; puis la **Scierie**
(29/11), en 3 × 3, avec le rang N1 → N10 de son type ; puis le **Camp de
mineurs** (29/11), en 3 × 3, avec le même rang ; puis la **Forge** (29/11), en 2 × 2, avec son rang
N1 → N10 ; enfin la **Baliste** (30/11, ses dix niveaux validés par Antoine) : la
survie normale l'affiche au niveau 1 (pilotis) tant qu'elle n'a pas de rangs N1 → N10
(KI-146).

- **Modèles** : `arrow-tactics/public/batiments/` — `hotel-de-ville.json`,
  `maison.json`, `auberge.json`, `baliste.json`, `palissade.json`,
  `porte-de-palissade.json`, `caserne.json`,
  `camp-archerie-guet-du-chene.json`, `scierie.json`, `camp-de-mineurs.json`, `forge.json`, `ecurie.json`, `tour.json`,
  `eglise.json`, `ecole-de-magie.json` (2026-12-04), et `index.json` qui les
  liste : `modeles` (tous) et `jeu` (les modèles validés, ceux du jeu
  ordinaire : `hotel-de-ville`, `maison`, `auberge`, `palissade`,
  `porte-de-palissade`, `caserne`, `camp-archerie-guet-du-chene`, `scierie`, `camp-de-mineurs`, `forge`, `ecurie`, `tour`,
  `eglise`, `ecole-de-magie`). Un modèle habille le
  **type** de bâtiment nommé par son champ `batiment` (`townhall`, `house`,
  `tavern`, `ballista`, `palisade`, `palisade_gate`, `barracks`, `archery`, `sawmill`, `miner_camp`, `forge`, `church`,
  `shrine`) : toute Maison, Auberge, Caserne, Camp d'archerie, Scierie, Camp de mineur ou Forge, celle du camp de départ
  comme celle bâtie depuis le menu Construire (fantôme de pose, chantier,
  vignette du menu compris), prend le même fichier et le même constructeur
  que l'atelier.
  Pour en ajouter un : poser le fichier, ajouter son identifiant à
  `modeles`, et à `jeu` une fois validé.
  Format en **version 3** depuis le soir du 2026-11-28 (matière « Toile de
  faction », collisions et ancres de dépôt et de recrues ; version 2 à la
  reprise de l'après-midi : sept formes de pièces et une matière de plus) ;
  un fichier de version 1 ou 2 s'ouvre toujours et se réécrit en version 3 à
  l'export. La **Baliste** a, depuis le 2026-11-30, **dix niveaux** générés et **validés par Antoine** (814 pièces, emprise
  2,4 × 2,4), des pilotis au N1 (plancher à 0,96) à une tour de pierre crénelée au N10 (plate-forme à 3,66) :
  échafaudage aux N3 et N4, tour de bois bardée aux N5 et N6, base de pierre et étage de bois au N7, tour de pierre
  aux N8 à N10 (mâchicoulis et torches au N9, couronne, grandes bannières et étendard au N10). Elle n'a pas de
  pièces « tourelle » : l'**engin du jeu** (le modèle FBX de la Baliste, le seul gardé de l'ancienne tour) est posé
  sur le pivot de visée, dont la hauteur suit le niveau montré (`ancres.visee.hauteurs`), et le trait part de sa
  hauteur. Elle est dans le **jeu ordinaire** depuis le même soir (liste `jeu`) : elle remplace l'ancienne tour
  achetée (`blue_tower_base`, engin à 3,04 de haut), et l'engin est à 0,96 au N1. Ses **rangs N1 → N10** (même soir)
  font suivre le rang au modèle (`modelLevelFollowsRank`) ; la barre de vie reste à 1,25 au-dessus de l'engin
  (KI-146, KI-147). L'ancien brouillon (52 pièces, sur cage de rondins) est gardé dans le dossier de livraison ;
  l'**Hôtel de ville** est, depuis le 2026-12-04, la **maison forte d'Antoine** (4 415 pièces dans sa version mise à jour
  le même jour, 4 421 avant ; dont 2 310 limitées à un niveau maximal `jusqu` ; ses **1 285 tuiles** — tavillons des
  toits à deux pans, bardeaux des coiffes des deux tours, trois pans `toit-bardeaux` — en matière « écorce » depuis le
  même soir, à sa demande, bois avant ; charpente, faîtières et auvent restent en bois ; deux **torches à vrai feu** sur
  consoles de part et d'autre de la porte à partir du niveau 5 ; emprise 7 × 7 ; dix niveaux : maison forte de bois au niveau 1, aile du greffe au 2,
  salle haute au 3, soubassement de pierre au 4, oriel sur le parvis au 5, aile du conseil au 6, tourelle d'escalier
  au 7, archives au 8, pignon à redents au 9, forteresse du conseil au 10 ; 2,9 de haut au niveau 1, 4,4 au niveau
  10). Son plan au sol garde un **parvis** devant la porte : huit rectangles de collision (logis, greffe, archives,
  conseil, deux tours, retour, foyer), entrée (0,17 ; 3,14), feu dans sa margelle à l'avant gauche (−1,12 ; 2,53),
  dépôt devant la porte, à droite (0,72 ; 2,17), apparition des recrues (0,19 ; 1,72). Avant : la **halle à tour de
  guet** (3 610 pièces, du 2026-11-30 au 2026-12-04, 5,1 de haut au N1 et 8,0 au N10) et, avant elle, le **forum en
  U** (255 pièces, deux ailes et une halle autour d'une cour, feu au centre, 3,9 de haut au N10), gardés dans les
  dossiers de livraison ; la **Maison**
  est celle **validée par Antoine** le même soir (308 pièces depuis le 2026-11-30, son modèle mis à jour : bannière de
  faction sur le mur gauche dès le niveau 1, sablières et traverses des pignons du niveau 4 et coiffe de la cheminée
  du niveau 5 à la couleur de faction ; 307 avant ; emprise 2 × 2,
  dix niveaux : cabane de pieux un peu de travers à toit d'un seul pan et
  entrée ouverte au niveau 1, premier battant au niveau 2, volet et banc au
  niveau 3, toit à pignon et soubassement de pierre au niveau 4, cheminée au
  niveau 5, murs de petites pierres grises à joints décalés au niveau 6,
  fenêtres à croisillons au niveau 7, débord de toit et tonneau à droite du
  banc au niveau 8, entrée abritée au niveau 9, lucarne au niveau 10 ; bois
  des toits de la matière des galeries du forum) ; l'**Auberge** est celle
  **validée par Antoine** la nuit du 28 au 29 (351 pièces depuis le 2026-11-30, son modèle mis à jour : toile de
  faction sous l'enseigne et rondin au niveau 1, toit de dosses régularisé, mât d'enseigne de 2, trois tonneaux au
  niveau 3, poutres aux niveaux 6 et 9, bois clair et écorce aux niveaux 7, 8 et 10 ; 344 avant ; emprise 3 × 3,
  façade vers +Z, dix niveaux : relais de pieux au niveau 1, avec comptoir
  ouvert sur le chemin, toit de planches sur pieux de travers et tonnelet
  suspendu à sa potence pour enseigne ; banc et battant au niveau 2, auvent
  et grand fût au niveau 3, soubassement de pierre au niveau 4, cheminée au
  niveau 5, salle en pierre au niveau 6, étage des chambres au niveau 7,
  galerie sur rue au niveau 8, couverte au niveau 9, chambre à pignon au
  niveau 10 ; toitures dans le même bois que la Maison et le forum) ; la
  **Palissade** (138 pièces depuis le 2026-11-30 : son modèle mis à jour trois fois, deuxième écharpe croisée en X au
  rang 3, puis planche à la couleur de faction dès le rang 1 et rangée de briques à la couleur de faction au rang 5,
  enfin onze pieux, poteaux et perches des rangs 1 à 3 en bois brut au lieu d'écorce et planche de faction descendue à
  0,25 de haut, cachée par le soubassement de pierre dès le rang 4 ; 136 avant ; module de 2 cases) et la **Porte de palissade**
  (215 pièces validées, 231 depuis la correction du raccord de ses battants,
  module de 2,4 cases), **validées par Antoine** la même nuit,
  dix niveaux chacune : rondins épointés au niveau 1, traverses et écharpes
  au 2, bois rehaussé au 3, premières assises de pierre au 4, mur à
  mi-hauteur au 5, courtine de pierre au 6, contreforts et porte voûtée au
  7 (le haut des battants suit la voûte), chemin de ronde et mâchicoulis au
  8, parapet crénelé au 9, haute muraille au 10 ; deux battants articulés.
  Ces deux fichiers portent un **module de rempart** (`moduleRempart` :
  longueur de référence, face extérieure, battants avec le préfixe de leurs
  pièces, leur gond et leur ouverture), lu par le jeu et gardé à l'export de
  l'atelier : `DESIGN_DECISIONS.md` G85. La **Caserne** est celle
  **validée par Antoine** la même nuit (452 pièces depuis le 2026-11-30, son modèle mis à jour : fanion du niveau 1
  sur une haute hampe au coin arrière gauche, enseigne du niveau 9 relevée ; 454 avant ; version 3, emprise
  4 × 4, entrée au milieu du seuil sur rue, x = 0, z = 1,892, façade vers
  +Z ; dix niveaux : cour des recrues au niveau 1, avec deux mannequins,
  une cible sur chevalet, un râtelier et un abri maçonné à toit de planches
  et fanion ; gradins de la lice au 2, armurerie au 3, quintaine à bouclier
  au 4, établi et meule au 5, galerie des instructeurs au 6, lice et seuil
  dallés au 7, halle des exercices au 8, pavillon d'appel au 9, école
  d'armes à portique au 10, trois mannequins dans la cour ; toits dans le
  même bois que la Maison et le forum ; neuf toiles de faction). Le **Camp
  d'archerie** est le **Guet du Chêne validé par Antoine** le 29/11 (512
  pièces, version 3, emprise 4 × 4, entrée au seuil du pas de tir, x = 0,062,
  z = 1,918, façade vers +Z ; dix niveaux : premier guet au niveau 1, avec un
  vieux chêne au fond à gauche, une cible suspendue à sa branche par deux
  liens, une cible ronde sur chevalet, une petite tour de guet à escalier au
  fond à droite, la ligne de tir, un carquois, une botte de rechange et un
  banc ; ligne de tir planchéiée au 2, cible en losange au 3, assises de
  pierre au 4, coursive au 5, toit en pavillon sur le guet au 6, table de
  marque au 7, atelier des cibles au 8, parvis aux fanions au 9, galerie du
  guet au 10 ; cibles géométriques, aucun animal ; dix toiles de faction ; mis à jour par Antoine le 2026-11-30 :
  grand cercle de la cible ronde en écorce et rentré dans le paillon, deux bouts de branche abaissés).
  L'arbre, les cibles et la tour font partie du modèle : l'arbre ne se
  récolte pas, la tour ne tire pas et ne donne pas de vision. La **Scierie**
  est celle **validée par Antoine** le 29/11 (493 pièces, version 3, emprise
  3 × 3, entrée au seuil, x = 0,032, z = 1,446 ; dix niveaux : chevalet du
  scieur au niveau 1, sous un abri à toit de dosses, avec grumier, grume en
  coupe et passe-partout ; râtelier à planches au 2, portique de levage au 3,
  premières assises de pierre au 4, halle en charpente au 5, scie à cadre au
  6, treuil à bras au 7, murs en pierre au 8, séchoir sous le toit au 9,
  porche de déchargement au 10 ; trois toiles de faction). Le **Camp de
  mineurs** est celui **validé par Antoine** le 29/11 (585 pièces, version 3,
  emprise 3 × 3, entrée au seuil, x = 0,04, z = 1,454 ; dix niveaux : réserves
  à ciel ouvert au niveau 1, un parc de moellons entre pieux, deux bacs de
  fragments d'or et une retenue de dosses au fond ; lots sur traverses au 2,
  magasin couvert au 3, quai de déchargement au 4, chèvre de levage au 5,
  pesée au comptoir au 6, loge maçonnée au 7, grue de décharge au 8, auvent
  du comptoir au 9, pignon à redents et blason au 10 ; trois toiles de
  faction).
- **Partie ordinaire** (accueil, « Mode survie ») : le monde de référence a
  le camp `village` : l'Hôtel de ville est au centre de l'enceinte, **autour
  du feu** (le feu animé et sa lumière sont posés sur l'ancre `foyer` du
  modèle). Maisons et Auberge (au niveau visuel 1) et Baliste sont aux places
  du camp ordinaire. L'Hôtel de ville reste le point de collecte et produit
  toujours le Villageois ; il se sélectionne par sa silhouette ou par son
  emprise (un clic dans la cour le sélectionne) ; sa fiche indique l'emprise
  réelle (7 × 7). L'Auberge garde ses règles (emprise 3 × 3, sélection,
  coûts, file de production, recrutement du Paladin) ; sa façade donne sur
  la cour du camp, où passe son chemin, et tourne avec le camp : graine 5 en
  prairie, elle regarde vers la gauche de l'écran à la caméra de départ,
  qui voit son flanc droit (enseigne de profil, comptoir caché ; il se voit
  en tournant la caméra d'un quart de tour, KI-129). Un Paladin recruté
  apparaît devant la façade, côté chemin (devant son entrée depuis le
  2026-11-29), et rejoint son ralliement.
- **Caserne en partie** (depuis le 2026-11-29) : pas de Caserne au camp de
  départ ; celle posée depuis le menu Construire (fantôme de pose, chantier,
  bâtiment terminé, vignette) est le modèle validé, au niveau visuel 1, à la
  couleur du propriétaire pour ses toiles. Emprise **4 × 4** (3 × 3 avant) :
  pose (plaque verte ou rouge de 4 × 4 cases, rotation R par 15°), chantier,
  sélection, portée des attaques (rayon 2,0, comme les autres 4 × 4) et
  navigation ; la fiche indique « Emprise 4 × 4 cases ». Coûts, PV, durées,
  unités recrutées et amélioration inchangés. La cour est ouverte à l'œil
  mais pas à la marche : toute l'emprise arrête les unités, comme avant.
  Un Piquier produit apparaît devant l'entrée du modèle, hors de l'emprise,
  puis rejoint son ralliement.
- **Camp d'archerie en partie** (depuis le 2026-11-29, le Guet du Chêne) :
  même intégration que la Caserne. Pas de camp au départ ; celui posé depuis
  le menu Construire (fantôme, chantier, bâtiment terminé, vignette) est le
  modèle validé, toiles de faction à la couleur du propriétaire (bleu pour
  le joueur). Emprise **4 × 4** (3 × 3 avant) pour la pose, la plaque, la
  sélection, la navigation et la fiche (« Emprise 4 × 4 cases ») ; rayon
  d'atteinte **2,0** (1,6 avant), sans quoi un Colosse ennemi (corps 0,6,
  portée 0,95) ne pouvait toucher le camp par aucun côté. Coûts, PV, durées,
  Archer et amélioration inchangés. Un Archer produit apparaît devant l'entrée
  du modèle (tournée avec le camp), hors de l'emprise, puis rejoint son
  ralliement.
  - **Visuel au rang** : le camp montre le **rang du type** — N1 dans une
    partie neuve ; quand l'amélioration Niv. 2 se termine (une fois pour
    tous les camps), tous les camps bâtis passent au visuel N2, et un camp
    construit ensuite naît au N2 (fantôme, chantier et vignette compris).
    Les niveaux 3 à 10 ne s'atteignent pas en jeu : on les voit dans le
    panneau de l'aperçu (qui passe avant le rang dès qu'on y choisit un
    niveau) et dans l'atelier. Les autres bâtiments d'atelier, Caserne
    comprise, restent au niveau visuel commun (N1 en jeu).
- **Scierie en partie** (depuis le 2026-11-29) : pas de Scierie au départ ; celle posée depuis le menu Construire
  (fantôme, chantier, bâtiment terminé, vignette) est le modèle validé, emprise **3 × 3** inchangée, point de
  collecte du bois. Son visuel suit le **rang du type**, de N1 à N10 (même mécanisme que le Camp d'archerie) :
  toutes les Scieries, bâties et futures, montrent le rang acquis. Rang acheté depuis la fiche, un seul en file
  pour le type : rang r = 10 × (r − 1) or + 20 × (r − 1) bois, 20 s (barème linéaire choisi par Antoine,
  PROVISOIRE : N2 10 or + 20 bois… N10 90 or + 180 bois, 450 or + 900 bois en tout). Fiche : « Dépôts de bois »
  (aucun bonus au Niv. 1, puis +20 % par rang, toute la ville) et l'effet du rang suivant. Le **Camp de mineur**
  a le même rang, payé en pierre, pour la pierre et l'or extrait (§6 undecies) ; depuis le même jour, il est
  habillé par le Camp de mineurs validé (`camp-de-mineurs.json`, 3 × 3, `blue_workshop` en repli), dont le visuel
  suit aussi ce rang.
- **Forge en partie** (depuis le 2026-11-29) : celle posée depuis le menu Construire (vignette, fantôme, chantier,
  bâtiment terminé) est le modèle validé d'Antoine (`forge.json`, 454 pièces, dix niveaux, emprise **2 × 2**
  inchangée, `blue_blacksmith` en repli), entrée du modèle (0,045 ; 0,96), toile de faction (marque de maîtrise du
  N10) à la couleur du joueur. Son visuel suit le **rang du type**, de N1 à N10 : toutes les Forges, bâties et
  futures, montrent le rang acquis. Rang acheté depuis la fiche, un seul en file pour le type : tarif d'essai
  repris du Camp de mineur faute de tarif fixé (PROVISOIRE) : rang r = 10 × (r − 1) or + 20 × (r − 1) pierre,
  20 s de base (14,81 s au N2, la Forge accélérant aussi sa propre montée). Fiche : « Vitesse des améliorations
  et recherches » (aucun bonus au Niv. 1, puis +35 % par rang, toute la ville) et l'effet du rang suivant ; stock
  insuffisant : bouton visible, grisé, ressource manquante en dessous. Effet : §14. **Foyer** : braises et
  petites flammes sur l'ancre `foyer` du modèle, quand la Forge est bâtie (`WarmLights.syncHearths`,
  `buildHearthFire`), sans lumière (une lumière de plus recompilerait tous les shaders éclairés). Barre de PV
  à 2,1 (1,7 avant ; modèle de 0,91 de haut au N1, 1,91 au N10).
- **Écurie en partie** (depuis le 2026-11-29) : celle posée depuis le menu Construire (vignette, fantôme,
  chantier, bâtiment terminé) est le modèle validé d'Antoine (`ecurie.json`, 847 pièces, dix niveaux, emprise
  **4 × 4** inchangée, `blue_stables` en repli ; `modelScale` 0,9 ne vaut plus que pour ce repli), chevaux
  décoratifs du modèle, toiles de faction (chabraque du N6, livrées et pennons du N10) à la couleur du joueur.
  Entrée du modèle (0,13 ; 1,914) : les Cavaliers recrutés sortent devant elle, bâtiment tourné compris
  (`ObstacleDef.entrance`, comme la Caserne), puis rejoignent le ralliement. Son visuel suit le **rang du
  type**, de N1 à N10 : toutes les Écuries, bâties et futures, montrent le rang acquis. Rang acheté depuis la
  fiche, un seul en file pour le type : rang r = 20 × (r − 1) or + 60 × (r − 1) nourriture, 20 s de base
  (le N2 d'avant prolongé faute de barème N3–N10, PROVISOIRE ; 900 or + 2 700 nourriture du N2 au N10),
  durée accélérée par la Forge. Fiche : « Vitesse de déplacement » (aucun bonus au Niv. 1, puis +5 % par rang,
  « toutes tes unités » ; au N10, le bonus final +45 % et « Niveau maximum ») et l'effet du rang suivant ;
  stock insuffisant : bouton visible, grisé, ressource manquante en dessous. Effet : §14. Barre de PV à 3,2
  (2,6 avant ; girouette du N10 à 2,96).
- **Église et École de magie en partie** (depuis le 2026-12-04, modèles validés d'Antoine, dix niveaux chacun, emprise
  2 × 2 inchangée) : `eglise.json` (« Église des Veilleurs », 2 134 pièces, 2,6 de haut au N10) remplace
  `blue_church`, `ecole-de-magie.json` (1 232 pièces, 1,9 de haut) remplace `blue_shrine` (repli tous deux). Le
  Sanctuaire s'affiche **« École de magie »** partout (menu, fiche, file ; identifiant `shrine` inchangé, mêmes
  effets). Les deux modèles suivent le rang de leur type : l'Église de N1 à N10 (rangs reçus le même jour, §6),
  l'École de N1 à N2 (son amélioration reste plafonnée au N2 : ses N3 à N10 ne se voient pas encore en partie).
  Oracle, Vengeur et Mage sortent devant l'entrée du modèle. Barres de PV inchangées (3,2 et 2,6).
- **Maison, Hôtel de ville, Auberge et murs au rang** (depuis le 2026-11-30) : leurs modèles validés suivent le rang
  de leur type (`modelLevelFollowsRank`) ; celui de l'Hôtel de ville est le niveau de la ville depuis le 2026-12-04
  (plafonné au N10) ; les pièces de mur d'atelier (`render/wallModels.ts`) lisent le niveau
  de leur type (`atelierShownLevel`) et se refont à chaque nouveau rang des murs. Plan au sol de l'Hôtel de ville
  (collisions, dépôt, recrues, entrée) inchangé d'un niveau à l'autre. Effets : §14.
- **Remparts d'atelier en partie** (depuis le 2026-11-29, `render/wallModels.ts`) :
  chaque pièce de mur (segment ou porte, ligne A → B) prend le modèle de son
  type, au niveau visuel 1 en survie normale : enceinte du camp, lignes et
  portes posées depuis le menu Construire, avec le même rendu pour l'aperçu
  de pose (translucide vert ou rouge), le chantier et la pièce bâtie.
  - Face extérieure du modèle tournée hors du camp (centre du camp, comme les
    pieux défensifs) ; une ligne tracée dans l'autre sens est retournée.
  - Longueur : la porte prend un module (2,4 cases au camp), étiré ou
    resserré le long de son axe ; un segment prend le nombre de modules qui
    le déforme le moins (enceinte : un module étiré de 2 % sur les segments
    de 2,05 cases, deux modules resserrés à 0,72 de part et d'autre des
    portes). Jamais en hauteur : pieux et assises gardent leur hauteur d'un
    segment à l'autre.
  - Raccords en onglet aux angles entre deux pièces vivantes (pans de
    l'enceinte, ligne tracée à la main) ; les portes ne sont jamais
    cisaillées, leurs piliers recouvrent le raccord. Le pied suit le sol le
    long de l'axe, et descend jusqu'au sol le plus bas sous lui (pente en
    travers).
  - Deux battants sur leurs gonds (pivots et angles du fichier, quart de
    tour vers l'extérieur), animés par l'ouverture du jeu, exactement comme
    dans l'atelier ; pentures et ferrures suivent leur battant ; piliers,
    voûte et parapet restent fixes. Torches sur la face intérieure du cadre,
    à la hauteur des torches.
  - **Raccord battant / poteau** (corrections d'Antoine du 2026-11-29 : « la
    porte n'est pas dans ses gonds », puis « corriger le raccord des
    battants ») : l'assemblage est dans le modèle de la porte. Un montant
    d'appui fixe contre la face avant de chaque poteau (à la hauteur du
    battant de chaque niveau ; noyé dans les piliers de pierre ensuite), une
    planche de rive sur chaque battant qui recouvre ce montant avec un jeu de
    0,01 à 0,02 case, et le gond sur cette ligne d'appui (x = ±1,12 ;
    z = 0,304). Porte fermée, plus aucune bande de sol entre le battant et
    son poteau, quel que soit l'angle de la caméra ; ouverte, le battant
    reste contre son poteau ou son pilier, sans bois qui le traverse. La
    barre de gond du niveau 2 est coupée en un gond fixe sur le montant et
    une penture qui suit le battant.
  - Pieux défensifs inchangés : posés sur les segments (côté extérieur) et
    sur les battants, comme avant (ceux des battants restent cachés par
    l'état de référence).
- **Aperçu des brouillons** : `?seed=5&biome=prairie&batiments=atelier`,
  puis « Mode survie » (`&lancer=1` lance la partie sans passer par le menu) :
  la même partie, avec le brouillon de la Baliste, les variantes d'essai de
  l'atelier et le panneau du niveau visuel (commun aux bâtiments, aux murs et
  aux portes : un seul réglage montre mur et porte au même niveau).
- **Forum de l'Hôtel de ville en partie** (depuis le soir du 2026-11-28) :
  son **emprise réelle est le 7 × 7 du modèle** (pose des
  autres bâtiments, sélection, portée des attaques) ; seuls ses **trois murs**
  (les deux ailes et la halle du fond) arrêtent les unités : la **cour** est
  praticable, ouverte sur toute la façade. Un Villageois qui dépose entre par
  la façade jusqu'au point de dépôt, à côté du feu (côté droit) ; un
  Villageois produit apparaît au fond près du comptoir (côté gauche) et sort
  par la façade. Les chemins des portes arrivent à un parvis devant
  l'entrée. Ses bannières sont **bleues** (faction du joueur). La partie
  démarre au niveau visuel 1.
- **Panneau « Bâtiments d'atelier »** (aperçu `batiments=atelier` seulement ;
  en haut à gauche, sous la barre de la
  ville, repliable) : niveau visuel de 1 à 10, commun à tous les bâtiments
  d'atelier, appliqué à chaud ; un point marque les niveaux où une évolution
  est définie ; rappel d'une variante d'essai chargée ; bouton vers
  l'atelier. `&niveauBatiments=N` fixe le niveau au chargement. **Aucune
  règle de jeu** : ni statistique, ni coût. Un niveau choisi ici (ou par
  `niveauBatiments`) passe avant le rang du Camp d'archerie, de la Scierie et
  du Camp de mineur, seuls bâtiments dont le visuel suit leur rang de jeu
  (depuis le 2026-11-29).
- **Atelier de bâtiments** : bouton « Atelier de bâtiments » du menu
  principal, ou `?atelier=batiments[&modele=<id>][&niveau=N]`. Écran dédié,
  panneau à gauche, vue 3D à droite ; « Fermer » revient au menu.
  - **Modèle** : ouvrir un modèle du dépôt (marqué « dans le jeu » ou
    « brouillon »), **Nouveau modèle vide**,
    **Importer (.json)**, **Exporter (.json)** (téléchargement de
    `<identifiant>.json`) ; identifiant, nom, bâtiment du jeu habillé,
    emprise au sol (cadre clair dessiné au sol) ; **couleur de faction
    (aperçu)** : couleur des pièces en « Toile de faction » dans l'atelier
    (Bleu présélectionné, Rouge, Vert, Jaune, Neutre), jamais enregistrée
    (en jeu, la toile prend la couleur du propriétaire).
  - **Pièces de départ**, seize formes rangées par familles (depuis le 2026-12-01, la **Torche (feu réel)**, famille
    *Divers* : la torche des portes de palissade, à vraie flamme animée, que le jeu pose à la place de la pièce, au
    niveau de la pièce, en jeu comme dans l'atelier ; sans lumière ; sa matière ne compte pas ; depuis le 2026-12-05,
    la **Lueur de fenêtre (nuit)**, famille *Divers* : invisible le jour en jeu, allumée la nuit, aperçu ambre
    translucide dans l'atelier, à poser dans une fenêtre devant son fond ; voir « Cycle jour/nuit » au § 6
    quinvicies) ; la pièce est
    posée au centre, au niveau affiché, et le survol d'un bouton dit comment
    elle est orientée :
    - *Bois rond* : Rondin, Pieu taillé, **Demi-rondin** (rondin fendu, face
      plate vers le haut : seuil, banc, marche, plancher) ;
    - *Bois taillé* : Poutre, Planche, **Contrefiche** (jambe de force en
      biais dans sa boîte : pied coupé d'aplomb contre un poteau, tête coupée
      à plat sous une poutre ; portée X, montée Y, section Z) ;
    - *Couverture* : Pan de toiture en rangs réguliers, **Pan de planches**
      (planches couchées posées à clin, bouts inégaux qui débordent sur les
      côtés), **Pan de bardeaux** (bardeaux irréguliers, rangs décalés, bas
      de rang déchiqueté) ;
    - *Pierre* : Pierre en bloc, **Pierre de calage** (un coin), **Pierre
      plate** (dalle au contour irrégulier), **Pierre ronde** ;
    - *Divers* : Tonneau, Toile.

    Les sept formes en gras datent de la reprise du 2026-11-28 ; elles se
    redimensionnent, changent de matière et s'exportent comme les autres.
  - **Sélection** : clic sur une pièce dans la vue, ou dans la liste (en
    gris : les pièces absentes du niveau affiché). Cadre jaune autour de la
    sélection.
  - **Poignées** (celles de l'éditeur de carte) : Déplacer (T), Tourner (R),
    Taille (S). Aimant réglable : pas de 0,05 / 0,1 / 0,25 / 0,5 case ou
    libre ; angle de 5 / 15 / 45 / 90 degrés ou libre. La taille tirée à la
    poignée est écrite dans la pièce (sa géométrie est regénérée à la
    nouvelle taille).
  - **Fiche de la pièce** : nom, **type** (liste des seize formes : la
    pièce change de forme en gardant place, rotation, taille et matière),
    matière (vingt matières, dont la **Terre** et le **Feuillage** depuis le 2026-11-30, le bois vieilli aux planches de tons
    inégaux et la **Toile de faction** ; depuis le 2026-12-04, six de plus, aux teintes **fixes pour toutes les factions**
    (`render/buildingKit.ts` `PALETTES`) : **Or vieilli** `or-vieilli` #C69B50 (arêtes plus claires), **Marbre blanc**
    `marbre-blanc` #DEDCD3 (veine fine et oblique sur un peu plus d'une grande face sur deux des poutres et planches,
    jamais sur une pièce fine), **Enduit à la chaux** `enduit-chaux` #CDBB98, **Cuivre patiné** `cuivre-patine` #63877B
    (arêtes cuivrées), **Émail bleu nuit** `email-bleu-nuit` #354869, **Verre grenat** `verre-grenat` #873D4C (un ton
    par facette) ; même format (version 3) : un build plus ancien refuse un fichier qui les emploie, « matière
    inconnue »), position, rotation et taille saisissables (Tab passe au champ
    suivant, Entrée valide), **variante** (graine des irrégularités de la
    pièce : écorce, bouts de planches, éclats d'une pierre ; « Autre tirage »
    en donne une autre, à taille égale), « Apparaît au niveau », « Présente
    jusqu'au », « Remplace » (une autre pièce), « Tourne avec la visée »
    (Baliste) ; Dupliquer (Ctrl+D), Supprimer (Suppr).
  - **Annuler / Rétablir** (Ctrl+Z, Ctrl+Y) : une étape par geste ou par
    saisie ; l'historique repart de zéro à l'ouverture d'un autre modèle.
  - **Niveau visuel** : dix boutons ; un point marque un niveau où
    l'apparence change.
  - **Ancres** : entrée (flèche jaune : seuil et angle de sortie), repère de
    foyer (anneau orange, Hôtel de ville), pivot de visée (anneau bleu ; sur une Baliste sans pièces « tourelle »,
    l'engin du jeu y est posé, et sa hauteur se règle niveau par niveau depuis le 2026-11-30) et
    départ du tir (pointe rouge) pour la Baliste, **dépôt de la récolte**
    (disque vert) et **apparition des recrues** (disque bleu) pour un
    bâtiment à cour. Elles se sélectionnent et se déplacent comme des
    pièces, ou se saisissent.
  - **Collisions (jeu)** : rectangles au sol, dessinés en rouge, réglables
    (X, Z, largeur, profondeur ; ajouter, retirer ; dessin masquable). Sans
    rectangle, toute l'emprise du bâtiment du jeu bloque, comme avant ; avec,
    l'emprise du modèle devient l'emprise réelle de pose et seuls les
    rectangles arrêtent les unités (`config/buildingPlans.ts`).
  - **Vues** : « Vue libre » (tourner, zoomer, glisser) ; « Vue du jeu »
    (inclinaison du jeu, taille à l'écran du zoom habituel sur un écran de
    1080 pixels de haut, façade tournée comme l'Hôtel de ville du camp ; la
    molette grossit) ; grille affichable.
  - **Essayer dans le camp** : range le modèle en cours dans le stockage
    local du navigateur et ouvre l'aperçu du camp dans un nouvel onglet
    (graine 5, prairie, partie lancée, niveau affiché dans l'atelier), où il
    remplace le modèle du dépôt du même bâtiment. « Retirer les essais »
    revient aux fichiers du dépôt. Le dépôt n'est jamais écrit : un modèle
    ne devient durable qu'en remplaçant son fichier dans
    `public/batiments/`.
- **Non fait** : les autres bâtiments du jeu ; chantier et ruine propres à
  ces modèles ; copier / coller entre modèles ; sélection multiple ; miroir ;
  groupes de pièces ; aperçu de nuit dans l'atelier.
- **Non observé** : l'effet de chantier et la destruction d'un bâtiment
  d'atelier posé en partie ; le menu Construire dans l'aperçu ; le camp
  `village` n'a été regardé que sur deux tirages (graine 5 en prairie, et
  graine 12345 en forêt, où le camp est tourné : halle au centre autour du
  feu, aucune erreur) ; les deux autres rotations du camp ne l'ont pas été.
  Forum (soir du 2026-11-28) : contrôlé sur la seule graine 5 en prairie
  (une partie : dépôt de deux Villageois, sortie d'une recrue, drapeaux,
  niveaux 1, 4 et 10) ; une attaque ennemie du forum, une vague, et un
  ralliement depuis la cour n'ont pas été observés. Partie ordinaire (même
  soir, build habituel) : forum et Maisons N1 au départ, une Maison bâtie
  depuis le menu Construire ; la destruction d'une Maison n'a pas été
  observée. Auberge (nuit du 28 au 29, build habituel, graine 5 en prairie,
  une partie) : présente au départ avec le forum et les Maisons, sélection,
  ralliement posé derrière elle, un Paladin recruté qui sort par la façade
  et le rejoint ; une Auberge bâtie depuis le menu Construire, sa
  destruction, une vague et les autres graines n'ont pas été observées
  (même chemin de code que la Maison : choix du modèle par le type).
  Palissade et porte (même nuit, build habituel, graine 5 en prairie) :
  enceinte N1, un angle et une porte, une unité qui passe la porte puis sa
  fermeture par « Fermer et verrouiller », une ligne oblique et une porte
  posées depuis le menu Construire jusqu'à la fin du chantier ; aperçu N4,
  N7, N10 et porte N10 ouverte au passage. Vérifiés seulement sur le serveur
  de développement : les pieux défensifs (activés par le crochet d'essai, pas
  par la recherche), une ligne sur une pente et un angle droit tracé à la
  main (vues construites par la fonction du jeu, pas par le menu). Non
  observés : la destruction d'une pièce, une vague contre l'enceinte, les
  autres graines, l'éditeur de cartes.
  Caserne et gonds corrigés (même nuit, build habituel, graine 5 en
  prairie ; gonds repris ensuite par la correction du raccord, ci-dessous) :
  une Caserne posée depuis le menu Construire (fantôme et
  plaque 4 × 4, rotation R), bâtie par les Villageois, sélectionnée (fiche
  4 × 4), un ralliement posé derrière elle et un Piquier commandé qui sort
  devant la façade et contourne la Caserne jusqu'au drapeau ; aperçu N1, N4
  et N10 ; atelier N1, N4 et N10. Mesurés sur le serveur de développement :
  fantôme, chantier et Caserne terminée à la même position et la même
  rotation (30°), au millionième de case. Non observés : une Caserne
  attaquée ou détruite, une vague, les autres graines, l'éditeur de cartes,
  une file de plusieurs recrues.
  Raccord battant / poteau (même nuit, build habituel, graine 5 en prairie) :
  porte sud au N1, au cadrage de la capture d'Antoine (caméra de départ,
  hauteur de vue 14,5), fermée avant et après, puis ouverte au passage des
  Villageois et refermée par « Fermer et verrouiller » ; aperçu N2, N4 et
  N10 fermés et N10 ouverte ; atelier N1, N2 et N10 (même fichier). Vus
  seulement sur le serveur de développement (ouverture forcée) : les angles
  intermédiaires (19°, 45°, 76°), une vue de côté, N2, N4 et N10 à
  mi-course. Non observés : une porte posée par le joueur (étirée), une
  porte détruite, les autres graines.

## 17. Audio

- Un moteur audio procédural est présent dans `audio/`, mais il est
  **déconnecté** : le jeu est actuellement silencieux.
- L'onglet Paramètres > Son existe et enregistre les volumes, sans effet
  audible.

## 18. Outils de debug présents

- **Panneau de debug** permanent en haut à droite (`ui/debug.ts`) :
  - replié par défaut, il n'affiche que le FPS (`FPS 240 ▾`) ;
  - un clic le déplie vers le bas avec le détail : fps, tick, temps sim,
    vitesse, joueur, ennemis, graine, pivot, inclinaison, zoom. Un nouveau
    clic le replie ;
  - les valeurs restent calculées comme avant, replié ou non ;
  - la boutique, les menus et la barre d'outils de l'éditeur le recouvrent.
- **Touche X** (mode debug seulement : `?debug` ou F3, 2026-11-02) :
  bascule la vitesse de jeu entre ×1 et ×2. Plus aucune aide « X — Vitesse
  fois 2 » à l'écran, ni dans le HUD joueur ni en mode debug ; la vitesse
  courante se lit dans le détail du compteur FPS.
- **`?groundMist=off|on|strong`** (2026-11-07) : compare le rendu sans voile
  de brume, avec une densité uniforme ou aux limites ; `fog` (défaut) suit le
  brouillard de guerre (§11, rendu officiel). Purement visuel.
- **`?mistClouds=off|subtle|on|strong`** (2026-11-08) : compare le rendu sans
  Mist Clouds (passe du brouillard identique à celle d'avant), ou avec des
  nappes plus légères ou aux limites ; `on` (défaut) est le rendu officiel
  (§11). **`?mistCloudsRes=full`** : nappes calculées par pixel au lieu de la
  passe demi-résolution. **`?mistUnitMask=on`** : masque local de densité
  autour des unités visibles proches (non retenu). **`?overlayDepth=off`** :
  repères prioritaires rendus sans test de profondeur (à travers les
  bâtiments). Purement visuels.
- **Bouton « +1 point de talent (debug) »** dans l'écran des talents.
- Le bouton « +100 or (debug) » a disparu avec la Boutique (2026-11-04) ;
  `window.arrowEconomy.set(...)` (§6 quinquies) reste le moyen de debug.

## 19. Absent ou retiré

Cette liste sert à éviter les confusions avec d'anciennes versions du jeu ou
de la documentation. L'historique des retraits relèvera de
`DESIGN_DECISIONS.md`.

- **Unités** :
  - pas de Chevalier. Le Cavalier léger est revenu le 2026-11-01, à la
    demande d'Antoine, sous une forme nouvelle (modèle Toon, bestiaire et
    éditeur seulement, §6 bis ; `DESIGN_DECISIONS.md` B1, G8) ;
  - la capacité Charge existe dans le code, mais aucune unité ne la possède.
- **Ennemis** : pas de bâtiments ennemis.
- **Talents** : « Le temps, c'est de l'argent » n'existe plus (la Mine est un
  bâtiment acheté), ni « Maître de la forge », ni, depuis le 2026-11-04,
  « Aux petits oignons », « Blizzard », « Soins excédentaires » et
  « Recyclage » (§12). Les points des anciennes sauvegardes sont
  remboursés.
- **Économie** : plus de Runes, ni de gain de Runes en fin de vague, ni de
  boutique d'amélioration permanente dans le menu principal. Les
  améliorations s'achètent en Or à la Forge et sont propres à la run (§14).
- **Boucle en manches** (retirée le 2026-11-04, G40) : plus de phase de
  placement ni de « Prêt pour la bataille », plus de Boutique de run
  (achat, ×5, annulation, « Vendre », « +100 or »), plus de parchemins de
  bataille ni d'inventaire de run, plus d'écran de fin de manche ni de
  bilan, plus d'agrandissement de la carte, plus de quota de production
  gratuit « par manche », plus d'améliorations de parchemins à l'Église ou
  au Sanctuaire, plus de toast « Unité débloquée ». Les HUD d'or et de
  population séparés, le panneau de placement, les aperçus de placement,
  la zone « Vendre » et la barre d'inventaire ont disparu avec eux.
- **Cartes** : pas de succession de cartes prédéfinies distinctes au fil des
  vagues, ni de choix de carte (carte procédurale par run, §6 bis ; arène
  par `?map=arena`).
- **Baliste** : plus de placement manuel de la tour en début de run ; sa
  position vient de la carte (§5).
- **Sauvegarde** : pas de sauvegarde d'une run en cours.
- **Contrôles en bataille** : pas de mode Commandement / Baliste, et la
  touche B n'a plus de fonction. La Baliste ne tire plus au clic gauche,
  seulement avec Q. Il n'y a plus d'indicateur de mode ni de barre de
  recharge séparée en bas à droite : un seul HUD de Baliste (§5).
- **Éditeur** : pas de mode rotation W/E. La rotation se fait par l'anneau
  de sélection et par Ctrl+molette.
- **Tests** : depuis le 2026-11-04, une petite suite existe dans
  `arrow-tactics/tests/` (`npm run test:sim`, `npm run test:game`,
  `npm test` ; voir `ARCHITECTURE.md` §17 et `tests/README.md`). Ce
  n'est pas une couverture complète.
