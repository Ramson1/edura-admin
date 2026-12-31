# EDURA Admin Portal

The administrative portal for **EDURA** — students, staff, classes, fees,
attendance, results, CBT, enquiries, inventory, messages, settings and audit
logs.

## Stack

- Next.js (App Router) + React
- Supabase (project `lppvrvtifbnwjbmqpmac`)
- Gmail SMTP for outgoing mail
- Bootstrap / custom EDURA blue theme

## Run

```bash
npm install
npm run dev      # http://localhost:3200
```

The dev server is on port `3200` and serves the `EDURA` title. Never identify a
server by remembered port — `next dev` picks another port when 3200 is busy;
check the served `<title>`.

## Environment

Copy values from `.env.example` into `.env` (gitignored):

- `NEXT_PUBLIC_SUPABASE_URL=https://lppvrvtifbnwjbmqpmac.supabase.co`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only)
- `GMAIL_USER`, `GMAIL_APP_PASSWORD` (16-character Google app password)
- optional `NEXT_PUBLIC_RESULT_EMAIL_RECIPIENTS`

## Key areas

| Path | Purpose |
|---|---|
| `app/home` | dashboard |
| `app/student`, `app/full_student` | student records |
| `app/result`, `app/midterm_result`, `app/resultCardComponent` | results & cards |
| `app/cbt`, `app/CBTQuestions`, `app/CBTHome` | CBT exams & question bank |
| `app/attendance`, `app/staff_attendance` | attendance registers |
| `app/payments`, `app/class_payment`, `app/termly_fees` | fees & payments |
| `app/enquiries`, `app/messages` | communication |
| `app/setting` | school settings (`edura_settings`) |
| `app/inventory` | inventory management |
| `app/api/send-email` | branded Gmail relay |

## Branding

- `edura_settings.schoolname` fallback is `EDURA`.
- Sender display name is the school name; subjects are prefixed `[EDURA]` when
  the school name is absent; bodies get a `— EDURA` footer when needed.
- Theme preference uses `localStorage` key `edura-theme`.
- Storage buckets: `edura_setting`, `edura_passport`, `edura_staff_passport`,
  `edura_cbt`, `edura_images`.
- Logos and icons derive from `../brand/edura-logo-master.png` via
  `node ../tools/rebrand-assets.mjs`.

## Database

Provision the Supabase project from `../db/` in the order documented in
`../db/README.md` (01 schema → 02 RLS → 00 indexes → 03 storage → 04 seed).
