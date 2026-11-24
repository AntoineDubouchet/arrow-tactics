// Matieres d'essai du sol (2026-11-29, passe G77) : trois textures STYLISEES et raccordables, generees ici en Node,
// sans dependance ni tirage libre (graine fixe par texture) : deux executions produisent les memes fichiers.
// Ecrit les PNG dans public/textures/ground/matieres/ (lus par src/render/groundDemo.ts, secteur de demonstration du
// Sous-bois de nuit). Provenance : creation du projet (procedurale), aucune source exterieure.
//  - terre-tassee.png : terre de chemin tassee, mottes moyennes, traces d'usure, cailloux, fines fissures ;
//  - herbe-mousse.png : herbe clairsemee (touffes, trouees de terre) avec plaques de mousse sombre ;
//  - litiere.png      : litiere forestiere (humus sombre, aiguilles, feuilles, brindilles, points de mousse) ;
//  - terre-mate.png   : (2026-11-23, passe G78) terre tassee MATE des chemins et des parvis : brun-gris legerement
//                       chaud, grain discret, quelques petits cailloux, sans les grandes taches de terre-tassee.png.
// Chaque image couvre 4 cases (512 pixels, 128 par case) : motif assez grand pour ne pas se repeter a vue.
// Depuis 2026-11-24 (G80) : aussi la GAMME DE SOLS (18 prototypes, public/textures/ground/gamme/, voir plus bas).
// Usage (depuis arrow-tactics/) : node tools/ground-textures/generate-matieres.mjs [--gamme : la gamme seulement]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_DIR = path.join(ROOT, 'public/textures/ground/matieres');
const SIZE = 512;

const CRC_TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buffer) {
  let c = -1;
  for (const b of buffer) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}
function encodePng(width, height, rgb) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    rgb.copy(raw, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

function rngOf(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (t) => t * t * (3 - 2 * t);
function valueNoise(rand, size, cells) {
  const lattice = Array.from({ length: cells * cells }, () => rand());
  const at = (i, j) => lattice[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
  return (x, y) => {
    const fx = (x / size) * cells, fy = (y / size) * cells;
    const i = Math.floor(fx), j = Math.floor(fy);
    const tx = smooth(fx - i), ty = smooth(fy - j);
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * tx;
    const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * tx;
    return top + (bottom - top) * ty;
  };
}
function fbm(rand, size, baseCells, octaves) {
  const layers = Array.from({ length: octaves }, (_, k) => valueNoise(rand, size, baseCells << k));
  return (x, y) => {
    let sum = 0, norm = 0;
    layers.forEach((n, k) => { const w = 1 / (1 << k); sum += n(x, y) * w; norm += w; });
    return sum / norm;
  };
}

class Picture {
  constructor(size, base) {
    this.size = size;
    this.data = new Float32Array(size * size * 3);
    for (let i = 0; i < size * size; i++) this.data.set(base, i * 3);
  }
  index(x, y) {
    const s = this.size;
    return ((((Math.floor(y) % s) + s) % s) * s + (((Math.floor(x) % s) + s) % s)) * 3;
  }
  blend(x, y, color, alpha) {
    if (alpha <= 0) return;
    const i = this.index(x, y);
    const a = Math.min(1, alpha);
    for (let c = 0; c < 3; c++) this.data[i + c] += (color[c] - this.data[i + c]) * a;
  }
  each(f) {
    for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) { const i = (y * this.size + x) * 3; const c = f(x, y, [this.data[i], this.data[i + 1], this.data[i + 2]]); this.data[i] = c[0]; this.data[i + 1] = c[1]; this.data[i + 2] = c[2]; }
  }
  /** Ellipse pleine a bord adouci, tournee de `angle`. */
  ellipse(cx, cy, rx, ry, angle, color, alpha) {
    const reach = Math.ceil(Math.max(rx, ry) + 1);
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let y = Math.floor(cy) - reach; y <= Math.floor(cy) + reach; y++) {
      for (let x = Math.floor(cx) - reach; x <= Math.floor(cx) + reach; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry;
        const d = Math.sqrt(u * u + v * v);
        const edge = 1 / Math.min(rx, ry);
        this.blend(x, y, color, alpha * Math.max(0, Math.min(1, (1 - d) / edge + 0.5)));
      }
    }
  }
  /** Trait effile de (x, y) dans la direction `angle`. */
  stroke(x, y, length, angle, width, color, alpha, taper = 0.8) {
    const steps = Math.max(2, Math.ceil(length * 1.5));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const r = (width / 2) * (1 - t * taper);
      this.ellipse(x + Math.cos(angle) * length * t, y + Math.sin(angle) * length * t, Math.max(0.5, r), Math.max(0.5, r), 0, color, alpha);
    }
  }
  toRgb() {
    const out = Buffer.alloc(this.size * this.size * 3);
    for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(this.data[i])));
    return out;
  }
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const scale = (c, k) => c.map((v) => v * k);

