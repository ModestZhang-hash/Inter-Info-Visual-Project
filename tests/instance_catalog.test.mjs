import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const catalog = JSON.parse(readFileSync(new URL("../examples/instances/catalog.json", import.meta.url), "utf8"));
const items = catalog.groups.flatMap((group) => group.items);

test("the instance catalog lists every archived instance once", () => {
  assert.deepEqual(catalog.groups.map((group) => group.label), [
    "Training",
    "Pilot",
    "Held-out · low",
    "Held-out · medium",
    "Held-out · high",
  ]);
  assert.equal(items.length, 42);
  assert.equal(new Set(items.map((item) => item.instance_id)).size, 42);
  assert.equal(items.filter((item) => item.reference === "complete").length, 36);
  const training = items.find((item) => item.instance_id === "provisional-training-low-1000");
  const held = items.find((item) => item.instance_id === "provisional-held_out-low-3000");
  const partial = items.find((item) => item.instance_id === "provisional-training-medium-1001");
  assert.equal(training.bundle, "../../examples/p6-six-heuristic/bundle.json");
  assert.equal(training.status_label, "6 archived runs");
  assert.equal(held.bundle, "../../examples/p11-held-out-low-3000/bundle.json");
  assert.equal(held.status_label, "7 candidates");
  assert.equal(partial.archived_runs, 2);
  assert.equal(partial.reference, "incomplete");
  assert.equal(JSON.parse(readFileSync(new URL("../examples/instances/provisional-pilot-low-2000/bundle.json", import.meta.url), "utf8")).pareto_check, undefined);
  const page = readFileSync(new URL("../app/3a/index.html", import.meta.url), "utf8");
  assert.match(page, /Experimental instances/);
  assert.match(page, /id="load-small-demo"/);
  assert.match(page, /id="load-stress-demo"/);
  assert.doesNotMatch(page, /href="\?bundle=p3-training-low"/);
});

async function openWorkbench(query, check) {
  const catalogItem = items.find((item) => item.instance_id === query.get("instance"));
  const bundle = JSON.parse(readFileSync(new URL(catalogItem.bundle, new URL("../app/3a/", import.meta.url)), "utf8"));
  const elements = new Map();
  class Element {
    constructor(tag = "div") {
      this.tagName = tag;
      this.children = [];
      this.dataset = {};
      this.style = {};
      this.attributes = {};
      this.listeners = {};
      this.classList = { toggle() {} };
      this.textContent = "";
      this.innerHTML = "";
      this.hidden = false;
    }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = [...children]; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name]; }
    querySelectorAll() { return []; }
    querySelector() { return new Element(); }
    setPointerCapture() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 600, height: 390 }; }
  }
  const urls = [];
  const priorDocument = globalThis.document;
  const priorFetch = globalThis.fetch;
  const priorLocation = globalThis.location;
  globalThis.document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element());
      return elements.get(id);
    },
    createElement(tag = "div") { return new Element(tag); },
    createElementNS(_namespace, tag) { return new Element(tag); },
  };
  globalThis.location = { search: "?" + query, pathname: "/app/3a/index.html" };
  globalThis.fetch = async (url) => {
    urls.push(url);
    const body = String(url).endsWith("catalog.json") ? catalog : bundle;
    return { ok: true, json: async () => body };
  };
  try {
    await import("../app/3a/app.mjs?" + query);
    assert.deepEqual(urls, [
      "../../examples/instances/catalog.json",
      catalogItem.bundle,
    ]);
    assert.equal(elements.get("instance-id").textContent, catalogItem.instance_id);
    assert.equal(elements.get("run-count").textContent, "7 / 7");
    assert.match(elements.get("reference-status").textContent, /Complete/);
    const buttons = [...elements.get("instance-menu").children].flatMap((group) => group.children.filter((child) => child.tagName === "button"));
    assert.equal(buttons.length, 42);
    assert.equal(buttons.find((button) => button.dataset.instanceId === catalogItem.instance_id).attributes["aria-current"], "true");
    check(elements);
  } finally {
    globalThis.document = priorDocument;
    globalThis.fetch = priorFetch;
    globalThis.location = priorLocation;
  }
}

test("an instance query loads that instance without preselecting a comparison", async () => {
  await openWorkbench(new URLSearchParams({ instance: "provisional-held_out-low-3001" }), (elements) => {
    assert.equal(elements.get("selection-count").textContent, "0 selected");
    assert.equal(elements.get("run-comparison-summary")?.textContent, "No runs in comparison");
    elements.get("compare-matches").listeners.click();
    assert.equal(elements.get("run-comparison-summary").textContent, "7 runs in comparison");
    assert.equal(elements.get("run-list").children[0].children[1].children.length, 7);
  });
});

const pair = {
  instance: "provisional-held_out-low-3000",
  dqn_run_id: "provisional-held_out-low-3000-dqn-fixed-8",
  heuristic_run_id: "provisional-held_out-low-3000-latency-first",
};

test("opening a paired result selects exactly those two runs and keeps the seven-run reference", async () => {
  await openWorkbench(new URLSearchParams(pair), (elements) => {
    assert.equal(elements.get("selection-count").textContent, "2 selected");
    assert.deepEqual(elements.get("selection-ids").textContent.match(/provisional-held_out-low-3000-[a-z0-9-]+/g), [
      pair.dqn_run_id, pair.heuristic_run_id,
    ]);
    assert.equal(elements.get("reference-ids").textContent.match(/provisional-held_out-low-3000-/g).length, 7);
    assert.match(elements.get("details-content").innerHTML, new RegExp(pair.dqn_run_id));
    const rows = elements.get("run-list").children[0].children[1].children;
    const heuristic = rows.find((row) => row.dataset.runId === pair.heuristic_run_id);
    const actions = heuristic.children.at(-1).children;
    assert.equal(actions[0].textContent, "View evidence");
    actions[0].listeners.click();
    assert.match(elements.get("details-content").innerHTML, new RegExp(pair.heuristic_run_id));
    assert.equal(elements.get("selection-count").textContent, "2 selected");
  });
});

test("an invalid pair keeps the instance open without partially restoring the comparison", async () => {
  for (const invalid of [
    { ...pair, heuristic_run_id: "provisional-held_out-low-3001-latency-first" },
    { instance: pair.instance, dqn_run_id: pair.dqn_run_id },
    { ...pair, dqn_run_id: pair.heuristic_run_id, heuristic_run_id: pair.dqn_run_id },
    { ...pair, heuristic_run_id: pair.dqn_run_id },
  ]) {
    await openWorkbench(new URLSearchParams(invalid), (elements) => {
      assert.equal(elements.get("selection-count").textContent, "0 selected");
      assert.match(elements.get("controls-feedback").textContent, /could not restore/i);
    });
  }
});
