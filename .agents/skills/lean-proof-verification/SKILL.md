---
name: lean-proof-verification
description: >-
  Formalize, debug, verify, and attach offline Lean 4 + Mathlib4 (v4.16.0)
  proof receipts for Trivial exercises and Proof Bosses via factory/verify_lean.ts.
  Activate whenever creating or modifying .lean files in factory/lean_project/Generated/
  or updating verification fields in exercise/boss JSON files.
---

# Lean 4 Proof Verification & Receipt Attachment

Trivial formalizes exercises and Proof Bosses in **Lean 4 (`v4.16.0`) + Mathlib4 (`v4.16.0`)** completely offline using the pre-cached Lake build in `factory/lean_project/` and the portable toolchain in `.tools/lean/bin/` (wrapped by `tools\lean.cmd` and the Node 22 script `factory/verify_lean.ts`).

## 1. File Naming, Sync & Bundle-Splitting Contract

- Every verified exercise or boss with ID `<item_id>` (`^[A-Za-z0-9_-]+$`, e.g., `ana_ex_1_2`) must live at:
  `factory/lean_project/Generated/<item_id>.lean`
- **Never hand-edit `verification.leanSource`** in `content/<course>/exercises/*.json` or `content/<course>/bosses.json` (blocked by `.agents/hooks/guard.ts`). Always attach receipts via `node factory/verify_lean.ts --attach ...`.
- **Never leave orphaned `.lean` files** in `factory/lean_project/Generated/` — `npm run verify:lean:receipts` (run in CI) fails on both orphaned `.lean` files and any character drift between `Generated/<item_id>.lean` and the embedded `verification.leanSource` on disk.
- At Vite build time, `stripInlineLeanSource()` (`vite.config.ts`) strips `leanSource` from bundled canonical JSONs so Lean code loads lazily on demand via `src/data/leanSources.ts` (`content-lean-sources-*`), while keeping canonical JSONs on disk untouched for CI receipt checks.

## 2. Three Strict Verification Gates (`tools/validate/leanGates.ts` & `factory/verify_lean.ts`)

Static gates are centralized in `tools/validate/leanGates.ts` (shared by `factory/verify_lean.ts`, `tools/validate/checks.ts`, and `.agents/hooks/guard.ts`). Every `.lean` proof must pass all three gates:

1. **Zero-Warning Compilation:** Executed inside `factory/lean_project` via `lake env lean -Dlinter.unusedVariables=true -DwarningAsError=true` (unused variables and tactic warnings are hard errors).
2. **Comment- and String-Stripped Static Ban (`stripLeanComments` handles `--`, nested `/- ... -/`, `"..."`, and `r#"..."#`):** Code outside comments/strings must **never** contain:
   - `sorry`, `sorryAx`, `admit`
   - `native_decide` or `unsafe`
   - `axiom` declarations (custom axioms, including `open ... in axiom`)
   - Disallowed `set_option` overrides (only `maxHeartbeats`, `maxRecDepth`, and `pp.*` are allowed)
   - `#eval` commands (including `open ... in #eval`)
   - `@[implemented_by]`, `@[extern]`, or standalone `attribute [implemented_by|extern]`
   - Metaprogramming / syntax / custom notation (`elab`, `elab_rules`, `macro`, `macro_rules`, `syntax`, `declare_syntax_cat`, `notation`, `infix`/`infixl`/`infixr`, `prefix`, `postfix`, `initialize`, `builtin_initialize`, `run_cmd`)
   - Trivial `theorem ... : True :=` declarations
3. **Standard Axiom Footprint Only:** `#print axioms <theoremName>` is checked behind a cryptographic sentinel and may depend **only** on `{"propext", "Classical.choice", "Quot.sound"}`.

## 3. Workflow: Author, Verify & Atomically Attach

1. Write or update `factory/lean_project/Generated/<item_id>.lean` declaring `theorem <item_id> ... := by ...` (for `false` True/False statements, formalize the negation `¬ (...)` with a concrete counterexample witness).
2. Verify and atomically attach the receipt into the canonical `de` JSON in a single command:

```powershell
node factory/verify_lean.ts `
  --file factory/lean_project/Generated/<item_id>.lean `
  --theorem <item_id> `
  --attach content/<course>/exercises/<stage_file>.json `
  --id <item_id>
```

*(For Proof Bosses, pass `--attach content/<course>/bosses.json --id <boss_id>`.)*

## 4. Mandatory Verification Steps

```powershell
# Fast <0.3s receipt drift & static gate check (identical to GitHub Actions CI)
tools\npm.cmd run verify:lean:receipts

# Validate JSON schema & embedded Lean receipt gates
tools\npm.cmd run validate

# Run validator + Lean static-gate + guardrail hook regression tests
tools\npm.cmd run test:validate

# Optional: full Lean 4 + Mathlib4 re-compilation across all Generated/*.lean
tools\npm.cmd run verify:lean
```
