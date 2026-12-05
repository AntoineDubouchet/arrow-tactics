import { HP_PER_PIP, PLAYER_ARROW_RANGE } from '../config/constants';
import { mondeDeLAdresse } from '../config/essaiMonde';
import { makeOrientedBox, type ContinuousFootprint, type OrientedBox } from '../core/orientedBox';
import type { ResourceKind } from '../config/resourceNodes';
import type { CargoResource } from './resources';
import type { UnitBonus } from './unitBonus';

/**
 * Architecture générique BUILDING (2026-08-16, demande d'Antoine) — un
 * bâtiment GAMEPLAY (Mine, Baliste) est une Entity comme une unité (voir
 * sim/entity.ts, Entity.isBuilding) mais configurée depuis CE fichier plutôt
 * que data/units.ts : il n'a ni déplacement, ni portée d'attaque, ni ciblage
 * propre — seulement des PV, un rayon (reach de l'attaque adverse), et deux
 * drapeaux qui pilotent son rôle dans la partie.
 *
 * Distinct des bâtiments DÉCORATIFS KayKit (voir editor/editorUI.ts,
 * DECOR_CATALOG, catégorie « Structures décoratives ») : ceux-là restent de purs `ObstacleDef`
 * (kind:'building') posés dans l'éditeur — jamais spawnés comme Entity,
 * jamais dans ce fichier. La distinction "gameplay vs décoratif" n'est donc
 * pas un champ à cocher sur un objet générique : c'est simplement le fait
 * qu'un bâtiment gameplay est réellement instancié via World.spawnBuilding,
 * un décor KayKit ne l'est jamais.
 */
/**
 * Unites produites par un batiment (Caserne -> Piquier, puis Homme d'armes au
 * Niv. 2 ; Camp d'archerie -> Archer ; Eglise -> Oracle et Vengeur ;
 * Sanctuaire -> Mage ; Hotel de ville -> Villageois (Auberge avant le 2026-11-08) ; Ecurie -> Cavalier) : seule
 * regle de production du jeu (2026-11-04), par la file temps reel de la
 * fiche du batiment (data/production.ts, producibleUnits ; World.queueProduction).
 * L'ancien quota gratuit « par manche » (UnitProductionConfig) a ete retire.
 */
export interface RecruitmentUnlockConfig {
  /** Unites produites (une ou plusieurs : l'Eglise produit Oracle et Vengeur). */
  unitIds: readonly string[];
  /** Niveau interne minimal du batiment pour certaines de ces unites (0 =
   *  Niv. 1, defaut) : la Caserne Niv. 2 debloque l'Homme d'armes (PROVISOIRE). */
  minLevels?: Readonly<Record<string, number>>;
}

/** Attaque automatique d'un batiment defensif (Tour) — voir
 *  sim/systems/buildingAttack.ts. Valeurs de NIVEAU 1 ; le gain par rang
 *  s'ajoute (run/buildingUpgradeEffects.ts, effectiveBuildingAttack). */
export interface BuildingAttackConfig {
  /** Degats par fleche, echelle INTERNE (x10, comme UnitStats.damage). */
  damage: number;
  /** Rangs (2026-11-30, Tour, decisions d'Antoine, PROVISOIRES) : par niveau interne, % des degats de base ajoutes a
   *  chaque fleche, % de vitesse de tir ajoutes (recharge = recharge de base / (1 + % x niveau)) et fleches ajoutees
   *  a chaque salve (1 au N1). Absents : 0. */
  damagePercentPerLevel?: number;
  attackSpeedPercentPerLevel?: number;
  arrowsPerLevel?: number;
  /** Portee (cases), meme convention que UnitStats.attackRange : a portee si
   *  distance <= portee + rayon de la cible. */
  rangeTiles: number;
  /** Temps entre deux tirs (secondes de simulation). */
  cooldownSeconds: number;
  /** Vitesse de la fleche (cases/s) : duree de vol = distance / vitesse. */
  projectileSpeed: number;
  /** Ecart au hasard de la vitesse de CHAQUE fleche, en fraction de `projectileSpeed` (0,15 : +-15 %). Absent : 0. */
  projectileSpeedJitter?: number;
  /** Salve etalee (2026-12-04, demande d'Antoine) : delai MOYEN entre deux fleches d'une salve (s) et ecart au hasard
   *  autour de ce delai (+-, s). La recharge compte depuis la 1re fleche ; la salve suivante ne part jamais avant la
   *  fin de la precedente. Absents : 0 (toute la salve part au meme pas). */
  volleyShotDelaySeconds?: number;
  volleyShotDelayJitterSeconds?: number;
  /** Degats de chaque fleche d'une salve par rapport a la PRECEDENTE (0,75 : -25 % a chaque nouvelle fleche).
   *  Absent : 1. */
  volleyDamageFactor?: number;
  /** Tir NON GUIDE (2026-12-04, demande d'Antoine) : chaque fleche vise un point au sol (position anticipee de sa
   *  cible a l'arrivee, plus un ecart au hasard dans un disque de ce rayon, en cases) et touche l'ennemi qui s'y
   *  trouve a l'arrivee, sinon elle est ratee. Absent : fleche attachee a sa cible (touche si elle vit encore). */
  aimSpreadTiles?: number;
  /** Point de depart VISUEL de la fleche, jamais lu par la simulation :
   *  hauteur (monde) sous l'avant-toit du modele, et decalage horizontal
   *  depuis le centre du batiment vers la cible (bord du fut), pour qu'elle
   *  ne sorte ni du sol, ni du centre, ni du toit. */
  launchHeight: number;
  launchOutset: number;
  /** Hauteur de depart VISUELLE par rang affiche (index 0 = N1), pour un modele dont la plateforme de tir monte
   *  avec le rang (Tour N1 a N10) ; absente ou plus courte : `launchHeight`. Jamais lue par la simulation. */
  launchHeightByLevel?: readonly number[];
  /** Garnison VISUELLE (rendu seulement, jamais lue par la simulation) : archers postes sur la plateforme du modele
   *  d'atelier, qui tirent chacun leur tour les fleches de la salve (render/towerArchers.ts). */
  garrison?: TowerGarrisonConfig;
}

/** Archers d'une Tour (2026-12-04, demande d'Antoine : « mettre au moins un archer dans la tour et qui synchronise son
 *  animation avec le tir de la tour »). Rendu seulement. */
export interface TowerGarrisonConfig {
  /** Nombre d'archers par niveau affiche (index 0 = N1 ; au-dela : la derniere valeur), jamais plus que de fleches par
   *  salve (2026-12-05, demande d'Antoine : 3 au plus sur une plateforme, archers etales sur les niveaux ; avant : un
   *  par fleche, 4 au plus). */
  archersByLevel: readonly number[];
  /** Hauteur du sol de la plateforme du modele d'atelier par niveau affiche (index 0 = N1), en coordonnees du
   *  modele. */
  floorHeightByLevel: readonly number[];
  /** Ronde (2026-12-04, demande d'Antoine : « une petite ronde, pas grand-chose, juste assez pour donner vie a la
   *  garde ») : tour de la plateforme par des coins (x, z du modele, dans l'ordre) qui dependent du niveau affiche
   *  (`layouts` : le dernier dont `fromLevel` est atteint), a `speed` cases/s, pause de `pauses[k]` s au coin k (regard
   *  vers l'exterieur). Tous les archers suivent le meme circuit, decales dans le temps d'un tour / nombre d'archers.
   *  Interrompue tant que la Tour a une cible (tir sur place), reprise au meme point. */
  round: {
    layouts: readonly { fromLevel: number; corners: readonly (readonly [number, number])[] }[];
    speed: number;
    pauses: readonly number[];
  };
  /** Etage du dessous (2026-12-05, demande d'Antoine : « a partir du niveau 9 de la tour tu peux mettre deux archers au
   *  premier etage et deux archers au second ») : a partir de `fromLevel`, `archers` archers (un sur deux dans l'ordre
   *  de tir) font leur ronde a la hauteur `floorHeight` (coordonnees du modele), d'une baie a l'autre : `corners` = x,
   *  z, puis la direction du regard (x, z) pendant la pause, face a la baie ; `pauses[k]` s a la baie k. Meme vitesse
   *  que la ronde du haut. */
  lowerFloor?: {
    fromLevel: number;
    archers: number;
    floorHeight: number;
    corners: readonly (readonly [number, number, number, number])[];
    pauses: readonly number[];
  };
  /** Echelle des archers poses par rapport a une unite (plateformes couvertes basses aux N3 a N6). */
  scale: number;
}