/** Terre tassee de chemin. */
function packedEarth() {
  const rand = rngOf(0x7e44a5);
  const img = new Picture(SIZE, [112, 92, 72]);
  const large = fbm(rand, SIZE, 4, 3), mid = fbm(rand, SIZE, 12, 3), fine = fbm(rand, SIZE, 64, 2);
  const dark = [86, 70, 56], light = [138, 116, 92], cool = [104, 96, 88];
  img.each((x, y, c) => {
    let col = mix(dark, light, smooth(Math.min(1, Math.max(0, (mid(x, y) - 0.32) * 2.4))));
    col = mix(col, cool, smooth(Math.min(1, Math.max(0, (large(x, y) - 0.45) * 2.2))) * 0.6);
    return scale(col, 0.9 + 0.2 * fine(x, y));
  });
  // Mottes : plaques arrondies plus claires, ombrees en bas (lumiere du haut de l'image).
  for (let k = 0; k < 70; k++) {
    const x = rand() * SIZE, y = rand() * SIZE, r = 6 + rand() * 14, a = rand() * Math.PI;
    img.ellipse(x, y + r * 0.25, r * 1.1, r * 0.75, a, [84, 68, 54], 0.22);
    img.ellipse(x, y, r, r * 0.7, a, scale([128, 106, 86], 0.92 + rand() * 0.16), 0.32);
  }
  // Cailloux : petits galets clairs, ombre portee.
  for (let k = 0; k < 110; k++) {
    const x = rand() * SIZE, y = rand() * SIZE, r = 1.5 + rand() * rand() * 5, tone = 120 + rand() * 50;
    img.ellipse(x + 0.8, y + 1.2, r * 1.1, r * 0.9, 0, [64, 52, 42], 0.5);
    img.ellipse(x, y, r, r * 0.8, rand() * 3, [tone, tone * 0.95, tone * 0.88], 0.95);
    img.ellipse(x - r * 0.3, y - r * 0.3, r * 0.45, r * 0.35, 0, [tone + 30, tone + 26, tone + 20], 0.6);
  }
  // Fines fissures : lignes brisees courtes et sombres.
  for (let k = 0; k < 9; k++) {
    let x = rand() * SIZE, y = rand() * SIZE, a = rand() * 6.28;
    const n = 4 + Math.floor(rand() * 6);
    for (let s = 0; s < n; s++) { const len = 5 + rand() * 9; img.stroke(x, y, len, a, 1.2, [76, 62, 50], 0.4, 0.2); x += Math.cos(a) * len; y += Math.sin(a) * len; a += (rand() - 0.5) * 1.2; }
  }
  return img;
}

/** Herbe clairsemee avec mousse (herbe d'essai G77, sol naturel de G79). MOTIF G79 (2026-11-24, G82) : `soil` change
 *  la matiere des zones de terre sans toucher au dessin (meme graine, memes tirages, donc memes contours, memes
 *  emplacements, meme echelle) ; `grain` ajoute ensuite, dans ces zones seulement, un grain d'herbe fin tire d'un
 *  generateur a part (le dessin d'origine n'est pas perturbe). Sans argument : herbe-mousse.png a l'identique. */
function sparseGrassMoss(soil = [74, 64, 48], grain = null) {
  const rand = rngOf(0x93b21f);
  const img = new Picture(SIZE, soil);
  const cover = fbm(rand, SIZE, 6, 3), moss = fbm(rand, SIZE, 8, 3), tone = fbm(rand, SIZE, 3, 2);
  // Fond : terre sombre et couvert d'herbe rase (vert terne), selon une couverture moyenne-grande.
  img.each((x, y) => {
    const c = smooth(Math.min(1, Math.max(0, (cover(x, y) - 0.35) * 2.6)));
    let col = mix(soil, mix([66, 84, 50], [78, 96, 56], tone(x, y)), c);
    const m = smooth(Math.min(1, Math.max(0, (moss(x, y) - 0.56) * 4)));
    col = mix(col, [44, 74, 46], m * 0.85);
    return col;
  });
  // Mousse : petits coussinets sombres et satures sur les plaques de mousse.
  for (let k = 0; k < 900; k++) {
    const x = rand() * SIZE, y = rand() * SIZE;
    if (moss(x, y) < 0.52) continue;
    const r = 1.5 + rand() * 3;
    img.ellipse(x, y, r, r, 0, rand() < 0.5 ? [40, 70, 42] : [56, 88, 50], 0.7);
  }
  // Touffes : bouquets de brins (2 a 3 verts, quelques brins secs), denses la ou la couverture est forte.
  for (let k = 0; k < 1500; k++) {
    const x = rand() * SIZE, y = rand() * SIZE;
    if (cover(x, y) < 0.36 + rand() * 0.3) continue;
    const blades = 3 + Math.floor(rand() * 5);
    for (let b = 0; b < blades; b++) {
      const a = -Math.PI / 2 + (rand() - 0.5) * 1.4;
      const dry = rand() < 0.12;
      const col = dry ? [128, 118, 74] : mix([70, 104, 54], [96, 128, 64], rand());
      img.stroke(x + (rand() - 0.5) * 3, y, 5 + rand() * 7, a, 1.8, col, 0.85);
    }
  }
  if (grain) {
    // Grain d'herbe dans les anciennes zones de terre (poids : part de terre du dessin d'origine), generateur a part.
    const g = rngOf(0x93b21f ^ 0x5eed);
    const fine = fbm(g, SIZE, 48, 2), finer = fbm(g, SIZE, 128, 1), blades = fbm(g, SIZE, 24, 2);
    img.each((x, y, c) => {
      const w = 1 - smooth(Math.min(1, Math.max(0, (cover(x, y) - 0.35) * 2.6)));
      if (w <= 0) return c;
      const k = 1 + w * ((fine(x, y) - 0.5) * grain.fine + (finer(x, y) - 0.5) * grain.fine * 0.6 + (blades(x, y) - 0.5) * grain.clump);
      return scale(c, k);
    });
  }
  return img;
}

