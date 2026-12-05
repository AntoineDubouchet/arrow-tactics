// Tests cibles SANS NAVIGATEUR du cycle jour/nuit et des lueurs de fenetre (2026-12-05, demande d'Antoine ; choix
// d'Antoine : 7 min de jour, 7 min de nuit ; piece « Lueur » invisible le jour ; en attendant, fonds de fenetre
// reconnus a leur nom allumes la nuit) :
//  - facteur de nuit : 0 au depart et jusqu'au crepuscule (375 s), moitie a 397,5 s, 1 de 420 a 795 s, 0 a 840 s ;
//  - piece `lueur` : type connu, export puis relecture identiques, AUCUNE geometrie dans le corps du batiment ;
//  - lueurs d'un modele : fonds reconnus (Maison : ombres de fenetre et de lucarne) tant qu'il n'a aucune piece
//    `lueur` ; des qu'il en a une, seulement ses lueurs ; aucune pour un modele sans fenetre (Tour) ;
//  - Eglise : verres des vitraux allumes, jamais les plombs ni les barlotieres.
// Usage : node tests/run-sim.mjs lueurs-nuit (ou npm run test:sim)
import fs from 'node:fs';
const SRC = new URL('../../src/', import.meta.url).href;
const { PIECE_KINDS, parseBuildingModel, serializeBuildingModel, piecesAtLevel } = await import(SRC + 'data/buildingModels.ts');
const { buildBuildingModel, lueursGeometry, isAutoWindowGlow } = await import(SRC + 'render/buildingKit.ts');
const { nightFactorAt, DAY_SECONDS, NIGHT_SECONDS, TWILIGHT_SECONDS } = await import(SRC + 'render/dayNight.ts');
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };
const model = (id: string) => parseBuildingModel(JSON.parse(fs.readFileSync(new URL(`../../public/batiments/${id}.json`, import.meta.url), 'utf8')));
const boxes = (g: any) => g.getAttribute('position').count / 36;

// ---- 1. Cycle.
{
  const f = [0, 100, 374, 397.5, 420, 600, 794, 817.5, 840, 840 + 397.5].map((t) => Math.round(nightFactorAt(t) * 1000) / 1000);
  check('cycle : 7 min de jour, 7 de nuit, crepuscule et aube de 45 s (0 ; 0 ; 0 ; 0,5 ; 1 ; 1 ; 1 ; 0,5 ; 0 ; 0,5)',
    DAY_SECONDS === 420 && NIGHT_SECONDS === 420 && TWILIGHT_SECONDS === 45 && JSON.stringify(f) === JSON.stringify([0, 0, 0, 0.5, 1, 1, 1, 0.5, 0, 0.5]), f);
}

// ---- 2. Piece lueur : type, export, corps.
{
  const maison = model('maison');
  const lueur = { id: 'essai-lueur', type: 'lueur', matiere: 'toile', position: [0, 1, 0.5], rotation: [0, 0, 0], taille: [0.3, 0.4, 0.02], niveau: 1, graine: 1 };
  const avec = parseBuildingModel(JSON.parse(serializeBuildingModel({ ...maison, pieces: [...maison.pieces, lueur] } as any)));
  check('type « lueur » connu, export puis relecture : la piece est retrouvee', 'lueur' in PIECE_KINDS && avec.pieces.some((p: any) => p.id === 'essai-lueur' && p.type === 'lueur'));
  const corps = (m: any) => buildBuildingModel(m, 1).corps!.geometry.getAttribute('position').count;
  check('une lueur n’ajoute rien au corps du batiment', corps(avec) === corps(maison), { sans: corps(maison), avec: corps(avec) });
  // Premier niveau de la Maison qui a des fenetres.
  const n = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((l) => piecesAtLevel(maison, l).some((p: any) => isAutoWindowGlow(p))) ?? 10;
  const auto = piecesAtLevel(maison, n).filter((p: any) => isAutoWindowGlow(p));
  check(`Maison sans lueur (N${n}, premier niveau a fenetres) : fonds de fenetre et de lucarne reconnus, allumes la nuit`, auto.length > 0 && boxes(lueursGeometry(maison, n)) === auto.length && auto.every((p: any) => /ombre|fond/.test(p.id)), auto.map((p: any) => p.id));
  check('Maison avec une lueur : seulement sa lueur, plus d’allumage automatique', boxes(lueursGeometry(avec, n)) === 1, boxes(lueursGeometry(avec, n)));
  const built = buildBuildingModel(maison, 1);
  check('en jeu : maillage des lueurs a part, sans ombre, materiau eteint le jour', built.lueurs !== null && built.lueurs.castShadow === false && (built.lueurs.material as any).visible === false);
}

// ---- 3. Autres modeles.
{
  check('Tour : aucune fenetre allumee', [1, 5, 10].every((n) => boxes(lueursGeometry(model('tour'), n)) === 0));
  const eglise = model('eglise');
  const lit = eglise.pieces.filter((p: any) => isAutoWindowGlow(p));
  check('Eglise : verres des vitraux allumes, ni plombs ni barlotieres', lit.length > 0 && lit.some((p: any) => /verre/.test(p.id)) && !lit.some((p: any) => /plomb|barlotiere/.test(p.id)), { allumees: lit.length });
}

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
