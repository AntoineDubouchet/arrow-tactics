import * as THREE from 'three';
import { applyContactShading } from './contactMap';
import { ESSAI_ETAT, ESSAI_G84, surEssai } from './essaiG84';

/**
 * FEU DE CAMP ET TORCHES (2026-11-08, suite du Graphic Lab « Mist Clouds », EN COURS DE VALIDATION) :
 * vrais petits supports low-poly pour les sources chaudes du camp du joueur, a la place des cones
 * de flamme flottants :
 * - feu de camp (devant l'Hotel de ville, pose par render/warmLights.ts) : cercle de pierres, quatre
 *   buches, braises, flammes ; diametre ~1 case, flammes ~0,7 de haut ;
 * - torche de palissade (un exemplaire par montant de porte, render/palisade.ts) : manche, bague de
 *   fer, tete charbonneuse, flammes ; ~1,05 de haut.
 * Flammes : les memes cones additifs que le feu des camps neutres (render/campViews.ts), fusionnes
 * en UN mesh par foyer et animes dans le vertex shader (horloge partagee, tickFlames : scintillement
 * et rotation par cone, phase tiree de la position monde) : aucun travail CPU par torche, aucun
 * registre, les flammes vivent partout ou la piece est dessinee (jeu, editeur, apercu). Parties
 * eclairees : UN mesh par objet (geometrie fusionnee, couleurs par sommet, materiau partage avec
 * ombre de contact et voile de brume). Rendu seulement : aucune collision, aucune interaction, aucun
 * effet sur le pathfinding. Valeurs PROVISOIRES.
 *
 * ESSAI, SUITE DE G84 (2026-11-25, `?essai`, etat `feu` ; rien n'est compile sans `?essai`). Constat : les lumieres des
 * portes partageaient UNE valeur de vacillement et le foyer suivait la meme sinusoide (render/warmLights.ts) ; les
 * flammes, elles, avaient deja une phase par foyer, mais sans lien avec leur lumiere.
 *  - feu 1 (retouche sobre) : chaque foyer a son VACILLEMENT propre (fireFlicker : respiration lente et irreguliere,
 *    vacillement rapide ; torche : petit et vif ; foyer : ample et lent), tire de sa position. La MEME formule est
 *    evaluee ici, dans le shader des flammes (leur hauteur et leur eclat), et cote CPU pour la lumiere et le halo de
 *    brume du meme foyer : flamme et lumiere reagissent ensemble, deux foyers jamais ;
 *  - feu 2 : en plus, flamme redessinee (langues qui se relaient, pointe qui ondule, coeur clair et pointe rouge) et,
 *    au foyer, braises entre les buches (chacune a son rythme) et quelques etincelles qui montent.
 */

/** Horloge des flammes (secondes reelles), avancee par WarmLights.animate (main.ts, chaque image). `uFeu` : variante
 *  de l'essai (0 temoin), lue seulement par les shaders de l'essai. */
const flameUniforms = { uTime: { value: 0 }, uFeu: { value: 0 } };
export function tickFlames(realDt: number): void {
  flameUniforms.uTime.value = (flameUniforms.uTime.value + realDt) % 10000;
}
/** Horloge des flammes (essai : la lumiere d'un foyer evalue le meme vacillement que sa flamme). */
export function flameTime(): number {
  return flameUniforms.uTime.value;
}
if (ESSAI_G84) {
  surEssai(() => { flameUniforms.uFeu.value = ESSAI_ETAT.feu; });
  flameUniforms.uFeu.value = ESSAI_ETAT.feu;
}

/** ESSAI : graine d'un foyer (0 a 1) tiree de sa position monde ; meme formule que le shader (FEU_GLSL). */
export function fireSeed(x: number, z: number): number {
  const v = x * 0.137 + z * 0.291;
  return v - Math.floor(v);
}
const fract = (v: number): number => v - Math.floor(v);
/** ESSAI : vacillement d'un foyer a l'instant `t` (autour de 1). `foyer` : 0 torche (petit, vif), 1 feu de camp
 *  (ample, lent). MEME formule que le shader (FEU_GLSL, feuVacille) : la lumiere suit la flamme. */