/** Motif G79 (G82) : trois prairies sur le dessin exact de G79 ; seules les zones de terre changent de matiere. */
const G79_MOTIF = [
  // Prairie verdoyante (proposition principale) : herbe plus claire et plus fraiche que le vert environnant.
  ['g79-verdoyante', [94, 124, 60], { fine: 0.2, clump: 0.22 }],
  // Prairie naturelle : herbe claire plus douce, ecart de couleur moins prononce (encore lisible au zoom habituel).
  ['g79-naturelle', [84, 106, 58], { fine: 0.18, clump: 0.2 }],
  // Prairie seche : herbe pale tirant vers la paille ; le reste du motif garde son vert.
  ['g79-seche', [116, 112, 72], { fine: 0.18, clump: 0.2 }],
];

/** Litiere forestiere. */
function forestLitter() {
  const rand = rngOf(0x51c0d7);
  const img = new Picture(SIZE, [58, 46, 36]);
  const tone = fbm(rand, SIZE, 5, 3), damp = fbm(rand, SIZE, 10, 2);
  img.each((x, y) => scale(mix([52, 40, 32], [76, 60, 44], tone(x, y)), 0.9 + 0.2 * damp(x, y)));
  // Feuilles mortes : petites ellipses en tons rouille, ocre et brun, nervure sombre.
  const leafTones = [[120, 74, 42], [138, 96, 52], [100, 66, 44], [92, 80, 52]];
  for (let k = 0; k < 520; k++) {
    const x = rand() * SIZE, y = rand() * SIZE, a = rand() * 6.28, r = 3 + rand() * 4;
    const col = scale(leafTones[Math.floor(rand() * leafTones.length)], 0.8 + rand() * 0.3);
    img.ellipse(x + 0.8, y + 1, r * 1.05, r * 0.55, a, [40, 30, 24], 0.4);
    img.ellipse(x, y, r, r * 0.5, a, col, 0.9);
    img.stroke(x - Math.cos(a) * r * 0.8, y - Math.sin(a) * r * 0.8, r * 1.6, a, 0.8, scale(col, 0.7), 0.6, 0);
  }
  // Aiguilles : traits fins et courts, roux et bruns, toutes directions.
  for (let k = 0; k < 2600; k++) {
    const x = rand() * SIZE, y = rand() * SIZE, a = rand() * 6.28;
    img.stroke(x, y, 4 + rand() * 6, a, 1.1, mix([132, 88, 52], [96, 70, 46], rand()), 0.75, 0.3);
  }
  // Brindilles : traits plus longs et sombres.
  for (let k = 0; k < 60; k++) {
    let x = rand() * SIZE, y = rand() * SIZE, a = rand() * 6.28;
    for (let s = 0; s < 3; s++) { const len = 6 + rand() * 10; img.stroke(x, y, len, a, 1.8, [70, 52, 38], 0.85, 0.3); x += Math.cos(a) * len; y += Math.sin(a) * len; a += (rand() - 0.5) * 0.8; }
  }
  // Points de mousse.
  for (let k = 0; k < 220; k++) {
    const x = rand() * SIZE, y = rand() * SIZE;
    if (damp(x, y) < 0.5) continue;
    img.ellipse(x, y, 2 + rand() * 3, 2 + rand() * 2.5, rand() * 3, [50, 74, 44], 0.7);
  }
  return img;
}

/** Terre tassee MATE (G78). Les grandes taches grises et noires de terre-tassee.png viennent de ses bruits moyens tres
 *  contrastes (brun sombre / brun clair), de sa derive vers un gris froid et de ses mottes ombrees : ici, variations
 *  lentes tres faibles, grain fin, quelques petits cailloux sourds sans reflet. */
