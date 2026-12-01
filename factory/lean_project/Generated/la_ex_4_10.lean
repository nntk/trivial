import Mathlib.Algebra.Module.LinearMap.End
import Mathlib.Algebra.Field.Defs

theorem la_ex_4_10 {K : Type*} [Field K] {V : Type*} [AddCommGroup V] [Module K V]
    (f g : V →ₗ[K] V) (hcomm : f.comp g = g.comp f) {lam : K} {v : V}
    (hv : f v = lam • v) :
    f (g v) = lam • g v := by
  calc
    f (g v) = (f.comp g) v := rfl
    _ = (g.comp f) v := by rw [hcomm]
    _ = g (f v) := rfl
    _ = g (lam • v) := by rw [hv]
    _ = lam • g v := map_smul g lam v
