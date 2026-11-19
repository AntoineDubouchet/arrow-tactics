import { defineConfig } from 'vite';

// `npm run dev` : navigateur (onglet ouvert automatiquement).
// `npm run desktop:dev` : fenetre Windows (Tauri, src-tauri/) ; Tauri lance Vite en mode `desktop` :
// pas d'onglet navigateur, port 1420 impose (devUrl de src-tauri/tauri.conf.json : le navigateur peut
// garder son propre serveur sur 5173 en meme temps), console conservee
// pour lire les erreurs de compilation Rust. Le dossier src-tauri/ (dont target/, la compilation
// Rust) n'est jamais surveille par Vite.
export default defineConfig(({ mode }) => {
  const desktop = mode === 'desktop';
  return {
    base: './',
    clearScreen: !desktop,
    server: {
      open: !desktop,
      ...(desktop ? { port: 1420, strictPort: true } : {}),
      watch: { ignored: ['**/src-tauri/**'] },
    },
  };
});
