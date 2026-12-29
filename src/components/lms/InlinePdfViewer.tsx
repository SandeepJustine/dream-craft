'use client'

/**
 * InlinePdfViewer — a custom inline PDF viewer container with a full
 * toolbar of PDF viewer controls, accessible to students.
 *
 * Design goals:
 *   1. Renders ANY PDF inline — direct .pdf files, Google Drive, Google
 *      Docs, Dropbox — via Google Docs Viewer / Drive /preview (reliable
 *      cross-origin embedding; raw PDF iframing is blocked by most hosts'
 *      `X-Frame-Options` / `frame-ancestors` CSP).
 *   2. Full custom toolbar with ALL the PDF viewer controls a student
 *      needs: Rotate, Print, Download, Open in new tab, Fullscreen,
 *      Reload. The embedded viewer itself provides zoom in/out and
 *      page navigation (prev/next + page indicator) inside the iframe.
 *   3. NO animated loading overlay — just a small static "Loading PDF…"
 *      label that disappears once the document renders. This replaces
 *      the old big pulsing-icon + spinning-loader overlay (the
 *      "animation sample video" the user asked to remove).
 *   4. Fully accessible: role="toolbar", aria-label on every control,
 *      keyboard-focusable buttons, descriptive iframe title.
 *   5. Graceful error / no-URL fallbacks with Retry + Open + Download.
 *
 * Used by:
 *   - src/components/lms/LessonPlayer.tsx (student lesson view, primary
 *     PDF renderer + additional-content PDF renderer).
 */

import { useRef, useState, useEffect, useCallback } from 'react'
import { getPdfEmbedUrl } from '@/lib/cloud-embed'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  FileType,
  Maximize,
  Minimize,
  Printer,
  RefreshCw,
  RotateCw,
} from 'lucide-react'

export interface InlinePdfViewerProps {
  /** The pasted/saved PDF URL (direct .pdf, Google Drive, Dropbox, …). */
  mediaUrl: string | null
  /** Optional document title shown in the header + used as the iframe title. */
  title?: string
  /** Extra classes for the outer wrapper. */
  className?: string
}

