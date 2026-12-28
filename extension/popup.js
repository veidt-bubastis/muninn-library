// Opening the popup already keeps the page. Everything after that is optional.
import { stage, rgb } from "./raven.js";
import { HOME as CORAL, make } from "./library.js";

const $ = (i) => document.getElementById(i);
const ask = async (m) => {
  const r = await chrome.runtime.sendMessage(m);
  if (r.error) throw Object.assign(new Error(r.error), { code: r.code });
  return r;
};

// ---------- the feather that gathers when a link is caught ----------
// The popup is 400 by 520. The first time it opens as a tab, and then it fills the window.
const tab = !!(await chrome.tabs.getCurrent()),
  Rt = Math.min(devicePixelRatio || 1, 2),
  calm = matchMedia("(prefers-reduced-motion: reduce)").matches,
  cv = $("c");
if (tab) document.documentElement.className = "tab";
const sand = stage(cv);
const P = { M: 1, B: 1, V: 0, K: 0, yaw: 0, pit: 0, Y: 0, X: 0, R: 0, H: 0, p1: 0, p2: 0, nod: 0 };
P.col = CORAL.map(rgb);
let W = 400,
  H = 520;
const size = () => {
  if (tab) [W, H] = [innerWidth, innerHeight];
  cv.width = W * Rt;
  cv.height = H * Rt;
  const at = !tab
    ? !$("key").hidden
      ? { x: W * 0.85, y: H * 0.28, z: H * 0.2 } // two fields need the lower half
      : { x: W * 0.82, y: H * 0.31, z: H * 0.24 } // the note is written under it
    : W <= 760
      ? { x: W * 0.62, y: H * 0.25, z: H * 0.15 }
      : { x: W * 0.8, y: H * 0.5, z: Math.min(H * 0.36, W * 0.24) };
  Object.assign(P, at, { x2: at.x, y2: at.y, z2: at.z });
};
size();
addEventListener("resize", size);
let x = { url: "", seed: 0.5, pat: 0, pal: CORAL },
  clock = 0,
  last = 0,
  gather = false; // the grains hang in the air until the library has answered
const step = (dt) => {
  if (!calm) clock += dt;
  if (gather) P.B = calm ? 0 : Math.max(0, P.B - dt / 1.3);
  x.pal.forEach((c, i) => rgb(c).forEach((v, j) => (P.col[i][j] += (v - P.col[i][j]) * (calm ? 1 : 1 - Math.exp(-dt * 6)))));
  ["--g", "--i"].forEach((k, i) => document.documentElement.style.setProperty(k, `rgb(${P.col[i].map((v) => Math.round(v * 255))})`));
  sand.paint({ W, H, Rt, P, clock, x });
};
const loop = (ms) => {
  step(Math.min(0.04, (ms - last) / 1000));
  last = ms;
  requestAnimationFrame(loop);
};

// ---------- the page in front of you ----------
// Runs inside the page. One-page apps leave the first page's description behind, so it only counts if the page
// still says it is at this address.
const readPage = () => {
  const meta = (n) => document.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.content.trim() || "",
    self = document.querySelector("link[rel=canonical]")?.href || meta("og:url"),
    site = meta("og:site_name");
  let here = true,
    title = document.title.replace(/^\(\d+\+?\) /, "");
  try {
    here = !self || new URL(self, location).pathname.replace(/\/$/, "") === location.pathname.replace(/\/$/, "");
  } catch {}
  if (site && title.endsWith(site)) title = title.slice(0, -site.length).replace(/\s+[|·•:–—-]\s*$/, "") || title;
  return { title, desc: here ? meta("og:description") || meta("description") : "" };
};

const show = (head, title = "", line = "") => {
  $("catch").hidden = false;
  $("ch").textContent = head;
  $("ct").textContent = title;
  $("cd").textContent = line;
};
const leave = (head) => {
  show(head);
  $("cf").hidden = true;
  setTimeout(() => window.close(), 700);
};

