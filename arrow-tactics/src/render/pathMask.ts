import * as THREE from 'three';
import { clamp } from '../core/math';
import { smoothstep, valueNoise } from '../config/maps/proceduralNoise';
import { JOIN, prepareShapeDistance, shapesBounds, smoothUnion, type DirtShape } from '../data/settlementShapes';
import { ambiance } from './ambiance';
import { groundDemoMode } from './groundDemo';

/** Essais anterieurs du masque continu (ambiance `sousbois-nuit`, gamme de sols G80) : formes compactes. */
export const pathMaskExperiment = ambiance()?.pathMask === true || groundDemoMode() === 'gamme';

/**
 * CHAMP DES CHEMINS D'UN PLATEAU (integration du chantier G84, 2026-11-27). La terre battue du village
 * (data/villagePaths.ts) et des constructions (render/settlementGround.ts) est decrite par des formes continues ; la
 * carte en garde une version en cases (MapDef.surfaceCells : minimap, editeur, regles de jeu). A l'affichage, ces cases
 * sont dessinees en herbe et le shader de l'herbe (render/groundLook.ts, GROUND_PATHMASK) y peint la terre d'apres ce
 * champ, lu dans une texture (TEXELS points par case, interpolation lineaire) :
 *  - R : distance signee au bord de la terre (cases, +-PATH_MASK_RANGE ; negative dans la terre) ;
 *  - G : PIED D'UNE TOUFFE DE BORD (passe « chemins du 4199 ») : 1 au pied d'une touffe basse posee sur la terre, 0 au
 *    bord de son ombre ; le shader y assombrit la terre (ombre de contact : la touffe est posee, pas collee) et n'y
 *    met ni caillou ni motte. Le champ propose des emplacements (liste `clumps`) ; render/grassTufts.ts y plante les
 *    touffes et lui rend celles qui sont reellement en place (setPlanted) : aucune ombre sans touffe. Entre deux
 *    touffes, le bord de terre reste nu ;
 *  - B : pierres permises (0 pres du feu de la place, dont le foyer a deja ses pierres) ;
 *  - A : SENTE (maquette du 27/11) : 1 sur un chemin, 0 sur une place ou sur l'abord d'un batiment ; les trainees de
 *    passage ne sont dessinees que le long des chemins (autour d'une place, elles feraient des anneaux).
 * Purement visuel : grille de construction et de navigation, largeur praticable, entrees et minimap inchangees.
 */
const TEXELS = 8;
export const PATH_MASK_RANGE = 1.5;
const MAX_SIZE = 2048;
const BUCKET = 4;
/** Rayon (cases) sans pierre autour du feu de la place. */
const FEU_SANS_PIERRE = 1.5;
/** Canal A : demi-largeur (cases) du passage d'un chemin a une place ou a un abord. */
const SENTE_FONDU = 0.35;
/**
 * AVANCEE DE LA TERRE A L'AFFICHAGE (maquette du 27/11) : le shader dessine le bord de la terre PATH_AVANCE case
 * au-dela du contour des formes (render/essaiSols.ts ESSAI_MASQUE_AVANT : elargissement constant PATH_ELARGI, qui
 * remplace la moyenne des lobes des « bords vivants », plus la moitie du fondu « doux » des raccords, 0,07). Les
 * touffes (ordinaires et de bord) se placent d'apres ce bord-la.
 */
export const PATH_ELARGI = 0.085;
export const PATH_AVANCE = PATH_ELARGI + 0.07;
/** Marge (cases) au-dela du bord de terre dessine ou aucune touffe ordinaire ne pousse. */
const MARGE_NUE = PATH_AVANCE + 0.03;
/**
 * TOUFFES DE BORD (passe « chemins du 4199 », 2026-11-27 ; reprise le meme jour d'apres la maquette d'Antoine) : de
 * loin en loin, une petite touffe basse pousse au ras du bord de la terre et l'entame ; entre deux touffes, le bord
 * reste net et nu. Tirage par mailles ancrees au monde (TOUFFE_MAILLE case, TOUFFE_ESSAIS points essayes par maille) :
 * un point est retenu s'il tombe dans la terre a une profondeur de TOUFFE_PROFONDEUR (cases depuis le bord), a
 * TOUFFE_ECART case au moins d'une touffe deja retenue, hors du rayon FEU_SANS_TOUFFE du feu de la place et hors des
 * lieux de passage (seuils, carrefours). Un bruit lent rend certaines portions plus nues que d'autres. Valeurs
 * PROVISOIRES.
 */
