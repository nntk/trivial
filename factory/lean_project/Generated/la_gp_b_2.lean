import Mathlib.Algebra.Module.LinearMap.Basic
import Mathlib.Tactic.Ring

/-- Guided Proof `la_gp_b_2`:
    The `ℤ`-linear map `x ↦ (2x, 3x)` from `ℤ` to `ℤ²` admits a `ℤ`-linear left inverse. -/
theorem la_gp_b_2 :
    ∃ g : (ℤ × ℤ) →ₗ[ℤ] ℤ, ∀ x : ℤ, g (2 * x, 3 * x) = x := by
  refine ⟨{
    toFun := fun p => -p.1 + p.2
    map_add' := fun p q => by simp; ring
    map_smul' := fun r p => by
      change -(r * p.1) + r * p.2 = r * (-p.1 + p.2)
      ring
  }, fun x => by simp; ring⟩
