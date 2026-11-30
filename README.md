# SIGMAH Research Lab website

Static site (plain HTML, CSS and JavaScript) for SIGMAH Research Lab, hosted on GitHub Pages.

- **Live:** https://sigmahlab.github.io/sigmahlab/
- **Brand:** dark teal bars, navy logo tile, Playfair Display titles, Inter text, orange → teal accent (`styles/tokens.css`).

## How it is put together

| Folder / file | What it holds |
| --- | --- |
| `data/*.json` | **All content.** Edit these to change the site (works straight from GitHub's editor). |
| `styles/tokens.css` | Colours, fonts, sizes, light and dark theme. |
| `styles/site.css` | Shared components: header, banner, section heading, cards, buttons, footer, dashboard. |
| `js/layout.js` | Adds the header (with the About menu), page banner, footer, Notice/Blog popups, login and theme switch to every page. |
| `js/pages.js` | Builds each page's content from `data/*.json`. Empty sections are not shown. |
| `js/dashboard.js` | Member / RA / Admin dashboards (`dashboard/`). |
| `tools/build.py` | Writes every page's HTML from one template, plus `sitemap.xml`, `robots.txt` and `feed.xml`. |
| `tools/make_images.py` | Makes the share card (`assets/og-card.png`) and favicons. |

Pages: Home, About (About SIGMAH, Vision & Mission, Director's Message, Ethics Committee, Lab Administration, Achievements, Why SIGMAH), People and a profile for each person, Publications, Projects, Research Areas and a page for each area, News and a page for each post, Join Us, Training, Contact, Dashboard.

Old links from the one-page site (`#/research`, `#team` and so on) forward to the new pages.

## Editing content

Each data file starts with a `$comment` that explains its fields.

- **Contact details, socials, tagline** → `data/site.json`. The header, footer and Contact page read only from here. Empty values are hidden. Add `whatsapp`/`phone` as a full international number to show a working WhatsApp/phone link. Put a Formspree URL in `contact_form_endpoint` to send the Contact form directly; while it is empty the form opens the visitor's email app.
- **People** → `data/people.json`. Groups: director, advisor, supervisor, lead, researcher, coordinator, hr, ra, intern, haven, alumni. A missing photo shows initials. `email` and profile links show only when filled. The six leadership roles are placeholders (`"vacant": true`): fill in the person and remove `vacant`.
  - `committee_role` (head / member) fills the **Ethics Committee** page; `admin_roles` (e.g. "Web Admin") fills **Lab Administration**; a person with group `director` plus `about.json → director.message` fills **Director's Message**. Until then those pages stay hidden.
- **Publications** → `data/publications.json`. Author names are **not** shown on the site. Status colours: red Submitted, yellow Under Review, blue Camera Ready Submitted, green Accepted/Published. DOI, PDF and BibTeX buttons appear only when filled.
- **Research areas** → `data/areas.json`. Each area's address is made from its name.
- **Projects, Join Us roles, Training, Achievements, News** → `projects.json`, `positions.json`, `training.json`, `achievements.json`, `news.json`. An Apply button appears only on open roles.
- **About text** → `data/about.json`.

**After adding or renaming a person, research area or news post**, run:

```bash
python3 tools/build.py
```

It creates the new page (and removes pages for entries you deleted). Text-only edits need no rebuild.

## RA daily attendance (Anita)

1. Anita logs in with **Member Login** and the RA passcode; the Dashboard shows **Check in**, a live timer and a ring toward today's 5 h.
2. At the end of the day she writes what she worked on and taps **Check out**. The page builds a short daily report.
3. She sends it with **Send on WhatsApp** or **Copy report**.
4. The admin logs in with **Admin Login** and pastes it into **Add Anita's daily report**. Hours are recomputed from the times (capped at 5 h/day) and the attendance calendar marks the day present.

Rules: Sunday–Wednesday, 5 h/day, 80 h minimum and 100 h maximum a month. The hourly rate is entered by the admin and is stored only in the admin's browser.

## Member / Admin login

Client-side only (passcode hashes in `js/layout.js`, session in `localStorage`). It keeps casual visitors out of the dashboards but is **not real security**. Nothing private is stored in the code; tracker data never leaves the browser. To change a passcode, replace its SHA-256 hash in `HASH` (`printf %s 'new-code' | sha256sum`).

## Preview locally

```bash
python3 -m http.server 8769
```

Then open http://127.0.0.1:8769/.
