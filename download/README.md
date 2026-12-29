# DreamCraft Christian Institute — LMS Source Code

This folder contains the downloadable, ready-to-run source code bundle for the DreamCraft Christian Institute Learning Management System.

## Files

- `dreamcraft-lms.zip` — Complete project source (excludes `node_modules`, `.next`, database files, and build artifacts)

## How to Run

1. Extract `dreamcraft-lms.zip` (it contains a `my-project/` folder).
2. Open a terminal in the extracted `my-project/` folder.
3. Install dependencies:
   ```bash
   bun install
   ```
4. Create the database:
   ```bash
   bun run db:push
   ```
5. (Optional) Seed demo data:
   ```bash
   bun run db:seed
   ```
6. Start the dev server:
   ```bash
   bun run dev
   ```
   The app runs on http://localhost:3000

## What's New in This Build

- **Admin Live Chat tab** — view live stats, browse chat sessions, read message threads, reply to visitors, assign an instructor, close sessions (auto-refreshes every 4s).
- **Live Chat Widget toggle** — admins can enable/disable the public live chat widget from Settings.
- **Website Theme editor** — admins can change the entire site's colour scheme from Settings (6 presets + custom colour pickers, applies site-wide instantly).
- **Settings placeholder fix** — all website content + general settings fields now show their current/default editable values.
- **Multi-language translation system** — user preferred language, page translator, language switcher.
- **Public Live Chat widget** — visitor ↔ admin/instructor real-time messaging.
- **WhatsApp contact widget**.
- **External Chatbot / Live Chat Embed Code** — admins can paste any third-party chat snippet (Tawk.to, Intercom, Crisp, Tidio, HubSpot) into Settings; it appears on all public pages. Independently toggle chatbot, live chat, and WhatsApp.
- **URL-based page persistence (hash routing)** — navigating updates the URL (`/#courses`, `/#about`, `/#course-detail?courseId=...`). Refresh and custom-domain deep links keep the user on the same page; browser back/forward works.
- **Session persistence** — admin, instructor, and student logins survive a browser refresh (localStorage), so every user stays logged in and on their page.
- **Store menu button** — admin configures an external store URL in Settings; visitors click "Store" in the menu to open it in a new tab.
- **Faculty / Team Members page** — admin uploads a photo + bio for each member; a "Meet Our Faculty" button on the About page opens a public team page (`/#faculty`).

## Tech Stack

- Next.js 16 (App Router, Turbopack)
- TypeScript 5
- Tailwind CSS 4 + shadcn/ui (New York)
- Prisma ORM with SQLite
- Zustand (client state) + TanStack Query (server state)
- jsPDF (server-side certificate generation)

See the in-project `README.md` for full documentation.

© DreamCraft Christian Institute
