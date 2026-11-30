import * as THREE from 'three';
import { obstacleCenter } from '../config/constants';
import { cellKey, computeMapCellBounds, type MapDef, type TerrainCellDef } from '../config/mapDef';
import { getStartingBasePreset, startingBaseLayoutOf } from '../config/startingBase';
import { resolveMapHeightField, SLOPE_DIRECTION_VECTORS, SLOPE_DIRECTIONS, TERRAIN_ELEVATION_STEP } from '../config/terrainElevation';
import { entrancePoint, hasEntrance, shapeDistance, shapesBounds } from '../data/settlementShapes';
import { villageDirt } from '../data/villagePaths';
import { ESSAI_CAUSE_VIDE, ESSAI_ETAT, ESSAI_G84, ESSAI_SILLAGES, essaiUniforms } from './essaiG84';
import type { WaterField } from './waterField';

/**
 * ESSAI G84 ET SUITE : PROCEDES DU SOL (cote terre) et SOLS D'ESSAI. Un seul morceau de shader, ajoute aux materiaux du
 * sol et des transitions par applyWetBank (render/waterField.ts) quand l'essai est compile (`?essai`). Il REMPLACE
 * L'ALBEDO d'un fragment juste avant la sortie : la lumiere deja calculee (ombres, lumieres ponctuelles, ambiance) est
 * gardee par le rapport nouvel albedo / ancien albedo. Chaque procede est regle par un uniforme ; tout a zero : le
 * fragment est inchange.
 *
 * SOLS D'ESSAI (public/textures/ground/essai/, tools/ground-textures/generate-essai.mjs ; identifiants separes des
 * 22 matieres, hors palette) : une texture EN TABLEAU (une seule unite de texture pour toutes), deux lectures
 * melangees par un bruit lent (le motif de 4 cases ne se repete pas a vue).
 *
 * PROCEDES DE G84, chacun tire d'une CAUSE deja presente dans la carte (meme graine, meme resultat) :
 *  - BERGE (uEssaiSol.x, ou eau V2) : terre humide le long de l'eau (champ de l'eau), bord en lambeaux ;
 *  - ACCES DU GUE (uEssaiGue) : plage de galets et de terre tassee des deux cotes du passage ;
 *  - LITIERE (uEssaiSol.y) : tapis d'aiguilles sous les arbres, plus dense vers les troncs ;
 *  - TERRE PIETINEE (uEssaiSol.z) : aux portes du camp, centre tasse, bords ou l'herbe reprend ;
 *  - PLAINE MINERALE (uEssaiSol.w) : par plaques sur les sols sableux du sol naturel (plaine aride, desert) ;
 *  - VARIATION (uEssaiProc.x), ANCRAGE (uEssaiProc.y), VENT (uEssaiProc.w) ;
 *  - ROCHE de G84 (uEssaiProc.z) : plaques la ou la couleur des sommets est assombrie. Constat de la suite : cette
 *    couleur porte aussi la NUANCE LENTE du sol (groundMacro), pas seulement l'ombrage des pentes ; d'ou des plaques
 *    sur du plat, a travers les chemins et pres des entrees. Gardee telle quelle pour le retour a G84.
 * PROCEDES DE LA SUITE :
 *  - RELIEF APPARENT (essaiRelief) : plaques a bord franc, eclairees du cote du soleil, ombre portee de l'autre ; le
 *    sol reste plat. ROCHE PLACEE (uEssaiRelief.x) : la ou la carte en donne la cause (pentes et ruptures de niveau,
 *    rochers et gisements, sous-bois hors du camp ; champ du sol, couche 1, G), jamais pres des chemins, des parvis,
 *    des portes ni des gues. Meme procede en SABLE (y, sols sableux), en HERBE EPAISSE (z, prairie) et en NEIGE (w,
 *    demonstration) ;
 *  - CHEMINS (uEssaiChemin) : terre tassee (x), bords vivants (y), usure liee aux lieux (z) ;
 *  - COUVERTURE IRREGULIERE des sols d'essai (uEssaiDivers.x) : groupes denses, zones calmes, petites trouees ;
 *  - REPERE de la bande G79 (uEssaiDivers.y) : trace de ses deux limites.
 * RACCORDS DES CHEMINS (suite 2, uEssaiChemin.w ; « Reprendre les raccords de Bords vivants ») : dans la version testee
 * sur le build 4192, la marge des bords vivants et le debord de l'usure etaient une terre DE SYNTHESE posee a 60 % sur
 * l'herbe voisine : une bande de couleur intermediaire, et le bord net du chemin toujours visible dessous (deuxieme
 * contour), plus la lisiere officielle de la terre (bord plus sombre) restee a son ancienne place. Corrige : c'est la
 * TERRE DU CHEMIN ELLE-MEME qui avance. De jour, la transition de la terre (render/surfaceBlend.ts) couvre la zone et
 * decide de son bord par l'alpha (ESSAI_BORD_FRAGMENT) ; de nuit, le contour du masque continu est deplace
 * (ESSAI_MASQUE_AVANT, render/groundLook.ts). Meme matiere des deux cotes de l'ancien bord, herbe du lieu au-dela : un
 * seul contour. L'ancienne version reste au panneau (cheminRaccord faux).
 */
export const ESSAI_SOLS = ['essai-litiere-aiguilles', 'essai-terre-pietinee', 'essai-berge', 'essai-plaine-minerale', 'essai-galets', 'essai-galets-gravier'] as const;
const TAILLE = 512;

let solsTexture: THREE.DataArrayTexture | null = null;

/** Texture en tableau des sols d'essai (chargee une fois ; gris neutre tant que les images n'ont pas fini). */
export function essaiSolsTexture(): THREE.DataArrayTexture {
  if (solsTexture) return solsTexture;
  const n = ESSAI_SOLS.length;
  const data = new Uint8Array(TAILLE * TAILLE * 4 * n).fill(120);
  const tex = new THREE.DataArrayTexture(data, TAILLE, TAILLE, n);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  solsTexture = tex;
  ESSAI_SOLS.forEach((name, layer) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = TAILLE;
      canvas.height = TAILLE;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, TAILLE, TAILLE);
      data.set(ctx.getImageData(0, 0, TAILLE, TAILLE).data, layer * TAILLE * TAILLE * 4);
      tex.needsUpdate = true;
    };
    img.src = `${import.meta.env.BASE_URL}textures/ground/essai/${name}.png`;
  });
  return tex;
}

const RES = 2;
/** Distance encodee aux chemins (cases, +-PATH_RANGE). */
const PATH_RANGE = 4;
const ss = THREE.MathUtils.smoothstep;

/** Distance (texels, chanfrein) de chaque texel au texel source le plus proche. */
function chamfer(w: number, h: number, src: Uint8Array): Float32Array {
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = src[i] ? 0 : 1e9;
  const D2 = Math.SQRT2;
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const i = z * w + x;
    let v = d[i]!;
    if (x > 0) v = Math.min(v, d[i - 1]! + 1);
    if (z > 0) {
      v = Math.min(v, d[i - w]! + 1);
      if (x > 0) v = Math.min(v, d[i - w - 1]! + D2);
      if (x < w - 1) v = Math.min(v, d[i - w + 1]! + D2);
    }
    d[i] = v;
  }
  for (let z = h - 1; z >= 0; z--) for (let x = w - 1; x >= 0; x--) {
    const i = z * w + x;
    let v = d[i]!;
    if (x < w - 1) v = Math.min(v, d[i + 1]! + 1);
    if (z < h - 1) {
      v = Math.min(v, d[i + w]! + 1);
      if (x < w - 1) v = Math.min(v, d[i + w + 1]! + D2);
      if (x > 0) v = Math.min(v, d[i + w - 1]! + D2);
    }
    d[i] = v;
  }
  return d;
}

/** Passage marque (usure liee aux lieux) : centre, rayon (cases) et force. */
export interface EssaiPassage { x: number; z: number; r: number; v: number }

/**
 * CHAMP DU SOL (essai, par plateau) : texture EN TABLEAU a deux couches, en espace monde, MEMES texels que le champ de
 * l'eau (render/waterField.ts, meme rectangle), deterministe. Les materiaux du sol la lisent A LA PLACE du champ de
 * l'eau (meme uniforme `uWaterField`) : l'essai n'ajoute ainsi AUCUNE unite de texture pour ses champs (le sol de nuit
 * est a la limite des 16 unites).
 * Couche 0 (G84) :
 *  - R : distance signee a la rive (copie du canal R du champ de l'eau : la berge humide de G83 lit la meme valeur) ;
 *  - G : USURE aux portes du camp de depart (couloir a travers chaque porte, plus large dehors, estompe) ;
 *  - B : COUVERT des arbres (1 au tronc, 0 a ~1,9 case ; resineux pleins, feuillus a demi ; cumule en sous-bois) ;
 *  - A : distance au GUE le plus proche (0 a 8 cases ; copie du champ auxiliaire de l'eau).
 * Couche 1 (suite) :
 *  - R : distance signee aux CHEMINS (cases de terre battue de la carte et des constructions ; negative dedans,
 *    +-PATH_RANGE cases) ; le shader lui prefere la distance exacte du masque continu quand il est actif ;
 *  - G : CAUSE DE ROCHE (pentes et ruptures de niveau, rochers et gisements, sous-bois hors du camp) ;
 *  - B : PETITE PIECE D'EAU (1 : loin, ou grande ; plus petit : berge reduite) ;
 *  - A : PASSAGES MARQUES (entrees des batiments, bouts des chemins : portes et carrefours).
 * Couche 2 (suite 2, DIAGNOSTIC des raccords seulement) : distances signees (cases, +-PATH_RANGE) aux FORMES du camp de
 * depart, par origine : R chemins, G abords, parvis et place (formes tracees en cases, rendu de jour) ; B et A : les
 * memes pour les formes compactes du masque continu (nuit).
 * `map` absent : rive, gue et petites pieces d'eau seulement (eau peinte dans l'editeur, champ refait a chaque retouche).
 */
