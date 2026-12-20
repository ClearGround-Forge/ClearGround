import { useEffect, useRef } from "react";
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
          <Cta href="#map" size="lg">Open the map</Cta>
          <Ghost href="#how">How it works</Ghost>
        </div>
      </div>

      <figure ref={sceneRef} className="mt-16 max-lg:mt-14">
        <img
          src="https://picsum.photos/seed/clearground/2400/1350?grayscale"
          width="2400" height="1350" alt="Placeholder image" decoding="async"
          className="block aspect-video h-auto w-full object-cover [mask-image:linear-gradient(to_bottom,#000_0%,#000e_18%,#0008_38%,#0003_56%,rgb(0_0_0_/_0.04)_72%,rgb(0_0_0_/_0.01)_88%,transparent_100%)] max-md:aspect-[4/3]"
        />
      </figure>
    </section>
  );
}
