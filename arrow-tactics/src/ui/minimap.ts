import { resolveMapCells, type MapDef } from '../config/mapDef';
import { GROUND_TEXTURES } from '../config/groundSurfaces';
import { resourceNodeCells, resourceOfObstacle } from '../config/resourceNodes';
import { resolveMapHeightField } from '../config/terrainElevation';
import { HUD_COMPACT_BELOW } from './hudDefaultLayout';

/**
 * MINIMAP (2026-11-20, premiere version, demande d'Antoine) : carte du monde en bas a droite, nord en
 * haut, orientation fixe. Canvas 2D, aucune vue 3D.
 *
 * Trois couches :
 *  - TERRAIN : une image d'un pixel par case, calculee UNE fois par carte (buildMinimapTerrain :
 *    herbe, terre, eau, relief eclairci par niveau, arbres, pierre, or) ;
 *  - BROUILLARD : la grille de visibilite de jeu (etat par case : inexplore, explore hors vision,
 *    visible), relue au plus toutes les FOG_REFRESH_MS ; seules les cases dont l'etat a change sont
 *    reecrites, et rien n'est envoye au canvas si rien n'a change. Inexplore : noir, rien du terrain ;
 *    explore hors vision : terrain assombri et desature ; visible : terrain plein ;
 *  - REPERES : unites et batiments du joueur, Paladin et Hotel de ville distincts, ennemis SEULEMENT
 *    sur une case visible a l'instant (l'appelant filtre avec la visibilite de jeu, jamais avec le
 *    brouillard affiche et son delai), cadre de la zone vue par la camera ; redessines au plus toutes
 *    les DOTS_REFRESH_MS (a chaque image pendant un glisser).
 *
 * Interaction : clic gauche et glisser deplacent la camera (onNavigate) ; rien d'autre (ni selection,
 * ni ordre). L'element est au-dessus du canvas de jeu : ses evenements n'atteignent jamais le terrain.
 * Maj (calage du HUD, ui/hudLayout.ts) : pas de navigation.
 *
 * Interface seulement : aucune regle de jeu, lecture seule de ce que l'appelant fournit.
 */

/** Etats de la grille du brouillard (memes valeurs que render/fogOfWar.ts, que l'interface n'importe pas). */
const FOG_EXPLORED = 1;
const FOG_VISIBLE = 2;

/** Bordure et marge interieure du bloc (.minimap, ui/style.css) : 2 x (1 + 3) px. */
const MINIMAP_FRAME_PX = 8;

const FOG_REFRESH_MS = 200;
const DOTS_REFRESH_MS = 100;

/** Terrain d'une carte : un triplet RGB par case, (0, 0, 0) hors de la carte. */
export interface MinimapTerrain {
  /** Coin (monde) de la case (0, 0) et taille en cases. */
  minX: number;
  minZ: number;
  width: number;
  height: number;
  rgb: Uint8Array;
  /** 1 si la case appartient a la carte. */
  inside: Uint8Array;
}

/** Grille de visibilite de jeu (structure de render/fogOfWar.ts FogOfWar). */
export interface MinimapFog {
  readonly state: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly minX: number;
  readonly minZ: number;
}

export type MinimapDotKind = 'hero' | 'townhall' | 'building' | 'wall' | 'unit' | 'enemy' | 'enemyBuilding';

export interface MinimapDot {
  x: number;
  z: number;
  kind: MinimapDotKind;
}

/** Ce que la minimap dessine a un instant : fourni par l'appelant quand un dessin est du. */
export interface MinimapFrame {
  fog: MinimapFog | null;
  dots: readonly MinimapDot[];
  /** Quadrilatere du sol vu par la camera (4 coins monde, dans l'ordre), ou null. */
  view: readonly { x: number; z: number }[] | null;
}

const COLORS = {
  grass: [86, 128, 60],
  dirt: [150, 118, 78],
  mineral: [128, 128, 122],
  sand: [190, 172, 120],
  volcano: [84, 60, 56],
  lava: [214, 96, 40],
  water: [52, 104, 150],
  wood: [38, 82, 48],
  stone: [142, 146, 150],
  gold: [214, 176, 60],
  // Buissons de baies (G64) : rouge baie, distinct de l'or et de la foret.
  food: [196, 52, 72],
} as const;

