// SOLS D'ESSAI G84 (2026-11-25, recherche « credibilite du monde cartoon ») : cinq textures STYLISEES et raccordables,
// generees ici en Node, sans dependance ni tirage libre (graine fixe par texture) : deux executions produisent les
// memes fichiers. Ecrit les PNG dans public/textures/ground/essai/ (lus par src/render/essaiSols.ts, seulement avec
// `?essai`). Identifiants SEPARES des 22 matieres : rien n'entre dans la palette permanente. Provenance : creation du
// projet (procedurale), aucune source exterieure. Memes principes que la gamme G80 : grain fin, couleur moyenne
// stable (derive lente de quelques pour cent), petits elements, aucune grande tache grise ou noire.
//  - essai-litiere-aiguilles.png : tapis d'aiguilles roux sous les sapins, brindilles, cones, points de mousse ;
//  - essai-terre-pietinee.png    : terre seche et compacte des passages (portes, entrees), miettes, petits cailloux ;
//  - essai-berge.png             : terre humide de berge, sombre, semee de graviers par endroits ;
//  - essai-plaine-minerale.png   : terre sableuse a grains, cailloux et rares touffes seches ;
//  - essai-galets.png            : lit de galets serres de tailles variees (fond des gues et des hauts-fonds) ;
//  - essai-galets-gravier.png    : SUITE DE G84 (retour d'Antoine : « effet de tapis ») : gravier fin de plusieurs tons,
//    galets plus petits et moins serres, par groupes (zones chargees, zones de gravier nu).
// Chaque image couvre 4 cases (512 pixels, 128 par case). Les aides (PNG, bruit, dessin) reprennent celles de
// generate-matieres.mjs (copiees : ce script-la ecrit ses fichiers des l'import).
// Usage (depuis arrow-tactics/) : node tools/ground-textures/generate-essai.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_DIR = path.join(ROOT, 'public/textures/ground/essai');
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
  /** Ellipse pleine a bord adouci, tournee de `angle` (le dessin se raccorde d'un bord a l'autre). */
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
const scale = (c, k) => c.map((v) => v * k);
/** Couleur sRGB (0..255) d'une couleur CIELAB (D65). */
function lab([L, a, b]) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (t) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  const X = inv(fx) * 0.95047, Y = inv(fy), Z = inv(fz) * 1.08883;
  const lin = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
  return lin.map((l) => { const v = Math.max(0, l); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); });
}
const srgbToLin = (v) => { const c = Math.max(0, v) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const linToSrgb = (l) => { const v = Math.max(0, l); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); };
const pick = (rand, list) => list[Math.floor(rand() * list.length)];

/** Caillou : ombre portee courte (bas a droite), corps, reflet (haut a gauche). */
function pebble(img, x, y, rx, ry, angle, color, shadow = 0.5) {
  img.ellipse(x + rx * 0.22 + 0.6, y + ry * 0.26 + 0.6, rx, ry, angle, scale(color, 0.42), shadow);
  img.ellipse(x, y, rx, ry, angle, color, 0.96);
  if (rx > 2.2) img.ellipse(x - rx * 0.24, y - ry * 0.28, rx * 0.5, ry * 0.42, angle, scale(color, 1.16), 0.5);
}

/** Tapis d'aiguilles de sapin. */
function litiereAiguilles() {
  const rand = rngOf(8401);
  const base = lab([29, 9, 17]);
  const img = new Picture(SIZE, base);
  const drift = fbm(rand, SIZE, 16, 2), humus = fbm(rand, SIZE, 24, 2);
  img.each((x, y, c) => scale(c, 0.94 + 0.12 * drift(x, y) - 0.08 * Math.max(0, humus(x, y) - 0.55)));
  const tones = [lab([39, 15, 26]), lab([34, 12, 22]), lab([49, 7, 25]), lab([24, 7, 12]), lab([43, 11, 28])];
  for (let n = 0; n < 30000; n++) img.stroke(rand() * SIZE, rand() * SIZE, 5 + rand() * 7, rand() * Math.PI * 2, 1 + rand() * 0.5, pick(rand, tones), 0.45 + rand() * 0.35, 0.5);
  for (let n = 0; n < 95; n++) img.stroke(rand() * SIZE, rand() * SIZE, 13 + rand() * 14, rand() * Math.PI * 2, 1.7, lab([19, 5, 9]), 0.75, 0.3);
  for (let n = 0; n < 130; n++) { const r = 2.2 + rand() * 2.2; img.ellipse(rand() * SIZE, rand() * SIZE, r, r * 0.72, rand() * 3, lab([22, 6, 10]), 0.8); }
  for (let n = 0; n < 240; n++) { const r = 1.8 + rand() * 2.4; img.ellipse(rand() * SIZE, rand() * SIZE, r, r, 0, lab([37, -13, 21]), 0.5); }
  return img;
}

