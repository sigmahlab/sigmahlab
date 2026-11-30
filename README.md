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
| `js/dashboard.js` | Member and RA dashboards (`dashboard/`). |
| `js/admin.js` | Restricted admin panel (RA work tracker). |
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

1. Anita uses **Log in** with her Lab ID and password; her dashboard shows **Check in**, a live timer and a ring toward today's 5 h.
2. At the end of the day she writes what she worked on and taps **Check out**. The page builds a short daily report.
3. She sends it with **Send on WhatsApp** or **Copy report**.
4. The admin opens the restricted admin panel and pastes it into **Add Anita's daily report**. Hours are recomputed from the times (capped at 5 h/day) and the attendance calendar marks the day present.

Rules: Sunday–Wednesday, 5 h/day, 80 h minimum and 100 h maximum a month.

- **Breaks:** **Start break / End break** pauses the work timer; break time is left out of worked hours, shown in the report (`B45m` in the `#SIGMAH-RA` line) and subtracted again on import. Finishing the day ends an open break.
- **Time zones:** Anita works in Bangladesh (UTC+6) and the admin in China (UTC+8, 2 h ahead). All RA times are recorded in **Bangladesh time**, whatever the device clock says, and work days and dates follow Bangladesh. The admin panel shows live clocks for both places, and each log row in both Bangladesh and China time. A shift may run past midnight; it counts under its check-in date. The hourly rate is entered by the admin and is stored only in the admin's browser.

## Log in / Log out and member registration

- **Selection process** (shown on Join Us and the Apply page, from `data/positions.json` → `selection_process`): apply online → application review → primary selection email with a short interview → final selection (role, Lab ID, profile) → log in with Lab ID and password.
- **Log in** (top right and footer) asks for a personal **Lab ID** (e.g. `SGM-2026-001`) and **password**, and becomes **Log out** while signed in. The account's role decides the dashboard (`member` or `ra`), which greets the member by name with their Lab ID and profile link. Sessions last 7 days; 5 wrong tries lock the form for a while.
- **Creating a member login** after final selection: add the person to `data/people.json`, run `python3 tools/build.py`, then `python3 tools/add_account.py --person <id> --role member` (or `ra`). It assigns the next Lab ID and saves the new password to `~/.config/sigmah-lab/member-credentials.txt` (only you can read it). Commit and push `data/accounts.json`. `--reset`, `--disable`, `--enable` and `--list` manage accounts. Only salted PBKDF2 hashes are in the repo; passwords are never stored there.
- **Selection emails**: the admin panel has ready-made emails (primary selection + interview, final selection with Lab ID, password message, not selected) that open in your mail app. Send the Lab ID and the password in separate messages.
- **Apply to Join** (`register/`, also the **Register** button and every Join Us **Apply** button) is the application form: photo upload (cropped to a square in the browser), nationality list (`data/nationalities.json`, from the open mledoze/countries dataset, ODbL; refresh with `tools/make_nationalities.py`), each role's job responsibilities as tick boxes, and the Terms & Conditions, which must be scrolled to the end before they can be ticked. Apply stays locked until every responsibility and the terms are ticked. Roles, responsibilities and terms are in `data/positions.json`.
- Required (red ★): photo, full name, email, phone/WhatsApp, nationality, university, department, current status, applying position, at least 3 research topics, GitHub, LinkedIn, CV/resume and "About you". The email's domain is checked with a DNS lookup (Cloudflare DNS-over-HTTPS; only the domain is sent) and the GitHub account with the public GitHub API. If either service can't be reached, the format check alone decides, so applicants are never blocked by an outage.
- Photos: an email link can't carry files, so without a form service the photo is saved to the applicant's device for them to attach. A form service that accepts file uploads (set in `registration_form_endpoint`) receives the photo directly.
- The form With `registration_form_endpoint` empty in `data/site.json` it opens the applicant's email app with the details filled in; add a Formspree (or similar) URL to receive registrations directly. Registering does not create an account: the lab reviews it and emails the person a member passcode.
- Limits: logins are checked in the visitor's browser (a static site has no server). With long random passwords the public hashes are impractical to crack, but the member dashboard holds no shared secrets; treat it as a convenience, not a vault.

## Private member workspaces

Each member with a Lab ID can have a private workspace on their dashboard:
- a notifications bar
- their own contact details (email, phone, WhatsApp, Facebook)
- shortcuts: email/WhatsApp the lab, start a Google Meet, schedule a meeting
- a progress overview and achievement progress
- assigned projects with a progress bar, completed / current / next stage, timeline, proposal details, Overleaf and meeting links
- milestones and notices

