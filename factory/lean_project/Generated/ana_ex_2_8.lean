import Mathlib.Data.Real.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring

/-- Analysis 1 Exercise `ana_ex_2_8` (Quadratic Inequality and 2D Cauchy-Schwarz):
    For all real numbers, `2 * a * b ≤ a ^ 2 + b ^ 2`, and the 2D Cauchy-Schwarz
    inequality `(a₁ * b₁ + a₂ * b₂) ^ 2 ≤ (a₁ ^ 2 + a₂ ^ 2) * (b₁ ^ 2 + b₂ ^ 2)` holds. -/
theorem ana_ex_2_8 :
    (∀ a b : ℝ, 2 * a * b ≤ a ^ 2 + b ^ 2) ∧
    (∀ a₁ a₂ b₁ b₂ : ℝ,
      (a₁ * b₁ + a₂ * b₂) ^ 2 ≤ (a₁ ^ 2 + a₂ ^ 2) * (b₁ ^ 2 + b₂ ^ 2)) := by
  have h1 : ∀ a b : ℝ, 2 * a * b ≤ a ^ 2 + b ^ 2 := by
    intro a b
    have hsq : 0 ≤ (a - b) ^ 2 := sq_nonneg (a - b)
    linarith
  refine ⟨h1, ?_⟩
  intro a₁ a₂ b₁ b₂
  have hcross : 2 * (a₁ * b₂) * (a₂ * b₁) ≤ (a₁ * b₂) ^ 2 + (a₂ * b₁) ^ 2 :=
    h1 (a₁ * b₂) (a₂ * b₁)
  have hid :
      (a₁ ^ 2 + a₂ ^ 2) * (b₁ ^ 2 + b₂ ^ 2) - (a₁ * b₁ + a₂ * b₂) ^ 2 =
        (a₁ * b₂) ^ 2 + (a₂ * b₁) ^ 2 - 2 * (a₁ * b₂) * (a₂ * b₁) := by
    ring
  linarith
