import { CAMERA, type ObstacleDef } from './constants';
import { BERRY_BUSH_PROP_MODEL } from './resourceNodes';
import type { MapDef, WallLineDef } from './mapDef';
import type { BuildingPlan, BuildingPlans } from './buildingPlans';

/**
 * Camp de depart du joueur (2026-11-04, demande d'Antoine) : la partie
 * commence dans un petit camp PRECONSTRUIT organise autour du Depart Survie
 * (son centre, ou se trouve l'Hotel de ville depuis G50). La carte ne decrit
 * que le Depart (MapDef.ballista) et le preset (MapDef.startingBase) ;
 * batiments, Baliste, enceinte, porte et unites de depart sont DERIVES ici,
 * par la meme fonction pour le generateur (zone
 * reservee), l'editeur (apercu, validation), la vraie run et « Tester le
 * scénario » — meme philosophie que les camps neutres (data/campLayout.ts).
 * Dans config/ (et non data/) : le generateur (config/maps) en a besoin ;
 * identifiants de batiments et d'unites en chaines, sans import de data/.
 *
 * NOYAU COMPACT (2026-11-06, G50, decision d'Antoine) : l'Hotel de ville au centre
 * exact, et tout pres de lui, sans se toucher, la Baliste, l'Auberge et les deux
 * Maisons, en petit village un peu irregulier. La Baliste reste le depot universel
 * et sa destruction la condition de defaite (decision ouverte : DESIGN_DECISIONS).
 *
 * Repere LOCAL d'un preset : origine au centre du camp, cour vers +z.
 * `rotation` (quarts de tour) tourne tout le camp ; le generateur et l'editeur
 * choisissent la rotation qui tourne la cour vers le cote le plus degage
 * (startingBaseRotationFor). Valeurs PROVISOIRES.
 *
 * Enceinte ARRONDIE (addendum du 2026-11-04) : un polygone regulier de
 * `sides` cotes inscrit dans le cercle de rayon `radius` (cases), centre sur
 * le centre du camp, lu comme un enclos rond. QUATRE PORTES (2026-11-06, G48, decision
 * d'Antoine) : les cotes centres sur +z, +x, -z et -x portent chacun une porte
 * de Palissade V2 (ligne dediee de `gateLength` cases, posee ouverte, le joueur
 * les ferme une par une), flanquee de deux bouts de mur. `sides` multiple de
 * 4 : un quart de tour ramene le polygone et ses portes sur eux-memes. Zone
 * reservee = disque de `radius` + STARTING_BASE_MARGIN, identique pour toute
 * rotation.
 *
 * Batiments a position flottante (G48) : la cour libre est la couronne entre le
 * noyau et l'enceinte. Gisements et arbres restent sur la grille (ce sont des
 * sources de carte, cases entieres).
 *
 * BAIES GARANTIES (2026-11-22, G64, demande d'Antoine) : un groupe de buissons de baies dans l'enceinte
 * (`berries`), derive et ajoute comme le bosquet ci-dessous (memes regles de place).
 *
 * GISEMENTS ET BOSQUET GARANTIS (2026-11-05, decision d'Antoine) : le preset
 * place dans l'enceinte au moins un gisement de pierre, un gisement d'or
 * (`deposits`) et un bosquet d'au moins six arbres groupes (`trees`), vers
 * la peripherie interieure, hors batiments, Baliste, portes, places
 * d'apparition et axes des portes, a plus d'une case de l'enceinte (aucun
 * passage d'une case, KI-65), en laissant la cour libre pour construire. Ce
 * sont des sources ORDINAIRES (obstacles `rock` 2 x 2, pierre ou `ore:
 * 'gold'` ; `tree` 1 x 1) : memes quantites (data/resources.ts), meme cargo,
 * meme epuisement et memes gravats que celles de la carte. Derives du preset
 * comme le reste (une seule source de verite) : ajoutes a la carte a sa
 * consommation (expandStartingBase : run, « Tester le scénario »), jamais
 * ecrits dans une MapDef ni sauvegardes ; l'editeur les montre dans son
 * apercu et les deplace avec le Depart.
 */
