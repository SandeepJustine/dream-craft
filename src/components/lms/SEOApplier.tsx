'use client'

import { useEffect } from 'react'

/**
 * SEO Settings — the shape of the admin-configured SEO data.
 */
export interface SeoSettings {
  title: string
  description: string
  keywords: string
  ogImage: string
  canonicalUrl: string
  robots: string
  author: string
  twitterCard: string
  googleVerification: string
  structuredData: string
}

export type PageSeoOverrides = Record<string, { title: string; description: string }>

/**
 * SEOApplier
 *
 * Reads the admin-configured SEO settings from /api/settings and injects them
 * as <meta> tags into the document <head> at runtime. This lets the admin
 * change the site's SEO (title, description, keywords, Open Graph, Twitter
 * Card, robots, canonical, Google Search Console verification, JSON-LD
 * structured data) from the Settings page without touching layout.tsx or
 * rebuilding.
 *
 * Per-page overrides: the admin can set a custom title + description for
 * each public page (homepage, about, courses, etc.). The SEOApplier detects
 * the current page from the URL path and uses the override if one exists,
 * falling back to the global defaults.
 *
 * Mount this component once near the top of the app (e.g. in the root layout).
 */
export function SEOApplier() {
  useEffect(() => {
    let cancelled = false

    async function loadAndApply() {
      try {
        const res = await fetch('/api/settings')
        if (!res.ok) return
        const data: Array<{ key: string; value: string }> = await res.json()
        if (cancelled) return

        const get = (k: string) => data.find((s) => s.key === k)?.value ?? ''

        const settings: SeoSettings = {
          title: get('seo_title') || 'DreamCraft Christian Institute - Free Online Christian Education',
          description: get('seo_description') || 'Free online Christian courses to grow in faith and purpose.',
          keywords: get('seo_keywords') || '',
          ogImage: get('seo_og_image') || '/hero-image.png',
          canonicalUrl: get('seo_canonical_url') || '',
          robots: get('seo_robots') || 'index, follow',
          author: get('seo_author') || 'DreamCraft Christian Institute',
          twitterCard: get('seo_twitter_card') || 'summary_large_image',
          googleVerification: get('seo_google_verification') || '',
          structuredData: get('seo_structured_data') || '',
        }

        // Load per-page overrides
        const overrides: PageSeoOverrides = {}
        const pageIds = ['home', 'about', 'courses', 'apply', 'donate', 'doctrine', 'library']
        for (const id of pageIds) {
          const title = get(`seo_page_${id}_title`)
          const desc = get(`seo_page_${id}_description`)
          if (title || desc) {
            overrides[id] = { title, description: desc }
          }
        }

        applySeoToHead(settings, overrides)
      } catch {
        // non-critical — Next.js's built-in metadata from layout.tsx remains
      }
    }

    loadAndApply()

    // Re-apply on route change (the app uses client-side navigation).
    // We also re-apply on window focus (admin may have just saved new SEO).
    const onFocus = () => loadAndApply()
    window.addEventListener('focus', onFocus)
    return () => {
      cancelled = true
      window.removeEventListener('focus', onFocus)
    }
  }, [])

  return null
}

/**
 * Map the current URL path to a page-id for per-page SEO override lookup.
 * Returns null if the current path doesn't match any known public page.
 */
function getCurrentPageId(pathname: string): string | null {
  // Normalise: strip trailing slash, lowercase.
  const p = pathname.replace(/\/+$/, '').toLowerCase() || '/'
  if (p === '/' || p === '') return 'home'
  if (p === '/about') return 'about'
  if (p === '/courses' || p.startsWith('/courses')) return 'courses'
  if (p === '/apply') return 'apply'
  if (p === '/donate') return 'donate'
  if (p === '/doctrine') return 'doctrine'
  if (p === '/library') return 'library'
  return null
}

