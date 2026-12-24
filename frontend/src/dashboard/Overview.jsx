import { useState } from "react";
import { SLOW_SERVER } from "./api";
import { area } from "./land";
import { EventHeader, HitList, Split, predictionWarning } from "./parts";
import Sheets from "./Sheets";
import MapAttribution, { TerrainAttribution } from "./MapAttribution";

export default function Overview({ analysis, layers, ask }) {
  const { preset, word, result, state, running, slow } = analysis;
  const [focus, setFocus] = useState(null);
  const summary = result?.summary;
  const hidden = summary?.cloud_masked_km2 ?? 0;

  return (
    <div className="mx-auto flex h-dvh min-h-[720px] max-w-[1480px] flex-col px-8 pt-7 pb-7 max-lg:h-auto max-lg:px-5 max-lg:pt-20">
      <EventHeader
        preset={preset}
        presets={analysis.presets}
        running={running}
        action={state === "failed" ? "Try again" : undefined}
        ask={ask}
        onPick={(id) => { setFocus(null); analysis.pick(id); }}
        onRun={() => { setFocus(null); analysis.analyse(); }}
      />

      <div className="relative min-h-0 flex-1 max-lg:mt-6 max-lg:h-[min(104vw,620px)] max-lg:flex-none">
        <div className="absolute inset-0 lg:right-[220px]">
          <Sheets key={preset.id} preset={preset} result={result} running={running} layers={layers} focus={focus} word={word} />
        </div>
        {result && (
          <div className="absolute top-1/2 right-0 w-[196px] -translate-y-1/2 max-lg:hidden">
            <HitList key={result.run} result={result} layers={layers} focus={focus} setFocus={setFocus} />
          </div>
        )}
      </div>

      <section aria-label="Results" className="max-lg:mt-8">
        <div className="flex min-h-[52px] items-end justify-between gap-x-10 gap-y-3 max-md:flex-col max-md:items-start">
          <p role="status">
            {result ? (
              <span key={result.run} className="block animate-rise text-[52px] leading-none font-light tracking-[-0.045em] tabular-nums motion-reduce:animate-none max-md:text-[44px] md:whitespace-nowrap">
                {area(summary.affected_km2)} <span className="text-muted">{word}</span>
              </span>
            ) : (
              <span className="text-[18px] leading-[1.5] font-light">
                {state === "failed" ? analysis.error
                  : slow ? SLOW_SERVER
                  : running ? "Comparing the two sheets…"
                  : "The ground before, and after. Run the analysis to see what was hit."}
              </span>
            )}
          </p>
          <p className="text-right text-[13px] leading-[1.6] text-muted max-md:text-left">
            {result && (
              <span className="block">
                {area(summary.total_km2 - hidden, { whole: true })} checked{hidden > 0 && `, ${area(hidden)} under cloud`}
              </span>
            )}
            <span className="block">Schematic tile grid</span>
            {result && <span className="block">{result.model.toUpperCase()} · {Math.round(result.timing.ml_ms)} ms inference</span>}
            {predictionWarning(result)}
            <span className="block text-[11px]"><MapAttribution />, <TerrainAttribution /></span>
          </p>
        </div>
        <div className="mt-4 h-5">
          {result && <Split key={result.run} lines={result.brief.lines} focus={focus} setFocus={setFocus} />}
        </div>
        {result && (
          <div className="mt-6 lg:hidden">
            <HitList key={result.run} result={result} layers={layers} focus={focus} setFocus={setFocus} />
          </div>
        )}
      </section>
    </div>
  );
}
