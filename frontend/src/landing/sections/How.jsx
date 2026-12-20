import { useEffect, useRef, useState } from "react";
import { Section } from "./Section";
import { FLOOD, createSquarePatch } from "../lib/squarePatch";
import { cx, onView, prefersReducedMotion } from "../../theme";

// Reflectance for the 13 Sentinel-2 bands: a tiled roof, then the same square under water
const BANDS = [
  ["B1", "air"], ["B2"], ["B3", "use"], ["B4"], ["B5"], ["B6"], ["B7"],
  ["B8", "use"], ["B8A"], ["B9", "air"], ["B10", "air"], ["B11"], ["B12"],
];
const STATE = {
  before: {
    r: [0.12, 0.10, 0.12, 0.14, 0.16, 0.19, 0.21, 0.23, 0.24, 0.08, 0.02, 0.27, 0.22],
    answer: "Home, dry.", next: "Nothing to do here.", hit: false,
  },
  after: {
    r: [0.09, 0.07, 0.08, 0.05, 0.04, 0.03, 0.025, 0.02, 0.018, 0.01, 0.005, 0.01, 0.008],
    answer: "Home, under water.", next: "On the list for the first crews.", hit: true,
  },
};
const SCORES = [["Homes", 118], ["Roads", 23], ["Crops", -64], ["Forest", -101]];
const STEPS = 4;