/** Couleur d'une surface peinte, par categorie de texture (config/groundSurfaces.ts). */
function surfaceColor(surface: string): readonly [number, number, number] | null {
  if (surface === 'lave') return COLORS.lava;
  if (surface === 'sable') return COLORS.sand;
  const category = GROUND_TEXTURES.find((t) => t.id === surface)?.category;
  if (category === 'eau') return COLORS.water;
  if (category === 'terre' || category === 'mixte' || category === 'experimental') return COLORS.dirt;
  if (category === 'mineral') return COLORS.mineral;
  if (category === 'volcan') return COLORS.volcano;
  return category === 'herbe' ? COLORS.grass : null;
}

/** Image du terrain d'une carte (une fois par carte) : sol, surfaces peintes, relief (+9 % de clarte
 *  par niveau), puis arbres, pierre et or sur leurs cases. Etat de la carte a sa creation : un arbre
 *  abattu ensuite reste dessine (limite connue). */
export function buildMinimapTerrain(map: MapDef): MinimapTerrain {
  const cells = resolveMapCells(map);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const c of cells) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.z < minZ) minZ = c.z;
    if (c.z > maxZ) maxZ = c.z;
  }
  if (!Number.isFinite(minX)) { minX = 0; maxX = 0; minZ = 0; maxZ = 0; }
  const width = maxX - minX + 1;
  const height = maxZ - minZ + 1;
  const rgb = new Uint8Array(width * height * 3);
  const inside = new Uint8Array(width * height);
  const put = (x: number, z: number, color: readonly [number, number, number], gain = 1): void => {
    const cx = x - minX;
    const cz = z - minZ;
    if (cx < 0 || cz < 0 || cx >= width || cz >= height) return;
    const i = (cz * width + cx) * 3;
    rgb[i] = Math.min(255, color[0] * gain);
    rgb[i + 1] = Math.min(255, color[1] * gain);
    rgb[i + 2] = Math.min(255, color[2] * gain);
  };
  const field = resolveMapHeightField(map);
  const gainAt = (x: number, z: number): number => 1 + 0.09 * field.levelAt(x, z);
  for (const c of cells) {
    inside[(c.z - minZ) * width + (c.x - minX)] = 1;
    put(c.x, c.z, c.terrain === 'dirt' ? COLORS.dirt : COLORS.grass, gainAt(c.x, c.z));
  }
  for (const s of map.surfaceCells ?? []) {
    const color = surfaceColor(s.surface);
    if (color && inside[(s.z - minZ) * width + (s.x - minX)]) put(s.x, s.z, color, color === COLORS.water ? 1 : gainAt(s.x, s.z));
  }
  for (const o of map.obstacles) {
    const resource = resourceOfObstacle(o);
    if (!resource) continue;
    for (const c of resourceNodeCells(o)) if (inside[(c.z - minZ) * width + (c.x - minX)]) put(c.x, c.z, COLORS[resource]);
  }
  return { minX, minZ, width, height, rgb, inside };
}

/** Cote (px CSS) de la minimap pour une fenetre : la place libre a droite du bouton Construire du
 *  layout officiel (ui/hudDefaultLayout.ts : bord droit du bouton a 758 + 120 px en compact, a
 *  mi-largeur + 238 + 120 px sinon), 12 px de marge de chaque cote, cadre du bloc deduit (MINIMAP_FRAME_PX),
 *  au plus 26 % de la hauteur et 240 px, au moins 96 px. */
export function minimapSize(viewportWidth: number, viewportHeight: number): number {
  const free = (viewportWidth < HUD_COMPACT_BELOW ? viewportWidth - 12 - (758 + 120 + 12) : viewportWidth / 2 - (238 + 120 + 12) - 12) - MINIMAP_FRAME_PX;
  return Math.round(Math.max(96, Math.min(free, viewportHeight * 0.26, 240)));
}

export class Minimap {
  readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  /** Terrain + brouillard, un pixel par case. */
  private readonly base: HTMLCanvasElement;
  private readonly baseCtx: CanvasRenderingContext2D;
  private image: ImageData | null = null;
  private terrain: MinimapTerrain | null = null;
  /** Dernier etat de brouillard dessine par case (255 : jamais dessine). */
  private shown: Uint8Array = new Uint8Array(0);
  private fogAt = -Infinity;
  private dotsAt = -Infinity;
  private dragging = false;
  private size = 0;
  /** Mesures du dernier travail (ms), pour les tests et le diagnostic. */
  readonly stats = { fogMs: 0, fogChanged: 0, drawMs: 0, fogRuns: 0, draws: 0 };

