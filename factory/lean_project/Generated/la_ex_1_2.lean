import Mathlib.Algebra.Field.Defs
import Mathlib.Algebra.CharP.Basic

/-- The characteristic of any field `K` is either `0` or a prime number. -/
theorem la_ex_1_2 (K : Type*) [Field K] :
    ringChar K = 0 ∨ Nat.Prime (ringChar K) := by
  exact (CharP.char_is_prime_or_zero K (ringChar K)).symm
