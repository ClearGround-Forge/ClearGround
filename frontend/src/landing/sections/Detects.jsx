import { useEffect, useRef, useState } from "react";
import { Section } from "./Section";
import { TALLY, createFloodMap } from "../lib/floodMap";
import { cx } from "../../theme";

// The white words always read as one sentence: "The water reached 412 homes."
const CHOICES = [
  { k: "homes", label: "412 homes,", underline: "decoration-homes" },
  { k: "roads", label: "18 km of road,", underline: "decoration-roads" },
  { k: "crops", label: "1,240 ha of crops", underline: "decoration-crops" },
  { k: "forest", label: "and 96 ha of forest.", underline: "decoration-forest" },
];
const TEXT = {
  homes: ["home squares", "Check these first for people who could not leave."],
  roads: ["road squares", "These stretches are cut. Plan the way in around them."],
  crops: ["field squares", "Flooded farmland, ready for damage and aid reports."],
  forest: ["forest squares", "Watch for debris and fallen trees moving downstream."],
};

export default function Detects() {
  const [key, setKey] = useState("homes");
  const [pitch, setPitch] = useState(8);
  const canvas = useRef(null);
  const map = useRef(null);

  useEffect(() => {
    map.current = createFloodMap(canvas.current, { initialKey: "homes", onPitch: setPitch });
    return () => map.current.destroy();
  }, []);
  useEffect(() => { map.current?.choose(key); }, [key]);

  const { all, hit } = TALLY[key];
  const [noun, advice] = TEXT[key];

  return (
    <Section
      id="detects"
      title="It tells you what got hit."
      intro="Most disaster maps stop at an outline. ClearGround labels every 10-metre square inside it as homes, roads, crops or forest, so you know where to go first."
    >
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,500px)] items-center gap-16 max-lg:grid-cols-1 max-lg:gap-10">
        <ul aria-label="Choose what to show on the map" className="text-[clamp(30px,3.8vw,48px)] leading-[1.16] font-light tracking-[-0.035em] tabular-nums">
          <li aria-hidden="true">The water reached</li>
          {CHOICES.map(({ k, label, underline }) => {
            const on = k === key;
            return (
              <li key={k}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setKey(k)}
                  className={cx(
                    "text-left [-webkit-tap-highlight-color:transparent] transition-[color] duration-180",
                    on
                      ? cx("cursor-default text-fg underline decoration-[0.07em] underline-offset-[0.16em] [text-decoration-skip-ink:none]", underline)
                      : "cursor-pointer text-[#616161] hover:text-[#a8a8a8]",
                  )}
                >
                  {label}
                </button>
              </li>
            );
          })}
        </ul>

        <figure>
          <canvas
            ref={canvas}
            role="img"
            aria-label={`Example flood map, 600 by 400 metres. The water is blue with its edge outlined; ${noun} are shown in colour, brightest where they are under water.`}
            className="block aspect-[60/40] w-full"
          />
          <figcaption className="mt-[22px] text-[15px] leading-[1.55] font-light">
            <p aria-live="polite" className="min-h-[3.1em]">
              {hit} of {all} {noun} here are under water. <span className="text-muted">{advice}</span>
            </p>
            <p className="mt-3.5 flex items-center gap-2.5 text-[13px] text-muted">
              <span aria-hidden="true" className="h-[5px] flex-none border border-t-0 border-white/50" style={{ width: pitch * 10 }} />
              100 m. Each square is one Sentinel-2 pixel.
            </p>
          </figcaption>
        </figure>
      </div>
    </Section>
  );
}
