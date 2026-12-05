import { HP_PER_PIP, PLAYER_ARROW_RANGE } from '../config/constants';
import { findAbility } from '../data/abilities';
import { buildingUpgradeScope, getBuilding, type BuildingAttackConfig } from '../data/buildings';
import { producibleUnits } from '../data/production';
import { getUnit, unitPluralName, UNITS, type UnitStats } from '../data/units';
import { describeUnitBonus } from '../data/unitBonus';
import { BUILDING_UPGRADE_SECONDS } from '../data/production';
import type { Entity, Team } from '../sim/entity';
import {
  BALLISTA_STATUS_LABELS,
  effectivePlayerArrowCooldown,
  effectivePlayerArrowDamage,
  effectivePlayerArrowStun,
  formatBallistaCooldownSeconds,
  type BallistaFireMode,
  type BallistaStatus,
} from './ballistaStats';
import { buildingRankHpFactor, effectiveBuildingAttack, effectiveBuildingAttackRange, effectiveBuildingMaxHp } from './buildingUpgradeEffects';
import { buildingAttackReach } from '../sim/systems/buildingAttack';
import type { PassiveProductionSpec } from '../sim/systems/buildingProduction';
import { buildingUpgradeCost, isBuildingAtMaxLevel, isUpgradableBuilding, upgradeRequiredTownLevel } from './buildingUpgrades';
import { canAffordCost, formatCost, formatMissingFor, stockCost, unitRecruitCost } from './stockCost';
import { BODY_LAYOUT, EQUIPMENT_ARCHETYPES, EQUIPMENT_SLOTS, EQUIPMENT_TYPES, getEquipment, RARITIES, statsAtLevel, type EquipmentSlot } from '../data/equipment';
import { CARGO_LABELS, CARGO_RESOURCES, cargoTotal, type ResourceCargo } from '../data/resources';
import { describeEquipment } from './heroEquipment';
import { equippedLevel, freeSlotCount, type HeroInventory } from '../sim/inventory';
import { canHeroEquipItem } from '../data/heroes';
import { canBallistaLevelUp, displayedUpgradeLevel, runUpgradeLevel, type PlayerProgression } from './runUpgrades';
import { ballistaUpgradeCost } from './ballistaUpgradeEffects';
import { BALLISTA_UPGRADE } from '../data/ballistaUpgrade';
import { technologyCost, technologyStatusesAt } from './technologies';
import { orderSeconds } from './orderSpeed';
import type { RunState } from './runState';

/**
 * Fiche d'entite : adaptateur PUR entre l'etat du jeu (entites de
 * simulation, bâtiments possedes de la run, progression du joueur : talents
 * et niveaux d'amelioration de la run) et le panneau d'interface
 * (ui/entityInfoPanel.ts). Ne lit ni le DOM ni Three.js et ne calcule
 * aucune statistique de gameplay : il lit les valeurs EFFECTIVES deja
 * utilisees par le jeu (l'entite de simulation, run/ballistaStats.ts,
 * run/*UpgradeEffects.ts) et les met en forme a l'echelle visible par le
 * joueur (PV et degats en points, voir HP_PER_PIP).
 */

export interface EntityInfoRow {
  label: string;
  value: string;
}

/** Petite section nommee (capacite d'une unite). */
export interface EntityInfoSection {
  title: string;
  rows: EntityInfoRow[];
}

/** PV en points affiches. `fraction` (0..1) et `shieldFraction` sont
 *  calcules sur les valeurs internes, comme les barres de PV en jeu. */
export interface EntityInfoHp {
  current: string;
  max: string;
  fraction: number;
  /** Bouclier temporaire (Provocation), en points ; absent sans bouclier. */
  shield?: string;
  shieldFraction?: number;
}

/** Action proposee par la fiche (bouton). Donnee pure : main.ts recoit
 *  l'`id` au clic et decide de l'effet ; l'adaptateur ne connait pas le DOM.
 *  Toutes les commandes (produire, ameliorer, rechercher, Baliste) passent
 *  par la file temps reel du batiment : rien ne fige le jeu (2026-11-05). */
export interface EntityInfoAction {
  /** `upgradeBuilding` : amelioration du batiment inspecte a sa file
   *  (Mine, Caserne, Camp d'archerie, Tour, Sanctuaire, Ecurie).
   *  `research` : technologie (payload : id) a la file du site inspecte
   *  (Forge, Caserne). `upgradeBallista` : niveau suivant de la Baliste a sa
   *  file. `toggleBallistaMode` : bascule la Baliste AUTO / MANUEL. */
  /** `lockGate` / `unlockGate` (2026-11-08) : porte de mur verrouillee fermee /
   *  remise en mode automatique (World.setDoorLocked). */
  id: 'upgradeBuilding' | 'research' | 'upgradeBallista' | 'toggleBallistaMode' | 'buildStructure' | 'produceUnit' | 'cancelProduction' | 'setRally' | 'clearRally' | 'repairBuilding' | 'lockGate' | 'unlockGate' | 'cultivateField';
  /** `buildStructure` : batiment a poser ; `produceUnit` : unite a produire
   *  (fiche d'un batiment) ; `research` : technologie. */
  payload?: string;
  label: string;
  enabled: boolean;
  hint?: string;
  /** Ordre courant d'une file de production (2026-11-05, G47) : barre
   *  commune a celle de l'action du Heros (0..1, secondes restantes). */
  progress?: { progress: number; remaining: number };
  /** `produceUnit` (G50) : touche qui fait la meme chose que le bouton. */
  hotkey?: string;
  /** Vignette du modele produit (HUD V1, 2026-11-22 : render/hudThumbnails.ts), fournie par l'orchestration ;
   *  null tant qu'elle n'est pas prete, absente pour une action sans modele. */
  icon?: string | null;
  /** Commande d'une file de production (`cancelProduction`, affichage compact du 2026-12-05) : rang dans la file
   *  (1 = en cours), nom, pause faute de population, abreviation montree tant que la vignette manque, capacite de la
   *  file. Le libelle complet reste `label`. */
  queue?: { position: number; name: string; paused: boolean; short: string; capacity: number };
}

export interface EntityInfoStatus {
  label: string;
  tone: 'ready' | 'busy' | 'muted' | 'danger';
}

interface EntityInfoCommon {
  title: string;
  team: Team;
  hp: EntityInfoHp;
  rows: EntityInfoRow[];
  sections: EntityInfoSection[];
  status: EntityInfoStatus | null;
  /** Actions proposees (boutons) ; absent = aucune. */
  actions?: EntityInfoAction[];
  /** Illustration de la fiche (HUD V1, 2026-11-22) : vignette du VRAI modele du jeu (render/hudThumbnails.ts),
   *  fournie par l'orchestration ; null tant qu'elle n'est pas prete. */
  illustration?: string | null;
}

export interface UnitInfo extends EntityInfoCommon {
  kind: 'unit';
  unitId: string;
}

export interface GroupInfo extends EntityInfoCommon {
  kind: 'group';
  /** Repartition par classe, deja formulee ("4 Fantassins"). */
  composition: string[];
  /** Unite de chaque ligne de `composition` (meme ordre) : vignettes du groupe. */
  compositionUnitIds: string[];
  /** Vignette de chaque ligne (meme ordre), fournie par l'orchestration ; null : pas encore prete. */
  compositionIcons?: (string | null)[];
}

export interface BuildingInfo extends EntityInfoCommon {
  kind: 'building';
  buildingId: string;
}

