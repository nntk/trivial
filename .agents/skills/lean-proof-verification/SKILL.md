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

## 1. File Naming & Sync Contract

- Every verified exercise or boss with ID `<item_id>` (`^[A-Za-z0-9_-]+$`, e.g., `ana_ex_1_2`) must live at:
  `factory/lean_project/Generated/<item_id>.lean`
- Never leave unattached `.lean` files in `factory/lean_project/Generated/` — `npm run verify:lean:receipts` (run in CI) fails on both **orphaned `.lean` files** and **any character drift** between `Generated/<item_id>.lean` and the embedded `verification.leanSource` field in the canonical `de` JSON (`content/<course>/exercises/*.json` or `content/<course>/bosses.json`).

## 2. Three Strict Verification Gates (`factory/verify_lean.ts`)

Every `.lean` proof must pass all three gates enforced by `verifyLeanFile()`:

1. **Zero-Warning Compilation:** Executed inside `factory/lean_project` via `lake env lean -Dlinter.unusedVariables=true -DwarningAsError=true` (all unused variables or tactic warnings are hard errors).
2. **Comment-Stripped Static Ban:** Even outside comments, the proof must **never** contain:
   - `sorry`, `sorryAx`, `admit`
   - `axiom` declarations (custom axioms)
   - `native_decide` or `unsafe`
   - `#eval`
   - `@[implemented_by]` or `@[extern]`
   - `set_option warningAsError ...` or `set_option linter.* ...`
   - Metaprogramming / compile-time execution (`elab`, `macro`, `macro_rules`, `syntax`, `initialize`, `builtin_initialize`, `run_cmd`)
3. **Standard Axiom Footprint Only:** `#print axioms <theoremName>` is checked behind a cryptographic sentinel and may depend **only** on `{"propext", "Classical.choice", "Quot.sound"}`.

## 3. Workflow: Author, Verify & Atomically Attach

1. Write or update `factory/lean_project/Generated/<item_id>.lean` declaring `theorem <item_id> ... := by ...` (for `false` True/False statements, formalize the negation `¬ (...)` with a concrete witness).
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

# Optional: full Lean 4 + Mathlib4 re-compilation across all Generated/*.lean
tools\npm.cmd run verify:lean
```
