/* The ground under the hits: OpenStreetMap in black and grey, served by OpenFreeMap (no key).
   Colour is left out on purpose, so the only colour on the map is land that was hit. */
const FONT = ["Noto Sans Regular"];
const NAME = ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]];
const HALO = { "text-halo-color": "#000", "text-halo-width": 1.4 };

export const MAP_SOURCES = [
  ["OpenStreetMap", "https://www.openstreetmap.org/copyright"],
  ["OpenMapTiles", "https://www.openmaptiles.org/"],
  ["OpenFreeMap", "https://openfreemap.org"],
];

const empty = () => ({ type: "geojson", data: { type: "FeatureCollection", features: [] } });
const grow = (...stops) => ["interpolate", ["exponential", 1.5], ["zoom"], ...stops];
const base = (id, type, layer, rest) => ({ id, type, source: "ground", "source-layer": layer, ...rest });
const road = (id, classes, color, width, minzoom = 0) =>
  base(id, "line", "transportation", {
    minzoom,
    filter: ["match", ["get", "class"], classes, true, false],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": color, "line-width": grow(...width) },
  });
const label = (id, layer, filter, size, color, rest = {}) =>
  base(id, "symbol", layer, {
    ...(filter && { filter }),
    layout: { "text-field": NAME, "text-font": FONT, "text-size": size, "text-max-width": 8, ...rest },
    paint: { "text-color": color, ...HALO },
  });

export const mapStyle = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    ground: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
    area: empty(), tiles: empty(), hits: empty(), scan: empty(), mark: empty(),
  },
  layers: [
    { id: "land", type: "background", paint: { "background-color": "#090909" } },
    base("woods", "fill", "landcover", { filter: ["==", ["get", "class"], "wood"], paint: { "fill-color": "#121212" } }),
    base("water", "fill", "water", { paint: { "fill-color": "#232323" } }),
    base("rivers", "line", "waterway", { paint: { "line-color": "#2b2b2b", "line-width": grow(9, 0.6, 15, 3) } }),
    base("buildings", "fill", "building", { minzoom: 13, paint: { "fill-color": "#1d1d1d" } }),

    // The analysis sits under the streets, so you can still read them through it
    { id: "clouds", type: "fill", source: "tiles", filter: ["==", ["get", "status"], "cloud_masked"], paint: { "fill-pattern": "stripes", "fill-opacity": 0 } },
    { id: "hits", type: "fill", source: "hits", paint: { "fill-color": ["get", "color"], "fill-opacity": 0, "fill-antialias": false } },

    road("lanes", ["minor", "service", "track"], "rgb(255 255 255 / 0.18)", [12, 0.4, 16, 4], 12),
    road("streets", ["secondary", "tertiary"], "rgb(255 255 255 / 0.32)", [9, 0.6, 16, 6], 9),
    road("highways", ["motorway", "trunk", "primary"], "rgb(255 255 255 / 0.6)", [7, 0.8, 16, 9]),
    base("rail", "line", "transportation", {
      minzoom: 10, filter: ["==", ["get", "class"], "rail"],
      paint: { "line-color": "rgb(255 255 255 / 0.22)", "line-width": 1, "line-dasharray": [4, 3] },
    }),

    { id: "outside", type: "fill", source: "area", filter: ["==", ["get", "part"], "outside"], paint: { "fill-color": "#000", "fill-opacity": 0.55 } },
    { id: "edge", type: "line", source: "area", filter: ["==", ["get", "part"], "edge"], paint: { "line-color": "rgb(255 255 255 / 0.5)", "line-width": 1 } },
    { id: "tiles", type: "fill", source: "tiles", paint: { "fill-color": "#000", "fill-opacity": 0 } },   // unseen; it feels the pointer
    { id: "scan", type: "line", source: "scan", paint: { "line-color": "#fff", "line-width": 1.25 } },
    { id: "mark", type: "line", source: "mark", paint: { "line-color": "#fff", "line-width": 1.5 } },

    { ...label("street-names", "transportation_name", null, 11, "#8a8a8a", { "symbol-placement": "line" }), minzoom: 12.5 },
    label("water-names", "water_name", null, 11, "#6f6f6f"),
    label("villages", "place", ["match", ["get", "class"], ["village", "suburb", "neighbourhood"], true, false], 11, "#9a9a9a"),
    label("towns", "place", ["match", ["get", "class"], ["city", "town"], true, false], grow(6, 11, 12, 15), "#dcdcdc"),
  ],
};

const LIGHT_PAINT = {
  land: { "background-color": "#efefed" },
  woods: { "fill-color": "#d2d6d1" },
  water: { "fill-color": "#b1bdc6" },
  rivers: { "line-color": "#7f929f" },
  buildings: { "fill-color": "#bfc1bf" },
  lanes: { "line-color": "rgb(31 35 38 / 0.32)" },
  streets: { "line-color": "rgb(31 35 38 / 0.56)" },
  highways: { "line-color": "rgb(31 35 38 / 0.75)" },
  rail: { "line-color": "rgb(31 35 38 / 0.48)" },
  outside: { "fill-color": "#fff", "fill-opacity": 0.24 },
  edge: { "line-color": "#54616b", "line-width": 1.5 },
  scan: { "line-color": "#222" },
  mark: { "line-color": "#222" },
  "street-names": { "text-color": "#555", "text-halo-color": "#fff" },
  "water-names": { "text-color": "#595959", "text-halo-color": "#fff" },
  villages: { "text-color": "#484848", "text-halo-color": "#fff" },
  towns: { "text-color": "#262626", "text-halo-color": "#fff" },
};

export function initialMapStyle(theme) {
  if (theme === "dark") return mapStyle;
  return {
    ...mapStyle,
    layers: mapStyle.layers.map((layer) => LIGHT_PAINT[layer.id]
      ? { ...layer, paint: { ...layer.paint, ...LIGHT_PAINT[layer.id] } }
      : layer),
  };
}

export function applyMapTheme(map, theme) {
  for (const { id, paint } of mapStyle.layers) {
    if (!LIGHT_PAINT[id] || !map.getLayer(id)) continue;
    for (const [property, value] of Object.entries(LIGHT_PAINT[id])) {
      map.setPaintProperty(id, property, theme === "light" ? value : paint[property]);
    }
  }
}
