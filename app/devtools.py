"""Build / version introspection for the admin panel and the dev supervisor.

Stdlib only, same rule as the rest of the backend. Nothing here is on the
critical path of a normal request: `app/server.py` exposes it through
`GET /api/admin/build` (admin only) so the panel can show

  * which git commit is checked out, and when it was committed,
  * whether the running process is older than the code on disk (i.e. it needs
    a restart -- the dev supervisor does that automatically),
  * whether `app/web/dist` is older than `app/web/src` (i.e. it needs a build).

`scripts/dev.py` is the supervisor: it restarts the server when a `.py` file
changes and rebuilds the frontend when a source file changes. Both sides talk
through `dev_state.json` (repo root, gitignored) and
`app/web/dist/.build-stamp.json`.
"""
from __future__ import annotations

import json
import os
import subprocess
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "app"
WEB = APP / "web"
DIST = WEB / "dist"
SRC = WEB / "src"
STAMP = DIST / ".build-stamp.json"
DEV_STATE = ROOT / "dev_state.json"

# files at app/web/ that also count as "frontend source" when deciding staleness
WEB_ROOT_FILES = ("index.html", "package.json", "vite.config.ts", "tsconfig.json", "tsconfig.node.json")

GIT_TTL = 4.0
GIT_TIMEOUT = 8
_BUILD_LOCK = threading.Lock()
_BUILD = {"running": False, "started": 0.0, "last": None}
_GIT = {"at": 0.0, "value": None}


# --------------------------------------------------------------------------- helpers
def _run(cmd, cwd=None, timeout=GIT_TIMEOUT, shell=False):
    try:
        p = subprocess.run(cmd, cwd=str(cwd or ROOT), capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=timeout, shell=shell)
        return p.returncode, (p.stdout or "").strip(), (p.stderr or "").strip()
    except Exception as exc:  # missing binary, timeout, permission...
        return -1, "", str(exc)


def _read_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def _mtime(path: Path) -> float:
    try:
        return path.stat().st_mtime
    except OSError:
        return 0.0


def _newest(root: Path, skip=("__pycache__", "node_modules", "dist", ".git")) -> float:
    """Newest mtime under `root`, skipping generated / vendor directories."""
    if not root.exists():
        return 0.0
    newest = 0.0
    for p in root.rglob("*"):
        if p.is_dir():
            continue
        if any(part in skip for part in p.parts):
            continue
        m = _mtime(p)
        if m > newest:
            newest = m
    return newest


# --------------------------------------------------------------------------- git
def git_info(force=False) -> dict:
    """`git log -1` + branch + dirty count, cached for a few seconds."""
    now = time.time()
    if not force and _GIT["value"] is not None and now - _GIT["at"] < GIT_TTL:
        return _GIT["value"]

    info = {
        "available": False, "head": "", "head_short": "", "subject": "", "author": "",
        "time": "", "time_ts": None, "branch": "", "dirty": 0, "untracked": 0, "error": "",
    }
    fmt = "%H%x1f%h%x1f%cI%x1f%ct%x1f%s%x1f%an"
    code, out, err = _run(["git", "log", "-1", f"--format={fmt}"])
    if code != 0 or not out:
        info["error"] = err or "git log failed"
        _GIT.update(at=now, value=info)
        return info

    parts = out.split("\x1f")
    if len(parts) >= 6:
        info.update(
            available=True,
            head=parts[0],
            head_short=parts[1],
            time=parts[2],
            time_ts=int(parts[3]) if parts[3].isdigit() else None,
            subject=parts[4],
            author=parts[5],
        )
    code, out, _ = _run(["git", "rev-parse", "--abbrev-ref", "HEAD"])
    if code == 0:
        info["branch"] = out
    code, out, _ = _run(["git", "status", "--porcelain"], timeout=20)
    if code == 0 and out:
        lines = [ln for ln in out.splitlines() if ln.strip()]
        info["untracked"] = sum(1 for ln in lines if ln.startswith("??"))
        info["dirty"] = len(lines) - info["untracked"]
    _GIT.update(at=now, value=info)
    return info


