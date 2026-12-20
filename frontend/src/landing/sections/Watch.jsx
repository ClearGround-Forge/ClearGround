import { useEffect, useRef } from "react";
import { Section } from "./Section";
import { mountGlobe } from "../lib/globe";
import { cx, prefersReducedMotion } from "../../theme";

const Icon = ({ children }) => (
  <span aria-hidden="true" className="mt-px grid size-[31px] place-items-center self-start rounded-[9px] border border-white/20 bg-black">
    <svg viewBox="0 0 16 16" fill="none" stroke="#fff" strokeWidth="1.3" className="size-[15px]">{children}</svg>
  </span>
);

function Tag({ solid, children }) {
  return (
    <span className={cx(
      "inline-flex h-[34px] items-center gap-2 rounded-[9px] border px-3 max-xs:h-[30px] max-xs:px-[9px]",
      solid ? "relative border-fg bg-fg text-bg" : "border-white/12 bg-white/8",
    )}>
      {children}
    </span>
  );
}

const Initials = ({ solid, children }) => (
  <b className={cx("grid size-[22px] place-items-center rounded-md text-[10px] font-medium", solid ? "bg-black/12" : "bg-white/16")}>
    {children}
  </b>
);

const Said = ({ children }) => <span className="text-muted">{children}</span>;

function Rule({ icon, children }) {
  return (
    <li className="relative grid grid-cols-[35px_1fr] items-center gap-x-2.5">
      <Icon>{icon}</Icon>
      <span className="flex flex-wrap items-center gap-2">{children}</span>
    </li>
  );
}

function Pin({ className, color, place, value }) {
  return (
    <div
      className={cx(
        "glass absolute flex items-center gap-2.5 rounded-[9px] py-[7px] pr-[11px] pl-[9px] text-[12px] leading-[1.3] whitespace-nowrap max-xs:text-[11px]",
        "before:size-[7px] before:flex-none before:bg-(--c)",
        className,
      )}
      style={{ "--c": color }}
    >
      <span className="text-muted">{place}</span>
      <b className="ml-1.5 font-normal tabular-nums">{value}</b>
    </div>
  );
}

function Globe() {
  const stage = useRef(null), canvas = useRef(null);
  useEffect(() => mountGlobe(stage.current, canvas.current, { still: prefersReducedMotion() }), []);
  return (
    <div ref={stage} className="surface mb-[26px] h-[440px] p-0 max-xl:h-[400px]">
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full" />
      <Pin className="top-[26%] left-[52%] max-xs:left-[40%]" color="var(--color-homes)" place="Lower valley, flood" value="412 homes" />
      <Pin className="top-1/2 left-[14%] max-xs:left-[6%]" color="var(--color-forest)" place="North ridge, fire" value="2,300 ha" />
      <Pin className="top-[70%] left-[46%] max-xs:left-[30%]" color="var(--color-roads)" place="Coast road, storm" value="9 km" />
    </div>
  );
}

const Caption = ({ title, children }) => (
  <>
    <h3 className="text-[20px] font-normal tracking-[-0.015em]">{title}</h3>
    <p className="mt-2.5 max-w-[40ch] text-[15px] leading-[1.6] font-light text-pretty text-muted">{children}</p>
  </>
);

export default function Watch() {
  return (
    <Section
      id="watch"
      title="Set it once. It checks every pass."
      intro="Sentinel-2 photographs the same ground every five days. Tell ClearGround what to watch and who to tell, and it checks each new image for you."
    >
      <div className="grid grid-cols-2 gap-5 max-xl:grid-cols-1 max-xl:gap-14">
        <article className="flex flex-col">
          <div className="surface mb-[26px] grid h-[440px] place-items-center p-8 text-[14px] max-xl:h-[400px] max-xs:px-4 max-xs:py-6 max-xs:text-[13px]">
            <ol aria-label="Example rule" className="relative grid gap-[18px] before:absolute before:top-4 before:bottom-4 before:left-[15px] before:w-px before:bg-white/20">
              <Rule icon={<><rect x="2" y="2" width="12" height="12" rx="2" /><path d="M2 10.5 6 7l3 3 2-2 3 3" /></>}>
                <Said>When a new image of</Said><Tag>Lower valley</Tag><Said>arrives</Said>
              </Rule>
              <Rule icon={<path className="stroke-water" d="M1.5 6q1.6-1.6 3.25 0t3.25 0 3.25 0 3.25 0M1.5 10.5q1.6-1.6 3.25 0t3.25 0 3.25 0 3.25 0" />}>
                <Said>and the water reaches more than</Said>
                <Tag>50 homes <span className="text-[13px] text-muted">×</span></Tag>
              </Rule>
              <Rule icon={<path d="M2 8h11M9 4l4 4-4 4" />}>
                <Said>send the map to</Said>
                <Tag><Initials>CP</Initials>Civil protection</Tag>
                <span className="text-muted">+</span>
                <Tag solid>
                  <Initials solid>FS</Initials>Fire service
                  <span aria-hidden="true" className="pointer-events-none absolute top-[64%] left-[18%] z-2">
                    <svg viewBox="0 0 18 18" className="block size-[18px] drop-shadow-[0_2px_4px_#000]">
                      <path d="M2 1.5v13l3.6-3.4 2.6 5.4 2.2-1-2.6-5.3 5-.3Z" fill="#fff" stroke="#000" strokeWidth="1" />
                    </svg>
                    <span className="mt-1 ml-3.5 inline-block rounded-[7px] bg-fg px-[9px] py-1 text-[12px] font-medium whitespace-nowrap text-bg max-xs:hidden">
                      Duty officer
                    </span>
                  </span>
                </Tag>
              </Rule>
              <Rule icon={<path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.5h-2.5" />}>
                <Said>then check again on the</Said><Tag>Next pass</Tag>
              </Rule>
            </ol>
          </div>
          <Caption title="Rules in plain words.">Pick a place, a limit and the people to tell. No code and no mapping training needed.</Caption>
        </article>

        <article className="flex flex-col">
          <Globe />
          <Caption title="Anywhere Sentinel-2 flies.">It photographs all land between 56° south and 84° north, every five days, free for anyone to use.</Caption>
        </article>
      </div>
    </Section>
  );
}
