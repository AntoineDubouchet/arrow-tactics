import * as THREE from 'three';
import type { StartingBaseLayout } from '../config/startingBase';
import type { WallSegment } from '../core/wallLine';
import { surfaceY } from './terrainSurface';
import type { MistLightSource } from './groundMist';
import { buildCampfire, buildHearthFire, disposeFireProp, fireFlicker, fireSeed, flameTime, tickFlames } from './fireProps';
import { gateTorchPositions } from './palisade';
import { ESSAI_ETAT, ESSAI_G84 } from './essaiG84';
import { shareLightWithOverlays } from './fogOfWar';
import { AMBIANCE_SETTINGS, ambiance } from './ambiance';
import { atelierModelOf } from './buildingAtelier';

/**
 * SOURCES CHAUDES DU CAMP DU JOUEUR (rendu officiel 2026-11-07, Graphic Lab « ancrage et lumiere »
 * clos, DESIGN_DECISIONS.md A5 ; vrais supports et budget de lumieres le 2026-11-08, EN COURS DE
 * VALIDATION) : les « poches de chaleur » d'un monde froid.
 * - FEU DE CAMP devant l'Hotel de ville (render/fireProps.ts, buildCampfire) : position derivee de
 *   l'orientation reelle du batiment (+Z local = facade et marches), un peu de cote pour laisser
 *   l'axe de la porte aux unites ; UNE PointLight ancree sur le coeur des flammes ;
 * - TORCHES des portes de palissade : les torches elles-memes (une par montant) font partie du
 *   modele de porte (render/palisade.ts, toute porte en porte deux) ; ici, les LUMIERES : un
 *   reservoir de GATE_LIGHT_POOL PointLight partagees, chacune posee au centre d'une paire de torches,
 *   jamais une PointLight par torche. Les portes vivantes sont fournies chaque image par main.ts
 *   (syncGates : toute porte du joueur, camp de depart ou construite, retiree quand elle tombe).
 * Toutes les sources (feu + chaque porte) alimentent la brume et les nappes (sources(),
 * render/groundMist.ts setMistLights, MIST_LIGHT.maxLights au plus en shader : les plus proches du point vise).
 * PointLight courte a decroissance quadratique, sans ombre. Rendu seulement, aucun gameplay.
 * Valeurs PROVISOIRES.
 *
 * STABILITE EN MOUVEMENT (2026-11-24, G81, demande d'Antoine). Avant : 2 lumieres pour les 4 portes du camp,
 * donnees aux 2 portes les plus proches du POINT VISE ; en balayant le village, les quatre portes a l'ecran, les
 * lumieres passaient d'une porte a l'autre (fondu d'extinction puis d'allumage) et la porte nord n'etait jamais
 * eclairee. Maintenant : 4 lumieres (les 4 portes du camp de depart toujours eclairees) ; choix d'abord des portes
 * dont la lumiere ATTEINT LE CADRE (sphere de portee contre le champ de la camera : une porte encore hors cadre
 * dont le halo touche le terrain visible compte, et elle est deja eclairee quand elle entre), puis par distance au
 * point vise ; une porte dont la lumiere atteint le cadre ne perd jamais la sienne au profit d'une autre (s'il y a
 * plus de portes utiles que de lumieres, les dernieres attendent qu'une lumiere se libere). Chaque lumiere suit sa
 * porte par sa position (construire ou perdre une porte ne fait plus sauter les autres lumieres).
 *
 * Budget : la scene compte deja une PointLight par camp neutre et le reservoir des boules de feu ; ce module en
 * ajoute 1 + GATE_LIGHT_POOL, quel que soit le nombre de portes (nombre constant : aucune recompilation des
 * materiaux). Si le nombre de sources augmente encore, passer par l'approximation shader (A5).
 */
