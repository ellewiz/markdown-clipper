#!/bin/bash
# Build a SIGNED Release of the extension and install it to /Applications, where
# it persists across Xcode cleans, DerivedData purges, and Safari restarts.
#
# Why this exists: Xcode's Run (Cmd-R) builds into a throwaway DerivedData cache.
# When that cache is cleaned, the app — and the Safari extension embedded inside
# it — disappears from Safari. Installing to /Applications gives it a stable home.
#
# Signing: uses whatever Team and signing style are configured in the Xcode
# project (set it once in Xcode > target > Signing & Capabilities; a free personal
# Apple ID team is fine). A signed build does NOT need Safari's "Allow Unsigned
# Extensions" toggle and stays enabled across restarts.
#
# Prerequisite: run ./build.sh once first to generate the ./xcode project.
set -euo pipefail

cd "$(dirname "$0")"

PROJECT="xcode/Markdown Clipper/Markdown Clipper.xcodeproj"
SCHEME="Markdown Clipper"
APP_NAME="Markdown Clipper.app"

if [ ! -d "$PROJECT" ]; then
  echo "error: '$PROJECT' not found. Run ./build.sh first to generate it."
  exit 1
fi

# Use full Xcode even if `xcode-select` still points at the Command Line Tools.
if ! xcrun --find xcodebuild >/dev/null 2>&1 \
   && [ -d "/Applications/Xcode.app/Contents/Developer" ]; then
  export DEVELOPER_DIR="/Applications/Xcode.app/Contents/Developer"
fi

BUILD_DIR="$(mktemp -d)"
trap 'rm -rf "$BUILD_DIR"' EXIT

echo "Building signed Release (this can take a minute)..."
xcrun xcodebuild -project "$PROJECT" -scheme "$SCHEME" -configuration Release \
  -destination 'platform=macOS' \
  -derivedDataPath "$BUILD_DIR" \
  -allowProvisioningUpdates \
  build >/dev/null

SRC="$BUILD_DIR/Build/Products/Release/$APP_NAME"
if [ ! -d "$SRC" ]; then
  echo "error: build did not produce '$SRC'."
  echo "Open the project in Xcode and check Signing & Capabilities (a Team must be set)."
  exit 1
fi

# Install to /Applications, falling back to ~/Applications if it isn't writable.
DEST_DIR="/Applications"
if [ ! -w "$DEST_DIR" ]; then
  DEST_DIR="$HOME/Applications"
  mkdir -p "$DEST_DIR"
fi
DEST="$DEST_DIR/$APP_NAME"

# Replace any existing copy (quit it first so the bundle isn't in use).
osascript -e 'tell application "Markdown Clipper" to quit' >/dev/null 2>&1 || true
rm -rf "$DEST"
cp -R "$SRC" "$DEST_DIR/"

# Launch once so the system registers the embedded Safari extension.
open "$DEST"

echo
echo "Installed: $DEST"
echo "Verify:    pluginkit -m -i com.lwizinski.Markdown-Clipper.Extension"
echo
echo "Final step: Safari > Settings > Extensions > tick 'Markdown Clipper'."
echo "It's signed, so it persists across restarts (no 'Allow Unsigned Extensions')."
