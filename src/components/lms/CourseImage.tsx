'use client'

import { useState } from 'react'
import { BookOpen } from 'lucide-react'
import {
  normalizeImageUrl,
  getDriveImageFallbacks,
} from '@/lib/cloud-embed'

interface CourseImageProps {
  /** Raw image URL (uploaded /uploads/ path, direct URL, Google Drive link, or Dropbox share link). */
  src: string | null | undefined
  /** Alt text for the image. */
  alt: string
  /** Tailwind classes for the wrapper (the outer container). */
  className?: string
  /** Tailwind classes for the <img> element itself. Defaults to `w-full h-full object-cover`. */
  imgClassName?: string
  /** Whether to show the BookOpen placeholder icon when no image / image fails. */
  showPlaceholder?: boolean
  /** Whether to apply the hover-zoom transition (used by CourseCard). */
  hoverZoom?: boolean
}

/**
 * Resilient course image renderer.
 *
 * - Normalises the URL (handles Google Drive / Dropbox share links).
 * - If the primary URL fails to load, tries the Drive fallbacks
 *   (drive.google.com/thumbnail, drive.google.com/uc, lh3 without size).
 * - If all URLs fail (or no URL was provided), shows a BookOpen placeholder.
 *
 * Used by CourseCard, CourseDetail, and InstructorDashboard course lists so
 * that image rendering behaves consistently across the whole app.
 */
export function CourseImage({
  src,
  alt,
  className = '',
  imgClassName = 'w-full h-full object-cover',
  showPlaceholder = true,
  hoverZoom = false,
}: CourseImageProps) {
  // The list of candidate URLs to try. Index 0 is the primary normalized URL.
  const candidates = buildCandidateUrls(src)
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)

  // Track the previous source URL so we can reset the attempt counter when
  // the parent passes a different `src` (avoids stale fallback state from
  // a previous course). This is the "adjusting state during render" pattern
  // recommended by React docs (avoids useEffect+setState cascading renders).
  const [prevSrc, setPrevSrc] = useState(src)
  if (src !== prevSrc) {
    setPrevSrc(src)
    setAttempt(0)
    setFailed(false)
  }

  // No image at all → show placeholder.
  if (candidates.length === 0) {
    return (
      <div className={`flex items-center justify-center ${className}`}>
        {showPlaceholder && <BookOpen className="h-12 w-12 text-primary/30" />}
      </div>
    )
  }

  // All candidates exhausted → show placeholder.
  if (failed) {
    return (
      <div className={`flex items-center justify-center ${className}`}>
        {showPlaceholder && <BookOpen className="h-12 w-12 text-primary/30" />}
      </div>
    )
  }

  const currentUrl = candidates[attempt]

  return (
    <img
      src={currentUrl}
      alt={alt}
      className={`${imgClassName} ${hoverZoom ? 'group-hover:scale-105 transition-transform duration-300' : ''}`}
      onError={() => {
        if (attempt + 1 < candidates.length) {
          // Try the next fallback URL.
          setAttempt(attempt + 1)
        } else {
          // All candidates failed — show placeholder.
          setFailed(true)
        }
      }}
    />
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
