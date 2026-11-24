import * as THREE from 'three';
import { biomeGroundField, type BiomeGroundField } from '../config/biomeGround';
import { GROUND_TEXTURES, groundMatiere, groundTextureDir, type GroundTextureId } from '../config/groundSurfaces';
import type { MapDef } from '../config/mapDef';
import { ambiance, ambianceId } from './ambiance';
import { groundTextureUrl } from './textures';

/**
 * SECTEUR DE DEMONSTRATION DES MATIERES (2026-11-29, G77 ; essai, a juger avant toute generalisation). Actif seulement
 * avec `?ambiance=sousbois-nuit&matieres=demo` : dans un disque autour d'un batiment du village et d'une lisiere
 * (setGroundDemoSector, render/board.ts), le shader de l'herbe (render/groundLook.ts, define GROUND_DEMO) remplace la
 * matiere du sol par trois textures stylisees : herbe clairsemee avec mousse, litiere forestiere (sous couvert,
 * transition irreguliere) et terre tassee (chemins dessines par le masque continu, render/pathMask.ts). Hors du disque,
 * et apres bascule, le sol actuel. Textures : public/textures/ground/matieres/, generees par le projet
 * (tools/ground-textures/generate-matieres.mjs).
 *
 * COMPARAISON sur la meme scene : touche F7 (ou `window.arrowMatieres.basculer()`), meme camera et meme eclairage ;
 * aucune reconstruction (un uniforme). Purement visuel.
 *
 * ESSAI DE LA TERRE (2026-11-23, G78) : `?ambiance=sousbois-nuit&matieres=terre`. L'herbe d'essai et le trace G77
 * sont gardes comme reference ; le secteur couvre tout le village (render/board.ts) et F7 compare les deux terres des
 * chemins et des parvis : terre mate G78 (terre-mate.png, affichee au chargement) et terre G77 (terre-tassee.png).
 * Meme herbe, meme trace, meme eclairage : seules la texture de terre et sa teinte changent (valeurs d'uniformes,
 * aucune recompilation ; shader inchange).
 *
 * GAMME DE SOLS (2026-11-24, G80, demande d'Antoine) : `?matieres=gamme`, de nuit (`ambiance=sousbois-nuit`) ou de
 * jour (`ambiance=sousbois` : les chemins y sont alors dessines par le meme masque continu, render/pathMask.ts). Le
 * TEMOIN est la scene G79 intacte (herbe d'essai, secteur du village) ; les 18 prototypes (GROUND_RANGE, textures de
 * public/textures/ground/gamme/) remplacent l'herbe sur TOUTE la carte. Terre mate G78 des chemins et des parvis,
 * trace, litiere sous les arbres et lumieres identiques d'une matiere a l'autre. Choix sans rechargement ni mouvement
 * de camera (valeurs d'uniformes) : panneau ui/groundRangePanel.ts, F7 / Maj+F7, `window.arrowMatieres.choisir(id)` ;
 * `?sol=H2` choisit la matiere au chargement.
 */
/**
 * SOL G79 OFFICIEL ET SOL NATUREL DES BIOMES (2026-11-24, G83, decision d'Antoine) : sans parametre, mode `village`,
 * dans TOUS les rendus (officiel, Sous-bois de jour et de nuit) : herbe G79 autour du camp de depart (bande de
 * G79_EXTENT.band cases au-dela de l'enceinte, fondu irregulier de G79_EXTENT.fade), comme l'essai `matieres=terre`
 * (terre mate des chemins et litiere sous couvert la ou l'ambiance les dessine). Carte d'un BIOME (data/biomes.ts) :
 * la bande prend le sol de village du biome, et tout le sol naturel (cases d'herbe non peintes) prend les couches de
 * matieres du biome (config/biomeGround.ts, setGroundNatural). `?matieres=off` : sol d'avant G83 (comparaison).
 * Les essais `demo`, `terre` et `gamme` restent disponibles tels quels.
 */
