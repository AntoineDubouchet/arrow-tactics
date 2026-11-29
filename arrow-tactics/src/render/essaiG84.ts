import * as THREE from 'three';

/**
 * REGLAGES GRAPHIQUES DU CHANTIER G84 (recherche du 2026-11-25 au 2026-11-27 : « credibilite du monde cartoon, eau et
 * gues », puis « eau, feu, chemins et sols », « relief, eau, climat, camp », « finition », « rivieres, relief et pieux »).
 * Purement visuel : la simulation ne lit rien d'ici.
 *
 * INTEGRATION DANS LE JEU (2026-11-27, decision d'Antoine). Le code du chantier est compile dans toute page
 * (ESSAI_G84) et une partie ordinaire, sans parametre d'adresse, part du prereglage de REFERENCE du build 4197
 * (ESSAI_REFERENCE) : eau calme, courant en sens commun, clapotis des lacs, gues, sols, roche, herbe x 10, arbres
 * temoins, feu, palissades en rondins, pieux inclines, traces de pas, chemins du jeu (CHEMINS_DU_JEU,
 * render/pathMask.ts), cascade. Le parametre `essai` ouvre le panneau de comparaison (ui/trialPanel.ts) et l'historique
 * des variantes : `?essai=tout`, la reference avec le panneau ; `?essai` ou `?essai=1`, le temoin G83 ; `?essai=finition`,
 * `monde`, `raccords`, `suite`, `g84` : les prereglages des builds 4196 a 4191. Chaque procede se regle a chaud par un
 * uniforme : tout a zero = rendu temoin G83, sans recharger ni bouger la camera.
 *
 * QUATRE PREREGLAGES : ESSAI_TEMOIN (G83), ESSAI_G84 (le reglage « Tout (propose) » de G84, tel qu'Antoine l'a teste :
 * aucune retouche de la suite n'y est active), ESSAI_SUITE_TESTEE (la proposition de la suite telle qu'il l'a testee sur
 * le build 4192 : raccords des chemins d'origine) et ESSAI_PROPOSE (la meme, raccords des chemins corriges).
 *
 * Procedes de G84 :
 *  - eau : 0 temoin G83 ; 1 « calme » (retenue) ; 2 « graphique » : render/waterField.ts ;
 *  - gue : gue redessine (fond qui remonte, galets, remous, acces en pente douce, pierres) ;
 *  - sols d'essai en situation (berge, litiere, terre pietinee, plaine minerale) et procedes du sol (variation,
 *    ancrage, roche, vent) : render/essaiSols.ts ; sillage : rides autour des unites qui marchent dans l'eau.
 * Procedes de la SUITE (tous neutres dans ESSAI_G84) :
 *  - ondes : grandes ondulations qui se propagent (0 : celles de G84 ; 1 marquees ; 2 fortes) ;
 *  - ecume : ecume, remous, trainees et filets de lumiere ANIMES (formes qui naissent, derivent, se dissipent) ;
 *  - reflets, profondeur : reglages de l'eau d'essai (G84 : 1 et 2,2) ; petiteEau : berge reduite autour d'une petite
 *    piece d'eau ;
 *  - feu : 0 temoin (lumieres a l'unisson) ; 1 chaque foyer a son rythme, flamme et lumiere liees ; 2 idem, plus
 *    flamme et braises redessinees (render/warmLights.ts, render/fireProps.ts, render/campViews.ts) ;
 *  - piques : piques retirees des vantaux des portes (render/palisade.ts) ;
 *  - cheminTasse, cheminBords, cheminUsure : trois directions pour la terre des chemins ; cheminRaccord (suite 2,
 *    « Reprendre les raccords de Bords vivants ») : faux, la marge et le debord sont une terre de synthese posee sur
 *    l'herbe (version testee sur 4192) ; vrai, la terre du chemin avance elle-meme, un seul contour ;
 *  - roche : 0 sans, 1 placement de G84 (teinte des sommets), 2 placee (pentes, rochers, sol naturel ; s'efface pres
 *    des chemins, des parvis, des portes et des gues) ; reliefSable, reliefPrairie, neige : meme procede de relief
 *    apparent, autres matieres ;
 *  - irregulier : couverture irreguliere des sols d'essai (groupes, trouees) ;
 *  - bande, repere : bande G79 autour du camp, et trace de ses limites.
 */
const PARAMS = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
export const ESSAI_G84 = PARAMS !== null;
export const CHEMINS_DU_JEU = !PARAMS?.has('essai') || PARAMS.get('essai') === 'tout';

/** Nombre maximal d'unites dont le sillage est dessine. */
export const ESSAI_SILLAGES = 12;

