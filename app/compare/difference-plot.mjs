import { element, LOAD_LABELS, METRICS, signed } from "../research-data.mjs";
import { formatTick, niceTicks } from "../shared/axis_ticks.mjs";

const POINT_DIAMETER = 24;
const POINT_SPACING = POINT_DIAMETER + 2;

export function chartDomain(values) {
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const margin = (max - min || 1) * 0.07;
  return { min: min - margin, max: max + margin };
}

const xAt = (value, domain) => (value - domain.min) / (domain.max - domain.min);

export function pointPositions(entries, domain, width, spacing = POINT_SPACING) {
  const lanes = [];
  return [...entries].sort((a, b) => a.value - b.value || a.id.localeCompare(b.id)).map((entry) => {
    const x = xAt(entry.value, domain);
    let lane = lanes.findIndex((lastX) => (x - lastX) * width >= spacing);
    if (lane === -1) lane = lanes.length;
    lanes[lane] = x;
    return { ...entry, x, lane };
  });
}

const percent = (fraction) => (fraction * 100) + "%";
const exact = (value) => value > 0 ? "+" + value : String(value).replace("-", "−");

export function renderDifferencePlot(container, groups, metric, actions) {
  const { label, unit } = METRICS[metric];
  const values = groups.flatMap((group) => group.pairs.map((pair) => pair[metric]));
  if (!values.length) {
    container.replaceChildren(element("p", "research-message", "No paired runs are available for these conditions."));
    return null;
  }

  const pointDiameter = Number(container.dataset.pointDiameter) || POINT_DIAMETER;
  const pointSpacing = pointDiameter + 2;
  const domain = chartDomain(values);
  const zero = xAt(0, domain);
  const chart = element("div", "difference-chart");
  chart.style.setProperty("--point-target", pointDiameter + "px");
  const rows = groups.map((group) => {
    const row = element("div", "difference-row");
    const heading = element("div", "difference-label");
    const loadButton = element("button", "difference-load", LOAD_LABELS[group.load]);
    loadButton.type = "button";
    loadButton.setAttribute("aria-controls", "paired-records");
    loadButton.addEventListener("click", () => actions.toggleLoad(group.load));
    const selectedLabel = element("span", "difference-selected", "Selected");
    selectedLabel.setAttribute("aria-hidden", "true");
    heading.append(loadButton, element("span", "", "n=" + group.pairs.length), selectedLabel);

    const track = element("div", "difference-track");
    track.setAttribute("role", "group");
    const stats = group.stats;
    track.setAttribute("aria-label", stats
      ? LOAD_LABELS[group.load] + " workload differences. Median " + signed(stats.median) + " " + unit
        + ", middle 50% from " + signed(stats.q1) + " to " + signed(stats.q3) + " " + unit
      : "No observations for " + LOAD_LABELS[group.load] + " load");

    const interval = element("span", "difference-interval");
    const median = element("span", "difference-median");
    const guide = element("div", "difference-guide");
    guide.setAttribute("aria-hidden", "true");
    track.append(guide, interval, median);
    if (stats) {
      interval.style.left = percent(xAt(stats.q1, domain));
      interval.style.width = percent(xAt(stats.q3, domain) - xAt(stats.q1, domain));
      median.style.left = percent(xAt(stats.median, domain));
      median.setAttribute("aria-hidden", "true");
      interval.setAttribute("aria-hidden", "true");
    } else {
      track.append(element("span", "difference-empty", "No observations"));
      interval.hidden = median.hidden = true;
    }

    const entries = group.pairs.map((pair) => {
      const node = element("button", "difference-point");
      const value = pair[metric];
      const description = pair.instance_id + " · " + exact(value) + " " + unit;
      node.type = "button";
      node.setAttribute("aria-label", description);
      node.title = description;
      node.addEventListener("focus", () => actions.inspect(description));
      node.addEventListener("pointerenter", () => actions.inspect(description));
      node.addEventListener("click", () => actions.open(group.load, pair.instance_id));
      return { node, value, id: pair.instance_id };
    });
    for (const { node } of [...entries].sort((a, b) => a.value - b.value || a.id.localeCompare(b.id))) track.append(node);

    const readout = element("div", "difference-readout");
    if (stats) readout.append(
      element("strong", "", signed(stats.median) + " " + unit),
      element("span", "", signed(stats.q1) + " to " + signed(stats.q3) + " " + unit),
    );
    row.append(heading, track, readout);
    chart.append(row);
    return { load: group.load, row, loadButton, selectedLabel, track, guide, entries };
  });
  const axisRow = element("div", "difference-row difference-axis-row");
  const axis = element("div", "difference-axis");
  axisRow.append(element("span"), axis);
  chart.append(axisRow, element("p", "difference-axis-label", label + " difference · DQN − heuristic (" + unit + ")"));
  container.replaceChildren(chart);

  let previousWidth;
  function layout() {
    const width = rows[0].track.clientWidth || 520;
    if (width === previousWidth) return;
    previousWidth = width;
    const gap = width < 360 ? 42 : 54;
    const ticks = niceTicks(domain.min, domain.max, Math.max(2, Math.floor(width / 100)))
      .filter((value) => Math.abs(xAt(value, domain) - zero) * width >= gap);
    ticks.push(0);
    ticks.sort((a, b) => a - b);
    axis.replaceChildren(...ticks.map((value) => {
      const tick = element("span", "difference-tick", formatTick(value).replace("-", "−"));
      tick.style.left = percent(xAt(value, domain));
      return tick;
    }));
    for (const { track, guide, entries } of rows) {
      const positions = pointPositions(entries, domain, width, pointSpacing);
      const lanes = Math.max(1, ...positions.map((point) => point.lane + 1));
      const summaryY = 12 + lanes * pointSpacing;
      track.style.minHeight = (summaryY + 12) + "px";
      track.style.setProperty("--summary-y", summaryY + "px");
      for (const { node, x, lane } of positions) {
        node.style.left = percent(x);
        node.style.top = (12 + lane * pointSpacing) + "px";
      }
      guide.replaceChildren(...ticks.map((value) => {
        const line = element("span", value === 0 ? "difference-grid difference-zero" : "difference-grid");
        line.style.left = percent(xAt(value, domain));
        return line;
      }));
    }
  }
  layout();
  const observer = new ResizeObserver(layout);
  observer.observe(container);
  return {
    selectLoad(load) {
      for (const entry of rows) {
        const selected = entry.load === load;
        entry.row.dataset.selection = selected ? "selected" : load ? "muted" : "";
        entry.loadButton.setAttribute("aria-pressed", String(selected));
        entry.selectedLabel.hidden = !selected;
      }
    },
    dispose() {
      observer.disconnect();
    },
  };
}
