// The page: which screen is showing, what moves, and what a click does.
import { FE, FT, wing, rgb, stage, hash } from "./raven.js";
import { HOME, PAL, FEATHERS, fold, brief, dayOf, index, update, make, seat, api } from "./library.js";

const $ = (i) => document.getElementById(i),
  esc = (s) => s.replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let items = [],
  shown = items,
  shelf = new Set(), // what is picked in the row of tags: fav, none (no tag yet), or # and a tag
  tab = "later", // the half of the Reading screen that shows
  picked = null, // the links selected on the wall, while selecting
  from = "", // tags, when the wall was opened from there
  mode = "home", // home, list (narrowed from home), reading, tags, highlights, wall, open, add, keys, door
  cur = null,
  ready = false,
  sound = false,
  highlightsOn = true;
const where = (x) => `${x.src}, saved ${x.day}`;
const words = () => fold($("q").value.trim()).split(/\s+/).filter(Boolean);
const on = (k) => (x) => (k === "fav" ? x.fav : k === "none" ? !x.tags.length : x.tags.includes(k.slice(1)));
const reading = (k) => {
  const all = items.filter((x) => x.reading === k);
  return k === "read" ? all.sort((a, b) => b.readAt - a.readAt) : all;
};
// Several tags show the links that have any of them. Favorites narrows whatever is picked beside it.
const fits = (x) => {
  const tags = [...shelf].filter((k) => k !== "fav");
  return (!shelf.has("fav") || x.fav) && (!tags.length || tags.some((k) => on(k)(x)));
};
const narrowed = () => shelf.size > 0 || words().length > 0;
const found = () => {
  if (mode === "reading" || (mode === "open" && back === "reading")) return reading(tab).filter(fits);
  const w = words(),
    all = shelf.size ? items.filter(fits) : items;
  return w.length ? all.filter((x) => w.every((k) => x.hay.includes(k))) : all;
};
const tagged = (x, w) => x.tags.map((t) => "#" + t).filter((t) => w.some((k) => fold(t).includes(k)));
// The text with every match marked.
const lit = (s, w) => {
  const c = [...s],
    f = fold(s),
    on = c.map(() => 0);
  for (const k of w) for (let i = f.indexOf(k); i > -1; i = f.indexOf(k, i + k.length)) on.fill(1, i, i + k.length);
  let o = "",
    p = 0;
  c.forEach((ch, i) => {
    if (on[i] !== p) {
      o += on[i] ? "<mark>" : "</mark>";
      p = on[i];
    }
    o += esc(ch);
  });
  return o + (p ? "</mark>" : "");
};

// How far each feather is lifted, fallen and filled.
const st = FE.map(() => ({ hi: 0, drop: 0, fill: 1 }));
const quill = (i, t, u = 0) => {
  const f = FE[i],
    L = f[4] * (1 + 0.1 * st[i].hi),
    g = f[3] + f[6] * t * 1.4,
    a = f[1] + Math.cos(g) * t * L - Math.sin(g) * u * f[5],
    c = f[2] - Math.sin(g) * t * L - Math.cos(g) * u * f[5];
  return f[0] ? wing(f[0], a, c, 0.1 * t * t * L + st[i].hi * 0.05 * t, P.p1, P.p2) : [-0.45 + c, 0.02 - 0.1 * t * t, a];
};

const cv = $("c"),
  sand = stage(cv);
let W = 1,
  H = 1,
  Rt = 1;
const small = () => W < 760;
const size = () => {
  const w0 = W;
  W = $("app").clientWidth;
  H = $("app").clientHeight;
  Rt = Math.min(devicePixelRatio || 1, 2);
  cv.width = W * Rt;
  cv.height = H * Rt;
  fit();
  if (W !== w0 && mode === "wall") wall();
  if (W !== w0 && mode === "tags") tagWall();
};
// P is everything that moves. Each value chases its target.
const P = {
  Y: 0.12,
  X: 0.78,
  R: -0.38,
  H: -0.75,
  f1: 0.36,
  f2: 0.32,
  p1: 0.8,
  p2: 1,
  nod: 0,
  x: 0,
  y: 0,
  z: 1,
  x2: 0,
  y2: 0,
  z2: 1,
  M: 0,
  B: 0,
  V: 0,
  K: 0,
  yaw: 0,
  pit: 0,
  yaw2: 0,
  col: HOME.map(rgb),
};
let turn = null,
  hold = false,
  clock = 0,
  ph = 0,
  beat = 0,
  drag = [0, 0],
  still = 0,
  prev = 0,
  feather = null;
const place = () => {
  const s = small();
  const f = s ? { x2: W * 0.66, y2: H * 0.29 - $("open").scrollTop, z2: H * 0.142 } : { x2: W * 0.785, y2: H * 0.545, z2: H * 0.345 };
  if (mode === "keys" && s) return { x: W * 0.5, y: H * 0.86, z: Math.min(W * 0.17, H * 0.08), ...f };
  if ((mode === "reading" || mode === "highlights") && s) return { x: W * 0.52, y: -H * 0.3, z: H * 0.1, ...f }; // it flies off, the list needs the room
  if (mode === "list" || mode === "reading" || mode === "highlights")
    return s
      ? { x: W * 0.52, y: ($("shelves").hidden ? 112 : 160) + H * 0.12, z: Math.min(W * 0.2, H * 0.09), ...f }
      : { x: W * 0.8, y: H * 0.5, z: Math.min(H * 0.29, W * 0.165), ...f };
  return s
    ? { x: W * 0.52, y: H * 0.33, z: Math.min(W * 0.3, H * 0.142), ...f }
    : { x: W * 0.725, y: H * 0.52, z: Math.min(H * 0.345, W * 0.215), ...f };
};
const go1 = (k, t, dt, r) => {
  P[k] = calm.matches ? t : P[k] + (t - P[k]) * (1 - Math.exp(-dt * r));
};
const step = (ms) => {
  const dt = Math.min(0.04, (ms - prev) / 1000 || 0.016);
  prev = ms;
  if (!calm.matches) clock += dt;
  const t = place();
  if (step.jump) {
    Object.assign(P, t);
    step.jump = 0;
  }
  for (const k of ["x", "y", "z", "x2", "z2"]) go1(k, t[k], dt, 4);
  go1("y2", t.y2, dt, mode === "open" ? 18 : 4); // on a phone it scrolls away with the words
  const single = mode === "open",
    M = single ? 1 : 0;
  // a constant-rate morph reads as pouring, so M moves linearly
  if (calm.matches) {
    P.M = M;
    P.B = 0;
  } else {
    P.M += Math.sign(M - P.M) * Math.min(Math.abs(M - P.M), dt / 1.25);
    if (turn) {
      turn.t += dt;
      P.B = Math.min(1, P.B + dt / 0.5);
      if (P.B >= 1) {
        const x = turn.x;
        P.V = -P.V;
        turn = null;
        cur = feather = x;
        P.fast = 1;
        fill();
        slide(P.V, 0);
      }
    } else if (!hold) P.B = Math.max(0, P.B - dt / (P.fast ? 0.85 : 1.5));
    if (P.B === 0 && !hold) {
      P.V = 0;
      P.fast = 0;
    }
  }
  beat = Math.max(0, beat - dt / 2.6);
  still = Math.max(0, still - dt);
  const b = beat > 0 ? Math.sin((Math.min(1, (1 - beat) * 3) * Math.PI) / 2) * Math.min(1, beat * 2.2) : 0,
    idle = still > 0 ? 0.12 : 1;
  ph += dt * (1.05 + 8.5 * b);
  const amp = 0.085 * idle + 0.42 * b;
  go1("p1", P.f1 + Math.sin(ph) * amp - 0.1 * b, dt, 12);
  go1("p2", P.f2 + Math.sin(ph - 0.95) * amp * 1.35 - 0.05 * b, dt, 12);
  go1("nod", Math.sin(clock * 0.7) * 0.04 + (cur && mode === "home" ? -0.13 : 0), dt, 4);
  go1("K", b, dt, b > P.K ? 9 : 1.6);
  go1("yaw", drag[0], dt, 7);
  go1("pit", drag[1], dt, 7);
  if (!dn) {
    drag[0] *= Math.exp(-dt * 0.25);
    drag[1] *= Math.exp(-dt * 0.25);
  }
  const pal = mode === "open" && feather ? feather.pal : HOME;
  if (pal !== step.pal) {
    step.pal = pal;
    document.querySelector("meta[name=theme-color]").content = pal[0];
  }
  pal.forEach((c, i) => rgb(c).forEach((v, j) => (P.col[i][j] += (v - P.col[i][j]) * (calm.matches ? 1 : 1 - Math.exp(-dt * 5.5)))));
  const css = P.col.map((c) => `rgb(${c.map((v) => Math.round(v * 255))})`);
  if (css + "" !== step.css) {
    step.css = css + "";
    ["--g", "--i", "--h"].forEach((k, i) => document.documentElement.style.setProperty(k, css[i]));
  }
  const own = new Map(items.map((x) => [x.slot, x])),
    q = mode === "reading" || narrowed();
  FE.forEach((f, i) => {
    const s = st[i],
      x = f[7] < 0 ? null : own.get(f[7]),
      hi = x && x === cur && mode !== "open" ? 1 : 0,
      drop = x && q && !shown.includes(x) ? 1 : f[7] >= 0 && !x && q ? 1 : 0,
      fill = f[7] < 0 ? 1 : x ? 1 : 0.3;
    if (calm.matches) Object.assign(s, { hi, drop, fill });
    else {
      s.hi += (hi - s.hi) * (1 - Math.exp(-dt * 11));
      s.drop += Math.sign(drop - s.drop) * Math.min(Math.abs(drop - s.drop), dt / 0.9);
      s.fill += (fill - s.fill) * (1 - Math.exp(-dt * 3));
    }
    FT.set([f[0], f[1], f[2], f[3], f[4], f[5], f[6], 0, s.hi, s.drop, s.fill, 0], i * 12);
  });
};
const NONE = { url: "", seed: 0.5, pat: 0 };
const paint = () => sand.paint({ W, H, Rt, P, clock, x: feather || items[0] || NONE });

