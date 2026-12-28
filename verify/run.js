// node verify/run.js [--out DIR]: the real server and the real page in a browser, on a desktop and on a phone screen.
// The pages the server reads come from a small site started here, so nothing depends on the internet.
const { chromium } = require("playwright"),
  { spawn } = require("child_process"),
  assert = require("assert"),
  fs = require("fs"),
  os = require("os"),
  path = require("path");
const root = path.join(__dirname, ".."),
  out = process.argv[process.argv.indexOf("--out") + 1 || Infinity] || fs.mkdtempSync(path.join(os.tmpdir(), "muninn-shots-")),
  port = 7178,
  home = `http://127.0.0.1:${port}/muninn/`,
  library = home + "app";
fs.mkdirSync(out, { recursive: true });

const errors = [];
const lines = (child) =>
  new Promise((done, fail) => {
    child.stdout.once("data", (d) => done(d.toString()));
    child.once("exit", (code) => fail(Error("server stopped: " + code)));
  });
// Animation frames are stepped by hand: drawing 70,000 grains without a graphics card is slow.
const open = async (browser, name, options) => {
  const context = await browser.newContext(options);
  context.setDefaultTimeout(8000);
  const p = await context.newPage();
  p.on("pageerror", (e) => errors.push(`${name}: ${e.stack}`));
  p.on(
    "console",
    (m) => m.type() === "error" && !/status of 4\d\d|ERR_INTERNET_DISCONNECTED/.test(m.text()) && errors.push(`${name}: ${m.text()}`),
  );
  await p.addInitScript(() => {
    window.requestAnimationFrame = (f) => (setTimeout(() => /step\(ms\)/.test(f + "") || f(0), 5), 0);
  });
  return Object.assign(p, {
    run: (n = 110) => p.evaluate((n) => muninn.frames(n), n),
    shot: async (n) => p.screenshot({ path: path.join(out, `${name}-${n}.png`) }),
    text: (s) => p.textContent(s),
  });
};
const until = async (what, check) => {
  for (let i = 0; i < 80; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error("never happened: " + what);
};

(async () => {
  const env = {
      ...process.env,
      MUNINN_DATA: fs.mkdtempSync(path.join(os.tmpdir(), "muninn-")),
      MUNINN_INSECURE: "1",
      MUNINN_RADAR: "1",
      PYTHONUNBUFFERED: "1",
    },
    server = spawn("python3", [path.join(__dirname, "serve.py"), String(port)], { env, stdio: ["ignore", "pipe", "inherit"] });
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    const { setup } = JSON.parse(await lines(server));

    // ---- first visit: choose a password, start empty
    const d = await open(browser, "desktop", { viewport: { width: 1440, height: 900 } });
    await d.goto(home + "#setup=" + setup + "/v@example.com");
    await d.waitForSelector("#door:not([hidden])");
    assert.equal(await d.text("#dl"), "Choose a password");
    await d.fill("#pw", "short");
    await d.press("#pw", "Enter");
    await until("short password refused", async () => /10 char/.test(await d.text("#dn")));
    await d.run(30);
    await d.shot("1-setup");
    await d.fill("#pw", "a long enough one");
    await d.press("#pw", "Enter");
    await until("empty library", async () => /Nothing here yet/.test(await d.text("#hl")));
    assert.equal(await d.evaluate(() => location.hash), "");
    await d.run(30);
    await d.shot("2-empty");

    // ---- save by hand; the page is read afterwards
    await d.click("#plus");
    await d.fill("#url", "not a link");
    await d.press("#url", "Enter");
    await until("bad address refused", async () => /not a web address/.test(await d.text("#bad")));
    await d.fill("#url", "https://site.test/first?utm_source=mail");
    await d.press("#url", "Enter");
    await d.waitForSelector("#open:not([hidden])");
    await until("title arrives", async () => (await d.text("#ot")) === "First things first");
    assert.equal(await d.text("#od"), "Where a page begins");
    await d.fill("#note", "why the beginning matters");
    await d.run();
    await d.shot("3-saved");
    await d.click("#rad");
    assert.equal(await d.text("#rad"), "Marked for Radar");
    await until("note and mark kept", async () =>
      d.evaluate(async () => {
        const [x] = (await (await fetch("api/links")).json()).links;
        return x.radar && x.note === "why the beginning matters" && x.url === "https://site.test/first";
      }),
    );
    await d.goBack();
    await until("the browser's back button goes home", async () => d.isVisible("#hero"));

    // ---- a key for the phone, then a save with it
    await d.click("#link");
    await d.fill("#kn", "iPhone");
    await d.press("#kn", "Enter");
    await until("key shown", async () => /^muninn_/.test(await d.inputValue("#kt")));
    const key = await d.inputValue("#kt");
    assert.equal(await d.inputValue("#ka"), home);
    await d.run(30);
    await d.shot("4-keys");

    // ---- a key for Claude, which reads and tags and does nothing else
    await d.click("#kx");
    await d.click("#linkc");
    assert.equal(await d.text("#kh"), "Claude");
    assert.ok(!(await d.isVisible("#kt")), "the key made before is gone from the page");
    await d.click("#kf button");
    await until("key for Claude shown", async () => /^Bearer muninn_/.test(await d.inputValue("#kt")));
    assert.equal(await d.inputValue("#ka"), home + "mcp");
    await until("both keys listed", async () => /iPhone.*Claude.*reads and tags/s.test(await d.text("#kl")));
    await d.run(30);
    await until(
      "the new key is in sight",
      async () => (await d.locator("#ks").boundingBox()).y + (await d.locator("#ks").boundingBox()).height <= 900,
    );
    await d.shot("4-claude");
    const told = await fetch(home + "mcp", {
      method: "POST",
      headers: { Authorization: await d.inputValue("#kt") },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_links", arguments: {} } }),
    });
    assert.equal(JSON.parse((await told.json()).result.content[0].text).links[0].url, "https://site.test/first");
    await d.click("#kx");
    await d.click("#link");
    assert.equal(await d.text("#kh"), "Keys");
    assert.equal(await d.inputValue("#ka"), home);
    const save = async (body) => {
      const r = await fetch(home + "api/links", {
        method: "POST",
        headers: { Authorization: "Bearer " + key },
        body: JSON.stringify(body),
      });
      assert.equal(r.status, 200);
      return r.json();
    };
    assert.equal((await save({ url: "https://site.test/first" })).already, true);
    for (let i = 1; i <= 70; i++)
      await save({
        url: `https://site.test/page/${i}`,
        note: (i % 3 ? "" : `Note number ${i}`) + (i % 7 ? "" : " #sales") + (i % 9 ? "" : " #design #later"),
      });
    await save({ text: "Look: https://www.instagram.com/p/abc/?igsh=1", note: "carousel cover to steal" });
    await save({ url: "https://www.linkedin.com/posts/ana_what-buyers-ask-first-activity-712-x" });
    await d.click("#home");
    await d.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await until("the phone's links arrive", async () => /^73 links/.test(await d.text("#hl")));
    await until("every page read", async () =>
      d.evaluate(async () => (await (await fetch("api/links")).json()).links.every((x) => x.status === "read")),
    );
    await d.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await d.waitForTimeout(500);
    await d.run();
    await d.shot("5-home");

    // ---- search from the raven, accents and case ignored
    await d.fill("#q", "COMECO");
    await until("found by title", async () => (await d.$$("#list button")).length === 1);
    await d.run(60);
    await d.shot("6-search");
    await d.press("#q", "Enter");
    assert.equal(await d.text("#ot"), "O começo da página 7");
    await d.click("#bk");
    await d.fill("#q", "carousel");
    await until("found by note", async () => /Instagram post/.test(await d.text("#list")));
    await d.fill("#q", "zzz");
    await until("nothing found", async () => /Nothing by that name/.test(await d.text("#list")));
    await d.fill("#q", "");

    // ---- the wall
    await d.click("#mode");
    await d.waitForTimeout(1500);
    const first = await d.$$eval(".t", (t) => t.length);
    assert.ok(first > 20 && first <= 73, "tiles near the top are made: " + first);
    await d.shot("7-wall");
    await d.evaluate(() => (document.getElementById("wall").scrollTop = 1e6));
    await until("the rest is made on the way down", async () => (await d.$$(".t")).length === 73);
    await d.waitForTimeout(900);
    await d.shot("8-wall-end");
    const kept = await d.evaluate(() => document.getElementById("wall").scrollTop);
    await d.$$eval(".t", (t) => t[t.length - 1].click());
    await d.waitForSelector("#open:not([hidden])");
    await d.run();
    assert.equal(await d.text("#at"), "73 of 73");
    await d.click("#nx");
    await d.run();
    assert.equal(await d.text("#at"), "1 of 73");
    await d.keyboard.press("ArrowLeft");
    await d.run();
    assert.equal(await d.text("#at"), "73 of 73");
    await d.goBack();
    await until("back to the wall, not out of the app", async () => d.isVisible("#wall"));
    assert.equal(await d.evaluate(() => document.getElementById("wall").scrollTop), kept);

    // ---- the wall: one tag, and several links at once
    const kept_ = (check) => d.evaluate(async (check) => eval(check)(await (await fetch("api/links")).json()), check + ""),
      shelf = (name) => d.click(`#shelves button:text-matches("^${name}")`);
    await shelf("sales");
    assert.equal((await d.$$(".t:not(.gone)")).length, 10);
    const left = async () => (await d.evaluate(() => muninn.shown())).length,
      either = await kept_((l) => l.links.filter((x) => x.tags.includes("sales") || x.tags.includes("design")).length);
    await shelf("design");
    assert.equal(await left(), either, "a second tag adds its links");
    assert.ok(either > 10);
    assert.equal((await d.$$("#shelves [aria-pressed=true]")).length, 2);
    await shelf("sales");
    assert.ok((await left()) < either, "pressed again, it is off");
    await shelf("All");
    assert.equal(await left(), 73);
    await shelf("sales");
    await d.click("#sel");
    for (const i of [0, 1, 2]) await d.click(`.t:not(.gone) >> nth=${i}`);
    assert.equal(await d.text("#bn"), "3 selected");
    await d.click("#bb [data-do=read]");
    await d.click("#bb [data-do=tag]");
    await d.fill("#bt", "Calls");
    await d.press("#bt", "Enter");
    await until("all three marked and tagged", () =>
      kept_(
        (l) =>
          l.links.filter((x) => x.reading === "read" && x.read_at && x.tags.includes("calls") && x.tags.includes("sales")).length === 3,
      ),
    );
    await d.waitForTimeout(600);
    await d.shot("9-select");
    await d.click("#bb [data-do=rm]");
    await until("removed together", async () => /^3 links removed/.test(await d.text("#said")));
    await d.click("#act");
    await until("and back together", () => kept_((l) => l.links.length === 73));
    assert.ok(!(await d.isVisible("#bar")));

    // ---- the server stops answering halfway: what was removed can still come back
    let asked = 0;
    await d.route("**/remove", (r) => (++asked > 2 ? r.abort("internetdisconnected") : r.continue()));
    await d.click("#sel");
    for (const i of [0, 1, 2]) await d.click(`.t:not(.gone) >> nth=${i}`);
    await d.click("#bb [data-do=rm]");
    await until("told how many", async () => /^2 of 3 links removed/.test(await d.text("#said")));
    await d.unroute("**/remove");
    await d.click("#sel");
    assert.ok(await d.isVisible("#act"), "undo stays while selecting");
    await d.click("#act");
    await until("the two are back", () => kept_((l) => l.links.length === 73));
    await d.click("#bx");

    // ---- links changed out of the picked tags leave the wall with Done
    await shelf("sales");
    await d.click("#sel");
    await d.click(".t:not(.gone) >> nth=0");
    await d.click("#bb [data-do=fav]");
    await d.click("#bx");
    await shelf("Favorites");
    assert.equal(await left(), 1);
    await d.click("#sel");
    await d.click(".t:not(.gone) >> nth=0");
    await d.click("#bb [data-do=fav]");
    await d.click("#bx");
    assert.equal(await left(), 0);
    await shelf("Favorites");
    await shelf("sales");

    // ---- the Tags page: rename, join, remove, and into one
    await d.click("#nt");
    assert.equal(await d.text(".tt b"), "sales");
    await d.click(`.tt:has(b:text-is("calls")) .ed`);
    await d.fill("#tn", "Selling");
    await d.press("#tn", "Enter");
    await until("renamed", async () => (await d.$$(`.tt b:text-is("selling")`)).length === 1);
    await d.click(`.tt:has(b:text-is("sales")) .ed`);
    await d.fill("#tn", "selling");
    await d.press("#tn", "Enter");
    await until("joined", () => kept_((l) => l.links.filter((x) => x.tags.join().includes("selling")).length === 10));
    await until("shown joined", async () => (await d.$$(".tt")).length === 3);
    await d.shot("10-tags");
    await d.click(`.tt:has(b:text-is("No tag yet")) .all`);
    await until("links without a tag", async () => /^No tag yet/.test(await d.text("#shelves [aria-pressed=true]")));
    await d.goBack();
    await until("back to the tags", async () => d.isVisible("#tags"));

    // ---- reading: tick off, and walk through
    await d.click("#nr");
    assert.deepEqual(await d.$$eval("#rt span", (e) => e.map((x) => x.textContent)), ["6", "3"]);
    await d.click("#rl .ck >> nth=0");
    assert.deepEqual(await d.$$eval("#rt span", (e) => e.map((x) => x.textContent)), ["5", "4"]);
    await d.shot("11-reading");
    await until("the row leaves", async () => (await d.$$("#rl li")).length === 5);
    await d.click("#rl .go >> nth=2");
    await d.waitForSelector("#open:not([hidden])");
    assert.equal(await d.text("#at"), "3 of 5");
    const third = await d.text("#ot"),
      fourth = await d.evaluate(() => muninn.shown()[3]);
    await d.click("#rd");
    await d.click("#fv");
    await d.fill("#tag", "#Long  reads");
    await d.press("#tag", "Enter");
    await d.run();
    await d.shot("12-link");
    await until("marks and tags kept", () =>
      kept_((l) => l.links.some((x) => x.reading === "read" && x.fav && x.tags.includes("design") && x.tags.includes("long reads"))),
    );
    await d.click("#tl button >> nth=0");
    await until("a tag taken off", () => kept_((l) => l.links.some((x) => x.fav && x.tags.includes("long reads") && x.tags.length === 1)));
    await d.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await until("the list is made again", async () => (await d.evaluate(() => muninn.shown().length)) === 4);
    await d.click("#nx");
    await d.run();
    assert.equal(await d.text("#at"), "3 of 4", "the next one took its place");
    assert.equal(await d.evaluate(() => muninn.shown()[2]), fourth);
    assert.notEqual(await d.text("#ot"), third);
    await d.click("#bk");
    assert.ok(await d.isVisible("#reading"));

    // ---- the same row of tags on Reading
    const row = (name) => d.click(`#rs button:text-matches("^${name}")`),
      halves = () => d.$$eval("#rt span", (e) => e.map((x) => x.textContent).join());
    await d.click("#rt button >> nth=1");
    assert.equal(await halves(), "4,5");
    await row("selling");
    assert.equal(await halves(), "0,3");
    await row("long reads");
    assert.equal(await halves(), "0,4");
    assert.equal((await d.$$("#rl li")).length, 4);
    await d.shot("11-reading-tags");
    await d.setViewportSize({ width: 1440, height: 420 });
    await d.$eval("#reading", (e) => (e.scrollTop = 200));
    await d.click("#rl .ck >> nth=2");
    await d.waitForTimeout(1600);
    assert.equal(await halves(), "1,3");
    assert.ok((await d.$eval("#reading", (e) => e.scrollTop)) > 20, "the list stays where it was scrolled to");
    await d.setViewportSize({ width: 1440, height: 900 });
    await d.click("#rt button >> nth=0");
    await d.click("#rl .ck");
    await d.waitForTimeout(1600);
    await d.click("#rt button >> nth=1");
    assert.equal(await halves(), "0,4");
    await row("Favorites");
    assert.equal(await halves(), "0,1", "Favorites narrows what the tags show");
    await d.click("#rl .go");
    assert.equal(await d.text("#at"), "1 of 1");
    await d.click("#bk");
    assert.equal(await halves(), "0,1", "still picked after a look at a link");
    await row("All");
    await d.click("#rt button >> nth=0");
    assert.equal(await halves(), "4,5");

    // ---- back from a page that was waiting to be read
    await d.evaluate(() => document.querySelector("#rl a").addEventListener("click", (e) => e.preventDefault()));
    await d.click("#rl a >> nth=0");
    await d.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await until("asked", async () => /Finished reading/.test(await d.text("#said")));
    await d.click("#act");
    await until("one less to read", async () => (await d.$$("#rl li")).length === 3);
    await d.click("#home");
    await shelf("Favorites");
    await until("only favorites", async () => /^1 link/.test(await d.text("#list h2")));
    await shelf("Favorites");
    await d.fill("#q", "#long");
    await until("found by tag", async () => (await d.$$("#list button")).length === 1);
    await d.run(60);
    await d.shot("13-list");
    await d.fill("#q", "");
    await until("home again", async () => d.isVisible("#hero"));

    // ---- remove and undo
    await d.click("#mode");
    await d.fill("#q", "carousel");
    await d.press("#q", "Enter");
    await d.waitForSelector("#open:not([hidden])");
    await d.click("#rm");
    await until("removed", async () => d.isVisible("#none"));
    await until("undo offered", async () => d.isVisible("#act"));
    await d.click("#act");
    await until("back again", async () => !(await d.isVisible("#none")));
    await d.click("#home");

    // ---- the server is away for a moment: the note is not lost
    await d.fill("#q", "carousel");
    await d.press("#q", "Enter");
    await d.context().setOffline(true);
    await d.fill("#note", "carousel, written offline");
    await until("said so", async () => /not saved yet/.test(await d.text("#said")));
    await d.context().setOffline(false);
    await d.click("#act");
    await until("saved after all", async () =>
      d.evaluate(async () => (await (await fetch("api/links")).json()).links.some((x) => x.note === "carousel, written offline")),
    );

    // ---- the phone
    const m = await open(browser, "phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await m.goto(library);
    await m.waitForSelector("#door:not([hidden])");
    await m.fill("#em", "v@example.com");
    await m.fill("#pw", "wrong password");
    await m.press("#pw", "Enter");
    await until("wrong password refused", async () => /password is wrong/.test(await m.text("#dn")));
    await m.run(30);
    await m.shot("1-door");
    await m.fill("#pw", "a long enough one");
    await m.press("#pw", "Enter");
    await until("signed in", async () => /^73 links/.test(await m.text("#hl")));
    await m.run();
    await m.shot("2-home");
    for (const [id, name] of [
      ["#nr", "2-reading"],
      ["#nt", "2-tags"],
    ]) {
      await m.tap(id);
      await m.waitForTimeout(300);
      await m.run(60);
      assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + " fits the phone");
      await m.shot(name);
    }
    await m.tap("#home");
    await m.tap("#mode");
    await m.waitForTimeout(1500);
    await m.shot("3-wall");
    await m.tap("#nr");
    const seen = () => m.$eval("#rs", (e) => e.scrollLeft);
    await m.$eval("#rs", (e) => (e.scrollLeft = 40));
    const was = await seen();
    await m.$eval("#rs button:last-child", (b) => b.click()); // as on an iPhone, where a tap gives no focus
    assert.ok((await seen()) >= was, "the row does not jump back");
    await m.$eval("#rs", (e) => (e.scrollLeft = 30));
    const kept30 = await seen();
    await m.tap("#rl .ck >> nth=0");
    await m.waitForTimeout(1600);
    assert.equal(await seen(), kept30, "nor when a tick makes the row again");
    await m.tap("#rt button >> nth=1");
    await m.tap("#rl .ck >> nth=0");
    await m.waitForTimeout(1600);
    await m.tap("#mode");
    await m.tap("#sel");
    await m.tap(".t >> nth=0");
    await m.shot("3-select");
    await m.tap("#bx");
    await m.$$eval(".t", (t) => t[3].click());
    await m.waitForSelector("#open:not([hidden])");
    await m.run();
    const at = await m.text("#at");
    await m.shot("4-open");
    const touch = await m.context().newCDPSession(m),
      send = (type, x) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: 500 }] });
    await send("touchStart", 330);
    for (let x = 300; x >= 90; x -= 30) {
      await send("touchMove", x);
      await m.waitForTimeout(30); // finger speed
    }
    await send("touchEnd");
    await m.run();
    assert.notEqual(await m.text("#at"), at, "a swipe goes to the next link");
    await m.waitForTimeout(700); // Chrome itself drops a tap this soon after a swipe
    for (const id of ["#link", "#linkc", "#plus"]) {
      await m.tap("#home");
      await m.tap(id);
      await m.run(60);
      assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + " fits the phone");
      await m.shot(id.slice(1));
    }
    await m.tap("#home");
    const foot = await m.evaluate(() => [...document.querySelectorAll("#foot button")].map((b) => b.getBoundingClientRect()));
    assert.ok(
      foot.every((b) => b.right <= 390 && (!b.height || b.height < 50)),
      "the row at the bottom is one line and fits",
    );
    await m.tap("#bye");
    await m.waitForSelector("#door:not([hidden])");
    assert.equal(await m.evaluate(async () => (await fetch("api/links")).status), 401);

    // ---- the front page, open to anyone
    for (const [name, options] of [
      ["front-desktop", { viewport: { width: 1440, height: 900 } }],
      ["front-phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }],
    ]) {
      const f = await open(browser, name, options);
      await f.goto(home);
      await f.addStyleTag({ content: "html { scroll-behavior: auto !important }" });
      const to = async (id, far = 0) => {
        await f.evaluate(
          ([id, far]) => {
            const e = document.getElementById(id);
            scrollTo(0, e.offsetTop + far * (e.offsetHeight - innerHeight));
          },
          [id, far],
        );
        await f.waitForTimeout(150);
      };
      for (const id of ["top", "save", "find", "feather", "reads", "yours"]) {
        await to(id, id === "save" ? 0.5 : 0);
        await f.run(id === "yours" ? 260 : 150);
        await f.shot(id);
        const cut = await f.$$eval(`#${id} .in > *`, (all) =>
          all.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => `${e.tagName} ${e.scrollWidth} in ${e.clientWidth}`),
        );
        assert.deepEqual(cut, [], `${id} fits`);
      }
      assert.ok(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nothing sticks out sideways");
      await to("save", 1);
      assert.match(await f.text("#caught"), /Link number 48/);
      await to("find");
      await f.fill("#q", "MEMORY");
      assert.equal((await f.$$("#hits b")).length, 2);
      await f.run(90);
      await f.shot("find-memory");
      await f.fill("#q", "<b>zzz");
      assert.match(await f.text("#hits"), /None of the examples/);
      await to("feather");
      const ground = () => f.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--g"));
      await f.run();
      const before = await ground();
      await f.click("#next");
      await f.run();
      assert.notEqual(await ground(), before, "another feather brings its own colour");
      await to("top");
      await f.click("#top .pill");
      await f.waitForSelector("#door:not([hidden])");
      assert.equal(f.url(), library);
    }

    assert.deepEqual(errors, []);
    console.log("all checks passed, screenshots in " + out);
  } finally {
    await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e.stack, errors.join("\n"));
  process.exit(1);
});
