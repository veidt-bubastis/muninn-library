// Everything that talks to the library. It outlives the popup, so closing the popup never loses a note.
const call = async (path, body, to) => {
  const { home, key } = to || (await chrome.storage.local.get(["home", "key"]));
  if (!home || !key) throw Object.assign(new Error("Muninn is not connected yet."), { code: 401 });
  let r;
  try {
    r = await fetch(home + "api/" + path, {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "omit",
    });
  } catch {
    throw Object.assign(new Error("Muninn cannot be reached."), { later: true });
  }
  const got = await r.json().catch(() => ({}));
  if (r.ok) {
    if (typeof got.highlights_enabled === "boolean") await applyHighlightsFlag(got.highlights_enabled);
    return got;
  }
  throw Object.assign(new Error(got.error || "Muninn did not answer properly."), { code: r.status, later: r.status >= 500 });
};

// ---- settings: Highlights and floating button (both on by default, can be turned off)
const getSettings = async () =>
  chrome.storage.local.get({ highlightsEnabled: true, floatingHighlight: true, home: "", key: "" });

const syncMenus = async (enabled) => {
  if (!chrome.contextMenus) return;
  try {
    await chrome.contextMenus.remove("highlight");
  } catch {}
  if (enabled) {
    try {
      chrome.contextMenus.create({ id: "highlight", title: "Save highlight in Muninn", contexts: ["selection"] });
    } catch {}
  }
};

const applyHighlightsFlag = async (enabled) => {
  const cur = await getSettings();
  if (cur.highlightsEnabled === enabled) return;
  await chrome.storage.local.set({ highlightsEnabled: enabled });
  await syncMenus(enabled);
};

// ---- what could not be sent waits here and is tried again every minute
const waiting = async () => (await chrome.storage.local.get({ unsent: [] })).unsent;
const setWaiting = async (unsent) => {
  await chrome.storage.local.set({ unsent });
  if (unsent.length) chrome.alarms.create("again", { delayInMinutes: 1 });
  chrome.action.setBadgeBackgroundColor({ color: "#33041b" });
  chrome.action.setBadgeText({ text: unsent.length ? String(unsent.length) : "" });
};
const entryOf = (item) => (item && item.kind && item.body ? item : { kind: "links", body: item });
const again = async () => {
  const unsent = await waiting();
  while (unsent.length) {
    const { kind, body } = entryOf(unsent[0]);
    try {
      await call(kind, body);
    } catch (e) {
      if (e.later || e.code === 401) break;
    }
    unsent.shift();
  }
  await setWaiting(unsent);
};
// One thing at a time, so a link always arrives before its note.
let line = Promise.resolve();
const inLine = (job) => (line = line.then(job, job));
const sendQueued = (kind, body) =>
  inLine(async () => {
    if ((await waiting()).length) await again();
    try {
      return await call(kind, body);
    } catch (e) {
      if (!e.later) throw e;
      await setWaiting([...(await waiting()), kind === "links" ? body : { kind, body }]);
      return { waiting: true };
    }
  });
const keep = (body) => sendQueued("links", body);
const keepHighlight = (body) => sendQueued("highlights", body);
chrome.alarms.onAlarm.addListener(() => inLine(again));

// ---- the popup, options page and content script
const answer = {
  save: ({ link }) => keep(link),
  highlight: ({ highlight }) => keepHighlight(highlight),
  undo: ({ id }) => call(`links/${id}/remove`, {}),
  getSettings: async () => {
    const s = await getSettings();
    return { highlightsEnabled: s.highlightsEnabled, floatingHighlight: s.floatingHighlight, home: s.home, connected: !!(s.home && s.key) };
  },
  setSettings: async ({ highlightsEnabled, floatingHighlight }) => {
    const patch = {};
    if (typeof highlightsEnabled === "boolean") patch.highlightsEnabled = highlightsEnabled;
    if (typeof floatingHighlight === "boolean") patch.floatingHighlight = floatingHighlight;
    await chrome.storage.local.set(patch);
    const next = await getSettings();
    if (typeof highlightsEnabled === "boolean") await syncMenus(next.highlightsEnabled);
    return { highlightsEnabled: next.highlightsEnabled, floatingHighlight: next.floatingHighlight };
  },
  // a good key is told that the link is missing, a bad one that it may not come in
  connect: async ({ home, key }) => {
    const codes = [];
    for (const to of addresses(home).map((home) => ({ home, key }))) {
      const { code } = await call("links", {}, to).then(
        () => ({}), // only another site would be happy with an empty link
        (e) => e,
      );
      if (code === 400) {
        await chrome.storage.local.set(to);
        return {};
      }
      codes.push(code);
      if (code !== 401 && code !== 404) break; // no clear answer, so don't guess that the library is one folder up
    }
    if (codes.includes(401)) throw new Error("The library does not know that key. Copy it again.");
    throw new Error("There is no Muninn at that address. Copy it from your library.");
  },
};
// Where the library may live. Its own page is at app, but its folder can have that name too.
const addresses = (text) => {
  try {
    const u = new URL(/^https?:/i.test(text) ? text : "https://" + text);
    const given = u.origin + u.pathname.replace(/\/*$/, "/");
    return [...new Set([given, given.replace(/\/app\/$/, "/")])];
  } catch {
    throw new Error("That is not a web address. Copy it from your library.");
  }
};
chrome.runtime.onMessage.addListener((m, from, reply) => {
  answer[m.do](m).then(reply, (e) => reply({ error: e.message, code: e.code }));
  return true;
});
// The popup sends each keystroke here. When it closes, for whatever reason, the note and the marks are saved.
chrome.runtime.onConnect.addListener((port) => {
  let draft = null;
  port.onMessage.addListener((d) => (draft = d));
  port.onDisconnect.addListener(() => {
    if (draft && (draft.note || "reading" in draft || "fav" in draft || "radar" in draft)) keep(draft).catch(() => flash("!"));
  });
});

// ---- right-click on a page, a link or selected text
const flash = (text) => {
  chrome.action.setBadgeBackgroundColor({ color: "#33041b" });
  chrome.action.setBadgeText({ text });
  setTimeout(() => waiting().then(setWaiting), 2500);
};
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  chrome.contextMenus.create({ id: "link", title: "Keep this link in Muninn", contexts: ["link"] });
  chrome.contextMenus.create({ id: "page", title: "Keep this page in Muninn", contexts: ["page"] });
  const { highlightsEnabled } = await getSettings();
  await syncMenus(highlightsEnabled);
  if (reason === "install") chrome.tabs.create({ url: "popup.html" });
});
chrome.runtime.onStartup?.addListener(() => {
  getSettings().then((s) => syncMenus(s.highlightsEnabled));
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "highlight") {
    const text = (info.selectionText || "").trim();
    if (!text) return;
    keepHighlight({ url: info.pageUrl || tab.url, title: tab.title, text }).then(
      (r) => r.waiting || flash("✓"),
      () => flash("!"),
    );
    return;
  }
  const link = info.menuItemId === "link" ? { url: info.linkUrl } : { url: tab.url, title: tab.title };
  keep(link).then(
    (r) => r.waiting || flash("✓"),
    () => flash("!"),
  );
});