function matteEarth() {
  const rand = rngOf(0x5a7e2b);
  const base = [124, 110, 96];
  const img = new Picture(SIZE, base);
  const broad = fbm(rand, SIZE, 3, 2), mid = fbm(rand, SIZE, 10, 2), grain = fbm(rand, SIZE, 48, 2), fine = fbm(rand, SIZE, 128, 1), warm = fbm(rand, SIZE, 4, 2);
  const coarse = fbm(rand, SIZE, 24, 2);
  // Variations lentes tres faibles (pas de plaques), grain fin et discret (deux echelles : il reste perceptible au zoom
  // habituel, ou une case fait 39 x 18 pixels d'ecran en 1920 x 1080), legere derive chaude / froide.
  img.each((x, y) => {
    const k = 1 + (broad(x, y) - 0.5) * 0.07 + (mid(x, y) - 0.5) * 0.09 + (grain(x, y) - 0.5) * 0.4 + (fine(x, y) - 0.5) * 0.11 + (coarse(x, y) - 0.5) * 0.1;
    const w = (warm(x, y) - 0.5) * 0.045;
    return [base[0] * k * (1 + w), base[1] * k, base[2] * k * (1 - w)];
  });
  // Grains de sable : points de 1 a 2 px, un peu plus clairs ou plus sombres, nombreux et peu contrastes.
  for (let n = 0; n < 16000; n++) {
    const x = rand() * SIZE, y = rand() * SIZE, r = 0.6 + rand() * 0.7, t = rand() < 0.55 ? 1 + 0.12 : 1 - 0.12 * 0.8;
    img.ellipse(x, y, r, r, 0, scale(base, t), 0.55);
  }
  // Petits cailloux : peu nombreux (2 par case environ, 6 a 15 pixels de rayon : juste visibles au zoom habituel), gris
  // un peu chaud et sourd, ombre propre douce, aucun reflet.
  for (let n = 0; n < 30; n++) {
    const x = rand() * SIZE, y = rand() * SIZE;
    const r = 6.5 + rand() * rand() * (15 - 6.5), a = rand() * Math.PI, el = 0.65 + rand() * 0.3;
    const tone = 1 + 0.4 * (0.6 + rand() * 0.6);
    const stone = mix(scale(base, tone), [base[0] * tone * 0.97, base[0] * tone * 0.95, base[0] * tone * 0.9], 0.5);
    img.ellipse(x + r * 0.25, y + r * 0.35, r * 1.15, r * el * 1.15, a, scale(base, 1 - 0.25), 0.45);
    img.ellipse(x, y, r, r * el, a, stone, 0.92);
    img.ellipse(x + r * 0.18, y + r * 0.22, r * 0.75, r * el * 0.7, a, scale(stone, 0.93), 0.35);
  }
  return img;
}

// ---------------------------------------------------------------------------------------------------------------
// GAMME DE SOLS (2026-11-24, passe G80, demande d'Antoine) : 18 PROTOTYPES pour le comparatif, ecrits dans
// public/textures/ground/gamme/ (lus par src/render/groundDemo.ts, mode `?matieres=gamme`). Trois familles :
//  - H1 a H6, herbes : meme dessin (meme graine, meme couverture), seule la couleur change ;
//  - T1 a T6, herbes terreuses : trois couvertures (herbe dominante, melange, terre dominante) x deux terres (brune
//    neutre, chaude) ; la terre se lit entre les brins et par de petites trouees ;
//  - S1 a S6, herbes sableuses et sables : trois couvertures (herbe sur fond sablonneux, herbe clairsemee, sable
//    dominant) x deux sables (beige discret, dore).
// Principes repris de la terre mate G78 : grain fin, petites irregularites, couleur stable a l'echelle du village
// (aucun bruit plus large qu'un quart de case dans la couverture, derive lente de +/- 2,5 % seulement), aucune grande
// tache grise ou noire. Chaque matiere a sa texture : brins pour l'herbe, fond mat a miettes pour la terre, grain
// mineral fin pour le sable. Couleurs donnees en CIELAB (albedo), luminance de chaque couche calibree.

/** Couleur sRGB (0..255) d'une couleur CIELAB (D65). */
function labToSrgb([L, a, b]) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (t) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  const X = inv(fx) * 0.95047, Y = inv(fy), Z = inv(fz) * 1.08883;
  const lin = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
  return lin.map((l) => { const v = Math.max(0, l); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); });
}
const srgbToLin = (v) => { const c = Math.max(0, v) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const linToSrgb = (l) => { const v = Math.max(0, l); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); };
const lumOf = (c) => 0.2126 * srgbToLin(c[0]) + 0.7152 * srgbToLin(c[1]) + 0.0722 * srgbToLin(c[2]);
/** Luminance relative (lineaire) d'une clarte CIELAB. */
const yOfL = (L) => (L > 8 ? ((L + 16) / 116) ** 3 : L / (24389 / 27));
const labShift = ([L, a, b], dL, ka, kb) => [L + dL, a * ka, b * kb];

/** Couche peinte avec sa couverture (alpha) : l'herbe, posee ensuite sur le sol. */
class Layer extends Picture {
  constructor(size, base) {
    super(size, base);
    this.alpha = new Float32Array(size * size);
  }
  blend(x, y, color, alpha) {
    if (alpha <= 0) return;
    super.blend(x, y, color, alpha);
    const j = this.index(x, y) / 3;
    this.alpha[j] += (1 - this.alpha[j]) * Math.min(1, alpha);
  }
}

