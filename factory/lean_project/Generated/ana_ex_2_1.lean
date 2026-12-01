import Mathlib.Data.Real.Archimedean
import Mathlib.Order.ConditionallyCompleteLattice.Basic

/-- Analysis 1 Exercise `ana_ex_2_1` (Supremum and Infimum of a Set):
    For `A = {n / (n + 1) | n ∈ ℕ} ⊂ ℝ`, we have
    `inf A = 0 = min A`, `sup A = 1`, and `1 ∉ A` (no maximum). -/
theorem ana_ex_2_1 :
    let A : Set ℝ := {x | ∃ n : ℕ, x = (n : ℝ) / ((n : ℝ) + 1)}
    IsLeast A 0 ∧ sInf A = 0 ∧ IsLUB A 1 ∧ sSup A = 1 ∧ (1 : ℝ) ∉ A := by
  intro A
  have h0_mem : (0 : ℝ) ∈ A := ⟨0, by norm_num⟩
  have h0_lb : (0 : ℝ) ∈ lowerBounds A := by
    rintro x ⟨n, rfl⟩
    positivity
  have hleast : IsLeast A 0 := ⟨h0_mem, h0_lb⟩
  have h1_ub : (1 : ℝ) ∈ upperBounds A := by
    rintro x ⟨n, rfl⟩
    have hpos : (0 : ℝ) < (n : ℝ) + 1 := by positivity
    rw [div_le_one hpos]
    linarith
  have hlub : IsLUB A 1 := by
    refine ⟨h1_ub, ?_⟩
    intro b hb
    by_contra hlt
    push_neg at hlt
    have hε : 0 < 1 - b := sub_pos.mpr hlt
    obtain ⟨n, hn⟩ := exists_nat_gt (1 / (1 - b))
    have hmem : ((n : ℝ) / ((n : ℝ) + 1)) ∈ A := ⟨n, rfl⟩
    have hle : (n : ℝ) / ((n : ℝ) + 1) ≤ b := hb hmem
    have hpos : (0 : ℝ) < (n : ℝ) + 1 := by positivity
    have h1 : 1 < (1 - b) * ((n : ℝ) + 1) := by
      have hdiv : 1 / (1 - b) < (n : ℝ) + 1 := lt_trans hn (lt_add_one (n : ℝ))
      have := (div_lt_iff₀ hε).mp hdiv
      linarith
    have h2 : (n : ℝ) ≤ b * ((n : ℝ) + 1) := (div_le_iff₀ hpos).mp hle
    linarith
  have h1_not_mem : (1 : ℝ) ∉ A := by
    rintro ⟨n, hn⟩
    have hpos : (0 : ℝ) < (n : ℝ) + 1 := by positivity
    have h1 : (n : ℝ) / ((n : ℝ) + 1) * ((n : ℝ) + 1) = (n : ℝ) :=
      div_mul_cancel₀ _ (ne_of_gt hpos)
    rw [← hn] at h1
    linarith
  exact ⟨hleast, hleast.csInf_eq, hlub, hlub.csSup_eq ⟨0, h0_mem⟩, h1_not_mem⟩
