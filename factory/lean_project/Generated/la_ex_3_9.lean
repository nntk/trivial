import Mathlib.LinearAlgebra.Matrix.Determinant.Basic

theorem la_ex_3_9 {K : Type*} [Field K] (h2 : (2 : K) ≠ 0) {n : ℕ}
    (A : Matrix (Fin n) (Fin n) K) :
    (A.transpose * A = 1 → A.det = 1 ∨ A.det = -1) ∧
    (Odd n → A.transpose = -A → A.det = 0) := by
  constructor
  · intro horth
    have hsq : A.det * A.det = 1 := by
      have h := congrArg Matrix.det horth
      rw [Matrix.det_mul, Matrix.det_transpose, Matrix.det_one] at h
      exact h
    exact mul_self_eq_one_iff.mp hsq
  · intro hodd hskew
    have hdet : A.det = (-1 : K) ^ n * A.det := by
      have h := congrArg Matrix.det hskew
      rw [Matrix.det_transpose, Matrix.det_neg, Fintype.card_fin] at h
      exact h
    rw [hodd.neg_one_pow, neg_one_mul] at hdet
    have htwo : (2 : K) * A.det = 0 := by
      rw [two_mul]
      exact eq_neg_iff_add_eq_zero.mp hdet
    exact (mul_eq_zero.mp htwo).resolve_left h2
