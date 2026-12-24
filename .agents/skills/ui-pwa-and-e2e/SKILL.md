---
name: ui-pwa-and-e2e
description: >-
  Modify Trivial React/TypeScript components (src/components/), 4-locale UI
  dictionaries (src/i18n/), onboarding guide and spotlight UI tour (data-tour),
  code-split Vite and PWA Service Worker packaging (vite.config.ts, src/public/sw.js),
  or run Vitest and headless Edge CDP E2E tests (tests/e2e.ts). Activate when
  editing src/, vite.config.ts, or tests/.
---

# Frontend UI, i18n, PWA & Headless E2E Runbook

## 1. UI Translations (`src/i18n/{de,en,fr,it}.json`)

- Unlike `content/` (where `de` can be authored before overlays), **UI strings in `src/i18n/` require immediate 100% 4-locale parity** across `de.json`, `en.json`, `fr.json`, and `it.json`.
- Interpolation placeholders (`{count}`, `{title}`, etc.) must match identically across all four locales.
- Never use `ß` or `ẞ` in any locale file (Swiss German `ss` is enforced by `tools/validate.ts`).

## 2. Onboarding Study Guide & Spotlight UI Tour Sync Contract

Whenever you **add, rename, move, or remove** a top-level view, study mode, header control, course switcher behavior, or keyboard shortcut, update all four pieces in the same change:

1. **Study Guide Modal** (`src/components/OnboardingGuideModal.tsx`): Keep the 3 pillars (*Purpose & Why*), 5-step study loop (*How to Study*), UI map grid, and keyboard shortcuts accurate.
2. **Interactive Spotlight Tour** (`src/components/UiTourOverlay.tsx`): Keep `UI_TOUR_STEPS` selectors aligned with `data-tour="..."` attributes in `src/components/TopNavBar.tsx` and `src/components/AtelierView.tsx`. Never remove or rename a `data-tour` attribute without updating `UI_TOUR_STEPS`.
3. **4-Locale Guide/Tour Keys** (`src/i18n/{de,en,fr,it}.json`): Update all `guide*` and `tour*` keys across all four locales.
4. **Non-Blocking First-Visit Contract**: Keep first-visit onboarding as a non-blocking strip/banner (never an auto-opened modal) so new users and clean-storage E2E runs (`localStorage.clear()`) can interact with the Atelier immediately.

## 3. Code-Split Vite & Offline PWA Packaging

- **Edit sources, never build outputs:** Edit `src/index.html`, `src/public/sw.js`, `src/public/manifest.webmanifest`, and `src/public/icons/*`. Never edit `dist/*`.
- **Service Worker Stamp Placeholders:** `src/public/sw.js` must preserve both `__TRIVIAL_BUILD_HASH__` and `__TRIVIAL_PRECACHE_URLS__`. During `vite build`, `stampServiceWorker()` in `vite.config.ts` hashes every emitted asset in `dist/` and stamps the full precache URL list (HTML, JS/CSS/woff2 chunks, manifest, icons) into `dist/sw.js` so all lazy views and locale chunks work 100% offline.
- **Lazy Loading Rules:** Keep `TopNavBar`, `AtelierView`, and `DiscoveryDrawer` eager in `src/App.tsx`; keep secondary views/drawers (`TheoremGraph`, `ExerciseLab`, `BossRoster`, `BossArena`, `MasteryDashboard`, `AiTutorDrawer`, `OnboardingGuideModal`, `UiTourOverlay`) lazy-loaded via `React.lazy`. Non-`de` curriculum overlays load lazily via `ensureCurriculumLocaleLoaded(locale)` in `src/data/courses.ts`.

## 4. Verification Pyramid (Validate -> Unit -> Build -> Headless Edge CDP E2E)

Always rebuild before running E2E so `dist/` reflects your latest `src/` and `content/` edits:

```powershell
# 1. Validate i18n parity, overlays & curriculum (Node 22 TS)
tools\npm.cmd run validate:stats

# 2. Strict TypeScript check & Vitest unit suites (src/utils/__tests__/*.test.ts)
tools\npm.cmd run typecheck
tools\npm.cmd test

# 3. Build code-split dist/ PWA & stamp full precache manifest into dist/sw.js
tools\npm.cmd run build

# 4. Run pure Node 22 headless Edge/Chromium CDP E2E verification against dist/
tools\npm.cmd run test:e2e
```

*(Note: `tests/e2e.ts` binds a local loopback HTTP port and launches headless Microsoft Edge/Chromium via WebSocket CDP. In restricted terminal sandboxes on Windows where browser spawning or loopback WebSockets are blocked, re-run `tools\npm.cmd run test:e2e` with `BypassSandbox: true`.)*
