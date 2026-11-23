const LOADS = ["low", "medium", "high"];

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
    document.documentElement.style.setProperty("--header-offset", offset + "px");
    const start = story.offsetTop - offset;
    const end = story.offsetTop + story.offsetHeight - window.innerHeight;
    return { offset, start, end, span: Math.max(1, end - start) };
  }

  function apply() {
    frame = 0;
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