export interface BuildingDef {
  id: string;
  displayName: string;
  /** PV max, échelle INTERNE (x10, comme UnitStats.maxHp). */
  maxHp: number;
  /** Rayon du corps — même rôle que UnitStats.radius : reach de l'attaque
   *  adverse (dist <= attackRange + target.stats.radius) et séparation. */
  radius: number;
  /** Peut être visé et endommagé par le combat automatique. Actuellement
   *  toujours vrai pour les 3 bâtiments gameplay existants (Mine, Baliste,
   *  Caserne) — champ conservé pour un futur bâtiment gameplay non ciblable
   *  plutôt que consommé activement par targetingSystem aujourd'hui (voir
   *  World.spawnBuilding, qui refuse de spawner une Entity si
   *  targetable=false : un bâtiment non ciblable qui reste une pure
   *  décoration collidante n'a jamais besoin d'exister comme Entity, il
   *  reste un simple ObstacleDef). */
  targetable: boolean;
  /** Compte comme un combattant dont la survie maintient sa faction "en vie"
   *  pour la condition de victoire/défaite (voir World.countCombatants,
   *  run/runState.ts applyBattleOutcome) — remplace tout `if (mine...)`/
   *  `if (ballista...)` disséminé par une propriété générique lue une seule
   *  fois. */
  countsForDefeat: boolean;
  /** Hauteur monde d'ancrage de la barre de PV — même rôle que
   *  UnitVisual.hpBarHeight. */
  hpBarHeight: number;
  /** Coût Gold en boutique de RUN (2026-08-17, chantier "bâtiments
   *  achetables") — ABSENT = jamais proposé à l'achat (la Baliste : toujours
   *  présente, jamais recrutée). SOURCE UNIQUE du prix, lue à la fois par
   *  l'affichage (ui/screens.ts) et la transaction réelle (main.ts). */
  cost?: number;
  /** Cout en BOIS / PIERRE (2026-11-01, direction Hero RTS), en plus de
   *  l'or. PROVISOIRE. Absent = aucun. */
  resourceCost?: Partial<Record<ResourceKind, number>>;
  /** Duree de construction (s) d'un chantier par le Heros (sim/systems/hero.ts).
   *  PROVISOIRE. Absent = DEFAULT_BUILD_TIME. */
  buildTime?: number;
  /** Clé du modèle KayKit (voir render/assetLibrary.ts, EnvironmentAssets.buildingsByName)
   *  — TOUJOURS teinté bleu (`blue_...`) : seul le camp JOUEUR peut acheter
   *  un bâtiment via ce système pour l'instant, même convention déjà établie
   *  pour la Mine avant cette refonte (jamais de bâtiment ennemi équivalent
   *  aujourd'hui). Requis si `cost` est présent. */
  buildingModel?: string;
  /** Empreinte de collision/placement — requis si `cost` est présent (voir
   *  main.ts, canPlaceBuildingAt). */
  footprintTilesX?: number;
  footprintTilesZ?: number;
  /** Unites produites par la file du batiment — voir RecruitmentUnlockConfig.
   *  Absent : le batiment ne produit rien. */
  recruitmentUnlock?: RecruitmentUnlockConfig;
  /** Population maximale ajoutee tant que le batiment existe (Maison, voir
   *  data/population.ts). Absent = aucun effet sur la population. */
  populationBonus?: number;
  /** Prix de base de l'amelioration du batiment (niveau 0 -> 1), double a
   *  chaque niveau (run/buildingUpgrades.ts). Absent = batiment non
   *  ameliorable depuis sa fiche. Toute amelioration passe par la file
   *  temps reel du batiment (2026-11-05 : duree BUILDING_UPGRADE_SECONDS,
   *  payee a la commande, jamais instantanee). */
  upgradeGoldCostBase?: number;
  /** Nourriture de l'amelioration (2026-11-22, G64, PROVISOIRE), meme croissance que l'or (x2 par niveau) :
   *  producteurs dont le niveau renforce les troupes (Caserne, Camp d'archerie, Sanctuaire, Ecurie). Absent = 0. */
  upgradeFoodCostBase?: number;
  /** Bois et pierre de l'amelioration (2026-11-29, Scierie et Camp de mineur), meme croissance que l'or. Absent = 0. */
  upgradeResourceCostBase?: Partial<Record<'wood' | 'stone', number>>;
  /** Croissance du prix des ameliorations (run/buildingUpgrades.ts) : 'double' (defaut) : base x 2^niveau ;
   *  'linear' : base x (niveau + 1), soit N2 = base, N3 = 2 x base... N10 = 9 x base (2026-11-29, bareme choisi par
   *  Antoine pour la Scierie et le Camp de mineur, PROVISOIRE). */
  upgradeCostGrowth?: 'double' | 'linear';
  /** BAREME DES RANGS (2026-11-30, decisions d'Antoine : « une amélioration ça se mérite ») : cout par ressource du
   *  passage au rang suivant, base + pas x niveau (niveau interne, 0 au N1) ; remplace upgradeGoldCostBase,
   *  upgradeFoodCostBase et upgradeResourceCostBase pour ce type. Voir rankCostLadder. Absent : ancienne regle. */
  upgradeCostLadder?: Partial<Record<'gold' | 'food' | 'wood' | 'stone', { base: number; step: number }>>;
  /** Bonus de DEPOT par niveau (2026-11-29, decision d'Antoine) : chaque niveau du TYPE (portee 'run') ajoute
   *  `percent` % a la quantite creditee au stock quand un porteur (Villageois ou Heros) depose l'une des `resources`,
   *  dans n'importe quel point de collecte qui l'accepte (Hotel de ville compris) ; une seule fois, au depot ;
   *  plusieurs exemplaires donnent le meme bonus qu'un seul (run/depositBonus.ts). Scierie : bois ; Camp de mineur :
   *  pierre et or extrait ; la nourriture n'a aucun bonus. Absent : aucun. */
  depositBonusPerLevel?: { resources: readonly CargoResource[]; percent: number };
  /** Bonus de VITESSE par niveau (2026-11-29, Forge, decision d'Antoine) : chaque niveau du TYPE (portee 'run')
   *  ajoute `percent` % de la vitesse de base aux montees de rang des batiments (Baliste comprise) et a toutes les
   *  recherches de la ville : vitesse = 1 + percent / 100 x niveau, duree = duree de base / vitesse, fixee a la
   *  commande (run/orderSpeed.ts). Une seule fois, quel que soit le nombre d'exemplaires. Absent : aucun. */
  orderSpeedPerLevel?: { percent: number };
  /** Bonus de VITESSE DE DEPLACEMENT par niveau (2026-11-29, Ecurie, decision d'Antoine) : chaque niveau du TYPE
   *  (portee 'run') ajoute `percent` % de la vitesse de base a toutes les unites mobiles du joueur, presentes et futures
   *  (Villageois, Heros, Cavaliers compris ; jamais les ennemis) : facteur propre = 1 + percent / 100 x niveau,
   *  applique une fois a la vitesse finale (run/moveSpeedBonus.ts). Plusieurs exemplaires donnent le meme facteur
   *  qu'un seul. Absent : aucun. */
  moveSpeedPerLevel?: { percent: number };
  /** Bonus de VITESSE DE RECRUTEMENT par niveau (2026-11-30, decision d'Antoine) : chaque niveau du TYPE (portee 'run')
   *  ajoute `percent` % de la vitesse de base aux recrutements du joueur, de `unitIds` seulement s'il est donne, sinon
   *  de toutes les unites (Heros compris). Les pourcentages de plusieurs types s'additionnent ; duree = duree de
   *  base / vitesse, fixee a la commande (run/orderSpeed.ts, recruitSeconds). Hotel de ville : Villageois +10 % ;
   *  Auberge : toutes les unites +20 %. Absent : aucun. */
  recruitSpeedPerLevel?: { percent: number; unitIds?: readonly string[] };
  /** Bonus de VITESSE DE RECOLTE des Villageois par niveau (2026-11-30, Hotel de ville, decision d'Antoine) : chaque
   *  niveau du TYPE ajoute `percent` % de la vitesse de base au geste de recolte des Villageois du joueur (pas le Heros,
   *  pas la marche) ; facteur resolu donne a la simulation (World.setWorkerHarvestSpeedFactor). Absent : aucun. */
  harvestSpeedPerLevel?: { percent: number };
  /** Cases de VISION ajoutees par niveau du TYPE a tous les batiments termines du joueur (2026-11-30, Tour, decision
   *  d'Antoine : murs, portes, Hotel de ville, Baliste et la Tour elle-meme compris ; pas les chantiers) ; valeur
   *  resolue donnee a la simulation (World.setBuildingVisionBonus). Absent : aucune. */
  buildingVisionPerLevel?: number;
  /** CHAMP DE LA MAISON (2026-11-30, demande d'Antoine ; remplace l'essai Ferme du meme jour) : parcelle de `width` x
   *  `depth` cases DERRIERE le batiment (cote -Z de son repere, centree), reservee a la pose des sa construction (zone
   *  de pose : buildingPlacementArea) et praticable. Le joueur la cultive depuis la fiche (« Cultiver le champ »,
   *  `resourceCost`) quand le type a atteint le rang `minRankLevel` (interne, 1 = N2). Cultivee : source de nourriture
   *  SANS LIMITE (World.syncFarmNodes) que `maxWorkers` Villageois au plus recoltent a la fois, une unite toutes les
   *  `secondsPerUnit` s, depot a l'Hotel de ville comme les baies. Absent : aucune parcelle. */
  fieldPlot?: { width: number; depth: number; maxWorkers: number; secondsPerUnit: number; resourceCost: { wood?: number; stone?: number; gold?: number; food?: number }; minRankLevel: number };
  /** Rang d'un autre type requis pour CONSTRUIRE ce batiment (2026-11-30 ; plus aucun type depuis le retrait de la
   *  Ferme d'essai, le meme jour),
   *  niveau interne (1 = N2) ; verifie par l'orchestration (menu Construire, pose). Absent : aucun. */
  requiresRank?: { buildingId: string; level: number };
  /** Places de population ajoutees PAR EXEMPLAIRE et par niveau du TYPE (2026-11-30, Maison, decision d'Antoine du
   *  29/11) : une Maison batie donne populationBonus + populationPerLevel x niveau (N2 : 6, N10 : 14) ; valeurs
   *  resolues donnees a la simulation (World.setPopulationBonuses). Absent : aucune. */
  populationPerLevel?: number;
  /** Type dont ce type partage le RANG (2026-11-30) : la porte de palissade suit le rang de la palissade (un seul rang
   *  pour toutes les pieces de mur, achete depuis n'importe laquelle). Prix et plafond : ceux du type nomme. Absent :
   *  son propre rang. */
  upgradeRankOf?: string;
  /** Portee du niveau (2026-11-05, Pass 2) :
   *   - 'instance' (defaut) : propre a CHAQUE exemplaire (OwnedBuilding.level :
   *     effet sur le batiment lui-meme ; aucun type ameliorable depuis le 2026-11-30 : Mine retiree, Tour a rang) ;
   *   - 'run' : un seul niveau par TYPE de batiment, global a la run
   *     (RunState.upgrades[buildingId] : producteurs — Caserne, Camp
   *     d'archerie, Sanctuaire, Ecurie) ; tous les exemplaires en profitent,
   *     une seule amelioration en file a la fois pour ce type. */
  upgradeScope?: 'instance' | 'run';
  /** Le modele d'atelier de ce type (render/buildingAtelier.ts) montre le RANG du batiment : niveau visuel = niveau
   *  affiche (N1 au depart, N2 apres l'amelioration), sur tous les exemplaires et ceux construits ensuite ; portee
   *  'run' seulement (rang du type). Le panneau de l'apercu `batiments=atelier` et l'atelier gardent leur propre
   *  choix de N1 a N10. Absent : niveau visuel commun (N1 en jeu). G85, 2026-11-29 : Camp d'archerie, Scierie, Camp
   *  de mineur ; 2026-11-29 : Forge, puis Ecurie. */
  modelLevelFollowsRank?: boolean;
  /** RANG QUI SUIT LE NIVEAU DE LA VILLE (2026-12-04, decision d'Antoine : « le niveau de ville fait augmenter
   *  naturellement notre hotel de ville » ; seule exception : l'Hotel de ville) : aucun bouton d'amelioration ; le rang
   *  affiche est le niveau de la ville (N1 au niveau 1, N2 au niveau 2...), plafonne a maxUpgradeLevel, gratuit et
   *  immediat (run/productionOrders.ts syncTownLevelRanks). Portee 'run' seulement. */
  rankFollowsTownLevel?: boolean;
  /** Niveau INTERNE maximal de cette amelioration (1 = Niv. 2 au plus).
   *  Absent = sans limite. */
  maxUpgradeLevel?: number;
  /** PV max ajoutes par niveau d'amelioration, echelle interne. Absent = 0. */
  hpPerLevel?: number;
  /** PRODUCTION PASSIVE (2026-12-05, demande d'Antoine : « tout batiment militaire de production produira par exemple 1
   *  archer niveau 1 par minute passivement. Puis 2 par minute niveau 2 etc. ») : chaque exemplaire bati du joueur fait
   *  sortir GRATUITEMENT `unitsPerMinutePerRank` x rang affiche unites par minute (N1 : 1, N10 : 10), en alternant les
   *  unites de son roster a ce rang (producibleUnits), acceleree comme les recrutements (Auberge, run/orderSpeed.ts),
   *  en pause tant que la population est pleine (decisions d'Antoine). Resolue par run/rankEffects.ts
   *  (World.setPassiveProduction). Absent : aucune. */
  passiveProduction?: { unitsPerMinutePerRank: number };
  /** Niveau INTERNE au-dela duquel le bonus de roster (rosterBonusPerLevel) ne grandit plus (2026-12-05, decision
   *  d'Antoine : rangs N10 pour la Caserne, le Camp d'archerie et l'Ecole de magie, bonus des unites du N2 seulement :
   *  1). Absent : sans limite. */
  rosterBonusMaxLevel?: number;
  /** Bonus par niveau donne aux unites de son roster (2026-11-05) : unite ->
   *  bonus par niveau, cumule lineairement, GLOBAL a la run et RETROACTIF
   *  (unites presentes et futures, run/playerUnitStats.ts). Camp d'archerie
   *  Niv. 2 : Archers +50 PV, +8 degats (G65 ; +2 et +1 avant). Absent = aucun. */
  rosterBonusPerLevel?: Readonly<Record<string, UnitBonus>>;
  /** Attaque automatique (Tour). Absent = batiment passif. */
  attack?: BuildingAttackConfig;
  /** Point de collecte (2026-11-03) : ressources de cargo acceptees par ce
   *  batiment TERMINE et allie (Heros et Villageois y vident leur sac, seul
   *  chemin vers le stock ; sim/systems/cargo.ts, nearestDropOff). Baliste :
   *  tout (point universel de depart) ; Scierie : bois ; Camp de mineur :
   *  pierre et or extrait ; nourriture : Hotel de ville seulement (G64). Aucune logique par id de batiment : seule cette
   *  liste compte. Absent : pas un point de collecte (Forge). */
  dropOff?: readonly CargoResource[];
  /** Description courte du menu Construire. Absent : aucune. */
  description?: string;
  /** Niveau de ville requis (2026-11-21, G63, demande d'Antoine) : le joueur ne commence ce batiment
   *  (menu Construire, puis World.canStartConstruction dans la simulation) qu'a partir de ce niveau de
   *  la ville (sim/town.ts). Affiche sous la description (« Débloqué au niveau : X »). 1 pour tous dans
   *  cette premiere version ; aucun palier d'age. */
  requiredTownLevel: number;
  /** Facteur de taille VISUELLE du modele par rapport a son emprise (voir
   *  ObstacleDef.scale) ; l'emprise de collision et de placement ne change
   *  pas. Absent = 1. */
  modelScale?: number;
  /** Faux : l'emprise bloque le deplacement mais pas les tirs (piece de
   *  mur, voir ObstacleDef.blocksShots). Absent = bloque aussi les tirs. */
  blocksShots?: boolean;
  /** Piece d'un mur V2 (data/walls.ts, famille `wallType`) : segment ou
   *  porte. Emprise geometrique (ObstacleDef.line), jamais une grille ;
   *  posee par une ligne A -> B (core/wallLine.ts), jamais a l'unite ni
   *  achetee en boutique. Absent : batiment ordinaire. */
  wallPiece?: { wallType: string; role: 'segment' | 'gate' };
  /** Groupe du catalogue de l'editeur (« Murs »...). Absent :
   *  « Bâtiments ». */
  editorGroup?: string;
  /** Variantes VISUELLES alternees a la pose (Maison : A puis B, 2026-11-03) :
   *  le n-ieme exemplaire pose pendant la run prend
   *  `modelVariants[(n - 1) % longueur]` (OwnedBuilding.modelVariant), jamais
   *  au hasard. Meme batiment de jeu (cout, PV, population, emprise).
   *  Absent : toujours `buildingModel`. */
  modelVariants?: readonly string[];
}

