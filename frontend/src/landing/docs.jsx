import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";
import "../index.css";
import "./docs.css";
import { CONTACT, DASHBOARD, HOME } from "./navigation";
import { NOTES, UPDATED, search } from "./notes";

const fromHash = () => NOTES.find(({ id }) => id === location.hash.slice(1))?.id ?? null;
const Icon = ({ d }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const ICONS = {
  back: "m14.5 5-7 7 7 7",
  list: "M6 4.5h12A2.5 2.5 0 0 1 20.500 7v10a2.500 2.500 0 0 1-2.500 2.500H6A2.500 2.500 0 0 1 3.500 17V7A2.500 2.500 0 0 1 6 4.500ZM9.500 4.500v15",
  link: "M10 14a4 4 0 0 0 5.700 0l3.100-3.100a4 4 0 0 0-5.700-5.700L12 6.300M14 10a4 4 0 0 0-5.700 0l-3.100 3.100a4 4 0 0 0 5.700 5.700l1.100-1.100",
  done: "m5 12.500 4.500 4.500L19 7.500",
  print: "M7 9V4h10v5M7 17H5.500A2 2 0 0 1 3.500 15v-4a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H17M7 14h10v6H7z",
};
const narrow = () => matchMedia("(max-width: 760px)").matches;

function DocsPage() {
  // On a phone no open note means the list; wider screens show the first note beside it
  const [open, setOpen] = useState(fromHash);
  const [query, setQuery] = useState("");
  const [listed, setListed] = useState(true);   // wide screens can put the list away
  const [copied, setCopied] = useState(false);
  const field = useRef(null), list = useRef(null), sheet = useRef(null), title = useRef(null);
  const note = NOTES.find(({ id }) => id === open) ?? NOTES[0];
  const next = NOTES[NOTES.indexOf(note) + 1];
  const results = search(query);

  useEffect(() => {
    const onHash = () => {
      setOpen(fromHash());
      // The pane that had focus is hidden on a phone, so carry focus across
      if (narrow()) requestAnimationFrame(() => (fromHash() ? title.current : list.current.querySelector("a"))?.focus({ preventScroll: true }));
    };
    const onKey = (e) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || e.target.matches("input:not([type=checkbox], [type=radio]), textarea")) return;
      if (narrow() && fromHash()) return;
      e.preventDefault();
      setListed(true);
      requestAnimationFrame(() => field.current.focus());
    };
    addEventListener("hashchange", onHash);
    addEventListener("keydown", onKey);
    return () => { removeEventListener("hashchange", onHash); removeEventListener("keydown", onKey); };
  }, []);

  useEffect(() => {
    sheet.current.scrollTop = 0;
    document.title = open ? `${note.title} | ClearGround Docs` : "ClearGround Docs";
  }, [open, note]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const copyLink = async () => {
    const url = `${location.origin}${location.pathname}#${note.id}`;
    try { await navigator.clipboard.writeText(url); setCopied(true); }
    catch { prompt("Copy this link", url); }
  };

  // Up and down walk the list, and beside it the note follows along
  const walk = (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const links = [...list.current.querySelectorAll("a")];
    const at = links.indexOf(document.activeElement);
    const to = e.key === "ArrowDown" ? links[at + 1] : links[at - 1];
    e.preventDefault();
    if (!to) { if (e.key === "ArrowUp") field.current.focus(); return; }
    to.focus();
    if (!narrow()) { history.replaceState(null, "", to.hash); setOpen(fromHash()); }
  };
  const onSearchKey = (e) => {
    if (e.key === "Escape") setQuery("");
    if (e.key === "Enter" && results.length) location.hash = results[0].note.id;
    if (e.key === "ArrowDown") walk(e);
  };

  return (
    <div className="docs" data-open={open ? "" : undefined}>
      <button type="button" className="docs-skip" onClick={() => { if (narrow() && !open) location.hash = note.id; else title.current.focus(); }}>Skip to the note</button>
      <header className="docs-top">
        <a href={HOME} aria-label="ClearGround home" className="group"><Logo /><span>ClearGround</span></a>
        <nav aria-label="Main">
          <a href={CONTACT}>Contact</a>
          <a href={`${DASHBOARD}#map`}>Open the map</a>
          <ThemeToggle />
        </nav>
      </header>

      <div className="docs-window" data-wide={listed ? undefined : ""}>
        <nav className="docs-list" aria-label="Docs" id="docs-list">
          <label className="docs-search">
            <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" /><path d="m13 13 4.5 4.5" /></svg>
            <input ref={field} type="search" placeholder="Search" aria-label="Search the docs" autoComplete="off" spellCheck={false} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onSearchKey} />
          </label>
          <ul ref={list} onKeyDown={walk}>
            {results.map(({ note: n, hit }) => (
              <li key={n.id} data-current={n === note || undefined}>
                <a href={`#${n.id}`} aria-current={n === note ? "page" : undefined}>
                  <span>{n.title}</span>
                  <small>{hit ? <>{hit[0]}<mark>{hit[1]}</mark>{hit[2]}</> : n.line}</small>
                </a>
              </li>
            ))}
          </ul>
          <p className="docs-none" role="status">{results.length === 0 && <>Nothing about “{query.trim()}”. Try a shorter word, or <a href={CONTACT}>ask us</a>.</>}</p>
        </nav>

        <main className="docs-sheet" ref={sheet}>
          <div className="docs-bar">
            <a className="docs-back" href="#"><Icon d={ICONS.back} />All docs</a>
            <button type="button" className="docs-toggle" aria-expanded={listed} aria-controls="docs-list" aria-label="Show the list" title={listed ? "Hide the list" : "Show the list"} onClick={() => setListed(!listed)}><Icon d={ICONS.list} /></button>
            <span role="status">{copied && "Link copied"}</span>
            <button type="button" aria-label="Copy link to this note" title="Copy link" onClick={copyLink}><Icon d={copied ? ICONS.done : ICONS.link} /></button>
            <button type="button" aria-label="Print this note" title="Print" onClick={() => print()}><Icon d={ICONS.print} /></button>
          </div>
          <article key={note.id} className="note">
            <header>
              <h1 ref={title} tabIndex={-1}>{note.title}</h1>
              <p>{UPDATED}</p>
            </header>
            {note.body}
            {next && <p className="note-next">Next: <a href={`#${next.id}`}>{next.title}</a></p>}
          </article>
        </main>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode><DocsPage /></StrictMode>,
);
