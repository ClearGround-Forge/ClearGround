import { cx } from "../../theme";

// A titled section: big heading on the left, a short paragraph on the right.
export function Section({ id, title, intro, className, children }) {
  const titleId = `${id}-title`;
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={cx("mx-auto max-w-[1200px] scroll-mt-[calc(var(--nav-h)+24px)] px-8 pb-40 max-lg:px-5 max-lg:pb-30", className)}
    >
      <div className="grid grid-cols-[1fr_1fr] items-end gap-x-16 gap-y-6 pb-18 max-lg:grid-cols-1 max-lg:pb-12">
        <h2 id={titleId} className="m-0 max-w-[13ch] text-[clamp(30px,3.4vw,44px)] leading-[1.08] font-light tracking-[-0.035em]">
          {title}
        </h2>
        <p className="m-0 max-w-[46ch] text-[17px] leading-[1.6] font-light text-pretty text-muted">{intro}</p>
      </div>
      {children}
    </section>
  );
}
