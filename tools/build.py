#!/usr/bin/env python3
"""Build the static page shells for the SIGMAH Research Lab site.

Every page is the same small HTML template (head + <main>); js/layout.js adds the header,
banner and footer and js/pages.js fills <main> from data/*.json.

Run after adding or renaming a person, research area or news post:

    python3 tools/build.py

It writes:
  * the fixed pages (index.html, about/..., people/, publications/, ...),
  * people/<id>/, research/<area-slug>/ and news/<date>-<title-slug>/ (one per data entry),
  * sitemap.xml, robots.txt and feed.xml (RSS).
Pages it generated earlier for entries that no longer exist are removed.
Editing text, links or skills only needs a change in data/*.json (no rebuild).
"""
import datetime as dt
import html
import json
import re
import shutil
import unicodedata
from email.utils import format_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MARK = '<meta name="generator" content="tools/build.py">'
SITE = json.loads((ROOT / "data" / "site.json").read_text(encoding="utf-8"))
BASE = SITE["url"].rstrip("/") + "/"
NAME = SITE["name"]
# Restricted admin panel: unlisted (not linked, not in the sitemap, noindex). Not a secret on its own:
# the passcode (js/admin.js, tools/set_admin_passcode.py) is what protects it.
ADMIN_PATH = "console-k7v2q9xm4d/"
FONTS = "https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Playfair+Display:wght@600;700&display=swap"


def load(name):
    return json.loads((ROOT / "data" / f"{name}.json").read_text(encoding="utf-8"))


