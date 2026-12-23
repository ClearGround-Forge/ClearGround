import { toggleTheme, useTheme } from "../appearance";

export function ThemeToggle({ className, children }) {
  const dark = useTheme() === "dark";
  const label = dark ? "Switch to light theme" : "Switch to dark theme";

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={toggleTheme}
      className={className ?? "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-fg/8"}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="block size-[18px] flex-none">
        {dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2m0 15v2m9.5-9.5h-2m-15 0h-2m16.2-6.7-1.4 1.4M6.7 17.3l-1.4 1.4m13.4 0-1.4-1.4M6.7 6.7 5.3 5.3" /></>
          : <path d="M20.8 14.4A9.1 9.1 0 0 1 9.6 3.2a9.1 9.1 0 1 0 11.2 11.2Z" />}
      </svg>
      {children?.(dark ? "Light theme" : "Dark theme")}
    </button>
  );
}
