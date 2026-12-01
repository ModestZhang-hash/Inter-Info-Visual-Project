"""Draw the paper figures and write the numbers the manuscript includes.

One seed controls only the horizontal jitter in the energy-difference figure.
Objective values, dominance labels, medians, and quartiles are read from the
held-out archive. Nothing in this file is typed from a rounded progress note.
"""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

SEED = 5745
ABS_TOL = 1e-9
REL_TOL = 1e-9

ROOT = Path(__file__).resolve().parents[2]
ARCHIVE = ROOT / "artifacts" / "workloads" / "provisional"
PAPER = ROOT / "paper"
FIG = PAPER / "fig"
GENERATED = PAPER / "generated"

NAVY = "#1f4e79"
INK = "#222222"
GRAY = "#8a8a8a"
LIGHT = "#c8c8c8"
BROWN = "#8c4a2f"
PAPER_COLOR = "#f7f4ef"

PAIRS = (
    ("makespan_s", "energy_j", "Makespan (s)", "Task-related energy (J)"),
    ("makespan_s", "mean_latency_s", "Makespan (s)", "Mean latency (s)"),
    ("energy_j", "mean_latency_s", "Task-related energy (J)", "Mean latency (s)"),
)
AXES = (
    ("makespan_s", "Makespan (s)"),
    ("energy_j", "Energy (J)"),
    ("mean_latency_s", "Mean latency (s)"),
)
ORDER = (
    "random",
    "latency-first",
    "energy-first",
    "balanced-equal",
    "balanced-makespan",
    "balanced-energy",
    "dqn-fixed",
)
LABELS = {
    "random": "Random",
    "latency-first": "Latency-first",
    "energy-first": "Energy-first",
    "balanced-equal": "Balanced-equal",
    "balanced-makespan": "Balanced-makespan",
    "balanced-energy": "Balanced-energy",
    "dqn-fixed": "DQN",
}


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def dominates(left: dict, right: dict, keys: tuple[str, ...]) -> bool:
    strict = False
    for key in keys:
        a = left[key]
        b = right[key]
        tol = ABS_TOL + REL_TOL * max(abs(a), abs(b))
        if a > b + tol:
            return False
        if a < b - tol:
            strict = True
    return strict


def tex_escape(text: str) -> str:
    return (
        text.replace("\\", "\\textbackslash{}")
        .replace("_", "\\_")
        .replace("&", "\\&")
        .replace("%", "\\%")
        .replace("#", "\\#")
    )


def fmt(value: float, digits: int) -> str:
    return f"{value:.{digits}f}"


def style_axes(ax) -> None:
    ax.set_facecolor("white")
    ax.tick_params(labelsize=8, colors=INK)
    ax.xaxis.label.set_size(8)
    ax.yaxis.label.set_size(8)
    for spine in ax.spines.values():
        spine.set_color(INK)


