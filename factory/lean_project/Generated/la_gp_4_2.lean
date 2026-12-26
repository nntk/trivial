import Mathlib.LinearAlgebra.FiniteDimensional

/-- Guided Proof `la_gp_4_2`:
    If `f` and `g` are commuting endomorphisms (`f ∘ g = g ∘ f`), then `g`
    preserves every eigenspace of `f`. -/
theorem la_gp_4_2
    {K V : Type*} [Field K] [AddCommGroup V] [Module K V]
    (f g : Module.End K V)
    (hcomm : f.comp g = g.comp f)
    (μ : K)
    (v : V)
    (hv : f v = μ • v) :
    f (g v) = μ • g v := by
  have hfg : f (g v) = g (f v) := congr_fun (congr_arg DFunLike.coe hcomm) v
  rw [hfg, hv, map_smul]
