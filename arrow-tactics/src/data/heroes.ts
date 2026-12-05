import { HERO_UNIT_ID } from './hero';
import { getSpell, type SpellDef, type SpellId } from './spells';
import type { EquipmentDef } from './equipment';
import { VISION_RADIUS } from './vision';

/**
 * Heros jouables (2026-11-02) : donnees pures. Un seul aujourd'hui, le Paladin
 * (le Heros existant). Chaque entree decrit ce qui distinguera les futurs
 * heros : unite de simulation (stats de base, niveaux de data/hero.ts), modele
 * et portrait, mana, sorts, equipement de depart. Valeurs PROVISOIRES.
 * Depuis le 2026-11-21 (G63, demande d'Antoine) : plus d'ecran de choix avant
 * la Survie ; un Heros se recrute a l'Auberge (son unite `unitId` dans la file
 * du batiment, heroForUnit), au niveau de la ville ; plusieurs a la fois
 * jusqu'au 2026-12-05, un seul depuis (MAX_HEROES).
 */

/** Heros du joueur au plus (2026-12-05, decision d'Antoine : « on va limiter le nombre de heros a un » ; plusieurs
 *  Paladins permis avant, G63). Comptent : chaque Heros du camp, debout ou a terre (il reviendra), et chaque Heros en
 *  file d'une Auberge, quelle qu'elle soit (run/productionOrders.ts, heroLimitReason). L'outil de test
 *  `arrowHeroes.create` et les Heros places dans un scenario de l'editeur n'y sont pas soumis. */
export const MAX_HEROES = 1;
export interface HeroManaDef {
  max: number;
  initial: number;
  /** Mana rendu par seconde de simulation (fige en pause). */
  regenPerSecond: number;
}

export interface HeroDef {
  id: string;
  name: string;
  /** Une ou deux phrases, ecran de choix. */
  description: string;
  /** Unite de simulation (data/units.ts) : stats de base et progression. */
  unitId: string;
  /** Modele Toon RTS (render/toonUnitRig.ts) et teinte du portrait, en
   *  identifiants simples : la couche donnees ne depend pas du rendu. */
  model: { kind: string; palette: string };
  mana: HeroManaDef;
  /** Rayon de vision (cases) : vision gameplay (sim/vision.ts) et brouillard
   *  du rendu. Absent : VISION_RADIUS.hero (data/vision.ts). */
  visionRadiusTiles?: number;
  spells: readonly SpellId[];
  /** Objets de depart (data/items.ts), aucun pour l'instant. */
  startingEquipment: readonly string[];
}

export const HEROES: readonly HeroDef[] = [
  {
    id: 'paladin',
    name: 'Paladin',
    description: 'Combattant robuste au marteau, il récolte, construit et soigne ses alliés.',
    unitId: HERO_UNIT_ID,
    model: { kind: 'hero', palette: 'blue' },
    // Niveau 1 : 20 (2026-11-02, demande d'Antoine ; 100 avant). Les niveaux
    // suivants ne changent pas encore le mana (decision ouverte).
    mana: { max: 20, initial: 20, regenPerSecond: 2 },
    // Vision (2026-11-20, demande d'Antoine) : rayon de 9 cases x 1,30 = 11,7 ; puis (2026-11-21) vision des
    // unites mobiles x 1,40 : 11,7 x 1,40 = 16,38, valeur exacte, sans arrondi. Portees d'attaque, de sorts et
    // d'aggro inchangees.
    visionRadiusTiles: 16.38,
    // Tourbillon (2026-11-03) : deuxieme case de la barre des sorts.
    spells: ['heal', 'whirlwind'],
    startingEquipment: [],
  },
];

/** Le Heros `heroId` peut-il porter cet item ? (2026-11-05, G47) Seule regle
 *  de portabilite : auto-equipement, equipement manuel, mention de la
 *  recompense. Sans restriction sur l'item : tous les Heros. */
export function canHeroEquipItem(heroId: string, item: Pick<EquipmentDef, 'allowedHeroes'>): boolean {
  return !item.allowedHeroes || item.allowedHeroes.includes(heroId);
}

export const DEFAULT_HERO_ID = 'paladin';

export function getHero(id: string): HeroDef {
  return HEROES.find((h) => h.id === id) ?? HEROES[0]!;
}

/** Heros recrute quand la file d'un batiment produit l'unite `unitId` (premier Heros de cette unite :
 *  le Paladin pour `hero`), null pour une unite ordinaire. */
export function heroForUnit(unitId: string): HeroDef | null {
  return HEROES.find((h) => h.unitId === unitId) ?? null;
}

/** Parametres resolus copies sur le Heros a son apparition (World.spawnHero) :
 *  la simulation ne relit jamais HEROES ni SPELLS. */
export interface HeroKit {
  heroId: string;
  maxMana: number;
  manaRegen: number;
  /** Rayon de vision (cases), resolu (HeroDef.visionRadiusTiles). */
  visionRadius: number;
  spells: readonly SpellDef[];
}

export function heroKit(id: string): HeroKit {
  const def = getHero(id);
  return { heroId: def.id, maxMana: def.mana.max, manaRegen: def.mana.regenPerSecond, visionRadius: def.visionRadiusTiles ?? VISION_RADIUS.hero, spells: def.spells.map(getSpell) };
}
