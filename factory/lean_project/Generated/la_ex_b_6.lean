import Mathlib.Algebra.Module.LinearMap.Defs
import Mathlib.Algebra.Module.Prod
import Mathlib.Tactic.Ring

theorem la_ex_b_6 :
    let f : ℤ →ₗ[ℤ] (ℤ × ℤ) :=
      { toFun := fun x => (2 * x, 3 * x)
        map_add' := fun x y => by ext <;> dsimp <;> ring
        map_smul' := fun r x => by ext <;> simp <;> ring }
    let g : (ℤ × ℤ) →ₗ[ℤ] ℤ :=
      { toFun := fun p => -p.1 + p.2
        map_add' := fun p q => by dsimp; ring
        map_smul' := fun r p => by simp; ring }
    Function.Injective f ∧ g.comp f = LinearMap.id := by
  intro f g
  have hcomp : g.comp f = LinearMap.id := by
    apply LinearMap.ext
    intro x
    change -(2 * x) + 3 * x = x
    ring
  refine ⟨?_, hcomp⟩
  intro x y hxy
  have hgx := congr_arg g hxy
  have h1 : g (f x) = x := LinearMap.congr_fun hcomp x
  have h2 : g (f y) = y := LinearMap.congr_fun hcomp y
  rw [← h1, ← h2, hgx]
