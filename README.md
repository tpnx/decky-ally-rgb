# decky-ally-rgb

![decky-ally-rgb](https://raw.githubusercontent.com/tpnx/decky-ally-rgb/main/docs/banner.jpg)

**[Download the latest release](https://github.com/tpnx/decky-ally-rgb/releases/latest)** · [More projects by tpnx](https://github.com/tpnx)

Joystick ring colour and brightness for the **ASUS ROG Xbox Ally**, as a [Decky Loader](https://decky.xyz/) plugin.

Pick a colour, check it in the preview, apply it to both rings and save the colours you like. The colour comes back after every boot and every resume from suspend. The plugin talks to the controller directly and works next to InputPlumber, the default input layer on Bazzite.

## Features

| Control | What it does |
|---|---|
| **Rings on** | Switches both rings on or off at once |
| **Colour**, **Saturation** | Pick the colour of both rings (the preview above the sliders shows it) |
| **Brightness** | 5–100 %, in steps of 5 |
| **Apply to rings** | Sets the colour. The rings stay as they are while you move the sliders |
| **Undo** | Puts the sliders back to the colour that is applied right now |
| **Save this colour** | Keeps up to 12 colours. Tap a saved colour to load it, then apply it |

The plugin appears as **Ally RGB** in the Quick Access menu.

## Requirements

- [Decky Loader](https://decky.xyz/) (tested with 4.0.0)
- A ROG Xbox Ally X (RC73XA) with [Bazzite](https://bazzite.gg/) and InputPlumber. Other ROG Ally models use the same controller (`0b05:1b4c`) and may work, but are untested.

## Installation

Install Decky Loader first, as its own instructions describe.

### With the install script

Run this on the handheld (it asks for the sudo password):

```bash
curl -fsSL https://raw.githubusercontent.com/tpnx/decky-ally-rgb/main/scripts/install.sh | bash
```

The script downloads `decky-ally-rgb.zip` from the [latest release](https://github.com/tpnx/decky-ally-rgb/releases/latest), copies it to `~/homebrew/plugins/decky-ally-rgb` and restarts `plugin_loader`. To install a zip you already have, run `bash scripts/install.sh path/to/decky-ally-rgb.zip`.

### Manual

1. Download `decky-ally-rgb.zip` from the [latest release](https://github.com/tpnx/decky-ally-rgb/releases/latest).
2. Unzip it into `~/homebrew/plugins/` (as root) and run `sudo systemctl restart plugin_loader`.

To uninstall, delete `~/homebrew/plugins/decky-ally-rgb` and restart `plugin_loader`. The settings are in `~/homebrew/settings/decky-ally-rgb/`.

## How it works

The backend runs as root (the `_root` flag in `plugin.json`), because the controller's `/dev/hidraw*` node is not open to normal users.

- **Why not the kernel LED or `asusctl`:** on the Xbox Ally X, `asusctl` and ROG Control Center do not see the ring LEDs, and `/sys/class/leds/ally:rgb:joystick_rings` can only switch the rings on or off (always blue).
- **Colour:** the backend finds the hidraw node of `0b05:1b4c` by sending the ASUS handshake and writes 64-byte feature reports with id `0x5A`: brightness (`0xBA`), colour for all four zones (`0xB3`, zone `0x00`, mode solid), then set (`0xB5`) and apply (`0xB4`). The command sequence follows the open-source [Handheld Daemon](https://github.com/hhd-dev/hhd) (`rog_ally/hid.py`, version 4.1.12), which documents the protocol.
- **Brightness:** the hardware has only three fixed levels, so the plugin always uses the highest and dims by scaling the colour with a gamma of 2.
- **Resume:** the backend watches the difference between the boot clock and the monotonic clock. It grows during suspend, so the plugin notices a resume and applies the colour again after 5 s.

## Building from source

You need Node.js 22 and [pnpm](https://pnpm.io/) 10 or newer.

```bash
pnpm install --frozen-lockfile
pnpm build          # writes dist/index.js
```

Package it like the release workflow does:

```bash
mkdir -p out/decky-ally-rgb/dist
cp plugin.json package.json main.py LICENSE README.md out/decky-ally-rgb/
cp dist/index.js out/decky-ally-rgb/dist/
(cd out && zip -r ../decky-ally-rgb.zip decky-ally-rgb)
```

`scripts/build-banner.sh` renders `docs/banner.jpg` and `docs/social-preview.jpg` from `docs/banner.html` (macOS, Chrome).

## Known limitations

- Both rings always get the same colour. Per-ring colours and effects (breathing, rainbow) are not offered.
- The backend runs as root and can write to the controller, so only install plugins you trust.
- If the controller is not found at start, the plugin retries a few times and logs a warning (`journalctl -u plugin_loader`).

## AI disclosure

This plugin was made by tpnx with the help of AI: [Claude Code](https://claude.com/claude-code) by Anthropic.

- **AI-generated:** the Python backend, the React interface, the workflows, the install script and this README, written by Claude based on tpnx's design and requests.
- **Done by a human:** the feature design, the decisions, and all testing on the handheld, by tpnx.
- **Images:** the banner at the top of this README was created with Claude Code: drawn rings and text.
- **Not included:** the plugin contains no AI-generated images, audio or models.

Commits made with AI help name Claude as co-author.

## License

[BSD 3-Clause](LICENSE): you may use, change and share this plugin as long as the copyright notices are kept. The project layout is based on the [Decky plugin template](https://github.com/SteamDeckHomebrew/decky-plugin-template), which is under the same license.
