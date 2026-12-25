import { useCallback, useEffect, useState } from 'react';

export type ThemeId = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'trivial_theme';

export function loadTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') return raw;
  } catch {
    // Ignore restricted storage contexts
  }
  return 'dark';
}

export function applyTheme(theme: ThemeId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    // Match TopNavBar surface color seamlessly for Chrome Android tab tint & status bar
    meta.setAttribute('content', theme === 'light' ? '#ffffff' : '#111827');
  }
  const appleStatus = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (appleStatus) {
    appleStatus.setAttribute('content', theme === 'light' ? 'default' : 'black-translucent');
  }
}

export function saveTheme(theme: ThemeId): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function useTheme(): {
  theme: ThemeId;
  setTheme: (next: ThemeId) => void;
  toggleTheme: () => void;
} {
  const [theme, setThemeState] = useState<ThemeId>(() => loadTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== THEME_STORAGE_KEY && e.key !== null) return;
      setThemeState(loadTheme());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setTheme = useCallback((next: ThemeId) => {
    saveTheme(next);
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeId = theme === 'dark' ? 'light' : 'dark';
    saveTheme(next);
    setThemeState(next);
  }, [theme]);

  return { theme, setTheme, toggleTheme };
}

export interface ThemeRuntimePalette {
  graphBg: string;
  graphGrid: string;
  graphEdge: string;
  graphNodeLocked: string;
  graphNodeStroke: string;
  graphLabel: string;
  graphLabelMuted: string;
  canvasBg: string;
  canvasGrid: string;
  canvasInkDefault: string;
}

const FALLBACK_DARK_PALETTE: ThemeRuntimePalette = {
  graphBg: '#070b14',
  graphGrid: 'rgba(148, 163, 184, 0.08)',
  graphEdge: '#334155',
  graphNodeLocked: '#1e293b',
  graphNodeStroke: '#475569',
  graphLabel: '#e2e8f0',
  graphLabelMuted: '#94a3b8',
  canvasBg: '#0f172a',
  canvasGrid: 'rgba(148, 163, 184, 0.14)',
  canvasInkDefault: '#f8fafc'
};

const FALLBACK_LIGHT_PALETTE: ThemeRuntimePalette = {
  graphBg: '#f1f5f9',
  graphGrid: 'rgba(15, 23, 42, 0.07)',
  graphEdge: '#cbd5e1',
  graphNodeLocked: '#e2e8f0',
  graphNodeStroke: '#94a3b8',
  graphLabel: '#0f172a',
  graphLabelMuted: '#475569',
  canvasBg: '#ffffff',
  canvasGrid: 'rgba(15, 23, 42, 0.09)',
  canvasInkDefault: '#0f172a'
};

/** Reads resolved SVG/Canvas theme colors from CSS variables on `<html>`. */
export function getThemeRuntimePalette(theme?: ThemeId): ThemeRuntimePalette {
  const fallback = theme === 'light' ? FALLBACK_LIGHT_PALETTE : FALLBACK_DARK_PALETTE;
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return fallback;
  }
  const style = window.getComputedStyle(document.documentElement);
  const read = (name: string, fb: string) => style.getPropertyValue(name).trim() || fb;
  return {
    graphBg: read('--graph-bg', fallback.graphBg),
    graphGrid: read('--graph-grid', fallback.graphGrid),
    graphEdge: read('--graph-edge', fallback.graphEdge),
    graphNodeLocked: read('--graph-node-locked', fallback.graphNodeLocked),
    graphNodeStroke: read('--graph-node-stroke', fallback.graphNodeStroke),
    graphLabel: read('--graph-label', fallback.graphLabel),
    graphLabelMuted: read('--graph-label-muted', fallback.graphLabelMuted),
    canvasBg: read('--canvas-bg', fallback.canvasBg),
    canvasGrid: read('--canvas-grid', fallback.canvasGrid),
    canvasInkDefault: read('--canvas-ink-default', fallback.canvasInkDefault)
  };
}
