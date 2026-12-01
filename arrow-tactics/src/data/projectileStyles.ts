import { COLORS, PLAYER_ARROW_ARC_HEIGHT } from '../config/constants';

/**
 * APPARENCE DES PROJECTILES (2026-12-01, demande d'Antoine : « dans l'editeur d'equipement, rajoute-moi une section
 * projectile que je puisse modifier les fleches et projectiles de chaque unite ou batiment »). Decisions d'Antoine :
 * APPARENCE SEULEMENT (degats, portee, cadence et vitesse de vol restent ceux des donnees de jeu), fleche REGLABLE
 * (longueur, epaisseur, pointe, empennage, couleurs, echelle, hauteur de l'arc), quatre familles :
 *  - `archer` : fleches des unites a arc (render/projectiles.ts, vol purement visuel) ;
 *  - `tower` : fleches des batiments defensifs (meme vue, vol simule) ;
 *  - `ballista` : carreau de la Baliste (render/playerArrowView.ts : modele importe d'origine recolore, ou fleche
 *    reglable) ;
 *  - `fireball` : boule de feu des sorts (render/fireballView.ts : taille, couleurs, hauteur de l'arc).
 * Les reglages s'exportent depuis l'editeur dans `public/projectiles.json` (format ci-dessous), lu par le jeu au
 * demarrage (render/projectileStyles.ts) ; sans fichier : apparence d'origine (defaultProjectileStyles). Module pur.
 */
export type ProjectileStyleId = 'archer' | 'tower' | 'ballista' | 'fireball';
export const PROJECTILE_STYLE_ORDER: readonly ProjectileStyleId[] = ['archer', 'tower', 'ballista', 'fireball'];
export const PROJECTILE_STYLE_LABELS: Readonly<Record<ProjectileStyleId, string>> = {
  archer: 'Flèches des Archers',
  tower: 'Flèches de la Tour',
  ballista: 'Carreau de la Baliste',
  fireball: 'Boule de feu (sorts)',
};

/** Fleche : fut, pointe (devant, -Z local) et empennage (derriere), en cases ; couleurs `#rrggbb`. */
export interface ArrowStyle {
  forme: 'fleche';
  /** Carreau de la Baliste : modele importe d'origine (recolore, a l'echelle) ou fleche reglable ; les autres
   *  familles sont toujours `reglable`. */
  modele: 'origine' | 'reglable';
  longueur: number;
  epaisseur: number;
  pointe: number;
  empennage: number;
  /** Facteur sur toute la fleche. */
  echelle: number;
  /** Hauteur de l'arc du vol (cases), visuelle. */
  arc: number;
  pointeCouleur: string;
  futCouleur: string;
  empennageCouleur: string;
  /** Empennage a la couleur du camp (bleu clair du joueur, rouge des ennemis) au lieu de `empennageCouleur`. */
  empennageCamp: boolean;
}

/** Boule de feu : facteur de taille, hauteur de l'arc, couleurs `#rrggbb`. */
export interface FireballStyle {
  forme: 'boule';
  taille: number;
  arc: number;
  coeur: string;
  coque: string;
  halo: string;
  haloExterieur: string;
  traine: string;
}

export interface ProjectileStyleSet {
  archer: ArrowStyle;
  tower: ArrowStyle;
  ballista: ArrowStyle;
  fireball: FireballStyle;
}

export const PROJECTILE_STYLES_FORMAT = 'arrow-tactics-projectiles';
export const PROJECTILE_STYLES_VERSION = 1;

/** Bornes des reglages (cases ou facteurs) : l'editeur et la lecture du fichier les appliquent. */
export const ARROW_STYLE_LIMITS = {
  longueur: [0.1, 3],
  epaisseur: [0.005, 0.3],
  pointe: [0.01, 0.5],
  empennage: [0, 0.8],
  echelle: [0.2, 4],
  arc: [0, 8],
} as const satisfies Record<string, readonly [number, number]>;
export const FIREBALL_STYLE_LIMITS = { taille: [0.2, 4], arc: [0, 6] } as const satisfies Record<string, readonly [number, number]>;