export const ESSAI_ETAT = {
  /** 0 temoin G83 ; 1 eau calme ; 2 eau graphique. */
  eau: 0 as 0 | 1 | 2,
  gue: false,
  berge: false,
  litiere: false,
  pietine: false,
  mineral: false,
  variation: false,
  ancrage: false,
  /** 0 sans ; 1 placement de G84 ; 2 placee par les causes du terrain. */
  roche: 0 as 0 | 1 | 2,
  vent: false,
  sillage: false,
  /** Sol d'essai etale sur tout le sol naturel : 0 aucun, 1 litiere, 2 terre pietinee, 3 berge, 4 plaine minerale,
   *  5 galets (G84), 6 galets fins et gravier (suite). */
  aplat: 0,
  // ---- Suite de G84.
  /** Grandes ondulations : 0 celles de G84 ; 1 marquees ; 2 fortes. */
  ondes: 0 as 0 | 1 | 2,
  ecume: false,
  /** Reflets de l'eau d'essai : 0 sans, 1 normaux (G84), 2 forts. */
  reflets: 1 as 0 | 1 | 2,
  /** Cases jusqu'au bleu profond (G84 : 2,2). */
  profondeur: 2.2,
  petiteEau: false,
  /** 0 temoin ; 1 foyers desynchronises (retouche sobre) ; 2 idem, flamme et braises redessinees. */
  feu: 0 as 0 | 1 | 2,
  /** Vrai : piques retirees des vantaux des portes. */
  piques: false,
  cheminTasse: false,
  cheminBords: false,
  cheminUsure: false,
  /** Raccord terre-herbe des bords vivants et de l'usure : faux, version testee sur 4192 ; vrai, corrige. */
  cheminRaccord: false,
  /** Fondu du bord des raccords corriges : 0 net, 1 doux, 2 large (largeurs : ESSAI_FONDUS). */
  cheminFondu: 1 as 0 | 1 | 2,
  /** Lignes de passage des chemins du jeu (render/groundLook.ts, pathEarth ; reprise du 2026-11-27 au soir, d'apres
   *  les maquettes d'Antoine) : 0 aucune, 1 legeres (reference, A CONFIRMER par Antoine : il avait ecarte « ornieres et
   *  double sillon »), 2 marquees (plus pres de la maquette). Forces : CHEMIN_LIGNES. */
  cheminLignes: 0 as 0 | 1 | 2,
  reliefSable: false,
  reliefPrairie: false,
  neige: false,
  irregulier: false,
  /** Aplat pur : le sol d'essai seul (ni terre des portes, ni debord des chemins, ni teinte de l'ancien sol, ni touffes). */
  aplatPur: false,
  bande: true,
  repere: false,
  // ---- Passe « relief, eau, climat, camp » (2026-11-26).
  /** Milieu des lacs : 0 trains d'ondes de la suite (une direction) ; 1 clapotis doux, sans direction dominante. */
  lac: 0 as 0 | 1,
  /** Jonction riviere-lac : faux, le courant s'arrete net a l'embouchure (suite) ; vrai, il s'etale et s'eteint. */
  jonction: false,
  /** Cause de la pose sur le relief : 0 celle de la suite (pentes et bords de plateau a plein) ; 1 fine (discrete sur
   *  un versant, forte au pied et en crete d'un escarpement, versants raides des collines lisses). */
  poseRelief: 0 as 0 | 1,
  /** Roche placee, ETENDUE (seuil des plaques) : 0 reduite, 1 celle de la suite, 2 large. */
  rocheEtendue: 1 as 0 | 1 | 2,
  /** Roche placee, PRESENCE (poids de la matiere dans la plaque) : 0 legere, 1 moyenne, 2 pleine (celle de la suite). */
  rochePresence: 2 as 0 | 1 | 2,
  /** Neige, ETENDUE : 0 reduite, 1 celle de la suite (partielle), 2 large, 3 hiver (le sol nu devient l'exception) ;
   *  4 COMPLETE (passe « finition 4194 ») : couverture continue de tout le terrain enneigeable, chemins, parvis et
   *  passages compris (render/essaiSols.ts). */
  neigeEtendue: 1 as 0 | 1 | 2 | 3 | 4,
  /** Neige, PRESENCE : 0 voile leger, 1 moyenne, 2 pleine (celle de la suite). */
  neigePresence: 2 as 0 | 1 | 2,
  /** Traces de pas dans la neige (climat actif) et dans le sable (plaine aride, desert) : render/essaiTraces.ts. */
  traces: false,
  /** Palissades et portes (render/palisade.ts) : 0 temoin ; 1 rondins bruts, 30 % plus hauts. */
  palissade: 0 as 0 | 1,
  /** Pieux defensifs des troncons fixes : faux, deux rangs reguliers (temoin) ; vrai, moins nombreux et varies. */
  pieuxVaries: false,
  /** Touffes d'herbe (render/grassTufts.ts) : 0 densite du jeu ; 1 trois fois plus de petites touffes, par amas ;
   *  2 et 3 (passe « finition 4194 ») : six et dix fois plus (memes amas, memes zones calmes) ; 4 et 5 (passe « herbe
   *  x 20 et x 30 ») : vingt et trente fois plus. */
  herbe: 0 as 0 | 1 | 2 | 3 | 4 | 5,
  /** Arbres (render/essaiArbres.ts) : 0 modeles du jeu ; 1 etages de feuillage ; 2 details (lierre, grappes).
   *  1 et 2 ECARTES le 2026-11-26 (passe « finition 4194 ») : gardes pour l'historique. */
  arbres: 0 as 0 | 1 | 2,
  // ---- Passe « finition 4194 » (2026-11-26).
  /** Vent dans l'herbe, INDEPENDANT des rafales de la prairie (`vent`) : 0 sans ; 1 leger (les brins flechissent
   *  doucement, chacun a son rythme, plus a la pointe) ; render/essaiTouffes.ts. */
  herbeVent: 0 as 0 | 1,
  /** Duree des traces de pas : 0 celle du build 4194 (50 s dans la neige, 28 s dans le sable, fondu des la moitie) ;
   *  1 quinze secondes a compter du pas, fondu sur les cinq dernieres (render/essaiTraces.ts). */
  tracesDuree: 0 as 0 | 1,
  /** Neige deposee sur le dessus des gisements et sur la cime des arbres, la ou la neige est posee au sol
   *  (render/essaiNeigeObjets.ts). */
  neigeObjets: false,
  /** Pieux defensifs allonges vers l'exterieur et completes dans les portions clairsemees (render/palisade.ts) ; faux :
   *  version de `pieuxVaries`. */
  pieuxLongs: false,
  // ---- Passe « rivieres, relief et pieux » (2026-11-27).
  /** Courant des rivieres : 0 comme au build 4196 (formes du ciel, filets de lumiere et rides fines des lacs derivent
   *  dans une direction FIXE du monde, meme sur une riviere) ; 1 sens commun, de l'amont vers l'aval sur toute la
   *  largeur (render/waterField.ts). */
  courant: 0 as 0 | 1,
  /** Pieux defensifs INCLINES (render/palisade.ts) : plus couches vers l'exterieur, plus longs, en paires croisees,
   *  bois de la palissade ; la zone de degats suit leurs pointes (main.ts, syncWallSpikesRule). Prime sur `pieuxLongs`. */
  pieuxInclines: false,
  // ---- Integration du chantier G84 dans le jeu (2026-11-27).
  /** Ecume du pied de la cascade : 0 celle du build 4197 (maillage a plat autour du point de chute : ses rides
   *  debordaient sur la berge et sur la roche emergee) ; 1 dessinee par l'eau elle-meme, donc bornee a chaque instant
   *  par le contour de l'eau visible (render/waterField.ts, uEssaiCasc). */
  cascadeEcume: 0 as 0 | 1,
};
export type EssaiEtat = typeof ESSAI_ETAT;
export type EssaiCle = keyof EssaiEtat;

