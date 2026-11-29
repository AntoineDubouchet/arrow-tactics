# Mesures de performance (`tests/perf/`)

Protocole du chantier performance des grandes cartes (2026-11-21 ; diagnostic
`docs/KNOWN_ISSUES.md` KI-88, plan `docs/DESIGN_DECISIONS.md` G61). Ces
scripts **mesurent** ; ils ne vérifient aucun contrat et ne font pas partie de
`npm test`. Chaque étape du plan se juge en les relançant avant et après.

## Principe

- **Build de production**, servi localement : les chiffres du serveur de
  développement (modules séparés, recompilation à chaud) ne sont pas ceux du
  joueur.
- **Edge lancé normalement** (profil dédié, port de débogage 9333) puis piloté
  par Playwright via CDP : pas d'émulation de fenêtre, aucun script injecté,
  pas le `Math.random` de `tests/game/lib.cjs`. Une seule instance.
- **Fenêtre visible, maximisée, au premier plan**, avec le focus : le script la
  remet devant avant chaque scénario et signale `!! PREMIER PLAN` si une autre
  fenêtre a pris la main. **Le PC ne doit pas servir pendant les sessions**
  (une vidéo, un clic ailleurs faussent la mesure ou ferment la fenêtre).
- **Sonde `?perf`** (`src/render/perfProbe.ts`) : la page enregistre seule ses
  images ; le script attend côté Node sans appeler la page, puis lit le
  résumé. La cadence mesurée est celle du jeu, pas celle des captures ou des
  appels de l'automatisation.
