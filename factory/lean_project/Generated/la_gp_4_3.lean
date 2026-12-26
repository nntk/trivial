import Mathlib.LinearAlgebra.LinearIndependent

/-- Guided Proof `la_gp_4_3`:
    Eigenvectors corresponding to pairwise distinct eigenvalues are linearly independent
    (proven cleanly by induction on the number of eigenvectors `k`). -/
theorem la_gp_4_3
    {K V : Type*} [Field K] [AddCommGroup V] [Module K V]
    (f : Module.End K V)
    (k : ℕ)
    (v : Fin k → V)
    (μ : Fin k → K)
    (hμ : Function.Injective μ)
    (hv : ∀ i, v i ≠ 0)
    (heig : ∀ i, f (v i) = μ i • v i) :
    LinearIndependent K v := by
  induction k with
  | zero =>
    exact linearIndependent_empty_type
  | succ m ih =>
    rw [linearIndependent_iff']
    intro s g hsum
    have hsum_all : ∑ i : Fin (m + 1), (if i ∈ s then g i else 0) • v i = 0 := by
      have hconv :
          ∑ i : Fin (m + 1), (if i ∈ s then g i else 0) • v i =
          ∑ i ∈ Finset.univ, (if i ∈ s then g i • v i else 0) :=
        Finset.sum_congr rfl (fun i _ => by split_ifs <;> simp)
      rw [hconv, ← Finset.sum_filter]
      have hfilt : (Finset.univ.filter (· ∈ s)) = s := by
        ext i; simp
      rw [hfilt]
      exact hsum
    let c : Fin (m + 1) → K := fun i => if i ∈ s then g i else 0
    have hc_sum : ∑ i : Fin (m + 1), c i • v i = 0 := hsum_all
    let last : Fin (m + 1) := Fin.last m
    have hdiff : ∑ i : Fin m, (c i.castSucc * (μ i.castSucc - μ last)) • v i.castSucc = 0 := by
      have hfsum : f (∑ i : Fin (m + 1), c i • v i) = 0 := by rw [hc_sum, map_zero]
      rw [map_sum] at hfsum
      have h1 : ∑ i : Fin (m + 1), (c i * μ i) • v i = 0 := by
        convert hfsum using 2 with i
        rw [map_smul, heig i, smul_smul]
      have h2 : ∑ i : Fin (m + 1), (c i * μ last) • v i = 0 := by
        have h := congr_arg (fun w : V => μ last • w) hc_sum
        dsimp only at h
        rw [smul_zero, Finset.smul_sum] at h
        convert h using 2 with i
        rw [smul_smul, mul_comm]
      have hsub : ∑ i : Fin (m + 1), (c i * (μ i - μ last)) • v i = 0 := by
        have := sub_eq_zero.mpr (h1.trans h2.symm)
        rw [← Finset.sum_sub_distrib] at this
        convert this using 2 with i
        rw [mul_sub, sub_smul]
      rw [Fin.sum_univ_castSucc] at hsub
      simpa [last] using hsub
    have hli_m : LinearIndependent K (fun i : Fin m => v i.castSucc) :=
      ih (fun i => v i.castSucc) (fun i => μ i.castSucc)
        (fun i j hij => Fin.castSucc_injective m (hμ hij))
        (fun i => hv i.castSucc)
        (fun i => heig i.castSucc)
    have hci_zero : ∀ i : Fin m, c i.castSucc = 0 := by
      intro i
      have hmul := (linearIndependent_iff'.mp hli_m) Finset.univ
        (fun j => c j.castSucc * (μ j.castSucc - μ last)) hdiff i (Finset.mem_univ i)
      have hne : μ i.castSucc - μ last ≠ 0 := by
        intro heq
        have := hμ (sub_eq_zero.mp heq)
        exact Fin.ne_of_lt i.castSucc_lt_last this
      exact (mul_eq_zero.mp hmul).resolve_right hne
    have hlast_zero : c last = 0 := by
      rw [Fin.sum_univ_castSucc] at hc_sum
      have hpref : ∑ i : Fin m, c i.castSucc • v i.castSucc = 0 :=
        Finset.sum_eq_zero (fun i _ => by rw [hci_zero i, zero_smul])
      rw [hpref, zero_add] at hc_sum
      exact (smul_eq_zero.mp hc_sum).resolve_right (hv last)
    intro i hi
    have hci : c i = 0 := by
      cases i using Fin.lastCases with
      | last => exact hlast_zero
      | cast j => exact hci_zero j
    simpa [c, hi] using hci
