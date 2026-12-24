import { useEffect, useRef, useState } from "react";
import { API_URL } from "../dashboard/api";
import { COLORS } from "../theme";
import measured from "./lib/docsTiles.json";
import { CONTACT, DASHBOARD, HOME } from "./navigation";

const REPO = "https://github.com/ClearGround-Forge/ClearGround";
const DONE_KEY = "clearground.docs.done";

/* Pieces a note can hold */

function readDone() {
  try {
    const saved = JSON.parse(localStorage.getItem(DONE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}

// Ticks stay in this browser, so the list is where you left it
function Checklist({ items }) {
  const [done, setDone] = useState(readDone);
  const toggle = (id) => {
    const next = done.includes(id) ? done.filter((d) => d !== id) : [...done, id];
    setDone(next);
    try { localStorage.setItem(DONE_KEY, JSON.stringify(next)); } catch { /* private window: keep it for this visit */ }
  };
  return (
    <ul className="note-checks">
      {items.map(({ id, title, text }) => (
        <li key={id}>
          <input type="checkbox" id={`check-${id}`} checked={done.includes(id)} onChange={() => toggle(id)} />
          <div><label htmlFor={`check-${id}`}>{title}</label><p>{text}</p></div>
        </li>
      ))}
    </ul>
  );
}

function Code({ label, command }) {
  const [status, setStatus] = useState("Copy");
  const code = useRef(null), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try { await navigator.clipboard.writeText(command); setStatus("Copied"); }
    catch { getSelection().selectAllChildren(code.current); setStatus("Selected"); }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("Copy"), 1800);
  };
  return (
    <div className="note-code">
      <pre tabIndex={0} aria-label={label}><code ref={code}>{command}</code></pre>
      <button type="button" onClick={copy} aria-label={status === "Copy" ? `Copy ${label.toLowerCase()}` : status}>
        <span aria-live="polite">{status}</span>
      </button>
    </div>
  );
}

function Table({ label, head, rows }) {
  return (
    <div className="note-table" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>{row.map((cell, c) => (c ? <td key={c}>{cell}</td> : <th key={c} scope="row">{cell}</th>))}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Land = ({ color, children }) => <span className="note-land"><i style={{ background: color }} />{children}</span>;

/* Real Sentinel-2 photos of the two events. scripts/docs_images.py makes them and measures the
   tiles: percent of visible ground hit, or -1 where cloud hides more than half. */
const EVENTS = {
  flood: { place: "Thessaly", word: "flooded", before: "31 August 2023", after: "10 September 2023", year: 2023 },
  fire: { place: "Pacific Palisades", word: "burned", before: "2 January 2025", after: "12 January 2025", year: 2025 },
};
const VIEWS = [["before", "Before"], ["after", "After"], ["tiles", "Tiles"]];

function readShare(share, word) {
  if (share < 0) return "Hidden by cloud or shadow, so it isn’t judged.";
  return `${share}% ${word}, so it’s ${share >= 10 ? "affected" : "clear"}.`;
}

function Scene({ event, start = "after" }) {
  const [view, setView] = useState(start);
  const [at, setAt] = useState(null);
  const { place, word, before, after, year } = EVENTS[event];
  const { rows, cols, tiles } = measured[event];
  const hit = tiles.filter((t) => t >= 10).length;
  const src = (when) => `${HOME}assets/docs/${event}-${when}.webp`;
  const point = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const col = Math.floor(((e.clientX - box.left) / box.width) * cols), row = Math.floor(((e.clientY - box.top) / box.height) * rows);
    setAt(col >= 0 && row >= 0 && col < cols && row < rows ? row * cols + col : null);
  };
  const caption = view === "before" ? before
    : view === "after" ? after
      : at === null ? `${hit} of ${tiles.length} tiles ${word}. Point at one to read it.` : readShare(tiles[at], word);

  return (
    <figure className="note-scene" data-event={event} data-view={view}>
      <div className="note-photo" style={{ aspectRatio: `${cols} / ${rows}` }} onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)}>
        <img src={src("after")} decoding="async" fetchPriority={start === "before" ? "low" : undefined} alt={`${place} from orbit, ${after}`} />
        <img src={src("before")} decoding="async" fetchPriority={start === "before" ? undefined : "low"} alt={`${place} from orbit, ${before}`} aria-hidden={view !== "before"} />
        <div className="note-tiles" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
          {tiles.map((share, k) => (
            <i key={k} data-state={share < 0 ? "cloud" : share >= 10 ? "hit" : undefined} data-at={k === at || undefined} style={share >= 10 ? { "--share": `${30 + share * 0.4}%` } : undefined} />
          ))}
        </div>
      </div>
      <figcaption>
        <fieldset>
          <legend className="sr-only">{place} view</legend>
          {VIEWS.map(([id, label]) => (
            <label key={id}><input type="radio" name={`view-${event}`} checked={view === id} onChange={() => setView(id)} />{label}</label>
          ))}
        </fieldset>
        <p>{caption}</p>
      </figcaption>
      <small>Contains modified Copernicus Sentinel data {year}</small>
    </figure>
  );
}

