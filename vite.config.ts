import { defineConfig } from 'vite';

export default defineConfig({
  server: { hmr: false },
  build: {
    rollupOptions: {
      output: {
        manualChunks: { engine: ['@babylonjs/core', '@babylonjs/loaders'] }
      }
    }
  }
});
