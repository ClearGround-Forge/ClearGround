import { useEffect, useRef, useState } from "react";
import { cx, prefersReducedMotion } from "../theme";
import { day, readTile } from "./land";
import { mountSheets } from "./drawSheets";
import { loadTerrain } from "./terrain";

// Names a sheet; press it to see that sheet alone
function SheetLabel({ ref, name, date, receipt, view, setView }) {
  const mine = name.toLowerCase(), alone = view === mine;
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={alone}
      aria-label={`Show only the ${mine} sheet, ${day(date)}`}
      onClick={() => setView(alone ? "both" : mine)}
      className={cx(
        "group absolute top-0 left-0 cursor-pointer text-left text-[13px] leading-[1.5] text-muted tabular-nums transition-opacity duration-200",
        view !== "both" && !alone && "opacity-45 hover:opacity-100",
      )}
    >
      <span className="block text-[15px] text-fg decoration-fg/40 underline-offset-4 group-hover:underline">{name}</span>
      {day(date)}
      {receipt?.mgrs_tile && <span className="block whitespace-nowrap">{receipt.scene_cloud_pct}% cloud · {receipt.mgrs_tile}</span>}
    </button>
  );
}

export default function Sheets({ preset, result, running, layers, focus, word }) {
  const stage = useRef(null), canvas = useRef(null), sheets = useRef(null);
  const ground = useRef(null);
  const before = useRef(null), after = useRef(null);
  const [view, setView] = useState("both");
  const [tile, setTile] = useState(null);

  useEffect(() => {
    const at = (el, x, y) => { el.style.transform = `translate(${x}px, ${y}px)`; };
    sheets.current = mountSheets(stage.current, canvas.current, {
      still: prefersReducedMotion(), onTile: setTile,
      // Tuck each label into the empty corner beside its sheet
      onLayout: ({ x, ...y }) => {
        const a = after.current, b = before.current;
        if (!a || !b) return;
        at(a, x, Math.max(0, y.after - a.offsetWidth * 0.53 - a.offsetHeight - 10));
        at(b, x, Math.min(stage.current.clientHeight - b.offsetHeight, y.before + b.offsetWidth * 0.36 + 10));
      },
    });
    return () => sheets.current.stop();
  }, []);

  const [west, south, east, north] = preset.bbox;
  useEffect(() => {
    let active = true, stop;
    import("./sheetBasemap").then(({ mountSheetBasemap }) => {
      if (active) stop = mountSheetBasemap(ground.current, [west, south, east, north], sheets.current.setBasemap);
    }).catch(() => {
      // The grid remains usable if the map renderer or WebGL is unavailable.
    });
    loadTerrain([west, south, east, north]).then((terrain) => {
      if (active) sheets.current.setTerrain(terrain);
    }).catch(() => {
      // Without heights the sheets lie flat.
    });
    return () => { active = false; stop?.(); };
  }, [west, south, east, north]);

  useEffect(() => { sheets.current.show(result); }, [result]);
  useEffect(() => {
    sheets.current.set({ apart: running || !!result, view, focus, layers });
  }, [running, result, view, focus, layers]);
  useEffect(() => { if (running) setView("both"); }, [running]);

  const p = tile && result?.geojson.features.find((f) => f.properties.row === tile.row && f.properties.col === tile.col)?.properties;
  const text = p && readTile(p, word);
  return (
    <div ref={stage} className="relative h-full min-h-0 touch-pan-y select-none">
      <div aria-hidden="true" inert className="pointer-events-none absolute size-0 overflow-hidden">
        <div ref={ground} className="size-[896px]" />
      </div>
      <canvas ref={canvas} role="img" aria-label={`${preset.name}: before and after analysis grids`} className="absolute inset-0 size-full" />
      <SheetLabel ref={after} name="After" date={preset.after_date} receipt={result?.receipts.after} view={view} setView={setView} />
      <SheetLabel ref={before} name="Before" date={preset.before_date} receipt={result?.receipts.before} view={view} setView={setView} />
      {text && (
        <p
          className="glass pointer-events-none absolute z-2 -translate-x-1/2 -translate-y-full rounded-lg px-3 py-2 text-[13px] leading-[1.45] whitespace-nowrap"
          style={{ left: `clamp(80px, ${tile.x}px, calc(100% - 80px))`, top: Math.max(60, tile.y - 34) }}
        >
          {text[0]}
          <span className="block text-muted tabular-nums">{text[1]}</span>
        </p>
      )}
    </div>
  );
}
