# Sigmah Research Lab

One-page site for the lab: research areas, publications, team (including Team HAVEN volunteers), and member/admin views.

- **Live:** https://sigmahlab.github.io/sigmahlab/
- **Accent:** indigo `#3D3A8F`

## Privacy

The public page shows only name, role, university, skills and GitHub link for each person. No emails, phone numbers or chat IDs go on the site.

## Member / Admin login

The login is **client-side only** (passcode hashes in the page, session in `localStorage`). It keeps casual visitors out of the dashboard views but is not real security: anyone who reads the page code can open them. Nothing private is stored in the code.

- The RA Work Tracker keeps logged hours and the hourly rate **only in the admin's browser** (`localStorage`). They are never published and don't sync between devices.
- To change a passcode, replace its SHA-256 hash in `HASH` in `index.html` (`printf %s 'new-code' | sha256sum`).

## Preview

```bash
python3 -m http.server 8769
```