export function fireFlicker(t: number, seed: number, foyer: 0 | 1): number {
  const a = seed * 6.2832;
  const s2 = fract(seed * 7.31), s3 = fract(seed * 13.73);
  const slow = 0.5 * Math.sin(t * (1.31 + 0.9 * seed) + a * 3) + 0.3 * Math.sin(t * (2.77 + 1.3 * s2) + a * 5) + 0.2 * Math.sin(t * (4.9 + 2.1 * s3) + a * 7);
  const fast = 0.6 * Math.sin(t * (11 + 5 * s2) + a * 11) + 0.4 * Math.sin(t * (17.3 + 6 * s3) + a * 2);
  return 1 + (foyer ? 0.15 : 0.045) * slow + (foyer ? 0.04 : 0.075) * fast;
}
const FEU_GLSL = /* glsl */ `
    uniform float uFeu;
    // Vacillement d'un foyer : MEME formule que fireFlicker (TypeScript).
    float feuVacille(float t, float seed, float foyer) {
      float a = seed * 6.2832;
      float s2 = fract(seed * 7.31);
      float s3 = fract(seed * 13.73);
      float slow = 0.5 * sin(t * (1.31 + 0.9 * seed) + a * 3.0) + 0.3 * sin(t * (2.77 + 1.3 * s2) + a * 5.0) + 0.2 * sin(t * (4.9 + 2.1 * s3) + a * 7.0);
      float fast = 0.6 * sin(t * (11.0 + 5.0 * s2) + a * 11.0) + 0.4 * sin(t * (17.3 + 6.0 * s3) + a * 2.0);
      return 1.0 + mix(0.045, 0.15, foyer) * slow + mix(0.075, 0.04, foyer) * fast;
    }
    float feuGraine() { return fract(modelMatrix[3].x * 0.137 + modelMatrix[3].z * 0.291); }`;

/** Nom des meshes de flammes (controles et tests). */
export const FLAME_MESH_NAME = 'fire_flames';

