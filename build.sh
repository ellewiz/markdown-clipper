#!/bin/bash
# Wrap the web extension in ./extension into a buildable Safari App Extension
# Xcode project under ./xcode. Requires the FULL Xcode (not just Command Line
# Tools) — install it from the Mac App Store, then run `sudo xcodebuild -license`
# once before using this.
set -euo pipefail

cd "$(dirname "$0")"

# Use full Xcode even if `xcode-select` still points at the standalone Command
# Line Tools (avoids needing `sudo xcode-select -s`).
if ! xcrun --find safari-web-extension-converter >/dev/null 2>&1 \
   && [ -x "/Applications/Xcode.app/Contents/Developer/usr/bin/safari-web-extension-converter" ]; then
  export DEVELOPER_DIR="/Applications/Xcode.app/Contents/Developer"
fi

if ! xcrun --find safari-web-extension-converter >/dev/null 2>&1; then
  echo "error: safari-web-extension-converter not found."
  echo "Install the full Xcode from the Mac App Store, then either re-run this"
  echo "script or make Xcode the active toolchain with:"
  echo "  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
  exit 1
fi

# Note: the converter derives the APP bundle id from the app name
# ("Markdown Clipper" -> com.lwizinski.Markdown-Clipper) and the EXTENSION id
# from --bundle-identifier (+ ".Extension"). Xcode requires the extension id to
# be prefixed by the app id, so the bundle id below is chosen to match the
# name-derived app id. If you rename the app, keep these consistent.
xcrun safari-web-extension-converter ./extension \
  --app-name "Markdown Clipper" \
  --bundle-identifier "com.lwizinski.Markdown-Clipper" \
  --project-location ./xcode \
  --macos-only \
  --no-open \
  --no-prompt \
  --force

echo
echo "Done. Open ./xcode/Markdown Clipper/Markdown Clipper.xcodeproj in Xcode,"
echo "press Run (Cmd-R), then enable the extension in Safari (see README)."
