# Tests d'Arrow Tactics

Petite suite de vérification, reprise des scripts des passes précédentes et
mise dans le dépôt le 2026-11-04 (passe de modernisation 1,
`docs/DESIGN_DECISIONS.md` G40). Ce n'est pas une couverture complète :
chaque script fixe un contrat observable (démarrage, production, talents,
Forge, défaite, cargo, camps, murs, générateur) et échoue si ce contrat
change.

Toutes les commandes se lancent depuis `arrow-tactics/`.

| Commande | Contenu | Durée indicative |
|---|---|---|
| `npm run test:sim` | `tests/sim/*.mts` : Node seul, sans navigateur ni Vite | environ 3 min |
| `npm run test:game` | `tests/game/*.cjs` : Playwright + Edge, Vite dédié | plusieurs minutes |
| `npm test` | les deux, dans cet ordre | |

Un seul script : `node tests/run-sim.mjs modernisation` ou
`node tests/run-game.mjs forge` (filtre sur le nom de fichier ; plusieurs
mots possibles).

**Mesures de performance** (2026-11-21, hors de `npm test`) : `tests/perf/`,
mode d'emploi dans `tests/perf/README.md` (build de production servi, Edge
visible au premier plan, sonde `?perf`).

`tests/game/couts-rendu-jeu.cjs` (2026-11-21, KI-88, G61 étape 1 ; ~30 s,
graine 12345 à la taille de référence) protège les deux corrections des coûts
fixes du rendu, invisibles à l'écran : toute lumière de la scène est aussi sur
la couche des repères et l'état des lumières retenu par three.js pour les
matériaux éclairés ne change pas sur 30 images (avant : une nouvelle version à
chaque image, 30 en 30 images), sans nouveau programme ; carte d'ombre dessinée
une fois par image ; une seule mise à jour des matrices de la scène par image ;
sol et décors instanciés scellés jamais parcourus, sol parcouru une fois après
`markStaticSubtreeDirty` ; Héros en marche : matrice monde de sa vue à jour à
chaque image, squelette animé. Contre l'état d'avant (commit `8e4c234`) :
contrôles 1 et 2 en échec, puis arrêt (fonction absente).

Nourriture, buissons de baies et coûts de recrutement (2026-11-22, G64) :
- `tests/sim/baies.mts` (~30 s) : données (100 par buisson, 2 s, sans outil, Hôtel de ville seul dépôt, 200 au
  départ, remise à neuf) ; génération : reste de la carte IDENTIQUE à avant les baies (empreintes figées sur le
  générateur d'avant la passe : 12345, 42 et 117 à ×1, 12345 à ×20 ; à mettre à jour si le générateur change
  volontairement), baies après tous les autres obstacles, déterminisme ; groupes de 5 à 7 buissons, au moins
  deux autour du camp, places et dégagement (graines 12345, 42, 117, 1, 7 à ×1, 12345 et 117 à ×20) ; groupe
  garanti de 6 buissons dans l'enceinte (4 rotations) ; accès : un poste de travail relié à la cour pour
  chaque buisson ; récolte réelle (geste, contact, cargo, dépôt, retour), épuisement à 100 exactement, case
  libérée, buisson suivant ; interruption et reprise ; 4 Villageois sur un groupe (conservation exacte) ;
  Paladin ; cargo perdu à la mort ; autonomie ; sauvegarde et chargement ; ancienne carte sans baies ;
- `tests/sim/nourriture-couts.mts` (< 2 s) : grille (9 unités recrutables, nourriture pour toutes, temps,
  population, stats et valeur inchangés) ; messages et formats ; paiements réels par la file (une opération,
  refus sans prélèvement, ordres répétés, annulation une fois), recrutement d'un Villageois, d'un Homme d'armes
  et d'un Paladin ; population pleine ; améliorations et technologie à nourriture ; `payCost` tout ou rien ;
- `tests/sim/demarrage-economie.mts` (~5 s) : MESURE du démarrage (camp réel, 2 Villageois aux baies, un
  Villageois commandé dès que possible, 5 min sans vague) ; pas un équilibrage ;
- `tests/game/nourriture-jeu.cjs` (~2 min 30, format standard ×20) : départ (stock, ligne économique, groupe du
  camp) ; brouillard (buisson d'une zone inconnue non dessiné, puis découvert sans compilation de shader) ;
  Villageois aux baies par un vrai clic droit, dépôt (200 → 210) ; Villageois recruté, manque de nourriture
  (bouton, touche A) ; Paladin ; épuisement (buisson vide, case libérée, aucun shader compilé) ; HUD à
  1 600 × 900 et 1 024 × 640 avec deux cartes de Héros et la minimap. Préparations annoncées dans l'en-tête ;
- `tests/game/apercu-survie-jeu.cjs` : fidélité des baies ajoutée (l'aperçu dessine chaque buisson, la partie a
  les mêmes sources de nourriture) ;
- **Attentes adaptées** (« ATTENTE ADAPTEE le 2026-11-22 (G64) » dans le fichier) : `cargo`, `collecte`,
  `hotel-de-ville`, `modernisation`, `noyau-depart` (l'Hôtel de ville accepte la nourriture ; outil perdu : seules
  les baies, sans outil, peuvent être reprises seules), `depart-camp` (6 buissons garantis en plus, sources 1 × 1
  mesurées comme des arbres), `technologies` (nourriture FOURNIE par la préparation, prix du Piquier),
  `ville-heros`, `auberge-heros-jeu` (Paladin 150 nourriture + 50 or, nourriture ajoutée au stock), `forge-jeu`
  (format de coût unique ; Camp d'archerie : emplacement de repli, l'ancien est pris par le groupe de baies),
  `depart-jeu` (6 buissons, 200 nourriture), `villageois-jeu` (libellé du Paladin), `editeur-procedural` (6
  buissons garantis dans « Tester le scénario »), `noyau-jeu` (Villageois payé en nourriture ; 1000 nourriture
  fournies par la préparation), `mort-heros-jeu` (Villageois tenus inactifs : l'un d'eux, parti aux baies,
  poussait le Paladin mesuré). Aucun coût n'est neutralisé globalement.

Corrections du 2026-11-23 (échecs connus traités) :
- `tests/game/brouillard-ordre-vision-jeu.cjs` : **mesure corrigée** du marqueur à l'écran (KI-83) : 8 captures
  alternées avec / sans marqueur ; ne comptent que les pixels qui changent à chaque bascule et jamais entre deux
  captures du même état (le bruit de la scène, Villageois, feu, unités au repos, variait trop d'une paire à
  l'autre). Seuils : 300 pixels dans l'emprise, écart minimal 60, au plus 400 pixels corrélés hors emprise.
  Capacité de détection vérifiée hors dépôt (marqueur décalé ou absent : échec) ;
- `tests/game/placement-jeu.cjs` : **préparation adaptée** (KI-80) : la pose du Villageois prend le premier point
  valide pour le jeu (fantôme vert) au lieu d'un décalage fixe tombé sur une Maison posée plus tôt par le test ;
  position exacte du chantier vérifiée en plus ;
- `tests/game/camp-boucle.cjs` : **inchangé**, passe depuis la correction du jeu (annonces de camp prioritaires,
  KI-72) ;
- `tests/game/mort-heros-jeu.cjs` : **préparation complétée** : les Villageois arrêtés à moins de 2 cases du
  Paladin de test sont écartés à 3 cases (un Villageois au contact le faisait glisser par la séparation des
  corps, et la caméra qui le suit avec) ; égalité exacte de la caméra inchangée.

Échelle des statistiques de combat (2026-11-22, G65) :
- `tests/sim/echelle-combat.mts` (< 2 s) : convention ×10 conservée et une seule conversion à l'affichage (fiche
  120 PV / 8 dégâts pour l'Homme d'armes, PV actuels en points entiers, Paladin 720 / 20) ; grille de base des
  10 unités et des gardes ; cadences, portées, vitesses, aggro, ratés, valeur (XP), prix et population
  inchangés ; capacités (Boule de feu 28, soin d'Oracle 15, bouclier 25) et sorts (Soin 120, Tourbillon à 35 %
  inchangé) ; bonus fixes à l'échelle et pourcentages intacts (Armes forgées : 90 → 99 internes, sans
  troncature) ; renforts de vague ; équipement appliqué une fois ; Héros recruté à un niveau de ville avancé,
  montée de niveau d'un Héros vivant (PV actuels du même écart) et d'un Héros à terre, retour en jeu sans gain
  cumulé ; soins réellement rendus ; Tour, Baliste, palissade, Hôtel de ville ; Baril cassé en deux coups ;
  coût de réparation par proportion ; ressources inchangées ; découpage des barres de PV ; duels de référence
  (15 coups pour l'Homme d'armes, 6 pour le Paladin) ;