export class EssaiCause {
  readonly texture: THREE.DataArrayTexture;
  readonly rect = new THREE.Vector4();
  private readonly data: Uint8Array;
  private readonly W: number;
  private readonly H: number;
  private readonly minX: number;
  private readonly minZ: number;
  /** Cases de terre battue de la carte (cles) : chemins du camp de depart. */
  private readonly terreCarte = new Set<string>();
  private readonly passagesCarte: EssaiPassage[] = [];
  readonly ms: number;

  constructor(water: WaterField, map: MapDef | null, cells: readonly TerrainCellDef[]) {
    const t0 = performance.now();
    const bounds = cells.length > 0 ? computeMapCellBounds([...cells]) : { minX: 0, maxX: 1, minZ: 0, maxZ: 1 };
    const minX = bounds.minX - 2, minZ = bounds.minZ - 2;
    const cw = bounds.maxX - bounds.minX + 5, ch = bounds.maxZ - bounds.minZ + 5;
    const W = cw * RES, H = ch * RES;
    this.W = W; this.H = H; this.minX = minX; this.minZ = minZ;
    const N = W * H;
    const data = new Uint8Array(N * 16);
    data.fill(255, N * 8, N * 12);
    this.data = data;
    // Rive et gue : copies du champ de l'eau (meme grille par construction ; sinon terre seche partout).
    const shore = water.texture.image as { data: Uint8Array; width: number; height: number };
    const aux = water.aux ? (water.aux.image as { data: Uint8Array }).data : null;
    const same = shore.width === W && shore.height === H;
    const L1 = N * 4;
    for (let i = 0; i < N; i++) {
      data[i * 4] = same ? shore.data[i * 4]! : 0;
      data[i * 4 + 3] = same && aux ? aux[i * 4]! : 255;
      data[L1 + i * 4] = 255;
      data[L1 + i * 4 + 2] = same && aux ? aux[i * 4 + 3]! : 255;
    }
    const stamp = (layer: number, x0: number, z0: number, x1: number, z1: number, channel: number, value: (x: number, z: number) => number, sum: boolean): void => {
      const c0 = Math.max(0, Math.floor((x0 - minX) * RES)), c1 = Math.min(W - 1, Math.ceil((x1 - minX) * RES));
      const r0 = Math.max(0, Math.floor((z0 - minZ) * RES)), r1 = Math.min(H - 1, Math.ceil((z1 - minZ) * RES));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const v = value(minX + (c + 0.5) / RES, minZ + (r + 0.5) / RES);
          if (v <= 0) continue;
          const k = layer * L1 + (r * W + c) * 4 + channel;
          const old = data[k]! / 255;
          data[k] = Math.round(Math.min(1, sum ? 1 - (1 - old) * (1 - v) : Math.max(old, v)) * 255);
        }
      }
    };
    const disc = (layer: number, channel: number, x: number, z: number, inner: number, outer: number, v: number, sum = false): void =>
      stamp(layer, x - outer, z - outer, x + outer, z + outer, channel, (px, pz) => v * (1 - ss(Math.hypot(px - x, pz - z), inner, outer)), sum);
    // Usure : une porte sur chacun des quatre axes du camp de depart, au rayon de l'enceinte.
    const layout = map ? startingBaseLayoutOf(map) : null;
    const enclosure = layout ? getStartingBasePreset(layout.preset).enclosure.radius : 0;
    if (layout) {
      const R = enclosure;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const gx = layout.origin.x + dx * R, gz = layout.origin.z + dz * R;
        stamp(0, gx - 8, gz - 8, gx + 8, gz + 8, 1, (x, z) => {
          const along = (x - gx) * dx + (z - gz) * dz;
          const across = Math.abs((x - gx) * dz - (z - gz) * dx);
          const w = along < 0 ? 1.15 + 0.2 * -along : 1.25 + 0.3 * along;
          const fade = along < 0 ? 1 - ss(-along, 2.6, 4.8) : 1 - ss(along, 3.4, 6.6);
          return (1 - ss(across, 0.45 * w, w)) * fade;
        }, false);
      }
    }
    // Couvert des arbres.
    for (const o of map?.obstacles ?? []) {
      if (o.kind !== 'tree' || o.x === undefined || o.z === undefined) continue;
      const model = o.treeModel ?? '';
      const weight = model.includes('palm') ? 0 : model.includes('pine') || model.includes('cone') ? 1 : 0.6;
      if (weight <= 0) continue;
      const tx = o.x, tz = o.z, reach = 1.9 * (o.scale ?? 1);
      stamp(0, tx - reach, tz - reach, tx + reach, tz + reach, 2, (x, z) => weight * (1 - ss(Math.hypot(x - tx, z - tz) / reach, 0.18, 1)), true);
    }
    if (map) {
      // ---- CAUSE DE ROCHE (couche 1, G). Le relief est pose plus bas, apres les rochers et le sous-bois.
      // Rochers et gisements (emprise), petits rochers de decor.
      for (const o of map.obstacles) {
        if (o.kind === 'rock') { const c = obstacleCenter(o); const r = Math.max(o.tilesX, o.tilesZ) / 2; disc(1, 1, c.x, c.z, r + 0.5, r + 2.4, 1); }
        else if (o.kind === 'prop' && (o.propModel ?? '').startsWith('rock') && !(o.propModel ?? '').startsWith('rock_smallFlat')) { const c = obstacleCenter(o); disc(1, 1, c.x, c.z, 0.5, 1.9, 0.8); }
      }
      // Sous-bois hors du camp : densite d'arbres lissee (rayon 3,4 cases), nulle dans le camp et sa bande.
      const origin = layout?.origin ?? null;
      const wild = (x: number, z: number): number => (origin ? ss(Math.hypot(x - origin.x, z - origin.z), enclosure + 7, enclosure + 15) : 1);
      const forest = new Float32Array(N);
      for (const o of map.obstacles) {
        if (o.kind !== 'tree' || o.x === undefined || o.z === undefined) continue;
        const tx = o.x, tz = o.z, reach = 3.4;
        const c0 = Math.max(0, Math.floor((tx - reach - minX) * RES)), c1 = Math.min(W - 1, Math.ceil((tx + reach - minX) * RES));
        const r0 = Math.max(0, Math.floor((tz - reach - minZ) * RES)), r1 = Math.min(H - 1, Math.ceil((tz + reach - minZ) * RES));
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
          const d = Math.hypot(minX + (c + 0.5) / RES - tx, minZ + (r + 0.5) / RES - tz) / reach;
          if (d < 1) forest[r * W + c]! += 0.2 * (1 - d * d);
        }
      }
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
        const i = r * W + c;
        const f = forest[i]!;
        const w = wild(minX + (c + 0.5) / RES, minZ + (r + 0.5) / RES);
        // Sous-bois : jusqu'a 0,6 ; terrain naturel decouvert : 0,1 (de rares plaques).
        const v = w * Math.max(0.1, Math.min(1, f) * 0.6);
        const k = L1 + i * 4 + 1;
        if (v * 255 > data[k]!) data[k] = Math.round(v * 255);
      }
      // PASSE « CLIMAT » : la couche 3 (R) recoit la meme cause, mais avec un RELIEF PLUS FIN. Jusqu'ici, toute case de
      // pente et tout bord de plateau donnaient une cause pleine ou presque (1 et 0,85) : une pente douce se couvrait de
      // roche comme une falaise. Couche 3 : versant praticable 0,32 (pose discrete) ; arete de falaise 1 (pied et crete,
      // rayon elargi avec la hauteur) ; versant d'une colline lisse selon sa raideur (0 a 0,5).
      const L3 = N * 12;
      for (let i = 0; i < N; i++) data[L3 + i * 4] = data[L1 + i * 4 + 1]!;
      const field = resolveMapHeightField(map);
      const present = new Set(cells.map((c) => cellKey(c.x, c.z)));
      for (const e of map.elevationCells ?? []) {
        if (e.slope) disc(3, 0, e.x + 0.5, e.z + 0.5, 0.6, 1.8, 0.32);
        for (const dir of SLOPE_DIRECTIONS) {
          const v = SLOPE_DIRECTION_VECTORS[dir];
          if (!present.has(cellKey(e.x + v.dx, e.z + v.dz)) || field.edgeMatches(e.x, e.z, dir)) continue;
          const p = field.edgeProfile(e.x, e.z, dir);
          const gap = Math.max(Math.abs(p.own[0] - p.other[0]), Math.abs(p.own[1] - p.other[1])) / TERRAIN_ELEVATION_STEP;
          disc(3, 0, e.x + 0.5 + v.dx * 0.5, e.z + 0.5 + v.dz * 0.5, 0.8, 2.1 + 0.45 * Math.min(3, gap), 1);
        }
      }
      for (const hill of map.elevationBumps?.hills ?? []) {
        const reach = hill.r * 1.5;
        stamp(3, hill.x - reach, hill.z - reach, hill.x + reach, hill.z + reach, 0, (x, z) => {
          const gx = field.heightAt(x + 0.5, z) - field.heightAt(x - 0.5, z), gz = field.heightAt(x, z + 0.5) - field.heightAt(x, z - 0.5);
          return 0.5 * ss(Math.hypot(gx, gz), 0.3, 0.75);
        }, false);
      }
      // Couche 1 (suite) : pentes et ruptures de niveau du relief, a plein.
      const levels = new Map<string, number>();
      for (const e of map.elevationCells ?? []) levels.set(cellKey(e.x, e.z), e.level + (e.slope ? 0.5 : 0));
      for (const e of map.elevationCells ?? []) {
        const here = levels.get(cellKey(e.x, e.z))!;
        let edge = !!e.slope;
        if (!edge) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (Math.abs((levels.get(cellKey(e.x + dx, e.z + dz)) ?? 0) - here) >= 0.5) { edge = true; break; }
        if (edge) disc(1, 1, e.x + 0.5, e.z + 0.5, 0.7, 2.3, e.slope ? 1 : 0.85);
      }
      // ---- CHEMINS (couche 1, R) et PASSAGES MARQUES (couche 1, A) du camp de depart.
      for (const s of map.surfaceCells ?? []) if (s.surface === 'terre-battue') this.terreCarte.add(cellKey(s.x, s.z));
      if (layout) {
        for (const b of layout.buildings) {
          if (!hasEntrance(b.buildingId)) continue;
          const e = entrancePoint(b.buildingId, b.x, b.z, b.rotationY);
          this.passagesCarte.push({ x: e.x, z: e.z, r: 1.7, v: 1 });
        }
        // Bouts des chemins : portes (premier point) et raccords au reseau (dernier point : carrefours).
        const inMap = new Set(cells.map((c) => cellKey(c.x, c.z)));
        const dirt = villageDirt(map, layout, (x, z) => inMap.has(cellKey(x, z)));
        for (const line of dirt.lines) {
          const a = line[0], b = line[line.length - 1];
          if (a) this.passagesCarte.push({ x: a.x, z: a.z, r: 1.5, v: 0.8 });
          if (b) this.passagesCarte.push({ x: b.x, z: b.z, r: 1.6, v: 0.9 });
        }
        // ---- DIAGNOSTIC des raccords (couche 2) : origine de la terre, chemins d'un cote, abords, parvis et place de
        // l'autre ; formes tracees en cases (R, G) et formes compactes du masque continu (B, A).
        const L2 = N * 8;
        const enc = (d: number): number => Math.round(THREE.MathUtils.clamp(0.5 + d / (2 * PATH_RANGE), 0, 1) * 255);
        [dirt.shapes, dirt.maskShapes].forEach((shapes, set) => {
          if (shapes.length === 0) return;
          const bb = shapesBounds(shapes, 3);
          const c0 = Math.max(0, Math.floor((bb.minX - minX) * RES)), c1 = Math.min(W - 1, Math.ceil((bb.maxX - minX) * RES));
          const r0 = Math.max(0, Math.floor((bb.minZ - minZ) * RES)), r1 = Math.min(H - 1, Math.ceil((bb.maxZ - minZ) * RES));
          for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
            const px = minX + (c + 0.5) / RES, pz = minZ + (r + 0.5) / RES;
            let dp = PATH_RANGE, db = PATH_RANGE;
            for (const s of shapes) {
              const d = shapeDistance(s, px, pz);
              if (s.kind === 'path') dp = Math.min(dp, d);
              else db = Math.min(db, d);
            }
            const k = L2 + (r * W + c) * 4 + set * 2;
            data[k] = enc(dp);
            data[k + 1] = enc(db);
          }
        });
      }
    }
    const tex = new THREE.DataArrayTexture(data, W, H, 4);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.UnsignedByteType;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.texture = tex;
    this.rect.set(minX, minZ, 1 / cw, 1 / ch);
    this.chemins([], []);
    this.ms = performance.now() - t0;
  }

  /** Chemins et passages marques : terre de la carte, plus celle des constructions du joueur (`terre` : cles de cases ;
   *  `passages` : leurs entrees). Refait la distance aux chemins et les passages (couche 1, R et A). */
  chemins(terre: Iterable<string>, passages: readonly EssaiPassage[]): void {
    const { W, H, minX, minZ, data } = this;
    const N = W * H, L1 = N * 4;
    const all = new Set(this.terreCarte);
    for (const k of terre) all.add(k);
    for (let k = L1; k < 2 * L1; k += 4) {
      data[k] = 255;
      data[k + 3] = 0;
    }
    // Au-delà de PATH_RANGE la distance encodée est déjà à 255. Les deux texels
    // de marge couvrent le demi-texel de rive et le voisinage du lissage 3 × 3.
    const pad = Math.ceil(PATH_RANGE * RES) + 2;
    let left = W, right = 0, top = H, bottom = 0;
    for (const key of all) {
      const comma = key.indexOf(',');
      const x = Number(key.slice(0, comma)), z = Number(key.slice(comma + 1));
      if (!Number.isInteger(x) || !Number.isInteger(z)) continue;
      const c = (x - minX) * RES, r = (z - minZ) * RES;
      if (c < 0 || c >= W || r < 0 || r >= H) continue;
      left = Math.min(left, c);
      right = Math.max(right, c + RES);
      top = Math.min(top, r);
      bottom = Math.max(bottom, r + RES);
    }
    if (right > left && bottom > top) {
      left = Math.max(0, left - pad);
      top = Math.max(0, top - pad);
      const width = Math.min(W, right + pad) - left;
      const height = Math.min(H, bottom + pad) - top;
      const inside = new Uint8Array(width * height), outside = new Uint8Array(width * height);
      for (let r = 0; r < height; r++) {
        const z = minZ + Math.floor((top + r) / RES);
        for (let c = 0; c < width; c++) {
          const x = minX + Math.floor((left + c) / RES);
          (all.has(cellKey(x, z)) ? inside : outside)[r * width + c] = 1;
        }
      }
      const toOut = chamfer(width, height, outside), toIn = chamfer(width, height, inside);
      const signed = new Float32Array(inside.length);
      for (let i = 0; i < signed.length; i++) signed[i] = inside[i] ? -(toOut[i]! - 0.5) / RES : (toIn[i]! - 0.5) / RES;
      // Coins des cases adoucis (flou 3 x 3), comme la rive.
      for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
        let s = 0, n = 0;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= height || cc >= width) continue;
          s += signed[rr * width + cc]!;
          n++;
        }
        data[L1 + ((top + r) * W + left + c) * 4] = Math.round(THREE.MathUtils.clamp(0.5 + s / n / (2 * PATH_RANGE), 0, 1) * 255);
      }
    }
    for (const p of [...this.passagesCarte, ...passages]) {
      const c0 = Math.max(0, Math.floor((p.x - p.r - minX) * RES)), c1 = Math.min(W - 1, Math.ceil((p.x + p.r - minX) * RES));
      const r0 = Math.max(0, Math.floor((p.z - p.r - minZ) * RES)), r1 = Math.min(H - 1, Math.ceil((p.z + p.r - minZ) * RES));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const v = p.v * (1 - ss(Math.hypot(minX + (c + 0.5) / RES - p.x, minZ + (r + 0.5) / RES - p.z), p.r * 0.35, p.r));
        const k = L1 + (r * W + c) * 4 + 3;
        if (v * 255 > data[k]!) data[k] = Math.round(v * 255);
      }
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

