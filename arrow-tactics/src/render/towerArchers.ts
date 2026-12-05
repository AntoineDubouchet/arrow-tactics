import * as THREE from 'three';
import type { TowerGarrisonConfig } from '../data/buildings';
import type { Entity } from '../sim/entity';
import { applyContactShadingTo } from './contactMap';
import { toonUnitClips } from './toonUnitRig';
import { buildArcher } from './unitMesh';

/**
 * Archers de la Tour (2026-12-04, demande d'Antoine : « mettre au moins un archer dans la tour et qui synchronise son
 * animation avec le tir de la tour » ; choix d'Antoine : 1 a 4 archers selon le rang, fleches qui partent de leur
 * main ; puis « une petite ronde, pas grand-chose, juste assez pour donner vie a la garde »). RENDU SEULEMENT : la
 * simulation ignore ces archers (aucun changement de jeu).
 *
 *  - Garnison : nombre d'archers par niveau AFFICHE (TowerGarrisonConfig.archersByLevel, 2026-12-05 : 1 du N1 au N3,
 *    2 du N4 au N6, 3 aux N7-N8, 4 aux N9-N10 ; jamais plus que de fleches par salve), sur la plateforme du modele
 *    d'atelier, places chaque image par la matrice monde du modele (relief et rotation compris). A partir du N9, deux
 *    d'entre eux (un sur deux dans l'ordre de tir) sont a l'etage du dessous, dans la salle a baies
 *    (TowerGarrisonConfig.lowerFloor).
 *  - Ronde : sans cible, les archers font le tour de leur etage en marchant lentement (clip `walk`) et s'arretent a
 *    chaque coin, le regard vers l'exterieur (en bas : face a la baie). Meme circuit pour tous ceux d'un etage, decale
 *    dans le temps d'un tour / nombre d'archers de l'etage : ils ne se rejoignent jamais (decalage plus long que la plus
 *    longue pause). Avec une cible, ils s'arretent ou ils sont et tirent ; la ronde reprend au meme point.
 *  - Tour de role : la n-ieme fleche tiree par la Tour est lachee par l'archer n modulo leur nombre (compteur garde
 *    d'une salve a l'autre : chacun a environ (nombre d'archers) x 0,3 s entre deux fleches).
 *  - Synchronisation : la simulation donne le temps restant avant la prochaine fleche (`volley.timer` pendant une
 *    salve, `timer` de recharge sinon, quand la Tour a une cible). Des que ce temps passe sous le temps de bandage,
 *    l'archer suivant commence son geste au bon endroit du clip pour lacher la corde au pas du tir. Une fleche non
 *    annoncee (cible apparue au dernier moment) fait jouer le geste a partir du lacher.
 *  - Les fleches partent de la main de corde de l'archer qui tire (repere `RightHand` du modele), a l'instant ou
 *    le rendu les voit pour la premiere fois ; trajet et touche restent ceux de la simulation.
 *  - Animations au temps de PARTIE (vitesse de jeu, pause) : sinon le lacher derive du tir simule.
 *  - Programme de l'archer anime prepare derriere l'ecran de chargement (exposeForShaderWarmup) : sa premiere
 *    compilation figeait l'image plus de 2 s a la premiere Tour terminee (mesure, navigateur sans cache).
 */

/** Part du clip d'attaque ou la corde est lachee (archer Toon RTS : 1,2 s sur 1,75 s apres recadencage,
 *  render/toonUnitRig.ts ; meme proportion pour le modele de repli). */
const RELEASE_FRACTION = 1.2 / 1.75;
/** Temps de bandage sur la Tour (secondes de partie) : le clip est accelere pour lacher la corde en ce temps. */
const DRAW_SECONDS = 0.6;
/** Vitesse de rotation d'un archer (rad/s). */
const TURN_SPEED = 7;
/** Fondu entre deux poses (s). */
const FADE_SECONDS = 0.2;
/** Cadence du clip de marche pendant la ronde (pas lent, sans glisser a la vitesse de ronde). */
const ROUND_WALK_TIME_SCALE = 0.55;

interface Archer {
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  /** Roles du modele (`idle`, `combatIdle`, `attack`...) et `round` : marche lente de la ronde. */
  actions: Record<string, THREE.AnimationAction>;
  hand: THREE.Object3D | null;
  /** Rang de la fleche (compteur de la Tour) pour laquelle le geste est lance, -1 sinon. */
  drawingFor: number;
  /** Pose de fond jouee hors geste : 'idle', 'combatIdle' ou 'round'. */
  stance: string;
  attacking: boolean;
  yaw: number;
  /** Pas encore oriente (premiere image) : tourne d'un coup. */
  fresh: boolean;
  /** Point vise par la derniere fleche lachee (le temps du geste). */
  aim: { x: number; z: number } | null;
  aimUntil: number;
}

