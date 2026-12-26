import Mathlib.LinearAlgebra.FiniteDimensional

/-- Guided Proof `la_gp_2b_1`:
    If an endomorphism `f` on a finite-dimensional vector space `V` satisfies
    `f ∘ f = 0`, then `2 * rk(f) ≤ dim(V)`. -/
theorem la_gp_2b_1
    {K V : Type*} [Field K] [AddCommGroup V] [Module K V] [FiniteDimensional K V]
    (f : Module.End K V)
    (hf : f.comp f = 0) :
    2 * Module.finrank K (LinearMap.range f) ≤ Module.finrank K V := by
  have hle : LinearMap.range f ≤ LinearMap.ker f := by
    intro w hw
    obtain ⟨v, rfl⟩ := hw
    rw [LinearMap.mem_ker]
    exact congr_fun (congr_arg DFunLike.coe hf) v
  have hrk : Module.finrank K (LinearMap.range f) ≤ Module.finrank K (LinearMap.ker f) :=
    Submodule.finrank_mono hle
  have hrn := LinearMap.finrank_range_add_finrank_ker f
  omega
