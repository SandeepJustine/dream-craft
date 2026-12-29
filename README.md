# DreamCraft Christian Institute — LMS

A comprehensive Learning Management System for DreamCraft Christian Institute, built with Next.js 16, TypeScript, Prisma (SQLite), and shadcn/ui.

## Features

- Role-based access: **Student**, **Instructor**, **Admin**
- Course catalog with 4 categories: Life Coaching, Leadership, Ministry, Management
- 9 lesson content types (video, text, image, quiz, assignment, etc.)
- Quiz engine with auto-grading and letter grades
- Certificate of Completion (auto-issued on course completion)
- Official credential paths: Certificate in Ministry, Diploma in Ministry, Degree in Ministry, Certificate in Life Coaching
- Beautiful branded certificate PDF generation with faint logo watermark (jsPDF)
- Public certificate verification on the homepage (search by name or certificate number)
- Donations (Bank Transfer, Airtel Money, TNM Mpamba) with USD→MWK conversion ($1 = MK 1,750)
- Admin↔Instructor and Instructor↔Student messaging
- Course forums, live classes, library, appointments
- Newsletter subscription + popup
- **Public Live Chat widget** (visitor ↔ admin/instructor real-time messaging)
- **Admin Live Chat management** (view/reply to sessions, assign instructors, close sessions, live stats)
- **Live Chat on/off toggle** in admin Settings (enable/disable the public widget)
- **Website Theme editor** in admin Settings (6 presets + custom colour pickers, applies site-wide instantly)
- **Multi-language translation system** (Google Translate integration, user preferred language, page translator)
- **WhatsApp contact widget**
- **External chatbot / live chat embed code** (paste any third-party snippet — Tawk.to, Intercom, Crisp, Tidio, etc. — and it appears on all pages)
- **Store menu button** — admin configures an external store URL in Settings; visitors click "Store" in the menu to open it in a new tab
- **Faculty / Team Members page** — admin uploads a photo + bio for each member; a "Meet Our Faculty" button on the About page opens a public team page
- **Session persistence** — admin, instructor, and student logins survive a browser refresh (stored in localStorage), so every user stays on their page
- Dark/Light mode with brand colours (Dark Brown, Golden Brown, Cream)
- Admin Settings show current/default editable values (no more empty placeholders)
- Responsive design with sticky footer

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **Language**: TypeScript 5
- **Styling**: Tailwind CSS 4 + shadcn/ui (New York)
- **Database**: Prisma ORM with SQLite
- **Fonts**: Playfair Display (headings) + Lora (taglines) via next/font
- **PDF**: jsPDF (server-side certificate generation)
- **State**: Zustand (client) + TanStack Query (server)

## Getting Started

### 1. Install dependencies

```bash
bun install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env to point DATABASE_URL at your desired SQLite location
```

### 3. Set up the database

```bash
bun run db:push    # Create tables from prisma/schema.prisma
bun run db:seed    # (optional) Seed demo data
```

### 4. Run the dev server

```bash
bun run dev
```

The app runs on http://localhost:3000

## Default Admin Login

After seeding, an admin account is created. Check `prisma/seed.ts` for the default credentials.

## Project Structure

```
prisma/
  schema.prisma      # Database models
  seed.ts            # Demo data seeder
public/
  logo.png           # Institute crest (used as certificate watermark)
  hero-image.png     # Homepage hero background
src/
  app/
    api/             # API routes (auth, courses, certificates, etc.)
    globals.css      # Tailwind + brand colour variables
    layout.tsx       # Root layout (fonts, theme provider)
    page.tsx         # Main page router (single-route SPA)
  components/
    lms/             # All LMS UI components
    ui/              # shadcn/ui primitives
  lib/
    db.ts            # Prisma client
    store.ts         # Zustand store
    grading.ts       # Grade calculation helpers
    email.ts         # Email helpers
    notifications.ts # Notification helpers
    utils.ts         # cn() helper
  hooks/             # React hooks
```

## Brand Identity

