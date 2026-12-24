import { MAP_SOURCES } from "./mapStyle";

export default function MapAttribution() {
  return (
    <>© {MAP_SOURCES.map(([name, href], i) => (
      <span key={name}>{i > 0 && ", "}<a href={href} target="_blank" rel="noreferrer" className="hover:text-fg">{name}</a></span>
    ))}</>
  );
}
