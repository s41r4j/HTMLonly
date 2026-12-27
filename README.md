# HTMLonly

**Anything is possible in HTML.**

A file explorer for a folder of single-file HTML pages: games, tools, archives and experiments. It's plain HTML, CSS and JavaScript, with no framework and no build step, so it runs as-is on GitHub Pages. Made by [s41r4j](https://s41r4j.in).

## What's in it

- **Your repo's folders, live.** Every folder inside `files/` is a folder on the site, and every file in it is listed. Add, rename or delete folders and pages on GitHub and the site follows, with no code changes. Folder icons are picked from the folder's name (Games gets a gamepad, Utility a wrench, Cinematic a film strip…).
- **Three real systems.** The window opens in the style of the visitor's system: **Windows 11** (File Explorer: tab strip, address bar, command bar, Details/Tiles/Content views), **Ubuntu** (Files/Nautilus: Yaru orange, aubergine, round window buttons, search toggle) or **macOS** (Finder: traffic lights, Icons/List/Columns/Gallery, Clean Up). Each has its own right-click menus, views, settings layout, keyboard shortcuts and window buttons. Switch from the button at the bottom left.
- **Window buttons that do something.** Maximize goes browser full screen. Minimize starts that system's screensaver (Mystify on Windows, falling tags on Ubuntu aubergine, Flurry-style streams on macOS); click the folder in the taskbar or dock to come back. Close closes the tab (or shows the desktop when the browser won't allow it).
- **Live preview:** click a page to try it in the preview pane. Pages over 5 MiB wait for you to choose **Load preview**. Double-click or press Enter to open a page in a new tab. Backspace or Alt+← goes back.
- **Drop anything in.** Drag files or whole folders from your computer into the window (or onto a folder), paste them, or use New → Add Files. Pictures, PDFs, video, sound, text, Markdown, CSV and JSON all show in the preview pane, and a `.zip` lists what is inside. Files are recognised by their contents, so a picture called `notes.txt` still opens as a picture. Everything stays in the visitor's browser.
- **Links are files too.** Name a new file `https://s41r4j.in` and it becomes a link: it previews the site and opens it on double-click. Type just `s41r4j.in` and it offers to make one. You can also paste or drag in an address, or drop a `.url` / `.webloc` shortcut. YouTube, Vimeo, Spotify, Figma, CodePen, Loom and Google Docs links show their player; sites that refuse to be embedded get a card instead.
- **Make files of any type.** Right-click → New (or New File / New Document) makes an `.html`, `.txt`, `.py`, `.md`… anything. They open in a built-in editor (Notepad, Text Editor or TextEdit, by style), and HTML ones run in the preview pane like any page.
- **HTML only. Seriously.** Open anything that isn't HTML and nature objects: one disaster (earthquake, flood, tornado, wildfire, drought, meteor shower, blizzard, thunderstorm or volcano) hits the window. Every icon, button and panel becomes a physical object that falls, floats, burns or gets struck, and then the page rebuilds itself piece by piece on a blueprint before your file opens. You see all nine before any repeats. Esc skips to the rebuild, Esc again to the file, Space previews without it, and Settings can switch it off.
- **Search** (Ctrl/⌘F or `/`): whole-word matching with typo tolerance, highlights and each result's folder.
- **Sorting:** Manual (manifest order), Name, Kind, Date, Size or Tags, either direction, folders on top.
- **Commander** (Ctrl/⌘K), **Terminal**, tags, Quick Look, Get Info, drag and drop, Trash with Put Back, Undo.
- **What's new:** update notes from `UPDATES.md`, with a small notice for returning visitors.
- **Reset:** Settings → Advanced (or "Your changes" on Windows) → **Reset everything to default** brings back the published version. Everything else a visitor changes stays in their browser.
- **Phone layout** with a slide-in sidebar, long-press sheets and tap to open.
- A few easter eggs. Try the Konami code, or tap the icon in About a few times.

## Layout

```
index.html            the explorer
manifest.js           folders, pages, tags and layout (generated from files/)
files/                your pages, one folder per collection
UPDATES.md            update notes shown under "What's new"
assets/               finder.css, finder.js, icons, wallpapers
  vault.js            storage for dropped files, file type detection, links
  nature.js           the disasters (WebGL shaders + canvas)
thumbs/               page screenshots used as icons
scripts/sync.py       rebuilds manifest.js from files/ and makes thumbnails
```

## Adding pages

1. Put files in `files/<Folder>/`. Folders can be nested. Start a folder name with a number to set the order (`1 Games`); the number is hidden on the site.
2. Push to `main`. GitHub Actions rebuilds `manifest.js`, generates missing screenshots, and deploys them with the HTML files in the same GitHub Pages release. Adding, renaming, or removing a page only requires committing the changes under `files/`.

For a local build, run `python3 scripts/sync.py --thumbs` with Chrome installed. Use `--dry-run` to see what would change.

Titles, descriptions, tags and thumbnails you set are kept when a page is renamed or moved to another folder. With `site.repo` set in `manifest.js` (or when served from `*.github.io`), the site also reads the repository's folders directly, so a rename shows up even before the Action has finished.

A page entry in `manifest.js` looks like this:

```json
{ "file": "files/Games/snake.html", "title": "Snake", "folder": "Games", "icon": "🐍", "tags": ["purple"], "description": "Classic snake." }
```

## Update notes

Add a `## Title` section at the top of `UPDATES.md` with paragraphs or `-` bullets. It appears under "What's new", and visitors who have been before get a notice.

## How edits work

Everything changed in the UI (names, tags, arrangement, new folders and files) is saved in the visitor's own browser (`localStorage`). Dropped files are too big for that, so their contents go to IndexedDB in the same browser; how much fits depends on the browser and free disk space, and Settings → Advanced shows it. Clearing the browser's site data deletes them. Only the published manifest is public. As the owner, click **Export changes** in the status bar to download a `manifest.js` with your edits and commit it. Links you added are exported too, so that is how to publish one; `scripts/sync.py` keeps them. Local files are never exported.

## Publishing on GitHub Pages

1. In the GitHub repository, open **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions** once.
2. Push to `main` to trigger **Build and deploy HTMLonly**. You can follow the run in the repository’s **Actions** tab.

## Keyboard

Shortcuts follow the style: Ctrl on Windows and Ubuntu, ⌘ on macOS.

| | |
|---|---|
| Enter / double-click | Open |
| Backspace, Alt+← / ⌘[ | Back |
| F2 / ↩ (macOS) | Rename |
| Ctrl/⌘K | Commander |
| Space | Quick Look |
| Alt+Enter / Ctrl+I / ⌘I | Properties / Get Info |
| Ctrl+Shift+1…8 | Windows views |
| Ctrl+1/2 | Ubuntu views |
| 1 2 3 4 | macOS views |
| Ctrl/⌘Z | Undo |
| ? | All shortcuts |
