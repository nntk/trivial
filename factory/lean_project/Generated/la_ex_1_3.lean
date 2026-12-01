import Mathlib.Algebra.Polynomial.Basic
import Mathlib.Algebra.Polynomial.Monic
import Mathlib.Data.Rat.Defs

open Polynomial

/-- In `ℚ[T]`, `T - 1` is the monic gcd of `T^3 - 1` and `T^2 - 1`,
    with Bézout identity `1 * (T^3 - 1) + (-T) * (T^2 - 1) = T - 1`. -/
theorem la_ex_1_3 :
    let a : ℚ[X] := X ^ 3 - 1
    let b : ℚ[X] := X ^ 2 - 1
    let d : ℚ[X] := X - 1
    let s : ℚ[X] := 1
    let t : ℚ[X] := -X
    d.Monic ∧ d ∣ a ∧ d ∣ b ∧ (∀ c : ℚ[X], c ∣ a → c ∣ b → c ∣ d) ∧ s * a + t * b = d := by
  intro a b d s t
  have hbez : s * a + t * b = d := by
    dsimp [a, b, d, s, t]
    ring
  refine ⟨?_, ?_, ?_, ?_, hbez⟩
  · exact monic_X_sub_C 1
  · refine ⟨X ^ 2 + X + 1, ?_⟩
    dsimp [a, d]
    ring
  · refine ⟨X + 1, ?_⟩
    dsimp [b, d]
    ring
  · intro c hca hcb
    rw [← hbez]
    exact dvd_add (dvd_mul_of_dvd_right hca s) (dvd_mul_of_dvd_right hcb t)