/** Valeurs neutres des procedes de la suite : celles de G84 tel qu'il a ete teste. */
const SUITE_NEUTRE = { ondes: 0, ecume: false, reflets: 1, profondeur: 2.2, petiteEau: false, feu: 0, piques: false, cheminTasse: false, cheminBords: false, cheminUsure: false, cheminRaccord: false, cheminFondu: 1, cheminLignes: 0, reliefSable: false, reliefPrairie: false, neige: false, irregulier: false, aplatPur: false, bande: true, repere: false, lac: 0, jonction: false, poseRelief: 0, rocheEtendue: 1, rochePresence: 2, neigeEtendue: 1, neigePresence: 2, traces: false, palissade: 0, pieuxVaries: false, herbe: 0, arbres: 0, herbeVent: 0, tracesDuree: 0, neigeObjets: false, pieuxLongs: false, courant: 0, pieuxInclines: false, cascadeEcume: 0 } as const;

/** Temoin : rendu du commit G83. */
export const ESSAI_TEMOIN: EssaiEtat = { eau: 0, gue: false, berge: false, litiere: false, pietine: false, mineral: false, variation: false, ancrage: false, roche: 0, vent: false, sillage: false, aplat: 0, ...SUITE_NEUTRE };
/** G84 AVANT RETOUCHES : le reglage « Tout (propose) » du build G84 (port 4191), tel qu'Antoine l'a teste. */
export const ESSAI_G84_TESTE: EssaiEtat = { eau: 1, gue: true, berge: true, litiere: true, pietine: true, mineral: true, variation: true, ancrage: true, roche: 1, vent: true, sillage: true, aplat: 0, ...SUITE_NEUTRE };
/** SUITE DE G84 TELLE QU'ANTOINE L'A TESTEE (build 4192, reglage « Propose » d'alors). Eau calme et ancrage : valides.
 *  Vent : hors proposition, garde au panneau. Terre pietinee de G84 : remplacee par l'usure integree aux chemins.
 *  Raccords des chemins d'origine (marge et debord poses sur l'herbe). */
