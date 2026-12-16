import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const sdkDir = decodeURIComponent(new URL('../backend/src/sdk', import.meta.url).pathname).replace(
  /^\/([A-Za-z]:)/,
  '$1'
);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@sdk': sdkDir,
    },
  },
  server: {
    fs: { allow: ['..'] },
  },
  envDir: '.',
  envPrefix: ['VITE_', 'EXPO_PUBLIC_'],
  build: { outDir: 'dist' },
});