const loop = (ms) => {
  step(ms);
  if (!/wall|tags/.test(mode) || P.M > 0) paint();
  requestAnimationFrame(loop);
};
const proj = (p) => {
  let [x, y, z] = p,
    a = P.Y + P.yaw,
    c = Math.cos(a),
    s = Math.sin(a);
  [x, z] = [-(x * c + z * s), z * c - x * s];
  a = P.X + P.pit;
  c = Math.cos(a);
  s = Math.sin(a);
  [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(P.R);
  s = Math.sin(P.R);
  [x, y] = [x * c - y * s, x * s + y * c];
  const r = 5.2 / (5.2 - z);
  return [P.x + x * P.z * r, P.y - y * P.z * r];
};
// The feather under the pointer: nearest quill, both wings, only ones that hold a link.
const at = (px, py) => {
  let best = null,
    bd = 1e9;
  FE.forEach((f, i) => {
    const x = f[7] >= 0 && items.find((y) => y.slot === f[7]);
    if (!x || st[i].drop > 0.5) return;
    let a = proj(quill(i, 0.3));
    for (let k = 1; k <= 6; k++) {
      const b = proj(quill(i, 0.3 + k * 0.117)),
        vx = b[0] - a[0],
        vy = b[1] - a[1],
        h = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / (vx * vx + vy * vy || 1))),
        d = Math.hypot(px - a[0] - vx * h, py - a[1] - vy * h);
      if (d < bd) {
        bd = d;
        best = x;
      }
      a = b;
    }
  });
  return bd < (small() ? 24 : 17) ? best : null;
};
const body = (px, py) => {
  const a = proj([-0.4, 0, 0]),
    b = proj([0.8, 0.07, 0]),
    vx = b[0] - a[0],
    vy = b[1] - a[1],
    h = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - a[0] - vx * h, py - a[1] - vy * h) < P.z * 0.17;
};

// ---------- sound ----------
let ac;
const pluck = (i) => {
  if (!sound || !ac) return;
  const t = ac.currentTime,
    f = 174 * 2 ** (([0, 3, 5, 7, 10][((i % 5) + 5) % 5] + 12 * Math.floor((i % 15) / 5)) / 12);
  for (const [m, v] of [
    [1, 0.09],
    [2.76, 0.025],
  ]) {
    const o = ac.createOscillator(),
      g = ac.createGain();
    o.frequency.value = f * m;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + 0.95);
  }
};
const whoosh = () => {
  if (!sound || !ac) return;
  const n = ac.sampleRate * 1.4,
    b = ac.createBuffer(1, n, ac.sampleRate),
    d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / n) * (0.6 + 0.4 * Math.sin((i / n) * 22));
  const s = ac.createBufferSource(),
    f = ac.createBiquadFilter(),
    g = ac.createGain();
  s.buffer = b;
  f.type = "bandpass";
  f.frequency.value = 620;
  g.gain.value = 0.22;
  s.connect(f).connect(g).connect(ac.destination);
  s.start();
};
const flap = () => {
  beat = 1;
  ph = Math.PI / 2;
  whoosh();
};

// ---------- words ----------
// Largest size at which the title fits its box.
const fitTo = (el, max, min, hgt) => {
  // the widest word in ems, so that no word is cut in two
  const wide = Math.max(...el.textContent.split(/[\s\/]+/).map((s) => s.length * 0.66 + (s.match(/[mw]/gi) || []).length * 0.27));
  let a = min,
    b = max;
  for (let i = 0; i < 8; i++) {
    const m = (a + b) / 2;
    el.style.fontSize = m + "px";
    if (el.scrollHeight <= hgt && wide * m <= el.clientWidth) a = m;
    else b = m;
  }
  el.style.fontSize = a + "px";
};
const fit = () => {
  const s = small();
  if (mode === "home") fitTo($("ht"), s ? 74 : 132, 24, H * (s ? 0.2 : 0.46));
  if (mode === "open") fitTo($("ot"), s ? 64 : 124, 24, H * (s ? 0.17 : 0.36));
};
const hello = () => {
  const n = items.length;
  if (!ready) return "";
  if (!n) return "Nothing here yet. Save a link and it becomes the first feather in the raven's wing.";
  if (n === 1) return "One link you kept. It is the first feather in the raven's wing.";
  const wait = reading("later").length;
  return `${n} links you kept${wait ? `, ${wait} still to read` : ""}. ${n > FEATHERS ? `The newest ${FEATHERS} are the feathers` : "Each one is a feather"} in the raven's wing.`;
};
const say = () => {
  const x = cur;
  $("ht").textContent = x ? x.name : "Muninn";
  $("hl").textContent = x ? x.note || brief(x.desc) : hello();
  $("hl").hidden = !$("hl").textContent;
  $("hm").textContent = x ? where(x) : "";
  $("hm").hidden = !x;
  $("fly").textContent = x ? "Pull it out" : "Make it fly";
  fit();
};
const pick = (x) => {
  if (x === cur) return;
  cur = x;
  if (mode === "home") say();
  if (/list|reading/.test(mode))
    for (const b of document.querySelectorAll("[data-i]")) b.classList.toggle("on", !!x && +b.dataset.i === x.id);
  if (x) pluck(x.slot);
};
const MISS = "Nothing by that name. Try one word from the title, the site or your note.";
const empty = () =>
  words().length
    ? MISS
    : shelf.has("none") && shelf.size === 1
      ? "Every link has a tag."
      : shelf.size
        ? "Nothing here fits what you picked."
        : "No links here yet.";
const line = (x) => [x.host, x.day, { later: "to read", read: "read" }[x.reading], x.fav && "favorite"].filter(Boolean).join(", ");
const blocks = (x) =>
  x.tags.length ? `<i class="ts">${x.tags.map((t) => `<i class="tag" style="${paintOf(t)}">${esc(t)}</i>`).join("")}</i>` : "";
const rows = () => {
  dye();
  const w = words(),
    n = shown.length;
  let h = `<h2>${n ? n + (n === 1 ? " link" : " links") : empty()}</h2>`;
  for (const x of shown) {
    const inD = x.desc && w.some((k) => fold(x.desc).includes(k) && !fold(x.title + x.note).includes(k)),
      s = inD ? x.desc : x.note;
    h += `<button type="button" data-i="${x.id}"><b class="wide">${lit(x.name, w)}</b>${s ? `<span>${lit(s, w)}</span>` : ""}<small>${lit(line(x), w)}</small>${blocks(x)}</button>`;
  }
  $("list").innerHTML = h;
  [...$("list").querySelectorAll("button")].forEach((b, i) => {
    const x = shown[i];
    b.onpointerenter = b.onfocus = () => pick(x);
    b.onclick = () => pull(x);
  });
};

