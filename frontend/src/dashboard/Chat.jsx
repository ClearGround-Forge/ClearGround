import { useEffect, useMemo, useRef, useState } from "react";
import { cx, prefersReducedMotion } from "../theme";
import { chat, SLOW_SERVER } from "./api";
import { TIP, groundFor, mountGround } from "./drawGround";
import { LAYER_OF, area, colorOf } from "./land";
import { predictionWarning } from "./parts";

const NEW = { turns: [], state: "idle" };   // idle | waiting | failed

// Answers name land and areas in plain text. Here land gets its colour, and areas the unit from Settings.
const PARTS = new RegExp(`(${Object.keys(LAYER_OF).join("|")}|\\d[\\d,.]* km²)`);
const Words = ({ text }) => text.split(PARTS).map((part, i) => {
  if (i % 2 === 0) return part;
  if (!LAYER_OF[part]) return <span key={i} className="whitespace-nowrap tabular-nums">{area(parseFloat(part.replaceAll(",", "")))}</span>;
  return (
    <span key={i} className="whitespace-nowrap">
      <span aria-hidden="true" className="mr-1.5 inline-block size-2" style={{ background: colorOf(part) }} />{part}
    </span>
  );
});

// One shape for everything the user says: outlined while it's only a suggestion, solid once sent
const MINE = "w-fit max-w-[85%] rounded-2xl rounded-br-[3px] border px-3.5 py-2 text-left text-[14px] leading-[1.45]";

// The ground does the talking. It is scanned while an answer is on its way (no text yet), then
// the tiles the answer names stand up, and the words hang from its front corner.
function Reply({ text, result, provider, slow, play = false }) {
  const canvas = useRef(null), ground = useRef(null);
  const live = useRef(play || !text);         // an answer that was already here doesn't perform again
  const about = useMemo(() => text && groundFor(text, result), [text, result]), bare = text && !about;

  useEffect(() => {
    if (bare) return;
    ground.current = mountGround(canvas.current, result, prefersReducedMotion());
    return () => ground.current.stop();
  }, [bare, result]);
  useEffect(() => { if (about) ground.current.show(about, !live.current); }, [text, result]);

  return (
    <div className="mb-7">
      {!bare && <canvas ref={canvas} aria-hidden="true" className="mb-2.5 block" />}
      <div className="relative w-fit max-w-[92%] min-w-[150px] rounded-2xl bg-panel px-4 py-3 text-[15px] leading-[1.6] font-light">
        {!bare && <span aria-hidden="true" className="absolute -top-[5px] size-3 rotate-45 rounded-tl-[3px] bg-panel" style={{ left: TIP - 6 }} />}
        {text
          ? <p className={cx("wrap-anywhere whitespace-pre-line", live.current && "animate-rise motion-reduce:animate-none")}><Words text={text} /></p>
          : <p className="text-muted">{slow ? SLOW_SERVER : "Reading the ground…"}</p>}
        {provider && <p className="mt-1 text-[12px] text-muted">{provider}</p>}
      </div>
    </div>
  );
}