def save(fig, name: str) -> None:
    fig.savefig(FIG / f"{name}.pdf", bbox_inches="tight")
    fig.savefig(FIG / f"{name}.png", dpi=200, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    FIG.mkdir(parents=True, exist_ok=True)
    GENERATED.mkdir(parents=True, exist_ok=True)
    summary = load_json(ARCHIVE / "p11_analysis" / "summary.json")
    objectives = load_json(ARCHIVE / "p10_held_out" / "objectives.json")
    pareto = load_json(ARCHIVE / "p10_held_out" / "pareto.json")
    freeze = load_json(ROOT / "configs" / "freeze" / "design_freeze_v1.json")
    rebuild = load_json(ARCHIVE / "p12_acceptance" / "rebuild.json")

    if summary["failure_count"] != 0 or rebuild["failure_count"] != 0:
        raise SystemExit("Held-out failure count is not zero.")
    if not rebuild["objectives_match"] or not rebuild["pareto_labels_match"]:
        raise SystemExit("Archived rebuild does not match objectives or Pareto labels.")

    instance_id = "provisional-held_out-low-3000"
    runs = [row for row in objectives["runs"] if row["instance_id"] == instance_id]
    if len(runs) != 7:
        raise SystemExit(f"{instance_id} does not have seven runs.")
    by_policy = {row["policy_config_id"]: row for row in runs}
    dqn = by_policy["dqn-fixed"]
    latency = by_policy["latency-first"]
    keys3 = ("makespan_s", "energy_j", "mean_latency_s")
    if not dominates(dqn, latency, ("makespan_s", "energy_j")):
        raise SystemExit("DQN does not dominate latency-first on makespan and energy.")
    if dominates(dqn, latency, keys3):
        raise SystemExit("DQN dominates latency-first in three objectives.")

    archived = next(row for row in pareto["instances"] if row["instance_id"] == instance_id)
    for row in runs:
        full = archived["full"][row["run_id"]]["non_dominated"]
        calculated = not any(
            dominates(other, row, keys3) for other in runs if other["run_id"] != row["run_id"]
        )
        if full != calculated:
            raise SystemExit(f"Full-space label mismatch for {row['run_id']}.")

    draw_projections(runs)
    draw_encodings(runs)
    energy_rows = draw_energy(summary)
    draw_counts(summary)
    write_tex(summary, freeze, rebuild, dqn, latency, energy_rows)
    print("wrote figures and generated macros")


def draw_projections(runs: list[dict]) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(7.16, 2.55))
    fig.suptitle(
        "On low-3000, DQN dominates Latency-first in makespan and energy\n"
        "and does not dominate it once mean latency is included",
        x=0.01,
        ha="left",
        fontsize=8,
        color=INK,
    )
    for ax, (x_key, y_key, x_label, y_label) in zip(axes, PAIRS):
        for row in runs:
            dominated = any(
                dominates(other, row, (x_key, y_key))
                for other in runs
                if other["run_id"] != row["run_id"]
            )
            policy = row["policy_config_id"]
            if policy == "dqn-fixed":
                color, marker = NAVY, "s"
            elif policy == "latency-first":
                color, marker = INK, "D"
            else:
                color, marker = GRAY, "o"
            ax.scatter(
                row[x_key],
                row[y_key],
                s=28,
                marker=marker,
                facecolors="none" if dominated else color,
                edgecolors=color,
                linewidths=1.0,
                zorder=3,
            )
        if x_key == "makespan_s" and y_key == "energy_j":
            far = max(runs, key=lambda item: item["makespan_s"])
            ax.annotate(
                "Energy-first",
                (far["makespan_s"], far["energy_j"]),
                textcoords="offset points",
                xytext=(-8, 6),
                ha="right",
                fontsize=7,
                color=INK,
            )
        ax.set_xlabel(x_label)
        ax.set_ylabel(y_label)
        style_axes(ax)
    handles = [
        plt.Line2D([0], [0], marker="s", color="none", markerfacecolor=NAVY, markeredgecolor=NAVY, markersize=5, label="DQN"),
        plt.Line2D([0], [0], marker="D", color="none", markerfacecolor=INK, markeredgecolor=INK, markersize=5, label="Latency-first"),
        plt.Line2D([0], [0], marker="o", color="none", markerfacecolor=GRAY, markeredgecolor=GRAY, markersize=5, label="Other configuration"),
        plt.Line2D([0], [0], marker="o", color="none", markerfacecolor="none", markeredgecolor=GRAY, markersize=5, label="Dominated in this pair"),
    ]
    fig.legend(handles=handles, fontsize=7, frameon=False, loc="lower center", ncol=4, bbox_to_anchor=(0.5, -0.02))
    fig.tight_layout(rect=(0, 0.06, 1, 0.82))
    save(fig, "fig1_projection")


