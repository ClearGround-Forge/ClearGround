export const API_URL = (import.meta.env.VITE_API_URL || "https://api.daerul.tech").replace(/\/+$/, "");
const SLOW_AFTER_MS = 5_000;
const TIMEOUT_MS = 60_000;

export const SLOW_SERVER = "Still waiting. The server may be starting up or taking longer than usual.";

function responseError(status, data) {
  if (status === 429) return "The server is receiving too many requests. Wait a moment and try again.";
  if (status === 408 || status === 504) return "The server took too long to respond.";
  if (status >= 500) return "The server is temporarily unavailable.";
  return data?.error?.message || `The server returned HTTP ${status}.`;
}

async function request(path, { body, signal, onSlow } = {}) {
  const timeout = new AbortController();
  const requestSignal = signal ? AbortSignal.any([signal, timeout.signal]) : timeout.signal;
  const slowTimer = setTimeout(() => {
    if (!requestSignal.aborted) onSlow?.();
  }, SLOW_AFTER_MS);
  const timeoutTimer = setTimeout(() => timeout.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(API_URL + path, {
      signal: requestSignal,
      ...(body && {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    }).catch((error) => {
      if (requestSignal.aborted) throw error;
      throw new Error("Couldn’t reach the server. Check your connection and try again.");
    });
    const data = await response.json().catch((error) => {
      if (requestSignal.aborted) throw error;
      return null;
    });
    if (!response.ok) throw new Error(responseError(response.status, data));
    if (!data) throw new Error("The server returned an unreadable response.");
    return data;
  } catch (error) {
    if (timeout.signal.aborted) throw new Error("The server took too long to respond.");
    throw error;
  } finally {
    clearTimeout(slowTimer);
    clearTimeout(timeoutTimer);
  }
}

export async function getPresets(options) {
  const { presets } = await request("/presets", options);
  if (!presets?.length) throw new Error("The API returned no presets.");
  return presets;
}

export async function predict(presetId, model, options) {
  const result = await request("/predict", { ...options, body: { preset_id: presetId, model } });
  if (result.preset_id !== presetId || result.model !== model) {
    throw new Error("The API returned a prediction for a different event or model.");
  }
  return result;
}

export async function chat({ message, presetId, model, history, onSlow }) {
  const result = await request("/chat", {
    onSlow,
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
