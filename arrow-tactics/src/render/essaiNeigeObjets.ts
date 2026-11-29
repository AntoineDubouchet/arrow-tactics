import * as THREE from 'three';
import { DEPOSIT_ROCK_MODEL } from './rocks';
import type { EnvironmentAssets } from './assetLibrary';
import { ESSAI_G84, essaiUniforms } from './essaiG84';
import { WATER_NOISE_GLSL, waterUniforms } from './waterField';

/**
 * ESSAI (recherche, passe « finition 4194 » du 2026-11-26, demande d'Antoine) : NEIGE DEPOSEE SUR LES OBJETS, etat
 * `neigeObjets`. Purement visuel ; compile seulement avec `?essai`, a chaud par un uniforme (rien sans la neige du sol).
 *
 *  - OU : la ou la neige est posee au sol. Le shader relit la MEME couverture que le sol (render/essaiSols.ts : meme
 *    bruit, meme cause de la carte, meme etendue ; couvert des arbres compris), au point monde du fragment, un peu plus
 *    large : un objet retient la neige au bord d'une plaque.
 *  - QUOI : les FACETTES TOURNEES VERS LE CIEL (normale de facette calculee dans le fragment : les modeles sont
 *    facettes), avec un bord irregulier ; les flancs gardent leur matiere : la silhouette se lit toujours.
 *  - ARBRES TEMOINS : le feuillage seulement (materiaux verts des prototypes ; troncs intacts). GISEMENTS : le rocher
 *    KayKit seulement ; l'or (pepites, filons) et les eclats sombres qui l'encadrent restent nus : les veines se lisent.
 * Les materiaux sont partages par tous les clones d'un prototype : un seul passage par materiau.
 */

const NEIGE_HEAD = `
uniform highp sampler2DArray uNeigeChamp;
uniform vec4 uWaterRect;
uniform float uWaterOn;
uniform vec4 uEssaiPose;
uniform vec4 uEssaiPose2;
uniform vec4 uEssaiRelief;
uniform vec4 uEssaiNeigeObj;
varying vec3 vNeigeW;
${WATER_NOISE_GLSL}`;

const NEIGE_FRAGMENT = `
	if ( uEssaiNeigeObj.x > 0.5 && uEssaiRelief.w > 0.5 && uWaterOn > 0.5 ) {
		vec3 esN = normalize( cross( dFdx( vNeigeW ), dFdy( vNeigeW ) ) );
		vec2 esUv = ( vNeigeW.xz - uWaterRect.xy ) * uWaterRect.zw;
		vec4 esField = texture( uNeigeChamp, vec3( esUv, 0.0 ) );
		vec4 esCause = texture( uNeigeChamp, vec3( esUv, 1.0 ) );
		float esRc = uEssaiPose2.x > 0.5 ? texture( uNeigeChamp, vec3( esUv, 3.0 ) ).r : esCause.g;
		float esTh = mix( 0.74, 0.42, max( esRc, esField.b * 0.8 ) ) + uEssaiPose.z;
		float esF = waterNoise( vNeigeW.xz * 0.6 + 17.0 ) + ( waterNoise( vNeigeW.xz * 2.76 + 28.9 ) - 0.5 ) * 0.3;
		float esZone = smoothstep( esTh - 0.06, esTh + 0.1, esF );
		float esBord = smoothstep( 0.42, 0.62, esN.y + ( waterNoise( vNeigeW.xz * 3.1 + vNeigeW.y * 2.3 ) - 0.5 ) * 0.45 );
		float esK = esZone * esBord * uEssaiPose.w * uEssaiNeigeObj.y;
		diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.9, 0.93, 0.98 ) * ( 0.95 + 0.07 * waterNoise( vNeigeW.xz * 5.0 ) ), esK );
	}`;

/** Ajoute la neige d'essai a un materiau (une fois ; enchaine le onBeforeCompile existant). */
function enneiger(material: THREE.Material): void {
  if (material.userData['essaiNeige']) return;
  material.userData['essaiNeige'] = true;
  const avant = material.onBeforeCompile;
  const cle = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    avant.call(material, shader, renderer);
    Object.assign(shader.uniforms, {
      uNeigeChamp: essaiUniforms.uEssaiCause,
      uWaterRect: waterUniforms.uWaterRect,
      uWaterOn: waterUniforms.uWaterOn,
      uEssaiPose: essaiUniforms.uEssaiPose,
      uEssaiPose2: essaiUniforms.uEssaiPose2,
      uEssaiRelief: essaiUniforms.uEssaiRelief,
      uEssaiNeigeObj: essaiUniforms.uEssaiNeigeObj,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNeigeW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
	{
		vec4 esW = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		esW = instanceMatrix * esW;
	#endif
		vNeigeW = ( modelMatrix * esW ).xyz;
	}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${NEIGE_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${NEIGE_FRAGMENT}`);
  };
  material.customProgramCacheKey = () => `${cle.call(material)}|essai-neige-objets`;
  material.needsUpdate = true;
}

/** Feuillage : teinte nettement verte (les troncs, bruns ou gris, ne prennent pas de neige). */
function estFeuillage(material: THREE.Material): boolean {
  const c = (material as THREE.MeshStandardMaterial).color;
  if (!c) return false;
  return c.g > c.r * 1.08 && c.g >= c.b * 0.95;
}

const faits = new WeakSet<object>();

/** Pose la neige d'essai sur les materiaux des arbres et du rocher des gisements des assets (une fois par jeu
 *  d'assets). Renvoie le nombre de materiaux traites (controle). */
export function essaiNeigeObjets(assets: EnvironmentAssets): number {
  if (!ESSAI_G84 || faits.has(assets)) return 0;
  faits.add(assets);
  let n = 0;
  const parcourir = (root: THREE.Object3D | undefined, filtre: (m: THREE.Material) => boolean): void => {
    root?.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!filtre(m) || m.userData['essaiNeige']) continue;
        enneiger(m);
        n++;
      }
    });
  };
  for (const tree of assets.trees) parcourir(tree, estFeuillage);
  parcourir(assets.propsByName[DEPOSIT_ROCK_MODEL], () => true);
  return n;
}