def draw_encodings(runs: list[dict]) -> None:
    fig = plt.figure(figsize=(7.16, 2.85))
    grid = fig.add_gridspec(
        3,
        5,
        width_ratios=[1, 1, 1, 0.32, 1.7],
        wspace=0.32,
        hspace=0.42,
    )
    for row_index, (y_key, y_label) in enumerate(AXES):
        for col_index, (x_key, x_label) in enumerate(AXES):
            ax = fig.add_subplot(grid[row_index, col_index])
            if row_index == col_index:
                ax.axis("off")
                ax.text(0.5, 0.5, y_label.replace(" (s)", "").replace(" (J)", ""), ha="center", va="center", fontsize=7, color=INK)
                continue
            for row in runs:
                policy = row["policy_config_id"]
                if policy == "dqn-fixed":
                    color, marker, size = NAVY, "s", 18
                elif policy == "latency-first":
                    color, marker, size = INK, "D", 18
                else:
                    color, marker, size = LIGHT, "o", 12
                ax.scatter(row[x_key], row[y_key], s=size, marker=marker, c=color, zorder=3)
            if row_index == 2:
                ax.set_xlabel(x_label, fontsize=6)
            else:
                ax.set_xticklabels([])
            if col_index == 0:
                ax.set_ylabel(y_label, fontsize=6)
            else:
                ax.set_yticklabels([])
            style_axes(ax)
            ax.tick_params(labelsize=6)

    pcp = fig.add_subplot(grid[:, 4])
    xs = np.arange(3)
    for row in runs:
        values = np.array([row[key] for key, _label in AXES], dtype=float)
        policy = row["policy_config_id"]
        if policy == "dqn-fixed":
            color, width = NAVY, 1.6
        elif policy == "latency-first":
            color, width = INK, 1.6
        else:
            color, width = LIGHT, 0.8
        mins = np.array([min(item[key] for item in runs) for key, _label in AXES])
        maxs = np.array([max(item[key] for item in runs) for key, _label in AXES])
        span = np.where(maxs - mins == 0, 1.0, maxs - mins)
        pcp.plot(xs, (values - mins) / span, color=color, lw=width, zorder=3 if width > 1 else 2)
    pcp.set_xticks(xs, ["M", "E", "L"])
    pcp.set_ylim(-0.05, 1.08)
    pcp.set_title("(2) Parallel coordinates", fontsize=8, loc="left", color=INK)
    style_axes(pcp)

    fig.suptitle(
        "(1) Scatterplot matrix of the same seven low-3000 runs",
        x=0.01,
        ha="left",
        fontsize=8,
        color=INK,
    )
    save(fig, "fig2_encodings")


def draw_energy(summary: dict) -> dict[str, list[float]]:
    grouped = {"low": [], "medium": [], "high": []}
    for row in summary["paired_differences"]:
        if row["heuristic"] == "latency-first":
            grouped[row["intensity"]].append(row["energy_j"])
    for name, values in grouped.items():
        if len(values) != 12:
            raise SystemExit(f"{name} load does not have 12 latency-first energy differences.")
    fig, ax = plt.subplots(figsize=(3.45, 2.55))
    rng = np.random.default_rng(SEED)
    positions = {"low": 0, "medium": 1, "high": 2}
    for name, values in grouped.items():
        jitter = rng.uniform(-0.12, 0.12, size=len(values))
        ax.scatter(np.full(len(values), positions[name]) + jitter, values, s=16, c=INK, zorder=3)
        summary_row = next(
            item
            for item in summary["paired_summaries"]
            if item["heuristic"] == "latency-first" and item["intensity"] == name
        )
        energy = summary_row["energy_j"]
        ax.plot([positions[name] - 0.18, positions[name] + 0.18], [energy["median"], energy["median"]], color=INK, lw=1.5, zorder=4)
        ax.plot([positions[name], positions[name]], [energy["q1"], energy["q3"]], color=INK, lw=1.0, zorder=2)
        ax.plot([positions[name] - 0.06, positions[name] + 0.06], [energy["q1"], energy["q1"]], color=INK, lw=1.0, zorder=2)
        ax.plot([positions[name] - 0.06, positions[name] + 0.06], [energy["q3"], energy["q3"]], color=INK, lw=1.0, zorder=2)
    ax.axhline(0, color=INK, lw=0.6, zorder=1)
    ax.set_xticks([0, 1, 2], ["Low", "Medium", "High"])
    ax.set_ylabel("DQN minus Latency-first (J)")
    ax.set_title(
        "Task-related energy difference changes from\nnegative at low load to positive at high load",
        loc="left",
        fontsize=8,
        color=INK,
    )
    style_axes(ax)
    fig.tight_layout()
    save(fig, "fig3_energy")
    return grouped


