import * as THREE from 'three';
import { isLiquidWaterSurface, isWaterSurface, type SurfaceCellDef } from '../config/groundSurfaces';
import { cellKey, computeMapCellBounds, type MapDef, type TerrainCellDef } from '../config/mapDef';
import { loadGroundVariantTexture } from './textures';
import { ESSAI_AUX_VIDE, ESSAI_COURS_PERIODE, ESSAI_COURS_VIDE, ESSAI_ETAT, ESSAI_G84, ESSAI_SILLAGES, essaiUniforms, surEssai } from './essaiG84';
import { ESSAI_BORD_FRAGMENT, ESSAI_SOL_HEAD, ESSAI_SOL_SAMPLER, essaiCauseActive, essaiSolFragment, essaiSolUniforms } from './essaiSols';
import { essaiEauActive } from './essaiGue';

/**
 * RENDU DE L'EAU (2026-11-24, G83, refonte demandee par Antoine : « une veritable impression de liquide »). Valeurs
 * PROVISOIRES, a juger en jeu. Purement visuel : la simulation ne lit rien d'ici.
 *
 * CHAMP DE L'EAU (WaterField) : une texture en espace monde (RES texels par case) construite depuis les cases d'eau
 * et de gue de la carte (MapDef.surfaceCells : cartes generees ET eau peinte dans l'editeur) et le trace des rivieres
 * (MapDef.rivers) :
 *  - R : distance SIGNEE a la rive (cases ; positive dans l'eau, negative sur la terre), lissee (rives arrondies) ;
 *  - G : PROFONDEUR : distance (cases) a la case non profonde la plus proche (terre ou gue : un gue reste peu profond) ;
 *  - B, A : COURANT (direction x vitesse) le long des rivieres generees ; nul dans les lacs et l'eau peinte.
 *
 * SHADER DE L'EAU (applyWater, materiau Lambert du dessus des cases d'eau et de gue) :
 *  - couleur selon la profondeur (claire pres des rives et sur les gues, profonde au centre), FOND visible par
 *    transparence simulee en eau peu profonde (texture de sable deplacee par les ondulations) ;
 *  - ONDULATIONS animees : deux nappes lentes (lacs, vent) et, sur les rivieres, une nappe TRANSPORTEE par le courant
 *    (deux phases decalees, aucun etirement) avec des trainees claires dans le sens du courant (plus nettes sur les
 *    gues) ; echelle choisie pour le zoom habituel (une ride ~ un quart a une demi-case) ;
 *  - REFLETS : la normale ondulee recoit l'eclairage ; un terme speculaire (reflet doux + etincelles stylisees) pour
 *    CHAQUE lumiere directe de la scene (soleil, lune, lumieres ponctuelles chaudes : ombres et attenuation comprises),
 *    et un reflet du ciel (couleur du ciel de la lumiere hemispherique) ;
 *  - RIVES : liseré d'ecume qui respire le long de la rive ; cote terre, BERGE HUMIDE (applyWetBank : sol assombri sur
 *    environ une case, bord irregulier), sur tous les materiaux du sol et des transitions.
 * Le brouillard de guerre (passe plein ecran) et le voile de brume (render/contactMap.ts) s'appliquent a l'eau comme au
 * sol.
 */
const RES = 2;
/** SUITE DE G84 (essai) : une piece d'eau d'au plus SMALL_WATER_MIN cases a sa berge reduite au minimum ; a partir
 *  de SMALL_WATER_FULL cases, la berge entiere. */
const SMALL_WATER_MIN = 12;
const SMALL_WATER_FULL = 90;
/** Distances encodees (cases) : rive (+-) et profondeur. */
const SHORE_RANGE = 6;
const DEPTH_RANGE = 8;
/** ESSAI (jonction riviere-lac) : longueur du panache (cases) ; eau minimale (cases, rayon 7) pour qu'une extremite de
 *  riviere compte comme donnant dans un lac. PROVISOIRE. */
const PLUME_LENGTH = 10;
/** Depart d'une riviere (elle sort du lac) : l'appel d'eau ne se sent que pres de la sortie. */
const PLUME_LENGTH_OUT = 6;
const PLUME_LAKE_CELLS = 45;

/** Reglages PROVISOIRES (lineaires), lus par le panneau d'essai (ui/groundRangePanel.ts) : modifiables a chaud. */
export const WATER_PARAMS = {
  /** Eau peu profonde, profonde ; teinte du fond visible (sable mouille). */
  shallow: [0.11, 0.38, 0.34] as [number, number, number],
  deep: [0.012, 0.07, 0.12] as [number, number, number],
  bottomTint: [0.55, 0.52, 0.42] as [number, number, number],
  /** Profondeur (cases) a laquelle l'eau atteint sa couleur profonde ; absorption du fond par case. */
  depthFull: 2.2,
  absorb: 1.45,
  /** Ondulations : pente (amplitude de la normale), vitesse des lacs, vitesse du courant (cases / s), ecume. */
  wave: [0.8, 1, 0.55, 0.45] as [number, number, number, number],
  /** Reflet doux (exposant, force), etincelles (seuil, exposant). */
  shine: [60, 0.45, 0.55, 220] as [number, number, number, number],
  /** Reflet du ciel. */
  sky: 0.22,
  /** Berge humide : largeur (cases), force, teinte. */
  wet: [1.15, 0.85] as [number, number],
  wetTint: [0.62, 0.6, 0.58] as [number, number, number],
};

/** Distance (texels, chanfrein 1 / racine de 2) de chaque texel au texel source le plus proche (`src` = 1). */
function chamferRect(w: number, h: number, src: Uint8Array): Float32Array {
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = src[i] ? 0 : 1e9;
  const D2 = Math.SQRT2;
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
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
  }
  for (let z = h - 1; z >= 0; z--) {
    for (let x = w - 1; x >= 0; x--) {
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
  }
  return d;
}

export class WaterField {
  readonly texture: THREE.DataTexture;
  /** Coin (monde) et inverse de la taille (monde) de la texture. */
  readonly rect = new THREE.Vector4();
  /** Cases d'eau ou de gue (diagnostic, tests). */
  readonly cells: number;
  /** Duree du calcul (ms). */
  readonly ms: number;
  /** ESSAI G84 (construit seulement avec `?essai`) : champ auxiliaire, memes texels que `texture`. R : distance au gue
   *  le plus proche (0 a 8 cases) ; G : distance a un objet pose dans l'eau (0 a 2 cases, stampObjects) ; B :
   *  profondeur lissee (0 a 8 cases). */
  readonly aux: THREE.DataTexture | null = null;
  /** SUITE DE G84 (essai) : coordonnees de cours des rivieres, memes texels. R, G : cosinus et sinus de l'abscisse le
   *  long du lit (periode ESSAI_COURS_PERIODE cases) ; B : ecart au milieu du lit (+-8 cases). */
  readonly cours: THREE.DataTexture | null = null;
  /** SUITE DE G84 : petites pieces d'eau (cases, et valeur 0 a 255 : 255 = grande), pour le champ du sol
   *  (render/essaiSols.ts : la berge cote terre se reduit de meme). */
  readonly smallWater: { cells: [number, number][]; value: number }[] = [];
  private readonly grid: { W: number; H: number; minX: number; minZ: number } = { W: 1, H: 1, minX: 0, minZ: 0 };
  /** ESSAI (jonction riviere-lac progressive) : texels du panache et leurs octets (courant B, A ; coordonnees de cours
   *  R, G, B), version temoin (`off`) et version panache (`on`). null : aucune riviere ne donne dans un lac. */
  private jonction: { idx: Int32Array; off: Uint8Array; on: Uint8Array } | null = null;
  private jonctionOn = false;
  /** Pied de la cascade du plateau (render/essaiCascade.ts, cascadePied), dessine par l'eau ; null : aucune cascade. */
  private pied: CascadePied | null = null;
  /** Cases du plateau (essai : champ du sol reduit, refait a la demande pour une eau repeinte dans l'editeur). */
  readonly cellsRef: readonly TerrainCellDef[];

