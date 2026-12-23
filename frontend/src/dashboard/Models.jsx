import { useEffect, useState } from "react";
import { Cta } from "../components/Buttons";
import { cx } from "../theme";
import { SLOW_SERVER } from "./api";

const MODELS = [
  { id: "fp32", name: "Full model" },
  { id: "int8", name: "Small model" },
];
const ms = (value) => `${value.toFixed(2)} ms`;

function Model({ model, entry, stats, maxLatency, picked, onPick, onRetry }) {
  const { result, state, slow, error } = entry;
  const live = result?.benchmarks?.live;
  const latency = live?.total_ms;
  const facts = [
    ["Model file", stats?.size_mb != null ? `${stats.size_mb.toFixed(2)} MB` : "—"],
    ["EuroSAT test accuracy", stats?.top1_acc != null ? `${(stats.top1_acc * 100).toFixed(2)}%` : "—"],
    ["Tiles classified", live?.n_tiles ?? "—"],
    ["Inference per tile", live?.n_tiles > 0 ? ms(live.per_tile_ms) : "—"],
  ];

  return (
    <div className="min-w-0 flex-1 border-t border-hair py-5">
      <label className="group flex w-fit cursor-pointer items-center gap-3 rounded-sm has-focus-visible:outline-[1.5px] has-focus-visible:outline-offset-4">
        <input
          type="radio" name="model" checked={picked} onChange={() => onPick(model.id)}
          aria-label={`${model.name} (${model.id.toUpperCase()})`}
          className="size-3.5 cursor-pointer appearance-none rounded-full border border-current outline-none checked:border-4"
        />
        <span className={cx("text-[20px] font-light", picked ? "text-fg" : "text-muted group-hover:text-fg")}>
          {model.name} <span className="text-[13px] text-muted">{model.id.toUpperCase()}</span>
        </span>
      </label>
      <div className="mt-5 min-h-17" role="status">
        {latency != null ? (
          <>
            <p className="text-[32px] leading-none font-light tracking-tight tabular-nums">{ms(latency)}</p>
            <div aria-hidden="true" className="mt-3 h-1.5 rounded-full bg-white/10">
              <div className="h-full rounded-full bg-fg" style={{ width: `${maxLatency ? latency / maxLatency * 100 : 0}%` }} />
            </div>
          </>
        ) : state === "failed" ? (
          <p className="text-[13px] text-muted">
            {error}{" "}
            <button type="button" onClick={onRetry} className="cursor-pointer text-fg underline underline-offset-4">Try again</button>
          </p>
        ) : (
          <p className="text-[13px] text-muted">
            {result ? "The API returned no inference timing." : slow ? SLOW_SERVER
              : state === "running" ? "Measuring inference…" : "Waiting to measure inference…"}
          </p>
        )}
      </div>
      <dl className="mt-2 text-[13px] leading-[1.6] tabular-nums">
        {facts.map(([name, value]) => (
          <div key={name} className="flex flex-wrap justify-between gap-x-4 border-t border-hair py-1.5">
            <dt className="text-muted">{name}</dt><dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function Models({ analysis }) {
  const { model, preset, modelRuns, run, switchModel } = analysis;
  const { fp32, int8 } = modelRuns;
  const [measuring, setMeasuring] = useState(false);

  useEffect(() => {
    if (fp32.state === "running" || int8.state === "running") return;
    if (fp32.state === "idle" && !fp32.result) run(preset.id, "fp32");
    else if (int8.state === "idle" && !int8.result) run(preset.id, "int8");
  }, [fp32, int8, preset.id, run]);

  const measureAgain = async () => {
    setMeasuring(true);
    try {
      await run(preset.id, "fp32");
      await run(preset.id, "int8");
    } finally {
      setMeasuring(false);
    }
  };

  const busy = measuring || fp32.state === "running" || int8.state === "running";
  const latest = (fp32.result?.run ?? 0) > (int8.result?.run ?? 0) ? fp32.result : int8.result;
  const benchmarks = latest?.benchmarks;
  const hardware = benchmarks?.hardware;
  const runtime = [
    hardware?.ort_version && `ONNX Runtime ${hardware.ort_version}`,
    hardware?.cpu || hardware?.provider,
    hardware?.cpu_count != null && `${hardware.cpu_count} logical CPUs`,
  ].filter(Boolean).join(" · ");
  const fullRun = fp32.result?.benchmarks?.live;
  const smallRun = int8.result?.benchmarks?.live;
  const fullMs = fullRun?.total_ms ?? 0;
  const smallMs = smallRun?.total_ms ?? 0;
  const maxLatency = Math.max(fullMs, smallMs);
  const comparable = fullMs > 0 && smallMs > 0 && fullRun.n_tiles === smallRun.n_tiles;
  const faster = smallMs < fullMs ? "INT8" : "FP32";
  const mock = [fp32, int8].some(({ result }) => result?.warnings?.includes("MOCK DATA"));

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1480px] flex-col px-8 py-7 max-lg:px-5 max-lg:pt-20">
      <header className="flex items-start justify-between gap-x-8 gap-y-5 max-md:flex-col max-md:items-stretch">
        <div>
          <h1 className="text-[26px] leading-tight font-light tracking-[-0.025em] max-md:text-[22px]">Models</h1>
          <p className="mt-1.5 text-muted">
            Server inference for {preset.name}. Switching models runs a fresh analysis.
          </p>
        </div>
        <Cta size="md" onClick={measureAgain} disabled={busy} className="flex-none justify-center disabled:opacity-60">
          {busy ? "Measuring…" : "Measure again"}
        </Cta>
      </header>

      <fieldset className="my-auto min-w-0 py-7">
        <legend className="sr-only">Model for new runs</legend>
        <div className="flex gap-12 max-md:flex-col max-md:gap-6">
          {MODELS.map((m) => (
            <Model
              key={m.id} model={m} entry={modelRuns[m.id]} stats={benchmarks?.[m.id]} maxLatency={maxLatency}
              picked={model === m.id} onPick={switchModel} onRetry={() => run(preset.id, m.id)}
            />
          ))}
        </div>
        {!busy && !mock && comparable && fullMs !== smallMs && (
          <p className="mt-5 text-[13px] text-muted">
            {faster} ran {(maxLatency / Math.min(fullMs, smallMs)).toFixed(2)}× as fast in this comparison.
          </p>
        )}
        {runtime && <p className="mt-3 text-[13px] text-muted">{runtime}</p>}
        {mock && <p className="mt-2 text-[13px] text-muted">Demo backend</p>}
      </fieldset>
    </div>
  );
}
