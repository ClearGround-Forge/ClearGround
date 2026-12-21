/* Demo data: a sketch of each real place (its coast, lake, main roads and towns, traced by eye)
   with an invented hazard on it. The tiles are measured from the same landscape the sheets
   draw, so the picture, the map and the numbers always agree. */
import { presets } from "./presets.json";

const TILES = 20, CELLS = 5, N = TILES * CELLS;   // 20 x 20 tiles, 5 x 5 drawn cells in each
const EAST = 16.4, SOUTH = 1;                     // where the grid sits in the landscape, in tiles
const TILE_KM2 = 0.4096;

const CLASSES = ["Residential", "Industrial", "Highway", "Annual Crop", "Pasture", "Forest", "River"];
const [HOME, PLANT, ROAD, CROP, GRASS, FOREST, WATER] = CLASSES.keys();
// Thin or small things decide a tile's class before the fields around them do
const WEIGHT = [1.7, 2.4, 4, 1, 1, 1.1, 1.3];
const PRIORITY = {
  flood: ["high", "high", "high", "medium", "low", "low", "info"],
  wildfire: ["high", "high", "high", "medium", "medium", "medium", "info"],
};
const ORDER = ["high", "medium", "low", "info"];

/* ----- noise ----- */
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
const fbm = (x, y, s) =>
  noise(x, y, s) * 0.5 + noise(x * 2.1, y * 2.1, s + 1) * 0.27 + noise(x * 4.3, y * 4.3, s + 2) * 0.15 + noise(x * 9, y * 9, s + 3) * 0.08;
const inside = (x, y, [cx, cy, r], s) => Math.hypot(x - cx, y - cy) + (noise(x * 1.6, y * 1.6, s) - 0.5) * 1.3 < r;

/* ----- shapes, as [column, row] points on the 20 x 20 grid ----- */
const onGrid = (points) => points.map(([c, r, ...rest]) => [c + EAST, r + SOUTH, ...rest]);
const nearLine = (x, y, points, d) => points.some(([bx, by], k) => {
  if (!k) return false;
  const [ax, ay] = points[k - 1], dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy) < d;
});
const within = (x, y, points) => points.reduce((is, [ax, ay], k) => {
  const [bx, by] = points[(k || points.length) - 1];
  return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !is : is;
}, false);
const along = (x, points) => {
  const k = Math.max(1, Math.min(points.length - 1, points.findIndex(([px]) => px > x)));
  const [ax, ay] = points[k - 1], [bx, by] = points[k];
  return ay + ((by - ay) * (x - ax)) / (bx - ax);
};

const KARLA = onGrid([[5.8, -2], [5.8, 0], [6, 2.7], [9.2, 4.1], [9.5, 4.7], [7.9, 7.6], [10.8, 11.4], [13.6, 9], [14.8, 7.3], [17.1, 6.5], [17.8, 2.6], [15.6, 1.5], [15.3, -2]]);
const THESSALY_ROADS = [
  [[21, 7], [17.3, 6.8], [13, 9.8], [10.8, 11.7], [7.7, 15.4], [5.2, 17.4], [2.1, 16.3], [0.7, 15.1]],
  [[3.9, 2.1], [5.3, 4.9], [10.4, 11.4]],
  [[-1, 7], [-0.6, 8.6], [0, 12.3], [0.7, 16.6], [2.1, 21]],
  [[0, 8.3], [3.2, 6.8]],
].map(onGrid);
const THESSALY_TOWNS = onGrid([[0.6, 8.5, 1.7], [1, 15, 1.4]]);   // Stefanovikio, Rizomylos
const PALISADES_SHORE = onGrid([[-1, 14.1], [2.5, 14.05], [3.1, 14.4], [4, 14.05], [5.9, 13.9], [7.4, 14.25], [9.2, 14.1], [10.5, 14.7], [12.3, 15.7], [14.1, 16.8], [15.7, 18.1], [17.2, 20], [21, 25]]);
const TOPANGA_ROAD = onGrid([[1.3, -1], [1.2, 1.5], [0, 4], [1.9, 6.5], [2.9, 9], [3.3, 13.9]]);
const SPOTS = onGrid([[3.6, 6.9, 0.9], [15.2, 13.6, 0.9]]);