export interface StartingBasePreset {
  id: string;
  name: string;
  /** Batiments TERMINES (data/buildings.ts) : centre relatif, direction de
   *  la facade (vers la cour) et variante visuelle (Maison A / B). `faceCamera` :
   *  facade vers la camera initiale, quelle que soit la rotation du camp
   *  (startingBaseFaceCameraRotationY) ; `faceX` / `faceZ` sont alors ignores. */
  buildings: readonly { buildingId: string; dx: number; dz: number; faceX: number; faceZ: number; modelVariant?: number; faceCamera?: boolean; worldFixed?: boolean }[];
  /** Baliste principale, relative au centre (decalage entier : elle reste centree
   *  sur une case, comme le Depart). `worldFixed` (essai, place du village) : position fixe dans le monde. */
  ballista: { dx: number; dz: number; worldFixed?: boolean };
  /** ESSAI (place du village, passe « finition 4194 ») : feu de camp, position FIXE dans le monde relative au centre,
   *  et agrandissement du foyer. Absent : le feu se place devant l'Hotel de ville (render/warmLights.ts). */
  campfire?: { dx: number; dz: number; scale: number };
  /** Enceinte polygonale (voir en-tete) : type de mur V2 (data/walls.ts). */
  enclosure: { type: string; sides: number; radius: number; gateLength: number };
  /** Unites de depart en plus du Heros (data/units.ts), relatives. `worldFixed` (essai `grand-camp`) : position
   *  FIXE dans le monde, que la rotation du camp ne tourne pas (comme l'orientation `faceCamera`). */
  units: readonly { unitId: string; dx: number; dz: number; worldFixed?: boolean }[];
  /** Apparition du Heros, relative. */
  hero: { dx: number; dz: number; worldFixed?: boolean };
  /** Gisements garantis dans l'enceinte : centre relatif de l'emprise 2 x 2
   *  (demi-cases impaires : l'emprise tombe sur des cases entieres). */
  deposits: readonly { resource: 'stone' | 'gold'; dx: number; dz: number }[];
  /** Bosquet garanti : centres relatifs d'arbres 1 x 1 (entiers depuis le centre,
   *  lui-meme centre sur une case), au moins six, groupes. */
  trees: readonly { dx: number; dz: number }[];
  /** Buissons de baies garantis (2026-11-22, G64) : centres relatifs de buissons 1 x 1 (entiers, comme le
   *  bosquet), un groupe dans l'enceinte. */
  berries: readonly { dx: number; dz: number }[];
  /** Ressource proche garantie HORS de l'enceinte (generateur) : un gisement
   *  d'or a `distance` cases du centre, visible au depart. */
  nearbyGold: { distance: number };
}

/** Marge (cases) autour de l'enceinte reservee au camp de depart : ni camp,
 *  ni gisement, ni arbre, ni eau, ni relief (generateur, editeur). */
export const STARTING_BASE_MARGIN = 2;

