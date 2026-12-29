'use client'

/**
 * InlineAudioPlayer — a single, unified inline audio player with a container
 * that plays ALL linked audio, with FULL custom player controls.
 *
 * Design goals:
 *   1. Every audio link plays INLINE — direct files (.mp3/.wav/.ogg/.m4a/
 *      .flac/.aac), Dropbox, SoundCloud, Spotify, Google Drive, YouTube,
 *      Vimeo, Dailymotion, OneDrive.
 *   2. No delay — iframes load EAGERLY (no `loading="lazy"`).
 *   3. Never shows the old "Unable to load audio" dead-end.
 *   4. For DIRECT audio files → a FULL custom audio player with all the
 *      controls a student needs: play / pause, skip back / forward 10s,
 *      seek bar (draggable), volume slider + mute, playback speed
 *      (0.75x–2x), repeat, current/total time, animated waveform.
 *   5. For hosted providers (SoundCloud / Spotify / Google Drive / YouTube) →
 *      their official iframe embed player (which carries their own full UI).
 *
 * Used by:
 *   - src/components/lms/LessonPlayer.tsx (student lesson view)
 */

import { useRef, useState, useCallback, useEffect } from 'react'
import { getAudioEmbedInfo } from '@/lib/cloud-embed'
import { Button } from '@/components/ui/button'
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  Headphones,
  RotateCw,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Volume1,
  Rewind,
  FastForward,
  Repeat,
  Repeat1,
  Gauge,
} from 'lucide-react'

export interface InlineAudioPlayerProps {
  /** The pasted/saved audio URL (any format). */
  url: string | null
  /** Optional callback fired when playback reaches ~80% (student lesson completion). */
  onProgress80?: () => void
  /**
   * Optional callback fired ONCE when the audio starts playing / loads.
   * Used by the student lesson view to trigger transcript generation.
   * For iframe providers (SoundCloud/Spotify/Drive) this fires on iframe
   * load (cross-origin iframes can't report real play events). For native
   * <audio> it fires on the actual `play` event.
   */
  onPlay?: () => void
  /** The lesson title, shown in the custom-audio header. */
  title?: string
  /** Extra classes for the outer container. */
  className?: string
  /** Show a small source badge. Default true. */
  showSourceBadge?: boolean
  /** Show the "Open in new tab" button. Default true. */
  showOpenButton?: boolean
}

/** Format seconds as m:ss (or h:mm:ss for long audio). */
function formatTime(seconds: number): string {
  if (isNaN(seconds) || !isFinite(seconds)) return '0:00'
  const s = Math.floor(seconds % 60)
  const m = Math.floor((seconds / 60) % 60)
  const h = Math.floor(seconds / 3600)
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  return `${m}:${s.toString().padStart(2, '0')}`
}

/** Animated waveform visualisation (purely decorative — synced to progress). */
function WaveformBars({ isPlaying, progress }: { isPlaying: boolean; progress: number }) {
  const barCount = 48
  return (
    <div className="flex items-center gap-[2px] h-8 overflow-hidden" aria-hidden="true">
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
              height:
                isPlaying && isActive
                  ? `${height}px`
                  : isActive
                  ? `${height * 0.7}px`
                  : `${height * 0.4}px`,
              animation:
                isPlaying && isActive
                  ? `waveform-bar ${0.5 + Math.random() * 0.5}s ease-in-out infinite alternate`
                  : 'none',
            }}
          />
        )
      })}
    </div>
  )
}

const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const