const causes = new WeakMap<WaterField, EssaiCause>();
let causeActive: EssaiCause | null = null;

/** Champ du sol d'un plateau (render/board.ts), retrouve quand son champ de l'eau devient actif. */
export function essaiCauseDe(water: WaterField, cause: EssaiCause): void {
  causes.set(water, cause);
}

/** Champ de l'eau devenu actif (render/waterField.ts) : son champ du sol suit. Un champ de l'eau sans champ du sol
 *  (eau repeinte dans l'editeur) en recoit un reduit a la rive, au gue et aux petites pieces d'eau. */
export function essaiCauseActive(water: WaterField | null, cells: readonly TerrainCellDef[] | null): void {
  if (!water) { essaiUniforms.uEssaiCause.value = ESSAI_CAUSE_VIDE; causeActive = null; return; }
  let cause = causes.get(water);
  if (!cause && cells) { cause = new EssaiCause(water, null, cells); causes.set(water, cause); }
  causeActive = cause ?? null;
  essaiUniforms.uEssaiCause.value = cause ? cause.texture : ESSAI_CAUSE_VIDE;
}

/** Terre des constructions du joueur (main.ts, a chaque repeinte) : cases de terre et entrees, pour les chemins de
 *  l'essai. Sans effet hors essai. */
export function essaiTerreDuJoueur(terre: Iterable<string>, passages: readonly EssaiPassage[]): void {
  if (!ESSAI_G84) return;
  causeActive?.chemins(terre, passages);
}

const derniers = new Map<number, { x: number; z: number }>();

/**
 * A chaque image (main.ts, essai seulement) : horloge des rafales, et unites qui marchent dans l'eau (les plus proches
 * du centre de la vue) pour leur sillage. Lecture seule de l'etat du jeu : rien n'y est ecrit.
 */
export function essaiImage(entities: readonly { id: number; alive: boolean; x: number; z: number }[], positionOf: (id: number) => { x: number; z: number } | null | undefined, isLiquid: (x: number, z: number) => boolean, view: { x: number; z: number }): void {
  if (!ESSAI_G84) return;
  essaiUniforms.uEssaiTime.value = (performance.now() / 1000) % 3600;
  if (!ESSAI_ETAT.sillage || ESSAI_ETAT.eau === 0) {
    essaiUniforms.uEssaiWaderCount.value = 0;
    return;
  }
  const found: { x: number; z: number; k: number; id: number; d: number }[] = [];
  for (const e of entities) {
    if (!e.alive) continue;
    const p = positionOf(e.id) ?? e;
    const last = derniers.get(e.id);
    const moved = last ? Math.hypot(p.x - last.x, p.z - last.z) : 0;
    derniers.set(e.id, { x: p.x, z: p.z });
    if (!isLiquid(p.x, p.z)) continue;
    found.push({ x: p.x, z: p.z, k: moved > 0.004 ? 1 : 0.4, id: e.id, d: Math.hypot(p.x - view.x, p.z - view.z) });
  }
  found.sort((a, b) => a.d - b.d);
  const n = Math.min(ESSAI_SILLAGES, found.length);
  for (let i = 0; i < n; i++) essaiUniforms.uEssaiWaders.value[i]!.set(found[i]!.x, found[i]!.z, found[i]!.k, (found[i]!.id * 1.7) % 6.283);
  essaiUniforms.uEssaiWaderCount.value = n;
  if (derniers.size > 4000) derniers.clear();
}

