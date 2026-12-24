# Curriculum JSON Schemas, Overlay Format & Professor Notation

## 1. Orthography & Course-Specific LaTeX Bans (`tools/validate.py`)

### Universal Rule (All Courses & All Locales)
- **Swiss German (`ss` only):** `ß` and `ẞ` are rejected anywhere in `content/` and `src/i18n/` (write `heisst`, `gleichmässig`, `grösste`, `Weierstrass`).

### Analysis 1 (`trivial_analysis1_v1` — Prof. B. Schlein)
| Concept | Required Notation | Banned (Fails `validate.py`) |
| :--- | :--- | :--- |
| Natural numbers | $0 \in \mathbb{N}$; positive integers $\mathbb{N} \setminus \{0\}$ | Assuming $0 \notin \mathbb{N}$ |
| Intervals | Semicolons: `(a; b)`, `[a; b]`, `[a; \infty)` | Comma intervals `(a, b)` when ambiguous |
| Natural logarithm | `\log x` | `\ln` |
| Range / image of $f$ | `\operatorname{Ran} f` | `\operatorname{Bild}`, `\mathrm{Bild}` |
| Subsets & power set | `A \subset B` (allows `=`), `P(M)` | — |

### Linear Algebra I (`trivial_linalg1_v1` — Prof. A. Kresch)
| Concept | Required Notation | Banned (Fails `validate.py`) |
| :--- | :--- | :--- |
| Base field | Plain `K` | `\mathbb{K}` |
| Dimension | `\dim(V)` or `\dim V` | `\dim_K` |
| Image & rank | `\operatorname{im}(f)`, `\operatorname{rk}(A)` | `\operatorname{Bild}`, `\mathrm{Bild}`, `\operatorname{Rang}`, `\mathrm{Rang}` |
| Matrix transpose | `A^t` | `A^T`, `A^\top` |
| Identity matrix | `E_n` | `I_n` |
| Adjugate & char. poly. | `A^\#`, `P_A(T) = \det(TE_n - A)` | — |

---

## 2. Canonical `de` JSON Templates

### Stage File (`content/<course>/stages/NN-chK.json`)
```json
{
  "id": "ana_stage_1",
  "key": "Ch. 1",
  "chapterPrefixes": ["Ch. 1"],
  "shortTitle": { "de": "Kap. 1 · Grundlagen" },
  "label": { "de": "Kap. 1: Grundbegriffe" },
  "cards": [
    {
      "id": "ana_def_1_2",
      "chapterRef": "Ch. 1.2, Def. 1.2",
      "category": "axiom",
      "isStarter": true,
      "formulaLatex": "P(M) := \\{A : A \\subset M\\}",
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
        "boundaryNonExample": { "de": "..." }
      }
    }
  ],
  "recipes": [
    {
      "id": "ana_rec_1_1",
      "inputs": ["ana_cat_contra", "ana_def_1_2"],
      "outputCardId": "ana_thm_1_1",
      "reactionExplanation": { "de": "..." }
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

### Exercise File (`content/<course>/exercises/NN-chK.json`)
- `difficulty`: `"warmup" | "standard" | "exam"`
- `kind`: `"true_false" | "multiple_choice" | "self_check" | "guided_proof"`
- `guided_proof` steps (`guidedSteps[]`):
  - `role`: `"select_block" | "unfold_def" | "adapt_step" | "conclude"`
  - `mechanic`:
    - `"select_blocks"` -> `poolCardIds: string[]`, `requiredCardIds: string[]` (`requiredCardIds` subset of `poolCardIds`), optional `wrongFeedback: {"de": "..."}`
    - `"fill_template"` -> `inputMode: "tokens" | "freeform"`, `template: {"de": "... {{b1}} ..."}`, `blanks: [{ "id": "b1", "acceptedTokenIds" | "acceptedExpressions": [...], "wrongFeedback"?: {"de": "..."} }]`, optional `tokens: [{ "id": "t1", "label": {"de": "..."} }]`
    - `"freeform_step"` -> `checklist: [{"de": "..."}]`
    - `"choice"` -> `options: [{ "id": "a", "text": {"de": "..."}, "feedback"?: {"de": "..."} }]`, `correctOptionId: "a"`

---

## 3. ID-Keyed Locale Overlay Format (`content/<course>/locales/<loc>/...`)

Overlays omit all structural/LaTeX/Lean properties and map arrays by stable key:
- Entities with `"id"` (`cards`, `auxiliaryCards`, `recipes`, `bosses`, `phase1Hypotheses`, `exercises`, `options`, `guidedSteps`, `blanks`, `tokens`, `counterexamples`, `hypotheses`) -> object keyed by `item.id`.
- `chapters` in `course.json` -> object keyed by `chapter.key` (e.g. `"Ch. 1"`).
- `nearMisses` in `stages/*.json` -> object keyed by sorted `"<a>+<b>"` input card IDs (e.g. `"ana_def_1_2+ana_def_1_5"`).
- Leaf arrays of localized strings (`hints`, `checklist`) -> `string[]` of identical length to the canonical `de` list.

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
        "boundaryNonExample": "..."
      }
    }
  },
  "recipes": {
    "ana_rec_1_1": {
      "reactionExplanation": "..."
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
      "hints": ["Start from $f(x_1) = f(x_2)$ and apply $g$ to both sides."],
      "solution": "If $f(x_1) = f(x_2)$, then..."
    }
  }
}
```
*(Note: `tools/validate.py` automatically rejects any unknown/stale IDs or mismatched array lengths in `locales/<loc>/`.)*
