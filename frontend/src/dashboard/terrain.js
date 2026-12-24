/* The real shape of the ground under an event, from the open Terrain Tiles on AWS (no key).
   It is only for the look of the sheets: no figure in the dashboard is worked out from it. */
const TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const ZOOM = 11, PX = 256;
const FULL_M = 400;   // land that rises less than this isn't stretched to full height

const across = (lon) => ((lon + 180) / 360) * 2 ** ZOOM * PX;
const down = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** ZOOM * PX;

async function load([west, south, east, north]) {
  const x0 = Math.floor(across(west)), y0 = Math.floor(down(north));
  const w = Math.ceil(across(east)) - x0, h = Math.ceil(down(south)) - y0;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  const jobs = [];
  for (let ty = Math.floor(y0 / PX); ty * PX < y0 + h; ty++) {
    for (let tx = Math.floor(x0 / PX); tx * PX < x0 + w; tx++) {
      jobs.push(fetch(`${TILES}/${ZOOM}/${tx}/${ty}.png`).then(async (response) => {
        if (!response.ok) throw new Error(`Terrain returned HTTP ${response.status}.`);
        // The colours are numbers, so the browser must not correct them
        const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
        c.drawImage(image, tx * PX - x0, ty * PX - y0);
      }));
    }
  }
  await Promise.all(jobs);

  const { data } = c.getImageData(0, 0, w, h), metres = new Float32Array(w * h);
  let low = Infinity, high = -Infinity;
  for (let k = 0; k < metres.length; k++) {
    const m = Math.max(0, data[k * 4] * 256 + data[k * 4 + 1] + data[k * 4 + 2] / 256 - 32768);   // the sea is flat
    metres[k] = m;
    low = Math.min(low, m); high = Math.max(high, m);
  }
  const range = Math.max(FULL_M, high - low);

  // The mean height of every cell, 0 to 1, row by row from the north-west
  return (rows, cols) => {
    const out = new Float32Array(rows * cols);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const xa = Math.floor((i * w) / cols), xb = Math.max(xa + 1, Math.floor(((i + 1) * w) / cols));
      const ya = Math.floor((j * h) / rows), yb = Math.max(ya + 1, Math.floor(((j + 1) * h) / rows));
      let sum = 0;
      for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) sum += metres[y * w + x];
      out[j * cols + i] = (sum / ((xb - xa) * (yb - ya)) - low) / range;
    }
    return out;
  };
}

const cache = new Map();
export function loadTerrain(bbox) {
  const key = bbox.join();
  if (!cache.has(key)) cache.set(key, load(bbox).catch((error) => { cache.delete(key); throw error; }));
  return cache.get(key);
}