export const essaiSolUniforms = {
  uEssaiEau: essaiUniforms.uEssaiEau,
  uEssaiGue: essaiUniforms.uEssaiGue,
  uEssaiBank: essaiUniforms.uEssaiBank,
  uEssaiBankDry: essaiUniforms.uEssaiBankDry,
  uEssaiBankWet: essaiUniforms.uEssaiBankWet,
  uEssaiSol: essaiUniforms.uEssaiSol,
  uEssaiProc: essaiUniforms.uEssaiProc,
  uEssaiAplat: essaiUniforms.uEssaiAplat,
  uEssaiTime: essaiUniforms.uEssaiTime,
  uEssaiDirt: essaiUniforms.uEssaiDirt,
  uEssaiTerre: essaiUniforms.uEssaiTerre,
  uEssaiSols: essaiUniforms.uEssaiSols,
  uEssaiRegl: essaiUniforms.uEssaiRegl,
  uEssaiChemin: essaiUniforms.uEssaiChemin,
  uEssaiBord: essaiUniforms.uEssaiBord,
  uEssaiRelief: essaiUniforms.uEssaiRelief,
  uEssaiPose: essaiUniforms.uEssaiPose,
  uEssaiPose2: essaiUniforms.uEssaiPose2,
  uEssaiDivers: essaiUniforms.uEssaiDivers,
};

/** Lecture d'une matiere d'essai : deux lectures (echelle et angle differents), melangees par un bruit lent. Exige
 *  waterNoise (render/waterField.ts). Partagee par le sol et par l'eau (berge, fond des gues). */
export const ESSAI_SOL_SAMPLER = `
uniform highp sampler2DArray uEssaiSols;
vec3 essaiSol( vec2 p, float layer ) {
	vec3 a = texture( uEssaiSols, vec3( p * 0.25, layer ) ).rgb;
	vec3 b = texture( uEssaiSols, vec3( mat2( 0.8, 0.6, -0.6, 0.8 ) * p * 0.19 + 0.37, layer ) ).rgb;
	return mix( a, b, smoothstep( 0.35, 0.65, waterNoise( p * 0.31 + layer * 7.0 ) ) );
}`;

/**
 * RACCORDS DES CHEMINS (suite 2) : forme du bord, en coordonnees monde (meme point, meme valeur, de jour comme de nuit,
 * dans le sol comme dans les touffes). Exige waterNoise.
 *  - essaiAvancee : avancee de la terre au-dela du bord officiel du chemin (cases ; de 0 a uEssaiBord.x, un quart de
 *    case environ). Par PORTIONS de trois a quatre cases : des longueurs calmes, ou le bord officiel reste tel quel
 *    (l'herbe y « avance »), et des longueurs ou la terre deborde en lobes arrondis (frequence uEssaiBord.y), avec de
 *    petites encoches (uEssaiBord.z). Jamais de recul : le coeur du chemin reste continu.
 *  - essaiDebord : debord de l'usure pres d'un lieu de passage (0 a 1, la terre la ou il depasse ESSAI_DEBORD_SEUIL).
 *    Il decroit avec la distance au chemin : des lobes attaches au chemin, pas d'ilots semes au loin.
 *  - uEssaiBord.w : largeur du FONDU (cases) : au-dela de son avancee, la terre s'efface sur cette largeur.
 */
export const ESSAI_DEBORD_SEUIL = 0.45;
export const ESSAI_CONTOUR_GLSL = `
uniform vec4 uEssaiBord;
float essaiAvancee( vec2 p ) {
	vec2 q = mat2( 0.8, 0.6, -0.6, 0.8 ) * p;
	float zone = smoothstep( 0.3, 0.6, waterNoise( q * 0.33 + 60.0 ) );
	float lobe = smoothstep( 0.3, 0.8, waterNoise( q * uEssaiBord.y + 61.0 ) );
	float cran = waterNoise( q * uEssaiBord.y * 2.5 + 62.0 ) - 0.5;
	return max( uEssaiBord.x * lobe * ( 0.26 + 0.74 * zone ) + uEssaiBord.z * cran * lobe, 0.0 );
}
float essaiDebord( vec2 p, float path, float use ) {
	float pres = 1.0 - smoothstep( 0.05, 0.95, path );
	float n = waterNoise( p * 0.9 + 2.0 ) * 0.7 + waterNoise( p * 2.7 + 9.0 ) * 0.3;
	return smoothstep( 0.15, 0.7, use ) * pres * ( 0.5 + 0.95 * n );
}`;

/** Declarations (apres celles de la berge humide : vWetXZ, uWaterField, uWaterRect, uWaterOn, waterNoise). */
export const ESSAI_SOL_HEAD = `
uniform float uEssaiEau;
uniform float uEssaiGue;
uniform vec4 uEssaiBank;
uniform vec3 uEssaiBankDry;
uniform vec3 uEssaiBankWet;
uniform vec4 uEssaiSol;
uniform vec4 uEssaiProc;
uniform float uEssaiAplat;
uniform float uEssaiTime;
uniform vec3 uEssaiDirt;
uniform vec3 uEssaiTerre;
uniform vec4 uEssaiRegl;
uniform vec4 uEssaiChemin;
uniform vec4 uEssaiRelief;
uniform vec4 uEssaiPose;
uniform vec4 uEssaiPose2;
uniform vec4 uEssaiDivers;${ESSAI_SOL_SAMPLER}
// Part de l'assombrissement « berge humide » de G83 gardee (la berge d'essai porte deja son humidite).
float essaiWetKeep;
// Masque continu des chemins (render/groundLook.ts, GROUND_PATHMASK), quand le materiau le dessine : distance signee
// exacte, terre du chemin et herbe du lieu en ce point.
float essaiPathSet = 0.0;
float essaiPathSdf = 9.0;
vec3 essaiTerre = vec3( 0.0 );
vec3 essaiHerbe = vec3( 0.0 );
// Raccords (suite 2) : part du fragment couverte par la terre du chemin que dessine le masque continu (apres avancee et
// debord), et la meme pour le contour officiel seul (diagnostic).
float essaiPathCouv = 0.0;
float essaiPathCouv0 = 0.0;${ESSAI_CONTOUR_GLSL}
// Direction horizontale VERS le soleil (render/renderer.ts : position ( -12, 20, 10 ), la meme dans tous les rendus).
const vec2 ESSAI_SOLEIL = vec2( -0.768, 0.640 );
// SUITE, COUVERTURE IRREGULIERE d'un sol d'essai : par GROUPES (zones denses et zones calmes, sur 6 a 12 cases) et par
// petites TROUEES ou le sol du lieu reparait ; nuance lente, jamais de tache sombre. full : la matiere lue ;
// under : le sol du lieu ; holes : force des trouees.
vec3 essaiCouvert( vec2 p, float layer, vec3 full, vec3 under, float holes ) {
	float g = waterNoise( p * 0.11 + layer * 3.0 + 40.0 );
	float m = waterNoise( p * 0.47 + layer * 5.0 + 9.0 );
	float dens = smoothstep( 0.3, 0.72, g * 0.65 + m * 0.35 );
	// Matiere « calme » : la meme, sans ses elements (moyenne locale de la texture), avec un grain fin.
	vec3 calm = textureLod( uEssaiSols, vec3( p * 0.25, layer ), 4.6 ).rgb * ( 0.96 + 0.08 * waterNoise( p * 6.1 + 3.0 ) );
	vec3 c = mix( calm, full, 0.3 + 0.7 * dens );
	c *= mix( vec3( 0.94, 0.96, 0.99 ), vec3( 1.07, 1.04, 0.97 ), waterNoise( p * 0.045 + 70.0 ) );
	float hole = smoothstep( 0.7, 0.79, waterNoise( p * 0.36 + layer * 11.0 ) + ( waterNoise( p * 2.4 ) - 0.5 ) * 0.22 ) * ( 1.0 - 0.6 * dens );
	return mix( c, under, hole * holes );
}
// SUITE, RELIEF APPARENT : un champ de bruit a deux echelles decoupe des plaques ; la meme lecture, decalee vers le
// soleil, dit de quel cote du bord on se trouve. Renvoie x : couverture de la plaque ; y : son bord (de -1, a l'ombre,
// a +1, face au soleil) ; z : ombre portee sur le sol voisin, du cote oppose au soleil. th : seuil (plus bas, plus de
// plaques) ; soft : largeur du bord (petite : dalle a bord franc ; grande : bosse douce).
vec3 essaiRelief( vec2 p, float freq, float seed, float th, float soft ) {
	float f = waterNoise( p * freq + seed ) + ( waterNoise( p * freq * 4.6 + seed * 1.7 ) - 0.5 ) * 0.3;
	vec2 q = p + ESSAI_SOLEIL * ( 0.13 / freq );
	float f2 = waterNoise( q * freq + seed ) + ( waterNoise( q * freq * 4.6 + seed * 1.7 ) - 0.5 ) * 0.3;
	float m = smoothstep( th, th + soft, f );
	float rim = clamp( ( f - f2 ) * 7.0, -1.0, 1.0 ) * ( 1.0 - smoothstep( 0.0, 0.13 + soft, abs( f - th - soft * 0.5 ) ) );
	float shadow = smoothstep( th - 0.02, th + 0.04, f2 ) * ( 1.0 - m );
	return vec3( m, rim, shadow );
}`;

