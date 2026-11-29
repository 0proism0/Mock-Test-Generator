"""Dev supervisor: hot-reload the backend, auto-build the frontend.

    python scripts/dev.py               # hot reload + auto build (default)
    python scripts/dev.py --no-build    # only restart the server on .py changes
    python scripts/dev.py --no-reload   # only rebuild the frontend
    python scripts/dev.py --port 8030   # override MOCKTEST_PORT

It runs `app/server.py` as a child process and watches:

  * `app/**/*.py`        -> stop + respawn the child (backend hot reload)
  * `app/web/src/**` and the web config files -> `npm run build` (debounced,
    single-flight) so the served `dist` matches the sources

Everything it learns is published to `dev_state.json` (repo root, gitignored)
so the admin panel can show "hot reload on, 3 restarts, last build 12 s ago".
Without this supervisor the server still runs fine -- the panel just shows
"manual mode" and the code/bundle staleness flags.
"""
from __future__ import annotations

import argparse
import json
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "app"
WEB = APP / "web"
DIST = WEB / "dist"
STATE = ROOT / "dev_state.json"
STAMP = DIST / ".build-stamp.json"

WEB_WATCH = [
    WEB / "src",
    WEB / "index.html",
    WEB / "package.json",
    WEB / "vite.config.ts",
    WEB / "tsconfig.json",
    WEB / "tsconfig.node.json",
]
SKIP_DIRS = {"__pycache__", "node_modules", "dist", ".git"}

POLL = 0.5
PY_DEBOUNCE = 0.4
WEB_DEBOUNCE = 1.5


# --------------------------------------------------------------------------- helpers
def _now_text() -> str:
    return time.strftime("%Y-%m-%d %H:%M:%S")


def snapshot(paths, suffix=None) -> dict:
    """path -> (mtime_ns, size) for everything under `paths`."""
    snap = {}
    for base in paths:
        if not base.exists():
            continue
        items = [base] if base.is_file() else base.rglob("*")
        for p in items:
            if p.is_dir() or any(part in SKIP_DIRS for part in p.parts):
                continue
            if suffix and p.suffix != suffix:
                continue
            try:
                st = p.stat()
            except OSError:
                continue
            snap[str(p)] = (st.st_mtime_ns, st.st_size)
    return snap


def changed(old: dict, new: dict) -> list[str]:
    out = [k for k, v in new.items() if old.get(k) != v]
    out += [k for k in old if k not in new]
    return out


def port_free(port: int, timeout: float = 6.0) -> bool:
    end = time.time() + timeout
    while time.time() < end:
        with socket.socket() as s:
            s.settimeout(0.3)
            if s.connect_ex(("127.0.0.1", port)) != 0:
                return True
        time.sleep(0.15)
    return False


def write_state(**fields):
    fields.setdefault("updated_at", _now_text())
    fields["updated_ts"] = time.time()
    try:
        STATE.write_text(json.dumps(fields, ensure_ascii=False, indent=2), encoding="utf-8")
    except OSError as exc:
        print(f"[dev] cannot write {STATE.name}: {exc}", flush=True)


def start_server(port: str) -> subprocess.Popen:
    env = dict(os.environ)
    env["PYTHONUNBUFFERED"] = "1"
    env["MOCKTEST_PORT"] = port
    return subprocess.Popen([sys.executable, str(APP / "server.py")], cwd=str(ROOT), env=env)


def stop_server(proc: subprocess.Popen | None):
    if proc is None or proc.poll() is not None:
        return
    proc.terminate()
    try:
        proc.wait(timeout=6)
    except subprocess.TimeoutExpired:
        proc.kill()
        try:
            proc.wait(timeout=6)
        except subprocess.TimeoutExpired:
            pass