/* ----- the two places: land class, hazard and cloud at any point ----- */
const PLACES = {
  // Lake Karla on a farmed plain, hills to the south-east. The lake spreads west over the fields.
  thessaly_flood_2023: {
    land(x, y) {
      if (within(x, y, KARLA)) return WATER;
      if (THESSALY_ROADS.some((road) => nearLine(x, y, road, 0.13))) return ROAD;
      if (inside(x, y, SPOTS[0], 31)) return PLANT;
      if (THESSALY_TOWNS.some((town) => inside(x, y, town, 33))) return HOME;
      const hill = this.hill(x, y);
      if (hill > 0.05) return fbm(x / 2, y / 2, 41) + hill * 0.25 > 0.5 ? FOREST : GRASS;
      const [i, j] = parcel(x, y);
      return hash(i, j, 9) < 0.17 ? GRASS : CROP;
    },
    hill(x, y) {
      const c = x - EAST, r = y - SOUTH;
      const south = ((c - 17.3) * 0.67 + (r - 6.7) * 0.74 - 0.5) / 6, east = (c - 18 - r * 0.3) / 4;
      return Math.max(south, east) + (fbm(x / 5, y / 5, 21) - 0.5) * 0.3;
    },
    hazard(x, y) {
      if (this.hill(x, y) > 0.04) return false;
      const c = x - EAST, r = y - SOUTH, n = fbm(x / 3, y / 3, 51) - 0.5;
      return Math.hypot((c - 5.6) / 6.4, (r - 9.6) / 6.4) - n * 1.7 < 0.82;
    },
    cloud: (x, y) => (1.1 - Math.hypot((x - 18.2) / 2.5, (y - 19.6) / 1.7)) * 1.4 + (fbm(x / 1.6, y / 1.6, 61) - 0.5) * 1.7,
    height(x, y) { return Math.min(1, Math.max(0, this.hill(x, y)) * 0.6) * (0.5 + fbm(x / 3, y / 3, 81) * 0.9); },
  },
  // Steep brush-covered hills above a coast town. The fire comes down the canyons to the road.
  palisades_wildfire_2025: {
    land(x, y) {
      const c = x - EAST, shore = along(x, PALISADES_SHORE) - y;
      if (shore < 0) return WATER;
      if (Math.abs(shore - 0.34) < 0.13 || nearLine(x, y, TOPANGA_ROAD, 0.1)) return ROAD;
      if (inside(x, y, SPOTS[1], 32)) return PLANT;
      const town = 2.6 + (noise(x / 2.2, y / 3, 34) - 0.5) * 3.4 + this.city(x);
      const start = (c - 5.5 + (noise(y * 1.4, 0.5, 35) - 0.5) * 2) * 2.2;   // the town thins out to the west
      if (shore < Math.min(town, start)) return HOME;
      return fbm(x / 1.8, y / 1.8, 42) > 0.52 ? FOREST : GRASS;
    },
    city: (x) => Math.max(0, x - EAST - 12.5) * 1.5,                        // Santa Monica and Brentwood
    hazard(x, y) {
      const c = x - EAST, r = y - SOUTH;
      return along(x, PALISADES_SHORE) - y > 0.2 && Math.hypot((c - 9.2) / 7.4, (r - 9.2) / 6.6) - (fbm(x / 3, y / 3, 52) - 0.5) * 1.6 < 0.78;
    },
    cloud: () => 0,
    height(x, y) {
      const inland = along(x, PALISADES_SHORE) - y - 1 - this.city(x);
      return Math.min(1, Math.max(0, inland) / 11) * (0.3 + (1 - Math.abs(fbm(x / 6, y / 6, 81) - 0.5) * 4) * 0.7);
    },
  },
};

const RECEIPTS = {
  thessaly_flood_2023: [["2023-08-31T09:29:41Z", 1.2], ["2023-09-10T09:29:40Z", 6.0], "34SFJ"],
  palisades_wildfire_2025: [["2025-01-02T18:45:02Z", 3.0], ["2025-01-12T18:45:00Z", 0.0], "11SLT"],
};

/* ----- the sheets: brightness and height for every cell ----- */
// Field parcels, turned a little off north
function parcel(x, y) {
  const u = (x * 0.94 + y * 0.34) / 1.5, v = (y * 0.94 - x * 0.34) / 0.95;
  const j = Math.floor(v);
  return [Math.floor(u + hash(0, j, 8)), j];
}

function shade(kind, x, y, i, j) {
  const g = hash(i, j, 71);
  if (kind === HOME) return g > 0.45 ? 0.82 : 0.34;
  if (kind === PLANT) return g > 0.3 ? 0.95 : 0.5;
  if (kind === ROAD) return 0.92;
  if (kind === WATER) return 0.07;
  if (kind === FOREST) return 0.15 + g * 0.09;
  if (kind === GRASS) return 0.28 + g * 0.08;
  return 0.2 + hash(...parcel(x, y), 10) * 0.24 + g * 0.03;
}

const cache = new Map();

