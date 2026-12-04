import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const root = "../artifacts/workloads/provisional/";
const archive = JSON.parse(read(root + "p11_analysis/summary.json"));
const index = JSON.parse(read(root + "p10_held_out/index.json"));

test("archived Compare data retains instance-level values and load-specific frequencies", async () => {
  const { frequencyTable, compareGroups, readCompareQuery, pairedRunLink } = await import("../app/research-data.mjs");
  const criteria = readCompareQuery("?baseline=random&metric=energy_j&load=low");
  const groups = compareGroups(archive, criteria);
  assert.deepEqual(groups.map((group) => group.pairs.length), [12, 12, 12]);
  const low = groups[0];
  assert.equal(low.pairs.filter((pair) => pair.energy_j < 0).length, 6);
  assert.equal(low.pairs.filter((pair) => pair.energy_j > 0).length, 6);
  assert.equal(low.stats.median.toFixed(2), "0.33");
  assert.deepEqual(groups.map((group) => group.load), ["low", "medium", "high"]);
  const frequency = frequencyTable(archive, index);
  assert.deepEqual(frequency.totals, { low: 12, medium: 12, high: 12, overall: 36 });
  assert.deepEqual(frequency.rows.find((row) => row.id === "latency-first").counts,
    { low: 12, medium: 12, high: 3, overall: 27 });
  assert.deepEqual(frequency.rows.find((row) => row.id === "dqn-fixed").counts,
    { low: 1, medium: 0, high: 0, overall: 1 });
  const pair = compareGroups(archive, readCompareQuery("?baseline=latency-first"))[0].pairs[0];
  const link = new URL(pairedRunLink(pair), "http://localhost/app/compare/");
  assert.equal(link.pathname, "/app/3a/");
  assert.equal(link.searchParams.get("instance"), "provisional-held_out-low-3000");
  assert.equal(link.searchParams.get("dqn_run_id"), pair.dqn_run_id);
  assert.equal(link.searchParams.get("heuristic_run_id"), pair.heuristic_run_id);
});

test("comparison defaults and chart positions remain meaningful at zero and on tied observations", async () => {
  const { readCompareQuery } = await import("../app/research-data.mjs");
  const { chartDomain, pointPositions } = await import("../app/compare/difference-plot.mjs");
  assert.deepEqual(readCompareQuery("?baseline=unknown&metric=bad&load=other"), {
    baseline: "latency-first", metric: "energy_j", load: null,
  });
  const domain = chartDomain([0, 0]);
  assert(domain.min < 0 && domain.max > 0);
  const entries = [{ id: "b", value: 0 }, { id: "a", value: 0 }, { id: "c", value: 6 }];
  const points = pointPositions(entries, chartDomain(entries.map(({value}) => value)), 260);
  assert.deepEqual(points.map(({ id }) => id), ["a", "b", "c"]);
  assert.equal(points[0].x, points[1].x);
  assert.notEqual(points[0].lane, points[1].lane);
  assert(points[2].x > points[1].x);
});

