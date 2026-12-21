"""Ally RGB: joystick ring colour and brightness for the ROG (Xbox) Ally.

The loader runs this backend as root (flag `_root`), so it can talk to the raw HID device
0b05:1b4c. The command sequence follows the open-source Handheld Daemon 4.1.12 (src/hhd/device/rog_ally/hid.py):
feature report id 0x5A, 64 bytes. The settings are saved and applied again at load time
and after every resume from suspend.
"""
import asyncio
import colorsys
import fcntl
import glob
import json
import os
import time

import decky

REPORT_ID = 0x5A
HANDSHAKE = bytes([REPORT_ID]) + b"ASUS Tech.Inc."
DEFAULTS = {"enabled": True, "hue": 270, "sat": 100, "bright": 100, "presets": []}
MAX_PRESETS = 12


def buf(data):
    data = bytes(data)
    return data + bytes(64 - len(data))


def hid_ioctl(nr, size):
    # _IOC(_IOC_READ | _IOC_WRITE, 'H', nr, size)
    return (3 << 30) | (size << 16) | (0x48 << 8) | nr


def send_feature(fd, report):
    fcntl.ioctl(fd, hid_ioctl(0x06, len(report)), bytearray(report))


def get_feature(fd, size=64):
    b = bytearray(size)
    b[0] = REPORT_ID
    fcntl.ioctl(fd, hid_ioctl(0x07, size), b)
    return bytes(b)


def find_device():
    """Return an fd of the hidraw node of 0b05:1b4c that answers the ASUS handshake."""
    for path in sorted(glob.glob("/dev/hidraw*")):
        uevent = "/sys/class/hidraw/%s/device/uevent" % os.path.basename(path)
        try:
            if "00001B4C" not in open(uevent).read().upper():
                continue
            fd = os.open(path, os.O_RDWR)
        except OSError:
            continue
        try:
            send_feature(fd, buf(HANDSHAKE))
            if get_feature(fd)[: len(HANDSHAKE)] == HANDSHAKE:
                return fd
        except OSError:
            pass
        os.close(fd)
    return None


def write_rgb(r, g, b, level):
    fd = find_device()
    if fd is None:
        raise RuntimeError("Ally HID device not found")
    try:
        cmds = [
            buf(HANDSHAKE),
            buf([REPORT_ID, 0xBA, 0xC5, 0xC4, level]),
            # zone 0x00 = all four zones, mode 0x00 = solid
            buf([REPORT_ID, 0xB3, 0x00, 0x00, r, g, b, 0, 0, 0, 0, 0, 0]),
            buf([REPORT_ID, 0xB5]),
            buf([REPORT_ID, 0xB4]),
        ]
        for c in cmds:
            send_feature(fd, c)
    finally:
        os.close(fd)


def hue_to_rgb(hue, sat):
    r, g, b = colorsys.hsv_to_rgb((hue % 360) / 360.0, max(0, min(100, sat)) / 100.0, 1.0)
    return round(r * 255), round(g * 255), round(b * 255)


def suspend_time():
    """Seconds spent in suspend so far; it grows after every resume."""
    return time.clock_gettime(time.CLOCK_BOOTTIME) - time.clock_gettime(time.CLOCK_MONOTONIC)


class Plugin:
    def _settings_path(self):
        return os.path.join(decky.DECKY_PLUGIN_SETTINGS_DIR, "settings.json")

    def _load(self):
        try:
            with open(self._settings_path()) as f:
                state = {**DEFAULTS, **json.load(f)}
        except (OSError, ValueError):
            state = dict(DEFAULTS)
        state["presets"] = list(state.get("presets") or [])
        return state

    def _save(self):
        os.makedirs(decky.DECKY_PLUGIN_SETTINGS_DIR, exist_ok=True)
        with open(self._settings_path(), "w") as f:
            json.dump(self.state, f)

    def _apply(self):
        s = self.state
        if s["enabled"]:
            r, g, b = hue_to_rgb(s["hue"], s["sat"])
            # The hardware only has three fixed levels, so dim by scaling the colour.
            # Gamma 2 makes the slider feel even: LED power is linear, the eye is not.
            scale = (max(5, min(100, int(s["bright"]))) / 100.0) ** 2
            r, g, b = (round(c * scale) for c in (r, g, b))
            level = 3
        else:
            r = g = b = 0
            level = 0
        write_rgb(r, g, b, level)

    async def _apply_async(self):
        async with self.lock:
            await asyncio.get_event_loop().run_in_executor(None, self._apply)

    async def get_state(self):
        return self.state

    async def set_enabled(self, enabled: bool):
        self.state["enabled"] = bool(enabled)
        return await self._commit()

    async def set_colour(self, hue: int, sat: int, bright: int):
        """Make this colour the active one (the UI calls it only after the user confirms)."""
        self.state.update({"enabled": True, "hue": int(hue), "sat": int(sat), "bright": int(bright)})
        return await self._commit()

    async def save_preset(self, hue: int, sat: int, bright: int):
        preset = {"hue": int(hue), "sat": int(sat), "bright": int(bright)}
        presets = self.state["presets"]
        if preset not in presets and len(presets) < MAX_PRESETS:
            presets.append(preset)
            self._save()
        return self.state["presets"]

    async def delete_preset(self, index: int):
        presets = self.state["presets"]
        if 0 <= index < len(presets):
            del presets[index]
            self._save()
        return presets

    async def _commit(self):
        self._save()
        try:
            await self._apply_async()
        except Exception as e:  # noqa: BLE001
            decky.logger.error("Could not set RGB: %s", e)
            return False
        return True

    async def _watch_resume(self):
        last = suspend_time()
        while True:
            await asyncio.sleep(3)
            now = suspend_time()
            if now - last > 1:
                last = now
                # The HID device needs a moment after resume.
                await asyncio.sleep(5)
                try:
                    await self._apply_async()
                    decky.logger.info("RGB applied again after resume")
                except Exception as e:  # noqa: BLE001
                    decky.logger.error("RGB after resume failed: %s", e)

    async def _main(self):
        self.lock = asyncio.Lock()
        self.state = self._load()
        for attempt in range(6):
            try:
                await self._apply_async()
                decky.logger.info("RGB applied: %s", self.state)
                break
            except Exception as e:  # noqa: BLE001
                decky.logger.warning("RGB not ready (attempt %d): %s", attempt + 1, e)
                await asyncio.sleep(5)
        self.watch_task = asyncio.get_event_loop().create_task(self._watch_resume())

    async def _unload(self):
        task = getattr(self, "watch_task", None)
        if task:
            task.cancel()
