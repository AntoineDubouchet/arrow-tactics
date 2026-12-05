import type { BuildingPlan, PlanRect } from '../config/buildingPlans';

/**
 * MODELES DE BATIMENTS D'ATELIER (2026-11-28, demande d'Antoine : « creer a terme tous les batiments d'Arrow
 * Tactics », premiere passe). Format de DONNEES d'un batiment construit avec nos propres pieces (rondins, pieux,
 * poutres, planches, pans de toit, pierres...), dans l'esprit de la palissade (render/palisade.ts). Module pur :
 * aucune dependance au rendu ; le constructeur de modele est render/buildingKit.ts, le meme pour le jeu et pour
 * l'atelier de batiments (src/buildingWorkshop). Les fichiers de modeles sont des JSON versionnes, servis depuis
 * `public/batiments/` (un fichier par batiment, liste dans `index.json`).
 *
 * REPERE d'un modele : origine au centre de l'emprise, au sol ; +Y vers le haut ; l'ENTREE regarde vers +Z (la
 * meme convention que les batiments du jeu : facade en +Z local). Unite : la case.
 *
 * PIECE : une forme simple, generee (aucun asset), definie par son type, sa matiere, la position de son centre, sa
 * rotation (degres, ordre XYZ) et sa taille (largeur X, hauteur Y, profondeur Z avant rotation). Axe naturel de
 * chaque type (voir PIECE_KINDS) : un rondin ou un pieu est DEBOUT (longueur en Y, diametre en X et Z) ; une poutre,
 * une planche et un demi-rondin (face plate vers +Y) sont COUCHES le long de X ; une contrefiche est en biais dans
 * sa boite (pied en bas a gauche, tete en haut a droite) ; un pan de toit (rangs, planches, bardeaux) est a plat
 * (largeur X, epaisseur Y, rampant Z, bas de pente vers +Z) et s'incline par sa rotation ; une toile pend (largeur
 * X, hauteur Y). Les irregularites d'une piece (ecorce, bouts de planches, eclats d'une pierre) sont tirees de sa
 * `graine` et de son nom : une autre graine donne une autre variante de la meme forme, a taille egale.
 *
 * NIVEAUX (1 a 10, preparation de la progression) : une piece apparait a son `niveau` et reste jusqu'au bout (ou
 * jusqu'a `jusqu`, inclus). `remplace` : a partir de son niveau, elle prend la place de la piece nommee. Un niveau
 * sans rien de nouveau montre donc l'apparence du dernier niveau defini (piecesAtLevel).
 *
 * ANCRES : `entree` (point du seuil et angle de sortie, 0 = vers +Z), `foyer` (Hotel de ville : place du feu de
 * camp dans le modele), `visee` (Baliste : pivot autour duquel tournent les pieces de la partie `tourelle`) et
 * `tir` (Baliste : point de depart du carreau, dans le repere de la tourelle, vers -Z). Batiment a cour (version 3,
 * forum de l'Hotel de ville) : `depot` (ou un Villageois depose sa recolte) et `recrues` (ou apparaissent les unites
 * produites, qui sortent ensuite par l'entree).
 *
 * COLLISIONS (version 3, facultatives) : rectangles au sol du repere du modele. Absentes : toute l'emprise du
 * batiment du jeu bloque, comme avant. Presentes : l'EMPRISE du modele devient l'emprise reelle de pose et seuls ces
 * rectangles arretent les corps, les trajets et les tirs (une cour ouverte reste praticable) ; resolution :
 * config/buildingPlans.ts.
 *
 * MODULE DE REMPART (`moduleRempart`, facultatif, 2026-11-29 : palissade et porte validees par Antoine) : le modele
 * habille une PIECE DE MUR du jeu (segment ou porte d'une ligne A -> B, data/walls.ts) au lieu d'un batiment pose.
 * Son axe X va de A vers B ; `longueurNominale` est la longueur pour laquelle il est dessine (le jeu l'adapte a la
 * longueur reelle de chaque piece, render/wallModels.ts) ; `exterieur` : face tournee hors du camp. `articulations`
 * (porte) : un battant par entree, pieces reconnues a leur prefixe d'identifiant, gond (`pivot`) et ouverture complete
 * (`rotationYDegrés`, autour de +Y) ; le reste forme le cadre fixe.
 */
