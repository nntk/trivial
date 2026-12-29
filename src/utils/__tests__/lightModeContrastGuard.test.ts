import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_ROOT = path.resolve(__dirname, '..', '..');
const COMPONENTS_DIR = path.join(SRC_ROOT, 'components');
const THEMES_CSS_PATH = path.join(SRC_ROOT, 'styles', 'themes.css');

function collectTsxFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') continue;
      collectTsxFiles(full, out);
    } else if (entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

describe('Light Mode contrast regression guard', () => {
  it('ensures every dark-only light-tint text utility used in components has a Light Mode override in themes.css', () => {
    const css = fs.readFileSync(THEMES_CSS_PATH, 'utf8');
    const lightMarker = "html[data-theme='light']";
    const startIdx = css.indexOf(lightMarker);
    expect(startIdx).toBeGreaterThan(-1);
    const lightSection = css.slice(startIdx);

    const lightTintTextRe =
      /\b(text-(?:slate|emerald|teal|cyan|amber|indigo|rose|purple|fuchsia|violet|sky|blue)-(?:50|100|200|300|400)(?:\/\d+)?)\b/g;

    const uncovered: Array<{ cls: string; file: string }> = [];
    for (const file of collectTsxFiles(COMPONENTS_DIR)) {
      const content = fs.readFileSync(file, 'utf8');
      for (const match of content.matchAll(lightTintTextRe)) {
        const cls = match[1];
        // Ignore hover:/focus:/dark: prefixed variants when checking base contrast rules
        const prefixStart = Math.max(0, (match.index ?? 0) - 10);
        const preceding = content.slice(prefixStart, match.index ?? 0);
        if (/(?:hover|focus|active|group-hover):$/.test(preceding)) continue;

        const cssSelector = '.' + cls.replace('/', '\\/');
        if (!lightSection.includes(cssSelector)) {
          uncovered.push({ cls, file: path.relative(COMPONENTS_DIR, file) });
        }
      }
    }

    const dedup = Array.from(
      new Map(uncovered.map((u) => [`${u.cls}@${u.file}`, `${u.cls} (${u.file})`])).values()
    );
    expect(dedup, `Uncovered Light Mode text classes:\n${dedup.join('\n')}`).toEqual([]);
  });

  it('ensures every dark bg-/border- utility (700..950) used in components has a Light Mode override in themes.css', () => {
    const css = fs.readFileSync(THEMES_CSS_PATH, 'utf8');
    const lightMarker = "html[data-theme='light']";
    const startIdx = css.indexOf(lightMarker);
    expect(startIdx).toBeGreaterThan(-1);
    const lightSection = css.slice(startIdx);

    const darkSurfaceRe =
      /\b((?:bg|border)-(?:slate|emerald|teal|cyan|amber|indigo|rose|purple|fuchsia|violet|sky|blue)-(?:700|800|900|950)(?:\/\d+)?)\b/g;

    const uncovered: Array<{ cls: string; file: string }> = [];
    for (const file of collectTsxFiles(COMPONENTS_DIR)) {
      const content = fs.readFileSync(file, 'utf8');
      for (const match of content.matchAll(darkSurfaceRe)) {
        const cls = match[1];
        const prefixStart = Math.max(0, (match.index ?? 0) - 12);
        const preceding = content.slice(prefixStart, match.index ?? 0);
        if (/(?:hover|focus|active|disabled|group-hover):$/.test(preceding)) continue;

        const cssSelector = '.' + cls.replace('/', '\\/');
        if (!lightSection.includes(cssSelector)) {
          uncovered.push({ cls, file: path.relative(COMPONENTS_DIR, file) });
        }
      }
    }

    const dedup = Array.from(
      new Map(uncovered.map((u) => [`${u.cls}@${u.file}`, `${u.cls} (${u.file})`])).values()
    );
    expect(dedup, `Uncovered Light Mode bg/border classes:\n${dedup.join('\n')}`).toEqual([]);
  });
});
