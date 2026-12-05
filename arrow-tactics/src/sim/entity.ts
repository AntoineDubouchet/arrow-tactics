import type { AbilityDef } from '../data/abilities';
import type { DamageSchool } from '../data/damageTypes';
import type { ObstacleDef } from '../config/constants';
import type { SpellDef } from '../data/spells';
import type { UnitStats } from '../data/units';
import type { UnitOrder } from './orders';
import type { ResourceCargo } from '../data/resources';
import type { HeroInventory } from './inventory';

export type Team = 'player' | 'enemy';

/** Point de ralliement d'un batiment producteur. Deux cas distincts (2026-11-23, demande d'Antoine) :
 *  - point du TERRAIN (`node` absent) : l'unite produite y marche ;
 *  - SOURCE DE RESSOURCE identifiee (`node` : son id dans World.resourceNodes et sa ressource, memorisee pour
 *    retrouver une source voisine du meme type quand celle-ci est epuisee) : (x, z) est le centre de la source ;
 *    une unite produite capable de recolter (Villageois, Heros) recoit un ordre de RECOLTE
 *    (World.orderRallyHarvest), toute autre unite marche vers ce point. */
export interface RallyPoint {
  x: number;
  z: number;
  node?: { id: number; resource: 'wood' | 'stone' | 'gold' | 'food' };
}

/** Attaque automatique d'un batiment defensif (Tour) — voir
 *  sim/systems/buildingAttack.ts. Valeurs EFFECTIVES (niveau du batiment
 *  compris), figees a son apparition ; seuls `timer` et `targetId`
 *  evoluent pendant la bataille. */
export interface BuildingAttackState {
  /** Degats par fleche, echelle interne (x10). */
  damage: number;
  rangeTiles: number;
  cooldownSeconds: number;
  /** Vitesse de la fleche (cases/s). */
  projectileSpeed: number;
  /** Fleches par salve (2026-11-30, rangs de la Tour : 1 au N1, 10 au N10), chacune sur un ennemi different a
   *  portee, les plus proches d'abord ; s'il y en a moins que de fleches, les suivantes reprennent les memes cibles
   *  dans le meme ordre. */
  arrows: number;
  /** Ecart au hasard de la vitesse de chaque fleche (fraction, +-) ; 0 : vitesse fixe. */
  speedJitter: number;
  /** Salve etalee (2026-12-04) : delai moyen entre deux fleches (s) et ecart au hasard (+-, s) ; 0 : toute la salve
   *  au meme pas. */
  shotDelay: number;
  shotDelayJitter: number;
  /** Degats de chaque fleche d'une salve par rapport a la precedente (1 : tous egaux). */
  damageFactor: number;
  /** Tir non guide : rayon (cases) de l'ecart au hasard autour du point vise ; null : fleche attachee a sa cible. */
  aimSpread: number | null;
  /** Salve en cours : rang de la prochaine fleche (1 a arrows - 1) et secondes avant son depart ; null sinon. */
  volley: { next: number; timer: number } | null;
  /** Secondes avant le prochain tir possible. */
  timer: number;
  /** Cible conservee tant qu'elle reste valide et a portee. */
  targetId: number | null;
}

/** Piece d'un mur V2 (2026-11-02, data/walls.ts, core/wallLine.ts) :
 *  segment interne d'une ligne A -> B, extremites et rang depuis A (le Heros
 *  construit dans cet ordre). Fige a l'apparition, sauf `door`. */
export interface WallPieceState {
  wallType: string;
  /** Ligne d'origine (identifiant de pose, stable pendant la partie). */
  lineId: number;
  /** Rang du segment depuis le point A de sa ligne. */
  index: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Porte : proprietaire, ouverte (passage pour le proprietaire et ses
   *  allies, sim/relations.ts) ou fermee ; `wantOpen` = etat demande par
   *  l'automatisme (sim/systems/doors.ts) ; `locked` (2026-11-08) :
   *  verrouillee fermee par le joueur (World.setDoorLocked) — plus
   *  d'ouverture automatique, et elle bloque aussi ses allies. Une fermeture
   *  attend qu'aucun corps n'occupe l'ouverture. Meme objet que
   *  ObstacleDef.door de l'emprise. null pour un segment. */
  door: { owner: Team; open: boolean; wantOpen: boolean; built: boolean; locked: boolean } | null;
}

/**
 * Ruee scriptee en cours (voir sim/systems/abilities.ts) — GENERIQUE, pas
 * specifique a la Charge du Cavalier : n'importe quelle future capacite de
 * type "se precipiter en ligne droite vers une cible et frapper a l'arrivee"
 * (un futur Chevalier lourd, un mini-boss...) reutilisera cette meme forme.
 * Deplacement direct fromX/fromZ -> toX/toZ sur `duration` secondes ; les
 * degats sont appliques a `targetId` des que `elapsed >= duration`, PUIS
 * l'etat est efface (dash redevient null) pour rendre la main aux systemes
 * normaux (ciblage/poursuite/attaque).
 */
