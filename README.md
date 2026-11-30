# Sigmah Research Lab

One-page site for the lab: research areas, publications, team (including Team HAVEN volunteers), and member/admin views.

- **Live:** https://sigmahlab.github.io/sigmahlab/
- **Accent:** indigo `#3D3A8F`

## Privacy

The team is on its own view (`#team`, linked from the footer and "Work with us"), not on the home page. It shows only name, role, university, skills and GitHub link for each person. No personal emails, phone numbers or chat IDs go on the site; the only address shown is the lab's own `sigmahresearchlab@outlook.com`.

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
