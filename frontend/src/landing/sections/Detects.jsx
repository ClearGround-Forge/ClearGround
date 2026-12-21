import { useEffect, useMemo, useRef, useState } from "react";
import { mountSheets } from "../../dashboard/drawSheets";
import { cx, onView, prefersReducedMotion } from "../../theme";
import { readEvent } from "../lib/hits";
import { Section } from "./Section";
import { Switch } from "./Switch";

const HAZARDS = [["flood", "Flood"], ["wildfire", "Wildfire"]];
const PRIORITY = { high: "High priority", medium: "Medium", low: "Low" };

// The dashboard's own ground. The scan runs, and the hits rise, once `run` is true.
function Ground({ event, run, focus }) {
  const stage = useRef(null), canvas = useRef(null), sheet = useRef(null);
  const { scene, result, place, word } = event;

  useEffect(() => {
    sheet.current = mountSheets(stage.current, canvas.current, { scene, still: prefersReducedMotion(), single: true });
    return () => sheet.current.stop();
  }, [scene]);
  useEffect(() => { if (run) sheet.current.show(result); }, [run, result, scene]);
  useEffect(() => { sheet.current.set({ focus }); }, [focus, scene]);

  return (
    <div ref={stage} className="relative aspect-[840/480] w-full">
      <canvas
        ref={canvas}
        role="img"
        aria-label={`The ground in ${place}, seen at an angle. Land that was ${word} stands up in colour, the most urgent land tallest.`}
        className="absolute inset-0 size-full"
      />
    </div>
  );
}

export default function Detects() {
  const [hazard, setHazard] = useState("flood");
  const [hover, setHover] = useState(null);     // the row under the pointer
  const [picked, setPicked] = useState(null);   // the row held down
  const [seen, setSeen] = useState(false);
  const figure = useRef(null);
  const event = useMemo(() => readEvent(hazard), [hazard]);
  const { rows, total, word, place, rest, restKm2 } = event;

  useEffect(() => onView(figure.current, () => setSeen(true), 0.5), []);

  const lit = rows.find((r) => r.noun === (hover ?? picked));
  const faded = (row) => lit && lit !== row;
  const pick = (next) => { setHover(null); setPicked(null); setHazard(next); };

  return (
    <Section
      id="detects"
      title="It tells you what got hit."
      aside={<Switch label="Choose a disaster" options={HAZARDS} value={hazard} onPick={pick} />}
    >
      <div className="grid grid-cols-[330px_minmax(0,1fr)] items-start gap-8 max-xl:grid-cols-1 max-xl:gap-10">
        <div className="pt-8 max-xl:order-2 max-xl:pt-0">
          <p aria-live="polite" className="text-[clamp(40px,4.6vw,56px)] leading-none font-light tracking-[-0.045em] whitespace-nowrap tabular-nums">
            {total} <span className="text-muted">{word}</span>
          </p>
          <ul aria-label="What was hit, most urgent first" onPointerLeave={() => setHover(null)} className="mt-9">
            {rows.map((row, i) => {
              const first = row.priority !== rows[i - 1]?.priority;
              return (
                <li key={row.noun} className={cx(first && i > 0 && "pt-5")}>
                  {first && <p className="pb-1 text-[13px] text-muted">{PRIORITY[row.priority]}</p>}
                  <button
                    type="button"
                    aria-pressed={picked === row.noun}
                    onPointerEnter={(e) => e.pointerType === "mouse" && setHover(row.noun)}
                    onClick={() => { setHover(null); setPicked(picked === row.noun ? null : row.noun); }}
                    className={cx(
                      "flex min-h-10 w-full cursor-pointer items-center gap-3 text-left text-[22px] leading-tight font-light tracking-[-0.02em] tabular-nums transition-opacity duration-160 max-xl:min-h-11",
                      faded(row) && "opacity-35",
                    )}
                  >
                    <span aria-hidden="true" className="size-2.5 flex-none" style={{ background: row.color }} />
                    <span>{row.size} <span className="text-muted">of</span> {row.noun}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div ref={figure} className="max-xl:order-1">
          <Ground event={event} run={seen} focus={lit?.covers ?? null} />
        </div>
      </div>

      <div aria-hidden="true" className="mt-12 flex h-1 gap-0.5 max-xl:mt-10">
        {rows.map((row) => (
          <span
            key={row.noun}
            className={cx("min-w-1 basis-0 transition-opacity duration-160", faded(row) && "opacity-25")}
            style={{ flexGrow: row.km2, background: row.color }}
          />
        ))}
        {restKm2 > 0 && <span className={cx("min-w-1 basis-0 bg-white/30 transition-opacity duration-160", lit && "opacity-25")} style={{ flexGrow: restKm2 }} />}
      </div>
      <div className="mt-5 flex items-start justify-between gap-x-10 gap-y-5 text-[13px] leading-[1.6] text-muted max-md:flex-col">
        <p>
          {rest && <span className="block">{rest}</span>}
          {place}. Demo data, invented results.
        </p>
        <a href="dashboard.html" className="flex-none text-[15px] text-fg underline decoration-white/30 underline-offset-4 transition-colors duration-160 hover:decoration-fg">
          Open the dashboard
        </a>
      </div>
    </Section>
  );
}
