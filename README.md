# Sigmah Research Lab

One-page site for the lab: research areas, publications, team (including Team HAVEN volunteers), and member/admin views.

- **Live:** https://sigmahlab.github.io/sigmahlab/
- **Accent:** indigo `#3D3A8F`

## Pages

The site is one file with page routes: About (`#/`), Research (`#/research`), Publications (`#/publications`), People (`#/people`), News (`#/news`), Opportunities (`#/opportunities`). Light/dark theme toggle in the top bar.

- **Publications:** edit the `PUBS` list near the top of the script in `index.html` (`cat` journal/conference, `year`, `abbr`, `title`, `venue`, `status`: published / accepted / camera / review / submitted). The About page and Publications page both read it.
- **News:** edit the `NEWS` list in the same place. About shows the latest three.

## Privacy

The team is on its own view (`#team`, linked from the footer and "Work with us"), not on the home page. It shows only name, role, university, skills and GitHub link for each person. No personal emails, phone numbers or chat IDs go on the site; the only address shown is the lab's own `sigmahresearchlab@outlook.com`.

## Member profiles

Every member has a personal profile page at `people/<id>/` (for example `https://sigmahlab.github.io/sigmahlab/people/abdullah-al-bary-voban/`) that they can share as a portfolio. The Team page and all profiles read the same file, `assets/people.json`.

- **Edit a profile:** change that person's entry in `assets/people.json` (bio, department, skills, links, progress). Can be done right on GitHub; no rebuild needed.
- **Links:** `github` (username), `linkedin` (the part after `linkedin.com/in/`), `orcid` (`0000-0000-0000-0000`), `scholar` (the `user=` value from the Scholar URL), `researchgate` (the name after `researchgate.net/profile/`). Leave `null` to hide.
- **Work progress:** add items like `{ "title": "Thesis chapter 2", "percent": 40, "note": "Draft in review", "updated": "2026-12-05" }`. 100% shows green.
- **Photo:** put an image in `assets/people/` and set `"photo": "assets/people/<file>.jpg"`.
- **Add a member:** add an entry, then run `python3 tools/make_profiles.py` to create their page.
- **Roles (`group`):** `advisor` (Lab Advisor), `supervisor` (Supervisor), `lead` (Lead Researcher), `researcher` (Researcher), `coordinator` (Research Coordinator), `hr` (Lab HR), `lab` (Research Assistants & Interns), `haven` (Team HAVEN). The six leadership roles each have a placeholder entry (`"vacant": true`, e.g. `people/lab-advisor/`). To assign one, edit that entry: put in the person's name and details and set `"vacant": false`. Its profile address stays the same unless you change the `id` (then rerun `tools/make_profiles.py`).
- Public info only: never add emails, phone numbers or chat IDs.

## RA daily attendance (Anita)

1. Anita logs in with **Member Login** and the RA passcode. Her view has **Check in**, a live timer, and a ring toward today's 5 h.
2. At the end of the day she writes what she worked on and taps **Check out**. The page builds a short daily report.
3. She sends it with **Send on WhatsApp** (she picks the admin's chat) or **Copy report**.
4. The admin pastes it into **Admin Dashboard → Add Anita's daily report**. Hours are recomputed from the check-in/out times (capped at 5 h/day), and the attendance calendar marks the day present.

Each browser keeps its own data, which is why the report step exists: it carries the day from Anita's phone to the admin's browser.

## Member / Admin login

The login is **client-side only** (passcode hashes in the page, session in `localStorage`). It keeps casual visitors out of the dashboard views but is not real security: anyone who reads the page code can open them. Nothing private is stored in the code.

- The RA Work Tracker keeps logged hours and the hourly rate **only in the admin's browser** (`localStorage`). They are never published and don't sync between devices.
- To change a passcode, replace its SHA-256 hash in `HASH` in `index.html` (`printf %s 'new-code' | sha256sum`).

## Preview

```bash
python3 -m http.server 8769
```
