import Mathlib.Tactic.Ring

/-- Guided Proof `la_gp_b_1`:
    The `ℤ`-linear map `(x, y) ↦ 2x + 3y` from `ℤ²` to `ℤ` is surjective. -/
theorem la_gp_b_1 :
    ∀ c : ℤ, ∃ x y : ℤ, 2 * x + 3 * y = c := by
  intro c
  refine ⟨-c, c, ?_⟩
  ring