/** ESSAI (recherche, passe « camp » du 2026-11-26, option de monde `camp` : `?monde=…,camp`) : Maison agrandie de
 *  20 %, uniformement, dans le camp de depart comme construite en jeu. Lu UNE fois dans l'adresse de la page ; hors d'une
 *  page (tests Node, Worker) : taille du jeu. Si la taille est retenue, ce sera une constante : aucune lecture ici. */
const ESSAI_MAISON = ((): boolean => {
  try {
    if (typeof location === 'undefined') return false;
    // Passe « finition 4194 » : `camp4194` (grand camp du build 4194) compte aussi.
    // Passe « rivieres, relief et pieux » : monde de reference avec essai=tout (config/essaiMonde.ts).
    const mots = (mondeDeLAdresse(new URLSearchParams(location.search)) ?? '').toLowerCase().split(/[^a-z0-9]+/);
    return mots.includes('camp') || mots.includes('camp4194');
  } catch {
    return false;
  }
})();

/** Bareme des rangs (2026-11-30, decisions d'Antoine, PROVISOIRE) : la ressource PRINCIPALE coute 100 au N2, puis
 *  +120 par rang (220 au N3, 1 060 au N10) ; la SECONDE coute 80 au N2, puis +40 par rang (120 au N3, 400 au N10).
 *  Batiments payes en or et une ressource : la ressource en principale, l'or en seconde (Maison N2 : 100 bois + 80 or) ;
 *  ceux payes en nourriture avant : 100 bois + 80 pierre, sans or ni nourriture. */
export const RANK_COST_PRIMARY = { base: 100, step: 120 } as const;
export const RANK_COST_SECONDARY = { base: 80, step: 40 } as const;
export function rankCostLadder(primary: 'gold' | 'food' | 'wood' | 'stone', secondary: 'gold' | 'food' | 'wood' | 'stone'): NonNullable<BuildingDef['upgradeCostLadder']> {
  return { [primary]: { ...RANK_COST_PRIMARY }, [secondary]: { ...RANK_COST_SECONDARY } };
}

/** PREMIERS RANGS A MOITIE PRIX (2026-12-05, decision d'Antoine : « reduire le cout des ameliorations de chaque batiment
 *  jusqu'au niveau 3, il faut que ce soit plus simple sur les quelques premiers niveaux » ; son choix : moitie prix) :
 *  facteur du bareme par niveau INTERNE (0 : rang N2, 1 : rang N3) ; au-dela, prix plein. Tous les batiments du bareme
 *  et la Baliste : N2 50 + 40 (100 + 80 avant), N3 110 + 60 (220 + 120), N4 inchange (340 + 160). PROVISOIRE. */
export const RANK_COST_EARLY_FACTORS: readonly number[] = [0.5, 0.5];

/** Cout d'une ressource du bareme des rangs au niveau interne `level` (rang N`level + 2`) : base + pas x niveau, premiers
 *  rangs a moitie prix (RANK_COST_EARLY_FACTORS) ; 0 sans cette ressource. Seule regle : batiments et Baliste. */
export function rankLadderCost(entry: { base: number; step: number } | undefined, level: number): number {
  if (!entry) return 0;
  return Math.round((entry.base + entry.step * level) * (RANK_COST_EARLY_FACTORS[level] ?? 1));
}