def run_build(reason: str) -> dict:
    t0 = time.time()
    print(f"[dev] building frontend ({reason}) ...", flush=True)
    # NOTE: invoke through cmd.exe with the bare name "npm". Passing a quoted
    # "npm.cmd" makes cmd resolve the shim with an empty %~dp0, which then looks
    # for node_modules/npm under the *current* directory and dies with
    # "Cannot find module ...\app\web\node_modules\npm\bin\npm-cli.js".
    if os.name == "nt":
        cmd = [os.environ.get("COMSPEC", "cmd.exe"), "/c", "npm", "run", "build"]
    else:
        cmd = ["npm", "run", "build"]
    try:
        p = subprocess.run(cmd, cwd=str(WEB), capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=900)
        ok, out = p.returncode == 0, (p.stdout or "") + (p.stderr or "")
    except Exception as exc:
        ok, out = False, str(exc)
    ms = int((time.time() - t0) * 1000)
    tail = "\n".join(out.strip().splitlines()[-30:])
    rec = {"at": _now_text(), "at_ts": t0, "ok": ok, "ms": ms, "tail": tail, "by": "dev-supervisor"}
    try:
        DIST.mkdir(parents=True, exist_ok=True)
        STAMP.write_text(json.dumps(rec, ensure_ascii=False, indent=2), encoding="utf-8")
    except OSError:
        pass
    print(f"[dev] build {'ok' if ok else 'FAILED'} in {ms} ms", flush=True)
    if not ok:
        print(tail, flush=True)
    return rec


# --------------------------------------------------------------------------- main
def main() -> int:
    ap = argparse.ArgumentParser(description="hot reload + auto build for local dev")
    ap.add_argument("--port", default=os.environ.get("MOCKTEST_PORT", "8020"))
    ap.add_argument("--no-reload", action="store_true", help="do not restart the server on .py changes")
    ap.add_argument("--no-build", action="store_true", help="do not rebuild the frontend")
    args = ap.parse_args()

    port = str(args.port)
    reload_on = not args.no_reload
    build_on = not args.no_build

    py_snap = snapshot([APP], suffix=".py")
    web_snap = snapshot(WEB_WATCH)

    proc = start_server(port)
    restarts = 0
    builds = 0
    last_event = "started"
    started = _now_text()
    print(f"[dev] server pid {proc.pid} on :{port}  reload={reload_on} build={build_on}", flush=True)
    write_state(supervisor_pid=os.getpid(), reload=reload_on, auto_build=build_on,
                server_pid=proc.pid, server_started_at=started, restarts=restarts,
                builds=builds, last_event=last_event, port=port)

    if build_on and not (DIST / "index.html").exists():
        run_build("dist missing")
        builds += 1
        last_event = "initial build"

    py_due = 0.0
    web_due = 0.0
    last_state_write = 0.0

    try:
        while True:
            time.sleep(POLL)
            now = time.time()

            # ---- backend: .py changed -> restart (debounced until it settles)
            if reload_on:
                cur = snapshot([APP], suffix=".py")
                if cur != py_snap:
                    py_snap = cur
                    py_due = now + PY_DEBOUNCE
                elif py_due and now >= py_due:
                    py_due = 0.0
                    stop_server(proc)
                    port_free(int(port))
                    proc = start_server(port)
                    restarts += 1
                    last_event = f"reloaded server (restart #{restarts})"
                    print(f"[dev] {last_event}", flush=True)

            # ---- frontend: sources changed -> rebuild (debounced)
            if build_on:
                cur = snapshot(WEB_WATCH)
                if cur != web_snap:
                    web_snap = cur
                    web_due = now + WEB_DEBOUNCE
                elif web_due and now >= web_due:
                    web_due = 0.0
                    run_build("sources changed")
                    builds += 1
                    last_event = f"built frontend (#{builds})"
                    web_snap = snapshot(WEB_WATCH)

            # ---- child died on its own (crash / port taken) -> bring it back
            if proc.poll() is not None:
                last_event = f"server exited ({proc.returncode}), restarting"
                print(f"[dev] {last_event}", flush=True)
                time.sleep(1.0)
                port_free(int(port))
                proc = start_server(port)
                restarts += 1

            if now - last_state_write > 2:
                last_state_write = now
                write_state(supervisor_pid=os.getpid(), reload=reload_on, auto_build=build_on,
                            server_pid=proc.pid, server_started_at=started, restarts=restarts,
                            builds=builds, last_event=last_event, port=port)
    except KeyboardInterrupt:
        print("\n[dev] stopping", flush=True)
    finally:
        stop_server(proc)
        write_state(supervisor_pid=0, reload=False, auto_build=False, server_pid=0,
                    server_started_at=started, restarts=restarts, builds=builds,
                    last_event="stopped", port=port)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
