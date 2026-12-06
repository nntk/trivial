# Trivial — Arcane Math Synthesis Atelier

An interactive university mathematics learning web app and Progressive Web App (PWA) combining **theorem synthesis**, **interactive dependency graphs**, **multi-phase proof boss battles**, and **spaced-repetition mastery**.

Built with React 18, TypeScript, Tailwind CSS, KaTeX, Framer Motion, and `d3-force`, bundled via Vite into a portable single-file offline-ready web app.

---

## Courses & Languages

- **Analysis 1** — Logic & Sets, Real Numbers, Sequences, Series, Continuity, Power Series, Differentiation, and the Riemann Integral (8 chapters).
- **Linear Algebra I** — Algebraic Structures, Vector Spaces, Linear Maps & Matrices, Determinants, Eigenvalues & Eigenvectors, and Module Minors (4 chapters + Appendix B, across 6 stages).
- **Multilingual UI & Content:** Full localization in **German (`de`)**, **English (`en`)**, **French (`fr`)**, and **Italian (`it`)**.

---

## Core Features

- **Synthesis Atelier:** Combine axioms, catalysts, and discovered theorems in a 2-slot synthesis chamber (drag-and-drop on desktop, thumb-friendly dock on mobile) to unlock new results, complete with counterexample feedback for near-misses.
- **Knowledge Constellation:** Interactive `d3-force` dependency graph and chapter flow view showing prerequisites, craftable theorems, and mastery status.
- **Exercise Lab:**
  - Chapter-scoped practice (True/False, Multiple Choice, Guided Proof Builder, Self-Check with stylus/photo/LaTeX scratchpad).
  - **Flashcard Sprint** for spaced-repetition active recall of definitions and theorems.
  - **Counterexample Lab** ("Drop a Hypothesis" drills + near-miss gallery).
  - **Mastery Challenge** & timed weighted **Mock Exam** scored on the Swiss `1.00–6.00` grading scale.
  - Audited **Lean 4** proof receipts attached to verified exercises.
- **Proof Bosses:** Multi-phase boss battles requiring hypothesis extraction and theorem chaining to break the boss's proof shield.
- **Mastery Dashboard & Study Sheet:** Spaced-repetition review queue, **7-day review forecast** (exercises + flashcards) with configurable study reminders, 5-level mastery tracking, XP/combo streaks, 14-day activity chart, JSON progress export/import (via native Web Share on mobile), and a Print-to-PDF 2-column LaTeX cheat sheet.
- **BYOK AI Math Tutor:** Optional Bring-Your-Own-Key Socratic or Direct AI tutor drawer aware of your active theorem/exercise, course notation rules, and weak prerequisites.
- **Offline-First PWA & Single-File Portability:** Works both as an installable edge-to-edge mobile/desktop PWA (with network-first updates, offline fallback, home-screen app shortcuts, live due-count icon badging, Android background periodic sync reminders, Screen Wake Lock during exams/bosses/drawing, persistent storage, subtle haptics, and an in-app install prompt) and as a standalone single-file `index.html`.

---

## Getting Started

### Prerequisites
- Node.js (LTS) — or use the project-local wrapper `tools\npm.cmd` on Windows if `.tools/node/` is set up.
- Python 3 (for curriculum validation and optional E2E / Lean verification scripts).

### Common Commands

```bash
# Install dependencies
npm install

# Start Vite dev server with HMR
npm run dev

# Run TypeScript strict type-checking
npm run typecheck

# Run Vitest unit tests
npm test

# Validate curriculum JSON, DAG integrity, LaTeX, and i18n key parity
npm run validate
npm run validate:stats

# Full production build (validate -> typecheck -> vite build -> dist/index.html + root mirror)
npm run build

# Fast build (skip Python validation & typecheck)
npm run build:fast
```

*(On Windows with the project-local Node toolchain, replace `npm` with `tools\npm.cmd`.)*

### Additional Verification

```bash
# Headless Edge CDP end-to-end test suite
python tests/e2e_v3.py

# Re-verify Lean 4 exercise proofs
npm run verify:lean
```

---

## Project Structure

```text
Trivial/
├── src/                # React + TypeScript application source
│   ├── components/     # Views, modals, Exercise Lab, Boss Arena, AI Tutor
│   ├── data/           # Course loader (import.meta.glob) & counterexample drills
│   ├── i18n/           # UI translations (de, en, fr, it)
│   ├── public/         # PWA manifest, Service Worker (sw.js), and icons
│   └── utils/          # Synthesis engine, mastery/SRS, KaTeX, AI tutor, SFX, tests
├── content/            # Per-chapter JSON curriculum data (analysis1, linalg1)
├── factory/            # Offline Lean 4 + Mathlib4 proof verification project
├── tools/              # Validation, build, icon generation, and content scripts
├── tests/              # End-to-end verification suites
├── vite.config.ts      # Single-file bundle + Service Worker hash stamping
└── ARCHITECTURE.md     # Detailed architecture & authoring guide
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for in-depth architecture notes, content authoring conventions, and onboarding tour guidelines.

---

## Deployment

Pushing to `main` triggers [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml), which runs curriculum validation (`tools/validate.py --stats`), Lean receipt checks (`factory/verify_lean.py --check-receipts`), `npm run typecheck`, `npm test`, builds `dist/` via `npm run build:fast` (stamping a content hash into `dist/sw.js`), and deploys the PWA to GitHub Pages.
