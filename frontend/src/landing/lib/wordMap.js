/* The dashboard's Thessaly demo as words: the model gives each 640 m square one land type,
   so the map can simply be written out. Same run as the dashboard, so the two agree. */
import { colorOf, readTile } from "../../dashboard/land";
import { demoPrediction } from "../../dashboard/mock/demo";

const WORD = {
  Residential: "homes", Industrial: "industry", Highway: "road",
  "Annual Crop": "crops", Pasture: "pasture", Forest: "forest", River: "water",
};

const { grid, geojson } = demoPrediction("thessaly_flood_2023", "int8");

export const COLS = grid.cols, SQUARES = grid.n_tiles;
export const ROWS = Array.from({ length: grid.rows }, () => []);
for (const { properties: p } of geojson.features) {
  const hit = p.status === "affected";
  const word = p.status === "cloud_masked" ? "cloud" : p.uncertain ? "unsure" : WORD[p.land_cover];
  const [hidden, happened] = readTile(p, "flooded");
  const what = word === "cloud" ? hidden : word[0].toUpperCase() + word.slice(1);
  ROWS[p.row][p.col] = {
    word,
    color: hit ? (p.uncertain ? "var(--color-fg)" : colorOf(p.land_cover)) : undefined,
    says: `${what}. ${happened.replace(" · ", ", ")}.`,
  };
}
export const FLOODED = geojson.features.filter((f) => f.properties.status === "affected").length;
