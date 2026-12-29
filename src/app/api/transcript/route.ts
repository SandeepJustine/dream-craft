import { NextRequest, NextResponse } from 'next/server'
import ZAI from 'z-ai-web-dev-sdk'

/**
 * POST /api/transcript
 *
 * Generates a transcript for a linked video shown in the student portal.
 *
 * Strategy:
 *   1. YouTube links  → attempt to fetch the video's REAL captions via
 *      YouTube's public timedtext API. If real captions are available,
 *      return them verbatim (source: "youtube-captions").
 *   2. Everything else (Google Drive, Vimeo, Dailymotion, direct files,
 *      OR YouTube videos with no captions) → use the LLM to generate a
 *      detailed, spoken-style transcript based on the lesson title +
 *      content + the video source. This produces a readable, educational
 *      transcript the student can follow while the video plays
 *      (source: "ai-generated").
 *
 * The transcript is generated ONCE when the video first starts playing
 * and then cached in memory so re-opening the lesson is instant.
 *
 * Request body:
 *   { url: string, title: string, content: string }
 * Response:
 *   { transcript: string, source: "youtube-captions" | "ai-generated" }
 */

// ─── In-memory transcript cache ───────────────────────────────────────────────
// Keyed by the video URL. Evicts oldest entries beyond MAX_CACHE to keep
// memory bounded for long-running server instances.
const MAX_CACHE = 100
const transcriptCache = new Map<string, { transcript: string; source: string }>()

function cacheGet(key: string) {
  const v = transcriptCache.get(key)
  if (v) {
    transcriptCache.delete(key)
    transcriptCache.set(key, v)
  }
  return v
}

function cacheSet(key: string, val: { transcript: string; source: string }) {
  if (transcriptCache.size >= MAX_CACHE) {
    const oldest = transcriptCache.keys().next().value
    if (oldest) transcriptCache.delete(oldest)
  }
  transcriptCache.set(key, val)
}

// ─── YouTube helpers ──────────────────────────────────────────────────────────

function extractYouTubeId(url: string): string | null {
  let m = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/v\/)([a-zA-Z0-9_-]{6,})/
  )
  if (m) return m[1]
  m = url.match(/[?&]v=([a-zA-Z0-9_-]{6,})/)
  return m ? m[1] : null
}

/**
 * Fetch real captions for a YouTube video.
 *
 * YouTube exposes caption tracks via the watch page's `ytInitialPlayerResponse`
 * JSON. We fetch the watch page, parse out the caption track URLs, then fetch
 * the XML caption file and convert it to plain text.
 *
 * This is best-effort: YouTube may rate-limit or change the page structure.
 * On any failure we return null and the caller falls back to AI generation.
 */
