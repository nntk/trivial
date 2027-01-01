# Trivial — Modular Code-Split Vite PWA Architecture

Trivial builds into a **code-split, offline-capable Progressive Web App** under `dist/` (gitignored) designed for zero-backend hosting on GitHub Pages. Heavy views/modals (`TheoremGraph` + `d3-force`, `ExerciseLab`, `BossRoster`, `BossArena`, `MasteryDashboard`, `AiTutorDrawer`, onboarding/tour modals) and non-`de` curriculum locale overlays (`content-locale-core-{en,fr,it}` and `content-locale-details-{en,fr,it}`) load lazily as separate hashed chunks; core app shell + `de` curriculum chunks are precached eagerly by `dist/sw.js`, and optional locale chunks are warmed into `ASSET_CACHE_NAME` when selected for 100% offline use.

All development, validation, Lean receipt checks, and E2E tests run on a **single Node.js 22 / TypeScript stack** with zero Python runtime requirement for CI or builds.

## Project-Local Sandboxed Node.js & Commands

Node.js 22 LTS is installed locally inside `.tools/node/` (gitignored) so your system `PATH` and registry are untouched. Use `tools\npm.cmd` (or `npm` on Linux/CI):

```bat
tools\npm.cmd run dev                   :: Start Vite dev server with HMR
tools\npm.cmd run preview               :: Preview production dist/ PWA locally
tools\npm.cmd run catalog               :: Inspect curriculum coverage & Lean counts
tools\npm.cmd run validate:stats        :: Fast Node 22 static checks + per-chapter stats
tools\npm.cmd run validate:missing      :: List untranslated EN/FR/IT overlay fields
tools\npm.cmd run verify:lean:receipts  :: Fast receipt diff vs Generated/*.lean
tools\npm.cmd run lint                  :: ESLint static checks
tools\npm.cmd run typecheck             :: TypeScript strict check (tsc --noEmit)
tools\npm.cmd run typecheck:tools       :: TypeScript strict check for tools/tests
tools\npm.cmd test                      :: Vitest unit tests
tools\npm.cmd run test:mcp              :: Local Companion + MCP integration tests
tools\npm.cmd run build                 :: validate -> tsc -> vite build -> dist/
tools\npm.cmd run test:e2e              :: Node 22 headless Edge CDP E2E suite (dist/)
tools\npm.cmd run verify:lean           :: Re-verify all Lean 4 proofs (local Lean toolchain)
```

## Directory Layout