// ---------- the wall: every link, its own picture or its own colours ----------
const tiles = new Map();
const label = (x) => (x.title ? x.name : brief(x.note) || x.name);
// First free cell takes the next link whose shape fits there, so the wall never has holes.
const pack = (list, n) => {
  const g = [],
    free = (r, c, w, h) => {
      if (c + w > n) return false;
      for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (g[r + i]?.[c + j]) return false;
      return true;
    },
    out = [],
    left = [...list];
  let pics = 0;
  const want = (x) => {
    const l = label(x).length;
    if (x.img) return x.ratio < 0.8 ? [1, 2] : x.ratio < 1.5 ? [2, 2] : n > 4 && pics % 7 === 2 ? [4, 2] : [2, 1];
    return l > 44 ? [2, 1] : l > 9 && x.seed > 0.52 ? [1, 2] : l > 20 && x.seed < 0.2 ? [2, 1] : [1, 1];
  };
  for (let r = 0, c = 0; left.length;) {
    while (g[r]?.[c]) {
      if (++c >= n) {
        c = 0;
        r++;
      }
    }
    let i = 0,
      s = null;
    for (; i < Math.min(left.length, 10); i++) {
      const w = want(left[i]);
      if (free(r, c, ...w)) {
        s = w;
        break;
      }
    }
    if (!s) {
      i = Math.max(
        0,
        left.findIndex((x) => !x.img),
      );
      s = [1, 1];
    }
    const x = left.splice(i, 1)[0];
    if (x.img) pics++;
    for (let a = 0; a < s[1]; a++) for (let b = 0; b < s[0]; b++) (g[r + a] ??= [])[c + b] = 1;
    out.push([x, r, c, ...s]);
  }
  const gaps = [];
  g.forEach((row, r) => {
    for (let c = 0; c < n; c++) if (!row[c]) gaps.push([r, c]);
  });
  return [out, gaps, g.length];
};
// Tiles further down are made when the scroll gets near them, so a large library opens as fast as a small one.
let reach = 0;
const G = 4;
const columns = () => {
  const n = W >= 1500 ? 7 : W >= 1140 ? 6 : W >= 900 ? 5 : W >= 760 ? 4 : 2;
  return [n, (W - G * (n - 1)) / n];
};
// The corner of a tile says what it is: a ring is to read, a tick is read, a star is a favorite.
const RING = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.500"/></svg>',
  TICK = '<svg viewBox="0 0 24 24"><path d="M5 12.500l4.700 4.700L19.500 7"/></svg>',
  STAR =
    '<svg viewBox="0 0 24 24" class="f"><path d="M12 2.800l2.800 6 6.500.8-4.800 4.500 1.300 6.500L12 17.400l-5.800 3.200 1.300-6.500L2.700 9.600l6.500-.8z"/></svg>';
const badge = (x, e) => {
  const h = (x.fav ? STAR : "") + (x.reading === "read" ? TICK : x.reading ? RING : "");
  if (e.bd !== h) e.querySelector(".bd").innerHTML = e.bd = h;
  e.classList.toggle("sel", !!picked?.has(x));
  if (picked) e.setAttribute("aria-pressed", picked.has(x));
  else e.removeAttribute("aria-pressed");
  e.title = [x.reading === "later" ? "To read" : x.reading === "read" ? "Read" : "", x.fav ? "Favorite" : ""].filter(Boolean).join(", ");
};
const wall = () => {
  const [n, u] = columns(),
    w = words(),
    [out, gaps, rowsN] = pack(shown, n),
    grid = $("grid"),
    strip = !matchMedia("(hover:hover)").matches || w.length > 0;
  grid.style.height = rowsN * (u + G) + "px";
  grid.querySelectorAll(".x").forEach((e) => e.remove());
  $("wall").classList.toggle("strip", strip);
  $("none").hidden = shown.length > 0;
  $("none").textContent = shown.length ? "" : items.length ? empty() : hello();
  const keep = new Set(out.map((o) => o[0].id));
  for (const [id, e] of tiles)
    if (!keep.has(id)) {
      e.classList.add("gone");
      e.tabIndex = -1;
      if (!items.some((x) => x.id === id)) {
        e.remove();
        tiles.delete(id);
      }
    }
  let drew = false;
  out.forEach(([x, r, c, cw, ch], k) => {
    let e = tiles.get(x.id);
    if (e && e.img !== x.img) {
      e.remove();
      e = null;
    }
    if (!e && r * (u + G) > reach) return;
    const tw = cw * u + (cw - 1) * G,
      th = ch * u + (ch - 1) * G,
      at = `translate(${c * (u + G)}px,${r * (u + G)}px)`,
      fresh = !e;
    if (!e) {
      e = document.createElement("button");
      e.type = "button";
      e.img = x.img;
      e.className = "t" + (x.img ? " pic" : "");
      e.style.setProperty("--tg", x.pal[0]);
      e.style.setProperty("--ti", x.pal[1]);
      e.innerHTML =
        '<i class="bd"></i>' +
        (x.img ? '<img alt="" loading="lazy">' : '<canvas aria-hidden="true"></canvas>') +
        '<span class="c"><b class="wide"></b><small></small></span>';
      if (x.img) {
        const im = e.querySelector("img");
        im.onerror = () => {
          im.remove();
          e.classList.remove("pic");
        };
        im.src = x.img;
      }
      e.onclick = () => (picked ? choose(x) : dive(x, e));
      e.onpointerenter = (v) => {
        if (v.pointerType === "mouse") pluck(x.slot);
      };
      tiles.set(x.id, e);
    }
    e.classList.remove("gone");
    e.tabIndex = 0;
    grid.append(e);
    badge(x, e);
    const b = e.querySelector("b"),
      sm = e.querySelector("small"),
      inD = w.length && w.some((q) => !fold(x.title + x.note + x.host).includes(q) && fold(x.desc).includes(q)),
      extra = x.title ? (inD ? x.desc : x.note) : "";
    b.innerHTML = lit(label(x), w);
    sm.innerHTML =
      (extra && (x.img || cw > ch || inD) ? `<span class="n${inD ? " m" : ""}">${lit(extra, w)}<br></span>` : "") +
      lit([x.src, ...tagged(x, w)].join(", "), w);
    const key = [Math.round(tw), Math.round(th), x.ring, x.url, label(x), strip] + "",
      changed = e.key !== key;
    if (changed) {
      e.key = key;
      e.style.width = tw + "px";
      e.style.height = th + "px";
      const half = !x.img && cw > ch;
      e.classList.toggle("half", half);
      const cc = e.querySelector("canvas");
      if (cc) {
        const tall = ch > cw;
        cc.hidden = cw * ch < 2;
        if (!cc.hidden) {
          cc.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
          tall
            ? sand.plume(x, cc, tw, th, tw * 0.52, th * 0.705, th * 0.245, 0.3)
            : sand.plume(x, cc, tw, th, tw * 0.79, th * 0.52, th * 0.52, -0.5);
          drew = true;
        }
      }
      e.style.transition = "none";
    }
    if (changed) {
      b.style.fontSize = "";
      if (!(x.img && strip)) fitTo(b, x.img ? 46 : cw > 1 ? 44 : 58, n === 2 ? 16 : 15, x.img ? th * 0.6 : ch > cw ? th * 0.4 : th * 0.68);
    }
    if (fresh && !calm.matches) {
      e.style.transition = "none";
      e.style.transform = at;
      e.animate(
        [
          { transform: at + " translateY(60px) scale(.9)", opacity: 0 },
          { transform: at, opacity: 1 },
        ],
        { duration: 620, delay: Math.min(k, 18) * 26, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" },
      );
    } else e.style.transform = at;
    requestAnimationFrame(() => (e.style.transition = ""));
  });
  if (!w.length)
    gaps.forEach(([r, c], i) => {
      const e = document.createElement("span");
      e.className = "x";
      e.style.cssText = `width:${u}px;height:${u}px;transform:translate(${c * (u + G)}px,${r * (u + G)}px);background:${PAL[(i * 2 + 1) % 9][0]}`;
      grid.append(e);
    });
  if (drew) paint();
};
$("wall").onscroll = () => {
  if (mode !== "wall" || $("wall").scrollTop + H * 1.5 < reach) return;
  reach = $("wall").scrollTop + H * 3;
  wall();
};
// A tile floods the screen with its colour, then the feather gathers on it.
const dive = (x, e) => {
  const land = () => {
    pull(x);
    x.pal.forEach((c, i) => (P.col[i] = rgb(c)));
    if (!calm.matches) {
      P.M = 1;
      P.B = 0.8;
      P.V = 1;
      P.fast = 1;
    }
  };
  if (calm.matches) return land();
  const a = $("app").getBoundingClientRect(),
    b = e.getBoundingClientRect(),
    z = a.width / W,
    d = document.createElement("div");
  d.className = "flood";
  d.style.cssText = `background:${x.pal[0]};left:0;top:0;width:100%;height:100%`;
  $("app").append(d);
  const l = (b.left - a.left) / z,
    t = (b.top - a.top) / z;
  d.animate([{ clipPath: `inset(${t}px ${W - l - b.width / z}px ${H - t - b.height / z}px ${l}px)` }, { clipPath: "inset(0)" }], {
    duration: 430,
    easing: "cubic-bezier(.7,0,.2,1)",
    fill: "forwards",
  });
  setTimeout(() => {
    land();
    d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: "forwards" });
    setTimeout(() => d.remove(), 280);
  }, 430);
};

