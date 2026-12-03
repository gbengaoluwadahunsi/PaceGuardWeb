import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: '..',
  envPrefix: ['VITE_', 'EXPO_PUBLIC_'],
  server: { port: 5173, open: false },
  build: { outDir: 'dist' },
});