interface Garrison {
  archers: Archer[];
  /** Fleches tirees par la Tour depuis la creation de la garnison. */
  shots: number;
  team: Entity['team'];
  /** Temps de ronde ecoule (arrete pendant le combat). */
  roundClock: number;
}

/** Une Tour a garnir : son entite et la racine de son modele d'atelier (obstacle pose dans la scene). */
export interface GarrisonedTower {
  entity: Entity;
  mesh: THREE.Object3D;
  config: TowerGarrisonConfig;
  /** Niveau affiche par le modele (1 a 10). */
  level: number;
}

/** Circuit de ronde d'un etage : coins (x, z, puis eventuellement la direction du regard a la pause), vitesse,
 *  pauses, hauteur du sol. */
interface Round {
  corners: readonly (readonly [number, number, ...number[]])[];
  speed: number;
  pauses: readonly number[];
  floor: number;
}

/** Ronde du haut au niveau affiche : coins de la derniere disposition atteinte, vitesse et pauses communes. */
function roundAt(config: TowerGarrisonConfig, level: number, floor: number): Round {
  let corners = config.round.layouts[0]!.corners;
  for (const l of config.round.layouts) if (level >= l.fromLevel) corners = l.corners;
  return { corners, speed: config.round.speed, pauses: config.round.pauses, floor };
}

/** Archers au niveau affiche (TowerGarrisonConfig.archersByLevel), jamais plus que de fleches par salve. */
function archersAt(config: TowerGarrisonConfig, level: number, arrows: number): number {
  const table = config.archersByLevel;
  const byLevel = table[Math.min(table.length, Math.max(1, level)) - 1] ?? 1;
  return Math.max(1, Math.min(byLevel, arrows));
}

/** Poste de l'archer `i` sur `count` quand `lower` d'entre eux sont a l'etage du dessous : un sur deux dans l'ordre
 *  de tir (indices 1, 3...), les autres en haut ; `rank` : rang sur son etage, `onFloor` : archers de cet etage. */
function postOf(i: number, count: number, lower: number): { lower: boolean; rank: number; onFloor: number } {
  if (i % 2 === 1 && (i - 1) / 2 < lower) return { lower: true, rank: (i - 1) / 2, onFloor: lower };
  return { lower: false, rank: i - Math.min(lower, Math.floor(i / 2)), onFloor: count - lower };
}

/** Duree d'un tour de ronde (s) : marche de chaque cote, plus la pause au coin d'arrivee. */
function roundLap(round: Round): number {
  const c = round.corners;
  let lap = 0;
  for (let k = 0; k < c.length; k++) {
    const [ax, az] = c[k]!;
    const [bx, bz] = c[(k + 1) % c.length]!;
    lap += Math.hypot(bx - ax, bz - az) / round.speed + (round.pauses[(k + 1) % c.length] ?? 0);
  }
  return lap;
}

/** Position (coordonnees du modele), marche ou non, et direction du regard sur la ronde au temps `t` : sens de la
 *  marche, ou l'exterieur de la plateforme pendant une pause a un coin. */
