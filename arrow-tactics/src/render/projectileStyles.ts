import * as THREE from 'three';
import { COLORS } from '../config/constants';
import { colorNumber, defaultProjectileStyles, parseProjectileStyles, type ArrowStyle, type ProjectileStyleSet } from '../data/projectileStyles';
import type { Team } from '../sim/entity';

/**
 * APPARENCE DES PROJECTILES EN JEU (2026-12-01, data/projectileStyles.ts) : styles lus au demarrage dans
 * `public/projectiles.json` (exporte par l'editeur d'equipement, section « Projectiles ») ; sans fichier, ou fichier
 * illisible : apparence d'origine. L'editeur, dans la meme page, les remplace en direct (setProjectileStyles) : les
 * projectiles tires ensuite les prennent. Rendu seulement.
 */
export const PROJECTILE_STYLES_FILE = '/projectiles.json';

let current: ProjectileStyleSet = defaultProjectileStyles();
const listeners = new Set<() => void>();

/** Lit `public/projectiles.json` (au lancement du jeu) ; absent ou illisible : apparence d'origine. */
export async function loadProjectileStyles(): Promise<void> {
  try {
    const response = await fetch(PROJECTILE_STYLES_FILE, { cache: 'no-cache' });
    if (!response.ok) return;
    current = parseProjectileStyles(await response.json());
  } catch (error) {
    console.warn("projectiles.json illisible : apparence d'origine des projectiles.", error);
  }
}

/** Styles en vigueur. */
export function projectileStyles(): ProjectileStyleSet {
  return current;
}

/** Remplace les styles en vigueur (editeur) et previent les vues qui en gardent une copie. */
export function setProjectileStyles(next: ProjectileStyleSet): void {
  current = next;
  for (const listener of listeners) listener();
}

/** Abonnement aux changements de styles (carreau de la Baliste : recoloration de son modele). */
export function onProjectileStylesChange(listener: () => void): void {
  listeners.add(listener);
}

const materials = new Map<number, THREE.MeshLambertMaterial>();
function material(color: number): THREE.MeshLambertMaterial {
  let m = materials.get(color);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color });
    materials.set(color, m);
  }
  return m;
}

function box(w: number, h: number, d: number, color: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color));
  mesh.position.z = z;
  return mesh;
}

/** FLECHE REGLABLE (2026-12-01) : fut, pointe devant (-Z local, sens du vol des vues de fleches) et empennage
 *  derriere, en boites, a l'echelle du style. Avec les reglages d'origine (fut 0,5 x 0,035, pointe 0,06, empennage
 *  0,14), c'est exactement la fleche de l'Archer d'avant. `team` : couleur du camp de l'empennage (empennageCamp) ;
 *  null : couleur du style. Materiaux partages par couleur. */
export function buildArrowMesh(style: ArrowStyle, team: Team | null): THREE.Group {
  const g = new THREE.Group();
  const L = style.longueur, e = style.epaisseur, p = style.pointe, f = style.empennage;
  const tipDepth = (p * 4) / 3;
  const fletchDepth = (f * 4) / 7;
  const fletch = style.empennageCamp && team ? (team === 'player' ? COLORS.playerHead : COLORS.enemyHead) : colorNumber(style.empennageCouleur);
  g.add(box(e, e, L, colorNumber(style.futCouleur), 0));
  g.add(box(p, p, tipDepth, colorNumber(style.pointeCouleur), -(L / 2 + tipDepth / 2 - 0.01)));
  if (f > 0) g.add(box(f, f / 7, fletchDepth, fletch, L / 2 - fletchDepth / 2 + 0.01));
  g.scale.setScalar(style.echelle);
  return g;
}
