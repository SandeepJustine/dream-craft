'use client'

import { useState, useEffect, useCallback } from 'react'
import { X, Send, MessageCircle } from 'lucide-react'

/**
 * WhatsAppWidget — floating contact widget on the LEFT side of the screen.
 *
 * - Reads configuration from /api/settings (keys: whatsapp_enabled,
 *   whatsapp_number, whatsapp_prefilled_message, whatsapp_widget_label).
 * - Renders nothing when whatsapp_enabled !== 'true'.
 * - Does NOT touch the right-side LiveChatWidget.
 * - Admin can change the phone number and toggle on/off from Admin → Settings.
 */

interface WhatsAppConfig {
  enabled: boolean
  number: string
  message: string
  label: string
}

export function WhatsAppWidget() {
  const [isOpen, setIsOpen] = useState(false)
  const [config, setConfig] = useState<WhatsAppConfig | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [showBubble, setShowBubble] = useState(false)

  // Fetch WhatsApp settings from the site settings API
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch('/api/settings')
        if (!res.ok) return
        const data: Array<{ key: string; value: string }> = await res.json()
        if (cancelled) return
        const get = (k: string) => data.find((s) => s.key === k)?.value ?? ''
        const enabled = get('whatsapp_enabled') === 'true'
        const number = get('whatsapp_number').replace(/[^0-9]/g, '')
        const message =
          get('whatsapp_prefilled_message') ||
          'Hello DreamCraft Christian Institute, I would like to know more about your courses.'
        const label = get('whatsapp_widget_label') || 'Chat with us on WhatsApp'
        setConfig({ enabled, number, message, label })
      } catch {
        // silently ignore — widget just won't show
      } finally {
        if (!cancelled) setLoaded(true)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  // Show a greeting bubble after a short delay (only when enabled & closed)
  useEffect(() => {
    if (!config?.enabled || !config?.number || isOpen) {
      setShowBubble(false)
      return
    }
    const t = setTimeout(() => setShowBubble(true), 3500)
    const hide = setTimeout(() => setShowBubble(false), 11000)
    return () => {
      clearTimeout(t)
      clearTimeout(hide)
    }
  }, [config?.enabled, config?.number, isOpen])

  const openWhatsApp = useCallback(() => {
    if (!config?.number) return
    const url = `https://wa.me/${config.number}?text=${encodeURIComponent(config.message)}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }, [config])

  // Don't render anything until settings are loaded
  if (!loaded) return null
  // Respect the admin toggle
  if (!config?.enabled || !config?.number) return null

  return (
    <>
      {/* ── Greeting bubble (auto appears, dismissible) ── */}
      {showBubble && !isOpen && (
        <div className="fixed bottom-24 left-4 sm:left-6 z-50 max-w-[240px] animate-in fade-in slide-in-from-left-4 duration-300">
          <div className="relative bg-white rounded-2xl rounded-bl-sm shadow-xl border border-border/60 p-3.5 pr-8">
            <button
              onClick={() => setShowBubble(false)}
              className="absolute top-2 right-2 text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Dismiss greeting"
            >
              <X className="h-3.5 w-3.5" />
            </button>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500" />
              </span>
              <span className="text-xs font-semibold text-foreground">DreamCraft Support</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Hi there! 👋 Have a question about our courses? Chat with us on WhatsApp.
            </p>
          </div>
        </div>
      )}

      {/* ── Expanded chat card ── */}
      {isOpen && (
        <div className="fixed bottom-24 left-4 sm:left-6 z-50 w-80 max-w-[calc(100vw-2rem)] animate-in fade-in slide-in-from-bottom-4 duration-300">
          <div className="bg-white rounded-2xl shadow-2xl border border-border/60 overflow-hidden">
            {/* Header */}
            <div className="bg-[#25D366] px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-white/20 flex items-center justify-center">
                  <WhatsAppIcon className="h-6 w-6 text-white" />
                </div>
                <div>
                  <p className="text-white font-semibold text-sm leading-tight">{config.label}</p>
                  <p className="text-white/80 text-[11px] flex items-center gap-1.5 mt-0.5">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-white" />
                    Typically replies in minutes
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="text-white/80 hover:text-white transition-colors p-1"
                aria-label="Close WhatsApp chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 bg-[#ECE5DD] min-h-[140px]">
              <div className="bg-white rounded-lg rounded-tl-sm p-3 shadow-sm max-w-[90%]">
                <p className="text-sm text-foreground leading-relaxed">
                  Welcome to DreamCraft Christian Institute 🌟
                </p>
                <p className="text-sm text-foreground leading-relaxed mt-2">
                  How can we help you today? Tap below to start a chat on WhatsApp.
                </p>
                <p className="text-[10px] text-muted-foreground mt-2 text-right">Just now</p>
              </div>
            </div>

            {/* Footer / CTA */}
            <div className="p-3 bg-white border-t border-border/60">
              <button
                onClick={openWhatsApp}
                className="w-full bg-[#25D366] hover:bg-[#1ebe5d] text-white font-semibold text-sm py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <Send className="h-4 w-4" />
                Start Chat on WhatsApp
              </button>
              <p className="text-[10px] text-muted-foreground text-center mt-2">
                Opens WhatsApp in a new tab
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Floating launcher button (LEFT side) ── */}
      <button
        onClick={() => {
          setIsOpen((v) => !v)
          setShowBubble(false)
        }}
        className={`fixed bottom-6 left-4 sm:left-6 z-50 w-14 h-14 rounded-full shadow-lg hover:shadow-xl hover:scale-110 active:scale-95 transition-all duration-200 flex items-center justify-center group ${
          isOpen ? 'bg-white' : 'bg-[#25D366]'
        }`}
        aria-label={isOpen ? 'Close WhatsApp chat' : 'Open WhatsApp chat'}
        title={config.label}
      >
        {isOpen ? (
          <X className="h-6 w-6 text-[#25D366]" />
        ) : (
          <>
            <WhatsAppIcon className="h-7 w-7 text-white" />
            {/* Ping ring */}
            <span className="absolute inset-0 rounded-full bg-[#25D366] animate-ping opacity-20 group-hover:opacity-0 transition-opacity" />
            {/* Unread-style badge dot */}
            {!showBubble && (
              <span className="absolute -top-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-red-500 border-2 border-white flex items-center justify-center">
                <span className="text-[8px] font-bold text-white leading-none">1</span>
              </span>
            )}
          </>
        )}
      </button>
    </>
  )
}

// ── WhatsApp brand icon (inline SVG — lucide has no brand icons) ─────────────
function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  )
}

// Re-export for type usage if needed elsewhere
export type { WhatsAppConfig }
