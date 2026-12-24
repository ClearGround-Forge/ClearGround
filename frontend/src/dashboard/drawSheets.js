/* The logo, made of ground: two sheets of land, before below and after above. They rest
   close together, lift apart on a run, and whatever was hit rises off the top sheet in its
   land colour. The more urgent the land type, the higher and brighter it stands. */
import { colorOf, groupOf, LAYER_OF } from "./land";
import { getTheme, subscribeToTheme } from "../appearance";

// The logo's own angles: east runs right and down, south runs left and down
const EX = 410, EY = 145, SX = -430, SY = 225, WIDE = 840, TALL = 370;
const PREVIEW_SIZE = 20, SCAN_MS = 1900;   // the analysis grid is 20 x 20
const SUB = 3;                             // each tile is drawn as 3 x 3, so the ground can bend within it
const LIFT = { high: 34, medium: 10, low: 6, info: 4 };
const GLOW = { high: 1, medium: 0.76, low: 0.62, info: 0.8 };
const HILL = 62;

const greys = (min, range) => Array.from({ length: 33 }, (_, k) => {
  const tone = Math.round(min + k * range / 32);
  return `rgb(${tone} ${tone} ${tone})`;
});
const PALETTES = {
  dark: { grid: "#000", ink: "255 255 255", tiles: greys(0, 235) },
  light: { grid: "#a9afb4", ink: "34 41 46", tiles: greys(188, 62) },
};
const shades = new Map();
function tint(hex, level) {
  const key = hex + Math.round(level * 24);
  if (!shades.has(key)) shades.set(key, `rgb(${[1, 3, 5].map((k) => Math.round(parseInt(hex.slice(k, k + 2), 16) * level)).join(" ")})`);
  return shades.get(key);
}
const clamp = (v) => Math.max(0, Math.min(1, v));
const out = (t) => 1 - (1 - t) ** 3;

