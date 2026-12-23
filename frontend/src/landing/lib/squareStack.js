/* One square of ground, 640 m across, as four sheets hung one under the other: the photo
   before, the photo after, the water found in it, and the answer. It starts as a single
   closed square and opens downward. Each cell is one 10 m pixel. */
import { COLORS } from "../../theme";
import { getTheme, subscribeToTheme } from "../../appearance";

const N = 64;
export const SHEETS = 4;
// The same angles as the logo and the dashboard's sheets: east runs right and down, south left and down
const EX = 410, EY = 145, SX = -430, SY = 225, WIDE = 840, TALL = 370;
const LIFT = 26;                       // how far the answer stands off its sheet
const SCAN = [0, 0, 900, 1500];        // when each sheet starts being read, after the opening begins
const SCAN_MS = 1100, OPEN_MS = 1500;

const hash = (i, j, s) => {
  let x = (i * 374761393 + j * 668265263 + s * 1442695041) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};
const sm = (t) => t * t * (3 - 2 * t);
const noise = (x, y, s) => {
  const i = Math.floor(x), j = Math.floor(y), fx = sm(x - i), fy = sm(y - j);
  const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};
const clamp = (v) => Math.max(0, Math.min(1, v));

/* ----- the ground: a village on a street grid, fields around it, water from the south ----- */
const before = new Float32Array(N * N), after = new Float32Array(N * N);
const wet = new Uint8Array(N * N), roof = new Uint8Array(N * N);
let flooded = 0;
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const at = y * N + x, g = hash(x, y, 1);
    const u = x * 0.97 + y * 0.24, v = y * 0.97 - x * 0.24;              // the streets sit a little off north
    const su = ((u % 11) + 11) % 11, sv = ((v % 8) + 8) % 8;
    const town = Math.hypot((x - 35) / 30, (y - 35) / 27) + (noise(x / 8, y / 8, 2) - 0.5) * 0.5 < 0.95;
    const main = Math.abs(v - 25 - Math.sin(x / 13) * 1.5) < 1.1;
    const lot = hash(Math.floor(u / 11) * 7 + Math.floor((su - 1) / 2.6), Math.floor(v / 8) * 5 + (sv > 4.4 ? 1 : 0), 3);

    let light;
    if (main) light = 0.78;
    else if (town && (su < 1 || sv < 1)) light = 0.52;
    else if (town && lot > 0.24 && (su - 1) % 2.6 < 1.75 && (sv - 1) % 3.6 < 2.1) { light = 0.66 + lot * 0.34; roof[at] = 1; }
    else if (town) light = 0.15 + noise(x / 2.5, y / 2.5, 4) * 0.16;
    else {
      const strip = Math.floor((x * 0.9 - y * 0.42) / 7), row = Math.floor((y * 0.9 + x * 0.42) / 17);
      light = noise(x / 6, y / 6, 5) > 0.68 ? 0.1 + g * 0.08 : 0.2 + hash(strip, row, 6) * 0.24;
    }
    before[at] = light + (g - 0.5) * 0.06;

    const low = (y - 37) / 26 - (x - 32) / 110 + (noise(x / 13, y / 13, 7) - 0.5) * 1.25 + (noise(x / 4, y / 4, 8) - 0.5) * 0.24;
    wet[at] = low > 0 ? 1 : 0;
    flooded += wet[at];
    after[at] = wet[at] ? 0.075 + (roof[at] ? 0.13 : 0) + g * 0.03 : before[at];
  }
}
export const FLOODED_PCT = Math.round((flooded / (N * N)) * 100);

const tint = (hex, level) => `rgb(${[1, 3, 5].map((k) => Math.round(parseInt(hex.slice(k, k + 2), 16) * level)).join(" ")})`;

