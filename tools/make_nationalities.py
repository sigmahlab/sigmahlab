#!/usr/bin/env python3
"""Build data/nationalities.json (nationality, country, ISO code, dialling code, flag) for the application form.

Source: the open mledoze/countries dataset (https://github.com/mledoze/countries),
licensed under the ODC Open Database License (ODbL). To refresh:

    curl -sL -o /tmp/countries.json https://cdn.jsdelivr.net/gh/mledoze/countries@master/countries.json
    python3 tools/make_nationalities.py /tmp/countries.json
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
src = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
items, seen = [], set()
for c in src:
    country = c["name"]["common"]
    dem = ((c.get("demonyms") or {}).get("eng") or {}).get("m") or country
    key = (dem, country)
    if key in seen:
        continue
    seen.add(key)
    idd = c.get("idd") or {}
    root, suf = idd.get("root") or "", idd.get("suffixes") or []
    dial = root + suf[0] if root and len(suf) == 1 else root  # e.g. +880; shared codes like +1 stay as the root
    items.append({"nationality": dem, "country": country, "code": c.get("cca2", ""), "dial": dial, "flag": c.get("flag", "")})
items.sort(key=lambda x: (x["nationality"].lower(), x["country"].lower()))
out = {
    "$comment": "Nationality list for the application form. Built by tools/make_nationalities.py from the mledoze/countries "
                "dataset (https://github.com/mledoze/countries), ODC Open Database License (ODbL).",
    "source": "https://github.com/mledoze/countries",
    "license": "ODbL-1.0",
    "items": items,
}
dest = ROOT / "data" / "nationalities.json"
dest.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print("wrote", dest.relative_to(ROOT), len(items), "nationalities,", dest.stat().st_size, "bytes")