const LIGHT_COLOR = 0xffa040;
// Proposition d'essai `?ambiance=` (render/ambiance.ts, `warm`) : foyers du village plus presents ; 1 sans ambiance.
const LIGHT_INTENSITY = 9 * (ambiance()?.warm.intensity ?? 1);
const LIGHT_DISTANCE = 7 * (ambiance()?.warm.distance ?? 1);
const LIGHT_DECAY = 2;
/** Feu de camp : position locale devant l'Hotel de ville (+Z local = facade ; emprise 4 x 4, bord a
 *  2) : 1 case devant le bord, sous l'axe du CLOCHER (2026-11-08, demande d'Antoine : le feu etait
 *  trop a gauche, a x = -1,9). Mesure sur le modele `blue_townhall` : fleche du clocher a x local
 *  +0,78 (z +0,5), marches et porte a gauche de l'axe (x -0,92 a -0,02, socle jusqu'a +0,47) ; a
 *  x = +0,8 le feu (rayon ~0,5) est a droite des marches, hors du socle, a plus de 3 cases du point
 *  d'apparition du Heros (x -2,4, z +2,4) et de l'Auberge (x -0,7, z +6,4 ; depuis G79, agrandie et
 *  decalee vers la palissade pour degager la flamme : environ x +0,7, z +7,8). Ni collision ni
 *  pathfinding : decor pur. */
const CAMPFIRE_LOCAL = { x: 0.8, z: 3.0 };
/** Lumiere d'une porte : centre de la paire de torches, hauteur de leurs flammes (render/palisade.ts :
 *  base a 1,0 + coeur de flamme 0,85). */
const GATE_LIGHT_HEIGHT = 1.85;
/** Rayon (monde) de la brume eclairee (render/groundMist.ts, setMistLights). */
const MIST_RADIUS = 5;
/** Reservoir de lumieres de portes (G81 : 4, les quatre portes du camp de depart) et vitesse du fondu (par
 *  seconde). */
const GATE_LIGHT_POOL = 4;
const GATE_FADE_SPEED = 3;

interface GateLight {
  light: THREE.PointLight;
  /** Indice de la porte eclairee dans `gates`, ou -1. */
  anchor: number;
  /** Position de cette porte (cle de syncGates) : la lumiere la retrouve quand la liste change. */
  anchorKey: string;
  fade: number;
}

const gateKey = (s: WallSegment): string => `${s.ax.toFixed(2)},${s.az.toFixed(2)},${s.bx.toFixed(2)},${s.bz.toFixed(2)}`;

export class WarmLights {
  readonly group = new THREE.Group();
  /** `gain`, `scale` (ESSAI, place du village) : intensite relative et agrandissement du foyer (1 : jeu). */
  private campfire: { root: THREE.Group; light: THREE.PointLight; phase: number; seed: number; gain: number; scale: number } | null = null;
  /** Portes vivantes : centre monde, hauteur de la lumiere et cle (position du segment). ESSAI (suite de G84) :
   *  graines des deux torches de la porte (leur position monde) et vacillement de l'image (moyenne des deux). */
  private gates: { x: number; y: number; z: number; key: string; seeds: [number, number]; flicker: number }[] = [];
  private gatesKey = '';
  /** Foyers allumes des batiments du joueur (syncHearths), par cle de batiment. */
  private readonly hearths = new Map<string, THREE.Group>();
  private readonly gateLights: GateLight[] = [];
  private focus = { x: 0, z: 0 };
  /** Champ de la camera de l'image (setFocus) ; null : choix par distance au point vise seulement. */
  private frustum: THREE.Frustum | null = null;
  private readonly viewProjection = new THREE.Matrix4();
  private readonly reach = new THREE.Sphere(new THREE.Vector3(), LIGHT_DISTANCE);
  private time = 0;
  private flicker = 1;
  /** Cycle jour/nuit (2026-12-05, render/dayNight.ts) : foyers renforces la nuit (intensite et portee de « Sous-bois de
   *  nuit », render/ambiance.ts `warm`) ; 1 le jour et sous une ambiance d'essai (deja comprise). */
  private boost = 1;

  /** Facteur de nuit (0 jour, 1 nuit) : intensite et portee des foyers. Sans effet sous une ambiance d'essai. */
  setNightFactor(factor: number): void {
    if (ambiance()) return;
    const f = Math.min(1, Math.max(0, factor));
    const warm = AMBIANCE_SETTINGS['sousbois-nuit'].warm;
    this.boost = 1 + (warm.intensity - 1) * f;
    const distance = LIGHT_DISTANCE * (1 + (warm.distance - 1) * f);
    this.reach.radius = distance;
    if (this.campfire) this.campfire.light.distance = distance;
    for (const gl of this.gateLights) gl.light.distance = distance;
  }