export const STARTING_BASE_PRESETS: Readonly<Record<string, StartingBasePreset>> = {
  /** Camp de depart (2026-11-05, G46 : nettement agrandi, rayon 10,5 -> 15 ;
   *  G48 : 4 portes ; G50 : noyau compact) : Hotel de ville au centre, Baliste au
   *  nord-ouest, Maisons au sud-ouest et au nord-est, Auberge au sud-est (G79 : a
   *  deux ou trois cases de lui), hors des axes des portes ; le Heros et deux
   *  Villageois au sud ; enceinte de Palissade V2 en dodecagone de rayon 15
   *  (apotheme 14,5, diametre 30, environ 650 cases dedans), une porte ouverte de
   *  2,4 cases au milieu des cotes nord, est, sud et ouest. Toute la couronne autour
   *  du noyau reste libre pour construire. Positions PROVISOIRES. */
  'basic-camp': {
    id: 'basic-camp',
    name: 'Petit camp',
    buildings: [
      { buildingId: 'townhall', dx: 0, dz: 0, faceX: 0, faceZ: 1, faceCamera: true },
      { buildingId: 'house', dx: -5, dz: 4, faceX: 1, faceZ: 0, modelVariant: 0 },
      { buildingId: 'house', dx: 5, dz: -4, faceX: 0, faceZ: 1, modelVariant: 1 },
      // Auberge (2026-11-24, G79, demande d'Antoine) : agrandie x 1,5 (emprise 3 x 3), elle cachait le feu de camp
      // vu de la camera de depart (avant agrandissement, deja la base du feu et environ la moitie de la flamme).
      // Decalee de (4, 5) a (6, 5) :
      // plus petit decalage vers la palissade qui degage la flamme ANIMEE avec une marge visible (18 px en
      // 1920 x 1080 ; a +1,5 case, le toit touche encore la flamme). Environ 4,7 cases jusqu'a la palissade.
      { buildingId: 'tavern', dx: 6, dz: 5, faceX: 0, faceZ: 1 },
    ],
    // Nord-ouest : a peu pres aussi loin du bosquet, de la pierre et de l'or qu'au
    // centre (depot universel : ni gain ni perte caches, ecarts mesures dans
    // DESIGN_DECISIONS). Noyau en tourniquet, decalages ENTIERS : deux cases entre
    // l'Hotel de ville et chaque voisin sur l'axe qui les separe, avec un centre de
    // case au milieu, pour que le Heros y passe et qu'A* y voie le meme passage,
    // dans les quatre rotations (un couloir plus etroit fait hesiter la navigation).
    ballista: { dx: -4, dz: -5 },
    enclosure: { type: 'palisade', sides: 12, radius: 15, gateLength: 2.4 },
    units: [
      { unitId: 'villageois', dx: -1.6, dz: 4.8 },
      { unitId: 'villageois', dx: 1.6, dz: 4.8 },
    ],
    hero: { dx: 0, dz: 3.4 },
    // Pierre a l'est-nord-est, or au sud-ouest : entre les axes des portes,
    // a l'ecart des places d'apparition, vers la peripherie interieure (coins a
    // ~12,7 cases du centre, ~2 cases libres devant l'enceinte). PROVISOIRE.
    deposits: [
      { resource: 'stone', dx: 9.5, dz: -6.5 },
      { resource: 'gold', dx: -7.5, dz: 8.5 },
    ],
    // Bosquet de 7 arbres au nord-nord-est, a l'ecart de l'axe de la porte nord
    // (2,5 cases) : amas compact de deux rangs, sans case libre enclavee ni
    // passage d'une case contre l'enceinte (KI-65). PROVISOIRE.
    trees: [
      { dx: 3, dz: -10 }, { dx: 4, dz: -10 }, { dx: 5, dz: -10 }, { dx: 6, dz: -10 },
      { dx: 3, dz: -9 }, { dx: 4, dz: -9 }, { dx: 5, dz: -9 },
    ],
    // Baies garanties (2026-11-22, G64, PROVISOIRE) : six buissons groupes a l'ouest-nord-ouest, derriere la
    // Baliste (deux cases libres entre elle et le groupe), hors des axes des portes nord et ouest (le buisson le
    // plus proche de l'axe ouest a son bord a 3,5 cases), coins a moins de 11,9 cases du centre (plus de deux
    // cases libres devant l'enceinte : aucun passage d'une case, KI-65), loin des places d'apparition et de la
    // cour. Pres de l'Hotel de ville (depot de la nourriture) : ~9 cases de trajet. Amas en escalier de deux
    // rangs : chaque buisson a au moins un cote libre (aucun buisson enferme par les autres, chacun a un poste
    // de travail des le depart).
    berries: [
      { dx: -9, dz: -4 }, { dx: -10, dz: -4 },
      { dx: -8, dz: -5 }, { dx: -9, dz: -5 },
      { dx: -8, dz: -6 }, { dx: -9, dz: -6 },
    ],
    // Or proche garanti (2026-11-05, G46 : au moins deux gisements d'or
    // visibles au depart, celui de l'enceinte et un second dehors) : centre
    // a cette distance du centre, hors murs (>= rayon + 2), jamais devant
    // une porte (G48), dans la vision initiale de l'Hotel de ville
    // (data/vision.ts VISION_RADIUS.townhall 21 > 18,5 + 1,5). Pose par le
    // generateur (config/maps/proceduralSurvival.ts) ; une carte dessinee
    // sans or visible dehors recoit un avertissement de l'editeur.
    nearbyGold: { distance: 18.5 },
  },
  /**
   * ESSAI (recherche, passe « camp » du 2026-11-26, demande d'Antoine ; option de monde `camp`, config/essaiMonde.ts) :
   * CAMP AGRANDI ET RECOMPOSE. Rayon 15 -> 21 (+40 %), enceinte a seize cotes (meme allure ronde a ce rayon : douze
   * cotes y feraient des pans de onze cases), quatre portes de 2,4 cases sur les axes. Environ 1 330 cases dedans
   * (650 avant).
   *  - Le FEU DE CAMP est au centre exact de l'enceinte. Il reste devant l'Hotel de ville, a la meme distance
   *    (render/warmLights.ts, CAMPFIRE_LOCAL) : c'est donc l'Hotel de ville qui se decentre, de 3,1 cases. Son
   *    orientation est fixe dans le monde (faceCamera) : sa POSITION l'est aussi (`worldFixed`), ainsi que les places
   *    d'apparition du Heros et des Villageois, devant le feu, cote camera. Le feu est ainsi visible du cadrage de
   *    depart pour toute rotation du camp ; aucun autre batiment a moins de 9 cases du centre.
   *  - QUARTIER DES MAISONS a l'ouest-sud-ouest : deux Maisons de part et d'autre d'une ruelle, entrees en vis-a-vis
   *    decale ; trois emplacements libres dans le meme quartier ((-10 ; 9,5), (-14,5 ; 4,5), (-10 ; 14)).
   *  - ZONES LIBRES : tout le quart nord-est (entre les chemins des portes nord et est) pour une Caserne et un Camp
   *    d'archerie, et la couronne entre le noyau et l'enceinte.
   *  - Ressources garanties repoussees vers la peripherie interieure, hors des axes des portes.
   * Positions PROVISOIRES. Passe « finition 4194 » : garde tel quel sous `grand-camp-4194` (mot de monde `camp4194`).
   */
  'grand-camp-4194': {
    id: 'grand-camp-4194',
    name: 'Grand camp du build 4194 (essai)',
    buildings: [
      { buildingId: 'townhall', dx: -2.687, dz: -1.556, faceX: 0, faceZ: 1, faceCamera: true, worldFixed: true },
      { buildingId: 'house', dx: -10, dz: 5, faceX: -1, faceZ: 0, modelVariant: 0 },
      { buildingId: 'house', dx: -14.5, dz: 9, faceX: 1, faceZ: 0, modelVariant: 1 },
      { buildingId: 'tavern', dx: 9, dz: 8, faceX: 0, faceZ: 1 },
    ],
    ballista: { dx: -6, dz: -8 },
    enclosure: { type: 'palisade', sides: 16, radius: 21, gateLength: 2.4 },
    units: [
      { unitId: 'villageois', dx: -1.2, dz: 5.2, worldFixed: true },
      { unitId: 'villageois', dx: 2.6, dz: 4.6, worldFixed: true },
    ],
    hero: { dx: 0.7, dz: 3.8, worldFixed: true },
    deposits: [
      { resource: 'stone', dx: 13.5, dz: -9.5 },
      { resource: 'gold', dx: 5.5, dz: 15.5 },
    ],
    trees: [
      { dx: 4, dz: -16 }, { dx: 5, dz: -16 }, { dx: 6, dz: -16 }, { dx: 7, dz: -16 },
      { dx: 4, dz: -15 }, { dx: 5, dz: -15 }, { dx: 6, dz: -15 },
    ],
    berries: [
      { dx: -13, dz: -6 }, { dx: -14, dz: -6 },
      { dx: -12, dz: -7 }, { dx: -13, dz: -7 },
      { dx: -12, dz: -8 }, { dx: -13, dz: -8 },
    ],
    nearbyGold: { distance: 24.5 },
  },
  /**
   * ESSAI (recherche, passe « finition 4194 » du 2026-11-26, demande d'Antoine : « garde le feu au centre et degage une
   * petite place autour de lui ; agrandis legerement le foyer ; recule un peu l'Hotel de ville vers le nord-ouest,
   * facade et entree tournees vers le feu, avec un vrai espace de circulation entre le perron et le foyer ; raccorde les
   * chemins a la place ») : PLACE DU VILLAGE. Meme enceinte que le grand camp de 4194 (rayon 21, seize cotes).
   *  - Le FEU est au centre exact, FIXE dans le monde (`campfire`), foyer agrandi de 45 % (30 % ne se lisait pas
   *    assez au zoom habituel).
   *  - L'HOTEL DE VILLE est au nord-ouest du feu (cote haut gauche de l'ecran a la camera de depart), fixe dans le monde,
   *    son orientation reste celle de la camera (biais de 27 degres, decision d'Antoine) : elle fait aussi face au feu,
   *    qui est sur l'axe de sa porte (x local -0,47, milieu des marches) a 6,8 cases de son centre. Entre le perron
   *    (bord a 2,5 cases) et le foyer (rayon 0,65 environ) : 3,6 cases de place libre.
   *  - La BALISTE est fixe dans le monde au nord-nord-est de la place (hors du couloir de la porte nord).
   *  - Le reste tourne avec le camp (cour vers le cote le plus degage) et s'eloigne du noyau fixe : Maisons en
   *    (-11 ; 8) et (-15 ; 9,5) (meme ruelle de deux cases, vis-a-vis decale ; en rotation 1, la premiere ne se cache
   *    plus derriere l'Hotel de ville a la camera de depart), Auberge en (11 ; 9). Verifie pour les quatre rotations
   *    (aucun recouvrement, deux cases au moins entre le noyau fixe et un element tournant).
   *  - La place (terre battue ronde autour du feu, rayon 3,6) et le parvis de l'Hotel de ville se rejoignent ; les
   *    chemins des portes y aboutissent (data/villagePaths.ts).
   * Le feu reste un decor sans collision (comme au build 4194). Positions PROVISOIRES.
   */
  'grand-camp': {
    id: 'grand-camp',
    name: 'Place du village (essai)',
    buildings: [
      { buildingId: 'townhall', dx: -4.476, dz: -5.141, faceX: 0, faceZ: 1, faceCamera: true, worldFixed: true },
      // Champ de la Maison (2026-11-30) : les deux Maisons rapprochees du centre de 2 cases (-11 et -15 avant), meme
      // orientation et meme ecart entre leurs facades, pour que le champ de la seconde, derriere elle, quitte la palissade.
      { buildingId: 'house', dx: -9, dz: 8, faceX: -1, faceZ: 0, modelVariant: 0 },
      { buildingId: 'house', dx: -13, dz: 9.5, faceX: 1, faceZ: 0, modelVariant: 1 },
      { buildingId: 'tavern', dx: 11, dz: 9, faceX: 0, faceZ: 1 },
    ],
    ballista: { dx: 3, dz: -9, worldFixed: true },
    campfire: { dx: 0, dz: 0, scale: 1.45 },
    enclosure: { type: 'palisade', sides: 16, radius: 21, gateLength: 2.4 },
    units: [
      { unitId: 'villageois', dx: -1.2, dz: 5.2, worldFixed: true },
      { unitId: 'villageois', dx: 2.6, dz: 4.6, worldFixed: true },
    ],
    hero: { dx: 0.7, dz: 3.8, worldFixed: true },
    deposits: [
      { resource: 'stone', dx: 13.5, dz: -9.5 },
      { resource: 'gold', dx: 5.5, dz: 15.5 },
    ],
    trees: [
      { dx: 4, dz: -16 }, { dx: 5, dz: -16 }, { dx: 6, dz: -16 }, { dx: 7, dz: -16 },
      { dx: 4, dz: -15 }, { dx: 5, dz: -15 }, { dx: 6, dz: -15 },
    ],
    berries: [
      { dx: -13, dz: -6 }, { dx: -14, dz: -6 },
      { dx: -12, dz: -7 }, { dx: -13, dz: -7 },
      { dx: -12, dz: -8 }, { dx: -13, dz: -8 },
    ],
    nearbyGold: { distance: 24.5 },
  },
  /**
   * APERCU (2026-11-28, demande d'Antoine : batiments d'atelier, « l'Hotel de ville doit naitre autour du feu » ; mot de
   * monde `village`, pris avec `batiments=atelier`) : VILLAGE AUTOUR DU FOYER. Meme enceinte, memes portes et memes
   * ressources que la place du village (`grand-camp`). Seul change le centre :
   *  - l'HOTEL DE VILLE est pose SUR le foyer, au centre exact de l'enceinte (emprise 4 x 4, meme orientation vers la
   *    camera, biais de 27 degres compris) : la place ronde de terre battue l'entoure, les chemins des quatre portes y
   *    aboutissent toujours (data/villagePaths.ts) ; son modele d'atelier est une structure ouverte qui encadre le feu ;
   *  - le FEU reste au centre, fixe dans le monde ; en jeu il se place sur l'ancre `foyer` du modele de l'Hotel de
   *    ville (render/warmLights.ts) ;
   *  - Heros et Villageois apparaissent devant l'entree, cote camera, hors de l'emprise (au moins 1,2 case).
   * Baliste, Maisons, Auberge, gisements, bosquet et baies : ceux de `grand-camp`, aux memes places. Positions
   * PROVISOIRES.
   */
  village: {
    id: 'village',
    name: 'Village autour du foyer (aperçu)',
    buildings: [
      { buildingId: 'townhall', dx: 0, dz: 0, faceX: 0, faceZ: 1, faceCamera: true, worldFixed: true },
      // Champ de la Maison (2026-11-30) : les deux Maisons rapprochees du centre de 2 cases (-11 et -15 avant), meme
      // orientation et meme ecart entre leurs facades, pour que le champ de la seconde, derriere elle, quitte la palissade.
      { buildingId: 'house', dx: -9, dz: 8, faceX: -1, faceZ: 0, modelVariant: 0 },
      { buildingId: 'house', dx: -13, dz: 9.5, faceX: 1, faceZ: 0, modelVariant: 1 },
      { buildingId: 'tavern', dx: 11, dz: 9, faceX: 0, faceZ: 1 },
    ],
    ballista: { dx: 3, dz: -9, worldFixed: true },
    campfire: { dx: 0, dz: 0, scale: 1.45 },
    enclosure: { type: 'palisade', sides: 16, radius: 21, gateLength: 2.4 },
    // Cinq Villageois au depart (2026-12-05, demande d'Antoine : « fais demarrer le joueur avec 5 villageois » ; deux
    // avant) : les trois nouveaux au sud du foyer, a cote des deux premiers.
    units: [
      { unitId: 'villageois', dx: -1.6, dz: 5.4, worldFixed: true },
      { unitId: 'villageois', dx: 3.2, dz: 4.8, worldFixed: true },
      { unitId: 'villageois', dx: -3.4, dz: 6.6, worldFixed: true },
      { unitId: 'villageois', dx: 0.6, dz: 6.8, worldFixed: true },
      { unitId: 'villageois', dx: 4.8, dz: 6.4, worldFixed: true },
    ],
    hero: { dx: 1.2, dz: 4.6, worldFixed: true },
    deposits: [
      { resource: 'stone', dx: 13.5, dz: -9.5 },
      { resource: 'gold', dx: 5.5, dz: 15.5 },
    ],
    // Trois arbres espaces (2026-12-05, demande d'Antoine : « reduire le nombre d'arbres dans la base du joueur a 3, ils
    // se rentrent trop dedans » ; avec les grands chenes, sept cimes de cinq cases se confondaient) : 4 a 6,7 cases entre
    // deux, a l'ecart de l'axe de la porte nord, a plus de deux cases du trace de l'enceinte. Sept avant.
    trees: [
      { dx: 2, dz: -17 }, { dx: 6, dz: -17 }, { dx: 9, dz: -14 },
    ],
    berries: [
      { dx: -13, dz: -6 }, { dx: -14, dz: -6 },
      { dx: -12, dz: -7 }, { dx: -13, dz: -7 },
      { dx: -12, dz: -8 }, { dx: -13, dz: -8 },
    ],
    nearbyGold: { distance: 24.5 },
  },
};

