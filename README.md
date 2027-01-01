# Trivial — Arcane Math Synthesis Atelier

An interactive university mathematics learning web app and Progressive Web App (PWA) combining **theorem synthesis**, **interactive dependency graphs**, **multi-phase proof boss battles**, and **spaced-repetition mastery**.

Built with React 18, strict TypeScript, Tailwind CSS, KaTeX, Framer Motion, and `d3-force`, bundled via Vite into a fast **code-split, offline-capable GitHub Pages PWA** (`dist/`).

---

## Courses & Languages

- **Analysis 1** — Logic & Sets, Real Numbers, Sequences, Series, Continuity, Power Series, Differentiation, and the Riemann Integral (8 chapters).
- **Linear Algebra I** — Algebraic Structures, Vector Spaces, Linear Maps & Matrices, Determinants, Eigenvalues & Eigenvectors, and Module Minors (4 chapters + Appendix B, across 6 stages).
- **Multilingual UI & Content:** Full localization in **German (`de`)**, **English (`en`)**, **French (`fr`)**, and **Italian (`it`)**. Canonical curriculum data is stored in German (`de`); `en`, `fr`, and `it` overlays live under `content/<course>/locales/{en,fr,it}/` and are **lazy-loaded on demand**.

---

## Core Features

- **Synthesis Atelier:** Combine axioms, catalysts, and discovered theorems in a 2-slot synthesis chamber (drag-and-drop on desktop, thumb-friendly dock on mobile) to unlock new results, complete with counterexample feedback for near-misses.
- **Knowledge Constellation:** Lazy-loaded interactive `d3-force` dependency graph and chapter flow view showing prerequisites, craftable theorems, and mastery status.
- **Exercise Lab:**
  - Chapter-scoped practice (True/False, Multiple Choice, Guided Proof Builder, Self-Check with stylus/photo/LaTeX scratchpad).
  - **Flashcard Sprint** for spaced-repetition active recall of definitions and theorems.
  - **Counterexample Lab** ("Drop a Hypothesis" drills + near-miss gallery).
  - **Mastery Challenge** & timed weighted **Mock Exam** scored on the Swiss `1.00–6.00` grading scale.
  - Audited **Lean 4** proof receipts attached to verified exercises and all 8 Proof Bosses (183 receipts total, with a Mathlib4 Lebesgue/Bochner `IntervalIntegrable` scope note for Chapter 8 integrals).
- **Proof Bosses:** Multi-phase boss battles requiring hypothesis extraction, theorem chaining, and Phase 4 proof audits to break the boss's proof shield (all 8 bosses Lean 4 verified).
- **Mastery Dashboard & Study Sheet:** Spaced-repetition review queue, **7-day review forecast** (exercises + flashcards) with configurable study reminders, 5-level mastery tracking, XP/combo streaks, 14-day activity chart, JSON progress export/import (via native Web Share on mobile), and a Print-to-PDF 2-column LaTeX cheat sheet.
- **AI Math Tutor & Subscription Mode:** Optional Socratic or Direct AI tutor drawer aware of your active theorem/exercise, course notation rules, and weak prerequisites — works either via **Subscription Mode** (no API key needed; copies enriched prompts + `SKILL.md` for Gemini/Claude/ChatGPT with rubric paste-back) or **BYOK API** (Gemini, OpenAI, Anthropic, or local Ollama).
- **Conflict-Safe GitHub Auto-Sync (BYOS) & Local MCP Companion:** Optional automatic cross-device sync to your own private GitHub repository (`trivial-sync.json`) with CRDT/LWW progress merging, `If-None-Match` (`304`) conditional polling, debounced pushes, and automatic HTTP `409` merge-retry — plus an opt-in localhost MCP Companion (`127.0.0.1:4177`) for Gemini CLI / Claude Desktop / Cursor.
- **Zero-Backend Offline-First PWA:** Installable mobile/desktop PWA with code-split vendor/view/locale chunks, binary `.woff2` KaTeX fonts, build-stamped eager shell/DE precaching + lazy locale/Lean chunk caching in `dist/sw.js`, home-screen shortcuts, live due-count icon badging, Android background periodic sync reminders, Screen Wake Lock, persistent storage, subtle haptics, and an in-app install prompt.

---

## Getting Started

### Prerequisites
- **Node.js 22+** — or use the project-local wrapper `tools\npm.cmd` on Windows if `.tools/node/` is set up. *(No Python required for build, validation, tests, or E2E.)*

### Common Commands

```bash
# Install dependencies
npm install

# Start Vite dev server with HMR
npm run dev

# Preview the production dist/ PWA locally
npm run preview

# Inspect curriculum coverage & missing translations
npm run catalog
npm run validate:missing

# Run TypeScript strict type-checking, lint & Vitest unit tests
npm run lint
npm run typecheck
npm run typecheck:tools
npm test

# Companion HTTP + Streamable HTTP & stdio MCP integration tests
npm run test:mcp

# Validate curriculum JSON, overlays, DAG integrity, LaTeX, notation, and i18n key parity
npm run validate:stats

# Full production build (validate -> typecheck -> vite build -> dist/)
npm run build

# Fast build (skip validation & typecheck)
npm run build:fast
```

*(On Windows with the project-local Node toolchain, replace `npm` with `tools\npm.cmd`.)*

### Additional Verification

```bash
# Local Companion & MCP server (desktop CLI pairing)
npm run companion
npm run mcp:config

# Headless Edge/Chromium CDP end-to-end test suite (against dist/)
npm run test:e2e

# Verify embedded Lean receipts match Generated/*.lean
npm run verify:lean:receipts

# Re-verify all Lean 4 exercise proofs (requires local Lean 4 + Mathlib4)
npm run verify:lean
```

---

## Project Structure

```text
Trivial/
├── src/                # React + TypeScript application source
│   ├── components/     # Eager Atelier + lazy views, modals, Exercise Lab, Boss Arena, AI Tutor
│   ├── data/           # Shared courseAssembly.ts & lazy locale loader courses.ts
│   ├── i18n/           # UI translations (de, en, fr, it)
│   ├── public/         # PWA manifest, Service Worker (sw.js), and icons
│   └── utils/          # Synthesis engine, mastery/SRS, KaTeX, AI tutor, SFX, Vitest tests
├── content/            # Canonical DE JSON curriculum + locales/{en,fr,it}/ ID-keyed overlays
├── factory/            # Offline Lean 4 + Mathlib4 proof verification project (verify_lean.ts)
├── tools/              # Node 22 TypeScript validator, catalog CLI, and overlay fs helpers
├── tests/              # Node 22 headless Edge/Chromium CDP E2E suite (e2e.ts)
├── vite.config.ts      # Code-split Vite build + full-asset Service Worker precache stamping
├── AGENTS.md           # Always-on AI agent workspace guidelines
└── ARCHITECTURE.md     # Detailed architecture & authoring guide
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for in-depth architecture notes, content authoring conventions, and onboarding tour guidelines.

---

## Deployment

Pushing to `main` triggers [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) (Node.js 22 only), which runs strict curriculum & 4-locale validation (`node tools/validate.ts --stats --strict-locales`), Lean receipt checks (`npm run verify:lean:receipts`), `npm run lint` (`--max-warnings=0`), `npm run typecheck`, `npm run typecheck:tools`, `npm test`, `npm run test:validate`, `npm run test:mcp`, builds the code-split PWA into `dist/` via `npm run build:fast` (stamping a SHA-256 cache hash and precache manifest into `dist/sw.js`), verifies `dist/` with headless Chromium E2E (`npm run test:e2e`), and deploys to GitHub Pages.
