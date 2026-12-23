const API_URL = (import.meta.env.VITE_API_URL || "https://api.daerul.tech").replace(/\/+$/, "");

async function request(path, { body, signal } = {}) {
  const response = await fetch(API_URL + path, {
    signal,
    ...(body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error?.message || `The API returned HTTP ${response.status}.`);
  }
  return data;
}

export async function getPresets(signal) {
  const { presets } = await request("/presets", { signal });
  if (!presets?.length) throw new Error("The API returned no presets.");
  return presets;
}

export async function predict(presetId, model) {
  const result = await request("/predict", { body: { preset_id: presetId, model } });
  if (result.preset_id !== presetId || result.model !== model) {
    throw new Error("The API returned a prediction for a different event or model.");
  }
  return result;
}

export async function chat({ message, presetId, model, history }) {
  const result = await request("/chat", {
    body: {
      message,
      preset_id: presetId,
      model,
      history: history.slice(-6).map(({ role, content }) => ({
        role, content: Array.from(content).slice(0, 1000).join(""),
      })),
    },
  });
  if (!result.reply?.trim() || result.grounded_on !== presetId) {
    throw new Error("The API returned no answer for this event.");
  }
  return result;
}