/** Multiplie une couche (lineaire) pour que sa luminance moyenne, ponderee par `weight(i)`, vaille `target`. */
function calibrate(pic, weight, target) {
  let sum = 0, norm = 0;
  for (let i = 0; i < pic.size * pic.size; i++) { const w = weight(i); if (w <= 0) continue; sum += lumOf(pic.data.subarray(i * 3, i * 3 + 3)) * w; norm += w; }
  const k = norm > 0 && sum > 0 ? target / (sum / norm) : 1;
  for (let i = 0; i < pic.data.length; i++) pic.data[i] = linToSrgb(srgbToLin(pic.data[i]) * k);
  return k;
}

/** Seuil du champ `field` qui laisse exactement la part `cover` au-dessus. */
function quantileCut(field, cover) {
  const values = [];
  for (let y = 0; y < SIZE; y += 2) for (let x = 0; x < SIZE; x += 2) values.push(field(x, y));
  values.sort((p, q) => p - q);
  return values[Math.min(values.length - 1, Math.max(0, Math.floor((1 - cover) * values.length)))];
}

/** Sol de terre MAT : fond brun a grain fin (comme la terre mate G78, en plus discret), miettes, points d'humus,
 *  petits cailloux de 2 a 4 pixels (moins d'un pixel d'ecran au zoom habituel : aucun ne se lit comme une tache). */
function earthSoil(rand, lab) {
  const base = labToSrgb(lab);
  const img = new Picture(SIZE, base);
  const mid = fbm(rand, SIZE, 10, 2), grain = fbm(rand, SIZE, 48, 2), fine = fbm(rand, SIZE, 128, 1), coarse = fbm(rand, SIZE, 24, 2);
  img.each((x, y) => { const k = 1 + (mid(x, y) - 0.5) * 0.06 + (grain(x, y) - 0.5) * 0.3 + (fine(x, y) - 0.5) * 0.1 + (coarse(x, y) - 0.5) * 0.08; return scale(base, k); });
  for (let n = 0; n < 5000; n++) { const x = rand() * SIZE, y = rand() * SIZE, r = 0.6 + rand() * 0.7; img.ellipse(x, y, r, r, 0, scale(base, rand() < 0.5 ? 1.1 : 0.9), 0.5); }
  for (let n = 0; n < 1200; n++) { const x = rand() * SIZE, y = rand() * SIZE, r = 0.7 + rand() * 0.7; img.ellipse(x, y, r, r * 0.8, rand() * 3, scale(base, 0.74), 0.55); }
  for (let n = 0; n < 36; n++) {
    const x = rand() * SIZE, y = rand() * SIZE, r = 2 + rand() * 2.5, a = rand() * Math.PI;
    img.ellipse(x + r * 0.3, y + r * 0.4, r * 1.1, r * 0.8, a, scale(base, 0.78), 0.4);
    img.ellipse(x, y, r, r * 0.75, a, mix(scale(base, 1.22), [base[1] * 1.2, base[1] * 1.18, base[1] * 1.12], 0.4), 0.9);
  }
  return img;
}

/** Sol de SABLE : grain mineral plus fin que la terre (points d'un pixel, peu contrastes), quelques graviers gris. */
function sandSoil(rand, lab) {
  const base = labToSrgb(lab);
  const img = new Picture(SIZE, base);
  const fine = fbm(rand, SIZE, 128, 1), mid = fbm(rand, SIZE, 40, 2), slow = fbm(rand, SIZE, 8, 2);
  const speck = valueNoise(rand, SIZE, SIZE);
  img.each((x, y) => { const k = 1 + (speck(x + 0.5, y + 0.5) - 0.5) * 0.12 + (fine(x, y) - 0.5) * 0.1 + (mid(x, y) - 0.5) * 0.06 + (slow(x, y) - 0.5) * 0.03; return scale(base, k); });
  for (let n = 0; n < 14000; n++) { const x = rand() * SIZE, y = rand() * SIZE, r = 0.5 + rand() * 0.4; img.ellipse(x, y, r, r, 0, scale(base, rand() < 0.55 ? 1.14 : 0.88), 0.6); }
  for (let n = 0; n < 14; n++) {
    const x = rand() * SIZE, y = rand() * SIZE, r = 1.5 + rand() * 1.5;
    const grey = mix(base, [base[1], base[1], base[1]], 0.5);
    img.ellipse(x + 0.6, y + 0.8, r * 1.1, r * 0.9, 0, scale(base, 0.8), 0.4);
    img.ellipse(x, y, r, r * 0.8, rand() * 3, scale(grey, 0.96), 0.85);
  }
  return img;
}

/** Herbe : feutre de brins ras (laisse voir le sol entre les brins), puis touffes de brins (ombre a la base, brins
 *  sombres, moyens, clairs et pointes ; une part de brins secs). La couverture ne contient que des bruits d'un quart
 *  de case ou moins : trouees petites, jamais de grandes plaques. */
