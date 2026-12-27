// node verify/extension.js [--out DIR]: the packed extension in a real Chromium, saving to the real server.
const { chromium } = require("playwright"),
  { spawn, execFileSync } = require("child_process"),
  assert = require("assert"),
  fs = require("fs"),
  os = require("os"),
  path = require("path");
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), n)),
  root = path.join(__dirname, ".."),
  arg = process.argv.indexOf("--out"),
  out = arg > 0 ? process.argv[arg + 1] : tmp("muninn-shots-"),
  port = 7181,
  debug = 9339,
  home = `http://127.0.0.1:${port}/app/`; // the awkward place, because the page is at app too
fs.mkdirSync(out, { recursive: true });
const until = async (what, check) => {
  for (let i = 0; i < 80; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error("never happened: " + what);
};

// Playwright does not see an extension's popup, so this talks to it over the browser's debugging port.
const attach = async (url) => {
  const ws = new WebSocket(url),
    waiting = new Map();
  let id = 0,
    closed = false;
  await new Promise((done) => (ws.onopen = done));
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    waiting.get(m.id)?.(m);
  };
  // a popup that closes takes its answers with it, so nothing may keep waiting for them
  ws.onclose = () => {
    closed = true;
    for (const answer of waiting.values()) answer({ result: { result: {} } });
  };
  const send = (method, params = {}) =>
    new Promise((done, fail) => {
      if (closed) return fail(Error("the popup is closed"));
      waiting.set(++id, (m) => (m.error ? fail(Error(m.error.message)) : done(m.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });
  const run = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result.value;
  return {
    send,
    closed: () => closed,
    eval: run,
    text: (sel) => run(`document.querySelector("${sel}").textContent`),
    click: (sel) => run(`document.querySelector("${sel}").click()`),
    type: (text) => send("Input.insertText", { text }),
    enter: () => send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" }),
    close: () => run("window.close()"),
    shot: async (file) => fs.writeFileSync(file, Buffer.from((await send("Page.captureScreenshot")).data, "base64")),
  };
};

(async () => {
  const env = {
    ...process.env,
    MUNINN_DATA: tmp("muninn-"),
    MUNINN_INSECURE: "1",
    MUNINN_RADAR: "1",
    MUNINN_BASE: "/app",
    PYTHONUNBUFFERED: "1",
  };
  let server;
  const start = () =>
    new Promise((done) => {
      server = spawn("python3", [path.join(__dirname, "serve.py"), String(port)], { env, stdio: ["ignore", "pipe", "inherit"] });
      server.stdout.once("data", (d) => done(JSON.parse(d).setup));
    });
  const setup = await start();

  const folder = execFileSync("python3", [path.join(root, "extension/pack.py"), tmp("muninn-ext-")])
    .toString()
    .trim();
  const change = (file, from, to) => {
    const p = path.join(folder, file),
      s = fs.readFileSync(p, "utf8");
    assert.ok(s.includes(from), from);
    fs.writeFileSync(p, s.replace(from, to));
  };
  // a click on the button lets the extension read that tab; a script cannot click it, so the test site is allowed instead
  change("manifest.json", '"alarms"]', '"alarms"], "host_permissions": ["https://site.test/*"]');

  const context = await chromium.launchPersistentContext(tmp("muninn-profile-"), {
    channel: "chromium",
    viewport: { width: 1000, height: 700 },
    args: [
      "--remote-debugging-port=" + debug,
      `--disable-extensions-except=${folder}`,
      `--load-extension=${folder}`,
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  context.setDefaultTimeout(8000);
  const errors = [];
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.stack)));
  try {
    await context.route("https://site.test/**", (r) => {
      const n = new URL(r.request().url()).pathname,
        stale = n === "/stale" ? '<link rel="canonical" href="https://site.test/other">' : "";
      r.fulfill({
        contentType: "text/html",
        body: `<title>(3) A page at ${n} | Test Site</title><meta property="og:site_name" content="Test Site">
          <meta name="description" content="What ${n} is about">${stale}<h1>Hello</h1>`,
      });
    });
    const worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"));
    const api = context.request;
    await api.post(home + "api/setup", { headers: { "X-Muninn": "1" }, data: { token: setup, password: "a long enough one" } });
    const links = async () => (await (await api.get(home + "api/links")).json()).links;
    const { token } = await (await api.post(home + "api/tokens", { headers: { "X-Muninn": "1" }, data: { name: "Chrome" } })).json();

    // ---- first time: a page opens by itself and asks for the key
    let first;
    await until("the welcome page opens", async () => (first = context.pages().find((p) => p.url().endsWith("popup.html"))));
    await first.fill("#ka", "http://127.0.0.1:1/muninn");
    await first.fill("#kk", "muninn_wrong");
    await first.press("#kk", "Enter");
    await until("a wrong address is refused", async () => /no Muninn at that address/.test(await first.textContent("#kb")));
    await first.fill("#ka", home + "app");
    await first.press("#kk", "Enter");
    await until("a wrong key is refused", async () => /does not know that key/.test(await first.textContent("#kb")));
    await first.waitForTimeout(2000);
    await first.screenshot({ path: path.join(out, "ext-1-key.png") });
    await first.fill("#ka", home);
    await first.fill("#kk", token);
    await first.press("#kk", "Enter");
    await until("ready", async () => (await first.textContent("#ch")) === "Ready");
    const found = async () => (await worker.evaluate(() => chrome.storage.local.get("home"))).home;
    assert.equal(await found(), home);
    // the address of the library's page works as well
    await worker.evaluate(() => chrome.storage.local.remove("home"));
    await first.evaluate((m) => chrome.runtime.sendMessage(m), { do: "connect", home: home + "app", key: token });
    assert.equal(await found(), home);
    // the page has the window to itself, and no words run over the feather
    await first.waitForTimeout(2500);
    await first.screenshot({ path: path.join(out, "ext-1-ready.png") });
    const box = await first.evaluate(() => {
      const right = (id) => {
        const r = document.createRange();
        r.selectNodeContents(document.getElementById(id));
        return r.getBoundingClientRect().right;
      };
      return { w: document.body.offsetWidth, h: document.body.offsetHeight, words: Math.max(...["ch", "ct", "cd"].map(right)) };
    });
    assert.deepEqual([box.w, box.h], [1000, 700]);
    assert.ok(box.words < 700, "words end before the feather: " + box.words);
    assert.equal(await first.getAttribute("#co", "href"), home + "app");
    await first.reload();
    await until("loaded again, it still says ready", async () => (await first.textContent("#ch")) === "Ready");
    // a short window scrolls, and a narrow one keeps the words under the feather
    await first.setViewportSize({ width: 900, height: 260 });
    const top = () => first.evaluate(() => document.getElementById("ch").getBoundingClientRect().top);
    assert.ok((await top()) >= 0, "the title can be reached in a short window");
    await first.setViewportSize({ width: 760, height: 800 });
    assert.ok((await top()) > 800 * 0.42, "the title is under the feather in a narrow window");
    await first.waitForTimeout(600);
    await first.screenshot({ path: path.join(out, "ext-1-narrow.png") });
    await first.close();

    const tab = await context.newPage();
    const popup = async (at) => {
      if (at) await tab.goto("https://site.test" + at);
      await tab.bringToFront();
      await worker.evaluate(() => chrome.action.openPopup());
      let target;
      await until("the popup opens", async () => {
        const all = await (await fetch(`http://127.0.0.1:${debug}/json/list`)).json();
        return (target = all.find((t) => t.url.endsWith("/popup.html")));
      });
      return attach(target.webSocketDebuggerUrl);
    };
    const head = (p, word) => until(word, async () => (await p.text("#ch")) === word);

    // ---- open, type, Enter
    let p = await popup("/one");
    await head(p, "Caught");
    assert.equal(await p.text("#ct"), "A page at /one");
    let [x] = await links();
    assert.deepEqual([x.url, x.title, x.desc, x.via], ["https://site.test/one", "A page at /one", "What /one is about", "Chrome"]);
    await p.type("remember this one");
    await p.click("#cr");
    await p.click("#cl");
    await tab.waitForTimeout(2500);
    await p.shot(path.join(out, "ext-2-caught.png"));
    await p.enter();
    await until("the popup closes itself", async () => p.closed());
    await until(
      "note and Radar mark arrive",
      async () => (([x] = await links()), x.note === "remember this one" && x.radar && x.reading === "later" && !x.fav),
    );

    // ---- the same page again, and closing without pressing Done
    p = await popup();
    await head(p, "Kept before");
    assert.ok(await p.eval("document.getElementById('cl').getAttribute('aria-pressed') === 'true'"), "it says that this one is to read");
    await p.click("#cx");
    await p.type("and this too");
    await p.close().catch(() => {});
    await until(
      "a closed popup keeps the note",
      async () => (([x] = await links()), x.note === "remember this one\nand this too" && x.reading === "read"),
    );

    // ---- undo
    p = await popup("/two");
    await head(p, "Caught");
    assert.equal((await links()).length, 2);
    await p.click("#cu");
    await until("the popup closes itself", async () => p.closed());
    assert.equal((await links()).length, 1);

    // ---- a description left over from another page is not trusted
    p = await popup("/stale");
    await head(p, "Caught");
    await until("the server's reading is used instead", async () => (([x] = await links()), x.desc === "Where a page begins"));
    await p.close().catch(() => {});

    // ---- nothing to keep
    await tab.goto("about:blank");
    p = await popup();
    await head(p, "Nothing here");
    await p.close().catch(() => {});

    // ---- the server is down: link and note wait, then arrive in order
    server.kill();
    await until("server gone", async () => server.exitCode !== null || server.signalCode);
    p = await popup("/later");
    await until("says so", async () => /cannot be reached/.test(await p.text("#cd")));
    await p.type("typed while away");
    await p.close().catch(() => {});
    await until("both wait", async () => (await worker.evaluate(() => chrome.action.getBadgeText({}))) === "2");
    await start();
    await worker.evaluate(() => chrome.alarms.create("again", { when: Date.now() }));
    await until("they arrive", async () => (await links()).some((l) => l.url.endsWith("/later") && l.note === "typed while away"));
    await until("nothing waits", async () => (await worker.evaluate(() => chrome.action.getBadgeText({}))) === "");

    assert.deepEqual(errors, []);
    console.log("all checks passed, screenshots in " + out);
  } finally {
    await context.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e.stack);
  process.exit(1);
});
