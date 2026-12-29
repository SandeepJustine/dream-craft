# DreamCraft LMS — Consolidated Update Patch

**What this is:** A single zip containing ONLY the files that changed in the latest round of updates. Use this to upgrade your existing working DreamCraft LMS server **without** replacing the whole codebase.

**Build date:** 2026-07-30
**Applies on top of:** Any working DreamCraft LMS install (Next.js 16 + Prisma + SQLite)
**Safe to apply:** Yes — additive only. No existing data is deleted.

---

## What's inside this patch

```
dreamcraft-lms-update-patch.zip
├── prisma/
│   └── schema.prisma                       (updated — added previewAllowed field)
├── src/
│   ├── app/
│   │   └── api/
│   │       ├── courses/route.ts            (updated — previewAllowed + auto-enroll on create)
│   │       └── instructor/route.ts         (updated — admin can see all courses)
│   └── components/
│       └── lms/
│           ├── CourseDetail.tsx            (updated — access gate + Student View bypass)
│           ├── LessonPlayer.tsx            (updated — defensive access gate)
│           ├── InstructorDashboard.tsx     (updated — allow-preview toggle + admin access)
│           └── Navbar.tsx                  (updated — Instructor Portal link for admins)
├── scripts/
│   ├── auto-enroll-instructors.ts          (NEW — backfill script)
│   └── add_preview_allowed.sql             (NEW — optional SQL migration)
└── README-UPDATE-PATCH.md                  (this file)
```

**Total:** 8 source files + 1 SQL migration + this README.

---

## What these updates do (summary)

This patch bundles **three** feature groups into one upgrade:

### Feature 1 — Course Curriculum Access Control
- **Before:** Un-enrolled users could open and read lessons, watch videos, etc. Only quizzes/exams were gated.
- **After:** ALL curriculum content (lessons, quizzes, exams, assignments) is **locked** for un-enrolled users by default. They can still SEE the curriculum list (read-only) but cannot open anything. A toast tells them to enroll. A "Locked — enroll to access" badge appears near the curriculum heading.
- **Per-course opt-in:** Instructors can toggle "Allow free preview" on a course to let un-enrolled users browse lessons (quizzes/exams still require enrollment because attempts are tied to enrollment for grading).

### Feature 2 — Instructor Auto-Enrollment + Student View
- When an instructor creates a new course, they are **automatically enrolled** in that course. The course appears in their "My Learning" dashboard, they can track progress, and they can take quizzes.
- Instructors (and admins) can open ANY course in **Student View** — no lock screen, no enrollment required. A "Instructor · Student View" (or "Admin · Student View") badge appears, with a "Browse Course Content" button.
- A backfill script retroactively enrolls instructors in courses they created BEFORE this patch was applied.

### Feature 3 — Admin Inherits All Instructor Rights
- Admins can now open the **Instructor Portal** (the link appears in the navbar for admins).
- Admins see **All Courses** on the platform (not just their own), and can create / edit / delete any course.
- Admins can grade assignments, manage students, and access all instructor features.
- Access checks throughout the app were changed from `role === 'instructor'` to `role === 'instructor' || role === 'admin'`.

---

## How to apply this patch to your live server

> **Important:** Do this during a low-traffic window. The dev server needs to restart once.

### Step 0 — Back up your current server

```bash
# On your live server:
cd /path/to/your/dreamcraft-lms
cp -r . ../dreamcraft-lms-backup-$(date +%Y%m%d)
# Specifically back up the database:
cp db/custom.db db/custom.db.backup-$(date +%Y%m%d)
```

If anything goes wrong, restore from this backup.

### Step 1 — Upload and unzip this patch

Upload `dreamcraft-lms-update-patch.zip` to your server's project root (the folder that contains `package.json`, `prisma/`, `src/`, etc.). Then:

```bash
cd /path/to/your/dreamcraft-lms
unzip -o dreamcraft-lms-update-patch.zip -d .
```

The `-o` flag overwrites existing files. The patch preserves the folder structure, so files land in the right place automatically.

