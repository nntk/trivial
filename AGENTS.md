# AGENTS.md — Trivial Workspace Guidelines

## 1. Project Overview & Source of Truth
- **Application:** **Trivial — Arcane Math Synthesis Atelier**, a zero-backend, offline-first university mathematics learning web app and PWA (React 18, strict TypeScript, Tailwind CSS, KaTeX, Framer Motion, `d3-force`), built with Vite into a code-split multi-chunk PWA (`dist/`) deployed to GitHub Pages.
- **Views & Locales:** 5 top-level views (`atelier`, `constellation`, `exercises`, `bosses`, `progress`) and 4 UI/curriculum locales (`de`, `en`, `fr`, `it`; default `de`). Secondary views/modals (`AppViewRouter.tsx`, `AppOverlayHost.tsx`, `VisualLabHost.tsx`), non-`de` UI/curriculum locale chunks, and Lean source chunks load lazily and are precached/cached offline by `dist/sw.js`.
- **Authoritative Files:**
  - Data schemas: `src/types.ts`
  - Shared browser + Node 22 engines: `src/data/{courseAssembly,progressionRules,prerequisiteDiagnostics,todaySessionPlanner}.ts`
  - Architecture & tour rules: `ARCHITECTURE.md`
  - Canonical curriculum (`de` + math + Lean receipts): `content/<course>/{course.json, bosses.json, counterexamples.json, stages/*.json, exercises/*.json}`
  - Translation overlays (`en`, `fr`, `it`): `content/<course>/locales/{en,fr,it}/...`
  - UI i18n dictionaries & strict `UiTextMap`: `src/i18n/{index.ts, de.json, en.json, fr.json, it.json}`
  - Static invariants, KaTeX & Lean gates: `tools/validate.ts` and `tools/validate/{checks,bosses,exercises,leanGates}.ts`
  - Offline Lean 4 + Mathlib4 (`v4.16.0`) proof factory: `factory/verify_lean.ts` and `factory/lean_project/Generated/*.lean`
  - Local Companion & dual-transport MCP (`127.0.0.1:4177` + stdio): `tools/{companion,mcp-server,mcp-config}.ts`, `tools/mcp/*.ts`
  - Conflict-safe GitHub BYOS Auto-Sync & Subscription AI Handoff: `src/utils/sync/*.ts`, `src/utils/ai/*.ts`

## 2. Generated & Protected Artifacts (Enforced by `.agents/hooks.json`)
- **Never edit** `dist/*`, `.tools/*`, `factory/lean_project/.lake/*`, or `node_modules/*` directly. Edit `src/` or `content/` and rebuild via `tools\npm.cmd run build`.
- **Rebuild before E2E:** `tests/e2e.ts` serves `dist/` directly. Always run `tools\npm.cmd run build` (or `npm run build`) after `src/` or `content/` changes before running `test:e2e`.
- **Never hand-edit or delete Lean receipts:** Keep the entire `verification` object (`leanSource`, `axioms`, `theoremName`, etc.) in `content/<course>/exercises/*.json` and `bosses.json` strictly synced with `factory/lean_project/Generated/<id>.lean` via `node factory/verify_lean.ts --attach ...`.

## 3. Toolchain & Verification Gates (Pure Node.js 22 / TypeScript)
Portable Node.js 22 and Lean 4 toolchains live in `.tools/node/` and `.tools/lean/` (gitignored). On Windows, prefer `tools\npm.cmd` (or `tools\lean.cmd`), falling back to `npm` / `node` on Linux/CI. CI (`.github/actions/verify/action.yml`) enforces all gates below:

```powershell
# Inspect covered curriculum items or untranslated fields in <0.2s (avoid reading all JSONs)
tools\npm.cmd run catalog
node tools/catalog.ts --course analysis1 --stage 01-ch1.json
tools\npm.cmd run validate:missing

# Static content, Lean receipt, ESLint, and dual TypeScript gates
tools\npm.cmd run validate:stats
tools\npm.cmd run validate:strict
tools\npm.cmd run verify:lean:receipts
tools\npm.cmd run lint   # enforces --max-warnings=0
tools\npm.cmd run typecheck
tools\npm.cmd run typecheck:tools

# Unit, validator/guardrail, and MCP/Companion integration suites
tools\npm.cmd test
tools\npm.cmd run test:validate
tools\npm.cmd run test:mcp

# Code-split PWA production build (`dist/`) & headless Edge/Chromium CDP E2E suite
tools\npm.cmd run build
tools\npm.cmd run test:e2e
```

## 4. Universal Content & Engineering Invariants
- **German-First Curriculum Split (`de` vs. `locales/`):** Canonical files under `content/<course>/` (outside `locales/`) must contain **only `"de"`** in every localized field (`{"de": "..."}`). Put `en`, `fr`, and `it` strings strictly in ID-keyed overlays under `content/<course>/locales/<loc>/...`.
- **Swiss German Orthography (`ss`, never `ß`):** `ß` and `ẞ` are strictly banned everywhere across `content/` and `src/i18n/` (including *Bolzano-Weierstrass* across all locales).
- **Course-Specific Professor Notation:** Analysis 1 (Schlein) uses `0 \in \mathbb{N}`, semicolon intervals `(a; b)` / `[a; b]`, `\log` (never `\ln`), and `\operatorname{Ran}` (never `Bild`). Linear Algebra I (Kresch) uses `K` (never `\mathbb{K}`), `\dim(V)` (never `\dim_K`), `\operatorname{im}` & `\operatorname{rk}` (never `Bild`/`Rang`), `A^t` (never `A^T`/`A^\top`), and `E_n` (never `I_n`).
- **Node 22 Native TypeScript CLI Rules:** Scripts in `tools/**`, `factory/*.ts`, `tests/**`, `.agents/hooks/**`, and shared `src/data/*.ts` run directly on Node 22 via type-stripping: avoid `enum`, `namespace`, and parameter properties; always use `import type` for types and explicit `.ts` extensions on relative imports.
- **UI i18n, Light Mode & Tour Sync:** Keep 100% key and `{placeholder}` parity across `src/i18n/{de,en,fr,it}.json` (`UiTextMap`), add `src/styles/themes.css` Light Mode overrides for any new dark-only utility classes (`lightModeContrastGuard.test.ts`), and keep `OnboardingGuideModal.tsx`, `UiTourOverlay.tsx` (`data-tour`), and `guide*`/`tour*` keys synchronized with a non-blocking first-visit banner.
- **Plan-to-Diff Closure (Never Rely on Green CI Alone):** When executing an approved multi-step or multi-phase plan, never declare completion based on passing CI gates alone. Before finishing, re-read every bullet, doc update, and listed regression test in the plan artifact line by line against `git status` and `git diff` (especially after context compaction). When authoring new plans, inline each required regression test directly inside the phase that owns the change rather than only in a separate bottom list.

## 5. Workspace Customizations Map (`.agents/`)
- **Deterministic Guardrails:** `.agents/hooks.json` + `.agents/hooks/guard.ts` (tested by `npm run test:hooks`).
- **Scoped Rules (`.agents/rules/`):** `curriculum-and-i18n.md`, `node22-shared-ts.md`, `ui-pwa-theme.md`, `security-mcp-sync.md` (auto-loaded by file glob).
- **Custom Specialist Subagents (`.agents/agents/`):** `curriculum-auditor`, `lean-prover`, `security-sync-reviewer`, `release-verifier`.
- **On-Demand Skills (`.agents/skills/`):** `curriculum-authoring`, `lean-proof-verification`, `ui-pwa-and-e2e`, `mcp-sync-and-ai`.
