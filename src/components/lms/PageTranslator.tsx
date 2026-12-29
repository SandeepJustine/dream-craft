'use client'

import { useSiteTranslation } from '@/lib/translation-context'

/**
 * PageTranslator
 *
 * Wraps the page content (the <main> element) and registers it with the
 * TranslationProvider so the DOM-level translator knows which subtree to
 * translate. Also renders a subtle "Translating…" indicator when a
 * translation is in flight.
 *
 * This component must wrap <main> in the app layout so every page is covered.
 */
export function PageTranslator({ children }: { children: React.ReactNode }) {
  const { isTranslating, language, registerMain } = useSiteTranslation()

  return (
    <>
      <main ref={registerMain} className="flex-1">
        {children}
      </main>
      {/* Translation in-flight indicator — non-blocking, bottom-center pill */}
      {isTranslating && language !== 'en' && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] pointer-events-none">
          <div className="bg-foreground/90 text-background text-xs font-medium px-3.5 py-2 rounded-full shadow-lg flex items-center gap-2 backdrop-blur-sm">
            <span className="inline-block h-3 w-3 rounded-full border-2 border-background/30 border-t-background animate-spin" />
            Translating page…
          </div>
        </div>
      )}
    </>
  )
}
