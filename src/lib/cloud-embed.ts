/**
 * Cloud-embed URL helpers.
 *
 * Detects the source of a pasted media URL (Google Drive, Google Slides,
 * Google Docs, YouTube, Vimeo, Dropbox, OneDrive, SlideShare, or a direct
 * file) and converts it into an embeddable URL that can safely be loaded
 * inside an <iframe> or <video>/<audio> element.
 *
 * The goal: no matter what kind of link an instructor pastes — a Google
 * Drive "share" link, a Google Slides "edit" link, a raw .pptx file URL,
 * a YouTube watch URL, etc. — the lesson player should be able to render
 * it inline.
 */

export type EmbedKind =
  | 'google-drive-file' // drive.google.com/file/d/FILE_ID/...
  | 'google-drive-folder' // drive.google.com/drive/folders/...
  | 'google-slides' // docs.google.com/presentation/d/FILE_ID/...
  | 'google-docs' // docs.google.com/document/d/FILE_ID/...
  | 'google-sheets' // docs.google.com/spreadsheets/d/FILE_ID/...
  | 'google-forms' // docs.google.com/forms/d/FILE_ID/...
  | 'youtube'
  | 'vimeo'
  | 'dailymotion'
  | 'dropbox'
  | 'onedrive'
  | 'slideshare'
  | 'prezi'
  | 'direct-video' // .mp4 .webm .ogg .mov .m4v
  | 'direct-audio' // .mp3 .wav .ogg .m4a .flac
  | 'direct-pdf' // .pdf
  | 'direct-office' // .ppt .pptx .odp .doc .docx .xls .xlsx
  | 'webpage' // generic http(s) page — render in sandboxed iframe
  | 'unknown'

export interface EmbedResult {
  kind: EmbedKind
  /** URL safe to use as the `src` of an <iframe>. Undefined for direct media. */
  embedUrl?: string
  /** URL safe to use as the `src` of a <video>/<audio> element. */
  directUrl?: string
  /** A Google Drive file id when one was extracted. */
  fileId?: string
  /** The original untouched URL. */
  originalUrl: string
  /** Human-readable source name, e.g. "Google Drive", "YouTube". */
  source: string
  /** Whether this content is a slide deck / presentation. */
  isPresentation: boolean
  /** Whether this content is a document (PDF / Docs / Word). */
  isDocument: boolean
  /** Whether this content is a video. */
  isVideo: boolean
  /** Whether this content is an audio file. */
  isAudio: boolean
}

const VIDEO_EXT = /\.(mp4|webm|ogg|ogv|mov|m4v|mkv|avi)(\?|#|$)/i
const AUDIO_EXT = /\.(mp3|wav|ogg|oga|m4a|flac|aac)(\?|#|$)/i
const PDF_EXT = /\.pdf(\?|#|$)/i
const OFFICE_EXT = /\.(ppt|pptx|odp|pps|ppsx|doc|docx|odt|xls|xlsx|ods)(\?|#|$)/i
const PRESENTATION_EXT = /\.(ppt|pptx|odp|pps|ppsx)(\?|#|$)/i

/** Extract a Google Drive file id from any Google Drive URL shape. */
export function extractGoogleDriveFileId(url: string): string | null {
  // drive.google.com/file/d/FILE_ID/...
  let m = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/)
  if (m) return m[1]
  // docs.google.com/{document,presentation,spreadsheets,forms}/d/FILE_ID/...
  m = url.match(/docs\.google\.com\/(?:document|presentation|spreadsheets|forms)\/d\/([a-zA-Z0-9_-]{10,})/)
  if (m) return m[1]
  // open?id=FILE_ID
  m = url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/)
  if (m) return m[1]
  return null
}

/** Extract a YouTube video id from any YouTube URL shape. */
export function extractYouTubeId(url: string): string | null {
  let m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/v\/)([a-zA-Z0-9_-]{6,})/)
  if (m) return m[1]
  m = url.match(/[?&]v=([a-zA-Z0-9_-]{6,})/)
  if (m) return m[1]
  return null
}

/** Extract a Vimeo video id from a Vimeo URL. */
export function extractVimeoId(url: string): string | null {
  const m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/)
  return m ? m[1] : null
}

