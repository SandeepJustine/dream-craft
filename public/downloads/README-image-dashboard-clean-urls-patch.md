# DreamCraft LMS — Image-on-Dashboard + Clean URLs Patch

This patch adds two features on top of the previous `dreamcraft-lms-featured-image-fix` release:

## 1. Course images now appear on the Student Dashboard

Previously, the "Continue Learning" cards on the student dashboard
(`/dashboard`) showed only a generic `BookOpen` placeholder — **no course
image and no Featured badge**, even when the instructor had uploaded an
image during course creation.

### What changed
- **`src/app/api/enroll/route.ts`** — Both the single-enrollment and the
  list responses now include `featured` on the nested `course` object
  (`image` was already returned). This is what lets the dashboard card
  render the Featured badge.
- **`src/components/lms/Dashboard.tsx`** —
  - Added `image?` and `featured?` to the `EnrollmentData.course`
    interface.
  - Imported the shared `CourseImage` component and `normalizeImageUrl`
    helper.
  - The "Continue Learning" card header now renders the uploaded course
    image (with the same Google-Drive / Dropbox fallback logic as the
    catalog cards). The "Featured" badge (gold, with Star icon) is
    overlaid on the top-left of the image; the "Beginner/Intermediate/
    Advanced" level badge sits on the top-right — exactly mirroring the
    public catalog `CourseCard`.
  - The whole card is now clickable (navigates to the course detail
    page); the "Continue" button calls `e.stopPropagation()` so it still
    jumps straight into the next lesson.

## 2. Clean, path-based URLs (no more `#`)

The app used hash-based routing (`domain/#courses`,
`domain/#course-detail?courseId=abc`). It now uses clean, path-based URLs
(`domain/courses`, `domain/course-detail?courseId=abc`) — the way all
modern websites work.

### What changed
- **`src/lib/store.ts`** —
  - Renamed `buildHash` → `buildPath` (returns `/courses` or
    `/course-detail?courseId=abc`; `home` maps to `/`).
  - Renamed `parseHash` → `parsePath` (reads `window.location.pathname`
    + `window.location.search`).
  - Renamed `hydrateFromHash` → `hydrateFromPath`.
  - `navigate()` now calls `history.pushState` with the clean path
    instead of a `#…` hash.
- **`src/app/page.tsx`** — Updated to call `hydrateFromPath` (and the
  `popstate` listener now re-hydrates from the path).
- **`src/app/[...slug]/page.tsx`** (NEW) — A catch-all route so that a
  direct visit / refresh of a clean URL (e.g. `domain/courses`) is served
  by the Next.js server. It re-renders the same root `Home` component,
  which then reads `window.location.pathname` on mount and swaps in the
  correct page.
  - **Important:** the catch-all validates the first path segment against
    the known list of app pages. Unknown paths (typos, missing static
    files like `/missing-image.png`) return a real **404** instead of
    silently rendering the app shell as HTML. Static files in `/public`
    (uploads, downloads, images, favicons) and `/api/*` routes take
    precedence over the catch-all and are unaffected.

## Files in this patch
```
src/lib/store.ts                      (modified — path-based routing)
src/app/page.tsx                      (modified — hydrateFromPath)
src/app/[...slug]/page.tsx            (NEW — catch-all for clean URL deep links)
src/components/lms/Dashboard.tsx      (modified — image + Featured badge on Continue Learning cards)
src/app/api/enroll/route.ts           (modified — returns featured on nested course object)
```

## How to apply
Copy these files over your existing DreamCraft LMS source, then restart
the dev server (`bun run dev`). No database migration is required — the
`featured` and `image` columns already exist on the `Course` table.

## Verification (Agent Browser + VLM, all passed)
- `/courses` catalog: course card shows the uploaded image with the gold
  "Featured" badge (top-left) and the category badge e.g. "Life Coaching"
  (top-right) overlaid on the image. ✅
- `/course-detail?courseId=…`: the course image banner renders ABOVE the
  "Life Coaching / Beginner / Featured" badges and the description
  (vertical order: image → badges → title → description). ✅
- `/dashboard` student dashboard: the "Continue Learning" cards now show
  the uploaded course image with the "Featured" badge (top-left) and the
  level badge (top-right) overlaid — previously only a placeholder icon. ✅
- Clean URLs: `/courses`, `/course-detail`, `/about`, `/login`,
  `/dashboard` all load without a `#`. Browser back/forward and deep-link
  refresh all work. ✅
- Non-page paths (`/typo-page`, `/missing-image.png`) return 404.
  Static assets (`/hero-image.png`, `/uploads/…`, `/downloads/…`) and
  `/api/*` routes are unaffected. ✅
- `bun run lint` — clean (0 errors, 0 warnings). ✅
