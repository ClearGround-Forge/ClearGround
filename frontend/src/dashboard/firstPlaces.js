import { groupOf } from "./land";

const RANK = ["high", "medium", "low", "info"];

// Where to look first. Hit tiles of one land type that touch count as one place, marked at
// its worst-hit tile. The most urgent land comes first, then the largest area.
export function firstPlaces(result, limit = 5) {
  const open = new Map(result.geojson.features
    .filter((f) => f.properties.status === "affected")
    .map((f) => [`${f.properties.row},${f.properties.col}`, f]));
  const places = [];
  for (const [key, first] of open) {
    open.delete(key);
    const group = groupOf(first.properties), tiles = [first];
    for (const { properties: p } of tiles) {        // grows while it is walked
      for (let r = p.row - 1; r <= p.row + 1; r++) for (let c = p.col - 1; c <= p.col + 1; c++) {
        const next = open.get(`${r},${c}`);
        if (next && groupOf(next.properties) === group) { open.delete(`${r},${c}`); tiles.push(next); }
      }
    }
    const worst = tiles.reduce((a, b) => (b.properties.affected_km2 > a.properties.affected_km2 ? b : a));
    const [w, s, e, n] = edges(worst);
    places.push({
      id: worst.properties.tile_id, group, at: [(w + e) / 2, (s + n) / 2],
      priority: worst.properties.uncertain ? "low" : worst.properties.priority,
      tiles: tiles.length,
      affected_km2: tiles.reduce((sum, t) => sum + t.properties.affected_km2, 0),
    });
  }
  return places
    .sort((a, b) => RANK.indexOf(a.priority) - RANK.indexOf(b.priority) || b.affected_km2 - a.affected_km2)
    .slice(0, limit);
}

// A tile's own edges: west, south, east, north
export function edges(tile) {
  const ring = tile.geometry.coordinates[0], x = ring.map((p) => p[0]), y = ring.map((p) => p[1]);
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
}