/** Rayon de l'enceinte du camp de reference (`basic-camp`) : les rayons du monde lies au camp (zone degagee, anneau
 *  des vagues, eau, relief, camps neutres, vision initiale) sont definis pour lui. */
export const STARTING_BASE_REFERENCE_RADIUS = 15;

/** Croissance (cases) du rayon de l'enceinte du preset par rapport au camp de reference : tout ce qui entoure le camp
 *  recule d'autant. 0 pour `basic-camp`. */
export function startingBaseGrow(presetId: string | undefined): number {
  const preset = presetId ? STARTING_BASE_PRESETS[presetId] : undefined;
  return preset ? Math.max(0, preset.enclosure.radius - STARTING_BASE_REFERENCE_RADIUS) : 0;
}

/** Preset d'une carte de Survie sans `startingBase` explicite. */
export const DEFAULT_STARTING_BASE_PRESET = 'basic-camp';

export function getStartingBasePreset(id: string): StartingBasePreset {
  const preset = STARTING_BASE_PRESETS[id];
  if (!preset) throw new Error(`Camp de depart inconnu : ${id}`);
  return preset;
}

/** Rectangle (monde) : boite englobante de l'enceinte. */
export interface StartingBaseRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Disque (monde) : zone reservee au camp de depart. */
export interface StartingBaseDisc {
  x: number;
  z: number;
  radius: number;
}