  constructor(
    private readonly frame: () => MinimapFrame,
    private readonly onNavigate: (x: number, z: number) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'minimap';
    this.root.title = 'Minimap : clic ou glisser pour déplacer la caméra';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'minimap-canvas';
    this.ctx = this.canvas.getContext('2d')!;
    this.base = document.createElement('canvas');
    this.baseCtx = this.base.getContext('2d')!;
    this.root.appendChild(this.canvas);
    document.body.appendChild(this.root);
    this.root.hidden = true;

    this.root.addEventListener('pointerdown', (event) => {
      // Rien d'un clic sur la minimap ne doit atteindre le jeu derriere elle.
      event.stopPropagation();
      if (event.button !== 0 || event.shiftKey || !this.terrain) return;
      event.preventDefault();
      this.dragging = true;
      this.root.setPointerCapture(event.pointerId);
      this.navigate(event);
    });
    this.root.addEventListener('pointermove', (event) => {
      if (!this.dragging) return;
      event.stopPropagation();
      this.navigate(event);
    });
    const end = (event: PointerEvent): void => {
      if (!this.dragging) return;
      this.dragging = false;
      if (this.root.hasPointerCapture(event.pointerId)) this.root.releasePointerCapture(event.pointerId);
    };
    this.root.addEventListener('pointerup', end);
    this.root.addEventListener('pointercancel', end);
    for (const type of ['mousedown', 'mouseup', 'click', 'dblclick', 'wheel'] as const) this.root.addEventListener(type, (event) => event.stopPropagation());
    window.addEventListener('blur', () => (this.dragging = false));
    window.addEventListener('resize', () => this.layout());
    this.layout();
  }

  /** Terrain de la carte en cours (null : aucune carte, minimap vide). */
  setTerrain(terrain: MinimapTerrain | null): void {
    this.terrain = terrain;
    this.fogAt = -Infinity;
    this.dotsAt = -Infinity;
    if (!terrain) {
      this.image = null;
      return;
    }
    this.base.width = terrain.width;
    this.base.height = terrain.height;
    this.image = this.baseCtx.createImageData(terrain.width, terrain.height);
    const data = this.image.data;
    for (let i = 3; i < data.length; i += 4) data[i] = 255;
    this.shown = new Uint8Array(terrain.width * terrain.height).fill(255);
    this.layout();
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    if (visible) {
      this.fogAt = -Infinity;
      this.dotsAt = -Infinity;
    }
  }

  isDragging(): boolean {
    return this.dragging;
  }

  /** A appeler chaque image : ne travaille que si un rafraichissement est du. */
  update(now: number): void {
    if (this.root.hidden || !this.terrain) return;
    const dotsDue = this.dragging || now - this.dotsAt >= DOTS_REFRESH_MS;
    if (!dotsDue) return;
    const frame = this.frame();
    if (now - this.fogAt >= FOG_REFRESH_MS) {
      this.fogAt = now;
      this.refreshFog(frame.fog);
    }
    this.dotsAt = now;
    this.draw(frame);
  }

  /** Taille selon la fenetre ; le canvas suit la densite de pixels de l'ecran. */
  private layout(): void {
    const size = minimapSize(innerWidth, innerHeight);
    const t = this.terrain;
    const aspect = t ? t.width / t.height : 1;
    const w = aspect >= 1 ? size : Math.round(size * aspect);
    const h = aspect >= 1 ? Math.round(size / aspect) : size;
    this.size = size;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dotsAt = -Infinity;
  }

  /** Point monde sous le curseur (meme si le bloc est mis a l'echelle par le calage du HUD). */
  private navigate(event: PointerEvent): void {
    const t = this.terrain;
    if (!t) return;
    const rect = this.canvas.getBoundingClientRect();
    const u = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const v = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    this.onNavigate(t.minX + u * t.width, t.minZ + v * t.height);
  }