def draw_counts(summary: dict) -> None:
    counts = {row["policy_config_id"]: row["count"] for row in summary["non_dominated_counts"]["by_policy"]}
    if summary["non_dominated_counts"]["instance_count"] != 36:
        raise SystemExit("Instance denominator is not 36.")
    labels = [LABELS[key] for key in ORDER]
    values = [counts[key] for key in ORDER]
    colors = [NAVY if key == "dqn-fixed" else GRAY for key in ORDER]
    fig, ax = plt.subplots(figsize=(3.45, 2.7))
    positions = np.arange(len(ORDER))
    ax.barh(positions, values, color=colors, height=0.62)
    ax.set_yticks(positions, labels, fontsize=7)
    ax.set_xlabel("Full-space non-dominated instances (of 36)")
    ax.set_xlim(0, 40)
    for position, value in zip(positions, values):
        ax.text(value + 0.4, position, str(value), va="center", fontsize=7, color=INK)
    ax.set_title(
        "This DQN checkpoint is full-space\nnon-dominated in 1 of 36 instances",
        loc="left",
        fontsize=8,
        color=INK,
    )
    style_axes(ax)
    fig.tight_layout()
    save(fig, "fig4_counts")


def sign_word(median: float) -> str:
    if median < 0:
        return "negative"
    if median > 0:
        return "positive"
    return "zero"


