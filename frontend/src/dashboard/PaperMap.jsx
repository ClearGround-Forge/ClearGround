import { useEffect, useRef } from "react";
import { edges } from "./firstPlaces";
import { colorOf, groupOf } from "./land";

const SCALE_KM = 2;

/* The report's map: the ground before, in pale ink, with every hit square on top, sized by
   how much of it was hit. Squares are placed by their coordinates. North is up. */
export default function PaperMap({ scene, preset, result, places }) {
  const canvas = useRef(null);
  const [west, south, east, north] = preset.bbox;
  const kmWide = (east - west) * 111.32 * Math.cos(((south + north) / 2) * (Math.PI / 180));
  const kmTall = (north - south) * 111.32;
  const W = 1000, H = (W * kmTall) / kmWide;
  const x = (lon) => ((lon - west) / (east - west)) * W;
  const y = (lat) => ((north - lat) / (north - south)) * H;

  useEffect(() => {
    const { n, before } = scene, el = canvas.current;
    el.width = el.height = n;
    const ctx = el.getContext("2d"), image = ctx.createImageData(n, n);
    before.forEach((v, i) => {
      const ink = 206 + Math.min(1, v * 1.15) * 47;
      image.data.set([ink, ink, ink, 255], i * 4);
    });
    ctx.putImageData(image, 0, 0);
  }, [scene]);

  const tiles = result.geojson.features.map((f) => {
    const [w, s, e, n] = edges(f);
    return { p: f.properties, x: x(w), y: y(n), w: x(e) - x(w), h: y(s) - y(n) };
  });

  return (
    <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full [image-rendering:pixelated]" />
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Map of ${preset.name}: what was hit, with the places to check first numbered`} className="absolute inset-0 size-full">
        <defs>
          <pattern id="cloud" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0V12" stroke="#111" strokeOpacity=".55" strokeWidth="4" />
          </pattern>
        </defs>
        {tiles.map((t) => {
          if (t.p.status === "cloud_masked") return <rect key={t.p.tile_id} x={t.x} y={t.y} width={t.w} height={t.h} fill="url(#cloud)" />;
          if (t.p.status !== "affected") return null;
          const side = Math.sqrt(t.p.hazard_fraction) * 0.94, gap = (1 - side) / 2;
          return <rect key={t.p.tile_id} x={t.x + t.w * gap} y={t.y + t.h * gap} width={t.w * side} height={t.h * side} fill={colorOf(groupOf(t.p))} />;
        })}
        {places.map((place, i) => (
          <g key={place.id} transform={`translate(${x(place.at[0])} ${y(place.at[1])})`}>
            <circle r="25" fill="#111" stroke="#fff" strokeWidth="4" />
            <text textAnchor="middle" dy="10" fontSize="28" fontWeight="500" fill="#fff">{i + 1}</text>
          </g>
        ))}
        <g transform={`translate(${W - 28} ${H - 28})`}>
          <path d={`M0 -14V0H${-(SCALE_KM / kmWide) * W}V-14`} fill="none" stroke="#111" strokeWidth="3" />
          <text x={-(SCALE_KM / kmWide) * W / 2} y="-14" textAnchor="middle" fontSize="26" fill="#111" stroke="#fff" strokeWidth="6" paintOrder="stroke">{SCALE_KM} km</text>
        </g>
      </svg>
    </div>
  );
}