export const BUILDINGS: Record<string, BuildingDef> = {
  /** Baril (2026-11-02) : objet NEUTRE destructible, pas une unite ni un
   *  batiment du joueur. Jamais achete (pas de cout), jamais cible
   *  automatiquement : seulement sur ordre d'attaque. Peu de PV (le Paladin
   *  le casse en deux coups) ; aucun butin depuis le 2026-11-23 (G70).
   *  Une case bloquante. Valeurs PROVISOIRES. */
  barrel: {
    id: 'barrel',
    displayName: 'Baril',
    requiredTownLevel: 1,
    maxHp: 40 * HP_PER_PIP,
    radius: 0.4,
    targetable: true,
    countsForDefeat: false,
    hpBarHeight: 0.9,
    footprintTilesX: 1,
    footprintTilesZ: 1,
  },
  // "15 HP" (Antoine) -> 150 interne, échelle x10 vérifiée comme partout
  // ailleurs (voir CLAUDE.md, "Échelle des nombres"). Grille G65 (2026-11-22) :
  // PV des bâtiments et des murs x24 comme ceux des unités (360 ici), pour que
  // les défenses tiennent face aux attaquants autant de temps RELATIF qu'avant ;
  // seul le Baril (40) garde son repère « deux coups du Paladin ».
  // Mine (production d'or passive) : retiree du jeu le 2026-11-30, demande d'Antoine (« un vieux batiment qui
  // n'a plus trop de sens »). Les cartes qui en posaient la perdent au chargement (config/mapDef.ts, dropLegacyWalls).
  // "25 HP" (Antoine) -> 250 interne.
  ballista: {
    id: 'ballista',
    displayName: 'Baliste',
    requiredTownLevel: 1,
    // Plus un point de collecte depuis le 2026-11-08 (decision d'Antoine) :
    // le depot universel du camp de depart est l'Hotel de ville. Condition de
    // defaite et retour du Heros : l'Hotel de ville depuis le 2026-12-01.
    // (2026-11-03 -> 2026-11-08 : `dropOff: ['wood', 'stone', 'minedGold']`.)
    maxHp: 600 * HP_PER_PIP,
    // Légèrement plus grand que la Mine — la baliste+tour est visuellement
    // plus imposante (voir render/ballista.ts, BALLISTA_TOWER_FOOTPRINT =
    // 2.4). Valeur choisie par Claude, non donnée par Antoine.
    radius: 1.2,
    targetable: true,
    countsForDefeat: true,
    hpBarHeight: 2.2,
    // Batiment CONSTRUCTIBLE (2026-12-01, decisions d'Antoine) : plus la condition de defaite (l'Hotel de ville), au
    // menu Construire pour 30 or, 20 bois et 50 pierre (2 x la Tour), ville niveau 1, sans limite ; le camp de depart
    // garde la sienne. Emprise de la Baliste (2,4 cases, BALLISTA_TOWER_FOOTPRINT). Valeurs PROVISOIRES.
    cost: 30,
    resourceCost: { wood: 20, stone: 50 },
    buildTime: 12,
    footprintTilesX: 2.4,
    footprintTilesZ: 2.4,
    description: 'Tir brutal : un carreau toutes les 5 s, gros dégâts sur une cible, qu’il étourdit. Passe en manuel depuis sa fiche pour viser avec Q.',
    // Rangs N1 a N10 (2026-11-30, decision d'Antoine) : le modele de la Baliste montre son rang (niveau de run
    // 'ballista', data/ballistaUpgrade.ts) ; la barre de vie suit la hauteur de l'engin (main.ts).
    modelLevelFollowsRank: true,
  },
  // Caserne : produit le Piquier, puis l'Homme d'armes au Niv. 2 (file
  // temps reel). PV V1 choisis par Claude
  // (fourchette "20 à 30 HP" donnée par Antoine, "plus résistante qu'une
  // petite unité mais moins tanky qu'une Sentinelle très améliorée") : 25 HP,
  // à mi-chemin de la fourchette — ISOLÉE ici pour rééquilibrage ultérieur,
  // JAMAIS liée au fonctionnement de la production (voir CLAUDE.md, point 22
  // de la demande).
  barracks: {
    id: 'barracks',
    displayName: 'Caserne',
    requiredTownLevel: 1,
    maxHp: 600 * HP_PER_PIP,
    // Empreinte 4 x 4 depuis le 2026-11-29 (G85, demande d'Antoine : sa Caserne validee, cour d'entrainement composee
    // en 4 x 4, public/batiments/caserne.json) : rayon d'atteinte 2,0 comme les autres batiments 4 x 4 (Hotel de
    // ville, Ecurie) : les attaquants l'atteignent depuis son bord comme avant, a 0,1 case pres (3 x 3 : 1.6, soit
    // 0,1 au-dela du bord ; 2 x 2 : 1.1 / 1.8). Barre de PV inchangee (au-dessus du toit du N10 du modele, 1,8).
    radius: 2.0,
    targetable: true,
    countsForDefeat: true,
    hpBarHeight: 2.7,
    // Militaire standard, mixte (G45 ; 15 or, 10 bois avant).
    cost: 15,
    resourceCost: { wood: 20, stone: 10 },
    buildTime: 8,
    buildingModel: 'blue_barracks',
    footprintTilesX: 4,
    footprintTilesZ: 4,
    // Une seule amelioration : Niv. 1 -> Niv. 2 pour 20 or, globale a la run
    // (toutes les Casernes). L'ancien bonus de Forge de l'Homme d'armes est
    // une technologie de la Caserne (data/technologies.ts, barracks_training).
    // G64 : Niv. 2 (debloque l'Homme d'armes) : 60 nourriture et 20 or ; depuis le 2026-11-30 (decision d'Antoine) :
    // bareme des rangs, 100 bois + 80 pierre. PROVISOIRE.
    upgradeCostLadder: rankCostLadder('wood', 'stone'),
    upgradeScope: 'run',
    // Rangs N1 a N10 depuis le 2026-12-05 (decision d'Antoine, avec la production passive ; N2 au plus avant) :
    // N3 a N10 ajoutent la production passive et les +15 % de PV du rang.
    maxUpgradeLevel: 9,
    // Rang visuel (2026-12-01, demande d'Antoine : l'apercu du menu Construire au niveau du batiment) : son modele
    // d'atelier (10 niveaux) montre le rang de la Caserne, en scene, au menu et au fantome de pose.
    modelLevelFollowsRank: true,
    // Piquier = recrue de base, Homme d'armes a la Caserne Niv. 2 (decision
    // d'Antoine, 2026-11-01).
    recruitmentUnlock: { unitIds: ['piquier', 'fantassin'], minLevels: { fantassin: 1 } },
    // Production passive (2026-12-05) : Piquier seul au N1, puis Piquier et Homme d'armes en alternance.
    passiveProduction: { unitsPerMinutePerRank: 1 },
  },
  // Camp d'archerie : meme role que la Caserne pour les Archers (memes PV
  // et prix). Emprise 4 x 4 depuis le 2026-11-29 (G85, demande d'Antoine : son Guet du Chene valide,
  // public/batiments/camp-archerie-guet-du-chene.json, compose en 4 x 4 ; 3 x 3 avant, modele KayKit
  // `blue_archeryrange`, qui reste la cle d'equipe et le repli sans modele d'atelier) : rayon d'atteinte 2,0 comme la
  // Caserne et les autres batiments 4 x 4.
  // Niv. 2 (2026-11-05, Pass 2, decision d'Antoine) : Archers +50 PV, +8
  // degats (G65 ; +2 PV, +1 degats avant), pour tous les Archers presents et
  // futurs ; global a la run. PROVISOIRE.
  archery: {
    id: 'archery',
    displayName: 'Camp d’archerie',
    requiredTownLevel: 1,
    maxHp: 600 * HP_PER_PIP,
    radius: 2.0,
    targetable: true,
    countsForDefeat: true,
    hpBarHeight: 2.7,
    // Militaire standard, bois (G45 ; 15 or, 8 bois avant).
    cost: 15,
    resourceCost: { wood: 25, stone: 5 },
    buildTime: 8,
    buildingModel: 'blue_archeryrange',
    footprintTilesX: 4,
    footprintTilesZ: 4,
    // Bareme des rangs (2026-11-30, decision d'Antoine) : N2 100 bois + 80 pierre, +120 et +40 par rang.
    upgradeCostLadder: rankCostLadder('wood', 'stone'),
    upgradeScope: 'run',
    // Rangs N1 a N10 depuis le 2026-12-05 (decision d'Antoine ; N2 au plus avant) : le bonus des Archers reste celui
    // du N2 (rosterBonusMaxLevel), les rangs suivants ajoutent la production passive et les PV du rang.
    maxUpgradeLevel: 9,
    // G85 (2026-11-29, demande d'Antoine) : le modele d'atelier montre le rang du camp (N1, puis N2 apres l'achat).
    modelLevelFollowsRank: true,
    rosterBonusPerLevel: { archer: { hp: 50, attack: 8 } },
    rosterBonusMaxLevel: 1,
    recruitmentUnlock: { unitIds: ['archer'] },
    passiveProduction: { unitsPerMinutePerRank: 1 },
  },
  // Forge : technologies militaires GLOBALES (data/technologies.ts : Armes
  // forgees, Armures forgees), recherchees depuis sa fiche par sa file temps
  // reel ; plus d'ecran d'ameliorations par unite ni d'outil de recolte
  // (2026-11-05, Pass 2 : l'or des gisements s'extrait des le depart). Sans
  // production ; ciblable, destructible et collidable comme la Mine.
  // Plusieurs exemplaires possibles : la meme recherche partagee.
  // G85 (2026-11-29, demande d'Antoine) : son modele valide (atelier, 2 x 2, dix niveaux) et un RANG N1 -> N10
  // partage par toutes les Forges ; chaque rang apres le N1 ajoute 35 % de la vitesse de base aux montees de rang des
  // batiments et a toutes les recherches (orderSpeedPerLevel). Prix d'essai PROVISOIRE, repris du Camp de mineur
  // faute de tarif fixe : rang r = 10 x (r - 1) or + 20 x (r - 1) pierre (jusqu'au 2026-11-30, bareme des rangs ensuite).
  forge: {
    id: 'forge',
    displayName: 'Forge',
    requiredTownLevel: 1,
    maxHp: 360 * HP_PER_PIP,
    // Emprise 2 x 2 : meme rayon que la Mine.
    radius: 1.0,
    targetable: true,
    countsForDefeat: true,
    // Modele valide (2026-11-29) : 0,91 de haut au N1, 1,91 au N10 (chapeau de la cheminee) : barre au-dessus du
    // plus haut niveau (1,7 avant, pour le modele achete d'environ 1,5).
    hpBarHeight: 2.1,
    // Infrastructure technologique, pierre (G45 ; 10 or, 5 bois, 5 pierre avant).
    cost: 10,
    resourceCost: { wood: 15, stone: 20 },
    buildTime: 8,
    buildingModel: 'blue_blacksmith',
    footprintTilesX: 2,
    footprintTilesZ: 2,
    // Bareme des rangs (2026-11-30, decision d'Antoine) : N2 100 pierre + 80 or, +120 et +40 par rang.
    upgradeCostLadder: rankCostLadder('stone', 'gold'),
    upgradeScope: 'run',
    maxUpgradeLevel: 9,
    modelLevelFollowsRank: true,
    orderSpeedPerLevel: { percent: 35 },
    description: 'Technologies militaires : Armes forgées, Armures forgées',
  },
  // Hotel de ville (2026-11-06, G50, decision d'Antoine) : coeur visuel du camp de
  // depart, preconstruit (aucun cout, jamais au menu Construire). Bati, selectionnable,
  // reparable, ni production, ni technologie, ni niveau, ni ressource passive, ni depot
  // pour l'instant. Sa destruction n'est pas la defaite (la Baliste, decision ouverte).
  // Emprise 4 x 4, modele KayKit. PV et emprise PROVISOIRES.
  townhall: {
    id: 'townhall',
    displayName: 'Hôtel de ville',
    requiredTownLevel: 1,
    maxHp: 720 * HP_PER_PIP,
    radius: 2.0,
    targetable: true,
    countsForDefeat: true,
    hpBarHeight: 3.4,
    buildingModel: 'blue_townhall',
    footprintTilesX: 4,
    footprintTilesZ: 4,
    // 2026-11-08 (decision d'Antoine) : point de collecte UNIVERSEL du camp
    // de depart (bois, pierre, or extrait ; jamais le butin RPG), a la place
    // de la Baliste ; la Scierie et le Camp de mineur s'y ajoutent sans le
    // remplacer. Aucune regle par id : seule cette liste compte.
    // 2026-11-22 (G64) : et la nourriture des buissons de baies (seul point qui l'accepte).
    dropOff: ['wood', 'stone', 'minedGold', 'food'],
    // 2026-11-08 : produit le Villageois (file temps reel standard, ralliement
    // standard ; avant : l'Auberge). Memes cout, duree et population.
    recruitmentUnlock: { unitIds: ['villageois'] },
    description: 'Cœur du camp : dépôt des ressources (nourriture comprise), produit le Villageois',
    // 2026-11-30 (decision d'Antoine) : RANG du type, de N1 a N10, montre par le forum : +10 % de vitesse de
    // recrutement des Villageois et +10 % de vitesse de recolte des Villageois par rang, +15 % de PV par rang
    // (regle commune, BUILDING_RANK_HP_PERCENT). Distinct du niveau de la VILLE (experience, sim/town.ts). Prix lineaire
    // (jusqu'au 2026-11-30, bareme des rangs ensuite) rang r : 10 x (r - 1) or + 20 x (r - 1) pierre, 20 s, PROVISOIRE.
    // Bareme des rangs (2026-11-30, decision d'Antoine) : N2 100 pierre + 80 or, +120 et +40 par rang.
    // 2026-12-04 (decision d'Antoine) : plus de bouton d'amelioration, le rang suit le niveau de la ville
    // (rankFollowsTownLevel) ; ce bareme n'est plus paye nulle part (garde tel quel, PROVISOIRE).
    upgradeCostLadder: rankCostLadder('stone', 'gold'),
    upgradeScope: 'run',
    maxUpgradeLevel: 9,
    modelLevelFollowsRank: true,
    rankFollowsTownLevel: true,
    recruitSpeedPerLevel: { percent: 10, unitIds: ['villageois'] },
    harvestSpeedPerLevel: { percent: 10 },
  },
  // Maison : +5 de population maximale tant qu'elle existe (2026-11-06, G50 ; +2
  // avant ; voir data/population.ts). Cout et PV PROVISOIRES, non encore fixes par
  // le design : a reequilibrer.
  house: {
    id: 'house',
    displayName: 'Maison',
    requiredTownLevel: 1,
    maxHp: 240 * HP_PER_PIP,
    // Emprise 2 × 2 (1 × 1 a l'origine, trop petite) : rayon aligne sur les
    // autres batiments 2 × 2 (Mine, Forge). Modele affiche a 0,8 de son
    // emprise (1,74 de haut au lieu de 2,18 : il paraissait trop gros), barre
    // de PV juste au-dessus du toit ; l'emprise reste 2 × 2.
    radius: 1.0,
    targetable: true,
    countsForDefeat: true,
    hpBarHeight: ESSAI_MAISON ? 2.5 : 2.1,
    // Maison : accessible vite, bois seul, sans or (G45 ; 5 or, 6 bois avant).
    cost: 0,
    resourceCost: { wood: 10 },
    buildTime: 5,
    buildingModel: 'blue_home_A',
    // 2026-11-03 (demande d'Antoine) : 1re Maison A, 2e B, 3e A...
    modelVariants: ['blue_home_A', 'blue_home_B'],
    footprintTilesX: 2,
    footprintTilesZ: 2,
    // ESSAI (camp agrandi) : 0,96 = 0,8 x 1,2. Le modele tient toujours dans son emprise 2 x 2 (il n'en occupait que
    // 80 %) : ni l'emprise, ni la navigation, ni la pose ne changent.
    modelScale: ESSAI_MAISON ? 0.96 : 0.8,
    populationBonus: 5,
    // 2026-11-30 (decision d'Antoine du 29/11, appliquee a sa demande du 30/11) : RANG du type, de N1 a N10, montre
    // par toutes les Maisons : +1 place par Maison batie et par rang (N2 : 6, N10 : 14), +15 % de PV par rang. Prix
    // lineaire (jusqu'au 2026-11-30, bareme des rangs ensuite) rang r : 10 x (r - 1) or + 20 x (r - 1) bois, 20 s, PROVISOIRE.
    // Bareme des rangs (2026-11-30, decision d'Antoine) : N2 100 bois + 80 or, +120 et +40 par rang.
    upgradeCostLadder: rankCostLadder('wood', 'gold'),
    upgradeScope: 'run',
    maxUpgradeLevel: 9,
    modelLevelFollowsRank: true,
    populationPerLevel: 1,
    // Champ de la Maison (2026-11-30, demande d'Antoine, valeurs PROVISOIRES reprises de l'essai Ferme) : parcelle de
    // 4 x 2 derriere la Maison (zone de pose 4 x 4), cultivee pour 60 bois au rang N2 ; 2 Villageois, 3 s par unite.
    fieldPlot: { width: 4, depth: 2, maxWorkers: 2, secondsPerUnit: 3, resourceCost: { wood: 60 }, minRankLevel: 1 },
  },
  // Tour defensive : tire automatiquement des fleches sur l'unite ennemie la
  // plus proche a portee (sim/systems/buildingAttack.ts). Valeurs de
  // PLAYTEST, a reequilibrer :
  //  - portee 25 depuis le 2026-11-30, comme la Baliste (12 avant, 8 a l'origine) : defense de longue portee,
  //    bien au-dela des Archers (6) ;
  //  - 1 tir / 2,5 s : plus lent qu'un Archer (2,0 s) et que la Baliste
  //    (2,31 s), compense par des degats eleves (4, contre 1,2 et 2) ;
  //  - fleche a 18 cases/s : ~0,7 s de vol a portee max.
  tower: {
    id: 'tower',
    displayName: 'Tour',
    requiredTownLevel: 1,
    maxHp: 360 * HP_PER_PIP,
    radius: 1.0,
    targetable: true,
    countsForDefeat: true,
    hpBarHeight: 3.4,
    // Defense lourde, pierre (G45 ; 20 or, 5 bois, 10 pierre avant).
    cost: 15,
    resourceCost: { wood: 10, stone: 25 },
    buildTime: 10,
    buildingModel: 'blue_tower_A',
    footprintTilesX: 2,
    footprintTilesZ: 2,
    // Ajuste a l'emprise 2 × 2, le modele ferait 3,8 de haut, plus haut que
    // la Caserne (3,14) et la tour de la Baliste (3,24) : ramene a ~3,0.
    modelScale: 0.8,
    // RANGS N1 a N10 (2026-11-30, decisions d'Antoine, PROVISOIRES) : un rang commun a toutes les Tours, comme les
    // autres batiments (bareme des rangs en pierre + or, rang N = ville au niveau N, +15 % de PV par rang) ; par
    // rang : +5 % de degats, +5 % de vitesse de tir, +1 fleche par salve (N10 : 10 fleches) et +2 cases de vision a
    // tous les batiments termines du joueur. Remplace le niveau propre a chaque Tour (5 or doubles, +120 PV et
    // +15 degats par niveau, G65). Modele d'atelier N1 a N10 valide (public/batiments/tour.json), qui suit le rang.
    upgradeCostLadder: rankCostLadder('stone', 'gold'),
    upgradeScope: 'run',
    maxUpgradeLevel: 9,
    modelLevelFollowsRank: true,
    buildingVisionPerLevel: 2,
    attack: {
      damage: 30 * HP_PER_PIP,
      damagePercentPerLevel: 5,
      attackSpeedPercentPerLevel: 5,
      arrowsPerLevel: 1,
      // 25 depuis le 2026-11-30 (decision d'Antoine, meme portee que la Baliste ; 12 avant). PROVISOIRE.
      rangeTiles: 25,
      cooldownSeconds: 2.5,
      // TIR EN SALVE NON GUIDE (2026-12-04, demande d'Antoine : « la tour est actuellement trop forte ») : une fleche
      // toutes les 0,3 s en moyenne (0,2 a 0,4 s) dans une salve, chacune a 75 % des degats de la precedente ; salve
      // suivante jamais avant la fin de la precedente ; chaque fleche vise la position anticipee de sa cible a 0,6 case
      // pres et touche ce qui s'y trouve (« raté » sinon) ; 30 cases/s +-15 % (18 avant, fleche guidee). PROVISOIRE.
      projectileSpeed: 30,
      projectileSpeedJitter: 0.15,
      volleyShotDelaySeconds: 0.3,
      volleyShotDelayJitterSeconds: 0.1,
      volleyDamageFactor: 0.75,
      aimSpreadTiles: 0.6,
      // Ancien modele achete (echelle 0,8) : fut jusqu'a ~2,3, avant-toit vers 2,4-2,5 ; fut d'environ 1,2 de large.
      launchHeight: 2.15,
      launchOutset: 0.65,
      // Modele d'atelier (taille reelle) : plancher de guet a 1,6 du N1 au N6, terrasse crenelee a 2,47 aux N7 et
      // N8, chemin de ronde a 3,51 aux N9 et N10 ; depart a hauteur de tireur au-dessus.
      launchHeightByLevel: [1.9, 1.9, 1.9, 1.9, 1.9, 1.9, 2.75, 2.75, 3.8, 3.8],
      // Garnison (2026-12-04, demande d'Antoine ; choix d'Antoine : 1 a 4 archers selon le rang, fleches qui partent de
      // leur main) : chacun son tour (nombre par niveau : voir plus bas, 2026-12-05). Sols du modele : plancher de
      // guet (1,64) du N1 au N6, terrasse (2,50) aux N7-N8, chemin de ronde (3,55) aux N9-N10 ; plateforme centree
      // sur (-0,1 ; -0,08). Ronde : a l'interieur des montants d'angle du guet du N1 au N6 (tour de 2,2 cases) ; le long
      // du parapet de la terrasse aux N7-N8 (faces interieures a 0,52 / -0,68 en z, -0,70 / 0,50 en x) et du chemin de
      // ronde aux N9-N10 (murs des baies : 0,47 / -0,63 en z, -0,65 / 0,45 en x), a 0,15 case au moins des murs.
      // 2026-12-05 (demande d'Antoine : « vers le niveau 7 il y a 4 archers [...] ils n'ont plus la place de bouger. Cap
      // cela a trois archers par tour [...] de facon plus etalee sur les niveaux », puis deux au premier etage et deux au
      // second a partir du N9) : 1 archer du N1 au N3, 2 du N4 au N6, 3 aux N7-N8 (terrasse), 4 aux N9-N10 dont 2 dans
      // la salle a baies sous le chemin de ronde (plancher de la terrasse, 2,50 ; plafond 3,55). Ronde du dessous : d'une
      // baie a l'autre (deux au sud, une a l'est, deux au nord, une a l'ouest ; faces interieures des murs a 0,475 /
      // -0,635 en z, 0,455 / -0,655 en x), a 0,13 case du mur, face a l'ouverture.
      garrison: {
        archersByLevel: [1, 1, 1, 2, 2, 2, 3, 3, 4, 4],
        floorHeightByLevel: [1.64, 1.64, 1.64, 1.64, 1.64, 1.64, 2.5, 2.5, 3.55, 3.55],
        round: {
          layouts: [
            { fromLevel: 1, corners: [[-0.38, 0.18], [0.18, 0.18], [0.18, -0.36], [-0.38, -0.36]] },
            { fromLevel: 7, corners: [[-0.46, 0.36], [0.26, 0.36], [0.26, -0.48], [-0.46, -0.48]] },
            { fromLevel: 9, corners: [[-0.5, 0.32], [0.3, 0.32], [0.3, -0.48], [-0.5, -0.48]] },
          ],
          speed: 0.35,
          pauses: [1.6, 1.0, 2.0, 1.2],
        },
        lowerFloor: {
          fromLevel: 9,
          archers: 2,
          floorHeight: 2.5,
          corners: [
            [-0.385, 0.345, 0, 1],
            [0.185, 0.345, 0, 1],
            [0.325, -0.085, 1, 0],
            [0.185, -0.505, 0, -1],
            [-0.385, -0.505, 0, -1],
            [-0.525, -0.085, -1, 0],
          ],
          pauses: [2.2, 1.4, 1.8, 1.2, 2.0, 1.5],
        },
        scale: 0.8,
      },
    },
  },
  // Eglise : produit l'Oracle et le Vengeur. Le Mage est au Sanctuaire depuis
  // le 2026-11-03. Le soin instantane de toute l'armee contre de l'or a ete
  // retire (2026-11-05, Pass 2 : rythme de l'ancien jeu en manches ; les
  // soins passent par le Paladin, l'Oracle et de futurs supports). Plus
  // aucune amelioration (2026-11-05, decision d'Antoine : l'ancien Niv. 2
  // « +5 PV du batiment » etait un placeholder) : progression a redefinir
  // plus tard avec le gameplay soutien (docs/ROADMAP.md). Batiment plus
  // tardif (35 or). Valeurs PROVISOIRES.
  // 2026-12-04 (demande d'Antoine) : son Eglise des Veilleurs validee (public/batiments/eglise.json, dix niveaux, 2 x 2)
  // remplace le modele KayKit `blue_church` (cle d'equipe et repli) ; Oracle et Vengeur sortent par l'entree du modele.
  // RANG du type, de N1 a N10 (decision d'Antoine, meme jour), partage par toutes les Eglises et montre par leur
  // modele : seulement +15 % de PV par rang (regle commune des rangs, 2026-11-30) ; aucun effet de soutien propre pour
  // l'instant (a definir avec le gameplay soutien). Bareme des rangs bois + pierre, PROVISOIRE.
  church: {
    id: 'church',
    displayName: 'Église',
    requiredTownLevel: 1,
    maxHp: 360 * HP_PER_PIP,
    radius: 1.0,
    targetable: true,
    countsForDefeat: true,
    // Modele ajuste a l'emprise 2 × 2 : 2,85 de haut (clocher), sous la
    // Caserne (3,14) ; barre juste au-dessus.
    hpBarHeight: 3.2,
    // Support avance, pierre (G45 ; 35 or, 10 bois, 10 pierre avant).
    cost: 35,
    resourceCost: { wood: 15, stone: 25 },
    buildTime: 12,
    buildingModel: 'blue_church',
    footprintTilesX: 2,
    footprintTilesZ: 2,
    // Bareme des rangs (2026-11-30, decision d'Antoine) : N2 100 bois + 80 pierre, +120 et +40 par rang.
    upgradeCostLadder: rankCostLadder('wood', 'stone'),
    upgradeScope: 'run',
    maxUpgradeLevel: 9,
    modelLevelFollowsRank: true,
    recruitmentUnlock: { unitIds: ['oracle', 'vengeur'] },
    // Production passive (2026-12-05) : Oracle et Vengeur en alternance.
    passiveProduction: { unitsPerMinutePerRank: 1 },
  },
  // Sanctuaire (2026-11-03) : batiment de magie, producteur standard (file,
  // point de ralliement, amelioration par la file) ; produit le Mage. Niv. 2
  // (2026-11-05, Pass 2) : Mages +3 PV, +2 degats de Boule de feu (l'ancien
  // niveau de Forge du Mage), global a la run et retroactif ; plus de PV du
  // batiment. Modele KayKit `blue_shrine`. Valeurs PROVISOIRES.
  // 2026-12-04 (demande d'Antoine : « elle vient remplacer le sanctuaire mais avec les memes effets et amelioration ») :
  // son Ecole de magie validee (public/batiments/ecole-de-magie.json, dix niveaux, 2 x 2) remplace le modele KayKit
  // `blue_shrine` (cle d'equipe et repli) et donne son nom au batiment (decision d'Antoine) ; identifiant `shrine`
  // inchange (sauvegardes). Memes effets, meme amelioration plafonnee au N2 : le modele montre N1, puis N2 ; les Mages
  // sortent par l'entree du modele.
  shrine: {
    id: 'shrine',
    displayName: 'École de magie',
    requiredTownLevel: 1,
    maxHp: 480 * HP_PER_PIP,
    radius: 1.0,
    targetable: true,
    countsForDefeat: true,
    hpBarHeight: 2.6,
    // Structure magique avancee, pierre (G45 ; 25 or, 8 bois, 8 pierre avant).
    cost: 25,
    resourceCost: { wood: 15, stone: 20 },
    buildTime: 10,
    buildingModel: 'blue_shrine',
    footprintTilesX: 2,
    footprintTilesZ: 2,
    // Bareme des rangs (2026-11-30, decision d'Antoine) : N2 100 bois + 80 pierre, +120 et +40 par rang.
    upgradeCostLadder: rankCostLadder('wood', 'stone'),
    upgradeScope: 'run',
    // Rangs N1 a N10 depuis le 2026-12-05 (decision d'Antoine ; N2 au plus avant) : le bonus des Mages reste celui du
    // N2 (rosterBonusMaxLevel), les rangs suivants ajoutent la production passive et les PV du rang.
    maxUpgradeLevel: 9,
    modelLevelFollowsRank: true,
    rosterBonusPerLevel: { mage: { hp: 70, attack: 14 } },
    rosterBonusMaxLevel: 1,
    recruitmentUnlock: { unitIds: ['mage'] },
    passiveProduction: { unitsPerMinutePerRank: 1 },
    description: 'Produit le Mage',
  },
  // Auberge (2026-11-03) : producteur standard du Villageois jusqu'au
  // 2026-11-08 (decision d'Antoine : le Villageois sort de l'Hotel de ville),
  // sans production ensuite ; depuis le 2026-11-21 (G63, demande d'Antoine),
  // elle RECRUTE les Heros (le Paladin, unite `hero`) par sa file de production
  // ordinaire (cout, population, file, annulation, ralliement). Modele
  // `blue_tavern` (taverne du pack). Valeurs PROVISOIRES.
  // 2026-11-24 (G79, demande d'Antoine) : modele agrandi de 50 %, uniformement sur les trois axes. Le modele est
  // ajuste a son emprise (render/assetLibrary.ts cloneScaledToFootprint, echelle uniforme) : emprise 2 x 2 -> 3 x 3,
  // soit exactement x 1,5, et l'emprise de collision suit le volume visible ; rayon et hauteur de la barre de vie
  // x 1,5 (1,0 -> 1,5 ; 2,6 -> 3,9).
  tavern: {
    id: 'tavern',
    displayName: 'Auberge',
    requiredTownLevel: 1,
    maxHp: 480 * HP_PER_PIP,
    radius: 1.5,
    targetable: true,
    countsForDefeat: true,
    hpBarHeight: 3.9,
    // Recrutement des Heros depuis le 2026-11-21 (Villageois avant le 2026-11-08), bois (G45 ; 15 or,
    // 8 bois avant).
    cost: 10,
    resourceCost: { wood: 20 },
    buildTime: 8,
    buildingModel: 'blue_tavern',
    footprintTilesX: 3,
    footprintTilesZ: 3,
    recruitmentUnlock: { unitIds: ['hero'] },
    description: 'Recrute les Héros (Paladin)',
    // 2026-11-30 (decision d'Antoine) : RANG du type, de N1 a N10, montre par toutes les Auberges : +20 % de vitesse de
    // recrutement de TOUTES les unites du joueur par rang (Heros compris), +15 % de PV par rang. Prix lineaire (jusqu'au 2026-11-30, bareme des rangs ensuite) rang r :
    // 10 x (r - 1) or + 30 x (r - 1) nourriture, 20 s, PROVISOIRE.
    // Bareme des rangs (2026-11-30, decision d'Antoine) : N2 100 bois + 80 pierre, +120 et +40 par rang.
    upgradeCostLadder: rankCostLadder('wood', 'stone'),
    upgradeScope: 'run',
    maxUpgradeLevel: 9,
    modelLevelFollowsRank: true,
    recruitSpeedPerLevel: { percent: 20 },
  },
  // Ecurie (2026-11-03) : producteur standard (comme la Caserne) du Cavalier
  // leger (unite existante `cavalier`). Niv. 2 (2026-11-05, Pass 2) :
  // Cavaliers +5 PV, +5 % vitesse (sur la vitesse de base, avant le
  // multiplicateur global), global a la run et retroactif ; plus de PV du
  // batiment. Modele KayKit `blue_stables` (2 x 3 dans l'editeur, ajuste a
  // l'emprise 3 x 3 des producteurs). Valeurs PROVISOIRES.
  // 2026-11-21 (demande d'Antoine) : modele agrandi de 20 %, uniformement (2,62 x 3,0 -> 3,14 x 3,6 cases sans
  // rotation). Il depassait l'emprise 3 x 3 (0,07 case sur les cotes, 0,3 aux bouts, la ou se tiennent les
  // constructeurs) : emprise portee a 4 x 4 et modelScale 0,9 (ajustement a 4 x 0,9 = 3,6 cases sur son grand
  // cote : exactement x 1,2 du modele d'avant) ; marges 0,43 et 0,2 case. Rayon 2,0 (Hotel de ville 4 x 4).
  // 2026-11-29 (demande d'Antoine) : son Ecurie validee (public/batiments/ecurie.json, dix niveaux, 4 x 4) remplace le
  // modele KayKit `blue_stables` (cle d'equipe et repli ; modelScale ne vaut plus que pour ce repli) ; RANG du type,
  // de N1 a N10, partage par toutes les Ecuries et montre par leur modele : +5 % de la vitesse de deplacement de base
  // par rang a toutes les unites mobiles du joueur (run/moveSpeedBonus.ts) ; l'ancien Niv. 2 propre aux Cavaliers
  // (+120 PV, +5 % de vitesse) est retire. Prix lineaire (jusqu'au 2026-11-30, bareme des rangs ensuite ; rang r : 20 x (r - 1) or + 60 x (r - 1) nourriture, 20 s :
  // le N2 d'avant prolonge, PROVISOIRE). Barre de PV au-dessus de la girouette du N10 (2,96).
  stables: {
    id: 'stables',
    displayName: 'Écurie',
    requiredTownLevel: 1,
    maxHp: 600 * HP_PER_PIP,
    radius: 2.0,
    targetable: true,
    countsForDefeat: true,
    hpBarHeight: 3.2,
    // Structure volumineuse, mixte (G45 ; 20 or, 12 bois avant).
    cost: 20,
    resourceCost: { wood: 25, stone: 15 },
    buildTime: 10,
    buildingModel: 'blue_stables',
    footprintTilesX: 4,
    footprintTilesZ: 4,
    modelScale: 0.9,
    // Bareme des rangs (2026-11-30, decision d'Antoine) : N2 100 bois + 80 pierre, +120 et +40 par rang.
    upgradeCostLadder: rankCostLadder('wood', 'stone'),
    upgradeScope: 'run',
    maxUpgradeLevel: 9,
    modelLevelFollowsRank: true,
    moveSpeedPerLevel: { percent: 5 },
    recruitmentUnlock: { unitIds: ['cavalier'] },
    passiveProduction: { unitsPerMinutePerRank: 1 },
    description: 'Produit le Cavalier léger',
  },
  // Scierie (2026-11-02) : ne controle pas la recolte (hache et pioche des
  // le depart) ; point de collecte du BOIS depuis le 2026-11-03 (jamais la
  // pierre ni l'or). Emprise 3 x 3. Valeurs PROVISOIRES.
  // 2026-11-29 (demande d'Antoine) : sa Scierie validee (public/batiments/scierie.json, dix niveaux) remplace le
  // modele KayKit `blue_lumbermill` (cle d'equipe et repli) ; RANG du type, de N1 a N10, partage par toutes les
  // Scieries et montre par leur modele : +20 % par rang aux depots de BOIS, dans toute la ville ; prix lineaire jusqu'au 2026-11-30, bareme des rangs ensuite
  // (rang r : 10 x (r - 1) or + 20 x (r - 1) bois, 20 s ; bareme choisi par Antoine, PROVISOIRE).
  sawmill: {
    id: 'sawmill',
    displayName: 'Scierie',
    requiredTownLevel: 1,
    dropOff: ['wood'],
    maxHp: 360 * HP_PER_PIP,
    radius: 1.5,
    targetable: true,
    countsForDefeat: true,
    hpBarHeight: 2.4,
    // Investissement logistique, bois (G45 ; 10 or, 8 bois avant).
    cost: 5,
    resourceCost: { wood: 15 },
    buildTime: 8,
    buildingModel: 'blue_lumbermill',
    footprintTilesX: 3,
    footprintTilesZ: 3,
    // Bareme des rangs (2026-11-30, decision d'Antoine) : N2 100 bois + 80 or, +120 et +40 par rang.
    upgradeCostLadder: rankCostLadder('wood', 'gold'),
    upgradeScope: 'run',
    maxUpgradeLevel: 9,
    modelLevelFollowsRank: true,
    depositBonusPerLevel: { resources: ['wood'], percent: 20 },
  },
  // Camp de mineur (2026-11-02) : ne controle pas la recolte (hache et pioche
  // des le depart) ; point de collecte de la PIERRE et de l'OR EXTRAIT depuis le
  // 2026-11-03 (jamais le bois). Distinct de la Mine (or toutes les 60 s).
  // Valeurs PROVISOIRES.
  // 2026-11-29 (decision d'Antoine) : RANG du type, de N1 a N10, partage par tous les Camps de mineur : +20 % par
  // rang aux depots de PIERRE et d'OR EXTRAIT, dans toute la ville ; prix lineaire jusqu'au 2026-11-30, bareme des rangs ensuite (rang r : 10 x (r - 1) or
  // + 20 x (r - 1) pierre, 20 s, PROVISOIRE). Son Camp de mineurs valide (public/batiments/camp-de-mineurs.json, dix
  // niveaux, meme jour) remplace le modele KayKit `blue_workshop` (cle d'equipe et repli) et montre ce rang.
  miner_camp: {
    id: 'miner_camp',
    displayName: 'Camp de mineur',
    requiredTownLevel: 1,
    dropOff: ['stone', 'minedGold'],
    maxHp: 360 * HP_PER_PIP,
    radius: 1.5,
    targetable: true,
    countsForDefeat: true,
    hpBarHeight: 2.4,
    // Investissement logistique, mixte (G45 ; 10 or, 6 bois, 4 pierre avant).
    cost: 5,
    resourceCost: { wood: 10, stone: 10 },
    buildTime: 8,
    buildingModel: 'blue_workshop',
    footprintTilesX: 3,
    footprintTilesZ: 3,
    // Bareme des rangs (2026-11-30, decision d'Antoine) : N2 100 pierre + 80 or, +120 et +40 par rang.
    upgradeCostLadder: rankCostLadder('stone', 'gold'),
    upgradeScope: 'run',
    maxUpgradeLevel: 9,
    modelLevelFollowsRank: true,
    depositBonusPerLevel: { resources: ['stone', 'minedGold'], percent: 20 },
  },
  // Palissade V2 (2026-11-02) : pieces d'une ligne de palissade en bois
  // (data/walls.ts, famille 'palisade'). PV, cout et duree par LONGUEUR
  // (WALL_TYPES) : maxHp n'est que la valeur d'un segment nominal (fiche,
  // repli). Bloquent tout le monde, les tirs passent (blocksShots). Ne
  // comptent pas pour la defaite. Valeurs PROVISOIRES.
  palisade: {
    id: 'palisade',
    displayName: 'Palissade',
    requiredTownLevel: 1,
    maxHp: 720 * HP_PER_PIP,
    // Portee : mesuree jusqu'a la ligne du segment (sim/geometry.ts,
    // targetDistance), pas jusqu'a son centre.
    radius: 0.25,
    targetable: true,
    countsForDefeat: false,
    hpBarHeight: 1.4,
    blocksShots: false,
    wallPiece: { wallType: 'palisade', role: 'segment' },
    editorGroup: 'Murs',
    // 2026-11-30 (decision d'Antoine) : RANG des murs de palissade, de N1 a N10, partage par toutes les pieces
    // (segments et portes, porte : upgradeRankOf) et montre par leurs modeles : +15 % de PV par rang (regle commune ;
    // PV des pieces selon leur longueur, World.setWallHpFactor). Prix lineaire (jusqu'au 2026-11-30, bareme des rangs ensuite) rang r : 10 x (r - 1) or
    // + 20 x (r - 1) bois, 20 s, PROVISOIRE. Achete depuis la fiche de n'importe quelle piece batie.
    // Bareme des rangs (2026-11-30, decision d'Antoine) : N2 100 bois + 80 or, +120 et +40 par rang.
    upgradeCostLadder: rankCostLadder('wood', 'gold'),
    upgradeScope: 'run',
    maxUpgradeLevel: 9,
    modelLevelFollowsRank: true,
  },
  palisade_gate: {
    id: 'palisade_gate',
    displayName: 'Porte de palissade',
    requiredTownLevel: 1,
    maxHp: 960 * HP_PER_PIP,
    radius: 0.25,
    targetable: true,
    countsForDefeat: false,
    hpBarHeight: 2.5,
    blocksShots: false,
    wallPiece: { wallType: 'palisade', role: 'gate' },
    editorGroup: 'Murs',
    // 2026-11-30 : meme rang que la palissade (prix et plafond copies, rang lu sur `palisade`).
    // Bareme des rangs (2026-11-30, decision d'Antoine) : N2 100 bois + 80 or, +120 et +40 par rang.
    upgradeCostLadder: rankCostLadder('wood', 'gold'),
    upgradeScope: 'run',
    maxUpgradeLevel: 9,
    modelLevelFollowsRank: true,
    upgradeRankOf: 'palisade',
  },
};

