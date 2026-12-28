const $ = (id) => document.getElementById(id);

const ask = async (m) => {
  const r = await chrome.runtime.sendMessage(m);
  if (r?.error) throw new Error(r.error);
  return r;
};

let state = { highlightsEnabled: true, floatingHighlight: true, home: "" };

const render = () => {
  $("hl-toggle").setAttribute("aria-pressed", state.highlightsEnabled);
  $("hl-toggle").textContent = state.highlightsEnabled ? "On" : "Off";
  const flOn = state.highlightsEnabled && state.floatingHighlight;
  $("fl-toggle").setAttribute("aria-pressed", flOn);
  $("fl-toggle").textContent = flOn ? "On" : "Off";
  $("fl-toggle").disabled = !state.highlightsEnabled;
  if (state.home) {
    $("open-lib").hidden = false;
    $("open-lib").href = state.home + "app";
  }
};

const load = async () => {
  state = await ask({ do: "getSettings" });
  render();
};

$("hl-toggle").onclick = async () => {
  const next = !state.highlightsEnabled;
  state = { ...state, ...(await ask({ do: "setSettings", highlightsEnabled: next })) };
  $("opt-msg").textContent = next
    ? "Highlights are on. Select text on any page or right-click to save a highlight."
    : "Highlights are off. Saved highlights stay in your library.";
  render();
};

$("fl-toggle").onclick = async () => {
  const next = !state.floatingHighlight;
  state = { ...state, ...(await ask({ do: "setSettings", floatingHighlight: next })) };
  $("opt-msg").textContent = next
    ? "Floating button is on for selected text."
    : "Floating button is off. Right-click saving still works everywhere.";
  render();
};

load();
