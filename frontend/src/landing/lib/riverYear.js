/* One year of one river valley. Every stripe is the same thin slice of ground on one
   satellite pass, five days after the stripe to its left, so the river runs across the
   picture as a thread and a flood is the place where it bursts open.
   The valley is invented; what each stripe says is read back from what is drawn. */
import { COLORS } from "../../theme";
import { getTheme, subscribeToTheme } from "../../appearance";

export const PASSES = 73;                 // 365 days, one pass every 5
const FIRST_DAY = 4;                      // 4 January
const PEAK = 50;                          // the pass that finds the flood, 11 September
const CLOUDY = new Set([1, 4, 5, 9, 14, 20, 27, 38, 49, 57, 62, 66, 67, 71]);   // the storm itself hides the ground

const RIVER = 0.55;                       // where the river crosses the slice, 0 top to 1 bottom
const NORMAL = 0.024;                     // how far it reaches on an ordinary day
const HOMES = [[0.31, 0.425], [0.69, 0.735]];
const FOREST = [[0, 0.09], [0.9, 1]];
const FIELDS = [0.09, 0.15, 0.185, 0.25, 0.31, 0.425, 0.47, 0.52, 0.6, 0.645, 0.69, 0.735, 0.79, 0.83, 0.9];
const ROAD = 0.27;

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
const within = (u, spans) => spans.some(([a, b]) => u >= a && u < b);

// How high the water stands on a pass
const level = (k) => {
  const spring = 0.02 * Math.exp(-(((k - 16) / 5) ** 2));
  const flood = k < PEAK - 1 ? 0 : k < PEAK ? 0.2 : 0.315 * Math.exp(-(((k - PEAK) / 8.5) ** 1.3));
  return NORMAL + spring + flood;
};
// How high the water has to stand to reach a spot. The south bank is steeper.
const height = (u, s) => {
  const d = Math.abs(u - RIVER) * (u < RIVER ? 1 : 1.55);
  return d + (noise(u * 26, 0, 1) - 0.5) * 0.07 * Math.min(1, d / 0.06) + (noise(u * 70, s * 2, 2) - 0.5) * 0.03 * Math.min(1, d / 0.12);
};

/* ----- what each pass says ----- */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dayOf = (k) => new Date(Date.UTC(2025, 0, FIRST_DAY + k * 5));
export const MONTH_STARTS = MONTHS.map((name, m) => [name, (Date.UTC(2025, m, 1) - Date.UTC(2025, 0, 1)) / 864e5 / 365]);

const LEVELS = Array.from({ length: PASSES }, (_, k) => level(k));
const SLICE = Array.from({ length: 400 }, (_, r) => { const u = (r + 0.5) / 400; return [u, height(u, 0.5)]; });

export const YEAR = Array.from({ length: PASSES }, (_, k) => {
  let homes = 0, fields = 0;
  for (const [u, high] of SLICE) {
    if (high >= LEVELS[k]) continue;
    if (within(u, HOMES)) homes++;
    else if (Math.abs(u - RIVER) > 0.075) fields++;
  }
  const says = CLOUDY.has(k) ? "Too cloudy to read." : homes ? "Homes under water." : fields ? "Fields under water." : "Nothing new.";
  const d = dayOf(k);
  return { date: `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`, says, homes: homes > 0 && !CLOUDY.has(k) };
});
export const FLOOD_PASS = PEAK;

/* ----- the picture ----- */
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const WATER = rgb(COLORS.water), ROOF = rgb(COLORS.homes);
const grey = (v) => [v * 255, v * 255, v * 255];
const lightGrey = (v) => {
  const tone = 142 + v * 112;
  return [tone, tone, tone];
};

function cell(k, u, row, s, sub, high, grey) {   // high: height(u, s), the same on every pass
  const speck = hash(row, sub, 3);                       // the same in every stripe: it is the same ground
  if (CLOUDY.has(k)) return grey(0.17 + 0.2 * noise(u * 9 + k * 7, s * 1.5, 4) + 0.12 * noise(u * 34 + k * 7, s * 3, 10) + 0.02 * hash(row, k * 9 + sub, 5));

  const home = within(u, HOMES), roof = home && speck < 0.6;
  if (high < LEVELS[k]) {
    if (roof) return ROOF;
    const river = Math.abs(u - RIVER) < NORMAL + 0.006;  // the river itself is always there, so it stays quiet
    const f = (river ? 0.62 : 0.84) + 0.16 * speck;
    return WATER.map((c) => c * f);
  }
  if (roof) return grey(0.5 + 0.22 * hash(row, sub, 6));
  if (Math.abs(u - ROAD) < 0.005) return grey(0.46);
  if (within(u, FOREST)) return grey(0.07 + 0.08 * speck);

  // fields: each keeps its own calendar, so they lighten and darken through the year
  const field = FIELDS.findLastIndex((edge) => u >= edge);
  const season = 0.5 + 0.5 * Math.cos(((k / PASSES) - hash(field, 0, 7)) * Math.PI * 2);
  const tone = 0.1 + 0.15 * hash(field, 1, 8) + 0.2 * season;
  return grey(tone + 0.06 * (speck - 0.5) + 0.03 * (hash(k, field, 9) - 0.5));
}

