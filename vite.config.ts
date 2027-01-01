import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Strips redundant legacy `.woff` and `.ttf` fallbacks from KaTeX's stylesheet so
 * only modern `.woff2` fonts are emitted into `dist/assets/` (saving ~1.1 MB).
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
 * Strips inline `verification.leanSource` strings from bundled canonical exercise/boss JSONs
 * during Vite builds so ~212 KB of Lean source loads strictly on demand via `leanSources.ts`
 * (`content-lean-sources-*`), leaving canonical JSONs on disk untouched for CI receipt checks.
 */
function stripInlineLeanSource(): Plugin {
  return {
    name: 'strip-inline-lean-source',
    enforce: 'pre',
    transform(code, id) {
      const norm = id.replace(/\\/g, '/');
      if (
        !norm.includes('/content/') ||
        norm.includes('/locales/') ||
        !(norm.includes('/exercises/') || norm.endsWith('/bosses.json')) ||
        !norm.endsWith('.json')
      ) {
        return null;
      }
      if (!code.includes('"leanSource"')) return null;
      const data = JSON.parse(code) as {
        exercises?: Array<{ verification?: { leanSource?: string } }>;
        bosses?: Array<{ verification?: { leanSource?: string } }>;
      };
      let changed = false;
      for (const item of [...(data.exercises || []), ...(data.bosses || [])]) {
        if (item?.verification && typeof item.verification.leanSource === 'string' && item.verification.leanSource) {
          item.verification.leanSource = '';
          changed = true;
        }
      }
      return changed ? { code: JSON.stringify(data), map: null } : null;
    }
  };
}

function collectDistFiles(dir: string, rootDir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectDistFiles(full, rootDir, out);
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, full).replace(/\\/g, '/');
      if (rel === 'sw.js' || rel.endsWith('.map')) continue;
      out.push(rel);
    }
  }
  return out;
}

/**
 * Stamps `dist/sw.js` with:
 * - `__TRIVIAL_BUILD_HASH__`: SHA-256 content hash over all emitted assets and `sw.js`
 * - `__TRIVIAL_PRECACHE_URLS__`: JSON array of eager shell/DE/font/icon files in `dist/` (excluding optional non-DE locale & Lean source chunks)
 * - `__TRIVIAL_VALID_ASSETS__`: JSON array of all current hashed assets for multi-tab-safe cache pruning
 */
function stampServiceWorker(): Plugin {
  return {
    name: 'stamp-service-worker',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const distSw = path.join(distDir, 'sw.js');
      if (!fs.existsSync(path.join(distDir, 'index.html')) || !fs.existsSync(distSw)) return;

      const relFiles = collectDistFiles(distDir, distDir).sort();
      const hash = crypto.createHash('sha256');
      for (const rel of relFiles) {
        hash.update(rel);
        hash.update(fs.readFileSync(path.join(distDir, rel)));
      }
      const rawSw = fs.readFileSync(distSw, 'utf8');
      hash.update('sw.js');
      hash.update(rawSw);
      const buildHash = hash.digest('hex').slice(0, 10);

      if (!rawSw.includes('__TRIVIAL_BUILD_HASH__')) {
        throw new Error('dist/sw.js is missing the __TRIVIAL_BUILD_HASH__ placeholder.');
      }
      if (!rawSw.includes('__TRIVIAL_PRECACHE_URLS__')) {
        throw new Error('dist/sw.js is missing the __TRIVIAL_PRECACHE_URLS__ placeholder.');
      }
      if (!rawSw.includes('__TRIVIAL_VALID_ASSETS__')) {
        throw new Error('dist/sw.js is missing the __TRIVIAL_VALID_ASSETS__ placeholder.');
      }

      const isOptionalLazyChunk = (rel: string) =>
        /^assets\/(?:content-locale-(?:core-|details-)?|ui-locale-)(?:en|fr|it)-/.test(rel) ||
        /^assets\/content-lean-sources-/.test(rel);
      const precacheUrls = relFiles
        .filter((rel) => !isOptionalLazyChunk(rel))
        .map((rel) => `./${rel}`);
      const validAssetUrls = relFiles
        .filter((rel) => /^assets\/.+-[A-Za-z0-9_-]{6,}\.(?:js|css|woff2)$/.test(rel))
        .map((rel) => `./${rel}`);
      const swContent = rawSw
        .replace(/__TRIVIAL_BUILD_HASH__/g, () => buildHash)
        .replace('__TRIVIAL_PRECACHE_URLS__', () => JSON.stringify(precacheUrls, null, 2))
        .replace('__TRIVIAL_VALID_ASSETS__', () => JSON.stringify(validAssetUrls, null, 2));
      fs.writeFileSync(distSw, swContent, 'utf8');
    }
  };
}

/**
 * Injects a strict Content-Security-Policy meta tag into the production `dist/index.html`
 * (keeping dev HMR unaffected since Vite React Refresh uses an inline dev preamble).
 */
function injectProductionCsp(): Plugin {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https: http://localhost:* http://127.0.0.1:*",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'"
  ].join('; ');
  return {
    name: 'inject-production-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return {
          html,
          tags: [
            {
              tag: 'meta',
              attrs: { 'http-equiv': 'Content-Security-Policy', content: csp },
              injectTo: 'head-prepend'
            }
          ]
        };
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
  plugins: [stripLegacyKatexFonts(), stripInlineLeanSource(), injectProductionCsp(), react(), stampServiceWorker()],
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    target: 'es2020',
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (norm.includes('/factory/lean_project/Generated/')) {
            return 'content-lean-sources';
          }
          if (norm.includes('/node_modules/react-dom/') || norm.includes('/node_modules/react/')) {
            return 'vendor-react';
          }
          if (norm.includes('/node_modules/framer-motion/')) {
            return 'vendor-motion';
          }
          if (norm.includes('/node_modules/katex/')) {
            return 'vendor-katex';
          }
          if (norm.includes('/node_modules/d3-force/')) {
            return 'vendor-d3';
          }
          if (norm.includes('/node_modules/lucide-react/')) {
            return 'vendor-icons';
          }
          if (norm.includes('/src/i18n/en.json')) {
            return 'ui-locale-en';
          }
          if (norm.includes('/src/i18n/fr.json')) {
            return 'ui-locale-fr';
          }
          if (norm.includes('/src/i18n/it.json')) {
            return 'ui-locale-it';
          }
          for (const loc of ['en', 'fr', 'it'] as const) {
            if (norm.includes('/content/') && norm.includes(`/locales/${loc}/`)) {
              if (
                norm.includes('/exercises/') ||
                norm.endsWith('/counterexamples.json') ||
                norm.endsWith('/bosses.json')
              ) {
                return `content-locale-details-${loc}`;
              }
              return `content-locale-core-${loc}`;
            }
          }
          const courseSlugMatch = norm.match(/\/content\/([^/]+)\//);
          const courseSlug = courseSlugMatch ? courseSlugMatch[1] : 'shared';
          if (
            norm.includes('/content/') &&
            !norm.includes('/locales/') &&
            (norm.includes('/exercises/') ||
              norm.endsWith('/counterexamples.json') ||
              norm.endsWith('/bosses.json'))
          ) {
            return `content-details-de-${courseSlug}`;
          }
          if (
            norm.includes('/content/') &&
            !norm.includes('/locales/') &&
            (norm.includes('/stages/') || norm.endsWith('/course.json'))
          ) {
            return `content-core-de-${courseSlug}`;
          }
          return undefined;
        }
      }
    }
  }
});
