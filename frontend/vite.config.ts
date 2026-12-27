import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ['maplibre-gl'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules/deck.gl') || id.includes('node_modules/@deck.gl')) {
            return 'vendor-deckgl';
          }
          if (id.includes('node_modules/three')) {
            return 'vendor-three';
          }
          if (id.includes('node_modules/recharts')) {
            return 'vendor-recharts';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
        },
      },
    },
    chunkSizeWarningLimit: 1000,
  },
  server: {
    port: 5173,
    fs: { allow: ['.', '../backend-ts/engine/municipal_geometry.ts', '../backend-ts/engine/terrain_screen.ts', '../backend-ts/engine/station_search.ts'] },
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/city': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/cities': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})