const keepPage = async () => {
  const [front] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!/^https?:/.test(front?.url || "")) {
    $("cf").hidden = true;
    return show("Nothing here", "This page has no address to keep.", "Open a page and try again.");
  }
  let page = { title: front.title, desc: "" };
  try {
    page = (await chrome.scripting.executeScript({ target: { tabId: front.id }, func: readPage }))[0].result;
  } catch {} // some pages do not let an extension look inside
  const link = { url: front.url, ...page };
  show("Catching", page.title || front.title);

  // from here on, whatever is typed is safe even if the popup closes
  const port = chrome.runtime.connect(),
    marks = {}, // only the ones that were pressed, so the others stay as they are in the library
    is = (id) => $(id).getAttribute("aria-pressed") === "true",
    press = (id, yes) => $(id).setAttribute("aria-pressed", yes),
    draft = () => ({ url: front.url, note: $("cn").value.trim(), radar: is("cr"), ...marks }),
    tell = () => port.postMessage(draft());
  let got;
  $("cn").oninput = () => {
    $("cr").disabled = !$("cn").value.trim();
    if ($("cr").disabled) press("cr", false);
    tell();
  };
  $("cr").onclick = () => {
    press("cr", !is("cr"));
    tell();
  };
  $("cs").onclick = () => {
    press("cs", (marks.fav = !is("cs")));
    tell();
  };
  const reading = (k) => {
    press("cl", k === "later");
    press("cx", k === "read");
  };
  for (const [id, k] of [
    ["cl", "later"],
    ["cx", "read"],
  ])
    $(id).onclick = () => {
      reading((marks.reading = is(id) ? "" : k));
      tell();
    };
  $("cn").onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $("cf").requestSubmit();
    }
  };
  $("cf").onsubmit = (e) => {
    e.preventDefault();
    leave("Kept"); // closing sends the note and the marks
  };
  $("cn").focus();
  $("copt").onclick = () => chrome.runtime.openOptionsPage();

  try {
    got = await ask({ do: "save", link });
  } catch (e) {
    port.postMessage(null);
    if (e.code === 401) return enterKey(e.message);
    $("cf").hidden = true;
    return show("Not kept", page.title, e.message);
  }
  gather = true;
  $("cr").hidden = !got.radar;
  if (got.waiting) return show("Caught", page.title, "Muninn cannot be reached now. This will be sent as soon as it can.");
  x = make(got.link);
  if (!("reading" in marks)) reading(x.reading);
  if (!("fav" in marks)) press("cs", x.fav);
  if (got.already) {
    $("cf").querySelector("label").textContent = x.note ? "Add to your note" : "Why keep it?";
    return show("Kept before", x.name, `${x.src}, saved ${x.day}`);
  }
  show("Caught", x.name, x.src);
  $("cu").hidden = false;
  $("cu").onclick = async () => {
    try {
      await ask({ do: "undo", id: x.id });
      port.postMessage(null);
      leave("Let go");
    } catch (e) {
      $("cd").textContent = e.message;
    }
  };
};

// ---------- the first time ----------
let home, key; // the library this browser saves to
const ready = () => {
  gather = true;
  $("cf").hidden = true;
  show("Ready", "Open any page and press the raven.", "Or press Alt+M (Option+M on a Mac).");
  $("co").hidden = !tab;
  $("co").href = home + "app";
  $("csg").hidden = false;
  $("csg").onclick = () => chrome.runtime.openOptionsPage();
};
const enterKey = (why = "") => {
  $("catch").hidden = true;
  $("key").hidden = false;
  size();
  gather = true;
  $("kb").textContent = why;
  $("ka").value = home;
  $("kk").value = why ? "" : key;
  (home ? $("kk") : $("ka")).focus();
  $("kf").onsubmit = async (e) => {
    e.preventDefault();
    try {
      await ask({ do: "connect", home: $("ka").value.trim(), key: $("kk").value.trim() });
      ({ home } = await chrome.storage.local.get("home"));
      $("key").hidden = true;
      size();
      ready();
    } catch (err) {
      $("kb").textContent = err.message;
    }
  };
};

requestAnimationFrame(loop);
({ home, key } = await chrome.storage.local.get({ home: "", key: "" }));
if (!home || !key) enterKey();
else if (tab) ready();
else keepPage();
