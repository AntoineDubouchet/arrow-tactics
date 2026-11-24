import * as THREE from 'three';
import { ambiance } from './ambiance';

/**
 * FENETRES ALLUMEES (2026-11-28, ambiance d'essai `?ambiance=sousbois-nuit`, render/ambiance.ts `windows`) : emission
 * ambree discrete des vitres des batiments du joueur, sans aucune lumiere dynamique.
 *
 * Les batiments (OBJ du dossier models/buildings, glTF KayKit charges a la demande) n'ont qu'un materiau, l'atlas de
 * nuanciers `hexagons_medieval.png` (8 x 4 cases). Inspection des modeles (passe du 2026-11-28) : la plupart des VITRES
 * utilisent la meme case de l'atlas (colonne 7, ligne 2 ; G76 n'en allumait qu'une bande etroite, voir VITRE ENTIERE),
 * et rien d'autre ne l'utilise dans les batiments du joueur (cadrans d'horloge, cibles du camp de tir et entree de la
 * mine sont sur d'autres cases). Le masque est donc cette case, en coordonnees de texture ; OBJ et glTF ne lisent pas
 * l'axe vertical dans le meme sens (texture.flipY), le masque est retourne selon le materiau. Aucun fichier de modele
 * modifie.
 *
 * TOUR DE LA BALISTE (2026-11-23, G78, demande d'Antoine) : ses 10 ouvertures en arc (90 faces du modele
 * `tower_base`, plateforme de la Baliste) ne sont pas des meurtrieres, contrairement a ce que notait G76 : ce sont les
 * memes fenetres que celles des maisons (meme eventail de 10 points d'UV, 9 triangles), placees sur une autre case de
 * l'atlas, la case ardoise sombre (3 colonnes a gauche, 1 ligne plus haut : u -0,375, v +0,25). Leur bande est donc la
 * bande des vitres decalee d'autant ; elle ne touche que ces 90 faces dans la tour, mais aussi, sur d'autres modeles,
 * des cheminees, la forge, l'entree de la mine et le bas de l'Ecurie et du Camp de mineur : elle n'est appliquee qu'au
 * modele `tower_base` (render/assetLibrary.ts). Meme GLSL et meme cle de programme pour tous : seules les valeurs des
 * uniformes du materiau changent.
 *
 * VITRE ENTIERE (2026-11-24, G79, demande d'Antoine : « un petit point noir au centre des fenetres ») : chaque vitre
 * est un eventail de 9 triangles autour d'un sommet central dont l'UV est placee HORS du contour de la vitre, au-dessus
 * du sommet de l'arc dans la case (v 0,708 pour un contour de 0,549 a 0,613 ; tour : meme eventail decale). La bande
 * etroite de G76 (v 0,592 a 0,652) n'allumait donc qu'un anneau : le centre (17 a 20 % de la vitre) et le bas (22 a 32
 * %) restaient eteints, seulement 51 a 57 % de la vitre brillait. Le masque couvre maintenant toute la hauteur de la
 * case (u inchange : il couvrait deja toute sa largeur ; un rectangle serre sur l'eventail ne suffit pas, l'anticrenelage
 * evalue les bords a des UV extrapolees). Mesure sur tous les modeles : dans les batiments du jeu, la case des vitres ne
 * porte que des vitres ; la case ardoise, allumee sur la seule tour de la Baliste, n'y porte que ses ouvertures (elle
 * porte d'autres pieces ailleurs, voir plus haut) ; encadrements, appuis et murs sont sur d'autres cases et restent
 * sombres. Les decors de l'editeur marques (auvent du Marche, caisse du Chantier naval) ne passent jamais par une vue
 * de batiment, donc jamais allumes. Limite : sur une vitre vue tres en biais, l'anticrenelage peut encore evaluer un
 * bord a une UV extrapolee hors de la case (petit point sombre possible, non observe au zoom de jeu).
 * Facteur d'emission CONSTANT (0,8, l'eclat moyen d'avant) au lieu de 0,55 + 0,9 x luminance du texel : la case est un
 * degrade, qui aurait donne une lueur graduee (centre plus clair) ; lueur ambree uniforme sur toute la vitre, et plus de
 * gain propre a la tour (case ardoise plus sombre).
 *
 * Sans `windows` dans l'ambiance (rendu officiel, ambiances de jour) : rien n'est marque ni modifie.
 */
