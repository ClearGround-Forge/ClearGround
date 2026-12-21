import { useEffect, useRef } from "react";
import { Cta } from "../../components/Buttons";
import { mountRoadside } from "../lib/roadside";
import { onView, prefersReducedMotion } from "../../theme";

export default function End() {
  const canvas = useRef(null);

  useEffect(() => {
    const road = mountRoadside(canvas.current, { still: prefersReducedMotion() });
    const stopView = onView(canvas.current, road.play, 0.6);
    return () => { stopView(); road.destroy(); };
  }, []);

  return (
    <section aria-labelledby="end-title" className="pt-10 max-lg:pt-6">
      <div className="mx-auto max-w-[1200px] px-8 text-center max-lg:px-5">
        <h2 id="end-title" className="mx-auto max-w-[16ch] text-[clamp(40px,6vw,76px)] leading-[1.04] font-light tracking-[-0.045em] text-balance">
          Have the map before the trucks leave.
        </h2>
        <div className="mt-9">
          <Cta href={`${import.meta.env.BASE_URL}dashboard.html#map`} size="lg">Open the map</Cta>
        </div>
      </div>
      <div className="mt-4 overflow-hidden">
        <canvas
          ref={canvas}
          role="img"
          aria-label="A road at night, seen from the side. It runs down into flood water, where the homes, crops and road under the water are marked. Relief trucks wait at the water's edge."
          className="block max-w-none [image-rendering:pixelated]"
        />
      </div>
    </section>
  );
}
