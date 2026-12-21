#!/usr/bin/env bash
# Installs the Ally RGB plugin into Decky Loader on the handheld.
# Usage: install.sh [path/to/decky-ally-rgb.zip]
# Without an argument it downloads the zip of the latest GitHub release.
# Run it as your normal user; it uses sudo because the plugin folder belongs to root.

set -euo pipefail

readonly REPO="tpnx/decky-ally-rgb"
readonly PLUGINS="$HOME/homebrew/plugins"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

if [[ $# -ge 1 ]]; then
    zip="$1"
else
    zip="$tmp/decky-ally-rgb.zip"
    curl -fsSL "https://github.com/$REPO/releases/latest/download/decky-ally-rgb.zip" -o "$zip"
fi

[[ -d "$PLUGINS" ]] || { echo "$PLUGINS not found. Is Decky Loader installed?" >&2; exit 1; }

unzip -q "$zip" -d "$tmp/unpacked"
[[ -f "$tmp/unpacked/decky-ally-rgb/plugin.json" ]] || { echo "Unexpected zip layout." >&2; exit 1; }

sudo rm -rf "$PLUGINS/decky-ally-rgb"
sudo cp -r "$tmp/unpacked/decky-ally-rgb" "$PLUGINS/"
sudo chown -R root:root "$PLUGINS/decky-ally-rgb"
sudo systemctl restart plugin_loader
echo "Installed. Open the Quick Access menu and look for \"Ally RGB\"."
