#!/usr/bin/env bash
# Renders docs/banner.jpg (README, 1280x720) and docs/social-preview.jpg (1280x640) from
# docs/banner.html with headless Chrome. macOS: uses Chrome and sips. Set CHROME for another path.

set -euo pipefail

CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
cd "$(dirname "${BASH_SOURCE[0]}")/../docs"
src="file://$PWD/banner.html"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=1280,720 \
    --screenshot="$tmp/banner.png" "$src" >/dev/null 2>&1
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=1280,640 \
    --screenshot="$tmp/social.png" "$src?h=640" >/dev/null 2>&1

sips -s format jpeg -s formatOptions 90 "$tmp/banner.png" --out banner.jpg >/dev/null
sips -s format jpeg -s formatOptions 90 "$tmp/social.png" --out social-preview.jpg >/dev/null
ls -l banner.jpg social-preview.jpg
