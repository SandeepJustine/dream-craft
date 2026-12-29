'use client'

// ─── PlainTextCodeBlockEditor ─────────────────────────────────────────────────
//
// Lightweight catch-all code block editor for the rich text editor. MDXEditor
// requires a registered CodeBlockEditorDescriptor for every code block —
// without one the editor throws. Instead of pulling in the heavy CodeMirror
// bundle, this descriptor matches ALL languages and provides:
//   • a monospace textarea (paste-friendly — perfect for HTML snippets)
//   • a language dropdown (html · css · js · ts · python · sql · bash …)
//
// Only imported by rich-text/MdxEditorInner.tsx so @mdxeditor/editor stays in
// the lazily-loaded editor chunk.

import * as React from 'react'
import { useCodeBlockEditorContext } from '@mdxeditor/editor'

const CODE_LANGUAGES = [
  'plaintext',
  'html',
  'css',
  'javascript',
  'typescript',
  'jsx',
  'tsx',
  'json',
  'python',
  'java',
  'csharp',
  'php',
  'sql',
  'bash',
  'yaml',
  'markdown',
]

const LANGUAGE_LABELS: Record<string, string> = {
  plaintext: 'Plain text',
  html: 'HTML',
  css: 'CSS',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  jsx: 'JSX',
  tsx: 'TSX',
  json: 'JSON',
  python: 'Python',
  java: 'Java',
  csharp: 'C#',
  php: 'PHP',
  sql: 'SQL',
  bash: 'Bash',
  yaml: 'YAML',
  markdown: 'Markdown',
}

export const plainTextCodeBlockDescriptor = {
  match: () => true,
  priority: 0,
  Editor: PlainTextCodeBlockEditor,
}

export function PlainTextCodeBlockEditor({
  code,
  language,
}: {
  code: string
  language: string
}) {
  const { setCode, setLanguage } = useCodeBlockEditorContext()

  return (
    <div className="dce-codeblock">
      <div className="dce-codeblock-bar">
        <select
          value={language || 'plaintext'}
          onChange={(e) => setLanguage(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          aria-label="Code language"
          className="dce-codeblock-lang"
        >
          {CODE_LANGUAGES.map((lang) => (
            <option key={lang} value={lang}>
              {LANGUAGE_LABELS[lang] || lang}
            </option>
          ))}
        </select>
        <span className="dce-codeblock-hint">Paste your code or HTML snippet here</span>
      </div>
      <textarea
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
        spellCheck={false}
        aria-label="Code content"
        className="dce-codeblock-area"
        placeholder="Paste your code or HTML snippet here…"
      />
    </div>
  )
}