// Questions about the open event. Every run has its own conversation, so an answer never
// outlives the numbers it was about.
export default function Chat({ open, onClose, analysis }) {
  const { preset, word, result, running } = analysis;
  const [threads, setThreads] = useState({});
  const [draft, setDraft] = useState("");
  const [visit, setVisit] = useState(0);      // the greeting plays each time the chat opens
  const input = useRef(null), closeBtn = useRef(null), scroller = useRef(null), question = useRef(null);
  const { turns, state, slow, error } = threads[result?.run] ?? NEW;
  const waiting = state === "waiting";

  // With a mouse, start typing at once. On a phone that would throw the keyboard over the questions.
  useEffect(() => {
    if (!open) return;
    setVisit((n) => n + 1);
    (input.current && matchMedia("(pointer: fine)").matches ? input : closeBtn).current.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (question.current) scroller.current.scrollTo({ top: question.current.offsetTop - 24, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [turns, state]);

  const ask = async (text) => {
    const message = text.trim();
    if (!result || !message || waiting) return;
    const { run, model } = result;
    const history = state === "failed" ? turns.slice(0, -1) : turns;
    const save = (entry) => setThreads((all) => ({ ...all, [run]: entry }));
    const asked = [...history, { role: "user", content: message }];
    save({ turns: asked, state: "waiting" });
    try {
      const { reply, provider, fallback } = await chat({
        message, presetId: preset.id, model, history,
        onSlow: () => save({ turns: asked, state: "waiting", slow: true }),
      });
      const attribution = fallback ? "Backend summary · Gemini unavailable"
        : provider === "gemini" ? "Gemini" : "Backend reply";
      save({
        turns: [...asked, { role: "assistant", content: reply, attribution }],
        state: "idle",
      });
    } catch (error) {
      save({ turns: asked, state: "failed", error: error.message });
    }
  };
  const submit = (e) => {
    e.preventDefault();
    if (waiting || !draft.trim()) return;
    ask(draft);
    setDraft("");
  };
  const pick = (text) => {
    ask(text);
    input.current.focus({ preventScroll: true });   // the pressed row is about to go
  };

  const ideas = ["What should we check first?", `How much was ${word}?`, "How much was under cloud?", "How sure is the model?"]
    .filter((q) => !turns.some((t) => t.content === q));
  const lastQuestion = turns.findLastIndex((t) => t.role === "user");

  return (
    <aside
      id="chat"
      aria-label="Ask about the results"
      inert={!open}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}
      className={cx(
        "fixed inset-y-0 right-0 z-60 h-dvh w-[360px] flex-none overflow-clip bg-bg max-lg:w-full print:hidden",
        // Hides late when closing, but shows at once when opening, so it can take the focus
        open ? "[transition:width_320ms_var(--ease-brand),translate_320ms_var(--ease-brand)]"
          : "[transition:width_320ms_var(--ease-brand),translate_320ms_var(--ease-brand),visibility_320ms]",
        "min-[1280px]:sticky min-[1280px]:top-0 min-[1280px]:z-auto min-[1280px]:translate-x-0",
        !open && "invisible translate-x-full min-[1280px]:w-0",
      )}
    >
      <div className="flex h-full w-[360px] flex-col border-l border-hair px-6 pt-7 pb-5 max-lg:w-full max-lg:border-l-0 max-lg:px-5 max-lg:pt-5">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[18px] leading-tight font-light tracking-[-0.02em]">Ask about the results</h2>
            <p className="mt-1.5 text-[13px] text-muted">{preset.name}</p>
          </div>
          <button
            ref={closeBtn} type="button" aria-label="Close" onClick={onClose}
            className="-mt-1.5 -mr-2 flex size-9 flex-none cursor-pointer items-center justify-center text-muted transition-colors duration-160 hover:text-fg"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" className="size-[18px]"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11" /></svg>
          </button>
        </header>

        {result ? (
          <>
            <div ref={scroller} className="relative -mx-2 mt-3 min-h-0 flex-1 overflow-y-auto px-2 mask-[linear-gradient(to_bottom,transparent,#000_24px)] [scrollbar-width:thin] [scrollbar-color:#333_transparent]">
              <div className="flex min-h-full flex-col justify-end pt-6 pb-5">
                <Reply key={`${result.run}-${visit}`} play result={result} text={`${result.summary.affected_km2} km² ${word}.\nWhat do you want to know?`} />
                <div role="log" aria-label="Conversation">
                  {/* The answer on its way is already in the list, so the ground being scanned is the one that rises */}
                  {(waiting ? [...turns, { role: "assistant" }] : turns).map((t, i) => (t.role === "user" ? (
                    <p key={`${result.run}-${i}`} ref={i === lastQuestion ? question : null} className={cx(MINE, "mb-5 ml-auto animate-rise border-fg bg-fg wrap-anywhere text-bg motion-reduce:animate-none")}>{t.content}</p>
                  ) : (
                    <Reply key={`${result.run}-${i}`} result={result} text={t.content} provider={t.attribution} slow={slow} />
                  )))}
                </div>
                {state === "failed" && (
                  <p className="-mt-3 mb-7 text-right text-[13px] text-muted">
                    <span role="status">{error}</span>{" "}
                    <button type="button" onClick={() => ask(turns.at(-1).content)} className="cursor-pointer text-fg underline decoration-fg/40 underline-offset-4 hover:decoration-fg">
                      Ask again
                    </button>
                  </p>
                )}
                {!waiting && ideas.length > 0 && (
                  <ul aria-label="Questions to try" className="flex flex-col items-end gap-2">
                    {ideas.map((q) => (
                      <li key={q} className="contents">
                        <button type="button" onClick={() => pick(q)} className={cx(MINE, "cursor-pointer border-fg/22 text-secondary transition-colors duration-160 hover:border-fg/60 hover:text-fg")}>{q}</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <form onSubmit={submit} className="flex items-center rounded-2xl border border-fg/18 pr-1.5 transition-colors duration-160 focus-within:border-fg/50">
              <input
                ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000}
                aria-label="Your question" placeholder="Ask a question" autoComplete="off" enterKeyHint="send"
                className="h-12 min-w-0 flex-1 bg-transparent pl-4 text-[14px] outline-none placeholder:text-muted max-lg:text-[16px]"
              />
              <button
                type="submit" aria-label="Send" aria-disabled={waiting || !draft.trim()}
                className="flex size-9 flex-none cursor-pointer items-center justify-center rounded-[10px] bg-fg text-bg transition-colors duration-160 aria-disabled:cursor-default aria-disabled:bg-transparent aria-disabled:text-muted"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-[18px]"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
              </button>
            </form>
            {predictionWarning(result) && <p className="mt-3 text-[12px] leading-[1.5] text-muted">{predictionWarning(result)}</p>}
          </>
        ) : (
          <p className="mt-7 text-[16px] leading-[1.6] font-light">
            {running ? "The analysis is running. You can ask when it’s done." : "Run the analysis first, then ask about what it found."}
          </p>
        )}
      </div>
    </aside>
  );
}
