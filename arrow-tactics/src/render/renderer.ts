import * as THREE from 'three';
import { FogOfWarPass, GAMEPLAY_OVERLAY_LAYER, shareLightWithOverlays, type FogOfWar } from './fogOfWar';
import { CAMERA } from '../config/constants';
import { clamp, degToRad } from '../core/math';
import { createBackgroundVeil, type AtmosphereSettings, type LookSettings } from './look';
import type { VisualPresetSettings } from './visualPreset';
import { AMBIANCE_SETTINGS, ambiance } from './ambiance';

/** Distance camera -> point vise. En orthographique elle n'affecte pas la taille : on la garde
 *  grande pour que rien ne soit jamais coupe par le plan proche. Sert aussi de zero a la brume. */
const CAMERA_DISTANCE = 120;
/** Brume neutralisee : debut hors de portee du plan lointain. L'objet Fog reste en place, pour ne
 *  recompiler aucun shader en entrant dans l'editeur ou en en sortant. */
const ATMOSPHERE_OFF_NEAR = 1e6;

// Ombres portees du soleil (Renderer.fitShadow, 2026-11-20). Valeurs PROVISOIRES, rendu a juger par Antoine.
/** Cote de la carte d'ombre (texels), inchange. Avant : boite fixe de ± 20,8 cases (49 texels par case) ;
 *  la boite couvre maintenant toute la vue (a hauteur de jeu : ~± 28 x ± 38 cases). 3072 essaye : +2 ms
 *  de GPU par image et 42 Mo de plus, pour un gain peu visible a cette hauteur. */
const SHADOW_MAP_SIZE = 2048;
/** Tranche de hauteurs (cases) qui recoit des ombres : sol le plus bas, cime la plus haute (mesure, graine
 *  12345 x20 : -1,1 et 5,6). */
const SHADOW_RECEIVER_MIN_Y = -1.5;
const SHADOW_RECEIVER_MAX_Y = 6;
/** Plus haut point d'un objet qui porte une ombre (cases), avec de la marge. */
const SHADOW_CASTER_MAX_Y = 9;
/** Marge autour du sol visible (cases) et de part et d'autre de la profondeur (cases). */
const SHADOW_MARGIN = 1;
const SHADOW_DEPTH_PAD = 2;
/** Rapport entre deux tailles successives de la boite d'ombre. */
const SHADOW_SIZE_STEP = 1.1;
/** Biais de profondeur, en texels de la carte d'ombre (0,0012 x 79 cases de profondeur pour des texels de
 *  0,0203 case : le reglage d'avant). */
const SHADOW_BIAS_TEXELS = 4.7;
/** Vue eloignee : ombres entieres au-dessus de START pixels d'ecran par case, absentes sous END ; sous
 *  SHADOW_FADE_CUTOFF d'intensite, la carte d'ombre n'est plus calculee (ecart invisible, passe entiere economisee). */
const SHADOW_FADE_START_PX = 11;
const SHADOW_FADE_END_PX = 7;
const SHADOW_FADE_CUTOFF = 0.04;

/** Marges en pixels CSS entre les bords de la fenetre et la zone libre. */
export interface ViewportInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Emprise au sol a cadrer, plus une hauteur pour les objets poses. */
export interface FrameBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

/** Marges en pixels CSS, par cote, entre la zone d'affichage et l'emprise cadree. */
export interface FrameMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Corrige un point vise propose (x, z) ; null = aucune limite. */
export type CameraTargetConstraint = (x: number, z: number) => { x: number; z: number } | null;

export interface CameraViewState {
  yawDeg: number;
  pitchDeg: number;
  viewHeight: number;
  targetX: number;
  targetZ: number;
}

/**
 * Camera orthographique inclinee.
 *
 * Pourquoi de la 3D pour un jeu qui ressemble a de la 2D isometrique : la
 * direction artistique est en boites, donc on utilise de vrais volumes. Le
 * tri de profondeur devient gratuit (le GPU s'en charge), la visee souris
 * devient un raycast exact sur le sol, et faire pivoter un chevalier qui
 * charge devient trivial. En 2D isometrique, ces trois choses coutent cher.
 */