export interface BallistaInfo extends EntityInfoCommon {
  kind: 'ballista';
}

/** Heros seul selectionne (2026-11-06, G50, decision d'Antoine) : portrait et nom,
 *  rien d'autre ; le HUD RPG porte ses barres et ses statistiques. */
export interface HeroCardInfo extends EntityInfoCommon {
  kind: 'hero';
  /** Vignette (render/toonThumbnail.ts) ; null tant qu'elle n'est pas prete. */
  portrait: string | null;
}

/** Source de ressource SELECTIONNEE (clic gauche ; HUD V1, 2026-11-22) : nom, quantite restante. `hp` porte
 *  la quantite (restante / initiale) pour reutiliser la barre de la fiche ; aucun camp. Jamais produite pour la
 *  cible d'un ordre de recolte (clic droit) : ce n'est pas une selection (G66). */
export interface ResourceInfo {
  kind: 'resource';
  title: string;
  team: null;
  hp: EntityInfoHp;
  rows: EntityInfoRow[];
  sections: EntityInfoSection[];
  status: null;
  actions?: EntityInfoAction[];
  illustration?: string | null;
}

export type EntityInfoViewModel = UnitInfo | GroupInfo | BuildingInfo | BallistaInfo | HeroCardInfo | ResourceInfo;

/** Fiche d'une source de ressource : `left` restant sur `total` (quantite initiale de ce type de source). `harvest` :
 *  ligne « Récolte » propre a la source (banc de poissons, 2026-12-04 : depuis la rive, ou au large) ; absente : le clic
 *  droit d'un Villageois ou d'un Heros. */
export function resourceNodeInfo(name: string, unit: string, left: number, total: number, harvest?: string): ResourceInfo {
  return {
    kind: 'resource',
    title: name,
    team: null,
    hp: { current: String(left), max: String(total), fraction: total > 0 ? Math.min(1, Math.max(0, left / total)) : 0 },
    rows: [{ label: 'Ressource', value: unit.charAt(0).toUpperCase() + unit.slice(1) }, { label: 'Récolte', value: harvest ?? 'Clic droit avec un Villageois ou un Héros' }],
    sections: [],
    status: null,
  };
}

// --- Mise en forme ---------------------------------------------------------

/** Au dixieme pres, sans ".0" superflu (meme convention que formatGold). */
function formatNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** Titre suivi du niveau (« Maraudeur — Niv. 1 », « Tour — Niv. 2 ») ;
 *  inchange pour une entite sans niveau (null). */
function titleWithLevel(title: string, level: number | null): string {
  return level === null ? title : `${title} — Niv. ${displayedUpgradeLevel(level)}`;
}

/** Valeur interne (PV, degats, bouclier) -> points affiches. */
export function toDisplayPoints(internal: number): number {
  return internal / HP_PER_PIP;
}

function formatPoints(internal: number): string {
  return formatNumber(toDisplayPoints(internal));
}

/** PV ACTUELS : arrondis au point SUPERIEUR (au dixieme avant la grille G65,
 *  ou 5 PV en faisaient un Homme d'armes ; a 120 PV, le dixieme n'est plus
 *  lisible), pour qu'une entite encore vivante n'affiche jamais 0. Affichage
 *  seulement : la simulation garde sa precision interne. */
function formatCurrentHp(internal: number): string {
  if (internal <= 0) return '0';
  return String(Math.ceil(toDisplayPoints(internal) - 1e-9));
}

function formatSeconds(seconds: number): string {
  return `${formatNumber(seconds)} s`;
}

/** Duree d'une montee de rang ou d'une recherche (2026-11-29, vitesse de la Forge) : au centieme, virgule decimale :
 *  « 20 s », « 22,22 s ». */
export function formatOrderSeconds(seconds: number): string {
  const rounded = Math.round(seconds * 100) / 100;
  return `${Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, '').replace('.', ',')} s`;
}

/** Duree RESTANTE : meme arrondi que le HUD de la Baliste. */
function formatRemaining(seconds: number): string {
  return formatBallistaCooldownSeconds(seconds);
}

/** Portee d'attaque : en deca d'une case, c'est un coup au contact. */
const MELEE_RANGE_MAX = 1;

function formatRange(range: number): string {
  return range <= MELEE_RANGE_MAX ? 'Mêlée' : `${formatNumber(range)} cases`;
}

function plural(count: number, singular: string): string {
  return count > 1 ? `${singular}s` : singular;
}