export const BUILDING_MODEL_FORMAT = 'arrow-tactics-batiment';
/** Version ecrite a l'export. Version 2 (2026-11-28, reprise des modeles) : sept types de pieces de plus
 *  (demi-rondin, contrefiche, pans de planches et de bardeaux, trois pierres de calage). Un fichier de version 1 se
 *  lit tel quel (il n'emploie que les huit premiers types) et se reecrit en version 2. Version 3 (2026-11-28, forum de
 *  l'Hotel de ville) : matiere « Toile de faction » (couleur du proprietaire), collisions et ancres `depot` et
 *  `recrues` facultatives. Les fichiers de version 1 et 2 (toiles de couleur fixe comprises) se lisent tels quels et
 *  se reecrivent en version 3. */
export const BUILDING_MODEL_VERSION = 3;
export const BUILDING_LEVEL_MAX = 10;

/** Familles des pieces de depart de l'atelier (ordre d'affichage). */
export const PIECE_FAMILIES = { rond: 'Bois rond', taille: 'Bois taillé', couverture: 'Couverture', pierre: 'Pierre', divers: 'Divers' } as const;
export type PieceFamily = keyof typeof PIECE_FAMILIES;

/** Types de pieces : libelle, famille, matiere et taille de depart (cases) dans l'atelier, axe naturel (`aide`,
 *  affichee dans l'atelier). L'identifiant est celui du fichier JSON : ne jamais renommer un type existant. */
export const PIECE_KINDS = {
  rondin: { nom: 'Rondin', famille: 'rond', matiere: 'ecorce', aide: 'Tronc brut, debout (longueur en Y)', taille: [0.22, 1.6, 0.22] },
  pieu: { nom: 'Pieu taillé', famille: 'rond', matiere: 'ecorce', aide: 'Rondin à pointe taillée, debout', taille: [0.2, 1.4, 0.2] },
  'demi-rondin': { nom: 'Demi-rondin', famille: 'rond', matiere: 'ecorce', aide: 'Rondin fendu, couché le long de X, face plate vers le haut : seuil, banc, marche, plancher', taille: [1.2, 0.13, 0.28] },
  poutre: { nom: 'Poutre', famille: 'taille', matiere: 'bois', aide: 'Bois équarri, couché le long de X', taille: [1.8, 0.16, 0.16] },
  planche: { nom: 'Planche', famille: 'taille', matiere: 'bois', aide: 'Planche, couchée le long de X', taille: [1.4, 0.05, 0.28] },
  contrefiche: { nom: 'Contrefiche', famille: 'taille', matiere: 'bois', aide: 'Jambe de force en biais : pied en bas à gauche, coupé d’aplomb contre un poteau ; tête en haut à droite, coupée à plat sous une poutre (portée X, montée Y, section Z)', taille: [0.5, 0.5, 0.1] },
  toit: { nom: 'Pan de toiture (rangs)', famille: 'couverture', matiere: 'chaume', aide: 'Pan à plat, en rangs réguliers (largeur X, rampant Z, bas de pente vers +Z), à incliner', taille: [1.6, 0.1, 1.2] },
  'toit-planches': { nom: 'Pan de planches', famille: 'couverture', matiere: 'bois', aide: 'Planches couchées qui se chevauchent, aux bouts inégaux qui débordent sur les côtés (largeur X, rampant Z, bas de pente vers +Z)', taille: [1.6, 0.1, 1.2] },
  'toit-bardeaux': { nom: 'Pan de bardeaux', famille: 'couverture', matiere: 'bois', aide: 'Bardeaux irréguliers en rangs décalés, bas de rang déchiqueté (largeur X, rampant Z, bas de pente vers +Z)', taille: [1.6, 0.09, 1.2] },
  pierre: { nom: 'Pierre (bloc)', famille: 'pierre', matiere: 'pierre', aide: 'Moellon dégrossi', taille: [0.4, 0.3, 0.36] },
  'pierre-cale': { nom: 'Pierre de calage', famille: 'pierre', matiere: 'pierre', aide: 'Pierre en coin : épaisse d’un côté (−X), mince de l’autre, à glisser sous une sablière ou contre un pied de poteau', taille: [0.36, 0.17, 0.28] },
  'pierre-plate': { nom: 'Pierre plate', famille: 'pierre', matiere: 'pierre', aide: 'Dalle au contour irrégulier : assise d’un poteau, marche, seuil', taille: [0.52, 0.09, 0.42] },
  'pierre-ronde': { nom: 'Pierre ronde', famille: 'pierre', matiere: 'pierre', aide: 'Grosse pierre arrondie, base à plat, à caler au pied d’un poteau', taille: [0.34, 0.26, 0.32] },
  tonneau: { nom: 'Tonneau', famille: 'divers', matiere: 'bois', aide: 'Tonneau debout', taille: [0.5, 0.62, 0.5] },
  toile: { nom: 'Toile', famille: 'divers', matiere: 'toile', aide: 'Toile qui pend (largeur X, hauteur Y)', taille: [0.7, 0.9, 0.03] },
  // 2026-12-01 (demande d'Antoine) : la torche des portes de palissade, a vraie flamme animee, posee par le jeu a la
  // place de la piece (render/buildingKit.ts) ; sa matiere n'est pas lue. Aucune lumiere.
  torche: { nom: 'Torche (feu réel)', famille: 'divers', matiere: 'bois', aide: 'Torche à vraie flamme animée, celle des portes de palissade : manche debout, flamme en haut (+Y) ; centre de la pièce au milieu de la torche. Pas de lumière, la matière ne compte pas', taille: [0.14, 1.05, 0.14] },
  // 2026-12-05 (demande d'Antoine, fenetres de nuit) : INVISIBLE le jour, allumee la nuit (render/buildingKit.ts,
  // lueurs ; render/dayNight.ts) ; sa matiere n'est pas lue. Un modele qui en a une n'a plus d'allumage automatique.
  lueur: { nom: 'Lueur de fenêtre (nuit)', famille: 'divers', matiere: 'toile', aide: 'Invisible le jour, s’allume la nuit (ambre) : à poser dans une fenêtre, juste devant son fond (largeur X, hauteur Y, épaisseur Z). Dès qu’un modèle en a une, ses fenêtres ne s’allument plus toutes seules. La matière ne compte pas', taille: [0.3, 0.4, 0.02] },
} as const satisfies Record<string, { nom: string; famille: PieceFamily; matiere: PieceMatter; aide: string; taille: readonly [number, number, number] }>;
export type PieceKind = keyof typeof PIECE_KINDS;