function roundPose(round: Round, t: number): { x: number; z: number; walking: boolean; dx: number; dz: number } {
  const c = round.corners;
  const n = c.length;
  let cx = 0;
  let cz = 0;
  for (const [x, z] of c) {
    cx += x / n;
    cz += z / n;
  }
  const lap = roundLap(round);
  let r = ((t % lap) + lap) % lap;
  for (let k = 0; k < n; k++) {
    const [ax, az] = c[k]!;
    const [bx, bz] = c[(k + 1) % n]!;
    const walk = Math.hypot(bx - ax, bz - az) / round.speed;
    if (r < walk) {
      const f = r / walk;
      return { x: ax + (bx - ax) * f, z: az + (bz - az) * f, walking: true, dx: bx - ax, dz: bz - az };
    }
    r -= walk;
    const pause = round.pauses[(k + 1) % n] ?? 0;
    const b = c[(k + 1) % n]!;
    if (r < pause) return { x: bx, z: bz, walking: false, dx: b[2] ?? bx - cx, dz: b[3] ?? bz - cz };
    r -= pause;
  }
  const [x, z] = c[0]!;
  return { x, z, walking: false, dx: c[0]![2] ?? x - cx, dz: c[0]![3] ?? z - cz };
}

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export class TowerArchers {
  private readonly group = new THREE.Group();
  private readonly garrisons = new Map<number, Garrison>();
  /** Fleche simulee -> archer qui l'a lachee. */
  private readonly shooterOf = new Map<number, { towerId: number; index: number }>();
  /** Fleche simulee -> point de depart (main de l'archer), fige a sa premiere image. */
  private readonly arrowStarts = new Map<number, { x: number; y: number; z: number }>();
  /** Temps de partie cumule (pour la duree d'une visee). */
  private clock = 0;
  /** Releve des derniers lachers (controles) : geste annonce ou non, temps du clip au tir et temps du lacher. */
  private readonly releases: { tower: number; shot: number; archer: number; announced: boolean; clipTime: number; release: number; timeScale: number; frameDt: number }[] = [];
  /** Temps de partie de la derniere image (la mesure d'un lacher lit l'animation de cette image). */
  private lastGameDt = 0;
  /** Archers de prechauffage, gardes EN VIE hors de la scene : liberer leur materiau supprimerait le programme
   *  compile (three.js libere un programme qui n'a plus aucun materiau). */
  private readonly warmKeep: Archer[] = [];

  constructor(scene: THREE.Object3D) {
    this.group.name = 'tower-archers';
    scene.add(this.group);
  }

  /** Prechauffage (ecran de chargement) : un archer anime pose en (x, y, z) le temps des images de preparation ;
   *  retire ensuite de la scene sans liberer son materiau. */
  exposeForShaderWarmup(x: number, y: number, z: number): () => void {
    const a = this.createArcher('player', 1);
    a.root.position.set(x, y, z);
    a.mixer?.update(0);
    this.warmKeep.push(a);
    return () => {
      a.mixer?.stopAllAction();
      this.group.remove(a.root);
    };
  }

  /** Pas fixe : la Tour `towerId` vient de tirer la fleche `projectileId` vers `aim`. */
  onFired(towerId: number, projectileId: number, aim: { x: number; z: number } | null): void {
    const g = this.garrisons.get(towerId);
    if (!g || g.archers.length === 0) return;
    const index = g.shots % g.archers.length;
    const archer = g.archers[index]!;
    const attack = archer.actions['attack'];
    const announced = archer.drawingFor === g.shots;
    if (attack) {
      this.releases.push({ tower: towerId, shot: g.shots, archer: index, announced, clipTime: attack.time, release: attack.getClip().duration * RELEASE_FRACTION, timeScale: attack.timeScale, frameDt: this.lastGameDt });
      if (this.releases.length > 400) this.releases.shift();
    }
    // Fleche non annoncee : geste joue depuis le lacher.
    if (!announced) this.startDraw(archer, g.shots, 0);
    archer.drawingFor = -1;
    if (aim) {
      archer.aim = aim;
      archer.aimUntil = this.clock + 0.8;
    }
    this.shooterOf.set(projectileId, { towerId, index });
    g.shots++;
  }

  /** Depart visuel de la fleche `projectileId` : main de l'archer qui l'a lachee, figee a la premiere demande. */
  arrowStart(projectileId: number): { x: number; y: number; z: number } | undefined {
    const known = this.arrowStarts.get(projectileId);
    if (known) return known;
    const shooter = this.shooterOf.get(projectileId);
    if (!shooter) return undefined;
    const archer = this.garrisons.get(shooter.towerId)?.archers[shooter.index];
    if (!archer) return undefined;
    archer.root.updateMatrixWorld(true);
    const p = archer.hand ? archer.hand.getWorldPosition(tmp) : archer.root.getWorldPosition(tmp).add(new THREE.Vector3(0, 0.6, 0));
    const start = { x: p.x, y: p.y, z: p.z };
    this.arrowStarts.set(projectileId, start);
    return start;
  }

  /** Oublie les departs des fleches qui ne volent plus. */
  forgetArrows(alive: ReadonlySet<number>): void {
    for (const id of this.shooterOf.keys()) if (!alive.has(id)) this.shooterOf.delete(id);
    for (const id of this.arrowStarts.keys()) if (!alive.has(id)) this.arrowStarts.delete(id);
  }

  /**
   * Chaque image : garnisons creees, ajustees ou retirees ; archers places, tournes et animes. `gameDt` : temps de
   * partie ecoule depuis l'image precedente (0 en pause) ; `sinceStep` : temps de partie ecoule depuis le dernier pas
   * de simulation (interpolation), retire des minuteries lues dans la simulation.
   */
  sync(towers: readonly GarrisonedTower[], lookup: (id: number) => Entity | undefined, gameDt: number, sinceStep: number): void {
    this.clock += gameDt;
    this.lastGameDt = gameDt;
    const seen = new Set<number>();
    for (const t of towers) {
      const e = t.entity;
      const attack = e.buildingAttack;
      if (!attack || !e.alive || e.construction) continue;
      seen.add(e.id);
      const count = archersAt(t.config, t.level, attack.arrows);
      let g = this.garrisons.get(e.id);
      if (g && g.team !== e.team) {
        for (const a of g.archers) this.dispose(a);
        g = undefined;
      }
      if (!g) {
        g = { archers: [], shots: 0, team: e.team, roundClock: 0 };
        this.garrisons.set(e.id, g);
      }
      // Rang achete : archers ajoutes ou retires, les autres gardent leur geste.
      while (g.archers.length < count) g.archers.push(this.createArcher(e.team, t.config.scale));
      while (g.archers.length > count) this.dispose(g.archers.pop()!);
      const garrison = g;

      t.mesh.updateMatrixWorld(true);
      const floor = t.config.floorHeightByLevel[Math.min(t.config.floorHeightByLevel.length, Math.max(1, t.level)) - 1] ?? 0;
      const visible = isShown(t.mesh);
      const target = attack.targetId !== null ? lookup(attack.targetId) : undefined;
      const combat = target !== undefined || attack.volley !== null;
      if (!combat) garrison.roundClock += gameDt;
      const top = roundAt(t.config, t.level, floor);
      const topLap = roundLap(top);
      // Etage du dessous (N9-N10) : la moitie des archers au plus, un sur deux dans l'ordre de tir.
      const below = t.config.lowerFloor && t.level >= t.config.lowerFloor.fromLevel ? t.config.lowerFloor : null;
      const lowerCount = below ? Math.min(below.archers, Math.floor(count / 2)) : 0;
      const bottom: Round | null = below ? { corners: below.corners, speed: t.config.round.speed, pauses: below.pauses, floor: below.floorHeight } : null;
      const bottomLap = bottom ? roundLap(bottom) : 0;

      // Prochaine fleche annoncee par la simulation, et l'archer qui la lachera.
      let untilNext: number | null = null;
      if (attack.volley) untilNext = attack.volley.timer - sinceStep;
      else if (target) untilNext = Math.max(0, attack.timer - sinceStep);
      const next = garrison.archers[garrison.shots % count]!;
      if (untilNext !== null && untilNext <= DRAW_SECONDS && next.drawingFor !== garrison.shots) this.startDraw(next, garrison.shots, Math.max(0, untilNext));

      garrison.archers.forEach((a, i) => {
        // Place sur la ronde de son etage (arretee pendant le combat : tir sur place), decalee d'un tour / nombre
        // d'archers de l'etage.
        const post = postOf(i, count, lowerCount);
        const round = post.lower && bottom ? bottom : top;
        const lap = post.lower && bottom ? bottomLap : topLap;
        const pose = roundPose(round, garrison.roundClock + (post.rank * lap) / post.onFloor);
        tmp.set(pose.x, round.floor, pose.z).applyMatrix4(t.mesh.matrixWorld);
        a.root.position.copy(tmp);
        a.root.visible = visible;
        // Regard : son dernier point de tir le temps du geste, sinon la cible de la Tour, sinon la ronde (sens de la
        // marche, ou l'exterieur aux coins).
        const aim = a.aim && this.clock < a.aimUntil ? a.aim : target ? { x: target.x, z: target.z } : null;
        let want: number;
        if (aim) want = Math.atan2(-(aim.x - tmp.x), -(aim.z - tmp.z));
        else {
          tmp2.set(pose.x + pose.dx, round.floor, pose.z + pose.dz).applyMatrix4(t.mesh.matrixWorld);
          want = Math.atan2(-(tmp2.x - tmp.x), -(tmp2.z - tmp.z));
        }
        const delta = wrapAngle(want - a.yaw);
        const step = a.fresh ? Infinity : TURN_SPEED * gameDt;
        a.yaw = wrapAngle(a.yaw + Math.max(-step, Math.min(step, delta)));
        a.fresh = false;
        a.root.rotation.y = a.yaw;
        // Pose de fond : garde en combat, marche ou repos sur la ronde ; retour a la pose de fond a la fin du geste.
        const stance = combat ? 'combatIdle' : pose.walking && a.actions['round'] ? 'round' : 'idle';
        const attackAction = a.actions['attack'];
        if (a.attacking && attackAction && (!attackAction.isRunning() || attackAction.time >= attackAction.getClip().duration - 1e-3)) {
          a.attacking = false;
          this.fadeTo(a, stance, attackAction);
        } else if (!a.attacking && stance !== a.stance) {
          this.fadeTo(a, stance, a.actions[a.stance]);
        }
        a.mixer?.update(gameDt);
      });
    }
    for (const [id, g] of this.garrisons) {
      if (seen.has(id)) continue;
      for (const a of g.archers) this.dispose(a);
      this.garrisons.delete(id);
    }
  }

  /** Controles : archers par Tour (position, visibilite, cap, pose) et derniers lachers. */
  inspect(): { tours: Record<number, { x: number; y: number; z: number; visible: boolean; yaw: number; attacking: boolean; stance: string }[]>; lachers: TowerArchers['releases'] } {
    const tours: Record<number, { x: number; y: number; z: number; visible: boolean; yaw: number; attacking: boolean; stance: string }[]> = {};
    for (const [id, g] of this.garrisons) tours[id] = g.archers.map((a) => ({ x: a.root.position.x, y: a.root.position.y, z: a.root.position.z, visible: a.root.visible, yaw: a.yaw, attacking: a.attacking, stance: a.stance }));
    return { tours, lachers: [...this.releases] };
  }

  clear(): void {
    for (const g of this.garrisons.values()) for (const a of g.archers) this.dispose(a);
    this.garrisons.clear();
    this.shooterOf.clear();
    this.arrowStarts.clear();
  }

  private createArcher(team: Entity['team'], scale: number): Archer {
    const root = buildArcher(team);
    applyContactShadingTo(root, { unit: true });
    root.scale.multiplyScalar(scale);
    this.group.add(root);
    const actions = { ...((root.userData['riggedActions'] as Record<string, THREE.AnimationAction> | undefined) ?? {}) };
    const mixer = (root.userData['riggedMixer'] as THREE.AnimationMixer | undefined) ?? null;
    let hand: THREE.Object3D | null = null;
    root.traverse((o) => {
      if (!hand && o.name === 'RightHand') hand = o;
    });
    const attack = actions['attack'];
    if (attack) {
      // Lacher en DRAW_SECONDS de partie.
      attack.timeScale = (attack.getClip().duration * RELEASE_FRACTION) / DRAW_SECONDS;
      attack.setLoop(THREE.LoopOnce, 1);
      attack.clampWhenFinished = true;
    }
    // Marche lente de la ronde : clip `walk` du modele Toon RTS (ses roles n'ont que la course) ; repli : la course
    // ralentie.
    const walkClip = toonUnitClips('archer').get('walk');
    const round = mixer && walkClip && root.getObjectByName('Bip001_R_Hand') ? mixer.clipAction(walkClip) : actions['walk'];
    if (round) {
      round.setLoop(THREE.LoopRepeat, Infinity);
      round.timeScale = walkClip ? ROUND_WALK_TIME_SCALE : 0.3;
      actions['round'] = round;
    }
    return { root, mixer, actions, hand, drawingFor: -1, stance: 'idle', attacking: false, yaw: 0, fresh: true, aim: null, aimUntil: 0 };
  }

  /** Lance le geste pour la fleche `shot`, corde lachee dans `untilRelease` secondes de partie. */
  private startDraw(a: Archer, shot: number, untilRelease: number): void {
    a.drawingFor = shot;
    const attack = a.actions['attack'];
    if (!attack) return;
    const release = attack.getClip().duration * RELEASE_FRACTION;
    for (const [role, action] of Object.entries(a.actions)) if (role !== 'attack' && action.isRunning()) action.fadeOut(FADE_SECONDS / 2);
    attack.reset();
    attack.time = Math.max(0, release - untilRelease * attack.timeScale);
    attack.setEffectiveWeight(1);
    attack.play();
    a.attacking = true;
  }

  private fadeTo(a: Archer, role: string, from: THREE.AnimationAction | undefined): void {
    const to = a.actions[role];
    a.stance = role;
    if (!to) return;
    to.reset();
    to.setEffectiveWeight(1);
    to.play();
    if (from && from !== to) from.fadeOut(FADE_SECONDS);
    to.fadeIn(FADE_SECONDS);
  }

  private dispose(a: Archer): void {
    a.mixer?.stopAllAction();
    this.group.remove(a.root);
    a.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose();
    });
  }
}

/** Visible seulement si l'objet et tous ses parents le sont (brouillard, effondrement). */
function isShown(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}
