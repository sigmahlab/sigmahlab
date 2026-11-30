#!/usr/bin/env python3
"""Private member workspaces: encrypt each member's workspace so only that member and the admin can read it.

Plain workspaces live OUTSIDE the repo, in ~/.config/sigmah-lab/workspaces/<LAB-ID>.json (only you can read them).
Edit those files, then run:

    python3 tools/seal_workspaces.py              # encrypt all workspaces into data/private/
    python3 tools/seal_workspaces.py --init SGM-2026-003   # create a blank workspace for a new member

Then commit and push data/private/.

How it works: each workspace is encrypted with a random key (AES-256-GCM). That key is then locked twice:
with a key derived from the member's password and with one derived from the admin passcode (PBKDF2-SHA-256,
600,000 rounds). The files in data/private/ are public but unreadable without one of those two secrets.
Run this again after resetting a member's password (tools/add_account.py --reset) or changing the admin
passcode (tools/set_admin_passcode.py), so the new secret can open the workspace.
Passwords are read from ~/.config/sigmah-lab/member-credentials.txt and admin-access.txt; they are never written to the repo.
"""
import base64
import datetime as dt
import hashlib
import json
import os
import re
import sys
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ROOT = Path(__file__).resolve().parent.parent
CFG = Path.home() / ".config" / "sigmah-lab"
WS = CFG / "workspaces"
OUT = ROOT / "data" / "private"
ITER = 600_000
b64 = lambda b: base64.b64encode(b).decode()

TEMPLATE = {
    "contact": {"email": "", "phone": "", "whatsapp": "", "facebook": ""},
    "notifications": [
        {"date": "", "level": "info", "text": "Welcome to your private lab workspace. Only you and the lab admin can see it."}
    ],
    "notices": [],
    "projects": [],
    "achievements": [],
    "milestones": [],
    "_help": {
        "contact": "email, phone and whatsapp as full international numbers (+880...), facebook as a profile link. Visible only to this member and the admin.",
        "notifications": "Short messages shown in the bar at the top. level: info | success | warning. date: YYYY-MM-DD.",
        "notices": "Longer notices: {date, title, text}.",
        "projects": "See _example_project. progress 0-100. timeline stage status: done | current | next | planned.",
        "achievements": "Progress toward goals: {title, current, target, unit}, e.g. {\"title\": \"Papers submitted\", \"current\": 1, \"target\": 2, \"unit\": \"papers\"}.",
        "milestones": "{title, due (YYYY-MM-DD), status: done | in-progress | upcoming, note}.",
        "evaluations": "Research assistants only: add \"evaluations\": [] to show the monthly performance evaluation. Build each month's figures in the admin panel (tracker > Monthly performance evaluation figures) and add ratings 1-5.",
    },
    "_example_project": {
        "title": "Project title",
        "status": "ongoing",
        "progress": 40,
        "start": "2026-12-01",
        "end": "2027-03-31",
        "overleaf": "https://www.overleaf.com/project/...",
        "meeting": "https://meet.google.com/... (a fixed meeting link, optional)",
        "proposal": {
            "summary": "One paragraph on what the project does and why.",
            "objectives": ["Objective 1", "Objective 2"],
            "methods": "Models, data and how results are measured.",
            "dataset": "Which data is used.",
            "expected_outcomes": "Paper, code, dataset ..."
        },
        "timeline": [
            {"stage": "Literature review", "date": "2026-12-15", "status": "done", "note": ""},
            {"stage": "Baseline experiments", "date": "2027-01-15", "status": "current", "note": ""},
            {"stage": "Main experiments", "date": "2027-02-15", "status": "next", "note": ""},
            {"stage": "Paper writing", "date": "2027-03-31", "status": "planned", "note": ""}
        ]
    },
}


def latest_passwords():
    pw = {}
    cred = CFG / "member-credentials.txt"
    if cred.exists():
        for line in cred.read_text(encoding="utf-8").splitlines():
            m = re.search(r"Lab ID: (\S+)\s+Password: (\S+)", line)
            if m:
                pw[m.group(1).upper()] = m.group(2)  # later lines (resets) win
    return pw