export const ESSAI_SUITE_TESTEE: EssaiEtat = {
  eau: 1, gue: true, berge: true, litiere: true, pietine: false, mineral: true, variation: true, ancrage: true, roche: 2, vent: false, sillage: true, aplat: 0,
  ondes: 2, ecume: true, reflets: 1, profondeur: 2.2, petiteEau: true, feu: 2, piques: true, cheminTasse: true, cheminBords: true, cheminUsure: true, cheminRaccord: false, cheminFondu: 1, cheminLignes: 0,
  reliefSable: true, reliefPrairie: true, neige: false, irregulier: true, aplatPur: true, bande: true, repere: false,
  lac: 0, jonction: false, poseRelief: 0, rocheEtendue: 1, rochePresence: 2, neigeEtendue: 1, neigePresence: 2, traces: false, palissade: 0, pieuxVaries: false, herbe: 0, arbres: 0,
  herbeVent: 0, tracesDuree: 0, neigeObjets: false, pieuxLongs: false, courant: 0, pieuxInclines: false, cascadeEcume: 0,
};
/** PROPOSITION (PROVISOIRE) : la suite testee, avec les raccords des chemins corriges (un seul contour de terre). */
export const ESSAI_PROPOSE: EssaiEtat = { ...ESSAI_SUITE_TESTEE, cheminRaccord: true };
/** PASSE « RELIEF, EAU, CLIMAT, CAMP » (PROVISOIRE) : la proposition des raccords (build 4193, validee avec le fondu
 *  « Doux »), plus les retouches a chaud de cette passe. Les options de MONDE (relief, camp, biomes, cascade) ne sont
 *  pas ici : elles changent la carte generee (`?monde=`, config/essaiMonde.ts). */
export const ESSAI_MONDE: EssaiEtat = { ...ESSAI_PROPOSE, lac: 1, jonction: true, poseRelief: 1, traces: true, bande: false, palissade: 1, pieuxVaries: true, herbe: 1, arbres: 1 };
/** PASSE « FINITION 4194 » (2026-11-26, PROVISOIRE) : REFERENCE. Le reglage « Monde » du build 4194 avec les decisions
 *  d'Antoine : arbres TEMOINS (« etages » et « details » ecartes), clapotis sur l'eau dormante (lacs compris : `lac` 1,
 *  ondulations fortes), herbe x3 (validee), traces de quinze secondes, pieux allonges. La cascade est une option de
 *  monde (`?monde=...,cascade`). Restent a comparer (panneau, « Comparaisons ouvertes ») : herbe x6 et x10, vent dans
 *  l'herbe, neige complete, neige sur les objets ; et, a la carte, le caractere du relief, les parois et la place. */
export const ESSAI_FINITION: EssaiEtat = { ...ESSAI_MONDE, arbres: 0, ondes: 2, lac: 1, herbe: 1, tracesDuree: 1, pieuxLongs: true };
/** PASSE « RIVIERES, RELIEF ET PIEUX » (2026-11-27, PROVISOIRE) : REFERENCE. Celle de la finition (builds 4195 et 4196,
 *  gardee a l'historique : ESSAI_FINITION) avec les decisions d'Antoine : herbe x10 (semis optimise du 4196) ; et les
 *  propositions de cette passe : courant des rivieres dans un sens commun, pieux inclines. Les biomes, valides, entrent
 *  dans le MONDE de reference (`essai=tout` sans `monde` : config/essaiMonde.ts, essaiMondeReference). */
export const ESSAI_REFERENCE: EssaiEtat = { ...ESSAI_FINITION, herbe: 3, courant: 1, pieuxInclines: true, cascadeEcume: 1, cheminLignes: 1 };
export const ESSAI_PREREGLAGES = { temoin: ESSAI_TEMOIN, g84: ESSAI_G84_TESTE, suite: ESSAI_SUITE_TESTEE, propose: ESSAI_PROPOSE, monde: ESSAI_MONDE, finition: ESSAI_FINITION, reference: ESSAI_REFERENCE } as const;

const pixel = (r: number, g: number, b: number, a: number): THREE.DataTexture => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.needsUpdate = true;
  return t;
};
/** Champ auxiliaire vide : loin de tout gue (R = 1), loin de tout objet (G = 1), eau de profondeur moyenne (B),
 *  grande piece d'eau (A = 1). */