export interface DashState {
  targetId: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  elapsed: number;
  duration: number;
  damage: number;
}

/**
 * Incantation en cours d'une capacite de type 'area-blast' (voir
 * data/abilities.ts, sim/systems/abilities.ts) — GENERIQUE, pas specifique
 * au Mage : toute future capacite "incante -> position verrouillee ->
 * projectile -> degats de zone" (catapulte, mini-boss...) reutilise cette
 * meme forme. `targetX`/`targetZ` sont VERROUILLES au declenchement et ne
 * bougent plus jamais pendant l'incantation, meme si les cibles a l'origine
 * du choix de zone continuent de se deplacer — mecanique centrale de
 * l'unite (voir CLAUDE.md, "la position est verrouillee au debut de
 * l'incantation"). Interrompue SANS projectile si l'entite meurt pendant
 * l'incantation (voir abilitySystem, `if (!e.alive) e.cast = null`) —
 * distinct du projectile lui-meme (voir World.blasts), qui lui doit au
 * contraire SURVIVRE a la mort du lanceur une fois lance.
 */
export interface CastState {
  targetX: number;
  targetZ: number;
  elapsed: number;
  duration: number;
  /** Copies depuis l'AreaBlastAbility au declenchement (pas relues depuis
   *  UnitDef a l'issue de l'incantation) : un futur changement de talent/
   *  equipement en cours de bataille ne doit jamais modifier une incantation
   *  deja engagee. */
  projectileSpeed: number;
  damage: number;
  radiusTiles: number;
  knockbackTiles?: number;
  /** Incantation de SOIN (HealAbility, Oracle) : cible verrouillee par son id
   *  (targetX/targetZ = sa position au declenchement, pour le rendu), montant
   *  et portees copies au declenchement. Absent pour la Boule de feu ; pour
   *  un soin, projectileSpeed, damage et radiusTiles valent 0. */
  heal?: { targetId: number; amount: number; endRangeTiles: number };
}

/** Bonus d'equipement d'un Heros, deja resolus (run/heroEquipment.ts) et en
 *  unites INTERNES : PV, degats et feu x HP_PER_PIP ; vitesse d'attaque en
 *  fraction (0,1 = 10 % de coups en plus) ; vitesse en cases/s ; mana et sa
 *  regeneration tels quels. La simulation ne connait pas les items. */
export interface HeroEquipmentBonus {
  maxHp: number;
  maxMana: number;
  manaRegen: number;
  /** Degats PHYSIQUES (attaque de base, Tourbillon qui la fige). */
  damage: number;
  /** Degats MAGIQUES (2026-11-05, DamageType) : sorts offensifs du Heros
   *  seulement (aucun aujourd'hui, porte pour l'avenir) ; jamais ajoutes a
   *  l'attaque de base ni au Tourbillon. */
  magicDamage: number;
  attackSpeed: number;
  moveSpeed: number;
  /** Effets declenches des items portes (2026-11-05, G47). */
  procs: readonly ResolvedWeaponProc[];
}

/** Effet declenche resolu pour la simulation (unites internes) : toutes les
 *  `every` attaques qui touchent, `repeat` degats magiques de `school`,
 *  `amount` chacun (+ bonus magique du Heros, au moment du declenchement).
 *  `key` : identite de l'effet porte (emplacement, item, rang). */
export interface ResolvedWeaponProc {
  key: string;
  every: number;
  repeat: number;
  school: DamageSchool;
  amount: number;
}

export const NO_EQUIPMENT_BONUS: Readonly<HeroEquipmentBonus> = { maxHp: 0, maxMana: 0, manaRegen: 0, damage: 0, magicDamage: 0, attackSpeed: 0, moveSpeed: 0, procs: [] };

/** Commande de la file de production temps reel (Entity.productionOrders) :
 *  une unite, l'amelioration du batiment, ou une recherche (2026-11-05 :
 *  technologie `techId`, que la simulation ne connait pas — elle ne fait
 *  que la minuter et la renvoyer terminee). `id` : attribue par
 *  World.queueProduction, sert a l'annulation. */
export type ProductionOrder =
  | { id: number; kind: 'unit'; unitId: string; remaining: number; total: number }
  | { id: number; kind: 'upgrade'; remaining: number; total: number }
  | { id: number; kind: 'research'; techId: string; remaining: number; total: number };

/** Recherche de la VILLE (2026-11-25, World.townResearch) : meme forme qu'une recherche en file de batiment, mais
 *  portee par le monde — elle n'appartient a aucun batiment. */
export type TownResearchOrder = Extract<ProductionOrder, { kind: 'research' }>;

/** Effet declenche porte par une entite (equipement du Heros aujourd'hui),
 *  avec son compteur d'attaques : avance par combatSystem a chaque attaque de
 *  base qui touche, remis a zero au seuil. Le compteur appartient a l'effet
 *  equipe : retire, il disparait (refreshHeroStats). */
export interface WeaponProcState extends ResolvedWeaponProc {
  count: number;
}