/** Matieres : libelle affiche dans l'atelier (les teintes sont dans render/buildingKit.ts). */
export const PIECE_MATTERS = {
  ecorce: 'Écorce',
  bois: 'Bois brut',
  'bois-clair': 'Bois taillé clair',
  'bois-sombre': 'Bois sombre',
  'bois-gris': 'Bois vieilli (planches inégales)',
  chaume: 'Chaume',
  pierre: 'Pierre',
  toile: 'Toile sombre',
  'toile-rouge': 'Toile rouge',
  // Version 3 (2026-11-28) : sans couleur fixe, la toile prend la palette de la faction du proprietaire du batiment
  // en jeu ; dans l'atelier, la couleur d'apercu choisie (render/buildingKit.ts, factionClothPalette).
  'toile-faction': 'Toile de faction',
  fer: 'Fer',
  corde: 'Corde',
  // 2026-11-30 (champ de la Maison) : terre labouree et plants.
  terre: 'Terre',
  feuillage: 'Feuillage',
  // 2026-12-04 (demande d'Antoine) : six matieres de plus, teintes FIXES pour toutes les factions (render/buildingKit.ts).
  'or-vieilli': 'Or vieilli',
  'marbre-blanc': 'Marbre blanc',
  'enduit-chaux': 'Enduit à la chaux',
  'cuivre-patine': 'Cuivre patiné',
  'email-bleu-nuit': 'Émail bleu nuit',
  'verre-grenat': 'Verre grenat',
} as const satisfies Record<string, string>;
export type PieceMatter = keyof typeof PIECE_MATTERS;

export type Vec3 = [number, number, number];

export interface BuildingPiece {
  /** Identifiant unique dans le modele (reference de `remplace`). */
  id: string;
  type: PieceKind;
  matiere: PieceMatter;
  /** Centre de la boite de la piece (cases, repere du modele ; repere de la tourelle pour une piece de `partie: 'tourelle'`). */
  position: Vec3;
  /** Rotation (degres, ordre XYZ). */
  rotation: Vec3;
  /** Largeur X, hauteur Y, profondeur Z avant rotation (cases). */
  taille: Vec3;
  /** Niveau d'apparition (1 a BUILDING_LEVEL_MAX). */
  niveau: number;
  /** Dernier niveau ou la piece est presente (inclus). Absent : jusqu'au dernier. */
  jusqu?: number;
  /** Piece remplacee a partir de `niveau`. */
  remplace?: string;
  /** Partie mobile : `tourelle` tourne avec la visee (Baliste), autour de l'ancre `visee`. */
  partie?: 'tourelle';
  /** Graine des irregularites (ecorce, tailles de hache, bords). */
  graine?: number;
}

