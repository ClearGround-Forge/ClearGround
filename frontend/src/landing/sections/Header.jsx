import { useEffect, useState } from "react";
import { Logo } from "../../components/Logo";
import { Cta } from "../../components/Buttons";
import { ThemeToggle } from "../../components/ThemeToggle";
import { cx } from "../../theme";
import { DASHBOARD, HOME, SECTIONS, siteLinks } from "../navigation";

const MAP = `${DASHBOARD}#map`;

export default function Header({ page = HOME }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(null);
  const links = siteLinks(page);
  const currentLink = (href) => {
    if (page === href) return "page";
    if (current === href) return "location";
  };

  // The bar turns solid once the page moves, and highlights the current section
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      setScrolled(scrollY > 4);
      if (page !== HOME) return;
      const passed = (el) => el.getBoundingClientRect().top <= innerHeight * 0.45;
      const ended = passed(document.getElementById("end-title").closest("section"));
      setCurrent(ended ? null : SECTIONS.findLast(([href]) => passed(document.querySelector(href)))?.[0] ?? null);
    };
    const wake = () => { frame ||= requestAnimationFrame(read); };
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", wake);
    wake();
    return () => { cancelAnimationFrame(frame); removeEventListener("scroll", wake); removeEventListener("resize", wake); };
  }, [page]);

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
        <a href={page === HOME ? "#" : HOME} aria-label="ClearGround home" className="group inline-flex items-center gap-3 justify-self-start">
          <Logo className="w-[34px]" />
          <span className="text-[17px] leading-none font-normal tracking-[-0.01em]">ClearGround</span>
        </a>

        <ul className="flex gap-9 max-lg:hidden">
          {links.map(([href, label]) => (
            <li key={href}>
              <a
                href={href}
                aria-current={currentLink(href)}
                className="-my-3 block py-3 text-muted transition-colors duration-160 hover:text-fg aria-[current]:text-fg"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2 justify-self-end">
          <a href={MAP} className="-my-3 py-3 whitespace-nowrap transition-opacity duration-160 hover:opacity-70 max-lg:hidden">Open the map</a>
          <ThemeToggle />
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
        </div>
      </nav>

      <div
        id="panel"
        className={cx(
          "fixed inset-x-0 top-(--nav-h) bottom-0 flex-col justify-between overflow-y-auto bg-bg px-5 pt-6 pb-8",
          open ? "hidden max-lg:flex" : "hidden",
        )}
      >
        <ul>
          {links.map(([href, label]) => (
            <li key={href}>
              <a
                href={href}
                aria-current={currentLink(href)}
                onClick={() => setOpen(false)}
                className="block py-2.5 text-[clamp(36px,11vw,56px)] leading-[1.1] font-light tracking-[-0.045em] text-muted aria-[current]:text-fg"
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
