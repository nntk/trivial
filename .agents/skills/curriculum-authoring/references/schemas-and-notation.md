# Curriculum JSON Schemas, Overlay Format & Professor Notation

## 1. Orthography, KaTeX & Course-Specific LaTeX Bans (`tools/validate.ts`)

### Universal Rules (All Courses & All Locales)
- **Swiss German (`ss` only):** `ß` and `ẞ` are rejected anywhere in `content/` and `src/i18n/` (write `heisst`, `gleichmässig`, `grösste`, `Weierstrass`).
- **KaTeX Compilation & Hygiene:** Every inline `$...$` / `$$...$$` span and raw LaTeX field (`formulaLatex`, `formalNegationLatex`, `counterexampleLatex`) is compiled with `katex.renderToString(..., { throwOnError: true, strict: false, trust: false })`. Raw LaTeX fields must never contain unescaped `$`. Never embed ASCII control characters (watch `\v`/`\t`/`\b` typos in JSON strings — always double-escape `\\varepsilon`, `\\to`, `\\beta`).

### Analysis 1 (`trivial_analysis1_v1` — Prof. B. Schlein)
| Concept | Required Notation | Banned (Fails `validate.ts`) |
| :--- | :--- | :--- |
| Natural numbers | $0 \in \mathbb{N}$; positive integers $\mathbb{N} \setminus \{0\}$ | Assuming $0 \notin \mathbb{N}$ |
| Intervals | Semicolons: `(a; b)`, `[a; b]`, `[a; \infty)` | Comma intervals `(a, b)`, `[a, b]` |
| Natural logarithm | `\log x` | `\ln` |
| Range / image of $f$ | `\operatorname{Ran} f` | `\operatorname{Bild}`, `\mathrm{Bild}` |
| Subsets & power set | `A \subset B` (allows `=`), `P(M)` | — |

### Linear Algebra I (`trivial_linalg1_v1` — Prof. A. Kresch)
| Concept | Required Notation | Banned (Fails `validate.ts`) |
| :--- | :--- | :--- |
| Base field | Plain `K` | `\mathbb{K}` |
| Dimension | `\dim(V)` or `\dim V` | `\dim_K` |
| Image & rank | `\operatorname{im}(f)`, `\operatorname{rk}(A)` | `\operatorname{Bild}`, `\mathrm{Bild}`, `\operatorname{Rang}`, `\mathrm{Rang}` |
| Matrix transpose | `A^t` | `A^T`, `A^\top` |
| Identity matrix | `E_n` | `I_n` |
| Adjugate & char. poly. | `A^\#`, `P_A(T) = \det(TE_n - A)` | — |

### Valid Shared Enums (`src/types.ts` & `tools/validate/checks.ts`)
- **`MisconceptionTag`:** `"quantifier_order" | "missing_hypothesis" | "domain_or_char_edge_case" | "algebraic_bound" | "converse_confusion" | "logical_negation"`
- **`VisualLabId`:** `"eps_n" | "eps_delta_ivt" | "linmap_2d" | "deriv_integral"`

---

## 2. Canonical `de` JSON Templates

