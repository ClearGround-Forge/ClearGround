import { cx } from "../../theme";

const COLUMN = "mx-auto max-w-[1200px] px-8 max-lg:px-5";

// A titled section: one heading, then the thing it shows. `aside` sits across from the heading;
// `wide` lets the thing run the full width of the page while the heading keeps its column.
export function Section({ id, title, aside, wide, className, children }) {
  const titleId = `${id}-title`;
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={cx("scroll-mt-[calc(var(--nav-h)+24px)] pb-40 max-lg:pb-30", !wide && COLUMN, className)}
    >
      <div className={cx("flex items-end justify-between gap-x-10 gap-y-6 pb-14 max-lg:pb-10 max-md:flex-col max-md:items-start", wide && COLUMN)}>
        <h2 id={titleId} className="m-0 max-w-[18ch] text-balance text-[clamp(30px,3.4vw,44px)] leading-[1.08] font-light tracking-[-0.035em]">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
