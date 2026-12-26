import Mathlib.Algebra.Group.Basic

/-- Guided Proof `la_gp_1_1`:
    For a group homomorphism `f : G → H` (preserving multiplication),
    `f 1 = 1` and `f (g⁻¹) = (f g)⁻¹` for all `g : G`. -/
theorem la_gp_1_1
    {G H : Type*} [Group G] [Group H]
    (f : G → H)
    (hf : ∀ a b : G, f (a * b) = f a * f b) :
    f 1 = 1 ∧ ∀ g : G, f g⁻¹ = (f g)⁻¹ := by
  have h1 : f 1 = 1 := by
    have hmul : f 1 * f 1 = f 1 * 1 := by
      rw [← hf 1 1, mul_one, mul_one]
    exact mul_left_cancel hmul
  refine ⟨h1, fun g => ?_⟩
  have hinv : f g * f g⁻¹ = 1 := by
    rw [← hf g g⁻¹, mul_inv_cancel, h1]
  exact eq_inv_of_mul_eq_one_right hinv