const WINDOWS = ambiance()?.windows ?? null;

/** Famille de vitres d'un modele : `glass` (case commune des vitres) ou `tower` (ouvertures de la tour de la Baliste). */
export type WindowAtlasKind = 'glass' | 'tower';
/** Masque dans l'atlas (toute la case des vitres de la famille) : colonne u, et v pour une texture lue avec flipY (OBJ) ;
 *  1 - v sinon (glTF). `gain` : facteur propre a la famille (1 : meme eclat, emission constante). */
const BANDS: Record<WindowAtlasKind, { u: readonly [number, number]; vFlip: readonly [number, number]; gain: number }> = {
  glass: { u: [0.751, 0.874], vFlip: [0.501, 0.749], gain: 1 },
  tower: { u: [0.376, 0.499], vFlip: [0.751, 0.999], gain: 1 },
};
/** Facteur d'emission dans le masque (constant, G79) : moyenne de l'ancien 0,55 + 0,9 x luminance sur les vitres. */
const GLOW_FACTOR = '0.8';

/** Marque les materiaux de l'atlas d'un modele de batiment du JOUEUR (appele au chargement, render/assetLibrary.ts).
 *  Le marquage est copie par Material.clone (userData) : les vues de batiments (render/buildingView.ts) le lisent. */
export function markWindowAtlas(root: THREE.Object3D, kind: WindowAtlasKind = 'glass'): void {
  if (!WINDOWS) return;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if ('emissive' in m && (m as THREE.MeshStandardMaterial).map) m.userData['windowAtlas'] = kind;
    }
  });
}

/** Etat d'allumage d'un materiau (0 eteint, 1 allume) : un chantier reste eteint jusqu'a la fin de sa construction. */
export interface WindowGlow {
  value: number;
}

/** Greffe l'emission des vitres sur un materiau marque (clone propre a une vue de batiment) ; null si non concerne.
 *  A appeler AVANT render/contactMap.ts applyContactShading (qui enchaine la greffe precedente). */
export function applyWindowGlow(material: THREE.Material): WindowGlow | null {
  const kind = material.userData['windowAtlas'] as WindowAtlasKind | undefined;
  if (!WINDOWS || !kind) return null;
  const map = (material as THREE.MeshStandardMaterial).map;
  if (!map) return null;
  const band = BANDS[kind] ?? BANDS.glass;
  const v = map.flipY ? band.vFlip : ([1 - band.vFlip[1], 1 - band.vFlip[0]] as const);
  const on: WindowGlow = { value: 1 };
  const uniforms = {
    windowGlowColor: { value: new THREE.Color(WINDOWS.color).multiplyScalar(WINDOWS.intensity * band.gain) },
    windowGlowBand: { value: new THREE.Vector4(band.u[0], band.u[1], v[0], v[1]) },
    windowGlowOn: on,
  };
  const prev = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    prev?.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 windowGlowColor;\nuniform vec4 windowGlowBand;\nuniform float windowGlowOn;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
#ifdef USE_MAP
	{
		float windowIn = step( windowGlowBand.x, vMapUv.x ) * step( vMapUv.x, windowGlowBand.y ) * step( windowGlowBand.z, vMapUv.y ) * step( vMapUv.y, windowGlowBand.w );
		totalEmissiveRadiance += windowGlowColor * ( windowGlowOn * windowIn * ${GLOW_FACTOR} );
	}
#endif`,
      );
  };
  material.customProgramCacheKey = () => `${prevKey ? prevKey.call(material) : ''}|windows`;
  return on;
}
