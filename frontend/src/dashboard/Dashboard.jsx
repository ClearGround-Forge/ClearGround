import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync, preconnect } from "react-dom";
import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";
import { cx } from "../theme";
import { icons, layerIcons } from "./icons";
import { SLOW_SERVER } from "./api";
import Chat from "./Chat";
import Events from "./Events";
import Models from "./Models";
import Overview from "./Overview";
import Reports from "./Reports";
import Settings from "./Settings";
import { useAnalysis } from "./useAnalysis";

// The map library is large, so it only loads with the page that needs it
const loadMap = () => {
  preconnect("https://tiles.openfreemap.org", { crossOrigin: "anonymous" });
  return import("./MapPage");
};
const MapPage = lazy(loadMap);
// Start on it early: at once when the page opens on the map, or when someone reaches for the link
const warmMap = () => { loadMap().catch(() => {}); };
if (location.hash === "#map") warmMap();

const PAGES = [
  ["#overview", "Overview", icons.overview],
  ["#map", "Map", icons.map],
  ["#events", "Events", icons.events],
  ["#reports", "Reports", icons.reports],
  ["#models", "Models", icons.models],
];
const SETTINGS = "#settings";   // sits apart, at the foot of the sidebar
// These pages draw no land, or always draw all of it, so the layers rest while one is open
const NO_LAYERS = ["#reports", "#models", SETTINGS];
// These show one event, so there is something to ask about
const CAN_ASK = ["#overview", "#map", "#reports"];
// Layer toggles: the only colour in the sidebar
const LAYERS = [
  ["water", "Water", "text-water"],
  ["homes", "Homes", "text-homes"],
  ["roads", "Roads", "text-roads"],
  ["crops", "Crops", "text-crops"],
  ["forest", "Forest", "text-forest"],
];
const RAIL_KEY = "cg:sidebar-rail";
const MOBILE = "(max-width: 860px)";

const pageFor = (hash) => (hash === SETTINGS || PAGES.some(([h]) => h === hash) ? hash : PAGES[0][0]);
const readRail = () => { try { return localStorage.getItem(RAIL_KEY) === "1"; } catch { return false; } };

const ITEM =
  "flex h-9 w-full cursor-pointer items-center gap-3 rounded-lg pr-2.5 pl-3 text-left text-[14px] leading-none font-normal " +
  "transition-colors duration-160";

// Labels fade out in the rail (desktop only; the mobile drawer always shows them)
const Label = ({ rail, className, children }) => (
  <span className={cx("whitespace-nowrap transition-opacity duration-200", rail && "lg:pointer-events-none lg:opacity-0", className)}>
    {children}
  </span>
);

