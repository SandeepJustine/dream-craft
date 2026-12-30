// ─── Font family presets (shared editor ⇄ viewer data — no heavy imports) ─────
//
// Pure data + tiny helpers used by BOTH sides of the rich-text pipeline:
//   • rich-text/typography.tsx — the editor plugin (toolbar + Lexical node)
//   • RichTextView.tsx         — the markdown viewer (remark directive → style)
//
// Keeping this module dependency-free means the viewer never loads the editor
// bundle, and the editor/viewer can never drift out of sync.

export interface FontFamilyOption {
  /** Canonical key stored in :::typography{family=…} markdown */
  value: string
  label: string
  /** CSS font-family stack applied by the editor node and the viewer */
  stack: string
}

/** Non-default font families offered in the editor toolbar. */
export const FONT_FAMILY_OPTIONS: FontFamilyOption[] = [
  { value: 'serif', label: 'Serif', stack: "Georgia, 'Times New Roman', serif" },
  { value: 'sans', label: 'Sans-serif', stack: "Arial, Helvetica, sans-serif" },
  { value: 'mono', label: 'Monospace', stack: "'Courier New', Courier, monospace" },
  { value: 'elegant', label: 'Elegant', stack: "'Palatino Linotype', 'Book Antiqua', Palatino, serif" },
]

const FAMILY_BY_KEY = new Map(FONT_FAMILY_OPTIONS.map((o) => [o.value, o]))

/** True when the value is a known family key (safe to store/render). */
export function isFontFamilyKey(value: unknown): value is string {
  return typeof value === 'string' && FAMILY_BY_KEY.has(value)
}

/** CSS font-family stack for a stored key, or '' for unknown/default. */
export function fontFamilyStack(key: unknown): string {
  if (typeof key !== 'string') return ''
  return FAMILY_BY_KEY.get(key)?.stack ?? ''
}

/** Human label for a stored key ('' → Default). */
export function fontFamilyLabel(key: string | null | undefined): string {
  if (!key) return 'Default'
  return FAMILY_BY_KEY.get(key)?.label ?? 'Default'
}

// ─── Font sizes ─────────────────────────────────────────────────────────────────

/** Non-default sizes (px) offered in the editor toolbar. */
export const FONT_SIZE_OPTIONS = [12, 14, 16, 18, 20, 24, 28, 32] as const

/** Stored size values are plain digits. */
export function isValidFontSize(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return false
  const n = Number(value)
  return n >= 10 && n <= 96
}

/** Human label for a stored size ('' → Default). */
export function fontSizeLabel(size: string | null | undefined): string {
  if (!size) return 'Default'
  return `${size}px`
}
