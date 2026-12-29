import { NextRequest, NextResponse } from 'next/server'
import { translateText } from '@/lib/translate'
import { isValidLanguageCode } from '@/lib/languages'

// ─── In-memory translation cache ──────────────────────────────────────────────
// Keyed by `${targetLang}:${hashOfText}`. Evicts the oldest entries when the
// cache grows beyond MAX_CACHE_SIZE so memory stays bounded across long-running
// server instances.
const MAX_CACHE_SIZE = 200
const translationCache = new Map<string, string>()

function hashText(text: string): string {
  // FNV-1a 32-bit hash — fast, no deps, good enough for cache keys.
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16)
}

function cacheGet(key: string): string | undefined {
  const value = translationCache.get(key)
  if (value !== undefined) {
    // Move-to-end so LRU eviction works correctly.
    translationCache.delete(key)
    translationCache.set(key, value)
  }
  return value
}

function cacheSet(key: string, value: string) {
  if (translationCache.size >= MAX_CACHE_SIZE) {
    // Evict the oldest entry (first key in insertion order).
    const oldest = translationCache.keys().next().value
    if (oldest !== undefined) translationCache.delete(oldest)
  }
  translationCache.set(key, value)
}

// Hard upper bound on input length we are willing to translate. Keeps responses
// snappy and avoids runaway requests on very large lesson bodies.
const MAX_INPUT_LENGTH = 8000

interface TranslateRequestBody {
  text?: unknown
  targetLang?: unknown
  sourceLang?: unknown
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as TranslateRequestBody
    const text = typeof body.text === 'string' ? body.text : ''
    const targetLang = typeof body.targetLang === 'string' ? body.targetLang : ''
    const sourceLang = typeof body.sourceLang === 'string' ? body.sourceLang.trim() : ''

    if (!text.trim()) {
      return NextResponse.json({ translated: '' })
    }

    if (!targetLang || !isValidLanguageCode(targetLang)) {
      return NextResponse.json(
        { error: 'A valid targetLang is required' },
        { status: 400 }
      )
    }

    // No-op: source equals target.
    if (sourceLang && sourceLang === targetLang) {
      return NextResponse.json({ translated: text })
    }

    // Guard against overly long input — return the original instead of failing.
    if (text.length > MAX_INPUT_LENGTH) {
      return NextResponse.json({ translated: text })
    }

    // Cache hit?
    const cacheKey = `${targetLang}:${hashText(text)}`
    const cached = cacheGet(cacheKey)
    if (cached !== undefined) {
      return NextResponse.json({ translated: cached, cached: true })
    }

    // ─── Translate via the public Google Translate endpoint ───────────────
    // No API key required — works on any server / host. See src/lib/translate.ts.
    const { translated } = await translateText(text, { sourceLang, targetLang })

    cacheSet(cacheKey, translated)

    return NextResponse.json({ translated })
  } catch (error) {
    console.error('Translation error:', error)
    const message =
      error instanceof Error ? error.message : 'Failed to translate text'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