### Stage File (`content/<course>/stages/NN-chK.json`)
```json
{
  "id": "ana_stage_1",
  "key": "Ch. 1",
  "chapterPrefixes": ["Ch. 1"],
  "semesterWeeks": [1, 2],
  "shortTitle": { "de": "Kap. 1 · Grundlagen" },
  "label": { "de": "Kap. 1: Grundbegriffe" },
  "cards": [
    {
      "id": "ana_def_1_2",
      "chapterRef": "Ch. 1.2, Def. 1.2",
      "category": "axiom",
      "isStarter": true,
      "formulaLatex": "P(M) := \\{A : A \\subset M\\}",
      "visualLabId": "eps_n",
      "text": {
        "de": {
          "title": "Potenzmenge $P(M)$",
          "shortDesc": "Menge aller Teilmengen einer Grundmenge $M$ (Def. 1.2).",
          "intuition": "..."
        }
      },
      "operational": {
        "proofOpener": { "de": "..." },
        "formalNegationLatex": "...",
        "negationNote": { "de": "..." },
        "boundaryExample": { "de": "..." },
        "boundaryNonExample": { "de": "..." },
        "whenToApply": { "de": "..." },
        "hypothesisChecklist": [{ "de": "..." }],
        "typicalTrap": { "de": "..." }
      }
    }
  ],
  "recipes": [
    {
      "id": "ana_rec_1_1",
      "inputs": ["ana_cat_contra", "ana_def_1_2"],
      "outputCardId": "ana_thm_1_1",
      "reactionExplanation": { "de": "..." },
      "socraticHint": { "de": "..." },
      "justificationCheck": {
        "prompt": { "de": "..." },
        "options": [
          {
            "id": "a",
            "text": { "de": "..." },
            "isCorrect": true,
            "feedback": { "de": "..." }
          },
          {
            "id": "b",
            "text": { "de": "..." },
            "isCorrect": false,
            "feedback": { "de": "..." },
            "misconceptionTag": "logical_negation"
          },
          {
            "id": "c",
            "text": { "de": "..." },
            "isCorrect": false,
            "feedback": { "de": "..." },
            "misconceptionTag": "missing_hypothesis"
          }
        ]
      }
    }
  ],
  "nearMisses": [
    {
      "inputs": ["ana_def_1_5", "ana_def_1_2"],
      "explanation": { "de": "..." },
      "counterexampleLatex": "D = \\{x \\in M : x \\notin f(x)\\} \\notin f(M)"
    }
  ]
}
```
*(In `justificationCheck.options`: 3–4 options with exactly 1 `isCorrect: true`. In `semesterWeeks`: non-empty integer array with values in `1..14`.)*

### Exercise File (`content/<course>/exercises/NN-chK.json`)
- `difficulty`: `"warmup" | "standard" | "exam"`
- `kind`: `"true_false" | "multiple_choice" | "self_check" | "guided_proof"`
- Optional pedagogy fields on exercises:
  - `misconceptionTag?: MisconceptionTag`
  - `visualLabId?: VisualLabId`
  - `rubric?: { maxPoints: number, criteria: [{ id, points, label: {"de": "..."}, misconceptionTag? }], commonMistakes?: [{ id, label: {"de": "..."}, fatal: boolean, misconceptionTag }] }` *(criteria points must sum to `maxPoints`)*
  - `verification?: LeanVerification` *(attached ONLY via `node factory/verify_lean.ts --attach ...`)*
- `guided_proof` steps (`guidedSteps[]`):
  - Base fields: `id`, `role` (`"select_block" | "unfold_def" | "adapt_step" | "conclude"`), `prompt`, `canonicalProofLine`, optional `hint`, `stepHints?: [{"de": "..."}]` (1–3 progressive Socratic tiers), `given?: [{"de": "..."}]`, `goal?: {"de": "..."}`, `misconceptionTag?`.
  - `mechanic`:
    - `"select_blocks"` -> `poolCardIds: string[]`, `requiredCardIds: string[]` (`requiredCardIds` subset of `poolCardIds`), optional `wrongFeedback: {"de": "..."}`
    - `"fill_template"` -> `inputMode: "tokens" | "freeform"`, `template: {"de": "... {{b1}} ..."}`, `blanks: [{ id, placeholder?, acceptedTokenIds? | acceptedExpressions? | numericRange?: { min?, max?, minExclusive?, maxExclusive?, integerOnly? }, wrongFeedback?, misconceptionTag? }]`, optional `tokens: [{ id, label: {"de": "..."} }]`, optional `linearRelation?: { coeffs: Record<string, number>, rhs: number, integerOnly?: boolean }`
    - `"freeform_step"` -> `checklist: [{"de": "..."}]`
    - `"choice"` -> `options: [{ id, text: {"de": "..."}, feedback?, misconceptionTag? }]`, `correctOptionId`