**Verify the files landed:**
```bash
ls -la prisma/schema.prisma
ls -la src/app/api/courses/route.ts
ls -la src/app/api/instructor/route.ts
ls -la src/components/lms/CourseDetail.tsx
ls -la src/components/lms/LessonPlayer.tsx
ls -la src/components/lms/InstructorDashboard.tsx
ls -la src/components/lms/Navbar.tsx
ls -la scripts/auto-enroll-instructors.ts
```

### Step 2 — Apply the database migration

You have **two options**. Use whichever your server supports.

**Option A — Prisma (recommended):**
```bash
bun run db:push
```
This adds the new `previewAllowed` column to the `Course` table. Non-destructive — all existing courses get `previewAllowed = false` (locked), which is the new secure default.

**Option B — Raw SQL (if you don't have the Prisma CLI):**
```bash
sqlite3 db/custom.db < scripts/add_preview_allowed.sql
```
Performs the same `ALTER TABLE` directly. Same result.

**Verify the column was added:**
```bash
sqlite3 db/custom.db "PRAGMA table_info(Course);" | grep previewAllowed
```
You should see a line like: `11|previewAllowed|BOOLEAN|1|false|0`.

### Step 3 — Backfill: auto-enroll existing instructors in their own courses

This step retroactively enrolls instructors in courses they created BEFORE the patch. It does NOT touch existing student enrollments.

```bash
# First, dry-run to see what it would do (no writes):
bun run scripts/auto-enroll-instructors.ts

# Then, actually apply:
bun run scripts/auto-enroll-instructors.ts --apply
```

The script matches each course's `instructor` field (a name string) to a User with role `instructor` or `admin` by name. Courses whose instructor can't be matched to a user are skipped (reported, not failed). The script is **idempotent** — running it twice does nothing the second time.

### Step 4 — Regenerate the Prisma client and restart the server

```bash
bun run db:generate     # regenerate the Prisma client with the new field
# Then restart your dev server / process manager:
# If running with bun:
bun run dev
# If running with pm2:
pm2 restart dreamcraft-lms
# If running with systemd:
sudo systemctl restart dreamcraft-lms
```

> **Why restart?** Turbopack/Next.js caches the Prisma client in memory. Without a restart, you may see `Unknown argument previewAllowed` errors when saving courses.

### Step 5 — Verify

Log in to your live site and check these flows:

| Test | Expected behavior |
|---|---|
| **Guest opens a course** | Curriculum list is visible (read-only). Lessons/quizzes/exams show padlock icons. Clicking shows a "locked" toast. "Enroll Now" button visible. |
| **Student opens a course they're enrolled in** | All content opens normally. No lock icons. |
| **Student opens a course they're NOT enrolled in** | Same as guest — locked. |
| **Instructor toggles "Allow free preview"** | In Instructor Dashboard → Edit Course → toggle "Allow free preview (un-enrolled users can browse lessons)" → Save. Then a guest opening that course can browse lessons (but still can't take quizzes/exams). |
| **Instructor creates a new course** | After save, the course appears in the instructor's "My Learning" dashboard (auto-enrolled). |
| **Instructor opens their own course in Student View** | "Instructor · Student View" badge. "Browse Course Content" button. All lessons/quizzes/exams open without lock. |
| **Admin opens Instructor Portal** | Navbar shows "Instructor Portal" link for admins. Dashboard loads with "All Courses" heading. Admin can create/edit/delete any course. |
| **Admin opens any course** | "Admin · Student View" badge. Full access to all content. |

---

## File-by-file change details

### 1. `prisma/schema.prisma`
- **Change:** Added `previewAllowed Boolean @default(false)` to the `Course` model (after `featured`).
- **Default:** `false` = curriculum is locked until enrollment. `true` = un-enrolled users can browse lessons.
- **Migration required:** Yes — see Step 2 above.

### 2. `src/app/api/courses/route.ts`
- **Change 1:** `create` action now accepts + persists `previewAllowed` (defaults to `false` if not provided).
- **Change 2:** `update` action now accepts + updates `previewAllowed`.
- **Change 3:** GET list now returns `previewAllowed` in the formatted output (the `[id]` route uses `...course` spread, so it returns the field automatically).
- **Change 4 (auto-enroll):** After `db.course.create(...)`, the API now creates an `Enrollment` record for the creating user (in their own course) inside a try/catch. If enrollment fails for any reason, course creation still succeeds.

### 3. `src/app/api/instructor/route.ts`
- **Change:** Added `adminViewAll` logic — when `instructorId` is supplied and that user's role is `admin`, the course query's `where` clause is left empty so ALL courses on the platform are returned (instead of just the admin's own courses). Pending/graded submission queries also return all when no instructor name is supplied.

### 4. `src/components/lms/CourseDetail.tsx`
- **Change 1 (bug fix):** Replaced the broken derived `isEnrolled` (which treated any logged-in user as enrolled) with real state set from the progress API (200 → enrolled, 404 → not enrolled).
- **Change 2:** Added `previewAllowed?: boolean` to the `CourseData` interface.
- **Change 3:** Added `isInstructorOrAdmin = currentUser?.role === 'instructor' || currentUser?.role === 'admin'`.
- **Change 4:** Access gate is now `canAccessCurriculum = isEnrolled || previewAllowed || isInstructorOrAdmin`. If false, lesson/quiz/assignment clicks show a "locked" toast and block navigation.
- **Change 5:** Lock icons (from lucide-react) replace Play/FileQuestion/ClipboardList icons when locked.
- **Change 6:** Role-aware badges near the curriculum heading: "Locked — enroll to access" (amber) / "Preview mode — enroll to track progress" (emerald) / "Instructor · Student View" / "Admin · Student View".
- **Change 7:** Role-aware enrollment card: enrolled → "Continue Learning"; not enrolled + not instructor → "Enroll Now" + lock note; instructor/admin not enrolled → "Browse Course Content" + preview note.

### 5. `src/components/lms/LessonPlayer.tsx`
- **Change:** Added a defensive access gate for direct URL access (e.g., user pastes a lesson URL into the browser without being enrolled). After the `!lesson`/`!course` check, added: `canAccessLesson = !!enrollmentId || !!course.previewAllowed || isInstructorOrAdmin`. If false, renders a "This lesson is locked" screen with "View Course" + "Enroll Now" buttons. Instructors/admins always bypass.
- **Type:** Added `previewAllowed?: boolean` to the `CourseData` interface.

### 6. `src/components/lms/InstructorDashboard.tsx`
- **Change 1 (admin access):** Access check changed from `role !== 'instructor'` to `role !== 'instructor' && role !== 'admin'`. Admins can now open the dashboard.
- **Change 2 (admin fetch):** `fetchData` now passes `instructorId=<userId>` for admins (instead of `instructor=<name>`) so the API returns all courses.
- **Change 3 (role-aware labels):** "My Courses" heading is now role-aware: "All Courses" + "Manage any course on the platform (admin access)" subtitle for admins. Sidebar role label shows the actual role capitalized (instead of hard-coded "Instructor").
- **Change 4 (preview toggle):** Added `previewAllowed?: boolean` to the `InstructorCourse` interface. Added `previewAllowed: false` to `newCourse` and `editCourse` state init, and to the `newCourse` reset after create. Added `previewAllowed: course.previewAllowed ?? false` to `openEditDialog`. Added a new Switch labeled "Allow free preview (un-enrolled users can browse lessons)" with an Eye icon (sky-blue) in BOTH the Create Course and Edit Course dialogs, right below the Featured Course switch.

### 7. `src/components/lms/Navbar.tsx`
- **Change:** Desktop dropdown and mobile nav button now show "Instructor Portal" for BOTH instructors and admins (`role === 'instructor' || role === 'admin'`).

### 8. `scripts/auto-enroll-instructors.ts` (NEW)
- Standalone Prisma script that retroactively enrolls every course's instructor in their own course.
- Matches `Course.instructor` (a name string) to a User with role `instructor` or `admin` by name.
- Idempotent — skips enrollments that already exist.
- Supports `--apply` flag (dry-run by default).

### 9. `scripts/add_preview_allowed.sql` (NEW, optional)
- Raw SQL equivalent of `bun run db:push` for servers without the Prisma CLI.
- Performs `ALTER TABLE "Course" ADD COLUMN "previewAllowed" BOOLEAN NOT NULL DEFAULT 0;`.

---

## Manual merge instructions (if you have customised files)

If you have heavily modified any of these files on your live server and don't want to lose your changes, do a manual merge instead of overwriting:

1. Make a backup copy of YOUR version of the file (e.g., `CourseDetail.tsx.yours`).
2. Make a backup copy of the PATCH version (e.g., `CourseDetail.tsx.patch`).
3. Open both in a diff tool (VS Code's "Compare Files" feature works well):
   - `code --diff CourseDetail.tsx.yours CourseDetail.tsx.patch`
4. Apply only the relevant hunks. The key markers to look for in each file:
   - **CourseDetail.tsx:** `previewAllowed`, `isInstructorOrAdmin`, `canAccessCurriculum`, `handleLessonClick`, `handleQuizClick`, `handleAssignmentClick`, `Lock` import.
   - **LessonPlayer.tsx:** `canAccessLesson`, `previewAllowed`, `Lock` import.
   - **InstructorDashboard.tsx:** `previewAllowed`, `adminViewAll`, `instructorId`, `role !== 'admin'`, "Allow free preview".
   - **Navbar.tsx:** `role === 'instructor' || role === 'admin'` (two places: desktop dropdown + mobile button).
   - **courses/route.ts:** `previewAllowed` (3 places: create, update, GET list), `db.enrollment.create` after `db.course.create`.
   - **instructor/route.ts:** `adminViewAll`, `instructorId`.
   - **schema.prisma:** `previewAllowed Boolean @default(false)` after `featured Boolean @default(false)`.

---

## Rollback instructions

If something goes wrong and you need to roll back:

1. **Restore files** from your Step 0 backup:
   ```bash
   cp -r ../dreamcraft-lms-backup-YYYYMMDD/* .
   ```
2. **Restore the database** from your Step 0 backup:
   ```bash
   cp db/custom.db.backup-YYYYMMDD db/custom.db
   ```
3. **Restart the server.**

The `previewAllowed` column in the database is harmless if left in place (it just won't be read by the older code), so you don't strictly need to roll back the schema. But restoring the DB from backup is the cleanest option.

---

## Frequently asked questions

**Q: Will this delete my existing courses, students, or enrollments?**
A: No. The migration only ADDS a column. The backfill script only CREATES enrollments (never deletes). All your existing data is preserved.

**Q: Will my existing courses be locked after the patch?**
A: Yes — all existing courses default to `previewAllowed = false` (locked). If an instructor wants to allow free preview, they can toggle it on per-course from the Instructor Dashboard → Edit Course.

**Q: I have multiple instructors. Will they all be auto-enrolled in their courses?**
A: Yes — run the backfill script in Step 3. It will enroll every instructor in every course they created (matched by name). Run it in dry-run mode first to preview.

**Q: Do admins need to be enrolled in courses to access them?**
A: No. Admins (and instructors) bypass the enrollment check entirely via Student View. They can open any course without enrolling.

**Q: The backfill script says "⚠ SKIP (no user match)" for some courses. What do I do?**
A: That means the course's `instructor` field (a name string) doesn't match any User's `name` field. Either:
- Edit the course in the Instructor Dashboard to set the correct instructor name, OR
- Edit the User's name in the admin panel to match the course's instructor field, OR
- Manually create the enrollment via the API or DB.

**Q: After applying the patch, saving a course gives "Unknown argument previewAllowed". Why?**
A: The Prisma client is cached in memory. Run `bun run db:generate` and restart your dev server (Step 4).

---

## Verification checklist

- [ ] Database migration applied (`PRAGMA table_info(Course)` shows `previewAllowed`)
- [ ] Backfill script run (`bun run scripts/auto-enroll-instructors.ts --apply`)
- [ ] Prisma client regenerated (`bun run db:generate`)
- [ ] Dev server restarted
- [ ] Guest sees locked curriculum on a course
- [ ] Enrolled student sees open curriculum
- [ ] Instructor sees "Allow free preview" toggle in Edit Course
- [ ] Instructor's newly created course appears in My Learning
- [ ] Instructor can open any course in Student View
- [ ] Admin sees "Instructor Portal" link in navbar
- [ ] Admin can open Instructor Dashboard and see All Courses

---

**Patch assembled:** 2026-07-30
**Tested on:** Next.js 16, Prisma 6, SQLite, Bun 1.x
**Contact:** If you hit issues, restore from your Step 0 backup and report the error.
