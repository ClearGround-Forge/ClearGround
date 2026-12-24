import { useEffect, useRef, useState } from "react";
import { Section } from "./Section";
import { FLOODED_PCT, mountSquareStack } from "../lib/squareStack";
import { cx, onNear, onView, prefersReducedMotion } from "../../theme";

// One line for each sheet, top to bottom
const STEPS = [
  ["Before the flood", "An example square, 640 metres across."],
  ["After the flood", "The same square on a later pass."],
  ["The water", "Water soaks up infrared light, which gives it away."],
  [`Homes, ${FLOODED_PCT}% flooded`, "The model reads the land as homes, so it’s high priority."],
];
const ANSWER = STEPS.length - 1;

export default function How() {
  const [still] = useState(prefersReducedMotion);
  const [open, setOpen] = useState(still);
  const [hover, setHover] = useState(null);     // the line under the pointer
  const [picked, setPicked] = useState(null);   // the line held down
  const [at, setAt] = useState([]);             // how far down each sheet's right corner sits
  const canvas = useRef(null), stack = useRef(null);
  const lit = hover ?? picked;

  useEffect(() => onNear(canvas.current, () => {
    stack.current = mountSquareStack(canvas.current, { still, onLayout: setAt });
    const stopView = onView(canvas.current, () => { stack.current.open(); setOpen(true); }, 0.5);
    return () => { stopView(); stack.current.destroy(); stack.current = null; };
  }), [still]);
  useEffect(() => { stack.current?.focus(lit); }, [lit]);

  return (
    <Section id="how" title="One square, from orbit to answer.">
      <div className="relative [--w:min(580px,50vw)] max-xl:max-w-[560px]">
        <canvas
          ref={canvas}
          role="img"
          aria-label={`One square of ground as four sheets, one under the other: a village before the flood, the same village after it, the water found in blue, and the ${FLOODED_PCT}% of it that flooded standing up in the colour for homes.`}
          className="block h-[636px] w-(--w) max-xl:aspect-[580/636] max-xl:h-auto max-xl:w-full"
        />
        <ol onPointerLeave={() => setHover(null)} className="max-xl:mt-10 max-xl:grid max-xl:gap-3">
          {STEPS.map(([title, line], k) => (
            <li
              key={title}
              style={{ "--at": `${at[k] ?? 0}px`, transitionDelay: open && !still ? `${500 + k * 330}ms` : undefined }}
              className={cx(
                "transition-opacity duration-500 xl:absolute xl:top-(--at) xl:right-0 xl:left-(--w)",
                "xl:before:absolute xl:before:top-0 xl:before:left-0 xl:before:h-px xl:before:w-14 xl:before:bg-fg/30",
                !open && "opacity-0",
              )}
            >
              <button
                type="button"
                aria-pressed={picked === k}
                onPointerEnter={(e) => e.pointerType === "mouse" && setHover(k)}
                onClick={() => { setHover(null); setPicked(picked === k ? null : k); }}
                className={cx(
                  "block min-h-11 w-full cursor-pointer text-left transition-opacity duration-160 xl:-mt-[19px] xl:pl-20",
                  lit !== null && lit !== k && "opacity-35",
                )}
              >
                <span className={cx("flex items-center gap-3.5 leading-[38px] font-light tracking-[-0.035em]", k === ANSWER ? "text-[clamp(30px,3.3vw,38px)]" : "text-[28px] max-sm:text-[24px] max-sm:leading-8")}>
                  {k === ANSWER && <span aria-hidden="true" className="size-[18px] flex-none bg-homes" />}
                  {title}
                </span>
                <span className="mt-1 block text-pretty text-[15px] leading-[1.5] text-muted">{line}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  );
}
