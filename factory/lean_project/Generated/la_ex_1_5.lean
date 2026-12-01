import Mathlib.Algebra.Group.Subgroup.Ker

/-- The kernel of any group homomorphism `f : G →* H` is a subgroup of `G`:
    it contains `1`, is closed under multiplication and inverses, and characterizes `f g = 1`. -/
theorem la_ex_1_5 {G H : Type*} [Group G] [Group H] (f : G →* H) :
    (1 : G) ∈ f.ker ∧
    (∀ a b : G, a ∈ f.ker → b ∈ f.ker → a * b ∈ f.ker) ∧
    (∀ a : G, a ∈ f.ker → a⁻¹ ∈ f.ker) ∧
    (∀ g : G, g ∈ f.ker ↔ f g = 1) := by
  refine ⟨f.ker.one_mem, fun _ _ ha hb => f.ker.mul_mem ha hb,
    fun _ ha => f.ker.inv_mem ha, fun _ => MonoidHom.mem_ker⟩
