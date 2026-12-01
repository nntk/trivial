import Mathlib.LinearAlgebra.Matrix.Adjugate
import Mathlib.LinearAlgebra.Matrix.NonsingularInverse

theorem la_ex_3_4 {K : Type*} [Field K] {n : ℕ} (hn : 2 ≤ n) (A : Matrix (Fin n) (Fin n) K) :
    A.adjugate.det = A.det ^ (n - 1) := by
  have hmul : A * A.adjugate = A.det • (1 : Matrix (Fin n) (Fin n) K) := Matrix.mul_adjugate A
  by_cases hdet : A.det = 0
  · have hpow : (0 : K) ^ (n - 1) = 0 := zero_pow (by omega)
    rw [hdet, hpow]
    by_contra hne
    have hunit : IsUnit A.adjugate :=
      (Matrix.isUnit_iff_isUnit_det A.adjugate).mpr (isUnit_iff_ne_zero.mpr hne)
    have h0 : A * A.adjugate = 0 := by rw [hmul, hdet, zero_smul]
    have hA0 : A = 0 := hunit.mul_left_eq_zero.mp h0
    have hadj0 : A.adjugate = 0 := by
      rw [hA0]
      ext i j
      rw [Matrix.adjugate_apply, Matrix.zero_apply]
      have hne_idx : ∃ k : Fin n, k ≠ j := by
        by_cases hj : j = ⟨0, by omega⟩
        · exact ⟨⟨1, by omega⟩, by rw [hj]; intro h; simp [Fin.ext_iff] at h⟩
        · exact ⟨⟨0, by omega⟩, Ne.symm hj⟩
      rcases hne_idx with ⟨k, hk⟩
      exact Matrix.det_eq_zero_of_row_eq_zero k (fun l => by simp [Matrix.updateRow_ne hk])
    exact hne (by rw [hadj0, Matrix.det_zero ⟨⟨0, by omega⟩⟩])
  · have hdetmul : A.det * A.adjugate.det = A.det ^ n := by
      have h := congrArg Matrix.det hmul
      rw [Matrix.det_mul, Matrix.det_smul, Matrix.det_one, mul_one, Fintype.card_fin] at h
      exact h
    have hpow : A.det ^ n = A.det * A.det ^ (n - 1) := by
      rw [← pow_succ', Nat.sub_add_cancel (by omega)]
    rw [hpow] at hdetmul
    exact mul_left_cancel₀ hdet hdetmul
