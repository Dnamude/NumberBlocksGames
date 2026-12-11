import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: false,
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three') || id.includes('node_modules\\three')) {
            return 'three';
          }
          if (id.includes('node_modules/postprocessing') || id.includes('node_modules\\postprocessing')) {
            return 'postprocessing';
          }
          if (id.includes('@dimforge/rapier3d-compat')) {
            return 'rapier';
          }
          return undefined;
        },
      },
    },
  },
});
