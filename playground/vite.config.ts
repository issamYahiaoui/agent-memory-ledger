import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// A static site: the service's TypeScript (../src) is bundled for the browser and runs on PGlite.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // PGlite loads its WebAssembly and data files itself; the dev server must not pre-bundle it.
  optimizeDeps: { exclude: ['@electric-sql/pglite', '@electric-sql/pglite-pgvector'] },
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2023', chunkSizeWarningLimit: 2048 },
});
