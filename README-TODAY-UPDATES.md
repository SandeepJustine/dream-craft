# DreamCraft LMS — All Today's Updates Patch

**Date:** 2026-11-17 (latest patch — see sections 0 / 0.0 / 0.0.0 below)
**Scope:** Rolling patch — every recent update, from the newest to the oldest
**Database impact:** NONE — no schema changes, no migrations needed

---

## 0.0.0 FIX — Zip patch downloads from the preview menu (2026-11-17)

**Symptom:** clicking `dreamcraft-lms-today-updates.zip` (or any patch zip) in
the preview menu panel did nothing, and the download button reported
"Failed to download".

**What was fixed:**

1. The app server had stopped running (it was serving fine earlier, then the
   process died) — with nothing listening on port 3000 the preview panel could
   not fetch the file at all, which is exactly why the download button said
   "Failed to download". The server is running again and all files serve
   HTTP 200.
2. A new `src/proxy.ts` (Next.js 16 proxy — the successor of middleware.ts)
   now forces `Content-Disposition: attachment` on every `*.zip` response, so
   browsers always trigger a real download instead of trying to open the file
   in the preview frame. Verified: `curl -I /dreamcraft-lms-today-updates.zip`
   returns `200`, `application/zip`, `Content-Disposition: attachment`,
   correct `Content-Length`.

**If downloads still fail after this patch:** the sandbox dev server may have
stopped again — restart it (or just reload the preview panel; if the app home
page loads, the zips will download).

**Files for this fix:**

| File | What it does |
|------|--------------|
| `src/proxy.ts` | **NEW** — adds `Content-Disposition: attachment` to every `*.zip` response (download guarantee) |

---

## 0.0 HOTFIX — Raw `:::align{align="justify"}` text showing on the course page (2026-11-12)

**If your course page prints the description as raw text like
`:::align{align="justify"} **Course Title** provides a deliberate synthesis…`
(with visible asterisks and colon-markers instead of bold, justified
paragraphs) — this hotfix repairs it. You do NOT need to re-paste or re-edit
your description; once the files below are replaced, the existing stored
description renders correctly.**

**Why it happened:** two separate problems combined.

1. The deployment's rendering components were outdated — the course page was
   printing the description as plain text instead of running the markdown
   renderer (`<RichTextView />`), so every `**bold**` and every alignment
   marker showed verbatim.
2. Descriptions prepared in Word/Google Docs often carry the alignment markers
   glued into the middle of paragraphs (hand-typed or copied from a broken
   render). Even a correct renderer printed those markers, because glued
   markers are not valid markdown directive syntax.

**What this hotfix does:**

- A new `normalizeAlignMarkers()` repair pass (shared by the editor AND every
  viewer) detects hand-typed / pasted `:::align{align=…}` markers and stray
  `:::` closers glued into text and rewrites them into proper sequential
  markdown directive blocks — so the alignment actually applies and no raw
  syntax is ever printed.
- The repair is a perfect fixpoint: well-formed editor content is returned
  byte-identical (no editor churn or cursor jumps), Bible references
  (`Mt 5:16`), URLs (`file:///a`) and other directive fences (`:::info`) are
  untouched.
- When you open the course for editing, the editor now shows the healed
  content (real justified paragraphs, no visible markers).

**Files to replace for this hotfix:**

| File | What it does |
|------|--------------|
| `src/components/lms/rich-text/normalizeAlign.ts` | **NEW** — the marker repair pass |
| `src/components/lms/RichTextView.tsx` | Runs the repair before rendering (also renders alignment, bold, headings…) |
| `src/components/lms/RichTextEditor.tsx` | Runs the repair when loading content into the editor |
| `src/components/lms/rich-text/alignment.tsx` + `rich-text/MdxEditorInner.tsx` | The alignment plugin + editor wiring (from section 0) |
| `src/components/lms/CourseDetail.tsx` | Course page — make sure it renders the description through `<RichTextView content={course.description} />`, not plain text |
| `src/app/globals.css` | `.md-align-*` viewer classes + editor button styles |

Browser-verified (Nov 12): a course description stuffed with glued markers and
raw asterisks now renders as three justified, bold paragraphs on the course
page with zero visible markers; the Edit dialog shows healed aligned
paragraphs; re-saving keeps everything clean.

---

## 0. LATEST — Paragraph Alignment (Justify) in the Rich Text Editor (2026-11-12)

The text formatting toolbar (used in forum posts, replies, announcements and
course / module / quiz descriptions) now includes the four **paragraph
alignment buttons**: Align Left · Align Center · Align Right · **Justify**.