test("Methodology quotes archive fields beside the sections that use them", () => {
  const methods = read("../app/methods/index.html");
  const css = read("../app/research.css");
  assert.doesNotMatch(methods, /href="\.\.\/source\//);
  assert.match(methods, /https:\/\/en\.wikipedia\.org\/wiki\/Discrete-event_simulation/);
  assert.match(methods, /https:\/\/en\.wikipedia\.org\/wiki\/Q-learning/);
  assert.match(methods, /https:\/\/en\.wikipedia\.org\/wiki\/Makespan/);
  assert.match(methods, /https:\/\/en\.wikipedia\.org\/wiki\/Multi-objective_optimization/);
  assert.match(methods, /https:\/\/www\.geeksforgeeks\.org\/deep-learning\/deep-q-learning\//);
  assert.match(methods, /"runs_expected"/);
  assert.match(methods, /21\.242007085004264/);
  assert.match(methods, /-10\.20320827300003/);
  assert.match(methods, /-0\.7795035933750043/);
  assert.match(methods, /"runs_recomputed"/);
  assert.match(css, /pre\.method-code[\s\S]*background:\s*#000/);
  assert.match(css, /prefers-reduced-motion:\s*reduce[\s\S]*\.reveal-code \.method-code/);
});

test("Overview opens directly and forwards legacy workbench URLs", () => {
  const page = read("../app/index.html");
  const script = page.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert(script, "legacy redirect script is available");
  for (const [query, hash, expected] of [
    ["", "", null],
    ["", "#main-content", null],
    ["?instance=held-1", "#details-section", "http://localhost/app/3a/?instance=held-1#details-section"],
    ["?bundle=p3-training-low", "", "http://localhost/app/3a/?bundle=p3-training-low"],
    ["", "#matrix-section", "http://localhost/app/3a/#matrix-section"],
  ]) {
    let result = null;
    runInNewContext(script, { URL, URLSearchParams, location: {
      href: "http://localhost/app/" + query + hash, search: query, hash,
      replace(url) { result = url; },
    }, document: { getElementById() { return {}; } } });
    assert.equal(result, expected);
  }
  assert.match(read("../app/3b/index.html"), /url=\.\.\/3a\/#matrix-section/);
});

test("Compare keeps the chart, paired runs and URL in sync with the selected load", async () => {
  class Element {
    children = [];
    attributes = {};
    dataset = {};
    events = {};
    style = { setProperty() {} };
    clientWidth = 245;
    constructor(tag = "div") { this.tag = tag; }
    append(...nodes) { this.children.push(...nodes); }
    add(node) { this.append(node); }
    replaceChildren(...nodes) { this.children = nodes; }
    setAttribute(key, value) { this.attributes[key] = String(value); }
    addEventListener(event, handler) { this.events[event] = handler; }
    querySelectorAll(tag) { return this.children.filter((node) => node.tag === tag); }
  }
  const elements = new Map();
  const get = (id) => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  const chartRows = () => get("difference-plot").children[0].children.slice(0, 3);
  for (const load of ["low", "medium", "high"]) {
    const button = new Element("button");
    button.dataset.load = load;
    get("paired-loads").append(button);
  }
  const snapshot = Object.fromEntries(["document", "location", "history", "fetch", "ResizeObserver", "Option"].map((key) => [key, globalThis[key]]));
  const first = "?baseline=random&metric=energy_j&load=high";
  let currentUrl = first;
  try {
    globalThis.document = { getElementById: get, createElement: (tag) => new Element(tag) };
    globalThis.location = { search: first, hash: "" };
    globalThis.history = { replaceState(_, __, url) { currentUrl = url; } };
    globalThis.fetch = async (url) => ({ ok: true, json: async () => String(url).endsWith("summary.json") ? archive : index });
    globalThis.ResizeObserver = class { observe() {} disconnect() {} };
    globalThis.Option = class extends Element {
      constructor(label, value) { super("option"); this.textContent = label; this.value = value; }
    };

    await import("../app/compare/compare.mjs?from-browser");
    assert.equal(get("compare-results").hidden, false);
    const rows = chartRows();
    const loadControl = (row) => row.children[0].querySelectorAll("button")[0];
    const assertLoad = (label, states) => {
      assert.deepEqual(chartRows().map((row) => row.dataset.selection), states);
      assert.deepEqual(chartRows().map((row) => loadControl(row).attributes["aria-pressed"]),
        states.map((state) => String(state === "selected")));
      assert.equal(get("load-selection").hidden, !label);
      if (label) {
        assert.equal(get("selected-load-label").textContent, label + " load selected");
        assert.match(get("view-paired-runs").textContent, /12 paired runs/);
        assert.equal(get("paired-records").children[0].attributes["aria-label"], label + " load paired runs");
      }
    };
    assertLoad("High", ["muted", "muted", "selected"]);
    assert.deepEqual(rows.map((row) => row.children[1].querySelectorAll("button").length), [12, 12, 12]);
    loadControl(rows[1]).events.click();
    assertLoad("Medium", ["muted", "selected", "muted"]);
    assert.equal(new URLSearchParams(currentUrl).get("load"), "medium");
    assert.equal(chartRows()[1], rows[1], "change the selection in place to preserve chart focus and layout");
    get("paired-loads").children[1].events.click();
    assertLoad(null, ["", "", ""]);
    assert.equal(new URLSearchParams(currentUrl).get("load"), null);

    const points = rows[0].children[1].querySelectorAll("button");
    assert.equal(points.length, 12);
    const point = points.find(({ attributes }) => attributes["aria-label"].startsWith("provisional-held_out-low-3000"));
    point.events.focus();
    assert.match(get("point-readout").textContent, /provisional-held_out-low-3000.*−0\.554.* J/);
    assertLoad(null, ["", "", ""]);
    point.events.click();
    assert.equal(new URLSearchParams(currentUrl).get("load"), "low");
    assertLoad("Low", ["selected", "muted", "muted"]);
    const detailTable = get("paired-records").children[0].children[0];
    assert.equal(detailTable.children[1].children.length, 12);
    const selected = detailTable.children[1].children.find((row) => row.dataset.active === "true");
    assert(selected);
    const link = selected.children.at(-1).children[0].href;
    const params = new URL(link, "https://example.invalid/app/compare/").searchParams;
    assert.equal(params.get("dqn_run_id"), "provisional-held_out-low-3000-dqn-fixed-8");
    assert.equal(params.get("heuristic_run_id"), "provisional-held_out-low-3000-random-11");
    const frequency = get("frequency-rows").children;
    const metric = get("compare-metric");
    metric.value = "mean_latency_s";
    metric.events.change();
    assert.equal(new URLSearchParams(currentUrl).get("metric"), "mean_latency_s");
    assert.equal(new URLSearchParams(currentUrl).get("load"), "low");
    assertLoad("Low", ["selected", "muted", "muted"]);
    assert.match(get("difference-heading").textContent, /Mean end-to-end latency/);
    assert.equal(get("frequency-rows").children, frequency);

    metric.value = "makespan_s";
    metric.events.change();
    const narrowTrack = get("difference-plot").children[0].children[0].children[1];
    const positions = narrowTrack.querySelectorAll("button").map(({ style }) => [
      parseFloat(style.left) / 100 * narrowTrack.clientWidth, parseFloat(style.top),
    ]);
    for (let i = 0; i < positions.length; i++) {
      for (const [x, y] of positions.slice(i + 1)) {
        assert(Math.hypot(positions[i][0] - x, positions[i][1] - y) >= 24, "narrow chart point targets overlap");
      }
    }
  } finally {
    for (const [key, value] of Object.entries(snapshot)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});
