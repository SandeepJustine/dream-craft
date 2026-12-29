# DreamCraft Christian Institute — Setup & Deployment Guide

A complete, production-ready Next.js LMS for a Christian Bible college.
This guide gets the app running on any server from the ZIP.

---

## 1. Prerequisites

- **Node.js 18+** (or **Bun** — recommended, faster)
- **SQLite** (no separate database server needed — the DB is a local file)

Install Bun (optional but recommended):
```bash
curl -fsSL https://bun.sh/install | bash
```

---

## 2. Install dependencies

From the project root:
```bash
bun install
# — or, with npm —
npm install
```

---

## 3. Configure environment

Copy the example env file:
```bash
cp .env.example .env
```

The default `DATABASE_URL="file:./db/custom.db"` works out of the box — the
`db/` folder and a pre-seeded `custom.db` (with courses, users, and content)
are included in the ZIP. If you want a fresh database, delete `db/custom.db`
and run `bun run db:push` (step 4).

---

## 4. Set up the database

The ZIP ships with a pre-populated SQLite database (`db/custom.db`) containing
all courses, modules, lessons, and demo users. To use it as-is, skip to step 5.

To recreate the schema from scratch (fresh database):
```bash
bun run db:push      # creates tables from prisma/schema.prisma
bun run db:seed      # (optional) loads demo courses + users from prisma/seed.ts
```

**Demo accounts** (pre-seeded):
| Role        | Email                      | Password   |
|-------------|----------------------------|------------|
| Student     | student@dreamcraft.org     | demo123    |
| Instructor  | instructor@dreamcraft.org  | demo123    |
| Admin       | admin@dreamcraft.org       | admin123   |

---

## 5. Run the development server

```bash
bun run dev
# — or —
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## 6. Production build (optional)

```bash
bun run build
bun run start
```

---

## 7. Features included in this build

- **Courses & Lessons** — video, audio, PDF, webbook, slides, and text lessons
- **PDF Viewer** — auto-loads Google Drive links and direct PDF URLs inline
- **Webbook Viewer** — contained, interactive sandboxed iframe for external books
- **Slides Viewer** — Google Slides, SlideShare, Prezi, and direct PPTX embeds
- **Video Player** — YouTube, Vimeo, Google Drive, and direct video files
- **Quizzes & Assignments** — graded assessments with certificate eligibility
- **Certificates** — auto-generated PDF certificates with verification system
- **Multi-language translation** — 9 languages (English, Chichewa, French,
  Spanish, Portuguese, Swahili, Arabic, Chinese, German) via the **public
  Google Translate API** — NO API KEY REQUIRED, works on any server
- **Forums & Live Chat** — student-to-instructor and peer discussion
- **Admin Dashboard** — manage users, courses, settings, and site content
- **Instructor Dashboard** — build courses, modules, lessons, and assignments
- **Donation & Store** — integrated giving and merchandise pages
- **Application Form** — student admissions workflow
- **Dark mode** — full light/dark theme support
- **Responsive** — mobile-first, works on all devices

---

## 8. Tech stack

- **Next.js 16** (App Router) + **TypeScript 5**
- **Prisma ORM** + **SQLite**
- **Tailwind CSS 4** + **shadcn/ui** component library
- **Zustand** (client state) + **TanStack Query** (server state)
- **NextAuth.js v4** available (the app uses a custom hash-based auth)

---

## 9. Translation feature (important)

Translation uses the **public Google Translate endpoint**
(`translate.googleapis.com/translate_a/single`). It requires **NO API KEY**
and works on any server. The translation backend lives in:
- `src/lib/translate.ts` — Google Translate helper
- `src/app/api/translate/route.ts` — single-text translation
- `src/app/api/translate/batch/route.ts` — batch translation (for full-page translation)

Users switch languages via the "Site language" button in the navbar.

---

## 10. Notes

- The `dev.log` and `worklog.md` files are excluded from the ZIP (internal dev artifacts).
- `node_modules/` and `.next/` are excluded — run `bun install` to recreate them.
- The SQLite database (`db/custom.db`) IS included so you have all the existing
  courses, lessons, and users ready to go. Delete it and run `bun run db:push`
  if you want a completely fresh install.

Enjoy! 🙏
