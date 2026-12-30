/**
 * Catch-all route for clean, path-based URLs.
 *
 * The whole app is a single-page client app driven by the Zustand
 * `useAppStore` (see src/lib/store.ts). When a user navigates client-side
 * (via the `navigate()` helper) we use history.pushState to update the URL
 * to a clean path like `/courses` or `/course-detail?courseId=abc`.
 *
 * This catch-all route ensures that a direct visit to — or refresh of —
 * such a clean URL is served by the Next.js server. It simply re-renders
 * the same root `Home` component; the Home component then reads
 * `window.location.pathname` on mount (via `hydrateFromPath`) and swaps in
 * the correct page.
 *
 * `/` itself is handled by src/app/page.tsx (this catch-all requires at
 * least one path segment, so there is no conflict). Static files in
 * /public (uploads, downloads, images, favicons) and /api/* routes take
 * precedence over this catch-all, so they are unaffected.
 *
 * IMPORTANT: We validate the first path segment against the known set of
 * app pages below. If the segment is NOT a known page (e.g. a typo, or a
 * request for a non-existent static file like `/missing-image.png`), we
 * return a proper 404 instead of rendering the app shell. This keeps
 * missing-file requests honest and prevents the catch-all from swallowing
 * broken image / asset URLs.
 */
import { notFound } from 'next/navigation'
import Home from '../page'

// Keep this list in sync with the `Page` union in src/lib/store.ts.
const KNOWN_PAGES = new Set<string>([
  'home',
  'courses',
  'course-detail',
  'dashboard',
  'lesson',
  'about',
  'apply',
  'doctrine',
  'donate',
  'login',
  'register',
  'quiz',
  'assignment',
  'certificate',
  'live-classes',
  'certificates',
  'forum',
  'chat',
  'library',
  'profile',
  'admin-dashboard',
  'admin-users',
  'admin-courses',
  'admin-analytics',
  'admin-settings',
  'admin-library',
  'admin-cert-orders',
  'admin-messages',
  'admin-donations',
  'admin-live-chat',
  'admin-announcements',
  'admin-email',
  'instructor-dashboard',
  'instructor-courses',
  'instructor-students',
  'instructor-grading',
  'instructor-library',
  'instructor-forum',
  'instructor-quizzes',
  'instructor-live-classes',
  'instructor-messages',
  'instructor-announcements',
  'store',
  'faculty',
  'community',
  'downloads',
])

export default async function CatchAllPage({
  params,
}: {
  params: Promise<{ slug: string[] }>
}) {
  const { slug } = await params
  const first = slug?.[0]
  // Unknown first segment → real 404 (so missing static files / typos
  // don't silently render the app shell as HTML).
  if (!first || !KNOWN_PAGES.has(first)) {
    notFound()
  }
  return <Home />
}