function grassLayer(rand, g) {
  const tone = { shadow: labToSrgb(labShift(g.lab, -14, 0.85, 0.7)), felt: labToSrgb(labShift(g.lab, -6, 0.9, 0.85)), mid: labToSrgb(g.lab), light: labToSrgb(labShift(g.lab, 7, 1.05, 1.1)), tip: labToSrgb(labShift(g.lab, 13, 0.85, 1.2)), dry: labToSrgb(g.dry) };
  const layer = new Layer(SIZE, tone.felt);
  const gap = fbm(rand, SIZE, 14, 3), small = fbm(rand, SIZE, 40, 2), feltA = fbm(rand, SIZE, 64, 2), feltB = fbm(rand, SIZE, 160, 1), drift = fbm(rand, SIZE, 5, 2);
  const clump = fbm(rand, SIZE, 24, 2);
  const [wGap, wSmall] = g.field;
  const field = (x, y) => gap(x, y) * wGap + small(x, y) * wSmall;
  const cut = quantileCut(field, g.cover);
  const coverAt = (x, y) => smooth(Math.min(1, Math.max(0, (field(x, y) - cut) / 0.06 + 0.5)));
  // Feutre : ton ras, grain fin, legere derive vers le ton sec (variations d'un demi-case, faibles).
  layer.each((x, y) => {
    const k = 1 + (feltA(x, y) - 0.5) * 0.12 + (feltB(x, y) - 0.5) * 0.08;
    return scale(mix(tone.felt, tone.dry, Math.max(0, (drift(x, y) - 0.5) * 0.25)), k);
  });
  for (let i = 0; i < SIZE * SIZE; i++) layer.alpha[i] = coverAt(i % SIZE, Math.floor(i / SIZE)) * g.felt;
  // Touffes : plus nombreuses la ou l'herbe couvre ; quelques brins isoles dans les trouees (bords adoucis).
  const tufts = Math.round(4200 * Math.max(0.3, g.cover));
  for (let n = 0; n < tufts * 3; n++) {
    const x = rand() * SIZE, y = rand() * SIZE, c = coverAt(x, y);
    const isolated = rand() < g.isolated;
    if (!isolated && rand() > c ** 0.8) continue;
    const blades = isolated ? 1 + Math.floor(rand() * 2) : 3 + Math.floor(rand() * 5);
    layer.ellipse(x, y + 1, 3.6, 2.2, 0, tone.shadow, isolated ? 0 : 0.3);
    for (let b = 0; b < blades; b++) {
      const a = -Math.PI / 2 + (rand() - 0.5) * 1.5;
      const pick = rand(), dry = rand() < g.pDry;
      const col = dry ? tone.dry : pick < 0.15 ? tone.shadow : pick < 0.6 ? tone.mid : pick < 0.9 ? tone.light : tone.tip;
      layer.stroke(x + (rand() - 0.5) * 3, y, 4.5 + rand() * 5.5, a, 1.3 + rand() * 0.7, col, 0.88, 0.85);
    }
  }
  // Touffes claires et creux ombres d'environ un sixieme de case : le grain vegetal se lit encore au zoom habituel
  // (une case y fait 39 x 18 pixels), sans variation plus large.
  layer.each((x, y, c) => scale(c, 1 + (clump(x, y) - 0.5) * g.clump));
  return layer;
}

/** Matiere de la gamme : sol, herbe calibree sur sa luminance cible, puis assemblage et derive lente (+/- 2,5 %). */
function groundVariant(v) {
  const rand = rngOf(v.seed);
  const soil = v.soil.kind === 'sand' ? sandSoil(rand, v.soil.lab) : earthSoil(rand, v.soil.lab);
  const grass = grassLayer(rand, v.grass);
  calibrate(grass, (i) => grass.alpha[i], yOfL(v.grass.lab[0]));
  calibrate(soil, (i) => 1 - grass.alpha[i], yOfL(v.soil.lab[0]));
  const broad = fbm(rand, SIZE, 2, 2);
  const img = new Picture(SIZE, [0, 0, 0]);
  img.each((x, y) => {
    const i = (y * SIZE + x) * 3, a = grass.alpha[y * SIZE + x];
    const k = 1 + (broad(x, y) - 0.5) * 0.05;
    return [0, 1, 2].map((c) => (soil.data[i + c] + (grass.data[i + c] - soil.data[i + c]) * a) * k);
  });
  img.cover = grass.alpha.reduce((s, a) => s + a, 0) / grass.alpha.length;
  return img;
}

