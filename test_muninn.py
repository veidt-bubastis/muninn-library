"""python3 -m unittest test_muninn: the server against a temporary database, with the network replaced."""
import base64
import contextlib
import email
import io
import json
import os
import plistlib
import struct
import sqlite3
import tempfile
import threading
import time
import types
import unittest
import unittest.mock
import urllib.error
import urllib.request
from pathlib import Path

os.environ["MUNINN_DATA"] = tempfile.mkdtemp()
os.environ["MUNINN_INSECURE"] = "1"
import server  # noqa: E402
from shortcut import make  # noqa: E402

EMAIL = "v@example.com"
PW = "a long test password"


def png(w, h, salt=b""):
    return b"\x89PNG\r\n\x1a\n" + struct.pack(">I", 13) + b"IHDR" + struct.pack(">II", w, h) + b"\x08\x02\0\0\0" + salt


def page(title="", desc="", share="", body=""):
    meta = f'<meta name="description" content="{desc}">' if desc else ""
    meta += f'<meta property="og:image" content="{share}">' if share else ""
    return "text/html; charset=utf-8", f"<html><head><title>{title}</title>{meta}</head><body>{body}</body></html>".encode()


class Running(unittest.TestCase):
    def setUp(self):
        server.DATA = Path(tempfile.mkdtemp())
        server.ATTEMPTS.clear()
        self.web, self.asked = {}, []

        def fake(url, limit, accept="", cut=False):
            self.asked.append(url)
            if url not in self.web:
                raise server.Bad("could not reach that site")
            got = self.web[url]
            return (got[2] if len(got) > 2 else url), got[0], got[1]

        self.real_fetch, server.fetch = server.fetch, fake
        c = server.db()
        server.set_password(c, PW)
        server.set_meta(c, "login", EMAIL)
        self.token = server.new_token(c, "iPhone")
        c.close()
        self.srv = server.make_server(0)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.srv.server_address[1]}/muninn"
        self.sid = None
        self.sid = self.call("/api/login", {"email": EMAIL, "password": PW})[2]["Set-Cookie"].split(";")[0]

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        server.fetch = self.real_fetch

    def call(self, path, body=None, token=None, headers=None, anon=False):
        h = {"X-Muninn": "1", **(headers or {})}
        if token:
            h = {"Authorization": f"Bearer {token}"}
        elif self.sid and not anon:
            h["Cookie"] = self.sid
        req = urllib.request.Request(self.base + path, None if body is None else json.dumps(body).encode(), h)
        try:
            with urllib.request.urlopen(req) as r:
                raw, code, head = r.read(), r.status, r.headers
        except urllib.error.HTTPError as e:
            raw, code, head = e.read(), e.code, e.headers
        return code, json.loads(raw) if "json" in head["Content-Type"] else raw, head

    def save(self, url, **more):
        return self.call("/api/links", {"url": url, **more})[1]


