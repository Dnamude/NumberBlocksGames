import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  base: './',
  define: {
    'import.meta.env.VITE_EDITION': JSON.stringify('desktop'),
  },
  server: {
    host: '0.0.0.0',
    port: 5174,
    strictPort: false,
  },
  build: {
    outDir: 'dist-desktop',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: path.resolve(__dirname, 'desktop.html'),
    },
  },
});
