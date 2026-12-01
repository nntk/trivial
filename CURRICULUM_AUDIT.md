# Stage 1: Curriculum Audit & Verification Blueprint

**Project:** Trivial (Custom Skript-Driven Edition)  
**Architecture:** Single self-contained `index.html` with Course Switcher (Analysis 1 + Lineare Algebra I), Chapter-by-Chapter Campaign Progression (+ toggleable Free Mode), separate `localStorage` persistence per `courseId`, full `EN` | `DE` | `FR` i18n (default `de`).  
**Source Scripts & Full Statement Inventories:**
- `621541analysis1-2026.pdf` — *Analysis 1* (Herbst 2026), Prof. Dr. Benjamin Schlein → Full 172-statement catalog in [ANALYSIS1_STATEMENTS.md](file:///D:/wengm/Documents/workspace/Trivial/ANALYSIS1_STATEMENTS.md) (46 Definitions + 126 Sätze/Propositionen/Lemmata/Korollare across Ch. 1–8)
- `621480linalgih26.pdf` — *Skript: Lineare Algebra I* (Herbst 2026), Prof. Dr. A. Kresch → Full statement catalog in [LINALG1_STATEMENTS.md](file:///D:/wengm/Documents/workspace/Trivial/LINALG1_STATEMENTS.md) (60 numbered results `1.1–4.10, B.1` + 53 formal unnumbered Definitions across Ch. 1–4 & Appendices A–B)

---

## Course 1: Analysis 1

- **`courseId`:** `trivial_analysis1_v1`
- **Primary Language:** `de` (Swiss German orthography: `ss` instead of `ß`, e.g., *heisst*, *gleichmässig*, *grösste*)
- **Exact Notation Conventions (Schlein):**
  - Natural numbers include $0$: $0 \in \mathbb{N}$ (Def. 2.1); positive integers $\mathbb{N}\setminus\{0\}$.
  - Subsets: $A \subset B$ allows equality; complement $A^c := X \setminus A$; power set $P(M)$; range $\operatorname{Ran} f$.
  - Intervals use semicolons: $(a; b)$, $[a; b]$, $(a; b]$, $[a; b)$, $[a; \infty)$.
  - Sequence convergence: $\forall \varepsilon > 0\;\exists n_0 = n_0(\varepsilon)\text{ s.d. } n > n_0 \Rightarrow |a_n - a| < \varepsilon$; subsequences $a_{n_j}$.
  - Natural logarithm is $\log x$ (not $\ln x$, Sec. 6.3).
  - One-sided limits: $\lim_{x \uparrow a} f(x)$, $\lim_{x \downarrow a} f(x)$; punctured interval $(a-\varepsilon; a) \cup (a; a+\varepsilon)$.
  - Power series convergence radius: $\rho := 1 / \limsup_{k\to\infty} |a_k|^{1/k}$.
  - Taylor polynomial $p_{m-1}(x)$ with Lagrange remainder $\frac{f^{(m)}(\xi)}{m!}(x-a)^m$ (Satz 7.25).
  - Riemann integral: partition (*Teilung*) $T$, mesh $\|T\|$, upper/lower sums $\overline{S}(T), \underline{S}(T)$, oscillation $\sigma(f, J)$.

### 1.1 Starter Cards (10 Cards: 6 Axioms/Definitions + 4 Catalysts)

| # | Card ID | Category | Ch. Ref | Title (DE / EN / FR) |
|---|---|---|---|---|
| 1 | `ana_ax_complete` | `axiom` | Ch. 2.3 | Ordnungsvollständigkeit von $\mathbb{R}$ / Order Completeness of $\mathbb{R}$ / Complétude de l'ordre de $\mathbb{R}$ |
| 2 | `ana_def_seq` | `axiom` | Ch. 3.1 | Folgenkonvergenz / Sequence Convergence / Convergence d'une suite |
| 3 | `ana_def_series` | `axiom` | Ch. 4.1 | Reihe & Partialsumme / Series & Partial Sums / Série et sommes partielles |
| 4 | `ana_def_cont` | `axiom` | Ch. 5.1 | Stetigkeit ($\varepsilon$-$\delta$) / Continuity ($\varepsilon$-$\delta$) / Continuité ($\varepsilon$-$\delta$) |
| 5 | `ana_def_diff` | `axiom` | Ch. 7.1 | Differenzierbarkeit / Differentiability / Dérivabilité |
| 6 | `ana_def_riemann` | `axiom` | Ch. 8.1 | Riemann-Summen $\overline{S}(T), \underline{S}(T)$ / Riemann Sums / Sommes de Riemann |
| 7 | `ana_cat_contra` | `catalyst` | Ch. 1.1 | Widerspruchsbeweis / Proof by Contradiction / Raisonnement par l'absurde |
| 8 | `ana_cat_eps` | `catalyst` | Ch. 2.3 | $\varepsilon$-Abschätzung & Dreiecksungleichung / $\varepsilon$-Estimation & Triangle Inequality / Majoration en $\varepsilon$ et inégalité triangulaire |
| 9 | `ana_cat_subseq` | `catalyst` | Ch. 3.3 | Teilfolgen & $\limsup/\liminf$ / Subsequence Extraction & $\limsup/\liminf$ / Extraction de sous-suites |
| 10 | `ana_cat_aux` | `catalyst` | Ch. 5.3 | Hilfsfunktion-Konstruktion / Auxiliary Function Construction / Construction d'une fonction auxiliaire |

### 1.2 Discoverable Theorems & Acyclic DAG (19 Theorems, Total = 29 Cards)

| # | Output Card ID | Ch. Ref | Theorem Title (DE / EN) | Input A | Input B | DAG Depth |
|---|---|---|---|---|---|---|
| 1 | `ana_thm_sup` | Ch. 2.3 (Prop. 2.11–2.12) | Supremumprinzip / Supremum Principle | `ana_ax_complete` | `ana_cat_eps` | 1 |
| 2 | `ana_thm_seq_cont` | Ch. 5.1 (Prop. 5.2) | Folgenstetigkeit / Sequential Continuity | `ana_def_cont` | `ana_def_seq` | 1 |
| 3 | `ana_thm_unif_lim` | Ch. 5.4 (Prop. 5.22) | Stetigkeit bei gleichmässiger Konvergenz / Uniform Limit Continuity | `ana_def_cont` | `ana_cat_eps` | 1 |
| 4 | `ana_thm_archimedes` | Ch. 2.3 (Satz 2.13, Kor. 2.14) | Archimedes-Prinzip / Archimedean Property | `ana_thm_sup` | `ana_cat_contra` | 2 |
| 5 | `ana_thm_monotone` | Ch. 3.2 (Prop. 3.11) | Monotone Konvergenz / Monotone Convergence | `ana_thm_sup` | `ana_def_seq` | 2 |
| 6 | `ana_thm_ivt` | Ch. 5.3 (Satz 5.16) | Zwischenwertsatz / Intermediate Value Theorem | `ana_def_cont` | `ana_thm_sup` | 2 |
| 7 | `ana_thm_lim_int` | Ch. 8.5 (Satz 8.13) | Vertauschung von Grenzwert & Integral / Limit-Integral Exchange | `ana_def_riemann` | `ana_thm_unif_lim` | 2 |
| 8 | `ana_thm_bw` | Ch. 3.3 (Kor. 3.21) | Satz von Bolzano-Weierstrass / Bolzano-Weierstrass Theorem | `ana_thm_monotone` | `ana_cat_subseq` | 3 |
| 9 | `ana_thm_cauchy` | Ch. 3.4 (Satz 3.23) | Cauchy-Kriterium für Folgen / Cauchy Criterion for Sequences | `ana_thm_bw` | `ana_cat_eps` | 4 |
| 10 | `ana_thm_max` | Ch. 5.3 (Satz 5.18) | Satz vom Maximum / Extreme Value Theorem | `ana_thm_seq_cont` | `ana_thm_bw` | 4 |
| 11 | `ana_thm_unif_cont` | Ch. 5.3 (Satz 5.20) | Gleichmässige Stetigkeit auf $[a;b]$ / Uniform Continuity on $[a;b]$ | `ana_def_cont` | `ana_thm_bw` | 4 |
| 12 | `ana_thm_majorant` | Ch. 4.2 (Satz 4.5, Prop. 4.7–4.8) | Majorantenkriterium & Abs. Konvergenz / Comparison Test & Abs. Convergence | `ana_def_series` | `ana_thm_cauchy` | 5 |
| 13 | `ana_thm_rolle` | Ch. 7.3 (Satz 7.8) | Satz von Rolle / Rolle's Theorem | `ana_def_diff` | `ana_thm_max` | 5 |
| 14 | `ana_thm_riem_cont` | Ch. 8.1 (Prop. 8.5) | Integrierbarkeit stetiger Funktionen / Integrability of Continuous Functions | `ana_def_riemann` | `ana_thm_unif_cont` | 5 |
| 15 | `ana_thm_root_ratio` | Ch. 4.2 (Prop. 4.11, Satz 4.12) | Wurzel- & Quotientenkriterium / Root & Ratio Tests | `ana_thm_majorant` | `ana_cat_subseq` | 6 |
| 16 | `ana_thm_mvt` | Ch. 7.3 (Satz 7.9) | Mittelwertsatz / Mean Value Theorem | `ana_thm_rolle` | `ana_cat_aux` | 6 |
| 17 | `ana_thm_ftc` | Ch. 8.2 (Satz 8.10) | Hauptsatz der Integralrechnung / Fundamental Theorem of Calculus | `ana_thm_riem_cont` | `ana_def_diff` | 6 |
| 18 | `ana_thm_pow_series` | Ch. 6.1 (Satz 6.1–6.2) | Potenzreihen & Konvergenzradius $\rho$ / Power Series & Radius $\rho$ | `ana_thm_unif_lim` | `ana_thm_root_ratio` | 7 |
| 19 | `ana_thm_taylor` | Ch. 7.6 (Satz 7.25) | Taylor-Approximation (Lagrange-Restglied) / Taylor's Theorem | `ana_thm_mvt` | `ana_def_diff` | 7 |

### 1.3 Near-Miss Counterexamples (9 Pairs — Disjoint from All 19 Recipes)

| # | Input A | Input B | Mathematical Pitfall & Counterexample |
|---|---|---|---|
| 1 | `ana_def_series` | `ana_def_seq` | $a_n \to 0 \not\Rightarrow \sum a_n$ converges: $\sum_{j=1}^\infty \frac{1}{j} = \infty$. |
| 2 | `ana_def_cont` | `ana_def_diff` | Continuity $\not\Rightarrow$ differentiability: $f(x) = |x|$ at $x_0 = 0$. |
| 3 | `ana_def_cont` | `ana_cat_aux` | Pointwise limit of continuous functions can be discontinuous: $f_n(x) = x^n$ on $[0;1]$. |
| 4 | `ana_def_riemann` | `ana_def_seq` | Pointwise convergence does not allow $\lim \int = \int \lim$: moving tent $f_n \to 0$ with $\int_0^1 f_n = 1$. |
| 5 | `ana_def_riemann` | `ana_cat_eps` | Boundedness alone does not imply Riemann integrability: Dirichlet function $D(x) = \mathbf{1}_{\mathbb{Q}}(x)$. |
| 6 | `ana_def_cont` | `ana_cat_contra` | Open interval breaks compactness/maximum/uniform continuity: $f(x) = 1/x$ on $(0;1)$. |
| 7 | `ana_def_series` | `ana_cat_contra` | Convergence $\not\Rightarrow$ absolute convergence: $\sum_{j=1}^\infty \frac{(-1)^{j-1}}{j}$ converges conditionally (Riemann rearrangement). |
| 8 | `ana_thm_taylor` | `ana_cat_aux` | $C^\infty \not\Rightarrow$ analytic: $f(x) = e^{-1/x}$ ($x>0$), $0$ ($x\le 0$) has identically zero Taylor series at $0$. |
| 9 | `ana_thm_mvt` | `ana_thm_pow_series` | Mean Value Theorem fails for $\mathbb{C}$-valued functions: $f(x) = e^{ix}$ on $[0; 2\pi]$ has $f(0)=f(2\pi)=1$ but $|f'(x)|=1\ne 0$. |

### 1.4 Proof Bosses (Analysis 1 — 4 Tiered Original Challenges)

1. **Boss 1 (`ana_boss_1`, Tier 1 — Warm-up): Fixpunkt auf $[0;1]$**
   - **Required Theorems:** `['ana_thm_ivt']`
   - **Problem:** Continuous $f:[0;1]\to[0;1]$ with $f(0)>0$ and $f(1)<1$; prove $\exists c\in(0;1): f(c)=c$.
   - **Phase 1 Hypotheses:** `ana_b1_h1` ($f$ stetig auf $[0;1]$), `ana_b1_h2` ($f(0) > 0 \wedge f(1) < 1$).
   - **Phase 2 Auxiliary:** `ana_b1_h2` + `ana_cat_aux` $\to$ `ana_b1_aux` ($h(x) := f(x)-x$, continuous with $h(0)>0>h(1)$).
   - **Phase 3 Strike:** `ana_b1_aux` + `ana_thm_ivt` $\to$ Victory!

2. **Boss 2 (`ana_boss_2`, Tier 2 — Midterm): Geometrische Kontraktion**
   - **Required Theorems:** `['ana_thm_cauchy', 'ana_thm_majorant']`
   - **Problem:** Real sequence $(a_n)_{n\in\mathbb{N}}$ with $|a_{n+1}-a_n| \le 3^{-n}$ for all $n\in\mathbb{N}$; prove $(a_n)$ converges in $\mathbb{R}$.
   - **Phase 1 Hypotheses:** `ana_b2_h1` ($(a_n)$ reelle Folge), `ana_b2_h2` ($|a_{n+1}-a_n| \le 3^{-n}$).
   - **Phase 2 Auxiliary:** `ana_b2_h2` + `ana_cat_eps` $\to$ `ana_b2_aux` (Telescoping bound $|a_m - a_n| \le \sum_{k=n}^{m-1} 3^{-k} < \frac{3}{2}3^{-n} < \varepsilon$).
   - **Phase 3 Strike:** `ana_b2_aux` + `ana_thm_cauchy` $\to$ Victory!

3. **Boss 3 (`ana_boss_3`, Tier 3 — Final Exam): Logarithmische Tangenten-Schranke**
   - **Required Theorems:** `['ana_thm_mvt', 'ana_thm_rolle']`
   - **Problem:** Prove $\log(1+x) > \frac{x}{1+x}$ for all $x > 0$.
   - **Phase 1 Hypotheses:** `ana_b3_h1` ($x > 0$), `ana_b3_h2` ($\log(1+t)$ diff'bar auf $(0;\infty)$ mit $(\log)'(u)=1/u$).
   - **Phase 2 Auxiliary:** `ana_b3_h2` + `ana_cat_aux` $\to$ `ana_b3_aux` ($g(t) := \log(1+t) - \frac{t}{1+t}$, $g(0)=0$, $g'(t)=\frac{t}{(1+t)^2}>0$).
   - **Phase 3 Strike:** `ana_b3_aux` + `ana_thm_mvt` $\to$ Victory!

4. **Boss 4 (`ana_boss_4`, Tier 4 — Honors/Transfer): Gliedweise Integration einer Funktionenreihe**
   - **Required Theorems:** `['ana_thm_majorant', 'ana_thm_unif_lim', 'ana_thm_lim_int']`
   - **Problem:** Continuous $f_n:[0;1]\to\mathbb{R}$ with $|f_n(x)| \le 2^{-n}$ for all $x\in[0;1], n\in\mathbb{N}$; prove $S(x)=\sum_{n=0}^\infty f_n(x)$ is continuous and $\int_0^1 S(x)\,dx = \sum_{n=0}^\infty \int_0^1 f_n(x)\,dx$.
   - **Phase 1 Hypotheses:** `ana_b4_h1` ($f_n$ stetig auf $[0;1]$), `ana_b4_h2` ($|f_n(x)| \le 2^{-n}$ gleichmässig).
   - **Phase 2 Auxiliary:** `ana_b4_h2` + `ana_thm_majorant` $\to$ `ana_b4_aux` (Partial sums $S_N \to S$ uniformly on $[0;1]$, so $S$ is continuous).
   - **Phase 3 Strike:** `ana_b4_aux` + `ana_thm_lim_int` $\to$ Victory!

### 1.5 Chapter-by-Chapter Progression (7 Stages — Strict Chapter-Monotonicity Verified)

In Campaign Mode (`sandboxMode: false`, default), learners unlock chapters sequentially; completing all theorems of Stage $k$ unlocks Stage $k+1$ and grants its starter definitions/catalysts. Every single one of the 19 recipes strictly satisfies $\max(\text{stage}(A), \text{stage}(B)) \le \text{stage}(\text{Out})$.

| Stage | Chapter(s) | Starters Granted on Unlock | Target Theorems to Clear Stage | Bosses Reachable |
|---|---|---|---|---|
| 1 | `Ch. 1–2` Grundlagen & $\mathbb{R}$ | `ana_ax_complete`, `ana_cat_contra`, `ana_cat_eps` (3) | `ana_thm_sup`, `ana_thm_archimedes` (2) | — |
| 2 | `Ch. 3` Konvergenz von Folgen | `ana_def_seq`, `ana_cat_subseq` (2) | `ana_thm_monotone`, `ana_thm_bw`, `ana_thm_cauchy` (3) | — |
| 3 | `Ch. 4` Reihen | `ana_def_series` (1) | `ana_thm_majorant`, `ana_thm_root_ratio` (2) | Boss 2 (`ana_boss_2`) |
| 4 | `Ch. 5` Stetigkeit | `ana_def_cont`, `ana_cat_aux` (2) | `ana_thm_seq_cont`, `ana_thm_ivt`, `ana_thm_max`, `ana_thm_unif_cont`, `ana_thm_unif_lim` (5) | Boss 1 (`ana_boss_1`) |
| 5 | `Ch. 6` Potenzreihen & Elementarfkt. | *(none — combines Ch. 4 & Ch. 5 theorems)* (0) | `ana_thm_pow_series` (1) | — |
| 6 | `Ch. 7` Differentialrechnung | `ana_def_diff` (1) | `ana_thm_rolle`, `ana_thm_mvt`, `ana_thm_taylor` (3) | Boss 3 (`ana_boss_3`) |
| 7 | `Ch. 8` Riemann'sches Integral | `ana_def_riemann` (1) | `ana_thm_riem_cont`, `ana_thm_ftc`, `ana_thm_lim_int` (3) | Boss 4 (`ana_boss_4`) |

---

## Course 2: Lineare Algebra I

- **`courseId`:** `trivial_linalg1_v1`
- **Primary Language:** `de` (Swiss German orthography)
- **Exact Notation Conventions (Kresch):**
  - $0 \in \mathbb{N}$, $\mathbb{N}_{<n}$, $\mathbb{N}_{>0}$; units $R^\times$; characteristic $\operatorname{char}(K)$; finite field $\mathbb{F}_p = \mathbb{Z}/p\mathbb{Z}$; polynomial ring $K[T]$ (indeterminate $T$, monic = *normiert*, $\mathrm{ggT}$).
  - $\operatorname{Hom}_K(V, W)$, $\operatorname{End}_K(V)$, $\ker(f)$, $\operatorname{im}(f)$, $\operatorname{coker}(f)$, $\operatorname{span}(v_i)_{i\in I}$.
  - Matrices $\operatorname{Mat}(m\times n, K)$, $\mathrm{M}_n(K)$, identity matrix $E_n$, $GL_n(K)$, transpose $A^t$, rank $\operatorname{rk}(A)$, column/row spaces $SR(A)$, $ZR(A)$.
  - Equivalence $SAT = B$; similarity $SAS^{-1} = B$.
  - Symmetric group $S_n$, inversions $\operatorname{inv}(\sigma)$, $\operatorname{sgn}(\sigma)$, $P_\sigma$, adjugate (*komplementäre Matrix*) $A^\#$ with $A^\# A = AA^\# = \det(A) E_n$.
  - Eigenspace $\operatorname{Eig}(f,\lambda) := \ker(\lambda\operatorname{id}_V - f)$, characteristic polynomial $P_A := \det(TE_n - A)$, trace $\operatorname{tr}(A)$, minimal polynomial $\mu_A$.

### 2.1 Starter Cards (10 Cards: 6 Axioms/Definitions + 4 Catalysts)

| # | Card ID | Category | Ch. Ref | Title (DE / EN / FR) |
|---|---|---|---|---|
| 1 | `la_def_ring_field` | `axiom` | Ch. 1.3–1.4 | Ring, Integritätsbereich & Körper $K$ / Ring, Integral Domain & Field / Anneau, anneau intègre et corps |
| 2 | `la_def_vs` | `axiom` | Ch. 2.1 | Vektorraum & Untervektorraum / Vector Space & Subspace / Espace et sous-espace vectoriel |
| 3 | `la_def_linmap` | `axiom` | Ch. 2.1–2.2 | Lineare Abbildung & Matrix / Linear Map & Matrix / Application linéaire et matrice |
| 4 | `la_def_basis` | `axiom` | Ch. 2.4 | Lineare Unabhängigkeit & Basis / Linear Independence & Basis / Liberté et base |
| 5 | `la_def_perm_multi` | `axiom` | Ch. 3.1–3.2 | Symmetrische Gruppe $S_n$ & Multilinearität / Symmetric Group & Multilinearity / Groupe symétrique et multilinéarité |
| 6 | `la_def_eigen` | `axiom` | Ch. 4.1 | Eigenwert & Eigenraum $\operatorname{Eig}(f,\lambda)$ / Eigenvalue & Eigenspace / Valeur propre et espace propre |
| 7 | `la_cat_induction` | `catalyst` | Ch. 1.1 | Vollständige Induktion / Mathematical Induction / Raisonnement par récurrence |
| 8 | `la_cat_gauss` | `catalyst` | Ch. 2.3 | Elementare Zeilen-/Spaltenumformung / Elementary Row & Column Operations / Opérations élémentaires |
| 9 | `la_cat_dim_count` | `catalyst` | Ch. 2.4 | Basis- & Dimensionszählung / Basis & Dimension Counting / Comptage de dimension |
| 10 | `la_cat_poly` | `catalyst` | Ch. 1.5 | Polynomring $K[T]$ & Auswertung / Polynomial Ring $K[T]$ & Evaluation / Anneau de polynômes $K[T]$ |

### 2.2 Discoverable Theorems & Acyclic DAG (19 Theorems, Total = 29 Cards)

| # | Output Card ID | Ch. Ref | Theorem Title (DE / EN) | Input A | Input B | DAG Depth |
|---|---|---|---|---|---|---|
| 1 | `la_thm_euclid_ggt` | Ch. 1.5 (Prop. 1.12–1.13) | Euklidischer Algorithmus & Bézout-ggT / Euclidean Algorithm & Bézout GCD | `la_def_ring_field` | `la_cat_poly` | 1 |
| 2 | `la_thm_rref` | Ch. 2.3 (Prop. 2.2–2.3) | Gauss-Jordan & Reduzierte Zeilenstufenform / Gauss-Jordan & Unique RREF | `la_def_linmap` | `la_cat_gauss` | 1 |
| 3 | `la_thm_exchange` | Ch. 2.4 (Lemma 2.6, Prop. 2.7) | Austauschlemma & Wohldefiniertheit von $\dim(V)$ / Exchange Lemma & Dimension | `la_def_basis` | `la_cat_dim_count` | 1 |
| 4 | `la_thm_det_exist` | Ch. 3.3 (Theorem 3.4) | Existenz & Leibniz-Formel der Determinante / Existence & Leibniz Formula | `la_def_perm_multi` | `la_cat_induction` | 1 |
| 5 | `la_thm_ufd` | Ch. 1.5–1.6 (Prop. 1.14, 1.16) | Eindeutige Primfaktorzerlegung / Unique Factorization in Euclidean Domains | `la_thm_euclid_ggt` | `la_cat_induction` | 2 |
| 6 | `la_thm_bij_crit` | Ch. 2.4 (Prop. 2.10) | Bijektivitäts-Äquivalenz ($\dim V = \dim W$) / Bijectivity Equivalence | `la_def_linmap` | `la_thm_exchange` | 2 |
| 7 | `la_thm_rank_nullity` | Ch. 2.4 (Prop. 2.12, Kor. 2.13) | Rangsatz & Dimensionsformel / Rank-Nullity & Grassmann Formula | `la_def_vs` | `la_thm_exchange` | 2 |
| 8 | `la_thm_det_mult` | Ch. 3.3 (Prop. 3.5, Kor. 3.6) | Multiplikativität & Ähnlichkeitsinvarianz / Multiplicativity & Similarity Invariance | `la_thm_det_exist` | `la_cat_gauss` | 2 |
| 9 | `la_thm_normalform` | Ch. 2.5 (Prop. 2.15, Kor. 2.16) | Normalform $SAT$ & $\dim SR(A) = \dim ZR(A)$ / Equivalence Normal Form | `la_thm_rref` | `la_thm_rank_nullity` | 3 |
| 10 | `la_thm_laplace` | Ch. 3.4 (Prop. 3.7) | Laplacescher Entwicklungssatz / Laplace Cofactor Expansion | `la_thm_det_mult` | `la_def_perm_multi` | 3 |
| 11 | `la_thm_vandermonde` | Ch. 3.4 (Prop. 3.10) | Vandermonde-Determinante / Vandermonde Determinant | `la_thm_det_mult` | `la_cat_poly` | 3 |
| 12 | `la_thm_charpoly` | Ch. 4.2 (Prop. 4.2–4.3) | Charakteristisches Polynom $P_A$ & Vielfachheiten / Characteristic Polynomial | `la_def_eigen` | `la_thm_det_mult` | 3 |
| 13 | `la_thm_invertible` | Ch. 2.5 (Prop. 2.17) | Invertierbarkeitskriterium ($GL_n(K)$) / Invertibility Criteria | `la_thm_normalform` | `la_thm_bij_crit` | 4 |
| 14 | `la_thm_adjugate` | Ch. 3.4 (Kor. 3.8–3.9) | Komplementäre Matrix $A^\#$ & $GL_n(R)$ / Adjugate Matrix & Ring Invertibility | `la_thm_laplace` | `la_def_ring_field` | 4 |
| 15 | `la_thm_diag_eig` | Ch. 4.1 (Prop. 4.1) | Eigenraum-Diagonalisierbarkeit / Eigenspace Diagonalizability | `la_def_eigen` | `la_thm_vandermonde` | 4 |
| 16 | `la_thm_trigonal` | Ch. 4.2 (Prop. 4.4–4.5) | Trigonalisierbarkeitskriterium / Triangularizability Criterion | `la_thm_charpoly` | `la_cat_induction` | 4 |
| 17 | `la_thm_cayley_ham` | Ch. 4.3 (Theorem 4.6) | Satz von Cayley-Hamilton / Cayley-Hamilton Theorem | `la_thm_charpoly` | `la_thm_adjugate` | 5 |
| 18 | `la_thm_fta_complex` | Ch. 4.4 (Prop. 4.9, Kor. 4.10) | Eigenwerte über $\mathbb{C}$ & Trigonalisierbarkeit / Complex Eigenvalues & Triangularization | `la_thm_trigonal` | `la_thm_rank_nullity` | 5 |
| 19 | `la_thm_minpoly_diag` | Ch. 4.3 (Prop. 4.7) | Minimalpolynom $\mu_A$ & Diagonalisierbarkeit / Minimal Polynomial Diagonalization | `la_thm_cayley_ham` | `la_thm_diag_eig` | 6 |

### 2.3 Near-Miss Counterexamples (9 Pairs — Disjoint from All 19 Recipes)

| # | Input A | Input B | Mathematical Pitfall & Counterexample |
|---|---|---|---|
| 1 | `la_def_linmap` | `la_def_vs` | Non-zero fiber $f^{-1}(w)$ is not a subspace: $f(x,y)=x$, $f^{-1}(1)$ lacks $0$. |
| 2 | `la_def_ring_field` | `la_cat_gauss` | Gauss fails over non-field rings: $a \mapsto 2a$ on $\mathbb{Z}$ has $\det(2)=2\ne 0$ yet $2\notin\mathbb{Z}^\times$. |
| 3 | `la_def_linmap` | `la_cat_dim_count` | Injective $\not\Rightarrow$ surjective in $\infty$-dim: $p \mapsto Tp$ on $K[T]$ misses $1$. |
| 4 | `la_thm_det_exist` | `la_def_vs` | Determinant is not additive on $\mathrm{M}_n(K)$: $\det(E_2+E_2) = 4 \ne 2 = \det(E_2)+\det(E_2)$. |
| 5 | `la_def_eigen` | `la_cat_poly` | Characteristic polynomial may have no roots in $\mathbb{R}$: $\binom{0\;-1}{1\;0}$ has $P_A = T^2+1$. |
| 6 | `la_thm_charpoly` | `la_def_basis` | Splitting of $P_A$ does not imply diagonalizability: shear $\binom{1\;1}{0\;1}$ has $P_A=(T-1)^2$, $\dim\operatorname{Eig}(A,1)=1$. |
| 7 | `la_thm_normalform` | `la_def_eigen` | Matrix equivalence $SAT$ does not preserve eigenvalues: $E_2$ and $2E_2$ are equivalent but have eigenvalues $1$ vs. $2$. |
| 8 | `la_thm_cayley_ham` | `la_cat_poly` | Minimal polynomial need not equal $P_A$: for $E_3$, $\mu_{E_3}=T-1$ while $P_{E_3}=(T-1)^3$. |
| 9 | `la_thm_euclid_ggt` | `la_def_basis` | Finitely generated $R$-modules need not have a basis: $\mathbb{Z}/2\mathbb{Z}$ over $\mathbb{Z}$ has $2\cdot\bar{1}=\bar{0}$. |

### 2.4 Proof Bosses (Lineare Algebra I — 4 Tiered Original Challenges)

1. **Boss 1 (`la_boss_1`, Tier 1 — Warm-up): Projektions-Zerlegung**
   - **Required Theorems:** `['la_thm_rank_nullity']`
   - **Problem:** Finite-dimensional $K$-vector space $V$, $p\in\operatorname{End}_K(V)$ with $p\circ p = p$; prove $V = \ker(p) \oplus \operatorname{im}(p)$.
   - **Phase 1 Hypotheses:** `la_b1_h1` ($p \in \operatorname{End}_K(V), \dim V < \infty$), `la_b1_h2` ($p \circ p = p$).
   - **Phase 2 Auxiliary:** `la_b1_h2` + `la_def_vs` $\to$ `la_b1_aux` (Decomposition $v = (v - p(v)) + p(v)$ and $\ker(p) \cap \operatorname{im}(p) = \{0\}$).
   - **Phase 3 Strike:** `la_b1_aux` + `la_thm_rank_nullity` $\to$ Victory!

2. **Boss 2 (`la_boss_2`, Tier 2 — Midterm): Schiefsymmetrische Singularität**
   - **Required Theorems:** `['la_thm_det_mult', 'la_thm_invertible']`
   - **Problem:** $\operatorname{char}(K)\ne 2$, $n$ odd, $A\in\mathrm{M}_n(K)$ with $A^t = -A$; prove $A \notin GL_n(K)$.
   - **Phase 1 Hypotheses:** `la_b2_h1` ($A^t = -A, \operatorname{char}(K)\ne 2$), `la_b2_h2` ($n$ ungerade).
   - **Phase 2 Auxiliary:** `la_b2_h1` + `la_thm_det_mult` $\to$ `la_b2_aux` ($\det(A)=\det(A^t)=\det(-A)=(-1)^n\det(A)=-\det(A)\Rightarrow\det(A)=0$).
   - **Phase 3 Strike:** `la_b2_aux` + `la_thm_invertible` $\to$ Victory!

3. **Boss 3 (`la_boss_3`, Tier 3 — Final Exam): Matrix-Inverse als Polynom $q(A)$**
   - **Required Theorems:** `['la_thm_cayley_ham', 'la_thm_invertible']`
   - **Problem:** For $A\in GL_n(K)$, prove $\exists q\in K[T]$ with $\deg(q) < n$ such that $A^{-1} = q(A)$.
   - **Phase 1 Hypotheses:** `la_b3_h1` ($A \in GL_n(K) \Rightarrow c_0 = (-1)^n\det(A)\in K^\times$), `la_b3_h2` ($P_A(T) = T^n + c_{n-1}T^{n-1}+\dots+c_0$).
   - **Phase 2 Auxiliary:** `la_b3_h1` + `la_cat_poly` $\to$ `la_b3_aux` (Factor $P_A(T) = T\tilde{q}(T) + c_0$ with $\deg(\tilde{q})=n-1, c_0\ne 0$).
   - **Phase 3 Strike:** `la_b3_aux` + `la_thm_cayley_ham` $\to$ Victory! ($A\tilde{q}(A) = -c_0 E_n \Rightarrow A^{-1} = -c_0^{-1}\tilde{q}(A)$).

4. **Boss 4 (`la_boss_4`, Tier 4 — Honors/Transfer): Diagonalisierbarkeit von Involutionen**
   - **Required Theorems:** `['la_thm_minpoly_diag', 'la_thm_cayley_ham']`
   - **Problem:** $\operatorname{char}(K)\ne 2$, $A\in\mathrm{M}_n(K)$ with $A^2 = E_n$; prove $A$ is diagonalizable over $K$.
   - **Phase 1 Hypotheses:** `la_b4_h1` ($A^2 = E_n$), `la_b4_h2` ($\operatorname{char}(K)\ne 2 \Rightarrow 1 \ne -1$).
   - **Phase 2 Auxiliary:** `la_b4_h1` + `la_cat_poly` $\to$ `la_b4_aux` ($g(T)=T^2-1=(T-1)(T+1)$ satisfies $g(A)=0$, so $\mu_A \mid (T-1)(T+1)$).
   - **Phase 3 Strike:** `la_b4_aux` + `la_thm_minpoly_diag` $\to$ Victory!

### 2.5 Chapter-by-Chapter Progression (4 Stages — Strict Chapter-Monotonicity Verified)

Every single one of the 19 Lineare Algebra I recipes strictly satisfies $\max(\text{stage}(A), \text{stage}(B)) \le \text{stage}(\text{Out})$.

| Stage | Chapter | Starters Granted on Unlock | Target Theorems to Clear Stage | Bosses Reachable |
|---|---|---|---|---|
| 1 | `Ch. 1` Algebraische Strukturen | `la_def_ring_field`, `la_cat_induction`, `la_cat_poly` (3) | `la_thm_euclid_ggt`, `la_thm_ufd` (2) | — |
| 2 | `Ch. 2` Lineare Abb. & Matrizen | `la_def_vs`, `la_def_linmap`, `la_def_basis`, `la_cat_gauss`, `la_cat_dim_count` (5) | `la_thm_rref`, `la_thm_exchange`, `la_thm_bij_crit`, `la_thm_rank_nullity`, `la_thm_normalform`, `la_thm_invertible` (6) | Boss 1 (`la_boss_1`) |
| 3 | `Ch. 3` Die Determinante | `la_def_perm_multi` (1) | `la_thm_det_exist`, `la_thm_det_mult`, `la_thm_laplace`, `la_thm_adjugate`, `la_thm_vandermonde` (5) | Boss 2 (`la_boss_2`) |
| 4 | `Ch. 4` Eigenwerte & Eigenvektoren | `la_def_eigen` (1) | `la_thm_diag_eig`, `la_thm_charpoly`, `la_thm_trigonal`, `la_thm_cayley_ham`, `la_thm_minpoly_diag`, `la_thm_fta_complex` (6) | Boss 3 (`la_boss_3`), Boss 4 (`la_boss_4`) |

---

## Stage 2 Verification Checklist (Against `SPECIFICATION.md`)

- [x] Single self-contained `index.html` with CDN React 18+, ReactDOM, Babel Standalone (dynamic Babel 7/8 `tsx` preset with `{ runtime: 'classic' }` and `ignoreExtensions: true` / `allExtensions: true`), Tailwind CSS, KaTeX (zero ES `import`/`export` statements).
- [x] Course Switcher seamlessly toggles between `trivial_analysis1_v1` and `trivial_linalg1_v1` with atomic independent `localStorage` persistence (`unlockedIds`, `defeatedBossIds`, `sandboxMode`, `locale`) and per-course Reset Progress confirmation.
- [x] Chapter-by-Chapter Progression (`chapterStages`): sequential Campaign Mode by default with chapter-gated synthesis, automatic starter card unlocks upon chapter completion, celebratory Chapter Cleared banner & drawer callout, chapter-aware Hint button, interactive Chapter Progression Rail, and one-click toggle to Free Mode (`sandboxMode`).
- [x] Complete Skript statement tracking files maintained in [ANALYSIS1_STATEMENTS.md](file:///D:/wengm/Documents/workspace/Trivial/ANALYSIS1_STATEMENTS.md) (172 numbered statements) and [LINALG1_STATEMENTS.md](file:///D:/wengm/Documents/workspace/Trivial/LINALG1_STATEMENTS.md) (60 numbered results + 53 definitions).
- [x] Custom `<MathText content={string} />` using `katex.renderToString()` inside `useMemo` + `dangerouslySetInnerHTML` (`throwOnError: false`) supporting both inline `$...$` and display `$$...$$`.
- [x] Full `EN` | `DE` | `FR` i18n defaulting to `de`, zero truncated strings, zero `// TODO` or placeholders.
- [x] Exact professor notation preserved in all formulas & explanations ($0\in\mathbb{N}$, `[a;b]`, $\log$, $\overline{S}(T)/\underline{S}(T)$ for Analysis 1; $E_n$, $A^t$, $\operatorname{rk}(A)$, $\ker/\operatorname{im}$, $A^\#$, $P_A=\det(TE_n-A)$, $\operatorname{Eig}(f,\lambda)$, $\mu_A$ for Lineare Algebra I).
- [x] Strict DAG, chapter-monotonicity, and campaign solvability verified programmatically: all 19 theorems per course reachable sequentially chapter-by-chapter from Stage 1 starters with zero deadlocks, zero cycles, zero undefined IDs, zero recipe/near-miss collisions, and all boss Phase 1–3 IDs valid and reachable once `requiredTheoremIds` are unlocked.
- [x] Mobile-first split UX (35% sticky synthesis chamber / 65% searchable & chapter-filterable deck), dual tap-to-slot + desktop drag-and-drop, Hint highlighter, Discovery Drawer, Near-Miss Counterexample banner with crimson shake, and 3-Phase Boss Arena.
- [x] Copyright-safe clean-room synthesis: 100% original intuition notes, counterexamples, and Proof Boss problems.