def admin_passcode():
    f = CFG / "admin-access.txt"
    m = re.search(r"^Passcode: (.+)$", f.read_text(encoding="utf-8"), re.M) if f.exists() else None
    if not m:
        sys.exit("No admin passcode found. Run tools/set_admin_passcode.py first.")
    return m.group(1).strip()


def kek(secret, salt):
    return hashlib.pbkdf2_hmac("sha256", secret.encode(), salt, ITER, 32)


def private_write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    os.chmod(path.parent, 0o700)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(text)


def init(lab_id):
    accounts = json.loads((ROOT / "data" / "accounts.json").read_text(encoding="utf-8"))["accounts"]
    acct = next((a for a in accounts if a["lab_id"].upper() == lab_id.upper()), None)
    if not acct:
        sys.exit(f"No account {lab_id}. Create it with tools/add_account.py first.")
    f = WS / f"{acct['lab_id']}.json"
    if f.exists():
        sys.exit(f"{f} already exists.")
    t = json.loads(json.dumps(TEMPLATE))
    t["lab_id"], t["person"] = acct["lab_id"], acct["person"]
    t["notifications"][0]["date"] = dt.date.today().isoformat()
    private_write(f, json.dumps(t, ensure_ascii=False, indent=2) + "\n")
    print(f"Created {f} (edit it, then run this tool without --init).")


def seal():
    accounts = {a["lab_id"].upper(): a for a in json.loads((ROOT / "data" / "accounts.json").read_text(encoding="utf-8"))["accounts"]}
    pw, admin = latest_passwords(), admin_passcode()
    OUT.mkdir(parents=True, exist_ok=True)
    idx_file = OUT / "index.json"
    idx = json.loads(idx_file.read_text(encoding="utf-8")) if idx_file.exists() else {}
    admin_salt = bytes.fromhex(idx["admin_salt"]) if idx.get("admin_salt") else os.urandom(16)
    k_admin = kek(admin, admin_salt)
    sealed = []
    for f in sorted(WS.glob("SGM-*.json")):
        lab_id = f.stem.upper()
        if lab_id not in accounts or not accounts[lab_id].get("active", True):
            print(f"skip {lab_id}: no active account"); continue
        if lab_id not in pw:
            print(f"skip {lab_id}: no password in member-credentials.txt"); continue
        plain = json.loads(f.read_text(encoding="utf-8"))  # validates the JSON
        plain = {k: v for k, v in plain.items() if not k.startswith("_")}
        data_key, iv = AESGCM.generate_key(bit_length=256), os.urandom(12)
        ct = AESGCM(data_key).encrypt(iv, json.dumps(plain, ensure_ascii=False).encode(), lab_id.encode())
        m_salt, m_iv, a_iv = os.urandom(16), os.urandom(12), os.urandom(12)
        rec = {
            "v": 1, "lab_id": lab_id, "sealed": dt.date.today().isoformat(),
            "member": {"salt": m_salt.hex(), "iv": b64(m_iv), "key": b64(AESGCM(kek(pw[lab_id], m_salt)).encrypt(m_iv, data_key, f"member|{lab_id}".encode()))},
            "admin": {"iv": b64(a_iv), "key": b64(AESGCM(k_admin).encrypt(a_iv, data_key, f"admin|{lab_id}".encode()))},
            "iv": b64(iv), "data": b64(ct),
        }
        (OUT / f"{lab_id.lower()}.json").write_text(json.dumps(rec, indent=1) + "\n", encoding="utf-8")
        sealed.append(lab_id)
        print(f"sealed {lab_id} ({accounts[lab_id]['person']})")
    for old in OUT.glob("sgm-*.json"):
        if old.stem.upper() not in sealed:
            old.unlink(); print(f"removed {old.name} (no workspace any more)")
    idx_file.write_text(json.dumps({"v": 1, "iterations": ITER, "admin_salt": admin_salt.hex(), "members": sealed}, indent=1) + "\n", encoding="utf-8")
    print(f"{len(sealed)} workspace(s) in data/private/. Commit and push data/private/.")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--init":
        init(sys.argv[2])
    elif len(sys.argv) == 1:
        seal()
    else:
        sys.exit(__doc__)
