'use client'

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
} from 'react'
import { useAppStore } from '@/lib/store'
import { LANGUAGES, getLanguageNativeName } from '@/lib/languages'

// ─── Site-wide page translation ──────────────────────────────────────────────
// Provides a global language switcher that translates ALL visible text on the
// current page (homepage, course catalog, about, doctrine, etc.) by walking
// the rendered DOM text nodes and replacing their content with translations
// from the /api/translate/batch endpoint.
//
// Design notes:
// - Text nodes are mutated in place via `nodeValue`. React does not control
//   text node values directly, so these mutations survive most re-renders.
// - A MutationObserver watches for newly-added nodes (accordion expansions,
//   search results, dynamic content) and translates them too.
// - Original text is stored in a WeakMap keyed by text node, so switching
//   back to English restores the source exactly.
// - Elements tagged `data-no-translate` (and SCRIPT/STYLE/CODE/PRE/INPUT/
//   TEXTAREA/SELECT) are skipped.

const STORAGE_KEY = 'dreamcraft_site_language'

interface TranslationState {
  language: string // current site language code, e.g. 'en' or 'ny'
  setLanguage: (lang: string) => void
  isTranslating: boolean
  /** Re-run translation on the current page (e.g. after dynamic content loads). */
  retranslate: () => void
  /** Register the <main> DOM element so the translator knows what to translate. */
  registerMain: (el: HTMLElement | null) => void
}

const TranslationContext = createContext<TranslationState>({
  language: 'en',
  setLanguage: () => {},
  isTranslating: false,
  retranslate: () => {},
  registerMain: () => {},
})

export function useSiteTranslation() {
  return useContext(TranslationContext)
}

// Elements whose text content must never be translated.
const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'CODE',
  'PRE',
  'KBD',
  'SAMP',
  'TEXTAREA',
  'INPUT',
  'SELECT',
  'OPTION',
])

// Minimum visible-text length to bother translating. Short strings like "Go"
// or single icons are skipped to avoid noise.
const MIN_TEXT_LENGTH = 2

function shouldSkipElement(el: HTMLElement | null): boolean {
  let node: HTMLElement | null = el
  while (node) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const tag = node.tagName
      if (SKIP_TAGS.has(tag)) return true
      if ((node as HTMLElement).dataset?.noTranslate !== undefined) return true
      // Skip contenteditable elements — translating while the user edits is bad.
      if ((node as HTMLElement).isContentEditable) return true
    }
    node = node.parentElement
  }
  return false
}

interface PendingJob {
  texts: string[]
  indices: number[]
  nodes: Text[]
}