export interface BuildingAnchors {
  /** Seuil de l'entree et angle de sortie (degres, 0 = vers +Z). */
  entree: { x: number; z: number; angle: number };
  /** Hotel de ville : place du feu de camp. */
  foyer?: { x: number; y: number; z: number };
  /** Baliste : pivot de visee (lacet). `hauteurs` (2026-11-30, Baliste en dix niveaux) : hauteur du pivot a chaque
   *  niveau, du 1 au 10 (un niveau sans valeur prend `y`) ; l'engin monte avec sa plateforme (viseeAtLevel). */
  visee?: { x: number; y: number; z: number; hauteurs?: number[] };
  /** Baliste : depart du carreau, dans le repere de la tourelle (avant = -Z). */
  tir?: { x: number; y: number; z: number };
  /** Batiment a cour (version 3) : point de depot de la recolte, dans la cour. */
  depot?: { x: number; y: number; z: number };
  /** Batiment a cour (version 3) : apparition des unites produites, dans la cour ; elles sortent par l'entree. */
  recrues?: { x: number; y: number; z: number };
}

/** Battant articule d'un module de rempart (porte) : ses pieces, son gond et son ouverture. */
export interface RampartHinge {
  /** Noeud anime par le jeu (render/buildingView.ts : noms en `*_door_left` / `*_door_right`). */
  noeud: string;
  /** Prefixe des identifiants des pieces du battant ; les pieces sans prefixe de battant forment le cadre fixe. */
  prefixePieces: string;
  /** Gond (repere du modele) : le battant tourne autour de l'axe vertical qui y passe. */
  pivot: Vec3;
  /** Ouverture complete (degres, autour de +Y, sens de Three.js). JSON : `rotationYDegrés`. */
  rotationYDegres: number;
}

/** Module de rempart (voir l'en-tete) : axe X seulement. */
export interface RampartModule {
  /** Longueur de reference le long de X (cases) : 2 pour le segment de palissade, 2,4 pour sa porte. */
  longueurNominale: number;
  /** Face exterieure du rempart (cote oppose au camp). */
  exterieur: '+Z' | '-Z';
  /** Battants (porte) ; vide pour un segment. */
  articulations: RampartHinge[];
}

