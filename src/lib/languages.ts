// Shared list of supported learning languages for the DreamCraft Christian Institute LMS.
// Add new languages here and they will appear automatically in the language selectors
// (LessonPlayer, TranscriptPanel, ProfilePage) and be accepted by the user/language API.

export interface Language {
  code: string
  name: string
  nativeName: string
  flag: string
}

export const LANGUAGES: Language[] = [
  { code: 'en', name: 'English',    nativeName: 'English',    flag: '🇬🇧' },
  { code: 'ny', name: 'Chichewa',   nativeName: 'Chichewa',   flag: '🇲🇼' },
  { code: 'fr', name: 'French',     nativeName: 'Français',   flag: '🇫🇷' },
  { code: 'es', name: 'Spanish',    nativeName: 'Español',    flag: '🇪🇸' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português',  flag: '🇵🇹' },
  { code: 'sw', name: 'Swahili',    nativeName: 'Kiswahili',  flag: '🇰🇪' },
  { code: 'ar', name: 'Arabic',     nativeName: 'العربية',    flag: '🇸🇦' },
  { code: 'zh', name: 'Chinese',    nativeName: '中文',        flag: '🇨🇳' },
  { code: 'de', name: 'German',     nativeName: 'Deutsch',    flag: '🇩🇪' },
]

const LANGUAGE_CODE_SET = new Set(LANGUAGES.map((l) => l.code))

/**
 * Returns the human-readable English name for a language code.
 * Falls back to the raw code if the code is unknown.
 */
export function getLanguageName(code: string): string {
  const lang = LANGUAGES.find((l) => l.code === code)
  return lang ? lang.name : code
}

/**
 * Returns the native name (e.g. "Français" for "fr") for a language code.
 * Falls back to the English name, then the raw code.
 */
export function getLanguageNativeName(code: string): string {
  const lang = LANGUAGES.find((l) => l.code === code)
  return lang ? lang.nativeName : code
}

/**
 * Returns true if the given code is one of the supported language codes.
 */
export function isValidLanguageCode(code: string): boolean {
  return LANGUAGE_CODE_SET.has(code)
}
