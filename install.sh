#!/bin/bash
# Build a SIGNED Release of the extension and install it to /Applications, where
# it persists across Xcode cleans, DerivedData purges, and Safari restarts.
#
# It regenerates the Xcode project from ./extension first, so any files you ADD or
# remove under extension/ (not just edits) are included — then signs the build
# with your Apple Developer Team and drops the app in /Applications.
#
# Signing Team: remembered in .devteam (gitignored). On a fresh checkout, set it
# once — either:
#     MDC_TEAM=YOURTEAMID ./install.sh
# or open the project in Xcode, set the Team under Signing & Capabilities, then
# run ./install.sh (it reads the Team from the project). Find your Team ID in
# Xcode > Settings > Accounts. A free personal team works.
set -euo pipefail

cd "$(dirname "$0")"

PROJECT="xcode/Markdown Clipper/Markdown Clipper.xcodeproj"
PBX="$PROJECT/project.pbxproj"
SCHEME="Markdown Clipper"
APP_NAME="Markdown Clipper.app"
TEAM_FILE=".devteam"

# Use full Xcode even if `xcode-select` still points at the Command Line Tools.
if ! xcrun --find xcodebuild >/dev/null 2>&1 \
   && [ -d "/Applications/Xcode.app/Contents/Developer" ]; then
  export DEVELOPER_DIR="/Applications/Xcode.app/Contents/Developer"
fi

# Resolve the signing Team: env var > saved file > current project.
TEAM="${MDC_TEAM:-}"
[ -z "$TEAM" ] && [ -f "$TEAM_FILE" ] && TEAM="$(cat "$TEAM_FILE")"
[ -z "$TEAM" ] && [ -f "$PBX" ] && \
  TEAM="$(grep -m1 'DEVELOPMENT_TEAM = ' "$PBX" | sed -E 's/.*DEVELOPMENT_TEAM = "?([A-Z0-9]+)"?;.*/\1/')"
# A valid Apple Team ID is 10 alphanumerics; reject anything else.
if ! printf '%s' "$TEAM" | grep -qE '^[A-Z0-9]{10}$'; then
  echo "error: no valid signing Team found."
  echo "Set it once with:  MDC_TEAM=YOURTEAMID ./install.sh"
  echo "(Team ID is in Xcode > Settings > Accounts, or a prior Signing & Capabilities setup.)"
  exit 1
fi
printf '%s\n' "$TEAM" > "$TEAM_FILE"

# Regenerate the Xcode project so added/removed extension files are picked up.
echo "Regenerating Xcode project from ./extension ..."
./build.sh >/dev/null

BUILD_DIR="$(mktemp -d)"
trap 'rm -rf "$BUILD_DIR"' EXIT

echo "Building signed Release (Team $TEAM) ..."
xcrun xcodebuild -project "$PROJECT" -scheme "$SCHEME" -configuration Release \
  -destination 'platform=macOS' \
  -derivedDataPath "$BUILD_DIR" \
  DEVELOPMENT_TEAM="$TEAM" CODE_SIGN_STYLE=Automatic -allowProvisioningUpdates \
  build >/dev/null

SRC="$BUILD_DIR/Build/Products/Release/$APP_NAME"
if [ ! -d "$SRC" ]; then
  echo "error: build did not produce '$SRC'."
  exit 1
fi

# Install to /Applications, falling back to ~/Applications if it isn't writable.
DEST_DIR="/Applications"
if [ ! -w "$DEST_DIR" ]; then
  DEST_DIR="$HOME/Applications"
  mkdir -p "$DEST_DIR"
fi
DEST="$DEST_DIR/$APP_NAME"

osascript -e 'tell application "Markdown Clipper" to quit' >/dev/null 2>&1 || true
rm -rf "$DEST"
cp -R "$SRC" "$DEST_DIR/"

open "$DEST"

VER="$(plutil -extract CFBundleShortVersionString raw "$DEST/Contents/Info.plist" 2>/dev/null || echo '?')"
echo
echo "Installed: $DEST  (version $VER)"
echo "Final step: Safari > Settings > Extensions > tick 'Markdown Clipper'."
echo "It's signed, so it persists across restarts (no 'Allow Unsigned Extensions')."