```text
Trivial/
├── dist/                               # GENERATED code-split PWA bundle (gitignored)
├── package.json                        # Vite, React, TypeScript, Tailwind, KaTeX, Framer Motion, d3-force, Vitest
├── vite.config.ts                      # Code-split Rollup chunks + eager shell/DE SW precache stamping
├── tsconfig.json                       # Strict TypeScript config (@content/* alias, allowImportingTsExtensions)
├── tailwind.config.js / postcss.config.js
├── .tools/node/ & .tools/lean/         # Project-local portable Node.js 22 & Lean 4 toolchains (gitignored)
├── AGENTS.md                           # Always-on AI agent workspace rules
├── .agents/                            # Antigravity hooks.json guardrails, scoped rules/, custom agents/ & skills/
├── src/                                # Modular ES-module app source
│   ├── index.html                      # Vite HTML entry
│   ├── main.tsx                        # ReactDOM mount + KaTeX & Tailwind CSS + SW registration
│   ├── styles.css / styles/            # Tailwind directives + theme tokens, animations & print CSS
│   ├── types.ts                        # Strict TypeScript data schema
│   ├── App.tsx                         # Top-level view orchestrator, lazy views & locale loader
│   ├── i18n/
│   │   ├── index.ts                    # Exports UI_TEXT
│   │   └── {de,en,fr,it}.json          # Per-locale UI dictionaries (Swiss German `ss`, strict key parity)
│   ├── data/
│   │   ├── courseAssembly.ts           # Pure TS overlay merger & CourseData assembler (shared w/ Node CLI)
│   │   ├── progressionRules.ts         # Single source of truth for stage unlocking, semester-week filtering & SRS due predicates (shared w/ Node MCP)
│   │   ├── prerequisiteDiagnostics.ts  # Shared pure 3-level recipe DAG prerequisite diagnostics (browser AI/Coach + Node MCP)
│   │   ├── todaySessionPlanner.ts      # Shared pure 4-phase adaptive Today's Session planner (browser Study Coach + Node MCP)
│   │   └── courses.ts                  # Eager DE core + lazy DE details & split EN/FR/IT core/details overlay chunks via import.meta.glob
│   ├── utils/                          # Pure engines (courseIndex, synthesis, guidedProof, rubric, studyCoach, flashcards/smartSprint, mastery, progress v1-v4, sync/githubAutoSyncRunner, pwa, math, aiTutor, sfx, celebrate, helpers) + __tests__/
│   ├── public/
│   │   ├── manifest.webmanifest        # PWA manifest with standalone display, icons & 4 shortcuts
│   │   └── sw.js                       # Eager shell/DE precache (__TRIVIAL_PRECACHE_URLS__), network-first nav & mutable shell, IDB SRS sync
│   └── components/                     # Eager TopNavBar/AtelierView/DiscoveryDrawer + lazy views/modals
│       ├── atelier/                    # ActiveTargetBanner (3-tier Socratic hints) & JustificationGateModal
│       ├── boss/                       # BossRoster, BossArena (Proof Integrity 5/5) & BossPhase4Audit
│       ├── coach/                      # TodaySessionStrip, TodaySessionRunner & MisconceptionLedgerCard
│       ├── exercises/                  # ExerciseLab, PracticeCard, SoftEffortGate, ProofRubricPanel, PrerequisiteRepairBanner, GuidedProofBuilder (Scaffolded→Faded→Blank Page), FlashcardSprint (Smart Sprint L1–L5), CounterexampleLab
│       └── visuals/                    # Lazy VisualLabHost + EpsilonNSequenceLab, EpsilonDeltaIvtLab, LinearMap2DLab, DerivIntegralLab
├── content/                            # Per-chapter curriculum data (canonical DE + per-locale overlays)
│   ├── courses.json                    # Ordered course folder list
│   ├── analysis1/ & linalg1/
│   │   ├── course.json                 # Metadata (DE), notationHint, chapters, ordered stageFiles
│   │   ├── bosses.json                 # Auxiliary cards + 4 Proof Bosses w/ distractors, hints, Phase 4 audit & Lean receipts
│   │   ├── counterexamples.json        # "Drop a Hypothesis" counterexample drills (3–4 options per case, canonical DE)
│   │   ├── stages/*.json               # Canonical DE cards (operational guides, visualLabId), recipes (justificationCheck, socraticHint), near-misses & semesterWeeks
│   │   ├── exercises/*.json            # Canonical DE exercises (rubric, misconceptionTag, 3-tier hints, given/goal) + Lean 4 receipts
│   │   └── locales/{en,fr,it}/         # ID-keyed EN/FR/IT translation overlays (lazy-loaded chunks)
├── factory/                            # Offline Lean 4 + Mathlib4 proof verification factory
│   ├── verify_lean.ts                  # Node 22 verifier enforcing unusedVariables, warningAsError & #print axioms
│   └── lean_project/Generated/         # Verified .lean proofs attached as receipts to exercises & all 8 Proof Bosses (183 total)
├── tools/
│   ├── npm.cmd / lean.cmd              # Portable Windows wrappers for .tools/node & .tools/lean
│   ├── content-fs.ts                   # Node 22 fs loader sharing src/data/courseAssembly.ts
│   ├── catalog.ts                      # Fast human/AI curriculum & missing-translation inspector CLI
│   ├── validate.ts                     # Fast static validator (DAG, overlays, LaTeX, notation, i18n)
│   └── workflows/parallel_content.py   # Optional Antigravity Python DSL workflow delegating to Node CLI
└── tests/
    └── e2e.ts                          # Pure Node 22 headless Edge/Chromium CDP E2E suite (dist/)
```

## Pedagogical Competence Loop & Lazy Visual Labs