/** Emprise (cases) du batiment `buildingId` : celle de ses donnees, quelle
 *  que soit sa rotation (rotation purement visuelle, par pas de 45°). */
export function buildingFootprintTiles(buildingId: string): { tilesX: number; tilesZ: number } {
  const def = getBuilding(buildingId);
  return { tilesX: def.footprintTilesX ?? 1, tilesZ: def.footprintTilesZ ?? 1 };
}

/** Pas de rotation d'un batiment en placement : 15° (2026-11-06, G48, touche R).
 *  L'empreinte reelle suit la rotation. PROVISOIRE. */
export const BUILDING_ROTATION_STEP = Math.PI / 12;

/** Ecart minimal (cases) entre l'empreinte d'un batiment pose et ce qui occupe
 *  le terrain (2026-11-06, G48) : deux batiments peuvent etre tres proches sans
 *  que leurs modeles, cales sur leur emprise, se traversent. PROVISOIRE. */
export const BUILDING_PLACEMENT_PADDING = 0.2;

/** Marge (cases) de l'empreinte sur la grille de navigation (2026-11-06, G48) :
 *  une case libre a son centre a au moins 0,5 + marge = 0,7 case de tout
 *  batiment, soit le corps le plus large du jeu (Cavalier, 0,7). Un passage
 *  trop etroit pour un corps se ferme donc de lui-meme. PROVISOIRE. */
