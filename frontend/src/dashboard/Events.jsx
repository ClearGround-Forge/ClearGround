import { useEffect, useRef, useState } from "react";
import { Cta } from "../components/Buttons";
import { cx, prefersReducedMotion } from "../theme";
import { SLOW_SERVER } from "./api";
import { TerrainAttribution } from "./MapAttribution";
import { mountSheets } from "./drawSheets";
import { LAYER_OF, area, colorOf, day } from "./land";
import { loadTerrain } from "./terrain";
import { Split, predictionWarning } from "./parts";

// The event's ground as one sheet. What was hit rises off it after a run.
function Ground({ bbox, result, layers, focus }) {
  const stage = useRef(null), canvas = useRef(null), sheet = useRef(null);

  useEffect(() => {
    sheet.current = mountSheets(stage.current, canvas.current, { still: prefersReducedMotion(), single: true });
    return () => sheet.current.stop();
  }, []);
  const [west, south, east, north] = bbox;
  useEffect(() => {
    let active = true;
    loadTerrain([west, south, east, north]).then((terrain) => {
      if (active) sheet.current.setTerrain(terrain);
    }).catch(() => {
      // Without heights the sheet lies flat.
    });
    return () => { active = false; };
  }, [west, south, east, north]);
  useEffect(() => { sheet.current.show(result); }, [result]);
  useEffect(() => { sheet.current.set({ layers, focus }); }, [layers, focus]);

  return (
    <div ref={stage} className="relative min-h-[250px] flex-1">
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full" />
    </div>
  );
}

const LINK = "text-muted underline decoration-transparent underline-offset-4 transition-colors duration-160 hover:text-fg hover:decoration-fg/40";

function Event({ event, layers, focus, setFocus, largest, onOpen }) {
  const { preset, word, result, state, running, slow, error } = event;
  const lines = result?.brief.lines;
  const size = !result ? 0 : focus ? lines.find((l) => l.land_cover === focus)?.affected_km2 ?? 0 : result.summary.affected_km2;
  return (
    <li className="flex min-w-0 flex-col">
      <a href="#overview" onClick={onOpen} className="group flex flex-1 flex-col">
        <Ground bbox={preset.bbox} result={result} layers={layers} focus={focus} />
        <h2 className="mt-5 text-[20px] leading-tight font-light tracking-[-0.02em] decoration-fg/40 decoration-1 underline-offset-6 group-hover:underline">
          {preset.name}
        </h2>
      </a>
      <p className="mt-1.5 flex flex-wrap justify-between gap-x-6 text-[13px] leading-[1.6] text-muted tabular-nums">
        {day(preset.before_date)} to {day(preset.after_date)}
        <a href="#map" onClick={onOpen} aria-label={`${preset.name} on the map`} className={LINK}>See on map</a>
      </p>
      <p role="status" className="mt-5 flex min-h-9 items-end">
        {result ? (
          <span key={result.run} className="animate-rise text-[34px] leading-none font-light tracking-[-0.04em] whitespace-nowrap tabular-nums motion-reduce:animate-none">
            {area(size)} <span className="text-muted">{focus ?? word}</span>
          </span>
        ) : (
          <span className="text-[16px] leading-[1.5] font-light text-muted">
            {state === "failed" ? error : slow ? SLOW_SERVER : running ? "Comparing before and after…" : "Not analysed yet"}
          </span>
        )}
      </p>
      <div className="mt-3 h-5">
        {result && (
          <Split key={result.run} lines={lines} focus={focus} setFocus={setFocus} style={{ width: `${(result.summary.affected_km2 / largest) * 100}%` }} />
        )}
      </div>
    </li>
  );
}

export default function Events({ analysis, layers }) {
  const { events, run, pick } = analysis;
  const [hover, setHover] = useState(null);     // land type under the pointer
  const [picked, setPicked] = useState(null);   // land type held down in the row below

  const done = events.filter((e) => e.result);
  const running = events.some((e) => e.running);
  // One scale for every line, so their lengths can be compared
  const largest = Math.max(0.01, ...done.map((e) => e.result.summary.affected_km2));
  const types = [...Object.keys(LAYER_OF), "Uncertain"].filter((name) =>
    done.some((e) => e.result.brief.lines.some((l) => l.land_cover === name)));
  const shown = (name) => types.includes(name) && layers[LAYER_OF[name]] !== false;
  const focus = [hover, picked].find(shown) ?? null;

  // Finish what's missing first; when nothing is, run them all again
  const runAll = () => {
    if (running) return;
    const missing = events.filter((e) => !e.result);
    (missing.length ? missing : events).forEach((e) => run(e.preset.id));
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1480px] flex-col px-8 py-7 max-lg:px-5 max-lg:pt-20">
      <header className="flex items-start justify-between gap-x-8 gap-y-5 max-md:flex-col max-md:items-stretch">
        <div>
          <h1 className="text-[26px] leading-tight font-light tracking-[-0.025em] max-md:text-[22px]">Events</h1>
          <p className="mt-1.5 text-muted">Open one, or run them all and compare.</p>
        </div>
        <Cta size="md" onClick={runAll} aria-disabled={running} className="flex-none justify-center aria-disabled:opacity-60">
          {running ? "Running…" : events.some((e) => e.state === "failed") ? "Retry unfinished runs" : "Run all"}
        </Cta>
      </header>

      <ul className="mt-4 grid flex-1 auto-rows-fr grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-x-14 gap-y-12">
        {events.map((e) => (
          <Event key={e.preset.id} event={e} layers={layers} focus={focus} setFocus={setHover} largest={largest} onOpen={() => pick(e.preset.id)} />
        ))}
      </ul>

      <footer className="mt-6 flex min-h-8 items-center justify-between gap-x-10 gap-y-4 text-[13px] text-muted max-xl:flex-col max-xl:items-start">
        <div role="group" aria-label="Compare one land type" onPointerLeave={() => setHover(null)} className="-mx-2 flex flex-wrap">
          {types.map((name) => (
            <button
              key={name}
              type="button"
              disabled={!shown(name)}
              aria-pressed={picked === name}
              onPointerEnter={(e) => e.pointerType === "mouse" && setHover(name)}
              onClick={() => { setHover(null); setPicked(picked === name ? null : name); }}
              className={cx(
                "flex h-8 animate-rise cursor-pointer items-center gap-2 px-2 transition-[color,opacity] duration-160 disabled:cursor-default motion-reduce:animate-none",
                focus === name && "text-fg", !shown(name) && "line-through",
              )}
            >
              <span aria-hidden="true" className="size-2 flex-none" style={{ background: colorOf(name) }} />
              {name}
            </button>
          ))}
        </div>
        <p className="flex-none">{[...new Set(done.map((e) => predictionWarning(e.result)).filter(Boolean))].join(" ")} <span className="text-[11px]">© <TerrainAttribution /></span></p>
      </footer>
    </div>
  );
}