export default function Dashboard() {
  const [rail, setRail] = useState(readRail);
  const [drawer, setDrawer] = useState(false);
  const [current, setCurrent] = useState(() => pageFor(location.hash));
  const [layers, setLayers] = useState(() => Object.fromEntries(LAYERS.map(([k]) => [k, true])));
  const analysis = useAnalysis();
  const [asking, setAsking] = useState(false);
  const chatOpen = asking && !!analysis.preset && CAN_ASK.includes(current);
  const [scanY, setScanY] = useState(10);

  const navItems = useRef({});
  const scan = useRef(null);
  const openBtn = useRef(null);
  const askBtn = useRef(null);

  // Collapse to a rail, remembered between visits
  useEffect(() => { try { localStorage.setItem(RAIL_KEY, rail ? "1" : "0"); } catch {} }, [rail]);

  const drawerOpen = useRef(false);
  useEffect(() => { drawerOpen.current = drawer; }, [drawer]);

  const closeDrawer = useCallback(() => {
    if (!drawerOpen.current) return;
    setDrawer(false);
    openBtn.current?.focus();
  }, []);

  const openDrawer = () => {
    setDrawer(true);
    navItems.current[PAGES[0][0]]?.focus();
  };

  // The scan line follows the current page
  const moveScan = useCallback(() => {
    const li = navItems.current[current]?.parentElement;
    if (!li || !scan.current) return;
    setScanY(li.offsetTop + (li.offsetHeight - scan.current.offsetHeight) / 2);
  }, [current]);
  useLayoutEffect(moveScan, [moveScan]);
  useEffect(() => { document.fonts?.ready.then(moveScan); }, [moveScan]);

  useEffect(() => {
    const onHash = () => { setCurrent(pageFor(location.hash)); closeDrawer(); };
    const mobile = matchMedia(MOBILE);
    const onMedia = () => setDrawer(false);
    const onKey = (e) => {
      if (e.key === "Escape") return closeDrawer();
      const typing = e.target.closest?.("input, textarea, select, [contenteditable]");
      if (e.key === "[" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && !mobile.matches) setRail((r) => !r);
    };
    addEventListener("hashchange", onHash);
    addEventListener("keydown", onKey);
    mobile.addEventListener("change", onMedia);
    return () => {
      removeEventListener("hashchange", onHash);
      removeEventListener("keydown", onKey);
      mobile.removeEventListener("change", onMedia);
    };
  }, [closeDrawer]);

  const closeChat = () => {
    flushSync(() => setAsking(false));   // on a phone the page is hidden until the chat has closed
    askBtn.current?.focus();
  };
  const ask = analysis.result && (
    <button
      ref={askBtn}
      type="button"
      aria-controls="chat"
      aria-expanded={chatOpen}
      onClick={() => setAsking(!asking)}
      className="h-10 cursor-pointer rounded-lg border border-fg/18 bg-bg px-4 text-[14px] [transition:border-color_160ms_ease,scale_140ms_var(--ease-brand)] hover:border-fg/50 active:scale-97 aria-expanded:border-fg/50"
    >
      Ask
    </button>
  );

  const toggleLayer = (k) => setLayers((now) => ({ ...now, [k]: !now[k] }));

  const heading = cx(
    "mb-1.5 h-5 px-3 text-[12px] leading-5 font-normal",
    rail ? "text-muted lg:relative lg:text-transparent lg:after:absolute lg:after:inset-x-3 lg:after:top-1/2 lg:after:border-t lg:after:border-hair" : "text-muted",
  );
  const toggleLabel = rail ? "Expand" : "Collapse";

  return (
    <div className="flex min-h-dvh print:block print:min-h-0">
      <button
        ref={openBtn}
        type="button"
        aria-controls="sidebar"
        aria-expanded={drawer}
        onClick={openDrawer}
        className={cx("fixed top-4 left-4 z-50 hidden h-9 cursor-pointer items-center gap-2 rounded-lg border border-hair bg-bg px-3 text-[14px] leading-none font-normal text-fg max-lg:inline-flex print:hidden", chatOpen && "max-lg:invisible")}
      >
        {icons.menu}
        Menu
      </button>
      <div
        aria-hidden="true"
        onClick={closeDrawer}
        className={cx(
          "fixed inset-0 z-55 hidden bg-black/60 transition-opacity duration-240 max-lg:block print:hidden",
          drawer ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <aside
        id="sidebar"
        aria-label="Sidebar"
        className={cx(
          "sticky top-0 flex h-dvh w-[232px] flex-none flex-col overflow-x-hidden overflow-y-auto border-r border-hair bg-bg px-3 pt-5 pb-4 [scrollbar-width:none]",
          "transition-[width] duration-320 ease-brand",
          "print:hidden max-lg:fixed max-lg:top-0 max-lg:left-0 max-lg:z-60 max-lg:w-[min(280px,84vw)] max-lg:transition-transform",
          rail && "lg:w-16",
          !drawer && "max-lg:-translate-x-full",
        )}
      >
        <a href="index.html" aria-label="ClearGround home" className="group mb-7 flex h-9 items-center gap-3 px-[9px] text-fg">
          <Logo strokeWidth={40} className="w-[26px]" />
          <Label rail={rail} className="text-[17px] tracking-[-0.01em]">ClearGround</Label>
        </a>

        <nav aria-label="Dashboard" className="relative">
          <span
            ref={scan}
            aria-hidden="true"
            className={cx("pointer-events-none absolute top-0 left-0 h-4 w-0.5 rounded-[2px] bg-fg transition-transform duration-380 ease-brand", current === SETTINGS && "opacity-0")}
            style={{ transform: `translateY(${scanY}px)` }}
          />
          <ul>
            {PAGES.map(([href, label, icon]) => (
              <li key={href}>
                <a
                  ref={(el) => { navItems.current[href] = el; }}
                  href={href}
                  onPointerEnter={href === "#map" ? warmMap : undefined}
                  onFocus={href === "#map" ? warmMap : undefined}
                  title={rail ? label : undefined}
                  aria-current={current === href ? "page" : undefined}
                  className={cx(ITEM, "hover:bg-fg/4 hover:text-fg", current === href ? "text-fg" : "text-muted")}
                >
                  {icon}
                  <Label rail={rail}>{label}</Label>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <section aria-labelledby="sb-layers-h" inert={NO_LAYERS.includes(current)} className="mt-8 transition-opacity duration-200 inert:opacity-35">
          <h2 id="sb-layers-h" className={heading}>Layers</h2>
          <ul>
            {LAYERS.map(([k, label, color]) => {
              const on = layers[k];
              return (
                <li key={k}>
                  <button
                    type="button"
                    aria-pressed={on}
                    title={rail ? label : undefined}
                    onClick={() => toggleLayer(k)}
                    className={cx(ITEM, "group/layer hover:bg-fg/4", on ? "text-body/90" : "text-muted hover:text-fg")}
                  >
                    <svg
                      viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
                      className={cx(
                        "block size-[18px] flex-none [transition:color_160ms_ease,opacity_160ms_ease,scale_220ms_var(--ease-brand)] group-active/layer:scale-88",
                        on ? color : "text-muted opacity-55",
                      )}
                    >
                      {layerIcons[k]}
                    </svg>
                    <Label rail={rail} className={cx(!on && "line-through decoration-fg/25")}>{label}</Label>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <ul className="mt-auto border-t border-hair pt-3">
          <li className="mb-0.5">
            <ThemeToggle className={cx(ITEM, "text-muted hover:bg-fg/4 hover:text-fg")}>
              {(label) => <Label rail={rail}>{label}</Label>}
            </ThemeToggle>
          </li>
          <li className="relative">
            {current === SETTINGS && <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-0 h-4 w-0.5 rounded-[2px] bg-fg" />}
            <a
              href={SETTINGS}
              title={rail ? "Settings" : undefined}
              aria-current={current === SETTINGS ? "page" : undefined}
              className={cx(ITEM, "hover:bg-fg/4 hover:text-fg", current === SETTINGS ? "text-fg" : "text-muted")}
            >
              {icons.settings}
              <Label rail={rail}>Settings</Label>
            </a>
          </li>
          <li className="mt-0.5 max-lg:hidden">
            <button
              type="button"
              aria-controls="sidebar"
              aria-expanded={!rail}
              title={rail ? toggleLabel : undefined}
              onClick={() => setRail(!rail)}
              className={cx(ITEM, "text-muted hover:bg-fg/4 hover:text-fg")}
            >
              <svg
                viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
                className={cx("block size-[18px] flex-none transition-transform duration-320 ease-brand", rail && "lg:-scale-x-100")}
              >
                <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M9.5 4.5v15M15.5 10l-2 2 2 2" />
              </svg>
              <Label rail={rail}>{toggleLabel}</Label>
              <kbd className={cx(
                "ml-auto rounded-[5px] border border-hair px-1.5 py-[3px] font-sans text-[11px] leading-none font-normal text-muted transition-opacity duration-200",
                rail && "lg:pointer-events-none lg:opacity-0",
              )}>[</kbd>
            </button>
          </li>
        </ul>
      </aside>

      <main aria-label="Dashboard" className={cx("min-h-dvh min-w-0 flex-1 print:visible print:min-h-0", chatOpen && "max-lg:invisible")}>
        {!analysis.preset && (
          <div className="px-8 py-20 max-lg:px-5">
            <div role="status">
              <p>{analysis.presetError ? "Couldn’t load the live events." : "Loading live events…"}</p>
              {(analysis.presetError || analysis.presetsSlow) && (
                <p className="mt-1.5 text-muted">{analysis.presetError?.message ?? SLOW_SERVER}</p>
              )}
            </div>
            {analysis.presetError && (
              <button type="button" onClick={analysis.reloadPresets} className="mt-3 cursor-pointer underline underline-offset-4">Try again</button>
            )}
          </div>
        )}
        {analysis.preset && <>
          {current === "#overview" && <Overview analysis={analysis} layers={layers} ask={ask} />}
          {current === "#reports" && <Reports analysis={analysis} ask={ask} />}
          {current === "#models" && <Models analysis={analysis} />}
          {current === SETTINGS && <Settings presets={analysis.presets} />}
          {current === "#events" && <Events analysis={analysis} layers={layers} />}
          {current === "#map" && <Suspense fallback={null}><MapPage analysis={analysis} layers={layers} ask={ask} /></Suspense>}
        </>}
      </main>

      {analysis.preset && <Chat open={chatOpen} onClose={closeChat} analysis={analysis} />}
    </div>
  );
}