export const ESSAI_AUX_VIDE = pixel(255, 255, 40, 255);
/** Coordonnees de cours vides (aucune riviere). */
export const ESSAI_COURS_VIDE = pixel(128, 128, 128, 255);
/** Periode (cases) de l'abscisse le long d'une riviere (render/waterField.ts, coordonnees de cours). */
export const ESSAI_COURS_PERIODE = 48;
/** Champ du sol vide (texture en tableau, trois couches). Couche 0 : terre loin de l'eau (R = 0), ni usure (G), ni
 *  couvert (B), loin de tout gue (A = 1). Couche 1 : loin de tout chemin (R = 1), aucune cause de roche (G), grande
 *  piece d'eau (B = 1), aucun passage marque (A). Couche 2 (diagnostic des raccords) : loin de toute forme. */
export const ESSAI_CAUSE_VIDE: THREE.DataArrayTexture = (() => {
  const t = new THREE.DataArrayTexture(new Uint8Array([0, 0, 0, 255, 255, 0, 255, 0, 255, 255, 255, 255, 0, 0, 0, 0]), 1, 1, 4);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.needsUpdate = true;
  return t;
})();

/** Styles de l'eau V2 (lineaire). x : aplats de profondeur (0 fondu, 1 bandes) ; y : nettete des traits ; z : force
 *  des trainees et des rides dessinees ; w : force des filets de lumiere sur le fond. */
const STYLES: Record<1 | 2, { style: [number, number, number, number]; shine: [number, number, number, number]; sky: number; shallow: [number, number, number]; mid: [number, number, number]; deep: [number, number, number] }> = {
  1: { style: [0, 0.35, 0.45, 1], shine: [0.3, 0.25, 0.66, 0.035], sky: 0.05, shallow: [0.105, 0.43, 0.4], mid: [0.03, 0.2, 0.27], deep: [0.011, 0.075, 0.145] },
  2: { style: [1, 1, 1, 0.45], shine: [0.33, 0.04, 0.64, 0.07], sky: 0.04, shallow: [0.12, 0.5, 0.47], mid: [0.035, 0.24, 0.33], deep: [0.012, 0.09, 0.18] },
};
/** Reflets (suite) : facteur des reflets larges et du ciel par niveau (0 sans, 1 celui de G84, 2 forts). */
const REFLETS = [0, 1, 2.4] as const;
/** Raccords corriges : largeur du fondu de la terre (cases) par niveau (net, doux, large). PROVISOIRE. */
const ESSAI_FONDUS = [0, 0.14, 0.24] as const;
/** Force d'ensemble des lignes de passage des chemins selon l'etat `cheminLignes` (uEssaiPose2.z). PROVISOIRE. */
const CHEMIN_LIGNES = [0, 1, 1.7] as const;
/** Pose des matieres (passe « climat ») : decalage du seuil des plaques (ETENDUE : positif = moins de plaques) et poids
 *  de la matiere dans la plaque (PRESENCE), par niveau. Les valeurs de la suite : etendue 1, presence 2. PROVISOIRE. */
const POSE_ROCHE_ETENDUE = [0.09, 0, -0.12] as const;
const POSE_ROCHE_PRESENCE = [0.5, 0.74, 0.92] as const;
/** Neige : le niveau 4 (« complete ») abaisse le seuil sous tout tirage du bruit ; le shader du sol le lit aussi comme
 *  l'ordre de couvrir les chemins, les parvis et les passages (render/essaiSols.ts). */
const POSE_NEIGE_ETENDUE = [0.08, 0, -0.14, -0.3, -1.5] as const;
const POSE_NEIGE_PRESENCE = [0.5, 0.75, 0.95] as const;
/** Grandes ondulations (suite) par niveau : amplitude, force des lignes de crete. */
const ONDES = [[0, 0], [1, 0.6], [1.9, 1]] as const;