/** Terre seche et compacte des passages. */
function terrePietinee() {
  const rand = rngOf(8402);
  const base = lab([50, 7, 19]);
  const img = new Picture(SIZE, base);
  const mid = fbm(rand, SIZE, 16, 2), grain = fbm(rand, SIZE, 64, 2), fine = fbm(rand, SIZE, 128, 1);
  img.each((x, y, c) => scale(c, 0.93 + 0.07 * mid(x, y) + 0.06 * grain(x, y) + 0.04 * fine(x, y)));
  for (let n = 0; n < 150; n++) { const r = 6 + rand() * 7; img.ellipse(rand() * SIZE, rand() * SIZE, r, r * (0.5 + rand() * 0.3), rand() * 3, scale(base, 0.86), 0.09); }
  for (let n = 0; n < 6500; n++) { const r = 0.6 + rand() * 0.8; img.ellipse(rand() * SIZE, rand() * SIZE, r, r, 0, scale(base, rand() < 0.5 ? 1.09 : 0.9), 0.5); }
  for (let n = 0; n < 55; n++) {
    let x = rand() * SIZE, y = rand() * SIZE, a = rand() * 6.28;
    for (let k = 0; k < 4 + rand() * 4; k++) { const l = 4 + rand() * 6; img.stroke(x, y, l, a, 1, scale(base, 0.66), 0.3, 0.2); x += Math.cos(a) * l; y += Math.sin(a) * l; a += (rand() - 0.5) * 1.4; }
  }
  for (let n = 0; n < 360; n++) { const r = 1.4 + rand() * rand() * 3; pebble(img, rand() * SIZE, rand() * SIZE, r, r * (0.7 + rand() * 0.25), rand() * 3, lab([58 + rand() * 9, 2, 9]), 0.4); }
  return img;
}

/** Terre humide de berge. */
function berge() {
  const rand = rngOf(8403);
  const base = lab([28, 4, 11]);
  const img = new Picture(SIZE, base);
  const mid = fbm(rand, SIZE, 16, 2), grain = fbm(rand, SIZE, 64, 2), gravel = fbm(rand, SIZE, 10, 2);
  img.each((x, y, c) => scale(c, 0.92 + 0.1 * mid(x, y) + 0.07 * grain(x, y)));
  for (let n = 0; n < 320; n++) { const r = 2.5 + rand() * 3.5; img.ellipse(rand() * SIZE, rand() * SIZE, r, r * 0.7, rand() * 3, scale(base, 0.72), 0.28); }
  for (let n = 0; n < 4500; n++) { const r = 0.6 + rand() * 0.8; img.ellipse(rand() * SIZE, rand() * SIZE, r, r, 0, scale(base, rand() < 0.4 ? 1.16 : 0.86), 0.45); }
  for (let n = 0; n < 2600; n++) {
    const x = rand() * SIZE, y = rand() * SIZE;
    if (gravel(x, y) < 0.47 + rand() * 0.16) continue;
    const r = 1.4 + rand() * rand() * 4;
    pebble(img, x, y, r, r * (0.68 + rand() * 0.27), rand() * 3, lab([44 + rand() * 20, rand() * 3, 4 + rand() * 7]), 0.5);
  }
  for (let n = 0; n < 110; n++) img.stroke(rand() * SIZE, rand() * SIZE, 8 + rand() * 9, rand() * Math.PI * 2, 1.3, lab([52, 4, 22]), 0.5, 0.4);
  return img;
}