  /** Brouillard : seules les cases dont l'etat a change sont reecrites ; rien envoye sinon. */
  private refreshFog(fog: MinimapFog | null): void {
    const t = this.terrain;
    const image = this.image;
    if (!t || !image) return;
    const t0 = performance.now();
    const data = image.data;
    const { rgb, inside, width, height } = t;
    const shown = this.shown;
    let changed = 0;
    let y0 = height, y1 = -1;
    for (let z = 0; z < height; z++) {
      // Ligne de la grille du brouillard correspondante (hors grille : inexplore).
      const fz = fog ? z + t.minZ - fog.minZ : -1;
      const rowOk = fog !== null && fz >= 0 && fz < fog.height;
      const fogRow = rowOk ? fz * fog!.width + (t.minX - fog!.minX) : 0;
      for (let x = 0; x < width; x++) {
        const i = z * width + x;
        let state = 0;
        if (!fog) state = FOG_VISIBLE;
        else if (rowOk) {
          const fx = x + t.minX - fog.minX;
          if (fx >= 0 && fx < fog.width) state = fog.state[fogRow + x]!;
        }
        if (!inside[i]) state = 0;
        if (shown[i] === state) continue;
        shown[i] = state;
        changed++;
        if (z < y0) y0 = z;
        if (z > y1) y1 = z;
        const p = i * 4;
        const c = i * 3;
        if (state === FOG_VISIBLE) {
          data[p] = rgb[c]!; data[p + 1] = rgb[c + 1]!; data[p + 2] = rgb[c + 2]!;
        } else if (state === FOG_EXPLORED) {
          // Explore hors vision : assombri et desature, comme le terrain memorise du jeu.
          const r = rgb[c]!, g = rgb[c + 1]!, b = rgb[c + 2]!;
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          data[p] = (r * 0.55 + luma * 0.45) * 0.5; data[p + 1] = (g * 0.55 + luma * 0.45) * 0.5; data[p + 2] = (b * 0.55 + luma * 0.45) * 0.5;
        } else {
          // Inexplore : noir du brouillard, rien du terrain.
          data[p] = 6; data[p + 1] = 7; data[p + 2] = 10;
        }
      }
    }
    if (changed > 0) this.baseCtx.putImageData(image, 0, 0, 0, y0, width, y1 - y0 + 1);
    this.stats.fogMs = performance.now() - t0;
    this.stats.fogChanged = changed;
    this.stats.fogRuns++;
  }

  private draw(frame: MinimapFrame): void {
    const t = this.terrain;
    if (!t) return;
    const t0 = performance.now();
    const ctx = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;
    const sx = W / t.width, sz = H / t.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = sx < 1;
    ctx.fillStyle = '#06070a';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(this.base, 0, 0, W, H);
    const px = (x: number): number => (x - t.minX) * sx;
    const pz = (z: number): number => (z - t.minZ) * sz;
    const unit = Math.max(1, W / Math.max(1, this.size)) * (this.size / 200);
    const square = (x: number, z: number, half: number, fill: string, stroke?: string): void => {
      ctx.fillStyle = fill;
      ctx.fillRect(px(x) - half, pz(z) - half, half * 2, half * 2);
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1, unit); ctx.strokeRect(px(x) - half, pz(z) - half, half * 2, half * 2); }
    };
    // Du moins important au plus important : murs, batiments, unites, ennemis, Hotel de ville, Paladin.
    const order: MinimapDotKind[] = ['wall', 'building', 'unit', 'enemyBuilding', 'enemy', 'townhall', 'hero'];
    for (const kind of order) {
      for (const d of frame.dots) {
        if (d.kind !== kind) continue;
        if (kind === 'wall') square(d.x, d.z, 0.8 * unit, '#3d6fd0');
        else if (kind === 'building') square(d.x, d.z, 1.9 * unit, '#4f8dff');
        else if (kind === 'unit') { ctx.fillStyle = '#9fd0ff'; ctx.beginPath(); ctx.arc(px(d.x), pz(d.z), 1.7 * unit, 0, Math.PI * 2); ctx.fill(); }
        else if (kind === 'enemyBuilding') square(d.x, d.z, 2.1 * unit, '#c83a2e', '#2a0a08');
        else if (kind === 'enemy') { ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(px(d.x), pz(d.z), 1.9 * unit, 0, Math.PI * 2); ctx.fill(); }
        else if (kind === 'townhall') square(d.x, d.z, 3.4 * unit, '#2f6fe0', '#ffffff');
        else {
          // Paladin : losange dore cerne de sombre.
          const r = 4.2 * unit;
          ctx.beginPath(); ctx.moveTo(px(d.x), pz(d.z) - r); ctx.lineTo(px(d.x) + r, pz(d.z)); ctx.lineTo(px(d.x), pz(d.z) + r); ctx.lineTo(px(d.x) - r, pz(d.z)); ctx.closePath();
          ctx.fillStyle = '#ffd24a'; ctx.fill();
          ctx.strokeStyle = '#1a1206'; ctx.lineWidth = Math.max(1, unit); ctx.stroke();
        }
      }
    }
    // Zone cadree par la camera.
    if (frame.view && frame.view.length >= 3) {
      ctx.beginPath();
      frame.view.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p.x), pz(p.z)) : ctx.lineTo(px(p.x), pz(p.z))));
      ctx.closePath();
      ctx.lineWidth = Math.max(1, 1.2 * unit);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.stroke();
      ctx.lineWidth = Math.max(1, 0.8 * unit);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.stroke();
    }
    this.stats.drawMs = performance.now() - t0;
    this.stats.draws++;
  }
}
