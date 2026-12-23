/* The ground an answer is about: the event as a small sheet, at the logo's angles, with the
   tiles the answer names standing up in their land colour. It works from the answer's words
   and the run's tiles alone, so it needs nothing extra from the API. */
import { LAYER_OF, colorOf, groupOf } from "./land";
import { getTheme, subscribeToTheme } from "../appearance";

const EX = 410, EY = 145, SX = -430, SY = 225, WIDE = 840, TALL = 370;   // the same sheet as the Overview's
export const WIDTH = 232;
const S = WIDTH / WIDE, HEAD = 24, HEIGHT = Math.ceil(TALL * S + HEAD + 1);
export const TIP = EX * S;   // where the sheet's front corner points down
const PASS_MS = 1000, RISE_MS = 520, TURN_MS = 280;

// How bright each kind of ground rests. Roads and towns show, water nearly disappears.
const REST = { Highway: 0.44, Residential: 0.38, Industrial: 0.38, "Annual Crop": 0.21, Pasture: 0.17, Forest: 0.13, River: 0.06 };
const LAND = new RegExp(Object.keys(LAYER_OF).join("|"), "g");

// The tiles an answer is about, in the order it names them. Null when it gives no figures.
export function groundFor(text, { geojson }) {
  if (!/\d/.test(text)) return null;
  const names = [...new Set(text.match(LAND))], tiles = geojson.features.map((f) => f.properties);
  const hit = tiles.filter((p) => p.status === "affected");
  if (names.length) return hit.filter((p) => names.includes(groupOf(p))).map((p) => ({ p, turn: names.indexOf(groupOf(p)) }));
  if (/cloud/i.test(text)) return tiles.filter((p) => p.status === "cloud_masked").map((p) => ({ p, turn: 0, cloud: true }));
  const all = /\b(sure|certain|uncertain|confiden)/i.test(text) ? hit.filter((p) => p.uncertain) : hit;
  return /km²|tiles?\b/.test(text) ? all.map((p) => ({ p, turn: 0 })) : null;
}

const clamp = (v) => Math.max(0, Math.min(1, v));
const tint = (hex, level) => `rgb(${[1, 3, 5].map((k) => Math.round(parseInt(hex.slice(k, k + 2), 16) * level)).join(" ")})`;

// Sweeps a scan line over the ground until show() says which tiles to raise.
export function mountGround(canvas, { grid: { rows, cols }, geojson }, still) {
  const ctx = canvas.getContext("2d"), dpr = Math.min(3, devicePixelRatio || 1);
  canvas.width = WIDTH * dpr; canvas.height = HEIGHT * dpr;
  canvas.style.width = `${WIDTH}px`; canvas.style.height = `${HEIGHT}px`;
  const began = performance.now();
  let frame = 0, raised = null, shownAt = 0, lastPass = 0;

  const px = (u, v) => (-SX + u * EX + v * SX) * S;
  const py = (u, v) => HEAD + (u * EY + v * SY) * S;
  const shape = (points, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
  };
  const corners = ({ row, col }, h = 0) => {
    const a = 0.07, u0 = (col + a) / cols, u1 = (col + 1 - a) / cols, v0 = (row + a) / rows, v1 = (row + 1 - a) / rows;
    return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [px(u, v), py(u, v) - h]);
  };
  const ground = geojson.features.map((f) => f.properties).sort((a, b) => a.row - b.row || a.col - b.col);

  function draw(t) {
    frame = 0;
    const ink = getTheme() === "light" ? "0 0 0" : "255 255 255";
    // The line finishes the pass it is on after the answer lands
    const pass = still ? 0 : (t - began) / PASS_MS, scanning = !still && (!raised || pass < lastPass), scan = pass % 1;
    let busy = scanning;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    for (const p of ground) {
      const behind = scan - (p.row + 0.5) / rows;     // tiles stay lit for a moment after the line
      const glow = scanning && behind > 0 ? 0.4 * (1 - clamp(behind / 0.35)) : 0;
      shape(corners(p), `rgb(${ink} / ${(REST[p.land_cover] ?? 0.08) + glow})`);
    }
    for (const { p, turn, cloud } of raised ?? []) {
      const up = still ? 1 : 1 - (1 - clamp((t - shownAt - turn * TURN_MS - (p.row / rows) * 320) / RISE_MS)) ** 3;
      if (up < 1) busy = true;
      if (!up) continue;
      const h = up * (cloud ? 13 : 4 + p.hazard_fraction * 13), top = corners(p, h), foot = corners(p);
      ctx.globalAlpha = clamp(up * 1.5);
      if (cloud) shape(top, `rgb(${ink} / .8)`);   // cloud floats, it has no sides
      else {
        const color = colorOf(groupOf(p));
        shape([top[3], top[2], foot[2], foot[3]], tint(color, 0.46));
        shape([top[2], top[1], foot[1], foot[2]], tint(color, 0.3));
        shape(top, color);
      }
      ctx.globalAlpha = 1;
    }
    if (scanning) {
      ctx.strokeStyle = `rgb(${ink})`;
      ctx.beginPath(); ctx.moveTo(px(0, scan), py(0, scan)); ctx.lineTo(px(1, scan), py(1, scan)); ctx.stroke();
    }
    if (busy) wake();
  }
  const wake = () => { frame ||= requestAnimationFrame(draw); };
  const unsubscribe = subscribeToTheme(wake);
  wake();

  return {
    // Back to front, so nearer tiles stand in front of the ones behind
    show(tiles, atOnce) {
      raised = [...tiles].sort((a, b) => a.p.row - b.p.row || a.p.col - b.p.col);
      shownAt = atOnce ? -Infinity : performance.now();
      lastPass = atOnce ? 0 : Math.ceil((shownAt - began) / PASS_MS);
      wake();
    },
    stop() { cancelAnimationFrame(frame); unsubscribe(); },
  };
}
