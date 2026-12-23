// The choices on the Settings and Models pages, remembered in this browser
import { useSyncExternalStore } from "react";

const KEY = "cg:settings";
export const CHOICES = {
  unit: ["km2", "ha", "acres"],
  coords: ["decimal", "dms"],
  model: ["int8", "fp32"],
};
// The first choice of each is the default. Anything saved that no longer exists falls back to it.
const valid = (saved) => ({
  ...Object.fromEntries(Object.entries(CHOICES).map(([key, all]) => [
    key, all.includes(saved?.[key]) ? saved[key] : all[0],
  ])),
  event: typeof saved?.event === "string" ? saved.event : null,
});
const load = () => { try { return valid(JSON.parse(localStorage.getItem(KEY))); } catch { return valid(); } };

let now = load();
const listeners = new Set();
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export const getSettings = () => now;
export const useSettings = () => useSyncExternalStore(subscribe, getSettings);
export function saveSettings(change) {
  now = valid({ ...now, ...change });
  try { localStorage.setItem(KEY, JSON.stringify(now)); } catch {}
  listeners.forEach((fn) => fn());
}
