// What a saved link is, and how the page talks to the server. Nothing here touches the screen.

import { hash } from "./raven.js";

// Each palette: ground, ink, one highlight.
export const HOME = ["#ff6f4d", "#33041b", "#fff3c4"];
export const PAL = [
  ["#2bd1bd", "#052a2e", "#d3200a"],
  ["#c9de2c", "#24062f", "#7313f5"],
  ["#b9a0ff", "#1c0a47", "#c4123c"],
  ["#c90a68", "#fff1df", "#ffd84a"],
  ["#1a2bd4", "#fff3df", "#ff9d70"],
  ["#ffc320", "#380f0b", "#c2102f"],
  ["#0b5a43", "#f3f8e4", "#ffd23f"],
  ["#f5a6cc", "#3a0b33", "#0d5b52"],
  ["#7fc4ff", "#07204a", "#b32408"],
];

// Lower case without accents, one character for each character, so a match can be marked in the original.
export const fold = (s) => [...s].map((c) => (c.normalize("NFD")[0] || c).toLowerCase()).join("");

// A long text cut at a word.
export const brief = (s) => (s.length > 120 ? s.slice(0, 118).replace(/\s\S*$/, "") + "…" : s);

const site = (h) =>
  h === "instagram.com" ? "Instagram" : h === "x.com" ? "X" : h === "linkedin.com" || h.endsWith(".linkedin.com") ? "LinkedIn" : h;

export const dayOf = (added) => {
  const d = new Date(added * 1000),
    now = new Date(),
    days = Math.round(
      (new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5,
    );
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${d.getDate()} ${d.toLocaleString("en", { month: "short" })}${d.getFullYear() === now.getFullYear() ? "" : " " + d.getFullYear()}`;
};
const monthOf = (added) => {
  const d = new Date(added * 1000);
  return d.toLocaleString("en", d.getFullYear() === new Date().getFullYear() ? { month: "long" } : { month: "long", year: "numeric" });
};

// What search looks through.
export const index = (x) => {
  const hl = (x.highlights || []).flatMap((h) => [h.text, h.note]);
  x.hay = fold([x.title, x.desc, x.note, x.url, ...x.tags.map((t) => "#" + t), ...hl].join("\n"));
};

// Bring a link up to date with what the server says. `mine` keeps the note, marks and tags that are still on their way there.
export const update = (x, r, mine) => {
  const src = site(r.host);
  Object.assign(x, {
    id: r.id,
    url: r.url,
    host: r.host,
    src,
    title: r.title,
    name: brief(r.title) || (src === r.host ? brief(r.url.replace(/^https?:\/\/(www\.)?|\/$/g, "")) : src + " post"),
    desc: r.desc,
    via: r.via,
    img: r.image && "images/" + r.image,
    ratio: r.ratio,
    status: r.status,
    day: dayOf(r.added),
    month: monthOf(r.added),
    seed: hash(r.url),
    pat: Math.floor(hash(r.url + "p") * 4),
    pal: PAL[(r.id * 4 + 3) % PAL.length],
    highlights: r.highlights || x.highlights || [],
    radarStatus: r.radar_status || "",
    radarError: r.radar_error || "",
  });
  if (!mine)
    Object.assign(x, { note: r.note, ring: r.radar, reading: r.reading || "", readAt: r.read_at, fav: !!r.fav, tags: r.tags || [] });
  index(x);
  return x;
};
export const make = (r) => update({ slot: -1 }, r);

// The newest 48 links are the raven's flight feathers. A link keeps its place while it has one.
export const FEATHERS = 48;
export const seat = (items) => {
  items.slice(FEATHERS).forEach((x) => (x.slot = -1));
  const taken = new Set(items.map((x) => x.slot));
  let free = 0;
  for (const x of items.slice(0, FEATHERS))
    if (x.slot < 0) {
      while (taken.has(free)) free++;
      x.slot = free;
      taken.add(free);
    }
};

// GET without a body, POST with one. Errors carry a sentence that can be shown as it is.
export const api = async (path, body) => {
  let r;
  try {
    r = await fetch("api/" + path, {
      method: body ? "POST" : "GET",
      headers: { "X-Muninn": "1", "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      keepalive: !!body,
    });
  } catch {
    throw new Error("The library cannot be reached right now.");
  }
  const got = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(got.error || "The library did not answer properly."), { code: r.status });
  return got;
};