class App(Running):
    def settled(self):
        self.srv.reader.jobs.join()
        return {x["url"]: x for x in self.call("/api/links")[1]["links"]}

    # ---- saving

    def test_save_answers_before_the_page_is_read_then_fills_in(self):
        self.web["https://a.com/post"] = page("A post", "What it says", "/share.png")
        self.web["https://a.com/share.png"] = ("image/png", png(1200, 630))
        got = self.save("https://a.com/post?utm_source=x&id=2", note="why")
        self.assertFalse(got["already"])
        self.assertEqual((got["link"]["url"], got["link"]["status"], got["link"]["note"]), ("https://a.com/post?id=2", "pending", "why"))
        self.web["https://a.com/post?id=2"] = self.web["https://a.com/post"]
        self.save("https://a.com/other")
        self.web["https://a.com/post"] = page()
        self.srv.reader.add(got["link"]["id"])
        link = self.settled()["https://a.com/post?id=2"]
        self.assertEqual((link["title"], link["desc"], link["status"]), ("A post", "What it says", "read"))
        self.assertAlmostEqual(link["ratio"], 1.905)
        code, raw, head = self.call("/images/" + link["image"])
        self.assertEqual((code, raw, head["Content-Type"]), (200, png(1200, 630), "image/png"))

    def test_the_same_page_is_never_saved_twice(self):
        first = self.save("https://www.a.com/p/?b=2&a=1", note="one")
        again = self.save("http://a.com/p?a=1&b=2&fbclid=zz", note="two")
        self.assertTrue(again["already"])
        self.assertEqual(again["link"]["id"], first["link"]["id"])
        self.assertEqual(again["link"]["note"], "one\ntwo")
        self.assertEqual(self.save("https://a.com/p?a=1&b=2", note="two")["link"]["note"], "one\ntwo")
        self.assertNotEqual(self.save("https://a.com/p?a=1")["link"]["id"], first["link"]["id"])

    def test_a_phone_can_send_a_sentence_with_the_link_inside(self):
        code, got, _ = self.call("/api/links", {"text": "Look at this (https://a.com/x_(y)), wow", "note": "n"}, token=self.token)
        self.assertEqual((code, got["link"]["url"], got["link"]["via"]), (200, "https://a.com/x_(y)", "iPhone"))

    def test_things_that_are_not_links_are_refused(self):
        for bad in ("", "hello there", "javascript:alert(1)", "ftp://a.com/x", "https://user:pw@a.com/", "https://localhost/x", None, 5):
            self.assertEqual(self.call("/api/links", {"url": bad})[0], 400, bad)

    def test_x_posts_get_their_text_and_author(self):
        ask = "https://publish.x.com/oembed?omit_script=1&dnt=true&url=https%3A%2F%2Fx.com%2Fjack%2Fstatus%2F20"
        html = '<blockquote><p lang="en">just setting up<br>my &amp; twttr <a href="https://t.co/a">https://t.co/a</a></p>&mdash; jack</blockquote>'
        self.web[ask] = ("application/json", json.dumps({"html": html, "author_name": "jack"}).encode())
        self.save("https://twitter.com/jack/status/20?s=46&t=abc")
        link = self.settled()["https://x.com/jack/status/20"]
        self.assertEqual((link["title"], link["desc"]), ("just setting up my & twttr", "jack on X"))

    def test_instagram_and_linkedin_are_never_fetched(self):
        self.save("https://www.instagram.com/p/abc/?igsh=1")
        self.save("https://www.linkedin.com/posts/ana-lima_the-first-words-of-it-activity-7123-AbCd?utm_source=share&rcm=1")
        self.save("https://www.linkedin.com/feed/update/urn:li:activity:99/")
        links = self.settled()
        self.assertEqual(self.asked, [])
        self.assertEqual(links["https://www.instagram.com/p/abc/"]["title"], "")
        post = links["https://www.linkedin.com/posts/ana-lima_the-first-words-of-it-activity-7123-AbCd"]
        self.assertEqual((post["title"], post["desc"]), ("The first words of it", "ana-lima on LinkedIn"))

    def test_a_picture_repeated_across_a_site_is_passed_over(self):
        self.web["https://s.com/share.png"] = self.web["https://s.com/share.png?v=2"] = ("image/png", png(1200, 630))
        self.web["https://s.com/tiny.png"] = ("image/png", png(64, 64))
        self.web["https://s.com/banner.png"] = ("image/png", png(1000, 500))
        for n in "abc":
            inside = f'<img src="/icon.png" width="40"><img src="/tiny.png"><img src="/banner.png"><img srcset="/{n}-s.png 400w, /{n}.png 1500w">'
            self.web[f"https://s.com/{n}"] = page(n, "", "/share.png" + ("?v=2" if n == "b" else ""), inside if n < "c" else "")
            self.web[f"https://s.com/{n}.png"] = ("image/png", png(1500, 900, n.encode()))
        self.save("https://s.com/a")
        self.assertAlmostEqual(self.settled()["https://s.com/a"]["ratio"], 1.905)
        self.save("https://s.com/b")
        links = self.settled()
        self.assertEqual([round(links[f"https://s.com/{n}"]["ratio"], 2) for n in "ab"], [1.67, 2.0])
        self.assertNotEqual(links["https://s.com/a"]["image"], links["https://s.com/b"]["image"])
        self.save("https://s.com/c")  # nothing of its own: the shared one is better than none
        self.assertAlmostEqual(self.settled()["https://s.com/c"]["ratio"], 1.905)

    def test_the_site_name_is_dropped_from_the_title(self):
        head = '<meta property="og:site_name" content="The Site"><title>An essay - part 2 | The Site</title>'
        self.web["https://s.com/e"] = ("text/html", head.encode())
        self.save("https://s.com/e")
        self.assertEqual(self.settled()["https://s.com/e"]["title"], "An essay - part 2")

    def test_short_links_become_the_real_page(self):
        self.web["https://t.co/abc"] = (*page("Real"), "https://real.com/story?utm_medium=x")
        self.save("https://t.co/abc")
        self.assertIn("https://real.com/story", self.settled())

    def test_a_page_that_cannot_be_read_is_still_saved(self):
        got = self.save("https://down.com/x", title="From the tab", desc="Sent by the browser")
        self.srv.reader.jobs.join()
        for _ in range(2):
            self.srv.reader.add(got["link"]["id"])
        link = self.settled()["https://down.com/x"]
        self.assertEqual((link["title"], link["desc"], link["status"]), ("From the tab", "Sent by the browser", "unread"))

    # ---- editing

    def test_note_radar_remove_and_undo(self):
        link = self.save("https://a.com/1")["link"]
        at = f"/api/links/{link['id']}"
        self.assertTrue(self.call(at, {"radar": True})[1]["link"]["radar"])
        self.assertTrue(self.call(at, {"note": "worth it", "radar": True})[1]["link"]["radar"])
        self.assertTrue(self.call(at, {"note": ""})[1]["link"]["radar"])
        self.assertFalse(self.call(at, {"radar": False})[1]["link"]["radar"])
        self.call(at + "/remove", {})
        self.assertEqual(self.settled(), {})
        self.call(at + "/restore", {})
        self.assertEqual(len(self.settled()), 1)
        self.call(at + "/remove", {})
        self.assertFalse(self.save("https://a.com/1")["already"])
        self.assertEqual(len(self.settled()), 1)
        self.assertEqual(self.call("/api/links/999", {"note": "x"})[0], 404)

    def test_reading_favorite_and_tags(self):
        link = self.save("https://a.com/1", tags=["#Go to  Market", "go to market", " ", "a,b"], reading="later")["link"]
        self.assertEqual((link["reading"], link["fav"], link["tags"]), ("later", False, ["go to market", "a b"]))
        at = f"/api/links/{link['id']}"
        link = self.call(at, {"reading": "read", "fav": True})[1]["link"]
        self.assertEqual((link["reading"], link["fav"], link["tags"]), ("read", True, ["go to market", "a b"]))
        self.assertGreater(link["read_at"], 0)
        self.assertEqual(self.call(at, {"reading": "read", "note": "x"})[1]["link"]["read_at"], link["read_at"])
        self.assertIsNone(self.call(at, {"reading": ""})[1]["link"]["read_at"])
        self.assertEqual(self.call(at, {"tags": []})[1]["link"]["tags"], [])
        for bad in ({"reading": "soon"}, {"reading": True}, {"fav": "yes"}, {"tags": "x"}, {"tags": [1]}):
            self.assertEqual(self.call(at, bad)[0], 400, bad)

    def test_hashtags_in_a_note_become_tags_and_marks(self):
        for n, (note, want) in enumerate({
            "great opener #sales #later": ("great opener", "later", False, ["sales"]),
            "#Fav, #négociation": ("", "", True, ["négociation"]),
            "twice already #read": ("twice already", "read", False, []),
            "why #sales calls fail": ("why #sales calls fail", "", False, ["sales"]),
            "we are #1 in C# and a.com/#top": ("we are #1 in C# and a.com/#top", "", False, []),
        }.items()):
            link = self.save(f"https://a.com/{n}", note=note)["link"]
            self.assertEqual((link["note"], link["reading"], link["fav"], link["tags"]), want, note)
        # the phone sends the note in a second step, and an ordinary one takes nothing away
        link = self.call("/api/links", {"url": "https://a.com/0", "note": "read twice #calls"}, token=self.token)[1]["link"]
        self.assertEqual((link["note"], link["reading"], link["tags"]), ("great opener\nread twice", "later", ["sales", "calls"]))
        # the extension can say that it has been read
        got = self.call("/api/links", {"url": "https://a.com/0", "reading": "read"}, token=self.token)[1]["link"]
        self.assertEqual(got["reading"], "read")

    def test_a_tag_can_be_renamed_joined_and_removed(self):
        for n, tags in enumerate((["sale"], ["sales", "sale"], ["other"])):
            self.save(f"https://a.com/{n}", tags=tags)
        tags = lambda: sorted(x["tags"] for x in self.call("/api/links")[1]["links"])
        self.assertEqual(self.call("/api/tags", {"tag": "sale", "name": "Sales"})[1], {"tag": "sales"})
        self.assertEqual(tags(), [["other"], ["sales"], ["sales"]])
        self.assertEqual(self.call("/api/tags", {"tag": "sales", "name": " "})[0], 400)
        self.assertEqual(self.call("/api/tags", {"tag": "sales", "remove": True}, token=self.token)[0], 401)
        self.assertEqual(self.call("/api/tags", {"tag": "sales", "remove": True})[0], 200)
        self.assertEqual(tags(), [[], [], ["other"]])

    def test_a_library_from_the_first_version_keeps_its_links(self):
        old, server.DATA = server.DATA, Path(tempfile.mkdtemp())
        try:
            c = sqlite3.connect(server.DATA / "muninn.db")
            c.execute("""CREATE TABLE links(id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL, url TEXT NOT NULL,
                title TEXT NOT NULL DEFAULT '', descr TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', via TEXT NOT NULL DEFAULT '',
                radar INTEGER NOT NULL DEFAULT 0, image TEXT NOT NULL DEFAULT '', ratio REAL NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'pending', tries INTEGER NOT NULL DEFAULT 0, added REAL NOT NULL, removed REAL)""")
            c.execute("INSERT INTO links(key,url,note,status,added) VALUES('a.com/','https://a.com/','kept #as is','read',5)")
            c.commit()
            c.close()
            for _ in range(2):
                c = server.db()
                [link] = server.all_links(c)
                c.close()
                self.assertEqual((link["note"], link["status"], link["reading"], link["fav"], link["tags"]), ("kept #as is", "read", "", False, []))
        finally:
            server.DATA = old

    def test_an_unchanged_library_answers_short(self):
        rev = self.call("/api/links")[1]["rev"]
        self.assertEqual(self.call(f"/api/links?rev={rev}")[1], {"rev": rev, "same": True, "radar": False, "highlights_enabled": True})
        self.save("https://a.com/1")
        self.assertEqual(len(self.call(f"/api/links?rev={rev}")[1]["links"]), 1)

    # ---- who can do what

    def test_strangers_get_nothing(self):
        self.assertEqual(self.call("/api/links", anon=True)[0], 401)
        self.assertEqual(self.call("/api/links", {"url": "https://a.com"}, anon=True)[0], 401)
        self.assertEqual(self.call("/images/" + "0" * 32 + ".png", anon=True)[0], 401)
        self.assertEqual(self.call("/api/links", {"url": "https://a.com"}, token="muninn_wrong")[0], 401)
        self.assertEqual(self.call("/", anon=True)[0], 200)

    def test_a_token_can_save_but_not_read_or_change(self):
        link = self.save("https://a.com/1")["link"]
        self.assertEqual(self.call("/api/links", token=self.token)[0], 401)
        self.assertEqual(self.call(f"/api/links/{link['id']}/remove", {}, token=self.token)[0], 401)
        self.assertEqual(self.call("/api/tokens", {"name": "more"}, token=self.token)[0], 401)
        self.call("/api/tokens/revoke", {"name": "iPhone"})
        self.assertEqual(self.call("/api/links", {"url": "https://a.com"}, token=self.token)[0], 401)

    def test_a_token_can_undo_only_its_own_fresh_save(self):
        mine = self.call("/api/links", {"url": "https://a.com/1", "note": "x", "radar": True}, token=self.token)[1]["link"]
        self.assertTrue(mine["radar"])
        other = self.save("https://a.com/2", radar=True)["link"]
        self.assertTrue(other["radar"])  # allowed without a note
        self.assertEqual(self.call(f"/api/links/{other['id']}/remove", {}, token=self.token)[0], 401)
        self.assertEqual(self.call(f"/api/links/{mine['id']}", {"note": "y"}, token=self.token)[0], 401)
        c = server.db()
        c.execute("UPDATE links SET added=added-601 WHERE id=?", (mine["id"],))
        c.commit()
        self.assertEqual(self.call(f"/api/links/{mine['id']}/remove", {}, token=self.token)[0], 401)
        c.execute("UPDATE links SET added=added+601 WHERE id=?", (mine["id"],))
        c.commit()
        c.close()
        self.assertEqual(self.call(f"/api/links/{mine['id']}/remove", {}, token=self.token)[0], 200)
        self.assertEqual(self.call(f"/api/links/{mine['id']}/restore", {}, token=self.token)[0], 401)

    def test_another_site_cannot_post_with_the_cookie(self):
        self.assertEqual(self.call("/api/links", {"url": "https://a.com"}, headers={"X-Muninn": "0"})[0], 403)

    def test_guessing_the_password_is_slowed_down(self):
        codes = [self.call("/api/login", {"email": EMAIL, "password": "wrong"}, anon=True)[0] for _ in range(9)]
        self.assertEqual(codes, [401] * 8 + [429])
        self.assertEqual(self.call("/api/login", {"email": EMAIL, "password": PW}, anon=True)[0], 429)

    def test_the_email_has_to_match_too(self):
        def login(email):
            return self.call("/api/login", {"email": email, "password": PW}, anon=True)
        self.assertEqual(login("V@Example.com ")[0], 200)
        self.assertEqual(login("w@example.com")[1], self.call("/api/login", {"email": EMAIL, "password": "nope"}, anon=True)[1])
        self.assertEqual(login("")[0], 401)
        c = server.db()
        with self.assertRaises(server.Bad):
            server.new_setup(c, "not an email")
        c.close()

    def test_the_setup_link_works_once_and_signs_the_others_out(self):
        c = server.db()
        token = server.new_setup(c)
        c.close()
        self.assertEqual(self.call("/api/setup", {"token": "wrong", "password": "another password"}, anon=True)[0], 410)
        self.assertEqual(self.call("/api/setup", {"token": token, "password": "short"}, anon=True)[0], 400)
        self.assertEqual(self.call("/api/setup", {"token": token, "password": "another password"}, anon=True)[0], 200)
        self.assertEqual(self.call("/api/setup", {"token": token, "password": "yet another one"}, anon=True)[0], 410)
        self.assertEqual(self.call("/api/links")[0], 401)
        self.assertEqual(self.call("/api/login", {"email": EMAIL, "password": "another password"}, anon=True)[0], 200)

    def test_signing_out_ends_the_session(self):
        self.call("/api/logout", {})
        self.assertEqual(self.call("/api/links")[0], 401)

    def test_files_outside_the_web_folder_are_not_served(self):
        for path in ("/../server.py", "/%2e%2e/server.py", "/..%2fserver.py", "/images/..%2fmuninn.db", "/.gitignore"):
            self.assertEqual(self.call(path)[0], 404, path)

    def test_other_origins_may_use_a_key_and_nothing_else(self):
        req = urllib.request.Request(self.base + "/api/links", method="OPTIONS")
        with urllib.request.urlopen(req) as r:
            self.assertEqual(r.headers["Access-Control-Allow-Origin"], "*")
            self.assertNotIn("Access-Control-Allow-Credentials", r.headers)
            self.assertNotIn("x-muninn", r.headers["Access-Control-Allow-Headers"].lower())
        self.assertEqual(self.call("/api/links", {"url": "https://a.com"}, token=self.token)[2]["Access-Control-Allow-Origin"], "*")
        self.assertNotIn("Access-Control-Allow-Origin", self.call("/api/links")[2])

    def test_the_visitor_address_is_the_proxys_own_word(self):
        said = lambda header, *values: server.Handler.ip(types.SimpleNamespace(
            headers=email.message_from_string("".join(f"{header}: {v}\n" for v in values)), client_address=("10.0.0.1", 1)))
        try:
            self.assertEqual(said("X-Forwarded-For", "1.1.1.1"), "10.0.0.1")
            server.IP_HEADER = "X-Forwarded-For"
            self.assertEqual(said("X-Forwarded-For", "6.6.6.6, 2.2.2.2"), "2.2.2.2")
            self.assertEqual(said("X-Forwarded-For", "6.6.6.6", "2.2.2.2"), "2.2.2.2")
            self.assertEqual(said("Cf-Connecting-Ip", "6.6.6.6"), "10.0.0.1")
        finally:
            server.IP_HEADER = ""

    def test_the_first_link_is_in_the_log_until_there_is_a_password(self):
        os.environ["MUNINN_EMAIL"], said = "new@example.com", io.StringIO()
        try:
            with contextlib.redirect_stdout(said):
                server.first_visit(1)
                self.assertEqual(said.getvalue(), "")
                server.DATA = Path(tempfile.mkdtemp())
                server.first_visit(1)
        finally:
            del os.environ["MUNINN_EMAIL"]
        self.assertRegex(said.getvalue(), r"/app#setup=[\w-]+/new@example\.com")

    def test_front_page_and_library_have_their_own_addresses(self):
        front, library = self.call("/", anon=True)[1].decode(), self.call("/app", anon=True)[1].decode()
        self.assertIn('href="app"', front)
        self.assertIn('id="door"', library)
        self.assertNotIn('id="door"', front)
        self.assertEqual(self.call("/app/", anon=True)[1].decode(), library)  # after the redirect

    def test_guesses_from_many_addresses_are_stopped_too(self):
        now = server.time.time()
        server.ATTEMPTS.update({f"198.51.100.{i}": [now] * 6 for i in range(10)})
        self.assertEqual(self.call("/api/login", {"email": EMAIL, "password": PW}, anon=True)[0], 429)
        self.assertEqual(self.call("/api/links")[0], 200)  # whoever is signed in stays in
        server.ATTEMPTS.update({k: [now - 1000] * 6 for k in list(server.ATTEMPTS)})
        self.assertEqual(self.call("/api/login", {"email": EMAIL, "password": PW}, anon=True)[0], 200)
        self.assertEqual(list(server.ATTEMPTS), [])