- **Attentes adaptées** (« ATTENTE ADAPTEE le 2026-11-22 (G65) » dans le fichier, ou libellé portant la nouvelle
  valeur) : simulation `acquisition`, `camp` (l'Épée du débutant posée par la préparation vaut maintenant +24 :
  elle était écrite en dur à l'ancienne valeur, le Paladin niveau 2 mourait), `collecte`, `construction-reprise`
  (chantier à 40 % de ses PV au lieu de 40 PV internes fixes), `degats-types`, `effets-arme`, `fin-de-vague`,
  `heros-niveaux`, `hotel-de-ville`, `loot-bank`, `mana-soin` (blessures plus grandes que le Soin),
  `modernisation`, `nourriture-couts`, `palissade` (fenêtre de 270 s au lieu de 90 : la brèche arrive environ
  3 fois plus tard, critères inchangés), `reparation` (dégâts en proportion des PV au lieu de 100 ou 150 PV
  internes fixes), `technologies` ; en jeu `auberge-heros-jeu`, `equipement-jeu`, `forge-jeu`, `inventaire`,
  `item-editeur` (feu de la Lame des braises du catalogue ; l'import d'un ancien item garde ses 3).

Départ sans Héros, Auberge, ville et plusieurs Héros (2026-11-21, G63) :
- **La Survie commence sans Héros.** `lib.cjs` : `openSurvival` lance la partie directement (plus d'écran de
  choix) ; un test d'une mécanique de Héros en crée un dans sa préparation, explicitement, avec
  `L.addTestHero(p, at?)` (`window.arrowHeroes.create` : Paladin au niveau de la ville, sans Auberge ni
  paiement, à l'ancienne place du Héros de départ par défaut). Aucun Héros n'est ajouté discrètement à toutes
  les parties. `L.selectHero` clique le portrait de la première carte.
- `tests/sim/ville-heros.mts` (< 1 s) : nouvelle run sans Héros ; Auberge (Paladin, 30 or, 20 s, 2 places),
  refus sans débit, file pleine, annulation remboursée une fois, attente de population ; XP de la ville sans
  Héros (combat réel de l'armée), à toute distance, rien pour un baril ; même XP avec 0, 1 ou 3 Héros ; montée
  commune (Héros à terre compris, retour à pleins PV du niveau) ; Héros recruté au niveau atteint ; mana,
  recharges, sacs, morts et délais propres, retours au même pas à des points distincts ; remise à zéro
  (`World.clear`) ; niveau requis : 1 partout, exigence 2 posée dans le test (chantier, palissade, porte
  refusés sans rien créer, débloqués à la montée) ; déterminisme ;
- `tests/game/depart-sans-heros-jeu.cjs` (~2 min, format standard ×20) : vrai lancement depuis le menu, sans
  écran de choix ni Héros, ville niveau 1 ; interface sans Héros (cartes, sorts, Inventaire masqués ; barre
  « Ville · Niv. 1 » ; touches 1, 2, I sans effet) ; Villageois qui récoltent seuls, Construire au clavier avec
  « Débloqué au niveau : 1 » partout, Auberge posée et construite par un Villageois ; exigence 2 posée dans la
  page (Maison verrouillée, refusée par la simulation, débloquée dès la montée) ; nouvelle partie par Échap,
  Quitter, Mode survie : ville remise à zéro, aucun Héros. Adaptations : 20 bois (et or) ajoutés pour l'Auberge,
  XP par l'outil `arrowTown.grantXp` ;
- `tests/game/auberge-heros-jeu.cjs` (~2 min 30) : recrutement payé (bouton et touche A), refus à 20 or et sans
  or, annulation remboursée ; deux Paladins sans vol de la sélection ni de la caméra ; deux cartes empilées,
  Héros actif, « Sorts : Paladin 1 », Soin et Tourbillon au niveau 1 ; Héros actif par portrait et par
  sélection dans le monde ; ordres = sélection ; touche 2 = Tourbillon du seul Héros actif ; inventaires
  séparés (I) ; XP d'une mort comptée une fois avec deux Héros ; montée commune sur une mort ennemie
  (badges, barre qui brille) ; troisième Paladin recruté au niveau 2 ; mort d'un Héros (carte grisée,
  barre de sorts sur un Héros debout) puis retour. Adaptations : or fixé, XP par l'outil, PV mis à 0.
- **Attentes adaptées** (chaque fichier le dit dans son en-tête, « ADAPTE le 2026-11-21 (G63) ») :
  - simulation : `modernisation.mts` (armée de départ vide), `hotel-de-ville.mts` (l'Auberge recrute les Héros),
    `heros-niveaux.mts` (XP de la ville ; la portée de 12 cases remplacée par « toute mort ennemie »),
    `camp.mts` (XP des gardes comptée à la ville), `effets-arme.mts` (montée de niveau par la ville),
    `depart-camp.mts` (le Paladin des mesures de déplacement est une sonde, hors population du départ) ;
  - jeu, démarrage : `depart-jeu.cjs` (absence de Héros, caméra sur le camp ; sortie, pierre et or avec les
    Villageois), `standard-jeu.cjs` (« Mode survie » lance directement, double clic compris),
    `apercu-survie-jeu.cjs` (retouche du 2026-11-21 : lancement direct ; nouveau contrôle « fidélité du départ » :
    l'aperçu dessine les mêmes unités et bâtiments que la partie lancée ensuite, sans Héros, graines 12345 ×20 et
    42 ×1 ; il dessinait un Héros avant la retouche), `editeur-procedural.cjs` (nouveau contrôle : « Tester le
    scénario » garde son Héros d'essai, le fantassin de la carte et les 2 Villageois),
    `raccourcis-hud-jeu.cjs` (plus d'écran de choix : lancement direct vérifié, puis Paladin de préparation),
    `villageois-jeu.cjs` (la fiche de l'Auberge propose le Paladin) ;
  - jeu, Paladin créé en préparation (`L.addTestHero`, puis sélectionné par son portrait comme l'était le Héros de
    départ, sauf mention) : `baliste-reparation`, `brouillard-ordre-vision`, `camp-boucle`, `cargo`,
    `construction` (partie 2), `couts-rendu`, `defaite`, `equipement`, `ergonomie`, `forge`, `inventaire`,
    `minimap-espace`, `mort-heros`, `navigation`, `noyau` (après le contrôle de population 2 / 15),
    `overlay-profondeur`, `placement` (après l'arrêt des Villageois ; l'étape de l'Auberge attend désormais un
    Paladin recruté hors de son emprise, KI-80), `porte`, `prechauffage` (après le contrôle du lancement ; ni son
    apparition ni la première sélection de la partie ne doivent compiler de programme), `recolte`,
    `reprise-chantier`, `tourbillon`, `vagues-inexplore`, `villageois` ;
  - jeu, sans Héros ajouté (le Héros n'était qu'un repère) : `ombres-vue-jeu.cjs` (repère : 3,4 cases de l'Hôtel
    de ville), `mist-clearance-jeu.cjs` (source de vision : un Villageois), `selection-flash-jeu.cjs` (unité
    sélectionnée : un Villageois) ;
  - `vagues-inexplore-jeu.cjs` : Paladin de préparation (il explore) ; les ennemis retirés entre deux pas
    (`alive = false`) ne sont pas des morts du pas pour la simulation : aucune XP, l'attente « aucun gain de fin
    de vague » reste exacte.

Construction, placement et vision (2026-11-21, G62, KI-89, KI-90) :
- `tests/sim/construction-reprise.mts` (< 1 s) : reprise d'un chantier Héros → Villageois et
  Villageois → Héros après un autre ordre, la mort ou l'arrêt (Garde) du premier : progression gardée,
  jamais en recul, chantier terminé par le second, aucun constructeur retenu par le chantier ;
  contribution simultanée (deux constructeurs : deux fois plus vite, sans bonus) ; distance de travail,
  64 cas (Maison, Caserne, Écurie, palissade ; Héros et Villageois ; quatre côtés ; construction et
  réparation) : corps à 0,25 case au plus du bord, jamais dans l'emprise ; trois constructeurs partis du
  même côté, tous au travail ; Écurie 4 × 4, `modelScale` 0,9. Sur l'état d'avant : distance et Écurie
  en échec, reprise en simulation déjà possible ;
- `tests/game/reprise-chantier-jeu.cjs` (~60 s) : Héros au contact de son chantier, tourné vers lui ;
  autre ordre, progression gardée ; curseur marteau au survol pour le Villageois sélectionné, absent
  ailleurs ; clic droit du Villageois = ordre `build`, chantier repris et terminé, stock inchangé ; curseur
  de réparation pour le Héros sur un bâtiment endommagé, absent pour un Archer ; aperçu de porte : vue du
  segment remplacé masquée, rétablie au déplacement et à l'annulation, segment de la simulation intact ;
  Écurie : modèle 3,14 × 3,6 cases dans l'emprise 4 × 4, aperçu de même taille. Sur l'état d'avant :
  ordre `move`, aucun curseur. Ne juge ni la lisibilité du curseur ni le rendu des gestes.
- **Attentes adaptées** à la vision × 1,40 : `vision-paladin.mts` (16,38 / 12,6 / 8,4 au lieu de
  11,7 / 9 / 6), `brouillard-ordre-vision-jeu.cjs` (cases visibles à 16,38 cases au plus, rayon lu par
  `visionRadiusOf`, fenêtre mesurée de 19 cases au lieu de 15 ; recherche du point isolé : distance exacte
  entre chaque source et la fenêtre, marge au bord du brouillard 24 au lieu de 36, sinon aucun point isolé
  sur la carte de référence), `vagues-inexplore.mts` (distance minimale des apparitions lue sur le rayon du Héros
  au lieu d'une valeur écrite).

## Prérequis

- **Node 24 ou plus** : les scripts `.mts` importent directement les
  sources TypeScript (`src/sim`, `src/run`, `src/data`, `src/config`) grâce
  à la suppression native des types (`tests/ts-register.mjs`,
  `tests/ts-hooks.mjs`).
- **Microsoft Edge** installé (les tests en jeu utilisent Playwright avec
  `channel: 'msedge'` ; aucun navigateur Playwright n'est téléchargé).
- Le port **5177** libre (ou `TEST_VITE_PORT=…`). Avec un serveur de
  développement déjà lancé, `VITE_BASE=http://localhost:5174/ npm run
  test:game` réutilise ce serveur et n'en démarre aucun.

## Règles

- Un test **échoue** si son processus sort en erreur ou si sa sortie
  contient « ECHEC ». Chaque vérification imprime `OK` ou `ECHEC` avec son
  libellé et, en cas d'échec, les valeurs observées.
- Les captures d'écran vont dans `tests/game/out/` (ignoré par Git).
- Les scripts en jeu lisent `window.__world`, `window.arrowEconomy`,
  `window.__R` et `window.__S`, exposés par `main.ts` en développement.
- Ne pas réécrire une attente de test pour la faire passer : si le contrat
  change volontairement (équilibrage, règle), le dire dans le rapport et
  dans `docs/`.

## Scripts

`tests/sim/` : `camp.mts`, `camps-authored.mts`, `cargo.mts`, `couts.mts`,
`loot-bank.mts` (G46 : banque de 18 items, 2 par emplacement, stats
déterministes par niveau, orientations, tables de butin, éditeur d'items),
`degats-types.mts` (G46 : physique / magique par source, bonus
d'équipement physique et magique séparés), `fin-de-vague.mts` (2026-11-20, G59 : une
vague repoussée ne donne plus rien ; niveaux d'item de l'inventaire ; remplace `recompense.mts`, G46),
`vagues-inexplore.mts` (2026-11-20, G59 : apparition des vagues sur des cases jamais explorées),
`tir-repositionnement.mts` (2026-11-20, G60 : combat à distance près des obstacles, détail plus bas)
(G45 : échelle des coûts, débit exact, refus sans ressources), `economie.mts`
(G44 : mesure légère sur le camp de départ, temps à la source, cycle,
rendement, Héros plus lent, répartition à 3 Villageois),
`collecte.mts`, `depart-camp.mts`, `file-prod.mts`, `heros-niveaux.mts`,
`mana-soin.mts`, `palissade.mts`, `porte-alliee.mts`, `tourbillon.mts`,
`vitesse.mts`, `modernisation.mts` (contrats de la passe 1 : file payée
et ralliement, talents retirés remboursés et actifs appliqués, défaite =
Baliste, cargo inchangé ; mis à jour par la passe 2) et
`technologies.mts` (passe 2, 2026-11-05 : technologies de la Forge,
niveaux de producteurs rétroactifs, Caserne, Baliste depuis sa fiche,
file unique, annulation, destruction pendant une recherche, deux Forges,
Héros et Villageois exclus), `villageois-autonomie.mts` (G42 : travail
autonome après 1 s, ressource la moins travaillée, ordre manuel
prioritaire, aucune source, source épuisée, cycle, déterminisme ; G43 :
sources visibles seulement, portée au contact, quantités 75 / 250 / 250,
décompte, épuisement, tas inchangés) et
`or-butin.mts` (G42 : or de butin ramassé au contact du Héros, jamais par
un Villageois, or extrait = cargo ; depuis G70 : or extrait = cargo, aucun tas ni crédit à la mort d'un ennemi, à la
destruction d'un baril ni au nettoyage d'un camp, coffre et XP conservés), `talent-butin-retire.mts` (G70 : sauvegarde
de test avec « Butin de guerre » et des talents achetés après lui : remboursement unique sur plusieurs chargements,
talents, points et records gardés, arbre à deux fondateurs ; localStorage en mémoire), `acquisition.mts` (G47 : auto-équipement,
sac, non portable, sac plein, échange, ramassage, icônes) et
`effets-arme.mts` (G47 : N, K, six écoles, bonus magique, compteurs, rate et
esquive, Tourbillon, migration et export de l'Éditeur d'items). `file-prod.mts`
couvre aussi la progression affichée (G47). G48 : `placement-libre.mts` (pose à
coordonnées flottantes, marge, rotation, refus, rasterisation, passages large et étroit,
tous les bâtiments standards), `auto-construction.mts` (enchaînement, portée, égalité,
inaccessible, ordre manuel, plusieurs constructeurs, grappe serrée, événement de mort)
et `camp-portes.mts` (4 portes, graines 1, 42, 12345, 99999 : angles, axes, sortie par
chacune, porte fermée, ennemi, or proche, camps). G49 : `navigation-boucle.mts` (palissade
entre des bâtiments, point verrouillé, 40 cas tirés dans le vrai camp, route perdue, watchdog
cas A à E, foule, charge et limite d'A*). G50 : `farm-stands.mts` (emplacements, 4 sur un arbre,
8 sur un gisement, surplus manuel et autonome, libération, retour du dépôt, Héros, charge à 20,
déterminisme) et `noyau-depart.mts` (noyau dans les 4 rotations, Hôtel de ville, aire libre, or
visible, trajets autour du noyau, Maison +5, A Z E R structurels, tas / 2 sans toucher au reste ;
recalé le 2026-11-18 : arbres et camps de référence de la génération « monde naturel », G55).
G53 (2026-11-08) : `hotel-de-ville.mts` (dépôt universel à l'Hôtel de ville, Baliste jamais choisie
ni repli, cargo gardé sans dépôt, production du Villageois par la file standard, ralliement,
déterminisme), `reparation.mts` (`canRepair`, réparation par le Héros puis par un Villageois,
refus bâtiment intact / unité militaire / chantier, interruption, mort, bâtiment détruit),
`defense-locale.mts` (alerte sur dégâts réels, rayon 22, Villageois et lointains exclus, ordres
manuels conservés, approche puis combat, temps mort, fin propre, déterminisme) et
`porte-verrou.mts` (portes posées fermées en AUTO, ouverture devant un allié, verrouillage fermé
bloquant les alliés, retour AUTO, ennemi bloqué, refus). Les tests `cargo`, `collecte`,
`modernisation`, `or-butin`, `farm-stands`, `villageois-autonomie`, `noyau-depart`, `camp-portes`
et `depart-camp` ont été recalés sur ces contrats (dépôt à l'Hôtel de ville, portes fermées au
départ, Auberge sans production).

`tests/game/` : `baliste-reparation.cjs`, `camp-boucle.cjs`,
`cargo-jeu.cjs`, `depart-jeu.cjs`, `editeur-procedural.cjs`,
`equipement-jeu.cjs`, `inventaire.cjs`, `villageois-jeu.cjs`, et
`forge-jeu.cjs` (passe 2 : chantier de Forge, recherche depuis la fiche
sans écran modal, simulation en marche, Archer présent amélioré, Baliste et
Camp d'archerie depuis leurs fiches), `defaite-jeu.cjs` (Héros mort →
la run continue ; Baliste détruite → « Partie terminée », retour au menu),
`porte-jeu.cjs` (G42 : structure de la porte refaite, ouverture /
fermeture, captures extérieur / intérieur / ouverte / trois-quarts) et
`tourbillon-jeu.cjs` (G42 : flash de dégâts par cible à chaque tic,
lancement pendant un déplacement), `construction-jeu.cjs` (G46 : Villageois
constructeur, Maj + pose répétée, double-clic sur les bâtiments du même
type visibles), `tir-palissade-jeu.cjs` (2026-11-20, G60, détail plus bas), `vagues-inexplore-jeu.cjs` et `minimap-espace-jeu.cjs` (2026-11-20, G59, détail plus bas ;
`recompense-jeu.cjs`, G46, supprimé avec la récompense de vague) et `recolte-jeu.cjs` (G43 : récolte au
contact depuis plusieurs côtés, Villageois face à sa source, clips
`workingA` / `workingB`, outils, cadence, captures hache / pioche pierre /
pioche or), `ergonomie-jeu.cjs` (G47 : sélection et désélection du Héros, HUD,
ralliement au clic droit, simple et groupé, barres de file, clic droit
d'inventaire, capture des icônes) et `item-editeur.cjs` (G47 : effets
déclenchés dans la vraie interface, aller-retour strict, migration du feu),
`placement-jeu.cjs` (G48 : fantôme continu, R, Maison 3,27 / 8,63 à 15°, Maj, Villageois,
double-clic, ralliement et production d'un bâtiment tourné, captures) et
`mort-heros-jeu.cjs` (G48 : effet à la position, montée, durée, unicité, partie qui
continue, capture au milieu), `navigation-jeu.cjs` (G49 : Paladin et palissade entre deux
Maisons posées au menu, A* et image la plus longue mesurés, chantier enfermé, destination
impossible, message unique), `noyau-jeu.cjs` (G50 : base complète en image, Hôtel de ville, Pop.
2 / 15, Maison détruite, A Z E R au clavier, champ texte, unité 4, R en placement, fiche du Héros,
six Villageois autour d'un arbre au clic droit, surplus et message), `townhall-face-jeu.cjs` (biais de 27° de
l'Hôtel de ville, 4 rotations du camp, normale lue sur le modèle ; cadrage 28, Espace, R, captures ;
graines 12345, 99999, 12, 25 depuis le 2026-11-18, G55 : 1 et 42 donnent désormais la rotation 0),
`baliste-portee-jeu.cjs` (Baliste en AUTO, ennemi touché devant chacune des 4 portes, 2 rotations),
`overlay-profondeur-jeu.cjs` (repères prioritaires rendus après la passe du brouillard : matériaux
depth-aware, anneau du Héros masqué derrière l'Hôtel de ville, intact devant, captures ; depuis le
2026-11-19, pose du Héros stabilisée avant chaque paire de captures : Héros au repos, clips de repos remis à
leur début, puis animations figées. Avant, un clip de déplacement déclenché par la téléportation restait figé
sur sa première pose, jambe en avant, selon l'instant : 234 à 296 pixels retirés « devant » pour ~630
« derrière », seuil de 40 % ; désormais 217 à 219, critère inchangé),
`mist-clouds-fog-jeu.cjs` (Mist Clouds pilotées par la grille du brouillard de guerre : couverture
des nappes lue dans la cible demi-résolution, faible en zone visible sans bâtiment proche, plus
faible encore au centre de l'Hôtel de ville (clairière des bâtiments construits, depuis le
2026-11-08), forte en zone explorée hors vision comme en zone inexplorée ; un Villageois ou un
Fantassin téléporté dans une zone explorée la dégage puis la brume revient ; captures),
`mist-clearance-jeu.cjs` (2026-11-08 : clairière des bâtiments construits dans les Mist Clouds :
masque lu dans la texture (Hôtel de ville et Baliste 1, segment et porte de palissade 0, chantier 0
puis 1 une fois terminé, 0 détruit), niveau cible 0,08 ; couverture des nappes au pied d'une Maison
en zone explorée hors vision sous le tiers de celle d'un point lointain (choisi depuis le 2026-11-18, G55,
sur un sol dégagé à 9–14 cases de la Maison : l'ancien point fixe tombait dans un bois) alors qu'elle reste forte au
pied d'un segment (crochet rendu : sources de vision des bâtiments retirées de la grille, état
« exploré » conservé), rien ne change au-delà de la frontière de l'inexploré, et en zone visible
(Héros placé à côté) le pied de la Maison reste nettement plus clair qu'un point visible sans
bâtiment ; feu de camp à x local +0,8, z +3,0 de l'Hôtel de ville, au sol ; captures),
`selection-flash-jeu.cjs` (flash de sélection : l'anneau d'une unité cliquée, ou d'un bâtiment
inspecté, gonfle puis revient en ~240 ms ; aucun pulse tant que la sélection est seulement
maintenue ; échelle échantillonnée image par image, aucun pixel ; depuis le 2026-11-19 : rythme d'images
stable attendu, échantillonneur démarré **avant** le clic, échantillons datés depuis le vrai début du flash
et comparés à la courbe attendue, au moins 3 images pendant le flash, sinon « rythme d'images insuffisant »
signalé ; échelle finale calculée sur les seuls échantillons rendus à coup sûr après le flash (au moins 2). Avant, l'échantillonnage commençait après le retour du clic : sous charge (images de ~55 ms,
reproduit avec le processeur ralenti ×4), le premier échantillon arrivait 320 à 370 ms après le début d'un
flash de 240 ms. Vérifié : OK à ×4, échec explicite à ×8, flash faussé (raccourci de 100 ms) détecté),
`lisiere-brouillard-jeu.cjs` (2026-11-09 : lisière du brouillard : texture de la grille en RGBA
avec les distances signées aux lisières du visible et de l'exploré, états et `isVisible` inchangés ;
à bruit plein, couverture des nappes dans la première case visible égale à celle de la zone explorée
et divisée par deux ou plus sept cases à l'intérieur ; couverture ancrée au terrain quand seule la
caméra bouge ; recalcul des distances seulement quand un ensemble de cases change, sous 3 ms en médiane ;
mouvement du brouillard, à pas de temps imposés sur une grille autonome : état de jeu exact à l'image
près, délai figé puis retour à la durée prévue, demi-tour pendant le délai sans fermeture, retour
pendant la reformation sans saut, ouverture continue jamais en avance sur la grille, inconnu intact ;
ennemi hors de vision masqué avec sa barre à l'instant, terrain encore clair ; captures),
`brume-enceinte-jeu.cjs` (2026-11-28, ~1 min 30, monde de référence, graine 5, prairie : air clair dans l'enceinte du
camp ; brume admise lue dans la texture des nappes, 0 dans l'enceinte et la bande claire, 1 au-delà de la portée,
retour monotone, sur 64 rayons comparés à la distance signée exacte au tracé ; seuil des quatre portes ; couverture
des nappes à bruit plein nulle au centre, sur le toit de l'Hôtel de ville et sur la face du rempart sud, dont la
ligne de vue traverse la couche haute au-dehors, et inchangée loin du camp ; brume au sol et brume de distance
forcées à plein : image inchangée au centre de l'enceinte, nettement voilée au-delà ; captures).
`atelier-batiments.cjs` (2026-11-28, G85, ~3 min, vraie interface, serveur de développement ou build servi ; il ne
suppose rien du contenu des modèles, faits pour être retouchés : il lit `batiments/maison.json` tel qu'il est servi et
en déduit ses attentes, avec sa propre lecture de la règle des niveaux) : lien direct
`?atelier=batiments&modele=maison` ; modèle du dépôt ouvert tel quel (un export sans retouche rend son contenu, et
son texte au caractère près à version égale) ; panneau (pièces de départ par familles, dont les sept formes de la
reprise, dix niveaux, deux vues, aimant) ; pièce choisie d'un clic dans la vue ;
poignée de déplacement (aimant de 0,05 case, un seul axe), Annuler puis Rétablir (boutons, sélection gardée), poignée
de taille, matière, rotation saisie (Tab passe au champ suivant), Dupliquer, Supprimer ; **aller-retour d'une
nouvelle pièce** (reprise du même jour) : un demi-rondin ajouté par « Pièces de départ » (sélectionné, visible, au
niveau affiché, matière et taille de départ), réglé par les champs (place devant l'entrée du modèle, lacet, taille,
matière), « Autre tirage » (graine + 1, autre empreinte, place et taille intactes), liste « Type » (quinze formes ;
changement de forme puis retour, place, taille et matière gardées), boîte exacte de la pièce
(`arrowBuildingWorkshop.boxOf`) ; export par vrai téléchargement (version ≥ 2), modèle vide, réimport par
le vrai sélecteur de fichier : pièces retrouvées exactement (la nouvelle à la même place, même boîte), modèle entier
identique (texte et empreinte de construction) ; fichier qui n'est pas un modèle refusé avec un message ; niveaux 1 à
10 (pièces visibles selon
`niveau`, `jusqu`, `remplace` ; un niveau sans évolution prolonge le précédent, même empreinte ; points sur les niveaux
définis) ; « Essayer dans le camp » : aperçu ouvert et partie lancée, variante chargée pour la Maison seule, **les
maisons du camp ont l'empreinte de géométrie du modèle de l'atelier** (`window.arrowBatiments.etat()`), témoin sans
essai différent pour la Maison et identique pour les autres ; **la nouvelle pièce est au bon endroit dans le camp** :
dans la boîte où l'atelier l'a posée, les maisons de l'essai ont exactement ses sommets en plus de celles du témoin
(`window.arrowBatiments.sommetsDans`) ; niveau visuel du panneau du camp appliqué en place puis
rendu ; aucune erreur de console ; captures et fichiers dans `tests/game/out/`.
Depuis le 2026-11-09 (retour différé), `mist-clouds-fog-jeu` et `mist-clearance-jeu` attendent la fin
du délai visuel avant de lire la brume revenue ; valeurs stabilisées attendues inchangées.
Depuis le 2026-11-28 (air clair dans l'enceinte), `mist-clouds-fog-jeu`, `mist-clearance-jeu` et
`nappes-hors-vision-jeu` mesurent leur contrat l'air clair coupé (crochet de rendu `uCloudKeepOn = 0`) : leurs points
« visible sans bâtiment », Hôtel de ville et pied du segment nord sont dans l'enceinte, et une partie du relevé hors
vision touche la bande de retour ; les deux premiers vérifient ensuite, l'air clair remis, la couverture nulle dans
l'enceinte et inchangée au loin.
G53 (2026-11-08) : `depart-jeu`, `noyau-jeu`, `cargo-jeu`, `villageois-jeu`, `porte-jeu` et
`ergonomie-jeu` recalés sur l'Hôtel de ville (dépôt, production du Villageois, touche A), les
portes posées fermées (ouvertes par la simulation quand le test examine les vantaux ouverts) et
l'Auberge sans production.
`camp-boucle.cjs` a 3 vérifications en échec, antérieures à G47 (KI-72) ; `placement-jeu.cjs` a une
attente antérieure à G53 (KI-80). `editeur-procedural.cjs` est recalé sur G53 depuis le 2026-11-18 (portes
du camp de départ posées fermées en mode automatique dans « Tester le scénario »).

`apercu-survie-jeu.cjs` (2026-11-18, aperçu de la survie dans l'éditeur, `EDITOR.md` §1 ter) : graine 12345 à
`?worldArea=20`, puis graine 42 à la taille de référence ; rien avant le clic, écran de chargement affiché avant le
travail, graine et surface affichées, lecture seule, simulation suspendue, aucun brouillard, décors tous révélés ;
vue entière (bord du disque dans l'écran, plans de coupe étendus), « Centrer sur le camp », molette, Espace ; même
aperçu redemandé sans régénération ; « Quitter l'aperçu » ; **fidélité** : carte aperçue identique (JSON) à celle de la
partie lancée ensuite ; partie avec son brouillard normal. Il lance son propre navigateur, sans le `Math.random` de
`lib.cjs` (trop lent pour deux grands plateaux).
2026-11-19 (format standard ×20, chargement visible) : le premier cas garde la surface **proposée par défaut** (×20,
vérifiée sans saisie), le second demande ×1 explicitement ; écran de chargement commun (`#loading-screen`) : étapes
génération puis sol, part croissante jusqu'à « Prêt », génération détaillée (8 intitulés au moins), sol rafraîchi
10 fois au moins à ×20 ; lien de partie avec `worldArea` toujours écrit.

`standard-jeu.cjs` (2026-11-19, `DESIGN_DECISIONS.md` G55) : **vrai lancement par défaut**, depuis l'adresse normale
sans paramètre. Il vérifie :
- l'écran de chargement dans la page servie (visible avant les scripts) et à l'ouverture : étapes scripts, modèles,
  bâtiments, premières images (part croissante jusqu'à 1) ; **aucun monde de Survie préparé** avant le menu (Workers de
  génération comptés dès le chargement de la page, aucune étape de génération ni de sol) ; fond du menu opaque ;
- Mode survie → Paladin → Lancer la partie : rien de préparé au choix du Héros, puis un seul lancement et une seule
  génération malgré un double clic ; monde 420 × 420 (×20, paliers moyens omis dans les métadonnées) ;
- avec `?seed=12345&worldArea=20&wood=5&stone=1&gold=4` : menu sans génération ; éditeur ouvert, graine, surface et
  curseur modifiés : toujours aucune génération ;
- un échec simulé du Worker au lancement : message, cause, bouton « Retour au menu » qui rend le menu ;
- (2026-11-19, préparation à la demande : attentes adaptées ; l'ouverture n'a plus d'étapes de génération ni de sol,
  ces étapes et la progression détaillée sont vérifiées au lancement ; l'échec simulé passe de l'ouverture au
  lancement, où la génération a lieu désormais) ;
- le **temps de partie** après ce chargement long (cache des shaders froid), pour la première partie et pour
  une **deuxième partie lancée depuis le menu** (Quitter, puis Mode survie → Lancer : nouveau monde) :
  - au retrait de l'écran (relevé juste après la reprise de la boucle) : tick 0, « dans 120 s », stock de départ ;
  - à la première image jouable (relevé dans la même image que la boucle, `performance.now()`) : au plus
    `floor(temps écoulé depuis le retrait / pas) + 1` pas (reste de l'accumulateur) ; tout pas de plus est
    du temps de chargement compté. Le test allonge de 300 ms la dernière image de chargement
    (`LoadingScreen.hide` retardé) : sans la remise de l'horloge au retrait, la première image compte 5 à
    7 pas de chargement (vérifié en retirant la correction : 5 pas, ECHEC ; avec la préparation à la demande, 4 pas
    à la première partie, ECHEC, la seconde pouvant ne rien compter selon l'horodatage de l'image) ;
  - ensuite au plus le rythme réel (+2 pas) et au moins 80 % de ce rythme ;
  - (2026-11-19 : l'ancien seuil « 7 pas au plus » acceptait exactement le décalage du défaut corrigé) ;
- le monde généré par le Worker identique (JSON) à la génération sur le fil principal ;
Il affiche les temps observés (profil neuf : cache des shaders froid) et fait des captures (`standard-*.png`).

`lib.cjs` est la bibliothèque commune (lancement, ouverture de la Survie,
caméra, captures). **Taille explicite** (2026-11-19) : sans paramètre, le jeu s'ouvre au format standard ×20 ;
`openPage` et `openSurvival` ajoutent `worldArea=1` (carte de référence) quand la requête ne donne pas de taille.
`openPage(ctx, query, errors, { standard: true })` garde l'adresse telle quelle. `editeur-procedural.cjs` ouvre
lui-même `?worldArea=1`.
**Lancement asynchrone** (2026-11-19) : la partie se prépare derrière l'écran de chargement (le monde du menu
avance pendant la mise en place ; la partie elle-même reste en pause jusqu'au retrait de l'écran) ; `openSurvival` (et `apercu-survie-jeu.cjs`) attendent donc aussi la fin du chargement
(`window.arrowLoading`), avec un délai porté de 15 à 60 s (première image sans cache des shaders : ~10 s à ×1).

Grand monde (2026-11-18, `DESIGN_DECISIONS.md` G55) : `tests/sim/grande-carte.mts` (dimensions
et surface de `?worldArea=20`, aire 1 = carte sans `area`, même graine et même aire = même monde
sur 3 graines ; départ valide sur 3 graines : zone du camp et couloirs des portes dégagés, 4 sorties,
sources du camp, camps, or proche et tas de la zone explorée au départ joignables, 99 % au moins du
monde praticable relié au camp, régions à 185 cases atteignables ; index spatial des obstacles égal
au parcours complet sur 3 000 rectangles et 3 000 segments, et aucun obstacle rétréci touché hors des
candidats, falaises d'épaisseur nulle comprises ; Fantassin mené à ~150 cases) et
`tests/sim/brouillard-tuiles.mts` (brouillard par tuiles identique à l'octet près au parcours
complet, image par image : grand monde, référence, bord de grille ; importe `render/fogOfWar.ts`,
three.js sans WebGL).

Boucle à pas fixe (2026-11-19) : `tests/sim/boucle-horloge.mts`, horloge et images simulées : 30 pas par
seconde, image de 5 s plafonnée (7 pas), pause sans accumulation et reprise sans rattrapage après `start()`,
horodatage d'image antérieur de 300 ms à la reprise sans partie figée (l'ancienne boucle : 28 pas au lieu de
30, ECHEC).

Déplacements de groupe (2026-11-19, KI-81) : `tests/sim/deplacement-groupe.mts` (~6 s, graine 12345 ×20). Il
vérifie :
- A* : coût optimal (Dijkstra de référence), case d'arrivée exacte et **chemin identique** à une copie de
  l'algorithme d'avant (tableaux neufs, tas d'objets), sur 34 paires et pour les 20 unités d'un ordre lointain ;
  même chemin en alternant deux grilles de tailles différentes (×20 puis ×1 : tampons réutilisés) ;
- `boundsNearSegment` : aucun obstacle touché oublié (600 segments, marges 0 à 0,95) ; segment village → lointain :
  au plus le quart des candidats du rectangle (`boundsInBox`) ;
- groupe de 20 unités : ordre lointain changé à 8 s puis retour au village, tous arrivés, aucun ordre abandonné,
  nouvelle destination prise en compte par chaque unité en moins de 0,5 s (chemin calculé vers elle, ou ligne
  droite dégagée) et 2 cases parcourues à pied vers elle en moins de 5 s, au plus 6 recherches par pas.
  Attente adaptée le 2026-11-19 (KI-82) : avant, « 2 cases en moins de 1,5 s » ; le groupe voyage désormais
  à une allure commune et arrive ensemble à la porte du village, où il fait la queue (2,8 s mesurées).
Contre le commit `965aed1` : ECHEC (fonction absente) ; avec une heuristique octile : ECHEC (chemins différents).

Ordres successifs et cohésion (2026-11-19, KI-82, G57) : `tests/sim/deplacement-cohesion.mts` (~5 s). Il vérifie :
- ordres répétés à la sortie du village (graine 12345 ×20, groupe de 20, toutes les 0,5 s puis 0,1 s, même
  point puis points voisins) : aucun pas d'attente faute de chemin après le départ, aucun ordre abandonné, au
  plus 6 recherches par pas ; unité seule sous un ordre toutes les 0,1 s : au moins 95 % de sa vitesse ;
- porte verrouillée pendant des ordres répétés : la route provisoire n'est jamais suivie à travers elle,
  aucune unité ne sort ; déverrouillée : le groupe sort ;
- cohésion sur carte plate (2 Fantassins, 2 Archers, 1 Sentinelle) : numéro de groupe commun, absent pour une
  unité seule ; allure commune exacte (2,31 cases/s), personne au-dessus de sa vitesse, sans à-coup ;
  arrivées en moins de 2 s (commandées une à une : plus de 8 s) ; l'unité lente garde sa vitesse ;
- retardataire (Sentinelle immobilisée 4 s) : les autres ralentissent sans jamais s'arrêter (au moins 60 %
  de l'allure commune), ne l'attendent plus après 3 s, puis le trou se referme ; unité coincée pour de bon :
  les autres arrivent sans retard ;
- sortie du groupe (autre ordre, mort, unité restée seule) ; déterminisme (600 pas identiques).
Sur une copie d'avant la passe : ECHEC (plus de 300 pas d'unité en attente par essai, unité seule à 39 % de sa vitesse, aucun numéro de groupe).

`tests/game/ombres-vue-jeu.cjs` (2026-11-20, KI-43, ~45 s) : ombres portées ajustées à la vue, sur la géométrie
réellement utilisée par le rendu (caméra principale et caméra d'ombre lues après une image). Une grille de points
de l'écran, projetés du sol le plus bas aux cimes, doit tomber dans la boîte d'ombre : vue de jeu par défaut, puis
240 vues accessibles (zoom 12 à 31, inclinaison 25 à 85°, pivot complet, deux points visés) ; carte de 2048 et
texel borné à hauteur de jeu ; déplacement : taille inchangée, centre calé sur un texel ; pivot, zoom, inclinaison
pas à pas : direction du soleil constante, crans d'au plus 10 % ; vue éloignée : intensité décroissante puis carte
d'ombre non calculée. Sur l'état d'avant : ECHEC (141 points visibles sur 324 hors de la boîte fixe à la vue de jeu).
Ne juge ni la netteté à l'œil ni le rendu en mouvement.

Retours de jeu du 2026-11-20 (KI-83, G58 ; rayons de vision adaptés le 2026-11-21, G62 : 16,38 au lieu de 11,7) :
- `tests/sim/vision-paladin.mts` (< 1 s) : rayon de vision du Paladin 11,7 = 9 × 1,30 (définition et kit),
  autres sources et rayon par défaut d'un Héros inchangés, vision de camp (`teamVision`) vue à 11,65 et non vue à
  11,75 dans 16 directions, portées d'attaque, d'aggro et de sorts inchangées, déterminisme ;
- `tests/game/raccourcis-hud-jeu.cjs` (~70 s) : carte du Paladin à l'écran de choix (portrait, nom, présentation,
  sélection, Retour / Lancer ; ni statistiques ni sorts ; pas de vide sous le texte) ; surbrillance clavier de
  l'Inventaire, de Construire et des sorts : même style calculé que le survol, appui bref visible au moins 150 ms,
  maintien avec 8 à 10 répétitions du clavier (une seule ouverture), relâchement, perte de focus, onglet masqué,
  pause, survol et clavier ensemble ; touche B : rien si le bouton est grisé, ouverture et fermeture comme le
  clic, Maj+B et B sous la pause sans effet, caméra et sélection intactes ; sort actif lu sur la simulation :
  Tourbillon (clavier puis souris, touche relâchée, souris ailleurs) éclairé pendant tout l'effet, Soin pendant
  son incantation (finie, puis interrompue par un ordre), rien pour un lancement refusé (recharge, mana) ;
- `tests/game/brouillard-ordre-vision-jeu.cjs` (~60 s) : marqueur d'un ordre de groupe vérifié **à l'écran**
  (captures avec / sans marqueur) dans les zones visible, explorée et inexplorée, ancrage au monde quand la caméra
  bouge, aucune révélation en zone noire (ennemi caché sous le point visé : aucun pixel changé ; pastilles à la
  hauteur du clic, sans test de profondeur) ; Paladin isolé loin du camp : cases visibles exactement celles dont
  le centre est à 11,7 cases au plus, champ affiché du brouillard à jour après ses transitions. Le marqueur est
  figé à 0,2 s de son animation par un crochet de test.
Ne jugent pas le ressenti en jeu.

Passe du 2026-11-20 (G60, KI-87), combat à distance près des obstacles. On y compte les attaques
PRODUITES (coup, raté, esquive, Boule de feu lancée), jamais un état « attaque » ni une animation :
- `tests/sim/tir-repositionnement.mts` (~2 s ; 17 vérifications en échec sur l'état d'avant la correction) :
  terrain dégagé (Archer, Mage, cadence normale) ; Mage à 1,7 case d'une cible derrière une palissade (ennemi
  immobile, puis Maraudeur qui frappe le mur et y revient) et sans obstacle ; Archer dont le tir est coupé par
  un bâtiment, en terrain ouvert et entre deux palissades ; porte automatique, porte verrouillée avec et sans
  position de tir intérieure, déverrouillage, verrouillage en cours de route ; segment détruit par la voie de
  dégâts commune ; cible qui s'approche, cible qui meurt pendant le repositionnement ; unités issues d'un
  déplacement groupé ; déterminisme ; ordre de déplacement et attaque ciblée du joueur ; Féticheur ennemi face
  à une palissade ; coût (douze unités sans position de tir, puis face à dix ennemis inaccessibles) ;
- `tests/game/tir-palissade-jeu.cjs` (~45 s) : jeu réel, camp de départ, portes verrouillées, 2 Mages et
  2 Archers derrière le segment voisin d'une porte, 2 Maraudeurs qui le frappent, un ennemi hors de portée de
  toute position accessible ; 12 s de jeu : cadence de chacun, personne ne traverse, aucun dégagement ; ordre
  de déplacement du joueur ; segment réellement détruit par les Maraudeurs (PV ramenés à 15), attaques qui
  continuent. Héros immobilisé au centre (la défense locale l'appellerait au mur). Non lancé sur l'état d'avant.
Ne jugent pas le ressenti ni l'équilibrage.

Passe du 2026-11-20 (G59, KI-85) :
- `tests/sim/vagues-inexplore.mts` (~2 s) : cause du défaut (ancienne règle : anneau de 22 cases, cases déjà
  explorées) ; 12 vagues, chaque position effective jamais explorée (marge 2), hors vision, reliée au camp (les
  unités créées marchent vers lui sans échec de chemin) ; exploration entre deux groupes : le groupe suivant,
  contrôlé au pas de son apparition, naît ailleurs, cadence inchangée ; carte entièrement explorée : rien n'est
  créé, la vague reste en attente, pas de simulation < 50 ms ; zones candidates bornées ; déterminisme ;
- `tests/sim/fin-de-vague.mts` : une vague repoussée ne change que le numéro de vague ; modules de la récompense
  absents des sources ;
- `tests/game/vagues-inexplore-jeu.cjs` (~90 s) : après exploration au nord et retour du Paladin, chaque ennemi de
  la vague 1 est créé sur une case noire (brouillard du rendu : case et 8 voisines ; simulation : marge 2) et non
  affiché ; il est révélé en entrant en vision ; fin de vague sans mort d'ennemi entre les relevés : stock,
  inventaire, expérience identiques, ni panneau ni annonce de récompense ; vague 2 après un déplacement du
  Paladin ; carte entièrement explorée : vague 3 en attente, indicateur « en attente ». Le compte à rebours est
  ramené à zéro par le crochet développeur `arrowWaves.hurry()` ;
- `tests/game/minimap-espace-jeu.cjs` (~45 s) : emplacement de la minimap à 1600 × 900 et 1024 × 640 ; trois
  états du brouillard ; repères du Paladin et de l'Hôtel de ville, nord en haut ; ennemi en zone noire sans
  repère, ennemi visible avec repère, retiré en moins de 0,4 s quand sa case n'est plus visible (brouillard
  affiché encore clair) ; clic, glisser et clic droit : caméra, sélection et ordres ; Espace : Hôtel de ville,
  zoom, orientation et sélection conservés, sans sélection, sous la pause, sans Hôtel de ville ; coût.
Tests adaptés à la nouvelle règle d'Espace : les tests qui sélectionnaient le Héros par Espace passent par son
portrait (`lib.cjs`, `selectHero`) ; `townhall-face-jeu.cjs` attend le centrage sur l'Hôtel de ville, zoom conservé.

`tests/game/nappes-hors-vision-jeu.cjs` (2026-11-20, KI-84, ~40 s) : graine 12345, carte de référence, anneau
exploré élargi autour du camp (rendu seul), vue de dessus. Couverture des nappes (cible demi-résolution) sous
chaque point du sol ; ancienne formule et correction comparées dans la même page, au même instant gelé du bruit
(uniforms `uCloudHiddenKeep` et `uCloudHiddenFloor`). Bruit forcé : hors vision, plus aucun point percé par un décor
et relief couvert comme le sol bas (avant : 13 % de points percés, niveau 0,5 à 0,83). Bruit naturel, 6 instants :
couverture minimale hors vision 0,27 (avant : 0, plus de 1 600 points sous 0,15). Cœur visible et inexploré
identiques à l'ancienne formule. Ne juge pas l'aspect à l'œil.

`tests/game/prechauffage-jeu.cjs` (2026-11-19, KI-81, ~20 s) : après le lancement de la Survie (graine 12345,
carte de référence), chaque matériau de la scène a son programme, objets cachés par le brouillard compris (camps,
unités) : aucune compilation au premier affichage. Contre le commit `965aed1` : ECHEC (matériaux des camps, dont
`hexagons_medieval`, sans programme). Complété le même jour (objets créés **pendant** la partie) : aucun butin
affiché au départ (prototype de préchauffage retiré) ; deux Maraudeurs tués par le Héros (morts réelles, chance de
butin portée à 1 dans ce test seulement) : chaque butin apparaît, visible, à sa position, avec sa pièce et la couleur
de sa rareté, sans aucun programme compilé ; le premier est ramassé par le Héros (pris dans la simulation, vue
retirée) ; carreaux de la Baliste en vol pendant ces combats, aucun programme compilé. Sans le préchauffage du
carreau et du butin : ECHEC (2 programmes compilés au premier combat, image de 367 ms).

Richesse du monde (2026-11-18, G56, valeurs de référence validées par Antoine) : `tests/sim/richesse-monde.mts` (~60 s). Il vérifie :
- les valeurs par défaut (palier absent ou invalide = Moyenne), les métadonnées de génération, le lien de
  partie, la lecture d'une carte avec ou sans paliers ;
- la reproductibilité (même graine, même surface, mêmes paliers = même JSON) ;
- un curseur à la fois, graine 12345 ×20 : quantité strictement croissante (+15 % au moins par palier) ;
  relief, eau, sol, camps neutres, camp de départ et or proche identiques ; gisements emboîtés ; autres
  ressources conservées à 80 % au moins ;
- aux paliers extrêmes : 8 postes de récolte par gisement, tas et camps reliés, passages 3 × 3, sorties ;
- graines 117 et 26 à ×20, 12345 et 42 à ×1 ; minimum jouable (sources de l'enceinte, tas proches, or
  proche, abords constructibles).

`monde-naturel.mts` refait l'essai du groupe de 20 unités sur le monde le plus riche (tout à Très forte).
`tests/game/apercu-survie-jeu.cjs` : second cas à 1 280 px avec les curseurs (bois 5, pierre 1, or 4),
paramètres affichés, lien de partie, même monde en partie avec `?wood=5&stone=1&gold=4`.
Recalés pour G56 (camps choisis avant les arbres, une suite aléatoire par ressource) :
`noyau-depart.mts` (arbres et camps de référence) et `townhall-face-jeu.cjs` (graine 42 au lieu de 12
pour la rotation 2) ; `editeur-procedural.cjs` (10 gisements de pierre au palier moyen au lieu de 26 ;
clic au milieu du mât du camp, le haut du mât passait à côté sur le camp déplacé) ; `mist-clouds-fog-jeu.cjs`
(graine 26 au lieu de 12345, dont le nord est devenu trop boisé ; points de mesure choisis par une règle : sol
dégagé, aucun arbre à 6 cases, nappe présente).

Règles de génération « monde naturel » (2026-11-18, G55 ; relief, passages et camps lointains PROVISOIRES) :
`tests/sim/monde-naturel.mts` (~40 s ; graines 12345, 1, 42, 117 à ×20 et 12345, 42 à ×1). Il vérifie :
- la reproductibilité ;
- le relief : plateaux larges, tous reliés au camp dans le monde réel ; chacun a un accès d'au moins
  4 cases (chaîne d'arêtes praticables `edgeMatches`, vers le bas, ou vers le haut pour un creux) ;
  formes fines ≤ 5 % ;
- les forêts : quatre classes présentes ; arbres ≤ 18 % des terres ; graine 117 au moins 3 fois plus
  boisée que la graine 26 ;
- les passages : un groupe de 3 × 3 cases atteint ≥ 50 % du monde relié à ×20 ; il va loin depuis
  chaque sortie ;
- les ressources : 8 postes de récolte joignables par gisement ; gisements sur plateau et en bois
  ≥ 5 % à ×20, près et loin ; tas et camps reliés ;
- les abords du camp : constructibles à ≥ 75 % ;
- un groupe de 20 unités (graine 12345, ×20) : village → bois → plateau → village, tous arrivés,
  aucune unité immobile 8 s hors du village. L'attente aux portes est relevée à part (KI-81).

Passe du 2026-11-23 (G66) — nouveaux scripts :
- `tests/sim/ralliement-ressource.mts` : drapeau sur les quatre ressources, ordre de récolte à la sortie sans
  commande du joueur, drapeau déplacé, unité incapable de récolter, Héros (récolte à la sortie, aucune autonomie
  nouvelle), source épuisée (voisine du même type,
  visible seulement), source sans emplacement, déterminisme ;
- `tests/game/ralliement-ressource-jeu.cjs` : les mêmes règles par les gestes du joueur (clic droit, bouton
  Ralliement, [A]), bâtiment toujours sélectionné après la pose du drapeau, Paladin recruté à l'Auberge qui sort
  avec l'ordre de récolte, aucun anneau jaune à la sortie, ressource cachée dans l'inexploré non identifiée ;
- `tests/game/orientation-attaque-jeu.cjs` (~2 min) : sens réel du modèle (os des hanches) pendant l'attaque,
  huit directions, bâtiment, palissade et unité ; contrôle de puissance (ancien comportement détecté) ;
- `tests/game/anneaux-jeu.cjs` : survol, sélection, un seul état à la fois, dépôt automatique ou commandé sans
  anneau jaune, clic droit de récolte (les unités restent la sélection, la source n'est qu'une cible d'ordre),
  unité adverse inspectée puis cachée, aucun programme compilé en partie.
Repérage adapté (les anneaux ne sont plus des `RingGeometry` ; ils portent `userData.groundRing`) :
`selection-flash-jeu.cjs` et `overlay-profondeur-jeu.cjs` ; courbes et seuils inchangés.
Piège de préparation : ne pas donner des PV énormes à une entité affichée (une barre de vie à un milliard de PV
crée des millions de graduations et fait tomber la page à 3 images/s) ; remettre ses PV au maximum en continu.

Passe du 2026-11-22 (G67, HUD V1) :
- nouveau script `tests/game/hud-v1-jeu.cjs` (~1 min 20, deux lancements) : départ sans Héros, bloc Héros (un, deux
  puis six Héros, Héros actif, sort au clavier, inventaire), barre Construire (vignettes, carte d'une tuile,
  verrou), fiche (unité, groupe, bâtiment producteur avec refus puis file, ressource, cible d'un ordre), rien ne
  traverse un panneau (clic, clic droit, molette, glisser), minimap, annonces de dépôt, recouvrements et tailles
  à 1600 × 900 et 1024 × 640, réglages locaux des anciens blocs retirés ;
- attentes de présentation adaptées (les règles vérifiées ne changent pas) :
  - `auberge-heros-jeu.cjs` : le libellé « Sorts : Paladin N » n'existe plus ; le test lit le nom porté par la
    barre de sorts (« Sorts de Paladin N ») ;
  - `depart-sans-heros-jeu.cjs` : la raison d'un bâtiment verrouillé se lit dans la carte de sa tuile, plus dans
    l'infobulle du navigateur ;
  - `minimap-espace-jeu.cjs` : la barre d'XP de la ville est en haut à gauche, plus sous la minimap ;
  - `raccourcis-hud-jeu.cjs` : la surbrillance commune est `rgb(242, 207, 120)` (`rgb(232, 193, 92)` avant) ;
  - `forge-jeu.cjs` (préparation) : un emplacement de pose dont le point d'écran est sous un panneau du HUD est
    ignoré ; celui qui servait au Camp d'archerie, tout en bas à droite de l'écran, est maintenant sous la minimap
    (vérifié sur une copie des sources de `1f29a23` : mêmes refus sur les sept premiers emplacements, pose au
    huitième). La pose elle-même n'a pas changé.
Relancés sur le code final de la passe, tous OK : les 27 scripts en jeu qui lisent le HUD (les 16 nommés
ci-dessus ou dans les lots de la passe, plus `camp-boucle`, `cargo-jeu`, `defaite-jeu`, `depart-jeu`,
`mort-heros-jeu`, `navigation-jeu`, `placement-jeu`, `reprise-chantier-jeu`, `standard-jeu`,
`townhall-face-jeu`, `vagues-inexplore-jeu`). Les 20 autres scripts en jeu n'ont pas été relancés.
Piège : un test qui clique le terrain à un point d'écran fixe ou calculé doit vérifier que ce point n'est pas sous
un panneau (`document.elementFromPoint(x, y)?.id === 'game'`) ; un clic sur la minimap déplace la caméra.

Passe du 2026-11-23 (finition du HUD V1, puis complément G68) :
- nouveau script `tests/game/minimap-zoom-alertes-jeu.cjs` (~2 min 10, monde standard ×20) : disque et boutons aux deux
  tailles, coins laissés au jeu, paliers et vue de départ, molette (minimap seule), terrain jamais recalculé, clic
  précis à trois paliers et près du bord du monde, couches dessinées par la même transformation, glisser à vue figée,
  clic droit sans effet, alertes sur une vraie attaque (regroupement, nouvelle pulsation après 5 s, autre zone, flèche
  hors du disque, clic sur la flèche), alertes aux seules positions d'alliés, alertes vidées à la nouvelle partie ;
- nouveau script `tests/sim/chemins-village.mts` (~6 s) : chemins du village sur quatre graines et au format ×20
  (déterminisme, seul ajout à la carte, eau et reste du monde identiques, emprises et ressources évitées, quatre
  portes reliées à la place, un seul ensemble) ;
- attentes de présentation adaptées (les règles vérifiées ne changent pas) :
  - `hud-v1-jeu.cjs` : quatre emplacements de sorts fixes, tous affichés (Soin, Tourbillon, deux vides dont
    l'ultime) au lieu de six dont seuls les occupés étaient affichés ; le bouton « − » de la minimap rejoint la
    liste des points qui ne laissent rien traverser ;
  - `minimap-espace-jeu.cjs` : le point du canvas est lu dans la transformation de la minimap
    (`Minimap.canvasOf` / `clientOf`) ; avant, la carte remplissait le canvas et le test recalculait la
    correspondance ;
  - `inventaire.cjs` : le bouton Inventaire est carré (sac et touche I), son nom est dans l'infobulle.
Piège : le canvas du jeu ne se relit pas (`drawImage` du canvas WebGL : image vide) ; compter des pixels sur
`page.screenshot` décodé dans la page. Un pointeur posé au bord de la fenêtre fait défiler la caméra.

Reprise du 2026-11-23 (gel, terre du village, boutons de zoom, or) :
- nouveau script `tests/game/vignettes-gel-jeu.cjs` (~1 min, profil neuf) : vignettes préparées au lancement (un
  seul moteur auxiliaire), premières sélections (unité, bâtiment, ressource, autre exemplaire, variante, or, type
  absent au départ, ennemi) sans rendu de vignette ni moteur créé et sans image de plus de 120 ms, deuxième partie
  sans rien refaire ;
- `tests/sim/chemins-village.mts`, ATTENTE ADAPTÉE : la terre passe volontairement sous les bâtiments (leurs abords)
  ; vérifiés à la place : tracés lissés hors des emprises, rien sous une ressource, pourtour de chaque bâtiment
  bordé de terre ; ajout : terre des constructions du joueur (abords, liaison, bâtiment de départ ignoré).
Passe du 2026-11-23 (G69, or des ennemis et petits tas retirés) — attentes adaptées, commentées dans chaque script :
- `baies` : empreinte `piles` = « aucun » ; ajout de l'empreinte des baies mesurée sur les sources d'AVANT la
  suppression (elles ne bougent pas) ; `grande-carte`, `monde-naturel`, `richesse-monde` : « aucun petit tas » au
  lieu de tas proches et reliés ; `noyau-depart` §8 : aucun tas, arbres et camps identiques ; `modernisation` : le
  contrôle « Butin de guerre +1 or par tas » est retiré (talent sans effet) ; `villageois-autonomie` : une
  ancienne carte avec deux tas se charge, tas ignorés ;
- ajout dans `or-butin` : 12 ennemis abattus, aucun tas ni crédit, expérience de ville et butin d'équipement
  conservés (mesure isolée de toute récolte) ;
- `editeur-procedural` : un baril remplace le tas de bois posé, le catalogue ne propose plus de tas, la carte de
  « Tester le scénario » reçoit deux anciens tas (chargée, tas ignorés) ; `vagues-inexplore` : champ `goldDrop`
  retiré de la préparation.
Passe du 2026-11-23 (G70, butin des barils, or des camps et mécanisme des tas retirés ; « Butin de guerre » retiré) —
attentes adaptées, commentées dans chaque script :
- `or-butin` : sections or ramassé au contact, ordre `pickup`, Villageois et tas de bois retirées avec le mécanisme ;
  ajout : barils détruits (aucun butin), camp nettoyé (aucun or, coffre et XP gardés), absence de `resourcePiles` /
  `dropGold` / `dropResource` ; `cargo` §5, `collecte` (or de butin) : remplacés par l'absence du mécanisme ;
  `camp` : l'événement de nettoyage n'a plus d'or ; `modernisation` : « Butin de guerre » parmi les talents retirés
  (remboursement 8 points au lieu de 7), deux fondateurs ; `villageois-autonomie` : `resourcePiles` absent ;
- `camp-boucle` : annonce « … nettoyé ! Le coffre peut être ouvert », or du joueur inchangé ; `cargo-jeu` : plus de
  tas d'or posé et ramassé ; `ergonomie-jeu`, `editeur-procedural` : lecture de `resourcePiles` retirée ou tolérante ;
- nouveau : `tests/sim/talent-butin-retire.mts`.
Passe du 2026-11-24 (G71, réserves des gisements, petits gisements, caméra lissée, minimap redessinée) :
- nouveaux : `tests/sim/gisements.mts` (quatre capacités exactes, quantité personnalisée, petite variante : une
  case, emplacements, récolte au contact, décompte, épuisement ; répartition du générateur, garantis normaux),
  `tests/sim/camera-glide.mts` (montée progressive, croisière exacte, même trajet de 30 à 240 images par seconde,
  arrêt court, demi-tour sans oscillation, annulation), `tests/game/camera-lisse-jeu.cjs` (caméra mesurée EN
  MOUVEMENT image par image : bord, arrêt, demi-tour, Espace et minimap pendant l'élan, perte du focus, Pause,
  glisser exact ; vitesses lues sur des fenêtres de 0,15 s, les images du navigateur de test étant irrégulières),
  `tests/game/minimap-carte-jeu.cjs` (fond en cache, aucune case inexplorée visible, symboles inconnus absents puis
  révélés, petit gisement, épuisement, arbre abattu en mise à jour locale, repère du nord, coût) ;
- attentes adaptées, commentées dans chaque script : `baies` (les petits gisements sont remis en 2 × 2 avant de
  comparer aux empreintes d'avant : monde identique), `echelle-combat`, `villageois-autonomie` (3 500 / 5 000),
  `monde-naturel` (petits gisements comptés), `depart-jeu` (réserves), `editeur-procedural` (« dont N petits »),
  `minimap-zoom-alertes` (vue de départ 36), `minimap-espace` (cadre de caméra vérifié à sa géométrie ; point du
  glisser relu après le clic, la vue suivant la caméra).
Passe du 2026-11-24 (G72, arbre 250, buisson 350, gisements agrandis, Pieux défensifs) :
- nouveaux : `tests/sim/pieux-defensifs.mts` (données, achat unique, annulation, 60 s, dégâts au contact, jonction,
  intervalle, alliés, côté extérieur quel que soit le sens du tracé, porte, chantier, mur détruit, mort par les
  pieux) ; `tests/game/pieux-defensifs-jeu.cjs` (fiche, achat depuis une palissade puis une porte, annulation,
  pieux dessinés côté extérieur, dégâts en jeu, vantaux, chantier, nouvelle partie) ;
- attentes adaptées, commentées dans chaque script : `baies`, `gisements`, `villageois-autonomie`,
  `echelle-combat`, `farm-stands` (réserve ramenée à 75 pour finir l'arbre), `technologies` (4 technologies),
  `depart-jeu`, `porte-jeu` (la fiche d'une porte propose aussi les pieux) ;
- `deplacement-groupe` : en échec pendant G72 (KI-98), **corrigé le 2026-11-25** (voir ci-dessous).
Passe du 2026-11-25 (G73, recherche de la ville, volume des rochers, réactivité des groupes) :
- `pieux-defensifs` (simulation), section 2 réécrite : achats simultanés (une recherche, un paiement), recherche
  dans la file d'aucun bâtiment, annulation depuis une autre fiche (remboursement unique), file de l'Hôtel de
  ville non occupée ni retardée, pièce de lancement détruite à 10 s (la recherche continue), achèvement unique à
  60 s, nouvelle partie ;
- `pieux-defensifs-jeu`, section 1 bis : fiche de l'Hôtel de ville (état, annulation), Villageois recruté pendant
  la recherche, pièce de lancement détruite ;
- `gisements`, section 9 : volume du rocher (cases + deux bouts) jamais traversé par le Héros ni le Villageois,
  emplacements de travail hors du volume, points de passage tenables sur le monde ×20 ;
- attentes adaptées, commentées dans chaque script : `deplacement-groupe` (chemins comparés par cases, les points
  de passage des cases de bord étant décalés ; seuils de réactivité inchangés), `gisements` et
  `villageois-autonomie` (contact mesuré jusqu'au volume du rocher, bouts compris).
Passe du 2026-11-24 (G79, Auberge en 3 × 3 et Auberge de départ décalée en (6 ; 5)) :
- préparations adaptées (« PREPARATION ADAPTEE le 2026-11-24 (G79) » dans chaque script) : des points de pose
  fixes tombaient sur la nouvelle emprise ou contre la palissade, et le jeu refusait la pose ; chaque test prend le
  premier point accepté par la règle de pose, l'ancien en premier, contrôles inchangés : `placement-jeu` §6
  (Auberge tournée de 45°, fantôme vert), `villageois-jeu` §1, `noyau-jeu` §3 (Église autour de l'Auberge réelle) ;
- `nourriture-jeu` : un contrôle en échec, antérieur à la passe et sans rapport avec l'Auberge (attente de 100
  nourriture par buisson, 350 depuis G72 ; `docs/KNOWN_ISSUES.md` KI-103), non corrigé.
Passe du 2026-11-24 (G82, matières de sol dans l'éditeur) :
- nouveau : `tests/game/sols-editeur-jeu.cjs` (~1 min 30) : outil Surface (sections Herbe, Terre et herbe, Sable et
  herbe ; 19 vignettes, toutes différentes) ; carte de contrôle construite avec les vrais outils (Départ Survie,
  19 blocs de 4 × 4 cases, herbe par défaut en référence, deux chemins de terre battue) ; chaque matière dessinée avec
  SA texture dans l'éditeur, après « Enregistrer » et « Charger une carte » (carte réenregistrée identique), puis
  dans « Tester le scénario » ; classes de la minimap. Carte enregistrée : `tests/game/out/controle-sols.json` ;
  copie de référence à ouvrir dans l'éditeur : `tests/maps/controle-sols.json`.
Passe du 2026-11-24 (G83, éditeur de terrain, biomes, eau) :
- nouveau : `tests/sim/eau-biomes.mts` (~1 min 40) : eau à trois tailles (× 1, × 4, × 20 ; plusieurs graines) : aucune
  eau à moins de 31 cases du camp, eau et gués en basses terres, gués praticables et eau bloquante, cours continus,
  ≥ 99,5 % du monde praticable relié ; sur × 20, rivières et gués, un fleuve, un grand lac ; déterminisme ; biome
  Automatique égal au biome tiré ; bois de départ de chaque biome (≥ 40 arbres joignables à 45 cases) ; traversée d'un
  gué par le Paladin, un groupe de 8 fantassins et un ennemi ; enregistrement d'une carte générée (graine 2024 × 4,
  biome Automatique) par l'éditeur puis relecture du fichier : cours d'eau, gués, eau et biome à l'identique ;
- `tests/game/sols-editeur-jeu.cjs` étendu : quatre familles, 22 matières (cartes, vignettes toutes différentes,
  aperçu au survol), blocs d'eau et de gué, minimap (eau et gué distincts) ; carte de référence
  `tests/maps/controle-sols.json` refaite (22 matières, eau, gué) ;
- attentes adaptées (la nouvelle eau change tout ce qui est décidé après elle) : empreintes de `baies.mts`, arbres et
  camps de référence de `noyau-depart.mts`, gisement lointain de la carte × 1 dans `monde-naturel.mts` (> 33 cases au
  lieu de 38), lecture de l'ordre dans `hotel-de-ville.mts` (KI-109) ; en jeu : panneau d'informations de
  `editeur-procedural.cjs` (graine 12345 : 3 petits gisements de pierre et aucun d'or, mêmes totaux), seuil du petit
  symbole de `minimap-carte-jeu.cjs` (le petit gisement mesuré est maintenant de pierre : 3 pixels clairs, seuil ≥ 3) ;
- `apercu-survie-jeu.cjs` a révélé un défaut de la passe, corrigé : la liste « Biome », d'abord dans la barre de
  l'éditeur, la faisait déborder à 1 280 px (« Tester le scénario » coupé) ; elle est passée dans le panneau
  « Richesse » ;
- deux contrôles en échec, consignés : `baies.mts`, graine 117 × 20, un seul groupe de baies proche (KI-107) ;
  `depart-camp.mts`, graine 2024 × 1, Héros coincé contre la palissade (KI-106) ;
- **bilan exact à la clôture de G83** (2026-11-24, sur les sources finales, celles du commit de sauvegarde) :
  - `npx tsc --noEmit -p .` : OK ; build de production dans un dossier séparé (`npx vite build --outDir …`) : OK
    (`npm run build` non lancé : il réécrit `dist/`, servi sur 4173 pour la partie d'Antoine) ;
  - `node tests/run-sim.mjs` (suite complète) : **54 scripts sur 56 OK** ; échecs consignés : `baies.mts` (KI-107) et
    `depart-camp.mts` (KI-106) ; `eau-biomes.mts` OK ;
  - en jeu (`node tests/run-game.mjs …`, Vite neuf) : `apercu-survie-jeu.cjs`, `editeur-procedural.cjs`,
    `sols-editeur-jeu.cjs`, `minimap-carte-jeu.cjs`, `depart-jeu.cjs`, `couts-rendu-jeu.cjs` : **6 sur 6 OK** au dernier
    passage. Premier passage de cinq d'entre eux : 3 échecs (deux attentes changées par la nouvelle eau, adaptées ; la
    barre de l'éditeur qui débordait, corrigée ; un rechargement de page pendant l'aperçu, non reproduit ensuite) ;
  - concordance aperçu / partie avec un biome (variante ponctuelle de `apercu-survie-jeu.cjs`, non versionnée) : graine
    2024 × 4, biome Automatique (prairie) : JSON de la carte identique, mêmes baies, même départ ;
  - build d'essai servi sur le port 4190 : 6 liens d'essai sur 11 lancés jusqu'à la partie, biome appliqué, aucune
    erreur de page hormis le 404 de `/favicon.ico` (KI-112) ; aperçu de la survie avec biome Automatique : OK ;
  - non lancé : le reste de `test:game` (dont `nourriture-jeu.cjs`, attente périmée connue, KI-103).
Ambiance d'essai activée dans les tests en jeu (2026-11-27) : `TEST_QUERY_EXTRA=ambiance=sousbois-nuit` ajoute ce
paramètre à toutes les pages ouvertes par `lib.cjs` (`openPage`, `openSurvival`). Exemple :
`TEST_QUERY_EXTRA=ambiance=sousbois-nuit node tests/run-game.mjs minimap-carte`. Les attentes de couleur d'un test
restent celles du rendu officiel.
Piège : un serveur Vite lancé AVANT une retouche de `ui/hud.css` peut servir l'ancienne feuille, inlinée dans
`ui/index.css` (vu le 2026-11-23) : relancer le serveur avant de juger une capture.

Serveur de développement réutilisé (`VITE_BASE`) : un module modifié pendant que le serveur
tourne est servi avec un suffixe `?t=…` ; les crochets d'un test qui importent l'URL sans suffixe
patchent une autre instance (vu le 2026-11-18 : `lisiere-brouillard-jeu` (6), `vue: null`).
Relancer le serveur avant les tests en jeu.

Intégration du chantier G84 (2026-11-27, `docs/DESIGN_DECISIONS.md` G84) : une partie ordinaire joue le **monde de
référence** (grand camp de 60 pièces, relief, biomes, cascade) ; `monde=` (vide) redonne le monde d'avant (camp
standard de 36 pièces).

- **`lib.cjs`** : tampon des ressources du navigateur agrandi dans chaque page (`openPage` ; le jeu charge une
  quinzaine de modules de plus : les scripts qui retrouvent un module par `performance.getEntriesByType('resource')`
  échouaient sur « Failed to resolve module specifier 'undefined' ») ; attente du lancement portée de 60 à 180 s (un
  monde × 20 du jeu intégré dépasse 60 s dans Edge sans fenêtre) ; panneau d'essai caché quand une page est ouverte
  avec `essai` (il recouvre des boutons du HUD à 1 600 × 900). `editeur-procedural`, `sols-editeur-jeu` et
  `standard-jeu`, qui ouvrent leur propre page, agrandissent le tampon eux-mêmes.
- **Un seul flux de tests en jeu à la fois** : deux flux lancés ensemble dépassent l'attente du lancement
  (`TimeoutError` dans `openSurvival`, sans ligne ECHEC), ce qui ressemble à une régression.
- **Attentes adaptées au monde réellement chargé** (« ATTENTE ADAPTEE le 2026-11-27 » dans le fichier) :
  - `depart-jeu` : « dans l'enceinte » se lit sur l'anneau des pièces de palissade de la partie (36 pièces pour le camp
    standard, 60 pour la place du village) ;
  - `depart-sans-heros-jeu` : la caméra est recentrée sur le Villageois avant le clic (il a pu partir récolter hors
    de la vue) ;
  - `placement-jeu` : cadrage sur le camp avant la pose refusée ;
  - `apercu-survie-jeu` : paliers et métadonnées de génération comparés sur leurs champs propres, options de monde de
    l'aperçu égales à celles de la carte, lien de partie sans `monde` pour le monde de référence ;
  - `standard-jeu` : la génération de comparaison (fil principal) reçoit les options de monde, comme le Worker ;
  - `editeur-procedural` : `TEST_QUERY_EXTRA` appliqué à sa page, actions à 120 s (KI-119).
- **Tests épinglés au monde d'avant** (`monde=` ajouté à `TEST_QUERY_EXTRA` en tête du fichier : préparation ou contrat
  liés au camp standard, KI-117) : `anneaux-jeu`, `baliste-portee-jeu` (KI-113), `editeur-procedural`,
  `lisiere-brouillard-jeu`, `minimap-carte-jeu`, `minimap-espace-jeu`, `mist-clearance-jeu`, `mist-clouds-fog-jeu`,
  `nappes-hors-vision-jeu`, `nourriture-jeu`, `noyau-jeu`, `recolte-jeu`, `tourbillon-jeu`, `townhall-face-jeu`.
  Les autres scripts tournent dans le monde de référence.
- **Bilan exact de la passe** (sources finales ; serveur Vite dédié lancé avec `--no-open`, sur une copie figée des
  sources ; base de comparaison : copie figée de `55ae9ac` sur son propre Vite) :
  - `npm run build` : OK ; `npm run test:sim` : **54 scripts sur 56 OK**, mêmes deux échecs qu'au point de départ
    (`baies.mts`, KI-107 ; `depart-camp.mts`, KI-106) ;
  - `tests/run-game.mjs` (suite complète, 52 scripts, monde de référence, premier passage) : 32 OK, 20 en échec
    (corrigé le 2026-11-27 à midi d'après le journal : ce bilan annonçait 53 scripts et 33 OK) ;
  - après adaptation, relancés un à un ou par petits lots : `apercu-survie-jeu`, `navigation-jeu`, `standard-jeu`,
    `minimap-zoom-alertes-jeu` OK dans le monde de référence ; les 14 scripts épinglés : 13 OK, `nourriture-jeu` sur son
    seul contrôle connu (KI-103, « 100 nourriture » attendu pour 350) ;
  - `construction-jeu`, `depart-jeu`, `depart-sans-heros-jeu`, `placement-jeu` : OK dans le monde de référence **et**
    dans le monde d'avant (`TEST_QUERY_EXTRA=monde=`) ;
  - **en échec** : `pieux-defensifs-jeu` et `porte-jeu` (KI-120 : contrats sur l'ancien modèle des palissades, à
    réécrire) ; `nourriture-jeu` (KI-103, antérieur) ;
  - non refait : un second passage complet de la suite sur les sources finales (environ 1 h 30).
- **Reprise des chemins (2026-11-27 au matin : terre lisse, mottes, cailloux groupés, touffes de bord ;
  `docs/DESIGN_DECISIONS.md` G84)**, serveur Vite dédié lancé avec `--no-open`, un seul flux à la fois :
  - `npm run build` : OK ; `npm run test:sim` : **54 scripts sur 56 OK**, mêmes deux échecs (`baies.mts`, KI-107 ;
    `depart-camp.mts`, KI-106) ; `chemins-village.mts` OK ;
  - tests de jeu ciblés, lancés un à un par `node tests/run-game.mjs <nom>` : `couts-rendu-jeu`, `prechauffage-jeu`,
    `construction-jeu`, `depart-jeu`, `depart-sans-heros-jeu`, `placement-jeu`, `apercu-survie-jeu`, `standard-jeu`,
    `sols-editeur-jeu`, `editeur-procedural`, `ombres-vue-jeu`, `reprise-chantier-jeu` : **12 sur 12 OK** ; les trois
    premiers relancés sur les sources finales (après le dernier réglage du grain) : OK ;
  - **non lancés** : les 40 autres scripts de `tests/game` (la suite complète, 52 scripts, n'a pas été refaite) ;
  - aucun script ne fixe encore le contrat des touffes de bord (KI-121) : contrôlé par un script ponctuel hors dépôt.
- **Chemins rapprochés de la maquette d'Antoine (2026-11-27, après-midi : une seule teinte de terre, cœur clair,
  liseré, contour lisse, petites touffes de bord ; `docs/DESIGN_DECISIONS.md` G84)**, serveur Vite dédié lancé avec
  `--no-open` sur un port neuf, un seul flux à la fois :
  - `npm run build` : OK ; `npm run test:sim` : **54 scripts sur 56 OK**, mêmes deux échecs (`baies.mts`, KI-107 ;
    `depart-camp.mts`, KI-106) ; `chemins-village.mts` OK ;
  - tests de jeu ciblés, lancés un à un par `node tests/run-game.mjs <nom>` (les douze de la passe du matin :
    `couts-rendu-jeu`, `prechauffage-jeu`, `construction-jeu`, `depart-jeu`, `depart-sans-heros-jeu`,
    `placement-jeu`, `apercu-survie-jeu`, `standard-jeu`, `sols-editeur-jeu`, `editeur-procedural`,
    `ombres-vue-jeu`, `reprise-chantier-jeu`) : **12 sur 12 OK** ; les trois premiers relancés sur les sources
    finales (après le dernier changement : touffes de bord en brins ordinaires) : OK ;
  - **non lancés** : les 40 autres scripts de `tests/game` ;
  - touffes de bord : toujours contrôlées par un script ponctuel hors dépôt (KI-121).
- **Chemins, reprise du soir (2026-11-27 : teinte brun beige retenue par Antoine posée partout, lignes de passage
  réglées au panneau d'essai, plaine minérale retirée de la terre des chemins ; `docs/DESIGN_DECISIONS.md` G84)**,
  serveur Vite dédié lancé avec `--no-open` sur un port neuf, un seul flux à la fois :
  - `npm run build` : OK ; `npm run test:sim` : **54 scripts sur 56 OK**, mêmes deux échecs (`baies.mts`, KI-107 ;
    `depart-camp.mts`, KI-106) ; `chemins-village.mts` OK ; lancé avant les deux dernières retouches du shader de la
    terre (`render/groundLook.ts`, qu'aucun script de `tests/sim` n'importe) ;
  - tests de jeu ciblés, lancés un à un par `node tests/run-game.mjs <nom>` sur les sources finales :
    `couts-rendu-jeu`, `prechauffage-jeu`, `construction-jeu`, `depart-jeu`, `standard-jeu` : **5 sur 5 OK** ;
  - **non lancés** : les autres scripts de `tests/game` ;
  - aucun script ne fixe le rendu de la terre des chemins ni le nouveau réglage du panneau (`cheminLignes`) :
    contrôlés par des scripts ponctuels hors dépôt (états du panneau, teinte mesurée à l'image).
- **Air clair dans l'enceinte du camp (2026-11-28, demande d'Antoine ; `docs/DESIGN_DECISIONS.md` A6 et G84)**,
  serveur Vite dédié lancé avec `--no-open` sur un port neuf (relancé avant la série : un module retouché pendant
  qu'un serveur tourne est servi avec `?t=…`, et `lisiere-brouillard-jeu` (6) échouait alors sur `vue: null`, comme
  le 2026-11-18), un seul flux à la fois :
  - `npm run build` : OK ; `npm run test:sim` : **54 scripts sur 56 OK**, mêmes deux échecs (`baies.mts`, KI-107 ;
    `depart-camp.mts`, KI-106) ;
  - nouveau script `brume-enceinte-jeu` : 9 sur 9 OK ;
  - adaptés (contrat mesuré l'air clair coupé, voir plus haut), puis OK : `mist-clearance-jeu` (10 sur 10),
    `mist-clouds-fog-jeu` (8 sur 8), `nappes-hors-vision-jeu` (6 sur 6 ; avant adaptation, couverture minimale hors
    vision 0,247 au lieu de 0,25 : une partie du relevé touche la bande de retour) ;
  - inchangés et OK : `lisiere-brouillard-jeu` (14 sur 14), `couts-rendu-jeu`, `prechauffage-jeu`, `depart-jeu`,
    `standard-jeu`, `construction-jeu` ;
  - **non lancés** : les autres scripts de `tests/game`.
- **Couronne devinée au lancement (2026-11-28, ajustement local demandé par Antoine, sans nouveau test ni relance de
  la suite)** : `npm run build` OK ; contrôle ponctuel hors dépôt, partie lancée sur la graine 5 en prairie : ennemis
  posés dans la bande ajoutée (38,5 et 40 cases du centre) ni visibles pour le jeu ni affichés (0 pixel changé),
  témoin dans la vision affiché. **Aucun script de `tests/` lancé.**
- **Bâtiments d'atelier et Atelier de bâtiments (2026-11-28, demande d'Antoine ; `docs/DESIGN_DECISIONS.md` G85,
  aperçu derrière `batiments=atelier`)**, serveur Vite dédié lancé avec `--no-open` sur un port neuf (relancé après la
  dernière retouche des sources), un seul flux à la fois :
  - vérification de types (`tsc --noEmit`) et `vite build` : OK, **vers un dossier de livraison**
    (`--outDir ../../arrow-tactics-sauvegardes/G85-batiments/build`, servi sur 4204) : `npm run build` lui-même
    n'a **pas** été lancé, pour ne pas réécrire le `dist` du dépôt que sert la partie de comparaison (4173) ;
  - `npm run test:sim` : **54 scripts sur 56 OK**, mêmes deux échecs (`baies.mts`, KI-107 ; `depart-camp.mts`,
    KI-106) ;
  - nouveau script `atelier-batiments` : **25 sur 25 OK** sur le serveur de développement, puis, dans sa version
    finale, sur le build final servi (`VITE_BASE=http://localhost:4204/`, 2 min) ;
  - inchangés et OK sur le jeu ordinaire (sans `batiments=atelier`) : `depart-jeu` (7), `townhall-face-jeu` (14),
    `item-editeur` (11), `baliste-portee-jeu` (2), `depart-sans-heros-jeu` (11), `prechauffage-jeu` (10) ;
  - `test:sim` et ces six scripts ont été lancés **avant** les deux dernières retouches des sources, qui ne touchent
    que l'écran de l'atelier (`buildingWorkshopUI.ts` : focus au clavier, touche Suppr) et le suivi des instances du
    mode d'aperçu (`render/buildingAtelier.ts`) ; ils n'ont **pas** été relancés ensuite. Après ces retouches :
    types et build OK, `atelier-batiments` sur le build final, contrôles ponctuels ci-dessous ;
  - contrôles ponctuels hors dépôt, dans l'aperçu (graine 5, prairie, sources finales) : **19 sur 19** — feu et sa
    lumière sur le foyer de l'Hôtel de ville, flamme visible à la caméra de départ, sélection au clic de chaque
    bâtiment d'atelier (foyer compris), deux Villageois du camp déposent à l'Hôtel de ville (1,2 case du bord de
    l'emprise, jamais dedans), un Villageois produit sort devant la façade ; autre tirage regardé à l'image (graine
    12345, forêt, camp tourné) : halle au centre autour du feu, aucune erreur ;
  - **non lancés** : les autres scripts de `tests/game` ; **non observés** : chantier et destruction d'un bâtiment
    d'atelier, menu Construire dans l'aperçu, les deux autres rotations du camp `village`.
- **Reprise des bâtiments d'atelier (2026-11-28, après-midi, demande d'Antoine : niveau 1 « rudimentaire, solide,
  déjà habitable », kit étendu ; vérifications concentrées, à sa demande, sur le build et sur l'aller-retour d'une
  nouvelle pièce)** :
  - vérification de types (`tsc --noEmit`) et `vite build` : OK, vers
    `../../arrow-tactics-sauvegardes/G85-batiments-reprise/build`, servi sur 4205 (`npm run build` non lancé : le
    `dist` du dépôt reste celui de la partie de comparaison, 4173) ;
  - `atelier-batiments`, étendu à l'aller-retour d'une nouvelle pièce : **33 sur 33 OK** sur le build servi
    (`VITE_BASE=http://localhost:4205/`), relancé sur l'état définitif des modèles ;
  - contrôles ponctuels hors dépôt : sur le build, images du parcours et mêmes contrôles (6 sur 6 : Maison aux niveaux
    1 et 2 dans l'atelier et dans le camp, banc ajouté, exporté, rechargé, retrouvé au bon endroit dans le camp) ; dans
    l'aperçu sur un serveur de développement neuf (graine 5, prairie), **21 sur 21** : flamme visible à la caméra de
    départ dans la nouvelle halle, lumière du feu, sélection au clic de chaque bâtiment (dont auvents, muret, foyer),
    dépôts de deux Villageois, sortie d'un Villageois devant la façade ;
  - **non lancés** : `test:sim` et tous les autres scripts de `tests/game` (la reprise ne touche que le kit, l'atelier,
    le mode d'aperçu et les fichiers de modèles) ; **non observés** : comme ci-dessus.
