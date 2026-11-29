import * as THREE from 'three';
import type { MapDef } from '../config/mapDef';
import type { CascadeSite } from '../config/maps/essaiCascade';
import type { TerrainHeightField } from '../config/terrainElevation';
import { ESSAI_ETAT } from './essaiG84';
import type { CascadePied } from './waterField';

/**
 * ESSAI (recherche, passe « eau » du 2026-11-26) : CASCADE CARTOON du site d'essai (config/maps/essaiCascade.ts,
 * MapDef.waterfalls). Purement visuel : la simulation ne lit rien d'ici (le ruisseau et le bassin sont de l'eau
 * profonde, la falaise une falaise). Trois maillages par site :
 *  - la NAPPE : l'eau arrive a plat sur le plateau (levre, fondue dans le ruisseau), passe l'arete et tombe en
 *    parabole jusqu'au bassin ; filets clairs et ecume qui descendent, bords dechiquetes ;
 *  - l'ECUME du pied : bouillon blanc sous la chute, arcs de rides qui s'ecartent, flocons qui derivent. INTEGRATION
 *    G84 (2026-11-27) : ce maillage a plat debordait sur la berge et sur la roche emergee ; l'ecume du pied est
 *    desormais dessinee par l'eau elle-meme (render/waterField.ts, cascadePied ci-dessous), bornee a l'eau visible. Le
 *    maillage reste pour l'historique d'essai (etat cascadeEcume a 0) ;
 *  - la BRUME : un voile bas au pied de la chute.
 * Trois tons seulement (bleu, bleu clair, blanc), formes nettes : lisible au zoom habituel, et jamais confondu avec
 * un gue (un gue est plat, peu profond, a galets ; ici l'eau tombe d'une falaise que personne ne franchit).
 * Les materiaux recoivent l'eclairage de la scene (jour, nuit, torches) ; le brouillard de guerre s'y applique comme
 * au reste (passe plein ecran).
 */
const temps = { value: 0 };
/** 1 : brume bornee a la largeur de la nappe (integration G84, etat cascadeEcume) ; 0 : voile large du build 4197, dont
 *  les extremites se dessinaient devant la roche, de part et d'autre de la chute. */
const borne = { value: 0 };

const BRUIT = `
uniform float uCascT;
uniform float uCascHalf;
uniform float uCascBorne;
varying vec3 vCasc;
float cHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
float cNoise( vec2 p ) {
	vec2 i = floor( p ), f = p - i;
	vec2 u = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( cHash( i ), cHash( i + vec2( 1.0, 0.0 ) ), u.x ), mix( cHash( i + vec2( 0.0, 1.0 ) ), cHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}`;