// Terres : plus SOMBRES que l'herbe (elles se lisent entre les brins comme un fond brun, et la terre mate des chemins,
// plus claire, reste lisible meme en terre dominante). Sables : plus clairs que les chemins (le chemin se lit comme
// une trace plus sombre) ; herbe seche et claire de prairie (sinon le melange herbe / sable aurait la clarte du chemin).
// Mesure en jeu (2e jet) : a herbe dominante, une terre chaude proche de la neutre ne se distinguait pas la nuit (ecart
// 0,9) : terre chaude plus rousse, et plus visible entre les brins en T2.
const EARTH_NEUTRAL = [31, 5, 11], EARTH_WARM = [35, 16, 24];
const SAND_BEIGE = [58, 1, 10], SAND_GOLD = [61, 7, 31];
// Herbes : sous les brins, un sol tres sombre de la meme teinte (les rares trouees se lisent comme des ombres).
const h = (id, file, name, lab, dry, pDry) => ({ id, file, name, family: 'herbe', seed: 0x6a11e0, soil: { kind: 'earth', lab: labShift(lab, -15, 0.55, 0.55) }, grass: { lab, dry, pDry, cover: 0.95, felt: 0.92, isolated: 0.02, field: [0.6, 0.4], clump: 0.3 } });
const T_GRASS = { lab: [40, -15, 21], dry: [50, -3, 28], pDry: 0.12, isolated: 0.06, field: [0.5, 0.5], clump: 0.26 };
const t = (id, file, name, seed, cover, felt, earth) => ({ id, file, name, family: 'terre', seed, soil: { kind: 'earth', lab: earth }, grass: { ...T_GRASS, cover, felt } });
// Herbes des sables : a herbe dominante, herbe seche CLAIRE (sinon le melange a la clarte du chemin) ; clairsemee et
// sable dominant, touffes plus vertes et plus sombres, qui se detachent sur le sable. Sable dore : herbe plus seche.
const S_GRASS = { pDry: 0.28, isolated: 0.12, field: [0.35, 0.65], clump: 0.24 };
const S_HERB = { beige: { lab: [48, -8, 20], dry: [58, 0, 24] }, dore: { lab: [48, -3, 27], dry: [60, 3, 32] } };
const S_TUFT = { beige: { lab: [42, -10, 22], dry: [55, 0, 26] }, dore: { lab: [42, -6, 25], dry: [57, 3, 30] } };
const s = (id, file, name, seed, cover, felt, sand, herb) => ({ id, file, name, family: 'sable', seed, soil: { kind: 'sand', lab: sand }, grass: { ...S_GRASS, ...herb, cover, felt } });
/** Les 18 prototypes (identifiant, fichier, nom, famille). Couleurs : albedo CIELAB (clarte, a, b). */
export const GROUND_RANGE = [
  h('H1', 'h1-vert-frais', 'Vert frais', [43, -26, 34], [52, -14, 40], 0.06),
  h('H2', 'h2-vert-prairie', 'Vert prairie', [38, -17, 18], [50, -6, 34], 0.1),
  h('H3', 'h3-vert-profond', 'Vert profond', [32, -17, 9], [40, -8, 20], 0.06),
  h('H4', 'h4-vert-olive', 'Vert olive', [36, -7, 22], [46, -1, 30], 0.14),
  // H5 et H6 : la clarte du chemin (mesure : rapport chemin / sol 1,03 a 1,05) ; H5 plus sombre, H6 plus pale.
  h('H5', 'h5-vert-sec', 'Vert sec', [42, -6, 26], [55, 1, 32], 0.38),
  h('H6', 'h6-vert-pale', 'Vert pâle', [49, -10, 10], [59, -5, 16], 0.12),
  t('T1', 't1-herbe-terre-brune', 'Herbe dominante, terre brune', 0x7e1111, 0.78, 0.6, EARTH_NEUTRAL),
  // T2 poussee (mesure G80 : 2,0 d'ecart avec T1 la nuit, a peine distincte) : herbe toujours dominante, mais plus
  // de trouees de terre rousse.
  t('T2', 't2-herbe-terre-chaude', 'Herbe dominante, terre chaude', 0x7e1111, 0.7, 0.4, EARTH_WARM),
  t('T3', 't3-melange-terre-brune', 'Mélange équilibré, terre brune', 0x7e3333, 0.52, 0.45, EARTH_NEUTRAL),
  t('T4', 't4-melange-terre-chaude', 'Mélange équilibré, terre chaude', 0x7e3333, 0.52, 0.45, EARTH_WARM),
  t('T5', 't5-terre-brune', 'Terre brune dominante', 0x7e5555, 0.28, 0.3, EARTH_NEUTRAL),
  t('T6', 't6-terre-chaude', 'Terre chaude dominante', 0x7e5555, 0.28, 0.3, EARTH_WARM),
  s('S1', 's1-herbe-sable-beige', 'Herbe sur sable beige', 0x5a1111, 0.72, 0.55, SAND_BEIGE, S_HERB.beige),
  s('S2', 's2-herbe-sable-dore', 'Herbe sur sable doré', 0x5a1111, 0.72, 0.55, SAND_GOLD, S_HERB.dore),
  s('S3', 's3-clairsemee-sable-beige', 'Herbe clairsemée, sable beige', 0x5a3333, 0.46, 0.4, SAND_BEIGE, S_TUFT.beige),
  s('S4', 's4-clairsemee-sable-dore', 'Herbe clairsemée, sable doré', 0x5a3333, 0.46, 0.4, SAND_GOLD, S_TUFT.dore),
  s('S5', 's5-sable-beige', 'Sable beige dominant', 0x5a5555, 0.18, 0.25, SAND_BEIGE, S_TUFT.beige),
  s('S6', 's6-sable-dore', 'Sable doré dominant', 0x5a5555, 0.18, 0.25, SAND_GOLD, S_TUFT.dore),
];

