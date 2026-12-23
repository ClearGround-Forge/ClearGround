/* The pieces the pages share */
import { Cta } from "../components/Buttons";
import { cx } from "../theme";
import { LAYER_OF, area, colorOf } from "./land";

export function predictionWarning(result) {
  return result?.warnings?.map((warning) => {
    if (warning === "HAZARD PLACEHOLDER") return "Damage figures use placeholder hazard data.";
    if (warning === "MOCK DATA") return "Demo data, invented results.";
    return warning;
  }).join(" ");
}

// The event's name is the page title and the picker
function PresetPicker({ preset, presets, onPick }) {
  return (
    <div className="relative w-fit max-w-full rounded-md has-focus-visible:outline-[1.5px] has-focus-visible:outline-offset-4 has-focus-visible:outline-fg">
      <h1 className="flex items-center gap-2 text-[26px] leading-tight font-light tracking-[-0.025em] max-md:text-[22px]">
        {preset.name}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-5 flex-none text-muted">
          <path d="m7 10 5 5 5-5" />
        </svg>
      </h1>
      <select
        aria-label="Event"
        value={preset.id}
        onChange={(e) => onPick(e.target.value)}
        className="absolute inset-0 size-full cursor-pointer text-[16px] opacity-0 scheme-dark"
      >
        {presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </div>
  );
}

export function EventHeader({ preset, presets, running, onPick, onRun, action = "Run analysis", ask, className }) {
  return (
    <header className={cx("flex items-start justify-between gap-x-8 gap-y-5 max-md:flex-col max-md:items-stretch", className)}>
      <div className="min-w-0">
        <PresetPicker preset={preset} presets={presets} onPick={onPick} />
        <p className="mt-1.5 text-muted">{preset.description}</p>
      </div>
      <div className="flex flex-none gap-2.5">
        {ask}
        <Cta size="md" onClick={onRun} aria-disabled={running} className="justify-center aria-disabled:opacity-60 max-md:flex-1">
          {running ? "Running…" : action}
        </Cta>
      </div>
    </header>
  );
}

// What was hit, most urgent first. The urgency is named once per group.
// With onPick the rows are buttons, and `picked` is the one held down.
export function HitList({ result, layers, focus, setFocus, picked, onPick }) {
  const { lines } = result.brief;
  const missing = Object.keys(LAYER_OF)
    .filter((name) => !lines.some((l) => l.land_cover === name))
    .map((name) => ({ land_cover: name, affected_km2: 0, priority: "not hit" }));
  const rows = [...lines, ...missing];
  return (
    <ul aria-label="Area hit by land type, most urgent first" onPointerLeave={() => setFocus(null)}>
      {rows.map((l, i) => {
        const first = l.priority !== rows[i - 1]?.priority;
        const off = l.affected_km2 === 0 || layers[LAYER_OF[l.land_cover]] === false;
        const Row = onPick && !off ? "button" : "p";
        return (
          <li
            key={l.land_cover}
            onPointerEnter={(e) => e.pointerType === "mouse" && setFocus(off ? null : l.land_cover)}
            className={cx("animate-rise motion-reduce:animate-none", first && i > 0 && "pt-4")}
            style={{ animationDelay: `${500 + i * 110}ms` }}
          >
            {first && <p className="pb-1 text-[12px] text-muted first-letter:uppercase">{l.priority}</p>}
            <Row
              {...(Row === "button" && { type: "button", "aria-pressed": picked === l.land_cover, onClick: () => onPick(l.land_cover) })}
              className={cx(
                "flex h-7 w-full items-center gap-2.5 text-left whitespace-nowrap transition-opacity duration-160",
                Row === "button" && "cursor-pointer",
                (off || (focus && focus !== l.land_cover)) && "opacity-40",
              )}
            >
              <span aria-hidden="true" className="size-2 flex-none" style={{ background: colorOf(l.land_cover) }} />
              {l.land_cover}
              <span className="ml-auto tabular-nums">{area(l.affected_km2)}</span>
            </Row>
          </li>
        );
      })}
    </ul>
  );
}

// The whole hit area as one line, split by land type
export function Split({ lines, focus, setFocus, style }) {
  return (
    <div aria-hidden="true" style={style} onPointerLeave={() => setFocus(null)} className="flex h-5 origin-left animate-grow items-center gap-0.5 motion-reduce:animate-none">
      {lines.map((l) => (
        <span
          key={l.land_cover}
          onPointerEnter={() => setFocus(l.land_cover)}
          className={cx("flex h-full min-w-1 basis-0 items-center transition-opacity duration-160", focus && focus !== l.land_cover && "opacity-25")}
          style={{ flexGrow: l.affected_km2 }}
        >
          <span className="h-1 w-full" style={{ background: colorOf(l.land_cover) }} />
        </span>
      ))}
    </div>
  );
}
