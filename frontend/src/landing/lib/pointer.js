// Cursor effects only where there is a real cursor and motion is welcome.
export const wantsPointerFx = () =>
  matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches;