  constructor(cells: readonly TerrainCellDef[], surfaces: readonly SurfaceCellDef[] | undefined, rivers: MapDef['rivers']) {
    const t0 = performance.now();
    this.cellsRef = cells;
    const bounds = cells.length > 0 ? computeMapCellBounds([...cells]) : { minX: 0, maxX: 1, minZ: 0, maxZ: 1 };
    const minX = bounds.minX - 2, minZ = bounds.minZ - 2;
    const cw = bounds.maxX - bounds.minX + 5, ch = bounds.maxZ - bounds.minZ + 5;
    const W = cw * RES, H = ch * RES;
    const liquid = new Set<string>(), deep = new Set<string>();
    for (const s of surfaces ?? []) {
      if (!isLiquidWaterSurface(s.surface)) continue;
      liquid.add(cellKey(s.x, s.z));
      if (isWaterSurface(s.surface)) deep.add(cellKey(s.x, s.z));
    }
    this.cells = liquid.size;
    const inside = new Uint8Array(W * H), outside = new Uint8Array(W * H), shallow = new Uint8Array(W * H);
    for (let r = 0; r < H; r++) {
      const z = Math.floor(minZ + (r + 0.5) / RES);
      for (let c = 0; c < W; c++) {
        const x = Math.floor(minX + (c + 0.5) / RES);
        const k = cellKey(x, z);
        const i = r * W + c;
        if (liquid.has(k)) inside[i] = 1;
        else outside[i] = 1;
        if (!deep.has(k)) shallow[i] = 1;
      }
    }
    const data = new Uint8Array(W * H * 4);
    const toOut = liquid.size > 0 ? chamferRect(W, H, outside) : null;
    const toIn = liquid.size > 0 ? chamferRect(W, H, inside) : null;
    const toShallow = liquid.size > 0 ? chamferRect(W, H, shallow) : null;
    const signed = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) signed[i] = !toOut || !toIn ? -SHORE_RANGE : inside[i] ? (toOut[i]! - 0.5) / RES : -(toIn[i]! - 0.5) / RES;
    // Rives arrondies : flou 3 x 3 de la distance signee (coins des cases adoucis).
    const smooth = new Float32Array(W * H);
    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        let s = 0, n = 0;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= H || cc >= W) continue;
          s += signed[rr * W + cc]!;
          n++;
        }
        smooth[r * W + c] = s / n;
      }
    }
    // Courant : point de cours le plus proche (paquets de 4 cases), direction locale, vitesse selon la largeur.
    const flowX = new Float32Array(W * H), flowZ = new Float32Array(W * H);
    // SUITE DE G84 (essai) : COORDONNEES DE COURS de chaque texel de riviere : abscisse le long du lit (cases, depuis la
    // source du trace) et ecart au milieu du lit (cases, signe). Les trainees, remous et ondulations de l'essai s'y
    // posent : ils suivent les meandres sans dependre de la position dans le monde.
    const coursS = ESSAI_G84 ? new Float32Array(W * H) : null, coursR = ESSAI_G84 ? new Float32Array(W * H) : null;
    const coursOn = ESSAI_G84 ? new Uint8Array(W * H) : null;
    /** ESSAI (jonction riviere-lac) : texel -> [courant x, courant z, abscisse de cours, ecart au milieu, vitesse,
     *  profondeur maximale (haut-fond de l'embouchure, cases)]. */
    const plume = new Map<number, [number, number, number, number, number, number]>();
    if (rivers && rivers.length > 0 && liquid.size > 0) {
      const B = 4;
      const buckets = new Map<string, { x: number; z: number; tx: number; tz: number; hw: number; s: number; end: boolean }[]>();
      // ESSAI (jonction riviere-lac) : texels dont le point de cours le plus proche est une extremite de riviere.
      const nearEnd = ESSAI_G84 ? new Uint8Array(W * H) : null;
      for (const rv of rivers) {
        const n = rv.w.length;
        let along = 0;
        for (let k = 0; k < n; k++) {
          if (k > 0) along += Math.hypot(rv.pts[k * 2]! - rv.pts[k * 2 - 2]!, rv.pts[k * 2 + 1]! - rv.pts[k * 2 - 1]!);
          const a = Math.max(0, k - 2), b = Math.min(n - 1, k + 2);
          const tx = rv.pts[b * 2]! - rv.pts[a * 2]!, tz = rv.pts[b * 2 + 1]! - rv.pts[a * 2 + 1]!;
          const tl = Math.hypot(tx, tz) || 1;
          const p = { x: rv.pts[k * 2]!, z: rv.pts[k * 2 + 1]!, tx: tx / tl, tz: tz / tl, hw: rv.w[k]!, s: along, end: k < 5 || k > n - 6 };
          const key = `${Math.floor(p.x / B)},${Math.floor(p.z / B)}`;
          let list = buckets.get(key);
          if (!list) buckets.set(key, (list = []));
          list.push(p);
        }
      }
      for (let r = 0; r < H; r++) {
        const pz = minZ + (r + 0.5) / RES;
        for (let c = 0; c < W; c++) {
          const i = r * W + c;
          if (smooth[i]! < -0.75) continue;
          const px = minX + (c + 0.5) / RES;
          const bx = Math.floor(px / B), bz = Math.floor(pz / B);
          let best: { x: number; z: number; tx: number; tz: number; hw: number; s: number; end: boolean } | null = null, bestD = Infinity;
          for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
            for (const p of buckets.get(`${bx + dx},${bz + dz}`) ?? []) {
              const d = (p.x - px) ** 2 + (p.z - pz) ** 2;
              if (d < bestD) { bestD = d; best = p; }
            }
          }
          if (!best) continue;
          const dist = Math.sqrt(bestD);
          if (dist > best.hw + 2.5) continue;
          // Plus vite au milieu et dans les passages etroits, ralenti pres des berges.
          const speed = Math.min(1, 1.9 / Math.max(1.2, best.hw)) * (1 - 0.55 * THREE.MathUtils.smoothstep(dist / Math.max(0.5, best.hw), 0.55, 1.15));
          flowX[i] = best.tx * speed;
          flowZ[i] = best.tz * speed;
          if (nearEnd && best.end) nearEnd[i] = 1;
          if (coursS && coursR && coursOn) {
            coursS[i] = best.s + (px - best.x) * best.tx + (pz - best.z) * best.tz;
            coursR[i] = (px - best.x) * -best.tz + (pz - best.z) * best.tx;
            coursOn[i] = 1;
          }
        }
      }
      // ESSAI (passe « eau », 2026-11-26) : JONCTION RIVIERE-LAC PROGRESSIVE. Dans le champ de la suite, le courant
      // s'arrete net a l'extremite du trace (un demi-disque a vitesse constante, puis zero) : la riviere et le lac se
      // lisent comme deux eaux. Ici, chaque extremite qui donne dans un lac est PROLONGEE par un panache : sur
      // PLUME_LENGTH cases dans l'axe, le lit s'evase, la vitesse decroit jusqu'a zero, la direction s'ouvre en eventail
      // (arrivee) ou converge vers le lit (depart), et les coordonnees de cours continuent. Filets, fronts de rides,
      // couleur, fond visible et reflets passent alors du regime de riviere a celui du lac sans couture : le shader
      // les regle tous sur la vitesse. Deux panaches qui se recouvrent s'ajoutent (un courant traverse le lac).
      // Valeurs gardees a part (this.jonction) : bascule a chaud, temoin intact.
      if (nearEnd && coursS && coursR && coursOn) {
        const sm = THREE.MathUtils.smoothstep;
        for (const rv of rivers) {
          const n = rv.w.length;
          if (n < 8) continue;
          let total = 0;
          for (let k = 1; k < n; k++) total += Math.hypot(rv.pts[k * 2]! - rv.pts[k * 2 - 2]!, rv.pts[k * 2 + 1]! - rv.pts[k * 2 - 1]!);
          for (const start of [true, false]) {
            const k = start ? 0 : n - 1;
            const ex = rv.pts[k * 2]!, ez = rv.pts[k * 2 + 1]!, hw = rv.w[k]!;
            // Un lac ? Assez d'eau dans un rayon de 7 cases autour de l'extremite.
            let around = 0;
            for (let dz = -7; dz <= 7; dz++) for (let dx = -7; dx <= 7; dx++) if (dx * dx + dz * dz <= 49 && liquid.has(cellKey(Math.floor(ex) + dx, Math.floor(ez) + dz))) around++;
            if (around < PLUME_LAKE_CELLS) continue;
            const a = start ? 0 : Math.max(0, n - 5), b = start ? Math.min(n - 1, 4) : n - 1;
            let tx = rv.pts[b * 2]! - rv.pts[a * 2]!, tz = rv.pts[b * 2 + 1]! - rv.pts[a * 2 + 1]!;
            const tl = Math.hypot(tx, tz) || 1;
            tx /= tl;
            tz /= tl;
            // Axe du panache, vers le lac : sens du courant a l'arrivee, contre-courant au depart.
            const ax = start ? -tx : tx, az = start ? -tz : tz;
            const length = start ? PLUME_LENGTH_OUT : PLUME_LENGTH;
            const reach = length * 1.5 + hw + 3;
            const c0 = Math.max(0, Math.floor((ex - reach - minX) * RES)), c1 = Math.min(W - 1, Math.ceil((ex + reach - minX) * RES));
            const r0 = Math.max(0, Math.floor((ez - reach - minZ) * RES)), r1 = Math.min(H - 1, Math.ceil((ez + reach - minZ) * RES));
            for (let r = r0; r <= r1; r++) {
              const pz = minZ + (r + 0.5) / RES;
              for (let c = c0; c <= c1; c++) {
                const i = r * W + c;
                if (smooth[i]! < -0.75) continue;
                // Lit ordinaire d'une riviere (hors de ses extremites) : jamais touche.
                if ((flowX[i] !== 0 || flowZ[i] !== 0) && !nearEnd[i]) continue;
                const px = minX + (c + 0.5) / RES;
                const qx = px - ex, qz = pz - ez;
                const s = qx * ax + qz * az;
                if (s <= 0 || s > length) continue;
                const lat = qx * -az + qz * ax;
                const hwS = hw + s * 0.5;
                if (Math.abs(lat) > hwS + 2.5) continue;
                // La vitesse tombe de moitie en trois cases, puis s'eteint (carre : derivee nulle au bout).
                const gain = (1 - s / length) ** 2;
                const lateral = 1 - 0.55 * sm(Math.abs(lat) / Math.max(0.5, hwS), 0.55, 1.15);
                // Loin de l'extremite : le panache s'efface sur ses bords et vers les rives (aucune coupure nette).
                const far = sm(s, 0, 2.5);
                const edge = 1 + (sm(hwS + 2.5 - Math.abs(lat), 0, 1.6) - 1) * far;
                const shore = 1 + (sm(smooth[i]!, 0.2, 1.6) - 1) * far;
                const speed = Math.min(1, 1.9 / Math.max(1.2, hw + s * 0.3)) * lateral * gain * edge * shore;
                const fan = (lat / (hwS + 2.5)) * 0.75 * sm(s, 0, 4);
                let dx = ax - az * fan, dz = az + ax * fan;
                const dl = Math.hypot(dx, dz) || 1;
                dx /= dl;
                dz /= dl;
                const dir = start ? -1 : 1;
                // Ecart au milieu RAMENE a la largeur du lit : les filets de courant divergent avec l'eventail au lieu de
                // rester paralleles a l'axe. Haut-fond : la profondeur ne croit que peu a peu depuis l'embouchure.
                const fanLat = (lat * hw) / hwS;
                const cap = 0.55 + s * (start ? 0.55 : 0.4) + Math.abs(lat) * 0.12;
                const known = plume.get(i);
                if (!known) plume.set(i, [dx * dir * speed, dz * dir * speed, start ? -s : total + s, start ? -fanLat : fanLat, speed, cap]);
                else {
                  known[0] += dx * dir * speed;
                  known[1] += dz * dir * speed;
                  known[5] = Math.min(known[5], cap);
                  if (speed > known[4]) { known[2] = start ? -s : total + s; known[3] = start ? -fanLat : fanLat; known[4] = speed; }
                }
              }
            }
          }
        }
      }
    }
    for (let i = 0; i < W * H; i++) {
      const o = i * 4;
      data[o] = Math.round(THREE.MathUtils.clamp(0.5 + smooth[i]! / (2 * SHORE_RANGE), 0, 1) * 255);
      const depth = toShallow && inside[i] ? Math.max(0, (toShallow[i]! - 0.5) / RES) : 0;
      data[o + 1] = Math.round(THREE.MathUtils.clamp(depth / DEPTH_RANGE, 0, 1) * 255);
      data[o + 2] = Math.round(THREE.MathUtils.clamp(0.5 + 0.5 * flowX[i]!, 0, 1) * 255);
      data[o + 3] = Math.round(THREE.MathUtils.clamp(0.5 + 0.5 * flowZ[i]!, 0, 1) * 255);
    }
    this.texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.needsUpdate = true;
    this.rect.set(minX, minZ, 1 / cw, 1 / ch);
    if (ESSAI_G84) {
      this.grid = { W, H, minX, minZ };
      const fordSrc = new Uint8Array(W * H);
      let fords = 0;
      for (let i = 0; i < W * H; i++) if (inside[i] && shallow[i]) { fordSrc[i] = 1; fords++; }
      const toFord = fords > 0 ? chamferRect(W, H, fordSrc) : null;
      // Profondeur lissee (deux flous 3 x 3) : isobathes arrondies, sans marches d'une demi-case.
      let depth = new Float32Array(W * H);
      for (let i = 0; i < W * H; i++) depth[i] = toShallow && inside[i] ? Math.max(0, (toShallow[i]! - 0.5) / RES) : 0;
      for (let pass = 0; pass < 2; pass++) {
        const next = new Float32Array(W * H);
        for (let r = 0; r < H; r++) {
          for (let c = 0; c < W; c++) {
            let s = 0, n = 0;
            for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
              const rr = r + dr, cc = c + dc;
              if (rr < 0 || cc < 0 || rr >= H || cc >= W) continue;
              s += depth[rr * W + cc]!;
              n++;
            }
            next[r * W + c] = s / n;
          }
        }
        depth = next;
      }
      const aux = new Uint8Array(W * H * 4);
      for (let i = 0; i < W * H; i++) {
        const o = i * 4;
        aux[o] = toFord ? Math.round(THREE.MathUtils.clamp(toFord[i]! / RES / 8, 0, 1) * 255) : 255;
        aux[o + 1] = 255;
        aux[o + 2] = Math.round(THREE.MathUtils.clamp(depth[i]! / DEPTH_RANGE, 0, 1) * 255);
        aux[o + 3] = 255;
      }
      // SUITE DE G84 : PETITES PIECES D'EAU (canal A ; 1 = grande). Chaque piece d'eau d'un seul tenant est mesuree
      // (nombre de cases, voisinage par les cotes) ; autour d'une petite (mare peinte de quelques cases), la berge en
      // creux prend moins de place (E2_MAP : hauteur et retrait reduits). Rivieres et lacs : inchanges.
      const seen = new Set<string>();
      const xz = (k: string): [number, number] => { const i = k.indexOf(','); return [Number(k.slice(0, i)), Number(k.slice(i + 1))]; };
      const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
      for (const start of liquid) {
        if (seen.has(start)) continue;
        const body: [number, number][] = [];
        const queue = [start];
        seen.add(start);
        while (queue.length > 0) {
          const [x, z] = xz(queue.pop()!);
          // Au-dela du seuil : le reste de la piece est marque sans etre garde (aucune reduction).
          if (body.length <= SMALL_WATER_FULL) body.push([x, z]);
          for (const [dx, dz] of N4) {
            const n = cellKey(x + dx, z + dz);
            if (liquid.has(n) && !seen.has(n)) { seen.add(n); queue.push(n); }
          }
        }
        if (body.length > SMALL_WATER_FULL) continue;
        const v = Math.round(THREE.MathUtils.smoothstep(body.length, SMALL_WATER_MIN, SMALL_WATER_FULL) * 255);
        this.smallWater.push({ cells: body, value: v });
        for (const [x, z] of body) {
          const c0 = Math.max(0, Math.floor((x - 2.5 - minX) * RES)), c1 = Math.min(W - 1, Math.ceil((x + 3.5 - minX) * RES));
          const r0 = Math.max(0, Math.floor((z - 2.5 - minZ) * RES)), r1 = Math.min(H - 1, Math.ceil((z + 3.5 - minZ) * RES));
          for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const i = (r * W + c) * 4 + 3; if (v < aux[i]!) aux[i] = v; }
        }
      }
      // Coordonnees de cours : phase de l'abscisse (cosinus, sinus : periode ESSAI_COURS_PERIODE cases, sans couture)
      // et ecart au milieu (+-8 cases).
      if (coursS && coursR && coursOn) {
        const cd = new Uint8Array(W * H * 4);
        for (let i = 0; i < W * H; i++) {
          const o = i * 4;
          const a = (coursS[i]! / ESSAI_COURS_PERIODE) * Math.PI * 2;
          cd[o] = coursOn[i] ? Math.round(127.5 + 127.5 * Math.cos(a)) : 128;
          cd[o + 1] = coursOn[i] ? Math.round(127.5 + 127.5 * Math.sin(a)) : 128;
          cd[o + 2] = Math.round(THREE.MathUtils.clamp(0.5 + coursR[i]! / 16, 0, 1) * 255);
          cd[o + 3] = 255;
        }
        this.cours = new THREE.DataTexture(cd, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.cours.magFilter = THREE.LinearFilter;
        this.cours.minFilter = THREE.LinearFilter;
        this.cours.wrapS = THREE.ClampToEdgeWrapping;
        this.cours.wrapT = THREE.ClampToEdgeWrapping;
        this.cours.needsUpdate = true;
        if (plume.size > 0) {
          const idx = new Int32Array(plume.size), off = new Uint8Array(plume.size * 6), on = new Uint8Array(plume.size * 6);
          const byte = (v: number) => Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255);
          let j = 0;
          for (const [i, v] of plume) {
            const o = i * 4, q = j * 6;
            idx[j++] = i;
            off[q] = data[o + 2]!; off[q + 1] = data[o + 3]!; off[q + 2] = cd[o]!; off[q + 3] = cd[o + 1]!; off[q + 4] = cd[o + 2]!;
            const ang = (v[2] / ESSAI_COURS_PERIODE) * Math.PI * 2;
            on[q] = byte(0.5 + 0.5 * v[0]); on[q + 1] = byte(0.5 + 0.5 * v[1]); on[q + 2] = Math.round(127.5 + 127.5 * Math.cos(ang)); on[q + 3] = Math.round(127.5 + 127.5 * Math.sin(ang)); on[q + 4] = byte(0.5 + v[3] / 16);
            // Profondeur lissee (champ auxiliaire, B) : plafonnee sur le haut-fond de l'embouchure.
            off[q + 5] = aux[o + 2]!;
            on[q + 5] = Math.min(aux[o + 2]!, byte(v[5] / DEPTH_RANGE));
          }
          this.jonction = { idx, off, on };
        }
      }
      this.aux = new THREE.DataTexture(aux, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
      this.aux.magFilter = THREE.LinearFilter;
      this.aux.minFilter = THREE.LinearFilter;
      this.aux.wrapS = THREE.ClampToEdgeWrapping;
      this.aux.wrapT = THREE.ClampToEdgeWrapping;
      this.aux.needsUpdate = true;
    }
    this.ms = performance.now() - t0;
  }

  /** ESSAI G84 : objets poses dans l'eau (pierres, roseaux, nenuphars : centre et rayon en cases), pour les ronds et
   *  les sillages. Remplace les objets precedents. Sans effet hors essai. */
  stampObjects(objects: readonly { x: number; z: number; r: number }[]): void {
    if (!this.aux) return;
    const { W, H, minX, minZ } = this.grid;
    const data = this.aux.image.data as Uint8Array;
    for (let i = 0; i < W * H; i++) data[i * 4 + 1] = 255;
    const REACH = 2;
    for (const o of objects) {
      const c0 = Math.max(0, Math.floor((o.x - REACH - o.r - minX) * RES)), c1 = Math.min(W - 1, Math.ceil((o.x + REACH + o.r - minX) * RES));
      const r0 = Math.max(0, Math.floor((o.z - REACH - o.r - minZ) * RES)), r1 = Math.min(H - 1, Math.ceil((o.z + REACH + o.r - minZ) * RES));
      for (let r = r0; r <= r1; r++) {
        const pz = minZ + (r + 0.5) / RES;
        for (let c = c0; c <= c1; c++) {
          const px = minX + (c + 0.5) / RES;
          const d = Math.max(0, Math.hypot(px - o.x, pz - o.z) - o.r);
          const v = Math.round(Math.min(1, d / REACH) * 255);
          const k = (r * W + c) * 4 + 1;
          if (v < data[k]!) data[k] = v;
        }
      }
    }
    this.aux.needsUpdate = true;
  }

  /** ESSAI : nombre de texels du panache des jonctions riviere-lac (0 : aucune jonction). */
  get jonctionTexels(): number {
    return this.jonction ? this.jonction.idx.length : 0;
  }

  /** ESSAI : pose (`on`) ou retire le panache des jonctions riviere-lac, a chaud. */
  setEssaiJonction(on: boolean): void {
    const j = this.jonction;
    if (!j || !this.cours || this.jonctionOn === on) return;
    this.jonctionOn = on;
    const src = on ? j.on : j.off;
    const d = this.texture.image.data as Uint8Array, cd = this.cours.image.data as Uint8Array, ad = this.aux ? (this.aux.image.data as Uint8Array) : null;
    for (let n = 0; n < j.idx.length; n++) {
      const i = j.idx[n]! * 4, o = n * 6;
      d[i + 2] = src[o]!; d[i + 3] = src[o + 1]!;
      cd[i] = src[o + 2]!; cd[i + 1] = src[o + 3]!; cd[i + 2] = src[o + 4]!;
      if (ad) ad[i + 2] = src[o + 5]!;
    }
    this.texture.needsUpdate = true;
    this.cours.needsUpdate = true;
    if (this.aux) this.aux.needsUpdate = true;
  }

  /** Pied de la cascade du plateau (null : aucune), dessine par l'eau tant que ce champ est le champ actif. */
  setCascade(pied: CascadePied | null): void {
    this.pied = pied;
    if (activeField === this) appliquerCascade();
  }

  get cascade(): CascadePied | null {
    return this.pied;
  }

  dispose(): void {
    this.texture.dispose();
    this.aux?.dispose();
    this.cours?.dispose();
  }
}

