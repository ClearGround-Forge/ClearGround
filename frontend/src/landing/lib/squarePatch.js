/* The patch: 11 x 11 Sentinel-2 pixels, 10 m each, with the house in the middle.
   floodTo() lets the water rise or fall over the cells. */
import { COLORS } from "../../theme";

const N = 11, C = 5;
export const FLOOD = 2.7;  // after the flood, everything within this reach is under water

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const riverX = (y) => 9 + Math.round(Math.sin(y * 0.55 + 0.4) * 0.7);
const HOUSES = new Set(["5,5", "3,4", "4,6", "6,3", "2,7", "6,7"]);
const cells = [];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const rx = riverX(y), j = rnd();
  let v, kind = "land";
  if (x >= rx) { kind = "river"; v = 0.1; }
  else if (HOUSES.has(x + "," + y)) { kind = "home"; v = 0.7 + j * 0.12; }
  else if (y === 9) { kind = "road"; v = 0.5 + j * 0.05; }
  else if (x <= 2 && y <= 3) { v = 0.13 + j * 0.06; }            // trees
  else if (x <= 1) { v = (y % 2 ? 0.36 : 0.44) + j * 0.04; }     // field rows
  else v = 0.24 + j * 0.08;                                      // grass
  // how far the water must rise to reach this cell (lower = floods sooner)
  const reach = (rx - x) + rnd() * 1.2 - 2.2 * Math.exp(-((x - 5.5) ** 2 + (y - 5.5) ** 2) / 7);
  cells.push({ x, y, v, kind, reach });
}

export function createSquarePatch(cv, { still, initial, onCell }) {
  const cx = cv.getContext("2d");
  let size = 0, flood = initial, raf = 0;

  function draw() {
    const w = cv.clientWidth; if (!w) return;
    const d = Math.min(2, devicePixelRatio || 1);
    if (size !== w) { size = w; cv.width = cv.height = Math.round(w * d); onCell(w / N); }
    cx.setTransform(d, 0, 0, d, 0, 0);
    cx.clearRect(0, 0, w, w);
    const cs = w / N, gap = 1;
    for (const c of cells) {
      const g = Math.round(c.v * 255);
      const a = c.kind === "river" ? 1 : Math.max(0, Math.min(1, (flood - c.reach) * 1.6)) * 0.72;
      cx.globalAlpha = 1;
      cx.fillStyle = `rgb(${g},${g},${g})`;
      cx.fillRect(c.x * cs, c.y * cs, cs - gap, cs - gap);
      if (a > 0) {
        cx.globalAlpha = c.kind === "river" ? 0.85 : a;
        cx.fillStyle = COLORS.water;
        cx.fillRect(c.x * cs, c.y * cs, cs - gap, cs - gap);
      }
    }
    // the square we follow
    cx.globalAlpha = 1;
    cx.strokeStyle = "#fff"; cx.lineWidth = 1.5;
    const o = C * cs - 4, L = cs + 3, t = Math.max(5, cs * 0.28);
    cx.beginPath();
    for (const [px, py, sx, sy] of [[o, o, 1, 1], [o + L, o, -1, 1], [o, o + L, 1, -1], [o + L, o + L, -1, -1]]) {
      cx.moveTo(px + sx * t, py); cx.lineTo(px, py); cx.lineTo(px, py + sy * t);
    }
    cx.stroke();
  }

  const ro = new ResizeObserver(() => draw());
  ro.observe(cv);

  return {
    floodTo(target) {
      cancelAnimationFrame(raf);
      if (still) { flood = target; draw(); return; }
      const from = flood, t0 = performance.now(), dur = 1100;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        flood = from + (target - from) * e; draw();
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    },
    destroy() { ro.disconnect(); cancelAnimationFrame(raf); },
  };
}