/** Reparation en cours d'une unite capable de reparer (ordre `repair`,
 *  sim/systems/hero.ts ; Heros et Villageois depuis le 2026-11-08) : PV payes
 *  (budget) et rendus ; sa fin (terminee, interrompue, cible perdue) emet
 *  `repairEnd`. */
export interface RepairJobState {
  repairId: number;
  targetId: number;
  budgetHp: number;
  restoredHp: number;
}

/** Etat propre au Heros (Entity.hero). */
/** Etat d'un Villageois : son geste de travail (rendu : outil et clip). */
export interface WorkerState {
  working: 'chop' | 'mine' | 'forage' | 'gather' | 'build' | null;
  workTimer: number;
  /** Reparation en cours (2026-11-08, memes regles que le Heros), null sinon. */
  repairJob: RepairJobState | null;
  /** Autonomie (2026-11-05, sim/systems/workers.ts) : secondes
   *  d'inactivite reelle (Garde, aucune boucle de cargo) ; au-dela de
   *  WORKER_IDLE_SECONDS le Villageois se choisit un travail. */
  idleSeconds: number;
  /** Delai avant le prochain essai apres un echec (aucune source, source
   *  injoignable) : WORKER_AUTO_RETRY_SECONDS, 0 sinon. */
  autoRetryIn: number;
  /** Source choisie seul (null : travail manuel ou aucun) et si elle a
   *  reellement donne une unite (sinon : source evitee a l'essai suivant). */
  autoNodeId: number | null;
  autoWorked: boolean;
}

/** Cargo economique (data/resources.ts ResourceCargo) et boucle de travail :
 *  `returnTo` : tache de recolte a reprendre apres un depot automatique
 *  (source) ; `auto` : le depot en cours vient de la boucle (il
 *  enchaine sur d'autres points de collecte tant qu'il reste quelque chose
 *  a deposer), faux pour un depot manuel (un seul point). Tout ordre manuel
 *  remet les deux a zero (sim/orders.ts). */
export interface CargoState extends ResourceCargo {
  returnTo: { kind: 'node'; nodeId: number } | null;
  auto: boolean;
}

/** Tourbillon en cours d'un Heros (data/spells.ts, WhirlwindEffect). */
export interface WhirlwindState {
  spellId: string;
  elapsed: number;
  pulses: number;
  /** Degats d'attaque finaux du Heros au lancement (niveau, equipement). */
  snapshotAttackDamage: number;
  durationSeconds: number;
  pulseSeconds: number;
  radiusTiles: number;
  damageRatio: number;
  /** Recharge lancee a la fin de l'effet (SpellDef.cooldownSeconds). */
  cooldownSeconds: number;
}

export interface HeroState {
  /** XP totale de la run et niveau (data/hero.ts, HERO_LEVELS). */
  xp: number;
  level: number;
  /** Morts sur la run (delai de resurrection croissant). */
  deaths: number;
  /** Secondes avant la resurrection (mort), 0 sinon. */
  respawnTimer: number;
  /** Travail en cours AU CONTACT (rendu : outil et geste), null en chemin ou
   *  sans ordre de travail. `gather` : ramasse un petit tas au sol ; `forage` : cueille un buisson de baies (G64). */
  working: 'chop' | 'mine' | 'forage' | 'build' | 'gather' | null;
  /** Temps accumule vers la prochaine unite recoltee (ou le ramassage). */
  workTimer: number;
  /** Inventaire RPG (sim/inventory.ts, 2026-11-02) : equipements du sac,
   *  items equipes ; les ressources sont dans Entity.cargo. */
  inventory: HeroInventory;
  /** Reparation en cours (ordre `repair`, RepairJobState), null sinon. */
  repairJob: RepairJobState | null;
  /** Heros joue (data/heroes.ts), mana et sorts connus : parametres resolus
   *  copies a l'apparition (heroKit), jamais relus depuis data/. Le mana se
   *  regenere par pas de simulation (sim/systems/hero.ts, heroSpellSystem). */
  heroId: string;
  mana: number;
  maxMana: number;
  manaRegen: number;
  /** Rayon de vision (cases, heroKit ; 2026-11-20) : lu par sim/vision.ts et
   *  par le brouillard du rendu (visionRadiusOf). */
  visionRadius: number;
  spells: readonly SpellDef[];
  /** Incantation d'un sort en cours (Entity.cast porte le soin lui-meme) :
   *  sort, cible, mana retenu (rendu si l'incantation est annulee avant son
   *  effet) et ordre `cast` qui l'a lancee — tout autre ordre l'annule.
   *  null sinon. */
  spellCast: { spellId: string; targetId: number; manaSpent: number; order: UnitOrder } | null;
  /** Tourbillon en cours (2026-11-03, sim/systems/hero.ts) : temps ecoule,
   *  frappes deja donnees, degats d'attaque figes au lancement. null sinon. */
  whirlwind: WhirlwindState | null;
  /** Tourbillon demande pendant ce pas (sim/orders.ts, commande `cast`) :
   *  lance par heroWhirlwindSystem SANS toucher a l'ordre en cours (le
   *  deplacement continue, 2026-11-05). null sinon. */
  pendingWhirlwind: string | null;
  /** Temps de recharge restant par sort (s de simulation, 2026-11-03) ;
   *  absent ou retire = sort disponible. Court aussi pendant la mort. */
  spellCooldowns: Record<string, number>;
  /** Mana de base du Heros (kit) et bonus d'equipement resolus : `maxMana`,
   *  `manaRegen` et les stats de l'entite en sont deduits
   *  (sim/systems/hero.ts, refreshHeroStats), jamais cumules. */
  baseMaxMana: number;
  baseManaRegen: number;
  equipment: HeroEquipmentBonus;
  /** Facteur de vitesse de marche deja resolu par l'orchestration (2026-11-29, rang de l'Ecurie : 1 + 0,05 x
   *  (rang - 1) ; 1 sans bonus), fourni par World.setHeroMoveSpeedFactor : refreshHeroStats l'applique UNE fois a la
   *  vitesse du niveau et de l'equipement, jamais cumule. */
  moveSpeedFactor: number;
}

