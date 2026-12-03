#!/usr/bin/env python3
"""
macOS live status collector for xaiojie's GitHub Profile Card.
Zero external dependencies (Python 3 stdlib + built-in macOS tools).

Detects:
  1. Custom pinned status (~/.xaiojie-live-status.json) via --set / --clear
  2. Currently playing music (Apple Music / Spotify — only queried if already running)
  3. Active frontmost coding/maker app + recently active git repo in workspace

Usage:
  export STATUS_WORKER_URL="https://xaiojie-live-status.<you>.workers.dev"
  export STATUS_PUSH_TOKEN="your-secret-token"
  python3 collector.py --once --dry-run
  python3 collector.py --set "正在调试 PapaBot A5 步态"
  python3 collector.py --clear
"""

import argparse
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

CUSTOM_STATE_FILE = Path.home() / ".xaiojie-live-status.json"
DEFAULT_WORKSPACE = os.environ.get("STATUS_WORKSPACE", "/Volumes/OS/Work/个人开发")

DEV_APPS = {
    "Cursor": "Cursor · Coding",
    "Visual Studio Code": "VS Code · Coding",
    "Code": "VS Code · Coding",
    "Xcode": "Xcode · Swift / iOS",
    "Antigravity": "Antigravity · AI Dev",
    "Terminal": "Terminal · Shell",
    "iTerm2": "iTerm2 · Shell",
    "Warp": "Warp · Shell",
    "Ghostty": "Ghostty · Shell",
    "Blender": "Blender · 3D Modeling",
    "KiCad": "KiCad · PCB Design",
    "kicad": "KiCad · PCB Design",
    "CLion": "CLion · C++",
    "IntelliJ IDEA": "IntelliJ · Java",
    "PyCharm": "PyCharm · Python",
    "Unity": "Unity · Game Dev",
    "Figma": "Figma · Design",
}


def run_cmd(args, timeout=3):
    try:
        res = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
        return res.returncode, res.stdout.strip()
    except Exception:
        return 1, ""


def is_app_running(process_name):
    code, _ = run_cmd(["pgrep", "-x", process_name], timeout=2)
    return code == 0


def detect_apple_music():
    if not is_app_running("Music"):
        return None
    script = (
        'tell application "Music"\n'
        '  if player state is playing then\n'
        '    set t to name of current track\n'
        '    set a to artist of current track\n'
        '    set p to player position\n'
        '    set d to duration of current track\n'
        '    return t & "|||" & a & "|||" & (round p) & "|||" & (round d)\n'
        '  end if\n'
        'end tell'
    )
    code, out = run_cmd(["osascript", "-e", script], timeout=3)
    if code == 0 and "|||" in out:
        parts = out.split("|||")
        if len(parts) == 4 and parts[0]:
            return {
                "mode": "music",
                "app": "Apple Music",
                "title": parts[0].strip(),
                "subtitle": parts[1].strip() or "Apple Music",
                "progress": float(parts[2] or 0),
                "duration": float(parts[3] or 0),
                "playing": True,
            }
    return None


def detect_spotify():
    if not is_app_running("Spotify"):
        return None
    script = (
        'tell application "Spotify"\n'
        '  if player state is playing then\n'
        '    set t to name of current track\n'
        '    set a to artist of current track\n'
        '    set p to player position\n'
        '    set d to (duration of current track) / 1000\n'
        '    return t & "|||" & a & "|||" & (round p) & "|||" & (round d)\n'
        '  end if\n'
        'end tell'
    )
    code, out = run_cmd(["osascript", "-e", script], timeout=3)
    if code == 0 and "|||" in out:
        parts = out.split("|||")
        if len(parts) == 4 and parts[0]:
            return {
                "mode": "music",
                "app": "Spotify",
                "title": parts[0].strip(),
                "subtitle": parts[1].strip() or "Spotify",
                "progress": float(parts[2] or 0),
                "duration": float(parts[3] or 0),
                "playing": True,
            }
    return None


def get_frontmost_app():
    code, front_asn = run_cmd(["lsappinfo", "front"], timeout=2)
    if code != 0 or not front_asn:
        return ""
    code, info = run_cmd(["lsappinfo", "info", "-only", "name", front_asn], timeout=2)
    if code != 0 or "=" not in info:
        return ""
    return info.split("=", 1)[1].strip().strip('"')


def get_mac_idle_seconds():
    code, out = run_cmd(["ioreg", "-c", "IOHIDSystem"], timeout=2)
    if code != 0:
        return 0
    for line in out.splitlines():
        if "HIDIdleTime" in line:
            parts = line.split("=")
            if len(parts) == 2:
                try:
                    return int(parts[1].strip()) / 1_000_000_000
                except ValueError:
                    return 0
    return 0


