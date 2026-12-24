// Same values as the @theme colours in index.css, for the canvases.
export const COLORS = {
  water: "#5ea8f5",
  homes: "#f4a24a",
  roads: "#ee6e68",
  crops: "#d8cc63",
  forest: "#5dbf8b",
};

export const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Run fn once, the first time el is at least `threshold` visible.
export function onView(el, fn, threshold = 0.35) {
  if (!("IntersectionObserver" in window)) { fn(); return () => {}; }
  const io = new IntersectionObserver((es) => {
    if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
  }, { threshold });
  io.observe(el);
  return () => io.disconnect();
}

// Run fn once, when el is within a screen of the view: time to draw something before it is seen.
// fn may return a cleanup.
export function onNear(el, fn) {
  if (!("IntersectionObserver" in window)) return fn() ?? (() => {});
  let clean;
  const io = new IntersectionObserver((es) => {
    if (es.some((e) => e.isIntersecting)) { io.disconnect(); clean = fn(); }
  }, { rootMargin: "100% 0px" });
  io.observe(el);
  return () => { io.disconnect(); clean?.(); };
}

export const cx = (...c) => c.filter(Boolean).join(" ");
