import { useEffect, useRef, useState } from "react";
import { getTheme, useTheme } from "../appearance";
import { cx, prefersReducedMotion } from "../theme";
import { SLOW_SERVER } from "./api";
import { mountMap } from "./drawMap";
import { area, day, mapsUrl, readTile, spot } from "./land";
import { EventHeader, HitList, predictionWarning } from "./parts";
import MapAttribution from "./MapAttribution";
import { PHOTOS } from "./photos";

// Room the header, the list and the totals take from the map. On a phone they sit around it.
const padding = () => (matchMedia("(max-width: 860px)").matches
  ? 20
  : { top: 116, right: 290, bottom: 128, left: 48 });

function Tool({ label, onClick, pressed, children }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}
      className="flex size-9 cursor-pointer items-center justify-center text-muted transition-colors duration-160 hover:text-fg aria-pressed:text-fg"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-[18px]">
        {children}
      </svg>
    </button>
  );
}

export default function MapPage({ analysis, layers, ask }) {
  const theme = useTheme();
  const { preset, word, result, state, running, slow } = analysis;
  const box = useRef(null), map = useRef(null);
  const shownRun = useRef(result?.run);         // the run that was already done when the page or event opened
  const shownPreset = useRef(preset.id);
  const [tile, setTile] = useState(null);
  const [ground, setGround] = useState("loading");
  const [satellite, setSatellite] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [hover, setHover] = useState(null);     // land type under the pointer
  const [picked, setPicked] = useState(null);   // land type held down in the list

  const focus = hover ?? picked;
  const photo = PHOTOS[preset.id];
  const summary = result?.summary;
  const hidden = summary?.cloud_masked_km2 ?? 0;

  useEffect(() => {
    try {
      map.current = mountMap(box.current, {
        bbox: preset.bbox, padding, still: prefersReducedMotion(), initialTheme: getTheme(), onTile: setTile, onGround: setGround,
        onPhotoFailed: () => { setSatellite(false); setPhotoFailed(true); },
      });
    } catch {                                   // no WebGL
      setGround("unavailable");
      return;
    }
    return () => { map.current.stop(); map.current = null; };
  }, []);   // one map for the page's life; events and results are handed to it below

  useEffect(() => {
    if (shownPreset.current === preset.id) return;
    shownPreset.current = preset.id;
    shownRun.current = result?.run;
    map.current?.goTo(preset.bbox);
  }, [preset]);
  useEffect(() => {
    setPicked(null);
    setHover(null);
    map.current?.show(result, result?.run !== shownRun.current);
  }, [result]);
  useEffect(() => { map.current?.set({ layers, focus }); }, [layers, focus]);
  useEffect(() => { map.current?.setTheme(theme); }, [theme]);
  useEffect(() => { map.current?.setPhoto(satellite && photo ? photo : null); }, [satellite, photo]);

  const pickLand = (group) => {
    const next = group === picked ? null : group;
    setPicked(next);
    map.current?.frame(next);
    box.current.scrollIntoView({ block: "nearest" });   // on a phone the list sits below the map
  };
  const list = result && (
    <HitList key={result.run} result={result} layers={layers} focus={focus} setFocus={setHover} picked={picked} onPick={pickLand} />
  );
  const text = tile && readTile(tile.properties, word);
  const groundMessage = {
    loading: "Loading street map…",
    failed: "Street map tiles couldn’t load.",
    unavailable: "This browser couldn’t start the interactive map.",
  }[ground] ?? (photoFailed ? "The satellite photo couldn’t load." : null);

  return (
    <div className="relative h-dvh min-h-[560px] overflow-hidden max-lg:flex max-lg:h-auto max-lg:flex-col max-lg:overflow-visible max-lg:pt-20 max-lg:pb-7">
      <div className="absolute inset-0 bg-map max-lg:relative max-lg:order-2 max-lg:mt-6 max-lg:h-[min(104vw,620px)]">
        <div ref={box} className="size-full [&_canvas]:-outline-offset-2!" />
        {groundMessage && (
          <div className="pointer-events-none absolute inset-x-4 top-[min(18%,124px)] z-1 text-center max-lg:top-4">
            <p role="status" className="inline-block rounded-lg border border-hair bg-bg px-3 py-2 text-[13px] text-muted">{groundMessage}</p>
          </div>
        )}
        {text && (
          <p
            className="glass pointer-events-none absolute z-2 -translate-x-1/2 -translate-y-full rounded-lg px-3 py-2 text-[13px] leading-[1.45] whitespace-nowrap"
            style={{ left: `clamp(100px, ${tile.x}px, calc(100% - 100px))`, top: Math.max(70, tile.y - 8) }}
          >
            {text[0]}
            <span className="block text-muted tabular-nums">{text[1]}</span>
            {tile.picked && <>
              <span className="block text-muted tabular-nums">{spot([tile.at.lng, tile.at.lat])}</span>
              <a
                href={mapsUrl([tile.at.lng, tile.at.lat])} target="_blank" rel="noreferrer"
                className="pointer-events-auto mt-1 block w-fit py-0.5 underline decoration-fg/40 underline-offset-4 transition-colors duration-160 hover:decoration-fg"
              >
                Open in Maps
              </a>
            </>}
          </p>
        )}
      </div>

      {/* The map melts into the page where the text sits */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-(--map-top-fade) bg-linear-to-b from-bg from-35% to-transparent max-lg:hidden" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-(--map-bottom-fade) bg-linear-to-t from-bg from-40% to-transparent max-lg:hidden" />
      <div aria-hidden="true" className={cx("pointer-events-none absolute inset-y-0 right-0 w-80 bg-linear-to-l from-bg from-(--map-side-fade-start) to-transparent transition-opacity duration-500 max-lg:hidden", !result && "opacity-0")} />

      <EventHeader
        preset={preset}
        presets={analysis.presets}
        running={running}
        action={state === "failed" ? "Try again" : undefined}
        ask={ask}
        onPick={analysis.pick}
        onRun={analysis.analyse}
        className="pointer-events-none absolute inset-x-8 top-7 *:pointer-events-auto max-lg:static max-lg:px-5"
      />

      {result && <div className="absolute top-1/2 right-8 w-[196px] -translate-y-1/2 max-lg:hidden">{list}</div>}

      <section aria-label="Results" className="pointer-events-none absolute inset-x-8 bottom-6 flex items-end justify-between gap-6 *:pointer-events-auto max-lg:static max-lg:order-3 max-lg:mt-4 max-lg:flex-col-reverse max-lg:items-stretch max-lg:gap-5 max-lg:px-5">
        <div className="min-w-0">
          <p role="status">
            {result ? (
              <span key={result.run} className="block animate-rise text-[36px] leading-none font-light tracking-[-0.04em] tabular-nums motion-reduce:animate-none">
                {area(summary.affected_km2)} <span className="text-muted">{word}</span>
              </span>
            ) : (
              <span className="text-[18px] leading-[1.5] font-light">
                {state === "failed" ? analysis.error
                  : slow ? SLOW_SERVER
                  : running ? "Checking the area…"
                  : "Run the analysis to see what was hit."}
              </span>
            )}
          </p>
          <p className="mt-2 text-[13px] leading-[1.6] text-muted">
            {predictionWarning(result)}
            {hidden > 0 && (
              <span className="ml-3 inline-flex items-center gap-2">
                <span aria-hidden="true" className="size-2.5 bg-[repeating-linear-gradient(135deg,rgb(var(--theme-ink)/.6)_0_1px,transparent_1px_3px)]" />
                {area(hidden)} under cloud
              </span>
            )}
          </p>
        </div>
        <div className="flex min-w-0 flex-col items-end max-lg:flex-row-reverse max-lg:items-center max-lg:justify-between max-lg:gap-3">
          <div role="group" aria-label="Map view" className="-mr-2 flex shrink-0">
            <Tool label="Zoom out" onClick={() => map.current?.zoom(-1)}><path d="M6 12h12" /></Tool>
            <Tool label="Zoom in" onClick={() => map.current?.zoom(1)}><path d="M6 12h12M12 6v12" /></Tool>
            <Tool label="Show the whole area" onClick={() => { setPicked(null); map.current?.frame(null); }}>
              <path d="M5 9V5h4M15 5h4v4M19 15v4h-4M9 19H5v-4" />
            </Tool>
            {photo && ground !== "unavailable" && (
              <Tool label="Satellite photo" pressed={satellite} onClick={() => { setPhotoFailed(false); setSatellite(!satellite); }}>
                <path d="M5 5h14v14H5zM5 16l4.5-4.5L17 19M13 15l2.5-2.5L19 16" />
                <circle cx="14.5" cy="8.8" r="1.2" />
              </Tool>
            )}
          </div>
          <p className="text-right text-[11px] leading-[1.6] text-muted max-lg:text-left">
            <MapAttribution />
            <br />
            Contains modified Copernicus Sentinel data{satellite && photo && `, photo from ${day(preset.after_date)}`}
            <br />
            Model training data from{" "}
            <a href="https://zenodo.org/records/7711810" target="_blank" rel="noreferrer" className="hover:text-fg">
              EuroSAT (Helber, Bischke, Dengel &amp; Borth)
            </a>
          </p>
        </div>
      </section>
      {result && <div className="order-4 mt-6 px-5 lg:hidden">{list}</div>}
    </div>
  );
}
