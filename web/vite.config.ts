import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: '..',
  envPrefix: ['VITE_', 'EXPO_PUBLIC_'],
  server: {
    port: 5173,
    open: false,
    proxy: {
      '/alpaca-paper': {
        target: 'https://paper-api.alpaca.markets',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/alpaca-paper/, ''),
      },
      '/mt5-bridge': {
        target: 'http://127.0.0.1:4017',
        changeOrigin: false,
        rewrite: (path) => path.replace(/^\/mt5-bridge/, ''),
      },
    },
  },
  build: { outDir: 'dist' },
});
