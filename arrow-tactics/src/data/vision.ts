/**
 * Rayons de vision (cases), PROVISOIRES (2026-11-01, Hero RTS) : unite
 * standard, Baliste, Heros (+50 % d'une unite), batiment, Tour, chantier.
 * Partages par la vision GAMEPLAY de la simulation (sim/vision.ts :
 * acquisition automatique de cible) et par le brouillard de guerre du rendu
 * (render/fogOfWar.ts), qui ne se lisent jamais l'un l'autre.
 *
 * 2026-11-02 (demande d'Antoine) : Baliste et Tour terminee ont une vision
 * STRATEGIQUE de 18 cases (36 a la passe precedente, 8 avant). Leur portee
 * d'attaque ne change pas (data/units.ts, data/buildings.ts) : voir n'est
 * pas tirer. 2026-11-05 (G46) : Baliste 21, pour que le camp agrandi
 * (enceinte de rayon 15) garde 6 cases de vue au-dela de ses murs et voie
 * le gisement d'or proche garanti (config/startingBase.ts nearbyGold).
 * 2026-11-06 (G50) : l'Hotel de ville, au centre du camp, voit aussi loin : le camp
 * voit ses abords et cet or de la meme facon, la Baliste etant decalee.
 * 2026-11-20 (demande d'Antoine) : `hero` n'est plus que le rayon par defaut d'un Heros ; chaque Heros
 * peut declarer le sien (data/heroes.ts, visionRadiusTiles) : Paladin 11,7 (9 x 1,30).
 * 2026-11-21 (demande d'Antoine) : vision des unites MOBILES x 1,40 (Heros et Villageois compris) : unite
 * 6 -> 8,4, Heros par defaut 9 -> 12,6, Paladin 11,7 -> 16,38. Valeurs exactes, sans arrondi. Sources des
 * batiments inchangees (Baliste, Hotel de ville, Tour, batiment, chantier) ; portees d'attaque, de sorts et
 * d'aggro inchangees.
 */
export const VISION_RADIUS = { unit: 8.4, ballista: 21, townhall: 21, hero: 12.6, building: 4, tower: 18, site: 3 } as const;

/** Disque deja EXPLORE (terrain memorise, pas visible) autour du camp au
 *  lancement d'une run (2026-11-02, brouillard du rendu seulement) : un peu
 *  plus large que la vision de la Baliste, le joueur voit d'emblee ses
 *  abords. 25 depuis le 2026-11-05 (22 avant). PROVISOIRE. */
export const INITIAL_EXPLORED_RADIUS = 25;

/** ESSAI (recherche, camp agrandi) : supplement de vision des deux sources du camp (Baliste, Hotel de ville), pose
 *  par l'orchestration quand la carte porte le grand camp : la croissance du rayon de son enceinte, pour que le camp
 *  voie toujours a six cases au-dela de ses murs. 0 : valeurs du jeu. PROVISOIRE (reglage de jeu, a juger). */
let campVisionBonus = 0;
export function setCampVisionBonus(bonus: number): void {
  campVisionBonus = bonus;
}
export function campVisionRadius(base: number): number {
  return base + campVisionBonus;
}