/** Camp de depart derive, en coordonnees monde. */
export interface StartingBaseLayout {
  preset: string;
  rotation: number;
  origin: { x: number; z: number };
  /** `plan` (2026-11-28, G85) : plan au sol d'un batiment a cour (MapDef.startingBase.plans, repere du batiment). */
  buildings: { buildingId: string; x: number; z: number; rotationY: number; modelVariant?: number; faceCamera?: boolean; plan?: BuildingPlan }[];
  /** Baliste principale (mapDef.ts, resolveBallistaOrigin). */
  ballista: { x: number; z: number };
  /** ESSAI (place du village) : feu de camp (monde) et agrandissement du foyer ; absent : devant l'Hotel de ville. */
  campfire?: { x: number; z: number; scale: number };
  walls: WallLineDef[];
  units: { unitId: string; x: number; z: number }[];
  hero: { x: number; z: number };
  /** Gisements garantis (centre monde de l'emprise 2 x 2). */
  deposits: { resource: 'stone' | 'gold'; x: number; z: number }[];
  /** Arbres du bosquet garanti (centre monde, case entiere). */
  trees: { x: number; z: number }[];
  /** Buissons de baies garantis (centre monde, case entiere ; G64). */
  berries: { x: number; z: number }[];
  /** Boite englobante de l'enceinte (sans marge). */
  bounds: StartingBaseRect;
  /** Zone reservee : enceinte + STARTING_BASE_MARGIN. */
  reserved: StartingBaseDisc;
}

