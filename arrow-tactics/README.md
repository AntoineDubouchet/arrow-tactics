# Arrow Tactics

Arrow Tactics est un prototype de roguelite tactique de survie à vagues. Le
joueur y construit son armée, puis intervient directement dans la bataille
avec sa Baliste et ses sorts.

Il est développé avec **Three.js**, **TypeScript** et **Vite**.

**Statut** : prototype en développement actif. Le jeu évolue encore beaucoup,
et aucune version n'a été publiée.

## Organisation du dépôt

Le projet npm se trouve dans ce dossier, `arrow-tactics/`. La documentation du
projet est rangée un niveau au-dessus, dans `../docs/`.

Toutes les commandes npm ci-dessous se lancent depuis `arrow-tactics/`.

## Prérequis

- **Node.js** avec **npm**. La version de Vite utilisée actuellement demande
  Node.js 20.19 ou plus récent, ou 22.12 ou plus récent. Cette exigence suivra
  les mises à jour des outils.
- **Git**, seulement pour cloner le dépôt.

## Installation et lancement

```bash
npm install       # installe les dépendances (à faire une première fois)
npm run dev       # lance le serveur de développement ; l'adresse s'affiche dans le terminal
```

## Version fenêtre Windows (Tauri 2)

Le même jeu, avec le même code et les mêmes assets, tourne aussi dans sa propre
fenêtre Windows. Le dossier `src-tauri/` contient la partie Windows.

Prérequis, en plus de Node.js :

- **Rust** avec la cible `x86_64-pc-windows-msvc`, installé par rustup
  (<https://rustup.rs>) ;
- **Visual Studio 2022** (ou Build Tools) avec la charge « Développement
  Desktop en C++ » **et** un **SDK Windows 10 ou 11** coché dans les
  composants ;
- **WebView2**, déjà présent sur Windows 10 et 11 à jour.

Depuis l'invite de commandes Windows (`cmd.exe`), dans ce dossier
`arrow-tactics\` :

```bat
npm run desktop:dev
npm run desktop:build
```

- `npm run desktop:dev` ouvre la fenêtre du jeu branchée sur le serveur Vite :
  une modification du code TypeScript s'y recharge comme dans le navigateur.
- `npm run desktop:build` construit le jeu puis l'exécutable de test, qui
  embarque tous les fichiers de `dist/` et se lance sans serveur :
  `src-tauri\target\release\arrow-tactics.exe` (double-clic).
- La première compilation Rust est longue, plusieurs minutes ; les suivantes
  sont beaucoup plus rapides.
- Si la compilation s'arrête sur « Une stratégie de contrôle d'application a
  bloqué ce fichier » (os error 4551), c'est le **Contrôle intelligent des
  applications** de Windows 11. Il refuse `build_script_build.exe`, les petits
  programmes que Rust compile puis exécute pour préparer certaines
  bibliothèques avant de les compiler, et il refuserait de même
  `arrow-tactics.exe`, qui n'a pas de signature reconnue. Désactiver cette
  protection est un choix du propriétaire du PC, pas un prérequis du jeu.
  Avec la protection active, on compile dans un environnement séparé, par
  exemple une machine virtuelle Windows ; pour lancer l'exécutable sur un PC
  protégé, il doit être signé par un certificat d'une autorité du programme
  de racines de confiance de Microsoft (un certificat auto-signé ne suffit
  pas).
- `npm run dev` reste la version navigateur.

## Vérification

```bash
npm run build     # vérifie les types (tsc --noEmit) puis construit le jeu dans dist/
npm run preview   # facultatif : sert localement le résultat du build
```

Il n'existe actuellement **aucun script de tests automatisés**. `npm run build`
est la seule vérification automatique.

## Structure

```
arrow-tactics/
  index.html      page d'entrée
  src/            code du jeu (simulation, rendu, interface, éditeur de maps)
  public/         modèles 3D et textures, copiés tels quels dans le build
  src-tauri/      fenêtre Windows (Tauri 2) ; target/ (compilation Rust) est ignoré par Git
```

## Documentation

- [État actuel du jeu](../docs/CURRENT_STATE.md)
- [Game design : vision et principes](../docs/GAME_DESIGN.md)
- [Architecture du code](../docs/ARCHITECTURE.md)
- [Roadmap](../docs/ROADMAP.md)
- [Problèmes connus](../docs/KNOWN_ISSUES.md)
- [Éditeur de maps](../docs/EDITOR.md)
- [Assets : provenance, droits, conventions](../docs/ASSETS.md)
- [Décisions de design et leur statut](../docs/DESIGN_DECISIONS.md)