  constructor() {
    for (let i = 0; i < GATE_LIGHT_POOL; i++) {
      const light = new THREE.PointLight(LIGHT_COLOR, 0, LIGHT_DISTANCE, LIGHT_DECAY);
      light.castShadow = false;
      shareLightWithOverlays(light);
      // Toujours dans la scene (intensite nulle au repos) : nombre de lumieres constant.
      this.group.add(light);
      this.gateLights.push({ light, anchor: -1, anchorKey: '', fade: 0 });
    }
  }

  /** Pose le feu de camp pour la disposition du camp de depart ; rien sans Hotel de ville. */
  place(layout: StartingBaseLayout | null): void {
    this.clear();
    const townhall = layout?.buildings.find((b) => b.buildingId === 'townhall');
    if (!townhall) return;
    // Point local (lx, lz) d'un batiment en monde (convention core/orientedBox.ts).
    // ESSAI (place du village, config/startingBase.ts `campfire`) : feu fixe dans le monde et foyer agrandi ; la
    // lumiere suit (portee a l'echelle du foyer, un peu plus vive), comme la brume eclairee (sources()).
    const fixe = layout?.campfire;
    // BATIMENTS D'ATELIER (`batiments=atelier`, 2026-11-28) : le feu se pose sur l'ancre `foyer` du modele de l'Hotel de
    // ville (repere du batiment), que l'atelier permet de deplacer ; le batiment, lui, reste a la place du camp.
    const foyer = atelierModelOf('townhall')?.ancres.foyer;
    const local = foyer ? { x: foyer.x, z: foyer.z } : fixe ? null : CAMPFIRE_LOCAL;
    const x = local ? townhall.x + local.x * Math.cos(townhall.rotationY) + local.z * Math.sin(townhall.rotationY) : fixe!.x;
    const z = local ? townhall.z - local.x * Math.sin(townhall.rotationY) + local.z * Math.cos(townhall.rotationY) : fixe!.z;
    const scale = fixe?.scale ?? 1;
    const gain = scale !== 1 ? 1.12 : 1;
    const fire = buildCampfire();
    fire.group.position.set(x, surfaceY(x, z), z);
    fire.group.rotation.y = townhall.rotationY;
    if (scale !== 1) fire.group.scale.setScalar(scale);
    const light = new THREE.PointLight(LIGHT_COLOR, LIGHT_INTENSITY * gain, LIGHT_DISTANCE * scale, LIGHT_DECAY);
    light.castShadow = false;
    shareLightWithOverlays(light);
    light.position.y = fire.flameY;
    fire.group.add(light);
    this.group.add(fire.group);
    // Scintillement cosmetique (Math.random permis cote rendu).
    this.campfire = { root: fire.group, light, phase: Math.random() * 6.28, seed: fireSeed(x, z), gain, scale };
  }

  /** Portes de palissade vivantes du joueur (segments A -> B), chaque image (main.ts) : ancres des
   *  lumieres et sources de brume. Rien a faire si la liste n'a pas change. */
  syncGates(gates: readonly WallSegment[]): void {
    const keys = gates.map(gateKey);
    const key = keys.join('|');
    if (key === this.gatesKey) return;
    this.gatesKey = key;
    this.gates = gates.map((s, i) => {
      const x = (s.ax + s.bx) / 2;
      const z = (s.az + s.bz) / 2;
      const [ta, tb] = gateTorchPositions(s);
      return { x, z, y: surfaceY(x, z) + GATE_LIGHT_HEIGHT, key: keys[i]!, seeds: [fireSeed(ta.x, ta.z), fireSeed(tb.x, tb.z)] as [number, number], flicker: 1 };
    });
    // Chaque lumiere retrouve SA porte (par position) ; porte disparue : lumiere liberee.
    for (const gl of this.gateLights) {
      if (gl.anchor < 0) continue;
      gl.anchor = keys.indexOf(gl.anchorKey);
      if (gl.anchor < 0) { gl.anchorKey = ''; gl.fade = 0; }
    }
  }

