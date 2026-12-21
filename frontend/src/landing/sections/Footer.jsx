import { Logo } from "../../components/Logo";
import { NAV } from "./Header";

const DASHBOARD = `${import.meta.env.BASE_URL}dashboard.html`;
const LISTS = [
  ["On this page", NAV],
  ["In the dashboard", [
    [`${DASHBOARD}#overview`, "Overview"],
    [`${DASHBOARD}#map`, "Map"],
    [`${DASHBOARD}#events`, "Events"],
    [`${DASHBOARD}#reports`, "Reports"],
    [`${DASHBOARD}#models`, "Models"],
  ]],
];

// It starts under the road the page ends on, so it needs no line of its own
export default function Footer() {
  return (
    <footer className="mx-auto max-w-[1200px] px-8 pt-14 pb-12 max-lg:px-5 max-lg:pt-10 max-lg:pb-10">
      <div className="flex flex-wrap justify-between gap-x-24 gap-y-12 max-lg:gap-x-7">
        <div className="grow basis-60 max-md:basis-full">
          <a href="#" aria-label="ClearGround, back to the top" className="group inline-flex items-center gap-4">
            <Logo className="w-[52px]" />
            <span className="text-[28px] leading-none font-light tracking-[-0.03em]">ClearGround</span>
          </a>
          <p className="mt-6 max-w-[42ch] text-pretty text-[13px] leading-[1.6] text-muted">
            The maps and figures here are demo data, not a live event. Contains modified Copernicus Sentinel data 2026.
          </p>
        </div>
        {LISTS.map(([name, links]) => (
          <nav key={name} aria-label={name}>
            <h3 className="text-[15px] font-normal">{name}</h3>
            <ul className="mt-3">
              {links.map(([href, label]) => (
                <li key={href}>
                  <a href={href} className="block py-1.5 text-[15px] font-light text-muted transition-colors duration-160 hover:text-fg max-lg:py-2.5">{label}</a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