### Boss File (`content/<course>/bosses.json`) & Counterexamples (`counterexamples.json`)
- `bosses[]`: `id`, `tier` (`1|2|3|4`), `requiredTheoremIds`, `title`, `problemStatement`, `phase1Hypotheses` (`[{ id, cardId, text }]`), optional `phase1Distractors` (`[{ id, text, rejectReason, misconceptionTag? }]`), `phase2Target` (`{ inputs, auxiliaryCardId, explanation }`), optional `phase2Hints`, `phase3Strike` (`{ inputs, victoryProofSkeleton }`), optional `phase3Hints`, optional `phase4Audit` (`[{ id, prompt, options: [{ id, text, isCorrect, feedback, misconceptionTag? }] }]` with >=2 options and 1 correct), optional `verification` (via `verify_lean.ts`).
- `counterexamples[]`: `id`, `courseId`, `cardId`, `chapterRef`, `theoremTitle`, `theoremStatement`, `hypotheses` (`[{ id, hypothesisLabel, prompt, misconceptionTag?, options: [{ id, text, isCorrect, explanation }] }]` with >=2 options and 1 correct).

---

## 3. ID-Keyed Locale Overlay Format (`content/<course>/locales/<loc>/...`)

Overlays omit all structural/LaTeX/Lean properties and follow `mergeLocaleOverlay()` in `src/data/courseAssembly.ts`:
- **Arrays of objects with `"id"`** (`cards`, `auxiliaryCards`, `recipes`, `justificationCheck.options`, `bosses`, `phase1Hypotheses`, `phase1Distractors`, `phase4Audit`, `phase4Audit[*].options`, `exercises`, `options`, `guidedSteps`, `blanks`, `tokens`, `rubric.criteria`, `rubric.commonMistakes`, `counterexamples`, `hypotheses`) -> JSON object keyed by `item.id`.
- **`chapters`** in `course.json` -> JSON object keyed by `chapter.key` (e.g. `"Ch. 1"`).
- **`nearMisses`** in `stages/*.json` -> JSON object keyed by sorted `"<a>+<b>"` input card IDs (e.g. `"ana_def_1_2+ana_def_1_5"`).
- **Leaf arrays of localized strings** (`hints`, `checklist`, `hypothesisChecklist`, `stepHints`, `given`, `phase2Hints`, `phase3Hints`) -> `string[]` of identical length to the canonical `de` list.

### Stage Overlay Example (`locales/en/stages/01-ch1.json`)
```json
{
  "shortTitle": "Ch. 1 · Foundations",
  "label": "Ch. 1: Basic Concepts",
  "cards": {
    "ana_def_1_2": {
      "text": {
        "title": "Power Set $P(M)$",
        "shortDesc": "Set of all subsets of a ground set $M$ (Def. 1.2).",
        "intuition": "..."
      },
      "operational": {
        "proofOpener": "...",
        "negationNote": "...",
        "boundaryExample": "...",
        "boundaryNonExample": "...",
        "whenToApply": "...",
        "hypothesisChecklist": ["..."],
        "typicalTrap": "..."
      }
    }
  },
  "recipes": {
    "ana_rec_1_1": {
      "reactionExplanation": "...",
      "socraticHint": "...",
      "justificationCheck": {
        "prompt": "...",
        "options": {
          "a": { "text": "...", "feedback": "..." },
          "b": { "text": "...", "feedback": "..." },
          "c": { "text": "...", "feedback": "..." }
        }
      }
    }
  },
  "nearMisses": {
    "ana_def_1_2+ana_def_1_5": {
      "explanation": "..."
    }
  }
}
```

### Exercise Overlay Example (`locales/en/exercises/01-ch1.json`)
```json
{
  "exercises": {
    "ana_ex_1_2": {
      "title": "Composition and Injectivity",
      "prompt": "Let $f : X \\to Y$ and $g : Y \\to Z$...",
      "options": {
        "a": { "text": "$f$ is injective (but $g$ need not be injective)." },
        "b": { "text": "$g$ is injective (but $f$ need not be injective)." }
      },
      "rubric": {
        "criteria": {
          "c1": { "label": "Starts from $f(x_1) = f(x_2)$." }
        },
        "commonMistakes": {
          "m1": { "label": "Assumes $g$ is injective without proof." }
        }
      },
      "hints": ["Start from $f(x_1) = f(x_2)$ and apply $g$ to both sides."],
      "solution": "If $f(x_1) = f(x_2)$, then..."
    }
  }
}
```
*(Note: `tools/validate.ts` automatically rejects unknown/stale IDs, mismatched array lengths, invalid `{{blank_id}}` refs, KaTeX parse errors, and course notation violations across all overlays.)*
