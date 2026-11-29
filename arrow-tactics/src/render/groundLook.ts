import * as THREE from 'three';
import { GROUND_TEXTURES, WATER_SURFACE_IDS, groundMatiere, groundTextureDir } from '../config/groundSurfaces';
import { GROUND_SURFACES, type GroundSurfaceId } from './groundSurfaces';
import { Rng } from '../core/rng';
import { lookSurfaceTint } from './look';
import { groundTextureUrl } from './textures';
import { applyContactShading } from './contactMap';
import { ambiance } from './ambiance';
import { obstacleBounds, type ObstacleDef } from '../config/constants';
import { resourceOfObstacle } from '../config/resourceNodes';
import { PATH_ELARGI, PATH_MASK_RANGE, pathMaskExperiment, pathMaskUniforms } from './pathMask';
import { groundDemoActive, groundDemoUniforms } from './groundDemo';
import { applyWater } from './waterField';
import { CHEMINS_DU_JEU, ESSAI_G84 } from './essaiG84';
import { ESSAI_MASQUE_APRES, ESSAI_MASQUE_AVANT } from './essaiSols';

/**
 * MATIERE DU SOL (`?groundLook=`, 2026-10-30) : le dessus du
 * sol lu comme une matiere plutot que comme un PNG repete. Purement visuel :
 * cartes, surfaces peintes, relief, pointage et jeu ne le voient jamais.
 *
 * - `baseline` (defaut) : le rendu actuel, rien n'est change.
 * - `macro` : herbes et terres prennent leur MATIERE PRINCIPALE (herbe
 *   classique, terre battue) a la couleur moyenne de la surface peinte (une
 *   herbe dense reste plus sombre, mais c'est la meme herbe), et une
 *   variation de grande echelle (4 a 12 cases) les eclaircit, les assombrit,
 *   les rechauffe ou les seche par larges zones douces : couleur de sommet
 *   calculee en coordonnees MONDE (meme point, meme valeur, quels que soient
 *   la case, le morceau, la pente ou la levre), jamais par case.
 * - `layered` : `macro`, plus une seconde lecture de la meme texture,
 *   tournee et beaucoup plus grande, melangee legerement (casse la
 *   repetition du motif ; seule modification du shader), et de rares
 *   accents larges (zones plus seches et plus claires).
 * - `living` (2026-10-30, seconde passe) : `layered`, plus :
 *   - UNE herbe : herbe par defaut, classique, dense, prairie (et les herbes
 *     ecartees) sont la meme matiere, sous une seule teinte du preset
 *     `?look=` (celle de l'herbe par defaut), dessinee d'un seul tenant. Dense
 *     et prairie sont des ETATS (plus sombre et plus riche ; plus claire et
 *     plus seche), portes par les sommets et dont le contour est bruite au
 *     pixel : aucune transition Irregular entre deux herbes. Meme chose pour
 *     les terres (terre par defaut = terre battue) ;
 *   - de rares ACCENTS (1,5 a 5 cases) : polygones doux epars, calcules au
 *     pixel en coordonnees monde (plaque seche, herbe plus claire, herbe
 *     usee ; terre tassee, plus claire, plus rouge), une meme maille pour
 *     l'herbe et la terre ;
 *   - une herbe un peu plus seche, par endroits, pres des terres (bord de
 *     chemin, abords d'une cour).
 *   Seul mode a une palette Surface simplifiee et des vignettes calculees
 *   (editor/editorUI.ts).
 *
 * - `rich` (2026-10-31, en comparaison) : `living`, plus des PLAQUES de
 *   matiere a l'interieur de chaque surface (deux champs de bruit deformes,
 *   seuilles en zones a bord net : herbe plus grasse, plus terne, plus
 *   terreuse ; terre plus seche, plus tassee, plus rouge ; etc.) et un leger
 *   mouchetis qui casse la repetition du motif, au pixel, en coordonnees
 *   monde (jamais par case).
 * - `organic` (2026-10-31, en comparaison avec `rich`) : `rich`, l'herbe un peu
 *   plus variee (ton rare terreux plutot que clair, deux tons principaux un
 *   peu plus ecartes) ; le reste identique. Va avec `?surfaceBlend=organic`.
 *
 * - `meadow` (2026-11-06, demande d'Antoine, direction officielle) : `rich`, l'herbe
 *   plus profonde et moins jaune (`GROUND_LOOK_PARAMS.meadow.base`), et quatre variantes
 *   de la meme herbe en taches irregulieres et un peu allongees, au pixel, en coordonnees
 *   monde : `grass` (sans multiplicateur), `grassDark` (nappes et petits amas),
 *   `grassDry` (plus clair et sec, plus rare), `grassEarth` (rares zones terreuses).
 *   Decalees selon la graine, attenuees autour du noyau du camp (setGroundVariation).
 *   Va avec les touffes instanciees (render/grassTufts.ts). `?groundLook=rich` rend le sol
 *   d'avant, sans touffes.
 *
 * Direction retenue (Antoine, 2026-10-30) : `living`, avec `?look=stylized`
 * (combinaison de reference). Le defaut reste `baseline` ; les autres
 * valeurs restent comme temoins de debug.
 *
 * Catalogue elargi (2026-10-31) : paves, sable, sol rocheux et sol volcanique
 * sont des matieres a part (seconde lecture et variation macro en `living`,
 * plaques en `rich`) ; eau et lave ont leur propre shader anime dans tous
 * les modes (applyGroundLayer, attachGroundClock).
 *
 * Les flancs et les textures ecartees (mixtes, terre en strates) ne sont pas
 * touches. Deterministe (hash de positions monde, jamais Math.random ; seule
 * l'animation de l'eau et de la lave suit l'horloge, rendu seulement).
 */
export type GroundLook = 'baseline' | 'macro' | 'layered' | 'living' | 'rich' | 'organic' | 'meadow';
export const GROUND_LOOKS: readonly GroundLook[] = ['baseline', 'macro', 'layered', 'living', 'rich', 'organic', 'meadow'];
let groundLook: GroundLook = 'baseline';

/** Matiere appliquee aux plateaux construits ensuite (main.ts : `?groundLook=`). */
export function setGroundLook(next: GroundLook): void {
  groundLook = next;
  renderDefs.clear();
}

/** Matiere courante. */
export function currentGroundLook(): GroundLook {
  return groundLook;
}

/** `living`, `rich`, `organic` ou `meadow` (meme base : herbes unifiees, etats, accents ;
 *  palette Surface simplifiee de l'editeur, editor/editorUI.ts). */
export function groundLookIsLiving(): boolean {
  return groundLook === 'living' || groundLook === 'rich' || groundLook === 'organic' || groundLook === 'meadow';
}

type Rgb = readonly [number, number, number];

const MAIN_GRASS: GroundSurfaceId = 'herbe-classique';
const MAIN_DIRT: GroundSurfaceId = 'terre-battue';
const GRASS_FAMILY: readonly GroundSurfaceId[] = ['grass', 'herbe-classique', 'herbe-prairie', 'herbe-dense', 'herbe-stylisee', 'herbe-pixel-net', 'herbe-pixel-touffes'];
const DIRT_FAMILY: readonly GroundSurfaceId[] = ['dirt', 'terre-battue'];
/** Matieres minerales du catalogue elargi (chacune la sienne). */
const MINERALS: readonly GroundSurfaceId[] = ['paves-gris', 'sable', 'roche-sol', 'sol-volcanique'];
/** Surfaces liquides : shader anime propre (toutes les variantes d'eau, lave). */
const LIQUIDS: readonly GroundSurfaceId[] = [...WATER_SURFACE_IDS, 'lave'];

/** Couleur moyenne LINEAIRE de chaque PNG (mesuree sur tous ses texels) : la
 *  matiere principale prend celle de la surface qu'elle remplace. A remesurer
 *  si un PNG change. */
const TEXTURE_MEAN: Partial<Record<GroundSurfaceId, Rgb>> = {
  grass: [0.0574, 0.173, 0.034],
  dirt: [0.1856, 0.0837, 0.0237],
  'herbe-classique': [0.0575, 0.1729, 0.034],
  'herbe-prairie': [0.0759, 0.2069, 0.0393],
  'herbe-dense': [0.0453, 0.1412, 0.0279],
  'herbe-stylisee': [0.0632, 0.1859, 0.036],
  'herbe-pixel-net': [0.0532, 0.1634, 0.0316],
  'herbe-pixel-touffes': [0.0552, 0.1681, 0.033],
  'terre-battue': [0.1969, 0.0963, 0.0359],
  'paves-gris': [0.2208, 0.202, 0.1728],
  sable: [0.6972, 0.549, 0.3034],
  'roche-sol': [0.2355, 0.223, 0.2005],
  'sol-volcanique': [0.0543, 0.0443, 0.0411],
};

