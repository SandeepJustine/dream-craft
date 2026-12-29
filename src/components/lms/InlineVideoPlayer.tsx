'use client'

/**
 * InlineVideoPlayer — a single, unified inline video player with a container
 * that plays ALL linked videos, with FULL custom player controls.
 *
 * Design goals:
 *   1. Every video link plays INLINE — YouTube, Google Drive, Vimeo,
 *      Dailymotion, OneDrive, Dropbox, and direct file URLs (.mp4, .webm …).
 *   2. No delay — iframes load EAGERLY (no `loading="lazy"`), so the player
 *      appears the instant a link is pasted / a lesson is opened.
 *   3. NEVER shows the native browser error overlay ("There was a problem
 *      playing this video. Learn More" / "Unable to load video. Try again.
 *      Learn More"). The native `<video>` element is rendered WITHOUT the
 *      `controls` attribute — all controls are custom React UI — so the
 *      browser's built-in error text can NEVER appear. When a direct file
 *      genuinely cannot play, a soft "Video couldn't start" retry/open
 *      prompt is shown instead.
 *   4. For DIRECT video files → a FULL custom video player with all the
 *      controls a student needs: play / pause, skip back / forward 10s,
 *      seek bar (draggable), volume slider + mute, playback speed
 *      (0.75x–2x), current/total time, fullscreen, click-to-play on the
 *      video surface.
 *   5. For hosted providers (YouTube / Drive / Vimeo / Dailymotion) →
 *      their official iframe embed player (which carries their own full UI).
 *   6. Timeout fallback — if a direct file doesn't become playable within
 *      15 seconds (e.g. CORS preflight hang, slow server), the soft retry
 *      prompt is shown instead of leaving the student staring at a spinner.
 *
 * Used by:
 *   - src/components/lms/LessonPlayer.tsx       (student lesson view)
 *   - src/components/lms/InstructorDashboard.tsx (course creation form preview)
 */

import { useRef, useState, useCallback, useEffect } from 'react'
import { getVideoEmbedInfo } from '@/lib/cloud-embed'
import { MediaSizeControl, ZoomableMedia, ZOOM_DEFAULT, clampZoom } from '@/components/lms/ZoomableMedia'
import { Button } from '@/components/ui/button'
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  Video,
  RotateCw,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Volume1,
  Rewind,
  FastForward,
  Maximize,
  Minimize,
  Gauge,
} from 'lucide-react'

export interface InlineVideoPlayerProps {
  /** The pasted/saved video URL (any format). */
  url: string | null
  /** Optional callback fired when playback reaches ~80% (student lesson completion). */
  onProgress80?: () => void
  /**
   * Optional callback fired ONCE when the video starts playing / loads.
   * Used by the student lesson view to trigger transcript generation.
   * For iframe providers (YouTube/Drive) this fires on iframe load (the
   * closest reliable signal — cross-origin iframes can't report real play
   * events). For native <video> it fires on the actual `play` event.
   */
  onPlay?: () => void
  /** Extra classes for the outer container. */
  className?: string
  /**
   * Aspect/size class for the video area. Defaults to "aspect-video" (16:9).
   * Pass e.g. "h-40" for a compact fixed-height preview in forms.
   */
  aspectClassName?: string
  /** Show a small source badge in the bottom-left corner. Default true. */
  showSourceBadge?: boolean
  /** Show the "Open in new tab" button in the top-right corner. Default true. */
  showOpenButton?: boolean
  /**
   * Show the percentage-wise size control (60%–220%) under the video so the
   * learner can enlarge / shrink the video window on ANY device — including
   * phones and tablets, where the responsive container alone renders the
   * video small. Above 100% the viewport pans horizontally inside the
   * player (never the page). Default true.
   */
  enableZoom?: boolean
  /**
   * How zoom above 100% behaves — forwarded to ZoomableMedia:
   *  • 'pan' (default) — the video grows wider than the player and pans.
   *  • 'grow' — the video WINDOW grows with the zoom, capped at the full
   *    stage width on desktop so the ENTIRE video frame stays visible
   *    (nothing cut off). Used by the student lesson view.
   */
  zoomFit?: 'pan' | 'grow'
}

