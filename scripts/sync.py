#!/usr/bin/env python3
"""Build manifest.js from the folders inside files/.

The files/ folder is the source of truth:

    files/
      Games/            -> a folder called "Games" (its icon is picked from the name)
        retro.html      -> a page inside it
      Utility/
        Tools/          -> folders can be nested
      notes.html        -> pages directly in files/ sit at the top level
      photo.png         -> any other file (image, PDF, video…) is listed too

Rename, add or delete folders and pages on GitHub (or locally) and push. The
GitHub Pages workflow runs this script and publishes the rebuilt site.

    python3 scripts/sync.py              rebuild manifest.js from files/
    python3 scripts/sync.py --thumbs     also screenshot pages that have no thumbnail (needs Chrome)
    python3 scripts/sync.py --thumbs --force   re-shoot every thumbnail
    python3 scripts/sync.py --dry-run    show what would change, write nothing

Ordering: folders are sorted by name. Start a folder name with a number to
choose the order yourself ("1 Games", "2 Tools"); the number is hidden on the
site. Titles, descriptions, tags, colours and thumbnails you set before are
kept, even when a page moves to another folder or is renamed. Links to other
websites (a "file" starting with https://) are kept as they are.

Only the standard library is used.
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = ROOT / "files"
MANIFEST = ROOT / "manifest.js"
THUMBS = ROOT / "thumbs"
PAGE_EXT = (".html", ".htm")
HEADER = """/*
 * HTMLonly manifest: every page on the site and how it is organised.
 *
 * Generated from the files/ folder by scripts/sync.py before deployment.
 * Folders in files/ become folders here; every file
 * becomes an entry (.html files are pages, anything else is listed by name). You can still edit titles, descriptions and tags in this file: the
 * script keeps them.
 */
"""
CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    "google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome", "msedge",
]
ORDER_PREFIX = re.compile(r"^(\d+)[\s._-]+(?=\S)")


def is_link(file: str) -> bool:
    return bool(re.match(r"https?://", file, re.I))


def hidden(name: str) -> bool:
    return name.startswith((".", "_")) or name in {"node_modules", "__pycache__"}


def load_manifest() -> dict:
    if not MANIFEST.exists():
        return {"site": {"name": "HTMLonly", "tagline": "Anything is possible in HTML."}, "folders": [], "pages": [], "layout": {}, "ignore": []}
    text = MANIFEST.read_text(encoding="utf-8")
    start, end = text.find("{", text.find("=")), text.rfind("}")
    if start < 0 or end < 0:
        sys.exit("manifest.js: could not find the JSON object after 'window.HTMLONLY_MANIFEST ='")
    try:
        return json.loads(text[start:end + 1])
    except json.JSONDecodeError as e:
        sys.exit(f"manifest.js is not valid JSON after the '=': {e}")


def write_manifest(data: dict) -> None:
    body = json.dumps(data, indent=2, ensure_ascii=False)
    MANIFEST.write_text(f"{HEADER}window.HTMLONLY_MANIFEST = {body};\n", encoding="utf-8")


def head_of(path: Path) -> str:
    with path.open("rb") as f:
        return f.read(300_000).decode("utf-8", "ignore")


def pretty(stem: str) -> str:
    s = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", stem)
    s = re.sub(r"[_\-]+", " ", s).strip()
    return s[:1].upper() + s[1:] if s else stem


def meta(path: Path) -> tuple[str, str]:
    if path.suffix.lower() not in PAGE_EXT:  # images, PDFs, videos…: listed by file name
        return path.name, ""
    h = head_of(path)
    t = re.search(r"<title[^>]*>(.*?)</title>", h, re.I | re.S)
    d = re.search(r'<meta\s+name=["\']description["\']\s+content=["\']([^"\']*)', h, re.I)
    title = html.unescape(re.sub(r"\s+", " ", t.group(1)).strip()) if t else ""
    if "${" in title or "{{" in title:
        title = ""
    return title or pretty(path.stem), html.unescape(d.group(1).strip()) if d else ""


def modified_iso(path: Path) -> str:
    """Last commit date if the file is committed, otherwise the file's mtime."""
    try:
        out = subprocess.run(["git", "log", "-1", "--format=%cI", "--", str(path)], cwd=ROOT, capture_output=True, text=True, timeout=10)
        if out.returncode == 0 and out.stdout.strip():
            return datetime.fromisoformat(out.stdout.strip()).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except Exception:
        pass
    return datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def sort_key(name: str):
    m = ORDER_PREFIX.match(name)
    return (0, int(m.group(1)), name.lower()) if m else (1, 0, name.lower())


