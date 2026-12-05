// Tests cibles SANS NAVIGATEUR des six matieres de l'Atelier de batiments (2026-12-04, demande d'Antoine) :
//  - catalogue : or-vieilli, marbre-blanc, enduit-chaux, cuivre-patine, email-bleu-nuit, verre-grenat, avec leur
//    libelle francais ; un modele qui les emploie s'exporte puis se relit a l'identique (matiere de chaque piece) ;
//  - teintes FIXES : la geometrie (couleurs comprises) d'une piece de chacune est la meme en Bleu et en Rouge ; la
//    « Toile de faction » change avec la faction ;
//  - teinte de base : le ton moyen d'une piece reste proche de l'hexadecimal donne par Antoine ;
//  - marbre : veines sur les grandes faces (plus de triangles), jamais sur une piece fine ; les autres matieres gardent
//    leurs 12 triangles par poutre ; verre grenat : des tons differents d'une face a l'autre.
// Usage : node --import ../ts-register.mjs matieres-atelier.mts (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const { PIECE_MATTERS, parseBuildingModel, serializeBuildingModel, emptyBuildingModel } = await import(SRC + 'data/buildingModels.ts');
const { pieceGeometry } = await import(SRC + 'render/buildingKit.ts');
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 1200) : ''}`); };
const J = (v: unknown) => JSON.stringify(v);
const SIX: [string, string, number][] = [
  ['or-vieilli', 'Or vieilli', 0xc69b50], ['marbre-blanc', 'Marbre blanc', 0xdedcd3], ['enduit-chaux', 'Enduit à la chaux', 0xcdbb98],
  ['cuivre-patine', 'Cuivre patiné', 0x63877b], ['email-bleu-nuit', 'Émail bleu nuit', 0x354869], ['verre-grenat', 'Verre grenat', 0x873d4c],
];
const piece = (id: string, matiere: string, taille: [number, number, number], graine = 7, type = 'poutre') => ({ id, type, matiere, position: [0, taille[1] / 2, 0], rotation: [0, 0, 0], taille, niveau: 1, graine });
const colors = (p: any, faction: string) => Array.from(pieceGeometry(p, faction).getAttribute('color').array as Float32Array);
const tris = (p: any) => pieceGeometry(p).getAttribute('position').count / 3;
const toSrgb = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

// ---- 1. Catalogue, export et relecture.
{
  const labels = SIX.map(([id]) => (PIECE_MATTERS as Record<string, string>)[id]);
  check('catalogue : six matieres et leurs libelles', J(labels) === J(SIX.map(([, l]) => l)), labels);
  const m = emptyBuildingModel('essai-matieres', 'Essai des matières');
  m.pieces = [...SIX.map(([id], i) => ({ ...piece(`bloc-${id}`, id, [0.26, 0.5, 0.3], i + 1), position: [-0.75 + i * 0.3, 0.25, 0] })), piece('drapeau', 'toile-faction', [0.22, 0.16, 0.012], 9, 'toile')] as any;
  const text = serializeBuildingModel(m);
  const back = parseBuildingModel(JSON.parse(text));
  check('export puis relecture : meme texte, matiere de chaque piece retrouvee', serializeBuildingModel(back) === text && back.pieces.every((q: any, i: number) => q.matiere === m.pieces[i]!.matiere), back.pieces.map((q: any) => q.matiere));
}

// ---- 2. Teintes fixes, teinte de base.
{
  const fixed = SIX.every(([id]) => { const p = piece(`b-${id}`, id, [0.26, 0.5, 0.3]); return J(colors(p, 'blue')) === J(colors(p, 'red')); });
  const flag = piece('drapeau', 'toile-faction', [0.22, 0.16, 0.012], 9, 'toile');
  check('teintes fixes : memes couleurs en Bleu et en Rouge pour les six ; la Toile de faction change', fixed && J(colors(flag, 'blue')) !== J(colors(flag, 'red')));
  const ecarts = SIX.map(([id, , hex]) => {
    const c = colors(piece(`b-${id}`, id, [0.26, 0.5, 0.3], 3), 'blue');
    let r = 0, g = 0, b = 0; const n = c.length / 3;
    for (let i = 0; i < c.length; i += 3) { r += toSrgb(c[i]!); g += toSrgb(c[i + 1]!); b += toSrgb(c[i + 2]!); }
    const moy = [r / n, g / n, b / n];
    const base = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
    return [id, Math.round(Math.max(...moy.map((v, k) => Math.abs(v - base[k]!))))];
  });
  check('teinte de base : ton moyen d une piece a moins de 24 niveaux (sur 255) de l hexadecimal d Antoine, par canal', ecarts.every(([, e]) => (e as number) < 24), ecarts);
}

// ---- 3. Veines du marbre, facettes du verre.
{
  const grandes = Array.from({ length: 20 }, (_, s) => tris(piece('m', 'marbre-blanc', [0.3, 0.5, 0.3], s + 1)));
  const fines = Array.from({ length: 20 }, (_, s) => tris(piece('m', 'marbre-blanc', [0.05, 0.05, 0.3], s + 1)));
  const autres = SIX.filter(([id]) => id !== 'marbre-blanc').map(([id]) => tris(piece('a', id, [0.3, 0.5, 0.3])));
  check('marbre : veines sur une partie des grandes pieces (plus de 12 triangles), jamais sur une piece fine ; les autres matieres : 12 triangles par poutre',
    grandes.some((n) => n > 12) && grandes.some((n) => n === 12) && fines.every((n) => n === 12) && autres.every((n) => n === 12), { grandes, fines: [...new Set(fines)], autres });
  const c = colors(piece('v', 'verre-grenat', [0.3, 0.5, 0.3], 4), 'blue');
  const faces = new Set<string>();
  for (let i = 0; i < c.length; i += 18) faces.add(c.slice(i, i + 3).map((v) => v.toFixed(3)).join(','));
  check('verre grenat : tons differents d une facette a l autre', faces.size >= 4, faces.size);
}

console.log(failures === 0 ? '\nTous les controles passent.' : `\n${failures} controle(s) en echec.`);
process.exit(failures === 0 ? 0 : 1);
