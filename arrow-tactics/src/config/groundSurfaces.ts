import { cellKey } from './mapDef';

/**
 * Surfaces de sol PEIGNABLES (outil Surface de l'editeur, 2026-10-29) :
 * SOURCE UNIQUE de leurs identifiants, libelles (`label` complet, `short`
 * dans la liste de l'editeur, sous le nom de sa section), familles et
 * textures, lue par l'editeur (liste, vignettes), la sauvegarde (validation
 * des identifiants) et le rendu (render/groundSurfaces.ts). Purement visuel :
 * une surface n'habille que le DESSUS d'une case existante — jamais sa
 * hauteur, sa pente, son territoire ni ses regles de pose. EXCEPTION, l'eau
 * (2026-11-01, voir isWaterSurface) : une case d'eau est infranchissable a
 * pied et interdite a la pose, sans bloquer les tirs.
 *
 * Textures : PNG generes par tools/ground-textures/generate.mjs dans
 * public/textures/ground/variants/.
 */
export const GROUND_TEXTURES = [
  { id: 'herbe-classique', label: 'Herbe classique', short: 'Classique', category: 'herbe', file: 'herbe-classique.png', tiles: 2 },
  { id: 'herbe-prairie', label: 'Herbe prairie', short: 'Prairie', category: 'herbe', file: 'herbe-prairie.png', tiles: 2 },
  { id: 'herbe-dense', label: 'Herbe dense', short: 'Dense', category: 'herbe', file: 'herbe-dense.png', tiles: 2 },
  { id: 'herbe-stylisee', label: 'Herbe stylisée', short: 'Stylisée', category: 'herbe', file: 'herbe-stylisee.png', tiles: 2 },
  { id: 'herbe-pixel-touffes', label: 'Herbe pixel touffes', short: 'Pixel touffes', category: 'herbe', file: 'herbe-pixel-touffes.png', tiles: 2, nearest: true },
  { id: 'herbe-pixel-net', label: 'Herbe pixel nette', short: 'Pixel nette', category: 'herbe', file: 'herbe-pixel-net.png', tiles: 2, nearest: true },
  { id: 'terre-battue', label: 'Terre battue', short: 'Terre battue', category: 'terre', file: 'terre-battue.png', tiles: 2 },
  { id: 'mixte-taches', label: 'Mixte taches', short: 'Taches', category: 'mixte', file: 'mixte-taches.png', tiles: 4 },
  { id: 'mixte-usee', label: 'Mixte usée', short: 'Usée', category: 'mixte', file: 'mixte-usee.png', tiles: 4 },
  // Dessinee pour les FLANCS (strates horizontales le long d'une falaise) :
  // sur un dessus de case, elle donne des rayures. Peignable seulement dans
  // la section Experimental de l'editeur.
  { id: 'terre-strates', label: 'Terre strates', short: 'Terre strates', category: 'experimental', file: 'terre-strates.png', tiles: 2 },
  // Catalogue elargi (2026-10-31). Lave : rendu seulement. Eau : toute
  // surface de la famille `eau` bloque le deplacement (isWaterSurface) ;
  // une nouvelle variante d'eau = une entree de plus dans cette famille.
  { id: 'paves-gris', label: 'Pavés gris', short: 'Pavés', category: 'mineral', file: 'paves-gris.png', tiles: 2 },
  { id: 'sable', label: 'Sable', short: 'Sable', category: 'mineral', file: 'sable.png', tiles: 2 },
  { id: 'roche-sol', label: 'Sol rocheux', short: 'Roche', category: 'mineral', file: 'roche-sol.png', tiles: 2 },
  { id: 'sol-volcanique', label: 'Sol volcanique', short: 'Volcan', category: 'volcan', file: 'sol-volcanique.png', tiles: 2 },
  { id: 'lave', label: 'Lave', short: 'Lave', category: 'volcan', file: 'lave.png', tiles: 2 },
  { id: 'eau', label: 'Eau', short: 'Eau', category: 'eau', file: 'eau.png', tiles: 4 },
  // GUE (2026-11-24, G83) : eau PEU PROFONDE, PRATICABLE a pied (hors de la famille `eau` : isWaterSurface faux),
  // interdite a la construction (isFordSurface). Rendue par le shader de l'eau, fond visible (render/groundLook.ts).
  { id: 'eau-gue', label: 'Gué (eau peu profonde, praticable)', short: 'Gué', category: 'gue', file: 'eau.png', tiles: 4 },
  // MATIERES (2026-11-24, G82, choix d'Antoine) : la gamme de sols G80 (18 sols valides) et l'herbe d'essai G79,
  // peintes comme toute surface. Chacune s'affiche avec SA texture et SA teinte (`matiere.tint`, lineaire), comme dans
  // l'essai `?matieres=` (render/groundDemo.ts) : render/groundLook.ts applyMatiere, aucune variation `living`.
  // `dir` : dossier de la texture sous public/textures/ground/ (defaut : variants). `matiere.minimap` : classe de sol
  // de la minimap. Identifiants STABLES (cartes enregistrees) : ne jamais les renommer ni les retirer.
  // G83 : motif G79 et ses trois declinaisons (M1 a M3, meme dessin, meme teinte que l'herbe d'essai) dans leur famille.
  { id: 'sol-g79-herbe-mousse', label: "Herbe d'essai G79", short: "G79 Herbe d'essai", category: 'sol-motif', file: 'herbe-mousse.png', dir: 'matieres', tiles: 4, matiere: { tint: [1.55, 1.6, 1.42], minimap: 'grass' } },
  { id: 'sol-m1-prairie-verdoyante', label: 'Prairie verdoyante (motif G79)', short: 'M1 Prairie verdoyante', category: 'sol-motif', file: 'g79-verdoyante.png', dir: 'matieres', tiles: 4, matiere: { tint: [1.55, 1.6, 1.42], minimap: 'grass' } },
  { id: 'sol-m2-prairie-naturelle', label: 'Prairie naturelle (motif G79)', short: 'M2 Prairie naturelle', category: 'sol-motif', file: 'g79-naturelle.png', dir: 'matieres', tiles: 4, matiere: { tint: [1.55, 1.6, 1.42], minimap: 'grass' } },
  { id: 'sol-m3-prairie-seche', label: 'Prairie sèche (motif G79)', short: 'M3 Prairie sèche', category: 'sol-motif', file: 'g79-seche.png', dir: 'matieres', tiles: 4, matiere: { tint: [1.55, 1.6, 1.42], minimap: 'grass' } },
  { id: 'sol-h1-vert-frais', label: 'Vert frais', short: 'H1 Vert frais', category: 'sol-herbe', file: 'h1-vert-frais.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'grass' } },
  { id: 'sol-h2-vert-prairie', label: 'Vert prairie', short: 'H2 Vert prairie', category: 'sol-herbe', file: 'h2-vert-prairie.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'grass' } },
  { id: 'sol-h3-vert-profond', label: 'Vert profond', short: 'H3 Vert profond', category: 'sol-herbe', file: 'h3-vert-profond.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'grass' } },
  { id: 'sol-h4-vert-olive', label: 'Vert olive', short: 'H4 Vert olive', category: 'sol-herbe', file: 'h4-vert-olive.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'grass' } },
  { id: 'sol-h5-vert-sec', label: 'Vert sec', short: 'H5 Vert sec', category: 'sol-herbe', file: 'h5-vert-sec.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'grass' } },
  { id: 'sol-h6-vert-pale', label: 'Vert pâle', short: 'H6 Vert pâle', category: 'sol-herbe', file: 'h6-vert-pale.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'grass' } },
  { id: 'sol-t1-herbe-terre-brune', label: 'Herbe dominante, terre brune', short: 'T1 Herbe, terre brune', category: 'sol-terre', file: 't1-herbe-terre-brune.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'grass' } },
  { id: 'sol-t2-herbe-terre-chaude', label: 'Herbe dominante, terre chaude', short: 'T2 Herbe, terre chaude', category: 'sol-terre', file: 't2-herbe-terre-chaude.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'grass' } },
  { id: 'sol-t3-melange-terre-brune', label: 'Mélange équilibré, terre brune', short: 'T3 Mélange, terre brune', category: 'sol-terre', file: 't3-melange-terre-brune.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'grass' } },
  { id: 'sol-t4-melange-terre-chaude', label: 'Mélange équilibré, terre chaude', short: 'T4 Mélange, terre chaude', category: 'sol-terre', file: 't4-melange-terre-chaude.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'grass' } },
  { id: 'sol-t5-terre-brune', label: 'Terre brune dominante', short: 'T5 Terre brune', category: 'sol-terre', file: 't5-terre-brune.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'dirt' } },
  { id: 'sol-t6-terre-chaude', label: 'Terre chaude dominante', short: 'T6 Terre chaude', category: 'sol-terre', file: 't6-terre-chaude.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'dirt' } },
  { id: 'sol-s1-herbe-sable-beige', label: 'Herbe sur sable beige', short: 'S1 Herbe, sable beige', category: 'sol-sable', file: 's1-herbe-sable-beige.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'grass' } },
  { id: 'sol-s2-herbe-sable-dore', label: 'Herbe sur sable doré', short: 'S2 Herbe, sable doré', category: 'sol-sable', file: 's2-herbe-sable-dore.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'grass' } },
  { id: 'sol-s3-clairsemee-sable-beige', label: 'Herbe clairsemée, sable beige', short: 'S3 Clairsemée, beige', category: 'sol-sable', file: 's3-clairsemee-sable-beige.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'sand' } },
  { id: 'sol-s4-clairsemee-sable-dore', label: 'Herbe clairsemée, sable doré', short: 'S4 Clairsemée, dorée', category: 'sol-sable', file: 's4-clairsemee-sable-dore.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'sand' } },
  { id: 'sol-s5-sable-beige', label: 'Sable beige dominant', short: 'S5 Sable beige', category: 'sol-sable', file: 's5-sable-beige.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'sand' } },
  { id: 'sol-s6-sable-dore', label: 'Sable doré dominant', short: 'S6 Sable doré', category: 'sol-sable', file: 's6-sable-dore.png', dir: 'gamme', tiles: 4, matiere: { tint: [1, 1, 1], minimap: 'sand' } },
] as const;

/** Identifiant STABLE d'une surface : seule valeur ecrite dans une carte
 *  (MapDef.surfaceCells), jamais le libelle. */
export type GroundTextureId = (typeof GROUND_TEXTURES)[number]['id'];

export type GroundTextureCategory = (typeof GROUND_TEXTURES)[number]['category'];

/** Sections de la liste de l'editeur, dans l'ordre d'affichage. */
export const GROUND_TEXTURE_CATEGORIES: readonly { id: GroundTextureCategory; label: string }[] = [
  { id: 'herbe', label: 'Herbe' },
  { id: 'terre', label: 'Terre' },
  { id: 'mixte', label: 'Mixte' },
  { id: 'mineral', label: 'Pierre et sable' },
  { id: 'volcan', label: 'Volcanique' },
  { id: 'eau', label: 'Eau' },
  { id: 'gue', label: 'Gué' },
  { id: 'experimental', label: 'Expérimental' },
  { id: 'sol-herbe', label: 'Matières : herbes' },
  { id: 'sol-terre', label: 'Matières : herbes terreuses' },
  { id: 'sol-sable', label: 'Matières : herbes sableuses et sables' },
  { id: 'sol-motif', label: 'Matières : motif G79 et déclinaisons' },
];

/** Une MATIERE (gamme G80, herbe G79 ; G82) : surface peinte rendue avec sa texture et sa teinte. */
export interface GroundMatiere {
  /** Teinte (lineaire) de la texture. */
  tint: readonly [number, number, number];
  /** Classe de sol de la minimap (ui/minimap.ts). */
  minimap: 'grass' | 'dirt' | 'sand';
}

/** Matiere de la surface `id`, ou null (surface ordinaire). */
export function groundMatiere(id: string): GroundMatiere | null {
  const t = GROUND_TEXTURES.find((v) => v.id === id);
  return t && 'matiere' in t ? t.matiere : null;
}

/** Dossier de la texture d'une surface sous public/textures/ground/ (`variants` par defaut). */
export function groundTextureDir(t: (typeof GROUND_TEXTURES)[number]): string {
  return 'dir' in t ? t.dir : 'variants';
}

/** Sections MATIERES de l'outil Surface (G82 ; familles revues le 2026-11-24, G83, demande d'Antoine), sous la palette
 *  simplifiee du rendu par defaut (editor/editorUI.ts). LISTES EXPLICITES : c'est la PALETTE (ce que l'editeur
 *  propose), distincte du CATALOGUE (GROUND_TEXTURES, ce qu'une carte peut contenir et que le rendu sait dessiner).
 *  Retirer une matiere de la palette = la retirer d'ici seulement : son entree du catalogue reste, et toute carte
 *  qui l'utilise se charge, se rend et s'enregistre telle quelle (test tests/game/sols-editeur-jeu.cjs). */
export const GROUND_MATIERE_SECTIONS: readonly { label: string; ids: readonly GroundTextureId[] }[] = [
  { label: 'Herbes', ids: ['sol-h1-vert-frais', 'sol-h2-vert-prairie', 'sol-h3-vert-profond', 'sol-h4-vert-olive', 'sol-h5-vert-sec', 'sol-h6-vert-pale'] },
  { label: 'Herbes terreuses', ids: ['sol-t1-herbe-terre-brune', 'sol-t2-herbe-terre-chaude', 'sol-t3-melange-terre-brune', 'sol-t4-melange-terre-chaude', 'sol-t5-terre-brune', 'sol-t6-terre-chaude'] },
  { label: 'Herbes sableuses et sables', ids: ['sol-s1-herbe-sable-beige', 'sol-s2-herbe-sable-dore', 'sol-s3-clairsemee-sable-beige', 'sol-s4-clairsemee-sable-dore', 'sol-s5-sable-beige', 'sol-s6-sable-dore'] },
  { label: 'Motif G79 et déclinaisons', ids: ['sol-g79-herbe-mousse', 'sol-m1-prairie-verdoyante', 'sol-m2-prairie-naturelle', 'sol-m3-prairie-seche'] },
];

/** Palette SIMPLIFIEE de l'outil Surface (rendu `?groundLook=living`,
 *  render/groundLook.ts, 2026-10-30) : une herbe et deux de ses etats, une
 *  terre, dans l'ordre d'affichage ; puis le catalogue elargi (2026-10-31 :
 *  paves, sable, roche, sol volcanique, lave). L'eau a sa propre section
 *  (WATER_SURFACE_IDS, toutes ses variantes). Les autres identifiants
 *  (herbes stylisee et pixel, mixtes, terre en strates, reservee aux flancs)
 *  restent valides : une carte qui les contient se charge, se rend et
 *  s'enregistre telle quelle ; ils ne sont seulement plus proposes. */
export const GROUND_SURFACE_PALETTE: readonly { id: GroundTextureId; label: string; hint: string }[] = [
  { id: 'herbe-classique', label: 'Herbe', hint: 'Herbe : la matière de base du sol' },
  { id: 'herbe-dense', label: 'Herbe dense', hint: 'La même herbe, plus sombre et plus riche (sous-bois, zones grasses)' },
  { id: 'herbe-prairie', label: 'Prairie claire', hint: 'La même herbe, plus claire et plus sèche (zones exposées, abords usés)' },
  { id: 'terre-battue', label: 'Terre battue', hint: 'Chemins, cours, abords des bâtiments' },
  { id: 'paves-gris', label: 'Pavés', hint: 'Chemins construits, places, abords des bâtiments' },
  { id: 'sable', label: 'Sable', hint: 'Plages, berges, zones sèches' },
  { id: 'roche-sol', label: 'Sol rocheux', hint: 'Abords des falaises, hauteurs, éboulis' },
  { id: 'sol-volcanique', label: 'Sol volcanique', hint: 'Basalte et cendre' },
  { id: 'lave', label: 'Lave', hint: 'Lave (visuel seulement : elle ne bloque pas encore les unités)' },
];

const TEXTURE_IDS: ReadonlySet<string> = new Set(GROUND_TEXTURES.map((t) => t.id));

export function isGroundTextureId(value: unknown): value is GroundTextureId {
  return typeof value === 'string' && TEXTURE_IDS.has(value);
}

/** Variantes d'EAU : toutes les surfaces de la famille `eau`, dans l'ordre
 *  du catalogue. Ajouter une variante (eau profonde, marais...) = une entree
 *  de GROUND_TEXTURES dans cette famille (et son rendu, voir
 *  render/groundSurfaces.ts) : regle de jeu, editeur et transitions la
 *  prennent automatiquement. */
export const WATER_SURFACE_IDS: readonly GroundTextureId[] = GROUND_TEXTURES.filter((t) => t.category === 'eau').map((t) => t.id);

const WATER_IDS: ReadonlySet<string> = new Set(WATER_SURFACE_IDS);

/** Vrai pour une surface d'eau : case infranchissable pour toute unite sans
 *  `UnitStats.canTraverseWater`, interdite a la pose (unites, batiments,
 *  murs, Baliste), transparente aux tirs. SOURCE UNIQUE de la regle,
 *  lue par la simulation (World.setMap), l'editeur et la preparation. */
export function isWaterSurface(id: string | undefined): boolean {
  return id !== undefined && WATER_IDS.has(id);
}

/** Vrai pour un GUE (2026-11-24, G83) : praticable a pied (aucun obstacle de simulation), mais interdit a la pose
 *  des batiments, murs et de la Baliste (comme l'eau), et rendu comme une eau peu profonde. */
export function isFordSurface(id: string | undefined): boolean {
  return id === 'eau-gue';
}

/** Eau profonde ou gue : surfaces rendues par le shader de l'eau (render/groundLook.ts). */
export function isLiquidWaterSurface(id: string | undefined): boolean {
  return isWaterSurface(id) || isFordSurface(id);
}

/** Cles (cellKey) des cases peintes d'une surface d'eau. */
export function waterCellKeys(cells: readonly SurfaceCellDef[] | undefined): Set<string> {
  const keys = new Set<string>();
  for (const c of cells ?? []) if (isWaterSurface(c.surface)) keys.add(cellKey(c.x, c.z));
  return keys;
}

/** Cles (cellKey) des cases d'eau ou de gue (G83) : regles de POSE (batiments, murs, Baliste, terre du village). */
export function liquidCellKeys(cells: readonly SurfaceCellDef[] | undefined): Set<string> {
  const keys = new Set<string>();
  for (const c of cells ?? []) if (isLiquidWaterSurface(c.surface)) keys.add(cellKey(c.x, c.z));
  return keys;
}

/** Case peinte d'une surface explicite (MapDef.surfaceCells), memes
 *  coordonnees que MapDef.cells. */
export interface SurfaceCellDef {
  x: number;
  z: number;
  surface: GroundTextureId;
}

/** Surface peinte par case (cle cellKey), pour le rendu. */
export function buildSurfaceIndex(cells: readonly SurfaceCellDef[] | undefined): Map<string, GroundTextureId> {
  return new Map((cells ?? []).map((c) => [cellKey(c.x, c.z), c.surface]));
}

/** Taille (cote, en cases) du pinceau Surface. 2026-11-24 (G83) : 2, 8 et 16 en plus (retouches, grandes etendues). */
export type SurfaceBrushSize = 1 | 2 | 4 | 8 | 16;
export const SURFACE_BRUSH_SIZES: readonly SurfaceBrushSize[] = [1, 2, 4, 8, 16];

/**
 * Forme du pinceau Surface (G83) : case (i, j) du carre `size × size` (case du monde (x, z)) peinte ou non. Jusqu'a 4,
 * carre plein ; 8 et 16, disque (les grandes etendues n'ont pas de coins droits). BORD NATUREL : au-dela de la moitie
 * du rayon, une case est peinte avec une probabilite qui decroit vers le bord, tiree d'un hachage de la case du MONDE
 * (jamais du trait) : repasser au meme endroit donne le meme bord, et les transitions organiques du rendu
 * (render/surfaceBlend.ts) en font une lisiere irreguliere plutot qu'un trait droit. Sans effet sous 4 cases.
 */
export function surfaceBrushKeeps(size: SurfaceBrushSize, natural: boolean, i: number, j: number, x: number, z: number): boolean {
  if (size <= 2 || (size === 4 && !natural)) return true;
  const c = (size - 1) / 2;
  const r = Math.hypot(i - c, j - c) / (size / 2);
  if (!natural) return r <= 1.02;
  if (r <= 0.55) return true;
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  const u = ((h >>> 0) % 10000) / 10000;
  const t = Math.min(1, Math.max(0, (r - 0.55) / 0.5));
  return u < 1 - t * t * (3 - 2 * t);
}

/** Case nord-ouest du carre `size × size` d'un pinceau Surface pose pres de
 *  (x, z) : carre pair centre sur l'intersection de grille la plus proche,
 *  carre impair sur la case sous le curseur (meme regle que reliefBrushOrigin). */
export function surfaceBrushOrigin(size: SurfaceBrushSize, x: number, z: number): { x: number; z: number } {
  if (size % 2 === 0) return { x: Math.round(x) - size / 2, z: Math.round(z) - size / 2 };
  return { x: Math.floor(x) - (size - 1) / 2, z: Math.floor(z) - (size - 1) / 2 };
}
