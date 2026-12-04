# Inter-Info-Visual-Project

CPS 5745 Interactive Information Visualization research prototype and evaluation archive for studying how edge–cloud scheduling trade-offs (**makespan**, **task-related energy**, and **mean task latency**) change across workload intensities.

## Completed Work

- **Interactive Research Site & Linked Workbench (`app/`)**:
  - **Overview (`app/index.html`)**: Research question, concentric load-intensity overview, and direct entry to the analysis.
  - **Compare (`app/compare/index.html`)**: Per-workload DQN − heuristic differences, median and Q1–Q3 summaries by load, and full-space non-dominated frequencies.
  - **Explore (`app/3a/index.html`)**: Linked scatterplot matrix (3B), parallel coordinates, interactive 3D projection, witness inspection, run-level task evidence, and CSV export.
  - **Methods (`app/methods/index.html`)**: Experiment definitions, limitations, and archived verification notes.
- **Simulation, Policies & Held-out Archive (`src/topic3/`, `configs/`, `artifacts/`)**:
  - Pure-Python discrete-event edge–cloud simulator, frozen workload generator, and explicit train / pilot / held-out seed splits.
  - Comparison of **6 heuristic configurations** (`random`, `latency-first`, `energy-first`, `balanced-equal`, `balanced-makespan`, `balanced-energy`) against **1 fixed DQN checkpoint** (`provisional-dqn-seed8-episode500`) across **36 held-out instances** (12 low, 12 medium, 12 high load; **252 completed runs**, 0 failures).
- **Verification & Reproducibility (`tests/`, `scripts/`)**:
  - Independent objective recomputation, full-space vs. 2D Pareto label checks, and deterministic event-log replay across all 252 held-out runs.
  - 7 frontend test suites (`tests/*.test.mjs`, 40/40 tests passing) covering linked views, dominance logic, instance catalog, and research site routes.
- **Final Paper & Figures (`paper/`)**:
  - IEEEtran conference report ([main.tex](paper/main.tex), [report.pdf](paper/report.pdf)) and figure-generation script ([make_figures.py](paper/scripts/make_figures.py)) backed by archived numbers (`paper/generated/`).

## Repository Structure

| Directory | Contents |
| --- | --- |
| `app/` | Static frontend pages (`index.html`, `compare/`, `3a/`, `methods/`) using native ES modules and archived JSON. |
| `src/topic3/` | Core Python modules: simulator, workloads, policies, DQN, metrics, Pareto dominance, and evaluation pipelines (`p8c`–`p12`). |
| `scripts/` | CLI scripts to build workload bundles, run training/pilot/held-out stages, and run acceptance checks. |
| `configs/` | Provisional manifests, DQN feature/policy configs, and read-only freeze specs (`design_freeze_v1.json`, `v2`). |
| `artifacts/` | Archived frozen workloads, training checkpoint, 252 held-out run logs (`p10_held_out/`), analysis summary (`p11_analysis/`), and rebuild record (`p12_acceptance/`). |
| `paper/` | IEEEtran LaTeX source, compiled `report.pdf`, generated TeX tables, and figure scripts. |
| `tests/` | Frontend (`*.test.mjs`) and Python (`test_*.py`) verification suites. |
| `docs/` | Data contracts, integration notes, and experiment reproduction instructions. |

## Running the Site Locally

From the repository root, start a local server with an installed Python interpreter:

```sh
python -m http.server 8765 --bind 127.0.0.1
```

Open [Overview](http://127.0.0.1:8765/app/). Python's standard library is sufficient to serve the site. The frontend uses archived JSON and native browser modules.

| Entry | Purpose |
| --- | --- |
| [Overview](app/index.html) | Research question, default result, and links into the analysis. |
| [Compare](app/compare/index.html) | Per-workload DQN − heuristic differences, median and Q1–Q3 by load, and full-space non-dominated frequencies. |
| [Explore](app/3a/index.html) | Existing linked Matrix, parallel coordinates, 3D, run evidence, and CSV export. Use a Compare row's **Open paired runs** link to preselect its two archived runs. |
| [Methods](app/methods/index.html) | Experiment definitions, limitations, and archived verification. |

A plain Explore URL still opens the manual fixture. The Overview workbench button opens a real held-out instance, and older `?bundle=...` and `?instance=...` links remain valid. The former `/app/3b/` route still opens the matrix section in Explore. Workbench imports validate event-log metrics and withhold formal Pareto labels for incomplete candidate sets.

To build a bundle from existing records:

```sh
python scripts/build_3a_bundle.py --manifest path/to/experiment_manifest.json --instance-id INSTANCE_ID --output path/to/bundle.json
```

## Verification

Run the frontend tests in PowerShell (read-only; does not re-run training or modify `artifacts/`):

```powershell
$frontendTests = @(Get-ChildItem tests -Filter '*.test.mjs' | Select-Object -ExpandProperty FullName)
node --test --test-concurrency=1 @frontendTests
```

To verify that archived held-out logs rebuild the stored objectives, Pareto labels, and event streams without retraining:

```powershell
$env:PYTHONPATH = "src"
python -m unittest tests.test_p12
```

## Documentation

See [the data contract](docs/3a.md), [workbench integration](docs/integration.md), and [the experiment reproduction notes](docs/reproduction.md) for details.
