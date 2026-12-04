const LOADS = ["low", "medium", "high"];

export function openingProgress(scrollY, start, travel) {
  const span = Number(travel);
  const distance = Number.isFinite(span) && span > 0 ? span : 1;
  const value = (Number(scrollY) - Number(start)) / distance;
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function loadFromProgress(progress) {
  const numeric = Number(progress);
  const clamped = Math.min(0.999999, Math.max(0, Number.isFinite(numeric) ? numeric : 0));
  return LOADS[Math.floor(clamped * LOADS.length)];
}

export const overviewScroll = {
  load: null,
  criteria: null,
  setLoad: null,
  onHighlight: null,
  onCriteria: null,
  alignToLoad: null,
};

function markLabels(load) {
  if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return;
  for (const node of document.querySelectorAll(".overview-progress-labels [data-load]")) {
    node.dataset.current = String(load != null && node.dataset.load === load);
  }
}

export function publishCriteria(criteria) {
  overviewScroll.criteria = criteria;
  overviewScroll.onCriteria?.(criteria);
}

export function publishScrollLoad(load, { apply = true } = {}) {
  if (load == null) {
    overviewScroll.load = null;
    markLabels(null);
    overviewScroll.onHighlight?.(null);
    return;
  }
  const changed = overviewScroll.load !== load;
  if (!changed) {
    if (!apply) overviewScroll.onHighlight?.(load);
    return;
  }
  overviewScroll.load = load;
  markLabels(load);
  overviewScroll.onHighlight?.(load);
  if (apply) overviewScroll.setLoad?.(load);
}

export function initOverviewScroll(story) {
  if (!story || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
  let frame = 0;

  function headerOffset() {
    const header = document.querySelector(".research-header");
    return header?.offsetHeight || 0;
  }

  function range() {
    const offset = headerOffset();
    const headerValue = offset + "px";
    if (headerValue !== headerStep) {
      document.documentElement.style.setProperty("--header-offset", headerValue);
      headerStep = headerValue;
    }
    const start = story.offsetTop - offset;
    const end = story.offsetTop + story.offsetHeight - window.innerHeight;
    return { offset, start, end, span: Math.max(1, end - start) };
  }

  let introStep = -1;
  let mixStep = -1;
  let headerStep = "";

  function writeStep(node, name, step, previous) {
    if (!node || step === previous) return previous;
    node.style.setProperty(name, String(step));
    return step;
  }

  function applyOpening() {
    const opening = document.getElementById("overview-opening");
    if (!opening) return;
    const page = document.querySelector(".research-page");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const jumped = document.documentElement.classList.contains("overview-jumped");
    if (reduce || jumped) {
      introStep = writeStep(opening, "--intro-progress", 0, introStep);
      mixStep = writeStep(page, "--hero-mix", 0, mixStep);
      return;
    }
    const pin = opening.querySelector(".overview-opening-pin");
    const offset = headerOffset();
    const start = opening.offsetTop - offset;
    const travel = Math.max(pin?.offsetHeight || opening.offsetHeight / 2, 1);
    const progress = openingProgress(window.scrollY, start, travel);
    const intro = document.querySelector(".overview-intro");
    const bottom = intro?.getBoundingClientRect().bottom ?? window.innerHeight;
    const hold = Math.min(1, Math.max(0, (bottom - offset) / (window.innerHeight * 0.55)));
    const storyBottom = story.getBoundingClientRect().bottom;
    const storyHold = Math.min(1, Math.max(0, (storyBottom - offset) / (window.innerHeight * 0.55)));
    const mix = progress < 1 ? progress : Math.max(hold, storyHold);
    introStep = writeStep(opening, "--intro-progress", Math.round(progress * 20) / 20, introStep);
    const nextMix = Math.round(mix * 20) / 20;
    if (page && nextMix !== mixStep) {
      page.style.setProperty("--hero-mix", String(nextMix));
      mixStep = nextMix;
      window.dispatchEvent(new CustomEvent("overview-hero-mix", { detail: nextMix }));
    }
  }

  function apply() {
    frame = 0;
    applyOpening();
    const { start, span } = range();
    const progress = (window.scrollY - start) / span;
    const clamped = Math.min(1, Math.max(0, progress));
    overviewScroll.progress = progress;
    story.style.setProperty("--story-progress", String(clamped));
    if (progress > 1.02) return;
    if (progress < 0) {
      const energy = document.getElementById("overview-chart");
      if (energy && energy.getBoundingClientRect().top < window.innerHeight * 0.92) publishScrollLoad(LOADS[0]);
      return;
    }
    publishScrollLoad(loadFromProgress(clamped));
  }

  function requestFrame() {
    if (frame) return;
    frame = window.requestAnimationFrame(apply);
  }

  overviewScroll.alignToLoad = (load) => {
    const index = LOADS.indexOf(load);
    if (index < 0) return;
    const { start, span } = range();
    window.scrollTo({ top: start + span * ((index + 0.5) / LOADS.length), behavior: "auto" });
    requestFrame();
  };

  window.addEventListener("scroll", requestFrame, { passive: true });
  window.addEventListener("resize", requestFrame);
  story.addEventListener("click", (event) => {
    const control = event.target.closest?.("[data-scroll-load]");
    if (!control || !LOADS.includes(control.dataset.scrollLoad)) return;
    publishScrollLoad(control.dataset.scrollLoad);
    overviewScroll.alignToLoad?.(control.dataset.scrollLoad);
  });
  requestFrame();
}
