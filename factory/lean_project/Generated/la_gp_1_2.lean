import Mathlib.Data.Int.GCD
import Mathlib.Algebra.Ring.Divisibility.Basic
import Mathlib.Tactic.Ring

/-- Guided Proof `la_gp_1_2` (Lemma von Euklid):
    If `gcd(a, b) = 1` and `a ∣ b * c` in `ℤ`, then `a ∣ c`. -/
theorem la_gp_1_2
    (a b c : ℤ)
    (hcop : Int.gcd a b = 1)
    (hdvd : a ∣ b * c) :
    a ∣ c := by
  have hbez : (1 : ℤ) = a * Int.gcdA a b + b * Int.gcdB a b := by
    have h := Int.gcd_eq_gcd_ab a b
    rw [hcop] at h
    exact h
  have hc : c = a * (Int.gcdA a b * c) + (b * c) * Int.gcdB a b := by
    calc c = 1 * c := (one_mul c).symm
      _ = (a * Int.gcdA a b + b * Int.gcdB a b) * c := by rw [hbez]
      _ = a * (Int.gcdA a b * c) + (b * c) * Int.gcdB a b := by ring
  rw [hc]
  exact dvd_add (dvd_mul_right a _) (dvd_mul_of_dvd_left hdvd _)
