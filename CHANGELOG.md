# What is new

The extension has the version number of the library it last changed with.

## 1.5.1, 28 December 2026

- **Floating highlight button is now on by default.** Selecting text on any webpage shows the **Save highlight** button right away.
  You can turn it off in the extension's **Settings** page (linked in the popup as well) if you prefer right-click only.

No server update is needed for 1.5.1 — just reload the unpacked extension.

## 1.5, 28 December 2026

- **Highlights.** Save selected passages from any webpage with their source link, surrounding context and an optional note.
  Multiple highlights from the same page stay attached to that link, and search finds them too.
- **Highlights screen.** Browse, search, edit notes, remove with undo, **Import JSON** and export as Markdown or JSON.
- **On or off in Settings.** Highlights are on by default. Turn them off in the footer of the library to hide the Highlights UI
  without deleting anything you saved.
- **The extension** saves selected text from the right-click menu with no extra browser permissions. Open its **Settings** page
  to turn Highlights on or off, or opt in to the floating “Save highlight” button on text selection (which asks your browser for
  permission to run on sites only when turned on). Highlights wait in the offline queue when the library cannot be reached.

To update: back up the data folder, replace the code and start the server again. It adds the `highlights` table by itself.
Update the server before reloading the unpacked extension.

## 1.4, 28 December 2026

- **Claude can tag your links.** Press Connect Claude, make a key and add Muninn to Claude as a connector. It reads the library, adds
  and takes off tags, and renames or joins them. It cannot remove or save links. Keys made before still only save.
- The tests run on Python 3.9 again.

To update: back up the data folder, replace the code and start the server again. It adds one column to the library by itself. If you go back
to 1.3 after that, everything works except making new keys. The extension and the Shortcut stay as they are.

## 1.3, 27 December 2026

- **Tags.** Add them on a link's page, or type `#sales` in the note, on the phone too. The Tags screen shows every tag as a
  block. Rename or remove one there, or join two by giving one the name of the other.
- **Filter by several tags** on the wall and on the Reading screen. Pressing a tag again takes it off.
- **Reading.** Mark a link To read or Read and tick it off on a screen of its own. `#later` and `#read` do it from a note.
- **Favorites.** On a link's page, on the wall, or with `#fav` in a note.
- **Select** several links on the wall to mark, tag or remove them together. Removing can be undone.
- **The extension** has To read, Read and Favorite in its small window, and shows the marks a page already has.
- **The iPhone Shortcut** saves posts from X, whose shared text it used to refuse. When nothing could be saved, it shows what
  arrived. The library's address is now written in the file. Make it again with `shortcut/make.py` and replace the one on the phone.
- On a link's page, text no longer runs over the logo.

To update: back up the data folder, replace the code and start the server again. It adds four columns to the library by itself.
Update the server before the extension.

## 1.2.1, 27 December 2026

The first public version: the library, the browser extension and the iPhone Shortcut.
