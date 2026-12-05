import { HP_PER_PIP } from '../config/constants';
import { getUnit } from './units';

/**
 * Heros (2026-11-01, direction « Hero RTS Survival », docs/DESIGN_DECISIONS.md
 * G1 et G4) : progression, resurrection, recolte et construction. Donnees
 * PROVISOIRES, lues par la simulation (sim/systems/hero.ts) et l'interface.
 */
export const HERO_UNIT_ID = 'hero';

/** Paliers de niveau : XP totale requise et bonus CUMULES par rapport a la
 *  fiche de base (data/units.ts). PROVISOIRE. */
export interface HeroLevel {
  level: number;
  xp: number;
  maxHpBonus: number;
  damageBonus: number;
  moveSpeedBonus: number;
}

/** Niveau maximum de la VILLE, donc de l'Hotel de ville (rang N10) et de tous les Heros, qui ont le niveau de la
 *  ville (2026-12-05, decision d'Antoine : « ce niveau est lie a l'hotel de ville qui ne peut pas aller plus que
 *  niveau 10 », Heros plafonnes avec lui). Avant : 100 (2026-11-02, « une progression quasi sans fin ») ; la courbe
 *  et les tranches de gains au-dela de 10 ci-dessous ne sont plus atteintes. L'XP continue de s'accumuler sans
 *  effet (encart « N XP (niveau max) »). PROVISOIRE. */
export const HERO_MAX_LEVEL = 10;

/** XP pour passer du niveau `level` au suivant (2026-11-02, demande
 *  d'Antoine) : jusqu'au niveau 10, 50 XP de plus a chaque niveau (50, 100,
 *  150 ... 450 ; les seuils des niveaux 2 et 3, 50 et 150 XP, sont inchanges) ;
 *  au-dela, 100 XP de plus a chaque niveau (10 -> 11 : 550, 20 -> 21 : 1 550,
 *  50 -> 51 : 4 550). Niveau 10 a 2 250 XP au total, 20 a 12 250, 50 a
 *  102 250, 100 a 452 250. PROVISOIRE. */
export function heroXpToNextLevel(level: number): number {
  return level < 10 ? 50 * level : 450 + 100 * (level - 9);
}

/** Gain de PV max et de degats PAR NIVEAU, par tranche (2026-11-02, demande
 *  d'Antoine), en valeurs internes (points affiches x HP_PER_PIP). Grille G65
 *  (PV x24, degats x8, arrondis) : niveaux 2 a 10, +180 PV et +5 degats
 *  (+7,5 et +0,6 avant) ; 11 a 25, +100 et +2,5 (+4 et +0,3) ; 26 a 50, +50 et
 *  +1,2 (+2 et +0,15) ; 51 a 100, +25 et +0,6 (+1 et +0,08). Seule source de
 *  ces gains. PROVISOIRE. */
const HERO_LEVEL_GAINS: readonly { upTo: number; hp: number; damage: number }[] = [
  { upTo: 10, hp: 180 * HP_PER_PIP, damage: 5 * HP_PER_PIP },
  { upTo: 25, hp: 100 * HP_PER_PIP, damage: 2.5 * HP_PER_PIP },
  { upTo: 50, hp: 50 * HP_PER_PIP, damage: 1.2 * HP_PER_PIP },
  { upTo: 100, hp: 25 * HP_PER_PIP, damage: 0.6 * HP_PER_PIP },
];
/** Vitesse : +0,24 aux niveaux 2 et 3 seulement (bonus augmentes de 60 %
 *  avec la vitesse de base le 2026-11-02), puis plus rien : un Heros plus
 *  rapide a chaque niveau deviendrait incontrolable. PROVISOIRE. */
const HERO_SPEED_PER_LEVEL = 0.24;
const HERO_SPEED_LEVELS = 2;

