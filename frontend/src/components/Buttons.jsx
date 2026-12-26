import { cx } from "../theme";

const CTA_SIZES = {
  sm: "h-9 px-4 text-[14px]",
  md: "h-10 px-4 text-[14px]",
  lg: "h-11 px-5 text-[15px]",
  block: "h-12 justify-center px-4 text-[16px]",
};

// The solid call to action. A link when it has an href, a button otherwise.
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

// The outlined button that sits beside a Cta
export function Quiet({ className, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "h-10 cursor-pointer whitespace-nowrap rounded-lg border border-fg/18 bg-bg px-4 text-[14px]",
        "[transition:border-color_160ms_ease,scale_140ms_var(--ease-brand)] hover:border-fg/50 active:scale-97 aria-expanded:border-fg/50",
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
        "inline-flex h-11 items-center rounded-lg border border-fg/18 px-5 text-[15px] font-normal",
        "[transition:border-color_160ms_ease,scale_140ms_var(--ease-brand)] hover:border-fg/50 active:scale-97",
        className,
      )}
    />
  );
}
