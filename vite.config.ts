import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { transformSync } from 'esbuild';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs still resolve in production builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
      // Emits a 100% self-contained single-file index.html (HTML/CSS/JS all inline, zero external requests)
      // ready for direct upload to Douyin XiaoZhan (抖音小站).
      {
        name: 'emit-douyin-singlefile',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          const distHtmlPath = path.join(distDir, 'index.html');
          if (!fs.existsSync(distHtmlPath)) return;

          let html = fs.readFileSync(distHtmlPath, 'utf-8');

          // Inline all stylesheet <link> tags
          html = html.replace(
            /<link\s+[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
            (_match, href: string) => {
              const assetPath = path.join(distDir, href.replace(/^\//, ''));
              if (!fs.existsSync(assetPath)) return '';
              const css = fs.readFileSync(assetPath, 'utf-8').replace(/<\/style>/gi, '<\\/style>');
              return `<style>${css}</style>`;
            }
          );

          // Inline all module <script src="..."> tags as classic IIFE placed before </body> so #root exists
          const inlinedScripts: string[] = [];
          html = html.replace(
            /<script\s+[^>]*src=["']([^"']+)["'][^>]*><\/script>/gi,
            (_match, src: string) => {
              const assetPath = path.join(distDir, src.replace(/^\//, ''));
              if (!fs.existsSync(assetPath)) return '';
              const rawJs = fs.readFileSync(assetPath, 'utf-8');
              const iife = transformSync(rawJs, {
                format: 'iife',
                target: 'es2020',
                minify: true,
              }).code.replace(/<\/script>/gi, '<\\/script>');
              inlinedScripts.push(`<script>${iife}</script>`);
              return '';
            }
          );

          // Strip any modulepreload hints left by Vite
          html = html.replace(/<link\s+[^>]*rel=["']modulepreload["'][^>]*>/gi, '');

          if (inlinedScripts.length > 0) {
            const scriptBlock = `${inlinedScripts.join('\n')}\n</body>`;
            html = html.replace('</body>', () => scriptBlock);
          }

          const outDir = path.resolve(__dirname, 'douyin-package');
          fs.mkdirSync(outDir, { recursive: true });
          fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf-8');

          // Also expose in dist/douyin-index.html for direct preview verification
          fs.writeFileSync(path.join(distDir, 'douyin-index.html'), html, 'utf-8');
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
