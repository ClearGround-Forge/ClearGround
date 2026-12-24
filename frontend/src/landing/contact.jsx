import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import { Cta, Ghost } from "../components/Buttons";
import { COLS, ROWS } from "./lib/wordMap";
import { CONTACT, DASHBOARD } from "./navigation";
import Footer from "./sections/Footer";
import Header from "./sections/Header";

const EMAIL = import.meta.env.VITE_CONTACT_EMAIL?.trim() || "kostisnomikos@gmail.com";
const ISSUES = "https://github.com/ClearGround-Forge/ClearGround/issues";

function ContactPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="absolute -top-[60px] left-4 z-100 rounded-lg bg-fg px-3.5 py-2.5 text-bg focus:top-4">
        Skip to content
      </a>
      <Header page={CONTACT} />
      <main id="main" tabIndex={-1} className="grow">
        <div className="mx-auto grid max-w-[1200px] gap-x-[clamp(48px,8vw,116px)] gap-y-12 px-8 pt-[clamp(64px,9vw,136px)] pb-[clamp(64px,8vw,112px)] lg:grid-cols-[1.12fr_1fr] max-lg:px-5">
          <div className="min-w-0">
            <h1 className="text-[clamp(52px,7vw,100px)] leading-[0.98] font-light tracking-[-0.06em]">
              Contact
            </h1>
            <p className="mt-6 max-w-[33ch] text-[clamp(17px,2vw,21px)] leading-[1.55] font-light text-muted">
              Ask about the map, the data, or using ClearGround in your work.
            </p>
            <figure className="mt-10 max-w-[420px] max-lg:hidden">
              <div
                aria-hidden="true"
                className="grid gap-[2px] border-b border-hair pb-3"
                style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
              >
                {ROWS.map((row, y) => row.map(({ color }, x) => (
                  <span
                    key={`${y}-${x}`}
                    className="h-[6px] bg-fg/10"
                    style={{ backgroundColor: color }}
                  />
                )))}
              </div>
              <figcaption className="mt-3 text-[13px] text-muted">
                <a href={`${DASHBOARD}#map`} className="underline decoration-fg/35 underline-offset-4 hover:text-fg">
                  Explore the Thessaly flood demo
                </a>
              </figcaption>
            </figure>
          </div>

          <div className="self-center">
            <section aria-labelledby="email-title" className="border-t border-fg/18 py-7">
              <h2 id="email-title" className="text-[26px] leading-tight font-light tracking-[-0.03em]">Email the team</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-muted [overflow-wrap:anywhere]">{EMAIL}</p>
              <Cta href={`mailto:${EMAIL}`} size="lg" className="mt-5">Open email app</Cta>
            </section>
            <section aria-labelledby="issues-title" className="border-y border-fg/18 py-7">
              <h2 id="issues-title" className="text-[26px] leading-tight font-light tracking-[-0.03em]">Report a bug or suggest a change</h2>
              <p className="mt-2 max-w-[36ch] text-[15px] leading-relaxed text-muted">
                ClearGround collaborators can use the project’s private GitHub issue tracker.
              </p>
              <Ghost href={ISSUES} className="mt-5">Open GitHub issues</Ghost>
            </section>
          </div>
        </div>
      </main>
      <div className="border-t border-hair">
        <Footer page={CONTACT} />
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ContactPage />
  </StrictMode>,
);