| What | How |
|------|-----|
| **Where the buttons are** | In every rich-text toolbar, between the lists/table group and the image button — four icons: left-aligned lines, centered, right-aligned, evenly spread (justify) |
| **How to use** | Put the cursor in a paragraph (or select several) and click an alignment button — the change applies instantly in the editor, and the active button is highlighted |
| **Storage format** | Saved as safe markdown directives, e.g. `:::align{align="justify"} … :::` — plain markdown, portable, no raw HTML required |
| **Rendering** | Every reader surface (forums, announcements, course pages, quiz intros) shows the aligned paragraphs via `<RichTextView />` |

**Files in this update:**

| File | What changed |
|------|--------------|
| `src/components/lms/rich-text/alignment.tsx` | **NEW** — custom MDXEditor plugin: toolbar buttons + markdown round-trip |
| `src/components/lms/rich-text/MdxEditorInner.tsx` | Registers the alignment plugin + toolbar buttons |
| `src/components/lms/RichTextEditor.tsx` | Public editor shell (unchanged API) |
| `src/components/lms/RichTextView.tsx` | Renders `:::align` directives as aligned divs (XSS-safe) |
| `src/app/globals.css` | Editor button styling + `.md-align-{left,center,right,justify}` viewer classes |
| `src/app/api/upload/route.ts` | **RESTORED** — the Nov 9 cleanup commit accidentally deleted it; inline images in the editor / avatar uploads were 404 since then. Back now, verified end-to-end. |

**Also included for the hero carousel:** `public/hero-image.png`,
`public/hero-online.png`, `public/hero-mentoring.png`,
`public/hero-graduation.png` — the four images the homepage carousel cycles
through (they were missing from the previous patch, which could leave the
carousel showing empty slides).

**Editor browser-verified (Nov 12):** alignment buttons render, Justify
applies `text-align: justify`, active-state toggles, markdown saves as
`:::align{align="justify"}`, forum thread renders aligned for readers, and
image uploads return working URLs again.

---

## 0.1 Previous update — Drag & drop builder, hero carousel, forum formatting (2026-11-09)

Shipped in the previous zip: grab-and-move questions / answers / quizzes
(including moving a quiz between modules or promoting it to Final Exam),
4-slide homepage hero carousel with crossfade + Ken Burns animation, and the
forum composers upgraded to the same rich-text editor as descriptions and
announcements. See the feature notes below for details of the individual
sub-systems.

---

## What's Inside This Zip

This patch bundles ALL updates made today into one downloadable file.

### 1. Registration Form — Course Dropdown FIXED (NEW)

**Root cause fixed:** The "Course of Interest" dropdown on the Apply Now
registration form had **8 hardcoded dummy course names** (e.g. "Introduction to
Christian Leadership", "Biblical Foundations"). When instructors added new real
courses via the Instructor Dashboard, those courses NEVER appeared in the dropdown
— applicants could only choose from the 8 hardcoded dummy options.

**The fix:** The dropdown now **fetches ALL real courses from the database**
via `/api/courses` on page load. Every course an instructor creates instantly
appears as a selectable option. Courses are sorted alphabetically and show
their category in parentheses. Loading and empty states are handled gracefully.

### 2. Profile Photo — FIXED & ENHANCED

**Root cause fixed:** The `/api/upload` route file was missing from the codebase — that's
why uploaded photos never showed. Restored the file, and rewrote the `UserAvatar`
component to use a **plain `<img>` tag** with explicit `onLoad`/`onError` tracking
instead of Radix UI's `AvatarImage` (whose internal loading-status state can get
"stuck" showing initials after an upload).

| Feature | Details |
|---------|---------|
| **Upload Photo** | Works from laptop, phone, or tablet for ALL roles (student, instructor, admin) |
| **Use Link** | Paste a Google Drive share link, Dropbox link, or any direct image URL — with live preview |
| **Remove** | Remove your photo and return to the initials avatar |
| **Photos display everywhere** | Navbar, Profile, Admin Dashboard, Instructor Dashboard — via the new resilient `UserAvatar` component |

### 3. Night Vision (Dark Mode) Theme Customisation (NEW)

The admin Settings → Website Theme section now lets you customise the dark
mode colours independently from the light mode — exactly like the light side.
Pick a preset (each ships with tuned dark colours) or use the three dark-mode
colour pickers (Dark Primary, Dark Accent, Dark Background) with live preview.

### 4. SEO Settings for All Pages (NEW)

