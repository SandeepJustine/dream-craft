import { create } from 'zustand'

export type Page =
  | 'home'
  | 'courses'
  | 'course-detail'
  | 'dashboard'
  | 'lesson'
  | 'about'
  | 'apply'
  | 'doctrine'
  | 'donate'
  | 'login'
  | 'register'
  | 'quiz'
  | 'assignment'
  | 'certificate'
  | 'live-classes'
  | 'certificates'
  | 'forum'
  | 'chat'
  | 'library'
  | 'profile'
  | 'admin-dashboard'
  | 'admin-users'
  | 'admin-courses'
  | 'admin-analytics'
  | 'admin-settings'
  | 'admin-library'
  | 'admin-cert-orders'
  | 'admin-messages'
  | 'admin-donations'
  | 'admin-live-chat'
  | 'admin-announcements'
  | 'admin-email'
  | 'instructor-dashboard'
  | 'instructor-courses'
  | 'instructor-students'
  | 'instructor-grading'
  | 'instructor-library'
  | 'instructor-forum'
  | 'instructor-quizzes'
  | 'instructor-live-classes'
  | 'instructor-messages'
  | 'instructor-announcements'
  | 'store'
  | 'community'
  | 'faculty'
  | 'downloads'

interface AppState {
  currentPage: Page
  selectedCourseId: string | null
  selectedLessonId: string | null
  selectedQuizId: string | null
  selectedAssignmentId: string | null
  selectedCertificateId: string | null
  selectedForumCourseId: string | null
  chatInstructorId: string | null
  chatStudentId: string | null
  currentUser: { id: string; name: string; email: string; avatar?: string; role?: string } | null
  navigate: (page: Page, options?: { courseId?: string | null; lessonId?: string | null; quizId?: string | null; assignmentId?: string | null; certificateId?: string | null; forumCourseId?: string | null; chatInstructorId?: string | null; chatStudentId?: string | null }) => void
  hydrateFromPath: () => void
  hydrateUser: () => void
  setUser: (user: { id: string; name: string; email: string; avatar?: string; role?: string } | null) => void
}

// Mapping between URL query params and store state keys. Only non-null
// values are serialised, which keeps URLs short (e.g. `/courses` vs
// `/course-detail?courseId=abc`).
const PATH_PARAM_MAP = [
  { param: 'courseId', stateKey: 'selectedCourseId' },
  { param: 'lessonId', stateKey: 'selectedLessonId' },
  { param: 'quizId', stateKey: 'selectedQuizId' },
  { param: 'assignmentId', stateKey: 'selectedAssignmentId' },
  { param: 'certificateId', stateKey: 'selectedCertificateId' },
  { param: 'forumCourseId', stateKey: 'selectedForumCourseId' },
  { param: 'chatInstructorId', stateKey: 'chatInstructorId' },
  { param: 'chatStudentId', stateKey: 'chatStudentId' },
] as const

/**
 * Build a clean URL path from the given page + selected-id values.
 * Format: `/courses` or `/course-detail?courseId=abc&lessonId=def`
 * The home page maps to `/` so the root URL stays clean.
 */
function buildPath(
  page: Page,
  values: Record<string, string | null>
): string {
  if (page === 'home') return '/'
  const params = new URLSearchParams()
  PATH_PARAM_MAP.forEach(({ param, stateKey }) => {
    const val = values[stateKey]
    if (val) params.set(param, val)
  })
  const qs = params.toString()
  return qs ? `/${page}?${qs}` : `/${page}`
}

/**
 * Parse the current location pathname + search back into a page + param map.
 * Returns { page: null } when the path is the root (`/`), which lets the
 * caller leave the default ('home') in place.
 */
function parsePath(pathname: string, search: string): { page: Page | null; params: Record<string, string> } {
  // Normalise: strip trailing slash, ignore the leading slash.
  let p = pathname.replace(/^\//, '').replace(/\/$/, '')
  if (!p) return { page: null, params: {} }
  // Accept paths like "/courses" or "/course-detail" — page is the first segment.
  const rawPage = p.split('/')[0]
  const page = rawPage ? (rawPage as Page) : null
  const params: Record<string, string> = {}
  if (search) {
    const query = search.startsWith('?') ? search.slice(1) : search
    new URLSearchParams(query).forEach((v, k) => {
      params[k] = v
    })
  }
  return { page, params }
}

export const useAppStore = create<AppState>((set, get) => ({
  currentPage: 'home',
  selectedCourseId: null,
  selectedLessonId: null,
  selectedQuizId: null,
  selectedAssignmentId: null,
  selectedCertificateId: null,
  selectedForumCourseId: null,
  chatInstructorId: null,
  chatStudentId: null,
  // Hydrate the user session from localStorage so that a browser refresh
  // keeps the user (admin / instructor / student) logged in and on the
  // same page. Initial state is null for SSR safety; page.tsx calls
  // hydrateUser() in a useEffect to swap in the saved user after mount,
  // avoiding any hydration mismatch.
  currentUser: null,
  navigate: (page, options = {}) => {
    const next = {
      currentPage: page,
      selectedCourseId: options.courseId ?? null,
      selectedLessonId: options.lessonId ?? null,
      selectedQuizId: options.quizId ?? null,
      selectedAssignmentId: options.assignmentId ?? null,
      selectedCertificateId: options.certificateId ?? null,
      selectedForumCourseId: options.forumCourseId ?? null,
      chatInstructorId: options.chatInstructorId ?? null,
      chatStudentId: options.chatStudentId ?? null,
    }
    set(next)

    // Sync to the URL path so that a browser refresh, a direct deep-link,
    // or a custom-domain visit keeps the user on the same page (clean URLs
    // like /courses instead of /#courses). We use history.pushState so that
    // we don't create a redundant history entry and so that popstate is NOT
    // fired here (the state is already up to date). The popstate listener
    // wired up in page.tsx handles the browser back/forward buttons.
    if (typeof window !== 'undefined') {
      const newPath = buildPath(page, next)
      const currentUrl = window.location.pathname + window.location.search
      if (currentUrl !== newPath) {
        window.history.pushState(null, '', newPath)
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  },
  hydrateFromPath: () => {
    if (typeof window === 'undefined') return
    const { page, params } = parsePath(window.location.pathname, window.location.search)
    // Root path ("/") = "home". Leave the default state untouched so SSR +
    // the first client render stay in sync (no hydration mismatch).
    if (!page) return
    set({
      currentPage: page,
      selectedCourseId: params.courseId ?? null,
      selectedLessonId: params.lessonId ?? null,
      selectedQuizId: params.quizId ?? null,
      selectedAssignmentId: params.assignmentId ?? null,
      selectedCertificateId: params.certificateId ?? null,
      selectedForumCourseId: params.forumCourseId ?? null,
      chatInstructorId: params.chatInstructorId ?? null,
      chatStudentId: params.chatStudentId ?? null,
    })
  },
  hydrateUser: () => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem('dc_current_user')
      if (raw) {
        const user = JSON.parse(raw)
        if (user && user.id && user.email) {
          set({ currentUser: user })
        }
      }
    } catch {
      // ignore malformed storage
    }
  },
  setUser: (user) => {
    set({ currentUser: user })
    if (typeof window !== 'undefined') {
      try {
        if (user) {
          window.localStorage.setItem('dc_current_user', JSON.stringify(user))
        } else {
          window.localStorage.removeItem('dc_current_user')
        }
      } catch {
        // ignore storage errors (private mode, quota, etc.)
      }
    }
  },
}))
