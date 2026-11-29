import * as THREE from 'three';
import type { MapDef } from '../config/mapDef';
import { ESSAI_ETAT, essaiUniforms, surEssai } from './essaiG84';
import { surfaceY } from './terrainSurface';
import { WATER_NOISE_GLSL, waterUniforms } from './waterField';

/**
 * ESSAI (recherche, passe « climat » du 2026-11-26, demande d'Antoine) : TRACES DE PAS dans la neige et le sable.
 * Purement visuel : la simulation ne lit rien d'ici, rien n'est enregistre.
 *
 *  - Une empreinte (petit ovale, pied gauche puis pied droit) est posee derriere chaque unite qui a parcouru une
 *    foulee ; elle suit le sol (hauteur de la surface au point pose), s'oriente dans le sens de la marche et s'efface
 *    avec l'age (neige : TRACE_VIE[0] secondes ; sable : TRACE_VIE[1], le vent les comble plus vite).
 *  - NEIGE (climat actif) : l'empreinte n'apparait que la ou la neige est posee : son shader relit la meme couverture
 *    que le sol (meme bruit, meme cause de la carte, memes lieux de passage degages). Sur l'herbe ou un chemin : rien.
 *    Creux bleute. SABLE (biomes « plaine aride » et « desert », hors neige) : creux plus sombre et plus chaud, plus
 *    discret.
 *  - BROUILLARD DE GUERRE : une empreinte n'est posee que si l'unite est VISIBLE du joueur a cet instant (les unites
 *    du joueur le sont toujours ; un ennemi hors de vue ne laisse rien). Une trace posee en vue reste, comme le reste du
 *    terrain explore ; aucune trace ne revele un deplacement que le joueur n'a pas vu.
 *  - Au plus TRACE_MAX empreintes vivantes (tampon circulaire, un seul maillage instancie, melange multiplicatif : la
 *    trace assombrit le sol eclaire, de jour comme de nuit, sans lumiere propre).
 *  - PASSE « FINITION 4194 » (etat `tracesDuree`, demande d'Antoine) : chaque empreinte vit QUINZE SECONDES a compter
 *    de son pas, avec un fondu sur les cinq dernieres ; un aller-retour repasse sur des pas qui s'effacent un a un, et
 *    tout a disparu quinze secondes apres le dernier passage. Neige complete : les chemins et parvis prennent aussi les
 *    pas. L'ancien reglage (50 s, 28 s, fondu des la moitie) reste au panneau (historique).
 */
const TRACE_MAX = 1536;
const TRACE_VIE = [50, 28] as const;
/** Duree de vie (s) et duree du fondu final (s), neige puis sable, par valeur de `tracesDuree`. PROVISOIRE. */
const TRACE_DUREES = [
  [TRACE_VIE[0], TRACE_VIE[1], TRACE_VIE[0] / 2, TRACE_VIE[1] / 2],
  [15, 15, 5, 5],
] as const;
/** Foulee (cases) entre deux empreintes, demi-ecart entre les deux pieds. */
const FOULEE = 0.42;
const ECART = 0.11;

const temps = { value: 0 };
/** Vie et fondu des empreintes (voir TRACE_DUREES), suivant l'etat `tracesDuree`. */
const vie = { value: new THREE.Vector4(...TRACE_DUREES[0]) };
const suitDuree = (): void => { const d = TRACE_DUREES[ESSAI_ETAT.tracesDuree] ?? TRACE_DUREES[0]; vie.value.set(d[0], d[1], d[2], d[3]); };
surEssai(suitDuree);
suitDuree();
let mesh: THREE.InstancedMesh | null = null;
let attribut: THREE.InstancedBufferAttribute | null = null;
let prochain = 0;
let sable = false;
const suivi = new Map<number, { x: number; z: number; cote: number }>();
const matrice = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const AXE_Y = new THREE.Vector3(0, 1, 0);