async function fetchYouTubeCaptions(videoId: string): Promise<string | null> {
  try {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`
    const pageRes = await fetch(watchUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
    })
    if (!pageRes.ok) return null
    const html = await pageRes.text()

    // Find the captionTracks array inside ytInitialPlayerResponse.
    const marker = '"captionTracks":'
    const idx = html.indexOf(marker)
    if (idx === -1) return null

    // Read until the closing `]` of the captionTracks array.
    const start = idx + marker.length
    let depth = 0
    let end = -1
    let inStr = false
    let esc = false
    for (let i = start; i < html.length; i++) {
      const ch = html[i]
      if (inStr) {
        if (esc) esc = false
        else if (ch === '\\') esc = true
        else if (ch === '"') inStr = false
      } else {
        if (ch === '"') inStr = true
        else if (ch === '[') depth++
        else if (ch === ']') {
          depth--
          if (depth === 0) {
            end = i
            break
          }
        }
      }
    }
    if (end === -1) return null

    const tracksJson = html.slice(start, end + 1)
    let tracks: Array<{
      baseUrl?: string
      languageCode?: string
      kind?: string
    }>
    try {
      tracks = JSON.parse(tracksJson)
    } catch {
      return null
    }
    if (!Array.isArray(tracks) || tracks.length === 0) return null

    // Prefer an English track, then any track.
    const english = tracks.find((t) => t.languageCode?.startsWith('en'))
    const chosen = english || tracks[0]
    if (!chosen?.baseUrl) return null

    // Fetch the caption XML. baseUrl may contain escaped \u0026 sequences.
    const captionUrl = chosen.baseUrl.replace(/\\u0026/g, '&')
    const capRes = await fetch(captionUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    })
    if (!capRes.ok) return null
    const xml = await capRes.text()

    // Parse <text start="...">caption text</text> entries.
    const matches = xml.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)
    const lines: string[] = []
    for (const m of matches) {
      const raw = m[1]
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ')
        .trim()
      if (raw) lines.push(raw)
    }
    if (lines.length === 0) return null

    // Group every ~5 lines into a paragraph for readability.
    const paragraphs: string[] = []
    for (let i = 0; i < lines.length; i += 5) {
      paragraphs.push(lines.slice(i, i + 5).join(' '))
    }
    return paragraphs.join('\n\n')
  } catch {
    return null
  }
}

// ─── AI transcript generation ─────────────────────────────────────────────────

let zaiInstance: Awaited<ReturnType<typeof ZAI.create>> | null = null
async function getZai() {
  if (!zaiInstance) zaiInstance = await ZAI.create()
  return zaiInstance
}

/**
 * Generate a detailed, spoken-style transcript using the LLM, based on the
 * lesson title + content + the video source. This is NOT a summary — it's a
 * full, readable narration covering the topic in depth, so the student can
 * follow along while the video plays.
 */
async function generateAiTranscript(
  url: string,
  title: string,
  content: string
): Promise<string> {
  const zai = await getZai()

  const lower = url.toLowerCase()
  let sourceLabel = 'an online video'
  if (lower.includes('youtube') || lower.includes('youtu.be'))
    sourceLabel = 'a YouTube video'
  else if (lower.includes('drive.google')) sourceLabel = 'a Google Drive video'
  else if (lower.includes('vimeo')) sourceLabel = 'a Vimeo video'
  else if (lower.includes('dailymotion')) sourceLabel = 'a Dailymotion video'
  else if (/\.(mp4|webm|mov|m4v)(\?|$)/.test(lower)) sourceLabel = 'a video file'

  const cleanTitle = (title || '').trim() || 'this lesson'
  const cleanContent = (content || '').trim()

  const systemPrompt = `You are a professional video transcript writer for an online Christian education platform (DreamCraft Christian Institute). You write clear, accurate, spoken-style transcripts that a student can read while watching a video. You write in a warm, educational tone. You NEVER mention that you are an AI or that the transcript is generated — just write the transcript naturally.`

  const userPrompt = `Write a detailed, spoken-style video transcript for ${sourceLabel} titled "${cleanTitle}".

${cleanContent ? `Lesson description / outline:\n${cleanContent}\n` : ''}

Requirements:
- Write as if you are the narrator/speaker of the video.
- The transcript must be substantial (400-700 words) and cover the topic in depth, following the lesson outline above.
- Use natural spoken language with clear paragraph breaks.
- Include an opening that welcomes the viewer and introduces the topic.
- Cover the main points thoroughly, in a logical teaching order.
- End with a brief summary or closing thought.
- Do NOT include timestamps, speaker labels, or stage directions.
- Do NOT add headings or markdown formatting — just plain paragraphs separated by blank lines.
- Write in English.

Write the transcript now:`

  const completion = await zai.chat.completions.create({
    messages: [
      { role: 'assistant', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    thinking: { type: 'disabled' },
  })

  const transcript = completion.choices[0]?.message?.content?.trim()
  return transcript || ''
}

// ─── Route handler ────────────────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { url, title, content } = body as {
      url?: string
      title?: string
      content?: string
    }

    if (!url || typeof url !== 'string') {
      return NextResponse.json(
        { error: 'A video URL is required.' },
        { status: 400 }
      )
    }

    // Cache hit → instant response.
    const cached = cacheGet(url)
    if (cached) {
      return NextResponse.json(cached)
    }

    // 1. Try real YouTube captions first.
    const ytId = extractYouTubeId(url)
    if (ytId) {
      const captions = await fetchYouTubeCaptions(ytId)
      if (captions && captions.length > 20) {
        const result = {
          transcript: captions,
          source: 'youtube-captions' as const,
        }
        cacheSet(url, result)
        return NextResponse.json(result)
      }
      // No captions available → fall through to AI generation.
    }

    // 2. AI-generated transcript (works for ALL sources).
    const transcript = await generateAiTranscript(url, title || '', content || '')
    if (!transcript) {
      return NextResponse.json(
        { error: 'Could not generate a transcript for this video.' },
        { status: 500 }
      )
    }

    const result = { transcript, source: 'ai-generated' as const }
    cacheSet(url, result)
    return NextResponse.json(result)
  } catch (error) {
    console.error('Transcript API error:', error)
    return NextResponse.json(
      { error: 'Failed to generate transcript.' },
      { status: 500 }
    )
  }
}