export const essaiUniforms = {
  uEssaiEau: { value: 0 },
  uEssaiGue: { value: 0 },
  uEssaiAux: { value: ESSAI_AUX_VIDE as THREE.Texture },
  /** x : hauteur de la berge (cases) ; y : retrait du bord de l'eau (cases) ; z : sillage actif. */
  uEssaiBank: { value: new THREE.Vector4(0.26, 0.2, 0, 0) },
  uEssaiStyle: { value: new THREE.Vector4(...STYLES[1].style) },
  uEssaiShine: { value: new THREE.Vector4(...STYLES[1].shine) },
  uEssaiSky: { value: STYLES[1].sky },
  uEssaiShallow: { value: new THREE.Vector3(...STYLES[1].shallow) },
  uEssaiMid: { value: new THREE.Vector3(...STYLES[1].mid) },
  uEssaiDeep: { value: new THREE.Vector3(...STYLES[1].deep) },
  /** Terre de la berge : seche, mouillee (lineaire). */
  uEssaiBankDry: { value: new THREE.Vector3(0.36, 0.26, 0.155) },
  uEssaiBankWet: { value: new THREE.Vector3(0.14, 0.105, 0.072) },
  /** Unites dans l'eau : x, z, force, phase. */
  uEssaiWaders: { value: Array.from({ length: ESSAI_SILLAGES }, () => new THREE.Vector4()) },
  uEssaiWaderCount: { value: 0 },
  /** Sols : x berge, y litiere, z terre pietinee, w plaine minerale (0 / 1). */
  uEssaiSol: { value: new THREE.Vector4() },
  /** Procedes : x variation a plusieurs echelles, y sol nu au pied des objets, z roche de G84 (teinte des sommets), w vent. */
  uEssaiProc: { value: new THREE.Vector4() },
  /** Sol d'essai en aplat (0 : aucun ; sinon couche + 1). */
  uEssaiAplat: { value: 0 },
  /** Champ du SOL (render/essaiSols.ts EssaiCause, texture en tableau), lie a la place du champ de l'eau dans les
   *  materiaux du sol. */
  uEssaiCause: { value: ESSAI_CAUSE_VIDE as THREE.Texture },
  /** Couleur (lineaire) de la terre des chemins du rendu en cours (ambiance comprise) : la terre pietinee s'y accorde. */
  uEssaiDirt: { value: new THREE.Vector3(0.5, 0.36, 0.24) },
  /** SUITE : terre des chemins telle qu'elle est RENDUE (uEssaiDirt corrige par une mesure, render/board.ts) : les
   *  chemins de l'essai (bords vivants, usure) la posent sur l'herbe voisine. uEssaiDirt, lui, garde sa valeur de G84
   *  (ancrage valide, terre pietinee de G84). */
  uEssaiTerre: { value: new THREE.Vector3(0.5, 0.36, 0.24) },
  /** Horloge des rafales (secondes, rendu seulement). */
  uEssaiTime: { value: 0 },
  uEssaiSols: { value: null as THREE.Texture | null },
  // ---- Suite de G84.
  /** Coordonnees de cours des rivieres (render/waterField.ts WaterField.cours). */
  uEssaiCours: { value: ESSAI_COURS_VIDE as THREE.Texture },
  /** Grandes ondulations : x amplitude (0 : aucune, G84), y lignes de crete. */
  uEssaiOndes: { value: new THREE.Vector4() },
  /** x : ecume, remous, trainees et filets de lumiere animes (0 : formes de G84). */
  uEssaiEcume: { value: new THREE.Vector4() },
  /** x : echelle de profondeur (2,2 / cases jusqu'au bleu profond) ; y : berge reduite autour des petites pieces
   *  d'eau ; z : couche de l'eau montree seule (diagnostic, 0 : rendu normal). */
  uEssaiRegl: { value: new THREE.Vector4(1, 0, 0, 0) },
  /** Chemins : x terre tassee, y bords vivants, z usure liee aux lieux, w raccords corriges (la terre du chemin avance
   *  elle-meme : un seul contour). */
  uEssaiChemin: { value: new THREE.Vector4() },
  /** Raccords corriges, forme du bord vivant : x avancee maximale de la terre (cases), y frequence des lobes (par
   *  case), z petites encoches (cases), w largeur du fondu (cases). PROVISOIRE. */
  uEssaiBord: { value: new THREE.Vector4(0.27, 1.25, 0.07, 0.14) },
  /** Relief apparent : x roche placee, y sable, z prairie, w neige. */
  uEssaiRelief: { value: new THREE.Vector4() },
  /** Pose des matieres : x decalage du seuil de la roche (etendue), y poids de la roche (presence), z et w : les
   *  memes pour la neige. Valeurs de la suite : (0 ; 0,92 ; 0 ; 0,95). */
  uEssaiPose: { value: new THREE.Vector4(0, 0.92, 0, 0.95) },
  /** x : cause fine du relief (couche 3 du champ du sol) ; y : diagnostic (1 masque de la roche en gris, 2 masque de
   *  la neige, 3 cause lue) ; z : force des lignes de passage des chemins du jeu (CHEMIN_LIGNES) ; w : libre. */
  uEssaiPose2: { value: new THREE.Vector4() },
  /** x : couverture irreguliere des sols d'essai ; y : trace des limites de la bande G79 ; z : diagnostic des chemins
   *  (1 : terre du lieu posee sur l'herbe voisine ; 2 : masques des raccords en fausses couleurs) ; w : aplat pur. */
  uEssaiDivers: { value: new THREE.Vector4() },
  /** Passe « finition 4194 » : x vent leger dans l'herbe (0 / 1, render/essaiTouffes.ts) ; y, z, w : libres. */
  uEssaiHerbe: { value: new THREE.Vector4() },
  /** Passe « finition 4194 » : x neige sur les objets (0 / 1, render/essaiNeigeObjets.ts) ; y poids de la neige. */
  uEssaiNeigeObj: { value: new THREE.Vector4(0, 0.94, 0, 0) },
  /** Pied de la cascade dessine par l'eau (render/waterField.ts) : x, z (milieu de l'arete), dx, dz (sens de la chute). */
  uEssaiCasc: { value: new THREE.Vector4() },
  /** x : demi-largeur de la chute ; y : portee (cases, de l'arete au point de chute) ; z : actif (0 / 1). */
  uEssaiCasc2: { value: new THREE.Vector4() },
};

