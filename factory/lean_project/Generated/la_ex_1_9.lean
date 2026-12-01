import Mathlib.Data.Int.GCD
import Mathlib.Tactic.Ring

/-- Euclid's lemma via Bézout's identity in `ℤ`:
    if `gcd(a, b) = 1` and `a ∣ b * c`, then `a ∣ c`. -/
theorem la_ex_1_9 (a b c : ℤ) (hcop : Int.gcd a b = 1) (hdvd : a ∣ b * c) :
    a ∣ c := by
  have hbez : (1 : ℤ) = a * Int.gcdA a b + b * Int.gcdB a b := by
    have h := Int.gcd_eq_gcd_ab a b
    rw [hcop] at h
    exact_mod_cast h
  rcases hdvd with ⟨k, hk⟩
  refine ⟨Int.gcdA a b * c + k * Int.gcdB a b, ?_⟩
  calc
    c = 1 * c := (one_mul c).symm
    _ = (a * Int.gcdA a b + b * Int.gcdB a b) * c := by rw [← hbez]
    _ = a * (Int.gcdA a b * c) + (b * c) * Int.gcdB a b := by ring
    _ = a * (Int.gcdA a b * c) + (a * k) * Int.gcdB a b := by rw [hk]
    _ = a * (Int.gcdA a b * c + k * Int.gcdB a b) := by ring
