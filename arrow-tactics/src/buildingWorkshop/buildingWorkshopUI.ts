import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { EditorHistory } from '../editor/history';
import {
  BUILDING_LEVEL_MAX,
  PIECE_FAMILIES,
  PIECE_KINDS,
  PIECE_MATTERS,
  definedLevels,
  emptyBuildingModel,
  nextPieceId,
  parseBuildingModel,
  piecesAtLevel,
  serializeBuildingModel,
  viseeAtLevel,
  type BuildingModel,
  type BuildingPiece,
  type PieceKind,
  type PieceMatter,
  type Vec3,
} from '../data/buildingModels';
import { buildBallista } from '../render/ballista';
import { tickFlames } from '../render/fireProps';
import { buildBuildingModel, buildingFingerprint, DEFAULT_BUILDING_FACTION, type BuiltBuilding } from '../render/buildingKit';
import { ATELIER_TRIAL_KEY, fetchRepositoryIndex, fetchRepositoryModels, readTrialModels } from '../render/buildingAtelier';
import { FACTION_PALETTES, type FactionColor } from '../config/factions';

/**
 * ATELIER DE BATIMENTS (2026-11-28, demande d'Antoine ; outil interne, comme l'Atelier de personnage et l'Editeur
 * d'items) : ecran plein ouvert depuis le menu, ou par l'adresse `?atelier=batiments[&modele=maison][&niveau=2]`.
 * On y ouvre les modeles du depot (public/batiments), un fichier importe ou un modele vide ; on y pose des pieces
 * (planche, poutre, rondin, pieu, pan de toiture, pierre, tonneau, toile), on les selectionne a la souris, on les
 * deplace, tourne, redimensionne (poignees TransformControls, les memes que l'editeur de carte), duplique, supprime,
 * on change leur matiere, leur niveau d'apparition et la piece qu'elles remplacent.
 *
 * MEMES DONNEES ET MEME CONSTRUCTEUR QUE LE JEU : le modele edite est un BuildingModel (data/buildingModels.ts),
 * dessine par render/buildingKit.ts (une piece = un maillage ici, pieces fusionnees en jeu, memes geometries).
 * « Essayer dans le camp » range le modele dans le stockage local et ouvre l'apercu du camp, qui le lit
 * (render/buildingAtelier.ts, `essaiModele=1`).
 *
 * Reperes : emprise au sol, fleche de l'entree, repere de foyer (Hotel de ville), pivot de visee et depart du tir
 * (Baliste) ; les ancres se selectionnent et se deplacent comme des pieces. Vue libre (camera orbitale) ou vue du
 * jeu (camera orthographique, meme inclinaison et meme taille a l'ecran qu'au zoom habituel).
 * Annuler / retablir : editor/history.ts (une commande par geste). Rien n'est ecrit dans le depot : l'export est un
 * fichier telecharge.
 *
 * FORUM (2026-11-28, G85, format version 3) : matiere « Toile de faction » (couleur du proprietaire en jeu), montree
 * ici dans la COULEUR D'APERCU choisie (Bleu d'abord ; jamais enregistree dans le modele) ; ancres de depot et de
 * recrues ; COLLISIONS (rectangles au sol, en rouge) : avec elles, l'emprise devient l'emprise reelle de pose en jeu
 * et seuls ces rectangles arretent les unites (config/buildingPlans.ts).
 */

/** Pixels par case au zoom habituel du jeu (hauteur de vue 28 sur un ecran de 1080 pixels). */
const GAME_PIXELS_PER_TILE = 1080 / 28;
/** Inclinaison de la camera du jeu (degres) et biais de la facade vers la camera (config/startingBase.ts). */
const GAME_PITCH_DEG = 28;
const GAME_FACE_BIAS_DEG = 27;
const DEG = Math.PI / 180;
const MOVE_SNAPS = [0, 0.05, 0.1, 0.25, 0.5] as const;
const TURN_SNAPS = [0, 5, 15, 45, 90] as const;
const GAME_BUILDINGS: readonly [string, string][] = [['', 'Aucun (modèle libre)'], ['townhall', 'Hôtel de ville'], ['house', 'Maison'], ['tavern', 'Auberge'], ['ballista', 'Baliste'], ['palisade', 'Palissade (segment)'], ['palisade_gate', 'Porte de palissade'], ['barracks', 'Caserne'], ['archery', 'Camp d’archerie'], ['sawmill', 'Scierie'], ['miner_camp', 'Camp de mineur'], ['forge', 'Forge'], ['stables', 'Écurie'], ['house_field', 'Champ de la Maison']];
type AnchorKey = 'entree' | 'foyer' | 'visee' | 'tir' | 'depot' | 'recrues';
type Selection = { kind: 'piece'; id: string } | { kind: 'ancre'; key: AnchorKey } | null;
const ANCHOR_NAMES: Readonly<Record<AnchorKey, string>> = { entree: 'entrée', foyer: 'foyer', visee: 'pivot de visée', tir: 'départ du tir', depot: 'dépôt de la récolte', recrues: 'apparition des recrues' };
/** Ancres posees au sol : leur poignee ne monte ni ne descend. */
const GROUND_ANCHORS: ReadonlySet<AnchorKey> = new Set(['entree', 'depot', 'recrues']);
/** Couleurs d'apercu des toiles de faction (config/factions.ts), Bleu en tete. */
const FACTION_CHOICES: readonly FactionColor[] = ['blue', 'red', 'green', 'yellow', 'neutral'];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;
const clone = (m: BuildingModel): BuildingModel => JSON.parse(JSON.stringify(m)) as BuildingModel;

export class BuildingWorkshop {
  private readonly overlay = el('div', 'workshop bw');
  private readonly panel = el('div', 'workshop-panel');
  private readonly view = el('div', 'workshop-view');
  private readonly canvas = el('canvas', 'workshop-canvas');
  private readonly notice = el('div', 'workshop-notice');
  private readonly stats = el('div', 'workshop-stats');
  private readonly fileInput = el('input');

  private readonly scene = new THREE.Scene();
  private readonly orbitCamera = new THREE.PerspectiveCamera(32, 1, 0.05, 200);
  private readonly gameCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  private camera: THREE.Camera = this.orbitCamera;
  private renderer: THREE.WebGLRenderer | null = null;
  private orbit: OrbitControls | null = null;
  private gizmo: TransformControls | null = null;
  private readonly modelRoot = new THREE.Group();
  private readonly helpers = new THREE.Group();
  private readonly grid = new THREE.GridHelper(10, 20, 0x8a94a3, 0x4a525e);
  private readonly selectionBox = new THREE.BoxHelper(new THREE.Object3D(), 0xffd27a);
  private readonly anchorHandles = new Map<AnchorKey, THREE.Object3D>();
  private readonly raycaster = new THREE.Raycaster();

  private model: BuildingModel = emptyBuildingModel();
  private built: BuiltBuilding | null = null;
  private repository: BuildingModel[] = [];
  /** Modeles valides du depot (`index.json`, `jeu`) : ceux du jeu ordinaire ; les autres sont des brouillons. */
  private inGame = new Set<string>();
  private level = 1;
  private selection: Selection = null;
  private mode: 'translate' | 'rotate' | 'scale' = 'translate';
  private moveSnap = 0.05;
  private turnSnap = 15;
  private gameView = false;
  /** Couleur d'apercu des toiles de faction (jamais enregistree dans le modele) ; Bleu d'abord. */
  private previewFaction: FactionColor = DEFAULT_BUILDING_FACTION;
  /** Rectangles de collision dessines au sol. */
  private showCollisions = true;
  private readonly history = new EditorHistory();
  /** Modele au debut du geste en cours (poignee) : une seule commande d'annulation au relachement. */
  private dragBefore: string | null = null;
  private dragging = false;
  private pointerDown: { x: number; y: number } | null = null;
  private frame = 0;
  private open_ = false;
  /** Champ quitte au clavier juste avant une saisie validee (Tab, Maj+Tab, Entree) : le panneau est redessine a
   *  chaque modification, le focus est donc repose sur le champ suivant (ou le meme, pour Entree). */
  private keyboardLeave: { field: string; step: -1 | 0 | 1 } | null = null;

