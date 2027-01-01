'use client'

import { useState, useEffect, useCallback, useRef, Fragment, useMemo, type ReactElement } from 'react'
import { useAppStore, type Page } from '@/lib/store'
import { normalizeImageUrl, isGoogleDriveImage } from '@/lib/cloud-embed'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { UserAvatar } from '@/components/lms/UserAvatar'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from '@/components/ui/sheet'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { RichTextEditor } from '@/components/lms/RichTextEditor'
import { RichTextView } from '@/components/lms/RichTextView'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogClose } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import { toast } from 'sonner'
import {
  LayoutDashboard,
  BookOpen,
  Users,
  ClipboardCheck,
  Library,
  MessageSquare,
  Menu,
  ChevronRight,
  ChevronDown,
  GraduationCap,
  TrendingUp,
  Clock,
  CheckCircle,
  AlertCircle,
  Star,
  FileText,
  Send,
  Loader2,
  Shield,
  User,
  LogOut,
  ArrowRight,
  BookMarked,
  FolderOpen,
  MessageCircle,
  Plus,
  Newspaper,
  Headphones,
  Video,
  Trash2,
  Pin,
  PinOff,
  HelpCircle,
  Calendar,
  Timer,
  RotateCcw,
  Edit,
  X,
  Minus,
  Save,
  Image as ImageIcon,
  Upload,
  Code,
  FileUp,
  ArrowLeft,
  ExternalLink,
  Globe,
  Award,
  Heart,
  Mail,
  Search,
  Megaphone,
  Eye,
  Download,
  GripVertical,
  ArrowRightLeft,
} from 'lucide-react'
import { downloadCSVFile, csvToday, slugify } from '@/lib/csv'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { InlineVideoPlayer } from '@/components/lms/InlineVideoPlayer'
import { InlineAudioPlayer } from '@/components/lms/InlineAudioPlayer'
import { MediaSizeControl, ZoomableMedia, ZOOM_DEFAULT } from '@/components/lms/ZoomableMedia'
import { CourseImage } from '@/components/lms/CourseImage'
import { AnnouncementBoard } from '@/components/lms/AnnouncementBoard'

// ─── Auto-Growing Textarea ────────────────────────────────────────────────────
//
// A textarea that grows to fit its content — no fixed `rows` count, no
// internal scrollbar. When the instructor pastes a long webbook HTML or a
// big block of embed code, the textarea expands to show it ALL instead of
// clamping to 4/6 rows and forcing the user to scroll inside a tiny box.
//
// Min/max height bounds keep it sensible (won't collapse to nothing when
// empty, won't grow taller than the viewport on a 50KB paste). The textarea
// re-measures on every value change and on window resize.

function AutoGrowTextarea({
  value,
  onChange,
  placeholder,
  minHeight = 120,
  maxHeight = 500,
  className = '',
  ...rest
}: {
  value: string
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void
  placeholder?: string
  minHeight?: number
  maxHeight?: number
  className?: string
} & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'>) {
  const ref = useRef<HTMLTextAreaElement>(null)

  const resize = useCallback(() => {
    const ta = ref.current
    if (!ta) return
    // Reset to auto so scrollHeight measures the real content height
    ta.style.height = 'auto'
    const h = Math.min(maxHeight, Math.max(minHeight, ta.scrollHeight))
    ta.style.height = h + 'px'
    // If content exceeds maxHeight, enable scrolling; otherwise hide it.
    ta.style.overflowY = ta.scrollHeight > maxHeight ? 'auto' : 'hidden'
  }, [minHeight, maxHeight])

  // Re-measure whenever the value changes.
  useEffect(() => { resize() }, [value, resize])
  // Re-measure on window resize (responsive width can change wrapping).
  useEffect(() => {
    const handler = () => resize()
    window.addEventListener('resize', handler)
    return () => window.removeEventListener('resize', handler)
  }, [resize])

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={className}
      style={{ minHeight, resize: 'none', ...rest.style }}
      {...rest}
    />
  )
}

// ─── Live Embed Preview Component ─────────────────────────────────────────────
//
// Renders a LIVE, auto-resizing preview of pasted embed/code-snippet HTML
// directly inside the instructor's lesson form. This gives the instructor
// immediate visual confirmation that the pasted webbook / flashcard /
// iframe code has been received and will render correctly for students —
// the SAME way the Video and Audio sections already show live previews.
//
// The preview uses a sandboxed iframe (same as the student-facing
// EmbeddedContent component) so the pasted HTML/CSS/JS is fully isolated
// from the instructor dashboard. An injected ResizeObserver +
// MutationObserver + postMessage bridge reports the actual content height
// so the preview auto-fits to the pasted content (no fixed height, no
// internal scrolling for short content, capped at 600px for tall content).
//
// Props:
//   code    — the raw HTML/embed code the instructor pasted
//   label   — small label shown above the preview (e.g. "Webbook Preview")
//   minHeight — minimum preview height (default 150)
//   maxHeight — maximum preview height (default 600)

const PREVIEW_MIN_HEIGHT = 150
const PREVIEW_MAX_HEIGHT = 600

function buildPreviewSrcDoc(code: string): string {
  const trimmed = code.trim()
  const hasHtmlWrapper = /^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)

  const resizerScript = `
    <script>
      (function () {
        function reportHeight() {
          try {
            var body = document.body;
            if (!body) return;
            var h = Math.max(body.scrollHeight, body.offsetHeight);
            var last = body.lastElementChild;
            if (last) {
              var rect = last.getBoundingClientRect();
              h = Math.max(h, Math.ceil(rect.bottom));
            }
            if (h > 0) window.parent.postMessage({ type: 'embed-preview-resize', height: h }, '*');
          } catch (e) {}
        }
        if (window.ResizeObserver) {
          var ro = new ResizeObserver(function () { reportHeight(); });
          function observe() {
            if (document.body) { ro.observe(document.body); }
            else setTimeout(observe, 16);
          }
          observe();
        }
        if (window.MutationObserver) {
          var mo = new MutationObserver(function () { reportHeight(); });
          function watch() {
            if (document.body) {
              mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
            } else setTimeout(watch, 16);
          }
          watch();
        }
        window.addEventListener('load', reportHeight);
        window.addEventListener('resize', reportHeight);
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', reportHeight);
        } else {
          reportHeight();
        }
        var passes = 0;
        function rafPass() {
          reportHeight();
          passes++;
          if (passes < 12) requestAnimationFrame(rafPass);
        }
        requestAnimationFrame(rafPass);
      })();
    </script>
  `

  if (hasHtmlWrapper) {
    if (/<\/head>/i.test(code)) return code.replace(/<\/head>/i, resizerScript + '</head>')
    if (/<\/body>/i.test(code)) return code.replace(/<\/body>/i, resizerScript + '</body>')
    return code + resizerScript
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  html, body { margin: 0; padding: 0; background: #ffffff; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #0f172a; }
  img, svg, video, iframe { max-width: 100%; }
</style>
${resizerScript}
</head>
<body>
${code}
</body>
</html>`
}

function EmbedPreview({
  code,
  label = 'Live Preview',
  minHeight = PREVIEW_MIN_HEIGHT,
  maxHeight = PREVIEW_MAX_HEIGHT,
}: {
  code: string
  label?: string
  minHeight?: number
  maxHeight?: number
}) {
  const [height, setHeight] = useState<number | null>(null)
  const [hasError, setHasError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const srcDoc = useMemo(() => (code.trim() ? buildPreviewSrcDoc(code) : ''), [code])

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (!e.data || typeof e.data !== 'object') return
      if (e.data.type !== 'embed-preview-resize') return
      if (typeof e.data.height !== 'number' || !isFinite(e.data.height)) return
      const iframe = iframeRef.current
      if (!iframe || !iframe.contentWindow) return
      if (e.source !== iframe.contentWindow) return
      const h = Math.min(maxHeight, Math.max(minHeight, Math.ceil(e.data.height)))
      setHeight(h)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [minHeight, maxHeight])

  // Reset height when code changes so we don't show a stale tall preview
  // for a now-empty textarea. Deferred to a microtask to avoid synchronous
  // cascading renders (React anti-pattern).
  useEffect(() => {
    queueMicrotask(() => {
      setHeight(null)
      setHasError(false)
    })
  }, [code])

  // Empty state — no code pasted yet.
  if (!code || !code.trim()) {
    return null
  }

  // Error state.
  if (hasError) {
    return (
      <div className="mt-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
        <div className="flex items-center gap-2 text-xs text-destructive">
          <AlertCircle className="h-4 w-4" />
          <span className="font-medium">Preview failed to render</span>
        </div>
        <p className="text-[11px] text-muted-foreground mt-1">
          The pasted code could not be rendered. Check for syntax errors. The
          content will still be saved and shown to students.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 mt-2 text-xs gap-1"
          onClick={() => { setHasError(false); setReloadKey((k) => k + 1) }}
        >
          <RotateCcw className="h-3 w-3" /> Retry
        </Button>
      </div>
    )
  }

  const resolvedHeight = height ?? minHeight
  const charCount = code.length

  return (
    <div className="mt-2 rounded-lg border border-border/60 bg-muted/20 overflow-hidden">
      {/* Preview header — green dot + label + char count + reload + auto-fit height */}
      <div className="flex items-center gap-2 px-3 py-1.5 bg-muted/40 border-b border-border/40">
        <span
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700"
          title="Live preview — renders exactly what students will see"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          {label}
        </span>
        <span className="text-[10px] text-muted-foreground">
          {charCount.toLocaleString()} chars
        </span>
        {height !== null && (
          <span
            className="text-[10px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-1.5 py-0.5"
            title={`Auto-fit height: ${height}px`}
          >
            {height}px
          </span>
        )}
        <div className="ml-auto">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[10px] gap-1 text-muted-foreground"
            onClick={() => setReloadKey((k) => k + 1)}
            title="Reload preview"
          >
            <RotateCcw className="h-3 w-3" /> Reload
          </Button>
        </div>
      </div>
      {/* The auto-resizing iframe viewport */}
      <div
        className="relative w-full bg-white"
        style={{
          height: resolvedHeight,
          transition: 'height 200ms ease-out',
        }}
      >
        <iframe
          key={reloadKey}
          ref={iframeRef}
          srcDoc={srcDoc}
          onError={() => setHasError(true)}
          className="absolute inset-0 w-full h-full border-0 bg-white"
          title={label}
          loading="eager"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-modals"
          referrerPolicy="no-referrer-when-downgrade"
          allow="clipboard-read; clipboard-write; fullscreen; autoplay"
        />
      </div>
    </div>
  )
}

// Types
interface InstructorSummary {
  totalCourses: number
  totalStudents: number
  activeStudents: number
  completedStudents: number
  avgGrade: number
  pendingSubmissions: number
}

interface ModuleInfo {
  id: string
  title: string
  _count: { lessons: number; quizzes: number; assignments: number }
}

interface EnrollmentInfo {
  id: string
  progress: number
  overallGrade: number
  letterGrade: string | null
  status: string
  enrolledAt: string
  completedAt: string | null
  lastAccessedAt: string
  user: {
    id: string
    name: string
    email: string
    avatar: string | null
    country: string | null
  }
  certificate: {
    id: string
    certificateNumber: string
    type?: string
    finalGrade: number
    letterGrade: string | null
  } | null
  _count: { lessonProgress: number; quizAttempts: number }
}

interface FeedbackInfo {
  id: string
  rating: number
  feedback: string
  createdAt: string
  user: { name: string; avatar: string | null }
}

interface InstructorCourse {
  id: string
  title: string
  description: string
  category: string
  level: string
  duration: string
  instructor: string
  enrolled: number
  rating: number
  featured?: boolean
  previewAllowed?: boolean
  image?: string | null
  videoUrl?: string | null
  modules: ModuleInfo[]
  enrollments: EnrollmentInfo[]
  feedbacks: FeedbackInfo[]
  _count: { modules: number }
}

interface SubmissionInfo {
  id: string
  userId: string
  assignmentId: string
  content: string
  fileUrl: string | null
  score: number | null
  feedback: string | null
  status: string
  submittedAt: string
  gradedAt: string | null
  assignment: {
    id: string
    title: string
    maxScore: number
    module: {
      course: { id: string; title: string; instructor: string }
    }
  }
  user: { id: string; name: string; email: string; avatar: string | null }
}

interface InstructorData {
  courses: InstructorCourse[]
  summary: InstructorSummary
  pendingSubmissions: SubmissionInfo[]
  gradedSubmissions: SubmissionInfo[]
}

// Navigation items
const sidebarNavItems = [
  { page: 'instructor-dashboard' as const, label: 'Dashboard', icon: LayoutDashboard },
  { page: 'instructor-courses' as const, label: 'My Courses', icon: BookOpen },
  { page: 'instructor-quizzes' as const, label: 'Quizzes & Exams', icon: HelpCircle },
  { page: 'instructor-students' as const, label: 'Students', icon: Users },
  { page: 'instructor-grading' as const, label: 'Grading', icon: ClipboardCheck },
  { page: 'instructor-messages' as const, label: 'Messages', icon: Mail },
  { page: 'instructor-live-classes' as const, label: 'Live Classes', icon: Calendar },
  { page: 'instructor-library' as const, label: 'Library', icon: Library },
  { page: 'instructor-announcements' as const, label: 'Announcements', icon: Megaphone },
  { page: 'instructor-forum' as const, label: 'Forum', icon: MessageSquare },
  { page: 'community' as const, label: 'Community', icon: Globe },
]

function calculateLetterGrade(score: number): string {
  if (score >= 97) return 'A+'
  if (score >= 93) return 'A'
  if (score >= 90) return 'A-'
  if (score >= 87) return 'B+'
  if (score >= 83) return 'B'
  if (score >= 80) return 'B-'
  if (score >= 77) return 'C+'
  if (score >= 73) return 'C'
  if (score >= 70) return 'C-'
  if (score >= 67) return 'D+'
  if (score >= 63) return 'D'
  if (score >= 60) return 'D-'
  return 'F'
}

function getGradeColor(score: number): string {
  if (score >= 90) return 'text-emerald-600'
  if (score >= 80) return 'text-primary'
  if (score >= 70) return 'text-amber-600'
  return 'text-destructive'
}

function getGradeBadgeVariant(score: number): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (score >= 90) return 'default'
  if (score >= 70) return 'secondary'
  return 'destructive'
}

function formatTimeAgo(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMins / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

// ===================== QUIZ QUESTION HELPERS =====================
type QuestionType = 'multiple_choice' | 'multiple_answer' | 'true_false' | 'short_answer'

interface QuestionForm {
  id?: string
  /** Stable client-side key for drag-and-drop (questions may not have a DB id yet) */
  _key: string
  text: string
  type: QuestionType
  options: string[]
  correctAnswer: string[]
  explanation: string
  points: number
}

// Stable unique key for question cards (drag-and-drop identity). Avoids
// crypto.randomUUID for maximum compatibility across browsers/runtimes.
let questionKeyCounter = 0
function makeQuestionKey(): string {
  questionKeyCounter += 1
  return `qk-${Date.now().toString(36)}-${questionKeyCounter}`
}

// Parse a stored options string (JSON array or legacy comma-separated) into an array
function parseStoredOptions(stored: string): string[] {
  if (!stored) return []
  try {
    const parsed = JSON.parse(stored)
    if (Array.isArray(parsed)) return parsed.map((s) => String(s))
  } catch {
    // fall through to comma-split
  }
  return stored
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

// Parse a stored correctAnswer string into an array (for multiple_answer it's JSON, otherwise a single value)
function parseStoredCorrectAnswer(stored: string, type: string): string[] {
  if (!stored) return []
  if (type === 'multiple_answer') {
    try {
      const parsed = JSON.parse(stored)
      if (Array.isArray(parsed)) return parsed.map((s) => String(s))
    } catch {
      // fall through
    }
  }
  return [stored]
}

function serializeQuestionOptions(arr: string[]): string {
  return JSON.stringify(arr)
}

function serializeQuestionCorrectAnswer(arr: string[], type: string): string {
  if (type === 'multiple_answer') return JSON.stringify(arr)
  return arr[0] || ''
}

function makeEmptyQuestion(type: QuestionType = 'multiple_choice'): QuestionForm {
  if (type === 'true_false') {
    return {
      id: undefined,
      _key: makeQuestionKey(),
      text: '',
      type,
      options: ['True', 'False'],
      correctAnswer: ['True'],
      explanation: '',
      points: 1,
    }
  }
  if (type === 'short_answer') {
    return {
      id: undefined,
      _key: makeQuestionKey(),
      text: '',
      type,
      options: [],
      correctAnswer: [''],
      explanation: '',
      points: 1,
    }
  }
  return {
    id: undefined,
    _key: makeQuestionKey(),
    text: '',
    type,
    options: ['Option A', 'Option B', 'Option C', 'Option D'],
    correctAnswer: ['Option A'],
    explanation: '',
    points: 1,
  }
}

// When the question type changes, normalize options and correctAnswer arrays
function normalizeQuestionForTypeChange(q: QuestionForm): QuestionForm {
  if (q.type === 'true_false') {
    const opts = ['True', 'False']
    const correct = q.correctAnswer.filter((a) => a === 'True' || a === 'False')
    return { ...q, options: opts, correctAnswer: correct.length > 0 ? correct : ['True'] }
  }
  if (q.type === 'short_answer') {
    return { ...q, options: [], correctAnswer: q.correctAnswer.length > 0 ? q.correctAnswer : [''] }
  }
  // multiple_choice or multiple_answer
  const opts = q.options.length > 0 ? q.options : ['Option A', 'Option B', 'Option C', 'Option D']
  const correct = q.correctAnswer.filter((a) => opts.includes(a))
  return {
    ...q,
    options: opts,
    correctAnswer: correct.length > 0 ? correct : q.type === 'multiple_choice' ? [opts[0]] : [],
  }
}

// Convert a DB question (string options/correctAnswer) into a QuestionForm
function dbQuestionToForm(q: {
  id?: string
  text: string
  type: string
  options: string
  correctAnswer: string
  explanation: string | null
  points: number
}): QuestionForm {
  const type = (q.type as QuestionType) || 'multiple_choice'
  return {
    id: q.id,
    _key: q.id || makeQuestionKey(),
    text: q.text,
    type,
    options: parseStoredOptions(q.options),
    correctAnswer: parseStoredCorrectAnswer(q.correctAnswer, type),
    explanation: q.explanation || '',
    points: q.points,
  }
}

// Build the API payload for a question (serializes options & correctAnswer as strings)
function questionFormToApiPayload(q: QuestionForm) {
  return {
    text: q.text,
    type: q.type,
    options: serializeQuestionOptions(q.options),
    correctAnswer: serializeQuestionCorrectAnswer(q.correctAnswer, q.type),
    explanation: q.explanation,
    points: q.points,
  }
}

// Sortable answer-option row (drag-and-drop within a question's option list).
// The grip button carries the drag listeners so the radio/checkbox, text input
// and remove button stay fully interactive.
function SortableOptionRow({
  id,
  children,
}: {
  id: string
  children: React.ReactNode
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-2 rounded-md ${isDragging ? 'opacity-40' : ''}`}
    >
      <button
        type="button"
        aria-label="Drag to reorder this answer"
        title="Drag to reorder"
        {...attributes}
        {...listeners}
        className="flex h-7 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground/50 hover:bg-muted hover:text-muted-foreground active:cursor-grabbing"
        onClick={(e) => e.stopPropagation()}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      {children}
    </div>
  )
}

// Reusable question editor card used by both Create and Edit quiz dialogs.
// `dragHandle` (when provided) renders a grip button wired to the surrounding
// sortable list so instructors can drag questions into the right order.
function QuestionCard({
  question,
  index,
  onUpdate,
  onRemove,
  dragHandle,
}: {
  question: QuestionForm
  index: number
  onUpdate: (next: QuestionForm) => void
  onRemove: () => void
  dragHandle?: React.ReactNode
}) {
  const q = question

  // Sensors for the answer-option drag list (nested inside the question-list
  // DndContext — dnd-kit gives priority to the closest context)
  const optionSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const setType = (type: QuestionType) => {
    onUpdate(normalizeQuestionForTypeChange({ ...q, type }))
  }

  const setOptionText = (optIdx: number, text: string) => {
    const oldText = q.options[optIdx]
    const newOptions = q.options.map((o, i) => (i === optIdx ? text : o))
    // Keep correctAnswer in sync if it referenced the old text
    const newCorrect = q.correctAnswer.map((c) => (c === oldText ? text : c))
    onUpdate({ ...q, options: newOptions, correctAnswer: newCorrect })
  }

  const addOption = () => {
    const newOpt = `Option ${String.fromCharCode(65 + q.options.length)}`
    onUpdate({ ...q, options: [...q.options, newOpt] })
  }

  const removeOption = (optIdx: number) => {
    const removedText = q.options[optIdx]
    const newOptions = q.options.filter((_, i) => i !== optIdx)
    const newCorrect = q.correctAnswer.filter((c) => c !== removedText)
    onUpdate({ ...q, options: newOptions, correctAnswer: newCorrect })
  }

  const toggleCorrect = (optText: string) => {
    if (q.type === 'multiple_choice' || q.type === 'true_false') {
      onUpdate({ ...q, correctAnswer: [optText] })
    } else {
      // multiple_answer
      const has = q.correctAnswer.includes(optText)
      onUpdate({
        ...q,
        correctAnswer: has ? q.correctAnswer.filter((c) => c !== optText) : [...q.correctAnswer, optText],
      })
    }
  }

  return (
    <Card className="border-border/50 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium flex items-center gap-1.5">
          {dragHandle}
          Question {index + 1}
          {q.id && <span className="text-xs text-muted-foreground ml-1">(existing)</span>}
        </span>
        <Button variant="ghost" size="icon" className="h-7 w-7" type="button" onClick={onRemove}>
          <Trash2 className="h-3.5 w-3.5 text-destructive" />
        </Button>
      </div>
      <Input
        value={q.text}
        onChange={(e) => onUpdate({ ...q, text: e.target.value })}
        placeholder="Question text"
      />
      <div className="grid grid-cols-2 gap-3">
        <Select value={q.type} onValueChange={(v) => setType(v as QuestionType)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="multiple_choice">Multiple Choice (single answer)</SelectItem>
            <SelectItem value="multiple_answer">Multiple Answer (select all)</SelectItem>
            <SelectItem value="true_false">True / False</SelectItem>
            <SelectItem value="short_answer">Short Answer</SelectItem>
          </SelectContent>
        </Select>
        <div className="grid gap-1">
          <Label className="text-xs">Points</Label>
          <Input
            type="number"
            value={q.points}
            onChange={(e) => onUpdate({ ...q, points: Number(e.target.value) || 0 })}
            className="h-9"
          />
        </div>
      </div>

      {(q.type === 'multiple_choice' || q.type === 'multiple_answer') && (
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">
            {q.type === 'multiple_choice'
              ? 'Select the correct answer (radio):'
              : 'Select all correct answers (checkboxes):'}
          </Label>
          {/* Drag-and-drop reordering of the answer options — correcting a
              mis-numbered answer is a drag, not a delete + re-type. */}
          <DndContext
            sensors={optionSensors}
            collisionDetection={closestCenter}
            onDragEnd={(e) => {
              const { active, over } = e
              if (!over || active.id === over.id) return
              const oldIdx = q.options.indexOf(String(active.id))
              const newIdx = q.options.indexOf(String(over.id))
              if (oldIdx !== -1 && newIdx !== -1) {
                onUpdate({ ...q, options: arrayMove(q.options, oldIdx, newIdx) })
              }
            }}
          >
            <SortableContext items={q.options} strategy={verticalListSortingStrategy}>
              {q.options.map((opt, optIdx) => (
                <SortableOptionRow key={`${opt}-${optIdx}`} id={opt}>
                  {q.type === 'multiple_choice' ? (
                    <input
                      type="radio"
                      checked={q.correctAnswer.includes(opt)}
                      onChange={() => toggleCorrect(opt)}
                      className="h-4 w-4 shrink-0 accent-primary cursor-pointer"
                    />
                  ) : (
                    <Checkbox
                      checked={q.correctAnswer.includes(opt)}
                      onCheckedChange={() => toggleCorrect(opt)}
                      className="shrink-0"
                    />
                  )}
                  <Input
                    value={opt}
                    onChange={(e) => setOptionText(optIdx, e.target.value)}
                    placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                    className="flex-1 h-9"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    type="button"
                    onClick={() => removeOption(optIdx)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </SortableOptionRow>
              ))}
            </SortableContext>
          </DndContext>
          <p className="text-[11px] text-muted-foreground">
            Drag ⋮⋮ to reorder answers — numbering updates automatically.
          </p>
          <Button variant="outline" size="sm" type="button" onClick={addOption}>
            <Plus className="h-3 w-3 mr-1" /> Add Option
          </Button>
        </div>
      )}

      {q.type === 'true_false' && (
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">Correct answer:</Label>
          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                checked={q.correctAnswer.includes('True')}
                onChange={() => onUpdate({ ...q, correctAnswer: ['True'] })}
                className="h-4 w-4 accent-primary cursor-pointer"
              />
              <span className="text-sm">True</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                checked={q.correctAnswer.includes('False')}
                onChange={() => onUpdate({ ...q, correctAnswer: ['False'] })}
                className="h-4 w-4 accent-primary cursor-pointer"
              />
              <span className="text-sm">False</span>
            </label>
          </div>
        </div>
      )}

      {q.type === 'short_answer' && (
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">
            Expected answer (students must match this exactly):
          </Label>
          <Input
            value={q.correctAnswer[0] || ''}
            onChange={(e) => onUpdate({ ...q, correctAnswer: [e.target.value] })}
            placeholder="Expected answer"
          />
        </div>
      )}

      <Input
        value={q.explanation}
        onChange={(e) => onUpdate({ ...q, explanation: e.target.value })}
        placeholder="Explanation (optional)"
      />
    </Card>
  )
}

// ─── Question list drag-and-drop (shared by Create & Edit quiz dialogs) ───────
//
// Wraps the question cards in a sortable list. Grabbing a card's ⋮⋮ handle
// lifts it into a floating "drag overlay" pill and the other cards animate
// out of the way; dropping it renumbers the questions automatically.

function SortableQuestionCard({
  question,
  index,
  onUpdate,
  onRemove,
}: {
  question: QuestionForm
  index: number
  onUpdate: (next: QuestionForm) => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: question._key,
  })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? 'opacity-40' : ''}
    >
      <QuestionCard
        question={question}
        index={index}
        onUpdate={onUpdate}
        onRemove={onRemove}
        dragHandle={
          <button
            type="button"
            aria-label="Drag to reorder this question"
            title="Drag to reorder"
            {...attributes}
            {...listeners}
            className="flex h-7 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground/50 hover:bg-muted hover:text-muted-foreground active:cursor-grabbing"
            onClick={(e) => e.stopPropagation()}
          >
            <GripVertical className="h-4 w-4" />
          </button>
        }
      />
    </div>
  )
}