  /** Batiments du joueur TERMINES et vivants (main.ts, chaque image ; centre et rotation de l'emprise) : ceux dont le
   *  modele d'atelier a une ancre `foyer` (2026-11-29 : Forge ; l'Hotel de ville a son feu de camp, place) recoivent
   *  braises et flammes sur cette ancre (render/fireProps.ts buildHearthFire), sans lumiere ; retires avec le batiment. */
  syncHearths(buildings: readonly { key: string; buildingId: string; x: number; z: number; rotationY: number }[]): void {
    const seen = new Set<string>();
    for (const b of buildings) {
      if (b.buildingId === 'townhall') continue;
      const foyer = atelierModelOf(b.buildingId)?.ancres.foyer;
      if (!foyer) continue;
      seen.add(b.key);
      if (this.hearths.has(b.key)) continue;
      const fire = buildHearthFire();
      const c = Math.cos(b.rotationY), s = Math.sin(b.rotationY);
      // Point local de l'ancre en monde (convention core/orientedBox.ts), a la hauteur du batiment pose.
      fire.position.set(b.x + foyer.x * c + foyer.z * s, surfaceY(b.x, b.z) + foyer.y, b.z - foyer.x * s + foyer.z * c);
      fire.rotation.y = b.rotationY;
      this.group.add(fire);
      this.hearths.set(b.key, fire);
    }
    for (const [key, fire] of this.hearths) {
      if (seen.has(key)) continue;
      this.group.remove(fire);
      disposeFireProp(fire);
      this.hearths.delete(key);
    }
  }

  /** Point vise par la camera et, si fournie, camera de l'image : portes dont la lumiere atteint le cadre. */
  setFocus(x: number, z: number, camera?: THREE.Camera): void {
    this.focus.x = x;
    this.focus.z = z;
    if (!camera) {
      this.frustum = null;
      return;
    }
    camera.updateMatrixWorld();
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum ??= new THREE.Frustum();
    this.frustum.setFromProjectionMatrix(this.viewProjection);
  }

  /** Vrai si la lumiere de la porte (sphere de portee) atteint le champ de la camera. */
  private reaches(g: { x: number; y: number; z: number }): boolean {
    if (!this.frustum) return true;
    this.reach.center.set(g.x, g.y, g.z);
    return this.frustum.intersectsSphere(this.reach);
  }

