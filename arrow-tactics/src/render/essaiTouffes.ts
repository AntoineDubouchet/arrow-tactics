import type * as THREE from 'three';
import { essaiUniforms } from './essaiG84';
import { ESSAI_CONTOUR_GLSL, ESSAI_DEBORD_SEUIL, essaiSolUniforms } from './essaiSols';
import { WATER_NOISE_GLSL, waterUniforms } from './waterField';

/**
 * ESSAI G84 : TOUFFES D'HERBE (render/grassTufts.ts), partie sommets. Compile seulement avec `?essai` ; tout uniforme a
 * zero : touffes inchangees.
 *  - Les brins DISPARAISSENT la ou un sol d'essai remplace l'herbe (terre pietinee des portes, berge, acces d'un gue)
 *    et se rarefient sous la litiere : la touffe est repliee sur son pied (rien n'est retire de la carte).
 *  - VENT : les touffes se couchent au passage des rafales (les MEMES bandes que celles dessinees sur la prairie :
 *    meme formule, meme horloge), dans le sens du vent, plus fort a la pointe.
 *  - VENT LEGER (passe « finition 4194 », uEssaiHerbe.x, independant des rafales) : chaque brin flechit doucement, a
 *    son rythme, un peu plus sous des bouffees lentes qui derivent ; jamais couche.
 * `bord` (passe « chemins du 4199 ») : materiau des TOUFFES DE BORD des chemins, posees expres sur la terre par le champ
 * des chemins (render/pathMask.ts) : la regle « aucune touffe dans la terre qui avance » ne les replie pas ; les autres
 * regles (usure des lieux de passage, portes, neige, berge) et le vent restent les memes.
 */
