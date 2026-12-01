# Trivial — Modular Vite Architecture & Build Pipeline

`index.html` (and `dist/index.html`) is a **generated single-file build artifact** produced by **Vite + `vite-plugin-singlefile`**, with React 18, TypeScript, Tailwind CSS, KaTeX, Framer Motion, `d3-force`, `canvas-confetti`, and Lucide icons pre-compiled and bundled for offline `file://` portability.

All development and LLM editing happens in small, focused files under `src/` and `content/`.

## Project-Local Sandboxed Node.js & Commands

Node.js LTS is installed locally inside `.tools/node/` (gitignored) so your system `PATH` and registry are untouched. Use `tools\npm.cmd` to run any npm script:

```bat
tools\npm.cmd run dev             :: Start Vite dev server with HMR
tools\npm.cmd run validate:stats  :: Fast Python static checks + per-chapter stats
tools\npm.cmd run typecheck       :: TypeScript strict check (tsc --noEmit)
tools\npm.cmd test                :: Fast Vitest unit tests (mastery, synthesis, progress)
tools\npm.cmd run build           :: validate -> tsc -> vite build -> dist/index.html + index.html
python tests/e2e_v3.py            :: Headless Edge CDP end-to-end verification suite
python factory/verify_lean.py --check-all  :: Re-verify all Lean 4 exercise proofs
```

Or via Python: `python tools/build.py` (automatically uses `.tools/node/`).

## Directory Layout

```text
Trivial/
├── index.html                          # GENERATED single-file app (copied from dist/index.html)
├── package.json                        # Vite, React, TypeScript, Tailwind, KaTeX, Framer Motion, d3-force, Vitest
├── vite.config.ts                      # Vite + vite-plugin-singlefile config (root: src/)
├── tsconfig.json                       # Strict TypeScript config (@content/* alias)
├── tailwind.config.js / postcss.config.js
├── .tools/node/ & .tools/lean/         # Project-local portable Node.js & Lean 4 toolchains (gitignored)
├── src/                                # Modular ES-module app source
│   ├── index.html                      # Vite HTML entry
│   ├── main.tsx                        # ReactDOM mount + KaTeX & Tailwind CSS imports
│   ├── styles.css                      # Tailwind directives + chalkboard, card physics & constellation CSS
│   ├── types.ts                        # Strict TypeScript data schema
│   ├── App.tsx                         # Top-level view orchestrator, persistence, shortcuts & toasts
│   ├── i18n/
│   │   ├── index.ts                    # Exports UI_TEXT
│   │   └── {de,en,fr,it}.json          # Per-locale UI dictionaries (Swiss German `ss`, strict key parity)
│   ├── data/
│   │   ├── courses.ts                  # Assembles content/<course>/*.json (stages, bosses, exercises, counterexamples) via import.meta.glob
│   │   └── counterexampleDrills.ts     # Re-exports flattened counterexampleDrills from COURSES
│   ├── utils/
│   │   ├── courseIndex.ts              # Pre-indexed O(1) lookup maps & DAG BFS lineage helper
│   │   ├── synthesis.ts                # Pure synthesis evaluation & hint selection engine
│   │   ├── guidedProof.ts              # Pure multi-step Guided Proof evaluator & expression normalizer
│   │   ├── mastery.ts                  # Spaced repetition, 7-day forecast, 5-level mastery, XP/combos & Swiss grade
│   │   ├── progress.ts                 # Pure progress sanitizer/migrator & localStorage persistence
│   │   ├── pwa.ts                      # Zero-backend PWA APIs (badge, wake lock, share, haptics, install, IDB reminders, shortcuts)
│   │   ├── math.tsx                    # Bounded LRU-cached KaTeX renderer & <MathText />
│   │   ├── aiTutor.ts                  # BYOK multi-provider AI Tutor client & data-driven notation prompts
│   │   ├── sfx.ts                      # Procedural Web Audio API sound effects + mobile haptics (ON by default, mute toggle)
│   │   ├── celebrate.ts                # Reduced-motion-safe canvas-confetti celebration presets
│   │   ├── helpers.ts                  # Pair matching, locale fallback, category styles
│   │   └── __tests__/                  # Vitest unit tests (mastery, synthesis, progress, guidedProof, aiTutor, flashcards, pwa)
│   ├── public/
│   │   ├── manifest.webmanifest        # PWA manifest with standalone display, icons & 4 home-screen shortcuts
│   │   └── sw.js                       # Network-first navigation, offline cache, IndexedDB SRS periodicsync & notificationclick
│   └── components/
│       ├── TopNavBar.tsx               # Course switcher, animated 5-tab nav, rolling XP, sound & settings
│       ├── AtelierView.tsx             # Sticky Synthesis Chamber + isolated searchable Grimoire deck
│       ├── TheoremGraph.tsx            # Living d3-force Dependency Constellation + Chapter Flow observatory
│       ├── DiscoveryDrawer.tsx         # Spring-animated theorem modal with downstream unlocks preview
│       ├── BossRoster.tsx              # Tiered Proof Boss roster & prerequisite checklist
│       ├── BossArena.tsx               # 3-phase Proof Boss arena with animated Proof Shield bar
│       ├── ExerciseLab.tsx             # Chapter practice, Flashcards, Counterexamples, Mastery Challenge & weighted Mock Exam
│       ├── exercises/
│       │   ├── GuidedProofBuilder.tsx  # Multi-step Guided Proof engine (select_blocks, fill_template, freeform_step, choice)
│       │   ├── ProofWorkspace.tsx      # Pressure-sensitive stylus canvas, photo upload/paste & LaTeX scratchpad
│       │   ├── FlashcardSprint.tsx     # Grimoire definition/theorem active-recall spaced-repetition deck
│       │   ├── CounterexampleLab.tsx   # Interactive "Drop a Hypothesis" drill lab + near-miss gallery
│       │   └── LeanReceiptModal.tsx    # Audited Lean 4 proof receipt modal
│       ├── MasteryDashboard.tsx        # Mastery ring, Swiss grade, 14-day XP chart & embedded constellation
│       ├── StudySheetModal.tsx         # Print-to-PDF weak-spot / full-course 2-column LaTeX cheat sheet
│       ├── OnboardingGuideModal.tsx    # 3-tab Introduction, 5-step Study Guide & UI Map modal
│       ├── UiTourOverlay.tsx           # 8-step live spotlight UI tour driven by `data-tour` selectors
│       ├── AiTutorDrawer.tsx           # BYOK Socratic/Direct AI Math Tutor drawer
│       └── ErrorBoundary.tsx           # Fault isolation boundary per top-level view
├── content/                            # Per-chapter curriculum data (JSON)
│   ├── courses.json                    # Ordered course folder list
│   ├── analysis1/
│   │   ├── course.json                 # Metadata, notationHint, chapters, ordered stageFiles
│   │   ├── bosses.json                 # Auxiliary cards + 4 Proof Bosses
│   │   ├── counterexamples.json        # 20 4-language "Drop a Hypothesis" counterexample drills
│   │   ├── stages/01-ch1.json .. 08-ch8.json
│   │   └── exercises/01-ch1.json .. 08-ch8.json
│   └── linalg1/
│       ├── course.json                 # Metadata, notationHint, chapters, ordered stageFiles
│       ├── bosses.json
│       ├── counterexamples.json        # 20 4-language "Drop a Hypothesis" counterexample drills
│       ├── stages/01-ch1.json .. 06-appb.json
│       └── exercises/01-ch1.json .. 06-appb.json
├── factory/                            # Offline Lean 4 + Mathlib4 proof verification factory
│   ├── verify_lean.py                  # Enforces unusedVariables, warningAsError & #print axioms gates
│   └── lean_project/Generated/         # Verified .lean proofs attached as receipts to exercises
├── tools/
│   ├── npm.cmd                         # Wrapper using .tools/node/npm.cmd
│   ├── trivial_content.py              # Shared Python JSON & course assembly helpers
│   ├── validate.py                     # Fast static validator (DAG, LaTeX, notation, i18n)
│   ├── build.py                        # Python wrapper around `npm run build`
│   └── workflows/
│       └── parallel_content.py         # Parallel per-chapter authoring/translation workflow
└── tests/                              # Headless Edge CDP E2E verification suites
```