/** Reglages (champs en cases ; amplitudes en fraction, lineaires). */
export const GROUND_LOOK_PARAMS = {
  /** Clarte : deux echelles melangees. */
  light: [
    { period: 9, angle: 0.52, salt: 1, weight: 0.7 },
    { period: 4.3, angle: 1.21, salt: 2, weight: 0.3 },
  ],
  /** Secheresse (plus chaud et plus clair d'un cote, plus vert de l'autre). */
  dry: { period: 12, angle: 2.03, salt: 3 },
  /** Accents de `layered` : larges taches rares (seuil doux sur le champ). */
  accent: { period: 14, angle: 0.87, salt: 4, from: 0.18, to: 0.45 },
  grass: { light: 0.32, dry: [0.22, 0.08, -0.18] as Rgb, accent: [0.16, 0.1, -0.08] as Rgb },
  dirt: { light: 0.24, dry: [0.08, 0.1, 0.15] as Rgb, accent: [0.1, 0.1, 0.12] as Rgb },
  /** Matieres minerales (`living`, `rich`) : variation plus discrete. */
  mineral: { light: 0.16, dry: [0.05, 0.04, 0.02] as Rgb, accent: [0, 0, 0] as Rgb },
  /** Seconde lecture de `layered` : echelle de la texture (plus petite =
   *  motif plus grand), rotation (radians), part du melange. */
  layer: { scale: 0.29, angle: 0.5, weight: 0.4 },
  /** `living` (multiplicateurs lineaires de la texture). */
  living: {
    /** Etats de l'herbe : dense (plus sombre, plus riche), prairie claire
     *  (plus claire, plus seche), usee pres d'une terre. */
    dense: [0.74, 0.82, 0.72] as Rgb,
    dry: [1.24, 1.14, 0.92] as Rgb,
    wear: [1.16, 1.06, 0.8] as Rgb,
    /** Portee (cases) de l'usure autour des cases de terre. */
    wearRadius: 1.5,
    /** Contour des etats : amplitude du seuil bruite, douceur ; usure :
     *  seuil moyen et son amplitude. */
    stateShape: [0.3, 0.18, 0.55, 0.25] as const,
    /** Accents : maille (cases), rotation de la maille (radians), part des
     *  accents a deux lobes, douceur du bord (cases) ; rayon (cases) et
     *  allongement, min et max. */
    accentShape: [5.5, 0.37, 0.65, 0.25] as const,
    accentSize: [0.8, 1.5, 1, 1.5] as const,
    /** Accents de l'herbe (plaque seche 40 %, herbe plus claire 35 %, herbe
     *  usee 25 %) et de la terre (tassee, plus claire, plus rouge) :
     *  multiplicateur et part de detail effacee ; presence (part des mailles
     *  qui en portent un) et poids des zones calmes. L'herbe en a peu et
     *  garde des zones calmes ; la terre, surface travaillee, en a plus. */
    grassAccents: [[1.24, 1.08, 0.58, 0], [1.2, 1.2, 1.08, 0], [1.5, 1.08, 1.2, 0]] as const,
    grassPresence: [0.9, 1] as const,
    dirtAccents: [[0.8, 0.78, 0.8, 0.6], [1.15, 1.15, 1.18, 0], [1.12, 0.9, 0.8, 0]] as const,
    dirtPresence: [0.8, 0] as const,
  },
  /** `rich` : plaques de matiere par famille. Trois tons (multiplicateurs
   *  lineaires : ton 1 et ton 2 de part et d'autre du champ principal, ton 3
   *  plus rare), puis forme : taille des plaques (cases), douceur du bord,
   *  part du ton 3, mouchetis (amplitude) ; seuils du champ pour les tons 1,
   *  2 et 3. Herbe et terre (calibrage du 2026-10-31) : seuils presque nuls,
   *  deux tons proches qui s'alternent par grandes formes calmes (environ 4
   *  cases), un ton clair (herbe) ou rouge (terre) plus rare. */
  rich: {
    grass: { tones: [[0.88, 0.99, 0.82], [1.13, 1.05, 0.76], [1.1, 1.09, 0.96]] as const, shape: [4.2, 0.08, 0.8, 0.035] as const, cut: [0.03, 0.03, 0.38] as const },
    dirt: { tones: [[0.88, 0.86, 0.85], [1.1, 1.07, 1.0], [1.12, 0.92, 0.82]] as const, shape: [3.2, 0.07, 0.7, 0.04] as const, cut: [0.03, 0.03, 0.38] as const },
    'paves-gris': { tones: [[1.08, 1.07, 1.05], [0.9, 0.99, 0.84], [1.03, 0.94, 0.86]] as const, shape: [2.2, 0.06, 0.6, 0.05] as const, cut: [0.16, 0.2, 0.38] as const },
    sable: { tones: [[1.06, 1.05, 1.02], [0.92, 0.9, 0.88], [1.05, 0.98, 0.9]] as const, shape: [3.6, 0.08, 0.5, 0.03] as const, cut: [0.05, 0.05, 0.4] as const },
    'roche-sol': { tones: [[1.08, 1.07, 1.05], [0.93, 1.02, 0.86], [0.85, 0.84, 0.86]] as const, shape: [2.4, 0.05, 0.6, 0.07] as const, cut: [0.16, 0.2, 0.38] as const },
    'sol-volcanique': { tones: [[1.22, 1.18, 1.14], [0.84, 0.82, 0.82], [1.22, 0.95, 0.84]] as const, shape: [2.8, 0.05, 0.6, 0.06] as const, cut: [0.16, 0.2, 0.38] as const },
  },
  /** `organic` : herbe de `rich` un peu plus variee (vert plus franc, olive plus chaud, ton rare terreux au lieu de
   *  clair, un peu plus rare) ; les autres matieres comme `rich`. */
  organicGrass: { tones: [[0.86, 0.99, 0.8], [1.15, 1.05, 0.74], [1.14, 0.93, 0.78]] as const, shape: [4.2, 0.08, 0.75, 0.035] as const, cut: [0.03, 0.03, 0.42] as const },
  /** `meadow` (valeurs PROVISOIRES, lineaires) : `base` multiplie la teinte du preset `?look=`
   *  (variante `grass`, vert plus profond, moins jaune). `tones` : `grassDark`, `grassDry`,
   *  `grassEarth`, multiplicateurs de `grass`. `shape` : taille des taches (cases), douceur du
   *  bord, part de `grassEarth`, mouchetis. `cut` : seuils des trois champs. `calm` : autour du
   *  centre du camp, part des variations gardee au centre, rayons (cases) ou elles reviennent.
   *  `macro` et `accents` : grandes zones et accents `living`, moins jaunes que ceux de `rich`. */
  meadow: {
    base: [0.74, 0.83, 0.95] as Rgb,
    tones: [[0.75, 0.84, 0.84], [1.15, 1.1, 0.86], [1.32, 1.03, 0.88]] as const,
    shape: [6.5, 0.05, 0.75, 0.022] as const,
    cut: [0.16, 0.32, 0.56] as const,
    calm: [0.35, 6.5, 12.5] as const,
    macro: { light: 0.2, dry: [0.1, 0.05, -0.06] as Rgb, accent: [0, 0, 0] as Rgb },
    accents: [[1.1, 1.03, 0.84, 0], [1.1, 1.1, 1.02, 0], [1.24, 1.03, 1.0, 0]] as const,
  },
};

/** PROPOSITIONS D'ESSAI `?ambiance=` (render/ambiance.ts, 2026-11-24, non retenues) : variantes de l'herbe `meadow`,
 *  plaques, grandes zones et accents de la terre, remplaces champ par champ. Sans ambiance : les objets de
 *  GROUND_LOOK_PARAMS eux-memes (rendu officiel inchange). */
const AMBIANCE = ambiance();
const MEADOW = AMBIANCE ? { ...GROUND_LOOK_PARAMS.meadow, ...AMBIANCE.meadow } : GROUND_LOOK_PARAMS.meadow;
const RICH_DIRT = AMBIANCE ? { ...GROUND_LOOK_PARAMS.rich.dirt, tones: AMBIANCE.dirt.tones, shape: AMBIANCE.dirt.shape } : GROUND_LOOK_PARAMS.rich.dirt;
const DIRT_MACRO = AMBIANCE ? AMBIANCE.dirt.macro : GROUND_LOOK_PARAMS.dirt;
const DIRT_ACCENTS = AMBIANCE ? AMBIANCE.dirt.accents : GROUND_LOOK_PARAMS.living.dirtAccents;

/** Couleur (lineaire) du chemin dessine par le masque continu (render/pathMask.ts) : celle de la terre battue rendue,
 *  teinte de chemin de l'ambiance comprise. */
export function pathDirtColor(): Rgb {
  const def = groundSurfaceDef(MAIN_DIRT);
  const tint = groundLookTint(MAIN_DIRT);
  const packed = AMBIANCE?.packedPath.tint ?? ONE;
  const dirtTone = AMBIANCE?.dirt.tones[1] ?? ONE;
  return [def.color[0] * tint[0] * packed[0] * dirtTone[0], def.color[1] * tint[1] * packed[1] * dirtTone[1], def.color[2] * tint[2] * packed[2] * dirtTone[2]];
}

/** Inverse de la couleur du materiau d'une herbe (secteur de demonstration : la texture d'essai remplace le produit
 *  texture x couleur du materiau). */
function groundDemoInvDiffuse(id: GroundSurfaceId): Rgb {
  const def = groundSurfaceDef(id);
  const tint = groundLookTint(id);
  return [1 / Math.max(1e-4, def.color[0] * tint[0]), 1 / Math.max(1e-4, def.color[1] * tint[1]), 1 / Math.max(1e-4, def.color[2] * tint[2])];
}

/** Famille de plaques (`rich`, `organic`) d'une matiere dessinee. */
function richOf(id: GroundSurfaceId): { tones: readonly (readonly [number, number, number])[]; shape: readonly [number, number, number, number]; cut: readonly [number, number, number] } | null {
  const R = GROUND_LOOK_PARAMS.rich;
  if (GRASS_FAMILY.includes(id)) return groundLook === 'meadow' ? MEADOW : groundLook === 'organic' ? GROUND_LOOK_PARAMS.organicGrass : R.grass;
  if (DIRT_FAMILY.includes(id)) return RICH_DIRT;
  return id in R ? R[id as keyof typeof R] : null;
}

interface SurfaceRender {
  texture: () => THREE.Texture;
  color: Rgb;
  tiles: number;
}

const renderDefs = new Map<GroundSurfaceId, SurfaceRender>();

/** Surface dont le dessus est DESSINE (mesh, materiau, transitions) : en
 *  `living`, toutes les herbes sont l'herbe principale et toutes les terres
 *  la terre battue (leurs etats passent par les sommets, voir GroundStates) ;
 *  sinon la surface elle-meme. */
export function groundRenderSurface(id: GroundSurfaceId): GroundSurfaceId {
  // Gue (G83) : dessine comme l'eau (meme materiau, aucune transition entre eux) ; sa faible profondeur vient du champ
  // de l'eau (render/waterField.ts).
  if (id === 'eau-gue') return 'eau';
  if (!groundLookIsLiving()) return id;
  return GRASS_FAMILY.includes(id) ? MAIN_GRASS : DIRT_FAMILY.includes(id) ? MAIN_DIRT : id;
}

/** Definition rendue d'une surface : la sienne en `baseline`, sinon sa
 *  matiere principale a sa couleur moyenne (texture, cycle et couleur) ; en
 *  `living`, sa matiere principale telle quelle. */
export function groundSurfaceDef(id: GroundSurfaceId): SurfaceRender {
  if (groundLookIsLiving()) return GROUND_SURFACES[groundRenderSurface(id)];
  const def = GROUND_SURFACES[id];
  const main = groundLook === 'baseline' ? null : GRASS_FAMILY.includes(id) ? MAIN_GRASS : DIRT_FAMILY.includes(id) ? MAIN_DIRT : null;
  if (!main || main === id) return def;
  let out = renderDefs.get(id);
  if (!out) {
    const m = GROUND_SURFACES[main];
    const a = TEXTURE_MEAN[id]!;
    const b = TEXTURE_MEAN[main]!;
    out = { texture: m.texture, tiles: m.tiles, color: [def.color[0] * a[0] / b[0], def.color[1] * a[1] / b[1], def.color[2] * a[2] / b[2]] };
    renderDefs.set(id, out);
  }
  return out;
}

/** Graphic Lab V2 (render/visualPreset.ts, main.ts) : multiplicateurs lineaires de toutes les
 *  surfaces du sol, et de l'herbe en plus ; neutres sans preset. Avant toute construction de plateau. */
let presetGroundTint: Rgb = [1, 1, 1];
let presetGrassTint: Rgb = [1, 1, 1];

export function setGroundPresetTint(ground: Rgb, grass: Rgb): void {
  presetGroundTint = ground;
  presetGrassTint = grass;
}

/** Multiplicateur du preset `?look=` (render/look.ts) pour le dessus de la
 *  surface `id` : en `living`, un seul par famille (celui de l'herbe par
 *  defaut pour toutes les herbes, celui de la terre battue pour les terres) ;
 *  sinon celui de la surface. Puis les teintes du preset du Graphic Lab. */
export function groundLookTint(id: GroundSurfaceId): Rgb {
  // Matiere (G82) : sa teinte seule (couleur du materiau, render/groundSurfaces.ts), comme dans l'essai.
  if (groundMatiere(id)) return ONE;
  const t = groundLookBaseTint(id);
  const g = presetGroundTint;
  const h = GRASS_FAMILY.includes(id) ? presetGrassTint : ([1, 1, 1] as Rgb);
  const out: Rgb = [t[0] * g[0] * h[0], t[1] * g[1] * h[1], t[2] * g[2] * h[2]];
  if (!AMBIANCE) return out;
  // Proposition d'essai `?ambiance=` : teinte de la famille de la surface, en plus.
  const G = AMBIANCE.ground;
  const a = GRASS_FAMILY.includes(id) ? G.grass : DIRT_FAMILY.includes(id) ? G.dirt : MINERALS.includes(id) ? G.mineral : id === 'flank' ? G.flank : G.other;
  return [out[0] * a[0], out[1] * a[1], out[2] * a[2]];
}

function groundLookBaseTint(id: GroundSurfaceId): Rgb {
  if (groundLookIsLiving()) {
    if (GRASS_FAMILY.includes(id)) {
      const t = lookSurfaceTint('grass');
      if (groundLook !== 'meadow') return t;
      const b = GROUND_LOOK_PARAMS.meadow.base;
      return [t[0] * b[0], t[1] * b[1], t[2] * b[2]];
    }
    if (DIRT_FAMILY.includes(id)) return lookSurfaceTint(MAIN_DIRT);
  }
  return lookSurfaceTint(id);
}