/**
 * The core SEO injection function. Called by both:
 *   - <SEOApplier> on page load / focus
 *   - AdminDashboard's handleSaveSeo (immediate apply after save)
 *
 * It creates/updates <meta> tags in <head> so search engines and social
 * media crawlers see the admin-configured SEO. Per-page overrides take
 * precedence over the global defaults for title + description.
 */
export function applySeoToHead(settings: SeoSettings, overrides: PageSeoOverrides = {}) {
  // Detect the current page for per-page override lookup.
  const pageId = typeof window !== 'undefined' ? getCurrentPageId(window.location.pathname) : null
  const override = pageId ? overrides[pageId] : undefined

  // Effective title + description (override wins if non-empty)
  const effectiveTitle = override?.title?.trim() || settings.title
  const effectiveDescription = override?.description?.trim() || settings.description

  // Resolve the OG image to an absolute URL (social crawlers need absolute URLs).
  const baseUrl = settings.canonicalUrl || (typeof window !== 'undefined' ? window.location.origin : '')
  const ogImage = settings.ogImage.startsWith('http')
    ? settings.ogImage
    : `${baseUrl}${settings.ogImage}`
  const canonical = settings.canonicalUrl
    ? (settings.canonicalUrl.startsWith('http')
        ? settings.canonicalUrl
        : `${baseUrl}${settings.canonicalUrl}`)
    : (typeof window !== 'undefined' ? window.location.href : '')

  // Helper: create or update a <meta> tag by attribute.
  const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
    if (!content) return
    let tag = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null
    if (!tag) {
      tag = document.createElement('meta')
      tag.setAttribute(attr, key)
      document.head.appendChild(tag)
    }
    tag.setAttribute('content', content)
  }

  // ── Title tag ──
  if (effectiveTitle) {
    document.title = effectiveTitle
    // Also set the <meta property="og:title">
    upsertMeta('property', 'og:title', effectiveTitle)
    upsertMeta('name', 'twitter:title', effectiveTitle)
  }

  // ── Description ──
  if (effectiveDescription) {
    upsertMeta('name', 'description', effectiveDescription)
    upsertMeta('property', 'og:description', effectiveDescription)
    upsertMeta('name', 'twitter:description', effectiveDescription)
  }

  // ── Keywords ──
  if (settings.keywords) {
    upsertMeta('name', 'keywords', settings.keywords)
  }

  // ── Author ──
  if (settings.author) {
    upsertMeta('name', 'author', settings.author)
  }

  // ── Robots ──
  if (settings.robots) {
    upsertMeta('name', 'robots', settings.robots)
  }

  // ── Canonical link ──
  if (canonical) {
    let linkTag = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null
    if (!linkTag) {
      linkTag = document.createElement('link')
      linkTag.setAttribute('rel', 'canonical')
      document.head.appendChild(linkTag)
    }
    linkTag.setAttribute('href', canonical)
  }

  // ── Open Graph ──
  upsertMeta('property', 'og:type', 'website')
  upsertMeta('property', 'og:site_name', settings.author || 'DreamCraft Christian Institute')
  upsertMeta('property', 'og:url', canonical)
  upsertMeta('property', 'og:image', ogImage)

  // ── Twitter Card ──
  upsertMeta('name', 'twitter:card', settings.twitterCard)
  upsertMeta('name', 'twitter:image', ogImage)

  // ── Google Search Console verification ──
  if (settings.googleVerification) {
    upsertMeta('name', 'google-site-verification', settings.googleVerification)
  }

  // ── JSON-LD Structured Data ──
  // Remove any previously-injected JSON-LD block first (so we don't stack duplicates).
  const existingLd = document.getElementById('seo-jsonld')
  if (existingLd) existingLd.remove()
  if (settings.structuredData) {
    const script = document.createElement('script')
    script.id = 'seo-jsonld'
    script.type = 'application/ld+json'
    script.textContent = settings.structuredData
    document.head.appendChild(script)
  }
}
