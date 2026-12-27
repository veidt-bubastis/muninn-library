// The front page: the same raven as the library, posed by how far the page is scrolled.
import { FE, FT, rgb, stage, hash } from "./raven.js";
import { HOME, PAL, FEATHERS, fold, index } from "./library.js";

// The link for choosing a password is made for the library, wherever it was sent to.
if (/^#setup=/.test(location.hash)) location.replace("app" + location.hash);

const $ = (i) => document.getElementById(i),
  esc = (s) => s.replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";"),
  calm = matchMedia("(prefers-reduced-motion: reduce)");

// ---------- the example links: real pages, made-up notes ----------
const link = (url, title, note, from) => {
  const x = { url, title, desc: "", note, tags: [], from, host: new URL(url).hostname.replace(/^www\./, "") };
  index(x);
  return Object.assign(x, look(url));
};
const look = (url) => ({
  url,
  seed: hash(url),
  pat: Math.floor(hash(url + "p") * 4),
  pal: PAL[Math.floor(hash(url + "c") * PAL.length)],
  ring: false,
});
const LINKS = [
  [
    "https://www.theatlantic.com/magazine/archive/1945/07/as-we-may-think/303881/",
    "As We May Think",
    "A machine that remembers for you, in 1945",
    0,
  ],
  ["https://en.wikipedia.org/wiki/Huginn_and_Muninn", "Huginn and Muninn", "Odin's birds. Memory is the one he fears losing", 1],
  ["https://worrydream.com/MagicInk/", "Magic Ink", "Software as graphic design", 0],
  ["https://kk.org/thetechnium/1000-true-fans/", "1,000 True Fans", "How few people you need to sell to", 1],
  ["https://paulgraham.com/ds.html", "Do Things that Don't Scale", "Send to every founder who asks how to sell", 0],
  ["https://how.complexsystems.fail/", "How Complex Systems Fail", "Read again before the next big launch", 0],
  ["https://www.w3.org/Provider/Style/URI", "Cool URIs don't change", "Why saved links rot", 0],
  ["https://waitbutwhy.com/2015/12/the-tail-end.html", "The Tail End", "Count the summers left", 1],
  ["https://boringtechnology.club/", "Choose Boring Technology", "Three innovation tokens", 0],
  ["http://www.incompleteideas.net/IncIdeas/BitterLesson.html", "The Bitter Lesson", "Short, and worth it every year", 1],
  ["https://norvig.com/21-days.html", "Teach Yourself Programming in Ten Years", "First principles over shortcuts", 1],
  ["https://hapgood.us/2015/10/17/the-garden-and-the-stream-a-technopastoral/", "The Garden and the Stream", "A library is a garden", 0],
  ["https://vimeo.com/36579366", "Inventing on Principle", "See the result while you make it", 0],
  ["https://x.com/jack/status/20", "just setting up my twttr", "The first post. Opener for a talk", 1],
  ["https://en.wikipedia.org/wiki/Memex", "Memex", "The desk that was a memory", 0],
  ["https://www.allaboutbirds.org/guide/Common_Raven", "Common Raven", "How the real birds fly", 1],
].map((l) => link(...l));
const words = () => fold($("q").value.trim()).split(/\s+/).filter(Boolean);
let shown = LINKS;

// ---------- where the raven is in each part ----------
const cv = $("c"),
  sand = stage(cv);
let W = 1,
  H = 1,
  Rt = 1;
const small = () => W < 760;
const LEFT = { Y: 0.12, R: -0.38 }, // which way it flies
  RIGHT = { Y: 3.02, R: 0.38 };
