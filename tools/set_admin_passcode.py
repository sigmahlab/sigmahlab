#!/usr/bin/env python3
"""Set the passcode for the restricted admin panel.

    python3 tools/set_admin_passcode.py            # make a new strong random passcode
    python3 tools/set_admin_passcode.py --choose   # type your own (at least 14 characters)

Only a salted PBKDF2-SHA-256 hash goes into js/admin.js (which is public). The passcode itself
and the panel address are saved to ~/.config/sigmah-lab/admin-access.txt (readable only by you)
and are never printed or committed. Commit and push js/admin.js afterwards.
"""
import getpass
import hashlib
import os
import re
import secrets
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ITERATIONS = 600_000


def main():
    if "--choose" in sys.argv:
        code = getpass.getpass("New admin passcode: ")
        if len(code) < 14:
            sys.exit("Use at least 14 characters.")
        if getpass.getpass("Repeat it: ") != code:
            sys.exit("The two entries don't match.")
    else:
        code = "-".join(secrets.token_urlsafe(6) for _ in range(4))  # ~140 bits
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", code.encode(), salt, ITERATIONS, 32)

    js_file = ROOT / "js" / "admin.js"
    js = js_file.read_text(encoding="utf-8")
    line = f"const ADMIN = {{ salt: '{salt.hex()}', iterations: {ITERATIONS}, hash: '{digest.hex()}' }};"
    js, n = re.subn(r"const ADMIN = \{[^}]*\};", line, js, count=1)
    if n != 1:
        sys.exit("Couldn't find the ADMIN line in js/admin.js.")
    js_file.write_text(js, encoding="utf-8")

    build = (ROOT / "tools" / "build.py").read_text(encoding="utf-8")
    path = re.search(r'^ADMIN_PATH = "([^"]+)"', build, re.M).group(1)
    site = re.search(r'"url":\s*"([^"]+)"', (ROOT / "data" / "site.json").read_text(encoding="utf-8")).group(1)
    out = Path.home() / ".config" / "sigmah-lab" / "admin-access.txt"
    out.parent.mkdir(parents=True, exist_ok=True)
    os.chmod(out.parent, 0o700)
    fd = os.open(out, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write("SIGMAH Research Lab: restricted admin panel\n\n"
                f"Address:  {site.rstrip('/')}/{path}\n"
                f"Passcode: {code}\n\n"
                "Keep this private. Don't put the address or passcode in the repo, chats or documents.\n"
                "To change the passcode: python3 tools/set_admin_passcode.py, then commit and push js/admin.js.\n")
    os.chmod(out, 0o600)
    print(f"Updated js/admin.js. The passcode and panel address are in {out}")
    print("Now run: python3 tools/seal_workspaces.py   (so the new passcode opens the member workspaces)")


if __name__ == "__main__":
    main()
