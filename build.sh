#!/bin/bash
# Wrap the web extension in ./extension into a buildable Safari App Extension
# Xcode project under ./xcode. Requires the FULL Xcode (not just Command Line
# Tools) — install it from the Mac App Store, then run `sudo xcodebuild -license`
# once before using this.
set -euo pipefail

cd "$(dirname "$0")"

PROJECT="xcode/Markdown Clipper/Markdown Clipper.xcodeproj"

# Use full Xcode even if `xcode-select` still points at the standalone Command
# Line Tools (avoids needing `sudo xcode-select -s`).
if ! xcrun --find safari-web-extension-converter >/dev/null 2>&1 \
   && [ -x "/Applications/Xcode.app/Contents/Developer/usr/bin/safari-web-extension-converter" ]; then
  export DEVELOPER_DIR="/Applications/Xcode.app/Contents/Developer"
fi

if ! xcrun --find safari-web-extension-converter >/dev/null 2>&1; then
  echo "error: safari-web-extension-converter not found." >&2
  echo "Install the full Xcode from the Mac App Store, then either re-run this" >&2
  echo "script or make Xcode the active toolchain with:" >&2
  echo "  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer" >&2
  exit 1
fi

# Finish Xcode's first-launch setup (installs the system plugins Xcode needs).
# Without it, Xcode fails with "A required plugin failed to load".
run_first_launch() {
  echo "Xcode needs to finish its first-launch setup. Running: xcodebuild -runFirstLaunch" >&2
  if ! xcrun xcodebuild -runFirstLaunch; then
    echo "error: xcodebuild -runFirstLaunch failed. Try it with admin rights:" >&2
    echo "  sudo xcodebuild -runFirstLaunch" >&2
    exit 1
  fi
}

# Preflight: -checkFirstLaunchStatus exits non-zero when setup is still needed.
if ! xcrun xcodebuild -checkFirstLaunchStatus >/dev/null 2>&1; then
  run_first_launch
fi

# Note: the converter derives the APP bundle id from the app name
# ("Markdown Clipper" -> com.lwizinski.Markdown-Clipper) and the EXTENSION id
# from --bundle-identifier (+ ".Extension"). Xcode requires the extension id to
# be prefixed by the app id, so the bundle id below is chosen to match the
# name-derived app id. If you rename the app, keep these consistent.
convert() {
  xcrun safari-web-extension-converter "./extension" \
    --app-name "Markdown Clipper" \
    --bundle-identifier "com.lwizinski.Markdown-Clipper" \
    --project-location "./xcode" \
    --macos-only \
    --no-open \
    --no-prompt \
    --force
}

# If the preflight missed it and the converter still hits the plugin error,
# run first-launch setup and retry once.
LOG="$(mktemp)"
trap 'rm -f "$LOG"' EXIT
if ! convert >"$LOG" 2>&1; then
  if grep -qiE 'plugin failed to load|runFirstLaunch' "$LOG"; then
    cat "$LOG" >&2
    run_first_launch
    convert
  else
    cat "$LOG" >&2
    exit 1
  fi
else
  cat "$LOG"
fi

echo
echo "Done. Open the project in Xcode with:"
echo "  open \"$PWD/$PROJECT\""
echo "then press Run (Cmd-R) and enable the extension in Safari (see README)."
