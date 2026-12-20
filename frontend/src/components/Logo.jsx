import { cx } from "../theme";

// The ClearGround mark. Put `group` on the parent link: the top sheet lifts on hover.
export function Logo({ strokeWidth = 28, className }) {
  return (
    <svg viewBox="40 45 880 545" fill="none" aria-hidden="true" className={cx("block h-auto flex-none overflow-visible", className)}>
      <path
        d="M160 372.6 L95.4 406.4 Q60 425 97.7 438.3 L432.3 556.7 Q470 570 505.4 551.4 L864.6 363.6 Q900 345 862.3 331.7 L800 309.7"
        stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      />
      <g className="transition-transform duration-320 ease-brand group-hover:-translate-y-[14px]">
        <path
          d="M200 339.5 C300 325 390 322 440 285 C490 248 520 212 590 210 C700 207 790 222 862.3 196.7 Q900 210 864.6 228.6 L505.4 416.4 Q470 435 432.3 421.7 Z"
          fill="currentColor"
        />
        <path
          d="M97.7 303.3 Q60 290 95.4 271.4 L454.6 83.6 Q490 65 527.7 78.3 L862.3 196.7 Q900 210 864.6 228.6 L505.4 416.4 Q470 435 432.3 421.7 Z"
          stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