let own = LINKS[1]; // the link whose feather is shown
const PARTS = {
  top: () => ({ pal: HOME, x: 0.66, y: 0.36, z: 0.31, sx: 0.54, sy: 0.33, sz: 0.36, ...LEFT }),
  save: () => ({ pal: PAL[0], x: 0.25, y: 0.5, z: 0.32, sx: 0.48, sy: 0.215, sz: 0.27, ...RIGHT }),
  find: () => ({ pal: PAL[2], x: 0.74, y: 0.48, z: 0.34, sx: 0.52, sy: 0.215, sz: 0.27, ...LEFT }),
  feather: () => ({ pal: own.pal, x: 0.25, y: 0.5, z: 0.34, sx: 0.6, sy: 0.215, sz: 0.27, M: 1, ...LEFT }),
  reads: () => ({ pal: PAL[4], x: 0.6, y: -1.1, z: 0.34, sx: 0.5, sy: -1, sz: 0.27, ...LEFT }),
  yours: () => ({ pal: HOME, x: 0.73, y: 0.5, z: 0.36, sx: 0.5, sy: 0.215, sz: 0.27, ...LEFT }),
};
const parts = Object.keys(PARTS).map((id) => ({ id, el: $(id), in: $(id).firstElementChild }));
const P = { Y: 0.12, X: 0.78, R: -0.38, H: -0.75, p1: 0.8, p2: 1, nod: 0, M: 0, B: 0, V: 0, K: 0, yaw: 0, pit: 0, col: HOME.map(rgb) };
let part = "top",
  far = 0, // how much of the saving part is behind us, 0 to 1
  clock = 0,
  ph = 0,
  beat = 0,
  prev = 0,
  drag = [0, 0],
  dn = null;
const flap = () => {
  beat = 1;
  ph = Math.PI / 2;
};
const look0 = () => {
  let now = parts[0];
  for (const p of parts) {
    if (p.el.getBoundingClientRect().top <= H * 0.5) now = p;
    // words leave before the raven crosses them
    const b = p.in.getBoundingClientRect().bottom / H;
    p.in.style.opacity = Math.max(0, Math.min(1, (b - 0.5) / 0.32));
  }
  const r = $("save").getBoundingClientRect();
  far = Math.max(0, Math.min(1, -r.top / (r.height - H || 1)));
  if (now.id !== part) {
    part = now.id;
    flap();
  }
  caught();
};
const size = () => {
  W = innerWidth;
  H = innerHeight;
  Rt = Math.min(devicePixelRatio || 1, 2);
  cv.width = cv.clientWidth * Rt;
  cv.height = cv.clientHeight * Rt;
  look0();
};
const chase = (k, t, dt, r) => (P[k] = calm.matches ? t : P[k] + (t - P[k]) * (1 - Math.exp(-dt * r)));
const st = FE.map(() => ({ drop: 0, fill: 1 }));
const step = (ms) => {
  const dt = Math.min(0.04, (ms - prev) / 1000 || 0.016);
  prev = ms;
  if (!calm.matches) clock += dt;
  const t = PARTS[part](),
    s = small(),
    ch = cv.clientHeight,
    unit = s ? Math.min(ch * 0.5, W) : Math.min(ch, W * 0.62),
    to = { x: W * (s ? t.sx : t.x), y: ch * (s ? t.sy : t.y), z: unit * (s ? t.sz : t.z) };
  if (step.jump) {
    Object.assign(P, to);
    step.jump = 0;
  }
  for (const k of ["x", "y", "z"]) {
    chase(k, to[k], dt, 2.6);
    P[k + "2"] = P[k] * (k === "z" ? 1.05 : 1);
  }
  chase("Y", t.Y, dt, 2.6);
  chase("R", t.R, dt, 2.6);
  const M = t.M || 0;
  P.M = calm.matches ? M : P.M + Math.sign(M - P.M) * Math.min(Math.abs(M - P.M), dt / 1.25);
  P.B = calm.matches ? 0 : Math.max(0, P.B - dt / 0.9);
  beat = calm.matches ? 0 : Math.max(0, beat - dt / 2.6);
  const b = beat > 0 ? Math.sin((Math.min(1, (1 - beat) * 3) * Math.PI) / 2) * Math.min(1, beat * 2.2) : 0,
    amp = 0.085 + 0.42 * b;
  ph += dt * (1.05 + 8.5 * b);
  chase("p1", 0.36 + Math.sin(ph) * amp - 0.1 * b, dt, 12);
  chase("p2", 0.32 + Math.sin(ph - 0.95) * amp * 1.35 - 0.05 * b, dt, 12);
  chase("nod", Math.sin(clock * 0.7) * 0.04, dt, 4);
  chase("K", b, dt, b > P.K ? 9 : 1.6);
  chase("yaw", drag[0], dt, 7);
  chase("pit", drag[1], dt, 7);
  if (!dn) drag = drag.map((v) => v * Math.exp(-dt * 0.5));
  t.pal.forEach((c, i) => rgb(c).forEach((v, j) => (P.col[i][j] += (v - P.col[i][j]) * (calm.matches ? 1 : 1 - Math.exp(-dt * 5.5)))));
  const css = P.col.map((c) => `rgb(${c.map((v) => Math.round(v * 255))})`);
  if (css + "" !== step.css) {
    step.css = css + "";
    ["--g", "--i", "--h"].forEach((k, i) => document.documentElement.style.setProperty(k, css[i]));
    document.querySelector("meta[name=theme-color]").content = t.pal[0];
  }
  const kept = part === "save" ? Math.round(far * FEATHERS) : FEATHERS;
  FE.forEach((f, i) => {
    const s = st[i],
      own = f[7] >= 0,
      drop = own && part === "find" && !shown.includes(LINKS[f[7] % LINKS.length]) ? 1 : 0,
      fill = own && f[7] >= kept ? 0.04 : 1;
    if (calm.matches) Object.assign(s, { drop, fill });
    else {
      s.drop += Math.sign(drop - s.drop) * Math.min(Math.abs(drop - s.drop), dt / 0.9);
      s.fill += (fill - s.fill) * (1 - Math.exp(-dt * 4));
    }
    FT.set([f[0], f[1], f[2], f[3], f[4], f[5], f[6], 0, 0, s.drop, s.fill, 0], i * 12);
  });
};
const paint = () => sand.paint({ W, H: cv.clientHeight, Rt, P, clock, x: own });
const loop = (ms) => {
  step(ms);
  paint();
  requestAnimationFrame(loop);
};

