import Mathlib.Algebra.Module.Submodule.Basic
import Mathlib.Algebra.Module.LinearMap.Basic

/-- Guided Proof `la_gp_2a_1`:
    The kernel of a `K`-linear map `f : V →ₗ[K] W` forms a `K`-subspace of `V`. -/
theorem la_gp_2a_1
    {K V W : Type*} [Field K] [AddCommGroup V] [AddCommGroup W]
    [Module K V] [Module K W]
    (f : V →ₗ[K] W) :
    ∃ U : Submodule K V, ∀ v : V, v ∈ U ↔ f v = 0 := by
  refine ⟨{
    carrier := {v : V | f v = 0}
    zero_mem' := map_zero f
    add_mem' := by
      intro a b ha hb
      change f (a + b) = 0
      rw [map_add, ha, hb, add_zero]
    smul_mem' := by
      intro c a ha
      change f (c • a) = 0
      rw [map_smul, ha, smul_zero]
  }, fun _ => Iff.rfl⟩