export const BUILDING_NAVIGATION_PADDING = 0.2;

/** Empreinte de pose d'un batiment : largeur et profondeur viennent de
 *  footprintTilesX / Z, jamais dupliquees. Rectangle oriente pour l'instant. */
export interface BuildingFootprint {
  width: number;
  depth: number;
  placementPadding: number;
  navigationPadding: number;
}

export function buildingFootprint(buildingId: string): BuildingFootprint {
  const { tilesX, tilesZ } = buildingFootprintTiles(buildingId);
  return { width: tilesX, depth: tilesZ, placementPadding: BUILDING_PLACEMENT_PADDING, navigationPadding: BUILDING_NAVIGATION_PADDING };
}

/** Empreinte continue d'un batiment pose en (x, z), tourne de `rotationY`. */
export function buildingContinuousFootprint(buildingId: string, x: number, z: number, rotationY: number): ContinuousFootprint {
  const f = buildingFootprint(buildingId);
  return { ...makeOrientedBox(x, z, f.width, f.depth, rotationY), navigationPadding: f.navigationPadding };
}

/** ZONE DE POSE d'un batiment (2026-11-30, champ de la Maison) : son emprise, agrandie de sa parcelle
 *  (BuildingDef.fieldPlot) derriere lui ; `offsetZ` : centre de la zone dans le repere du batiment (entree vers +Z).
 *  Maison : 4 x 4, centre une case en arriere. Sans parcelle : l'emprise. */