/** Extract a Dailymotion video id. */
export function extractDailymotionId(url: string): string | null {
  let m = url.match(/dailymotion\.com\/video\/([a-zA-Z0-9]+)/)
  if (m) return m[1]
  m = url.match(/dai\.ly\/([a-zA-Z0-9]+)/)
  return m ? m[1] : null
}

/**
 * Convert a Dropbox share URL into a direct-download URL that can be
 * loaded inside an <iframe>/<video>. e.g.
 *   https://www.dropbox.com/s/abc/file.pdf?dl=0
 *   → https://dl.dropboxusercontent.com/s/abc/file.pdf?dl=1
 * or simply replace ?dl=0 with ?raw=1 (both work; raw=1 keeps the
 * original hostname which is more reliable for CORS).
 */
export function getDropboxDirectUrl(url: string): string {
  if (!url.includes('dropbox.com')) return url
  try {
    const u = new URL(url)
    u.searchParams.set('raw', '1')
    u.searchParams.delete('dl')
    return u.toString()
  } catch {
    return url.replace(/\?dl=0/, '?raw=1').replace(/\?dl=1/, '?raw=1')
  }
}

/**
 * Normalise an image URL so it renders inside a plain `<img src="...">` tag.
 *
 * The big gotcha this solves: Google Drive share links
 * (`https://drive.google.com/file/d/FILE_ID/view?usp=sharing`) are HTML web
 * pages, NOT direct image files — the browser will refuse to display them in
 * an <img> tag. This function detects Drive file links and rewrites them to
 * Google's thumbnail endpoint, which serves the raw image bytes:
 *
 *   https://drive.google.com/thumbnail?id=FILE_ID&sz=w1000
 *
 * Also handles:
 *   - `drive.google.com/open?id=FILE_ID` → thumbnail
 *   - Dropbox share links → `?raw=1` direct image (via getDropboxDirectUrl)
 *   - `lh3.googleusercontent.com/d/FILE_ID=...` links pass through untouched
 *   - Already-direct image URLs (http(s)://…/image.jpg) pass through untouched
 *   - Relative `/uploads/...` and `/images/...` paths pass through untouched
 *
 * Returns an empty string for falsy input so callers can safely do
 * `src={normalizeImageUrl(course.image) || fallback}`.
 */
export function normalizeImageUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return ''
  const trimmed = url.trim()
  if (!trimmed) return ''

  // Relative paths (our own /uploads/, /images/) — use as-is.
  if (trimmed.startsWith('/')) return trimmed

  // Google Drive file links → thumbnail endpoint.
  const driveId = extractGoogleDriveFileId(trimmed)
  if (driveId) {
    // The lh3.googleusercontent.com endpoint is the most reliable for <img>.
    return `https://lh3.googleusercontent.com/d/${driveId}=w1000`
  }

  // Dropbox share links → direct image via raw=1.
  if (trimmed.includes('dropbox.com')) {
    return getDropboxDirectUrl(trimmed)
  }

  // Everything else (direct image URLs, data: URLs, etc.) — pass through.
  return trimmed
}

/**
 * Return the list of alternative URLs to try when the primary normalized
 * image URL fails to load (e.g., when a Google Drive file is shared as
 * "anyone with the link" but the lh3.googleusercontent.com endpoint still
 * returns 500/403). Returns an empty array for non-Drive URLs (since they
 * have no known fallback).
 *
 * Usage:
 *   const primary = normalizeImageUrl(course.image)
 *   const fallbacks = getDriveImageFallbacks(course.image)
 *   // Try primary first; on <img onError>, swap to fallbacks[0], then [1]…
 */