def find_recent_repo(workspace_dir):
    root = Path(workspace_dir)
    if not root.is_dir():
        return None
    newest_name = None
    newest_mtime = 0
    try:
        for entry in root.iterdir():
            if not entry.is_dir() or entry.name.startswith("."):
                continue
            git_dir = entry / ".git"
            if not git_dir.exists():
                continue
            # Check .git/index or .git/HEAD mtime as a lightweight activity signal
            candidates = [git_dir / "index", git_dir / "HEAD", entry]
            mtime = max((p.stat().st_mtime for p in candidates if p.exists()), default=0)
            if mtime > newest_mtime:
                newest_mtime = mtime
                newest_name = entry.name
    except OSError:
        return None
    return newest_name


def load_custom_status():
    if not CUSTOM_STATE_FILE.exists():
        return None
    try:
        data = json.loads(CUSTOM_STATE_FILE.read_text(encoding="utf-8"))
        if data.get("title"):
            return {
                "mode": "custom",
                "app": data.get("app", "macOS"),
                "title": data["title"],
                "subtitle": data.get("subtitle", "Live note from Mac · Shanghai"),
                "playing": True,
            }
    except Exception:
        return None
    return None


def collect_state(workspace_dir):
    # 1. Manual custom status has highest priority
    custom = load_custom_status()
    if custom:
        return custom

    # 2. Currently playing music (Music / Spotify)
    music = detect_apple_music() or detect_spotify()
    if music:
        return music

    # 3. Check macOS idle time (> 10 minutes idle => standby)
    idle_sec = get_mac_idle_seconds()
    recent_repo = find_recent_repo(workspace_dir) or "lengchuang-ai"
    if idle_sec > 600:
        return {
            "mode": "idle",
            "app": "macOS",
            "title": recent_repo,
            "subtitle": "Away from keyboard · Shanghai",
            "playing": False,
        }

    # 4. Active coding / creative app on Mac
    app_name = get_frontmost_app()
    if app_name in DEV_APPS:
        return {
            "mode": "coding",
            "app": app_name,
            "title": recent_repo,
            "subtitle": f"{DEV_APPS[app_name]} · macOS",
            "playing": True,
        }

    return {
        "mode": "coding",
        "app": "macOS",
        "title": recent_repo,
        "subtitle": "Online on Mac · Building & tinkering",
        "playing": True,
    }


def push_state(worker_url, token, payload):
    endpoint = worker_url.rstrip("/") + "/push"
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=data,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}",
            "User-Agent": "xaiojie-mac-collector/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return resp.status, resp.read().decode("utf-8", errors="ignore")


def state_signature(payload):
    return json.dumps(
        {
            "mode": payload.get("mode"),
            "app": payload.get("app"),
            "title": payload.get("title"),
            "subtitle": payload.get("subtitle"),
            "playing": payload.get("playing"),
        },
        sort_keys=True,
        ensure_ascii=False,
    )


def main():
    parser = argparse.ArgumentParser(description="Push live macOS status to Cloudflare Worker")
    parser.add_argument("--once", action="store_true", help="Collect and push once, then exit")
    parser.add_argument("--dry-run", action="store_true", help="Print payload without pushing")
    parser.add_argument("--interval", type=int, default=30, help="Local poll interval in seconds (default: 30)")
    parser.add_argument("--heartbeat", type=int, default=240, help="Max seconds between KV pushes (default: 240)")
    parser.add_argument("--workspace", default=DEFAULT_WORKSPACE, help="Workspace dir for recent repo detection")
    parser.add_argument("--set", dest="set_title", help="Pin a custom live status title")
    parser.add_argument("--subtitle", default="Live note from Mac · Shanghai", help="Subtitle for --set")
    parser.add_argument("--clear", action="store_true", help="Clear pinned custom status")
    args = parser.parse_args()

    if args.clear:
        if CUSTOM_STATE_FILE.exists():
            CUSTOM_STATE_FILE.unlink()
        print("Cleared custom status.")
        if not args.once:
            return

    if args.set_title:
        CUSTOM_STATE_FILE.write_text(
            json.dumps({"title": args.set_title, "subtitle": args.subtitle}, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        print(f"Pinned custom status: {args.set_title}")
        if not args.once:
            return

    worker_url = os.environ.get("STATUS_WORKER_URL", "").strip()
    token = os.environ.get("STATUS_PUSH_TOKEN", "").strip()

    last_sig = None
    last_push_ts = 0.0

    while True:
        payload = collect_state(args.workspace)
        sig = state_signature(payload)
        now = time.time()

        if args.dry_run:
            print(json.dumps(payload, ensure_ascii=False, indent=2))
        elif not worker_url or not token:
            print("Error: set STATUS_WORKER_URL and STATUS_PUSH_TOKEN first.", file=sys.stderr)
            sys.exit(1)
        elif sig != last_sig or (now - last_push_ts) >= args.heartbeat:
            try:
                status, body = push_state(worker_url, token, payload)
                print(f"[{time.strftime('%H:%M:%S')}] pushed ({status}): {payload['mode']} | {payload['title']}", flush=True)
                last_sig = sig
                last_push_ts = now
            except (urllib.error.URLError, TimeoutError) as e:
                print(f"[{time.strftime('%H:%M:%S')}] push failed: {e}", file=sys.stderr, flush=True)

        if args.once:
            break
        time.sleep(max(10, args.interval))


if __name__ == "__main__":
    main()
