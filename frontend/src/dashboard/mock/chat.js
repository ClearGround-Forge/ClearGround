/* Demo answers in the shape of contract/examples/chat.json. There is no language model here: a few
   kinds of question are recognised, and answered from the same demo result the pages show.
   Areas are written in km², as the API does; the drawer rewrites them the way Settings asks. */
import { demoPrediction } from "./demo";

const HIT = { flood: "flooded", wildfire: "burned" };
const URGENCY = { high: "high urgency", medium: "medium urgency", low: "low urgency", info: "for information only" };
const LAND = [
  ["Residential", /\b(home|house|residential|people|town)/],
  ["Industrial", /\b(industr|factor|plant|warehouse)/],
  ["Highway", /\b(road|highway|street|route)/],
  ["Annual Crop", /\b(crop|farm|field|agricultur)/],
  ["Pasture", /\b(pasture|grass|grazing)/],
  ["Forest", /\b(forest|tree|wood)/],
  ["River", /\b(river|lake|sea)\b/],
];

const km2 = (n) => `${Number(n.toFixed(4))} km²`;
const tiles = (n) => `${n} ${n === 1 ? "tile" : "tiles"}`;
const list = (all) => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`);

const first = ({ brief: { lines } }) => {
  const [top, ...rest] = lines, next = rest.slice(0, 2).map((l) => `${l.land_cover} (${km2(l.affected_km2)})`);
  return `Start with ${top.land_cover}: ${km2(top.affected_km2)} across ${tiles(top.tiles)}, ${URGENCY[top.priority]}.`
    + (next.length ? ` Then ${list(next)}.` : "") + " The order follows the land type, not how badly each place was hit.";
};
const cloud = ({ summary: s }) => (s.cloud_masked_km2
  ? `${km2(s.cloud_masked_km2)} was under cloud. It hasn’t been checked, so it could be hit too.`
  : `No cloud at all. The whole ${km2(s.total_km2)} could be seen.`);
const sure = ({ geojson }) => {
  const hit = geojson.features.map((f) => f.properties).filter((p) => p.status === "affected");
  const mean = hit.reduce((sum, p) => sum + p.land_cover_conf, 0) / hit.length, unsure = hit.filter((p) => p.uncertain).length;
  return `On average it is ${Math.round(mean * 100)}% sure of the land type in the ${tiles(hit.length)} that were hit. `
    + (unsure ? `In ${tiles(unsure)} it was under 50%, so check those yourself.` : "It was never under 50%.");
};
const biggest = ({ brief: { lines } }, word) => {
  const top = lines.reduce((a, b) => (b.affected_km2 > a.affected_km2 ? b : a));
  return `${top.land_cover} lost the most ground: ${km2(top.affected_km2)} ${word}, ${URGENCY[top.priority]}.`;
};
const total = ({ summary: s }, word) =>
  `${km2(s.affected_km2)} was ${word}. That is ${Math.round((s.affected_km2 / (s.total_km2 - s.cloud_masked_km2)) * 100)}% of the ground that was checked.`;
const land = (name) => ({ brief }, word) => {
  const l = brief.lines.find((line) => line.land_cover === name);
  return l
    ? `${name}: ${km2(l.affected_km2)} ${word} across ${tiles(l.tiles)}, ${URGENCY[l.priority]}.`
    : `${name}: none was found ${word} in the ground that was checked.`;
};

// The first match answers, so the narrower questions come first
const TOPICS = [
  [/\b(cloud|hidden|not checked|unchecked|missing)/, cloud],
  [/\b(sure|confiden|certain|uncertain|trust|accura|reliab)/, sure],
  [/\b(first|dispatch|priorit|urgen|send|start)/, first],
  ...LAND.map(([name, words]) => [words, land(name)]),
  [/\b(most|worst|biggest|largest|hardest)\b/, biggest],
  [/\b(total|how much|how big|how many|summar|overall|overview|happened)/, total],
];

export function demoReply(id, model, message) {
  const result = demoPrediction(id, model), text = message.toLowerCase();
  const answer = TOPICS.find(([words]) => words.test(text))?.[1];
  return {
    reply: answer
      ? answer(result, HIT[result.hazard])
      : "The demo can’t answer that one. Ask what to check first, how much was hit, one land type, the cloud, or how sure the model is.",
    provider: "mock",
    grounded_on: id,
    fallback: !answer,
  };
}
