---
trigger: glob
globs: "content/**, src/i18n/**"
description: "Curriculum canonical DE-only split, Swiss German orthography, UZH professor notation, KaTeX checks, and 4-locale UI i18n parity."
---

# Curriculum & i18n Rules

- **Canonical `de`-only purity (`content/<course>/` outside `locales/`):**
  - Every localized object in canonical files must contain only `"de"`. Never add inline `"en"`, `"fr"`, or `"it"` keys inside canonical JSONs.
  - Place translations exclusively in ID-keyed overlay files under `content/<course>/locales/{en,fr,it}/...`.
  - Keep every stage/exercise filename listed in `content/<course>/course.json` (`stageFiles`); never leave orphan JSON files or orphan course folders unlisted in `content/courses.json`.
- **Swiss German Orthography (`ss`, zero `ß`/`ẞ`):**
  - Never write `ß` or `ẞ` anywhere in `content/` or `src/i18n/` across any locale.
- **Course Professor Notation (enforced by `tools/validate.ts` and `.agents/hooks/guard.ts`):**
  - **Analysis 1 (`trivial_analysis1_v1` — Schlein):** `0 \in \mathbb{N}`, semicolon intervals `(a; b)` / `[a; b]`, `\log` (never `\ln`), `\operatorname{Ran}` (never `Bild`).
  - **Linear Algebra I (`trivial_linalg1_v1` — Kresch):** `K` (never `\mathbb{K}`), `\dim(V)` (never `\dim_K`), `\operatorname{im}` & `\operatorname{rk}` (never `Bild`/`Rang`), `A^t` (never `A^T`/`A^\top`), `E_n` (never `I_n`).
- **KaTeX & Control-Character Hygiene:**
  - Every inline `$...$` / `$$...$$` span and raw LaTeX field (`formulaLatex`, `formalNegationLatex`, `counterexampleLatex`) must compile cleanly under `katex.renderToString(..., { throwOnError: true, trust: false })`.
  - Never put `$` inside raw LaTeX fields, never nest `$...$` inside `\text{...}`, and watch JSON string escapes (`\\varepsilon`, never `\v` / `\t` / `\b` control characters).
- **Schema & Pedagogy Invariants:**
  - Recipe DAG: 2 distinct inputs, 1:1 `outputCardId`, `stage(input) <= stage(output)`, 100% BFS reachability from starters; `nearMisses` pairs disjoint from recipes.
  - `misconceptionTag` must be one of the 6 union members in `src/types.ts`; `visualLabId` must be in `{eps_n, eps_delta_ivt, linmap_2d, deriv_integral}`.
  - `rubric.criteria` points must sum to `rubric.maxPoints`; `fill_template` `{{blank_id}}` placeholders must match `blanks[]` identically across all translated locales.
  - Never hand-edit or delete `verification` receipts in exercise/boss JSONs — use `node factory/verify_lean.ts --attach ...`.
- **UI Dictionaries (`src/i18n/{de,en,fr,it}.json`):**
  - Maintain immediate 100% key and `{placeholder}` parity across all four locales (`UiTextMap` derives from `de.json`).
  - Run `tools\npm.cmd run validate:stats` (and `tools\npm.cmd run validate:strict` when completing 4-locale changes) after editing `content/` or `src/i18n/`.
