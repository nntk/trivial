import Mathlib.Data.Matrix.Basic
import Mathlib.LinearAlgebra.Matrix.ToLin
import Mathlib.Data.Real.Basic
import Mathlib.Tactic.Ring

/-- Linear Algebra I Exercise `la_ex_4_triage`:
    Any involution `A ∈ M_4(ℝ)` (`A^2 = E_4`) decomposes every vector `v ∈ ℝ^4`
    into a sum of eigenvectors with eigenvalues `+1` and `-1`. -/
theorem la_ex_4_triage (A : Matrix (Fin 4) (Fin 4) ℝ) (hinv : A * A = 1)
    (v : Fin 4 → ℝ) :
    ∃ v₁ v₂ : Fin 4 → ℝ,
      v = v₁ + v₂ ∧ A.mulVec v₁ = v₁ ∧ A.mulVec v₂ = -v₂ := by
  refine ⟨(1 / 2 : ℝ) • (v + A.mulVec v), (1 / 2 : ℝ) • (v - A.mulVec v), ?_, ?_, ?_⟩
  · ext i
    simp only [Pi.add_apply, Pi.sub_apply, Pi.smul_apply, smul_eq_mul]
    ring
  · have hAA : A.mulVec (A.mulVec v) = v := by
      rw [Matrix.mulVec_mulVec, hinv, Matrix.one_mulVec]
    rw [Matrix.mulVec_smul, Matrix.mulVec_add, hAA, add_comm]
  · have hAA : A.mulVec (A.mulVec v) = v := by
      rw [Matrix.mulVec_mulVec, hinv, Matrix.one_mulVec]
    rw [Matrix.mulVec_smul, Matrix.mulVec_sub, hAA]
    ext i
    simp only [Pi.neg_apply, Pi.sub_apply, Pi.smul_apply, smul_eq_mul]
    ring
