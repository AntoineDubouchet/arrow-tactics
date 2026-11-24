/**
 * AMBIANCES SOMBRES — PROPOSITIONS D'ESSAI (2026-11-24, aboutissement le 2026-11-26), NON RETENUES. Deux directions
 * artistiques comparables (RTS de survie sombre et mysterieux, lecture des unites, des ressources et des passages
 * conservee), activees seulement par `?ambiance=sousbois` ou `?ambiance=cendres`. Sans ce parametre, `ambiance()`
 * rend null et chaque point d'accroche garde ses valeurs d'origine : le rendu officiel est strictement inchange.
 * A Antoine de juger : rien ici n'est valide, toutes les valeurs sont PROVISOIRES.
 *
 * SYSTEME COMMUN : les deux directions partagent la meme structure (AmbianceSettings) et les memes points
 * d'accroche ; elles ne different que par leurs valeurs. Aucune geometrie, aucune collision, aucune donnee de jeu.
 *
 * - `sousbois` (SOUS-BOIS CREPUSCULAIRE) : vegetation olive et vert froid, mousse sombre et litiere d'aiguilles et
 *   de feuilles sous le couvert, terre brun grise, roches ardoise ; lumiere froide, sources chaudes du village
 *   renforcees.
 * - `cendres` (TERRES CENDREES) : sol sec et mineral, gris bruns et kaki, vegetation terne, contrastes un peu plus
 *   marques ; lumiere pale, brume gris-brun.
 * - `sousbois-nuit` (SOUS-BOIS DE NUIT, 2026-11-27, variante du Sous-bois retenu comme base de travail ; ECLAIRAGE
 *   VALIDE par Antoine le 2026-11-28) : NUIT FIXE. FENETRES ALLUMEES (`windows`, G76). La matiere des sols de G76 a
 *   ete refusee et retiree le 2026-11-29 (G77).
 *   Clair de lune bleu-gris desature (lumiere principale), lumiere diffuse faible (contraste des volumes), sols et
 *   chemins nettement plus sombres, terres brun froid grise, brume et nappes bleu nuit (aucun halo blanc), foyers
 *   chauds du village (feu de camp, torches des portes) nettement renforces. Aucun effet de jeu : vision, brouillard
 *   de guerre, vagues, combat et economie inchanges ; les foyers n'eclairent que le rendu.
 *
 * Ce module ne contient que les PALETTES (aucune logique de rendu, aucune dependance) ; le parametre est lu ici, a
 * l'import (comme `?groundMist=`, render/groundMist.ts), jamais dans main.ts. Points d'accroche, tous neutres sans
 * ambiance :
 * - render/groundLook.ts : teintes des materiaux du sol, variantes de l'herbe, grandes nuances (`broad`), couvert
 *   forestier (`canopy` : mousse et litiere sous les arbres), chemins tasses (`packedPath`), plaques de la terre ;
 * - render/board.ts : releve du couvert forestier de la carte (setGroundCanopy), avant la construction du sol ;
 * - render/surfaceBlend.ts : transitions (bordure de contact de l'herbe, teintes du couple herbe / terre) ;
 * - render/reliefLook.ts : roche des falaises et des bords d'ile ;
 * - render/grassTufts.ts : teinte des touffes ;
 * - render/assetLibrary.ts : feuillages, troncs et petites plantes des modeles Kenney (`foliage`), au chargement ;
 *   les vignettes (render/hudThumbnails.ts) clonent ces materiaux et suivent donc la meme palette ;
 * - render/props.ts : feuillage des buissons de baies (`berryLeaves`) ; les baies gardent leur rouge ;
 * - render/renderer.ts : lumieres (applyVisualPreset), brume de distance et fond (enableAtmosphere) ;
 * - render/warmLights.ts : intensite des sources chaudes du village (feu de camp, portes) ;
 * - render/groundMist.ts, render/mistClouds.ts : couleur des nappes de brume ;
 * - ui/minimap.ts : fond de la carte (sol, foret) ; symboles et couleurs fonctionnelles inchanges.
 * Jamais touches : geometrie des modeles (batiments, unites, arbres, rochers), couleurs d'equipe, HUD, ennemis,
 * brouillard de guerre (regles et teinte), eau, simulation. Purement visuel, jamais enregistre. Le parametre vaut
 * aussi dans l'editeur (materiaux partages ; le couvert forestier y est celui du dernier plateau construit).
 *
 * Multiplicateurs : lineaires, appliques EN PLUS des teintes du rendu officiel (`?look=stylized`,
 * `?groundLook=meadow`, preset `atmospheric`) ; calibres pour ce rendu seulement. Couleurs `foliage`,
 * `berryLeaves`, `minimap` : absolues (sRGB).
 */
