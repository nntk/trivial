import Mathlib.Data.Matrix.Basic
import Mathlib.Algebra.BigOperators.Fin
import Mathlib.Tactic.Ring
import Mathlib.Tactic.FinCases

/-- Linear Algebra I Exercise `la_ex_b_mc1`:
    The linear map induced by `A = (2  3) ∈ M_{1×2}(ℤ)` is surjective `ℤ^2 → ℤ`,
    even though neither entry is a unit in `ℤ` (witness: `3 - 2 = 1`). -/
theorem la_ex_b_mc1 :
    Function.Surjective (Matrix.mulVec (![![(2 : ℤ), 3]] : Matrix (Fin 1) (Fin 2) ℤ)) := by
  intro y
  refine ⟨![-y 0, y 0], ?_⟩
  ext i
  fin_cases i
  simp [Matrix.mulVec, dotProduct, Fin.sum_univ_two]
  ring