/** Bonus CUMULES du niveau `level` (niveau 1 : aucun), tranche par tranche. */
export function heroLevelBonus(level: number): { maxHpBonus: number; damageBonus: number; moveSpeedBonus: number } {
  let hp = 0;
  let damage = 0;
  let previous = 1;
  for (const gain of HERO_LEVEL_GAINS) {
    const levels = Math.max(0, Math.min(level, gain.upTo) - previous);
    hp += levels * gain.hp;
    damage += levels * gain.damage;
    previous = gain.upTo;
  }
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return { maxHpBonus: round(hp), damageBonus: round(damage), moveSpeedBonus: HERO_SPEED_PER_LEVEL * Math.min(level - 1, HERO_SPEED_LEVELS) };
}

export const HERO_LEVELS: readonly HeroLevel[] = (() => {
  const levels: HeroLevel[] = [];
  let xp = 0;
  for (let level = 1; level <= HERO_MAX_LEVEL; level++) {
    if (level > 1) xp += heroXpToNextLevel(level - 1);
    levels.push({ level, xp, ...heroLevelBonus(level) });
  }
  return levels;
})();

/** Niveau atteint avec `xp` points. */
export function heroLevelForXp(xp: number): HeroLevel {
  let current = HERO_LEVELS[0]!;
  for (const l of HERO_LEVELS) if (xp >= l.xp) current = l;
  return current;
}

/** Stats du Heros au niveau `level` : fiche de base + bonus cumules. */
export function heroStatsForLevel(level: number): { maxHp: number; damage: number; moveSpeed: number; attackCooldown: number } {
  const base = getUnit(HERO_UNIT_ID).stats;
  const l = HERO_LEVELS.find((h) => h.level === level) ?? HERO_LEVELS[0]!;
  return { maxHp: base.maxHp + l.maxHpBonus, damage: base.damage + l.damageBonus, moveSpeed: base.moveSpeed + l.moveSpeedBonus, attackCooldown: base.attackCooldown };
}

/** Experience de la VILLE (2026-11-21, G63, demande d'Antoine) : elle appartient a la ville pour la
 *  partie, plus a un Heros (sim/town.ts). Toute unite ennemie (vagues, camps neutres) qui meurt lui
 *  rapporte heroXpForKill une seule fois, qui que soit son tueur (armee, Baliste, Heros) et quel que
 *  soit le nombre de Heros ; la courbe (HERO_LEVELS) donne le niveau de la ville, que tous les Heros
 *  partagent (gains de niveau ci-dessus). Avant : XP de chaque Heros vivant a 12 cases au plus de la
 *  mort (HERO_XP_RANGE, retire). Pas d'XP de construction ni de recolte. */

/** XP maximale d'une seule mort (2026-11-01, demande d'Antoine) : un
 *  Ravageur (100) ne fait plus sauter toute la premiere progression. */
export const HERO_XP_PER_KILL_MAX = 30;

/** XP de la ville au DEPOT (2026-11-30, demande d'Antoine) : 1 XP par tranche de TOWN_XP_DEPOSIT_UNITS unites de
 *  ressource deposees par un Villageois du joueur (quantite portee, avant les bonus de depot ; toutes ressources ;
 *  le reste est garde d'un depot a l'autre ; jamais le Heros). PROVISOIRE. */
export const TOWN_XP_DEPOSIT_UNITS = 10;

/** XP rapportee par une unite tuee : 4 par piece d'or de son cout, de 4 a
 *  HERO_XP_PER_KILL_MAX. Homme d'armes 8, Archer 12, Mage 30. PROVISOIRE. */
export function heroXpForKill(unitId: string): number {
  return Math.min(HERO_XP_PER_KILL_MAX, Math.max(4, Math.round(getUnit(unitId).cost * 4)));
}

/** Delais de resurrection (s), par mort sur la run : 15, 30, 60, puis 90 au
 *  plus (choix d'Antoine). Le Heros revient a la Baliste ; si elle est
 *  detruite, il ne revient pas (et la bataille est perdue). */
