---
trigger: glob
globs: "src/components/**, src/styles/**, src/public/**, vite.config.ts, src/App.tsx"
description: "Light Mode contrast guard, lazy-chunk boundaries, PWA Service Worker stamp placeholders, CSP, and onboarding/tour sync."
---

# UI, Theme, PWA & Tour Rules

- **Light Mode Contrast Regression Guard (`src/utils/__tests__/lightModeContrastGuard.test.ts`):**
  - Every dark-only light-tint text class (`text-{slate,emerald,teal,cyan,amber,indigo,rose,purple,fuchsia,violet,sky,blue}-{50..400}`) and dark surface/border class (`bg-*` / `border-*` `{700..950}`) used in `src/components/**/*.tsx` MUST have a matching Light Mode override under `html[data-theme='light']` in `src/styles/themes.css`.
  - Run `tools\npm.cmd test` after adding Tailwind color classes to verify zero uncovered utilities.
- **Code-Splitting & Lazy Boundaries:**
  - Keep `TopNavBar`, `AtelierView`, and `DiscoveryDrawer` eager.
  - Keep secondary views in `src/components/shared/AppViewRouter.tsx` (`TheoremGraph`, `ExerciseLab`, `BossRoster`, `BossArena`, `MasteryDashboard`), secondary overlays in `src/components/shared/AppOverlayHost.tsx` (`JustificationGateModal`, `TodaySessionRunner`, `SyncSettingsModal`, `AiTutorDrawer`, `OnboardingGuideModal`, `UiTourOverlay`), and SVG labs in `src/components/visuals/VisualLabHost.tsx` lazy-loaded via `React.lazy`.
  - Keep non-`de` UI/curriculum locales (`ensureUiLocaleLoaded`, `ensureCurriculumLocaleLoaded`) and Lean sources (`src/data/leanSources.ts` + `stripInlineLeanSource()` in `vite.config.ts`) out of the initial `de` boot chunk.
- **Service Worker & Production CSP (`src/public/sw.js`, `vite.config.ts`):**
  - Preserve all three Vite build-stamp placeholders in `src/public/sw.js`: `__TRIVIAL_BUILD_HASH__`, `__TRIVIAL_PRECACHE_URLS__`, and `__TRIVIAL_VALID_ASSETS__`.
  - Keep `dist/index.html` compatible with `injectProductionCsp()` in `vite.config.ts` (`script-src 'self'`, `object-src 'none'`, `form-action 'none'`; never add inline scripts to `src/index.html` other than external `/theme-init.js`).
- **Onboarding Guide & Spotlight Tour Sync:**
  - Whenever adding, renaming, moving, or removing a top-level view, study mode, header control, course switcher behavior, or shortcut, update `OnboardingGuideModal.tsx`, `UiTourOverlay.tsx` (`UI_TOUR_STEPS` & `data-tour` selectors), and all `guide*`/`tour*` keys across `src/i18n/{de,en,fr,it}.json` in the same change.
  - Keep the first-visit welcome experience non-blocking (strip/banner, never an auto-opened modal) so clean-storage E2E runs (`localStorage.clear()`) interact with the Atelier immediately.
- **E2E Rule:** Always run `tools\npm.cmd run build` before `tools\npm.cmd run test:e2e`.