/** Indice de raccord : ecart moyen entre derniere et premiere colonne / ecart entre deux colonnes voisines. */
function seamIndex(img) {
  const px = (x, y) => img.data.slice(((y * SIZE + x) * 3), ((y * SIZE + x) * 3) + 3);
  let seam = 0, inner = 0;
  for (let y = 0; y < SIZE; y++) { const a = px(SIZE - 1, y), b = px(0, y), c = px(SIZE / 2, y), d = px(SIZE / 2 + 1, y); for (let k = 0; k < 3; k++) { seam += Math.abs(a[k] - b[k]); inner += Math.abs(c[k] - d[k]); } }
  return seam / Math.max(1, inner);
}

/** Indice de raccord robuste (gamme) : ecart moyen entre derniere et premiere colonne (puis ligne), divise par l'ecart
 *  moyen entre deux colonnes (lignes) voisines sur toute l'image. Proche de 1 : jointure invisible. */
function seamIndexMean(img) {
  const at = (x, y, k) => img.data[((((y % SIZE) + SIZE) % SIZE) * SIZE + (((x % SIZE) + SIZE) % SIZE)) * 3 + k];
  let seam = 0, inner = 0;
  for (let i = 0; i < SIZE; i++) for (let k = 0; k < 3; k++) { seam += Math.abs(at(SIZE - 1, i, k) - at(0, i, k)) + Math.abs(at(i, SIZE - 1, k) - at(i, 0, k)); }
  for (let j = 0; j < SIZE - 1; j++) for (let i = 0; i < SIZE; i++) for (let k = 0; k < 3; k++) inner += Math.abs(at(j, i, k) - at(j + 1, i, k)) + Math.abs(at(i, j, k) - at(i, j + 1, k));
  return seam / Math.max(1, inner / (SIZE - 1));
}

/** Ecart-type relatif de la luminance moyenne par blocs de `block` pixels (128 = une case). */
function blockSpread(img, block) {
  const n = SIZE / block, values = [];
  for (let by = 0; by < n; by++) for (let bx = 0; bx < n; bx++) { let s = 0; for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) { const i = ((by * block + y) * SIZE + bx * block + x) * 3; s += lumOf(img.data.subarray(i, i + 3)); } values.push(s / (block * block)); }
  const m = values.reduce((p, q) => p + q, 0) / values.length;
  return Math.sqrt(values.reduce((p, q) => p + (q - m) ** 2, 0) / values.length) / m;
}

const onlyRange = process.argv.includes('--gamme');
const onlyMotif = process.argv.includes('--motif');
fs.mkdirSync(OUT_DIR, { recursive: true });
if (!onlyRange && !onlyMotif) {
  for (const [name, make] of [['terre-tassee', packedEarth], ['herbe-mousse', () => sparseGrassMoss()], ['litiere', forestLitter], ['terre-mate', matteEarth]]) {
    const img = make();
    const file = path.join(OUT_DIR, `${name}.png`);
    fs.writeFileSync(file, encodePng(SIZE, SIZE, img.toRgb()));
    console.log(`${name}.png : raccord ${seamIndex(img).toFixed(2)}`);
  }
}
if (!onlyRange) {
  // Motif G79 (G82) : meme dessin que herbe-mousse.png, dans public/textures/ground/matieres/.
  for (const [name, soil, grain] of G79_MOTIF) {
    const img = sparseGrassMoss(soil, grain);
    fs.writeFileSync(path.join(OUT_DIR, `${name}.png`), encodePng(SIZE, SIZE, img.toRgb()));
    console.log(`${name}.png (motif G79) : raccord ${seamIndexMean(img).toFixed(2)}`);
  }
}
if (onlyMotif) process.exit(0);
const RANGE_DIR = path.join(ROOT, 'public/textures/ground/gamme');
fs.mkdirSync(RANGE_DIR, { recursive: true });
for (const v of GROUND_RANGE) {
  const img = groundVariant(v);
  fs.writeFileSync(path.join(RANGE_DIR, `${v.file}.png`), encodePng(SIZE, SIZE, img.toRgb()));
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < SIZE * SIZE; i++) { r += srgbToLin(img.data[i * 3]); g += srgbToLin(img.data[i * 3 + 1]); b += srgbToLin(img.data[i * 3 + 2]); }
  const mean = [r, g, b].map((c) => Math.round(linToSrgb(c / (SIZE * SIZE))));
  console.log(`${v.id} ${v.file}.png : couverture d'herbe ${(img.cover * 100).toFixed(0)} %, moyenne sRGB ${mean.join(',')}, ecart par case ${(blockSpread(img, 128) * 100).toFixed(1)} %, par quart de case ${(blockSpread(img, 32) * 100).toFixed(1)} %, raccord ${seamIndexMean(img).toFixed(2)}`);
}