def slugify(s):
    """Same rules as SG.slugify in js/layout.js."""
    s = unicodedata.normalize("NFKD", str(s).lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.replace("&", " and ")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def esc(s):
    return html.escape(str(s or ""), quote=True)


TEMPLATE = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  {base}<title>{title}</title>
  <meta name="description" content="{desc}">
  {robots}{MARK}
  <link rel="canonical" href="{canonical}">
  <meta name="theme-color" content="#134E5E">
  <meta property="og:type" content="{og_type}">
  <meta property="og:site_name" content="{site}">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:url" content="{canonical}">
  <meta property="og:image" content="{base_url}assets/og-card.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="{site}: {tagline}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{title}">
  <meta name="twitter:description" content="{desc}">
  <meta name="twitter:image" content="{base_url}assets/og-card.png">
  <link rel="icon" href="{rel}favicon.svg" type="image/svg+xml">
  <link rel="icon" href="{rel}assets/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="{rel}assets/apple-touch-icon.png">
  <link rel="alternate" type="application/rss+xml" title="{site} news" href="{rel}feed.xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="{fonts}">
  <script>(function(){{var t=null;try{{t=localStorage.getItem('sigmah.theme');}}catch(e){{}}if(t!=='dark'&&t!=='light')t=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.setAttribute('data-theme',t);}})();</script>
  <link rel="stylesheet" href="{rel}styles/tokens.css">
  <link rel="stylesheet" href="{rel}styles/site.css">
  <script defer src="{rel}js/layout.js"></script>
  <script defer src="{rel}js/pages.js"></script>{extra_js}
</head>
<body{attrs}>
  <main id="main" tabindex="-1">
{content}
  </main>
</body>
</html>
"""

NOSCRIPT = """    <noscript><div class="container section"><p>This page needs JavaScript to show its content.
      You can email {site} at <a href="mailto:{email}">{email}</a>.</p></div></noscript>"""


def write_page(path, *, page, title, desc, nav=None, sub=None, banner=None, crumbs=None, data_id=None,
               soft=False, og_type="website", noindex=False, content=None, extra_js="", is_404=False):
    """path: folder relative to the site root ('' = home); writes <path>/index.html (or 404.html)."""
    depth = 0 if is_404 or not path else path.strip("/").count("/") + 1
    rel = "" if is_404 else "../" * depth
    out = ROOT / "404.html" if is_404 else ROOT / path / "index.html"
    attrs = {"data-page": page, "data-nav": nav or page, "data-sub": sub, "data-title": banner,
             "data-crumbs": crumbs, "data-id": data_id}
    attr_html = "".join(f' {k}="{esc(v)}"' for k, v in attrs.items() if v)
    if soft:
        attr_html += ' class="soft"'
    full_title = title if title.startswith(NAME) else f"{title} — {NAME}"
    text = TEMPLATE.format(
        base=("<script>(function(){var b=location.pathname.indexOf('/sigmahlab/')===0?'/sigmahlab/':'/';"
              "document.write('<base href=\"'+b+'\">');})();</script>\n  ") if is_404 else "",
        title=esc(full_title), desc=esc(desc), MARK=MARK,
        robots='<meta name="robots" content="noindex">\n  ' if noindex else "",
        canonical=BASE + ("404.html" if is_404 else path), og_type=og_type, site=esc(NAME),
        tagline=esc(SITE.get("tagline", "")), base_url=BASE, rel=rel, fonts=FONTS,
        extra_js="".join(f'\n  <script defer src="{rel}js/{s}"></script>' for s in ((extra_js if isinstance(extra_js, list) else [extra_js]) if extra_js else [])),
        attrs=attr_html,
        content=content or NOSCRIPT.format(site=esc(NAME), email=esc(SITE["email"])),
    )
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(text, encoding="utf-8")
    return out


def main():
    people = load("people")
    areas = load("areas")["items"]
    news = sorted(load("news")["items"], key=lambda n: n["date"], reverse=True)
    written, sitemap = [], []

    def page(path, **kw):
        written.append(write_page(path, **kw))
        if not kw.get("noindex") and not kw.get("is_404"):
            sitemap.append(path)

    page("", page="home", title=f"{NAME} — Segmentation, Imaging & Geo-spatial Machine Intelligence",
         desc="SIGMAH Research Lab builds machine learning people can trust for health, imaging and geo-spatial data: "
              "calibrated risk prediction, image segmentation and efficient models.")
    page("about/", page="about", nav="about", sub="about", title="About", banner="About SIGMAH",
         desc="SIGMAH Research Lab studies machine learning people can trust, for health, imaging and geo-spatial data.")
    about_pages = [
        ("vision", "Vision & Mission", "SIGMAH’s vision, goals and mission: trustworthy predictions, fine-grained segmentation, efficient models and open collaboration."),
        ("director", "Director’s Message", "A message from the director of SIGMAH Research Lab."),
        ("ethics", "Ethics Committee", "The SIGMAH ethics committee reviews studies that use data about people before the work begins."),
        ("administration", "Lab Administration", "The people who run SIGMAH Research Lab’s operations, web and communications."),
        ("achievements", "Achievements", "Milestones of SIGMAH Research Lab, including papers at ICCIT 2025 and ICCIT 2026."),
        ("why", "Why SIGMAH", "Six reasons to do your research at SIGMAH Research Lab."),
    ]
    # Same rules as SG.aboutAvail in js/layout.js: a page with no data is hidden (and left out of the sitemap)
    about, ach = load("about"), load("achievements")
    filled = [p for p in people["people"] if not p.get("vacant")]
    avail = {
        "vision": bool(about.get("vision", {}).get("statement")),
        "director": bool(about.get("director", {}).get("message")) and any(p["group"] == "director" for p in filled),
        "ethics": any(p.get("committee_role") for p in filled),
        "administration": any(p.get("admin_roles") for p in filled),
        "achievements": bool(ach.get("items")),
        "why": bool(about.get("why")),
    }
    for key, t, d in about_pages:
        page(f"about/{key}/", page=key, nav="about", sub=key, title=t, banner=t, crumbs="About|about/", desc=d,
             noindex=not avail[key])
    page("people/", page="people", title="People", banner="People", soft=True,
         desc="Meet the people of SIGMAH Research Lab: advisors, researchers, research assistants, interns and Team HAVEN.")
    page("publications/", page="publications", title="Publications", banner="Publications", soft=True,
         desc="Papers from SIGMAH Research Lab, grouped by year, with their venue and status.")
    page("research/", page="research", title="Research Areas", banner="Research Areas",
         desc="SIGMAH’s research areas: " + ", ".join(a["name"].lower() for a in areas) + ".")
    page("projects/", page="projects", title="Projects", banner="Projects", soft=True,
         desc="Ongoing and completed research projects at SIGMAH Research Lab.")
    page("news/", page="news", title="News", banner="News",
         desc="News from SIGMAH Research Lab: papers, events and lab updates.")
    page("join/", page="join", title="Join Us", banner="Join Us", soft=True,
         desc="Open roles at SIGMAH Research Lab for research collaborators, student researchers and research assistants.")
    page("training/", page="training", title="Training", banner="Training",
         desc="Training programmes from SIGMAH Research Lab in machine learning, deep learning and image segmentation.")
    page("contact/", page="contact", title="Contact", banner="Contact",
         desc=f"Contact SIGMAH Research Lab in {SITE.get('address', 'Dhaka')} by email or through the contact form.")
    page("register/", page="register", nav="join", title="Apply to Join", banner="Apply to Join", crumbs="Join Us|join/",
         desc="Apply to become a member of SIGMAH Research Lab: choose a role, read its responsibilities and send your application.")
    dash = (ROOT / "tools" / "templates" / "dashboard.html").read_text(encoding="utf-8")
    page("dashboard/", page="dashboard", nav="none", title="Member Dashboard", noindex=True, content=dash, extra_js=["workspace.js", "dashboard.js"],
         desc="Member and research assistant dashboard for SIGMAH Research Lab.")
    admin = (ROOT / "tools" / "templates" / "admin.html").read_text(encoding="utf-8")
    page(ADMIN_PATH, page="admin", nav="none", title="Restricted", noindex=True, content=admin, extra_js=["workspace.js", "admin.js"],
         desc="Restricted area.")
    page("", page="404", nav="none", title="Page not found", banner="Page not found", noindex=True, is_404=True,
         desc="This page doesn’t exist on the SIGMAH Research Lab website.")

    # One page per person, research area and news post
    keep = {"people": set(), "research": set(), "news": set()}
    for p in people["people"]:
        name = p["title"] if p.get("vacant") else p["name"]
        inst = f", {p['institution']}" if p.get("institution") else ""
        desc = (f"{p['title']} at SIGMAH Research Lab: the role and what it does." if p.get("vacant")
                else f"{p['name']}, {p['title']} at SIGMAH Research Lab{inst}.")
        page(f"people/{p['id']}/", page="profile", nav="people", title=name, banner=name, crumbs="People|people/",
             data_id=p["id"], og_type="profile", desc=desc)
        keep["people"].add(p["id"])
    for a in areas:
        s = slugify(a["name"])
        page(f"research/{s}/", page="area", nav="research", title=a["name"], banner=a["name"], crumbs="Research Areas|research/",
             data_id=s, desc=a["description"])
        keep["research"].add(s)
    for n in news:
        s = slugify(f"{n['date']} {n['title']}")
        page(f"news/{s}/", page="news-post", nav="news", title=n["title"], banner=n["title"], crumbs="News|news/",
             data_id=s, og_type="article", desc=n.get("summary") or n["title"])
        keep["news"].add(s)

    # Remove pages generated earlier for entries that are gone
    for folder, ids in keep.items():
        for d in (ROOT / folder).iterdir():
            f = d / "index.html"
            if d.is_dir() and d.name not in ids and f.exists() and MARK in f.read_text(encoding="utf-8"):
                shutil.rmtree(d)
                print("removed", d.relative_to(ROOT))

    today = dt.date.today().isoformat()
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(f"  <url><loc>{esc(BASE + p)}</loc><lastmod>{today}</lastmod></url>\n" for p in sitemap)
        + "</urlset>\n", encoding="utf-8")
    # The admin panel is deliberately not listed here (robots.txt is public); its pages carry noindex instead.
    (ROOT / "robots.txt").write_text(f"User-agent: *\nDisallow: /sigmahlab/dashboard/\nSitemap: {BASE}sitemap.xml\n", encoding="utf-8")

    def rfc822(d):
        parts = [int(x) for x in d.split("-")] + [1, 1]
        return format_datetime(dt.datetime(parts[0], parts[1], parts[2], 9, 0, tzinfo=dt.timezone(dt.timedelta(hours=6))))
    items = "".join(
        f"""    <item>
      <title>{esc(n['title'])}</title>
      <link>{BASE}news/{slugify(n['date'] + ' ' + n['title'])}/</link>
      <guid isPermaLink="true">{BASE}news/{slugify(n['date'] + ' ' + n['title'])}/</guid>
      <pubDate>{rfc822(n['date'])}</pubDate>
      <description>{esc(n.get('summary') or n['title'])}</description>
    </item>
""" for n in news)
    (ROOT / "feed.xml").write_text(
        f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>{esc(NAME)} news</title>
    <link>{BASE}news/</link>
    <atom:link href="{BASE}feed.xml" rel="self" type="application/rss+xml"/>
    <description>{esc(SITE.get('tagline', ''))}</description>
    <language>en</language>
{items}  </channel>
</rss>
""", encoding="utf-8")
    print(f"wrote {len(written)} pages, sitemap ({len(sitemap)} URLs), robots.txt, feed.xml ({len(news)} posts)")


if __name__ == "__main__":
    main()