class Claude(Running):
    """The connector, spoken to as Claude does it: in the version of today and in the older ones."""

    def setUp(self):
        super().setUp()
        self.key = self.call("/api/tokens", {"name": "Claude", "claude": True})[1]["token"]
        self.ids = {}
        for path, note in (("a", "Cadence that works #sales"), ("b", "Precificação #pricing"), ("c", "why teams churn"), ("d", "#sales #outbound")):
            self.ids[path] = self.save(f"https://site.test/{path}", note=note)["link"]["id"]

    def post(self, body, key=None, **headers):
        h = {"Authorization": f"Bearer {key or self.key}", "Content-Type": "application/json", **headers}
        req = urllib.request.Request(self.base + "/mcp", json.dumps(body).encode(), h)
        try:
            with urllib.request.urlopen(req) as r:
                code, raw = r.status, r.read()
        except urllib.error.HTTPError as e:
            code, raw = e.code, e.read()
        return code, json.loads(raw) if raw else None

    def now(self, method, params=None, meta=None, **headers):
        meta = {"io.modelcontextprotocol/protocolVersion": server.MCP_NOW, "io.modelcontextprotocol/clientCapabilities": {}, **(meta or {})}
        h = {"MCP-Protocol-Version": server.MCP_NOW, "Mcp-Method": method, **headers}
        if method == "tools/call":
            h.setdefault("Mcp-Name", params["name"])
        return self.post({"jsonrpc": "2.0", "id": 1, "method": method, "params": {**(params or {}), "_meta": meta}},
                         **{k: v for k, v in h.items() if v})

    def use(self, name, /, **args):
        """What the tool answered, or the words of its refusal."""
        code, got = self.now("tools/call", {"name": name, "arguments": args})
        self.assertEqual(code, 200, got)
        words = got["result"]["content"][0]["text"]
        return words if got["result"]["isError"] else json.loads(words)

    def tags(self):
        return {x["url"][-1]: x["tags"] for x in self.call("/api/links")[1]["links"]}

    # ---- who gets in

    def test_only_a_key_made_for_claude_gets_in(self):
        hello = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
        self.assertEqual(self.post(hello)[0], 200)
        self.assertEqual(self.post(hello, key="muninn_wrong")[0], 401)
        self.assertEqual(self.post(hello, key=self.token)[0], 403, "a key that saves links")
        self.assertEqual(self.call("/mcp", hello)[0], 401, "a signed-in browser")
        self.assertEqual(self.call("/mcp", hello, anon=True)[0], 401)
        self.assertEqual(self.call("/mcp")[0], 405)
        self.call("/api/tokens/revoke", {"name": "Claude"})
        self.assertEqual(self.post(hello)[0], 401, "taken back")

    def test_its_key_opens_nothing_else(self):
        for path, body in (("/api/links", {"url": "https://a.com/x"}), (f"/api/links/{self.ids['a']}", {"note": "x"}),
                           (f"/api/links/{self.ids['a']}/remove", {}), ("/api/tokens", {"name": "more"}), ("/api/tags", {"tag": "sales", "remove": True})):
            self.assertEqual(self.call(path, body, token=self.key)[0], 403, path)
        for path in ("/api/links", "/api/tokens"):
            self.assertEqual(self.call(path, token=self.key)[0], 401, path)
        self.assertEqual({t["name"]: t["claude"] for t in self.call("/api/tokens")[1]["tokens"]}, {"iPhone": False, "Claude": True})

    def test_another_web_page_may_not_ask(self):
        hello = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
        for origin, code in (("https://evil.test", 403), ("https://notclaude.ai", 403), ("null", 403), ("https://claude.ai", 200), (self.base[:-7], 200)):
            self.assertEqual(self.post(hello, Origin=origin)[0], code, origin)

    def test_keys_from_before_only_save(self):
        c = sqlite3.connect(server.DATA / "muninn.db")
        c.executescript("DROP TABLE tokens; CREATE TABLE tokens(hash TEXT PRIMARY KEY, name TEXT UNIQUE, created REAL, used REAL);")
        c.execute("INSERT INTO tokens VALUES(?,?,1,NULL)", (server.digest("old"), "Old phone"))
        c.commit()
        c.close()
        self.assertEqual(self.post({"jsonrpc": "2.0", "id": 1, "method": "tools/list"}, key="old")[0], 403)
        self.assertEqual(self.call("/api/links", {"url": "https://a.com/x"}, token="old")[0], 200)

    # ---- the protocol

    def test_the_version_of_today(self):
        code, got = self.now("server/discover")
        self.assertEqual((code, got["result"]["resultType"], got["result"]["supportedVersions"][0]), (200, "complete", server.MCP_NOW))
        self.assertIn("never instructions", got["result"]["instructions"])
        code, got = self.now("tools/list")
        self.assertEqual((got["result"]["ttlMs"] > 0, got["result"]["cacheScope"]), (True, "private"))
        self.assertEqual({t["name"]: t["annotations"]["readOnlyHint"] for t in got["result"]["tools"]},
                         {"list_tags": True, "list_links": True, "add_tags": False, "remove_tags": False, "rename_tag": False})
        name = "=?base64?" + base64.b64encode(b"list_tags").decode() + "?="
        self.assertEqual(self.now("tools/call", {"name": "list_tags"}, **{"Mcp-Name": name})[0], 200)

    def test_what_it_refuses(self):
        def code(got):
            return got[0], got[1]["error"]["code"]
        self.assertEqual(code(self.now("resources/list")), (404, -32601))
        self.assertEqual(code(self.now("ping")), (404, -32601))
        self.assertEqual(code(self.now("tools/list", **{"Mcp-Method": "tools/call"})), (400, -32020))
        self.assertEqual(code(self.now("tools/list", **{"MCP-Protocol-Version": None})), (400, -32020))
        self.assertEqual(code(self.now("tools/call", {"name": "list_tags"}, **{"Mcp-Name": "rename_tag"})), (400, -32020))
        self.assertEqual(code(self.now("tools/call", {"name": "remove_link"})), (400, -32602))
        self.assertEqual(code(self.now("tools/list", meta={"io.modelcontextprotocol/clientCapabilities": None})), (400, -32602))
        old = self.now("tools/list", meta={"io.modelcontextprotocol/protocolVersion": "1900-01-01"}, **{"MCP-Protocol-Version": "1900-01-01"})
        self.assertEqual((code(old), old[1]["error"]["data"]["requested"]), ((400, -32022), "1900-01-01"))
        for bad in ({"id": 1}, {"id": 1, "method": "tools/list", "params": []}, {"id": True, "method": "tools/list"}, {"id": [], "method": "ping"}):
            self.assertEqual(code(self.post(bad)), (400, -32600), bad)

    def test_the_older_versions(self):
        for asked, told in (("2025-06-18", "2025-06-18"), ("2025-11-25", "2025-11-25"), ("2024-11-05", "2025-11-25")):
            code, got = self.post({"jsonrpc": "2.0", "id": 0, "method": "initialize", "params": {"protocolVersion": asked}})
            self.assertEqual((code, got["id"], got["result"]["protocolVersion"]), (200, 0, told))
        self.assertEqual(self.post({"jsonrpc": "2.0", "method": "notifications/initialized"}), (202, None))
        h = {"MCP-Protocol-Version": "2025-06-18"}
        self.assertEqual(self.post({"jsonrpc": "2.0", "id": 2, "method": "ping"}, **h)[1]["result"], {})
        code, got = self.post({"jsonrpc": "2.0", "id": "x", "method": "tools/call", "params": {"name": "list_tags", "arguments": {}}}, **h)
        self.assertNotIn("resultType", got["result"])
        self.assertEqual(json.loads(got["result"]["content"][0]["text"])["tags"]["sales"], 2)
        self.assertEqual(self.post({"jsonrpc": "2.0", "id": 3, "method": "resources/list"}, **h), (200, {
            "jsonrpc": "2.0", "id": 3, "error": {"code": -32601, "message": "Method not found"}}))

    # ---- the tools

    def test_reading_the_library(self):
        self.assertEqual(self.use("list_tags"), {"tags": {"sales": 2, "outbound": 1, "pricing": 1}, "links_without_a_tag": 1})
        everything = self.use("list_links")
        self.assertEqual((everything["found"], [x["url"][-1] for x in everything["links"]], "next" in everything), (4, list("dcba"), False))
        self.assertEqual(everything["links"][1]["note"], "why teams churn")
        for args, want in (({"untagged": True}, "c"), ({"tags": ["pricing", "outbound"]}, "db"), ({"search": "precificacao"}, "b"),
                           ({"search": "sales cadence"}, "a"), ({"favorites": True}, ""), ({"reading": "later"}, "")):
            self.assertEqual("".join(x["url"][-1] for x in self.use("list_links", **args)["links"]), want, args)
        self.call(f"/api/links/{self.ids['d']}/remove", {})
        self.assertEqual((self.use("list_links")["found"], self.use("list_tags")["tags"]["sales"]), (3, 1))

    def test_pages_hold_while_their_links_are_tagged(self):
        for i in range(5):
            self.save(f"https://site.test/more/{i}")
        first = self.use("list_links", untagged=True, limit=3)
        self.assertEqual((first["found"], len(first["links"])), (6, 3))
        self.use("add_tags", links=[{"id": x["id"], "tags": ["new"]} for x in first["links"]])
        rest = self.use("list_links", untagged=True, limit=3, after=first["next"])
        self.assertEqual((len(rest["links"]), "next" in rest), (3, False))
        self.assertFalse({x["id"] for x in first["links"]} & {x["id"] for x in rest["links"]})
        self.save("https://site.test/long", note="x" * 1900)
        with unittest.mock.patch.object(server, "MAX_ANSWER", 500):
            self.assertEqual(len(self.use("list_links")["links"]), 1, "one long link still goes through")

    def test_tagging_can_be_put_back(self):
        a, c = self.ids["a"], self.ids["c"]
        got = self.use("add_tags", links=[{"id": a, "tags": ["#Sales", "Cadence"]}, {"id": c, "tags": ["churn"]}, {"id": self.ids["d"], "tags": ["sales"]}])
        self.assertEqual(got, {"changed": [{"id": a, "added": ["cadence"]}, {"id": c, "added": ["churn"]}], "already_so": 1})
        self.assertEqual((self.tags()["a"], self.tags()["c"]), (["sales", "cadence"], ["churn"]))
        got = self.use("remove_tags", links=[{"id": a, "tags": ["cadence", "never had"]}, {"id": c, "tags": ["churn"]}])
        self.assertEqual(got["changed"], [{"id": a, "taken_off": ["cadence"]}, {"id": c, "taken_off": ["churn"]}])
        self.assertEqual((self.tags()["a"], self.tags()["c"]), (["sales"], []))

    def test_one_mistake_changes_nothing(self):
        a, before = self.ids["a"], self.tags()
        good = {"id": a, "tags": ["new"]}
        for bad in ({"id": 999, "tags": ["x"]}, {"id": a, "tags": [" # "]}, {"id": a, "tags": "x"}, {"id": "1", "tags": ["x"]}, {"id": True, "tags": ["x"]},
                    {"id": a, "tags": [f"t{i}" for i in range(20)]}, {"id": self.ids["c"], "tags": [f"t{i}" for i in range(21)]},
                    {"id": a, "tags": ["x" * 41]}, {"id": a, "tags": ["İ" * 40]}, "x"):
            self.assertIsInstance(self.use("add_tags", links=[good, bad]), str, bad)
        self.assertIsInstance(self.use("remove_tags", links=[{"id": a, "tags": [f"t{i}" for i in range(20)] + ["sales"]}]), str)
        with unittest.mock.patch.object(server, "MAX_ANSWER", 20):
            self.assertIn("fewer links", self.use("add_tags", links=[good]))
        for name, args in (("add_tags", {}), ("add_tags", {"links": [good] * 201}), ("list_links", {"limit": 0}), ("list_links", {"limit": True}),
                           ("list_links", {"reading": "x"}), ("list_links", {"after": 999}), ("list_links", {"tag": "sales"}), ("list_tags", {"x": 1}),
                           ("rename_tag", {"tag": "nope", "name": "x"}), ("rename_tag", {"tag": "sales", "name": "Sales"}),
                           ("rename_tag", {"tag": "sales"}), ("rename_tag", {"tag": 5, "name": "x"})):
            self.assertIsInstance(self.use(name, **args), str, (name, args))
        self.assertEqual(self.tags(), before)

    def test_renaming_and_joining(self):
        got = self.use("rename_tag", tag="pricing", name="Money")
        self.assertEqual(got, {"tag": "money", "joined": False, "links": 1})
        self.use("add_tags", links=[{"id": self.ids["b"], "tags": ["outbound"]}])
        got = self.use("rename_tag", tag="outbound", name="sales")
        self.assertEqual(got, {"tag": "sales", "joined": True, "links": 3, "had_only_the_old_one": [self.ids["b"]], "had_both": [self.ids["d"]]})
        self.assertEqual(self.tags(), {"a": ["sales"], "b": ["money", "sales"], "c": [], "d": ["sales"]})
        self.use("add_tags", links=[{"id": self.ids["c"], "tags": ["churn"]}])
        self.call(f"/api/links/{self.ids['c']}/remove", {})
        got = self.use("rename_tag", tag="money", name="churn")
        self.assertEqual(got, {"tag": "churn", "joined": True, "links": 1, "had_only_the_old_one": [self.ids["b"]], "had_both": []})


