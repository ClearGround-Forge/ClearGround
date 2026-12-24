import { memo, useEffect, useRef, useState } from "react";
import { Section } from "./Section";
import { Ghost } from "../../components/Buttons";
import { COLS, FLOODED, ROWS, SQUARES } from "../lib/wordMap";
import { cx, onView, prefersReducedMotion } from "../../theme";
import { DOCS } from "../navigation";

// What you type, said big, then the rest of the line
const COMMANDS = [
  ["git clone", "https://github.com/ClearGround-Forge/ClearGround"],
  ["npm install", "--prefix ClearGround/frontend"],
  ["npm run dev", "--prefix ClearGround/frontend -- --open /dashboard.html"],
];
const TYPE_MS = 420, ROW_MS = 55;

function Command({ head, rest, ran }) {
  const [label, setLabel] = useState("Copy");
  const code = useRef(null), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try { await navigator.clipboard.writeText(`${head} ${rest}`); setLabel("Copied"); }
    catch { getSelection().selectAllChildren(code.current); setLabel("Selected"); }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setLabel("Copy"), 1800);
  };

  return (
    <li className={cx("flex items-baseline gap-8 transition-opacity duration-500 max-lg:gap-4", !ran && "opacity-20")}>
      <code ref={code} className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-5 gap-y-1 font-sans">
        <span className="text-[clamp(38px,5.4vw,72px)] leading-[1.12] font-light tracking-[-0.045em] whitespace-nowrap">{head}</span>{" "}
        <span className="min-w-0 font-mono text-[14px] leading-[1.6] text-muted [overflow-wrap:anywhere] max-lg:basis-full max-sm:text-[12px]">
          {rest.split(" ").map((part, k) => <span key={k}>{k > 0 && " "}<span className={part.startsWith("-") ? "whitespace-nowrap" : undefined}>{part}</span></span>)}
        </span>
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={label === "Copy" ? `Copy ${head} command` : label}
        className="-my-3 min-h-11 w-[68px] flex-none cursor-pointer text-right text-[15px] text-muted transition-colors duration-160 hover:text-fg"
      >
        <span aria-live="polite">{label}</span>
      </button>
    </li>
  );
}

// One line of the map. `lit` is the column under the pointer, if it's in this row. Memoised, so
// moving the pointer or printing a row leaves the other few hundred squares alone.
const MapRow = memo(function MapRow({ r, printed, lit }) {
  return ROWS[r].map(({ word, color }, c) => (
    <span
      key={c}
      data-at={`${r},${c}`}
      style={color ? { color: `color-mix(in srgb, ${color} var(--map-label-saturation), var(--color-fg))` } : undefined}
      className={cx(
        "cursor-default xl:pl-1.5 max-xl:grid max-xl:aspect-square max-xl:place-items-center",
        !printed && "invisible",
        lit === c && "bg-fg !text-bg",
      )}
    >
      <span className="pointer-events-none xl:hidden">{word === "cloud" ? "?" : word[0]}</span>
      <span className="pointer-events-none max-xl:hidden">{word}</span>
    </span>
  ));
});

export default function Docs() {
  const [still] = useState(prefersReducedMotion);
  const [ran, setRan] = useState(still ? COMMANDS.length : 0);
  const [printed, setPrinted] = useState(still ? ROWS.length : 0);
  const [at, setAt] = useState(null);            // the square under the pointer, as [row, col]
  const list = useRef(null), map = useRef(null);

  // The commands run one after another; the map prints under them once it is on screen too.
  // Someone who lands on the map without passing the commands gets it straight away.
  useEffect(() => {
    if (still) return;
    const timers = [], after = (ms, fn) => timers.push(setTimeout(fn, ms));
    let listed = false, seen = false, started = false;
    const print = () => {
      if (!listed || !seen || started) return;
      started = true;
      ROWS.forEach((_, r) => after(r * ROW_MS, () => setPrinted(r + 1)));
    };
    const stops = [
      onView(list.current, () => {
        COMMANDS.forEach((_, k) => after(200 + k * TYPE_MS, () => setRan(k + 1)));
        after(200 + COMMANDS.length * TYPE_MS, () => { listed = true; print(); });
      }, 0.6),
      onView(map.current, () => {
        seen = true;
        if (list.current.getBoundingClientRect().top < 0) { listed = true; setRan(COMMANDS.length); }
        print();
      }, 0.2),
    ];
    return () => { stops.forEach((stop) => stop()); timers.forEach(clearTimeout); };
  }, [still]);

  const point = (e) => {
    const s = e.target.dataset?.at;
    setAt(s ? s.split(",").map(Number) : null);
  };

  return (
    <Section id="docs" title="Your first map in three commands.">
      <ol ref={list} className="grid gap-3 max-lg:gap-6">
        {COMMANDS.map(([head, rest], k) => <Command key={head} head={head} rest={rest} ran={k < ran} />)}
      </ol>

      <div
        ref={map}
        role="img"
        aria-label={`The Thessaly flood demo written as words: ${SQUARES} squares, each named by its land type, with the ${FLOODED} flooded ones lit up.`}
        onPointerOver={point}
        onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
        className="mt-16 grid xl:-ml-1.5 text-[clamp(10px,1.05vw,13px)] leading-[26px] text-map-label max-xl:max-w-[560px] max-xl:text-[clamp(11px,3.2vw,16px)] max-xl:leading-none max-lg:mt-14"
        style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
      >
        {ROWS.map((_, r) => <MapRow key={r} r={r} printed={r < printed} lit={at?.[0] === r ? at[1] : null} />)}
      </div>

      <div className="mt-10 flex items-start justify-between gap-x-10 gap-y-7 max-md:flex-col">
        <p className="max-w-[46ch] text-pretty text-[17px] leading-[1.55] font-light text-muted">
          {at
            ? <span className="text-fg">{ROWS[at[0]][at[1]].says}</span>
            : <>This is the Thessaly flood demo, one <span className="xl:hidden">letter</span><span className="max-xl:hidden">word</span> for each 640-metre square. Color marks flooded tiles.</>}
        </p>
        <Ghost href={DOCS} className="flex-none">Read the docs</Ghost>
      </div>
    </Section>
  );
}