function hpOf(current: number, max: number, shield = 0): EntityInfoHp {
  const hp: EntityInfoHp = {
    current: formatCurrentHp(current),
    // Meme arrondi que les PV actuels (2026-11-30) : une piece de mur a 737,5 PV affichait « 738 / 737.5 ».
    max: formatCurrentHp(max),
    fraction: clamp01(current / Math.max(1, max)),
  };
  if (shield > 0) {
    hp.shield = formatCurrentHp(shield);
    hp.shieldFraction = clamp01(shield / Math.max(1, max));
  }
  return hp;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

// --- Unites ----------------------------------------------------------------

/** Etat de combat lu sur l'entite. */
interface BattleUnitState {
  abilityCooldowns: Entity['abilityCooldowns'];
  casting: boolean;
  shield: number;
  /** Temps de simulation ecoule depuis le debut de la bataille (World.time),
   *  lu par le verrou initial de Provocation. */
  battleElapsedSeconds: number;
}

interface UnitInfoSource {
  unitId: string;
  team: Team;
  hp: number;
  stats: UnitStats;
  abilityDamageBonus: number;
  tauntShieldBonus: number;
  battle: BattleUnitState;
  /** Niveau propre a l'unite (production pour le joueur, vague pour un
   *  ennemi), null s'il n'y en a pas. */
  upgradeLevel: number | null;
}

function abilityState(remaining: number | undefined, lockoutRemaining = 0): string {
  if (lockoutRemaining > 0) return `Dans ${formatRemaining(lockoutRemaining)}`;
  if (remaining !== undefined && remaining > 0) return `Recharge ${formatRemaining(remaining)}`;
  return 'Prête';
}

function buildUnitInfo(source: UnitInfoSource): UnitInfo {
  const def = getUnit(source.unitId);
  const { stats, battle } = source;
  const fireball = findAbility(def.abilities, 'area-blast');
  const taunt = findAbility(def.abilities, 'taunt');
  const heal = findAbility(def.abilities, 'heal');

  const rows: EntityInfoRow[] = [];
  const sections: EntityInfoSection[] = [];
  if (fireball) {
    // Mage : la Boule de feu est son attaque normale ; le coup de repli au
    // contact (stats.damage) n'est pas affiche.
    const fireballRows: EntityInfoRow[] = [
      { label: 'Dégâts', value: formatPoints(fireball.damage + source.abilityDamageBonus) },
      { label: 'Portée', value: `${formatNumber(fireball.minRangeTiles)}–${formatNumber(fireball.maxRangeTiles)} cases` },
      { label: 'Recharge', value: formatSeconds(fireball.cooldown) },
    ];
    fireballRows.push({ label: 'État', value: battle.casting ? 'Incantation' : abilityState(battle.abilityCooldowns['area-blast']) });
    sections.push({ title: 'Attaque — Boule de feu', rows: fireballRows });
  } else {
    rows.push(
      { label: 'Dégâts', value: formatPoints(stats.damage) },
      { label: 'Portée', value: formatRange(stats.attackRange) },
      { label: 'Cadence', value: `1 coup / ${formatSeconds(stats.attackCooldown)}` },
    );
  }
  rows.push({ label: 'Vitesse', value: `${formatNumber(stats.moveSpeed)} cases/s` });
  if (stats.dodgeChance > 0) rows.push({ label: 'Esquive', value: `${Math.round(stats.dodgeChance * 100)} %` });
  // Seul le camp du joueur a un cout de production et une population (voir
  // data/population.ts) ; le cout ne depend plus d'aucun niveau (2026-11-05).
  if (source.team === 'player') {
    rows.push(
      // Prix de recrutement (2026-11-22, G64 : nourriture, bois, or ; run/stockCost.ts) ; « — » : jamais recrutee.
      { label: 'Coût', value: def.recruitCost ? formatCost(unitRecruitCost(def.id)) : '—' },
      { label: 'Population', value: String(def.populationCost) },
    );
  }

  if (taunt) {
    const tauntRows: EntityInfoRow[] = [
      { label: 'Recharge', value: formatSeconds(taunt.cooldown) },
      { label: 'Rayon', value: `${formatNumber(taunt.radiusTiles)} cases` },
      { label: 'Bouclier', value: `${formatPoints(taunt.baseShieldPerTarget + source.tauntShieldBonus)} / ennemi` },
    ];
    const lockoutRemaining = (taunt.initialLockoutSeconds ?? 0) - battle.battleElapsedSeconds;
    tauntRows.push({ label: 'État', value: abilityState(battle.abilityCooldowns.taunt, lockoutRemaining) });
    sections.push({ title: 'Provocation', rows: tauntRows });
  }

  if (heal) {
    const healRows: EntityInfoRow[] = [
      { label: 'Soin', value: formatPoints(heal.amount) },
      { label: 'Portée', value: `${formatNumber(heal.rangeTiles)} cases` },
      { label: 'Incantation', value: formatSeconds(heal.castTime) },
      { label: 'Recharge', value: formatSeconds(heal.cooldown) },
    ];
    healRows.push({ label: 'État', value: battle.casting ? 'Incantation' : abilityState(battle.abilityCooldowns.heal) });
    sections.push({ title: 'Soin', rows: healRows });
  }

  return {
    kind: 'unit',
    unitId: source.unitId,
    title: titleWithLevel(def.name, source.upgradeLevel),
    team: source.team,
    hp: hpOf(source.hp, stats.maxHp, battle.shield),
    rows,
    sections,
    status: null,
  };
}

/** Unite seule en jeu : tout vient de l'entite, deja effective, niveau
 *  compris (Entity.level, data/unitLevels.ts : production pour le joueur,
 *  vague pour un ennemi, carte pour un garde de camp, progression pour le
 *  Heros). */
export function heroCardInfo(entity: Entity, heroName: string, portrait: string | null): HeroCardInfo {
  return { kind: 'hero', title: heroName, team: entity.team, portrait, hp: hpOf(entity.hp, entity.stats.maxHp), rows: [], sections: [], status: null };
}

export function battleUnitInfo(entity: Entity, battleElapsedSeconds: number): UnitInfo {
  const info = buildUnitInfo({
    unitId: entity.unitId,
    team: entity.team,
    hp: entity.hp,
    stats: entity.stats,
    abilityDamageBonus: entity.abilityDamageBonus,
    tauntShieldBonus: entity.tauntShieldBonus,
    battle: {
      abilityCooldowns: entity.abilityCooldowns,
      casting: entity.cast !== null,
      shield: entity.shield,
      battleElapsedSeconds,
    },
    // Niveau d'unite >= 1 (titleWithLevel affiche niveau + 1).
    upgradeLevel: entity.level - 1,
  });
  // Villageois (2026-11-03) : cargo economique « Transport : 3 / 5 — Pierre ».
  if (!entity.worker || !entity.cargo) return info;
  return { ...info, rows: [...info.rows, { label: 'Transport', value: cargoSummary(entity.cargo) }] };
}

/** « 7 / 10 — Bois 4 · Pierre 2 · Or 1 » (vide : « 0 / 10 »). */
export function cargoSummary(c: ResourceCargo): string {
  const parts = CARGO_RESOURCES.filter((r) => c[r] > 0).map((r) => `${CARGO_LABELS[r]} ${c[r]}`);
  return `${cargoTotal(c)} / ${c.capacity}${parts.length > 0 ? ` — ${parts.join(' · ')}` : ''}`;
}

// --- Feuille du Heros (inventaire) -----------------------------------------

/** Item de la feuille du Heros : nom, rarete (nom, couleur), emplacement,
 *  lignes de stats et d'effets, valeur de vente. */
export interface HeroSheetItem {
  id: string;
  name: string;
  rarity: string;
  color: string;
  slot: string;
  /** Emplacement de donnees (glisser-deposer vers la silhouette). */
  slotId: EquipmentSlot;
  type: string;
  /** Niveau de l'exemplaire (2026-11-05) et orientation. */
  level: number;
  archetype: string;
  /** Portable par ce Heros (canHeroEquipItem). */
  portable: boolean;
  lines: string[];
  sellValue: number;
}

/** Case du sac (grille) : vide ou equipement (jamais une ressource :
 *  cargo, 2026-11-03). */
export type HeroSheetCell = { kind: 'empty' } | { kind: 'item'; item: HeroSheetItem };

/** Feuille du Heros (2026-11-02, inventaire, touche I) : remplace sa fiche,
 *  qui ne s'affiche plus a sa selection. Statistiques EFFECTIVES de son
 *  entite (niveau et equipement compris), sorts connus, equipement porte par
 *  emplacement et items du sac (run/heroEquipment.ts). */
export interface HeroSheetInfo {
  title: string;
  hp: EntityInfoHp;
  rows: EntityInfoRow[];
  spells: { name: string; detail: string; description: string }[];
  /** Silhouette (BODY_LAYOUT) : emplacements du corps et item porte. */
  body: { id: string; label: string; accepts: readonly EquipmentSlot[]; item: HeroSheetItem | null }[];
  /** Cases du sac, dans l'ordre. */
  cells: HeroSheetCell[];
  capacity: string;
  /** Monnaie du joueur (RunState.gold, 2026-11-02), affichee sous le sac :
   *  la meme donnee que le HUD economique, jamais une case du sac. */
  gold?: number;
  /** Cargo economique (2026-11-03) : « 7 / 10 — Bois 4 · Pierre 2 · Or 1 ». */
  cargo?: string;
}

function sheetItem(itemId: string, level: number, heroId: string): HeroSheetItem {
  const def = getEquipment(itemId);
  const rarity = RARITIES[def.rarity];
  return { id: def.id, name: def.name, rarity: rarity.name, color: rarity.color, slot: EQUIPMENT_SLOTS[def.slot].label, slotId: def.slot, type: EQUIPMENT_TYPES[def.type], level, archetype: EQUIPMENT_ARCHETYPES[def.archetype], portable: canHeroEquipItem(heroId, def), lines: describeEquipment({ stats: statsAtLevel(def, level), effects: def.effects }), sellValue: def.sellValue };
}

export function heroSheetInfo(entity: Entity, heroName: string, nextLevelXp: number | null): HeroSheetInfo {
  const inventory: HeroInventory = entity.hero!.inventory;
  const h = entity.hero!;
  const s = entity.stats;
  const rows: EntityInfoRow[] = [
    { label: 'Mana', value: `${Math.floor(h.mana)} / ${h.maxMana} (+${formatNumber(h.manaRegen)} / s)` },
    { label: 'Dégâts', value: formatPoints(s.damage) },
    { label: 'Portée', value: formatRange(s.attackRange) },
    { label: 'Cadence', value: `1 coup / ${formatSeconds(s.attackCooldown)}` },
    { label: 'Vitesse', value: `${formatNumber(s.moveSpeed)} cases/s` },
  ];
  if (s.dodgeChance > 0) rows.push({ label: 'Esquive', value: `${Math.round(s.dodgeChance * 100)} %` });
  rows.push(
    { label: 'Expérience', value: nextLevelXp === null ? `${h.xp} XP (niveau max)` : `${h.xp} / ${nextLevelXp} XP` },
    // Cargo economique (2026-11-03) : jamais une case du sac.
    { label: 'Ressources transportées', value: entity.cargo ? cargoSummary(entity.cargo) : '—' },
  );
  return {
    title: `${heroName} — Niv. ${h.level}`,
    hp: hpOf(entity.alive ? entity.hp : 0, s.maxHp, entity.shield),
    rows,
    spells: h.spells.map((spell) => ({
      name: spell.name,
      detail: `${spell.manaCost} mana · ${formatSeconds(spell.castSeconds)} · portée ${formatNumber(spell.rangeTiles)} cases`,
      description: spell.description,
    })),
    body: BODY_LAYOUT.map((b) => {
      const wornSlot = b.accepts.find((slot) => inventory.equipped[slot] !== undefined);
      const worn = wornSlot ? inventory.equipped[wornSlot] : undefined;
      return { id: b.id, label: b.label, accepts: b.accepts, item: worn && wornSlot ? sheetItem(worn, equippedLevel(inventory, wornSlot), h.heroId) : null };
    }),
    cells: inventory.slots.map((s): HeroSheetCell => (s ? { kind: 'item', item: sheetItem(s.itemId, s.level, h.heroId) } : { kind: 'empty' })),
    capacity: `${inventory.slots.length - freeSlotCount(inventory)} / ${inventory.slots.length}`,
    cargo: entity.cargo ? cargoSummary(entity.cargo) : undefined,
  };
}

// --- Groupes ---------------------------------------------------------------

interface GroupMember {
  unitId: string;
  hp: number;
  maxHp: number;
  /** Niveau propre au membre (voir battleUnitInfo), null s'il n'y en a pas. */
  level: number | null;
}

/** Un niveau n'est rappele que pour un groupe d'un seul type dont tous les
 *  membres partagent le meme niveau (les unites d'un meme type peuvent
 *  differer : niveau de production fige a leur creation). */
function buildGroupInfo(members: GroupMember[], team: Team): GroupInfo {
  const counts = new Map<string, number>();
  let hp = 0;
  let maxHp = 0;
  let wounded = 0;
  for (const m of members) {
    counts.set(m.unitId, (counts.get(m.unitId) ?? 0) + 1);
    hp += m.hp;
    maxHp += m.maxHp;
    if (m.hp < m.maxHp) wounded++;
  }
  // Ordre stable : celui des definitions d'unites, jamais l'ordre de clic.
  const order = Object.keys(UNITS);
  const sorted = [...counts.entries()].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
  const composition = sorted
    .map(([unitId, count]) => `${count} ${count > 1 ? unitPluralName(getUnit(unitId)) : getUnit(unitId).name}`);
  // Un seul type et un seul niveau : rappele sur la ligne de composition.
  const memberLevels = new Set(members.map((m) => m.level));
  const level = counts.size === 1 && memberLevels.size === 1 ? (members[0]?.level ?? null) : null;
  if (level !== null) composition[0] = titleWithLevel(composition[0]!, level);
  return {
    kind: 'group',
    title: `${members.length} ${plural(members.length, 'unité')}`,
    team,
    hp: hpOf(hp, maxHp),
    rows: [{ label: 'Blessées', value: String(wounded) }],
    sections: [],
    status: null,
    composition,
    compositionUnitIds: sorted.map(([unitId]) => unitId),
  };
}

/** `entities` : unites encore vivantes de la selection (les mortes en sont
 *  deja retirees par BattleSelection.sync). Niveau : Entity.level (voir
 *  battleUnitInfo). */
export function battleGroupInfo(entities: readonly Entity[]): GroupInfo {
  return buildGroupInfo(
    entities.map((e) => ({ unitId: e.unitId, hp: e.hp, maxHp: e.stats.maxHp, level: e.level - 1 })),
    entities[0]?.team ?? 'player',
  );
}

// --- Batiments possedes (producteurs, Tour, Eglise...) ----------------------

/** Unites que le batiment produit par sa file (Caserne, Camp d'archerie,
 *  Eglise, Sanctuaire, Hotel de ville, Ecurie) : « Produit : Piquiers, Hommes
 *  d'armes (Niv. 2) ». */
function productionRows(buildingId: string): EntityInfoRow[] {
  const unlock = getBuilding(buildingId).recruitmentUnlock;
  if (!unlock) return [];
  const names = unlock.unitIds.map((unitId) => {
    const minLevel = unlock.minLevels?.[unitId] ?? 0;
    return `${unitPluralName(getUnit(unitId))}${minLevel > 0 ? ` (Niv. ${minLevel + 1})` : ''}`;
  });
  return [{ label: 'Produit', value: names.join(', ') }];
}

/** Emprise au sol d'un batiment posable (Mine, Caserne, Forge), en cases. `tiles` : emprise reelle d'un batiment a
 *  cour (G85 : le forum de l'Hotel de ville, celle de son modele), prioritaire sur celle des donnees. */
function footprintRows(buildingId: string, tiles?: { tilesX: number; tilesZ: number }): EntityInfoRow[] {
  const def = getBuilding(buildingId);
  const x = tiles?.tilesX ?? def.footprintTilesX, z = tiles?.tilesZ ?? def.footprintTilesZ;
  if (x === undefined || z === undefined) return [];
  return [{ label: 'Emprise', value: `${x} × ${z} cases` }];
}

/** Emprise reelle (cases) d'un batiment a cour (ObstacleDef.court), sinon undefined (emprise des donnees). */
export function courtFootprintTiles(footprint: { court?: unknown; footprint?: { halfW: number; halfD: number } } | null | undefined): { tilesX: number; tilesZ: number } | undefined {
  return footprint?.court && footprint.footprint ? { tilesX: +(footprint.footprint.halfW * 2).toFixed(2), tilesZ: +(footprint.footprint.halfD * 2).toFixed(2) } : undefined;
}

/** Attaque d'un batiment defensif (Tour) : degats par fleche (points), portee, cadence, fleches par salve (2026-11-30,
 *  rangs de la Tour : chacune sur un ennemi different). */
function attackRows(damage: number, rangeTiles: number, cooldownSeconds: number, arrows = 1, config?: BuildingAttackConfig): EntityInfoRow[] {
  // Salve etalee, degats degressifs, tir non guide (2026-12-04) : 1re fleche, delai moyen, cadence REELLE (la salve
  // suivante attend la fin de la precedente : au moins (fleches - 1) x delai moyen).
  const delay = config?.volleyShotDelaySeconds ?? 0;
  const factor = config?.volleyDamageFactor ?? 1;
  const falloff = arrows > 1 && factor < 1;
  const spread = arrows > 1 && delay > 0;
  const cadence = spread ? Math.max(cooldownSeconds, (arrows - 1) * delay) : cooldownSeconds;
  const volleyParts = [`${arrows} flèches, ennemis différents`];
  if (spread) volleyParts.push(`une toutes les ${formatSeconds(delay)} environ`);
  if (falloff) volleyParts.push(`−${Math.round((1 - factor) * 100)} % de dégâts à chaque flèche`);
  return [
    { label: falloff ? 'Dégâts (1re flèche)' : arrows > 1 ? 'Dégâts par flèche' : 'Dégâts', value: formatPoints(damage) },
    { label: 'Portée', value: formatRange(rangeTiles) },
    { label: 'Cadence', value: `1 ${arrows > 1 ? 'salve' : 'tir'} / ${formatSeconds(Math.round(cadence * 100) / 100)}` },
    ...(arrows > 1 ? [{ label: 'Salve', value: volleyParts.join(', ') }] : []),
    ...(config?.aimSpreadTiles !== undefined ? [{ label: 'Tir', value: 'non guidé : vise la zone, peut rater' }] : []),
  ];
}

/** Champ de la Maison (2026-11-30, demande d'Antoine ; BuildingDef.fieldPlot) : etat de la parcelle et bouton
 *  « Cultiver le champ — 60 bois » (section « Amélioration du bâtiment »), actif quand le type a atteint le rang voulu
 *  (`rankLevel`, interne) et que le stock suffit ; cultive : nourriture sans limite, recolteurs au plus, rythme. Vide
 *  pour un batiment sans parcelle. */
export function houseFieldRowsAndAction(buildingId: string, cultivated: boolean, rankLevel: number, run: Pick<RunState, 'gold' | 'resources'>): { rows: EntityInfoRow[]; actions: EntityInfoAction[] } {
  const plot = getBuilding(buildingId).fieldPlot;
  if (!plot) return { rows: [], actions: [] };
  if (cultivated) {
    return {
      rows: [
        { label: 'Champ', value: 'Cultivé — nourriture sans limite' },
        { label: 'Récolteurs', value: `${plot.maxWorkers} Villageois au plus` },
        { label: 'Rythme', value: `1 nourriture / ${formatSeconds(plot.secondsPerUnit)}` },
      ],
      actions: [],
    };
  }
  const cost = stockCost({ ...plot.resourceCost });
  const rankOk = rankLevel >= plot.minRankLevel;
  const affordable = canAffordCost(run, cost);
  const hint = !rankOk ? `Requiert ${getBuilding(buildingId).displayName === 'Maison' ? 'la Maison' : getBuilding(buildingId).displayName} au rang N${plot.minRankLevel + 1}` : affordable ? undefined : formatMissingFor(run, cost);
  return {
    rows: [{ label: 'Champ', value: 'En friche' }],
    actions: [{ id: 'cultivateField', label: `Cultiver le champ — ${formatCost(cost)}`, enabled: rankOk && affordable, hint }],
  };
}

/** Population maximale apportee par le batiment (Maison) a son rang `level` (2026-11-30 : +1 par rang). */
function populationBonusRows(buildingId: string, level = 0): EntityInfoRow[] {
  const def = getBuilding(buildingId);
  const bonus = (def.populationBonus ?? 0) + (def.populationPerLevel ?? 0) * level;
  return bonus ? [{ label: 'Population', value: `+${bonus}` }] : [];
}

/** Point de collecte (2026-11-03) : ressources de cargo acceptees
 *  (« Toutes ressources » quand il accepte tout, comme la Baliste). */
function dropOffRows(buildingId: string): EntityInfoRow[] {
  const accepted = getBuilding(buildingId).dropOff ?? [];
  if (accepted.length === 0) return [];
  const value = CARGO_RESOURCES.every((r) => accepted.includes(r)) ? 'Toutes ressources' : accepted.map((r) => CARGO_LABELS[r]).join(', ');
  return [{ label: 'Point de collecte', value }];
}

/** Lignes de production d'un batiment possede selon SON niveau. */
function ownedBuildingRows(buildingId: string, level: number): EntityInfoRow[] {
  const def = getBuilding(buildingId);
  if (def.attack) {
    const attack = effectiveBuildingAttack(def.id, level)!;
    return attackRows(attack.damage, effectiveBuildingAttackRange(def.id, level) ?? def.attack.rangeTiles, attack.cooldownSeconds, attack.arrows, def.attack);
  }
  // Production ET point de collecte peuvent coexister (Hotel de ville, 2026-11-08).
  return [...productionRows(def.id), ...populationBonusRows(def.id, level), ...dropOffRows(def.id), ...depositBonusRows(def.id, level), ...orderSpeedRows(def.id, level), ...moveSpeedRows(def.id, level), ...recruitSpeedRows(def.id, level), ...harvestSpeedRows(def.id, level)];
}

/** Unites accelerees par le rang (BuildingDef.recruitSpeedPerLevel) : « Villageois », « toutes tes unités ». */
function recruitSpeedTarget(buildingId: string): string {
  const ids = getBuilding(buildingId).recruitSpeedPerLevel?.unitIds;
  return ids ? ids.map((unitId) => unitPluralName(getUnit(unitId))).join(', ') : 'toutes tes unités';
}

/** Vitesse de recrutement du rang EN COURS (2026-11-30, Hotel de ville, Auberge ; run/orderSpeed.ts). Vide sans bonus. */
function recruitSpeedRows(buildingId: string, level: number): EntityInfoRow[] {
  const bonus = getBuilding(buildingId).recruitSpeedPerLevel;
  if (!bonus) return [];
  return [{ label: `Recrutement (${recruitSpeedTarget(buildingId)})`, value: level > 0 ? `+${bonus.percent * level} % de vitesse` : 'aucun bonus au Niv. 1' }];
}

/** Vitesse de recolte des Villageois du rang EN COURS (2026-11-30, Hotel de ville ; run/rankEffects.ts). Vide sans
 *  bonus. */
function harvestSpeedRows(buildingId: string, level: number): EntityInfoRow[] {
  const bonus = getBuilding(buildingId).harvestSpeedPerLevel;
  if (!bonus) return [];
  return [{ label: 'Récolte des Villageois', value: level > 0 ? `+${bonus.percent * level} % de vitesse` : 'aucun bonus au Niv. 1' }];
}

/** Vitesse de deplacement du rang EN COURS (2026-11-29, Ecurie ; run/moveSpeedBonus.ts), pour toutes les unites du
 *  joueur : « +5 % (toutes tes unités) » ; « aucun bonus au Niv. 1 » ; au N10, le bonus final. Vide sans bonus. */
function moveSpeedRows(buildingId: string, level: number): EntityInfoRow[] {
  const bonus = getBuilding(buildingId).moveSpeedPerLevel;
  if (!bonus) return [];
  return [{ label: 'Vitesse de déplacement', value: level > 0 ? `+${bonus.percent * level} % (toutes tes unités)` : 'aucun bonus au Niv. 1' }];
}

/** Ressources majorees par le rang d'un type (BuildingDef.depositBonusPerLevel), en minuscules : « bois »,
 *  « pierre et or ». Vide sans bonus. */
function depositBonusResources(buildingId: string): string {
  const resources = getBuilding(buildingId).depositBonusPerLevel?.resources ?? [];
  return resources.map((r) => CARGO_LABELS[r].toLowerCase()).join(' et ');
}

/** Bonus de depot du rang EN COURS (2026-11-29, Scierie et Camp de mineur ; run/depositBonus.ts), pour toute la
 *  ville : « Dépôts de bois : +20 % » ; « aucun au Niv. 1 ». Vide sans bonus. */
function depositBonusRows(buildingId: string, level: number): EntityInfoRow[] {
  const bonus = getBuilding(buildingId).depositBonusPerLevel;
  if (!bonus) return [];
  return [{ label: `Dépôts de ${depositBonusResources(buildingId)}`, value: level > 0 ? `+${bonus.percent * level} % (toute la ville)` : 'aucun bonus au Niv. 1' }];
}

/** Vitesse des ameliorations et des recherches du rang EN COURS (2026-11-29, Forge ; run/orderSpeed.ts), pour toute la
 *  ville : « +35 % (toute la ville) » ; « aucun bonus au Niv. 1 ». Vide sans bonus. */
function orderSpeedRows(buildingId: string, level: number): EntityInfoRow[] {
  const bonus = getBuilding(buildingId).orderSpeedPerLevel;
  if (!bonus) return [];
  return [{ label: 'Vitesse des améliorations et recherches', value: level > 0 ? `+${bonus.percent * level} % (toute la ville)` : 'aucun bonus au Niv. 1' }];
}

/** Bonus de roster d'un niveau de producteur (« Archers : +2 PV, +1 dégâts »),
 *  une partie par unite ; vide sans bonus. */
function rosterBonusParts(buildingId: string): string[] {
  const perLevel = getBuilding(buildingId).rosterBonusPerLevel ?? {};
  return Object.entries(perLevel).map(([unitId, bonus]) => {
    const def = getUnit(unitId);
    const fireball = findAbility(def.abilities, 'area-blast');
    return `${unitPluralName(def)} : ${describeUnitBonus(bonus, fireball ? 'Boule de feu' : 'dégâts')}`;
  });
}

/** Effet du prochain niveau, en une ligne (Mine, Caserne, Camp d'archerie,
 *  Tour, Sanctuaire, Ecurie) : PV, degats, production, unites
 *  debloquees (« débloque : Homme d’armes »), bonus du roster. */
function nextLevelRow(buildingId: string, level: number): EntityInfoRow {
  const label = `Niv. ${displayedUpgradeLevel(level + 1)}`;
  const def = getBuilding(buildingId);
  const parts: string[] = [];
  // Rang de type (2026-11-30) : +15 % de PV par rang, en total au rang suivant ; niveau propre (Tour) : en points.
  const rankHp = buildingUpgradeScope(buildingId) === 'run' ? Math.round((buildingRankHpFactor(buildingId, level + 1) - 1) * 100) : 0;
  const hpGain = effectiveBuildingMaxHp(buildingId, level + 1) - effectiveBuildingMaxHp(buildingId, level);
  if (rankHp > 0) parts.push(`PV +${rankHp} %`);
  else if (hpGain > 0) parts.push(`+${formatPoints(hpGain)} PV`);
  if (def.attack) {
    // Tour (2026-11-30) : totaux du rang suivant (degats et vitesse de tir en %, fleches par salve).
    const next = effectiveBuildingAttack(buildingId, level + 1)!;
    const damagePercent = (def.attack.damagePercentPerLevel ?? 0) * (level + 1);
    const speedPercent = (def.attack.attackSpeedPercentPerLevel ?? 0) * (level + 1);
    if (damagePercent > 0) parts.push(`dégâts +${damagePercent} %`);
    if (speedPercent > 0) parts.push(`vitesse de tir +${speedPercent} %`);
    if (next.arrows > 1) parts.push(`${next.arrows} flèches par salve`);
    // Portee qui suit la vision (2026-12-05) : seulement quand elle change.
    const range = effectiveBuildingAttackRange(buildingId, level), nextRange = effectiveBuildingAttackRange(buildingId, level + 1);
    if (range !== null && nextRange !== null && nextRange !== range) parts.push(`portée ${formatNumber(nextRange)} cases`);
  }
  if (def.buildingVisionPerLevel) parts.push(`vision de tous tes bâtiments +${def.buildingVisionPerLevel * (level + 1)} cases`);
  // Unites que seul le niveau suivant produit (Caserne Niv. 2 : Homme d'armes).
  const current = new Set(producibleUnits(buildingId, level));
  const unlocked = producibleUnits(buildingId, level + 1).filter((unitId) => !current.has(unitId));
  if (unlocked.length > 0) parts.push(`débloque : ${unlocked.map((unitId) => getUnit(unitId).name).join(', ')}`);
  // Bonus des unites : seulement tant que le rang suivant le fait encore grandir (rosterBonusMaxLevel, 2026-12-05).
  if (level + 1 <= (def.rosterBonusMaxLevel ?? Number.POSITIVE_INFINITY)) parts.push(...rosterBonusParts(buildingId));
  // Production passive du rang suivant (2026-12-05).
  if (def.passiveProduction) parts.push(`production passive ${def.passiveProduction.unitsPerMinutePerRank * displayedUpgradeLevel(level + 1)} unités / min`);
  // Bonus de depot du rang suivant (Scierie, Camp de mineur), total pour la ville.
  if (def.depositBonusPerLevel) parts.push(`dépôts de ${depositBonusResources(buildingId)} +${def.depositBonusPerLevel.percent * (level + 1)} %`);
  // Vitesse du rang suivant (Forge), totale pour la ville.
  if (def.orderSpeedPerLevel) parts.push(`améliorations et recherches +${def.orderSpeedPerLevel.percent * (level + 1)} % de vitesse`);
  // Vitesse de deplacement du rang suivant (Ecurie), totale pour toutes les unites du joueur.
  if (def.moveSpeedPerLevel) parts.push(`déplacement de toutes tes unités +${def.moveSpeedPerLevel.percent * (level + 1)} %`);
  // Hotel de ville, Auberge, Maison (2026-11-30) : recrutement, recolte, population au rang suivant.
  if (def.recruitSpeedPerLevel) parts.push(`recrutement (${recruitSpeedTarget(buildingId)}) +${def.recruitSpeedPerLevel.percent * (level + 1)} %`);
  if (def.harvestSpeedPerLevel) parts.push(`récolte des Villageois +${def.harvestSpeedPerLevel.percent * (level + 1)} %`);
  if (def.populationPerLevel) parts.push(`population +${(def.populationBonus ?? 0) + def.populationPerLevel * (level + 1)} par ${def.displayName}`);
  return { label, value: parts.join(' · ') };
}


/** PRODUCTION PASSIVE du batiment inspecte (2026-12-05, demande d'Antoine) : rythme du rang en cours (Auberge
 *  comprise), unites a tour de role, et l'unite suivante avec son temps restant, ou « en pause : population pleine ».
 *  Vide pour un type sans production passive (spec absente) ou une entite sans compteur. */
export function passiveProductionRows(spec: PassiveProductionSpec | undefined, state: Readonly<{ elapsed: number; next: number; paused: boolean }> | null): EntityInfoRow[] {
  if (!spec || spec.units.length === 0 || !state) return [];
  const cycle = spec.units.reduce((sum, u) => sum + u.seconds, 0);
  const perMinute = (60 * spec.units.length) / cycle;
  const names = spec.units.map((u) => getUnit(u.unitId).name);
  const next = spec.units[state.next % spec.units.length]!;
  const left = Math.max(0, Math.ceil(next.seconds - state.elapsed));
  const rhythm = `${formatNumber(perMinute)} par minute, gratuit : ${names.length > 1 ? `${names.join(' et ')} en alternance` : names[0]}`;
  const status = state.paused ? 'en pause : population pleine' : `prochain${names.length > 1 ? ` (${getUnit(next.unitId).name})` : ''} dans ${left} s`;
  return [{ label: 'Production passive', value: `${rhythm} · ${status}` }];
}

/** Etat de la file du batiment inspecte, fourni par l'orchestration
 *  (run/productionOrders.ts) : amelioration deja en file (exemplaire ou
 *  type), file pleine, technologie en recherche quelque part. */
export interface BuildingQueueState {
  upgradePending: boolean;
  queueFull: boolean;
  /** Niveau de la VILLE (World.town.level, 2026-11-30) : un rang au-dessus est grise ; absent : aucun controle
   *  (outils, tests ; la commande, run/productionOrders.ts, le verifie toujours). */
  townLevel?: number;
  technologyPending: (techId: string) => boolean;
}

/** Amelioration du batiment (2026-11-30, extraite pour les pieces de mur) : ligne du rang suivant ou « Niveau
 *  maximum », et le bouton « Améliorer Niv. N » (cout et duree de la commande ; stock insuffisant : grise, manque en
 *  note). Vide pour un batiment sans amelioration. */
export function buildingUpgradeRowsAndAction(buildingId: string, level: number, run: Pick<RunState, 'gold' | 'resources' | 'upgrades'>, queue: Pick<BuildingQueueState, 'upgradePending' | 'queueFull' | 'townLevel'>): { rows: EntityInfoRow[]; actions: EntityInfoAction[] } {
  if (!isUpgradableBuilding(buildingId)) return { rows: [], actions: [] };
  if (isBuildingAtMaxLevel(buildingId, level)) return { rows: [{ label: 'Amélioration du bâtiment', value: 'Niveau maximum' }], actions: [] };
  // Rang qui suit le niveau de la ville (Hotel de ville, 2026-12-04, decision d'Antoine) : pas de bouton ; le rang
  // suivant et le niveau de ville qui l'apporte (run/productionOrders.ts syncTownLevelRanks).
  if (getBuilding(buildingId).rankFollowsTownLevel) {
    return { rows: [nextLevelRow(buildingId, level), { label: 'Amélioration du bâtiment', value: `Automatique : au niveau ${displayedUpgradeLevel(level + 1)} de la ville` }], actions: [] };
  }
  // Or et nourriture (G64) : meme cout que la commande (run/buildingUpgrades.ts, buildingUpgradeCost).
  const cost = buildingUpgradeCost(buildingId, level);
  const affordable = canAffordCost(run, cost);
  // Niveau de ville requis (2026-11-30) : bouton visible, grise, niveau demande en note.
  const town = upgradeRequiredTownLevel(buildingId, level);
  const townOk = queue.townLevel === undefined || queue.townLevel >= town;
  const enabled = affordable && townOk && !queue.upgradePending && !queue.queueFull;
  const hint = queue.upgradePending ? 'Amélioration déjà en file' : queue.queueFull ? 'File pleine' : !townOk ? `Requiert le niveau ${town} de la ville` : affordable ? undefined : formatMissingFor(run, cost);
  // Duree acceleree par le rang de la Forge (run/orderSpeed.ts), comme la commande.
  const label = `Améliorer Niv. ${displayedUpgradeLevel(level + 1)} — ${formatCost(cost)} · ${formatOrderSeconds(orderSeconds(run.upgrades, BUILDING_UPGRADE_SECONDS))}`;
  return { rows: [nextLevelRow(buildingId, level)], actions: [{ id: 'upgradeBuilding', label, enabled, hint }] };
}

/** Bâtiment possede (RunState.buildings), TERMINE : PV persistants, niveau
 *  EFFECTIF `level` (exemplaire ou type, run/buildingUpgrades.ts) et
 *  actions de sa fiche en jeu (main.ts, withRealtimeActions) : amelioration
 *  (a sa file, BUILDING_UPGRADE_SECONDS) et technologies de ce site
 *  (data/technologies.ts), avec leur etat : disponible / en recherche /
 *  terminé. `run` : or, stock et niveaux de la run. */
export function ownedBuildingInfo(
  owned: { buildingId: string; hp: number; constructionProgress?: number },
  level: number,
  run: Pick<RunState, 'gold' | 'resources' | 'upgrades'>,
  queue: BuildingQueueState,
  /** Emprise reelle d'un batiment a cour (courtFootprintTiles), sinon celle des donnees. */
  footprint?: { tilesX: number; tilesZ: number },
): BuildingInfo {
  const def = getBuilding(owned.buildingId);
  if (owned.constructionProgress !== undefined) return chantierInfo(def.id, owned.hp, effectiveBuildingMaxHp(def.id, level), owned.constructionProgress);
  const upgradable = isUpgradableBuilding(def.id);
  const rows = [...ownedBuildingRows(def.id, level), ...footprintRows(def.id, footprint)];
  const upgrade = buildingUpgradeRowsAndAction(def.id, level, run, queue);
  rows.push(...upgrade.rows);
  const actions: EntityInfoAction[] = [...upgrade.actions];
  for (const t of technologyStatusesAt(def.id, run, level, queue.technologyPending)) {
    if (t.state === 'done') rows.push({ label: t.def.name, value: `Terminé — ${t.def.description}` });
    else if (t.state === 'pending') rows.push({ label: t.def.name, value: 'En recherche' });
    else if (t.state === 'locked') rows.push({ label: t.def.name, value: `Requiert Niv. ${displayedUpgradeLevel(t.def.requiresSiteLevel ?? 0)}` });
    else {
      const enabled = t.affordable && !queue.queueFull;
      const cost = technologyCost(t.def.id);
      const hint = queue.queueFull ? 'File pleine' : t.affordable ? t.def.description : `${t.def.description} — ${formatMissingFor(run, cost)}`;
      actions.push({ id: 'research', payload: t.def.id, label: `Rechercher : ${t.def.name} — ${formatCost(cost)} · ${formatOrderSeconds(orderSeconds(run.upgrades, t.def.seconds))}`, enabled, hint });
    }
  }
  return {
    kind: 'building',
    buildingId: def.id,
    title: titleWithLevel(def.displayName, upgradable ? level : null),
    team: 'player',
    hp: hpOf(owned.hp, effectiveBuildingMaxHp(def.id, level)),
    rows,
    sections: [],
    status: null,
    actions: actions.length > 0 ? actions : undefined,
  };
}

/** Chantier (2026-11-01, direction Hero RTS) : batiment achete mais pas
 *  encore bati par le Heros. Ni production, ni attaque, ni action. */
function chantierInfo(buildingId: string, hp: number, maxHp: number, progress: number, team: Team = 'player'): BuildingInfo {
  const def = getBuilding(buildingId);
  const rows: EntityInfoRow[] = [
    { label: 'Chantier', value: `${Math.floor(progress * 100)} %` },
    { label: 'Construction', value: 'Clic droit du Héros' },
    ...footprintRows(def.id),
  ];
  return { kind: 'building', buildingId: def.id, title: `${def.displayName} (chantier)`, team, hp: hpOf(hp, maxHp), rows, sections: [], status: null };
}

/** Bâtiment en jeu : PV et production lus sur l'entite. `ownedLevel` :
 *  niveau propre d'un batiment possede (0 pour un batiment de scenario,
 *  null sinon). Les actions (produire, ameliorer, soigner...) sont ajoutees par
 *  main.ts (withRealtimeActions, ownedBuildingInfo). */
export function battleBuildingInfo(entity: Entity, ownedLevel: number | null = null): BuildingInfo {
  const def = getBuilding(entity.unitId);
  if (entity.construction) return chantierInfo(def.id, entity.hp, entity.stats.maxHp, entity.construction.progress, entity.team);
  let rows: EntityInfoRow[] = [];
  if (entity.buildingAttack) {
    const attack = entity.buildingAttack;
    rows = attackRows(attack.damage, buildingAttackReach(entity), attack.cooldownSeconds, attack.arrows, def.attack);
  } else {
    // Production ET point de collecte peuvent coexister (Hotel de ville, 2026-11-08).
    rows = [...productionRows(def.id), ...populationBonusRows(def.id, ownedLevel ?? 0), ...dropOffRows(def.id)];
  }
  // Porte de mur (2026-11-08) : mode et etat physique.
  const door = entity.wall?.door;
  if (door) rows.push({ label: 'Porte', value: door.locked ? `Verrouillée fermée${door.open ? ' (se ferme)' : ''}` : `Automatique — ${door.open ? 'ouverte' : 'fermée'}` });
  // Unites terminees qui attendent une place de population ou une case
  // libre (voir sim/systems/buildingProduction.ts).
  if (entity.productionQueue.length > 0) {
    const reason = entity.productionWaitingForPopulation ? 'population pleine' : 'aucune case libre';
    rows.push({ label: 'En attente', value: `${entity.productionQueue.length} (${reason})` });
  }
  rows.push(...footprintRows(def.id, courtFootprintTiles(entity.footprintObstacle)));
  const title = titleWithLevel(def.displayName, isUpgradableBuilding(def.id) ? ownedLevel : null);
  return { kind: 'building', buildingId: def.id, title, team: entity.team, hp: hpOf(entity.hp, entity.stats.maxHp), rows, sections: [], status: null };
}

// --- Baliste ---------------------------------------------------------------

function ballistaRows(progress: PlayerProgression): EntityInfoRow[] {
  return [
    { label: 'Dégâts / carreau', value: formatPoints(effectivePlayerArrowDamage(progress)) },
    { label: 'Portée', value: formatRange(PLAYER_ARROW_RANGE) },
    { label: 'Recharge', value: formatSeconds(effectivePlayerArrowCooldown()) },
    // Tir brutal (2026-12-01) : la cible touchee est etourdie.
    { label: 'Étourdissement', value: formatOrderSeconds(effectivePlayerArrowStun(progress)) },
    ...dropOffRows('ballista'),
  ];
}

/** Lignes du mode de tir : en MANUEL, rappel du tir sur Q. */
function ballistaModeRows(mode: BallistaFireMode): EntityInfoRow[] {
  if (mode === 'auto') return [{ label: 'Mode', value: 'Automatique' }, { label: 'Cible', value: 'Ennemi le plus proche' }];
  return [{ label: 'Mode', value: 'Manuel' }, { label: 'Tir', value: 'Q vers le curseur' }];
}

/** Amelioration de la Baliste depuis sa fiche (2026-11-05) : etat fourni
 *  par l'orchestration (run/productionOrders.ts). Absent : pas d'action
 *  (« Tester le scénario »). */
export interface BallistaUpgradeState {
  gold: number;
  /** Stock de la run (pierre du bareme des rangs, 2026-11-30). */
  resources: RunState['resources'];
  pending: boolean;
  queueFull: boolean;
  /** Niveau de la ville : le rang N demande la ville au niveau N (2026-11-30). Absent : pas de condition. */
  townLevel?: number;
}

/** Ligne et action du rang suivant de la Baliste (data/ballistaUpgrade.ts, rangs N1 a N10 depuis le 2026-11-30 :
 *  +10 % de degats et +15 % de PV par rang) : a sa propre file, BUILDING_UPGRADE_SECONDS, prix du bareme des rangs
 *  (pierre + or, run/ballistaUpgradeEffects.ts) ; le rang N demande la ville au niveau N (bouton grise, niveau en
 *  note, comme les autres batiments). */
function ballistaUpgradeRowsAndActions(level: number, upgrade: BallistaUpgradeState, seconds: number): { rows: EntityInfoRow[]; actions: EntityInfoAction[] } {
  if (!canBallistaLevelUp(level)) return { rows: [{ label: 'Amélioration', value: 'Niveau maximum atteint' }], actions: [] };
  const next = displayedUpgradeLevel(level + 1);
  const parts = [`+${BALLISTA_UPGRADE.damagePercentPerLevel} % dégâts`, `+${BALLISTA_UPGRADE.hpPercentPerLevel} % PV`, `+${formatOrderSeconds(BALLISTA_UPGRADE.stunSecondsPerLevel)} d’étourdissement`];
  const cost = ballistaUpgradeCost(level);
  const affordable = canAffordCost(upgrade, cost);
  const townOk = upgrade.townLevel === undefined || upgrade.townLevel >= next;
  const enabled = affordable && townOk && !upgrade.pending && !upgrade.queueFull;
  const hint = upgrade.pending ? 'Amélioration déjà en file' : upgrade.queueFull ? 'File pleine' : !townOk ? `Requiert le niveau ${next} de la ville` : affordable ? undefined : formatMissingFor(upgrade, cost);
  return {
    rows: [{ label: `Niv. ${next}`, value: parts.join(', ') }],
    actions: [{ id: 'upgradeBallista', label: `Améliorer Niv. ${next} — ${formatCost(cost)} · ${formatOrderSeconds(seconds)}`, enabled, hint }],
  };
}

/** Baliste en jeu : PV de son entite, etat de tir calcule par main.ts
 *  (currentBallistaStatus, meme source que le HUD de la Baliste), mode de
 *  tir et bouton de bascule AUTO / MANUEL, niveau et amelioration
 *  (`upgrade`, en vraie run seulement). */
export function battleBallistaInfo(entity: Entity, status: BallistaStatus, progress: PlayerProgression, mode: BallistaFireMode, upgrade: BallistaUpgradeState | null = null): BallistaInfo {
  const level = entity.team === 'player' ? runUpgradeLevel(progress.upgrades, 'ballista') : null;
  const up = upgrade && level !== null && entity.alive ? ballistaUpgradeRowsAndActions(level, upgrade, orderSeconds(progress.upgrades, BUILDING_UPGRADE_SECONDS)) : { rows: [], actions: [] };
  return {
    kind: 'ballista',
    title: titleWithLevel(getBuilding('ballista').displayName, level),
    team: entity.team,
    hp: hpOf(entity.alive ? entity.hp : 0, entity.stats.maxHp),
    rows: [...ballistaModeRows(mode), ...ballistaRows(progress), ...up.rows],
    sections: [],
    status: ballistaStatusInfo(status),
    actions: [
      {
        id: 'toggleBallistaMode',
        label: mode === 'auto' ? 'Passer en manuel' : 'Passer en automatique',
        enabled: entity.alive,
        hint: entity.alive ? undefined : 'Baliste détruite',
      },
      ...up.actions,
    ],
  };
}

function ballistaStatusInfo(status: BallistaStatus): EntityInfoStatus {
  switch (status.kind) {
    case 'reloading':
      return { label: `RECHARGE ${formatBallistaCooldownSeconds(status.cooldownSeconds)}`, tone: 'busy' };
    case 'ready':
      return { label: BALLISTA_STATUS_LABELS.ready, tone: 'ready' };
    case 'inFlight':
      return { label: BALLISTA_STATUS_LABELS.inFlight, tone: 'busy' };
    case 'destroyed':
      return { label: BALLISTA_STATUS_LABELS.destroyed, tone: 'danger' };
  }
}
