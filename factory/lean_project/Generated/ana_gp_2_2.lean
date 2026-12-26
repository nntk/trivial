import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Tactic.Linarith

/-- Guided Proof `ana_gp_2_2`:
    For nonempty bounded-above sets `A, B ⊆ ℝ`, `sup(A + B) = sup(A) + sup(B)`. -/
theorem ana_gp_2_2
    (A B : Set ℝ)
    (hAne : A.Nonempty) (hBne : B.Nonempty)
    (hAbdd : BddAbove A) (hBbdd : BddAbove B) :
    sSup {x : ℝ | ∃ a ∈ A, ∃ b ∈ B, x = a + b} = sSup A + sSup B := by
  let S : Set ℝ := {x : ℝ | ∃ a ∈ A, ∃ b ∈ B, x = a + b}
  have hne : S.Nonempty := by
    obtain ⟨a, ha⟩ := hAne
    obtain ⟨b, hb⟩ := hBne
    exact ⟨a + b, a, ha, b, hb, rfl⟩
  have hub : sSup A + sSup B ∈ upperBounds S := by
    rintro _ ⟨a, ha, b, hb, rfl⟩
    exact add_le_add (le_csSup hAbdd ha) (le_csSup hBbdd hb)
  have hle : sSup S ≤ sSup A + sSup B := csSup_le hne hub
  have hge : sSup A + sSup B ≤ sSup S := by
    refine le_of_forall_pos_le_add (fun ε hε => ?_)
    have hε2 : 0 < ε / 2 := half_pos hε
    obtain ⟨a, ha, ha_gt⟩ := exists_lt_of_lt_csSup hAne (sub_lt_self (sSup A) hε2)
    obtain ⟨b, hb, hb_gt⟩ := exists_lt_of_lt_csSup hBne (sub_lt_self (sSup B) hε2)
    have hmem : a + b ∈ S := ⟨a, ha, b, hb, rfl⟩
    have hle_ab : a + b ≤ sSup S := le_csSup ⟨sSup A + sSup B, hub⟩ hmem
    have hadd : (sSup A - ε / 2) + (sSup B - ε / 2) < a + b := add_lt_add ha_gt hb_gt
    have heq : (sSup A - ε / 2) + (sSup B - ε / 2) = sSup A + sSup B - ε := by ring
    rw [heq] at hadd
    exact sub_le_iff_le_add.mp (le_of_lt (lt_of_lt_of_le hadd hle_ab))
  exact le_antisymm hle hge