// ---------- saving ----------
const caught = () => {
  const n = Math.round(far * FEATHERS),
    x = LINKS[Math.max(0, n - 1) % LINKS.length],
    key = n ? n + "" : "none";
  if (caught.key === key) return;
  caught.key = key;
  $("caught").firstChild.textContent = n ? x.title : "An empty wing";
  $("caught").lastChild.textContent = n
    ? `${n === 1 ? "The first link" : `Link number ${n}`}, from the ${x.from ? "phone" : "browser"}`
    : "Scroll to save the first link";
};

// ---------- searching ----------
const lit = (s, w) => {
  const f = fold(s),
    on = [...s].map(() => false);
  for (const k of w) for (let i = f.indexOf(k); i > -1; i = f.indexOf(k, i + k.length)) on.fill(true, i, i + k.length);
  return [...s].map((c, i) => (on[i] && !on[i - 1] ? "<mark>" : "") + esc(c) + (on[i] && !on[i + 1] ? "</mark>" : "")).join("");
};
$("q").oninput = () => {
  const w = words();
  shown = w.length ? LINKS.filter((x) => w.every((k) => x.hay.includes(k))) : LINKS;
  $("hits").innerHTML = !w.length
    ? ""
    : shown.length
      ? shown
          .slice(0, 3)
          .map((x) => `<div><b>${lit(x.title, w)}</b>${lit(x.note, w)}</div>`)
          .join("")
      : "<div>None of the examples has that. Try fail, garden or raven.</div>";
};
$("try").onsubmit = (e) => e.preventDefault();

// ---------- a feather for any address ----------
const show = (x) => {
  own = x;
  if (!calm.matches) P.B = 0.85;
  P.V = 0;
};
let nth = 1;
$("next").onclick = () => {
  nth = (nth + 1) % LINKS.length;
  $("u").value = LINKS[nth].url;
  show(LINKS[nth]);
};
$("u").oninput = () => {
  const url = $("u").value.trim();
  if (url) show(look(url));
};
$("draw").onsubmit = (e) => e.preventDefault();

// ---------- pointer ----------
$("fly").onclick = flap;
cv.addEventListener("pointerdown", (e) => {
  dn = { x: e.clientX, y: e.clientY, d: [...drag] };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener("pointermove", (e) => {
  if (!dn) return;
  if (Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 8) dn.moved = true;
  if (dn.moved) drag = [dn.d[0] - ((e.clientX - dn.x) / W) * 2.6, Math.max(-0.7, Math.min(0.7, dn.d[1] + ((e.clientY - dn.y) / H) * 1.6))];
});
cv.addEventListener("pointerup", () => {
  if (dn && !dn.moved) flap();
  dn = null;
});
cv.addEventListener("pointercancel", () => (dn = null));

// ---------- begin ----------
size();
step.jump = 1;
step(0);
addEventListener("scroll", look0, { passive: true });
addEventListener("resize", size);
requestAnimationFrame(loop);
// The browser check runs without a graphics card, so it steps the animation by hand.
self.muninn = {
  frames: (n) => {
    for (let i = 0; i < n; i++) step(prev + 16);
    paint();
  },
};
