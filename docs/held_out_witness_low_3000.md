# Held-out witness: provisional-held_out-low-3000

This note records one archived disagreement between a two-objective projection and the full three-objective reference set. It uses stored, unrounded values. It does not change the dominance rule.

The instance is `provisional-held_out-low-3000`, the first held-out seed named for the single-instance DQN case in `design_freeze_v2.json`. Its reference set is the seven complete configurations for that instance. The page check is `artifacts/workloads/provisional/p12_acceptance/view_check.json`. The case record is `pair_versus_full` in `artifacts/workloads/provisional/p11_analysis/summary.json`. The objective values are in `artifacts/workloads/provisional/p10_held_out/objectives.json`.

| Run | Makespan (s) | Task-related energy (J) | Mean latency (s) |
| --- | ---: | ---: | ---: |
| `provisional-held_out-low-3000-latency-first` | 37.34925503501566 | 217.86356038574996 | 0.695156189225454 |
| `provisional-held_out-low-3000-dqn-fixed-8` | 37.34925503501566 | 207.66035211274993 | 1.1994817589502929 |

On makespan and task-related energy, the two makespans are equal and the DQN run has lower energy. Lower is better, so `provisional-held_out-low-3000-dqn-fixed-8` dominates `provisional-held_out-low-3000-latency-first` in that projection. It is the witness: the smallest `run_id` that meets the dominance rule for this comparison. The workbench shows that witness on the makespan–energy evidence for the latency-first run.

In the full three-objective set, the same witness has higher mean latency (1.1994817589502929 s versus 0.695156189225454 s). It is not strictly better on every compared objective, so it does not dominate the latency-first run in three objectives. The archived case marks the latency-first run non-dominated in the full space (`full_non_dominated: true`) and dominated in the makespan–energy projection (`pair_non_dominated: false`).

Hiding another configuration does not recompute this reference set. The recorded page check hides Random, leaves the status at seven complete candidates, and still shows the same witness.
