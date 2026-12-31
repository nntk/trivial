---
name: curriculum-authoring
description: >-
  Author, edit, translate, or audit Trivial mathematics curriculum data under
  content/<course>/ (cards, 2-input synthesis recipes, near-miss counterexamples,
  practice and guided_proof exercises, Proof Bosses, counterexample drills, and
  locales/{en,fr,it}/ overlays) or run batch translation/expansion workflows.
  Activate whenever inspecting or modifying files in content/.
---

# Curriculum Authoring & Translation Runbook

Trivial separates curriculum content into **canonical German (`de`) source-of-truth files** and **ID-keyed translation overlays** (`en`, `fr`, `it`) so authoring stays fast, human-readable, and token-efficient. Overlays for `en`, `fr`, and `it` are lazy-loaded as separate Vite chunks (`src/data/courses.ts`).

Read [references/schemas-and-notation.md](./references/schemas-and-notation.md) whenever writing JSON structures, pedagogical fields, overlays, or mathematical LaTeX formulas.

## 1. Inspect Coverage Before Reading Large JSONs

Never load all chapter files just to see what exists. Query the live Node 22 catalog CLI in `<0.2s`:

```powershell
# High-level per-course & per-stage summary table
tools\npm.cmd run catalog

# Detailed cards, recipes, near-misses, exercises (+ Lean badges) for one stage
node tools/catalog.ts --course analysis1 --stage 01-ch1.json

# List only untranslated EN/FR/IT field paths across content/
tools\npm.cmd run validate:missing
```

## 2. Authoring Canonical German (`de`) Content First

1. **Edit only canonical files** under `content/<course>/`:
   - `course.json` — Course metadata, `notationHint`, `chapters`, ordered `stageFiles` (every JSON filename in `stages/` and `exercises/` must appear in `stageFiles`, and every course directory must appear in `content/courses.json`).
   - `stages/NN-chK.json` — Stage metadata (incl. optional `semesterWeeks` in `1..14`), `cards` (incl. `operational` guides & `visualLabId`), `recipes` (incl. `socraticHint` & `justificationCheck`), `nearMisses`.
   - `exercises/NN-chK.json` — Chapter practice & `guided_proof` exercises (incl. `rubric`, `misconceptionTag`, `visualLabId`, `stepHints`, `given`/`goal`, `numericRange`, `linearRelation`, and Lean `verification` receipts).
   - `bosses.json` — `auxiliaryCards` + multi-phase `bosses` (incl. `phase1Distractors`, `phase2Hints`, `phase3Hints`, `phase4Audit`, and Lean `verification` receipts).
   - `counterexamples.json` — "Drop a Hypothesis" `counterexamples` drills (with `misconceptionTag` and 1 correct option per case).
2. **Keep canonical files `de`-only:** Every localized field in canonical files must be `{"de": "..."}` (or `{"de": {"title": "...", "shortDesc": "...", "intuition": "..."}}` for `card.text`). Do **not** put `en`, `fr`, or `it` keys in canonical files — both `tools/validate.ts` and `.agents/hooks/guard.ts` reject inline non-`de` keys.
3. **Never hand-edit `verification.leanSource`:** Keep Lean receipts synchronized via `node factory/verify_lean.ts --attach ...` (see the `lean-proof-verification` skill).
4. **Enforce DAG, KaTeX & Notation Invariants:**
   - Starters (`category: "axiom" | "catalyst"`) must have `isStarter: true`; discoverable theorems (`category: "theorem"`) must have `isStarter: false`.
   - Every theorem card must be produced by a unique 2-input recipe (`inputs: [a, b]`, `a != b`, 1:1 `outputCardId`) in the **same** stage file, using inputs from the **same or earlier** stages (`stage(input) <= stage(output)`), with 100% BFS reachability from starter cards and unique unordered input pairs.
   - `nearMisses` input pairs must be unique and disjoint from all recipes.
   - All inline `$...$`/`$$...$$` spans and raw LaTeX fields (`formulaLatex`, `formalNegationLatex`, `counterexampleLatex`) must compile cleanly with KaTeX (`throwOnError: true`), have zero ASCII control characters, follow Swiss German orthography (`ss`, zero `ß`/`ẞ`), and obey the professor notation rules in [schemas-and-notation.md](./references/schemas-and-notation.md).

## 3. Completing `en` / `fr` / `it` Translation Overlays Later

Translations live in `content/<course>/locales/{en,fr,it}/<relative_path>` mirroring the canonical path (e.g., `content/analysis1/locales/en/stages/01-ch1.json`).

- **ID-keyed overlays:** Arrays of entities with `id` (or `chapter.key` in `course.json`, or sorted `"<a>+<b>"` for `nearMisses`) are JSON objects keyed by that stable ID, while leaf localized string arrays (`hints`, `checklist`, `hypothesisChecklist`, `stepHints`, `given`, `phase2Hints`, `phase3Hints`) are plain `string[]` matching the canonical array length. See [schemas-and-notation.md](./references/schemas-and-notation.md).
- **Template blank parity:** In `guided_proof` `fill_template` steps, every translated `template` must contain the exact same `{{blank_id}}` placeholders as `de`.
- **Parallel batch translation via `run_workflow`:** When multiple files or locales need translation, invoke `run_workflow` with `ScriptPath: "D:\\wengm\\Documents\\workspace\\Trivial\\tools\\workflows\\parallel_content.py"` and `Args: {"course": "<course>", "mode": "translate"}`. It queries `node tools/catalog.ts --json-missing` and fans out parallel subagents strictly into `locales/{en,fr,it}/`.

## 4. Mandatory Verification Steps

Run after every curriculum or overlay edit (or delegate an independent audit to the `curriculum-auditor` custom subagent):

```powershell
tools\npm.cmd run validate:stats
tools\npm.cmd run verify:lean:receipts
tools\npm.cmd run test:validate
tools\npm.cmd test
```

*(When verifying 100% 4-locale completion after a translation pass, run `tools\npm.cmd run validate:strict`.)*
