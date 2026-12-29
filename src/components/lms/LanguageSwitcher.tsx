'use client'

import { useSyncExternalStore } from 'react'
import { useSiteTranslation } from '@/lib/translation-context'
import { LANGUAGES } from '@/lib/languages'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Globe, Check, Loader2 } from 'lucide-react'

// SSR-safe "mounted" flag using the same pattern as the Navbar.
const emptySubscribe = () => () => {}
function useMounted() {
  return useSyncExternalStore(emptySubscribe, () => true, () => false)
}

/**
 * LanguageSwitcher — a compact globe-icon dropdown that lets visitors pick the
 * site language. Their choice is persisted (localStorage + DB if logged in) and
 * instantly translates every visible text on the current page.
 */
export function LanguageSwitcher() {
  const { language, setLanguage, isTranslating } = useSiteTranslation()
  const mounted = useMounted()

  const current =
    LANGUAGES.find((l) => l.code === language) ?? LANGUAGES[0]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="relative inline-flex items-center justify-center h-9 w-9 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Site language: ${current.name}. Click to change.`}
          title={`Language: ${current.name}`}
        >
          {isTranslating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Globe className="h-4 w-4" />
          )}
          {/* Small flag badge in the corner */}
          {mounted && language !== 'en' && (
            <span className="absolute -bottom-0.5 -right-0.5 text-[9px] leading-none">
              {current.flag}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex items-center gap-2">
          <Globe className="h-4 w-4" />
          Choose your language
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {LANGUAGES.map((lang) => (
          <DropdownMenuItem
            key={lang.code}
            onClick={() => setLanguage(lang.code)}
            className="cursor-pointer flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="text-base leading-none">{lang.flag}</span>
              <span className="flex flex-col min-w-0">
                <span className="text-sm font-medium truncate">{lang.nativeName}</span>
                <span className="text-[10px] text-muted-foreground truncate">{lang.name}</span>
              </span>
            </span>
            {language === lang.code && (
              <Check className="h-4 w-4 text-primary flex-shrink-0" />
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <p className="px-2 py-1.5 text-[10px] text-muted-foreground leading-snug">
          Translates all page content. Lesson-specific translation is separate.
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