def scan() -> tuple[list[dict], list[tuple[str, Path, str]]]:
    """Folders (id = path inside files/) and pages (file path, Path, folder id)."""
    folders: list[dict] = []
    pages: list[tuple[str, Path, str]] = []

    def walk(d: Path, fid: str) -> None:
        entries = sorted(d.iterdir(), key=lambda p: sort_key(p.name))
        for p in entries:
            if hidden(p.name):
                continue
            if p.is_dir():
                rel = p.relative_to(FILES).as_posix()
                f = {"id": rel, "name": ORDER_PREFIX.sub("", p.name)}
                if fid != "root":
                    f["parent"] = fid
                folders.append(f)
                walk(p, rel)
            elif p.is_file():
                pages.append((p.relative_to(ROOT).as_posix(), p, fid))

    walk(FILES, "root")
    return folders, pages


def find_chrome() -> str | None:
    for c in CHROME_CANDIDATES:
        if os.path.isabs(c) and os.path.exists(c):
            return c
        if not os.path.isabs(c) and shutil.which(c):
            return shutil.which(c)
    return None


def shoot(chrome: str, page: Path, out: Path) -> bool:
    """Screenshot a page at 1280×800 and save a 560px-wide JPEG."""
    with tempfile.TemporaryDirectory() as tmp:
        png = Path(tmp) / "shot.png"
        gpu = ["--use-angle=metal"] if sys.platform == "darwin" else ["--use-gl=angle", "--use-angle=swiftshader"]
        cmd = [chrome, "--headless=new", *gpu, "--enable-unsafe-swiftshader", "--hide-scrollbars", "--mute-audio",
               "--no-first-run", f"--user-data-dir={tmp}/profile", "--window-size=1280,800",
               "--virtual-time-budget=10000", f"--screenshot={png}", page.resolve().as_uri()]
        try:
            result = subprocess.run(cmd, capture_output=True, timeout=90)
        except subprocess.TimeoutExpired:
            return False
        if result.returncode != 0 or not png.is_file() or png.stat().st_size == 0:
            return False
        out.parent.mkdir(parents=True, exist_ok=True)
        if shutil.which("sips"):
            r = subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "78", "--resampleWidth", "560", str(png), "--out", str(out)], capture_output=True)
            if r.returncode == 0 and out.exists():
                return True
        imagemagick = shutil.which("magick") or shutil.which("convert")
        if imagemagick:
            r = subprocess.run([imagemagick, str(png), "-resize", "560x", "-quality", "78", str(out)], capture_output=True)
            if r.returncode == 0 and out.exists():
                return True
        try:
            from PIL import Image  # optional
            im = Image.open(png).convert("RGB")
            im.thumbnail((560, 560))
            im.save(out, "JPEG", quality=78)
            return True
        except Exception:
            return False


