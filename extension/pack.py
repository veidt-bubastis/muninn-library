#!/usr/bin/env python3
"""python3 extension/pack.py [OUT]: put the extension together with the parts it shares with the page.

Writes OUT/muninn-extension/, ready for "Load unpacked", and OUT/muninn-extension.zip. OUT is dist/ unless given."""
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SHARED = ["raven.js", "library.js", "mona-sans.woff2", "mona-sans-LICENSE.txt"]


def pack(out):
    folder = Path(out) / "muninn-extension"
    shutil.rmtree(folder, ignore_errors=True)
    shutil.copytree(HERE, folder, ignore=shutil.ignore_patterns("*.py", "__pycache__", "README.md"))
    for name in SHARED:
        shutil.copy(HERE.parent / "web" / name, folder / name)
    shutil.make_archive(str(folder), "zip", folder.parent, folder.name)
    return folder


if __name__ == "__main__":
    print(pack(sys.argv[1] if len(sys.argv) > 1 else HERE.parent / "dist"))