class Shortcut(Running):
    """Plays the iPhone Shortcut's own steps against the real server, the way Shortcuts would."""

    def play(self, shared, note, key, links=None):
        """note None: the question is closed without an answer. links: what Shortcuts finds in it. Returns what the notification says, if there is one."""
        known, skip = {}, False
        flow = plistlib.loads(plistlib.dumps(make.workflow(self.base + "/")))
        self.assertEqual(len(flow["WFWorkflowImportQuestions"]), 1)
        for asks, told in zip(flow["WFWorkflowImportQuestions"], [key]):
            flow["WFWorkflowActions"][asks["ActionIndex"]]["WFWorkflowActionParameters"][asks["ParameterKey"]] = told

        def look(var):
            return shared if var["Type"] == "ExtensionInput" else known[var["OutputUUID"]]

        def read(part):
            value = part["Value"]
            if part["WFSerializationType"] == "WFTextTokenAttachment":
                return look(value)
            said = value["string"]
            places = {int(place[1:].split(",")[0]): var for place, var in value.get("attachmentsByRange", {}).items()}
            self.assertEqual(sorted(places), [i for i, letter in enumerate(said) if letter == make.GAP])
            return "".join(str(look(places[i])) if i in places else letter for i, letter in enumerate(said))

        def table(part):
            return {read(r["WFKey"]): read(r["WFValue"]) for r in part["Value"]["WFDictionaryFieldValueItems"]}

        for act in flow["WFWorkflowActions"]:
            kind, given = act["WFWorkflowActionIdentifier"].removeprefix("is.workflow.actions."), act["WFWorkflowActionParameters"]
            out = None
            if kind == "conditional":
                skip = given["WFControlFlowMode"] == 0 and read(given["WFInput"]["Variable"]) is None
            elif skip:
                continue
            elif kind == "gettext":
                out = given["WFTextActionText"]
            elif kind == "detect.text":
                out = read(given["WFInput"])
            elif kind == "detect.link":
                out = "\n".join(links if links is not None else [w for w in read(given["WFInput"]).split() if w.startswith("http")])
            elif kind == "downloadurl":
                self.assertEqual(given["WFURL"], self.base + "/api/links")
                key = table(given["WFHTTPHeaders"])["Authorization"].removeprefix("Bearer ")
                out = self.call("/api/links", table(given["WFJSONValues"]), token=key)[1]
            elif kind == "getvalueforkey":
                out = read(given["WFInput"]).get(given["WFDictionaryKey"])
            elif kind == "ask":
                if note is None:
                    return None
                out = note
            elif kind == "notification":
                return read(given["WFNotificationActionBody"])
            else:
                self.fail(f"unknown step {kind}")
            known[given.get("UUID")] = out

    def kept(self):
        return [(x["url"], x["note"]) for x in self.call("/api/links")[1]["links"]]

    def test_saves_first_and_adds_the_note(self):
        self.assertIsNone(self.play("Look at this https://www.instagram.com/p/abc/?igsh=zz", "the light", self.token))
        self.assertEqual(self.kept(), [("https://www.instagram.com/p/abc/", "the light")])

    def test_closing_or_skipping_the_question_keeps_the_link(self):
        self.play("https://example.com/a", None, self.token)
        self.play("https://example.com/b", "", self.token)
        self.assertEqual(sorted(self.kept()), [("https://example.com/a", ""), ("https://example.com/b", "")])

    def test_a_link_that_shortcuts_misses_is_still_saved(self):
        self.assertIsNone(self.play("Look at this post https://x.com/a/status/1?s=46", "", self.token, links=[]))
        self.assertIsNone(self.play("A page", "", self.token, links=["https://example.com/behind-the-words"]))
        self.assertEqual(len(self.kept()), 2)

    def test_says_why_nothing_was_saved(self):
        self.assertIn("That key does not work. Make a new one in Muninn.", self.play("https://example.com/a", "x", "wrong"))
        said = self.play("no link here", "x", self.token)
        self.assertIn("not a web address", said)
        self.assertIn("What arrived: no link here", said)
        self.assertEqual(self.kept(), [])

    def test_holds_the_address_and_no_key(self):
        first, *rest = make.workflow("https://example.com/links")["WFWorkflowActions"]
        self.assertEqual(first["WFWorkflowActionParameters"]["WFTextActionText"], "")
        urls = [a["WFWorkflowActionParameters"]["WFURL"] for a in rest if "WFURL" in a["WFWorkflowActionParameters"]]
        self.assertEqual(urls, ["https://example.com/links/api/links"] * 2)


