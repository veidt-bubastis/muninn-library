"""The real server for verify/run.js, except that the web it reads is made up here."""
import json
import re
import struct
import sys
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402

SIZES = [(1200, 630), (800, 1200), (900, 900), (1200, 630)]


def picture(n):
    """A plain two-colour PNG, a different one for each page."""
    w, h = SIZES[n % 4]
    a, b = bytes((n * 47 % 256, n * 91 % 256, n * 29 % 256)), bytes((n * 13 % 256, 200, n * 71 % 256))
    rows = b"".join(b"\0" + a * (w * y // h) + b * (w - w * y // h) for y in range(h))
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows, 1)) + chunk(b"IEND", b"")


def fetch(url, limit, accept="", cut=False):
    pic = re.search(r"/pic/(\d+)", url)
    if pic:
        return url, "image/png", picture(int(pic.group(1)))
    n = re.search(r"/page/(\d+)", url)
    if not n:
        title, desc, image = "First things first", "Where a page begins", ""
    else:
        n = int(n.group(1))
        title = "O começo da página 7" if n == 7 else ["Short", "A title of middling length", "A much longer title, the kind an essay about memory would have"][n % 3] + f" {n}"
        desc = f"What page {n} says about itself, in one sentence."
        image = f'<meta property="og:image" content="/pic/{n}">' if n % 2 else ""
    return url, "text/html; charset=utf-8", f'<html><title>{title}</title><meta name="description" content="{desc}">{image}</html>'.encode()


server.fetch = fetch
c = server.db()
token = server.new_setup(c, "v@example.com")
c.close()
app = server.make_server(int(sys.argv[1]))
print(json.dumps({"setup": token}))
app.serve_forever()
