import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/web',
  publicDir: 'public',
  plugins: [preact()],
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
    target: 'es2022',
  },
  server: {
    // `npm run dev:web` für schnelles UI-Arbeiten; API kommt vom laufenden `wrangler dev`
    proxy: { '/api': 'http://localhost:8787' },
  },
});