function build(id) {
  if (cache.has(id)) return cache.get(id);
  const place = PLACES[id];
  const before = new Float32Array(N * N), after = new Float32Array(N * N), height = new Float32Array(N * N);
  const hit = new Uint8Array(N * N);
  const tiles = Array.from({ length: TILES * TILES }, () => ({ votes: new Float32Array(7), hit: 0, cloud: 0 }));

  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = EAST + (i + 0.5) / CELLS, y = SOUTH + (j + 0.5) / CELLS, at = j * N + i;
      const kind = place.land(x, y), cloudy = place.cloud(x, y) > 0.3;
      const struck = place.hazard(x, y) && kind !== WATER;
      before[at] = shade(kind, x, y, i, j);
      after[at] = cloudy ? 0.8 + hash(i, j, 74) * 0.2 : struck ? 0.05 + before[at] * 0.12 : before[at];
      height[at] = Math.max(0, place.height(x, y));
      hit[at] = struck && !cloudy ? 1 : 0;

      const t = tiles[Math.floor(j / CELLS) * TILES + Math.floor(i / CELLS)];
      t.votes[kind] += WEIGHT[kind];
      t.cloud += cloudy;
      t.hit += hit[at];
    }
  }
  const built = { n: N, before, after, height, hit, tiles };
  cache.set(id, built);
  return built;
}

export const demoScene = build;

/* ----- the same landscape as a /predict response ----- */
const round = (n, d = 4) => Number(n.toFixed(d));

export function demoPrediction(id, model) {
  const preset = presets.find((p) => p.id === id);
  const [west, south, east, north] = preset.bbox;
  const dx = (east - west) / TILES, dy = (north - south) / TILES;

  const features = build(id).tiles.map((t, i) => {
    const row = Math.floor(i / TILES), col = i % TILES;
    const cloud = t.cloud / CELLS ** 2, valid = 1 - cloud, masked = valid < 0.5;
    const hazard = masked ? 0 : t.hit / (CELLS ** 2 - t.cloud);
    const status = masked ? "cloud_masked" : hazard >= 0.1 ? "affected" : "clear";
    const kind = t.votes.indexOf(Math.max(...t.votes));
    const luck = hash(row, col, 91), conf = luck < 0.03 ? 0.44 : 0.82 + luck * 0.17;
    const w = round(west + col * dx, 6), e = round(west + (col + 1) * dx, 6);
    const n = round(north - row * dy, 6), s = round(north - (row + 1) * dy, 6);
    const tile_id = `r${String(row).padStart(2, "0")}_c${String(col).padStart(2, "0")}`;
    return {
      type: "Feature", id: tile_id,
      geometry: { type: "Polygon", coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] },
      properties: {
        tile_id, row, col, status,
        hazard_fraction: round(hazard, 3),
        affected_km2: status === "affected" ? round(hazard * valid * TILE_KM2) : 0,
        cloud_fraction: round(cloud, 3), valid_fraction: round(valid, 3),
        land_cover: masked ? null : CLASSES[kind],
        land_cover_conf: masked ? null : round(conf, 2),
        uncertain: !masked && conf < 0.5,
        priority: status === "affected" ? PRIORITY[preset.hazard][kind] : null,
      },
    };
  });

  const groups = {};
  for (const { properties: p } of features) {
    if (p.status !== "affected") continue;
    const name = p.uncertain ? "Uncertain" : p.land_cover;
    const g = (groups[name] ??= { land_cover: name, affected_km2: 0, tiles: 0, priority: p.uncertain ? "low" : p.priority });
    g.affected_km2 = round(g.affected_km2 + p.affected_km2);
    g.tiles++;
  }
  const lines = Object.values(groups).sort(
    (a, b) => ORDER.indexOf(a.priority) - ORDER.indexOf(b.priority) || b.affected_km2 - a.affected_km2,
  );
  const affected_km2 = round(lines.reduce((sum, l) => sum + l.affected_km2, 0));
  const masked = features.filter((f) => f.properties.status === "cloud_masked").length;
  const [before, after, mgrs_tile] = RECEIPTS[id];
  const receipt = ([datetime, scene_cloud_pct]) => ({ datetime, scene_cloud_pct, mgrs_tile });

  return {
    preset_id: id, hazard: preset.hazard, model, bbox: preset.bbox,
    grid: { rows: TILES, cols: TILES, n_tiles: features.length, tile_area_km2: TILE_KM2 },
    geojson: { type: "FeatureCollection", features },
    summary: { total_km2: round(features.length * TILE_KM2), affected_km2, cloud_masked_km2: round(masked * TILE_KM2) },
    brief: { hazard: preset.hazard, affected_km2, not_assessed_km2: round(masked * TILE_KM2), lines },
    receipts: { before: receipt(before), after: receipt(after) },
    warnings: ["MOCK DATA"],
  };
}
