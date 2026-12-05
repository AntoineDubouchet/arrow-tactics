import * as THREE from 'three';
import { obstacleCenter, TILE, type ObstacleDef } from '../config/constants';
import { cloneScaledTo, pickRandom, type EnvironmentAssets } from './assetLibrary';
import { essaiArbre } from './essaiArbres';
import { ESSAI_G84 } from './essaiG84';
import { oakFor } from './oaks';

/** Agrandissement VISUEL de tous les arbres (2026-11-01, demande d'Antoine :
 *  ×1,4 au moins, juge a la camera du jeu) : arbres Kenney, arbres isoles
 *  KayKit (props, voir isTreePropModel) et bosquets (batiments
 *  `neutral_trees_*`, voir isTreeBuildingModel). Rendu seul : emprise,
 *  collision et tirs inchanges. Les souches (`*_cut`) ne sont pas des
 *  arbres debout et gardent leur taille. */
export const TREE_VISUAL_SCALE = 1.4;

// Arbres debout (props KayKit, bosquets) : regle unique dans
// config/resourceNodes.ts (aussi sources de bois du Heros).
export { isTreeBuildingModel, isTreePropModel } from '../config/resourceNodes';

/**
 * Arbre-obstacle : un clone d'un vrai modele d'arbre low-poly (voir
 * assetLibrary.ts, Kenney Nature Kit, CC0), mis a l'echelle sur sa hauteur —
 * pas sa largeur, contrairement au rocher : un arbre se juge d'abord a sa
 * hauteur relative aux autres elements du plateau, sa cime peut deborder
 * legerement de la case qu'il occupe (comme avant : un vrai arbre a toujours
 * une ramure plus large que son tronc, ca ne ment pas sur la case qui bloque
 * vraiment, voir OBSTACLES et combatSystem/movementSystem qui n'utilisent
 * que l'emprise au sol, jamais cette geometrie visuelle).
 *
 * Un modele different est tire au sort par arbre (voir TREE_MODELS dans
 * assetLibrary.ts) pour que la carte ne lise pas comme des copies du meme
 * arbre partout — sauf si `def.treeModel` force un modele precis (Antoine
 * designe parfois un arbre par son apparence et veut le meme ailleurs,
 * plutot que de laisser le hasard decider).
 */
export function createTreeObstacle(def: ObstacleDef, assets: EnvironmentAssets, random: () => number): THREE.Group {
  const width = def.tilesX * TILE;
  const depth = def.tilesZ * TILE;
  const { x: centerX, z: centerZ } = obstacleCenter(def);
  // CHENES DE LISIERE (2026-12-05, valides par Antoine, render/oaks.ts) : le chene de l'arbre, pose au centre de l'arbre
  // (pied du GLB) ; emprise, collision, brouillard et abattage inchanges. `?arbres=anciens` : modeles d'avant, ci-dessous.
  const oak = oakFor(def);
  if (oak) {
    const decor = new THREE.Group();
    decor.position.set(centerX, 0, centerZ);
    decor.add(oak);
    return decor;
  }
  const footprint = Math.min(width, depth);

  // Hauteur cible +20 %, demande par Antoine apres le tout premier passage :
  // l'arbre lisait un peu chetif a cote du rocher. `def.scale` multiplie ce
  // resultat pour varier deliberement la stature d'un arbre precis, au-dela
  // de la petite variation aleatoire deja presente ici.
  // TREE_VISUAL_SCALE : agrandissement general des arbres (2026-11-01). La
  // part `random() * 0.4` donne deja une variation deterministe d'environ
  // ±10 % autour de la hauteur moyenne (graine d'aspect).
  const targetHeight = (1.6 + footprint * 0.4 + random() * 0.4) * 1.2 * TREE_VISUAL_SCALE * (def.scale ?? 1);

  const prototype = def.treeModel ? assets.treesByName[def.treeModel] ?? pickRandom(assets.trees, random) : pickRandom(assets.trees, random);
  const tree = cloneScaledTo(prototype, targetHeight, 'height');
  // Rotation forcee si fournie (voir ObstacleDef.rotationY, utilisee par
  // l'editeur de maps pour que la rotation choisie par Antoine survive),
  // sinon tiree par `random` (graine d'aspect, voir obstacleFactory.ts).
  const rotationY = def.rotationY ?? random() * Math.PI * 2;
  // ESSAI (`?essai`, render/essaiArbres.ts) : volumes des deux propositions d'arbres, enfants du clone (caches par
  // defaut), ajoutes AVANT la rotation (le profil du modele se mesure dans son repere) ; aucun tirage de `random`.
  if (ESSAI_G84) essaiArbre(tree, def.treeModel ?? Object.keys(assets.treesByName).find((name) => assets.treesByName[name] === prototype) ?? '', centerX, centerZ, rotationY);
  tree.rotation.y = rotationY;
  tree.position.x += centerX;
  tree.position.z += centerZ;

  return tree;
}