export type AmbianceId = 'sousbois' | 'cendres' | 'sousbois-nuit';
export const AMBIANCE_IDS: readonly AmbianceId[] = ['sousbois', 'cendres', 'sousbois-nuit'];

type Rgb = readonly [number, number, number];
type Rgba = readonly [number, number, number, number];

export interface AmbianceSettings {
  /** Nom affiche dans les comparaisons. */
  label: string;
  /** Teintes des materiaux du sol (multiplicateurs) : herbes, terres (chemins du village compris),
   *  sols mineraux (dalles, sol rocheux, sable, sol volcanique), flancs, autres surfaces (eau). */
  ground: { grass: Rgb; dirt: Rgb; mineral: Rgb; flank: Rgb; other: Rgb };
  /** Variantes de l'herbe (GROUND_LOOK_PARAMS.meadow, render/groundLook.ts), remplacees champ par
   *  champ : `tones` = herbe sombre (mousse), herbe seche, zone terreuse ; `shape` = taille des
   *  taches, douceur du bord, part des zones terreuses, mouchetis ; `cut` = seuils des trois champs
   *  (plus bas = plus frequent) ; `macro` = grandes zones ; `accents` = accents epars. */
  meadow: {
    tones: readonly [Rgb, Rgb, Rgb];
    shape: readonly [number, number, number, number];
    cut: readonly [number, number, number];
    macro: { light: number; dry: Rgb; accent: Rgb };
    accents: readonly [Rgba, Rgba, Rgba];
  };
  /** GRANDES NUANCES de l'herbe (par sommet, aucun detail fin) : un champ lisse de `period` cases fait passer
   *  l'herbe d'une teinte `a` a une teinte `b` (multiplicateurs) ; `amount` = part du passage. */
  broad: { period: number; a: Rgb; b: Rgb; amount: number };
  /** COUVERT FORESTIER (cases a moins de `radius` d'un arbre) : herbe teintee `tint` (mousse, ombre du couvert)
   *  et LITIERE (aiguilles, feuilles) : taches fines de teinte `litter` (rgb), part `litter[3]`, taille `grain`
   *  (cases ; jamais sous 0,25 : pas de scintillement a la hauteur de jeu). */
  canopy: { radius: number; tint: Rgb; litter: Rgba; grain: number };
  /** CHEMINS DU VILLAGE (terre battue de la carte et des batiments) face a la terre SAUVAGE : teinte `tint`
   *  (plus claire, tassee), plaques et accents de la terre attenues de `calm` (0..1) : surface entretenue. */
  packedPath: { tint: Rgb; calm: number };
  /** Plaques de la terre (GROUND_LOOK_PARAMS.rich.dirt) et ses accents (living.dirtAccents). `shape` : taille,
   *  douceur, part du ton 3, mouchetis (terre sauvage plus irreguliere). */
  dirt: {
    tones: readonly [Rgb, Rgb, Rgb];
    shape: readonly [number, number, number, number];
    macro: { light: number; dry: Rgb; accent: Rgb };
    accents: readonly [Rgba, Rgba, Rgba];
  };
  /** Bordure de contact de l'herbe face a une autre matiere (SURFACE_BORDER_TINTS.herbe). */
  grassBorder: Rgb;
  /** Transition herbe / terre (SURFACE_ORGANIC_EDGES, render/surfaceBlend.ts) : teintes de l'herbe le long
   *  d'une terre et de la terre le long d'une herbe (contact etroit, zone plus large). */
  edges: { grassByDirt: { contact: Rgb; zone: Rgb }; dirtByGrass: { contact: Rgb; zone: Rgb } };
  /** Roche des parois (ReliefParams, render/reliefLook.ts) : couleurs lineaires. */
  rock: { soil: Rgb; rockWarm: Rgb; rockCool: Rgb; facetJitter: number; footShade: number };
  /** Teinte des touffes d'herbe (multiplicateur, en plus de celle du preset visuel). */
  tufts: Rgb;
  /** VEGETATION des modeles Kenney (couleurs sRGB absolues, appliquees aux materiaux au chargement) : feuillus
   *  (une couleur par modele, tiree de la liste par son nom : variations mesurees entre silhouettes), coniferes,
   *  troncs (clair, sombre), petites plantes et tiges des fleurs. */
  foliage: { leaves: readonly number[]; needles: readonly number[]; bark: number; barkDark: number; plants: number };
  /** Vignettes du HUD (render/hudThumbnails.ts) : eclairage de PRESENTATION fixe, independant de la scene ; les
   *  feuillages, troncs et plantes recolores (`foliage`) y sont eclaircis de ce facteur, pour rester lisibles sur
   *  le fond sombre du panneau (2026-11-27 : vignette d'arbre trop sombre). 1 : tels quels. */
  thumbnailLift: number;
  /** FENETRES ALLUMEES (2026-11-28, G76 ; render/windowGlow.ts) : emission ambree des vitres des batiments du joueur
   *  termines (couleur sRGB, intensite). Absent : fenetres eteintes. */
  windows?: { color: number; intensity: number };
  /** CHEMINS EN HABILLAGE CONTINU (2026-11-29, G77 ; render/pathMask.ts) : terre du village dessinee d'apres sa forme
   *  continue (bord regulier, abords compacts) au lieu des cases de la carte. Absent : cases de la carte. */
  pathMask?: true;
  /** Feuillage des buissons de baies (sombre, moyen, clair ; buisson cueilli : idem) et baies (vive, profonde) :
   *  un rouge plus franc que le rendu officiel, pour rester reconnaissable sous une lumiere plus sombre. */
  berryLeaves: { full: readonly [number, number, number]; empty: readonly [number, number, number]; berries: readonly [number, number] };
  /** Lumieres : couleurs, et multiplicateurs des intensites du preset visuel en place. */
  light: {
    hemisphereSky: number;
    hemisphereGround: number;
    hemisphere: number;
    sunColor: number;
    sun: number;
    fillColor: number;
    fill: number;
  };
  /** Sources chaudes du village (render/warmLights.ts) : multiplicateur d'intensite et de portee. */
  warm: { intensity: number; distance: number };
  /** Brume de distance (THREE.Fog) et fond : couleur, debut et fin du fondu (cases), fond. */
  atmosphere: { color: number; near: number; far: number; background: number };
  /** Nappes de brume : couleur et force de la brume basse, couleur des nappes aeriennes. */
  mist: { color: number; strength: number; clouds: number };
  /** Fond de la minimap (sRGB 0..255) : herbe, terre, sable, mineral, sol volcanique ; foret (lisiere, masse,
   *  coeur). Eau, lave, vide et symboles : inchanges. */
  minimap: { grass: Rgb; dirt: Rgb; sand: Rgb; mineral: Rgb; volcano: Rgb; forestEdge: Rgb; forest: Rgb; forestCore: Rgb };
}