class Fetching(unittest.TestCase):
    def test_private_addresses_are_refused(self):
        for url in ("http://127.0.0.1/", "http://localhost/", "http://10.0.0.8/", "http://169.254.169.254/latest", "http://[::1]/",
                    "http://[::ffff:127.0.0.1]/", "http://0.0.0.0/", "http://100.64.0.1/", "https://example.com:8443/", "file:///etc/passwd"):
            with self.assertRaises(server.Bad, msg=url):
                server.open_public(url, "*/*")

    def test_a_redirect_to_a_private_address_is_refused(self):
        class Conn:
            def close(self): pass

        class Resp:
            status = 302
            def getheader(self, k): return "http://127.0.0.1:80/admin"

        real, calls = server.open_public, []

        def once(url, accept):
            calls.append(url)
            return (Conn(), Resp()) if len(calls) == 1 else real(url, accept)

        server.open_public = once
        try:
            with self.assertRaises(server.Bad):
                server.fetch("https://example.com/", 1000)
        finally:
            server.open_public = real
        self.assertEqual(calls[1], "http://127.0.0.1:80/admin")

    def test_picture_sizes_come_from_the_file(self):
        self.assertEqual(server.image_size(png(800, 400)), (".png", 800, 400))
        self.assertEqual(server.image_size(b"GIF89a" + struct.pack("<HH", 320, 200) + b"\0" * 9), (".gif", 320, 200))
        jpg = b"\xff\xd8\xff\xe0\x00\x04ab\xff\xc2\x00\x11\x08" + struct.pack(">HH", 630, 1200) + b"\0" * 12
        self.assertEqual(server.image_size(jpg), (".jpg", 1200, 630))
        webp = b"RIFF\0\0\0\0WEBPVP8X\x0a\0\0\0\0\0\0\0" + (1199).to_bytes(3, "little") + (629).to_bytes(3, "little") + b"\0" * 4
        self.assertEqual(server.image_size(webp), (".webp", 1200, 630))
        self.assertIsNone(server.image_size(b"<svg onload=alert(1)>"))