Admin Settings → SEO Settings card — configure search engine optimisation
for the entire site without touching code:

- **SEO Title** — shown in browser tabs and as the blue link in Google results (with char counter)
- **Short Search Description** — the grey text under your link in search results (with char counter)
- **Search Word Tags (Keywords)** — comma-separated search keywords
- **Open Graph Image** — image shown when your site is shared on social media
- **Canonical URL** — site base URL for canonical links
- **Robots** — index/follow control (dropdown: index,follow / noindex,follow / etc.)
- **Author** — author/site name meta tag
- **Twitter Card Type** — summary_large_image / summary / app / player
- **Google Search Console Verification** — paste the verification code
- **JSON-LD Structured Data** — Schema.org for rich search results
- **Google Search Preview** — live preview of how your site appears in Google results
- **Per-Page SEO Overrides** — set custom title + description for each public page (Homepage, About, Courses, Apply, Donate, Doctrine, Library) that overrides the global defaults

The `SEOApplier` component injects all these as `<meta>` tags into the document
`<head>` at runtime — on every page load and on window focus (after admin saves).
Per-page overrides are automatically applied based on the current URL path.

### 6. Library — Full EDIT + DELETE Management

Admins and instructors now have full control over every library resource:

| Action | How |
|--------|-----|
| **✏️ EDIT** | Click the pencil icon on any card → pre-filled edit dialog (all fields: title, description, type, author, URL, cover image, course) → Save Changes → card updates instantly |
| **🗑️ DELETE** | Click the trash icon → confirmation dialog → permanently removed |
| **Permission enforcement** | Both edit AND delete require admin/instructor role (server-side check). Students get 403. |
| **"Added by" badge** | Each card shows who uploaded the resource (admin/instructor view only) |

### 7. Course Access Control — "Allow Free Preview" (INCLUDED)

**By default, ALL course curriculum (lessons + quizzes + exams) is LOCKED for
un-enrolled users.** Un-enrolled users can SEE the curriculum list (read-only)
but cannot open any lesson, quiz, or exam — they get a toast: "This lesson is
locked. Enroll in this course to access it."

**The instructor can toggle "Allow free preview" per course** to let
un-enrolled users browse lessons (quizzes/exams still require enrollment):

| File | What it does |
|------|--------------|
| `prisma/schema.prisma` | `previewAllowed Boolean @default(false)` on the Course model. **Requires `bun run db:push` after copying.** |
| `src/app/api/courses/route.ts` | `create` + `update` actions accept + persist `previewAllowed`. GET list returns it. |
| `src/components/lms/CourseDetail.tsx` | Access gate: `canAccessCurriculum = isEnrolled \|\| previewAllowed \|\| isInstructorOrAdmin`. Lock icons on curriculum items. "Locked — enroll to access" badge. Click handlers blocked when locked. |
| `src/components/lms/LessonPlayer.tsx` | Defensive gate for direct URL access: `canAccessLesson = !!enrollmentId \|\| !!course.previewAllowed \|\| isInstructorOrAdmin`. Renders a "This lesson is locked" screen if not allowed. |
| `src/components/lms/InstructorDashboard.tsx` | "Allow free preview (un-enrolled users can browse lessons)" toggle (Switch with Eye icon) in BOTH Create Course and Edit Course dialogs. |

**⚠️ This feature requires a database migration:** After copying the files, run:
```bash
bun run db:push
```
This adds the `previewAllowed` column to the Course table. All existing courses
default to `previewAllowed = false` (locked). No data is lost.

### 8. Instructor & Admin Access (INCLUDED)

| Feature | File |
|---------|------|
| **Auto-enroll instructors** in courses they create | `src/app/api/courses/route.ts` (auto-creates an Enrollment record on course create) |
| **Admin inherits instructor rights** — admin can open the Instructor Portal, see All Courses, create/edit/delete any course | `src/components/lms/InstructorDashboard.tsx` (access check accepts admin role) + `src/app/api/instructor/route.ts` (`adminViewAll` override) |
| **Instructor + Admin Student View** — can browse ANY course's curriculum in Student View (no lock screen) | `src/components/lms/CourseDetail.tsx` (Student View bypass + "Instructor/Admin · Student View" badge) |
| **Navbar "Instructor Portal" link** shown to admins too | `src/components/lms/Navbar.tsx` |
| **Backfill script** — retroactively enrolls existing courses' instructors | `scripts/auto-enroll-instructors.ts` (run: `bun run scripts/auto-enroll-instructors.ts --apply`) |
| `src/components/lms/LiveClassRoom.tsx` | **NEW** — Full-screen WebRTC video room with mic/camera/screen-share/hand-raise/chat/participants/pin/leave controls. |
| `src/components/lms/LiveClassesPage.tsx` | **UPDATED** — Join button now checks enrollment + opens the in-app LiveClassRoom. |
| `src/app/api/live-classes/route.ts` | **UPDATED** — New `check-access` action (enrollment-based access control). |
| `mini-services/live-class-signaling/` | **NEW** — Socket.IO signaling server (port 3003) for WebRTC. |

