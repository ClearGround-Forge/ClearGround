import { cx } from "../../theme";

// Picks one of a few views. `options` is [key, label] pairs.
export function Switch({ label, options, value, onPick }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-none gap-0.5 rounded-[10px] border border-white/16 p-[3px]">
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onPick(key)}
          className={cx(
            "h-[34px] rounded-[7px] px-3.5 text-[14px] leading-none transition-colors duration-160",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg",
            value === key ? "cursor-default bg-fg text-bg" : "cursor-pointer text-muted hover:text-fg",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