// `onLayout` gets the height of each sheet's right corner, for the words beside it
export function mountSquareStack(canvas, { still, onLayout }) {
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, s = 1, dpr = 1, frame = 0, last = 0;
  let openedAt = still ? -Infinity : 0, focus = null, art = null;
  let light = getTheme() === "light";
  const shown = Array(SHEETS).fill(1);     // how lit each sheet is
  const grey = (v) => {
    const g = Math.round(light ? 158 + clamp(v) * 88 : clamp(v) * 240);
    return `rgb(${g} ${g} ${g})`;
  };
  const ink = (alpha) => `rgb(${light ? "25 30 34" : "255 255 255"} / ${alpha})`;

  const px = (u, v) => (430 + u * EX + v * SX) * s;
  const py = (u, v) => (u * EY + v * SY) * s;
  const step = () => (H - (TALL + LIFT) * s - 4) / (SHEETS - 1);
  const topOf = (k, open) => 2 + step() * k * open + (LIFT * s) * (k === SHEETS - 1 ? open : 0);

  function quad(c, i, j, y, size) {
    const a = (1 - size) / 2, u0 = (i + a) / N, u1 = (i + 1 - a) / N, v0 = (j + a) / N, v1 = (j + 1 - a) / N;
    c.beginPath();
    c.moveTo(px(u0, v0), y + py(u0, v0)); c.lineTo(px(u1, v0), y + py(u1, v0));
    c.lineTo(px(u1, v1), y + py(u1, v1)); c.lineTo(px(u0, v1), y + py(u0, v1));
    c.fill();
  }

  // Each picture is drawn once per size, then moved around whole
  function plate(paint) {
    const el = document.createElement("canvas"), pad = LIFT * s;
    el.width = W * dpr; el.height = Math.ceil((TALL * s + pad + 2) * dpr);
    const c = el.getContext("2d");
    c.scale(dpr, dpr);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) paint(c, i, j, j * N + i, pad);
    return el;
  }
  function size() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    s = W / WIDE;
    const photo = (values, level = 1) => plate((c, i, j, at, pad) => { c.fillStyle = grey(values[at] * level); quad(c, i, j, pad, 1.12); });
    const dim = photo(before, 0.3);
    art = [
      { base: photo(before) },
      { base: photo(after) },
      { base: dim, found: plate((c, i, j, at, pad) => {
        if (!wet[at]) return;
        c.fillStyle = tint(COLORS.water, 0.86 + hash(i, j, 9) * 0.14);
        quad(c, i, j, pad, 1.12);
      }) },
      { base: dim, found: plate((c, i, j, at, pad) => {
        if (!wet[at]) return;
        const level = roof[at] ? 1 : 0.66 + hash(i, j, 9) * 0.08, h = pad * 0.9, y = pad - h;
        const wall = (u0, v0, u1, v1, fill) => {
          c.fillStyle = fill;
          c.beginPath();
          c.moveTo(px(u0, v0), y + py(u0, v0)); c.lineTo(px(u1, v1), y + py(u1, v1));
          c.lineTo(px(u1, v1), y + py(u1, v1) + h); c.lineTo(px(u0, v0), y + py(u0, v0) + h);
          c.fill();
        };
        if (!wet[at + N] || j === N - 1) wall(i / N, (j + 1) / N, (i + 1) / N, (j + 1) / N, tint(COLORS.homes, 0.4));
        if (!wet[at + 1] || i === N - 1) wall((i + 1) / N, (j + 1) / N, (i + 1) / N, j / N, tint(COLORS.homes, 0.24));
        c.fillStyle = tint(COLORS.homes, level);
        quad(c, i, j, y, 1.12);
      }) },
    ];
    onLayout?.(Array.from({ length: SHEETS }, (_, k) => topOf(k, 1) + py(1, 0)));
    wake();
  }

  const corners = (y) => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => [px(u, v), y + py(u, v)]);
  function trace(points) {
    ctx.beginPath();
    points.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }

  function drawSheet(k, y, since) {
    const { base, found } = art[k], pad = LIFT * s, h = base.height / dpr, lit = shown[k];
    // A sheet hides what's under it, unless it has stepped aside for the one being read
    ctx.globalAlpha = focus !== null && k < focus ? clamp((lit - 0.1) / 0.9) : 1;
    ctx.fillStyle = light ? "#eef0f1" : "#000";
    trace(corners(y)); ctx.fill();
    ctx.globalAlpha = lit;
    ctx.drawImage(base, 0, y - pad, W, h);
    const sweep = found ? clamp((since - SCAN[k]) / SCAN_MS) : 0;
    if (sweep > 0) {
      ctx.save();
      if (sweep < 1) {
        trace([[px(0, 0), y - pad], [px(1, 0), y - pad + py(1, 0)], [px(1, sweep), y + py(1, sweep)], [px(0, sweep), y + py(0, sweep)]]);
        ctx.clip();
      }
      ctx.drawImage(found, 0, y - pad, W, h);
      ctx.restore();
    }
    ctx.lineWidth = 1;
    if (k < SHEETS - 1) {                  // a lit front edge keeps each sheet apart from the next
      ctx.strokeStyle = ink(0.4);
      ctx.beginPath();
      for (const [u, v] of [[0, 1], [1, 1], [1, 0]]) ctx.lineTo(px(u, v), y + py(u, v));
      ctx.stroke();
    }
    if (sweep > 0 && sweep < 1) {
      ctx.strokeStyle = ink(1);
      ctx.beginPath(); ctx.moveTo(px(0, sweep), y + py(0, sweep)); ctx.lineTo(px(1, sweep), y + py(1, sweep)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function draw(t) {
    frame = 0;
    const dt = Math.min(50, t - (last || t)); last = t;
    let busy = false;
    const since = still ? Infinity : openedAt ? t - openedAt : 0;
    const open = 1 - (1 - clamp(since / OPEN_MS)) ** 4;
    if (openedAt && since < SCAN[SHEETS - 1] + SCAN_MS) busy = true;
    for (let k = 0; k < SHEETS; k++) {
      const to = focus === null || k === focus ? 1 : k < focus ? 0.1 : 0.35;
      if (still || Math.abs(to - shown[k]) < 0.005) shown[k] = to;
      else { shown[k] += (to - shown[k]) * (1 - Math.exp(-dt / 90)); busy = true; }
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (let k = SHEETS - 1; k >= 0; k--) {
      const y = topOf(k, open);
      drawSheet(k, y, since);
      if (!k) continue;
      // The corners stay tied together: it's the same square all the way down
      ctx.strokeStyle = ink(0.4 * open);
      ctx.setLineDash([1, 4]);
      ctx.beginPath();
      for (const [u, v] of [[0.001, 0.999], [0.999, 0.001], [1, 1]]) {
        ctx.moveTo(px(u, v), y + py(u, v)); ctx.lineTo(px(u, v), topOf(k - 1, open) + py(u, v));
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (busy) wake(); else last = 0;
  }
  const wake = () => { if (!frame && art) frame = requestAnimationFrame(draw); };

  const ro = new ResizeObserver(size);
  ro.observe(canvas);
  const unsubscribe = subscribeToTheme(() => {
    light = getTheme() === "light";
    size();
  });
  return {
    open() { if (!openedAt) { openedAt = performance.now(); wake(); } },
    focus(k) { focus = k; wake(); },
    destroy() { ro.disconnect(); cancelAnimationFrame(frame); unsubscribe(); },
  };
}
