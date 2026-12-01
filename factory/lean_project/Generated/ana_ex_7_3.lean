import Mathlib.Topology.Order.IntermediateValue
import Mathlib.Analysis.Calculus.MeanValue
import Mathlib.Analysis.Calculus.Deriv.Pow

/-- Analysis 1 Exercise `ana_ex_7_3`:
    The equation `x^5 + 3x + 1 = 0` has a unique real solution `x₀`,
    and it lies in the open interval `(-1, 0)`. -/
theorem ana_ex_7_3 :
    ∃ x₀ : ℝ, x₀ ∈ Set.Ioo (-1 : ℝ) 0 ∧ x₀ ^ 5 + 3 * x₀ + 1 = 0 ∧
      ∀ y : ℝ, y ^ 5 + 3 * y + 1 = 0 → y = x₀ := by
  let f : ℝ → ℝ := fun x => x ^ 5 + 3 * x + 1
  have hcont : Continuous f := by
    unfold f
    fun_prop
  have hmem : (0 : ℝ) ∈ Set.Ioo (f (-1)) (f 0) := by
    simp only [f, Set.mem_Ioo]
    norm_num
  rcases intermediate_value_Ioo (by norm_num : (-1 : ℝ) ≤ 0) hcont.continuousOn hmem with
    ⟨x₀, hx₀_mem, hx₀_zero⟩
  have hderiv : ∀ x : ℝ, HasDerivAt f (5 * x ^ 4 + 3) x := by
    intro x
    have h1 : HasDerivAt (fun t : ℝ => t ^ 5) (5 * x ^ 4) x := by
      simpa using hasDerivAt_pow 5 x
    have h2 : HasDerivAt (fun t : ℝ => 3 * t) 3 x := by
      simpa using (hasDerivAt_id x).const_mul (3 : ℝ)
    have h3 : HasDerivAt (fun _ : ℝ => (1 : ℝ)) 0 x := hasDerivAt_const x 1
    simpa [f] using (h1.add h2).add h3
  have hmono : StrictMono f := by
    apply strictMono_of_deriv_pos
    intro x
    rw [(hderiv x).deriv]
    positivity
  refine ⟨x₀, hx₀_mem, hx₀_zero, ?_⟩
  intro y hy
  exact hmono.injective (hy.trans hx₀_zero.symm)