export const HERO_RESPAWN_DELAYS: readonly number[] = [15, 30, 60, 90];
export function heroRespawnDelay(deaths: number): number {
  return HERO_RESPAWN_DELAYS[Math.min(Math.max(deaths, 1), HERO_RESPAWN_DELAYS.length) - 1]!;
}

/** Ressources recoltables : bois (arbres) et pierre (rochers), voir
 *  config/resourceNodes.ts. */
export type { ResourceKind } from '../config/resourceNodes';

/** Recolte au contact d'un arbre ou d'un rocher (portee : rayon du Heros +
 *  HARVEST_REACH) : une unite toutes les HARVEST_NODE_KINDS[r].seconds
 *  (data/resources.ts, par ressource depuis le 2026-11-05 ; 1,5 s pour tout
 *  avant), mise dans le cargo. Le Heros recolte HERO_HARVEST_FACTOR fois
 *  plus lentement qu'un Villageois (2026-11-05, decision d'Antoine : il
 *  aide, les Villageois restent la vraie economie ; ses stats de combat ne
 *  bougent pas). PROVISOIRE. */
export const HERO_HARVEST_FACTOR = 1.25;
export const HARVEST_REACH = 0.7;
/** Portee de travail du VILLAGEOIS (2026-11-05, decision d'Antoine : il doit
 *  etre visuellement au contact du bord de la ressource) : distance du bord
 *  de son corps (rayon) au bord geometrique de la source (cases bloquees de
 *  l'arbre ou du gisement). Le Heros garde HARVEST_REACH. PROVISOIRE. */
export const WORKER_HARVEST_REACH = 0.3;
/** Point d'approche d'une source bloquante (arbre, gisement) : l'unite vise
 *  une position au milieu d'une case libre contre un COTE de la source, le
 *  bord de son corps a cette distance du bord geometrique (< portees
 *  ci-dessus : elle s'arrete au contact sans jamais viser le coin ni le
 *  centre bloque, aucune oscillation). 2026-11-05. PROVISOIRE. */
export const HARVEST_STAND_GAP = 0.15;
/** Emplacement de travail reserve (2026-11-06, G50, valeurs PROVISOIRES) :
 *  distance a la source ou l'unite reserve le sien ; distance a l'emplacement pour
 *  travailler. */
export const HARVEST_RESERVE_RANGE = 6;
export const HARVEST_STAND_REACH = 0.2;
/** Ordre manuel sur une source sans place (2026-11-06, decision d'Antoine) : une
 *  autre source du meme type, a cette distance de la source visee, et a cette distance
 *  a pied de l'unite (cases orthogonales : un arbre juste derriere la palissade reste
 *  trop loin). Sinon, l'ordre s'arrete : « Aucun emplacement de travail disponible ».
 *  PROVISOIRE. */
export const HARVEST_REDIRECT_RANGE = 8;
export const HARVEST_REDIRECT_MAX_WALK = 16;

/** Construction : portee de travail du Heros autour de l'emprise d'un
 *  chantier, et PV d'un chantier a sa pose (fraction des PV max ; le reste
 *  vient avec l'avancement). PROVISOIRE. */
export const BUILD_REACH = 0.8;
/** Batiment a cour (2026-11-28, G85, forum de l'Hotel de ville) : portee du depot autour du point de depot de la
 *  cour (en plus du rayon du corps). Tres courte : le porteur va jusqu'au point, dans la cour, avant de deposer.
 *  PROVISOIRE. */
