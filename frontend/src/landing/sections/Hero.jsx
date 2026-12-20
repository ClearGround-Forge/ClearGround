import { Cta, Ghost } from "../../components/Buttons";

export default function Hero({ copyRef, sceneRef }) {
  return (
    <section className="mx-auto max-w-[1200px] px-8 pt-18 pb-40 max-lg:px-5 max-lg:pt-16 max-lg:pb-30">
      <div ref={copyRef} className="text-center">
        <h1 className="mx-auto max-w-[20ch] text-[clamp(40px,6vw,76px)] leading-[1.04] font-light tracking-[-0.045em] text-balance">
          See what the disaster hit, not just where.
        </h1>
        <p className="mx-auto mt-6 max-w-[44ch] text-[18px] leading-[1.55] font-light text-pretty text-muted max-md:text-[17px]">
          ClearGround reads Sentinel-2 imagery and sorts the damage into homes, roads, crops and forest. It runs on the laptop you already have, no GPU needed.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Cta href="#map" size="lg">Open the map</Cta>
          <Ghost href="#how">How it works</Ghost>
        </div>
      </div>

      <figure ref={sceneRef} className="relative mt-16 overflow-hidden rounded-2xl border border-hair bg-black max-lg:mt-14">
        <img
          src="https://picsum.photos/seed/clearground/2400/1350?grayscale"
          width="2400" height="1350" alt="Placeholder image" decoding="async"
          className="block aspect-video h-auto w-full object-cover max-md:aspect-[4/3]"
        />
      </figure>
    </section>
  );
}
