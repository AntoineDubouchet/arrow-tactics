import type { GroundTextureId } from '../config/groundSurfaces';

/**
 * BIOMES de la Survie procedurale (2026-11-24, G83, demande d'Antoine ; toutes les valeurs sont PROVISOIRES, a
 * juger en jeu). Donnees pures : sols, essences d'arbres, densite de vegetation, touffes, petits decors, abords de
 * l'eau et quantite d'eau de chaque biome. Lues par le generateur (config/maps/proceduralSurvival.ts : arbres,
 * decors, eau, terre par plaques), par le calcul du sol naturel (config/biomeGround.ts : poids des matieres par case,
 * rendu et minimap) et par les touffes d'herbe (render/grassTufts.ts). La simulation ne lit jamais un biome.
 *
 * SANS BIOME (aucun choix) : environnement de REFERENCE G79, la Survie telle qu'avant les biomes (memes arbres,
 * memes decors, terre par plaques), avec le sol G79 autour du camp. `auto` : biome tire de la graine (suite
 * aleatoire dediee), parmi BIOME_IDS.
 */
export type BiomeId = 'prairie' | 'clairiere' | 'foret' | 'aride' | 'desert';
export const BIOME_IDS: readonly BiomeId[] = ['prairie', 'clairiere', 'foret', 'aride', 'desert'];
/** Reglage du generateur : un biome, `auto` (tire de la graine) ; absent = reference G79. */
export type BiomeChoice = BiomeId | 'auto';

export function isBiomeId(v: unknown): v is BiomeId {
  return typeof v === 'string' && (BIOME_IDS as readonly string[]).includes(v);
}

/** Choix lu dans un parametre (`?biome=`, editeur) : biome connu, `auto`, sinon absent (reference). */
export function biomeChoice(v: unknown): BiomeChoice | undefined {
  return v === 'auto' || isBiomeId(v) ? v : undefined;
}

/** Champ qui pose une couche de sol (poids 0 a 1 par case, config/biomeGround.ts). */
export type BiomeLayerField =
  /** Bruit lent (cases) : couche entre les seuils `from` et `to` du bruit (0 a 1). */
  | { kind: 'noise'; scale: number; from: number; to: number; salt: number }
  /** Abords de l'eau : pleine jusqu'a `full` cases d'une case d'eau, nulle a `range`. */
  | { kind: 'bank'; full: number; range: number }
  /** Sous les bois : pleine des `full` arbres dans un rayon de 3 cases, nulle sous `from`. */
  | { kind: 'woods'; from: number; full: number }
  /** Zones degagees : pleine sous `full` arbres dans un rayon de 3 cases, nulle des `to`. */
  | { kind: 'open'; full: number; to: number }
  /** ESSAI (transition entre biomes, config/essaiBiomes.ts) : region d'un cote de la carte. `side` : -1 foret
   *  (ouest), +1 plaine seche (est) ; pleine quand la coordonnee de region, de ce cote, depasse `to`, nulle sous
   *  `from` ; limite morcelee par plaques d'une quinzaine de cases. */
  | { kind: 'region'; side: -1 | 1; from: number; to: number };

export interface BiomeGroundLayer {
  matiere: GroundTextureId;
  field: BiomeLayerField;
  /** Poids maximal de la couche (1 par defaut). */
  strength?: number;
  /** Bord irregulier : amplitude (0 a 1) d'un bruit fin ajoute au champ avant les seuils (0 par defaut). */
  rough?: number;
}

export interface BiomeDecor {
  model: string;
  scale: number;
  weight: number;
}

export interface BiomeDef {
  id: BiomeId | 'transition';
  label: string;
  /** Une phrase (editeur, panneau d'essai). */
  summary: string;
  /** Sol de base (partout ou aucune couche ne s'applique). */
  base: GroundTextureId;
  /** Couches posees dans l'ordre (la suivante par-dessus), trois au plus. */
  layers: readonly BiomeGroundLayer[];
  /** Sol de la bande du village (autour du camp de depart, render/groundDemo.ts). */
  village: GroundTextureId;
  /** Essences d'arbres (modeles Kenney) et poids. */
  trees: readonly { model: string; weight: number }[];
  /** Part boisee du monde (tiree par graine dans [min ; max]) et multiplicateurs des probabilites d'arbre par
   *  classe de foret (prairie, arbres espaces, bois moyen, foret dense, coeur). */
  forest: { shareMin: number; shareMax: number; chance: readonly [number, number, number, number, number] };
  /** Arbres pres de l'eau (oasis) : probabilite ajoutee jusqu'a `range` cases d'une eau (0 : aucun). */
  waterTrees?: { chance: number; range: number };
  /** Petits decors (traversables) : part des cases qui en recoivent un, puis modeles et poids. */
  decorDensity: number;
  decor: readonly BiomeDecor[];
  /** Abords de l'eau : decors poses sur les cases de terre qui touchent l'eau (roseaux...) et sur l'eau des lacs
   *  (nenuphars), parts des cases. */
  shore: { density: number; decor: readonly BiomeDecor[]; lilies: number };
  /** Touffes d'herbe en relief : densite (1 = reference), pres de l'eau seulement au-dela de `waterOnly` cases
   *  (desert) ; teinte (multiplicateur lineaire). */
  tufts: { density: number; waterOnly?: number; tint: readonly [number, number, number] };
  /** Quantite d'eau : surface des lacs, nombre de rivieres (multiplicateurs). */
  water: { lakes: number; rivers: number };
  /** Terre battue par plaques dans le monde sauvage (generateur) : seulement si vrai. */
  dirtPatches: boolean;
  /** Bois garanti pres du camp (bosquets de `size` arbres a 26 a 45 cases) : nombre de bosquets (0 : aucun). */
  groves: { count: number; size: number };
}

