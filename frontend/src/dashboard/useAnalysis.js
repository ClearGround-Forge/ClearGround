import { useRef, useState } from "react";
import { PRESETS, predict } from "./api";
import { getSettings } from "./choices";

const HIT = { flood: "flooded", wildfire: "burned" };
const IDLE = { result: null, state: "idle" };   // idle | running | failed

// The picked event, and the latest run of every event. The pages share both, so a run
// started on one shows on the others, and switching events never loses a result.
export function useAnalysis() {
  const [presetId, setPresetId] = useState(getSettings().event);
  const [runs, setRuns] = useState({});
  const busy = useRef(new Set());
  const count = useRef(0);

  const run = async (id) => {
    if (busy.current.has(id)) return;
    busy.current.add(id);
    const save = (entry) => setRuns((all) => ({ ...all, [id]: entry }));
    const mine = ++count.current;
    save({ result: null, state: "running" });
    try {
      save({ result: { ...(await predict(id, getSettings().model)), run: mine }, state: "idle" });
    } catch {
      save({ result: null, state: "failed" });
    }
    busy.current.delete(id);
  };

  const events = PRESETS.map((preset) => {
    const { result, state } = runs[preset.id] ?? IDLE;
    return { preset, word: HIT[preset.hazard], result, state, running: state === "running" };
  });

  return {
    ...events.find((e) => e.preset.id === presetId),
    events, run, pick: setPresetId, analyse: () => run(presetId),
  };
}