  /** Scintillement, horloge des flammes, affectation des lumieres de portes (rendu seulement). */
  animate(realDt: number): void {
    this.time += realDt;
    tickFlames(realDt);
    this.flicker = 0.88 + 0.1 * Math.sin(this.time * 10) + Math.random() * 0.04;
    if (this.campfire) this.campfire.light.intensity = LIGHT_INTENSITY * this.boost * this.campfire.gain * (0.88 + 0.1 * Math.sin(this.time * 10 + this.campfire.phase) + Math.random() * 0.04);
    // ESSAI (suite de G84, etat `feu`) : chaque source suit le vacillement de SA flamme (render/fireProps.ts : meme
    // formule que le shader des flammes, meme horloge, graine tiree de la position du foyer). Une porte : moyenne de
    // ses deux torches. Ni tirage par image, ni rythme commun : le foyer et les portes ne montent plus ensemble.
    const essaiFeu = ESSAI_G84 && ESSAI_ETAT.feu > 0;
    if (essaiFeu) {
      const t = flameTime();
      if (this.campfire) this.campfire.light.intensity = LIGHT_INTENSITY * this.boost * this.campfire.gain * 0.9 * fireFlicker(t, this.campfire.seed, 1);
      for (const g of this.gates) g.flicker = 0.9 * 0.5 * (fireFlicker(t, g.seeds[0], 0) + fireFlicker(t, g.seeds[1], 0));
    }
    // Portes utiles d'abord (leur lumiere atteint le cadre), puis par distance au point vise : les
    // GATE_LIGHT_POOL premieres sont voulues. Une lumiere garde sa porte tant que celle-ci est voulue ou que
    // sa lumiere atteint encore le cadre (jamais d'echange entre deux portes visibles). Une lumiere qui
    // n'atteint plus le cadre est liberee aussitot (rien de visible ne change) et va a la premiere porte
    // voulue sans lumiere, allumee en fondu. Sans camera (setFocus sans champ) : extinction en fondu.
    const ranked = this.gates.map((g, i) => ({ i, seen: this.reaches(g), d: Math.hypot(g.x - this.focus.x, g.z - this.focus.z) }))
      .sort((a, b) => Number(b.seen) - Number(a.seen) || a.d - b.d);
    const wanted = new Set(ranked.slice(0, GATE_LIGHT_POOL).map((r) => r.i));
    const seen = new Set(this.frustum ? ranked.filter((r) => r.seen).map((r) => r.i) : []);
    const held = new Set<number>();
    for (const gl of this.gateLights) {
      if (gl.anchor < 0) continue;
      if (wanted.has(gl.anchor) || seen.has(gl.anchor)) {
        gl.fade = Math.min(1, gl.fade + realDt * GATE_FADE_SPEED);
        held.add(gl.anchor);
      } else if (this.frustum) {
        gl.fade = 0; gl.anchor = -1; gl.anchorKey = '';
      } else {
        gl.fade -= realDt * GATE_FADE_SPEED;
        if (gl.fade <= 0) { gl.fade = 0; gl.anchor = -1; gl.anchorKey = ''; } else held.add(gl.anchor);
      }
    }
    for (const gl of this.gateLights) {
      if (gl.anchor >= 0) continue;
      const next = ranked.find((r) => wanted.has(r.i) && !held.has(r.i));
      if (!next) continue;
      gl.anchor = next.i;
      gl.anchorKey = this.gates[next.i]!.key;
      gl.fade = 0;
      held.add(next.i);
    }
    for (const gl of this.gateLights) {
      const g = gl.anchor >= 0 ? this.gates[gl.anchor] : undefined;
      if (g) gl.light.position.set(g.x, g.y, g.z);
      gl.light.intensity = g ? LIGHT_INTENSITY * this.boost * (essaiFeu ? g.flicker : this.flicker) * gl.fade : 0;
    }
  }

  /** Sources pour la brume et les nappes (render/groundMist.ts, setMistLights) : feu de camp et
   *  chaque porte vivante (qu'elle porte une PointLight ou non). */
  sources(): MistLightSource[] {
    const color = new THREE.Color(LIGHT_COLOR);
    const out: MistLightSource[] = [];
    if (this.campfire) {
      const p = new THREE.Vector3();
      this.campfire.light.getWorldPosition(p);
      out.push({ x: p.x, y: p.y, z: p.z, radius: MIST_RADIUS * this.campfire.scale, color, level: this.campfire.light.intensity / LIGHT_INTENSITY });
    }
    const essaiFeu = ESSAI_G84 && ESSAI_ETAT.feu > 0;
    for (const g of this.gates) out.push({ x: g.x, y: g.y, z: g.z, radius: MIST_RADIUS, color, level: essaiFeu ? g.flicker : this.flicker });
    return out;
  }

  /** Controles (essai) : intensite de chaque lumiere allumee, rapportee a la valeur de base (foyer, puis portes). */
  levels(): { foyer: number | null; portes: number[] } {
    return { foyer: this.campfire ? this.campfire.light.intensity / LIGHT_INTENSITY : null, portes: this.gateLights.filter((g) => g.anchor >= 0).map((g) => g.light.intensity / LIGHT_INTENSITY) };
  }

  /** Comptes pour les controles : PointLight presentes et allumees, portes connues. */
  stats(): { pointLights: number; litLights: number; gates: number; campfire: boolean } {
    const lights = [...this.gateLights.map((g) => g.light), ...(this.campfire ? [this.campfire.light] : [])];
    return { pointLights: lights.length, litLights: lights.filter((l) => l.intensity > 0).length, gates: this.gates.length, campfire: !!this.campfire };
  }

  clear(): void {
    if (this.campfire) {
      this.group.remove(this.campfire.root);
      disposeFireProp(this.campfire.root);
      this.campfire = null;
    }
    this.gates = [];
    this.gatesKey = '';
    for (const gl of this.gateLights) { gl.anchor = -1; gl.anchorKey = ''; gl.fade = 0; gl.light.intensity = 0; }
  }
}
