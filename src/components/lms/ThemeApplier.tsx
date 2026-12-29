'use client'

import { useEffect, useState } from 'react'
import { hexToOklch } from '@/lib/theme-presets'

/**
 * ThemeApplier
 *
 * Reads the admin-configured theme colour settings from /api/settings and
 * injects them as CSS custom properties at runtime. This lets the admin
 * change the website's colour scheme (primary, accent, background) from
 * the Settings page without rebuilding or editing CSS files.
 *
 * BOTH light AND dark colours are injected into a single <style id="theme-overrides">
 * tag containing two CSS rules:
 *   :root { --primary: <light_oklch>; ... }   ← applies in light mode
 *   .dark { --primary: <dark_oklch>; ... }     ← overrides :root in dark mode
 *
 * We use a style tag (not inline root.style.setProperty) because inline
 * styles have specificity (1,0,0,0) which would OVERRIDE the `.dark` class
 * selector — meaning the light-mode inline --primary would win over the
 * dark-mode .dark --primary even when dark mode is active.
 *
 * Settings keys consumed:
 *  - theme_primary            (hex)  → light --primary, --ring, etc.
 *  - theme_accent             (hex)  → light --secondary, --accent, etc.
 *  - theme_background         (hex)  → light --background
 *  - theme_dark_primary       (hex)  → dark --primary, --ring, etc.
 *  - theme_dark_accent        (hex)  → dark --secondary, --accent, etc.
 *  - theme_dark_background    (hex)  → dark --background, --card, --popover, --sidebar
 *  - theme_preset             (id)   → "custom" or a preset id (expands to its 6 colours)
 */
export function ThemeApplier() {
  const [applied, setApplied] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function loadAndApply() {
      try {
        const res = await fetch('/api/settings')
        if (!res.ok) return
        const data: Array<{ key: string; value: string }> = await res.json()
        if (cancelled) return
        applyThemeFromSettings((k) => data.find((s) => s.key === k)?.value ?? '')
      } catch {
        // non-critical — brand defaults remain
      } finally {
        if (!cancelled) setApplied(true)
      }
    }

    loadAndApply()
    return () => {
      cancelled = true
    }
  }, [])

  // Re-apply when the window regains focus (admin may have just saved a new theme)
  useEffect(() => {
    if (!applied) return
    const handler = () => {
      fetch('/api/settings')
        .then((r) => (r.ok ? r.json() : []))
        .then((data: Array<{ key: string; value: string }>) => {
          applyThemeFromSettings((k) => data.find((s) => s.key === k)?.value ?? '')
        })
        .catch(() => {})
    }
    window.addEventListener('focus', handler)
    return () => window.removeEventListener('focus', handler)
  }, [applied])

  return null
}

/**
 * Apply both light + dark theme colours from the settings object.
 * `get` is a lookup function that returns the setting value for a key.
 */
function applyThemeFromSettings(get: (k: string) => string) {
  const primaryHex = get('theme_primary')
  const accentHex = get('theme_accent')
  const bgHex = get('theme_background')
  const darkPrimaryHex = get('theme_dark_primary')
  const darkAccentHex = get('theme_dark_accent')
  const darkBgHex = get('theme_dark_background')
  const preset = get('theme_preset')

  // If a named preset is chosen, expand it to its six colours (3 light + 3 dark).
  let pHex = primaryHex
  let aHex = accentHex
  let bHex = bgHex
  let dpHex = darkPrimaryHex
  let daHex = darkAccentHex
  let dbHex = darkBgHex

  if (preset && preset !== 'custom') {
    import('@/lib/theme-presets').then(({ PRESETS, hexToOklch }) => {
      const found = PRESETS.find((pr) => pr.id === preset)
      if (found) {
        pHex = pHex || found.primary
        aHex = aHex || found.accent
        bHex = bHex || found.background
        dpHex = dpHex || found.darkPrimary || found.primary
        daHex = daHex || found.darkAccent || found.accent
        dbHex = dbHex || found.darkBackground || '#1C1410'
      }
      applyThemeStyleTag(pHex, aHex, bHex, dpHex, daHex, dbHex, hexToOklch)
    })
  } else {
    applyThemeStyleTag(pHex, aHex, bHex, dpHex, daHex, dbHex, hexToOklch)
  }
}

/**
 * Inject BOTH light-mode (:root) and dark-mode (.dark) theme colours into a
 * single <style id="theme-overrides"> tag. Also clears any previously-set
 * inline CSS variables on :root so they don't override the style tag's rules.
 */
export function applyThemeStyleTag(
  lightPrimary: string,
  lightAccent: string,
  lightBackground: string,
  darkPrimary: string,
  darkAccent: string,
  darkBackground: string,
  hexToOklch: (hex: string) => string | null
) {
  const root = document.documentElement
  // Clear any previously-set inline CSS variables so the style tag's rules
  // are the single source of truth (inline styles would otherwise win over
  // the .dark rule due to higher specificity).
  const varsToClear = [
    '--primary', '--ring', '--sidebar-primary', '--chart-1',
    '--secondary', '--accent', '--chart-2', '--sidebar-accent',
    '--background',
  ]
  varsToClear.forEach((v) => root.style.removeProperty(v))

  // ── Build the :root (light) rule ──
  const lightVars: string[] = []
  const lpOk = hexToOklch(lightPrimary)
  if (lpOk) {
    lightVars.push(`--primary: ${lpOk}`)
    lightVars.push(`--ring: ${lpOk}`)
    lightVars.push(`--sidebar-primary: ${lpOk}`)
    lightVars.push(`--chart-1: ${lpOk}`)
  }
  const laOk = hexToOklch(lightAccent)
  if (laOk) {
    lightVars.push(`--secondary: ${laOk}`)
    lightVars.push(`--accent: ${laOk}`)
    lightVars.push(`--chart-2: ${laOk}`)
    lightVars.push(`--sidebar-accent: ${laOk}`)
  }
  const lbOk = hexToOklch(lightBackground)
  if (lbOk) lightVars.push(`--background: ${lbOk}`)

  // ── Build the .dark (night vision) rule ──
  const darkVars: string[] = []
  const dpOk = hexToOklch(darkPrimary)
  if (dpOk) {
    darkVars.push(`--primary: ${dpOk}`)
    darkVars.push(`--ring: ${dpOk}`)
    darkVars.push(`--sidebar-primary: ${dpOk}`)
    darkVars.push(`--chart-1: ${dpOk}`)
  }
  const daOk = hexToOklch(darkAccent)
  if (daOk) {
    darkVars.push(`--secondary: ${daOk}`)
    darkVars.push(`--accent: ${daOk}`)
    darkVars.push(`--chart-2: ${daOk}`)
    darkVars.push(`--sidebar-accent: ${daOk}`)
  }
  const dbOk = hexToOklch(darkBackground)
  if (dbOk) {
    darkVars.push(`--background: ${dbOk}`)
    darkVars.push(`--card: ${dbOk}`)
    darkVars.push(`--popover: ${dbOk}`)
    darkVars.push(`--sidebar: ${dbOk}`)
  }

  const rules: string[] = []
  if (lightVars.length > 0) rules.push(`:root { ${lightVars.join('; ')}; }`)
  if (darkVars.length > 0) rules.push(`.dark { ${darkVars.join('; ')}; }`)
  if (rules.length === 0) return

  let styleTag = document.getElementById('theme-overrides') as HTMLStyleElement | null
  if (!styleTag) {
    styleTag = document.createElement('style')
    styleTag.id = 'theme-overrides'
    document.head.appendChild(styleTag)
  }
  styleTag.textContent = rules.join('\n')
}
