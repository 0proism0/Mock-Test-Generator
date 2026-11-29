"""Admin bootstrap for the /admin panel (stdlib only, ASCII output).

The panel itself lives in the web UI and is gated on role == "admin". Use this
script to create or promote the first admin, then manage everyone else from the
browser.

Usage:
  python scripts/admin_cli.py list
  python scripts/admin_cli.py create <user> <password> [role]
  python scripts/admin_cli.py promote <user>
  python scripts/admin_cli.py demote <user>
"""
import hashlib
import json
import secrets
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
USERS_FILE = ROOT / "users.json"


def load_users():
    if not USERS_FILE.exists():
        return {}
    try:
        raw = json.loads(USERS_FILE.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        raise SystemExit("users.json is not valid JSON: %s" % exc)
    return {u["username"]: u for u in raw if isinstance(u, dict) and u.get("username")}


def save_users(users):
    ordered = [users[name] for name in sorted(users)]
    USERS_FILE.write_text(json.dumps(ordered, indent=2, ensure_ascii=False) + "\n",
                          encoding="utf-8")


def hash_password(password, salt=None):
    if salt is None:
        salt = secrets.token_hex(16)
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"),
                              salt.encode("utf-8"), 100_000).hex()
    return salt, key


def cmd_list(users):
    if not users:
        print("no accounts yet")
        return
    print("%-24s %-9s %s" % ("username", "role", "created_at"))
    for name in sorted(users):
        u = users[name]
        print("%-24s %-9s %s" % (name, u.get("role", "student"), u.get("created_at", "")))
    admins = [n for n, u in users.items() if u.get("role") == "admin"]
    print("\n%d account(s), %d admin(s)" % (len(users), len(admins)))


def cmd_create(users, name, password, role="admin"):
    name = (name or "").strip().lower()
    if not name or not password:
        raise SystemExit("usage: create <user> <password> [role]")
    if name in users:
        raise SystemExit("username already exists: %s" % name)
    salt, key = hash_password(password)
    users[name] = {"username": name, "salt": salt, "key": key, "role": role,
                   "created_at": time.strftime("%Y-%m-%d %H:%M:%S")}
    save_users(users)
    print("created %s (role=%s)" % (name, role))


def cmd_set_role(users, name, role):
    name = (name or "").strip().lower()
    u = users.get(name)
    if not u:
        raise SystemExit("no such account: %s" % name)
    u["role"] = role
    save_users(users)
    print("%s is now role=%s" % (name, role))


def main(argv):
    if len(argv) < 2:
        raise SystemExit(__doc__.strip())
    cmd = argv[1].lower()
    users = load_users()
    if cmd == "list":
        cmd_list(users)
    elif cmd == "create":
        if len(argv) < 4:
            raise SystemExit("usage: create <user> <password> [role]")
        cmd_create(users, argv[2], argv[3], argv[4] if len(argv) > 4 else "admin")
    elif cmd == "promote":
        if len(argv) < 3:
            raise SystemExit("usage: promote <user>")
        cmd_set_role(users, argv[2], "admin")
    elif cmd == "demote":
        if len(argv) < 3:
            raise SystemExit("usage: demote <user>")
        cmd_set_role(users, argv[2], "student")
    else:
        raise SystemExit("unknown command: %s" % cmd)


if __name__ == "__main__":
    main(sys.argv)
