import Mathlib.Algebra.Group.Subgroup.Ker

/-- For any group homomorphism `f : G →* H`, `f 1 = 1`, `f (g⁻¹) = (f g)⁻¹` for all `g`,
    and `f` is injective if and only if `ker(f) = ⊥`. -/
theorem la_ex_1_8 {G H : Type*} [Group G] [Group H] (f : G →* H) :
    f 1 = 1 ∧
    (∀ g : G, f g⁻¹ = (f g)⁻¹) ∧
    (Function.Injective f ↔ f.ker = ⊥) := by
  refine ⟨map_one f, fun g => map_inv f g, ?_⟩
  constructor
  · intro hinj
    rw [Subgroup.eq_bot_iff_forall]
    intro g hg
    apply hinj
    rw [MonoidHom.mem_ker.mp hg, map_one]
  · intro hker a b hab
    have hmem : a * b⁻¹ ∈ f.ker := by
      rw [MonoidHom.mem_ker, map_mul, map_inv, hab, mul_inv_cancel]
    rw [hker, Subgroup.mem_bot] at hmem
    exact mul_inv_eq_one.mp hmem
