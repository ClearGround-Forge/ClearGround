import { useSyncExternalStore } from "react";

const KEY = "cg:theme";
const root = document.documentElement;
const listeners = new Set();
export const getTheme = () => root.dataset.theme === "light" ? "light" : "dark";

function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  root.dataset.theme = next;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "light" ? "#ffffff" : "#000000");
  listeners.forEach((listen) => listen());
}

function savedTheme() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

applyTheme(savedTheme());

window.addEventListener("storage", (event) => {
  if (event.key === KEY || event.key === null) applyTheme(savedTheme());
});

export function subscribeToTheme(listen) {
  listeners.add(listen);
  return () => listeners.delete(listen);
}

export function useTheme() {
  return useSyncExternalStore(subscribeToTheme, getTheme);
}

export function toggleTheme() {
  const next = getTheme() === "light" ? "dark" : "light";
  applyTheme(next);
  try { localStorage.setItem(KEY, next); } catch {}
}
