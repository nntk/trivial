---
name: ui-pwa-and-e2e
description: >-
  Modify Trivial React/TypeScript components (src/components/), 4-locale UI
  dictionaries (src/i18n/), Light Mode theme overrides (src/styles/themes.css),
  onboarding guide and spotlight UI tour (data-tour), code-split Vite and PWA
  Service Worker packaging (vite.config.ts, src/public/sw.js), or run Vitest
  and headless Edge CDP E2E tests (tests/e2e.ts). Activate when editing src/,
  vite.config.ts, or tests/.
---

# Frontend UI, Theme, i18n, PWA & Headless E2E Runbook

## 1. UI Translations (`src/i18n/{de,en,fr,it}.json` & `UiTextMap`)

- Unlike `content/` (where `de` can be authored before overlays), **UI strings in `src/i18n/` require immediate 100% 4-locale parity** across `de.json`, `en.json`, `fr.json`, and `it.json`.
- `src/i18n/index.ts` derives strict `UiTextMap = typeof de` and lazy-loads `en`/`fr`/`it` UI chunks via `ensureUiLocaleLoaded(locale)` (`ui-locale-{en,fr,it}`).
- Interpolation placeholders (`{count}`, `{title}`, etc.) must match identically across all four locales.
- Never use `ß` or `ẞ` in any locale file (Swiss German `ss` is enforced by `tools/validate.ts` and `.agents/hooks/guard.ts`).

## 2. Light Mode Contrast Regression Guard (`src/styles/themes.css`)

- `src/utils/__tests__/lightModeContrastGuard.test.ts` scans all `src/components/**/*.tsx` files and **fails `npm test`** if any dark-only utility lacks a Light Mode override under `html[data-theme='light']` in `src/styles/themes.css`:
  - Light-tint text classes: `text-{slate,emerald,teal,cyan,amber,indigo,rose,purple,fuchsia,violet,sky,blue}-{50,100,200,300,400}(/<opacity>)?`
  - Dark surface/border classes: `{bg,border}-{slate,emerald,teal,cyan,amber,indigo,rose,purple,fuchsia,violet,sky,blue}-{700,800,900,950}(/<opacity>)?`
- Whenever introducing a new Tailwind color utility in components, add its corresponding override in `src/styles/themes.css` and run `tools\npm.cmd test`.

## 3. Onboarding Study Guide & Spotlight UI Tour Sync Contract

Whenever you **add, rename, move, or remove** a top-level view, study mode, header control, course switcher behavior, or keyboard shortcut, update all four pieces in the same change:

1. **Study Guide Modal** (`src/components/OnboardingGuideModal.tsx`): Keep the 3 pillars (*Purpose & Why*), 5-step study loop (*How to Study*), UI map grid, and keyboard shortcuts accurate.
2. **Interactive Spotlight Tour** (`src/components/UiTourOverlay.tsx`): Keep `UI_TOUR_STEPS` selectors aligned with `data-tour="..."` attributes in `src/components/TopNavBar.tsx` and `src/components/AtelierView.tsx`. Never remove or rename a `data-tour` attribute without updating `UI_TOUR_STEPS`.
3. **4-Locale Guide/Tour Keys** (`src/i18n/{de,en,fr,it}.json`): Update all `guide*` and `tour*` keys across all four locales.
4. **Non-Blocking First-Visit Contract**: Keep first-visit onboarding as a non-blocking strip/banner (never an auto-opened modal) so new users and clean-storage E2E runs (`localStorage.clear()`) interact with the Atelier immediately.

## 4. Code-Split Vite, CSP & Offline PWA Packaging

- **Edit sources, never build outputs:** Edit `src/index.html`, `src/public/sw.js`, `src/public/theme-init.js`, `src/public/manifest.webmanifest`, and `src/public/icons/*`. Never edit `dist/*`.
- **Service Worker Stamp Placeholders (`src/public/sw.js`):** Must preserve all three placeholders stamped by `stampServiceWorker()` in `vite.config.ts`:
  - `__TRIVIAL_BUILD_HASH__`
  - `__TRIVIAL_PRECACHE_URLS__` (eager shell + `de` core/details + fonts/icons)
  - `__TRIVIAL_VALID_ASSETS__` (all emitted hashed assets including optional lazy chunks, used for multi-tab-safe cache pruning)
- **Production CSP (`injectProductionCsp()` in `vite.config.ts`):** Injects `script-src 'self'`, `object-src 'none'`, `form-action 'none'` into `dist/index.html`. Never add inline `<script>` tags to `src/index.html` (pre-paint theme init lives in external `src/public/theme-init.js`).
- **Build Optimizations & Lazy Loading Boundaries:**
  - `stripLegacyKatexFonts()` strips legacy `.woff`/`.ttf` KaTeX fonts (keeping `.woff2`).
  - `stripInlineLeanSource()` strips inline `leanSource` from bundled JSONs so Lean code loads lazily via `src/data/leanSources.ts`.
  - Keep `TopNavBar`, `AtelierView`, and `DiscoveryDrawer` eager.
  - Keep secondary views lazy in `src/components/shared/AppViewRouter.tsx` (`BossRoster`, `BossArena`, `ExerciseLab`, `MasteryDashboard`, `TheoremGraph`), secondary overlays lazy in `src/components/shared/AppOverlayHost.tsx` (`JustificationGateModal`, `TodaySessionRunner`, `SyncSettingsModal`, `AiTutorDrawer`, `OnboardingGuideModal`, `UiTourOverlay`), and pure-SVG labs lazy in `src/components/visuals/VisualLabHost.tsx`.

## 5. Verification Pyramid (Validate -> Lint/Typecheck -> Unit -> Build -> Headless Edge CDP E2E)

Always rebuild before running E2E so `dist/` reflects your latest `src/` and `content/` edits:

```powershell
# 1. Validate i18n parity, overlays, KaTeX & curriculum + Lean receipt sync
tools\npm.cmd run validate:stats
tools\npm.cmd run verify:lean:receipts

# 2. ESLint + strict TypeScript checks (browser + Node 22 tools/tests/hooks)
tools\npm.cmd run lint
tools\npm.cmd run typecheck
tools\npm.cmd run typecheck:tools

# 3. Vitest unit suites (incl. lightModeContrastGuard.test.ts), validator/hook tests & MCP tests
tools\npm.cmd test
tools\npm.cmd run test:validate
tools\npm.cmd run test:mcp

# 4. Build code-split dist/ PWA & stamp full precache manifest into dist/sw.js
tools\npm.cmd run build

# 5. Run pure Node 22 headless Edge/Chromium CDP E2E verification against dist/
tools\npm.cmd run test:e2e
```

*(Note: `tests/e2e.ts` binds a local loopback HTTP port and launches headless Microsoft Edge/Chromium via WebSocket CDP. In restricted terminal sandboxes on Windows where browser spawning or loopback WebSockets are blocked, re-run `tools\npm.cmd run test:e2e` with `BypassSandbox: true`.)*
