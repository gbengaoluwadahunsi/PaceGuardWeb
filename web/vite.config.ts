import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  envDir: command === 'serve' ? '..' : '.',
  envPrefix: command === 'serve' ? ['VITE_', 'EXPO_PUBLIC_'] : ['VITE_'],
  server: { port: 5173, open: false },
  build: { outDir: 'dist' },
}));
