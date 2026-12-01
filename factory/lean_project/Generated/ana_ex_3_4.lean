import Mathlib.Data.Real.Sqrt
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Topology.Order.MonotoneConvergence

open Filter Topology

theorem ana_ex_3_4 (a : ℕ → ℝ) (h0 : a 0 = 1) (hrec : ∀ n, a (n + 1) = Real.sqrt (2 + a n)) :
    Tendsto a atTop (nhds 2) := by
  have hbnd : ∀ n, 1 ≤ a n ∧ a n < 2 := by
    intro n
    induction n with
    | zero => rw [h0]; norm_num
    | succ n ih =>
      rw [hrec n]
      constructor
      · rw [Real.le_sqrt (by norm_num) (by linarith)]
        linarith
      · rw [Real.sqrt_lt' (by norm_num)]
        linarith
  have hmono : Monotone a := by
    refine monotone_nat_of_le_succ fun n => ?_
    rw [hrec n, Real.le_sqrt (by linarith [(hbnd n).1]) (by linarith [(hbnd n).1])]
    nlinarith [(hbnd n).1, (hbnd n).2]
  have hbdd : BddAbove (Set.range a) := by
    refine ⟨2, ?_⟩
    rintro _ ⟨n, rfl⟩
    exact le_of_lt (hbnd n).2
  have htend : Tendsto a atTop (nhds (⨆ n, a n)) := tendsto_atTop_ciSup hmono hbdd
  set L : ℝ := ⨆ n, a n
  have hL_ge : 1 ≤ L := ge_of_tendsto' htend fun n => (hbnd n).1
  have htend_succ : Tendsto (fun n => a (n + 1)) atTop (nhds L) :=
    (tendsto_add_atTop_iff_nat 1).mpr htend
  have htend_rhs : Tendsto (fun n => Real.sqrt (2 + a n)) atTop (nhds (Real.sqrt (2 + L))) :=
    (Real.continuous_sqrt.tendsto (2 + L)).comp (tendsto_const_nhds.add htend)
  have hfun_eq : (fun n => a (n + 1)) = (fun n => Real.sqrt (2 + a n)) := funext hrec
  rw [hfun_eq] at htend_succ
  have hL_eq : L = Real.sqrt (2 + L) := tendsto_nhds_unique htend_succ htend_rhs
  have hsq : L ^ 2 = 2 + L := by
    calc L ^ 2 = (Real.sqrt (2 + L)) ^ 2 := by rw [← hL_eq]
      _ = 2 + L := Real.sq_sqrt (by linarith)
  have hL2 : L = 2 := by nlinarith
  rwa [hL2] at htend