/** Format seconds as m:ss (or h:mm:ss for long videos). */
function formatTime(seconds: number): string {
  if (isNaN(seconds) || !isFinite(seconds)) return '0:00'
  const s = Math.floor(seconds % 60)
  const m = Math.floor((seconds / 60) % 60)
  const h = Math.floor(seconds / 3600)
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  return `${m}:${s.toString().padStart(2, '0')}`
}

const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const

export function InlineVideoPlayer({
  url,
  onProgress80,
  onPlay,
  className = '',
  aspectClassName = 'aspect-video',
  showSourceBadge = true,
  showOpenButton = true,
  enableZoom = true,
  zoomFit = 'pan',
}: InlineVideoPlayerProps) {
  const embedInfo = url ? getVideoEmbedInfo(url) : null

  // ── Percentage-wise size control (60%–220%) ─────────────────────────
  // 100% = the plain responsive fluid width. Lets the learner enlarge the
  // video window on phones/tablets (where responsive alone renders it
  // small) or shrink it on desktop, percentage-wise.
  const [zoom, setZoom] = useState(ZOOM_DEFAULT)
  const handleZoomChange = useCallback((z: number) => setZoom(clampZoom(z)), [])
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  // Tracks the URL we've already fired onProgress80 for (once per URL).
  const firedForUrl = useRef<string | null>(null)
  // Tracks the URL we've already fired onPlay for (once per URL).
  const playFiredForUrl = useRef<string | null>(null)
  const eightyReached = useRef(false)

  const fireOnPlay = useCallback(() => {
    if (playFiredForUrl.current === url) return
    playFiredForUrl.current = url
    onPlay?.()
  }, [onPlay, url])

  // ── Custom player state (direct files only) ─────────────────────────────
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(80)
  const [muted, setMuted] = useState(false)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [showSpeedMenu, setShowSpeedMenu] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [directFailed, setDirectFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [showControls, setShowControls] = useState(true)
  // Track the previous URL so we can reset state synchronously when it changes
  const [prevUrl, setPrevUrl] = useState(url)
  if (url !== prevUrl) {
    setPrevUrl(url)
    setIsLoading(true)
    setDirectFailed(false)
    setPlaying(false)
    setCurrentTime(0)
    setDuration(0)
  }
  // Reset the per-URL ref in an effect (refs must not be mutated during render).
  useEffect(() => {
    eightyReached.current = false
  }, [url])

  const fireProgress80 = useCallback(() => {
    if (firedForUrl.current === url) return
    firedForUrl.current = url
    onProgress80?.()
  }, [onProgress80, url])

  // ── Timeout fallback ────────────────────────────────────────────────────
  // If a direct video file doesn't become playable within 15 seconds (CORS
  // preflight hang, slow server, etc.), show the retry prompt instead of
  // leaving the student staring at a spinner forever. This is the safety net
  // that guarantees the native browser error NEVER shows — even when the
  // <video> element's onError event is slow or doesn't fire.
  useEffect(() => {
    if (!embedInfo || embedInfo.mode !== 'video') return
    if (!isLoading || directFailed) return
    const timer = setTimeout(() => {
      // If still loading after 15s, give up and show the retry prompt.
      setDirectFailed(true)
      setIsLoading(false)
      setPlaying(false)
    }, 15000)
    return () => clearTimeout(timer)
  }, [embedInfo?.url, isLoading, directFailed, embedInfo])

  // ── Fullscreen change listener ──────────────────────────────────────────
  useEffect(() => {
    const handler = () => {
      setIsFullscreen(!!document.fullscreenElement)
    }
    document.addEventListener('fullscreenchange', handler)
    return () => document.removeEventListener('fullscreenchange', handler)
  }, [])

  // ── Video element event handlers (direct files) ─────────────────────────
  const handleTimeUpdate = useCallback(() => {
    const v = videoRef.current
    if (!v) return
    setCurrentTime(v.currentTime)
    if (v.duration && !eightyReached.current && v.currentTime / v.duration >= 0.8) {
      eightyReached.current = true
      fireProgress80()
    }
  }, [fireProgress80])

  const handleLoadedMetadata = useCallback(() => {
    const v = videoRef.current
    if (v) {
      setDuration(v.duration)
      setIsLoading(false)
      v.playbackRate = playbackRate
      v.volume = volume / 100
    }
  }, [playbackRate, volume])

  const togglePlay = useCallback(() => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      void v.play().catch(() => {
        /* Autoplay may be blocked; the user can press play again. */
      })
    } else {
      v.pause()
    }
  }, [])

  const skip = useCallback((delta: number) => {
    const v = videoRef.current
    if (!v || !isFinite(v.duration)) {
      if (v) v.currentTime = Math.max(0, v.currentTime + delta)
      return
    }
    v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + delta))
  }, [])

  const handleSeek = useCallback(
    (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
      const v = videoRef.current
      if (!v) return
      const rect = e.currentTarget.getBoundingClientRect()
      const clientX =
        'touches' in e ? e.touches[0]?.clientX ?? rect.left : (e as React.MouseEvent).clientX
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
      if (isFinite(v.duration)) {
        v.currentTime = pct * v.duration
        setCurrentTime(v.currentTime)
      }
    },
    []
  )

  const handleVolumeChange = useCallback((v: number) => {
    const vid = videoRef.current
    const val = Math.max(0, Math.min(100, v))
    setVolume(val)
    if (vid) vid.volume = val / 100
    if (val === 0) setMuted(true)
    else if (muted) setMuted(false)
  }, [muted])

  const toggleMute = useCallback(() => {
    const vid = videoRef.current
    const next = !muted
    setMuted(next)
    if (vid) vid.muted = next
  }, [muted])

  const cyclePlaybackRate = useCallback(() => {
    const v = videoRef.current
    const idx = PLAYBACK_SPEEDS.indexOf(playbackRate as (typeof PLAYBACK_SPEEDS)[number])
    const nextRate = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length]
    setPlaybackRate(nextRate)
    if (v) v.playbackRate = nextRate
  }, [playbackRate])

  const setRate = useCallback((rate: number) => {
    const v = videoRef.current
    setPlaybackRate(rate)
    if (v) v.playbackRate = rate
    setShowSpeedMenu(false)
  }, [])

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {
        /* Fullscreen may be blocked; ignore. */
      })
    } else {
      void document.exitFullscreen?.().catch(() => {})
    }
  }, [])

  // Apply volume on mount (so the slider state matches the element).
  useEffect(() => {
    const v = videoRef.current
    if (v) v.volume = volume / 100
  }, [])

  const progressPct = duration ? (currentTime / duration) * 100 : 0

  // Auto-hide controls after 3s of playing (re-show on mouse move).
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => setShowControls(false), 3000)
    return () => clearTimeout(timer)
  }, [playing, currentTime])

  const handleMouseMove = useCallback(() => {
    setShowControls(true)
  }, [])

  // ── No URL / unrecognised link ──────────────────────────────────────────
  if (!url || !embedInfo) {
    return (
      <div
        className={`relative rounded-xl overflow-hidden bg-stone-900 ${aspectClassName} ${className}`}
      >
        <div className="absolute inset-0 flex items-center justify-center text-center text-white/60 px-4">
          <div>
            <Video className="h-10 w-10 mx-auto mb-2 opacity-50" />
            <p className="text-sm">
              {url ? 'Unsupported video link' : 'Video will be available soon'}
            </p>
            {url && (
              <p className="text-[11px] text-white/45 mt-1">
                Paste a YouTube, Google Drive, Vimeo, Dailymotion or direct video URL.
              </p>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── Iframe branch: YouTube / Google Drive / Vimeo / Dailymotion / OneDrive ─
  // Eager loading (NO `loading="lazy"`) so the player appears without delay.
  if (embedInfo.mode === 'iframe') {
    const handleIframeLoad = () => {
      setIsLoading(false)
      // The embedded player has loaded — this is the closest reliable signal
      // that the video is ready/starting (cross-origin iframes can't report
      // real play events). Fire onPlay to trigger transcript generation, and
      // best-effort fire the 80% progress callback so the student can mark
      // the lesson complete.
      fireOnPlay()
      fireProgress80()
    }

    return (
      <div
        className={`relative rounded-xl overflow-hidden bg-stone-900 ${className}`}
        style={{ contain: 'layout style paint' }}
      >
        {/* Video area — overlays anchor here so they stay pinned to the
            VISIBLE video surface even when the zoom viewport pans. */}
        <div className="relative">
          <ZoomableMedia zoom={zoom} innerClassName={aspectClassName} fit={zoomFit}>
            {isLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-stone-900/80 z-10 pointer-events-none">
                <Loader2 className="h-9 w-9 animate-spin text-white/80" />
              </div>
            )}
            <iframe
              key={reloadKey}
              src={embedInfo.url}
              className="absolute inset-0 w-full h-full border-0"
              title={`Video — ${embedInfo.source}`}
              // Eager loading — no delay. (Explicitly NOT "lazy".)
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={handleIframeLoad}
            />
          </ZoomableMedia>

          {/* Open-in-new-tab button (top-right) */}
          {showOpenButton && (
            <div className="absolute top-2 right-2 z-20">
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-7 w-7 p-0 bg-black/50 border-white/20 text-white hover:bg-black/70 hover:text-white"
              >
                <a
                  href={embedInfo.openUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open in new tab"
                  aria-label="Open in new tab"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            </div>
          )}

          {/* Source badge (bottom-left) */}
          {showSourceBadge && (
            <span className="absolute bottom-2 left-2 z-20 px-2 py-0.5 rounded bg-black/60 text-[10px] text-white/85 flex items-center gap-1 pointer-events-none">
              <Video className="h-3 w-3" /> {embedInfo.source}
            </span>
          )}
        </div>

        {/* Percentage-wise size control (60%–220%) — lets the learner
            enlarge the video on phones/tablets and shrink it on desktop. */}
        {enableZoom && (
          <div className="px-2 py-2">
            <MediaSizeControl
              tone="dark"
              zoom={zoom}
              onChange={handleZoomChange}
              label="Video size"
            />
          </div>
        )}
      </div>
    )
  }

  // ── Soft fallback for direct-file failure ───────────────────────────────
  // NEVER shows the native browser error ("There was a problem playing this
  // video. Learn More" / "Unable to load video. Try again. Learn More").
  // The native <video> element has no `controls` attribute, so its built-in
  // error overlay can NEVER appear — this retry prompt is the only error UI.
  if (directFailed) {
    return (
      <div
        className={`relative rounded-xl overflow-hidden bg-stone-900 ${aspectClassName} ${className}`}
      >
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-white/75 px-4">
          <AlertCircle className="h-9 w-9 mx-auto mb-2 text-amber-400" />
          <p className="text-sm font-medium mb-1">Video couldn&apos;t start</p>
          <p className="text-xs text-white/55 mb-3">
            Tap retry, or open it in a new tab.
          </p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-white border-white/30 bg-white/10 hover:bg-white/20 hover:text-white"
              onClick={() => {
                setDirectFailed(false)
                setIsLoading(true)
                setReloadKey((k) => k + 1)
              }}
            >
              <RotateCw className="h-3.5 w-3.5" /> Retry
            </Button>
            <Button
              asChild
              size="sm"
              className="gap-1.5 text-white border-white/30 bg-white/10 hover:bg-white/20 hover:text-white"
              variant="outline"
            >
              <a href={embedInfo.openUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-3.5 w-3.5" /> Open
              </a>
            </Button>
          </div>
        </div>

        {/* Source badge (bottom-left) */}
        {showSourceBadge && (
          <span className="absolute bottom-2 left-2 z-20 px-2 py-0.5 rounded bg-black/60 text-[10px] text-white/85 flex items-center gap-1 pointer-events-none">
            <Video className="h-3 w-3" /> {embedInfo.source}
          </span>
        )}
      </div>
    )
  }

  // ── Custom video player (direct files): full controls ───────────────────
  // NO native `controls` attribute → the browser's built-in error overlay
  // ("There was a problem playing this video. Learn More") can NEVER appear.
  // All controls are custom React UI, mirroring InlineAudioPlayer.
  return (
    <div
      ref={containerRef}
      className={`relative rounded-xl overflow-hidden bg-stone-900 group ${className}`}
      onMouseMove={handleMouseMove}
      style={isFullscreen ? { height: '100vh' } : undefined}
    >
      {/* Video area — overlays and the controls bar anchor here so they span
          the VISIBLE surface even when the zoom viewport pans horizontally. */}
      <div className={`relative ${isFullscreen ? 'h-screen' : ''}`}>
        <ZoomableMedia
          zoom={zoom}
          className={isFullscreen ? 'h-full' : ''}
          innerClassName={isFullscreen ? 'h-full' : aspectClassName}
          fit={zoomFit}
        >
          {/* Loading spinner overlay */}
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-stone-900/60 z-10 pointer-events-none">
              <Loader2 className="h-9 w-9 animate-spin text-white/80" />
            </div>
          )}

          {/* Big center play button (when paused & not loading) */}
          {!playing && !isLoading && (
            <button
              onClick={togglePlay}
              className="absolute inset-0 z-10 flex items-center justify-center bg-black/20 hover:bg-black/30 transition-colors"
              aria-label="Play video"
            >
              <span className="w-16 h-16 rounded-full bg-white/90 text-stone-900 flex items-center justify-center shadow-2xl hover:scale-110 transition-transform">
                <Play className="h-7 w-7 ml-1" />
              </span>
            </button>
          )}

          {/* The video element — NO `controls` attribute (critical: prevents the
              native "There was a problem playing this video" error overlay). */}
          <video
            ref={videoRef}
            key={reloadKey}
            src={embedInfo.url}
            className="absolute inset-0 w-full h-full object-contain"
            playsInline
            onClick={togglePlay}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoadedMetadata}
            onWaiting={() => setIsLoading(true)}
            onCanPlay={() => setIsLoading(false)}
            onPlaying={() => setIsLoading(false)}
            onPlay={() => {
              setPlaying(true)
              setIsLoading(false)
              fireOnPlay()
            }}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() => {
              setDirectFailed(true)
              setIsLoading(false)
              setPlaying(false)
            }}
          />
        </ZoomableMedia>

      {/* Custom controls bar — fades out during playback, reappears on hover */}
      <div
        className={`absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/80 via-black/50 to-transparent px-3 pb-2 pt-8 transition-opacity duration-300 ${
          showControls || !playing ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Seek bar (click + drag) */}
        <div
          className="w-full h-1.5 bg-white/30 rounded-full cursor-pointer mb-2 hover:h-2.5 transition-all relative group/seek"
          onClick={handleSeek}
          role="slider"
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={Math.floor(duration) || 0}
          aria-valuenow={Math.floor(currentTime)}
          aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') { e.preventDefault(); skip(-5) }
            if (e.key === 'ArrowRight') { e.preventDefault(); skip(5) }
          }}
        >
          <div
            className="h-full bg-primary rounded-full transition-[width] duration-100 relative"
            style={{ width: `${progressPct}%` }}
          >
            <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-primary rounded-full shadow-md border-2 border-white opacity-0 group-hover/seek:opacity-100 transition-opacity" />
          </div>
        </div>

        {/* Controls row */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap text-white">
          {/* Skip back 10s */}
          <button
            onClick={() => skip(-10)}
            className="text-white hover:text-primary transition-colors p-1.5 rounded-md hover:bg-white/10"
            aria-label="Skip back 10 seconds"
            title="Skip back 10s"
          >
            <Rewind className="h-4 w-4" />
          </button>

          {/* Play / pause */}
          <button
            onClick={togglePlay}
            className="text-white hover:text-primary transition-colors p-1.5 rounded-md hover:bg-white/10"
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          </button>

          {/* Skip forward 10s */}
          <button
            onClick={() => skip(10)}
            className="text-white hover:text-primary transition-colors p-1.5 rounded-md hover:bg-white/10"
            aria-label="Skip forward 10 seconds"
            title="Skip forward 10s"
          >
            <FastForward className="h-4 w-4" />
          </button>

          {/* Mute / volume */}
          <button
            onClick={toggleMute}
            className="text-white hover:text-primary transition-colors p-1.5 rounded-md hover:bg-white/10"
            aria-label={muted ? 'Unmute' : 'Mute'}
            title={muted ? 'Unmute' : 'Mute'}
          >
            {muted || volume === 0 ? (
              <VolumeX className="h-4 w-4" />
            ) : volume < 50 ? (
              <Volume1 className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
          <div className="w-16 sm:w-24">
            <input
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : volume}
              onChange={(e) => handleVolumeChange(parseInt(e.target.value))}
              className="w-full h-1.5 bg-white/30 rounded-full appearance-none cursor-pointer accent-primary"
              aria-label="Volume"
            />
          </div>

          {/* Time (left side) */}
          <span className="text-xs text-white/80 font-mono tabular-nums ml-1">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>

          <div className="flex-1" />

          {/* Playback speed */}
          <div className="relative">
            <button
              onClick={() => setShowSpeedMenu((s) => !s)}
              className="flex items-center gap-1 text-white hover:text-primary transition-colors px-1.5 py-1 rounded-md hover:bg-white/10 text-xs font-medium"
              aria-label={`Playback speed: ${playbackRate}x`}
              title="Playback speed"
              aria-expanded={showSpeedMenu}
            >
              <Gauge className="h-4 w-4" />
              <span className="tabular-nums hidden sm:inline">{playbackRate}x</span>
            </button>
            {showSpeedMenu && (
              <>
                {/* Click-away catcher */}
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowSpeedMenu(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 bottom-full mb-2 z-40 bg-popover text-popover-foreground border border-border rounded-md shadow-lg py-1 min-w-[88px]">
                  {PLAYBACK_SPEEDS.map((rate) => (
                    <button
                      key={rate}
                      onClick={() => setRate(rate)}
                      className={`w-full text-left px-3 py-1.5 text-xs hover:bg-accent hover:text-accent-foreground transition-colors ${
                        rate === playbackRate ? 'font-semibold text-primary' : ''
                      }`}
                    >
                      {rate}x{rate === 1 ? ' (Normal)' : ''}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Fullscreen */}
          <button
            onClick={toggleFullscreen}
            className="text-white hover:text-primary transition-colors p-1.5 rounded-md hover:bg-white/10"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Open-in-new-tab button (top-right) */}
      {showOpenButton && (
        <div className="absolute top-2 right-2 z-30">
          <Button
            asChild
            size="sm"
            variant="outline"
            className="h-7 w-7 p-0 bg-black/50 border-white/20 text-white hover:bg-black/70 hover:text-white"
          >
            <a
              href={embedInfo.openUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open in new tab"
              aria-label="Open in new tab"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Button>
        </div>
      )}

      {/* Source badge (bottom-left) */}
      {showSourceBadge && (
        <span className="absolute bottom-2 left-2 z-30 px-2 py-0.5 rounded bg-black/60 text-[10px] text-white/85 flex items-center gap-1 pointer-events-none">
          <Video className="h-3 w-3" /> {embedInfo.source}
        </span>
      )}
      </div>

      {/* Percentage-wise size control (60%–220%) — lets the learner enlarge
          the video on phones/tablets and shrink it on desktop. Hidden in
          fullscreen (the video already fills the screen there). */}
      {enableZoom && !isFullscreen && (
        <div className="px-2 py-2">
          <MediaSizeControl
            tone="dark"
            zoom={zoom}
            onChange={handleZoomChange}
            label="Video size"
          />
        </div>
      )}
    </div>
  )
}

export default InlineVideoPlayer