export function InlinePdfViewer({ mediaUrl, title, className }: InlinePdfViewerProps) {
  const [reloadKey, setReloadKey] = useState(0)
  const [iframeError, setIframeError] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [rotation, setRotation] = useState(0) // 0 | 90 | 180 | 270
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [dims, setDims] = useState({ w: 0, h: 0 })

  // Safety timer: if the iframe hasn't fired `onLoad` within 8 seconds, drop
  // the loading label so the student can still interact. The iframe keeps
  // loading in the background and will report load when ready.
  const loadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const areaRef = useRef<HTMLDivElement>(null)

  // Resolve the embed URL via the cloud-embed helper. For Google Drive links
  // this returns the /preview URL; for direct PDF URLs it routes through the
  // Google Docs Viewer, which bypasses X-Frame-Options / frame-ancestors CSP
  // restrictions that otherwise break link-based PDFs in an iframe.
  const embed = mediaUrl ? getPdfEmbedUrl(mediaUrl) : null
  const embedUrl = embed?.embedUrl || null
  const sourceLabel = embed?.source || 'PDF'
  const openUrl = embed?.openUrl || mediaUrl || ''

  // Measure the PDF area so we can size the iframe correctly when it is
  // rotated 90° / 270° (width and height swap).
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const update = () => setDims({ w: el.clientWidth, h: el.clientHeight })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [isFullscreen])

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

  useEffect(() => {
    return () => {
      if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    }
  }, [])

  // Track fullscreen state so the button icon + label can toggle.
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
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

  const handleRotate = useCallback(() => {
    setRotation((r) => (r + 90) % 360)
  }, [])

  const handleFullscreen = useCallback(() => {
    const el = areaRef.current
    if (!el) return
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {})
    } else {
      el.requestFullscreen().catch(() => {})
    }
  }, [])

  // Print = open the raw PDF in a new tab, where the browser's native PDF
  // viewer provides its own Print button (Ctrl+P). Cross-origin iframes
  // can't be programmatically printed from the parent document.
  const handlePrint = useCallback(() => {
    if (openUrl) window.open(openUrl, '_blank', 'noopener,noreferrer')
  }, [openUrl])

  // ── Fallback: no embed URL could be resolved ──────────────────────────
  if (!embedUrl) {
    return (
      <div className={className}>
        <Card className="overflow-hidden">
          <div className="bg-gradient-to-br from-orange-600/10 via-primary/5 to-amber-600/10 p-4 sm:p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="shrink-0 w-10 h-10 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center">
                <FileType className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-foreground">{title || 'PDF Document'}</h3>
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
      </div>
    )
  }

  // ── Fallback: iframe failed to load ───────────────────────────────────
  if (iframeError) {
    return (
      <div className={className}>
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
                <RefreshCw className="h-3.5 w-3.5" />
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
      </div>
    )
  }

  // When rotated 90° / 270° the iframe's width and height must swap so the
  // rotated document still fills the viewport (a CSS `rotate()` alone keeps
  // the original layout box, which would overflow sideways).
  const rotated = rotation === 90 || rotation === 270
  const iframeStyle: React.CSSProperties = rotated
    ? {
        width: dims.h ? `${dims.h}px` : '100%',
        height: dims.w ? `${dims.w}px` : '100%',
        transform: `rotate(${rotation}deg)`,
        transformOrigin: 'center center',
      }
    : {
        width: '100%',
        height: '100%',
        transform: `rotate(${rotation}deg)`,
        transformOrigin: 'center center',
      }

  return (
    <div className={className}>
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-orange-600/10 via-primary/5 to-amber-600/10 p-4 sm:p-6">
          {/* Header row — icon + source + full toolbar */}
          <div className="flex items-center gap-3 mb-4 flex-wrap">
            <div className="shrink-0 w-10 h-10 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center">
              <FileType className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-foreground">{title || 'PDF Document'}</h3>
              <p className="text-xs text-muted-foreground truncate">
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3 w-3" />
                  Source: {sourceLabel}
                  {rotation ? ` · Rotated ${rotation}°` : ''}
                </span>
              </p>
            </div>

            {/* Toolbar — all PDF viewer controls, accessible (role=toolbar) */}
            <div
              role="toolbar"
              aria-label="PDF viewer controls"
              className="flex items-center gap-1.5 shrink-0 flex-wrap"
            >
              <Button
                variant="outline"
                size="sm"
                onClick={handleRotate}
                className="gap-1.5 h-8"
                title="Rotate clockwise (90°)"
                aria-label={`Rotate PDF clockwise — currently ${rotation} degrees`}
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Rotate</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrint}
                className="gap-1.5 h-8"
                title="Print PDF (opens in new tab)"
                aria-label="Print PDF"
              >
                <Printer className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Print</span>
              </Button>
              <Button asChild variant="outline" size="sm" className="gap-1.5 h-8" title="Download PDF">
                <a href={openUrl} download target="_blank" rel="noopener noreferrer" aria-label="Download PDF">
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Download</span>
                </a>
              </Button>
              <Button asChild variant="outline" size="sm" className="gap-1.5 h-8" title="Open in new tab">
                <a href={openUrl} target="_blank" rel="noopener noreferrer" aria-label="Open PDF in a new tab">
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Open</span>
                </a>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleFullscreen}
                className="gap-1.5 h-8"
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              >
                {isFullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleReload}
                className="gap-1.5 h-8"
                title="Reload PDF"
                aria-label="Reload PDF"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reload</span>
              </Button>
            </div>
          </div>

          {/* Inline PDF viewer — strictly contained, never overflows.
              NOTE: we deliberately omit `size` from `contain` (same as the
              old PdfViewer). `contain: size` makes the element ignore its
              children for sizing, collapsing this wrapper to ~0 height. */}
          <div
            ref={areaRef}
            className="relative rounded-lg overflow-auto border border-border/50 bg-white"
            style={{
              contain: 'layout style paint',
              isolation: 'isolate',
              height: isFullscreen ? '100%' : '70vh',
              minHeight: isFullscreen ? 0 : '520px',
              maxHeight: isFullscreen ? 'none' : '820px',
            }}
          >
            <div className="relative w-full h-full flex items-center justify-center">
              {/* Static (NON-animated) loading label — no spinner, no pulse.
                  Replaces the old big animated "sample video" overlay. */}
              {isLoading && (
                <div className="absolute top-2 right-2 z-10 px-2.5 py-1 rounded-md bg-white/90 border border-border text-[11px] text-muted-foreground flex items-center gap-1.5 pointer-events-none">
                  <FileText className="h-3 w-3" />
                  Loading PDF…
                </div>
              )}

              <iframe
                key={reloadKey}
                src={embedUrl}
                className="border-0 bg-white"
                style={iframeStyle}
                title={title ? `${title} — PDF Viewer` : 'PDF Viewer'}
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
                // while still letting Google Drive's preview / Docs Viewer
                // render and run. `allow-forms` is required so Drive's
                // sign-in / permission prompts remain usable.
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals"
                referrerPolicy="no-referrer-when-downgrade"
                allow="autoplay; encrypted-media; fullscreen; clipboard-read; clipboard-write"
              />
            </div>
          </div>

          {/* Footnote */}
          <p className="text-[11px] text-muted-foreground mt-3 flex items-center gap-1.5">
            <FileText className="h-3 w-3" />
            Embedded inline from {sourceLabel}. Use the in-viewer zoom &amp; page controls, and the toolbar above to rotate, print, download, open, or fullscreen the document.
          </p>
        </div>
      </Card>
    </div>
  )
}
