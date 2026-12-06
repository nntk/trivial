import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Strips redundant legacy `.woff` and `.ttf` fallbacks from KaTeX's stylesheet so
 * `vite-plugin-singlefile` only base64-inlines `.woff2` fonts (universally supported
 * across the `es2020` build target), saving ~1.1 MB of dead CSS bytes.
 */
function stripLegacyKatexFonts(): Plugin {
  return {
    name: 'strip-legacy-katex-fonts',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replace(/\\/g, '/').endsWith('katex/dist/katex.min.css')) return null;
      const trimmed = code.replace(
        /,url\(fonts\/[^)]+\.(?:woff|ttf)\)\s*format\(["'](?:woff|truetype)["']\)/g,
        ''
      );
      return { code: trimmed, map: null };
    }
  };
}

/**
 * Stamps dist/sw.js with a content hash of dist/index.html, manifest, icons, and sw.js
 * itself so every build (including SW-only changes) invalidates stale PWA caches
 * automatically, then mirrors the built artifacts to the repo root for local offline
 * `file://` use and E2E testing (skipped on CI; all root-mirrored outputs are gitignored).
 */
function stampSwAndMirrorToRoot(): Plugin {
  return {
    name: 'stamp-sw-and-mirror-to-root',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const builtHtml = path.join(distDir, 'index.html');
      if (!fs.existsSync(builtHtml)) return;

      const hash = crypto.createHash('sha256');
      for (const rel of ['index.html', 'manifest.webmanifest', 'sw.js']) {
        const p = path.join(distDir, rel);
        if (fs.existsSync(p)) {
          hash.update(rel);
          hash.update(fs.readFileSync(p));
        }
      }
      const distIcons = path.join(distDir, 'icons');
      if (fs.existsSync(distIcons)) {
        for (const iconName of fs.readdirSync(distIcons).sort()) {
          const iconPath = path.join(distIcons, iconName);
          if (fs.statSync(iconPath).isFile()) {
            hash.update(`icons/${iconName}`);
            hash.update(fs.readFileSync(iconPath));
          }
        }
      }
      const buildHash = hash.digest('hex').slice(0, 10);

      const distSw = path.join(distDir, 'sw.js');
      if (fs.existsSync(distSw)) {
        const rawSw = fs.readFileSync(distSw, 'utf8');
        if (!rawSw.includes('__TRIVIAL_BUILD_HASH__')) {
          throw new Error('dist/sw.js is missing the __TRIVIAL_BUILD_HASH__ placeholder.');
        }
        const swContent = rawSw.replace(/__TRIVIAL_BUILD_HASH__/g, buildHash);
        fs.writeFileSync(distSw, swContent, 'utf8');
      }

      if (process.env.CI) return;

      for (const file of ['index.html', 'manifest.webmanifest', 'sw.js']) {
        const src = path.join(distDir, file);
        const dest = path.resolve(__dirname, file);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, dest);
        }
      }

      const rootIcons = path.resolve(__dirname, 'icons');
      if (fs.existsSync(distIcons)) {
        fs.rmSync(rootIcons, { recursive: true, force: true });
        fs.cpSync(distIcons, rootIcons, { recursive: true, force: true });
      }
    }
  };
}

export default defineConfig({
  base: './',
  root: path.resolve(__dirname, 'src'),
  publicDir: path.resolve(__dirname, 'src', 'public'),
  cacheDir: path.resolve(__dirname, 'node_modules', '.vite'),
  resolve: {
    alias: {
      '@content': path.resolve(__dirname, 'content')
    }
  },
  css: {
    postcss: __dirname
  },
  server: {
    fs: {
      allow: [__dirname]
    }
  },
  plugins: [stripLegacyKatexFonts(), react(), viteSingleFile(), stampSwAndMirrorToRoot()],
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    target: 'es2020'
  }
});
