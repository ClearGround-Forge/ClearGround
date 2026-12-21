import { cx } from "../theme";

const CTA_SIZES = {
  sm: "h-9 px-4 text-[14px]",
  md: "h-10 px-4 text-[14px]",
  lg: "h-11 px-5 text-[15px]",
  block: "h-12 justify-center px-4 text-[16px]",
};

// The one solid white button. A link when it has an href, a real button when it doesn't.
export function Cta({ size = "sm", className, ...props }) {
  const Tag = props.href ? "a" : "button";
  return (
    <Tag
      type={props.href ? undefined : "button"}
      {...props}
      className={cx(
        "inline-flex cursor-pointer items-center whitespace-nowrap rounded-lg bg-fg font-medium text-bg",
        "[transition:opacity_160ms_ease,scale_140ms_var(--ease-brand)] hover:opacity-86 active:scale-97",
        CTA_SIZES[size],
        className,
      )}
    />
  );
}

export function Ghost({ className, ...props }) {
  return (
    <a
      {...props}
      className={cx(
        "inline-flex h-11 items-center rounded-lg border border-white/18 px-5 text-[15px] font-normal",
        "[transition:border-color_160ms_ease,scale_140ms_var(--ease-brand)] hover:border-white/50 active:scale-97",
        className,
      )}
    />
  );
}