type GroundDemoMode = 'village' | 'demo' | 'terre' | 'gamme';
const PARAMS = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
const MODE: GroundDemoMode | null = (() => {
  const value = PARAMS?.get('matieres');
  if (value === 'off') return null;
  if (value === 'gamme' && (ambiance()?.pathMask === true || ambianceId() === 'sousbois')) return 'gamme';
  if ((value === 'demo' || value === 'terre') && ambiance()?.pathMask === true) return value;
  return 'village';
})();
const ACTIVE = MODE !== null;
/** Chemins dessines par le masque continu (meme condition que render/pathMask.ts, sans l'importer : cycle). */
const PATH_MASK = ambiance()?.pathMask === true || MODE === 'gamme';

export function groundDemoActive(): boolean {
  return ACTIVE;
}

/** Mode : `village` (officiel, G83), `demo` (secteur G77), `terre` (G78, village entier) ou `gamme` (G80) ; null avec
 *  `?matieres=off`. */
export function groundDemoMode(): GroundDemoMode | null {
  return MODE;
}

function load(name: string, onLoad?: () => void, dir = 'matieres'): THREE.Texture {
  const t = new THREE.TextureLoader().load(groundTextureUrl(`${dir}/${name}.png`), onLoad, undefined, onLoad);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Teinte de la terre G77 (terre-tassee). */
const EARTH_G77_TINT = new THREE.Vector3(1.12, 1.12, 1.14);
/** Teinte de la terre mate G78 (terre-mate) : legerement chaude pour rester brun-gris sous la lune froide, et assez
 *  sombre pour que le passage a l'herbe d'essai (plus sombre que l'herbe actuelle) garde le contraste du sol de nuit
 *  actuel (rapport chemin / herbe voisine mesure sur la meme image figee ; PROVISOIRE, calibree sur les captures). */
const EARTH_MATTE_TINT = new THREE.Vector3(0.99, 0.86, 0.654);
/** Texture neutre (1 x 1, gris moyen) tant qu'une matiere n'est pas choisie. */
const PLACEHOLDER = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
PLACEHOLDER.needsUpdate = true;
/** Rendu officiel sans ambiance (G83, PROVISOIRE) : eclaircissement des matieres et de l'herbe G79, calibrees sous le
 *  Sous-bois. Mesure (graine 2024, vue de depart, memes pixels avec et sans bande) : l'herbe officielle est 1,44 fois
 *  plus lumineuse que l'herbe G79 (vert 1,55, rouge 1,09, bleu 1,07). Gain retenu ~1,25 en luminance (plus fort sur le
 *  vert) : la bande rejoint la prairie sans trou sombre et reste un peu plus sombre et moussue qu'elle. */
const OFFICIAL_EXPOSURE = [1.3, 1.5, 1.22] as const;
// Terre mate G78 : chemins du village dans les essais `terre` et `gamme`, et dans le sol officiel la ou le masque des
// chemins est actif (Sous-bois de nuit).
const earthMatte = MODE === 'terre' || MODE === 'gamme' || (MODE === 'village' && PATH_MASK) ? load('terre-mate') : null;

/** Uniformes partages par les materiaux d'herbe (render/groundLook.ts). Teintes : calibrage sur l'eclairage de nuit. */
export const groundDemoUniforms = ACTIVE
  ? {
      demoOn: { value: 1 },
      /** Centre (monde x, z) et rayon (cases) du secteur. */
      demoSector: { value: new THREE.Vector3(0, 0, 0) },
      /** Bord du secteur : fondu (cases) et irregularite (cases, bruit lent) ; G77 et G78 : 3 et 0 (disque net). */
      demoEdge: { value: new THREE.Vector2(3, 0) },
      demoGrass: { value: load('herbe-mousse') },
      demoLitter: { value: load('litiere') },
      // Terre G77 : seulement pour les essais (sol officiel : terre mate, ou rien sans masque des chemins).
      demoEarth: { value: MODE === 'village' ? (earthMatte ?? PLACEHOLDER) : load('terre-tassee') },
      /** Cases couvertes par une image (4 : 128 pixels par case). */
      demoTiles: { value: 4 },
      demoGrassTint: { value: new THREE.Vector3(1.55, 1.6, 1.42) },
      demoLitterTint: { value: new THREE.Vector3(1.4, 1.34, 1.28) },
      demoEarthTint: { value: EARTH_G77_TINT.clone() },
      // SOL NATUREL D'UN BIOME (G83, setGroundNatural) : poids des couches par case (texture, lecture lineaire), matieres
      // et teintes de la base et des trois couches ; `natOn` 0 : sol du rendu (herbe vivante). `natExposure` : rendu
      // officiel de jour (sans ambiance), matieres et herbe G79 calibrees sous le Sous-bois.
      natOn: { value: 0 },
      natWeights: { value: PLACEHOLDER as THREE.Texture },
      natRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      natTex0: { value: PLACEHOLDER as THREE.Texture },
      natTex1: { value: PLACEHOLDER as THREE.Texture },
      natTex2: { value: PLACEHOLDER as THREE.Texture },
      natTex3: { value: PLACEHOLDER as THREE.Texture },
      natTint0: { value: new THREE.Vector3(1, 1, 1) },
      natTint1: { value: new THREE.Vector3(1, 1, 1) },
      natTint2: { value: new THREE.Vector3(1, 1, 1) },
      natTint3: { value: new THREE.Vector3(1, 1, 1) },
      natExposure: { value: new THREE.Vector3(...(ambiance() ? [1, 1, 1] as const : OFFICIAL_EXPOSURE)) },
    }
  : null;
/** Terre G77 : texture chargee ci-dessus (mode `terre` : seconde terre de la comparaison). */
const earthG77 = groundDemoUniforms?.demoEarth.value ?? null;
if (groundDemoUniforms && earthMatte) {
  groundDemoUniforms.demoEarth.value = earthMatte;
  groundDemoUniforms.demoEarthTint.value.copy(EARTH_MATTE_TINT);
}

/** Famille d'une matiere de la gamme (G80 ; `motif` : G82). */
export type GroundRangeFamily = 'temoin' | 'motif' | 'herbe' | 'terre' | 'sable';
export interface GroundRangeEntry {
  /** Identifiant court (H1, T4, S3, M1...), celui des echanges avec Antoine. */
  id: string;
  name: string;
  family: GroundRangeFamily;
  /** Fichier (sans extension) de public/textures/ground/gamme/, ou de `dir` ; null : herbe d'essai G79. */
  file: string | null;
  /** Dossier du fichier sous public/textures/ground/ (defaut : gamme). */
  dir?: string;
}
/** Temoin, motif G79 (G82 : meme dessin que l'herbe d'essai, autre matiere dans ses zones de terre ; meme teinte et
 *  meme etendue que le temoin) et 18 prototypes G80. MEMES identifiants, noms et fichiers que le generateur
 *  (tools/ground-textures/generate-matieres.mjs : GROUND_RANGE et G79_MOTIF, qui portent les couleurs). */
export const GROUND_RANGE: readonly GroundRangeEntry[] = [
  { id: 'G79', name: "Témoin G79 (herbe d'essai)", family: 'temoin', file: null },
  { id: 'M1', name: 'Prairie verdoyante', family: 'motif', file: 'g79-verdoyante', dir: 'matieres' },
  { id: 'M2', name: 'Prairie naturelle', family: 'motif', file: 'g79-naturelle', dir: 'matieres' },
  { id: 'M3', name: 'Prairie sèche', family: 'motif', file: 'g79-seche', dir: 'matieres' },
  { id: 'H1', name: 'Vert frais', family: 'herbe', file: 'h1-vert-frais' },
  { id: 'H2', name: 'Vert prairie', family: 'herbe', file: 'h2-vert-prairie' },
  { id: 'H3', name: 'Vert profond', family: 'herbe', file: 'h3-vert-profond' },
  { id: 'H4', name: 'Vert olive', family: 'herbe', file: 'h4-vert-olive' },
  { id: 'H5', name: 'Vert sec', family: 'herbe', file: 'h5-vert-sec' },
  { id: 'H6', name: 'Vert pâle', family: 'herbe', file: 'h6-vert-pale' },
  { id: 'T1', name: 'Herbe dominante, terre brune', family: 'terre', file: 't1-herbe-terre-brune' },
  { id: 'T2', name: 'Herbe dominante, terre chaude', family: 'terre', file: 't2-herbe-terre-chaude' },
  { id: 'T3', name: 'Mélange équilibré, terre brune', family: 'terre', file: 't3-melange-terre-brune' },
  { id: 'T4', name: 'Mélange équilibré, terre chaude', family: 'terre', file: 't4-melange-terre-chaude' },
  { id: 'T5', name: 'Terre brune dominante', family: 'terre', file: 't5-terre-brune' },
  { id: 'T6', name: 'Terre chaude dominante', family: 'terre', file: 't6-terre-chaude' },
  { id: 'S1', name: 'Herbe sur sable beige', family: 'sable', file: 's1-herbe-sable-beige' },
  { id: 'S2', name: 'Herbe sur sable doré', family: 'sable', file: 's2-herbe-sable-dore' },
  { id: 'S3', name: 'Herbe clairsemée, sable beige', family: 'sable', file: 's3-clairsemee-sable-beige' },
  { id: 'S4', name: 'Herbe clairsemée, sable doré', family: 'sable', file: 's4-clairsemee-sable-dore' },
  { id: 'S5', name: 'Sable beige dominant', family: 'sable', file: 's5-sable-beige' },
  { id: 'S6', name: 'Sable doré dominant', family: 'sable', file: 's6-sable-dore' },
];
export const GROUND_RANGE_FAMILIES: readonly { id: GroundRangeFamily; label: string }[] = [
  { id: 'temoin', label: 'Témoin' },
  { id: 'motif', label: 'Motif G79' },
  { id: 'herbe', label: 'Herbes' },
  { id: 'terre', label: 'Herbes terreuses' },
  { id: 'sable', label: 'Herbes sableuses et sables' },
];

/** Herbe d'essai G79 et sa teinte (temoin) ; les prototypes portent leur couleur finale (teinte neutre). */
const G79_GRASS = groundDemoUniforms?.demoGrass.value ?? null;
const G79_GRASS_TINT = new THREE.Vector3(1.55, 1.6, 1.42);
const RANGE_TINT = new THREE.Vector3(1, 1, 1);
/** Rayon du secteur d'un prototype : toute la carte (le temoin garde le secteur G79, le village). */
const WHOLE_MAP = 1e5;
const villageSector = new THREE.Vector3(0, 0, 0);
/** Bord du secteur du village : fondu et irregularite (cases). G77 et G78 : 3 et 0. */
const villageEdge = new THREE.Vector2(3, 0);
/** SOL G79 PROLONGE AUTOUR DU CAMP (2026-11-24, G82, demande d'Antoine : il semblait s'arreter au bord des
 *  palissades). Herbe d'essai pleine jusqu'a `band` cases au-dela de l'enceinte, puis fondu de `fade` cases vers le
 *  terrain sauvage, bord rendu irregulier par un bruit lent d'amplitude `noise` cases (aucun cercle visible). Avant :
 *  fondu de 3 cases qui commencait a l'enceinte. Valeurs PROVISOIRES, jugees au zoom habituel. */
export const G79_EXTENT = { band: 5, fade: 7, noise: 2.5 };
/** Textures des prototypes, chargees des le depart (aucun sol noir au premier choix). */
const rangeTextures = new Map<string, { texture: THREE.Texture; ready: Promise<void> }>();
if (MODE === 'gamme') {
  for (const e of GROUND_RANGE) {
    if (!e.file) continue;
    let done!: () => void;
    const ready = new Promise<void>((resolve) => (done = resolve));
    rangeTextures.set(e.id, { texture: load(e.file, () => done(), e.dir ?? 'gamme'), ready });
  }
}
/** Temoin et motif G79 : herbe d'essai (ou son motif), sa teinte et l'etendue du village ; prototypes G80 : toute la
 *  carte, teinte neutre. */
const villageLook = (entry: GroundRangeEntry): boolean => entry.family === 'temoin' || entry.family === 'motif';
const initialRange = GROUND_RANGE.find((e) => e.id === PARAMS?.get('sol')?.toUpperCase()) ?? GROUND_RANGE[0]!;
let rangeCurrent: GroundRangeEntry = GROUND_RANGE[0]!;
let rangeRequest = 0;
const rangeListeners = new Set<(entry: GroundRangeEntry) => void>();

function applyRange(entry: GroundRangeEntry): void {
  const u = groundDemoUniforms;
  if (!u) return;
  rangeCurrent = entry;
  const tex = entry.file ? rangeTextures.get(entry.id)?.texture : G79_GRASS;
  if (tex) u.demoGrass.value = tex;
  const village = villageLook(entry);
  u.demoGrassTint.value.copy(village ? G79_GRASS_TINT : RANGE_TINT);
  u.demoSector.value.set(villageSector.x, villageSector.y, village ? villageSector.z : WHOLE_MAP);
  u.demoEdge.value.copy(villageEdge);
  for (const f of rangeListeners) f(entry);
}

/** Textures des matieres (sol naturel et sol de village d'un biome, G83), chargees a la demande et partagees. */
const matiereTextures = new Map<string, THREE.Texture>();
function matiereTexture(id: GroundTextureId): THREE.Texture {
  let t = matiereTextures.get(id);
  if (!t) {
    const e = GROUND_TEXTURES.find((v) => v.id === id);
    t = e ? load(e.file.replace(/\.png$/, ''), undefined, groundTextureDir(e)) : PLACEHOLDER;
    matiereTextures.set(id, t);
  }
  return t;
}
const matiereTint = (id: GroundTextureId): readonly [number, number, number] => groundMatiere(id)?.tint ?? [1, 1, 1];

let naturalField: BiomeGroundField | null = null;

/**
 * SOL NATUREL de la carte `map` (G83) : a chaque nouveau plateau (jeu, apercu, test, editeur), avant la construction du
 * sol. Carte d'un biome : couches de matieres (poids par case, config/biomeGround.ts) sur tout le sol naturel, sol de
 * village du biome dans la bande du camp. Sans biome (reference G79), `null` ou essai `gamme` : herbe du rendu, herbe
 * G79 au village. Valeurs d'uniformes : aucune recompilation (les materiaux d'herbe lisent `natOn`).
 */
export function setGroundNatural(map: MapDef | null): BiomeGroundField | null {
  naturalField = map && MODE !== 'gamme' ? biomeGroundField(map) : null;
  const u = groundDemoUniforms;
  if (!u) return naturalField;
  if (MODE === 'village' || MODE === 'terre') {
    const village = naturalField?.biome.village;
    u.demoGrass.value = village ? matiereTexture(village) : (G79_GRASS ?? PLACEHOLDER);
    u.demoGrassTint.value.set(...(village ? matiereTint(village) : ([G79_GRASS_TINT.x, G79_GRASS_TINT.y, G79_GRASS_TINT.z] as const)));
  }
  const old = u.natWeights.value;
  if (!naturalField) {
    u.natOn.value = 0;
    u.natWeights.value = PLACEHOLDER;
  } else {
    const f = naturalField;
    const tex = new THREE.DataTexture(f.data, f.width, f.height, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    u.natWeights.value = tex;
    u.natRect.value.set(f.minX, f.minZ, 1 / f.width, 1 / f.height);
    const slots = [[u.natTex0, u.natTint0], [u.natTex1, u.natTint1], [u.natTex2, u.natTint2], [u.natTex3, u.natTint3]] as const;
    slots.forEach(([t, tint], k) => {
      const id = f.layers[k];
      t.value = id ? matiereTexture(id) : PLACEHOLDER;
      tint.value.set(...(id ? matiereTint(id) : ([1, 1, 1] as const)));
    });
    u.natOn.value = 1;
  }
  if (old !== PLACEHOLDER && old !== u.natWeights.value) old.dispose();
  return naturalField;
}

/** Sol naturel du plateau en cours (minimap, touffes) ; null sans biome. */
export function groundNaturalField(): BiomeGroundField | null {
  return naturalField;
}

/** Matiere de la gamme affichee (G80) ; null hors mode `gamme`. */
export function groundRangeCurrent(): GroundRangeEntry | null {
  return MODE === 'gamme' ? rangeCurrent : null;
}

/** Choisit une matiere de la gamme (identifiant de GROUND_RANGE) : appliquee des que sa texture est chargee, sans
 *  reconstruction ni mouvement de camera. Le dernier choix l'emporte. */
export async function selectGroundRange(id: string): Promise<boolean> {
  const entry = GROUND_RANGE.find((e) => e.id === id.toUpperCase());
  if (MODE !== 'gamme' || !groundDemoUniforms || !entry) return false;
  const request = ++rangeRequest;
  if (entry.file) await rangeTextures.get(entry.id)?.ready;
  if (request !== rangeRequest) return false;
  applyRange(entry);
  return true;
}

/** Matiere suivante (`step` 1) ou precedente (-1) dans l'ordre de GROUND_RANGE. */
export function stepGroundRange(step: number): Promise<boolean> {
  const i = GROUND_RANGE.indexOf(rangeCurrent);
  const n = GROUND_RANGE.length;
  return selectGroundRange(GROUND_RANGE[(((i + step) % n) + n) % n]!.id);
}

/** Abonnement au changement de matiere (panneau de choix). */
export function onGroundRangeChange(listener: (entry: GroundRangeEntry) => void): () => void {
  rangeListeners.add(listener);
  return () => rangeListeners.delete(listener);
}

/** Secteur de demonstration (monde) : a chaque nouveau plateau. Mode `gamme` : secteur du temoin (le village), la
 *  matiere choisie est reappliquee. `edge` : fondu et irregularite du bord (cases ; defaut 3 et 0, G77 et G78). */
export function setGroundDemoSector(x: number, z: number, radius: number, edge: { fade: number; noise: number } = { fade: 3, noise: 0 }): void {
  villageSector.set(x, z, radius);
  villageEdge.set(edge.fade, edge.noise);
  groundDemoUniforms?.demoSector.value.set(x, z, radius);
  groundDemoUniforms?.demoEdge.value.copy(villageEdge);
  if (MODE === 'gamme') applyRange(rangeCurrent);
}

/** Sol G79 du village (modes `terre` et `gamme`, G82) : herbe d'essai jusqu'a G79_EXTENT.band cases au-dela de
 *  l'enceinte de demi-largeur `enclosureHalf`, puis fondu irregulier de G79_EXTENT.fade cases. */
export function setGroundDemoVillage(x: number, z: number, enclosureHalf: number): void {
  setGroundDemoSector(x, z, enclosureHalf + G79_EXTENT.band + G79_EXTENT.fade, { fade: G79_EXTENT.fade, noise: G79_EXTENT.noise });
}
if (MODE === 'gamme' && initialRange !== GROUND_RANGE[0]) void selectGroundRange(initialRange.id);

/** Bascule (F7). Mode `demo` : matieres d'essai / sol actuel ; mode `terre` : terre mate / terre G77. Renvoie vrai si
 *  l'essai (matieres d'essai, terre mate) est affiche. Mode `gamme` : matiere suivante. */
export function toggleGroundDemo(): boolean {
  if (!groundDemoUniforms) return false;
  if (MODE === 'gamme') {
    void stepGroundRange(1);
    return true;
  }
  if (earthMatte && earthG77) {
    const matte = groundDemoUniforms.demoEarth.value !== earthMatte;
    groundDemoUniforms.demoEarth.value = matte ? earthMatte : earthG77;
    groundDemoUniforms.demoEarthTint.value.copy(matte ? EARTH_MATTE_TINT : EARTH_G77_TINT);
    return matte;
  }
  groundDemoUniforms.demoOn.value = groundDemoUniforms.demoOn.value > 0 ? 0 : 1;
  return groundDemoUniforms.demoOn.value > 0;
}

if (ACTIVE && typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>)['arrowMatieres'] = {
    basculer: toggleGroundDemo,
    etat: () => ({
      mode: MODE,
      actif: (groundDemoUniforms?.demoOn.value ?? 0) > 0,
      terre: earthMatte ? (groundDemoUniforms?.demoEarth.value === earthMatte ? 'mate' : 'g77') : null,
      secteur: groundDemoUniforms?.demoSector.value.toArray(),
      sol: MODE === 'gamme' ? rangeCurrent.id : null,
    }),
    // Gamme de sols (G80) : choix, liste, textures chargees.
    choisir: selectGroundRange,
    liste: () => GROUND_RANGE.map((e) => ({ ...e })),
    pret: () => Promise.all([...rangeTextures.values()].map((r) => r.ready)).then(() => true),
  };
  window.addEventListener('keydown', (event) => {
    // Sol officiel (G83) : aucune bascule au clavier (les essais seuls ont F7).
    if (event.key !== 'F7' || event.repeat || MODE === 'village') return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    event.preventDefault();
    if (MODE === 'gamme') void stepGroundRange(event.shiftKey ? -1 : 1);
    else toggleGroundDemo();
  });
}