/** Chantier (Entity.construction) : avancement 0..1 et duree totale (s). */
export interface ConstructionState {
  progress: number;
  buildTime: number;
}

export interface Entity {
  id: number;
  team: Team;
  unitId: string;
  /** Niveau d'unite (data/unitLevels.ts) : entier >= 1, 1 par defaut, pose
   *  par l'orchestration a l'apparition (carte, amelioration, vague) ; copie
   *  de HeroState.level pour le Heros. Donnee de difficulte et de
   *  presentation : aucune stat n'en depend dans la simulation. Batiments :
   *  toujours 1 (leur niveau d'amelioration vit cote run). */
  level: number;

  /** Position courante dans le plan de simulation. */
  x: number;
  z: number;
  /** Position au tick precedent, utilisee par le rendu pour interpoler. */
  prevX: number;
  prevZ: number;

  hp: number;
  alive: boolean;
  /** Degats recus depuis le dernier pas, toutes sources (sim/damage.ts,
   *  applyDamageToEntity ; 2026-11-08) : l'evenement reel « touche ».
   *  Consomme et remis a zero a chaque pas par la defense locale des
   *  batiments (sim/systems/localDefense.ts), qui le lit au lieu de comparer
   *  chaque batiment a chaque ennemi. */
  damageTaken: number;

  /** Cible verrouillee. Seul targetingSystem l'ecrit ; les autres systemes se
   *  contentent de la lire. Gardee tant qu'elle est vivante et dans l'aggro,
   *  pour que deux unites se fixent jusqu'a la mort de l'une au lieu de
   *  changer d'adversaire a chaque tick. */
  targetId: number | null;
  /** Ordre manuel courant (voir sim/orders.ts). `assault` par defaut. Seules
   *  les unites vivantes du joueur peuvent en recevoir un autre. Lu par
   *  targetingSystem et movementSystem. */
  order: UnitOrder;
  /** Mesure de progression d'un ordre `move` ou `attack` (voir
   *  sim/orders.ts, orderMadeNoProgress) : secondes ecoulees dans la fenetre
   *  courante, et distance restante au debut de cette fenetre. */
  orderProgressTimer: number;
  orderProgressRef: number;
  /** Secondes avant la prochaine attaque possible. Descend sous zero pendant
   *  l'approche ; l'attaque part des le premier tick a portee. */
  attackTimer: number;
  /** Attaque de base en cours d'elan (UnitStats.attackWindup), cible
   *  verrouillee au depart ; null sinon. Voir sim/systems/combat.ts. */
  pendingAttack: { targetId: number; remaining: number } | null;

  /** Secondes restantes de contournement d'obstacle. Tant que positif,
   *  movementSystem se deplace selon (sidestepX, sidestepZ) au lieu de
   *  poursuivre normalement sa cible — pose par combatSystem quand un tir est
   *  bloque par un obstacle. */
  sidestepTimer: number;
  sidestepX: number;
  sidestepZ: number;
  /** Point de tir que l'unite est en train de rejoindre (2026-11-20, KI-87), null sinon : pose par
   *  movementSystem a chaque pas ou une unite a distance, incapable d'attaquer d'ou elle est, se rend a la
   *  case accessible la plus proche d'ou l'attaque est permise (sim/systems/movement.ts, pursueRanged).
   *  combatSystem ne tire pas dans l'obstacle pendant ce trajet (attaque gardee prete). */
  fireStand: { x: number; z: number } | null;
  /** Point de contact d'un chantier ou d'une reparation que l'unite rejoint encore (2026-11-21), null sinon :
   *  pose par movementSystem au debut de l'ordre (sim/workStand.ts, chooseWorkStand), meme deja a portee de
   *  travail. Tant qu'il est pose, l'unite n'est pas « au travail » (workGoal) et s'en approche ; arrivee a
   *  WORK_APPROACH_DONE pres, ou bloquee WORK_APPROACH_STALL s a portee (place prise par un autre
   *  constructeur, coin), il est retire et l'unite travaille la ou elle est, a portee (BUILD_REACH). */
  workApproach: { x: number; z: number } | null;
  /** Cibles automatiques ecartees (2026-11-20, KI-87) : unite a distance sans route ni point de tir vers
   *  elles. targetingSystem ne les garde ni ne les reprend comme « ennemi le plus proche » tant que leur
   *  delai court (RANGED_TARGET_RETRY_SECONDS), puis les reconsidere ; une cible revenue a distance d'arret
   *  (portee d'attaque, portee de la Boule de feu) n'est plus ecartee. Au plus UNREACHABLE_TARGETS_MAX
   *  entrees, la plus ancienne sort. Jamais lue pour une attaque ciblee par le joueur. */
  unreachableTargets: { id: number; timer: number }[];