export function TranslationProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<string>('en')
  const [isTranslating, setIsTranslating] = useState(false)
  const currentPage = useAppStore((s) => s.currentPage)
  const currentUser = useAppStore((s) => s.currentUser)

  // Refs that survive re-renders.
  const languageRef = useRef('en')
  const mainRef = useRef<HTMLElement | null>(null)
  const observerRef = useRef<MutationObserver | null>(null)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const originalsRef = useRef<WeakMap<Text, string>>(new WeakMap())
  const translatedSetRef = useRef<WeakSet<Text>>(new WeakSet())
  const inFlightRef = useRef(false)
  const userIdRef = useRef<string | null>(null)

  userIdRef.current = currentUser?.id ?? null

  // ── Load saved language on mount ──
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved && LANGUAGES.some((l) => l.code === saved)) {
        setLanguageState(saved)
        languageRef.current = saved
      }
    } catch {
      // localStorage not available
    }
  }, [])

  // ── setLanguage: persist + state + DB ──
  const setLanguage = useCallback((lang: string) => {
    if (!LANGUAGES.some((l) => l.code === lang)) return
    setLanguageState(lang)
    languageRef.current = lang
    try {
      localStorage.setItem(STORAGE_KEY, lang)
    } catch {
      // ignore
    }
    // Persist to user's profile if logged in, so their preference follows them.
    const uid = userIdRef.current
    if (uid) {
      fetch('/api/user/language', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: uid, language: lang }),
      }).catch(() => {
        // best-effort — non-critical
      })
    }
  }, [])

  // ── Core: collect text nodes from a root element ──
  const collectTextNodes = useCallback((root: Element): Text[] => {
    const found: Text[] = []
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node: Text) {
        const parent = node.parentElement
        if (!parent) return NodeFilter.FILTER_REJECT
        if (shouldSkipElement(parent)) return NodeFilter.FILTER_REJECT
        const text = node.nodeValue ?? ''
        // Skip whitespace-only and very short text.
        if (text.trim().length < MIN_TEXT_LENGTH) return NodeFilter.FILTER_REJECT
        return NodeFilter.FILTER_ACCEPT
      },
    })
    let n: Node | null
    while ((n = walker.nextNode())) {
      found.push(n as Text)
    }
    return found
  }, [])

  // ── Restore original text for all tracked nodes ──
  const restoreOriginals = useCallback(() => {
    const originals = originalsRef.current
    const translatedSet = translatedSetRef.current
    const root = mainRef.current
    if (!root) return
    // Walk all current text nodes and restore any we have an original for.
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node: Text) {
        if (originals.has(node)) return NodeFilter.FILTER_ACCEPT
        return NodeFilter.FILTER_REJECT
      },
    })
    let n: Node | null
    while ((n = walker.nextNode())) {
      const t = n as Text
      const orig = originals.get(t)
      if (orig !== undefined) {
        t.nodeValue = orig
        translatedSet.delete(t)
      }
    }
  }, [])

  // ── Translate a list of text nodes into the current language ──
  const translateNodes = useCallback(
    async (nodes: Text[]) => {
      const lang = languageRef.current
      if (lang === 'en' || nodes.length === 0) return

      // Snapshot the current text of each node. We store the original (English)
      // the first time we touch a node so we can restore it later.
      const originals = originalsRef.current
      const translatedSet = translatedSetRef.current
      const texts: string[] = []
      const nodeMap: Text[] = []
      for (const node of nodes) {
        const current = node.nodeValue ?? ''
        // If we already translated this node to the current language, skip.
        if (translatedSet.has(node)) continue
        // Store original if not already stored.
        if (!originals.has(node)) {
          originals.set(node, current)
        }
        const trimmed = current.trim()
        if (trimmed.length < MIN_TEXT_LENGTH) continue
        texts.push(trimmed)
        nodeMap.push(node)
      }
      if (nodeMap.length === 0) return

      try {
        const res = await fetch('/api/translate/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ texts, targetLang: lang }),
        })
        if (!res.ok) return
        const data = await res.json()
        const translated: string[] = Array.isArray(data.translated) ? data.translated : []

        // Apply translations. Preserve leading/trailing whitespace from the
        // original so layout isn't disturbed.
        for (let i = 0; i < nodeMap.length && i < translated.length; i++) {
          const node = nodeMap[i]
          const orig = originals.get(node) ?? node.nodeValue ?? ''
          const leading = orig.match(/^\s*/)?.[0] ?? ''
          const trailing = orig.match(/\s*$/)?.[0] ?? ''
          const replacement = translated[i] ?? orig.trim()
          node.nodeValue = leading + replacement + trailing
          translatedSet.add(node)
        }
      } catch (err) {
        console.error('Page translation failed:', err)
      }
    },
    []
  )

  // ── Run a full translation pass on the current main element ──
  const runTranslation = useCallback(async () => {
    const lang = languageRef.current
    const root = mainRef.current
    if (!root) return

    if (lang === 'en') {
      restoreOriginals()
      return
    }

    if (inFlightRef.current) return
    inFlightRef.current = true
    setIsTranslating(true)

    try {
      // Pause the observer while we mutate so we don't trigger ourselves.
      observerRef.current?.disconnect()
      const nodes = collectTextNodes(root)
      await translateNodes(nodes)
    } finally {
      inFlightRef.current = false
      setIsTranslating(false)
      // Re-arm the observer.
      setupObserver()
    }
  }, [collectTextNodes, translateNodes, restoreOriginals])

  // ── MutationObserver: translate newly-added nodes ──
  const setupObserver = useCallback(() => {
    const root = mainRef.current
    if (!root || languageRef.current === 'en') return
    if (observerRef.current) observerRef.current.disconnect()

    const observer = new MutationObserver(() => {
      if (inFlightRef.current) return
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = setTimeout(() => {
        const newNodes = collectTextNodes(root).filter(
          (n) => !translatedSetRef.current.has(n) && originalsRef.current.has(n) === false
        )
        // Also catch nodes React re-rendered (their original is stored but they
        // no longer carry our translation because React reset nodeValue).
        const reverted = collectTextNodes(root).filter((n) => {
          const orig = originalsRef.current.get(n)
          return orig !== undefined && orig === (n.nodeValue ?? '') && !translatedSetRef.current.has(n)
        })
        const targets = [...new Set([...newNodes, ...reverted])]
        if (targets.length > 0) {
          translateNodes(targets)
        }
      }, 350)
    })
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    observerRef.current = observer
  }, [collectTextNodes, translateNodes])

  // ── Register the <main> element ref from outside ──
  // PageTranslator calls this via a callback ref so the provider knows what to translate.
  const registerMain = useCallback(
    (el: HTMLElement | null) => {
      mainRef.current = el
      if (el && languageRef.current !== 'en') {
        // Initial translation on registration / page change.
        runTranslation()
        setupObserver()
      }
    },
    [runTranslation, setupObserver]
  )

  // ── React to language changes ──
  useEffect(() => {
    if (language === 'en') {
      observerRef.current?.disconnect()
      observerRef.current = null
      restoreOriginals()
      return
    }
    runTranslation()
    setupObserver()
    return () => {
      observerRef.current?.disconnect()
      observerRef.current = null
    }
  }, [language])

  // ── React to page navigation: re-run translation ──
  useEffect(() => {
    if (language === 'en') return
    // Slight delay so the new page's DOM is settled.
    const t = setTimeout(() => {
      runTranslation()
      setupObserver()
    }, 400)
    return () => clearTimeout(t)
  }, [currentPage, language])

  const retranslate = useCallback(() => {
    runTranslation()
  }, [runTranslation])

  return (
    <TranslationContext.Provider
      value={{ language, setLanguage, isTranslating, retranslate, registerMain }}
    >
      {children}
    </TranslationContext.Provider>
  )
}

export { LANGUAGES, getLanguageNativeName }