def write_tex(summary: dict, freeze: dict, rebuild: dict, dqn: dict, latency: dict, energy_rows: dict) -> None:
    summaries = {
        (row["intensity"], row["heuristic"]): row for row in summary["paired_summaries"]
    }
    lines = [
        "% Generated by paper/scripts/make_figures.py. Do not edit by hand.",
        f"\\newcommand{{\\PaperSeed}}{{{SEED}}}",
        "\\newcommand{\\InstanceCount}{36}",
        "\\newcommand{\\RunCount}{252}",
        "\\newcommand{\\StreamCount}{12}",
        f"\\newcommand{{\\RebuildRuns}}{{{rebuild['runs_recomputed']}}}",
        f"\\newcommand{{\\MetricMismatches}}{{{len(rebuild['metric_mismatches'])}}}",
        f"\\newcommand{{\\ParetoMismatches}}{{{len(rebuild['pareto_label_mismatches'])}}}",
        f"\\newcommand{{\\ReplayMismatches}}{{{len(rebuild['replay_event_mismatches'])}}}",
        f"\\newcommand{{\\DqnMakespan}}{{{fmt(dqn['makespan_s'], 3)}}}",
        f"\\newcommand{{\\LfMakespan}}{{{fmt(latency['makespan_s'], 3)}}}",
        f"\\newcommand{{\\DqnEnergy}}{{{fmt(dqn['energy_j'], 3)}}}",
        f"\\newcommand{{\\LfEnergy}}{{{fmt(latency['energy_j'], 3)}}}",
        f"\\newcommand{{\\EnergyGap}}{{{fmt(latency['energy_j'] - dqn['energy_j'], 3)}}}",
        f"\\newcommand{{\\DqnLatency}}{{{fmt(dqn['mean_latency_s'], 3)}}}",
        f"\\newcommand{{\\LfLatency}}{{{fmt(latency['mean_latency_s'], 3)}}}",
        f"\\newcommand{{\\LatencyCeiling}}{{{fmt(freeze['cases']['energy_under_latency_ceiling']['threshold_s'], 3)}}}",
        f"\\newcommand{{\\ScaleM}}{{{fmt(freeze['balanced_scales']['s_M'], 3)}}}",
        f"\\newcommand{{\\ScaleE}}{{{fmt(freeze['balanced_scales']['s_E'], 3)}}}",
        f"\\newcommand{{\\ScaleL}}{{{fmt(freeze['balanced_scales']['s_L'], 3)}}}",
        f"\\newcommand{{\\DqnEpisodes}}{{{freeze['dqn']['episodes']}}}",
        f"\\newcommand{{\\DqnSeed}}{{{freeze['dqn']['seed']}}}",
    ]
    for intensity in ("low", "medium", "high"):
        energy = summaries[(intensity, "latency-first")]["energy_j"]
        stem = intensity.capitalize()
        lines.append(f"\\newcommand{{\\Emed{stem}}}{{{fmt(energy['median'], 2)}}}")
        lines.append(f"\\newcommand{{\\Eiqr{stem}}}{{{fmt(energy['iqr'], 2)}}}")
        lines.append(f"\\newcommand{{\\Esign{stem}}}{{{sign_word(energy['median'])}}}")
    counts = {row["policy_config_id"]: row for row in summary["non_dominated_counts"]["by_policy"]}
    for policy in ORDER:
        macro = policy.replace("-", "")
        lines.append(f"\\newcommand{{\\Count{macro}}}{{{counts[policy]['count']}}}")
        by_load = {"low": 0, "medium": 0, "high": 0}
        for instance_id in counts[policy]["instance_ids"]:
            by_load[instance_id.split("-")[2]] += 1
        for intensity, value in by_load.items():
            lines.append(f"\\newcommand{{\\Count{macro}{intensity}}}{{{value}}}")

    missing = [
        row["instance_id"].split("-")[-1]
        for row in summary["cases"]["energy_under_latency_ceiling"]
        if row["selected_run_id"] is None
    ]
    lines.append("\\newcommand{\\MissingCeiling}{" + ", ".join(missing) + "}")
    lines.append(f"\\newcommand{{\\MissingCeilingCount}}{{{len(missing)}}}")
    (GENERATED / "numbers.tex").write_text("\n".join(lines) + "\n", encoding="utf-8")

    rows = []
    for intensity in ("low", "medium", "high"):
        for heuristic in ORDER:
            if heuristic == "dqn-fixed":
                continue
            row = summaries[(intensity, heuristic)]
            rows.append(
                " & ".join(
                    [
                        intensity.capitalize() if heuristic == "random" else "",
                        LABELS[heuristic],
                        f"{fmt(row['makespan_s']['median'], 3)} ({fmt(row['makespan_s']['iqr'], 3)})",
                        f"{fmt(row['energy_j']['median'], 2)} ({fmt(row['energy_j']['iqr'], 2)})",
                        f"{fmt(row['mean_latency_s']['median'], 3)} ({fmt(row['mean_latency_s']['iqr'], 3)})",
                    ]
                )
                + " \\\\"
            )
    table = "\n".join(rows) + "\n\\hline\n"
    (GENERATED / "paired_rows.tex").write_text(table, encoding="utf-8")

    ceiling_rows = []
    for row in summary["cases"]["energy_under_latency_ceiling"]:
        selected = row["selected_run_id"]
        if selected is None:
            choice = "none"
            energy = "---"
        else:
            choice = tex_escape(selected.removeprefix(row["instance_id"] + "-"))
            energy = fmt(row["energy_j"], 2)
        ceiling_rows.append(
            f"{tex_escape(row['instance_id'])} & {choice} & {energy} \\\\"
        )
    (GENERATED / "ceiling_rows.tex").write_text("\n".join(ceiling_rows) + "\n\\hline\n", encoding="utf-8")

    one_case = [
        row
        for row in summary["paired_differences"]
        if row["instance_id"] == "provisional-held_out-low-3000"
    ]
    case_rows = []
    for heuristic in ORDER:
        if heuristic == "dqn-fixed":
            continue
        row = next(item for item in one_case if item["heuristic"] == heuristic)
        case_rows.append(
            " & ".join(
                [
                    LABELS[heuristic],
                    fmt(row["makespan_s"], 3),
                    fmt(row["energy_j"], 3),
                    fmt(row["mean_latency_s"], 3),
                ]
            )
            + " \\\\"
        )
    (GENERATED / "case_rows.tex").write_text("\n".join(case_rows) + "\n\\hline\n", encoding="utf-8")


if __name__ == "__main__":
    main()