/** Corps, insere avant <opaque_fragment> (outgoingLight, diffuseColor et normal sont en portee). `naturel` : sol
 *  naturel (herbe du jeu et couches des biomes) : seul a recevoir la variation, les rafales, la plaine minerale, les
 *  aplats et les reliefs. `terre` : terre des chemins (dessus et transition) : avec les raccords corriges, c'est elle
 *  qui dessine l'avancee des bords vivants et le debord de l'usure (ESSAI_BORD_FRAGMENT pour sa transition). */
export function essaiSolFragment(naturel: boolean, transition = false, terre = false): string {
  return `
	essaiWetKeep = 1.0;
	{
		vec2 esP = vWetXZ;
		vec3 esOld = max( diffuseColor.rgb, vec3( 0.012 ) );
		vec3 esNew = esOld;
		// Diagnostic de la pose (uEssaiPose2.y) : valeur montree en gris.
		float esPoseDiag = 0.0;
		// Champ du sol (lie a la place du champ de l'eau). Couche 0 : R rive, G usure des portes, B couvert, A distance au
		// gue ; couche 1 : R distance aux chemins, G cause de roche, B petite piece d'eau, A passages marques.
		vec2 esUv = ( esP - uWaterRect.xy ) * uWaterRect.zw;
		vec4 esField = uWaterOn > 0.5 ? texture( uWaterField, vec3( esUv, 0.0 ) ) : vec4( 0.0, 0.0, 0.0, 1.0 );
		vec4 esCause = uWaterOn > 0.5 ? texture( uWaterField, vec3( esUv, 1.0 ) ) : vec4( 1.0, 0.0, 1.0, 0.0 );
		float esLand = - ( esField.r - 0.5 ) * 12.0;
		// Distance aux chemins (cases ; negative dedans) : celle du masque continu si le materiau le dessine.
		float esPath = ( esCause.r - 0.5 ) * ${(2 * PATH_RANGE).toFixed(1)};
	#ifdef GROUND_PATHMASK
		if ( essaiPathSet > 0.5 ) esPath = essaiPathSdf;
	#endif
		float esGreen = smoothstep( 0.0, 0.05, esOld.g - max( esOld.r, esOld.b ) );
		// SUITE, APLAT PUR (uEssaiDivers.w) : en aplat, rien de l'ancien sol ne doit transparaitre. Constat : la bande G79
		// n'apparait pas d'elle-meme sous un aplat ; elle revient par les couches qui lisent l'ANCIENNE couleur du sol (terre
		// pietinee des portes, ancrage, touffes).
		float esPur = step( 0.5, uEssaiAplat ) * uEssaiDivers.w;
		// Sol naturel hors du chemin : la ou les chemins de l'essai peuvent deborder (jamais sur une case de terre).
		float esSol = ${naturel ? '( 1.0 - esPur )' : '0.0'};
		// Lieux de passage, ou les reliefs et l'usure diffuse n'ont pas leur place : chemins et parvis (marge de deux
		// cases), couloirs des portes, passages marques, abords des gues.
		float esLibre = smoothstep( 0.4, 2.3, esPath ) * ( 1.0 - smoothstep( 0.02, 0.3, esField.g ) ) * ( 1.0 - smoothstep( 0.05, 0.5, esCause.a ) ) * mix( smoothstep( 1.3, 3.4, esField.a * 8.0 ), 1.0, smoothstep( 2.5, 4.5, esLand ) );${naturel ? `
		// Sol VERT seulement pour les procedes de prairie (le sol naturel d'un biome peut etre du sable).
		float esGrass = esGreen;
		float esSandy = smoothstep( 0.03, 0.1, esOld.r - esOld.b ) * step( esOld.g * 0.92, esOld.r ) * smoothstep( 0.1, 0.22, esOld.r );
	#ifdef GROUND_PATHMASK
		// La terre des chemins du jeu (masque continu) n'est pas un sol sableux. Sa teinte ocre passait le test ci-dessus :
		// la plaine minerale la recouvrait par plaques (teinte et grain d'une autre matiere, a la meme clarte), d'ou des
		// portions de chemin beiges et tachetees parmi des chemins orange (constat du 2026-11-27).
		esSandy *= 1.0 - essaiPathSet * essaiPathCouv;
	#endif
		if ( uEssaiProc.x > 0.5 && esGrass > 0.0 ) {
			// VARIATION : nuance douce a l'echelle d'une prairie (plus fraiche ou un peu plus seche, jamais de tache
			// sombre) ; a l'echelle de quelques cases, l'herbe s'eclaircit par plaques et laisse voir une terre claire.
			float esBig = waterNoise( esP * 0.035 + 11.0 );
			float esMid = waterNoise( esP * 0.21 + 3.0 );
			vec3 esTint = mix( vec3( 0.95, 1.02, 0.92 ), vec3( 1.06, 1.03, 0.86 ), smoothstep( 0.3, 0.7, esBig ) );
			float esThin = smoothstep( 0.64, 0.82, esMid + ( waterNoise( esP * 2.7 ) - 0.5 ) * 0.25 );
			esNew = mix( esNew, mix( esOld * esTint, uEssaiBankDry * 0.9, esThin * 0.16 ), esGrass );
		}
		if ( uEssaiProc.w > 0.5 && esGrass > 0.0 ) {
			// VENT : rafales, bandes claires qui avancent (l'herbe couchee montre son revers).
			float esWave = sin( dot( esP, vec2( 0.8, 0.6 ) ) * 0.42 - uEssaiTime * 1.1 + waterNoise( esP * 0.07 ) * 6.0 );
			float esGust = smoothstep( 0.72, 1.0, esWave ) * smoothstep( 0.45, 0.7, waterNoise( esP * 0.05 + vec2( uEssaiTime * 0.03, 0.0 ) ) );
			esNew *= 1.0 + 0.085 * esGust * esGrass;
		}
		if ( uEssaiRelief.z > 0.5 && esGrass > 0.0 ) {
			// SUITE, RELIEF DE PRAIRIE : massifs d'herbe plus epaisse et plus verte (bosses douces, deux cases), bord
			// eclaire face au soleil et pied a l'ombre : la prairie prend de la profondeur sans changer de matiere.
			vec3 esR = essaiRelief( esP, 0.52, 53.0, 0.6, 0.16 );
			float esK = esR.x * esGrass * esLibre;
			esNew = mix( esNew, esNew * vec3( 0.8, 0.93, 0.72 ), esK * 0.7 );
			esNew *= 1.0 + ( max( esR.y, 0.0 ) * 0.22 - max( - esR.y, 0.0 ) * 0.16 ) * esGrass * esLibre - esR.z * 0.1 * esGrass * esLibre;
		}
		if ( uEssaiSol.w > 0.5 ) {
			// PLAINE MINERALE : par plaques de quelques cases, sur les sols sableux du sol naturel.
			if ( esSandy > 0.0 ) {
				float esM = smoothstep( 0.4, 0.66, waterNoise( esP * 0.16 + 21.0 ) + ( waterNoise( esP * 2.3 ) - 0.5 ) * 0.25 );
				// A la clarte du sable du lieu : la texture apporte ses grains, ses cailloux et ses touffes, pas une tache.
				vec3 esMin = essaiSol( esP, 3.0 );
				if ( uEssaiDivers.x > 0.5 ) esMin = essaiCouvert( esP, 3.0, esMin, esMin, 0.0 );
				float esLum = dot( esOld, vec3( 0.2126, 0.7152, 0.0722 ) ) / max( dot( esMin, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.02 );
				esNew = mix( esNew, esMin * clamp( esLum * 1.02, 0.7, 2.2 ) * mix( vec3( 1.0 ), vec3( 0.357, 0.238, 0.131 ) / ( esMin + 0.02 ), 0.0 ), esM * esSandy * 0.85 );
			}
		}
		if ( uEssaiRelief.y > 0.5 && esSandy > 0.0 ) {
			// SUITE, RELIEF DE SABLE : bosses basses a flanc doux (dunes naissantes), flanc clair face au soleil, flanc
			// oppose a l'ombre, fines rides de vent sur la bosse. Meme sable : seule la lumiere change.
			vec3 esR = essaiRelief( esP, 0.42, 91.0, 0.52, 0.15 );
			float esK = esSandy * esLibre;
			float esRid = sin( dot( esP, vec2( 0.55, 0.83 ) ) * 11.0 + waterNoise( esP * 0.8 + 5.0 ) * 5.0 ) * esR.x;
			esNew *= 1.0 + ( esR.y * 0.32 + esRid * 0.06 + esR.x * 0.08 - esR.z * 0.22 ) * esK;
		}
		// APLAT : un sol d'essai etale sur tout le sol naturel (motif et repetition sur une grande etendue). SUITE :
		// couverture irreguliere (groupes, trouees ou le sol du lieu reparait).
		if ( uEssaiAplat > 0.5 ) {
			vec3 esFlat = essaiSol( esP, uEssaiAplat - 1.0 );
			esNew = uEssaiDivers.x > 0.5 ? essaiCouvert( esP, uEssaiAplat - 1.0, esFlat, esNew, 0.85 ) : esFlat;
		}` : ''}
${transition ? '' : `
	#ifdef USE_COLOR
		if ( uEssaiProc.z > 0.5 ) {
			// ROCHE DE G84 : la ou la couleur des sommets est assombrie (render/terrainCells.ts). Elle porte l'ombrage des
			// pentes MAIS AUSSI la nuance lente du sol : d'ou des plaques sur du plat (constat de la suite).
			float esRock = ( 1.0 - smoothstep( 0.86, 0.975, vColor.g ) ) * smoothstep( 0.36, 0.56, waterNoise( esP * 0.9 + 31.0 ) + ( waterNoise( esP * 4.1 ) - 0.5 ) * 0.3 );
			vec3 esStone = vec3( 0.25, 0.245, 0.23 ) * ( 0.8 + 0.4 * step( 0.5, waterNoise( esP * 1.7 + 3.0 ) ) ) * ( 0.92 + 0.16 * waterNoise( esP * 5.0 ) );
			esNew = mix( esNew, esStone, esRock * 0.9 );
		}
	#endif`}${naturel ? `
		// PASSE « CLIMAT » : cause lue. uEssaiPose2.x : la cause fine du relief (couche 3), sinon celle de la suite.
		float esRc = esCause.g;
		if ( uEssaiPose2.x > 0.5 && uWaterOn > 0.5 ) esRc = texture( uWaterField, vec3( esUv, 3.0 ) ).r;
		if ( uEssaiPose2.y > 2.5 ) esPoseDiag = esRc;
		if ( uEssaiRelief.x > 0.5 ) {
			// SUITE, ROCHE PLACEE : la cause vient de la carte (pentes et ruptures de niveau, rochers, sous-bois hors du
			// camp) ; elle regle le SEUIL des plaques (cause forte : dalles nombreuses et larges ; faible : rares) : c'est
			// l'ETENDUE. Dans une plaque, la matiere est posee a poids constant (PRESENCE), avec un bord fondu etroit : il
			// n'y a pas de poids intermediaire. uEssaiPose.x decale le seuil, uEssaiPose.y regle le poids : deux reglages
			// independants. Rien pres des lieux de passage. Dalles a deux tons, bord eclaire et ombre portee.
			float esWhy = esRc * esLibre;
			if ( esWhy > 0.03 ) {
				vec3 esR = essaiRelief( esP, 0.9, 31.0, mix( 0.9, 0.42, esWhy ) + uEssaiPose.x, 0.05 );
				vec3 esStone = vec3( 0.25, 0.245, 0.23 ) * ( 0.8 + 0.4 * step( 0.5, waterNoise( esP * 1.7 + 3.0 ) ) ) * ( 0.92 + 0.16 * waterNoise( esP * 5.0 ) );
				esStone *= 0.92 + max( esR.y, 0.0 ) * 0.22 - max( - esR.y, 0.0 ) * 0.28;
				esNew = mix( esNew * ( 1.0 - 0.37 * esR.z * uEssaiPose.y ), esStone, esR.x * uEssaiPose.y );
				if ( uEssaiPose2.y > 0.5 && uEssaiPose2.y < 1.5 ) esPoseDiag = esR.x * uEssaiPose.y;
			}
		}
		if ( uEssaiRelief.w > 0.5 ) {
			// SUITE, NEIGE (demonstration) : congeres au pied des rochers et sous le couvert, plaques eparses ailleurs ;
			// bord net cote soleil, ombre bleutee de l'autre.
			float esWhy = max( esRc, esField.b * 0.8 );
			vec3 esR = essaiRelief( esP, 0.6, 17.0, mix( 0.74, 0.42, esWhy ) + uEssaiPose.z, 0.07 );
			vec3 esSnow = vec3( 0.74, 0.79, 0.86 ) * ( 0.96 + 0.06 * waterNoise( esP * 3.0 ) ) * ( 1.0 + max( esR.y, 0.0 ) * 0.14 - max( - esR.y, 0.0 ) * 0.2 );
			// FINITION 4194, NEIGE COMPLETE (etendue 4, uEssaiPose.z < -1) : les lieux de passage ne sont plus epargnes ;
			// grandes ondulations douces (congeres de quelques cases) pour que la nappe ne soit pas un aplat.
			float esLibreN = esLibre;
			if ( uEssaiPose.z < -1.0 ) {
				esLibreN = 1.0;
				esSnow *= 1.0 + 0.07 * ( waterNoise( esP * 0.13 + 7.0 ) - 0.5 ) + 0.03 * ( waterNoise( esP * 0.6 + 2.0 ) - 0.5 );
			}
			esNew = mix( esNew * mix( vec3( 1.0 ), vec3( 0.72, 0.78, 0.92 ), esR.z * 0.6 * esLibreN ), esSnow, esR.x * esLibreN * uEssaiPose.w );
			if ( uEssaiPose2.y > 1.5 && uEssaiPose2.y < 2.5 ) esPoseDiag = esR.x * esLibreN * uEssaiPose.w;
		}` : `
		if ( uEssaiRelief.w > 0.5 && uEssaiPose.z < -1.0 ) {
			// FINITION 4194, NEIGE COMPLETE sur les autres matieres (terre des chemins et des parvis, transitions) : neige un
			// peu tassee (a peine plus grise, passages diffus), sur les dessus et les pentes seulement (jamais une paroi) :
			// le reseau se devine sans couper la couverture.
			float esUp = inverseTransformDirection( normal, viewMatrix ).y;
			float esTas = 0.93 + 0.05 * waterNoise( esP * 1.7 + 3.0 ) - 0.04 * smoothstep( 0.55, 0.8, waterNoise( esP * vec2( 4.0, 0.9 ) ) );
			vec3 esSnowT = vec3( 0.72, 0.775, 0.86 ) * ( 0.96 + 0.06 * waterNoise( esP * 3.0 ) ) * esTas;
			esSnowT *= 1.0 + 0.07 * ( waterNoise( esP * 0.13 + 7.0 ) - 0.5 );
			esNew = mix( esNew, esSnowT, uEssaiPose.w * smoothstep( 0.55, 0.8, esUp ) );
		}`}
		if ( uEssaiSol.y > 0.5 && esField.b > 0.02 ) {
			// LITIERE sous les arbres : dense au tronc, trouees vers le bord du couvert.
			float esL = smoothstep( 0.2, 0.58, esField.b + ( waterNoise( esP * 2.9 + 5.0 ) - 0.5 ) * 0.42 );
			vec3 esLit = essaiSol( esP, 0.0 );
			if ( uEssaiDivers.x > 0.5 ) esLit = essaiCouvert( esP, 0.0, esLit, esLit, 0.0 );
			esNew = mix( esNew, esLit, esL * 0.92 );
		}
		if ( uEssaiSol.z > 0.5 && esField.g > 0.02 && esPur < 0.5 ) {
			// TERRE PIETINEE aux portes (G84) : centre tasse, bords ou l'herbe reprend.
			float esW = smoothstep( 0.32, 0.6, esField.g + ( waterNoise( esP * 0.9 + 2.0 ) - 0.5 ) * 0.5 + ( waterNoise( esP * 3.3 + 9.0 ) - 0.5 ) * 0.3 );
			// Le DETAIL de la texture (cailloux, fissures, grain) sur la couleur de la terre des chemins du rendu en
			// cours : sur l'herbe, la terre du lieu ; sur un chemin, sa propre couleur, un peu plus tassee.
			vec3 esDetail = essaiSol( esP, 1.0 ) / vec3( 0.276, 0.173, 0.1 );
			esNew = mix( esNew, mix( esOld, uEssaiDirt, esGreen ) * esDetail * 0.93, esW );
		}
		// Diagnostic des raccords : poids de la marge des bords vivants et du debord de l'usure POSES SUR L'HERBE (version
		// testee sur le build 4192).
		float esDiagM = 0.0;
		float esDiagU = 0.0;
		if ( uEssaiChemin.x + uEssaiChemin.y + uEssaiChemin.z + uEssaiDivers.z > 0.5 && esPath < 2.6 ) {
			// ---- SUITE, CHEMINS. Trois directions independantes, sur le trace existant (rien ne le deplace).
			// Terre du lieu : celle du chemin en ce point quand le masque continu la connait, sinon la couleur de la terre
			// des chemins du rendu, avec le grain de la texture de terre pietinee.
			vec3 esGrain = essaiSol( esP * 1.6, 1.0 ) / vec3( 0.276, 0.173, 0.1 );
			vec3 esEarth = uEssaiTerre * mix( vec3( 1.0 ), esGrain, 0.7 );
		#ifdef GROUND_PATHMASK
			if ( essaiPathSet > 0.5 ) esEarth = essaiTerre;
		#endif
			// Diagnostic (uEssaiDivers.z) : la terre du lieu posee sur toute l'herbe voisine des chemins (mesure de l'accord
			// de couleur avec la terre du chemin).
			if ( uEssaiDivers.z > 0.5 && uEssaiDivers.z < 1.5 ) esNew = mix( esNew, esEarth, esGreen );
			float esHors = esSol * smoothstep( -0.08, 0.05, esPath );
			// Dans le chemin (jamais sur l'herbe : la distance par cases est approchee de jour).
			float esIn = ( 1.0 - smoothstep( -0.1, 0.08, esPath ) ) * ( 1.0 - esGreen );
			// RACCORDS CORRIGES (uEssaiChemin.w) : la terre qui avance ou deborde est dessinee par le chemin lui-meme (de
			// jour, la transition de la terre ; de nuit, le masque continu). Plus rien n'est pose sur l'herbe, et « dans le
			// chemin » veut dire : toute la terre dessinee, langues comprises (meme traitement jusqu'au bord, sans couture).
			if ( uEssaiChemin.w > 0.5 ) {
				esHors = 0.0;
				esIn = ${terre ? '1.0' : '0.0'};
			#ifdef GROUND_PATHMASK
				if ( essaiPathSet > 0.5 ) esIn = essaiPathCouv;
			#endif
			}
			// Passages marques : entrees, carrefours, portes.
			float esUse = max( esCause.a, esField.g * 0.8 );
			if ( uEssaiChemin.x > 0.5 && esIn > 0.0 ) {
				// 1. TERRE TASSEE : coeur plus compact (plus clair, grain attenue), bords plus bruts ; nuances brunes ou
				// chaudes lentes et faibles ; rares petits cailloux clairs.
				float esCore = smoothstep( 0.08, 0.5, - esPath );
				vec3 esTone = mix( vec3( 0.93, 0.96, 1.02 ), vec3( 1.08, 1.0, 0.9 ), waterNoise( esP * 0.31 + 50.0 ) );
				vec3 esT = esNew * esTone * mix( esGrain, vec3( 1.0 ), 0.3 + 0.35 * esCore ) * mix( 0.87, 1.09, esCore );
				float esPeb = smoothstep( 0.84, 0.9, waterNoise( esP * 5.7 + 80.0 ) ) * smoothstep( 0.45, 0.7, waterNoise( esP * 0.8 + 12.0 ) );
				esT = mix( esT, esNew * vec3( 1.7, 1.85, 2.2 ), esPeb * 0.75 );
				float esTasse = esIn;
			#ifdef GROUND_PATHMASK
				// Chemins du jeu (masque continu) : la terre battue porte deja ses plages compactes, son grain et ses pierres
				// (render/groundLook.ts, pathEarth) ; les petits cailloux clairs d'ici y feraient des pointilles.
				esTasse *= 1.0 - essaiPathSet;
			#endif
				esNew = mix( esNew, esT, esTasse );
			}
			if ( uEssaiChemin.z > 0.5 ) {
				// 3. USURE LIEE AUX LIEUX : devant une entree, a un carrefour, au passage de la palissade, la terre est
				// plus marquee (plus sombre et plus chaude, grain plus fort) et deborde en lambeaux sur l'herbe voisine.
				// Ailleurs : rien.
				float esWear = smoothstep( 0.15, 0.7, esUse );
				if ( esWear > 0.0 ) {
					float esMarque = esWear * esIn * 0.8;
				#ifdef GROUND_PATHMASK
					// Chemins du jeu (masque continu), maquette du 27/11 : une seule teinte de terre ; la marque sombre et
					// granuleuse des lieux de passage s'y lisait comme une tache a la vue d'ensemble (PATH_USURE : part gardee).
					esMarque *= mix( 1.0, PATH_USURE, essaiPathSet );
				#endif
					esNew = mix( esNew, esNew * vec3( 0.84, 0.8, 0.76 ) * mix( vec3( 1.0 ), esGrain * esGrain, 0.6 ), esMarque );
					// Debord : moins d'une case au-dela du chemin, bord dechire (l'herbe y reprend par touffes).
					float esOut = smoothstep( 0.3, 0.62, esUse * ( 1.0 - smoothstep( 0.05, 0.95, esPath ) ) + ( waterNoise( esP * 1.1 + 2.0 ) - 0.5 ) * 0.4 + ( waterNoise( esP * 3.6 + 9.0 ) - 0.5 ) * 0.42 );
					esNew = mix( esNew, esEarth * vec3( 0.9, 0.87, 0.84 ), esOut * esHors );
					esDiagU = esOut * esHors;
				}
			}
			if ( uEssaiChemin.y > 0.5 && esPath > -0.3 && uEssaiChemin.w < 0.5 ) {
				// 2. BORDS VIVANTS : une marge de terre de largeur variable (presque rien a une demi-case), en lambeaux,
				// ou l'herbe reprend par petites touffes ; le coeur du chemin n'est pas touche.
				// Largeur : de presque rien a un tiers de case (une marge plus large comblait les poches d'herbe entre un
				// chemin et un parvis : une tache). Terre meuble, un peu plus sombre que le coeur tasse ; touffes rares.
				float esMw = 0.06 + 0.34 * smoothstep( 0.3, 0.75, waterNoise( esP * 0.23 + 60.0 ) );
				float esMg = 1.0 - smoothstep( esMw * 0.2, esMw, esPath + ( waterNoise( esP * 2.3 + 61.0 ) - 0.5 ) * 0.16 );
				float esTuft = smoothstep( 0.66, 0.76, waterNoise( esP * 3.1 + 62.0 ) ) * smoothstep( -0.05, 0.12, esPath );
				// Herbe USEE plutot que terre nue : la terre affleure a 60 % au ras du chemin et s'efface vers le bord de la
				// marge. Une poche d'herbe prise entre un chemin et un parvis reste de l'herbe (usee), sans contour.
				esNew = mix( esNew, esEarth * vec3( 0.97, 0.96, 0.95 ), esMg * ( 1.0 - esTuft ) * esHors * 0.6 );
				esDiagM = esMg * ( 1.0 - esTuft ) * esHors * 0.6;
			#ifdef GROUND_PATHMASK
				// Masque continu : l'herbe du lieu est connue, elle mord aussi sur le bord du chemin.
				if ( essaiPathSet > 0.5 ) {
					float esBite = smoothstep( 0.66, 0.76, waterNoise( esP * 3.1 + 64.0 ) ) * ( 1.0 - smoothstep( 0.0, 0.2, - esPath ) ) * ( 1.0 - smoothstep( 0.15, 0.5, esUse ) );
					esNew = mix( esNew, essaiHerbe, esBite * ( 1.0 - esGreen ) );
				}
			#endif
			}
		}
	#ifdef CONTACT_AO
		if ( uEssaiProc.y > 0.5 && uContactOn > 0.5 ) {
			// ANCRAGE : sol nu au pied des objets (meme carte que l'ombre de contact), bord irregulier.
			float esAo = 1.0 - texture2D( uContactMap, ( esP - uContactRect.xy ) / uContactRect.zw ).r;
			float esFoot = smoothstep( 0.06, 0.24, esAo + ( waterNoise( esP * 3.9 + 13.0 ) - 0.5 ) * 0.1 );
			// Terre du lieu, plus sombre que le chemin (a l'ombre de l'objet, jamais pietinee).
			vec3 esBare = uEssaiDirt * ( essaiSol( esP, 1.0 ) / vec3( 0.276, 0.173, 0.1 ) ) * 0.62;
			esNew = mix( esNew, mix( esBare, mix( esOld, esNew, esPur ) * 0.85, 0.3 ), esFoot * 0.85 );
		}
	#endif
		if ( uWaterOn > 0.5 ) {
			float esBankW = uEssaiSol.x > 0.5 ? 0.9 : ( uEssaiEau > 0.5 ? 0.4 : 0.0 );
			// SUITE : autour d'une petite piece d'eau, la berge cote terre se reduit comme la berge en creux.
			esBankW *= mix( 1.0, mix( 0.4, 1.0, esCause.b ), uEssaiRegl.y );
			if ( esBankW > 0.0 && esLand < 3.0 ) {
				float esEdge = esBankW * ( 0.55 + 0.9 * waterNoise( esP * 0.9 ) );
				float esK = 1.0 - smoothstep( 0.0, esEdge, esLand );
				// Bord en lambeaux : l'herbe reprend par touffes.
				esK = smoothstep( 0.3, 0.62, esK + ( waterNoise( esP * 4.3 ) - 0.5 ) * 0.55 );
				float esWet = 1.0 - smoothstep( 0.0, 0.5, esLand );
				vec3 esBank = essaiSol( esP, 2.0 ) * mix( vec3( 2.7, 2.45, 2.2 ), vec3( 1.15 ), 0.1 + 0.9 * esWet );
				esNew = mix( esNew, esBank, esK * 0.9 );
				essaiWetKeep = 1.0 - 0.8 * esK;
			}
			if ( uEssaiGue > 0.5 ) {
				// ACCES DU GUE : plage de galets pres de l'eau, terre tassee plus loin, bord irregulier.
				float esFord = esField.a * 8.0;
				// SUITE : autour d'une petite piece d'eau, la plage d'acces se resserre aussi.
				float esAk = mix( 1.0, mix( 0.45, 1.0, esCause.b ), uEssaiRegl.y );
				float esA = ( 1.0 - smoothstep( 1.1 * esAk, ( 2.3 + 0.9 * waterNoise( esP * 0.8 + 7.0 ) ) * esAk, esFord ) ) * ( 1.0 - smoothstep( 1.4 * esAk, 3.0 * esAk, esLand ) );
				esA = smoothstep( 0.25, 0.6, esA + ( waterNoise( esP * 3.7 + 3.0 ) - 0.5 ) * 0.4 );
				vec3 esGravel = mix( essaiSol( esP, 4.0 ), essaiSol( esP, 1.0 ), smoothstep( 0.2, 1.3, esLand ) );
				esNew = mix( esNew, esGravel, esA );
				essaiWetKeep = min( essaiWetKeep, 1.0 - 0.6 * esA );
			}
		}
	#ifdef GROUND_DEMO
		if ( uEssaiDivers.y > 0.5 ) {
			// REPERE de la bande G79 : trait plein a la fin de l'herbe pleine, trait clair a la fin du fondu.
			float esBd = distance( esP, demoSector.xy ) + groundNoise( esP * 0.13, 125u ) * demoEdge.y;
			float esLw = max( fwidth( esBd ) * 1.6, 0.05 );
			float esIn = 1.0 - smoothstep( 0.0, esLw, abs( esBd - ( demoSector.z - demoEdge.x ) ) );
			float esOut = ( 1.0 - smoothstep( 0.0, esLw, abs( esBd - demoSector.z ) ) ) * step( 0.5, fract( atan( esP.y - demoSector.y, esP.x - demoSector.x ) * 28.0 ) );
			esNew = mix( esNew, vec3( 0.9, 0.2, 0.75 ) * 0.5, max( esIn, esOut ) * 0.9 );
		}
	#endif
		if ( uEssaiDivers.z > 1.5 ) {
			// DIAGNOSTIC DES RACCORDS : masques en fausses couleurs, eclairage garde. Herbe : gris-vert neutre. Terre selon
			// son ORIGINE dans le trace du camp (bleu : chemin ; orange : abords, parvis, place). Magenta : marge des bords
			// vivants de la version testee (4192), a proportion de son poids. Jaune : debord de l'usure de la version
			// testee. Cyan : terre avancee par les raccords corriges, au-dela du contour officiel.
			vec4 esSrc = uWaterOn > 0.5 ? texture( uWaterField, vec3( esUv, 2.0 ) ) : vec4( 1.0 );
			vec3 esBlue = vec3( 0.07, 0.2, 0.62 );
			vec3 esOrange = vec3( 0.72, 0.34, 0.05 );
			vec3 esCyan = vec3( 0.1, 0.62, 0.66 );
			vec3 esD = vec3( 0.17, 0.2, 0.15 );${terre ? `
			esD = esSrc.r < esSrc.g ? esBlue : esOrange;${transition ? `
			if ( vEssaiBord.x > 0.03 && vEssaiBord.x < 2.5 ) esD = esCyan;` : ''}` : ''}
		#ifdef GROUND_PATHMASK
			if ( essaiPathSet > 0.5 ) {
				esD = mix( esD, esSrc.b < esSrc.a ? esBlue : esOrange, essaiPathCouv0 );
				esD = mix( esD, esCyan, clamp( essaiPathCouv - essaiPathCouv0, 0.0, 1.0 ) );
			}
		#endif
			esD = mix( esD, vec3( 0.75, 0.08, 0.6 ), clamp( esDiagM / 0.6, 0.0, 1.0 ) );
			esD = mix( esD, vec3( 0.85, 0.75, 0.1 ), esDiagU );
			esNew = esD;
		}
		outgoingLight *= esNew / esOld;
		// Diagnostic de la pose : la valeur seule, en gris, sans eclairage.
		if ( uEssaiPose2.y > 0.5 ) outgoingLight = vec3( esPoseDiag );
	}`;
}

/**
 * RACCORDS CORRIGES, DE JOUR (transition de la terre, A LA PLACE du test d'alpha ; render/waterField.ts applyWetBank).
 * Le maillage de la transition couvre toute la zone ou la terre peut arriver (render/surfaceBlend.ts) ; ici la
 * COUVERTURE du fragment decide : contour officiel (alpha des sommets, coupe net au meme seuil qu'avant), LOBES des
 * bords vivants (distance au contour officiel, vEssaiBord.x, comparee a essaiAvancee), DEBORD de l'usure (champ du sol,
 * essaiDebord). C'est la terre du chemin elle-meme (sa texture, son grain, sa lumiere) qui avance sur l'herbe du lieu :
 * un seul contour, aucune couleur fabriquee.
 * FONDU : au-dela de son avancee, la terre s'efface sur uEssaiBord.w case. Le materiau reste opaque (aucun tri, la brume
 * passe toujours par-dessus) : la couverture partielle passe par les echantillons de l'anticrenelage
 * (alphaToCoverage, active par render/surfaceBlend.ts quand les raccords corriges dessinent quelque chose) ; le melange
 * est donc celui de la vraie terre et de la vraie herbe du lieu, par paliers (un par echantillon).
 * Dans une POCHE d'herbe d'une case (entre un chemin et un parvis), l'avancee se reduit : l'herbe y garde un coeur net.
 * La teinte de lisiere officielle de la terre (bord plus sombre, portee par les sommets) suivait l'ancien contour : elle
 * est neutralisee (vEssaiBord.yzw), la terre garde le meme ton jusqu'a son nouveau bord.
 * Reglages coupes : couverture = alpha des sommets coupe a 0,5, comme avant.
 */
export const ESSAI_BORD_FRAGMENT = `
	{
		float ebCov = step( 0.5, diffuseColor.a );
		if ( uEssaiChemin.w > 0.5 && uWaterOn > 0.5 && uEssaiChemin.y + uEssaiChemin.z > 0.5 ) {
			vec2 ebUv = ( vWetXZ - uWaterRect.xy ) * uWaterRect.zw;
			vec4 ebC = texture( uWaterField, vec3( ebUv, 1.0 ) );
			float ebPath = ( ebC.r - 0.5 ) * ${(2 * PATH_RANGE).toFixed(1)};
			if ( ebPath < 1.3 ) {
				float ebFade = max( uEssaiBord.w, 0.01 );
				if ( uEssaiChemin.y > 0.5 ) {
					// Poche : la distance par cases (lissee) y est bien plus courte que la distance au contour.
					float ebPoche = smoothstep( 0.08, 0.25, vEssaiBord.x + 0.07 - ebPath );
					float ebAv = essaiAvancee( vWetXZ ) * ( 1.0 - 0.75 * ebPoche );
					ebCov = max( ebCov, clamp( 1.0 + ( ebAv - vEssaiBord.x ) / ( ebFade * ( 1.0 - 0.5 * ebPoche ) ), 0.0, 1.0 ) );
				}
				if ( uEssaiChemin.z > 0.5 ) {
					float ebS = essaiDebord( vWetXZ, ebPath, max( ebC.a, texture( uWaterField, vec3( ebUv, 0.0 ) ).g * 0.8 ) );
					ebCov = max( ebCov, smoothstep( ${ESSAI_DEBORD_SEUIL.toFixed(2)} - ebFade * 0.5, ${ESSAI_DEBORD_SEUIL.toFixed(2)} + ebFade * 0.5, ebS ) );
				}
				diffuseColor.rgb /= max( vEssaiBord.yzw, vec3( 0.4 ) );
			}
		}
	#ifdef ALPHA_TO_COVERAGE
		diffuseColor.a = ebCov;
		if ( ebCov < 0.02 ) discard;
	#else
		if ( ebCov < 0.5 ) discard;
	#endif
	}`;

/**
 * RACCORDS CORRIGES, DE NUIT (masque continu des chemins, render/groundLook.ts PATH_MASK_COLOR_FRAGMENT). AVANT le calcul
 * de la couverture : la distance signee au chemin recule de l'avancee des bords vivants (le contour lui-meme se
 * deplace) ; le debord de l'usure est lu. APRES : couverture du contour officiel seul (diagnostic), puis union avec le
 * debord. La terre et l'herbe du lieu de part et d'autre d'un seul bord, la lisiere du masque (teinte de l'herbe au ras
 * du chemin) suit le nouveau contour.
 */
export const ESSAI_MASQUE_AVANT = `
		float essaiSdf0 = groundSdf;
		float essaiSpill = 0.0;
		float essaiFade = 0.0;
		if ( uEssaiChemin.w > 0.5 && groundSdf < 1.3 && uEssaiChemin.y + uEssaiChemin.z > 0.5 ) {
			// POCHE d'herbe entre deux bords de terre : sur sa crete, a mi-chemin des deux bords, la distance au chemin ne
			// croit plus (pente presque nulle, lue a 0,3 case de part et d'autre ; 3.0 : deux fois la portee du masque,
			// render/pathMask.ts). Une crete BASSE (interstice de moins d'une demi-case, par exemple entre un chemin et le
			// parvis qu'il longe) n'est pas une poche : la terre s'y rejoint, le raccord se lit comme une seule surface.
			vec2 essaiPas = 0.3 * pathMaskRect.zw;
			vec2 essaiPente = vec2(
				textureLod( pathMaskTex, groundMaskUv + vec2( essaiPas.x, 0.0 ), 0.0 ).r - textureLod( pathMaskTex, groundMaskUv - vec2( essaiPas.x, 0.0 ), 0.0 ).r,
				textureLod( pathMaskTex, groundMaskUv + vec2( 0.0, essaiPas.y ), 0.0 ).r - textureLod( pathMaskTex, groundMaskUv - vec2( 0.0, essaiPas.y ), 0.0 ).r ) * ( 3.0 / 0.6 );
			float essaiPoche = ( 1.0 - smoothstep( 0.35, 0.8, length( essaiPente ) ) ) * smoothstep( 0.15, 0.32, essaiSdf0 );
			if ( uEssaiChemin.y > 0.5 ) {
				// Meme profil que de jour : terre pleine jusqu'a l'avancee, puis fondu sur uEssaiBord.w case. Dans une poche,
				// l'avancee se reduit des deux cotes : l'herbe garde un coeur net, ni filet ni ile.
				essaiFade = uEssaiBord.w * 0.5;
				// MAQUETTE DU 27/11 (chemins du jeu) : contour presque lisse. Les lobes des bords vivants sont reduits
				// (PATH_LOBES, render/groundLook.ts) ; a leur place, la terre avance d'une largeur constante (PATH_ELARGI) :
				// la largeur moyenne du chemin ne change pas.
				groundSdf -= ( essaiAvancee( vGroundXZ ) * PATH_LOBES + PATH_ELARGI + essaiFade ) * ( 1.0 - 0.8 * essaiPoche );
				essaiFade *= 1.0 - 0.5 * essaiPoche;
			}
			if ( uEssaiChemin.z > 0.5 && uWaterOn > 0.5 ) {
				// Dans une poche, le debord s'eteint vers la crete, comme l'avancee : il part d'un bord et s'arrete avant le
				// milieu, l'herbe garde son coeur (ni filet le long d'un bord, ni lambeau detache au milieu).
				vec2 essaiUv = ( vGroundXZ - uWaterRect.xy ) * uWaterRect.zw;
				essaiSpill = essaiDebord( vGroundXZ, essaiSdf0, max( texture( uWaterField, vec3( essaiUv, 1.0 ) ).a, texture( uWaterField, vec3( essaiUv, 0.0 ) ).g * 0.8 ) ) * ( 1.0 - 0.85 * essaiPoche ) * PATH_DEBORD;
			}
		}`;
export const ESSAI_MASQUE_APRES = `
		essaiPathCouv0 = ( 1.0 - smoothstep( -groundEdge, groundEdge, essaiSdf0 ) );
		if ( essaiFade > groundEdge ) groundPath = ( 1.0 - smoothstep( -essaiFade, essaiFade, groundSdf ) );
		float essaiSe = max( groundPixel * 0.8, max( 0.03, uEssaiBord.w * 0.5 ) );
		groundPath = max( groundPath, smoothstep( ${ESSAI_DEBORD_SEUIL.toFixed(2)} - essaiSe, ${ESSAI_DEBORD_SEUIL.toFixed(2)} + essaiSe, essaiSpill ) );`;
