import { Cta, Ghost } from "../../components/Buttons";

export default function End() {
  return (
    <section aria-labelledby="end-title" className="mx-auto max-w-[1200px] px-8 pt-10 pb-40 text-center max-lg:px-5 max-lg:pt-6 max-lg:pb-30">
      <h2 id="end-title" className="mx-auto max-w-[16ch] text-[clamp(36px,5vw,64px)] leading-[1.05] font-light tracking-[-0.045em] text-balance">
        Have the map before the trucks leave.
      </h2>
      <p className="mx-auto mt-6 max-w-[42ch] text-[18px] leading-[1.55] font-light text-muted">
        Free, open and ready on the computer in front of you.
      </p>
      <div className="mt-9 flex flex-wrap justify-center gap-3">
        <Cta href="#map" size="lg">Open the map</Cta>
        <Ghost href="#docs">Read the docs</Ghost>
      </div>
    </section>
  );
}