- **Dark Brown** `#4A1E1E` — primary
- **Golden Brown** `#C19A6B` — accent
- **Cream** `#F5F0E6` — background
- Serif fonts: Playfair Display (headings) + Lora (taglines)

## Linting

```bash
bun run lint
```

## Notes

- The certificate PDF is generated server-side via jsPDF. The faint logo watermark uses `public/logo.png` at 12% opacity behind the text.
- Certificate verification is public (no login required) and only exposes: Full Name, Certificate Type, Issued Date, and Certificate Number.
- The seal section on the certificate is intentionally blank until an admin uploads a seal image via Settings.

## Latest Developments

- **Admin Live Chat tab**: Admins can view live stats (total/waiting/active/closed), browse chat sessions, read full message threads, reply to visitors, assign an instructor via dropdown, and close sessions. Auto-refreshes every 4 seconds (pauses during in-flight replies).
- **Live Chat Widget toggle**: Admins can enable/disable the public live chat widget from Settings. When OFF, the widget disappears from the website; defaults to ON.
- **Website Theme editor**: Admins can change the entire site's colour scheme from Settings — 6 curated presets (DreamCraft Brand, Royal Purple, Forest Grace, Crimson Faith, Midnight Blue, Sunrise Hope) plus custom hex colour pickers for primary/accent/background. Changes apply site-wide immediately and persist via the `ThemeApplier` component.
- **Settings placeholder fix**: All website content + general settings fields now show their current/default values as editable text instead of empty boxes with grey placeholder hints.
- **Multi-language system**: Users can set a preferred language; the `PageTranslator` translates page content via Google Translate, and the `LanguageSwitcher` lets users pick from supported languages.
- **Live Chat models restored**: The `LiveChatSession` and `LiveChatMessage` Prisma models are present and the public live chat widget works end-to-end.
- **External Chatbot / Live Chat Embed Code (Code Snippet)**: Admins can paste the embed code from any third-party chat service (Tawk.to, Intercom, Crisp, Tidio, HubSpot, etc.) into a dedicated Settings card. Once enabled, the snippet is injected on every public page so the external widget appears site-wide. The admin can independently toggle the external embed, the built-in Live Chat, and the WhatsApp widget — using whichever combination of chatbot, live chat, and WhatsApp they wish. Includes a chat-type label (Chatbot / Live Chat / Other) and a security warning.
- **URL-based page persistence (hash routing)**: Navigating to Courses, About, Donate, a course detail, etc. now updates the URL (e.g. `/#courses`, `/#about`, `/#course-detail?courseId=abc`). Refreshing the browser — or visiting a custom domain via a shared link — keeps the user on the same page instead of reverting to home. Browser back/forward buttons work correctly, and deep links (e.g. `example.com/#donate`) load the right page directly.
- **Session persistence across refresh**: Admin, instructor, and student logins are now saved to `localStorage`, so refreshing the browser on any page (including protected pages like the admin dashboard, instructor dashboard, or student lesson player) keeps the user logged in and on the same page. Previously a refresh would lose the session and bounce the user back to home/login.
- **Store menu button**: A "Store" button now appears in the website menu (both desktop and mobile). The admin pastes an external store URL (e.g. a Shopify link) into Settings → "Store Link" card; when visitors click Store, the link opens in a new tab.
- **Faculty & Team Members page**: A new public page at `/#faculty` displays the institute's faculty/team members in a card grid (photo, name, title, bio). A "Meet Our Faculty" CTA section was added to the About page (after Core Values) with a button that opens the faculty page. Admins manage members from Settings → "Faculty & Team Members" card: add/edit/delete members, upload a photo, write a short bio, and set display order.

## Distribution

The full, ready-to-run source code is bundled in:

- `public/dreamcraft-lms-full-code.zip` — complete project source (excludes `node_modules`, `.next`, database files, and build artifacts)
- `download/dreamcraft-lms.zip` — identical copy for the download endpoint

After extracting, run `bun install`, `bun run db:push`, then `bun run dev`.

© DreamCraft Christian Institute
