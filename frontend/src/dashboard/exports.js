/* The report's data as files, made in the browser from the result on screen */
import { edges, firstPlaces } from "./firstPlaces";
import { predictionWarning } from "./parts";

function save(name, type, parts) {
  const url = URL.createObjectURL(new Blob(parts, { type }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);   // some browsers read it after the click returns
}
const fileName = (result, rest) => `clearground-${result.preset_id}-${result.model}${rest}`;

// Every tile as the API sent it. The extra top-level members say where it came from, and
// mapping tools skip the ones they don't know.
export function geojsonFor(preset, result) {
  const { type, features } = result.geojson;
  return {
    type,
    event: { id: preset.id, name: preset.name, hazard: result.hazard, before_date: preset.before_date, after_date: preset.after_date },
    model: result.model,
    warnings: result.warnings ?? [],
    summary: result.summary,
    receipts: result.receipts,
    features,
  };
}

const HEAD = ["rank", "tile_id", "status", "urgency", "land_type", "affected_km2", "tiles", "latitude", "longitude", "event", "before_date", "after_date", "model", "warning"];
const cell = (v) => {
  const text = String(v ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

// Every hit place in the report's order, so rank 1 is pin 1 on paper. Tiles under cloud
// follow without a rank: nobody has checked them, which is not the same as clear.
export function triageCsv(preset, result) {
  const about = [preset.name, preset.before_date, preset.after_date, result.model, predictionWarning(result)];
  const at = ([lon, lat]) => [lat.toFixed(5), lon.toFixed(5)];
  const hit = firstPlaces(result, Infinity).map((p, i) =>
    [i + 1, p.id, "affected", p.priority, p.group, p.affected_km2.toFixed(4), p.tiles, ...at(p.at), ...about]);
  const hidden = result.geojson.features.filter((f) => f.properties.status === "cloud_masked").map((f) => {
    const [w, s, e, n] = edges(f);
    return ["", f.properties.tile_id, "not checked (cloud)", "", "", "", 1, ...at([(w + e) / 2, (s + n) / 2]), ...about];
  });
  return [HEAD, ...hit, ...hidden].map((row) => row.map(cell).join(",") + "\r\n").join("");
}

export const downloadGeojson = (preset, result) =>
  save(fileName(result, ".geojson"), "application/geo+json", [JSON.stringify(geojsonFor(preset, result))]);

// Excel needs the byte order mark to read the file as UTF-8
export const downloadTriage = (preset, result) =>
  save(fileName(result, "-triage.csv"), "text/csv;charset=utf-8", ["\uFEFF", triageCsv(preset, result)]);