  /** Coin d'obstacle vise pour contourner pendant la MARCHE NEUTRE (pas de
   *  cible verrouillee, null = chemin direct) — evitement reactif local,
   *  voir movement.ts findSteeringPoint. Reste fixe tant qu'il n'est pas
   *  atteint et que le chemin direct reste bloque, meme si un autre coin
   *  deviendrait legerement meilleur entre-temps — sans cette memoire,
   *  l'unite hesite entre deux coins d'un tick a l'autre et tremble sur
   *  place au lieu d'avancer. Pour la poursuite d'une cible VERROUILLEE,
   *  voir `path` ci-dessous a la place (pathfinding en grille, 2026-08-10). */
  steerX: number | null;
  steerZ: number | null;

  /** Chemin en cases calcule par pathfinding (sim/pathfinding.ts) — liste de
   *  points MONDE (centres de case), le prochain pas etant toujours
   *  l'element 0. null = pas de chemin en cours. Sert a DEUX usages
   *  distincts qui ne se chevauchent jamais (une entite n'a qu'un seul
   *  targetId a la fois, donc n'est jamais dans les deux etats en meme
   *  temps) :
   *    - poursuite d'une cible VERROUILLEE quand le trajet direct est
   *      bloque (2026-08-10, voir CLAUDE.md "vrai pathfinding" — l'evitement
   *      reactif coin-par-coin butait sur les bosquets denses) ;
   *    - repli de la MARCHE NEUTRE quand l'evitement reactif local ne
   *      progresse plus depuis NEUTRAL_STUCK_CHECK_DURATION (2026-08-16,
   *      voir movement.ts pursueNeutralWithPathfinding — grandes cartes,
   *      murailles dont l'unique ouverture est loin sur le cote). */
  path: { x: number; z: number }[] | null;
  /** Case du but au moment ou `path` a ete calcule — sert a detecter qu'il
   *  faut recalculer. Pour la poursuite, c'est la case de la cible (qui peut
   *  bouger) ; pour le repli de marche neutre, c'est une case FIXE (choisie
   *  une fois au declenchement), donc jamais consideree perimee tant que le
   *  chemin n'est pas epuise. */
  pathGoalTileX: number | null;
  pathGoalTileZ: number | null;
  /** Route provisoire (2026-11-19, KI-82) : destination de l'ordre de deplacement que `order` vient de
   *  remplacer, quand la nouvelle est dans la meme direction (sim/orders.ts). L'unite continue vers elle
   *  (ancien `path` garde, ou ligne droite degagee) jusqu'a la recherche du nouveau trajet, au lieu de
   *  s'arreter. Liee a l'objet `order` : sans effet pour tout autre ordre. null : aucune. */
  routeCarry: { order: UnitOrder; x: number; z: number } | null;

  /** Position de reference et chrono pour detecter un blocage prolonge :
   *  une unite qui essaie d'avancer sans progres significatif depuis
   *  STUCK_DURATION (typiquement des allies qui se genent mutuellement en
   *  visant des cibles differentes). */
  stuckCheckX: number;
  stuckCheckZ: number;
  stuckTimer: number;

  /** Distance de reference a la cible et chrono pour detecter un blocage "en
   *  orbite" : une unite peut tres bien bouger en continu (donc jamais vue
   *  par stuckTimer, qui ne regarde que la position) sans jamais se
   *  rapprocher de sa cible — typiquement deux unites qui contournent le meme
   *  obstacle chacune de son cote, poursuivant chacune une cible elle-meme en
   *  mouvement, et qui finissent par tourner indefiniment en cercle autour de
   *  l'obstacle sans jamais se rattraper. Fenetre volontairement plus longue
   *  que STUCK_DURATION : un detour legitime peut temporairement eloigner de
   *  la cible sur une courte duree sans que ce soit un vrai blocage. */
  orbitCheckDist: number;
  orbitTimer: number;
  /** Cible a laquelle se rapporte orbitCheckDist. Une autre cible (premiere
   *  acquisition, changement, Provocation) ou null (l'unite ne poursuivait
   *  plus) : la mesure repart de la distance actuelle au lieu de comparer
   *  une reference perimee, qui declenchait un faux degagement. */
  orbitCheckTargetId: number | null;

