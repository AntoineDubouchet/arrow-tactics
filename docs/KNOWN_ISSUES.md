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
| KI-47 | Or au sol non ramassé : les tas restent toute la run (aucune disparition) | **Levé le 2026-11-23** (G69, G70 : plus aucun tas au sol, mécanisme supprimé) |
| KI-51 | Baril : pas encore posable dans l'éditeur de maps (`MapDef.destructibles` prêt) | À faire |
| KI-52 | Éditeur : `survivalRules` et niveaux des unités de scénario non modifiables (camps : posables, déplaçables, niveau modifiable depuis le 2026-11-04) | À faire (en partie fait) |
| KI-53 | Sol du plateau en morceaux : ~35 morceaux (169 meshes) ; repeinte de 25 à 47 ms à la pose d'un bâtiment | Limite assumée (à surveiller) |
| KI-55 | Palissade : les vagues frappent le premier mur ou la première porte rencontrés (une porte ouverte les bloque aussi), sans choisir leur cible ; un mur ennemi de carte les bloquerait sans être attaqué | Limite assumée |
| KI-56 | Palissade : éditeur sans retrait d'une porte ni édition partielle d'une ligne (supprimer la ligne entière) ; aucun mur en préparation (legacy) | À faire (si besoin) |
| KI-57 | Palissade : sur un terrain irrégulier, les traverses vont droit d'un bout à l'autre du segment (pieux au sol) ; ombre de contact au pied depuis le 2026-11-07 (`render/contactMap.ts`) | Limite assumée (visuel provisoire) |
| KI-58 | Cartes dessinées : leurs `rock` deviennent des gisements bloquants ; carte générée : placement des gisements changé (mêmes graines, autres cartes) | Limite assumée (2026-11-03) |
| KI-59 | Écurie : modèle KayKit 2 × 3, un peu plat (agrandi de 20 % le 2026-11-21, emprise 4 × 4, G62) ; gisement d'or : pépites procédurales | Écurie : **remplacée** en survie normale par le modèle validé d'Antoine le 2026-11-29 (KayKit en repli seulement) ; gisement : limite assumée |
| KI-60 | Maison B : variante seulement pour les Maisons posées en jeu ; une Maison de scénario de l'éditeur reste A | Limite assumée |
| KI-62 | Tourbillon : rotation du modèle entier (5 tours/s), sans clip dédié (arme et jambes figées dans le clip courant) ; VFX procédural provisoire (arcs, cercle de zone) | Limite assumée (prototype) |
| KI-64 | Villageois : coupe et minage sur les clips Worker du Héros depuis le 2026-11-05 (G43) ; ramassage et dépôt toujours sur la pose de repos, sans geste accroupi dédié | Limite assumée (assets), réduite |
| KI-74 | Montée de niveau : particules et étincelles sous le pixel, caméra orthographique | Confirmé (lecture du code) |
| KI-73 | Placement libre : grille prudente, un passage suffisant mais mal calé peut être fermé pour A* ; plusieurs calculs passent par la boîte englobante d'un bâtiment tourné | Limite assumée ; passages entre deux bâtiments rouverts depuis le 05/12 (KI-175) |
| KI-72 | `camp-boucle.cjs` : 3 vérifications en échec, déjà présentes avant G47 (coffre non exploré à 8 cases, annonce de nettoyage écrasée) | **Corrigé (2026-11-23)** : défaut du jeu, l'annonce « Camp nettoyé ! » était aussitôt remplacée par le « +N or » du ramassage au contact ; les annonces de camp gardent la ligne pendant leur affichage |
| KI-66 | Pathfinding : la grille A* ignore le rayon des corps ; un passage d'une case (posé à la main dans l'éditeur : gisement, arbre, baril contre un obstacle ou une falaise) paraît praticable et le Héros y oscille ; le générateur n'en produit plus (G39) | Limite assumée |
| KI-77 | Barres HTML de combat (vie, mana, files) visibles devant ou à travers un bâtiment qui masque leur porteur | Confirmé (préexistant) ; parking |
| KI-78 | Grand monde (format standard ×20 depuis le 2026-11-19) : préparation ~18 s (cache chaud), faite au lancement depuis le 2026-11-19 (menu en ~3 s) ; tas JS ~225 Mo ; chaque run régénère la carte et reconstruit tout le plateau | Confirmé (mesuré) ; atténué le 2026-11-19 (écran de chargement, préparation à la demande ; durée de préparation inchangée) |
| KI-79 | Éditeur : la carte éditable « Générer » reste à la taille de référence ; un grand monde ne s'ouvre qu'en aperçu (lecture seule) | En partie traité (2026-11-18 : aperçu à toute taille, `generator.area` conservé) |
| KI-81 | Groupe de 20 unités sur le monde ×20 : pics de pas de simulation quand le groupe reçoit un ordre, coût de chaque pas pendant une longue marche, images figées au premier camp découvert ; attente de 8 s aux portes non reproduite | Atténué le 2026-11-19 (mesuré : calcul réduit, comportement identique) ; **passage dans les bois validé par Antoine** dans le scénario essayé (2026-11-19) ; suites : KI-82 |
| KI-82 | Ordres de déplacement successifs : petits arrêts quand un obstacle sépare l'unité de sa destination ; groupe qui se disperse (unités rapides devant) | Arrêts : cause établie et corrigée le 2026-11-19 (mesuré). Dispersion : cohésion souple ajoutée le 2026-11-19 (G57, PROVISOIRE). **Ressenti des deux à valider par Antoine** |
| KI-85 | Ennemis des vagues créés sous les yeux du joueur (anneau d'apparition à 22 cases, dans la zone vue et explorée du camp) | Corrigé (2026-11-20 : cases jamais explorées seulement, mesuré) ; **carte entièrement explorée : vague en attente, cas non résolu, Ouverte (G59)** |
| KI-86 | Minimap, première version : limites (monde entier petit en début de partie, arbres abattus toujours dessinés, pas de repère pour le butin ni les camps) | Largement levée le 2026-11-24 (G71 : vue de départ 36 cases, arbres abattus retirés du fond, camps découverts repérés) ; reste : pas de repère pour le butin ; nouvelle présentation à juger par Antoine |
| KI-88 | Fluidité des grandes cartes : CPU de rendu limitant (état des lumières réévalué et matrices de toute la scène recalculées à chaque rendu, parcours de tout le sol), simulation qui grandit avec le nombre d'entités, compilations de shaders en partie, sol construit en entier au lancement | Diagnostiqué le 2026-11-21 (build de production, mesuré) ; **étape 1 en partie corrigée le 2026-11-21** (état des lumières entre les passes, mises à jour des matrices ; vérifié ; **gain mesuré le 2026-11-23** entre les références figées : CPU par image −25 à −31 %, images/s +31 à +44 %) ; image longue reproductible en bataille (simulation, hypothèse) ; reste du plan Ouvert (G61) |
| KI-89 | Villageois : un clic droit sur un chantier allié (commencé par le Héros, par exemple) ne donnait qu'un déplacement ; rien n'indiquait qu'une unité pouvait le reprendre | Corrigé (2026-11-21, ordre contextuel ; testé en jeu) ; curseur marteau ajouté (G62), **à juger par Antoine** |
| KI-90 | Héros et Villageois construisaient et réparaient à ~0,8 case de l'emprise (coups dans le vide) | Corrigé (2026-11-21, simulation ; mesuré : 0,16–0,20 case) ; **rendu à juger par Antoine** ; Maison et Tour : modèle plus petit que l'emprise (~0,3 case) |
| KI-91 | Départ sans Héros et plusieurs Héros (G63) : or de butin, coffres et objets au sol ramassés seulement par un Héros ; outil `grantXp` sans effet visuel ; renumérotation des noms (aperçu de l'éditeur avec un Héros : corrigé le 2026-11-21) | Limite assumée (2026-11-21), à juger par Antoine |
| KI-103 | `tests/game/nourriture-jeu.cjs` attend « Buisson de baies — 100 nourriture » alors qu'un buisson porte 350 nourriture depuis G72 (décision d'Antoine) : un contrôle en échec, sans rapport avec le jeu | Constaté le 2026-11-24 (G79, test lancé) ; attente à mettre à jour (une ligne), non faite (hors passe) |
| KI-113 | Grand camp (G84, monde de référence) : la Baliste garde sa portée de 22,6 cases, mais l'enceinte passe de 15 à 21 cases de rayon. Depuis sa place, **deux portes sur quatre sont hors de portée** (26,5 et 30,9 cases ; les deux autres à 13,0 et 20,9), aux graines 12345 et 1 : `tests/game/baliste-portee-jeu.cjs` passe au point de départ et dans le monde d'avant (`?monde=`), échoue dans le monde de référence | Confirmé (2026-11-27, mesure du test) ; conséquence du grand camp, **non rééquilibrée** ; **à arbitrer par Antoine** (portée, place de la Baliste, ou règle assumée) ; le test garde son contrat sur le camp standard |
| KI-114 | Monde de référence (G84) : sur 7 graines contrôlées, tous les camps, gisements et la cascade sont joignables depuis le camp, mais quelques trajets passent à **moins de 3 cases de large** le long de l'eau, entre une rivière et le pied d'une paroi (graines 1 et 10 ; 1 case entre deux eaux à la graine 10) ; aux graines 10 et 6, un groupe envoyé de l'autre côté d'une grande paroi voit des places de formation tomber du côté bas. Aux gués, le creux de l'eau s'annule : la surface semble monter vers le gué | Constaté (2026-11-27, `contourner.mts` et `goulets-lieux.mts`, hors dépôt) ; tracé des rivières et profondeur des gués **laissés inchangés à la demande d'Antoine**, décision séparée |
| KI-115 | Transitions de biomes (G84, option `biomes` du monde de référence) : la génération ignore le biome demandé (`?biome=`, sélecteur de l'éditeur) : toute carte est forêt → clairière → plaine sèche ; le paramètre ne change plus que des tirages (rotation du camp, entre autres) et reste noté dans le lien | Confirmé par lecture du code et mesure (`MapDef.generator.biome` vaut `transition`) ; comportement du build 4197 validé tel quel ; **à trancher par Antoine** : garder, ou réserver les transitions aux parties sans biome choisi (`?monde=collines,camp,cascade` donne déjà un monde à un seul biome) |
| KI-116 | Pieux défensifs inclinés (G84) : leurs pointes vont jusqu'à 1,1 case du mur, la zone de dégâts reste à **0,78** case en partie ordinaire (1,1 seulement sous `?essai`) : un ennemi peut se tenir dans les pointes sans être touché. **Portes** : le rendu validé retire les piques des vantaux (état `piques`), mais une porte fermée garde sa zone de dégâts dans la simulation (`sim/systems/wallSpikes.ts`) : dégâts sans pieux visibles devant une porte fermée | Écart voulu pour la portée, en attendant la décision d'Antoine (G84) ; écart des portes hérité du rendu validé depuis le build 4192, **à juger** (retirer la zone des portes, ou redessiner leurs piques) |
| KI-117 | Tests de jeu liés au camp standard (cadrages, rayons de vision, position du feu, portée de la Baliste, camp de départ de l'éditeur) : épinglés au monde d'avant par `monde=` depuis G84 (liste dans `arrow-tactics/tests/README.md`) ; leur contrat n'est donc plus vérifié dans le monde de référence, que couvrent `construction-jeu`, `depart-jeu`, `depart-sans-heros-jeu`, `placement-jeu` et les tests restés sans `monde=` | Dette (2026-11-27) ; à reprendre si le grand camp est confirmé |
| KI-118 | Lectures de l'adresse hors de `main.ts` introduites par le chantier G84 : `config/terrainElevation.ts` (`?hauteur=`), `data/buildings.ts` (taille de la Maison selon `monde`), `render/essaiG84.ts`. Dans le Worker de génération l'adresse est vide : sans effet aujourd'hui (aucune de ces valeurs n'entre dans la génération), mais fragile | Dette (2026-11-27) ; piste : porter ces choix par `MapDef.generator` |
| KI-119 | Éditeur, monde d'avant (`?monde=`) : le premier « Générer » bloque la page 25 à 30 s (compilation d'une variante du shader du sol, cache des shaders froid ; pile arrêtée dans l'édition des liens d'un programme WebGL). 3 s dans le monde de référence, 7 s au point de départ `55ae9ac` ; 24 s déjà dans le build de recherche 4197 avec `essai=tout&monde=` (mesures du 2026-11-27, Edge sans fenêtre, carte × 1, graine 12345) | Confirmé (2026-11-27) ; coût du code de rendu G84, pas de la dernière passe des chemins ; sans effet en partie (shaders préparés derrière l'écran de chargement) ; `tests/game/editeur-procedural.cjs` attend 120 s ; piste : préchauffer cette variante à l'ouverture de l'éditeur |
| KI-120 | `tests/game/pieux-defensifs-jeu.cjs` et `tests/game/porte-jeu.cjs` échouent depuis l'intégration G84 (ils passent au point de départ `55ae9ac`), dans tous les mondes et même en rendu témoin (`essai=1`) : ils lisent la structure de la scène (maillages `palisade_spikes`, vantaux `…_door_left/right`, boîtes des montants) et y trouvent aussi les maillages du rendu intégré (rondins 30 % plus hauts, portes redessinées, piques retirées des vantaux, pieux inclinés), cachés ou montrés selon les réglages | Confirmé (2026-11-27) ; le rendu des palissades a changé à dessein : **contrats à réécrire** pour le nouveau modèle (non fait dans la passe) ; la règle de dégâts des pieux reste couverte par `tests/sim/pieux-defensifs.mts` (OK) |
| KI-121 | Touffes de bord des chemins (G84, passe du 2026-11-27, `render/pathMask.ts`, `render/grassTufts.ts`) : aucun script de `tests/game` ne fixe encore leur contrat (emplacements hors des seuils, des portes et du feu ; ombre de contact seulement sous une touffe en place ; retrait sous une emprise ; touffes lointaines inchangées quand la terre d'une construction s'ajoute). Ces points ont été contrôlés par un script ponctuel hors dépôt (`touffes-bord.cjs`, graines 5 et 12, jour et nuit, monde d'avant en désert), le matin puis l'après-midi du 2026-11-27 (touffes réduites à un tiers de case et ramenées au ras du bord : elles ne couvrent plus la moitié d'un chemin étroit) | Dette de test (2026-11-27) ; valeurs provisoires, rendu **à juger par Antoine** avant d'écrire le test (`DESIGN_DECISIONS.md` G84) |
| KI-122 | **Brume dans le camp à la vue d'ensemble** (rendu officiel : `render/groundMist.ts`, `render/mistClouds.ts`, décisions A5 et A6). Au dézoom maximal, à l'instant de la capture d'Antoine du 2026-11-27 à 14:18 (les nappes dérivent selon l'horloge de la page : 552 s ce jour-là), le voile couvre **45 à 50 %** de la couleur de l'herbe à découvert dans l'enceinte (25 à 40 % en début de partie ; bien moins près des bâtiments, où joue la clairière). La maquette qu'il a donnée comme cible pour les chemins, construite sur cette même capture, n'a **aucune brume dans le camp** : c'est le premier écart entre le jeu et elle. Sans brume, la terre du jeu a la clarté de celle de la maquette ; avec, elle pâlit et son liseré s'efface. Les deux brumes y contribuent et se cumulent (même vue, même instant, quatre zones d'herbe) : les nappes seules voilent 13 à 43 %, le voile au sol seul 0 à 36 % (par plaques), les deux ensemble 44 à 50 % à découvert et 13 % près des maisons ; avec `mistClouds=subtle`, 25 à 42 % | **Tranchée par Antoine le 2026-11-28** : brume retirée de l'intérieur de l'enceinte, toutes couches (brume au sol, nappes, brume de distance), toits et pieds des palissades compris, même sous une nappe extérieure ; courte bande d'air clair au-dehors (1,6 case), puis retour progressif de la brume sur le tracé de l'enceinte (`render/mistClearance.ts`, `DESIGN_DECISIONS.md` A6 et G84 « Air clair dans l'enceinte »). Mesure à l'instant de sa capture de 14:18 : dans l'enceinte, image identique au rendu sans brume (99,9 % des pixels à 1 niveau près). Valeurs provisoires, à juger (ancienne question : garder, alléger dans la zone visible, ou retirer de l'enceinte) |
| KI-123 | « Plaine minérale » (sols d'essai en situation, `render/essaiSols.ts`) : le sol sableux y est reconnu à sa **couleur** (rouge nettement au-dessus du bleu), pas à sa matière. La terre ocre des chemins du camp passait ce test : depuis l'intégration G84, la plaine minérale la recouvrait par plaques de plusieurs cases (teinte et grain d'une autre matière, à la même clarté, jusqu'à 85 %), d'où des portions de chemin beiges et tachetées parmi des chemins orange. Corrigé pour la terre dessinée par le champ des chemins (2026-11-27, `esSandy` exclu là où `essaiPathCouv` vaut 1). Le test reste fait sur la couleur : tout autre sol ocre dessiné par le matériau du sol naturel le passerait de même | Dette (2026-11-27) ; à refaire d'après la matière du lieu si un autre cas apparaît. Constat fait parce qu'Antoine préférait la teinte d'une de ces portions (`DESIGN_DECISIONS.md` G84, Chemins) |
| KI-124 | Bâtiments d'atelier (aperçu G85, `batiments=atelier`) : un modèle **n'est pas mis à l'échelle de son emprise** (les modèles achetés le sont). Un modèle plus grand que l'emprise déclarée déborde sur ses voisins et sur les chemins sans que la pose le sache. Sans collisions, l'emprise du fichier (`emprise`) ne sert qu'au cadre dessiné dans l'atelier : c'est l'emprise du bâtiment du jeu (`data/buildings.ts`) qui fait foi en partie (Maison, Auberge, Baliste). **Depuis le soir du 2026-11-28, un modèle à collisions (le forum de l'Hôtel de ville) fait de son emprise l'emprise réelle** (`config/buildingPlans.ts`). Le niveau visuel de l'aperçu change la géométrie en place, mais ni l'anneau de sélection ni la barre de PV ne suivent une hauteur nouvelle : au niveau 10, la barre de PV de l'Hôtel de ville (hauteur 3,4 de `data/buildings.ts`) passe dans le fronton (3,9) | Limites assumées de la première passe (2026-11-28) ; pistes : avertir dans l'atelier quand une pièce sort du cadre, hauteur de la barre de PV tirée du modèle au niveau montré |
| KI-125 | Atelier de bâtiments (G85) : la variante d'essai (« Essayer dans le camp ») est rangée dans le stockage local du navigateur, **propre à chaque adresse** (port compris) : un modèle essayé sur un aperçu servi sur un port n'existe pas sur un autre. Rien n'est écrit dans le dépôt ; un modèle exporté ne devient celui du jeu qu'en remplaçant à la main son fichier dans `public/batiments/` | Limite assumée (2026-11-28) : l'export / import par fichier est le chemin durable |
| KI-126 | Bâtiments d'atelier (G85, reprise du 2026-11-28) : (1) l'auvent en L de l'Hôtel de ville est fait de pans rectangulaires ; à l'angle, le pan du fond passe par-dessus celui du côté (pas de croupe : le kit n'a pas de pan coupé en biais), la panne du fond masque le jour entre les deux ; (2) la Baliste ne se désigne que par son emprise au sol (règle du jeu d'avant, `pickBattleInspectableBuilding`) : un clic sur son arc ou son plancher, dont le point au sol tombe derrière l'emprise, ne la sélectionne pas — comme sur la tour de pierre du jeu ordinaire ; (3) un fichier de version 2 (nouvelles formes) n'est pas lisible par un build d'avant la reprise (4204) : il le refuse avec un message de version | Limites assumées (2026-11-28) ; (1) piste : une forme de pan à bord biais ; (2) inchangé, à juger avec le modèle bas de la Baliste ; (3) attendu d'un format versionné |
| KI-127 | Forum de l'Hôtel de ville (aperçu G85, soir du 2026-11-28) : (1) le **feu n'a pas de collision** (comme au camp du jeu) ; la cour tournée de 45 degrés ne garde, sur la grille de navigation, qu'une chaîne de cases dans l'axe, qui passe par le feu. Le dépôt (côté droit) et l'apparition des recrues (côté gauche, au fond) sont posés pour que les trajets les rejoignent en ligne droite par les couloirs latéraux, à plus d'une case du centre du feu. Mais une unité qui suit A* dans la cour (ordre de déplacement vers un point derrière le feu, poursuite) peut passer sur le feu ; une collision du feu fermerait la cour sur la grille à cette orientation. (2) Le plan au sol (collisions, dépôt, recrues) est lu **au lancement de la partie** : un modèle essayé dans le camp (« Essayer dans le camp ») l'applique, mais un changement de modèle en cours de partie ne déplace pas les murs. (3) L'éditeur de cartes et « Tester le scénario » n'emportent pas les plans (`MapDef.startingBase.plans` n'est pas sauvegardé par l'éditeur). (4) Un build d'avant (4204, 4205) refuse un fichier de version 3 (message de version) | Limites assumées (2026-11-28) ; (1) **à juger par Antoine** (collision du feu, ou cour plus large) ; (2) à (4) attendus de l'aperçu |
| KI-128 | Forum et Maison dans le jeu ordinaire (G85, soir du 2026-11-28) : (1) les scripts de `tests/game` qui touchent l'Hôtel de ville, les Maisons ou le camp de départ (une trentaine, dont ceux épinglés au monde d'avant `monde=`, KI-117 : le forum s'y applique aussi) **n'ont pas été relancés** ; certains supposent l'Hôtel de ville 4 × 4 du modèle acheté, son dépôt au bord de l'emprise ou le grand camp (`townhall-face-jeu`, `recolte-jeu`, `depart-jeu`, `noyau-jeu`, `villageois-jeu`…) ; seul `atelier-batiments.cjs` a été relancé, adapté au nouveau contenu de la Maison (sa pièce de toit du niveau 1 est une dosse) ; (2) un Hôtel de ville posé comme bâtiment de scénario dans l'éditeur prend le modèle du forum mais garde l'emprise 4 × 4 des données (les cartes de l'éditeur n'emportent pas de plan au sol, KI-127) | Dette de test et limite assumées (2026-11-28) ; à reprendre à la prochaine passe de tests |
| KI-129 | Auberge validée dans le jeu ordinaire (G85, nuit du 28 au 29/11) : (1) sa **façade donne sur la cour du camp** (preset `village`, façade vers +z local, comme avant), où passe son chemin, et tourne avec le camp : selon la rotation du camp, la caméra de départ la voit de face (rotation 0), de trois quarts (3), de flanc (1) ou de dos (2). Graine 5 en prairie (rotation 1), elle regarde vers la gauche de l'écran : l'enseigne (tonnelet à sa potence) se lit de profil, mais le **comptoir est caché** derrière le bâtiment ; il se voit en tournant la caméra d'un quart de tour (18 appuis sur la flèche gauche) ; (2) les scripts de `tests/game` qui touchent l'Auberge (`auberge-heros-jeu`, `construction-jeu`, `depart-jeu`, `noyau-jeu`, `placement-jeu`, `ralliement-ressource-jeu`…) n'ont pas été relancés (KI-128) ; (3) le lecteur des modèles garde désormais les tailles au millième (une pièce de 0,009 case était lue à 0,01) ; les champs de taille et la poignée de l'atelier gardent leur plancher de 0,01 à l'édition | (1) **à juger par Antoine** : garder la façade vers la cour, ou tourner l'Auberge vers la caméra de départ comme l'Hôtel de ville (`faceCamera`, biais de 27 degrés ; son chemin suivrait sa façade) ; (2) dette de test (2026-11-29) ; (3) limite assumée |
| KI-130 | Palissade et porte validées sur les pièces de mur (G85, nuit du 28 au 29/11, `render/wallModels.ts`) : (1) **adaptation à la longueur** par étirement le long de l'axe : de part et d'autre des portes du camp, les segments de 2,9 cases prennent deux modules resserrés à 0,72 (pieux plus fins, pierres plus courtes, deux contreforts) ; une porte du joueur posée sur un long segment est étirée d'autant (jusqu'à 1,6 fois pour un segment de 3,9 cases : arc élargi) ; (2) **onglets** seulement entre deux pièces vivantes qui partagent un bout ; carrefour de trois pièces ou plus, et jonction en T, sans onglet ; angle très aigu : cisaillement plafonné (petite fente) ; une pièce détruite laisse à ses voisines leur bout taillé ; (3) les **battants sont rigides**, posés au sol le plus bas sous leurs gonds : sur une pente le long de la porte, leur pied s'enfonce du côté haut ; (4) **aux niveaux élevés** (aperçu seulement aujourd'hui), barre de PV de la pièce (hauteur des données : 1,4 et 2,5) sous le haut du mur (jusqu'à 3,6 et 4,2) ; les pieux défensifs, plantés à 0,14 de l'axe, sortent du parement de pierre dès le N4 ; (5) la lumière des torches de porte (`render/warmLights.ts`, `gateTorchPositions`) garde la position de la porte procédurale (jusqu'à 0,2 case de la torche dessinée) ; (6) scripts de `tests/game` qui lisent la structure de l'ancienne palissade ou de sa porte (`porte-jeu`, `pieux-defensifs-jeu` déjà en KI-120, `tir-palissade-jeu`, `construction-jeu`, `reprise-chantier-jeu`, `standard-jeu`…) **non relancés** ; (7) **raccord battant / poteau** : battants 0,17 à 0,19 case devant leurs poteaux sans les recouvrir (bande de sol visible à la caméra de départ, battant ouvert 0,27 case devant son poteau au N1) ; **corrigé le 2026-11-29 dans le modèle de la porte** (montant d'appui contre chaque poteau, planche de rive qui le recouvre, gond sur cette ligne d'appui ; barre de gond du N2 coupée en gond fixe et penture qui suit le battant). Restes : aux N7 à N10, au lacet de 45° seulement, un fil de 0,014 case ; une porte posée par le joueur sur un long segment (étirée jusqu'à 1,6 fois) n'a pas été regardée ; l'atelier montre les battants fermés seulement (le jeu et l'atelier lisent le même fichier) | (1) à (5) limites assumées de la première passe (2026-11-29) ; (1) et (4) **à juger par Antoine** avec la progression des niveaux ; (6) dette de test ; (7) corrigé (2026-11-29) ; montant et rive ajoutés à son modèle, **à juger par Antoine** dans l'atelier |
| KI-131 | Caserne validée en 4 × 4 (G85, nuit du 28 au 29/11) : (1) `tests/sim/navigation-boucle.mts`, cas « destination dans un bâtiment » (Caserne) : l'ordre se termine en **8,97 s**, le test attend moins de 8 s ; il était calibré sur la Caserne 3 × 3 (5,97 s) ; l'Écurie et l'Hôtel de ville, déjà en 4 × 4, mettent aussi 8,97 s ; (2) **fantôme de pose** : la plaque 4 × 4 et l'abri se lisent, les mannequins, fins et translucides (rendu commun des fantômes), à peine ; (3) **sortie des recrues** devant l'entrée : Caserne tournée de 45° ou 135°, la première case libre est à 1,5–1,8 case de l'axe de la porte (la boîte englobante d'un bâtiment tourné écarte les cases proches de la façade), toujours devant la façade ; à 0°, 90°, 180°, 270° : dans l'axe (0,1 à 0,3 case) ; (4) une carte de l'éditeur qui contenait une Caserne de scénario la charge désormais en 4 × 4 au même centre : un voisin posé à moins d'une demi-case pourrait la chevaucher (hypothèse, non vérifiée) ; (5) scripts de `tests/game` non relancés pour cette passe (aucun ne pose de Caserne) ; de `test:sim`, seuls `file-prod`, `placement-libre`, `construction-reprise`, `couts`, `noyau-depart`, `modernisation` (conformes) et `navigation-boucle` (1) ont été lancés ; (6) le drapeau des N9 et N10 qui semble traverser le toit est laissé tel quel : retouche d'Antoine dans l'atelier | (1) dette de test, **choix d'Antoine** : prendre un bâtiment 3 × 3 pour ce cas (Scierie ou Camp de mineur ; le Camp d'archerie est en 4 × 4 depuis le 29/11), ou accepter 9 s pour les 4 × 4 ; (2) et (3) **à juger par Antoine** ; (4) hypothèse ; (5) dette de test ; (6) retouche d'Antoine |
| KI-132 | Camp d'archerie validé, le Guet du Chêne, en 4 × 4 (G85, 29/11) : (1) **visuel au rang** pour le seul Camp d'archerie (`BuildingDef.modelLevelFollowsRank`) ; la Caserne, dont le N2 existe aussi, garde le niveau visuel commun (N1 en jeu) ; la décision du 29/11 sur les rangs partagés N1 → N10 de tous les types n'est pas appliquée ; (2) au zoom habituel, le passage au N2 se lit surtout au plancher de la ligne de tir (changement de son modèle, discret à cette distance) ; (3) **sortie des Archers** : comme la Caserne, à 1,5–1,9 case de l'axe du seuil quand le camp est tourné de 45° ou 135°, toujours devant la façade ; (4) vignette du menu et de la fiche : une par rang montré, construite à la demande à son premier affichage après l'achat ; (5) **tests** : de `test:sim`, `couts`, `nourriture-couts`, `echelle-combat`, `modernisation`, `technologies`, `file-prod`, `placement-libre`, `construction-reprise`, `noyau-depart` conformes, `navigation-boucle` (1 échec, déjà KI-131, cas de la Caserne) ; aucun script de `tests/game` relancé (`forge-jeu.cjs` touche le Camp d'archerie) ; (6) non observé en navigateur : un camp attaqué (vérifié hors navigateur seulement), un camp détruit, d'autres graines ou biomes, la nuit | (1) **décision d'Antoine** (relier la Caserne : une ligne de données) ; (2) **à juger par Antoine** ; (3) à juger ; (4) comportement voulu ; (5) dette de test ; (6) non observé |
| KI-134 | Forge validée et vitesse des améliorations (G85, 29/11) : (1) **durée fixée à la commande** : un rang de Forge qui se termine n'accélère pas une commande déjà en file (choix d'essai ; point ouvert de l'audit) ; (2) la **Baliste** et la **Tour** comptent parmi les montées de rang accélérées ; les unités ne le sont pas ; (3) **tarif** repris du Camp de mineur (10 × (r − 1) or + 20 × (r − 1) pierre), PROVISOIRE ; (4) le rang reste acquis si toutes les Forges disparaissent (point ouvert de l'audit) ; aucun niveau de ville requis ; (5) **foyer** sans lumière (braises et flammes seulement) ; sur sa planche, Antoine montre une lueur orange au sol ; (6) barre de PV à 2,1 : à 1,2 au-dessus du toit au N1 ; (7) **tests** : de `test:sim`, `couts`, `nourriture-couts`, `modernisation`, `technologies`, `pieux-defensifs`, `file-prod`, `chemins-village`, `construction-reprise`, `placement-libre`, `noyau-depart`, `hotel-de-ville`, `economie`, `demarrage-economie`, `cargo` conformes ; de `tests/game`, `forge-jeu` et `prechauffage-jeu` conformes ; les autres scripts non relancés ; (8) non observés dans le navigateur (vérifiés hors navigateur) : rang N3 et plus acheté en partie, Pieux défensifs accélérés, Forge détruite (foyer retiré), Forge tournée ; ni la nuit, ni d'autres graines ; la Scierie n'a pas été recontrôlée à part (même bouton, même code que la Forge) | (1), (2), (3), (4) **décisions d'Antoine** ; (5), (6) **à juger par Antoine** ; (7) dette de test ; (8) non observé |
| KI-135 | Pause au clic de pose (29/11) : (1) le correctif reprend le fond du village seulement si le rectangle du champ ne change pas : une pose qui l'élargit (loin du village) recalcule tout le champ, comme avant ; (2) préchauffage du chantier : seule la variante des bâtiments d'atelier (matériau commun) est préparée ; le premier chantier d'un bâtiment au modèle acheté (Tour, Sanctuaire, Église, Mine ; l'Écurie est d'atelier depuis le soir du 29/11) peut encore compiler la sienne ; un second programme (texturé, 20 Ko de source) se compile 0,1 à 0,3 s après la première pose, sans image longue mesurée (plus longue image : 104 à 129 ms) ; (3) mesures en Edge sans fenêtre, cache des shaders vide à chaque lancement : pire cas ; non mesuré dans la fenêtre d'Antoine | (1), (2) limites connues ; (3) non observé |
| KI-136 | Écurie validée et vitesse de déplacement (G85, 29/11) : (1) **tarif** prolongeant le N2 (20 × (r − 1) or + 60 × (r − 1) nourriture), PROVISOIRE ; (2) le facteur s'applique à la vitesse **finale** du Paladin (niveau et équipement compris) : il marche ×1,05 au N2 comme les autres ; lu « 5 % de la base du kit », il gagnerait un peu moins ; (3) le **cycle de marche** des modèles n'est pas accéléré avec la vitesse (comme avant pour le +5 % du Cavalier) : au N10 (×1,45), les pieds peuvent sembler glisser ; non observé de près ; (4) le rang reste acquis sans Écurie (règle commune des rangs) ; (5) barre de PV à 3,2 : à 1,8 au-dessus du toit au N1 ; (6) **tests** : de `test:sim`, `modernisation` et `technologies` (assertions des +120 PV remplacées), `nourriture-couts`, `couts`, `vitesse`, `heros-niveaux`, `ville-heros`, `effets-arme`, `deplacement-groupe` conformes ; les autres scripts non relancés ; aucun script de `tests/game` relancé (parcours ciblé sur le build livré à la place) ; (7) **pause au premier fantôme de pose** (antérieure à cette passe, mesurée aussi sur le build de la Forge avec la Caserne) : la première apparition, dans une partie, du fantôme d'un bâtiment d'atelier compilait sa variante translucide sans brume (134 Ko), ~1,4 s en Edge sans fenêtre, cache de shaders vide ; **corrigé le 2026-11-30** (demande d'Antoine) par un fantôme de Maison préchauffé derrière l'écran de chargement : plus longue tâche 66 à 77 ms à l'apparition (Écurie, Caserne), chargement plus long d'environ 1 s ; le clic de pose lui-même reste court (Écurie : plus longue image 135 à 250 ms) ; (8) non observés : Écurie détruite, nuit, autres graines, la fenêtre d'Antoine | (1) PROVISOIRE ; (2), (3), (5) **à juger par Antoine** ; (4) décision commune des rangs ; (7) corrigé (2026-11-30) |
| KI-137 | Rangs de tous les bâtiments (30/11) : (1) **tarifs** PROVISOIRES du matin (Maison et murs : 10 × (r − 1) or + 20 × (r − 1) bois ; Hôtel de ville : pierre ; Auberge : 30 × (r − 1) nourriture), remplacés le soir par le barème des rangs (KI-138) ; (2) vitesses de recrutement **additionnées** sur la base (Hôtel de ville + Auberge), durée fixée à la commande ; Auberge N10 : recrutements ÷2,8, levier fort ; (3) « récupération des ressources » de l'Hôtel de ville lue comme le **geste de récolte** des Villageois (pas la marche ni le dépôt, pas le Héros) ; (4) +15 % de PV pour les seuls rangs de type : la Tour garde +120 PV par niveau ; Caserne, Camp d'archerie, Sanctuaire gagnent 15 % à leur N2 et restent plafonnés au N2 ; (5) un seul rang pour toutes les pièces de mur ; acheté depuis une pièce, perdu si elle est détruite pendant l'amélioration (comme les autres files) ; (6) plan au sol du forum fixe d'un niveau à l'autre : le N10 n'a pas été inspecté de près ; (7) **tests** : `test:sim` complet, 53 scripts sur 56 conformes ; `baies` (KI-107), `navigation-boucle` (KI-131) et `depart-camp` (graine 2024, un gisement non atteint) échouent à l'identique sur `89b137d` ; `noyau-depart` et `technologies` mis à jour pour la nouvelle règle ; aucun `test:game` relancé ; (8) non observés : rangs N3 et plus achetés en partie, Maison détruite pendant une amélioration, nuit, autres graines, fenêtre d'Antoine | (1), (6) **à juger par Antoine** ; (2), (3), (4), (5) choix de la passe sur ses décisions |
| KI-138 | Barème des rangs, niveau de ville requis, vague 1 à 300 s (30/11) : (1) barème PROVISOIRE (100 + 80 au N2, +120 et +40 par rang) ; (2) la **Tour** (niveau propre, 5 or doublés ; au barème en pierre + or depuis la passe suivante, KI-139), la **Mine** (retirée du jeu le 2026-11-30, KI-141) et la **Baliste** gardent leurs prix et ne demandent aucun niveau de ville ; (3) la recherche **Entraînement des hommes d'armes** coûte encore 40 nourriture ; (4) l'XP de la ville ne venait que des ennemis tués (aucun rang avant les premiers combats ; depuis la passe suivante, les dépôts des Villageois en donnent aussi, KI-143) ; (5) `tests/game/standard-jeu` : le contrôle « monde généré dans un Worker identique au fil principal » échoue (environ 1 200 à 1 400 caractères d'écart), **à l'identique sur `60790a9`** : défaut antérieur, non lié à cette passe ; les autres contrôles passent, dont « Vague 1 · dans 300 s » ; (6) **tests** : `test:sim` complet, 53 scripts sur 56 (mêmes 3 échecs antérieurs que KI-137) ; `nourriture-couts`, `technologies` et `echelle-combat` mis à jour | (1), (2), (3), (4) **à décider ou à juger par Antoine** ; (5) défaut antérieur à examiner |
| KI-139 | Tour N1 à N10 (30/11) : (1) valeurs PROVISOIRES : +5 % de dégâts et de vitesse de tir, +1 flèche par rang ; au N10, 10 flèches et environ 252 dégâts/s au total (21 fois le N1), à juger en partie face aux vagues ; (2) **vision** : +2 cases par rang à tous les bâtiments terminés, murs compris (N10 : +18, une Maison voit à 22 cases) ; le brouillard recule largement autour du camp, à juger ; (3) **barre de PV** de la Tour fixe à 3,4 alors que le modèle monte de 2,5 (N1) à 4,5 (N10) : non observée ; (4) **départ des flèches** par rang (1,9, 2,75, 3,8) réglé d'après les plateformes du modèle, vu seulement sur une vue de salve au N10 ; (5) une Tour d'une ancienne sauvegarde ignore son ancien niveau propre (le rang du type s'applique) ; (6) **tests** : `tour-rangs` (nouveau) et `echelle-combat` mis à jour ; `test:sim` complet, 54 scripts sur 57 (mêmes 3 échecs antérieurs) ; contrôle en partie sur le build servi | (1), (2) **à juger par Antoine** ; (3), (4) à regarder en partie |
| KI-140 | **Butin des Maraudeurs de vague** (constat de lecture du code, 30/11, en dressant le tableau d'équilibrage) : `World.spawn` donne aux ennemis la table de butin de leur type (`ENEMY_LOOT_TABLES.maraudeur`, 12 %) ; `spawnEnemyReinforcements` (`main.ts`) la remplace ensuite par celle de leur **rôle** (`ENEMY_LOOT_TABLES.fantassin`), qui n'existe pas : seuls les Maraudeurs des camps peuvent lâcher un objet. Non corrigé, non observé en partie | **à confirmer par Antoine** (voulu ou non) |
| KI-141 | Mine retirée du jeu (30/11) : (1) **plus de revenu d'or passif** (3 à 7 or par minute et par Mine) : l'or vient des gisements récoltés (or extrait, Camp de mineurs), des barils et de l'or de départ, à juger en partie (prix en or des bâtiments, des recrues et des rangs) ; (2) les décors KayKit « Mine (bleu) » et « Mine (rouge) » de l'éditeur restent posables comme simples décors ; (3) une carte qui posait une Mine la perd au chargement (journal) ; (4) **tests** : `couts` (contrôle du retrait ajouté) et `nourriture-couts` mis à jour | (1) **à juger par Antoine** ; (2) **à confirmer par Antoine** (garder ou retirer ces décors) |
| KI-142 | Portée 25 et vagues en file d'attente (30/11) : (1) la **Tour tire au-delà de sa vision** au N1 (vision 18, portée 25 ; la Baliste en AUTO ne vise que ce que le camp voit, la Tour vise tout ennemi à portée) ; (2) le **cercle de portée** (25 cases) dépasse l'écran au zoom habituel ; vu seulement sur les vues du contrôle ; la fiche de la Baliste (« 25 cases ») n'a pas été lue en partie ; (3) **vagues** : la suivante part 110 s après le lancement de la précédente ; deux vagues peuvent se cumuler si le joueur tarde ; les paliers de talents comptent une vague quand la suivante part (avant : quand elle était repoussée) ; (4) **tests** : `vagues-file` (nouveau), `tour-rangs`, `noyau-depart`, `echelle-combat`, `placement-libre` mis à jour ; `test:game` non lancés | (1), (3) **à juger par Antoine** |
| KI-143 | XP de la ville au dépôt (30/11) : (1) 1 XP par 10 ressources déposées par un Villageois (lecture retenue : reste gardé, quantité portée avant bonus, toutes ressources, pas le Héros) ; (2) **équilibrage** : environ 3,7 XP par minute avec les 2 Villageois de départ, davantage avec plus de Villageois ; les rangs (niveau de ville requis) arrivent sans combat ; à juger ; (3) aucun « +1 XP » affiché au dépôt (seule la barre d'XP de la ville monte) ; (4) **tests** : `xp-depot` (nouveau) ; contrôle en partie sur le build servi | (1), (2), (3) **à juger par Antoine** |
| KI-144 | Champ de la Maison (30/11 ; remplace l'essai Ferme du même jour) : (1) valeurs PROVISOIRES (60 bois, rang N2, 3 s par unité, 2 Villageois au plus ; mesuré en partie : 20 nourriture en 60 s de simulation avec deux Villageois partis du camp, environ 40 par minute en régime d'après l'essai Ferme) ; (2) **la nourriture suit le nombre de Maisons cultivées** et le champ est sans limite : la pression qui fait sortir du camp baisse, à juger ; (3) **zone de pose 4 × 4** par Maison : ville plus serrée ; la fiche affiche toujours « Emprise 2 × 2 cases » (l'emprise réelle), sans mention de la parcelle ; (4) champ **praticable** : les unités le traversent, les récolteurs se tiennent sur son pourtour (rectangle aligné sur les axes pour une Maison tournée) ; (5) **modèle** : premier jet généré (91 pièces, environ 9 000 sommets par champ), à retoucher par Antoine ; (6) culture **immédiate** au clic (aucune durée) ; (7) Maisons du camp de départ rapprochées du centre de 2 cases (presets `village` et `grand-camp`) : sur la graine 5, champs à 1,15 et 7,9 cases de la palissade, chemins inchangés à l'œil ; autres graines et rotations du camp non regardées ; (8) **tests** : `champ-maison` (nouveau, remplace `ferme`), `couts` et `placement-libre` mis à jour (la géométrie générique de pose porte sur la Forge) ; `test:sim` complet, mêmes 3 échecs antérieurs ; parcours en partie sur le build servi (fiche N1, rang N2, culture, récolte, pose refusée sur un champ et acceptée ailleurs) ; aucun script de `tests/game` relancé | (1), (2), (3), (4), (6) **à juger par Antoine** ; (5) à retoucher ; (7) non observé ailleurs |
| KI-145 | Nouvel Hôtel de ville « tour de guet » (30/11, modèle d'Antoine) : (1) **plan au sol nouveau** (sept rectangles de collision, dépôt et apparition des recrues devant la porte, feu à l'avant gauche) : vérifié en partie sur une minute au départ (graine 5, prairie : 20 bois et 10 pierre déposés, comme avec le forum ; aucun Villageois dans un mur sur 466 relevés ; une recrue apparaît devant la porte et sort sans traverser de mur) ; (2) **hauteur** 5,1 au N1 et 8,0 au N10 (3,9 pour le forum) : la tour peut masquer ce qui est derrière elle avec la caméra de départ ; (3) 3 610 pièces : au N10, 74 000 sommets (21 000 pour le forum), géométrie construite en 16 ms (Node) à chaque changement de rang ; (4) **tests** : aucun script de `tests/game` relancé (une trentaine touchent l'Hôtel de ville ou le camp, KI-128) ; `test:sim` n'est pas concerné (le plan n'est lu que dans la page) ; (5) non observé : une attaque ennemie de l'Hôtel de ville, une vague, d'autres graines ou biomes, la nuit | **Modèle remplacé le 2026-12-04** par la maison forte (KI-150) ; avant : (1) vérifié ; (2) à juger ; (3) mesuré ; (4) dette de test ; (5) non observé |
| KI-146 | Baliste en dix niveaux (30/11, générée, **validée par Antoine** et passée en survie normale le même soir) : (1) dessin (814 pièces : pilotis N1-N2, échafaudage N3-N4, tour de bois N5-N6, base de pierre N7, tour de pierre N8-N10 ; 0,96 → 3,66 de plate-forme, 5,36 de haut au N10 avec l'étendard) ; (2) l'**engin FBX** est posé sur le pivot du niveau et se trouve, pour la plupart des niveaux, à moins de 0,1 des garde-corps ou merlons les plus proches quand il tourne : rayon libre mesuré autour du pivot sur la hauteur de l'engin de 1,11 à 1,27 selon le niveau, pour un rayon balayé estimé à 1,07 par la boîte de l'engin (son maillage réel n'a pas été mesuré) ; (3) l'échelle (N1-N4), la plinthe (N8-N10) et les degrés (N10) **débordent de l'emprise** de 0,08 à 0,31 : purement visuel, une unité peut les traverser ; (4) **rangs N1-N10 branchés** le même soir (KI-147) : en survie normale, le modèle suit le rang (pilotis et engin à 0,96 au N1 au lieu de 3,04 sur l'ancienne tour, 3,66 au N10) ; la barre de vie reste à 1,25 au-dessus de l'engin (2,21 au N1, 4,91 au N10) et la fumée de dégâts relit la taille du modèle à chaque niveau ; **tir brutal pas encore fait** (cadence et dégâts de base inchangés, pas d'étourdissement) ; (5) le correctif de l'engin (le kit crée un groupe « tourelle » vide dès qu'il y a un pivot) s'applique aussi à l'atelier de bâtiments ; (6) en survie normale (graine 5, prairie) : modèle N1 en scène, engin sur la plate-forme, fiche identique à l'ancienne, un tir manuel observé (engin tourné vers la cible, carreau en cloche jusqu'au sol) ; non observés : une vague, la nuit, d'autres graines ou biomes ; aucun script de `tests/game` relancé | (1) **validé par Antoine** ; (2) mesuré ; (3) constaté ; (4) rangs faits, tir brutal à faire ; (5) vérifié (captures) ; (6) non observé |
| KI-147 | Rangs N1 à N10 de la Baliste (30/11, décisions d'Antoine, valeurs PROVISOIRES) : (1) **équilibrage** : le rang donne +10 % de dégâts du carreau et +15 % de PV (au lieu de +20 % de cadence et +240 PV par niveau, +12 dégâts tous les 3) ; tant que le tir brutal n'est pas fait, la Baliste est **plus faible à niveau égal** qu'avant (Niv. 5 : environ 15 dégâts/s et 960 PV, contre 28 dégâts/s et 1 560 PV) et ses rangs coûtent bien plus cher (N2 : 100 pierre + 80 or, au lieu de 1 or) ; (2) une sauvegarde au Niv. 2 à 5 de l'ancienne amélioration garde son niveau, avec les effets des rangs ; (3) la **fumée de dégâts** des autres bâtiments dont le modèle suit le rang (Camp d'archerie, Scierie…) garde la taille de leur modèle à leur première fumée (même mécanisme, corrigé pour la Baliste seulement, non observé pour eux) ; (4) **tests** : `baliste-rangs` (nouveau), `technologies`, `modernisation`, `echelle-combat` mis à jour ; `test:sim` complet, 58 scripts sur 61 (mêmes 3 échecs antérieurs) ; `forge-jeu` mis à jour : sa partie Baliste passe en jeu (bouton, débit, Niv. 2, 690 PV, rang suivant), puis le script échoue sur le prix du Camp d'archerie, attente restée à « 50 nourriture, 20 or » depuis le barème des rangs (antérieur à cette passe, non corrigé) ; (5) contrôle en partie sur le build servi (graine 5, prairie) : N1 à N10 commandés depuis la fiche, modèle, engin, PV, prix débités, fiche au N10 ; non observés : une vague, la nuit, d'autres graines | (1) **à juger par Antoine** ; (3) hypothèse ; (4) dette de test (KI-128) |
| KI-148 | Apparence des projectiles (01/12, éditeur d'équipement, section « Projectiles ») : (1) **une apparence par famille** : tous les Archers (joueur et ennemis, seul l'empennage du camp les distingue), toutes les Tours ; pas de réglage par unité ni par bâtiment ; (2) boule de feu : les flammes qui tournent autour, l'explosion au sol et la lumière gardent leurs couleurs ; (3) carreau d'origine : recoloré sur sa géométrie partagée (les carreaux déjà tirés suivent un changement fait dans l'éditeur) ; (4) les réglages faits dans l'éditeur s'appliquent à la page en cours seulement ; seul `projectiles.json` les garde ; (5) **tests** : `projectiles-apparence` (nouveau) ; contrôle de l'éditeur (bascule, flèche modifiée, carreau d'origine et réglable, boule bleue, texte exporté) et d'une partie avec un `projectiles.json` modifié (carreau réglable en vol) ; non observés : flèches d'Archers et de Tour en partie avec un style modifié, la nuit | (1), (2) **à juger par Antoine** ; (5) partiel |
| KI-149 | Baliste « tir brutal » et constructible, défaite à l'Hôtel de ville (01/12, décisions d'Antoine, valeurs PROVISOIRES) : (1) **équilibrage** : 60 dégâts toutes les 5 s (≈ 12 par seconde au N1, contre ≈ 10 avant), étourdissement 0,5 s (+0,05 par rang), Baliste à 30 or, 20 bois, 50 pierre sans limite : plusieurs Balistes peuvent étourdir une cible presque en continu ; (2) **défaite** : l'Hôtel de ville seul ; la Baliste de départ détruite ne termine plus la partie ; les vagues marchent sur l'Hôtel de ville ; (3) choix faits ici, **à juger** : secousse de caméra seulement sur les coups de la Baliste reprise en main ; retour du Héros au point d'apparition des recrues de la cour de l'Hôtel de ville ; 12 s de chantier ; plus de tir maintenu sur Q (il venait du talent Tir rapide) ; (4) **aperçu au rang** : la Maison était déjà montrée au rang (contrôle en jeu : vignette et fantôme au N3) ; corrigés : palissade et porte (vignette par rang), Caserne (modèle qui suit son rang, en scène aussi : **changement visible** au N2), vignette de la Baliste (jamais produite avant : clonage de l'engin en échec silencieux) et son fantôme (absent : pas de modèle acheté) ; (5) **tests** : `baliste-brutale` (nouveau, 19 contrôles) ; `baliste-rangs`, `echelle-combat`, `hotel-de-ville`, `modernisation`, `talent-butin-retire`, `technologies`, `pieux-defensifs` adaptés ; `test:sim` complet : 61 sur 64 (mêmes 3 échecs antérieurs, `baies`, `depart-camp`, `navigation-boucle`, identiques sur une copie sans ces changements) ; en jeu : `defaite-jeu` adapté ; parcours complet (pose, chantier, tirs des deux Balistes, manuel, bascule) et images d'impact ; build servi contrôlé (tir, 60 dégâts, étourdissement) ; 15 tests en jeu ciblés : passent `baliste-portee`, `baliste-reparation`, `prechauffage` et `anneaux` (après le préchauffage de l'impact, qui compilait un shader au premier coup), `mort-heros`, `hud-v1`, `vignettes-gel`, `raccourcis-hud`, `depart-sans-heros`, `defaite` ; partie Baliste de `forge` OK ; échecs **sans lien avec cette passe**, non relancés sur l'état d'avant : `forge` (prix du Camp d'archerie, déjà signalé), `construction` et `placement` (Maison refusée aux emplacements des tests, contre l'Hôtel de ville 7 × 7 avec la zone 4 × 4 de la Maison), `noyau` (attentes périmées : bouton de rang de l'Hôtel de ville, Villageois à 40 nourriture), `ergonomie` (clic « vide » dans l'emprise de l'Hôtel de ville 7 × 7), `tourbillon` (trajet du Héros à travers l'Hôtel de ville, aucun ennemi en vie) ; non observés : la nuit, une vague complète contre plusieurs Balistes, la Caserne au N2 en partie | (1), (3) **à juger par Antoine** ; (5) partiel |
| KI-150 | Hôtel de ville en maison forte (04/12, modèle d'Antoine, remplace la tour de guet de KI-145) : (1) **plan au sol** : huit rectangles de collision (sept avant), entrée (0,17 ; 3,14), feu (−1,12 ; 2,53), dépôt (0,72 ; 2,17), recrues (0,19 ; 1,72) ; vérifié en partie sur le build servi et sur le build d'avant (même code, seul le modèle change ; graine 5, prairie) : en une minute au départ, 20 bois et 10 pierre déposés dans les deux cas, aucun Villageois dans un mur sur 460 relevés, une recrue apparaît devant la porte et sort sans traverser de mur ; (2) **hauteur** 2,9 au N1, 3,4 au N3, 3,8 au N5, 4,4 aux N9 et N10 (5,1 et 8,0 pour la tour de guet) ; la **barre de vie** reste à 3,4 (`hpBarHeight`) : au-dessus du modèle aux N1 et N2, au ras du toit aux N3 et N4, dans le volume à partir du N5 (dès le N1 avec la tour de guet) ; (3) 4 421 pièces : 77 700 sommets au N10 (74 000 avant), géométrie construite en 25 ms au plus (Node) à chaque changement de rang ; (4) **tests** : `defaite-jeu` et `mort-heros-jeu` passent ; `atelier-batiments` : un échec **sans lien** (la liste « Type » compte 16 formes depuis la torche du 01/12, le test en attend 15 ; attente périmée, non corrigée) ; `test:sim` non concerné (le plan n'est lu que dans la page) ; les autres scripts de `tests/game` qui touchent l'Hôtel de ville ou le camp non relancés (KI-128) ; (5) non observés : une attaque ennemie de l'Hôtel de ville, une vague, les rangs N2 à N10 atteints en partie (vues N5, N8 et N10 par `niveauBatiments`), d'autres graines ou biomes, la nuit ; (6) **mise à jour du même jour** (4 415 pièces : vraies torches au N5, tas de bois et étoffes déplacés ; emprise, ancres et collisions inchangées) : même plan au sol lu en partie, mêmes dépôts en une minute (20 bois, 10 pierre), aucun Villageois dans un mur sur 632 relevés, recrue sortie sans traverser de mur, aucune erreur ; 77 300 sommets au N10 ; tests en jeu non relancés (code identique, plan identique) ; **à juger** (relevés par boîtes englobantes, non corrigés) : aux N1 et N2 l'étoffe d'enseigne flotte à l'angle de la guette de la tour du fond, sans tringle, tringle et pattes restées au-dessus de la porte ; aux N9 et N10 le support de la torche droite traverse de 3 cm le bord de la bannière « ville sur la pierre » ; aux N6 et N7 une bûche du tas des archives touche le poteau du portique (5 cm environ) | (1), (3), (6) vérifié et mesuré ; (2) et défauts de (6) **à juger par Antoine** ; (4) partiel ; (5) non observé |
| KI-151 | Tir de la Baliste plus rapide et plus tendu (04/12, demande d'Antoine, valeurs PROVISOIRES) : (1) **équilibrage** : carreau à 40 cases/s (13,5 avant) : 0,25 s de vol à 10 cases (0,74 avant), 0,63 s à 25 cases (1,85 avant) ; en manuel, une cible en mouvement a trois fois moins de temps pour sortir du rayon d'impact (0,63) : tir plus facile ; en automatique, la visée anticipait déjà ; (2) **courbe** : 0,6 au sommet (3,5 avant), visuelle seulement ; réglable dans l'éditeur d'équipement (section Projectiles, `public/projectiles.json`) ; (3) hypothèse, non observée : depuis une Baliste haute (N8 à N10) et à courte portée, le carreau descend plus raide que l'inclinaison permise en début de vol (11° au plus, réglage du 2026-08-10), il peut sembler glisser un peu à plat avant de plonger ; (4) **contrôle** : même tir automatique de la Baliste de départ sur un ennemi immobile à 10 cases (graine 5, prairie, serveur de développement), ancien réglage simulé dans la page puis nouveau : touché dans les deux cas, durées mesurées ci-dessus, images du carreau figé à 25, 50 et 75 % du vol ; `test:sim` complet (mêmes 3 échecs antérieurs, `baies`, `depart-camp`, `navigation-boucle`) ; `baliste-brutale`, `baliste-rangs`, `projectiles-apparence` passent ; en jeu : `baliste-portee-jeu`, `baliste-reparation`, `tir-palissade-jeu` passent ; (5) non observés : un tir manuel, une vague, la nuit, la Baliste N8 à N10 | (1), (2) **à juger par Antoine** ; (3) hypothèse ; (4) vérifié ; (5) non observé |
| KI-152 | Cercle de portée à la sélection (04/12, demande d'Antoine) : (1) choix faits ici, **à juger** : pas de flash de sélection sur le cercle (25 cases : un flash de 1,2 × le ferait sauter de 5 cases) ; un cercle par bâtiment d'une sélection au double-clic (plusieurs Tours : plusieurs grands cercles) ; aucun pour une Baliste détruite encore inspectable ; (2) au zoom habituel, le cercle de 25 cases sort de l'écran (comme à la pose, KI-142) ; il passe sous les nappes de brume comme les anneaux de sélection ; (3) la Tour touche jusqu'à 25 cases **plus le rayon de la cible** (`sim/systems/buildingAttack.ts`) : le cercle montre 25 ; (4) **contrôle** en partie (serveur de développement, graine 5, prairie) : aucun cercle sans sélection ; clic sur la Baliste de départ puis sur une Tour posée pour le test : un cercle de 25 cases centré sur chacune ; clic sur l'Hôtel de ville et Échap : aucun ; aucune erreur ; `anneaux-jeu`, `selection-flash-jeu`, `baliste-portee-jeu` passent ; (5) non observés : double-clic sur plusieurs Tours, une Tour en chantier, une vague, la nuit | (1) **à juger par Antoine** ; (2), (3) constaté ; (4) vérifié ; (5) non observé |
| KI-153 | Hôtel de ville au niveau de la ville et encart « Hôtel de ville · Niv. N » (04/12, décision d'Antoine) : (1) **équilibrage** : ses bonus (PV, recrutement et récolte des Villageois +10 % par rang) arrivent seuls et gratuitement avec la ville ; du N2 au N10 ils coûtaient 5 220 pierre + 2 160 or ; son barème (`upgradeCostLadder`) reste dans les données, inutilisé ; (2) choix faits ici, **à juger** : plafond N10 alors que la ville monte jusqu'au niveau 100 (encart « Niv. 12 », bâtiment N10) — **tranché le 05/12** (KI-165) : la ville et les Héros s'arrêtent au niveau 10 ; texte de montée et annonce renommés avec l'encart ; encart élargi (336 px, 232 en fenêtre étroite) ; (3) les autres fiches disent toujours « Requiert le niveau N de la ville » (« Requiert l'Hôtel de ville Niv. N » serait plus cohérent avec l'encart) ; (4) **contrôle** : `hdv-niveau-ville` (nouveau, 8 contrôles) ; `test:sim` : 62 passent, `baies`, `depart-camp`, `navigation-boucle` en échec comme avant ; en partie (serveur de développement, graine 5, prairie) : fiche sans bouton, « Automatique : au niveau N de la ville », PV 7 200 → 9 360 au niveau 3 → 16 920 au niveau 12 (N10), modèle N1 puis N3, Maison avec son bouton, encart sans débordement à N1, N3, N12 et à 1 100 px ; `hud-v1-jeu` et `depart-sans-heros-jeu` passent ; (5) `auberge-heros-jeu` : 15 passent, 2 en échec sur l'XP de la ville gagnée par les dépôts des Villageois (30/11) pendant le test (« 9 / 50 XP » attendu « 8 / 50 », Héros à 52 XP pour 50), indépendants du libellé ; non relancé sur l'ancien build ; (6) non observés : le texte de montée de niveau sur une vraie mort ennemie au navigateur (vérifié par `auberge-heros-jeu`), une vague, la nuit | (1), (3) **à juger par Antoine** ; (2) tranché le 05/12 (plafond au niveau 10) ; (4) vérifié ; (5) dette de test, à confirmer ; (6) non observé |
| KI-154 | Bancs de poissons (04/12, demande d'Antoine) : (1) choix faits ici, **à juger** : « ils spawn » lu comme « ils sont posés dans les rivières » (à la génération, pas d'apparition en cours de partie) ; rivières seulement (pas les lacs) ; 500 nourriture, 2,5 s par unité, finis, sans réapparition ; un banc tous les ~14 cases, 6 cases d'écart, 60 % de rive ; (2) **équilibrage** : sources nouvelles hors de la vision de départ (graine 5 en prairie : banc de rive le plus proche à ~122 cases du centre) ; au monde standard, 16 bancs de rive pour la graine 5 en prairie (8 000 nourriture pêchable à pied) ; un banc de rive n'a souvent qu'un emplacement de travail (une case de terre voisine) : un seul Villageois à la fois ; (3) **à faire** : geste de pêche (aujourd'hui celui de la cueillette des baies), navires pour les bancs du centre (plus tard) ; clic droit sur un banc du centre : l'ordre ne tient pas, sans message (le Villageois reprend une autre source ; constaté : un arbre de la rive) ; (4) **rendu à juger** : premier jet procédural (six poissons sombres à fleur d'eau, deux rides) ; au zoom habituel, le banc se lit surtout à ses rides, les poissons sont discrets ; ni nuit, ni brume observées ; (5) **contrôle** : `bancs-poissons` (nouveau, 7 contrôles : données, générateur sur 3 graines, pêche d'un banc de rive, épuisement d'un banc, banc du centre hors de portée) ; `test:sim` : 63 passent, `baies`, `depart-camp`, `navigation-boucle` en échec comme avant ; `minimap-zoom-alertes-jeu` passe ; `standard-jeu` : 9 passent, 1 en échec (« Worker = fil principal ») parce que la régénération du test omet les plans des bâtiments (`startingBase.plans`, depuis le 28/11) et les chemins qui en découlent ; bancs identiques des deux côtés (23), mesuré ; empreintes des cartes (tout sauf les bancs identique, 4 mondes) ; en partie (serveur de développement, graine 5, prairie, monde standard) : Villageois oisif qui pêche seul le banc de rive voisin, cargo de 10, dépôt, banc 500 → 490, fiches des deux bancs, minimap, aucun programme de shader compilé à la première vue d'un banc, aucune erreur ; (6) non observés : partie entière, vague près d'une rivière, la nuit, l'éditeur (pose d'un banc sur l'eau), banc épuisé dans le navigateur (épuisement vérifié en simulation ; disparition sans buisson vide : code lu, non vue) | (1), (2) **à juger par Antoine** ; (3) à faire ; (4) à juger ; (5) vérifié ; (6) non observé |
| KI-155 | Montée de niveau bien visible (04/12, demande d'Antoine : « Il faut que le joueur le sache ») : (1) choix faits ici, **à juger** : bannière au centre haut de l'écran (~3,6 s, à 15 % de la hauteur, 512 × 175 px à 1600 × 900), niveau en grand et ce que le niveau apporte ; l'annonce du bandeau de vague retirée (la bannière la remplace) ; effet de montée de niveau des Héros ×3 et 2,4 s sur l'Hôtel de ville ; l'éclair blanc du début couvre le bâtiment ~0,4 s ; (2) ni son (moteur audio déconnecté), ni pause, ni mouvement de caméra ; (3) au-delà du N10, la bannière n'a plus que la ligne des Héros (aucune sans Héros) — sans objet depuis le 05/12 (ville plafonnée au niveau 10, KI-165) ; (4) **contrôle** : `hdv-niveau-ville` (9 contrôles, dont l'annonce) ; en partie (serveur de développement, graine 5, prairie) : vraie montée par la mort d'un ennemi, bannière affichée 0,15 à 2,6 s puis retirée, clics traversés, effet sur l'Hôtel de ville jusqu'à ~2,4 s, PV 7 200 → 8 280, aucun programme de shader compilé pendant la montée (2 avant le préchauffage, mesuré), bannière lisible caméra loin du camp ; `depart-sans-heros-jeu`, `hud-v1-jeu` passent ; `auberge-heros-jeu` : 15 passent, les 2 mêmes échecs que KI-153 (XP des dépôts) ; (5) non observés : nuit, montées rapprochées (deux niveaux en quelques secondes), fenêtre étroite | (1), (2) **à juger par Antoine** ; (3) sans objet depuis le 05/12 ; (4) vérifié ; (5) non observé |
| KI-156 | Église des Veilleurs et École de magie en partie (04/12, demande d'Antoine ; rangs de l'Église et nom de l'École décidés par lui) : (1) choix faits ici, **à juger** : barème des rangs bois + pierre pour l'Église (celui du Sanctuaire et de l'Écurie ; N2 100 bois + 80 pierre, N10 1 060 + 400) ; Oracle, Vengeur et Mage sortent par l'entrée des modèles ; (2) **équilibrage** : l'Église devient améliorable, PV ×1,15 par rang (360 → 846 au N10), sans effet de soutien ; (3) l'École de magie suit son rang plafonné au N2 : ses N3 à N10 ne se voient pas en partie tant que ses effets ne sont pas définis ; (4) barres de PV inchangées : 3,2 pour l'Église (modèle de 2,6 au N10), 2,6 pour l'École (modèle de 1,9 : la barre flotte ~0,7 au-dessus) ; (5) premier fantôme de pose de **tout** bâtiment d'atelier : 12 programmes de shader compilés (Forge et Écurie aussi, mesuré dans les deux ordres) : antérieur, non traité ; aucun au chantier, au bâtiment terminé ni au rang N2 ; (6) **contrôle** : `eglise-ecole` (nouveau), `modernisation` adapté (l'Église est améliorable) ; `test:sim` 64 sur 67 (`baies`, `depart-camp`, `navigation-boucle` en échec comme avant) ; en partie (serveur de développement, graine 5, prairie) : pose depuis le menu, fiches, rang N2 acheté (verrou au niveau 1 de la ville, 21 s, modèle N2, PV ×1,15), « Niveau maximum » à l'École N2, Oracle sorti devant le seuil, aucune erreur ; empreintes : les deux modèles, dix niveaux chacun ; (7) non observés : rangs N3 et plus achetés en partie, la nuit, une vague autour | (1), (2), (4) **à juger par Antoine** ; (3) à définir par Antoine ; (5) dette antérieure ; (6) vérifié ; (7) non observé |
| KI-157 | Menu Construire en trois groupes (04/12, demande d'Antoine) : (1) choix faits ici : cartes mises à jour sur place (le panneau entier était reconstruit à chaque changement de coût ou de stock : un clic tombé pendant la reconstruction était perdu, surtout en vague) ; groupe « Autres » pour un futur bâtiment absent des groupes ; nom « Camp de mineur » gardé (Antoine écrit « Camp de mineurs ») ; (2) le menu demande toujours un Villageois ou un Héros sélectionné (règle G46-G47 inchangée) ; (3) **contrôle sur 4173** (survie normale, graine 5, prairie, 1920 × 1080, stock fourni par l'outil) : 3 groupes, 14 cartes dans l'ordre, deux rangées de sept, noms entiers (« Porte de palissade » sur deux lignes), coûts alignés, sans défilement ; Maison, Caserne et Palissade lancent le bon outil de pose ; en pleine vague, 5 clics sur 5 aboutissent pendant que le stock change toutes les 60 ms ; aucune erreur ; capture JPG livrée ; (4) **tests en jeu** (serveur de développement neuf) : `hud-v1-jeu`, `raccourcis-hud-jeu`, `villageois-jeu`, `depart-sans-heros-jeu` passent ; `construction-jeu` (4), `noyau-jeu` (2), `ergonomie-jeu` (1), `placement-jeu` (2), `forge-jeu` (1), `reprise-chantier-jeu` (1) échouent **à l'identique sur `1590419`** (relancés sur une copie de ce commit) : cour du camp occupée par la maison forte, anciens prix du Villageois et du Camp d'archerie, dimensions de l'ancienne Écurie ; dettes de test antérieures ; (5) non observés : fenêtre étroite (passage à la ligne des groupes : règle CSS, non vue), écran de 1 280 px | (1) choix de la passe ; (2) constaté ; (3) vérifié ; (4) dettes de test à reprendre ; (5) non observé |
| KI-158 | Six matières de l'Atelier de bâtiments (04/12, demande d'Antoine) : (1) choix faits ici, **à juger** : tons du corps à quelques pour cent de la base (ton moyen d'une pièce à moins de 18 niveaux sur 255 de l'hexadécimal, mesuré), arêtes plus claires pour l'or, cuivrées pour le cuivre ; veines du marbre sur les grandes faces des poutres et planches (plus de 0,2 × 0,1 case, un peu plus d'une face sur deux), pas sur les autres formes ; un ton par facette pour le verre grenat ; (2) **limite du rendu** : un seul matériau à couleurs par sommet pour tout le bâtiment : ni brillance satinée, ni transparence, ni émail brillant ; « satiné », « mat » et « fixe » ne tiennent qu'aux teintes ; sous la lumière du jeu, les faces à l'ombre assombrissent nettement les six (marbre gris bleuté, or brun) ; (3) format gardé en **version 3** : un build plus ancien refuse un fichier qui emploie ces matières (« matière inconnue ») ; (4) **contrôle** : `matieres-atelier` (nouveau, 6 contrôles) ; empreintes de construction des 16 modèles du dépôt identiques à celles de `1590419` aux dix niveaux, en Bleu et en Rouge (aucun modèle existant ne change) ; atelier du **4173** : modèle d'essai fait au sélecteur, export puis import dans un modèle vide (texte réexporté identique, 9 matières retrouvées), aperçu Bleu → Rouge (six blocs et liseré d'or inchangés, drapeau changé), « Essayer dans le camp » (modèle sur les 2 Maisons, empreinte = atelier en Bleu : le drapeau prend la couleur du propriétaire) ; planche sous la lumière du jeu livrée ; (5) non observés : la nuit, une vraie pièce fine en or (anneau de sphère armillaire) au zoom habituel, le marbre sur d'autres formes que la poutre | (1), (2) **à juger par Antoine** ; (3) choix de la passe ; (4) vérifié ; (5) non observé |
| KI-159 | Tour, mise à jour du N10 du 04/12 au soir (modèle d'Antoine) : la pierre de façade `n9-baie-0-3-retour-0`, retirée par son fichier, portait « Remplace : `n7-merlon-dalle-2-1` » ; `p1140`, qui la remplace, ne la porte pas. La dalle de merlon du N7 revient donc aux **N9 et N10** : presque entièrement dans le mur arrière, sous les baies, elle dépasse d'environ 6 cm (22 × 4 cm). **Contrôle** : 18 sommets dans sa boîte aux N9 et N10, contre 0 pour l'ancien modèle et pour une variante d'essai où `p1140` la remplace ; vue de dos, 123 pixels changent dans son repère ; visible de dos seulement, et à peine sans agrandissement. Correctif possible, en une valeur : « Remplace » → `n7-merlon-dalle-2-1` sur `p1140` | **à décider par Antoine** (son fichier n'a pas été modifié) |
| KI-160 | Tour en salve étalée et non guidée (04/12 au soir, demande d'Antoine ; PROVISOIRE) : (1) **équilibrage à juger en partie** : au N10, environ 61 dégâts/s si tout touche (252 avant, −76 %), puis environ 70 % de touches sur une cible seule (immobile ou en marche droite, mesuré) ; plus efficace sur un groupe serré (une flèche ratée peut toucher un voisin) ; les rangs N2 à N10 apportent beaucoup moins qu'avant (N10 : 5 fois le N1 au lieu de 21) ; (2) choix faits ici, **à juger** : délai de 0,2 à 0,4 s au hasard, dégressivité géométrique (×0,75 par flèche : la 10e flèche fait 7,5 % de la 1re), une flèche touche au plus un ennemi ; (3) aux N8-N10, la salve dure plus que la recharge : les flèches s'enchaînent presque sans pause (la salve suivante part au pas qui suit la dernière flèche) ; (4) les « raté » de la Tour s'affichent comme ceux des unités, sans masquage dans le brouillard ; (5) **contrôle** : `tour-salve` (nouveau, 13 contrôles), `tour-rangs` mis à jour ; en jeu (serveur de développement, Tour au N10 contre 6 Fantassins sur 8 s) : 21 flèches, dégâts 43,5 → 3,3, 16 touches, 3 ratés, « raté » affiché ; (6) non observés : une vraie vague contre des Tours achetées jusqu'au N10, le ressenti | (1), (2), (3) **à juger par Antoine** ; (5) vérifié ; (6) non observé |
| KI-161 | Archers de la Tour (04/12 au soir, demande d'Antoine ; rendu seulement) : (1) choix faits ici, **à juger** : archers Toon RTS à l'échelle 0,8, 4 au plus (nombre et étages revus le 05/12, KI-165 ; un peu serrés sur le chemin de ronde du N10 ; sous le toit du guet aux N3-N6, ils ne se voient qu'en partie), postes fixes, bandage en 0,6 s de partie ; (2) **synchronisation** : seule la prochaine flèche est annoncée par la simulation ; l'archer suivant commence donc parfois son geste en cours de bandage (salve rapide) ; une flèche non annoncée (cible apparue au dernier moment, première flèche) fait jouer le geste depuis le lâcher ; un geste annoncé pour une flèche qui ne part pas (cible morte, salve arrêtée) va quand même au bout ; (3) **contrôle** en jeu (serveur de développement, N1, N3, N10 contre 6 Fantassins) : 1, 3 et 4 archers aux bons sols, flèches réparties à égalité (4/4/4 au N3, 7/7/7/7 au N10), 3 gestes sur 4 annoncés au N1, 12 sur 12 au N3, 26 sur 28 au N10, lâcher à une image près du tir (navigateur sans écran à environ 9 à 70 images/s : écart au-delà d'une image nul en médiane, 0,2 s au plus) ; (3 bis, 05/12) **gel corrigé** : la première Tour terminée compilait le programme de l'archer animé (2,25 s, une image de 2,27 s, mesuré sur build servi) ; préparé désormais derrière l'écran de chargement, plus aucun programme compilé à la fin du chantier (deux essais, image la plus longue 0,18 s) ; **ronde** ajoutée (05/12) : contrôle en jeu, N10 : 4 archers, 2,8 cases parcourues chacun en 14 s, 0,43 case au moins entre deux, immobiles pendant le combat et reprise au même point ; (4) non mesurés : le coût d'affichage (4 modèles animés de plus par Tour) sur la machine d'Antoine, la nuit, un camp avec beaucoup de Tours | (1) **à juger par Antoine** ; (2) limite connue ; (3) vérifié ; (4) non mesuré |
| KI-162 | Héros en défense locale qui faisait des allers-retours derrière une palissade (05/12, vidéo d'Antoine) : **reproduit** (graine 5, prairie, ennemis contre une pièce de palissade éloignée des portes, Héros près d'un gisement d'or) : ordre `defend` et cible gardés, alternance entre la ligne droite vers l'ennemi (jusqu'au gisement qui la coupe) et la route A* par une porte lointaine, qui lui faisait lâcher la cible hors de l'aggro ; le point d'alerte le ramenait dans l'aggro (50 demi-tours en 12 s ; 57 sans villageois, 0 sans ennemis). **Cause** : une poursuite autonome au corps à corps suivait une route sortant de l'aggro de sa cible. **Correctif** (`sim/systems/movement.ts`, `pursueTargetWithPathfinding` + `leash`) : route refusée, cible écartée 2 s (comme une unité à distance sans route). **Contrôle** sur le même cas : 1 demi-tour, le Héros rejoint la palissade attaquée et ne bouge plus (déplacement nul après 6 s) ; `test:sim` complet : 66 sur 69 (3 échecs connus) | corrigé ; à juger en partie par Antoine |
| KI-163 | Cycle jour/nuit et lueurs (05/12, demande d'Antoine ; PROVISOIRE) : (1) **à juger** : nuit tirée de l'éclairage validé de « Sous-bois de nuit » sans ses teintes de sol (sol et végétation restent ceux du jour, calculés au chargement : nuit un peu plus claire et plus verte que l'ambiance d'essai) ; crépuscule et aube de 45 s ; aucun repère d'heure à l'écran ; (2) **fenêtres au départ** : au N1, seul l'Hôtel de ville a des fenêtres reconnues (4) ; Maisons dès le N4, Auberge dès le N7 : la nuit du début de partie montre surtout l'Hôtel de ville, le feu de camp et les torches, jusqu'aux pièces « Lueur » d'Antoine ; l'allumage automatique dépend du nommage des pièces ; (3) **contrôle** : `lueurs-nuit` (nouveau, 8 contrôles) ; en jeu (serveur de développement) : captures jour, crépuscule et nuit, aucun programme compilé au passage à la nuit, pièce proposée et posée dans l'atelier ; `test:sim` complet 67 sur 70 (3 échecs connus) ; (4) non observés : un cycle complet de 14 min, le fantôme de pose d'un bâtiment à fenêtres de nuit (masquage assuré par le code), l'éditeur, le coût sur la machine d'Antoine ; (5) piste de jeu, à décider : effets de la nuit (vision réduite, vagues de nuit) | (1), (2), (5) **à juger par Antoine** ; (3) vérifié ; (4) non observé |
| KI-164 | Passe du 05/12 (demandes d'Antoine) : (1) **portée des tireurs au plus vision − 1** : Tour 17 / 19 / 21 / 23 / 25 (N1 à N5+), ce qui règle le point (1) de KI-142 (la Tour ne tire plus au-delà de sa vision) ; autres tireurs déjà en deçà ; la Baliste n'y satisfait que grâce au bonus du grand camp (vision 27) : sur l'ancien petit camp (vision 21), sa portée de 25 dépasserait la règle, non corrigé (camp hors partie normale) ; (2) **Tour et camps neutres** : plus de tir sur un camp au calme ; un camp réveillé reste une cible ; (3) **5 Villageois au départ** (camp « village » seulement) ; (4) **orientation au hasard** de −30° à +30° (`?pose=droite` pour 0°, ajouté d'office par `tests/game/lib.cjs`) ; (5) **anneau du drapeau** qui clignote à la pose ; (6) **contrôle** : `tour-rangs` (portée par rang, tir à 16 et pas à 19, vision +4 : tir à 20 et pas à 23, règle des unités à distance), `tour-salve` (camp au calme ignoré, réveillé visé) ; en jeu : 5 Villageois (Pop. 5 / 15) qui travaillent après 25 s, angles tirés −30 à +30 (0 avec `pose=droite`), anneau allumé et éteint 7 fois en 0,9 s, fiche « Portée 17 cases » au N1, archer en ronde avec un garde au calme à 20 cases ; `test:sim` 67 sur 70 (3 échecs connus) ; (7) non observés : le clignotement à l'œil à 60 images/s (la capture est tombée sur une phase éteinte), les tests en jeu | (1), (3) **équilibrage à juger par Antoine** ; (6) vérifié ; (7) non observé |
| KI-165 | Ville plafonnée au niveau 10 et garnison de la Tour revue (05/12, demandes d'Antoine) : (1) **décision d'Antoine** : la ville s'arrête au niveau 10 comme l'Hôtel de ville, **les Héros aussi** (`HERO_MAX_LEVEL` 100 → 10 ; proposé : qu'ils continuent seuls) ; **équilibrage** : plus aucun gain de Héros au-delà du niveau 10 (2 340 PV et 65 dégâts au plus hors équipement) ; l'XP continue de s'accumuler sans effet (« N XP (niveau max) ») ; une partie déjà au-delà du niveau 10 ne se recharge pas (aucune sauvegarde de partie en cours) ; (2) **garnison**, choix faits ici, **à juger** : 1 archer du N1 au N3, 2 du N4 au N6, 3 aux N7-N8, 4 aux N9-N10 dont 2 au premier étage (salle à baies, ronde d'une baie à l'autre, un sur deux dans l'ordre de tir) ; trois archers restent un peu serrés sur la terrasse du N7 (0,72 case au moins entre deux) ; (3) **limite connue** : un archer du premier étage qui tire pendant qu'il marche dans la salle lâche une flèche qui traverse le mur (pas de choix de baie face à la cible) ; il n'est visible que par les baies ; (4) **contrôle** : `heros-niveaux` et `hdv-niveau-ville` (attentes adaptées) passent ; `test:sim` : 67 sur 70, `baies`, `depart-camp`, `navigation-boucle` en échec comme avant ; en partie (serveur de développement, graine 5, prairie) : archers et étages relevés du N1 au N10 conformes, combat au N9 : 29 lâchers répartis 8 / 7 / 7 / 7 sur les deux étages, 26 annoncés ; 100 000 XP ajoutés : niveau 10, encart « Hôtel de ville · Niv. 10 », « 100015 XP (niveau max) » ; (5) non observés : la nuit, le coût d'affichage, les tests en jeu | (1) décidé ; (2) **à juger par Antoine** ; (3) limite connue ; (4) vérifié ; (5) non observé |
| KI-166 | Production passive des bâtiments militaires et compteurs d'unités (05/12, demande d'Antoine) : (1) **équilibrage**, à juger en partie : N unités gratuites par minute au rang N et par bâtiment (Caserne, Camp d'archerie, École de magie, Église, Écurie) ; deux Camps d'archerie N10 = 20 Archers par minute, Auberge comprise jusqu'à 56 ; la population (Maisons) devient le seul frein ; les rangs N3 à N10 de la Caserne, du Camp d'archerie et de l'École de magie (nouveaux) coûtent le barème des rangs ; (2) choix faits ici, **à juger** : recrutements commandés prioritaires sur le passif ; compteur propre à chaque bâtiment ; compteur gardé quand le rang change ; passif aussi en mode test ; onglets « Villageois » et « Militaires » dans la ligne économique, après la population (un bloc dessous chevauchait la fiche), grisés à 0 ; le Héros n'est compté nulle part ; (3) **contrôle** : `production-passive` (nouveau, 11 contrôles) ; `technologies`, `modernisation`, `eglise-ecole` adaptés (un Mage du passif s'ajoute après la séquence commandée ; rangs N10) ; `test:sim` : 68 sur 71, `baies`, `depart-camp`, `navigation-boucle` en échec comme avant ; en partie (serveur de développement, graine 5, prairie) : compteurs 5 / 0 au départ (Militaires grisé), Camp d'archerie N1 « 1 par minute, gratuit : Archer · prochain dans 59 s », Archer sorti sans rien payer, clics : l'Archer puis trois Villageois différents, caméra centrée à 0 case près, rangs N2 et N3 achetés à la fiche (2 puis 3 par minute), population pleine : « en pause : population pleine » ; (4) non observés : une vague avec le passif, la nuit, les tests en jeu | (1), (2) **à juger par Antoine** ; (3) vérifié ; (4) non observé |
| KI-167 | Nova de montée de niveau de l'Hôtel de ville (05/12, demande d'Antoine ; rendu seulement) : (1) choix faits ici, **à juger** : boule opaque blanc chaud et halo doré, ellipsoïde ajusté au modèle (marge 0,25 case : elle couvre aussi le sol et les unités tout autour, environ 9 × 10 cases au N1), aspect plat sans relief (matériau sans éclairage), 0,35 s de montée, couverture totale de 0,35 à 0,7 s, fondu de 0,8 s ; onde, colonne et particules au début du fondu ; (2) seulement l'Hôtel de ville : les montées de rang achetées des autres bâtiments changent toujours de modèle d'un coup, sans effet ; (3) **contrôle** en jeu, image par image : ancien rang tenu jusqu'à t = 0,42 s, nouveau rang sous la nova opaque, 99,3 % des pixels du bâtiment couverts (le reste : le liseré doré), 0 % sans nova ; en continu : changement de modèle à t = 0,421 s (opacité 1), première onde à t = 0,707 s (fondu commencé), aucun programme de shader compilé ; (4) non observés : la nuit, deux montées rapprochées, l'écran d'Antoine | (1), (2) **à juger par Antoine** ; (3) vérifié ; (4) non observé |
| KI-168 | File de production à 10 et affichage compact (05/12, demande d'Antoine) : (1) **équilibrage** : on peut payer d'avance jusqu'à 10 commandes par bâtiment (5 avant) ; (2) choix faits ici, **à juger** : commande en cours sur une ligne (vignette 32 px, nom, barre, croix), suivantes en vignettes numérotées de 28 px sur une seule rangée, « N/10 » à droite du titre, croix rouge au survol, libellé complet dans l'infobulle ; une recherche sans vignette montre deux lettres, une amélioration sans vignette « N3 » ; file pleine : ~100 px au lieu d'une dizaine de lignes ; (3) **chevauchement corrigé** (introduit le 05/12 par les compteurs Villageois et Militaires, KI-166) : la ligne économique, ~790 px avec ses libellés, recouvrait l'indicateur de vague sous ~1 800 px de large (85 px à 1612 × 779, la taille de la fenêtre d'Antoine) ; sous 1 800 px les compteurs n'ont plus que leur icône et leur nombre, sous 1 500 px toute la ligne perd ses libellés, sous 1 200 px ses écarts se resserrent ; écart mesuré de 12 à 97 px de 1024 à 1920 px de large ; (4) **contrôle** : `file-prod` (la file pleine contrôlée à part, à 10), `modernisation` et `ville-heros` (11 commandes au Paladin) adaptés et passent ; `test:sim` : 68 sur 71, `baies`, `depart-camp`, `navigation-boucle` en échec comme avant ; `file-population`, `baliste-rangs`, `pieux-defensifs`, `nourriture-couts` passent ; en partie (serveur de développement, graine 5, prairie) : 11 appuis sur A à l'Hôtel de ville → 10 commandes, la 11e refusée, bouton grisé « File pleine (10) », « 10/10 », neuf vignettes sur une rangée, 3e vignette annulée (la bonne commande, « 9/10 »), Auberge : amélioration (vignette du bâtiment) puis deux Paladins ; tests en jeu `ergonomie-jeu`, `forge-jeu`, `pieux-defensifs-jeu`, `hud-v1-jeu` : attentes adaptées à la file compacte (libellé lu dans `aria-label`) et aux deux compteurs (`hud-v1-jeu`)  : `hud-v1-jeu` passe en entier (25 contrôles ; il relevait le chevauchement avant la correction) ; `ergonomie-jeu` et `forge-jeu` gardent chacun un échec, identique sur c390539 (clic sur terrain vide sans sélection ; coûts attendus de la fiche du Camp d'archerie, barème des rangs du 30/11) ; `pieux-defensifs-jeu` : les contrôles de la recherche en file passent, 2 échecs identiques sur c390539 (nombre de maillages de pieux par pièce, pieux d'une pièce en chantier) ; (5) non observés : une vraie partie avec une file de 10, la nuit, les autres tests en jeu | (1), (2) **à juger par Antoine** ; (3) corrigé ; (4) vérifié |
| KI-169 | Débris des bâtiments détruits (05/12, demande et choix d'Antoine ; rendu seulement) : (1) choix faits ici, **à juger** : une partie des poteaux coupés bas (0,15 à 0,45 de leur hauteur) et des pierres de fondation reste en place, les autres pièces, raccourcies, sont couchées dans l'emprise (tas plus haut au centre, pans de toit un peu dressés) ; 14 à 90 pièces (4,5 par case) ; teinte assombrie (0,58 / 0,54 / 0,50) ; une construction n'efface que les pièces dont le centre tombe dans son emprise (marge 0,25 case ; un tas réduit à moins de 3 pièces disparaît) ; un chantier détruit ne laisse rien ; tas commun pour les bâtiments sans modèle d'atelier ; (2) **limites** : les débris ne suivent pas le relief sous chaque pièce (tas posé à la hauteur du centre) ; rien ne les retire en dehors d'une construction (une partie longue accumule des tas, un maillage par bâtiment détruit) ; (3) **constat hors passe** : chaque destruction compile 2 programmes de shader (effondrement existant : mesuré aussi sur c390539, sans les débris), possible à-coup à la première destruction d'une partie ; (4) **contrôle** en partie (serveur de développement, graine 5, prairie) : Maison (14 pièces), Auberge (34) et pièce de palissade (14) détruites, tas toujours là 20 s plus tard, Maison reposée au même endroit : tas effacé ; aucun programme de plus que sur c390539  ; `defaite-jeu` passe ; `pieux-defensifs-jeu` : 2 échecs, identiques sur c390539 (KI-168) ; (5) non observés : la nuit, un camp ennemi détruit, une longue partie avec beaucoup de tas | (1) **à juger par Antoine** ; (2) limites connues ; (3) constat ; (4) vérifié |
| KI-170 | Chênes de lisière dans le jeu (05/12, décision d'Antoine ; rendu seulement) : (1) **coût d'affichage** : 3 000 à 4 400 triangles par chêne (50 à 400 pour les arbres d'avant) ; à l'essai, vue de forêt au zoom habituel : 15,7 millions de triangles par image ombres comprises contre 3,9, images ~1,4 à 2 fois plus longues (navigateur sans écran, mesure bruitée) ; pas mesuré sur la machine d'Antoine ; pistes : versions allégées pour le lointain, ombres des seules cimes proches ; (2) **souche** : la souche d'un arbre abattu (Kenney, échelle 0,55) est petite sous un chêne de 4 cases ; (3) pins, palmiers et autres essences des biomes deviennent aussi des chênes ; (4) dans un bois serré (une case entre deux arbres, cimes de 5 cases), les chênes forment une voûte continue ; le vieux chêne creux et le chêne frappé ne se lisent bien que de près ; (5) **contrôle** en partie (serveur de développement, monde standard, graines 1, 4 et 5) : composition calculée (ex. graine 5 : 7 035 communs, 1 462 jeunes, 987 penchés, 107 creux, 27 frappés), aucune erreur ; essai jouable du même code (4263) : abattage, brouillard et collisions vérifiés | (1) **à mesurer** sur la machine d'Antoine ; (2), (3), (4) **à juger par Antoine** ; (5) vérifié |
| KI-171 | Camp de départ sans palissade et à 3 arbres (05/12, décisions d'Antoine) : (1) **équilibrage** : plus aucun mur au départ, les vagues entrent dans le camp sans brèche à ouvrir ; les Pieux défensifs n'ont plus de murs à équiper tant que le joueur n'en construit pas ; (2) choix faits ici : enceinte retirée pour tous les presets (`STARTING_BASE_WALLS_BUILT`), son tracé gardé (zone réservée, chemins vers les anciennes portes, air clair sans brume) ; trois arbres en (2 ; −17), (6 ; −17), (9 ; −14) du camp `village` ; (3) **tests** : `test:sim` adapté (`camp-portes`, `depart-camp` : plus de murs ajoutés) ; `depart-jeu` et `pieux-defensifs-jeu` reposent l'enceinte d'avant par `?palissadeDepart=1` (main.ts) et retrouvent exactement leurs échecs de c390539 (5 et 2) ; sans ce paramètre, `depart-jeu` gagne un échec attendu (le Maraudeur entre, il n'y a plus de porte) et `pieux-defensifs-jeu` s'arrête faute de murs ; les autres tests en jeu de portes et de brèches ne sont pas relancés ; (4) **contrôle** en partie (monde standard, graines 1, 4, 5) : aucun mur, 3 arbres dans le camp, vision de départ inchangée (même disque exploré) ; (5) **corrigé le soir même** (retour d'Antoine : « des petits artefacts de la délimitation de l'ancienne barrière autour du bout des chemins ») : l'herbe gardait la forme de l'enceinte (rectangle sans touffes de 6 × 7 cases à chaque ancienne porte, couronne ×1,5 coupée net au rayon 21, disques sans touffes de bord de 2,8 cases aux portes) ; retirés sans palissade, chemins gardés ; avant / après au même cadrage (graine 5) : touffes revenues autour des trois bouts de chemin regardés | (1), (2) **à juger par Antoine** ; (3) dette de test ; (4) vérifié |
| KI-172 | Départ varié selon la graine (05/12, décision d'Antoine) : (1) **constat** à l'origine : camp toujours au centre du monde, clairière pure au camp pour toute graine (axe forêt → plaine sèche fixe, déformation de ±40 cases pour une clairière de ~90) ; pas d'eau à moins de ~44 cases du camp (règle inchangée, non demandée) ; (2) choix faits ici : axe tourné par graine (0 à 360 degrés), bande du camp tirée par tiers (lisière de forêt : décalage −0,75 à −1,25 ; clairière : −0,3 à +0,3 ; plaine sèche : +0,75 à +1,25), les trois biomes restent dans chaque monde ; (3) **mondes changés** : toute graine du monde de référence donne une autre carte qu'avant (biomes, sols, forêts, baies) ; une graine notée avant ne rejoue plus le même monde ; `?biome=` (biome unique) inchangé ; (4) **contrôle** en partie : graine 1 au bord de la plaine sèche (poids 0,81), graine 4 en lisière de forêt (0,52), graine 5 en clairière (1) ; `test:sim` : 68 sur 71 | (1) constat ; (2) **à juger par Antoine** ; (3) conséquence connue ; (4) vérifié |
| KI-173 | Barbares : un niveau de renfort toutes les trois vagues (05/12, décision d'Antoine) : (1) **constat** : le code donnait un niveau toutes les deux vagues (`floor(v / 2)`), pas à chaque vague comme ressenti ; le nombre d'ennemis et de rôles grandit en plus à chaque vague (règle inchangée) ; (2) **équilibrage** : `floor((v − 1) / 3)`, vague 30 au niveau 9 au lieu de 15 (+216 PV au lieu de +360 ; +24 dégâts au lieu de +40, le bonus d'attaque tombant tous les 3 niveaux, soit toutes les neuf vagues) ; camps neutres inchangés (niveau 0) ; (3) **contrôle** : `echelle-combat` adapté (niveau 3 à la vague 10, vague 3 au niveau 0, vague 4 au niveau 1)  ; `test:sim` complet : 68 sur 71, seuls les 3 échecs connus (`baies`, `depart-camp`, `navigation-boucle`) ; aucune vague observée en partie | (2) **à juger par Antoine** ; (3) vérifié en simulation seulement |
| KI-174 | Fumée et sol brûlé des débris (05/12, demande d'Antoine ; rendu seulement) : (1) choix faits ici, **à juger** : sous chaque tas, une tache de suie translucide (charbon, cendre, bord roussi ; quatre dessins tirés une fois, orientés au hasard), drapée sur le relief, 0,7 case plus large que l'emprise de chaque côté ; 1 filet de fumée pour une pièce de mur, 2 pour un bâtiment, 3 au-delà de 9 cases, sur les pièces les plus hautes ; une volute gris pâle (opacité 0,3) toutes les 0,9 à 1,7 s par filet, ~4 s de vie, même vent que la fumée des bâtiments endommagés, assombrie la nuit ; la fumée **dure tant que le tas est là** (un filet recouvert par une construction s'éteint) ; 150 volutes au plus, tous tas confondus ; (2) **limites** : l'herbe en touffes reste verte sur la tache ; une tache sous une construction posée à côté reste visible autour d'elle ; (3) **contrôle** en partie (serveur de développement, graine 5, prairie, `palissadeDepart=1`) : Maison (2 filets, tache 3,05 × 2,75), Auberge et pièce de palissade détruites ; 14 à 17 volutes vivantes pour les trois tas ; nuit (`arrowDayNight.regler`) : tache visible, fumée à peine ; Maison reposée par-dessus : tas, tache et filets effacés ; aucun programme de shader de plus à la destruction (1 pour la Maison, 0 pour l'Auberge : l'effondrement, KI-169) ; (4) non observés : le build servi (4173) de près, un camp ennemi détruit, beaucoup de tas à la fois | (1) **à juger par Antoine** ; (2) limites connues ; (3) vérifié en partie (serveur de développement) |
| KI-175 | Unités qui peinent à passer entre deux bâtiments (05/12, retour d'Antoine : « mon cavalier a du mal voire ne passe pas entre l'hôtel de ville et la maison niveau 1 ») : (1) **cause confirmée** : la grille de chemin bloque toute case touchée par une empreinte élargie de 0,2 (KI-73) ; un écart de ~1,4 à ~2,4 cases n'avait aucune case libre selon son calage, alors qu'un Cavalier (rayon 0,7) y tient. A* ne connaissait donc pas le passage : un Cavalier engagé entre les deux bâtiments faisait demi-tour pour les contourner (trajet ×1,6 en simulation, bien plus dans un camp chargé). La pose au hasard de −30° à +30° rend ces écarts fréquents ; (2) **correction** (`sim/pathfinding.ts`, `reopenCorridors`) : une case bloquée par la seule marge d'empreintes est rouverte si deux voisins opposés sont bloqués par des obstacles différents et si un point de la case est à 0,7 case au moins de toutes les empreintes et des cases pleines voisines ; le point de passage A* devient ce point, comme pour les bouts de rocher des gisements ; le long d'un bâtiment seul, rien ne change ; (3) **contrôle** : essai sans navigateur (vrai plan de l'Hôtel de ville, Maison posée à l'est, écarts de 1,0 à 3,7 cases, Maison droite ou tournée de 20°, 6 trajets) : 342 passages par l'écart sur 378 (236 avant), aucun essai plus lent ni bloqué, les écarts de 1,0 à 1,3 case restent fermés (trop étroits pour le Cavalier) ; en partie (serveur de développement, Maison posée dans la simulation, sans son modèle affiché) : Cavalier passé par des écarts de 1,7 et 2,0 cases ; `test:sim` complet : 68 sur 71, échecs identiques au caractère près avant et après la correction (`baies`, `depart-camp`, `navigation-boucle`) ; construction de la grille : 0,22 → 0,26 ms (carte 96 × 96) ; (4) **limites** : le seuil reste celui du Cavalier pour tous (un fantassin ne passe pas A* dans un écart de 1,0 à 1,4 case) ; un couloir seulement en diagonale entre deux bâtiments tournés n'est pas rouvert (A* refuse de couper les coins) ; non observé : ta partie avec un vrai camp | (1) confirmé ; (2) corrigé ; (3) vérifié en simulation et en partie ; (4) limites connues |
| KI-176 | Un seul Héros (05/12, décision d'Antoine) : (1) **règle** : comptent le Héros du joueur debout, à terre (il reviendra) et chaque Héros en file d'une Auberge, quelle qu'elle soit ; un second recrutement est refusé sans débit, le bouton grisé dit pourquoi, la touche A annonce la raison ; (2) **équilibrage** : plus de deuxième Paladin (ses 2 places de population restent libres pour l'armée) ; (3) **hors règle** : l'outil `arrowHeroes.create` et les Héros d'un scénario de l'éditeur ; l'interface à plusieurs Héros reste en place pour eux ; si un Héros créé par l'outil s'ajoute pendant qu'un Paladin est déjà en file, les deux coexistent (outil de test seulement) ; (4) **contrôle** : `ville-heros` adapté (deuxième commande refusée à la même Auberge et à une autre, annulation remboursée puis recrutement rouvert, refus avec un Héros debout puis à terre, population remplie par 4 Villageois) et `nourriture-couts` passent ; `auberge-heros-jeu` adapté et passé en entier (17 sur 17 ; il plantait déjà avant sur l'ancien libellé « 2. Paladin » de la file, remplacé par la file compacte, et attendait 0 XP de départ alors que les dépôts en donnent depuis le 30/11) | (1) décision d'Antoine ; (2) à juger en partie ; (3) limite connue ; (4) vérifié |
| KI-177 | Minimap validée dans la survie (05/12, patch `02-minimap` adapté) : (1) **adaptation** : appliqué sans son hunk du menu Construire (il ajoutait le Moulin, pas encore intégré) ; symbole des ailes réservé (`mill`) ; repères du village du patch (maison, enclume, rondins, pioche) non repris : seuls les épées croisées et le bouclier sont dessinés ; (2) **contrôle** : `minimap-zoom-alertes-jeu` (adapté par le patch : paliers 12 à 130), `minimap-carte-jeu` et `minimap-espace-jeu` passent en entier sur le serveur de développement ; un passage en survie sur le build servi (4173, graine 5, prairie) : carte sobre au départ, bouclier de la Baliste et épées croisées d'un bâtiment militaire à 24 cases, bouclier à 12 cases, aucune erreur hors `favicon.ico` ; (3) **non observés** dans ce passage : rives, gués et cascade (pas d'eau près du camp à cette graine), la palissade et ses portes (le camp de départ n'en a plus), la nuit | (1) choix à juger par Antoine ; (2) vérifié ; (3) non observés |
| KI-133 | Scierie validée et rangs de dépôt (G85, 29/11) : (1) le **rang reste acquis** si toutes les Scieries (ou tous les Camps de mineur) sont détruites, comme les autres rangs de run (point ouvert de l'audit des améliorations) ; (2) aucun niveau de ville n'est requis pour acheter un rang ; (3) prix linéaires PROVISOIRES ; +20 % par rang jusqu'à +180 % au N10 : levier économique fort, à juger en partie ; (4) au zoom habituel, le N2 de la Scierie se lit surtout au râtelier à planches ; les N3 à N10 s'atteignent maintenant en jeu ; (5) le Camp de mineur a reçu le même jour son modèle validé, dont le visuel suit le rang ; (6) **tests** : de `test:sim`, `couts`, `nourriture-couts`, `modernisation`, `technologies`, `cargo`, `collecte`, `hotel-de-ville`, `noyau-depart`, `economie`, `demarrage-economie`, `file-prod`, `placement-libre`, `construction-reprise`, `echelle-combat` conformes ; `baies` en échec, identique sur le commit `98001dc` (KI-107) ; aucun script de `tests/game` relancé ; (7) non observés dans le navigateur (vérifiés hors navigateur) : dépôt d'or extrait, de baies, dépôt du Paladin, rang N3 et plus, Scierie détruite | (1), (2), (3) **décisions d'Antoine** ; (4) à juger ; (5) fait ; (6) dette de test ; (7) non observé |
| KI-112 | `/favicon.ico` absent : chaque page du jeu (build et serveur de développement, 4173 compris) produit une erreur 404 dans la console ; sans effet sur le jeu, mais elle apparaît dans les relevés d'erreurs des captures et des essais | Confirmé (2026-11-24, G83) ; correction triviale (icône dans `public/` ou balise `<link rel="icon">`), non faite (passe de sauvegarde) |
| KI-111 | Minimap, vue rapprochée : le symbole d'un **petit** gisement de **pierre** n'a que 3 pixels clairs dans son contour sombre (14 pour un gisement normal), mesuré à 1600 × 900 | Constaté le 2026-11-24 (G83, `tests/game/minimap-carte-jeu.cjs`) ; dessin de G71 ; **lisibilité à juger par Antoine** (piste : agrandir le petit symbole de pierre) |
| KI-110 | Rendu officiel de jour (sans `?ambiance`) : l'herbe G79 et les matières (peintes ou posées par un biome) sont calibrées sous le Sous-bois ; elles y sont éclaircies d'un facteur provisoire (×1,3 / ×1,5 / ×1,22, `OFFICIAL_EXPOSURE` de `render/groundDemo.ts`). Mesure : avant correction, l'herbe officielle était 1,44 fois plus lumineuse que l'herbe G79 ; après, la bande G79 reste un peu plus sombre et moussue que la prairie (texture plus contrastée) | Réglage provisoire du 2026-11-24 (G83), jugé sur captures en 1920 × 1080 ; **à juger par Antoine sur son écran** |
| KI-109 | Villageois autonome, cargo plein, sans point de collecte : il repasse en Garde puis relance seul la récolte environ chaque seconde ; l'événement « aucun point de collecte » se répète (un message par seconde possible) | Observé le 2026-11-24 (G83, en analysant `tests/sim/hotel-de-ville.mts`) ; comportement antérieur à G83 ; le test lisait l'ordre à la 60e seconde et dépendait de la phase de cette boucle (attente adaptée, voir le test) ; **à décider** (arrêter les relances tant que rien n'a changé ?) |
| KI-108 | Eau peinte dans l'éditeur : profondeur, rives, berges humides, reflets et ondulations du nouveau rendu, mais **aucun courant** (le courant suit le tracé `MapDef.rivers` des rivières générées) ; une rivière dessinée à la main reste une eau calme | Limite connue (G83) ; piste : courant déduit de la forme de l'eau peinte, ou outil de tracé ; **à décider** |
| KI-107 | Baies proches du camp (G64) : sur la graine 117 × 20, un seul groupe de buissons dans l'anneau de 26 à 48 cases (deux attendus) ; ailleurs deux ou trois. La place y manque surtout autour des buissons (deux cases dégagées exigées) entre camps neutres, couloirs, forêt et désormais l'eau | Constaté le 2026-11-24 (G83, `tests/sim/baies.mts` : un contrôle en échec) ; eau repoussée à 38 cases et essais supplémentaires sans effet sur cette graine ; pistes : groupes proches posés avant les camps neutres, marge d'une case pour eux ; **à décider** (les six buissons garantis dans l'enceinte restent) |
| KI-106 | Héros coincé contre la palissade : graine 2024, carte de référence × 1, `tests/sim/depart-camp.mts` : en allant de la sortie du camp au gisement de pierre (-30 ; -3), le Héros s'arrête au pied du mur sud (-5,8 ; 15,3) avec l'ordre « injoignable », et un second ordre échoue aussitôt ; pourtant le gisement est joignable dans la grille du jeu (chemin de 26 pas calculé depuis ce point, monde reconstruit sans les autres unités) | Constaté le 2026-11-24 (G83) : la nouvelle eau a changé la disposition de cette carte (rotation du camp, gisements), ce qui révèle le cas ; cause non établie (hypothèses : case de départ prise dans l'emprise d'un mur, ou unités voisines) ; un contrôle en échec ; **à corriger** dans la navigation (hors passe) |
| KI-105 | Masque des chemins de nuit (`render/pathMask.ts`, Sous-bois de nuit) et matières peintes (G82) : les cases de chemin du village sont redessinées avec la surface par défaut (herbe du jeu) et le masque y peint le chemin ; si les abords du village étaient peints d'une matière (ou un jour un biome), le bord de ces cases montrerait l'herbe du jeu au lieu de la matière | Limite connue depuis le 2026-11-24 (G82), non constatée en jeu : aucune carte de Survie ne peint de matière aujourd'hui ; **biomes (G83) : sans effet** (leur sol naturel passe par le même matériau que les cases cachées) ; reste le cas d'une matière peinte à la main au bord des chemins du village |
| KI-104 | Lumières des portes de palissade (`render/warmLights.ts`) : 4 lumières partagées. Au-delà de quatre portes dont la lumière atteint le cadre en même temps (portes construites par le joueur), les suivantes attendent qu'une lumière se libère ; une porte peut alors entrer dans le cadre avant d'être pleinement éclairée | Limite connue depuis le 2026-11-24 (G81) : sans effet sur le camp de départ (4 portes, 4 lumières) ; mesuré sur un essai à 6 portes (2 fictives) : une entrée à 89 % de lumière pendant 2 images ; pistes : réservoir plus grand ou approximation shader (DESIGN_DECISIONS A5), à décider |
| KI-102 | Sous-bois de nuit : les parvis compacts des deux Maisons et de l'Auberge du camp ne touchent pas le chemin (bande d'herbe de 0,2 à 0,3 case). La liaison existe, mais `data/villagePaths.ts` la fait partir de l'entrée des grands abords en cases, trop loin du parvis compact du masque de nuit | Confirmé le 2026-11-23 (G78, mesuré sur le masque et en instrumentant le calcul ; rendu visible par la terre mate) ; **Auberge raccordée le 2026-11-24 (G79, demande d'Antoine)** par son agrandissement : en 3 × 3, son parvis rejoint la liaison dans le masque (mesuré) ; le court tronçon essayé dans la même passe a été retiré, inutile ; **Maisons : ouvert** (correctif possible : ce même tronçon, de l'entrée compacte au début de la liaison, masque seulement ; à décider) |
| KI-101 | Chemins du village de largeur très variable (« plaques de terre retournée ») : union lissée cumulée entre les capsules d'un même chemin (0,92 à 3,44 cases au lieu de 1,12), puis passage aux cases (jusqu'à 8 cases) ; abords de 3,9 × l'emprise | **Corrigé le 2026-11-29** (G77) : une forme par chemin (médiane 1,16 case) ; habillage continu et abords compacts dans le Sous-bois de nuit ; rendu en cases inchangé ailleurs (chemins plus réguliers) |
| KI-100 | Erreur 404 en console au chargement : `/favicon.ico` (aucune icône déclarée dans `index.html`, le navigateur la demande d'office) | Identifiée (2026-11-27) ; **sans effet sur le rendu ni le jeu** ; non corrigée (hors passe) |
| KI-99 | Gisements agrandis de 30 % (G72) : le rocher déborde de ses cases bloquées (0,23 case ; 0,28 pour un petit) ; le corps d'une unité peut en frôler le bord | **Corrigé le 2026-11-25** (G73) : rocher posé droit, deux bouts de collision, chemins et emplacements de travail alignés ; restent hors collision des arêtes de moins de 0,07 case |
| KI-98 | `tests/sim/deplacement-groupe.mts` : une vérification en échec depuis les petits gisements (G71) — après un changement d'ordre, une unité sur 20 met 6,9 s (limite 5 s) à progresser de 2 cases | **Corrigé le 2026-11-25** (G73) : blocage mutuel de trois Sentinelles sur le point de passage d'une porte ; règle de franchissement des points de passage revue. Les petits gisements n'étaient pas la cause |
| KI-97 | Anneaux au sol rognés par endroits en vue éloignée (hauteur de vue > ~28), même sur sol plat : profondeur multi-échantillonnée relue avec une marge fixe | **Corrigé le 2026-11-23** (G68) : tolérance d'un pixel de pente dans le test des repères |
| KI-96 | HUD V1 (G67) : limites — anciennes règles CSS du HUD encore présentes (inactives), infobulles natives hors barre Construire, pas de fiche pour un tas, disposition non conçue sous 1 024 px, rendu jugé sur captures | Constaté (2026-11-22) ; **appréciation d'Antoine attendue** |
| KI-95 | Passe G66 (ralliement sur ressource, anneaux, visuels) : limites — anneau de décor de l'éditeur non harmonisé, unité incapable de récolter non produite en jeu, survol non mesuré sur la machine de référence | Constaté (2026-11-23) ; règles tranchées et rendu présenté validé par Antoine le même jour |
| KI-94 | Ligne d'annonce : chaque dépôt d'un Villageois autonome affiche « Dépôt terminé — stock : … » ; avec plusieurs Villageois, la ligne en est presque toujours occupée | Observé (parcours du 2026-11-23) ; **décision d'Antoine attendue** (annoncer seulement les dépôts commandés ?) |
| KI-93 | Grille de combat G65 : combats d'unités environ 3 fois plus longs (cadences inchangées) ; temps fixes (réparation, construction, mana, résurrection) relativement plus forts face aux dégâts ; Tourbillon du Paladin niv. 1 qui n'achève plus un groupe de Maraudeurs ; Baliste hors proportion (×12) ; Soin à 17 % des PV du Paladin ; aucune partie complète mesurée | Hypothèses à vérifier (2026-11-22), **ressenti à juger par Antoine** |
| KI-92 | Nourriture (G64) : buisson de baies procédural provisoire (aucun modèle dans les assets), geste de cueillette emprunté (accroupi, sans outil, rien dans les mains) ; nourriture finie (ni ferme ni repousse) ; Hôtel de ville seul dépôt de nourriture ; noms des ressources masqués sous 1200 px ; économie d'une partie complète non mesurée | Limites assumées (2026-11-22), **rendu et ressenti à juger par Antoine** |
| KI-87 | Mages et Archers immobiles sans attaquer près d'un obstacle : cible sous la portée minimale de la Boule de feu, tir coupé par un bâtiment, cible hors de portée derrière une porte verrouillée ; Féticheur ennemi inactif devant une palissade | Corrigé (2026-11-20, simulation ; mesuré et testé en jeu) ; **validé par Antoine après essai en jeu (2026-11-21)** ; **limites Ouvertes (G60)** : unités de mêlée inchangées, sorties par une porte automatique (Garde) |
| KI-84 | Brouillard hors vision : grandes trouées presque transparentes à côté de nappes denses (cimes et plateaux au-dessus des nappes, trous du bruit) | Corrigé (2026-11-20, rendu seul, mesuré) ; **rendu validé visuellement par Antoine** (2026-11-20) |
| KI-83 | Marqueur d'un ordre de déplacement invisible dans le brouillard (assombri dans le gris, noyé dans le noir) | Corrigé (2026-11-20, rendu seul ; vérifié à l'écran par un test) ; ressenti à juger par Antoine ; **mesure du test corrigée (2026-11-23)** : l'échec intermittent de `brouillard-ordre-vision-jeu` était un défaut de mesure |
| KI-80 | `placement-jeu.cjs` : attente antérieure à G53 (Auberge sans production), en échec au commit 93e05bf ; `editeur-procedural.cjs` recalé le 2026-11-18 | **Corrigé (2026-11-23)** : la pose du Villageois visait un point fixe tombé sur une Maison posée plus tôt par le test (refus légitime du jeu) ; le test prend un point valide pour le jeu |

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

- **Statut** : limite assumée (2026-11-02) ; largement levée le 2026-11-23 (G69 : plus d'or des ennemis), puis
  **levée** le même jour (G70 : ni or des camps, ni butin des barils ; `World.resourcePiles` n'existe plus).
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
- **Constat** : l'Écurie (modèle 2 × 3) était ajustée à l'emprise 3 × 3 des
  producteurs ; le gisement d'or est le Rocher E avec des pépites
  procédurales (aucun asset dédié).
- **Mise à jour** (2026-11-21, G62, demande d'Antoine) : Écurie agrandie de
  20 %, uniformément : modèle 2,62 × 3,0 → 3,14 × 3,6 cases. À × 1,20 dans
  3 × 3, il aurait débordé de 0,07 et 0,3 case : emprise **4 × 4**,
  `modelScale` 0,9, rayon 2,0 ; marges de 0,43 et 0,2 case. Aperçu, collisions,
  grille et points de travail suivent l'emprise (vérifié par
  `tests/game/reprise-chantier-jeu.cjs` et `tests/sim/construction-reprise.mts`).
  Changement de jeu : elle demande plus de place pour être posée. Le modèle
  reste un peu plat ; **taille à juger par Antoine**.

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
- **Corrigé** (2026-11-23) — **défaut du jeu**. Cause établie : toutes les annonces partagent une seule ligne
  sous l'indicateur de vague (`WaveIndicator.flash`), le dernier message remplace le précédent ; le Paladin
  achève le dernier garde et ramasse au contact (G42) l'or qu'il lâche à ses pieds, au pas suivant : « +3 or »
  effaçait « Camp de pillards nettoyé ! 8 or au sol » avant qu'il soit lisible (règle décrite dans
  `CURRENT_STATE.md` §6 quater : « nettoyé : annonce »). Correction : les annonces de camp (« découvert »,
  « nettoyé ») sont **prioritaires** : elles gardent la ligne pendant leur affichage (1,6 s, durée de
  l'animation) ; un message ordinaire arrivé entre-temps (le dernier seulement) s'affiche juste après, jamais
  perdu. Vérifié : `camp-boucle.cjs` passe sans modification du test ; journal de la ligne : « Camp de pillards
  nettoyé ! … » puis « +2 or » 1,56 s après. Le contrôle échoue toujours si l'annonce manque ou est écrasée.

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
  Diagnostic en production du 2026-11-21 : KI-88.

### KI-97 — Anneaux au sol rognés en vue éloignée

- **Statut** : corrigé le 2026-11-23 (`DESIGN_DECISIONS.md` G68).
- **Constat** : capture d'Antoine (petit bâtiment, contour cyan interrompu au contact du chemin). Reproduit en
  jeu : à partir d'une hauteur de vue d'environ 28, jusqu'à la moitié des pixels d'un anneau manquaient, devant
  comme derrière, sur la terre comme sur l'herbe, pour un bâtiment, une unité ou une ressource, sans rien devant.
- **Cause établie par mesures** : ni la hauteur du sol (anneau posé à la hauteur logique, surfaces non
  rehaussées) ni la superposition des couches du sol (sans le décalage de profondeur des bandes de transition :
  aucun changement). La passe des repères compare la profondeur de son fragment à celle de la scène, résolue
  depuis un rendu **multi-échantillonné** (MSAA ×4) : sans multi-échantillonnage, la perte disparaît. L'écart
  vaut une fraction de la pente de profondeur d'un pixel, qui grandit avec le dézoom ; au-delà d'environ 28, il
  dépassait la marge fixe (0,03 de pose + 0,01 de biais) : biais 0,03 nécessaire à 32, 0,08 à 45.
- **Correction** : `OVERLAY_DEPTH_SLOPE` (`render/fogOfWar.ts`) — le test ajoute un pixel de pente de
  profondeur du fragment (`fwidth`). Après correction, la perte ne dépend plus du biais ; seules restent les
  parties réellement cachées (arrière d'un bâtiment, troncs, unités). Vérifié de 9 à 60 de hauteur de vue,
  inclinaisons 35 à 65°, maisons, Hôtel de ville, Auberge, Baliste, Villageois, Paladin, arbre, gisements, sur
  terre, herbe et pente.
- **Limite** : la tolérance laisse voir un repère à moins d'un pixel de profondeur derrière un objet (pied d'un
  mur) ; non observé à l'écran.

### KI-96 — HUD V1 (G67) : limites de la première version

- **Statut** : constaté le 2026-11-22 (`DESIGN_DECISIONS.md` G67).
- **Rendu** : contrôlé sur captures à 1600 × 900 et 1024 × 640, pas en partie réelle par Antoine. Aucune
  mesure de performance du HUD (les vignettes sont calculées une fois, une douzaine à l'ouverture du menu
  Construire).
- **Vérifications (2026-11-22)** : `tsc --noEmit` et `vite build` vers un dossier temporaire (le `dist` servi
  à une partie ouverte n'a pas été réécrit) ; `test:sim` ciblé (`cargo`, `collecte`, `villageois-autonomie`) ;
  les 27 scripts `test:game` qui lisent le HUD, dont le nouveau `hud-v1-jeu.cjs`, sur le code final. **Non
  lancés** : les 20 autres scripts en jeu, le reste de `test:sim`, la campagne de performance, la fenêtre Tauri.
- **Dette CSS** : les anciennes règles du HUD restent dans `ui/style.css` ; elles sont neutralisées (couche
  `base`, éléments remis à zéro dans `ui/hud.css`), pas supprimées. Nettoyage à faire.
- **Infobulles** : carte riche pour les tuiles Construire seulement ; sorts, actions de la fiche et boutons
  gardent l'infobulle du navigateur (`title`). La raison d'un blocage et l'effet d'une recherche sont en plus
  écrits sous l'action ; l'explication des commandes (ralliement, porte, mode de la Baliste) reste en infobulle.
- **Fiche** : pas de fiche pour un petit tas (étiquette seule) ; le Héros seul sélectionné garde sa fiche
  réduite au portrait et au nom (G50) ; pas d'onglets.
- **Vignettes** : pose et cadrage fixes ; palissade et porte : une pièce de 3 cases ; Baliste : copie de sa tour.
  Une vignette manque tant que son modèle n'est pas chargé (case vide, puis image).
- **Fenêtre** : disposition vérifiée à 1600 × 900 et 1024 × 640 ; non conçue en dessous de 1 024 px de large.
  Avec beaucoup de Héros, leurs cartes compactes défilent dans le bloc ; essayé avec six Héros à 1024 × 640 :
  quatre cartes compactes visibles, la cinquième en faisant défiler la pile, la carte active toujours visible.
  La barre de défilement elle-même n'a pas été observée (le navigateur des tests masque les barres).
- **Disposition personnalisée** : les blocs se règlent en position et en échelle ; les réglages locaux des
  anciens blocs (Héros, Sorts, Action, Inventaire, Construire, Vague, XP) sont retirés au premier lancement.
- **Annonces** : toujours un message à la fois ; un message ordinaire peut en remplacer un autre.
- **Finition du 2026-11-23** (minimap ronde, zoom, alertes, quatre sorts, médaillon) :
  - **À-coup à la première fiche d'un type** (constaté le 2026-11-23, régression de la passe HUD V1) : **corrigé le
    2026-11-23** (G68, reprise). Cause double, mesurée : (1) la vignette de la fiche créait un moteur de rendu hors
    écran et y compilait les matériaux du modèle (premier Villageois : 480 ms, puis 52 à 80 ms par nouveau type) ;
    (2) la première fiche affichée faisait compiler au navigateur ses programmes de dessin de la page (dégradés,
    ombres, arrondis du HUD : ~200 ms dans son processus GPU, trace Chrome). Correction : tout le catalogue de
    vignettes et les portraits des Héros sont préparés au lancement, derrière l'écran de chargement, puis les
    fiches types y sont affichées une fois, presque transparentes. Après : 6 à 23 ms au premier clic, aucun rendu
    de vignette déclenché par une sélection ; `selection-flash-jeu.cjs` passe, exigences inchangées.
  - Alertes de la minimap : temps de l'interface (une pause ne les fige pas) ; regroupement par distance (10 cases)
    à une alerte de moins de 5 s, quel que soit l'allié touché ; aucune alerte sonore ni annonce.
  - Minimap : les coins de sa boîte, hors du disque, laissent passer les clics vers le terrain ; boutons de 26 px ;
    sous ~370 px de haut (disque minimal de 96 px), les boutons toucheraient le contour (non conçu). (Un arbre
    abattu restait dessiné sur la minimap : corrigé le 2026-11-24, G71, mise à jour locale du fond.)
  - Sorts : les touches 5 et 6 ne font plus rien ; aucun Héros n'a plus de quatre sorts.
  - **Vérifications (2026-11-23)** : `tsc --noEmit` ; `vite build` vers un dossier temporaire ; `test:sim`
    ciblé (`defense-locale`, `degats-types`, `echelle-combat`, `baies`, `camp`, `camp-portes`,
    `camps-authored`, `depart-camp`, `grande-carte`, `monde-naturel`, `richesse-monde`, nouveau
    `chemins-village`) ; `test:game` : `hud-v1`, nouveau `minimap-zoom-alertes`, `minimap-espace`,
    `auberge-heros`, `raccourcis-hud`, `inventaire`, `mort-heros`, `anneaux`, `apercu-survie`,
    `brouillard-ordre-vision`, `overlay-profondeur`, `standard`, `placement` OK ; `selection-flash` en échec
    (ci-dessus). **Non lancés** : les autres scripts en jeu et de simulation, la campagne de performance, Tauri.
- **Dates** : la passe G66 est datée du 2026-11-23 dans la documentation et les commentaires, alors que son
  commit (`1f29a23`) est du 2026-11-22 d'après l'horloge de la machine. Écart signalé, non corrigé ; cette
  passe est datée d'après l'horloge (2026-11-22).

### KI-95 — Passe G66 : limites du ralliement sur ressource, des anneaux et des visuels

- **Statut** : constaté le 2026-11-23 (`DESIGN_DECISIONS.md` G66).
- **Tranché le 2026-11-23** : Héros et Villageois reçoivent l'ordre de récolte à la sortie (capacité de
  récolter) ; le clic droit ne sélectionne plus la source (cible d'ordre distincte) ; aucun anneau au dépôt.
- **Cible de récolte** : l'anneau jaune de la source visée suit la sélection en cours ; il disparaît si l'ordre
  de l'unité est reporté vers une source voisine (source sans place), même si elle récolte toujours.
- **Palette** : l'orange rouge adverse est conservé.
- **Unité incapable de récolter, en jeu** : vérifié en simulation (`tests/sim/ralliement-ressource.mts`) et
  par le test de ralliement existant (`ergonomie-jeu`, Auberge), pas par une production réelle de soldats
  avec un drapeau sur une ressource.
- **Source inaccessible** : l'ordre est donné, puis abandonné avec l'annonce « Aucun accès à cette ressource »
  (une fois par unité sortie) ; le drapeau n'est pas retiré. Chaque Villageois suivant refait l'essai.
- **Éditeur** : les unités y prennent le nouveau style d'anneau (tons allié / adverse au lieu de la couleur du
  camp) ; l'anneau de sélection d'un décor, d'un bâtiment ou de la Baliste de l'éditeur garde l'ancien style.
- **Survol** : un pointage toutes les 80 ms quand la souris bouge, 250 ms curseur immobile ; mesuré sur le
  monde ×20 (325 entités, 16 819 sources) à ~1,6 ms par pointage, en test sans tête. Non mesuré sur la
  machine de référence en production.
- **Visuels** : buissons, gisements d'or, icônes et anneaux contrôlés sur captures (hauteur de jeu et vue
  rapprochée, 1600 × 900 et 1024 × 640) ; rendu présenté **validé par Antoine** (« cela rend très bien »,
  2026-11-23). Le gisement d'or épuisé garde les gravats d'avant.
- **Relief** : les anneaux des objets fixes épousent le sol sommet par sommet ; l'anneau d'une unité s'incline
  avec la pente. Mesuré sur la carte de référence (graine 12345) : anneau d'un Villageois incliné de 26,6° sur une
  pente de 0,5 par case ; anneau d'un arbre à cheval sur une marche : 0,5 d'écart de hauteur entre ses sommets,
  partie arrière masquée par le relief. Sur une pente vue de biais, l'anneau d'unité paraît très aplati (il
  est couché sur le sol) : lisibilité à juger en jeu.

### KI-94 — Ligne d'annonce occupée par les dépôts des Villageois autonomes

- **Corrigé le 2026-11-22 (G67)** : seul un dépôt commandé par le joueur s'annonce ; les dépôts de la boucle de
  récolte sont silencieux. La priorité des annonces de vague reste à décider.

- **Statut** : observé le 2026-11-23 (parcours normal ×20, graine 12345, 3 à 4 Villageois autonomes) ; non
  modifié : la règle à retenir est une décision de design.
- **Constat** : `handleCargoEvents` (`main.ts`) annonce « Dépôt terminé — stock : … » à **chaque** dépôt complet,
  Villageois autonomes compris : sur la fin d'un parcours de 4 min, 10 des 12 dernières annonces étaient des
  dépôts. Une annonce ordinaire (« Vague 2 ! », « Recherche terminée », …) peut être remplacée par un dépôt
  arrivé juste après ; seules les annonces de camp sont prioritaires depuis KI-72.
- **Pistes** (à trancher) : n'annoncer que les dépôts commandés par le joueur ou ceux du Héros ; rendre
  prioritaires les annonces de vague.

### KI-93 — Grille de combat G65 : effets à surveiller

- **Statut** : hypothèses de la passe du 2026-11-22 (duels et scénarios reproductibles mesurés avant / après,
  trois premières vagues jouées sans joueur ; aucune partie complète). Ressenti **à juger par Antoine**.
- **Rythme** : la référence demandée (120 PV, 8 dégâts) porte le nombre de coups pour tuer de 5 à 15 entre deux
  Hommes d'armes ; les cadences étant conservées, les duels durent environ 3 fois plus longtemps (4,7 → 15,9 s
  mesurés) et les vagues aussi. Les issues des duels ne changent pas.
- **Temps fixes** : réparation (10 s pour 100 %), construction, régénération du mana, recharges, résurrection et
  délai entre vagues ne dépendent pas des PV ; face à des dégâts 3 fois plus lents en proportion, ils pèsent
  plus : réparer une palissade sous les coups compense environ 10 Maraudeurs au lieu de 3,4 ; le Paladin lance
  environ 3 Soins par combat au lieu d'1.
- **Tourbillon** : 35 % de l'attaque, inchangé : au niveau 1, environ 64 % des PV d'un Maraudeur par lancement
  (il en achevait trois) ; au niveau 5, il les achève de nouveau.
- **Baliste** : 24 dégâts (×12 au lieu de ×8) pour rester une arme qui compte (5 carreaux par Maraudeur au lieu
  de 8 en stricte proportion, 3 avant) ; part estimée des dégâts d'une vague ~27 % (~20 % visé jusqu'ici).
- **Soins** : suivent les dégâts (×8) : même rendement par seconde qu'avant, mais le Soin ne rend plus que 17 %
  des PV d'un Paladin niv. 1 (50 % avant).
- **Mage** : un groupe d'Archers n'est plus détruit en une Boule de feu (3 PV contre 4 dégâts avant) ; il en
  faut 3, et le recul disperse la cible (6 mesurées sur 4 Traqueurs immobiles).
- **Affichage** : PV actuels de la fiche arrondis au point supérieur ; dégâts avec bonus en pourcentage affichés
  au dixième (« 9.9 », point décimal de la fiche existante).
- **Parcours normal du 2026-11-23** (×20, graine 12345, règles normales, joueur scripté : un Villageois aux
  baies, un à l'or, un au bois ; mesures, pas un équilibrage) : premier Paladin abordable vers 109 s de jeu
  (150 nourriture et 50 or réellement récoltés) ; vagues 1 et 2 repoussées par la Baliste automatique et le
  Paladin en Garde **sans qu'il perde un PV** (le Soin n'a donc pas servi) ; la ville n'a que 48 XP après deux
  vagues (niveau 2 à 50) : avec G65, les XP de vague restent celles d'avant, la progression de la ville en
  début de partie n'est pas accélérée.

### KI-92 — Nourriture et buissons de baies : limites (G64)

- **Statut** : limites assumées de la passe du 2026-11-22 (code, tests de simulation et en jeu, captures ;
  aucune partie complète mesurée). Rendu et ressenti **à juger par Antoine**.
- **Visuel provisoire** : aucun modèle de buisson de baies dans les assets (les six `plant_bush*` du Nature Kit
  sont des plantes pointues sombres, proches des décors). Buisson rond procédural (quatre sphères à facettes,
  vert feuillage) et baies rouges ; buisson épuisé : même forme, plus petit, olive, sans baies. Lisible de près
  et à la hauteur de jeu (captures), à remplacer par un vrai modèle.
- **Geste** : aucun clip de cueillette ; les récolteurs jouent les petits gestes accroupis du Héros (ceux de la
  construction), sans outil et sans baies dans les mains. Cap vers le buisson pendant le geste.
- **Économie** : nourriture finie (aucune ferme, aucune repousse) ; seul l'Hôtel de ville l'accepte (pas de
  moulin) ; une ancienne carte dessinée ne reçoit que le groupe garanti de son camp (800 nourriture pour la
  partie avec le stock de départ). Un Villageois ne coûte plus d'or. Démarrage mesuré
  (`tests/sim/demarrage-economie.mts`) ; partie complète non mesurée.
- **Interface** : sous 1200 px de large, la ligne économique masque les noms des ressources (icônes, valeurs et
  infobulles gardées), sinon elle chevauchait l'indicateur de vague à 1024 px (mesuré).
- **Buissons collés** : un clic droit peut désigner le voisin du buisson visé (même groupe) ; l'étiquette et
  l'anneau montrent le buisson réellement choisi.
- **Mesures de test** : le compteur de programmes de shader se lit sur le moteur du jeu (`__R.renderer`) : le
  portrait d'un Héros est dessiné par un autre moteur WebGL.

### KI-91 — Départ sans Héros et plusieurs Héros : limites (G63)

- **Statut** : limites assumées de la passe du 2026-11-21 (lecture du code et tests ; aucune partie complète
  mesurée).
- **Or, coffres et objets au sol** : seuls les Héros ramassent l'or de butin (tas des ennemis tués, or des
  camps), ouvrent les coffres et prennent les objets. Avant le premier recrutement, ce butin reste au sol
  (il ne disparaît pas, KI-47). Les Villageois récoltent et déposent l'or des gisements, inchangé.
- **Aperçu de la Survie dans l'éditeur** : **corrigé le 2026-11-21** (retouche de G63) : il dessinait encore un
  Héros à l'ancienne place de départ ; il montre désormais exactement le départ d'une nouvelle partie de même
  configuration (2 Villageois, Hôtel de ville, Auberge, 2 Maisons, aucun Héros ; vérifié par
  `tests/game/apercu-survie-jeu.cjs`, graines 12345 ×20 et 42 ×1). Le marqueur du Départ dans l'éditeur garde
  le Héros d'essai, celui que crée « Tester le scénario » (inchangé, G63, question ouverte).
- **Outil `arrowTown.grantXp`** : l'expérience est ajoutée hors d'un pas de simulation ; la montée de niveau
  qui en résulte s'applique aux Héros mais n'a ni éclat de la barre, ni message, ni effet 3D (événements
  effacés au pas suivant). Les morts ennemies, seule source du jeu, ont tous ces retours.
- **Noms** : « Paladin » seul, puis « Paladin 1 » et « Paladin 2 » dès le deuxième recrutement (numéros dans
  l'ordre de recrutement, Héros à terre compris).
- **Population** : chaque Paladin occupe 2 places ; une file d'Auberge attend la place comme toute unité
  (« population pleine »), sans message propre aux Héros.

### KI-89 — Villageois : reprise d'un chantier par clic droit

- **Statut** : corrigé le 2026-11-21 (G62) ; reproduit puis vérifié en jeu
  (`tests/game/reprise-chantier-jeu.cjs`). Curseur marteau : **à juger par
  Antoine**.
- **Constat** : un Villageois sélectionné, clic droit sur un chantier allié
  (commencé par le Héros puis laissé), recevait un simple déplacement
  (ordre `move`, mesuré sur l'état d'avant) : il ne construisait pas.
- **Cause** : la simulation acceptait déjà l'ordre `build` d'un Villageois
  sur tout chantier allié, et un chantier ne retient que son avancement et
  sa durée (aucun constructeur). C'est l'ordre contextuel de `main.ts`
  (`issueRightClickOrder`, branche des Villageois) qui n'avait pas le cas
  « chantier » : seuls ressource, bâtiment endommagé et dépôt y étaient.
- **Correction** : cas « chantier » ajouté (ordre `build`, après les
  autres) ; curseur marteau au survol d'un chantier que la sélection peut
  poursuivre ou d'un bâtiment allié endommagé qu'elle peut réparer, mêmes
  cibles que le clic droit, sans recherche de chemin.
- **Vérifié** : reprise Héros → Villageois et Villageois → Héros, après un
  autre ordre, la mort ou l'arrêt (Garde) du premier : progression gardée,
  chantier terminé par le second, coût payé une seule fois, stock inchangé
  à la reprise (`tests/sim/construction-reprise.mts`, test en jeu).
- **Règle de contribution** (inchangée) : chaque constructeur au contact
  avance le chantier de dt / durée par pas, sans bonus ni plafond (deux
  constructeurs : deux fois plus vite) ; une réparation n'a qu'un réparateur
  par bâtiment.
- **Limites** : le curseur ne dit pas si le stock permet la réparation ; le
  Villageois construit avec sa hache (KI-64).

### KI-90 — Constructeurs à distance de leur chantier

- **Statut** : corrigé le 2026-11-21 (G62, simulation) ; mesuré en jeu et en
  simulation ; **rendu à juger par Antoine**.
- **Constat** (mesuré en jeu, état d'avant) : Héros et Villageois
  construisaient et réparaient avec le corps à 0,77–0,80 case du bord de
  l'emprise (jusqu'à ~1,1 case du modèle visible), parfois tournés de biais :
  les coups frappaient le vide.
- **Cause** : l'unité s'arrêtait dès l'entrée à portée de travail (0,8 case),
  vers le point de travail le plus court à pied (souvent celui à 0,6 case, ou
  une simple case à portée), et gardait le cap de sa marche d'arrivée.
- **Correction** : point de travail choisi dès le début de l'ordre, même à
  portée, avec une préférence pour le contact ; travail une fois au point ;
  repli : gêné à portée 0,5 s, travail là où il est ; point inatteignable
  (à moins de 3 cases, sans progrès 1 s), écarté ; cap vers le point le plus
  proche de l'emprise. Portées de combat inchangées.
- **Vérifié** : 64 cas (Maison, Caserne, Écurie, palissade ; Héros et
  Villageois ; quatre côtés ; construction et réparation) : corps à 0,16–0,20
  case du bord, jamais dans l'emprise ; trois constructeurs partis du même
  côté : tous au travail (écarts 0 / 0 / 0,36) ; en jeu : Héros à 0,19 case,
  tourné vers l'emprise (écart de cap 0°) ; navigation-boucle « A* borné » :
  7 au pire (seuil 30).
- **Limites** : Maison et Tour sont plus petites que leur emprise
  (`modelScale` 0,8) : le corps touche l'emprise, le modèle est à ~0,26–0,31
  case ; le démarrage du travail prend quelques dixièmes de seconde de plus.

### KI-88 — Fluidité des grandes cartes : diagnostic du 2026-11-21

- **Statut** : diagnostiqué (mesures en production, profils, expériences alternées). **Causes 1 et 2
  corrigées le 2026-11-21** (G61, étape 1 sans la réserve de lumières des camps ; détail plus bas,
  « Correction du 2026-11-21 ») ; **gain mesuré le 2026-11-23** (« Mesures du 2026-11-23 » plus bas) ; le reste
  n'est pas corrigé.
  Repère de travail fixé par Antoine : cadence régulière autour de 60 images/s à ×20 sur son PC (×32 pour
  suivre la progression des coûts) ; ni atteint ni garanti.
- **Correction du 2026-11-21** (étape 1 de G61, sans la réserve de lumières des camps, décision séparée) :
  - **état des lumières entre les passes** : toute lumière de la scène du jeu est aussi sur la couche des
    repères (`fogOfWar.shareLightWithOverlays`, appelé à la création : soleil, appoint et ciel du
    `Renderer`, feux des camps, sources chaudes du camp, réserve des effets) ; la passe des repères voit
    donc le même ensemble de lumières que la scène principale, et ne recalcule pas la carte d'ombre
    (`shadowMap.autoUpdate` faux le temps de cette passe : three 0.185 n'y fait alors rien). Les repères
    sont des matériaux non éclairés : aucun effet sur l'image ;
  - **matrices** : `scene.matrixWorldAutoUpdate` faux ; `Renderer.render` met la scène à jour une seule
    fois par image, après `fitShadow` (qui déplace le soleil), soit au même instant qu'avant ; sol et
    décors instanciés scellés (`meshHelpers.sealStaticSubtree`) : plus parcourus, sauf une fois après la
    reconstruction d'un morceau de sol (`ChunkedTerrainView` le signale) ; souches, gravats et autres objets
    du plateau restent parcourus ;
  - **effet technique mesuré** (`tests/game/couts-rendu-jeu.cjs`, carte de référence) : versions de l'état
    des lumières d'un matériau éclairé sur 30 images : 30 avant, 1 après ; aucun nouveau programme ; carte
    d'ombre dessinée une fois par image ; une mise à jour de la scène par image (deux avant) ; sol et décors
    scellés : aucun parcours (à ×20, ~9 650 objets de moins par mise à jour d'après l'inventaire du
    diagnostic) ;
  - **image inchangée** (vérification technique) : rendus comparés au même instant, corrections actives
    puis ancien fonctionnement rétabli dans la même page (build corrigé, Edge sans fenêtre visible) : ×20,
    graines 12345 et 42, village (zoom 12 et 31, pivot, inclinaison 45°), marqueurs d'ordre dans le
    visible, le gris et le noir avec l'anneau de sélection, forêt, relief, camp et son feu, aperçu vue
    entière et intermédiaire : 0 % des pixels à plus de 3 niveaux d'écart en jeu (écart maximal 1 à 4 sur
    255, comme entre deux rendus identiques) ; aperçu intermédiaire : 0,004 à 0,021 % des pixels, autant
    entre deux rendus identiques (eau animée). L'appréciation visuelle d'Antoine reste à venir ;
  - **gain de performance : mesuré le 2026-11-23** (voir « Mesures du 2026-11-23 » ci-dessous) ;
  - **non traités** : réserve de lumières des camps (décision séparée), premier ordre coûteux, images
    longues et compilations de shaders en partie, simulation, affichage par régions.
- **Mesures du 2026-11-23** (références figées `tests/perf/references/rendu-avant` et `rendu-apres`, mêmes
  règles et même vision ; `comparer.cjs` : ×20 et ×32, 2 passages par variante en ordre alterné, cache des
  shaders chauffé d'abord ; **16 sessions valides sur 16**, aucune perte de premier plan ni du focus, poste
  non verrouillé ; charge concurrente relevée avant chaque session : Chrome ~1 à 2 % du processeur et
  **~16 % du moteur 3D du GPU** pendant toute la série, identique pour toutes les variantes). Médianes
  (images/s ; intervalle médian / p95 ; CPU moyen par image) :

  | Scénario | Avant | Après | Après sans lumières | Après sans matrices |
  |---|---|---|---|---|
  | ×20 village (défilement) | 99,5 ; 9,8 / 12,6 ms ; 9,42 ms | 132 ; 7,0 / 10,5 ; 7,06 | 116,2 ; 7,97 ms | 101,9 ; 9,01 ms |
  | ×20 village (rotation) | 88,3 ; 10,4 / 13,7 ; 10,72 | 124,3 ; 7,4 / 10,3 ; 7,38 | 102,3 ; 9,06 | 94,5 ; 9,77 |
  | ×20 groupe (1er ordre) | 74,4 ; 12,4 / 16,4 ; 12,82 | 102 ; 8,8 / 12,5 ; 9,06 | 87,1 ; 10,82 | 78,7 ; 11,84 |
  | ×20 groupe (stabilisé) | 67,4 ; 13,8 / 18,8 ; 13,80 | 93,6 ; 9,7 / 14,1 ; 9,80 | 78,1 ; 11,97 | 70,2 ; 13,01 |
  | ×20 camp | 70,8 ; 12,8 / 16,8 ; 12,83 | 98,8 ; 9,4 / 13,9 ; 9,38 | 83,5 ; 11,19 | 71,8 ; 12,57 |
  | ×32 village (défilement) | 73,1 ; 12,7 / 17,1 ; 12,97 | 95,6 ; 9,2 / 14,5 ; 9,79 | 88,8 ; 10,57 | 71,7 ; 13,20 |
  | ×32 village (rotation) | 65,1 ; 14,1 / 18,3 ; 14,32 | 90,9 ; 9,4 / 14,1 ; 9,93 | 78,5 ; 11,96 | 67,3 ; 14,03 |
  | ×32 groupe (1er ordre) | 56,4 ; 18,6 / 21,3 ; 16,80 | 75,4 ; 11,0 / 16,8 ; 12,06 | 68,1 ; 13,99 | 56,7 ; 16,48 |
  | ×32 groupe (stabilisé) | 53 ; 18,8 / 22,7 ; 17,56 | 71,3 ; 11,9 / 18,1 ; 12,83 | 63,8 ; 14,75 | 52,1 ; 17,81 |
  | ×32 camp | 53,5 ; 18,9 / 22,9 ; 17,96 | 70,4 ; 12,5 / 19,3 ; 13,32 | 63,8 ; 14,51 | 51,5 ; 18,19 |

  - **gain des deux corrections** : CPU par image −25 à −31 % (×20 : −2,4 à −4,0 ms ; ×32 : −3,2 à −4,7 ms),
    images/s +31 à +44 % ; p95 en baisse partout ; images > 50 ms : 0 à 1 à ×20 dans les deux états, ×32 camp
    8 → 4 ; programmes compilés pendant la partie : identiques (+6 au combat du camp, 0 ailleurs) ;
  - **part de chaque correction** (coût de son retrait du build corrigé, protocole `PATCH`) : lumières (état
    des lumières entre les passes) +0,9 à +2,2 ms par image à ×20, +0,8 à +2,0 ms à ×32, et +2 programmes
    compilés ; matrices +1,9 à +3,2 ms à ×20, +3,4 à +5,0 ms à ×32 (la section « Renderer » remonte à 2 à
    3,8 ms). Les deux parts ne s'additionnent pas exactement (elles partagent une partie du coût de la passe
    des repères) ;
  - **à ne pas confondre** : ces chiffres comparent les deux références entre elles ; le jeu actuel (G65) est
    mesuré à part, ci-dessous.
- **Jeu actuel G65 (caractérisation séparée, 2026-11-23)** : build final servi sur 4173, même protocole
  (`session-jeu.cjs`, 2 passages par taille après une chauffe, aucune perte de premier plan ; adaptation de
  l'outillage : départ sans écran de choix du Héros et scénarios ancrés devant l'Hôtel de ville faute de Héros
  de départ, voir `tests/perf/README.md` ; les 20 unités du groupe et la bataille de 14 contre 14 restent
  ajoutées, comme dans les références). Médianes : ×20 village 137 à 147 images/s (intervalle 6,3 à 6,7 /
  p95 8,9 à 9,7 ms), groupe 101 à 108, camp 95 (p95 13,5), bataille 74 (p95 21, 1 image > 50 ms) ; ×32
  village 102 à 108 (p95 12,5 à 13,8), groupe 72 à 80, camp 69 (p95 19,7, 5 images > 50 ms), bataille 57
  (p95 27, 10 images > 50 ms) ; 6 programmes compilés au premier combat (camp), comme dans les références ;
  lancement 16,6 s à ×20, 26,7 s à ×32. **Non comparable** aux références (règles, vision, départ, contenu).
- **Image longue reproductible (hypothèse, non corrigée)** : dans la bataille artificielle, une image de
  120 ms à ×32 (68 à 72 ms à ×20) au même instant dans les 4 passages (~21 s du scénario), dont 53 à 55 ms de
  **simulation** pour 3 pas (33 ms pour 2 pas à ×20). Événement déterministe dont le coût croît avec la carte ;
  non identifié. Mesuré sans navigateur au lancement d'une vague : l'accessibilité depuis le camp
  (`World.reachableFromGoal`, inondation de toute la grille quand son cache est invalide) coûte 14,6 ms à ×20 et
  20,4 ms à ×32 ; la recherche des cases d'apparition 2,4 à 2,7 ms ; le lancement complet 9,6 et 14,6 ms. Piste
  pour une prochaine passe : identifier l'événement par un profil à cet instant, puis étaler ou mettre en cache
  ce calcul (optimisation plus large que la nuit, non engagée).
- **Conditions** : build de production (`npm run build` puis `vite preview`, sonde `?perf`,
  `render/perfProbe.ts`), Edge 158 lancé normalement avec un profil dédié, **visible au premier
  plan et maximisé**, une seule instance ; ANGLE Direct3D 11 sur la RTX 2070 (WebGL et composition
  accélérés, pilote 32.0.16.1656), i9-9900K, écran 1920 × 1080 à **239 Hz** ; canvas rendu
  1912 × 948, facteur de résolution 1 ; cache des shaders chaud (une session de chauffe d'abord).
  Aucun ralentissement des outils : pas d'émulation de fenêtre, aucun script injecté, pas le
  `Math.random` de `tests/game/lib.cjs`, `navigator.webdriver` faux, mesure sans appel à la page.
  Graine 12345, ressources Moyenne. Charge concurrente : un Chrome en lecture vidéo (≈ 5 % du
  décodeur vidéo, 3 à 4 % de CPU) pendant la session de chauffe, arrêté ensuite ; VS Code, Riot
  Client et le Bloc-notes en fond ; à quatre reprises, Chrome ou le Bloc-notes est repassé au premier
  plan à la fin d'un scénario (signalé, Edge remis devant avant chaque scénario). La fenêtre de
  mesure a d'abord été fermée à la main pendant l'usage du PC : sessions refaites une fois le PC libre.
- **Référence** (deux sessions par taille, `tests/perf/session-jeu.cjs` ; images/s, intervalle
  médian / p95 / max en ms, images de plus de 50 ms, CPU médian par image en ms) :

  | Scénario | ×20 (sessions 1 / 2) | ×32 (sessions 1 / 2) |
  |---|---|---|
  | Village, caméra fixe | 106 / 103 ; 8,8–9,1 / 11,5–11,8 / 17 ; 0 ; 8,4–8,7 | 76 / 71 ; 11,9–12,9 / 16–17 / 20–24 ; 0 ; 11,5–12,5 |
  | Village, défilement par le bord | 111 / 108 ; 8,8–9 / 12–12,3 / 28–33 ; 0 | 75 / 70 ; 12–14 / 20 / 50 ; 1 |
  | Village, rotation 90°/s | 101 / 99 ; 9,2–9,5 / 12 / 15 ; 0 | 74 / 69 ; 12,4–13,3 / 16,5–17,4 / 19–22 ; 0 |
  | Village, zoom 12 ↔ 31 | 107 / 105 ; 8,8–9 / 11,6–11,8 / 17 ; 0 | 75 / 70 ; 12–13 / 17–18 / 30–32 ; 0 |
  | Groupe de 20, premier ordre (forêt) | 83 / 82 ; 11,2–11,3 / 15 / 52–54 ; 1 | 62 / 57 ; 15,5–18,9 / 20–21 / 35–59 ; 0–1 |
  | Groupe, retour au village | 79 / 78 ; 12,4–12,6 / 16,5–16,7 / 47 ; 0 | 58 / 55 ; 17–19 / 22 / 74–75 ; 2–3 |
  | Groupe, ordre « stabilisé » | 78 / 75 ; 12,3–12,7 / 16,1–16,4 / 36 ; 0 | 57 / 56 ; 18,8–19,1 / 21–22 / 35–36 ; 0 |
  | Combat contre un camp (règles normales) | 86 / 81 ; 10,9–11,7 / 15–16 / 40–43 ; 0 | 59 / 57 ; 17–18 / 22 / 473 et 68 ; 6–8 |
  | Bataille 14 contre 14 (adaptation) | 69 / 63 ; 13,6–15,3 / 19–23 / 74–81 ; 5–6 | 48 / 43 ; 20–22 / 31–34 / 115 et 477 ; 15–19 |

  Adaptations : 20 unités ajoutées sans coût (8 Fantassins, 6 Archers, 3 Piquiers, 3 Sentinelles) ;
  bataille artificielle de 14 contre 14 (Fantassins, Archers, Piquiers, Mages contre Maraudeurs,
  Traqueurs, Féticheurs), qui ne représente pas une partie normale ; le reste suit les règles
  normales (camps, vague 1 à 120 s, brouillard). Le premier ordre de la session coûte une image de
  52 à 54 ms à ×20 ; les premières apparitions d'effets sont traitées avec les gels (plus bas).
  Appels de dessin de l'image complète (toutes passes) : 500 à 1 015 ; triangles 530 000 à 940 000.
- **Le processeur limite, pas la carte graphique** (×20, village) : résolution divisée par deux,
  images/s inchangées (96), occupation 3D du GPU 70 % → 38 % (compteurs Windows) ; temps GPU par
  requêtes `EXT_disjoint_timer_query` 7 ms médian au village, 11 à 12 ms en forêt et en bataille,
  surestimés (attentes du GPU entre deux envois comprises). CPU par image ≈ intervalle entre images.
  Expériences de diagnostic (rendu seul, restaurées) : carte d'ombre figée +15 images/s, décors masqués
  +16, sol masqué +32.
- **Répartition du CPU d'une image** (×20, village fixe, médianes, sonde) : scène principale 4,9 ms
  (342 appels), carte d'ombre 1,3 ms (278 appels), passe des repères 1,1 ms (**2 appels**), nappes et
  composition du brouillard < 0,1 ms (GPU 0,3 ms), vues des unités 0,44 ms, barres de vie 0,2 ms,
  brouillard affiché 0,1 ms, HUD 0,02 ms, minimap 0,05 ms en moyenne (jusqu'à 3 ms quand elle se
  redessine), simulation 2,5 ms par pas (0,75 ms par image en moyenne) ; hors JavaScript (trace) :
  styles, mise en page, peinture et composition du DOM ≈ 4 % du fil principal.
- **Causes établies** :
  1. **état des lumières réévalué à chaque image** (corrigé le 2026-11-21, plus haut) : la passe des repères (`FogOfWarPass.render`,
     couche 1) rend la scène sans ses lumières ; three.js change alors la version de l'état des
     lumières deux fois par image et réévalue le programme de chaque matériau éclairé
     (`getParameters`, `getProgram` : ≈ 11 % du fil principal au profil). Expérience (lumières aussi
     sur la couche 1, ombre non recalculée pendant cette passe) : −1,0 à −1,4 ms par image ;
  2. **matrices de toute la scène recalculées à chaque rendu de la scène** (deux par image ; corrigé le
     2026-11-21, plus haut) :
     `updateMatrixWorld` visite les ~22 600 objets (×20 ; ~36 200 à ×32), plateau figé compris
     (9 659 objets : 3 336 morceaux de sol, 6 316 paquets de décors dont ~6 070 masqués), ≈ 16 % du fil
     principal ; c'est l'essentiel du coût de la passe des repères. Expérience (une mise à jour par
     image, sous-arbres statiques sautés) : repères 0,4–0,5 ms, −0,7 à −1,2 ms par image. **Les deux
     expériences ensemble** : village 100 → 137 images/s, forêt 91 → 123 (CPU −2,6 ms, −29 %), mêmes
     appels de dessin et mêmes triangles (2 passages alternés par cadrage) ;
  3. **parcours et tests de champ** de tous les objets visibles à chaque passe (`projectObject`,
     `intersectsObject` ≈ 12 %) : les ~3 300 morceaux de sol de 16 cases sont testés à chaque passe,
     sans exclusion par région ;
  4. **coût par appel de dessin dans three.js** : ≈ 14 µs par appel dans la scène principale,
     ~2 100 appels WebGL par image pour ~620 appels de dessin ;
  5. **simulation** (sans navigateur, `tests/perf/simulation.mts`, aucun joueur actif) : pas de
     1,9 ms à ×1 (57 entités ; 95 % dans les collisions contre les obstacles), 2,3 ms à ×20
     (322 entités), 3,9 ms à ×32 (499 entités). À ×32 : déplacement 69 % (séparation et voisinage de
     toutes les unités, gardes de camp au repos comprises), ciblage 20 % (1,5 % à ×1) : chaque entité
     est comparée à toutes les autres, coût en carré du nombre d'entités.
- **Gels** :
  - **ramasse-miettes écarté** (traces) : 5 à 6 collectes mineures par seconde de 1 à 3 ms, une
    majeure de 13 à 55 ms par bataille ;
  - **compilations de shaders en partie** (`GetProgramiv`) : 30 ms (×20, bataille), **2,1 s**
    (×32, bataille, une trace) ; 1,5 s et 336 ms pendant la session de chauffe (profil neuf). Les gels
    d'environ 470 ms à ×32 (un par session de combat) se passent hors du JavaScript de l'image :
    compilation probable, **non établie** pour chacun ;
  - **lumières des camps** : une `PointLight` par camp (39 à ×20, 64 à ×32), toujours présente
    (intensité nulle hors vue) : chaque shader éclairé est compilé avec 54 ou 79 lumières ponctuelles,
    variantes qui changent avec la graine et la taille. Coût par image faible (feux masqués : +2 à 3 %),
    mais tout changement du nombre de lumières recompile tous les matériaux éclairés (expérience :
    image figée 8,9 s sans cache). Contribution aux compilations en partie et à « Préparation de
    l'affichage » : **probable, à confirmer** ;
  - images de 50 à 95 ms en combat : rattrapage de 2 à 7 pas de simulation (15 à 56 ms, recherches de
    chemin) plus le rendu.
- **Effet de la taille** (×20 → ×32 ; même cadrage, contenu différent : même graine mais monde généré
  autrement, +30 % de triangles au village pour le même nombre d'appels) : CPU par image +2,8 ms au
  village (simulation +0,9 ms par image, pas 2,6 → 4,1 ms ; repères +0,7 ; scène +1,1 ; ombre +0,3 ;
  vues des unités +0,2), objets de scène 25 000 → 38 600, lumières 57 → 82. Dépend encore de la
  taille totale :
  - **sol** construit en entier au lancement (9,2 s à ×20, 14,5 s à ×32 : 53 % du lancement) et
    gardé, tableaux des géométries compris (~243 Mo estimés à ×20, ~380 Mo à ×32) ;
  - **décors** : un InstancedMesh par modèle, matériau et paquet de 32 cases (6 317 à ×20, 10 025 à
    ×32), masqué tant qu'aucun de ses décors n'est révélé (au-delà de 1 500 paquets), mais parcouru
    pour les matrices ; révélation une image sur six sur toutes les entrées (0,05–0,08 ms par image) ;
  - **aucune exclusion par région** : sol et paquets parcourus et testés à chaque passe ;
  - **vision et exploration** : brouillard par tuiles (0,1–0,2 ms par image), faible ;
  - **unités éloignées** : simulées en entier (voulu) ; leurs vues parcourues à chaque image
    (`UnitViews.sync`, 0,44 → 0,66 ms), animations déjà coupées sous le brouillard ;
  - **chargement** (1re partie ; 2e partie entre parenthèses) : ×20 17,5 s (15,2), ×32 29,4 s
    (25,3 ; 55,6 s au premier lancement ×32 de la session) ; génération 2,1 / 3,3 s, regroupement des
    décors 1,4 / 2,5 s, préparation de l'affichage 3,1 / 6,4 s (1,2 / 2,4 s à la 2e partie) ;
  - **nettoyage** : au retour au menu, le monde quitté reste en mémoire jusqu'à la partie suivante
    (×20 : 193 Mo d'objets JS et 459 Mo de tableaux typés, contre 31 et 164 Mo au menu vierge) ; pas
    d'accumulation d'une partie à l'autre ; pic pendant la construction de la partie suivante non mesuré.
- **Mémoire** : mesurée (après ramasse-miettes forcé) : objets JS 221 Mo et tableaux typés 464 Mo à
  ×20, 315 et 636 Mo à ×32 ; compteurs Windows : mémoire GPU dédiée du processus GPU d'Edge ~200 Mo au
  menu, 544 Mo (×20) et 569 Mo (×32) en partie (les géométries ne partent au GPU qu'à leur premier
  dessin) ; mémoire privée du processus de la page ~890 Mo au menu, 1,55 Go (×20), 1,73 Go (×32).
  Estimée : cible de la scène (HalfFloat, 4 échantillons) ~104 Mo, canvas antialiasé ~55 Mo, carte
  d'ombre 32 Mo, textures ~86 Mo. Non disponible : mémoire réelle par ressource dans le pilote.
- **Aperçu de l'éditeur** (mesuré à part ; simulation suspendue, ombres éteintes par le fondu) : vue
  entière 72 images/s à ×20 (3 874 appels, 4,8 millions de triangles, CPU et GPU ~13 ms), 44 à ×32
  (6 053 appels, 7,6 millions) ; vue intermédiaire (hauteur / 3) 98 et 60 images/s.
- **Optimisations déjà présentes, et leurs limites mesurées** : sol en morceaux de 16 cases (mais
  ~3 300 morceaux parcourus et testés à chaque passe) ; décors instanciés par paquets et masqués tant
  qu'ils sont inexplorés (mais ~6 300 nœuds parcourus) ; plateau figé (`freezeStaticTransforms` : plus
  de calcul, mais toujours visité deux fois par image) ; vues masquées sans matrices ni animations
  (`skipMatrixUpdatesWhileHidden`) ; brouillard par tuiles ; index spatial des obstacles ; ombre ajustée
  à la vue avec fondu ; préchauffage des shaders (mais variantes liées au nombre de camps, et objets
  apparus plus tard compilés en partie) ; mémoire des transitions limitée (`MEMO_ALL_CELLS`).
- **Incertitudes** : attribution des gels de ~470 ms ; part réelle du GPU (requêtes surestimées) ; effet
  d'une machine plus modeste (seule la machine de référence est mesurée ; le CPU y limite déjà) ; pic
  mémoire au changement de partie ; deux sessions par taille seulement, sur une graine.
- **Protocole** : `arrow-tactics/tests/perf/README.md` (sessions, aperçu, chargement, simulation).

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
- **Échec intermittent du test : cause établie et corrigée** (2026-11-23) — **défaut de mesure**, pas du jeu.
  Scène maîtrisée (même préparation, 8 captures alternées avec / sans marqueur, cartes des pixels changés) : en
  zone noire, le marqueur ne change **aucun** pixel hors de son emprise (0 à 20) ; en zone visible, l'écran
  change autant entre deux captures **sans** marqueur (1 200 à 5 500 pixels hors emprise : Villageois
  autonomes qui marchent et cueillent, feu de camp, unités au repos) qu'entre une capture avec et une sans.
  Le contrôle comparait **une** paire avec / sans à **une** paire de bruit (« hors emprise ≤ max(400, 2 × bruit
  + 200) ») : deux tirages d'un bruit très variable. Nouvelle mesure : 8 captures alternées (4 bascules, 3 paires
  de même état) ; ne comptent que les pixels qui changent à **chaque** bascule et **jamais** entre deux captures
  du même état ; seuils : au moins 300 pixels du marqueur dans l'emprise, écart minimal ≥ 60, **au plus 400**
  pixels corrélés hors emprise (le plancher d'avant, sans le terme adaptatif), bruit de même état dans
  l'emprise < 1/4. Mesuré : 1 650 à 1 665 pixels du marqueur, 0 à 176 hors emprise (6 mesures). **Capacité de
  détection vérifiée** par fautes injectées : marqueur décalé de 3 cases (0 dans l'emprise, ~1 600 dehors) et
  marqueur absent (0) : échec dans les deux zones. Test : 2 réussites sur 2 seul, sur un serveur neuf.
  Hypothèse « Villageois » de G64 : ils sont bien une des sources du bruit, mais pas la seule (feu, unités).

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

- **Corrigé** (2026-11-23) — **préparation de test obsolète**, pas un défaut du jeu. Scène maîtrisée (copie du
  test instrumentée) : le point visé pour la pose du Villageois était un décalage fixe depuis sa position
  (+3,43 ; +3,71) ; depuis le camp de départ de G53, il tombe à 0,7 case de la Maison posée plus tôt par le
  test lui-même en (3,26 ; 8,62) : fantôme rouge, refus légitime. Le test prend désormais le premier point
  **valide pour le jeu** (fantôme vert, Maison tournée de 15°) parmi des décalages autour du Villageois, l'ancien
  en premier, et vérifie en plus la position exacte du chantier ; contrôles inchangés (chantier, rotation, ordre
  au Villageois seul, Maison terminée). `placement-jeu.cjs` passe (98 s, serveur neuf).

- **Statut** : confirmé le 2026-11-18 : mêmes échecs sur une copie propre du commit `93e05bf` (sans les
  modifications locales) et sur la branche de travail.
- **Constat** : `editeur-procedural.cjs` attend « les mêmes 4 portes, ouvertes » dans « Tester le
  scénario » (`testGates` : quatre portes fermées, posées fermées depuis G53). `placement-jeu.cjs` passe
  toutes ses vérifications puis attend 30 s le bouton de production de l'Auberge (`produceUnit`), qui
  n'existe plus depuis G53 (`TimeoutError`, dernière étape non jouée).
- **Piste** : recaler ces deux attentes (portes fermées ; production à l'Hôtel de ville). Non fait : hors
  de la passe « grand monde ».
- **Mise à jour** (2026-11-21, passe G63 : départ sans Héros, Auberge) : `placement-jeu.cjs` recalé en partie :
  l'Auberge recrute le Paladin, la dernière étape attend donc un Paladin sorti hors de l'emprise de l'Auberge
  tournée (avant : le bouton de production du Villageois, absent depuis G53, `TimeoutError`) ; elle passe. Reste
  l'échec « Villageois sélectionné : … Maison terminée » (pose refusée, point du test sur la Maison posée plus
  tôt), non recalé. Le Paladin de préparation de ce test est créé après l'arrêt des Villageois : créé avant, un
  Villageois encore en marche s'arrêtait sur un point de pose (une unité bloque toute pose). Suite complète sur
  les sources finales (serveur Vite neuf) : 38 OK sur 41 ; échecs : `camp-boucle` (KI-72 seul), `placement-jeu`
  (ci-dessus) et `brouillard-ordre-vision-jeu` (« ancre au monde » : 676 pixels changés hors du marqueur entre
  deux captures), qui passe deux fois sur deux relancé seul : échec intermittent observé dans la suite complète,
  **cause non établie** (hypothèse non vérifiée : mouvement dans la scène pendant les captures sous charge) ;
  reste **ouvert**, attentes du test inchangées.
- **Mise à jour** (2026-11-23, nuit de consolidation) : `brouillard-ordre-vision-jeu` (mesure, KI-83),
  `placement-jeu` (préparation, KI-80 ci-dessus) et `camp-boucle` (jeu, KI-72) corrigés. Suite complète sur les
  sources finales (serveur Vite neuf) : **41 OK sur 42** ; seul échec : `mort-heros-jeu` (« caméra ni forcée ni
  déplacée », écart de 0,0004 case). Cause établie (copie instrumentée, 2 reproductions) : un Villageois arrêté
  par la préparation au **contact** du Paladin de test (distance 1,00, somme des rayons) l'écartait encore de
  ~0,0004 case par pas (séparation des corps) et la caméra qui suit le Héros actif suivait ce glissement ;
  préparation complétée (Villageois à moins de 2 cases écartés à 3 cases), égalité exacte de la caméra toujours
  exigée. Relancé **seul** après la suite : 2 réussites sur 2 (résultat distinct de la suite complète).
- **Mise à jour** (2026-11-22, passe G65) : suite complète sur les sources finales (serveur Vite neuf) : **38 OK
  sur 42** (mêmes 42 fichiers que G64) ; échecs : `camp-boucle` (KI-72, même annonce), `placement-jeu` (même
  contrôle du Villageois), `brouillard-ordre-vision-jeu` (« ancre au monde ») et `item-editeur` (attente
  obsolète de la grille G65, adaptée, puis OK relancé seul : résultat distinct de la suite complète).
  `brouillard-ordre-vision-jeu` relancé seul : 2 échecs sur 2 (« zone visible », puis « zone visible » et
  « ancre au monde ») ; le même fichier de test contre les sources G64 (copie hors dépôt, serveur dédié) : 2
  échecs sur 2 (« zone visible ») : **pas une régression G65**. Cause toujours **non établie**, attentes
  inchangées.
- **Mise à jour** (2026-11-22, passe G64) : suite complète sur les sources finales (serveur Vite neuf) : 35 OK
  sur 42 (**correction du 2026-11-22, passe G65** : « 37 OK sur 44 » écrit d'abord était une erreur de
  comptage — 44 est le nombre d'entrées du dossier `tests/game`, dont `lib.cjs` et `out/` ; 42 fichiers ont
  bien été lancés, 7 en échec) ; mêmes échecs connus `camp-boucle` (KI-72, même annonce) et `placement-jeu` (même contrôle du
  Villageois) ; `brouillard-ordre-vision-jeu` échoue cette fois sur « marqueur à l'écran en zone visible »
  (1 665 pixels dans l'emprise du marqueur, mais 4 663 changés ailleurs contre 2 178 de bruit) ; relancé seul :
  un échec (même contrôle), une réussite. Diagnostic hors dépôt (copie du test, serveur de développement
  dédié) : avec les Villageois tenus inactifs, le contrôle « zone visible » échoue encore 2 fois sur 3 (≈ 1 230
  pixels hors du marqueur contre ≈ 350 de bruit) et « ancre au monde » 3 fois sur 3 : l'hypothèse « Villageois
  autonomes qui traversent la zone filmée » (nouvelle depuis que la nourriture entre dans leur autonomie) est
  **écartée**. Cause toujours **non établie**, intermittent **ouvert**, attentes du test inchangées. Les quatre
  autres échecs de cette suite étaient des attentes liées aux coûts ou à la nouvelle autonomie, adaptées et
  revérifiées (`editeur-procedural`, `noyau-jeu`, `villageois-jeu`, `mort-heros-jeu` ; G64, KI-92).
- **Mise à jour** (2026-11-21, passe G62 : construction, placement, vision × 1,40) : 22 tests en jeu ciblés
  sur un serveur Vite neuf ; `placement-jeu.cjs` : mêmes échec (pose du Villageois refusée, `builders` [2],
  ordre `guard`) et `TimeoutError` qu'au 2026-11-19 ; `camp-boucle.cjs` : seule l'annonce de nettoyage
  (KI-72), comme avant la vision × 1,40. Tests non recalés.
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

### KI-99 — Rochers des gisements plus larges que leurs cases

- **Statut** : **corrigé le 2026-11-25** (G73). Taille ×1,30 conservée (normal et petit), emprises inchangées
  (2 × 2 et 1 × 1) : aucun passage en 3 × 3, aucun gisement déplacé.
- **Mesure du modèle** (« Rocher E », ×1,30) : 2,47 × 1,76 cases pour un gisement 2 × 2, 1,56 × 1,11 pour un petit.
  Il ne tient dans ses cases sous aucune orientation. Posé **droit** (grand axe sur X ou sur Z), il n'en dépasse
  que par ses deux **bouts**, de 0,23 case (0,28 pour un petit, 0,35 pour un 3 × 3), sur la partie centrale du côté.
- **Correction, une seule règle** (`config/resourceNodes.ts`) lue par le rendu et la simulation :
  - **orientation** : quart de tour exact, choisi par un hachage de la position (stable) ; une rotation enregistrée
    dans une carte est ramenée au quart de tour le plus proche ;
  - **collision** : aux cases du gisement s'ajoutent deux boîtes, une par bout (`depositEndCaps`) ; les tirs ne
    sont pas concernés ; elles disparaissent avec le gisement épuisé ;
  - **chemins** (`sim/pathfinding.ts`) : une case qui borde un bout est **fermée** si la suite est bouchée (passage
    restant plus étroit que le plus petit corps) ; sinon elle reste libre et son point de passage est décalé au
    milieu de sa partie libre (`PathGrid.waypointShift`) ;
  - **emplacements de travail** (`sim/harvestStands.ts`) : reculés de la profondeur du bout devant les deux bouts,
    inchangés sur les flancs ; le corps du travailleur est à 0,15 case du rocher partout ;
  - **anneaux** : agrandis de la même marge.
- **Compromis géométriques** : restent hors collision quelques arêtes du rocher (moins de 0,07 case) ; les coins
  du gisement gardent leur dégagement d'origine (un corps passe en diagonale comme avant) ; les rochers ne sont
  plus tournés librement (4 orientations au lieu d'un angle quelconque).
- **Effet sur les cartes** : aucun décor déplacé. Monde standard ×20, graines 12345 et 99999 : 932 bouts de
  collision, **aucune case de passage fermée**, aucune case libre coupée du camp, ~1 550 cases de bord à point de
  passage décalé. Carte de référence, graine 12345 : une case fermée, contre le gisement de pierre du camp.
- **Écartés, avec la raison** : marge uniforme sur les quatre côtés (elle fermait à un corps de rayon 0,6 le
  passage en diagonale entre le coin d'un gisement et un arbre voisin : 1,13 case pour 1,2 de large) ; emprise
  3 × 3 pour tous (change les cartes générées et les passages du village, sans nécessité).
- **Vérifié** : `tests/sim/gisements.mts` §9 (Héros et Villageois contournent le volume sans y entrer, normal et
  petit, deux axes ; emplacements hors du volume ; points de passage tenables) ; capture en jeu sur le monde ×20
  (8 Villageois autour d'un gisement d'or normal, 4 autour d'un petit : aucun dans le rocher).

### KI-98 — `deplacement-groupe` : réaction lente d'une unité après un changement d'ordre

- **Statut** : **corrigé le 2026-11-25** (G73). Seuils du test inchangés (0,5 s et 5 s).
- **Constat** : graine 12345 ×20, groupe de 20 unités, ordre lointain changé à 8 s : toutes arrivent, aucun ordre
  abandonné, mais une unité met 6,93 s à progresser de 2 cases vers la nouvelle destination (limite du test : 5 s).
- **Diagnostic** (trace pas à pas de l'unité lente, même graine, même groupe, mêmes ordres) : c'est la dernière
  Sentinelle (rayon 0,6) de la file, dans la **porte sud** au moment du changement d'ordre.
  - Prise en compte du nouvel ordre : 0,13 s. Chemin de 88 points calculé au même pas : aucune attente de chemin.
  - Pas de collision avec le terrain ni d'attente devant une porte fermée : les seuls contacts relevés sont ceux
    des deux autres Sentinelles.
  - **Blocage mutuel** : trois Sentinelles ont le même prochain point de passage, le centre de l'unique case
    franchissable de la porte, à atteindre à moins de 0,3 case. Deux l'ont déjà dépassé, poussées par la file, et
    y reviennent ; la troisième pousse en sens inverse. Vitesse ≈ 0,01 case/s pendant ~5 s, sans que le
    garde-fou de navigation se déclenche (les corps bougent encore un peu).
  - Les **petits gisements n'y sont pour rien** : sans eux la même file existe (unité la plus lente : 2,27 s) ;
    les positions diffèrent de ~0,1 case et le blocage ne se forme pas. Effet papillon, pas une cause.
- **Correction** (`sim/systems/movement.ts`, `waypointReached`) : un point de passage est franchi quand l'unité
  est à portée de son centre (règle d'origine) **ou** qu'elle se trouve dans sa case et l'a déjà dépassé en
  direction du point suivant. Une unité poussée au-delà du centre continue au lieu de revenir.
- **Mesure après correction** : prise en compte 0,13 s ; 2 cases parcourues en 1,03 s au plus (avec et sans petits
  gisements : 1,57 s avant l'ajout des bouts de rocher).
- **Le contrôle ne confondait pas** attente normale et absence de réaction : le blocage était réel. La vérification
  de réactivité est conservée telle quelle.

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