export function buildingPlacementArea(buildingId: string): { width: number; depth: number; offsetZ: number } {
  const { tilesX, tilesZ } = buildingFootprintTiles(buildingId);
  const plot = getBuilding(buildingId).fieldPlot;
  if (!plot) return { width: tilesX, depth: tilesZ, offsetZ: 0 };
  return { width: Math.max(tilesX, plot.width), depth: tilesZ + plot.depth, offsetZ: -plot.depth / 2 };
}

/** Rectangle oriente (monde) de la parcelle d'un batiment pose en (x, z), tourne de `rotationY` : derriere lui, bord
 *  contre bord (Maison : centre a 2 cases en arriere). null sans parcelle. */
export function fieldPlotBox(buildingId: string, x: number, z: number, rotationY: number): OrientedBox | null {
  const plot = getBuilding(buildingId).fieldPlot;
  if (!plot) return null;
  const lz = -(buildingFootprintTiles(buildingId).tilesZ / 2 + plot.depth / 2);
  return makeOrientedBox(x + lz * Math.sin(rotationY), z + lz * Math.cos(rotationY), plot.width, plot.depth, rotationY);
}

/** Duree de construction d'un chantier sans BuildingDef.buildTime. */
export const DEFAULT_BUILD_TIME = 1.2;

