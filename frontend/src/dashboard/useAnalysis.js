import { useCallback, useEffect, useRef, useState } from "react";
import { getPresets, predict } from "./api";
import { getSettings, saveSettings, useSettings } from "./choices";

const HIT = { flood: "flooded", wildfire: "burned" };
const IDLE = { result: null, state: "idle" };

export function useAnalysis() {
  const { event, model } = useSettings();
  const [picked, setPicked] = useState(null);
  const [catalog, setCatalog] = useState({ presets: [], error: null });
  const [attempt, setAttempt] = useState(0);
  const [runs, setRuns] = useState({});
  const pending = useRef(new Map());
  const count = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    getPresets(controller.signal).then((presets) => {
      if (!controller.signal.aborted) setCatalog({ presets, error: null });
    }).catch((error) => {
      if (!controller.signal.aborted) setCatalog({ presets: [], error });
    });
    return () => controller.abort();
  }, [attempt]);

  const { presets, error: presetError } = catalog;
  const presetId = presets.find((p) => p.id === (picked ?? event))?.id ?? presets[0]?.id;

  const run = useCallback(async (id, selected = getSettings().model, fresh = false) => {
    const key = `${id}:${selected}`;
    if (!fresh && pending.current.has(key)) return;
    const mine = ++count.current;
    pending.current.set(key, mine);
    const save = (entry) => setRuns((all) => ({ ...all, [key]: entry }));
    save({ result: null, state: "running" });
    try {
      const result = await predict(id, selected);
      if (pending.current.get(key) === mine) save({ result: { ...result, run: mine }, state: "idle" });
    } catch (error) {
      if (pending.current.get(key) === mine) save({ result: null, state: "failed", error: error.message });
    } finally {
      if (pending.current.get(key) === mine) pending.current.delete(key);
    }
  }, []);

  const events = presets.map((preset) => {
    const entry = runs[`${preset.id}:${model}`] ?? IDLE;
    return { ...entry, preset, word: HIT[preset.hazard], running: entry.state === "running" };
  });

  return {
    ...events.find((e) => e.preset.id === presetId),
    presets, presetError, events, model, run, pick: setPicked,
    modelRuns: {
      fp32: runs[`${presetId}:fp32`] ?? IDLE,
      int8: runs[`${presetId}:int8`] ?? IDLE,
    },
    analyse: () => run(presetId),
    switchModel(next) {
      if (next === getSettings().model) return;
      saveSettings({ model: next });
      if (presetId) run(presetId, next, true);
    },
    reloadPresets() {
      setCatalog({ presets: [], error: null });
      setAttempt((n) => n + 1);
    },
  };
}
