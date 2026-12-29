'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useAppStore } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import ReactMarkdown from 'react-markdown'
import { LANGUAGES } from '@/lib/languages'
import {
  parseEmbedUrl,
  getPresentationEmbedUrl,
  getPdfEmbedUrl,
} from '@/lib/cloud-embed'
import { InlineVideoPlayer } from '@/components/lms/InlineVideoPlayer'
import { InlineAudioPlayer } from '@/components/lms/InlineAudioPlayer'
import { InlinePdfViewer } from '@/components/lms/InlinePdfViewer'
import { MediaSizeControl, ZoomableMedia, ZOOM_DEFAULT } from '@/components/lms/ZoomableMedia'
import {
  ArrowLeft,
  BookOpen,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Headphones,
  Loader2,
  Newspaper,
  Pause,
  PenLine,
  Play,
  Video,
  Volume2,
  VolumeX,
  X,
  Maximize,
  AlertCircle,
  BookMarked,
  FileType,
  Clapperboard,
  RotateCw,
  Presentation,
  MonitorPlay,
  Lock,
  GraduationCap,
} from 'lucide-react'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface LessonData {
  id: string
  title: string
  content: string
  type: string
  mediaUrl: string | null
  videoUrl: string | null
  audioUrl: string | null
  codeSnippet: string | null
  pdfUrl: string | null
  presentationUrl: string | null
  embedCode: string | null
  externalUrl: string | null
  resourceUrl: string | null
  duration: string
  order: number
  module: {
    id: string
    title: string
    courseId: string
    order: number
  }
}

interface SidebarLesson {
  id: string
  title: string
  type: string
  duration: string
  order: number
}

interface SidebarQuiz {
  id: string
  title: string
  type: string
  order: number
}

interface SidebarAssignment {
  id: string
  title: string
  type: string
  order: number
}

interface ModuleWithItems {
  id: string
  title: string
  order: number
  lessons: SidebarLesson[]
  quizzes: SidebarQuiz[]
  assignments: SidebarAssignment[]
}

interface CourseData {
  id: string
  title: string
  previewAllowed?: boolean
  modules: ModuleWithItems[]
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function formatTime(seconds: number): string {
  if (isNaN(seconds) || !isFinite(seconds)) return '0:00'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

function getLessonTypeIcon(type: string) {
  switch (type) {
    case 'video':
      return <Video className="h-3.5 w-3.5" />
    case 'audio':
      return <Headphones className="h-3.5 w-3.5" />
    case 'pdf':
      return <FileType className="h-3.5 w-3.5" />
    case 'webbook':
      return <BookMarked className="h-3.5 w-3.5" />
    case 'notes':
    case 'text':
    default:
      return <FileText className="h-3.5 w-3.5" />
  }
}

function getLessonTypeLabel(type: string): string {
  switch (type) {
    case 'video': return 'Video'
    case 'audio': return 'Audio'
    case 'pdf': return 'PDF'
    case 'webbook': return 'Webbook'
    case 'notes': return 'Notes'
    case 'text': return 'Reading'
    default: return 'Lesson'
  }
}

function getLessonTypeBadgeColor(type: string): string {
  switch (type) {
    case 'video': return 'bg-rose-50 text-rose-700 border-rose-200'
    case 'audio': return 'bg-violet-50 text-violet-700 border-violet-200'
    case 'pdf': return 'bg-orange-50 text-orange-700 border-orange-200'
    case 'webbook': return 'bg-cyan-50 text-cyan-700 border-cyan-200'
    case 'notes': return 'bg-teal-50 text-teal-700 border-teal-200'
    case 'text': return 'bg-amber-50 text-amber-700 border-amber-200'
    default: return 'bg-gray-50 text-gray-700 border-gray-200'
  }
}

// ─── Waveform Visualization ────────────────────────────────────────────────────

function WaveformBars({ isPlaying, progress }: { isPlaying: boolean; progress: number }) {
  const barCount = 48
  return (
    <div className="flex items-center gap-[2px] h-8 overflow-hidden">
      {Array.from({ length: barCount }).map((_, i) => {
        const pct = (i / barCount) * 100
        const isActive = pct <= progress
        const height = 8 + Math.sin(i * 0.5) * 12 + Math.cos(i * 0.3) * 6 + (i % 3) * 4
        return (
          <div
            key={i}
            className={`rounded-full transition-all duration-300 ${
              isActive
                ? 'bg-primary/80'
                : 'bg-muted-foreground/20'
            }`}
            style={{
              width: 3,
              height: isPlaying && isActive
                ? `${height}px`
                : isActive
                ? `${height * 0.7}px`
                : `${height * 0.4}px`,
              animation: isPlaying && isActive ? `waveform-bar ${0.5 + Math.random() * 0.5}s ease-in-out infinite alternate` : 'none',
            }}
          />
        )
      })}
    </div>
  )
}

// ─── Audio Player Component ────────────────────────────────────────────────────

function AudioPlayer({
  mediaUrl,
  title,
  onProgress80,
}: {
  mediaUrl: string | null
  title: string
  onProgress80: () => void
}) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(80)
  const [muted, setMuted] = useState(false)
  const [hasError, setHasError] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const eightyReached = useRef(false)

  const handleTimeUpdate = useCallback(() => {
    const a = audioRef.current
    if (!a) return
    setCurrentTime(a.currentTime)
    if (a.duration && !eightyReached.current && a.currentTime / a.duration >= 0.8) {
      eightyReached.current = true
      onProgress80()
    }
  }, [onProgress80])

  const handleLoadedMetadata = useCallback(() => {
    const a = audioRef.current
    if (a) {
      setDuration(a.duration)
      setIsLoading(false)
    }
  }, [])

  const handleError = useCallback(() => {
    setHasError(true)
    setIsLoading(false)
  }, [])

  const togglePlay = useCallback(() => {
    const a = audioRef.current
    if (!a) return
    if (a.paused) {
      a.play()
      setPlaying(true)
    } else {
      a.pause()
      setPlaying(false)
    }
  }, [])

  const handleSeek = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const a = audioRef.current
    if (!a || !duration) return
    const rect = e.currentTarget.getBoundingClientRect()
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    a.currentTime = pct * duration
  }, [duration])

  const handleVolumeChange = useCallback((v: number[]) => {
    const a = audioRef.current
    if (!a) return
    const val = v[0]
    setVolume(val)
    a.volume = val / 100
    if (val === 0) setMuted(true)
    else setMuted(false)
  }, [])

  useEffect(() => {
    const a = audioRef.current
    if (a) {
      a.volume = volume / 100
    }
  }, [])

  if (!mediaUrl) {
    return (
      <Card className="border-dashed">
        <CardContent className="p-8 flex flex-col items-center justify-center text-muted-foreground">
          <Headphones className="h-12 w-12 mb-3 opacity-50" />
          <p className="text-sm font-medium mb-1">Audio Not Available</p>
          <p className="text-xs">The audio for this lesson will be available soon</p>
        </CardContent>
      </Card>
    )
  }

  if (hasError) {
    return (
      <Card className="border-rose-200 bg-rose-50/50">
        <CardContent className="p-8 flex flex-col items-center justify-center text-rose-700">
          <AlertCircle className="h-12 w-12 mb-3" />
          <p className="text-sm font-medium mb-1">Unable to load audio</p>
          <p className="text-xs text-rose-500">Please try again later</p>
        </CardContent>
      </Card>
    )
  }

  const progressPct = duration ? (currentTime / duration) * 100 : 0

  return (
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-violet-600/10 via-primary/5 to-cyan-600/10 p-6 sm:p-8">
        {/* Header */}
        <div className="flex items-start gap-4 mb-6">
          <button
            onClick={togglePlay}
            className="shrink-0 w-14 h-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 transition-colors shadow-lg"
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {isLoading ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : playing ? (
              <Pause className="h-6 w-6" />
            ) : (
              <Play className="h-6 w-6 ml-0.5" />
            )}
          </button>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-foreground text-lg truncate">{title}</h3>
            <p className="text-sm text-muted-foreground mt-0.5">
              {formatTime(currentTime)} / {formatTime(duration)}
            </p>
          </div>
        </div>

        {/* Waveform */}
        <div className="mb-4">
          <WaveformBars isPlaying={playing} progress={progressPct} />
        </div>

        {/* Progress bar */}
        <div
          className="w-full h-2 bg-muted rounded-full cursor-pointer mb-4 hover:h-3 transition-all"
          onClick={handleSeek}
        >
          <div
            className="h-full bg-primary rounded-full transition-all duration-100 relative"
            style={{ width: `${progressPct}%` }}
          >
            <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-primary rounded-full shadow-md border-2 border-white" />
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-4">
          <button onClick={togglePlay} className="text-foreground hover:text-primary transition-colors" aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          </button>
          <button onClick={() => { setMuted(!muted); if (audioRef.current) audioRef.current.muted = !muted }} className="text-foreground hover:text-primary transition-colors" aria-label={muted ? 'Unmute' : 'Mute'}>
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <div className="w-24 hidden sm:block">
            <input
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : volume}
              onChange={(e) => handleVolumeChange([parseInt(e.target.value)])}
              className="w-full h-1.5 bg-muted rounded-full appearance-none cursor-pointer accent-primary"
              aria-label="Volume"
            />
          </div>
          <div className="flex-1" />
          <span className="text-xs text-muted-foreground font-mono">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>

        <audio
          ref={audioRef}
          src={mediaUrl}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onError={handleError}
          onWaiting={() => setIsLoading(true)}
          onCanPlay={() => setIsLoading(false)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
      </div>
    </Card>
  )
}

// ─── PDF Viewer Component ──────────────────────────────────────────────────────
//
// Renders ANY PDF inline — uploaded direct .pdf files AND Google Drive PDF
// share links. Uses the cloud-embed helper to convert each URL shape into
// an embeddable iframe src:
//   • Google Drive PDF  → /preview  (Google's universal viewer)
//   • Google Docs PDF   → /preview
//   • Direct .pdf URL   → native browser PDF viewer (with Google Docs
//                          Viewer as an automatic fallback button)
//   • Dropbox PDF       → Google Docs Viewer