export interface BuildingModel {
  format: typeof BUILDING_MODEL_FORMAT;
  version: number;
  /** Identifiant du modele (nom du fichier sans extension). */
  id: string;
  nom: string;
  /** Batiment du jeu habille par ce modele (data/buildings.ts), '' pour un modele libre. */
  batiment: string;
  /** Emprise au sol (cases), centree sur l'origine. */
  emprise: { largeur: number; profondeur: number };
  ancres: BuildingAnchors;
  /** Version 3 : rectangles de collision au sol (centre, largeur X, profondeur Z ; repere du modele). Absent : toute
   *  l'emprise du batiment du jeu bloque, comme avant. */
  collisions?: PlanRect[];
  pieces: BuildingPiece[];
  /** Piece de mur (2026-11-29) : voir l'en-tete. Absent : batiment ordinaire. */
  moduleRempart?: RampartModule;
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const vec3 = (v: unknown, fallback: Vec3): Vec3 => (Array.isArray(v) && v.length === 3 ? [num(v[0], fallback[0]), num(v[1], fallback[1]), num(v[2], fallback[2])] : [...fallback]);
const clampLevel = (v: unknown, fallback = 1): number => Math.min(BUILDING_LEVEL_MAX, Math.max(1, Math.round(num(v, fallback))));

/** Modele vide (atelier : « Nouveau modele »). */
export function emptyBuildingModel(id = 'nouveau', nom = 'Nouveau bâtiment'): BuildingModel {
  return { format: BUILDING_MODEL_FORMAT, version: BUILDING_MODEL_VERSION, id, nom, batiment: '', emprise: { largeur: 2, profondeur: 2 }, ancres: { entree: { x: 0, z: 1, angle: 0 } }, pieces: [] };
}

/** Lit et valide un modele (objet deja decode). Leve une erreur lisible si le fichier n'en est pas un. Les valeurs
 *  manquantes prennent leur defaut ; une piece de type ou de matiere inconnus est refusee. */
export function parseBuildingModel(raw: unknown): BuildingModel {
  if (!raw || typeof raw !== 'object') throw new Error('Fichier illisible : un objet JSON est attendu.');
  const o = raw as Record<string, unknown>;
  if (o['format'] !== BUILDING_MODEL_FORMAT) throw new Error(`Ce fichier n’est pas un modèle de bâtiment (format « ${BUILDING_MODEL_FORMAT} » attendu).`);
  const version = num(o['version'], 0);
  if (version < 1 || version > BUILDING_MODEL_VERSION) throw new Error(`Version de modèle non prise en charge : ${String(o['version'])} (versions 1 à ${BUILDING_MODEL_VERSION} lues).`);
  const emprise = (o['emprise'] ?? {}) as Record<string, unknown>;
  const ancres = (o['ancres'] ?? {}) as Record<string, unknown>;
  const point = (v: unknown): { x: number; y: number; z: number } | undefined => {
    if (!v || typeof v !== 'object') return undefined;
    const p = v as Record<string, unknown>;
    return { x: num(p['x'], 0), y: num(p['y'], 0), z: num(p['z'], 0) };
  };
  const entree = (ancres['entree'] ?? {}) as Record<string, unknown>;
  const seen = new Set<string>();
  const pieces: BuildingPiece[] = [];
  for (const [i, value] of (Array.isArray(o['pieces']) ? o['pieces'] : []).entries()) {
    const p = (value ?? {}) as Record<string, unknown>;
    const type = p['type'] as PieceKind;
    const matiere = p['matiere'] as PieceMatter;
    if (!(type in PIECE_KINDS)) throw new Error(`Pièce ${i + 1} : type inconnu « ${String(p['type'])} ».`);
    if (!(matiere in PIECE_MATTERS)) throw new Error(`Pièce ${i + 1} : matière inconnue « ${String(p['matiere'])} ».`);
    let id = typeof p['id'] === 'string' && p['id'] ? p['id'] : `p${i + 1}`;
    while (seen.has(id)) id = `${id}b`;
    seen.add(id);
    // Plancher au millieme, la precision du format (2026-11-28, Auberge validee : une piece de 0,009 case etait lue a
    // 0,01) : toute taille ecrite est gardee telle quelle, une taille nulle reste exclue.
    const taille = vec3(p['taille'], [...PIECE_KINDS[type].taille] as Vec3).map((v) => Math.max(0.001, Math.abs(v))) as Vec3;
    const piece: BuildingPiece = { id, type, matiere, position: vec3(p['position'], [0, 0, 0]), rotation: vec3(p['rotation'], [0, 0, 0]), taille, niveau: clampLevel(p['niveau']) };
    if (p['jusqu'] !== undefined && p['jusqu'] !== null) piece.jusqu = clampLevel(p['jusqu'], BUILDING_LEVEL_MAX);
    if (typeof p['remplace'] === 'string' && p['remplace']) piece.remplace = p['remplace'];
    if (p['partie'] === 'tourelle') piece.partie = 'tourelle';
    if (p['graine'] !== undefined) piece.graine = Math.round(num(p['graine'], 0));
    pieces.push(piece);
  }
  const model: BuildingModel = {
    format: BUILDING_MODEL_FORMAT,
    version: BUILDING_MODEL_VERSION,
    id: typeof o['id'] === 'string' && o['id'] ? o['id'] : 'modele',
    nom: typeof o['nom'] === 'string' && o['nom'] ? o['nom'] : 'Bâtiment',
    batiment: typeof o['batiment'] === 'string' ? o['batiment'] : '',
    emprise: { largeur: Math.max(0.5, num(emprise['largeur'], 2)), profondeur: Math.max(0.5, num(emprise['profondeur'], 2)) },
    ancres: { entree: { x: num(entree['x'], 0), z: num(entree['z'], 1), angle: num(entree['angle'], 0) } },
    pieces,
  };
  const foyer = point(ancres['foyer']);
  if (foyer) model.ancres.foyer = foyer;
  const visee = point(ancres['visee']);
  if (visee) {
    const h = (ancres['visee'] as Record<string, unknown>)['hauteurs'];
    model.ancres.visee = Array.isArray(h) ? { ...visee, hauteurs: h.slice(0, BUILDING_LEVEL_MAX).map((v) => num(v, visee.y)) } : visee;
  }
  const tir = point(ancres['tir']);
  if (tir) model.ancres.tir = tir;
  const depot = point(ancres['depot']);
  if (depot) model.ancres.depot = depot;
  const recrues = point(ancres['recrues']);
  if (recrues) model.ancres.recrues = recrues;
  // Collisions (version 3) : rectangles valides seulement (taille strictement positive) ; aucun : champ absent.
  if (Array.isArray(o['collisions'])) {
    const rects: PlanRect[] = [];
    for (const value of o['collisions'] as unknown[]) {
      const r = (value ?? {}) as Record<string, unknown>;
      const largeur = Math.abs(num(r['largeur'], 0)), profondeur = Math.abs(num(r['profondeur'], 0));
      if (largeur > 0.01 && profondeur > 0.01) rects.push({ x: num(r['x'], 0), z: num(r['z'], 0), largeur, profondeur });
    }
    if (rects.length > 0) model.collisions = rects;
  }
  // Module de rempart (2026-11-29) : longueur nominale positive ; battants complets seulement (noeud et prefixe).
  const rempart = o['moduleRempart'];
  if (rempart && typeof rempart === 'object') {
    const r = rempart as Record<string, unknown>;
    const longueur = num(r['longueurNominale'], 0);
    if (longueur > 0.01) {
      const articulations: RampartHinge[] = [];
      for (const value of Array.isArray(r['articulations']) ? (r['articulations'] as unknown[]) : []) {
        const a = (value ?? {}) as Record<string, unknown>;
        const noeud = a['noeud'], prefixe = a['prefixePieces'];
        if (typeof noeud !== 'string' || !noeud || typeof prefixe !== 'string' || !prefixe) continue;
        articulations.push({ noeud, prefixePieces: prefixe, pivot: vec3(a['pivot'], [0, 0, 0]), rotationYDegres: num(a['rotationYDegrés'] ?? a['rotationYDegres'], 0) });
      }
      model.moduleRempart = { longueurNominale: longueur, exterieur: r['exterieur'] === '-Z' ? '-Z' : '+Z', articulations };
    }
  }
  return model;
}

/** Texte JSON d'un modele (valeurs arrondies au millieme, cles dans un ordre stable) : export de l'atelier. */
export function serializeBuildingModel(model: BuildingModel): string {
  const r3 = (v: Vec3): Vec3 => [round3(v[0]), round3(v[1]), round3(v[2])];
  const pt = (p: { x: number; y: number; z: number }) => ({ x: round3(p.x), y: round3(p.y), z: round3(p.z) });
  const out = {
    format: BUILDING_MODEL_FORMAT,
    version: BUILDING_MODEL_VERSION,
    id: model.id,
    nom: model.nom,
    batiment: model.batiment,
    emprise: { largeur: round3(model.emprise.largeur), profondeur: round3(model.emprise.profondeur) },
    ancres: {
      entree: { x: round3(model.ancres.entree.x), z: round3(model.ancres.entree.z), angle: round3(model.ancres.entree.angle) },
      ...(model.ancres.foyer ? { foyer: pt(model.ancres.foyer) } : {}),
      ...(model.ancres.visee ? { visee: { ...pt(model.ancres.visee), ...(model.ancres.visee.hauteurs ? { hauteurs: model.ancres.visee.hauteurs.map(round3) } : {}) } } : {}),
      ...(model.ancres.tir ? { tir: pt(model.ancres.tir) } : {}),
      ...(model.ancres.depot ? { depot: pt(model.ancres.depot) } : {}),
      ...(model.ancres.recrues ? { recrues: pt(model.ancres.recrues) } : {}),
    },
    ...(model.collisions?.length ? { collisions: model.collisions.map((r) => ({ x: round3(r.x), z: round3(r.z), largeur: round3(r.largeur), profondeur: round3(r.profondeur) })) } : {}),
    pieces: model.pieces.map((p) => ({
      id: p.id,
      type: p.type,
      matiere: p.matiere,
      position: r3(p.position),
      rotation: r3(p.rotation),
      taille: r3(p.taille),
      niveau: p.niveau,
      ...(p.jusqu !== undefined ? { jusqu: p.jusqu } : {}),
      ...(p.remplace ? { remplace: p.remplace } : {}),
      ...(p.partie ? { partie: p.partie } : {}),
      ...(p.graine !== undefined ? { graine: p.graine } : {}),
    })),
    // Module de rempart (2026-11-29) : apres les pieces, comme dans les fichiers d'Antoine.
    ...(model.moduleRempart
      ? {
          moduleRempart: {
            longueurNominale: round3(model.moduleRempart.longueurNominale),
            axe: 'X',
            exterieur: model.moduleRempart.exterieur,
            ...(model.moduleRempart.articulations.length
              ? { articulations: model.moduleRempart.articulations.map((a) => ({ noeud: a.noeud, prefixePieces: a.prefixePieces, pivot: r3(a.pivot), 'rotationYDegrés': round3(a.rotationYDegres) })) }
              : {}),
          },
        }
      : {}),
  };
  // Une piece par ligne : fichier lisible et comparable d'une version a l'autre.
  const head = JSON.stringify({ ...out, pieces: [] }, null, 2);
  const lines = out.pieces.map((p) => `    ${JSON.stringify(p)}`).join(',\n');
  return head.replace('"pieces": []', out.pieces.length ? `"pieces": [\n${lines}\n  ]` : '"pieces": []') + '\n';
}

/** Pieces presentes au niveau `level` : apparues (niveau <= level <= jusqu), moins celles qu'une piece presente
 *  remplace. L'apparence d'un niveau se prolonge donc jusqu'a la prochaine evolution definie. */
export function piecesAtLevel(model: BuildingModel, level: number): BuildingPiece[] {
  const L = Math.min(BUILDING_LEVEL_MAX, Math.max(1, Math.round(level)));
  const present = model.pieces.filter((p) => p.niveau <= L && (p.jusqu === undefined || L <= p.jusqu));
  const replaced = new Set<string>();
  for (const p of present) if (p.remplace) replaced.add(p.remplace);
  return present.filter((p) => !replaced.has(p.id));
}

/** Pivot de visee (Baliste) au niveau `level` : sa hauteur suit `visee.hauteurs` quand elles sont donnees. */
export function viseeAtLevel(model: BuildingModel, level: number): { x: number; y: number; z: number } | undefined {
  const v = model.ancres.visee;
  if (!v) return undefined;
  const L = Math.min(BUILDING_LEVEL_MAX, Math.max(1, Math.round(level)));
  return { x: v.x, y: v.hauteurs?.[L - 1] ?? v.y, z: v.z };
}

/** Niveaux ou l'apparence du modele change (toujours 1 en tete) : reperes de l'atelier. */
export function definedLevels(model: BuildingModel): number[] {
  const levels = new Set<number>([1]);
  for (const p of model.pieces) {
    levels.add(p.niveau);
    if (p.jusqu !== undefined && p.jusqu < BUILDING_LEVEL_MAX) levels.add(p.jusqu + 1);
  }
  return [...levels].sort((a, b) => a - b);
}

/** Identifiant libre pour une nouvelle piece du modele. */
export function nextPieceId(model: BuildingModel): string {
  const used = new Set(model.pieces.map((p) => p.id));
  for (let n = model.pieces.length + 1; ; n++) if (!used.has(`p${n}`)) return `p${n}`;
}

/** Plan au sol (config/buildingPlans.ts) d'un modele a collisions, ou null sans collisions : emprise du modele, ancre
 *  d'entree, ancres de depot et de recrues (a defaut : une case derriere le seuil, dans le batiment), rectangles de
 *  collision. Repere du modele. */
export function buildingPlanOf(model: BuildingModel): BuildingPlan | null {
  if (!model.collisions?.length) return null;
  const e = model.ancres.entree;
  const a = (e.angle * Math.PI) / 180;
  const inside = { x: round3(e.x - Math.sin(a)), z: round3(e.z - Math.cos(a)) };
  const at = (p: { x: number; z: number } | undefined) => (p ? { x: p.x, z: p.z } : { ...inside });
  return {
    largeur: model.emprise.largeur,
    profondeur: model.emprise.profondeur,
    entree: { x: e.x, z: e.z, angle: e.angle },
    murs: model.collisions.map((r) => ({ ...r })),
    depot: at(model.ancres.depot),
    recrues: at(model.ancres.recrues),
  };
}