// With `single` only the after sheet is drawn, and it doesn't answer the pointer.
// `focus` is the land type to keep lit, or a list of them.
export function mountSheets(stage, canvas, { scene, still, single = false, onTile, onLayout }) {
  const ctx = canvas.getContext("2d");
  let tileRows = scene?.n ?? PREVIEW_SIZE, tileCols = tileRows;
  let rows = scene ? scene.n : tileRows * SUB, cols = rows;
  let heights = scene?.height ?? null, terrain = null, peak = 0;
  // How far the ground reaches above the sheet's back edges, so hills never leave the stage
  function findPeak() {
    peak = 0;
    for (let j = 0; j < rows && heights; j++) for (let i = 0; i < cols; i++) {
      peak = Math.max(peak, heights[j * cols + i] * HILL - (i * EY / cols + j * SY / rows));
    }
  }
  findPeak();
  let W = 0, H = 0, s = 1, dpr = 1, left = 0, frame = 0, last = 0;
  let result = null, hits = [], startedAt = 0, tile = null;
  let props = { apart: false, view: single ? "after" : "both", focus: null, layers: {} };
  const now = { gap: 0, before: single ? 0 : 1, after: 1, groups: {} };
  const plates = {};
  let palette = PALETTES[getTheme()];
  let basemap = null;

  const px = (u, v) => left + (430 + u * EX + v * SX) * s;
  const py = (u, v) => (u * EY + v * SY) * s;
  const heightAt = (i, j) => heights ? heights[Math.max(0, Math.min(rows - 1, j)) * cols + Math.max(0, Math.min(cols - 1, i))] : 0;
  const hill = (i, j) => heightAt(i, j) * HILL * s;

  // One diamond on a sheet whose back corner is at height y
  function cell(c, i, j, y, size = 0.84) {
    const a = (1 - size) / 2, u0 = (i + a) / cols, u1 = (i + 1 - a) / cols, v0 = (j + a) / rows, v1 = (j + 1 - a) / rows;
    c.beginPath();
    c.moveTo(px(u0, v0), y + py(u0, v0));
    c.lineTo(px(u1, v0), y + py(u1, v0));
    c.lineTo(px(u1, v1), y + py(u1, v1));
    c.lineTo(px(u0, v1), y + py(u0, v1));
    c.fill();
  }

  // Lay the basemap over the ground: one piece per cell, tilted to meet its
  // neighbours and lapped under them so steep ground shows no cracks
  function drape(c, pad) {
    const lap = 0.6, { width, height } = basemap;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const du = (heightAt(i + 1, j) - heightAt(i - 1, j)) / 2 * cols, dv = (heightAt(i, j + 1) - heightAt(i, j - 1)) / 2 * rows;
      const flat = heightAt(i, j) - du * (i + 0.5) / cols - dv * (j + 0.5) / rows;
      const u0 = Math.max(0, (i - lap) / cols), u1 = Math.min(1, (i + 1 + lap) / cols);
      const v0 = Math.max(0, (j - lap) / rows), v1 = Math.min(1, (j + 1 + lap) / rows);
      c.save();
      c.transform(EX * s, (EY - HILL * du) * s, SX * s, (SY - HILL * dv) * s, px(0, 0), pad - HILL * flat * s);
      c.drawImage(basemap, u0 * width, v0 * height, (u1 - u0) * width, (v1 - v0) * height, u0, v0, u1 - u0, v1 - v0);
      c.restore();
    }
  }

  // How much the ground climbs from the west. A tile keeps one shade, so its sub tiles share this.
  function slopes() {
    if (scene) return (i, j) => heightAt(i, j) - heightAt(i - 1, j);
    if (!heights) return () => 0;
    const mean = new Float32Array(tileRows * tileCols);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      mean[Math.floor(j / SUB) * tileCols + Math.floor(i / SUB)] += heights[j * cols + i] / SUB ** 2;
    }
    return (i, j) => {
      const at = Math.floor(j / SUB) * tileCols, col = Math.floor(i / SUB);
      return mean[at + col] - mean[at + Math.max(0, col - 1)];
    };
  }

  // The still parts are drawn once per size and moved around as images
  function plate(values) {
    const el = document.createElement("canvas"), pad = HILL * 1.6 * s;
    el.width = W * dpr; el.height = (TALL * s + pad + 4) * dpr;
    const c = el.getContext("2d");
    c.scale(dpr, dpr);
    if (basemap) {
      drape(c, pad);
      c.globalAlpha = 0.24;
    } else {
      c.fillStyle = palette.grid;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) cell(c, i, j, pad - hill(i, j), 1.5);
    }
    const climb = slopes();
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const at = j * cols + i;
        const slope = climb(i, j) * 2.2;
        const tone = (values?.[at] ?? 0.16) * (1 + slope) + Math.max(0, slope) * 0.1;
        c.fillStyle = palette.tiles[Math.round(clamp(tone) * 32)];
        cell(c, i, j, pad - hill(i, j));
      }
    }
    return { el, pad };
  }

  function size() {
    W = stage.clientWidth; H = stage.clientHeight;
    if (!W || !H) return;
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    s = Math.min(W / WIDE, single ? (H - 16) / (TALL + peak + LIFT.high) : (H - 34) / (TALL * 1.74 + peak));
    left = (W - WIDE * s) / 2;
    paintPlates();
    now.gap = gapTarget();
  }

  // Fit the ground to the grid
  function shape() {
    rows = tileRows * SUB; cols = tileCols * SUB;
    heights = terrain?.(rows, cols) ?? null;
    findPeak();
    size();
  }

  function paintPlates() {
    if (!W || !H) return;
    plates.after = plate(scene?.after);
    if (!single) plates.before = scene ? plate(scene.before) : plates.after;
    wake();
  }
  const gapTarget = () => single ? 0 : TALL * s * (props.apart ? 0.74 : 0.3);

  // Where the back corner of each sheet sits
  const middle = () => (H - TALL * s + peak * s) / 2 + 8;
  const topOf = (which) => middle() + (which === "before" ? now.gap / 2 : -now.gap / 2);

  function drawPlate(which) {
    if (now[which] < 0.01) return;
    const { el, pad } = plates[which];
    ctx.globalAlpha = now[which];
    ctx.drawImage(el, 0, topOf(which) - pad, W, el.height / dpr);
    ctx.globalAlpha = 1;
  }

  const face = (x0, y0, x1, y1, h, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 + h); ctx.lineTo(x0, y0 + h);
    ctx.fill();
  };

  function drawHits(sweep) {
    const top = topOf("after"), a = 0.08;
    for (const c of hits) {
      const up = out(clamp((sweep * 1.3 - c.j / rows) / 0.3));
      const strength = up * now.groups[c.group];
      if (strength < 0.01) continue;
      const h = LIFT[c.priority] * s * strength, y = top - hill(c.i, c.j) - h;
      const u0 = (c.i + a) / cols, u1 = (c.i + 1 - a) / cols, v0 = (c.j + a) / rows, v1 = (c.j + 1 - a) / rows;
      ctx.globalAlpha = now.after * clamp(strength * 1.4);
      if (h > 1) {
        face(px(u0, v1), y + py(u0, v1), px(u1, v1), y + py(u1, v1), h, tint(c.color, c.level * 0.42));
        face(px(u1, v1), y + py(u1, v1), px(u1, v0), y + py(u1, v0), h, tint(c.color, c.level * 0.26));
      }
      ctx.fillStyle = tint(c.color, c.level);
      cell(ctx, c.i, c.j, y);
    }
    ctx.globalAlpha = 1;
  }

  function line(points, alpha, dash = []) {
    ctx.strokeStyle = `rgb(${palette.ink} / ${alpha})`;
    ctx.lineWidth = 1;
    ctx.setLineDash(dash);
    ctx.beginPath();
    points.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // The square under the pointer, marked on both sheets and joined between them
  function drawTile() {
    if (!tile) return;
    const at = (which, du, dv) => {
      const u = (tile.col + du) / tileCols, v = (tile.row + dv) / tileRows;
      return [px(u, v), topOf(which) + py(u, v) - hill(Math.round(u * cols), Math.round(v * rows))];
    };
    const steps = [0, 1 / 3, 2 / 3];   // the outline bends with the ground
    const edge = [...steps.map((t) => [t, 0]), ...steps.map((t) => [1, t]), ...steps.map((t) => [1 - t, 1]), ...steps.map((t) => [0, 1 - t]), [0, 0]];
    for (const which of ["before", "after"]) line(edge.map(([a, b]) => at(which, a, b)), now[which]);
    const both = Math.min(now.before, now.after) * 0.5;
    for (const [a, b] of [[0, 1], [1, 0], [1, 1]]) line([at("after", a, b), at("before", a, b)], both, [2, 3]);
  }

  function draw(t) {
    frame = 0;
    const dt = Math.min(50, t - (last || t)); last = t;
    let busy = false;
    const ease = (from, to, rate) => {
      if (still || Math.abs(to - from) < 0.004) return to;
      busy = true;
      return from + (to - from) * (1 - Math.exp((-dt * rate) / 1000));
    };
    now.gap = ease(now.gap, gapTarget(), 4.5);
    now.before = ease(now.before, props.view === "after" ? 0 : 1, 9);
    now.after = ease(now.after, props.view === "before" ? 0 : 1, 9);
    for (const g in now.groups) {
      const on = props.layers[LAYER_OF[g]] !== false;
      now.groups[g] = ease(now.groups[g], !on ? 0 : props.focus && ![].concat(props.focus).includes(g) ? 0.1 : 1, 9);
    }
    const sweep = !result ? 0 : still ? 1 : clamp((t - startedAt) / SCAN_MS);
    if (result && sweep < 1) busy = true;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawPlate("before");
    for (const [u, v] of [[0, 1], [1, 0], [1, 1]]) {   // the corners stay tied together
      const x = px(u, v), y = py(u, v) - hill(u * cols, v * rows);
      line([[x, topOf("after") + y], [x, topOf("before") + y]], 0.22 * Math.min(now.before, now.after), [1, 4]);
    }
    drawPlate("after");
    if (result) drawHits(sweep);
    if (sweep > 0 && sweep < 1) {
      const y = topOf("after") - 2;
      line([[px(0, sweep), y + py(0, sweep)], [px(1, sweep), y + py(1, sweep)]], 0.95);
    }
    drawTile();
    onLayout?.({ x: left, after: topOf("after") + py(0, 1), before: topOf("before") + py(0, 1) });
    if (busy) wake(); else last = 0;
  }
  const wake = () => { if (!frame && W) frame = requestAnimationFrame(draw); };

  function locate(e) {
    const box = canvas.getBoundingClientRect();
    const x = e.clientX - box.left, y = e.clientY - box.top;
    for (const which of ["after", "before"]) {
      if (now[which] < 0.5) continue;
      const dx = (x - left) / s - 430, det = EX * SY - SX * EY;
      // Look from the highest ground down: the first ground met is the one in front
      for (let up = heights ? HILL : 0; up >= 0; up--) {
        const dy = (y - topOf(which)) / s + up;
        const u = (dx * SY - SX * dy) / det, v = (EX * dy - EY * dx) / det;
        if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
        if (heightAt(Math.floor(u * cols), Math.floor(v * rows)) * HILL < up) continue;
        return { col: Math.floor(u * tileCols), row: Math.floor(v * tileRows) };
      }
    }
    return null;
  }
  function point(next) {
    if (next?.col === tile?.col && next?.row === tile?.row) return;
    tile = next;
    onTile(tile && {
      ...tile,
      x: px((tile.col + 0.5) / tileCols, tile.row / tileRows),
      y: topOf(props.view === "before" ? "before" : "after") + py((tile.col + 0.5) / tileCols, tile.row / tileRows)
        - hill(Math.round((tile.col + 0.5) * cols / tileCols), Math.round(tile.row * rows / tileRows)),
    });
    wake();
  }
  const onMove = (e) => point(locate(e));
  const onLeave = () => point(null);
  if (!single) {
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerdown", onMove);
    stage.addEventListener("pointerleave", onLeave);
  }
  const ro = new ResizeObserver(size);
  ro.observe(stage);
  const unsubscribe = subscribeToTheme(() => {
    palette = PALETTES[getTheme()];
    paintPlates();
  });

  return {
    set(next) { props = { ...props, ...next }; wake(); },
    setBasemap(image) { basemap = image; paintPlates(); },
    setTerrain(next) { terrain = next; shape(); },
    // Give every hit cell its tile's land type; without a cell mask the whole tile counts
    show(next) {
      result = next; hits = []; now.groups = {};
      // Between runs the empty grid keeps the size of the last real one
      tileRows = next?.grid.rows ?? tileRows;
      tileCols = next?.grid.cols ?? tileCols;
      if (tile) point(null);
      if (!scene && (rows !== tileRows * SUB || cols !== tileCols * SUB)) shape();
      if (next) {
        const tiles = new Map(next.geojson.features.map(({ properties: p }) => [p.row * tileCols + p.col, p]));
        for (let j = 0; j < rows; j++) {
          for (let i = 0; i < cols; i++) {
            const p = tiles.get(Math.floor(j * tileRows / rows) * tileCols + Math.floor(i * tileCols / cols));
            if (p?.status !== "affected" || (scene?.hit && !scene.hit[j * cols + i])) continue;
            const group = groupOf(p), priority = p.uncertain ? "low" : p.priority;
            now.groups[group] = 1;
            hits.push({ i, j, group, priority, color: colorOf(group), level: GLOW[priority] * (0.82 + (scene?.before[j * cols + i] ?? 0.16) * 0.22) });
          }
        }
        startedAt = performance.now() + 250;
      }
      wake();
    },
    stop() {
      cancelAnimationFrame(frame);
      unsubscribe();
      ro.disconnect();
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerdown", onMove);
      stage.removeEventListener("pointerleave", onLeave);
    },
  };
}
