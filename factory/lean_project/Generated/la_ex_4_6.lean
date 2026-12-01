import Mathlib.Data.Matrix.Mul
import Mathlib.Algebra.Field.Basic

open Matrix

theorem la_ex_4_6 {K : Type*} [Field K] {n : ℕ} (A : Matrix (Fin n) (Fin n) K)
    (hproj : A * A = A) (lam : K) (v : Fin n → K) (hv0 : v ≠ 0) (heig : A.mulVec v = lam • v) :
    lam = 0 ∨ lam = 1 := by
  have h1 : (lam * lam) • v = lam • v := by
    calc
      (lam * lam) • v = lam • (lam • v) := by rw [MulAction.mul_smul]
      _ = lam • A.mulVec v := by rw [heig]
      _ = A.mulVec (lam • v) := by rw [Matrix.mulVec_smul]
      _ = A.mulVec (A.mulVec v) := by rw [heig]
      _ = (A * A).mulVec v := by rw [Matrix.mulVec_mulVec]
      _ = A.mulVec v := by rw [hproj]
      _ = lam • v := heig
  have h2 : (lam * (lam - 1)) • v = 0 := by
    have hsub : (lam * lam - lam) • v = 0 := by
      rw [sub_smul, h1, sub_self]
    rwa [mul_sub, mul_one]
  rcases smul_eq_zero.mp h2 with hlam | hv
  · rcases mul_eq_zero.mp hlam with h0 | h1'
    · exact Or.inl h0
    · exact Or.inr (sub_eq_zero.mp h1')
  · exact absurd hv hv0