/** Quart de tour `r` (0..3) d'un vecteur du repere local. */
function rotate(x: number, z: number, r: number): { x: number; z: number } {
  switch (((r % 4) + 4) % 4) {
    case 1:
      return { x: -z, z: x };
    case 2:
      return { x: -x, z: -z };
    case 3:
      return { x: z, z: -x };
    default:
      return { x, z };
  }
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

/** Lignes de mur (repere local) de l'enceinte polygonale : sommets a
 *  (k + 1/2) x 360° / sides depuis +z, donc le cote k est centre sur l'angle
 *  k x 360° / sides ; un cote sur sides / 4 (+z, +x, -z, -x) est decoupe en
 *  bout, porte (ouverte) et bout ; les autres cotes sont une ligne chacun.
 *  Lignes voisines partagent leur extremite (jonctions). */
function enclosureLines(e: StartingBasePreset['enclosure']): { ax: number; az: number; bx: number; bz: number; gates?: number[]; openGates?: boolean }[] {
  const step = (2 * Math.PI) / e.sides;
  const vertex = (k: number) => {
    const a = (k + 0.5) * step;
    return { x: round3(e.radius * Math.sin(a)), z: round3(e.radius * Math.cos(a)) };
  };
  const half = e.gateLength / 2;
  const gateEvery = e.sides / 4;
  const lines: { ax: number; az: number; bx: number; bz: number; gates?: number[]; openGates?: boolean }[] = [];
  for (let k = 0; k < e.sides; k++) {
    const p = vertex(k - 1);
    const q = vertex(k);
    if (k % gateEvery !== 0) {
      lines.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z });
      continue;
    }
    // Cote a porte : perpendiculaire a un axe, centre sur lui.
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    const ux = (q.x - p.x) / len;
    const uz = (q.z - p.z) / len;
    const mx = (p.x + q.x) / 2;
    const mz = (p.z + q.z) / 2;
    const g1 = { x: round3(mx - ux * half), z: round3(mz - uz * half) };
    const g2 = { x: round3(mx + ux * half), z: round3(mz + uz * half) };
    // 2026-11-08 (decision d'Antoine) : toute porte commence physiquement
    // FERMEE, en mode automatique (elle s'ouvre devant un allie qui approche,
    // sim/systems/doors.ts). Avant : `openGates: true` (posees ouvertes).
    lines.push(
      { ax: p.x, az: p.z, bx: g1.x, bz: g1.z },
      { ax: g1.x, az: g1.z, bx: g2.x, bz: g2.z, gates: [0] },
      { ax: g2.x, az: g2.z, bx: q.x, bz: q.z },
    );
  }
  return lines;
}

/** Vrai si la case (x, z), en coordonnees relatives au centre du camp, est sur
 *  le couloir d'une porte : `halfWidth` cases de part et d'autre d'un axe, de
 *  l'enceinte jusqu'a `reach` cases du centre. Identique pour toute rotation
 *  (les portes sont sur les quatre axes). */
export function inGateApproach(x: number, z: number, radius: number, halfWidth: number, reach: number): boolean {
  const along = Math.max(Math.abs(x), Math.abs(z));
  return Math.min(Math.abs(x), Math.abs(z)) <= halfWidth && along >= radius - 1 && along <= reach;
}

/** Biais (degres) de la facade par rapport a la camera de la Survie : CHOIX ARTISTIQUE
 *  d'Antoine (2026-11-06), a ne pas corriger vers 0. Vu de trois-quarts, porte du cote
 *  camera et vers la droite de l'ecran, le batiment montre sa facade et son volume. */
const FACE_CAMERA_DIAGONAL_DEG = 27;