export const COURT_DEPOT_REACH = 0.1;
export const CONSTRUCTION_START_HP_FRACTION = 0.25;
/** Approche du point de contact d'un chantier ou d'une reparation (2026-11-21, demande d'Antoine : les coups
 *  de marteau frappaient le vide, l'unite s'arretant des BUILD_REACH, ~0,8 case du bord) : l'unite rejoint
 *  le point de travail choisi contre l'emprise (sim/workStand.ts, 0,1 case du bord) avant de travailler ;
 *  arrivee a WORK_APPROACH_DONE pres ; a portee mais sans progres de WORK_APPROACH_PROGRESS pendant
 *  WORK_APPROACH_STALL s (place prise, coin), elle travaille la ou elle est, comme avant. BUILD_REACH reste
 *  la portee de travail. PROVISOIRE. */
export const WORK_APPROACH_DONE = 0.1;
export const WORK_APPROACH_STALL = 0.5;
export const WORK_APPROACH_PROGRESS = 0.01;
/** Point de contact que le corps ne rejoint pas (coin, passage plus etroit qu'annonce) : a moins de
 *  WORK_STAND_NEAR cases de lui, hors de portee de travail, sans progres pendant WORK_STAND_FAIL s, il est
 *  ecarte et un autre est choisi aussitot (avant : le watchdog general, ~10 s et une recherche A* toutes les
 *  0,3 s). PROVISOIRE. */
export const WORK_STAND_NEAR = 3;
export const WORK_STAND_FAIL = 1;
/** Le constructeur (Heros ou Villageois) qui termine un chantier enchaine sur
 *  le chantier allie inacheve et atteignable le plus proche dans ce rayon
 *  (cases, 2026-11-06, G48 ; 3 avant) ; une ligne de mur V2 passe d'abord au
 *  segment suivant de la meme ligne (sim/systems/hero.ts). PROVISOIRE. */
export const AUTO_CONSTRUCT_RANGE = 12;

/** Transport (2026-11-03) : capacite du cargo dans data/resources.ts
 *  (CARGO_CAPACITY) ; le stock de la run n'augmente qu'au depot
 *  (BuildingDef.dropOff : la Baliste). Ramasser un item au sol prend
 *  PICKUP_SECONDS au contact (rayon + PICKUP_REACH) ; le depot se fait au
 *  contact de l'emprise (BUILD_REACH). PROVISOIRE. */
/** Depot (2026-11-04, demande d'Antoine) : INSTANTANE au contact du point de
 *  collecte (l'ancienne temporisation d'une unite toutes les 0,5 s est
 *  supprimee). */
export const PICKUP_SECONDS = 0.6;
/** Portee de contact du ramassage d'un item au sol (ordre pickupItem,
 *  PICKUP_SECONDS). (Tas de bois, de pierre et d'or : retires le 2026-11-23,
 *  G69 et G70.) */
export const PICKUP_REACH = 0.5;

/** Villageois autonome (2026-11-05, decision d'Antoine, sim/systems/workers.ts) :
 *  inactif (Garde, aucune boucle de cargo) plus de WORKER_IDLE_SECONDS, il
 *  choisit seul une source a recolter, de la ressource la moins travaillee
 *  par les autres Villageois ; apres un echec (aucune source, source
 *  injoignable sans rien recolter), nouvel essai apres
 *  WORKER_AUTO_RETRY_SECONDS seulement. PROVISOIRE. */
export const WORKER_IDLE_SECONDS = 1;
export const WORKER_AUTO_RETRY_SECONDS = 5;
/** Inventaire RPG du Heros (2026-11-02) : cases du sac (equipements, butin ;
 *  jamais une ressource economique, qui va dans le cargo). PROVISOIRE. */
export const HERO_INVENTORY_SLOTS = 20;
/** Ouverture d'un coffre (2026-11-02) : duree au contact (barre d'action),
 *  portee de contact. PROVISOIRE. */
export const CHEST_OPEN_SECONDS = 1;
export const CHEST_REACH = 0.7;
/** Reparation d'un batiment par le Heros (2026-11-02) : secondes pour
 *  rendre 100 % des PV max (proportionnel aux PV manquants). PROVISOIRE. */
export const REPAIR_FULL_SECONDS = 10;
