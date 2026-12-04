import { chartDomain } from "./compare/difference-plot.mjs";
import { initOverviewMotion } from "./overview-motion.mjs";
import { initOverviewScroll, overviewScroll } from "./overview-scroll.mjs?v=vortex-7";
import {
  BASELINES, compareGroups, DEFAULT_COMPARE, element, LOAD_LABELS, METRICS, readArchive, signed, SUMMARY_URL,
} from "./research-data.mjs";

const chart = document.getElementById("overview-chart");
const caption = document.getElementById("overview-caption");
initOverviewMotion(document.querySelectorAll("[data-overview-reveal]"));

let archive = null;
let hovered = null;
let focused = null;
let lastInteraction = "pointer";
let scrolled = null;
let rows = [];
let defaultCaption = caption?.textContent ?? "";

function activeItem() {
  return (lastInteraction === "focus" ? focused ?? hovered : hovered ?? focused) ?? scrolled;
}

function showLoad(active = activeItem()) {
  for (const item of rows) {
    const on = item === active;
    item.row.dataset.active = String(on);
    item.row.setAttribute("aria-pressed", String(on));
  }
  if (chart) chart.dataset.hasActive = String(Boolean(active));
  if (caption) caption.textContent = active?.description ?? defaultCaption;
}

function renderChart(nextArchive, criteria) {
  archive = nextArchive;
  hovered = null;
  focused = null;
  const metric = METRICS[criteria.metric];
  const baselineName = BASELINES.find(([id]) => id === criteria.baseline)?.[1] ?? "heuristic";
  const title = document.getElementById("finding-title");
  const subtitle = document.getElementById("finding-subtitle");
  if (title) title.textContent = criteria.metric === "energy_j" ? "Energy difference" : metric.label + " difference";
  if (subtitle) subtitle.textContent = "DQN − " + baselineName + " · Middle 50% (Q1–Q3) and median";

  let groups = [];
  try {
    groups = compareGroups(archive, criteria).filter((group) => group.stats && group.pairs.length);
  } catch {
    chart.replaceChildren(element("p", "research-message", "This comparison could not be drawn from the archived summaries."));
    rows = [];
    return;
  }
  if (!groups.length) {
    chart.replaceChildren(element("p", "research-message", "No observations are available for this comparison."));
    rows = [];
    return;
  }

  const values = groups.flatMap((group) => group.pairs.map((pair) => pair[criteria.metric]));
  const { min, max } = chartDomain(values);
  const position = (value) => (value - min) / (max - min) * 100;
  const zero = position(0);
  rows = groups.map(({ load, stats, pairs }) => {
    const samples = pairs.map((pair) => pair[criteria.metric]);
    const low = Math.min(...samples);
    const high = Math.max(...samples);
    const row = element("button", "overview-chart-row overview-load-link");
    row.type = "button";
    row.dataset.scrollLoad = load;
    row.setAttribute("aria-pressed", "false");
    row.setAttribute("aria-label", LOAD_LABELS[load] + " load box plot. Median difference " + signed(stats.median) + " " + metric.unit + ".");
    const track = element("div", "overview-track");
    track.setAttribute("aria-hidden", "true");
    const line = element("span", "overview-zero");
    line.style.left = zero + "%";
    const whisker = element("span", "overview-whisker");
    whisker.style.left = position(low) + "%";
    whisker.style.width = Math.max(0, position(high) - position(low)) + "%";
    const box = element("span", "overview-box");
    box.style.left = position(stats.q1) + "%";
    box.style.width = Math.max(0.6, position(stats.q3) - position(stats.q1)) + "%";
    const median = element("span", "overview-median-mark");
    median.style.left = position(stats.median) + "%";
    track.append(line, whisker, box, median);
    const label = element("div", "overview-load-label");
    label.append(element("span", "", LOAD_LABELS[load]), element("small", "", "n=" + stats.n));
    row.append(label, track, element("strong", "research-number", signed(stats.median) + " " + metric.unit));
    return {
      load,
      row,
      description: LOAD_LABELS[load] + " load: median paired difference " + signed(stats.median) + " " + metric.unit + " (DQN − " + baselineName + ").",
    };
  });

  const axisRow = element("div", "overview-chart-row");
  const axis = element("div", "overview-axis");
  const zeroLabel = element("span", "", "0");
  zeroLabel.style.left = zero + "%";
  axis.append(zeroLabel);
  axisRow.append(element("span"), axis);
  const low = groups.find(({ load }) => load === "low");
  const high = groups.find(({ load }) => load === "high");
  if (caption) {
    caption.textContent = low?.stats.median < 0 && high?.stats.median > 0
      ? "For this pair, the median difference shifts from negative at low load to positive at high load."
      : "The box shows the middle half of paired differences. The diamond marks the median.";
    defaultCaption = caption.textContent;
  }
  for (const item of rows) {
    item.row.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      hovered = item;
      lastInteraction = "pointer";
      showLoad();
    });
    item.row.addEventListener("pointerleave", () => {
      if (hovered !== item) return;
      hovered = null;
      showLoad();
    });
    item.row.addEventListener("focus", () => { focused = item; lastInteraction = "focus"; showLoad(); });
    item.row.addEventListener("blur", () => { focused = null; showLoad(); });
  }
  chart.replaceChildren(...rows.map(({ row }) => row), axisRow);
  scrolled = rows.find((item) => item.load === overviewScroll.load) ?? null;
  showLoad();
  const hint = document.getElementById("overview-chart-hint");
  if (hint) hint.hidden = false;
  overviewScroll.onHighlight = (load) => {
    scrolled = rows.find((item) => item.load === load) ?? null;
    showLoad();
  };
}

try {
  archive = await readArchive(SUMMARY_URL);
  const initial = overviewScroll.criteria ?? DEFAULT_COMPARE;
  renderChart(archive, initial);
  overviewScroll.onCriteria = (criteria) => {
    try {
      renderChart(archive, criteria);
    } catch {
      chart.replaceChildren(element("p", "research-message", "This comparison could not be drawn from the archived summaries."));
    }
  };
} catch {
  const message = element("p", "research-message", "Held-out results could not be loaded. ");
  message.setAttribute("role", "alert");
  const retry = element("button", "research-button", "Retry");
  retry.type = "button";
  retry.addEventListener("click", () => location.reload());
  message.append(retry);
  chart.replaceChildren(message);
}

initOverviewScroll(document.getElementById("overview-story"));
