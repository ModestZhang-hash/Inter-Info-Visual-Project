export const LOADS = ["low", "medium", "high"];
export const LOAD_LABELS = { low: "Low", medium: "Medium", high: "High" };
export const BASELINES = [
  ["random", "Random"],
  ["latency-first", "Latency-first"],
  ["energy-first", "Energy-first"],
  ["balanced-equal", "Balanced-equal"],
  ["balanced-makespan", "Balanced-makespan"],
  ["balanced-energy", "Balanced-energy"],
];
export const METRICS = {
  makespan_s: { label: "Makespan", unit: "s" },
  energy_j: { label: "Task-related energy", unit: "J" },
  mean_latency_s: { label: "Mean end-to-end latency", unit: "s" },
};
export const DEFAULT_COMPARE = { baseline: "latency-first", metric: "energy_j", load: null };
export const SUMMARY_URL = new URL("../artifacts/workloads/provisional/p11_analysis/summary.json", import.meta.url);
export const HELD_OUT_URL = new URL("../artifacts/workloads/provisional/p10_held_out/index.json", import.meta.url);

export async function readArchive(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Archive request failed (" + response.status + ")");
  return response.json();
}

export function readCompareQuery(search) {
  const params = new URLSearchParams(search);
  const baseline = params.get("baseline");
  const metric = params.get("metric");
  const load = params.get("load");
  return {
    baseline: BASELINES.some(([id]) => id === baseline) ? baseline : DEFAULT_COMPARE.baseline,
    metric: Object.hasOwn(METRICS, metric) ? metric : DEFAULT_COMPARE.metric,
    load: LOADS.includes(load) ? load : null,
  };
}

export function compareQuery({ baseline, metric, load }) {
  const params = new URLSearchParams({ baseline, metric });
  if (load) params.set("load", load);
  return "?" + params;
}

export function compareGroups(archive, { baseline, metric }) {
  return LOADS.map((load) => {
    const matches = (row) => row.intensity === load && row.heuristic === baseline;
    const pairs = archive.paired_differences.filter((row) => matches(row) && Number.isFinite(row[metric]));
    pairs.sort((a, b) => a.instance_id.localeCompare(b.instance_id));
    const stats = archive.paired_summaries.find(matches)?.[metric];
    if (pairs.length && (stats?.n !== pairs.length || ![stats.q1, stats.median, stats.q3].every(Number.isFinite))) {
      throw new Error("The archived paired summaries and observations do not match.");
    }
    return { load, pairs, stats: pairs.length ? stats : null };
  });
}

export function frequencyTable(archive, index) {
  const byInstance = new Map(index.instances_detail.map((row) => [row.instance_id, row.intensity]));
  const totals = { low: 0, medium: 0, high: 0, overall: byInstance.size };
  for (const load of byInstance.values()) {
    if (!LOADS.includes(load)) throw new Error("Unknown workload load in the held-out index.");
    totals[load]++;
  }
  const source = archive.non_dominated_counts;
  if (source.instance_count !== totals.overall) throw new Error("The held-out frequency denominator does not match the instance index.");

  const rows = [...BASELINES, ["dqn-fixed", "DQN"]].map(([id, label]) => {
    const policy = source.by_policy.find((row) => row.policy_config_id === id);
    const counts = { low: 0, medium: 0, high: 0, overall: policy.count };
    const instances = new Set(policy.instance_ids);
    if (instances.size !== policy.count) throw new Error("The archived frequency count does not match its instance list.");
    for (const instanceId of instances) {
      if (!byInstance.has(instanceId)) throw new Error("An archived Pareto instance is missing from the held-out index.");
      counts[byInstance.get(instanceId)]++;
    }
    return { id, label, counts };
  });
  return { totals, rows };
}

export function pairedRunLink(pair) {
  return "../3a/?" + new URLSearchParams({
    instance: pair.instance_id,
    dqn_run_id: pair.dqn_run_id,
    heuristic_run_id: pair.heuristic_run_id,
  });
}

export function signed(value, digits = 2) {
  if (value === 0) return (0).toFixed(digits);
  const absolute = Math.abs(value);
  const sign = value < 0 ? "−" : "+";
  const number = Number(absolute.toFixed(digits)) === 0 ? absolute.toPrecision(2) : absolute.toFixed(digits);
  return sign + number;
}

export function element(name, className = "", content = "") {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (content !== "") node.textContent = content;
  return node;
}