function Spectrum({ s }) {
  return (
    <>
      <div role="img" aria-label="Light measured in 13 bands" className="flex h-12 items-end gap-[3px]">
        {BANDS.map(([name, kind], k) => (
          <i
            key={name}
            title={name}
            className={cx(
              "h-full flex-1 origin-bottom [transform:scaleY(var(--v,0.1))] transition-transform duration-600 ease-brand",
              kind === "air" ? "bg-white/16" : kind === "use" ? "bg-fg" : "bg-white/40",
            )}
            style={{ "--v": Math.max(0.03, Math.min(1, s.r[k] / 0.3)).toFixed(3) }}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between"><span>443 nm</span><span>2,190 nm</span></div>
    </>
  );
}

function WaterRatio({ s }) {
  const g = s.r[2], n = s.r[7], v = (g - n) / (g + n), isWet = v > 0;
  return (
    <>
      <span className="block text-right text-[20px] font-light tracking-[-0.02em] text-fg">
        {(v < 0 ? "−" : "+") + Math.abs(v).toFixed(2)}
      </span>
      <div
        aria-hidden="true"
        className={cx(
          "relative mt-1.5 h-4",
          "before:absolute before:inset-x-0 before:top-[7px] before:h-px before:bg-white/30",
          "after:absolute after:top-0.5 after:left-1/2 after:h-[11px] after:w-px after:bg-white/60",
        )}
      >
        <i
          className={cx("absolute top-[3px] -ml-[4.5px] size-[9px] [transition:left_600ms_var(--ease-brand),background-color_300ms_ease]", isWet ? "bg-water" : "bg-fg")}
          style={{ left: ((v + 1) / 2) * 100 + "%" }}
        />
      </div>
      <div aria-hidden="true" className="mt-1 flex justify-between">
        <span className={cx("transition-colors duration-300", !isWet && "text-fg")}>Dry</span>
        <span className={cx("transition-colors duration-300", isWet && "text-water")}>Water</span>
      </div>
    </>
  );
}

function Scores() {
  return (
    <div role="img" aria-label="Model scores: homes 118, roads 23, crops minus 64, forest minus 101"
         className="grid grid-cols-[3.6em_1fr_2.4em] items-center gap-x-2.5 gap-y-1.5">
      {SCORES.map(([name, v], n) => {
        const win = n === 0;
        return [
          <span key={name + "l"} className={cx(win && "text-fg")}>{name}</span>,
          <span key={name + "t"} className="relative h-[5px] before:absolute before:-top-[3px] before:-bottom-[3px] before:left-1/2 before:w-px before:bg-white/40">
            <i className={cx("absolute inset-y-0", win ? "bg-homes" : "bg-white/32")}
               style={{ [v >= 0 ? "left" : "right"]: "50%", width: `${(Math.abs(v) / 128) * 50}%` }} />
          </span>,
          <output key={name + "o"} className={cx("text-right", win && "text-fg")}>
            {(v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v)}
          </output>,
        ];
      })}
    </div>
  );
}

function Row({ n, pass, last, title, text, fig, children, ...rest }) {
  return (
    <li
      {...rest}
      className={cx(
        "grid grid-cols-[22px_minmax(0,1fr)_200px] items-center gap-x-6 max-sm:grid-cols-[22px_minmax(0,1fr)] max-sm:gap-x-3.5 max-sm:gap-y-4",
        n === 1 ? "pt-0" : "border-t border-hair pt-6",
        last ? "pb-0" : "pb-6",
      )}
    >
      <span className={cx("self-start pt-0.5 text-[15px] font-light tabular-nums transition-colors duration-300", pass ? "text-fg" : "text-muted")}>
        {n}
      </span>
      <div>
        {title && <h3 className="text-[17px] font-normal tracking-[-0.01em]">{title}</h3>}
        {text && <p className="mt-1.5 max-w-[42ch] text-[14px] leading-[1.55] font-light text-pretty text-muted">{text}</p>}
        {children}
      </div>
      {fig && <div className="text-[12px] text-muted tabular-nums max-sm:[grid-column:2]">{fig}</div>}
    </li>
  );
}

export default function How() {
  const [still] = useState(prefersReducedMotion);
  const first = still ? "after" : "before";
  const [pressed, setPressed] = useState(first);
  const [shown, setShown] = useState(() => Array(STEPS).fill(first)); // what each step currently shows
  const [pass, setPass] = useState(-1);                                 // the step being updated
  const [cell, setCell] = useState(38);
  const trace = useRef(null), canvas = useRef(null);
  const patch = useRef(null), timers = useRef([]), touched = useRef(false);

  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  // Each step updates in turn, as if the square passes down the ledger
  const show = (t, instant) => {
    setPressed(t);
    clearTimers();
    setPass(-1);
    patch.current.floodTo(t === "after" ? FLOOD : 0);
    if (instant || still) { setShown(Array(STEPS).fill(t)); return; }
    for (let k = 0; k < STEPS; k++) {
      timers.current.push(setTimeout(() => {
        setShown((prev) => prev.map((v, i) => (i === k ? t : v)));
        setPass(k);
        if (k === STEPS - 1) timers.current.push(setTimeout(() => setPass(-1), 900));
      }, 500 + k * 380));
    }
  };

  useEffect(() => {
    patch.current = createSquarePatch(canvas.current, {
      still, initial: first === "after" ? FLOOD : 0, onCell: setCell,
    });
    // On first view, show the square dry, then let the water arrive once
    let wait;
    const stopView = still ? () => {} : onView(trace.current, () => {
      wait = setTimeout(() => { if (!touched.current) show("after"); }, 700);
    }, 0.5);
    return () => { stopView(); clearTimeout(wait); clearTimers(); patch.current.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const S = (k) => STATE[shown[k]];
  const ans = S(3);

  return (
    <Section
      id="how"
      title="Follow one square from orbit to answer."
      intro="Every square on the map takes the same four steps. Here is one of them, a house on the low west bank, checked before and after the river rose."
    >
      <div ref={trace} className="surface grid grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] items-center gap-14 p-10 max-xl:grid-cols-1 max-xl:gap-10 max-xl:p-6">
        <figure>
          <canvas
            ref={canvas}
            role="img"
            aria-label="Satellite pixels around one house on the low west bank. Before the flood the river stays to the east; after it, the water covers the house."
            className="block aspect-square w-full rounded-[10px]"
          />
          <figcaption className="mt-5 flex items-center justify-between gap-4 max-sm:flex-wrap">
            <div role="group" aria-label="Show the square" className="inline-flex gap-0.5 rounded-[10px] border border-white/16 p-[3px]">
              {[["before", "Before the flood"], ["after", "After the flood"]].map(([t, label]) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={pressed === t}
                  onClick={() => { touched.current = true; show(t); }}
                  className={cx(
                    "h-[34px] rounded-[7px] px-3.5 text-[14px] leading-none transition-colors duration-160",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg",
                    pressed === t ? "cursor-default bg-fg text-bg" : "cursor-pointer text-muted hover:text-fg",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <span aria-hidden="true" className="inline-flex items-center gap-2.5 text-[13px] text-muted">
              <i className="h-1.5 border border-t-0 border-white/50" style={{ width: cell }} />10 m
            </span>
          </figcaption>
        </figure>

        <ol>
          <Row n={1} pass={pass === 0} title="Light from orbit"
               text="Sentinel-2 measures 13 bands of light for the square. The two in white, green and near-infrared, matter most for water."
               fig={<Spectrum s={S(0)} />} />
          <Row n={2} pass={pass === 1} title="Physics finds the water"
               text="Water swallows infrared light, so (green − infrared) ÷ (green + infrared) rises above zero only where there is water."
               fig={<WaterRatio s={S(1)} />} />
          <Row n={3} pass={pass === 2} title="The model names it"
               text="A small 8-bit model reads the picture from before the flood, so the water cannot hide what was there."
               fig={<Scores />} />
          <Row n={4} pass={pass === 3} last aria-live="polite">
            <div className="flex items-center gap-3.5 text-[30px] leading-[1.15] font-light tracking-[-0.03em] text-fg max-sm:text-[24px]">
              <i aria-hidden="true" className={cx("size-[22px] flex-none border-[1.5px] transition-colors duration-300", ans.hit ? "border-homes bg-homes" : "border-fg")} />
              <span>{ans.answer}</span>
            </div>
            <p className="mt-2 min-h-[1.55em] max-w-[42ch] text-[14px] leading-[1.55] font-light text-pretty text-muted">{ans.next}</p>
          </Row>
        </ol>
      </div>
    </Section>
  );
}
