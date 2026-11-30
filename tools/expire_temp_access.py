#!/usr/bin/env python3
"""Remove expired temporary logins from data/temp-access.json (run by .github/workflows/expire-temp-access.yml).

Logins are already refused after their expiry time; this also removes their entries from the website.
Prints the number removed; exits 0 either way.
"""
import json
import time
from pathlib import Path

f = Path(__file__).resolve().parent.parent / "data" / "temp-access.json"
d = json.loads(f.read_text(encoding="utf-8"))
now = int(time.time() * 1000)
before = len(d.get("entries", []))
d["entries"] = [e for e in d.get("entries", []) if int(e.get("exp", 0)) > now]
removed = before - len(d["entries"])
if removed:
    f.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"removed {removed} expired temporary login(s); {len(d['entries'])} still active")