## Fast Content & Engineering Workflow

1. **Edit one chapter at a time:** Each chapter stage is a standalone JSON file (`content/<course>/stages/NN-chK.json`). Vite imports all stages automatically via `import.meta.glob` in [src/data/courses.ts](file:///D:/wengm/Documents/workspace/Trivial/src/data/courses.ts). Course-specific AI notation rules live in `course.json` (`notationHint`).
2. **Validate & test in seconds:** Run `python tools/validate.py`, `tools\npm.cmd test`, and `tools\npm.cmd run typecheck` after any edit.
3. **Bundle & E2E verify:** Run `tools\npm.cmd run build` to produce the single-file `index.html`, then `python tests/e2e_v3.py` for end-to-end verification in headless Edge.

## Keeping the Study Guide & UI Tour in Sync

Whenever you **add, rename, move, or remove** a top-level view, study mode, header control, course, or keyboard shortcut in Trivial, **update the onboarding guide and interactive UI tour in the same change**:

1. **Study Guide Modal** ([OnboardingGuideModal.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/OnboardingGuideModal.tsx)):
   - Update the 3 pillars (*Purpose & Why*), the 5-step study loop (*How to Study*), the UI map grid, and the keyboard shortcuts list so they accurately describe current features.
2. **Interactive Spotlight Tour** ([UiTourOverlay.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/UiTourOverlay.tsx)):
   - Keep `UI_TOUR_STEPS` aligned with the live `data-tour="..."` attributes in [TopNavBar.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/TopNavBar.tsx) and [AtelierView.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/AtelierView.tsx).
   - Never remove or rename a `data-tour` attribute without updating its matching selector in `UI_TOUR_STEPS`.
3. **All 4 Locales** (`src/i18n/{de,en,fr,it}.json`):
   - Update every `guide*` and `tour*` key across all four locale files (Swiss German uses `ss`, never `ß`) and run `python tools/validate.py` to confirm 100% key parity.
4. **Non-blocking First-Visit Contract**:
   - Keep the first-visit welcome experience non-blocking (banner/strip, not an auto-opened full-screen modal) so users and automated E2E suites (`tests/e2e_v3.py`) can interact with the Atelier immediately after `localStorage.clear()`.
