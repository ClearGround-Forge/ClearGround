/* A 600 x 400 m corner of an example flood, one cell per 10 m Sentinel-2 pixel.
   The water edge is outlined (the "where"); the chosen class is brightest where it
   is under water (the "what"). */
import { COLORS } from "../../theme";

const COLS = 60, ROWS = 40, N = COLS * ROWS;
const BARE = 0, RIVER = 1, ROAD = 2, HOME = 3, FOREST = 4, CROP = 5;
const CLASS = { homes: HOME, roads: ROAD, crops: CROP, forest: FOREST };
export const PATCH_COLS = COLS;

/* ----- the ground (deterministic, built once) ----- */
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
const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
const WATER = rgb(COLORS.water), WHITE = [255, 255, 255];
const HUE = { [HOME]: rgb(COLORS.homes), [ROAD]: rgb(COLORS.roads), [CROP]: rgb(COLORS.crops), [FOREST]: rgb(COLORS.forest) };

const type = new Uint8Array(N), wet = new Uint8Array(N);
const riverX = (r) => 35 + 5 * Math.sin(r * 0.11 + 0.6) + (noise(0.5, r / 6, 3) - 0.5) * 3;
const isStreet = (c, r) =>
  (r === 16 && c >= 10 && c <= 28) || (r === 25 && c >= 9 && c <= 27) || (c === 17 && r >= 13 && r <= 30);
const inVillage = (c, r) => ((c - 19) / 11) ** 2 + ((r - 21) / 9) ** 2 < 1;

for (let r = 0; r < ROWS; r++) {
  const rx = riverX(r);
  for (let c = 0; c < COLS; c++) {
    const i = r * COLS + c, d = c - rx;
    const reach = (d < 0 ? 11 : 6) + (noise(c / 8, r / 8, 1) - 0.5) * 10 + r * 0.08;   // low west bank
    wet[i] = Math.abs(d) < reach ? 1 : 0;

    let t = BARE;
    if (Math.abs(d) < 1.4) t = RIVER;
    else if (Math.abs(r - (31 - c * 0.42)) < 0.55 || isStreet(c, r)) t = ROAD;
    else if (inVillage(c, r)) {
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++)
        for (let dx = -2; dx <= 2; dx++) if (isStreet(c + dx, r + dy)) { near = true; break; }
      if (near && hash(c, r, 7) > 0.3) t = HOME;
    } else if (Math.hypot((c - 51) / 11, (r - 11) / 9) + (noise(c / 5, r / 5, 2) - 0.5) * 0.7 < 1) t = FOREST;
    else if (r >= 28 || c <= 8 || (c >= 42 && r >= 22)) {
      const edge = (c + 2) % 8 === 0 || (r + 1) % 6 === 0;
      if (!edge && hash(Math.floor((c + 2) / 8), Math.floor((r + 1) / 6), 5) > 0.2) t = CROP;
    }
    type[i] = t;
  }
}

// each square's own colour: water for the river and flooded bare ground, its class colour otherwise
const hue = Array.from({ length: N }, (_, i) =>
  type[i] === RIVER || (type[i] === BARE && wet[i]) ? WATER : HUE[type[i]] || WHITE);

// how many squares of each class there are, and how many are under water
export const TALLY = {};
for (const k in CLASS) {
  let all = 0, hit = 0;
  for (let i = 0; i < N; i++) if (type[i] === CLASS[k]) { all++; hit += wet[i]; }
  TALLY[k] = { all, hit };
}

// flood edge, as unit segments between wet and dry cells, grouped by row
const edges = Array.from({ length: ROWS }, () => []);
for (let r = 0; r < ROWS; r++)
  for (let c = 0; c < COLS; c++) {
    if (!wet[r * COLS + c]) continue;
    if (c > 0 && !wet[r * COLS + c - 1]) edges[r].push([c, r, c, r + 1]);
    if (c < COLS - 1 && !wet[r * COLS + c + 1]) edges[r].push([c + 1, r, c + 1, r + 1]);
    if (r > 0 && !wet[(r - 1) * COLS + c]) edges[r].push([c, r, c + 1, r]);
    if (r < ROWS - 1 && !wet[(r + 1) * COLS + c]) edges[r].push([c, r + 1, c + 1, r + 1]);
  }

const target = (i, cls) => {
  const t = type[i];
  if (t === RIVER) return 0.6;
  if (t === BARE) return wet[i] ? 0.2 : 0.09;   // standing water as a faint blue
  if (t === cls) return wet[i] ? 1 : 0.42;
  return 0.18;
};
// how much of its own colour a square shows (0 is white): the chosen class and all water
const tintOf = (i, cls) => (type[i] === cls || hue[i] === WATER ? 1 : 0);

