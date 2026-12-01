import Mathlib.Analysis.SpecialFunctions.Complex.Log

theorem ana_ex_6_3 (z : ℂ) :
    Complex.exp z = -1 ↔ ∃ k : ℤ, z = Complex.I * (Real.pi + 2 * Real.pi * k) := by
  rw [← Complex.exp_pi_mul_I, Complex.exp_eq_exp_iff_exists_int]
  constructor
  · rintro ⟨k, hk⟩
    exact ⟨k, by rw [hk]; ring⟩
  · rintro ⟨k, hk⟩
    exact ⟨k, by rw [hk]; ring⟩