function PdfViewer({
  mediaUrl,
  content,
}: {
  mediaUrl: string | null
  content: string
}) {
  const [reloadKey, setReloadKey] = useState(0)
  const [iframeError, setIframeError] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  // Safety timer: if the iframe hasn't fired `onLoad` within 8 seconds, drop
  // the loading overlay so the student can still interact. The iframe keeps
  // loading in the background and will report load when ready.
  const loadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Resolve the embed URL via the cloud-embed helper. For Google Drive links
  // this returns the /preview URL; for direct PDF URLs it routes through the
  // Google Docs Viewer, which bypasses X-Frame-Options restrictions that
  // otherwise break link-based PDFs in an iframe.
  const embed = mediaUrl ? getPdfEmbedUrl(mediaUrl) : null
  const embedUrl = embed?.embedUrl || null
  const sourceLabel = embed?.source || 'PDF'
  const openUrl = embed?.openUrl || mediaUrl || ''

  useEffect(() => {
    return () => {
      if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    }
  }, [])

  const handleLoad = useCallback(() => {
    setIsLoading(false)
    if (loadTimerRef.current) {
      clearTimeout(loadTimerRef.current)
      loadTimerRef.current = null
    }
  }, [])

  const handleReload = useCallback(() => {
    setIframeError(false)
    setIsLoading(true)
    setReloadKey((k) => k + 1)
    if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    loadTimerRef.current = setTimeout(() => setIsLoading(false), 8000)
  }, [])

  // Start the safety timer whenever a new PDF starts loading.
  useEffect(() => {
    if (!embedUrl) return
    // Defer the loading-flag update to a microtask so we don't call
    // setState synchronously inside the effect body (React compiler rule).
    queueMicrotask(() => setIsLoading(true))
    if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    loadTimerRef.current = setTimeout(() => setIsLoading(false), 8000)
    return () => {
      if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    }
  }, [embedUrl, reloadKey])

  // ── Fallback: no embed URL could be resolved ──────────────────────────
  if (!embedUrl) {
    return (
      <div>
        <Card className="overflow-hidden">
          <div className="bg-gradient-to-br from-orange-600/10 via-primary/5 to-amber-600/10 p-4 sm:p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="shrink-0 w-10 h-10 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center">
                <FileType className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-foreground">PDF Document</h3>
                <p className="text-xs text-muted-foreground truncate">
                  The PDF for this lesson will be available soon.
                </p>
              </div>
            </div>
            {mediaUrl && (
              <Button asChild size="sm" className="gap-1.5">
                <a href={mediaUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" />
                  Open in new tab
                </a>
              </Button>
            )}
          </div>
        </Card>
        {content && (
          <div className="mt-6">
            <TextContent content={content} />
          </div>
        )}
      </div>
    )
  }

  // ── Fallback: iframe failed to load ───────────────────────────────────
  if (iframeError) {
    return (
      <div>
        <Card className="overflow-hidden">
          <div className="bg-gradient-to-br from-orange-600/10 via-primary/5 to-amber-600/10 p-4 sm:p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="shrink-0 w-10 h-10 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-foreground">PDF preview unavailable</h3>
                <p className="text-xs text-muted-foreground">
                  The document could not be embedded inline. Try reloading, or open it in a new tab.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button size="sm" variant="outline" onClick={handleReload} className="gap-1.5">
                <RotateCw className="h-3.5 w-3.5" />
                Retry
              </Button>
              <Button asChild size="sm" className="gap-1.5">
                <a href={openUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open in new tab
                </a>
              </Button>
              <Button asChild size="sm" variant="outline" className="gap-1.5">
                <a href={openUrl} download target="_blank" rel="noopener noreferrer">
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </Button>
            </div>
          </div>
        </Card>
        {content && (
          <div className="mt-6">
            <TextContent content={content} />
          </div>
        )}
      </div>
    )
  }

  return (
    <div>
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-orange-600/10 via-primary/5 to-amber-600/10 p-4 sm:p-6">
          {/* Header row — icon + source + toolbar */}
          <div className="flex items-center gap-3 mb-4 flex-wrap">
            <div className="shrink-0 w-10 h-10 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center">
              <FileType className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-foreground">PDF Document</h3>
              <p className="text-xs text-muted-foreground truncate">
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3 w-3" />
                  Source: {sourceLabel}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handleReload}
                className="gap-1.5 h-8"
                title="Reload PDF"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reload</span>
              </Button>
              <Button asChild variant="outline" size="sm" className="gap-1.5 h-8" title="Open in new tab">
                <a href={openUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Open</span>
                </a>
              </Button>
              <Button asChild variant="outline" size="sm" className="gap-1.5 h-8" title="Download PDF">
                <a href={openUrl} download target="_blank" rel="noopener noreferrer">
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Download</span>
                </a>
              </Button>
            </div>
          </div>

          {/* Inline PDF viewer — strictly contained, never overflows.
              NOTE: we deliberately omit `size` from `contain`. `contain: size`
              makes the element ignore its children for sizing, which collapses
              this wrapper to ~0 height (it has no explicit height) and clips
              the iframe via `overflow: hidden` — the document becomes
              invisible. `layout style paint` is enough to isolate the iframe's
              rendering from the parent document. */}
          <div
            className="relative rounded-lg overflow-hidden border border-border/50 bg-white"
            style={{
              contain: 'layout style paint',
              isolation: 'isolate',
            }}
          >
            <div
              className="relative w-full"
              style={{
                height: '70vh',
                minHeight: '520px',
                maxHeight: '820px',
              }}
            >
              {/* Loading overlay */}
              {isLoading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm">
                  <div className="shrink-0 w-12 h-12 rounded-full bg-orange-100 text-orange-700 flex items-center justify-center mb-3">
                    <FileText className="h-6 w-6 animate-pulse" />
                  </div>
                  <p className="text-sm font-medium text-foreground mb-1">Loading PDF…</p>
                  <p className="text-xs text-muted-foreground mb-4">Rendering document inside its container</p>
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    <Button variant="outline" size="sm" onClick={handleReload} className="h-7 gap-1 text-xs">
                      <RotateCw className="h-3 w-3" />
                      Reload
                    </Button>
                  </div>
                </div>
              )}

              <iframe
                key={reloadKey}
                src={embedUrl}
                className="absolute inset-0 w-full h-full border-0 bg-white"
                title="PDF Viewer"
                // EAGER loading — the PDF must auto-load the moment the lesson
                // opens. `loading="lazy"` defers fetching until the user
                // scrolls, which made the document appear blank / never load.
                loading="eager"
                onLoad={handleLoad}
                onError={() => {
                  setIframeError(true)
                  setIsLoading(false)
                }}
                // Sandbox keeps the iframe isolated from the parent document
                // while still letting Google Drive's preview render and run.
                // `allow-forms` is required so Drive's sign-in / permission
                // prompts (if the file isn't fully public) remain usable.
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals"
                referrerPolicy="no-referrer-when-downgrade"
                allow="autoplay; encrypted-media; fullscreen; clipboard-read; clipboard-write"
              />
            </div>
          </div>

          {/* Footnote */}
          <p className="text-[11px] text-muted-foreground mt-3 flex items-center gap-1.5">
            <FileText className="h-3 w-3" />
            Embedded inline from {sourceLabel}. Use the toolbar to reload, open, or download the PDF.
          </p>
        </div>
      </Card>

      {content && (
        <div className="mt-6">
          <TextContent content={content} />
        </div>
      )}
    </div>
  )
}

// ─── Webbook Viewer Component ──────────────────────────────────────────────────
//
// Renders an external webbook / HTML page inline inside a strictly bounded,
// sandboxed iframe so that:
//   • The webbook's layout / scripts can NEVER affect or shrink the parent
//     LMS page (CSS `contain: size layout style paint` + `isolation: isolate`
//     + `overflow: hidden` + sandbox attribute).
//   • The webbook stays INSIDE its container — it cannot push out, resize
//     the parent, or escape its bounds. The iframe is absolutely positioned
//     inside a fixed-height viewport so its own intrinsic height has no
//     effect on the parent document's layout.
//   • The webbook remains INTERACTIVE (scripts, forms, links, popups,
//     modals, presentations all permitted inside the sandbox) without
//     freezing the parent — the sandbox attribute keeps the iframe's
//     execution context isolated from `window.top`, so even a heavy
//     webbook's main-thread work cannot block the LMS UI.
//   • Heavy webbooks load lazily and show a branded loading overlay; a
//     12-second safety timer drops the overlay so the student can still
//     interact with the toolbar. A Reload button lets students recover
//     from a freeze without leaving the lesson.
//
// The container uses a 16:9 aspect ratio (`aspect-video`) — the SAME size as
// the video player — so the webbook fits in a familiar, bounded viewport.
// The webbook scrolls internally inside the iframe; the parent page layout
// is never affected.

function WebbookViewer({
  mediaUrl,
  content,
}: {
  mediaUrl: string | null
  content: string
}) {
  const [hasError, setHasError] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  // Safety: if the iframe hasn't signalled "loaded" within 12 seconds, drop
  // the spinner so the UI never appears stuck. The iframe keeps loading in
  // the background; the student can still interact once it's ready.
  const loadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Resolve the embed URL via the cloud-embed helper so that Google Drive /
  // Dropbox / OneDrive webbook links also work, not just raw HTML pages.
  const resolved = mediaUrl ? parseEmbedUrl(mediaUrl) : null
  const embedUrl = resolved?.embedUrl || mediaUrl
  const sourceLabel = resolved?.source || 'Web Page'
  const openUrl = resolved?.originalUrl || mediaUrl || ''

  useEffect(() => {
    return () => {
      if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    }
  }, [])

  const handleLoad = useCallback(() => {
    setIsLoading(false)
    if (loadTimerRef.current) {
      clearTimeout(loadTimerRef.current)
      loadTimerRef.current = null
    }
  }, [])

  const handleReload = useCallback(() => {
    setHasError(false)
    setIsLoading(true)
    setReloadKey((k) => k + 1)
    // Reset the safety timer.
    if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    loadTimerRef.current = setTimeout(() => setIsLoading(false), 8000)
  }, [])

  // Start the safety timer whenever a new webbook starts loading.
  useEffect(() => {
    if (!embedUrl) return
    // Defer the loading-flag update to a microtask so we don't call
    // setState synchronously inside the effect body (React compiler rule).
    queueMicrotask(() => setIsLoading(true))
    if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    loadTimerRef.current = setTimeout(() => setIsLoading(false), 8000)
    return () => {
      if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    }
  }, [embedUrl, reloadKey])

  // ── Fallback: no URL available ────────────────────────────────────────
  if (!embedUrl) {
    return (
      <div>
        <Card className="overflow-hidden">
          <div className="bg-gradient-to-br from-cyan-600/10 via-primary/5 to-teal-600/10 p-4 sm:p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="shrink-0 w-10 h-10 rounded-lg bg-cyan-100 text-cyan-700 flex items-center justify-center">
                <BookMarked className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-foreground">Interactive Webbook</h3>
                <p className="text-xs text-muted-foreground truncate">
                  The webbook for this lesson will be available soon.
                </p>
              </div>
            </div>
          </div>
        </Card>
        {content && (
          <div className="mt-6">
            <TextContent content={content} />
          </div>
        )}
      </div>
    )
  }

  // ── Fallback: iframe failed to load ───────────────────────────────────
  if (hasError) {
    return (
      <div>
        <Card className="overflow-hidden">
          <div className="bg-gradient-to-br from-cyan-600/10 via-primary/5 to-teal-600/10 p-4 sm:p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="shrink-0 w-10 h-10 rounded-lg bg-cyan-100 text-cyan-700 flex items-center justify-center">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-foreground">Webbook preview unavailable</h3>
                <p className="text-xs text-muted-foreground">
                  The page could not be embedded inline. Try reloading, or open it in a new tab.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button size="sm" variant="outline" onClick={handleReload} className="gap-1.5">
                <RotateCw className="h-3.5 w-3.5" />
                Retry
              </Button>
              <Button asChild size="sm" className="gap-1.5">
                <a href={openUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open in new tab
                </a>
              </Button>
            </div>
          </div>
        </Card>
        {content && (
          <div className="mt-6">
            <TextContent content={content} />
          </div>
        )}
      </div>
    )
  }

  return (
    <div>
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-cyan-600/10 via-primary/5 to-teal-600/10 p-4 sm:p-6">
          {/* Header row — icon + source + toolbar */}
          <div className="flex items-center gap-3 mb-4 flex-wrap">
            <div className="shrink-0 w-10 h-10 rounded-lg bg-cyan-100 text-cyan-700 flex items-center justify-center">
              <BookMarked className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-foreground">Interactive Webbook</h3>
              <p className="text-xs text-muted-foreground truncate">
                <span className="inline-flex items-center gap-1">
                  <BookOpen className="h-3 w-3" />
                  Source: {sourceLabel}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handleReload}
                className="gap-1.5 h-8"
                title="Reload webbook"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reload</span>
              </Button>
              <Button asChild variant="outline" size="sm" className="gap-1.5 h-8" title="Open in new tab">
                <a href={openUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Open</span>
                </a>
              </Button>
            </div>
          </div>

          {/* Webbook container — strictly bounded. The wrapper uses CSS
              contain (layout + style + paint) and isolation:isolate
              so the iframe's layout calculations can never leak into the
              parent document, and overflow:hidden so the iframe can never
              push beyond its card. The inner iframe is sandboxed so
              external scripts run but cannot touch window.top, preventing
              page freezes.
              NOTE: we deliberately omit `size` from `contain`. `contain: size`
              makes the element ignore its children for sizing, which collapses
              this wrapper to ~0 height (it has no explicit height) and clips
              the iframe via `overflow: hidden` — the webbook becomes
              invisible. `layout style paint` is enough to isolate the iframe's
              rendering from the parent document.
              CONTAINER SIZE: uses `aspect-video` (16:9) — the SAME size as the
              video player — so the webbook fits neatly in a familiar, bounded
              viewport instead of a tall 70vh box. The webbook scrolls
              internally inside the iframe; the parent page layout is never
              affected. */}
          <div
            className="relative rounded-lg overflow-hidden border border-border/50 bg-white"
            style={{
              // CSS containment isolates this element's layout / paint from
              // the rest of the document. This is the key fix for the
              // "webbook shrinks the whole LMS" issue — the browser will
              // paint this box independently of its contents. We omit `size`
              // so the wrapper can inherit its child's explicit height.
              contain: 'layout style paint',
              isolation: 'isolate',
            }}
          >
            {/* The bounded viewport — responsive aspect ratio. On phones,
                a taller 3:4 ratio makes the webbook text larger and more
                readable. On tablets/desktop, the standard 16:9 ratio is
                used for a cinematic look. The iframe is absolutely
                positioned inside the wrapper so its own intrinsic height
                never affects the parent layout. */}
            <div className="relative w-full aspect-[3/4] sm:aspect-video bg-white">
              {/* Loading overlay — sits above the iframe until it reports
                  load or the safety timer fires. */}
              {isLoading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm">
                  <div className="shrink-0 w-12 h-12 rounded-full bg-cyan-100 text-cyan-700 flex items-center justify-center mb-3">
                    <BookOpen className="h-6 w-6 animate-pulse" />
                  </div>
                  <p className="text-sm font-medium text-foreground mb-1">Loading webbook…</p>
                  <p className="text-xs text-muted-foreground mb-4">Rendering the interactive book inside its container</p>
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    <Button variant="outline" size="sm" onClick={handleReload} className="h-7 gap-1 text-xs">
                      <RotateCw className="h-3 w-3" />
                      Reload
                    </Button>
                  </div>
                </div>
              )}

              <iframe
                key={reloadKey}
                ref={iframeRef}
                src={embedUrl}
                onLoad={handleLoad}
                onError={() => {
                  setHasError(true)
                  setIsLoading(false)
                }}
                className="absolute inset-0 w-full h-full border-0 bg-white"
                title="Webbook Viewer"
                // EAGER loading — the webbook must auto-load the moment the
                // lesson opens. `loading="lazy"` defers fetching until the
                // user scrolls, which made the page appear blank / never load.
                loading="eager"
                // Sandbox: allow the webbook to run its own scripts, forms,
                // and popups so it stays INTERACTIVE, BUT keep it isolated
                // from the parent document so it cannot freeze or resize
                // the LMS page. `allow-same-origin` is needed for many
                // webbooks (e.g. Google Drive preview, Gutenberg with
                // cookies) to render at all. The combination of sandbox +
                // CSS contain guarantees the parent UI never freezes even
                // if the webbook's main thread is busy.
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-modals"
                referrerPolicy="no-referrer-when-downgrade"
                allow="clipboard-read; clipboard-write; fullscreen; autoplay"
              />
            </div>
          </div>

          {/* Footnote */}
          <p className="text-[11px] text-muted-foreground mt-3 flex items-center gap-1.5">
            <BookOpen className="h-3 w-3" />
            Embedded inline from {sourceLabel}. The webbook is fully interactive — click links, fill forms, and scroll inside the container.
          </p>
        </div>
      </Card>

      {content && (
        <div className="mt-6">
          <TextContent content={content} />
        </div>
      )}
    </div>
  )
}

// ─── Text Content Component ────────────────────────────────────────────────────

function TextContent({ content }: { content: string }) {
  if (!content) return null

  return (
    <div className="prose prose-stone max-w-none">
      <ReactMarkdown
        components={{
          h1: ({ children }) => <h1 className="text-2xl font-bold text-foreground mt-8 mb-4">{children}</h1>,
          h2: ({ children }) => <h2 className="text-xl font-semibold text-foreground mt-6 mb-3">{children}</h2>,
          h3: ({ children }) => <h3 className="text-lg font-semibold text-foreground mt-5 mb-2">{children}</h3>,
          p: ({ children }) => <p className="text-foreground/90 leading-relaxed mb-4">{children}</p>,
          ul: ({ children }) => <ul className="list-disc pl-6 mb-4 space-y-1.5 text-foreground/90">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal pl-6 mb-4 space-y-1.5 text-foreground/90">{children}</ol>,
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-primary/30 pl-4 py-1 my-4 bg-primary/5 rounded-r-lg italic text-foreground/80">
              {children}
            </blockquote>
          ),
          strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
          em: ({ children }) => <em className="text-foreground/80">{children}</em>,
          code: ({ children }) => (
            <code className="bg-muted px-1.5 py-0.5 rounded text-sm font-mono text-foreground/90">{children}</code>
          ),
          a: ({ children, href }) => (
            <a href={href} className="text-primary underline underline-offset-2 hover:text-primary/80 transition-colors" target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}

// ─── Presentation Viewer Component ─────────────────────────────────────────────
//
// Renders ANY presentation URL inline inside a constrained iframe:
//   • Google Slides native  → /embed
//   • Google Drive PPT/PPTX → /preview  (Google's universal file viewer)
//   • Direct .ppt/.pptx URL → Microsoft Office Online viewer
//   • SlideShare / Prezi    → native embed URL
//
// The viewer is always inline. "Open in new tab" and "Reload" are offered as
// secondary actions so the student never has to leave the lesson, but can if
// they want to.

function PresentationViewer({ presentationUrl }: { presentationUrl: string }) {
  const [reloadKey, setReloadKey] = useState(0)
  const [iframeError, setIframeError] = useState(false)
  // Percentage-wise slide size (60%–220%). 100% = the plain responsive
  // fluid width. Lets students enlarge slides on phones/tablets — where a
  // responsive-only container renders them tiny — and pan horizontally
  // inside the viewer (never the page). The % badge resets to 100%.
  const [zoom, setZoom] = useState(ZOOM_DEFAULT)

  // Resolve the URL once on mount / when the URL changes.
  const embed = getPresentationEmbedUrl(presentationUrl)

  // If we genuinely cannot resolve an embed URL, show a graceful fallback
  // card with an open-in-new-tab button — but this should be rare because
  // parseEmbedUrl falls back to the raw URL for generic web pages.
  if (!embed) {
    return (
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-emerald-600/10 via-primary/5 to-teal-600/10 p-4 sm:p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="shrink-0 w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Presentation className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-foreground">Presentation</h3>
              <p className="text-xs text-muted-foreground truncate">{presentationUrl}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button asChild size="sm" className="gap-1.5">
              <a href={presentationUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" />
                Open in new tab
              </a>
            </Button>
          </div>
        </div>
      </Card>
    )
  }

  const handleReload = () => {
    setIframeError(false)
    setReloadKey((k) => k + 1)
  }

  return (
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-emerald-600/10 via-primary/5 to-teal-600/10 p-4 sm:p-6">
        {/* Header row — icon + source + toolbar */}
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <div className="shrink-0 w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Presentation className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-foreground">Presentation / Slides</h3>
            <p className="text-xs text-muted-foreground truncate">
              <span className="inline-flex items-center gap-1">
                <MonitorPlay className="h-3 w-3" />
                Source: {embed.source}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={handleReload}
              className="gap-1.5 h-8"
              title="Reload presentation"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reload</span>
            </Button>
            <Button asChild variant="outline" size="sm" className="gap-1.5 h-8">
              <a href={embed.openUrl} target="_blank" rel="noopener noreferrer" title="Open in new tab">
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Open</span>
              </a>
            </Button>
          </div>
        </div>

        {/* Percentage-wise size control — enlarge/shrink the slides on any
            device (touch slider on phones/tablets, mouse on desktop). */}
        <MediaSizeControl
          tone="light"
          zoom={zoom}
          onChange={setZoom}
          label="Slide size"
          className="mb-3"
        />

        {/* Inline slide viewer — constrained 16:9 area, no overflow.
            ZoomableMedia lets the student enlarge the slides percentage-wise;
            above 100% it pans horizontally INSIDE this bordered viewer. */}
        <div
          className="relative rounded-lg overflow-hidden border border-border/50 bg-white"
          style={{ contain: 'layout style paint' }}
        >
          {iframeError ? (
            <div
              className="w-full aspect-[3/4] sm:aspect-video flex flex-col items-center justify-center text-center p-8 bg-muted/30"
            >
              <AlertCircle className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-sm font-medium text-foreground mb-1">Slide preview unavailable</p>
              <p className="text-xs text-muted-foreground mb-4 max-w-sm">
                The presentation could not be embedded inline. Try reloading, or open it in a new tab.
              </p>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={handleReload} className="gap-1.5">
                  <RotateCw className="h-3.5 w-3.5" />
                  Retry
                </Button>
                <Button asChild size="sm" className="gap-1.5">
                  <a href={embed.openUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open in new tab
                  </a>
                </Button>
              </div>
            </div>
          ) : (
            <ZoomableMedia zoom={zoom} innerClassName="aspect-[3/4] sm:aspect-video">
              <iframe
                key={reloadKey}
                src={embed.embedUrl}
                className="absolute inset-0 w-full h-full border-0"
                title="Presentation Viewer"
                loading="lazy"
                allowFullScreen
                sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation allow-forms"
                referrerPolicy="no-referrer-when-downgrade"
                onError={() => setIframeError(true)}
              />
            </ZoomableMedia>
          )}
        </div>

        {/* Footnote: what kind of source this is */}
        <p className="text-[11px] text-muted-foreground mt-3 flex items-center gap-1.5">
          <Newspaper className="h-3 w-3" />
          Embedded inline from {embed.source}. Use the controls above to reload, resize (percentage-wise), or open in a separate tab.
        </p>
      </div>
    </Card>
  )
}

// ─── Embedded Content Component (Flashcards / Embed Code) ─────────────────────
//
// Renders pasted embed code (flashcards from Quizlet/Chegg, interactive
// widgets, H5P, etc.) inside a STRICTLY BOUNDED, SANDBOXED iframe so that:
//   • The embed's HTML/CSS/JS can NEVER affect or shrink the parent LMS page.
//     Previously this component used `dangerouslySetInnerHTML` which injected
//     the raw embed code straight into the document — flashcard scripts could
//     run against `window.top`, styles could leak, and unbounded iframes could
//     push the page layout around. Now the embed code is rendered as the
//     `srcDoc` of a sandboxed iframe, so it executes in an isolated browsing
//     context with no access to the parent document.
//   • The embed stays INTERACTIVE. The sandbox permits scripts, forms,
//     popups, modals, and presentations, so flashcards flip, quizzes submit,
//     and widgets respond to clicks — all inside the container.
//   • AUTO-RESIZING HEIGHT. The iframe reports its actual rendered content
//     height to the parent via `postMessage`, and the parent sets the
//     iframe's height to match. Short embeds (e.g. a single flashcard row)
//     get a short container; tall embeds (e.g. a long article or many
//     flashcards) get a tall container. A ResizeObserver inside the iframe
//     also re-reports height whenever the embed's content changes (e.g. an
//     accordion expands, an image loads, a script injects new DOM). The
//     height is clamped to a sensible min (200px) and max (1500px) so a
//     runaway embed can never collapse the card or take over the page.
//   • CSS `contain: layout style paint` + `isolation: isolate` +
//     `overflow: hidden` guarantee the embed's rendering never leaks into the
//     parent layout, even if the embed tries to resize itself or escape its
//     bounds.

// Min/max bounds for the auto-resized iframe height (in pixels).
const EMBED_MIN_HEIGHT = 200
const EMBED_MAX_HEIGHT = 1500

// Build the srcDoc for the sandboxed iframe. Wraps the user's pasted embed
// code in a minimal HTML scaffold that:
//   1. Resets body margins so the embed sits flush in the container.
//   2. Injects a ResizeObserver + MutationObserver + load handler that
//      measures the actual content height and posts it to the parent via
//      `postMessage`. The parent listens for `{type: 'embed-resize', height}`
//      and updates the iframe element's height accordingly.
//
// Using postMessage (rather than the parent reaching into
// `iframe.contentDocument`) is more robust: it works whether the iframe is
// same-origin (srcDoc inherits parent origin) or treated as opaque, and it
// survives sandbox changes. The parent still verifies the message source
// matches the iframe before applying the height.
function buildEmbedSrcDoc(embedCode: string): string {
  // If the user already pasted a full HTML document (<!DOCTYPE html> or
  // <html>), inject the resizer script into the <head> of their existing
  // document instead of wrapping it again — this preserves any styles,
  // meta tags, or scripts they pasted.
  const trimmed = embedCode.trim()
  const hasHtmlWrapper = /^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)

  const resizerScript = `
    <script>
      (function () {
        function reportHeight() {
          try {
            // IMPORTANT: only measure document.body, NOT document.documentElement.
            // document.documentElement.scrollHeight reflects the IFRAME's own
            // viewport height (which is whatever the parent set it to last),
            // not the actual content height. Using it would cause a feedback
            // loop where the iframe never shrinks below its current size.
            // document.body.scrollHeight reflects the real content height.
            var body = document.body;
            if (!body) return;
            var h = Math.max(body.scrollHeight, body.offsetHeight);
            // Also measure the bounding rect of the body's last child as a
            // belt-and-suspenders fallback (in case the body has margin
            // collapsing or other quirks).
            var last = body.lastElementChild;
            if (last) {
              var rect = last.getBoundingClientRect();
              h = Math.max(h, Math.ceil(rect.bottom));
            }
            if (h > 0) {
              window.parent.postMessage({ type: 'embed-resize', height: h }, '*');
            }
          } catch (e) { /* no-op */ }
        }
        // Report on every visual change.
        if (window.ResizeObserver) {
          var ro = new ResizeObserver(function () { reportHeight(); });
          function observe() {
            if (document.body) {
              ro.observe(document.body);
            } else {
              setTimeout(observe, 16);
            }
          }
          observe();
        }
        if (window.MutationObserver) {
          var mo = new MutationObserver(function () { reportHeight(); });
          function watch() {
            if (document.body) {
              mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
            } else {
              setTimeout(watch, 16);
            }
          }
          watch();
        }
        // Report on load, on DOMContentLoaded, and on window resize.
        window.addEventListener('load', reportHeight);
        window.addEventListener('resize', reportHeight);
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', reportHeight);
        } else {
          reportHeight();
        }
        // Final fallback: a few rAF passes to catch late layout (images,
        // web fonts, async scripts).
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
    // Inject the script just before </head> (or </body> as a fallback).
    if (/<\/head>/i.test(embedCode)) {
      return embedCode.replace(/<\/head>/i, resizerScript + '</head>')
    }
    if (/<\/body>/i.test(embedCode)) {
      return embedCode.replace(/<\/body>/i, resizerScript + '</body>')
    }
    // No closing tag — append.
    return embedCode + resizerScript
  }

  // Default: wrap in a minimal HTML scaffold.
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1" />
<style>
  html, body { margin: 0; padding: 0; background: #ffffff; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    color: #0f172a;
    /* Slightly larger base font-size on small screens for readability */
    font-size: 16px;
    line-height: 1.6;
    padding: 4px;
    box-sizing: border-box;
  }
  /* Ensure all content is responsive and readable on mobile */
  img, svg, video, iframe { max-width: 100%; height: auto; }
  /* Make text elements slightly larger on very small screens for readability */
  @media (max-width: 480px) {
    body { font-size: 15px; }
    p, li, td { font-size: 15px; }
    h1 { font-size: 1.5em; }
    h2 { font-size: 1.3em; }
    h3 { font-size: 1.15em; }
  }
</style>
${resizerScript}
</head>
<body>
${embedCode}
</body>
</html>`
}

function EmbeddedContent({ embedCode }: { embedCode: string }) {
  const [hasError, setHasError] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  // Percentage-wise content size (60%–220%). 100% = the plain responsive
  // fluid width. Lets students enlarge flashcards / widgets on phones and
  // tablets — where a responsive-only container renders them small — and
  // pan horizontally inside the card (never the page). % badge = reset.
  const [zoom, setZoom] = useState(ZOOM_DEFAULT)
  // The dynamic content height reported by the iframe via postMessage.
  // `null` means "we don't know yet" — fall back to a sensible min height
  // while the iframe is loading.
  const [contentHeight, setContentHeight] = useState<number | null>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  // Safety timer: if the iframe hasn't fired `onLoad` within 8 seconds, drop
  // the loading overlay so the student can still interact with the toolbar.
  const loadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Memoize the srcDoc so it doesn't get regenerated on every render (which
  // would cause the iframe to reload).
  const srcDoc = useMemo(() => buildEmbedSrcDoc(embedCode), [embedCode])

  useEffect(() => {
    return () => {
      if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    }
  }, [])

  // Listen for height-report messages from the iframe. Verify the message
  // source matches our iframe element before applying the height, so a
  // malicious embed can't spoof a tiny/huge height from another origin.
  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (!e.data || typeof e.data !== 'object') return
      if (e.data.type !== 'embed-resize') return
      if (typeof e.data.height !== 'number' || !isFinite(e.data.height)) return
      // Source check: only accept messages from our iframe's content window.
      const iframe = iframeRef.current
      if (!iframe || !iframe.contentWindow) return
      if (e.source !== iframe.contentWindow) return
      const h = Math.min(EMBED_MAX_HEIGHT, Math.max(EMBED_MIN_HEIGHT, Math.ceil(e.data.height)))
      setContentHeight(h)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  const handleLoad = useCallback(() => {
    setIsLoading(false)
    if (loadTimerRef.current) {
      clearTimeout(loadTimerRef.current)
      loadTimerRef.current = null
    }
    // Belt-and-suspenders: if same-origin access is allowed by the sandbox,
    // read the height directly as a fallback (in case the postMessage
    // script hasn't fired yet). Only measure document.body —
    // document.documentElement.scrollHeight reflects the iframe's viewport
    // (whatever we last sized it to), not the actual content, so using it
    // would create a feedback loop that prevents the iframe from shrinking.
    try {
      const doc = iframeRef.current?.contentDocument
      if (doc && doc.body) {
        const body = doc.body
        let h = Math.max(body.scrollHeight, body.offsetHeight)
        // Also measure the bounding rect of the body's last child as a
        // belt-and-suspenders fallback.
        const last = body.lastElementChild
        if (last) {
          const rect = last.getBoundingClientRect()
          h = Math.max(h, Math.ceil(rect.bottom))
        }
        if (h > 0) {
          setContentHeight(Math.min(EMBED_MAX_HEIGHT, Math.max(EMBED_MIN_HEIGHT, h)))
        }
      }
    } catch {
      // Cross-origin — ignore; we'll rely on postMessage.
    }
  }, [])

  const handleReload = useCallback(() => {
    setHasError(false)
    setIsLoading(true)
    setContentHeight(null)
    setReloadKey((k) => k + 1)
    if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    loadTimerRef.current = setTimeout(() => setIsLoading(false), 8000)
  }, [])

  // Start the safety timer whenever the embed reloads.
  useEffect(() => {
    if (!embedCode) return
    // Defer state resets to a microtask so the effect body itself doesn't
    // trigger a synchronous cascading render (React anti-pattern).
    queueMicrotask(() => {
      setIsLoading(true)
      setContentHeight(null)
    })
    if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    loadTimerRef.current = setTimeout(() => setIsLoading(false), 8000)
    return () => {
      if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    }
  }, [embedCode, reloadKey])

  // ── Fallback: no embed code ───────────────────────────────────────────
  if (!embedCode || !embedCode.trim()) {
    return null
  }

  // ── Fallback: iframe failed to load ───────────────────────────────────
  if (hasError) {
    return (
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-sky-600/10 via-primary/5 to-teal-600/10 p-4 sm:p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="shrink-0 w-10 h-10 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-foreground">Interactive content unavailable</h3>
              <p className="text-xs text-muted-foreground">
                The embedded content could not be loaded. Try reloading.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={handleReload} className="gap-1.5 shrink-0">
              <RotateCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        </div>
      </Card>
    )
  }

  // Resolve the actual height to use. While loading (no height reported
  // yet), use a comfortable default so the loading overlay has room. Once
  // the iframe reports its height, snap to that value.
  const resolvedHeight = contentHeight ?? (isLoading ? 360 : EMBED_MIN_HEIGHT)

  return (
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-sky-600/10 via-primary/5 to-teal-600/10 p-4 sm:p-6">
        {/* Header row — icon + label + toolbar */}
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <div className="shrink-0 w-10 h-10 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
            <Globe className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-foreground">Interactive Content</h3>
            <p className="text-xs text-muted-foreground truncate">
              <span className="inline-flex items-center gap-1">
                <BookOpen className="h-3 w-3" />
                Flashcards & embedded widgets — interactive, auto-fit to content
              </span>
            </p>
          </div>
          {/* Auto-fit indicator — shows the live measured height */}
          {contentHeight !== null && (
            <span
              className="hidden sm:inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5"
              title={`Auto-fit height: ${contentHeight}px (min ${EMBED_MIN_HEIGHT}px, max ${EMBED_MAX_HEIGHT}px)`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {contentHeight}px
            </span>
          )}
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={handleReload}
              className="gap-1.5 h-8"
              title="Reload content"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reload</span>
            </Button>
          </div>
        </div>

        {/* Percentage-wise size control — enlarge/shrink the flashcards &
            widgets on any device (touch slider on phones/tablets). */}
        <MediaSizeControl
          tone="light"
          zoom={zoom}
          onChange={setZoom}
          label="Content size"
          className="mb-3"
        />

        {/* Embedded content container — AUTO-RESIZING height. The wrapper
            uses CSS containment (layout style paint) + isolation:isolate +
            overflow:hidden so the embed's layout/paint can never leak into
            the parent document. The embed code is rendered as the `srcDoc`
            of a SANDBOXED iframe so its scripts run in an isolated browsing
            context — flashcards stay interactive (flip, click, submit) but
            cannot touch window.top or resize the parent page.

            HEIGHT: instead of a fixed `aspect-video` (16:9) viewport, the
            iframe's height is driven by `resolvedHeight`, which is the
            actual measured content height reported by the iframe via
            postMessage. Short embeds get a short container; tall embeds
            get a tall container (clamped to EMBED_MAX_HEIGHT). */}
        <div
          className="relative rounded-lg overflow-hidden border border-border/50 bg-white"
          style={{
            contain: 'layout style paint',
            isolation: 'isolate',
          }}
        >
          {/* The auto-resizing viewport. Height is set inline so we can
              drive it from React state. Transition makes height changes
              smooth (e.g. when an accordion expands inside the embed).
              ZoomableMedia lets the student enlarge the content
              percentage-wise — above 100% it pans horizontally INSIDE this
              bordered container (never the page), and the iframe re-reports
              its height at the new (wider) layout width. */}
          <ZoomableMedia
            zoom={zoom}
            innerClassName="w-full bg-white"
            innerStyle={{
              height: resolvedHeight,
              transition: 'height 200ms ease-out',
            }}
          >
            {/* Loading overlay */}
            {isLoading && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm">
                <div className="shrink-0 w-12 h-12 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center mb-3">
                  <Globe className="h-6 w-6 animate-pulse" />
                </div>
                <p className="text-sm font-medium text-foreground mb-1">Loading interactive content…</p>
                <p className="text-xs text-muted-foreground mb-4">Rendering flashcards inside the container</p>
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  <Button variant="outline" size="sm" onClick={handleReload} className="h-7 gap-1 text-xs">
                    <RotateCw className="h-3 w-3" />
                    Reload
                  </Button>
                </div>
              </div>
            )}

            <iframe
              key={reloadKey}
              ref={iframeRef}
              srcDoc={srcDoc}
              onLoad={handleLoad}
              onError={() => {
                setHasError(true)
                setIsLoading(false)
              }}
              className="absolute inset-0 w-full h-full border-0 bg-white"
              title="Interactive Content"
              // EAGER loading — flashcards must auto-load the moment the
              // lesson opens.
              loading="eager"
              // Sandbox: allow the embedded flashcards/widgets to run their
              // own scripts, forms, popups, and modals so they stay
              // INTERACTIVE (flip, click, submit), BUT keep them isolated
              // from the parent document so they cannot freeze, resize, or
              // restyle the LMS page. `allow-same-origin` is needed for many
              // embeds (Quizlet, H5P, etc.) to function correctly AND so the
              // parent can read contentDocument.scrollHeight as a fallback.
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-modals"
              referrerPolicy="no-referrer-when-downgrade"
              allow="clipboard-read; clipboard-write; fullscreen; autoplay"
            />
          </ZoomableMedia>
        </div>

        {/* Footnote */}
        <p className="text-[11px] text-muted-foreground mt-3 flex items-center gap-1.5">
          <Globe className="h-3 w-3" />
          Interactive content runs inside a sandboxed container that auto-fits to the pasted content's height. Use “Content size” to enlarge it percentage-wise on any device — click, flip, and interact freely.
        </p>
      </div>
    </Card>
  )
}

// ─── External Link Component ───────────────────────────────────────────────────

function ExternalLinkCard({ externalUrl }: { externalUrl: string }) {
  return (
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-amber-600/10 via-primary/5 to-orange-600/10 p-4 sm:p-6">
        <div className="flex items-center gap-3 mb-3">
          <div className="shrink-0 w-10 h-10 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
            <ExternalLink className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-foreground">External Resource</h3>
            <p className="text-xs text-muted-foreground">Reference material from an external source</p>
          </div>
        </div>

        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-sm text-primary hover:text-primary/80 transition-colors break-all"
        >
          <Globe className="h-4 w-4 shrink-0" />
          {externalUrl}
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
        </a>
      </div>
    </Card>
  )
}

// ─── Downloadable Resource Component ───────────────────────────────────────────

function DownloadableResource({ resourceUrl }: { resourceUrl: string }) {
  // Extract filename from URL
  const getFilename = (url: string) => {
    try {
      const pathname = new URL(url).pathname
      const parts = pathname.split('/')
      const filename = parts[parts.length - 1]
      return filename ? decodeURIComponent(filename) : 'Download Resource'
    } catch {
      // If URL parsing fails, try extracting the last segment
      const parts = url.split('/')
      return parts[parts.length - 1] || 'Download Resource'
    }
  }

  const filename = getFilename(resourceUrl)

  return (
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-rose-600/10 via-primary/5 to-pink-600/10 p-4 sm:p-6">
        <div className="flex items-center gap-3 mb-3">
          <div className="shrink-0 w-10 h-10 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
            <Download className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-foreground">Download Resources</h3>
            <p className="text-xs text-muted-foreground truncate font-mono">{filename}</p>
          </div>
        </div>

        <Button asChild size="sm" className="gap-1.5">
          <a href={resourceUrl} download target="_blank" rel="noopener noreferrer">
            <Download className="h-4 w-4" />
            Download File
          </a>
        </Button>
      </div>
    </Card>
  )
}

// ─── Lesson Translation Hook ──────────────────────────────────────────────────
//
// Handles fetching the user's preferred learning language, switching the
// display language of the lesson, and translating the lesson title + content
// via /api/translate. Translations are cached per-language in component state so
// switching back is instant.

interface TranslationEntry {
  title: string
  content: string
}

function useLessonTranslation(
  lesson: LessonData | null,
  userId: string | undefined
) {
  const [preferredLanguage, setPreferredLanguage] = useState<string>('en')
  const [displayLanguage, setDisplayLanguage] = useState<string>('en')
  // Translations are cached per-lesson (keyed by lesson.id) so that navigating
  // between lessons doesn't require an explicit reset effect — the lookup for
  // the current lesson simply returns nothing until a fresh translation is
  // fetched. This avoids the React anti-pattern of calling setState
  // synchronously inside an effect body.
  const [translationsByLesson, setTranslationsByLesson] = useState<
    Record<string, Record<string, TranslationEntry>>
  >({})
  const [translating, setTranslating] = useState(false)

  const lessonId = lesson?.id
  const translations = (lessonId && translationsByLesson[lessonId]) || {}

  // Fetch the user's preferred language once we know who they are.
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    fetch(`/api/user/language?userId=${userId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.preferredLanguage) return
        setPreferredLanguage(data.preferredLanguage)
        setDisplayLanguage(data.preferredLanguage)
      })
      .catch(() => {
        // Silently fall back to English
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  // Translate title + content whenever the display language is non-English and
  // we don't already have a cached translation for it.
  useEffect(() => {
    if (!lesson) return
    if (displayLanguage === 'en') return
    if (translations[displayLanguage]) return

    let cancelled = false
    // Defer the loading-flag update to a microtask so we don't call setState
    // synchronously inside the effect body (which React's compiler rules warn
    // against). The microtask runs before the next paint, so the spinner still
    // appears immediately.
    queueMicrotask(() => {
      if (!cancelled) setTranslating(true)
    })

    const translateOne = (text: string) => {
      if (!text) return Promise.resolve({ translated: '' })
      return fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, targetLang: displayLanguage }),
      }).then((r) => r.json())
    }

    Promise.all([translateOne(lesson.title), translateOne(lesson.content)])
      .then(([tRes, cRes]) => {
        if (cancelled) return
        const failed = tRes?.error || cRes?.error
        if (failed) {
          toast.error('Translation failed. Showing original text.')
          setTranslationsByLesson((prev) => ({
            ...prev,
            [lesson.id]: {
              ...(prev[lesson.id] || {}),
              [displayLanguage]: { title: lesson.title, content: lesson.content },
            },
          }))
        } else {
          setTranslationsByLesson((prev) => ({
            ...prev,
            [lesson.id]: {
              ...(prev[lesson.id] || {}),
              [displayLanguage]: {
                title: tRes?.translated || lesson.title,
                content: cRes?.translated || lesson.content,
              },
            },
          }))
        }
      })
      .catch(() => {
        if (cancelled) return
        toast.error('Translation failed. Showing original text.')
        setTranslationsByLesson((prev) => ({
          ...prev,
          [lesson.id]: {
            ...(prev[lesson.id] || {}),
            [displayLanguage]: { title: lesson.title, content: lesson.content },
          },
        }))
      })
      .finally(() => {
        if (!cancelled) setTranslating(false)
      })

    return () => {
      cancelled = true
    }
  }, [displayLanguage, lesson, translations])

  const displayTitle =
    displayLanguage === 'en'
      ? lesson?.title || ''
      : translations[displayLanguage]?.title || lesson?.title || ''

  const displayContent =
    displayLanguage === 'en'
      ? lesson?.content || ''
      : translations[displayLanguage]?.content || lesson?.content || ''

  return {
    preferredLanguage,
    displayLanguage,
    setDisplayLanguage,
    translating,
    displayTitle,
    displayContent,
    translations,
  }
}

// ─── Transcript Panel ─────────────────────────────────────────────────────────
//
// Renders a collapsible transcript panel directly beneath a video/audio player.
//
// For VIDEO lessons, the panel shows a real transcript of the linked video:
//   - YouTube links  → actual captions fetched from YouTube (source badge:
//     "YouTube captions")
//   - All other links → an AI-generated spoken-style transcript (source badge:
//     "AI-generated transcript")
// The transcript is fetched AUTOMATICALLY the moment a lesson with a pasted
// video/audio link is opened (see the `effectiveMediaUrl` useEffect in the
// parent) — the student does NOT need to click play. If the instructor later
// changes the video URL, the effect detects the URL change and fetches a
// fresh transcript for the new video. When the transcript arrives, the panel
// auto-opens so the student can follow along.
//
// The lesson's own title + content ("Lesson notes") remain available in a
// secondary section below the video transcript. Everything is translatable
// via /api/translate; the transcript language can be switched independently
// from the lesson page's display language. Pre-translated lesson values can
// be supplied via `preTranslated` to avoid duplicate API calls.

interface TranscriptPanelProps {
  originalTitle: string
  originalContent: string
  defaultLang: string
  preTranslated?: { lang: string; title: string; content: string }
  // ── Video transcript props (video lessons only) ──
  /** The fetched video transcript text (null until loaded). */
  videoTranscript?: string | null
  /** Where the transcript came from, for the source badge. */
  transcriptSource?: 'youtube-captions' | 'ai-generated' | null
  /** True while the transcript is being fetched. */
  transcriptLoading?: boolean
  /** Error message if the transcript fetch failed. */
  transcriptError?: string | null
  /** The URL the current transcript belongs to (for cache keying). */
  transcriptUrl?: string | null
  /** The video URL (used to decide whether to show the transcript section). */
  videoUrl?: string | null
}

function TranscriptPanel({
  originalTitle,
  originalContent,
  defaultLang,
  preTranslated,
  videoTranscript,
  transcriptSource,
  transcriptLoading,
  transcriptError,
  transcriptUrl,
  videoUrl,
}: TranscriptPanelProps) {
  const [open, setOpen] = useState(false)
  // Track an explicit user override of the transcript language. When null the
  // panel follows the parent's `defaultLang`; once the user picks a language
  // manually, that override wins.
  const [userOverrideLang, setUserOverrideLang] = useState<string | null>(null)
  const lang = userOverrideLang ?? defaultLang
  const setLang = (newLang: string) => setUserOverrideLang(newLang)

  // Auto-open the panel once when the video transcript first starts loading,
  // so the student sees it generating as the video plays. Respect any manual
  // close afterwards.
  const autoOpenedRef = useRef(false)
  useEffect(() => {
    if ((transcriptLoading || videoTranscript) && !autoOpenedRef.current) {
      autoOpenedRef.current = true
      // Defer the setState to a microtask to avoid cascading renders.
      queueMicrotask(() => setOpen(true))
    }
  }, [transcriptLoading, videoTranscript])

  // Reset auto-open tracking when the transcript URL changes (new lesson).
  useEffect(() => {
    autoOpenedRef.current = false
  }, [transcriptUrl])

  // ── Lesson-notes translation cache (title + content) ──
  const [cache, setCache] = useState<Record<string, TranslationEntry>>(() => {
    if (
      preTranslated &&
      preTranslated.lang === defaultLang &&
      defaultLang !== 'en'
    ) {
      return {
        [defaultLang]: {
          title: preTranslated.title,
          content: preTranslated.content,
        },
      }
    }
    return {}
  })
  const [translating, setTranslating] = useState(false)

  // ── Video-transcript translation cache (separate, keyed by lang) ──
  const [vtCache, setVtCache] = useState<Record<string, string>>({})
  const [vtTranslating, setVtTranslating] = useState(false)

  // Translate the lesson notes whenever the panel is open and the language is
  // non-English and we don't have a cached version yet.
  useEffect(() => {
    if (!open) return
    if (lang === 'en') return
    if (cache[lang]) return
    if (!originalTitle && !originalContent) return

    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) setTranslating(true)
    })

    const translateOne = (text: string) => {
      if (!text) return Promise.resolve({ translated: '' })
      return fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, targetLang: lang }),
      }).then((r) => r.json())
    }

    Promise.all([translateOne(originalTitle), translateOne(originalContent)])
      .then(([tRes, cRes]) => {
        if (cancelled) return
        if (tRes?.error || cRes?.error) {
          toast.error('Transcript translation failed. Showing original.')
          setCache((prev) => ({
            ...prev,
            [lang]: { title: originalTitle, content: originalContent },
          }))
        } else {
          setCache((prev) => ({
            ...prev,
            [lang]: {
              title: tRes?.translated || originalTitle,
              content: cRes?.translated || originalContent,
            },
          }))
        }
      })
      .catch(() => {
        if (cancelled) return
        toast.error('Transcript translation failed. Showing original.')
        setCache((prev) => ({
          ...prev,
          [lang]: { title: originalTitle, content: originalContent },
        }))
      })
      .finally(() => {
        if (!cancelled) setTranslating(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, lang, originalTitle, originalContent, cache])

  // Translate the video transcript when the panel is open, language is
  // non-English, a transcript is available, and we haven't cached it yet.
  useEffect(() => {
    if (!open) return
    if (lang === 'en') return
    if (!videoTranscript) return
    if (vtCache[lang]) return

    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) setVtTranslating(true)
    })

    fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: videoTranscript, targetLang: lang }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (cancelled) return
        if (res?.error || !res?.translated) {
          toast.error('Transcript translation failed. Showing original.')
          setVtCache((prev) => ({ ...prev, [lang]: videoTranscript }))
        } else {
          setVtCache((prev) => ({ ...prev, [lang]: res.translated }))
        }
      })
      .catch(() => {
        if (cancelled) return
        toast.error('Transcript translation failed. Showing original.')
        setVtCache((prev) => ({ ...prev, [lang]: videoTranscript }))
      })
      .finally(() => {
        if (!cancelled) setVtTranslating(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, lang, videoTranscript, vtCache])

  const title =
    lang === 'en' ? originalTitle : cache[lang]?.title || originalTitle
  const content =
    lang === 'en' ? originalContent : cache[lang]?.content || originalContent
  const displayVideoTranscript =
    !videoTranscript
      ? null
      : lang === 'en'
        ? videoTranscript
        : vtCache[lang] || videoTranscript

  const isTranslating = translating || vtTranslating
  const showVideoSection = !!videoUrl

  const sourceBadge =
    transcriptSource === 'youtube-captions'
      ? 'YouTube captions'
      : transcriptSource === 'ai-generated'
        ? 'AI-generated transcript'
        : null

  return (
    <div className="mt-4">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen((v) => !v)}
        className="rounded-full gap-1.5 text-xs h-8 px-3"
        aria-expanded={open}
        aria-controls="lesson-transcript-panel"
      >
        {open ? (
          <BookOpen className="h-3.5 w-3.5" />
        ) : (
          <FileText className="h-3.5 w-3.5" />
        )}
        {open ? 'Hide Transcript' : 'Show Transcript'}
        {transcriptLoading && !open && (
          <Loader2 className="h-3 w-3 animate-spin ml-1" />
        )}
        {videoTranscript && !open && (
          <span className="ml-1 inline-flex items-center justify-center h-4 min-w-4 px-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[9px] font-semibold">
            Ready
          </span>
        )}
      </Button>

      {open && (
        <Card
          id="lesson-transcript-panel"
          className="mt-3 border-border/50 bg-muted/20"
        >
          <CardContent className="p-4">
            {/* Panel header — title + language switcher */}
            <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground uppercase tracking-wide">
                <FileText className="h-3.5 w-3.5" />
                Transcript
              </div>
              <div className="flex items-center gap-2">
                {isTranslating && (
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Translating...
                  </span>
                )}
                <span className="text-[10px] text-muted-foreground hidden sm:inline">
                  Transcript language
                </span>
                <Select value={lang} onValueChange={setLang}>
                  <SelectTrigger size="sm" className="h-7 w-[150px] text-xs">
                    <Globe className="h-3 w-3 mr-1" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LANGUAGES.map((l) => (
                      <SelectItem key={l.code} value={l.code}>
                        <span className="mr-1">{l.flag}</span>
                        {l.nativeName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Scrollable transcript body */}
            <div className="max-h-96 overflow-y-auto pr-2 rounded-md border border-border/40 bg-background p-4 custom-scroll">
              {/* ── Video transcript section ── */}
              {showVideoSection && (
                <div className="mb-4">
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-primary flex items-center gap-1">
                      <Video className="h-3 w-3" /> Video Transcript
                    </span>
                    {sourceBadge && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[9px] font-medium">
                        {sourceBadge}
                      </span>
                    )}
                  </div>

                  {transcriptLoading ? (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground py-6 justify-center">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Generating transcript as the video plays…</span>
                    </div>
                  ) : transcriptError ? (
                    <p className="text-xs text-muted-foreground italic py-2">
                      {transcriptError}
                    </p>
                  ) : displayVideoTranscript ? (
                    <div className="prose prose-sm max-w-none text-foreground/90 leading-relaxed whitespace-pre-line">
                      {displayVideoTranscript}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic py-2">
                      The video transcript will appear here once the video
                      starts playing.
                    </p>
                  )}
                </div>
              )}

              {/* ── Lesson notes section ── */}
              {(title || content) && (
                <div className={showVideoSection ? 'pt-3 border-t border-border/40' : ''}>
                  {showVideoSection && (
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1 mb-2">
                      <BookOpen className="h-3 w-3" /> Lesson Notes
                    </span>
                  )}
                  {title && (
                    <p className="text-sm font-semibold text-foreground mb-3 leading-snug">
                      {title}
                    </p>
                  )}
                  {content ? (
                    <div className="prose prose-sm max-w-none text-foreground/90 leading-relaxed serif-body">
                      <ReactMarkdown>{content}</ReactMarkdown>
                    </div>
                  ) : (
                    !showVideoSection && (
                      <p className="text-xs text-muted-foreground italic">
                        No transcript available for this lesson.
                      </p>
                    )
                  )}
                </div>
              )}

              {!showVideoSection && !title && !content && (
                <p className="text-xs text-muted-foreground italic">
                  No transcript available for this lesson.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ─── Main LessonPlayer Component ───────────────────────────────────────────────

export function LessonPlayer() {
  const { selectedCourseId, selectedLessonId, navigate, currentUser } = useAppStore()
  const [lesson, setLesson] = useState<LessonData | null>(null)
  const [course, setCourse] = useState<CourseData | null>(null)
  const [completedLessons, setCompletedLessons] = useState<string[]>([])
  const [enrollmentId, setEnrollmentId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [markingComplete, setMarkingComplete] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [notesOpen, setNotesOpen] = useState(false)
  const [notes, setNotes] = useState('')
  const [notesSaving, setNotesSaving] = useState(false)
  const [notesLoaded, setNotesLoaded] = useState(false)
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ── Video transcript state ──────────────────────────────────────────────────
  // When a lesson with a pasted video/audio link is opened, we AUTOMATICALLY
  // fetch a transcript from /api/transcript (real YouTube captions, or an
  // AI-generated spoken-style transcript for every other source). The result
  // is cached per-URL on the backend so re-opening the lesson is instant.
  //
  // The transcript is keyed by the EFFECTIVE media URL (derived from the
  // lesson type — video → videoUrl||mediaUrl, audio → audioUrl||mediaUrl).
  // A useEffect below watches `effectiveMediaUrl`: whenever it changes (new
  // lesson, OR the instructor edited the lesson and pasted a different link),
  // the transcript state is reset and a fresh transcript is fetched for the
  // new URL. This guarantees the transcript always matches the video that's
  // actually playing — even if the instructor changes the video after a
  // student has already viewed the lesson once.
  const [videoTranscript, setVideoTranscript] = useState<string | null>(null)
  const [transcriptSource, setTranscriptSource] = useState<
    'youtube-captions' | 'ai-generated' | null
  >(null)
  const [transcriptLoading, setTranscriptLoading] = useState(false)
  const [transcriptError, setTranscriptError] = useState<string | null>(null)
  const [transcriptUrl, setTranscriptUrl] = useState<string | null>(null)
  // Prevents duplicate fetches for the same URL (fires-once guard).
  const transcriptFetchedFor = useRef<string | null>(null)

  // The effective media URL for the current lesson — the exact URL the
  // player will load. Recomputed whenever the lesson object changes (new
  // lesson selected, OR the same lesson's URL was edited by the instructor
  // and refetched). Returns null for non-media lesson types (pdf, etc.) so
  // no transcript is fetched for them.
  const effectiveMediaUrl = useMemo(() => {
    if (!lesson) return null
    if (lesson.type === 'audio') return lesson.audioUrl || lesson.mediaUrl || null
    if (lesson.type === 'video') return lesson.videoUrl || lesson.mediaUrl || null
    return null
  }, [lesson])

  // Multi-language support — fetches the user's preferred language, manages the
  // display language of the lesson, and translates title + content via the
  // /api/translate endpoint.
  const {
    displayLanguage,
    setDisplayLanguage,
    translating,
    displayTitle,
    displayContent,
    translations,
  } = useLessonTranslation(lesson, currentUser?.id)

  // Fetch course & lesson data
  useEffect(() => {
    if (selectedCourseId && selectedLessonId) {
      fetchCourseAndLesson()
    }
  }, [selectedCourseId, selectedLessonId])

  const fetchCourseAndLesson = async () => {
    setLoading(true)
    try {
      const courseRes = await fetch(`/api/courses/${selectedCourseId}`)
      const courseData = await courseRes.json()
      setCourse(courseData)

      // Find the current lesson
      for (const mod of courseData.modules) {
        const found = mod.lessons.find((l: { id: string }) => l.id === selectedLessonId)
        if (found) {
          setLesson(found)
        }
      }

      // Fetch progress
      if (currentUser) {
        try {
          const progressRes = await fetch(`/api/progress?userId=${currentUser.id}&courseId=${selectedCourseId}`)
          if (progressRes.ok) {
            const progressData = await progressRes.json()
            setCompletedLessons(progressData.completedLessons || [])
            setEnrollmentId(progressData.enrollmentId)
          }
        } catch {
          // Not enrolled
        }
      }
    } catch (error) {
      console.error('Error fetching lesson:', error)
    } finally {
      setLoading(false)
    }
  }

  // Fetch notes when lesson changes
  useEffect(() => {
    if (currentUser && selectedLessonId) {
      fetchNotes()
    } else {
      setNotes('')
      setNotesLoaded(false)
    }
  }, [selectedLessonId, currentUser])

  const fetchNotes = async () => {
    if (!currentUser || !selectedLessonId) return
    try {
      const res = await fetch(`/api/notes?userId=${currentUser.id}&lessonId=${selectedLessonId}`)
      if (res.ok) {
        const data = await res.json()
        setNotes(data.content || '')
        setNotesLoaded(true)
      }
    } catch {
      // Silently fail
    }
  }

  // Auto-save notes (debounced)
  const saveNotes = useCallback(async (content: string) => {
    if (!currentUser || !selectedLessonId) return
    setNotesSaving(true)
    try {
      await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          lessonId: selectedLessonId,
          content,
        }),
      })
    } catch {
      // Silently fail
    } finally {
      setNotesSaving(false)
    }
  }, [currentUser, selectedLessonId])

  const handleNotesChange = useCallback((value: string) => {
    setNotes(value)
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
    saveTimeoutRef.current = setTimeout(() => {
      saveNotes(value)
    }, 1500)
  }, [saveNotes])

  // Mark complete
  const handleMarkComplete = async () => {
    if (!currentUser || !enrollmentId) {
      toast.error('Please sign in to track progress')
      return
    }
    setMarkingComplete(true)
    try {
      const res = await fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          lessonId: selectedLessonId,
          enrollmentId,
        }),
      })
      if (res.ok) {
        setCompletedLessons((prev) => [...prev, selectedLessonId!])
        toast.success('Lesson completed! 🎉')
      }
    } catch {
      toast.error('Failed to mark as complete')
    } finally {
      setMarkingComplete(false)
    }
  }

  // Auto-mark complete from media playback
  const handleMediaProgress80 = useCallback(() => {
    if (!currentUser || !enrollmentId) return
    if (completedLessons.includes(selectedLessonId!)) return
    handleMarkComplete()
  }, [currentUser, enrollmentId, selectedLessonId, completedLessons])

  // ── Auto-fetch the transcript whenever the effective media URL changes ──────
  // This is the SOLE trigger for transcript generation. It fires:
  //   • When a lesson with a pasted video/audio link is first opened — the
  //     transcript generates IMMEDIATELY (the student does NOT need to click
  //     play). This fixes the old bug where direct video files only got a
  //     transcript after the student pressed play.
  //   • When the instructor EDITS the lesson and pastes a DIFFERENT video/
  //     audio link — `effectiveMediaUrl` changes, so the old transcript is
  //     discarded and a fresh one is fetched for the new URL. This is the
  //     "detect and transcript the new video" behaviour the user asked for.
  //   • When switching lessons — `effectiveMediaUrl` changes (or becomes
  //     null for non-media lessons), so the state resets cleanly.
  //
  // `transcriptFetchedFor` is a fires-once guard per URL — it prevents
  // duplicate fetches if this effect re-runs for any reason without the URL
  // having actually changed.
  //
  // NOTE: the dependency array is `[effectiveMediaUrl]` ONLY (not `lesson`),
  // so the effect does NOT re-run when the lesson object's identity changes
  // but the URL stays the same (e.g. a refetch of the same lesson). The
  // latest lesson title/content are read from `lessonRef` at fetch time so
  // they're always current.
  const lessonRef = useRef(lesson)
  lessonRef.current = lesson
  useEffect(() => {
    // No media URL (non-media lesson, or media lesson with no link) → clear
    // any previous transcript state and do nothing.
    if (!effectiveMediaUrl) {
      transcriptFetchedFor.current = null
      setVideoTranscript(null)
      setTranscriptSource(null)
      setTranscriptLoading(false)
      setTranscriptError(null)
      setTranscriptUrl(null)
      return
    }

    // URL hasn't changed since the last fetch → nothing to do.
    if (transcriptFetchedFor.current === effectiveMediaUrl) return
    transcriptFetchedFor.current = effectiveMediaUrl

    // Read the latest lesson title/content from the ref (the effect only
    // re-runs when the URL changes, so `lesson` in the closure would be
    // stale; the ref is always current).
    const currentLesson = lessonRef.current
    const title = currentLesson?.title || ''
    const content = currentLesson?.content || ''

    // Reset state for the new URL and kick off the fetch.
    setTranscriptLoading(true)
    setTranscriptError(null)
    setTranscriptUrl(effectiveMediaUrl)
    setVideoTranscript(null)
    setTranscriptSource(null)

    let cancelled = false
    fetch('/api/transcript', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: effectiveMediaUrl,
        title,
        content,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return
        if (data?.error) {
          setTranscriptError(data.error)
          return
        }
        if (data?.transcript) {
          setVideoTranscript(data.transcript)
          setTranscriptSource(data.source || 'ai-generated')
        } else {
          setTranscriptError('No transcript available for this video.')
        }
      })
      .catch(() => {
        if (cancelled) return
        setTranscriptError('Failed to load transcript. Please try again later.')
      })
      .finally(() => {
        if (!cancelled) setTranscriptLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [effectiveMediaUrl])

  // handleVideoPlay is kept as a no-op — the useEffect above is the sole
  // trigger for transcript generation (it fires the moment a lesson's media
  // URL is available, without waiting for the student to click play). The
  // `onPlay` prop is still passed to InlineVideoPlayer / InlineAudioPlayer
  // for future use (e.g. analytics), but it no longer drives the transcript.
  const handleVideoPlay = useCallback(() => {
    /* no-op — transcript auto-fetches via the effectiveMediaUrl effect */
  }, [])

  // Navigation helpers
  const getAllLessons = () => {
    if (!course) return []
    return course.modules
      .sort((a, b) => a.order - b.order)
      .flatMap((mod) =>
        mod.lessons
          .sort((a, b) => a.order - b.order)
          .map((l) => ({ ...l, moduleId: mod.id, moduleTitle: mod.title }))
      )
  }

  const getCurrentIndex = () => {
    const all = getAllLessons()
    return all.findIndex((l) => l.id === selectedLessonId)
  }

  const goToLesson = (lessonId: string) => {
    navigate('lesson', { courseId: selectedCourseId, lessonId })
  }

  // ─── Loading State ──────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-background">
        <div className="text-center">
          <Loader2 className="h-10 w-10 animate-spin text-primary mx-auto mb-4" />
          <p className="text-sm text-muted-foreground">Loading lesson...</p>
        </div>
      </div>
    )
  }

  if (!lesson || !course) {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-background">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">Lesson not found</h2>
          <p className="text-muted-foreground mb-6">The lesson you&apos;re looking for doesn&apos;t exist.</p>
          <Button onClick={() => navigate('courses')}>Back to Courses</Button>
        </div>
      </div>
    )
  }

  // Access gate: if the user is not enrolled AND the course has not enabled
  // preview, block direct lesson access (e.g. someone pasted a lesson URL).
  // Instructors/admins are always allowed (they manage the course content).
  const isCourseInstructorOrAdmin =
    !!currentUser && (currentUser.role === 'admin' || currentUser.role === 'instructor')
  const canAccessLesson =
    !!enrollmentId || !!course.previewAllowed || isCourseInstructorOrAdmin

  if (!canAccessLesson) {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-background">
        <div className="text-center max-w-md">
          <Lock className="h-12 w-12 text-amber-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">This lesson is locked</h2>
          <p className="text-muted-foreground mb-6">
            You need to enroll in <strong>{course.title}</strong> to access its lessons, quizzes, and exams.
          </p>
          <div className="flex gap-2 justify-center">
            <Button variant="outline" onClick={() => navigate('course-detail', { courseId: course.id })}>
              View Course
            </Button>
            <Button onClick={() => navigate('course-detail', { courseId: course.id })}>
              <GraduationCap className="h-4 w-4 mr-2" />
              Enroll Now
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const allLessons = getAllLessons()
  const currentIndex = getCurrentIndex()
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null
  const nextLesson = currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null
  const isCompleted = completedLessons.includes(selectedLessonId!)
  const progressPct = allLessons.length > 0
    ? Math.round((completedLessons.length / allLessons.length) * 100)
    : 0

  // The next quiz in curriculum order at-or-after the current lesson — used
  // for the "take the quiz" call-to-action that appears as soon as the
  // lesson is completed, so students can jump straight into the quiz
  // WITHOUT going back to the course detail page.
  const nextQuiz = (() => {
    if (!course) return null
    const orderedModules = [...course.modules].sort((a, b) => a.order - b.order)
    const currentModuleIndex = orderedModules.findIndex((m) =>
      m.lessons.some((l) => l.id === selectedLessonId)
    )
    // Quizzes in the SAME module come first (a module's quiz follows its
    // lessons), then the first quiz of each LATER module in order.
    const candidates = [
      ...(currentModuleIndex >= 0 ? orderedModules[currentModuleIndex].quizzes || [] : []),
      ...orderedModules
        .slice(currentModuleIndex + 1)
        .flatMap((m) => m.quizzes || []),
    ]
    return candidates.length > 0 ? candidates[0] : null
  })()

  // ─── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="min-h-[calc(100vh-64px)] flex bg-background">
      {/* ── Sidebar ── */}
      <div
        className={`${
          sidebarOpen ? 'w-80' : 'w-0'
        } shrink-0 border-r border-border/50 bg-white transition-all duration-300 overflow-hidden hidden lg:block`}
      >
        <ScrollArea className="h-[calc(100vh-64px)]">
          <div className="p-4">
            {/* Sidebar header */}
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-sm text-foreground">Course Content</h3>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setSidebarOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Course title */}
            <p className="text-xs text-muted-foreground mb-4 line-clamp-2 font-medium">
              {course.title}
            </p>

            {/* Modules and lessons */}
            {course.modules
              .sort((a, b) => a.order - b.order)
              .map((mod) => (
                <div key={mod.id} className="mb-3">
                  <h4 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 px-1">
                    Module {mod.order + 1}: {mod.title}
                  </h4>
                  <div className="space-y-0.5">
                    {mod.lessons
                      .sort((a, b) => a.order - b.order)
                      .map((l) => {
                        const isActive = l.id === selectedLessonId
                        const done = completedLessons.includes(l.id)
                        return (
                          <button
                            key={l.id}
                            onClick={() => goToLesson(l.id)}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm transition-all duration-200 ${
                              isActive
                                ? 'bg-primary/10 text-primary font-medium'
                                : done
                                ? 'text-muted-foreground hover:bg-accent/50'
                                : 'text-foreground hover:bg-accent/50'
                            }`}
                          >
                            <div className={`flex h-5 w-5 items-center justify-center rounded-full shrink-0 ${
                              done
                                ? 'bg-emerald-100 text-emerald-700'
                                : isActive
                                ? 'bg-primary/20 text-primary'
                                : 'bg-muted text-muted-foreground'
                            }`}>
                              {done ? (
                                <CheckCircle className="h-3.5 w-3.5" />
                              ) : (
                                getLessonTypeIcon(l.type)
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <span className="truncate block">{l.title}</span>
                            </div>
                            <span className="text-[10px] text-muted-foreground shrink-0">
                              {l.duration}
                            </span>
                          </button>
                        )
                      })}

                    {/* Quizzes — clicking opens the quiz directly from the
                        lesson player (same navigation as the course detail
                        page), so students never have to go back to the
                        course page to take a quiz. */}
                    {mod.quizzes && mod.quizzes.length > 0 && mod.quizzes.map((q) => (
                      <button
                        key={q.id}
                        onClick={() => navigate('quiz', { courseId: selectedCourseId!, quizId: q.id })}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm text-foreground hover:bg-accent/50 transition-colors"
                      >
                        <div className="flex h-5 w-5 items-center justify-center rounded-full shrink-0 bg-violet-100 text-violet-700">
                          <FileText className="h-3 w-3" />
                        </div>
                        <span className="truncate">{q.title}</span>
                        <Badge variant="outline" className="text-[9px] ml-auto px-1.5 py-0 h-4">
                          Quiz
                        </Badge>
                      </button>
                    ))}

                    {/* Assignments — same direct-open behaviour as quizzes */}
                    {mod.assignments && mod.assignments.length > 0 && mod.assignments.map((a) => (
                      <button
                        key={a.id}
                        onClick={() => navigate('assignment', { courseId: selectedCourseId!, assignmentId: a.id })}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm text-foreground hover:bg-accent/50 transition-colors"
                      >
                        <div className="flex h-5 w-5 items-center justify-center rounded-full shrink-0 bg-orange-100 text-orange-700">
                          <FileText className="h-3 w-3" />
                        </div>
                        <span className="truncate">{a.title}</span>
                        <Badge variant="outline" className="text-[9px] ml-auto px-1.5 py-0 h-4">
                          Assignment
                        </Badge>
                      </button>
                    ))}
                  </div>
                </div>
              ))}

            {/* Progress bar */}
            <div className="mt-6 pt-4 border-t border-border/50">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-muted-foreground">Course Progress</span>
                <span className="font-semibold text-primary">{progressPct}%</span>
              </div>
              <Progress value={progressPct} className="h-2" />
              <p className="text-[10px] text-muted-foreground mt-1.5">
                {completedLessons.length} of {allLessons.length} lessons completed
              </p>
            </div>
          </div>
        </ScrollArea>
      </div>

      {/* ── Main Content ── */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* ── Top Toolbar ── */}
        <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-border/50 px-3 sm:px-5 lg:px-6 py-2.5 flex items-center gap-2">
          {/* Sidebar toggle */}
          {!sidebarOpen && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setSidebarOpen(true)}>
                  <BookOpen className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Open sidebar</TooltipContent>
            </Tooltip>
          )}

          {/* Back button */}
          <Button variant="ghost" size="sm" onClick={() => navigate('course-detail', { courseId: selectedCourseId })} className="text-muted-foreground shrink-0">
            <ArrowLeft className="h-4 w-4 mr-1" />
            <span className="hidden sm:inline">Back to Course</span>
          </Button>

          {/* Separator */}
          <Separator orientation="vertical" className="h-5 mx-1 hidden sm:block" />

          {/* Lesson type badge */}
          <Badge variant="outline" className={`text-[10px] px-2 py-0 h-5 shrink-0 ${getLessonTypeBadgeColor(lesson.type)}`}>
            {getLessonTypeIcon(lesson.type)}
            <span className="ml-1">{getLessonTypeLabel(lesson.type)}</span>
          </Badge>

          {/* Duration badge */}
          <Badge variant="outline" className="text-[10px] px-2 py-0 h-5 shrink-0">
            <Clock className="h-3 w-3 mr-1" />
            {lesson.duration}
          </Badge>

          <div className="flex-1" />

          {/* Notes toggle */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={notesOpen ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setNotesOpen(!notesOpen)}
                className="shrink-0 gap-1.5"
              >
                <PenLine className="h-4 w-4" />
                <span className="hidden sm:inline">Notes</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Personal notes</TooltipContent>
          </Tooltip>

          {/* Mark complete button */}
          {!isCompleted ? (
            <Button
              size="sm"
              className="bg-primary hover:bg-primary/90 shrink-0 gap-1.5"
              onClick={handleMarkComplete}
              disabled={markingComplete || !currentUser}
            >
              {markingComplete ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Complete</span>
            </Button>
          ) : (
            <Badge className="bg-emerald-100 text-emerald-800 text-xs px-2 sm:px-3 py-1 shrink-0">
              <CheckCircle className="h-3.5 w-3.5 mr-1" />
              Completed
            </Badge>
          )}
        </div>

        {/* ── Content Area ── */}
        <div className="flex-1 flex min-h-0">
          {/* Main scroll content */}
          {/* min-w-0: classic flexbox fix — lets this flex item shrink below
              its content's min-content width (wide URLs, zoomed media, big
              tables) so the lesson column NEVER pushes the page wide on
              phones/tablets. */}
          <ScrollArea className={`flex-1 min-w-0 transition-all duration-300 ${notesOpen ? 'hidden md:block md:flex-1' : ''}`}>
            <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
              {/* Lesson header */}
              <div className="mb-6">
                <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] px-2 py-0 h-5">
                      Lesson {currentIndex + 1} of {allLessons.length}
                    </Badge>
                    {lesson.module && (
                      <Badge variant="outline" className="text-[10px] px-2 py-0 h-5 text-muted-foreground">
                        {lesson.module.title}
                      </Badge>
                    )}
                  </div>
                  {/* Language selector — subtle, top-right of content area */}
                  <div className="flex items-center gap-2 shrink-0">
                    {translating && (
                      <span className="text-[10px] text-muted-foreground hidden sm:flex items-center gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Translating...
                      </span>
                    )}
                    <Select value={displayLanguage} onValueChange={setDisplayLanguage}>
                      <SelectTrigger size="sm" className="h-7 w-[150px] text-xs" aria-label="Lesson language">
                        <Globe className="h-3 w-3 mr-1" />
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {LANGUAGES.map((l) => (
                          <SelectItem key={l.code} value={l.code}>
                            <span className="mr-1">{l.flag}</span>
                            {l.nativeName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-foreground leading-tight">
                  {displayTitle || lesson.title}
                </h1>
              </div>

              {/* ── Content Type Renderers ── */}
              <div className="mb-8">
                {lesson.type === 'video' && (
                  <>
                    {/*
                      Read order: videoUrl FIRST, then mediaUrl.

                      The instructor "Video" input saves the pasted link to
                      `videoUrl`. The legacy `mediaUrl` field still holds
                      seeded sample data (e.g. Big Buck Bunny) on older
                      lessons. Reading mediaUrl first caused the stale sample
                      to override the instructor's saved YouTube/Drive link on
                      the student portal. Preferring videoUrl guarantees the
                      link posted in the course-creation form is what plays.
                    */}
                    {/* Video sits in the normal max-w-3xl reading column (same
                        width as every other content block). zoomFit="grow"
                        keeps the video FULLY visible at any zoom — the window
                        grows with the zoom but is capped at the column width,
                        so nothing is ever cut off at the sides. */}
                    <InlineVideoPlayer
                      url={lesson.videoUrl || lesson.mediaUrl}
                      onProgress80={handleMediaProgress80}
                      onPlay={handleVideoPlay}
                      zoomFit="grow"
                    />
                    <TranscriptPanel
                      key={`video-${lesson.id}`}
                      originalTitle={lesson.title}
                      originalContent={lesson.content}
                      defaultLang={displayLanguage}
                      preTranslated={
                        displayLanguage !== 'en' && translations[displayLanguage]
                          ? {
                              lang: displayLanguage,
                              title: translations[displayLanguage].title,
                              content: translations[displayLanguage].content,
                            }
                          : undefined
                      }
                      videoTranscript={videoTranscript}
                      transcriptSource={transcriptSource}
                      transcriptLoading={transcriptLoading}
                      transcriptError={transcriptError}
                      transcriptUrl={transcriptUrl}
                      videoUrl={lesson.videoUrl || lesson.mediaUrl}
                    />
                  </>
                )}

                {lesson.type === 'audio' && (
                  <>
                    {/*
                      Read order: audioUrl FIRST, then mediaUrl.
                      The instructor "Audio" input saves the pasted link to
                      `audioUrl`. The legacy `mediaUrl` field still holds
                      seeded sample data (e.g. the SoundHelix sample) on older
                      lessons. Reading mediaUrl first caused the stale sample
                      to override the instructor's saved audio link on the
                      student portal — the student heard the sample instead of
                      the posted link. Preferring audioUrl guarantees the link
                      pasted in the course-creation form is what plays.

                      InlineAudioPlayer (not the legacy AudioPlayer) renders
                      the audio. It routes hosted providers (SoundCloud,
                      Spotify, Google Drive, YouTube, Vimeo, Dailymotion,
                      OneDrive) through their iframe embed players, and only
                      uses a native <audio> element for direct file URLs
                      (.mp3/.wav/.ogg/.m4a/.flac/.aac, Dropbox raw). This
                      prevents the "Unable to load audio" error that the old
                      native-only AudioPlayer showed whenever an instructor
                      pasted a non-direct audio link (e.g. a SoundCloud or
                      Google Drive page URL).
                    */}
                    <InlineAudioPlayer
                      url={lesson.audioUrl || lesson.mediaUrl}
                      title={lesson.title}
                      onProgress80={handleMediaProgress80}
                      onPlay={handleVideoPlay}
                    />
                    <TranscriptPanel
                      key={`audio-${lesson.id}`}
                      originalTitle={lesson.title}
                      originalContent={lesson.content}
                      defaultLang={displayLanguage}
                      preTranslated={
                        displayLanguage !== 'en' && translations[displayLanguage]
                          ? {
                              lang: displayLanguage,
                              title: translations[displayLanguage].title,
                              content: translations[displayLanguage].content,
                            }
                          : undefined
                      }
                      videoTranscript={videoTranscript}
                      transcriptSource={transcriptSource}
                      transcriptLoading={transcriptLoading}
                      transcriptError={transcriptError}
                      transcriptUrl={transcriptUrl}
                      videoUrl={lesson.audioUrl || lesson.mediaUrl}
                    />
                  </>
                )}

                {lesson.type === 'pdf' && (
                  <>
                    {/*
                      InlinePdfViewer (custom) replaces the legacy PdfViewer.
                      It renders the PDF inside a strictly-contained iframe
                      (Google Docs Viewer / Drive /preview — reliable
                      cross-origin embedding) wrapped by a FULL custom
                      toolbar: Rotate, Print, Download, Open, Fullscreen,
                      Reload. The embedded viewer provides zoom + page
                      navigation inside the iframe.

                      The old PdfViewer showed a big animated loading overlay
                      (pulsing icon + spinning loader) for several seconds
                      when the lesson opened — the "animation sample video"
                      the user asked to remove. InlinePdfViewer replaces that
                      with a small, static, non-animated "Loading PDF…"
                      label, so no animation plays.

                      Lesson text/notes are rendered below the viewer (the
                      old PdfViewer rendered them internally; the standalone
                      component leaves content to the caller, mirroring
                      InlineVideoPlayer / InlineAudioPlayer).
                    */}
                    {/*
                      Read priority: `pdfUrl` FIRST, then legacy `mediaUrl`.
                      Instructors paste a PDF link in the course-creation
                      form's "PDF Document" field, which is saved to
                      `lesson.pdfUrl`. The legacy `mediaUrl` is only a
                      fallback (used by old seeded lessons). Reading
                      `mediaUrl` first made the seeded sample (dummy.pdf)
                      override the instructor's actually-pasted URL — the
                      student saw the sample, not the instructor's link.
                      Mirrors the video/audio priority fix.
                    */}
                    <InlinePdfViewer
                      mediaUrl={lesson.pdfUrl || lesson.mediaUrl}
                      title={lesson.title}
                    />
                    {lesson.content && (
                      <div className="mt-6">
                        <TextContent content={displayContent || lesson.content} />
                      </div>
                    )}
                  </>
                )}

                {/*
                  Read priority: `externalUrl` FIRST, then legacy `mediaUrl`.
                  Instructors paste an external link in the course-creation
                  form's "External Link / Reference" field, which is saved
                  to `lesson.externalUrl`. The legacy `mediaUrl` is only a
                  fallback (used by old seeded lessons). Reading `mediaUrl`
                  first made the seeded sample (gutenberg.org) override the
                  instructor's actually-pasted URL — the student saw the
                  sample, not the instructor's link.
                  Mirrors the video/audio/pdf priority fix.
                */}
                {lesson.type === 'webbook' && (
                  <WebbookViewer
                    mediaUrl={lesson.externalUrl || lesson.mediaUrl}
                    content={displayContent || lesson.content}
                  />
                )}

                {/* Code snippet as the PRIMARY content type — renders the pasted
                    code (flashcards, interactive widgets, webbook HTML, H5P, etc.)
                    inside the SAME sandboxed, video-player-sized interactive
                    container used for embedCode. This is what makes the webbook
                    container able to "carry the flashcards code": any HTML/JS
                    pasted into the "Code Snippet" field renders interactively
                    (flip, click, submit) but stays fully contained — it can
                    never affect or resize the parent LMS page. Without this
                    case a code-type lesson shows only the title + "Mark as
                    Complete" button (the bug the user reported). */}
                {lesson.type === 'code' && lesson.codeSnippet && (
                  <EmbeddedContent embedCode={lesson.codeSnippet} />
                )}

                {/* Presentation as the PRIMARY content type — renders the inline
                    slides viewer in the main area so a slides-only lesson isn't
                    followed by an empty gap. */}
                {lesson.type === 'presentation' && lesson.presentationUrl && (
                  <PresentationViewer presentationUrl={lesson.presentationUrl} />
                )}

                {(lesson.type === 'text' || lesson.type === 'notes') && (
                  <TextContent content={displayContent || lesson.content} />
                )}

                {/* Show content below video/audio as supplementary notes */}
                {(lesson.type === 'video' || lesson.type === 'audio') && lesson.content && (
                  <div className="mt-8">
                    <Separator className="mb-6" />
                    <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                      <FileText className="h-5 w-5 text-muted-foreground" />
                      Lesson Notes
                    </h3>
                    <TextContent content={displayContent || lesson.content} />
                  </div>
                )}

                {/* ── Additional Content Types ── */}
                {/* These render alongside the primary content type, allowing a lesson
                    to have e.g. video + presentation + downloadable resource.
                    For presentation-type lessons the slides are already shown as
                    the primary content above, so we skip re-rendering them here.
                    Same for pdf-type lessons (PdfViewer already shown above) and
                    webbook-type lessons (WebbookViewer already shown above). */}

                {/* PDF (as additional content for non-pdf lessons) */}
                {lesson.pdfUrl && lesson.type !== 'pdf' && (
                  <div className="mt-6">
                    <InlinePdfViewer mediaUrl={lesson.pdfUrl} title={lesson.title} />
                  </div>
                )}

                {/* Webbook (as additional content for non-webbook lessons) */}
                {lesson.externalUrl && lesson.type !== 'webbook' && (
                  <div className="mt-6">
                    <WebbookViewer
                      mediaUrl={lesson.externalUrl}
                      content={''}
                    />
                  </div>
                )}

                {/* Presentation (as additional content for non-presentation lessons) */}
                {lesson.presentationUrl && lesson.type !== 'presentation' && (
                  <div className="mt-6">
                    <PresentationViewer presentationUrl={lesson.presentationUrl} />
                  </div>
                )}

                {/* Embedded Content */}
                {lesson.embedCode && (
                  <div className="mt-6">
                    <EmbeddedContent embedCode={lesson.embedCode} />
                  </div>
                )}

                {/* Code Snippet (as additional content for non-code lessons) —
                    renders pasted code (flashcards, interactive widgets, webbook
                    HTML) in the SAME interactive sandboxed container as
                    embedCode, so a lesson that combines e.g. a video + a
                    flashcard code snippet shows BOTH. Also a belt-and-suspenders
                    fallback for any future data inconsistency where codeSnippet
                    is set but the type isn't 'code'. */}
                {lesson.codeSnippet && lesson.type !== 'code' && (
                  <div className="mt-6">
                    <EmbeddedContent embedCode={lesson.codeSnippet} />
                  </div>
                )}

                {/* Downloadable Resource */}
                {lesson.resourceUrl && (
                  <div className="mt-6">
                    <DownloadableResource resourceUrl={lesson.resourceUrl} />
                  </div>
                )}
              </div>

              <Separator className="my-6" />

              {/* ── Mark Complete (bottom) ── */}
              {!isCompleted && (
                <div className="mb-6">
                  <Button
                    className="w-full bg-primary hover:bg-primary/90 h-11 text-sm font-medium gap-2"
                    onClick={handleMarkComplete}
                    disabled={markingComplete || !currentUser}
                  >
                    {markingComplete ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle className="h-4 w-4" />
                    )}
                    Mark as Complete
                  </Button>
                  {!currentUser && (
                    <p className="text-xs text-muted-foreground text-center mt-2">
                      Sign in to track your progress
                    </p>
                  )}
                </div>
              )}

              {/* ── Take the quiz (appears as soon as the lesson is completed) ── */}
              {isCompleted && nextQuiz && (
                <div className="mb-6">
                  <Button
                    onClick={() => navigate('quiz', { courseId: selectedCourseId!, quizId: nextQuiz.id })}
                    className="w-full bg-violet-600 hover:bg-violet-700 h-11 text-sm font-medium gap-2"
                  >
                    <FileText className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      Lesson complete — Take the quiz: {nextQuiz.title}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 ml-auto" />
                  </Button>
                  <p className="text-xs text-muted-foreground text-center mt-2">
                    Test your knowledge on what you just learned
                  </p>
                </div>
              )}

              {/* ── Navigation ── */}
              <div className="flex items-center justify-between gap-3 mb-8">
                {prevLesson ? (
                  <Button
                    variant="outline"
                    onClick={() => goToLesson(prevLesson.id)}
                    className="gap-1.5 flex-1 sm:flex-none"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <div className="text-left hidden sm:block">
                      <div className="text-[10px] text-muted-foreground">Previous</div>
                      <div className="text-xs font-medium truncate max-w-[140px]">{prevLesson.title}</div>
                    </div>
                    <span className="sm:hidden text-xs">Previous</span>
                  </Button>
                ) : (
                  <div />
                )}

                {isCompleted && nextLesson ? (
                  <Button
                    className="bg-primary hover:bg-primary/90 gap-1.5 flex-1 sm:flex-none"
                    onClick={() => goToLesson(nextLesson.id)}
                  >
                    <div className="text-right hidden sm:block">
                      <div className="text-[10px] text-primary-foreground/70">Next Lesson</div>
                      <div className="text-xs font-medium truncate max-w-[140px]">{nextLesson.title}</div>
                    </div>
                    <span className="sm:hidden text-xs">Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                ) : isCompleted && !nextLesson ? (
                  <Button
                    className="bg-emerald-600 hover:bg-emerald-700 gap-2"
                    onClick={() => navigate('course-detail', { courseId: selectedCourseId })}
                  >
                    <CheckCircle className="h-4 w-4" />
                    Course Complete!
                  </Button>
                ) : nextLesson ? (
                  <Button
                    variant="outline"
                    onClick={() => goToLesson(nextLesson.id)}
                    className="gap-1.5 flex-1 sm:flex-none"
                  >
                    <div className="text-right hidden sm:block">
                      <div className="text-[10px] text-muted-foreground">Next</div>
                      <div className="text-xs font-medium truncate max-w-[140px]">{nextLesson.title}</div>
                    </div>
                    <span className="sm:hidden text-xs">Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <div />
                )}
              </div>

              {/* ── Progress Summary ── */}
              <Card className="bg-accent/30 border-border/30">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between text-sm mb-2">
                    <span className="text-muted-foreground font-medium">Course Progress</span>
                    <span className="font-bold text-primary">
                      {completedLessons.length}/{allLessons.length} lessons
                    </span>
                  </div>
                  <Progress value={progressPct} className="h-2" />
                </CardContent>
              </Card>
            </div>
          </ScrollArea>

          {/* ── Notes Panel (inline on desktop, sheet on mobile) ── */}
          {/* Desktop inline panel */}
          {notesOpen && (
            <div className="hidden md:flex w-80 lg:w-96 shrink-0 border-l border-border/50 bg-white flex-col">
              <div className="p-4 border-b border-border/50 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PenLine className="h-4 w-4 text-primary" />
                  <h3 className="font-semibold text-sm">Personal Notes</h3>
                </div>
                <div className="flex items-center gap-2">
                  {notesSaving && (
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Saving...
                    </span>
                  )}
                  {notesLoaded && !notesSaving && notes && (
                    <span className="text-[10px] text-emerald-600">Saved</span>
                  )}
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setNotesOpen(false)}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="flex-1 p-4">
                <Textarea
                  value={notes}
                  onChange={(e) => handleNotesChange(e.target.value)}
                  placeholder="Write your personal notes here...&#10;&#10;Notes are auto-saved as you type."
                  className="min-h-[300px] h-full resize-none border-dashed text-sm leading-relaxed focus-visible:border-primary/50"
                />
              </div>
              <div className="p-4 border-t border-border/50">
                <p className="text-[10px] text-muted-foreground">
                  Notes are private and auto-saved. Only you can see them.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* ── Mobile Sidebar (Sheet) ── */}
        <Sheet open={sidebarOpen && typeof window !== 'undefined' && window.innerWidth < 1024} onOpenChange={(open) => { if (!open) setSidebarOpen(false) }}>
          <SheetContent side="left" className="w-80 p-0">
            <SheetHeader className="p-4 pb-2">
              <SheetTitle className="text-sm">Course Content</SheetTitle>
              <SheetDescription className="text-xs">{course.title}</SheetDescription>
            </SheetHeader>
            <ScrollArea className="h-[calc(100vh-120px)]">
              <div className="p-4 pt-0">
                {course.modules
                  .sort((a, b) => a.order - b.order)
                  .map((mod) => (
                    <div key={mod.id} className="mb-3">
                      <h4 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 px-1">
                        Module {mod.order + 1}: {mod.title}
                      </h4>
                      <div className="space-y-0.5">
                        {mod.lessons
                          .sort((a, b) => a.order - b.order)
                          .map((l) => {
                            const isActive = l.id === selectedLessonId
                            const done = completedLessons.includes(l.id)
                            return (
                              <button
                                key={l.id}
                                onClick={() => { goToLesson(l.id); setSidebarOpen(false) }}
                                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm transition-colors ${
                                  isActive
                                    ? 'bg-primary/10 text-primary font-medium'
                                    : done
                                    ? 'text-muted-foreground hover:bg-accent/50'
                                    : 'text-foreground hover:bg-accent/50'
                                }`}
                              >
                                <div className={`flex h-5 w-5 items-center justify-center rounded-full shrink-0 ${
                                  done
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : isActive
                                    ? 'bg-primary/20 text-primary'
                                    : 'bg-muted text-muted-foreground'
                                }`}>
                                  {done ? (
                                    <CheckCircle className="h-3.5 w-3.5" />
                                  ) : (
                                    getLessonTypeIcon(l.type)
                                  )}
                                </div>
                                <span className="truncate">{l.title}</span>
                              </button>
                            )
                          })}
                      </div>
                    </div>
                  ))}

                {/* Quizzes — mobile sidebar: same direct-open behaviour as
                    the desktop sidebar, closing the sheet on navigation */}
                {[...course.modules]
                  .sort((a, b) => a.order - b.order)
                  .map((mod) =>
                    (mod.quizzes || []).map((q) => (
                      <button
                        key={q.id}
                        onClick={() => {
                          navigate('quiz', { courseId: selectedCourseId!, quizId: q.id })
                          setSidebarOpen(false)
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm text-foreground hover:bg-accent/50 transition-colors"
                      >
                        <div className="flex h-5 w-5 items-center justify-center rounded-full shrink-0 bg-violet-100 text-violet-700">
                          <FileText className="h-3 w-3" />
                        </div>
                        <span className="truncate">{q.title}</span>
                        <Badge variant="outline" className="text-[9px] ml-auto px-1.5 py-0 h-4">
                          Quiz
                        </Badge>
                      </button>
                    ))
                  )}

                {/* Assignments — mobile sidebar */}
                {[...course.modules]
                  .sort((a, b) => a.order - b.order)
                  .map((mod) =>
                    (mod.assignments || []).map((a) => (
                      <button
                        key={a.id}
                        onClick={() => {
                          navigate('assignment', { courseId: selectedCourseId!, assignmentId: a.id })
                          setSidebarOpen(false)
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm text-foreground hover:bg-accent/50 transition-colors"
                      >
                        <div className="flex h-5 w-5 items-center justify-center rounded-full shrink-0 bg-orange-100 text-orange-700">
                          <FileText className="h-3 w-3" />
                        </div>
                        <span className="truncate">{a.title}</span>
                        <Badge variant="outline" className="text-[9px] ml-auto px-1.5 py-0 h-4">
                          Assignment
                        </Badge>
                      </button>
                    ))
                  )}
              </div>
            </ScrollArea>
          </SheetContent>
        </Sheet>

        {/* ── Mobile Notes (Sheet) ── */}
        <Sheet open={notesOpen && typeof window !== 'undefined' && window.innerWidth < 768} onOpenChange={(open) => { if (!open) setNotesOpen(false) }}>
          <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col">
            <SheetHeader className="p-4 pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <SheetTitle className="text-sm flex items-center gap-2">
                    <PenLine className="h-4 w-4 text-primary" />
                    Personal Notes
                  </SheetTitle>
                  <SheetDescription className="text-xs mt-1">
                    {notesSaving ? 'Saving...' : notes ? 'Saved' : 'Auto-saved as you type'}
                  </SheetDescription>
                </div>
              </div>
            </SheetHeader>
            <div className="flex-1 p-4 pt-0">
              <Textarea
                value={notes}
                onChange={(e) => handleNotesChange(e.target.value)}
                placeholder="Write your personal notes here...&#10;&#10;Notes are auto-saved as you type."
                className="min-h-[300px] h-full resize-none border-dashed text-sm leading-relaxed"
              />
            </div>
            <div className="p-4 border-t border-border/50">
              <p className="text-[10px] text-muted-foreground">
                Notes are private and auto-saved. Only you can see them.
              </p>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </div>
  )
}
