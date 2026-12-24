import { useEffect, useRef, useState } from "react";
import { Section } from "./Section";
import { FLOOD_PASS, MONTH_STARTS, mountRiverYear, PASSES, YEAR } from "../lib/riverYear";
import { cx, onNear, onView, prefersReducedMotion } from "../../theme";

const LABEL_W = 210;   // room the reading needs beside its line

export default function Watch() {
  const [still] = useState(prefersReducedMotion);
  const [playing, setPlaying] = useState(still);
  const [picked, setPicked] = useState(FLOOD_PASS);   // the pass that stays chosen
  const [hover, setHover] = useState(null);           // the pass under the mouse, or the one playing
  const [width, setWidth] = useState(0);
  const strip = useRef(null), canvas = useRef(null), year = useRef(null);
  const k = hover ?? picked;
  const pass = YEAR[k], x = ((k + 0.5) / PASSES) * width;

  useEffect(() => onNear(canvas.current, () => {
    year.current = mountRiverYear(canvas.current, { still, onPass: setHover });
    const stopView = onView(canvas.current, () => { setPlaying(true); year.current.play(); }, 0.5);
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(strip.current);
    return () => { stopView(); ro.disconnect(); year.current.destroy(); year.current = null; };
  }), [still]);

  const passAt = (e) => {
    const r = strip.current.getBoundingClientRect();
    return Math.min(PASSES - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * PASSES)));
  };
  const point = (e) => {
    const to = passAt(e);
    if (e.pointerType === "mouse" && !e.buttons) setHover(to);
    else { setHover(null); setPicked(to); }
    year.current?.read(to);
  };
  const leave = (e) => {
    if (e.pointerType !== "mouse" || hover === null) return;
    setHover(null);
    year.current?.read(picked);
  };

  return (
    <Section id="watch" title="Set it once. It checks every pass." wide>
      {/* the reading, standing on the stripe it describes */}
      <div aria-hidden="true" className={cx("relative h-[92px] overflow-x-clip transition-opacity duration-300", !playing && "opacity-0")}>
        <div
          className={cx("absolute inset-y-0 left-0 whitespace-nowrap", x > width - LABEL_W ? "-ml-px border-r pr-4 text-right" : "border-l pl-4")}
          style={{ transform: `translateX(${x}px)${x > width - LABEL_W ? " translateX(-100%)" : ""}` }}
        >
          <p className="text-[28px] leading-[32px] font-light tracking-[-0.035em] tabular-nums max-sm:text-[24px]">{pass.date}</p>
          <p className="mt-1 text-[15px] leading-[1.5] text-muted">
            {pass.homes && <span className="mr-2 inline-block size-2.5 bg-homes" />}
            {pass.says}
          </p>
        </div>
      </div>

      <div
        ref={strip}
        onPointerDown={point}
        onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && point(e)}
        onPointerLeave={leave}
        className="relative cursor-ew-resize touch-pan-y select-none has-[:focus-visible]:outline-[1.5px] has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-fg"
      >
        <canvas ref={canvas} aria-hidden="true" className="block h-[clamp(320px,28vw,520px)] w-full" />
        <input
          type="range"
          min={0}
          max={PASSES - 1}
          value={picked}
          onChange={(e) => { const to = Number(e.target.value); setHover(null); setPicked(to); year.current?.read(to); }}
          aria-label="Satellite pass over an example river valley"
          aria-valuetext={`${YEAR[picked].date}. ${YEAR[picked].says}`}
          className="pointer-events-none absolute inset-0 size-full opacity-0"
        />
      </div>

      <div aria-hidden="true" className="relative h-10 text-[13px] text-muted">
        {MONTH_STARTS.map(([name, at], m) => (
          <span key={name} className={cx("absolute top-3 pl-2 max-lg:pl-1", m % 3 && "max-lg:hidden")} style={{ left: `${at * 100}%` }}>
            {name}
          </span>
        ))}
      </div>

      <p className="mx-auto mt-8 max-w-[1200px] px-8 max-lg:px-5">
        <span className="block max-w-[46ch] text-pretty text-[17px] leading-[1.55] font-light text-muted">
          One example valley over a year. Each stripe is a satellite pass, about five days after the last. Cloudy ones are marked, never guessed.
        </span>
      </p>
    </Section>
  );
}