const ecouteurs = new Set<() => void>();
/** Appele apres chaque changement d'etat (maillages d'essai a montrer ou cacher : pierres du gue, piques...). */
export function surEssai(f: () => void): void {
  ecouteurs.add(f);
}

/** Recopie l'etat dans les uniformes et previent les ecouteurs. */
export function appliquerEssai(): void {
  const e = ESSAI_ETAT, u = essaiUniforms;
  u.uEssaiEau.value = e.eau;
  u.uEssaiGue.value = e.gue ? 1 : 0;
  const s = STYLES[e.eau === 2 ? 2 : 1];
  const k = REFLETS[e.reflets] ?? 1;
  u.uEssaiStyle.value.set(...s.style);
  // Reflets forts : formes plus larges (seuil plus bas) en plus d'etre plus claires.
  u.uEssaiShine.value.set(s.shine[0] - (e.reflets === 2 ? 0.05 : 0), s.shine[1], s.shine[2], s.shine[3] * k);
  u.uEssaiSky.value = s.sky * k;
  u.uEssaiShallow.value.set(...s.shallow);
  u.uEssaiMid.value.set(...s.mid);
  u.uEssaiDeep.value.set(...s.deep);
  u.uEssaiBank.value.z = e.sillage ? 1 : 0;
  u.uEssaiSol.value.set(e.berge ? 1 : 0, e.litiere ? 1 : 0, e.pietine ? 1 : 0, e.mineral ? 1 : 0);
  u.uEssaiProc.value.set(e.variation ? 1 : 0, e.ancrage ? 1 : 0, e.roche === 1 ? 1 : 0, e.vent ? 1 : 0);
  u.uEssaiAplat.value = e.aplat;
  const o = ONDES[e.ondes] ?? ONDES[0];
  // z : milieu des lacs (0 trains d'ondes, 1 clapotis) ; w : amplitude du clapotis.
  u.uEssaiOndes.value.set(o[0], o[1], e.lac, 0.85);
  // y : courant des rivieres dans un sens commun (passe « rivieres, relief et pieux »).
  u.uEssaiEcume.value.set(e.ecume ? 1 : 0, e.courant, 0, 0);
  u.uEssaiRegl.value.x = 2.2 / Math.max(0.5, e.profondeur);
  u.uEssaiRegl.value.y = e.petiteEau ? 1 : 0;
  u.uEssaiChemin.value.set(e.cheminTasse ? 1 : 0, e.cheminBords ? 1 : 0, e.cheminUsure ? 1 : 0, e.cheminRaccord ? 1 : 0);
  u.uEssaiBord.value.w = ESSAI_FONDUS[e.cheminFondu] ?? ESSAI_FONDUS[1];
  u.uEssaiRelief.value.set(e.roche === 2 ? 1 : 0, e.reliefSable ? 1 : 0, e.reliefPrairie ? 1 : 0, e.neige ? 1 : 0);
  u.uEssaiPose.value.set(POSE_ROCHE_ETENDUE[e.rocheEtendue] ?? 0, POSE_ROCHE_PRESENCE[e.rochePresence] ?? 0.92, POSE_NEIGE_ETENDUE[e.neigeEtendue] ?? 0, POSE_NEIGE_PRESENCE[e.neigePresence] ?? 0.95);
  u.uEssaiPose2.value.x = e.poseRelief;
  u.uEssaiPose2.value.z = CHEMIN_LIGNES[e.cheminLignes] ?? 1;
  u.uEssaiDivers.value.x = e.irregulier ? 1 : 0;
  u.uEssaiDivers.value.y = e.repere ? 1 : 0;
  u.uEssaiDivers.value.w = e.aplatPur ? 1 : 0;
  u.uEssaiHerbe.value.x = e.herbeVent;
  u.uEssaiNeigeObj.value.x = e.neigeObjets ? 1 : 0;
  for (const f of ecouteurs) f();
}

