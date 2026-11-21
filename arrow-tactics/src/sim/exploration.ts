/**
 * Memoire d'exploration GAMEPLAY du camp du joueur (2026-11-20, demande d'Antoine : les ennemis des
 * vagues n'apparaissent que sur des cases jamais explorees). Une case est exploree des que son
 * centre est entre dans le rayon de vision d'une entite vivante du joueur (meme regle et memes
 * rayons que le brouillard du rendu, sim/vision.ts visionRadiusOf), ou qu'elle fait partie d'un
 * disque explore d'avance (abords du camp au lancement, World.exploreDisc).
 *
 * Calculee depuis les positions SIMULEES, a chaque pas : deterministe, jamais lue depuis le rendu.
 * Le brouillard du rendu (render/fogOfWar.ts) tient sa propre grille, alimentee par les memes sources
 * aux positions affichees (interpolees entre deux pas) : les deux grilles peuvent differer d'une
 * frange de case au bord de la vision ; les regles qui lisent celle-ci prennent une marge
 * (isUnexploredAround).
 */

/** Marge (cases, carre autour de la case) exigee autour d'une case d'apparition de vague : ni elle ni
 *  ses voisines a 2 cases n'ont jamais ete explorees. Couvre la frange d'ecart avec la grille du
 *  rendu et le fondu du noir a la lisiere (0,6 case, render/fogEdge.ts). */
export const WAVE_SPAWN_UNEXPLORED_MARGIN = 2;

export class ExplorationGrid {
  readonly width: number;
  readonly height: number;
  /** Coin (monde) de la case (0, 0). */
  readonly minX: number;
  readonly minZ: number;
  private readonly explored: Uint8Array;

  constructor(boardWidth: number, boardHeight: number) {
    this.width = Math.ceil(boardWidth) + 2;
    this.height = Math.ceil(boardHeight) + 2;
    this.minX = -Math.ceil(boardWidth / 2) - 1;
    this.minZ = -Math.ceil(boardHeight / 2) - 1;
    this.explored = new Uint8Array(this.width * this.height);
  }

  /** Explore les cases dont le centre est a `radius` de (x, z). */
  markDisc(x: number, z: number, radius: number): void {
    const { width, height, minX, minZ, explored } = this;
    const x0 = Math.max(0, Math.floor(x - radius - minX));
    const x1 = Math.min(width - 1, Math.floor(x + radius - minX));
    const z0 = Math.max(0, Math.floor(z - radius - minZ));
    const z1 = Math.min(height - 1, Math.floor(z + radius - minZ));
    const r2 = radius * radius;
    for (let cz = z0; cz <= z1; cz++) {
      const dz = cz + minZ + 0.5 - z;
      for (let cx = x0; cx <= x1; cx++) {
        const dx = cx + minX + 0.5 - x;
        if (dx * dx + dz * dz <= r2) explored[cz * width + cx] = 1;
      }
    }
  }

  /** Case de (x, z) deja exploree ; faux hors de la grille. */
  isExplored(x: number, z: number): boolean {
    const cx = Math.floor(x - this.minX);
    const cz = Math.floor(z - this.minZ);
    if (cx < 0 || cz < 0 || cx >= this.width || cz >= this.height) return false;
    return this.explored[cz * this.width + cx] === 1;
  }

  /** Vrai si la case de (x, z) et toutes celles a `margin` cases autour (carre) n'ont jamais ete
   *  explorees. */
  isUnexploredAround(x: number, z: number, margin: number): boolean {
    const cx = Math.floor(x - this.minX);
    const cz = Math.floor(z - this.minZ);
    for (let dz = -margin; dz <= margin; dz++) {
      const tz = cz + dz;
      if (tz < 0 || tz >= this.height) continue;
      for (let dx = -margin; dx <= margin; dx++) {
        const tx = cx + dx;
        if (tx < 0 || tx >= this.width) continue;
        if (this.explored[tz * this.width + tx] === 1) return false;
      }
    }
    return true;
  }

  /** Nombre de cases explorees (controles, tests). */
  exploredCount(): number {
    let n = 0;
    for (let i = 0; i < this.explored.length; i++) n += this.explored[i]!;
    return n;
  }
}
