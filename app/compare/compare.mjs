import { overviewScroll, publishCriteria, publishScrollLoad } from "../overview-scroll.mjs";
import {
  BASELINES, compareGroups, compareQuery, element, frequencyTable, HELD_OUT_URL, LOAD_LABELS,
  METRICS, pairedRunLink, readArchive, readCompareQuery, SUMMARY_URL,
} from "../research-data.mjs";
import { renderDifferencePlot } from "./difference-plot.mjs";

const $ = (id) => document.getElementById(id);
const baselineControl = $("compare-baseline");
const metricControl = $("compare-metric");
const loadButtons = [...$("paired-loads").querySelectorAll("button")];
const selection = $("load-selection");
const viewPairedRuns = $("view-paired-runs");
const status = $("compare-status");
let criteria = readCompareQuery(location.search);
let archive;
let groups;
let plot;
let focusedInstance = null;

function renderFrequencies({ totals, rows }) {
  $("frequency-rows").replaceChildren(...rows.map(({ label, counts }) => {
    const row = element("tr");
    const heading = element("th", "", label);
    heading.scope = "row";
    row.append(heading);
    for (const load of ["low", "medium", "high", "overall"]) {
      row.append(element("td", "number-cell", counts[load] + " / " + totals[load]));
    }
    return row;
  }));
}

function renderLoadSelection() {
  const group = groups.find(({ load }) => load === criteria.load);
  plot?.selectLoad(criteria.load);
  selection.hidden = !group;
  $("selected-load-label").textContent = group ? LOAD_LABELS[group.load] + " load selected" : "";
  const count = group?.pairs.length ?? 0;
  viewPairedRuns.hidden = count === 0;
  viewPairedRuns.textContent = "View " + count + (count === 1 ? " paired run ↓" : " paired runs ↓");
  for (const button of loadButtons) button.setAttribute("aria-expanded", String(button.dataset.load === criteria.load));
  renderDetails(group);
}

function renderDetails(group) {
  const records = $("paired-records");
  if (!group?.pairs.length) {
    records.replaceChildren(element("p", "research-small", group
      ? "No paired runs are available at this load for the current comparison."
      : "Choose a load level to see its individual paired runs."));
    return;
  }

  const { label, unit } = METRICS[criteria.metric];
  const scroll = element("div", "research-table-wrap");
  scroll.tabIndex = 0;
  scroll.setAttribute("role", "region");
  scroll.setAttribute("aria-label", LOAD_LABELS[group.load] + " load paired runs");
  const table = element("table", "research-table");
  table.setAttribute("aria-label", LOAD_LABELS[group.load] + " load paired runs");
  const head = element("thead");
  const headers = element("tr");
  for (const title of ["Workload", label + " difference (" + unit + ")", "DQN run", "Heuristic run", "Explore"]) {
    const cell = element("th", "", title);
    cell.scope = "col";
    headers.append(cell);
  }
  head.append(headers);
  const body = element("tbody");
  for (const pair of group.pairs) {
    const row = element("tr");
    row.dataset.active = String(pair.instance_id === focusedInstance);
    const workload = element("th", "", pair.instance_id);
    workload.scope = "row";
    const delta = pair[criteria.metric];
    const value = delta > 0 ? "+" + delta : String(delta).replace("-", "−");
    row.append(workload, element("td", "number-cell", value));
    for (const id of [pair.dqn_run_id, pair.heuristic_run_id]) {
      const cell = element("td");
      cell.append(element("code", "", id));
      row.append(cell);
    }
    const action = element("td");
    const link = element("a", "", "Open paired runs");
    link.href = exploreHref(pair);
    link.setAttribute("aria-label", "Open paired runs for " + pair.instance_id);
    action.append(link);
    row.append(action);
    body.append(row);
  }
  table.append(head, body);
  scroll.append(table);
  records.replaceChildren(scroll);
}

function saveCriteria() {
  // Keep one history entry for Compare so Back from Explore returns to these conditions.
  history.replaceState(history.state, "", compareQuery(criteria) + location.hash);
}

function exploreHref(pair) {
  const query = pairedRunLink(pair).slice(pairedRunLink(pair).indexOf("?"));
  const path = typeof location.pathname === "string" ? location.pathname : "";
  return (/\/compare\/?$/.test(path) ? "../3a/" : "./3a/") + query;
}

function setLoad(load, instance = null, fromScroll = false) {
  criteria.load = load;
  focusedInstance = instance;
  saveCriteria();
  renderLoadSelection();
  if (fromScroll) return;
  publishScrollLoad(load, { apply: false });
  if (load && !(overviewScroll.progress > 1.02)) overviewScroll.alignToLoad?.(load);
}

function toggleLoad(load) {
  setLoad(criteria.load === load ? null : load);
}

function renderComparison() {
  groups = compareGroups(archive, criteria);
  const name = BASELINES.find(([id]) => id === criteria.baseline)[1];
  $("difference-heading").textContent = METRICS[criteria.metric].label + " difference · DQN − " + name;
  $("point-readout").textContent = "Select a point to show its paired record.";
  plot?.dispose();
  plot = renderDifferencePlot($("difference-plot"), groups, criteria.metric, {
    inspect: (description) => { $("point-readout").textContent = description; },
    open: setLoad,
    toggleLoad,
  });
  renderLoadSelection();
  publishCriteria(criteria);
}

function showError(message) {
  status.hidden = false;
  status.setAttribute("role", "alert");
  $("compare-results").hidden = true;
  const lower = document.getElementById("compare-lower");
  if (lower) lower.hidden = true;
  const retry = element("button", "research-button", "Retry");
  retry.type = "button";
  retry.addEventListener("click", () => location.reload());
  status.replaceChildren(message + " ", retry);
}

function updateComparison() {
  try {
    saveCriteria();
    focusedInstance = null;
    renderComparison();
  } catch {
    showError("The selected comparison could not be displayed. Check the archived paired results and reload.");
  }
}

try {
  const [summary, index] = await Promise.all([readArchive(SUMMARY_URL), readArchive(HELD_OUT_URL)]);
  archive = summary;
  for (const [id, name] of BASELINES) baselineControl.add(new Option(name, id));
  for (const [id, { label, unit }] of Object.entries(METRICS)) metricControl.add(new Option(label + " (" + unit + ")", id));
  baselineControl.value = criteria.baseline;
  metricControl.value = criteria.metric;
  baselineControl.addEventListener("change", () => {
    criteria.baseline = baselineControl.value;
    updateComparison();
  });
  metricControl.addEventListener("change", () => {
    criteria.metric = metricControl.value;
    updateComparison();
  });
  for (const button of loadButtons) button.addEventListener("click", () => {
    toggleLoad(button.dataset.load);
  });
  viewPairedRuns.addEventListener("click", () => {
    const heading = $("paired-heading");
    heading.scrollIntoView({ block: "start" });
    heading.focus({ preventScroll: true });
  });
  renderFrequencies(frequencyTable(archive, index));
  $("compare-results").hidden = false;
  const lower = document.getElementById("compare-lower");
  if (lower) lower.hidden = false;
  renderComparison();
  overviewScroll.setLoad = (load) => setLoad(load, null, true);
  if (overviewScroll.load && overviewScroll.load !== criteria.load) overviewScroll.setLoad(overviewScroll.load);
  status.hidden = true;
} catch {
  showError("Held-out comparison data could not be loaded. Open the site with the local HTTP server from the repository root.");
}
