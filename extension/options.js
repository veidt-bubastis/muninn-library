const ALL_URLS = { origins: ["<all_urls>"] };
const $ = (id) => document.getElementById(id);

const ask = async (m) => {
  const r = await chrome.runtime.sendMessage(m);
  if (r?.error) throw new Error(r.error);
  return r;
};

let state = { highlightsEnabled: true, floatingHighlight: false, home: "", hasHostPermission: false };

const render = () => {
  $("hl-toggle").setAttribute("aria-pressed", state.highlightsEnabled);
  $("hl-toggle").textContent = state.highlightsEnabled ? "On" : "Off";
  const flOn = state.highlightsEnabled && state.floatingHighlight && state.hasHostPermission;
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
    ? "Highlights are on. Right-click selected text to save a highlight."
    : "Highlights are off. Saved highlights stay in your library.";
  render();
};

$("fl-toggle").onclick = async () => {
  const want = !(state.floatingHighlight && state.hasHostPermission);
  $("opt-msg").textContent = "";
  if (want) {
    const granted = await chrome.permissions.request(ALL_URLS);
    if (!granted) {
      $("opt-msg").textContent = "Permission not granted. Right-click saving still works everywhere.";
      state.hasHostPermission = false;
      state.floatingHighlight = false;
      await ask({ do: "setSettings", floatingHighlight: false });
      return render();
    }
    state.hasHostPermission = true;
    state.floatingHighlight = true;
    await ask({ do: "setSettings", floatingHighlight: true });
    $("opt-msg").textContent = "Floating button turned on for open pages you load next.";
  } else {
    state.floatingHighlight = false;
    await ask({ do: "setSettings", floatingHighlight: false });
    $("opt-msg").textContent = "Floating button turned off. Right-click saving still works.";
  }
  render();
};

load();
