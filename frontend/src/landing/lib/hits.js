/* The dashboard's two demo events, told the way the landing page says them. The figures come
   from the same demo run the dashboard shows, so the two never disagree. */
import { area, colorOf } from "../../dashboard/land";
import { demoPrediction, demoScene } from "../../dashboard/mock/demo";

export const EVENTS = {
  flood: { id: "thessaly_flood_2023", word: "flooded", place: "Thessaly, Greece, September 2023" },
  wildfire: { id: "palisades_wildfire_2025", word: "burned", place: "Pacific Palisades, California, January 2025" },
};

// Land types that read as one thing. Whatever isn't here goes in the closing line instead.
const SAID = [
  [["Highway"], () => "roads"],
  [["Residential", "Industrial"], (found) => (found.length > 1 ? "homes and industry" : found[0] === "Industrial" ? "industry" : "homes")],
  [["Annual Crop"], () => "crops"],
  [["Pasture"], () => "pasture"],
  [["Forest"], () => "forest"],
];
const RANK = ["high", "medium", "low"];
const km = (v) => area(v, { unit: "km2" });
const sum = (lines) => lines.reduce((total, l) => total + l.affected_km2, 0);

export function readEvent(key) {
  const { id, word, place } = EVENTS[key];
  const result = demoPrediction(id, "int8"), { lines, affected_km2 } = result.brief;

  const rows = SAID.flatMap(([covers, say]) => {
    const found = lines.filter((l) => covers.includes(l.land_cover));
    if (!found.length) return [];
    const names = found.map((l) => l.land_cover), km2 = sum(found);
    return { covers: names, noun: say(names), km2, size: km(km2), priority: found[0].priority, color: colorOf(names[0]) };
  }).sort((a, b) => RANK.indexOf(a.priority) - RANK.indexOf(b.priority) || b.km2 - a.km2);

  const others = lines.filter((l) => !rows.some((r) => r.covers.includes(l.land_cover)));
  const river = others.some((l) => l.land_cover === "River");
  return {
    result, scene: demoScene(id), word, place, rows, total: km(affected_km2), restKm2: sum(others),
    rest: others.length > 0 && `Another ${km(sum(others))} was ${river ? "river, or " : ""}too unclear to name.`,
  };
}
