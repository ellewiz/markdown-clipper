# Markdown Clipper

[![Repo](https://img.shields.io/badge/GitHub-ellewiz%2Fmarkdown--clipper-181717?logo=github&logoColor=white)](https://github.com/ellewiz/markdown-clipper)
[![Safari Web Extension](https://img.shields.io/badge/Safari-Web%20Extension-1B88CA?logo=safari&logoColor=white)](https://github.com/ellewiz/markdown-clipper)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-4f46e5)](extension/manifest.json)

A Safari extension that adds **right-click → Save as Markdown** to any web page.

- **Save page as Markdown** — extracts the readable article (via Mozilla
  Readability, stripping nav/ads/sidebars) and converts it to clean Markdown.
- **Save selection as Markdown** — appears when you have text selected; saves
  just that selection, with formatting/links preserved.

Each save downloads a `.md` file named after the page title, with a small header:

```markdown
# Article Title

> Source: <https://example.com/article>
> Author: Jane Doe
> Saved: 2026-06-24

The article body, as Markdown…
```

## What's here

```
extension/            ← the web extension itself (this is what Safari loads)
  manifest.json
  background.js       ← creates the menu items, injects the worker on click
  content.js          ← extracts content, converts to Markdown, downloads it
  lib/                ← vendored Readability + Turndown (+ GFM plugin)
  images/             ← icons
build.sh              ← wraps extension/ into an Xcode project
generate_icons.py     ← regenerates the icon set (needs Pillow)
```

## Installing it (one-time setup)

Safari only loads extensions that are wrapped in an app and built with Xcode.
Xcode is already installed on this machine, so you can go straight to building.

### 1. Generate the Xcode project

```bash
cd ~/Projects/markdown-clipper
./build.sh
```

This runs Apple's `safari-web-extension-converter` and produces
`xcode/Markdown Clipper/Markdown Clipper.xcodeproj`. The script finds Xcode even
though `xcode-select` still points at the Command Line Tools, so no `sudo` is
needed. (If you ever want to make Xcode the default toolchain system-wide:
`sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`.)

### 2. Build and run

1. Open that `.xcodeproj` in Xcode.
2. With the **Markdown Clipper** scheme selected, press **Run** (⌘R). A tiny
   container app launches — you can quit it; building is what matters.

### 3. Enable it in Safari

1. Safari ▸ **Settings…** ▸ **Extensions** → tick **Markdown Clipper**.
2. For local (unsigned) builds you must first enable the developer setting:
   Safari ▸ Settings ▸ **Advanced** → "Show features for web developers", then
   the **Developer** menu → **Allow Unsigned Extensions**. (This resets each time
   you quit Safari; re-enable after a restart.)
3. Click the extension and grant it access to websites (**Always Allow on Every
   Website** is simplest; it only ever reads a page when you pick a menu item).

## Using it

Right-click anywhere on a page → **Save page as Markdown**. Select text first and
right-click → **Save selection as Markdown**. A toast confirms the saved filename,
and the `.md` lands in your Downloads folder.

> Safari blocks extensions on privileged pages (Start Page, Settings, the
> Extensions gallery). The menu item does nothing there — that's expected.

## Maintenance

- **Update the libraries:**
  ```bash
  cd extension/lib
  curl -sSLO https://unpkg.com/turndown/dist/turndown.js
  curl -sSLO https://unpkg.com/turndown-plugin-gfm/dist/turndown-plugin-gfm.js
  curl -sSL  https://unpkg.com/@mozilla/readability/Readability.js -o Readability.js
  ```
- **Tweak the icon:** edit `generate_icons.py`, then `python3 generate_icons.py`.
- **iOS too:** drop `--macos-only` from `build.sh`.
- **Change the bundle ID / app name:** edit the flags in `build.sh`.

## Licenses

Bundled third-party code in `extension/lib/`:
[Turndown](https://github.com/mixmark-io/turndown) (MIT),
[turndown-plugin-gfm](https://github.com/mixmark-io/turndown-plugin-gfm) (MIT),
[Readability](https://github.com/mozilla/readability) (Apache-2.0).