const FLOWERS: readonly BiomeDecor[] = [
  { model: 'flower_purpleA', scale: 0.18, weight: 1 },
  { model: 'flower_yellowA', scale: 0.18, weight: 1 },
  { model: 'flower_redA', scale: 0.18, weight: 0.6 },
  { model: 'flower_purpleB', scale: 0.18, weight: 0.6 },
  { model: 'flower_yellowB', scale: 0.18, weight: 0.6 },
];
const REEDS: readonly BiomeDecor[] = [
  { model: 'kaykit_waterplant_A', scale: 0.55, weight: 1 },
  { model: 'kaykit_waterplant_B', scale: 0.55, weight: 1 },
  { model: 'kaykit_waterplant_C', scale: 0.5, weight: 0.8 },
];
const DECIDUOUS = ['tree_default', 'tree_oak', 'tree_detailed', 'tree_fat'] as const;
const PINES = ['tree_pineDefaultA', 'tree_pineDefaultB', 'tree_pineRoundA', 'tree_pineRoundC', 'tree_pineRoundE', 'tree_pineTallA', 'tree_pineTallB', 'tree_pineTallC', 'tree_pineTallA_detailed', 'tree_pineTallD_detailed'] as const;

export const BIOMES: Readonly<Record<BiomeId, BiomeDef>> = {
  prairie: {
    id: 'prairie',
    label: 'Prairie verdoyante',
    summary: 'Grandes étendues ouvertes, herbe verte et fleurie, arbres feuillus en bosquets.',
    base: 'sol-m1-prairie-verdoyante',
    layers: [
      { matiere: 'sol-h2-vert-prairie', field: { kind: 'noise', scale: 34, from: 0.5, to: 0.62, salt: 11 }, rough: 0.12 },
      { matiere: 'sol-m2-prairie-naturelle', field: { kind: 'noise', scale: 52, from: 0.58, to: 0.7, salt: 12 }, rough: 0.12 },
      { matiere: 'sol-h1-vert-frais', field: { kind: 'bank', full: 2, range: 6 }, rough: 0.2 },
    ],
    village: 'sol-m1-prairie-verdoyante',
    trees: [...DECIDUOUS.map((model) => ({ model, weight: 1 })), { model: 'tree_simple', weight: 0.6 }, { model: 'tree_tall', weight: 0.4 }, { model: 'tree_pineRoundA', weight: 0.15 }],
    forest: { shareMin: 0.12, shareMax: 0.3, chance: [0.8, 0.9, 0.9, 0.85, 0.8] },
    decorDensity: 0.06,
    decor: [...FLOWERS, ...FLOWERS, { model: 'plant_bush', scale: 0.4, weight: 0.8 }, { model: 'plant_bushSmall', scale: 0.38, weight: 0.8 }, { model: 'plant_flatShort', scale: 0.28, weight: 0.6 }],
    shore: { density: 0.18, decor: REEDS, lilies: 0.02 },
    tufts: { density: 1.25, tint: [0.98, 1.04, 0.92] },
    water: { lakes: 1.2, rivers: 1 },
    dirtPatches: false,
    groves: { count: 0, size: 0 },
  },
  clairiere: {
    id: 'clairiere',
    label: 'Clairière',
    summary: 'Herbe moussue du motif G79, bosquets de feuillus espacés et zones dégagées.',
    base: 'sol-g79-herbe-mousse',
    layers: [
      { matiere: 'sol-m2-prairie-naturelle', field: { kind: 'noise', scale: 40, from: 0.52, to: 0.64, salt: 21 }, rough: 0.12 },
      { matiere: 'sol-t1-herbe-terre-brune', field: { kind: 'woods', from: 3, full: 8 }, rough: 0.18 },
    ],
    village: 'sol-g79-herbe-mousse',
    trees: [...DECIDUOUS.map((model) => ({ model, weight: 1 })), { model: 'tree_simple', weight: 0.4 }, { model: 'tree_pineDefaultA', weight: 0.25 }, { model: 'tree_pineRoundC', weight: 0.2 }],
    forest: { shareMin: 0.25, shareMax: 0.42, chance: [0.6, 1, 1, 0.9, 0.85] },
    decorDensity: 0.045,
    decor: [{ model: 'mushroom_red', scale: 0.22, weight: 0.6 }, { model: 'mushroom_tanGroup', scale: 0.3, weight: 0.6 }, { model: 'stump_round', scale: 0.37, weight: 0.7 }, { model: 'plant_bush', scale: 0.4, weight: 1 }, { model: 'plant_bushDetailed', scale: 0.6, weight: 0.7 }, ...FLOWERS],
    shore: { density: 0.14, decor: REEDS, lilies: 0.015 },
    tufts: { density: 1, tint: [1, 1, 1] },
    water: { lakes: 1, rivers: 1 },
    dirtPatches: false,
    groves: { count: 0, size: 0 },
  },
  foret: {
    id: 'foret',
    label: 'Forêt',
    summary: 'Sapins et pins serrés, sous-bois de terre et de mousse, clairières plus herbeuses.',
    base: 'sol-h3-vert-profond',
    layers: [
      { matiere: 'sol-h4-vert-olive', field: { kind: 'noise', scale: 30, from: 0.55, to: 0.68, salt: 31 }, rough: 0.12 },
      { matiere: 'sol-t3-melange-terre-brune', field: { kind: 'woods', from: 5, full: 11 }, rough: 0.2 },
      { matiere: 'sol-t1-herbe-terre-brune', field: { kind: 'open', full: 0, to: 2 }, strength: 0.85, rough: 0.2 },
    ],
    village: 'sol-t1-herbe-terre-brune',
    trees: [...PINES.map((model) => ({ model, weight: 1 })), { model: 'tree_oak', weight: 0.8 }, { model: 'tree_fat', weight: 0.6 }, { model: 'tree_cone', weight: 0.8 }],
    forest: { shareMin: 0.55, shareMax: 0.78, chance: [1, 1, 1.05, 1.1, 1.05] },
    decorDensity: 0.05,
    decor: [{ model: 'mushroom_red', scale: 0.22, weight: 1 }, { model: 'mushroom_redGroup', scale: 0.3, weight: 0.7 }, { model: 'mushroom_tanGroup', scale: 0.3, weight: 0.7 }, { model: 'log', scale: 0.55, weight: 0.8 }, { model: 'stump_old', scale: 0.42, weight: 0.8 }, { model: 'stump_roundDetailed', scale: 0.4, weight: 0.6 }, { model: 'plant_bushLarge', scale: 0.7, weight: 0.6 }, { model: 'rock_smallA', scale: 0.35, weight: 0.4 }],
    shore: { density: 0.16, decor: REEDS, lilies: 0.012 },
    tufts: { density: 0.8, tint: [0.88, 0.94, 0.86] },
    water: { lakes: 1, rivers: 1.2 },
    dirtPatches: false,
    groves: { count: 0, size: 0 },
  },
  aride: {
    id: 'aride',
    label: 'Plaine aride',
    summary: 'Herbe sèche et sable doré, arbres espacés, végétation clairsemée, plus verte près de l’eau.',
    base: 'sol-s2-herbe-sable-dore',
    layers: [
      { matiere: 'sol-m3-prairie-seche', field: { kind: 'noise', scale: 36, from: 0.48, to: 0.6, salt: 41 }, rough: 0.12 },
      { matiere: 'sol-s4-clairsemee-sable-dore', field: { kind: 'noise', scale: 46, from: 0.62, to: 0.74, salt: 42 }, rough: 0.15 },
      { matiere: 'sol-h5-vert-sec', field: { kind: 'bank', full: 2, range: 7 }, rough: 0.2 },
    ],
    village: 'sol-m3-prairie-seche',
    trees: [{ model: 'tree_plateau', weight: 1.4 }, { model: 'tree_simple', weight: 0.8 }, { model: 'tree_small', weight: 0.8 }, { model: 'tree_thin', weight: 0.6 }, { model: 'tree_default', weight: 0.4 }],
    forest: { shareMin: 0.1, shareMax: 0.2, chance: [0.6, 0.9, 0.55, 0.35, 0.3] },
    decorDensity: 0.04,
    decor: [{ model: 'plant_flatShort', scale: 0.28, weight: 1 }, { model: 'plant_bushSmall', scale: 0.35, weight: 0.8 }, { model: 'rock_smallB', scale: 0.32, weight: 0.8 }, { model: 'rock_smallFlatA', scale: 0.4, weight: 0.6 }, { model: 'stump_old', scale: 0.4, weight: 0.5 }, { model: 'log', scale: 0.5, weight: 0.3 }, { model: 'flower_yellowA', scale: 0.18, weight: 0.4 }],
    shore: { density: 0.1, decor: REEDS, lilies: 0.006 },
    tufts: { density: 0.55, tint: [1.12, 1.02, 0.7] },
    water: { lakes: 0.6, rivers: 0.7 },
    dirtPatches: false,
    groves: { count: 4, size: 11 },
  },
  desert: {
    id: 'desert',
    label: 'Désert',
    summary: 'Sable beige et doré, rochers et cactus, palmiers en oasis autour de l’eau.',
    base: 'sol-s5-sable-beige',
    layers: [
      { matiere: 'sol-s6-sable-dore', field: { kind: 'noise', scale: 38, from: 0.5, to: 0.62, salt: 51 }, rough: 0.12 },
      { matiere: 'sol-s3-clairsemee-sable-beige', field: { kind: 'bank', full: 4, range: 9 }, rough: 0.2 },
      { matiere: 'sol-s1-herbe-sable-beige', field: { kind: 'bank', full: 1.5, range: 4 }, rough: 0.22 },
    ],
    village: 'sol-s3-clairsemee-sable-beige',
    trees: [{ model: 'tree_palm', weight: 1 }, { model: 'tree_palmBend', weight: 1 }, { model: 'tree_palmShort', weight: 0.8 }, { model: 'tree_palmTall', weight: 0.8 }, { model: 'tree_palmDetailedShort', weight: 0.6 }, { model: 'tree_palmDetailedTall', weight: 0.6 }],
    forest: { shareMin: 0.04, shareMax: 0.08, chance: [0.15, 0.35, 0.3, 0.25, 0.2] },
    waterTrees: { chance: 0.32, range: 6 },
    decorDensity: 0.03,
    decor: [{ model: 'cactus_short', scale: 0.3, weight: 1 }, { model: 'cactus_tall', scale: 0.3, weight: 0.7 }, { model: 'rock_smallA', scale: 0.35, weight: 0.8 }, { model: 'rock_smallC', scale: 0.32, weight: 0.8 }, { model: 'rock_smallFlatB', scale: 0.42, weight: 0.6 }, { model: 'stump_old', scale: 0.4, weight: 0.3 }],
    shore: { density: 0.12, decor: REEDS, lilies: 0.01 },
    tufts: { density: 0.25, waterOnly: 6, tint: [1.08, 1.02, 0.78] },
    water: { lakes: 0.45, rivers: 0.35 },
    dirtPatches: false,
    groves: { count: 5, size: 12 },
  },
};

