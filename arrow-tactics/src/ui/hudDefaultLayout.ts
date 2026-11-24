/**
 * Disposition OFFICIELLE du HUD (2026-11-02, direction validee par Antoine),
 * dans le MEME format que « Copier la disposition du HUD » (Parametres >
 * HUD) : un export colle ici (champ `blocks`) devient le nouveau layout par
 * defaut, sans autre code. Appliquee a tout bloc sans reglage local ;
 * « Reinitialiser la disposition du HUD » y revient (ui/hudLayout.ts).
 *
 * Ancrage par axe + decalage en px (marges identiques a toute resolution) ;
 * `x` / `y` : repli en fraction de la place libre. Blocs absents d'ici :
 * position CSS (ui/style.css) — Heros en bas a gauche, barre d'XP en bas
 * presque pleine largeur (niveau a gauche, progression a droite), Vague en
 * haut au centre, Economie (bois, pierre, or, population) en haut a droite.
 *
 * Bas : Inventaire, barre des 6 sorts, Construire, a 12 px les uns des
 * autres, boutons centres verticalement sur les sorts ; barre d'action
 * (action chronometree seulement) juste au-dessus des sorts, meme largeur.
 * Rangee du bas a 54 px du bord (au-dessus de la barre d'XP).
 * Valeurs PROVISOIRES (mesurees a 1600 x 900 et 1024 x 640).
 */

/** Ecran large : sorts centres, Inventaire a leur gauche, Construire a leur
 *  droite. */
// HUD V1 (2026-11-22) : la disposition officielle est celle de ui/hud.css (bandeau superieur, bloc Heros en bas a
// gauche, fiche a droite, barre Construire en bas au centre, minimap en bas a droite). Aucun bloc n'a plus de
// position imposee ici ; un export colle dans `blocks` redevient la disposition par defaut, comme avant.
export const HUD_DEFAULT_LAYOUT: { version: number; viewport: { w: number; h: number }; blocks: Record<string, unknown> } = {
  version: 1,
  viewport: { w: 1600, h: 900 },
  blocks: {},
};

/** En dessous de cette largeur, le groupe centre toucherait l'encart du
 *  Heros (il lui faut ~1160 px) : variante compacte. PROVISOIRE. */
export const HUD_COMPACT_BELOW = 1200;

/** Ecran etroit : meme ordre et memes ecarts, aligne a 12 px apres l'encart
 *  du Heros au lieu d'etre centre. */
export const HUD_COMPACT_LAYOUT: typeof HUD_DEFAULT_LAYOUT = {
  version: 1,
  viewport: { w: 1024, h: 640 },
  blocks: {},
};

/** Blocs de l'ancienne disposition (avant le HUD V1) dont un reglage local enregistre n'a plus de sens : cartes
 *  et sorts (un seul bloc Heros), barre d'action (dans le bloc Heros), Inventaire (idem), Construire (barre
 *  centree), Vague (bandeau superieur), barre d'XP (progression de la ville, en haut a gauche). Les reglages des
 *  blocs inchanges (minimap, economie) sont gardes. */
export const HUD_OBSOLETE_BLOCKS: readonly string[] = ['hero', 'spells', 'action', 'inventory', 'build', 'wave', 'xp'];

/** Layout officiel pour une largeur d'ecran (px). */
export function officialHudLayout(viewportWidth: number): typeof HUD_DEFAULT_LAYOUT | typeof HUD_COMPACT_LAYOUT {
  return viewportWidth < HUD_COMPACT_BELOW ? HUD_COMPACT_LAYOUT : HUD_DEFAULT_LAYOUT;
}
