import { useEffect, useState } from "react";
import { Logo } from "../../components/Logo";
import { Cta } from "../../components/Buttons";
import { cx } from "../../theme";

export const NAV = [
  ["#detects", "What it detects"],
  ["#how", "How it works"],
  ["#docs", "Docs"],
];

export default function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(null);

  // Border once the page moves; the nav follows the section on screen
  useEffect(() => {
    let ticking = false;
    const spy = () => {
      ticking = false;
      setScrolled(scrollY > 4);
      const mid = innerHeight * 0.45;
      let hit = null;
      for (const [href] of NAV) {               // the last section whose top has passed the middle
        if (document.querySelector(href).getBoundingClientRect().top <= mid) hit = href;
      }
      const end = document.getElementById("end-title")?.closest("section");
      if (end && end.getBoundingClientRect().top <= mid) hit = null;
      setCurrent(hit);
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(spy); } };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", spy);
    spy();
    return () => { removeEventListener("scroll", onScroll); removeEventListener("resize", spy); };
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

  const linkProps = (href) => ({
    href,
    "aria-current": current === href ? "page" : undefined,
  });

  return (
    <header
      className={cx(
        "sticky top-0 z-50 border-b transition-[border-color,background-color] duration-200",
        scrolled ? "border-hair" : "border-transparent",
        scrolled || open ? "bg-bg" : "bg-transparent",
      )}
    >
      <nav aria-label="Main" className="mx-auto flex h-(--nav-h) max-w-[1200px] items-center gap-12 px-8 max-lg:gap-6 max-lg:px-5">
        <a href="#" aria-label="ClearGround home" className="group mr-auto inline-flex items-center gap-3">
          <Logo className="w-[38px]" />
          <span className="text-[19px] leading-none font-normal tracking-[-0.01em]">ClearGround</span>
        </a>

        <ul className="flex gap-8 max-lg:hidden">
          {NAV.map(([href, label]) => (
            <li key={href}>
              <a
                {...linkProps(href)}
                onClick={() => setCurrent(href)}
                className="text-[14px] font-normal text-muted transition-colors duration-160 hover:text-fg aria-[current=page]:text-fg"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>

        <Cta href="#map" className="max-lg:hidden">Open the map</Cta>
        <button
          id="menu-btn"
          type="button"
          aria-expanded={open}
          aria-controls="panel"
          onClick={() => setOpen(!open)}
          className="hidden h-9 cursor-pointer items-center p-0 text-[15px] leading-none font-normal text-fg max-lg:inline-flex"
        >
          {open ? "Close" : "Menu"}
        </button>
      </nav>

      <div
        id="panel"
        className={cx(
          "fixed inset-x-0 top-(--nav-h) bottom-0 flex-col justify-between bg-bg px-6 pt-7 pb-8",
          open ? "hidden max-lg:flex" : "hidden",
        )}
      >
        <ul>
          {NAV.map(([href, label]) => (
            <li key={href}>
              <a
                {...linkProps(href)}
                onClick={() => { setCurrent(href); setOpen(false); }}
                className="block py-2 text-[32px] font-light tracking-[-0.02em] text-muted aria-[current=page]:text-fg"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
        <Cta href="#map" size="block" onClick={() => setOpen(false)}>Open the map</Cta>
      </div>
    </header>
  );
}
