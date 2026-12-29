/**
 * Theme presets and colour utilities for the admin theme editor.
 *
 * The site uses OKLCH colour variables in globals.css. To let the admin pick
 * colours via a standard <input type="color"> (which emits hex), we convert
 * hex → oklch at runtime and inject the result as a CSS custom property.
 */

export interface ThemePreset {
  id: string
  name: string
  description: string
  primary: string // hex
  accent: string // hex
  background: string // hex
  // Dark-mode equivalents (optional — if omitted, the light colours are used
  // for both modes, which works well for vibrant accent colours but looks
  // washed-out for dark backgrounds). When provided, the ThemeApplier sets
  // the same CSS variables on the `.dark` selector.
  darkPrimary?: string
  darkAccent?: string
  darkBackground?: string
}

/**
 * Curated preset themes. The first entry mirrors the existing brand identity
 * so the admin can always reset to the original look.
 *
 * Each preset now includes an optional dark-mode trio (darkPrimary,
 * darkAccent, darkBackground). These are tuned so that buttons stay readable,
 * accents pop against a dark canvas, and the background is deep but not
 * pure-black (avoids the "OLED hole-punch" look on mixed content).
 */
export const PRESETS: ThemePreset[] = [
  {
    id: 'brand',
    name: 'DreamCraft Brand',
    description: 'Dark Brown, Golden Brown & Cream (original)',
    primary: '#4A1E1E',
    accent: '#C19A6B',
    background: '#F5F0E6',
    darkPrimary: '#C19A6B',   // golden brown — pops against deep brown-black
    darkAccent: '#4A1E1E',    // dark brown — used for accent surfaces in dark
    darkBackground: '#1C1410', // deep warm brown-black
  },
  {
    id: 'royal',
    name: 'Royal Purple',
    description: 'Deep purple with gold accents',
    primary: '#4C1D95',
    accent: '#D4AF37',
    background: '#FAF8F2',
    darkPrimary: '#A78BFA',  // light purple — readable on dark
    darkAccent: '#D4AF37',    // gold stays
    darkBackground: '#1A1426', // deep purple-black
  },
  {
    id: 'forest',
    name: 'Forest Grace',
    description: 'Deep green with warm sand',
    primary: '#1B4332',
    accent: '#B08968',
    background: '#F4F1EA',
    darkPrimary: '#6EE7A4',  // mint green — pops on dark
    darkAccent: '#B08968',    // warm sand stays
    darkBackground: '#0F1F17', // deep forest-black
  },
  {
    id: 'crimson',
    name: 'Crimson Faith',
    description: 'Crimson red with slate accents',
    primary: '#7F1D1D',
    accent: '#94785B',
    background: '#F7F4EF',
    darkPrimary: '#F87171',  // light crimson — readable on dark
    darkAccent: '#94785B',    // slate stays
    darkBackground: '#1F1212', // deep crimson-black
  },
  {
    id: 'midnight',
    name: 'Midnight Blue',
    description: 'Navy with silver accents',
    primary: '#1E3A5F',
    accent: '#94A3B8',
    background: '#F1F5F9',
    darkPrimary: '#60A5FA',  // bright blue — pops on dark
    darkAccent: '#94A3B8',    // silver stays
    darkBackground: '#0B1426', // deep midnight-black
  },
  {
    id: 'sunrise',
    name: 'Sunrise Hope',
    description: 'Warm terracotta with amber',
    primary: '#9A3412',
    accent: '#F59E0B',
    background: '#FFF8F0',
    darkPrimary: '#FB923C',  // warm orange — readable on dark
    darkAccent: '#F59E0B',    // amber stays
    darkBackground: '#1F140B', // deep warm-black
  },
]

/**
 * Convert a hex colour string (#RRGGBB or #RGB) to an oklch() CSS string.
 * Returns null if the input is not a valid hex colour.
 *
 * Uses the standard sRGB → linear → OKLCH transform.
 */
export function hexToOklch(hex: string): string | null {
  if (!hex) return null
  const normalized = normalizeHex(hex)
  if (!normalized) return null

  const r = parseInt(normalized.slice(1, 3), 16) / 255
  const g = parseInt(normalized.slice(3, 5), 16) / 255
  const b = parseInt(normalized.slice(5, 7), 16) / 255

  // sRGB → linear RGB
  const lin = (c: number) =>
    c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  const lr = lin(r)
  const lg = lin(g)
  const lb = lin(b)

  // Linear RGB → LMS (OKLab intermediate)
  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb

  // Non-linear cube root
  const l_ = Math.cbrt(l)
  const m_ = Math.cbrt(m)
  const s_ = Math.cbrt(s)

  // LMS → OKLab
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
  const bAxis = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_

  // OKLab → OKLCH
  const C = Math.sqrt(a * a + bAxis * bAxis)
  let H = (Math.atan2(bAxis, a) * 180) / Math.PI
  if (H < 0) H += 360

  // Round for readability
  const Lr = round(L, 3)
  const Cr = round(C, 3)
  const Hr = round(H, 2)

  return `oklch(${Lr} ${Cr} ${Hr})`
}

function normalizeHex(hex: string): string | null {
  const trimmed = hex.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase()
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  return null
}

function round(n: number, places: number): number {
  const f = Math.pow(10, places)
  return Math.round(n * f) / f
}

/**
 * Format an oklch string for display (or return the original hex if conversion
 * isn't needed). Currently unused but handy for debugging.
 */
export function describeOklch(oklch: string): string {
  return oklch
}