const TOUFFE_MAILLE = 0.9;
const TOUFFE_ESSAIS = 4;
/** Profondeur dans la terre DESSINEE (cases depuis son bord, PATH_AVANCE) : maquette du 27/11, de petites touffes au
 *  ras du bord, dans le lisere sombre, et non plus de grandes rosettes avancees sur le chemin. */
const TOUFFE_PROFONDEUR = [0.06, 0.22] as const;
const TOUFFE_ECART = 2.1;
const FEU_SANS_TOUFFE = 2.4;
const empty = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1);
empty.needsUpdate = true;

export const pathMaskUniforms = {
  pathMaskTex: { value: empty },
  /** Coin (monde) de la texture et inverse de sa taille (monde). */
  pathMaskRect: { value: new THREE.Vector4() },
  pathMaskOn: { value: 0 },
};

let activeMask: PathMask | null = null;

/** Champ lu par les materiaux du sol (plateau en cours), ou null. */
export function setActivePathMask(mask: PathMask | null): void {
  activeMask = mask;
  pathMaskUniforms.pathMaskTex.value = mask?.texture ?? empty;
  if (mask) pathMaskUniforms.pathMaskRect.value.copy(mask.rect);
  pathMaskUniforms.pathMaskOn.value = mask && mask.texture !== empty ? 1 : 0;
}

/** Touffe de bord : pied (x, z) dans la terre, direction unitaire vers l'herbe (ox, oz), quatre tirages stables
 *  (0 a 1) pour sa taille, son orientation, sa teinte et sa compagne. */
export interface PathClump {
  x: number;
  z: number;
  ox: number;
  oz: number;
  u: readonly [number, number, number, number];
}

/** Champ déjà calculé pour le sol. Le canal rouge mesure la distance au chemin. */
export interface CartographicPathField {
  readonly data: Uint8Array;
  readonly w: number;
  readonly h: number;
  readonly minX: number;
  readonly minZ: number;
  readonly width: number;
  readonly height: number;
  readonly edgeByte: number;
}

/** Suite de tirages (0 a 1) propre a une maille : les touffes de bord ne dependent ni de l'etendue du champ ni d'une
 *  graine (la forme des chemins depend deja de la carte). */