/** Duree de construction (s) d'un chantier de `buildingId`. */
export function buildTimeOf(buildingId: string): number {
  return getBuilding(buildingId).buildTime ?? DEFAULT_BUILD_TIME;
}

/** Ids de bâtiments réellement CONSTRUCTIBLES par le joueur (menu
 *  Construire, 2026-08-17) — filtre générique sur `cost !== undefined`,
 *  jamais une liste recopiée à la main : un futur bâtiment avec un `cost`
 *  défini y apparaît automatiquement. */
export function listBuyableBuildingIds(): string[] {
  return Object.values(BUILDINGS)
    .filter((def) => def.cost !== undefined)
    .map((def) => def.id);
}

/** Portee du niveau d'un batiment ameliorable (voir BuildingDef.upgradeScope). */
export function buildingUpgradeScope(buildingId: string): 'instance' | 'run' {
  return getBuilding(buildingId).upgradeScope ?? 'instance';
}

/** Identifiant du RANG de `buildingId` dans RunState.upgrades (2026-11-30) : celui du type dont il partage le rang
 *  (BuildingDef.upgradeRankOf : porte de palissade -> palissade), sinon le sien. */
export function buildingRankId(buildingId: string): string {
  return BUILDINGS[buildingId]?.upgradeRankOf ?? buildingId;
}

/** PV gagnes par RANG, en pourcentage des PV de base (2026-11-30, decision d'Antoine : « tous les batiments gagnent
 *  15 % PV par rang ») : tout batiment a rang de type (portee 'run'), pieces de mur comprises ; la Tour (niveau propre
 *  a l'exemplaire) et la Baliste gardent leurs regles. PROVISOIRE. */
export const BUILDING_RANK_HP_PERCENT = 15;

/** Bonus par niveau donne a l'unite `unitId` par ses batiments producteurs
 *  (BuildingDef.rosterBonusPerLevel), avec l'id du batiment dont le niveau
 *  s'applique. Vide pour une unite sans bonus de producteur. */
export function rosterBonusSourcesOf(unitId: string): { buildingId: string; perLevel: UnitBonus; maxLevel?: number }[] {
  const out: { buildingId: string; perLevel: UnitBonus; maxLevel?: number }[] = [];
  for (const def of Object.values(BUILDINGS)) {
    const perLevel = def.rosterBonusPerLevel?.[unitId];
    if (perLevel) out.push({ buildingId: def.id, perLevel, ...(def.rosterBonusMaxLevel !== undefined ? { maxLevel: def.rosterBonusMaxLevel } : {}) });
  }
  return out;
}

/** Niveau de ville requis pour commencer `buildingId` (BuildingDef.requiredTownLevel). */
export function buildingRequiredTownLevel(buildingId: string): number {
  return getBuilding(buildingId).requiredTownLevel;
}

/** Portee d'attaque d'un batiment (cases, depuis son centre), ou null s'il ne tire pas (2026-11-30, cercle de portee
 *  montre a la pose) : BuildingAttackConfig.rangeTiles (Tour), PLAYER_ARROW_RANGE pour la Baliste. */
export function buildingAttackRangeTiles(buildingId: string): number | null {
  if (buildingId === 'ballista') return PLAYER_ARROW_RANGE;
  return BUILDINGS[buildingId]?.attack?.rangeTiles ?? null;
}

export function getBuilding(id: string): BuildingDef {
  const def = BUILDINGS[id];
  if (!def) throw new Error(`Bâtiment inconnu : ${id}`);
  return def;
}