  constructor(private readonly onClose: () => void) {
    this.overlay.hidden = true;
    this.overlay.append(this.panel, this.view);
    this.view.append(this.canvas, this.notice, this.stats);
    this.fileInput.type = 'file';
    this.fileInput.accept = '.json,application/json';
    this.fileInput.hidden = true;
    this.fileInput.dataset['action'] = 'fichier';
    this.fileInput.addEventListener('change', () => void this.importFile());
    this.overlay.appendChild(this.fileInput);
    document.body.appendChild(this.overlay);

    this.scene.background = new THREE.Color(0x242a31);
    this.scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x3a3328, 1.5));
    const sun = new THREE.DirectionalLight(0xfff1d8, 2.3);
    sun.position.set(5, 9, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -7; sun.shadow.camera.right = 7; sun.shadow.camera.top = 7; sun.shadow.camera.bottom = -7;
    sun.shadow.camera.far = 40;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xc8d8ff, 0.5);
    fill.position.set(-5, 4, -4);
    this.scene.add(fill);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ color: 0x4d5a3e, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.grid.position.y = 0.004;
    (this.grid.material as THREE.Material).transparent = true;
    (this.grid.material as THREE.Material).opacity = 0.45;
    this.scene.add(this.grid, this.modelRoot, this.helpers, this.selectionBox);
    this.selectionBox.visible = false;
    this.orbitCamera.position.set(4.2, 3.6, 6.2);

    this.canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) this.pointerDown = { x: e.clientX, y: e.clientY }; });
    this.canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
    // Phase de capture : tant que l'atelier est ouvert, ses touches ne vont pas aux raccourcis du jeu.
    window.addEventListener('keydown', (e) => this.onKey(e), true);
    // Console de controle (lecture seule), comme arrowInspection : etat de l'atelier, position d'une piece a l'ecran.
    (window as unknown as { arrowBuildingWorkshop: object }).arrowBuildingWorkshop = { state: () => this.debugState(), screenOf: (id: string) => this.screenOf(id), boxOf: (id: string) => this.boxOf(id), colorsOf: (id: string) => this.colorsOf(id), scene: () => this.scene, camera: () => this.camera };
  }

  get isOpen(): boolean {
    return this.open_;
  }

  /** Ouvre l'atelier ; `modelId` et `level` : modele du depot et niveau a montrer d'abord (lien direct). */
  async open(modelId?: string, level?: number): Promise<void> {
    this.overlay.hidden = false;
    this.open_ = true;
    this.ensureRenderer();
    if (this.repository.length === 0) {
      this.panel.replaceChildren(el('div', 'workshop-title', 'Atelier de bâtiments'), el('div', 'workshop-hint', 'Chargement des modèles…'));
      try {
        const index = await fetchRepositoryIndex();
        this.inGame = new Set(index.jeu);
        this.repository = await fetchRepositoryModels(index.modeles);
      } catch (error) {
        this.say(`Modèles du dépôt indisponibles : ${(error as Error).message}`);
      }
      const first = this.repository.find((m) => m.id === modelId) ?? this.repository[0];
      this.load(first ? clone(first) : emptyBuildingModel(), false);
    } else if (modelId) {
      const wanted = this.repository.find((m) => m.id === modelId);
      if (wanted) this.load(clone(wanted), false);
    }
    if (level) this.level = Math.min(BUILDING_LEVEL_MAX, Math.max(1, Math.round(level)));
    this.rebuild();
    this.renderPanel();
    cancelAnimationFrame(this.frame);
    this.loop();
  }

  close(): void {
    this.overlay.hidden = true;
    this.open_ = false;
    cancelAnimationFrame(this.frame);
    this.onClose();
  }

  // ------------------------------------------------------------------------------------------ Scene

  private ensureRenderer(): void {
    if (this.renderer) return;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gizmo = new TransformControls(this.camera, this.canvas);
    this.gizmo.size = 0.8;
    this.scene.add(this.gizmo.getHelper());
    this.gizmo.addEventListener('dragging-changed', (event) => {
      this.dragging = Boolean(event.value);
      if (this.orbit) this.orbit.enabled = !this.dragging;
    });
    this.gizmo.addEventListener('mouseDown', () => { this.dragBefore = JSON.stringify(this.model); });
    this.gizmo.addEventListener('objectChange', () => this.selectionBox.update());
    this.gizmo.addEventListener('mouseUp', () => this.endDrag());
    this.bindOrbit();
    this.applySnaps();
  }

  private bindOrbit(): void {
    this.orbit?.dispose();
    this.orbit = new OrbitControls(this.camera, this.canvas);
    this.orbit.enableDamping = true;
    this.orbit.target.set(0, this.gameView ? 0.6 : this.focusHeight(), 0);
    if (this.gameView) {
      const polar = (90 - GAME_PITCH_DEG) * DEG;
      this.orbit.minPolarAngle = polar;
      this.orbit.maxPolarAngle = polar;
      // La molette grossit pour regarder un detail ; un nouveau clic sur « Vue du jeu » revient a la taille du jeu.
      this.orbit.minZoom = 0.6;
      this.orbit.maxZoom = 8;
      this.orbit.enablePan = false;
    } else {
      this.orbit.minDistance = 2;
      this.orbit.maxDistance = 40;
      this.orbit.maxPolarAngle = Math.PI / 2 - 0.02;
    }
    this.orbit.update();
    if (this.gizmo) this.gizmo.camera = this.camera;
  }

  private modelSize(): number {
    return Math.max(this.model.emprise.largeur, this.model.emprise.profondeur);
  }

  private focusHeight(): number {
    return 0.3 + this.modelSize() * 0.28;
  }

  /** Cadre la vue libre sur le modele : distance selon l'emprise (une maison comme un hotel de ville tiennent a l'ecran). */
  private frameModel(): void {
    const d = 3.2 + this.modelSize() * 2.3;
    this.orbitCamera.position.set(0.52 * d, 0.42 * d, 0.74 * d);
    if (this.orbit && !this.gameView) {
      this.orbit.target.set(0, this.focusHeight(), 0);
      this.orbit.update();
    }
  }

  /** Vue libre (perspective, orbite) ou vue du jeu : orthographique, inclinaison du jeu, facade tournee vers la camera
   *  avec le biais du camp, et meme taille a l'ecran qu'au zoom habituel sur un ecran de 1080 pixels. */
  private setGameView(on: boolean): void {
    this.gameView = on;
    this.camera = on ? this.gameCamera : this.orbitCamera;
    if (on) {
      // En jeu, la facade de l'Hotel de ville est tournee de 27 degres par rapport a l'axe de la camera : vue d'ici, la
      // camera est donc a -27 degres de l'axe +Z du modele (l'entree part vers le bas et la droite de l'ecran).
      const az = -GAME_FACE_BIAS_DEG * DEG, pitch = GAME_PITCH_DEG * DEG, d = 60;
      this.gameCamera.position.set(Math.sin(az) * Math.cos(pitch) * d, 0.6 + Math.sin(pitch) * d, Math.cos(az) * Math.cos(pitch) * d);
      this.gameCamera.zoom = 1;
      this.say('Vue du jeu : inclinaison et taille à l’écran du zoom habituel (39 pixels par case). Molette pour grossir ; « Vue du jeu » revient à la taille du jeu.');
    }
    this.bindOrbit();
    this.renderPanel();
  }

  /** Horloge de l'image precedente (flammes des torches, 2026-12-01). */
  private lastFrameMs = 0;

  private loop = (): void => {
    if (!this.open_ || !this.renderer) return;
    this.frame = requestAnimationFrame(this.loop);
    // Flammes des torches a vrai feu : horloge partagee des flammes (render/fireProps.ts), avancee ici aussi.
    const now = performance.now();
    if (this.lastFrameMs > 0) tickFlames(Math.min(0.1, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    this.orbit?.update();
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const ratio = this.renderer.getPixelRatio();
    if (this.canvas.width !== Math.floor(w * ratio) || this.canvas.height !== Math.floor(h * ratio)) this.renderer.setSize(w, h, false);
    this.orbitCamera.aspect = w / Math.max(1, h);
    this.orbitCamera.updateProjectionMatrix();
    const tilesHigh = h / GAME_PIXELS_PER_TILE;
    this.gameCamera.top = tilesHigh / 2; this.gameCamera.bottom = -tilesHigh / 2;
    this.gameCamera.right = (tilesHigh / 2) * (w / Math.max(1, h)); this.gameCamera.left = -this.gameCamera.right;
    this.gameCamera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  };

  // ------------------------------------------------------------------------------------------ Modele

  /** Remplace le modele edite ; `keepHistory` : faux a l'ouverture d'un autre modele. */
  private load(model: BuildingModel, keepHistory: boolean): void {
    this.model = model;
    if (!keepHistory) this.history.clear();
    this.selection = null;
    this.level = Math.min(this.level, BUILDING_LEVEL_MAX);
    this.frameModel();
  }

  private piece(id: string): BuildingPiece | undefined {
    return this.model.pieces.find((p) => p.id === id);
  }

  /** Applique une modification, l'enregistre dans l'historique (une commande), reconstruit la scene et le panneau. */
  private commit(change: (model: BuildingModel) => void): void {
    const before = JSON.stringify(this.model);
    change(this.model);
    this.pushHistory(before);
    this.rebuild();
    this.renderPanel();
  }

  private pushHistory(before: string): void {
    const after = JSON.stringify(this.model);
    if (after === before) return;
    const restore = (text: string) => (): void => {
      this.model = JSON.parse(text) as BuildingModel;
      if (this.selection?.kind === 'piece' && !this.piece(this.selection.id)) this.selection = null;
      this.rebuild();
      this.renderPanel();
    };
    this.history.push({ undo: restore(before), redo: restore(after) });
  }

  /** Reconstruit les maillages du niveau courant (un par piece), les reperes et la selection. */
  private rebuild(): void {
    if (this.built) {
      this.modelRoot.remove(this.built.group);
      const materials = new Set<THREE.Material>();
      // Torches a vrai feu (2026-12-01) : leurs materiaux sont partages avec le jeu (render/fireProps.ts), gardes.
      this.built.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); if (!m.userData['sharedMaterial']) materials.add(m.material as THREE.Material); } });
      for (const material of materials) material.dispose();
    }
    this.built = buildBuildingModel(this.model, this.level, { separe: true, faction: this.previewFaction });
    this.modelRoot.add(this.built.group);
    this.rebuildHelpers();
    this.attachSelection();
    const shown = this.built.pieces.size;
    this.stats.textContent = `${this.model.nom} — niveau ${this.level} : ${shown} pièce${shown > 1 ? 's' : ''} visible${shown > 1 ? 's' : ''} sur ${this.model.pieces.length}`;
  }

  /** Engin de la Baliste (modele FBX du jeu, render/ballista.ts), charge une fois. */
  private ballistaEngine: Promise<THREE.Group> | null = null;

  /** Baliste sans pieces « tourelle » (2026-11-30, Baliste en dix niveaux) : pose l'engin du jeu sur le pivot de visee
   *  du niveau montre, pour juger la plateforme. Il ne se selectionne pas (aucun lancer de rayon). */
  private async showBallistaEngine(at: { x: number; y: number; z: number }): Promise<void> {
    this.ballistaEngine ??= buildBallista().then((engine) => {
      engine.userData['garder'] = true;
      engine.traverse((o) => { o.raycast = () => {}; });
      return engine;
    });
    const engine = await this.ballistaEngine;
    const v = viseeAtLevel(this.model, this.level);
    if (!v || this.model.pieces.some((p) => p.partie === 'tourelle') || v.x !== at.x || v.y !== at.y || v.z !== at.z) return;
    engine.position.set(v.x, v.y, v.z);
    this.helpers.add(engine);
  }

  private rebuildHelpers(): void {
    for (const child of [...this.helpers.children]) {
      this.helpers.remove(child);
      // L'engin de la Baliste (showBallistaEngine) est charge une fois et reutilise : jamais libere ici.
      if (!child.userData['garder']) child.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
    }
    this.anchorHandles.clear();
    const { largeur, profondeur } = this.model.emprise;
    const hw = largeur / 2, hd = profondeur / 2;
    const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-hw, 0.012, -hd), new THREE.Vector3(hw, 0.012, -hd), new THREE.Vector3(hw, 0.012, hd), new THREE.Vector3(-hw, 0.012, hd)]), new THREE.LineBasicMaterial({ color: 0xf2e7c9 }));
    this.helpers.add(outline);
    const handle = (key: AnchorKey, object: THREE.Object3D, parent: THREE.Object3D = this.helpers): void => {
      object.userData['anchor'] = key;
      object.traverse((o) => { o.userData['anchor'] = key; });
      parent.add(object);
      this.anchorHandles.set(key, object);
    };
    // Entree : fleche a plat, du seuil vers l'exterieur.
    const e = this.model.ancres.entree;
    const arrow = new THREE.Group();
    const flat = new THREE.MeshBasicMaterial({ color: 0xffd27a, side: THREE.DoubleSide });
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.6), flat);
    shaft.rotation.x = -Math.PI / 2;
    shaft.position.z = 0.3;
    const head = new THREE.Mesh(new THREE.CircleGeometry(0.24, 3), flat);
    head.rotation.x = -Math.PI / 2;
    head.rotation.z = -Math.PI / 2;
    head.position.z = 0.72;
    arrow.add(shaft, head);
    arrow.position.set(e.x, 0.02, e.z);
    arrow.rotation.y = e.angle * DEG;
    handle('entree', arrow);
    // Foyer : anneau et flamme.
    const f = this.model.ancres.foyer;
    if (f) {
      const foyer = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 24), new THREE.MeshBasicMaterial({ color: 0xff8a3c, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.9, 6), new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0.75 }));
      flame.position.y = 0.5;
      foyer.add(ring, flame);
      foyer.position.set(f.x, f.y, f.z);
      handle('foyer', foyer);
    }
    // Baliste : pivot de visee (dans le modele) et depart du tir (dans la tourelle).
    const v = viseeAtLevel(this.model, this.level);
    if (v) {
      const pivot = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 20), new THREE.MeshBasicMaterial({ color: 0x7ec8ff }));
      pivot.rotation.x = Math.PI / 2;
      const holder = new THREE.Group();
      holder.add(pivot);
      holder.position.set(v.x, v.y, v.z);
      handle('visee', holder);
      // Baliste sans pieces « tourelle » (2026-11-30) : l'engin du jeu (modele FBX) pose sur le pivot, pour juger la
      // plateforme ; il ne se selectionne pas.
      if (!this.model.pieces.some((p) => p.partie === 'tourelle')) void this.showBallistaEngine(v);
    }
    const t = this.model.ancres.tir;
    if (t && this.built?.tourelle) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.26, 6), new THREE.MeshBasicMaterial({ color: 0xff6b6b }));
      tip.rotation.x = -Math.PI / 2;
      const holder = new THREE.Group();
      holder.add(tip);
      holder.position.set(t.x, t.y, t.z);
      handle('tir', holder, this.built.tourelle);
    }
    // Batiment a cour (version 3) : depot de la recolte (disque vert) et apparition des recrues (disque bleu), au sol.
    for (const [key, color] of [['depot', 0x6fd38a], ['recrues', 0x7ec8ff]] as const) {
      const p = this.model.ancres[key];
      if (!p) continue;
      const mark = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
      disc.rotation.x = -Math.PI / 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), new THREE.MeshBasicMaterial({ color }));
      post.position.y = 0.25;
      mark.add(disc, post);
      mark.position.set(p.x, 0.025, p.z);
      handle(key, mark);
    }
    // Collisions (version 3) : rectangles rouges translucides au sol, non selectionnables (reglages dans « Collisions »).
    if (this.showCollisions) {
      for (const r of this.model.collisions ?? []) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(r.largeur, 0.06, r.profondeur), new THREE.MeshBasicMaterial({ color: 0xe0604a, transparent: true, opacity: 0.32, depthWrite: false }));
        slab.position.set(r.x, 0.03, r.z);
        slab.raycast = () => undefined;
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry), new THREE.LineBasicMaterial({ color: 0xff8a6a }));
        edges.position.copy(slab.position);
        edges.raycast = () => undefined;
        this.helpers.add(slab, edges);
      }
    }
  }

  private selectedObject(): THREE.Object3D | null {
    if (!this.selection) return null;
    if (this.selection.kind === 'piece') return this.built?.pieces.get(this.selection.id) ?? null;
    return this.anchorHandles.get(this.selection.key) ?? null;
  }

  private attachSelection(): void {
    const object = this.selectedObject();
    if (!this.gizmo) return;
    if (!object) {
      this.gizmo.detach();
      this.selectionBox.visible = false;
      return;
    }
    this.gizmo.attach(object);
    const anchor = this.selection?.kind === 'ancre';
    this.gizmo.setMode(anchor ? 'translate' : this.mode);
    this.gizmo.showY = !(this.selection?.kind === 'ancre' && GROUND_ANCHORS.has(this.selection.key));
    this.selectionBox.setFromObject(object);
    this.selectionBox.visible = true;
  }

  private applySnaps(): void {
    if (!this.gizmo) return;
    this.gizmo.setTranslationSnap(this.moveSnap > 0 ? this.moveSnap : null);
    this.gizmo.setRotationSnap(this.turnSnap > 0 ? this.turnSnap * DEG : null);
    this.gizmo.setScaleSnap(this.moveSnap > 0 ? 0.05 : null);
  }

  /** Fin d'un geste de poignee : la transformation du maillage est ecrite dans le modele (une commande). */
  private endDrag(): void {
    const object = this.selectedObject();
    const before = this.dragBefore;
    this.dragBefore = null;
    if (!object || !this.selection || before === null) return;
    if (this.selection.kind === 'piece') {
      const piece = this.piece(this.selection.id);
      if (!piece) return;
      piece.position = [round3(object.position.x), round3(object.position.y), round3(object.position.z)];
      const r = new THREE.Euler().setFromQuaternion(object.quaternion, 'XYZ');
      piece.rotation = [round3(r.x / DEG), round3(r.y / DEG), round3(r.z / DEG)];
      piece.taille = [round3(Math.max(0.01, piece.taille[0] * Math.abs(object.scale.x))), round3(Math.max(0.01, piece.taille[1] * Math.abs(object.scale.y))), round3(Math.max(0.01, piece.taille[2] * Math.abs(object.scale.z)))];
    } else {
      const a = this.model.ancres;
      const p = object.position;
      if (this.selection.key === 'entree') { a.entree.x = round3(p.x); a.entree.z = round3(p.z); }
      else if (this.selection.key === 'depot' || this.selection.key === 'recrues') { if (a[this.selection.key]) a[this.selection.key] = { x: round3(p.x), y: 0, z: round3(p.z) }; }
      else if (this.selection.key === 'visee' && a.visee?.hauteurs) {
        // Hauteur par niveau : le deplacement regle la hauteur du niveau montre, X et Z restent communs.
        const hauteurs = [...a.visee.hauteurs];
        while (hauteurs.length < this.level) hauteurs.push(a.visee.y);
        hauteurs[this.level - 1] = round3(p.y);
        a.visee = { x: round3(p.x), y: a.visee.y, z: round3(p.z), hauteurs };
      }
      else if (a[this.selection.key]) a[this.selection.key] = { x: round3(p.x), y: round3(p.y), z: round3(p.z) };
    }
    this.pushHistory(before);
    this.rebuild();
    this.renderPanel();
  }

  // ------------------------------------------------------------------------------------------ Souris et clavier

  private onPointerUp(e: PointerEvent): void {
    const down = this.pointerDown;
    this.pointerDown = null;
    if (!down || e.button !== 0 || this.dragging || this.dragBefore !== null) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
    // Un clic sur une poignee n'est pas une selection.
    if (this.gizmo?.axis) return;
    const rect = this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), this.camera);
    const targets: THREE.Object3D[] = [...(this.built?.pieces.values() ?? []), ...this.anchorHandles.values()];
    const hit = this.raycaster.intersectObjects(targets, true)[0];
    if (!hit) this.select(null);
    else if (hit.object.userData['anchor']) this.select({ kind: 'ancre', key: hit.object.userData['anchor'] as AnchorKey });
    else this.select({ kind: 'piece', id: hit.object.userData['pieceId'] as string });
  }

  private select(selection: Selection): void {
    this.selection = selection;
    this.attachSelection();
    this.renderPanel();
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.open_) return;
    // Aucune touche de l'atelier ne va au jeu (la saisie dans un champ reste l'action par defaut du navigateur).
    if (!/^F\d+$/.test(e.key)) e.stopImmediatePropagation();
    const target = e.target as HTMLElement | null;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) {
      // Saisie validee au clavier : si elle modifie le modele, le panneau est redessine pendant cette meme touche et
      // le focus est repose (renderPanel). Sans modification, rien a faire : la note est oubliee des la fin de la touche.
      const field = target.dataset['field'];
      if (field && (e.key === 'Tab' || e.key === 'Enter')) {
        this.keyboardLeave = { field, step: e.key === 'Enter' ? 0 : e.shiftKey ? -1 : 1 };
        setTimeout(() => { this.keyboardLeave = null; }, 0);
      }
      return;
    }
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
    if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); return; }
    if (ctrl && e.key.toLowerCase() === 'd') { e.preventDefault(); this.duplicate(); return; }
    if (e.key === 'Delete') { e.preventDefault(); this.remove(); return; }
    if (e.key === 'Escape') { this.select(null); return; }
    const mode = ({ t: 'translate', g: 'translate', r: 'rotate', s: 'scale' } as const)[e.key.toLowerCase() as 't' | 'g' | 'r' | 's'];
    if (mode && !ctrl) { this.setMode(mode); e.preventDefault(); }
  }

  /** Annuler / retablir : le panneau est redessine APRES le passage de la commande d'une pile a l'autre (les boutons
   *  Annuler et Retablir lisent l'etat des piles ; la commande, elle, redessine avant ce passage). */
  private undo(): void {
    if (this.history.undo()) this.renderPanel();
  }

  private redo(): void {
    if (this.history.redo()) this.renderPanel();
  }

  private setMode(mode: 'translate' | 'rotate' | 'scale'): void {
    this.mode = mode;
    this.attachSelection();
    this.renderPanel();
  }

  // ------------------------------------------------------------------------------------------ Actions

  private addPiece(type: PieceKind): void {
    const id = nextPieceId(this.model);
    const taille = [...PIECE_KINDS[type].taille] as Vec3;
    const matiere: PieceMatter = PIECE_KINDS[type].matiere;
    this.commit((m) => { m.pieces.push({ id, type, matiere, position: [0, round3(taille[1] / 2 + 0.02), 0], rotation: [0, 0, 0], taille, niveau: this.level, graine: m.pieces.length + 1 }); });
    this.select({ kind: 'piece', id });
  }

  private duplicate(): void {
    if (this.selection?.kind !== 'piece') return;
    const source = this.piece(this.selection.id);
    if (!source) return;
    const id = nextPieceId(this.model);
    const step = this.moveSnap > 0 ? Math.max(this.moveSnap, 0.2) : 0.2;
    this.commit((m) => { m.pieces.push({ ...source, id, position: [round3(source.position[0] + step), source.position[1], round3(source.position[2] + step)], rotation: [...source.rotation] as Vec3, taille: [...source.taille] as Vec3, remplace: undefined, graine: m.pieces.length + 1 }); });
    this.select({ kind: 'piece', id });
  }

  private remove(): void {
    if (this.selection?.kind !== 'piece') return;
    const id = this.selection.id;
    this.selection = null;
    this.commit((m) => {
      m.pieces = m.pieces.filter((p) => p.id !== id);
      for (const p of m.pieces) if (p.remplace === id) delete p.remplace;
    });
  }

  private editPiece(id: string, change: (piece: BuildingPiece) => void): void {
    this.commit((m) => { const p = m.pieces.find((q) => q.id === id); if (p) change(p); });
  }

  private exportText(): string {
    return serializeBuildingModel(this.model);
  }

  private download(): void {
    const blob = new Blob([this.exportText()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${this.model.id || 'batiment'}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    this.say(`Exporté : ${a.download} (${this.model.pieces.length} pièces).`);
  }

  private async importFile(): Promise<void> {
    const file = this.fileInput.files?.[0];
    this.fileInput.value = '';
    if (!file) return;
    this.importText(await file.text(), file.name);
  }

  /** Charge un modele depuis son texte JSON (fichier importe ou zone de texte). */
  importText(text: string, source = 'texte'): boolean {
    try {
      this.load(parseBuildingModel(JSON.parse(text)), false);
    } catch (error) {
      this.say(`Import refusé (${source}) : ${(error as Error).message}`);
      return false;
    }
    this.rebuild();
    this.renderPanel();
    this.say(`Importé : ${this.model.nom} (${this.model.pieces.length} pièces).`);
    return true;
  }

  /** Range le modele dans le stockage local et ouvre l'apercu du camp, qui le charge a la place du modele du depot. */
  private tryInCamp(): void {
    if (!this.model.batiment) { this.say('Choisis d’abord le bâtiment du jeu que ce modèle habille (section Modèle).'); return; }
    const trial = readTrialModels();
    for (const [id, m] of Object.entries(trial)) if (m.batiment === this.model.batiment && id !== this.model.id) delete trial[id];
    trial[this.model.id] = this.model;
    try {
      localStorage.setItem(ATELIER_TRIAL_KEY, JSON.stringify(trial));
    } catch (error) {
      this.say(`Essai impossible : ${(error as Error).message}`);
      return;
    }
    const url = `${location.pathname}?seed=5&biome=prairie&batiments=atelier&essaiModele=1&niveauBatiments=${this.level}&lancer=1`;
    window.open(url, '_blank');
    this.say(`Essai enregistré : ${this.model.nom}. L’aperçu du camp s’ouvre dans un autre onglet.`);
    this.renderPanel();
  }

  private clearTrial(): void {
    localStorage.removeItem(ATELIER_TRIAL_KEY);
    this.say('Essais retirés : l’aperçu du camp relit les modèles du dépôt.');
    this.renderPanel();
  }

  private say(text: string): void {
    this.notice.textContent = text;
  }

  // ------------------------------------------------------------------------------------------ Panneau

  private section(title: string): HTMLElement {
    const s = el('div', 'workshop-section');
    s.appendChild(el('div', 'workshop-section-title', title));
    return s;
  }

  private row(label: string, control: HTMLElement): HTMLElement {
    const r = el('label', 'workshop-row');
    r.append(el('span', 'workshop-label', label), control);
    return r;
  }

  private button(label: string, action: string, onClick: () => void, active = false, title = ''): HTMLButtonElement {
    const b = el('button', `workshop-button${active ? ' bw-active' : ''}`, label);
    b.type = 'button';
    b.dataset['action'] = action;
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  }

  private numberInput(value: number, field: string, onChange: (v: number) => void, step = 0.05): HTMLInputElement {
    const input = el('input', 'workshop-number');
    input.type = 'number';
    input.step = String(step);
    input.value = String(round3(value));
    input.dataset['field'] = field;
    input.addEventListener('change', () => { const v = Number(input.value); if (Number.isFinite(v)) onChange(v); });
    return input;
  }

  private textInput(value: string, field: string, onChange: (v: string) => void): HTMLInputElement {
    const input = el('input', 'workshop-text');
    input.type = 'text';
    input.value = value;
    input.dataset['field'] = field;
    input.addEventListener('change', () => onChange(input.value.trim()));
    return input;
  }

  private selectInput(options: readonly (readonly [string, string])[], value: string, field: string, onChange: (v: string) => void): HTMLSelectElement {
    const s = el('select', 'workshop-select');
    s.dataset['field'] = field;
    for (const [v, label] of options) {
      const o = el('option', undefined, label);
      o.value = v;
      s.appendChild(o);
    }
    s.value = value;
    s.addEventListener('change', () => onChange(s.value));
    return s;
  }

  private triple(values: Vec3, prefix: string, labels: readonly [string, string, string], onChange: (v: Vec3) => void, step = 0.05): HTMLElement {
    const grid = el('div', 'workshop-transform');
    values.forEach((value, i) => {
      const field = el('label', 'workshop-field');
      field.append(el('span', undefined, labels[i]!), this.numberInput(value, `${prefix}-${'xyz'[i]}`, (v) => { const next = [...values] as Vec3; next[i] = v; onChange(next); }, step));
      grid.appendChild(field);
    });
    return grid;
  }

  private renderPanel(): void {
    const scroll = this.panel.scrollTop;
    const head = el('div', 'workshop-head');
    head.append(el('div', 'workshop-title', 'Atelier de bâtiments'), this.button('Fermer', 'fermer', () => this.close()));
    const nodes: HTMLElement[] = [head];

    // ---- Modele.
    const sModel = this.section('Modèle');
    const inRepo = this.repository.some((m) => m.id === this.model.id);
    // « dans le jeu » : modele valide, qui remplace l'ancien de son type en survie normale ; « brouillon » : apercu
    // `batiments=atelier` seulement.
    sModel.appendChild(this.row('Ouvrir', this.selectInput([...(inRepo ? [] : [['', `— ${this.model.nom} (hors dépôt) —`] as const]), ...this.repository.map((m) => [m.id, `${m.nom} — ${this.inGame.has(m.id) ? 'dans le jeu' : 'brouillon'}`] as const)], inRepo ? this.model.id : '', 'modele', (id) => {
      const wanted = this.repository.find((m) => m.id === id);
      if (!wanted) return;
      this.load(clone(wanted), false);
      this.rebuild();
      this.renderPanel();
      this.say(`Ouvert : ${wanted.nom}.`);
    })));
    const actions = el('div', 'workshop-quick');
    actions.append(
      this.button('Nouveau modèle vide', 'nouveau', () => { this.load(emptyBuildingModel(), false); this.level = 1; this.rebuild(); this.renderPanel(); this.say('Modèle vide : ajoute des pièces de départ.'); }),
      this.button('Importer (.json)', 'importer', () => this.fileInput.click()),
      this.button('Exporter (.json)', 'exporter', () => this.download()),
    );
    sModel.appendChild(actions);
    sModel.appendChild(this.row('Identifiant', this.textInput(this.model.id, 'id', (v) => { if (v) this.commit((m) => { m.id = v.replace(/[^a-z0-9-]+/gi, '-').toLowerCase(); }); })));
    sModel.appendChild(this.row('Nom', this.textInput(this.model.nom, 'nom', (v) => { if (v) this.commit((m) => { m.nom = v; }); })));
    sModel.appendChild(this.row('Bâtiment du jeu', this.selectInput(GAME_BUILDINGS, this.model.batiment, 'batiment', (v) => this.commit((m) => { m.batiment = v; }))));
    const emprise = el('div', 'workshop-transform');
    for (const [key, label] of [['largeur', 'Largeur'], ['profondeur', 'Profondeur']] as const) {
      const field = el('label', 'workshop-field');
      field.append(el('span', undefined, label), this.numberInput(this.model.emprise[key], `emprise-${key}`, (v) => this.commit((m) => { m.emprise[key] = Math.max(0.5, v); }), 0.1));
      emprise.appendChild(field);
    }
    sModel.append(el('div', 'workshop-hint', 'Emprise au sol (cases) : cadre clair sur le sol'), emprise);
    // Couleur d'apercu des toiles de faction : jamais enregistree (en jeu, la toile prend la couleur du proprietaire).
    sModel.appendChild(this.row('Couleur de faction (aperçu)', this.selectInput(FACTION_CHOICES.map((c) => [c, FACTION_PALETTES[c].label] as const), this.previewFaction, 'faction', (v) => {
      this.previewFaction = v as FactionColor;
      this.rebuild();
      this.renderPanel();
      this.say(`Aperçu des toiles de faction : ${FACTION_PALETTES[this.previewFaction].label}. Non enregistré : en jeu, la toile prend la couleur du propriétaire.`);
    })));
    sModel.appendChild(el('div', 'workshop-hint', 'Matière « Toile de faction » : la couleur du propriétaire en jeu ; ce choix ne sert qu’à l’aperçu.'));
    nodes.push(sModel);

    // ---- Niveau visuel.
    const sLevel = this.section('Niveau visuel');
    const defined = new Set(definedLevels(this.model));
    const levels = el('div', 'bw-levels');
    for (let n = 1; n <= BUILDING_LEVEL_MAX; n++) levels.appendChild(this.button(defined.has(n) ? `${n}•` : String(n), `niveau-${n}`, () => { this.level = n; this.rebuild(); this.renderPanel(); }, n === this.level, defined.has(n) ? 'Une évolution est définie à ce niveau' : 'Même apparence que le dernier niveau défini'));
    sLevel.append(levels, el('div', 'workshop-hint', 'Le point marque un niveau où l’apparence change ; les autres prolongent le dernier niveau défini.'));
    nodes.push(sLevel);

    // ---- Pieces de depart.
    const sAdd = this.section('Pièces de départ');
    // Une ligne par famille (bois rond, bois taille, couverture, pierre, divers), dans l'ordre de PIECE_FAMILIES.
    for (const [family, label] of Object.entries(PIECE_FAMILIES)) {
      const kinds = el('div', 'workshop-quick bw-family');
      kinds.appendChild(el('span', 'bw-family-name', label));
      for (const [kind, def] of Object.entries(PIECE_KINDS)) if (def.famille === family) kinds.appendChild(this.button(def.nom, `ajouter-${kind}`, () => this.addPiece(kind as PieceKind), false, def.aide));
      sAdd.appendChild(kinds);
    }
    sAdd.appendChild(el('div', 'workshop-hint', `La pièce est posée au centre, au niveau ${this.level}. Survole un bouton pour lire comment la pièce est orientée.`));
    nodes.push(sAdd);

    // ---- Outils.
    const sTools = this.section('Outils');
    const modes = el('div', 'workshop-quick');
    modes.append(
      this.button('Déplacer (T)', 'mode-translate', () => this.setMode('translate'), this.mode === 'translate'),
      this.button('Tourner (R)', 'mode-rotate', () => this.setMode('rotate'), this.mode === 'rotate'),
      this.button('Taille (S)', 'mode-scale', () => this.setMode('scale'), this.mode === 'scale'),
    );
    sTools.appendChild(modes);
    sTools.appendChild(this.row('Aimant (cases)', this.selectInput(MOVE_SNAPS.map((v) => [String(v), v === 0 ? 'Libre' : String(v).replace('.', ',')] as const), String(this.moveSnap), 'aimant', (v) => { this.moveSnap = Number(v); this.applySnaps(); })));
    sTools.appendChild(this.row('Aimant (angle)', this.selectInput(TURN_SNAPS.map((v) => [String(v), v === 0 ? 'Libre' : `${v}°`] as const), String(this.turnSnap), 'aimant-angle', (v) => { this.turnSnap = Number(v); this.applySnaps(); })));
    const undo = el('div', 'workshop-quick');
    const undoButton = this.button('Annuler (Ctrl+Z)', 'annuler', () => this.undo());
    undoButton.disabled = !this.history.canUndo;
    const redoButton = this.button('Rétablir (Ctrl+Y)', 'retablir', () => this.redo());
    redoButton.disabled = !this.history.canRedo;
    undo.append(undoButton, redoButton);
    sTools.appendChild(undo);
    const views = el('div', 'workshop-quick');
    views.append(
      this.button('Vue libre', 'vue-libre', () => this.setGameView(false), !this.gameView, 'Tourner autour du bâtiment (clic gauche), zoom (molette), glisser (clic droit)'),
      this.button('Vue du jeu', 'vue-jeu', () => this.setGameView(true), this.gameView, 'Inclinaison et taille à l’écran du zoom habituel du jeu'),
      this.button(this.grid.visible ? 'Grille : oui' : 'Grille : non', 'grille', () => { this.grid.visible = !this.grid.visible; this.renderPanel(); }),
    );
    sTools.appendChild(views);
    nodes.push(sTools);

    // ---- Selection.
    const sSel = this.section('Sélection');
    if (this.selection?.kind === 'piece' && this.piece(this.selection.id)) {
      const p = this.piece(this.selection.id)!;
      const id = p.id;
      sSel.appendChild(this.row('Nom de la pièce', this.textInput(p.id, 'piece-id', (v) => {
        const next = v.replace(/\s+/g, '-');
        if (!next || next === id || this.piece(next)) return;
        this.commit((m) => { for (const q of m.pieces) { if (q.id === id) q.id = next; if (q.remplace === id) q.remplace = next; } });
        this.select({ kind: 'piece', id: next });
      })));
      // Le type se change en gardant place, rotation, taille et matiere : essayer une pierre ronde a la place d'un bloc,
      // des planches a la place d'un pan en rangs.
      sSel.appendChild(this.row('Type', this.selectInput(Object.entries(PIECE_KINDS).map(([kind, def]) => [kind, def.nom] as const), p.type, 'type', (v) => this.editPiece(id, (q) => { q.type = v as PieceKind; }))));
      sSel.appendChild(el('div', 'workshop-hint', PIECE_KINDS[p.type].aide));
      sSel.appendChild(this.row('Matière', this.selectInput(Object.entries(PIECE_MATTERS), p.matiere, 'matiere', (v) => this.editPiece(id, (q) => { q.matiere = v as PieceMatter; }))));
      sSel.append(el('div', 'workshop-hint', 'Position (cases)'), this.triple(p.position, 'position', ['X', 'Y (haut)', 'Z (entrée)'], (v) => this.editPiece(id, (q) => { q.position = v; })));
      sSel.append(el('div', 'workshop-hint', 'Rotation (degrés)'), this.triple(p.rotation, 'rotation', ['X', 'Y', 'Z'], (v) => this.editPiece(id, (q) => { q.rotation = v; }), 5));
      sSel.append(el('div', 'workshop-hint', 'Taille (cases)'), this.triple(p.taille, 'taille', ['Largeur X', 'Hauteur Y', 'Profondeur Z'], (v) => this.editPiece(id, (q) => { q.taille = v.map((s) => Math.max(0.01, Math.abs(s))) as Vec3; })));
      // Variante : la graine des irregularites de la piece (ecorce, bouts de planches, eclats d'une pierre).
      const variante = el('div', 'bw-variant');
      variante.append(
        this.numberInput(p.graine ?? 0, 'graine', (v) => this.editPiece(id, (q) => { q.graine = Math.max(0, Math.round(v)); }), 1),
        this.button('Autre tirage', 'autre-tirage', () => this.editPiece(id, (q) => { q.graine = (q.graine ?? 0) + 1; }), false, 'Même pièce, mêmes dimensions, autres irrégularités'),
      );
      sSel.appendChild(this.row('Variante', variante));
      sSel.appendChild(this.row('Apparaît au niveau', this.numberInput(p.niveau, 'niveau', (v) => this.editPiece(id, (q) => { q.niveau = Math.min(BUILDING_LEVEL_MAX, Math.max(1, Math.round(v))); }), 1)));
      const until = el('input', 'workshop-number');
      until.type = 'number'; until.step = '1'; until.min = '1'; until.max = String(BUILDING_LEVEL_MAX); until.placeholder = 'jusqu’au bout';
      until.value = p.jusqu !== undefined ? String(p.jusqu) : '';
      until.dataset['field'] = 'jusqu';
      until.addEventListener('change', () => this.editPiece(id, (q) => { if (until.value === '') delete q.jusqu; else q.jusqu = Math.min(BUILDING_LEVEL_MAX, Math.max(1, Math.round(Number(until.value)))); }));
      sSel.appendChild(this.row('Présente jusqu’au', until));
      sSel.appendChild(this.row('Remplace', this.selectInput([['', '— rien —'], ...this.model.pieces.filter((q) => q.id !== id).map((q) => [q.id, `${q.id} (niveau ${q.niveau})`] as const)], p.remplace ?? '', 'remplace', (v) => this.editPiece(id, (q) => { if (v) q.remplace = v; else delete q.remplace; }))));
      if (this.model.ancres.visee) {
        const check = el('label', 'workshop-check');
        const box = el('input');
        box.type = 'checkbox';
        box.checked = p.partie === 'tourelle';
        box.dataset['field'] = 'tourelle';
        box.addEventListener('change', () => this.editPiece(id, (q) => { if (box.checked) q.partie = 'tourelle'; else delete q.partie; }));
        check.append(box, el('span', undefined, 'Tourne avec la visée (tourelle)'));
        sSel.appendChild(check);
      }
      const pieceActions = el('div', 'workshop-quick');
      pieceActions.append(this.button('Dupliquer (Ctrl+D)', 'dupliquer', () => this.duplicate()), this.button('Supprimer (Suppr)', 'supprimer', () => this.remove(), false, 'Au clavier : Suppr, hors d’un champ de saisie'));
      sSel.appendChild(pieceActions);
    } else if (this.selection?.kind === 'ancre') {
      sSel.appendChild(el('div', 'workshop-hint', `Ancre : ${ANCHOR_NAMES[this.selection.key]}. Déplace-la avec la poignée, ou règle-la dans « Ancres ».`));
    } else {
      sSel.appendChild(el('div', 'workshop-hint', 'Clique une pièce dans la vue, ou choisis-la dans la liste.'));
    }
    nodes.push(sSel);

    // ---- Ancres.
    const sAnchors = this.section('Ancres');
    const a = this.model.ancres;
    sAnchors.append(el('div', 'workshop-hint', 'Entrée (flèche jaune) : seuil et angle de sortie'), this.triple([a.entree.x, a.entree.z, a.entree.angle], 'entree', ['X', 'Z', 'Angle (°)'], (v) => this.commit((m) => { m.ancres.entree = { x: v[0], z: v[1], angle: v[2] }; })));
    const optional = (key: 'foyer' | 'visee' | 'tir' | 'depot' | 'recrues', label: string, hint: string, start: { x: number; y: number; z: number }): void => {
      const check = el('label', 'workshop-check');
      const box = el('input');
      box.type = 'checkbox';
      box.checked = !!a[key];
      box.dataset['field'] = `ancre-${key}`;
      box.addEventListener('change', () => this.commit((m) => { if (box.checked) m.ancres[key] = { ...start }; else delete m.ancres[key]; }));
      check.append(box, el('span', undefined, label));
      sAnchors.appendChild(check);
      const value = a[key];
      if (value) sAnchors.append(el('div', 'workshop-hint', hint), this.triple([value.x, value.y, value.z], key, ['X', 'Y', 'Z'], (v) => this.commit((m) => { m.ancres[key] = { x: v[0], y: v[1], z: v[2] }; })));
    };
    optional('foyer', 'Repère de foyer (Hôtel de ville)', 'Le feu de camp se pose ici (anneau orange)', { x: 0, y: 0, z: 0 });
    optional('visee', 'Pivot de visée (Baliste)', 'Les pièces « tourelle » tournent autour de ce point (anneau bleu)', { x: 0, y: 1, z: 0 });
    optional('tir', 'Départ du tir (Baliste)', 'Dans le repère de la tourelle, avant = −Z (pointe rouge)', { x: 0, y: 0.2, z: -1 });
    optional('depot', 'Dépôt de la récolte (bâtiment à cour)', 'Les Villageois entrent par l’entrée et déposent ici (disque vert, au sol)', { x: 0, y: 0, z: 0 });
    optional('recrues', 'Apparition des recrues (bâtiment à cour)', 'Les unités produites apparaissent ici puis sortent par l’entrée (disque bleu, au sol)', { x: 0, y: 0, z: 0 });
    nodes.push(sAnchors);

    // ---- Collisions (version 3).
    const sCol = this.section('Collisions (jeu)');
    const rects = this.model.collisions ?? [];
    sCol.appendChild(el('div', 'workshop-hint', rects.length
      ? 'Rectangles rouges au sol : en jeu, seuls eux arrêtent les unités, et l’emprise ci-dessus devient l’emprise réelle de pose. Une cour ouverte reste praticable.'
      : 'Aucune : en jeu, toute l’emprise du bâtiment bloque, comme avant.'));
    rects.forEach((r, i) => {
      const grid = el('div', 'workshop-transform');
      for (const [key, label, step] of [['x', 'X', 0.05], ['z', 'Z', 0.05], ['largeur', 'Largeur', 0.05], ['profondeur', 'Profondeur', 0.05]] as const) {
        const field = el('label', 'workshop-field');
        field.append(el('span', undefined, label), this.numberInput(r[key], `collision-${i}-${key}`, (v) => this.commit((m) => { const q = m.collisions?.[i]; if (q) q[key] = key === 'largeur' || key === 'profondeur' ? Math.max(0.05, Math.abs(v)) : v; }), step));
        grid.appendChild(field);
      }
      const head = el('div', 'workshop-quick');
      head.append(el('span', 'bw-family-name', `Rectangle ${i + 1}`), this.button('Retirer', `collision-${i}-retirer`, () => this.commit((m) => { m.collisions = (m.collisions ?? []).filter((_, k) => k !== i); if (m.collisions.length === 0) delete m.collisions; })));
      sCol.append(head, grid);
    });
    const colActions = el('div', 'workshop-quick');
    colActions.append(
      this.button('Ajouter un rectangle', 'collision-ajouter', () => this.commit((m) => { (m.collisions ??= []).push({ x: 0, z: 0, largeur: 1, profondeur: 1 }); })),
      this.button(this.showCollisions ? 'Dessin : oui' : 'Dessin : non', 'collision-dessin', () => { this.showCollisions = !this.showCollisions; this.rebuildHelpers(); this.renderPanel(); }),
    );
    sCol.appendChild(colActions);
    nodes.push(sCol);

    // ---- Liste des pieces.
    const sList = this.section(`Pièces (${this.model.pieces.length})`);
    const visible = new Set(piecesAtLevel(this.model, this.level).map((p) => p.id));
    const list = el('div', 'bw-list');
    for (const p of this.model.pieces) {
      const item = this.button(`${p.id} · ${PIECE_KINDS[p.type].nom}${p.niveau > 1 ? ` · niv. ${p.niveau}` : ''}${p.remplace ? ` → ${p.remplace}` : ''}`, `piece-${p.id}`, () => this.select({ kind: 'piece', id: p.id }), this.selection?.kind === 'piece' && this.selection.id === p.id);
      if (!visible.has(p.id)) item.classList.add('bw-hidden');
      list.appendChild(item);
    }
    sList.append(list, el('div', 'workshop-hint', 'En gris : pièces absentes du niveau montré.'));
    nodes.push(sList);

    // ---- Essai et export.
    const sTry = this.section('Essayer dans le camp');
    const trial = readTrialModels();
    const tryActions = el('div', 'workshop-quick');
    const clear = this.button('Retirer les essais', 'retirer-essai', () => this.clearTrial());
    clear.disabled = Object.keys(trial).length === 0;
    tryActions.append(this.button('Essayer dans le camp', 'essayer', () => this.tryInCamp()), clear);
    sTry.append(tryActions, el('div', 'workshop-hint', Object.keys(trial).length ? `Essais enregistrés : ${Object.values(trial).map((m) => m.nom).join(', ')}.` : 'Ouvre l’aperçu du camp (graine 5, prairie) avec ce modèle à la place de celui du dépôt.'));
    const exportBox = el('textarea', 'workshop-export');
    exportBox.spellcheck = false;
    exportBox.readOnly = true;
    exportBox.dataset['field'] = 'export';
    exportBox.value = this.exportText();
    sTry.appendChild(exportBox);
    nodes.push(sTry);

    this.panel.replaceChildren(...nodes);
    this.panel.scrollTop = scroll;
    // Saisie validee au clavier : le focus reprend sur le champ suivant (Tab), precedent (Maj+Tab) ou le meme (Entree)
    // du panneau redessine, une fois la touche terminee.
    const leave = this.keyboardLeave;
    this.keyboardLeave = null;
    if (leave) {
      setTimeout(() => {
        const fields = [...this.panel.querySelectorAll<HTMLElement>('input, select, textarea, button')].filter((n) => !(n as HTMLInputElement).disabled && n.getClientRects().length > 0);
        const index = fields.findIndex((n) => n.dataset['field'] === leave.field);
        const next = index < 0 ? undefined : fields[index + leave.step];
        next?.focus();
        if (next instanceof HTMLInputElement && leave.step !== 0 && next.type !== 'checkbox') next.select();
      }, 0);
    }
  }

  /** Lecture pour les controles et l'automatisation (aucune ecriture) : modele, selection, position a l'ecran. */
  debugState(): { modele: BuildingModel; json: string; niveau: number; selection: Selection; visibles: string[]; vueDuJeu: boolean; mode: string; annulable: boolean; retablissable: boolean; empreinte: string; faction: FactionColor } {
    return {
      modele: clone(this.model), json: this.exportText(), niveau: this.level, selection: this.selection, visibles: [...(this.built?.pieces.keys() ?? [])],
      vueDuJeu: this.gameView, mode: this.mode, annulable: this.history.canUndo, retablissable: this.history.canRedo,
      // Empreinte de la construction du jeu (pieces fusionnees) du modele au niveau montre, toiles de faction dans la
      // couleur d'apercu : celle que l'apercu du camp doit afficher apres « Essayer dans le camp » quand cette couleur est
      // celle du proprietaire (Bleu pour le joueur).
      empreinte: buildingFingerprint(this.model, this.level, this.previewFaction),
      faction: this.previewFaction,
    };
  }

  /** Controle (lecture seule) : couleurs (sRGB 0-255) de la piece visible `pieceId` telle que l'atelier la dessine :
   *  moyenne de ses sommets et part de tons bleus (meme regle que arrowBatiments.couleursDans en jeu). */
  colorsOf(pieceId: string): { rgb: [number, number, number]; bleus: number; sommets: number } | null {
    const mesh = this.built?.pieces.get(pieceId);
    if (!mesh) return null;
    const c = mesh.geometry.getAttribute('color');
    const srgb = (v: number): number => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
    let sr = 0, sg = 0, sb = 0, blue = 0;
    for (let i = 0; i < c.count; i++) {
      const r = srgb(c.getX(i)), g = srgb(c.getY(i)), b = srgb(c.getZ(i));
      sr += r; sg += g; sb += b;
      if (b > r * 1.6 && b > g * 1.15) blue++;
    }
    const n = Math.max(1, c.count);
    return { rgb: [Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)], bleus: +(blue / n).toFixed(3), sommets: c.count };
  }

  /** Position a l'ecran (pixels de la page) du centre d'une piece visible, ou null. */
  screenOf(pieceId: string): { x: number; y: number } | null {
    const mesh = this.built?.pieces.get(pieceId);
    if (!mesh) return null;
    this.scene.updateMatrixWorld();
    this.camera.updateMatrixWorld();
    const v = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()).project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  }

  /** Controle : boite exacte d'une piece visible dans le repere du modele (sommet par sommet) et nombre de ses sommets ;
   *  `tourelle` : la piece est dans le repere de la tourelle. Comparee, dans l'apercu du camp, a
   *  `arrowBatiments.sommetsDans` : la piece essayee est-elle au bon endroit ? */
  boxOf(pieceId: string): { min: Vec3; max: Vec3; sommets: number; tourelle: boolean } | null {
    const mesh = this.built?.pieces.get(pieceId);
    if (!mesh) return null;
    this.scene.updateMatrixWorld();
    const box = new THREE.Box3().setFromObject(mesh, true);
    return { min: box.min.toArray() as Vec3, max: box.max.toArray() as Vec3, sommets: mesh.geometry.getAttribute('position').count, tourelle: this.piece(pieceId)?.partie === 'tourelle' };
  }
}
