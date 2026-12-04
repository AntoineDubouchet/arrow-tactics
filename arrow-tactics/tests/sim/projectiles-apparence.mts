// Tests cibles SANS NAVIGATEUR du format d'apparence des projectiles (2026-12-01, editeur d'equipement, section
// « Projectiles », decisions d'Antoine : apparence seulement, fleche reglable, quatre familles) : apparence d'origine
// (celle du jeu d'avant), relecture d'un export a l'identique, bornes, couleurs, champs inconnus, format refuse.
// Usage : node tests/run-sim.mjs projectiles-apparence (ou npm run test:sim)
const SRC = new URL('../../src/', import.meta.url).href;
const P = await import(SRC + 'data/projectileStyles.ts');
const C = await import(SRC + 'config/constants.ts');
let failures = 0;
const check = (label: string, ok: boolean, extra: unknown = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${label}${extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 900) : ''}`); };

const d = P.defaultProjectileStyles();
check('quatre familles dans l ordre de l editeur : Archers, Tour, Baliste, boule de feu', P.PROJECTILE_STYLE_ORDER.join() === 'archer,tower,ballista,fireball' && P.PROJECTILE_STYLE_ORDER.every((id: string) => typeof P.PROJECTILE_STYLE_LABELS[id] === 'string'));
check('origine, fleches des Archers et de la Tour : la fleche d avant (fut 0,5 x 0,035, pointe 0,06, empennage 0,14, arc 0,3, acier sombre, lame, empennage du camp)',
  ['archer', 'tower'].every((id) => { const s = d[id]; return s.forme === 'fleche' && s.modele === 'reglable' && s.longueur === 0.5 && s.epaisseur === 0.035 && s.pointe === 0.06 && s.empennage === 0.14 && s.echelle === 1 && s.arc === 0.3 && s.empennageCamp === true && s.pointeCouleur === P.colorHex(C.COLORS.steelDark) && s.futCouleur === P.colorHex(C.COLORS.blade); }), d.archer);
check('origine, carreau de la Baliste : modele importe, arc PLAYER_ARROW_ARC_HEIGHT (0,6 depuis le 2026-12-04, 3,5 avant), acier, bois, bleu du joueur', d.ballista.modele === 'origine' && d.ballista.arc === C.PLAYER_ARROW_ARC_HEIGHT && d.ballista.pointeCouleur === P.colorHex(C.COLORS.steel) && d.ballista.futCouleur === P.colorHex(C.COLORS.arrowWood) && d.ballista.empennageCouleur === P.colorHex(C.COLORS.playerZone), d.ballista);
check('origine, boule de feu : taille 1, arc 0,9, coeur blanc chaud, coque et halo orange, halo exterieur rouge-orange', d.fireball.forme === 'boule' && d.fireball.taille === 1 && d.fireball.arc === 0.9 && d.fireball.coeur === P.colorHex(C.COLORS.fireCoreBright) && d.fireball.coque === P.colorHex(C.COLORS.fireGlow) && d.fireball.haloExterieur === P.colorHex(C.COLORS.fireOuterGlow), d.fireball);

const edited = structuredClone(d);
edited.archer = { ...edited.archer, longueur: 0.8, pointeCouleur: '#ff0000', empennageCamp: false, empennageCouleur: '#00ff00' };
edited.ballista = { ...edited.ballista, modele: 'reglable', echelle: 1.5 };
edited.fireball = { ...edited.fireball, taille: 1.4, coeur: '#88ccff', traine: '#3355ff' };
const text = P.serializeProjectileStyles(edited);
const back = P.parseProjectileStyles(JSON.parse(text));
check('export puis relecture : identique ; en-tete format et version 1', JSON.stringify(back) === JSON.stringify(edited) && JSON.parse(text).format === 'arrow-tactics-projectiles' && JSON.parse(text).version === 1);

const odd = P.parseProjectileStyles({ format: 'arrow-tactics-projectiles', version: 1, projectiles: {
  archer: { longueur: 99, epaisseur: -1, pointeCouleur: 'rouge', modele: 'origine', inconnu: 3 },
  tower: { arc: 'haut' },
  fireball: { taille: 0, coque: '#ABCDEF' },
  catapulte: { longueur: 1 },
} });
check('bornes : longueur 99 -> 3, epaisseur -1 -> 0,005, taille 0 -> 0,2 ; couleur invalide ignoree, majuscules ramenees ; « origine » refuse hors Baliste ; champs et familles inconnus ignores ; famille absente : origine',
  odd.archer.longueur === 3 && odd.archer.epaisseur === 0.005 && odd.archer.pointeCouleur === d.archer.pointeCouleur && odd.archer.modele === 'reglable' && !('inconnu' in odd.archer)
  && odd.tower.arc === d.tower.arc && odd.fireball.taille === 0.2 && odd.fireball.coque === '#abcdef' && !('catapulte' in odd) && JSON.stringify(odd.ballista) === JSON.stringify(d.ballista), odd);
let refused = '';
try { P.parseProjectileStyles({ format: 'arrow-tactics-batiment', pieces: [] }); } catch (e) { refused = (e as Error).message; }
check('un fichier d un autre format est refuse avec un message lisible', /fichier de projectiles/.test(refused), refused);

console.log(failures ? `${failures} ECHEC(S)` : 'tout OK');
process.exit(failures ? 1 : 0);
