/* Swaths run along Sentinel-2's ground track. Each pixel is lit at random with a
   probability set by its swath, so edges dissolve into grain. The texture is one
   tile that repeats down the strip, so it can stream forever on the GPU. */

const SWATHS = [ // x at mid-height and half-width as a share of width, strength 0-1
  { x: 0.12, w: 0.075, a: 0.55 },
  { x: 0.29, w: 0.012, a: 0.55 },
  { x: 0.71, w: 0.012, a: 0.55 },
  { x: 0.86, w: 0.060, a: 0.65 },
];
const LEAN = 12 * Math.PI / 180;
const FLOOD = 0.64;                       // flood noise above this is under water
export const TILE = 960;                  // multiple of both noise scales, so it loops

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (i, j) => {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t) => t * t * (3 - 2 * t);
// Value noise that wraps vertically. The lattice is worked out once, because every pixel reads it.
function makeNoise(scale, width) {
  const period = TILE / scale, cols = Math.floor(width / scale) + 2;
  const lattice = Float64Array.from({ length: cols * period }, (_, k) => hash(k % cols, Math.floor(k / cols)));
  const ease = Float64Array.from({ length: scale }, (_, k) => smooth(k / scale));
  return (x, y) => {
    const i = Math.floor(x / scale), j = Math.floor(y / scale), fx = ease[x % scale], fy = ease[y % scale];
    const top = j * cols + i, under = ((j + 1) % period) * cols + i;
    const a = lattice[top], b = lattice[top + 1], c = lattice[under], d = lattice[under + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
const step = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return smooth(t); };

function paintTile(iw, W, cos) {
  const tile = document.createElement("canvas");
  tile.width = iw; tile.height = TILE;
  const tctx = tile.getContext("2d");
  const img = tctx.createImageData(iw, TILE);
  const px = new Uint32Array(img.data.buffer);
  const rand = rng(20260620);
  const bands = SWATHS.map((s) => ({
    c: iw / 2 + (s.x - 0.5) * W * cos,
    hw: Math.max(s.w * W, s.w > 0.03 ? 34 : 7),
    a: s.a,
  }));
  const [n160, n120, n40, n10] = [160, 120, 40, 10].map((scale) => makeNoise(scale, iw));
  // The wobble moves an edge by at most 0.14 of a half-width, so columns past that are always empty
  const columns = Array.from({ length: iw }, (_, x) => x).filter((x) => bands.some((b) => Math.abs(x - b.c) < b.hw * 1.24));
  for (let y = 0; y < TILE; y++) {
    for (const x of columns) {
      const wob = (n160(x, y) - 0.5) * 0.22 + (n10(x, y) - 0.5) * 0.28;
      let p = 0;
      for (const b of bands) {
        const v = b.a * (1 - step(0.45, 1.1, Math.abs(x - b.c) / b.hw + wob * 0.55));
        if (v > p) p = v;
      }
      if (p <= 0.004) continue;
      // flooded patches: calm water sends the radar nothing back, so the grain goes quiet
      const wet = n120(x, y) * 0.75 + n40(x, y) * 0.25;
      const edge = wet - FLOOD + (rand() - 0.5) * 0.03;
      if (edge > 0.025) {                                   // open water: faint, nearly empty
        if (rand() < p * 0.04) px[y * iw + x] = (((30 + rand() * 40) & 255) << 24) | 0xffffff;
        continue;
      }
      if (edge > 0) {                                       // shoreline: a touch denser
        let alpha = p * 34;
        if (rand() < p * 1.1) alpha = 70 + rand() * 140;
        px[y * iw + x] = ((alpha & 255) << 24) | 0xffffff;
        continue;
      }
      let alpha = p * 26;                                   // faint body
      if (rand() < p * p * 0.9) alpha = 50 + rand() * 120;   // grain dot
      px[y * iw + x] = ((alpha & 255) << 24) | 0xffffff;
    }
  }
  tctx.putImageData(img, 0, 0);
  return tile;
}

// Sizes the backdrop to reach into the hero image and clears an oval behind the copy.
export function mountSwaths({ box, layer, canvas, scene, copy, onReady }) {
  const ctx = canvas.getContext("2d");
  let lastW = 0, lastH = 0, alive = true;

  function draw() {
    if (!alive) return;
    const W = box.clientWidth;
    const H = Math.round(scene.getBoundingClientRect().top + scrollY + scene.offsetHeight * 0.7);
    const cr = copy.getBoundingClientRect();
    box.style.setProperty("--ey", Math.round(cr.top + scrollY + cr.height / 2) + "px");
    box.style.setProperty("--rx", Math.round((Math.max(cr.width * 0.5, 180) + 40) * (W < 640 ? 1.3 : 1)) + "px");
    box.style.setProperty("--ry", Math.round(cr.height / 2 + 40) + "px");
    if (W === lastW && H === lastH) return;
    lastW = W; lastH = H;
    box.style.height = H + "px";

    const sin = Math.sin(LEAN), cos = Math.cos(LEAN);
    const iw = Math.ceil(W * cos + H * sin) + 40, ih = Math.ceil(W * sin + H * cos) + 40;
    Object.assign(layer.style, {
      width: iw + "px", height: ih + "px",
      left: (W - iw) / 2 + "px", top: (H - ih) / 2 + "px",
    });
    layer.style.setProperty("--tile", TILE + "px");

    const tile = paintTile(iw, W, cos);
    canvas.width = iw; canvas.height = ih + TILE;
    for (let y = 0; y < canvas.height; y += TILE) ctx.drawImage(tile, 0, y);
    onReady();
  }

  let t;
  const onResize = () => { clearTimeout(t); t = setTimeout(draw, 150); };
  addEventListener("resize", onResize);
  // The headline's font decides how tall the page is, so wait for it instead of painting twice
  const font = document.fonts?.load('300 1em "Lexend Variable"') ?? Promise.resolve();
  font.then(draw, draw);
  return () => { alive = false; clearTimeout(t); removeEventListener("resize", onResize); };
}