/** Couleur `#rrggbb` d'une couleur numerique. */
export function colorHex(n: number): string {
  return `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;
}

/** Couleur numerique d'une couleur `#rrggbb`. */
export function colorNumber(hex: string): number {
  return parseInt(hex.slice(1), 16);
}

/** Apparence d'origine (celle du jeu avant l'editeur) : fleches de l'Archer et de la Tour en trois boites (fut 0,5,
 *  pointe acier sombre, empennage a la couleur du camp), carreau de la Baliste au modele importe (acier, bois, bleu du
 *  joueur ; arc de 3,5), boule de feu blanc chaud, orange et rouge-orange. */
export function defaultProjectileStyles(): ProjectileStyleSet {
  const fleche = (): ArrowStyle => ({
    forme: 'fleche', modele: 'reglable', longueur: 0.5, epaisseur: 0.035, pointe: 0.06, empennage: 0.14, echelle: 1, arc: 0.3,
    pointeCouleur: colorHex(COLORS.steelDark), futCouleur: colorHex(COLORS.blade), empennageCouleur: colorHex(COLORS.playerHead), empennageCamp: true,
  });
  return {
    archer: fleche(),
    tower: fleche(),
    ballista: {
      forme: 'fleche', modele: 'origine', longueur: 1, epaisseur: 0.06, pointe: 0.12, empennage: 0.26, echelle: 1, arc: PLAYER_ARROW_ARC_HEIGHT,
      pointeCouleur: colorHex(COLORS.steel), futCouleur: colorHex(COLORS.arrowWood), empennageCouleur: colorHex(COLORS.playerZone), empennageCamp: false,
    },
    fireball: {
      forme: 'boule', taille: 1, arc: 0.9,
      coeur: colorHex(COLORS.fireCoreBright), coque: colorHex(COLORS.fireGlow), halo: colorHex(COLORS.fireGlow), haloExterieur: colorHex(COLORS.fireOuterGlow), traine: colorHex(COLORS.fireGlow),
    },
  };
}

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const clamp = (v: number, [lo, hi]: readonly [number, number]): number => Math.min(hi, Math.max(lo, v));
const round = (v: number): number => Math.round(v * 1000) / 1000;

function readArrow(raw: unknown, base: ArrowStyle, allowModel: boolean): ArrowStyle {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: ArrowStyle = { ...base };
  for (const key of Object.keys(ARROW_STYLE_LIMITS) as (keyof typeof ARROW_STYLE_LIMITS)[]) {
    const v = o[key];
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = round(clamp(v, ARROW_STYLE_LIMITS[key]));
  }
  for (const key of ['pointeCouleur', 'futCouleur', 'empennageCouleur'] as const) {
    const v = o[key];
    if (typeof v === 'string' && COLOR_RE.test(v)) out[key] = v.toLowerCase();
  }
  if (typeof o['empennageCamp'] === 'boolean') out.empennageCamp = o['empennageCamp'];
  if (allowModel && (o['modele'] === 'origine' || o['modele'] === 'reglable')) out.modele = o['modele'];
  if (!allowModel) out.modele = 'reglable';
  return out;
}

function readFireball(raw: unknown, base: FireballStyle): FireballStyle {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: FireballStyle = { ...base };
  for (const key of Object.keys(FIREBALL_STYLE_LIMITS) as (keyof typeof FIREBALL_STYLE_LIMITS)[]) {
    const v = o[key];
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = round(clamp(v, FIREBALL_STYLE_LIMITS[key]));
  }
  for (const key of ['coeur', 'coque', 'halo', 'haloExterieur', 'traine'] as const) {
    const v = o[key];
    if (typeof v === 'string' && COLOR_RE.test(v)) out[key] = v.toLowerCase();
  }
  return out;
}

/** Relecture d'un fichier de styles (ou d'un texte colle dans l'editeur) : format verifie, chaque famille partant de
 *  l'apparence d'origine, valeurs bornees, couleurs `#rrggbb` ; familles et champs inconnus ignores. Leve une erreur
 *  lisible si ce n'est pas un fichier de projectiles. */
export function parseProjectileStyles(raw: unknown): ProjectileStyleSet {
  const o = (raw && typeof raw === 'object' ? raw : null) as Record<string, unknown> | null;
  if (!o || o['format'] !== PROJECTILE_STYLES_FORMAT) throw new Error(`ce n'est pas un fichier de projectiles (format « ${PROJECTILE_STYLES_FORMAT} » attendu)`);
  const p = (o['projectiles'] && typeof o['projectiles'] === 'object' ? o['projectiles'] : {}) as Record<string, unknown>;
  const base = defaultProjectileStyles();
  return {
    archer: readArrow(p['archer'], base.archer, false),
    tower: readArrow(p['tower'], base.tower, false),
    ballista: readArrow(p['ballista'], base.ballista, true),
    fireball: readFireball(p['fireball'], base.fireball),
  };
}

/** Texte du fichier `projectiles.json` (format, version, familles dans l'ordre de l'editeur). */
export function serializeProjectileStyles(set: ProjectileStyleSet): string {
  const projectiles: Record<string, unknown> = {};
  for (const id of PROJECTILE_STYLE_ORDER) projectiles[id] = set[id];
  return `${JSON.stringify({ format: PROJECTILE_STYLES_FORMAT, version: PROJECTILE_STYLES_VERSION, projectiles }, null, 2)}\n`;
}