/** Remplace tout ou partie de l'etat (boutons du panneau, prereglages, parametre `?essai=`). `roche: true` (ancienne
 *  forme de G84) vaut le placement de G84. */
export function reglerEssai(etat: Partial<Record<EssaiCle, unknown>>): void {
  const e = { ...etat } as Record<string, unknown>;
  if (e['roche'] === true) e['roche'] = 1;
  else if (e['roche'] === false) e['roche'] = 0;
  Object.assign(ESSAI_ETAT, e);
  appliquerEssai();
}

/** Diagnostic : pose la terre du lieu sur toute l'herbe voisine des chemins (mesure de l'accord de couleur). */
export function essaiTerreDiagnostic(on: boolean): void {
  essaiUniforms.uEssaiDivers.value.z = on ? 1 : 0;
}

/** Diagnostic des chemins : 0 rendu normal ; 1 terre du lieu posee sur l'herbe voisine ; 2 masques des raccords en
 *  fausses couleurs (render/essaiSols.ts : origine de la terre, marge, debord, terre avancee). */
export function essaiCheminDiagnostic(mode: number): void {
  essaiUniforms.uEssaiDivers.value.z = mode;
}

/** Diagnostic de la pose des matieres : 0 rendu normal ; 1 masque de la roche en gris (blanc : matiere a plein poids) ;
 *  2 masque de la neige ; 3 cause lue dans la carte (blanc : cause forte). Voir render/essaiSols.ts. */
export function essaiPoseDiagnostic(mode: number): void {
  essaiUniforms.uEssaiPose2.value.y = mode;
}

/** Reglage de la forme du bord vivant (essais ; voir uEssaiBord). */
export function essaiBordReglage(avancee: number, frequence: number, encoches: number, fondu: number): void {
  essaiUniforms.uEssaiBord.value.set(avancee, frequence, encoches, fondu);
}

/** Diagnostic : montre une seule couche de l'eau d'essai (0 : rendu normal). Voir E2_MAP (render/waterField.ts). */
export function essaiCoucheEau(couche: number): void {
  essaiUniforms.uEssaiRegl.value.z = couche;
}

/** Etat initial donne par l'adresse : `?essai=1` ou `?essai` : temoin G83 ; `?essai=tout` : proposition (raccords
 *  corriges) ; `?essai=suite` : la suite telle qu'elle a ete testee sur 4192 ; `?essai=g84` : G84 avant retouches ; `?essai=eau,gue,berge` : ces procedes (eau = calme ; `eau2` = graphique ;
 *  `roche` = placement de G84, `roche2` = placee ; `ondes1`, `ondes2`, `feu1`, `feu2`, `aplat1` a `aplat6`). */
if (ESSAI_G84) {
  const v = PARAMS?.get('essai') ?? '';
  if (CHEMINS_DU_JEU) Object.assign(ESSAI_ETAT, ESSAI_REFERENCE);
  else if (v === 'finition') Object.assign(ESSAI_ETAT, ESSAI_FINITION);
  else if (v === 'monde') Object.assign(ESSAI_ETAT, ESSAI_MONDE);
  else if (v === 'raccords') Object.assign(ESSAI_ETAT, ESSAI_PROPOSE);
  else if (v === 'suite') Object.assign(ESSAI_ETAT, ESSAI_SUITE_TESTEE);
  else if (v === 'g84') Object.assign(ESSAI_ETAT, ESSAI_G84_TESTE);
  else {
    const etat = ESSAI_ETAT as Record<string, unknown>;
    for (const k of v.split(',')) {
      if (k === 'eau') ESSAI_ETAT.eau = 1;
      else if (k === 'eau2') ESSAI_ETAT.eau = 2;
      else if (k === 'roche') ESSAI_ETAT.roche = 1;
      else if (k === 'roche2') ESSAI_ETAT.roche = 2;
      else if (/^aplat[1-6]$/.test(k)) ESSAI_ETAT.aplat = Number(k.slice(5));
      else if (/^ondes[12]$/.test(k)) ESSAI_ETAT.ondes = Number(k.slice(5)) as 1 | 2;
      else if (/^feu[12]$/.test(k)) ESSAI_ETAT.feu = Number(k.slice(3)) as 1 | 2;
      else if (/^reflets[02]$/.test(k)) ESSAI_ETAT.reflets = Number(k.slice(7)) as 0 | 2;
      else if (k === 'sansbande') ESSAI_ETAT.bande = false;
      else if (k in ESSAI_ETAT && typeof etat[k] === 'boolean') etat[k] = true;
    }
  }
  appliquerEssai();
}