export function getDriveImageFallbacks(url: string | null | undefined): string[] {
  if (!url || typeof url !== 'string') return []
  const trimmed = url.trim()
  if (!trimmed) return []

  const driveId = extractGoogleDriveFileId(trimmed)
  if (!driveId) return []

  // Try these in order. The drive.google.com/thumbnail endpoint sometimes
  // works when lh3.googleusercontent.com refuses (e.g., for files shared
  // with "anyone with the link" but not fully public).
  return [
    `https://drive.google.com/thumbnail?id=${driveId}&sz=w1000`,
    `https://drive.google.com/uc?export=view&id=${driveId}`,
    `https://lh3.googleusercontent.com/d/${driveId}`,
  ]
}

/**
 * Detect whether an image URL is a Google Drive link (so the UI can show
 * a "make sure this file is publicly shared" hint to the instructor).
 */
export function isGoogleDriveImage(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false
  return !!extractGoogleDriveFileId(url.trim())
}

/**
 * Build the Microsoft Office Online viewer embed URL for a direct
 * .ppt/.pptx/.doc/.docx/.xls/.xlsx file URL. The file must be publicly
 * accessible (no auth) for the viewer to fetch it.
 */
export function getOfficeViewerUrl(fileUrl: string): string {
  return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(fileUrl)}`
}

/**
 * Build the Google Docs Viewer URL for a direct PDF / Office file URL.
 * Google's viewer can render PDFs and Office files hosted on a public URL.
 */
export function getGoogleDocsViewerUrl(fileUrl: string): string {
  return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(fileUrl)}`
}

/**
 * Main entry point. Given any URL, return an EmbedResult describing how to
 * render it inline.
 */