function QuestionsDnDList({
  questions,
  onReorder,
  onUpdate,
  onRemove,
}: {
  questions: QuestionForm[]
  onReorder: (next: QuestionForm[]) => void
  onUpdate: (index: number, next: QuestionForm) => void
  onRemove: (index: number) => void
}) {
  const [activeKey, setActiveKey] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const activeIdx = questions.findIndex((q) => q._key === activeKey)
  const activeQuestion = activeIdx >= 0 ? questions[activeIdx] : null

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={(event) => setActiveKey(String(event.active.id))}
      onDragCancel={() => setActiveKey(null)}
      onDragEnd={(event) => {
        setActiveKey(null)
        const { active, over } = event
        if (!over || active.id === over.id) return
        const oldIdx = questions.findIndex((q) => q._key === active.id)
        const newIdx = questions.findIndex((q) => q._key === over.id)
        if (oldIdx !== -1 && newIdx !== -1) {
          onReorder(arrayMove(questions, oldIdx, newIdx))
        }
      }}
    >
      <SortableContext items={questions.map((q) => q._key)} strategy={verticalListSortingStrategy}>
        <div className="space-y-3">
          {questions.map((q, idx) => (
            <SortableQuestionCard
              key={q._key}
              question={q}
              index={idx}
              onUpdate={(next) => onUpdate(idx, next)}
              onRemove={() => onRemove(idx)}
            />
          ))}
        </div>
      </SortableContext>
      <DragOverlay dropAnimation={{ duration: 220, easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)' }}>
        {activeQuestion ? (
          <div className="flex max-w-[600px] rotate-1 scale-[1.02] items-center gap-2 rounded-lg border border-primary/40 bg-card px-4 py-3 shadow-xl">
            <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="truncate text-sm font-medium">
              Question {activeIdx + 1}: {activeQuestion.text || 'Untitled question'}
            </span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

// ===================== SIDEBAR =====================
function InstructorSidebar({
  currentPage,
  onNavigate,
  currentUser,
  onSignOut,
}: {
  currentPage: string
  onNavigate: (page: string) => void
  currentUser: { id: string; name: string; email: string; avatar?: string; role?: string }
  onSignOut: () => void
}) {
  const getInitials = (name: string) =>
    name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)

  return (
    <div className="flex flex-col h-full bg-white border-r border-border/50">
      {/* Logo */}
      <div className="p-4 border-b border-border/50">
        <button
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 transition-opacity hover:opacity-80 w-full"
        >
          <img
            src="/logo.png"
            alt="DreamCraft Christian Institute"
            className="h-8 w-8 rounded-lg object-cover"
          />
          <div className="flex flex-col">
            <span className="text-sm font-bold leading-tight text-foreground tracking-tight">
              DreamCraft
            </span>
            <span className="text-[9px] font-medium text-muted-foreground leading-tight tracking-wider uppercase">
              Instructor Portal
            </span>
          </div>
        </button>
      </div>

      {/* Nav Items */}
      <ScrollArea className="flex-1 py-3">
        <nav className="px-3 space-y-1">
          {sidebarNavItems.map((item) => {
            const Icon = item.icon
            const isActive = currentPage === item.page
            return (
              <button
                key={item.page}
                onClick={() => onNavigate(item.page)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                  isActive
                    ? 'text-primary bg-primary/5 border border-primary/10'
                    : 'text-muted-foreground hover:text-foreground hover:bg-accent border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
                {item.page === 'instructor-grading' && (
                  <Badge className="ml-auto bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0">
                    !
                  </Badge>
                )}
              </button>
            )
          })}
        </nav>

        <div className="px-3 mt-4">
          <Separator className="mb-3" />
          <button
            onClick={() => onNavigate('dashboard')}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent rounded-lg transition-colors"
          >
            <GraduationCap className="h-4 w-4 shrink-0" />
            Student View
            <ChevronRight className="h-3 w-3 ml-auto" />
          </button>
        </div>
      </ScrollArea>

      {/* User Info */}
      <div className="p-3 border-t border-border/50">
        <div className="flex items-center gap-3 p-2 rounded-lg bg-muted/50">
          <UserAvatar
            src={currentUser.avatar}
            name={currentUser.name}
            className="h-9 w-9"
            fallbackClassName="bg-primary/10 text-primary text-xs font-semibold"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground truncate">{currentUser.name}</p>
            <p className="text-[10px] text-muted-foreground truncate capitalize">{currentUser.role || 'Instructor'}</p>
          </div>
          <button
            onClick={onSignOut}
            className="p-1.5 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
            title="Sign Out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}

// ===================== DASHBOARD SECTION =====================
function DashboardSection({
  data,
  onNavigate,
}: {
  data: InstructorData
  onNavigate: (page: string) => void
}) {
  const { summary, courses, pendingSubmissions } = data

  const recentActivity = courses
    .flatMap((c) =>
      c.enrollments
        .filter((e) => e.lastAccessedAt)
        .sort((a, b) => new Date(b.lastAccessedAt).getTime() - new Date(a.lastAccessedAt).getTime())
        .slice(0, 1)
        .map((e) => ({
          ...e,
          courseTitle: c.title,
          courseId: c.id,
        }))
    )
    .sort((a, b) => new Date(b.lastAccessedAt).getTime() - new Date(a.lastAccessedAt).getTime())
    .slice(0, 5)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Instructor Dashboard</h1>
        <p className="text-muted-foreground mt-1">Overview of your courses and student activity</p>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold">{summary.totalCourses}</p>
                <p className="text-xs text-muted-foreground">My Courses</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold">{summary.totalStudents}</p>
                <p className="text-xs text-muted-foreground">Total Students</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold">{summary.activeStudents}</p>
                <p className="text-xs text-muted-foreground">Active Students</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold">{summary.pendingSubmissions}</p>
                <p className="text-xs text-muted-foreground">Pending Grades</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold">{summary.avgGrade}%</p>
                <p className="text-xs text-muted-foreground">Average Grade</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Courses & Submissions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* My Courses */}
        <div className="lg:col-span-2">
          <Card className="border-border/50">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-primary" />
                  My Courses
                </CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-primary"
                  onClick={() => onNavigate('instructor-courses')}
                >
                  View All <ArrowRight className="h-3 w-3 ml-1" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {courses.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-6">No courses assigned</p>
              ) : (
                courses.slice(0, 5).map((course) => {
                  const avgProgress =
                    course.enrollments.length > 0
                      ? Math.round(
                          course.enrollments.reduce((s, e) => s + e.progress, 0) /
                            course.enrollments.length
                        )
                      : 0
                  const avgGrade =
                    course.enrollments.filter((e) => e.overallGrade > 0).length > 0
                      ? Math.round(
                          course.enrollments
                            .filter((e) => e.overallGrade > 0)
                            .reduce((s, e) => s + e.overallGrade, 0) /
                            course.enrollments.filter((e) => e.overallGrade > 0).length
                        )
                      : 0

                  return (
                    <div
                      key={course.id}
                      className="flex items-center gap-4 p-3 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer"
                      onClick={() => onNavigate('instructor-courses')}
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-50 to-emerald-50 text-primary shrink-0">
                        <BookOpen className="h-5 w-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-semibold text-foreground truncate">
                          {course.title}
                        </h4>
                        <div className="flex items-center gap-3 mt-1">
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {course.enrollments.length}
                          </span>
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Star className="h-3 w-3" />
                            {avgGrade}%
                          </span>
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <TrendingUp className="h-3 w-3" />
                            {avgProgress}%
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>
        </div>

        {/* Pending Submissions */}
        <div>
          <Card className="border-border/50">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg flex items-center gap-2">
                  <ClipboardCheck className="h-5 w-5 text-amber-600" />
                  Pending
                </CardTitle>
                {pendingSubmissions.length > 0 && (
                  <Badge className="bg-amber-100 text-amber-800 text-xs">
                    {pendingSubmissions.length}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="max-h-72">
                {pendingSubmissions.length === 0 ? (
                  <div className="text-center py-6">
                    <CheckCircle className="h-8 w-8 text-emerald-300 mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">All caught up!</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pendingSubmissions.slice(0, 8).map((sub) => (
                      <div
                        key={sub.id}
                        className="p-3 rounded-lg border border-border/50 hover:border-primary/20 cursor-pointer transition-colors"
                        onClick={() => onNavigate('instructor-grading')}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <Avatar className="h-6 w-6">
                            <AvatarFallback className="bg-primary/10 text-primary text-[10px]">
                              {sub.user.name
                                .split(' ')
                                .map((n: string) => n[0])
                                .join('')
                                .toUpperCase()
                                .slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-xs font-medium text-foreground truncate">
                            {sub.user.name}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground truncate">
                          {sub.assignment.title}
                        </p>
                        <p className="text-[10px] text-muted-foreground mt-1">
                          {formatTimeAgo(sub.submittedAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Recent Activity & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Student Activity */}
        <Card className="border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Recent Student Activity
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentActivity.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No recent activity</p>
            ) : (
              <div className="space-y-3">
                {recentActivity.map((activity) => (
                  <div key={activity.id} className="flex items-center gap-3">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={activity.user.avatar || undefined} />
                      <AvatarFallback className="bg-primary/10 text-primary text-xs">
                        {activity.user.name
                          .split(' ')
                          .map((n: string) => n[0])
                          .join('')
                          .toUpperCase()
                          .slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {activity.user.name}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {activity.courseTitle} · {Math.round(activity.progress)}%
                      </p>
                    </div>
                    <span className="text-[10px] text-muted-foreground shrink-0">
                      {formatTimeAgo(activity.lastAccessedAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card className="border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <button
              onClick={() => onNavigate('instructor-grading')}
              className="w-full flex items-center gap-3 p-3 rounded-lg border border-border/50 hover:border-primary/20 hover:bg-primary/5 transition-colors"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-700 shrink-0">
                <ClipboardCheck className="h-4 w-4" />
              </div>
              <div className="text-left">
                <p className="text-sm font-medium text-foreground">Grade Submissions</p>
                <p className="text-xs text-muted-foreground">
                  {summary.pendingSubmissions} pending
                </p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground ml-auto" />
            </button>
            <button
              onClick={() => onNavigate('instructor-students')}
              className="w-full flex items-center gap-3 p-3 rounded-lg border border-border/50 hover:border-primary/20 hover:bg-primary/5 transition-colors"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 shrink-0">
                <Users className="h-4 w-4" />
              </div>
              <div className="text-left">
                <p className="text-sm font-medium text-foreground">View Students</p>
                <p className="text-xs text-muted-foreground">{summary.totalStudents} enrolled</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground ml-auto" />
            </button>
            <button
              onClick={() => onNavigate('instructor-courses')}
              className="w-full flex items-center gap-3 p-3 rounded-lg border border-border/50 hover:border-primary/20 hover:bg-primary/5 transition-colors"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                <BookOpen className="h-4 w-4" />
              </div>
              <div className="text-left">
                <p className="text-sm font-medium text-foreground">Manage Course</p>
                <p className="text-xs text-muted-foreground">{summary.totalCourses} courses</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground ml-auto" />
            </button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ===================== FILE UPLOAD HELPER =====================
// Uploads a file to /api/upload and returns the relative URL
// (/uploads/<uuid>-<name>). Shows a toast on failure so the instructor
// knows the upload didn't go through (prevents the silent "image saved
// as null" bug where the dashboard then shows a placeholder).
async function uploadFile(file: File, label = 'Image'): Promise<string | null> {
  const formData = new FormData()
  formData.append('file', file)
  try {
    const res = await fetch('/api/upload', { method: 'POST', body: formData })
    if (res.ok) {
      const data = await res.json()
      if (typeof data.url !== 'string' || !data.url) {
        toast.error(`${label} upload failed: no file URL was returned`)
        return null
      }
      return data.url
    }
    // Try to extract a useful error message
    let msg = `Upload failed (HTTP ${res.status})`
    try {
      const err = await res.json()
      if (err?.error) msg = err.error
    } catch { /* ignore */ }
    toast.error(`${label} upload failed: ${msg}`)
    return null
  } catch (err) {
    console.error('Upload error:', err)
    toast.error(`${label} upload failed — network error. Please try again.`)
    return null
  }
}

// ===================== MY COURSES SECTION =====================
function MyCoursesSection({ data, onRefresh }: { data: InstructorData; onRefresh: () => void }) {
  const { currentUser } = useAppStore()
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [managingCourseId, setManagingCourseId] = useState<string | null>(null)
  const [newCourse, setNewCourse] = useState({
    title: '',
    description: '',
    category: 'Life Coaching',
    level: 'Beginner',
    duration: '8 weeks',
    image: '',
    featured: false,
    previewAllowed: false,
    certPath: false,
    diplomaPath: false,
    degreePath: false,
    lifeCoachingPath: false,
  })
  const [editCourse, setEditCourse] = useState({
    id: '',
    title: '',
    description: '',
    category: 'Life Coaching',
    level: 'Beginner',
    duration: '8 weeks',
    image: '',
    featured: false,
    previewAllowed: false,
    certPath: false,
    diplomaPath: false,
    degreePath: false,
    lifeCoachingPath: false,
  })
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [editImageFile, setEditImageFile] = useState<File | null>(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadingEditImage, setUploadingEditImage] = useState(false)
  const [deletingCourseId, setDeletingCourseId] = useState<string | null>(null)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)

  const handleCreateCourse = async () => {
    if (!newCourse.title || !newCourse.description || !currentUser) return
    setCreating(true)
    try {
      let imageUrl = newCourse.image

      if (imageFile) {
        setUploadingImage(true)
        const url = await uploadFile(imageFile)
        setUploadingImage(false)
        if (url) {
          imageUrl = url
        } else {
          // Upload already showed an error toast. Stop the save so the
          // instructor can fix the upload instead of silently saving null.
          setCreating(false)
          return
        }
      }

      const res = await fetch('/api/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          ...newCourse,
          image: imageUrl,
          instructor: currentUser.name,
          userId: currentUser.id,
        }),
      })
      if (res.ok) {
        toast.success(imageUrl ? 'Course created with image' : 'Course created')
        setShowCreateDialog(false)
        setNewCourse({ title: '', description: '', category: 'Life Coaching', level: 'Beginner', duration: '8 weeks', image: '', featured: false, previewAllowed: false, certPath: false, diplomaPath: false, degreePath: false, lifeCoachingPath: false })
        setImageFile(null)
        onRefresh()
      } else {
        const err = await res.json().catch(() => ({}))
        toast.error(err?.error || 'Failed to create course')
      }
    } catch (err) {
      console.error('Error creating course:', err)
      toast.error('Failed to create course — please try again')
    } finally {
      setCreating(false)
      setUploadingImage(false)
    }
  }

  const openEditDialog = (course: InstructorCourse) => {
      setEditCourse({
        id: course.id,
        title: course.title,
        description: course.description,
        category: course.category,
        level: course.level,
        duration: course.duration,
        image: course.image || '',
        featured: course.featured ?? false,
        previewAllowed: course.previewAllowed ?? false,
        certPath: (course as any).certPath || false,
        diplomaPath: (course as any).diplomaPath || false,
        degreePath: (course as any).degreePath || false,
        lifeCoachingPath: (course as any).lifeCoachingPath || false,
      })
    setEditImageFile(null)
    setEditingCourseId(course.id)
    setShowEditDialog(true)
  }

  const handleEditCourse = async () => {
    if (!editCourse.title || !editCourse.description || !currentUser || !editingCourseId) return
    setSaving(true)
    try {
      let imageUrl = editCourse.image

      if (editImageFile) {
        setUploadingEditImage(true)
        const url = await uploadFile(editImageFile)
        setUploadingEditImage(false)
        if (url) {
          imageUrl = url
        } else {
          // Upload already showed an error toast. Stop the save so the
          // instructor can fix the upload instead of silently losing the
          // existing image (the API would save null over the old URL).
          setSaving(false)
          return
        }
      }

      const res = await fetch('/api/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update',
          ...editCourse,
          id: editingCourseId,
          image: imageUrl,
          userId: currentUser.id,
        }),
      })
      if (res.ok) {
        toast.success(editImageFile ? 'Course updated with new image' : 'Course updated')
        setShowEditDialog(false)
        setEditingCourseId(null)
        setEditImageFile(null)
        onRefresh()
      } else {
        const err = await res.json().catch(() => ({}))
        toast.error(err?.error || 'Failed to update course')
      }
    } catch (err) {
      console.error('Error updating course:', err)
      toast.error('Failed to update course — please try again')
    } finally {
      setSaving(false)
      setUploadingEditImage(false)
    }
  }

  const handleDeleteCourse = async (courseId: string) => {
    setSaving(true)
    try {
      const res = await fetch('/api/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete',
          id: courseId,
          userId: currentUser?.id,
        }),
      })
      if (res.ok) {
        setShowDeleteDialog(false)
        setDeletingCourseId(null)
        onRefresh()
      } else {
        const err = await res.json()
        console.error('Error deleting course:', err.error)
      }
    } catch (err) {
      console.error('Error deleting course:', err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {currentUser?.role === 'admin' ? 'All Courses' : 'My Courses'}
          </h1>
          <p className="text-muted-foreground mt-1">
            {currentUser?.role === 'admin'
              ? 'Manage any course on the platform (admin access)'
              : 'Manage your assigned courses'}
          </p>
        </div>
        <Button
          className="bg-primary hover:bg-primary/90"
          size="sm"
          onClick={() => setShowCreateDialog(true)}
        >
          <Plus className="h-4 w-4 mr-1.5" />
          Create New Course
        </Button>
      </div>

      {/* Create Course Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="sm:max-w-[525px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Course</DialogTitle>
            <DialogDescription>Add a new course to the DreamCraft Christian Institute curriculum.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="course-title">Title *</Label>
              <Input
                id="course-title"
                value={newCourse.title}
                onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })}
                placeholder="e.g. Foundations of Christian Faith"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="course-desc">Description *</Label>
              <RichTextEditor
                value={newCourse.description}
                onChange={(md) => setNewCourse({ ...newCourse, description: md })}
                placeholder="Describe the course… use the toolbar for headings, bold, italic, lists and more."
                minHeight={130}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Category</Label>
                <Select value={newCourse.category} onValueChange={(v) => setNewCourse({ ...newCourse, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Life Coaching">Life Coaching</SelectItem>
                    <SelectItem value="Leadership">Leadership</SelectItem>
                    <SelectItem value="Ministry">Ministry</SelectItem>
                    <SelectItem value="Management">Management</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Level</Label>
                <Select value={newCourse.level} onValueChange={(v) => setNewCourse({ ...newCourse, level: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Beginner">Beginner</SelectItem>
                    <SelectItem value="Intermediate">Intermediate</SelectItem>
                    <SelectItem value="Advanced">Advanced</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="course-duration">Duration</Label>
                <Input
                  id="course-duration"
                  value={newCourse.duration}
                  onChange={(e) => setNewCourse({ ...newCourse, duration: e.target.value })}
                  placeholder="e.g. 8 weeks"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Course Image</Label>
              <div className="grid gap-3">
                {/* Image preview OR upload dropzone */}
                {(newCourse.image || imageFile) ? (
                  <div className="relative w-full h-40 rounded-lg overflow-hidden border border-border/50 bg-muted">
                    <img
                      src={imageFile ? URL.createObjectURL(imageFile) : normalizeImageUrl(newCourse.image)}
                      alt="Course preview"
                      className="w-full h-full object-cover"
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.opacity = '0.3' }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
                    <button
                      type="button"
                      onClick={() => { setImageFile(null); setNewCourse({ ...newCourse, image: '' }) }}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-destructive transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-white/90 truncate">
                        {imageFile ? imageFile.name : (isGoogleDriveImage(newCourse.image) ? 'Google Drive image' : 'Image URL')}
                      </span>
                      {!imageFile && (
                        <label className="text-[10px] text-white bg-primary/80 hover:bg-primary px-2 py-0.5 rounded cursor-pointer">
                          Replace
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0]
                              if (f) { setImageFile(f); setNewCourse({ ...newCourse, image: '' }) }
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-border/60 rounded-lg cursor-pointer hover:border-primary/60 hover:bg-primary/5 transition-colors gap-2">
                    <div className="flex items-center justify-center w-12 h-12 rounded-full bg-primary/10">
                      <Upload className="h-6 w-6 text-primary" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-medium text-foreground">Click to upload course image</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">JPEG, PNG, WebP — max 5MB</p>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) setImageFile(f)
                      }}
                    />
                  </label>
                )}
                {/* URL input (always available as alternative) */}
                <div className="grid gap-1.5">
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="Or paste image URL (direct link or Google Drive share link)..."
                      value={imageFile ? '' : newCourse.image}
                      onChange={(e) => { setImageFile(null); setNewCourse({ ...newCourse, image: e.target.value }) }}
                      disabled={!!imageFile}
                    />
                    {!imageFile && !newCourse.image && (
                      <label className="shrink-0 inline-flex items-center justify-center h-9 px-3 rounded-md bg-primary text-primary-foreground text-sm font-medium cursor-pointer hover:bg-primary/90 transition-colors">
                        <ImageIcon className="h-4 w-4 mr-1.5" />
                        Browse
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) setImageFile(f)
                          }}
                        />
                      </label>
                    )}
                  </div>
                  {isGoogleDriveImage(newCourse.image) && (
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-900">
                      Google Drive file detected. For the image to display on the course card, the file must be shared as <strong>“Anyone with the link”</strong> in Google Drive.
                    </p>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="course-featured"
                checked={newCourse.featured}
                onCheckedChange={(checked) => setNewCourse({ ...newCourse, featured: checked })}
              />
              <Label htmlFor="course-featured" className="flex items-center gap-1.5">
                <Star className="h-3.5 w-3.5 text-amber-600" />
                Featured Course (highlight on the course catalog)
              </Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="course-previewAllowed"
                checked={newCourse.previewAllowed}
                onCheckedChange={(checked) => setNewCourse({ ...newCourse, previewAllowed: checked })}
              />
              <Label htmlFor="course-previewAllowed" className="flex items-center gap-1.5">
                <Eye className="h-3.5 w-3.5 text-sky-600" />
                Allow free preview (un-enrolled users can browse lessons)
              </Label>
            </div>
            <Separator className="my-2" />
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Credential Path</p>
            <div className="flex items-center gap-3">
              <Switch
                id="course-certPath"
                checked={newCourse.certPath}
                onCheckedChange={(checked) => setNewCourse({ ...newCourse, certPath: checked })}
              />
              <Label htmlFor="course-certPath" className="flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-amber-600" />
                Certificate in Ministry Path
              </Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="course-diplomaPath"
                checked={newCourse.diplomaPath}
                onCheckedChange={(checked) => setNewCourse({ ...newCourse, diplomaPath: checked })}
              />
              <Label htmlFor="course-diplomaPath" className="flex items-center gap-1.5">
                <GraduationCap className="h-3.5 w-3.5 text-emerald-600" />
                Diploma in Ministry Path
              </Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="course-degreePath"
                checked={newCourse.degreePath}
                onCheckedChange={(checked) => setNewCourse({ ...newCourse, degreePath: checked })}
              />
              <Label htmlFor="course-degreePath" className="flex items-center gap-1.5">
                <GraduationCap className="h-3.5 w-3.5 text-purple-600" />
                Degree in Ministry Path
              </Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="course-lifeCoachingPath"
                checked={newCourse.lifeCoachingPath}
                onCheckedChange={(checked) => setNewCourse({ ...newCourse, lifeCoachingPath: checked })}
              />
              <Label htmlFor="course-lifeCoachingPath" className="flex items-center gap-1.5">
                <Heart className="h-3.5 w-3.5 text-rose-600" />
                Certificate in Life Coaching Path
              </Label>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={creating || uploadingImage}>Cancel</Button>
            </DialogClose>
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={handleCreateCourse}
              disabled={!newCourse.title || !newCourse.description || creating || uploadingImage}
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Plus className="h-4 w-4 mr-1.5" />}
              {creating ? (uploadingImage ? 'Uploading image…' : 'Creating…') : 'Create Course'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Course Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="sm:max-w-[525px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Course</DialogTitle>
            <DialogDescription>Update the course details.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="edit-course-title">Title *</Label>
              <Input
                id="edit-course-title"
                value={editCourse.title}
                onChange={(e) => setEditCourse({ ...editCourse, title: e.target.value })}
                placeholder="e.g. Foundations of Christian Faith"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-course-desc">Description *</Label>
              <RichTextEditor
                value={editCourse.description}
                onChange={(md) => setEditCourse({ ...editCourse, description: md })}
                placeholder="Describe the course… use the toolbar for headings, bold, italic, lists and more."
                minHeight={130}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Category</Label>
                <Select value={editCourse.category} onValueChange={(v) => setEditCourse({ ...editCourse, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Life Coaching">Life Coaching</SelectItem>
                    <SelectItem value="Leadership">Leadership</SelectItem>
                    <SelectItem value="Ministry">Ministry</SelectItem>
                    <SelectItem value="Management">Management</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Level</Label>
                <Select value={editCourse.level} onValueChange={(v) => setEditCourse({ ...editCourse, level: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Beginner">Beginner</SelectItem>
                    <SelectItem value="Intermediate">Intermediate</SelectItem>
                    <SelectItem value="Advanced">Advanced</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="edit-course-duration">Duration</Label>
                <Input
                  id="edit-course-duration"
                  value={editCourse.duration}
                  onChange={(e) => setEditCourse({ ...editCourse, duration: e.target.value })}
                  placeholder="e.g. 8 weeks"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Course Image</Label>
              <div className="grid gap-3">
                {/* Image preview OR upload dropzone */}
                {(editCourse.image || editImageFile) ? (
                  <div className="relative w-full h-40 rounded-lg overflow-hidden border border-border/50 bg-muted">
                    <img
                      src={editImageFile ? URL.createObjectURL(editImageFile) : normalizeImageUrl(editCourse.image)}
                      alt="Course preview"
                      className="w-full h-full object-cover"
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.opacity = '0.3' }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
                    <button
                      type="button"
                      onClick={() => { setEditImageFile(null); setEditCourse({ ...editCourse, image: '' }) }}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-destructive transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-white/90 truncate">
                        {editImageFile ? editImageFile.name : (isGoogleDriveImage(editCourse.image) ? 'Google Drive image' : 'Image URL')}
                      </span>
                      {!editImageFile && (
                        <label className="text-[10px] text-white bg-primary/80 hover:bg-primary px-2 py-0.5 rounded cursor-pointer">
                          Replace
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0]
                              if (f) { setEditImageFile(f); setEditCourse({ ...editCourse, image: '' }) }
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-border/60 rounded-lg cursor-pointer hover:border-primary/60 hover:bg-primary/5 transition-colors gap-2">
                    <div className="flex items-center justify-center w-12 h-12 rounded-full bg-primary/10">
                      <Upload className="h-6 w-6 text-primary" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-medium text-foreground">Click to upload course image</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">JPEG, PNG, WebP — max 5MB</p>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) setEditImageFile(f)
                      }}
                    />
                  </label>
                )}
                {/* URL input (always available as alternative) */}
                <div className="grid gap-1.5">
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="Or paste image URL (direct link or Google Drive share link)..."
                      value={editImageFile ? '' : editCourse.image}
                      onChange={(e) => { setEditImageFile(null); setEditCourse({ ...editCourse, image: e.target.value }) }}
                      disabled={!!editImageFile}
                    />
                    {!editImageFile && !editCourse.image && (
                      <label className="shrink-0 inline-flex items-center justify-center h-9 px-3 rounded-md bg-primary text-primary-foreground text-sm font-medium cursor-pointer hover:bg-primary/90 transition-colors">
                        <ImageIcon className="h-4 w-4 mr-1.5" />
                        Browse
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) setEditImageFile(f)
                          }}
                        />
                      </label>
                    )}
                  </div>
                  {isGoogleDriveImage(editCourse.image) && (
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-900">
                      Google Drive file detected. For the image to display on the course card, the file must be shared as <strong>“Anyone with the link”</strong> in Google Drive.
                    </p>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="edit-course-featured"
                checked={editCourse.featured}
                onCheckedChange={(checked) => setEditCourse({ ...editCourse, featured: checked })}
              />
              <Label htmlFor="edit-course-featured" className="flex items-center gap-1.5">
                <Star className="h-3.5 w-3.5 text-amber-600" />
                Featured Course (highlight on the course catalog)
              </Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="edit-course-previewAllowed"
                checked={editCourse.previewAllowed}
                onCheckedChange={(checked) => setEditCourse({ ...editCourse, previewAllowed: checked })}
              />
              <Label htmlFor="edit-course-previewAllowed" className="flex items-center gap-1.5">
                <Eye className="h-3.5 w-3.5 text-sky-600" />
                Allow free preview (un-enrolled users can browse lessons)
              </Label>
            </div>
            <Separator className="my-2" />
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Credential Path</p>
            <div className="flex items-center gap-3">
              <Switch
                id="edit-course-certPath"
                checked={editCourse.certPath}
                onCheckedChange={(checked) => setEditCourse({ ...editCourse, certPath: checked })}
              />
              <Label htmlFor="edit-course-certPath" className="flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-amber-600" />
                Certificate in Ministry Path
              </Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="edit-course-diplomaPath"
                checked={editCourse.diplomaPath}
                onCheckedChange={(checked) => setEditCourse({ ...editCourse, diplomaPath: checked })}
              />
              <Label htmlFor="edit-course-diplomaPath" className="flex items-center gap-1.5">
                <GraduationCap className="h-3.5 w-3.5 text-emerald-600" />
                Diploma in Ministry Path
              </Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="edit-course-degreePath"
                checked={editCourse.degreePath}
                onCheckedChange={(checked) => setEditCourse({ ...editCourse, degreePath: checked })}
              />
              <Label htmlFor="edit-course-degreePath" className="flex items-center gap-1.5">
                <GraduationCap className="h-3.5 w-3.5 text-purple-600" />
                Degree in Ministry Path
              </Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="edit-course-lifeCoachingPath"
                checked={editCourse.lifeCoachingPath}
                onCheckedChange={(checked) => setEditCourse({ ...editCourse, lifeCoachingPath: checked })}
              />
              <Label htmlFor="edit-course-lifeCoachingPath" className="flex items-center gap-1.5">
                <Heart className="h-3.5 w-3.5 text-rose-600" />
                Certificate in Life Coaching Path
              </Label>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={saving || uploadingEditImage}>Cancel</Button>
            </DialogClose>
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={handleEditCourse}
              disabled={!editCourse.title || !editCourse.description || saving || uploadingEditImage}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Save className="h-4 w-4 mr-1.5" />}
              {saving ? (uploadingEditImage ? 'Uploading image…' : 'Saving…') : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Course Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Delete Course</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this course? This action cannot be undone. All modules, lessons, quizzes, assignments, and student enrollments will be permanently removed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button
              variant="destructive"
              onClick={() => deletingCourseId && handleDeleteCourse(deletingCourseId)}
              disabled={saving}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Trash2 className="h-4 w-4 mr-1.5" />}
              Delete Course
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {managingCourseId ? (
        <CourseManagementView
          courseId={managingCourseId}
          course={data.courses.find((c) => c.id === managingCourseId)}
          onBack={() => setManagingCourseId(null)}
          onRefresh={onRefresh}
        />
      ) : data.courses.length === 0 ? (
        <Card className="border-border/50">
          <CardContent className="p-12 text-center">
            <BookOpen className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">No Courses Assigned</h3>
            <p className="text-muted-foreground">You haven&apos;t been assigned any courses yet.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.courses.map((course) => {
            const avgProgress =
              course.enrollments.length > 0
                ? Math.round(
                    course.enrollments.reduce((s, e) => s + e.progress, 0) /
                      course.enrollments.length
                  )
                : 0
            const avgGrade =
              course.enrollments.filter((e) => e.overallGrade > 0).length > 0
                ? Math.round(
                    course.enrollments
                      .filter((e) => e.overallGrade > 0)
                      .reduce((s, e) => s + e.overallGrade, 0) /
                      course.enrollments.filter((e) => e.overallGrade > 0).length
                  )
                : 0

            return (
              <Card key={course.id} className="border-border/50 transition-all">
                <CardContent className="p-5">
                  <div className="flex items-start gap-4">
                    {normalizeImageUrl(course.image) ? (
                      <div className="h-12 w-12 rounded-xl overflow-hidden shrink-0">
                        <CourseImage
                          src={course.image}
                          alt={course.title}
                          className="w-full h-full"
                          imgClassName="w-full h-full object-cover"
                          showPlaceholder={false}
                        />
                      </div>
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-amber-50 to-emerald-50 text-primary shrink-0">
                        <BookOpen className="h-6 w-6" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        {course.featured && (
                          <Badge className="bg-amber-600 text-white text-[10px] gap-0.5">
                            <Star className="h-2.5 w-2.5 fill-current" />
                            Featured
                          </Badge>
                        )}
                        <Badge className="bg-amber-100 text-amber-800 text-[10px]">
                          {course.category}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {course.level}
                        </Badge>
                      </div>
                      <h3 className="font-semibold text-foreground mb-1">{course.title}</h3>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          {course.enrollments.length} students
                        </span>
                        <span className="flex items-center gap-1">
                          <TrendingUp className="h-3 w-3" />
                          {avgProgress}% avg progress
                        </span>
                        <span className="flex items-center gap-1">
                          <Star className="h-3 w-3" />
                          {avgGrade}% avg grade
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 ml-auto">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setManagingCourseId(course.id)}
                      >
                        <FolderOpen className="h-4 w-4 mr-1.5" />
                        Manage
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditDialog(course)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => { setDeletingCourseId(course.id); setShowDeleteDialog(true) }}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ===================== COURSE MANAGEMENT VIEW =====================
interface LessonData {
  id: string
  title: string
  type: string
  duration: string
  order: number
  videoUrl: string | null
  audioUrl: string | null
  codeSnippet: string | null
  pdfUrl: string | null
  presentationUrl: string | null
  embedCode: string | null
  externalUrl: string | null
  resourceUrl: string | null
  content: string
}

interface QuizData {
  id: string
  title: string
  type: string
  isFinalExam: boolean
  timeLimit: number
  passingScore: number
  maxAttempts: number
  order: number
  _count: { questions: number; attempts: number }
}

interface ModuleData {
  id: string
  title: string
  description: string | null
  order: number
  lessons: LessonData[]
  quizzes: QuizData[]
  assignments: AssignmentInfo[]
  _count: { lessons: number; quizzes: number; assignments: number }
}

interface AssignmentInfo {
  id: string
  title: string
  description: string | null
  type: string // 'written' | 'file' | 'online'
  maxScore: number
  dueDate: string | null
  order: number
  moduleId: string
  _count?: { submissions: number }
}

// ─── Course builder drag-and-drop (quizzes between modules) ───────────────────
//
// Lets the instructor GRAB a quiz and drop it where it belongs instead of
// deleting and recreating it in the right module:
//   • drag a quiz row  → drop on another module's header = move it there
//   • drag a quiz row  → drop on the Final Exam card = promote it to final exam
//   • drag within the same module list → reorder
// Module headers and the Final Exam card highlight while a quiz hovers over
// them, and a floating DragOverlay pill follows the cursor for the "grabbed"
// feel. A dropdown "Move to" fallback is also available for accessibility.

function SortableQuizRow({
  quiz,
  moduleId,
  moduleOptions,
  onEdit,
  onDelete,
  onMoveTo,
}: {
  quiz: QuizData
  moduleId: string
  moduleOptions: { id: string; title: string }[]
  onEdit: () => void
  onDelete: () => void
  onMoveTo: (target: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: quiz.id,
    data: { type: 'quiz', moduleId, quiz },
  })

  const isFinal = quiz.isFinalExam
  const others = moduleOptions.filter((m) => m.id !== moduleId)

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-3 p-3 rounded-lg border border-border/50 bg-muted/20 ${
        isDragging ? 'opacity-40 ring-2 ring-primary/30' : ''
      } ${isFinal ? 'border-primary/20 bg-primary/5' : ''}`}
    >
      <button
        type="button"
        aria-label="Drag to move or reorder this quiz"
        title="Drag to move / reorder"
        {...attributes}
        {...listeners}
        className="flex h-7 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground/50 hover:bg-muted hover:text-muted-foreground active:cursor-grabbing"
        onClick={(e) => e.stopPropagation()}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      {isFinal ? (
        <GraduationCap className="h-5 w-5 text-primary shrink-0" />
      ) : (
        <HelpCircle className="h-4 w-4 text-amber-600 shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground">{quiz.title}</p>
        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
          <span>{quiz._count.questions} questions</span>
          <span>{quiz.timeLimit} min</span>
          <span>{quiz.passingScore}% to pass</span>
          {!isFinal && <span>{quiz.maxAttempts} attempt{quiz.maxAttempts > 1 ? 's' : ''}</span>}
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7" title="Move to another module" aria-label="Move quiz to another module">
              <ArrowRightLeft className="h-3.5 w-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Move “{quiz.title}”</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {others.map((m) => (
              <DropdownMenuItem key={m.id} onClick={() => onMoveTo(m.id)}>
                <HelpCircle className="h-3.5 w-3.5 mr-2 text-amber-600" />
                {isFinal ? 'Move to module: ' : ''}{m.title}
              </DropdownMenuItem>
            ))}
            {!isFinal && (
              <DropdownMenuItem onClick={() => onMoveTo('final-exam')}>
                <GraduationCap className="h-3.5 w-3.5 mr-2 text-primary" />
                Make the Final Exam
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onEdit} title="Edit quiz">
          <Edit className="h-3.5 w-3.5" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={onDelete} title="Delete quiz">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  )
}

/** Module header that lights up when a dragged quiz hovers over it — dropping moves the quiz into this module. */
function DroppableModuleHeader({
  moduleId,
  onToggle,
  children,
}: {
  moduleId: string
  onToggle: () => void
  children: React.ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `module-drop-${moduleId}`,
    data: { type: 'module-header', moduleId },
  })
  return (
    <div
      ref={setNodeRef}
      className={`flex items-center gap-3 p-4 cursor-pointer transition-colors ${
        isOver ? 'bg-amber-100/70 ring-2 ring-inset ring-amber-400/70' : 'hover:bg-muted/30'
      }`}
      onClick={onToggle}
    >
      {children}
    </div>
  )
}

/** Final Exam card body — dropping a module quiz here promotes it to the final exam. */
function FinalExamDropZone({ children }: { children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({
    id: 'final-exam-drop',
    data: { type: 'final-exam' },
  })
  return (
    <CardContent
      className={`p-4 rounded-b-xl transition-colors ${isOver ? 'bg-primary/10 ring-2 ring-inset ring-primary/50' : ''}`}
    >
      {children}
    </CardContent>
  )
}

function CourseManagementView({
  courseId,
  course,
  onBack,
  onRefresh,
}: {
  courseId: string
  course: InstructorCourse | undefined
  onRefresh: () => void
  onBack: () => void
}) {
  const { currentUser } = useAppStore()
  const [modules, setModules] = useState<ModuleData[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedModuleId, setExpandedModuleId] = useState<string | null>(null)
  // Quiz currently being dragged (for the floating DragOverlay pill)
  const [activeDragQuiz, setActiveDragQuiz] = useState<{ quiz: QuizData; moduleId: string } | null>(null)

  // Module dialog state
  const [showModuleDialog, setShowModuleDialog] = useState(false)
  const [editingModule, setEditingModule] = useState<ModuleData | null>(null)
  const [moduleTitle, setModuleTitle] = useState('')
  const [moduleDescription, setModuleDescription] = useState('')
  const [moduleSaving, setModuleSaving] = useState(false)

  // Lesson dialog state
  const [showLessonDialog, setShowLessonDialog] = useState(false)
  const [editingLesson, setEditingLesson] = useState<LessonData | null>(null)
  const [lessonModuleId, setLessonModuleId] = useState<string>('')
  const [lessonTitle, setLessonTitle] = useState('')
  const [lessonContent, setLessonContent] = useState('')
  const [lessonVideoUrl, setLessonVideoUrl] = useState('')
  const [lessonVideoFile, setLessonVideoFile] = useState<File | null>(null)
  // Percentage-wise preview size (60%–220%) for the video panel in this
  // dialog — so the instructor can enlarge/shrink the preview on ANY device
  // (phones/tablets included) even though the panel is fully responsive.
  const [lessonVideoZoom, setLessonVideoZoom] = useState(ZOOM_DEFAULT)
  const [lessonAudioUrl, setLessonAudioUrl] = useState('')
  const [lessonAudioFile, setLessonAudioFile] = useState<File | null>(null)
  const [lessonCodeSnippet, setLessonCodeSnippet] = useState('')
  const [lessonPdfUrl, setLessonPdfUrl] = useState('')
  const [lessonPdfFile, setLessonPdfFile] = useState<File | null>(null)
  const [lessonPresentationUrl, setLessonPresentationUrl] = useState('')
  const [lessonPresentationFile, setLessonPresentationFile] = useState<File | null>(null)
  const [lessonEmbedCode, setLessonEmbedCode] = useState('')
  const [lessonExternalUrl, setLessonExternalUrl] = useState('')
  const [lessonResourceUrl, setLessonResourceUrl] = useState('')
  const [lessonResourceFile, setLessonResourceFile] = useState<File | null>(null)
  const [lessonDuration, setLessonDuration] = useState('10 min')
  const [lessonSaving, setLessonSaving] = useState(false)

  // Quiz dialog state
  const [showQuizDialog, setShowQuizDialog] = useState(false)
  const [quizModuleId, setQuizModuleId] = useState<string>('')
  const [quizIsFinal, setQuizIsFinal] = useState(false)
  const [quizTitle, setQuizTitle] = useState('')
  const [quizDescription, setQuizDescription] = useState('')
  const [quizTimeLimit, setQuizTimeLimit] = useState(30)
  const [quizPassingScore, setQuizPassingScore] = useState(70)
  const [quizMaxAttempts, setQuizMaxAttempts] = useState(3)
  const [quizSaving, setQuizSaving] = useState(false)
  // Quiz questions (for the full Create Quiz dialog question editor)
  const [quizQuestions, setQuizQuestions] = useState<QuestionForm[]>([])

  // Edit-quiz dialog state (full editor for an existing quiz)
  const [showEditQuizDialog, setShowEditQuizDialog] = useState(false)
  const [editQuiz, setEditQuiz] = useState<{
    id: string
    title: string
    description: string
    type: string
    isFinalExam: boolean
    timeLimit: number
    passingScore: number
    maxAttempts: number
    questions: QuestionForm[]
    originalQuestionIds: string[]
  } | null>(null)
  const [editQuizSaving, setEditQuizSaving] = useState(false)

  // Assignment dialog state
  const [showAssignmentDialog, setShowAssignmentDialog] = useState(false)
  const [assignmentModuleId, setAssignmentModuleId] = useState<string>('')
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null)
  const [newAssignment, setNewAssignment] = useState<{
    title: string
    description: string
    type: 'written' | 'file' | 'online'
    maxScore: number
    dueDate: string
  }>({ title: '', description: '', type: 'written', maxScore: 100, dueDate: '' })
  const [assignmentSaving, setAssignmentSaving] = useState(false)

  const fetchModules = useCallback(async () => {
    try {
      const res = await fetch(`/api/modules?courseId=${courseId}`)
      if (res.ok) {
        const data = await res.json()
        setModules(data)
      }
    } catch (err) {
      console.error('Error fetching modules:', err)
    } finally {
      setLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    fetchModules()
  }, [fetchModules])

  const openCreateModuleDialog = () => {
    setEditingModule(null)
    setModuleTitle('')
    setModuleDescription('')
    setShowModuleDialog(true)
  }

  const openEditModuleDialog = (mod: ModuleData) => {
    setEditingModule(mod)
    setModuleTitle(mod.title)
    setModuleDescription(mod.description || '')
    setShowModuleDialog(true)
  }

  const handleSaveModule = async () => {
    if (!moduleTitle || !currentUser) return
    setModuleSaving(true)
    try {
      if (editingModule) {
        const res = await fetch('/api/modules', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update',
            moduleId: editingModule.id,
            title: moduleTitle,
            description: moduleDescription,
            userId: currentUser.id,
          }),
        })
        if (res.ok) fetchModules()
      } else {
        const res = await fetch('/api/modules', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create',
            courseId,
            title: moduleTitle,
            description: moduleDescription,
            userId: currentUser.id,
          }),
        })
        if (res.ok) fetchModules()
      }
      setShowModuleDialog(false)
    } catch (err) {
      console.error('Error saving module:', err)
    } finally {
      setModuleSaving(false)
    }
  }

  const handleDeleteModule = async (moduleId: string) => {
    if (!currentUser) return
    if (!confirm('Delete this module and all its lessons/quizzes? This cannot be undone.')) return
    try {
      const res = await fetch('/api/modules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', moduleId, userId: currentUser.id }),
      })
      if (res.ok) {
        fetchModules()
        if (expandedModuleId === moduleId) setExpandedModuleId(null)
      }
    } catch (err) {
      console.error('Error deleting module:', err)
    }
  }

  const resetLessonDialog = () => {
    setLessonTitle('')
    setLessonContent('')
    setLessonVideoUrl('')
    setLessonVideoFile(null)
    setLessonAudioUrl('')
    setLessonAudioFile(null)
    setLessonCodeSnippet('')
    setLessonPdfUrl('')
    setLessonPdfFile(null)
    setLessonPresentationUrl('')
    setLessonPresentationFile(null)
    setLessonEmbedCode('')
    setLessonExternalUrl('')
    setLessonResourceUrl('')
    setLessonResourceFile(null)
    setLessonDuration('10 min')
    setEditingLesson(null)
  }

  const openCreateLessonDialog = (moduleId: string) => {
    setLessonModuleId(moduleId)
    resetLessonDialog()
    setShowLessonDialog(true)
  }

  const openEditLessonDialog = (moduleId: string, lesson: LessonData) => {
    setLessonModuleId(moduleId)
    setEditingLesson(lesson)
    setLessonTitle(lesson.title)
    setLessonContent(lesson.content || '')
    setLessonVideoUrl(lesson.videoUrl || '')
    setLessonVideoFile(null)
    setLessonAudioUrl(lesson.audioUrl || '')
    setLessonAudioFile(null)
    setLessonCodeSnippet(lesson.codeSnippet || '')
    setLessonPdfUrl(lesson.pdfUrl || '')
    setLessonPdfFile(null)
    setLessonPresentationUrl(lesson.presentationUrl || '')
    setLessonPresentationFile(null)
    setLessonEmbedCode(lesson.embedCode || '')
    setLessonExternalUrl(lesson.externalUrl || '')
    setLessonResourceUrl(lesson.resourceUrl || '')
    setLessonResourceFile(null)
    setLessonDuration(lesson.duration || '10 min')
    setShowLessonDialog(true)
  }

  const handleSaveLesson = async () => {
    if (!currentUser) {
      toast.error('Please sign in again before saving this lesson')
      return
    }
    if (!lessonTitle.trim() || !lessonModuleId) {
      toast.error('A lesson title and module are required')
      return
    }
    setLessonSaving(true)
    try {
      let videoUrl = lessonVideoUrl
      let audioUrl = lessonAudioUrl
      let pdfUrl = lessonPdfUrl
      let presentationUrl = lessonPresentationUrl
      let resourceUrl = lessonResourceUrl

      if (lessonVideoFile) {
        const url = await uploadFile(lessonVideoFile, 'Video')
        if (!url) return
        videoUrl = url
      }
      if (lessonAudioFile) {
        const url = await uploadFile(lessonAudioFile, 'Audio')
        if (!url) return
        audioUrl = url
      }
      if (lessonPdfFile) {
        const url = await uploadFile(lessonPdfFile, 'PDF')
        if (!url) return
        pdfUrl = url
      }
      if (lessonPresentationFile) {
        const url = await uploadFile(lessonPresentationFile, 'Presentation')
        if (!url) return
        presentationUrl = url
      }
      if (lessonResourceFile) {
        const url = await uploadFile(lessonResourceFile, 'Resource')
        if (!url) return
        resourceUrl = url
      }

      const res = await fetch('/api/lessons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: editingLesson ? 'update' : 'create',
          ...(editingLesson ? { lessonId: editingLesson.id } : { moduleId: lessonModuleId }),
          title: lessonTitle,
          content: lessonContent,
          videoUrl,
          audioUrl,
          codeSnippet: lessonCodeSnippet,
          pdfUrl,
          presentationUrl,
          embedCode: lessonEmbedCode,
          externalUrl: lessonExternalUrl,
          resourceUrl,
          duration: lessonDuration,
          userId: currentUser.id,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || `Failed to save lesson (HTTP ${res.status})`)
      }
      fetchModules()
      setShowLessonDialog(false)
      resetLessonDialog()
      toast.success(editingLesson ? 'Lesson updated' : 'Lesson created')
    } catch (err) {
      console.error('Error saving lesson:', err)
      toast.error(err instanceof Error ? err.message : 'Failed to save lesson')
    } finally {
      setLessonSaving(false)
    }
  }

  const handleDeleteLesson = async (lessonId: string) => {
    if (!currentUser) return
    if (!confirm('Delete this lesson? This cannot be undone.')) return
    try {
      const res = await fetch('/api/lessons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', lessonId, userId: currentUser.id }),
      })
      if (res.ok) fetchModules()
    } catch (err) {
      console.error('Error deleting lesson:', err)
    }
  }

  const openCreateQuizDialog = (moduleId: string, isFinal: boolean) => {
    setQuizModuleId(moduleId)
    setQuizIsFinal(isFinal)
    setQuizTitle(isFinal ? 'Final Exam' : 'Module Quiz')
    setQuizDescription('')
    setQuizTimeLimit(isFinal ? 60 : 30)
    setQuizPassingScore(70)
    setQuizMaxAttempts(isFinal ? 1 : 3)
    setQuizQuestions([])
    setShowQuizDialog(true)
  }

  const handleCreateQuiz = async () => {
    if (!quizTitle || !quizModuleId || !currentUser) return
    setQuizSaving(true)
    try {
      // Build serialized questions (skip empty ones)
      const serializedQuestions = quizQuestions
        .filter((q) => q.text.trim() && (q.type === 'short_answer' ? q.correctAnswer[0]?.trim() : q.correctAnswer.length > 0))
        .map(questionFormToApiPayload)
      const res = await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          moduleId: quizModuleId,
          title: quizTitle,
          description: quizDescription,
          type: quizIsFinal ? 'final' : 'practice',
          isFinalExam: quizIsFinal,
          timeLimit: quizTimeLimit,
          passingScore: quizPassingScore,
          maxAttempts: quizMaxAttempts,
          questions: serializedQuestions,
        }),
      })
      if (res.ok) {
        fetchModules()
        setShowQuizDialog(false)
        setQuizQuestions([])
      }
    } catch (err) {
      console.error('Error creating quiz:', err)
    } finally {
      setQuizSaving(false)
    }
  }

  const handleDeleteQuiz = async (quizId: string) => {
    if (!confirm('Delete this quiz? This cannot be undone.')) return
    try {
      const res = await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete-quiz', quizId }),
      })
      if (res.ok) fetchModules()
    } catch (err) {
      console.error('Error deleting quiz:', err)
    }
  }

  // ── Quiz drag-and-drop (grab & move quizzes to where they belong) ────────
  const quizDndSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  // Send quiz order/moves to the API; on failure re-fetch so the UI matches the DB
  const persistQuizUpdates = async (
    updates: { quizId: string; order?: number; moduleId?: string; isFinalExam?: boolean; type?: string }[]
  ) => {
    try {
      const res = await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reorder-quizzes', updates }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        toast.error(data?.error || 'Could not save the quiz move — reverting.')
        fetchModules()
      }
    } catch {
      toast.error('Could not save the quiz move — reverting.')
      fetchModules()
    }
  }

  // Move a quiz into another module (appends at the end of that module's list)
  const moveQuizToModule = (quizId: string, targetModuleId: string) => {
    const sourceModule = modules.find((m) => m.quizzes.some((q) => q.id === quizId))
    const targetModule = modules.find((m) => m.id === targetModuleId)
    const quiz = sourceModule?.quizzes.find((q) => q.id === quizId)
    if (!sourceModule || !targetModule || !quiz) return

    // Append after the highest existing order in the target module (avoids order collisions)
    const newOrder =
      Math.max(-1, ...targetModule.quizzes.filter((q) => !q.isFinalExam && q.type !== 'final').map((q) => q.order)) + 1

    // Optimistic local move (also converts a final exam back to a module quiz)
    setModules((prev) =>
      prev.map((m) => {
        if (m.id === sourceModule.id) return { ...m, quizzes: m.quizzes.filter((q) => q.id !== quizId) }
        if (m.id === targetModuleId)
          return {
            ...m,
            quizzes: [
              ...m.quizzes.filter((q) => q.id !== quizId),
              { ...quiz, isFinalExam: false, type: 'practice', order: newOrder },
            ],
          }
        return m
      })
    )

    void persistQuizUpdates([{ quizId, moduleId: targetModuleId, order: newOrder, isFinalExam: false, type: 'practice' }])
    toast.success(`“${quiz.title}” moved to ${targetModule.title}`)
    fetchModules()
  }

  // Promote a module quiz to the course final exam
  const makeQuizFinalExam = (quizId: string) => {
    const sourceModule = modules.find((m) => m.quizzes.some((q) => q.id === quizId))
    const quiz = sourceModule?.quizzes.find((q) => q.id === quizId)
    if (!sourceModule || !quiz) return

    setModules((prev) =>
      prev.map((m) =>
        m.id === sourceModule.id ? { ...m, quizzes: m.quizzes.filter((q) => q.id !== quizId) } : m
      )
    )

    void persistQuizUpdates([{ quizId, isFinalExam: true, type: 'final' }])
    toast.success(`“${quiz.title}” is now the Final Exam`)
    fetchModules()
  }

  const handleQuizDragStart = (event: { active: { id: unknown; data?: { current?: unknown } } }) => {
    const data = event.active.data?.current as { type?: string; moduleId?: string; quiz?: QuizData } | undefined
    if (data?.type === 'quiz' && data.quiz && data.moduleId) {
      setActiveDragQuiz({ quiz: data.quiz, moduleId: data.moduleId })
    }
  }

  const handleQuizDragEnd = (event: DragEndEvent) => {
    setActiveDragQuiz(null)
    const { active, over } = event
    if (!over) return
    const activeData = active.data.current as { type?: string; moduleId?: string; quiz?: QuizData } | undefined
    if (activeData?.type !== 'quiz' || !activeData.quiz) return
    const overData = over.data.current as { type?: string; moduleId?: string } | undefined
    if (!overData) return

    const quizId = String(active.id)

    if (overData.type === 'quiz') {
      const targetModuleId = String(overData.moduleId || '')
      if (!targetModuleId) return
      if (targetModuleId === activeData.moduleId) {
        // Reorder within the same module's quiz list
        const mod = modules.find((m) => m.id === targetModuleId)
        if (!mod) return
        const list = mod.quizzes.filter((q) => !q.isFinalExam)
        const oldIdx = list.findIndex((q) => q.id === quizId)
        const newIdx = list.findIndex((q) => q.id === String(over.id))
        if (oldIdx === -1 || newIdx === -1 || oldIdx === newIdx) return
        const reordered = arrayMove(list, oldIdx, newIdx)
        setModules((prev) =>
          prev.map((m) =>
            m.id === targetModuleId
              ? { ...m, quizzes: [...reordered, ...m.quizzes.filter((q) => q.isFinalExam)] }
              : m
          )
        )
        void persistQuizUpdates(reordered.map((q, i) => ({ quizId: q.id, order: i })))
      } else {
        // Dropped on a quiz row of a different module → move it there
        moveQuizToModule(quizId, targetModuleId)
      }
    } else if (overData.type === 'module-header') {
      const targetModuleId = String(overData.moduleId || '')
      if (!targetModuleId || targetModuleId === activeData.moduleId) return
      moveQuizToModule(quizId, targetModuleId)
    } else if (overData.type === 'final-exam') {
      if (activeData.quiz.isFinalExam) return
      makeQuizFinalExam(quizId)
    }
  }

  // Open the Edit Quiz dialog by loading the quiz (with questions) from the API
  const openEditQuizDialog = async (quizId: string) => {
    try {
      const res = await fetch(`/api/quizzes?quizId=${quizId}&role=instructor`)
      if (!res.ok) return
      const quiz = await res.json()
      setEditQuiz({
        id: quiz.id,
        title: quiz.title,
        description: quiz.description || '',
        type: quiz.type,
        isFinalExam: quiz.isFinalExam,
        timeLimit: quiz.timeLimit,
        passingScore: quiz.passingScore,
        maxAttempts: quiz.maxAttempts,
        questions: (quiz.questions || []).map(dbQuestionToForm),
        originalQuestionIds: (quiz.questions || []).map((q: { id: string }) => q.id),
      })
      setShowEditQuizDialog(true)
    } catch (err) {
      console.error('Error loading quiz for edit:', err)
    }
  }

  // Save the edited quiz: update metadata, then update/add/delete questions as needed
  const handleEditQuizSave = async () => {
    if (!editQuiz || !editQuiz.title || !currentUser) return
    setEditQuizSaving(true)
    try {
      // 1. Update quiz metadata
      await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-quiz',
          quizId: editQuiz.id,
          title: editQuiz.title,
          description: editQuiz.description,
          type: editQuiz.isFinalExam ? 'final' : editQuiz.type,
          isFinalExam: editQuiz.isFinalExam,
          timeLimit: editQuiz.timeLimit,
          passingScore: editQuiz.passingScore,
          maxAttempts: editQuiz.maxAttempts,
        }),
      })

      // 2. Delete removed questions (present in original but not in current form)
      const currentIds = new Set(editQuiz.questions.filter((q) => q.id).map((q) => q.id))
      for (const origId of editQuiz.originalQuestionIds) {
        if (!currentIds.has(origId)) {
          await fetch('/api/quizzes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'delete-question', questionId: origId }),
          })
        }
      }

      // 3. For each question in the form: update if it has an id, add if it doesn't
      for (const q of editQuiz.questions) {
        if (!q.text.trim()) continue
        // For choice-type questions, require at least one correct answer
        if (q.type !== 'short_answer' && q.correctAnswer.length === 0) continue
        const payload = questionFormToApiPayload(q)
        if (q.id) {
          await fetch('/api/quizzes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'update-question',
              questionId: q.id,
              ...payload,
            }),
          })
        } else {
          await fetch('/api/quizzes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'add-question',
              quizId: editQuiz.id,
              ...payload,
            }),
          })
        }
      }

      // 3b. Persist the drag-and-drop question order — the questions' display
      // order in the dialog becomes their saved `order` for students.
      const orderedQuestionIds = editQuiz.questions
        .filter((q) => q.id && q.text.trim())
        .map((q) => q.id as string)
      if (orderedQuestionIds.length > 0) {
        await fetch('/api/quizzes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'reorder-questions',
            quizId: editQuiz.id,
            questionIds: orderedQuestionIds,
          }),
        })
      }

      setShowEditQuizDialog(false)
      setEditQuiz(null)
      fetchModules()
    } catch (err) {
      console.error('Error updating quiz:', err)
    } finally {
      setEditQuizSaving(false)
    }
  }

  // ── Assignment handlers ────────────────────────────────────────────────
  const openCreateAssignmentDialog = (moduleId: string) => {
    setAssignmentModuleId(moduleId)
    setEditingAssignmentId(null)
    setNewAssignment({ title: '', description: '', type: 'written', maxScore: 100, dueDate: '' })
    setShowAssignmentDialog(true)
  }

  const openEditAssignmentDialog = (moduleId: string, assignment: AssignmentInfo) => {
    setAssignmentModuleId(moduleId)
    setEditingAssignmentId(assignment.id)
    setNewAssignment({
      title: assignment.title,
      description: assignment.description || '',
      type: (assignment.type as 'written' | 'file' | 'online') || 'written',
      maxScore: assignment.maxScore ?? 100,
      dueDate: assignment.dueDate ? assignment.dueDate.slice(0, 10) : '',
    })
    setShowAssignmentDialog(true)
  }

  const handleSaveAssignment = async () => {
    if (!newAssignment.title || !assignmentModuleId || !currentUser) return
    setAssignmentSaving(true)
    try {
      const isEdit = !!editingAssignmentId
      const res = await fetch('/api/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: isEdit ? 'update' : 'create',
          ...(isEdit ? { assignmentId: editingAssignmentId } : { moduleId: assignmentModuleId }),
          title: newAssignment.title,
          description: newAssignment.description,
          type: newAssignment.type,
          maxScore: Number(newAssignment.maxScore) || 100,
          dueDate: newAssignment.dueDate || null,
        }),
      })
      if (res.ok) {
        setShowAssignmentDialog(false)
        setEditingAssignmentId(null)
        fetchModules()
      }
    } catch (err) {
      console.error('Error saving assignment:', err)
    } finally {
      setAssignmentSaving(false)
    }
  }

  const handleDeleteAssignment = async (assignmentId: string) => {
    if (!confirm('Delete this assignment? This cannot be undone.')) return
    try {
      const res = await fetch('/api/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', assignmentId }),
      })
      if (res.ok) fetchModules()
    } catch (err) {
      console.error('Error deleting assignment:', err)
    }
  }

  const getAssignmentTypeBadge = (type: string) => {
    switch (type) {
      case 'file':
        return <Badge className="bg-violet-100 text-violet-800 text-[10px]">File Upload</Badge>
      case 'online':
        return <Badge className="bg-sky-100 text-sky-800 text-[10px]">Online Text</Badge>
      default:
        return <Badge className="bg-amber-100 text-amber-800 text-[10px]">Written / Essay</Badge>
    }
  }

  const getLessonContentIcons = (lesson: LessonData) => {
    const icons: ReactElement[] = []
    if (lesson.content) icons.push(<BookOpen key="notes" className="h-4 w-4 text-amber-600" />)
    if (lesson.videoUrl) icons.push(<Video key="video" className="h-4 w-4 text-primary" />)
    if (lesson.audioUrl) icons.push(<Headphones key="audio" className="h-4 w-4 text-emerald-600" />)
    if (lesson.pdfUrl) icons.push(<FileText key="pdf" className="h-4 w-4 text-red-500" />)
    if (lesson.codeSnippet) icons.push(<Code key="code" className="h-4 w-4 text-violet-600" />)
    if (lesson.presentationUrl) icons.push(<Newspaper key="presentation" className="h-4 w-4 text-orange-500" />)
    if (lesson.embedCode) icons.push(<Globe key="embed" className="h-4 w-4 text-sky-600" />)
    if (lesson.externalUrl) icons.push(<ExternalLink key="external" className="h-4 w-4 text-teal-600" />)
    if (lesson.resourceUrl) icons.push(<FileUp key="resource" className="h-4 w-4 text-indigo-500" />)
    if (icons.length === 0) icons.push(<FileText key="default" className="h-4 w-4 text-muted-foreground" />)
    return icons
  }

  // Find final exams across all modules — `isFinalExam` OR legacy `type === 'final'`
  const isFinalQuiz = (q: QuizData) => q.isFinalExam || q.type === 'final'
  const finalExams = modules.flatMap((mod) =>
    mod.quizzes.filter(isFinalQuiz)
  )

  if (!course) {
    return (
      <div className="space-y-6">
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Courses
        </Button>
        <Card className="border-border/50">
          <CardContent className="p-12 text-center">
            <p className="text-muted-foreground">Course not found.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Course Header */}
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <Button variant="outline" size="sm" onClick={onBack} className="shrink-0 self-start">
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Courses
        </Button>
        <div className="flex items-start gap-4 flex-1">
          {normalizeImageUrl(course.image) ? (
            <div className="h-16 w-16 rounded-xl overflow-hidden shrink-0">
              <CourseImage
                src={course.image}
                alt={course.title}
                className="w-full h-full"
                imgClassName="w-full h-full object-cover"
                showPlaceholder={false}
              />
            </div>
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-gradient-to-br from-amber-50 to-emerald-50 text-primary shrink-0">
              <BookOpen className="h-8 w-8" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold text-foreground">{course.title}</h1>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              {course.featured && (
                <Badge className="bg-amber-600 text-white text-xs gap-0.5">
                  <Star className="h-3 w-3 fill-current" />
                  Featured
                </Badge>
              )}
              <Badge className="bg-amber-100 text-amber-800 text-xs">{course.category}</Badge>
              <Badge variant="outline" className="text-xs">{course.level}</Badge>
              <span className="text-xs text-muted-foreground">{course.duration}</span>
            </div>
          </div>
        </div>
        <Button size="sm" onClick={openCreateModuleDialog} className="bg-primary hover:bg-primary/90 shrink-0">
          <Plus className="h-4 w-4 mr-1.5" /> Add Module
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : modules.length === 0 ? (
        <Card className="border-border/50">
          <CardContent className="p-12 text-center">
            <FolderOpen className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">No Modules Yet</h3>
            <p className="text-muted-foreground mb-4">Add modules to organize your course content.</p>
            <Button onClick={openCreateModuleDialog} className="bg-primary hover:bg-primary/90">
              <Plus className="h-4 w-4 mr-1.5" /> Add First Module
            </Button>
          </CardContent>
        </Card>
      ) : (
        <DndContext
          sensors={quizDndSensors}
          collisionDetection={closestCenter}
          onDragStart={handleQuizDragStart}
          onDragEnd={handleQuizDragEnd}
          onDragCancel={() => setActiveDragQuiz(null)}
        >
        <div className="space-y-4">
          {modules.map((mod, idx) => (
            <Card key={mod.id} className="border-border/50">
              <CardContent className="p-0">
                {/* Module Header — also a drop target: drop a dragged quiz here
                    to move it into this module */}
                <DroppableModuleHeader
                  moduleId={mod.id}
                  onToggle={() => setExpandedModuleId(expandedModuleId === mod.id ? null : mod.id)}
                >
                  <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform ${expandedModuleId === mod.id ? '' : '-rotate-90'}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">Module {idx + 1}</span>
                      <h3 className="font-semibold text-foreground truncate">{mod.title}</h3>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><FileText className="h-3 w-3" /> {mod.lessons.length} lessons</span>
                      <span className="flex items-center gap-1"><HelpCircle className="h-3 w-3" /> {mod.quizzes.filter((q) => !q.isFinalExam && q.type !== 'final').length} quizzes</span>
                      <span className="flex items-center gap-1"><ClipboardCheck className="h-3 w-3" /> {(mod.assignments?.length || 0)} assignments</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditModuleDialog(mod)}>
                      <Edit className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleDeleteModule(mod.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </DroppableModuleHeader>

                {/* Module Content (Expanded) */}
                {expandedModuleId === mod.id && (
                  <div className="border-t border-border/50 p-4 space-y-4">
                    {/* Lessons */}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <BookOpen className="h-4 w-4 text-primary" /> Lessons
                        </h4>
                        <Button variant="outline" size="sm" onClick={() => openCreateLessonDialog(mod.id)}>
                          <Plus className="h-3.5 w-3.5 mr-1" /> Add Lesson
                        </Button>
                      </div>
                      {mod.lessons.length === 0 ? (
                        <p className="text-sm text-muted-foreground py-3 text-center">No lessons yet. Add your first lesson.</p>
                      ) : (
                        <div className="space-y-2">
                          {mod.lessons.map((lesson, lIdx) => (
                            <div key={lesson.id} className="flex items-center gap-3 p-3 rounded-lg border border-border/50 bg-muted/20">
                              <span className="text-xs text-muted-foreground font-medium w-6 text-center">{lIdx + 1}</span>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{lesson.title}</p>
                                <div className="flex items-center gap-2 mt-1">
                                  <div className="flex items-center gap-1">{getLessonContentIcons(lesson)}</div>
                                  <span className="text-[10px] text-muted-foreground">{lesson.duration}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1">
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditLessonDialog(mod.id, lesson)}>
                                  <Edit className="h-3.5 w-3.5" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleDeleteLesson(lesson.id)}>
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Module Quizzes */}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <HelpCircle className="h-4 w-4 text-amber-600" /> Module Quizzes
                        </h4>
                        <Button variant="outline" size="sm" onClick={() => openCreateQuizDialog(mod.id, false)}>
                          <Plus className="h-3.5 w-3.5 mr-1" /> Add Module Quiz
                        </Button>
                      </div>
                      {mod.quizzes.filter((q) => !q.isFinalExam && q.type !== 'final').length === 0 ? (
                        <p className="text-sm text-muted-foreground py-2">No practice quizzes for this module.</p>
                      ) : (
                        <div>
                          <p className="text-[11px] text-muted-foreground mb-2">
                            Drag ⋮⋮ to reorder, or drag a quiz onto another module header (or the Final Exam card) to move it where it belongs.
                          </p>
                          <SortableContext
                            items={mod.quizzes.filter((q) => !q.isFinalExam && q.type !== 'final').map((q) => q.id)}
                            strategy={verticalListSortingStrategy}
                          >
                            <div className="space-y-2">
                              {mod.quizzes.filter((q) => !q.isFinalExam && q.type !== 'final').map((quiz) => (
                                <SortableQuizRow
                                  key={quiz.id}
                                  quiz={quiz}
                                  moduleId={mod.id}
                                  moduleOptions={modules.map((m) => ({ id: m.id, title: m.title }))}
                                  onEdit={() => openEditQuizDialog(quiz.id)}
                                  onDelete={() => handleDeleteQuiz(quiz.id)}
                                  onMoveTo={(target) => {
                                    if (target === 'final-exam') makeQuizFinalExam(quiz.id)
                                    else moveQuizToModule(quiz.id, target)
                                  }}
                                />
                              ))}
                            </div>
                          </SortableContext>
                        </div>
                      )}
                    </div>

                    {/* Assignments (under Module Quizzes — instructor can give a lesson a practice quiz OR an assignment) */}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <ClipboardCheck className="h-4 w-4 text-emerald-600" /> Assignments
                        </h4>
                        <Button variant="outline" size="sm" onClick={() => openCreateAssignmentDialog(mod.id)}>
                          <Plus className="h-3.5 w-3.5 mr-1" /> Add Assignment
                        </Button>
                      </div>
                      {(!mod.assignments || mod.assignments.length === 0) ? (
                        <p className="text-sm text-muted-foreground py-2">No assignments for this module.</p>
                      ) : (
                        <div className="space-y-2">
                          {mod.assignments.map((assignment) => (
                            <div key={assignment.id} className="flex items-center gap-3 p-3 rounded-lg border border-border/50 bg-muted/20">
                              <ClipboardCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-sm font-medium text-foreground">{assignment.title}</p>
                                  {getAssignmentTypeBadge(assignment.type)}
                                </div>
                                <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                                  <span>Max: {assignment.maxScore} pts</span>
                                  {assignment.dueDate && <span>Due: {formatDate(assignment.dueDate)}</span>}
                                  {assignment._count?.submissions !== undefined && (
                                    <span>{assignment._count.submissions} submission{assignment._count.submissions === 1 ? '' : 's'}</span>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditAssignmentDialog(mod.id, assignment)} title="Edit assignment">
                                  <Edit className="h-3.5 w-3.5" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleDeleteAssignment(assignment.id)} title="Delete assignment">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}

          {/* Final Exam Section — drop a module quiz here to promote it */}
          <Card className="border-border/50">
            <FinalExamDropZone>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-primary" /> Final Exam
                </h3>
                {modules.length > 0 && (
                  <Button variant="outline" size="sm" onClick={() => openCreateQuizDialog(modules[modules.length - 1].id, true)}>
                    <Plus className="h-3.5 w-3.5 mr-1" /> Create Final Exam
                  </Button>
                )}
              </div>
              {finalExams.length === 0 ? (
                <p className="text-sm text-muted-foreground py-2 text-center">
                  No final exam created for this course yet. Drop a quiz here to make it the Final Exam.
                </p>
              ) : (
                <SortableContext items={finalExams.map((q) => q.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-2">
                    {finalExams.map((quiz) => (
                      <SortableQuizRow
                        key={quiz.id}
                        quiz={quiz}
                        moduleId={modules.find((m) => m.quizzes.some((q) => q.id === quiz.id))?.id || ''}
                        moduleOptions={modules.map((m) => ({ id: m.id, title: m.title }))}
                        onEdit={() => openEditQuizDialog(quiz.id)}
                        onDelete={() => handleDeleteQuiz(quiz.id)}
                        onMoveTo={(target) => {
                          if (target !== 'final-exam') moveQuizToModule(quiz.id, target)
                        }}
                      />
                    ))}
                  </div>
                </SortableContext>
              )}
            </FinalExamDropZone>
          </Card>
        </div>

        {/* Floating pill that follows the cursor while a quiz is dragged */}
        <DragOverlay dropAnimation={{ duration: 220, easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)' }}>
          {activeDragQuiz ? (
            <div className="flex max-w-[520px] rotate-1 scale-[1.03] items-center gap-2 rounded-lg border border-amber-400/60 bg-card px-4 py-3 shadow-2xl">
              <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" />
              <HelpCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span className="truncate text-sm font-medium">
                {activeDragQuiz.quiz.title}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {activeDragQuiz.quiz._count.questions} questions
              </span>
            </div>
          ) : null}
        </DragOverlay>
        </DndContext>
      )}

      {/* Create/Edit Module Dialog */}
      <Dialog open={showModuleDialog} onOpenChange={setShowModuleDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{editingModule ? 'Edit Module' : 'Create Module'}</DialogTitle>
            <DialogDescription>
              {editingModule ? 'Update the module details.' : 'Add a new module to organize your course content.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="module-title">Title *</Label>
              <Input
                id="module-title"
                value={moduleTitle}
                onChange={(e) => setModuleTitle(e.target.value)}
                placeholder="e.g. Introduction to Leadership"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="module-desc">Description</Label>
              <RichTextEditor
                value={moduleDescription}
                onChange={(md) => setModuleDescription(md)}
                placeholder="Describe this module… format with the toolbar (bold, italic, lists…)."
                minHeight={110}
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button className="bg-primary hover:bg-primary/90" onClick={handleSaveModule} disabled={!moduleTitle || moduleSaving}>
              {moduleSaving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Plus className="h-4 w-4 mr-1.5" />}
              {editingModule ? 'Save Changes' : 'Create Module'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create/Edit Lesson Dialog */}
      <Dialog open={showLessonDialog} onOpenChange={setShowLessonDialog}>
        <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingLesson ? 'Edit Lesson' : 'Create Lesson'}</DialogTitle>
            <DialogDescription>
              {editingLesson ? 'Update the lesson content and settings.' : 'Add a new lesson with any combination of content types.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-5 py-4">
            {/* Title & Duration */}
            <div className="grid grid-cols-[1fr_auto] gap-4">
              <div className="grid gap-2">
                <Label htmlFor="lesson-title">Title *</Label>
                <Input
                  id="lesson-title"
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  placeholder="e.g. Understanding Grace"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="lesson-duration">Duration</Label>
                <Input
                  id="lesson-duration"
                  value={lessonDuration}
                  onChange={(e) => setLessonDuration(e.target.value)}
                  placeholder="10 min"
                  className="w-24"
                />
              </div>
            </div>

            {/* Notes / Text Content */}
            <div className="grid gap-2">
              <Label className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-amber-600" /> Notes / Text Content
              </Label>
              <Textarea
                value={lessonContent}
                onChange={(e) => setLessonContent(e.target.value)}
                placeholder="Main lesson notes and text content..."
                rows={5}
              />
            </div>

            {/* Video */}
            <div className="grid gap-2">
              <Label className="flex items-center gap-2">
                <Video className="h-4 w-4 text-primary" /> Video
              </Label>
              <div className="space-y-2">
                {lessonVideoFile ? (
                  <div className="relative rounded-lg overflow-hidden border border-border/50 bg-stone-900">
                    {/* Responsive 16:9 panel (fluid on every device — never a
                        fixed height) + percentage-wise size control so the
                        instructor can enlarge/shrink the preview on phones,
                        tablets, and desktops alike. */}
                    <ZoomableMedia zoom={lessonVideoZoom} innerClassName="aspect-video">
                      <video
                        src={URL.createObjectURL(lessonVideoFile)}
                        className="absolute inset-0 w-full h-full object-contain bg-black"
                        controls
                      />
                    </ZoomableMedia>
                    <button
                      type="button"
                      onClick={() => setLessonVideoFile(null)}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-black/50 text-white hover:bg-destructive z-20"
                      aria-label="Remove video file"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                    <div className="px-2 py-2">
                      <MediaSizeControl
                        tone="dark"
                        zoom={lessonVideoZoom}
                        onChange={setLessonVideoZoom}
                        label="Video size"
                      />
                    </div>
                  </div>
                ) : lessonVideoUrl ? (
                  <div className="relative">
                    {/* Fully responsive (fluid aspect-video, no fixed height)
                        with the built-in percentage-wise size control. */}
                    <InlineVideoPlayer
                      url={lessonVideoUrl}
                      showSourceBadge
                    />
                    <button
                      type="button"
                      onClick={() => setLessonVideoUrl('')}
                      className="absolute top-2 right-10 z-30 p-1 rounded-full bg-black/50 text-white hover:bg-destructive"
                      aria-label="Remove video"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center w-full h-24 border-2 border-dashed border-border/50 rounded-lg cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-colors">
                    <Video className="h-6 w-6 text-muted-foreground mb-1" />
                    <span className="text-xs text-muted-foreground">Upload video</span>
                    <span className="text-[10px] text-muted-foreground">MP4, WebM, MOV — max 200MB</span>
                    <input
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) setLessonVideoFile(f)
                      }}
                    />
                  </label>
                )}
                <Input
                  placeholder="Or paste video URL..."
                  value={lessonVideoFile ? '' : lessonVideoUrl}
                  onChange={(e) => { setLessonVideoFile(null); setLessonVideoUrl(e.target.value) }}
                  disabled={!!lessonVideoFile}
                />
              </div>
            </div>

            {/* Audio */}
            <div className="grid gap-2">
              <Label className="flex items-center gap-2">
                <Headphones className="h-4 w-4 text-emerald-600" /> Audio
              </Label>
              <div className="space-y-2">
                {lessonAudioFile ? (
                  <div className="relative rounded-lg overflow-hidden border border-border/50 bg-black">
                    <audio
                      src={URL.createObjectURL(lessonAudioFile)}
                      className="w-full"
                      controls
                    />
                    <button
                      type="button"
                      onClick={() => setLessonAudioFile(null)}
                      className="absolute top-2 right-2 p-1 rounded-full bg-black/50 text-white hover:bg-destructive"
                      aria-label="Remove audio"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : lessonAudioUrl ? (
                  <div className="relative">
                    {/*
                      Live preview — renders the EXACT same InlineAudioPlayer
                      the student portal uses. This lets the instructor verify
                      the pasted link plays BEFORE saving the lesson. If a
                      YouTube link is unembeddable (YouTube shows "Unable to
                      load video. Try again. Learn More"), the instructor sees
                      it here immediately and can paste a different link or
                      upload a file instead — instead of discovering the
                      broken link only after students open the lesson.
                    */}
                    <InlineAudioPlayer
                      url={lessonAudioUrl}
                      title={lessonTitle || 'Audio preview'}
                    />
                    <button
                      type="button"
                      onClick={() => setLessonAudioUrl('')}
                      className="absolute top-2 right-10 z-30 p-1 rounded-full bg-black/50 text-white hover:bg-destructive"
                      aria-label="Remove audio"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center w-full h-24 border-2 border-dashed border-border/50 rounded-lg cursor-pointer hover:border-emerald-500/50 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 transition-colors">
                    <Headphones className="h-6 w-6 text-muted-foreground mb-1" />
                    <span className="text-xs text-muted-foreground">Upload audio</span>
                    <span className="text-[10px] text-muted-foreground">MP3, WAV, OGG, M4A — max 200MB</span>
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) setLessonAudioFile(f)
                      }}
                    />
                  </label>
                )}
                <Input
                  placeholder="Or paste audio URL (MP3, SoundCloud, Spotify, YouTube)..."
                  value={lessonAudioFile ? '' : lessonAudioUrl}
                  onChange={(e) => { setLessonAudioFile(null); setLessonAudioUrl(e.target.value) }}
                  disabled={!!lessonAudioFile}
                />
              </div>
            </div>

            {/* Code Snippet */}
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="flex items-center gap-2">
                  <Code className="h-4 w-4 text-violet-600" /> Code Snippet / Webbook HTML
                </Label>
                <span
                  className="inline-flex items-center gap-1 text-[9px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-1.5 py-0.5"
                  title="The textarea and preview below auto-resize to fit the pasted content — no fixed height, no fixed width"
                >
                  <span className="w-1 h-1 rounded-full bg-emerald-500" />
                  Auto-resize
                </span>
              </div>
              <AutoGrowTextarea
                value={lessonCodeSnippet}
                onChange={(e) => setLessonCodeSnippet(e.target.value)}
                placeholder="Paste webbook HTML, embed code, flashcards, or any HTML/JS here. The box grows to fit your content, and a live preview appears below..."
                minHeight={120}
                maxHeight={500}
                className="font-mono text-sm w-full rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <p className="text-[10px] text-muted-foreground">
                Paste a full webbook (HTML), flashcard embed (Quizlet/Chegg), H5P, or any HTML/JS. The textarea and the live preview below both auto-resize to fit the pasted content — no fixed sizes.
              </p>
              {/* Live preview — renders the pasted code in a sandboxed, auto-resizing iframe */}
              <EmbedPreview code={lessonCodeSnippet} label="Webbook / Code Preview" />
            </div>

            {/* PDF */}
            <div className="grid gap-2">
              <Label className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-red-500" /> PDF Document
              </Label>
              <div className="space-y-2">
                {lessonPdfFile ? (
                  <div className="flex items-center gap-2 p-2 rounded-lg border border-border/50 bg-muted/30">
                    <FileUp className="h-5 w-5 text-red-500" />
                    <span className="text-sm text-foreground flex-1 truncate">{lessonPdfFile.name}</span>
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setLessonPdfFile(null)}>
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-border/50 rounded-lg cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-colors">
                      <FileUp className="h-4 w-4 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">Upload PDF</span>
                      <input
                        type="file"
                        accept="application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          if (f) setLessonPdfFile(f)
                        }}
                      />
                    </label>
                    <span className="text-xs text-muted-foreground">or</span>
                    <Input
                      placeholder="Paste PDF URL..."
                      value={lessonPdfUrl}
                      onChange={(e) => { setLessonPdfFile(null); setLessonPdfUrl(e.target.value) }}
                      className="flex-1"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* ─── Additional Content Types ─── */}
            <Separator className="my-1" />
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Additional Content Types</p>

            {/* Presentation / Slides */}
            <div className="grid gap-2">
              <Label className="flex items-center gap-2">
                <Newspaper className="h-4 w-4 text-orange-500" /> Presentation / Slides
              </Label>
              <div className="space-y-2">
                {lessonPresentationFile ? (
                  <div className="flex items-center gap-2 p-2 rounded-lg border border-border/50 bg-muted/30">
                    <Newspaper className="h-5 w-5 text-orange-500" />
                    <span className="text-sm text-foreground flex-1 truncate">{lessonPresentationFile.name}</span>
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setLessonPresentationFile(null)}>
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-border/50 rounded-lg cursor-pointer hover:border-orange-400/50 hover:bg-orange-50 dark:hover:bg-orange-950/20 transition-colors">
                      <Newspaper className="h-4 w-4 text-orange-400" />
                      <span className="text-xs text-muted-foreground">Upload PPT</span>
                      <input
                        type="file"
                        accept=".ppt,.pptx,.odp,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.oasis.opendocument.presentation"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          if (f) setLessonPresentationFile(f)
                        }}
                      />
                    </label>
                    <span className="text-xs text-muted-foreground">or</span>
                    <Input
                      placeholder="Paste Google Slides / SlideShare / PPT URL..."
                      value={lessonPresentationFile ? '' : lessonPresentationUrl}
                      onChange={(e) => { setLessonPresentationFile(null); setLessonPresentationUrl(e.target.value) }}
                      className="flex-1"
                      disabled={!!lessonPresentationFile}
                    />
                  </div>
                )}
                <p className="text-[10px] text-muted-foreground">Supports PPT, PPTX, ODP files or Google Slides / SlideShare links</p>
              </div>
            </div>

            {/* Embedded Content */}
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-sky-600" /> Embedded Content
                </Label>
                <span
                  className="inline-flex items-center gap-1 text-[9px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-1.5 py-0.5"
                  title="The textarea and preview below auto-resize to fit the pasted content — no fixed height, no fixed width"
                >
                  <span className="w-1 h-1 rounded-full bg-emerald-500" />
                  Auto-resize
                </span>
              </div>
              <AutoGrowTextarea
                value={lessonEmbedCode}
                onChange={(e) => setLessonEmbedCode(e.target.value)}
                placeholder='Paste iframe or embed code here... e.g. <iframe src="https://..." width="100%" height="400"></iframe>. The box grows to fit your content, and a live preview appears below...'
                minHeight={100}
                maxHeight={400}
                className="font-mono text-sm w-full rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <p className="text-[10px] text-muted-foreground">Embed YouTube, Vimeo, Google Docs, Maps, or any iframe content directly into the lesson. The textarea and preview both auto-resize to fit the pasted content.</p>
              {/* Live preview — renders the pasted embed code in a sandboxed, auto-resizing iframe */}
              <EmbedPreview code={lessonEmbedCode} label="Embedded Content Preview" />
            </div>

            {/* External Link / Reference */}
            <div className="grid gap-2">
              <Label className="flex items-center gap-2">
                <ExternalLink className="h-4 w-4 text-teal-600" /> External Link / Reference
              </Label>
              <Input
                placeholder="https://example.com/resource"
                value={lessonExternalUrl}
                onChange={(e) => setLessonExternalUrl(e.target.value)}
              />
              <p className="text-[10px] text-muted-foreground">Link to an external website, article, or reference material</p>
            </div>

            {/* Downloadable Resources */}
            <div className="grid gap-2">
              <Label className="flex items-center gap-2">
                <FileUp className="h-4 w-4 text-indigo-500" /> Downloadable Resources
              </Label>
              <div className="space-y-2">
                {lessonResourceFile ? (
                  <div className="flex items-center gap-2 p-2 rounded-lg border border-border/50 bg-muted/30">
                    <FileUp className="h-5 w-5 text-indigo-500" />
                    <span className="text-sm text-foreground flex-1 truncate">{lessonResourceFile.name}</span>
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setLessonResourceFile(null)}>
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-border/50 rounded-lg cursor-pointer hover:border-indigo-400/50 hover:bg-indigo-50 dark:hover:bg-indigo-950/20 transition-colors">
                      <FileUp className="h-4 w-4 text-indigo-400" />
                      <span className="text-xs text-muted-foreground">Upload File</span>
                      <input
                        type="file"
                        accept=".zip,.rar,.7z,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.pdf,application/zip,application/x-zip-compressed,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          if (f) setLessonResourceFile(f)
                        }}
                      />
                    </label>
                    <span className="text-xs text-muted-foreground">or</span>
                    <Input
                      placeholder="Paste resource URL..."
                      value={lessonResourceFile ? '' : lessonResourceUrl}
                      onChange={(e) => { setLessonResourceFile(null); setLessonResourceUrl(e.target.value) }}
                      className="flex-1"
                      disabled={!!lessonResourceFile}
                    />
                  </div>
                )}
                <p className="text-[10px] text-muted-foreground">Templates, workbooks, spreadsheets, ZIP packages — any supplementary file students can download</p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button className="bg-primary hover:bg-primary/90" onClick={handleSaveLesson} disabled={!lessonTitle || lessonSaving}>
              {lessonSaving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Plus className="h-4 w-4 mr-1.5" />}
              {editingLesson ? 'Save Changes' : 'Create Lesson'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Quiz Dialog (full editor — used by both "Add Module Quiz" and "Create Final Exam") */}
      <Dialog open={showQuizDialog} onOpenChange={setShowQuizDialog}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{quizIsFinal ? 'Create Final Exam' : 'Create Module Quiz'}</DialogTitle>
            <DialogDescription>
              {quizIsFinal
                ? 'Set up the final exam for this course, including questions.'
                : 'Add a practice quiz for this module, including questions.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="quiz-title">Title *</Label>
              <Input
                id="quiz-title"
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                placeholder="e.g. Module 1 Quiz"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="quiz-desc">Description</Label>
              <RichTextEditor
                value={quizDescription}
                onChange={(md) => setQuizDescription(md)}
                placeholder="Instructions for students… format with the toolbar (bold, italic, lists…)."
                minHeight={100}
              />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="quiz-time">Time (min)</Label>
                <Input
                  id="quiz-time"
                  type="number"
                  value={quizTimeLimit}
                  onChange={(e) => setQuizTimeLimit(parseInt(e.target.value) || 30)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="quiz-pass">Pass %</Label>
                <Input
                  id="quiz-pass"
                  type="number"
                  value={quizPassingScore}
                  onChange={(e) => setQuizPassingScore(parseInt(e.target.value) || 70)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="quiz-attempts">Attempts</Label>
                <Input
                  id="quiz-attempts"
                  type="number"
                  value={quizMaxAttempts}
                  onChange={(e) => setQuizMaxAttempts(parseInt(e.target.value) || 3)}
                />
              </div>
            </div>

            <Separator />
            <div className="flex items-center justify-between">
              <Label className="text-base font-semibold">Questions ({quizQuestions.length})</Label>
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => setQuizQuestions([...quizQuestions, makeEmptyQuestion('multiple_choice')])}
              >
                <Plus className="h-3 w-3 mr-1" /> Add Question
              </Button>
            </div>
            {quizQuestions.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-3">
                No questions yet. Add at least one question, or save now and add questions later.
              </p>
            ) : (
              <div>
                <p className="text-[11px] text-muted-foreground mb-2">
                  Tip: grab the ⋮⋮ handle to drag questions into a different order.
                </p>
                <QuestionsDnDList
                  questions={quizQuestions}
                  onReorder={setQuizQuestions}
                  onUpdate={(idx, next) =>
                    setQuizQuestions(quizQuestions.map((qq, i) => (i === idx ? next : qq)))
                  }
                  onRemove={(idx) => setQuizQuestions(quizQuestions.filter((_, i) => i !== idx))}
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button className="bg-primary hover:bg-primary/90" onClick={handleCreateQuiz} disabled={!quizTitle || quizSaving}>
              {quizSaving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Plus className="h-4 w-4 mr-1.5" />}
              Create {quizIsFinal ? 'Final Exam' : 'Quiz'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Quiz Dialog (full editor for existing quizzes) */}
      <Dialog open={showEditQuizDialog} onOpenChange={(open) => { setShowEditQuizDialog(open); if (!open) setEditQuiz(null) }}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Quiz / Exam</DialogTitle>
            <DialogDescription>
              Update the quiz settings and manage questions. Existing questions are updated in place; new ones are added; removed ones are deleted.
            </DialogDescription>
          </DialogHeader>
          {editQuiz && (
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label>Title *</Label>
                <Input
                  value={editQuiz.title}
                  onChange={(e) => setEditQuiz({ ...editQuiz, title: e.target.value })}
                  placeholder="e.g. Module 1 Quiz"
                />
              </div>
              <div className="grid gap-2">
                <Label>Description</Label>
                <RichTextEditor
                  value={editQuiz.description}
                  onChange={(md) => setEditQuiz({ ...editQuiz, description: md })}
                  placeholder="Instructions for students… format with the toolbar."
                  minHeight={100}
                />
              </div>
              <div className="flex items-center gap-3 rounded-lg border border-border/50 p-3">
                <Switch
                  checked={editQuiz.isFinalExam}
                  onCheckedChange={(checked) =>
                    setEditQuiz({
                      ...editQuiz,
                      isFinalExam: checked,
                      type: checked ? 'final' : 'practice',
                    })
                  }
                />
                <Label className="cursor-pointer">Mark as Final Exam</Label>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="grid gap-2">
                  <Label>Time (min)</Label>
                  <Input
                    type="number"
                    value={editQuiz.timeLimit}
                    onChange={(e) => setEditQuiz({ ...editQuiz, timeLimit: Number(e.target.value) || 30 })}
                  />
                </div>
                <div className="grid gap-2">
                  <Label>Pass %</Label>
                  <Input
                    type="number"
                    value={editQuiz.passingScore}
                    onChange={(e) => setEditQuiz({ ...editQuiz, passingScore: Number(e.target.value) || 70 })}
                  />
                </div>
                <div className="grid gap-2">
                  <Label>Attempts</Label>
                  <Input
                    type="number"
                    value={editQuiz.maxAttempts}
                    onChange={(e) => setEditQuiz({ ...editQuiz, maxAttempts: Number(e.target.value) || 3 })}
                  />
                </div>
              </div>

              <Separator />
              <div className="flex items-center justify-between">
                <Label className="text-base font-semibold">Questions ({editQuiz.questions.length})</Label>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={() =>
                    setEditQuiz({
                      ...editQuiz,
                      questions: [...editQuiz.questions, makeEmptyQuestion('multiple_choice')],
                    })
                  }
                >
                  <Plus className="h-3 w-3 mr-1" /> Add Question
                </Button>
              </div>
              {editQuiz.questions.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-3">No questions yet.</p>
              ) : (
                <div>
                  <p className="text-[11px] text-muted-foreground mb-2">
                    Tip: grab the ⋮⋮ handle to drag questions into a different order — renumbering is automatic.
                  </p>
                  <QuestionsDnDList
                    questions={editQuiz.questions}
                    onReorder={(next) => setEditQuiz({ ...editQuiz, questions: next })}
                    onUpdate={(idx, next) =>
                      setEditQuiz({
                        ...editQuiz,
                        questions: editQuiz.questions.map((qq, i) => (i === idx ? next : qq)),
                      })
                    }
                    onRemove={(idx) =>
                      setEditQuiz({
                        ...editQuiz,
                        questions: editQuiz.questions.filter((_, i) => i !== idx),
                      })
                    }
                  />
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={handleEditQuizSave}
              disabled={!editQuiz?.title || editQuizSaving}
            >
              {editQuizSaving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Save className="h-4 w-4 mr-1.5" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create/Edit Assignment Dialog */}
      <Dialog open={showAssignmentDialog} onOpenChange={setShowAssignmentDialog}>
        <DialogContent className="sm:max-w-[525px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingAssignmentId ? 'Edit Assignment' : 'Create Assignment'}</DialogTitle>
            <DialogDescription>
              {editingAssignmentId
                ? 'Update the assignment details.'
                : 'Add a new assignment to this module. Students can submit written work, upload files, or write online text.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="assignment-title">Title *</Label>
              <Input
                id="assignment-title"
                value={newAssignment.title}
                onChange={(e) => setNewAssignment({ ...newAssignment, title: e.target.value })}
                placeholder="e.g. Reflection Essay"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="assignment-desc">Description / Instructions</Label>
              <Textarea
                id="assignment-desc"
                value={newAssignment.description}
                onChange={(e) => setNewAssignment({ ...newAssignment, description: e.target.value })}
                placeholder="Describe what students should submit..."
                rows={4}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Submission Type</Label>
                <Select
                  value={newAssignment.type}
                  onValueChange={(v) =>
                    setNewAssignment({ ...newAssignment, type: v as 'written' | 'file' | 'online' })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="written">Written / Essay</SelectItem>
                    <SelectItem value="file">File Upload</SelectItem>
                    <SelectItem value="online">Online Text</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="assignment-max-score">Max Score</Label>
                <Input
                  id="assignment-max-score"
                  type="number"
                  value={newAssignment.maxScore}
                  onChange={(e) => setNewAssignment({ ...newAssignment, maxScore: Number(e.target.value) || 0 })}
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="assignment-due-date">Due Date (optional)</Label>
              <Input
                id="assignment-due-date"
                type="date"
                value={newAssignment.dueDate}
                onChange={(e) => setNewAssignment({ ...newAssignment, dueDate: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={handleSaveAssignment}
              disabled={!newAssignment.title || assignmentSaving}
            >
              {assignmentSaving ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : editingAssignmentId ? (
                <Save className="h-4 w-4 mr-1.5" />
              ) : (
                <Plus className="h-4 w-4 mr-1.5" />
              )}
              {editingAssignmentId ? 'Save Changes' : 'Create Assignment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ===================== STUDENTS SECTION =====================
function StudentsSection({ data, onRefresh }: { data: InstructorData; onRefresh: () => void }) {
  const { navigate, currentUser } = useAppStore()
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all')
  const [expandedStudent, setExpandedStudent] = useState<string | null>(null)
  const [showEnrollDialog, setShowEnrollDialog] = useState(false)
  const [showUnenrollDialog, setShowUnenrollDialog] = useState(false)
  const [unenrollTarget, setUnenrollTarget] = useState<EnrollmentInfo & { courseTitle: string; courseId: string } | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<Array<{ id: string; name: string | null; email: string; avatar: string | null }>>([])
  const [searching, setSearching] = useState(false)
  const [enrolling, setEnrolling] = useState(false)
  const [unenrolling, setUnenrolling] = useState(false)
  const [enrollCourseId, setEnrollCourseId] = useState<string>('')
  const [exporting, setExporting] = useState(false)

  const filteredCourses =
    selectedCourseId === 'all'
      ? data.courses
      : data.courses.filter((c) => c.id === selectedCourseId)

  const allEnrollments = filteredCourses.flatMap((c) =>
    c.enrollments.map((e) => ({
      ...e,
      courseTitle: c.title,
      courseId: c.id,
    }))
  )

  const handleSearchStudents = async () => {
    if (!searchQuery || searchQuery.length < 2) return
    setSearching(true)
    try {
      const res = await fetch(`/api/users/search?q=${encodeURIComponent(searchQuery)}&role=student&instructorId=${currentUser?.id || ''}`)
      if (res.ok) {
        const results = await res.json()
        setSearchResults(results)
      }
    } catch (err) {
      console.error('Error searching students:', err)
    } finally {
      setSearching(false)
    }
  }

  const handleEnrollStudent = async (studentId: string) => {
    if (!currentUser || !enrollCourseId) return
    setEnrolling(true)
    try {
      const res = await fetch('/api/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'enroll-student',
          userId: studentId,
          courseId: enrollCourseId,
          instructorId: currentUser.id,
        }),
      })
      if (res.ok) {
        setShowEnrollDialog(false)
        setSearchQuery('')
        setSearchResults([])
        setEnrollCourseId('')
        onRefresh()
      } else {
        const err = await res.json()
        console.error('Error enrolling student:', err.error)
      }
    } catch (err) {
      console.error('Error enrolling student:', err)
    } finally {
      setEnrolling(false)
    }
  }

  const handleUnenrollStudent = async () => {
    if (!unenrollTarget || !currentUser) return
    setUnenrolling(true)
    try {
      const res = await fetch('/api/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'unenroll-student',
          enrollmentId: unenrollTarget.id,
          instructorId: currentUser.id,
        }),
      })
      if (res.ok) {
        setShowUnenrollDialog(false)
        setUnenrollTarget(null)
        onRefresh()
      }
    } catch (err) {
      console.error('Error unenrolling student:', err)
    } finally {
      setUnenrolling(false)
    }
  }

  const openEnrollDialog = () => {
    setEnrollCourseId(selectedCourseId === 'all' && data.courses.length > 0 ? data.courses[0].id : selectedCourseId)
    setSearchQuery('')
    setSearchResults([])
    setShowEnrollDialog(true)
  }

  // "Export CSV" — downloads the enrollment list for the CURRENT course
  // selection (All Courses or one specific course) with each student's
  // progress, grades, status, lesson/quiz activity and certificate number.
  // The server scopes the data by role: instructors only ever get their own
  // courses, admins get everything.
  const handleExportStudents = async () => {
    if (!currentUser?.id) {
      toast.error('You must be logged in to export students')
      return
    }
    if (allEnrollments.length === 0) {
      toast.error('No students to export for this selection')
      return
    }
    setExporting(true)
    try {
      const params = new URLSearchParams({ instructorId: currentUser.id })
      if (selectedCourseId !== 'all') params.set('courseId', selectedCourseId)
      const res = await fetch(`/api/instructor/students-export?${params.toString()}`)
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to export students')
      }
      const csv = await res.text()
      const baseName =
        selectedCourseId === 'all'
          ? 'students-all-courses'
          : `students-${slugify(filteredCourses.find((c) => c.id === selectedCourseId)?.title || 'course')}`
      downloadCSVFile(`${baseName}-${csvToday()}.csv`, csv)
      toast.success(`Exported ${allEnrollments.length} enrollment${allEnrollments.length === 1 ? '' : 's'} to CSV`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to export students')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Students</h1>
          <p className="text-muted-foreground mt-1">View and manage student enrollments</p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={selectedCourseId} onValueChange={setSelectedCourseId}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Select Course" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Courses</SelectItem>
              {data.courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportStudents}
            disabled={exporting || allEnrollments.length === 0}
            title="Download the enrolled students + their progress as a CSV file"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Download className="h-4 w-4 mr-1.5" />
            )}
            Export CSV
          </Button>
          <Button className="bg-primary hover:bg-primary/90" size="sm" onClick={openEnrollDialog}>
            <Plus className="h-4 w-4 mr-1.5" /> Enroll Student
          </Button>
        </div>
      </div>

      {/* Enroll Student Dialog */}
      <Dialog open={showEnrollDialog} onOpenChange={setShowEnrollDialog}>
        <DialogContent className="sm:max-w-[525px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Enroll Student</DialogTitle>
            <DialogDescription>Search for a student and enroll them in a course.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Course *</Label>
              <Select value={enrollCourseId} onValueChange={setEnrollCourseId}>
                <SelectTrigger><SelectValue placeholder="Select Course" /></SelectTrigger>
                <SelectContent>
                  {data.courses.map(c => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>Search Student by Name or Email</Label>
              <div className="flex gap-2">
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Type at least 2 characters..."
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSearchStudents() }}
                />
                <Button variant="outline" onClick={handleSearchStudents} disabled={searching || searchQuery.length < 2}>
                  {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Search'}
                </Button>
              </div>
            </div>
            {searchResults.length > 0 && (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                <Label className="text-xs text-muted-foreground">Found {searchResults.length} student(s) — Click to enroll</Label>
                {searchResults.map(student => (
                  <div
                    key={student.id}
                    className="flex items-center gap-3 p-3 rounded-lg border border-border/50 hover:border-primary/20 cursor-pointer transition-colors"
                    onClick={() => handleEnrollStudent(student.id)}
                  >
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-primary/10 text-primary text-xs">
                        {(student.name || 'U').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground">{student.name || 'Unknown'}</p>
                      <p className="text-xs text-muted-foreground">{student.email}</p>
                    </div>
                    {enrolling ? (
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    ) : (
                      <Plus className="h-4 w-4 text-primary" />
                    )}
                  </div>
                ))}
              </div>
            )}
            {searchQuery.length >= 2 && searchResults.length === 0 && !searching && (
              <p className="text-sm text-muted-foreground text-center py-3">No students found. Try a different search.</p>
            )}
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Close</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unenroll Confirmation Dialog */}
      <Dialog open={showUnenrollDialog} onOpenChange={setShowUnenrollDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Unenroll Student</DialogTitle>
            <DialogDescription>
              Are you sure you want to unenroll {unenrollTarget?.user.name}? This should only be used for discipline issues. The student&apos;s enrollment will be suspended.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {unenrollTarget && (
              <div className="p-3 rounded-lg bg-destructive/5 border border-destructive/20">
                <p className="text-sm font-medium text-foreground">{unenrollTarget.user.name}</p>
                <p className="text-xs text-muted-foreground">{unenrollTarget.user.email} · {unenrollTarget.courseTitle}</p>
                <p className="text-xs text-muted-foreground mt-1">Progress: {Math.round(unenrollTarget.progress)}% · Grade: {Math.round(unenrollTarget.overallGrade)}%</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button
              variant="destructive"
              onClick={handleUnenrollStudent}
              disabled={unenrolling}
            >
              {unenrolling ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <X className="h-4 w-4 mr-1.5" />}
              Unenroll Student
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Card className="border-border/50">
        <CardContent className="p-0">
          {allEnrollments.length === 0 ? (
            <div className="p-12 text-center">
              <Users className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">No Students</h3>
              <p className="text-muted-foreground">No students enrolled in this course yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead>Progress</TableHead>
                    <TableHead>Grade</TableHead>
                    <TableHead>Letter</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Last Accessed</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {allEnrollments.map((enr) => (
                    <Fragment key={enr.id}>
                      <TableRow
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() =>
                          setExpandedStudent(expandedStudent === enr.id ? null : enr.id)
                        }
                      >
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Avatar className="h-8 w-8">
                              <AvatarImage src={enr.user.avatar || undefined} />
                              <AvatarFallback className="bg-primary/10 text-primary text-xs">
                                {enr.user.name
                                  .split(' ')
                                  .map((n: string) => n[0])
                                  .join('')
                                  .toUpperCase()
                                  .slice(0, 2)}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="text-sm font-medium text-foreground">
                                {enr.user.name}
                              </p>
                              <p className="text-xs text-muted-foreground">{enr.user.email}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm text-foreground truncate max-w-[150px]">
                            {enr.courseTitle}
                          </p>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2 min-w-[100px]">
                            <Progress value={enr.progress} className="h-1.5 flex-1" />
                            <span className="text-xs text-muted-foreground w-8">
                              {Math.round(enr.progress)}%
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span
                            className={`text-sm font-medium ${getGradeColor(enr.overallGrade)}`}
                          >
                            {enr.overallGrade > 0 ? `${Math.round(enr.overallGrade)}%` : '-'}
                          </span>
                        </TableCell>
                        <TableCell>
                          {enr.letterGrade ? (
                            <Badge variant={getGradeBadgeVariant(enr.overallGrade)} className="text-xs">
                              {enr.letterGrade}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={enr.status === 'completed' ? 'default' : enr.status === 'suspended' ? 'destructive' : 'secondary'}
                            className="text-[10px]"
                          >
                            {enr.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs text-muted-foreground">
                            {formatTimeAgo(enr.lastAccessedAt)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <ChevronRight
                              className={`h-4 w-4 text-muted-foreground transition-transform ${
                                expandedStudent === enr.id ? 'rotate-90' : ''
                              }`}
                            />
                            {enr.status === 'active' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-destructive hover:text-destructive hover:bg-destructive/10"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setUnenrollTarget(enr)
                                  setShowUnenrollDialog(true)
                                }}
                                title="Unenroll Student"
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                      {expandedStudent === enr.id && (
                        <TableRow>
                          <TableCell colSpan={8} className="bg-muted/30 p-4">
                            <div className="flex flex-wrap items-center gap-3">
                              <div className="text-sm">
                                <span className="text-muted-foreground">Quiz Attempts:</span>{' '}
                                <span className="font-medium">{enr._count.quizAttempts}</span>
                              </div>
                              <div className="text-sm">
                                <span className="text-muted-foreground">Lessons Accessed:</span>{' '}
                                <span className="font-medium">{enr._count.lessonProgress}</span>
                              </div>
                              {enr.certificate && (
                                <div className="text-sm">
                                  <span className="text-muted-foreground">{enr.certificate?.type === 'diploma' ? 'Diploma:' : 'Certificate:'}</span>{' '}
                                  <Badge variant="outline" className="text-xs font-mono">
                                    {enr.certificate.certificateNumber}
                                  </Badge>
                                </div>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                className="ml-auto"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  navigate('chat', {
                                    chatInstructorId: currentUser?.id,
                                    chatStudentId: enr.user.id,
                                    courseId: enr.courseId,
                                  })
                                }}
                              >
                                <MessageCircle className="h-3.5 w-3.5 mr-1.5" />
                                Chat with Student
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ===================== GRADING SECTION =====================
function GradingSection({
  data,
  onGradeSubmitted,
}: {
  data: InstructorData
  onGradeSubmitted: () => void
}) {
  const [expandedSubmission, setExpandedSubmission] = useState<string | null>(null)
  const [gradeScore, setGradeScore] = useState('')
  const [gradeFeedback, setGradeFeedback] = useState('')
  const [gradingId, setGradingId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState('pending')
  const { currentUser } = useAppStore()

  const handleGrade = async (submissionId: string, assignmentId: string) => {
    if (!gradeScore || !currentUser) return
    setGradingId(submissionId)
    try {
      const res = await fetch(`/api/assignments/${assignmentId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'grade',
          submissionId,
          score: Number(gradeScore),
          feedback: gradeFeedback,
          graderId: currentUser.id,
        }),
      })
      if (res.ok) {
        setGradeScore('')
        setGradeFeedback('')
        setExpandedSubmission(null)
        onGradeSubmitted()
      }
    } catch (error) {
      console.error('Error grading submission:', error)
    } finally {
      setGradingId(null)
    }
  }

  const submissions =
    activeTab === 'pending' ? data.pendingSubmissions : data.gradedSubmissions

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Grading</h1>
        <p className="text-muted-foreground mt-1">Grade and review student submissions</p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="pending" className="gap-1.5">
            <AlertCircle className="h-4 w-4" />
            Pending
            {data.pendingSubmissions.length > 0 && (
              <Badge className="bg-amber-100 text-amber-800 text-[10px] ml-1 px-1.5 py-0">
                {data.pendingSubmissions.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="graded" className="gap-1.5">
            <CheckCircle className="h-4 w-4" />
            Graded
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4 space-y-3">
          {data.pendingSubmissions.length === 0 ? (
            <Card className="border-border/50">
              <CardContent className="p-12 text-center">
                <CheckCircle className="h-12 w-12 text-emerald-300 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  All Submissions Graded
                </h3>
                <p className="text-muted-foreground">No pending submissions to review.</p>
              </CardContent>
            </Card>
          ) : (
            data.pendingSubmissions.map((sub) => {
              const isExpanded = expandedSubmission === sub.id
              return (
                <Card
                  key={sub.id}
                  className={`border-border/50 transition-all ${
                    isExpanded ? 'border-primary/20' : ''
                  }`}
                >
                  <CardContent className="p-4">
                    <div
                      className="cursor-pointer"
                      onClick={() => {
                        setExpandedSubmission(isExpanded ? null : sub.id)
                        if (!isExpanded) {
                          setGradeScore('')
                          setGradeFeedback('')
                        }
                      }}
                    >
                      <div className="flex items-start gap-4">
                        <Avatar className="h-10 w-10 shrink-0">
                          <AvatarImage src={sub.user.avatar || undefined} />
                          <AvatarFallback className="bg-primary/10 text-primary text-xs">
                            {sub.user.name
                              .split(' ')
                              .map((n: string) => n[0])
                              .join('')
                              .toUpperCase()
                              .slice(0, 2)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-sm font-semibold text-foreground">
                              {sub.user.name}
                            </span>
                            <Badge className="bg-amber-100 text-amber-800 text-[10px]">
                              Pending
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {sub.assignment.title}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {sub.assignment.module.course.title} · Submitted{' '}
                            {formatTimeAgo(sub.submittedAt)}
                          </p>
                          {!isExpanded && sub.content && (
                            <p className="text-xs text-muted-foreground mt-2 line-clamp-2">
                              {sub.content}
                            </p>
                          )}
                        </div>
                        <ChevronRight
                          className={`h-5 w-5 text-muted-foreground transition-transform shrink-0 ${
                            isExpanded ? 'rotate-90' : ''
                          }`}
                        />
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-4 pt-4 border-t border-border/50 space-y-4">
                        {/* Full Content */}
                        <div>
                          <h4 className="text-sm font-medium text-foreground mb-2">
                            Submission Content
                          </h4>
                          <div className="p-3 rounded-lg bg-muted/50 text-sm text-foreground whitespace-pre-wrap max-h-60 overflow-y-auto">
                            {sub.content || (
                              <span className="text-muted-foreground italic">
                                No written content submitted
                              </span>
                            )}
                          </div>
                          {sub.fileUrl && (
                            <a
                              href={sub.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-primary hover:underline mt-2 inline-block"
                            >
                              📎 View attached file
                            </a>
                          )}
                        </div>

                        {/* Grade Form */}
                        <div className="flex flex-col sm:flex-row gap-4">
                          <div className="w-full sm:w-40">
                            <label className="text-sm font-medium text-foreground mb-1.5 block">
                              Score (0-100)
                            </label>
                            <Input
                              type="number"
                              min="0"
                              max="100"
                              placeholder="0-100"
                              value={gradeScore}
                              onChange={(e) => setGradeScore(e.target.value)}
                            />
                          </div>
                          <div className="flex-1">
                            <label className="text-sm font-medium text-foreground mb-1.5 block">
                              Feedback
                            </label>
                            <Textarea
                              placeholder="Provide feedback for the student..."
                              value={gradeFeedback}
                              onChange={(e) => setGradeFeedback(e.target.value)}
                              rows={2}
                            />
                          </div>
                        </div>
                        <div className="flex justify-end">
                          <Button
                            className="bg-primary hover:bg-primary/90"
                            disabled={!gradeScore || gradingId === sub.id}
                            onClick={() => handleGrade(sub.id, sub.assignmentId)}
                          >
                            {gradingId === sub.id ? (
                              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                            ) : (
                              <Send className="h-4 w-4 mr-1.5" />
                            )}
                            Submit Grade
                          </Button>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )
            })
          )}
        </TabsContent>

        <TabsContent value="graded" className="mt-4 space-y-3">
          {data.gradedSubmissions.length === 0 ? (
            <Card className="border-border/50">
              <CardContent className="p-12 text-center">
                <ClipboardCheck className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  No Graded Submissions
                </h3>
                <p className="text-muted-foreground">
                  Graded submissions will appear here.
                </p>
              </CardContent>
            </Card>
          ) : (
            data.gradedSubmissions.map((sub) => (
              <Card key={sub.id} className="border-border/50">
                <CardContent className="p-4">
                  <div className="flex items-start gap-4">
                    <Avatar className="h-10 w-10 shrink-0">
                      <AvatarImage src={sub.user.avatar || undefined} />
                      <AvatarFallback className="bg-primary/10 text-primary text-xs">
                        {sub.user.name
                          .split(' ')
                          .map((n: string) => n[0])
                          .join('')
                          .toUpperCase()
                          .slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-semibold text-foreground">
                          {sub.user.name}
                        </span>
                        <Badge className="bg-emerald-100 text-emerald-800 text-[10px]">Graded</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{sub.assignment.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {sub.assignment.module.course.title}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-lg font-bold ${
                          sub.score !== null && sub.score >= 70
                            ? 'text-emerald-600'
                            : 'text-destructive'
                        }`}
                      >
                        {sub.score !== null ? `${Math.round(sub.score)}%` : '-'}
                      </p>
                      {sub.score !== null && (
                        <Badge
                          variant={getGradeBadgeVariant(sub.score)}
                          className="text-[10px]"
                        >
                          {calculateLetterGrade(sub.score)}
                        </Badge>
                      )}
                    </div>
                  </div>
                  {sub.feedback && (
                    <div className="mt-3 p-3 rounded-lg bg-muted/50">
                      <p className="text-xs text-muted-foreground mb-1">Feedback:</p>
                      <p className="text-sm text-foreground">{sub.feedback}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ===================== LIBRARY SECTION =====================
interface LibraryResource {
  id: string
  title: string
  description: string | null
  type: string
  url: string | null
  coverImage: string | null
  author: string | null
  courseId: string | null
  uploadedBy: string
  createdAt: string
  course: { id: string; title: string; category: string } | null
  uploader: { id: string; name: string; email: string }
}

function LibrarySection({ data }: { data: InstructorData }) {
  const { currentUser } = useAppStore()
  const [resources, setResources] = useState<LibraryResource[]>([])
  const [loading, setLoading] = useState(true)
  const [showUploadDialog, setShowUploadDialog] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [newResource, setNewResource] = useState({
    title: '',
    description: '',
    type: 'book',
    author: '',
    url: '',
    coverImage: '',
    courseId: '',
  })

  const fetchResources = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/library')
      if (res.ok) {
        const data = await res.json()
        setResources(data)
      }
    } catch (err) {
      console.error('Error fetching library resources:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchResources()
  }, [fetchResources])

  const handleUpload = async () => {
    if (!newResource.title || !newResource.url || !currentUser) return
    setUploading(true)
    try {
      const res = await fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          title: newResource.title,
          description: newResource.description || undefined,
          type: newResource.type,
          author: newResource.author || undefined,
          url: newResource.url,
          coverImage: newResource.coverImage || undefined,
          courseId: newResource.courseId && newResource.courseId !== 'none' ? newResource.courseId : undefined,
          uploadedBy: currentUser.id,
        }),
      })
      if (res.ok) {
        setShowUploadDialog(false)
        setNewResource({ title: '', description: '', type: 'book', author: '', url: '', coverImage: '', courseId: '' })
        fetchResources()
      }
    } catch (err) {
      console.error('Error uploading resource:', err)
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      })
      if (res.ok) {
        fetchResources()
      }
    } catch (err) {
      console.error('Error deleting resource:', err)
    }
  }

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'video': return <Video className="h-5 w-5" />
      case 'audio': return <Headphones className="h-5 w-5" />
      case 'article': return <Newspaper className="h-5 w-5" />
      case 'document': return <FileText className="h-5 w-5" />
      default: return <BookOpen className="h-5 w-5" />
    }
  }

  const getTypeBadgeColor = (type: string) => {
    switch (type) {
      case 'video': return 'bg-rose-100 text-rose-700'
      case 'audio': return 'bg-violet-100 text-violet-700'
      case 'article': return 'bg-emerald-100 text-emerald-700'
      case 'document': return 'bg-sky-100 text-sky-700'
      default: return 'bg-amber-100 text-amber-700'
    }
  }

  const getTypeBgColor = (type: string) => {
    switch (type) {
      case 'video': return 'bg-rose-50'
      case 'audio': return 'bg-violet-50'
      case 'article': return 'bg-emerald-50'
      case 'document': return 'bg-sky-50'
      default: return 'bg-amber-50'
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Library</h1>
          <p className="text-muted-foreground mt-1">Manage digital library resources for your courses</p>
        </div>
        <Button
          className="bg-primary hover:bg-primary/90"
          size="sm"
          onClick={() => setShowUploadDialog(true)}
        >
          <Plus className="h-4 w-4 mr-1.5" />
          Upload Resource
        </Button>
      </div>

      {/* Upload Resource Dialog */}
      <Dialog open={showUploadDialog} onOpenChange={setShowUploadDialog}>
        <DialogContent className="sm:max-w-[525px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Upload Resource</DialogTitle>
            <DialogDescription>Add a new resource to the digital library.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="res-title">Title *</Label>
              <Input
                id="res-title"
                value={newResource.title}
                onChange={(e) => setNewResource({ ...newResource, title: e.target.value })}
                placeholder="Resource title"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="res-desc">Description</Label>
              <Textarea
                id="res-desc"
                value={newResource.description}
                onChange={(e) => setNewResource({ ...newResource, description: e.target.value })}
                placeholder="Brief description of this resource"
                rows={2}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Type</Label>
                <Select value={newResource.type} onValueChange={(v) => setNewResource({ ...newResource, type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="book">Book</SelectItem>
                    <SelectItem value="article">Article</SelectItem>
                    <SelectItem value="video">Video</SelectItem>
                    <SelectItem value="audio">Audio</SelectItem>
                    <SelectItem value="document">Document</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="res-author">Author</Label>
                <Input
                  id="res-author"
                  value={newResource.author}
                  onChange={(e) => setNewResource({ ...newResource, author: e.target.value })}
                  placeholder="Author name"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="res-url">URL *</Label>
              <Input
                id="res-url"
                value={newResource.url}
                onChange={(e) => setNewResource({ ...newResource, url: e.target.value })}
                placeholder="https://..."
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="res-cover">Cover Image URL</Label>
                <Input
                  id="res-cover"
                  value={newResource.coverImage}
                  onChange={(e) => setNewResource({ ...newResource, coverImage: e.target.value })}
                  placeholder="https://..."
                />
              </div>
              <div className="grid gap-2">
                <Label>Course</Label>
                <Select value={newResource.courseId} onValueChange={(v) => setNewResource({ ...newResource, courseId: v })}>
                  <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No Course</SelectItem>
                    {data.courses.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={handleUpload}
              disabled={!newResource.title || !newResource.url || uploading}
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Plus className="h-4 w-4 mr-1.5" />}
              Upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Resources Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 text-primary animate-spin" />
        </div>
      ) : resources.length === 0 ? (
        <Card className="border-border/50">
          <CardContent className="p-12 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 mx-auto mb-4">
              <Library className="h-8 w-8" />
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">No Resources Yet</h3>
            <p className="text-muted-foreground max-w-md mx-auto mb-6">
              Upload your first resource to share with students.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {resources.map((res) => (
            <Card key={res.id} className="border-border/50 overflow-hidden group">
              {/* Cover / Type header */}
              <div className={`h-28 ${getTypeBgColor(res.type)} flex items-center justify-center relative`}>
                {res.coverImage ? (
                  <img src={res.coverImage} alt={res.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="text-muted-foreground/40">
                    {getTypeIcon(res.type)}
                  </div>
                )}
                <Badge className={`absolute top-2 left-2 text-[10px] ${getTypeBadgeColor(res.type)}`}>
                  {res.type}
                </Badge>
                {res.uploadedBy === currentUser?.id && (
                  <button
                    onClick={() => handleDelete(res.id)}
                    className="absolute top-2 right-2 p-1 rounded-md bg-white/80 hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors opacity-0 group-hover:opacity-100"
                    title="Delete resource"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <CardContent className="p-4">
                <h4 className="text-sm font-semibold text-foreground truncate mb-1">{res.title}</h4>
                {res.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2 mb-2">{res.description}</p>
                )}
                <div className="flex items-center gap-2 flex-wrap">
                  {res.author && (
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                      <User className="h-3 w-3" />
                      {res.author}
                    </span>
                  )}
                  {res.course && (
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                      <BookOpen className="h-2.5 w-2.5 mr-0.5" />
                      {res.course.title.length > 20 ? res.course.title.slice(0, 20) + '...' : res.course.title}
                    </Badge>
                  )}
                </div>
                {res.url && (
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 mt-2 text-xs text-primary hover:underline"
                  >
                    <ArrowRight className="h-3 w-3" />
                    Open Resource
                  </a>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

// ===================== FORUM SECTION =====================
interface ForumPost {
  id: string
  forumId: string
  userId: string
  parentId: string | null
  title: string | null
  content: string
  isPinned: boolean
  isModerated: boolean
  createdAt: string
  updatedAt: string
  user: { id: string; name: string; email: string; avatar: string | null; role: string }
  replies: ForumPost[]
}

interface ForumData {
  id: string
  courseId: string
  title: string
  description: string | null
  posts: ForumPost[]
}

function ForumSection({ data }: { data: InstructorData }) {
  const { currentUser } = useAppStore()
  const [selectedCourseId, setSelectedCourseId] = useState<string>('')
  const [forum, setForum] = useState<ForumData | null>(null)
  const [loading, setLoading] = useState(false)
  const [showPostDialog, setShowPostDialog] = useState(false)
  const [posting, setPosting] = useState(false)
  const [newPost, setNewPost] = useState({ title: '', content: '' })
  const [togglingPinId, setTogglingPinId] = useState<string | null>(null)

  const fetchForum = useCallback(async (courseId: string) => {
    setLoading(true)
    try {
      let res = await fetch(`/api/forums?courseId=${courseId}`)
      if (res.status === 404 && currentUser) {
        // Auto-create forum for instructor
        res = await fetch('/api/forums', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create',
            courseId,
            title: `${data.courses.find((c) => c.id === courseId)?.title || 'Course'} Discussion Forum`,
            userId: currentUser.id,
          }),
        })
        if (res.ok) {
          res = await fetch(`/api/forums?courseId=${courseId}`)
        }
      }
      if (res.ok) {
        const forumData = await res.json()
        setForum(forumData)
      } else {
        setForum(null)
      }
    } catch (err) {
      console.error('Error fetching forum:', err)
      setForum(null)
    } finally {
      setLoading(false)
    }
  }, [currentUser, data.courses])

  useEffect(() => {
    if (selectedCourseId) {
      fetchForum(selectedCourseId)
    } else {
      setForum(null)
    }
  }, [selectedCourseId, fetchForum])

  const handlePost = async () => {
    if (!newPost.content || !forum || !currentUser) return
    setPosting(true)
    try {
      const res = await fetch('/api/forums', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'post',
          forumId: forum.id,
          userId: currentUser.id,
          title: newPost.title || null,
          content: newPost.content,
        }),
      })
      if (res.ok) {
        setShowPostDialog(false)
        setNewPost({ title: '', content: '' })
        fetchForum(selectedCourseId)
      }
    } catch (err) {
      console.error('Error posting:', err)
    } finally {
      setPosting(false)
    }
  }

  const handleTogglePin = async (postId: string) => {
    if (!currentUser) return
    setTogglingPinId(postId)
    try {
      const res = await fetch('/api/forums', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pin', postId, userId: currentUser.id }),
      })
      if (res.ok) {
        fetchForum(selectedCourseId)
      }
    } catch (err) {
      console.error('Error toggling pin:', err)
    } finally {
      setTogglingPinId(null)
    }
  }

  const handleToggleModerate = async (postId: string) => {
    if (!currentUser) return
    try {
      const res = await fetch('/api/forums', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'moderate', postId, userId: currentUser.id }),
      })
      if (res.ok) {
        fetchForum(selectedCourseId)
      }
    } catch (err) {
      console.error('Error toggling moderation:', err)
    }
  }

  const getInitials = (name: string) =>
    name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Forum</h1>
          <p className="text-muted-foreground mt-1">Moderate and manage course discussion forums</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-full sm:w-64">
            <Select value={selectedCourseId} onValueChange={setSelectedCourseId}>
              <SelectTrigger>
                <SelectValue placeholder="Select Course" />
              </SelectTrigger>
              <SelectContent>
                {data.courses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {selectedCourseId && forum && (
            <Button
              className="bg-primary hover:bg-primary/90 shrink-0"
              size="sm"
              onClick={() => setShowPostDialog(true)}
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Post Update
            </Button>
          )}
        </div>
      </div>

      {/* Post Update Dialog */}
      <Dialog open={showPostDialog} onOpenChange={setShowPostDialog}>
        <DialogContent className="sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle>Post Update</DialogTitle>
            <DialogDescription>Create a new post in the course discussion forum.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="post-title">Title</Label>
              <Input
                id="post-title"
                value={newPost.title}
                onChange={(e) => setNewPost({ ...newPost, title: e.target.value })}
                placeholder="Post title (optional)"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="post-content">Content *</Label>
              <RichTextEditor
                value={newPost.content}
                onChange={(md) => setNewPost({ ...newPost, content: md })}
                placeholder="Share an update, announcement, or discussion topic… format with the toolbar (bold, italic, lists, images…)."
                minHeight={150}
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={handlePost}
              disabled={!newPost.content || posting}
            >
              {posting ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Send className="h-4 w-4 mr-1.5" />}
              Post
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* No Course Selected */}
      {!selectedCourseId && (
        <Card className="border-border/50">
          <CardContent className="p-12 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 mx-auto mb-4">
              <MessageSquare className="h-8 w-8" />
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">Select a Course</h3>
            <p className="text-muted-foreground max-w-md mx-auto">
              Choose a course above to access and moderate its discussion forum.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Loading */}
      {selectedCourseId && loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 text-primary animate-spin" />
        </div>
      )}

      {/* No Forum Found */}
      {selectedCourseId && !loading && !forum && (
        <Card className="border-border/50">
          <CardContent className="p-12 text-center">
            <MessageSquare className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">No Forum Found</h3>
            <p className="text-muted-foreground">Could not load the forum for this course.</p>
          </CardContent>
        </Card>
      )}

      {/* Forum Posts */}
      {selectedCourseId && !loading && forum && (
        <div className="space-y-3">
          {forum.posts.length === 0 ? (
            <Card className="border-border/50">
              <CardContent className="p-12 text-center">
                <MessageSquare className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">No Posts Yet</h3>
                <p className="text-muted-foreground mb-4">Be the first to start a discussion!</p>
                <Button
                  className="bg-primary hover:bg-primary/90"
                  size="sm"
                  onClick={() => setShowPostDialog(true)}
                >
                  <Plus className="h-4 w-4 mr-1.5" />
                  Create First Post
                </Button>
              </CardContent>
            </Card>
          ) : (
            forum.posts.map((post) => (
              <Card
                key={post.id}
                className={`border-border/50 ${post.isPinned ? 'border-amber-200 bg-amber-50/30' : ''}`}
              >
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarImage src={post.user.avatar || undefined} />
                      <AvatarFallback className="bg-primary/10 text-primary text-xs">
                        {getInitials(post.user.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="text-sm font-medium text-foreground">{post.user.name}</span>
                        {(post.user.role === 'instructor' || post.user.role === 'admin') && (
                          <Badge className="bg-emerald-100 text-emerald-700 text-[10px] px-1.5 py-0">
                            <Shield className="h-2.5 w-2.5 mr-0.5" />
                            {post.user.role}
                          </Badge>
                        )}
                        {post.isPinned && (
                          <Badge className="bg-amber-100 text-amber-700 text-[10px] px-1.5 py-0">
                            <Pin className="h-2.5 w-2.5 mr-0.5" />
                            Pinned
                          </Badge>
                        )}
                        {post.isModerated && (
                          <Badge className="bg-rose-100 text-rose-700 text-[10px] px-1.5 py-0">
                            Moderated
                          </Badge>
                        )}
                        <span className="text-[10px] text-muted-foreground ml-auto">
                          {formatTimeAgo(post.createdAt)}
                        </span>
                      </div>
                      {post.title && (
                        <h4 className="text-sm font-semibold text-foreground mb-1">{post.title}</h4>
                      )}
                      {post.isModerated && post.user.id !== currentUser?.id ? (
                        <p className="text-sm text-muted-foreground italic">This content has been moderated.</p>
                      ) : (
                        <RichTextView content={post.content} compact />
                      )}

                      {/* Replies */}
                      {post.replies && post.replies.length > 0 && (
                        <div className="mt-3 space-y-2 pl-3 border-l-2 border-border/30">
                          {post.replies.map((reply) => (
                            <div key={reply.id} className="py-2">
                              <div className="flex items-center gap-2 mb-1">
                                <Avatar className="h-5 w-5">
                                  <AvatarImage src={reply.user.avatar || undefined} />
                                  <AvatarFallback className="bg-primary/10 text-primary text-[8px]">
                                    {getInitials(reply.user.name)}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="text-xs font-medium text-foreground">{reply.user.name}</span>
                                {(reply.user.role === 'instructor' || reply.user.role === 'admin') && (
                                  <Badge className="bg-emerald-100 text-emerald-700 text-[8px] px-1 py-0">
                                    {reply.user.role}
                                  </Badge>
                                )}
                                <span className="text-[10px] text-muted-foreground">{formatTimeAgo(reply.createdAt)}</span>
                              </div>
                              {reply.isModerated && reply.user.id !== currentUser?.id ? (
                                <p className="text-xs text-muted-foreground italic ml-7">This content has been moderated.</p>
                              ) : (
                                <div className="ml-7">
                                  <RichTextView content={reply.content} compact />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Moderation buttons */}
                      <div className="flex items-center gap-2 mt-3">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs h-7 px-2"
                          onClick={() => handleTogglePin(post.id)}
                          disabled={togglingPinId === post.id}
                        >
                          {post.isPinned ? (
                            <>
                              <PinOff className="h-3 w-3 mr-1" />
                              Unpin
                            </>
                          ) : (
                            <>
                              <Pin className="h-3 w-3 mr-1" />
                              Pin
                            </>
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs h-7 px-2"
                          onClick={() => handleToggleModerate(post.id)}
                        >
                          {post.isModerated ? 'Unmoderate' : 'Moderate'}
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  )
}

// ===================== QUIZZES & EXAMS SECTION =====================
interface QuizInfo {
  id: string
  title: string
  description: string | null
  type: string
  isFinalExam?: boolean
  timeLimit: number
  passingScore: number
  maxAttempts: number
  order: number
  questions: Array<{
    id: string
    text: string
    type: string
    options: string
    correctAnswer: string
    explanation: string | null
    points: number
    order: number
  }>
  module: { id: string; title: string; courseId: string }
  _count: { questions: number; attempts: number }
}

interface QuizAttemptInfo {
  id: string
  userId: string
  quizId: string
  enrollmentId: string
  score: number
  maxScore: number
  passed: boolean
  timeSpent: number
  letterGrade: string | null
  startedAt: string
  completedAt: string | null
  user: { id: string; name: string; email: string; avatar: string | null }
  quiz: { id: string; title: string; type: string; timeLimit: number; passingScore: number; module: { title: string; courseId: string } }
}

function QuizzesSection({ data, onRefresh }: { data: InstructorData; onRefresh: () => void }) {
  const { currentUser } = useAppStore()
  const [quizzes, setQuizzes] = useState<QuizInfo[]>([])
  const [attempts, setAttempts] = useState<QuizAttemptInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all')
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [showTimeDialog, setShowTimeDialog] = useState(false)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selectedAttempt, setSelectedAttempt] = useState<QuizAttemptInfo | null>(null)
  const [extensionMinutes, setExtensionMinutes] = useState('')
  const [extensionReason, setExtensionReason] = useState('')
  const [extending, setExtending] = useState(false)
  const [editQuizData, setEditQuizData] = useState<{
    id: string
    title: string
    description: string
    type: string
    isFinalExam: boolean
    timeLimit: number
    passingScore: number
    maxAttempts: number
    questions: QuestionForm[]
    originalQuestionIds: string[]
  }>({
    id: '', title: '', description: '', type: 'practice', isFinalExam: false, timeLimit: 30, passingScore: 70, maxAttempts: 3, questions: [], originalQuestionIds: []
  })
  const [newQuiz, setNewQuiz] = useState({
    moduleId: '',
    title: '',
    description: '',
    type: 'practice',
    isFinalExam: false,
    timeLimit: 30,
    passingScore: 70,
    maxAttempts: 3,
  })
  const [questions, setQuestions] = useState<QuestionForm[]>([])

  const fetchQuizzes = useCallback(async () => {
    if (data.courses.length === 0) { setLoading(false); return }
    setLoading(true)
    try {
      const courseIds = selectedCourseId === 'all' 
        ? data.courses.map(c => c.id) 
        : [selectedCourseId]
      const allQuizzes: QuizInfo[] = []
      for (const cid of courseIds) {
        const res = await fetch(`/api/quizzes?courseId=${cid}&role=instructor`)
        if (res.ok) {
          const qz = await res.json()
          allQuizzes.push(...qz)
        }
      }
      setQuizzes(allQuizzes)
    } catch (err) {
      console.error('Error fetching quizzes:', err)
    } finally {
      setLoading(false)
    }
  }, [data.courses, selectedCourseId])

  const fetchAttempts = useCallback(async () => {
    try {
      const allAttempts: QuizAttemptInfo[] = []
      for (const course of data.courses) {
        for (const enrollment of course.enrollments) {
          const res = await fetch(`/api/quizzes/attempt?userId=${enrollment.user.id}`)
          if (res.ok) {
            const att = await res.json()
            allAttempts.push(...att)
          }
        }
      }
      setAttempts(allAttempts.filter(a => data.courses.some(c => 
        c.enrollments.some(e => e.user.id === a.userId)
      )))
    } catch (err) {
      console.error('Error fetching attempts:', err)
    }
  }, [data.courses])

  useEffect(() => { fetchQuizzes() }, [fetchQuizzes])
  useEffect(() => { fetchAttempts() }, [fetchAttempts])

  const handleCreateQuiz = async () => {
    if (!newQuiz.title || !newQuiz.moduleId || !currentUser) return
    setCreating(true)
    try {
      // Serialize questions: skip empty ones (no text or no valid correct answer)
      const serializedQuestions = questions
        .filter((q) => q.text.trim() && (q.type === 'short_answer' ? q.correctAnswer[0]?.trim() : q.correctAnswer.length > 0))
        .map(questionFormToApiPayload)
      const res = await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          moduleId: newQuiz.moduleId,
          title: newQuiz.title,
          description: newQuiz.description,
          type: newQuiz.isFinalExam ? 'final' : newQuiz.type,
          isFinalExam: newQuiz.isFinalExam,
          timeLimit: newQuiz.timeLimit,
          passingScore: newQuiz.passingScore,
          maxAttempts: newQuiz.maxAttempts,
          questions: serializedQuestions,
        }),
      })
      if (res.ok) {
        setShowCreateDialog(false)
        setNewQuiz({ moduleId: '', title: '', description: '', type: 'practice', isFinalExam: false, timeLimit: 30, passingScore: 70, maxAttempts: 3 })
        setQuestions([])
        fetchQuizzes()
        onRefresh()
      }
    } catch (err) {
      console.error('Error creating quiz:', err)
    } finally {
      setCreating(false)
    }
  }

  const handleDeleteQuiz = async (quizId: string) => {
    try {
      await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete-quiz', quizId }),
      })
      fetchQuizzes()
    } catch (err) {
      console.error('Error deleting quiz:', err)
    }
  }

  const handleExtendTime = async () => {
    if (!selectedAttempt || !extensionMinutes || !currentUser) return
    setExtending(true)
    try {
      await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'extend-time',
          quizId: selectedAttempt.quizId,
          userId: selectedAttempt.userId,
          extensionMinutes: Number(extensionMinutes),
          reason: extensionReason || 'Instructor granted extension',
          grantedBy: currentUser.id,
        }),
      })
      setShowTimeDialog(false)
      setSelectedAttempt(null)
      setExtensionMinutes('')
      setExtensionReason('')
      fetchAttempts()
    } catch (err) {
      console.error('Error extending time:', err)
    } finally {
      setExtending(false)
    }
  }

  const handleResetTime = async (attempt: QuizAttemptInfo) => {
    if (!currentUser) return
    try {
      await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reset-time',
          attemptId: attempt.id,
          quizId: attempt.quizId,
          userId: attempt.userId,
          reason: 'Instructor reset quiz time',
          grantedBy: currentUser.id,
        }),
      })
      fetchAttempts()
    } catch (err) {
      console.error('Error resetting time:', err)
    }
  }

  const addQuestion = () => {
    setQuestions([...questions, makeEmptyQuestion('multiple_choice')])
  }

  const removeQuestion = (idx: number) => {
    setQuestions(questions.filter((_, i) => i !== idx))
  }

  const updateQuestion = (idx: number, next: QuestionForm) => {
    setQuestions(questions.map((q, i) => (i === idx ? next : q)))
  }

  const openEditQuizDialog = (quiz: QuizInfo) => {
    setEditQuizData({
      id: quiz.id,
      title: quiz.title,
      description: quiz.description || '',
      type: quiz.type,
      isFinalExam: quiz.isFinalExam ?? quiz.type === 'final',
      timeLimit: quiz.timeLimit,
      passingScore: quiz.passingScore,
      maxAttempts: quiz.maxAttempts,
      questions: quiz.questions.map(dbQuestionToForm),
      originalQuestionIds: quiz.questions.map((q) => q.id),
    })
    setShowEditDialog(true)
  }

  const handleEditQuizSave = async () => {
    if (!editQuizData.title || !currentUser) return
    setSaving(true)
    try {
      // 1. Update quiz metadata (use type='final' for final exams)
      await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-quiz',
          quizId: editQuizData.id,
          title: editQuizData.title,
          description: editQuizData.description,
          type: editQuizData.isFinalExam ? 'final' : editQuizData.type,
          isFinalExam: editQuizData.isFinalExam,
          timeLimit: editQuizData.timeLimit,
          passingScore: editQuizData.passingScore,
          maxAttempts: editQuizData.maxAttempts,
        }),
      })

      // 2. Delete questions that were removed (present in originalQuestionIds but not in form)
      const currentIds = new Set(editQuizData.questions.filter((q) => q.id).map((q) => q.id))
      for (const origId of editQuizData.originalQuestionIds) {
        if (!currentIds.has(origId)) {
          await fetch('/api/quizzes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'delete-question', questionId: origId }),
          })
        }
      }

      // 3. For each question: update if it has an id, add if it's new
      for (const q of editQuizData.questions) {
        if (!q.text.trim()) continue
        // Skip choice-type questions with no correct answer
        if (q.type !== 'short_answer' && q.correctAnswer.length === 0) continue
        const payload = questionFormToApiPayload(q)
        if (q.id) {
          await fetch('/api/quizzes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'update-question',
              questionId: q.id,
              ...payload,
            }),
          })
        } else {
          await fetch('/api/quizzes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'add-question',
              quizId: editQuizData.id,
              ...payload,
            }),
          })
        }
      }

      setShowEditDialog(false)
      fetchQuizzes()
      onRefresh()
    } catch (err) {
      console.error('Error updating quiz:', err)
    } finally {
      setSaving(false)
    }
  }

  const addEditQuestion = () => {
    setEditQuizData({
      ...editQuizData,
      questions: [...editQuizData.questions, makeEmptyQuestion('multiple_choice')],
    })
  }

  const removeEditQuestion = (idx: number) => {
    setEditQuizData({
      ...editQuizData,
      questions: editQuizData.questions.filter((_, i) => i !== idx),
    })
  }

  const updateEditQuestion = (idx: number, next: QuestionForm) => {
    setEditQuizData({
      ...editQuizData,
      questions: editQuizData.questions.map((q, i) => (i === idx ? next : q)),
    })
  }

  // Get all modules across courses
  const allModules = data.courses.flatMap(c => c.modules.map(m => ({ ...m, courseTitle: c.title, courseId: c.id })))

  // Filter attempts for active quizzes
  const activeAttempts = attempts.filter(a => !a.completedAt)
  const recentAttempts = attempts.filter(a => a.completedAt).slice(0, 20)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Quizzes & Exams</h1>
          <p className="text-muted-foreground mt-1">Create and manage quizzes, exams, and time extensions</p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={selectedCourseId} onValueChange={setSelectedCourseId}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Filter Course" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Courses</SelectItem>
              {data.courses.map(c => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button
            className="bg-primary hover:bg-primary/90"
            size="sm"
            onClick={() => {
              setNewQuiz({ moduleId: '', title: '', description: '', type: 'practice', isFinalExam: false, timeLimit: 30, passingScore: 70, maxAttempts: 3 })
              setQuestions([])
              setShowCreateDialog(true)
            }}
          >
            <Plus className="h-4 w-4 mr-1.5" /> Create Quiz
          </Button>
        </div>
      </div>

      {/* Create Quiz Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Quiz / Exam</DialogTitle>
            <DialogDescription>Create a new practice quiz or final exam for your course.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Title *</Label>
              <Input value={newQuiz.title} onChange={e => setNewQuiz({...newQuiz, title: e.target.value})} placeholder="e.g. Module 1 Quiz" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Module *</Label>
                <Select value={newQuiz.moduleId} onValueChange={v => setNewQuiz({...newQuiz, moduleId: v})}>
                  <SelectTrigger><SelectValue placeholder="Select Module" /></SelectTrigger>
                  <SelectContent>
                    {allModules.map(m => <SelectItem key={m.id} value={m.id}>{m.courseTitle} - {m.title}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Type</Label>
                <Select
                  value={newQuiz.isFinalExam ? 'final' : newQuiz.type}
                  onValueChange={(v) => setNewQuiz({
                    ...newQuiz,
                    type: v,
                    isFinalExam: v === 'final',
                    timeLimit: v === 'final' ? 60 : newQuiz.timeLimit,
                    maxAttempts: v === 'final' ? 1 : newQuiz.maxAttempts,
                  })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="practice">Practice Quiz</SelectItem>
                    <SelectItem value="final">Final Exam</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="grid gap-2">
                <Label>Time (min)</Label>
                <Input type="number" value={newQuiz.timeLimit} onChange={e => setNewQuiz({...newQuiz, timeLimit: Number(e.target.value)})} />
              </div>
              <div className="grid gap-2">
                <Label>Pass Score %</Label>
                <Input type="number" value={newQuiz.passingScore} onChange={e => setNewQuiz({...newQuiz, passingScore: Number(e.target.value)})} />
              </div>
              <div className="grid gap-2">
                <Label>Max Attempts</Label>
                <Input type="number" value={newQuiz.maxAttempts} onChange={e => setNewQuiz({...newQuiz, maxAttempts: Number(e.target.value)})} />
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Description</Label>
              <RichTextEditor value={newQuiz.description} onChange={md => setNewQuiz({...newQuiz, description: md})} placeholder="Instructions for students… format with the toolbar (bold, italic, lists…)." minHeight={100} />
            </div>

            <Separator />
            <div className="flex items-center justify-between">
              <Label className="text-base font-semibold">Questions ({questions.length})</Label>
              <Button variant="outline" size="sm" type="button" onClick={addQuestion}>
                <Plus className="h-3 w-3 mr-1" /> Add Question
              </Button>
            </div>
            {questions.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-3">
                No questions yet. Add at least one question, or save now and add questions later.
              </p>
            ) : (
              <div className="space-y-3">
                {questions.map((q, idx) => (
                  <QuestionCard
                    key={idx}
                    question={q}
                    index={idx}
                    onUpdate={(next) => updateQuestion(idx, next)}
                    onRemove={() => removeQuestion(idx)}
                  />
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button className="bg-primary hover:bg-primary/90" onClick={handleCreateQuiz} disabled={!newQuiz.title || !newQuiz.moduleId || creating}>
              {creating ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Plus className="h-4 w-4 mr-1.5" />}
              Create Quiz
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Time Extension Dialog */}
      <Dialog open={showTimeDialog} onOpenChange={setShowTimeDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Extend Quiz Time</DialogTitle>
            <DialogDescription>Grant additional time for {selectedAttempt?.user?.name}&apos;s quiz attempt.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Extension Minutes *</Label>
              <Input type="number" value={extensionMinutes} onChange={e => setExtensionMinutes(e.target.value)} placeholder="e.g. 15" />
            </div>
            <div className="grid gap-2">
              <Label>Reason</Label>
              <Textarea value={extensionReason} onChange={e => setExtensionReason(e.target.value)} placeholder="Reason for extension" rows={2} />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button className="bg-primary hover:bg-primary/90" onClick={handleExtendTime} disabled={!extensionMinutes || extending}>
              {extending ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Timer className="h-4 w-4 mr-1.5" />}
              Extend Time
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Quiz Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Quiz / Exam</DialogTitle>
            <DialogDescription>
              Update quiz settings and manage questions. Existing questions are updated in place; new ones are added; removed ones are deleted.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Title *</Label>
              <Input value={editQuizData.title} onChange={e => setEditQuizData({...editQuizData, title: e.target.value})} placeholder="e.g. Module 1 Quiz" />
            </div>
            <div className="flex items-center gap-3 rounded-lg border border-border/50 p-3">
              <Switch
                checked={editQuizData.isFinalExam}
                onCheckedChange={(checked) => setEditQuizData({
                  ...editQuizData,
                  isFinalExam: checked,
                  type: checked ? 'final' : 'practice',
                })}
              />
              <Label className="cursor-pointer">Mark as Final Exam</Label>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Description</Label>
                <RichTextEditor value={editQuizData.description} onChange={md => setEditQuizData({...editQuizData, description: md})} placeholder="Instructions for students… format with the toolbar." minHeight={100} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="grid gap-2">
                  <Label>Time (min)</Label>
                  <Input type="number" value={editQuizData.timeLimit} onChange={e => setEditQuizData({...editQuizData, timeLimit: Number(e.target.value)})} />
                </div>
                <div className="grid gap-2">
                  <Label>Pass %</Label>
                  <Input type="number" value={editQuizData.passingScore} onChange={e => setEditQuizData({...editQuizData, passingScore: Number(e.target.value)})} />
                </div>
                <div className="grid gap-2">
                  <Label>Attempts</Label>
                  <Input type="number" value={editQuizData.maxAttempts} onChange={e => setEditQuizData({...editQuizData, maxAttempts: Number(e.target.value)})} />
                </div>
              </div>
            </div>

            <Separator />
            <div className="flex items-center justify-between">
              <Label className="text-base font-semibold">Questions ({editQuizData.questions.length})</Label>
              <Button variant="outline" size="sm" type="button" onClick={addEditQuestion}>
                <Plus className="h-3 w-3 mr-1" /> Add Question
              </Button>
            </div>
            {editQuizData.questions.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-3">No questions yet.</p>
            ) : (
              <div className="space-y-3">
                {editQuizData.questions.map((q, idx) => (
                  <QuestionCard
                    key={idx}
                    question={q}
                    index={idx}
                    onUpdate={(next) => updateEditQuestion(idx, next)}
                    onRemove={() => removeEditQuestion(idx)}
                  />
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button className="bg-primary hover:bg-primary/90" onClick={handleEditQuizSave} disabled={!editQuizData.title || saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Save className="h-4 w-4 mr-1.5" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Active Attempts / Time Management */}
      {activeAttempts.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <Timer className="h-5 w-5 text-amber-600" />
              Active Quiz Attempts
              <Badge className="bg-amber-100 text-amber-800 text-xs">{activeAttempts.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Quiz</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead>Time Limit</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeAttempts.map(a => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Avatar className="h-7 w-7">
                            <AvatarFallback className="bg-primary/10 text-primary text-[10px]">
                              {a.user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm font-medium">{a.user.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">{a.quiz.title}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{formatTimeAgo(a.startedAt)}</TableCell>
                      <TableCell className="text-sm">{a.quiz.timeLimit} min</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => { setSelectedAttempt(a); setShowTimeDialog(true) }}>
                            <Timer className="h-3 w-3 mr-1" /> Extend
                          </Button>
                          <Button variant="outline" size="sm" className="h-7 text-xs text-amber-700 border-amber-200 hover:bg-amber-50" onClick={() => handleResetTime(a)}>
                            <RotateCcw className="h-3 w-3 mr-1" /> Reset
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quiz List */}
      <Card className="border-border/50">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-primary" />
            All Quizzes ({quizzes.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 text-primary animate-spin" /></div>
          ) : quizzes.length === 0 ? (
            <div className="text-center py-8">
              <HelpCircle className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">No quizzes yet. Create your first quiz!</p>
            </div>
          ) : (
            <ScrollArea className="max-h-96">
              <div className="space-y-3">
                {quizzes.map(quiz => (
                  <div key={quiz.id} className="p-4 rounded-lg border border-border/50 hover:border-primary/20 transition-colors">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Badge className={quiz.type === 'final' ? 'bg-rose-100 text-rose-800 text-[10px]' : 'bg-emerald-100 text-emerald-800 text-[10px]'}>
                            {quiz.type === 'final' ? 'Final Exam' : 'Practice Quiz'}
                          </Badge>
                          <Badge variant="outline" className="text-[10px]">{quiz.questions.length} questions</Badge>
                          <Badge variant="outline" className="text-[10px]"><Clock className="h-2.5 w-2.5 mr-0.5" />{quiz.timeLimit} min</Badge>
                        </div>
                        <h4 className="text-sm font-semibold text-foreground">{quiz.title}</h4>
                        <p className="text-xs text-muted-foreground mt-0.5">{quiz.module.title} · Pass: {quiz.passingScore}% · Max: {quiz.maxAttempts} attempts</p>
                      </div>
                      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 hover:text-destructive" onClick={() => handleDeleteQuiz(quiz.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 hover:text-primary" onClick={() => openEditQuizDialog(quiz)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      {/* Recent Completed Attempts */}
      {recentAttempts.length > 0 && (
        <Card className="border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-emerald-600" />
              Recent Completed Attempts
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Quiz</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Grade</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Completed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentAttempts.slice(0, 10).map(a => (
                    <TableRow key={a.id}>
                      <TableCell className="text-sm font-medium">{a.user?.name || 'Unknown'}</TableCell>
                      <TableCell className="text-sm">{a.quiz?.title || 'Unknown quiz'}</TableCell>
                      <TableCell className={`text-sm font-medium ${getGradeColor(a.score)}`}>{Math.round(a.score)}%</TableCell>
                      <TableCell><Badge variant={getGradeBadgeVariant(a.score)} className="text-[10px]">{a.letterGrade || calculateLetterGrade(a.score)}</Badge></TableCell>
                      <TableCell><Badge className={a.passed ? 'bg-emerald-100 text-emerald-800 text-[10px]' : 'bg-rose-100 text-rose-800 text-[10px]'}>{a.passed ? 'Passed' : 'Failed'}</Badge></TableCell>
                      <TableCell className="text-xs text-muted-foreground">{a.completedAt ? formatTimeAgo(a.completedAt) : '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ===================== LIVE CLASSES SECTION =====================
interface LiveClassInfo {
  id: string
  courseId: string
  title: string
  description: string | null
  instructor: string
  scheduledAt: string
  duration: number
  meetingUrl: string | null
  status: string
  course: { id: string; title: string; category: string; instructor: string; image: string | null }
}

function LiveClassesSection({ data, onRefresh }: { data: InstructorData; onRefresh: () => void }) {
  const { currentUser } = useAppStore()
  const [liveClasses, setLiveClasses] = useState<LiveClassInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [newClass, setNewClass] = useState({
    courseId: '',
    title: '',
    description: '',
    scheduledAt: '',
    duration: 60,
    meetingUrl: '',
  })
  const [editClass, setEditClass] = useState({
    id: '',
    courseId: '',
    title: '',
    description: '',
    scheduledAt: '',
    duration: 60,
    meetingUrl: '',
  })

  const fetchLiveClasses = useCallback(async () => {
    setLoading(true)
    try {
      const allClasses: LiveClassInfo[] = []
      for (const course of data.courses) {
        const res = await fetch(`/api/live-classes?courseId=${course.id}`)
        if (res.ok) {
          const cls = await res.json()
          allClasses.push(...cls)
        }
      }
      allClasses.sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime())
      setLiveClasses(allClasses)
    } catch (err) {
      console.error('Error fetching live classes:', err)
    } finally {
      setLoading(false)
    }
  }, [data.courses])

  useEffect(() => { fetchLiveClasses() }, [fetchLiveClasses])

  const handleCreate = async () => {
    if (!newClass.title || !newClass.courseId || !newClass.scheduledAt || !currentUser) return
    setCreating(true)
    try {
      const res = await fetch('/api/live-classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          ...newClass,
          instructor: currentUser.name,
        }),
      })
      if (res.ok) {
        setShowCreateDialog(false)
        setNewClass({ courseId: '', title: '', description: '', scheduledAt: '', duration: 60, meetingUrl: '' })
        fetchLiveClasses()
      }
    } catch (err) {
      console.error('Error creating live class:', err)
    } finally {
      setCreating(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await fetch('/api/live-classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      })
      fetchLiveClasses()
    } catch (err) {
      console.error('Error deleting live class:', err)
    }
  }

  const handleUpdateStatus = async (id: string, status: string) => {
    try {
      await fetch('/api/live-classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update', id, status }),
      })
      fetchLiveClasses()
    } catch (err) {
      console.error('Error updating live class:', err)
    }
  }

  const openEditDialog = (lc: LiveClassInfo) => {
    const dateStr = new Date(lc.scheduledAt).toISOString().slice(0, 16)
    setEditClass({
      id: lc.id,
      courseId: lc.courseId,
      title: lc.title,
      description: lc.description || '',
      scheduledAt: dateStr,
      duration: lc.duration,
      meetingUrl: lc.meetingUrl || '',
    })
    setShowEditDialog(true)
  }

  const handleEditSave = async () => {
    if (!editClass.title || !editClass.scheduledAt || !currentUser) return
    setSaving(true)
    try {
      await fetch('/api/live-classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update',
          id: editClass.id,
          title: editClass.title,
          description: editClass.description,
          scheduledAt: editClass.scheduledAt,
          duration: editClass.duration,
          meetingUrl: editClass.meetingUrl,
        }),
      })
      setShowEditDialog(false)
      fetchLiveClasses()
    } catch (err) {
      console.error('Error updating live class:', err)
    } finally {
      setSaving(false)
    }
  }

  const upcoming = liveClasses.filter(c => c.status === 'upcoming' && new Date(c.scheduledAt) > new Date())
  const past = liveClasses.filter(c => c.status === 'completed' || new Date(c.scheduledAt) <= new Date())

  const formatDateTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Live Classes</h1>
          <p className="text-muted-foreground mt-1">Schedule and manage live class sessions</p>
        </div>
        <Button className="bg-primary hover:bg-primary/90" size="sm" onClick={() => setShowCreateDialog(true)}>
          <Plus className="h-4 w-4 mr-1.5" /> Schedule Class
        </Button>
      </div>

      {/* Create Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
            <DialogTitle>Schedule Live Class</DialogTitle>
            <DialogDescription>Create a new live class session for your students.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Title *</Label>
              <Input value={newClass.title} onChange={e => setNewClass({...newClass, title: e.target.value})} placeholder="e.g. Introduction to Biblical Hermeneutics" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Course *</Label>
                <Select value={newClass.courseId} onValueChange={v => setNewClass({...newClass, courseId: v})}>
                  <SelectTrigger><SelectValue placeholder="Select Course" /></SelectTrigger>
                  <SelectContent>
                    {data.courses.map(c => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Duration (min)</Label>
                <Input type="number" value={newClass.duration} onChange={e => setNewClass({...newClass, duration: Number(e.target.value)})} />
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Date & Time *</Label>
              <Input type="datetime-local" value={newClass.scheduledAt} onChange={e => setNewClass({...newClass, scheduledAt: e.target.value})} />
            </div>
            <div className="grid gap-2">
              <Label>Meeting URL</Label>
              <Input value={newClass.meetingUrl} onChange={e => setNewClass({...newClass, meetingUrl: e.target.value})} placeholder="https://zoom.us/..." />
            </div>
            <div className="grid gap-2">
              <Label>Description</Label>
              <Textarea value={newClass.description} onChange={e => setNewClass({...newClass, description: e.target.value})} placeholder="What will be covered in this session" rows={2} />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button className="bg-primary hover:bg-primary/90" onClick={handleCreate} disabled={!newClass.title || !newClass.courseId || !newClass.scheduledAt || creating}>
              {creating ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Calendar className="h-4 w-4 mr-1.5" />}
              Schedule Class
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
            <DialogTitle>Edit Live Class</DialogTitle>
            <DialogDescription>Update the live class session details.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Title *</Label>
              <Input value={editClass.title} onChange={e => setEditClass({...editClass, title: e.target.value})} placeholder="e.g. Introduction to Biblical Hermeneutics" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Duration (min)</Label>
                <Input type="number" value={editClass.duration} onChange={e => setEditClass({...editClass, duration: Number(e.target.value)})} />
              </div>
              <div className="grid gap-2">
                <Label>Date & Time *</Label>
                <Input type="datetime-local" value={editClass.scheduledAt} onChange={e => setEditClass({...editClass, scheduledAt: e.target.value})} />
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Meeting URL</Label>
              <Input value={editClass.meetingUrl} onChange={e => setEditClass({...editClass, meetingUrl: e.target.value})} placeholder="https://zoom.us/..." />
            </div>
            <div className="grid gap-2">
              <Label>Description</Label>
              <Textarea value={editClass.description} onChange={e => setEditClass({...editClass, description: e.target.value})} placeholder="What will be covered in this session" rows={2} />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button className="bg-primary hover:bg-primary/90" onClick={handleEditSave} disabled={!editClass.title || !editClass.scheduledAt || saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Save className="h-4 w-4 mr-1.5" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 text-primary animate-spin" /></div>
      ) : liveClasses.length === 0 ? (
        <Card className="border-border/50">
          <CardContent className="p-12 text-center">
            <Calendar className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">No Live Classes</h3>
            <p className="text-muted-foreground">Schedule your first live class session.</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Upcoming */}
          {upcoming.length > 0 && (
            <div>
              <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                <Clock className="h-5 w-5 text-primary" /> Upcoming Classes ({upcoming.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {upcoming.map(lc => (
                  <Card key={lc.id} className="border-primary/20 bg-primary/5">
                    <CardContent className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <Badge className="bg-emerald-100 text-emerald-800 text-[10px] mb-2">Upcoming</Badge>
                          <h3 className="text-sm font-semibold text-foreground mb-1">{lc.title}</h3>
                          <p className="text-xs text-muted-foreground mb-2">{lc.course.title}</p>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{formatDateTime(lc.scheduledAt)}</span>
                            <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{lc.duration} min</span>
                          </div>
                          {lc.meetingUrl && (
                            <a href={lc.meetingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 mt-2 text-xs text-primary hover:underline">
                              <ArrowRight className="h-3 w-3" /> Join Meeting
                            </a>
                          )}
                        </div>
                        <div className="flex flex-col gap-1 shrink-0">
                          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => handleUpdateStatus(lc.id, 'completed')}>
                            <CheckCircle className="h-3 w-3 mr-1" /> Done
                          </Button>
                          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => openEditDialog(lc)}>
                            <Edit className="h-3 w-3 mr-1" /> Edit
                          </Button>
                          <Button variant="ghost" size="sm" className="h-7 text-xs text-destructive" onClick={() => handleDelete(lc.id)}>
                            <Trash2 className="h-3 w-3 mr-1" /> Cancel
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Past */}
          {past.length > 0 && (
            <div>
              <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                <CheckCircle className="h-5 w-5 text-emerald-600" /> Past Classes ({past.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {past.slice(0, 10).map(lc => (
                  <Card key={lc.id} className="border-border/50 opacity-75">
                    <CardContent className="p-4">
                      <Badge variant="secondary" className="text-[10px] mb-2">{lc.status === 'completed' ? 'Completed' : 'Ended'}</Badge>
                      <h3 className="text-sm font-semibold text-foreground mb-1">{lc.title}</h3>
                      <p className="text-xs text-muted-foreground">{lc.course.title} · {formatDateTime(lc.scheduledAt)}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ===================== MESSAGES SECTION =====================
interface AdminMessageInfo {
  id: string
  senderId: string
  receiverId: string | null
  content: string
  isGroup: boolean
  isRead: boolean
  createdAt: string
  sender: { id: string; name: string; email: string; avatar: string | null; role: string }
  receiver?: {
    id: string
    name: string
    email: string
    avatar: string | null
    role: string
  } | null
}

interface AdminUserInfo {
  id: string
  name: string
  email: string
  avatar: string | null
  role: string
}

interface StudentConversation {
  courseId: string
  courseTitle: string
  otherParticipant: { id: string; name: string; avatar: string | null; role: string }
  lastMessage: { id: string; content: string; senderId: string; createdAt: string }
  unreadCount: number
}

interface AdminMessageStats {
  totalMessages: number
  directMessages: number
  groupMessages: number
  unreadDirect: number
  unreadGroup: number
}

function MessagesSection({ data: _data }: { data: InstructorData }) {
  const { currentUser, navigate } = useAppStore()
  const [activeTab, setActiveTab] = useState<'admin' | 'students'>('admin')
  const [adminUser, setAdminUser] = useState<AdminUserInfo | null>(null)
  const [adminMessages, setAdminMessages] = useState<AdminMessageInfo[]>([])
  const [groupMessages, setGroupMessages] = useState<AdminMessageInfo[]>([])
  const [studentConversations, setStudentConversations] = useState<StudentConversation[]>([])
  const [stats, setStats] = useState<AdminMessageStats | null>(null)
  const [newMessage, setNewMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [loadingAdmin, setLoadingAdmin] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const getInitials = (name: string) =>
    name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)

  // Fetch admin user (first admin from /api/admin/users?role=admin)
  const fetchAdminUser = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/users?role=admin')
      if (res.ok) {
        const json = await res.json()
        if (json.users && json.users.length > 0) {
          setAdminUser(json.users[0])
        }
      }
    } catch (err) {
      console.error('Error fetching admin user:', err)
    } finally {
      setLoadingAdmin(false)
    }
  }, [])

  // Fetch direct messages between this instructor and admin
  const fetchAdminMessages = useCallback(async () => {
    if (!currentUser || !adminUser) return
    try {
      const res = await fetch(
        `/api/admin-instructor-messages?action=messages&userId1=${currentUser.id}&userId2=${adminUser.id}`
      )
      if (res.ok) {
        const json = await res.json()
        setAdminMessages(json.messages || [])
        // Mark admin -> instructor messages as read
        await fetch('/api/admin-instructor-messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'mark-read', receiverId: currentUser.id }),
        })
      }
    } catch (err) {
      console.error('Error fetching admin messages:', err)
    }
  }, [currentUser, adminUser])

  // Fetch group broadcast messages from admin
  const fetchGroupMessages = useCallback(async () => {
    try {
      const res = await fetch('/api/admin-instructor-messages?action=group-messages')
      if (res.ok) {
        const json = await res.json()
        setGroupMessages(json.messages || [])
      }
    } catch (err) {
      console.error('Error fetching group messages:', err)
    }
  }, [])

  // Fetch admin-instructor message stats
  const fetchStats = useCallback(async () => {
    if (!currentUser) return
    try {
      const res = await fetch(
        `/api/admin-instructor-messages?action=stats&userId=${currentUser.id}`
      )
      if (res.ok) {
        const json = await res.json()
        setStats(json.stats)
      }
    } catch (err) {
      console.error('Error fetching stats:', err)
    }
  }, [currentUser])

  // Fetch student conversations
  const fetchStudentConversations = useCallback(async () => {
    if (!currentUser) return
    try {
      const res = await fetch(`/api/chat/conversations?userId=${currentUser.id}`)
      if (res.ok) {
        const json = await res.json()
        setStudentConversations(Array.isArray(json) ? json : [])
      }
    } catch (err) {
      console.error('Error fetching student conversations:', err)
    }
  }, [currentUser])

  // Initial load
  useEffect(() => {
    fetchAdminUser()
    fetchGroupMessages()
    fetchStats()
    fetchStudentConversations()
  }, [fetchAdminUser, fetchGroupMessages, fetchStats, fetchStudentConversations])

  // Poll admin messages every 5s (only when admin user is loaded)
  useEffect(() => {
    if (!adminUser || !currentUser) return
    fetchAdminMessages()
    const interval = setInterval(fetchAdminMessages, 5000)
    return () => clearInterval(interval)
  }, [adminUser, currentUser, fetchAdminMessages])

  // Poll group messages every 15s
  useEffect(() => {
    const interval = setInterval(fetchGroupMessages, 15000)
    return () => clearInterval(interval)
  }, [fetchGroupMessages])

  // Poll student conversations + stats every 15s
  useEffect(() => {
    const interval = setInterval(() => {
      fetchStudentConversations()
      fetchStats()
    }, 15000)
    return () => clearInterval(interval)
  }, [fetchStudentConversations, fetchStats])

  // Auto-scroll to bottom of admin chat when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [adminMessages])

  // Send a direct message to admin
  const handleSendMessage = async () => {
    if (!newMessage.trim() || !currentUser || !adminUser) return
    setSending(true)
    try {
      const res = await fetch('/api/admin-instructor-messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          senderId: currentUser.id,
          receiverId: adminUser.id,
          content: newMessage.trim(),
        }),
      })
      if (res.ok) {
        setNewMessage('')
        await fetchAdminMessages()
        await fetchStats()
      }
    } catch (err) {
      console.error('Error sending message:', err)
    } finally {
      setSending(false)
    }
  }

  // Filter student conversations by search query
  const filteredConversations = studentConversations.filter((c) => {
    const q = searchQuery.toLowerCase().trim()
    if (!q) return true
    return (
      c.otherParticipant.name.toLowerCase().includes(q) ||
      c.courseTitle.toLowerCase().includes(q)
    )
  })

  const totalUnreadFromAdmin = (stats?.unreadDirect || 0) + (stats?.unreadGroup || 0)
  const totalUnreadFromStudents = studentConversations.reduce(
    (sum, c) => sum + c.unreadCount,
    0
  )
  const totalConversations = studentConversations.length + (adminUser ? 1 : 0)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Messages</h1>
        <p className="text-muted-foreground mt-1">
          Communicate with the admin team and your students across courses.
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border/50">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center shrink-0">
              <Shield className="h-5 w-5 text-rose-600" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Unread from Admin</p>
              <p className="text-2xl font-bold text-foreground">{totalUnreadFromAdmin}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center shrink-0">
              <Users className="h-5 w-5 text-emerald-600" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Unread from Students</p>
              <p className="text-2xl font-bold text-foreground">{totalUnreadFromStudents}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <Mail className="h-5 w-5 text-primary" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Total Conversations</p>
              <p className="text-2xl font-bold text-foreground">{totalConversations}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as 'admin' | 'students')}
      >
        <TabsList>
          <TabsTrigger value="admin" className="gap-1.5">
            <Shield className="h-4 w-4" />
            Admin Chat
            {totalUnreadFromAdmin > 0 && (
              <Badge className="bg-rose-100 text-rose-800 text-[10px] ml-1 px-1.5 py-0">
                {totalUnreadFromAdmin}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="students" className="gap-1.5">
            <Users className="h-4 w-4" />
            Student Messages
            {totalUnreadFromStudents > 0 && (
              <Badge className="bg-emerald-100 text-emerald-800 text-[10px] ml-1 px-1.5 py-0">
                {totalUnreadFromStudents}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* ===== Tab 1: Admin Chat ===== */}
        <TabsContent value="admin" className="mt-4">
          {loadingAdmin ? (
            <Card className="border-border/50">
              <CardContent className="p-12 text-center">
                <Loader2 className="h-8 w-8 text-primary animate-spin mx-auto mb-4" />
                <p className="text-muted-foreground">Loading admin chat...</p>
              </CardContent>
            </Card>
          ) : !adminUser ? (
            <Card className="border-border/50">
              <CardContent className="p-12 text-center">
                <AlertCircle className="h-12 w-12 text-amber-500 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  No Admin Available
                </h3>
                <p className="text-muted-foreground">
                  There is currently no admin user to message. Please contact support.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Left Column: Admin info + Broadcast Messages */}
              <div className="space-y-4">
                {/* Direct Messages Card */}
                <Card className="border-border/50">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Shield className="h-4 w-4 text-primary" />
                      Direct Messages
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10 shrink-0">
                        <AvatarImage src={adminUser.avatar || undefined} alt={adminUser.name} />
                        <AvatarFallback>{getInitials(adminUser.name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {adminUser.name}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{adminUser.email}</p>
                        <Badge className="mt-1 text-[10px]" variant="secondary">
                          Administrator
                        </Badge>
                      </div>
                    </div>
                    {stats && (
                      <div className="mt-4 pt-4 border-t border-border/50 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Total Messages</span>
                          <span className="font-medium text-foreground">
                            {stats.totalMessages}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Direct Messages</span>
                          <span className="font-medium text-foreground">
                            {stats.directMessages}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Broadcasts</span>
                          <span className="font-medium text-foreground">
                            {stats.groupMessages}
                          </span>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Broadcast Messages Card */}
                <Card className="border-border/50">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Megaphone className="h-4 w-4 text-amber-600" />
                      Broadcast Messages
                      {groupMessages.length > 0 && (
                        <Badge variant="secondary" className="text-[10px]">
                          {groupMessages.length}
                        </Badge>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {groupMessages.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">
                        No broadcast messages from admin yet.
                      </p>
                    ) : (
                      <ScrollArea className="h-72 pr-2">
                        <div className="space-y-3">
                          {groupMessages.map((msg) => (
                            <div
                              key={msg.id}
                              className="rounded-md border border-border/50 bg-amber-50/50 dark:bg-amber-900/10 p-3"
                            >
                              <div className="flex items-center gap-2 mb-1.5">
                                <Avatar className="h-6 w-6">
                                  <AvatarImage
                                    src={msg.sender?.avatar || undefined}
                                    alt={msg.sender?.name || 'Admin'}
                                  />
                                  <AvatarFallback className="text-[10px]">
                                    {getInitials(msg.sender?.name || 'A')}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="text-xs font-semibold text-foreground">
                                  {msg.sender?.name || 'Admin'}
                                </span>
                                <span className="text-[10px] text-muted-foreground ml-auto">
                                  {new Date(msg.createdAt).toLocaleString()}
                                </span>
                              </div>
                              <p className="text-xs text-foreground whitespace-pre-wrap break-words">
                                {msg.content}
                              </p>
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Right Column: Active chat with admin */}
              <Card className="lg:col-span-2 border-border/50 flex flex-col h-[600px]">
                <CardHeader className="border-b border-border/50 pb-3">
                  <CardTitle className="text-sm flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Avatar className="h-8 w-8">
                        <AvatarImage
                          src={adminUser.avatar || undefined}
                          alt={adminUser.name}
                        />
                        <AvatarFallback className="text-xs">
                          {getInitials(adminUser.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {adminUser.name}
                        </p>
                        <p className="text-[10px] text-muted-foreground">Administrator</p>
                      </div>
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex-1 overflow-hidden p-0">
                  <ScrollArea className="h-full px-4 py-4">
                    {adminMessages.length === 0 ? (
                      <div className="h-full flex items-center justify-center min-h-[400px]">
                        <div className="text-center">
                          <MessageCircle className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                          <p className="text-sm text-muted-foreground">
                            No messages yet. Start a conversation with the admin below.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {adminMessages.map((msg) => {
                          const isMine = msg.senderId === currentUser?.id
                          return (
                            <div
                              key={msg.id}
                              className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                            >
                              <div
                                className={`flex items-end gap-2 max-w-[80%] ${
                                  isMine ? 'flex-row-reverse' : ''
                                }`}
                              >
                                {!isMine && (
                                  <Avatar className="h-6 w-6 shrink-0">
                                    <AvatarImage
                                      src={msg.sender?.avatar || undefined}
                                      alt={msg.sender?.name || 'Admin'}
                                    />
                                    <AvatarFallback className="text-[10px]">
                                      {getInitials(msg.sender?.name || 'A')}
                                    </AvatarFallback>
                                  </Avatar>
                                )}
                                <div className="min-w-0">
                                  <div
                                    className={`px-3 py-2 rounded-lg ${
                                      isMine
                                        ? 'bg-primary text-primary-foreground rounded-br-sm'
                                        : 'bg-muted text-foreground rounded-bl-sm'
                                    }`}
                                  >
                                    <p className="text-sm whitespace-pre-wrap break-words">
                                      {msg.content}
                                    </p>
                                  </div>
                                  <p
                                    className={`text-[10px] text-muted-foreground mt-1 ${
                                      isMine ? 'text-right' : 'text-left'
                                    }`}
                                  >
                                    {new Date(msg.createdAt).toLocaleString([], {
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </p>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                        <div ref={messagesEndRef} />
                      </div>
                    )}
                  </ScrollArea>
                </CardContent>
                {/* Message input */}
                <div className="border-t border-border/50 p-3 flex items-center gap-2">
                  <Input
                    placeholder="Type a message to admin..."
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        handleSendMessage()
                      }
                    }}
                    disabled={sending}
                    className="flex-1"
                  />
                  <Button
                    onClick={handleSendMessage}
                    disabled={!newMessage.trim() || sending}
                    size="icon"
                    className="shrink-0 bg-primary hover:bg-primary/90"
                    aria-label="Send message"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </Card>
            </div>
          )}
        </TabsContent>

        {/* ===== Tab 2: Student Messages ===== */}
        <TabsContent value="students" className="mt-4 space-y-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by student name or course title..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {studentConversations.length === 0 ? (
            <Card className="border-border/50">
              <CardContent className="p-12 text-center">
                <MessageCircle className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  No Student Conversations Yet
                </h3>
                <p className="text-muted-foreground">
                  Students can message you from a course detail page. Once they do, your
                  conversations will appear here.
                </p>
              </CardContent>
            </Card>
          ) : filteredConversations.length === 0 ? (
            <Card className="border-border/50">
              <CardContent className="p-12 text-center">
                <Search className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  No Matching Conversations
                </h3>
                <p className="text-muted-foreground">
                  No conversations match &ldquo;{searchQuery}&rdquo;. Try a different search term.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredConversations.map((conv) => (
                <Card
                  key={`${conv.courseId}_${conv.otherParticipant.id}`}
                  className="border-border/50 hover:border-primary/50 hover:shadow-md transition-all cursor-pointer"
                  onClick={() =>
                    navigate('chat', {
                      courseId: conv.courseId,
                      chatInstructorId: currentUser?.id || null,
                      chatStudentId: conv.otherParticipant.id,
                    })
                  }
                >
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                      <Avatar className="h-10 w-10 shrink-0">
                        <AvatarImage
                          src={conv.otherParticipant.avatar || undefined}
                          alt={conv.otherParticipant.name}
                        />
                        <AvatarFallback>
                          {getInitials(conv.otherParticipant.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {conv.otherParticipant.name}
                          </p>
                          {conv.unreadCount > 0 && (
                            <Badge className="bg-primary text-primary-foreground text-[10px] shrink-0">
                              {conv.unreadCount} new
                            </Badge>
                          )}
                        </div>
                        <Badge variant="outline" className="mt-1 text-[10px]">
                          <BookOpen className="h-3 w-3 mr-1" />
                          {conv.courseTitle}
                        </Badge>
                        <p className="text-xs text-muted-foreground mt-2 line-clamp-2">
                          {conv.lastMessage.senderId === currentUser?.id ? 'You: ' : ''}
                          {conv.lastMessage.content}
                        </p>
                        <p className="text-[10px] text-muted-foreground mt-1.5">
                          {new Date(conv.lastMessage.createdAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ===================== MAIN COMPONENT =====================

export function InstructorDashboard() {
  const { currentUser, navigate, currentPage, setUser } = useAppStore()
  const [data, setData] = useState<InstructorData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const fetchData = useCallback(async () => {
    if (!currentUser?.name) {
      setLoading(false)
      return
    }
    try {
      setLoading(true)
      setError(null)
      // Admins inherit all instructor rights — when an admin opens the
      // Instructor Portal, fetch ALL courses (not just their own) so they
      // can manage any course's modules/lessons/quizzes/students. We pass
      // the admin's userId as `instructorId`; the /api/instructor route
      // detects the admin role and returns the full unfiltered course list.
      const isAdmin = currentUser.role === 'admin'
      const params = new URLSearchParams({ includeGraded: 'true' })
      if (isAdmin) {
        params.set('instructorId', currentUser.id)
      } else {
        params.set('instructor', currentUser.name)
      }
      const res = await fetch(`/api/instructor?${params.toString()}`)
      if (!res.ok) throw new Error('Failed to fetch instructor data')
      const json = await res.json()
      setData(json)
    } catch (err) {
      console.error('Error loading instructor data:', err)
      setError('Failed to load instructor data. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [currentUser?.name, currentUser?.role])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Access check — admins inherit ALL instructor rights, so they can also
  // open the Instructor Portal to create/edit courses, grade assignments,
  // manage students, etc. This mirrors the API-level role check in
  // /api/courses and /api/lessons which already accept both roles.
  if (!currentUser || (currentUser.role !== 'instructor' && currentUser.role !== 'admin')) {
    return (
      <div className="min-h-[calc(100vh-200px)] flex items-center justify-center">
        <Card className="max-w-md mx-auto border-border/50">
          <CardContent className="p-12 text-center">
            <Shield className="h-16 w-16 text-destructive/30 mx-auto mb-6" />
            <h2 className="text-2xl font-bold text-foreground mb-3">Access Denied</h2>
            <p className="text-muted-foreground mb-6">
              You do not have permission to access the instructor portal. Only instructors and
              admins can view this page.
            </p>
            <Button className="bg-primary hover:bg-primary/90" onClick={() => navigate('home')}>
              Go to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Loading
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 text-primary animate-spin mx-auto mb-4" />
          <p className="text-muted-foreground">Loading instructor portal...</p>
        </div>
      </div>
    )
  }

  // Error
  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="max-w-md mx-auto border-border/50">
          <CardContent className="p-12 text-center">
            <AlertCircle className="h-12 w-12 text-destructive/50 mx-auto mb-4" />
            <h2 className="text-lg font-semibold text-foreground mb-2">Error Loading Data</h2>
            <p className="text-muted-foreground mb-4">{error || 'Unknown error'}</p>
            <Button variant="outline" onClick={fetchData}>
              Try Again
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const handleSignOut = () => {
    setUser(null)
    navigate('home')
  }

  const handleNavigate = (page: string) => {
    navigate(page as Page)
    setMobileSidebarOpen(false)
  }

  // Get the active section
  const getActiveSection = () => {
    switch (currentPage) {
      case 'instructor-courses':
        return <MyCoursesSection data={data} onRefresh={fetchData} />
      case 'instructor-students':
        return <StudentsSection data={data} onRefresh={fetchData} />
      case 'instructor-grading':
        return <GradingSection data={data} onGradeSubmitted={fetchData} />
      case 'instructor-library':
        return <LibrarySection data={data} />
      case 'instructor-announcements':
        return (
          <div className="max-w-3xl mx-auto">
            <h1 className="text-2xl font-bold text-foreground mb-2">Announcements</h1>
            <p className="text-muted-foreground mb-6">Post announcements that all students will see on their My Learning dashboard.</p>
            <AnnouncementBoard canManage />
          </div>
        )
      case 'instructor-forum':
        return <ForumSection data={data} />
      case 'instructor-quizzes':
        return <QuizzesSection data={data} onRefresh={fetchData} />
      case 'instructor-live-classes':
        return <LiveClassesSection data={data} onRefresh={fetchData} />
      case 'instructor-messages':
        return <MessagesSection data={data} />
      default:
        return <DashboardSection data={data} onNavigate={handleNavigate} />
    }
  }

  const getSectionTitle = () => {
    switch (currentPage) {
      case 'instructor-courses':
        return 'My Courses'
      case 'instructor-students':
        return 'Students'
      case 'instructor-grading':
        return 'Grading'
      case 'instructor-library':
        return 'Library'
      case 'instructor-forum':
        return 'Forum'
      case 'instructor-quizzes':
        return 'Quizzes & Exams'
      case 'instructor-live-classes':
        return 'Live Classes'
      case 'instructor-messages':
        return 'Messages'
      default:
        return 'Dashboard'
    }
  }

  return (
    <div className="min-h-screen flex bg-muted/30">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[280px] shrink-0 sticky top-0 h-screen">
        <InstructorSidebar
          currentPage={currentPage}
          onNavigate={handleNavigate}
          currentUser={currentUser}
          onSignOut={handleSignOut}
        />
      </aside>

      {/* Mobile Sidebar Sheet */}
      <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
        <SheetContent side="left" className="w-[280px] p-0">
          <SheetTitle className="sr-only">Instructor Navigation</SheetTitle>
          <InstructorSidebar
            currentPage={currentPage}
            onNavigate={handleNavigate}
            currentUser={currentUser}
            onSignOut={handleSignOut}
          />
        </SheetContent>
      </Sheet>

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        {/* Mobile Header */}
        <div className="lg:hidden sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-border/50 px-4 py-3 flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            onClick={() => setMobileSidebarOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="DreamCraft" className="h-7 w-7 rounded-md object-cover" />
            <div>
              <p className="text-sm font-bold leading-tight text-foreground">Instructor Portal</p>
              <p className="text-[10px] text-muted-foreground">{getSectionTitle()}</p>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl">{getActiveSection()}</div>
      </main>
    </div>
  )
}
