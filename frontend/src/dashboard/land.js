import { COLORS } from "../theme";
import { getSettings } from "./choices";

// The seven land cover classes, under the sidebar layer each one belongs to
export const LAYER_OF = {
  Residential: "homes", Industrial: "homes", Highway: "roads",
  "Annual Crop": "crops", Pasture: "crops", Forest: "forest", River: "water",
};
export const colorOf = (cover) => COLORS[LAYER_OF[cover]] ?? "#b4b4b4";

/* Areas and places, written the way Settings asks */
const UNITS = { km2: ["km²", 1, 1], ha: ["ha", 100, 0], acres: ["acres", 247.105, 0] };   // name, how many in a km², decimals
export function area(km2, { unit = getSettings().unit, whole = false } = {}) {
  const [name, per, decimals] = UNITS[unit];
  const digits = whole ? 0 : decimals, least = 10 ** -digits, v = km2 * per;
  const text = (n) => n.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  // A sliver still counts as hit, so it never reads as zero
  return `${v > 0 && v < least / 2 ? `<${text(least)}` : text(v)} ${name}`;
}
const dms = (deg, [plus, minus]) => {
  const s = Math.round(Math.abs(deg) * 3600), two = (n) => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}°${two(Math.floor(s / 60) % 60)}′${two(s % 60)}″${deg < 0 ? minus : plus}`;
};
export const spot = ([lon, lat], coords = getSettings().coords) =>
  (coords === "dms" ? `${dms(lat, "NS")} ${dms(lon, "EW")}` : `${lat.toFixed(4)}, ${lon.toFixed(4)}`);

// A pin at that place in Google Maps, which opens the app on a phone
export const mapsUrl = ([lon, lat]) =>
  `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(5)}%2C${lon.toFixed(5)}`;

export const day = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const groupOf = (tile) => (tile.uncertain ? "Uncertain" : tile.land_cover);

// One tile in two short lines: what it is, then what happened to it
export function readTile(p, word) {
  if (p.status === "cloud_masked") return ["Hidden by cloud", "Not checked"];
  const share = p.status === "affected" ? `${Math.round(p.hazard_fraction * 100)}% ${word}` : `Not ${word}`;
  return [groupOf(p), `${share} · ${Math.round(p.land_cover_conf * 100)}% sure`];
}