/**
 * Rotation Y qui tourne la facade d'un batiment vers la camera de jeu initiale, en
 * leger biais (2026-11-06, decision d'Antoine). Sans decalage de modele : la grande
 * porte et l'escalier de `blue_townhall` sont en +Z local (rendu de ses quatre cotes,
 * et sa marche basse depasse en +Z), la convention de `faceX` / `faceZ`. La camera est
 * orthographique : la face vue ne depend que de son pivot, jamais de son point
 * vise (le Heros), et frameRunCamera le remet toujours a CAMERA.survivalYawDeg au
 * lancement. Deterministe, independant de la rotation du camp.
 */
export function startingBaseFaceCameraRotationY(): number {
  return ((CAMERA.survivalYawDeg + FACE_CAMERA_DIAGONAL_DEG) * Math.PI) / 180;
}

/** Baliste du camp `presetId` autour du Depart `origin`. */
export function startingBaseBallistaAt(origin: { x: number; z: number }, presetId: string, rotation = 0): { x: number; z: number } {
  const b = getStartingBasePreset(presetId).ballista;
  const v = b.worldFixed ? { x: b.dx, z: b.dz } : rotate(b.dx, b.dz, rotation);
  return { x: origin.x + v.x, z: origin.z + v.z };
}

/** Camp de depart `presetId` autour du Depart `origin` (centre du camp, Hotel de
 *  ville), tourne de `rotation` quarts de tour. Pur et deterministe. `plans` (G85) :
 *  plans au sol des batiments a cour, joints a leurs batiments. */
export function startingBaseLayoutAt(origin: { x: number; z: number }, presetId: string, rotation = 0, plans?: BuildingPlans): StartingBaseLayout {
  const p = getStartingBasePreset(presetId);
  // `fixed` : position fixe dans le monde (aucune rotation), voir StartingBasePreset.
  const at = (dx: number, dz: number, fixed = false) => {
    const v = fixed ? { x: dx, z: dz } : rotate(dx, dz, rotation);
    return { x: origin.x + v.x, z: origin.z + v.z };
  };
  const r = p.enclosure.radius;
  return {
    preset: p.id,
    rotation,
    origin: { x: origin.x, z: origin.z },
    buildings: p.buildings.map((b) => {
      const face = rotate(b.faceX, b.faceZ, rotation);
      const plan = plans?.[b.buildingId];
      return { buildingId: b.buildingId, ...at(b.dx, b.dz, b.worldFixed === true), rotationY: b.faceCamera ? startingBaseFaceCameraRotationY() : Math.atan2(face.x, face.z), ...(b.modelVariant !== undefined ? { modelVariant: b.modelVariant } : {}), ...(b.faceCamera ? { faceCamera: true } : {}), ...(plan ? { plan } : {}) };
    }),
    ballista: startingBaseBallistaAt(origin, presetId, rotation),
    ...(p.campfire ? { campfire: { x: origin.x + p.campfire.dx, z: origin.z + p.campfire.dz, scale: p.campfire.scale } } : {}),
    walls: enclosureLines(p.enclosure).map((w) => {
      const a = at(w.ax, w.az);
      const b = at(w.bx, w.bz);
      return { type: p.enclosure.type, ax: a.x, az: a.z, bx: b.x, bz: b.z, ...(w.gates ? { gates: [...w.gates] } : {}), ...(w.openGates ? { openGates: true } : {}) };
    }),
    units: p.units.map((u) => ({ unitId: u.unitId, ...at(u.dx, u.dz, u.worldFixed === true) })),
    hero: at(p.hero.dx, p.hero.dz, p.hero.worldFixed === true),
    deposits: p.deposits.map((d) => ({ resource: d.resource, ...at(d.dx, d.dz) })),
    trees: p.trees.map((t) => at(t.dx, t.dz)),
    berries: p.berries.map((t) => at(t.dx, t.dz)),
    bounds: { minX: origin.x - r, maxX: origin.x + r, minZ: origin.z - r, maxZ: origin.z + r },
    reserved: startingBaseReservedAt(origin, presetId),
  };
}

/** Zone reservee (disque) du camp de depart `presetId` centre en `origin`,
 *  la meme pour toute rotation : le generateur la degage AVANT de choisir la
 *  rotation. */
export function startingBaseReservedAt(origin: { x: number; z: number }, presetId: string): StartingBaseDisc {
  return { x: origin.x, z: origin.z, radius: getStartingBasePreset(presetId).enclosure.radius + STARTING_BASE_MARGIN };
}

/** Vrai si le centre de la case (x, z) est dans le disque. */
export function reservedContainsCell(d: StartingBaseDisc, x: number, z: number): boolean {
  return Math.hypot(x + 0.5 - d.x, z + 0.5 - d.z) < d.radius;
}

/** Cases (coordonnees entieres) dont le centre est dans le disque. */
export function reservedCells(d: StartingBaseDisc): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (let z = Math.floor(d.z - d.radius); z < d.z + d.radius; z++) for (let x = Math.floor(d.x - d.radius); x < d.x + d.radius; x++) if (reservedContainsCell(d, x, z)) out.push({ x, z });
  return out;
}