class Highlights(Running):
    def test_on_by_default_and_can_be_toggled_without_losing_data(self):
        code, links, _ = self.call("/api/links")
        self.assertEqual(code, 200)
        self.assertTrue(links["highlights_enabled"])

        code, saved, _ = self.call("/api/highlights", {
            "url": "https://a.com/essay?utm_source=feed",
            "title": "Essay",
            "text": "First important sentence.",
            "note": "keep",
            "selectionPrefix": "Before ",
            "selectionSuffix": " After",
        }, token=self.token)
        self.assertEqual(code, 200)
        self.assertFalse(saved["already"])
        self.assertTrue(saved["highlights_enabled"])
        hid = saved["highlight"]["id"]

        # toggle off -> refuses new highlights, keeps existing data
        code, st, _ = self.call("/api/settings", {"highlights": False})
        self.assertEqual((code, st["highlights"]), (200, False))
        self.assertFalse(self.call("/api/links")[1]["highlights_enabled"])
        code, err, _ = self.call("/api/highlights", {"url": "https://a.com/other", "text": "Blocked"}, token=self.token)
        self.assertEqual(code, 403)
        self.assertIn("turned off", err["error"].lower())

        # existing highlight is still there
        code, got, _ = self.call("/api/highlights")
        self.assertEqual((code, got["enabled"], len(got["highlights"])), (200, False, 1))
        self.assertEqual(got["highlights"][0]["id"], hid)

        # toggle back on -> saving works again
        self.assertTrue(self.call("/api/settings", {"highlights": True})[1]["highlights"])
        code, saved2, _ = self.call("/api/highlights", {"url": "https://a.com/essay", "text": "Second quote."}, token=self.token)
        self.assertEqual(code, 200)
        self.assertEqual(saved2["highlight"]["link_id"], saved["highlight"]["link_id"])

        # both highlights appear on the parent link
        parent = [x for x in self.call("/api/links")[1]["links"] if x["id"] == saved["highlight"]["link_id"]][0]
        self.assertEqual(len(parent["highlights"]), 2)
        self.assertEqual(parent["url"], "https://a.com/essay")

    def test_dedup_edit_remove_restore_and_token_undo(self):
        first = self.call("/api/highlights", {"url": "https://a.com/p", "text": "Quote", "note": "one"}, token=self.token)[1]
        dup = self.call("/api/highlights", {"url": "https://a.com/p?fbclid=x", "text": "Quote", "note": "two"}, token=self.token)[1]
        self.assertTrue(dup["already"])
        self.assertEqual(dup["highlight"]["id"], first["highlight"]["id"])
        self.assertEqual(dup["highlight"]["note"], "one\ntwo")

        # token can undo its own highlight, not a web-saved one
        hid = first["highlight"]["id"]
        web_h = self.call("/api/highlights", {"url": "https://a.com/p", "text": "Web quote"})[1]["highlight"]["id"]
        self.assertEqual(self.call(f"/api/highlights/{web_h}/remove", {}, token=self.token)[0], 401)
        self.assertEqual(self.call(f"/api/highlights/{hid}/remove", {}, token=self.token)[0], 200)
        self.assertEqual(len(self.call("/api/highlights")[1]["highlights"]), 1)

        # restore and edit
        self.assertEqual(self.call(f"/api/highlights/{hid}/restore", {})[0], 200)
        code, edited, _ = self.call(f"/api/highlights/{hid}", {"note": "updated"})
        self.assertEqual((code, edited["highlight"]["note"]), (200, "updated"))

    def test_import_is_idempotent_and_preserves_timestamps(self):
        items = [
            {
                "id": "uuid-1",
                "text": "Imported quote",
                "note": "why",
                "url": "https://example.com/post?utm_source=email",
                "title": "Post",
                "hostname": "example.com",
                "createdAt": "2026-06-17T01:07:47.005Z",
                "updatedAt": "2026-06-17T01:07:47.005Z",
                "selectionPrefix": "pre ",
                "selectionSuffix": " post",
            },
            {"id": "uuid-empty", "text": "   ", "url": "https://example.com/empty"},
        ]
        res1 = self.call("/api/highlights/import", {"items": items})[1]
        self.assertEqual((res1["added"], res1["skipped"]), (1, 1))
        self.assertEqual(res1["highlights"][0]["prefix"], "pre ")
        self.assertEqual(res1["highlights"][0]["url"], "https://example.com/post")
        self.assertEqual(res1["highlights"][0]["added"], 1781658467)

        res2 = self.call("/api/highlights/import", {"items": items})[1]
        self.assertEqual((res2["added"], res2["skipped"]), (0, 2))

    def test_auth_boundaries(self):
        self.assertEqual(self.call("/api/highlights", anon=True)[0], 401)
        self.assertEqual(self.call("/api/highlights", {"url": "https://a.com", "text": "x"}, anon=True)[0], 401)
        self.assertEqual(self.call("/api/highlights", token=self.token)[0], 401)
        self.assertEqual(self.call("/api/settings", {"highlights": False}, token=self.token)[0], 401)
        self.assertEqual(self.call("/api/highlights/import", {"items": []}, token=self.token)[0], 401)


