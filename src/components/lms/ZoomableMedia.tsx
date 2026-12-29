'use client'

/**
 * ZoomableMedia — shared percentage-based size control for embedded media
 * (videos, slides, flashcards, interactive embeds).
 *
 * Why this exists: on phones and tablets the media containers are already
 * RESPONSIVE (fluid width), but responsive alone means the CONTENT renders
 * small on a narrow screen. These helpers give every learner — on ANY
 * device — an explicit, touch-friendly control to enlarge or shrink the
 * media window percentage-wise (60%–220% of the available width):
 *
 *   • `MediaSizeControl` — the control strip: [−] [slider] [+] [% badge].
 *     The % badge doubles as "reset to 100%". Tone adapts to dark video
 *     players and light content cards. Fully keyboard accessible.
 *
 *   • `ZoomableMedia` — the zoom viewport. At 100% it is the plain
 *     responsive container (fluid, no scrollbars — exactly as before).
 *     Above 100% the inner media grows wider than the viewport and the
 *     viewport pans horizontally (touch scroll on phones/tablets, wheel /
 *     drag on desktop). Below 100% the media shrinks and stays centered.
 *     The media NEVER leaks outside the viewport — there is never any
 *     page-level horizontal scrolling.
 *
 * Used by:
 *   - src/components/lms/InlineVideoPlayer.tsx  (video panel + course
 *     creation form preview)
 *   - src/components/lms/LessonPlayer.tsx       (PresentationViewer slides
 *     + EmbeddedContent flashcards)
 *   - src/components/lms/InstructorDashboard.tsx (uploaded-file video
 *     preview in the Create/Edit Lesson dialog)
 */

import { ZoomIn, ZoomOut } from 'lucide-react'

/** Smallest allowed size (percentage of the available width). */
export const ZOOM_MIN = 60
/** Largest allowed size (percentage of the available width). */
export const ZOOM_MAX = 220
/** Neutral size — exactly the responsive fluid width. */
export const ZOOM_DEFAULT = 100
/** Step for the −/+ buttons. */
export const ZOOM_STEP = 10

/** Clamp + round a zoom percentage into the allowed range. */
export function clampZoom(z: number, min: number = ZOOM_MIN, max: number = ZOOM_MAX): number {
  if (!isFinite(z)) return ZOOM_DEFAULT
  return Math.round(Math.min(max, Math.max(min, z)))
}

// ─── MediaSizeControl ────────────────────────────────────────────────────────

interface MediaSizeControlProps {
  /** Current zoom percentage (60–220). */
  zoom: number
  /** Called with the new clamped percentage on every interaction. */
  onChange: (zoom: number) => void
  /** 'dark' for video players (black surface), 'light' for content cards. */
  tone?: 'dark' | 'light'
  min?: number
  max?: number
  step?: number
  /** Accessible label + visible hint (desktop only). e.g. "Slide size". */
  label?: string
  className?: string
}

export function MediaSizeControl({
  zoom,
  onChange,
  tone = 'light',
  min = ZOOM_MIN,
  max = ZOOM_MAX,
  step = ZOOM_STEP,
  label = 'Size',
  className = '',
}: MediaSizeControlProps) {
  const dark = tone === 'dark'
  const nextSmaller = clampZoom(zoom - step, min, max)
  const nextLarger = clampZoom(zoom + step, min, max)
  const atMin = zoom <= min
  const atMax = zoom >= max

  return (
    <div
      className={`flex items-center gap-1 sm:gap-2 rounded-lg border px-2 py-1 ${
        dark ? 'border-white/10 bg-stone-950/80' : 'border-border/60 bg-muted/40'
      } ${className}`}
    >
      {/* Visible hint on desktop; announced to screen readers via controls' labels */}
      <span
        className={`hidden sm:inline text-[10px] font-medium uppercase tracking-wide shrink-0 select-none ${
          dark ? 'text-white/50' : 'text-muted-foreground'
        }`}
        aria-hidden="true"
      >
        {label}
      </span>

      {/* Decrease */}
      <button
        type="button"
        onClick={() => onChange(nextSmaller)}
        disabled={atMin}
        aria-label={`Decrease ${label.toLowerCase()} to ${nextSmaller}%`}
        title={`Smaller (−${step}%)`}
        className={`shrink-0 h-8 w-8 rounded-md flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${
          dark ? 'text-white/85 hover:bg-white/10 hover:text-white' : 'text-foreground hover:bg-accent'
        }`}
      >
        <ZoomOut className="h-4 w-4" />
      </button>

      {/* Slider — the primary fine control (works with touch, mouse, keyboard) */}
      <input
        type="range"
        min={min}
        max={max}
        step={5}
        value={zoom}
        onChange={(e) => onChange(clampZoom(parseInt(e.target.value, 10) || ZOOM_DEFAULT, min, max))}
        aria-label={`${label} percentage`}
        className={`flex-1 min-w-0 h-8 cursor-pointer ${
          dark ? 'accent-[#C19A6B]' : 'accent-primary'
        }`}
      />

      {/* Increase */}
      <button
        type="button"
        onClick={() => onChange(nextLarger)}
        disabled={atMax}
        aria-label={`Increase ${label.toLowerCase()} to ${nextLarger}%`}
        title={`Larger (+${step}%)`}
        className={`shrink-0 h-8 w-8 rounded-md flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${
          dark ? 'text-white/85 hover:bg-white/10 hover:text-white' : 'text-foreground hover:bg-accent'
        }`}
      >
        <ZoomIn className="h-4 w-4" />
      </button>

      {/* Percentage badge — doubles as the "reset to 100%" button */}
      <button
        type="button"
        onClick={() => onChange(ZOOM_DEFAULT)}
        title="Reset to 100%"
        aria-label={`Reset ${label.toLowerCase()} to 100% (currently ${zoom}%)`}
        className={`shrink-0 h-7 min-w-[44px] px-1.5 rounded-md text-[11px] font-mono tabular-nums font-semibold transition-colors ${
          dark
            ? 'bg-white/10 text-white/90 hover:bg-white/20'
            : 'bg-primary/10 text-primary hover:bg-primary/20'
        }`}
      >
        {zoom}%
      </button>
    </div>
  )
}

