import { NextRequest, NextResponse } from 'next/server'
import { translateBatch } from '@/lib/translate'
import { isValidLanguageCode } from '@/lib/languages'

// ─── Batch translation endpoint ───────────────────────────────────────────────
// Translates many text strings in a single request. Uses the public Google
// Translate endpoint (no API key) with bounded concurrency to avoid rate
// limiting. See src/lib/translate.ts for the transport details.
//
// Request:  { texts: string[], targetLang: string, sourceLang?: string }
// Response: { translated: string[] }

const MAX_BATCH_SIZE = 60 // max texts per chunk passed to the translator
const MAX_TEXT_LENGTH = 1500 // max chars per individual text
const MAX_CACHE_SIZE = 300
const translationCache = new Map<string, string>()

function hashText(text: string): string {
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
    translationCache.delete(key)
    translationCache.set(key, value)
  }
  return value
}

function cacheSet(key: string, value: string) {
  if (translationCache.size >= MAX_CACHE_SIZE) {
    const oldest = translationCache.keys().next().value
    if (oldest !== undefined) translationCache.delete(oldest)
  }
  translationCache.set(key, value)
}

interface BatchRequestBody {
  texts?: unknown
  targetLang?: unknown
  sourceLang?: unknown
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as BatchRequestBody
    const textsRaw = Array.isArray(body.texts) ? body.texts : []
    const targetLang = typeof body.targetLang === 'string' ? body.targetLang : ''
    const sourceLang = typeof body.sourceLang === 'string' ? body.sourceLang.trim() : ''

    if (!targetLang || !isValidLanguageCode(targetLang)) {
      return NextResponse.json(
        { error: 'A valid targetLang is required' },
        { status: 400 }
      )
    }

    // Coerce to strings, trim, and drop empties. Keep index mapping so we can
    // return results in the same positions as the request.
    const texts: string[] = textsRaw.map((t) => (typeof t === 'string' ? t : ''))
    const results: string[] = new Array(texts.length).fill('')

    // Step 1: resolve every text that is empty, too long, or already cached.
    const uncachedIndices: number[] = []
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i].trim()
      if (!text) {
        results[i] = texts[i] // preserve original (incl. whitespace) for empties
        continue
      }
      if (text.length > MAX_TEXT_LENGTH) {
        // Too long — skip translation, return original.
        results[i] = texts[i]
        continue
      }
      const cacheKey = `${targetLang}:${hashText(text)}`
      const cached = cacheGet(cacheKey)
      if (cached !== undefined) {
        results[i] = cached
      } else {
        uncachedIndices.push(i)
      }
    }

    // Step 2: translate the uncached texts in chunks of MAX_BATCH_SIZE.
    for (let start = 0; start < uncachedIndices.length; start += MAX_BATCH_SIZE) {
      const chunkIndices = uncachedIndices.slice(start, start + MAX_BATCH_SIZE)
      const chunkTexts = chunkIndices.map((idx) => texts[idx].trim())

      try {
        const translated = await translateBatch(chunkTexts, { sourceLang, targetLang })

        // Map translated results back to the original indices and cache them.
        for (let n = 0; n < chunkTexts.length; n++) {
          const originalIdx = chunkIndices[n]
          const value = translated[n] || chunkTexts[n]
          results[originalIdx] = value
          const cacheKey = `${targetLang}:${hashText(chunkTexts[n])}`
          cacheSet(cacheKey, value)
        }
      } catch (err) {
        // If the batch fails for this chunk, fall back to original text
        // for the affected items so the page still renders.
        console.error('Batch translation chunk failed:', err)
        for (const idx of chunkIndices) {
          results[idx] = texts[idx]
        }
      }
    }

    return NextResponse.json({ translated: results })
  } catch (error) {
    console.error('Batch translation error:', error)
    const message =
      error instanceof Error ? error.message : 'Failed to translate batch'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
