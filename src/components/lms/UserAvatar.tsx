'use client'

import { useState } from 'react'
import {
  normalizeImageUrl,
  getDriveImageFallbacks,
} from '@/lib/cloud-embed'

interface UserAvatarProps {
  /** Raw avatar URL (uploaded /uploads/ path, direct URL, Google Drive share link, or Dropbox link). */
  src: string | null | undefined
  /** User's display name (used for initials fallback + alt text). */
  name: string
  /** Tailwind classes for the outer wrapper (size, border, etc.). */
  className?: string
  /** Tailwind classes for the fallback (background/text). */
  fallbackClassName?: string
}

// Status of the current image load attempt.
type LoadStatus = 'idle' | 'loading' | 'loaded' | 'error'

/**
 * Resilient user avatar renderer.
 *
 * Uses a plain <img> tag with explicit onLoad/onError tracking instead of
 * Radix UI's AvatarImage (which has an internal loading-status state that
 * can get "stuck" showing the fallback even after the image loads —
 * especially when the src changes from null to a URL after an upload).
 *
 * Features:
 * - Normalises the URL (handles Google Drive / Dropbox share links).
 * - If the primary URL fails to load, tries the Drive fallback URLs.
 * - Shows initials while loading and on failure.
 * - Immediately re-attempts when the src prop changes.
 * - Uses the `key` prop on <img> to force a fresh load whenever the URL
 *   changes (ensures onLoad/onError fire for the new image).
 *
 * Drop-in replacement for `<Avatar><AvatarImage/><AvatarFallback/></Avatar>`.
 */
export function UserAvatar({
  src,
  name,
  className = 'h-9 w-9',
  fallbackClassName = 'bg-primary/10 text-primary text-xs font-semibold',
}: UserAvatarProps) {
  // Build the list of candidate URLs to try (primary + Drive fallbacks).
  const candidates = buildCandidateUrls(src)

  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<LoadStatus>(candidates.length > 0 ? 'loading' : 'idle')

  // Reset whenever the src changes (e.g., after uploading a new photo).
  // This is the "adjusting state during render" pattern recommended by
  // React docs — see https://react.dev/reference/react/useState#storing-information-from-previous-renders
  const [prevSrc, setPrevSrc] = useState(src)
  if (src !== prevSrc) {
    setPrevSrc(src)
    setAttempt(0)
    setStatus(candidates.length > 0 ? 'loading' : 'idle')
  }

  // If we've exhausted all fallback URLs for the current src, clamp attempt
  // so it stays in range (defensive — shouldn't normally happen).
  const safeAttempt = Math.min(attempt, Math.max(0, candidates.length - 1))
  const currentUrl = candidates.length > 0 ? candidates[safeAttempt] : null

  const handleError = () => {
    if (safeAttempt + 1 < candidates.length) {
      // Try the next fallback URL.
      setAttempt(safeAttempt + 1)
      setStatus('loading')
    } else {
      // All candidates failed — show initials.
      setStatus('error')
    }
  }

  const handleLoad = () => {
    setStatus('loaded')
  }

  const initials = getInitials(name || 'User')

  // No image at all or all URLs failed → show initials only.
  if (!currentUrl || status === 'error') {
    return (
      <div
        className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full ${className}`}
      >
        <div className={`flex h-full w-full items-center justify-center rounded-full ${fallbackClassName}`}>
          <span>{initials}</span>
        </div>
      </div>
    )
  }

  // Image is loading or has loaded → show the <img> with initials behind it.
  // The <img> sits on top. While loading, the img has opacity-0 (transparent),
  // so the initials are visible behind it. Once loaded, opacity transitions
  // to 100% and the img covers the initials.
  //
  // The `key` prop on the <img> is set to currentUrl so React creates a
  // brand-new <img> element whenever the URL changes — this guarantees the
  // browser fires onLoad/onError for the new image (cached images can
  // sometimes not re-fire these events on a simple src change).
  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full ${className}`}
    >
      {/* Initials layer (always rendered, behind the image) */}
      <div className={`absolute inset-0 flex items-center justify-center rounded-full ${fallbackClassName}`}>
        <span>{initials}</span>
      </div>
      {/* Image layer (on top, covers initials once loaded) */}
      <img
        key={currentUrl}
        src={currentUrl}
        alt={name || 'User avatar'}
        onLoad={handleLoad}
        onError={handleError}
        className={`absolute inset-0 h-full w-full rounded-full object-cover transition-opacity duration-200 ${
          status === 'loaded' ? 'opacity-100' : 'opacity-0'
        }`}
        draggable={false}
      />
    </div>
  )
}

/**
 * Build the list of URLs to try, in order:
 * 1. The primary normalized URL (from normalizeImageUrl).
 * 2. The Drive fallback URLs (only for Drive links).
 */
function buildCandidateUrls(src: string | null | undefined): string[] {
  const primary = normalizeImageUrl(src)
  if (!primary) return []
  const fallbacks = getDriveImageFallbacks(src)
  // De-duplicate (the primary URL may already be in the fallback list).
  const seen = new Set<string>()
  const result: string[] = []
  for (const url of [primary, ...fallbacks]) {
    if (url && !seen.has(url)) {
      seen.add(url)
      result.push(url)
    }
  }
  return result
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}
