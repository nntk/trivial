import Mathlib.Algebra.Group.Basic

/-- Guided Proof `la_gp_1_3`:
    Uniqueness of the two-sided inverse in a group `G`. -/
theorem la_gp_1_3
    {G : Type*} [Group G]
    (g h₁ h₂ : G)
    (hh₁ : g * h₁ = 1 ∧ h₁ * g = 1)
    (hh₂ : g * h₂ = 1 ∧ h₂ * g = 1) :
    h₁ = h₂ := by
  calc h₁ = h₁ * 1 := (mul_one h₁).symm
    _ = h₁ * (g * h₂) := by rw [hh₂.1]
    _ = (h₁ * g) * h₂ := (mul_assoc h₁ g h₂).symm
    _ = 1 * h₂ := by rw [hh₁.2]
    _ = h₂ := one_mul h₂
