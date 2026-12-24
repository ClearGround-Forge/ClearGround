import { MAP_SOURCES } from "./mapStyle";

export default function MapAttribution() {
  return (
    <>© {MAP_SOURCES.map(([name, href], i) => (
      <span key={name}>{i > 0 && ", "}<a href={href} target="_blank" rel="noreferrer" className="hover:text-fg">{name}</a></span>
    ))}</>
  );
}

// Credit for the heights the sheets are drawn with
export function TerrainAttribution() {
  return <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noreferrer" className="hover:text-fg">Terrain Tiles</a>;
}
