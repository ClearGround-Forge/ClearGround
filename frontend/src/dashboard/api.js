// The dashboard's only door to data. It serves the demo for now; to go live, swap these
// bodies for GET /presets, POST /predict and POST /chat (same shapes, see contract/API_CONTRACT.md).
import { presets } from "./mock/presets.json";
import { demoReply } from "./mock/chat";
import { demoPrediction, demoScene } from "./mock/demo";

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export const PRESETS = presets;

export async function predict(presetId, model) {
  await wait(700);
  return demoPrediction(presetId, model);
}

// `history` is the conversation so far, as { role, content } turns.
const API = import.meta.env.VITE_API_URL || "https://api.daerul.tech";

export async function chat({ message, presetId, model, history }) {
  try {
    const res = await fetch(`${API}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, preset_id: presetId, model, history: history || [] }),
    });
    if (!res.ok) throw new Error(res.status);
    return await res.json();
  } catch {
    return demoReply(presetId, model, message);
  }
}

// The ground to draw: n x n cells, each with a before and after brightness (0-1), a height
// (0-1) and, if known, whether it was hit. Real photos can be sampled into the same shape.
export const getScene = (presetId) => demoScene(presetId);
