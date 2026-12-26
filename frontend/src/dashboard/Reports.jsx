import { useEffect, useMemo } from "react";
import { Quiet } from "../components/Buttons";
import { Logo } from "../components/Logo";
import { cx } from "../theme";
import { SLOW_SERVER } from "./api";
import { downloadGeojson, downloadTriage } from "./exports";
import { firstPlaces } from "./firstPlaces";
import { area, colorOf, day, mapsUrl, spot } from "./land";
import PaperMap from "./PaperMap";
import { EventHeader, predictionWarning } from "./parts";

const URGENCY = { high: "High", medium: "Medium", low: "Low", info: "For information" };

const Swatch = ({ land }) => <span aria-hidden="true" className="mr-2 inline-block size-2" style={{ background: colorOf(land) }} />;

// A plain ruled table. The first column takes the room, the rest sit to the right.
function Table({ title, head, rows, className }) {
  return (
    <section className={cx("break-inside-avoid", className)}>
      <h3 className="mb-2 text-[15px] font-medium print:mb-1 print:text-[14px]">{title}</h3>
      <table className="w-full border-collapse text-left tabular-nums">
        <thead className="text-[12px] text-[#666]">
          <tr>{head.map((h, i) => <th key={h} scope="col" className={cx("pb-1.5 font-normal print:pb-1", i && "pl-4 text-right")}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(([key, ...cells]) => (
            <tr key={key} className="border-t border-black/12">
              {cells.map((cell, i) => <td key={i} className={cx("py-[7px] print:py-[3.5px]", i && "pl-4 text-right whitespace-nowrap")}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// The same sheet on screen and on paper. Print shortens the entrance instead of removing it,
// because removing it would play it again when the print window closes.
function Paper({ preset, word, result }) {
  const places = useMemo(() => firstPlaces(result), [result]);
  const { summary, brief, receipts } = result;
  const hidden = summary.cloud_masked_km2, checked = summary.total_km2 - hidden;
  const warning = predictionWarning(result);

  return (
    <article
      aria-label={`Report: ${preset.name}`}
      className="@container mx-auto w-full max-w-[840px] animate-feed bg-white px-14 py-12 text-[13px] leading-[1.5] text-[#111] [print-color-adjust:exact] motion-reduce:animate-none max-md:px-5 max-md:py-7 print:max-w-none print:p-0 print:[animation-duration:0s] print:text-[12px]"
    >
      <div className="flex items-center justify-between gap-4 border-b border-black pb-3">
        <span className="flex items-center gap-2 text-[14px]"><Logo strokeWidth={40} className="w-[22px]" />ClearGround</span>
        {warning && <strong className="text-right font-medium">{warning}</strong>}
      </div>

      <h2 className="mt-7 text-[18px] font-normal print:mt-4">{preset.name}</h2>
      <p className="mt-1 text-[46px] leading-none font-light tracking-[-0.045em] tabular-nums max-md:text-[38px]">
        {area(summary.affected_km2)} {word}
      </p>
      <p className="mt-4 max-w-[62ch] text-[14px] print:mt-3 print:text-[13px]">
        Between {day(preset.before_date)} and {day(preset.after_date)}. That is {checked > 0 ? Math.round((summary.affected_km2 / checked) * 100) : 0}% of the {area(checked, { whole: true })} checked.
        {hidden > 0 && ` Another ${area(hidden)} was hidden by cloud and still needs checking.`}
      </p>

      <div className="mt-7 grid grid-cols-[1.15fr_1fr] items-start gap-9 @max-[600px]:grid-cols-1 print:mt-4 print:grid-cols-[0.82fr_1fr]">
        <figure className="break-inside-avoid">
          <PaperMap preset={preset} result={result} places={places} />
          <figcaption className="mt-2 text-[12px] text-[#666]">
            North is up. Bigger squares were hit harder.{hidden > 0 && " Striped squares were under cloud."}
          </figcaption>
        </figure>
        {brief.lines.length > 0 ? (
          <Table
            title="What was hit"
            head={["Land type", "Urgency", "Area"]}
            rows={brief.lines.map((l) => [l.land_cover, <><Swatch land={l.land_cover} />{l.land_cover}</>, URGENCY[l.priority], area(l.affected_km2)])}
          />
        ) : <p className="text-[14px]">No damage was found in the area that was checked.</p>}
      </div>

      {places.length > 0 && (
        <Table
          className="mt-8 print:mt-5"
          title="Check these places first"
          head={["Place on the map", "Area", "Latitude, longitude"]}
          rows={places.map((p, i) => [
            p.id,
            <><span className="mr-2.5 inline-flex size-[18px] items-center justify-center rounded-full bg-[#111] text-[11px] leading-none text-white">{i + 1}</span>{p.group}</>,
            area(p.affected_km2),
            // On paper only the coordinates show, but in a saved PDF they still open the map
            <a href={mapsUrl(p.at)} target="_blank" rel="noreferrer" className="group">
              {spot(p.at)}{" "}
              <span className="ml-2 underline decoration-black/30 underline-offset-4 group-hover:decoration-black @max-[600px]:ml-0 @max-[600px]:block print:hidden">Open in Maps</span>
            </a>,
          ])}
        />
      )}

      <Table
        className="mt-8 print:mt-5"
        title="Satellite images used"
        head={["Sentinel-2", "Scene ID", "Cloud in image"]}
        rows={["before", "after"].map((k) => {
          const r = receipts[k];
          return [k, k === "before" ? "Before" : "After", <span className="whitespace-normal wrap-anywhere">{r.scene_id || "Unavailable"}</span>, r.mgrs_tile ? `${r.scene_cloud_pct}%` : "Unavailable"];
        })}
      />

      <p className="mt-6 max-w-[80ch] text-[12px] text-[#666] print:mt-4">
        Land cover classified by the {result.model === "fp32" ? "full" : "small"} model. Confirm on the ground before acting.
        {" "}Urgency follows the land type, not how badly each place was hit.
      </p>
    </article>
  );
}

export default function Reports({ analysis, ask }) {
  const { preset, word, result, state, running, slow } = analysis;

  // The browser suggests the page title as the PDF's file name
  useEffect(() => {
    const title = document.title;
    const before = () => { document.title = `ClearGround report - ${preset.name}`; };
    const after = () => { document.title = title; };
    addEventListener("beforeprint", before);
    addEventListener("afterprint", after);
    return () => { after(); removeEventListener("beforeprint", before); removeEventListener("afterprint", after); };
  }, [preset.name]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1480px] flex-col px-8 pt-7 pb-14 max-lg:px-5 max-lg:pt-20 print:block print:min-h-0 print:p-0">
      <EventHeader
        preset={preset}
        presets={analysis.presets}
        running={running}
        ask={<>
          {ask}
          {result && <>
            <Quiet onClick={() => downloadGeojson(preset, result)}>Download GeoJSON</Quiet>
            <Quiet onClick={() => downloadTriage(preset, result)}>Export triage CSV</Quiet>
          </>}
        </>}
        onPick={analysis.pick}
        onRun={result ? () => print() : analysis.analyse}
        action={result ? "Print or save PDF" : state === "failed" ? "Try again" : undefined}
        className="print:hidden"
      />
      <p role="status" className={cx(result ? "sr-only" : "m-auto py-20 text-center text-[18px] leading-[1.5] font-light", "print:hidden")}>
        {result ? "The report is ready."
          : state === "failed" ? analysis.error
          : slow ? SLOW_SERVER
          : running ? "Writing the report…"
          : "Run the analysis to write this event’s report."}
      </p>
      {result && <div className="mt-9 print:mt-0"><Paper key={result.run} preset={preset} word={word} result={result} /></div>}
    </div>
  );
}
