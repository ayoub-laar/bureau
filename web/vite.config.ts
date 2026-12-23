import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Écoute en local uniquement : l'app ne doit jamais être exposée sur l'internet public.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/*.sqlite*'] },
    // Le journal (HTTP et WebSocket du direct) vient du serveur Node.
    proxy: {
      '/api': { target: 'http://127.0.0.1:8787', ws: true },
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    target: 'es2022',
    // Un seul paquet (scène, interface, schémas du journal) : environ 2 Mo, 0,66 Mo en gzip.
    chunkSizeWarningLimit: 2400,
  },
});
