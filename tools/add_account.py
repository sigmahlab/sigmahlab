#!/usr/bin/env python3
"""Member logins: Lab ID + secret password (after a person passes final selection).

    python3 tools/add_account.py --person anita-tasnim-proma --role ra      # new account, next free Lab ID
    python3 tools/add_account.py --person jane-doe --role member --lab-id SGM-2026-007
    python3 tools/add_account.py --reset SGM-2026-001                        # new password
    python3 tools/add_account.py --disable SGM-2026-001                      # block login (--enable to undo)
    python3 tools/add_account.py --list

Roles: member (member dashboard) or ra (research-assistant check-in dashboard).
The person must already be in data/people.json (add them, then run tools/build.py for their profile).

Only a salted PBKDF2-SHA-256 hash of each password is written to data/accounts.json (which is public).
New passwords are printed nowhere: they are appended to ~/.config/sigmah-lab/member-credentials.txt
(readable only by you). Send the Lab ID and the password to the member in two separate messages,
then commit and push data/accounts.json.
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import re
import secrets
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ACCOUNTS = ROOT / "data" / "accounts.json"
PEOPLE = ROOT / "data" / "people.json"
CRED = Path.home() / ".config" / "sigmah-lab" / "member-credentials.txt"
ITERATIONS = 600_000
ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"  # no 0/O, 1/l/I
ROLES = {"member": "Member dashboard", "ra": "Research assistant check-in"}


def load():
    if ACCOUNTS.exists():
        return json.loads(ACCOUNTS.read_text(encoding="utf-8"))
    return {"$comment": "Member logins (Lab ID + password). Managed with tools/add_account.py; never edit hashes by hand. "
                        "Passwords are not stored here, only salted PBKDF2-SHA-256 hashes.",
            "iterations": ITERATIONS, "accounts": []}


def save(d):
    ACCOUNTS.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def new_password():
    return "-".join("".join(secrets.choice(ALPHABET) for _ in range(4)) for _ in range(4))  # ~94 bits


def hash_pw(pw):
    salt = secrets.token_bytes(16)
    return salt.hex(), hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, ITERATIONS, 32).hex()


def record(lab_id, name, role, pw, action):
    CRED.parent.mkdir(parents=True, exist_ok=True)
    os.chmod(CRED.parent, 0o700)
    fd = os.open(CRED, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
    with os.fdopen(fd, "a") as f:
        f.write(f"{dt.datetime.now():%Y-%m-%d %H:%M}  {action:<7} Lab ID: {lab_id}  Password: {pw}  ({name}, {ROLES[role]})\n")
    os.chmod(CRED, 0o600)


def next_id(d):
    year = dt.date.today().year
    nums = [int(m.group(1)) for a in d["accounts"] if (m := re.match(rf"SGM-{year}-(\d+)$", a["lab_id"]))]
    return f"SGM-{year}-{(max(nums) + 1 if nums else 1):03d}"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--person"); ap.add_argument("--role", choices=ROLES); ap.add_argument("--lab-id")
    ap.add_argument("--reset"); ap.add_argument("--disable"); ap.add_argument("--enable"); ap.add_argument("--list", action="store_true")
    a = ap.parse_args()
    d = load()
    people = {p["id"]: p for p in json.loads(PEOPLE.read_text(encoding="utf-8"))["people"]}
    find = lambda lid: next((x for x in d["accounts"] if x["lab_id"].upper() == lid.upper()), None)

    if a.list:
        for x in d["accounts"]:
            p = people.get(x["person"], {})
            print(f"{x['lab_id']}  {'active  ' if x.get('active', True) else 'DISABLED'}  {x['role']:<6}  {p.get('name', x['person'])}")
        return
    if a.reset or a.disable or a.enable:
        lid = a.reset or a.disable or a.enable
        x = find(lid)
        if not x:
            sys.exit(f"No account {lid}.")
        if a.reset:
            pw = new_password(); x["salt"], x["hash"] = hash_pw(pw); x["active"] = True
            record(x["lab_id"], people.get(x["person"], {}).get("name", x["person"]), x["role"], pw, "RESET")
            print(f"New password for {x['lab_id']} saved to {CRED}")
            print("Now run: python3 tools/seal_workspaces.py   (so the new password opens their private workspace)")
        else:
            x["active"] = bool(a.enable)
            print(f"{x['lab_id']} {'enabled' if a.enable else 'disabled'}.")
        save(d)
        return
    if not (a.person and a.role):
        ap.error("give --person and --role (or --reset / --disable / --enable / --list)")
    p = people.get(a.person)
    if not p or p.get("vacant"):
        sys.exit(f"'{a.person}' is not a named person in data/people.json. Add them first (and run tools/build.py).")
    if any(x["person"] == a.person and x.get("active", True) for x in d["accounts"]):
        sys.exit(f"{p['name']} already has an active account. Use --reset to issue a new password.")
    lid = (a.lab_id or next_id(d)).upper()
    if not re.fullmatch(r"SGM-\d{4}-\d{3,}", lid):
        sys.exit("Lab IDs look like SGM-2026-001.")
    if find(lid):
        sys.exit(f"{lid} is already used.")
    pw = new_password()
    salt, h = hash_pw(pw)
    d["iterations"] = ITERATIONS
    d["accounts"].append({"lab_id": lid, "person": a.person, "role": a.role, "active": True,
                          "created": dt.date.today().isoformat(), "salt": salt, "hash": h})
    save(d)
    record(lid, p["name"], a.role, pw, "NEW")
    print(f"Created {lid} for {p['name']} ({ROLES[a.role]}). Password saved to {CRED}")
    print(f"For a private workspace: python3 tools/seal_workspaces.py --init {lid}, edit it, then python3 tools/seal_workspaces.py")


if __name__ == "__main__":
    main()