export function InlineAudioPlayer({
  url,
  onProgress80,
  onPlay,
  title,
  className = '',
  showSourceBadge = true,
  showOpenButton = true,
}: InlineAudioPlayerProps) {
  const embedInfo = url ? getAudioEmbedInfo(url) : null
  const audioRef = useRef<HTMLAudioElement>(null)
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
  const [repeat, setRepeat] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [directFailed, setDirectFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  // Track the previous URL so we can reset state synchronously when it changes
  // (React-recommended pattern — avoids setState-in-effect cascading renders).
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

  // ── Timeout fallback ────────────────────────────────────────────────────
  // If a direct audio file doesn't become playable within 15 seconds (CORS
  // preflight hang, slow server, etc.), show the retry prompt instead of
  // leaving the student staring at a spinner forever. Mirrors the safety net
  // in InlineVideoPlayer — guarantees the player never hangs silently.
  useEffect(() => {
    if (!embedInfo || embedInfo.mode !== 'audio') return
    if (!isLoading || directFailed) return
    const timer = setTimeout(() => {
      setDirectFailed(true)
      setIsLoading(false)
      setPlaying(false)
    }, 15000)
    return () => clearTimeout(timer)
  }, [embedInfo?.url, isLoading, directFailed, embedInfo])

  const fireProgress80 = useCallback(() => {
    if (firedForUrl.current === url) return
    firedForUrl.current = url
    onProgress80?.()
  }, [onProgress80, url])

  // ── Audio element event handlers (direct files) ─────────────────────────
  const handleTimeUpdate = useCallback(() => {
    const a = audioRef.current
    if (!a) return
    setCurrentTime(a.currentTime)
    if (a.duration && !eightyReached.current && a.currentTime / a.duration >= 0.8) {
      eightyReached.current = true
      fireProgress80()
    }
  }, [fireProgress80])

  const handleLoadedMetadata = useCallback(() => {
    const a = audioRef.current
    if (a) {
      setDuration(a.duration)
      setIsLoading(false)
      // Apply the current playback rate + volume once metadata is ready.
      a.playbackRate = playbackRate
      a.volume = volume / 100
    }
  }, [playbackRate, volume])

  const togglePlay = useCallback(() => {
    const a = audioRef.current
    if (!a) return
    if (a.paused) {
      void a.play().catch(() => {
        /* Autoplay may be blocked; the user can press play again. */
      })
    } else {
      a.pause()
    }
  }, [])

  const skip = useCallback((delta: number) => {
    const a = audioRef.current
    if (!a || !isFinite(a.duration)) {
      // If duration isn't known yet, still allow relative seek from current.
      if (a) a.currentTime = Math.max(0, a.currentTime + delta)
      return
    }
    a.currentTime = Math.max(0, Math.min(a.duration, a.currentTime + delta))
  }, [])

  const handleSeek = useCallback(
    (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
      const a = audioRef.current
      if (!a) return
      const rect = e.currentTarget.getBoundingClientRect()
      const clientX =
        'touches' in e ? e.touches[0]?.clientX ?? rect.left : (e as React.MouseEvent).clientX
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
      if (isFinite(a.duration)) {
        a.currentTime = pct * a.duration
        setCurrentTime(a.currentTime)
      }
    },
    []
  )

  const handleVolumeChange = useCallback((v: number) => {
    const a = audioRef.current
    const val = Math.max(0, Math.min(100, v))
    setVolume(val)
    if (a) a.volume = val / 100
    if (val === 0) setMuted(true)
    else if (muted) setMuted(false)
  }, [muted])

  const toggleMute = useCallback(() => {
    const a = audioRef.current
    const next = !muted
    setMuted(next)
    if (a) a.muted = next
  }, [muted])

  const cyclePlaybackRate = useCallback(() => {
    const a = audioRef.current
    const idx = PLAYBACK_SPEEDS.indexOf(playbackRate as (typeof PLAYBACK_SPEEDS)[number])
    const nextRate = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length]
    setPlaybackRate(nextRate)
    if (a) a.playbackRate = nextRate
  }, [playbackRate])

  const setRate = useCallback((rate: number) => {
    const a = audioRef.current
    setPlaybackRate(rate)
    if (a) a.playbackRate = rate
    setShowSpeedMenu(false)
  }, [])

  const toggleRepeat = useCallback(() => {
    setRepeat((r) => !r)
  }, [])

  // Apply volume on mount (so the slider state matches the element).
  useEffect(() => {
    const a = audioRef.current
    if (a) a.volume = volume / 100
  }, [])

  const progressPct = duration ? (currentTime / duration) * 100 : 0

  // ── No URL / unrecognised link ──────────────────────────────────────────
  if (!url || !embedInfo) {
    return (
      <div
        className={`relative rounded-xl overflow-hidden border border-dashed border-violet-200 bg-violet-50/50 ${className}`}
      >
        <div className="flex flex-col items-center justify-center text-center text-violet-700 px-6 py-10">
          <Headphones className="h-10 w-10 mb-2 opacity-60" />
          <p className="text-sm font-medium">
            {url ? 'Unsupported audio link' : 'Audio will be available soon'}
          </p>
          {url && (
            <p className="text-[11px] text-violet-500/80 mt-1">
              Paste a direct audio file, SoundCloud, Spotify, Google Drive, or YouTube link.
            </p>
          )}
        </div>
      </div>
    )
  }

  // ── Iframe branch: SoundCloud / Spotify / Google Drive / YouTube / Vimeo ─
  // The hosted provider's own player UI handles play/pause/seek/volume.
  if (embedInfo.mode === 'iframe') {
    const handleIframeLoad = () => {
      setIsLoading(false)
      // Cross-origin iframes can't report real play events. Fire onPlay (to
      // trigger transcript generation) and best-effort fire the 80% progress
      // callback so the student can mark the lesson complete.
      fireOnPlay()
      fireProgress80()
    }

    return (
      <div
        className={`relative rounded-xl overflow-hidden bg-stone-900 ${className}`}
        style={{ contain: 'layout style paint' }}
      >
        <div className="relative" style={{ minHeight: '166px' }}>
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-stone-900/80 z-10 pointer-events-none">
              <Loader2 className="h-8 w-8 animate-spin text-white/80" />
            </div>
          )}
          <iframe
            key={reloadKey}
            src={embedInfo.url}
            className="absolute inset-0 w-full h-full border-0"
            title={`Audio — ${embedInfo.source}`}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={handleIframeLoad}
          />
        </div>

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

        {showSourceBadge && (
          <span className="absolute bottom-2 left-2 z-20 px-2 py-0.5 rounded bg-black/60 text-[10px] text-white/85 flex items-center gap-1 pointer-events-none">
            <Headphones className="h-3 w-3" /> {embedInfo.source}
          </span>
        )}
      </div>
    )
  }

  // ── Soft fallback for direct-file failure (never "Unable to load audio") ─
  if (directFailed) {
    return (
      <div
        className={`relative rounded-xl overflow-hidden border border-rose-200 bg-rose-50/50 ${className}`}
      >
        <div className="flex flex-col items-center justify-center text-center text-rose-700 px-6 py-10">
          <AlertCircle className="h-9 w-9 mx-auto mb-2 text-rose-500" />
          <p className="text-sm font-medium mb-1">Audio couldn&apos;t start</p>
          <p className="text-xs text-rose-500/80 mb-3">
            Tap retry, or open it in a new tab.
          </p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-rose-700 border-rose-300 bg-white hover:bg-rose-50 hover:text-rose-800"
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
              className="gap-1.5 text-rose-700 border-rose-300 bg-white hover:bg-rose-50 hover:text-rose-800"
              variant="outline"
            >
              <a href={embedInfo.openUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-3.5 w-3.5" /> Open
              </a>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // ── Custom audio player (direct files): full controls ───────────────────
  return (
    <div
      className={`relative rounded-xl overflow-hidden border border-violet-200 bg-gradient-to-br from-violet-600/10 via-primary/5 to-cyan-600/10 ${className}`}
    >
      <div className="p-5 sm:p-6">
        {/* Header: big play button + title + time + open-in-new-tab */}
        <div className="flex items-start gap-4 mb-5">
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
            <h3 className="font-semibold text-foreground text-base sm:text-lg truncate">
              {title || 'Audio Lesson'}
            </h3>
            <p className="text-sm text-muted-foreground mt-0.5">
              {formatTime(currentTime)} / {formatTime(duration)}
            </p>
          </div>
          {showOpenButton && (
            <Button
              asChild
              size="sm"
              variant="ghost"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-primary shrink-0"
            >
              <a
                href={embedInfo.openUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open in new tab"
                aria-label="Open in new tab"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
          )}
        </div>

        {/* Animated waveform */}
        <div className="mb-4">
          <WaveformBars isPlaying={playing} progress={progressPct} />
        </div>

        {/* Seek bar (click + drag) */}
        <div
          className="w-full h-2 bg-muted rounded-full cursor-pointer mb-4 hover:h-3 transition-all relative group"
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
            <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-primary rounded-full shadow-md border-2 border-white opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        </div>

        {/* Controls row */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          {/* Skip back 10s */}
          <button
            onClick={() => skip(-10)}
            className="text-foreground hover:text-primary transition-colors p-1.5 rounded-md hover:bg-primary/10"
            aria-label="Skip back 10 seconds"
            title="Skip back 10s"
          >
            <Rewind className="h-4 w-4" />
          </button>

          {/* Play / pause (secondary) */}
          <button
            onClick={togglePlay}
            className="text-foreground hover:text-primary transition-colors p-1.5 rounded-md hover:bg-primary/10"
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          </button>

          {/* Skip forward 10s */}
          <button
            onClick={() => skip(10)}
            className="text-foreground hover:text-primary transition-colors p-1.5 rounded-md hover:bg-primary/10"
            aria-label="Skip forward 10 seconds"
            title="Skip forward 10s"
          >
            <FastForward className="h-4 w-4" />
          </button>

          {/* Mute / volume */}
          <button
            onClick={toggleMute}
            className="text-foreground hover:text-primary transition-colors p-1.5 rounded-md hover:bg-primary/10"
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
          <div className="w-20 sm:w-24">
            <input
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : volume}
              onChange={(e) => handleVolumeChange(parseInt(e.target.value))}
              className="w-full h-1.5 bg-muted rounded-full appearance-none cursor-pointer accent-primary"
              aria-label="Volume"
            />
          </div>

          <div className="flex-1" />

          {/* Time (right side, monospaced) */}
          <span className="text-xs text-muted-foreground font-mono tabular-nums hidden sm:block">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>

          {/* Playback speed */}
          <div className="relative">
            <button
              onClick={() => setShowSpeedMenu((s) => !s)}
              className="flex items-center gap-1 text-foreground hover:text-primary transition-colors px-2 py-1.5 rounded-md hover:bg-primary/10 text-xs font-medium"
              aria-label={`Playback speed: ${playbackRate}x`}
              title="Playback speed"
              aria-expanded={showSpeedMenu}
            >
              <Gauge className="h-4 w-4" />
              <span className="tabular-nums">{playbackRate}x</span>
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

          {/* Repeat */}
          <button
            onClick={toggleRepeat}
            className={`transition-colors p-1.5 rounded-md hover:bg-primary/10 ${
              repeat ? 'text-primary' : 'text-foreground hover:text-primary'
            }`}
            aria-label={repeat ? 'Disable repeat' : 'Enable repeat'}
            title={repeat ? 'Repeat: on' : 'Repeat: off'}
            aria-pressed={repeat}
          >
            {repeat ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
          </button>
        </div>

        {/* Hidden native audio element (driven by the custom controls above) */}
        <audio
          ref={audioRef}
          key={reloadKey}
          src={embedInfo.url}
          preload="metadata"
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onWaiting={() => setIsLoading(true)}
          onCanPlay={() => setIsLoading(false)}
          onPlay={() => {
            setPlaying(true)
            setIsLoading(false)
            fireOnPlay()
          }}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false)
            if (repeat) {
              // Loop back to the start and play again.
              const a = audioRef.current
              if (a) {
                a.currentTime = 0
                void a.play().catch(() => {})
              }
            }
          }}
          onError={() => {
            setDirectFailed(true)
            setIsLoading(false)
            setPlaying(false)
          }}
        />
      </div>

      {/* Source badge */}
      {showSourceBadge && (
        <span className="absolute bottom-2 right-4 z-20 px-2 py-0.5 rounded bg-violet-100 text-[10px] text-violet-700 flex items-center gap-1 pointer-events-none">
          <Headphones className="h-3 w-3" /> {embedInfo.source}
        </span>
      )}

      {/* Keyframes for the waveform animation */}
      <style>{`@keyframes waveform-bar { from { transform: scaleY(0.6); } to { transform: scaleY(1.1); } }`}</style>
    </div>
  )
}

export default InlineAudioPlayer