# --------------------------------------------------------------------------- web build
def web_info() -> dict:
    dist_at = _mtime(DIST / "index.html")
    src_at = _newest(SRC)
    for name in WEB_ROOT_FILES:
        src_at = max(src_at, _mtime(WEB / name))
    stamp = _read_json(STAMP) or {}
    building = bool(_BUILD["running"])
    return {
        "dist_at": dist_at,
        "dist_at_text": time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(dist_at)) if dist_at else "",
        "src_at": src_at,
        "src_at_text": time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(src_at)) if src_at else "",
        # newer sources than dist => the served bundle is out of date
        "stale": bool(src_at and dist_at and src_at > dist_at + 1),
        "building": building,
        "build_started_s": round(time.time() - _BUILD["started"], 1) if building else None,
        "last": stamp or (_BUILD["last"] or None),
    }


def start_rebuild() -> dict:
    """Kick off `npm run build` in a background thread; returns immediately."""
    with _BUILD_LOCK:
        if _BUILD["running"]:
            return {"ok": False, "building": True, "error": "build already running"}
        _BUILD["running"] = True
        _BUILD["started"] = time.time()
    threading.Thread(target=_build_worker, name="web-build", daemon=True).start()
    return {"ok": True, "building": True}


def _build_worker():
    t0 = time.time()
    # bare "npm" through cmd.exe: see the comment in scripts/dev.py about %~dp0
    if os.name == "nt":
        cmd = [os.environ.get("COMSPEC", "cmd.exe"), "/c", "npm", "run", "build"]
    else:
        cmd = ["npm", "run", "build"]
    code, out, err = _run(cmd, cwd=WEB, timeout=900)
    ms = int((time.time() - t0) * 1000)
    tail = "\n".join(((out or "") + ("\n" + err if err else "")).strip().splitlines()[-30:])
    rec = {
        "at": time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(t0)),
        "at_ts": t0,
        "ok": code == 0,
        "ms": ms,
        "tail": tail,
        "by": "admin-panel",
    }
    try:
        DIST.mkdir(parents=True, exist_ok=True)
        STAMP.write_text(json.dumps(rec, ensure_ascii=False, indent=2), encoding="utf-8")
    except OSError:
        pass
    _BUILD["running"] = False
    _BUILD["last"] = rec


# --------------------------------------------------------------------------- dev supervisor
def dev_state() -> dict:
    """What `scripts/dev.py` last wrote (empty when running the server directly)."""
    raw = _read_json(DEV_STATE) or {}
    pid = raw.get("supervisor_pid")
    # NOTE: never probe liveness with os.kill(pid, 0) on Windows -- CPython maps
    # signal 0 to TerminateProcess and would actually kill the supervisor.
    # The supervisor rewrites this file every couple of seconds, so freshness is
    # the cheap and safe liveness signal.
    updated = raw.get("updated_ts") or 0
    alive = bool(pid) and (time.time() - float(updated) < 12)
    return {
        "supervisor": bool(raw),
        "supervisor_pid": pid,
        "reload": bool(raw.get("reload")),
        "auto_build": bool(raw.get("auto_build")),
        "server_pid": raw.get("server_pid"),
        "server_started_at": raw.get("server_started_at"),
        "restarts": raw.get("restarts", 0),
        "builds": raw.get("builds", 0),
        "last_event": raw.get("last_event", ""),
        "updated_at": raw.get("updated_at", ""),
        "alive": alive,
    }


# --------------------------------------------------------------------------- aggregate
def build_info(started_at: float, source_mtime: float) -> dict:
    now = time.time()
    uptime = max(0.0, now - started_at) if started_at else 0.0
    # server.py (or an imported module) changed after this process started
    code_stale = bool(source_mtime and source_mtime > (started_at or 0) + 1)
    return {
        "now": time.strftime("%Y-%m-%d %H:%M:%S"),
        "git": git_info(),
        "server": {
            "pid": os.getpid(),
            "started_at": time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(started_at)) if started_at else "",
            "started_ts": started_at,
            "uptime_s": round(uptime, 1),
            "python": sys_version(),
            "port": os.environ.get("MOCKTEST_PORT", "8020"),
            "source_at": time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(source_mtime)) if source_mtime else "",
            "code_stale": code_stale,
        },
        "web": web_info(),
        "dev": dev_state(),
    }


def sys_version() -> str:
    import platform
    return f"{platform.python_version()} ({platform.system()})"
