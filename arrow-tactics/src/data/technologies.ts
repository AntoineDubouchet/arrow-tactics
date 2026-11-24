import { HP_PER_PIP } from '../config/constants';
import type { ResourceKind } from '../config/resourceNodes';
import type { UnitBonus } from './unitBonus';
import { WALL_SPIKES, WALL_TYPES } from './walls';

/**
 * TECHNOLOGIES de run (2026-11-05, Pass 2) : recherches lancees depuis la
 * fiche d'un batiment (son `site`), payees a la commande (or + stock), qui
 * passent par la MEME file temps reel que les unites et les ameliorations de
 * batiment (Entity.productionOrders, commande `research`) et terminent en
 * temps reel, sans figer le jeu. Une technologie terminee est un etat de la
 * RUN (RunState.upgrades[id] = niveau, 1 = acquise), jamais d'un exemplaire
 * de batiment : deux Forges partagent la meme recherche, et reconstruire une
 * Forge detruite ne fait pas perdre une technologie acquise. Une file perdue
 * avec son batiment n'est pas remboursee (regle commune des commandes).
 *
 * Direction (docs/DESIGN_DECISIONS.md) : la Forge porte les technologies
 * militaires GLOBALES (toutes les unites militaires du joueur, presentes et
 * futures ; jamais le Heros, le Villageois, la Baliste ni les batiments) ;
 * les ameliorations propres a une unite appartiennent a son batiment
 * producteur (BuildingDef.rosterBonusPerLevel, ou une technologie dont le
 * `site` est ce producteur). Un seul palier par technologie aujourd'hui
 * (« I ») ; un palier II/III se declarerait ici comme une autre entree.
 * Valeurs PROVISOIRES.
 */
export interface TechnologyEffect {
  /** `military` : toutes les unites militaires (data/units.ts,
   *  isMilitaryUnit) ; `unit` : une seule unite. */
  target: { kind: 'military' } | { kind: 'unit'; unitId: string };
  bonus: UnitBonus;
}

export interface TechnologyDef {
  id: string;
  name: string;
  /** Batiment (data/buildings.ts) depuis lequel elle se recherche. */
  site: string;
  /** Autres batiments depuis lesquels elle se recherche aussi (2026-11-24 : palissade ET porte pour les pieux). */
  extraSites?: readonly string[];
  /** Recherche de la VILLE (2026-11-25) : globale a la partie. Lancee depuis un de ses sites, elle n'entre dans
   *  la file d'aucun batiment (World.townResearch) : elle avance seule, ne bloque aucune production, et survit a
   *  la destruction du batiment d'ou elle a ete lancee. Absent : file du site (regle commune). */
  town?: true;
  /** Niveau interne minimal du site (0 = Niv. 1, defaut). */
  requiresSiteLevel?: number;
  goldCost: number;
  resourceCost: Partial<Record<ResourceKind, number>>;
  /** Duree de recherche (secondes de simulation). */
  seconds: number;
  effects: readonly TechnologyEffect[];
  description: string;
}

export const TECHNOLOGIES: Readonly<Record<string, TechnologyDef>> = {
  forge_weapons: {
    id: 'forge_weapons',
    name: 'Armes forgées I',
    site: 'forge',
    // G45 (2026-11-05) : une technologie militaire coute au moins autant de
    // matiere qu'un batiment economique (20 or, 10 bois, 5 pierre avant).
    goldCost: 20,
    resourceCost: { wood: 20, stone: 10 },
    seconds: 30,
    effects: [{ target: { kind: 'military' }, bonus: { attackPercent: 10 } }],
    description: 'Unités militaires : +10 % dégâts',
  },
  forge_armor: {
    id: 'forge_armor',
    name: 'Armures forgées I',
    site: 'forge',
    // G45 : 20 or, 5 bois, 10 pierre avant.
    goldCost: 20,
    resourceCost: { wood: 10, stone: 20 },
    seconds: 30,
    effects: [{ target: { kind: 'military' }, bonus: { hpPercent: 10 } }],
    description: 'Unités militaires : +10 % PV max',
  },
  // Caserne : ancien niveau de Forge de l'Homme d'armes (+3 PV, +1 attaque,
  // 7 or), devenu une technologie de la Caserne, disponible a son Niv. 2
  // (celui qui debloque l'Homme d'armes) ; sans surcout de recrutement.
  barracks_training: {
    id: 'barracks_training',
    name: 'Entraînement des hommes d’armes',
    site: 'barracks',
    requiresSiteLevel: 1,
    // G45 : matiere ajoutee (7 or seul avant) ; l'or reste modeste. G64 (2026-11-22) : 40 nourriture en plus
    // (entrainement des troupes), PROVISOIRE. Les technologies de la Forge (metal) restent sans nourriture.
    goldCost: 7,
    resourceCost: { food: 40, wood: 10, stone: 5 },
    seconds: 20,
    effects: [{ target: { kind: 'unit', unitId: 'fantassin' }, bonus: { hp: 70, attack: 8 } }],
    description: 'Hommes d’armes : +70 PV, +8 dégâts',
  },
  // Pieux defensifs (2026-11-24, G72) : amelioration globale des murs, lancee depuis une palissade ou une
  // porte terminee, et portee par la VILLE depuis le 2026-11-25 (`town`) ; aucune statistique d'unite (`effects` vide) : son effet est applique par l'orchestration
  // (World.wallSpikes). Cout, duree et degats : data/walls.ts, WALL_SPIKES (PROVISOIRES).
  [WALL_SPIKES.techId]: {
    id: WALL_SPIKES.techId,
    name: WALL_SPIKES.name,
    site: Object.values(WALL_TYPES)[0]!.segmentBuildingId,
    extraSites: Object.values(WALL_TYPES).flatMap((t, i) => (i === 0 ? [t.gateBuildingId] : [t.segmentBuildingId, t.gateBuildingId])),
    town: true,
    goldCost: WALL_SPIKES.cost.gold,
    resourceCost: { wood: WALL_SPIKES.cost.wood, stone: WALL_SPIKES.cost.stone },
    seconds: WALL_SPIKES.researchSeconds,
    effects: [],
    description: `Palissades et portes : ${WALL_SPIKES.damagePerSecond / HP_PER_PIP} dégâts par seconde aux ennemis au contact, côté extérieur`,
  },
};

/** Vrai si `buildingId` est un site de recherche de la technologie. */
export function isTechnologySite(def: TechnologyDef, buildingId: string): boolean {
  return def.site === buildingId || def.extraSites?.includes(buildingId) === true;
}

export function getTechnology(id: string): TechnologyDef {
  const def = TECHNOLOGIES[id];
  if (!def) throw new Error(`Technologie inconnue : ${id}`);
  return def;
}

export function isTechnologyId(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(TECHNOLOGIES, id);
}

/** Technologies recherchees depuis le batiment `buildingId`, dans l'ordre de
 *  declaration. */
export function technologiesAt(buildingId: string): TechnologyDef[] {
  return Object.values(TECHNOLOGIES).filter((t) => isTechnologySite(t, buildingId));
}
