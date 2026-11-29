/**
 * ESSAI (recherche, passe « relief, eau, climat, camp » du 2026-11-25) : OPTIONS DE MONDE de l'essai. Elles changent la
 * carte GENEREE (relief, camp de depart, biomes), donc la simulation : ce ne sont pas des reglages a chaud. Lues dans
 * l'adresse par main.ts, dans UN SEUL parametre (`?monde=collines,camp,biomes,cascade`, dans n'importe quel ordre),
 * elles voyagent avec les paliers de richesse (SurvivalRichness, config/maps/proceduralSurvival.ts) jusqu'au
 * generateur, sur le fil principal comme dans le Worker, et sont notees dans MapDef.generator : meme graine + memes
 * reglages = meme carte. Toutes absentes : le monde du jeu, au tirage pres. Module pur (aucun acces a la page).
 *
 * Un seul parametre, au nom propre a l'essai : `?relief=`, `?terrain=` et `?biome=` existent deja dans le jeu
 * (habillage des falaises, rendu du sol, biome) ; un premier essai en `?relief=collines` coupait l'habillage du relief.
 *
 * PASSE « FINITION 4194 » (2026-11-26) : le relief d'essai prend un CARACTERE selon la graine (collines ou montagne
 * rocheuse, config/maps/proceduralReliefCollines.ts) ; mots `colline` et `montagne` pour l'imposer, `relief4194` pour
 * retrouver le relief du build 4194 (collines et escarpements melanges). `parois4194` : parois dessinees sur la grille
 * comme en 4194 (sans le trace continu des diagonales, rendu seulement). `camp4194` : le grand camp du build 4194 (feu
 * devant l'Hotel de ville) au lieu de la place du village.
 */
export interface EssaiMonde {
  /** Relief : collines lisses et escarpements (config/maps/proceduralReliefCollines.ts). Absent : relief de reference. */
  relief?: 'collines';
  /** Caractere du relief d'essai impose (absent : choisi par la graine). `4194` : relief du build 4194. */
  caractere?: 'colline' | 'montagne' | '4194';
  /** Parois : `grille`, trace du build 4194 (absent : diagonales continues, render/essaiParois.ts). Rendu seulement. */
  parois?: 'grille';
  /** Camp de depart agrandi et recompose (config/startingBase.ts, preset `grand-camp`). Absent : `basic-camp`. */
  camp?: 'grand';
  /** Version du grand camp : `4194`, celle du build 4194 (preset `grand-camp-4194`) ; `village` (2026-11-28, batiments
   *  d'atelier) : l'Hotel de ville bati autour du feu, au centre (preset `village`). Absent : la place du village. */
  campVersion?: '4194' | 'village';
  /** Plusieurs biomes dans la meme carte, fondus : foret -> clairiere -> plaine seche. Absent : un seul biome. */
  biomes?: 'transition';
  /** Site d'essai de la cascade (une riviere passe d'un niveau haut a un niveau bas). */
  cascade?: true;
  /** Passe « rivieres, relief et pieux » : `4196`, le relief des builds 4195 et 4196 (peu de collines lisses en montagne,
   *  parois a leur hauteur d'alors). Absent : collines semees dans toute carte, grandes parois rehaussees. */
  reliefVersion?: '4196';
}

/** Mots du parametre `monde`, dans l'ordre d'ecriture de l'adresse. */
const MOTS = ['collines', 'colline', 'montagne', 'relief4194', 'relief4196', 'parois4194', 'camp', 'camp4194', 'village', 'biomes', 'cascade'] as const;
/** PASSE « RIVIERES, RELIEF ET PIEUX » (2026-11-27) : MONDE DE REFERENCE de l'essai, celui des liens donnes a Antoine
 *  depuis le build 4194 : relief d'essai (caractere selon la graine), biomes (transitions validees le 27/11), cascade
 *  (validee le 26/11). Camp : la place du village (`camp`) jusqu'au 2026-11-28 ; depuis le soir du 2026-11-28 (forum
 *  de l'Hotel de ville valide par Antoine, G85), le camp `village` : l'Hotel de ville bati autour du feu, au centre de
 *  l'enceinte. `monde=collines,camp,biomes,cascade` rend la place du village d'avant. */
export const MONDE_REFERENCE = 'collines,village,biomes,cascade';
/** BATIMENTS D'ATELIER (2026-11-28, `batiments=atelier`, render/buildingAtelier.ts) : le monde de l'apercu, le meme
 *  que le monde de reference depuis le soir du 2026-11-28. */
