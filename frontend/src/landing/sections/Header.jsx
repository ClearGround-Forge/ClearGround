import { useEffect, useState } from "react";
import { Logo } from "../../components/Logo";
import { Cta } from "../../components/Buttons";
import { cx } from "../../theme";

export const NAV = [
  ["#detects", "What it detects"],
  ["#how", "How it works"],
  ["#watch", "Every pass"],
  ["#docs", "Docs"],
];
const MAP = `${import.meta.env.BASE_URL}dashboard.html#map`;

export default function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(null);

  // The bar turns solid once the page moves, and the section on screen turns white
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      setScrolled(scrollY > 4);
      const passed = (el) => el.getBoundingClientRect().top <= innerHeight * 0.45;
      const ended = passed(document.getElementById("end-title").closest("section"));
      setCurrent(ended ? null : NAV.findLast(([href]) => passed(document.querySelector(href)))?.[0] ?? null);
    };
    const wake = () => { frame ||= requestAnimationFrame(read); };
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", wake);
    read();
    return () => { cancelAnimationFrame(frame); removeEventListener("scroll", wake); removeEventListener("resize", wake); };
  }, []);

  // Mobile menu: lock the page, close on Escape and when the window gets wide again
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") { setOpen(false); document.getElementById("menu-btn")?.focus(); } };
    const wide = matchMedia("(min-width: 861px)");
    const onWide = (e) => { if (e.matches) setOpen(false); };
    addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => { removeEventListener("keydown", onKey); wide.removeEventListener("change", onWide); };
  }, [open]);

  return (
    <header className={cx("sticky top-0 z-50 transition-[background-color] duration-200", scrolled || open ? "bg-bg" : "bg-transparent")}>
      <nav aria-label="Main" className="mx-auto grid h-(--nav-h) max-w-[1200px] grid-cols-[1fr_auto_1fr] items-center px-8 text-[14px] max-lg:grid-cols-[1fr_auto] max-lg:px-5">
        <a href="#" aria-label="ClearGround home" className="group inline-flex items-center gap-3 justify-self-start">
          <Logo className="w-[34px]" />
          <span className="text-[17px] leading-none font-normal tracking-[-0.01em]">ClearGround</span>
        </a>

        <ul className="flex gap-9 max-lg:hidden">
          {NAV.map(([href, label]) => (
            <li key={href}>
              <a
                href={href}
                aria-current={current === href ? "true" : undefined}
                className="-my-3 block py-3 text-muted transition-colors duration-160 hover:text-fg aria-[current=true]:text-fg"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>

        <a href={MAP} className="-my-3 justify-self-end py-3 transition-opacity duration-160 hover:opacity-70 max-lg:hidden">Open the map</a>
        <button
          id="menu-btn"
          type="button"
          aria-expanded={open}
          aria-controls="panel"
          onClick={() => setOpen(!open)}
          className="-mr-3 hidden h-11 cursor-pointer items-center px-3 text-[15px] leading-none font-normal text-fg max-lg:inline-flex"
        >
          {open ? "Close" : "Menu"}
        </button>
      </nav>

      <div
        id="panel"
        className={cx(
          "fixed inset-x-0 top-(--nav-h) bottom-0 flex-col justify-between overflow-y-auto bg-bg px-5 pt-6 pb-8",
          open ? "hidden max-lg:flex" : "hidden",
        )}
      >
        <ul>
          {NAV.map(([href, label]) => (
            <li key={href}>
              <a
                href={href}
                aria-current={current === href ? "true" : undefined}
                onClick={() => setOpen(false)}
                className="block py-2.5 text-[clamp(36px,11vw,56px)] leading-[1.1] font-light tracking-[-0.045em] text-muted aria-[current=true]:text-fg"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
        <Cta href={MAP} size="block" className="mt-8">Open the map</Cta>
      </div>
    </header>
  );
}