  /** Manoeuvre de degagement en deux temps (grand pas en arriere puis pas de
   *  cote vers la zone la moins encombree) declenchee par un blocage detecte.
   *  unstickTimer decompte depuis UNSTICK_DURATION ; la premiere moitie du
   *  temps est la phase recul, la seconde la phase cote (unstickSideX/Z,
   *  choisie une fois au declenchement). */
  unstickTimer: number;
  unstickSideX: number;
  unstickSideZ: number;

  /** Copie des stats de base. Plus tard, c'est ici qu'atterriront les stats
   *  calculees par le pipeline base -> talents -> achats -> buffs. */
  stats: UnitStats;

  /** Cooldowns restants par TYPE de capacite (voir data/abilities.ts) —
   *  generique : n'importe quelle unite avec des `abilities` en a une entree
   *  par type possede, jamais un champ special par capacite. 0 ou absent =
   *  prete. */
  abilityCooldowns: Partial<Record<AbilityDef['type'], number>>;
  /** Ruee en cours (Charge...), ou null si aucune. Voir DashState. */
  dash: DashState | null;
  /** Incantation en cours (Boule de feu...), ou null si aucune. Voir
   *  CastState. Le PROJECTILE resultant n'est PAS stocke ici une fois lance
   *  (voir World.blasts) : il doit survivre a la mort de cette entite. */
  cast: CastState | null;
  /** Effets declenches par ses attaques (equipement du Heros), null sinon. */
  onHit: WeaponProcState[] | null;
  /** Garde d'un camp neutre (sim/systems/camps.ts) : son camp, son poste,
   *  `returning` (il y rentre, adversaires ignores), `lastHp` (PV au pas
   *  precedent : un garde blesse alerte son camp), `calm` (camp au calme :
   *  jamais cible automatiquement par l'adversaire, seulement sur ordre
   *  d'attaque). null sinon. */
  campGuard: { campId: number; postX: number; postZ: number; returning: boolean; lastHp: number; calm: boolean } | null;
  /** Zone de chasse (posee par campSystem) : l'unite ne cible que des
   *  adversaires DANS ce disque — n'importe ou dedans, a la place de son
   *  aggroRange — et lache une cible qui en sort. null : ciblage normal. */
  huntZone: { x: number; z: number; radius: number } | null;
  /** Table de butin tiree a la mort (data/loot.ts), une seule fois. */
  lootTableId: string | null;
  /** Ennemi dont le butin reste a lacher a sa mort (une fois). */
  lootPending: boolean;
  /** Point de ralliement d'un batiment producteur (2026-11-02) : chaque
   *  unite produite sort devant lui puis y marche. null : aucun. */
  rally: RallyPoint | null;
  /** Objet neutre destructible (baril : type de BUILDINGS), null sinon :
   *  jamais cible automatiquement, ni XP ni prime ; aucun butin a sa
   *  destruction (2026-11-23, G70). */
  destructible: string | null;

  /** Statut ROOT/MOVEMENT LOCK generique (2026-08-14) : secondes RESTANTES
   *  avant expiration, 0 = pas immobilise. Decompte dans movementSystem,
   *  comme sidestepTimer/unstickTimer. Gate UNIQUEMENT le mouvement
   *  volontaire (marche neutre, poursuite, degagement, declenchement d'une
   *  nouvelle Charge) — jamais le combat (combatSystem est entierement
   *  independant du mouvement) ni les capacites qui ne demandent aucun
   *  deplacement (Boule de feu du Mage) : une unite rootee peut donc
   *  continuer d'attaquer une cible deja a portee, subir des degats et
   *  mourir normalement. Generique (pieges, gel, mini-boss, sorts...) ;
   *  aucune source ne le pose depuis le retrait de la Nova de glace
   *  (2026-11-04), le mecanisme reste pret pour un futur sort. */
  rootTimer: number;
  /** ETOURDISSEMENT (2026-12-01, carreau de la Baliste « tir brutal ») : secondes restantes pendant lesquelles l'unite
   *  ne bouge pas, n'attaque pas (un elan en cours est perdu) et ne lance aucune capacite. Decompte par
   *  movementSystem ; pose par sim/playerArrow.ts (duree resolue par l'orchestration, ArrowShotSpec.stunSeconds). */
  stunTimer: number;

  /** Bonus de degats AJOUTE au `damage` d'une capacite generique (voir
   *  sim/systems/abilities.ts, AreaBlastAbility/ChargeAbility) au moment de
   *  son declenchement — 0 par defaut, TOUJOURS 0 pour les ennemis (voir
   *  World.spawn). Pipeline "base -> talents -> achats -> buffs" (voir
   *  `stats` ci-dessus) applique aux capacites : la sim ne sait pas D'OU
   *  vient ce nombre (boutique d'amelioration permanente du joueur, voir
   *  run/playerUnitStats.ts, 2026-08-13 — le Mage l'utilise pour sa
   *  Boule de feu), elle l'ajoute juste. */
  abilityDamageBonus: number;