/** Pied d'une cascade : milieu de l'arete, sens de la chute, demi-largeur, portee (cases, de l'arete au point de chute). */
export interface CascadePied { x: number; z: number; dx: number; dz: number; half: number; reach: number }

/** Pied de la cascade du champ actif, recopie dans les uniformes ; eteint sans cascade ou avec l'etat cascadeEcume a 0. */
function appliquerCascade(): void {
  const c = activeField?.cascade ?? null;
  if (c) {
    essaiUniforms.uEssaiCasc.value.set(c.x, c.z, c.dx, c.dz);
    essaiUniforms.uEssaiCasc2.value.set(c.half, c.reach, ESSAI_ETAT.cascadeEcume === 1 ? 1 : 0, 0);
  } else essaiUniforms.uEssaiCasc2.value.z = 0;
}

/** Texture d'ondulations (pavable, 128 x 128) : pente (RG, 0,5 + 0,5 x pente) et hauteur (B) d'un bruit de valeur
 *  periodique a trois octaves. Calculee une fois, deterministe (aucun Math.random). */
function rippleTexture(): THREE.DataTexture {
  const S = 128;
  const h = new Float32Array(S * S);
  const hash = (i: number, salt: number) => {
    let v = Math.imul(i ^ salt, 0x27d4eb2d);
    v = Math.imul(v ^ (v >>> 15), 0x85ebca6b);
    v ^= v >>> 13;
    return ((v >>> 0) % 100000) / 100000;
  };
  for (const [period, amp, salt] of [[8, 0.55, 11], [16, 0.3, 23], [32, 0.15, 37]] as const) {
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const fx = (x / S) * period, fy = (y / S) * period;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = fx - x0, ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const g = (gx: number, gy: number) => hash((((gy % period) + period) % period) * period + (((gx % period) + period) % period), salt);
        const a = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * sx;
        const b = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * sx;
        h[y * S + x]! += (a + (b - a) * sy) * amp;
      }
    }
  }
  let lo = Infinity, hi = -Infinity;
  for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const data = new Uint8Array(S * S * 4);
  const at = (x: number, y: number) => h[((y + S) % S) * S + ((x + S) % S)]!;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) / (hi - lo), dy = (at(x, y + 1) - at(x, y - 1)) / (hi - lo);
      const o = (y * S + x) * 4;
      data[o] = Math.round(THREE.MathUtils.clamp(0.5 + dx * 3.2, 0, 1) * 255);
      data[o + 1] = Math.round(THREE.MathUtils.clamp(0.5 + dy * 3.2, 0, 1) * 255);
      data[o + 2] = Math.round(((h[y * S + x]! - lo) / (hi - lo)) * 255);
      data[o + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const emptyField = new THREE.DataTexture(new Uint8Array([64, 96, 128, 128]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
emptyField.needsUpdate = true;

const v3 = (c: readonly [number, number, number]) => new THREE.Vector3(...c);

/** Uniformes partages par tous les materiaux de l'eau et de la berge humide ; le plateau actif les remplit. */
export const waterUniforms = {
  uWaterField: { value: emptyField as THREE.Texture },
  uWaterRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  uWaterOn: { value: 0 },
  uWaterNormal: { value: null as THREE.Texture | null },
  uWaterBottom: { value: null as THREE.Texture | null },
  uWaterShallow: { value: v3(WATER_PARAMS.shallow) },
  uWaterDeep: { value: v3(WATER_PARAMS.deep) },
  uWaterBottomTint: { value: v3(WATER_PARAMS.bottomTint) },
  uWaterDepth: { value: new THREE.Vector2(WATER_PARAMS.depthFull, WATER_PARAMS.absorb) },
  uWaterWave: { value: new THREE.Vector4(...WATER_PARAMS.wave) },
  uWaterShine: { value: new THREE.Vector4(...WATER_PARAMS.shine) },
  uWaterSky: { value: WATER_PARAMS.sky },
  uWaterWet: { value: new THREE.Vector2(...WATER_PARAMS.wet) },
  uWaterWetTint: { value: v3(WATER_PARAMS.wetTint) },
};

/** Recopie WATER_PARAMS dans les uniformes (panneau d'essai, apres un reglage a chaud). */
export function applyWaterParams(): void {
  const P = WATER_PARAMS, u = waterUniforms;
  u.uWaterShallow.value.set(...P.shallow);
  u.uWaterDeep.value.set(...P.deep);
  u.uWaterBottomTint.value.set(...P.bottomTint);
  u.uWaterDepth.value.set(P.depthFull, P.absorb);
  u.uWaterWave.value.set(...P.wave);
  u.uWaterShine.value.set(...P.shine);
  u.uWaterSky.value = P.sky;
  u.uWaterWet.value.set(...P.wet);
  u.uWaterWetTint.value.set(...P.wetTint);
}

/** Champ de l'eau lu par les materiaux (plateau en cours), ou null (eau a profondeur moyenne, sans berge). */
let activeField: WaterField | null = null;
if (ESSAI_G84) surEssai(() => { activeField?.setEssaiJonction(ESSAI_ETAT.jonction); appliquerCascade(); });

export function setActiveWaterField(field: WaterField | null): void {
  activeField = field;
  if (ESSAI_G84) field?.setEssaiJonction(ESSAI_ETAT.jonction);
  waterUniforms.uWaterField.value = field ? field.texture : emptyField;
  waterUniforms.uWaterOn.value = field ? 1 : 0;
  if (field) waterUniforms.uWaterRect.value.copy(field.rect);
  if (ESSAI_G84) {
    essaiUniforms.uEssaiAux.value = field?.aux ?? ESSAI_AUX_VIDE;
    essaiUniforms.uEssaiCours.value = field?.cours ?? ESSAI_COURS_VIDE;
    appliquerCascade();
    essaiEauActive(field);
    essaiCauseActive(field, field ? field.cellsRef : null);
  }
}

/** Bruit de valeur (hash entier) des shaders de l'eau. */
export const WATER_NOISE_GLSL = `
float waterHash( vec2 p ) {
	uvec2 q = uvec2( ivec2( floor( p ) ) + 32768 );
	uint h = q.x * 0x27d4eb2du ^ ( q.y * 0x165667b1u );
	h ^= h >> 15u; h *= 0x85ebca6bu; h ^= h >> 13u;
	return float( h >> 8u ) * ( 1.0 / 16777216.0 );
}
float waterNoise( vec2 p ) {
	vec2 i = floor( p ), f = p - i;
	vec2 u = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( waterHash( i ), waterHash( i + vec2( 1.0, 0.0 ) ), u.x ), mix( waterHash( i + vec2( 0.0, 1.0 ) ), waterHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}`;

const WATER_HEAD = `
varying vec2 vWaterXZ;
uniform sampler2D uWaterField;
uniform vec4 uWaterRect;
uniform float uWaterOn;
uniform sampler2D uWaterNormal;
uniform sampler2D uWaterBottom;
uniform float groundTime;
uniform vec3 uWaterShallow;
uniform vec3 uWaterDeep;
uniform vec3 uWaterBottomTint;
uniform vec2 uWaterDepth;
uniform vec4 uWaterWave;
uniform vec4 uWaterShine;
uniform float uWaterSky;
${WATER_NOISE_GLSL}
// Valeurs du fragment, calculees a la couleur et relues par la normale et l'eclairage.
vec2 waterSlope;
float waterGlintMask;
float waterFoam;${ESSAI_G84 ? `
// ---- ESSAI G84 : eau V2 (voir E2_MAP).
uniform float uEssaiEau;
uniform float uEssaiGue;
uniform sampler2D uEssaiAux;
uniform vec4 uEssaiBank;
uniform vec4 uEssaiStyle;
uniform vec4 uEssaiShine;
uniform float uEssaiSky;
uniform vec3 uEssaiShallow;
uniform vec3 uEssaiMid;
uniform vec3 uEssaiDeep;
uniform vec3 uEssaiBankDry;
uniform vec3 uEssaiBankWet;
uniform vec4 uEssaiWaders[ ${ESSAI_SILLAGES} ];
uniform int uEssaiWaderCount;
// ---- SUITE DE G84 : grandes ondulations, ecume animee, reglages (profondeur, petite piece d'eau, diagnostic).
uniform vec4 uEssaiOndes;
uniform vec4 uEssaiEcume;
uniform vec4 uEssaiRegl;
uniform sampler2D uEssaiCours;
// Pied de la cascade (integration G84) : arete et sens de la chute ; demi-largeur, portee, actif.
uniform vec4 uEssaiCasc;
uniform vec4 uEssaiCasc2;
// Bruit de valeur PERIODIQUE en x (periode entiere, en mailles) : motifs poses sur l'abscisse d'une riviere, qui
// boucle tous les ESSAI_COURS_PERIODE cases.
float waterNoiseX( vec2 p, float period ) {
	vec2 i = floor( p ), f = p - i;
	vec2 u = f * f * ( 3.0 - 2.0 * f );
	float x0 = mod( i.x, period ), x1 = mod( i.x + 1.0, period );
	return mix( mix( waterHash( vec2( x0, i.y ) ), waterHash( vec2( x1, i.y ) ), u.x ), mix( waterHash( vec2( x0, i.y + 1.0 ) ), waterHash( vec2( x1, i.y + 1.0 ) ), u.x ), u.y );
}
// Hauteur de la texture d'ondulations, lue sans mipmap et a fraction adoucie : ni facettes a fort agrandissement, ni
// trait a la couture de l'abscisse.
float waterSoftB( vec2 uv ) {
	vec2 x = uv * 128.0 - 0.5;
	vec2 i = floor( x ), f = x - i;
	f = f * f * ( 3.0 - 2.0 * f );
	return textureLod( uWaterNormal, ( i + f + 0.5 ) / 128.0, 0.0 ).b;
}${ESSAI_SOL_SAMPLER}
// 0 : eau ; 0,5 : dessus de la berge (terre nue) ; 1 : paroi de la berge.
float essaiWall;
vec3 essaiWallN;
// Grandes ondulations (reflets larges) : pente, et formes claires du ciel.
vec2 essaiBig;
float essaiBlob;
// Diagnostic (uEssaiRegl.z) : valeur de la couche montree seule, ou -1.
float essaiCouche;
// Pente des rides FINES seules (les petits eclats ne suivent pas les grandes ondulations : ils scintilleraient).
vec2 essaiFin;
// Ecume du pied de la cascade (0 a 0,95) : posee apres la teinte du materiau de l'eau, pour garder son blanc.
float essaiChute;` : ''}`;

/**
 * ESSAI G84 : EAU V2 (remplace WATER_MAP quand uEssaiEau > 0 ; uEssaiStyle regle « calme » ou « graphique »).
 *  - BERGE EN CREUX : le plan d'eau est vu plus bas que le sol. La camera est orthographique : le decalage au sol
 *    (hauteur / tangente de l'inclinaison, dans le sens du regard) est exact pour tous les pixels. La rive d'en face
 *    montre sa PAROI de terre (sombre et mouillee vers l'eau), la rive proche cache le bord de l'eau ; un lisere de
 *    terre nue, de largeur irreguliere, borde l'ouverture. La hauteur tombe a zero vers un gue (acces en pente douce :
 *    les unites y marchent au niveau de l'eau).
 *  - VOLUME : haut-fond large (fond visible, deforme par les ondulations, filets de lumiere), puis couleur moyenne,
 *    puis profonde ; profondeur LISSEE (champ auxiliaire).
 *  - MOUVEMENT, tout en espace MONDE (stable quand la camera bouge ou zoome) : grandes formes claires qui derivent,
 *    arcs de rides sur les lacs, trainees du courant, vagues qui arrivent a la rive, remous et seuil des gues, ronds
 *    et sillages autour des objets poses dans l'eau et des unites qui y marchent.
 */
const E2_MAP = `
		float e2T = groundTime;
		vec2 e2P0 = vWaterXZ;
		vec2 e2Uv0 = ( e2P0 - uWaterRect.xy ) * uWaterRect.zw;
		float e2S0 = ( texture2D( uWaterField, e2Uv0 ).r - 0.5 ) * ${(2 * SHORE_RANGE).toFixed(1)};
		vec4 e2A0 = texture2D( uEssaiAux, e2Uv0 );
		float e2Ford0 = e2A0.r * 8.0;
		// SUITE : autour d'une PETITE piece d'eau (champ auxiliaire, A : 1 = grande), berge moins haute, bord moins en retrait.
		float e2Petit = mix( 1.0, e2A0.a, uEssaiRegl.y );
		vec3 e2Fwd = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		vec2 e2Par = e2Fwd.xz / max( - e2Fwd.y, 0.3 );
		float e2H = uEssaiBank.x * smoothstep( 0.5, 2.8, e2Ford0 ) * mix( 0.3, 1.0, e2Petit );
		vec2 e2P = e2P0 + e2Par * e2H;
		vec2 e2Uv = ( e2P - uWaterRect.xy ) * uWaterRect.zw;
		vec4 e2F = texture2D( uWaterField, e2Uv );
		vec3 e2A = texture2D( uEssaiAux, e2Uv ).rgb;
		float e2S = ( e2F.r - 0.5 ) * ${(2 * SHORE_RANGE).toFixed(1)};
		// Bord de l'ouverture : en retrait de la rive du champ, largeur irreguliere.
		float e2E0 = uEssaiBank.y * ( 0.55 + 0.9 * waterNoise( e2P0 * 1.15 ) ) * mix( 0.45, 1.0, e2Petit );
		float e2E = uEssaiBank.y * ( 0.55 + 0.9 * waterNoise( e2P * 1.15 ) ) * mix( 0.45, 1.0, e2Petit );
		essaiWall = 0.0;
		essaiWallN = vec3( 0.0, 1.0, 0.0 );
		essaiBig = vec2( 0.0 );
		essaiBlob = 0.0;
		essaiCouche = -1.0;
		essaiFin = vec2( 0.0 );
		essaiChute = 0.0;
		waterSlope = vec2( 0.0 );
		waterFoam = 0.0;
		waterGlintMask = 0.0;
		vec3 e2Col;
		if ( e2S0 < e2E0 ) {
			// Dessus de la berge : terre nue entre l'herbe et l'eau, plus sombre et humide vers le bord.
			essaiWall = 0.5;
			float e2K = smoothstep( e2E0 - 0.14, e2E0, e2S0 );
			e2Col = essaiSol( e2P0, 2.0 ) * mix( vec3( 2.2, 2.0, 1.8 ), vec3( 1.1 ), 0.35 + 0.65 * e2K );
		} else if ( e2S < e2E ) {
			// Paroi de la berge d'en face.
			essaiWall = 1.0;
			float e2Wa = e2S0 - e2E0, e2Wb = e2E - e2S;
			float e2Wt = e2Wa / max( e2Wa + e2Wb, 1e-3 );
			e2Col = essaiSol( vec2( dot( e2P0, vec2( e2Par.y, - e2Par.x ) ), e2Wt * 0.7 ), 2.0 ) * mix( vec3( 1.7, 1.55, 1.4 ), vec3( 0.85 ), smoothstep( 0.2, 0.95, e2Wt ) );
			e2Col *= mix( 0.6, 1.0, smoothstep( 0.0, 0.2, e2Wt ) );
			essaiWallN = normalize( vec3( - e2Par.x, 0.45, - e2Par.y ) );
		} else {
			vec2 e2Flow = ( e2F.ba - 0.5 ) * 2.0;
			float e2Speed = length( e2Flow );
			float e2Lake = 1.0 - smoothstep( 0.03, 0.22, e2Speed );
			// Distance au bord de l'eau vu ; profondeur (rive : depuis le bord vu ; gue : depuis le gue). SUITE :
			// uEssaiRegl.x regle la distance jusqu'au bleu profond (1 : celle de G84).
			float e2Sw = e2S - e2E;
			float e2D = max( min( e2A.b * ${DEPTH_RANGE.toFixed(1)}, e2Sw ), 0.0 ) * ( 1.0 + 0.7 * ( 1.0 - e2Lake ) ) * uEssaiRegl.x;
			float e2FordK = uEssaiGue * ( 1.0 - smoothstep( 0.3, 1.2, e2A.r * 8.0 ) );
			// SUITE, ecume animee (uEssaiEcume.x) : tout ce qui est emporte par le courant l'est en DEUX PHASES decalees
			// d'une demi-periode, a poids triangulaires : les formes naissent, derivent puis se dissipent, et aucun
			// decalage ne croit avec le temps de jeu (les trainees de G84 lisaient « temps x vitesse locale » : elles se
			// cisaillaient de plus en plus la ou la vitesse varie).
			float e2Anim = uEssaiEcume.x;
			float e2Ph0 = fract( e2T * 0.22 );
			float e2Ph1 = fract( e2T * 0.22 + 0.5 );
			float e2W1 = abs( 1.0 - 2.0 * e2Ph0 );
			// PASSE « RIVIERES, RELIEF ET PIEUX » (uEssaiEcume.y, etat courant) : SENS COMMUN. Sur une riviere, tout ce
			// qui bouge descend le courant, sur toute la largeur : poids e2Riv = 1 des le lit (meme pres des berges, ou la
			// vitesse tombe a 0,45 fois celle du milieu), qui ne s'eteint que dans les panaches vers les lacs. Les formes
			// du ciel, les filets de lumiere du fond, les rides fines, le bouillon des gues et les plaques des remous ne
			// derivent plus dans une direction fixe du monde (a contre-courant sur la moitie des rivieres) : ils sont
			// transportes par le courant local (deux phases), qui tourne avec les meandres. Lacs : inchanges (e2Riv nul).
			// Mesure (sens du deplacement de chaque bloc d'eau d'une image a l'autre) : avec le transport en DEUX PHASES de
			// la suite (chaque motif descend, s'efface, et son jumeau reparait plus en amont), pres de 4 blocs mobiles sur 10
			// semblent remonter. En sens commun, tout ce qui bouge sur une riviere est donc transporte EN CONTINU dans les
			// coordonnees de cours (abscisse le long du lit, ecart au milieu), a vitesse constante : rien ne revient en
			// arriere, rien ne se cisaille, et la direction suit exactement les meandres. Periodes : celle des coordonnees
			// de cours (${ESSAI_COURS_PERIODE} cases) est un multiple entier de chaque echelle (aucune couture).
			float e2Riv = uEssaiEcume.y * smoothstep( 0.03, 0.09, e2Speed );
			float e2Vs = uWaterWave.z * 1.75;
			float e2Vf = uWaterWave.z * 1.1;
			float e2Vb = uWaterWave.z * 0.75;
			// Ondulations fines (celles de G83) : nappes calmes, nappe transportee par le courant.
			vec2 e2C1 = texture2D( uWaterNormal, e2P / 2.6 + vec2( 0.021, 0.013 ) * e2T * uWaterWave.y ).rg - 0.5;
			vec2 e2C2 = texture2D( uWaterNormal, mat2( 0.8, 0.6, -0.6, 0.8 ) * e2P / 1.45 - vec2( 0.017, -0.024 ) * e2T * uWaterWave.y ).rg - 0.5;
			waterSlope = e2C1 * 0.6 + e2C2 * 0.4;
			float e2Streak = 0.0;
			float e2Kf = 0.0;
			float e2Adv = 0.0;
			vec2 e2N = vec2( 1.0, 0.0 );
			vec2 e2Q = e2P;
			// SUITE : COORDONNEES DE COURS (x : abscisse le long du lit, cases, modulo ${ESSAI_COURS_PERIODE} ; y : ecart au
			// milieu du lit). Les trainees de G84 lisaient « position . direction locale » : la moindre variation de la
			// direction, multipliee par la distance a l'origine du monde, y dessinait des traits droits et des polygones.
			vec2 e2Rq = e2P;
			if ( e2Speed > 0.03 ) {
				vec3 e2Rv = texture2D( uEssaiCours, e2Uv ).rgb;
				e2Rq = vec2( atan( e2Rv.g - 0.5, e2Rv.r - 0.5 ) * ${(ESSAI_COURS_PERIODE / (2 * Math.PI)).toFixed(4)}, ( e2Rv.b - 0.5 ) * 16.0 );
				vec2 e2Dir = e2Flow * uWaterWave.z;
				vec4 e2F0 = texture2D( uWaterNormal, e2P / 1.9 - e2Dir * e2Ph0 * 4.5 );
				vec4 e2F1 = texture2D( uWaterNormal, e2P / 1.9 - e2Dir * e2Ph1 * 4.5 + vec2( 0.37, 0.61 ) );
				e2Kf = smoothstep( 0.03, 0.35, e2Speed );
				// Sens commun : plus aucune ride fine des lacs (derive fixe) pres des berges d'une riviere.
				waterSlope = mix( waterSlope, ( mix( e2F0, e2F1, e2W1 ).rg - 0.5 ) * 1.25, max( e2Kf, e2Riv ) );
				// Repere du courant : abscisse le long du flux, ordonnee en travers.
				e2N = e2Flow / e2Speed;
				e2Q = vec2( dot( e2P, e2N ), dot( e2P, vec2( - e2N.y, e2N.x ) ) );
				if ( e2Riv > 0.0 ) {
					// SENS COMMUN : rides fines transportees en continu le long du lit (deux nappes, deux vitesses), pentes
					// tournees du repere du lit vers le monde.
					vec2 e2Ka = texture2D( uWaterNormal, vec2( e2Rq.x - e2T * e2Vf, e2Rq.y ) / 2.0 ).rg - 0.5;
					vec2 e2Kb = texture2D( uWaterNormal, vec2( e2Rq.x - e2T * e2Vf * 1.35, e2Rq.y + 0.37 ) / 1.2 + vec2( 0.0, 0.29 ) ).rg - 0.5;
					vec2 e2Kr = e2Ka * 0.6 + e2Kb * 0.4;
					waterSlope = mix( waterSlope, ( e2N * e2Kr.x + vec2( - e2N.y, e2N.x ) * e2Kr.y ) * 1.25, e2Riv );
				}
				// Cases parcourues pendant une phase (meme vitesse apparente que les trainees de G84).
				e2Adv = e2Speed * uWaterWave.z * 7.8;
				if ( e2Anim < 0.5 ) {
					// G84 : deux nappes etirees le long du courant, qui descendent avec lui.
					// Longues et rares (au zoom habituel une riviere fait 60 a 70 pixels de haut : du grain y scintille).
					float e2H1 = texture2D( uWaterNormal, vec2( e2Q.x / 38.0 - e2T * e2Speed * uWaterWave.z * 0.045, e2Q.y / 1.7 ) ).b;
					float e2H2 = texture2D( uWaterNormal, vec2( e2Q.x / 23.0 - e2T * e2Speed * uWaterWave.z * 0.07 + 0.4, e2Q.y / 1.05 + 0.3 ) ).b;
					float e2Lo = mix( 0.66, 0.72, uEssaiStyle.y ), e2Wd = mix( 0.2, 0.03, uEssaiStyle.y );
					e2Streak = ( smoothstep( e2Lo, e2Lo + e2Wd, e2H1 ) * 0.7 + smoothstep( e2Lo + 0.03, e2Lo + 0.03 + e2Wd, e2H2 ) * 0.5 ) * e2Kf;
				} else {
					// SUITE : filets de courant poses sur les coordonnees de cours : longs de quelques cases, fins, ils suivent
					// les meandres ; transportes en deux phases : chacun apparait, file et s'efface.
					float e2Sa = waterNoiseX( vec2( ( e2Rq.x - e2Adv * e2Ph0 ) / 3.0, e2Rq.y / 0.17 + 1.7 ), 16.0 );
					float e2Sb = waterNoiseX( vec2( ( e2Rq.x - e2Adv * e2Ph1 ) / 3.0 + 5.3, e2Rq.y / 0.17 + 9.1 ), 16.0 );
					float e2Lo = mix( 0.79, 0.84, uEssaiStyle.y ), e2Wd = mix( 0.15, 0.03, uEssaiStyle.y );
					e2Streak = ( smoothstep( e2Lo, e2Lo + e2Wd, e2Sa ) * ( 1.0 - e2W1 ) + smoothstep( e2Lo, e2Lo + e2Wd, e2Sb ) * e2W1 ) * e2Kf * 0.85;
					if ( e2Riv > 0.0 ) {
						// SENS COMMUN : filets transportes en continu ; ils naissent et s'effacent en traversant des plaques
						// qui descendent plus lentement (rien ne remonte).
						float e2Sc = waterNoiseX( vec2( ( e2Rq.x - e2T * e2Vs ) / 3.0, e2Rq.y / 0.17 + 1.7 ), 16.0 );
						float e2Pc = smoothstep( 0.3, 0.7, waterNoiseX( vec2( ( e2Rq.x - e2T * e2Vs * 0.55 ) / 8.0, e2Rq.y / 1.6 + 4.0 ), 6.0 ) );
						e2Streak = mix( e2Streak, smoothstep( e2Lo, e2Lo + e2Wd, e2Sc ) * ( 0.3 + 0.7 * e2Pc ) * e2Kf * 0.85, e2Riv );
					}
				}
			}
			// Grandes ondulations : pente (reflets larges de chaque lumiere) et formes claires du ciel qui derivent.
			// SUITE (ecume animee) : ces formes derivent quatre fois plus vite (0,35 case par seconde : en G84, 0,09, elles
			// paraissaient posees sur l'eau).
			float e2Bt = e2T * mix( 1.0, 4.0, e2Anim );
			vec3 e2B1 = texture2D( uWaterNormal, e2P / 21.0 + vec2( 0.0042, 0.0026 ) * e2Bt ).rgb;
			vec3 e2B2 = texture2D( uWaterNormal, mat2( 0.8, 0.6, -0.6, 0.8 ) * e2P / 12.5 - vec2( 0.0035, -0.005 ) * e2Bt ).rgb;
			if ( e2Riv > 0.0 ) {
				// SENS COMMUN : formes du ciel emportees en continu le long du lit, au lieu de deriver vers le nord-est ;
				// pentes tournees du repere du lit vers le monde.
				vec3 e2R1 = texture2D( uWaterNormal, vec2( e2Rq.x - e2T * e2Vb, e2Rq.y ) / 24.0 ).rgb;
				vec3 e2R2 = texture2D( uWaterNormal, vec2( e2Rq.x - e2T * e2Vb * 1.3, e2Rq.y + 3.1 ) / 12.0 + vec2( 0.0, 0.41 ) ).rgb;
				vec2 e2Np = vec2( - e2N.y, e2N.x );
				e2R1.rg = 0.5 + e2N * ( e2R1.r - 0.5 ) + e2Np * ( e2R1.g - 0.5 );
				e2R2.rg = 0.5 + e2N * ( e2R2.r - 0.5 ) + e2Np * ( e2R2.g - 0.5 );
				e2B1 = mix( e2B1, e2R1, e2Riv );
				e2B2 = mix( e2B2, e2R2, e2Riv );
			}
			essaiBig = ( e2B1.rg - 0.5 ) * 0.65 + ( e2B2.rg - 0.5 ) * 0.35;
			essaiBlob = smoothstep( 0.5, 0.72, e2B1.b * 0.6 + e2B2.b * 0.4 );
			// SUITE, GRANDES ONDULATIONS QUI SE PROPAGENT (uEssaiOndes.x : amplitude ; 0 : rien, G84). Echelle choisie
			// pour la camera de jeu : une a deux cases d'une crete a l'autre (les rides fines font un quart de case).
			//  - lac : houle de vent, un train principal de rides qui avance et un train secondaire plus court ; cretes
			//    courbees par un bruit lent ; plaques de vent (zones ridees, zones calmes) qui derivent ; calmee vers la
			//    rive (les vagues de rive de G84 y prennent le relais) ;
			//  - riviere : fronts de rides en travers du lit, qui descendent le courant.
			float e3A = uEssaiOndes.x;
			float e3H = 0.5;
			vec2 e3S = vec2( 0.0 );
			float e3Crest = 0.0;
			essaiFin = waterSlope;
			if ( e3A > 0.0 ) {
				float e3Warp = ( waterNoise( e2P * 0.13 + vec2( e2T * 0.012, 0.0 ) ) - 0.5 ) * 9.0 + ( waterNoise( e2P * 0.47 + 5.0 ) - 0.5 ) * 2.2;
				// Train principal dans l'axe du soleil (ses faces prennent la lumiere), train secondaire a 25 degres.
				vec2 e3D1 = vec2( 0.74, -0.67 ), e3D2 = vec2( 0.93, -0.36 );
				float e3P1 = dot( e2P, e3D1 ) * 3.3 - e2T * 1.25 + e3Warp;
				float e3P2 = dot( e2P, e3D2 ) * 6.1 - e2T * 2.2 - e3Warp * 0.5 + 1.7;
				float e3Calm = smoothstep( 0.1, 1.1, e2Sw );
				float e3Gn = smoothstep( 0.3, 0.7, waterNoise( e2P * 0.075 + vec2( e2T * 0.02, e2T * 0.012 ) + 31.0 ) );
				float e3Gust = ( 0.45 + 0.55 * e3Gn ) * e3Calm;
				float e3Hl = 0.5 + ( 0.38 * sin( e3P1 ) + 0.12 * sin( e3P2 ) ) * e3Gust;
				vec2 e3Sl = ( 0.38 * cos( e3P1 ) * 3.3 * e3D1 + 0.12 * cos( e3P2 ) * 6.1 * e3D2 ) * e3Gust;
				// Ligne de crete du train principal : fine, rompue en arcs de quelques cases (bruit etire le long de la crete).
				float e3Arc = smoothstep( 0.43, 0.66, waterNoise( vec2( dot( e2P, vec2( - e3D1.y, e3D1.x ) ) * 0.2, dot( e2P, e3D1 ) * 0.55 - e2T * 0.2 ) + 7.0 ) );
				// Les lignes de crete se groupent dans les plaques de vent ; entre elles, l'eau garde ses ondulations sans trait.
				float e3Cl = smoothstep( 0.74, 0.96, sin( e3P1 ) ) * e3Gust * e3Arc * 1.5 * ( 0.15 + 0.85 * e3Gn );
				if ( uEssaiOndes.z > 0.5 ) {
					// PASSE « EAU » (2026-11-26), CLAPOTIS SANS DIRECTION DOMINANTE (demande d'Antoine : les deux trains
					// ci-dessus, de directions voisines, dessinaient de grandes bandes paralleles a travers tout le bassin).
					// Quatre trains courts de directions reparties sur le tour, de longueurs d'onde differentes (1,4 a 2,7
					// cases), deformes par deux bruits lents ; chacun domine par plaques, a tour de role. Ils s'ajoutent en
					// bosses et en creux irreguliers qui glissent lentement : ni bande, ni ligne de crete.
					float e3W2 = ( waterNoise( e2P * 0.19 + vec2( - e2T * 0.01, e2T * 0.013 ) + 17.0 ) - 0.5 ) * 8.0;
					vec2 e3Da = vec2( 0.96, 0.28 ), e3Db = vec2( -0.34, 0.94 ), e3Dc = vec2( -0.77, -0.64 ), e3Dd = vec2( 0.56, -0.83 );
					float e3Pa = dot( e2P, e3Da ) * 2.9 - e2T * 0.75 + e3Warp;
					float e3Pb = dot( e2P, e3Db ) * 3.6 - e2T * 0.9 - e3Warp * 0.7 + 1.3;
					float e3Pc = dot( e2P, e3Dc ) * 2.3 - e2T * 0.6 + e3W2;
					float e3Pd = dot( e2P, e3Dd ) * 4.4 - e2T * 1.05 - e3W2 * 0.6 + 4.1;
					vec4 e3G = vec4( waterNoise( e2P * 0.11 + vec2( e2T * 0.013, 0.0 ) + 41.0 ), waterNoise( e2P * 0.13 - vec2( 0.0, e2T * 0.011 ) + 47.0 ), waterNoise( e2P * 0.09 + vec2( - e2T * 0.009, e2T * 0.007 ) + 53.0 ), waterNoise( e2P * 0.15 + 59.0 ) );
					e3G = 0.35 + 0.65 * smoothstep( 0.25, 0.75, e3G );
					float e3K = uEssaiOndes.w * e3Calm;
					e3Hl = 0.5 + ( 0.19 * sin( e3Pa ) * e3G.x + 0.16 * sin( e3Pb ) * e3G.y + 0.2 * sin( e3Pc ) * e3G.z + 0.1 * sin( e3Pd ) * e3G.w ) * e3K;
					e3Sl = ( 0.19 * cos( e3Pa ) * 2.9 * e3G.x * e3Da + 0.16 * cos( e3Pb ) * 3.6 * e3G.y * e3Db + 0.2 * cos( e3Pc ) * 2.3 * e3G.z * e3Dc + 0.1 * cos( e3Pd ) * 4.4 * e3G.w * e3Dd ) * e3K;
					e3Cl = 0.0;
				}
				float e3Hr = 0.5;
				vec2 e3Sr = vec2( 0.0 );
				float e3Cr = 0.0;
				if ( e2Speed > 0.03 ) {
					// Fronts de rides en travers du lit, bombes vers l'aval au milieu (l'eau y va plus vite) ; ils descendent
					// le long de l'abscisse a vitesse constante (aucun cisaillement, aucune couture : nombre entier de
					// longueurs d'onde par periode), rompus par plaques qui descendent a mi-vitesse.
					float e3V = uWaterWave.z * 1.2;
					float e3Wp = ( waterNoiseX( vec2( e2Rq.x / 4.0 - e2T * e3V * 0.1, e2Rq.y / 1.4 + 3.0 ), 12.0 ) - 0.5 ) * 4.6;
					float e3F = ( e2Rq.x - e2T * e3V + e2Rq.y * e2Rq.y * 0.5 ) * ${((2 * Math.PI * 28) / ESSAI_COURS_PERIODE).toFixed(4)} + e3Wp;
					float e3Pl = smoothstep( 0.3, 0.7, waterNoiseX( vec2( ( e2Rq.x - e2T * e3V * 0.5 ) / 6.0, e2Rq.y / 2.2 + 9.0 ), 8.0 ) );
					float e3Am = ( 0.18 + 0.82 * e3Pl ) * e2Kf;
					e3Hr = 0.5 + 0.5 * sin( e3F ) * e3Am;
					e3Sr = e2N * ( 0.5 * cos( e3F ) * ${((2 * Math.PI * 28) / ESSAI_COURS_PERIODE).toFixed(4)} * e3Am * 0.55 );
					// Cretes par groupes (deux a quatre fronts, puis une eau plus calme), chacune sur une partie de la largeur.
					float e3Wd = smoothstep( 0.28, 0.6, waterNoiseX( vec2( ( e2Rq.x - e2T * e3V ) / 1.6, e2Rq.y / 1.2 + 4.0 ), 30.0 ) );
					e3Cr = smoothstep( 0.8, 0.97, sin( e3F ) ) * smoothstep( 0.35, 0.75, e3Pl ) * e3Wd * e2Kf;
				}
				// Sens commun : pas de clapotis des lacs (trains de directions fixes) sur une riviere, meme lente.
				float e3Lk = e2Lake * ( 1.0 - e2Riv );
				e3H = mix( e3Hr, e3Hl, e3Lk );
				e3S = mix( e3Sr, e3Sl, e3Lk );
				e3Crest = mix( e3Cr, e3Cl, e3Lk ) * smoothstep( 0.15, 0.7, e2Sw );
				waterSlope += e3S * 0.34 * e3A;
				// Les reflets larges et les formes du ciel suivent les rides (ils avancent avec elles).
				essaiBig = mix( essaiBig, e3S * 0.14, min( e3A, 1.0 ) * 0.6 );
				essaiBlob = mix( essaiBlob, smoothstep( 0.56, 0.86, e3H ), min( e3A, 1.0 ) * 0.75 );
			}
			// Couleur selon la profondeur ; « graphique » : aplats (marches de 0,85 case, bord net).
			float e2Dq = e2D;
			if ( uEssaiStyle.x > 0.5 ) {
				float e2St = e2Dq / 0.85;
				e2Dq = ( floor( e2St ) + smoothstep( 0.42, 0.58, fract( e2St ) ) ) * 0.85;
			}
			vec3 e2Body = mix( uEssaiShallow, uEssaiMid, smoothstep( 0.15, 1.3, e2Dq ) );
			e2Body = mix( e2Body, uEssaiDeep, smoothstep( 1.2, 3.2, e2Dq ) );
			// Fond visible sur le haut-fond et le gue : deforme par les ondulations, filets de lumiere.
			float e2Vis = clamp( max( exp( - e2Dq * 1.2 ) * 0.86, e2FordK * 0.92 ), 0.0, 1.0 );
			vec3 e2Bed = texture2D( uWaterBottom, e2P / 2.0 + waterSlope * 0.2 + essaiBig * 0.3 ).rgb * uWaterBottomTint;
			// Galets : en plein sur le gue, epars sur les hauts-fonds des rivieres.
			float e2Peb = max( e2FordK, 0.4 * ( 1.0 - e2Lake ) * exp( - e2Dq * 1.6 ) );
			if ( e2Peb > 0.01 ) e2Bed = mix( e2Bed, essaiSol( e2P + waterSlope * 0.25, 4.0 ) * vec3( 1.25, 1.2, 1.08 ), e2Peb );
			// Filets de lumiere. SUITE (ecume animee) : ils dansent (cinq fois plus vite, deformes par les ondulations)
			// et s'attenuent sur le gue, ou G84 les laissait presque immobiles (0,05 case par seconde).
			float e2CaV = mix( 1.0, 5.0, e2Anim );
			vec2 e2CaP = e2P + waterSlope * ( 0.35 * e2Anim );
			float e2Ca = texture2D( uWaterNormal, e2CaP / 4.3 + vec2( 0.011, 0.007 ) * e2T * e2CaV ).b;
			float e2Cb = texture2D( uWaterNormal, mat2( 0.8, 0.6, -0.6, 0.8 ) * e2CaP / 3.3 - vec2( 0.009, -0.012 ) * e2T * e2CaV ).b;
			if ( e2Riv > 0.0 ) {
				// SENS COMMUN : filets de lumiere du fond emportes en continu le long du lit, deux nappes a des vitesses un
				// peu differentes (le motif se transforme en descendant, au lieu de danser vers le nord-est).
				float e2Ra0 = texture2D( uWaterNormal, vec2( e2Rq.x - e2T * e2Vs * 0.8, e2Rq.y ) / 4.0 ).b;
				float e2Rb0 = texture2D( uWaterNormal, vec2( e2Rq.x - e2T * e2Vs * 1.05, e2Rq.y + 1.3 ) / 3.0 + vec2( 0.0, 0.17 ) ).b;
				e2Ca = mix( e2Ca, e2Ra0, e2Riv );
				e2Cb = mix( e2Cb, e2Rb0, e2Riv );
			}
			float e2Caust = ( 1.0 - smoothstep( 0.0, 0.07, abs( e2Ca - e2Cb ) ) ) * uEssaiStyle.w * mix( 1.0, 0.8 - 0.35 * e2FordK, e2Anim );
			vec3 e2Wc = mix( e2Body, e2Bed * mix( vec3( 1.0 ), uEssaiShallow * 2.5, 0.5 - 0.28 * e2FordK ) * ( 1.0 + e2Caust * 0.6 ), e2Vis );
			// SUITE : les rides modulent la couleur (creux plus sombres, hauts plus clairs) et portent leur ligne de crete.
			e2Wc *= 1.0 + ( e3H - 0.5 ) * 0.42 * e3A;
			e2Wc += ( uEssaiShallow * 0.24 + vec3( 0.008, 0.018, 0.022 ) ) * ( e3Crest * uEssaiOndes.y * ( 1.0 - 0.6 * e2Vis ) );
			// Lacs : arcs de rides (courbes de niveau d'une houle moyenne), par plaques.
			float e2Hm = texture2D( uWaterNormal, e2P / 7.5 + vec2( 0.009, 0.005 ) * e2T ).b;
			float e2Patch = smoothstep( 0.52, 0.7, texture2D( uWaterNormal, e2P / 33.0 - vec2( 0.0015, 0.001 ) * e2T ).b );
			float e2Aw = mix( 0.045, 0.02, uEssaiStyle.y );
			float e2Arc = ( 1.0 - smoothstep( e2Aw * 0.4, e2Aw, abs( e2Hm - 0.5 ) ) ) * e2Patch * e2Lake * smoothstep( 0.5, 1.4, e2Sw );
			// SUITE : les grandes ondulations remplacent ces arcs presque immobiles (ils derivent a 0,07 case par seconde).
			e2Arc *= 1.0 - min( e3A, 1.0 );
			// Rive : lisere qui respire ; sur les lacs, vagues qui arrivent (un a deux traits qui avancent et s'effacent).
			// Sens commun : le bruit du liseré ne derive plus en diagonale le long d'une berge de riviere (il respire sur place).
			float e2Nz = waterNoise( e2P * 2.1 + e2T * 0.12 * ( 1.0 - e2Riv ) );
			float e2Lap = 1.0 - smoothstep( 0.02, 0.07 + 0.09 * e2Nz, e2Sw );
			e2Lap *= 0.6 + 0.4 * sin( e2T * 1.3 + waterNoise( e2P * 0.6 ) * 6.2832 );
			float e2Wph = fract( e2Sw * 1.35 + e2T * 0.2 + waterNoise( e2P * 0.35 ) * 1.7 );
			float e2Wav = smoothstep( 0.0, 0.08, e2Wph ) * ( 1.0 - smoothstep( 0.1, 0.1 + mix( 0.3, 0.1, uEssaiStyle.y ), e2Wph ) );
			e2Wav *= e2Lake * ( 1.0 - smoothstep( 0.2, 1.25, e2Sw ) ) * smoothstep( 0.03, 0.18, e2Sw ) * ( 0.5 + 0.5 * e2Nz );
			// Gue : remous sur le haut-fond.
			float e2Riffle = 0.0;
			if ( e2FordK > 0.01 ) {
				if ( e2Anim < 0.5 ) {
					float e2Bo = smoothstep( 0.58, 0.8, texture2D( uWaterNormal, e2P / 0.95 + vec2( 0.05, -0.04 ) * e2T - e2Flow * e2T * 0.25 ).b );
					e2Riffle = ( e2Streak * 0.9 + e2Bo * 0.55 ) * e2FordK;
				} else {
					// SUITE : remous emportes par le courant (deux phases) : l'ecume se forme sur le haut-fond, traverse le
					// gue et se dissipe, par plaques qui se deplacent ; sans courant (lac, eau peinte) : bouillon lent sur place.
					float e2Ra = waterNoiseX( vec2( ( e2Rq.x - e2Adv * 0.55 * e2Ph0 ) / 0.5, e2Rq.y / 0.3 + 11.0 ), 96.0 );
					float e2Rb = waterNoiseX( vec2( ( e2Rq.x - e2Adv * 0.55 * e2Ph1 ) / 0.5 + 4.3, e2Rq.y / 0.3 + 8.1 ), 96.0 );
					float e2Bo = smoothstep( 0.62, 0.8, e2Ra ) * ( 1.0 - e2W1 ) + smoothstep( 0.62, 0.8, e2Rb ) * e2W1;
					// SENS COMMUN : remous du gue transportes en continu.
					if ( e2Riv > 0.0 ) e2Bo = mix( e2Bo, smoothstep( 0.62, 0.8, waterNoiseX( vec2( ( e2Rq.x - e2T * e2Vs * 0.55 ) / 0.5, e2Rq.y / 0.3 + 11.0 ), 96.0 ) ), e2Riv );
					float e2Still = smoothstep( 0.66, 0.84, waterNoise( e2P * 2.6 + vec2( e2T * 0.35, - e2T * 0.28 ) ) );
					// Sens commun : plaques des remous immobiles sur une riviere (elles derivaient vers l'est).
					float e2Pl = smoothstep( 0.32, 0.68, waterNoise( e2P * 0.6 + vec2( e2T * 0.06, - e2T * 0.04 ) * ( 1.0 - e2Riv ) + 23.0 ) );
					e2Riffle = ( e2Streak * 0.6 + mix( e2Still, e2Bo, max( e2Kf, e2Riv ) ) * ( 0.2 + 0.5 * e2Pl ) ) * e2FordK;
				}
			}
			// Objets poses dans l'eau (champ auxiliaire) : ronds calmes sur les lacs, sillage dans le courant.
			float e2Obj = e2A.g * 2.0;
			float e2Ring = smoothstep( 0.6, 0.95, sin( e2Obj * 15.0 - e2T * 2.0 ) ) * ( 1.0 - smoothstep( 0.12, 1.0, e2Obj ) ) * smoothstep( 0.1, 0.22, e2Obj ) * e2Lake;
			float e2Wake = 0.0;
			if ( e2Speed > 0.03 ) {
				if ( e2Anim < 0.5 ) {
					float e2U1 = texture2D( uEssaiAux, ( e2P - e2N * 0.5 - uWaterRect.xy ) * uWaterRect.zw ).g * 2.0;
					float e2U2 = texture2D( uEssaiAux, ( e2P - e2N * 1.05 - uWaterRect.xy ) * uWaterRect.zw ).g * 2.0;
					e2Wake = ( ( 1.0 - smoothstep( 0.08, 0.36, e2U1 ) ) * 0.8 + ( 1.0 - smoothstep( 0.08, 0.46, e2U2 ) ) * 0.45 ) * ( 0.55 + 0.45 * e2Streak );
					e2Wake += ( 1.0 - smoothstep( 0.1, 0.24, e2Obj ) ) * 0.5;
				} else {
					// SUITE, SILLAGE VIVANT. G84 dessinait une forme FIXE derriere chaque pierre (terme constant, plus deux
					// copies decalees modulees a 45 % seulement). Ici : l'obstacle est cherche a quatre distances en amont
					// (zone d'influence qui s'elargit et faiblit vers l'aval) ; dans cette zone, des flocons d'ecume
					// transportes par le courant (deux phases) naissent au ras de la pierre, serpentent, puis se dissipent
					// (seuil qui monte avec l'eloignement).
					float e2U1 = texture2D( uEssaiAux, ( e2P - e2N * 0.35 - uWaterRect.xy ) * uWaterRect.zw ).g * 2.0;
					float e2U2 = texture2D( uEssaiAux, ( e2P - e2N * 0.85 - uWaterRect.xy ) * uWaterRect.zw ).g * 2.0;
					float e2U3 = texture2D( uEssaiAux, ( e2P - e2N * 1.5 - uWaterRect.xy ) * uWaterRect.zw ).g * 2.0;
					float e2U4 = texture2D( uEssaiAux, ( e2P - e2N * 2.3 - uWaterRect.xy ) * uWaterRect.zw ).g * 2.0;
					float e2Zone = max( max( 1.0 - smoothstep( 0.05, 0.3, e2U1 ), ( 1.0 - smoothstep( 0.05, 0.4, e2U2 ) ) * 0.8 ), max( ( 1.0 - smoothstep( 0.05, 0.5, e2U3 ) ) * 0.55, ( 1.0 - smoothstep( 0.05, 0.62, e2U4 ) ) * 0.3 ) );
					if ( e2Zone > 0.01 ) {
						float e2Wob = sin( e2Rq.x * ${((2 * Math.PI * 18) / ESSAI_COURS_PERIODE).toFixed(4)} - e2T * 2.1 ) * 0.13 * ( 1.0 - e2Zone );
						float e2Fa = waterNoiseX( vec2( ( e2Rq.x - e2Adv * 0.6 * e2Ph0 ) / 0.4, ( e2Rq.y + e2Wob ) / 0.19 + 3.0 ), 120.0 );
						float e2Fb = waterNoiseX( vec2( ( e2Rq.x - e2Adv * 0.6 * e2Ph1 ) / 0.4 + 7.7, ( e2Rq.y + e2Wob ) / 0.19 + 2.1 ), 120.0 );
						float e2Th = mix( 0.8, 0.42, e2Zone );
						e2Wake = ( smoothstep( e2Th, e2Th + 0.13, e2Fa ) * ( 1.0 - e2W1 ) + smoothstep( e2Th, e2Th + 0.13, e2Fb ) * e2W1 ) * smoothstep( 0.0, 0.22, e2Zone );
						// SENS COMMUN : flocons du sillage transportes en continu.
						if ( e2Riv > 0.0 ) e2Wake = mix( e2Wake, smoothstep( e2Th, e2Th + 0.13, waterNoiseX( vec2( ( e2Rq.x - e2T * e2Vs * 0.6 ) / 0.4, ( e2Rq.y + e2Wob ) / 0.19 + 3.0 ), 120.0 ) ) * smoothstep( 0.0, 0.22, e2Zone ), e2Riv );
						// Remous au pied de l'obstacle, cote aval : la zone reste en place, son motif bouillonne.
						float e2Eddy = ( 1.0 - smoothstep( 0.04, 0.3, e2U1 ) ) * smoothstep( 0.05, 0.14, e2Obj );
						float e2Boil = waterNoise( e2P * 5.1 + vec2( e2T * 0.9, - e2T * 0.6 ) ) * waterNoise( e2P * 3.7 - vec2( e2T * 0.5, e2T * 0.8 ) + 4.0 );
						e2Wake += e2Eddy * smoothstep( 0.2, 0.36, e2Boil ) * 0.7;
					}
					if ( e2Obj < 0.3 ) {
						// Bourrelet a l'amont de l'obstacle (lisere qui bat) et ligne d'eau a son pied (lisere fin qui respire).
						float e2Dn = texture2D( uEssaiAux, ( e2P + e2N * 0.22 - uWaterRect.xy ) * uWaterRect.zw ).g * 2.0;
						float e2Bt = waterNoise( e2P * 1.3 ) * 6.2832;
						e2Wake += ( 1.0 - smoothstep( 0.03, 0.15, e2Obj ) ) * smoothstep( 0.02, 0.14, e2Obj - e2Dn ) * ( 0.55 + 0.25 * sin( e2T * 3.1 + e2Bt ) );
						e2Wake += ( 1.0 - smoothstep( 0.02, 0.075 + 0.04 * sin( e2T * 2.3 + e2Bt ), e2Obj ) ) * 0.35;
					}
				}
			}
			// Unites qui marchent dans l'eau : ronds qui s'ecartent, ecume au pied.
			float e2Wade = 0.0;
			if ( uEssaiBank.z > 0.5 ) {
				for ( int i = 0; i < ${ESSAI_SILLAGES}; i ++ ) {
					if ( i >= uEssaiWaderCount ) break;
					vec4 e2Wd = uEssaiWaders[ i ];
					float e2R = distance( e2P, e2Wd.xy );
					if ( e2R > 1.6 ) continue;
					float e2Rg = smoothstep( 0.5, 0.95, sin( e2R * 11.0 - e2T * 6.0 + e2Wd.w ) );
					e2Wade += ( e2Rg * ( 1.0 - smoothstep( 0.25, 1.5, e2R ) ) * 0.55 + ( 1.0 - smoothstep( 0.1, 0.3, e2R ) ) * 0.6 ) * e2Wd.z;
				}
			}
			// PIED DE LA CASCADE (integration G84, etat cascadeEcume). L'ecume du pied etait un maillage a plat pose au-dessus
			// du sol autour du point de chute (render/essaiCascade.ts) : ses rides et ses flocons se dessinaient aussi sur la
			// berge et sur la roche. Elle est dessinee ICI, par l'eau : memes formes (bouillon sous la chute, arcs de rides
			// qui s'ecartent, flocons qui derivent), mais seulement la ou ce fragment est de l'eau visible. Coordonnees du
			// sol (e2P0, sans le decalage de la berge en creux) : le bouillon reste sous le bas de la nappe, quel que soit
			// l'angle de la camera.
			float e2Chute = 0.0;
			if ( uEssaiCasc2.z > 0.5 ) {
				vec2 e2Cv = e2P0 - uEssaiCasc.xy;
				vec2 e2Cp = vec2( dot( e2Cv, vec2( - uEssaiCasc.w, uEssaiCasc.z ) ), dot( e2Cv, uEssaiCasc.zw ) - uEssaiCasc2.y );
				float e2Cd = length( vec2( max( abs( e2Cp.x ) - uEssaiCasc2.x + 0.35, 0.0 ), e2Cp.y ) );
				if ( e2Cd < 2.6 ) {
					float e2Cb = waterNoise( e2Cp * 3.3 + vec2( e2T * 0.9, - e2T * 0.7 ) ) * 0.6 + waterNoise( e2Cp * 6.1 - vec2( e2T * 1.3, e2T * 0.4 ) + 3.0 ) * 0.4;
					float e2Cc = 1.0 - smoothstep( 0.35, 0.8, e2Cd + ( e2Cb - 0.5 ) * 0.7 );
					float e2Cw = waterNoise( e2Cp * 0.9 + 11.0 ) * 2.4;
					float e2Cr = smoothstep( 0.72, 0.93, sin( e2Cd * 6.2 - e2T * 2.6 + e2Cw ) ) * ( 1.0 - smoothstep( 0.9, 2.5, e2Cd ) ) * smoothstep( 0.45, 0.9, e2Cd );
					float e2Cf = smoothstep( 0.66, 0.76, waterNoise( vec2( e2Cp.x * 2.6, e2Cd * 2.2 - e2T * 0.75 ) + 5.0 ) ) * ( 1.0 - smoothstep( 0.7, 2.0, e2Cd ) );
					e2Chute = clamp( e2Cc * 0.95 + e2Cr * 0.5 + e2Cf * 0.55, 0.0, 0.95 );
				}
			}
			waterFoam = clamp( e2Lap * 0.75 + e2Wav * mix( 0.3, 0.5, uEssaiStyle.z ) + e2Streak * ( 0.22 + 0.5 * uEssaiStyle.z ) * ( 1.0 - e2FordK ) + e2Riffle * 0.7 + e2Arc * ( 0.06 + 0.24 * uEssaiStyle.z ) + e2Ring * 0.4 + e2Wake * 0.6 + e2Wade, 0.0, 0.9 );
			if ( uEssaiStyle.y > 0.5 ) waterFoam = smoothstep( 0.18, 0.34, waterFoam ) * 0.85;
			e2Wc = mix( e2Wc, vec3( 0.8, 0.88, 0.86 ), waterFoam );
			// Ecume du pied de la cascade : elle eteint les eclats et le reflet du ciel ; sa couleur est posee a la fin
			// (essaiChute), sans la teinte du materiau de l'eau ni l'ombre de la levre de la berge : meme blanc qu'avant.
			essaiChute = e2Chute;
			waterFoam = max( waterFoam, e2Chute );
			// Ombre de la levre de la berge, et reflet sombre de la berge d'en face au pied de sa paroi.
			e2Wc *= mix( 0.72, 1.0, smoothstep( 0.0, 0.1, e2S0 - e2E0 ) ) * mix( 0.84, 1.0, smoothstep( 0.0, 0.5, e2Sw ) );
			waterGlintMask = ( 1.0 - waterFoam ) * smoothstep( 0.2, 0.9, e2Sw );
			e2Col = e2Wc;
			// Diagnostic (uEssaiRegl.z) : une couche seule, en blanc sur noir (mesure de ce qui bouge ou non).
			if ( uEssaiRegl.z > 0.5 ) {
				int e2L = int( uEssaiRegl.z + 0.5 );
				essaiCouche = e2L == 1 ? e2Lap : e2L == 2 ? e2Wav : e2L == 3 ? e2Streak * ( 1.0 - e2FordK ) : e2L == 4 ? e2Riffle : e2L == 5 ? e2Arc : e2L == 6 ? e2Ring : e2L == 7 ? e2Wake : e2L == 8 ? e2Caust * e2Vis : e2L == 9 ? essaiBlob : e2L == 10 ? e3Crest : e2L == 11 ? e3H : e2L == 13 ? 1.0 : e2L == 14 ? e2Chute : waterFoam;
			}
		}
		diffuseColor.rgb = essaiWall > 0.25 ? e2Col : diffuseColor.rgb * e2Col;
	#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
		// Ecume du pied de la cascade : blanc d'origine (la teinte des sommets du sol, appliquee ensuite, est compensee).
		if ( essaiChute > 0.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.84, 0.93, 0.92 ) / max( vColor.rgb, vec3( 0.2 ) ), essaiChute );
	#else
		if ( essaiChute > 0.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.84, 0.93, 0.92 ), essaiChute );
	#endif`;

/** Remplace la couleur : profondeur, fond visible, ondulations, courant, ecume. */
const WATER_MAP = `
	vec4 waterField = uWaterOn > 0.5 ? texture2D( uWaterField, ( vWaterXZ - uWaterRect.xy ) * uWaterRect.zw ) : vec4( 0.6, 0.15, 0.5, 0.5 );
	float waterShore = ( waterField.r - 0.5 ) * ${(2 * SHORE_RANGE).toFixed(1)};
	float waterDepthC = waterField.g * ${DEPTH_RANGE.toFixed(1)};
	vec2 waterFlow = ( waterField.ba - 0.5 ) * 2.0;
	float waterSpeed = length( waterFlow );
	float waterT = groundTime;
	vec2 waterP = vWaterXZ;
	// Nappes calmes (vent) : deux lectures tournees, lentes.
	vec2 waterC1 = texture2D( uWaterNormal, waterP / 2.6 + vec2( 0.021, 0.013 ) * waterT * uWaterWave.y ).rg - 0.5;
	vec2 waterC2 = texture2D( uWaterNormal, mat2( 0.8, 0.6, -0.6, 0.8 ) * waterP / 1.45 - vec2( 0.017, -0.024 ) * waterT * uWaterWave.y ).rg - 0.5;
	waterSlope = waterC1 * 0.6 + waterC2 * 0.4;
	float waterStreak = 0.0;
	if ( waterSpeed > 0.03 ) {
		// Courant : nappe transportee le long du flux, deux phases decalees (fondu triangulaire, aucun etirement).
		vec2 waterDir = waterFlow * uWaterWave.z;
		float waterPh0 = fract( waterT * 0.22 );
		float waterPh1 = fract( waterT * 0.22 + 0.5 );
		vec4 waterF0 = texture2D( uWaterNormal, waterP / 1.9 - waterDir * waterPh0 * 4.5 );
		vec4 waterF1 = texture2D( uWaterNormal, waterP / 1.9 - waterDir * waterPh1 * 4.5 + vec2( 0.37, 0.61 ) );
		vec4 waterF = mix( waterF0, waterF1, abs( 1.0 - 2.0 * waterPh0 ) );
		float waterK = smoothstep( 0.03, 0.35, waterSpeed );
		waterSlope = mix( waterSlope, ( waterF.rg - 0.5 ) * 1.25, waterK );
		// Trainees claires dans le sens du courant (lecture etiree le long du flux, qui descend avec lui).
		vec2 waterN = waterFlow / waterSpeed;
		vec2 waterQ = vec2( dot( waterP, waterN ), dot( waterP, vec2( -waterN.y, waterN.x ) ) );
		float waterH = texture2D( uWaterNormal, vec2( waterQ.x / 7.0 - waterT * waterSpeed * uWaterWave.z * 0.16, waterQ.y / 0.75 ) ).b;
		waterStreak = smoothstep( 0.66, 0.88, waterH ) * waterK * 0.7;
	}
	// Profondeur : claire pres des rives et sur les gues, profonde au centre ; fond visible en eau peu profonde.
	float waterD01 = smoothstep( 0.0, uWaterDepth.x, waterDepthC );
	vec3 waterCol = mix( uWaterShallow, uWaterDeep, waterD01 );
	// GUE : eau sans profondeur loin de la rive (passage a travers une riviere, ou un lac) : fond de galets bien
	// visible, eau plus claire, remous ; jamais confondu avec le bord d'une rive (ou la profondeur est aussi nulle).
	float waterFord = ( 1.0 - smoothstep( 0.05, 0.7, waterDepthC ) ) * smoothstep( 0.7, 1.5, waterShore );
	float waterVis = max( exp( - ( waterDepthC + 0.18 ) * uWaterDepth.y ) * smoothstep( -0.2, 0.3, waterShore + 0.4 ), 0.82 * waterFord );
	vec3 waterBottom = texture2D( uWaterBottom, waterP / 2.0 + waterSlope * 0.18 ).rgb * uWaterBottomTint;
	// Galets du gue : taches claires et sombres a l'echelle d'une demi-case.
	waterBottom *= 1.0 + waterFord * ( texture2D( uWaterNormal, waterP / 1.1 + 0.23 ).b - 0.45 ) * 0.9;
	waterCol = mix( waterCol, waterBottom * mix( vec3( 1.0 ), uWaterShallow * 2.4, 0.45 ), waterVis );
	// Detail de la texture d'eau d'origine, tres attenue (scintillement de surface).
	waterCol *= 0.94 + 0.12 * texture2D( map, vMapUv + fract( vec2( 0.031, 0.017 ) * waterT ) ).g;
	// Ecume : liseré etroit qui respire le long de la rive ; trainees du courant ; remous des gues (meme sans courant).
	float waterLap = 1.0 - smoothstep( 0.03, 0.12 + 0.1 * waterNoise( waterP * 2.3 + waterT * 0.15 ), waterShore );
	waterLap *= 0.55 + 0.45 * sin( waterT * 1.35 + waterNoise( waterP * 0.7 ) * 6.2832 );
	float waterBoil = smoothstep( 0.6, 0.8, texture2D( uWaterNormal, waterP / 0.95 + vec2( 0.05, -0.04 ) * waterT ).b ) * waterFord;
	float waterRiffle = waterStreak * ( 0.25 + 0.75 * waterFord ) + waterBoil * 0.5;
	waterFoam = clamp( waterLap * uWaterWave.w + waterRiffle * 0.75, 0.0, 0.8 );
#ifdef USE_COLOR_ALPHA
	waterFoam = max( waterFoam, ( 1.0 - smoothstep( 0.02, 0.16, vColor.a - 0.5 ) ) * 0.6 );
#endif
	waterCol = mix( waterCol, vec3( 0.72, 0.8, 0.8 ), waterFoam );
	// Etincelles : eau libre seulement (ni ecume, ni rive).
	waterGlintMask = ( 1.0 - waterFoam ) * smoothstep( 0.15, 0.8, waterShore );
	diffuseColor.rgb *= waterCol;`;

/** Normale ondulee (monde -> vue). */
const WATER_NORMAL = `
	{
		vec3 waterNw = normalize( vec3( - waterSlope.x * uWaterWave.x, 1.0, - waterSlope.y * uWaterWave.x ) );${ESSAI_G84 ? `
		if ( uEssaiEau > 0.5 && uWaterOn > 0.5 && essaiWall > 0.25 ) waterNw = essaiWallN;` : ''}
		normal = normalize( ( viewMatrix * vec4( waterNw, 0.0 ) ).xyz );
	}`;

/** Lumiere directe : diffus Lambert + reflet speculaire (doux et etincelles) de chaque lumiere (ombres comprises). */
const WATER_LIGHT = `
void RE_Direct_Water( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	RE_Direct_Lambert( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );${ESSAI_G84 ? `
	if ( uEssaiEau > 0.5 && uWaterOn > 0.5 ) {
		// ESSAI G84 : reflets STYLISES, fixes au monde (stables quand la camera bouge) : les faces des grandes
		// ondulations tournees vers la lumiere donnent de larges formes claires ; les rides, de petits eclats.
		// Chaque lumiere directe y passe (soleil, lune, lumieres chaudes : ombres et attenuation comprises).
		if ( essaiWall < 0.25 ) {
			vec3 e2Lw = inverseTransformDirection( directLight.direction, viewMatrix );
			vec2 e2La = normalize( e2Lw.xz + vec2( 1e-4 ) );
			float e2Broad = smoothstep( uEssaiShine.x, uEssaiShine.x + uEssaiShine.y, dot( essaiBig, e2La ) * 2.0 );
			float e2Fine = smoothstep( uEssaiShine.z, uEssaiShine.z + 0.07, dot( essaiFin, e2La ) * 2.0 ) * waterGlintMask;
			reflectedLight.directSpecular += directLight.color * ( e2Broad * uEssaiShine.w * ( 1.0 - 0.6 * waterFoam ) + e2Fine * 0.07 * uEssaiStyle.z );
		}
		return;
	}` : ''}
	vec3 waterH = normalize( directLight.direction + geometryViewDir );
	float waterNH = saturate( dot( geometryNormal, waterH ) );
	float waterSheen = pow( waterNH, uWaterShine.x ) * uWaterShine.y;
	float waterGlint = smoothstep( uWaterShine.z, uWaterShine.z + 0.08, pow( waterNH, uWaterShine.w ) ) * waterGlintMask;
	reflectedLight.directSpecular += directLight.color * ( waterSheen + waterGlint ) * step( 0.0, dot( geometryNormal, directLight.direction ) );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Water`;

/** Apres l'eclairage : reflets speculaires et reflet du ciel ajoutes a la lumiere sortante. */
const WATER_AFTER_LIGHTS = `
	{
	#if NUM_HEMI_LIGHTS > 0
		vec3 waterSkyColor = hemisphereLights[ 0 ].skyColor;
	#else
		vec3 waterSkyColor = vec3( 0.0 );
	#endif
		float waterFres = 0.35 + 0.65 * pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );${ESSAI_G84 ? `
		if ( uEssaiEau > 0.5 && uWaterOn > 0.5 ) {
			if ( essaiWall < 0.25 ) totalEmissiveRadiance += reflectedLight.directSpecular + waterSkyColor * uEssaiSky * ( 0.5 + 1.0 * essaiBlob ) * ( 1.0 - waterFoam );
			// Diagnostic : la couche demandee seule, sans eclairage (noir hors de l'eau libre).
			if ( uEssaiRegl.z > 0.5 ) {
				reflectedLight.directDiffuse = vec3( 0.0 );
				reflectedLight.indirectDiffuse = vec3( 0.0 );
				totalEmissiveRadiance = vec3( max( essaiCouche, 0.0 ) );
			}
		} else` : ''}
		totalEmissiveRadiance += reflectedLight.directSpecular * ( 1.0 - waterFoam ) + waterSkyColor * uWaterSky * waterFres * ( 1.0 - waterFoam ) * ( 0.75 + 0.5 * ( waterSlope.x + waterSlope.y ) );
	}`;

let rippleTex: THREE.Texture | null = null;
let bottomTex: THREE.Texture | null = null;

/**
 * Materiau de l'EAU (cases d'eau et de gue) : voir le commentaire du module. `clock` : horloge des liquides
 * (render/groundLook.ts, avancee avant le rendu des meshes du sol). Le materiau garde sa couleur (teinte de l'eau,
 * ambiance comprise) : la couleur calculee la multiplie.
 */
export function applyWater(material: THREE.MeshLambertMaterial, clock: { value: number }): void {
  rippleTex ??= rippleTexture();
  bottomTex ??= loadGroundVariantTexture('sable.png');
  waterUniforms.uWaterNormal.value = rippleTex;
  waterUniforms.uWaterBottom.value = bottomTex;
  material.userData['groundLiquid'] = true;
  material.userData['water'] = true;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, waterUniforms, { groundTime: clock }, ESSAI_G84 ? essaiUniforms : {});
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWaterXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvWaterXZ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${WATER_HEAD}`)
      .replace('#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>${WATER_LIGHT}`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP${ESSAI_G84 ? `\n\tif ( uEssaiEau < 0.5 || uWaterOn < 0.5 ) {${WATER_MAP}\n\t} else {${E2_MAP}\n\t}` : WATER_MAP}\n#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${WATER_NORMAL}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${WATER_AFTER_LIGHTS}`);
  };
  material.customProgramCacheKey = () => (ESSAI_G84 ? 'ground-water-g84-suite' : 'ground-water-g83');
}

/** BERGE HUMIDE : sol assombri pres de l'eau (cote terre, et sous les transitions qui debordent sur l'eau). A appliquer
 *  aux materiaux du sol et des transitions, jamais a l'eau elle-meme. */
export function applyWetBank(material: THREE.Material, naturel = false, transition = false, terre = false): void {
  if (material.userData['wetBank']) return;
  material.userData['wetBank'] = true;
  const prev = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    prev?.call(material, shader, renderer);
    // ESSAI G84 : le sol lit le CHAMP DU SOL (meme canal R que le champ de l'eau, plus usure, couvert et gue ; suite :
    // texture en tableau, seconde couche pour les chemins, la roche, les petites pieces d'eau et les passages).
    Object.assign(shader.uniforms, { uWaterField: ESSAI_G84 ? essaiUniforms.uEssaiCause : waterUniforms.uWaterField, uWaterRect: waterUniforms.uWaterRect, uWaterOn: waterUniforms.uWaterOn, uWaterWet: waterUniforms.uWaterWet, uWaterWetTint: waterUniforms.uWaterWetTint }, ESSAI_G84 ? essaiSolUniforms : {});
    // ESSAI (raccords des chemins) : la transition de la terre lit, par sommet, la distance a son contour officiel et sa
    // teinte de lisiere (render/surfaceBlend.ts, attribut `essaiBord`).
    const bord = ESSAI_G84 && transition && terre;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vWetXZ;${bord ? '\nattribute vec4 essaiBord;\nvarying vec4 vEssaiBord;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n\tvWetXZ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;${bord ? '\n\tvEssaiBord = essaiBord;' : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vWetXZ;\n${ESSAI_G84 ? 'uniform highp sampler2DArray uWaterField;' : 'uniform sampler2D uWaterField;'}\nuniform vec4 uWaterRect;\nuniform float uWaterOn;\nuniform vec2 uWaterWet;\nuniform vec3 uWaterWetTint;${WATER_NOISE_GLSL}${ESSAI_G84 ? ESSAI_SOL_HEAD : ''}${bord ? '\nvarying vec4 vEssaiBord;' : ''}`)
      .replace('#include <fog_fragment>', `if ( uWaterOn > 0.5 ) {
		float wetShore = ( ${ESSAI_G84 ? 'texture( uWaterField, vec3( ( vWetXZ - uWaterRect.xy ) * uWaterRect.zw, 0.0 ) )' : 'texture2D( uWaterField, ( vWetXZ - uWaterRect.xy ) * uWaterRect.zw )'}.r - 0.5 ) * ${(2 * SHORE_RANGE).toFixed(1)};
		// Bord irregulier : la largeur de la berge varie lentement le long de la rive.
		float wetEdge = uWaterWet.x * ( 0.6 + 0.8 * waterNoise( vWetXZ * 0.9 ) );
		float wet = 1.0 - smoothstep( 0.0, wetEdge, - wetShore );
		gl_FragColor.rgb *= mix( vec3( 1.0 ), uWaterWetTint, wet * uWaterWet.y${ESSAI_G84 ? ' * essaiWetKeep' : ''} );
	}
	#include <fog_fragment>`);
    // ESSAI G84 (render/essaiSols.ts) : procedes du sol, juste avant la sortie de la couleur eclairee.
    if (ESSAI_G84) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `${essaiSolFragment(naturel, transition, terre)}\n\t#include <opaque_fragment>`);
    // A la place du test d'alpha : meme coupe a 0,5 tant que les raccords corriges sont coupes.
    // Sans anticrenelage (aucun echantillon) : pas de couverture partielle possible, bord coupe net a mi-fondu.
    if (bord) {
      const gl = renderer.getContext();
      const msaa = Number(gl.getParameter(gl.SAMPLES)) > 0;
      shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', msaa ? ESSAI_BORD_FRAGMENT : ESSAI_BORD_FRAGMENT.replace('#ifdef ALPHA_TO_COVERAGE', '#if 0'));
    }
  };
  material.customProgramCacheKey = () => `${prevKey ? prevKey.call(material) : ''}|wet-bank${ESSAI_G84 ? `-essai-g84-suite${naturel ? '-naturel' : ''}${transition ? '-transition' : ''}${terre ? '-terre' : ''}` : ''}`;
}
