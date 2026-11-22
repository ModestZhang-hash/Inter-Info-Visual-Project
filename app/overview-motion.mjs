export function initOverviewMotion(revealItems) {
  if (typeof matchMedia !== "function") return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const playing = new Set();

  if (typeof IntersectionObserver === "function") {
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (reduced.matches || typeof target.animate !== "function" || target.matches?.(":focus-within")) continue;
        const animation = target.animate([
          { opacity: 0.38, transform: "translateY(12px)" },
          { opacity: 1, transform: "translateY(0)" },
        ], {
          duration: 510,
          delay: Number(target.dataset.revealDelay) || 0,
          easing: "cubic-bezier(.2, .68, .25, 1)",
          fill: "backwards",
        });
        playing.add(animation);
        animation.onfinish = () => playing.delete(animation);
      }
    }, { threshold: 0.15 });
    for (const item of revealItems) observer.observe(item);
  }

  reduced.addEventListener?.("change", () => {
    if (!reduced.matches) return;
    for (const animation of playing) animation.cancel();
    playing.clear();
  });
}