const SEED = 0x6a09e667;
function hash2(i: number, j: number, salt: number): number {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(salt, 0x1b873593) ^ SEED;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Bruit de valeur lisse dans [-1, 1] au point monde (x, z) : reseau de
 *  `period` cases, tourne de `angle` (jamais aligne sur la grille),
 *  interpolation quintique (aucune arete visible). */
function field(x: number, z: number, f: { period: number; angle: number; salt: number }): number {
  const c = Math.cos(f.angle);
  const s = Math.sin(f.angle);
  const u = (x * c - z * s) / f.period + f.salt * 0.371;
  const v = (x * s + z * c) / f.period + f.salt * 0.613;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const q = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const fu = q(u - i);
  const fv = q(v - j);
  const a = hash2(i, j, f.salt) + (hash2(i + 1, j, f.salt) - hash2(i, j, f.salt)) * fu;
  const b = hash2(i, j + 1, f.salt) + (hash2(i + 1, j + 1, f.salt) - hash2(i, j + 1, f.salt)) * fu;
  return (a + (b - a) * fv) * 2 - 1;
}

const ONE: Rgb = [1, 1, 1];
const ZERO: Rgb = [0, 0, 0];

/** Multiplicateur (lineaire) de la couleur de sommet du dessus de la surface
 *  `id` au point monde (x, z) : [1, 1, 1] en `baseline` et hors des herbes et
 *  des terres (et des matieres minerales en `living` et `rich`). */
export function groundMacro(id: GroundSurfaceId, x: number, z: number): Rgb {
  if (groundLook === 'baseline') return ONE;
  const P = GROUND_LOOK_PARAMS;
  const k = GRASS_FAMILY.includes(id) ? (groundLook === 'meadow' ? MEADOW.macro : P.grass) : DIRT_FAMILY.includes(id) ? DIRT_MACRO : groundLookIsLiving() && MINERALS.includes(id) ? P.mineral : null;
  if (!k) return ONE;
  let light = 0;
  for (const f of P.light) light += f.weight * field(x, z, f);
  const dry = field(x, z, P.dry);
  let accent = 0;
  if (groundLook === 'layered') {
    const t = Math.min(1, Math.max(0, (field(x, z, P.accent) - P.accent.from) / (P.accent.to - P.accent.from)));
    accent = t * t * (3 - 2 * t);
  }
  const l = 1 + k.light * light;
  const out: Rgb = [
    l * (1 + k.dry[0] * dry) * (1 + k.accent[0] * accent),
    l * (1 + k.dry[1] * dry) * (1 + k.accent[1] * accent),
    l * (1 + k.dry[2] * dry) * (1 + k.accent[2] * accent),
  ];
  if (!AMBIANCE || !GRASS_FAMILY.includes(id)) return out;
  // Proposition d'essai `?ambiance=` : GRANDES NUANCES de l'herbe (champ lisse de `broad.period` cases, par sommet :
  // aucun detail fin, aucun scintillement), d'une teinte `a` a une teinte `b`.
  const B = AMBIANCE.broad;
  const f = 0.5 + 0.5 * field(x, z, { period: B.period, angle: 0.71, salt: 7 });
  const t = f * f * (3 - 2 * f);
  const m = (c: 0 | 1 | 2) => 1 + (B.a[c] + (B.b[c] - B.a[c]) * t - 1) * B.amount;
  return [out[0] * m(0), out[1] * m(1), out[2] * m(2)];
}

/**
 * COUVERT FORESTIER (proposition d'essai `?ambiance=`, 2026-11-26) : proximite des arbres par case (1 sur un arbre,
 * 0 a `canopy.radius` cases), relevee une fois par plateau (render/board.ts) depuis les decors de la carte qui sont
 * des sources de bois. Lue par GroundStates : herbe de sous-bois (mousse, litiere). Sans ambiance : rien.
 */
let canopyCells: Map<number, number> | null = null;

export function setGroundCanopy(obstacles: readonly ObstacleDef[]): void {
  canopyCells = null;
  if (!AMBIANCE) return;
  const radius = AMBIANCE.canopy.radius;
  const reach = Math.ceil(radius);
  const out = new Map<number, number>();
  for (const o of obstacles) {
    if (resourceOfObstacle(o) !== 'wood') continue;
    const b = obstacleBounds(o);
    const x0 = Math.floor(b.minX + 1e-6), x1 = Math.ceil(b.maxX - 1e-6) - 1;
    const z0 = Math.floor(b.minZ + 1e-6), z1 = Math.ceil(b.maxZ - 1e-6) - 1;
    for (let z = z0 - reach; z <= z1 + reach; z++) {
      for (let x = x0 - reach; x <= x1 + reach; x++) {
        const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
        const v = Math.max(0, 1 - d / radius);
        if (v <= 0) continue;
        const key = (x + 4096) * 8192 + (z + 4096);
        if ((out.get(key) ?? 0) < v) out.set(key, v);
      }
    }
  }
  canopyCells = out;
}

/** Surfaces des cases de la carte entiere (TerrainContext, render/terrainCells.ts). */
export interface GroundStateSource {
  surfaceAt(x: number, z: number): GroundSurfaceId | undefined;
}

/**
 * ETATS de l'herbe en `living`, par sommet (attribut `groundState`) : part
 * d'herbe dense, part de prairie claire (parmi les herbes qui touchent le
 * coin) et proximite d'une terre (1 au bord d'une case de terre, 0 a
 * `wearRadius` cases). Calcules aux coins de la grille depuis la carte
 * entiere (un morceau du sol a les memes que le plateau d'un seul tenant),
 * interpoles a l'interieur d'une case ; le shader en tire un contour bruite.
 * Un objet par construction (cache des coins).
 */
export class GroundStates {
  private readonly corners = new Map<number, readonly [number, number, number, number]>();

  constructor(private readonly src: GroundStateSource) {}

  /** Etat au point (x, z) d'un sommet du dessus dessine en `surface`, ramene
   *  dans la case (cx, cz) (une levre prolonge son bord) ; [0, 0, 0] pour la
   *  terre, null hors des deux matieres (pas d'attribut). */
  at(surface: GroundSurfaceId, x: number, z: number, cx: number, cz: number): Rgb | null {
    // Proposition d'essai `?ambiance=` : la terre porte la part de CHEMIN (terre battue) de ses coins, la terre
    // sauvage 0 ; sans ambiance, [0, 0, 0] comme avant.
    if (surface === MAIN_DIRT && !AMBIANCE) return ZERO;
    if (surface !== MAIN_GRASS && surface !== MAIN_DIRT) return null;
    const u = Math.min(1, Math.max(0, x - cx));
    const v = Math.min(1, Math.max(0, z - cz));
    const a = this.corner(cx, cz);
    const b = this.corner(cx + 1, cz);
    const c = this.corner(cx, cz + 1);
    const d = this.corner(cx + 1, cz + 1);
    const at = (k: number) => (a[k]! * (1 - u) + b[k]! * u) * (1 - v) + (c[k]! * (1 - u) + d[k]! * u) * v;
    if (surface === MAIN_DIRT) return [at(3), 0, 0];
    return [at(0), at(1), at(2)];
  }

  private corner(vx: number, vz: number): readonly [number, number, number, number] {
    const key = (vx + 4096) * 8192 + (vz + 4096);
    const cached = this.corners.get(key);
    if (cached) return cached;
    const radius = GROUND_LOOK_PARAMS.living.wearRadius;
    const reach = Math.floor(radius);
    let grass = 0;
    let dense = 0;
    let dry = 0;
    let near = Infinity;
    let dirt = 0;
    let packed = 0;
    let canopy = 0;
    for (let cz = vz - 1 - reach; cz <= vz + reach; cz++) {
      for (let cx = vx - 1 - reach; cx <= vx + reach; cx++) {
        const s = this.src.surfaceAt(cx, cz);
        if (!s) continue;
        if (cx >= vx - 1 && cx <= vx && cz >= vz - 1 && cz <= vz && GRASS_FAMILY.includes(s)) {
          grass++;
          if (s === 'herbe-dense') dense++;
          else if (s === 'herbe-prairie') dry++;
        }
        if (AMBIANCE && cx >= vx - 1 && cx <= vx && cz >= vz - 1 && cz <= vz) {
          if (DIRT_FAMILY.includes(s)) {
            dirt++;
            if (s === 'terre-battue') packed++;
          }
          canopy = Math.max(canopy, canopyCells?.get((cx + 4096) * 8192 + (cz + 4096)) ?? 0);
        }
        if (DIRT_FAMILY.includes(s)) near = Math.min(near, Math.hypot(Math.max(cx - vx, 0, vx - cx - 1), Math.max(cz - vz, 0, vz - cz - 1)));
      }
    }
    // Proposition d'essai `?ambiance=` : l'etat « dense » de l'herbe est aussi celui du couvert forestier (mousse et
    // litiere sous les arbres) ; 4e valeur : part de chemin (terre battue) parmi les terres du coin.
    const denseShare = grass ? dense / grass : 0;
    const out = [AMBIANCE ? Math.max(denseShare, canopy) : denseShare, grass ? dry / grass : 0, Math.max(0, 1 - near / radius), dirt ? packed / dirt : 0] as const;
    this.corners.set(key, out);
    return out;
  }
}

/** Etats de la carte `src` en `living`, sinon null (aucun attribut). */
export function groundStates(src: GroundStateSource): GroundStates | null {
  return groundLookIsLiving() ? new GroundStates(src) : null;
}

/** Rayon (cases) des cases a redessiner autour d'une case repeinte
 *  (render/terrainChunks.ts) : 1 (transitions), plus en `living` et `rich`
 *  (etats et usure lus jusqu'a wearRadius). */
export function groundRepaintReach(): number {
  return groundLookIsLiving() ? Math.floor(GROUND_LOOK_PARAMS.living.wearRadius) + 1 : 1;
}

/** Bruit et hash des shaders du sol (`living`, `rich`, eau, lave). Hash
 *  entier : memes valeurs sur toutes les cartes graphiques. */
const GROUND_NOISE_GLSL = `
uint groundHash( uint x ) {
	x ^= x >> 16u;
	x *= 0x7feb352du;
	x ^= x >> 15u;
	x *= 0x846ca68bu;
	x ^= x >> 16u;
	return x;
}
uint groundSeed( ivec2 c, uint salt ) {
	return groundHash( uint( c.x + 32768 ) * 0x27d4eb2du ^ groundHash( uint( c.y + 32768 ) * 0x165667b1u ^ salt ) );
}
float groundRand( inout uint s ) {
	s = groundHash( s );
	return float( s >> 8u ) * ( 1.0 / 16777216.0 );
}
float groundNoise( vec2 p, uint salt ) {
	vec2 i = floor( p );
	vec2 f = p - i;
	vec2 u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
	ivec2 c = ivec2( i );
	float a = float( groundSeed( c, salt ) >> 8u );
	float b = float( groundSeed( c + ivec2( 1, 0 ), salt ) >> 8u );
	float d = float( groundSeed( c + ivec2( 0, 1 ), salt ) >> 8u );
	float e = float( groundSeed( c + ivec2( 1, 1 ), salt ) >> 8u );
	return mix( mix( a, b, u.x ), mix( d, e, u.x ), u.y ) * ( 2.0 / 16777216.0 ) - 1.0;
}`;

/** Masque continu des chemins (render/pathMask.ts) : declarations GLSL, partagees par l'herbe `living` et les
 *  matieres (G82). */
const PATH_MASK_GLSL = `#ifdef GROUND_PATHMASK
// Habillage continu des chemins (render/pathMask.ts) : distance signee aux formes, texture du chemin.
uniform sampler2D pathMaskTex;
uniform vec4 pathMaskRect;
uniform float pathMaskOn;
uniform sampler2D pathDirtMap;
uniform vec3 pathDirtColor;
uniform float pathDirtTiles;

// ---- TERRE DES CHEMINS (integration du chantier G84 ; trois reprises le 2026-11-27 : « chemins du 4199 », « maquette »,
// « aller plus loin vers la maquette »).
// Direction du soleil (render/renderer.ts : position ( -12, 20, 10 )).
const vec3 PATH_SUN = vec3( -0.4729, 0.7882, 0.3941 );
// Valeurs PROVISOIRES, reglees a l'image sur les maquettes et les captures d'Antoine.
// TEINTE fixe de la terre (clarte 1) : le brun beige qu'Antoine a retenu sur une portion du chemin sud (« moins
// orange », capture du 27/11 a 17:10 : 158, 126, 89 a l'ecran au coeur du chemin). La teinte de la texture de terre
// du lieu n'est plus lue : elle variait d'un lieu a l'autre.
const vec3 PATH_TEINTE = vec3( 1.47, 0.915, 0.46 );
// CLARTE : facteur d'ensemble ; clarte de reference de la texture de terre mate (celle de la portion retenue) ; part
// de la clarte du lieu gardee (0 : partout la reference ; 1 : celle du lieu, qui varie d'environ 30 % d'un chemin a
// l'autre du camp de la graine 5).
const float PATH_CLARTE = 1.27;
const float PATH_CLARTE_REF = 0.165;
const float PATH_CLARTE_LIEU = 0.25;
// PROFIL : clarte de la terre au ras du bord (part de celle du coeur, en lumiere lineaire) ; distance du bord au coeur
// (cases) ; trait du lisere ; grain fin ; marbrure douce de la terre, de pres (clair et sombre, par taches d'un quart
// de case : la terre battue n'est pas une matiere lisse).
const float PATH_FLANC = 0.36;
const float PATH_RAMPE = 0.7;
const float PATH_LISERE = 0.3;
const float PATH_GRAIN = 0.12;
const float PATH_MARBRURE = 0.07;
// LIGNES DE PASSAGE (leur force d'ensemble vient de l'etat d'essai cheminLignes, render/essaiG84.ts : aucune,
// legeres, marquees). Deux lignes de chaque cote du chemin : force de la premiere, sa profondeur (cases
// depuis le bord dessine), force de la seconde, sa profondeur ; demi-largeur du creux (cases ; au dezoom, un demi-pixel
// au moins : la ligne reste lisible depuis la vue d'ensemble) ; force du bourrelet
// clair ; derive lente de la profondeur (cases) ; ondulation courte (part de la derive) ; stries fines de pres.
const vec4 PATH_LIGNE = vec4( 0.42, 0.32, 0.26, 0.56 );
const float PATH_LIGNE_LARGEUR = 0.03;
const float PATH_LIGNE_CLAIR = 0.6;
const float PATH_LIGNE_DERIVE = 0.08;
const float PATH_LIGNE_ONDULE = 0.8;
const float PATH_STRIES = 0.07;
// Contour (render/essaiSols.ts, ESSAI_MASQUE_AVANT) : part gardee des lobes des « bords vivants » ; avancee constante
// de la terre qui les remplace (cases, render/pathMask.ts PATH_ELARGI : largeur moyenne du chemin inchangee) ; part
// gardee du debord de l'usure et de sa marque sombre aux lieux de passage (aucune : une seule teinte de terre).
const float PATH_LOBES = 0.3;
const float PATH_ELARGI = ${PATH_ELARGI.toFixed(3)};
const float PATH_DEBORD = 0.0;
const float PATH_USURE = 0.0;
// Grain : seuls les sommets (points clairs) et les creux (points sombres) d'un bruit marquent ; w : douceur du seuil.
float pathSpeck( float g, float w ) {
	return smoothstep( 0.42 - w, 0.42 + w, g ) - smoothstep( 0.42 - w, 0.42 + w, - g );
}
// Trait fin : part d'un pixel de largeur aa (cases) couverte par un trait de demi-largeur w, a la distance x de son
// axe. Un trait plus fin que le pixel ne disparait pas et ne saute pas : il palit a proportion.
float pathLigne( float x, float w, float aa ) {
	return clamp( ( w + 0.5 * aa - x ) / aa, 0.0, min( 1.0, 2.0 * w / aa ) );
}
// Sillon leger : un creux sombre et, du cote du coeur du chemin, son bourrelet clair (la lumiere accroche le bord du
// creux). x : distance signee a l'axe du creux (positive vers le coeur) ; clair : force du bourrelet ; renvoie de
// -clair (bourrelet) a 1 (creux).
float pathSillon( float x, float w, float aa, float clair ) {
	return pathLigne( abs( x ), w, aa ) - clair * pathLigne( abs( x - 2.1 * w ), w * 1.1, aa );
}
// TERRE BATTUE : UNE SEULE TEINTE, fixe. Le passage a tasse le milieu du chemin : COEUR CLAIR, FLANCS de plus en plus
// sombres vers le bord, jusqu'a un LISERE brun au ras de l'herbe. LIGNES DE PASSAGE (maquettes d'Antoine du 27/11) :
// de fins sillons suivent le chemin a distance a peu pres constante de ses bords ; chacun a sa force propre le long du
// chemin (l'un s'efface pendant que l'autre se marque), sa profondeur derive lentement et ondule : des lignes tracees
// a la main, pas des rails. Sur les chemins seulement (sur une place ou un abord, elles feraient des anneaux).
// ATTENTION : ce sont des traces de passage en long ; Antoine avait ecarte « ornieres et double sillon » avant de
// donner ces maquettes pour cible : A CONFIRMER PAR LUI (etat d'essai cheminLignes a 0 : aucune ligne).
// clarte : clarte de la terre du lieu ; sdf : distance signee au bord dessine (negative dans la terre) ; lisse : la
// meme sans l'ondulation du bord (les lignes ne tremblent pas) ; pixel : taille d'un pixel (cases) ; sente : 1 sur un
// chemin, 0 sur une place ou un abord de batiment (canal A du champ) ; lignes : force d'ensemble des lignes.
vec3 pathEarth( vec2 p, float sdf, float lisse, float pixel, float clarte, float sente, float lignes ) {
	float d = max( - sdf, 0.0 );
	// Du bord (clarte PATH_FLANC) au coeur (1), sur PATH_RAMPE case ; arrivee douce au coeur (aucune arete).
	float t = 1.0 - clamp( d / PATH_RAMPE, 0.0, 1.0 );
	float coeur = 1.0 - t * sqrt( t );
	float v = clarte * PATH_CLARTE * mix( PATH_FLANC, 1.0, coeur );
	// Lisere : un trait plus sombre au ras de l'herbe, sur un huitieme de case.
	v *= 1.0 - PATH_LISERE * ( 1.0 - smoothstep( 0.0, 0.14, d ) );
	// Nuances lentes de clarte, faibles : la terre lisse n'est pas un aplat.
	v *= 1.0 + 0.02 * groundNoise( p * 0.11, 126u ) + 0.0135 * groundNoise( p * 0.43, 127u );
	// Lignes de passage.
	float dl = max( - lisse, 0.0 );
	// Etalement des lignes : un pixel et demi (un creux et son bourrelet d'un pixel chacun, cote a cote, sautaient quand
	// la vue glisse ; mesure du 27/11 au dezoom maximal). Le bourrelet s'efface au dezoom pour la meme raison.
	float aa = max( 1.5 * pixel, 0.012 );
	float clair = PATH_LIGNE_CLAIR * ( 1.0 - smoothstep( 0.04, 0.075, pixel ) );
	// Derive lente (six cases) et ondulation plus courte (une case).
	float derive = groundNoise( p * 0.17, 128u ) * PATH_LIGNE_DERIVE + groundNoise( p * 0.9, 144u ) * PATH_LIGNE_DERIVE * PATH_LIGNE_ONDULE;
	// Force de chaque ligne : elle change en deux ou trois cases (interruptions), et les deux cotes d'un chemin ne
	// portent pas les memes (jamais deux rails symetriques) ; la seconde ligne manque plus d'une fois sur deux.
	float force1 = 0.05 + 0.95 * smoothstep( -0.25, 0.3, groundNoise( p * 0.5, 141u ) );
	float force2 = smoothstep( 0.0, 0.45, groundNoise( p * 0.43, 145u ) );
	float large = max( PATH_LIGNE_LARGEUR, 0.5 * pixel ) * ( 0.75 + 0.5 * groundNoise( p * 0.31, 142u ) );
	float l1 = pathSillon( dl - PATH_LIGNE.y - derive, large, aa, clair );
	float l2 = pathSillon( dl - PATH_LIGNE.w - 1.3 * groundNoise( p * 0.21, 129u ) * PATH_LIGNE_DERIVE - groundNoise( p * 1.1, 146u ) * PATH_LIGNE_DERIVE * PATH_LIGNE_ONDULE, large * 0.8, aa, clair );
	// Stries fines, de pres : elles s'effacent avant de passer sous deux pixels.
	float stries = groundNoise( vec2( ( dl + derive ) * 8.0, 3.5 ), 143u ) * ( 1.0 - smoothstep( 0.2, 0.42, 8.0 * pixel ) );
	float corps = smoothstep( 0.05, 0.16, dl ) * sente * lignes;
	v *= 1.0 - corps * ( PATH_LIGNE.x * force1 * l1 + PATH_LIGNE.z * force2 * l2 - PATH_STRIES * stries );
	// Grain fin, de pres seulement : deux tailles de points ; le seuil de chaque taille s'elargit a proportion du pixel,
	// puis la taille s'efface (un point plus fin que le pixel sauterait quand la vue glisse).
	float k1 = 1.0 - smoothstep( 0.05, 0.085, pixel );
	float k2 = 1.0 - smoothstep( 0.03, 0.055, pixel );
	float grain = pathSpeck( groundNoise( p * 5.3, 124u ), max( 0.05, 5.3 * pixel ) ) * k1 * 0.6
		+ pathSpeck( groundNoise( mat2( 0.8, 0.6, -0.6, 0.8 ) * p * 11.7, 125u ), max( 0.05, 11.7 * pixel ) ) * k2 * 0.55;
	v *= 1.0 + PATH_GRAIN * grain;
	// Marbrure : de pres seulement (a la vue d'ensemble, elle ferait des taches).
	float marbre = 0.6 * groundNoise( p * 3.1, 147u ) + 0.4 * groundNoise( mat2( 0.8, 0.6, -0.6, 0.8 ) * p * 7.3, 148u );
	v *= 1.0 + PATH_MARBRURE * marbre * ( 1.0 - smoothstep( 0.04, 0.085, pixel ) );
	return v * PATH_TEINTE;
}
// MOTTES ET PETITS CAILLOUX : objets poses sur la terre par petits AMAS tires au hasard (une maille de 0,7 case en
// porte au plus un ; richesse lente du lieu : de longues portions calmes, d'autres plus fournies).
//  - CAILLOUX a demi enfouis : petits (un a deux dixiemes de case de large), gris chaud ou beige, seuls, par deux ou
//    par trois.
//  - MOTTES de terre : deux ou trois bosses basses qui se recouvrent (contour irregulier et net), de la couleur de la
//    terre du lieu, un pan eclaire et un pan a l'ombre.
// Decor seulement. Chaque element est un demi-ellipsoide. La camera est orthographique : le rayon de vue de chaque
// fragment du sol est connu, et son intersection avec le demi-ellipsoide donne la silhouette et la normale exactes de
// l'element, qui depasse du sol du cote oppose a la camera, sans aucun maillage. Facettes : normale arrondie a
// quelques directions. Ombre de contact : rayon vers le soleil, et occlusion au ras de l'element.
// dx, dz : deplacement du point du sol d'un pixel a son voisin (les deux directions de l'ecran) ; view : direction
// monde vers la camera ; terre : terre du lieu ; light : ombrage du sol en ce point. Renvoie la couverture ; col :
// couleur de l'element ; shade : facteur d'ombre de la terre voisine.
float pathDebris( vec2 p, vec2 dx, vec2 dz, float pixel, vec3 view, vec3 terre, float light, out vec3 col, out float shade ) {
	col = vec3( 0.0 );
	shade = 1.0;
	float cover = 0.0;
	if ( pixel > 0.16 ) return 0.0;
	float best = 0.0;
	// Les quatre mailles les plus proches suffisent : un amas tient a moins de 0,57 case de son centre.
	ivec2 cell0 = ivec2( floor( p / 0.7 - 0.5 ) );
	for ( int j = 0; j <= 1; j ++ ) for ( int i = 0; i <= 1; i ++ ) {
		ivec2 c = cell0 + ivec2( i, j );
		uint s = groundSeed( c, 131u );
		float rx = groundRand( s ), ry = groundRand( s );
		vec2 ctr = ( vec2( c ) + 0.32 + 0.36 * vec2( rx, ry ) ) * 0.7;
		float riche = smoothstep( -0.3, 0.4, groundNoise( ctr * 0.23, 132u ) );
		if ( groundRand( s ) > mix( 0.035, 0.2, riche ) ) continue;
		// L'amas repose sur la terre (champ lu en son centre) : ni au ras du bord, ni pres du feu de la place (canal B),
		// ni au pied d'une touffe de bord (canal G).
		vec4 fc = textureLod( pathMaskTex, ( ctr - pathMaskRect.xy ) * pathMaskRect.zw, 0.0 );
		if ( ( fc.r - 0.5 ) * 3.0 > -0.1 || fc.b < 0.5 || fc.g > 0.12 ) continue;
		// Un amas sur trois est une motte ; cailloux : seul (45 %), par deux (35 %) ou par trois (20 %).
		float motte = step( groundRand( s ), 0.36 );
		float nb = groundRand( s );
		int count = motte > 0.5 ? ( nb < 0.5 ? 2 : 3 ) : ( nb < 0.45 ? 1 : ( nb < 0.8 ? 2 : 3 ) );
		float dir = groundRand( s ) * 6.2832;
		float tone = groundRand( s );
		for ( int k = 0; k < 3; k ++ ) {
			float ua = groundRand( s ), ud = groundRand( s ), us = groundRand( s ), uf = groundRand( s ), uh = groundRand( s ), ut = groundRand( s );
			if ( k >= count ) continue;
			float first = k == 0 ? 1.0 : 0.0;
			// Elements suivants : autour du premier, a distance pour des cailloux, serres pour une motte.
			float ang = dir + float( k ) * 2.5 + ( ua - 0.5 ) * 0.9;
			float dist = ( 1.0 - first ) * mix( mix( 0.15, 0.23, ud ), mix( 0.08, 0.13, ud ), motte );
			vec2 d2 = p - ctr - dist * vec2( cos( ang ), sin( ang ) );
			// Cailloux : beaucoup de tout petits, quelques-uns un peu plus gros (3 a 9 pixels de large au zoom de jeu).
			float ra = mix( mix( 0.055, 0.12, pow( us, 1.6 ) ), mix( 0.1, 0.16, us ), motte ) * mix( 0.74, 1.0, first );
			if ( dot( d2, d2 ) > ra * ra * 12.0 ) continue;
			float rb = ra * mix( 0.62, 0.95, uf );
			float rh = min( ra, rb ) * mix( mix( 0.7, 1.1, uh ), mix( 0.55, 0.8, uh ), motte );
			float th = ut * 3.14159;
			float cs = cos( th ), sn = sin( th );
			// Repere de l'element, a l'echelle de la sphere unite : o, point du sol ; dv, rayon de vue ; dl, rayon du soleil.
			vec3 o = vec3( ( cs * d2.x + sn * d2.y ) / ra, 0.0, ( - sn * d2.x + cs * d2.y ) / rb );
			vec3 dv = vec3( ( cs * view.x + sn * view.z ) / ra, view.y / rh, ( - sn * view.x + cs * view.z ) / rb );
			float oo = dot( o, o ), av = dot( dv, dv ), od = dot( o, dv );
			// CONTOUR NET : le bord de l'empreinte au sol (oo = 1) et celui de la silhouette vue de la camera (ow . ow = 1)
			// s'etalent sur un pixel et demi, d'apres la variation exacte de chaque fonction d'un pixel a l'autre.
			vec3 ow = o - ( od / av ) * dv;
			vec2 g1 = o.x / ra * vec2( cs, sn ) + o.z / rb * vec2( - sn, cs );
			vec2 g2 = ow.x / ra * vec2( cs, sn ) + ow.z / rb * vec2( - sn, cs );
			float e1 = clamp( 1.5 * ( abs( dot( g1, dx ) ) + abs( dot( g1, dz ) ) ), 0.03, 0.8 );
			float e2 = clamp( 1.5 * ( abs( dot( g2, dx ) ) + abs( dot( g2, dz ) ) ), 0.03, 0.8 );
			float cv = max( 1.0 - smoothstep( 1.0 - e1, 1.0 + e1, oo ), ( 1.0 - smoothstep( 1.0 - e2, 1.0 + e2, dot( ow, ow ) ) ) * step( od, 0.0 ) );
			if ( cv > 0.0 ) {
				// Entre deux elements qui se recouvrent, le plus proche de la camera le long du rayon de vue l'emporte.
				float t1 = max( ( - od + sqrt( max( od * od - av * ( oo - 1.0 ), 0.0 ) ) ) / av, 0.0 );
				float key = cv > 0.5 ? 1.0 + t1 : cv;
				if ( key > best ) {
					best = key;
					float tk = fract( tone + float( k ) * 0.37 );
					vec3 n = o + t1 * dv;
					// Hauteur du point vu (0 au ras du sol, 1 au sommet) : pied sombre, dessus clair. C'est ce degrade qui
					// donne son volume a l'element (un dessus de la teinte du sol, cerne d'ombre, se lisait comme un anneau).
					float haut = smoothstep( 0.08, 0.75, n.y );
					// Normale de la demi-sphere (sans l'aplatissement de l'element), arrondie a quelques directions : des pans
					// francs, l'un eclaire, l'autre a l'ombre (moins de pans, plus grands, sur une motte).
					n = normalize( floor( n * mix( 1.9, 1.45, motte ) + 0.5 + vec3( tk, 0.3, 1.0 - tk ) * 0.35 ) + vec3( 0.0, 0.25, 0.0 ) );
					vec3 nw = vec3( cs * n.x - sn * n.z, n.y, sn * n.x + cs * n.z );
					float amb = mix( 0.34, 0.3, motte );
					float lit = ( amb + max( dot( nw, PATH_SUN ), 0.0 ) ) / ( amb + PATH_SUN.y );
					// Caillou : gris chaud ou beige, plus clair que la terre. Motte : la terre du lieu, a peine plus rouge (son
					// relief vient de ses pans : face au soleil plus claire que le sol, a l'ombre nettement plus sombre).
					col = mix( mix( vec3( 0.45, 0.415, 0.36 ), vec3( 0.56, 0.48, 0.37 ), tk ) * light, terre * mix( 0.95, 1.06, tk ) * vec3( 1.0, 0.95, 0.9 ), motte ) * lit
						* mix( mix( 0.8, 0.58, motte ), mix( 1.05, 1.16, motte ), haut );
				}
				cover = max( cover, cv );
			}
			vec3 dl = vec3( ( cs * PATH_SUN.x + sn * PATH_SUN.z ) / ra, PATH_SUN.y / rh, ( - sn * PATH_SUN.x + cs * PATH_SUN.z ) / rb );
			float ol = dot( o, dl );
			float sh = ( 1.0 - smoothstep( 0.6, 1.3, oo - ol * ol / dot( dl, dl ) ) ) * step( ol, 0.0 );
			shade = min( shade, 1.0 - max( sh * 0.62, ( 1.0 - smoothstep( 1.0, 1.7, oo ) ) * mix( 0.3, 0.16, motte ) ) );
		}
	}
	return cover;
}
#endif`;

/** Secteur de demonstration des matieres (render/groundDemo.ts) : declarations et fonctions GLSL. Bord du secteur
 *  (G82) : fondu de `demoEdge.x` cases, rendu irregulier par un bruit lent d'amplitude `demoEdge.y` cases (0 : disque
 *  net, comme G77 et G78). */
const GROUND_DEMO_GLSL = `#ifdef GROUND_DEMO
// Secteur de demonstration des matieres (render/groundDemo.ts).
uniform float demoOn;
uniform vec3 demoSector;
uniform vec2 demoEdge;
uniform sampler2D demoGrass;
uniform sampler2D demoLitter;
uniform sampler2D demoEarth;
uniform float demoTiles;
uniform vec3 demoGrassTint;
uniform vec3 demoLitterTint;
uniform vec3 demoEarthTint;
uniform vec3 demoInvDiffuse;
float groundDemoWeight( vec2 p ) {
	float d = distance( p, demoSector.xy ) + groundNoise( p * 0.13, 125u ) * demoEdge.y;
	return ( 1.0 - smoothstep( demoSector.z - demoEdge.x, demoSector.z, d ) ) * demoOn;
}
// Deux lectures (echelle et rotation differentes) choisies par un bruit lent : la texture ne se repete pas a vue.
vec3 groundDemoSample( sampler2D t, vec2 p ) {
	vec2 u1 = vec2( p.x, -p.y ) / demoTiles;
	vec2 u2 = mat2( 0.8, 0.6, -0.6, 0.8 ) * vec2( p.x, -p.y ) / ( demoTiles * 1.37 ) + vec2( 0.31, 0.57 );
	float m = smoothstep( -0.12, 0.12, groundNoise( p * 0.09, 121u ) );
	return mix( texture2D( t, u1 ).rgb, texture2D( t, u2 ).rgb, m );
}
// Herbe clairsemee et mousse ; litiere sous couvert (etat « dense » de l'herbe), transition irreguliere ;
// variations de taille moyenne.
vec3 groundDemoGround( vec2 p, float canopy ) {
	float n = groundNoise( p * 0.55, 122u ) * 0.22 + groundNoise( p * 1.7, 123u ) * 0.08;
	float litter = smoothstep( 0.32, 0.62, canopy + n );
	vec3 c = mix( groundDemoSample( demoGrass, p ) * demoGrassTint, groundDemoSample( demoLitter, p ) * demoLitterTint, litter );
	return c * ( 1.0 + groundNoise( p * 0.18, 124u ) * 0.12 );
}
// SOL NATUREL D'UN BIOME (G83, render/groundDemo.ts setGroundNatural) : base et trois couches de matieres, poids par case
// (texture lue en lineaire a une position deplacee par un bruit : bord irregulier), seuils adoucis (transitions de une a
// deux cases). Lectures avec gradients explicites : une couche absente n'est pas lue (branche) sans artefact de filtrage.
uniform float natOn;
uniform sampler2D natWeights;
uniform vec4 natRect;
uniform sampler2D natTex0;
uniform sampler2D natTex1;
uniform sampler2D natTex2;
uniform sampler2D natTex3;
uniform vec3 natTint0;
uniform vec3 natTint1;
uniform vec3 natTint2;
uniform vec3 natTint3;
uniform vec3 natExposure;
vec3 groundNatSample( sampler2D t, vec2 p, vec2 gx, vec2 gy, float m ) {
	vec2 u1 = vec2( p.x, -p.y ) / demoTiles;
	mat2 r = mat2( 0.8, 0.6, -0.6, 0.8 );
	vec2 u2 = r * u1 / 1.37 + vec2( 0.31, 0.57 );
	vec2 g1x = vec2( gx.x, -gx.y ) / demoTiles;
	vec2 g1y = vec2( gy.x, -gy.y ) / demoTiles;
	return mix( textureGrad( t, u1, g1x, g1y ).rgb, textureGrad( t, u2, r * g1x / 1.37, r * g1y / 1.37 ).rgb, m );
}
vec3 groundNatural( vec2 p, float canopy ) {
	vec2 gx = dFdx( p ), gy = dFdy( p );
	float m = smoothstep( -0.12, 0.12, groundNoise( p * 0.09, 121u ) );
	vec2 jit = vec2( groundNoise( p * 0.45, 131u ), groundNoise( p * 0.45 + 7.1, 132u ) ) * 0.55;
	vec4 w = texture2D( natWeights, ( p + jit - natRect.xy ) * natRect.zw );
	float e = groundNoise( p * 1.6, 133u ) * 0.12;
	float w1 = smoothstep( 0.32, 0.68, w.r + e );
	float w2 = smoothstep( 0.32, 0.68, w.g - e );
	float w3 = smoothstep( 0.32, 0.68, w.b + e * 0.7 );
	vec3 c = groundNatSample( natTex0, p, gx, gy, m ) * natTint0;
	if ( w1 > 0.002 ) c = mix( c, groundNatSample( natTex1, p, gx, gy, m ) * natTint1, w1 );
	if ( w2 > 0.002 ) c = mix( c, groundNatSample( natTex2, p, gx, gy, m ) * natTint2, w2 );
	if ( w3 > 0.002 ) c = mix( c, groundNatSample( natTex3, p, gx, gy, m ) * natTint3, w3 );
	// Litiere sous couvert (etat « dense » : couvert forestier de l'ambiance), comme l'herbe G79.
	float n = groundNoise( p * 0.55, 122u ) * 0.22 + groundNoise( p * 1.7, 123u ) * 0.08;
	float litter = smoothstep( 0.32, 0.62, canopy + n ) * 0.8;
	if ( litter > 0.002 ) c = mix( c, groundNatSample( demoLitter, p, gx, gy, m ) * demoLitterTint, litter );
	return c * ( 1.0 + groundNoise( p * 0.18, 124u ) * 0.12 );
}
#endif`;

/** Shader `living` : declarations et fonctions (voir le commentaire du
 *  module). `rich` : plaques de matiere en plus (GROUND_PATCHES). */
const LIVING_FRAGMENT_HEAD = `
varying vec3 vGroundState;
varying vec2 vGroundXZ;
uniform vec3 groundStateColors[ 3 ];
uniform vec4 groundAccentColors[ 3 ];
uniform vec3 groundTexMean;
uniform vec2 groundAccentPresence;
uniform vec4 groundStateShape;
uniform vec4 groundAccentShape;
uniform vec4 groundAccentSize;
uniform vec2 groundGain;
${GROUND_NOISE_GLSL}
#ifdef GROUND_PATCHES
uniform vec3 groundPatchColors[ 3 ];
uniform vec4 groundPatchShape;
uniform vec4 groundPatchCut;
// Plaques de matiere : deux champs deformes (aucun axe, aucune case), seuilles
// en zones a bord net (douceur groundPatchShape.y), puis mouchetis moyen.
vec3 groundPatches( vec2 p ) {
	vec2 q = p / groundPatchShape.x;
	vec2 w = vec2( groundNoise( q * 0.7, 31u ), groundNoise( q * 0.7 + 5.3, 32u ) ) * 0.65;
	float a = groundNoise( q + w, 33u ) * 0.7 + groundNoise( q * 2.3 + w, 34u ) * 0.3;
	float b = groundNoise( q * 0.8 - w, 35u ) * 0.7 + groundNoise( q * 2.1, 36u ) * 0.3;
	float s = groundPatchShape.y;
	vec3 k = mix( vec3( 1.0 ), groundPatchColors[ 0 ], smoothstep( groundPatchCut.x - s, groundPatchCut.x + s, a ) );
	k *= mix( vec3( 1.0 ), groundPatchColors[ 1 ], smoothstep( groundPatchCut.y - s, groundPatchCut.y + s, -a ) );
	k *= mix( vec3( 1.0 ), groundPatchColors[ 2 ], smoothstep( groundPatchCut.z - s, groundPatchCut.z + s, b ) * groundPatchShape.z );
	float m = groundNoise( p * 1.7, 37u ) * 0.6 + groundNoise( p * 4.1, 38u ) * 0.4;
	return k * ( 1.0 + m * groundPatchShape.w );
}
#endif
#ifdef GROUND_AMBIANCE
uniform vec4 groundLitter;
uniform vec2 groundAmbianceShape;
#endif
#ifdef GROUND_MEADOW
uniform vec2 groundMeadowOffset;
uniform vec4 groundMeadowCalm;
// Variantes de la prairie : chaque champ est deforme (aucun axe, aucune case) et etire le long
// de son propre axe (taches allongees, jamais rondes), avec une grande echelle et une petite
// (nappes et petits amas). Autour du centre du camp, les variations s'effacent (groundMeadowCalm :
// centre, rayons ; groundPatchCut.w : part gardee au centre).
vec3 groundMeadow( vec2 world ) {
	vec2 q = ( world + groundMeadowOffset ) / groundPatchShape.x;
	vec2 w = vec2( groundNoise( q * 0.7, 41u ), groundNoise( q * 0.7 + 5.3, 42u ) ) * 0.7;
	vec2 a = mat2( 0.82, 0.57, -0.57, 0.82 ) * ( q + w ) * vec2( 0.7, 1.2 );
	vec2 b = mat2( 0.34, -0.94, 0.94, 0.34 ) * ( q - w ) * vec2( 0.95, 1.6 );
	float dark = groundNoise( a, 43u ) * 0.6 + groundNoise( a * 2.7 + w, 44u ) * 0.4;
	float dry = groundNoise( b, 45u ) * 0.6 + groundNoise( b * 3.1 - w, 46u ) * 0.4;
	vec2 e = mat2( -0.6, 0.8, -0.8, -0.6 ) * ( q + w * 0.6 ) * vec2( 2.0, 3.4 );
	float earth = groundNoise( e, 47u ) * 0.5 + groundNoise( e * 2.3 - w, 48u ) * 0.3 + groundNoise( q * 0.9 - w, 50u ) * 0.3;
	float keep = groundPatchCut.w;
	if ( groundMeadowCalm.w > 0.0 ) keep = mix( keep, 1.0, smoothstep( groundMeadowCalm.z, groundMeadowCalm.w, distance( world, groundMeadowCalm.xy ) ) );
	else keep = 1.0;
	float s = groundPatchShape.y;
	vec3 k = mix( vec3( 1.0 ), groundPatchColors[ 0 ], smoothstep( groundPatchCut.x - s, groundPatchCut.x + s, dark ) * keep );
	k *= mix( vec3( 1.0 ), groundPatchColors[ 1 ], smoothstep( groundPatchCut.y - s, groundPatchCut.y + s, dry ) * keep );
	k *= mix( vec3( 1.0 ), groundPatchColors[ 2 ], smoothstep( groundPatchCut.z - s, groundPatchCut.z + s, earth ) * keep * keep * groundPatchShape.z );
	return k * ( 1.0 + groundNoise( world * 1.7, 49u ) * groundPatchShape.w );
}
#endif
${PATH_MASK_GLSL}
${GROUND_DEMO_GLSL}
// Pentagone convexe irregulier de rayon ~r autour de l'origine (distance signee).
float groundPolygon( vec2 e, float r, inout uint s ) {
	float phi = groundRand( s ) * 6.28318;
	float sdf = -1e3;
	for ( int n = 0; n < 5; n ++ ) {
		float a = phi + float( n ) * 1.25664 + ( groundRand( s ) - 0.5 ) * 0.5;
		sdf = max( sdf, dot( e, vec2( cos( a ), sin( a ) ) ) - r * ( 0.85 + 0.3 * groundRand( s ) ) );
	}
	return sdf;
}
vec3 groundLiving( vec3 tex ) {
	vec2 p = vGroundXZ;
	vec3 k = vec3( 1.0 );
	// Etats de l'herbe : seuil bruite sur la part interpolee aux sommets ;
	// usure par endroits seulement (portions d'environ 2 a 4 cases).
	float tD = 0.5 + groundStateShape.x * groundNoise( p * 0.7, 11u );
	float tP = 0.5 + groundStateShape.x * groundNoise( p * 0.7, 12u );
	float tW = groundStateShape.z + groundStateShape.w * groundNoise( p * 0.85, 13u );
	float dense = smoothstep( tD - groundStateShape.y, tD + groundStateShape.y, vGroundState.x );
	float dry = smoothstep( tP - groundStateShape.y, tP + groundStateShape.y, vGroundState.y );
	float wear = smoothstep( tW - 0.2, tW + 0.2, vGroundState.z ) * smoothstep( 0.1, 0.45, groundNoise( p * 0.2, 14u ) );
	k *= mix( vec3( 1.0 ), groundStateColors[ 0 ], dense * groundGain.y );
	k *= mix( vec3( 1.0 ), groundStateColors[ 1 ], dry * groundGain.y );
	k *= mix( vec3( 1.0 ), groundStateColors[ 2 ], wear * groundGain.y );
	float groundCalm = 0.0;
#ifdef GROUND_AMBIANCE
	// Ambiance d'essai : herbe sous couvert (etat « dense ») parsemee de litiere (aiguilles, feuilles), taches de
	// groundAmbianceShape.x cases ; terre de chemin (etat « dense » de la terre) plus calme que la terre sauvage.
	float groundLitterN = groundNoise( p / groundAmbianceShape.x, 51u ) * 0.6 + groundNoise( p / groundAmbianceShape.x * 2.3 + 3.1, 52u ) * 0.4;
	k *= mix( vec3( 1.0 ), groundLitter.rgb, smoothstep( 0.08, 0.42, groundLitterN ) * dense * groundLitter.a * groundGain.y );
	groundCalm = dense * groundAmbianceShape.y;
#endif
#if defined( GROUND_MEADOW )
	k *= groundMeadow( p );
#elif defined( GROUND_PATCHES )
	k *= mix( groundPatches( p ), vec3( 1.0 ), groundCalm );
#endif
	// Accents : au plus un par maille d'un reseau tourne (polygone doux, parfois
	// deux lobes), present selon un tirage et, pour l'herbe, hors des zones calmes.
	float cell = groundAccentShape.x;
	float soft = groundAccentShape.w;
	float ca = cos( groundAccentShape.y );
	float sa = sin( groundAccentShape.y );
	vec2 q = mat2( ca, sa, -sa, ca ) * p / cell;
	ivec2 base = ivec2( floor( q ) );
	float flatten = 0.0;
	for ( int j = -1; j <= 1; j ++ ) {
		for ( int i = -1; i <= 1; i ++ ) {
			ivec2 g = base + ivec2( i, j );
			uint s = groundSeed( g, 21u );
			float presence = groundRand( s );
			if ( presence > groundAccentPresence.x ) continue;
			float calm = mix( 1.0, smoothstep( -0.25, 0.35, groundNoise( ( vec2( g ) + 0.5 ) * 0.37, 22u ) ), groundAccentPresence.y );
			if ( presence > groundAccentPresence.x * calm ) continue;
			vec2 center = vec2( g ) + 0.2 + 0.6 * vec2( groundRand( s ), groundRand( s ) );
			vec2 d = ( q - center ) * cell;
			float r = mix( groundAccentSize.x, groundAccentSize.y, groundRand( s ) );
			float el = mix( groundAccentSize.z, groundAccentSize.w, groundRand( s ) );
			float reach = 2.4 * r * el + soft;
			if ( dot( d, d ) > reach * reach ) continue;
			float th = groundRand( s ) * 6.28318;
			vec2 e = mat2( cos( th ), sin( th ), -sin( th ), cos( th ) ) * d;
			e.x /= el;
			float sdf = groundPolygon( e, r, s );
			if ( groundRand( s ) < groundAccentShape.z ) {
				float la = groundRand( s ) * 6.28318;
				vec2 off = vec2( cos( la ), sin( la ) ) * r * mix( 0.55, 0.95, groundRand( s ) );
				sdf = min( sdf, groundPolygon( e - off, r * mix( 0.45, 0.75, groundRand( s ) ), s ) );
			}
			float m = ( 1.0 - smoothstep( -soft, soft, sdf ) ) * mix( 0.6, 1.0, groundRand( s ) ) * groundGain.x * ( 1.0 - groundCalm );
			float t = groundRand( s );
			vec4 accent = groundAccentColors[ t < 0.4 ? 0 : t < 0.75 ? 1 : 2 ];
			k *= mix( vec3( 1.0 ), accent.rgb, m );
			flatten = max( flatten, accent.a * m );
		}
	}
	return mix( tex, groundTexMean, flatten ) * k;
}`;

/** Reglages communs a tous les materiaux `living` (memes objets : en changer
 *  un les change tous ; `groundGain` = accents, etats, a 1). */
const livingShared = {
  groundStateShape: { value: new THREE.Vector4() },
  groundAccentShape: { value: new THREE.Vector4() },
  groundAccentSize: { value: new THREE.Vector4() },
  groundGain: { value: new THREE.Vector2(1, 1) },
};

/** Variantes de `meadow` de la carte affichee, partagees par tous ses materiaux. */
const meadowShared = {
  groundMeadowOffset: { value: new THREE.Vector2() },
  groundMeadowCalm: { value: new THREE.Vector4() },
};

/** Variantes de `meadow` pour la carte affichee (main.ts) : taches decalees selon la graine
 *  (meme graine, memes taches), attenuees autour de `campCenter` (null : nulle part). */
export function setGroundVariation(seed: number, campCenter: { x: number; z: number } | null): void {
  const rng = new Rng((seed ^ 0x51ed270b) >>> 0);
  meadowShared.groundMeadowOffset.value.set(rng.next() * 512, rng.next() * 512);
  const [, inner, outer] = GROUND_LOOK_PARAMS.meadow.calm;
  if (campCenter) meadowShared.groundMeadowCalm.value.set(campCenter.x, campCenter.z, inner, outer);
  else meadowShared.groundMeadowCalm.value.set(0, 0, 0, 0);
}

/** Uniformes du masque continu des chemins (render/pathMask.ts) pour un materiau du sol : forme partagee, texture et
 *  couleur de la terre battue rendue. */
function pathMaskShaderUniforms(): Record<string, { value: unknown }> {
  return {
    ...pathMaskUniforms,
    pathDirtMap: { value: groundSurfaceDef(MAIN_DIRT).texture() },
    pathDirtColor: { value: new THREE.Vector3(...pathDirtColor()) },
    pathDirtTiles: { value: groundSurfaceDef(MAIN_DIRT).tiles },
  };
}

/** Chemin dessine par le masque continu (GROUND_PATHMASK) par-dessus la couleur du sol, apres la couleur de sommet ;
 *  terre du secteur de demonstration (GROUND_DEMO) dans son secteur. Herbe `living` et matieres (G82). */
const PATH_MASK_COLOR_FRAGMENT = `#include <color_fragment>
#ifdef GROUND_PATHMASK
	{
		vec2 groundMaskUv = ( vGroundXZ - pathMaskRect.xy ) * pathMaskRect.zw;
		vec2 groundDx = dFdx( vGroundXZ ), groundDz = dFdy( vGroundXZ );
		float groundPixel = max( length( groundDx ), length( groundDz ) );
		if ( pathMaskOn > 0.5 && all( greaterThanEqual( groundMaskUv, vec2( 0.0 ) ) ) && all( lessThanEqual( groundMaskUv, vec2( 1.0 ) ) ) ) {
			vec4 groundField = textureLod( pathMaskTex, groundMaskUv, 0.0 );
			float groundSdf = ( groundField.r - 0.5 ) * ${(2 * PATH_MASK_RANGE).toFixed(3)};
			if ( groundSdf < 1.35 ) {
				// Bord dessine sans son ondulation ni ses lobes (render/pathMask.ts PATH_AVANCE) : repere des lignes de passage.
				float groundSdfLisse = groundSdf - ( PATH_ELARGI + 0.07 );
				// Ondulation du bord : faible (maquette du 27/11 : contour presque lisse ; 0,115 et 0,055 avant).
				groundSdf += groundNoise( vGroundXZ * 1.9, 111u ) * 0.052 + groundNoise( vGroundXZ * 5.4, 112u ) * 0.025;
${ESSAI_G84 ? ESSAI_MASQUE_AVANT : ''}
				float groundEdge = max( groundPixel * 0.8, 0.08 );
				float groundPath = 1.0 - smoothstep( -groundEdge, groundEdge, groundSdf );${ESSAI_G84 ? ESSAI_MASQUE_APRES : ''}
				if ( groundPath > 0.0 || groundSdf < 0.30 ) {
					float groundRim = ( 1.0 - smoothstep( 0.03, 0.25, abs( groundSdf - 0.05 ) ) ) * ( 1.0 - groundPath );
#ifdef GROUND_DEMO
					float earthSample = smoothstep( -0.12, 0.12, groundNoise( vGroundXZ * 0.09, 121u ) );
					// Terre mate lue a un niveau de detail fixe : sa teinte et ses nuages, sans ses petits galets plats (les cailloux
					// et les mottes du chemin sont dessines en relief par pathDebris, le grain par pathEarth).
					vec2 earthUv = vec2( vGroundXZ.x, - vGroundXZ.y ) / demoTiles;
					vec3 earthTex = mix( textureLod( demoEarth, earthUv, 3.3 ).rgb, textureLod( demoEarth, mat2( 0.8, 0.6, -0.6, 0.8 ) * earthUv / 1.37 + vec2( 0.31, 0.57 ), 3.3 ).rgb, earthSample );
					vec3 groundDirt = earthTex * demoEarthTint * natExposure;
					// Clarte : celle de la terre mate du lieu, ramenee vers une clarte de reference (la texture varie d'un lieu a
					// l'autre : un chemin etait clair ici, sombre la).
					float groundClarte = dot( mix( vec3( PATH_CLARTE_REF ), earthTex, PATH_CLARTE_LIEU ) * demoEarthTint * natExposure * vec3( 2.0, 1.33, 0.78 ), vec3( 0.2126, 0.7152, 0.0722 ) );
					// Ocre : la terre mate du lieu, plus chaude (rouge et vert releves, bleu abaisse).
					groundDirt *= vec3( 2.0, 1.33, 0.78 );
#else
					vec2 dirtSign = vec2( 1.0, -1.0 );
					vec3 groundDirt = textureGrad( pathDirtMap, vGroundXZ * dirtSign / pathDirtTiles, groundDx * dirtSign / pathDirtTiles, groundDz * dirtSign / pathDirtTiles ).rgb * pathDirtColor;
					float groundClarte = dot( groundDirt, vec3( 0.2126, 0.7152, 0.0722 ) );
#endif
					float groundShade = dot( vColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
					// Terre battue (teinte fixe, coeur clair, flancs sombres, lisere, lignes de passage), puis mottes et petits
					// cailloux en relief. De la terre mate du lieu, seule la clarte est gardee : sa teinte variait d'un lieu a
					// l'autre (brun beige ici, orangee la).
					groundDirt = pathEarth( vGroundXZ, groundSdf, groundSdfLisse, groundPixel, groundClarte * groundShade, groundField.a, ${ESSAI_G84 ? 'uEssaiPose2.z' : '1.0'} );
					vec3 groundTerre = groundDirt;
					vec3 stoneColor;
					float stoneShade;
					float groundStone = pathDebris( vGroundXZ, groundDx, groundDz, groundPixel, normalize( vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] ) ), groundTerre, groundShade, stoneColor, stoneShade );
					// TOUFFES DE BORD (canal G du champ : 1 au pied d'une touffe basse posee sur la terre, render/pathMask.ts et
					// render/grassTufts.ts) : ombre de contact sur la terre, la touffe est posee et non collee.
					groundDirt = mix( groundDirt * stoneShade * ( 1.0 - 0.36 * smoothstep( 0.08, 0.95, groundField.g ) ), stoneColor, groundStone );
					// Un caillou du bord depasse sur l'herbe : il garde sa silhouette entiere.
					groundPath = max( groundPath, groundStone );
					// Lisiere : l'herbe s'assombrit au ras de la terre (maquette du 27/11 : trait plus marque).
					diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.83, 0.84, 0.77 ), groundRim );
					${ESSAI_G84 ? `essaiPathSet = 1.0;
					essaiPathCouv = groundPath;
					essaiPathSdf = groundSdf;
					essaiTerre = groundTerre;
					essaiHerbe = diffuseColor.rgb;` : ''}
					diffuseColor.rgb = mix( diffuseColor.rgb, groundDirt, groundPath );
				}
			}
		}
	}
#endif`;

/** MATIERE (G82, config/groundSurfaces.ts `matiere` : gamme G80 et herbe G79) : la texture de la surface, lue comme
 *  dans l'essai `?matieres=` (render/groundDemo.ts) : deux lectures (echelle et rotation differentes) choisies par un
 *  bruit lent, et une legere variation lente de clarte ; en coordonnees monde (meme point, meme valeur, quels que
 *  soient la case et le morceau). Teinte : couleur du materiau (sa teinte seule, sans teinte de rendu ni
 *  d'ambiance). Masque des chemins par-dessus quand il est actif. */
const MATIERE_MAP_FRAGMENT = `#ifdef USE_MAP
	vec2 matiereUv = vec2( vGroundXZ.x, -vGroundXZ.y ) / matiereTiles;
	vec2 matiereUv2 = mat2( 0.8, 0.6, -0.6, 0.8 ) * matiereUv / 1.37 + vec2( 0.31, 0.57 );
	float matierePick = smoothstep( -0.12, 0.12, groundNoise( vGroundXZ * 0.09, 121u ) );
	vec4 sampledDiffuseColor = vec4( mix( texture2D( map, matiereUv ).rgb, texture2D( map, matiereUv2 ).rgb, matierePick ), 1.0 );
	sampledDiffuseColor.rgb *= ( 1.0 + groundNoise( vGroundXZ * 0.18, 124u ) * 0.12 ) * matiereExposure;
	diffuseColor *= sampledDiffuseColor;
#endif`;

function applyMatiere(material: THREE.MeshLambertMaterial, id: GroundSurfaceId): void {
  const pathMask = pathMaskExperiment;
  const demo = pathMask && groundDemoActive() && groundDemoUniforms ? groundDemoUniforms : null;
  const uniforms = {
    matiereTiles: { value: GROUND_SURFACES[id].tiles },
    // G83 : meme eclaircissement que le sol naturel dans le rendu officiel de jour (render/groundDemo.ts natExposure) :
    // une matiere a le meme aspect, peinte ou posee par un biome.
    matiereExposure: groundDemoUniforms ? groundDemoUniforms.natExposure : { value: new THREE.Vector3(1, 1, 1) },
    ...(pathMask ? pathMaskShaderUniforms() : {}),
    ...(demo ?? {}),
  };
  material.userData['groundMatiere'] = id;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGroundXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvGroundXZ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${pathMask ? '\n#define GROUND_PATHMASK' : ''}${demo ? '\n#define GROUND_DEMO' : ''}\nvarying vec2 vGroundXZ;\nuniform float matiereTiles;\nuniform vec3 matiereExposure;\n${GROUND_NOISE_GLSL}\n${PATH_MASK_GLSL}\n${GROUND_DEMO_GLSL}`)
      .replace('#include <map_fragment>', MATIERE_MAP_FRAGMENT)
      .replace('#include <color_fragment>', PATH_MASK_COLOR_FRAGMENT);
  };
  material.customProgramCacheKey = () => `ground-matiere${pathMask ? '-pathmask' : ''}${demo ? '-demo' : ''}`;
}

/** `layered` : seconde lecture de la texture du materiau (herbes et terres
 *  seulement), dans le meme repere monde que la premiere (UV), tournee et
 *  agrandie, melangee a la premiere. `living` : la meme, puis etats de
 *  l'herbe, usure et accents (voir le commentaire du module) ; matieres
 *  minerales : seconde lecture seulement. `rich` : `living`, plus les plaques
 *  de matiere (minerales comprises). Eau et lave : leur shader anime, dans
 *  tous les modes (applyLiquid). Aucun effet sinon. */
export function applyGroundLayer(material: THREE.MeshLambertMaterial, id: GroundSurfaceId): void {
  if (LIQUIDS.includes(id)) {
    // Eau (G83, render/waterField.ts) : profondeur, fond visible, ondulations, courant, reflets ; lave : shader d'avant.
    if (id === 'lave') applyLiquid(material, id);
    else applyWater(material, groundClock);
    return;
  }
  // Matieres (G82) : leur texture et leur teinte dans tous les modes, comme dans l'essai.
  if (groundMatiere(id)) {
    applyMatiere(material, id);
    return;
  }
  const living = groundLookIsLiving();
  const mineral = living && MINERALS.includes(id);
  if (!(groundLook === 'layered' || living) || !(GRASS_FAMILY.includes(id) || DIRT_FAMILY.includes(id) || mineral)) return;
  const { scale, angle } = GROUND_LOOK_PARAMS.layer;
  // Paves et dalles : pas de seconde lecture (deux motifs de pierres decales se dedoubleraient).
  const weight = id === 'paves-gris' || id === 'roche-sol' ? 0 : GROUND_LOOK_PARAMS.layer.weight;
  const f = (v: number) => v.toFixed(5);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const layer = `vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	vec2 groundLayerUv = mat2( ${f(c)}, ${f(s)}, ${f(-s)}, ${f(c)} ) * vMapUv * ${f(scale)} + vec2( 0.37, 0.61 );
	sampledDiffuseColor.rgb = mix( sampledDiffuseColor.rgb, texture2D( map, groundLayerUv ).rgb, ${f(weight)} );`;
  if (!living) {
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
	${layer}
	diffuseColor *= sampledDiffuseColor;
#endif`,
      );
    };
    material.customProgramCacheKey = () => `ground-layer-${scale}-${angle}-${weight}`;
    return;
  }
  const L = GROUND_LOOK_PARAMS.living;
  livingShared.groundStateShape.value.set(...L.stateShape);
  livingShared.groundAccentShape.value.set(...L.accentShape);
  livingShared.groundAccentSize.value.set(...L.accentSize);
  const grass = GRASS_FAMILY.includes(id);
  // Minerales : ni etats ni accents (presence nulle) ; leur couleur moyenne pour `groundTexMean`.
  const meadow = groundLook === 'meadow' && grass;
  const rich = groundLook === 'rich' || groundLook === 'organic' || groundLook === 'meadow' ? richOf(groundRenderSurface(id)) : null;
  // Proposition d'essai `?ambiance=` : etat « dense » de l'herbe = couvert forestier (teinte de mousse), de la terre =
  // chemin (teinte tassee) ; litiere sur l'herbe, calme des chemins sur la terre.
  const dirt = DIRT_FAMILY.includes(groundRenderSurface(id));
  const amb = AMBIANCE && (grass || dirt) ? AMBIANCE : null;
  // Le sol des chemins continus est dessine par-dessus l'herbe du plateau (chemins du jeu, ou essais anterieurs).
  const pathMask = grass && (CHEMINS_DU_JEU || pathMaskExperiment);
  // Secteur de demonstration des matieres (G77, render/groundDemo.ts) : herbe seulement. G83 : aussi sans masque des
  // chemins (sol G79 officiel autour du camp, sol naturel des biomes), dans tous les rendus.
  const demo = grass && groundDemoActive() && groundDemoUniforms ? groundDemoUniforms : null;
  const uniforms = {
    ...livingShared,
    ...(meadow ? meadowShared : {}),
    groundStateColors: { value: (grass ? [amb ? amb.canopy.tint : L.dense, L.dry, L.wear] : [amb ? amb.packedPath.tint : ONE, ONE, ONE]).map((v) => new THREE.Vector3(...v)) },
    ...(pathMask ? pathMaskShaderUniforms() : {}),
    ...(demo ? {
      ...demo,
      demoInvDiffuse: { value: new THREE.Vector3(...groundDemoInvDiffuse(id)) },
    } : {}),
    ...(amb ? {
      groundLitter: { value: new THREE.Vector4(...(grass ? amb.canopy.litter : [1, 1, 1, 0] as const)) },
      groundAmbianceShape: { value: new THREE.Vector2(Math.max(0.25, amb.canopy.grain), grass ? 0 : amb.packedPath.calm) },
    } : {}),
    groundAccentColors: { value: (meadow ? MEADOW.accents : grass ? L.grassAccents : DIRT_ACCENTS).map((v) => new THREE.Vector4(...v)) },
    groundAccentPresence: { value: new THREE.Vector2(...(grass ? L.grassPresence : mineral ? [0, 0] : L.dirtPresence)) },
    groundTexMean: { value: new THREE.Vector3(...TEXTURE_MEAN[groundRenderSurface(id)]!) },
    ...(rich ? { groundPatchColors: { value: rich.tones.map((v) => new THREE.Vector3(...v)) }, groundPatchShape: { value: new THREE.Vector4(...rich.shape) }, groundPatchCut: { value: new THREE.Vector4(...rich.cut, meadow ? GROUND_LOOK_PARAMS.meadow.calm[0] : 0) } } : {}),
  };
  // Lus par les outils de laboratoire (reglage a chaud).
  material.userData['groundLiving'] = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 groundState;\nvarying vec3 vGroundState;\nvarying vec2 vGroundXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvGroundState = groundState;\n\tvGroundXZ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${rich ? '\n#define GROUND_PATCHES' : ''}${meadow ? '\n#define GROUND_MEADOW' : ''}${amb ? '\n#define GROUND_AMBIANCE' : ''}${pathMask ? '\n#define GROUND_PATHMASK' : ''}${demo ? '\n#define GROUND_DEMO' : ''}${LIVING_FRAGMENT_HEAD}`).replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
	${layer}
#ifdef GROUND_DEMO
	// Sol naturel d'un biome (G83) a la place de l'herbe vivante ; puis bande du village (herbe G79 ou sol du biome).
	if ( natOn > 0.5 ) sampledDiffuseColor.rgb = groundNatural( vGroundXZ, vGroundState.x ) * natExposure * demoInvDiffuse;
	else sampledDiffuseColor.rgb = groundLiving( sampledDiffuseColor.rgb );
	sampledDiffuseColor.rgb = mix( sampledDiffuseColor.rgb, groundDemoGround( vGroundXZ, vGroundState.x ) * natExposure * demoInvDiffuse, groundDemoWeight( vGroundXZ ) );
#else
	sampledDiffuseColor.rgb = groundLiving( sampledDiffuseColor.rgb );
#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,
    ).replace('#include <color_fragment>', PATH_MASK_COLOR_FRAGMENT);
  };
  material.customProgramCacheKey = () => `ground-living-${scale}-${angle}-${weight}${rich ? '-rich' : ''}${meadow ? '-meadow' : ''}${amb ? '-ambiance' : ''}${pathMask ? '-pathmask' : ''}${demo ? '-demo' : ''}`;
}

/** Horloge des liquides (secondes, rendu seulement), partagee par tous leurs
 *  materiaux ; avancee par attachGroundClock. */
const groundClock = { value: 0 };
const tickGroundClock = () => {
  groundClock.value = (performance.now() / 1000) % 3600;
};

/** Anime l'eau et la lave du groupe `group` (sol d'un plateau ou d'un
 *  morceau) : l'horloge avance avant le rendu de leurs meshes. */
export function attachGroundClock(group: THREE.Object3D): void {
  group.traverse((o) => {
    if (o instanceof THREE.Mesh && !Array.isArray(o.material) && o.material.userData['groundLiquid']) o.onBeforeRender = tickGroundClock;
  });
}

/**
 * EAU et LAVE (rendu seulement, tous les modes) : la texture glisse
 * lentement (eau : deux lectures croisees, reflets ; lave : croute qui
 * derive, fissures incandescentes qui pulsent, lueur en emissif). Au bord
 * (transitions `lisiere` et `melange`, render/surfaceBlend.ts), la marge
 * portee par l'alpha des sommets donne l'ecume de l'eau et la croute
 * refroidie de la lave.
 */
function applyLiquid(material: THREE.MeshLambertMaterial, id: GroundSurfaceId): void {
  const lava = id === 'lave';
  material.userData['groundLiquid'] = true;
  const body = lava
    ? `vec3 groundLava = texture2D( map, vMapUv + fract( vec2( 0.008, 0.005 ) * groundTime ) ).rgb;
	float groundHot = clamp( ( groundLava.r - groundLava.b ) * 2.0 - 0.3, 0.0, 1.0 );
	float groundPulse = 0.7 + 0.3 * sin( groundTime * 1.6 + groundNoise( vGroundXZ * 0.5, 71u ) * 5.0 );
	float groundCool = 1.0;
