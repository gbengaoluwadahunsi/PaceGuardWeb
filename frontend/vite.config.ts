import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function localPath(relative: string): string {
  return decodeURIComponent(new URL(relative, import.meta.url).pathname).replace(
    /^\/([A-Za-z]:)/,
    '$1'
  );
}

const sdkDir = localPath('../backend/src/sdk');
const zodDir = localPath('./node_modules/zod');

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@sdk': sdkDir,
      zod: zodDir,
    },
  },
  server: {
    fs: { allow: ['..'] },
  },
  envDir: '.',
  envPrefix: ['VITE_', 'EXPO_PUBLIC_'],
  build: { outDir: 'dist' },
});