/* The notes. `id` is the address (docs.html#api), so keep it when you rename a note. */

const PREDICT = `curl ${API_URL}/predict \\
  -H 'Content-Type: application/json' \\
  -d '{"preset_id": "thessaly_flood_2023", "model": "int8"}'`;
const CHAT = `curl ${API_URL}/chat \\
  -H 'Content-Type: application/json' \\
  -d '{"preset_id": "thessaly_flood_2023",
       "message": "What should we dispatch first?"}'`;
const TILE = `{
  "tile_id": "r05_c12",
  "status": "affected",
  "hazard_fraction": 0.62,
  "affected_km2": 0.254,
  "land_cover": "Annual Crop",
  "land_cover_conf": 0.91,
  "uncertain": false,
  "priority": "medium"
}`;
const ERROR = `{
  "error": {
    "code": "UNKNOWN_PRESET",
    "message": "Preset not found",
    "details": {}
  }
}`;
const FRONTEND = `git clone ${REPO}
cd ClearGround
npm --prefix frontend install
npm --prefix frontend run dev`;
const BACKEND = `cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
MOCK_MODE=1 uvicorn app.main:app --reload --port 8000`;

// Change this when you edit a note
export const UPDATED = "December 24, 2026";

export const NOTES = [
  {
    id: "quickstart",
    title: "Your first analysis",
    line: "Pick an event, run it, save the report",
    body: (
      <>
        <p>You don’t need an account or any imagery. Two past disasters are already loaded.</p>
        <Checklist
          items={[
            { id: "open", title: "Open the map", text: <>It’s in the <a href={`${DASHBOARD}#map`}>dashboard</a>.</> },
            { id: "event", title: "Pick an event", text: "Thessaly for a flood, Pacific Palisades for a wildfire." },
            { id: "run", title: "Choose Run analysis", text: "Affected tiles light up. If the server has been idle, the first run can take longer." },
            { id: "tile", title: "Select a tile", text: "You’ll see what’s on the ground there and how much of it was hit." },
            { id: "report", title: "Save the report", text: <>In <a href={`${DASHBOARD}#reports`}>Reports</a>, choose Print or save PDF. It lists the satellite scenes used.</> },
          ]}
        />
      </>
    ),
  },
  {
    id: "read-the-map",
    title: "Reading the map",
    line: "What a tile is, and when it lights up",
    body: (
      <>
        <p>Each square is 640 meters across. It gets one land type and one of three states. Here is Thessaly after the 2023 flood, with the flooded tiles marked.</p>
        <Scene event="flood" start="tiles" />
        <p>We measured these tiles for this page, so the dashboard’s numbers may differ.</p>
        <h2>The three states</h2>
        <ul>
          <li><strong>Affected:</strong> at least 10% of the pixels we can see are flooded or burned.</li>
          <li><strong>Clear:</strong> less than 10%.</li>
          <li><strong>Cloud:</strong> less than half the tile is visible, so we don’t judge it.</li>
        </ul>
        <h2>Affected area</h2>
        <p>An affected tile doesn’t count as a full tile. If 62% of it is under water, only that 62% goes into the total.</p>
      </>
    ),
  },
  {
    id: "priority",
    title: "What gets help first",
    line: "How land types become priorities",
    body: (
      <>
        <p>The brief lists high priority land first. Within each priority, the largest area comes first.</p>
        <Table
          label="Priority by land type"
          head={["Land", "Flood", "Wildfire"]}
          rows={[
            [<Land color={COLORS.homes}>Residential</Land>, "High", "High"],
            [<Land color={COLORS.homes}>Industrial</Land>, "High", "High"],
            [<Land color={COLORS.roads}>Highway</Land>, "High", "High"],
            [<Land color={COLORS.crops}>Annual crop</Land>, "Medium", "Medium"],
            [<Land color={COLORS.crops}>Pasture</Land>, "Low", "Medium"],
            [<Land color={COLORS.forest}>Forest</Land>, "Low", "Medium"],
            [<Land color={COLORS.water}>River</Land>, "Info", "Info"],
          ]}
        />
        <h2>When the model isn’t sure</h2>
        <p>If it’s less than 50% confident about a tile, the brief files that tile under Uncertain, at low priority. The map still shows its best guess, so check those tiles yourself.</p>
      </>
    ),
  },
  {
    id: "events",
    title: "The two events",
    line: "Thessaly 2023 and Palisades 2025",
    body: (
      <>
        <h2>Thessaly floods</h2>
        <p>Storm Daniel flooded the Lake Karla basin in central Greece in September 2023.</p>
        <Scene event="flood" />
        <p>In the API it’s <code>thessaly_flood_2023</code>.</p>
        <h2>Pacific Palisades wildfire</h2>
        <p>The January 2025 fire on the Los Angeles coast burned through neighborhoods and along the Pacific Coast Highway.</p>
        <Scene event="fire" />
        <p>In the API it’s <code>palisades_wildfire_2025</code>.</p>
        <h2>Your own area</h2>
        <p>Not yet. The API turns down custom areas for now.</p>
      </>
    ),
  },
  {
    id: "methods",
    title: "How damage is measured",
    line: "Two satellite passes and a simple test",
    body: (
      <>
        <p>We take one Sentinel-2 image from before the event and one from after, then mask out cloud, shadow and missing data.</p>
        <h2>Water</h2>
        <p>Water reflects green light and absorbs shortwave infrared. The index that compares the two is called MNDWI, and a pixel above 0 reads as water.</p>
        <h2>Burns</h2>
        <p>Healthy plants reflect near infrared and burned ground doesn’t. We measure how far that ratio dropped between the two images (dNBR). A drop of more than 0.27 counts as burned.</p>
        <h2>Land type</h2>
        <p>A ResNet-18 model looks at the before image and names what was there. It learned from EuroSAT, a set of 27,000 labeled satellite tiles.</p>
        <h2>Placeholder results</h2>
        <p>If an API response lists <code>HAZARD PLACEHOLDER</code> under <code>warnings</code>, its affected areas are stand-ins, not measurements. The live service is returning this today.</p>
        <h2>What this can’t tell you</h2>
        <p>These are estimates from space. They won’t show how deep the water is or whether a building is safe to enter. Confirm on the ground before you send anyone.</p>
      </>
    ),
  },
  {
    id: "models",
    title: "FP32 or INT8",
    line: "The small model is almost as accurate",
    body: (
      <>
        <p>They’re the same model at two sizes. Use INT8 unless you have a reason not to.</p>
        <Table
          label="Model comparison"
          head={["", "FP32", "INT8"]}
          rows={[
            ["File size", "44.7 MB", "11.3 MB"],
            ["Time per tile", "2.85 ms", "1.57 ms"],
            ["Accuracy", "98.7%", "98.6%"],
          ]}
        />
        <p>Speed was measured on our demo server, which has two CPU cores and no GPU. Accuracy is on 2,700 EuroSAT tiles the model never trained on, so expect it to do worse on messy real scenes.</p>
        <p>To race them on an event, open <a href={`${DASHBOARD}#models`}>Models</a> in the dashboard.</p>
      </>
    ),
  },
  {
    id: "api",
    title: "Calling the API",
    line: "Four endpoints, no key",
    body: (
      <>
        <p>Everything the dashboard shows comes from here, at <code>{API_URL}</code>.</p>
        <Table
          label="Endpoints"
          head={["Endpoint", "What you get"]}
          rows={[
            [<code>GET /health</code>, "Whether the service and both models are up"],
            [<code>GET /presets</code>, "The events you can run"],
            [<code>POST /predict</code>, "Tiles, brief, source scenes and timing"],
            [<code>POST /chat</code>, "An answer based on one event’s results"],
          ]}
        />
        <h2>Run an event</h2>
        <Code label="Prediction request" command={PREDICT} />
        <p>The tiles come back as GeoJSON, so they’ll open in most mapping tools. Each one carries properties like these:</p>
        <Code label="Example tile" command={TILE} />
        <h2>Ask about it</h2>
        <Code label="Chat request" command={CHAT} />
        <p>Messages can be up to 1,000 characters. To keep a conversation going, send earlier turns in <code>history</code>. The server reads the last six.</p>
        <p>You can try every endpoint in the <a href={`${API_URL}/docs`}>API explorer</a>.</p>
      </>
    ),
  },
  {
    id: "errors",
    title: "Errors and limits",
    line: "What went wrong and what to do",
    body: (
      <>
        <p>Errors all have the same shape. Have your program check <code>error.code</code>, since the message may change.</p>
        <Code label="Example error" command={ERROR} />
        <Table
          label="Error codes"
          head={["Code", "What to do"]}
          rows={[
            [<><code>UNKNOWN_PRESET</code> 404</>, <>Use an ID from <code>/presets</code></>],
            [<><code>VALIDATION_ERROR</code> 422</>, "Check the fields. The model must be fp32 or int8"],
            [<><code>INVALID_BBOX</code> 422</>, "Remove bbox. Custom areas aren’t supported"],
            [<><code>RATE_LIMITED</code> 429</>, "Wait 60 seconds, then retry"],
            [<><code>MODEL_ERROR</code> 500</>, "Retry, then tell us if it keeps happening"],
            [<><code>UPSTREAM_UNAVAILABLE</code> 503</>, "Event data or live results are missing. Try later"],
          ]}
        />
        <h2>Limits</h2>
        <p>You can send 60 requests a minute to <code>/predict</code> and another 60 to <code>/chat</code>. There’s also a cap shared by everyone, so you may hit a limit sooner when it’s busy.</p>
        <p>Stuck? <a href={CONTACT}>Contact us</a>.</p>
      </>
    ),
  },
  {
    id: "local-setup",
    title: "Running it yourself",
    line: "The site, then the API if you need it",
    body: (
      <>
        <h2>The site</h2>
        <p>You’ll need Node, and access to the GitHub repository.</p>
        <Code label="Site setup commands" command={FRONTEND} />
        <p>Open <code>localhost:5173</code>. It talks to our hosted API, so you can stop here if you’re only changing the site.</p>
        <h2>The API</h2>
        <p>In a second terminal, from the ClearGround folder, with Python 3.12:</p>
        <Code label="API setup commands" command={BACKEND} />
        <p>Mock mode returns made-up results that stay the same every time. To point the site at your copy, add this to <code>frontend/.env.local</code> and restart it:</p>
        <Code label="API address setting" command="VITE_API_URL=http://localhost:8000" />
      </>
    ),
  },
];

