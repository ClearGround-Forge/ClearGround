/* One small square of ground, read three ways as the satellite pass is worked through:
   0 the raw pass, 1 the water found in it, 2 the homes under that water.
   Each cell is one pixel; changing reading re-scans the square from the top. */
import { COLORS, prefersReducedMotion } from "../../theme";
import { getTheme, subscribeToTheme } from "../../appearance";

const N = 56;           // cells per side
const SCAN_MS = 760;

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

/* ----- the ground, built once ----- */
const DRY = 0, SHORE = 1, WATER = 2;
const ground = new Float32Array(N * N), wet = new Uint8Array(N * N), home = new Int16Array(N * N).fill(-1);
const order = new Float32Array(N * N);      // when each cell flips during a scan, top to bottom

for (let y = 0; y < N; y++) {
  const bend = 25 + 7 * Math.sin(y * 0.09 + 0.4);           // the river's course
  for (let x = 0; x < N; x++) {
    const i = y * N + x, d = Math.abs(x - bend), low = x < bend ? 15 : 7;   // the west bank is lower
    const reach = low + (noise(x / 9, y / 9, 1) - 0.5) * 14 + (noise(x / 3, y / 3, 2) - 0.5) * 3;
    wet[i] = d < reach - 1 ? WATER : d < reach ? SHORE : DRY;
    ground[i] = 0.3 + 0.45 * noise(x / 7, y / 7, 3) + 0.25 * hash(x, y, 4);
    order[i] = (y / N) * 0.8 + hash(x, y, 5) * 0.2;
  }
}

// two little villages of 2 x 2 roofs, one on each bank
let homes = 0;
const hit = [];
for (const [cx, cy, rx, ry] of [[16, 18, 12, 11], [36, 43, 10, 10]]) {
  for (let y = cy - ry; y <= cy + ry; y += 4) {
    for (let x = cx - rx; x <= cx + rx; x += 4) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 > 1 || hash(x, y, 6) < 0.3) continue;
      const hx = x + (hash(x, y, 7) < 0.5 ? 0 : 1), cells = [];
      for (let k = 0; k < 4; k++) cells.push((y + (k >> 1)) * N + hx + (k & 1));
      // nobody builds in the river bed itself
      if (Math.abs(hx - (25 + 7 * Math.sin(y * 0.09 + 0.4))) < 4) continue;
      for (const i of cells) home[i] = homes;
      hit.push(cells.some((i) => wet[i] !== DRY));
      homes++;
    }
  }
}

/* ----- the three readings, as RGBA ----- */
const HOMES = [1, 3, 5].map((k) => parseInt(COLORS.homes.slice(k, k + 2), 16));
const frames = [0, 1, 2].map(() => new Uint8ClampedArray(N * N * 4));
const put = (f, i, rgb, a) => { f.set(rgb, i * 4); f[i * 4 + 3] = a; };
const WHITE = [255, 255, 255];

for (let i = 0; i < N * N; i++) {
  const g = ground[i], roof = home[i] >= 0, speck = hash(i, 0, 8);
  // the raw pass: just light coming back, roofs a little brighter
  put(frames[0], i, WHITE, 30 + g * 120 + (roof ? 70 : 0));

  // the water: calm water sends nothing back, its edge is drawn
  const water = wet[i] === WATER ? (speck < 0.05 ? 40 : 6) : wet[i] === SHORE ? 210 : 22 + g * 90 + (roof ? 50 : 0);
  put(frames[1], i, WHITE, water);

  // the homes: only roofs are named; the ones the water reached in colour
  if (roof) put(frames[2], i, hit[home[i]] ? HOMES : WHITE, hit[home[i]] ? 255 : 120);
  else put(frames[2], i, WHITE, wet[i] === SHORE ? 90 : wet[i] === WATER ? 4 : 10 + g * 26);
}

const lightFrames = frames.map((frame) => {
  const light = new Uint8ClampedArray(frame);
  for (let i = 0; i < light.length; i += 4) {
    if (frame[i] === 255 && frame[i + 1] === 255 && frame[i + 2] === 255) {
      light[i] = light[i + 1] = light[i + 2] = 45;
    }
  }
  return light;
});

export function createPassTile(canvas) {
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(N, N);
  const px = img.data;
  const palette = () => getTheme() === "light" ? lightFrames : frames;
  let step = 0;
  px.set(palette()[step]);
  ctx.putImageData(img, 0, 0);

  let from = new Uint8ClampedArray(px), to = palette()[step], start = 0, raf = 0;

  const tick = (now) => {
    const q = Math.min(1, (now - start) / SCAN_MS);
    for (let i = 0; i < N * N; i++) {
      const src = order[i] < q ? to : from, o = i * 4;
      px[o] = src[o]; px[o + 1] = src[o + 1]; px[o + 2] = src[o + 2]; px[o + 3] = src[o + 3];
    }
    ctx.putImageData(img, 0, 0);
    raf = q < 1 ? requestAnimationFrame(tick) : 0;
  };

  const unsubscribe = subscribeToTheme(() => {
    cancelAnimationFrame(raf);
    to = palette()[step];
    px.set(to);
    ctx.putImageData(img, 0, 0);
  });

  return {
    show(next) {
      if (step === next) return;
      step = next;
      cancelAnimationFrame(raf);
      from = new Uint8ClampedArray(px);      // start from whatever is on screen, mid-scan or not
      to = palette()[step];
      if (prefersReducedMotion()) { px.set(to); ctx.putImageData(img, 0, 0); return; }
      start = performance.now();
      raf = requestAnimationFrame(tick);
    },
    destroy() { cancelAnimationFrame(raf); unsubscribe(); },
  };
}
