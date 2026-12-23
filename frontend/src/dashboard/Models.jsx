import { useEffect, useRef, useState } from "react";
import { Cta } from "../components/Buttons";
import { cx, prefersReducedMotion } from "../theme";
import { colorOf } from "./land";
import { BATCH, LAND_SCORES, MODELS, TEST_PHOTOS } from "./modelFacts";

const COLS = 75, ROWS = TEST_PHOTOS / COLS;
const [full, small] = MODELS;
const times = (n) => Number(n.toFixed(1));
const [slipsMost] = Object.entries(LAND_SCORES).sort((a, b) => a[1] - b[1]);
const widestGap = 1 - slipsMost[1];

// Steady scatter: the same photos stay dark on every visit
const scatter = (i, seed) => {
  const x = Math.sin((i + 1) * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const SHADE = Array.from({ length: TEST_PHOTOS }, (_, i) => 0.5 + scatter(i, 1) * 0.42);
const missed = ({ wrong }) => new Set(
  Array.from({ length: TEST_PHOTOS }, (_, i) => i).sort((a, b) => scatter(a, 2) - scatter(b, 2)).slice(0, wrong),
);

// The test photos as one sheet, read a batch at a time at the model's measured speed
function TestSheet({ model, race }) {
  const canvas = useRef(null);

  useEffect(() => {
    const el = canvas.current, ctx = el.getContext("2d"), dark = missed(model);
    const start = prefersReducedMotion() ? -Infinity : performance.now() + 500;
    let frame = 0, drawn = -1;

    const draw = (read) => {
      drawn = read;
      const pitch = el.width / COLS, gap = Math.max(1, Math.round(pitch * 0.2));
      ctx.clearRect(0, 0, el.width, el.height);
      for (let i = 0; i < TEST_PHOTOS; i++) {
        const x = Math.round((i % COLS) * pitch), y = Math.round(Math.floor(i / COLS) * pitch);
        const w = Math.round(((i % COLS) + 1) * pitch) - x - gap, h = Math.round((Math.floor(i / COLS) + 1) * pitch) - y - gap;
        ctx.fillStyle = `rgb(255 255 255 / ${i >= read ? 0.13 : dark.has(i) ? 0 : SHADE[i]})`;
        ctx.fillRect(x, y, w, h);
      }
    };
    const tick = (now) => {
      const read = Math.min(TEST_PHOTOS, Math.max(0, Math.floor((now - start) / model.batch_ms)) * BATCH);
      if (read !== drawn) draw(read);
      if (read < TEST_PHOTOS) frame = requestAnimationFrame(tick);
    };
    const fit = new ResizeObserver(() => {
      const dpr = Math.min(devicePixelRatio || 1, 3);
      el.width = Math.round(el.clientWidth * dpr);
      el.height = Math.round((el.width * ROWS) / COLS);
      draw(Math.max(0, drawn));
    });
    fit.observe(el);
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); fit.disconnect(); };
  }, [model, race]);

  return <canvas ref={canvas} aria-hidden="true" className="block w-full max-md:w-(--w)" style={{ aspectRatio: `${COLS} / ${ROWS}` }} />;
}

function Model({ model, race, picked, onPick }) {
  const facts = [
    ["File", `${model.size_mb.toFixed(1)} MB`],
    ["One event, 400 tiles", `${((model.tile_ms * 400) / 1000).toFixed(1)} s`],
    ["Test photos wrong", `${model.wrong} of ${TEST_PHOTOS.toLocaleString("en-GB")}`],
  ];
  return (
    // Widths follow the file sizes, so the sheets' areas do too: the columns side by side, the sheets alone on a phone
    <label
      className="group flex min-w-0 cursor-pointer flex-col justify-end rounded-md has-focus-visible:outline-[1.5px] has-focus-visible:outline-offset-8 has-focus-visible:outline-fg"
      style={{ flex: `${Math.sqrt(model.size_mb)} 1 0`, "--w": `${Math.sqrt(model.size_mb / full.size_mb) * 100}%` }}
    >
      <TestSheet model={model} race={race} />
      <span className="mt-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
        <span className="text-[20px] leading-tight font-light tracking-[-0.02em]">{model.name} <span className="text-[13px] text-muted">{model.id.toUpperCase()}</span></span>
        <span className={cx("flex items-center gap-2 text-[13px] transition-colors duration-160", picked ? "text-fg" : "text-muted group-hover:text-fg")}>
          <input
            type="radio" name="model" checked={picked} onChange={() => onPick(model.id)}
            aria-label={`${model.name} (${model.id.toUpperCase()})`} className="size-3.5 cursor-pointer appearance-none rounded-full border border-current outline-none checked:border-4"
          />
          <span aria-hidden="true">{picked ? "In use" : "Use this one"}</span>
        </span>
      </span>
      <span className="mt-3 block text-[13px] leading-[1.6] tabular-nums">
        {facts.map(([name, value]) => (
          <span key={name} className="flex flex-wrap justify-between gap-x-4 border-t border-hair py-1.5">
            <span className="text-muted">{name}</span>{value}
          </span>
        ))}
      </span>
    </label>
  );
}

