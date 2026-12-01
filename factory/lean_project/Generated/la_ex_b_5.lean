import Mathlib.LinearAlgebra.Matrix.Adjugate
import Mathlib.Data.Matrix.Notation
import Mathlib.Tactic.FinCases

open Matrix

theorem la_ex_b_5 (A : Matrix (Fin 2) (Fin 2) ℤ) :
    Function.Surjective A.mulVec ↔ (A.det = 1 ∨ A.det = -1) := by
  constructor
  · intro hsurj
    obtain ⟨u0, hu0⟩ := hsurj ![1, 0]
    obtain ⟨u1, hu1⟩ := hsurj ![0, 1]
    let B : Matrix (Fin 2) (Fin 2) ℤ := Matrix.of (fun i j => if j = 0 then u0 i else u1 i)
    have hAB : A * B = 1 := by
      ext i j
      fin_cases j
      · have h0 := congr_fun hu0 i
        fin_cases i <;>
          simpa [B, Matrix.mul_apply, Matrix.mulVec, dotProduct, Matrix.one_apply] using h0
      · have h1 := congr_fun hu1 i
        fin_cases i <;>
          simpa [B, Matrix.mul_apply, Matrix.mulVec, dotProduct, Matrix.one_apply] using h1
    have hdet : A.det * B.det = 1 := by
      rw [← Matrix.det_mul, hAB, Matrix.det_one]
    exact Int.isUnit_iff.mp (isUnit_of_mul_eq_one A.det B.det hdet)
  · intro hdet w
    rcases hdet with h1 | hm1
    · refine ⟨A.adjugate.mulVec w, ?_⟩
      rw [Matrix.mulVec_mulVec, Matrix.mul_adjugate, h1, one_smul, Matrix.one_mulVec]
    · refine ⟨(-A.adjugate).mulVec w, ?_⟩
      rw [Matrix.mulVec_mulVec, Matrix.mul_neg, Matrix.mul_adjugate, hm1, neg_smul, one_smul,
        neg_neg, Matrix.one_mulVec]