All pedagogical engines run **100% deterministically offline** with backward-compatible `CourseProgressState` (`v1–v3 → v4`, sanitized in [progress.ts](file:///D:/wengm/Documents/workspace/Trivial/src/utils/progress.ts) with lazy-hydration guards on `guidedTierByExercise` and `missedCounterexampleKeys`):

1. **Goal-Directed Atelier & Strict Justification Gate:** [ActiveTargetBanner.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/atelier/ActiveTargetBanner.tsx) surfaces the next craftable theorem and 3-tier Socratic hints (`conceptual → Input 1 → Input 2`). In Campaign mode, valid syntheses with `recipe.justificationCheck` pass through [JustificationGateModal.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/atelier/JustificationGateModal.tsx) — wrong answers keep the theorem locked and log `misconceptionTag`.
2. **Faded Proof Ladder, Effort Gate & Rubrics:** [GuidedProofBuilder.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/exercises/GuidedProofBuilder.tsx) escalates `Scaffolded → Faded → Blank Page` with a live `Given / Goal` panel (supporting exercise-level 3-tier hints, 3-tier per-step `stepHints` across all 125/125 guided proof steps in all 4 locales, and optional Faded `acceptedExpressions` schemas). `self_check` exercises gate solution reveal via [SoftEffortGate.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/exercises/SoftEffortGate.tsx) (honest bypass caps rating at `Good`) and grade with weighted criteria + fatal-flaw `commonMistakes` caps (populated on all 65/65 rubrics across all 4 locales) + downward-only SM-2 overrides via [ProofRubricPanel.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/exercises/ProofRubricPanel.tsx) ([rubric.ts](file:///D:/wengm/Documents/workspace/Trivial/src/utils/rubric.ts)). Missed attempts render inline prerequisite back-chaining via [PrerequisiteRepairBanner.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/exercises/PrerequisiteRepairBanner.tsx).
3. **Proof Bosses & Anti-Guessing Counterexamples:** [BossArena.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/BossArena.tsx) adds Phase 1 distractors, a 5/5 Proof Integrity meter, 3-tier Phase 2/3 hints, and interactive [BossPhase4Audit.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/boss/BossPhase4Audit.tsx) checkpoints. [CounterexampleLab.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/exercises/CounterexampleLab.tsx) locks first-attempt XP on missed cases and logs the misconception tag.
4. **Smart Sprint L1–L5 & Offline Study Coach:** [smartSprint.ts](file:///D:/wengm/Documents/workspace/Trivial/src/utils/flashcards/smartSprint.ts) routes flashcards across `reverse → cloze → bug → operational → recall` (supporting theorem-oriented `whenToApply`, `hypothesisChecklist`, and `typicalTrap` guides in [OperationalToolkitPanel.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/exercises/flashcards/OperationalToolkitPanel.tsx)). [studyCoach.ts](file:///D:/wengm/Documents/workspace/Trivial/src/utils/studyCoach.ts) assembles a daily mixed session filtered by UZH `semesterWeeks` (`1–14`) and drives [TodaySessionStrip.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/coach/TodaySessionStrip.tsx), lazy [TodaySessionRunner.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/coach/TodaySessionRunner.tsx), and [MisconceptionLedgerCard.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/coach/MisconceptionLedgerCard.tsx).
5. **Lazy Pure-SVG Visual Labs:** [VisualLabHost.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/visuals/VisualLabHost.tsx) dynamically imports `EpsilonNSequenceLab` (`eps_n`), `EpsilonDeltaIvtLab` (`eps_delta_ivt`), `LinearMap2DLab` (`linmap_2d`, incl. Gram-Schmidt orthogonal projection preset), or `DerivIntegralLab` (`deriv_integral`, Secant→Tangent & Darboux/Riemann sums) inside `DiscoveryDrawer` and `ExerciseLab` on demand, each with 3 graded offline micro-challenges persisted in `completedVisualChallenges`.

## Subscription AI Mode, Local MCP Companion & BYOS Sync

- **Zero-Backend Subscription Mode (`src/utils/ai/subscriptionHandoff.ts`, `SubscriptionHandoffPanel.tsx`):** Default tab in `AiTutorDrawer` when no API key is configured. Bundles enriched v4 context (course notation, unlocked toolkit, 3-level DAG prerequisites, Misconception Ledger, Semester Week, active rubric IDs) for Gemini/Claude/ChatGPT Web, exports a ready-to-upload **Gemini Skill (`SKILL.md`)** with YAML frontmatter, copies/saves handwritten proof PNGs, and parses pasted replies (including trailing fenced `trivial-rubric` JSON) to pre-fill `ProofRubricPanel` while preserving all downward-only caps.
- **Local Companion & Dual-Transport `trivial-mcp` (`tools/mcp/core.ts`, `tools/companion.ts`, `tools/mcp-server.ts`, `tools/mcp-config.ts`):** Pure Node 22 opt-in companion bound strictly to `127.0.0.1:4177` (constant-time token auth via `~/.trivial/companion-token`, loopback `Host` DNS-rebinding protection, `(remoteAddress, origin)`-scoped sliding-window auth rate limit, CORS allowlist incl. `https://*.github.io` with optional `TRIVIAL_ALLOWED_GITHUB_OWNERS` pinning + Chromium PNA headers) persisting `~/.trivial/live-state.json` & atomic `live-proof.{png,jpg,webp}`. Exposes 5 MCP tools (`get_live_context`, `get_progress_summary`, `get_curriculum_item`, `get_today_session` sharing `src/data/todaySessionPlanner.ts` & `src/data/prerequisiteDiagnostics.ts`, and staged `submit_proof_feedback`) over both Streamable HTTP (`/mcp`) and standalone stdio (`npm run mcp`).
- **Conflict-Safe Personal GitHub Private Repo Auto-Sync (`src/utils/sync/githubRepoSync.ts`, `src/utils/sync/githubAutoSyncRunner.ts`, `src/utils/sync/progressMerge.ts`, `src/hooks/useGitHubAutoSync.ts`, `SyncSettingsModal.tsx`, `SyncSettingsSection.tsx`):** Accessible under **Settings → Progress Backup → Cloud & MCP Sync**. Bring-Your-Own-Storage cross-device sync via each user's own fine-grained PAT scoped to a single private repo (`trivial-sync.json`) with optional **Auto-Sync** (boot pull + tab-return pull via zero-quota `If-None-Match`/`304`, 20s debounced / 90s max-wait push, hide/reconnect flush, queued concurrent sync coalescing + mid-flight edit re-verification, deterministic CRDT/LWW merge with `resetAt` tombstones, explicit `localeUpdatedAt` recency, forward-compatible unknown-course preservation across versions, automatic HTTP `409` pull-merge-retry, and manual `Sync Now` / `Push Now` / `Pull & Preview`).

## Fast Content & Engineering Workflow

1. **Author German (`de`) first, translate later:** Canonical files under `content/<course>/` hold **only `de` text + structural/math/Lean fields**. Inspect existing coverage with `tools\npm.cmd run catalog` or `node tools/catalog.ts --course <course> --stage <file>`. Add or update `en`, `fr`, and `it` strings separately as ID-keyed overlays under `content/<course>/locales/<loc>/...` (untranslated items automatically fall back to `de` at runtime). Course-specific AI notation rules live in `course.json` (`notationHint`).
2. **Validate & test in seconds:** Run `tools\npm.cmd run validate:stats` (or `validate:missing`), `tools\npm.cmd run verify:lean:receipts`, `tools\npm.cmd run typecheck`, and `tools\npm.cmd test`.
3. **Bundle & E2E verify:** Run `tools\npm.cmd run build` to produce the code-split `dist/` PWA (with build-stamped `dist/sw.js` precaching), then `tools\npm.cmd run test:e2e` for end-to-end verification in headless Edge/Chromium.

## Keeping the Study Guide & UI Tour in Sync

Whenever you **add, rename, move, or remove** a top-level view, study mode, header control, course, or keyboard shortcut in Trivial, **update the onboarding guide and interactive UI tour in the same change**:

1. **Study Guide Modal** ([OnboardingGuideModal.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/OnboardingGuideModal.tsx)):
   - Update the 3 pillars (*Purpose & Why*), the 5-step study loop (*How to Study*), the UI map grid, and the keyboard shortcuts list so they accurately describe current features.
2. **Interactive Spotlight Tour** ([UiTourOverlay.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/UiTourOverlay.tsx)):
   - Keep `UI_TOUR_STEPS` aligned with the live `data-tour="..."` attributes in [TopNavBar.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/TopNavBar.tsx) and [AtelierView.tsx](file:///D:/wengm/Documents/workspace/Trivial/src/components/AtelierView.tsx).
   - Never remove or rename a `data-tour` attribute without updating its matching selector in `UI_TOUR_STEPS`.
3. **All 4 Locales** (`src/i18n/{de,en,fr,it}.json`):
   - Update every `guide*` and `tour*` key across all four locale files (Swiss German uses `ss`, never `ß`) and run `tools\npm.cmd run validate` to confirm 100% key parity.
4. **Non-blocking First-Visit Contract**:
   - Keep the first-visit welcome experience non-blocking (banner/strip, not an auto-opened full-screen modal) so users and automated E2E suites (`tests/e2e.ts`) can interact with the Atelier immediately after `localStorage.clear()`.