export const MONDE_ATELIER = MONDE_REFERENCE;
/** Parametre `monde` d'une adresse : tel quel s'il est present (`monde=` vide : aucune option) ; absent en partie normale ou avec
 *  `essai=tout`, le monde de reference. INTEGRATION G84 (2026-11-27) : une partie ordinaire (adresse sans
 *  `essai`) joue ce monde ; `monde=` (vide) garde le monde d'avant (camp standard, relief du jeu, un seul biome). */
export function mondeDeLAdresse(p: URLSearchParams | null | undefined): string | undefined {
  const m = p?.get('monde');
  if (m !== null && m !== undefined) return m;
  if (p?.get('batiments') === 'atelier') return MONDE_ATELIER;
  return !p?.has('essai') || p.get('essai') === 'tout' ? MONDE_REFERENCE : undefined;
}

/** Options lues du parametre d'adresse `monde` (chaine) ou d'une carte generee (MapDef.generator.essai) ; undefined
 *  si aucune. */
export function essaiMonde(o: { monde?: unknown; essai?: unknown } = {}): EssaiMonde | undefined {
  const from = o.essai && typeof o.essai === 'object' ? (o.essai as EssaiMonde) : null;
  const mots = new Set(typeof o.monde === 'string' ? o.monde.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean) : []);
  const out: EssaiMonde = {};
  if (mots.has('collines') || from?.relief === 'collines') out.relief = 'collines';
  if (mots.has('colline') || from?.caractere === 'colline') out.caractere = 'colline';
  else if (mots.has('montagne') || from?.caractere === 'montagne') out.caractere = 'montagne';
  else if (mots.has('relief4194') || from?.caractere === '4194') out.caractere = '4194';
  if (mots.has('relief4196') || from?.reliefVersion === '4196') { out.reliefVersion = '4196'; out.relief = 'collines'; }
  if (mots.has('parois4194') || from?.parois === 'grille') out.parois = 'grille';
  if (mots.has('camp') || mots.has('camp4194') || mots.has('village') || from?.camp === 'grand') out.camp = 'grand';
  if (mots.has('camp4194') || from?.campVersion === '4194') out.campVersion = '4194';
  else if (mots.has('village') || from?.campVersion === 'village') out.campVersion = 'village';
  if (mots.has('biomes') || from?.biomes === 'transition') out.biomes = 'transition';
  if (mots.has('cascade') || from?.cascade === true) out.cascade = true;
  // La cascade tombe d'un promontoire que seul le relief d'essai prepare : elle entraine « collines », comme un
  // caractere impose.
  if (out.cascade || out.caractere) out.relief = 'collines';
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Parametre d'adresse correspondant (`monde=collines,camp`), '' sans option. */
export function essaiMondeQuery(e: EssaiMonde | undefined): string {
  if (!e) return '';
  const on: Record<(typeof MOTS)[number], boolean> = {
    collines: e.relief === 'collines',
    colline: e.caractere === 'colline',
    montagne: e.caractere === 'montagne',
    relief4194: e.caractere === '4194',
    relief4196: e.reliefVersion === '4196',
    parois4194: e.parois === 'grille',
    camp: e.camp === 'grand' && e.campVersion === undefined,
    camp4194: e.camp === 'grand' && e.campVersion === '4194',
    village: e.camp === 'grand' && e.campVersion === 'village',
    biomes: e.biomes === 'transition',
    cascade: e.cascade === true,
  };
  const mots = MOTS.filter((m) => on[m]);
  return mots.length > 0 ? `monde=${mots.join(',')}` : '';
}

/** Caractere du relief d'essai d'une graine (passe « finition 4194 ») : impose par l'option, sinon tire de la graine.
 *  Une graine sur deux environ ; la graine 5 (cas de reproduction des captures d'Antoine) donne une montagne. */
export function caractereRelief(seed: number, e: EssaiMonde | undefined): 'colline' | 'montagne' | '4194' {
  if (e?.caractere) return e.caractere;
  // Hachage entier de la graine (aucun etat) : bit de poids fort d'un melange de Murmur.
  let h = Math.imul((seed | 0) ^ 0x5bd1e995, 0x27d4eb2d);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) % 2 === 1 ? 'montagne' : 'colline';
}
