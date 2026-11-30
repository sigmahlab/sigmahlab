#!/usr/bin/env python3
"""Create people/<id>/index.html for every person in assets/people.json.

Run after adding a new member:  python3 tools/make_profiles.py
Editing skills, links or progress only needs a change to people.json (no rerun).
"""
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
data = json.loads((ROOT / "assets" / "people.json").read_text(encoding="utf-8"))

PAGE = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{name} — Sigmah Research Lab</title>
  <meta name="description" content="{name}, {role} at Sigmah Research Lab.">
  <meta name="theme-color" content="#2E2B70">
  <meta property="og:type" content="profile">
  <meta property="og:title" content="{name} — Sigmah Research Lab">
  <meta property="og:description" content="{role} at Sigmah Research Lab.">
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%233D3A8F'/%3E%3Ctext x='32' y='44' font-family='Georgia,serif' font-size='32' fill='%23F7F4EC' text-anchor='middle'%3E%CE%A3%3C/text%3E%3C/svg%3E">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700&display=swap" rel="stylesheet">
  <script>try{{var t=localStorage.getItem('sigmah.theme');}}catch(e){{}} if(t!=='dark'&&t!=='light')t=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.setAttribute('data-theme',t);</script>
  <link rel="stylesheet" href="../../assets/profile.css">
</head>
<body data-person="{id}">
  <div id="app"><noscript><p style="padding:24px">{name}, {role}, Sigmah Research Lab.</p></noscript></div>
  <script src="../../assets/profile.js"></script>
</body>
</html>
"""

for p in data["people"]:
    out = ROOT / "people" / p["id"] / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    name = p["role"] if p.get("vacant") else p["name"]
    out.write_text(PAGE.format(id=p["id"], name=html.escape(name), role=html.escape(p["role"])), encoding="utf-8")
    print("wrote", out.relative_to(ROOT))