export const AMBIANCE_SETTINGS: Readonly<Record<AmbianceId, AmbianceSettings>> = {
  // SOUS-BOIS CREPUSCULAIRE : herbe olive sourd, grandes nuances entre vert froid et olive ; sous le couvert,
  // mousse plus sombre et litiere brun-roux d'aiguilles et de feuilles. Terre sauvage brun grise et irreguliere ;
  // chemins du village plus clairs et plus lisses (tasses). Roche ardoise, lumiere froide, foyers chauds renforces.
  sousbois: {
    label: 'Sous-bois crepusculaire',
    ground: {
      grass: [0.98, 0.6, 1.05],
      dirt: [0.46, 0.55, 0.77],
      mineral: [0.7, 0.76, 0.86],
      flank: [0.5, 0.56, 0.7],
      other: [0.7, 0.78, 0.86],
    },
    meadow: {
      tones: [[0.68, 0.84, 0.84], [1.18, 1.1, 0.86], [1.42, 1.06, 1.26]],
      shape: [6.5, 0.06, 0.8, 0.024],
      cut: [0.14, 0.34, 0.54],
      macro: { light: 0.2, dry: [0.08, 0.03, -0.04], accent: [0, 0, 0] },
      accents: [[1.08, 1.02, 0.9, 0], [1.08, 1.08, 1.04, 0], [1.2, 1.04, 1.08, 0]],
    },
    broad: { period: 26, a: [0.9, 0.98, 1.08], b: [1.1, 1.03, 0.86], amount: 1 },
    canopy: { radius: 2.2, tint: [0.62, 0.77, 0.74], litter: [1.75, 1.1, 0.6, 0.6], grain: 0.34 },
    packedPath: { tint: [1.13, 1.1, 1.06], calm: 0.75 },
    dirt: {
      tones: [[0.84, 0.83, 0.85], [1.12, 1.1, 1.05], [0.9, 0.92, 0.98]],
      shape: [2.8, 0.08, 0.75, 0.045],
      macro: { light: 0.22, dry: [0.06, 0.06, 0.08], accent: [0.1, 0.1, 0.12] },
      accents: [[0.8, 0.78, 0.8, 0.6], [1.12, 1.12, 1.14, 0], [0.88, 0.92, 0.98, 0]],
    },
    grassBorder: [0.78, 0.8, 0.78],
    edges: { grassByDirt: { contact: [1.08, 0.94, 0.9], zone: [1.06, 0.98, 0.92] }, dirtByGrass: { contact: [0.8, 0.78, 0.78], zone: [0.93, 0.92, 0.92] } },
    rock: { soil: [0.22, 0.19, 0.15], rockWarm: [0.31, 0.33, 0.35], rockCool: [0.22, 0.26, 0.31], facetJitter: 0.12, footShade: 0.68 },
    tufts: [0.88, 0.6, 1.0],
    foliage: {
      leaves: [0x9cb874, 0x8ab484, 0xa4b470, 0x84ac90, 0x96b070],
      needles: [0x88b49c, 0x80ae94, 0x8eb8a0],
      bark: 0xb88a68,
      barkDark: 0x9a7460,
      plants: 0x8fae70,
    },
    thumbnailLift: 1.5,
    berryLeaves: { full: [0x30502f, 0x4c6e40, 0x789656], empty: [0x4b4c30, 0x6a6c42, 0x8a8c58], berries: [0xff3048, 0xcc1832] },
    light: { hemisphereSky: 0xa9bdd6, hemisphereGround: 0x3a4234, hemisphere: 0.86, sunColor: 0xf2e8d4, sun: 0.8, fillColor: 0xa6bbd8, fill: 0.9 },
    warm: { intensity: 1.35, distance: 1.2 },
    atmosphere: { color: 0x596a6c, near: 4, far: 64, background: 0x333d40 },
    mist: { color: 0x82949a, strength: 0.95, clouds: 0x9cadb0 },
    minimap: { grass: [76, 96, 64], dirt: [156, 134, 104], sand: [176, 164, 128], mineral: [112, 118, 124], volcano: [70, 56, 54], forestEdge: [18, 34, 28], forest: [30, 54, 42], forestCore: [40, 66, 50] },
  },
  // TERRES CENDREES : tapis sec gris-kaki, grandes nuances entre gris et kaki ; sous le couvert, cendre et brindilles
  // grises, sans mousse verte. Terre gris-brun plus claire et plus irreguliere ; chemins plus clairs et lisses.
  // Roche neutre plus contrastee, vegetation terne, soleil pale un peu plus present (ombres plus lisibles).
  cendres: {
    label: 'Terres cendrees',
    ground: {
      grass: [1.23, 0.56, 1.94],
      dirt: [0.66, 0.95, 1.63],
      mineral: [0.8, 0.77, 0.74],
      flank: [0.6, 0.62, 0.7],
      other: [0.72, 0.75, 0.78],
    },
    meadow: {
      tones: [[0.76, 0.8, 0.8], [1.18, 1.12, 0.92], [1.5, 1.34, 1.55]],
      shape: [5.5, 0.05, 0.95, 0.03],
      cut: [0.18, 0.28, 0.36],
      macro: { light: 0.26, dry: [0.08, 0.04, -0.04], accent: [0, 0, 0] },
      accents: [[1.12, 1.06, 0.9, 0], [1.1, 1.1, 1.08, 0], [1.22, 1.12, 1.18, 0]],
    },
    broad: { period: 30, a: [0.96, 0.97, 1.02], b: [1.08, 1.04, 0.9], amount: 1 },
    canopy: { radius: 2, tint: [0.78, 0.78, 0.76], litter: [1.38, 1.22, 1.05, 0.5], grain: 0.36 },
    packedPath: { tint: [1.1, 1.08, 1.05], calm: 0.7 },
    dirt: {
      tones: [[0.8, 0.79, 0.8], [1.15, 1.13, 1.1], [0.88, 0.88, 0.93]],
      shape: [2.6, 0.08, 0.8, 0.05],
      macro: { light: 0.3, dry: [0.06, 0.05, 0.05], accent: [0.1, 0.1, 0.12] },
      accents: [[0.76, 0.75, 0.77, 0.6], [1.16, 1.15, 1.14, 0], [0.86, 0.86, 0.9, 0]],
    },
    grassBorder: [0.8, 0.79, 0.76],
    edges: { grassByDirt: { contact: [1.14, 1.06, 1.0], zone: [1.1, 1.04, 0.96] }, dirtByGrass: { contact: [0.84, 0.82, 0.8], zone: [0.95, 0.94, 0.93] } },
    rock: { soil: [0.3, 0.26, 0.22], rockWarm: [0.42, 0.38, 0.33], rockCool: [0.3, 0.29, 0.29], facetJitter: 0.17, footShade: 0.62 },
    tufts: [1.6, 0.68, 1.4],
    foliage: {
      leaves: [0xa9ac7c, 0x9ea282, 0xb2aa78, 0x98a184, 0xa8a272],
      needles: [0x98aa92, 0x90a28a, 0x9eaa94],
      bark: 0xa88e78,
      barkDark: 0x8c7868,
      plants: 0xa8a67c,
    },
    thumbnailLift: 1.3,
    berryLeaves: { full: [0x3e4a34, 0x5e6a46, 0x8a9062], empty: [0x524c3a, 0x726a50, 0x948a68], berries: [0xff3048, 0xcc1832] },
    light: { hemisphereSky: 0xc6c8cc, hemisphereGround: 0x4a443c, hemisphere: 0.74, sunColor: 0xf7ecd8, sun: 0.98, fillColor: 0xb9bcc4, fill: 0.84 },
    warm: { intensity: 1.2, distance: 1.1 },
    atmosphere: { color: 0x7d7872, near: 5, far: 66, background: 0x403c38 },
    mist: { color: 0x9e9a92, strength: 0.85, clouds: 0xaca8a0 },
    minimap: { grass: [118, 114, 88], dirt: [172, 154, 124], sand: [186, 172, 138], mineral: [126, 124, 120], volcano: [76, 62, 58], forestEdge: [30, 34, 28], forest: [52, 58, 46], forestCore: [64, 70, 54] },
  },
  // SOUS-BOIS DE NUIT : la palette du Sous-bois, sous la lune. Lumiere principale froide (bleu-gris desature) qui
  // garde les ombres et le modele des volumes ; lumiere diffuse reduite (contraste) ; sols plus sombres, terres brun
  // froid grise, chemins encore distincts de l'herbe mais sans eclat ; feuillages un peu plus clairs que le jour pour
  // ne pas devenir des masses noires. Brume de distance, fond et nappes bleu nuit. Foyers chauds du village forts et
  // plus etendus (transition progressive vers le froid). Minimap : meme palette, plus claire que la scene.
  'sousbois-nuit': {
    label: 'Sous-bois de nuit',
    ground: {
      grass: [0.86, 0.6, 1.02],
      dirt: [0.34, 0.4, 0.58],
      mineral: [0.56, 0.62, 0.74],
      flank: [0.42, 0.48, 0.62],
      other: [0.6, 0.68, 0.8],
    },
    meadow: {
      tones: [[0.7, 0.84, 0.86], [1.12, 1.08, 0.9], [1.34, 1.04, 1.22]],
      shape: [6.5, 0.06, 0.8, 0.024],
      cut: [0.14, 0.34, 0.54],
      macro: { light: 0.2, dry: [0.06, 0.03, -0.03], accent: [0, 0, 0] },
      accents: [[1.06, 1.02, 0.94, 0], [1.06, 1.06, 1.04, 0], [1.14, 1.04, 1.08, 0]],
    },
    broad: { period: 26, a: [0.9, 0.98, 1.1], b: [1.06, 1.02, 0.9], amount: 1 },
    canopy: { radius: 2.2, tint: [0.64, 0.76, 0.76], litter: [1.55, 1.08, 0.7, 0.5], grain: 0.34 },
    packedPath: { tint: [1.06, 1.06, 1.06], calm: 0.75 },
    dirt: {
      tones: [[0.84, 0.84, 0.88], [1.1, 1.1, 1.08], [0.9, 0.93, 1.0]],
      shape: [2.8, 0.08, 0.75, 0.045],
      macro: { light: 0.2, dry: [0.04, 0.05, 0.08], accent: [0.08, 0.09, 0.12] },
      accents: [[0.8, 0.8, 0.84, 0.6], [1.1, 1.1, 1.12, 0], [0.88, 0.92, 1.0, 0]],
    },
    grassBorder: [0.8, 0.82, 0.84],
    edges: { grassByDirt: { contact: [1.04, 0.96, 0.94], zone: [1.03, 0.99, 0.96] }, dirtByGrass: { contact: [0.82, 0.82, 0.84], zone: [0.94, 0.94, 0.95] } },
    rock: { soil: [0.16, 0.15, 0.14], rockWarm: [0.26, 0.29, 0.33], rockCool: [0.19, 0.23, 0.29], facetJitter: 0.12, footShade: 0.64 },
    tufts: [0.8, 0.6, 1.02],
    foliage: {
      leaves: [0xa8c486, 0x98be90, 0xb0c080, 0x92b89c, 0xa2bc80],
      needles: [0x96c0aa, 0x8eb8a2, 0x9cc4ae],
      bark: 0xc09478,
      barkDark: 0xa48070,
      plants: 0x9cba80,
    },
    thumbnailLift: 1.4,
    windows: { color: 0xffa94d, intensity: 1.5 },
    pathMask: true,
    berryLeaves: { full: [0x34562f, 0x527648, 0x80a060], empty: [0x4b4c30, 0x6a6c42, 0x8a8c58], berries: [0xff3a52, 0xd8203a] },
    light: { hemisphereSky: 0x7b8ba8, hemisphereGround: 0x262b32, hemisphere: 0.56, sunColor: 0xa8bbdc, sun: 0.66, fillColor: 0x7486a6, fill: 0.52 },
    warm: { intensity: 2.3, distance: 1.6 },
    atmosphere: { color: 0x1b2330, near: 4, far: 60, background: 0x0c1016 },
    mist: { color: 0x3a4a5e, strength: 0.85, clouds: 0x445468 },
    minimap: { grass: [62, 82, 72], dirt: [132, 120, 104], sand: [150, 142, 120], mineral: [104, 112, 122], volcano: [62, 50, 50], forestEdge: [14, 26, 24], forest: [24, 44, 38], forestCore: [32, 54, 46] },
  },
};

const urlId = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('ambiance') : null;
const activeId = AMBIANCE_IDS.find((id) => id === urlId);
const active: AmbianceSettings | null = activeId ? AMBIANCE_SETTINGS[activeId] : null;

/** Proposition d'essai demandee par `?ambiance=`, ou null (rendu officiel, aucun reglage applique). */
export function ambiance(): AmbianceSettings | null {
  return active;
}

/** Identifiant de cette proposition (`?ambiance=`), ou null. */
export function ambianceId(): AmbianceId | null {
  return activeId ?? null;
}
