import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

const FRONTEND_DIR = import.meta.dirname ?? path.resolve(process.cwd(), 'frontend');
const ROOT_DIR = path.resolve(FRONTEND_DIR, '..');

export default defineConfig(() => {
  return {
    root: FRONTEND_DIR,
    plugins: [
      react(),
      tailwindcss(),
      // Copies frontend/src/assets into frontend/dist/src/assets so root-relative
      // URLs like "/src/assets/images/..." resolve cleanly in production builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(FRONTEND_DIR, 'dist');
          const srcAssets = path.resolve(FRONTEND_DIR, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    build: {
      outDir: path.resolve(FRONTEND_DIR, 'dist'),
      emptyOutDir: true,
      target: 'es2022',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) {
              return 'vendor-charts';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
              return 'vendor-react';
            }
            if (id.includes('shared/theme-catalog')) {
              return 'theme-catalog';
            }
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(FRONTEND_DIR, 'src'),
        '@shared': path.resolve(ROOT_DIR, 'shared'),
      },
    },
    server: {
      fs: {
        allow: [FRONTEND_DIR, ROOT_DIR],
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