/** Terre sableuse a grains, cailloux et rares touffes seches. */
function plaineMinerale() {
  const rand = rngOf(8404);
  const base = lab([57, 6, 22]);
  const img = new Picture(SIZE, base);
  const slow = fbm(rand, SIZE, 8, 2), mid = fbm(rand, SIZE, 40, 2), fine = fbm(rand, SIZE, 128, 1);
  img.each((x, y, c) => scale(c, 0.95 + 0.05 * slow(x, y) + 0.05 * mid(x, y) + 0.04 * fine(x, y)));
  for (let n = 0; n < 14000; n++) { const r = 0.5 + rand() * 0.5; img.ellipse(rand() * SIZE, rand() * SIZE, r, r, 0, scale(base, rand() < 0.55 ? 1.12 : 0.86), 0.5); }
  for (let n = 0; n < 40; n++) {
    let x = rand() * SIZE, y = rand() * SIZE, a = rand() * 6.28;
    for (let k = 0; k < 3 + rand() * 4; k++) { const l = 5 + rand() * 7; img.stroke(x, y, l, a, 1, scale(base, 0.7), 0.25, 0.2); x += Math.cos(a) * l; y += Math.sin(a) * l; a += (rand() - 0.5) * 1.2; }
  }
  for (let n = 0; n < 560; n++) { const r = 1.8 + rand() * rand() * 5.5; pebble(img, rand() * SIZE, rand() * SIZE, r, r * (0.66 + rand() * 0.28), rand() * 3, lab([49 + rand() * 18, 1 + rand() * 3, 6 + rand() * 9]), 0.5); }
  for (let n = 0; n < 16; n++) { const r = 7.5 + rand() * 4; pebble(img, rand() * SIZE, rand() * SIZE, r, r * (0.66 + rand() * 0.2), rand() * 3, lab([52 + rand() * 12, 2, 8 + rand() * 5]), 0.55); }
  const blades = [lab([53, -6, 31]), lab([45, -9, 27]), lab([61, 0, 30])];
  for (let n = 0; n < 105; n++) {
    const x = rand() * SIZE, y = rand() * SIZE;
    img.ellipse(x + 1, y + 1.5, 3.2, 1.8, 0, scale(base, 0.7), 0.35);
    for (let k = 0; k < 5 + rand() * 3; k++) img.stroke(x + (rand() - 0.5) * 3, y, 7 + rand() * 7, -Math.PI / 2 + (rand() - 0.5) * 1.5, 1.5, pick(rand, blades), 0.85, 0.75);
  }
  return img;
}

/** Lit de galets serres : placement par rejet (aucun chevauchement), du plus gros au plus petit. */
function galets() {
  const rand = rngOf(8405);
  const base = lab([44, 4, 13]);
  const img = new Picture(SIZE, base);
  const grain = fbm(rand, SIZE, 64, 2);
  img.each((x, y, c) => scale(c, 0.9 + 0.2 * grain(x, y)));
  const placed = [];
  const CELL = 48, G = Math.ceil(SIZE / CELL);
  const grid = Array.from({ length: G * G }, () => []);
  const wrap = (d) => { const a = Math.abs(d); return Math.min(a, SIZE - a); };
  const fits = (x, y, r) => {
    const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      for (const q of grid[(((gy + j) % G) + G) % G * G + (((gx + i) % G) + G) % G]) if (Math.hypot(wrap(q.x - x), wrap(q.y - y)) < (q.r + r) * 0.84) return false;
    }
    return true;
  };
  const tones = [[58, 0, 3], [63, 3, 9], [69, 3, 14], [44, 8, 16], [38, 0, -1], [77, 0, 5], [54, 2, 7], [60, 5, 13]];
  for (const [count, rMin, rMax] of [[70, 15, 21], [320, 9, 14], [1400, 5, 8.5], [5200, 2.6, 4.6]]) {
    for (let n = 0; n < count; n++) {
      const x = rand() * SIZE, y = rand() * SIZE, r = rMin + rand() * (rMax - rMin);
      if (!fits(x, y, r)) continue;
      const t = pick(rand, tones);
      placed.push({ x, y, r, ry: r * (0.66 + rand() * 0.28), a: rand() * Math.PI, color: lab([t[0] + (rand() - 0.5) * 6, t[1], t[2]]) });
      grid[Math.floor(y / CELL) * G + Math.floor(x / CELL)].push({ x, y, r });
    }
  }
  for (const p of placed) pebble(img, p.x, p.y, p.r, p.ry, p.a, p.color, 0.6);
  return img;
}

/** SUITE DE G84 : gravier fin et petits galets epars. Gravier : grains de un a deux pixels en quatre tons, sur un
 *  fond brun gris ; galets : au plus 9 pixels de rayon (un quart de ceux de G84 en surface), jamais jointifs, poses par
 *  GROUPES (bruit lent : des zones chargees et des zones de gravier nu). */