/**
 * ESSAI (recherche, option de monde `biomes`, config/essaiBiomes.ts) : TRANSITION foret -> clairiere -> plaine seche
 * dans une meme carte. Hors de BIOME_IDS : ni tire par `auto`, ni propose a l'editeur, ni accepte par `?biome=`.
 * Quatre matieres seulement (le sol naturel en lit quatre au plus) : l'herbe moussue de la clairiere pour base, le
 * vert profond de la foret a l'ouest, l'herbe et le sable dore de la plaine seche a l'est, la terre brune sous les
 * bois. Essences, densite des bois, decors et touffes : ceux des trois biomes, melanges par region dans le
 * generateur (config/maps/proceduralSurvival.ts). Les autres valeurs sont celles de la clairiere.
 */
export const BIOME_TRANSITION: BiomeDef = {
  ...BIOMES.clairiere,
  id: 'transition',
  label: 'Transition (forêt, clairière, plaine sèche)',
  summary: 'Essai : forêt à l’ouest, clairière au centre, plaine sèche à l’est, mêlées par larges bandes.',
  base: 'sol-g79-herbe-mousse',
  layers: [
    { matiere: 'sol-h3-vert-profond', field: { kind: 'region', side: -1, from: 0.55, to: 1.3 }, rough: 0.12 },
    { matiere: 'sol-s2-herbe-sable-dore', field: { kind: 'region', side: 1, from: 0.55, to: 1.3 }, rough: 0.12 },
    { matiere: 'sol-t1-herbe-terre-brune', field: { kind: 'woods', from: 4, full: 9 }, strength: 0.9, rough: 0.2 },
  ],
  forest: { shareMin: 0.3, shareMax: 0.44, chance: [0.7, 1, 1, 0.95, 0.9] },
};

/** Definition d'un biome (identifiant de carte), ou null (reference G79, ou identifiant inconnu). */
export function biomeDef(id: string | undefined): BiomeDef | null {
  if (id === 'transition') return BIOME_TRANSITION;
  return isBiomeId(id) ? BIOMES[id] : null;
}
