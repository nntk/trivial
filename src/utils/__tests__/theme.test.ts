import { beforeEach, describe, expect, it } from 'vitest';
import {
  THEME_STORAGE_KEY,
  getThemeRuntimePalette,
  loadTheme,
  saveTheme
} from '../theme';

function createMockLocalStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    }
  };
}

describe('theme persistence & runtime palette', () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: Storage }).localStorage =
      createMockLocalStorage() as unknown as Storage;
  });

  it('defaults to dark theme and falls back cleanly on invalid stored values', () => {
    expect(loadTheme()).toBe('dark');
    localStorage.setItem(THEME_STORAGE_KEY, 'neon-invalid');
    expect(loadTheme()).toBe('dark');
  });

  it('persists and reloads dark and light themes', () => {
    saveTheme('light');
    expect(loadTheme()).toBe('light');
    saveTheme('dark');
    expect(loadTheme()).toBe('dark');
  });

  it('provides distinct fallback SVG/Canvas palettes for dark and light themes', () => {
    const dark = getThemeRuntimePalette('dark');
    const light = getThemeRuntimePalette('light');
    expect(dark.canvasBg).not.toBe(light.canvasBg);
    expect(dark.canvasInkDefault).not.toBe(light.canvasInkDefault);
    expect(dark.graphBg).not.toBe(light.graphBg);
  });
});
