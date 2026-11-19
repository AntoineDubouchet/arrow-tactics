// Fenetre Windows d'Arrow Tactics (Tauri 2). Le jeu lui-meme est le meme code Three.js/Vite que la
// version navigateur : en developpement, la fenetre charge le serveur Vite (devUrl) ; dans
// l'executable, elle sert les fichiers de `dist/` embarques a la compilation (frontendDist).
// Le confinement du curseur est pilote depuis le jeu (src/ui/desktopWindow.ts).
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .run(tauri::generate_context!())
    .expect("erreur au lancement de la fenetre Arrow Tactics");
}