export default function Models({ analysis }) {
  const { model, preset, result, running, state, error, switchModel } = analysis;
  const [race, setRace] = useState(0);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1480px] flex-col px-8 py-7 max-lg:px-5 max-lg:pt-20">
      <header className="flex items-start justify-between gap-x-8 gap-y-5 max-md:flex-col max-md:items-stretch">
        <div>
          <h1 className="text-[26px] leading-tight font-light tracking-[-0.025em] max-md:text-[22px]">Models</h1>
          <p className="mt-1.5 max-w-[112ch] text-balance text-muted">
            The model names the land in every tile. The small one is {times(full.size_mb / small.size_mb)} times smaller and{" "}
            {times(full.batch_ms / small.batch_ms)} times faster, for {small.wrong - full.wrong} more mistakes in {TEST_PHOTOS.toLocaleString("en-GB")}.
          </p>
        </div>
        {!prefersReducedMotion() && (
          <Cta size="md" onClick={() => setRace((n) => n + 1)} className="flex-none justify-center">Race them again</Cta>
        )}
      </header>

      <fieldset className="my-auto min-w-0 py-7">
        <legend className="sr-only">Model for new runs</legend>
        <div className="flex gap-14 max-lg:gap-8 max-md:flex-col max-md:gap-12">
          {MODELS.map((m) => <Model key={m.id} model={m} race={race} picked={model === m.id} onPick={switchModel} />)}
        </div>
        <p className="mt-4 text-[13px] leading-[1.6] text-muted">
          Each square is a test photo, read at real speed. Black ones were wrong. A bigger sheet is a bigger file.
          <span className="block">Switching models runs a new analysis for {preset.name}.</span>
        </p>
        <p role="status" className="mt-3 text-[13px] text-muted">
          {running ? `Running ${model.toUpperCase()}…`
            : state === "failed" ? <>{error} <button type="button" onClick={analysis.analyse} className="cursor-pointer underline">Try again</button></>
            : result && `${result.model.toUpperCase()} inference took ${Math.round(result.timing.ml_ms)} ms · ${result.benchmarks.live.n_tiles} tiles classified`}
        </p>
      </fieldset>

      <section aria-labelledby="land-h">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
          <h2 id="land-h" className="text-[16px] font-light">It knows homes and forest best, and roads least</h2>
          <p className="text-[13px] text-muted">Score out of 100 (F1), full model. A longer line means more mix-ups.</p>
        </div>
        <ul className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(118px,1fr))] gap-x-6 gap-y-4 text-[13px] leading-[1.6] tabular-nums">
          {Object.entries(LAND_SCORES).sort((a, b) => a[1] - b[1]).map(([name, score]) => (
            <li key={name}>
              <span aria-hidden="true" className="mb-2 block h-1 origin-left animate-grow motion-reduce:animate-none" style={{ width: `${((1 - score) / widestGap) * 100}%`, background: colorOf(name) }} />
              {name}
              <span className="block text-muted">{(score * 100).toFixed(1)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[13px] leading-[1.6] text-muted">
          Measured on labelled test photos and a 4-core computer. Neither model has been checked on these events yet.
        </p>
      </section>
    </div>
  );
}