#ifdef USE_COLOR_ALPHA
	groundCool = smoothstep( 0.0, 0.35, vColor.a - 0.5 );
#endif
	diffuseColor.rgb *= groundLava;
	totalEmissiveRadiance += groundLava * groundHot * groundPulse * groundCool * 1.6;`
    : `vec2 groundUvA = vMapUv + fract( vec2( 0.031, 0.017 ) * groundTime );
	vec2 groundUvB = mat2( 0.8, 0.6, -0.6, 0.8 ) * vMapUv * 1.31 + fract( vec2( -0.019, 0.027 ) * groundTime );
	vec3 groundWater = max( texture2D( map, groundUvA ).rgb, texture2D( map, groundUvB ).rgb );
	groundWater *= 1.0 + 0.12 * groundNoise( vGroundXZ * 0.22 + vec2( groundTime * 0.02, 0.0 ), 61u );
#ifdef USE_COLOR_ALPHA
	float groundFoam = 1.0 - smoothstep( 0.02, 0.16 + 0.06 * groundNoise( vGroundXZ * 3.0 + groundTime * 0.4, 62u ), vColor.a - 0.5 );
	groundWater = mix( groundWater, vec3( 0.75, 0.85, 0.85 ), groundFoam * 0.8 );
#endif
	diffuseColor.rgb *= groundWater;`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms['groundTime'] = groundClock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGroundXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvGroundXZ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vGroundXZ;\nuniform float groundTime;${GROUND_NOISE_GLSL}`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP\n\t${body}\n#endif`);
  };
  material.customProgramCacheKey = () => `ground-liquid-${lava ? 'lave' : 'eau'}`;
  // Voile de brume (render/contactMap.ts, rendu officiel 2026-11-07) : l'eau est voilee comme le sol.
  applyContactShading(material);
}