**Only that member and the admin can see it.** Anita cannot open Lubna's and Lubna cannot open Anita's.

- Workspaces are edited as plain JSON **outside the repo**, in `~/.config/sigmah-lab/workspaces/<LAB-ID>.json`. Each file has a `_help` section and an `_example_project` showing every field.
- `python3 tools/seal_workspaces.py` encrypts them into `data/private/`; then commit and push.
  - Each workspace is encrypted with AES-256-GCM. Its key is locked twice: with the member's password and with the admin passcode (PBKDF2, 600,000 rounds).
  - The files are public but unreadable without one of those two secrets.
- `python3 tools/seal_workspaces.py --init SGM-2026-003` creates a blank workspace for a new member.
- Re-run the seal after `tools/add_account.py --reset` or `tools/set_admin_passcode.py`, so the new secret opens the workspace.
- After login, the member's workspace key is kept only for that browser session; logging out locks it again. On a new browser session the dashboard asks for the password to unlock it.
- **Performance evaluation (research assistant):** a workspace with `"evaluations": []` shows a monthly evaluation dashboard. It has an overall score out of 100 with a rating band, a criterion-by-criterion breakdown, the change from last month, a score history, strengths, areas to improve, comments and goals.
  - Standard criteria and weights: attendance 20%, working hours 20% (against 80–100 h), daily reports 10%, deliverables on time 20%, quality of work 15%, communication & teamwork 5%, initiative & learning 5%, integrity & confidentiality 5%.
  - Bands: Outstanding 90+, Exceeds 80+, Meets 65+, Needs improvement 50+, Unsatisfactory below 50.
  - In the admin panel, **Monthly performance evaluation figures** (under the tracker) builds the month's attendance, hours and report figures from the logs. Add the ratings and comments, paste it into the member's workspace file, and seal.
- The admin panel's **Member workspaces** section shows every member's workspace on separate tabs, with Email / Call / WhatsApp / Facebook / Google Meet shortcuts for each.

## Temporary access (1-day passwords)

The admin panel's **Temporary access** section creates a strong temporary password: 16 characters with at least one uppercase letter, lowercase letter, number and symbol.

- **Who:** a member (e.g. Anita) or the admin panel itself.
- **How long:** 1 day by default; 12, 6 or 2 hours are also offered.
- **Shown once:** the password appears only once, with Copy and WhatsApp buttons.
- **Member access:** it logs in like the member's own password and also opens her private workspace. The workspace key is wrapped for it, which needs the admin to be logged in with the real passcode.
- **Admin access:** it opens the admin panel and the member workspaces. It cannot create further temporary passwords.
- **Expiry:** after the time is up, login refuses it ("This temporary password has expired"), and an open session ends by itself.
- **Publishing:** entries are stored in `data/temp-access.json`, holding only hashes and wrapped keys, never passwords.
  - Connect GitHub once in the panel (a fine-grained token for this repo with **Contents: Read and write**, kept only in that browser). New temporary passwords and revocations are then published automatically and work 1–2 minutes later.
  - Without a token, the panel shows the entry to add by hand.
- **Clean-up:** the GitHub Actions workflow `.github/workflows/expire-temp-access.yml` runs `tools/expire_temp_access.py` every 30 minutes and removes expired entries. It can also be run by hand from the repository's Actions tab.
- **Note:** because `data/temp-access.json` is public and kept in git history, a temporary password stays able to decrypt the workspace *as it was* while that entry existed. Re-run `tools/seal_workspaces.py` after sensitive temporary access to rotate the workspace keys.

## Restricted admin panel

The RA work tracker lives on a separate admin page that is not linked anywhere, not in the sitemap and marked `noindex`. Its address and passcode are kept in `~/.config/sigmah-lab/admin-access.txt` on the admin's computer, not in this repo.

- The passcode is checked against a salted PBKDF2-SHA-256 hash (600,000 rounds) in `js/admin.js`, so guessing it from the public hash is impractical. After 5 wrong attempts the form locks for a growing time.
- The admin session lives in `sessionStorage`: it ends when the browser closes or after 30 minutes without activity, and **Log out** ends it at once.
- To change the passcode: `python3 tools/set_admin_passcode.py` (or `--choose` to type your own), then commit and push `js/admin.js`.
- Limits: this is a static site in a public repo, so the page address can be found by reading the repo. What protects the tracker is the passcode, plus the fact that all tracker data stays in the admin's own browser and is never published.

## Preview locally

```bash
python3 -m http.server 8769
```

Then open http://127.0.0.1:8769/.
