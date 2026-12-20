import { Logo } from "../../components/Logo";
import { NAV } from "./Header";

export default function Footer() {
  return (
    <footer className="mx-auto flex w-[min(1136px,calc(100%-64px))] flex-wrap items-center gap-x-10 gap-y-5 border-t border-hair pt-8 pb-12 text-[14px] text-muted max-lg:w-[calc(100%-40px)] max-lg:pt-7 max-lg:pb-10">
      <a href="#" aria-label="ClearGround home" className="group mr-auto inline-flex items-center gap-3 text-fg">
        <Logo className="w-[30px]" />
        <span className="text-[16px] leading-none font-normal tracking-[-0.01em]">ClearGround</span>
      </a>
      <ul className="flex flex-wrap gap-x-7 gap-y-3">
        {NAV.map(([href, label]) => (
          <li key={href}><a href={href} className="transition-colors duration-160 hover:text-fg">{label}</a></li>
        ))}
      </ul>
      <small className="basis-full text-[13px]">Contains modified Copernicus Sentinel data 2026.</small>
    </footer>
  );
}
