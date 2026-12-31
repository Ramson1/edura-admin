# EDURA security note — exposed Gmail app password

An earlier version of this repository committed a Gmail app password in
`.env.local.example` and referenced it in older setup notes. The template has
been sanitized, but the value may still exist in git history and must be treated
as exposed.

## What to do

1. **Revoke the old app password** — Google Account → Security → App passwords
   (https://myaccount.google.com/apppasswords). Delete the password created for
   the earlier school name.
2. **Generate a new app password** — name it `EDURA Production 2026`.
3. **Update the environment variable** — set `GMAIL_APP_PASSWORD` in every
   deployed portal (admin, staff, website) and in local `.env` files. Never
   commit a real value; keep `.env*` gitignored.
4. **Clean git history** if the secret was ever pushed — remove
   `.env.local.example` from history with `git filter-repo` or BFG, then force
   push.
5. **Review Gmail activity** — check recent security activity, sent mail,
   filters and forwarding rules for anything you did not authorize.

## Prevent repeats

- Keep real credentials only in local `.env` files and deployment dashboards.
- Commit only `.env.example` templates with placeholder values.
- Run a secret scan before pushing (the repository is private and gitignored
  env files are excluded from the bundle).

The EDURA email routes read `GMAIL_USER` and `GMAIL_APP_PASSWORD` from the
environment. A Gmail app password is the 16-character password generated at
https://myaccount.google.com/apppasswords, not the account password.