export function essaiTouffes(shader: THREE.WebGLProgramParametersWithUniforms, bord = false): void {
  Object.assign(shader.uniforms, essaiSolUniforms, { uWaterField: essaiUniforms.uEssaiCause, uWaterRect: waterUniforms.uWaterRect, uWaterOn: waterUniforms.uWaterOn, uEssaiHerbe: essaiUniforms.uEssaiHerbe });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
uniform float uEssaiEau;
uniform float uEssaiGue;
uniform vec4 uEssaiSol;
uniform vec4 uEssaiProc;
uniform float uEssaiTime;
uniform vec4 uEssaiRelief;
uniform vec4 uEssaiPose;
uniform vec4 uEssaiPose2;
uniform vec4 uEssaiDivers;
uniform vec4 uEssaiChemin;
uniform float uEssaiAplat;
uniform vec4 uEssaiHerbe;
uniform highp sampler2DArray uWaterField;
uniform vec4 uWaterRect;
uniform float uWaterOn;${WATER_NOISE_GLSL}${ESSAI_CONTOUR_GLSL}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
	{
	#ifdef USE_INSTANCING
		mat4 esM = modelMatrix * instanceMatrix;
	#else
		mat4 esM = modelMatrix;
	#endif
		vec2 esFoot = esM[ 3 ].xz;
		float esKeep = 1.0;
		if ( uWaterOn > 0.5 ) {
			// Champ du sol (render/essaiSols.ts) : R rive, G usure, B couvert, A distance au gue.
			vec4 esC = texture( uWaterField, vec3( ( esFoot - uWaterRect.xy ) * uWaterRect.zw, 0.0 ) );
			// SUITE : pas de touffe sur une dalle de roche placee ni sous la neige (memes plaques que le sol, render/essaiSols.ts).
			if ( uEssaiRelief.x + uEssaiRelief.w > 0.5 ) {
				vec4 esC1 = texture( uWaterField, vec3( ( esFoot - uWaterRect.xy ) * uWaterRect.zw, 1.0 ) );
				float esFar = smoothstep( 0.4, 2.3, ( esC1.r - 0.5 ) * 8.0 ) * ( 1.0 - smoothstep( 0.02, 0.3, esC.g ) ) * ( 1.0 - smoothstep( 0.05, 0.5, esC1.a ) );
				// Finition 4194, neige complete : les abords des chemins et des passages sont couverts aussi.
				if ( uEssaiRelief.w > 0.5 && uEssaiPose.z < -1.0 ) esFar = 1.0;
				// PASSE « CLIMAT » : memes seuils que le sol (etendue reglee, cause fine du relief).
				float esRc = esC1.g;
				if ( uEssaiPose2.x > 0.5 ) esRc = texture( uWaterField, vec3( ( esFoot - uWaterRect.xy ) * uWaterRect.zw, 3.0 ) ).r;
				if ( uEssaiRelief.x > 0.5 ) {
					float esF = waterNoise( esFoot * 0.9 + 31.0 ) + ( waterNoise( esFoot * 4.14 + 52.7 ) - 0.5 ) * 0.3;
					esKeep *= 1.0 - smoothstep( -0.02, 0.05, esF - mix( 0.9, 0.42, esRc * esFar ) - uEssaiPose.x ) * step( 0.03, esRc * esFar ) * smoothstep( 0.4, 0.7, uEssaiPose.y );
				}
				if ( uEssaiRelief.w > 0.5 ) {
					float esF = waterNoise( esFoot * 0.6 + 17.0 ) + ( waterNoise( esFoot * 2.76 + 28.9 ) - 0.5 ) * 0.3;
					// Sous un voile de neige leger (presence faible), les touffes percent ; sous une neige pleine, presque aucune.
					esKeep *= 1.0 - smoothstep( -0.02, 0.07, esF - mix( 0.74, 0.42, max( esRc, esC.b * 0.8 ) ) - uEssaiPose.z ) * esFar * smoothstep( 0.4, 0.75, uEssaiPose.w );
				}
			}
			// SUITE 2 (raccords corriges) : pas de touffe plantee dans la terre qui avance (meme forme que le sol : distance
			// au chemin par cases, bord officiel a un dixieme de case, pied de la touffe compris).
			if ( uEssaiChemin.w > 0.5 && uEssaiChemin.y + uEssaiChemin.z > 0.5 ) {
				vec4 esC2 = texture( uWaterField, vec3( ( esFoot - uWaterRect.xy ) * uWaterRect.zw, 1.0 ) );
				float esPt = ( esC2.r - 0.5 ) * 8.0;
				if ( esPt < 1.1 ) {
					${bord ? '' : 'if ( uEssaiChemin.y > 0.5 && esPt < 0.2 + max( essaiAvancee( esFoot ), 0.0 ) ) esKeep = 0.0;'}
					if ( uEssaiChemin.z > 0.5 && essaiDebord( esFoot, esPt - 0.12, max( esC2.a, esC.g * 0.8 ) ) > ${ESSAI_DEBORD_SEUIL.toFixed(2)} ) esKeep = 0.0;
				}
			}
			if ( uEssaiSol.z > 0.5 ) esKeep *= 1.0 - smoothstep( 0.3, 0.55, esC.g );
			if ( uEssaiSol.y > 0.5 ) esKeep *= 1.0 - 0.8 * smoothstep( 0.3, 0.65, esC.b );
			float esLand = - ( esC.r - 0.5 ) * 12.0;
			float esBw = uEssaiSol.x > 0.5 ? 0.8 : ( uEssaiEau > 0.5 ? 0.4 : 0.0 );
			if ( esBw > 0.0 ) esKeep *= smoothstep( esBw * 0.45, esBw, esLand );
			if ( uEssaiGue > 0.5 ) esKeep *= 1.0 - ( 1.0 - smoothstep( 1.5, 2.6, esC.a * 8.0 ) ) * ( 1.0 - smoothstep( 1.8, 3.0, esLand ) );
		}
		// SUITE, aplat pur : aucune touffe (la matiere se juge seule).
		if ( uEssaiAplat > 0.5 && uEssaiDivers.w > 0.5 ) esKeep = 0.0;
		// Tout ou rien par touffe (seuil tire de sa position) : une touffe a demi presente ne se lit pas.
		transformed *= step( waterHash( esFoot * 7.3 ) * 0.8 + 0.1, esKeep );
		if ( uEssaiProc.w > 0.5 ) {
			float esWave = sin( dot( esFoot, vec2( 0.8, 0.6 ) ) * 0.42 - uEssaiTime * 1.1 + waterNoise( esFoot * 0.07 ) * 6.0 );
			float esGust = smoothstep( 0.72, 1.0, esWave ) * smoothstep( 0.45, 0.7, waterNoise( esFoot * 0.05 + vec2( uEssaiTime * 0.03, 0.0 ) ) );
			float esFlutter = sin( uEssaiTime * 3.1 + waterHash( esFoot * 3.1 ) * 6.2832 ) * 0.04;
			// Deplacement monde (dans le sens du vent) ramene dans le repere de la touffe.
			vec3 esPush = vec3( 0.8, 0.0, 0.6 ) * ( esGust * 0.5 + esFlutter ) * transformed.y * transformed.y;
			transformed += ( esPush * mat3( esM ) ) / max( dot( esM[ 0 ].xyz, esM[ 0 ].xyz ), 1e-4 );
		}
		if ( uEssaiHerbe.x > 0.5 ) {
			// FINITION 4194, VENT LEGER : inclinaison douce dans le sens du vent, oscillation propre a chaque touffe (phase
			// tiree de sa position, deux frequences), renforcees par des bouffees lentes de quelques cases qui derivent.
			// Deplacement de la pointe : 0,03 a 0,12 case (PROVISOIRE).
			float esPh = waterHash( esFoot * 5.3 ) * 6.2832;
			float esBouffee = smoothstep( 0.25, 0.85, waterNoise( esFoot * 0.09 + vec2( uEssaiTime * 0.06, uEssaiTime * 0.035 ) + 13.0 ) );
			float esOsc = 0.62 * sin( uEssaiTime * 1.9 + esPh ) + 0.38 * sin( uEssaiTime * 3.3 + esPh * 1.7 );
			vec3 esPushL = vec3( 0.8, 0.0, 0.6 ) * ( 0.03 + 0.04 * esBouffee + ( 0.025 + 0.025 * esBouffee ) * esOsc ) * transformed.y * transformed.y;
			transformed += ( esPushL * mat3( esM ) ) / max( dot( esM[ 0 ].xyz, esM[ 0 ].xyz ), 1e-4 );
		}
	}`);
}