export function parseEmbedUrl(rawUrl: string): EmbedResult {
  const url = (rawUrl || '').trim()
  const base: Omit<EmbedResult, 'kind' | 'source'> = {
    originalUrl: url,
    isPresentation: false,
    isDocument: false,
    isVideo: false,
    isAudio: false,
  }

  if (!url) {
    return { ...base, kind: 'unknown', source: 'Unknown' }
  }

  const lower = url.toLowerCase()

  // ── Google Drive file (drive.google.com/file/d/...) ────────────────────
  // This is the catch-all for any file uploaded to Google Drive: videos,
  // PDFs, PPTs, images, etc. The /preview suffix renders Google's own
  // inline player/viewer inside an iframe and works for every file type.
  if (lower.includes('drive.google.com') && !lower.includes('docs.google.com')) {
    const fileId = extractGoogleDriveFileId(url)
    if (fileId) {
      return {
        ...base,
        kind: 'google-drive-file',
        fileId,
        embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
        source: 'Google Drive',
        // We can't reliably know the file type from a Drive share URL, so
        // flag all three as "maybe" — the caller decides what to render.
        isVideo: true,
        isDocument: true,
        isPresentation: true,
      }
    }
    // Drive folder
    const folderMatch = url.match(/drive\.google\.com\/drive\/folders\/([a-zA-Z0-9_-]+)/)
    if (folderMatch) {
      return {
        ...base,
        kind: 'google-drive-folder',
        fileId: folderMatch[1],
        embedUrl: `https://drive.google.com/embeddedfolderview?id=${folderMatch[1]}#list`,
        source: 'Google Drive',
      }
    }
  }

  // ── Google Slides (docs.google.com/presentation/d/...) ─────────────────
  if (lower.includes('docs.google.com/presentation')) {
    const fileId = extractGoogleDriveFileId(url)
    if (fileId) {
      return {
        ...base,
        kind: 'google-slides',
        fileId,
        embedUrl: `https://docs.google.com/presentation/d/${fileId}/embed`,
        source: 'Google Slides',
        isPresentation: true,
      }
    }
  }

  // ── Google Docs (docs.google.com/document/d/...) ───────────────────────
  if (lower.includes('docs.google.com/document')) {
    const fileId = extractGoogleDriveFileId(url)
    if (fileId) {
      return {
        ...base,
        kind: 'google-docs',
        fileId,
        embedUrl: `https://docs.google.com/document/d/${fileId}/preview`,
        source: 'Google Docs',
        isDocument: true,
      }
    }
  }

  // ── Google Sheets ──────────────────────────────────────────────────────
  if (lower.includes('docs.google.com/spreadsheets')) {
    const fileId = extractGoogleDriveFileId(url)
    if (fileId) {
      return {
        ...base,
        kind: 'google-sheets',
        fileId,
        embedUrl: `https://docs.google.com/spreadsheets/d/${fileId}/preview`,
        source: 'Google Sheets',
        isDocument: true,
      }
    }
  }

  // ── Google Forms ───────────────────────────────────────────────────────
  if (lower.includes('docs.google.com/forms')) {
    const fileId = extractGoogleDriveFileId(url)
    if (fileId) {
      return {
        ...base,
        kind: 'google-forms',
        fileId,
        embedUrl: `https://docs.google.com/forms/d/${fileId}/viewform?embedded=true`,
        source: 'Google Forms',
      }
    }
  }

  // ── YouTube ────────────────────────────────────────────────────────────
  const ytId = extractYouTubeId(url)
  if (ytId && (lower.includes('youtube') || lower.includes('youtu.be'))) {
    return {
      ...base,
      kind: 'youtube',
      fileId: ytId,
      embedUrl: `https://www.youtube.com/embed/${ytId}?rel=0&modestbranding=1`,
      source: 'YouTube',
      isVideo: true,
    }
  }

  // ── Vimeo ──────────────────────────────────────────────────────────────
  const vimeoId = extractVimeoId(url)
  if (vimeoId && lower.includes('vimeo')) {
    return {
      ...base,
      kind: 'vimeo',
      fileId: vimeoId,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
      source: 'Vimeo',
      isVideo: true,
    }
  }

  // ── Dailymotion ────────────────────────────────────────────────────────
  const dmId = extractDailymotionId(url)
  if (dmId && lower.includes('dailymotion')) {
    return {
      ...base,
      kind: 'dailymotion',
      fileId: dmId,
      embedUrl: `https://www.dailymotion.com/embed/video/${dmId}`,
      source: 'Dailymotion',
      isVideo: true,
    }
  }

  // ── Dropbox ────────────────────────────────────────────────────────────
  if (lower.includes('dropbox.com')) {
    const direct = getDropboxDirectUrl(url)
    // Decide sub-type from extension
    if (VIDEO_EXT.test(direct)) {
      return { ...base, kind: 'dropbox', directUrl: direct, source: 'Dropbox', isVideo: true }
    }
    if (AUDIO_EXT.test(direct)) {
      return { ...base, kind: 'dropbox', directUrl: direct, source: 'Dropbox', isAudio: true }
    }
    if (PDF_EXT.test(direct)) {
      return { ...base, kind: 'dropbox', embedUrl: getGoogleDocsViewerUrl(direct), source: 'Dropbox', isDocument: true }
    }
    if (PRESENTATION_EXT.test(direct)) {
      return { ...base, kind: 'dropbox', embedUrl: getOfficeViewerUrl(direct), source: 'Dropbox', isPresentation: true }
    }
    // Default: render the Dropbox file in an iframe via Google Docs Viewer
    return { ...base, kind: 'dropbox', embedUrl: getGoogleDocsViewerUrl(direct), source: 'Dropbox' }
  }

  // ── OneDrive ───────────────────────────────────────────────────────────
  if (lower.includes('1drv.ms') || lower.includes('onedrive.live.com')) {
    // OneDrive share links need an embed transform. The reliable pattern is
    // to convert 1drv.ms short links via the live.com embed endpoint.
    return {
      ...base,
      kind: 'onedrive',
      embedUrl: `https://onedrive.live.com/embed?resid=${encodeURIComponent(url)}`,
      source: 'OneDrive',
    }
  }

  // ── SlideShare ─────────────────────────────────────────────────────────
  if (lower.includes('slideshare.net')) {
    // SlideShare's embed URL pattern: extract the slide key from the URL.
    // e.g. https://www.slideshare.net/slideshow/the-title/12345678
    // → https://www.slideshare.net/slideshow/embed_code/12345678
    const m = url.match(/slideshare\.net\/(?:slideshow|[\w-]+)\/[\w-]+\/?(\d+)/)
    const slideId = m ? m[1] : null
    if (slideId) {
      return {
        ...base,
        kind: 'slideshare',
        embedUrl: `https://www.slideshare.net/slideshow/embed_code/${slideId}`,
        source: 'SlideShare',
        isPresentation: true,
      }
    }
    return {
      ...base,
      kind: 'slideshare',
      embedUrl: url,
      source: 'SlideShare',
      isPresentation: true,
    }
  }

  // ── Prezi ──────────────────────────────────────────────────────────────
  if (lower.includes('prezi.com')) {
    // https://prezi.com/USERNAME/TITLE/ → https://prezi.com/embed/USERNAME-TITLE/
    const m = url.match(/prezi\.com\/([^/]+)\/([^/?#]+)/)
    if (m) {
      return {
        ...base,
        kind: 'prezi',
        embedUrl: `https://prezi.com/embed/${m[1]}-${m[2]}/`,
        source: 'Prezi',
        isPresentation: true,
      }
    }
    return { ...base, kind: 'prezi', embedUrl: url, source: 'Prezi', isPresentation: true }
  }

  // ── Direct file URLs (by extension) ────────────────────────────────────
  if (VIDEO_EXT.test(lower)) {
    return { ...base, kind: 'direct-video', directUrl: url, source: 'Video File', isVideo: true }
  }
  if (AUDIO_EXT.test(lower)) {
    return { ...base, kind: 'direct-audio', directUrl: url, source: 'Audio File', isAudio: true }
  }
  if (PDF_EXT.test(lower)) {
    // For direct PDF URLs, the browser's built-in PDF viewer handles it
    // when loaded in an iframe. We also expose the Google Docs Viewer URL
    // as a fallback for browsers without a native PDF viewer.
    return { ...base, kind: 'direct-pdf', embedUrl: url, source: 'PDF', isDocument: true }
  }
  if (PRESENTATION_EXT.test(lower)) {
    return {
      ...base,
      kind: 'direct-office',
      embedUrl: getOfficeViewerUrl(url),
      source: 'PowerPoint',
      isPresentation: true,
    }
  }
  if (OFFICE_EXT.test(lower)) {
    return {
      ...base,
      kind: 'direct-office',
      embedUrl: getOfficeViewerUrl(url),
      source: 'Office Document',
      isDocument: true,
    }
  }

  // ── Generic webpage (webbook, article, etc.) ───────────────────────────
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    return { ...base, kind: 'webpage', embedUrl: url, source: 'Web Page' }
  }

  return { ...base, kind: 'unknown', source: 'Unknown' }
}

/**
 * For a presentation URL, always return an embeddable iframe URL. This is
 * the single function the PresentationViewer uses — it guarantees an inline
 * embed for Google Slides, Google Drive PPTs, direct .pptx files,
 * SlideShare, and Prezi.
 */
export function getPresentationEmbedUrl(url: string): { embedUrl: string; source: string; openUrl: string } | null {
  if (!url) return null
  const result = parseEmbedUrl(url)
  if (result.kind === 'unknown') return null
  if (result.embedUrl) {
    return { embedUrl: result.embedUrl, source: result.source, openUrl: result.originalUrl }
  }
  // Direct office files without an embed URL shouldn't reach here, but just
  // in case, fall back to the Office viewer.
  if (result.kind === 'direct-office' && result.originalUrl) {
    return {
      embedUrl: getOfficeViewerUrl(result.originalUrl),
      source: result.source,
      openUrl: result.originalUrl,
    }
  }
  return null
}

/**
 * For a PDF URL, return an embeddable iframe URL. Handles Google Drive PDF
 * links (→ /preview), Google Docs/Sheets (→ /preview), direct PDF URLs
 * (→ Google Docs Viewer, which bypasses X-Frame-Options that would
 * otherwise block iframe embedding of cross-origin PDFs), and Dropbox
 * PDFs (→ Google Docs Viewer with raw=1 direct URL).
 */
export function getPdfEmbedUrl(url: string): { embedUrl: string; source: string; openUrl: string } | null {
  if (!url) return null
  const result = parseEmbedUrl(url)
  if (result.kind === 'unknown') return null

  // Google Drive file links → /preview works for any file type inside an
  // iframe (Google serves the viewer itself, so no X-Frame-Options issue).
  if (result.kind === 'google-drive-file' && result.embedUrl) {
    return { embedUrl: result.embedUrl, source: result.source, openUrl: result.originalUrl }
  }
  // Google Docs / Sheets / Forms → /preview
  if (
    (result.kind === 'google-docs' || result.kind === 'google-sheets' || result.kind === 'google-forms') &&
    result.embedUrl
  ) {
    return { embedUrl: result.embedUrl, source: result.source, openUrl: result.originalUrl }
  }
  // Dropbox PDF → convert to direct URL, then route through Google Docs
  // Viewer so the iframe can render it cross-origin.
  if (result.kind === 'dropbox') {
    const directUrl = getDropboxDirectUrl(result.originalUrl)
    return {
      embedUrl: getGoogleDocsViewerUrl(directUrl),
      source: result.source,
      openUrl: result.originalUrl,
    }
  }
  // Direct PDF URL (http(s)://.../*.pdf) → ALWAYS route through Google Docs
  // Viewer. The raw URL fails in an iframe on most hosts because they send
  // `X-Frame-Options: DENY` or `Content-Security-Policy: frame-ancestors
  // 'none'`. Google Docs Viewer fetches the PDF server-side and renders it
  // in its own iframe, which is allowed cross-origin.
  if (result.kind === 'direct-pdf') {
    return {
      embedUrl: getGoogleDocsViewerUrl(result.originalUrl),
      source: result.source,
      openUrl: result.originalUrl,
    }
  }
  // Fallback: any other kind with an embedUrl
  if (result.embedUrl) {
    return { embedUrl: result.embedUrl, source: result.source, openUrl: result.originalUrl }
  }
  return null
}

/**
 * Extract a Spotify content id + type (track / episode / album / playlist /
 * show) from any Spotify URL. Returns null for non-Spotify URLs.
 *
 *   https://open.spotify.com/track/abc123        → { kind:'track',  id:'abc123' }
 *   https://open.spotify.com/episode/xyz         → { kind:'episode', id:'xyz' }
 *   https://open.spotify.com/album/def?si=...    → { kind:'album',   id:'def' }
 *   https://open.spotify.com/playlist/ghi        → { kind:'playlist',id:'ghi' }
 *   https://open.spotify.com/show/123            → { kind:'show',    id:'123' }
 */
export function extractSpotifyId(
  url: string
): { kind: string; id: string } | null {
  const m = url.match(/open\.spotify\.com\/(track|episode|album|playlist|show)\/([a-zA-Z0-9]+)/i)
  if (m) return { kind: m[1].toLowerCase(), id: m[2] }
  return null
}

/**
 * For an audio URL, decide whether to use an <audio> element (direct file)
 * or an <iframe> (SoundCloud, Spotify, Google Drive, YouTube-as-audio, etc.).
 *
 * Mirrors getVideoEmbedInfo() but for audio. This is what makes the student
 * portal's audio player work with ALL pasted audio links — not just direct
 * .mp3 files. Without it, a SoundCloud / Google Drive / Spotify link fed to
 * a native <audio> element fires onError → "Unable to load audio".
 *
 * Supported sources:
 *   • Direct audio file (.mp3 .wav .ogg .oga .m4a .flac .aac) → <audio>
 *   • Dropbox audio (raw=1 direct URL)                        → <audio>
 *   • SoundCloud (soundcloud.com / on.soundcloud.com)         → iframe
 *   • Spotify (open.spotify.com/{track,episode,...})          → iframe
 *   • Google Drive file (drive.google.com/file/d/...)         → iframe (/preview)
 *   • YouTube (used as an audio source)                       → iframe
 *   • Vimeo (used as an audio source)                         → iframe
 *   • Dailymotion (used as an audio source)                   → iframe
 *   • OneDrive                                                → iframe
 *   • Anything else                                           → null (caller shows a graceful placeholder)
 */
export function getAudioEmbedInfo(
  url: string
): { mode: 'audio' | 'iframe'; url: string; source: string; openUrl: string } | null {
  if (!url) return null
  const result = parseEmbedUrl(url)
  if (result.kind === 'unknown') return null

  // Direct audio file (.mp3 / .wav / .ogg / .m4a / .flac / .aac) → <audio>
  if (result.kind === 'direct-audio' && result.directUrl) {
    return { mode: 'audio', url: result.directUrl, source: result.source, openUrl: result.originalUrl }
  }
  // Dropbox audio → direct URL (raw=1) in <audio>
  if (result.kind === 'dropbox' && result.directUrl && result.isAudio) {
    return { mode: 'audio', url: result.directUrl, source: result.source, openUrl: result.originalUrl }
  }

  // SoundCloud → official SoundCloud embed player (handles ANY soundcloud.com URL)
  const lower = url.toLowerCase()
  if (lower.includes('soundcloud.com')) {
    return {
      mode: 'iframe',
      url: `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&color=%236366f1&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false&visual=false`,
      source: 'SoundCloud',
      openUrl: result.originalUrl,
    }
  }

  // Spotify → official Spotify embed player
  const sp = extractSpotifyId(url)
  if (sp) {
    return {
      mode: 'iframe',
      url: `https://open.spotify.com/embed/${sp.kind}/${sp.id}`,
      source: 'Spotify',
      openUrl: result.originalUrl,
    }
  }

  // Google Drive file → /preview (Google's inline player handles audio files)
  if (result.kind === 'google-drive-file' && result.embedUrl) {
    return { mode: 'iframe', url: result.embedUrl, source: 'Google Drive', openUrl: result.originalUrl }
  }

  // YouTube / Vimeo / Dailymotion used as an audio source → their iframe embed
  // (the instructor may paste a YouTube link in the Audio field; the video
  // player embed still gives the student audio playback).
  if (
    (result.kind === 'youtube' || result.kind === 'vimeo' || result.kind === 'dailymotion') &&
    result.embedUrl
  ) {
    return { mode: 'iframe', url: result.embedUrl, source: result.source, openUrl: result.originalUrl }
  }

  // OneDrive → iframe embed
  if (result.kind === 'onedrive' && result.embedUrl) {
    return { mode: 'iframe', url: result.embedUrl, source: 'OneDrive', openUrl: result.originalUrl }
  }

  // Fallback: any other kind with an embedUrl → try the iframe (hosted page
  // may contain an audio player). This keeps us from ever showing the dead-end
  // "Unable to load audio" for a recognisable http(s) link.
  if (result.embedUrl) {
    return { mode: 'iframe', url: result.embedUrl, source: result.source, openUrl: result.originalUrl }
  }

  return null
}

/**
 * For a video URL, decide whether to use a <video> element (direct file)
 * or an <iframe> (Google Drive, YouTube, Vimeo). Returns the URL to use
 * and which element to render.
 */
export function getVideoEmbedInfo(
  url: string
): { mode: 'video' | 'iframe'; url: string; source: string; openUrl: string } | null {
  if (!url) return null
  const result = parseEmbedUrl(url)
  if (result.kind === 'unknown') return null

  // Direct video file → use <video> tag
  if (result.kind === 'direct-video' && result.directUrl) {
    return { mode: 'video', url: result.directUrl, source: result.source, openUrl: result.originalUrl }
  }
  // Dropbox video → direct URL in <video> tag (works for raw=1 links)
  if (result.kind === 'dropbox' && result.directUrl && result.isVideo) {
    return { mode: 'video', url: result.directUrl, source: result.source, openUrl: result.originalUrl }
  }
  // Everything else (Google Drive, YouTube, Vimeo, Dailymotion) → iframe
  if (result.embedUrl) {
    return { mode: 'iframe', url: result.embedUrl, source: result.source, openUrl: result.originalUrl }
  }
  return null
}