/* ----- drawing ----- */
export function createFloodMap(cvs, { initialKey, onPitch }) {
  const ctx = cvs.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const from = new Float32Array(N), to = new Float32Array(N), cur = new Float32Array(N), wait = new Float32Array(N);
  const tFrom = new Float32Array(N), tTo = new Float32Array(N), tCur = new Float32Array(N);
  let key = initialKey, t0 = 0, dur = 0, shownAt = null, raf = 0;
  const REVEAL_ROW = 14, SWITCH_ROW = 6, FILL_LAG = 520;
  const ease = (p) => 1 - Math.pow(1 - p, 3);
  const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  function retarget(reveal) {
    const still = reduce.matches;
    for (let i = 0; i < N; i++) {
      from[i] = cur[i]; tFrom[i] = tCur[i];
      to[i] = target(i, CLASS[key]); tTo[i] = tintOf(i, CLASS[key]);
      const r = (i / COLS) | 0;
      wait[i] = still ? 0 : r * (reveal ? REVEAL_ROW : SWITCH_ROW) + (reveal && to[i] === 1 ? FILL_LAG : 0);
    }
    t0 = performance.now(); dur = still ? 0 : 300;
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function frame(now) {
    let busy = false;
    for (let i = 0; i < N; i++) {
      const p = dur ? clamp((now - t0 - wait[i]) / dur) : 1;
      if (p < 1) busy = true;
      const e = ease(p);
      cur[i] = from[i] + (to[i] - from[i]) * e;
      tCur[i] = tFrom[i] + (tTo[i] - tFrom[i]) * e;
    }
    paint(now);
    if (shownAt !== null && !reduce.matches && now - shownAt < ROWS * REVEAL_ROW + dur + 200) busy = true;
    raf = busy ? requestAnimationFrame(frame) : 0;
  }

  function paint(now) {
    const w = cvs.width, h = cvs.height, p = w / COLS;
    const s = Math.max(1, Math.round(p * 0.66)), o = Math.round((p - s) / 2);
    ctx.clearRect(0, 0, w, h);
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c, a = cur[i];
        if (a < 0.01) continue;
        const k = tCur[i], hh = hue[i];
        ctx.fillStyle = `rgb(${255 + (hh[0] - 255) * k | 0},${255 + (hh[1] - 255) * k | 0},${255 + (hh[2] - 255) * k | 0})`;
        ctx.globalAlpha = a;
        ctx.fillRect(Math.round(c * p) + o, Math.round(r * p) + o, s, s);
      }

    if (shownAt === null) return;
    const lw = Math.max(1, Math.round(devicePixelRatio || 1));
    const snap = (v) => Math.round(v) + (lw % 2) / 2;
    const since = now - shownAt, still = reduce.matches;
    ctx.strokeStyle = `rgb(${WATER})`; ctx.lineWidth = lw; ctx.lineCap = "square";
    for (let r = 0; r < ROWS; r++) {
      const a = still ? 1 : clamp((since - r * REVEAL_ROW) / 300);
      if (!a || !edges[r].length) continue;
      ctx.globalAlpha = a * 0.9;
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of edges[r]) {
        ctx.moveTo(snap(x1 * p), snap(y1 * p));
        ctx.lineTo(snap(x2 * p), snap(y2 * p));
      }
      ctx.stroke();
    }

    // the pass that reads the ground, once, on first view
    const row = since / REVEAL_ROW;
    if (!still && row < ROWS + 4) {
      ctx.globalAlpha = 0.55 * (1 - row / (ROWS + 4));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, Math.round(Math.min(row, ROWS) * p), w, lw);
    }
    ctx.globalAlpha = 1;
  }

  function resize() {
    const dpr = devicePixelRatio || 1, cw = cvs.clientWidth;
    if (!cw) return;
    cvs.width = Math.round(cw * dpr);
    cvs.height = Math.round(cw * ROWS / COLS * dpr);
    onPitch(cw / COLS);
    paint(performance.now());
  }

  function show() {
    if (shownAt !== null) return;
    shownAt = performance.now();
    retarget(true);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(cvs);
  let io;
  if ("IntersectionObserver" in window) {
    io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); show(); }
    }, { threshold: 0.4 });
    io.observe(cvs);
  } else show();

  return {
    choose(k) {
      if (k === key) return;
      key = k;
      if (shownAt !== null) retarget(false);
    },
    destroy() { ro.disconnect(); io?.disconnect(); cancelAnimationFrame(raf); },
  };
}
