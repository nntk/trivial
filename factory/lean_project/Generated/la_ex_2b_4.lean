import Mathlib.LinearAlgebra.FiniteDimensional

theorem la_ex_2b_4 {K : Type*} [Field K] {V : Type*} [AddCommGroup V] [Module K V]
    [Module.Finite K V] {n : ℕ} (hn : Module.finrank K V = n)
    (f : V →ₗ[K] V) (hf : f.comp f = 0) :
    Module.finrank K (LinearMap.range f) ≤ n / 2 := by
  have hsub : LinearMap.range f ≤ LinearMap.ker f := by
    rintro _ ⟨v, rfl⟩
    rw [LinearMap.mem_ker]
    have h0 := LinearMap.congr_fun hf v
    simpa [LinearMap.comp_apply] using h0
  have hle : Module.finrank K (LinearMap.range f) ≤ Module.finrank K (LinearMap.ker f) :=
    Submodule.finrank_mono hsub
  have hrn := LinearMap.finrank_range_add_finrank_ker f
  omega