/** Un seul materiau pour toutes les flammes : couleur, opacite, centre et parametres par sommet. */
const flameMaterial = new THREE.ShaderMaterial({
  uniforms: flameUniforms,
  vertexShader: ESSAI_G84 ? /* glsl */ `
    uniform float uTime;
    attribute vec3 aColor;
    attribute vec3 aCenter;
    // phase, cadence du scintillement, opacite, vitesse de rotation.
    attribute vec4 aFlame;
    // ESSAI : hauteur dans le cone (0 a la base, 1 a la pointe), hauteur du cone, foyer (0 torche, 1 feu de camp).
    attribute vec3 aShape;
    varying vec3 vColor;
    varying float vOpacity;${FEU_GLSL}
    void main() {
      // Phase propre a chaque foyer (position monde), pour que deux torches ne battent pas ensemble.
      float ph = aFlame.x + fract(sin(dot(modelMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
      vec3 p = position - aCenter;
      vColor = aColor;
      vOpacity = aFlame.z;
      if (uFeu < 0.5) {
        p.y *= 0.85 + 0.2 * sin(uTime * aFlame.y + ph);
      } else {
        // Hauteur et eclat de la flamme : le vacillement du foyer (celui que suit sa lumiere), plus un leger battement
        // propre a chaque langue.
        float seed = feuGraine();
        float f = feuVacille(uTime, seed, aShape.z);
        float lean = 0.1;
        if (uFeu > 1.5) {
          // Variante 2 : les langues se relaient (chacune respire aussi pour elle-meme), coeur clair, pointe rouge.
          f = mix(f, feuVacille(uTime, fract(seed + aFlame.x * 0.173 + 0.31), aShape.z), 0.55);
          lean = 0.24;
          vColor = mix(aColor * 1.22 + vec3(0.1, 0.07, 0.0), aColor * vec3(1.0, 0.72, 0.55), aShape.x);
          vOpacity *= mix(1.0, 0.6, aShape.x * aShape.x);
          // Pointe qui ondule (onde qui monte le long de la langue).
          p.x += sin(aShape.x * 7.0 - uTime * 9.0 + ph) * 0.07 * aShape.y * aShape.x;
          p.xz *= mix(1.0, 0.82, aShape.x * (1.0 - f) * 2.0);
        }
        p.y *= clamp(0.92 + 1.7 * (f - 1.0) + 0.07 * sin(uTime * aFlame.y * 0.7 + ph), 0.45, 1.45);
        // La pointe se balance (souffle propre au foyer), d'autant plus qu'on monte.
        float a = seed * 6.2832;
        p.xz += vec2(sin(uTime * 1.9 + a * 4.0) + 0.5 * sin(uTime * 4.3 + a), cos(uTime * 1.4 + a * 7.0)) * (lean * aShape.y * aShape.x * aShape.x);
        vColor *= 0.8 + 1.4 * (f - 0.86);
      }
      float ang = uTime * aFlame.w + ph;
      float c = cos(ang);
      float s = sin(ang);
      p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p + aCenter, 1.0);
    }` : /* glsl */ `
    uniform float uTime;
    attribute vec3 aColor;
    attribute vec3 aCenter;
    // phase, cadence du scintillement, opacite, vitesse de rotation.
    attribute vec4 aFlame;
    varying vec3 vColor;
    varying float vOpacity;
    void main() {
      // Phase propre a chaque foyer (position monde), pour que deux torches ne battent pas ensemble.
      float ph = aFlame.x + fract(sin(dot(modelMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
      vec3 p = position - aCenter;
      p.y *= 0.85 + 0.2 * sin(uTime * aFlame.y + ph);
      float ang = uTime * aFlame.w + ph;
      float c = cos(ang);
      float s = sin(ang);
      p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z);
      vColor = aColor;
      vOpacity = aFlame.z;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p + aCenter, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vColor;
    varying float vOpacity;
    void main() {
      gl_FragColor = vec4(vColor, vOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
});

/** Materiau des parties eclairees (pierres, buches, manche, bague), couleurs par sommet. */
const litMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
applyContactShading(litMaterial);
/** Braises : disque non eclaire, lumineux par lui-meme. */
const emberMaterial = new THREE.MeshBasicMaterial({ color: 0xff5a1a, transparent: true, opacity: 0.85, depthWrite: false });

/** Fusion de geometries (sans index) en une seule, avec une couleur par piece ; chaque piece est
 *  transformee par sa matrice. */
function mergeLit(parts: { geometry: THREE.BufferGeometry; color: THREE.Color; matrix: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  for (const part of parts) {
    const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    nm.getNormalMatrix(part.matrix);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(part.matrix);
      positions.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      normals.push(v.x, v.y, v.z);
      colors.push(part.color.r, part.color.g, part.color.b);
    }
    if (g !== part.geometry) g.dispose();
    part.geometry.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return out;
}

const compose = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

interface FlameCone {
  color: number;
  opacity: number;
  /** Decalage horizontal du cone (monde local du foyer). */
  dx: number;
  dz: number;
  /** Echelle du cone (rayon et hauteur). */
  scale: number;
}

/** Un mesh de flammes : cones ouverts (base a `baseY`), un par entree, animes par flameMaterial. `foyer` (essai) :
 *  1 pour le feu de camp, 0 pour une torche. */
function buildFlames(radius: number, height: number, baseY: number, cones: readonly FlameCone[], foyer: 0 | 1): THREE.Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const centers: number[] = [];
  const flame: number[] = [];
  const shape: number[] = [];
  const v = new THREE.Vector3();
  cones.forEach((cone, i) => {
    const h = height * cone.scale;
    const g = new THREE.ConeGeometry(radius * cone.scale, h, 7, 1, true).toNonIndexed();
    const pos = g.getAttribute('position');
    const c = new THREE.Color(cone.color);
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k);
      positions.push(v.x + cone.dx, v.y + h / 2 + baseY, v.z + cone.dz);
      colors.push(c.r, c.g, c.b);
      centers.push(cone.dx, baseY, cone.dz);
      flame.push(i * 2.1, 8 + i * 2.3, cone.opacity, 0.6 + i * 0.3);
      shape.push((v.y + h / 2) / h, h, foyer);
    }
    g.dispose();
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aCenter', new THREE.Float32BufferAttribute(centers, 3));
  geometry.setAttribute('aFlame', new THREE.Float32BufferAttribute(flame, 4));
  if (ESSAI_G84) geometry.setAttribute('aShape', new THREE.Float32BufferAttribute(shape, 3));
  const mesh = new THREE.Mesh(geometry, flameMaterial);
  mesh.name = FLAME_MESH_NAME;
  // Materiau partage : ne jamais le liberer avec la piece (voir disposeFireProp).
  mesh.userData['sharedMaterial'] = true;
  mesh.frustumCulled = false;
  return mesh;
}

// ---- ESSAI, feu 2 : braises entre les buches et etincelles du foyer (absentes du rendu tant que uFeu < 2).
let braiseMaterial: THREE.ShaderMaterial | null = null;
let etincelleMaterial: THREE.ShaderMaterial | null = null;

/** Braises : petits blocs incandescents entre les buches ; chacun rougeoie a son rythme, tous suivent le foyer. */
function buildBraises(): THREE.Mesh {
  braiseMaterial ??= new THREE.ShaderMaterial({
    uniforms: flameUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      // phase, cadence, clarte de base.
      attribute vec3 aBraise;
      varying float vHeat;${FEU_GLSL}
      void main() {
        float f = feuVacille(uTime, feuGraine(), 1.0);
        float own = 0.5 + 0.5 * sin(uTime * aBraise.y + aBraise.x);
        vHeat = clamp(aBraise.z * (0.45 + 0.55 * own * own) * (0.55 + 0.9 * (f - 0.8)), 0.0, 1.3);
        gl_Position = uFeu > 1.5 ? projectionMatrix * modelViewMatrix * vec4(position, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vHeat;
      void main() {
        // Du rouge sombre au jaune orange : la braise s'eclaircit en chauffant.
        vec3 c = mix(vec3(0.32, 0.03, 0.01), vec3(1.0, 0.36, 0.06), smoothstep(0.1, 0.75, vHeat));
        c = mix(c, vec3(1.0, 0.78, 0.32), smoothstep(0.75, 1.2, vHeat));
        gl_FragColor = vec4(c * (0.6 + 0.9 * vHeat), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const positions: number[] = [];
  const braise: number[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < 14; i++) {
    const a = i * 2.399 + 0.5;
    const r = 0.06 + 0.25 * ((i * 0.618) % 1);
    const s = 0.045 + 0.04 * ((i * 0.381) % 1);
    const m = compose(Math.cos(a) * r, 0.045 + 0.035 * ((i * 0.27) % 1), Math.sin(a) * r, i * 0.9, a, i * 0.5, s, s * 0.7, s);
    const g = new THREE.DodecahedronGeometry(1, 0).toNonIndexed();
    const pos = g.getAttribute('position');
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k).applyMatrix4(m);
      positions.push(v.x, v.y, v.z);
      braise.push(i * 1.7, 0.9 + 1.6 * ((i * 0.53) % 1), 0.75 + 0.5 * ((i * 0.71) % 1));
    }
    g.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aBraise', new THREE.Float32BufferAttribute(braise, 3));
  const mesh = new THREE.Mesh(geometry, braiseMaterial);
  mesh.name = 'fire_braises';
  mesh.userData['sharedMaterial'] = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Etincelles : quelques points chauds qui montent du foyer en serpentant, rapetissent et s'eteignent (panneaux
 *  toujours face a la camera, animes dans le shader). */
function buildEtincelles(baseY: number): THREE.Mesh {
  etincelleMaterial ??= new THREE.ShaderMaterial({
    uniforms: flameUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      // phase, cadence (vies par seconde), ecart, taille.
      attribute vec4 aSpark;
      attribute vec2 aCorner;
      varying float vLife;
      varying vec2 vCorner;${FEU_GLSL}
      void main() {
        float u = fract(uTime * aSpark.y + aSpark.x);
        vLife = u;
        vCorner = aCorner;
        float f = feuVacille(uTime, feuGraine(), 1.0);
        vec3 c = position;
        c.y += u * (1.05 + 0.5 * aSpark.z);
        c.x += sin(u * 7.0 + aSpark.x * 5.0) * 0.1 * u + (aSpark.z - 0.5) * 0.3 * u;
        c.z += cos(u * 5.0 + aSpark.x * 3.0) * 0.1 * u + (fract(aSpark.z * 7.0) - 0.5) * 0.3 * u;
        vec4 mv = modelViewMatrix * vec4(c, 1.0);
        mv.xy += aCorner * aSpark.w * (1.0 - 0.6 * u) * (0.7 + 0.6 * (f - 0.8));
        gl_Position = uFeu > 1.5 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLife;
      varying vec2 vCorner;
      void main() {
        // Point rond a bord doux.
        float a = smoothstep(0.0, 0.08, vLife) * pow(1.0 - vLife, 1.4) * (1.0 - smoothstep(0.45, 1.0, length(vCorner)));
        gl_FragColor = vec4(mix(vec3(1.0, 0.8, 0.4), vec3(1.0, 0.35, 0.08), vLife) * 1.5, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const positions: number[] = [];
  const spark: number[] = [];
  const corner: number[] = [];
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = i * 2.399;
    const r = 0.03 + 0.1 * ((i * 0.618) % 1);
    for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
      positions.push(Math.cos(a) * r, baseY, Math.sin(a) * r);
      spark.push(i * 0.37, 0.22 + 0.2 * ((i * 0.53) % 1), (i * 0.71) % 1, 0.026 + 0.016 * ((i * 0.29) % 1));
      corner.push(cx, cy);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSpark', new THREE.Float32BufferAttribute(spark, 4));
  geometry.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2));
  const mesh = new THREE.Mesh(geometry, etincelleMaterial);
  mesh.name = 'fire_etincelles';
  mesh.userData['sharedMaterial'] = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Feu de camp : groupe pose au sol (origine au centre, y = sol) ; `flameY` : hauteur du coeur des
 *  flammes, ou ancrer la lumiere. */
export function buildCampfire(): { group: THREE.Group; flameY: number } {
  const group = new THREE.Group();
  group.name = 'campfire';
  const parts: { geometry: THREE.BufferGeometry; color: THREE.Color; matrix: THREE.Matrix4 }[] = [];
  // Cercle de pierres : sept blocs irreguliers (deterministes), rayon ~0,42.
  const stoneColors = [0x6c6d72, 0x7b7c80, 0x5e5f66, 0x74757a];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.35 * Math.sin(i * 2.7);
    const r = 0.4 + 0.05 * Math.cos(i * 1.9);
    const s = 0.85 + 0.3 * Math.abs(Math.sin(i * 3.3));
    parts.push({ geometry: new THREE.DodecahedronGeometry(0.11, 0), color: new THREE.Color(stoneColors[i % stoneColors.length]!), matrix: compose(Math.cos(a) * r, 0.06 * s, Math.sin(a) * r, i * 0.7, a, i * 0.4, s, 0.65 * s, 0.8 * s) });
  }
  // Quatre buches dressees en faisceau autour du centre, bout exterieur au sol.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const m = new THREE.Matrix4().makeRotationY(-a).multiply(compose(0.13, 0.15, 0, 0, 0, -1.05));
    parts.push({ geometry: new THREE.CylinderGeometry(0.045, 0.06, 0.5, 6), color: new THREE.Color(i % 2 ? 0x5a3a20 : 0x6b4526), matrix: m });
  }
  // Coeur charbonneux.
  parts.push({ geometry: new THREE.DodecahedronGeometry(0.12, 0), color: new THREE.Color(0x1a1210), matrix: compose(0, 0.08, 0, 0.3, 0.2, 0, 1, 0.6, 1) });
  const body = new THREE.Mesh(mergeLit(parts), litMaterial);
  body.castShadow = true;
  body.receiveShadow = true;
  body.userData['sharedMaterial'] = true;
  group.add(body);
  // Braises : disque chaud sous les buches.
  const embers = new THREE.Mesh(new THREE.CircleGeometry(0.2, 10), emberMaterial);
  embers.rotation.x = -Math.PI / 2;
  embers.position.y = 0.045;
  embers.userData['sharedMaterial'] = true;
  group.add(embers);
  // Flammes : trois cones (famille du feu des camps neutres), base a 0,18, sommet ~0,9.
  group.add(buildFlames(0.16, 0.55, 0.18, [
    { color: 0xff5a1a, opacity: 0.75, dx: 0.0, dz: 0.0, scale: 1.3 },
    { color: 0xff9a2e, opacity: 0.63, dx: 0.06, dz: 0.03, scale: 1.0 },
    { color: 0xffd25a, opacity: 0.51, dx: -0.05, dz: 0.05, scale: 0.75 },
  ], 1));
  // ESSAI, feu 2 : braises et etincelles (hors du rendu tant que la variante n'est pas choisie).
  if (ESSAI_G84) group.add(buildBraises(), buildEtincelles(0.3));
  return { group, flameY: 0.55 };
}

/** Torche : origine a la base du manche, manche le long de +Y (0,6), tete et flammes au-dessus
 *  (sommet des flammes ~1,05). A fixer a un support (render/palisade.ts) ; `flameY` : coeur des
 *  flammes. */
export function buildTorch(): { group: THREE.Group; flameY: number } {
  const group = new THREE.Group();
  group.name = 'torch';
  const body = new THREE.Mesh(mergeLit([
    { geometry: new THREE.CylinderGeometry(0.036, 0.042, 0.6, 6), color: new THREE.Color(0x6e4826), matrix: compose(0, 0.3, 0) },
    { geometry: new THREE.CylinderGeometry(0.055, 0.055, 0.06, 6), color: new THREE.Color(0x3a3a42), matrix: compose(0, 0.57, 0) },
    { geometry: new THREE.CylinderGeometry(0.062, 0.048, 0.12, 6), color: new THREE.Color(0x2a1a10), matrix: compose(0, 0.65, 0) },
  ]), litMaterial);
  body.castShadow = true;
  body.userData['sharedMaterial'] = true;
  group.add(body);
  group.add(buildFlames(0.11, 0.38, 0.68, [
    { color: 0xff7a2a, opacity: 0.7, dx: 0, dz: 0, scale: 1.0 },
    { color: 0xffd25a, opacity: 0.5, dx: 0.015, dz: -0.01, scale: 0.7 },
  ], 0));
  return { group, flameY: 0.85 };
}

/** Foyer d'un batiment d'atelier (2026-11-29, Forge : ancre `foyer` de son modele) : lit de braises et petites
 *  flammes, origine sur l'ancre (au-dessus des charbons du brasier). Materiaux du feu de camp, deja compiles ; AUCUNE
 *  lumiere : une lumiere de plus changerait les variantes de tous les shaders eclaires (recompilation, pause). */
export function buildHearthFire(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'hearth_fire';
  // Ellipse de 0,42 x 0,25 : dans le brasier de la Forge (0,47 x 0,32 entre ses levres).
  const embers = new THREE.Mesh(new THREE.CircleGeometry(0.14, 12), emberMaterial);
  embers.rotation.x = -Math.PI / 2;
  embers.scale.set(1.5, 0.9, 1);
  embers.position.y = 0.004;
  embers.userData['sharedMaterial'] = true;
  group.add(embers);
  group.add(buildFlames(0.075, 0.24, 0.01, [
    { color: 0xff5a1a, opacity: 0.72, dx: -0.1, dz: 0.02, scale: 1.0 },
    { color: 0xff9a2e, opacity: 0.62, dx: 0.06, dz: -0.03, scale: 1.15 },
    { color: 0xffd25a, opacity: 0.5, dx: 0.14, dz: 0.04, scale: 0.7 },
  ], 1));
  return group;
}

/** Libere ce qu'un feu ou une torche possede en propre (geometries) ; les materiaux sont partages
 *  et restent en place. */
export function disposeFireProp(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.geometry.dispose();
  });
}