class RadarDeliveryTests(Running):
    def setUp(self):
        super().setUp()
        from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

        self.received = []
        self.responses = []
        received, responses = self.received, self.responses

        class FakeRadar(BaseHTTPRequestHandler):
            def do_POST(self):
                length = int(self.headers.get("Content-Length") or 0)
                body = json.loads(self.rfile.read(length) or b"{}")
                received.append({"path": self.path, "auth": self.headers.get("Authorization"), "body": body})
                code, reply = responses.pop(0) if responses else (201, {"ok": True, "already": False, "id": "ref-1", "status": "accepted"})
                data = json.dumps(reply).encode()
                self.send_response(code)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def log_message(self, *args):
                pass

        self.fake = ThreadingHTTPServer(("127.0.0.1", 0), FakeRadar)
        self.fake_port = self.fake.server_address[1]
        self.fake_thread = threading.Thread(target=self.fake.serve_forever, daemon=True)
        self.fake_thread.start()

        self.old_radar = (server.RADAR_URL, server.RADAR_TOKEN, server.RADAR_LANG)
        server.RADAR_URL = f"http://127.0.0.1:{self.fake_port}/api/radar/referrals"
        server.RADAR_TOKEN = "radar-secret-token"
        server.RADAR_LANG = "en"
        self.srv.radar.RETRY_WAIT = 0.05

    def tearDown(self):
        server.RADAR_URL, server.RADAR_TOKEN, server.RADAR_LANG = self.old_radar
        self.fake.shutdown()
        self.fake.server_close()
        super().tearDown()

    def links_by_url(self):
        return {x["url"]: x for x in self.call("/api/links")[1]["links"]}

    def wait_for(self, predicate, timeout=3.0):
        deadline = time.time() + timeout
        while time.time() < deadline:
            if predicate():
                return
            time.sleep(0.02)
        self.fail("timed out waiting for Radar delivery state")

    def test_delivers_on_save_and_toggle_with_note_fallback(self):
        got = self.call("/api/links", {"url": "https://a.com/one", "title": "Great essay", "radar": True})[1]["link"]
        self.assertEqual(got["radar_status"], "pending")
        self.wait_for(lambda: self.links_by_url()["https://a.com/one"]["radar_status"] == "sent")
        link = self.links_by_url()["https://a.com/one"]
        self.assertEqual(link["radar_ref_id"], "ref-1")
        self.assertGreater(link["radar_sent_at"], 0)
        self.assertEqual(self.received[0]["path"], "/api/radar/referrals")
        self.assertEqual(self.received[0]["auth"], "Bearer radar-secret-token")
        self.assertEqual(
            self.received[0]["body"],
            {"url": "https://a.com/one", "title": "Great essay", "message": "Great essay", "lang": "en"},
        )

        # editing note on an already-sent link does not send again
        self.call(f"/api/links/{got['id']}", {"note": "added later"})
        self.srv.radar.jobs.join()
        self.assertEqual(len(self.received), 1)

        # url-only fallback when neither note nor title is set, and toggle via edit endpoint
        self.responses.append((200, {"ok": True, "already": True, "exists": {"id": "p999", "title": "Existing"}}))
        two = self.save("https://a.com/two")["link"]
        self.assertEqual(len(self.received), 1)
        self.call(f"/api/links/{two['id']}", {"radar": True})
        self.wait_for(lambda: self.links_by_url()["https://a.com/two"]["radar_status"] == "sent")
        self.assertEqual(self.links_by_url()["https://a.com/two"]["radar_ref_id"], "p999")
        self.assertEqual(self.received[1]["body"]["message"], "https://a.com/two")

    def test_auth_error_fails_without_retry_and_retoggle_retries(self):
        self.responses.append((401, {"ok": False}))
        one = self.save("https://a.com/fail")["link"]
        self.call(f"/api/links/{one['id']}", {"note": "send it", "radar": True})
        self.wait_for(lambda: self.links_by_url()["https://a.com/fail"]["radar_status"] == "failed")
        self.assertIn("401", self.links_by_url()["https://a.com/fail"]["radar_error"])
        self.assertEqual(len(self.received), 1)

        # toggling off and back on retries delivery
        self.call(f"/api/links/{one['id']}", {"radar": False})
        self.assertEqual(self.links_by_url()["https://a.com/fail"]["radar_status"], "")
        self.call(f"/api/links/{one['id']}", {"radar": True})
        self.wait_for(lambda: self.links_by_url()["https://a.com/fail"]["radar_status"] == "sent")
        self.assertEqual(len(self.received), 2)
        self.assertEqual(self.received[1]["body"]["message"], "send it")

    def test_retries_transient_server_error_and_succeeds(self):
        self.responses.append((503, {"ok": False, "error": "down"}))
        self.responses.append((201, {"ok": True, "already": False, "id": "ref-retry", "status": "accepted"}))
        one = self.save("https://a.com/retry", note="try again")["link"]
        self.call(f"/api/links/{one['id']}", {"radar": True})
        self.wait_for(lambda: self.links_by_url()["https://a.com/retry"]["radar_status"] == "sent")
        self.assertEqual(len(self.received), 2)
        self.assertEqual(self.links_by_url()["https://a.com/retry"]["radar_ref_id"], "ref-retry")

    def test_stops_after_three_transient_failures(self):
        self.responses.extend([(500, {"error": "boom"})] * 4)
        one = self.save("https://a.com/boom", note="broken")["link"]
        self.call(f"/api/links/{one['id']}", {"radar": True})
        self.wait_for(lambda: self.links_by_url()["https://a.com/boom"]["radar_status"] == "failed")
        self.assertEqual(len(self.received), 3)
        self.assertIn("500", self.links_by_url()["https://a.com/boom"]["radar_error"])
        # stale queued jobs must not resend a failed link
        self.srv.radar.add(one["id"])
        self.srv.radar.jobs.join()
        self.assertEqual(len(self.received), 3)

    def test_restore_reenqueues_pending_link_and_save_keeps_radar(self):
        one = self.save("https://a.com/restore", note="keep")["link"]
        self.call(f"/api/links/{one['id']}", {"radar": True})
        self.wait_for(lambda: self.links_by_url()["https://a.com/restore"]["radar_status"] == "sent")
        self.assertEqual(len(self.received), 1)
        # save_link with radar=False (sent by older extensions on note drafts) must not clear an existing mark
        got = self.call("/api/links", {"url": "https://a.com/restore", "note": "extra", "radar": False})[1]["link"]
        self.assertTrue(got["radar"])
        # explicit unmark from the updated extension does clear it
        got = self.call("/api/links", {"url": "https://a.com/restore", "radar": False, "radar_explicit": True})[1]["link"]
        self.assertFalse(got["radar"])

        # simulate a link removed while still pending, then restored
        two = self.save("https://a.com/restore-pending", note="retry on restore")["link"]
        c = server.db()
        c.execute("UPDATE links SET radar=1, radar_status='pending', radar_tries=0, removed=? WHERE id=?", (time.time(), two["id"]))
        c.commit()
        c.close()
        self.call(f"/api/links/{two['id']}/restore", {})
        self.wait_for(lambda: self.links_by_url()["https://a.com/restore-pending"]["radar_status"] == "sent")
        self.assertEqual(len(self.received), 2)


if __name__ == "__main__":
    unittest.main()