- **Cache des shaders** : un profil neuf compile tout (gels d'une à plusieurs
  secondes, « Préparation de l'affichage » ~22 s). La **première session d'un
  profil sert de chauffe** et ne compte pas.

## Prérequis

Depuis `arrow-tactics/` :

```bash
npm run build                                               # build de production (dist/)
node node_modules/vite/bin/vite.js preview --port 4173 --strictPort --no-open   # sert dist/ sur 4173
```

`--no-open` : la configuration ouvre sinon un onglet (`--open false`, écrit ici
jusqu'au 2026-11-27, ouvrait en réalité la page `/false` : Vite lit `false`
comme un chemin). Edge attendu dans
`C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe` (variable
`EDGE` sinon). Résumés JSON, captures et profil Edge : dossier temporaire du
système, `arrow-tactics-perf` (variable `PERF_OUT`), jamais dans le dépôt.

## Scripts

Depuis `arrow-tactics/`, le build servi sur 4173 :

| Commande | Mesure |
|---|---|
| `node tests/perf/session-jeu.cjs` | Partie ×20 (graine 12345, ressources Moyenne) : village (caméra fixe, défilement réel par le bord, rotation, zoom), groupe de 20 vers la forêt (premier ordre, retour, ordre stabilisé), combat contre le camp le plus proche, bataille de 14 contre 14. `AREA=32` pour ×32, `GPU=1` pour les temps GPU par passe (diagnostic), `ONLY=village-fixe,bataille` pour une partie des scénarios. |
| `node tests/perf/apercu.cjs` | Aperçu de la survie dans l'éditeur, à part : vue entière fixe et en rotation, vue intermédiaire fixe et en orbite. `AREA`, `GPU`. |
| `node tests/perf/chargement.cjs` | Étapes du lancement, mémoire après ramasse-miettes forcé (objets JS, tableaux typés, géométries, textures, programmes), retour au menu, seconde partie. `AREA`. |
| `node --import ./tests/ts-register.mjs tests/perf/simulation.mts` | Sans navigateur : coût d'un pas de simulation au repos à ×1, ×20 et ×32 (même carte et même mise en place que la partie). `AREAS`, `STEPS` ; `--cpu-prof --cpu-prof-dir=<dossier>` pour un profil. |
| `node tests/perf/comparer.cjs` | Avant / après : sessions de jeu alternées entre plusieurs variantes (`VARIANTS=avant=http://localhost:4176/,apres=http://localhost:4177/`), `AREAS` (20,32), `REPS` passages par variante (2, ordre inversé d'un passage à l'autre), `ONLY` (village avec caméra, groupe, camp par défaut). Relève la charge concurrente avant chaque session, écarte les scénarios où la fenêtre a perdu le premier plan, puis imprime les médianes par scénario (images/s, intervalle médian / p95 / max, images > 50 ms, CPU par passe, appels, triangles, programmes compilés en partie). |

**Références des corrections de rendu** (G61, étape 1) : deux états locaux,
non suivis par Git, dans `tests/perf/references/` (`rendu-avant`,
`rendu-apres` : sources figées et builds ; mode d'emploi dans leur
`README.md`). Ils ont les mêmes rayons de vision et les mêmes règles : la
mesure isole les corrections de rendu. Ne pas les comparer à un build plus
récent (vision des unités +40 % depuis la passe suivante, autres règles).
`npm run build` ne les touche pas (il écrit `dist/`).

**Comparer deux états du code** : construire chacun dans son dossier
(`node node_modules/vite/bin/vite.js build --outDir <dossier> --emptyOutDir`),
les servir chacun sur un port
(`node node_modules/vite/bin/vite.js preview --outDir <dossier> --port <port> --strictPort --no-open`),
puis lancer `comparer.cjs`. Gain de **chaque** correction des coûts fixes du
rendu (G61, étape 1) : variante du build corrigé avec une correction retirée,
`apres-sans-lumieres=http://localhost:4177/|sans-lumieres` ou
`apres-sans-matrices=http://localhost:4177/|sans-matrices` (option `PATCH` de
`session-jeu.cjs`, diagnostic : jamais une référence).

**Départ sans Héros** (2026-11-23) : depuis G63, la Survie démarre sans écran de choix du Héros ni Héros de
départ. `lib.cjs` ne clique l'écran de choix que s'il apparaît (références figées) ; `session-jeu.cjs` ancre
ses scénarios (groupe, retour au village, bataille) sur le Héros de départ s'il existe, sinon 3 cases devant
l'Hôtel de ville ; aucun Héros n'est ajouté. Les références se mesurent exactement comme avant.

**Adaptations des scénarios** (à rappeler avec les chiffres) : les 20 unités
sont ajoutées sans coût ; la bataille de 14 contre 14 est artificielle et ne
représente pas une partie normale. Le reste suit les règles normales (camps,
vague 1 à 120 s de jeu, brouillard).

## Lire un résumé

Une ligne par scénario : images/s, intervalle entre images (médiane, p95, p99,
maximum, en ms), nombre d'images au-delà de 33, 50 et 100 ms, CPU par image
(médiane, p95), simulation par pas, appels de dessin et triangles de l'image
complète (toutes passes), puis les sections principales (scène, ombre,
repères, unités). Le JSON garde, par section, le temps CPU **exclusif** (une
section imbriquée est retirée de sa parente), les appels par passe WebGL, les
huit images les plus longues avec leur contenu, les tâches longues, la
mémoire et l'inventaire de la scène (objets, visibles, instanciés, lumières ;
octets **estimés**).

- Temps CPU d'une passe WebGL : temps d'**appel** (encodage des commandes),
  pas le travail du GPU.
- Temps GPU (`GPU=1`) : requêtes de temps du pilote, qui comptent aussi les
  attentes du GPU entre deux envois ; pour savoir si le GPU limite, comparer à
  une résolution réduite et à l'occupation 3D (compteurs Windows).
- Gel : intervalle long dont le JavaScript de l'image n'explique qu'une
  partie. Le reste se lit dans une trace du navigateur (ramasse-miettes,
  compilation de shaders `GetProgramiv`, attentes du GPU).
- Comparer des variantes : au moins deux passages alternés par variante,
  même taille et même cadrage ; signaler les différences de contenu (le monde
  ×32 n'est pas le monde ×20 agrandi).
