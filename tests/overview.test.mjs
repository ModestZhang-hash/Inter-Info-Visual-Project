import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const archive = JSON.parse(readFileSync(new URL("../artifacts/workloads/provisional/p11_analysis/summary.json", import.meta.url), "utf8"));

function withGlobals(values, action) {
  const saved = Object.fromEntries(Object.keys(values).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, values);
  return Promise.resolve().then(action).finally(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
}

class Element {
  children = [];
  dataset = {};
  listeners = {};
  attributes = {};
  textContent = "";
  style = {
    setProperty(key, value) { this[key] = value; },
    removeProperty(key) { delete this[key]; },
  };
  constructor(tag = "div") { this.tagName = tag.toUpperCase(); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  setAttribute(name, value) { this.attributes[name] = value; }
}

test("Overview uses keyboard-accessible load controls and describes the chosen archived comparison", async () => {
  const chart = new Element();
  const caption = new Element();
  await withGlobals({
    document: {
      getElementById: (id) => ({ "overview-chart": chart, "overview-caption": caption })[id],
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: (tag) => new Element(tag),
    },
    fetch: async () => ({ ok: true, json: async () => archive }),
  }, async () => {
    await import("../app/overview.mjs?load-link-test");
    assert.deepEqual(chart.children.slice(0, 3).map((row) => row.tagName), ["BUTTON", "BUTTON", "BUTTON"]);
    const [low, , high] = chart.children;
    assert.equal(high.dataset.scrollLoad, "high");
    const defaultCaption = caption.textContent;
    high.listeners.focus();
    assert.equal(high.dataset.active, "true");
    assert.match(caption.textContent, /High.*\+5\.07 J/);
    low.listeners.pointerenter({ pointerType: "mouse" });
    assert.equal(low.dataset.active, "true");
    assert.match(caption.textContent, /Low.*−6\.34 J/);
    low.listeners.pointerleave();
    assert.equal(high.dataset.active, "true");
    high.listeners.blur();
    assert.equal(caption.textContent, defaultCaption);

    low.listeners.pointerenter({ pointerType: "mouse" });
    high.listeners.focus();
    assert.equal(high.dataset.active, "true");
    assert.match(caption.textContent, /High.*\+5\.07 J/);
    high.listeners.blur();
    assert.equal(low.dataset.active, "true");
    low.listeners.pointerleave();
    assert.equal(caption.textContent, defaultCaption);
  });
});

test("scroll progress walks Low, then Medium, then High", async () => {
  const { loadFromProgress, openingProgress } = await import("../app/overview-scroll.mjs");
  assert.equal(openingProgress(0, 0, 800), 0);
  assert.equal(openingProgress(400, 0, 800), 0.5);
  assert.equal(openingProgress(900, 80, 800), 1);
  assert.equal(openingProgress(-20, 0, 800), 0);
  const { VORTEX_SOURCE, vortexDensity, vortexFieldSize } = await import("../app/overview-vortex.mjs");
  assert.match(VORTEX_SOURCE, /edge-0/);
  assert.doesNotMatch(VORTEX_SOURCE, /transfer/);
  const field = vortexFieldSize(1440, 900);
  assert.ok(field > Math.hypot(1440, 900));
  const density = vortexDensity(1440, 900, 300);
  assert.equal(density.outer, field / 2);
  assert.ok(density.rings >= 40, `rings ${density.rings}`);
  assert.ok(density.glyphs >= 4000, `glyphs ${density.glyphs}`);
  assert.equal(loadFromProgress(0), "low");
  assert.equal(loadFromProgress(0.2), "low");
  assert.equal(loadFromProgress(0.5), "medium");
  assert.equal(loadFromProgress(0.8), "high");
  assert.equal(loadFromProgress(1), "high");
  assert.equal(loadFromProgress(-0.4), "low");
  assert.equal(loadFromProgress(3), "high");
});

test("scroll reveals run once, and reduced motion cancels them", async () => {
  const { initOverviewMotion } = await import("../app/overview-motion.mjs");
  const sample = new Element();
  const preference = new Element();
  preference.matches = false;
  const animations = [];
  sample.animate = (keyframes, options) => {
    const animation = { keyframes, options, cancel() { this.cancelled = true; } };
    animations.push(animation);
    return animation;
  };
  const observed = new Set();
  let observe;
  await withGlobals({
    matchMedia: (query) => query === "(prefers-reduced-motion: reduce)" ? preference : { matches: true },
    IntersectionObserver: class {
      constructor(callback) { observe = callback; }
      observe(node) { observed.add(node); }
      unobserve(node) { observed.delete(node); }
    },
  }, () => {
    initOverviewMotion([sample]);
    assert(observed.has(sample));
    observe([{ target: sample, isIntersecting: false }]);
    assert.equal(animations.length, 0);
    observe([{ target: sample, isIntersecting: true }]);
    assert.equal(animations.length, 1);
    assert(!observed.has(sample));
    preference.matches = true;
    preference.listeners.change();
    assert.equal(animations[0].cancelled, true);

    const other = new Element();
    other.animate = sample.animate;
    initOverviewMotion([other]);
    observe([{ target: other, isIntersecting: true }]);
    assert.equal(animations.length, 1);
  });
});
