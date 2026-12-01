import Mathlib.Data.Rat.Cast.Order
import Mathlib.Order.Bounds.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring

/-- Counterexample for Analysis 1 Exercise `ana_ex_2_2` (Density of `ℚ` vs. Completeness):
    It is FALSE that every nonempty subset `A ⊂ ℚ` bounded above has a supremum in `ℚ`.
    Witness: `A = {q : ℚ | 0 < q ∧ q ^ 2 < 2}` is nonempty (`1 ∈ A`) and bounded above (`2`),
    yet has no least upper bound in `ℚ`. -/
theorem ana_ex_2_2 :
    ¬ (∀ A : Set ℚ, A.Nonempty → BddAbove A → ∃ s : ℚ, IsLUB A s) := by
  intro h
  let A : Set ℚ := {q : ℚ | 0 < q ∧ q ^ 2 < 2}
  have h1_mem : (1 : ℚ) ∈ A := by norm_num [A]
  have hne : A.Nonempty := ⟨1, h1_mem⟩
  have hbdd : BddAbove A := by
    refine ⟨2, ?_⟩
    rintro q ⟨_, hq2⟩
    by_contra hgt
    push_neg at hgt
    nlinarith
  obtain ⟨s, hs_ub, hs_lub⟩ := h A hne hbdd
  have hs1 : (1 : ℚ) ≤ s := hs_ub h1_mem
  have hs2_ne : s ^ 2 ≠ 2 := by
    intro hsq
    have hden0 : (s.den : ℚ) ≠ 0 := Nat.cast_ne_zero.mpr s.den_nz
    have hmul : s * (s.den : ℚ) = (s.num : ℚ) := by
      calc
        s * (s.den : ℚ) = ((s.num : ℚ) / (s.den : ℚ)) * (s.den : ℚ) := by rw [Rat.num_div_den]
        _ = (s.num : ℚ) := div_mul_cancel₀ _ hden0
    have hqeq : (s.num : ℚ) ^ 2 = 2 * (s.den : ℚ) ^ 2 := by
      calc
        (s.num : ℚ) ^ 2 = (s * (s.den : ℚ)) ^ 2 := by rw [hmul]
        _ = s ^ 2 * (s.den : ℚ) ^ 2 := by ring
        _ = 2 * (s.den : ℚ) ^ 2 := by rw [hsq]
    have hint : s.num * s.num = 2 * ((s.den : ℤ) * (s.den : ℤ)) := by
      have : (s.num : ℚ) * (s.num : ℚ) = 2 * ((s.den : ℚ) * (s.den : ℚ)) := by
        simpa [sq] using hqeq
      exact_mod_cast this
    have hnat : s.num.natAbs * s.num.natAbs = 2 * (s.den * s.den) := by
      have hz : ((s.num.natAbs * s.num.natAbs : ℕ) : ℤ) = ((2 * (s.den * s.den) : ℕ) : ℤ) := by
        push_cast
        rcases le_total 0 s.num with hnn | hnp
        · rw [abs_of_nonneg hnn]; exact hint
        · rw [abs_of_nonpos hnp, neg_mul_neg]; exact hint
      exact Int.ofNat.inj hz
    set a := s.num.natAbs
    set b := s.den
    have ha_even : 2 ∣ a := by
      have hmod : a % 2 = 0 := by
        by_contra h1
        have hodd : a % 2 = 1 := by omega
        have hlhs : (a * a) % 2 = 1 := by simp [Nat.mul_mod, hodd]
        have hrhs : (2 * (b * b)) % 2 = 0 := by omega
        omega
      exact Nat.dvd_of_mod_eq_zero hmod
    obtain ⟨k, hk⟩ := ha_even
    have hb_eq : b * b = 2 * (k * k) := by nlinarith
    have hb_even : 2 ∣ b := by
      have hmod : b % 2 = 0 := by
        by_contra h1
        have hodd : b % 2 = 1 := by omega
        have hlhs : (b * b) % 2 = 1 := by simp [Nat.mul_mod, hodd]
        have hrhs : (2 * (k * k)) % 2 = 0 := by omega
        omega
      exact Nat.dvd_of_mod_eq_zero hmod
    have hdvd1 : 2 ∣ Nat.gcd a b := Nat.dvd_gcd ⟨k, hk⟩ hb_even
    rw [s.reduced] at hdvd1
    omega
  have hden : (0 : ℚ) < s + 2 := by linarith
  let q : ℚ := (2 * s + 2) / (s + 2)
  have hq0 : 0 < q := div_pos (by linarith) hden
  rcases lt_or_gt_of_ne hs2_ne with hlt | hgt
  · have hq2 : q ^ 2 < 2 := by
      dsimp only [q]
      rw [div_pow, div_lt_iff₀ (pow_pos hden 2)]
      nlinarith
    have hq_mem : q ∈ A := ⟨hq0, hq2⟩
    have hqs : q ≤ s := hs_ub hq_mem
    have hsq_lt : s < q := by
      dsimp only [q]
      rw [lt_div_iff₀ hden]
      nlinarith
    linarith
  · have hq_lt_s : q < s := by
      dsimp only [q]
      rw [div_lt_iff₀ hden]
      nlinarith
    have hq2 : 2 < q ^ 2 := by
      dsimp only [q]
      rw [div_pow, lt_div_iff₀ (pow_pos hden 2)]
      nlinarith
    have hq_ub : q ∈ upperBounds A := by
      rintro a ⟨_, ha2⟩
      by_contra hlt'
      push_neg at hlt'
      nlinarith
    have hsq : s ≤ q := hs_lub hq_ub
    linarith
