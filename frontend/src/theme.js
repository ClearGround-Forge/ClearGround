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

export const cx = (...c) => c.filter(Boolean).join(" ");