const VERTEX = `
attribute vec4 aTrace;
varying vec2 vUv;
varying vec4 vTrace;
varying vec2 vXZ;
void main() {
	vUv = uv;
	vTrace = aTrace;
	vec4 wp = modelMatrix * instanceMatrix * vec4( position, 1.0 );
	vXZ = wp.xz;
	gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAGMENT = `
precision highp sampler2DArray;
uniform highp sampler2DArray uWaterField;
uniform vec4 uWaterRect;
uniform float uWaterOn;
uniform vec4 uEssaiPose;
uniform vec4 uEssaiPose2;
uniform vec4 uEssaiRelief;
uniform float uTraceT;
uniform vec4 uTraceVie;
varying vec2 vUv;
varying vec4 vTrace;
varying vec2 vXZ;
${WATER_NOISE_GLSL}
void main() {
	// Empreinte : ovale allonge dans le sens de la marche, bord doux.
	vec2 q = ( vUv - 0.5 ) / vec2( 0.36, 0.48 );
	float a = 1.0 - smoothstep( 0.62, 1.0, length( q ) );
	float age = uTraceT - vTrace.x;
	if ( age < 0.0 ) age += 3600.0;
	bool neige = vTrace.y < 0.5;
	// Vie et fondu final (uTraceVie : vie neige, vie sable, fondu neige, fondu sable) ; rien au-dela de la vie.
	float vie = neige ? uTraceVie.x : uTraceVie.y;
	float fondu = neige ? uTraceVie.z : uTraceVie.w;
	if ( age >= vie ) discard;
	a *= ( 1.0 - smoothstep( vie - fondu, vie, age ) ) * smoothstep( 0.0, 0.2, age );
	if ( neige ) {
		// Meme couverture que la neige du sol (render/essaiSols.ts : essaiRelief( p, 0.6, 17.0, seuil, 0.07 ), cause de
		// la carte, lieux de passage degages).
		if ( uEssaiRelief.w < 0.5 || uWaterOn < 0.5 ) discard;
		vec2 uv = ( vXZ - uWaterRect.xy ) * uWaterRect.zw;
		vec4 field = texture( uWaterField, vec3( uv, 0.0 ) );
		vec4 cause = texture( uWaterField, vec3( uv, 1.0 ) );
		float rc = uEssaiPose2.x > 0.5 ? texture( uWaterField, vec3( uv, 3.0 ) ).r : cause.g;
		float path = ( cause.r - 0.5 ) * 8.0;
		float land = - ( field.r - 0.5 ) * 12.0;
		float libre = smoothstep( 0.4, 2.3, path ) * ( 1.0 - smoothstep( 0.02, 0.3, field.g ) ) * ( 1.0 - smoothstep( 0.05, 0.5, cause.a ) ) * mix( smoothstep( 1.3, 3.4, field.a * 8.0 ), 1.0, smoothstep( 2.5, 4.5, land ) );
		// Neige complete (finition 4194) : chemins, parvis et passages sont couverts eux aussi.
		if ( uEssaiPose.z < -1.0 ) libre = 1.0;
		float th = mix( 0.74, 0.42, max( rc, field.b * 0.8 ) ) + uEssaiPose.z;
		float f = waterNoise( vXZ * 0.6 + 17.0 ) + ( waterNoise( vXZ * 2.76 + 28.9 ) - 0.5 ) * 0.3;
		a *= smoothstep( th, th + 0.07, f ) * libre * uEssaiPose.w;
	}
	if ( a < 0.03 ) discard;
	vec3 teinte = neige ? vec3( 0.56, 0.64, 0.82 ) : vec3( 0.6, 0.5, 0.4 );
	gl_FragColor = vec4( mix( vec3( 1.0 ), teinte, a * ( neige ? 0.92 : 0.72 ) ), 1.0 );
}`;

/** Maillage des traces du plateau en cours (a ajouter au plateau). Remet le tampon a zero. */
export function essaiTraces(map: MapDef): THREE.Object3D {
  const biome = map.generator?.biome;
  sable = biome === 'aride' || biome === 'desert';
  suivi.clear();
  prochain = 0;
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);
  const data = new Float32Array(TRACE_MAX * 4);
  for (let i = 0; i < TRACE_MAX; i++) data[i * 4] = -1e6;
  attribut = new THREE.InstancedBufferAttribute(data, 4);
  attribut.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aTrace', attribut);
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uWaterField: essaiUniforms.uEssaiCause,
      uWaterRect: waterUniforms.uWaterRect,
      uWaterOn: waterUniforms.uWaterOn,
      uEssaiPose: essaiUniforms.uEssaiPose,
      uEssaiPose2: essaiUniforms.uEssaiPose2,
      uEssaiRelief: essaiUniforms.uEssaiRelief,
      uTraceT: temps,
      uTraceVie: vie,
    },
    transparent: true,
    blending: THREE.MultiplyBlending,
    premultipliedAlpha: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  mesh = new THREE.InstancedMesh(geometry, material, TRACE_MAX);
  mesh.name = 'essai-traces';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  matrice.makeScale(0, 0, 0);
  for (let i = 0; i < TRACE_MAX; i++) mesh.setMatrixAt(i, matrice);
  mesh.visible = false;
  return mesh;
}

/** Hachage deterministe dans [0, 1) (variation de taille et d'angle d'une empreinte). */
function hash(a: number, b: number): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/**
 * A chaque image (main.ts, essai seulement) : pose les empreintes des unites qui ont parcouru une foulee. Lecture
 * seule du jeu. `visible` : le point est-il vu du joueur a cet instant (brouillard de guerre) ?
 */
export function essaiTracesImage(entities: readonly { id: number; alive: boolean; x: number; z: number; unitId?: string }[], positionOf: (id: number) => { x: number; z: number } | null | undefined, isLiquid: (x: number, z: number) => boolean, visible: (x: number, z: number) => boolean): void {
  if (!mesh || !attribut) return;
  temps.value = (performance.now() / 1000) % 3600;
  const neige = ESSAI_ETAT.neige;
  mesh.visible = ESSAI_ETAT.traces && (neige || sable);
  if (!mesh.visible) { if (suivi.size > 0) suivi.clear(); return; }
  let wrote = false;
  for (const e of entities) {
    if (!e.alive) continue;
    const p = positionOf(e.id) ?? e;
    const s = suivi.get(e.id);
    if (!s) { suivi.set(e.id, { x: p.x, z: p.z, cote: 1 }); continue; }
    const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz);
    const hero = e.unitId === 'hero';
    if (d < (hero ? FOULEE * 1.2 : FOULEE)) continue;
    s.x = p.x; s.z = p.z; s.cote = -s.cote;
    // Saut (apparition, teleportation) : pas de trace ; eau : pas de trace ; hors de vue : pas de trace.
    if (d > 3 || isLiquid(p.x, p.z) || !visible(p.x, p.z)) continue;
    const h = hash(e.id, prochain);
    const px = p.x + (-dz / d) * ECART * s.cote, pz = p.z + (dx / d) * ECART * s.cote;
    // Taille volontairement forcee (une vraie empreinte ferait deux pixels au zoom de jeu).
    const size = (hero ? 0.5 : 0.4) * (0.88 + 0.24 * h);
    quat.setFromAxisAngle(AXE_Y, Math.atan2(dx, dz) + (hash(prochain, e.id) - 0.5) * 0.45);
    matrice.compose(new THREE.Vector3(px, surfaceY(px, pz) + 0.02, pz), quat, new THREE.Vector3(size * 0.62, 1, size));
    mesh.setMatrixAt(prochain, matrice);
    attribut.setXYZW(prochain, temps.value, neige ? 0 : 1, h, 0);
    prochain = (prochain + 1) % TRACE_MAX;
    wrote = true;
  }
  if (wrote) { mesh.instanceMatrix.needsUpdate = true; attribut.needsUpdate = true; }
  if (suivi.size > 4000) suivi.clear();
}
