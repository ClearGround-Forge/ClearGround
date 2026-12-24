import { useEffect, useRef } from "react";
import { useTheme } from "../../appearance";
import { Cta, Ghost } from "../../components/Buttons";
import { wantsPointerFx } from "../lib/pointer";

// Under the cursor the headline goes back to grain; see the lens utility.
function useLens() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !wantsPointerFx()) return;
    const at = (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", e.clientX - r.left + "px");
      el.style.setProperty("--my", e.clientY - r.top + "px");
    };
    const enter = (e) => { at(e); el.style.setProperty("--lr", "68px"); };
    const leave = () => el.style.setProperty("--lr", "0px");
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointermove", at);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointermove", at);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);
  return ref;
}

export default function Hero({ copyRef, sceneRef }) {
  const lens = useLens();
  const preview = `${import.meta.env.BASE_URL}assets/dashboard-preview${useTheme() === "light" ? "-light" : ""}`;
  return (
    <section className="mx-auto max-w-[1200px] px-8 pt-18 pb-40 max-lg:px-5 max-lg:pt-16 max-lg:pb-30">
      <div ref={copyRef} className="text-center">
        <div ref={lens} className="lens mx-auto w-fit">
          <h1 className="clear-in mx-auto max-w-[20ch] text-[clamp(40px,6vw,76px)] leading-[1.04] font-light tracking-[-0.045em] text-balance">
            See what the disaster hit, not just where.
          </h1>
        </div>
        <p className="mx-auto mt-6 max-w-[36ch] text-[18px] leading-[1.55] font-light text-pretty text-muted max-md:text-[17px]">
          Satellite damage maps, sorted into homes, roads, crops and forest.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Cta href={`${import.meta.env.BASE_URL}dashboard.html#map`} size="lg">Open the map</Cta>
          <Ghost href="#how">How it works</Ghost>
        </div>
      </div>

      <figure
        ref={sceneRef}
        className="relative mt-16 overflow-hidden rounded-2xl border border-hair [mask-image:linear-gradient(to_bottom,#000_55%,#000b_76%,transparent_100%)] max-lg:mt-14"
      >
        <img
          src={`${preview}.webp`}
          srcSet={`${preview}-1280.webp 1280w, ${preview}-1920.webp 1920w, ${preview}.webp 2560w`}
          sizes="(max-width: 860px) calc(100vw - 40px), min(1136px, calc(100vw - 64px))"
          fetchPriority="high"
          width="2560"
          height="1440"
          alt="ClearGround dashboard showing before and after views and demo damage results for the Thessaly floods"
          decoding="async"
          draggable={false}
          className="block h-auto w-full"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 backdrop-blur-md [mask-image:linear-gradient(to_bottom,transparent,#000_75%)]"
        />
      </figure>
    </section>
  );
}