/** Vrai si le disque (cx, cz, r) chevauche la zone reservee. */
export function reservedOverlapsDisc(d: StartingBaseDisc, cx: number, cz: number, r: number): boolean {
  return Math.hypot(cx - d.x, cz - d.z) < d.radius + r;
}

/** Rotation (quart de tour) qui tourne la cour (+z local) vers le cote le plus
 *  degage : cases ouvertes (`isOpen`) d'une fenetre 9 x 9 centree juste au-dela
 *  de la zone reservee, dans cette direction. Egalite : la plus petite rotation
 *  (cour au sud par defaut). Deterministe. */
export function startingBaseRotationFor(origin: { x: number; z: number }, presetId: string, isOpen: (x: number, z: number) => boolean): number {
  const reach = startingBaseReservedAt(origin, presetId).radius + 5;
  let best = 0;
  let bestOpen = -1;
  for (let r = 0; r < 4; r++) {
    const g = rotate(0, 1, r);
    const cx = Math.floor(origin.x + g.x * reach);
    const cz = Math.floor(origin.z + g.z * reach);
    let open = 0;
    for (let z = cz - 4; z <= cz + 4; z++) for (let x = cx - 4; x <= cx + 4; x++) if (isOpen(x, z)) open++;
    if (open > bestOpen) {
      bestOpen = open;
      best = r;
    }
  }
  return best;
}

/** Camp de depart d'une carte (preset et rotation de MapDef.startingBase,
 *  autour de MapDef.ballista), ou null : carte sans Depart Survie, sans les
 *  regles de la Survie Hero RTS, ou preset `none`. Sans `startingBase`, une
 *  carte de Survie prend DEFAULT_STARTING_BASE_PRESET, rotation 0. */
export function startingBaseLayoutOf(map: Pick<MapDef, 'ballista' | 'survivalRules' | 'startingBase'>): StartingBaseLayout | null {
  if (!map.ballista || map.survivalRules !== 'hero-rts') return null;
  const preset = map.startingBase?.preset ?? DEFAULT_STARTING_BASE_PRESET;
  if (preset === 'none' || !STARTING_BASE_PRESETS[preset]) return null;
  return startingBaseLayoutAt(map.ballista, preset, map.startingBase?.rotation ?? 0, map.startingBase?.plans);
}

/** Gisements, bosquet et baies garantis d'un camp derive, sous forme d'obstacles
 *  ordinaires de carte (`rock` 2 x 2, `ore: 'gold'` pour l'or, coin =
 *  centre - 1 ; `tree` 1 x 1 au centre de sa case ; buisson de baies `prop` 1 x 1, G64) : memes sources que
 *  celles generees (config/resourceNodes.ts, quantites de data/resources.ts). */
export function startingBaseObstacles(layout: StartingBaseLayout): ObstacleDef[] {
  return [
    ...layout.deposits.map((d): ObstacleDef => ({ kind: 'rock', tilesX: 2, tilesZ: 2, cornerX: Math.round(d.x - 1), cornerZ: Math.round(d.z - 1), ...(d.resource === 'gold' ? { ore: 'gold' as const } : {}) })),
    ...layout.trees.map((t): ObstacleDef => ({ kind: 'tree', tilesX: 1, tilesZ: 1, x: t.x, z: t.z })),
    ...layout.berries.map((b): ObstacleDef => ({ kind: 'prop', tilesX: 1, tilesZ: 1, propModel: BERRY_BUSH_PROP_MODEL, x: b.x, z: b.z })),
  ];
}

/**
 * CAMP SANS PALISSADE (2026-12-05, decision d'Antoine : « retirer les palissades autour de notre base ; on garde
 * cependant la meme ligne de vision de depart ») : l'enceinte n'est plus POSEE (aucune piece de mur au depart, le
 * joueur peut toujours en construire). Son TRACE reste dans le camp derive (StartingBaseLayout.walls) et garde ses
 * usages : zone reservee du generateur, chemins du village vers les anciennes portes (data/villagePaths.ts), air clair
 * sans brume de l'enceinte (render/board.ts, contact.setEnclosure). La vision de depart (disque explore, couronne
 * devinee, bonus de vision du camp) ne depend que du rayon du preset : inchangee.
 */
export const STARTING_BASE_WALLS_BUILT = false;

/** Carte prete pour le jeu : l'enceinte du camp de depart est ajoutee aux
 *  murs concrets (World / spawnMapWalls) si STARTING_BASE_WALLS_BUILT (plus depuis le 2026-12-05), ses gisements et son bosquet
 *  garantis aux obstacles (sources de ressources, plateau), une fois, a la
 *  consommation ;
 *  les batiments et les unites de depart sont crees par l'orchestration
 *  (run : batiments possedes et armee ; « Tester le scénario » : batiments
 *  de scenario). La carte d'origine n'est pas modifiee ; rien n'est
 *  sauvegarde (aucun doublon au rechargement d'une carte). */
export function expandStartingBase(map: MapDef): MapDef {
  const layout = startingBaseLayoutOf(map);
  if (!layout) return map;
  return { ...map, obstacles: [...map.obstacles, ...startingBaseObstacles(layout)], walls: STARTING_BASE_WALLS_BUILT ? [...(map.walls ?? []), ...layout.walls] : map.walls ?? [] };
}
