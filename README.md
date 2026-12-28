# Muninn

![Muninn: a raven made of grains, with one feather for each link](docs/muninn.jpg)

A personal library of links and highlights worth keeping, on a server of your own. Save a link or passage from the phone, the browser or the page itself, and find it again by title, description, address, highlight or your own note. The newest 48 links are the flight feathers of a raven.

Python standard library and SQLite on the server, plain HTML, CSS and JavaScript in the browser. Nothing to build. What is new in each version is in [CHANGELOG.md](CHANGELOG.md).

## Run it here

    MUNINN_INSECURE=1 python3 server.py serve
    python3 server.py setup you@example.com    # prints a one-time link for choosing the password

`MUNINN_INSECURE=1` lets the sign-in cookie work without https, so use it only on your own machine.
[deploy/README.md](deploy/README.md) puts it on the internet, so that your phone can reach it: on a host that runs it for
you, in Docker, or on a server you already have.

## Save a link from anywhere

Make a key on the page (Connect a phone or browser). It comes with the address of your library:

    curl https://example.com/muninn/api/links -H "Authorization: Bearer $MUNINN_KEY" \
      -d '{"url": "https://example.com/post", "note": "why it matters"}'

`url` can also be a sentence with a link in it, which is what phones often share. `title` and `desc` are optional: a
browser that already has the page open can send them. A key can save links, and take back a link it saved in the
last ten minutes. It cannot read the library. The one for Claude, below, is another kind.

The answer comes at once, `{"link": {...}, "already": false}`, and the page is read afterwards. Saving the same page
twice never makes a second copy. A new note is added to the old one.

## Tags, reading and favorites

| Tags | Reading |
| --- | --- |
| ![Each tag is a block of colour with the number of its links](docs/tags.jpg) | ![A list of links to read, with a ring to tick beside each](docs/reading.jpg) |

A link can have tags, can be marked To read or Read, and can be a favorite. The Reading screen lists what waits and what is
done, to tick off. On the wall, Select marks or tags several links at once. The Tags page shows every tag as a block, the
bigger the more links it holds. Renaming a tag to one that exists joins the two.

The row of tags above the wall and above the Reading list filters them. Two tags show the links that have either one, and
Favorites keeps only the favorites among those. Press a tag again to take it off.

They can be typed in the note, on the phone too: `#sales` becomes a tag, `#later` or `#read` says where you are with it, and
`#fav` makes it a favorite. Those at the end leave the note. In a request, `tags` is a list that adds to the tags the link
has, `reading` is `later`, `read` or empty, and `fav` is true or false. Search finds tags as well.

## Highlights

Save selected text from any webpage with its source link, surrounding context and an optional note. Highlights from the same page
attach to that link automatically, show up inside the link's page, and are indexed by search.

The **Highlights** screen lets you search across all saved passages, edit their notes, remove them with undo, import a JSON array
(such as `web-highlights.json`), and export everything as Markdown or JSON. Highlights are **on by default** and can be turned off
or back on from **Highlights on/off** at the bottom of the library without deleting any saved data.

The same save key works with `POST /api/highlights`:

    curl https://example.com/muninn/api/highlights -H "Authorization: Bearer $MUNINN_KEY" \
      -d '{"url": "https://example.com/post", "text": "A passage worth keeping", "note": "why"}'

## Let Claude tag them

Muninn is also a connector for Claude (an MCP server, at `/mcp`). Claude can then tag the links that have no tags, find one from a
half-remembered description, and suggest which tags to join. You ask in Claude, on your own plan. Muninn itself holds no AI key.

Press Connect Claude on the page and make a key. Then, in Claude Code:

    claude mcp add --transport http muninn https://example.com/muninn/mcp --header "Authorization: Bearer $MUNINN_KEY"

In the Claude apps: Customize, Connectors, add a custom connector with the same address, choose No sign-in, and under Request headers
give `authorization` the value `Bearer` and the key. Request headers are in beta there, and not every account has them yet.

| Tool | What it does |
| --- | --- |
| `list_tags`, `list_links` | read: tags with their counts, and links by words, tag, reading or favorite, or those without a tag |
| `add_tags` | adds tags to up to 200 links at once and keeps those they have |
| `remove_tags`, `rename_tag` | take tags off, or rename one everywhere. Giving a tag the name of another joins the two |

Every change answers with what it did to each link, so Claude can put it back in the same conversation. The key opens nothing
else: it cannot remove or save a link or make keys, and removing it on the page ends the connection. What Claude reads, notes included,
goes to Claude.

