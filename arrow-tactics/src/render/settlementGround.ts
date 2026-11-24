import { cellKey } from '../config/mapDef';
import { getBuilding } from '../data/buildings';
import type { GroundTextureId } from '../config/groundSurfaces';
import { buildingDirtShapes, COMPACT_APRON, dirtCells, dirtDistance, entrancePoint, JOIN, shapesBounds, smallHoles, type DirtShape } from '../data/settlementShapes';

/**
 * Sol du village (2026-11-02, demande d'Antoine ; REPRIS le 2026-11-23 : renflements et raccords irreguliers) : a la
 * pose d'un batiment du joueur, le sol est repeint en terre battue autour de lui, avec les MEMES formes que la terre
 * du camp de depart (data/settlementShapes.ts) : abords qui suivent son emprise et son orientation, parvis devant
 * son entree, et, si ces abords ne touchent pas deja de la terre, une courte LIAISON droite vers la terre la plus
 * proche (au plus SETTLEMENT_PATH_MAX_TILES cases). Les jonctions avec la terre existante (chemins du village,
 * batiments precedents) sont arrondies par la meme union lissee. Les batiments du camp de depart sont deja traces
 * dans la carte (data/villagePaths.ts) : ils sont ignores ici (`inMap`), l'apercu et la partie restent identiques.
 *
 * Purement visuel : jamais lu par la simulation, le pathfinding ni la carte (MapDef reste intacte, l'orchestration
 * repeint le sol du plateau, Board.terrain). Calcul pur et deterministe : memes batiments dans le meme ordre -> memes
 * cases. Valeurs PROVISOIRES.
 */

export const SETTLEMENT_SURFACE: GroundTextureId = 'terre-battue';
/** Distance maximale (cases) de la liaison vers la terre existante. */
export const SETTLEMENT_PATH_MAX_TILES = 20;
/** Demi-largeur (cases) d'une liaison. */
const LINK_HALF_WIDTH = 0.48;