  /** Statut TAUNT (Provocation, Sentinelle — 2026-08-14, voir
   *  data/abilities.ts, TauntAbility) : secondes RESTANTES avant expiration,
   *  0 = pas provoque. `tauntSourceId` = l'id de la Sentinelle qui a le
   *  DERNIER provoque cette unite — un nouveau Taunt REMPLACE toujours
   *  l'ancien ("dernier Taunt valide = priorite actuelle", pas de systeme de
   *  menace). Decompte et applique par targetingSystem, PRIORITAIRE sur le
   *  ciblage normal tant que la source est vivante et le timer > 0 —
   *  n'affecte JAMAIS directement le mouvement (voir rootTimer : une unite
   *  provoquee ET rootee change bien de cible mais reste immobile, les deux
   *  systemes sont independants). Abandonne immediatement (retour au
   *  ciblage normal) si la source meurt. */
  tauntTimer: number;
  tauntSourceId: number | null;

  /** Pieux defensifs (2026-11-24, G72, sim/systems/wallSpikes.ts) : secondes restantes avant que cette unite puisse
   *  de nouveau etre blessee par les pieux d'un mur. Decompte a chaque pas, dans la zone des pieux ou non. */
  spikeCooldown: number;

  /** Reserve de bouclier temporaire (Provocation, Sentinelle) — absorbe les
   *  degats AVANT hp, voir sim/damage.ts, applyDamageToEntity. Echelle
   *  INTERNE (x10) comme hp/maxHp. Systeme GENERIQUE, pas exclusif a la
   *  Sentinelle (pourra servir plus tard a un sort de protection, un
   *  Paladin, un objet...). `shieldTimer` : secondes RESTANTES avant
   *  expiration — retombe a 0 (shield remis a 0 avec) meme si tout n'a pas
   *  ete consomme par des degats (voir sim/systems/abilities.ts). Un
   *  NOUVEAU Taunt REMPLACE (jamais n'additionne) le shield existant plutot
   *  que de cumuler plusieurs sources — architecture volontairement simple
   *  pour cette V1 (cooldown 12s > duree 10s, aucun chevauchement reel en
   *  pratique). */
  shield: number;
  shieldTimer: number;

  /** Bonus AJOUTE au bouclier gagne PAR ENNEMI PROVOQUE (voir
   *  TauntAbility.baseShieldPerTarget) — meme pipeline "base -> talents ->
   *  achats -> buffs" que abilityDamageBonus ci-dessus, TOUJOURS 0 pour un
   *  ennemi (voir World.spawn). Echelle interne (x10). */
  tauntShieldBonus: number;

  /** Reference de progres pour le repli pathfinding de la MARCHE NEUTRE
   *  (2026-08-16, voir movement.ts pursueNeutralWithPathfinding) : position Z
   *  au debut de la fenetre de mesure courante, et chrono associe. Non
   *  utilise du tout tant qu'une cible est verrouillee ou qu'un chemin de
   *  repli est deja actif (voir `path` ci-dessus) — reinitialise a chaque
   *  fois qu'un progres suffisant est constate, comme orbitCheckDist/orbitTimer. */
  neutralProgressZ: number;
  neutralStuckTimer: number;

  /** Heros (data/hero.ts, sim/systems/hero.ts) : progression, mort et
   *  resurrection, travail (recolte, construction). null pour toute autre
   *  entite. */
  hero: HeroState | null;
  /** Villageois (2026-11-03) : unite economique (sim/systems/cargo.ts).
   *  null pour toute autre entite. */
  worker: WorkerState | null;
  /** Cargo economique (2026-11-03, sim/systems/cargo.ts) : bois, pierre, or
   *  extrait transportes jusqu'au point de collecte ; Heros et Villageois.
   *  null pour les autres. Jamais dans l'inventaire RPG. */
  cargo: CargoState | null;
  /** Chantier : batiment pose mais pas encore construit (ni production, ni
   *  tir, ni porte, ne compte pas pour la defaite), construit par le Heros.
   *  null : batiment construit (et toute unite). */
  construction: ConstructionState | null;