// ---------- next and previous ----------
const slide = (d, out) => {
  if (calm.matches) return;
  for (const e of $("open").firstElementChild.children)
    if (!e.matches(".row"))
      e.animate(
        out
          ? [{}, { transform: `translateX(${-70 * d}px)`, opacity: 0 }]
          : [
              { transform: `translateX(${90 * d}px)`, opacity: 0 },
              { transform: "none", opacity: 1 },
            ],
        { duration: out ? 300 : 620, easing: out ? "ease-in" : "cubic-bezier(.16,1,.3,1)", fill: out ? "forwards" : "none" },
      );
};
const settle = () => {
  for (const e of $("open").firstElementChild.children) {
    e.getAnimations().forEach((a) => a.cancel());
    e.style.transform = "";
  }
};
let spot = 0; // where the open link was in the list, for when it has just left it, like a read one leaves To read
const go = (d) => {
  const n = shown.length,
    now = turn ? turn.x : cur,
    i = shown.indexOf(now);
  if (!n || (n === 1 && i === 0)) return;
  const x = shown[((i < 0 ? spot - (d > 0) : i) + d + n) % n];
  document.activeElement?.blur?.();
  pluck(x.slot);
  flush();
  if (calm.matches) {
    cur = feather = x;
    fill();
    return;
  }
  if (!turn) {
    P.V = -d;
    slide(d, 1);
  }
  turn = { x, t: 0 };
};
$("pv").onclick = () => go(-1);
$("nx").onclick = () => go(1);
let sw = null;
$("app").addEventListener("pointerdown", (e) => {
  if (mode === "open" && e.pointerType === "touch" && !turn && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName))
    sw = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
});
$("app").addEventListener("pointermove", (e) => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x,
    dy = e.clientY - sw.y;
  if (!sw.on) {
    if (Math.abs(dx) < 24) return;
    if (Math.abs(dx) < Math.abs(dy) * 1.6) {
      sw = null;
      return;
    }
    sw.on = hold = true;
    e.target.setPointerCapture?.(e.pointerId);
  }
  P.V = Math.sign(dx) || 1;
  P.B = Math.min(0.85, (Math.abs(dx) / W) * 1.1);
  for (const c of $("open").firstElementChild.children) if (!c.matches(".row")) c.style.transform = `translateX(${dx * 0.55}px)`;
});
const lift1 = (e) => {
  if (!sw) return;
  const s = sw,
    dx = e.clientX - s.x;
  sw = null;
  hold = false;
  if (!s.on) return;
  const eat = (v) => {
    v.preventDefault();
    v.stopPropagation();
  };
  addEventListener("click", eat, { capture: true, once: true });
  const spit = () => removeEventListener("click", eat, true);
  setTimeout(spit, 60);
  addEventListener("pointerdown", spit, { capture: true, once: true }); // a busy phone may run the timer late
  const far = e.type === "pointerup" && (Math.abs(dx) > W * 0.2 || Math.abs(dx) / (e.timeStamp - s.t) > 0.45);
  if (!calm.matches)
    for (const c of $("open").firstElementChild.children)
      if (c.style.transform) {
        const f = c.style.transform;
        c.style.transform = "";
        if (!far) c.animate([{ transform: f }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" });
      }
  if (calm.matches) settle();
  if (far) go(dx < 0 ? 1 : -1);
  else P.fast = 1;
};
$("app").addEventListener("pointerup", lift1);
$("app").addEventListener("pointercancel", lift1);
let back = "home";
const pull = (x) => {
  cur = feather = x;
  if (mode !== "open") back = /list|wall|reading|highlights/.test(mode) ? mode : "home";
  pluck(x.slot);
  to("open");
};
let top0 = 0;
const to = (m) => {
  if (mode === "wall") top0 = $("wall").scrollTop;
  flush();
  mode = m;
  trail(m);
  if (m !== "wall") select(false);
  $("nav").hidden = m === "door";
  for (const [id, k] of [
    ["mode", "wall"],
    ["nr", "reading"],
    ["nt", "tags"],
    ["nh", "highlights"],
    ["plus", "add"],
  ])
    m === k ? $(id).setAttribute("aria-current", "page") : $(id).removeAttribute("aria-current");
  $("find").hidden = !/home|list|wall/.test(m);
  $("hero").hidden = $("foot").hidden = m !== "home";
  $("open").hidden = m !== "open";
  $("list").hidden = m !== "list";
  $("wall").hidden = m !== "wall";
  $("reading").hidden = m !== "reading";
  $("tags").hidden = m !== "tags";
  $("highlights").hidden = m !== "highlights";
  $("sel").hidden = m !== "wall";
  $("app").classList.toggle("walled", m === "wall");
  $("app").classList.toggle("flat", m === "wall" || m === "tags");
  $("add").hidden = m !== "add";
  $("keys").hidden = m !== "keys";
  $("door").hidden = m !== "door";
  turn = null;
  hold = false;
  if (/list|wall|reading/.test(m)) shown = found();
  shelves();
  if (m === "wall") {
    reach = top0 + H * 3;
    wall();
    $("wall").scrollTop = top0;
  }
  drag = [0, 0];
  if (m === "home") say();
  if (m === "list") rows();
  if (m === "reading") readings();
  if (m === "tags") tagWall();
  if (m === "highlights") renderHighlights();
  if (m === "open") fill();
  if (m === "add") {
    cur = null;
    $("url").value = "";
    $("bad").textContent = "";
    $("url").focus();
  }
  if (m === "keys") {
    $("kt").value = $("kb").textContent = "";
    $("ks").hidden = true;
    keys();
  }
  if (m === "door") door();
  cv.style.cursor = "";
};
const PLAIN = {
  Instagram: "Instagram does not share its captions, so your note is what search will find.",
  LinkedIn: "LinkedIn does not share the text of its posts, so your note is what search will find.",
};
const facts = () => {
  const x = cur;
  $("ot").textContent = x.title || x.name;
  $("om").textContent = where(x) + (x.via ? ` from ${x.via}` : "");
  $("od").textContent =
    x.desc ||
    (x.status === "pending"
      ? "Reading the page."
      : x.title
        ? ""
        : PLAIN[x.src] || "This page could not be read, so your note is what search will find.");
  $("od").hidden = !$("od").textContent;
  if (document.activeElement !== $("note")) $("note").value = x.note;
  $("go").href = x.url;
  $("bk").textContent =
    back === "list"
      ? "Back to the list"
      : back === "wall"
        ? "Back to the links"
        : back === "reading"
          ? "Back to Reading"
          : back === "highlights"
            ? "Back to Highlights"
            : "Put it back";
  if (shown.includes(x)) spot = shown.indexOf(x);
  $("at").textContent = shown.includes(x) ? `${spot + 1} of ${shown.length}` : "";
  marks();
  tagRow();
  linkHighlights();
  fit();
};
const fill = () => {
  settle();
  $("note").value = cur.note;
  facts();
  $("open").scrollTop = 0;
};
const marks = () => {
  $("td").setAttribute("aria-pressed", cur.reading === "later");
  $("rd").setAttribute("aria-pressed", cur.reading === "read");
  $("fv").setAttribute("aria-pressed", cur.fav);
  const st = cur.ring ? cur.radarStatus : "";
  $("rad").textContent =
    st === "sent"
      ? "Sent to Radar"
      : st === "pending"
        ? "Sending to Radar…"
        : st === "failed"
          ? "Radar failed"
          : cur.ring
            ? "Marked for Radar"
            : "Mark for Radar";
  $("rad").title = st === "failed" && cur.radarError ? cur.radarError : "";
  $("rad").disabled = false;
  $("rad").setAttribute("aria-pressed", cur.ring);
};
const tagRow = () => {
  const x = cur;
  dye();
  $("tl").innerHTML = x.tags
    .map((t) => `<button class="tag" type="button" style="${paintOf(t)}" aria-label="Remove the tag ${esc(t)}">${esc(t)}</button>`)
    .join("");
  [...$("tl").children].forEach((b, i) => {
    b.onclick = () => retag(x.tags.filter((_, j) => j !== i));
  });
  known(x.tags);
};
const known = (but = []) => {
  $("known").innerHTML = [...count().keys()]
    .filter((t) => !but.includes(t))
    .map((t) => `<option value="${esc(t)}">`)
    .join("");
};
const retag = (list) => {
  cur.tags = [...new Set(list)].slice(0, 20);
  index(cur);
  later(cur);
  tagRow();
};
const typed = (e) => {
  const more = e.value
    .split(",")
    .map((t) =>
      t
        .replace(/\s+/g, " ")
        .replace(/^[ #]+|[ #]+$/g, "")
        .toLowerCase(),
    )
    .filter(Boolean);
  e.value = "";
  return more;
};
const addTag = () => {
  const more = typed($("tag"));
  if (more.length) retag([...cur.tags, ...more]);
};
// ---------- highlights ----------
const allHighlights = () =>
  items
    .flatMap((x) => (x.highlights || []).map((h) => ({ ...h, link: x, title: x.title || x.name, url: x.url, host: x.host })))
    .sort((a, b) => b.added - a.added || b.id - a.id);
const applyHighlightsSetting = (on) => {
  highlightsOn = on !== false;
  $("nh").hidden = !highlightsOn;
  $("hgt").setAttribute("aria-pressed", highlightsOn);
  $("hgt").innerHTML = `Highlights<span> ${highlightsOn ? "on" : "off"}</span>`;
  if (!highlightsOn && mode === "highlights") home();
  if (mode === "open") linkHighlights();
};
const makeHighlightEl = (h, showSource) => {
  const li = document.createElement("li");
  li.className = "hl-item";
  if (showSource) {
    const head = document.createElement("div");
    head.className = "hl-head";
    const src = document.createElement("button");
    src.className = "hl-src";
    src.type = "button";
    src.textContent = h.title || h.url;
    src.onclick = () => pull(h.link);
    head.append(src);
    li.append(head);
  }
  const q = document.createElement("blockquote");
  q.textContent = h.text;
  const note = document.createElement("textarea");
  note.className = "hl-note";
  note.value = h.note || "";
  note.placeholder = "Add a note on this highlight";
  note.setAttribute("aria-label", "Highlight note");
  note.onchange = async () => {
    const next = note.value;
    const target = h.link.highlights.find((y) => y.id === h.id);
    if (target) target.note = next;
    index(h.link);
    try {
      await send("highlights/" + h.id, { note: next });
      tell("Highlight note saved");
    } catch (e) {
      tell("Not saved. " + e.message);
    }
  };
  const foot = document.createElement("div");
  foot.className = "hl-foot";
  const meta = document.createElement("span");
  meta.className = "hl-meta";
  meta.textContent = `${h.link.src}, saved ${dayOf(h.added)}`;
  const rm = document.createElement("button");
  rm.className = "txt";
  rm.type = "button";
  rm.textContent = "Remove";
  rm.onclick = async () => {
    const parent = h.link;
    const savedList = parent.highlights;
    parent.highlights = savedList.filter((y) => y.id !== h.id);
    index(parent);
    mode === "open" ? linkHighlights() : renderHighlights();
    try {
      await send(`highlights/${h.id}/remove`, {});
      tell("Highlight removed", "Undo", async () => {
        try {
          await send(`highlights/${h.id}/restore`, {});
          await refresh();
        } catch (e) {
          tell("Not back yet. " + e.message);
        }
      });
    } catch (e) {
      parent.highlights = savedList;
      index(parent);
      mode === "open" ? linkHighlights() : renderHighlights();
      tell("Not removed. " + e.message);
    }
  };
  foot.append(meta, rm);
  li.append(q, note, foot);
  return li;
};
const linkHighlights = () => {
  const list = (cur && cur.highlights) || [];
  $("hls").hidden = !highlightsOn || !list.length;
  $("hl-list").replaceChildren(...(highlightsOn ? list.map((h) => makeHighlightEl({ ...h, link: cur }, false)) : []));
};
const renderHighlights = () => {
  const all = allHighlights(),
    q = fold($("hq").value.trim()).split(/\s+/).filter(Boolean),
    shownH = q.length
      ? all.filter((h) => {
          const hay = fold([h.text, h.note, h.title, h.url, h.host].join("\n"));
          return q.every((w) => hay.includes(w));
        })
      : all;
  $("hcount").textContent = all.length ? String(all.length) : "";
  if (!shownH.length) {
    const p = document.createElement("li");
    p.className = "hl-empty wide";
    p.textContent = all.length
      ? "No highlights match that search."
      : "No highlights yet. Select text on any page with the Muninn extension, or import a JSON file.";
    $("hlist").replaceChildren(p);
    return;
  }
  $("hlist").replaceChildren(...shownH.map((h) => makeHighlightEl(h, true)));
};
const downloadFile = (name, text, type) => {
  const blob = new Blob([text], { type }),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};
$("hq").oninput = () => mode === "highlights" && renderHighlights();
$("hexj").onclick = () => {
  const data = allHighlights().map((h) => ({
    id: h.uid || String(h.id),
    text: h.text,
    note: h.note || "",
    url: h.url,
    title: h.title,
    hostname: h.host,
    createdAt: new Date(h.added * 1000).toISOString(),
    updatedAt: new Date(h.updated * 1000).toISOString(),
    selectionPrefix: h.prefix || "",
    selectionSuffix: h.suffix || "",
  }));
  downloadFile("web-highlights.json", JSON.stringify(data, null, 2) + "\n", "application/json");
};
$("hexm").onclick = () => {
  const parts = allHighlights().map((h) => {
    const note = h.note.trim() ? `\n\nNote: ${h.note.trim()}` : "";
    return `## [${h.title.replace(/([\[\]])/g, "\\$1")}](${h.url})\n\n- Site: ${h.host}\n- Saved: ${dayOf(h.added)}\n\n> ${h.text.replace(/\n/g, "\n> ")}${note}`;
  });
  downloadFile("web-highlights.md", ["# Web Highlights", "", ...parts].join("\n\n").trimEnd() + "\n", "text/markdown");
};
$("himp").onclick = () => $("hfile").click();
$("hfile").onchange = async () => {
  const file = $("hfile").files[0];
  $("hfile").value = "";
  if (!file) return;
  $("hmsg").textContent = "Importing…";
  try {
    const parsed = JSON.parse(await file.text());
    const list = Array.isArray(parsed) ? parsed : parsed.highlights;
    if (!Array.isArray(list)) throw new Error("Choose a highlights JSON array (such as web-highlights.json).");
    const got = await send("highlights/import", { items: list });
    $("hmsg").textContent = `Imported ${got.added}, skipped ${got.skipped}.`;
    rev = -1;
    await refresh();
  } catch (e) {
    $("hmsg").textContent = e.message;
  }
};
$("tag").onkeydown = (e) => {
  if ((e.key !== "Enter" && e.key !== ",") || e.isComposing) return;
  e.preventDefault();
  addTag();
};
$("tag").onblur = () => cur && addTag();
const mark = (x, k) => {
  x.reading = k;
  x.readAt = k === "read" ? Date.now() / 1000 : null;
  later(x);
};
for (const [id, k] of [
  ["td", "later"],
  ["rd", "read"],
])
  $(id).onclick = () => {
    mark(cur, cur.reading === k ? "" : k);
    pluck(cur.reading ? 9 : 4);
    marks();
    flush();
  };
$("fv").onclick = () => {
  cur.fav = !cur.fav;
  pluck(cur.fav ? 9 : 4);
  marks();
  later(cur);
  flush();
};
// Back from a page that was waiting to be read: one press takes it off the list.
let opened = null;
$("go").onclick = () => (opened = cur.reading === "later" ? cur : null);
const returned = () => {
  const x = opened;
  opened = null;
  if (x?.reading !== "later" || !items.includes(x)) return;
  tell("Finished reading?", "Mark as read", () => {
    mark(x, "read");
    pluck(9);
    flush();
    redraw();
  });
};

// ---------- tags: each one has its own colours ----------
const count = (all = items) => {
  dye();
  const n = new Map();
  for (const x of all) for (const t of x.tags) n.set(t, (n.get(t) || 0) + 1);
  return new Map([...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
};
let pals = new Map();
// Its own colour each time, the oldest tag choosing first, and no two alike until all nine are taken.
const dye = () => {
  pals = new Map();
  let free = [];
  for (const x of [...items].sort((a, b) => a.id - b.id))
    for (const t of x.tags) {
      if (pals.has(t)) continue;
      if (!free.length) free = [...PAL];
      pals.set(t, free.splice(Math.floor(hash(t + "tag") * free.length), 1)[0]);
    }
};
const palOf = (t) => pals.get(t) || PAL[0];
// On a page of the same colour the tag swaps its two colours, so it still stands out.
const paintOf = (t) => {
  let [g, i] = palOf(t);
  if (mode === "open" && cur?.pal[0] === g) [g, i] = [i, g];
  return `--tg:${g};--ti:${i}`;
};
// The row of tags to pick from. It stands under the search, and on the Reading screen above its list.
let pressed = null; // the one just pressed stays in sight. A tap on an iPhone does not focus it
const fillShelf = (e, all, whole) => {
  const n = count(all),
    stars = all.filter((x) => x.fav).length,
    one = (k, name, much, style = "") => {
      const is = k ? shelf.has(k) : !shelf.size;
      return `<button class="tag${style ? "" : " line"}" type="button"${style && ` style="${style}"`} data-k="${esc(k)}" aria-pressed="${is}">${esc(name)} <small>${much}</small></button>`;
    };
  // what is picked stays in the row even when nothing has it any more, so it can be taken off
  for (const k of shelf) if (k[0] === "#" && !n.has(k.slice(1))) n.set(k.slice(1), 0);
  let h = stars || shelf.has("fav") ? one("fav", "Favorites", stars) : "";
  if (shelf.has("none")) h += one("none", "No tag yet", all.filter(on("none")).length);
  for (const [t, much] of n) h += one("#" + t, t, much, paintOf(t));
  if (h && whole) h = one("", "All", all.length) + h;
  e.hidden = !h;
  if (e.was === h) return;
  const had = e.contains(document.activeElement),
    along = e.scrollLeft;
  e.was = h;
  e.innerHTML = h;
  e.scrollLeft = along;
  const now = (k) => [...e.children].find((b) => b.dataset.k === k);
  if (had) now(pressed)?.focus({ preventScroll: true });
  // only the row moves, and only for a new pick: on Reading the list below may be scrolled
  const picks = [...shelf].join("\n"),
    b = picks !== e.picks && (now(pressed) || e.querySelector("[aria-pressed=true]"));
  e.picks = picks;
  if (!b) return;
  const at = b.getBoundingClientRect(),
    row = e.getBoundingClientRect();
  if (at.left < row.left) e.scrollLeft += at.left - row.left - 28;
  else if (at.right > row.right) e.scrollLeft += at.right - row.right + 28;
};
const shelves = () => {
  const e = $("shelves");
  fillShelf(e, items, mode === "wall");
  e.hidden ||= !/home|list|wall/.test(mode);
  $("app").classList.toggle("shelved", !e.hidden);
};
const narrow = (k) => {
  flush();
  if (!k) shelf.clear();
  else if (!shelf.delete(k)) shelf.add(k);
  cur = null;
  if (mode === "reading") return readings();
  if (mode === "wall") {
    shown = found();
    $("wall").scrollTop = 0;
    reach = H * 3;
    shelves();
    wall();
    return;
  }
  to(narrowed() ? "list" : "home");
  $("list").scrollTop = 0;
  if (narrowed() && shown.length) pick(shown[0]);
};
$("shelves").onclick = $("rs").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  narrow((pressed = b.dataset.k));
  pressed = null;
};
// Every screen starts with nothing picked and nothing typed.
const clear = () => {
  $("q").value = "";
  shelf.clear();
};

// The Tags page: a wall of tags, the bigger the more links they hold.
let editing = "";
const editTag = async (change) => {
  try {
    await flush();
    await send("tags", { tag: editing, ...change });
    editing = "";
    rev = -1;
    await refresh();
  } catch (e) {
    tell(e.message);
  }
};
const showTag = (k) => {
  clear();
  shelf.add(k);
  cur = null;
  top0 = 0;
  from = "tags";
  to("wall");
};
const tagWall = () => {
  const n = count(),
    most = Math.max(1, ...n.values()),
    [cols, u] = columns(),
    bare = items.filter(on("none")).length,
    grid = $("tg");
  if (editing && n.has(editing) && grid.querySelector("form")) return;
  grid.style.gridTemplateColumns = `repeat(${cols},1fr)`;
  grid.style.gridAutoRows = u + "px";
  grid.innerHTML = "";
  if (!n.size) {
    grid.innerHTML = '<p class="wide">No tags yet. Open a link and add one, or type #sales in the note when you save it.</p>';
    grid.style.gridAutoRows = "auto";
  }
  const lay = (t, name, much, more, w, h, pal) => {
    const e = document.createElement("div"),
      tw = w * u + (w - 1) * G,
      th = h * u + (h - 1) * G;
    e.className = "tt" + (w > h ? " low" : "");
    e.style.cssText = `--tg:${pal[0]};--ti:${pal[1]};grid-area:span ${h}/span ${w}`;
    e.innerHTML = `<canvas aria-hidden="true" hidden></canvas><button class="all" type="button"><b class="wide">${esc(name)}</b><small>${much} ${much === 1 ? "link" : "links"}${more}</small></button>${t ? '<button class="ed" type="button">Edit</button>' : ""}`;
    grid.append(e);
    fitTo(e.querySelector("b"), w > 1 ? 104 : 50, 17, th * (h > 1 ? 0.42 : 0.5));
    if (t && w * h > 1) {
      const x = { url: t, seed: hash(t), pat: Math.floor(hash(t + "p") * 4), pal, ring: false },
        cv = e.querySelector("canvas");
      cv.hidden = false;
      h > 1
        ? sand.plume(x, cv, tw, th, tw * 0.7, th * 0.74, th * 0.27, -0.5)
        : sand.plume(x, cv, tw, th, tw * 0.82, th * 0.56, th * 0.46, -0.5);
    }
    e.querySelector(".all").onclick = () => showTag(t ? "#" + t : "none");
    if (t) e.querySelector(".ed").onclick = () => edit(e, t, w, h);
  };
  for (const [t, much] of n) {
    const wait = items.filter((x) => x.reading === "later" && x.tags.includes(t)).length,
      big = much / most;
    lay(
      t,
      t,
      much,
      wait ? `, ${wait} to read` : "",
      big > (cols > 2 ? 0.3 : 0.6) ? 2 : 1,
      cols > 2 && big > 0.66 && much > 2 ? 2 : 1,
      palOf(t),
    );
  }
  if (n.size && bare) lay("", "No tag yet", bare, "", 1, 1, [HOME[1], HOME[0]]);
  paint();
};
const edit = (e, t, w, h) => {
  editing = t;
  known([t]);
  e.style.gridArea = `span ${h}/span ${Math.max(w, 2)}`;
  e.innerHTML = `<form><label for="tn">Name of the tag</label><input id="tn" class="wide" type="text" list="known" maxlength="40" autocomplete="off" autocapitalize="none" value="${esc(t)}"><p>Type the name of another tag to join the two.</p><div><button class="pill" type="submit">Save</button><button class="txt" type="button">Remove the tag</button><button class="txt" type="button">Cancel</button></div></form>`;
  const [, rm, no] = e.querySelectorAll("button"),
    stop = () => {
      editing = "";
      tagWall();
    };
  $("tn").select();
  e.firstChild.onsubmit = (v) => {
    v.preventDefault();
    const name = $("tn").value.trim();
    name && name !== t ? editTag({ name }) : stop();
  };
  rm.onclick = () => {
    if (rm.sure) return editTag({ remove: true });
    rm.sure = true;
    rm.textContent = "Remove it from every link";
  };
  no.onclick = stop;
  e.onkeydown = (v) => {
    if (v.key !== "Escape") return;
    v.stopPropagation();
    stop();
  };
};

// ---------- reading: what is waiting, and what is done ----------
const readings = () => {
  const much = (k) => reading(k).filter(fits).length;
  fillShelf($("rs"), reading(tab), true);
  const [a, b] = $("rt").children;
  for (const [e, k] of [
    [a, "later"],
    [b, "read"],
  ]) {
    e.lastChild.textContent = much(k);
    e.setAttribute("aria-pressed", k === tab);
    e.onclick = () => {
      tab = k;
      shown = found();
      cur = null;
      $("reading").scrollTop = 0;
      readings();
    };
  }
  shown = found();
  $("rl").innerHTML = shown.length
    ? shown
        .map(
          (x) =>
            `<li data-i="${x.id}"><button class="ck" type="button" role="checkbox" aria-checked="${tab === "read"}" aria-label="Read: ${esc(x.name)}">${TICK}</button><button class="go" type="button"><b class="wide">${esc(x.name)}</b><small>${esc([x.host, tab === "read" ? "read " + dayOf(x.readAt) : "saved " + x.day, x.fav && "favorite"].filter(Boolean).join(", "))}</small>${blocks(x)}</button><a class="txt" href="${esc(x.url)}" target="_blank" rel="noopener" aria-label="Open ${esc(x.name)}">Open</a></li>`,
        )
        .join("")
    : `<li class="lead">${shelf.size ? empty() : tab === "read" ? "Links you mark as read show up here." : "Nothing is waiting. Mark a link To read and it shows up here."}</li>`;
  [...$("rl").querySelectorAll("[data-i]")].forEach((li, i) => {
    const x = shown[i],
      [ck, open] = li.children;
    li.onpointerenter = () => pick(x);
    open.onfocus = () => pick(x);
    open.onclick = () => pull(x);
    li.lastChild.onclick = () => (opened = x.reading === "later" ? x : null);
    ck.onclick = () => {
      const done = x.reading !== "read";
      mark(x, done ? "read" : "later");
      ck.setAttribute("aria-checked", done);
      pluck(done ? 9 : 4);
      li.classList.toggle("moved", x.reading !== tab);
      [a, b].forEach((e, j) => (e.lastChild.textContent = much(j ? "read" : "later")));
      clearTimeout(readings.soon);
      // the row stays a moment, so a slip can be taken back where it happened
      readings.soon = setTimeout(() => mode === "reading" && readings(), 1400);
    };
  });
};

// ---------- selecting several on the wall ----------
const select = (yes) => {
  if (!!picked === yes) return;
  picked = yes ? new Set() : null;
  $("sel").setAttribute("aria-pressed", yes);
  $("app").classList.toggle("picking", yes);
  $("bar").hidden = !yes;
  bar();
  for (const x of items) if (tiles.has(x.id)) badge(x, tiles.get(x.id));
  if (yes || mode !== "wall") return;
  // links that were changed out of the picked tags stay until here, so that a slip can be taken back
  shown = found();
  wall();
};
const bar = (naming = false) => {
  if (!picked) return;
  const n = picked.size,
    all = [...picked];
  $("bn").textContent = n ? n + " selected" : "Pick some links";
  $("bb").hidden = naming;
  $("bf").hidden = !naming;
  for (const b of $("bb").children) {
    const k = b.dataset.do;
    b.disabled = !n;
    if (k === "fav") b.setAttribute("aria-pressed", n > 0 && all.every((x) => x.fav));
    if (k === "later" || k === "read") b.setAttribute("aria-pressed", n > 0 && all.every((x) => x.reading === k));
  }
};
const choose = (x) => {
  picked.has(x) ? picked.delete(x) : picked.add(x);
  pluck(x.slot);
  badge(x, tiles.get(x.id));
  bar(!$("bf").hidden && picked.size > 0);
};
const changed = () => {
  bar();
  shelves();
  flush();
  for (const x of picked) if (tiles.has(x.id)) badge(x, tiles.get(x.id));
};
$("sel").onclick = () => select(!picked);
$("bx").onclick = () => select(false);
$("bb").onclick = (e) => {
  const b = e.target.closest("button"),
    k = b?.dataset.do,
    all = [...picked];
  if (!b || !all.length) return;
  if (k === "tag") {
    known();
    bar(true);
    return $("bt").focus();
  }
  if (k === "rm") {
    select(false);
    return remove(all);
  }
  const off = b.getAttribute("aria-pressed") === "true";
  for (const x of all) {
    if (k === "fav") {
      x.fav = !off;
      later(x);
    } else mark(x, off ? "" : k);
  }
  pluck(off ? 4 : 9);
  changed();
};
$("bf").onsubmit = (e) => {
  e.preventDefault();
  const more = typed($("bt"));
  for (const x of picked) {
    x.tags = [...new Set([...x.tags, ...more])].slice(0, 20);
    index(x);
    if (more.length) later(x);
  }
  if (more.length) pluck(9);
  changed();
};
const home = () => {
  clear();
  shown = items;
  cur = null;
  to("home");
};
$("q").oninput = () => {
  shown = found();
  cur = null;
  if (mode === "wall") {
    $("wall").scrollTop = 0;
    reach = H * 3;
    wall();
    return;
  }
  if (narrowed()) {
    if (mode !== "list") to("list");
    else rows();
    $("list").scrollTop = 0;
    if (shown.length) pick(shown[0]);
  } else to("home");
};
$("find").onsubmit = (e) => {
  e.preventDefault();
  if (narrowed() && shown.length) pull(cur || shown[0]);
};
$("ht").onclick = () => (cur ? pull(cur) : flap());
$("fly").onclick = () => (cur ? pull(cur) : flap());
$("bk").onclick = () => to(back);
$("home").onclick = () => {
  if (mode !== "door") home();
  flap();
};
$("nr").onclick = () => {
  clear();
  cur = null;
  to("reading");
};
$("nt").onclick = () => {
  editing = "";
  clear();
  cur = null;
  to("tags");
};
$("nh").onclick = () => {
  clear();
  cur = null;
  $("hmsg").textContent = "";
  to("highlights");
};
$("hgt").onclick = async () => {
  const next = !highlightsOn;
  applyHighlightsSetting(next);
  try {
    await send("settings", { highlights: next });
    tell(next ? "Highlights turned on" : "Highlights turned off");
  } catch (e) {
    applyHighlightsSetting(!next);
    tell("Not saved. " + e.message);
  }
};
$("mode").onclick = () => {
  from = "";
  clear();
  shown = items;
  cur = null;
  top0 = 0;
  to("wall");
};
$("plus").onclick = () => to("add");
$("no").onclick = home;
$("snd").onclick = () => {
  sound = !sound;
  $("snd").setAttribute("aria-pressed", sound);
  $("snd").textContent = sound ? "Sound on" : "Sound off";
  if (sound) {
    ac ??= new AudioContext();
    ac.resume();
    pluck(3);
  }
};
$("note").oninput = (e) => {
  cur.note = e.target.value;
  index(cur);
  later(cur);
  marks();
};
$("rad").onclick = async () => {
  const x = cur;
  x.ring = !x.ring;
  pluck(9);
  marks();
  later(x);
  await flush();
};
let told;
const tell = (words, act, run) => {
  $("said").textContent = words;
  $("act").hidden = !act;
  $("act").textContent = act || "";
  $("act").onclick = () => {
    $("tell").hidden = true;
    run();
  };
  $("tell").hidden = false;
  clearTimeout(told);
  told = setTimeout(() => ($("tell").hidden = true), 9000);
};
const remove = async (all) => {
  items = items.filter((y) => !all.includes(y));
  cur = null;
  shown = found();
  mode === "open" ? to(back) : redraw();
  flap();
  const gone = [];
  let why;
  try {
    for (const x of all) {
      await send(`links/${x.id}/remove`, {});
      gone.push(x);
    }
  } catch (e) {
    why = e.message;
    rev = -1;
    refresh();
  }
  if (!gone.length) return tell("Not removed. " + why);
  const said = why
    ? `${gone.length} of ${all.length} links removed. ${why}`
    : all.length > 1
      ? all.length + " links removed"
      : "Link removed";
  tell(said, "Undo", () => restore(gone));
};
const restore = async (gone) => {
  const left = [...gone];
  try {
    while (left.length) {
      await send(`links/${left[0].id}/restore`, {});
      left.shift();
    }
  } catch (e) {
    tell((left.length < gone.length ? left.length + " not back yet. " : "Not back yet. ") + e.message, "Try again", () => restore(left));
  }
  await refresh();
};
$("rm").onclick = () => remove([cur]);
$("add").onsubmit = async (e) => {
  e.preventDefault();
  const b = $("add").querySelector(".pill");
  if (b.disabled) return;
  b.disabled = true;
  b.textContent = "Saving";
  $("bad").textContent = "";
  try {
    const { link, already } = await send("links", { url: $("url").value });
    let x = items.find((y) => y.id === link.id);
    if (!x) {
      x = make(link);
      items.unshift(x);
      seat(items);
    }
    if (mode === "add") {
      clear();
      shown = items;
      if (!calm.matches) P.B = 0.9;
      pull(x);
      $("note").focus({ preventScroll: true });
    }
    if (already) tell(`You already kept this, ${/day$/.test(x.day) ? x.day : "on " + x.day}`);
    soon(1);
  } catch (err) {
    $("bad").textContent = err.message;
  } finally {
    b.disabled = false;
    b.textContent = "Save it";
  }
};

// ---------- staying in step with the server ----------
let rev = -1,
  writes = 0,
  wait = 1,
  poll;
const unsent = new Map(); // links whose note, marks or tags have not reached the server, and the timer that will send it
const send = async (path, body) => {
  writes++;
  try {
    return await api(path, body);
  } catch (e) {
    if (e.code === 401 && mode !== "door") to("door");
    throw e;
  } finally {
    writes++;
  }
};
const later = (x) => {
  clearTimeout(unsent.get(x));
  unsent.set(x, setTimeout(flush, 700));
};
const change = (x) => ({ note: x.note, radar: x.ring, reading: x.reading, fav: x.fav, tags: x.tags });
const flush = async () => {
  for (const x of [...unsent.keys()]) {
    clearTimeout(unsent.get(x));
    const sent = JSON.stringify(change(x));
    try {
      const got = await send("links/" + x.id, JSON.parse(sent));
      if (got && got.link) {
        x.radarStatus = got.link.radar_status || "";
        x.radarError = got.link.radar_error || "";
        if (cur === x && mode === "open") marks();
        if (x.radarStatus === "pending") soon(1);
      }
      if (JSON.stringify(change(x)) === sent) unsent.delete(x);
    } catch (e) {
      tell("Your change is not saved yet. " + e.message, "Try again", flush);
    }
  }
};
const redraw = () => {
  if (cur && !items.includes(cur)) {
    cur = null;
    if (mode === "open") return to(back);
  }
  shelves();
  if (mode === "home") say();
  if (mode === "list") rows();
  if (mode === "wall") wall();
  if (mode === "reading") readings();
  if (mode === "tags") tagWall();
  if (mode === "highlights") renderHighlights();
  if (mode === "open") facts();
};
const refresh = async () => {
  const before = writes;
  try {
    const got = await api("links?rev=" + rev);
    if (before !== writes) return soon(1); // something was saved meanwhile, so this answer is already old
    ready = true;
    $("rad").hidden = !got.radar;
    if ("highlights_enabled" in got) applyHighlightsSetting(got.highlights_enabled);
    if (!got.same) {
      const old = new Map(items.map((x) => [x.id, x]));
      items = got.links.map((r) => (old.has(r.id) ? update(old.get(r.id), r, unsent.has(old.get(r.id))) : make(r)));
      seat(items);
      if (picked) picked = new Set([...picked].filter((x) => items.includes(x)));
      const was = shown,
        now = turn ? turn.x : cur;
      shown = found();
      if (was.includes(now)) spot = was.slice(0, was.indexOf(now)).filter((x) => shown.includes(x)).length;
      rev = got.rev;
      redraw();
    } else if (mode === "home" && !cur) say();
    soon(items.some((x) => x.status === "pending" || x.radarStatus === "pending") ? Math.min(15, wait * 1.4) : 30);
  } catch (e) {
    if (e.code === 401) return to("door");
    if (!ready) {
      $("hl").textContent = e.message;
      $("hl").hidden = false;
    }
    soon(15);
  }
};
const soon = (s) => {
  wait = s;
  clearTimeout(poll);
  if (!document.hidden && mode !== "door") poll = setTimeout(refresh, s * 1000);
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return flush();
  returned();
  if (mode !== "door") refresh();
});

// ---------- the browser's own back button ----------
let deep = 0,
  mine = 0;
const depth = (m) => (/home|list|door/.test(m) ? 0 : m === "open" ? depth(back) + 1 : m === "wall" && from ? 2 : 1);
const trail = (m) => {
  const d = depth(m);
  if (d < deep) {
    mine++;
    history.go(d - deep);
  }
  for (let i = deep; i < d; i++) history.pushState(i + 1, "");
  deep = d;
};
addEventListener("popstate", (e) => {
  if (mine) return mine--;
  const was = mode;
  deep = e.state || 0;
  if (was === "open") to(back);
  else if (was === "wall" && from) $("nt").onclick();
  else if (was !== "door") home();
});

// ---------- the door: password, and choosing it the first time ----------
const setup = () => /^#setup=([^/]+)\/(.+)/.exec(location.hash);
const door = () => {
  const fresh = !!setup();
  $("dl").textContent = fresh ? "Choose a password" : "Sign in";
  $("em").readOnly = fresh;
  if (fresh) $("em").value = decodeURIComponent(setup()[2]);
  $("pw").autocomplete = fresh ? "new-password" : "current-password";
  $("dn").textContent = fresh ? "At least 10 characters. A few random words work well." : "";
  $("pw").value = "";
  ($("em").value ? $("pw") : $("em")).focus();
};
$("door").onsubmit = async (e) => {
  e.preventDefault();
  const b = $("door").querySelector(".pill"),
    token = setup()?.[1];
  if (b.disabled) return;
  b.disabled = true;
  try {
    await api(token ? "setup" : "login", { email: $("em").value, password: $("pw").value, token });
    $("pw").value = "";
    if (token) history.replaceState(0, "", location.pathname);
    rev = -1;
    home();
    flap();
    refresh();
  } catch (err) {
    $("dn").textContent = err.message;
    $("pw").select();
  } finally {
    b.disabled = false;
  }
};
$("bye").onclick = async () => {
  try {
    await send("logout", {});
    items = shown = [];
    unsent.clear();
    ready = false;
    tiles.forEach((e) => e.remove());
    tiles.clear();
    cur = feather = null;
    clear();
    to("door");
  } catch (e) {
    tell(e.message);
  }
};

// ---------- keys for the phone and the browser ----------
const keys = async () => {
  try {
    const { tokens } = await api("tokens"),
      day = (t) => new Date(t * 1000).toLocaleDateString("en", { day: "numeric", month: "short" });
    $("kl").innerHTML = tokens
      .map(
        (t) =>
          `<li><span><b>${esc(t.name)}</b> ${t.claude ? "reads and tags, " : ""}${t.used ? (t.claude ? "last used " : "last saved ") + day(t.used) : "not used yet"}</span><button class="txt" type="button">Remove</button></li>`,
      )
      .join("");
    [...$("kl").children].forEach((li, i) => {
      const b = li.lastChild;
      b.onclick = async () => {
        if (!b.sure) {
          b.sure = true;
          b.textContent = "Remove for good";
          return;
        }
        try {
          await send("tokens/revoke", { name: tokens[i].name });
          keys();
        } catch (e) {
          tell(e.message);
        }
      };
    });
  } catch (e) {
    $("kb").textContent = e.message;
  }
};
// One page for both kinds of key: those that save, and the one for Claude.
let claude = false;
const connect = (yes) => {
  claude = yes;
  $("keys").classList.toggle("for-claude", yes);
  $("kh").textContent = yes ? "Claude" : "Keys";
  $("kq").textContent = yes ? "Name of this connection" : "Name of the phone or browser";
  $("kn").value = yes ? "Claude" : "";
  $("kn").placeholder = yes ? "Claude" : "iPhone";
  $("kal").textContent = yes ? "Address for Claude" : "Address of this library";
  $("ktl").textContent = yes ? "Value of authorization. It is shown only now." : "Your new key. It is shown only now.";
  $("ka").value = new URL(yes ? "./mcp" : "./", location.href.split("#")[0]).href;
  to("keys");
};
$("link").onclick = () => connect(false);
$("linkc").onclick = () => connect(true);
$("kx").onclick = home;
$("kf").onsubmit = async (e) => {
  e.preventDefault();
  $("kb").textContent = "";
  try {
    const { token } = await send("tokens", { name: $("kn").value, claude });
    $("kn").value = "";
    $("kt").value = (claude ? "Bearer " : "") + token; // Claude sends the header as it is written
    $("ks").hidden = false;
    await keys();
    $("ks").scrollIntoView({ block: "end" });
  } catch (err) {
    $("kb").textContent = err.message;
  }
};
for (const [button, field, words] of [
  ["kac", "ka", "Copy the address"],
  ["kc", "kt", "Copy the key"],
])
  $(button).onclick = async () => {
    try {
      await navigator.clipboard.writeText($(field).value);
      $(button).textContent = "Copied";
      setTimeout(() => ($(button).textContent = words), 2500);
    } catch {
      $(field).select();
    }
  };

// ---------- pointer ----------
let dn = null;
const pt = (e) => {
  const b = cv.getBoundingClientRect();
  return [((e.clientX - b.left) * W) / b.width, ((e.clientY - b.top) * H) / b.height];
};
const onMove = (e) => {
  const [x, y] = pt(e);
  if (dn && Math.hypot(x - dn.x, y - dn.y) > 8) dn.moved = true;
  if (dn?.moved) {
    drag = [dn.d[0] - ((x - dn.x) / W) * 2.6, Math.max(-0.7, Math.min(0.7, dn.d[1] + ((y - dn.y) / H) * 1.6))];
    cv.style.cursor = "grabbing";
    return;
  }
  if ((mode === "home" || mode === "list") && P.M < 0.1 && e.pointerType === "mouse") {
    const f = at(x, y);
    if (f) {
      still = 1.4;
      pick(f);
    }
    cv.style.cursor = f || body(x, y) ? "pointer" : "grab";
  } else cv.style.cursor = "grab";
};
const onDown = (e) => {
  if (mode === "open" && e.pointerType === "touch") return;
  const [x, y] = pt(e);
  dn = { x, y, d: [...drag], was: cur, t: e.pointerType };
  e.currentTarget.setPointerCapture?.(e.pointerId);
};
const onUp = (e) => {
  const d = dn;
  dn = null;
  if (!d || d.moved) return;
  const [x, y] = pt(e);
  if (mode === "home" || mode === "list") {
    const f = at(x, y);
    if (f) {
      if (d.t === "mouse" || d.was === f) pull(f);
      else {
        still = 2;
        pick(f);
      }
    } else if (body(x, y)) flap();
    else if (mode === "home" && cur) {
      cur = null;
      say();
    }
  } else if (mode === "open" && cur) pluck(cur.slot + 5);
};
cv.addEventListener("pointermove", onMove);
cv.addEventListener("pointerdown", onDown);
cv.addEventListener("pointerup", onUp);
cv.addEventListener("pointercancel", () => (dn = null));
for (const page of document.querySelectorAll(".page")) {
  page.addEventListener("pointerdown", (e) => e.target === page && e.pointerType !== "touch" && onDown(e));
  page.addEventListener("pointermove", (e) => (dn || e.target === page) && e.pointerType !== "touch" && onMove(e));
  page.addEventListener("pointerup", (e) => dn && e.pointerType !== "touch" && onUp(e));
  page.addEventListener("pointercancel", () => (dn = null));
}
const swing = (d) => {
  const i = shown.indexOf(cur),
    x = shown[(i + d + shown.length) % shown.length] || shown[0];
  still = 2;
  if (x) pick(x);
};
addEventListener("keydown", (e) => {
  const el = document.activeElement,
    t = /INPUT|TEXTAREA/.test(el?.tagName);
  if (e.key === "Escape" && picked) return select(false);
  if (e.key === "Escape" && mode !== "door") {
    mode === "open" ? to(back) : home();
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (mode === "home" && !t && /^Arrow(Left|Right)$/.test(e.key)) {
    e.preventDefault();
    swing(e.key === "ArrowRight" ? 1 : -1);
  } else if (mode === "open" && !t && /^Arrow(Left|Right)$/.test(e.key)) {
    e.preventDefault();
    go(e.key === "ArrowRight" ? 1 : -1);
  } else if (mode === "list" && el === $("q") && /^Arrow(Up|Down)$/.test(e.key)) {
    e.preventDefault();
    swing(e.key === "ArrowDown" ? 1 : -1);
    $("list").querySelector(".on")?.scrollIntoView({ block: "nearest" });
  } else if ((mode === "home" || mode === "list" || mode === "wall") && !t && e.key.length === 1 && /\S/.test(e.key)) $("q").focus();
});

// ---------- begin ----------
size();
step.jump = 1;
step(0);
to(setup() ? "door" : sand.ok ? "home" : "wall"); // without WebGL there is no raven, so the wall is the way in
if (mode !== "door") refresh();
new ResizeObserver(size).observe($("app"));
document.fonts.ready.then(() => {
  fit();
  for (const e of tiles.values()) e.key = "";
  if (mode === "wall") wall();
  if (mode === "tags") tagWall();
});
requestAnimationFrame(loop);
// The browser check runs without a graphics card, so it steps the animation by hand.
self.muninn = {
  shown: () => shown.map((x) => x.id),
  frames: (n) => {
    for (let i = 0; i < n; i++) step(prev + 16);
    paint();
  },
};