/** Batiment pose : type, centre et rotation visuelle (bornes monde de son emprise, pour l'identifier). */
export interface SettlementSite {
  buildingId: string;
  x: number;
  z: number;
  rotationY: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Pieces de mur (BuildingDef.wallPiece) : ni terre battue ni chemin (une
 *  ligne de palissade tracerait une toile de chemins). Les autres batiments
 *  du joueur, Baliste comprise, en laissent. */
export function leavesSettlementGround(buildingId: string): boolean {
  return buildingId === 'ballista' || getBuilding(buildingId).wallPiece === undefined;
}

/**
 * Cases de terre battue des batiments `sites`, dans leur ordre de pose. `canPaint` : case repeignable (dans la carte,
 * pas de l'eau) ; une case refusee est simplement sautee. `existing` : cles des cases deja en terre battue dans la
 * carte (chemins et abords du camp de depart). `inMap` : batiment deja trace par la carte (camp de depart), ignore.
 */
export function settlementGroundCells(
  sites: readonly SettlementSite[],
  canPaint: (x: number, z: number) => boolean,
  existing: ReadonlySet<string> = new Set(),
  inMap: (site: SettlementSite) => boolean = () => false,
): Set<string> {
  const out = new Set<string>();
  const isDirt = (x: number, z: number): boolean => existing.has(cellKey(x, z)) || out.has(cellKey(x, z));
  // Distance signee approchee de la terre deja presente (cases) : union lissee avec les nouvelles formes.
  const dirtField = (x: number, z: number): number => {
    if (isDirt(x, z)) return -0.5;
    let best = Infinity;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if ((dx || dz) && isDirt(x + dx, z + dz)) best = Math.min(best, Math.hypot(dx, dz));
    return best === Infinity ? 3 : best - 0.5;
  };
  for (const site of sites) {
    if (inMap(site)) continue;
    const shapes: DirtShape[] = buildingDirtShapes(site.buildingId, site.x, site.z, site.rotationY);
    // Deja relie si ses abords touchent de la terre ; sinon, liaison droite vers la case de terre la plus proche.
    const b = shapesBounds(shapes, 1);
    let touching = false;
    for (let z = Math.floor(b.minZ); z <= Math.ceil(b.maxZ) && !touching; z++) {
      for (let x = Math.floor(b.minX); x <= Math.ceil(b.maxX) && !touching; x++) if (isDirt(x, z) && dirtDistance(shapes, x + 0.5, z + 0.5) < JOIN * 0.5) touching = true;
    }
    if (!touching) {
      const from = entrancePoint(site.buildingId, site.x, site.z, site.rotationY);
      let target: { x: number; z: number } | null = null;
      let bestD = Infinity;
      const R = SETTLEMENT_PATH_MAX_TILES;
      for (let z = Math.floor(from.z - R); z <= Math.ceil(from.z + R); z++) {
        for (let x = Math.floor(from.x - R); x <= Math.ceil(from.x + R); x++) {
          if (!isDirt(x, z)) continue;
          const d = Math.hypot(x + 0.5 - from.x, z + 0.5 - from.z);
          if (d < bestD && d <= R) {
            bestD = d;
            target = { x: x + 0.5, z: z + 0.5 };
          }
        }
      }
      if (target) shapes.push({ kind: 'capsule', ax: from.x, az: from.z, bx: target.x, bz: target.z, ra: LINK_HALF_WIDTH, rb: LINK_HALF_WIDTH });
    }
    const bounds = shapesBounds(shapes, 2);
    for (const c of dirtCells(shapes, canPaint, dirtField, bounds)) out.add(cellKey(c.x, c.z));
    // Petits ilots d'herbe enfermes (entre les abords et la terre existante) : combles.
    for (const c of smallHoles((x, z) => isDirt(x, z) || !canPaint(x, z), bounds)) if (canPaint(c.x, c.z)) out.add(cellKey(c.x, c.z));
  }
  return out;
}

/**
 * Formes de l'HABILLAGE CONTINU (2026-11-29, G77 ; Sous-bois de nuit, render/pathMask.ts) de la terre des batiments
 * `sites`, dans leur ordre de pose : abords compacts (COMPACT_APRON) ; si ces abords ne touchent pas la terre deja
 * presente (terre de la carte `existing`, en cases, et formes des batiments precedents), une liaison droite depuis
 * l'entree vers le point de terre le plus proche (au plus SETTLEMENT_PATH_MAX_TILES cases). Batiments du camp de
 * depart (`inMap`) ignores.
 */
export function settlementGroundShapes(
  sites: readonly SettlementSite[],
  existing: (x: number, z: number) => boolean,
  inMap: (site: SettlementSite) => boolean = () => false,
): DirtShape[] {
  const out: DirtShape[] = [];
  const isDirt = (x: number, z: number): boolean => existing(x, z) || (out.length > 0 && dirtDistance(out, x + 0.5, z + 0.5) < 0);
  for (const site of sites) {
    if (inMap(site)) continue;
    const own = buildingDirtShapes(site.buildingId, site.x, site.z, site.rotationY, COMPACT_APRON);
    const b = shapesBounds(own, 2);
    let touching = false;
    for (let z = Math.floor(b.minZ); z <= Math.ceil(b.maxZ) && !touching; z++) {
      for (let x = Math.floor(b.minX); x <= Math.ceil(b.maxX) && !touching; x++) if (isDirt(x, z) && dirtDistance(own, x + 0.5, z + 0.5) < JOIN) touching = true;
    }
    if (!touching) {
      const from = entrancePoint(site.buildingId, site.x, site.z, site.rotationY, COMPACT_APRON);
      let target: { x: number; z: number } | null = null;
      let bestD = Infinity;
      const R = SETTLEMENT_PATH_MAX_TILES;
      for (let z = Math.floor(from.z - R); z <= Math.ceil(from.z + R); z++) {
        for (let x = Math.floor(from.x - R); x <= Math.ceil(from.x + R); x++) {
          const d = Math.hypot(x + 0.5 - from.x, z + 0.5 - from.z);
          if (d >= bestD || d > R || !isDirt(x, z)) continue;
          bestD = d;
          target = { x: x + 0.5, z: z + 0.5 };
        }
      }
      if (target) own.push({ kind: 'path', points: [{ x: from.x, z: from.z, r: LINK_HALF_WIDTH }, { x: target.x, z: target.z, r: LINK_HALF_WIDTH }] });
    }
    out.push(...own);
  }
  return out;
}
