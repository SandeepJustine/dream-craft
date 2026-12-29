'use client'

import { useEffect, useRef, useState } from 'react'

interface SiteSetting {
  key: string
  value: string
}

/**
 * ExternalChatInjector
 * --------------------
 * Reads the `external_chat_enabled`, `external_chat_embed` and
 * `external_chat_type` site settings from /api/settings.
 *
 * When enabled AND an embed code is present, the raw HTML / <script>
 * snippet is injected into the document so that third-party chatbot or
 * live-chat services (Tawk.to, Intercom, Crisp, Tidio, HubSpot, etc.)
 * render their floating widget on every public page.
 *
 * The component itself renders nothing visible — the external script
 * creates its own UI. Scripts injected via innerHTML do not execute, so
 * every <script> tag is re-created as a real element and appended, which
 * is the standard technique for embedding third-party widgets.
 *
 * Mount this component only on public pages (where the navbar is visible)
 * so the external widget does not clutter the admin / instructor dashboards.
 */
export function ExternalChatInjector() {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [embedCode, setEmbedCode] = useState<string>('')
  const containerRef = useRef<HTMLDivElement | null>(null)

  // Fetch settings on mount and whenever the window regains focus, so the
  // admin sees the effect of changes without a manual reload.
  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const res = await fetch('/api/settings')
        if (!res.ok) return
        const data: SiteSetting[] = await res.json()
        if (cancelled) return
        const en = data.find((s) => s.key === 'external_chat_enabled')
        const code = data.find((s) => s.key === 'external_chat_embed')
        setEnabled(en ? en.value === 'true' : false)
        setEmbedCode(code ? code.value : '')
      } catch {
        // ignore — nothing to inject
      }
    }

    load()
    window.addEventListener('focus', load)
    return () => {
      cancelled = true
      window.removeEventListener('focus', load)
    }
  }, [])

  // Inject or clean up the embed code whenever the setting or code changes.
  useEffect(() => {
    // Wait until settings have been confirmed (enabled is no longer null).
    if (enabled === null) return

    // Always clean up a previously injected container first.
    if (containerRef.current) {
      containerRef.current.remove()
      containerRef.current = null
    }

    if (!enabled || !embedCode.trim()) return

    // Create a fresh, invisible container appended to <body>.
    const container = document.createElement('div')
    container.id = 'external-chat-embed'
    container.setAttribute('data-external-chat', 'true')
    container.style.position = 'fixed'
    container.style.bottom = '0'
    container.style.right = '0'
    container.style.width = '0'
    container.style.height = '0'
    container.style.overflow = 'hidden'
    container.style.zIndex = '2147483000'

    // Set innerHTML — this renders non-script nodes (divs, etc.) but does
    // NOT execute <script> tags. We re-create scripts manually below so
    // they actually run (required by every major chat widget provider).
    container.innerHTML = embedCode

    // Re-create every <script> node so it executes.
    const scripts = Array.from(container.querySelectorAll('script'))
    scripts.forEach((oldScript) => {
      const newScript = document.createElement('script')
      for (let i = 0; i < oldScript.attributes.length; i++) {
        const attr = oldScript.attributes[i]
        newScript.setAttribute(attr.name, attr.value)
      }
      if (oldScript.textContent) {
        newScript.textContent = oldScript.textContent
      }
      oldScript.parentNode?.replaceChild(newScript, oldScript)
    })

    document.body.appendChild(container)
    containerRef.current = container

    return () => {
      if (containerRef.current) {
        containerRef.current.remove()
        containerRef.current = null
      }
    }
  }, [enabled, embedCode])

  // Renders nothing — the external widget draws its own floating UI.
  return null
}