function tirages(cx: number, cz: number): () => number {
  let s = (Math.imul(cx | 0, 0x27d4eb2d) ^ Math.imul(cz | 0, 0x165667b1) ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Les textures sont propres au plateau, y compris pendant l'apercu et les tests de l'editeur. */
export class PathMask {
  texture = empty;
  readonly rect = new THREE.Vector4();
  /** Touffes de bord du champ en cours (refaites avec lui). */
  clumps: readonly PathClump[] = [];

  /** Cases de chemin de la carte dessinees en herbe (le champ y peint la terre). */
  readonly hidden: ReadonlySet<string>;
  private readonly village: readonly DirtShape[];
  private readonly plaza: { x: number; z: number; radius: number } | undefined;
  /** Lieux de passage (seuils, bouts des chemins) : aucune touffe de bord. Camp de depart, puis constructions du joueur. */
  private readonly bare: readonly { x: number; z: number; radius: number }[];
  private bareSettlement: readonly { x: number; z: number; radius: number }[] = [];
  private hasSettlement = false;
  /** Grille du champ en cours (son canal G est refait par setPlanted). */
  private grille: CartographicPathField | null = null;
  get cartographicField(): CartographicPathField | null { return this.grille; }
  /** Champ initial, avant la plantation des touffes. Une pose dans le village en reprend les régions intactes. */
  private fondVillage: { data: Uint8Array; sdf: Float32Array; w: number; h: number; minX: number; minZ: number; width: number; height: number } | null = null;

  // Champs declares a part (aucune propriete de parametre) : le fichier reste lisible par Node sans transpilation.
  constructor(village: readonly DirtShape[], hidden: ReadonlySet<string>, plaza?: { x: number; z: number; radius: number }, bare: readonly { x: number; z: number; radius: number }[] = []) {
    this.village = village;
    this.hidden = hidden;
    this.plaza = plaza;
    this.bare = bare;
    if (village.length) this.texture = this.rasterize(village);
  }

  /** Formes des constructions du joueur (a chaque repeinte) : le champ est refait avec celles du village. `bare` :
   *  seuils de ces constructions (aucune touffe de bord). */
  setSettlementShapes(settlement: readonly DirtShape[], bare: readonly { x: number; z: number; radius: number }[] = []): void {
    if (!settlement.length && !this.hasSettlement) return;
    this.hasSettlement = settlement.length > 0;
    this.bareSettlement = bare;
    const shapes = [...this.village, ...settlement];
    const old = this.texture;
    if (shapes.length) this.texture = this.rasterize(shapes);
    else {
      this.texture = empty;
      this.clumps = [];
      this.grille = null;
    }
    if (old !== empty) old.dispose();
    if (activeMask === this) setActivePathMask(this);
  }

  /** La terre est-elle nue en ce point pour les touffes ordinaires (terre du chemin, et une courte marge au-dela de
   *  son bord) ? Les seules touffes posees sur la terre sont les touffes de bord (`clumps`). */
  coversDirt(x: number, z: number): boolean {
    if (this.texture === empty) return false;
    const u = (x - this.rect.x) * this.rect.z;
    const v = (z - this.rect.y) * this.rect.w;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return false;
    const { data, width, height } = this.texture.image;
    if (data === null) return false;
    const r = data[4 * (Math.floor(v * height) * width + Math.floor(u * width))]!;
    return (r / 255 - 0.5) * 2 * PATH_MASK_RANGE < MARGE_NUE;
  }

  /**
   * Touffes de bord reellement en place (render/grassTufts.ts : pied et rayon de chacune, cases) : le canal G est
   * refait d'apres elles (1 au pied, 0 au rayon). Appele quand les touffes sont plantees, et quand l'une d'elles est
   * retiree (batiment, mur, porte).
   */
  setPlanted(pieds: readonly { x: number; z: number; radius: number }[]): void {
    const g = this.grille;
    if (!g || this.texture === empty) return;
    const { data, w, h, minX, minZ, width, height } = g;
    for (let k = 1; k < data.length; k += 4) data[k] = 0;
    for (const p of pieds) {
      const i0 = Math.max(0, Math.floor((p.x - p.radius - minX) * w / width)), i1 = Math.min(w - 1, Math.ceil((p.x + p.radius - minX) * w / width));
      const j0 = Math.max(0, Math.floor((p.z - p.radius - minZ) * h / height)), j1 = Math.min(h - 1, Math.ceil((p.z + p.radius - minZ) * h / height));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const d = Math.hypot(minX + (i + 0.5) * width / w - p.x, minZ + (j + 0.5) * height / h - p.z);
          const v = Math.round((1 - smoothstep(p.radius * 0.2, p.radius, d)) * 255);
          const k = (j * w + i) * 4 + 1;
          if (v > data[k]!) data[k] = v;
        }
      }
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    if (activeMask === this) setActivePathMask(null);
    if (this.texture !== empty) this.texture.dispose();
    this.fondVillage = null;
  }

  private rasterize(shapes: readonly DirtShape[]): THREE.DataTexture {
    const b = shapesBounds(shapes, PATH_MASK_RANGE + JOIN + 1);
    const width = b.maxX - b.minX;
    const height = b.maxZ - b.minZ;
    const w = Math.min(MAX_SIZE, Math.ceil(width * TEXELS));
    const h = Math.min(MAX_SIZE, Math.ceil(height * TEXELS));
    const bw = Math.ceil(width / BUCKET);
    const bh = Math.ceil(height / BUCKET);
    const fond = this.fondVillage;
    const base = fond && fond.minX === b.minX && fond.minZ === b.minZ && fond.width === width && fond.height === height && fond.w === w && fond.h === h ? fond : null;
    const occupied = new Uint8Array(bw * bh);
    // Limite le calcul a la portee de chaque forme en conservant l'ordre de l'union lissee.
    const buckets: { kind: DirtShape['kind']; distance: (x: number, z: number) => number }[][] = Array.from({ length: bw * bh }, () => []);
    for (const [index, shape] of shapes.entries()) {
      const sample = { kind: shape.kind, distance: prepareShapeDistance(shape) };
      const r = shapesBounds([shape], PATH_MASK_RANGE + JOIN);
      for (let z = Math.floor((r.minZ - b.minZ) / BUCKET); z <= Math.floor((r.maxZ - b.minZ) / BUCKET); z++) {
        for (let x = Math.floor((r.minX - b.minX) / BUCKET); x <= Math.floor((r.maxX - b.minX) / BUCKET); x++) {
          const bucket = z * bw + x;
          buckets[bucket]!.push(sample);
          if (index >= this.village.length) occupied[bucket] = 1;
        }
      }
    }
    const data = base ? base.data.slice() : new Uint8Array(w * h * 4);
    // Distance signee de chaque point (bornee a la portee du champ), gardee pour poser les touffes de bord.
    const sdf = base ? base.sdf.slice() : new Float32Array(w * h);
    for (let j = 0; j < h; j++) {
      const oz = (j + 0.5) * height / h;
      const z = b.minZ + oz;
      const row = Math.floor(oz / BUCKET) * bw;
      for (let i = 0; i < w; i++) {
        const ox = (i + 0.5) * width / w;
        const bucket = row + Math.floor(ox / BUCKET);
        if (base && !occupied[bucket]) continue;
        const x = b.minX + ox;
        let dirt = Infinity;
        // Distance au chemin le plus proche, et a la place ou a l'abord le plus proche (canal A).
        let sente = Infinity;
        let place = Infinity;
        for (const shape of buckets[bucket]!) {
          const distance = shape.distance(x, z);
          dirt = dirt === Infinity ? distance : smoothUnion(dirt, distance);
          if (shape.kind === 'path') sente = Math.min(sente, distance);
          else place = Math.min(place, distance);
        }
        const offset = (j * w + i) * 4;
        sdf[j * w + i] = clamp(dirt, -PATH_MASK_RANGE, PATH_MASK_RANGE);
        data[offset] = Math.round(clamp(dirt / (2 * PATH_MASK_RANGE) + 0.5, 0, 1) * 255);
        data[offset + 3] = sente === Infinity ? 0 : place === Infinity ? 255 : Math.round(smoothstep(-SENTE_FONDU, SENTE_FONDU, place - sente) * 255);
        // Loin de toute terre : aucune pierre a decider.
        if (dirt > PATH_MASK_RANGE) continue;
        data[offset + 2] = this.plaza && Math.hypot(x - this.plaza.x, z - this.plaza.z) < FEU_SANS_PIERRE ? 0 : 255;
      }
    }
    if (shapes === this.village) {
      // Le canal des touffes de la texture active sera ensuite modifié par setPlanted.
      this.fondVillage = { data: data.slice(), sdf, w, h, minX: b.minX, minZ: b.minZ, width, height };
    }
    // Distance lue entre les points (interpolation lineaire, comme la texture).
    const lire = (x: number, z: number): number => {
      const fx = (x - b.minX) * w / width - 0.5;
      const fz = (z - b.minZ) * h / height - 0.5;
      const i = Math.floor(fx), j = Math.floor(fz);
      if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return PATH_MASK_RANGE;
      const u = fx - i, v = fz - j;
      const k = j * w + i;
      return (sdf[k]! * (1 - u) + sdf[k + 1]! * u) * (1 - v) + (sdf[k + w]! * (1 - u) + sdf[k + w + 1]! * u) * v;
    };
    this.clumps = this.planter(lire, b);
    // Canal G : vide tant que les touffes ne sont pas plantees (setPlanted).
    this.grille = { data, w, h, minX: b.minX, minZ: b.minZ, width, height, edgeByte: 255 * (0.5 + PATH_AVANCE / (2 * PATH_MASK_RANGE)) };
    const texture = new THREE.DataTexture(data, w, h);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    this.rect.set(b.minX, b.minZ, 1 / width, 1 / height);
    return texture;
  }

  /** Touffes de bord du champ (voir TOUFFE_MAILLE) ; `lire` : distance signee au bord de la terre. */
  private planter(lire: (x: number, z: number) => number, b: { minX: number; maxX: number; minZ: number; maxZ: number }): PathClump[] {
    const clumps: PathClump[] = [];
    // Touffes retenues, rangees par paquets de TOUFFE_ECART case (controle de l'ecart minimal).
    const paquets = new Map<string, PathClump[]>();
    const cle = (x: number, z: number): string => `${Math.floor(x / TOUFFE_ECART)},${Math.floor(z / TOUFFE_ECART)}`;
    const tropPres = (x: number, z: number): boolean => {
      const px = Math.floor(x / TOUFFE_ECART), pz = Math.floor(z / TOUFFE_ECART);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          for (const c of paquets.get(`${px + dx},${pz + dz}`) ?? []) if (Math.hypot(c.x - x, c.z - z) < TOUFFE_ECART) return true;
        }
      }
      return false;
    };
    for (let cz = Math.floor(b.minZ / TOUFFE_MAILLE); cz <= Math.floor(b.maxZ / TOUFFE_MAILLE); cz++) {
      for (let cx = Math.floor(b.minX / TOUFFE_MAILLE); cx <= Math.floor(b.maxX / TOUFFE_MAILLE); cx++) {
        const tirer = tirages(cx, cz);
        for (let k = 0; k < TOUFFE_ESSAIS; k++) {
          const x = (cx + tirer()) * TOUFFE_MAILLE;
          const z = (cz + tirer()) * TOUFFE_MAILLE;
          const chance = tirer();
          // Distance au bord de la terre dessinee (negative dans la terre).
          const d = lire(x, z) - PATH_AVANCE;
          if (d > -TOUFFE_PROFONDEUR[0] || d < -TOUFFE_PROFONDEUR[1]) continue;
          if (this.plaza && Math.hypot(x - this.plaza.x, z - this.plaza.z) < FEU_SANS_TOUFFE) continue;
          if (this.bare.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius) || this.bareSettlement.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius)) continue;
          // Portions plus nues que d'autres (bruit lent de quatre a cinq cases).
          if (chance > 0.4 + 0.6 * smoothstep(0.36, 0.6, valueNoise(7331, x * 0.23, z * 0.23))) continue;
          if (tropPres(x, z)) continue;
          // Cote de l'herbe : la ou la distance au bord croit.
          const gx = lire(x + 0.15, z) - lire(x - 0.15, z);
          const gz = lire(x, z + 0.15) - lire(x, z - 0.15);
          const g = Math.hypot(gx, gz);
          const clump: PathClump = { x, z, ox: g > 1e-4 ? gx / g : 1, oz: g > 1e-4 ? gz / g : 0, u: [tirer(), tirer(), tirer(), tirer()] };
          clumps.push(clump);
          const p = cle(x, z);
          const liste = paquets.get(p);
          if (liste) liste.push(clump);
          else paquets.set(p, [clump]);
          break;
        }
      }
    }
    return clumps;
  }
}