  /** Vrai pour un BATIMENT gameplay (Mine, Baliste — 2026-08-16, voir
   *  data/buildings.ts, World.spawnBuilding), jamais pour une unite. Capacite
   *  GENERIQUE et explicite plutot que des verifications eparpillees
   *  ("if entity.isBuilding then velocity=0" dans movementSystem, etc.) :
   *  un seul filtre au sommet de movementSystem (marche neutre, poursuite,
   *  separation, collision, confinement au plateau — un batiment ne
   *  participe a AUCUNE de ces etapes) suffit a rendre un batiment
   *  entierement immobile, sans toucher targetingSystem/combatSystem/
   *  deathSystem qui restent, eux, entierement generiques (un batiment est
   *  cible et endommage exactement comme une unite). */
  isBuilding: boolean;
  /** Compte comme un combattant dont la survie maintient sa faction "en vie"
   *  pour la condition de victoire/defaite (voir World.countCombatants,
   *  run/runState.ts applyBattleOutcome) — TOUJOURS vrai pour une unite
   *  normale (voir World.spawn), configurable par BuildingDef pour un
   *  batiment (voir data/buildings.ts). Remplace tout `if (unitId ===
   *  'mine')` disperse par une propriete generique lue une seule fois. */
  countsForDefeat: boolean;
  /** L'obstacle de collision injecte dans World.obstacles pour CE batiment
   *  (voir World.spawnBuilding) — `null` pour toute unite normale ou tout
   *  batiment sans footprint. 2026-08-16, bug remonte par Antoine : "les
   *  unites adverses n'arrivent pas a attaquer les batiments du joueur" —
   *  un batiment avec footprint bloque sa PROPRE ligne de tir vers
   *  lui-meme (le segment attaquant->cible se termine au CENTRE de la
   *  cible, qui se trouve toujours a l'interieur de son propre rectangle de
   *  collision), donc findBlockingObstacle(..., obstacles) le trouvait
   *  TOUJOURS "bloque" — jamais un vrai hit, seulement des tentatives
   *  'blocked' en boucle. Reference PARTAGEE avec l'entree poussee dans
   *  World.obstacles (meme objet, jamais une copie) pour permettre aux 3
   *  appelants de findBlockingObstacle (combatSystem, la poursuite en
   *  pathfinding, la trajectoire de Charge) d'exclure explicitement CETTE
   *  entree precise par egalite de reference lors d'un tir/une poursuite
   *  VERS ce batiment. */
  footprintObstacle: ObstacleDef | null;

  /** Unites TERMINEES par la file de production, en attente de sortie
   *  (sim/systems/buildingProduction.ts) : une unite y entre a la fin de sa
   *  duree (tickProductionOrders) et en sort des qu'une place de population
   *  et une case libre autour du batiment existent. Toujours vide a
   *  l'apparition du batiment (World.spawnBuilding ; l'ancien quota gratuit
   *  de debut de manche a ete retire le 2026-11-04). */
  productionQueue: string[];
  /** File de production TEMPS REEL (2026-11-02, remplace la commande unique
   *  du 2026-11-01) : commandes dans l'ordre des clics, seule la premiere
   *  avance. Une unite terminee rejoint productionQueue ; une amelioration
   *  ou une recherche terminee emet World.productionUpgradeEvents (le niveau
   *  ou la technologie est applique par l'orchestration). Tout batiment du
   *  joueur en a une (Baliste comprise : son amelioration). Videe a la mort
   *  du batiment. */
  productionOrders: ProductionOrder[];
  /** Vrai tant que la premiere unite terminee attend une place de population
   *  (voir buildingProductionSystem) : affiche par la fiche, jamais lu par
   *  la simulation elle-meme. */
  productionWaitingForPopulation: boolean;
  /** Vrai tant que le recrutement en tete de file est EN PAUSE faute de place de population (2026-11-30, decision
   *  d'Antoine : le compte a rebours s'arrete, reprend des qu'une place se libere ; tickProductionOrders) : affiche par
   *  la fiche. */
  productionPausedForPopulation: boolean;
  /** Production PASSIVE (2026-12-05, sim/systems/buildingProduction.ts tickPassiveProduction) : temps accumule vers
   *  l'unite gratuite suivante (secondes de jeu), rang de cette unite dans la liste du type, et pause faute de place de
   *  population (affichee par la fiche). Tout batiment en a un (sans effet si son type n'a pas de production passive) ;
   *  null pour une unite. */
  passiveProduction: { elapsed: number; next: number; paused: boolean } | null;
  /** Attaque automatique d'un batiment defensif (Tour), null pour toute
   *  autre entite. Distincte de targetId/attackTimer : le ciblage et le
   *  combat generiques des unites ne la lisent jamais. */
  buildingAttack: BuildingAttackState | null;
  /** Piece de mur V2 (segment ou porte), null pour toute autre entite. */
  wall: WallPieceState | null;
  /** Cases de vision ajoutees a un BATIMENT termine (2026-11-30, rangs de la Tour : +2 par rang a tous les batiments
   *  du camp), deja resolues (World.setBuildingVisionBonus) ; lues par visionRadiusOf. Absent : 0. */
  visionBonus?: number;
}

/** Attaque effective resolue par l'orchestration (2026-11-30, rangs de la Tour) : degats par fleche (interne x10),
 *  recharge (s) et fleches par salve. Voir World.spawnBuilding et World.applyBuildingStats. */
export interface BuildingAttackOverride {
  damage: number;
  cooldownSeconds: number;
  arrows: number;
}

/** Direction d'avance : le joueur part du bas (+z) et monte vers -z. */
export function forwardDir(team: Team): number {
  return team === 'player' ? -1 : 1;
}