KEEP_PAGE = ("title", "description", "tags", "icon", "color", "thumb", "trashed")
KEEP_FOLDER = ("icon", "color", "tags", "description", "view", "trashed")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--thumbs", action="store_true", help="generate thumbnails with headless Chrome")
    ap.add_argument("--force", action="store_true", help="with --thumbs: regenerate existing thumbnails")
    ap.add_argument("--dry-run", action="store_true", help="print changes without writing")
    a = ap.parse_args()

    if not FILES.is_dir():
        sys.exit("No files/ folder found. Put your pages in files/<Folder>/page.html.")

    old = load_manifest()
    old_pages = [p for p in old.get("pages", []) if isinstance(p, dict) and p.get("file")]
    old_folders = {f["id"]: f for f in old.get("folders", []) if isinstance(f, dict) and f.get("id")}
    old_order = [f.get("id") for f in old.get("folders", []) if isinstance(f, dict)]
    ignore = set(old.get("ignore", []))
    log: list[str] = []

    folders, found = scan()

    # folders: keep your settings and the order you exported, new ones follow
    for f in folders:
        prev = old_folders.get(f["id"]) or next((o for o in old_folders.values() if o.get("name", "").lower() == f["name"].lower() and o.get("id") not in {x["id"] for x in folders}), None)
        if prev:
            for k in KEEP_FOLDER:
                if k == "icon" and prev.get("id") != f["id"]:
                    continue  # renamed or new folder: the icon follows the new name
                if prev.get(k) not in (None, "", []):
                    f[k] = prev[k]
        if f["id"] not in old_folders:
            log.append(f"+ folder   {f['id']}")
    rank = {fid: i for i, fid in enumerate(old_order)}
    folders.sort(key=lambda f: (rank.get(f["id"], 10_000), sort_key(f["id"].split("/")[-1])))
    for fid in old_folders:
        if fid not in {f["id"] for f in folders}:
            log.append(f"- folder   {fid}")

    # pages: match the old entry by path, then by file name, then by identical size
    by_file = {p["file"]: p for p in old_pages}
    by_base: dict[str, list[dict]] = {}
    for p in old_pages:
        by_base.setdefault(Path(p["file"]).name.lower(), []).append(p)
    used: set[int] = set()
    pages = []
    for file, path, fid in found:
        if file in ignore:
            continue
        size = path.stat().st_size
        prev = by_file.get(file)
        if prev is None:
            cands = [p for p in by_base.get(path.name.lower(), []) if id(p) not in used]
            prev = cands[0] if len(cands) == 1 else None
        if prev is None:
            cands = [p for p in old_pages if id(p) not in used and p.get("size") == size and p["file"] not in {x[0] for x in found}]
            prev = cands[0] if len(cands) == 1 else None
        entry = {"file": file}
        if prev is not None:
            used.add(id(prev))
            for k in KEEP_PAGE:
                if prev.get(k) not in (None, ""):
                    entry[k] = prev[k]
            if prev["file"] != file:
                log.append(f"~ moved    {prev['file']} → {file}")
        else:
            title, desc = meta(path)
            entry["title"] = title
            if desc:
                entry["description"] = desc
            entry["tags"] = []
            log.append(f"+ page     {file}  ({title})")
        if fid != "root":
            entry["folder"] = fid
        entry.setdefault("title", meta(path)[0])
        entry["size"] = size
        entry["modified"] = prev["modified"] if prev is not None and prev.get("size") == size and prev.get("modified") else modified_iso(path)
        if prev is not None and prev.get("size") != size:
            log.append(f"~ updated  {file} ({size:,} bytes)")
        if entry.get("thumb") and not (ROOT / entry["thumb"]).exists():
            del entry["thumb"]
        pages.append(entry)
    # links to other websites have no file here: they stay until you remove them from the manifest
    folder_ids = {f["id"] for f in folders}
    for p in old_pages:
        if is_link(p["file"]) and p["file"] not in ignore:
            used.add(id(p))
            pages.append({k: v for k, v in p.items() if k != "folder" or v in folder_ids})
    for p in old_pages:
        if id(p) not in used and p["file"] not in {x[0] for x in found}:
            log.append(f"- page     {p['file']}")

    # thumbnails
    if a.thumbs:
        chrome = find_chrome()
        if not chrome:
            log.append("! thumbnails skipped: no Chrome/Chromium/Edge found")
        else:
            for pg in pages:
                if is_link(pg["file"]) or (pg.get("thumb") and not a.force) or Path(pg["file"]).suffix.lower() not in PAGE_EXT:
                    continue
                rel = Path(pg["file"]).relative_to("files") if pg["file"].startswith("files/") else Path(pg["file"])
                slug = re.sub(r"[^a-z0-9]+", "-", rel.with_suffix("").as_posix().lower()).strip("-") or "page"
                reserved = {p["thumb"] for p in pages if p is not pg and p.get("thumb")}
                out = THUMBS / f"{slug}.jpg"
                suffix = 2
                while out.relative_to(ROOT).as_posix() in reserved:
                    out = THUMBS / f"{slug}-{suffix}.jpg"
                    suffix += 1
                if a.dry_run:
                    log.append(f"* would shoot {pg['file']}")
                    continue
                print(f"  shooting {pg['file']} …", flush=True)
                if shoot(chrome, ROOT / pg["file"], out):
                    pg["thumb"] = out.relative_to(ROOT).as_posix()
                    log.append(f"* thumb    {pg['thumb']}")
                else:
                    log.append(f"! thumb failed for {pg['file']}")

    # layout: keep icon positions only for folders and items that still exist
    keys = {"p:" + p.get("id", p["file"]) for p in pages} | {"f:" + f["id"] for f in folders}
    fids = {"root"} | {f["id"] for f in folders}
    layout = {}
    for fid, m in (old.get("layout") or {}).items():
        if fid in fids and isinstance(m, dict):
            kept = {k: v for k, v in m.items() if k in keys}
            if kept:
                layout[fid] = kept

    data = {"site": old.get("site") or {"name": "HTMLonly", "tagline": "Anything is possible in HTML."},
            "folders": folders, "pages": pages, "layout": layout, "ignore": sorted(ignore)}
    changed = json.dumps(data, sort_keys=True) != json.dumps({k: old.get(k) for k in data}, sort_keys=True)
    print("\n".join(log) if log else "No folder or page changes.")
    if changed and not a.dry_run:
        write_manifest(data)
        print(f"\nWrote {MANIFEST.relative_to(ROOT)}: {len(pages)} pages in {len(folders)} folders.")
    elif not changed:
        print("manifest.js is already up to date.")


if __name__ == "__main__":
    main()
