/* The end of the page stands on the ground: one road at night, seen from the side, drawn in the
   same square cells as the maps. The scan goes over first and names whatever the flood reached,
   and only then do the trucks leave. They stop at the water's edge. */
import { COLORS } from "../../theme";
import { getTheme, subscribeToTheme } from "../../appearance";

const ROWS = 108, ROAD = 74;          // cells from top to bottom, and the row the road runs on
const DIP = 19, WATER = ROAD + 4;    // how far the road drops into the low ground, and the water's top
const SCAN_MS = 2400, WAIT_MS = 350, DRIVE_MS = 3600;
const TRUCK = 31, SPACING = 39;      // one truck's length, and the distance between two

const hash = (i, j, s) => {
  let x = (i * 374761393 + j * 668265263 + s * 1442695041) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => t * t * (3 - 2 * t);
const noise = (x, s) => { const i = Math.floor(x), t = smooth(x - i); return hash(i, 0, s) * (1 - t) + hash(i + 1, 0, s) * t; };
const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
const INK = Object.fromEntries(Object.entries(COLORS).map(([name, hex]) => [name, rgb(hex)]));
const WHITE = [255, 255, 255];

// The whole roadside for a width in cells, as it looks before the scan and after it
function build(cols) {
  const before = new Uint8ClampedArray(cols * ROWS * 4), after = new Uint8ClampedArray(cols * ROWS * 4);
  for (let i = 3; i < before.length; i += 4) before[i] = after[i] = 255;
  const set = (buf, x, y, ink, level) => {
    if (x < 0 || x >= cols || y < 0 || y >= ROWS) return;
    const o = (y * cols + x) * 4;
    for (let k = 0; k < 3; k++) buf[o + k] = ink[k] * level;
  };
  // Grey until it is scanned; then in its land colour if the water reached it
  const put = (x, y, level, ink) => {
    set(before, x, y, WHITE, level * 0.62);
    set(after, x, y, ink || WHITE, ink ? Math.min(1, level * 2.6) : level);
  };

  // The road runs level, then down into low ground that carries on past the edge of the page
  const from = Math.round(cols * 0.5), bank = Math.min(90, cols * 0.2);
  const ground = (x) => ROAD + Math.round(DIP * smooth(clamp((x - from) / bank)));
  const wet = (x) => ground(x) > WATER;
  let shore = from;
  while (!wet(shore)) shore++;

  // Hills far behind, in sensor grain
  for (const [seed, high, wide, level] of [[11, 66, 118, 0.24], [12, 38, 67, 0.4]]) {
    for (let x = 0; x < cols; x++) {
      const top = ROAD - high * (0.25 + 0.75 * noise(x / wide, seed)) * (0.55 + 0.45 * Math.abs(x / cols - 0.45) * 2) - noise(x / 9, seed + 4) * 5;
      for (let y = Math.round(top); y < ground(x); y++) {
        const lit = clamp(1 - (y - top) / (high * 0.8));
        if (hash(x, y, seed) < 0.08 + lit * 0.34) put(x, y, level * (0.45 + lit * 0.55));
      }
    }
  }

  const tree = (x, tall) => {
    const foot = ground(x), ink = wet(x) && INK.forest;
    for (let y = 1; y <= 3; y++) put(x, foot - y, 0.3, ink);
    for (let y = 0; y < tall; y++) {
      const half = Math.max(0, Math.round((1 - y / tall) * tall * 0.3 + 0.6 - (y % 5) * 0.45));
      for (let i = -half; i <= half; i++) put(x + i, foot - 4 - y, 0.26 + 0.13 * hash(x + i, y, 21), ink);
    }
  };
  const house = (x, wide, tall) => {
    const mid = x + (wide >> 1), foot = ground(mid), ink = wet(mid) && INK.homes, half = (wide >> 1) + 2;
    for (let y = 1; y <= tall; y++) for (let i = 0; i < wide; i++) {
      const pane = tall - y > 1 && tall - y < 6 && i > 1 && i < wide - 2 && (i - 2) % 6 < 3;
      put(x + i, foot - y, pane ? 0.04 : 0.27, ink);
    }
    for (let y = 0; y * 1.7 <= half; y++) for (let i = -Math.round(half - y * 1.7); i <= half - y * 1.7; i++) put(mid + i, foot - tall - 1 - y, 0.4, ink);
  };
  const field = (a, b) => {
    for (let x = a; x < b; x += 3) {
      const tall = 4 + Math.round(hash(x, 1, 31) * 4);
      for (let y = 1; y <= tall; y++) put(x, ground(x) - y, 0.34, wet(x) && INK.crops);
      put(x + 1, ground(x) - tall + 1, 0.34, wet(x) && INK.crops);
    }
  };
  const wood = (a, b, seed) => { for (let x = a; x < b; x += 8 + Math.round(hash(x, 2, seed) * 8)) tree(x, 17 + Math.round(hash(x, 3, seed) * 16)); };
  const street = (a, b, seed) => {
    for (let x = a; x < b;) {
      const wide = 15 + 6 * Math.floor(hash(x, 4, seed) * 2.4);
      house(x, wide, 11 + Math.round(hash(x, 5, seed) * 8));
      x += wide + 6 + Math.round(hash(x, 6, seed) * 8);
    }
  };

  const at = (share) => Math.round(cols * share);
  wood(at(0.02), at(0.14), 41);
  field(at(0.17), at(0.34));
  street(at(0.37), at(0.46), 52);
  // In the low ground: a field at the water's edge, the town, then trees out to the edge of the page
  const deep = from + Math.round(bank * 0.72);
  field(shore + 2, deep - 4);
  street(deep, at(0.88) - 14, 51);
  wood(at(0.88) + 12, cols + 8, 42);

  // The road itself, then loose earth thinning out under it
  for (let x = 0; x < cols; x++) {
    const y0 = ground(x);
    for (const y of [y0, y0 + 1]) put(x, y, y > y0 ? 0.3 : 0.62, wet(x) && INK.roads);
    for (let y = y0 + 2; y < ROWS; y++) if (hash(x, y, 61) < 0.34 * (1 - (y - y0) / (ROWS - ROAD)) ** 2) put(x, y, 0.3);
    for (let y = WATER; y < y0; y++) {                       // the water lies over whatever stands in it
      const o = (y * cols + x) * 4, top = y === WATER;
      for (let k = 0; k < 3; k++) {
        before[o + k] = top ? 110 : before[o + k] * 0.5 + 14;
        after[o + k] = top ? INK.water[k] : after[o + k] * 0.62 + INK.water[k] * 0.24;
      }
    }
  }
  return { before, after, shore };
}

// One relief truck facing right, its front bumper at column `front`
function drawTruck(put, front, lights) {
  const left = front - TRUCK + 1;
  const box = (a, b, low, high, level) => {
    for (let x = a; x <= b; x++) for (let y = low; y <= high; y++) put(left + x, ROAD - y, level);
  };
  box(-1, 21, 1, 20, 0);                    // keeps the ground behind from showing through
  box(22, 29, 1, 16, 0);
  box(30, 31, 1, 11, 0);
  box(0, 20, 5, 19, 0.88);                  // the box, its roof catching the light
  box(0, 20, 19, 19, 1);
  box(0, 20, 5, 5, 0.6);
  box(23, 30, 5, 10, 0.78);                 // the cab
  box(23, 28, 11, 15, 0.78);
  box(26, 28, 10, 14, 0.14);
  box(29, 29, 10, 12, 0.14);
  box(0, 30, 4, 4, 0.3);
  for (const wheel of [3, 9, 23]) {
    box(wheel, wheel + 4, 2, 4, 0.42);
    box(wheel + 1, wheel + 3, 1, 5, 0.42);
    box(wheel + 2, wheel + 2, 3, 3, 0);
  }
  if (lights) box(29, 30, 6, 7, 1);
}

export function mountRoadside(canvas, { still }) {
  const ctx = canvas.getContext("2d");
  let cols = 0, trucks = 3, scene, img, frame = 0, startedAt = still ? -Infinity : Infinity;

  function draw(now) {
    frame = 0;
    const t = now - startedAt, scan = still ? 2 : clamp(t / SCAN_MS) * 1.04;
    const go = still ? 1 : clamp((t - SCAN_MS - WAIT_MS) / DRIVE_MS), lights = still || t > SCAN_MS;
    const edge = scan * cols, px = img.data;
    px.set(scene.before);
    for (let y = 0; y < ROWS; y++) {
      const upTo = Math.max(0, Math.min(cols, Math.round(edge - hash(y, 0, 71) * 6)));
      px.set(scene.after.subarray(y * cols * 4, (y * cols + upTo) * 4), y * cols * 4);
    }
    const put = (x, y, level) => {
      if (x < 0 || x >= cols) return;
      const o = (y * cols + x) * 4;
      px[o] = px[o + 1] = px[o + 2] = level * 255;
    };
    const add = (x, y, level) => {
      if (x < 0 || x >= cols) return;
      const o = (y * cols + x) * 4;
      for (let k = 0; k < 3; k++) px[o + k] += level * 255;
    };

    const parked = Math.round(cols * 0.02) + trucks * SPACING, stop = scene.shore - 9;
    const front = Math.round(parked + (stop - parked) * (go < 0.5 ? 2 * go * go : 1 - (2 - 2 * go) ** 2 / 2));
    for (let k = trucks - 1; k >= 0; k--) drawTruck(put, front - k * SPACING, lights);
    if (lights) for (let x = 1; x < 56; x++) {
      const spread = 1 + x * 0.12;
      for (let y = Math.ceil(-spread * 0.6); y <= spread; y++) if (y < 6) add(front + x, ROAD - 6 + y, 0.4 * (1 - x / 56) ** 1.6);
    }
    if (!still && t > 0 && t < SCAN_MS) {
      const x = Math.floor(edge);
      for (let y = 0; y < ROAD + DIP; y++) add(x, y, y / (ROAD + DIP) * 0.9);
    }
    if (getTheme() === "light") {
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i], g = px[i + 1], b = px[i + 2];
        if (r === g && g === b) {
          px[i] = px[i + 1] = px[i + 2] = 255 - r * 0.8;
        } else {
          px[i] = r * 0.85 + 38;
          px[i + 1] = g * 0.85 + 38;
          px[i + 2] = b * 0.85 + 38;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    if (!still && t >= 0 && go < 1) wake();
  }
  const wake = () => { frame ||= requestAnimationFrame(draw); };

  function size() {
    const width = canvas.parentElement.clientWidth, cell = width < 640 ? 2 : width < 1700 ? 3 : 4;
    const next = Math.ceil(width / cell);
    canvas.style.width = `${next * cell}px`;
    canvas.style.height = `${ROWS * cell}px`;
    if (next === cols) return;
    cols = next;
    trucks = cols < 300 ? 2 : 3;
    canvas.width = cols; canvas.height = ROWS;
    img = ctx.createImageData(cols, ROWS);
    scene = build(cols);
    draw(performance.now());
  }
  const ro = new ResizeObserver(size);
  ro.observe(canvas.parentElement);
  size();
  const unsubscribe = subscribeToTheme(wake);

  return {
    play() { if (startedAt === Infinity) { startedAt = performance.now(); wake(); } },
    destroy() { cancelAnimationFrame(frame); ro.disconnect(); unsubscribe(); },
  };
}
