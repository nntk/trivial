import Mathlib.LinearAlgebra.Matrix.ToLinearEquiv

open Matrix

theorem la_ex_4_5 {K : Type*} [Field K] {n : ℕ} (A : Matrix (Fin n) (Fin n) K) :
    (∃ v : Fin n → K, v ≠ 0 ∧ A.mulVec v = (0 : K) • v) ↔ A.det = 0 := by
  simp only [zero_smul]
  exact Matrix.exists_mulVec_eq_zero_iff
