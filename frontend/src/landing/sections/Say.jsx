import { useEffect, useRef, useState } from "react";
import { cx } from "../../theme";
import { createPassTile } from "../lib/passTile";

// One line at a time while the section is pinned; the tile re-reads the same ground for each.
const LINES = ["Sentinel-2 passes over.", "We find the water.", "And the homes under it."];

export default function Say() {
  const ref = useRef(null);
  const canvas = useRef(null);
  const tile = useRef(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    tile.current = createPassTile(canvas.current);
    return () => tile.current.destroy();
  }, []);
  useEffect(() => { tile.current?.show(step); }, [step]);

  useEffect(() => {
    let tick = false;
    const read = () => {
      tick = false;
      const r = ref.current.getBoundingClientRect();   // progress through the pinned stretch
      const p = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
      setStep(Math.min(LINES.length - 1, Math.floor(p * LINES.length)));
    };
    const onScroll = () => { if (!tick) { tick = true; requestAnimationFrame(read); } };
    addEventListener("scroll", onScroll, { passive: true });
    read();
    return () => removeEventListener("scroll", onScroll);
  }, []);

  return (
    <section ref={ref} aria-label="What ClearGround does" className="h-[300vh] px-8 max-lg:px-5">
      <div className="sticky top-0 mx-auto flex h-svh max-w-[1000px] items-center gap-16 max-lg:flex-col max-lg:justify-center max-lg:gap-10">
        <canvas
          ref={canvas}
          role="img"
          aria-label="A square of ground seen from orbit: first the raw image, then the flood water found in it, then the homes it reached."
          className="block aspect-square w-[min(340px,70vw)] flex-none [image-rendering:pixelated]"
        />

        <div className="min-w-0 flex-1 max-lg:w-[min(340px,70vw)] max-lg:flex-none">
          <div className="grid text-[clamp(30px,4.1vw,54px)] leading-[1.1] font-light tracking-[-0.035em] text-balance">
            {LINES.map((line, k) => (
              <p
                key={k}
                className={cx(
                  "col-start-1 row-start-1 m-0 [transition:opacity_420ms_var(--ease-brand),translate_520ms_var(--ease-brand)] motion-reduce:transition-none",
                  k === step ? "opacity-100" : k < step ? "-translate-y-3 opacity-0" : "translate-y-3 opacity-0",
                )}
              >
                {line}
              </p>
            ))}
          </div>

          <div aria-hidden="true" className="mt-10 flex gap-2">
            {LINES.map((_, k) => (
              <i key={k} className={cx("h-px w-6 transition-colors duration-300", k <= step ? "bg-fg" : "bg-white/20")} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
