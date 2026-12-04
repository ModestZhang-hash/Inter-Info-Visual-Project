# Inter-Info-Visual-Project

CPS 5745 Interactive Information Visualization research prototype for learning how edge–cloud scheduling trade-offs change with load.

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

Run the frontend tests in PowerShell:

```powershell
$frontendTests = @(Get-ChildItem tests -Filter '*.test.mjs' | Select-Object -ExpandProperty FullName)
node --test --test-concurrency=1 @frontendTests
```

See [the data contract](docs/3a.md), [workbench integration](docs/integration.md), and [the experiment reproduction notes](docs/reproduction.md) for details.