function galetsGravier() {
  const rand = rngOf(8406);
  const base = lab([47, 5, 14]);
  const img = new Picture(SIZE, base);
  const slow = fbm(rand, SIZE, 8, 2), grain = fbm(rand, SIZE, 96, 2), groups = fbm(rand, SIZE, 6, 2);
  img.each((x, y, c) => scale(c, 0.93 + 0.08 * slow(x, y) + 0.08 * grain(x, y)));
  const gravel = [lab([58, 3, 10]), lab([39, 5, 12]), lab([52, 7, 17]), lab([64, 1, 6]), lab([33, 2, 6])];
  for (let n = 0; n < 26000; n++) { const r = 0.7 + rand() * 0.9; img.ellipse(rand() * SIZE, rand() * SIZE, r, r * (0.7 + rand() * 0.3), rand() * 3, pick(rand, gravel), 0.55 + rand() * 0.3); }
  const placed = [];
  const CELL = 32, G = Math.ceil(SIZE / CELL);
  const grid = Array.from({ length: G * G }, () => []);
  const wrap = (d) => { const a = Math.abs(d); return Math.min(a, SIZE - a); };
  const fits = (x, y, r) => {
    const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      for (const q of grid[(((gy + j) % G) + G) % G * G + (((gx + i) % G) + G) % G]) if (Math.hypot(wrap(q.x - x), wrap(q.y - y)) < (q.r + r) * 1.25) return false;
    }
    return true;
  };
  const tones = [[58, 0, 3], [63, 3, 9], [69, 3, 13], [45, 7, 15], [40, 0, 0], [74, 0, 5], [54, 2, 7]];
  for (const [count, rMin, rMax] of [[90, 6.5, 9], [520, 4, 6.5], [1700, 2.4, 4]]) {
    for (let n = 0; n < count; n++) {
      const x = rand() * SIZE, y = rand() * SIZE, r = rMin + rand() * (rMax - rMin);
      // Par groupes : peu de galets ou le bruit lent est bas.
      if (groups(x, y) < 0.36 + rand() * 0.3) continue;
      if (!fits(x, y, r)) continue;
      const t = pick(rand, tones);
      placed.push({ x, y, r, ry: r * (0.66 + rand() * 0.28), a: rand() * Math.PI, color: lab([t[0] + (rand() - 0.5) * 6, t[1], t[2]]) });
      grid[Math.floor(y / CELL) * G + Math.floor(x / CELL)].push({ x, y, r });
    }
  }
  for (const p of placed) pebble(img, p.x, p.y, p.r, p.ry, p.a, p.color, 0.5);
  return img;
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const [name, make] of [['essai-litiere-aiguilles', litiereAiguilles], ['essai-terre-pietinee', terrePietinee], ['essai-berge', berge], ['essai-plaine-minerale', plaineMinerale], ['essai-galets', galets], ['essai-galets-gravier', galetsGravier]]) {
  const img = make();
  fs.writeFileSync(path.join(OUT_DIR, `${name}.png`), encodePng(SIZE, SIZE, img.toRgb()));
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < SIZE * SIZE; i++) { r += srgbToLin(img.data[i * 3]); g += srgbToLin(img.data[i * 3 + 1]); b += srgbToLin(img.data[i * 3 + 2]); }
  const lin = [r, g, b].map((c) => c / (SIZE * SIZE));
  // Ecart-type relatif de la luminance moyenne par case (128 px) : stabilite de la couleur a l'echelle du jeu.
  const blocks = [];
  for (let by = 0; by < 4; by++) for (let bx = 0; bx < 4; bx++) { let s = 0; for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const i = ((by * 128 + y) * SIZE + bx * 128 + x) * 3; s += 0.2126 * srgbToLin(img.data[i]) + 0.7152 * srgbToLin(img.data[i + 1]) + 0.0722 * srgbToLin(img.data[i + 2]); } blocks.push(s); }
  const m = blocks.reduce((p, q) => p + q, 0) / blocks.length;
  const spread = Math.sqrt(blocks.reduce((p, q) => p + (q - m) ** 2, 0) / blocks.length) / m;
  console.log(`${name}.png : moyenne sRGB ${lin.map((c) => Math.round(linToSrgb(c))).join(',')} ; lineaire ${lin.map((c) => c.toFixed(3)).join(', ')} ; ecart par case ${(spread * 100).toFixed(1)} %`);
}
