import Mathlib.Data.Matrix.Basis

open Matrix

/-- The center of `M_n(K)` consists precisely of the scalar matrices `c • 1`. -/
theorem la_ex_2a_3 {K : Type*} [Field K] {n : ℕ} (A : Matrix (Fin n) (Fin n) K) :
    (∀ B : Matrix (Fin n) (Fin n) K, A * B = B * A) ↔
      ∃ c : K, A = c • (1 : Matrix (Fin n) (Fin n) K) := by
  constructor
  · intro hcomm
    by_cases hn : n = 0
    · subst hn
      refine ⟨0, ?_⟩
      ext i
      exact i.elim0
    · let i0 : Fin n := ⟨0, Nat.pos_of_ne_zero hn⟩
      refine ⟨A i0 i0, ?_⟩
      ext i j
      by_cases hij : i = j
      · subst hij
        have h := congr_fun (congr_fun (hcomm (Matrix.stdBasisMatrix i i0 1)) i) i0
        simp [Matrix.mul_apply, Matrix.stdBasisMatrix, Matrix.one_apply] at h ⊢
        exact h
      · have h := congr_fun (congr_fun (hcomm (Matrix.stdBasisMatrix j j 1)) i) j
        simp [Matrix.mul_apply, Matrix.stdBasisMatrix, Matrix.one_apply, hij, Ne.symm hij] at h ⊢
        exact h
  · rintro ⟨c, rfl⟩ B
    simp [Matrix.smul_mul, Matrix.mul_smul]