Allowing `add_tags` without asking, and leaving the last two on asking, is enough for a scheduled task such as "every Monday, tag the
new links in Muninn and tell me which tags you would join".

## The browser extension

    python3 extension/pack.py        # writes dist/muninn-extension/ and a zip of it

In Chrome, Brave, Edge or another Chromium browser: open `chrome://extensions`, turn on Developer mode, choose
Load unpacked and pick `dist/muninn-extension`. A page opens and asks for a key.

Pressing the raven, or Alt+M, keeps the page at once with its title and description. The note is optional and is saved
even if the popup just closes. Right-click keeps a link or saves selected text as a highlight without opening the popup. If the
library cannot be reached, links, notes and highlights wait in the browser and are sent later. The number on the raven says how
many are waiting.

Open the extension's **Settings** page (from the setup page or right-click the icon → Options) to turn Highlights on or off, or
opt in to the floating **Save highlight** button above selected text. The floating button is off by default and requests site
access only when you enable it.

## The iPhone Shortcut

    python3 shortcut/make.py Muninn-unsigned.shortcut https://example.com/muninn/    # the address of your library
    shortcuts sign --mode anyone --input Muninn-unsigned.shortcut --output Muninn.shortcut    # on a Mac

Opening the signed file adds it and asks for a key. It then sits in the share sheet of every app. The link is saved
first and the note is asked after, so closing the question loses nothing. Run without sharing, it takes the copied link. When nothing
could be saved, the notification shows what the app handed over.

## What is read from each place

| Link | Title and description | Picture |
| --- | --- | --- |
| Web page | its own title and meta description | the one it offers for sharing. If the whole site shares one, the first big picture in the page |
| X post | the text and the author, from X's public reader (`publish.x.com/oembed`) | none |
| Instagram | nothing: Meta does not allow keeping it | none |
| LinkedIn | the first words and the author when the address carries them. LinkedIn is never contacted | none |

A link without a picture gets a feather and colours of its own, always the same ones.

## Files

    server.py         storage, sign-in, page reader, HTTP
    web/library.js    what a link is, and how the page talks to the server
    web/raven.js      the raven's shape and its shaders
    web/app.html, app.js    the library, at /app: the screens and everything that moves
    web/index.html, home.js the front page, which anyone can open
    extension/        the browser extension, which shares raven.js and library.js with the page
    shortcut/make.py  writes the iPhone Shortcut
    Dockerfile, fly.toml    the container, and its settings for Fly.io
    web/mona-sans.*   the typeface (SIL Open Font License)

## Settings

| Variable | What it does | If not set |
| --- | --- | --- |
| `MUNINN_DATA` | the folder with the links and the pictures | `data`, next to `server.py` |
| `MUNINN_URL` | the address people open, for the link that sets the password | the local address |
| `MUNINN_BASE` | the part of the address after the domain | `/muninn` (nothing in the container) |
| `MUNINN_HOST`, `MUNINN_PORT` | where it listens | `127.0.0.1`, `7079` |
| `MUNINN_EMAIL` | the login. The link for choosing a password is in the log until there is one | use `server.py setup` |
| `MUNINN_IP_HEADER` | the header where your proxy writes the visitor's address, for counting wrong passwords | everyone counts as one |
| `MUNINN_INSECURE` | `1` lets the sign-in work without https, on your own machine | https only |
| `MUNINN_RADAR` | `1` shows a "Mark for Radar" button, a mark for links to send on elsewhere | hidden |
| `MUNINN_RADAR_URL` | endpoint that receives links marked for Radar (for GTM Radar: `https://thegtmfrontier.com/api/radar/referrals`) | none (local mark only) |
| `MUNINN_RADAR_TOKEN` | bearer token sent to `MUNINN_RADAR_URL` | none |
| `MUNINN_RADAR_LANG` | default language sent with Radar referrals (`pt` or `en`) | `pt` |

## Tests

    python3 -m unittest test_muninn
    cd verify && npm ci && npx playwright install chromium && node run.js && node extension.js

The second line drives the real page in a browser, on a desktop and on a phone screen, and then the extension. `python3 verify/serve.py 7079`
starts the same server alone, with a made-up web to read from.

## Licence

MIT, see [LICENSE](LICENSE). The typeface, Mona Sans, has its own licence in `web/mona-sans-LICENSE.txt`.
