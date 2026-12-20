import { Fragment, useEffect, useRef, useState } from "react";
import { cx, prefersReducedMotion } from "../../theme";

/* The sentence that lights up word by word as you scroll past it.
   Strings are split into words; the objects are the little picture chips. */
const SENTENCE = [
  "Every few days Sentinel-2 ", { chip: "sat" },
  " photographs the ground you look after. ClearGround reads its light ", { chip: "spec" },
  ", finds the water ", { chip: "wave" },
  ", and names what is under it ", { chip: "homes" },
  ". It all runs on the laptop in the field office ", { chip: "cores" },
  ", so the list is ready before the first truck leaves.",
];

// Flatten into spaces, words and chips; every word and chip is one token that lights up.
const PARTS = [];
let TOKENS = 0;
for (const piece of SENTENCE) {
  if (typeof piece !== "string") { PARTS.push({ ...piece, i: TOKENS++ }); continue; }
  for (const part of piece.split(/(\s+)/)) {
    if (!part) continue;
    PARTS.push(/^\s+$/.test(part) ? { space: part } : { word: part, i: TOKENS++ });
  }
}

const SPEC = [0.45, 0.4, 0.5, 0.55, 0.6, 0.7, 0.75, 0.85, 0.8, 0.3, 0.2, 0.9, 0.7];

const CHIP_BASE =
  "inline-flex justify-center ml-[0.04em] indent-0 overflow-hidden rounded-full border " +
  "[transition:opacity_400ms_ease,scale_500ms_var(--ease-brand)]";
const CHIP_PLAIN = "h-[0.92em] align-[-0.1em] border-white/20 bg-white/6";

function Chip({ kind, lit }) {
  const state = lit ? "opacity-100 scale-100" : "opacity-30 scale-92";

  switch (kind) {
    case "sat": // a satellite crossing its dashed track
      return (
        <span aria-hidden="true" className={cx(CHIP_BASE, CHIP_PLAIN, state, "relative w-[2.3em] items-center gap-[0.12em] px-[0.26em]",
          "before:absolute before:inset-x-[0.3em] before:top-1/2 before:border-t before:border-dashed before:border-white/35")}>
          <i className={cx(
            "absolute top-1/2 left-[0.3em] -mt-[0.08em] size-[0.16em] bg-fg",
            "shadow-[-0.12em_0_0_-0.02em_rgb(255_255_255/0.6),0.12em_0_0_-0.02em_rgb(255_255_255/0.6)]",
            lit && "motion-safe:animate-pass",
          )} />
        </span>
      );
    case "spec": // the 13 bands, the two that find water in white
      return (
        <span aria-hidden="true" className={cx(CHIP_BASE, CHIP_PLAIN, state, "w-[1.9em] items-end gap-[0.04em] px-[0.26em] pb-[0.2em]")}>
          {SPEC.map((h, k) => (
            <i key={k} className={cx("w-[0.07em]", k === 2 || k === 7 ? "bg-fg" : "bg-white/45")} style={{ height: `${h * 0.5}em` }} />
          ))}
        </span>
      );
    case "wave":
      return (
        <span aria-hidden="true" className={cx(CHIP_BASE, CHIP_PLAIN, state, "w-[2em] items-center gap-[0.12em] p-0")}>
          <svg viewBox="0 0 64 20" preserveAspectRatio="none" className={cx("h-full w-[4em] flex-none", lit && "motion-safe:animate-flow")}>
            <path d="M0 7q4-4 8 0t8 0 8 0 8 0 8 0 8 0 8 0 8 0M0 13q4-4 8 0t8 0 8 0 8 0 8 0 8 0 8 0 8 0" fill="none" strokeWidth="1.4" className="stroke-water" />
          </svg>
        </span>
      );
    case "homes":
      return (
        <span className={cx(CHIP_BASE, state,
          "h-[2.7em] items-center gap-[0.6em] border-homes bg-homes pr-[1em] pl-[0.85em] align-[0.2em] text-[0.34em] font-normal tracking-[-0.01em] text-bg")}>
          <i aria-hidden="true" className="size-[0.75em] bg-bg" />412 homes
        </span>
      );
    case "cores": // four CPU cores filling up
      return (
        <span aria-hidden="true" className={cx(CHIP_BASE, CHIP_PLAIN, state, "items-center gap-[0.08em] px-[0.3em]")}>
          {[0, 0.3, 0.6, 0.9].map((delay) => (
            <i key={delay} className={cx("size-[0.2em] border border-white/55", lit && "bg-fg motion-safe:animate-core")}
               style={{ animationDelay: `${delay}s` }} />
          ))}
        </span>
      );
  }
}

const Word = ({ text, lit }) => (
  <span className={cx("whitespace-nowrap transition-colors duration-260", lit ? "text-fg" : "text-[#3b3b3b]")}>{text}</span>
);

export default function Say() {
  const ref = useRef(null);
  const [litN, setLitN] = useState(0);

  useEffect(() => {
    const still = prefersReducedMotion();
    let tick = false;
    const light = () => {
      tick = false;
      const r = ref.current.getBoundingClientRect();   // the sentence is pinned while this scrolls by
      const p = still ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.3 - r.top) / (r.height - innerHeight * 0.9)));
      setLitN(Math.round(p * TOKENS));
    };
    const onScroll = () => { if (!tick) { tick = true; requestAnimationFrame(light); } };
    addEventListener("scroll", onScroll, { passive: true });
    light();
    return () => removeEventListener("scroll", onScroll);
  }, []);

  const out = [];
  for (let k = 0; k < PARTS.length; k++) {
    const part = PARTS[k];
    if (part.space) { out.push(part.space); continue; }
    if (part.word) { out.push(<Word key={k} text={part.word} lit={part.i < litN} />); continue; }
    const chip = <Chip kind={part.chip} lit={part.i < litN} />;
    const next = PARTS[k + 1];
    if (next?.word && /^[,.]$/.test(next.word)) {
      // keep a chip and the comma after it on the same line
      out.push(
        <span key={k} className="whitespace-nowrap">
          {chip}<Word text={next.word} lit={next.i < litN} />
        </span>,
      );
      k++;
    } else out.push(<Fragment key={k}>{chip}</Fragment>);
  }

  return (
    <section
      ref={ref}
      aria-label="What ClearGround does"
      className="h-[230vh] px-8 max-lg:h-[200vh] max-lg:px-5 motion-reduce:h-auto motion-reduce:pb-[180px] max-lg:motion-reduce:h-auto"
    >
      <div className="sticky top-0 mx-auto grid h-screen max-w-[1200px] items-center motion-reduce:static motion-reduce:h-auto">
        <p className="mx-auto max-w-[1000px] indent-[2.6em] text-[clamp(28px,4.1vw,54px)] leading-[1.24] font-light tracking-[-0.035em] max-lg:indent-[1.4em]">
          {out}
        </p>
      </div>
    </section>
  );
}