function materiau(fragment: string, half: number, options: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, ...options });
  m.onBeforeCompile = (shader) => {
    shader.uniforms['uCascT'] = temps;
    shader.uniforms['uCascHalf'] = { value: half };
    shader.uniforms['uCascBorne'] = borne;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aCasc;\nvarying vec3 vCasc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvCasc = aCasc;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${BRUIT}`)
      .replace('#include <map_fragment>', fragment)
      // Eclairee comme un sol a plat, quelle que soit l'orientation de la face (nappe verticale, voile, face arriere) :
      // une chute tournee a l'oppose du soleil resterait sinon presque noire.
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\n\tvec3 normal = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );\n\tvec3 nonPerturbedNormal = normal;');
  };
  // Une cle par fragment : deux materiaux de cascade ne partagent jamais un programme.
  m.customProgramCacheKey = () => `essai-cascade-${fragment.length}-${fragment.charCodeAt(40)}`;
  return m;
}

/** Nappe : aCasc = (abscisse en travers, longueur parcourue depuis l'amont, avancement : -1..0 levre, 0..1 chute). */
const NAPPE = `
	{
		float cF = clamp( vCasc.z, 0.0, 1.0 );
		vec2 cQ = vec2( vCasc.x * 3.1, vCasc.y * 0.85 - uCascT * 2.7 );
		float cN1 = cNoise( cQ ), cN2 = cNoise( cQ * vec2( 2.3, 1.6 ) + vec2( 7.3, - uCascT * 1.5 ) );
		float cStreak = smoothstep( 0.5, 0.57, cN1 * 0.62 + cN2 * 0.38 + cF * 0.12 );
		float cFoam = smoothstep( 0.63, 0.7, cN1 * 0.45 + cN2 * 0.55 - 0.07 + cF * 0.42 );
		vec3 cCol = mix( vec3( 0.075, 0.4, 0.5 ), vec3( 0.2, 0.6, 0.66 ), cF );
		cCol = mix( cCol, vec3( 0.5, 0.82, 0.86 ), cStreak );
		cCol = mix( cCol, vec3( 0.9, 0.97, 0.97 ), max( cFoam, smoothstep( 0.8, 1.0, cF ) * 0.9 ) );
		// Arete : un trait clair, la ou l'eau bascule.
		cCol = mix( cCol, vec3( 0.7, 0.9, 0.92 ), ( 1.0 - smoothstep( 0.0, 0.05, abs( vCasc.z ) ) ) * 0.7 );
		// Bords dechiquetes, plus etroits vers le bas ; levre fondue dans le ruisseau.
		float cEdge = uCascHalf - abs( vCasc.x ) - 0.12 - 0.26 * cN2 - 0.14 * cF;
		if ( cEdge < 0.0 ) discard;
		// Bas de la nappe (integration G84) : il se defait en langues d'ecume au lieu de finir par un trait droit pose sur
		// l'eau (l'ancienne ecume, dessinee au-dessus du sol, cachait ce bord).
		if ( uCascBorne > 0.5 && cF > 0.92 && cNoise( vec2( vCasc.x * 9.0, uCascT * 2.2 ) ) * 0.7 + cN2 * 0.3 < ( cF - 0.92 ) * 11.0 ) discard;
		diffuseColor.rgb = cCol;
		diffuseColor.a = smoothstep( -1.0, -0.35, vCasc.z ) * mix( 0.72, 1.0, smoothstep( -0.3, 0.05, vCasc.z ) );
	}`;

/** Ecume du pied : aCasc = (abscisse en travers, distance a la falaise, 0). */
const ECUME = `
	{
		float cD = length( vec2( max( abs( vCasc.x ) - uCascHalf + 0.35, 0.0 ), vCasc.y - 0.5 ) );
		vec2 cP = vec2( vCasc.x, vCasc.y );
		float cBoil = cNoise( cP * 3.3 + vec2( uCascT * 0.9, - uCascT * 0.7 ) ) * 0.6 + cNoise( cP * 6.1 - vec2( uCascT * 1.3, uCascT * 0.4 ) + 3.0 ) * 0.4;
		float cCore = 1.0 - smoothstep( 0.35, 0.8, cD + ( cBoil - 0.5 ) * 0.7 );
		float cWob = cNoise( cP * 0.9 + 11.0 ) * 2.4;
		float cRing = smoothstep( 0.72, 0.93, sin( cD * 6.2 - uCascT * 2.6 + cWob ) ) * ( 1.0 - smoothstep( 0.9, 2.5, cD ) ) * smoothstep( 0.45, 0.9, cD );
		float cFleck = smoothstep( 0.66, 0.76, cNoise( vec2( vCasc.x * 2.6, cD * 2.2 - uCascT * 0.75 ) + 5.0 ) ) * ( 1.0 - smoothstep( 0.7, 2.0, cD ) );
		float cA = clamp( cCore * 0.95 + cRing * 0.5 + cFleck * 0.55, 0.0, 0.95 );
		if ( cA < 0.02 ) discard;
		diffuseColor.rgb = vec3( 0.84, 0.93, 0.92 );
		diffuseColor.a = cA;
	}`;

/** Brume : aCasc = (abscisse en travers, hauteur 0..1, 0). */
const BRUME = `
	{
		float cN = cNoise( vec2( vCasc.x * 1.7 + uCascT * 0.25, vCasc.y * 2.2 - uCascT * 0.6 ) ) * 0.6 + cNoise( vec2( vCasc.x * 3.4 - uCascT * 0.3, vCasc.y * 4.0 - uCascT * 0.9 ) + 4.0 ) * 0.4;
		float cA = smoothstep( 0.42, 0.75, cN ) * ( 1.0 - smoothstep( 0.25, 1.0, vCasc.y ) ) * smoothstep( 0.0, 0.12, vCasc.y ) * ( 1.0 - smoothstep( uCascHalf - mix( 0.2, 0.5, uCascBorne ), uCascHalf + mix( 0.5, 0.0, uCascBorne ), abs( vCasc.x ) ) );
		// Integration G84 : au ras de l'eau, un voile plus fourni cache le bas de la nappe (l'ecume du pied est maintenant
		// dessinee par l'eau, derriere lui).
		float cBas = uCascBorne * ( 1.0 - smoothstep( 0.02, 0.4, vCasc.y ) ) * smoothstep( 0.28, 0.6, cN ) * ( 1.0 - smoothstep( uCascHalf - 0.5, uCascHalf, abs( vCasc.x ) ) );
		cA = max( cA, cBas * 1.35 );
		if ( cA < 0.02 ) discard;
		diffuseColor.rgb = vec3( 0.9, 0.96, 0.96 );
		diffuseColor.a = min( cA * 0.6, 0.85 );
	}`;

function maillage(positions: number[], normals: number[], casc: number[], indices: number[], material: THREE.Material, order: number): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('aCasc', new THREE.Float32BufferAttribute(casc, 3));
  g.setIndex(indices);
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = order;
  mesh.onBeforeRender = () => { temps.value = (performance.now() / 1000) % 3600; borne.value = ESSAI_ETAT.cascadeEcume === 1 ? 1 : 0; };
  return mesh;
}

/** Hauteurs du haut et du bas de la chute, et portee (cases) de sa parabole. */
function chute(s: CascadeSite, field: TerrainHeightField): { yTop: number; yBot: number; H: number; reach: number } {
  const yTop = field.heightAt(s.x - s.dx * 0.5, s.z - s.dz * 0.5) + 0.03;
  const yBot = field.heightAt(s.x + s.dx * 0.6, s.z + s.dz * 0.6) + 0.02;
  const H = Math.max(0.2, yTop - yBot);
  return { yTop, yBot, H, reach: 0.42 + 0.14 * H };
}

/** Pied de la premiere cascade de la carte, pour l'ecume dessinee par l'eau (WaterField.setCascade) ; null sans cascade. */
export function cascadePied(map: MapDef, field: TerrainHeightField): CascadePied | null {
  const s = map.waterfalls?.[0];
  return s ? { x: s.x, z: s.z, dx: s.dx, dz: s.dz, half: s.width / 2, reach: chute(s, field).reach } : null;
}

/** premier : la cascade dont l'eau dessine le pied (cascadePied) : son maillage d'ecume ne sert qu'a l'historique. */
function site(s: CascadeSite, field: TerrainHeightField, premier: boolean): THREE.Group {
  const group = new THREE.Group();
  const tx = -s.dz, tz = s.dx;
  const half = s.width / 2;
  const { yTop, yBot, H, reach } = chute(s, field);
  // ---- Nappe : profil (recul le long de la chute, hauteur), de 1,1 case en amont de l'arete jusqu'au bassin.
  const profile: { out: number; y: number; f: number }[] = [];
  for (let k = 0; k <= 4; k++) profile.push({ out: -1.1 + (1.1 * k) / 4, y: yTop, f: -1 + k / 4 });
  for (let k = 1; k <= 12; k++) { const t = k / 12; profile.push({ out: 0.05 + reach * t, y: yTop - H * t * t, f: t }); }
  const COLS = Math.round(s.width * 4);
  const positions: number[] = [], normals: number[] = [], casc: number[] = [], indices: number[] = [];
  let along = 0;
  profile.forEach((p, r) => {
    if (r > 0) along += Math.hypot(p.out - profile[r - 1]!.out, p.y - profile[r - 1]!.y);
    for (let c = 0; c <= COLS; c++) {
      const u = -half + (s.width * c) / COLS;
      positions.push(s.x + tx * u + s.dx * p.out, p.y, s.z + tz * u + s.dz * p.out);
      // Normale : vers le haut sur la levre, un peu vers l'avant dans la chute (eclairee comme le sol, sans a-plat noir).
      const k = Math.max(0, p.f) * 0.55;
      const n = new THREE.Vector3(s.dx * k, 1, s.dz * k).normalize();
      normals.push(n.x, n.y, n.z);
      casc.push(u, along, p.f);
    }
  });
  for (let r = 0; r + 1 < profile.length; r++) for (let c = 0; c < COLS; c++) {
    const a = r * (COLS + 1) + c, b = a + 1, d = a + COLS + 1, e = d + 1;
    indices.push(a, d, b, b, d, e);
  }
  const nappe = maillage(positions, normals, casc, indices, materiau(NAPPE, half, { side: THREE.DoubleSide }), 3);
  group.add(nappe);
  // ---- Ecume du pied : disque a plat sur le bassin, autour du point de chute.
  {
    const R = 2.9, y = yBot + 0.025;
    const pos: number[] = [], nor: number[] = [], ca: number[] = [], idx: number[] = [];
    const N = 10;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const a = -half - R + ((s.width + 2 * R) * i) / N, b = -0.2 + ((R + 0.9) * j) / N;
      pos.push(s.x + tx * a + s.dx * b, y, s.z + tz * a + s.dz * b);
      nor.push(0, 1, 0);
      ca.push(a, b - reach + 0.5, 0);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, d = a + N + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
    const ecume = maillage(pos, nor, ca, idx, materiau(ECUME, half, { depthWrite: false, side: THREE.DoubleSide }), 2);
    group.add(ecume);
    if (premier) {
      // Ancienne ecume : seulement avec l'etat cascadeEcume a 0 (historique). La nappe, toujours dessinee, la montre ou
      // la cache a chaque image (un objet cache ne recoit plus onBeforeRender).
      ecume.visible = ESSAI_ETAT.cascadeEcume === 0;
      const avant = nappe.onBeforeRender;
      nappe.onBeforeRender = (...a) => { ecume.visible = ESSAI_ETAT.cascadeEcume === 0; avant.apply(nappe, a); };
    }
  }
  // ---- Brume : voile vertical bas, au pied de la chute.
  {
    const hgt = Math.min(1.3, 0.5 + 0.35 * H);
    const pos: number[] = [], nor: number[] = [], ca: number[] = [];
    for (const [a, v] of [[-half - 0.7, 0], [half + 0.7, 0], [-half - 0.7, 1], [half + 0.7, 1]] as const) {
      pos.push(s.x + tx * a + s.dx * (reach + 0.12 + 0.2 * v), yBot + hgt * v, s.z + tz * a + s.dz * (reach + 0.12 + 0.2 * v));
      nor.push(0, 1, 0);
      ca.push(a, v, 0);
    }
    group.add(maillage(pos, nor, ca, [0, 1, 2, 1, 3, 2], materiau(BRUME, half, { depthWrite: false, side: THREE.DoubleSide }), 4));
  }
  return group;
}

/** Cascades de la carte (site d'essai), ou null. A ajouter au plateau. */
export function essaiCascades(map: MapDef, field: TerrainHeightField): THREE.Group | null {
  const sites = map.waterfalls ?? [];
  if (sites.length === 0) return null;
  const group = new THREE.Group();
  group.name = 'essai-cascade';
  sites.forEach((s, i) => group.add(site(s, field, i === 0)));
  return group;
}