/* Everything a note says, as plain text, for search */
function textOf(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(" ");
  if (!node?.props) return node?.title ? `${node.title} ${textOf(node.text)}` : "";
  const { children, command, items, head, rows } = node.props;
  return [children, command, items, head, rows].map(textOf).join(" ");
}
const TEXT = new Map(NOTES.map((n) => [n.id, textOf(n.body).replace(/\s+/g, " ").replace(/ ([.,:])/g, "$1").trim()]));

// Matching notes, title matches first. `hit` is the passage around a match in the body.
export function search(query) {
  const q = query.trim().toLowerCase().replace(/'/g, "’");
  if (!q) return NOTES.map((note) => ({ note }));
  const found = [];
  for (const note of NOTES) {
    const text = TEXT.get(note.id), at = text.toLowerCase().indexOf(q);
    if (`${note.title} ${note.line}`.toLowerCase().includes(q)) found.unshift({ note, rank: 0 });
    else if (at >= 0) {
      const from = at < 16 ? 0 : text.indexOf(" ", at - 16) + 1 || at;
      const start = Math.min(from, at);
      found.push({ note, rank: 1, hit: [(start ? "…" : "") + text.slice(start, at), text.slice(at, at + q.length), text.slice(at + q.length, at + 60)] });
    }
  }
  return found.sort((a, b) => a.rank - b.rank || NOTES.indexOf(a.note) - NOTES.indexOf(b.note));
}