export class Renderer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera();
  /** Secousse de la camera (2026-12-01, impact du tir brutal de la Baliste) : decalage bref dans le plan de l'ecran,
   *  pose avant le rendu de l'image et retire juste apres (la visee et la selection lisent la camera sans secousse). */
  private shakeState = { amplitude: 0, seconds: 0, left: 0, last: 0 };
  readonly renderer: THREE.WebGLRenderer;
  private fog: FogOfWar | null = null;
  private fogPass: FogOfWarPass | null = null;
  /** Brume atmospherique (enableAtmosphere), sans rapport avec le brouillard de guerre : purement
   *  visuelle, elle ne lit ni n'ecrit aucune donnee de vision. */
  private atmosphere: AtmosphereSettings | null = null;
  private atmosphereActive = false;
  /** Cycle jour/nuit (2026-12-05, render/dayNight.ts) : eclairage du JOUR (preset courant, releve par
   *  applyVisualPreset ; null sous une ambiance d'essai `?ambiance=`, qui garde la main) et facteur de nuit applique
   *  (0 jour, 1 nuit : eclairage de « Sous-bois de nuit », render/ambiance.ts). */
  private dayLight: { hemiSky: THREE.Color; hemiGround: THREE.Color; hemi: number; sunColor: THREE.Color; sun: number; fillColor: THREE.Color; fill: number } | null = null;
  private nightFactor = 0;

  /** Reglages de camera modifiables au clavier pour trouver le bon angle. */
  yawDeg = CAMERA.yawDeg;
  pitchDeg = CAMERA.pitchDeg;
  viewHeight = CAMERA.viewHeight;

  private readonly target = new THREE.Vector3(0, 0, 0);
  private readonly hemisphere: THREE.HemisphereLight;
  private readonly fill: THREE.DirectionalLight;
  private readonly sun: THREE.DirectionalLight;

  /** Zone d'affichage logique (editeur, E6) : marges en pixels CSS de la
   *  fenetre, occupees par des panneaux. null = toute la fenetre (jeu). */
  private viewportInsets: ViewportInsets | null = null;
  /** Plafond de dezoom courant : celui du jeu, releve par frameBox quand une
   *  carte d'editeur ne tient pas dans CAMERA.maxViewHeight. */
  private maxViewHeight = CAMERA.maxViewHeight;
  /** Portee de profondeur supplementaire (cases, 2026-11-18, apercu du grand monde dans l'editeur) :
   *  la camera recule d'autant et le plan lointain s'eloigne du double. Avec 0 (jeu, editeur
   *  ordinaire), distance et plans de coupe d'avant : tout un disque de 420 cases vu de biais
   *  passait sinon en partie derriere la camera (plan proche) ou au-dela du plan lointain. */
  private depthReach = 0;
  /** Emprise cadree par frameBox, recadree au changement de zone tant que
   *  la camera n'a pas ete bougee a la main depuis. */
  private framedBox: FrameBox | null = null;
  private framedMargins: number | FrameMargins = 24;
  private framed = false;
  /** Limite du point vise appliquee au deplacement (pan), voir setTargetConstraint. */
  private targetConstraint: CameraTargetConstraint | null = null;

  /** Niveau global des lumieres de la scene (2026-11-02, demande d'Antoine :
   *  « petite baisse de luminosite globale, subtile ») : multiplie les trois
   *  intensites (ambiance, remplissage, soleil), preset de look compris.
   *  1 avant cette date. Couleurs, ombres et materiaux inchanges. PROVISOIRE. */
  static readonly LIGHT_LEVEL = 0.92;

  constructor(canvas: HTMLCanvasElement) {
    // Reperes de jeu prioritaires (render/fogOfWar.ts) : visibles aussi sans la passe du brouillard.
    this.camera.layers.enable(GAMEPLAY_OVERLAY_LAYER);
    // Scene a l'origine, jamais deplacee (2026-11-18, grand monde) : sa matrice ne force plus le
    // recalcul de tous ses descendants a chaque image ; chaque objet mobile garde sa mise a jour
    // automatique (et celle de ses enfants), un decor fige (freezeStaticTransforms) n'est plus recalcule.
    this.scene.matrixAutoUpdate = false;
    // Matrices monde de la scene mises a jour UNE fois par image, par render() (2026-11-21, KI-88) :
    // WebGLRenderer.render les recalculait a chaque appel, et la scene est rendue deux fois par image
    // (scene principale, puis reperes : FogOfWarPass).
    this.scene.matrixWorldAutoUpdate = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Fond NOIR uni (2026-11-02, demande d'Antoine) : plus d'image de ciel
    // (montagnes, foret, horizon) derriere la carte ronde ; lecture plus
    // nette du brouillard et du bord de la carte. L'ancienne image
    // (public/textures/sky_background.png, 2026-08-10) reste dans le depot,
    // simplement plus chargee. Jeu et editeur partagent ce rendu. Depuis le
    // 2026-11-06, sous la brume atmospherique, le jeu prend la couleur de la
    // brume (setAtmosphereActive) ; l'editeur et les temoins restent en noir.
    this.scene.background = new THREE.Color(0x000000);

    // Lumiere d'ambiance froide par le haut, chaude par le sol : les cubes
    // gardent du volume meme sans texture. Etait descendue a 0.6 pour forcer
    // le contraste sur une tentative de geometrie procedurale, mais Antoine a
    // trouve le resultat trop sombre — remontee proche de l'original. Les
    // rochers/arbres sont maintenant de vrais modeles .glb (voir
    // render/assetLibrary.ts) avec leur propre relief et leurs propres
    // materiaux : ils n'ont pas besoin d'un ambiant faible pour se lire.
    this.hemisphere = new THREE.HemisphereLight(0xbcd4ff, 0x4a5236, 1.0 * Renderer.LIGHT_LEVEL);
    this.scene.add(this.hemisphere);

    // Lumiere de remplissage, opposee au soleil et sans ombre : sans elle,
    // les faces a l'ombre des modeles .glb (rochers, arbres) tombent presque
    // au noir et perdent tout leur relief — signale par Antoine sur les
    // rochers/arbres vus de certains angles. Volontairement faible et froide
    // (l'inverse du soleil chaud) pour rester une "lumiere de ciel" discrete,
    // pas une deuxieme source dramatique : les faces a l'ombre doivent rester
    // plus sombres que les faces eclairees, juste jamais illisibles.
    this.fill = new THREE.DirectionalLight(0xbcd4ff, 0.45 * Renderer.LIGHT_LEVEL);
    this.fill.position.set(10, 10, -8);
    this.scene.add(this.fill);

    this.sun = new THREE.DirectionalLight(0xfff2d6, 1.7 * Renderer.LIGHT_LEVEL);
    this.sun.position.set(-12, 20, 10);
    this.sun.castShadow = true;
    // Carte d'ombre : 1024 -> 2048 (ombres de contact plus nettes entre les blocs empiles d'un meme
    // rocher ou arbre), puis SHADOW_MAP_SIZE le 2026-11-20 avec l'emprise ajustee a la vue (fitShadow),
    // qui regle aussi les limites de la camera d'ombre et le biais a chaque image.
    this.sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    // Memes lumieres dans la passe des reperes que dans la scene principale (fogOfWar.ts, KI-88).
    for (const light of [this.hemisphere, this.fill, this.sun]) shareLightWithOverlays(light);
    // Direction du soleil (fixe) : du sol vers lui.
    this.sunBack.copy(this.sun.position).normalize();

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** Preset de lookdev (render/look.ts, `?look=`), une fois au demarrage :
   *  seuls les reglages presents changent (baseline : aucun). */
  applyLook(look: LookSettings): void {
    if (look.hemisphereIntensity !== undefined) this.hemisphere.intensity = look.hemisphereIntensity * Renderer.LIGHT_LEVEL;
    if (look.sunIntensity !== undefined) this.sun.intensity = look.sunIntensity * Renderer.LIGHT_LEVEL;
    if (look.fillIntensity !== undefined) this.fill.intensity = look.fillIntensity * Renderer.LIGHT_LEVEL;
    if (look.backgroundIntensity !== undefined) this.scene.backgroundIntensity = look.backgroundIntensity;
    if (look.backgroundVeil) this.scene.add(createBackgroundVeil(look.backgroundVeil));
  }

  /** Lumieres d'un preset visuel (render/visualPreset.ts ; `atmospheric` = rendu officiel), apres
   *  applyLook, et a chaque entree/sortie de l'editeur (main.ts : l'editeur garde les lumieres
   *  officielles) : couleurs et intensites des trois lumieres (LIGHT_LEVEL compris). La brume du
   *  preset passe par enableAtmosphere (main.ts, `?atmosphere=clear` la retire). */
  applyVisualPreset(preset: VisualPresetSettings): void {
    this.hemisphere.color.set(preset.hemisphere.sky);
    this.hemisphere.groundColor.set(preset.hemisphere.ground);
    this.hemisphere.intensity = preset.hemisphere.intensity * Renderer.LIGHT_LEVEL;
    this.sun.color.set(preset.sun.color);
    this.sun.intensity = preset.sun.intensity * Renderer.LIGHT_LEVEL;
    this.fill.color.set(preset.fill.color);
    this.fill.intensity = preset.fill.intensity * Renderer.LIGHT_LEVEL;
    // Proposition d'essai `?ambiance=` (render/ambiance.ts) : couleurs des trois lumieres, intensites du preset
    // multipliees. Sans ambiance : rien, sinon l'eclairage du jour du cycle jour/nuit (2026-12-05).
    const a = ambiance();
    if (!a) {
      this.dayLight = {
        hemiSky: this.hemisphere.color.clone(), hemiGround: this.hemisphere.groundColor.clone(), hemi: this.hemisphere.intensity,
        sunColor: this.sun.color.clone(), sun: this.sun.intensity, fillColor: this.fill.color.clone(), fill: this.fill.intensity,
      };
      this.applyNight();
      return;
    }
    this.dayLight = null;
    this.hemisphere.color.set(a.light.hemisphereSky);
    this.hemisphere.groundColor.set(a.light.hemisphereGround);
    this.hemisphere.intensity *= a.light.hemisphere;
    this.sun.color.set(a.light.sunColor);
    this.sun.intensity *= a.light.sun;
    this.fill.color.set(a.light.fillColor);
    this.fill.intensity *= a.light.fill;
  }

  /** Eclairement d'un sol plat a decouvert (lineaire, divise par pi : ce que
   *  multiplie l'albedo d'un materiau Lambert), lumieres et preset courants :
   *  vignettes de l'outil Surface (render/groundLook.ts). */
  groundIrradiance(): [number, number, number] {
    const sum = this.hemisphere.color.clone().multiplyScalar(this.hemisphere.intensity);
    for (const light of [this.sun, this.fill]) {
      const up = light.position.clone().sub(light.target.position).normalize().y;
      sum.add(light.color.clone().multiplyScalar(light.intensity * Math.max(0, up)));
    }
    return [sum.r / Math.PI, sum.g / Math.PI, sum.b / Math.PI];
  }

  /** Tampon de rendu a la taille CSS × devicePixelRatio, ET taille
   *  d'affichage du canvas fixee a la taille CSS de la fenetre : sans cette
   *  derniere (ancien `setSize(w, h, false)`), le canvas s'affichait a la
   *  taille de son tampon des que l'echelle Windows depassait 100 % (125 %,
   *  150 %…), donc agrandi et rogne en bas a droite, alors que projections,
   *  cadrage et clics raisonnent en pixels CSS. */
  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.updateCamera();
  }

  adjustYaw(delta: number): void {
    this.framed = false;
    this.yawDeg = (this.yawDeg + delta + 360) % 360;
    this.updateCamera();
  }

  adjustPitch(delta: number): void {
    this.framed = false;
    this.pitchDeg = clamp(this.pitchDeg + delta, CAMERA.minPitchDeg, CAMERA.maxPitchDeg);
    this.updateCamera();
  }

  /** Portee de profondeur supplementaire (voir depthReach) ; 0 : reglage du jeu. */
  setDepthReach(reach: number): void {
    this.depthReach = Math.max(0, reach);
    this.updateCamera();
  }

  /** Hauteur de vue courante et plafond de dezoom (apercu de l'editeur : zoom proportionnel). */
  zoomRange(): { viewHeight: number; min: number; max: number } {
    return { viewHeight: this.viewHeight, min: CAMERA.minViewHeight, max: this.maxViewHeight };
  }

  adjustZoom(delta: number): void {
    this.framed = false;
    this.viewHeight = clamp(this.viewHeight + delta, CAMERA.minViewHeight, this.maxViewHeight);
    this.updateCamera();
  }

  /** Etat complet de la vue, pour la restituer telle quelle (voir
   *  setViewState) : l'editeur ne modifie pas le cadrage du jeu. */
  getViewState(): CameraViewState {
    return { yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, viewHeight: this.viewHeight, targetX: this.target.x, targetZ: this.target.z };
  }

  setViewState(state: CameraViewState): void {
    this.framed = false;
    this.yawDeg = state.yawDeg;
    this.pitchDeg = state.pitchDeg;
    this.viewHeight = state.viewHeight;
    this.target.set(state.targetX, 0, state.targetZ);
    this.updateCamera();
  }

  /** Limite le cadrage a une partie de la fenetre (editeur) : le point vise
   *  s'affiche au centre de cette zone et viewHeight y designe la hauteur de
   *  monde visible. null revient a toute la fenetre (jeu), plafond de dezoom
   *  du jeu compris. Le frustum couvre toujours tout le canvas : raycast et
   *  projections restent exacts sans changement. */
  setViewportInsets(insets: ViewportInsets | null): void {
    this.viewportInsets = insets;
    if (!insets) {
      this.maxViewHeight = CAMERA.maxViewHeight;
      this.viewHeight = Math.min(this.viewHeight, this.maxViewHeight);
      this.framedBox = null;
      this.framed = false;
    }
    if (this.framed && this.framedBox) this.frameBox(this.framedBox, this.framedMargins);
    else this.updateCamera();
  }

  /** Limite le point vise pendant les deplacements a la souris (pan) : la
   *  contrainte recoit le point propose et renvoie le point corrige, ou
   *  null pour le laisser libre. null retire toute limite. */
  setTargetConstraint(constraint: CameraTargetConstraint | null): void {
    this.targetConstraint = constraint;
  }

  /**
   * Cadre une emprise du monde dans la zone d'affichage, avec des marges en
   * pixels CSS (une valeur pour les quatre cotes, ou une par cote pour
   * laisser la place au HUD), sans changer l'orientation ni l'inclinaison :
   * seuls le point vise et le zoom sont calcules. L'emprise reste cadree au
   * redimensionnement ou au changement de zone, jusqu'au prochain geste de
   * camera.
   *
   * Tout est calcule dans les dimensions CSS de la zone d'affichage (celles
   * des projections et du raycast), jamais en pixels physiques : le resultat
   * ne depend ni de devicePixelRatio ni de la taille du tampon de rendu.
   */
  frameBox(box: FrameBox, margins: number | FrameMargins = 24): void {
    const m = typeof margins === 'number' ? { top: margins, right: margins, bottom: margins, left: margins } : margins;
    this.target.set(0, 0, 0);
    this.updateCamera();
    this.camera.updateMatrixWorld();
    const view = this.camera.matrixWorldInverse;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const p = new THREE.Vector3();
    for (const x of [box.minX, box.maxX]) {
      for (const y of [0, box.height]) {
        for (const z of [box.minZ, box.maxZ]) {
          p.set(x, y, z).applyMatrix4(view);
          minX = Math.min(minX, p.x);
          maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y);
          maxY = Math.max(maxY, p.y);
        }
      }
    }
    const { width, height } = this.viewportSize();
    const usableW = Math.max(width - m.left - m.right, 1);
    const usableH = Math.max(height - m.top - m.bottom, 1);
    const worldPerPixel = Math.max((maxX - minX) / usableW, (maxY - minY) / usableH, 1e-3);
    const fitted = worldPerPixel * height;
    this.maxViewHeight = Math.max(CAMERA.maxViewHeight, fitted);
    this.viewHeight = clamp(fitted, CAMERA.minViewHeight, this.maxViewHeight);

    // Le centre de l'emprise doit tomber au centre de la zone utile (hors
    // marges), pas au point vise : en jeu, le frustum est decale de
    // CAMERA.verticalFrameOffset (le point vise s'affiche plus bas que le
    // centre de l'ecran), et des marges inegales deplacent encore ce centre.
    // Ecart voulu, en coordonnees camera, entre le centre de l'emprise et
    // le point vise.
    const unitsPerPixel = this.viewHeight / height;
    const frustumCenterY = this.viewportInsets ? 0 : CAMERA.verticalFrameOffset;
    const desiredX = ((m.left - m.right) / 2) * unitsPerPixel;
    const desiredY = frustumCenterY - ((m.top - m.bottom) / 2) * unitsPerPixel;

    // Point du sol vise : on part de ce point en coordonnees camera et on
    // glisse le long de l'axe de vue (sans effet a l'ecran en
    // orthographique) jusqu'au plan y = 0.
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    const center = right.multiplyScalar((minX + maxX) / 2 - desiredX).add(up.multiplyScalar((minY + maxY) / 2 - desiredY));
    center.addScaledVector(forward, -center.y / forward.y);
    this.target.set(center.x, 0, center.z);
    this.framedBox = box;
    this.framedMargins = margins;
    this.framed = true;
    this.updateCamera();
  }

  resetCamera(yawDeg: number = CAMERA.yawDeg, viewHeight: number = CAMERA.viewHeight): void {
    this.framed = false;
    this.yawDeg = yawDeg;
    this.pitchDeg = CAMERA.pitchDeg;
    this.viewHeight = viewHeight;
    this.target.set(0, 0, 0);
    this.updateCamera();
  }

  /**
   * Deplace le point vise (2026-08-11, demande d'Antoine : "pouvoir deplacer
   * la camera du plateau... pour aller admirer certains details de la
   * bataille", clic droit + gauche maintenus, voir main.ts). Traduit un
   * glisser en pixels ecran en un deplacement sur le plan du sol (target.y
   * reste toujours 0), dans le repere de la camera actuelle (right/forward
   * au sol, tournes par le yaw) plutot qu'en x/z monde bruts — sinon le sens
   * du glisser s'inverserait selon l'angle de vue actuel.
   *
   * Approximation ASSUMEE : la composante verticale (dy) n'est pas corrigee
   * par l'inclinaison (pitch) pour garder le calcul simple — un vrai
   * verrouillage "le point sous le curseur ne bouge pas" demanderait de
   * diviser par sin(pitch), ce qui amplifie fortement le glisser a faible
   * inclinaison. Suffisant pour un simple "regarder autour", pas une vraie
   * poignee de plan comme un logiciel de CAO.
   */
  pan(dxPixels: number, dyPixels: number): void {
    this.framed = false;
    const scale = this.viewHeight / Math.max(this.viewportSize().height, 1);
    const yaw = degToRad(this.yawDeg);
    // Vecteurs au sol du repere camera (voir derivation dans le commentaire
    // de classe) : right est perpendiculaire a la direction de vue projetee
    // au sol, forwardGround est cette direction elle-meme (camera -> cible).
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);

    const x = this.target.x - dxPixels * scale * rightX + dyPixels * scale * forwardX;
    const z = this.target.z - dxPixels * scale * rightZ + dyPixels * scale * forwardZ;
    const limited = this.targetConstraint?.(x, z) ?? null;
    this.target.set(limited?.x ?? x, 0, limited?.z ?? z);
    this.updateCamera();
  }

  /** Dimensions en pixels de la zone d'affichage logique. */
  private viewportSize(): { width: number; height: number } {
    const i = this.viewportInsets;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!i) return { width: w, height: h };
    return { width: Math.max(w - i.left - i.right, 1), height: Math.max(h - i.top - i.bottom, 1) };
  }

  private updateCamera(): void {
    const insets = this.viewportInsets;
    if (insets) {
      // Editeur : frustum sur tout le canvas, mais decentre pour que le point
      // vise tombe au centre de la zone libre, a l'echelle de cette zone.
      const w = window.innerWidth;
      const h = window.innerHeight;
      const scale = this.viewHeight / this.viewportSize().height;
      const centerX = insets.left + (w - insets.left - insets.right) / 2;
      const centerY = insets.top + (h - insets.top - insets.bottom) / 2;
      this.camera.left = -centerX * scale;
      this.camera.right = (w - centerX) * scale;
      this.camera.top = centerY * scale;
      this.camera.bottom = -(h - centerY) * scale;
    } else {
      const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
      const halfH = this.viewHeight / 2;
      const halfW = halfH * aspect;

      // Decalage vertical du cadrage (CAMERA.verticalFrameOffset) : ajoute a
      // top ET bottom, donc le point vise (target) glisse plus BAS a l'ecran
      // sans changer le zoom (top-bottom, donc la hauteur de monde visible,
      // reste inchange) ni le point 3D regarde.
      this.camera.left = -halfW;
      this.camera.right = halfW;
      this.camera.top = halfH + CAMERA.verticalFrameOffset;
      this.camera.bottom = -halfH + CAMERA.verticalFrameOffset;
    }
    this.camera.near = 0.1;
    this.camera.far = 400 + 2 * this.depthReach;

    const distance = CAMERA_DISTANCE + this.depthReach;
    const yaw = degToRad(this.yawDeg);
    const pitch = degToRad(this.pitchDeg);
    const horizontal = Math.cos(pitch) * distance;

    this.camera.position.set(
      this.target.x + Math.sin(yaw) * horizontal,
      Math.sin(pitch) * distance,
      this.target.z + Math.cos(yaw) * horizontal,
    );
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
  }

  /** Brouillard de guerre (render/fogOfWar.ts) a appliquer au rendu, ou null. */
  setFogOfWar(fog: FogOfWar | null): void {
    this.fog = fog;
    if (fog && !this.fogPass) this.fogPass = new FogOfWarPass();
  }

  /**
   * Brume atmospherique lineaire (THREE.Fog), une fois au demarrage et avant tout rendu, a activer
   * ensuite par setAtmosphereActive. Sans appel : ni brume, ni shader avec brouillard, fond noir.
   * Les materiaux non eclaires (anneaux, fantomes au sol, barres, effets, etincelles) en sont exclus,
   * tous d'un coup : ce sont des reperes de jeu ou de la lumiere, et sur un melange additif la
   * couleur de brume dessinerait un halo gris.
   */
  enableAtmosphere(settings: AtmosphereSettings): void {
    // Proposition d'essai `?ambiance=` (render/ambiance.ts) : sa brume de distance et son fond remplacent ceux du preset.
    settings = ambiance()?.atmosphere ?? settings;
    this.atmosphere = settings;
    this.scene.fog = new THREE.Fog(settings.color, ATMOSPHERE_OFF_NEAR, ATMOSPHERE_OFF_NEAR * 2);
    for (const name of ['basic', 'dashed', 'points', 'sprite'] as const) {
      const shader = THREE.ShaderLib[name];
      shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', '');
    }
  }

  /** Cycle jour/nuit (2026-12-05, render/dayNight.ts) : facteur de nuit (0 jour, 1 nuit). Lumieres, brume de distance
   *  et fond passent de l'eclairage du preset a celui de « Sous-bois de nuit » ; sans effet sous une ambiance d'essai. */
  setNightFactor(factor: number): void {
    const f = Math.min(1, Math.max(0, factor));
    if (f === this.nightFactor) return;
    this.nightFactor = f;
    this.applyNight();
  }

  private applyNight(): void {
    const d = this.dayLight;
    if (!d) return;
    const f = this.nightFactor;
    const n = AMBIANCE_SETTINGS['sousbois-nuit'];
    const c = new THREE.Color();
    this.hemisphere.color.lerpColors(d.hemiSky, c.set(n.light.hemisphereSky), f);
    this.hemisphere.groundColor.lerpColors(d.hemiGround, c.set(n.light.hemisphereGround), f);
    this.hemisphere.intensity = d.hemi * (1 + (n.light.hemisphere - 1) * f);
    this.sun.color.lerpColors(d.sunColor, c.set(n.light.sunColor), f);
    this.sun.intensity = d.sun * (1 + (n.light.sun - 1) * f);
    this.fill.color.lerpColors(d.fillColor, c.set(n.light.fillColor), f);
    this.fill.intensity = d.fill * (1 + (n.light.fill - 1) * f);
    const a = this.atmosphere;
    const fog = this.scene.fog;
    if (!a || !this.atmosphereActive || !(fog instanceof THREE.Fog)) return;
    const b = n.atmosphere;
    fog.color.lerpColors(c.set(a.color), new THREE.Color(b.color), f);
    fog.near = CAMERA_DISTANCE + a.near + (b.near - a.near) * f;
    fog.far = CAMERA_DISTANCE + a.far + (b.far - a.far) * f;
    (this.scene.background as THREE.Color).lerpColors(c.set(a.background ?? a.color), new THREE.Color(b.background), f);
  }

  /** Brume et fond assortis (jeu ; fond : AtmosphereSettings.background, sinon la couleur de la brume),
   *  ou fond noir sans brume (editeur). Appel gratuit si rien ne change. */
  setAtmosphereActive(active: boolean): void {
    const settings = this.atmosphere;
    const fog = this.scene.fog;
    if (!settings || !(fog instanceof THREE.Fog) || active === this.atmosphereActive) return;
    this.atmosphereActive = active;
    fog.near = active ? CAMERA_DISTANCE + settings.near : ATMOSPHERE_OFF_NEAR;
    fog.far = active ? CAMERA_DISTANCE + settings.far : ATMOSPHERE_OFF_NEAR * 2;
    (this.scene.background as THREE.Color).set(active ? settings.background ?? settings.color : 0x000000);
    // Cycle jour/nuit : la brume et le fond reprennent l'heure courante.
    if (active) this.applyNight();
  }

  /**
   * Ombres portees ajustees a la vue (2026-11-20, KI-43). Avant : camera d'ombre de taille fixe
   * (± 20,8 cases, reglee pour l'ancienne arene), d'abord autour de l'origine puis centree sur le point
   * vise (2026-11-18). Des que la vue montrait plus que cette boite (deja a hauteur de jeu : ~50 x 60
   * cases de sol visibles), son bord se voyait : ombres a l'interieur, aucune a l'exterieur.
   *
   * A chaque image, la boite de la camera d'ombre couvre tout ce que la vue montre :
   *  - volume visible : les quatre coins de la vue (camera orthographique) projetes sur les plans
   *    y = SHADOW_RECEIVER_MIN_Y et SHADOW_RECEIVER_MAX_Y (sol le plus bas, cime la plus haute qui recoit
   *    une ombre) ;
   *  - boite alignee sur la vue : la carte d'ombre tourne autour de la direction du soleil pour que son
   *    axe horizontal suive la droite de l'ecran ; la boite serre alors le volume visible quel que soit
   *    le pivot (un carre aligne sur le monde, ou un cercle, couvrait 2,5 fois plus de terrain : autant
   *    d'objets en plus dans la passe d'ombre et des texels plus gros) ;
   *  - tailles prises sur une echelle de pas (SHADOW_SIZE_STEP) et gardees tant qu'elles conviennent : le
   *    zoom, l'inclinaison et le pivot changent la taille des texels par crans, pas a chaque image ;
   *  - centre cale sur un texel : aucun scintillement quand la vue glisse (les texels ne se redessinent
   *    que si la vue tourne, s'incline ou change de cran de zoom) ;
   *  - profondeur : du plus haut objet qui porte une ombre (SHADOW_CASTER_MAX_Y) au sol le plus bas, sur
   *    toute la boite ; le soleil recule en consequence, sa DIRECTION ne change jamais ;
   *  - biais proportionnel au texel (SHADOW_BIAS_TEXELS, le rapport d'avant) ;
   *  - vue tres eloignee (apercu de l'editeur) : une ombre ne fait plus que quelques pixels et la boite
   *    couvrirait tout le monde (3,7 millions de triangles de plus par image) ; l'intensite des ombres
   *    baisse progressivement entre SHADOW_FADE_START_PX et SHADOW_FADE_END_PX pixels par case, puis la
   *    carte d'ombre n'est plus calculee. Jamais atteint en jeu (au moins 29 pixels par case).
   */
  private readonly sunBack = new THREE.Vector3();
  /** Axes de la carte d'ombre de l'image (droite, haut), perpendiculaires au soleil. */
  private readonly shadowX = new THREE.Vector3();
  private readonly shadowY = new THREE.Vector3();
  /** Demi-tailles courantes de la boite d'ombre (cases), 0 avant le premier ajustement. */
  private shadowHalfX = 0;
  private shadowHalfY = 0;

  private fitShadow(): void {
    const shadow = this.sun.shadow;
    // Vue eloignee : fondu puis arret des ombres.
    const pixelsPerTile = this.viewportSize().height / this.viewHeight;
    const k = clamp((pixelsPerTile - SHADOW_FADE_END_PX) / (SHADOW_FADE_START_PX - SHADOW_FADE_END_PX), 0, 1);
    const fade = k * k * (3 - 2 * k);
    shadow.intensity = fade > SHADOW_FADE_CUTOFF ? fade : 0;
    shadow.autoUpdate = shadow.intensity > 0;
    if (!shadow.autoUpdate) {
      // Carte jamais calculee (vue eloignee des la premiere image) : une fois, pour qu'elle existe.
      if (shadow.map === null) shadow.needsUpdate = true;
      return;
    }

    const view = this.camera;
    view.updateMatrixWorld();
    const m = view.matrixWorld.elements;
    const dx = -m[8]!, dy = -m[9]!, dz = -m[10]!;
    if (dy > -0.05) return;
    // Axes de la carte : droite de l'ecran projetee perpendiculairement au soleil, puis le troisieme axe.
    const back = this.sunBack, ax = this.shadowX, ay = this.shadowY;
    ax.set(m[0]!, m[1]!, m[2]!);
    ax.addScaledVector(back, -ax.dot(back)).normalize();
    ay.crossVectors(back, ax);
    // Volume visible : coins de la vue sur les deux plans de hauteur, dans ces axes.
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const sx of [view.left, view.right]) {
      for (const sy of [view.bottom, view.top]) {
        const ox = m[12]! + m[0]! * sx + m[4]! * sy, oy = m[13]! + m[1]! * sx + m[5]! * sy, oz = m[14]! + m[2]! * sx + m[6]! * sy;
        for (const h of [SHADOW_RECEIVER_MIN_Y, SHADOW_RECEIVER_MAX_Y]) {
          const t = (h - oy) / dy;
          const px = ox + dx * t, pz = oz + dz * t;
          const u = px * ax.x + h * ax.y + pz * ax.z, v = px * ay.x + h * ay.y + pz * ay.z;
          minX = Math.min(minX, u); maxX = Math.max(maxX, u); minY = Math.min(minY, v); maxY = Math.max(maxY, v);
        }
      }
    }
    // Demi-tailles sur l'echelle de pas, gardees tant qu'elles couvrent la vue sans depasser d'un pas entier.
    const step = (current: number, needed: number): number =>
      needed > current || needed < current / (SHADOW_SIZE_STEP * 1.02) ? SHADOW_SIZE_STEP ** Math.ceil(Math.log(needed) / Math.log(SHADOW_SIZE_STEP)) : current;
    const halfX = (this.shadowHalfX = step(this.shadowHalfX, (maxX - minX) / 2 + SHADOW_MARGIN));
    const halfY = (this.shadowHalfY = step(this.shadowHalfY, (maxY - minY) / 2 + SHADOW_MARGIN));
    const texelX = (2 * halfX) / shadow.mapSize.x, texelY = (2 * halfY) / shadow.mapSize.y;
    const u = Math.round((minX + maxX) / 2 / texelX) * texelX;
    const v = Math.round((minY + maxY) / 2 / texelY) * texelY;
    // Profondeur le long du soleil : le point (u, v) de hauteur y est a c = (y - u.ax.y - v.ay.y) / back.y.
    const tilt = Math.abs(ax.y) * halfX + Math.abs(ay.y) * halfY;
    const base = u * ax.y + v * ay.y;
    const cNear = (SHADOW_CASTER_MAX_Y + tilt - base) / back.y + SHADOW_DEPTH_PAD;
    const cFar = (SHADOW_RECEIVER_MIN_Y - tilt - base) / back.y - SHADOW_DEPTH_PAD;
    this.sun.target.position.set(0, 0, 0).addScaledVector(ax, u).addScaledVector(ay, v).addScaledVector(back, (cNear + cFar) / 2);
    this.sun.position.set(0, 0, 0).addScaledVector(ax, u).addScaledVector(ay, v).addScaledVector(back, cNear);
    const cam = shadow.camera;
    cam.up.copy(ay);
    const far = cNear - cFar;
    if (cam.right !== halfX || cam.top !== halfY || cam.far !== far) {
      cam.left = -halfX;
      cam.right = halfX;
      cam.top = halfY;
      cam.bottom = -halfY;
      cam.near = 0;
      cam.far = far;
      cam.updateProjectionMatrix();
    }
    shadow.bias = (-SHADOW_BIAS_TEXELS * Math.max(texelX, texelY)) / far;
  }

  /** Lecture pour les tests et le debug : boite d'ombre courante (demi-tailles en cases, plus gros texel,
   *  intensite, carte calculee ou non). */
  shadowState(): { halfX: number; halfY: number; texel: number; mapSize: number; intensity: number; active: boolean } {
    const shadow = this.sun.shadow;
    return { halfX: this.shadowHalfX, halfY: this.shadowHalfY, texel: Math.max((2 * this.shadowHalfX) / shadow.mapSize.x, (2 * this.shadowHalfY) / shadow.mapSize.y), mapSize: shadow.mapSize.x, intensity: shadow.intensity, active: shadow.autoUpdate };
  }

  /** Prechauffage des shaders (2026-11-19, KI-81) : prepare le programme de CHAQUE materiau de la scene,
   *  objets caches compris (camps, unites et decors encore sous le brouillard ; WebGLRenderer.compile
   *  parcourt toute la scene), pour la cible ou la scene est dessinee (passe du brouillard : sortie
   *  lineaire). Sans lui, le premier camp decouvert figeait l'image 1,1 a 2,9 s (navigateur sans cache
   *  des shaders). Asynchrone : la compilation parallele du navigateur, quand elle existe, laisse
   *  l'ecran de chargement s'animer. A appeler apres un premier rendu (cible du brouillard creee). */
  compileHiddenShaders(): Promise<void> {
    const target = this.fog && this.fogPass ? this.fogPass.sceneTarget() : null;
    const previous = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(target);
    const ready = this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.setRenderTarget(previous);
    return ready.then(() => undefined);
  }

  /** Secoue la camera `seconds` secondes, d'au plus `amplitude` (unites du monde) ; une secousse plus forte remplace
   *  la courante, jamais d'addition. */
  shake(amplitude: number, seconds: number): void {
    const s = this.shakeState;
    const current = s.left > 0 ? s.amplitude * (s.left / s.seconds) : 0;
    if (amplitude < current) return;
    s.amplitude = amplitude;
    s.seconds = seconds;
    s.left = seconds;
  }

  render(): void {
    this.fitShadow();
    // Secousse : decalage pose pour cette image seulement.
    const s = this.shakeState;
    const now = performance.now();
    const dt = s.last > 0 ? Math.min(0.1, (now - s.last) / 1000) : 0;
    s.last = now;
    let shakeX = 0, shakeY = 0;
    if (s.left > 0) {
      s.left = Math.max(0, s.left - dt);
      const k = s.amplitude * (s.left / s.seconds);
      shakeX = Math.sin(now * 0.091) * k;
      shakeY = Math.cos(now * 0.077) * k;
    }
    const offset = shakeX !== 0 || shakeY !== 0
      ? new THREE.Vector3(shakeX, shakeY, 0).applyQuaternion(this.camera.quaternion)
      : null;
    if (offset) {
      this.camera.position.add(offset);
      this.camera.updateMatrixWorld();
    }
    // Une seule mise a jour des matrices par image (scene.matrixWorldAutoUpdate est faux), APRES fitShadow
    // qui deplace le soleil et sa cible : meme instant qu'avant (debut du premier rendu WebGL), la carte
    // d'ombre et les deux rendus de la scene lisent les transformations de cette image. Sol et decors
    // instancies scelles (meshHelpers.sealStaticSubtree) : parcourus seulement apres un changement.
    this.scene.updateMatrixWorld();
    if (this.fog && this.fogPass) this.fogPass.render(this.renderer, this.scene, this.camera, this.fog, this.atmosphereActive);
    else this.renderer.render(this.scene, this.camera);
    if (offset) {
      this.camera.position.sub(offset);
      this.camera.updateMatrixWorld();
    }
  }
}