/** Eclairement d'un sol plat (lineaire, deja divise par pi : ce que
 *  multiplie l'albedo), fourni par la scene (main.ts) : vignettes. */
let swatchLight: Rgb = [0.65, 0.65, 0.65];

export function setGroundSwatchLight(light: Rgb): void {
  swatchLight = light;
}

/** Couleur RENDUE (lineaire) d'un texel blanc de la surface `id` en
 *  `living`, sur un sol plat au niveau 0, hors variation : couleur et teinte
 *  de sa matiere, son etat, l'eclairement de la scene. */
function swatchFactor(id: GroundSurfaceId): Rgb {
  const render = groundRenderSurface(id);
  const color = GROUND_SURFACES[render].color;
  const tint = groundLookTint(render);
  const L = GROUND_LOOK_PARAMS.living;
  const state = id === 'herbe-dense' ? L.dense : id === 'herbe-prairie' ? L.dry : ONE;
  const at = (k: 0 | 1 | 2) => color[k] * tint[k] * state[k] * swatchLight[k];
  return [at(0), at(1), at(2)];
}

/** Vignette de l'outil Surface en `living` (URL d'image) : la texture de la
 *  matiere de la surface, a sa couleur rendue (swatchFactor) — la meme
 *  texture pour toutes les herbes, comme en jeu. Calculee une fois. */
