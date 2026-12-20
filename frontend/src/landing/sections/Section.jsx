import { cx } from "../../theme";

// A titled section: one heading, then the thing it shows.
export function Section({ id, title, className, children }) {
  const titleId = `${id}-title`;
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={cx("mx-auto max-w-[1200px] scroll-mt-[calc(var(--nav-h)+24px)] px-8 pb-40 max-lg:px-5 max-lg:pb-30", className)}
    >
      <h2 id={titleId} className="m-0 max-w-[18ch] pb-14 text-balance text-[clamp(30px,3.4vw,44px)] leading-[1.08] font-light tracking-[-0.035em] max-lg:pb-10">
        {title}
      </h2>
      {children}
    </section>
  );
}