### 9. Live Class Video Room — Google Meet / Zoom Style (NEW)

A full in-app WebRTC video room for live classes — no external meeting links
needed. When an instructor schedules a live class, enrolled students click
"Join Class" and enter a full-screen video room right inside the LMS.

**Features:**
- 🎥 **Real-time video + audio** (WebRTC mesh topology, up to ~8 participants)
- 🎤 **Mute / unmute** microphone
- 📹 **Camera on / off** toggle (starts off for privacy)
- 🖥️ **Screen share** (replaces camera feed, auto-spotlights the sharer)
- ✋ **Hand raise** (animated indicator + toast notification to others)
- 💬 **In-room chat** (side panel with message history + timestamps)
- 👥 **Participants list** (shows everyone's media state + hand-raise status)
- 📌 **Pin / spotlight** a participant (click any tile to pin)
- 🔗 **Copy room link** (shareable URL with the room ID)
- 📱 **Fully responsive** (mobile controls, no horizontal scroll)
- 🔒 **Enrollment-based access** — only enrolled students + the instructor +
  admins can join. Non-enrolled users get a 403 error.

**Architecture:**
- `mini-services/live-class-signaling/` — a Socket.IO signaling server on port
  3003. Handles room management, SDP offer/answer exchange, ICE candidates,
  chat relay, and media-state broadcasts. Does NOT relay media (peers connect
  directly P2P after signaling).
- `src/components/lms/LiveClassRoom.tsx` — the full-screen video room component
  with all controls (mic, camera, screen share, hand raise, chat, participants,
  pin, leave).
- `src/components/lms/LiveClassesPage.tsx` — the Join button now checks
  enrollment via the API, then opens the LiveClassRoom (instead of opening an
  external meeting URL).
- `src/app/api/live-classes/route.ts` — new `check-access` action verifies
  enrollment (or instructor/admin role) before allowing join.

**⚠️ Setup required:**
1. Install the frontend dependency: `bun add socket.io-client`
2. Install + start the signaling server:
   ```bash
   cd mini-services/live-class-signaling
   bun install
   bun run dev   # starts on port 3003
   ```
3. The signaling server must be running whenever live classes are in use.

---

## Files in This Patch

| File | Purpose |
|------|---------|
| `src/components/lms/ApplyPage.tsx` | **UPDATED** — Course dropdown fetches ALL real courses from `/api/courses` instead of 8 hardcoded dummy names. |
| `src/app/api/upload/route.ts` | **RESTORED** — was missing (root cause of avatar upload bug). Handles file uploads from laptop/phone. |
| `src/components/lms/UserAvatar.tsx` | **NEW** — resilient avatar renderer with plain `<img>` + onLoad/onError + Google Drive/Dropbox link normalisation. |
| `src/components/lms/ProfilePage.tsx` | **UPDATED** — Upload Photo + Use Link (live preview) + Remove buttons, toast feedback. |
| `src/components/lms/LibraryPage.tsx` | **UPDATED** — Edit dialog (all fields) + edit/delete buttons on cards + "Added by" badges. |
| `src/app/api/library/route.ts` | **UPDATED** — update + delete actions both require admin/instructor role (403 for students). |
| `src/components/lms/Navbar.tsx` | **UPDATED** — uses UserAvatar (photos display in navbar) + Instructor Portal link for admins. |
| `src/components/lms/AdminDashboard.tsx` | **UPDATED** — uses UserAvatar + dark mode theme customisation + SEO Settings card. |
| `src/components/lms/InstructorDashboard.tsx` | **UPDATED** — uses UserAvatar + auto-grow textareas + wider lesson editor dialog + "Allow free preview" toggle. |
| `src/components/lms/ThemeApplier.tsx` | **NEW** — applies light + dark theme colours via unified style tag (fixes CSS specificity bug). |
| `src/components/lms/SEOApplier.tsx` | **NEW** — injects SEO meta tags into `<head>` on all pages (title, description, keywords, OG, Twitter Card, canonical, robots, JSON-LD, per-page overrides). |
| `src/app/page.tsx` | **UPDATED** — mounts `<SEOApplier />` alongside `<ThemeApplier />`. |
| `src/lib/theme-presets.ts` | **UPDATED** — each preset now includes dark-mode colours (darkPrimary, darkAccent, darkBackground). |
| `prisma/schema.prisma` | **UPDATED** — `previewAllowed Boolean @default(false)` on Course model (access control). **Requires `bun run db:push`.** |
| `src/app/api/courses/route.ts` | **UPDATED** — create/update handle `previewAllowed` + auto-enroll instructor on course create. |
| `src/app/api/instructor/route.ts` | **UPDATED** — `adminViewAll` override (admin sees all courses in Instructor Portal). |
| `src/components/lms/CourseDetail.tsx` | **UPDATED** — access gate (`canAccessCurriculum`, lock UI, Student View bypass for instructor/admin). |
| `src/components/lms/LessonPlayer.tsx` | **UPDATED** — defensive lesson gate for direct URL access + auto-resize embedded content. |
| `scripts/auto-enroll-instructors.ts` | **INCLUDED** — backfill script to retroactively enroll existing courses' instructors. |
| `src/components/lms/LiveClassRoom.tsx` | **NEW** — Full-screen WebRTC video room with mic/camera/screen-share/hand-raise/chat/participants/pin/leave controls. |
| `src/components/lms/LiveClassesPage.tsx` | **UPDATED** — Join button now checks enrollment + opens the in-app LiveClassRoom. |
| `src/app/api/live-classes/route.ts` | **UPDATED** — New `check-access` action (enrollment-based access control). |
| `mini-services/live-class-signaling/` | **NEW** — Socket.IO signaling server (port 3003) for WebRTC. |

---

## How to Apply

1. **Back up your existing files** (recommended).

2. **Copy the patch files over your project** (from your project root):
   ```bash
   cp -r /path/to/this/patch/src/ .
   cp -r /path/to/this/patch/prisma/ .
   cp -r /path/to/this/patch/scripts/ .
   ```

3. **Run the database migration** (adds the `previewAllowed` column to the Course table):
   ```bash
   bun run db:push
   ```
   This is needed because the access-control feature adds a new boolean column.
   All existing courses default to `previewAllowed = false` (locked). No data is lost.

4. *(Optional)* **Run the backfill script** to enroll existing courses' instructors:
   ```bash
   bun run scripts/auto-enroll-instructors.ts --apply
   ```

5. **Restart your server:**
   ```bash
   bun run dev
   ```

4. **Verify:**
   - Go to the **Apply Now** page → click the "Course of Interest" dropdown → ALL real courses appear (sorted alphabetically, with category).
   - Profile → Upload Photo / Use Link / Remove — all work, photo displays in circle.
   - Library (as instructor/admin) → ✏️ Edit + 🗑️ Delete on every card.
   - Library (as student) → no edit/delete buttons.

**No database migration needed.**

---

## Rollback

Restore your backups and restart. Only user-initiated actions (applying, uploading,
editing, deleting) modify data — no automatic data changes occur.

---

## 5. Editable Donation Payment Details + Footer "Contact Us" (Admin → Settings)

**What changed:** The bank account / mobile-money numbers on the **Donate** page
and everything in the footer **"Contact Us"** section used to be hardcoded.
They are now editable from **Admin → Settings** — no code changes needed.

**New settings cards:**

1. **Donation Payment Details** — Bank name, account name, account number,
   Airtel Money number + registered name, TNM Mpamba number + registered name,
   and the USD→MWK exchange rate. Donors see these on the Donate page
   (payment method list + payment instructions).
2. **Footer & Contact Info** — Country/Location, Contact Email, Contact Phone,
   footer description, bottom-bar tagline, copyright text and Facebook URL.
   Blank phone shows "24/7 Support Available"; blank copyright auto-generates
   "© year … All rights reserved."

**Files:** `src/components/lms/Footer.tsx`, `src/components/lms/DonationPage.tsx`,
`src/components/lms/AdminDashboard.tsx` (all included in this zip).

**Database impact:** NONE — reuses the existing `SiteSetting` key/value table
via `/api/settings` (keys `donation_*`, `footer_*`, `contact_*`, `social_*`).

**Verify:** Admin → Settings → edit Account Number → Save → open **/donate**
→ new number appears. Edit Contact Phone → Save → footer shows it instantly.

**End of README.**
