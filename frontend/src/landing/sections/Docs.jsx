import { useEffect, useRef, useState } from "react";
import { Section } from "./Section";
import { cx, onView, prefersReducedMotion } from "../../theme";

const K = {
  water: "text-water", homes: "text-homes", roads: "text-roads", crops: "text-crops", forest: "text-forest",
};
const B = ({ k, children }) => <b className={cx("[font-weight:inherit]", K[k])}>{children}</b>;

// The example run: commands are white with a $ prompt, output is grey
const LINES = [
  { cmd: "pip install clearground" },
  { cmd: "clearground fetch valley.geojson --dates 2026-10-28 2026-11-02" },
  { cmd: "clearground map --event flood" },
  { out: "  Reading 2 Sentinel-2 images ......... done" },
  { out: <>  Finding water ....................... <B k="water">3.1 km² under water</B></> },
  { out: "  Naming what is under it ............. done in 24 s, 8 CPU cores" },
  { out: " " },
  { res: <>  <B k="homes">Homes</B> 412    <B k="roads">Roads</B> 18 km    <B k="crops">Crops</B> 1,240 ha    <B k="forest">Forest</B> 96 ha</> },
  { out: "  Saved valley-flood.geojson and valley-flood.tif" },
];

const GUIDES = [
  ["Quickstart", "Install it and make your first map in ten minutes."],
  ["Picking dates", "Choose before and after images the clouds have not covered."],
  ["Floods, fires and storms", "What each event type measures and when to use it."],
  ["Reading the results", "Open the map files in QGIS, Google Earth or a phone."],
  ["Accuracy and limits", "Where the model gets it wrong and how to check it."],
];

function Terminal() {
  const pre = useRef(null);
  const [visible, setVisible] = useState(() => (prefersReducedMotion() ? LINES.length : 0));
  const [copyLabel, setCopyLabel] = useState("Copy commands");
  const copyTimer = useRef(0);

  // The example run plays once, line by line, when it comes into view
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const timers = [];
    const stop = onView(pre.current, () => {
      let at = 250;
      LINES.forEach((l, k) => {
        timers.push(setTimeout(() => setVisible((v) => Math.max(v, k + 1)), at));
        at += l.cmd ? 420 : 200;
      });
    }, 0.5);
    return () => { stop(); timers.forEach(clearTimeout); clearTimeout(copyTimer.current); };
  }, []);

  const copy = async () => {
    const text = LINES.filter((l) => l.cmd).map((l) => l.cmd).join("\n");
    try { await navigator.clipboard.writeText(text); setCopyLabel("Copied"); }
    catch { setCopyLabel("Select the text to copy"); }
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopyLabel("Copy commands"), 1800);
  };

  return (
    <div className="surface p-7 max-lg:p-4">
      <div className="glass overflow-hidden rounded-2xl">
        <div className="flex h-[46px] items-center justify-between border-b border-hair pr-2 pl-[18px] text-[13px] text-muted">
          <span>Example run, valley flood</span>
          <button
            type="button"
            onClick={copy}
            className="h-[30px] cursor-pointer rounded-[7px] border border-white/16 px-3 text-[13px] leading-none text-fg [transition:border-color_160ms_ease,scale_140ms_var(--ease-brand)] hover:border-white/50 active:scale-97"
          >
            {copyLabel}
          </button>
        </div>
        <pre ref={pre} className="overflow-x-auto px-5 pt-[22px] pb-[26px] font-mono text-[13px] leading-[1.8] text-muted max-lg:px-4 max-lg:pt-[18px] max-lg:pb-[22px] max-lg:text-[12px]">
          <code>
            {LINES.map((l, k) => (
              <span
                key={k}
                className={cx(
                  "block min-h-[1.8em] transition-opacity duration-260",
                  k >= visible && "opacity-0",
                  l.cmd && "text-fg before:text-muted before:content-['$_']",
                  l.res && "text-fg",
                )}
              >
                {l.cmd ?? l.res ?? l.out}
              </span>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}

export default function Docs() {
  return (
    <Section
      id="docs"
      title="Your first map in three commands."
      intro="ClearGround runs on Windows, macOS and Linux with Python 3.10 or newer. Draw the area you care about, give it two dates, and it does the rest."
    >
      <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start gap-16 max-lg:grid-cols-1 max-lg:gap-12">
        <Terminal />
        <ul>
          {GUIDES.map(([title, text], k) => (
            <li key={title}>
              <a href="#" className={cx("group block border-t border-hair py-5", k === GUIDES.length - 1 && "border-b")}>
                <strong className="block text-[17px] font-normal tracking-[-0.01em]">{title}</strong>
                <span className="mt-1 block text-[15px] leading-[1.55] font-light text-muted transition-colors duration-160 group-hover:text-[#c4c4c4]">
                  {text}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