export async function groundSwatchUrl(id: GroundSurfaceId, opts: { px?: number; crop?: number } = {}): Promise<string> {
  const render = groundRenderSurface(id);
  const entry = GROUND_TEXTURES.find((t) => t.id === render);
  const img = new Image();
  // Matieres (G82) : leur propre texture, dans son dossier.
  img.src = groundTextureUrl(entry ? `${groundTextureDir(entry)}/${entry.file}` : 'ground_grass.png');
  await img.decode();
  // G83 : taille (pixels) et part de la texture montree (1 : l'image entiere ; 0,625 d'une matiere de 4 cases : deux
  // cases et demie, proche de l'echelle du jeu, le motif reste lisible).
  const size = opts.px ?? 48;
  const crop = Math.min(1, Math.max(0.1, opts.crop ?? 1));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, img.naturalWidth * crop, img.naturalHeight * crop, 0, 0, size, size);
  // Gue (G83) : eau peu profonde, fond de sable visible (comme en jeu) : vignette distincte de l'eau.
  if (id === 'eau-gue') {
    const sand = new Image();
    sand.src = groundTextureUrl('variants/sable.png');
    await sand.decode();
    g.globalAlpha = 0.5;
    g.drawImage(sand, 0, 0, size, size);
    g.globalAlpha = 1;
  }
  const data = g.getImageData(0, 0, size, size);
  const k = swatchFactor(id);
  const decode = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const encode = (v: number) => Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  for (let i = 0; i < data.data.length; i += 4) {
    for (let c = 0; c < 3; c++) data.data[i + c] = encode(decode(data.data[i + c]!) * k[c]!);
  }
  g.putImageData(data, 0, 0);
  return canvas.toDataURL();
}