// ─── ZoomableMedia ───────────────────────────────────────────────────────────

interface ZoomableMediaProps {
  /** Current zoom percentage (60–220). 100 = plain responsive fluid width. */
  zoom: number
  /** The media element(s) — sized by the inner box (aspect ratio or height). */
  children: React.ReactNode
  /** Extra classes for the pan/zoom viewport (e.g. fullscreen height). */
  className?: string
  /** Classes for the sized inner media box (aspect ratios, heights). */
  innerClassName?: string
  /** Inline styles for the inner media box (e.g. auto-fit height). */
  innerStyle?: React.CSSProperties
  /**
   * How zoom above 100% behaves:
   *
   *  • 'pan' (default) — the media grows WIDER than the viewport and the
   *    viewport pans horizontally (touch scroll / wheel). Used for slides,
   *    flashcards and embeds where magnification matters more than seeing
   *    everything at once.
   *
   *  • 'grow' — used for VIDEO. The whole window grows with the zoom and is
   *    capped at the full stage width (desktop ≥1024px), so the ENTIRE video
   *    frame always stays visible — nothing is ever cut off at the sides and
   *    there is nothing to pan. Below 1024px (phones / small tablets) it
   *    falls back to the 'pan' behaviour so the enlargement feature keeps
   *    working on narrow screens.
   */
  fit?: 'pan' | 'grow'
}

/**
 * The zoom viewport. Renders the inner media box at `zoom%` of the viewport
 * width: >100% pans horizontally inside the viewport (never the page),
 * <100% shrinks and centers. At exactly 100% it behaves like a plain div.
 *
 * `contain: inline-size` is CRITICAL: it makes this viewport's intrinsic
 * (min-content) width independent of the zoomed media inside, so an
 * enlarged (220%) iframe can NEVER push the page wide on phones/tablets —
 * the enlargement stays strictly inside the viewport's pannable scroll
 * area. (`overflow-x: auto` alone does NOT stop min-content propagation
 * through block ancestors; inline-size containment does.)
 */
export function ZoomableMedia({
  zoom,
  children,
  className = '',
  innerClassName = '',
  innerStyle,
  fit = 'pan',
}: ZoomableMediaProps) {
  const z = clampZoom(zoom)
  const pan = z > 100

  // ── 'grow' mode (video) ────────────────────────────────────────────────
  // The zoom percentage is passed to CSS via the --zm-z custom property;
  // the .zm-grow rule (globals.css) resolves the box width:
  //   desktop (≥1024px): width: min(z%, 100%)  → grows up to the FULL stage
  //     width, so the whole video frame is always visible (never cut).
  //   <1024px: width: z% → may exceed the viewport and pans (previous
  //     behaviour, keeps the enlarge feature usable on narrow screens).
  if (fit === 'grow') {
    return (
      <div
        className={`w-full overflow-x-auto overflow-y-hidden ${className}`}
        style={{
          overscrollBehaviorX: 'contain',
          contain: 'inline-size',
          '--zm-z': z,
        } as React.CSSProperties}
      >
        <div
          className={`relative zm-grow ${z < 100 ? 'mx-auto' : ''} ${innerClassName}`}
          style={innerStyle}
        >
          {children}
        </div>
      </div>
    )
  }

  return (
    <div
      className={`w-full ${pan ? 'overflow-x-auto overflow-y-hidden' : ''} ${className}`}
      style={{ overscrollBehaviorX: 'contain', contain: 'inline-size' } as React.CSSProperties}
    >
      <div
        className={`relative ${z < 100 ? 'mx-auto' : ''} ${innerClassName}`}
        style={{ width: `${z}%`, ...innerStyle }}
      >
        {children}
      </div>
    </div>
  )
}
