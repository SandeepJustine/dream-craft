/**
 * Public Google Translate helper — NO API KEY REQUIRED.
 *
 * Uses Google's free, unofficial `translate_a/single` endpoint (the same one
 * used by the Google Translate web UI and by popular libraries such as
 * `@vitalets/google-translate-api`). This endpoint:
 *   • works from any server / host / IP (no referrer check, no auth)
 *   • supports auto-detection of the source language
 *   • returns a JSON array of translated text segments
 *
 * Response shape (simplified):
 *   [
 *     [ ["Translated segment 1","Original segment 1",null,null,1],
 *       ["Translated segment 2","Original segment 2",null,null,1], ... ],
 *     null, "en", ...   ← detected source language at index [2]
 *   ]
 *
 * We concatenate every segment[0] to build the full translation.
 */

/** Map our internal language codes to Google Translate's language codes. */
function toGoogleLangCode(code: string): string {
  // Our codes (en, ny, fr, es, pt, sw, ar, zh, de) are already valid Google
  // Translate language codes, so we pass them through. Chichewa is "ny"
  // (Nyanja) in Google's system, which matches our code. If a future code
  // differs, add a mapping here.
  return code
}

export interface TranslateOptions {
  sourceLang?: string // omit / empty for auto-detect
  targetLang: string
}

export interface TranslateResult {
  translated: string
  detectedSource?: string
}

/**
 * Translate a single piece of text. Returns the original text on any error
 * (so the caller can degrade gracefully — the page still renders).
 */
export async function translateText(
  text: string,
  options: TranslateOptions
): Promise<TranslateResult> {
  const { sourceLang, targetLang } = options
  if (!text.trim() || !targetLang) {
    return { translated: text }
  }

  const sl = sourceLang ? toGoogleLangCode(sourceLang) : 'auto'
  const tl = toGoogleLangCode(targetLang)

  // Build the request URL. We use client=gtx (the web UI client) which is the
  // only client that serves the free endpoint without auth. dt=t requests the
  // translation segments.
  const url =
    'https://translate.googleapis.com/translate_a/single' +
    `?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}` +
    `&dt=t&q=${encodeURIComponent(text)}`

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      // A normal browser User-Agent keeps the endpoint happy. Without it some
      // networks/proxies reject the request.
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
        '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Accept: 'application/json, text/plain, */*',
    },
    // Don't send credentials — this is a public endpoint.
    cache: 'no-store',
  })

  if (!res.ok) {
    throw new Error(`Google Translate HTTP ${res.status}`)
  }

  const data = (await res.json()) as unknown
  // data[0] is an array of [translatedSegment, originalSegment, ...] tuples.
  // data[2] is the detected source language code (when sl=auto).
  if (!Array.isArray(data)) {
    return { translated: text }
  }

  const segments = data[0]
  if (!Array.isArray(segments)) {
    return { translated: text }
  }

  let translated = ''
  for (const seg of segments) {
    if (Array.isArray(seg) && typeof seg[0] === 'string') {
      translated += seg[0]
    }
  }

  const detectedSource = typeof data[2] === 'string' ? data[2] : undefined

  return {
    translated: translated.trim() || text,
    detectedSource,
  }
}

/**
 * Translate many texts concurrently with a bounded concurrency limit so we
 * don't hammer the endpoint (Google rate-limits aggressive parallel use).
 *
 * Returns the translations in the SAME ORDER as the input array. On per-item
 * failure, the original text is returned for that item (so the page still
 * renders).
 */
export async function translateBatch(
  texts: string[],
  options: TranslateOptions
): Promise<string[]> {
  if (texts.length === 0) return []
  const { sourceLang, targetLang } = options

  // If source === target, return originals untouched.
  if (sourceLang && sourceLang === targetLang) {
    return texts.slice()
  }

  const results: string[] = new Array(texts.length).fill('')

  // Bounded concurrency: process N items at a time. 5 is a safe balance
  // between throughput and avoiding Google's rate limiter.
  const CONCURRENCY = 5

  // Build a list of [index, text] jobs, skipping empties.
  const jobs: Array<{ index: number; text: string }> = []
  for (let i = 0; i < texts.length; i++) {
    const t = texts[i]
    if (!t || !t.trim()) {
      results[i] = t // preserve original (incl. whitespace)
      continue
    }
    jobs.push({ index: i, text: t })
  }

  // Process jobs in concurrency-limited batches.
  for (let start = 0; start < jobs.length; start += CONCURRENCY) {
    const chunk = jobs.slice(start, start + CONCURRENCY)
    const settled = await Promise.allSettled(
      chunk.map(async (job) => {
        const { translated } = await translateText(job.text, { sourceLang, targetLang })
        return { index: job.index, translated }
      })
    )
    for (let k = 0; k < settled.length; k++) {
      const r = settled[k]
      const job = chunk[k]
      if (r.status === 'fulfilled') {
        results[job.index] = r.value.translated
      } else {
        // Fallback: keep original text so the page still renders.
        results[job.index] = job.text
      }
    }
  }

  return results
}
