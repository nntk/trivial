import Mathlib.Data.ZMod.Basic
import Mathlib.Data.Matrix.Notation
import Mathlib.Data.Matrix.Mul

open Matrix

theorem la_ex_b_2 :
    let A : Matrix (Fin 2) (Fin 1) (ZMod 6) := ![![2], ![3]]
    Function.Injective A.mulVec ∧ ¬ Function.Surjective A.mulVec := by
  intro A
  constructor
  · intro x y hxy
    have h0 : (2 : ZMod 6) * x 0 = 2 * y 0 := by
      have := congr_fun hxy 0
      simpa [A, Matrix.mulVec, dotProduct] using this
    have h1 : (3 : ZMod 6) * x 0 = 3 * y 0 := by
      have := congr_fun hxy 1
      simpa [A, Matrix.mulVec, dotProduct] using this
    ext i
    fin_cases i
    calc
      x 0 = 3 * x 0 - 2 * x 0 := by ring
      _ = 3 * y 0 - 2 * y 0 := by rw [h1, h0]
      _ = y 0 := by ring
  · intro hsurj
    obtain ⟨x, hx⟩ := hsurj ![0, 1]
    have h0 : (2 : ZMod 6) * x 0 = 0 := by
      have := congr_fun hx 0
      simpa [A, Matrix.mulVec, dotProduct] using this
    have h1 : (3 : ZMod 6) * x 0 = 1 := by
      have := congr_fun hx 1
      simpa [A, Matrix.mulVec, dotProduct] using this
    have hx0 : x 0 = 1 := by
      calc
        x 0 = 3 * x 0 - 2 * x 0 := by ring
        _ = 1 - 0 := by rw [h1, h0]
        _ = 1 := by ring
    rw [hx0, mul_one] at h0
    exact (by decide : (2 : ZMod 6) ≠ 0) h0
