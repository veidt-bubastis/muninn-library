// The page: which screen is showing, what moves, and what a click does.
import { FE, FT, wing, rgb, stage } from "./raven.js";
import { HOME, PAL, FEATHERS, fold, brief, index, update, make, seat, api } from "./library.js";

const $ = (i) => document.getElementById(i),
  esc = (s) => s.replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let items = [],
  shown = items,
  shelf = "", // what the library is narrowed to: later, fav, or # and a tag
  pins = [], // the tags that work as folders
  mode = "home", // home, list (narrowed from home), wall, open, add, keys, door
  cur = null,
  ready = false,
  sound = false;
const where = (x) => `${x.src}, saved ${x.day}`;
const words = () => fold($("q").value.trim()).split(/\s+/).filter(Boolean);
const on = (k) => (x) => (k === "later" ? x.unread : k === "fav" ? x.fav : x.tags.includes(k.slice(1)));
const narrowed = () => !!shelf || words().length > 0;
const found = () => {
  const w = words(),
    all = shelf ? items.filter(on(shelf)) : items;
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
  if (mode === "wall" && W !== w0) wall();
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
  if (mode === "list")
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
    q = narrowed();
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
  if (mode !== "wall" || P.M > 0) paint();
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
  let a = min,
    b = max;
  for (let i = 0; i < 8; i++) {
    const m = (a + b) / 2;
    el.style.fontSize = m + "px";
    const w = Math.max(...el.textContent.split(/[\s\/]+/).map((s) => s.length)) * m * 0.66;
    if (el.scrollHeight <= hgt && w <= el.clientWidth) a = m;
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
  if (n === 1) return "One link you read and liked. It is the first feather in the raven's wing.";
  const wait = items.filter((x) => x.unread).length;
  return `${n} links you ${wait ? `kept, ${wait} still to read` : "read and liked"}. ${n > FEATHERS ? `The newest ${FEATHERS} are the feathers` : "Each one is a feather"} in the raven's wing.`;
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
  if (mode === "list") for (const b of $("list").querySelectorAll("button")) b.classList.toggle("on", !!x && +b.dataset.i === x.id);
  if (x) pluck(x.slot);
};
const MISS = "Nothing by that name. Try one word from the title, the site or your note.";
const empty = () => (words().length ? MISS : shelf === "later" ? "Nothing left to read." : "No links here yet.");
const rows = () => {
  const w = words(),
    n = shown.length;
  let h = `<h2>${n ? n + (n === 1 ? " link" : " links") : empty()}</h2>`;
  for (const x of shown) {
    const inD = x.desc && w.some((k) => fold(x.desc).includes(k) && !fold(x.title + x.note).includes(k)),
      s = inD ? x.desc : x.note;
    h += `<button type="button" data-i="${x.id}"><b class="wide">${lit(x.name, w)}</b>${s ? `<span>${lit(s, w)}</span>` : ""}<small>${lit([x.host, x.day, x.unread && "to read", x.fav && "favorite", ...x.tags.map((t) => "#" + t)].filter(Boolean).join(", "), w)}</small></button>`;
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
const wall = () => {
  const n = W >= 1500 ? 7 : W >= 1140 ? 6 : W >= 900 ? 5 : W >= 760 ? 4 : 2,
    G = 4,
    u = (W - G * (n - 1)) / n,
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
        (x.img ? '<img alt="" loading="lazy">' : '<canvas aria-hidden="true"></canvas>') +
        '<span class="c"><b class="wide"></b><small></small></span>';
      if (x.img) {
        const im = e.firstChild;
        im.onerror = () => {
          im.remove();
          e.classList.remove("pic");
        };
        im.src = x.img;
      }
      e.onclick = () => dive(x, e);
      e.onpointerenter = (v) => {
        if (v.pointerType === "mouse") pluck(x.slot);
      };
      tiles.set(x.id, e);
    }
    e.classList.remove("gone");
    e.tabIndex = 0;
    grid.append(e);
    const b = e.querySelector("b"),
      sm = e.querySelector("small"),
      inD = w.length && w.some((q) => !fold(x.title + x.note + x.host).includes(q) && fold(x.desc).includes(q)),
      extra = x.title ? (inD ? x.desc : x.note) : "";
    b.innerHTML = lit(label(x), w);
    sm.innerHTML =
      (extra && (x.img || cw > ch || inD) ? `<span class="n${inD ? " m" : ""}">${lit(extra, w)}<br></span>` : "") +
      lit([x.src, x.unread && "to read", x.fav && "favorite", ...tagged(x, w)].filter(Boolean).join(", "), w);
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
    if (Math.abs(dx) < 12) return;
    if (Math.abs(dy) > Math.abs(dx)) {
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
  if (mode !== "open") back = /list|wall/.test(mode) ? mode : "home";
  pluck(x.slot);
  to("open");
};
let top0 = 0;
const to = (m) => {
  if (mode === "wall") top0 = $("wall").scrollTop;
  flush();
  mode = m;
  trail(m);
  $("nav").hidden = m === "door";
  $("find").hidden = !/home|list|wall/.test(m);
  $("hero").hidden = $("foot").hidden = m !== "home";
  $("open").hidden = m !== "open";
  $("list").hidden = m !== "list";
  $("wall").hidden = m !== "wall";
  $("app").classList.toggle("walled", m === "wall");
  $("add").hidden = m !== "add";
  $("keys").hidden = m !== "keys";
  $("door").hidden = m !== "door";
  $("mode").textContent = m === "wall" ? "The raven" : "All links";
  turn = null;
  hold = false;
  if (m === "list" || m === "wall") shown = found();
  shelves();
  if (m === "wall") {
    reach = top0 + H * 3;
    wall();
    $("wall").scrollTop = top0;
  }
  drag = [0, 0];
  if (m === "home") say();
  if (m === "list") rows();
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
  $("bk").textContent = back === "list" ? "Back to the list" : back === "wall" ? "Back to the wall" : "Put it back";
  if (shown.includes(x)) spot = shown.indexOf(x);
  $("at").textContent = shown.includes(x) ? `${spot + 1} of ${shown.length}` : "";
  marks();
  tags();
  fit();
};
const fill = () => {
  settle();
  $("note").value = cur.note;
  facts();
  $("open").scrollTop = 0;
};
const marks = () => {
  $("td").setAttribute("aria-pressed", cur.unread);
  $("fv").setAttribute("aria-pressed", cur.fav);
  const n = !!cur.note.trim();
  if (!n) cur.ring = false;
  $("rad").textContent = cur.ring ? "Marked for Radar" : n ? "Mark for Radar" : "Add a note to mark for Radar";
  $("rad").disabled = !n;
  $("rad").setAttribute("aria-pressed", cur.ring);
};
const tags = () => {
  const x = cur;
  $("tl").innerHTML = x.tags
    .map((t) => `<button class="chip" type="button" aria-label="Remove the tag ${esc(t)}">${esc(t)}</button>`)
    .join("");
  [...$("tl").children].forEach((b, i) => {
    b.onclick = () => retag(x.tags.filter((_, j) => j !== i));
  });
  $("known").innerHTML = [...count().keys()]
    .filter((t) => !x.tags.includes(t))
    .map((t) => `<option value="${esc(t)}">`)
    .join("");
};
const retag = (list) => {
  cur.tags = [...new Set(list)].slice(0, 20);
  index(cur);
  later(cur);
  tags();
};
const addTag = () => {
  const more = $("tag")
    .value.split(",")
    .map((t) =>
      t
        .replace(/\s+/g, " ")
        .replace(/^[ #]+|[ #]+$/g, "")
        .toLowerCase(),
    )
    .filter(Boolean);
  $("tag").value = "";
  if (more.length) retag([...cur.tags, ...more]);
};
$("tag").onkeydown = (e) => {
  if ((e.key !== "Enter" && e.key !== ",") || e.isComposing) return;
  e.preventDefault();
  addTag();
};
$("tag").onblur = () => cur && addTag();
for (const [id, name] of [
  ["td", "unread"],
  ["fv", "fav"],
])
  $(id).onclick = () => {
    cur[name] = !cur[name];
    pluck(cur[name] ? 9 : 4);
    marks();
    later(cur);
    flush();
  };

// ---------- shelves: to read, favorites, folders and tags ----------
const count = () => {
  const n = new Map();
  for (const x of items) for (const t of x.tags) n.set(t, (n.get(t) || 0) + 1);
  return new Map([...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
};
let naming = false;
const shelves = () => {
  if (naming) return;
  const e = $("shelves"),
    n = count(),
    tag = shelf[0] === "#" ? shelf.slice(1) : "",
    chip = (k, name, much, folder) =>
      `<button class="chip${folder ? " folder" : ""}" type="button" data-k="${esc(k)}" aria-pressed="${k === shelf}">${esc(name)}${much ? ` <small>${much}</small>` : ""}</button>`,
    much = (k) => items.filter(on(k)).length,
    plain = [...n.keys()].filter((t) => !pins.includes(t) && (mode === "wall" || t === tag));
  if (tag && !pins.includes(tag) && !plain.includes(tag)) plain.unshift(tag);
  let h = "";
  for (const [k, name] of [
    ["later", "To read"],
    ["fav", "Favorites"],
  ])
    if (much(k) || k === shelf) h += chip(k, name, much(k));
  for (const t of pins) h += chip("#" + t, t, n.get(t), true);
  for (const t of plain) h += chip("#" + t, t, n.get(t));
  if (h && mode === "wall") h = chip("", "All", items.length) + h;
  if (tag)
    h += `<button class="txt" type="button" data-do="pin">${pins.includes(tag) ? "Not a folder" : "Make it a folder"}</button><button class="txt" type="button" data-do="name">Rename</button>`;
  e.hidden = !h || !/home|list|wall/.test(mode);
  $("app").classList.toggle("shelved", !e.hidden);
  if (e.was === h) return;
  e.was = h;
  e.innerHTML = h;
};
const narrow = (k) => {
  flush();
  shelf = k === shelf ? "" : k;
  cur = null;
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
const editTag = async (tag, change) => {
  try {
    await flush();
    const got = await send("tags", { tag, ...change });
    if (shelf === "#" + tag) shelf = "#" + got.tag;
    rev = -1;
    await refresh();
  } catch (e) {
    tell(e.message);
  }
};
$("shelves").onclick = (e) => {
  const b = e.target.closest("button"),
    tag = shelf.slice(1);
  if (!b) return;
  if (b.dataset.do === "pin") return editTag(tag, { pinned: !pins.includes(tag) });
  if (b.dataset.do !== "name") return narrow(b.dataset.k);
  const old = $("shelves").querySelector("[aria-pressed=true]"),
    box = document.createElement("input");
  naming = true;
  box.value = tag;
  box.maxLength = 40;
  box.setAttribute("aria-label", "New name for " + tag);
  old.replaceWith(box);
  box.select();
  const end = (save) => {
    if (!naming) return;
    naming = false;
    $("shelves").was = "";
    const name = box.value.trim();
    shelves();
    if (save && name && name !== tag) editTag(tag, { name });
  };
  box.onkeydown = (v) => {
    v.stopPropagation();
    if (v.key === "Enter") end(true);
    if (v.key === "Escape") end(false);
  };
  box.onblur = () => end(true);
};
const home = () => {
  $("q").value = shelf = "";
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
$("mode").onclick = () => {
  if (mode === "wall") return home();
  $("q").value = shelf = "";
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
$("rm").onclick = async () => {
  const x = cur;
  items = items.filter((y) => y !== x);
  shown = found();
  cur = null;
  to(back);
  flap();
  try {
    await send(`links/${x.id}/remove`, {});
    tell("Link removed", "Undo", async () => {
      try {
        await send(`links/${x.id}/restore`, {});
        await refresh();
      } catch (e) {
        tell(e.message);
      }
    });
  } catch (e) {
    rev = -1;
    refresh();
    tell("Not removed. " + e.message);
  }
};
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
      $("q").value = shelf = "";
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
const change = (x) => ({ note: x.note, radar: x.ring && !!x.note.trim(), later: x.unread, fav: x.fav, tags: x.tags });
const flush = async () => {
  for (const x of [...unsent.keys()]) {
    clearTimeout(unsent.get(x));
    const sent = JSON.stringify(change(x));
    try {
      await send("links/" + x.id, JSON.parse(sent));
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
  if (mode === "open") facts();
};
const refresh = async () => {
  const before = writes;
  try {
    const got = await api("links?rev=" + rev);
    if (before !== writes) return soon(1); // something was saved meanwhile, so this answer is already old
    ready = true;
    $("rad").hidden = !got.radar;
    if (!got.same) {
      const old = new Map(items.map((x) => [x.id, x]));
      items = got.links.map((r) => (old.has(r.id) ? update(old.get(r.id), r, unsent.has(old.get(r.id))) : make(r)));
      seat(items);
      pins = got.pins;
      const was = shown,
        now = turn ? turn.x : cur;
      shown = found();
      if (was.includes(now)) spot = was.slice(0, was.indexOf(now)).filter((x) => shown.includes(x)).length;
      rev = got.rev;
      redraw();
    } else if (mode === "home" && !cur) say();
    soon(items.some((x) => x.status === "pending") ? Math.min(15, wait * 1.4) : 30);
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
document.addEventListener("visibilitychange", () => (document.hidden ? flush() : mode !== "door" && refresh()));

// ---------- the browser's own back button ----------
let deep = 0,
  mine = 0;
const trail = (m) => {
  const d = /home|list|door/.test(m) ? 0 : m === "open" && back === "wall" ? 2 : 1;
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
    items = shown = pins = [];
    unsent.clear();
    ready = false;
    tiles.forEach((e) => e.remove());
    tiles.clear();
    cur = feather = null;
    $("q").value = shelf = "";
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
          `<li><span><b>${esc(t.name)}</b> ${t.used ? "last saved " + day(t.used) : "not used yet"}</span><button class="txt" type="button">Remove</button></li>`,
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
$("link").onclick = () => to("keys");
$("kx").onclick = home;
$("kf").onsubmit = async (e) => {
  e.preventDefault();
  $("kb").textContent = "";
  try {
    const { token } = await send("tokens", { name: $("kn").value });
    $("kn").value = "";
    $("kt").value = token;
    $("ks").hidden = false;
    keys();
  } catch (err) {
    $("kb").textContent = err.message;
  }
};
$("ka").value = new URL("./", location.href.split("#")[0]).href;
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
cv.addEventListener("pointermove", (e) => {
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
});
cv.addEventListener("pointerdown", (e) => {
  if (mode === "open" && e.pointerType === "touch") return;
  const [x, y] = pt(e);
  dn = { x, y, d: [...drag], was: cur, t: e.pointerType };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener("pointerup", (e) => {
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
  } else if (mode === "open") pluck(cur.slot + 5);
});
cv.addEventListener("pointercancel", () => (dn = null));
const swing = (d) => {
  const i = shown.indexOf(cur),
    x = shown[(i + d + shown.length) % shown.length] || shown[0];
  still = 2;
  if (x) pick(x);
};
addEventListener("keydown", (e) => {
  const el = document.activeElement,
    t = /INPUT|TEXTAREA/.test(el?.tagName);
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
