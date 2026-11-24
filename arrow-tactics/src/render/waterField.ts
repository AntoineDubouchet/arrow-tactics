import * as THREE from 'three';
import { isLiquidWaterSurface, isWaterSurface, type SurfaceCellDef } from '../config/groundSurfaces';
import { cellKey, computeMapCellBounds, type MapDef, type TerrainCellDef } from '../config/mapDef';
import { loadGroundVariantTexture } from './textures';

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
/** Distances encodees (cases) : rive (+-) et profondeur. */
const SHORE_RANGE = 6;
const DEPTH_RANGE = 8;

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

  constructor(cells: readonly TerrainCellDef[], surfaces: readonly SurfaceCellDef[] | undefined, rivers: MapDef['rivers']) {
    const t0 = performance.now();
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
    if (rivers && rivers.length > 0 && liquid.size > 0) {
      const B = 4;
      const buckets = new Map<string, { x: number; z: number; tx: number; tz: number; hw: number }[]>();
      for (const rv of rivers) {
        const n = rv.w.length;
        for (let k = 0; k < n; k++) {
          const a = Math.max(0, k - 2), b = Math.min(n - 1, k + 2);
          const tx = rv.pts[b * 2]! - rv.pts[a * 2]!, tz = rv.pts[b * 2 + 1]! - rv.pts[a * 2 + 1]!;
          const tl = Math.hypot(tx, tz) || 1;
          const p = { x: rv.pts[k * 2]!, z: rv.pts[k * 2 + 1]!, tx: tx / tl, tz: tz / tl, hw: rv.w[k]! };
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
          let best: { x: number; z: number; tx: number; tz: number; hw: number } | null = null, bestD = Infinity;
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
    this.ms = performance.now() - t0;
  }

  dispose(): void {
    this.texture.dispose();
  }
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
export function setActiveWaterField(field: WaterField | null): void {
  waterUniforms.uWaterField.value = field ? field.texture : emptyField;
  waterUniforms.uWaterOn.value = field ? 1 : 0;
  if (field) waterUniforms.uWaterRect.value.copy(field.rect);
}

/** Bruit de valeur (hash entier) des shaders de l'eau. */
const WATER_NOISE_GLSL = `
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
float waterFoam;`;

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
		vec3 waterNw = normalize( vec3( - waterSlope.x * uWaterWave.x, 1.0, - waterSlope.y * uWaterWave.x ) );
		normal = normalize( ( viewMatrix * vec4( waterNw, 0.0 ) ).xyz );
	}`;

/** Lumiere directe : diffus Lambert + reflet speculaire (doux et etincelles) de chaque lumiere (ombres comprises). */
const WATER_LIGHT = `
void RE_Direct_Water( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	RE_Direct_Lambert( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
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
		float waterFres = 0.35 + 0.65 * pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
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
    Object.assign(shader.uniforms, waterUniforms, { groundTime: clock });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWaterXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvWaterXZ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${WATER_HEAD}`)
      .replace('#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>${WATER_LIGHT}`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP${WATER_MAP}\n#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${WATER_NORMAL}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${WATER_AFTER_LIGHTS}`);
  };
  material.customProgramCacheKey = () => 'ground-water-g83';
}

/** BERGE HUMIDE : sol assombri pres de l'eau (cote terre, et sous les transitions qui debordent sur l'eau). A appliquer
 *  aux materiaux du sol et des transitions, jamais a l'eau elle-meme. */
export function applyWetBank(material: THREE.Material): void {
  if (material.userData['wetBank']) return;
  material.userData['wetBank'] = true;
  const prev = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    prev?.call(material, shader, renderer);
    Object.assign(shader.uniforms, { uWaterField: waterUniforms.uWaterField, uWaterRect: waterUniforms.uWaterRect, uWaterOn: waterUniforms.uWaterOn, uWaterWet: waterUniforms.uWaterWet, uWaterWetTint: waterUniforms.uWaterWetTint });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWetXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvWetXZ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vWetXZ;\nuniform sampler2D uWaterField;\nuniform vec4 uWaterRect;\nuniform float uWaterOn;\nuniform vec2 uWaterWet;\nuniform vec3 uWaterWetTint;${WATER_NOISE_GLSL}`)
      .replace('#include <fog_fragment>', `if ( uWaterOn > 0.5 ) {
		float wetShore = ( texture2D( uWaterField, ( vWetXZ - uWaterRect.xy ) * uWaterRect.zw ).r - 0.5 ) * ${(2 * SHORE_RANGE).toFixed(1)};
		// Bord irregulier : la largeur de la berge varie lentement le long de la rive.
		float wetEdge = uWaterWet.x * ( 0.6 + 0.8 * waterNoise( vWetXZ * 0.9 ) );
		float wet = 1.0 - smoothstep( 0.0, wetEdge, - wetShore );
		gl_FragColor.rgb *= mix( vec3( 1.0 ), uWaterWetTint, wet * uWaterWet.y );
	}
	#include <fog_fragment>`);
  };
  material.customProgramCacheKey = () => `${prevKey ? prevKey.call(material) : ''}|wet-bank`;
}
