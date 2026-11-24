# Textures de sol exploratoires

`generate.mjs` produit le lot de 10 textures de cases comparées en jeu
(`src/render/groundSurfaces.ts`). Génération procédurale en Node, sans
dépendance : graine fixe par texture, aucun `Math.random`. Deux exécutions
produisent les mêmes fichiers. Toutes les textures sont raccordables : le
bruit est périodique et les traits bouclent sur les bords.

```bash
node tools/ground-textures/generate.mjs                    # depuis arrow-tactics/
node tools/ground-textures/generate.mjs --sheet planche.png # + planche 2 × 2 de chaque texture
```

Le script affiche pour chaque texture un indice de raccord : l'écart moyen
entre la dernière et la première colonne ou ligne, divisé par l'écart entre
deux colonnes voisines au milieu. Une valeur proche de 1 signifie qu'on ne
voit pas la jointure.

| Fichier (`public/textures/ground/variants/`) | Famille | Taille | Cases par cycle |
|---|---|---|---|
| `herbe-classique.png` | Herbe propre | 256 | 2 |
| `herbe-prairie.png` | Herbe claire | 256 | 2 |
| `herbe-dense.png` | Herbe dense / sauvage (touffes) | 256 | 2 |
| `herbe-stylisee.png` | Herbe stylisée (aplats, touffes en V) | 256 | 2 |
| `herbe-pixel-net.png` | Herbe pixelisée, blocs (16 texels par case) | 32 | 2 |
| `herbe-pixel-touffes.png` | Herbe pixelisée, touffes (32 texels par case) | 64 | 2 |
| `terre-battue.png` | Terre nue, cailloux | 256 | 2 |
| `terre-strates.png` | Terre de flanc, strates horizontales | 256 | 2 |
| `mixte-taches.png` | Herbe et taches de terre (≈ 15 %) | 512 | 4 |
| `mixte-usee.png` | Herbe usée (≈ 45 % de terre) | 512 | 4 |

`terre-strates` est dessinée pour les flancs, dont les UV suivent le bord et la
hauteur. Les strates y sont horizontales ; sur un dessus de case, elles
deviendraient des rayures.

Le nombre de cases par cycle est déclaré dans `GROUND_TEXTURES`
(`src/config/groundSurfaces.ts`), avec l'identifiant, les libellés de
l'éditeur et la famille de chaque texture. Le filtrage au plus proche des
textures pixelisées y est aussi déclaré (`nearest`).

## Matières d'essai (2026-11-29)

`generate-matieres.mjs` produit quatre textures stylisées de 512 pixels (4 cases par image) dans
`public/textures/ground/matieres/` : `terre-tassee.png`, `herbe-mousse.png`, `litiere.png` et, depuis le
2026-11-23 (G78), `terre-mate.png` (terre tassée mate, sans les grandes taches de `terre-tassee.png`). Mêmes
principes (graine fixe, bruit périodique, traits en boucle) ; chaque texture a sa propre graine : ajouter une
texture ne change pas les autres. Lues par le secteur de démonstration du Sous-bois de nuit
(`src/render/groundDemo.ts`, `?ambiance=sousbois-nuit&matieres=demo`, ou `matieres=terre` pour comparer les terres).

```bash
node tools/ground-textures/generate-matieres.mjs   # depuis arrow-tactics/
```

## Gamme de sols (2026-11-24, G80)

Le même script produit aussi les **18 prototypes** de la gamme de sols dans `public/textures/ground/gamme/`
(512 pixels, 4 cases par image), lus par l'essai `?matieres=gamme` (`src/render/groundDemo.ts`, nuit avec
`ambiance=sousbois-nuit`, jour avec `ambiance=sousbois`). `--gamme` ne régénère que ces 18 fichiers ; les fichiers
G77 et G78 restent identiques octet pour octet (graines propres à chaque texture).

| Famille | Identifiants | Variable |
|---|---|---|
| Herbes | H1 à H6 (`h1-vert-frais.png`…) | couleur seulement : même dessin, même couverture (96 %) |
| Herbes terreuses | T1 à T6 (`t1-herbe-terre-brune.png`…) | couverture (herbe dominante, mélange, terre dominante) × terre (brune neutre, chaude) |
| Herbes sableuses et sables | S1 à S6 (`s1-herbe-sable-beige.png`…) | couverture (herbe sur fond sablonneux, clairsemée, sable dominant) × sable (beige, doré) |

Principes : couleurs données en CIELAB (albédo) et luminance de chaque couche (herbe, sol) calibrée ; couverture
faite de bruits d'un quart de case au plus (petites trouées, aucune grande plaque) ; variation par touffes d'environ
un sixième de case, pour que le grain se lise au zoom habituel ; dérive lente limitée à ±2,5 %. Le script affiche,
pour chaque prototype, la couverture d'herbe, la couleur moyenne, l'écart de luminance par case et par quart de case
(stabilité) et un indice de raccord robuste (écart à la jointure rapporté à l'écart moyen entre colonnes voisines :
proche de 1, jointure invisible). Les prototypes sont des fichiers d'essai : seuls ceux retenus par Antoine
rejoindront la palette de l'éditeur.
