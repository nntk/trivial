import Mathlib.Data.Matrix.Rank
import Mathlib.Data.Real.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring
import Mathlib.Tactic.FinCases

open Matrix

/-- The matrix `A = !![1, 2, 3; 2, 4, 6; 1, 3, 5]` over `ℝ` has rank `2`. -/
theorem la_ex_2a_2 :
    Matrix.rank (!![1, 2, 3; 2, 4, 6; 1, 3, 5] : Matrix (Fin 3) (Fin 3) ℝ) = 2 := by
  let A : Matrix (Fin 3) (Fin 3) ℝ := !![1, 2, 3; 2, 4, 6; 1, 3, 5]
  change Matrix.rank A = 2
  rw [Matrix.rank]
  -- Show range(A.mulVecLin) has finrank 2 by exhibiting a basis of 2 linearly independent columns
  have hker : LinearMap.ker A.mulVecLin = Submodule.span ℝ {![1, -2, 1]} := by
    ext v
    simp only [LinearMap.mem_ker, Matrix.mulVecLin_apply, Submodule.mem_span_singleton]
    constructor
    · intro hv
      have h0 : v 0 + 2 * v 1 + 3 * v 2 = 0 := by
        have := congr_fun hv 0
        simp [A, Matrix.mulVec, dotProduct, Fin.sum_univ_three] at this
        linarith
      have h2 : v 0 + 3 * v 1 + 5 * v 2 = 0 := by
        have := congr_fun hv 2
        simp [A, Matrix.mulVec, dotProduct, Fin.sum_univ_three] at this
        linarith
      refine ⟨v 2, ?_⟩
      ext i
      fin_cases i <;> simp <;> linarith
    · rintro ⟨c, rfl⟩
      ext i
      fin_cases i <;> simp [A, Matrix.mulVec, dotProduct, Fin.sum_univ_three] <;> ring
  have hker_dim : Module.finrank ℝ (LinearMap.ker A.mulVecLin) = 1 := by
    rw [hker]
    refine finrank_span_singleton ?_
    intro h0
    have := congr_fun h0 0
    simp at this
  have hnullity := LinearMap.finrank_range_add_finrank_ker A.mulVecLin
  rw [Module.finrank_fin_fun, hker_dim] at hnullity
  omega