const FEED = 520, RUN = 3400;             // one stripe coming down; the whole year going by
const startOf = (k) => RUN * (k / (PASSES - 1));

export function mountRiverYear(canvas, { still, onPass }) {
  const ctx = canvas.getContext("2d");
  const stripes = document.createElement("canvas");
  const lit = new Float32Array(PASSES);   // 0 resting, 1 the stripe being read
  let w = 0, h = 0, subs = 1, rows = 1, at = FLOOD_PASS, held = still;
  let began = still ? -Infinity : null, raf = 0, last = 0;

  function paint() {                      // one pixel per cell, scaled up when drawn
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.width = Math.round(canvas.clientWidth * dpr);
    h = canvas.height = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    const wide = canvas.clientWidth / PASSES;
    subs = Math.max(2, Math.round(wide / 5));
    rows = Math.round(canvas.clientHeight / (wide / subs));
    stripes.width = PASSES * subs; stripes.height = rows;
    const sctx = stripes.getContext("2d"), img = sctx.createImageData(stripes.width, rows);
    const tone = getTheme() === "light" ? lightGrey : grey;
    const px = img.data, wideCells = stripes.width;
    for (let y = 0; y < rows; y++) {
      const u = (y + 0.5) / rows;
      for (let sub = 0; sub < subs; sub++) {
        const s = (sub + 0.5) / subs, high = height(u, s);
        for (let k = 0; k < PASSES; k++) {
          const [r, g, b] = cell(k, u, y, s, sub, high, tone), o = (y * wideCells + k * subs + sub) * 4;
          px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 255;
        }
      }
    }
    sctx.putImageData(img, 0, 0);
    draw(performance.now());
  }

  function draw(now) {
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    const gap = w / PASSES > 12 ? Math.max(1, Math.round(w / 1440)) : 0;
    for (let k = 0; k < PASSES; k++) {
      const q = began === null ? 0 : Math.min(1, Math.max(0, (now - began - startOf(k)) / FEED));
      if (!q) continue;
      const x0 = Math.round((k * w) / PASSES), x1 = Math.round(((k + 1) * w) / PASSES);
      const n = Math.ceil(rows * (1 - (1 - q) ** 3));          // whole rows, like a sensor reading out
      ctx.globalAlpha = (YEAR[k].homes ? 0.82 : 0.7) * (1 - lit[k]) + lit[k];
      ctx.drawImage(stripes, k * subs, 0, subs, n, x0, 0, x1 - x0 - gap, (n * h) / rows);
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    const dt = Math.min(50, now - (last || now)); last = now;
    let moving = began !== null && now - began < RUN + FEED;
    if (began !== null && !held) {                             // the reading follows the newest stripe, then stays on the flood
      const k = Math.min(FLOOD_PASS, Math.max(0, Math.floor(((now - began) / RUN) * (PASSES - 1))));
      if (k !== at) { at = k; onPass(k); }
      if (k === FLOOD_PASS) held = true;
    }
    for (let k = 0; k < PASSES; k++) {
      const to = k === at ? 1 : 0;
      if (lit[k] === to) continue;
      lit[k] = to > lit[k] ? 1 : Math.max(0, lit[k] - dt / 260);
      moving ||= lit[k] !== to;
    }
    draw(now);
    raf = moving ? requestAnimationFrame(tick) : 0;
  }
  const wake = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };

  lit[at] = 1;
  const ro = new ResizeObserver(paint);
  ro.observe(canvas);
  const unsubscribe = subscribeToTheme(paint);
  return {
    play() { if (began === null) { began = performance.now(); wake(); } },
    read(k) { held = true; at = k; wake(); },
    destroy() { ro.disconnect(); cancelAnimationFrame(raf); unsubscribe(); },
  };
}
